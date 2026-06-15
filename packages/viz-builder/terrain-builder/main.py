import argparse
from pathlib import Path

from dem2terrainrgb import Dem2TerrainRgb, infer_input_type
from write_description import write_description

def get_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="terrainTiler",
        description="DEM → Terrain-RGB XYZ 瓦片（rasterio + mercantile，无 gdal2tiles/rio 命令行依赖）",
    )
    parser.add_argument(
        "--dem",
        required=True,
        help="输入路径：高程 GeoTIFF，或高程点 GeoJSON（Point/MultiPoint；TIN 插值栅格化）",
    )
    parser.add_argument(
        "--input-type",
        choices=["auto", "tif", "geojson"],
        default="auto",
        help="输入类型；auto 按扩展名 .tif/.geojson 推断",
    )
    parser.add_argument(
        "--geojson-z-field",
        default="elevation",
        help="GeoJSON 高程属性字段名（无几何 Z 时使用）",
    )
    parser.add_argument(
        "--grid-res-m",
        type=float,
        default=10.0,
        help="GeoJSON→栅格时在 EPSG:3857 下的像元边长约（米）",
    )
    parser.add_argument(
        "--bounds-buffer-m",
        type=float,
        default=0.0,
        help="仅 GeoJSON 流程：boundary 外包矩形在四周外扩的米数（栅格范围以 boundary 为准）",
    )
    parser.add_argument(
        "--boundary",
        default=None,
        help="与高程点 GeoJSON 联用时必填：范围/掩膜面 GeoJSON（Polygon/MultiPolygon，EPSG:4326）",
    )
    parser.add_argument("--dist", required=True, help="瓦片输出目录（XYZ: z/x/y.png）")
    parser.add_argument("--tmp", default="./tmp", help="中间文件目录")
    parser.add_argument(
        "--zoom",
        default="5-15",
        help='缩放级别范围，如 "5-15"',
    )
    parser.add_argument(
        "--tile-size",
        type=int,
        default=256,
        help="瓦片边长像素，默认 256（与 hydroTiler 一致）；旧 gdal2tiles 示例曾为 512",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=8,
        help="并行切片线程数",
    )
    parser.add_argument(
        "--invert-z",
        action="store_true",
        help="对高程取反（×−1）。海图 SOUNDG 等常以正数表示水深，"
        "取反后与常规「陆上为正、水下为负」米制高程一致，便于 Terrain-RGB",
    )
    parser.add_argument(
        "--debug",
        "--debvug",
        dest="debug",
        action="store_true",
        help="输出更详细的处理阶段、瓦片枚举和进度日志",
    )
    return parser


def main() -> None:
    parser = get_parser()
    args = parser.parse_args()

    input_type = None if args.input_type == "auto" else args.input_type
    resolved = infer_input_type(args.dem) if input_type is None else input_type
    if resolved == "geojson" and not args.boundary:
        parser.error("高程点 GeoJSON 输入必须提供 --boundary（范围面 GeoJSON）")
    if resolved == "tif" and args.boundary:
        parser.error("GeoTIFF 输入不能使用 --boundary，处理范围以栅格为准")

    dem2terrain = Dem2TerrainRgb(
        args.dem,
        args.dist,
        args.tmp,
        zoom=args.zoom,
        tile_size=args.tile_size,
        max_workers=args.workers,
        input_type=input_type,
        z_field=args.geojson_z_field,
        grid_res_m=args.grid_res_m,
        bounds_buffer_m=args.bounds_buffer_m,
        boundary_geojson=args.boundary,
        invert_z=args.invert_z,
        debug=args.debug,
    )
    dem2terrain.generate_tiles_from_dem()
    
    write_description(
        output_dir=Path(dem2terrain.dist),
        elevation_range=dem2terrain.elevation_range,
        mask_file=dem2terrain.boundary_geojson or None,
    )
    
    


if __name__ == "__main__":
    main()
