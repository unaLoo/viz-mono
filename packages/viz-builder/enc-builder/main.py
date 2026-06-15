from enc2db import process
from db2mvt import build_from_sqlite
from clean import clean_directory
from writeDescription import write_description
from pathlib import Path

def buildEncMbtiles(chart_files: list[str], base_zoom: int, workdir: Path):
    # output dir
    output_dir = workdir / "output"
    data_dir = workdir / "data"
    output_dir.mkdir(parents=True, exist_ok=True)
    
    # gendb 
    db_path = output_dir / "enc.sqlite"

    process(
        db_path=str(db_path),
        chart_files=chart_files
    )

    # genmvt
    build_from_sqlite(
        sqlite_path=db_path,
        workdir=workdir,
        dataset_name="demo",
        output_dir=output_dir,
        tile_zoom=base_zoom,
        skip_empty=True)
    
    # clean
    clean_directory(data_dir, output_dir)
    
    # write json
    write_description(output_dir, output_dir / "merged.mbtiles", name='enc')
    
    pass


if __name__ == "__main__":
    
    workdir=Path("./")
    buildEncMbtiles(
        chart_files=["D:\\myProject\\Biye\\cpp\\Enc2VectorDB\\data\\US5SEABK\\ENC_ROOT\\US5SEABK\\US5SEABK.000"],
        base_zoom= 10,
        workdir=workdir,
    )
    