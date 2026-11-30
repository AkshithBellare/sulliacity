#!/usr/bin/env python3
"""
Validate data/events.json so malformed dates, missing fields, or duplicate IDs
fail CI before breaking the portal.

Usage:
  python3 scripts/validate_events.py [--input data/events.json]
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,80}$")

ALLOWED_CATEGORIES = {
    "festival",
    "sports",
    "civic",
    "culture",
    "education",
    "community",
    "health",
}


def parse_iso_date(val: str) -> dt.date | None:
    if not isinstance(val, str) or not DATE_RE.match(val):
        return None
    try:
        return dt.date.fromisoformat(val)
    except ValueError:
        return None


def validate_event_row(event: object, idx: int, seen_ids: set[str]) -> list[str]:
    errors: list[str] = []
    prefix = f"events[{idx}]"

    if not isinstance(event, dict):
        return [f"{prefix}: expected an object"]

    eid = event.get("id")
    if not isinstance(eid, str) or not ID_RE.match(eid):
        errors.append(f"{prefix}.id: must be a lowercase slug matching {ID_RE.pattern!r}, got {eid!r}")
    elif eid in seen_ids:
        errors.append(f"{prefix}.id: duplicate id {eid!r}")
    else:
        seen_ids.add(eid)

    title = event.get("title")
    if not isinstance(title, str) or not title.strip():
        errors.append(f"{prefix}.title: must be a non-empty string")

    start_raw = event.get("date")
    start_date = parse_iso_date(start_raw) if isinstance(start_raw, str) else None
    if start_date is None:
        errors.append(f"{prefix}.date: must be a valid YYYY-MM-DD date, got {start_raw!r}")

    end_raw = event.get("end_date")
    if end_raw not in (None, ""):
        end_date = parse_iso_date(end_raw) if isinstance(end_raw, str) else None
        if end_date is None:
            errors.append(f"{prefix}.end_date: must be a valid YYYY-MM-DD date, got {end_raw!r}")
        elif start_date is not None and end_date < start_date:
            errors.append(f"{prefix}.end_date: {end_raw} is before start date {start_raw}")

    start_time = event.get("start_time")
    if start_time not in (None, ""):
        if not isinstance(start_time, str) or not TIME_RE.match(start_time):
            errors.append(f"{prefix}.start_time: must be HH:MM (24h) or empty, got {start_time!r}")

    category = event.get("category")
    if category not in (None, ""):
        if not isinstance(category, str) or category not in ALLOWED_CATEGORIES:
            errors.append(
                f"{prefix}.category: must be one of {sorted(ALLOWED_CATEGORIES)}, got {category!r}"
            )

    venue = event.get("venue")
    if venue is not None and not isinstance(venue, str):
        errors.append(f"{prefix}.venue: must be a string")

    for opt_str in ("title_local", "venue_local", "source"):
        val = event.get(opt_str)
        if val is not None and not isinstance(val, str):
            errors.append(f"{prefix}.{opt_str}: must be a string")

    for url_field in ("url", "source_url"):
        u = event.get(url_field)
        if u not in (None, ""):
            if not isinstance(u, str) or not (u.startswith("https://") or u.startswith("http://")):
                errors.append(f"{prefix}.{url_field}: must be an http(s) URL, got {u!r}")

    verified = event.get("verified")
    if verified is not None and not isinstance(verified, bool):
        errors.append(f"{prefix}.verified: must be a boolean, got {verified!r}")

    return errors


def validate_events_payload(data: object) -> list[str]:
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["Top-level JSON must be an object"]

    updated_at = data.get("updated_at")
    if not isinstance(updated_at, str) or parse_iso_date(updated_at) is None:
        errors.append(f"updated_at: must be a valid YYYY-MM-DD date, got {updated_at!r}")

    events = data.get("events")
    if not isinstance(events, list):
        errors.append("events: must be a list")
        return errors

    seen_ids: set[str] = set()
    for idx, event in enumerate(events):
        errors.extend(validate_event_row(event, idx, seen_ids))

    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate data/events.json.")
    parser.add_argument(
        "--input",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "events.json",
    )
    args = parser.parse_args(argv)

    if not args.input.exists():
        print(f"ERROR: {args.input} does not exist.", file=sys.stderr)
        return 1

    try:
        data = json.loads(args.input.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        print(f"ERROR: Could not parse {args.input}: {exc}", file=sys.stderr)
        return 1

    errors = validate_events_payload(data)
    if errors:
        print(f"Validation failed for {args.input} ({len(errors)} error(s)):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    events = data.get("events", [])
    verified_count = sum(1 for e in events if e.get("verified", True))
    print(f"OK: {args.input} is valid ({len(events)} total, {verified_count} verified).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
