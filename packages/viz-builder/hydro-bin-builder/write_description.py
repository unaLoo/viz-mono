import json, uuid, datetime
from pathlib import Path

def write_description(output_dir: Path, uv_files: list[str], station_file: str, 
                      mask_file: str | None = None):
    base = {
        "version": "1.0",
        "id": str(uuid.uuid4()),
        "createdAt":datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z',
        "bounds": None,   # 如果你有 bounds 信息可以填入
        "resource": {
            "station": f"./{station_file}",
            "uvs": [f"./{f}" for f in uv_files],
            **({"maskGeojson": f"./{mask_file}"} if mask_file else {})
        }
    }

    # screen_flow.description.json
    screen = base | {
        "name": f"{output_dir.name} - ScreenSpaceFlow",
        "type": "SCREEN_FLOW",
        "style": {
            "particleNum": 65536,
            "velocityFactor": 10.0,
            "aaWidth": 1.0,
            "fillWidth": 2.0,
            "fadeFactor": 0.97,
            "framePerStep": 120,
        }
    }

    # euler_flow.description.json
    euler = base | {
        "name": f"{output_dir.name} - EulerFlow",
        "type": "EULER_FLOW",
        "style": {
            "gridNumPerRow": 50,
            "gridNumPerCol": 30,
            "velocityFactor": 300.0,
            "arrowAngle": 30,
            "arrowLength": 7,
            "fillWidth": 0.5,
            "aaWidth": 2.0,
            "arrowColor": [255, 255, 255],
            "framePerStep": 120,
            "steady": False,
        }
    }

    (output_dir / "screen_flow.description.json").write_text(
        json.dumps(screen, indent=2, ensure_ascii=False))
    (output_dir / "euler_flow.description.json").write_text(
        json.dumps(euler, indent=2, ensure_ascii=False))