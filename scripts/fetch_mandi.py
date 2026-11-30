#!/usr/bin/env python3
"""Sulya APMC prices (Agmarknet, through data.gov.in) -> data/mandi.json.

Needs DATA_GOV_API_KEY. Without it, or if a request fails or has no valid Sulya APMC rows,
the saved file isn't touched, and the page hides the card while there are no prices.
Prices from other markets, such as Puttur, are never used. The key is never logged.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta
import json
import logging
import os
from pathlib import Path
import re
from urllib.parse import urlencode

import common

log = logging.getLogger("fetch_mandi")
BASE = "https://api.data.gov.in/resource/"
DATASET_URL = "https://www.data.gov.in/resource/variety-wise-daily-market-prices-data-commodity"
QUERIES = (  # the two datasets spell their filter fields differently
    ("9ef84268-d588-465a-a308-a864a43d0070", {"filters[state]": "Karnataka", "filters[district]": "Dakshina Kannada"}),
    ("35985678-0d79-46b4-9ed6-6f13308a1d24", {"filters[State]": "Karnataka", "filters[District]": "Dakshina Kannada",
                                              "filters[Market]": "Sulya APMC"}),
)
MARKET_RE = re.compile(r"^\s*sul(?:ya|lia|lya)(?:\s+apmc)?\s*$", re.I)
KEEP_DAYS = 14   # varieties not traded within this many days of the newest trade are dropped
ORDER = ["Arecanut", "Black Pepper", "Rubber", "Cocoa", "Copra", "Coconut"]


def row_value(row: dict, name: str) -> str:
    return next((str(v or "").strip() for k, v in row.items() if k.lower() == name), "")


def parse_rows(rows: list, today) -> list[dict]:
    parsed = []
    for row in rows:
        if not isinstance(row, dict) or not MARKET_RE.match(row_value(row, "market")):
            continue
        try:
            day = datetime.strptime(row_value(row, "arrival_date"), "%d/%m/%Y").date()
            low, modal, high = (round(float(row_value(row, f"{k}_price").replace(",", ""))) for k in ("min", "modal", "max"))
        except (ValueError, OverflowError):
            continue
        if not 0 < low <= modal <= high or day > today:
            continue
        name = re.sub(r"\(.*?\)", "", row_value(row, "commodity")).strip().title()
        parsed.append({"name": name, "variety": row_value(row, "variety"), "min_price": low, "modal_price": modal,
                       "max_price": high, "unit": "INR/Quintal", "arrival_date": day.isoformat()})
    if not parsed:
        return []
    parsed.sort(key=lambda r: r["arrival_date"], reverse=True)
    oldest = (datetime.fromisoformat(parsed[0]["arrival_date"]) - timedelta(days=KEEP_DAYS)).date().isoformat()
    newest: dict[tuple, dict] = {}
    for r in parsed:
        if r["name"] and r["arrival_date"] >= oldest:
            newest.setdefault((r["name"], r["variety"].lower()), r)
    return sorted(newest.values(), key=lambda r: (ORDER.index(r["name"]) if r["name"] in ORDER else 99, r["name"], -r["modal_price"]))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, default=common.DATA / "mandi.json")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING)

    key = os.environ.get("DATA_GOV_API_KEY", "").strip()
    if not key:
        log.warning("DATA_GOV_API_KEY is not set; %s is unchanged", args.output.name)
        return 0
    rows: list = []
    for resource, filters in QUERIES:
        try:
            url = BASE + resource + "?" + urlencode({"api-key": key, "format": "json", "limit": "500", **filters})
            data = json.loads(common.fetch_text(url, timeout=18))
            records = data.get("records") if isinstance(data, dict) else None
            if not isinstance(records, list):
                raise ValueError("no records list")
            rows += records
        except Exception as exc:  # the URL holds the key, so log only the error type
            log.warning("data.gov.in dataset %s failed (%s)", resource[:8], type(exc).__name__)
    commodities = parse_rows(rows, common.now_ist().date())
    if not commodities:
        log.warning("No valid Sulya APMC rows; %s is unchanged", args.output.name)
        return 0
    common.write_json(args.output, {
        "market": "Sulya APMC", "district": "Dakshina Kannada",
        "updated_at": common.now_ist().isoformat(timespec="seconds"),
        "arrival_date": commodities[0]["arrival_date"] if len(commodities) == 1 else max(c["arrival_date"] for c in commodities),
        "source": "Agmarknet via data.gov.in", "sourceUrl": DATASET_URL, "commodities": commodities,
    })
    log.info("%d Sulya APMC prices", len(commodities))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
