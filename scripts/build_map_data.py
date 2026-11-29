#!/usr/bin/env python3
"""
Static map builder for the Interactive Illustrated City Map (Map 1).
Reads bounding box and city tier (1, 2, or 3) from `data/city_profile.json`
and writes projected SVG geometry (< 600 KB) to `data/map_geo.json`.

Tier scaling:
- Tier 1 (Town): OSM 0.6 /map.json (fallback Overpass) including residential roads.
- Tier 2 (Mid-Size): Overpass QL for trunk|primary|secondary|tertiary + water + rail.
- Tier 3 (Metro): Overpass QL for motorway|trunk|primary|secondary + major water + rail/metro.
"""

from __future__ import annotations

import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROFILE_PATH = ROOT / "data" / "city_profile.json"
OUT_GEO_PATH = ROOT / "data" / "map_geo.json"

BOARD_W = 2400
BOARD_H = 2350
PAD = 80
MAX_BYTES = 600 * 1024


def load_profile() -> tuple[dict, int]:
    profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    tier = int(profile.get("tier", 1))
    bbox = profile.get("map_bbox")
    if not bbox:
        coords = profile.get("coordinates") or {"lat": 28.6139, "lon": 77.2090}
        lat, lon = float(coords["lat"]), float(coords["lon"])
        half_deg = {1: 0.03, 2: 0.07, 3: 0.14}.get(tier, 0.04)
        bbox = {
            "south": round(lat - half_deg, 5),
            "west": round(lon - half_deg, 5),
            "north": round(lat + half_deg, 5),
            "east": round(lon + half_deg, 5),
        }
    return bbox, tier


def make_projector(bbox: dict):
    mid_lat = (bbox["south"] + bbox["north"]) / 2.0
    cos_lat = math.cos(math.radians(mid_lat))
    span_x = max(1e-6, (bbox["east"] - bbox["west"]) * cos_lat)
    span_y = max(1e-6, bbox["north"] - bbox["south"])
    scale = min((BOARD_W - 2 * PAD) / span_x, (BOARD_H - 2 * PAD) / span_y)
    off_x = (BOARD_W - span_x * scale) / 2.0
    off_y = (BOARD_H - span_y * scale) / 2.0

    def project(lat: float, lon: float) -> tuple[float, float]:
        x = off_x + (lon - bbox["west"]) * cos_lat * scale
        y = off_y + (bbox["north"] - lat) * scale
        return (round(x, 1), round(y, 1))

    meta = {
        "south": bbox["south"],
        "west": bbox["west"],
        "north": bbox["north"],
        "east": bbox["east"],
        "cosLat": round(cos_lat, 8),
        "scale": round(scale, 4),
        "offX": round(off_x, 2),
        "offY": round(off_y, 2),
    }
    return project, meta


def simplify_pts(pts: list[tuple[float, float]], min_dist: float = 4.0) -> list[tuple[float, float]]:
    if len(pts) <= 2:
        return pts
    out = [pts[0]]
    for p in pts[1:-1]:
        if math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) >= min_dist:
            out.append(p)
    out.append(pts[-1])
    return out


def pts_to_svg_d(pts: list[tuple[float, float]], closed: bool = False) -> str:
    if len(pts) < 2:
        return ""
    parts = [f"M{pts[0][0]},{pts[0][1]}"]
    for x, y in pts[1:]:
        parts.append(f"L{x},{y}")
    if closed:
        parts.append("Z")
    return "".join(parts)


def fetch_osm(bbox: dict, tier: int) -> dict:
    s, w, n, e = bbox["south"], bbox["west"], bbox["north"], bbox["east"]
    headers = {"User-Agent": "CityPortalTemplate/1.0 (static map builder)"}

    if tier == 1:
        osm_url = f"https://api.openstreetmap.org/api/0.6/map.json?bbox={w},{s},{e},{n}"
        try:
            print(f"Tier 1: Fetching OSM 0.6 map from {osm_url} ...")
            req = urllib.request.Request(osm_url, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as err:
            print(f"OSM 0.6 API failed ({err}), falling back to Overpass...")

    road_regex = {
        1: "^(trunk|primary|secondary|tertiary|unclassified|residential)$",
        2: "^(trunk|primary|secondary|tertiary)$",
        3: "^(motorway|trunk|primary|secondary)$",
    }.get(tier, "^(trunk|primary|secondary)$")

    ql = f"""
    [out:json][timeout:45];
    (
      way["highway"~"{road_regex}"]({s},{w},{n},{e});
      way["railway"~"^(rail|subway|light_rail)$"]({s},{w},{n},{e});
      way["natural"="water"]({s},{w},{n},{e});
      way["waterway"~"^(river|canal)$"]({s},{w},{n},{e});
    );
    out body;
    >;
    out skel qt;
    """
    data = urllib.parse.urlencode({"data": ql}).encode("utf-8")
    for url in [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
    ]:
        try:
            print(f"Tier {tier}: Querying Overpass {url} ...")
            req = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(req, timeout=45) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as err:
            print(f"Overpass {url} failed: {err}")
    raise RuntimeError("Could not fetch OSM geometry from OSM 0.6 or Overpass")


def build_payload(elements: list[dict], project, proj_meta: dict, min_dist: float) -> dict:
    nodes = {el["id"]: (el["lat"], el["lon"]) for el in elements if el["type"] == "node"}
    roads = {"major": [], "secondary": [], "local": []}
    rail_paths = []
    water_polys = []
    water_lines = []

    for el in elements:
        if el["type"] != "way" or "nodes" not in el:
            continue
        tags = el.get("tags", {})
        coords = [nodes[nid] for nid in el["nodes"] if nid in nodes]
        if len(coords) < 2:
            continue
        pts = simplify_pts([project(lat, lon) for lat, lon in coords], min_dist=min_dist)
        hw = tags.get("highway")
        if hw in ("motorway", "trunk", "primary", "trunk_link", "primary_link"):
            roads["major"].append(pts_to_svg_d(pts))
        elif hw in ("secondary", "tertiary", "secondary_link"):
            roads["secondary"].append(pts_to_svg_d(pts))
        elif hw in ("unclassified", "residential"):
            roads["local"].append(pts_to_svg_d(pts))
        elif tags.get("railway") in ("rail", "subway", "light_rail"):
            rail_paths.append(pts_to_svg_d(pts))
        elif tags.get("natural") == "water":
            water_polys.append(pts_to_svg_d(pts, closed=True))
        elif tags.get("waterway") in ("river", "stream", "canal"):
            water_lines.append(pts_to_svg_d(pts))

    return {
        "source": "OpenStreetMap contributors (ODbL)",
        "board": {"width": BOARD_W, "height": BOARD_H},
        "projection": proj_meta,
        "cityBoundary": "",
        "roads": roads,
        "rail": rail_paths,
        "waterPolys": water_polys,
        "waterLines": water_lines,
        "vehicleRoutes": {"major": [], "secondary": [], "rail": []},
    }


def main() -> int:
    bbox, tier = load_profile()
    project, proj_meta = make_projector(bbox)
    osm = fetch_osm(bbox, tier)
    elements = osm.get("elements", [])
    print(f"Received {len(elements)} OSM elements")

    # Adaptive simplification to enforce the < 600 KB ceiling
    for min_dist in (3.5, 6.0, 10.0, 16.0):
        payload = build_payload(elements, project, proj_meta, min_dist=min_dist)
        raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        if len(raw) <= MAX_BYTES or min_dist == 16.0:
            OUT_GEO_PATH.write_bytes(raw)
            print(f"Wrote {OUT_GEO_PATH} ({len(raw) / 1024:.1f} KB, min_dist={min_dist})")
            return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
