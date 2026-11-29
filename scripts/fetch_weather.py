#!/usr/bin/env python3
"""
Keyless Open-Meteo Weather & Air Quality (AQI) fetcher.
Reads coordinates and location metadata from `site.config.json`.
Preserves existing `data/weather.json` untouched on network or parse failure.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import json
import logging
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

IST = timezone(timedelta(hours=5, minutes=30))
ROOT_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT_DIR / "site.config.json"
DEFAULT_OUTPUT = ROOT_DIR / "data" / "weather.json"
REQUEST_TIMEOUT = 18

WMO_LABELS = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    80: "Light showers",
    81: "Moderate showers",
    82: "Heavy showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Severe thunderstorm",
}

logger = logging.getLogger("fetch_weather")


def load_site_config() -> dict:
    if CONFIG_PATH.exists():
        return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    return {}


def fetch_json(url: str, timeout: int = REQUEST_TIMEOUT) -> object:
    req = Request(
        url,
        headers={
            "User-Agent": "CityPortalTemplate/1.0",
            "Accept": "application/json, text/plain, */*",
        },
    )
    with urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def aqi_category(val: int) -> str:
    if val <= 50:
        return "Good"
    if val <= 100:
        return "Moderate"
    if val <= 150:
        return "Sensitive"
    if val <= 200:
        return "Unhealthy"
    if val <= 300:
        return "Very Unhealthy"
    return "Hazardous"


def parse_open_meteo(raw: dict) -> tuple[dict, list[dict]]:
    cur = raw.get("current") or {}
    daily_raw = raw.get("daily") or {}

    temp_c = cur.get("temperature_2m")
    if temp_c is None or not (-25.0 <= float(temp_c) <= 58.0):
        raise ValueError(f"Open-Meteo current temperature out of range: {temp_c}")

    code = int(cur.get("weather_code", 0))
    current = {
        "temp_c": round(float(temp_c), 1),
        "apparent_temp_c": round(float(cur.get("apparent_temperature", temp_c)), 1),
        "humidity_pct": int(round(float(cur.get("relative_humidity_2m", 0)))),
        "wind_kmh": round(float(cur.get("wind_speed_10m", 0.0)), 1),
        "rain_mm": round(max(0.0, float(cur.get("rain", cur.get("precipitation", 0.0)) or 0.0)), 1),
        "weather_code": code,
        "label": WMO_LABELS.get(code, "Cloudy"),
    }

    dates = daily_raw.get("time") or []
    t_min = daily_raw.get("temperature_2m_min") or []
    t_max = daily_raw.get("temperature_2m_max") or []
    r_sum = daily_raw.get("precipitation_sum") or []
    r_prob = daily_raw.get("precipitation_probability_max") or []
    codes = daily_raw.get("weather_code") or []

    daily: list[dict] = []
    for i, d_str in enumerate(dates[:5]):
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d_str)):
            continue
        c = int(codes[i]) if i < len(codes) and codes[i] is not None else 0
        daily.append(
            {
                "date": str(d_str),
                "temp_min_c": round(float(t_min[i]), 1) if i < len(t_min) and t_min[i] is not None else current["temp_c"],
                "temp_max_c": round(float(t_max[i]), 1) if i < len(t_max) and t_max[i] is not None else current["temp_c"],
                "rain_mm": round(max(0.0, float(r_sum[i] or 0.0)), 1) if i < len(r_sum) else 0.0,
                "rain_prob_pct": int(round(max(0.0, min(100.0, float(r_prob[i] or 0.0))))) if i < len(r_prob) else 0,
                "weather_code": c,
                "label": WMO_LABELS.get(c, "Cloudy"),
            }
        )

    if len(daily) < 3:
        raise ValueError(f"Open-Meteo returned too few daily entries: {len(daily)}")
    return current, daily


def fetch_aqi(lat: float, lon: float) -> dict | None:
    url = (
        "https://air-quality-api.open-meteo.com/v1/air-quality"
        f"?latitude={lat}&longitude={lon}&current=us_aqi,pm2_5,pm10"
    )
    try:
        raw = fetch_json(url, timeout=12)
        cur = (raw or {}).get("current") or {}
        val = cur.get("us_aqi")
        if val is None:
            return None
        aqi_int = int(round(float(val)))
        return {
            "value": aqi_int,
            "scale": "US AQI",
            "category": aqi_category(aqi_int),
            "pm2_5": round(float(cur.get("pm2_5", 0.0) or 0.0), 1),
            "pm10": round(float(cur.get("pm10", 0.0) or 0.0), 1),
        }
    except Exception as exc:  # noqa: BLE001
        logger.info("Open-Meteo AQI unavailable: %s", exc)
        return None


def atomic_write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
    json.loads(serialized)
    fd, tmp_name = tempfile.mkstemp(prefix=".weather_", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(serialized)
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fetch weather & AQI from Open-Meteo.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.INFO if args.verbose else logging.WARNING,
        format="%(levelname)s [fetch_weather]: %(message)s",
    )

    cfg = load_site_config()
    coords = cfg.get("coordinates") or {}
    lat = float(coords.get("lat", 28.6139))
    lon = float(coords.get("lon", 77.2090))

    forecast_url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lon}"
        "&timezone=Asia%2FKolkata&forecast_days=5"
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m"
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max"
    )

    now_ist = datetime.now(IST)
    try:
        raw_om = fetch_json(forecast_url)
        if not isinstance(raw_om, dict):
            raise ValueError("Unexpected Open-Meteo payload type")
        current, daily = parse_open_meteo(raw_om)
    except (HTTPError, URLError, TimeoutError, ValueError, json.JSONDecodeError, OSError) as exc:
        logger.warning("Open-Meteo fetch failed (%s); preserving existing %s.", exc, args.output)
        return 0

    aqi = fetch_aqi(lat, lon)

    payload = {
        "generated_at": now_ist.isoformat(timespec="seconds"),
        "location": {
            "name": cfg.get("siteName", "City Portal"),
            "region": cfg.get("region", ""),
            "lat": lat,
            "lon": lon,
        },
        "source": "Open-Meteo Forecast & Air Quality API",
        "current": current,
        "aqi": aqi,
        "daily": daily,
    }

    if args.dry_run:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return 0

    atomic_write_json(args.output, payload)
    logger.info("Updated %s: %s°C (%s)", args.output, current["temp_c"], current["label"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
