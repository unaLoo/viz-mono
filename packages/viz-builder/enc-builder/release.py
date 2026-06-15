#!/usr/bin/env python3
"""
MBTiles tile server — 零外部依赖
Usage: python server.py path/to/file.mbtiles [port]
"""

import gzip
import json
import sqlite3
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

DB: sqlite3.Connection | None = None
PORT: int = 8080


def open_mbtiles(path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def get_metadata() -> dict:
    rows = DB.execute("SELECT name, value FROM metadata").fetchall()
    return {r["name"]: r["value"] for r in rows}


def get_tile(z: int, x: int, y: int) -> bytes | None:
    tms_y = (1 << z) - 1 - y  # XYZ → TMS Y轴翻转
    row = DB.execute(
        "SELECT tile_data FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?",
        (z, x, tms_y),
    ).fetchone()
    return row["tile_data"] if row else None


def build_tilejson(meta: dict, host: str) -> dict:
    """按 TileJSON 3.0 规范组装"""

    # bounds: "left,bottom,right,top"
    bounds = [-180, -85.051129, 180, 85.051129]
    if "bounds" in meta:
        try:
            bounds = [float(v) for v in meta["bounds"].split(",")]
        except ValueError:
            pass

    # center: "lon,lat,zoom"
    center = None
    if "center" in meta:
        try:
            parts = [float(v) for v in meta["center"].split(",")]
            center = parts  # [lon, lat, zoom]
        except ValueError:
            pass

    tilejson = {
        "tilejson": "3.0.0",
        "name":        meta.get("name", ""),
        "description": meta.get("description", ""),
        "version":     meta.get("version", "1.0.0"),
        "attribution": meta.get("attribution", ""),
        "scheme":      "xyz",
        "tiles":       [f"http://{host}/tiles/{{z}}/{{x}}/{{y}}.pbf"],
        "minzoom":     int(meta.get("minzoom", 0)),
        "maxzoom":     int(meta.get("maxzoom", 22)),
        "bounds":      bounds,
        "format":      meta.get("format", "pbf"),
    }

    if center:
        tilejson["center"] = center

    # vector_layers —— mbtiles 里可能存了 json 字段
    if "json" in meta:
        try:
            extra = json.loads(meta["json"])
            if "vector_layers" in extra:
                tilejson["vector_layers"] = extra["vector_layers"]
        except (json.JSONDecodeError, TypeError):
            pass

    return tilejson


class Handler(BaseHTTPRequestHandler):

    def do_GET(self):
        path = self.path.split("?")[0]

        if path.startswith("/tiles/") and path.endswith(".pbf"):
            self._serve_tile(path)
        elif path in ("/tilejson", "/tilejson.json"):
            self._serve_tilejson()
        elif path == "/metadata":
            self._serve_metadata()
        else:
            self._send(404, "text/plain", b"Not found")

    # ── 瓦片 ──────────────────────────────────────────────────────
    def _serve_tile(self, path: str):
        try:
            parts = path.removeprefix("/tiles/").removesuffix(".pbf").split("/")
            z, x, y = int(parts[0]), int(parts[1]), int(parts[2])
        except (ValueError, IndexError):
            self._send(400, "text/plain", b"Bad tile coordinates")
            return

        data = get_tile(z, x, y)
        if data is None:
            self._send(404, "text/plain", b"Tile not found")
            return

        if data[:2] != b"\x1f\x8b":
            data = gzip.compress(data)

        self.send_response(200)
        self.send_header("Content-Type", "application/x-protobuf")
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "public, max-age=86400")
        self.end_headers()
        self.wfile.write(data)

    # ── TileJSON ──────────────────────────────────────────────────
    def _serve_tilejson(self):
        host = self.headers.get("Host", f"localhost:{PORT}")
        body = json.dumps(build_tilejson(get_metadata(), host), ensure_ascii=False, indent=2).encode()
        self._send(200, "application/json", body)

    # ── 原始 metadata ─────────────────────────────────────────────
    def _serve_metadata(self):
        body = json.dumps(get_metadata(), ensure_ascii=False, indent=2).encode()
        self._send(200, "application/json", body)

    def _send(self, code: int, ctype: str, body: bytes):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python server.py <file.mbtiles> [port]")
        sys.exit(1)

    mbtiles = Path(sys.argv[1])
    PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8080

    if not mbtiles.exists():
        print(f"File not found: {mbtiles}")
        sys.exit(1)

    DB = open_mbtiles(str(mbtiles))
    print(f"Serving  {mbtiles.name}")
    print(f"Tiles    http://localhost:{PORT}/tiles/{{z}}/{{x}}/{{y}}.pbf")
    print(f"TileJSON http://localhost:{PORT}/tilejson.json")

    HTTPServer(("0.0.0.0", PORT), Handler).serve_forever()