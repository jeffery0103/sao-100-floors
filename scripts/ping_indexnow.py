#!/usr/bin/env python3
"""
Zero-dependency IndexNow notifier for SAO 100 Floors (GitHub Pages subpath).
Reads docs/sitemap.xml and submits core + recently modified URLs to
https://api.indexnow.org/indexnow (shared across Bing, Yandex, Naver, Seznam, Yep).

Usage:
  python scripts/ping_indexnow.py --dry-run
  python scripts/ping_indexnow.py --max-age-days 2
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
HOST = "waterdolphinkiller.github.io"
BASE_URL = f"https://{HOST}/sao-100-floors"
KEY = "a7c4e91f3b284d609e51c82a7f4b0d63"
KEY_LOCATION = f"{BASE_URL}/{KEY}.txt"
ENDPOINT = "https://api.indexnow.org/indexnow"
SM_NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}

CORE_URLS = [
    f"{BASE_URL}/",
    f"{BASE_URL}/en/",
    f"{BASE_URL}/ja/",
    f"{BASE_URL}/leaderboard/",
    f"{BASE_URL}/shared/models/",
    f"{BASE_URL}/creature-library/",
]


def collect_urls(max_age_days: int) -> list[str]:
    sitemap = DOCS / "sitemap.xml"
    if not sitemap.is_file():
        raise FileNotFoundError(f"Missing sitemap: {sitemap}")

    cutoff = (datetime.now(timezone.utc) - timedelta(days=max_age_days)).strftime("%Y-%m-%d")
    urls: list[str] = list(CORE_URLS)
    seen = set(urls)

    tree = ET.parse(sitemap)
    for url_el in tree.getroot().findall("sm:url", SM_NS):
        loc_el = url_el.find("sm:loc", SM_NS)
        lm_el = url_el.find("sm:lastmod", SM_NS)
        if loc_el is None or not loc_el.text:
            continue
        loc = loc_el.text.strip()
        lastmod = lm_el.text.strip() if lm_el is not None and lm_el.text else ""
        if lastmod >= cutoff and loc not in seen:
            seen.add(loc)
            urls.append(loc)

    return urls[:500]


def main() -> int:
    parser = argparse.ArgumentParser(description="Ping IndexNow for recently updated SAO 100 Floors URLs.")
    parser.add_argument("--dry-run", action="store_true", help="Print payload without sending HTTP POST.")
    parser.add_argument("--max-age-days", type=int, default=2, help="Include sitemap URLs modified within N days.")
    args = parser.parse_args()

    key_file = DOCS / f"{KEY}.txt"
    if not key_file.is_file() or key_file.read_text(encoding="utf-8").strip() != KEY:
        print(f"ERROR: IndexNow key file missing or mismatched at {key_file}", file=sys.stderr)
        return 1

    urls = collect_urls(max(0, args.max_age_days))
    payload = {
        "host": HOST,
        "key": KEY,
        "keyLocation": KEY_LOCATION,
        "urlList": urls,
    }

    if args.dry_run:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        ENDPOINT,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "sao-100-floors-ci/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            print(f"IndexNow accepted {len(urls)} URL(s): HTTP {resp.status}")
            return 0 if resp.status in (200, 202) else 1
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:300]
        print(f"IndexNow HTTP {exc.code}: {body}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"IndexNow error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
