import json, uuid, datetime
from pathlib import Path

def write_description(output_dir: Path, elevation_range: tuple[float, float],
                      mask_file: str | None = None):
    desc = {
        "version": "1.0",
        "id": str(uuid.uuid4()),
        "name": output_dir.name,
        "type": "TILE_TERRAIN",
        "createdAt":datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z',
        "resource": {
            "tileURL": "./{z}/{x}/{y}.png",
            **({"maskGeojson": f"./{mask_file}"} if mask_file else {})
        },
        "style": {
            "exaggeration":   5.0,
            "withContour":    True,
            "withLighting":   True,
            "elevationRange": list(elevation_range),
            "shallowColor":   [127, 219, 219],
            "deepColor":      [255, 255, 255],
            "interval": 1,
            "u_contour_factor": 1,
        }
    }
    (output_dir / "terrain.description.json").write_text(
        json.dumps(desc, indent=2, ensure_ascii=False))