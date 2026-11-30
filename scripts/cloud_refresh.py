#!/usr/bin/env python3
"""
Generalized Cloud Refresh Harness (Mumbai `bom1` / GCP `asia-south1`).

Runs every fetcher registered in `FETCHERS` in parallel against seed files
downloaded from GitHub via the Contents API, preserving last-known-good data
on upstream failures and committing only changed `data/*.json` files.

Register city-specific fetchers in `FETCHERS` below.
"""

from __future__ import annotations

import base64
from concurrent.futures import Future, ThreadPoolExecutor, wait
import importlib
import json
import logging
import os
from pathlib import Path
import sys
import tempfile
import time
from typing import Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s [cloud_refresh]: %(message)s",
)
logger = logging.getLogger("cloud_refresh")

GITHUB_API_BASE = "https://api.github.com"
REQUEST_TIMEOUT = 15
FETCH_BUDGET_SECONDS = 40


def _run_module_cli(module_name: str, output_path: Path) -> None:
    mod = importlib.import_module(module_name)
    if mod.main(["--output", str(output_path), "--verbose"]):
        raise RuntimeError(f"{module_name} refused to save its data; see the logs")


# Registry of live data fetchers. Add or remove entries to match your city's enabledSections.
# Each entry maps: key -> { "repo_path", "commit_message", "runner": Callable[[Path], None] }
FETCHERS: dict[str, dict] = {
    "weather": {
        "repo_path": "data/weather.json",
        "commit_message": "chore(data): refresh weather & AQI",
        "runner": lambda out: _run_module_cli("fetch_weather", out),
    },
    "rates": {
        "repo_path": "data/rates.json",
        "commit_message": "chore(data): refresh fuel & gold rates",
        "runner": lambda out: _run_module_cli("fetch_rates", out),
    },
    "news": {
        "repo_path": "data/news.json",
        "commit_message": "chore(data): refresh local headlines",
        "runner": lambda out: _run_module_cli("fetch_news", out),
    },
    "mandi": {
        "repo_path": "data/mandi.json",
        "commit_message": "chore(data): refresh Sulya APMC prices",
        "runner": lambda out: _run_module_cli("fetch_mandi", out),
    },
    "events": {
        "repo_path": "data/events.json",
        "commit_message": "chore(data): refresh events",
        "runner": lambda out: _run_module_cli("fetch_events", out),
    },
    "power": {
        "repo_path": "data/powercuts.json",
        "commit_message": "chore(data): refresh MESCOM outages",
        "runner": lambda out: _run_module_cli("fetch_powercuts", out),
    },
}


FETCHERS["content"] = {
    "repo_path": "data/content_review.json",
    "commit_message": "chore(data): update the content review list",
    "runner": lambda out: _run_module_cli("check_content", out),
}


class WarningCollector(logging.Handler):
    """Fetchers keep their last good data when a source fails. This reports those warnings to the workflow."""

    def __init__(self) -> None:
        super().__init__(level=logging.WARNING)
        self.messages: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        if record.name != "cloud_refresh":
            self.messages.append(f"{record.name}: {record.getMessage()}"[:300])


def github_request(method: str, path: str, token: str, payload: dict | None = None) -> dict:
    url = f"{GITHUB_API_BASE}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {token}",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "CityPortalCloudRefresh/1.0",
    }
    if data is not None:
        headers["Content-Type"] = "application/json"

    req = Request(url, data=data, headers=headers, method=method)
    with urlopen(req, timeout=REQUEST_TIMEOUT) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_repo_file(repo: str, branch: str, repo_path: str, token: str) -> tuple[bytes | None, str | None]:
    try:
        res = github_request("GET", f"/repos/{repo}/contents/{repo_path}?ref={branch}", token)
    except HTTPError as exc:
        if exc.code == 404:
            return None, None
        raise
    return base64.b64decode(res.get("content", "")), res.get("sha")


def upload_repo_file(
    repo: str,
    branch: str,
    repo_path: str,
    token: str,
    new_bytes: bytes,
    sha: str | None,
    message: str,
) -> None:
    payload: dict = {
        "message": message,
        "content": base64.b64encode(new_bytes).decode("ascii"),
        "branch": branch,
    }
    if sha:
        payload["sha"] = sha
    github_request("PUT", f"/repos/{repo}/contents/{repo_path}", token, payload)


def sync_file(
    repo: str,
    branch: str,
    repo_path: str,
    local_path: Path,
    original_bytes: bytes | None,
    original_sha: str | None,
    token: str,
    commit_message: str,
) -> bool:
    if not local_path.exists():
        logger.warning("Local file %s does not exist; skipping upload.", local_path)
        return False
    new_bytes = local_path.read_bytes()
    if original_bytes is not None and new_bytes == original_bytes:
        logger.info("No changes in %s; skipping commit.", repo_path)
        return False
    upload_repo_file(repo, branch, repo_path, token, new_bytes, original_sha, commit_message)
    logger.info("Committed updated %s to %s@%s.", repo_path, repo, branch)
    return True


def run_refresh() -> dict:
    started_at = time.monotonic()
    collector = WarningCollector()
    logging.getLogger().addHandler(collector)
    try:
        return {**_refresh(started_at), "warnings": collector.messages}
    finally:
        logging.getLogger().removeHandler(collector)


def _refresh(started_at: float) -> dict:
    repo = os.environ.get("GITHUB_REPO", "").strip()
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    branch = os.environ.get("GITHUB_BRANCH", "main").strip() or "main"

    if not repo or not token:
        raise ValueError("GITHUB_REPO and GITHUB_TOKEN environment variables are required.")

    updated_files: list[str] = []
    skipped_files: list[str] = []
    timed_out_tasks: list[str] = []
    errors: dict[str, str] = {}
    completed_paths: set[str] = set()

    with tempfile.TemporaryDirectory(prefix="city_refresh_", ignore_cleanup_errors=True) as tmpdir:
        tmp_data = Path(tmpdir) / "data"
        tmp_data.mkdir(parents=True, exist_ok=True)

        local_paths = {
            spec["repo_path"]: tmp_data / Path(spec["repo_path"]).name
            for spec in FETCHERS.values()
        }

        originals: dict[str, tuple[bytes | None, str | None]] = {}
        with ThreadPoolExecutor(max_workers=max(1, len(FETCHERS))) as dl_pool:
            dl_futures = {
                dl_pool.submit(download_repo_file, repo, branch, spec["repo_path"], token): spec["repo_path"]
                for spec in FETCHERS.values()
            }
            for fut, repo_path in dl_futures.items():
                orig_bytes, orig_sha = fut.result()
                originals[repo_path] = (orig_bytes, orig_sha)
                if orig_bytes is not None:
                    local_paths[repo_path].write_bytes(orig_bytes)

        def make_task(name: str, spec: dict) -> Callable[[], None]:
            def _run() -> None:
                t0 = time.monotonic()
                logger.info("Running fetcher %s...", name)
                spec["runner"](local_paths[spec["repo_path"]])
                completed_paths.add(spec["repo_path"])
                logger.info("Fetcher %s finished in %.2fs.", name, time.monotonic() - t0)
            return _run

        fetch_pool = ThreadPoolExecutor(max_workers=max(1, len(FETCHERS)))
        try:
            future_to_name: dict[Future[None], str] = {
                fetch_pool.submit(make_task(name, spec)): name
                for name, spec in FETCHERS.items()
            }
            done, not_done = wait(future_to_name.keys(), timeout=FETCH_BUDGET_SECONDS)
            for fut in done:
                name = future_to_name[fut]
                exc = fut.exception()
                if exc is not None:
                    logger.error("Fetcher %s failed: %s", name, exc)
                    errors[name] = str(exc)
            for fut in not_done:
                name = future_to_name[fut]
                logger.warning("Fetcher %s exceeded %ds budget.", name, FETCH_BUDGET_SECONDS)
                timed_out_tasks.append(name)
        finally:
            fetch_pool.shutdown(wait=False, cancel_futures=True)

        for spec in FETCHERS.values():
            repo_path = spec["repo_path"]
            if repo_path not in completed_paths:
                skipped_files.append(repo_path)
                continue
            orig_bytes, orig_sha = originals[repo_path]
            try:
                if sync_file(
                    repo,
                    branch,
                    repo_path,
                    local_paths[repo_path],
                    orig_bytes,
                    orig_sha,
                    token,
                    spec["commit_message"],
                ):
                    updated_files.append(repo_path)
                else:
                    skipped_files.append(repo_path)
            except Exception as exc:  # noqa: BLE001
                logger.error("Failed to commit %s: %s", repo_path, exc)
                errors[repo_path] = str(exc)
                skipped_files.append(repo_path)

    elapsed = round(time.monotonic() - started_at, 2)
    return {
        "ok": not errors and not timed_out_tasks,
        "repo": repo,
        "branch": branch,
        "elapsed_seconds": elapsed,
        "updated": updated_files,
        "skipped": skipped_files,
        "timed_out": timed_out_tasks,
        "errors": errors,
    }


def main() -> int:
    try:
        result = run_refresh()
        for message in result["warnings"]:
            logger.warning(message)
        return 0 if result["ok"] else 1
    except (ValueError, HTTPError, URLError, OSError) as exc:
        logger.error("Cloud refresh failed: %s", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())
