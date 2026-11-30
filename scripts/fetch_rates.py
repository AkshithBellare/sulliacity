#!/usr/bin/env python3
"""
Daily petrol, diesel and LPG rates (Dakshina Kannada) and gold rates (Mangaluru).

Goodreturns has no Sullia page. Fuel is the district rate and gold is the nearest listed
city, so the page labels both; never call either one a Sullia price.

Why this reads page titles and full sentences instead of the first rupee figure:
- Goodreturns' "petrol-price-in-mangalore" URL falls back to a national page that
  quotes MUMBAI. The district pages are the right ones, and each must name
  Dakshina Kannada in its <title> or it is rejected.
- Every page has a market ticker whose gold price differs from the city price.

Each figure is kept on its own: if one source fails, its last good value and
original `as_of` date stay in place.
"""
from __future__ import annotations

import argparse
from datetime import datetime
import logging
from pathlib import Path
import re
import sys

from common import DATA, fetch_text, load_json, now_ist, page_text, page_title, write_json

BASE = "https://www.goodreturns.in"
FUELS = {
    # key: (url, title price pattern, sanity range)
    "petrol_inr": (f"{BASE}/petrol-price-in-dakshina-kannada.html", r"Rs\.?\s*([\d,]+\.\d{1,2})\s*/\s*Ltr", (80, 160)),
    "diesel_inr": (f"{BASE}/diesel-price-in-dakshina-kannada.html", r"Rs\.?\s*([\d,]+\.\d{1,2})\s*/\s*Ltr", (70, 150)),
    "lpg_14kg_inr": (f"{BASE}/lpg-price-in-dakshina-kannada.html", r"Rs\.?\s*([\d,]+(?:\.\d{1,2})?)\s*/\s*14\.2", (500, 2000)),
}
GOLD_URL = f"{BASE}/gold-rates/mangalore.html"
log = logging.getLogger("fetch_rates")


def number(text: str) -> float:
    return float(text.replace(",", ""))


def title_date(title: str) -> str:
    m = re.search(r"(\d{1,2})(?:st|nd|rd|th)?\s+([A-Z][a-z]+),?\s+(\d{4})", title)
    if not m:
        raise ValueError(f"no date in title: {title!r}")
    for fmt in ("%d %b %Y", "%d %B %Y"):
        try:
            return datetime.strptime(f"{m[1]} {m[2]} {m[3]}", fmt).date().isoformat()
        except ValueError:
            continue
    raise ValueError(f"bad date in title: {title!r}")


def parse_fuel(raw: str, pattern: str, limits: tuple[float, float]) -> tuple[float, str]:
    title = page_title(raw)
    if "in dakshina kannada" not in title.lower():
        raise ValueError(f"not the Dakshina Kannada page: {title!r}")
    m = re.search(pattern, title)
    if not m:
        raise ValueError(f"no price in title: {title!r}")
    value = number(m[1])
    if not limits[0] <= value <= limits[1]:
        raise ValueError(f"price {value} is outside {limits}")
    return value, title_date(title)


def parse_gold(raw: str) -> tuple[int, int, str]:
    title = page_title(raw)
    if "mangalore" not in title.lower():
        raise ValueError(f"not the Mangalore page: {title!r}")
    m = re.search(
        r"gold price in Mangalore stands at\s*₹\s*([\d,]+)\s*per gram for 24 karat.*?₹\s*([\d,]+)\s*per gram for 22 karat",
        page_text(raw),
    )
    if not m:
        raise ValueError("Mangalore gold sentence not found")
    g24, g22 = number(m[1]), number(m[2])
    if not (3000 <= g22 < g24 <= 60000) or not 1.07 <= g24 / g22 <= 1.11:
        raise ValueError(f"implausible gold pair 24K={g24}, 22K={g22}")
    return round(g24 * 10), round(g22 * 10), title_date(title)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, default=DATA / "rates.json")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING)

    prev = load_json(args.output, {})
    fuel = dict(prev.get("fuel") or {})
    metals = dict(prev.get("metals") or {})
    fetched = now_ist().isoformat(timespec="seconds")
    updated = 0

    for key, (url, pattern, limits) in FUELS.items():
        try:
            value, as_of = parse_fuel(fetch_text(url), pattern, limits)
            fuel[key] = value
            fuel.setdefault("as_of", {})[key] = as_of
            fuel.setdefault("source_urls", {})[key] = url
            fuel.update(source="Goodreturns", fetched_at=fetched)
            updated += 1
            log.info("%s = %s (%s)", key, value, as_of)
        except Exception as exc:  # noqa: BLE001 - keep the last good value
            log.warning("%s kept at its last good value: %s", key, exc)

    try:
        g24, g22, as_of = parse_gold(fetch_text(GOLD_URL))
        metals = {
            "gold_22k_10g_inr": g22,
            "gold_24k_10g_inr": g24,
            "as_of": as_of,
            "source": "Goodreturns",
            "source_url": GOLD_URL,
            "fetched_at": fetched,
        }
        updated += 1
        log.info("gold 22K=%s 24K=%s per 10g (%s)", g22, g24, as_of)
    except Exception as exc:  # noqa: BLE001
        log.warning("gold kept at its last good value: %s", exc)

    if not updated:
        log.warning("No rate could be refreshed; %s is unchanged.", args.output)
        return 0
    write_json(args.output, {
        "generated_at": fetched,
        "region": "Dakshina Kannada",
        "gold_city": "Mangaluru",
        "fuel": fuel,
        "metals": metals,
    })
    return 0


if __name__ == "__main__":
    sys.exit(main())
