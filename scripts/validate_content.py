#!/usr/bin/env python3
"""Check the facts, map places and phone numbers: required text in both languages, sources and unique ids."""
import json
import re
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
GROUPS = {"Emergency", "Medical", "Helpline", "City services"}  # the contact groups shown on the homepage


def load(name):
    return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))


def main() -> int:
    errors = []

    def check(kind, rows, required, url_keys):
        seen = set()
        for i, row in enumerate(rows):
            label = f"{kind} {row.get('id') or f'#{i}'}"
            if row.get("id") in seen:
                errors.append(f"{label}: duplicate id")
            seen.add(row.get("id"))
            errors.extend(f"{label}: missing {k}" for k in required if not str(row.get(k, "")).strip())
            urls = [row.get(k, "") for k in url_keys] + (row.get("moreSources") or [])
            errors.extend(f"{label}: source must be an https link, got {u!r}" for u in urls if not str(u).startswith("https://"))

    facts, places, contacts = load("facts"), load("map_places"), load("emergency")["contacts"]
    check("fact", facts, ["id", "fact", "fact_local", "category", "category_local", "fetchedAt"], ["sourceUrl"])
    check("place", places["places"], ["id", "name", "name_local", "description", "description_local", "category", "art",
                                      "sound_idea", "sound_reason", "fetchedAt"], ["sourceUrl", "locationUrl"])
    check("contact", contacts, ["id", "name", "name_local", "phone", "category", "category_local"], ["sourceUrl"])

    known = {c["id"] for c in places["categories"]}
    for p in places["places"]:
        if not set(p["categories"]) <= known or p["category"] not in p["categories"]:
            errors.append(f"place {p['id']}: unknown category in {p['categories']}")
        if not (12.4 < p["lat"] < 12.7 and 75.2 < p["lon"] < 75.6):
            errors.append(f"place {p['id']}: the location isn't near Sullia")
        if any(not t.get("en") or not t.get("kn") for t in p["tips"] + p["tags"]):
            errors.append(f"place {p['id']}: each tip and tag needs both languages")
    if not 6 <= sum(bool(p.get("iconic")) for p in places["places"]) <= 8:
        errors.append("there must be 6 to 8 iconic places")
    for c in contacts:
        if c["category"] not in GROUPS:
            errors.append(f"contact {c['id']}: category {c['category']!r} isn't one of {sorted(GROUPS)}")
        if not re.fullmatch(r"\d{3,4}|0\d{2,5}-\d{5,8}|\d{10}", c["phone"]):
            errors.append(f"contact {c['id']}: unexpected phone number {c['phone']!r}")
    for e in errors:
        print(f"ERROR {e}")
    print(f"{len(facts)} facts, {len(places['places'])} places and {len(contacts)} contacts checked, {len(errors)} problem(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
