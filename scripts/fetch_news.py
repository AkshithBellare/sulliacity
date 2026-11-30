#!/usr/bin/env python3
"""
Sullia headlines (English) from Google News RSS. The Kannada feed had no recent Sullia
items when checked in November 2026, so it is not used.
Stores headline, publisher, time and link only, never article text.
"""
from __future__ import annotations

import argparse
from datetime import timedelta
from email.utils import parsedate_to_datetime
import hashlib
import logging
from pathlib import Path
import re
import sys
from urllib.parse import quote
import xml.etree.ElementTree as ET

from common import DATA, IST, fetch_text, load_json, now_ist, write_json

FEEDS = {
    "en": f"https://news.google.com/rss/search?q={quote('(Sullia OR Sulya) (Karnataka OR "Dakshina Kannada" OR Daijiworld) when:21d')}&hl=en-IN&gl=IN&ceid=IN:en",
}
# English results mix in travel blogs and score pages, so keep established newsrooms.
PUBLISHERS = (
    "the hindu", "times of india", "deccan herald", "mangalore today", "daijiworld", "mangalorean",
    "udayavani", "news karnataka", "newskarnataka", "vartha bharati", "varthabharati",
    "new indian express", "news minute", "coastaldigest", "hindustan times", "indian express", "megamedia",
)
LOCAL = {
    # The headline itself must name the town or somewhere in the taluk. "Bellare" alone isn't
    # enough because it's also a surname.
    "en": re.compile(r"\bsull?[iy]a\b|aranthodu?|guth?t?igaru?|jalsoor|thodikana|mandekolu?|kollamogr[ua]|ajjavara|in bellare|bellare:", re.I),
}
MAX_AGE = timedelta(days=21)  # a small town has only a few stories a week
MAX_PER_LANG = 12
log = logging.getLogger("fetch_news")


def parse_feed(xml_text: str, lang: str) -> list[dict]:
    if "<!DOCTYPE" in xml_text or "<!ENTITY" in xml_text:
        raise ValueError("feed contains a DTD; refusing to parse it")
    rows, seen = [], set()
    for item in ET.fromstring(xml_text).iter("item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        source = (item.findtext("source") or "").strip()
        if source and title.endswith(f" - {source}"):
            title = title[: -len(source) - 3].strip()
        try:
            published = parsedate_to_datetime(item.findtext("pubDate") or "").astimezone(IST)
        except (TypeError, ValueError):
            continue
        if not title or not source or not link.startswith("https://") or now_ist() - published > MAX_AGE:
            continue
        if not LOCAL[lang].search(title):
            continue
        if lang == "en" and not any(p in source.lower() for p in PUBLISHERS):
            continue
        key = re.sub(r"\W+", "", title.lower())[:60]
        if key in seen:
            continue
        seen.add(key)
        rows.append({
            "id": hashlib.sha1(link.encode()).hexdigest()[:12],
            "lang": lang,
            "title": title,
            "source": source,
            "url": link,
            "published_at": published.isoformat(timespec="seconds"),
        })
    rows.sort(key=lambda r: r["published_at"], reverse=True)
    return rows[:MAX_PER_LANG]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, default=DATA / "news.json")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING)

    prev = load_json(args.output, {}).get("items", [])
    items, updated = [], 0
    for lang, url in FEEDS.items():
        try:
            rows = parse_feed(fetch_text(url), lang)
            if not rows:
                raise ValueError("no matching headlines")
            items.extend(rows)
            updated += 1
            log.info("%s: %d headlines", lang, len(rows))
        except Exception as exc:  # noqa: BLE001
            log.warning("%s headlines kept from the last run: %s", lang, exc)
            items.extend(r for r in prev if r.get("lang") == lang)
    if not updated:
        return 0
    write_json(args.output, {
        "generated_at": now_ist().isoformat(timespec="seconds"),
        "sources": [{"name": "Google News RSS", "lang": k, "url": v} for k, v in FEEDS.items()],
        "items": items,
    })
    return 0


if __name__ == "__main__":
    sys.exit(main())
