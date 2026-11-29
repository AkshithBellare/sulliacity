#!/usr/bin/env python3
"""Check data/people.json: required fields, a source for every person, credits on every photo, max 50."""
import json
import re
import sys
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "data" / "people.json"
PUBLIC = PATH.parent.parent / "public"
MAX_PEOPLE = 50
REQUIRED = ["id", "name", "category", "field", "city_link", "bio", "contribution", "source"]
DATE = re.compile(r"^\d{4}(-\d{2}-\d{2})?$")


def main() -> int:
    data = json.loads(PATH.read_text(encoding="utf-8"))
    people = data.get("people", [])
    errors = []
    if len(people) > MAX_PEOPLE:
        errors.append(f"{len(people)} people listed; the limit is {MAX_PEOPLE}")
    seen = set()
    for i, p in enumerate(people):
        label = p.get("id") or f"#{i}"
        for key in REQUIRED:
            if not str(p.get(key, "")).strip():
                errors.append(f"{label}: missing {key}")
        if p.get("id") in seen:
            errors.append(f"{label}: duplicate id")
        seen.add(p.get("id"))
        if not str(p.get("source", "")).startswith("https://"):
            errors.append(f"{label}: source must be an https URL")
        for key in ("born", "died"):
            val = p.get(key, "")
            if val and not DATE.match(val):
                errors.append(f"{label}: {key} must be YYYY or YYYY-MM-DD, got {val!r}")
        photo = p.get("photo")
        if photo is not None:
            for key in ("src", "file", "author", "license"):
                if not str(photo.get(key, "")).strip():
                    errors.append(f"{label}: photo needs {key}")
            local = PUBLIC / str(photo.get("src", "")).lstrip("/")
            if photo.get("src") and not local.is_file():
                errors.append(f"{label}: photo file {local} is missing")
    for e in errors:
        print(f"ERROR {e}")
    print(f"{len(people)} people checked, {len(errors)} problem(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
