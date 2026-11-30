#!/usr/bin/env python3
"""List Wikipedia sources that have changed, for the owner to review -> data/content_review.json.

People, facts and place descriptions are researched text, so this never edits them. It compares
each cited Wikipedia article's latest revision with the one last reviewed. To mark an
article as reviewed, set its "reviewed" number to "latest". Articles are checked up to
50 at a time, so a run makes only a few requests. Other sources have to be checked by hand.
"""
from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path
from urllib.parse import unquote, urlencode, urlparse

import common

log = logging.getLogger("check_content")
FILES = ("people", "facts", "map_places")


def cited() -> dict[str, dict[str, set[str]]]:
    """{"kn": {"Article title": {"people:some-id", ...}}}"""
    found: dict[str, dict[str, set[str]]] = {}
    for name in FILES:
        data = common.load_json(common.DATA / f"{name}.json", [])
        rows = data if isinstance(data, list) else data.get("people") or data.get("places") or []
        for row in rows:
            for url in {row.get("source"), row.get("sourceUrl"), *(row.get("moreSources") or [])}:
                part = urlparse(url or "")
                if part.hostname in ("en.wikipedia.org", "kn.wikipedia.org") and part.path.startswith("/wiki/"):
                    title = unquote(part.path[6:]).replace("_", " ")
                    found.setdefault(part.hostname[:2], {}).setdefault(title, set()).add(f"{name}:{row['id']}")
    return found


def latest_revisions(lang: str, titles: list[str]) -> dict[str, int]:
    out: dict[str, int] = {}
    for i in range(0, len(titles), 50):
        query = urlencode({"action": "query", "prop": "info", "titles": "|".join(titles[i:i + 50]), "redirects": 1,
                           "format": "json", "formatversion": 2})
        data = json.loads(common.fetch_text(f"https://{lang}.wikipedia.org/w/api.php?{query}", timeout=12))["query"]
        renamed = {r["from"]: r["to"] for key in ("normalized", "redirects") for r in data.get(key, [])}
        revs = {p["title"]: p["lastrevid"] for p in data["pages"] if p.get("lastrevid")}
        for title in titles[i:i + 50]:
            end = title
            for _ in range(3):
                end = renamed.get(end, end)
            if end in revs:
                out[title] = revs[end]
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, default=common.DATA / "content_review.json")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING)

    saved = common.load_json(args.output, {})
    articles = dict(saved.get("articles") or {})
    sources, failed = cited(), False
    if not sources:
        log.warning("no cited articles found; nothing was checked")
        return 0
    wanted = set()
    for lang, pages in sources.items():
        wanted |= {f"{lang}:{title}" for title in pages}
        try:
            revs = latest_revisions(lang, sorted(pages))
        except Exception as exc:  # keep what we already know
            log.warning("%s Wikipedia check failed: %s", lang, exc)
            failed = True
            continue
        for title, used_by in pages.items():
            key = f"{lang}:{title}"
            if title not in revs:
                log.warning("article not found: %s", key)
                continue
            old = articles.get(key, {})
            articles[key] = {"reviewed": old.get("reviewed", revs[title]), "latest": revs[title], "used_by": sorted(used_by)}
    articles = {k: articles[k] for k in sorted(articles) if k in wanted}
    changed = [{"article": k, "compare": f"https://{k[:2]}.wikipedia.org/w/index.php?diff={v['latest']}&oldid={v['reviewed']}",
                "used_by": v["used_by"]} for k, v in articles.items() if v["latest"] != v["reviewed"]]
    common.write_json(args.output, {
        "note": "Possible updates to review by hand. Published text is never changed automatically.",
        "checked_at": saved.get("checked_at") if failed else common.now_ist().isoformat(timespec="seconds"),
        "needs_review": changed,
        "articles": articles,
    })
    log.info("%d articles, %d to review", len(articles), len(changed))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
