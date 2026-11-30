#!/usr/bin/env python3
"""
Static builder for the illustrated city map (Map 1).

Reads the bounding box and tier from data/city_profile.json, downloads
OpenStreetMap geometry from Overpass, and writes projected SVG paths
(under 600 KB) to data/map_geo.json. Run it by hand; it is not part of the refresh.

Large rivers are multipolygon relations, so their rings are stitched together. The
coastline step does nothing for inland towns such as Sullia. Small towns have few
mapped streets, so service roads and streams are included too.

Usage: python3 scripts/build_map_data.py [--osm saved_overpass.json]
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
PROFILE_PATH = ROOT / "data" / "city_profile.json"
ATLAS_PATH = ROOT / "data" / "atlas_snapshot.json"
OUT_PATH = ROOT / "data" / "map_geo.json"

BOARD_W, BOARD_H, PAD = 2400, 2350, 80
# Extra mapped land above the frame, so places near the top have room around them.
# It uses negative y values, so every other coordinate stays the same.
TOP = -360
MAX_BYTES = 600 * 1024
ROADS = {1: "trunk|primary|secondary|tertiary|unclassified|residential", 2: "trunk|primary|secondary|tertiary", 3: "motorway|trunk|primary|secondary"}
# Side streets give the illustrated map its texture. They're joined into longer lines,
# and the shortest are dropped until the file fits the size limit.
SIDE_STREETS = "residential|unclassified|living_street|service|road"
ENDPOINTS = ("https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter")


def make_projector(b: dict):
    cos_lat = math.cos(math.radians((b["south"] + b["north"]) / 2))
    span_x, span_y = (b["east"] - b["west"]) * cos_lat, b["north"] - b["south"]
    scale = min((BOARD_W - 2 * PAD) / span_x, (BOARD_H - 2 * PAD) / span_y)
    off_x, off_y = (BOARD_W - span_x * scale) / 2, (BOARD_H - span_y * scale) / 2

    def project(lat: float, lon: float) -> tuple[float, float]:
        return off_x + (lon - b["west"]) * cos_lat * scale, off_y + (b["north"] - lat) * scale

    meta = {**b, "cosLat": round(cos_lat, 8), "scale": round(scale, 4), "offX": round(off_x, 2), "offY": round(off_y, 2)}
    return project, meta


def fetch_osm(b: dict, tier: int) -> dict:
    # Fetch slightly past the frame so roads and water run off the board edge.
    m = 0.01
    north = b['north'] + m + (PAD - TOP) / ((BOARD_H - 2 * PAD) / (b['north'] - b['south']))
    bb = f"({b['south'] - m},{b['west'] - m},{north},{b['east'] + m})"
    ql = f"""[out:json][timeout:150];
    (way["highway"~"^({ROADS[tier]}|{SIDE_STREETS})$"]{bb};
     way["railway"="rail"]["service"!~"."]{bb};
     way["natural"~"^(water|coastline|beach)$"]{bb};
     relation["natural"="water"]{bb};
     way["waterway"~"^(river|canal|stream)$"]{bb};
     way["leisure"~"^(park|nature_reserve)$"]{bb};
     way["landuse"~"^(forest|orchard|plantation)$"]{bb};
     way["natural"="wood"]{bb};
     node["highway"="traffic_signals"]{bb};);
    out geom;"""
    body = urllib.parse.urlencode({"data": ql}).encode()
    for url in ENDPOINTS:
        try:
            print(f"Querying {url} ...")
            req = urllib.request.Request(url, data=body, headers={"User-Agent": "CityPortalTemplate/1.0 (static map builder)"})
            with urllib.request.urlopen(req, timeout=200) as resp:
                return json.loads(resp.read())
        except Exception as err:  # noqa: BLE001
            print(f"  failed: {err}")
    raise RuntimeError("No Overpass endpoint returned data; data/map_geo.json is unchanged")


def simplify(pts: list, tol: float) -> list:
    """Ramer-Douglas-Peucker, iterative so long coastlines cannot overflow the stack."""
    if len(pts) < 3:
        return pts
    keep = {0, len(pts) - 1}
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        length = math.hypot(x2 - x1, y2 - y1)
        worst, idx = 0.0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / length if length else math.hypot(x - x1, y - y1)
            if d > worst:
                worst, idx = d, i
        if worst > tol:
            keep.add(idx)
            stack += [(a, idx), (idx, b)]
    return [pts[i] for i in sorted(keep)]


def stitch(lines: list[list]) -> list[list]:
    """Join lines that share endpoints into the longest possible chains."""
    rest, chains = [list(l) for l in lines if len(l) > 1], []
    while rest:
        cur, joined = rest.pop(), True
        while joined and cur[0] != cur[-1]:
            joined = False
            for i, other in enumerate(rest):
                if other[0] == cur[-1]:
                    cur += other[1:]
                elif other[-1] == cur[-1]:
                    cur += other[-2::-1]
                elif other[-1] == cur[0]:
                    cur = other[:-1] + cur
                elif other[0] == cur[0]:
                    cur = other[:0:-1] + cur
                else:
                    continue
                rest.pop(i)
                joined = True
                break
        chains.append(cur)
    return chains


def clip_polygon(pts: list) -> list:
    """Clip a ring to the board (Sutherland-Hodgman)."""
    for axis, limit, sign in ((0, 0, 1), (0, BOARD_W, -1), (1, TOP, 1), (1, BOARD_H, -1)):
        out = []
        for i, cur in enumerate(pts):
            prev = pts[i - 1]
            cur_in, prev_in = (cur[axis] - limit) * sign >= 0, (prev[axis] - limit) * sign >= 0
            if cur_in != prev_in:
                t = (limit - prev[axis]) / (cur[axis] - prev[axis])
                out.append((prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])))
            if cur_in:
                out.append(cur)
        pts = out
        if not pts:
            return []
    return pts


def path_d(pts: list, closed: bool = False) -> str:
    return "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + ("Z" if closed else "")


def on_board(pts: list) -> bool:
    return any(-60 <= x <= BOARD_W + 60 and TOP - 60 <= y <= BOARD_H + 60 for x, y in pts)


def line_length(pts: list) -> float:
    return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))


def build(elements: list, project, meta: dict, tol: float, min_street: float) -> dict:
    def pts_of(geom) -> list:
        return [project(g["lat"], g["lon"]) for g in geom if g]

    roads = {"major": [], "secondary": [], "local": []}
    rail, water, lines, parks, beaches, coast = [], [], [], [], [], []
    streets, rail_pts, signals = [], [], []

    def add_poly(bucket: list, pts: list) -> None:
        ring = clip_polygon(simplify(pts, tol))
        if len(ring) > 3:
            bucket.append(path_d(ring, True))

    for el in elements:
        tags = el.get("tags", {})
        if el["type"] == "node":
            x, y = project(el["lat"], el["lon"])
            if tags.get("highway") == "traffic_signals" and 0 <= x <= BOARD_W and 0 <= y <= BOARD_H:
                signals.append([round(x, 1), round(y, 1)])
            continue
        if el["type"] == "relation":
            members = el.get("members", [])
            rings = []
            for role in ("outer", "inner"):
                parts = [pts_of(m["geometry"]) for m in members if m.get("role") == role and m.get("geometry")]
                for ring in stitch(parts):
                    clipped = clip_polygon(simplify(ring, tol))
                    if len(clipped) > 3:
                        rings.append(path_d(clipped, True))
            if rings:
                water.append("".join(rings))  # drawn with fill-rule="evenodd", so islands stay land
            continue
        if not el.get("geometry"):
            continue
        pts = pts_of(el["geometry"])
        if tags.get("natural") == "coastline":
            coast.append(pts)
            continue
        if not on_board(pts):
            continue
        hw = tags.get("highway")
        if hw in SIDE_STREETS.split("|"):
            streets.append(pts)
        elif hw:
            key = "major" if hw in ("motorway", "trunk", "primary") else "secondary" if hw in ("secondary", "tertiary") else "local"
            roads[key].append(path_d(simplify(pts, tol)))
        elif tags.get("railway"):
            rail_pts.append(pts)
            rail.append(path_d(simplify(pts, tol)))
        elif tags.get("natural") == "water":
            add_poly(water, pts)
        elif tags.get("natural") == "beach":
            add_poly(beaches, pts)
        elif tags.get("waterway"):
            lines.append(path_d(simplify(pts, tol)))
        else:
            add_poly(parks, pts)

    for chain in stitch(streets):
        if line_length(chain) >= min_street:
            roads["local"].append(path_d(simplify(chain, max(tol, 1.2))))
    # The longest joined track is the train's route.
    tracks = sorted(stitch(rail_pts), key=line_length, reverse=True)

    # Sea: open coastline chains, joined to the board's west edge. Closed chains are islands.
    sea, islands = "", []
    chains = stitch(coast)
    open_chains = [c for c in chains if c[0] != c[-1]]
    for c in chains:
        if c[0] == c[-1]:
            add_poly(islands, c)
    if open_chains:
        main_chain = max(open_chains, key=lambda c: abs(c[0][1] - c[-1][1]))
        if main_chain[0][1] > main_chain[-1][1]:
            main_chain = main_chain[::-1]  # north to south
        shore = simplify(main_chain, tol)
        top, bottom = min(shore[0][1], TOP) - 50, max(shore[-1][1], BOARD_H) + 50
        ring = [(-50, top), (shore[0][0], top), *shore, (shore[-1][0], bottom), (-50, bottom)]
        sea = path_d(clip_polygon(ring), True)
        print(f"  coastline: {len(chains)} chain(s); main runs y={shore[0][1]:.0f}..{shore[-1][1]:.0f}")

    return {
        "source": "OpenStreetMap contributors (ODbL)",
        "board": {"width": BOARD_W, "height": BOARD_H, "top": TOP},
        "projection": meta,
        "cityBoundary": "",
        "sea": sea,
        "islands": islands,
        "beaches": beaches,
        "parks": parks,
        "roads": roads,
        "rail": rail,
        "waterPolys": water,
        "waterLines": lines,
        "signals": signals,
        "vehicleRoutes": {"rail": [path_d(simplify(t, 1.0)) for t in tracks[:2]]},
    }


def city_boundary(project) -> str:
    """City limits from the atlas snapshot (KGIS), when it has been built."""
    if not ATLAS_PATH.exists():
        return ""
    geom = json.loads(ATLAS_PATH.read_text(encoding="utf-8")).get("cityBoundary")
    if not geom:
        return ""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    out = []
    for poly in polys:
        ring = clip_polygon(simplify([project(lat, lon) for lon, lat in poly[0]], 1.5))
        if len(ring) > 3:
            out.append(path_d(ring, True))
    return "".join(out)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--osm", type=Path, help="use a saved Overpass 'out geom' response")
    ap.add_argument("--save", type=Path, help="save the Overpass response for later use with --osm")
    args = ap.parse_args()
    profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    bbox, tier = profile["map_bbox"], int(profile["tier"])
    project, meta = make_projector(bbox)
    osm = json.loads(args.osm.read_text(encoding="utf-8")) if args.osm else fetch_osm(bbox, tier)
    print(f"{len(osm['elements'])} OSM elements")
    if args.save:
        args.save.write_text(json.dumps(osm), encoding="utf-8")
    boundary = city_boundary(project)
    for tol, min_street in ((0.6, 8), (0.8, 14), (0.8, 22), (1.2, 32), (2.0, 50), (4.0, 90)):
        payload = build(osm["elements"], project, meta, tol, min_street)
        payload["cityBoundary"] = boundary
        raw = json.dumps(payload, separators=(",", ":")).encode()
        if len(raw) <= MAX_BYTES:
            OUT_PATH.write_bytes(raw)
            print(f"Wrote {OUT_PATH.name}: {len(raw) / 1024:.0f} KB (tolerance {tol}, side streets from {min_street} units)")
            return 0
    print("Map data is still over 600 KB; data/map_geo.json is unchanged")
    return 1


if __name__ == "__main__":
    sys.exit(main())
