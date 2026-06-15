# EncTiler

一个用于将 S-57 `.000` 海图数据批量转换为 `mbtiles` 的脚本工具。  
核心入口：`main.py`。

## 环境依赖

运行前请确保以下依赖可用：

- `tippecanoe` 容器  
脚本通过 `tippecanoe.cmd` 生成矢量瓦片（`mbtiles`）。
- `GDAL` 环境（本机）  
需要可直接执行 `ogr2ogr` 命令（用于从 `sqlite` 导出各图层 `geojson`）。
- `pip install enc2db`  
https://pypi.org/project/enc2db/ py>=3.8 

## 使用

```py
buildEncMbtiles(
    chart_files=["D:\\myProject\\Biye\\cpp\\Enc2VectorDB\\data\\US3SC1CB\\ENC_ROOT\\US3SC1CB\\US3SC1CB.000"],
    base_zoom= 8,
    workdir=Path("./"),
)
```

## 发布瓦片
```py
python release.py D:\myProject\2026\viz-mono\packages\viz-builder\enc-builder\output\merged.mbtiles 8080
```