#!/usr/bin/env python3
"""Validate repository structure, JSON schemas, DAG integrity, references, links, and bundle sync."""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from collections import Counter, deque
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
ID_PATTERN = re.compile(r"^hbv-[0-9]{4}$")
VALID_TIERS = {"T1-ARSIV", "T2-KRONIK", "T3-MENKIBE", "T4-ANALIZ"}
VALID_CATEGORIES = {
    "klasik-osmanli",
    "cumhuriyet-aydinlari",
    "akademik-tarih",
    "batili-literatur",
}
VALID_AUTH_STATUS = {"mutabakat", "guclu-kabul", "tartismali"}
VALID_KAVRAM_CATEGORIES = {
    "tasavvuf",
    "iktisat-emek",
    "siyaset-toplum",
    "edebiyat-semiyotik",
    "epistemoloji",
}
VALID_KAYNAKCA_CATEGORIES = {
    "birincil-kronik",
    "cumhuriyet-edebiyat",
    "akademik-monografi",
    "uluslararasi-ansiklopedi",
}
VALID_SOURCE_TYPES = {
    "kronik",
    "tabakat",
    "serh",
    "seyahatname",
    "monografi",
    "makale",
    "deneme",
    "ansiklopedi",
}

REQUIRED_FILES = [
    "README.md",
    "LICENSE",
    "CONTRIBUTING.md",
    ".gitignore",
    ".github/workflows/validate.yml",
    ".github/workflows/pages.yml",
    "docs/01-biyografi-ve-donem.md",
    "docs/02-1402-krizi-ve-bedreddin-mukayesesi.md",
    "docs/03-bayramiyye-seceresi-ve-kollari.md",
    "docs/04-iktisat-ahi-ahlaki-ve-sof.md",
    "docs/05-mekan-diyalektigi-augustus-camii.md",
    "docs/06-halifeler-ve-kultur-ekosistemi.md",
    "docs/07-epistemik-metodoloji.md",
    "docs/08-kavramlar-ve-istilahlar-sozlugu.md",
    "docs/09-cografi-ag-ve-mekan-haritasi.md",
    "docs/10-kaynakca-ve-literatur-haritasi.md",
    "aydinlar-ve-okumalar/01-klasik-osmanli-tanikliklari.md",
    "aydinlar-ve-okumalar/02-cumhuriyet-aydinlari.md",
    "aydinlar-ve-okumalar/03-akademik-tarih-ve-sosyoloji.md",
    "aydinlar-ve-okumalar/04-batili-literatur-ve-oryantalizm.md",
    "metinler-ve-serhler/01-calabim-bir-sar-yaratmis.md",
    "metinler-ve-serhler/02-noldu-bu-gonlum.md",
    "metinler-ve-serhler/03-bilmek-istersen-seni.md",
    "metinler-ve-serhler/04-tartismali-ve-atfedilen-siirler.md",
    "data/kronoloji.json",
    "data/dusunurler-matrisi.json",
    "data/secere-graf.json",
    "data/siirler.json",
    "data/kavramlar-sozlugu.json",
    "data/mekanlar-haritasi.json",
    "data/kaynakca.json",
    "schemas/entry-metadata.schema.json",
    "schemas/kronoloji.schema.json",
    "schemas/dusunurler-matrisi.schema.json",
    "schemas/secere-graf.schema.json",
    "schemas/siirler.schema.json",
    "schemas/kavramlar-sozlugu.schema.json",
    "schemas/mekanlar-haritasi.schema.json",
    "schemas/kaynakca.schema.json",
    "scripts/build_site_data.py",
    "scripts/validate_archive.py",
    "tests/test_archive.py",
    "site/index.html",
    "site/styles.css",
    "site/app.js",
    "site/data-bundle.js",
]

HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
LINK_RE = re.compile(r"(?<!!)\[([^\]]+)\]\(([^)]+)\)")
FENCE_RE = re.compile(r"^(`{3,}|~{3,})")


def github_slug(heading: str) -> str:
    """Approximate GitHub Markdown heading slugification with Turkish character handling."""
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


def extract_headings(md_path: Path) -> set[str]:
    slugs: set[str] = set()
    counts: Counter[str] = Counter()
    in_fence = False
    fence_char = ""
    fence_len = 0

    for line in md_path.read_text(encoding="utf-8").splitlines():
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
            base = github_slug(m.group(2))
            if not base:
                continue
            idx = counts[base]
            counts[base] += 1
            slug = base if idx == 0 else f"{base}-{idx}"
            slugs.add(slug)
    return slugs


def iter_markdown_links(md_path: Path) -> list[tuple[int, str]]:
    links: list[tuple[int, str]] = []
    in_fence = False
    fence_char = ""
    fence_len = 0

    for lineno, line in enumerate(md_path.read_text(encoding="utf-8").splitlines(), start=1):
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

        for match in LINK_RE.finditer(line):
            links.append((lineno, match.group(2).strip()))
    return links


def check_secere_dag_and_reachability(
    node_ids: set[str], edges: list[dict], errors: list[str]
) -> None:
    adj: dict[str, list[str]] = {nid: [] for nid in node_ids}
    indegree: dict[str, int] = {nid: 0 for nid in node_ids}
    for edge in edges:
        src = edge.get("source")
        tgt = edge.get("target")
        if src in node_ids and tgt in node_ids:
            adj[src].append(tgt)
            indegree[tgt] += 1

    # Topological sort (Kahn's algorithm) for DAG check
    q = deque([nid for nid, deg in indegree.items() if deg == 0])
    visited_order: list[str] = []
    while q:
        curr = q.popleft()
        visited_order.append(curr)
        for nxt in adj[curr]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                q.append(nxt)

    if len(visited_order) != len(node_ids):
        errors.append("data/secere-graf.json: şecere grafiğinde döngü (cycle) tespit edildi.")

    # Reachability from Somuncu Baba root (hbv-0201)
    root_id = "hbv-0201"
    if root_id in node_ids:
        seen: set[str] = {root_id}
        bfs = deque([root_id])
        while bfs:
            curr = bfs.popleft()
            for nxt in adj[curr]:
                if nxt not in seen:
                    seen.add(nxt)
                    bfs.append(nxt)
        unreachable = sorted(node_ids - seen)
        if unreachable:
            errors.append(
                f"data/secere-graf.json: kök düğümden ({root_id}) erişilemeyen düğümler: {unreachable}"
            )


def validate_entry_base(
    entry: dict,
    source_name: str,
    seen_ids: dict[str, str],
    tier_counts: Counter[str],
    pending_related_checks: list[tuple[str, str, list[str]]],
    errors: list[str],
) -> None:
    if not isinstance(entry, dict):
        errors.append(f"{source_name}: kayıt bir nesne değil.")
        return

    eid = entry.get("id")
    if not isinstance(eid, str) or not ID_PATTERN.match(eid):
        errors.append(f"{source_name}: geçersiz id biçimi: {eid!r}")
    elif eid in seen_ids:
        errors.append(f"{source_name}: yinelenen id {eid} (önceki: {seen_ids[eid]})")
    else:
        seen_ids[eid] = source_name

    for field in ("title", "period"):
        val = entry.get(field)
        if not isinstance(val, str) or not val.strip():
            errors.append(f"{source_name} [{eid}]: '{field}' boş veya eksik.")

    tier = entry.get("epistemic_tier")
    if tier not in VALID_TIERS:
        errors.append(f"{source_name} [{eid}]: geçersiz epistemic_tier: {tier!r}")
    else:
        tier_counts[tier] += 1

    if "themes" in entry:
        if not isinstance(entry["themes"], list) or not all(
            isinstance(t, str) and t.strip() for t in entry["themes"]
        ):
            errors.append(f"{source_name} [{eid}]: 'themes' geçerli string dizisi olmalı.")

    doc_path = entry.get("doc_path")
    if doc_path is not None:
        if not isinstance(doc_path, str) or not doc_path.strip() or not (ROOT / doc_path).exists():
            errors.append(f"{source_name} [{eid}]: doc_path bulunamadı: {doc_path!r}")

    rel_ids = entry.get("related_ids")
    if rel_ids is not None:
        if not isinstance(rel_ids, list) or not all(
            isinstance(r, str) and ID_PATTERN.match(r) for r in rel_ids
        ):
            errors.append(f"{source_name} [{eid}]: 'related_ids' geçerli hbv-XXXX dizisi olmalı.")
        else:
            pending_related_checks.append((source_name, str(eid), rel_ids))

    sources = entry.get("sources")
    if not isinstance(sources, list) or len(sources) < 1:
        errors.append(f"{source_name} [{eid}]: 'sources' en az 1 kaynak içermeli.")
    else:
        for i, src in enumerate(sources):
            if not isinstance(src, dict):
                errors.append(f"{source_name} [{eid}]: sources[{i}] nesne değil.")
                continue
            for req in ("author", "work"):
                val = src.get(req)
                if not isinstance(val, str) or not val.strip():
                    errors.append(f"{source_name} [{eid}]: sources[{i}].{req} boş veya eksik.")


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    errors: list[str] = []

    # 1. Required files
    for rel in REQUIRED_FILES:
        if not (ROOT / rel).exists():
            errors.append(f"Eksik zorunlu dosya: {rel}")

    # 2. Parse all schemas
    for schema_path in sorted((ROOT / "schemas").glob("*.json")):
        try:
            data = json.loads(schema_path.read_text(encoding="utf-8"))
            if not isinstance(data, dict) or "$schema" not in data:
                errors.append(f"{schema_path.relative_to(ROOT)}: '$schema' alanı eksik.")
        except json.JSONDecodeError as exc:
            errors.append(f"{schema_path.relative_to(ROOT)}: JSON sözdizimi hatası: {exc}")

    # 3. Validate datasets
    seen_ids: dict[str, str] = {}
    tier_counts: Counter[str] = Counter()
    dataset_counts: dict[str, int] = {}
    pending_related_checks: list[tuple[str, str, list[str]]] = []

    def load_json(rel: str) -> dict | None:
        path = ROOT / rel
        if not path.exists():
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{rel}: JSON sözdizimi hatası: {exc}")
            return None

    # Kronoloji
    kron = load_json("data/kronoloji.json")
    if isinstance(kron, dict):
        entries = kron.get("entries", [])
        dataset_counts["kronoloji"] = len(entries)
        for entry in entries:
            validate_entry_base(
                entry, "data/kronoloji.json", seen_ids, tier_counts, pending_related_checks, errors
            )
            if not isinstance(entry.get("year_start"), int):
                errors.append(f"data/kronoloji.json [{entry.get('id')}]: year_start tam sayı olmalı.")
            if not isinstance(entry.get("approximate"), bool):
                errors.append(f"data/kronoloji.json [{entry.get('id')}]: approximate bool olmalı.")
            for req in ("location", "summary"):
                if not isinstance(entry.get(req), str) or not entry[req].strip():
                    errors.append(f"data/kronoloji.json [{entry.get('id')}]: '{req}' boş veya eksik.")

    # Düşünürler Matrisi
    dus = load_json("data/dusunurler-matrisi.json")
    if isinstance(dus, dict):
        entries = dus.get("entries", [])
        dataset_counts["dusunurler"] = len(entries)
        cat_ids = {c.get("id") for c in dus.get("categories", []) if isinstance(c, dict)}
        for entry in entries:
            validate_entry_base(
                entry,
                "data/dusunurler-matrisi.json",
                seen_ids,
                tier_counts,
                pending_related_checks,
                errors,
            )
            cat = entry.get("category")
            if cat not in VALID_CATEGORIES or cat not in cat_ids:
                errors.append(f"data/dusunurler-matrisi.json [{entry.get('id')}]: geçersiz category: {cat!r}")
            for req in ("name", "discipline", "primary_work", "lens", "summary"):
                if not isinstance(entry.get(req), str) or not entry[req].strip():
                    errors.append(f"data/dusunurler-matrisi.json [{entry.get('id')}]: '{req}' boş veya eksik.")

    # Şecere Grafiği
    sec = load_json("data/secere-graf.json")
    if isinstance(sec, dict):
        branches = sec.get("branches", [])
        branch_ids = {b.get("id") for b in branches if isinstance(b, dict)}
        nodes = sec.get("nodes", [])
        edges = sec.get("edges", [])
        dataset_counts["secere_nodes"] = len(nodes)
        dataset_counts["secere_edges"] = len(edges)
        node_ids: set[str] = set()
        for node in nodes:
            validate_entry_base(
                node, "data/secere-graf.json", seen_ids, tier_counts, pending_related_checks, errors
            )
            nid = node.get("id")
            if isinstance(nid, str):
                node_ids.add(nid)
            if node.get("branch") not in branch_ids:
                errors.append(f"data/secere-graf.json [{nid}]: tanımsız branch: {node.get('branch')!r}")
            if not isinstance(node.get("generation"), int) or node["generation"] < 0:
                errors.append(f"data/secere-graf.json [{nid}]: geçersiz generation.")
            for req in ("name", "role", "center", "summary"):
                if not isinstance(node.get(req), str) or not node[req].strip():
                    errors.append(f"data/secere-graf.json [{nid}]: '{req}' boş veya eksik.")

        seen_edges: set[tuple[str, str]] = set()
        for idx, edge in enumerate(edges):
            src = edge.get("source")
            tgt = edge.get("target")
            if src not in node_ids:
                errors.append(f"data/secere-graf.json edge[{idx}]: tanımsız source: {src!r}")
            if tgt not in node_ids:
                errors.append(f"data/secere-graf.json edge[{idx}]: tanımsız target: {tgt!r}")
            if src == tgt:
                errors.append(f"data/secere-graf.json edge[{idx}]: self-loop tespit edildi ({src}).")
            pair = (src, tgt)
            if pair in seen_edges:
                errors.append(f"data/secere-graf.json edge[{idx}]: yinelenen kenar {pair}.")
            seen_edges.add(pair)
            if edge.get("epistemic_tier") not in VALID_TIERS:
                errors.append(f"data/secere-graf.json edge[{idx}]: geçersiz epistemic_tier.")
            if not isinstance(edge.get("relation"), str) or not edge["relation"].strip():
                errors.append(f"data/secere-graf.json edge[{idx}]: 'relation' boş.")

        check_secere_dag_and_reachability(node_ids, edges, errors)

    # Şiirler
    sii = load_json("data/siirler.json")
    if isinstance(sii, dict):
        entries = sii.get("entries", [])
        dataset_counts["siirler"] = len(entries)
        for entry in entries:
            validate_entry_base(
                entry, "data/siirler.json", seen_ids, tier_counts, pending_related_checks, errors
            )
            if entry.get("authenticity_status") not in VALID_AUTH_STATUS:
                errors.append(f"data/siirler.json [{entry.get('id')}]: geçersiz authenticity_status.")

    # Kavramlar Sözlüğü
    kav = load_json("data/kavramlar-sozlugu.json")
    if isinstance(kav, dict):
        entries = kav.get("entries", [])
        dataset_counts["kavramlar"] = len(entries)
        kav_cat_ids = {c.get("id") for c in kav.get("categories", []) if isinstance(c, dict)}
        for entry in entries:
            validate_entry_base(
                entry,
                "data/kavramlar-sozlugu.json",
                seen_ids,
                tier_counts,
                pending_related_checks,
                errors,
            )
            eid = entry.get("id")
            cat = entry.get("category")
            if cat not in VALID_KAVRAM_CATEGORIES or cat not in kav_cat_ids:
                errors.append(f"data/kavramlar-sozlugu.json [{eid}]: geçersiz category: {cat!r}")
            for req in ("term", "definition", "bayrami_context"):
                if not isinstance(entry.get(req), str) or not entry[req].strip():
                    errors.append(f"data/kavramlar-sozlugu.json [{eid}]: '{req}' boş veya eksik.")

    # Mekânlar Haritası
    mek = load_json("data/mekanlar-haritasi.json")
    if isinstance(mek, dict):
        regions = mek.get("regions", [])
        region_ids = {r.get("id") for r in regions if isinstance(r, dict)}
        places = mek.get("places", [])
        routes = mek.get("routes", [])
        dataset_counts["mekanlar"] = len(places)
        dataset_counts["guzergahlar"] = len(routes)
        place_ids: set[str] = set()
        for place in places:
            validate_entry_base(
                place,
                "data/mekanlar-haritasi.json",
                seen_ids,
                tier_counts,
                pending_related_checks,
                errors,
            )
            pid = place.get("id")
            if isinstance(pid, str):
                place_ids.add(pid)
            if place.get("region") not in region_ids:
                errors.append(f"data/mekanlar-haritasi.json [{pid}]: tanımsız region: {place.get('region')!r}")
            for req in ("name", "role", "summary"):
                if not isinstance(place.get(req), str) or not place[req].strip():
                    errors.append(f"data/mekanlar-haritasi.json [{pid}]: '{req}' boş veya eksik.")
            lat = place.get("lat")
            lon = place.get("lon")
            if not isinstance(lat, (int, float)) or not (20 <= lat <= 50):
                errors.append(f"data/mekanlar-haritasi.json [{pid}]: geçersiz lat: {lat!r}")
            if not isinstance(lon, (int, float)) or not (15 <= lon <= 45):
                errors.append(f"data/mekanlar-haritasi.json [{pid}]: geçersiz lon: {lon!r}")

        seen_routes: set[tuple[str, str]] = set()
        for idx, rt in enumerate(routes):
            src = rt.get("source")
            tgt = rt.get("target")
            if src not in place_ids:
                errors.append(f"data/mekanlar-haritasi.json route[{idx}]: tanımsız source: {src!r}")
            if tgt not in place_ids:
                errors.append(f"data/mekanlar-haritasi.json route[{idx}]: tanımsız target: {tgt!r}")
            if src == tgt:
                errors.append(f"data/mekanlar-haritasi.json route[{idx}]: self-loop tespit edildi ({src}).")
            pair = (src, tgt)
            if pair in seen_routes:
                errors.append(f"data/mekanlar-haritasi.json route[{idx}]: yinelenen güzergâh {pair}.")
            seen_routes.add(pair)
            if rt.get("epistemic_tier") not in VALID_TIERS:
                errors.append(f"data/mekanlar-haritasi.json route[{idx}]: geçersiz epistemic_tier.")
            if not isinstance(rt.get("label"), str) or not rt["label"].strip():
                errors.append(f"data/mekanlar-haritasi.json route[{idx}]: 'label' boş.")

    # Kaynakça
    kay = load_json("data/kaynakca.json")
    if isinstance(kay, dict):
        entries = kay.get("entries", [])
        dataset_counts["kaynakca"] = len(entries)
        kay_cat_ids = {c.get("id") for c in kay.get("categories", []) if isinstance(c, dict)}
        seen_bib_keys: set[str] = set()
        for entry in entries:
            validate_entry_base(
                entry, "data/kaynakca.json", seen_ids, tier_counts, pending_related_checks, errors
            )
            eid = entry.get("id")
            cat = entry.get("category")
            if cat not in VALID_KAYNAKCA_CATEGORIES or cat not in kay_cat_ids:
                errors.append(f"data/kaynakca.json [{eid}]: geçersiz category: {cat!r}")
            stype = entry.get("source_type")
            if stype not in VALID_SOURCE_TYPES:
                errors.append(f"data/kaynakca.json [{eid}]: geçersiz source_type: {stype!r}")
            for req in ("author", "work", "year", "language", "summary"):
                if not isinstance(entry.get(req), str) or not entry[req].strip():
                    errors.append(f"data/kaynakca.json [{eid}]: '{req}' boş veya eksik.")
            bkey = entry.get("bibtex_key")
            if bkey is not None:
                if not isinstance(bkey, str) or not bkey.strip():
                    errors.append(f"data/kaynakca.json [{eid}]: geçersiz bibtex_key.")
                elif bkey in seen_bib_keys:
                    errors.append(f"data/kaynakca.json [{eid}]: yinelenen bibtex_key: {bkey!r}")
                else:
                    seen_bib_keys.add(bkey)

    # Cross-reference check for all related_ids
    for src_file, owner_id, rel_ids in pending_related_checks:
        for rid in rel_ids:
            if rid not in seen_ids:
                errors.append(f"{src_file} [{owner_id}]: tanımsız related_id referansı: {rid!r}")

    # 4. Validate Markdown relative links and anchors
    md_files = [
        ROOT / "README.md",
        ROOT / "CONTRIBUTING.md",
        *sorted((ROOT / "docs").glob("*.md")),
        *sorted((ROOT / "aydinlar-ve-okumalar").glob("*.md")),
        *sorted((ROOT / "metinler-ve-serhler").glob("*.md")),
    ]
    md_files = [p for p in md_files if p.exists()]
    heading_cache: dict[Path, set[str]] = {p.resolve(): extract_headings(p) for p in md_files}

    checked_links = 0
    for md_path in md_files:
        for lineno, raw_target in iter_markdown_links(md_path):
            if raw_target.startswith(("http://", "https://", "mailto:", "tel:")):
                continue
            checked_links += 1
            if "#" in raw_target:
                file_part, anchor_part = raw_target.split("#", 1)
            else:
                file_part, anchor_part = raw_target, ""

            if file_part:
                target_path = (md_path.parent / unquote(file_part)).resolve()
            else:
                target_path = md_path.resolve()

            if not target_path.exists():
                errors.append(
                    f"{md_path.relative_to(ROOT)}:{lineno}: kırık dosya bağlantısı -> {raw_target}"
                )
                continue

            if anchor_part and target_path.suffix.lower() == ".md":
                decoded_anchor = unquote(anchor_part)
                norm_anchor = github_slug(decoded_anchor)
                anchors = heading_cache.get(target_path)
                if anchors is None:
                    anchors = extract_headings(target_path)
                    heading_cache[target_path] = anchors
                if decoded_anchor not in anchors and norm_anchor not in anchors:
                    errors.append(
                        f"{md_path.relative_to(ROOT)}:{lineno}: kırık başlık çapası -> {raw_target}"
                    )

    # 5. Ensure GitHub Pages-published site files contain no broken ../ links
    for site_rel in ("site/index.html", "site/app.js"):
        site_file = ROOT / site_rel
        if site_file.exists():
            content = site_file.read_text(encoding="utf-8")
            if 'href="../' in content or "`../${" in content or "'../" in content:
                errors.append(
                    f"{site_rel}: GitHub Pages'te 404 verecek göreli '../' bağlantısı tespit edildi."
                )

    # 6. Verify site/data-bundle.js sync
    belge_count = 0
    try:
        sys.path.insert(0, str(ROOT / "scripts"))
        import build_site_data  # type: ignore

        belge_count = len(build_site_data.collect_markdown_docs())
        bundle_path = ROOT / "site" / "data-bundle.js"
        if bundle_path.exists():
            expected = build_site_data.build_bundle_content()
            actual = bundle_path.read_text(encoding="utf-8")
            if actual != expected:
                errors.append("site/data-bundle.js data/*.json ve belgelerle güncel değil.")
    except Exception as exc:
        errors.append(f"site/data-bundle.js senkronizasyon kontrolü başarısız: {exc}")

    # Report
    print("=== Hacı Bayram-ı Veli Arşiv Doğrulama Raporu ===")
    print(f"Markdown dosyası: {len(md_files)} (paketlenmiş inceleme: {belge_count}) | Denetlenen yerel bağlantı/çapa: {checked_links}")
    print(
        "Veri kayıtları: "
        f"kronoloji={dataset_counts.get('kronoloji', 0)}, "
        f"düşünürler={dataset_counts.get('dusunurler', 0)}, "
        f"şecere_düğüm={dataset_counts.get('secere_nodes', 0)}, "
        f"şecere_kenar={dataset_counts.get('secere_edges', 0)}, "
        f"şiirler={dataset_counts.get('siirler', 0)}, "
        f"kavramlar={dataset_counts.get('kavramlar', 0)}, "
        f"mekânlar={dataset_counts.get('mekanlar', 0)}, "
        f"güzergâhlar={dataset_counts.get('guzergahlar', 0)}, "
        f"kaynakça={dataset_counts.get('kaynakca', 0)}"
    )
    print(
        "Epistemik dağılım: "
        + ", ".join(f"{t}={tier_counts.get(t, 0)}" for t in sorted(VALID_TIERS))
    )

    if errors:
        print(f"\n[BAŞARISIZ] {len(errors)} hata bulundu:")
        for err in errors:
            print(f"  - {err}")
        return 1

    print("\n[TAMAM] Tüm şema, DAG, bütünlük, bağlantı, çapa, Pages ve paket kontrolleri başarıyla geçti.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
