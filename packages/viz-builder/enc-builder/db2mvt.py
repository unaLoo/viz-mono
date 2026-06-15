import argparse
import json
import os
import shlex
import shutil
import subprocess
from pathlib import Path

############### Helpers ######################

def run(cmd, cwd=None):
    print(f"==> {cmd}")
    subprocess.run(cmd, shell=True, check=True, cwd=cwd)

def process_geometry(geometry, properties):
    """
    将 3D 几何转为 2D，并提取 Z 到属性
    （来自原 downdim.py）
    """
    if geometry is None:
        return geometry, properties

    geom_type = geometry.get("type")
    coords = geometry.get("coordinates")

    if geom_type == "Point":
        if len(coords) >= 3:
            x, y, z = coords[:3]
            properties["z"] = z
            geometry["coordinates"] = [x, y]
        return geometry, properties

    elif geom_type == "MultiPoint":
        new_coords = []
        z_list = []

        for pt in coords:
            if len(pt) >= 3:
                x, y, z = pt[:3]
                new_coords.append([x, y])
                z_list.append(z)
            else:
                new_coords.append(pt)

        geometry["coordinates"] = new_coords

        # 如果多个点，保存为数组
        if z_list:
            properties["z"] = z_list

        return geometry, properties

    else:
        # 非点类型直接返回
        return geometry, properties


def convert_geojson(input_path: Path, output_path: Path):
    with input_path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    if data["type"] == "FeatureCollection":
        for feature in data["features"]:
            geometry = feature.get("geometry")
            properties = feature.setdefault("properties", {})
            new_geom, new_prop = process_geometry(geometry, properties)
            feature["geometry"] = new_geom
            feature["properties"] = new_prop

    elif data["type"] == "Feature":
        geometry = data.get("geometry")
        properties = data.setdefault("properties", {})
        new_geom, new_prop = process_geometry(geometry, properties)
        data["geometry"] = new_geom
        data["properties"] = new_prop

    else:
        raise ValueError("Unsupported GeoJSON type")

    with output_path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"转换完成: {output_path}")


def geojson_is_empty(input_path: Path) -> bool:
    """
    返回 True 表示该 GeoJSON 没有可用要素。
    主要用于跳过空图层，避免 tippecanoe 直接因 0 features 报错终止。
    """
    if not input_path.exists():
        return True

    with input_path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    if data.get("type") == "FeatureCollection":
        features = data.get("features") or []
        return len(features) == 0

    # Feature 单个要素的情况：只要是 Feature，就认为非空（tippecanoe 再自行判断有效性）
    if data.get("type") == "Feature":
        return False

    # 未知结构：保守起见当作空，避免无限报错
    return True


############### Core ######################

def build_from_sqlite(
    sqlite_path: Path,
    workdir: Path,
    dataset_name: str,
    output_dir: Path,
    tile_zoom,
    skip_empty: bool,
):
    workdir = workdir.resolve()
    sqlite_path = sqlite_path.resolve()
    output_dir = output_dir.resolve()
    data_dir = workdir / "data" / dataset_name

    if not sqlite_path.is_file():
        raise FileNotFoundError(f"找不到输入数据库: {sqlite_path}")
    
    workdir.mkdir(parents=True, exist_ok=True)
    # os.chdir(workdir)

    # 准备目录
    geojson_dir = data_dir / "geojson"
    mbtiles_dir = output_dir / "mbtiles"

    if geojson_dir.exists():
        shutil.rmtree(geojson_dir)
    geojson_dir.mkdir(parents=True, exist_ok=True)

    output_dir.mkdir(parents=True, exist_ok=True)
    mbtiles_dir.mkdir(parents=True, exist_ok=True)

    geojson_rel = geojson_dir.relative_to(workdir).as_posix()
    sqlite_rel = sqlite_path.relative_to(workdir).as_posix()
    mbtiles_rel = mbtiles_dir.relative_to(workdir).as_posix()

    # 1. ogr2ogr 转 GeoJSON（根据原 ogr2ogr.txt）
    ogr2ogr_exe = "C:/Users/19236/.conda/envs/grid/Library/bin/ogr2ogr.exe"
    ogr_template = (
        f"{ogr2ogr_exe} -f GeoJSON ./{geojson_rel}/{{out}}.geojson "
        f"./{sqlite_rel} {{layer}} -t_srs EPSG:4326"
    )

    ogr_jobs = [
        ("area_common_line", "area_common_l_10"),
        ("area_common_point", "area_common_m_10"),
        ("area_common_polygon", "area_common_a_10"),
        ("area_depare", "area_depare_10"),
        ("area_drgare", "area_drgare_10"),
        ("area_lndare", "area_lndare_10"),
        ("area_obstrn", "area_obstrn_10"),
        ("line_common", "line_common_ml_10"),
        ("point_common", "point_common_icon_10"),
        ("point_3d", "point_soundg_10"),
    ]

    for out_name, layer_name in ogr_jobs:
        cmd = ogr_template.format(out=out_name, layer=layer_name)
        run(cmd, cwd=workdir)

    # 2. 降维
    point_3d = geojson_dir / "point_3d.geojson"
    point_soundg = geojson_dir / "point_soundg.geojson"
    convert_geojson(point_3d, point_soundg)

    if point_3d.exists():
        point_3d.unlink()

    # 3. tippecanoe 生成 mbtiles（根据 tippecanoe.txt 的相对路径部分）
    # - 未传入 tile_zoom：默认使用 -zg
    # - 传入 tile_zoom：把 tippecanoe 的缩放参数设为 -z{tile_zoom}
    zoom_flag = f"-z{tile_zoom}" if tile_zoom is not None else "-zg"

    tippecanoe_jobs = [
        ("point_soundg.geojson", "soundg.mbtiles"),
        ("area_common_line.geojson", "area_common_line.mbtiles"),
        ("area_common_point.geojson", "area_common_point.mbtiles"),
        ("area_common_polygon.geojson", "area_common_polygon.mbtiles"),
        ("area_depare.geojson", "area_depare.mbtiles"),
        ("area_drgare.geojson", "area_drgare.mbtiles"),
        ("area_lndare.geojson", "area_lndare.mbtiles"),
        ("area_obstrn.geojson", "area_obstrn.mbtiles"),
        ("line_common.geojson", "line_common.mbtiles"),
        ("point_common.geojson", "point_common.mbtiles"),
    ]

    generated_mbtiles: list[Path] = []

    for in_geojson, out_mbtiles in tippecanoe_jobs:
        input_path = geojson_dir / in_geojson

        if skip_empty and geojson_is_empty(input_path):
            print(f"跳过空图层: {in_geojson}（features 为空或文件不存在）")
            continue

        cmd = (
            f"tippecanoe.cmd -i ./{geojson_rel}/{in_geojson} "
            f"-o ./{mbtiles_rel}/{out_mbtiles} {zoom_flag}"
        )
        run(cmd, cwd=workdir)
        generated_mbtiles.append(mbtiles_dir / out_mbtiles)

    merged_mbtiles = mbtiles_dir / "merged.mbtiles"
    if len(generated_mbtiles) >= 2:
        merge_mbtiles(workdir, generated_mbtiles, merged_mbtiles)
    elif len(generated_mbtiles) == 1:
        print("仅生成 1 个 mbtiles，跳过 merge，使用该单文件作为结果。")
    else:
        print("未生成任何 mbtiles，跳过 merge。")

    print("全部完成。mbtiles 输出目录:", mbtiles_dir)

def merge_mbtiles(workdir: Path, input_mbtiles: list[Path], output_mbtiles: Path):
    """
    使用 tile-join.cmd（Docker tippecanoe）合并多个 mbtiles。
    """
    if len(input_mbtiles) < 2:
        raise ValueError("合并至少需要 2 个 mbtiles 输入")

    input_rel_paths = [f"./{p.relative_to(workdir).as_posix()}" for p in input_mbtiles]
    output_rel_path = f"./{output_mbtiles.relative_to(workdir).as_posix()}"

    cmd = "tile-join.cmd"
    for mb in input_rel_paths:
        cmd += f' -i "{mb}"'
    cmd += f' -f -o "{output_rel_path}"'

    run(cmd, cwd=workdir)
    print(f"合并完成: {output_mbtiles}")

if __name__ == "__main__":
    # parser = argparse.ArgumentParser(description="从 ENC SQLite 数据库生成 MVT MBTiles")
    # parser.add_argument("--sqlite", required=True, help="输入 ENC SQLite 数据库路径")
    # parser.add_argument("--workdir", default="./tmp", help="工作目录，存放中间文件")
    # parser.add_argument("--dataset", default="default_dataset", help="数据集名称，用于组织输出")
    # parser.add_argument("--output", default="./output", help="输出目录，存放生成的 mbtiles")
    # parser.add_argument("--tile-zoom", type=int, help="生成 mbtiles 的缩放级别（默认使用 -zg 自动判断）")
    # parser.add_argument("--skip-empty", action="store_true", help="跳过没有 features 的空 GeoJSON 图层")

    # args = parser.parse_args()

    # build_from_sqlite(
    #     sqlite_path=Path(args.sqlite),
    #     workdir=Path(args.workdir),
    #     dataset_name=args.dataset,
    #     output_dir=Path(args.output),
    #     tile_zoom=args.tile_zoom,
    #     skip_empty=args.skip_empty,
    # )
    
    build_from_sqlite(
        sqlite_path=Path("./enc.sqlite"),
        workdir=Path("./"),
        dataset_name="us1glbdd",
        output_dir=Path("./output"),
        tile_zoom=10,
        skip_empty=True,
    )