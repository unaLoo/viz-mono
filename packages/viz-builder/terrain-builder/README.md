# terrainTiler

将 DEM（GeoTIFF）或高程点 GeoJSON + boundary 转为 Mapbox Terrain-RGB 风格的 XYZ 瓦片（PNG）。

## 依赖

Python 环境需安装：`rasterio`、`mercantile`、`numpy`、`scipy`、`Pillow` 等，可用：

```bash
pip install -r requirements.txt
```

## 以 GeoTIFF 为输入

**以栅格自身范围、分辨率与 CRS 为准**

```bash
python main.py --dem ./data/dem.tif --dist ./tiles --zoom 1-9 --invert-z
```

扩展名为 `.tif` / `.tiff` 时，`--input-type` 可省略（默认 `auto` 会识别为栅格）。若扩展名不标准，可显式指定：

```bash
python main.py --dem ./data/elevation.tif --input-type tif --dist ./tiles --zoom 1-9 --tmp ./tmp --invert-z
```

**不要**与 GeoTIFF 同时使用 `--boundary`。

海图 SOUNDG 等导出的栅格常以**正数表示水深**，与常见「高程米、水下为负」相反时，可加 `**--invert-z`**，在读取栅格后对**有效像元**乘以 −1（nodata 仍按原规则置 0）。

```bash
python main.py --dem ./data/soundg.tif --dist ./tiles --zoom 1-9 --invert-z
```

## 以 GeoJSON 高程点为输入

必须同时提供：

1. `**--dem`**：高程点 GeoJSON（`Point` / `MultiPoint`）
2. `**--boundary`**：范围面 GeoJSON（`Polygon` / `MultiPolygon`，坐标 **EPSG:4326**）

高程优先取 Point 坐标第三维（Z）；否则取 `properties` 中由 `--geojson-z-field` 指定的字段（默认 `z`）。

规则栅格范围 **仅** 由 boundary 的外包矩形 + `--bounds-buffer-m` 外扩决定（**不**按点集外包扩图）。去重后的所有高程点须落在该矩形内，否则程序会报错。TIN 插值后再按 **面** 掩膜，多边形外像元为 0 m。

```bash
python main.py ^
  --dem ./data/points.geojson ^
  --boundary ./data/boundary.geojson ^
  --dist ./tiles ^
  --zoom 1-9 ^
  --geojson-z-field z^
  --grid-res-m 10 ^
  --bounds-buffer-m 0 ^
  --tmp ./tmp
  --invert-z
```

点要素 Z 与海图习惯一致（正水深）时，同样可加 `**--invert-z**`（在 TIN 前对点 Z 取反一次）。

在 Linux / macOS 下将行续接符 `^` 换为 `\` 即可。

若文件扩展名不是 `.geojson` / `.json`，请使用 `--input-type geojson`。

## 其他常用参数


| 参数            | 说明                                                                  |
| ------------- | ------------------------------------------------------------------- |
| `--tile-size` | 瓦片像素边长，默认 256                                                       |
| `--workers`   | 并行切片线程数，默认 8                                                        |
| `--invert-z`  | 高程 ×−1；栅格在 `fill_nodata` 时对有效像元取反；GeoJSON 在 TIN 前对 Z 取反（勿重复用于已取反数据） |


## GeoJSON 要求摘要

**高程点（`--dem`）**

- 类型：`FeatureCollection` 或单个 `Feature`。
- 几何：`Point` 或 `MultiPoint`。
- 高程：坐标 `[lon, lat, z]` 的 Z，或 `properties` 中由 `--geojson-z-field` 指定的数值字段。
- 有效点至少 3 个，用于 TIN（EPSG:3857，像元约 `--grid-res-m` 米）。

**范围面（`--boundary`，必填）**

- 类型：`FeatureCollection` 或单个 `Feature`。
- 几何：`Polygon` 或 `MultiPolygon`（WGS84）。
- 与 TIN 栅格同投影后做掩膜；外包矩形用于定义规则格网范围（外加 `--bounds-buffer-m`）。

