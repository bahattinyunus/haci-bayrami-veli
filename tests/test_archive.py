#!/usr/bin/env python3
"""Standard-library unit tests for the Haci Bayram-i Veli research archive."""

from __future__ import annotations

import json
import sys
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

    def test_all_datasets_present_in_bundle(self) -> None:
        content = build_site_data.build_bundle_content()
        self.assertTrue(content.startswith("// Auto-generated"))
        prefix = "window.HBV_ARCHIVE_DATA = "
        start = content.index(prefix) + len(prefix)
        payload = json.loads(content[start:].rstrip(";\n"))
        expected_keys = {"kronoloji", "dusunurler", "secere", "siirler", "kavramlar", "mekanlar"}
        self.assertEqual(set(payload.keys()), expected_keys)
        self.assertGreaterEqual(len(payload["kronoloji"]["entries"]), 24)
        self.assertGreaterEqual(len(payload["kavramlar"]["entries"]), 18)
        self.assertGreaterEqual(len(payload["mekanlar"]["places"]), 12)

    def test_chronology_is_sorted_ascending(self) -> None:
        kron = json.loads((ROOT / "data" / "kronoloji.json").read_text(encoding="utf-8"))
        years = [entry["year_start"] for entry in kron["entries"]]
        self.assertEqual(years, sorted(years), "data/kronoloji.json kayıtları kronolojik sırada olmalı.")

    def test_full_validation_passes(self) -> None:
        self.assertEqual(validate_archive.main(), 0)


if __name__ == "__main__":
    unittest.main()
