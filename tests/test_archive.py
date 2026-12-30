#!/usr/bin/env python3
"""Standard-library unit tests for the Haci Bayram-i Veli research archive."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import build_site_data  # noqa: E402
import validate_archive  # noqa: E402


class ArchiveIntegrityTests(unittest.TestCase):
    def test_turkish_github_slug(self) -> None:
        self.assertEqual(
            validate_archive.github_slug("1. Çalışma Kapsamı ve Araştırma Tezi"),
            "1-çalışma-kapsamı-ve-araştırma-tezi",
        )
        self.assertEqual(
            validate_archive.github_slug("İktisat, Ahî Ahlâkı ve Sof"),
            "iktisat-ahî-ahlâkı-ve-sof",
        )
        self.assertEqual(
            validate_archive.github_slug("10 — Kaynakça ve Literatür Haritası (15.–21. Yüzyıl)"),
            "10--kaynakça-ve-literatür-haritası-1521-yüzyıl",
        )

    def test_all_datasets_and_docs_present_in_bundle(self) -> None:
        content = build_site_data.build_bundle_content()
        self.assertTrue(content.startswith("// Auto-generated"))
        prefix = "window.HBV_ARCHIVE_DATA = "
        start = content.index(prefix) + len(prefix)
        payload = json.loads(content[start:].rstrip(";\n"))
        expected_keys = {
            "kronoloji",
            "dusunurler",
            "secere",
            "siirler",
            "kavramlar",
            "mekanlar",
            "kaynakca",
            "belgeler",
        }
        self.assertEqual(set(payload.keys()), expected_keys)
        self.assertGreaterEqual(len(payload["kronoloji"]["entries"]), 28)
        self.assertGreaterEqual(len(payload["dusunurler"]["entries"]), 22)
        self.assertGreaterEqual(len(payload["secere"]["nodes"]), 24)
        self.assertGreaterEqual(len(payload["kavramlar"]["entries"]), 22)
        self.assertGreaterEqual(len(payload["mekanlar"]["places"]), 16)
        self.assertGreaterEqual(len(payload["kaynakca"]["entries"]), 22)
        self.assertGreaterEqual(len(payload["belgeler"]), 18)

    def test_chronology_is_sorted_ascending(self) -> None:
        kron = json.loads((ROOT / "data" / "kronoloji.json").read_text(encoding="utf-8"))
        years = [entry["year_start"] for entry in kron["entries"]]
        self.assertEqual(years, sorted(years), "data/kronoloji.json kayıtları kronolojik sırada olmalı.")

    def test_dataset_id_ranges_are_unique(self) -> None:
        mapping = {
            "kronoloji.json": ("entries", 0, 99),
            "dusunurler-matrisi.json": ("entries", 100, 199),
            "secere-graf.json": ("nodes", 200, 299),
            "siirler.json": ("entries", 300, 399),
            "kavramlar-sozlugu.json": ("entries", 400, 499),
            "mekanlar-haritasi.json": ("places", 500, 599),
            "kaynakca.json": ("entries", 600, 699),
        }
        all_ids: set[str] = set()
        for filename, (key, lo, hi) in mapping.items():
            data = json.loads((ROOT / "data" / filename).read_text(encoding="utf-8"))
            for item in data[key]:
                eid = item["id"]
                self.assertNotIn(eid, all_ids, f"Yinelenen ID: {eid}")
                all_ids.add(eid)
                num = int(eid.split("-")[1])
                self.assertTrue(lo <= num <= hi, f"{filename} içindeki {eid} [{lo},{hi}] aralığı dışında.")

    def test_secere_is_dag_and_fully_reachable(self) -> None:
        sec = json.loads((ROOT / "data" / "secere-graf.json").read_text(encoding="utf-8"))
        node_ids = {n["id"] for n in sec["nodes"]}
        errors: list[str] = []
        validate_archive.check_secere_dag_and_reachability(node_ids, sec["edges"], errors)
        self.assertEqual(errors, [])

    def test_mekanlar_coordinates_and_routes(self) -> None:
        mek = json.loads((ROOT / "data" / "mekanlar-haritasi.json").read_text(encoding="utf-8"))
        place_ids = set()
        for p in mek["places"]:
            place_ids.add(p["id"])
            self.assertTrue(20 <= p["lat"] <= 50)
            self.assertTrue(15 <= p["lon"] <= 45)
        seen_routes = set()
        for rt in mek["routes"]:
            self.assertIn(rt["source"], place_ids)
            self.assertIn(rt["target"], place_ids)
            self.assertNotEqual(rt["source"], rt["target"])
            pair = (rt["source"], rt["target"])
            self.assertNotIn(pair, seen_routes)
            seen_routes.add(pair)

    def test_kaynakca_bibtex_keys_unique(self) -> None:
        kay = json.loads((ROOT / "data" / "kaynakca.json").read_text(encoding="utf-8"))
        keys = [e["bibtex_key"] for e in kay["entries"]]
        self.assertEqual(len(keys), len(set(keys)), "bibtex_key değerleri tekil olmalı.")

    def test_no_broken_parent_links_in_site_files(self) -> None:
        for rel in ("site/index.html", "site/app.js"):
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertNotIn('href="../', content, f"{rel} içinde ../ href bağlantısı olmamalı.")
            self.assertNotIn("`../${", content, f"{rel} içinde ../ şablon bağlantısı olmamalı.")

    def test_markdown_link_parser_skips_code_fences(self) -> None:
        sample = (
            "Normal [link](docs/a.md)\n"
            "```markdown\n"
            "[fake](nonexistent/file.md)\n"
            "```\n"
            "After [link2](docs/b.md)\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "sample.md"
            p.write_text(sample, encoding="utf-8")
            found = [target for _, target in validate_archive.iter_markdown_links(p)]
        self.assertEqual(found, ["docs/a.md", "docs/b.md"])

    def test_markdown_docs_have_headings_and_reading_time(self) -> None:
        docs = build_site_data.collect_markdown_docs()
        self.assertGreaterEqual(len(docs), 18)
        for doc in docs:
            self.assertTrue(doc["title"])
            self.assertTrue(doc["slug"])
            self.assertGreaterEqual(doc["reading_minutes"], 1)
            self.assertGreaterEqual(len(doc["headings"]), 1)

    def test_full_validation_passes(self) -> None:
        # Ensure fresh bundle is in sync before full validation
        out_path = ROOT / "site" / "data-bundle.js"
        out_path.write_text(build_site_data.build_bundle_content(), encoding="utf-8", newline="\n")
        self.assertEqual(validate_archive.main(), 0)


if __name__ == "__main__":
    unittest.main()
