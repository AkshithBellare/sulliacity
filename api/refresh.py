"""
Vercel Python Serverless Function pinned to Mumbai (bom1) via vercel.json.

Protected by CRON_SECRET (Authorization: Bearer <CRON_SECRET>).
Runs all fetchers registered in `scripts/cloud_refresh.py` and commits changed
`data/*.json` files back to GitHub.
"""

from __future__ import annotations

import hmac
from http.server import BaseHTTPRequestHandler
import json
import os
from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import cloud_refresh  # noqa: E402


def _is_authorized(auth_header: str) -> bool:
    secret = os.environ.get("CRON_SECRET", "").strip()
    if not secret:
        return False
    expected = f"Bearer {secret}"
    return hmac.compare_digest(auth_header.strip(), expected)


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, body: dict) -> None:
        raw = json.dumps(body, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _handle(self) -> None:
        auth = self.headers.get("Authorization", "")
        if not _is_authorized(auth):
            self._send_json(401, {"ok": False, "error": "Unauthorized"})
            return

        try:
            result = cloud_refresh.run_refresh()
            self._send_json(200, result)
        except Exception as exc:  # noqa: BLE001
            self._send_json(500, {"ok": False, "error": str(exc)})

    def do_GET(self) -> None:  # noqa: N802
        self._handle()

    def do_POST(self) -> None:  # noqa: N802
        self._handle()
