#!/usr/bin/env python3
"""Generate site/data-bundle.js from data/*.json and Markdown research documents.

This keeps data/*.json and Markdown files as the single source of truth while
allowing site/index.html to run directly via file:// or GitHub Pages without
CORS errors or broken ../ relative links.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
OUT_FILE = ROOT / "site" / "data-bundle.js"

DATASET_FILES = {
    "kronoloji": "kronoloji.json",
    "dusunurler": "dusunurler-matrisi.json",
    "secere": "secere-graf.json",
    "siirler": "siirler.json",
    "kavramlar": "kavramlar-sozlugu.json",
    "mekanlar": "mekanlar-haritasi.json",
    "kaynakca": "kaynakca.json",
}

DOC_SECTIONS = [
    ("docs", "Araştırma Dosyaları"),
    ("aydinlar-ve-okumalar", "Aydınlar ve Okumalar"),
    ("metinler-ve-serhler", "Metinler ve Şerhler"),
]

HEADING_RE = re.compile(r"^(#{1,4})\s+(.+?)\s*$")
FENCE_RE = re.compile(r"^(`{3,}|~{3,})")


def make_heading_id(heading: str) -> str:
    text = heading.strip()
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = text.replace("*", "").replace("_", "")
    text = text.replace("İ", "i").lower()
    text = unicodedata.normalize("NFC", text)
    chars: list[str] = []
    for ch in text:
        cat = unicodedata.category(ch)
        if ch.isspace() or ch == "-":
            chars.append("-")
        elif cat.startswith(("L", "N")):
            chars.append(ch)
    return "".join(chars).strip("-")


def clean_markdown_snippet(line: str) -> str:
    text = re.sub(r"^>\s*", "", line.strip())
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = text.replace("**", "").replace("*", "").replace("`", "")
    return re.sub(r"\s+", " ", text).strip()


def extract_doc_metadata(text: str, fallback_title: str) -> dict[str, object]:
    lines = text.splitlines()
    title = fallback_title
    summary = ""
    headings: list[dict[str, object]] = []
    in_fence = False
    fence_char = ""
    fence_len = 0

    for line in lines:
        fence_match = FENCE_RE.match(line.lstrip())
        if fence_match:
            token = fence_match.group(1)
            if not in_fence:
                in_fence = True
                fence_char = token[0]
                fence_len = len(token)
            elif token[0] == fence_char and len(token) >= fence_len:
                in_fence = False
            continue
        if in_fence:
            continue

        m = HEADING_RE.match(line)
        if m:
            level = len(m.group(1))
            raw_heading = m.group(2).strip()
            if level == 1 and title == fallback_title:
                title = clean_markdown_snippet(raw_heading)
            headings.append(
                {
                    "level": level,
                    "text": clean_markdown_snippet(raw_heading),
                    "id": make_heading_id(raw_heading),
                }
            )
            continue

        if not summary:
            stripped = line.strip()
            if (
                stripped
                and not stripped.startswith(("---", "***", "|", "- ", "* ", "> **Epistemik", "> **Kapsam", "> **İlgili"))
                and not re.match(r"^\d+\.\s+", stripped)
            ):
                candidate = clean_markdown_snippet(stripped)
                if len(candidate) >= 35:
                    summary = candidate if len(candidate) <= 190 else candidate[:187].rstrip() + "…"

    words = len(re.findall(r"\S+", text))
    reading_minutes = max(1, round(words / 200))
    return {
        "title": title,
        "summary": summary or title,
        "word_count": words,
        "reading_minutes": reading_minutes,
        "headings": headings,
    }


def collect_markdown_docs() -> list[dict[str, object]]:
    docs: list[dict[str, object]] = []
    for section, section_label in DOC_SECTIONS:
        sec_dir = ROOT / section
        if not sec_dir.exists():
            continue
        for md_path in sorted(sec_dir.glob("*.md")):
            rel_posix = md_path.relative_to(ROOT).as_posix()
            slug = rel_posix.removesuffix(".md").replace("/", "-")
            text = md_path.read_text(encoding="utf-8")
            meta = extract_doc_metadata(text, md_path.stem)
            docs.append(
                {
                    "path": rel_posix,
                    "slug": slug,
                    "section": section,
                    "section_label": section_label,
                    **meta,
                    "markdown": text,
                }
            )
    return docs


def build_bundle_content() -> str:
    payload: dict[str, object] = {}
    for key, filename in DATASET_FILES.items():
        path = DATA_DIR / filename
        with path.open("r", encoding="utf-8") as fh:
            payload[key] = json.load(fh)
    payload["belgeler"] = collect_markdown_docs()

    serialized = json.dumps(payload, ensure_ascii=False, indent=2)
    return (
        "// Auto-generated by scripts/build_site_data.py — do not edit manually.\n"
        f"window.HBV_ARCHIVE_DATA = {serialized};\n"
    )


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(
        description="Build site/data-bundle.js from data/*.json and Markdown docs"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify site/data-bundle.js is up to date without modifying it.",
    )
    args = parser.parse_args()

    expected = build_bundle_content()

    if args.check:
        if not OUT_FILE.exists():
            print(f"[HATA] {OUT_FILE.relative_to(ROOT)} bulunamadı. scripts/build_site_data.py çalıştırın.")
            return 1
        actual = OUT_FILE.read_text(encoding="utf-8")
        if actual != expected:
            print(f"[HATA] {OUT_FILE.relative_to(ROOT)} güncel değil. scripts/build_site_data.py çalıştırın.")
            return 1
        print(f"[TAMAM] {OUT_FILE.relative_to(ROOT)} data/*.json ve belgelerle senkronize.")
        return 0

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(expected, encoding="utf-8", newline="\n")
    print(f"[TAMAM] Üretildi: {OUT_FILE.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
