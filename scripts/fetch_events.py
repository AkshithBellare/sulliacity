#!/usr/bin/env python3
"""Upcoming Sullia taluk events announced by Amara Suddi (public WordPress feed, no key).

The rules are deliberately strict and use no AI. A post becomes an event only if its
headline (1) gives exactly one date or date range, written as an announcement, (2) names
a place in Sullia taluk and (3) isn't a market rate, power cut, protest, advert,
deadline, visit or report. Only the headline, date, place, publisher and link are
stored, never the article text. Events added by hand are never changed or removed.
"""
from __future__ import annotations

import argparse
from datetime import date, timedelta
import html
import json
import logging
from pathlib import Path
import re

import common
import validate_events

log = logging.getLogger("fetch_events")

SOURCE = "Amara Suddi"
SITE = "https://amarasuddi.com/"
FEED = SITE + "wp-json/wp/v2/posts"
LOOKBACK_DAYS = 45
MAX_PAGES = 8
MAX_DAYS_AHEAD = 120
KEEP_PAST_DAYS = 7

KN = "ಀ-೿‌‍"
MONTHS = {
    "ಜನವರಿ": 1, "ಜ": 1, "ಫೆಬ್ರವರಿ": 2, "ಫೆ": 2, "ಮಾರ್ಚ್": 3, "ಮಾ": 3, "ಏಪ್ರಿಲ್": 4, "ಎಪ್ರಿಲ್": 4, "ಏ": 4, "ಎ": 4,
    "ಮೇ": 5, "ಜೂನ್": 6, "ಜೂ": 6, "ಜುಲೈ": 7, "ಜು": 7, "ಆಗಸ್ಟ್": 8, "ಆ": 8, "ಸೆಪ್ಟೆಂಬರ್": 9, "ಸೆ": 9,
    "ಅಕ್ಟೋಬರ್": 10, "ಅ": 10, "ನವೆಂಬರ್": 11, "ನ": 11, "ಡಿಸೆಂಬರ್": 12, "ಡಿ": 12,
}
MONTH = "|".join(sorted(MONTHS, key=len, reverse=True))
# Not preceded by a Kannada letter, so the end of a word ("ಕಾಲೇಜಿನ 47ನೇ") is never a month.
DATE_RE = re.compile(
    rf"(?<![{KN}])(?P<month>{MONTH})‌?\s*\.?\s*(?P<day>\d{{1,2}})(?!\d)"
    rf"(?:\s*(?:,|-|–|ಮತ್ತು|ರಿಂದ)\s*(?:(?P<month2>{MONTH})\s*\.?\s*)?(?P<last>\d{{1,2}})(?!\d))?"
    rf"(?P<tail>\s*(?:ರಂದು|ರಿಂದ|ರವರೆಗೆ|ರ ವರೆಗೆ|:|\)|ರಂಗಮನೆ))?"
)
REJECT_RE = re.compile(
    "ಮಾರುಕಟ್ಟೆ|ಧಾರಣೆ|ಭವಿಷ್ಯ|ವಿದ್ಯುತ್|ಪ್ರತಿಭಟನೆ|ಪ್ರತಿಭಟನಾ|ಧರಣಿ|ಆಗ್ರಹ|ಖಂಡಿಸಿ|ಪಾದಯಾತ್ರೆ|ನೇಮಕಾತಿ|ಹುದ್ದೆ|ಅರ್ಜಿ|"
    "ಕೊನೆಯ ದಿನ|ಆಫರ್|ರಿಯಾಯಿತಿ|ಶುಭಾರಂಭ|ಭೇಟಿ|ಸಂಪನ್ನ|ಸಮಾರೋಪಗೊಂಡ|ನಡೆಯಿತು|ಪ್ರದಾನ|ಬಂಧನ|ನಿಧನ|ಉತ್ತರಕ್ರಿಯೆ|ಜಾಗೃತಿ ದಿನ"
)
# Places in the headline -> (Kannada, English). Villages come from the KGIS list for taluk 2405.
# Names that could also mean places outside the taluk (Panja, Sampaje, Subrahmanya) are left out.
PLACES = {
    "ಸುಳ್ಯ": "Sullia", "ರಂಗಮನೆ": "Rangamane, Sullia", "ಎನ್ಎಂಸಿ": "Nehru Memorial College, Sullia",
    "ನೆಹರೂ ಮೆಮೋರಿಯಲ್ ಕಾಲೇಜ": "Nehru Memorial College, Sullia", "ಕೇರ್ಪಳ": "Kerpala, Sullia",
    "ಕಲ್ಚರ್ಪೆ": "Kalcherpe", "ದುಗ್ಗಲಡ್ಕ": "Duggaladka", "ಬೆಳ್ಳಾರೆ": "Bellare",
    "ಗುತ್ತಿಗಾರ": "Guthigaru", "ಜಾಲ್ಸೂರ": "Jalsoor", "ಅಜ್ಜಾವರ": "Ajjavara", "ಆಲೆಟ್ಟಿ": "Aletty", "ಅಲೆಟ್ಟಿ": "Aletty",
    "ಅರಂತೋಡ": "Aranthodu", "ತೊಡಿಕಾನ": "Thodikana", "ಮಂಡೆಕೋಲ": "Mandekolu",
    "ಕನಕಮಜಲು": "Kanakamajalu", "ಐವರ್ನಾಡ": "Aivarnadu", "ಉಬರಡ್ಕ": "Ubaradka Mittur", "ಮರ್ಕಂಜ": "Markanja",
    "ದೇವಚಳ್ಳ": "Devachalla", "ಎಲಿಮಲೆ": "Elimale", "ಹರಿಹರ ಪಳ್ಳತ್ತಡ್ಕ": "Harihara Pallathadka",
    "ಹರಿಹರ ಪಲ್ಲತ್ತಡ್ಕ": "Harihara Pallathadka", "ಕೊಲ್ಲಮೊಗ್ರ": "Kollamogru", "ಕಲ್ಮಕಾರ": "Kalmakaru",
    "ಮಡಪ್ಪಾಡಿ": "Madappady", "ಕಳಂಜ": "Kalanja", "ಪೆರುವಾಜೆ": "Peruvaje", "ಮುರುಳ್ಯ": "Murulya",
    "ನಾಲ್ಕೂರ": "Nalkur", "ಅಮರಪಡ್ನೂರ": "Amarapadnur", "ಅಮರಮುಡ್ನೂರ": "Amaramudnur", "ಬಾಳಿಲ": "Balila",
}
VENUES_KN = {
    "Sullia": "ಸುಳ್ಯ", "Rangamane, Sullia": "ರಂಗಮನೆ, ಸುಳ್ಯ", "Nehru Memorial College, Sullia": "ನೆಹರು ಸ್ಮಾರಕ ಮಹಾವಿದ್ಯಾಲಯ, ಸುಳ್ಯ",
    "Kerpala, Sullia": "ಕೇರ್ಪಳ, ಸುಳ್ಯ", "Kalcherpe": "ಕಲ್ಚರ್ಪೆ", "Duggaladka": "ದುಗ್ಗಲಡ್ಕ", "Bellare": "ಬೆಳ್ಳಾರೆ", "Guthigaru": "ಗುತ್ತಿಗಾರು",
    "Jalsoor": "ಜಾಲ್ಸೂರು", "Ajjavara": "ಅಜ್ಜಾವರ", "Aletty": "ಆಲೆಟ್ಟಿ", "Aranthodu": "ಅರಂತೋಡು", "Thodikana": "ತೊಡಿಕಾನ", "Mandekolu": "ಮಂಡೆಕೋಲು",
    "Kanakamajalu": "ಕನಕಮಜಲು", "Aivarnadu": "ಐವರ್ನಾಡು", "Ubaradka Mittur": "ಉಬರಡ್ಕ ಮಿತ್ತೂರು", "Markanja": "ಮರ್ಕಂಜ", "Devachalla": "ದೇವಚಳ್ಳ",
    "Elimale": "ಎಲಿಮಲೆ", "Harihara Pallathadka": "ಹರಿಹರ ಪಲ್ಲತ್ತಡ್ಕ", "Kollamogru": "ಕೊಲ್ಲಮೊಗ್ರು", "Kalmakaru": "ಕಲ್ಮಕಾರು", "Madappady": "ಮಡಪ್ಪಾಡಿ",
    "Kalanja": "ಕಳಂಜ", "Peruvaje": "ಪೆರುವಾಜೆ", "Murulya": "ಮುರುಳ್ಯ", "Nalkur": "ನಾಲ್ಕೂರು", "Amarapadnur": "ಅಮರಪಡ್ನೂರು",
    "Amaramudnur": "ಅಮರಮುಡ್ನೂರು", "Balila": "ಬಾಳಿಲ",
}
CATEGORY_WORDS = [
    ("health", "ರಕ್ತದಾನ|ವೈದ್ಯಕೀಯ|ಚಿಕಿತ್ಸಾ|ತಪಾಸಣ|ಲಸಿಕಾ"),
    ("sports", "ಪಂದ್ಯಾಟ|ಕ್ರೀಡಾ|ಕಬಡ್ಡಿ|ಕ್ರಿಕೆಟ್|ವಾಲಿಬಾಲ್"),
    ("culture", "ನಾಟಕ|ಯಕ್ಷಗಾನ|ಸಾಹಿತ್ಯ|ಕೃತಿ|ಸಂಗೀತ|ಸಾಂಸ್ಕೃತಿಕ"),
    # A college jubilee also contains a festival word ("ಮಹೋತ್ಸವ"), so education comes first.
    ("education", "ಕಾಲೇಜ|ಶಾಲೆ|ಶಾಲಾ|ತರಬೇತಿ|ಉದ್ಯೋಗ ಮೇಳ|ಶಿಬಿರ"),
    ("festival", "ಜಾತ್ರೆ|ಜಾತ್ರಾ|ಉತ್ಸವ|ೋತ್ಸವ|ಪ್ರತಿಷ್ಠಾ|ಭಜನೆ|ಪೂಜೆ|ನೇಮ|ಉರೂಸ್|ಹಬ್ಬ"),
]


def plain(raw: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))).strip()


def find_dates(title: str, posted: date) -> tuple[date, date] | None:
    """The one date or range in a headline. None if there are none, several, or no announcing word."""
    found, announced = set(), False
    for m in DATE_RE.finditer(title):
        month = MONTHS[m["month"]]
        announced |= bool(m["tail"]) or "ರಿಂದ" in m[0]
        try:
            start = date(posted.year, month, int(m["day"]))
            if start < posted - timedelta(days=60):
                start = start.replace(year=posted.year + 1)
            end = start
            if m["last"]:
                end = start.replace(month=MONTHS[m["month2"]] if m["month2"] else month, day=int(m["last"]))
                if end < start:  # a range that runs into January
                    end = end.replace(year=end.year + 1)
        except ValueError:
            return None
        found.add((start, end))
    return found.pop() if announced and len(found) == 1 else None


def find_place(title: str) -> tuple[str, str]:
    """(place named, venue). The venue stays blank unless the headline says the event is held there."""
    hits = [(m.start(), kn, en) for kn, en in PLACES.items() if (m := re.search(rf"(?<![{KN}]){kn}", title))]
    if not hits:
        return "", ""
    # A specific place beats the town's name; otherwise the first one named wins.
    hits.sort(key=lambda h: (h[2] == "Sullia", h[0]))
    for _, kn, en in hits:
        if re.search(rf"(?<![{KN}]){kn}[{KN}]*ಲ್ಲಿ(?![{KN}])", title) or re.match(rf"{kn}[{KN}]*\s*:", title):
            return hits[0][2], en
    return hits[0][2], ""


def parse_post(post: dict, today: date) -> dict | None:
    title = plain(post["title"]["rendered"])
    posted = date.fromisoformat(post["date"][:10])
    link = post["link"]
    if REJECT_RE.search(title) or not link.startswith(SITE):
        return None
    dates, (place, venue) = find_dates(title, posted), find_place(title)
    if not dates or not place:
        return None
    start, end = dates
    if not posted <= start <= posted + timedelta(days=MAX_DAYS_AHEAD) or end < today:
        return None
    return {
        "id": f"amarasuddi-{int(post['id'])}",
        "title": title,
        "title_local": title,
        "title_lang": "kn",
        "date": start.isoformat(),
        "end_date": end.isoformat() if end > start else "",
        "start_time": "",
        "venue": venue,
        "venue_local": VENUES_KN[venue] if venue else "",
        "category": next((c for c, words in CATEGORY_WORDS if re.search(words, title)), "community"),
        "url": link,
        "source_url": link,
        "sourceUrl": link,
        "source": SOURCE,
        "fetchedAt": today.isoformat(),
        "verified": True,
        "auto": True,
    }


def drop_repeats(events: list[dict]) -> list[dict]:
    """Publishers often post one announcement twice. Keep the longer headline for the same day and place."""
    kept: list[dict] = []
    for e in sorted(events, key=lambda e: -len(e["title"])):
        words = set(re.findall(rf"[{KN}]{{3,}}", e["title"]))
        if not any(k["date"] == e["date"] and k["venue"] == e["venue"]
                   and len(words & set(re.findall(rf"[{KN}]{{3,}}", k["title"]))) >= 0.6 * max(1, len(words))
                   for k in kept):
            kept.append(e)
    return kept


def fetch_posts(today: date) -> list[dict]:
    after = (today - timedelta(days=LOOKBACK_DAYS)).isoformat()
    posts: list[dict] = []
    for page in range(1, MAX_PAGES + 1):
        url = f"{FEED}?after={after}T00:00:00&per_page=100&page={page}&_fields=id,date,link,title"
        try:
            batch = json.loads(common.fetch_text(url, timeout=12))
        except Exception:
            if page == 1:
                raise
            log.warning("Stopped at feed page %d", page)
            break
        posts += batch
        if len(batch) < 100:
            break
    if not posts:
        raise ValueError("the feed returned no posts")
    return posts


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, default=common.DATA / "events.json")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING)

    today = common.now_ist().date()
    saved = common.load_json(args.output, None) or common.load_json(common.DATA / "events.json", {"events": []})
    manual = [e for e in saved["events"] if not e.get("auto")]
    auto = {e["id"]: e for e in saved["events"] if e.get("auto")}
    ok = False
    try:
        fresh = [e for e in (parse_post(p, today) for p in fetch_posts(today)) if e]
        auto.update({e["id"]: e for e in fresh})
        ok = True
    except Exception as exc:  # keep the saved events
        log.warning("%s failed, keeping saved events: %s", SOURCE, exc)

    by_hand = {e.get("url") for e in manual}
    cutoff = (today - timedelta(days=KEEP_PAST_DAYS)).isoformat()
    kept = drop_repeats([e for e in auto.values()
                         if (e["end_date"] or e["date"]) >= cutoff and e["url"] not in by_hand])
    payload = {
        **saved,
        "updated_at": today.isoformat() if ok else saved.get("updated_at", today.isoformat()),
        "events": sorted(manual + kept, key=lambda e: (e["date"], e["id"])),
    }
    errors = validate_events.validate_events_payload(payload)
    if errors:
        log.error("Not saved: %s", errors[:3])
        return 1
    common.write_json(args.output, payload)
    log.info("%d events (%d from %s)", len(payload["events"]), len(kept), SOURCE)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
