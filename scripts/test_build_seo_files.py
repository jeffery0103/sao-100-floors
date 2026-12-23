#!/usr/bin/env python3
"""
Zero-dependency verification suite for SAO 100 Floors SEO/GEO/Syndication outputs.
Checks XML validity, JSON validity, JSON-LD integrity (no HTML entities, no dangling @id),
UTF-8 BOM absence, llms.txt v2.1 rules, robots.txt Content-Signal, IndexNow key match,
and cross-file metric consistency.
"""

from __future__ import annotations

import json
import re
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
INDEXNOW_KEY = "a7c4e91f3b284d609e51c82a7f4b0d63"


class SeoOutputsTest(unittest.TestCase):
    def test_no_utf8_bom_on_machine_files(self) -> None:
        for rel in ("llms.txt", "llms-full.txt", "robots.txt", "sitemap.xml", "feed.xml", "feed.json", "world-state.json", "index.md", "en/index.md", "ja/index.md", "tech-architecture.md"):
            raw = (DOCS / rel).read_bytes()
            self.assertFalse(raw.startswith(b"\xef\xbb\xbf"), f"Unexpected UTF-8 BOM in docs/{rel}")

    def test_sitemap_valid_and_covers_key_pages(self) -> None:
        sm_path = DOCS / "sitemap.xml"
        tree = ET.parse(sm_path)
        text = sm_path.read_text(encoding="utf-8")
        locs = [el.text for el in tree.getroot().iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
        self.assertGreaterEqual(len(locs), 50)
        for required in (
            "https://waterdolphinkiller.github.io/sao-100-floors/",
            "https://waterdolphinkiller.github.io/sao-100-floors/en/",
            "https://waterdolphinkiller.github.io/sao-100-floors/ja/",
            "https://waterdolphinkiller.github.io/sao-100-floors/shared/models/",
            "https://waterdolphinkiller.github.io/sao-100-floors/creature-library/",
            "https://waterdolphinkiller.github.io/sao-100-floors/shared/avatar/library.html",
            "https://waterdolphinkiller.github.io/sao-100-floors/shared/near-weather/",
        ):
            self.assertIn(required, locs)
        self.assertIn("<video:content_loc>https://waterdolphinkiller.github.io/sao-100-floors/media/sao-100-floors-trailer.mp4</video:content_loc>", text)

    def test_feeds_and_world_state_valid(self) -> None:
        atom_tree = ET.parse(DOCS / "feed.xml")
        entries = list(atom_tree.getroot().findall("{http://www.w3.org/2005/Atom}entry"))
        self.assertGreaterEqual(len(entries), 1)

        jfeed = json.loads((DOCS / "feed.json").read_text(encoding="utf-8"))
        self.assertEqual(jfeed["version"], "https://jsonfeed.org/version/1.1")
        self.assertGreaterEqual(len(jfeed["items"]), 1)

        state = json.loads((DOCS / "world-state.json").read_text(encoding="utf-8"))
        self.assertEqual(state["schema"], "sao-world-state-v1")
        self.assertEqual(state["stats"]["playable_total"], len(state["playable_worlds"]))

    def test_llms_txt_v21_compliance(self) -> None:
        txt = (DOCS / "llms.txt").read_text(encoding="utf-8")
        self.assertTrue(txt.startswith("# "))
        self.assertIn("\nBase URL: https://waterdolphinkiller.github.io/sao-100-floors/\n", txt)
        self.assertNotIn("## Optional", txt)
        self.assertLess(len(txt.encode("utf-8")), 50_000)
        self.assertIn("tech-architecture.md", txt)
        self.assertIn("creature-library/", txt)
        self.assertIn("world-state.json", txt)

    def test_robots_txt_and_indexnow_key(self) -> None:
        robots = (DOCS / "robots.txt").read_text(encoding="utf-8")
        for token in ("OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Googlebot", "Bingbot", "Content-Signal: ai-train=yes, search=yes, ai-input=yes", "Sitemap:"):
            self.assertIn(token, robots)
        key_file = DOCS / f"{INDEXNOW_KEY}.txt"
        self.assertTrue(key_file.is_file())
        self.assertEqual(key_file.read_text(encoding="utf-8").strip(), INDEXNOW_KEY)

    def test_homepage_jsonld_and_consistency(self) -> None:
        state = json.loads((DOCS / "world-state.json").read_text(encoding="utf-8"))
        d = state["stats"]["playable_total"]
        fd = state["stats"]["floor_dossiers"]
        for rel in ("index.html", "en/index.html", "ja/index.html"):
            html_txt = (DOCS / rel).read_text(encoding="utf-8")
            self.assertIn('rel="describedby"', html_txt)
            self.assertIn('application/atom+xml', html_txt)
            self.assertIn('cardinal-webmcp.js', html_txt)
            blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', html_txt, re.S)
            self.assertGreaterEqual(len(blocks), 1, rel)
            for block in blocks:
                self.assertNotIn("&amp;", block, f"HTML entity leaked in JSON-LD of {rel}")
                data = json.loads(block)
                nodes = data.get("@graph", [data])
                ids = {n["@id"] for n in nodes if isinstance(n, dict) and "@id" in n}
                refs = set(re.findall(r'"@id"\s*:\s*"([^"]+)"', block))
                self.assertEqual(refs - ids, set(), f"Dangling @id refs in {rel}: {refs - ids}")
                types = {n.get("@type") for n in nodes if isinstance(n, dict)}
                for expected_type in ("WebSite", "Organization", "WebPage", "SoftwareSourceCode", "Dataset", "DataCatalog", "VideoGame", "VideoObject", "ItemList", "FAQPage"):
                    self.assertIn(expected_type, types, f"Missing {expected_type} in {rel}")
                self.assertIn("media/sao-100-floors-trailer.mp4", block)
            self.assertIn(str(d), html_txt)
            self.assertIn(str(fd), html_txt)

    def test_generated_encyclopedia_and_weekly_if_present(self) -> None:
        floors_idx = DOCS / "floors" / "index.html"
        weekly_idx = DOCS / "weekly" / "index.html"
        if not floors_idx.is_file() and not weekly_idx.is_file():
            return
        if floors_idx.is_file():
            pages = sorted((DOCS / "floors").glob("floor-*/index.html"))
            self.assertGreaterEqual(len(pages), 30)
            for sample in (floors_idx, pages[0], pages[-1]):
                txt = sample.read_text(encoding="utf-8")
                self.assertIn('rel="canonical"', txt)
                self.assertIn('rel="alternate" type="text/markdown"', txt)
                blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', txt, re.S)
                self.assertGreaterEqual(len(blocks), 1, str(sample))
                json.loads(blocks[0])
            sm_text = (DOCS / "sitemap.xml").read_text(encoding="utf-8")
            self.assertIn("/floors/</loc>", sm_text)
        if weekly_idx.is_file():
            wpages = sorted((DOCS / "weekly").glob("*/index.html"))
            self.assertGreaterEqual(len(wpages), 1)
            for sample in (weekly_idx, wpages[0]):
                txt = sample.read_text(encoding="utf-8")
                blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', txt, re.S)
                self.assertGreaterEqual(len(blocks), 1, str(sample))
                json.loads(blocks[0])
            sm_text = (DOCS / "sitemap.xml").read_text(encoding="utf-8")
            self.assertIn("/weekly/</loc>", sm_text)


if __name__ == "__main__":
    unittest.main()
