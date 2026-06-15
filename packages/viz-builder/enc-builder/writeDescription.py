from pathlib import Path
import sqlite3
import datetime
import json, uuid, datetime

def read_bounds_from_mbtiles(mbtiles_path: Path) -> list[float] | None:
    conn = sqlite3.connect(mbtiles_path)
    row = conn.execute(
        "SELECT value FROM metadata WHERE name = 'bounds'"
    ).fetchone()
    conn.close()
    if row:
        return [float(v) for v in row[0].split(',')]
    return None

def write_description(output_dir: Path, mbtiles_path: Path, name: str):
    # 从 mbtiles 元数据读 bounds
    bounds = read_bounds_from_mbtiles(mbtiles_path)  # -> [minLng, minLat, maxLng, maxLat]

    desc = {
        "version": "1.0",
        "id": str(uuid.uuid4()),
        "name": name,
        "type": "ENC",
        "createdAt":datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z',
        "bounds": bounds,
        "resource": {
            "tileJsonUrl": "http://localhost:8080/tilejson.json",
            "iconBaseUrl": "https://localhost:3001/static/all"
        },
        "style": {
            "theme":         "DAY_BRIGHT",
            "showLand":      True,
            "showSoundings": True,
            "encLevel":      1
        }
    }

    (output_dir / "enc.description.json").write_text(
        json.dumps(desc, indent=2, ensure_ascii=False))