from __future__ import annotations

import json
import os
import shutil
from concurrent import futures
from typing import Literal, Tuple

import mercantile
import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.features import bounds as geometry_bounds
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds as transform_from_bounds
from rasterio.warp import (
    calculate_default_transform,
    reproject,
    transform,
    transform_bounds,
    transform_geom,
)
from rasterio.windows import from_bounds

from PIL import Image
from scipy.interpolate import LinearNDInterpolator

# Mapbox Terrain-RGB: height = base + encoded * interval
TERRAIN_RGB_BASE = -10000.0
TERRAIN_RGB_INTERVAL = 0.1

InputType = Literal["tif", "geojson"]


def infer_input_type(path: str) -> InputType:
    ext = os.path.splitext(path)[1].lower()
    if ext in (".geojson", ".json"):
        return "geojson"
    if ext in (".tif", ".tiff"):
        return "tif"
    raise ValueError(
        f"无法根据扩展名判断输入类型: {path}，请使用 .tif/.tiff 或 .geojson/.json"
    )


def _gtiff_profile_from_source(src_profile: dict, **updates: object) -> dict:
    """
    从 rasterio Dataset.profile 派生写入用 GTiff 参数。

    若沿用源的 blockxsize（条带式时常等于整幅宽度）又强行 tiled=True+deflate，
    GDAL 会要求块尺寸为 16 的倍数，否则会报 RasterBlockError / Bad TileWidth。
    """
    p = dict(src_profile)
    for k in ("blockxsize", "blockysize", "interleave"):
        p.pop(k, None)
    p.update(updates)
    if p.get("driver") == "GTiff" and p.get("tiled"):
        p["blockxsize"] = 256
        p["blockysize"] = 256
    return p


def _extract_z_from_point(coords: list, props: dict, z_field: str) -> float | None:
    if len(coords) > 2:
        try:
            return float(coords[2])
        except (TypeError, ValueError):
            pass
    v = props.get(z_field)
    if v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def load_elevation_points_geojson(
    path: str,
    z_field: str,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    从 GeoJSON 读取 Point / MultiPoint 高程点。
    高程优先取几何 Z（三维坐标），否则取 properties[z_field]。
    """
    with open(path, encoding="utf-8") as f:
        gj = json.load(f)

    if gj.get("type") == "FeatureCollection":
        feats = gj.get("features") or []
    elif gj.get("type") == "Feature":
        feats = [gj]
    else:
        raise ValueError("GeoJSON 须为 FeatureCollection 或单个 Feature。")

    lons: list[float] = []
    lats: list[float] = []
    zs: list[float] = []

    for feat in feats:
        geom = feat.get("geometry")
        if not geom:
            continue
        props = feat.get("properties") or {}
        gtype = geom.get("type")
        coords = geom.get("coordinates")
        if not coords:
            continue

        if gtype == "Point":
            c = coords
            z = _extract_z_from_point(c, props, z_field)
            if z is None:
                continue
            lons.append(float(c[0]))
            lats.append(float(c[1]))
            zs.append(z)
        elif gtype == "MultiPoint":
            for c in coords:
                z = _extract_z_from_point(c, props, z_field)
                if z is None:
                    continue
                lons.append(float(c[0]))
                lats.append(float(c[1]))
                zs.append(z)

    if len(lons) < 3:
        raise ValueError(
            f"有效高程点不足 3 个（当前 {len(lons)}），无法进行 Delaunay TIN 插值。"
        )

    return (
        np.asarray(lons, dtype=np.float64),
        np.asarray(lats, dtype=np.float64),
        np.asarray(zs, dtype=np.float64),
    )


def load_boundary_polygons_3857(path: str) -> list[dict]:
    """
    从 GeoJSON 读取 Polygon / MultiPolygon，假定坐标为 EPSG:4326，并变换到 EPSG:3857。
    返回 GeoJSON 几何 dict 列表，供 geometry_mask 使用。
    """
    with open(path, encoding="utf-8") as f:
        gj = json.load(f)

    if gj.get("type") == "FeatureCollection":
        feats = gj.get("features") or []
    elif gj.get("type") == "Feature":
        feats = [gj]
    else:
        raise ValueError("boundary GeoJSON 须为 FeatureCollection 或单个 Feature。")

    geoms_4326: list[dict] = []
    for feat in feats:
        geom = feat.get("geometry")
        if not geom:
            continue
        gtype = geom.get("type")
        if gtype in ("Polygon", "MultiPolygon"):
            geoms_4326.append(geom)

    if not geoms_4326:
        raise ValueError(
            "boundary GeoJSON 中未找到 Polygon 或 MultiPolygon 几何。"
        )

    out: list[dict] = []
    for g in geoms_4326:
        out.append(transform_geom("EPSG:4326", "EPSG:3857", g))
    return out


def _union_bounds_3857(geoms: list[dict]) -> tuple[float, float, float, float]:
    """多个几何在 EPSG:3857 下的外包矩形并集。"""
    mins_w: list[float] = []
    mins_s: list[float] = []
    maxs_e: list[float] = []
    maxs_n: list[float] = []
    for g in geoms:
        w, s, e, n = geometry_bounds(g)
        mins_w.append(w)
        mins_s.append(s)
        maxs_e.append(e)
        maxs_n.append(n)
    return min(mins_w), min(mins_s), max(maxs_e), max(maxs_n)


def _dedupe_xy_z(
    xy: np.ndarray, z: np.ndarray, decimals: int = 3
) -> tuple[np.ndarray, np.ndarray]:
    """去除投影坐标重复点，避免 Qhull 失败。"""
    keys = np.round(xy, decimals)
    _, idx = np.unique(keys, axis=0, return_index=True)
    return xy[idx], z[idx]


def tin_rasterize_to_3857(
    lon: np.ndarray,
    lat: np.ndarray,
    z: np.ndarray,
    grid_res_m: float,
    bounds_buffer_m: float,
    boundary_geoms_3857: list[dict] | None = None,
) -> tuple[np.ndarray, rasterio.Affine, int, int]:
    """
    在 EPSG:3857 下对点集做 TIN（Delaunay + 分片线性）插值，生成规则栅格。
    凸包外像元为 NaN，由调用方填 0。

    若提供 boundary_geoms_3857（面要素，3857；与高程点 GeoJSON 流程配套）：
    - 规则栅格 **仅** 按 boundary 外包矩形经 bounds_buffer_m 外扩确定（不以点集外包扩图）；
    - 去重后的所有高程点须落在该矩形内，否则报错；
    - 对 TIN 结果做面掩膜：多边形外像元置为 NaN（与凸包外一致）。

    若不提供 boundary（仅建议用于程序内调试），则仍按高程点外包 + buffer 生成栅格。
    """
    xs, ys = transform("EPSG:4326", "EPSG:3857", lon.tolist(), lat.tolist())
    xy = np.column_stack([np.asarray(xs, dtype=np.float64), np.asarray(ys, dtype=np.float64)])
    z = np.asarray(z, dtype=np.float64)
    xy, z = _dedupe_xy_z(xy, z)

    if xy.shape[0] < 3:
        raise ValueError("去重后高程点不足 3 个，无法构建 TIN。")

    xmin, ymin = xy.min(axis=0)
    xmax, ymax = xy.max(axis=0)
    buf = float(bounds_buffer_m)

    if boundary_geoms_3857:
        bw, bs, be, bn = _union_bounds_3857(boundary_geoms_3857)
        west = bw - buf
        south = bs - buf
        east = be + buf
        north = bn + buf
        tol = 1e-3
        if (
            xy[:, 0].min() < west - tol
            or xy[:, 0].max() > east + tol
            or xy[:, 1].min() < south - tol
            or xy[:, 1].max() > north + tol
        ):
            raise ValueError(
                "存在高程点落在 boundary 外包矩形（并考虑 --bounds-buffer-m 外扩）之外；"
                "请扩大 boundary 或增大 --bounds-buffer-m，勿依赖点集自动扩范围。"
            )
    else:
        west = xmin - buf
        south = ymin - buf
        east = xmax + buf
        north = ymax + buf

    res = float(grid_res_m)
    if res <= 0:
        raise ValueError("grid_res_m 必须为正数。")

    width = max(1, int(np.ceil((east - west) / res)))
    height = max(1, int(np.ceil((north - south) / res)))
    aff = transform_from_bounds(west, south, east, north, width, height)

    rows, cols = np.meshgrid(np.arange(height), np.arange(width), indexing="ij")
    gx, gy = rasterio.transform.xy(aff, rows, cols, offset="center")
    grid_xy = np.column_stack(
        [np.asarray(gx, dtype=np.float64).ravel(), np.asarray(gy, dtype=np.float64).ravel()]
    )

    try:
        interp = LinearNDInterpolator(xy, z, fill_value=np.nan)
    except Exception as e:
        raise RuntimeError(f"TIN 插值初始化失败（请检查点是否共线或退化）: {e}") from e

    out = interp(grid_xy).astype(np.float32).reshape(height, width)

    if boundary_geoms_3857:
        # True = 不被任何多边形覆盖的像元（即面外）
        outside = geometry_mask(
            boundary_geoms_3857,
            out_shape=(height, width),
            transform=aff,
            invert=False,
            all_touched=False,
        )
        out = np.where(outside, np.nan, out)

    return out, aff, width, height


def _encode_height_to_rgb_uint8(height_m: float) -> Tuple[int, int, int]:
    """单点高程（米）→ Terrain-RGB 字节。"""
    enc = int(round((height_m - TERRAIN_RGB_BASE) / TERRAIN_RGB_INTERVAL))
    enc = max(0, min(enc, (1 << 24) - 1))
    return (enc >> 16) & 0xFF, (enc >> 8) & 0xFF, enc & 0xFF


def height_array_to_rgb(
    height: np.ndarray,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """浮点高程数组 → 三个 uint8 波段（与 rio rgbify -b -10000 -i 0.1 一致）。"""
    h = np.asarray(height, dtype=np.float64)
    enc = np.rint((h - TERRAIN_RGB_BASE) / TERRAIN_RGB_INTERVAL).astype(np.int64)
    enc = np.clip(enc, 0, (1 << 24) - 1)
    r = ((enc >> 16) & 255).astype(np.uint8)
    g = ((enc >> 8) & 255).astype(np.uint8)
    b = (enc & 255).astype(np.uint8)
    return r, g, b


class Dem2TerrainRgb:
    """
    输入支持：
    - GeoTIFF 高程栅格（任意 CRS，内部转 3857）
    - 高程点 GeoJSON（Point / MultiPoint）+ **必填** boundary GeoJSON（面范围，WGS84）：
      栅格范围仅由 boundary 决定，并对 TIN 结果掩膜。
    - 可选 invert_z：对高程统一乘以 −1（如海图水深为正、需转为负高程）。
    """

    def __init__(
        self,
        dem: str,
        dist: str,
        tmp: str,
        zoom: str = "1-9",
        tile_size: int = 256,
        max_workers: int = 8,
        input_type: str | None = None,
        z_field: str = "z",
        grid_res_m: float = 10.0,
        bounds_buffer_m: float = 0.0,
        boundary_geojson: str | None = None,
        invert_z: bool = False,
        debug: bool = False,
        elevation_range: tuple[float, float] | None = None,
        
    ) -> None:
        self.dem = dem
        self.dist = dist
        self.tmp = tmp
        self.zoom = zoom
        self.tile_size = int(tile_size)
        self.max_workers = max_workers
        self.input_type: InputType = (
            input_type if input_type is not None else infer_input_type(dem)
        )
        if self.input_type not in ("tif", "geojson"):
            raise ValueError('input_type 仅支持 "tif" 或 "geojson"。')
        if self.input_type == "geojson":
            if not boundary_geojson:
                raise ValueError(
                    "高程点 GeoJSON 输入必须同时提供 boundary（--boundary），"
                    "栅格范围以 boundary 为准。"
                )
        if self.input_type == "tif" and boundary_geojson:
            raise ValueError(
                "GeoTIFF 输入以栅格自身范围与分辨率为准，请勿传入 --boundary。"
            )
        self.z_field = z_field
        self.grid_res_m = float(grid_res_m)
        self.bounds_buffer_m = float(bounds_buffer_m)
        self.boundary_geojson = boundary_geojson
        self.invert_z = bool(invert_z)
        self.debug = bool(debug)
        self._zoom_min, self._zoom_max = self._parse_zoom(zoom)
        self._fill_r, self._fill_g, self._fill_b = _encode_height_to_rgb_uint8(0.0)
        self._stem = os.path.splitext(os.path.basename(self.dem))[0]
        self._debug(
            f"initialized: dem={self.dem}, dist={self.dist}, tmp={self.tmp}, "
            f"zoom={self.zoom}, tile_size={self.tile_size}, workers={self.max_workers}, "
            f"input_type={self.input_type}, invert_z={self.invert_z}"
        )

    def _debug(self, message: str) -> None:
        if self.debug:
            print(f"[debug] {message}", flush=True)

    @staticmethod
    def _parse_zoom(zoom: str) -> Tuple[int, int]:
        parts = zoom.replace(" ", "").split("-")
        if len(parts) != 2:
            raise ValueError(f'zoom 应为 "min-max" 形式，例如 "5-15"，当前: {zoom!r}')
        return int(parts[0]), int(parts[1])

    def _tin_geojson_to_tif_3857(self) -> str:
        """高程点 GeoJSON → EPSG:3857 float32 GeoTIFF（凸包外为 0 m）。"""
        os.makedirs(self.tmp, exist_ok=True)
        out_path = os.path.join(self.tmp, f"{self._stem}_tin_3857.tif")
        if os.path.exists(out_path):
            os.remove(out_path)

        lon, lat, z = load_elevation_points_geojson(self.dem, self.z_field)
        if self.invert_z:
            z = -np.asarray(z, dtype=np.float64)
            print("已启用 --invert-z：高程点 Z 取反（如海图水深 → 负高程）")
        boundary_geoms = load_boundary_polygons_3857(self.boundary_geojson)
        print(
            f"boundary: {self.boundary_geojson} "
            f"（{len(boundary_geoms)} 个 Polygon/MultiPolygon），栅格范围仅由此 + buffer 决定"
        )

        arr, aff, width, height = tin_rasterize_to_3857(
            lon,
            lat,
            z,
            grid_res_m=self.grid_res_m,
            bounds_buffer_m=self.bounds_buffer_m,
            boundary_geoms_3857=boundary_geoms,
        )
        arr = np.where(np.isnan(arr), 0.0, arr).astype(np.float32)

        profile = {
            "driver": "GTiff",
            "dtype": rasterio.float32,
            "width": width,
            "height": height,
            "count": 1,
            "crs": "EPSG:3857",
            "transform": aff,
            "nodata": None,
            "compress": "deflate",
            "tiled": True,
            "blockxsize": 256,
            "blockysize": 256,
            "BIGTIFF": "IF_SAFER",
        }
        with rasterio.open(out_path, "w", **profile) as dst:
            dst.write(arr, 1)

        print(
            f"TIN 栅格化完成: {out_path} ({width}×{height}, 分辨率≈{self.grid_res_m} m)；"
            "网格外区域已按 boundary 掩膜清零"
        )
        return out_path

    def _source_raster_path(self) -> str:
        if self.input_type == "geojson":
            return self._tin_geojson_to_tif_3857()
        return self.dem

    def fill_nodata(self) -> str:
        os.makedirs(self.tmp, exist_ok=True)
        filled_file = os.path.join(self.tmp, f"{self._stem}_without_nodata.tif")
        print(f"填充 NODATA（无效像元 → 0 m）: {filled_file}")
        if os.path.exists(filled_file):
            os.remove(filled_file)

        src_path = self._source_raster_path()

        with rasterio.open(src_path) as src:
            data = src.read(1).astype(np.float32)
            mask_invalid = np.isnan(data)
            nodata = src.nodata
            if nodata is not None:
                if np.isnan(np.float32(nodata)):
                    mask_invalid |= np.isnan(data)
                else:
                    mask_invalid |= data == np.float32(nodata)
            # GeoJSON 流程已在 TIN 前对 Z 取反；此处仅对「原始栅格」输入取反，避免二次取反
            if self.invert_z and self.input_type == "tif":
                data = np.where(mask_invalid, data, -data)
                print("已启用 --invert-z：栅格有效像元高程取反")
            data[mask_invalid] = 0.0

            src_crs = src.crs
            if src_crs is None:
                raise ValueError("栅格缺少 CRS，无法处理。")

            if src_crs.to_epsg() == 3857:
                profile = _gtiff_profile_from_source(
                    src.profile,
                    dtype=rasterio.float32,
                    count=1,
                    nodata=None,
                    compress="deflate",
                    tiled=True,
                    BIGTIFF="IF_SAFER",
                )
                with rasterio.open(filled_file, "w", **profile) as dst:
                    dst.write(data, 1)
            else:
                dst_transform, width, height = calculate_default_transform(
                    src_crs,
                    "EPSG:3857",
                    src.width,
                    src.height,
                    *src.bounds,
                )
                dst_arr = np.zeros((height, width), dtype=np.float32)
                reproject(
                    source=data,
                    destination=dst_arr,
                    src_transform=src.transform,
                    src_crs=src_crs,
                    dst_transform=dst_transform,
                    dst_crs="EPSG:3857",
                    resampling=Resampling.bilinear,
                )
                profile = _gtiff_profile_from_source(
                    src.profile,
                    dtype=rasterio.float32,
                    count=1,
                    crs="EPSG:3857",
                    transform=dst_transform,
                    width=width,
                    height=height,
                    nodata=None,
                    compress="deflate",
                    tiled=True,
                    BIGTIFF="IF_SAFER",
                )
                with rasterio.open(filled_file, "w", **profile) as dst:
                    dst.write(dst_arr, 1)

        print(f"filled NODATA (invalid → 0 m): {filled_file}")
        return filled_file

    def rgbify(self, filled_dem: str) -> str:
        """单波段高程 → 三波段 uint8 Terrain-RGB GeoTIFF（rasterio 写入）。"""
        rgbified_dem = os.path.join(self.tmp, f"{self._stem}_RGB.tif")
        print(f"RGB 编码高程栅格: {rgbified_dem}")
        if os.path.exists(rgbified_dem):
            os.remove(rgbified_dem)

        with rasterio.open(filled_dem) as src:
            if src.crs is None or src.crs.to_epsg() != 3857:
                raise ValueError("rgbify 输入须为 EPSG:3857，请先执行 fill_nodata。")
            h = src.read(1).astype(np.float32)
            r, g, b = height_array_to_rgb(h)
            profile = _gtiff_profile_from_source(
                src.profile,
                dtype=rasterio.uint8,
                count=3,
                nodata=None,
            )
            with rasterio.open(rgbified_dem, "w", **profile) as dst:
                dst.write(r, 1)
                dst.write(g, 2)
                dst.write(b, 3)

        print(f"rgbified (rasterio): {rgbified_dem}")
        return rgbified_dem

    def _read_tile_rgb(
        self,
        rgb_path: str,
        tile: mercantile.Tile,
    ) -> np.ndarray:
        """从 Terrain-RGB GeoTIFF 读取一块 XYZ 瓦片，形状 (tile_size, tile_size, 3) uint8。"""
        tile_bounds = mercantile.xy_bounds(tile)
        ts = self.tile_size
        fr, fg, fb = self._fill_r, self._fill_g, self._fill_b

        with rasterio.open(rgb_path) as src:
            if src.crs is None or src.crs.to_epsg() != 3857:
                raise ValueError("RGB 栅格须为 EPSG:3857。")

            window = from_bounds(
                tile_bounds.left,
                tile_bounds.bottom,
                tile_bounds.right,
                tile_bounds.top,
                transform=src.transform,
            )
            r = src.read(
                1,
                window=window,
                out_shape=(ts, ts),
                boundless=True,
                fill_value=fr,
                resampling=Resampling.nearest,
            )
            g = src.read(
                2,
                window=window,
                out_shape=(ts, ts),
                boundless=True,
                fill_value=fg,
                resampling=Resampling.nearest,
            )
            b = src.read(
                3,
                window=window,
                out_shape=(ts, ts),
                boundless=True,
                fill_value=fb,
                resampling=Resampling.nearest,
            )

        return np.dstack([r, g, b]).astype(np.uint8)

    def _write_tile_png(self, rgb: np.ndarray, path: str) -> None:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        Image.fromarray(rgb, mode="RGB").save(path, format="PNG", compress_level=6)

    def _process_one_tile(self, rgbified_dem: str, tile: mercantile.Tile) -> None:
        tile_dir = os.path.join(self.dist, str(tile.z), str(tile.x))
        tile_path = os.path.join(tile_dir, f"{tile.y}.png")
        if os.path.exists(tile_path):
            return
        rgb = self._read_tile_rgb(rgbified_dem, tile)
        self._write_tile_png(rgb, tile_path)


    def _read_dem_tile_rgb(
        self,
        dem_path: str,
        tile: mercantile.Tile,
    ) -> np.ndarray:
        """Read one XYZ tile directly from a DEM and encode it as Terrain-RGB."""
        tile_bounds = mercantile.xy_bounds(tile)
        ts = self.tile_size
        dst_transform = transform_from_bounds(
            tile_bounds.left,
            tile_bounds.bottom,
            tile_bounds.right,
            tile_bounds.top,
            ts,
            ts,
        )

        with rasterio.open(dem_path) as src:
            if src.crs is None:
                raise ValueError("DEM raster is missing CRS.")

            nodata = src.nodata
            dst = np.full((ts, ts), np.nan, dtype=np.float32)
            reproject(
                source=rasterio.band(src, 1),
                destination=dst,
                src_transform=src.transform,
                src_crs=src.crs,
                src_nodata=nodata,
                dst_transform=dst_transform,
                dst_crs="EPSG:3857",
                dst_nodata=np.nan,
                resampling=Resampling.bilinear,
            )

        invalid = np.isnan(dst)
        if nodata is not None and not np.isnan(np.float32(nodata)):
            invalid |= dst == np.float32(nodata)
        if self.invert_z and self.input_type == "tif":
            dst = np.where(invalid, dst, -dst)
        dst[invalid] = 0.0

        r, g, b = height_array_to_rgb(dst)
        return np.dstack([r, g, b]).astype(np.uint8)

    def _process_one_dem_tile(self, dem_path: str, tile: mercantile.Tile) -> None:
        tile_dir = os.path.join(self.dist, str(tile.z), str(tile.x))
        tile_path = os.path.join(tile_dir, f"{tile.y}.png")
        if os.path.exists(tile_path):
            self._debug(f"skip existing tile z={tile.z} x={tile.x} y={tile.y}")
            return
        self._debug(f"start tile z={tile.z} x={tile.x} y={tile.y}")
        rgb = self._read_dem_tile_rgb(dem_path, tile)
        self._write_tile_png(rgb, tile_path)
        self._debug(f"wrote tile z={tile.z} x={tile.x} y={tile.y} -> {tile_path}")

    @staticmethod
    def _clamp_web_mercator_lonlat_bounds(
        west: float,
        south: float,
        east: float,
        north: float,
    ) -> tuple[float, float, float, float]:
        max_lat = 85.0511287798066
        return (
            max(-180.0, min(180.0, west)),
            max(-max_lat, min(max_lat, south)),
            max(-180.0, min(180.0, east)),
            max(-max_lat, min(max_lat, north)),
        )

    def generate_tiles_from_dem(self) -> str:
        """Generate XYZ Terrain-RGB PNG tiles directly from the source DEM."""
        self._debug("starting per-tile DEM pipeline")
        if os.path.exists(self.dist):
            self._debug(f"removing existing output directory: {self.dist}")
            shutil.rmtree(self.dist)
        os.makedirs(self.dist, exist_ok=True)

        dem_path = self._source_raster_path()
        self._debug(f"source raster path: {dem_path}")
        with rasterio.open(dem_path) as src:
            self.elevation_range = (float(src.read(1, masked=True).min()), float(src.read(1, masked=True).max()))
            if self.invert_z:
                self.elevation_range = (-self.elevation_range[1], -self.elevation_range[0])
            if src.crs is None:
                raise ValueError("DEM raster is missing CRS.")
            self._debug(
                f"source raster: crs={src.crs}, size={src.width}x{src.height}, "
                f"bounds={src.bounds}, nodata={src.nodata}"
            )
            west, south, east, north = transform_bounds(
                src.crs, "EPSG:4326", *src.bounds, densify_pts=21
            )
            self._debug(f"transformed lon/lat bounds: {(west, south, east, north)}")
        west, south, east, north = self._clamp_web_mercator_lonlat_bounds(
            west, south, east, north
        )
        self._debug(f"clamped WebMercator lon/lat bounds: {(west, south, east, north)}")

        tiles: list[mercantile.Tile] = []
        for z in range(self._zoom_min, self._zoom_max + 1):
            z_tiles = list(mercantile.tiles(west, south, east, north, zooms=z))
            self._debug(f"zoom {z}: {len(z_tiles)} tiles")
            tiles.extend(z_tiles)

        print(
            f"per-tile DEM pipeline: zoom {self._zoom_min}-{self._zoom_max}, "
            f"{len(tiles)} tiles, tile={self.tile_size}, workers={self.max_workers}"
        )
        if self.invert_z and self.input_type == "tif":
            print("enabled --invert-z: valid DEM pixels are negated per tile")

        progress_interval = 25 if self.debug else 200
        self._debug(f"submitting {len(tiles)} tile jobs")
        with futures.ThreadPoolExecutor(max_workers=self.max_workers) as ex:
            wait = [ex.submit(self._process_one_dem_tile, dem_path, t) for t in tiles]
            for i, fut in enumerate(futures.as_completed(wait), 1):
                fut.result()
                if i % progress_interval == 0 or i == len(tiles):
                    print(f"progress: {i}/{len(tiles)}", flush=True)

        print(f"tiles written: {self.dist}")
        return self.dist

    def generate_tiles(self, rgbified_dem: str) -> str:
        """使用 mercantile + rasterio 生成 XYZ PNG 瓦片。"""
        if os.path.exists(self.dist):
            shutil.rmtree(self.dist)
        os.makedirs(self.dist, exist_ok=True)

        with rasterio.open(rgbified_dem) as src:
            west, south, east, north = transform_bounds(
                src.crs, "EPSG:4326", *src.bounds
            )

        tiles: list[mercantile.Tile] = []
        for z in range(self._zoom_min, self._zoom_max + 1):
            tiles.extend(mercantile.tiles(west, south, east, north, zooms=z))

        print(
            f"切片: zoom {self._zoom_min}-{self._zoom_max}, "
            f"{len(tiles)} 张, tile={self.tile_size}, workers={self.max_workers}"
        )

        with futures.ThreadPoolExecutor(max_workers=self.max_workers) as ex:
            wait = [
                ex.submit(self._process_one_tile, rgbified_dem, t) for t in tiles
            ]
            for i, fut in enumerate(futures.as_completed(wait), 1):
                fut.result()
                if i % 200 == 0:
                    print(f"进度: {i}/{len(tiles)}")

        print(f"瓦片已写入: {self.dist}")
        return self.dist

    def gdal2tiles(self, rgbified_dem: str) -> str:
        return self.generate_tiles(rgbified_dem)

