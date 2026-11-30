#!/usr/bin/env python3
"""
Static builder for the Sullia Taluk Atlas (Map 2). Run it by hand; it is not part of the refresh.

Boundaries: KGIS (KSRSAC, Government of Karnataka): taluk 2405 villages, town 2408 wards.
Every measure is calculated from a published dataset:
  height_m    Copernicus DEM GLO-30: mean surface height
  steep_pct   Copernicus DEM GLO-30: share of land with a surface slope of 15 degrees or more
  tree_pct    ESA WorldCover 2021 v200 (10 m): tree cover, share of land
  built_pct   ESA WorldCover 2021 v200: built-up, share of land
Permanent water is left out. Villages and wards get separate colour scales.

Needs: pip install rasterio numpy   (build-time only, so not in requirements.txt)
"""
from __future__ import annotations

import json
import math
import sys
import time
import urllib.parse
import urllib.request

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.warp import Resampling, reproject
from rasterio.windows import from_bounds

from common import DATA, now_ist, write_json

KGIS = "https://kgis.ksrsac.in/kgismaps2/rest/services"
TALUK, TOWN = "2405", "2408"
WARD_COUNT = 20
WORLDCOVER = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N12E075_Map.tif"
DEM = "/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N12_00_E075_00_DEM/Copernicus_DSM_COG_10_N12_00_E075_00_DEM.tif"
OVERPASS = ("https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter")
UA = {"User-Agent": "CityPortalTemplate/1.0 (atlas builder)"}
TREES, BUILT, WATER = 10, 50, 80
STEEP_DEG = 15

# KGIS spelling -> (display name, Kannada). Kannada village names follow Kannada Wikipedia's list.
VILLAGES = {
    "Aivarnadu": ("Aivarnadu", "ಐವರ್ನಾಡು"), "Aivathoklu": ("Aivathoklu", "ಐವತ್ತೊಕ್ಲು"), "Ajjavara": ("Ajjavara", "ಅಜ್ಜಾವರ"),
    "Aletty": ("Aletty", "ಆಲೆಟ್ಟಿ"), "Amara Mudnuru": ("Amaramudnur", "ಅಮರಮುಡ್ನೂರು"), "Amara Padnuru": ("Amarapadnur", "ಅಮರಪಡ್ನೂರು"),
    "Aranthodu": ("Aranthodu", "ಅರಂತೋಡು"), "Balagodu": ("Balugodu", "ಬಾಳುಗೋಡು"), "Balila": ("Balila", "ಬಾಳಿಲ"),
    "Bellare": ("Bellare", "ಬೆಳ್ಳಾರೆ"), "Devachalla": ("Devachalla", "ದೇವಚಳ್ಳ"), "Gutthigaru": ("Guthigaru", "ಗುತ್ತಿಗಾರು"),
    "Harihara Pallathadka": ("Harihara Pallathadka", "ಹರಿಹರ ಪಲ್ಲತ್ತಡ್ಕ"), "Jalsuru": ("Jalsoor", "ಜಾಲ್ಸೂರು"), "Kalanja": ("Kalanja", "ಕಳಂಜ"),
    "Kalmadka": ("Kalmadka", "ಕಲ್ಮಡ್ಕ"), "Kalmakaru": ("Kalmakaru", "ಕಲ್ಮಕಾರು"), "Kanaka Majalu": ("Kanakamajalu", "ಕನಕಮಜಲು"),
    "Kodiyala": ("Kodiyala", "ಕೊಡಿಯಾಲ"), "Kollamogru": ("Kollamogru", "ಕೊಲ್ಲಮೊಗ್ರು"), "Kuthkunja": ("Kuthkunja", "ಕೂತ್ಕುಂಜ"),
    "Madhappadi": ("Madappady", "ಮಡಪ್ಪಾಡಿ"), "Mandekolu": ("Mandekolu", "ಮಂಡೆಕೋಲು"), "Marakanja": ("Markanja", "ಮರ್ಕಂಜ"),
    "Mupperiya": ("Mupperiya", "ಮುಪ್ಪೇರಿಯ"), "Murulya": ("Murulya", "ಮುರುಳ್ಯ"), "Nalkuru": ("Nalkur", "ನಾಲ್ಕೂರು"),
    "Nelluru Kemraje": ("Nellur Kemraje", "ನೆಲ್ಲೂರು ಕೆಮ್ರಾಜೆ"), "Pambetthadi": ("Pambethady", "ಪಂಬೆತ್ತಾಡಿ"), "Peruvaje": ("Peruvaje", "ಪೆರುವಾಜೆ"),
    "Sampaje": ("Sampaje", "ಸಂಪಾಜೆ"), "Sulya": ("Sullia (town)", "ಸುಳ್ಯ (ಪಟ್ಟಣ)"), "Thodikana": ("Thodikana", "ತೊಡಿಕಾನ"),
    "Ubaradka Mitthuru": ("Ubaradka Mittur", "ಉಬರಡ್ಕ ಮಿತ್ತೂರು"),
}
# Ward spellings are KGIS's, lightly tidied. The Kannada is our transliteration and needs a local check.
WARDS = {
    1: ("Duggaladka", "ದುಗ್ಗಲಡ್ಕ"), 2: ("Koikuli", "ಕೊಯಿಕುಳಿ"), 3: ("Jayanagara Naraje", "ಜಯನಗರ ನಾರಾಜೆ"),
    4: ("Shanthinagara", "ಶಾಂತಿನಗರ"), 5: ("Bettampady Halegate", "ಬೆಟ್ಟಂಪಾಡಿ ಹಳೆಗೇಟು"), 6: ("Beeramangila", "ಬೀರಮಂಗಿಲ"),
    7: ("Devasya Ambatiadka", "ದೇವಸ್ಯ ಅಂಬಟಿಅಡ್ಕ"), 8: ("Kurunjibhag", "ಕುರುಂಜಿಬಾಗ್"), 9: ("Kurunjigudde", "ಕುರುಂಜಿಗುಡ್ಡೆ"),
    10: ("Kerpala", "ಕೇರ್ಪಳ"), 11: ("Kerpala Bhasmadka", "ಕೇರ್ಪಳ ಭಸ್ಮಡ್ಕ"), 12: ("Keremoole", "ಕೆರೆಮೂಲೆ"), 13: ("Boodu", "ಬೂಡು"),
    14: ("Kallumotlu", "ಕಲ್ಲುಮೊಟ್ಲು"), 15: ("Navoor Gandhinagara", "ನಾವೂರು ಗಾಂಧಿನಗರ"), 16: ("Gandhinagara Kayarthodi", "ಗಾಂಧಿನಗರ ಕಾಯರ್ತೋಡಿ"),
    17: ("Balemakki Borugudde", "ಬಾಳೆಮಕ್ಕಿ ಬೋರುಗುಡ್ಡೆ"), 18: ("Jattipalla Kodiyalbail", "ಜಟ್ಟಿಪಳ್ಳ ಕೊಡಿಯಾಲಬೈಲು"),
    19: ("Jayanagara Military Ground", "ಜಯನಗರ ಮಿಲಿಟರಿ ಗ್ರೌಂಡ್"), 20: ("Jattipalla Kanathila", "ಜಟ್ಟಿಪಳ್ಳ ಕಾನತ್ತಿಲ"),
}

THEMES = [
    {"id": "height", "metricKey": "height_m", "unit": "m", "label": "Average height", "label_local": "ಸರಾಸರಿ ಎತ್ತರ",
     "palette": ["#f6ecd2", "#e3c98f", "#c79a58", "#966536", "#5e3a1f"],
     "note": "Average height above sea level, from the Payaswini valley up towards the Western Ghats. Higher areas often have fewer direct roads. Darker colours are higher. The satellite measures the tops of trees and roofs, so forested areas can read several metres too high.",
     "note_local": "ಪಯಸ್ವಿನಿ ಕಣಿವೆಯಿಂದ ಪಶ್ಚಿಮ ಘಟ್ಟದ ಕಡೆಗೆ ಸಮುದ್ರ ಮಟ್ಟದಿಂದ ಇರುವ ಸರಾಸರಿ ಎತ್ತರ. ಎತ್ತರದ ಪ್ರದೇಶಗಳಲ್ಲಿ ನೇರ ರಸ್ತೆಗಳು ಸಾಮಾನ್ಯವಾಗಿ ಕಡಿಮೆ. ಗಾಢ ಬಣ್ಣ ಎಂದರೆ ಹೆಚ್ಚು ಎತ್ತರ. ಉಪಗ್ರಹವು ಮರ ಮತ್ತು ಛಾವಣಿಗಳ ಮೇಲ್ಭಾಗವನ್ನು ಅಳೆಯುವುದರಿಂದ, ಕಾಡಿನಲ್ಲಿ ಎತ್ತರ ಕೆಲವು ಮೀಟರ್ ಹೆಚ್ಚಾಗಿ ಕಾಣಬಹುದು.",
     "source": "Copernicus DEM GLO-30"},
    {"id": "steep", "metricKey": "steep_pct", "unit": "%", "label": "Steep land", "label_local": "ಕಡಿದಾದ ಭೂಮಿ",
     "palette": ["#f7e9e1", "#e9bfa6", "#d08a66", "#a65334", "#6b2a18"],
     "note": "Share of land sloping 15 degrees or more. Steep ground makes farming, building and road repairs harder. Darker colours mean more steep land. Forest edges can look like slopes to the satellite, and slope is only one cause of landslides, so don't use this as a landslide warning.",
     "note_local": "15 ಡಿಗ್ರಿ ಅಥವಾ ಹೆಚ್ಚು ಇಳಿಜಾರಿರುವ ಭೂಮಿಯ ಪಾಲು. ಕಡಿದಾದ ನೆಲದಲ್ಲಿ ಕೃಷಿ, ಕಟ್ಟಡ ಮತ್ತು ರಸ್ತೆ ದುರಸ್ತಿ ಕಷ್ಟ. ಗಾಢ ಬಣ್ಣ ಎಂದರೆ ಹೆಚ್ಚು ಕಡಿದಾದ ಭೂಮಿ. ಕಾಡಿನ ಅಂಚುಗಳೂ ಉಪಗ್ರಹಕ್ಕೆ ಇಳಿಜಾರಿನಂತೆ ಕಾಣಬಹುದು. ಭೂಕುಸಿತಕ್ಕೆ ಇಳಿಜಾರು ಒಂದು ಕಾರಣ ಮಾತ್ರ; ಇದನ್ನು ಭೂಕುಸಿತದ ಎಚ್ಚರಿಕೆಯಾಗಿ ಬಳಸಬೇಡಿ.",
     "source": "Copernicus DEM GLO-30"},
    {"id": "trees", "metricKey": "tree_pct", "unit": "%", "label": "Tree cover", "label_local": "ಮರಗಳ ಹೊದಿಕೆ",
     "palette": ["#eef5dc", "#c3dfa0", "#86bf6d", "#458f4c", "#1c5f38"],
     "note": "Share of land mapped as trees in 2021. Tree cover shades the ground and helps hold soil on slopes. Darker colours mean more trees. Areca, rubber and coconut plantations can count as trees, so a high figure doesn't mean natural forest. Newer planting or felling isn't included.",
     "note_local": "2021ರಲ್ಲಿ ಮರಗಳೆಂದು ಗುರುತಿಸಲಾದ ಭೂಮಿಯ ಪಾಲು. ಮರಗಳು ನೆರಳು ನೀಡಿ, ಇಳಿಜಾರಿನ ಮಣ್ಣನ್ನು ಹಿಡಿದಿಡಲು ನೆರವಾಗುತ್ತವೆ. ಗಾಢ ಬಣ್ಣ ಎಂದರೆ ಹೆಚ್ಚು ಮರಗಳು. ಅಡಿಕೆ, ರಬ್ಬರ್ ಮತ್ತು ತೆಂಗಿನ ತೋಟಗಳೂ ಸೇರಬಹುದು, ಆದ್ದರಿಂದ ಹೆಚ್ಚಿನ ಪಾಲು ನೈಸರ್ಗಿಕ ಕಾಡನ್ನೇ ಸೂಚಿಸುವುದಿಲ್ಲ. ನಂತರದ ಬದಲಾವಣೆಗಳು ಸೇರಿಲ್ಲ.",
     "source": "ESA WorldCover 2021 v200"},
    {"id": "built", "metricKey": "built_pct", "unit": "%", "label": "Built-up land", "label_local": "ನಿರ್ಮಿತ ಪ್ರದೇಶ",
     "palette": ["#f3ecf3", "#d5c0d9", "#ab8bb5", "#7a5688", "#4a2c59"],
     "note": "Share of land mapped as buildings or other built surfaces in 2021. It shows where the town and village centres are concentrated. Darker colours mean more built-up land. Houses under areca or coconut trees are often missed, so scattered villages can look emptier than they are.",
     "note_local": "2021ರಲ್ಲಿ ಕಟ್ಟಡ ಅಥವಾ ಇತರ ನಿರ್ಮಿತ ಮೇಲ್ಮೈ ಎಂದು ಗುರುತಿಸಲಾದ ಭೂಮಿಯ ಪಾಲು. ಪಟ್ಟಣ ಮತ್ತು ಗ್ರಾಮ ಕೇಂದ್ರಗಳು ಎಲ್ಲಿವೆ ಎಂಬುದನ್ನು ತೋರಿಸುತ್ತದೆ. ಗಾಢ ಬಣ್ಣ ಎಂದರೆ ಹೆಚ್ಚು ನಿರ್ಮಾಣ. ಅಡಿಕೆ ಅಥವಾ ತೆಂಗಿನ ಮರಗಳ ಕೆಳಗಿನ ಮನೆಗಳು ಹಲವು ಬಾರಿ ಕಾಣುವುದಿಲ್ಲ, ಹಾಗಾಗಿ ಚದುರಿದ ಗ್ರಾಮಗಳು ಖಾಲಿಯಾಗಿ ಕಾಣಬಹುದು.",
     "source": "ESA WorldCover 2021 v200"},
]


def post_json(url: str, params: dict, tries: int = 3) -> dict:
    for attempt in range(1, tries + 1):
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode(params).encode(), headers=UA)
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read())
            if isinstance(data, dict) and data.get("error"):
                raise RuntimeError(data["error"])
            return data
        except Exception as err:  # noqa: BLE001
            print(f"attempt {attempt} failed: {url.removeprefix(KGIS)}: {err}")
            if attempt == tries:
                raise
            time.sleep(4 * attempt)
    raise AssertionError("unreachable")


def kgis(layer: str, where: str = "1=1", bbox=None, offset: float = 0.0001) -> list[dict]:
    params = {"where": where, "outFields": "*", "returnGeometry": "true", "outSR": "4326",
              "geometryPrecision": "5", "maxAllowableOffset": str(offset), "f": "geojson"}
    if bbox:
        params |= {"geometry": ",".join(map(str, bbox)), "geometryType": "esriGeometryEnvelope",
                   "inSR": "4326", "spatialRel": "esriSpatialRelIntersects"}
    data = post_json(f"{KGIS}/{layer}/query", params)
    if data.get("exceededTransferLimit") or data.get("properties", {}).get("exceededTransferLimit"):
        raise RuntimeError(f"{layer}: KGIS cut the results short")
    return [f for f in data["features"] if f.get("geometry")]


def polygons(geom: dict) -> list:
    return geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]


def merge(parts: list[dict]) -> dict:
    return {"type": "MultiPolygon", "coordinates": [poly for f in parts for poly in polygons(f["geometry"])]}


def contains(geom: dict, x: float, y: float) -> bool:
    def in_ring(ring) -> bool:
        hit = False
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                hit = not hit
        return hit
    return any(in_ring(p[0]) and not any(in_ring(h) for h in p[1:]) for p in polygons(geom))


def clip(geom: dict, inside) -> dict | None:
    """Keep only the parts of a line or polygon that reach into the taluk. Lines are cut; polygons are kept whole."""
    if geom["type"].endswith("Polygon"):
        keep = [p for p in polygons(geom) if any(inside(x, y) for x, y in p[0][:: max(1, len(p[0]) // 60)])]
        return {"type": "MultiPolygon", "coordinates": keep} if keep else None
    lines, out = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]], []
    for line in lines:
        run: list = []
        for pt in line:
            if inside(*pt[:2]):
                run.append(pt)
                continue
            if len(run) > 1:
                out.append(run)
            run = []
        if len(run) > 1:
            out.append(run)
    return {"type": "MultiLineString", "coordinates": out} if out else None


def clipped(feats: list[dict], inside) -> list[dict]:
    return [{**f, "geometry": g} for f in feats if (g := clip(f["geometry"], inside))]


def osm_hospitals(bbox) -> list[dict]:
    w, s, e, n = bbox
    ql = f'[out:json][timeout:60];nwr["amenity"="hospital"]["name"]({s},{w},{n},{e});out tags center;'
    for url in OVERPASS:
        try:
            return post_json(url, {"data": ql})["elements"]
        except Exception as err:  # noqa: BLE001
            print(f"{url} failed: {err}")
    raise RuntimeError("No Overpass endpoint returned data")


def scale(values: list[float]) -> dict:
    """Five classes of roughly equal size. If many areas share the lowest value, they get their own class."""
    vals = sorted(values)
    breaks = [vals[len(vals) * i // 5] for i in range(1, 5)]
    if breaks[0] == vals[0]:
        rest = [v for v in vals if v > vals[0]]
        breaks = [rest[len(rest) * i // 4] for i in range(4)] if rest else breaks
    return {"min": vals[0], "max": vals[-1], "breaks": breaks}


def main() -> int:
    raw_villages = kgis("Boundaries/Village_Dynamic/MapServer/0", f"KGISVillageCode LIKE '{TALUK}%'", offset=0.0002)
    raw_wards = kgis("Boundaries/Ward_Dynamic/MapServer/0", f"KGISTownCode='{TOWN}'", offset=0.00003)
    taluk_parts = kgis("Boundaries/Admin_Dynamic/MapServer/2", f"KGISTalukCode='{TALUK}'", offset=0.0003)
    by_code: dict[str, list[dict]] = {}
    for f in raw_villages:
        by_code.setdefault(f["properties"]["KGISVillageCode"], []).append(f)
    if len(raw_wards) != WARD_COUNT or len(by_code) != len(VILLAGES) or not taluk_parts:
        raise RuntimeError(f"Expected {len(VILLAGES)} villages and {WARD_COUNT} wards, got {len(by_code)} and {len(raw_wards)}")
    taluk = merge(taluk_parts)

    areas: dict[str, list[dict]] = {"villages": [], "wards": []}
    for code, parts in sorted(by_code.items()):
        # One code also covers "Kanaka Majalu Reserved Forest", so use the part listed in VILLAGES.
        kgis_name = next((n for f in parts if (n := f["properties"]["KGISVillageName"].strip()) in VILLAGES), None)
        if not kgis_name:
            raise RuntimeError(f"Unknown village {code}: {parts[0]['properties']['KGISVillageName']}")
        name, local = VILLAGES[kgis_name]
        fid = f"village-{code}"
        areas["villages"].append({"id": fid, "properties": {"id": fid, "number": "", "name": name, "name_local": local,
                                                            "kgis_name": kgis_name}, "geometry": merge(parts)})
    for f in sorted(raw_wards, key=lambda f: int(f["properties"]["KGISWardNo"])):
        no = int(f["properties"]["KGISWardNo"])
        name, local = WARDS[no]
        areas["wards"].append({"id": f"ward-{no}", "properties": {"id": f"ward-{no}", "number": no, "name": name, "name_local": local,
                                                                  "kgis_name": f["properties"]["KGISWardName"]}, "geometry": f["geometry"]})

    pts = [p for f in areas["villages"] for poly in polygons(f["geometry"]) for ring in poly for p in ring]
    w, e = min(p[0] for p in pts), max(p[0] for p in pts)
    s, n = min(p[1] for p in pts), max(p[1] for p in pts)
    bbox = (w, s, e, n)

    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        with rasterio.open(WORLDCOVER) as src:
            win = from_bounds(w, s, e, n, src.transform).round_offsets().round_lengths()
            cover, transform, crs = src.read(1, window=win), src.window_transform(win), src.crs
        with rasterio.open(DEM) as src:
            # Slope is worked out on the DEM's own 30 m grid; resampling first would create false steps.
            pad = 0.01
            dwin = from_bounds(w - pad, s - pad, e + pad, n + pad, src.transform).round_offsets().round_lengths()
            dem, dtr = src.read(1, window=dwin).astype("float32"), src.window_transform(dwin)
            kx, ky = 111320 * math.cos(math.radians((s + n) / 2)), 110570  # metres per degree
            gy, gx = np.gradient(dem, abs(dtr.e) * ky, abs(dtr.a) * kx)
            slope = np.degrees(np.arctan(np.hypot(gx, gy))).astype("float32")

            def to_grid(arr, how):
                out = np.full(cover.shape, np.nan, dtype="float32")
                reproject(arr, out, src_transform=dtr, src_crs=src.crs, dst_transform=transform, dst_crs=crs,
                          dst_nodata=np.nan, resampling=how)
                return out
            height, slope = to_grid(dem, Resampling.bilinear), to_grid(slope, Resampling.nearest)

    metrics = {}
    for feats in areas.values():
        for f in feats:
            land = geometry_mask([f["geometry"]], cover.shape, transform, invert=True) & (cover != WATER) & (cover != 0)
            total = int(land.sum())
            if total < 100 or not np.isfinite(height[land]).all():
                raise RuntimeError(f"{f['id']}: {total} land pixels, or missing heights")
            metrics[f["id"]] = {
                "height_m": round(float(height[land].mean())),
                "steep_pct": round(100 * float((slope[land] >= STEEP_DEG).mean()), 1),
                "tree_pct": round(100 * float((cover[land] == TREES).mean()), 1),
                "built_pct": round(100 * float((cover[land] == BUILT).mean()), 2),
                "land_km2": round(total * abs(transform.a * kx * transform.e * ky) / 1e6, 2),
            }
    for theme in THEMES:
        theme["scales"] = {lv: scale([metrics[f["id"]][theme["metricKey"]] for f in feats]) for lv, feats in areas.items()}

    def inside(f) -> bool:
        return f["geometry"]["type"] == "Point" and contains(taluk, *f["geometry"]["coordinates"][:2])

    def points(feats: list[dict], name_of) -> list[dict]:
        out, seen = [], set()
        for f in feats:
            if not inside(f):
                continue
            x, y = (round(v, 5) for v in f["geometry"]["coordinates"][:2])
            name = name_of(f["properties"])
            if name and (key := (name.lower(), round(x, 3), round(y, 3))) not in seen:
                seen.add(key)
                out.append({"properties": {"name": name}, "geometry": {"type": "Point", "coordinates": [x, y]}})
        return out

    tidy = lambda v: " ".join((v or "").split()).title()  # noqa: E731
    stops = points(kgis("Transport/Busstops/MapServer/0", bbox=bbox), lambda p: tidy(p.get("StageName")))
    grama = points(kgis("GramaOne/GramaOne/MapServer/0", bbox=bbox), lambda p: tidy(p.get("VillageName")) or tidy(p.get("LocalBodyName_GPName")))
    hospitals = []
    for el in osm_hospitals(bbox):
        c, t = el.get("center", el), el["tags"]
        if contains(taluk, c["lon"], c["lat"]):
            name = "KVG Hospital" if t["name"].lower().startswith("kvg hospial") else t["name"]  # OSM typo
            props = {"name": name, **({"name_local": t["name:kn"]} if t.get("name:kn") else {})}
            hospitals.append({"properties": props, "geometry": {"type": "Point", "coordinates": [round(c["lon"], 5), round(c["lat"], 5)]}})
    roads = [{"properties": {"name": tidy(f["properties"].get("RoadName"))}, "geometry": f["geometry"]}
             for layer in (2, 3) for f in kgis(f"Transport/Road_Line_2023/MapServer/{layer}", bbox=bbox, offset=0.0004)]
    forests = [{"properties": {"name": tidy(f["properties"].get("FOREST_NAM"))}, "geometry": f["geometry"]}
               for f in kgis("Forest/Notified_Forest/MapServer/0", bbox=bbox, offset=0.001)]
    flood = [{"properties": {"name": tidy(f["properties"].get("Rivers_Name"))}, "geometry": f["geometry"]}
             for f in kgis("Flooding/Flooding/MapServer/3", bbox=bbox, offset=0.0006)]
    near = lambda x, y: contains(taluk, x, y)  # noqa: E731
    roads, forests, flood = (clipped(v, near) for v in (roads, forests, flood))

    def overlay(id_, label, local, color, source, feats, on=False):
        return {"id": id_, "label": label, "label_local": local, "color": color, "defaultVisible": on, "source": source, "features": feats}

    overlays = [o for o in (
        overlay("forests", "Notified forests", "ಅಧಿಸೂಚಿತ ಅರಣ್ಯ", "#2f7d4a", "KGIS", forests),
        overlay("flood", "Flood zones (6 m rise)", "ಪ್ರವಾಹ ವಲಯ (6 ಮೀ ಏರಿಕೆ)", "#2a7fb8", "KGIS", flood),
        overlay("roads", "Main roads", "ಮುಖ್ಯ ರಸ್ತೆಗಳು", "#b3261e", "KGIS", roads, True),
        overlay("stops", "Bus stops", "ಬಸ್ ನಿಲ್ದಾಣಗಳು", "#3056c4", "KGIS", stops),
        overlay("gramaone", "Grama One centres", "ಗ್ರಾಮ ಒನ್ ಕೇಂದ್ರಗಳು", "#8a5a00", "KGIS", grama),
        overlay("hospitals", "Hospitals", "ಆಸ್ಪತ್ರೆಗಳು", "#d6336c", "OpenStreetMap", hospitals),
    ) if o["features"]]

    snapshot = {
        "fetched_at": now_ist().isoformat(timespec="seconds"),
        "source": "Village and ward boundaries: KGIS, Government of Karnataka",
        "source_url": KGIS,
        "bbox": {"south": s, "west": w, "north": n, "east": e},
        "cityBoundary": {"type": "MultiPolygon", "coordinates": [p for f in areas["wards"] for p in polygons(f["geometry"])]},
        "levels": [
            {"id": "villages", "label": "Villages", "label_local": "ಗ್ರಾಮಗಳು", "features": areas["villages"]},
            {"id": "wards", "label": "Town wards", "label_local": "ಪಟ್ಟಣದ ವಾರ್ಡ್‌ಗಳು", "features": areas["wards"]},
        ],
        "overlays": overlays,
    }
    # Saved without line breaks, because it's bundled into the page and indentation triples its size.
    (DATA / "atlas_snapshot.json").write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    write_json(DATA / "atlas_enrichment.json", {
        "fetched_at": now_ist().date().isoformat(),
        "sources": [{"name": v} for v in dict.fromkeys(t["source"] for t in THEMES)],
        "themes": THEMES,
        "metrics": metrics,
    })
    for theme in THEMES:
        for lv, feats in areas.items():
            ranked = sorted(feats, key=lambda f: metrics[f["id"]][theme["metricKey"]])
            show = lambda f: f"{f['properties']['name']} {metrics[f['id']][theme['metricKey']]}"  # noqa: E731
            print(f"{theme['id']}/{lv}: {[show(f) for f in ranked[:2]]} .. {[show(f) for f in ranked[-2:]]} breaks {theme['scales'][lv]['breaks']}")
    print("areas km2:", {lv: round(sum(metrics[f["id"]]["land_km2"] for f in fs), 1) for lv, fs in areas.items()},
          "overlays:", {o["id"]: len(o["features"]) for o in overlays})
    return 0


if __name__ == "__main__":
    sys.exit(main())
