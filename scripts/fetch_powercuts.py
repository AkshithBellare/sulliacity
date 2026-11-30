#!/usr/bin/env python3
"""
Fetch MESCOM scheduled power outages for Sullia taluk and write data/powercuts.json.

How MESCOM publishes this (checked Nov 2026):
  https://mescom.karnataka.gov.in/7/power-outages/en lists "Weekly" and "Next Month"
  scheduled outages per circle (Mangalore, Udupi, Shivamogga, Chikkamagaluru). Each row
  links to a PDF holding a 12-column table:
    DIVISION | SUBDIVISION | SUBSTATION | FEEDER_NAME | SECTION | FROM DATE | FROM TIME |
    TO DATE | TO TIME | DURATION | AREA EFFECTED | REASON FOR POWER OUTAGE
  ccc.mesco.in is tried as a secondary listing page; it is often down or has an
  expired TLS certificate, in which case it is skipped (TLS is never disabled).

Output (data/powercuts.json):
  {"generated_at": "...", "sources": [...], "outages": [
     {"id", "area", "feeder", "date", "start_time", "end_time", "reason"}, ...]}

Fallback: if no page could be fetched, or no rows could be parsed, an existing valid
output file is left untouched. The page hides outages whose date has passed. All writes go
through a temp file + os.replace, so the file is never half-written.

Requires: pdfplumber  (pip install pdfplumber)
Usage:    python scripts/fetch_powercuts.py [--output data/powercuts.json] [--pdf local.pdf ...]
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import html
import io
import json
import logging
import os
import re
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

LISTING_PAGES = [
    "https://mescom.karnataka.gov.in/7/power-outages/en",
    "https://ccc.mesco.in/",
]

# MESCOM's PDFs had no Sullia subdivision when checked in November 2026. Taluk villages are
# listed under Subrahmanya, Kadaba and Puttur, which also serve other taluks. So a row
# is kept only if its feeder or area names the town or a village on the KGIS list for taluk 2405
# (or Elimale, in Devachalla). Whole names only: "Sulliapadavu" and "Kuriya Panja" are
# elsewhere. Balpa, Panja, Yenekallu and Subrahmanya aren't on the KGIS list.
VILLAGES = {
    "Sullia": "sull?[iy]a", "Aivarnadu": "aivarnadu?", "Aivathoklu": "(?:ai|i)vatt?h?okl?u?lu", "Ajjavara": "ajjavara",
    "Aletty": "alett[iy]", "Amaramudnur": "amara ?mudnuru?", "Amarapadnur": "amara ?padnuru?",
    "Aranthodu": "aranth?odu?", "Balugodu": "bal[ua]godu?", "Balila": "balila", "Bellare": "bellare",
    "Devachalla": "devachalla", "Elimale": "elimale", "Guthigaru": "gutt?h?igaru?",
    "Harihara Pallathadka": "harihara(?: pallath?adka)?", "Jalsoor": "jals(?:oo|u)ru?", "Kalanja": "kalanja",
    "Kalmadka": "kalmadka", "Kalmakaru": "kalmakaru?", "Kanakamajalu": "kanaka ?majalu", "Kollamogru": "kollamog(?:ru|ra)",
    "Kuthkunja": "kuth?u?kunja", "Madappady": "mada?pp?h?ad[iy]", "Mandekolu": "mandekolu?", "Markanja": "mara?kanja",
    "Mupperiya": "mupp?eriya", "Murulya": "murulya", "Nalkur": "nalk(?:oo|u)ru?", "Nellur Kemraje": "nell?uru? ?kemraje",
    "Pambethady": "pambeth?ad[iy]", "Peruvaje": "peruvaje", "Thodikana": "thodikana",
    "Ubaradka Mittur": "ubaradka",
}
VILLAGE_RES = {name: re.compile(rf"(?<![a-z]){pat}(?![a-z])", re.IGNORECASE) for name, pat in VILLAGES.items()}

USER_AGENT = "Mozilla/5.0 (compatible; powercuts-fetcher/1.0)"
TIMEOUT = 12  # MESCOM is often slow. Four requests at most should fit in the refresh limit
MAX_PDF_BYTES = 25 * 1024 * 1024
REQUIRED_FIELDS = ("id", "area", "feeder", "date", "start_time", "end_time", "reason")

DATE_RE = re.compile(r"^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\s*$")
TIME_RE = re.compile(r"(\d{1,2})[:.](\d{2})")

# Default column positions for the 12-column MESCOM table.
DEFAULT_COLS = {
    "division": 0, "subdivision": 1, "substation": 2, "feeder": 3, "section": 4,
    "from_date": 5, "from_time": 6, "to_date": 7, "to_time": 8,
    "area": 10, "reason": 11,
}

log = logging.getLogger("fetch_powercuts")


# --------------------------------------------------------------------------- fetch

def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        data = resp.read(MAX_PDF_BYTES + 1)
    if len(data) > MAX_PDF_BYTES:
        raise ValueError(f"response too large: {url}")
    return data


def find_outage_pdfs(page_html: str, base_url: str) -> list[str]:
    """Return PDF links from tables on an outage listing page (in page order, deduped)."""
    links: list[str] = []
    tables = re.findall(r"(?is)<table\b.*?</table>", page_html) or [page_html]
    for table in tables:
        text = re.sub(r"<[^>]+>", " ", table)
        if not re.search(r"(?i)outage|shut\s*down|interruption|circle", text):
            continue
        for row in re.findall(r"(?is)<tr\b.*?</tr>", table):
            hrefs = re.findall(r"""(?i)href\s*=\s*["']([^"']+\.pdf)["']""", row)
            if not hrefs or not re.search(r"(?i)mangal(?:ore|uru)", re.sub(r"<[^>]+>", " ", row)):
                continue
            # Some rows carry a stale extra link before the real one; the last link
            # in the row is the "View" button.
            href = html.unescape(hrefs[-1]).strip()
            url = urllib.parse.urljoin(base_url, urllib.parse.quote(href, safe=":/?&=%#"))
            if url not in links:
                links.append(url)
    return links


# --------------------------------------------------------------------------- parse

def clean(cell) -> str:
    return re.sub(r"\s+", " ", (cell or "")).strip(" ,")


def norm_date(s: str) -> str | None:
    m = DATE_RE.match(s or "")
    if not m:
        return None
    d, mth, y = (int(x) for x in m.groups())
    if y < 100:
        y += 2000
    try:
        return dt.date(y, mth, d).isoformat()
    except ValueError:
        return None


def norm_time(s: str) -> str:
    # PDF text often comes out letter-spaced ("1 0 : 0 0"), so drop whitespace first.
    m = TIME_RE.search(re.sub(r"\s+", "", s or ""))
    if not m:
        return clean(s)
    h, mi = int(m.group(1)), int(m.group(2))
    return f"{h:02d}:{mi:02d}" if h < 24 and mi < 60 else clean(s)


def column_map(header: list[str]) -> dict[str, int] | None:
    """Build a column map from a header row like ['DIVISION', ..., 'FROM', None, 'TO', ...]."""
    up = [clean(c).upper() for c in header]
    if "FEEDER" not in " ".join(up) or not any(c == "FROM" or c.startswith("FROM") for c in up):
        return None
    cols = dict(DEFAULT_COLS)
    for i, c in enumerate(up):
        if c.startswith("DIVISION"):
            cols["division"] = i
        elif c.startswith("SUBDIVISION"):
            cols["subdivision"] = i
        elif c.startswith("SUBSTATION"):
            cols["substation"] = i
        elif "FEEDER" in c:
            cols["feeder"] = i
        elif c.startswith("SECTION"):
            cols["section"] = i
        elif c.startswith("FROM"):
            cols["from_date"], cols["from_time"] = i, i + 1
        elif c == "TO" or c.startswith("TO "):
            cols["to_date"], cols["to_time"] = i, i + 1
        elif c.startswith("AREA"):
            cols["area"] = i
        elif c.startswith("REASON"):
            cols["reason"] = i
    return cols


def get(row: list, cols: dict[str, int], key: str) -> str:
    i = cols.get(key)
    return clean(row[i]) if i is not None and i < len(row) else ""


def parse_pdf(data: bytes, source: str) -> list[dict]:
    import pdfplumber  # imported lazily so --help works without it

    records: list[dict] = []
    cols = dict(DEFAULT_COLS)
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                for row in table:
                    if not row or not any(row):
                        continue
                    first = clean(row[0])
                    if first.upper().startswith("DIVISION"):
                        cm = column_map(row)
                        if cm:
                            cols = cm
                        continue  # header or "Division: X" banner
                    date = norm_date(get(row, cols, "from_date"))
                    if date:
                        records.append({
                            "division": get(row, cols, "division"),
                            "subdivision": get(row, cols, "subdivision"),
                            "substation": get(row, cols, "substation"),
                            "feeder": get(row, cols, "feeder"),
                            "section": get(row, cols, "section"),
                            "date": date,
                            "start_time": norm_time(get(row, cols, "from_time")),
                            "end_time": norm_time(get(row, cols, "to_time")),
                            "area": get(row, cols, "area"),
                            "reason": get(row, cols, "reason"),
                            "source": source,
                        })
                    elif records and not any(clean(c) for c in row[: cols["feeder"] + 1]):
                        # Row split across a page/cell boundary: continuation of the last record.
                        extra_area = get(row, cols, "area")
                        extra_reason = get(row, cols, "reason")
                        if extra_area:
                            records[-1]["area"] = clean(f"{records[-1]['area']}, {extra_area}")
                        if extra_reason:
                            records[-1]["reason"] = clean(f"{records[-1]['reason']} {extra_reason}")
    return records


def taluk_villages(rec: dict) -> list[str]:
    text = f"{rec.get('feeder', '')} | {rec.get('area', '')}"
    return [name for name, pat in VILLAGE_RES.items() if pat.search(text)]


def matches(rec: dict) -> bool:
    # Village names repeat across taluks (MESCOM's Ujjire subdivision has another Kalanja), so the
    # row must also come from the division that serves Sullia.
    unit = f"{rec.get('division', '')} | {rec.get('subdivision', '')}"
    return bool(re.search(r"(?i)^puttur\b|\bsull?[iy]a\b", unit)) and bool(taluk_villages(rec))


def to_outage(rec: dict) -> dict:
    key = "|".join(rec[k].lower() for k in ("substation", "feeder", "date", "start_time", "end_time"))
    return {
        "id": hashlib.sha1(key.encode()).hexdigest()[:12],
        "area": rec["area"],
        "villages": taluk_villages(rec),
        "subdivision": rec["subdivision"],
        "feeder": rec["feeder"],
        "date": rec["date"],
        "start_time": rec["start_time"],
        "end_time": rec["end_time"],
        "reason": rec["reason"],
    }


# --------------------------------------------------------------------------- output

def is_valid_output(path: Path) -> bool:
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    outages = doc.get("outages") if isinstance(doc, dict) else None
    return isinstance(outages, list) and all(
        isinstance(o, dict) and all(k in o for k in REQUIRED_FIELDS) for o in outages)


def atomic_write_json(path: Path, doc: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(doc, f, ensure_ascii=False, indent=2)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, 0o644)  # mkstemp creates 0600; match the other data/*.json files
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def write_fallback(path: Path, reason: str) -> None:
    if is_valid_output(path):
        log.warning("%s; keeping existing %s", reason, path)
        return
    log.warning("%s; writing empty outages list to %s", reason, path)
    atomic_write_json(path, {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "sources": [],
        "outages": [],
    })


# --------------------------------------------------------------------------- main

def collect(local_pdfs: list[str]) -> tuple[list[dict], list[str], bool, bool]:
    """Return (records, sources_parsed, any_source_reached, every_listed_pdf_parsed)."""
    records: list[dict] = []
    sources: list[str] = []
    reached = False
    complete = True

    pdf_jobs: list[tuple[str, bytes | None]] = []
    if local_pdfs:
        pdf_jobs = [(p, Path(p).read_bytes()) for p in local_pdfs]
    else:
        for page_url in LISTING_PAGES:
            try:
                page = fetch(page_url).decode("utf-8", errors="replace")
            except (urllib.error.URLError, OSError, ValueError) as e:
                log.warning("cannot fetch %s: %s", page_url, e)
                continue
            reached = True
            pdfs = find_outage_pdfs(page, page_url)
            log.info("%s: %d outage PDF(s)", page_url, len(pdfs))
            pdf_jobs.extend((u, None) for u in pdfs)

    for src, data in pdf_jobs:
        try:
            if data is None:
                data = fetch(src)
            if not data.startswith(b"%PDF"):
                raise ValueError("not a PDF")
            recs = parse_pdf(data, src)
        except Exception as e:  # one bad PDF must not sink the run
            log.warning("skipping %s: %s", src, e)
            complete = False
            continue
        reached = True
        sources.append(src)
        records.extend(recs)
        log.info("%s: %d row(s)", src, len(recs))
    return records, sources, reached, complete


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--output", default=str(Path(__file__).resolve().parent.parent / "data" / "powercuts.json"))
    ap.add_argument("--pdf", nargs="*", default=[], help="parse local PDF(s) instead of fetching")
    ap.add_argument("-v", "--verbose", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING,
                        format="%(levelname)s %(message)s")
    out = Path(args.output)

    try:
        import pdfplumber  # noqa: F401
    except ImportError:
        write_fallback(out, "pdfplumber is not installed (pip install pdfplumber)")
        return 1

    # Upstream failures degrade gracefully with exit 0 (same convention as fetch_apmc.py),
    # so a scheduled build keeps going with the last good data.
    try:
        records, sources, reached, complete = collect(args.pdf)
    except Exception as e:
        write_fallback(out, f"unexpected error: {e}")
        return 0
    if not reached:
        write_fallback(out, "no MESCOM source reachable")
        return 0

    outages: dict[str, dict] = {}
    if not complete and is_valid_output(out):
        # A listed PDF failed, so this run is partial: keep what the last run found.
        for o in json.loads(out.read_text(encoding="utf-8"))["outages"]:
            outages[o["id"]] = o
    for rec in records:
        if matches(rec):
            o = to_outage(rec)
            outages.setdefault(o["id"], o)  # weekly + monthly PDFs repeat rows
    result = sorted(outages.values(), key=lambda o: (o["date"], o["start_time"], o["feeder"]))

    if not records:
        write_fallback(out, "no rows could be parsed")
        return 0
    # Rows parsed but none for this taluk means no listed outages, so write the empty list.

    # A partial check doesn't count as a successful one, so it keeps the old time.
    checked = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    if not complete and is_valid_output(out):
        checked = json.loads(out.read_text(encoding="utf-8")).get("generated_at", checked)
    atomic_write_json(out, {
        "generated_at": checked,
        "sources": sources,
        "outages": result,
    })
    print(f"wrote {len(result)} outage(s) to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
