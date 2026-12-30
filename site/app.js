(function () {
  "use strict";

  const DATA = window.HBV_ARCHIVE_DATA;
  if (!DATA) {
    document.body.innerHTML =
      "<p style='padding:2rem;font-family:sans-serif'>Veri paketi yüklenemedi. Lütfen <code>python scripts/build_site_data.py</code> çalıştırın.</p>";
    return;
  }

  const GITHUB_BLOB_BASE = "https://github.com/bahattinyunus/haci-bayrami-veli/blob/main/";

  const TIER_LABELS = {
    ALL: "Tümü",
    "T1-ARSIV": "T1-ARŞİV",
    "T2-KRONIK": "T2-KRONİK",
    "T3-MENKIBE": "T3-MENKIBE",
    "T4-ANALIZ": "T4-ANALİZ",
  };

  const TIER_COLORS = {
    "T1-ARSIV": "var(--forest)",
    "T2-KRONIK": "var(--teal)",
    "T3-MENKIBE": "var(--ochre)",
    "T4-ANALIZ": "var(--plum)",
  };

  const AUTH_LABELS = {
    mutabakat: "Akademik Mutabakat",
    "guclu-kabul": "Güçlü Kabul",
    tartismali: "Metin Tenkidi / Tartışmalı",
  };

  const SOURCE_TYPE_LABELS = {
    kronik: "Kronik",
    tabakat: "Tabakat",
    serh: "Şerh",
    seyahatname: "Seyahatnâme",
    monografi: "Monografi",
    makale: "Makale",
    deneme: "Deneme",
    ansiklopedi: "Ansiklopedi",
  };

  const MODULE_LABELS = {
    kronoloji: "Kronoloji",
    dusunurler: "Düşünürler",
    secere: "Şecere",
    siirler: "Şiirler",
    kavramlar: "Kavramlar",
    mekanlar: "Mekânlar",
    kaynakca: "Kaynakça",
    kutuphane: "Kütüphane",
  };

  /* Turkish & circumflex normalization for flexible search/highlight */
  function normalizeTR(str) {
    return String(str || "")
      .replace(/İ/g, "i")
      .toLocaleLowerCase("tr")
      .replace(/[âàá]/g, "a")
      .replace(/[îìí]/g, "i")
      .replace(/[ûùú]/g, "u");
  }

  /* Build unified record & document lookup indices */
  const RECORD_INDEX = new Map();
  const DOC_BY_PATH = new Map();
  const DOC_BY_SLUG = new Map();

  for (const doc of DATA.belgeler || []) {
    DOC_BY_PATH.set(doc.path, doc);
    DOC_BY_SLUG.set(doc.slug, doc);
  }

  function indexRecords() {
    for (const e of DATA.kronoloji.entries) {
      RECORD_INDEX.set(e.id, {
        id: e.id,
        tab: "kronoloji",
        title: e.title,
        subtitle: `${e.year_start}${e.year_end ? "–" + e.year_end : ""} · ${e.location}`,
        snippet: e.summary,
        tier: e.epistemic_tier,
        haystack: [e.id, e.title, e.summary, e.location, e.period, ...(e.themes || [])].join(" "),
        raw: e,
      });
    }
    for (const e of DATA.dusunurler.entries) {
      RECORD_INDEX.set(e.id, {
        id: e.id,
        tab: "dusunurler",
        title: e.name,
        subtitle: `${e.primary_work} (${e.period})`,
        snippet: e.lens,
        tier: e.epistemic_tier,
        haystack: [e.id, e.name, e.title, e.primary_work, e.lens, e.summary, e.discipline, ...(e.themes || [])].join(" "),
        raw: e,
      });
    }
    for (const n of DATA.secere.nodes) {
      RECORD_INDEX.set(n.id, {
        id: n.id,
        tab: "secere",
        title: n.title,
        subtitle: `${n.role} · ${n.center}`,
        snippet: n.summary,
        tier: n.epistemic_tier,
        haystack: [n.id, n.name, n.title, n.role, n.center, n.summary, ...(n.works || []), ...(n.themes || [])].join(" "),
        raw: n,
      });
    }
    for (const p of DATA.siirler.entries) {
      RECORD_INDEX.set(p.id, {
        id: p.id,
        tab: "siirler",
        title: p.title,
        subtitle: `${p.meter} · ${p.central_metaphor}`,
        snippet: p.commentary_summary,
        tier: p.epistemic_tier,
        haystack: [
          p.id,
          p.title,
          p.central_metaphor,
          p.commentary_summary,
          ...(p.stanzas || []).flat(),
          ...(p.themes || []),
        ].join(" "),
        raw: p,
      });
    }
    for (const k of DATA.kavramlar?.entries || []) {
      RECORD_INDEX.set(k.id, {
        id: k.id,
        tab: "kavramlar",
        title: k.term,
        subtitle: k.etymology || k.title,
        snippet: k.definition,
        tier: k.epistemic_tier,
        haystack: [k.id, k.term, k.title, k.etymology || "", k.definition, k.bayrami_context, ...(k.themes || [])].join(" "),
        raw: k,
      });
    }
    for (const m of DATA.mekanlar?.places || []) {
      RECORD_INDEX.set(m.id, {
        id: m.id,
        tab: "mekanlar",
        title: m.title,
        subtitle: `${m.role} · ${m.period}`,
        snippet: m.summary,
        tier: m.epistemic_tier,
        haystack: [m.id, m.name, m.title, m.role, m.summary, ...(m.themes || [])].join(" "),
        raw: m,
      });
    }
    for (const b of DATA.kaynakca?.entries || []) {
      RECORD_INDEX.set(b.id, {
        id: b.id,
        tab: "kaynakca",
        title: `${b.author} — ${b.work}`,
        subtitle: `${b.year} · ${b.language} · ${SOURCE_TYPE_LABELS[b.source_type] || b.source_type}`,
        snippet: b.summary,
        tier: b.epistemic_tier,
        haystack: [
          b.id,
          b.author,
          b.work,
          b.title,
          b.year,
          b.language,
          b.summary,
          b.bibtex_key || "",
          ...(b.key_contributions || []),
          ...(b.themes || []),
        ].join(" "),
        raw: b,
      });
    }
    for (const doc of DATA.belgeler || []) {
      RECORD_INDEX.set(doc.slug, {
        id: doc.slug,
        tab: "kutuphane",
        title: doc.title,
        subtitle: `${doc.section_label} · ~${doc.reading_minutes} dk okuma`,
        snippet: doc.summary,
        tier: "T4-ANALIZ",
        haystack: [doc.slug, doc.path, doc.title, doc.summary, doc.section_label, doc.markdown].join(" "),
        raw: doc,
      });
    }
  }
  indexRecords();

  /* DOM helper */
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, val] of Object.entries(attrs)) {
        if (val == null) continue;
        if (key === "className") node.className = val;
        else if (key === "textContent") node.textContent = val;
        else if (key.startsWith("on") && typeof val === "function") {
          node.addEventListener(key.slice(2).toLowerCase(), val);
        } else {
          node.setAttribute(key, String(val));
        }
      }
    }
    if (children) {
      for (const child of Array.isArray(children) ? children : [children]) {
        if (child == null) continue;
        node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  /* Toast & clipboard */
  let toastTimer = null;
  const toastEl = document.getElementById("toast");
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(label || "Panoya kopyalandı."))
        .catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = el("textarea", { style: "position:fixed;left:-9999px" });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(label || "Panoya kopyalandı.");
    } catch {
      showToast("Kopyalama desteklenmedi.");
    }
    document.body.removeChild(ta);
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatCitation(entry) {
    const src = entry.sources && entry.sources[0];
    const srcText = src ? ` Kaynak: ${src.author}, ${src.work}${src.year ? " (" + src.year + ")" : ""}.` : "";
    return `Hacı Bayram-ı Veli Araştırma Arşivi [${entry.id}]. "${entry.title}" (${entry.epistemic_tier}).${srcText} https://github.com/bahattinyunus/haci-bayrami-veli`;
  }

  function formatAPA(b) {
    const pub = b.publisher_or_context ? ` ${b.publisher_or_context}.` : "";
    return `${b.author} (${b.year}). ${b.work}.${pub}`;
  }

  function formatChicago(b) {
    const pub = b.publisher_or_context ? ` (${b.publisher_or_context}).` : ".";
    return `${b.author}. ${b.work}. ${b.year}${pub}`;
  }

  function formatBibTeX(b) {
    const key = b.bibtex_key || b.id.replace("-", "_");
    const type = b.source_type === "makale" ? "article" : b.source_type === "ansiklopedi" ? "incollection" : "book";
    const lines = [
      `@${type}{${key},`,
      `  author = {${b.author}},`,
      `  title = {${b.work}},`,
      `  year = {${b.year}},`,
      `  language = {${b.language}},`,
      `  note = {${b.epistemic_tier}${b.publisher_or_context ? " - " + b.publisher_or_context : ""}}`,
      `}`,
    ];
    return lines.join("\n");
  }

  function formatTierBadge(tier) {
    return el("span", {
      className: `tier-badge tier-${tier}`,
      textContent: TIER_LABELS[tier] || tier,
    });
  }

  function buildSourcesBlock(sources) {
    const details = el("details", { className: "sources-details" });
    details.appendChild(el("summary", { textContent: `Kaynaklar (${sources.length})` }));
    const ul = el("ul");
    for (const src of sources) {
      const parts = [src.author, src.work];
      if (src.year) parts.push(`(${src.year})`);
      if (src.note) parts.push(`— ${src.note}`);
      ul.appendChild(el("li", { textContent: parts.join(" · ") }));
    }
    details.appendChild(ul);
    return details;
  }

  function buildRelatedPills(relatedIds) {
    if (!relatedIds || !relatedIds.length) return null;
    const pills = relatedIds
      .map((rid) => RECORD_INDEX.get(rid))
      .filter(Boolean)
      .map((rec) =>
        el("button", {
          type: "button",
          className: "related-pill",
          textContent: `↗ ${rec.title}`,
          title: `${MODULE_LABELS[rec.tab]} (${rec.id})`,
          onClick: () => navigateToRecord(rec.id),
        })
      );
    if (!pills.length) return null;
    return el("div", { className: "tag-row" }, pills);
  }

  function buildDocButton(docPath, label) {
    if (!docPath || !DOC_BY_PATH.has(docPath)) return null;
    return el("button", {
      type: "button",
      className: "btn-link btn-sm",
      textContent: label || "İnceleme Dosyasını Aç",
      onClick: () => openDocumentByPath(docPath),
    });
  }

  /* Theme toggle */
  const themeBtn = document.getElementById("theme-toggle");
  const savedTheme = localStorage.getItem("hbv-theme") || "light";
  if (savedTheme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    themeBtn.textContent = "Açık Tema";
  }
  themeBtn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      themeBtn.textContent = "Koyu Tema";
      localStorage.setItem("hbv-theme", "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      themeBtn.textContent = "Açık Tema";
      localStorage.setItem("hbv-theme", "dark");
    }
  });

  document.getElementById("open-library-btn").addEventListener("click", () => switchTab("kutuphane", true));

  document.getElementById("cite-archive-btn").addEventListener("click", () => {
    const bib =
      "Hacı Bayram-ı Veli Açık Kaynaklı Araştırma Arşivi (CC BY-SA 4.0). " +
      "https://github.com/bahattinyunus/haci-bayrami-veli";
    copyText(bib, "Arşiv atıf bilgisi panoya kopyalandı.");
  });

  /* Stats & interactive epistemic distribution bar */
  function renderStats() {
    const allEntries = [
      ...DATA.kronoloji.entries,
      ...DATA.dusunurler.entries,
      ...DATA.secere.nodes,
      ...DATA.siirler.entries,
      ...(DATA.kavramlar?.entries || []),
      ...(DATA.mekanlar?.places || []),
      ...(DATA.kaynakca?.entries || []),
    ];
    const tierCount = { "T1-ARSIV": 0, "T2-KRONIK": 0, "T3-MENKIBE": 0, "T4-ANALIZ": 0 };
    for (const item of allEntries) {
      if (tierCount[item.epistemic_tier] !== undefined) tierCount[item.epistemic_tier] += 1;
    }

    const cards = [
      { value: allEntries.length, label: "Toplam Kayıt" },
      { value: DATA.kronoloji.entries.length, label: "Kronoloji" },
      { value: DATA.dusunurler.entries.length, label: "Düşünür" },
      { value: DATA.secere.nodes.length, label: "Şecere Düğümü" },
      { value: DATA.kavramlar?.entries.length || 0, label: "Kavram" },
      { value: DATA.mekanlar?.places.length || 0, label: "Tarihsel Merkez" },
      { value: DATA.kaynakca?.entries.length || 0, label: "Kaynakça" },
      { value: DATA.belgeler?.length || 0, label: "İnceleme Dosyası" },
    ];
    document.getElementById("stats-bar").replaceChildren(
      ...cards.map((c) =>
        el("div", { className: "stat-card" }, [
          el("div", { className: "stat-value", textContent: String(c.value) }),
          el("div", { className: "stat-label", textContent: c.label }),
        ])
      )
    );

    const total = allEntries.length || 1;
    const tierOrder = ["T1-ARSIV", "T2-KRONIK", "T3-MENKIBE", "T4-ANALIZ"];
    const track = el(
      "div",
      { className: "tier-bar-track" },
      tierOrder.map((t) => {
        const pct = ((tierCount[t] / total) * 100).toFixed(1);
        return el("div", {
          className: "tier-bar-seg",
          style: `width:${pct}%;background:${TIER_COLORS[t]}`,
          title: `${TIER_LABELS[t]}: ${tierCount[t]} (%${pct})`,
        });
      })
    );
    const legend = el(
      "div",
      { className: "tier-bar-legend" },
      tierOrder.map((t) => {
        const pct = Math.round((tierCount[t] / total) * 100);
        return el(
          "button",
          {
            type: "button",
            className: "legend-filter-btn",
            title: `${TIER_LABELS[t]} katmanını arşivde ara`,
            onClick: () => openSearchModal({ tier: t }),
          },
          [
            el("span", { className: "legend-dot", style: `background:${TIER_COLORS[t]}` }),
            `${TIER_LABELS[t]}: ${tierCount[t]} (%${pct})`,
          ]
        );
      })
    );
    document.getElementById("tier-bar-wrap").replaceChildren(track, legend);
  }

  /* Tabs & Hash Routing */
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");

  function switchTab(target, updateHash = true) {
    const valid = Array.from(tabBtns).some((b) => b.dataset.tab === target);
    if (!valid) return;
    tabBtns.forEach((b) => {
      const active = b.dataset.tab === target;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    tabPanels.forEach((p) => {
      const show = p.id === `tab-${target}`;
      p.classList.toggle("active", show);
      p.hidden = !show;
    });
    if (updateHash) {
      history.replaceState(null, "", `#${target}`);
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab, true));
  });

  function openDocumentByPath(docPath, anchorId) {
    const doc = DOC_BY_PATH.get(docPath);
    if (!doc) return;
    activeDocSlug = doc.slug;
    switchTab("kutuphane", false);
    history.replaceState(null, "", `#kutuphane/${doc.slug}`);
    renderLibList();
    renderDocViewer(doc);
    if (anchorId) {
      requestAnimationFrame(() => {
        const target = document.getElementById(`md-h-${anchorId}`);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function navigateToRecord(id) {
    const rec = RECORD_INDEX.get(id);
    if (!rec) return;
    switchTab(rec.tab, false);
    history.replaceState(null, "", `#${rec.tab}/${rec.id}`);

    if (rec.tab === "secere") {
      selectedNodeId = rec.id;
      secBranch = "ALL";
      renderSecFilters();
      renderLineageSvg();
      renderNodeDrawer(rec.raw);
      return;
    }
    if (rec.tab === "siirler") {
      activePoemId = rec.id;
      activeGlossaryTerm = null;
      renderPoemSidebar();
      renderPoemViewer();
      return;
    }
    if (rec.tab === "mekanlar") {
      selectedPlaceId = rec.id;
      mekRegion = "ALL";
      renderMekFilters();
      renderGeoSvg();
      renderPlaceDrawer(rec.raw);
      renderPlaceStrip();
      return;
    }
    if (rec.tab === "kutuphane") {
      activeDocSlug = rec.raw.slug;
      libSearch.value = "";
      renderLibList();
      renderDocViewer(rec.raw);
      return;
    }

    if (rec.tab === "kronoloji") {
      kronTier = "ALL";
      kronEra = "ALL";
      kronSearch.value = "";
      renderKronFilters();
      renderKronEraFilters();
      renderKronList();
    } else if (rec.tab === "dusunurler") {
      dusCat = "ALL";
      dusTier = "ALL";
      dusSearch.value = "";
      renderDusFilters();
      renderDusTierFilters();
      renderDusGrid();
    } else if (rec.tab === "kavramlar") {
      kavCat = "ALL";
      kavTier = "ALL";
      kavSearch.value = "";
      renderKavFilters();
      renderKavTierFilters();
      renderKavGrid();
    } else if (rec.tab === "kaynakca") {
      kayCat = "ALL";
      kayTier = "ALL";
      kayLang = "ALL";
      kaySearch.value = "";
      renderKayFilters();
      renderKayGrid();
    }

    requestAnimationFrame(() => {
      const card = document.querySelector(`[data-record-id="${id}"]`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.remove("flash-highlight");
        void card.offsetWidth;
        card.classList.add("flash-highlight");
      }
    });
  }

  /* Tab 1: Kronoloji */
  let kronTier = "ALL";
  let kronEra = "ALL";
  let kronAsc = true;
  const KRON_ERAS = [
    { id: "ALL", label: "Tüm Dönemler", match: () => true },
    { id: "early", label: "1352–1412", match: (y) => y <= 1412 },
    { id: "ankara", label: "1412–1430", match: (y) => y >= 1412 && y <= 1430 },
    { id: "legacy", label: "1431–1725", match: (y) => y >= 1431 && y <= 1725 },
    { id: "modern", label: "Modern (1900+)", match: (y) => y >= 1900 },
  ];
  const kronSearch = document.getElementById("kron-search");
  const kronFilters = document.getElementById("kron-tier-filters");
  const kronEraFilters = document.getElementById("kron-era-filters");
  const kronSortBtn = document.getElementById("kron-sort-btn");
  const kronMeta = document.getElementById("kron-meta");
  const kronList = document.getElementById("kron-list");

  kronSortBtn.addEventListener("click", () => {
    kronAsc = !kronAsc;
    kronSortBtn.textContent = kronAsc ? "Eskiden Yeniye ↑" : "Yeniden Eskiye ↓";
    renderKronList();
  });

  function renderKronFilters() {
    const tiers = ["ALL", "T1-ARSIV", "T2-KRONIK", "T3-MENKIBE", "T4-ANALIZ"];
    kronFilters.replaceChildren(
      ...tiers.map((t) =>
        el("button", {
          type: "button",
          className: `chip ${kronTier === t ? "active" : ""}`,
          textContent: TIER_LABELS[t],
          onClick: () => {
            kronTier = t;
            renderKronFilters();
            renderKronList();
          },
        })
      )
    );
  }

  function renderKronEraFilters() {
    kronEraFilters.replaceChildren(
      ...KRON_ERAS.map((era) =>
        el("button", {
          type: "button",
          className: `chip ${kronEra === era.id ? "active" : ""}`,
          textContent: era.label,
          onClick: () => {
            kronEra = era.id;
            renderKronEraFilters();
            renderKronList();
          },
        })
      )
    );
  }

  function renderKronList() {
    const q = normalizeTR(kronSearch.value.trim().replace(/^#/, ""));
    const eraDef = KRON_ERAS.find((e) => e.id === kronEra) || KRON_ERAS[0];
    const items = DATA.kronoloji.entries
      .filter((entry) => {
        if (kronTier !== "ALL" && entry.epistemic_tier !== kronTier) return false;
        if (!eraDef.match(entry.year_start)) return false;
        if (!q) return true;
        const hay = normalizeTR(
          [
            entry.id,
            entry.title,
            entry.summary,
            entry.location,
            entry.period,
            ...(entry.themes || []),
            ...entry.sources.map((s) => `${s.author} ${s.work}`),
          ].join(" ")
        );
        return hay.includes(q);
      })
      .sort((a, b) => (kronAsc ? a.year_start - b.year_start : b.year_start - a.year_start));

    kronMeta.textContent = `${items.length} / ${DATA.kronoloji.entries.length} kronoloji kaydı gösteriliyor`;

    if (items.length === 0) {
      kronList.replaceChildren(
        el("div", { className: "empty-state", textContent: "Filtreyle eşleşen kronoloji kaydı bulunamadı." })
      );
      return;
    }

    kronList.replaceChildren(
      ...items.map((entry) => {
        const prefix = entry.approximate ? "~" : "";
        const yearStr = entry.year_end
          ? `${prefix}${entry.year_start}–${entry.year_end}`
          : `${prefix}${entry.year_start}`;
        const metaChildren = [
          el("span", { className: "year-pill", textContent: yearStr }),
          entry.hijri ? el("span", { textContent: `(${entry.hijri})` }) : null,
          el("span", { textContent: `📍 ${entry.location}` }),
          formatTierBadge(entry.epistemic_tier),
        ].filter(Boolean);

        return el("article", { className: "timeline-item", "data-record-id": entry.id }, [
          el("div", { className: "item-header-row" }, [
            el("div", { className: "item-meta" }, metaChildren),
            el("button", {
              type: "button",
              className: "cite-mini-btn",
              textContent: "Atıf",
              onClick: () => copyText(formatCitation(entry), `${entry.id} atıf bilgisi kopyalandı.`),
            }),
          ]),
          el("h3", { textContent: entry.title }),
          el("p", { textContent: entry.summary }),
          entry.themes && entry.themes.length
            ? el(
                "div",
                { className: "tag-row" },
                entry.themes.map((th) =>
                  el("button", {
                    type: "button",
                    className: "tag",
                    textContent: `#${th}`,
                    onClick: () => {
                      kronSearch.value = `#${th}`;
                      renderKronList();
                    },
                  })
                )
              )
            : null,
          buildRelatedPills(entry.related_ids),
          entry.doc_path ? el("div", { className: "card-actions" }, [buildDocButton(entry.doc_path, "İlgili İnceleme")]) : null,
          buildSourcesBlock(entry.sources),
        ]);
      })
    );
  }
  kronSearch.addEventListener("input", renderKronList);

  /* Tab 2: Düşünürler + Karşılaştırma Paneli */
  let dusCat = "ALL";
  let dusTier = "ALL";
  let compareIds = [];
  const dusSearch = document.getElementById("dus-search");
  const dusFilters = document.getElementById("dus-cat-filters");
  const dusTierFilters = document.getElementById("dus-tier-filters");
  const dusMeta = document.getElementById("dus-meta");
  const dusCompareTray = document.getElementById("dus-compare-tray");
  const dusGrid = document.getElementById("dus-grid");

  function renderDusFilters() {
    const cats = [{ id: "ALL", label: "Tümü" }, ...DATA.dusunurler.categories];
    dusFilters.replaceChildren(
      ...cats.map((c) =>
        el("button", {
          type: "button",
          className: `chip ${dusCat === c.id ? "active" : ""}`,
          textContent: c.label,
          onClick: () => {
            dusCat = c.id;
            renderDusFilters();
            renderDusGrid();
          },
        })
      )
    );
  }

  function renderDusTierFilters() {
    const tiers = ["ALL", "T1-ARSIV", "T2-KRONIK", "T3-MENKIBE", "T4-ANALIZ"];
    dusTierFilters.replaceChildren(
      ...tiers.map((t) =>
        el("button", {
          type: "button",
          className: `chip ${dusTier === t ? "active" : ""}`,
          textContent: TIER_LABELS[t],
          onClick: () => {
            dusTier = t;
            renderDusTierFilters();
            renderDusGrid();
          },
        })
      )
    );
  }

  function toggleCompare(id) {
    if (compareIds.includes(id)) {
      compareIds = compareIds.filter((x) => x !== id);
    } else {
      if (compareIds.length >= 3) {
        showToast("En fazla 3 düşünür yan yana karşılaştırılabilir.");
        return;
      }
      compareIds = [...compareIds, id];
    }
    renderCompareTray();
    renderDusGrid();
  }

  function renderCompareTray() {
    if (compareIds.length === 0) {
      dusCompareTray.hidden = true;
      dusCompareTray.replaceChildren();
      return;
    }
    dusCompareTray.hidden = false;
    const chosen = compareIds
      .map((id) => DATA.dusunurler.entries.find((e) => e.id === id))
      .filter(Boolean);

    dusCompareTray.replaceChildren(
      el("div", { className: "compare-tray-head" }, [
        el("strong", { textContent: `Karşılaştırma Paneli (${chosen.length}/3)` }),
        el("button", {
          type: "button",
          className: "btn-secondary btn-sm",
          textContent: "Seçimi Temizle",
          onClick: () => {
            compareIds = [];
            renderCompareTray();
            renderDusGrid();
          },
        }),
      ]),
      el(
        "div",
        { className: "compare-grid" },
        chosen.map((e) =>
          el("div", { className: "compare-col" }, [
            el("div", { className: "item-header-row" }, [
              formatTierBadge(e.epistemic_tier),
              el("button", {
                type: "button",
                className: "cite-mini-btn",
                textContent: "Çıkar",
                onClick: () => toggleCompare(e.id),
              }),
            ]),
            el("h4", { textContent: e.name }),
            el("dl", null, [
              el("dt", { textContent: "Dönem / Disiplin" }),
              el("dd", { textContent: `${e.period} · ${e.discipline}` }),
              el("dt", { textContent: "Temel Eser" }),
              el("dd", { textContent: e.primary_work }),
              el("dt", { textContent: "Okuma Merceği" }),
              el("dd", { textContent: e.lens }),
            ]),
          ])
        )
      )
    );
  }

  function renderDusGrid() {
    const q = normalizeTR(dusSearch.value.trim());
    const items = DATA.dusunurler.entries.filter((entry) => {
      if (dusCat !== "ALL" && entry.category !== dusCat) return false;
      if (dusTier !== "ALL" && entry.epistemic_tier !== dusTier) return false;
      if (!q) return true;
      const hay = normalizeTR(
        [entry.id, entry.name, entry.title, entry.discipline, entry.primary_work, entry.lens, entry.summary, ...(entry.themes || [])].join(" ")
      );
      return hay.includes(q);
    });

    dusMeta.textContent = `${items.length} / ${DATA.dusunurler.entries.length} düşünür / kaynak`;

    if (items.length === 0) {
      dusGrid.replaceChildren(
        el("div", { className: "empty-state", textContent: "Filtreyle eşleşen düşünür veya kaynak bulunamadı." })
      );
      return;
    }

    dusGrid.replaceChildren(
      ...items.map((entry) => {
        const isCompared = compareIds.includes(entry.id);
        return el("article", { className: "card", "data-record-id": entry.id }, [
          el("div", { className: "item-header-row" }, [
            el("div", { className: "item-meta" }, [
              el("span", { textContent: entry.period }),
              el("span", { textContent: "·" }),
              el("span", { textContent: entry.discipline }),
              formatTierBadge(entry.epistemic_tier),
            ]),
            el("div", { className: "control-right", style: "gap:0.25rem" }, [
              el("button", {
                type: "button",
                className: `cite-mini-btn compare-toggle-btn ${isCompared ? "active" : ""}`,
                textContent: isCompared ? "Seçili" : "Karşılaştır",
                onClick: () => toggleCompare(entry.id),
              }),
              el("button", {
                type: "button",
                className: "cite-mini-btn",
                textContent: "Atıf",
                onClick: () => copyText(formatCitation(entry), `${entry.name} atıfı kopyalandı.`),
              }),
            ]),
          ]),
          el("h3", { textContent: entry.name }),
          el("div", { className: "card-subtitle", textContent: entry.primary_work }),
          el("div", { className: "lens-box", textContent: entry.lens }),
          el("p", { textContent: entry.summary }),
          buildRelatedPills(entry.related_ids),
          entry.doc_path ? el("div", { className: "card-actions" }, [buildDocButton(entry.doc_path, "İnceleme Metni")]) : null,
          buildSourcesBlock(entry.sources),
        ]);
      })
    );
  }
  dusSearch.addEventListener("input", renderDusGrid);

  /* Tab 3: Bayramiyye Şeceresi (Bezier SVG DAG + Ancestor/Descendant Highlight) */
  let secBranch = "ALL";
  let selectedNodeId = "hbv-0202";
  let secZoom = 1;
  const secFilters = document.getElementById("sec-branch-filters");
  const svgEl = document.getElementById("lineage-svg");
  const drawerEl = document.getElementById("node-drawer");

  const SVG_POS = {
    "hbv-0201": [540, 42],
    "hbv-0202": [540, 120],
    "hbv-0203": [190, 212],
    "hbv-0221": [80, 306],
    "hbv-0222": [210, 306],
    "hbv-0209": [105, 404],
    "hbv-0210": [285, 404],
    "hbv-0211": [285, 482],
    "hbv-0212": [285, 558],
    "hbv-0213": [285, 632],
    "hbv-0204": [540, 212],
    "hbv-0214": [540, 306],
    "hbv-0215": [540, 384],
    "hbv-0216": [448, 466],
    "hbv-0217": [632, 466],
    "hbv-0218": [632, 540],
    "hbv-0219": [540, 616],
    "hbv-0223": [725, 616],
    "hbv-0220": [885, 616],
    "hbv-0224": [885, 540],
    "hbv-0205": [770, 212],
    "hbv-0206": [925, 212],
    "hbv-0207": [770, 306],
    "hbv-0208": [925, 306],
  };

  function getNodePos(node, idx) {
    if (SVG_POS[node.id]) return SVG_POS[node.id];
    const y = Math.min(640, 60 + node.generation * 76);
    const x = 100 + ((idx * 145) % 880);
    return [x, y];
  }

  function svgCreate(tag, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function applySecZoom() {
    svgEl.style.width = `${Math.round(secZoom * 100)}%`;
    document.getElementById("sec-zoom-reset").textContent = `${Math.round(secZoom * 100)}%`;
  }
  document.getElementById("sec-zoom-in").addEventListener("click", () => {
    secZoom = Math.min(1.6, +(secZoom + 0.15).toFixed(2));
    applySecZoom();
  });
  document.getElementById("sec-zoom-out").addEventListener("click", () => {
    secZoom = Math.max(0.8, +(secZoom - 0.15).toFixed(2));
    applySecZoom();
  });
  document.getElementById("sec-zoom-reset").addEventListener("click", () => {
    secZoom = 1;
    applySecZoom();
  });

  function collectLineageChain(startId) {
    const ancestors = new Set([startId]);
    const descendants = new Set([startId]);
    const qUp = [startId];
    while (qUp.length) {
      const curr = qUp.pop();
      for (const e of DATA.secere.edges) {
        if (e.target === curr && !ancestors.has(e.source)) {
          ancestors.add(e.source);
          qUp.push(e.source);
        }
      }
    }
    const qDown = [startId];
    while (qDown.length) {
      const curr = qDown.pop();
      for (const e of DATA.secere.edges) {
        if (e.source === curr && !descendants.has(e.target)) {
          descendants.add(e.target);
          qDown.push(e.target);
        }
      }
    }
    return new Set([...ancestors, ...descendants]);
  }

  function renderSecFilters() {
    const allBranches = [{ id: "ALL", label: "Tüm Kollar" }, ...DATA.secere.branches];
    secFilters.replaceChildren(
      ...allBranches.map((b) =>
        el("button", {
          type: "button",
          className: `chip ${secBranch === b.id ? "active" : ""}`,
          textContent: b.label,
          onClick: () => {
            secBranch = b.id;
            renderSecFilters();
            renderLineageSvg();
          },
        })
      )
    );
  }

  function renderLineageSvg() {
    const branchColors = Object.fromEntries(DATA.secere.branches.map((b) => [b.id, b.color]));
    const nodeMap = Object.fromEntries(DATA.secere.nodes.map((n) => [n.id, n]));
    const posMap = Object.fromEntries(DATA.secere.nodes.map((n, i) => [n.id, getNodePos(n, i)]));
    const chainIds = collectLineageChain(selectedNodeId);

    svgEl.replaceChildren();

    const defs = svgCreate("defs");
    const marker = svgCreate("marker", {
      id: "sec-arrow",
      viewBox: "0 0 10 10",
      refX: 8,
      refY: 5,
      markerWidth: 6,
      markerHeight: 6,
      orient: "auto-start-reverse",
    });
    marker.appendChild(svgCreate("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "var(--ink-muted)", opacity: 0.65 }));
    defs.appendChild(marker);
    svgEl.appendChild(defs);

    const boxW = 132;
    const boxH = 42;

    for (const edge of DATA.secere.edges) {
      const p1 = posMap[edge.source];
      const p2 = posMap[edge.target];
      if (!p1 || !p2) continue;
      const srcNode = nodeMap[edge.source];
      const tgtNode = nodeMap[edge.target];
      const visible =
        secBranch === "ALL" || srcNode.branch === secBranch || tgtNode.branch === secBranch;
      const inChain = chainIds.has(edge.source) && chainIds.has(edge.target);
      const isDirect = edge.source === selectedNodeId || edge.target === selectedNodeId;
      const midY = (p1[1] + p2[1]) / 2;

      const d =
        Math.abs(p1[1] - p2[1]) < 20
          ? `M ${p1[0]} ${p1[1]} Q ${(p1[0] + p2[0]) / 2} ${p1[1] - 32} ${p2[0]} ${p2[1]}`
          : `M ${p1[0]} ${p1[1] + boxH / 2} C ${p1[0]} ${midY}, ${p2[0]} ${midY}, ${p2[0]} ${p2[1] - boxH / 2}`;

      const path = svgCreate("path", {
        d,
        fill: "none",
        stroke: branchColors[tgtNode.branch] || "#999",
        "stroke-width": isDirect ? 3 : inChain ? 2.4 : 1.5,
        "stroke-opacity": isDirect ? 0.98 : inChain ? 0.85 : 0.35,
        "stroke-dasharray": edge.epistemic_tier === "T4-ANALIZ" ? "5 4" : "none",
        "marker-end": "url(#sec-arrow)",
        class: `graph-edge ${visible ? "" : "dimmed"}`,
      });
      svgEl.appendChild(path);
    }

    for (const node of DATA.secere.nodes) {
      const pos = posMap[node.id];
      if (!pos) continue;
      const color = branchColors[node.branch] || "#666";
      const visible = secBranch === "ALL" || node.branch === secBranch || node.id === "hbv-0202";
      const selected = node.id === selectedNodeId;
      const inChain = chainIds.has(node.id);

      const g = svgCreate("g", {
        class: `graph-node ${visible ? "" : "dimmed"} ${selected ? "selected" : ""}`,
        transform: `translate(${pos[0] - boxW / 2}, ${pos[1] - boxH / 2})`,
        role: "button",
        tabindex: "0",
        "aria-label": node.title,
      });

      g.appendChild(
        svgCreate("rect", {
          width: boxW,
          height: boxH,
          rx: 9,
          fill: selected ? color : "var(--surface)",
          stroke: color,
          "stroke-opacity": selected || inChain ? 1 : 0.5,
          "stroke-width": selected ? 3 : inChain ? 2.2 : 1.4,
        })
      );

      const label = svgCreate("text", {
        x: boxW / 2,
        y: 18,
        "text-anchor": "middle",
        fill: selected ? "#fff" : "var(--ink)",
        "font-size": 10.6,
        "font-weight": 700,
      });
      label.textContent = node.name.length > 19 ? `${node.name.slice(0, 17)}…` : node.name;
      g.appendChild(label);

      const sub = svgCreate("text", {
        x: boxW / 2,
        y: 33,
        "text-anchor": "middle",
        fill: selected ? "rgba(255,255,255,0.9)" : "var(--ink-muted)",
        "font-size": 8.9,
      });
      sub.textContent = node.period;
      g.appendChild(sub);

      const select = () => {
        selectedNodeId = node.id;
        renderLineageSvg();
        renderNodeDrawer(node);
        history.replaceState(null, "", `#secere/${node.id}`);
      };
      g.addEventListener("click", select);
      g.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          select();
        }
      });

      svgEl.appendChild(g);
    }
  }

  function renderNodeDrawer(node) {
    const nodeMap = Object.fromEntries(DATA.secere.nodes.map((n) => [n.id, n]));
    const incoming = DATA.secere.edges.filter((e) => e.target === node.id);
    const outgoing = DATA.secere.edges.filter((e) => e.source === node.id);

    const children = [
      el("div", { className: "item-header-row" }, [
        formatTierBadge(node.epistemic_tier),
        el("button", {
          type: "button",
          className: "cite-mini-btn",
          textContent: "Atıf",
          onClick: () => copyText(formatCitation(node), `${node.name} atıfı kopyalandı.`),
        }),
      ]),
      el("h3", { textContent: node.title }),
      el("div", {
        className: "detail-meta",
        textContent: `${node.role} · ${node.period} · ${node.center}`,
      }),
      el("p", { textContent: node.summary }),
    ];

    if (node.works && node.works.length) {
      children.push(el("div", { className: "drawer-section-title", textContent: "Eserler / Katkılar" }));
      children.push(
        el(
          "div",
          { className: "tag-row" },
          node.works.map((w) => el("span", { className: "tag", textContent: w }))
        )
      );
    }

    if (incoming.length) {
      children.push(el("div", { className: "drawer-section-title", textContent: "Önceki Halka" }));
      children.push(
        el(
          "ul",
          { className: "drawer-link-list" },
          incoming.map((e) =>
            el("li", null, [
              el("button", {
                type: "button",
                className: "drawer-nav-btn",
                textContent: `← ${nodeMap[e.source]?.name || e.source} (${e.relation})`,
                onClick: () => {
                  const targetNode = nodeMap[e.source];
                  if (targetNode) {
                    selectedNodeId = targetNode.id;
                    renderLineageSvg();
                    renderNodeDrawer(targetNode);
                  }
                },
              }),
            ])
          )
        )
      );
    }

    if (outgoing.length) {
      children.push(el("div", { className: "drawer-section-title", textContent: "Sonraki Halkalar" }));
      children.push(
        el(
          "ul",
          { className: "drawer-link-list" },
          outgoing.map((e) =>
            el("li", null, [
              el("button", {
                type: "button",
                className: "drawer-nav-btn",
                textContent: `→ ${nodeMap[e.target]?.name || e.target} (${e.relation})`,
                onClick: () => {
                  const targetNode = nodeMap[e.target];
                  if (targetNode) {
                    selectedNodeId = targetNode.id;
                    renderLineageSvg();
                    renderNodeDrawer(targetNode);
                  }
                },
              }),
            ])
          )
        )
      );
    }

    const relBlock = buildRelatedPills(node.related_ids);
    if (relBlock) {
      children.push(el("div", { className: "drawer-section-title", textContent: "İlişkili Arşiv Kayıtları" }));
      children.push(relBlock);
    }
    if (node.doc_path) {
      children.push(el("div", { className: "card-actions" }, [buildDocButton(node.doc_path, "İlgili İnceleme Dosyası")]));
    }

    children.push(buildSourcesBlock(node.sources));
    drawerEl.replaceChildren(...children);
  }

  /* Tab 4: Şiir & Şerh Okuyucu (Turkish & circumflex-insensitive highlighting) */
  let activePoemId = DATA.siirler.entries[0]?.id;
  let activeGlossaryTerm = null;
  let poemFontSize = 1.08;
  const poemListEl = document.getElementById("poem-list");
  const poemViewerEl = document.getElementById("poem-viewer");

  function renderPoemSidebar() {
    poemListEl.replaceChildren(
      ...DATA.siirler.entries.map((p) =>
        el(
          "button",
          {
            type: "button",
            className: `poem-item-btn ${p.id === activePoemId ? "active" : ""}`,
            onClick: () => {
              activePoemId = p.id;
              activeGlossaryTerm = null;
              renderPoemSidebar();
              renderPoemViewer();
              history.replaceState(null, "", `#siirler/${p.id}`);
            },
          },
          [
            el("strong", { textContent: p.title }),
            el("span", { textContent: AUTH_LABELS[p.authenticity_status] || p.authenticity_status }),
          ]
        )
      )
    );
  }

  function buildFlexibleTermRegex(term) {
    const firstWord = normalizeTR(term.split(/\s+/)[0]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!firstWord) return null;
    const expanded = firstWord
      .replace(/a/g, "[aâàáAÂÀÁ]")
      .replace(/i/g, "[iîìíİIıÎÌÍ]")
      .replace(/u/g, "[uûùúUÛÙÚ]");
    return new RegExp(`(${expanded})`, "gi");
  }

  function highlightLine(line, term) {
    if (!term) return [line];
    const re = buildFlexibleTermRegex(term);
    if (!re) return [line];
    const parts = line.split(re);
    return parts.map((part, idx) =>
      idx % 2 === 1 ? el("mark", { className: "poem-mark", textContent: part }) : part
    );
  }

  function renderPoemViewer() {
    const poem = DATA.siirler.entries.find((p) => p.id === activePoemId);
    if (!poem) return;

    const toolbar = el("div", { className: "poem-toolbar" }, [
      el("div", { className: "item-meta", style: "margin:0" }, [
        formatTierBadge(poem.epistemic_tier),
        el("span", {
          className: "auth-pill",
          textContent: AUTH_LABELS[poem.authenticity_status] || poem.authenticity_status,
        }),
        el("span", { textContent: poem.period }),
      ]),
      el("div", { className: "control-right" }, [
        el("button", {
          type: "button",
          className: "btn-secondary btn-sm",
          textContent: "A−",
          onClick: () => {
            poemFontSize = Math.max(0.9, +(poemFontSize - 0.08).toFixed(2));
            renderPoemViewer();
          },
        }),
        el("button", {
          type: "button",
          className: "btn-secondary btn-sm",
          textContent: "A+",
          onClick: () => {
            poemFontSize = Math.min(1.45, +(poemFontSize + 0.08).toFixed(2));
            renderPoemViewer();
          },
        }),
        el("button", {
          type: "button",
          className: "btn-secondary btn-sm",
          textContent: "Atıf",
          onClick: () => copyText(formatCitation(poem), `${poem.title} atıfı kopyalandı.`),
        }),
        poem.stanzas && poem.stanzas.length
          ? el("button", {
              type: "button",
              className: "btn-secondary btn-sm",
              textContent: "Şiiri Kopyala",
              onClick: () => {
                const text =
                  `${poem.title} — Hacı Bayram-ı Veli\n\n` +
                  poem.stanzas.map((st) => st.join("\n")).join("\n\n");
                copyText(text, "Şiir metni panoya kopyalandı.");
              },
            })
          : null,
      ]),
    ]);

    const nodes = [
      toolbar,
      el("h2", { textContent: poem.title }),
      el("div", { className: "card-subtitle", textContent: `${poem.meter} · ${poem.central_metaphor}` }),
    ];

    if (poem.stanzas && poem.stanzas.length) {
      nodes.push(
        el(
          "div",
          { className: "stanzas", style: `--poem-size:${poemFontSize}rem` },
          poem.stanzas.map((stanza) =>
            el(
              "div",
              { className: "stanza" },
              stanza.map((line) => el("div", null, highlightLine(line, activeGlossaryTerm)))
            )
          )
        )
      );
    }

    if (poem.variant_notes) {
      nodes.push(el("div", { className: "drawer-section-title", textContent: "Nüsha Notları" }));
      nodes.push(el("p", { style: "margin:0;font-size:0.9rem", textContent: poem.variant_notes }));
    }

    nodes.push(el("div", { className: "drawer-section-title", textContent: "Şerh ve Epistemolojik Özet" }));
    nodes.push(el("p", { style: "margin:0;font-size:0.94rem", textContent: poem.commentary_summary }));

    if (poem.glossary && poem.glossary.length) {
      nodes.push(
        el("div", {
          className: "drawer-section-title",
          textContent: "Sözlükçe (Şiirde vurgulamak için bir terime tıklayın)",
        })
      );
      nodes.push(
        el(
          "div",
          { className: "glossary-grid" },
          poem.glossary.map((g) =>
            el(
              "button",
              {
                type: "button",
                className: `glossary-card ${activeGlossaryTerm === g.term ? "active" : ""}`,
                onClick: () => {
                  activeGlossaryTerm = activeGlossaryTerm === g.term ? null : g.term;
                  renderPoemViewer();
                },
              },
              [el("strong", { textContent: g.term }), el("span", { textContent: g.meaning })]
            )
          )
        )
      );
    }

    const relBlock = buildRelatedPills(poem.related_ids);
    if (relBlock) {
      nodes.push(el("div", { className: "drawer-section-title", textContent: "İlişkili Arşiv Kayıtları" }));
      nodes.push(relBlock);
    }

    if (poem.doc_path) {
      nodes.push(
        el("div", { className: "card-actions", style: "margin-top:1rem" }, [
          buildDocButton(poem.doc_path, "Tam Metin Tenkidi ve Şerh Dosyasını Aç"),
        ])
      );
    }

    nodes.push(buildSourcesBlock(poem.sources));
    poemViewerEl.replaceChildren(...nodes);
  }

  /* Tab 5: Kavramlar Sözlüğü */
  let kavCat = "ALL";
  let kavTier = "ALL";
  let kavSortAlpha = false;
  const kavSearch = document.getElementById("kav-search");
  const kavFilters = document.getElementById("kav-cat-filters");
  const kavTierFilters = document.getElementById("kav-tier-filters");
  const kavSortBtn = document.getElementById("kav-sort-btn");
  const kavMeta = document.getElementById("kav-meta");
  const kavGrid = document.getElementById("kav-grid");

  kavSortBtn.addEventListener("click", () => {
    kavSortAlpha = !kavSortAlpha;
    kavSortBtn.textContent = kavSortAlpha ? "A–Z Sıralı" : "Varsayılan Sıra";
    renderKavGrid();
  });

  function renderKavFilters() {
    if (!DATA.kavramlar) return;
    const cats = [{ id: "ALL", label: "Tümü" }, ...DATA.kavramlar.categories];
    kavFilters.replaceChildren(
      ...cats.map((c) =>
        el("button", {
          type: "button",
          className: `chip ${kavCat === c.id ? "active" : ""}`,
          textContent: c.label,
          onClick: () => {
            kavCat = c.id;
            renderKavFilters();
            renderKavGrid();
          },
        })
      )
    );
  }

  function renderKavTierFilters() {
    const tiers = ["ALL", "T1-ARSIV", "T2-KRONIK", "T3-MENKIBE", "T4-ANALIZ"];
    kavTierFilters.replaceChildren(
      ...tiers.map((t) =>
        el("button", {
          type: "button",
          className: `chip ${kavTier === t ? "active" : ""}`,
          textContent: TIER_LABELS[t],
          onClick: () => {
            kavTier = t;
            renderKavTierFilters();
            renderKavGrid();
          },
        })
      )
    );
  }

  function renderKavGrid() {
    if (!DATA.kavramlar) return;
    const q = normalizeTR(kavSearch.value.trim());
    const items = DATA.kavramlar.entries
      .filter((entry) => {
        if (kavCat !== "ALL" && entry.category !== kavCat) return false;
        if (kavTier !== "ALL" && entry.epistemic_tier !== kavTier) return false;
        if (!q) return true;
        const hay = normalizeTR(
          [entry.id, entry.term, entry.title, entry.etymology || "", entry.definition, entry.bayrami_context, ...(entry.themes || [])].join(" ")
        );
        return hay.includes(q);
      })
      .sort((a, b) => (kavSortAlpha ? a.term.localeCompare(b.term, "tr") : 0));

    kavMeta.textContent = `${items.length} / ${DATA.kavramlar.entries.length} kavram gösteriliyor`;

    if (items.length === 0) {
      kavGrid.replaceChildren(
        el("div", { className: "empty-state", textContent: "Filtreyle eşleşen kavram bulunamadı." })
      );
      return;
    }

    kavGrid.replaceChildren(
      ...items.map((entry) =>
        el("article", { className: "card", "data-record-id": entry.id }, [
          el("div", { className: "item-header-row" }, [
            el("div", { className: "item-meta" }, [
              el("span", { textContent: entry.period }),
              formatTierBadge(entry.epistemic_tier),
            ]),
            el("button", {
              type: "button",
              className: "cite-mini-btn",
              textContent: "Atıf",
              onClick: () => copyText(formatCitation(entry), `${entry.term} atıfı kopyalandı.`),
            }),
          ]),
          el("h3", { textContent: entry.term }),
          entry.etymology ? el("div", { className: "card-subtitle", textContent: entry.etymology }) : null,
          el("p", { textContent: entry.definition }),
          el("div", { className: "lens-box", textContent: entry.bayrami_context }),
          buildRelatedPills(entry.related_ids),
          entry.doc_path ? el("div", { className: "card-actions" }, [buildDocButton(entry.doc_path, "İlgili İnceleme Dosyası")]) : null,
          buildSourcesBlock(entry.sources),
        ])
      )
    );
  }
  kavSearch.addEventListener("input", renderKavGrid);

  /* Tab 6: Coğrafi Ağ & Mekânlar */
  let mekRegion = "ALL";
  let mekZoom = 1;
  let selectedPlaceId = DATA.mekanlar?.places?.[1]?.id || DATA.mekanlar?.places?.[0]?.id;
  const mekFilters = document.getElementById("mek-region-filters");
  const geoSvgEl = document.getElementById("geo-svg");
  const placeDrawerEl = document.getElementById("place-drawer");
  const placeStripEl = document.getElementById("place-index-strip");

  function applyMekZoom() {
    geoSvgEl.style.width = `${Math.round(mekZoom * 100)}%`;
    document.getElementById("mek-zoom-reset").textContent = `${Math.round(mekZoom * 100)}%`;
  }
  document.getElementById("mek-zoom-in").addEventListener("click", () => {
    mekZoom = Math.min(1.6, +(mekZoom + 0.15).toFixed(2));
    applyMekZoom();
  });
  document.getElementById("mek-zoom-out").addEventListener("click", () => {
    mekZoom = Math.max(0.8, +(mekZoom - 0.15).toFixed(2));
    applyMekZoom();
  });
  document.getElementById("mek-zoom-reset").addEventListener("click", () => {
    mekZoom = 1;
    applyMekZoom();
  });

  function projectGeo(lat, lon) {
    const minLon = 16.8;
    const maxLon = 37.2;
    const minLat = 37.2;
    const maxLat = 45.2;
    const padX = 56;
    const padY = 48;
    const w = 980 - padX * 2;
    const h = 540 - padY * 2;
    return [
      Math.round(padX + ((lon - minLon) / (maxLon - minLon)) * w),
      Math.round(padY + ((maxLat - lat) / (maxLat - minLat)) * h),
    ];
  }

  function renderMekFilters() {
    if (!DATA.mekanlar) return;
    const regions = [{ id: "ALL", label: "Tüm Bölgeler" }, ...DATA.mekanlar.regions];
    mekFilters.replaceChildren(
      ...regions.map((r) =>
        el("button", {
          type: "button",
          className: `chip ${mekRegion === r.id ? "active" : ""}`,
          textContent: r.label,
          onClick: () => {
            mekRegion = r.id;
            renderMekFilters();
            renderGeoSvg();
            renderPlaceStrip();
          },
        })
      )
    );
  }

  function renderPlaceStrip() {
    if (!DATA.mekanlar) return;
    const places = DATA.mekanlar.places.filter(
      (p) => mekRegion === "ALL" || p.region === mekRegion
    );
    placeStripEl.replaceChildren(
      ...places.map((p) =>
        el("button", {
          type: "button",
          className: `chip ${p.id === selectedPlaceId ? "active" : ""}`,
          textContent: p.name,
          onClick: () => {
            selectedPlaceId = p.id;
            renderGeoSvg();
            renderPlaceDrawer(p);
            renderPlaceStrip();
            history.replaceState(null, "", `#mekanlar/${p.id}`);
          },
        })
      )
    );
  }

  function renderGeoSvg() {
    if (!DATA.mekanlar) return;
    const regionColors = Object.fromEntries(DATA.mekanlar.regions.map((r) => [r.id, r.color]));
    const placeMap = Object.fromEntries(DATA.mekanlar.places.map((p) => [p.id, p]));
    const coords = Object.fromEntries(
      DATA.mekanlar.places.map((p) => [p.id, projectGeo(p.lat, p.lon)])
    );

    // Visual spread for clustered Ankara & Marmara markers so labels never collide
    if (coords["hbv-0501"] && coords["hbv-0502"]) {
      coords["hbv-0501"] = [coords["hbv-0502"][0] + 22, coords["hbv-0502"][1] - 32];
    }
    if (coords["hbv-0514"] && coords["hbv-0502"]) {
      coords["hbv-0514"] = [coords["hbv-0502"][0] - 46, coords["hbv-0502"][1] - 18];
    }
    if (coords["hbv-0505"] && coords["hbv-0509"]) {
      coords["hbv-0509"] = [coords["hbv-0509"][0] + 14, coords["hbv-0509"][1] - 8];
    }

    const labelOffsets = {
      "hbv-0501": [0, -13],
      "hbv-0502": [0, 22],
      "hbv-0514": [-8, -13],
      "hbv-0505": [-14, 21],
      "hbv-0509": [16, -11],
      "hbv-0507": [18, -12],
      "hbv-0510": [0, -14],
      "hbv-0508": [-22, 18],
      "hbv-0511": [10, 20],
      "hbv-0506": [-10, -13],
      "hbv-0516": [0, -14],
      "hbv-0512": [0, -14],
      "hbv-0513": [-16, 20],
      "hbv-0515": [-6, 20],
    };

    geoSvgEl.replaceChildren();

    const defs = svgCreate("defs");
    const arrow = svgCreate("marker", {
      id: "geo-arrow",
      viewBox: "0 0 10 10",
      refX: 9,
      refY: 5,
      markerWidth: 5,
      markerHeight: 5,
      orient: "auto-start-reverse",
    });
    arrow.appendChild(svgCreate("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "var(--ink-muted)", opacity: 0.6 }));
    defs.appendChild(arrow);
    geoSvgEl.appendChild(defs);

    geoSvgEl.appendChild(
      svgCreate("rect", { x: 0, y: 0, width: 980, height: 540, rx: 10, fill: "var(--map-water)" })
    );

    // Refined Anatolia + Balkans stylized landmass
    geoSvgEl.appendChild(
      svgCreate("path", {
        d: "M 32 108 Q 130 68 250 112 L 420 158 L 495 206 L 520 220 Q 610 175 735 188 Q 845 196 948 228 L 948 486 L 760 472 Q 625 462 505 478 Q 415 442 365 348 L 315 302 L 220 268 Q 115 248 42 206 Z",
        fill: "var(--map-land)",
        stroke: "var(--border)",
        "stroke-width": 1.3,
      })
    );

    for (let gx = 120; gx < 980; gx += 140) {
      geoSvgEl.appendChild(
        svgCreate("line", { x1: gx, y1: 0, x2: gx, y2: 540, stroke: "var(--map-grid)", "stroke-dasharray": "3 5", "stroke-width": 1 })
      );
    }
    for (let gy = 100; gy < 540; gy += 110) {
      geoSvgEl.appendChild(
        svgCreate("line", { x1: 0, y1: gy, x2: 980, y2: gy, stroke: "var(--map-grid)", "stroke-dasharray": "3 5", "stroke-width": 1 })
      );
    }

    const seaLabels = [
      { x: 660, y: 122, text: "KARADENİZ" },
      { x: 325, y: 405, text: "EGE DENİZİ" },
      { x: 700, y: 512, text: "AKDENİZ" },
      { x: 105, y: 315, text: "ADRİYATİK" },
    ];
    for (const sl of seaLabels) {
      const t = svgCreate("text", {
        x: sl.x,
        y: sl.y,
        fill: "var(--ink-muted)",
        opacity: 0.42,
        "font-size": 10.5,
        "letter-spacing": 2.6,
        "font-weight": 700,
      });
      t.textContent = sl.text;
      geoSvgEl.appendChild(t);
    }

    for (const rt of DATA.mekanlar.routes) {
      const p1 = coords[rt.source];
      const p2 = coords[rt.target];
      if (!p1 || !p2) continue;
      const sPlace = placeMap[rt.source];
      const tPlace = placeMap[rt.target];
      const visible =
        mekRegion === "ALL" || sPlace.region === mekRegion || tPlace.region === mekRegion;
      const isDirect = rt.source === selectedPlaceId || rt.target === selectedPlaceId;
      const midX = (p1[0] + p2[0]) / 2;
      const midY = (p1[1] + p2[1]) / 2 - 18;
      geoSvgEl.appendChild(
        svgCreate("path", {
          d: `M ${p1[0]} ${p1[1]} Q ${midX} ${midY} ${p2[0]} ${p2[1]}`,
          fill: "none",
          stroke: regionColors[tPlace.region] || "#888",
          "stroke-width": isDirect ? 2.8 : 1.6,
          "stroke-dasharray": rt.epistemic_tier === "T4-ANALIZ" ? "6 4" : "none",
          "stroke-opacity": isDirect ? 0.96 : 0.48,
          "marker-end": isDirect ? "url(#geo-arrow)" : "none",
          class: `graph-edge ${visible ? "" : "dimmed"}`,
        })
      );
    }

    for (const place of DATA.mekanlar.places) {
      const pos = coords[place.id];
      if (!pos) continue;
      const color = regionColors[place.region] || "#666";
      const visible = mekRegion === "ALL" || place.region === mekRegion || place.id === "hbv-0502";
      const selected = place.id === selectedPlaceId;
      const [lx, ly] = labelOffsets[place.id] || [0, -13];

      const g = svgCreate("g", {
        class: `graph-node ${visible ? "" : "dimmed"} ${selected ? "selected" : ""}`,
        transform: `translate(${pos[0]}, ${pos[1]})`,
        role: "button",
        tabindex: "0",
        "aria-label": place.title,
      });

      if (selected) {
        g.appendChild(svgCreate("circle", { r: 16, fill: color, opacity: 0.22 }));
      }
      g.appendChild(
        svgCreate("circle", {
          r: selected ? 9 : 6.8,
          fill: selected ? color : "var(--surface)",
          stroke: color,
          "stroke-width": selected ? 3 : 2.3,
        })
      );

      const lbl = svgCreate("text", {
        x: lx,
        y: ly,
        "text-anchor": "middle",
        fill: "var(--ink)",
        "font-size": selected ? 11.2 : 10,
        "font-weight": selected ? 700 : 600,
      });
      lbl.textContent = place.name;
      g.appendChild(lbl);

      const select = () => {
        selectedPlaceId = place.id;
        renderGeoSvg();
        renderPlaceDrawer(place);
        renderPlaceStrip();
        history.replaceState(null, "", `#mekanlar/${place.id}`);
      };
      g.addEventListener("click", select);
      g.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          select();
        }
      });
      geoSvgEl.appendChild(g);
    }
  }

  function renderPlaceDrawer(place) {
    const placeMap = Object.fromEntries(DATA.mekanlar.places.map((p) => [p.id, p]));
    const relatedRoutes = DATA.mekanlar.routes.filter(
      (r) => r.source === place.id || r.target === place.id
    );

    const children = [
      el("div", { className: "item-header-row" }, [
        formatTierBadge(place.epistemic_tier),
        el("button", {
          type: "button",
          className: "cite-mini-btn",
          textContent: "Atıf",
          onClick: () => copyText(formatCitation(place), `${place.name} atıfı kopyalandı.`),
        }),
      ]),
      el("h3", { textContent: place.title }),
      el("div", {
        className: "detail-meta",
        textContent: `${place.role} · ${place.period} · (${place.lat.toFixed(2)}°N, ${place.lon.toFixed(2)}°E)`,
      }),
      el("p", { textContent: place.summary }),
    ];

    if (relatedRoutes.length) {
      children.push(el("div", { className: "drawer-section-title", textContent: "Tarihsel Güzergâh Bağlantıları" }));
      children.push(
        el(
          "ul",
          { className: "drawer-link-list" },
          relatedRoutes.map((rt) => {
            const other = placeMap[rt.source === place.id ? rt.target : rt.source];
            return el("li", null, [
              el("button", {
                type: "button",
                className: "drawer-nav-btn",
                textContent: rt.label,
                onClick: () => {
                  if (other) {
                    selectedPlaceId = other.id;
                    renderGeoSvg();
                    renderPlaceDrawer(other);
                    renderPlaceStrip();
                  }
                },
              }),
            ]);
          })
        )
      );
    }

    const relBlock = buildRelatedPills(place.related_ids);
    if (relBlock) {
      children.push(el("div", { className: "drawer-section-title", textContent: "İlişkili Arşiv Kayıtları" }));
      children.push(relBlock);
    }
    if (place.doc_path) {
      children.push(el("div", { className: "card-actions" }, [buildDocButton(place.doc_path, "İlgili İnceleme Dosyası")]));
    }
    children.push(buildSourcesBlock(place.sources));
    placeDrawerEl.replaceChildren(...children);
  }

  /* Tab 7: Kaynakça (APA / Chicago / BibTeX + Download + Dynamic Usage Count) */
  let kayCat = "ALL";
  let kayTier = "ALL";
  let kayLang = "ALL";
  const kaySearch = document.getElementById("kay-search");
  const kayCatFilters = document.getElementById("kay-cat-filters");
  const kayTierFilters = document.getElementById("kay-tier-filters");
  const kayLangFilters = document.getElementById("kay-lang-filters");
  const kayMeta = document.getElementById("kay-meta");
  const kayGrid = document.getElementById("kay-grid");

  function computeCitationCount(bibEntry) {
    const workKey = normalizeTR(bibEntry.work.split("(")[0].trim());
    const authKey = normalizeTR(bibEntry.author.split("&")[0].trim());
    let count = 0;
    const collections = [
      DATA.kronoloji.entries,
      DATA.dusunurler.entries,
      DATA.secere.nodes,
      DATA.siirler.entries,
      DATA.kavramlar?.entries || [],
      DATA.mekanlar?.places || [],
    ];
    for (const list of collections) {
      for (const item of list) {
        const hit = (item.sources || []).some((s) => {
          const sa = normalizeTR(s.author);
          const sw = normalizeTR(s.work);
          return (authKey && sa.includes(authKey)) || (workKey.length > 6 && sw.includes(workKey));
        });
        if (hit) count += 1;
      }
    }
    return count;
  }

  function getFilteredKayEntries() {
    const q = normalizeTR(kaySearch.value.trim());
    return (DATA.kaynakca?.entries || []).filter((b) => {
      if (kayCat !== "ALL" && b.category !== kayCat) return false;
      if (kayTier !== "ALL" && b.epistemic_tier !== kayTier) return false;
      if (kayLang !== "ALL" && b.language !== kayLang) return false;
      if (!q) return true;
      const hay = normalizeTR(
        [b.id, b.author, b.work, b.title, b.year, b.language, b.summary, b.bibtex_key || "", ...(b.key_contributions || []), ...(b.themes || [])].join(" ")
      );
      return hay.includes(q);
    });
  }

  function renderKayFilters() {
    if (!DATA.kaynakca) return;
    const cats = [{ id: "ALL", label: "Tümü" }, ...DATA.kaynakca.categories];
    kayCatFilters.replaceChildren(
      ...cats.map((c) =>
        el("button", {
          type: "button",
          className: `chip ${kayCat === c.id ? "active" : ""}`,
          textContent: c.label,
          onClick: () => {
            kayCat = c.id;
            renderKayFilters();
            renderKayGrid();
          },
        })
      )
    );
    const tiers = ["ALL", "T1-ARSIV", "T2-KRONIK", "T3-MENKIBE", "T4-ANALIZ"];
    kayTierFilters.replaceChildren(
      ...tiers.map((t) =>
        el("button", {
          type: "button",
          className: `chip ${kayTier === t ? "active" : ""}`,
          textContent: TIER_LABELS[t],
          onClick: () => {
            kayTier = t;
            renderKayFilters();
            renderKayGrid();
          },
        })
      )
    );
    const langs = ["ALL", ...new Set(DATA.kaynakca.entries.map((e) => e.language))];
    kayLangFilters.replaceChildren(
      ...langs.map((l) =>
        el("button", {
          type: "button",
          className: `chip ${kayLang === l ? "active" : ""}`,
          textContent: l === "ALL" ? "Tüm Diller" : l,
          onClick: () => {
            kayLang = l;
            renderKayFilters();
            renderKayGrid();
          },
        })
      )
    );
  }

  function renderKayGrid() {
    if (!DATA.kaynakca) return;
    const items = getFilteredKayEntries();
    kayMeta.textContent = `${items.length} / ${DATA.kaynakca.entries.length} kaynak gösteriliyor`;

    if (items.length === 0) {
      kayGrid.replaceChildren(
        el("div", { className: "empty-state", textContent: "Filtreyle eşleşen kaynak bulunamadı." })
      );
      return;
    }

    kayGrid.replaceChildren(
      ...items.map((b) => {
        const citeCount = computeCitationCount(b);
        return el("article", { className: "card", "data-record-id": b.id }, [
          el("div", { className: "item-header-row" }, [
            el("div", { className: "item-meta" }, [
              el("span", { textContent: SOURCE_TYPE_LABELS[b.source_type] || b.source_type }),
              el("span", { textContent: "·" }),
              el("span", { textContent: b.language }),
              formatTierBadge(b.epistemic_tier),
            ]),
            citeCount > 0 ? el("span", { className: "cite-count-pill", textContent: `Arşivde ${citeCount} atıf` }) : null,
          ]),
          el("h3", { textContent: b.work }),
          el("div", { className: "card-subtitle", textContent: `${b.author} (${b.year})` }),
          el("p", { textContent: b.summary }),
          b.key_contributions && b.key_contributions.length
            ? el(
                "ul",
                { className: "bib-contrib-list" },
                b.key_contributions.map((k) => el("li", { textContent: k }))
              )
            : null,
          el("div", { className: "bib-actions" }, [
            el("button", {
              type: "button",
              className: "cite-mini-btn",
              textContent: "APA",
              onClick: () => copyText(formatAPA(b), "APA atıfı kopyalandı."),
            }),
            el("button", {
              type: "button",
              className: "cite-mini-btn",
              textContent: "Chicago",
              onClick: () => copyText(formatChicago(b), "Chicago atıfı kopyalandı."),
            }),
            el("button", {
              type: "button",
              className: "cite-mini-btn",
              textContent: "BibTeX",
              onClick: () => copyText(formatBibTeX(b), "BibTeX kaydı kopyalandı."),
            }),
            buildDocButton(b.doc_path, "İlgili İnceleme"),
          ]),
          buildRelatedPills(b.related_ids),
        ]);
      })
    );
  }
  kaySearch.addEventListener("input", renderKayGrid);
  document.getElementById("kay-export-bib").addEventListener("click", () => {
    const items = getFilteredKayEntries();
    downloadFile("haci-bayrami-veli-kaynakca.bib", items.map(formatBibTeX).join("\n\n") + "\n", "application/x-bibtex;charset=utf-8");
    showToast(`${items.length} kayıt BibTeX olarak indirildi.`);
  });
  document.getElementById("kay-export-json").addEventListener("click", () => {
    const items = getFilteredKayEntries();
    downloadFile("haci-bayrami-veli-kaynakca.json", JSON.stringify(items, null, 2), "application/json;charset=utf-8");
    showToast(`${items.length} kayıt JSON olarak indirildi.`);
  });

  /* Tab 8: İnceleme Kütüphanesi (Safe DOM-based Markdown Renderer) */
  let activeDocSlug = DATA.belgeler?.[0]?.slug || "";
  const libSearch = document.getElementById("lib-search");
  const libList = document.getElementById("lib-list");
  const libViewer = document.getElementById("lib-viewer");

  function resolveRelativeMdPath(currentPath, targetRaw) {
    const [filePart, anchorPart] = targetRaw.split("#");
    if (!filePart) return { path: currentPath, anchor: anchorPart || "" };
    const baseParts = currentPath.split("/").slice(0, -1);
    for (const seg of filePart.split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") baseParts.pop();
      else baseParts.push(seg);
    }
    return { path: baseParts.join("/"), anchor: anchorPart || "" };
  }

  function makeSimpleHeadingId(text) {
    return String(text || "")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_]/g, "")
      .replace(/İ/g, "i")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function appendInlineMarkdown(parent, text, currentDocPath) {
    const tokenRe = /(\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*|\[(T[1-4]-[A-ZÇĞİÖŞÜ]+)\])/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      if (match[2] && match[3]) {
        const label = match[2];
        const href = match[3].trim();
        if (/^https?:\/\//i.test(href)) {
          parent.appendChild(el("a", { href, target: "_blank", rel: "noopener noreferrer", textContent: label }));
        } else if (href.endsWith(".md") || href.includes(".md#") || href.startsWith("#")) {
          const resolved = resolveRelativeMdPath(currentDocPath, href);
          if (DOC_BY_PATH.has(resolved.path)) {
            parent.appendChild(
              el("a", {
                href: `#kutuphane/${DOC_BY_PATH.get(resolved.path).slug}`,
                textContent: label,
                onClick: (ev) => {
                  ev.preventDefault();
                  openDocumentByPath(resolved.path, resolved.anchor);
                },
              })
            );
          } else {
            parent.appendChild(
              el("a", {
                href: `${GITHUB_BLOB_BASE}${resolved.path}`,
                target: "_blank",
                rel: "noopener noreferrer",
                textContent: label,
              })
            );
          }
        } else {
          const resolved = resolveRelativeMdPath(currentDocPath, href);
          parent.appendChild(
            el("a", {
              href: `${GITHUB_BLOB_BASE}${resolved.path}`,
              target: "_blank",
              rel: "noopener noreferrer",
              textContent: label,
            })
          );
        }
      } else if (match[4]) {
        parent.appendChild(el("strong", { textContent: match[4] }));
      } else if (match[5]) {
        const codeVal = match[5];
        if (/^T[1-4]-[A-ZÇĞİÖŞÜ]+$/.test(codeVal)) {
          const norm = codeVal.replace("Ş", "S").replace("İ", "I").replace("İ", "I").replace("Z", "Z");
          const mapped = norm.startsWith("T1") ? "T1-ARSIV" : norm.startsWith("T2") ? "T2-KRONIK" : norm.startsWith("T3") ? "T3-MENKIBE" : "T4-ANALIZ";
          parent.appendChild(formatTierBadge(mapped));
        } else {
          parent.appendChild(el("code", { textContent: codeVal }));
        }
      } else if (match[6]) {
        parent.appendChild(el("em", { textContent: match[6] }));
      } else if (match[7]) {
        const t = match[7];
        const mapped = t.startsWith("T1") ? "T1-ARSIV" : t.startsWith("T2") ? "T2-KRONIK" : t.startsWith("T3") ? "T3-MENKIBE" : "T4-ANALIZ";
        parent.appendChild(formatTierBadge(mapped));
      }
      last = match.index + match[0].length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function renderMarkdownToFragment(markdown, currentDocPath) {
    const frag = document.createDocumentFragment();
    const lines = markdown.replace(/\r\n/g, "\n").split("\n");
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      if (trimmed.startsWith("```")) {
        const buf = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          buf.push(lines[i]);
          i += 1;
        }
        i += 1;
        frag.appendChild(el("pre", { className: "md-pre" }, [el("code", { textContent: buf.join("\n") })]));
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        frag.appendChild(el("hr", { className: "md-hr" }));
        i += 1;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const hEl = el(`h${level}`, { id: `md-h-${makeSimpleHeadingId(hMatch[2])}` });
        appendInlineMarkdown(hEl, hMatch[2], currentDocPath);
        frag.appendChild(hEl);
        i += 1;
        continue;
      }

      if (trimmed.startsWith(">")) {
        const qLines = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i += 1;
        }
        const bq = el("blockquote", { className: "md-blockquote" });
        qLines.forEach((ql, idx) => {
          if (idx > 0) bq.appendChild(el("br"));
          appendInlineMarkdown(bq, ql, currentDocPath);
        });
        frag.appendChild(bq);
        continue;
      }

      if (trimmed.startsWith("|") && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|/.test(lines[i + 1])) {
        const parseRow = (row) =>
          row
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim());
        const headers = parseRow(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(parseRow(lines[i]));
          i += 1;
        }
        const table = el("table", { className: "md-table" });
        const thead = el("thead");
        const hr = el("tr");
        headers.forEach((h) => {
          const th = el("th");
          appendInlineMarkdown(th, h, currentDocPath);
          hr.appendChild(th);
        });
        thead.appendChild(hr);
        table.appendChild(thead);

        const tbody = el("tbody");
        rows.forEach((r) => {
          const tr = el("tr");
          r.forEach((cell) => {
            const td = el("td");
            appendInlineMarkdown(td, cell, currentDocPath);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        frag.appendChild(el("div", { className: "md-table-wrap" }, [table]));
        continue;
      }

      if (/^[-*]\s+/.test(trimmed)) {
        const ul = el("ul");
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          const li = el("li");
          appendInlineMarkdown(li, lines[i].trim().replace(/^[-*]\s+/, ""), currentDocPath);
          ul.appendChild(li);
          i += 1;
        }
        frag.appendChild(ul);
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        const ol = el("ol");
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const li = el("li");
          appendInlineMarkdown(li, lines[i].trim().replace(/^\d+\.\s+/, ""), currentDocPath);
          ol.appendChild(li);
          i += 1;
        }
        frag.appendChild(ol);
        continue;
      }

      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s|```|>|\||[-*]\s|\d+\.\s|---+$)/.test(lines[i].trim())
      ) {
        pLines.push(lines[i].trim());
        i += 1;
      }
      const p = el("p");
      appendInlineMarkdown(p, pLines.join(" "), currentDocPath);
      frag.appendChild(p);
    }

    return frag;
  }

  function renderLibList() {
    if (!DATA.belgeler) return;
    const q = normalizeTR(libSearch.value.trim());
    const filtered = DATA.belgeler.filter((d) => {
      if (!q) return true;
      return normalizeTR(`${d.title} ${d.section_label} ${d.summary} ${d.path}`).includes(q);
    });

    const groups = new Map();
    for (const d of filtered) {
      if (!groups.has(d.section_label)) groups.set(d.section_label, []);
      groups.get(d.section_label).push(d);
    }

    if (filtered.length === 0) {
      libList.replaceChildren(el("div", { className: "empty-state", textContent: "Eşleşen belge yok." }));
      return;
    }

    const out = [];
    for (const [secLabel, docs] of groups.entries()) {
      out.push(el("div", { className: "lib-section-heading", textContent: secLabel }));
      for (const d of docs) {
        out.push(
          el(
            "button",
            {
              type: "button",
              className: `lib-item-btn ${d.slug === activeDocSlug ? "active" : ""}`,
              onClick: () => {
                activeDocSlug = d.slug;
                renderLibList();
                renderDocViewer(d);
                history.replaceState(null, "", `#kutuphane/${d.slug}`);
              },
            },
            [
              el("strong", { textContent: d.title }),
              el("span", { textContent: `~${d.reading_minutes} dk · ${d.word_count} kelime` }),
            ]
          )
        );
      }
    }
    libList.replaceChildren(...out);
  }

  function renderDocViewer(doc) {
    if (!doc) return;
    const metaBar = el("div", { className: "doc-meta-bar" }, [
      el("span", { textContent: `${doc.section_label} · ~${doc.reading_minutes} dk okuma · ${doc.word_count} kelime` }),
      el("div", { className: "control-right" }, [
        el("button", {
          type: "button",
          className: "btn-secondary btn-sm",
          textContent: "Atıf Kopyala",
          onClick: () =>
            copyText(
              `Hacı Bayram-ı Veli Araştırma Arşivi. "${doc.title}". ${GITHUB_BLOB_BASE}${doc.path}`,
              "İnceleme atıfı kopyalandı."
            ),
        }),
        el("a", {
          className: "btn-link btn-sm",
          href: `${GITHUB_BLOB_BASE}${doc.path}`,
          target: "_blank",
          rel: "noopener noreferrer",
          textContent: "GitHub'da Kaynak",
        }),
      ]),
    ]);

    const subHeadings = (doc.headings || []).filter((h) => h.level >= 2 && h.level <= 3);
    const toc =
      subHeadings.length >= 2
        ? el("details", { className: "doc-toc", open: "open" }, [
            el("summary", { textContent: `İçindekiler (${subHeadings.length})` }),
            el(
              "ul",
              null,
              subHeadings.map((h) =>
                el("li", null, [
                  el("a", {
                    href: `#md-h-${h.id}`,
                    textContent: h.text,
                    onClick: (ev) => {
                      ev.preventDefault();
                      const t = document.getElementById(`md-h-${h.id}`);
                      if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
                    },
                  }),
                ])
              )
            ),
          ])
        : null;

    const body = el("div", { className: "md-body" });
    body.appendChild(renderMarkdownToFragment(doc.markdown, doc.path));
    libViewer.replaceChildren(...[metaBar, toc, body].filter(Boolean));
  }
  libSearch.addEventListener("input", renderLibList);

  /* Global Search Modal (Ctrl+K / '/') with Module & Tier Filters */
  const searchModal = document.getElementById("search-modal");
  const globalSearchInput = document.getElementById("global-search-input");
  const globalSearchResults = document.getElementById("global-search-results");
  const globalSearchCount = document.getElementById("global-search-count");
  const modalModuleFilters = document.getElementById("modal-module-filters");
  const modalTierFilters = document.getElementById("modal-tier-filters");
  let modalItems = [];
  let modalActiveIdx = 0;
  let modalModule = "ALL";
  let modalTier = "ALL";

  function renderModalFilters() {
    const modKeys = ["ALL", ...Object.keys(MODULE_LABELS)];
    modalModuleFilters.replaceChildren(
      ...modKeys.map((m) =>
        el("button", {
          type: "button",
          className: `chip ${modalModule === m ? "active" : ""}`,
          textContent: m === "ALL" ? "Tüm Modüller" : MODULE_LABELS[m],
          onClick: () => {
            modalModule = m;
            modalActiveIdx = 0;
            renderModalFilters();
            renderGlobalSearchResults();
          },
        })
      )
    );
    const tierKeys = ["ALL", "T1-ARSIV", "T2-KRONIK", "T3-MENKIBE", "T4-ANALIZ"];
    modalTierFilters.replaceChildren(
      ...tierKeys.map((t) =>
        el("button", {
          type: "button",
          className: `chip ${modalTier === t ? "active" : ""}`,
          textContent: TIER_LABELS[t],
          onClick: () => {
            modalTier = t;
            modalActiveIdx = 0;
            renderModalFilters();
            renderGlobalSearchResults();
          },
        })
      )
    );
  }

  function openSearchModal(opts) {
    searchModal.hidden = false;
    globalSearchInput.value = "";
    modalModule = opts?.module || "ALL";
    modalTier = opts?.tier || "ALL";
    modalActiveIdx = 0;
    renderModalFilters();
    renderGlobalSearchResults();
    requestAnimationFrame(() => globalSearchInput.focus());
  }

  function closeSearchModal() {
    searchModal.hidden = true;
  }

  function renderGlobalSearchResults() {
    const q = normalizeTR(globalSearchInput.value.trim());
    const all = Array.from(RECORD_INDEX.values()).filter((r) => {
      if (modalModule !== "ALL" && r.tab !== modalModule) return false;
      if (modalTier !== "ALL" && r.tier !== modalTier) return false;
      if (!q) return true;
      return normalizeTR(r.haystack).includes(q);
    });
    modalItems = all.slice(0, 30);

    if (modalActiveIdx >= modalItems.length) modalActiveIdx = 0;
    globalSearchCount.textContent = `${all.length} eşleşme`;

    if (modalItems.length === 0) {
      globalSearchResults.replaceChildren(
        el("div", { className: "empty-state", textContent: "Arşivde eşleşen kayıt bulunamadı." })
      );
      return;
    }

    globalSearchResults.replaceChildren(
      ...modalItems.map((item, idx) =>
        el(
          "button",
          {
            type: "button",
            className: `modal-result-item ${idx === modalActiveIdx ? "active" : ""}`,
            onClick: () => {
              closeSearchModal();
              navigateToRecord(item.id);
            },
          },
          [
            el("div", { className: "modal-result-top" }, [
              el("span", { className: "modal-module-tag", textContent: MODULE_LABELS[item.tab] }),
              formatTierBadge(item.tier),
              el("strong", { textContent: item.title }),
            ]),
            el("div", { className: "modal-result-snippet", textContent: item.subtitle }),
          ]
        )
      )
    );
    const activeEl = globalSearchResults.querySelector(".modal-result-item.active");
    if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
  }

  document.getElementById("global-search-btn").addEventListener("click", () => openSearchModal());
  document.getElementById("search-modal-close").addEventListener("click", closeSearchModal);
  searchModal.addEventListener("click", (ev) => {
    if (ev.target === searchModal) closeSearchModal();
  });
  globalSearchInput.addEventListener("input", () => {
    modalActiveIdx = 0;
    renderGlobalSearchResults();
  });
  globalSearchInput.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      if (modalItems.length) {
        modalActiveIdx = (modalActiveIdx + 1) % modalItems.length;
        renderGlobalSearchResults();
      }
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      if (modalItems.length) {
        modalActiveIdx = (modalActiveIdx - 1 + modalItems.length) % modalItems.length;
        renderGlobalSearchResults();
      }
    } else if (ev.key === "Enter" && modalItems[modalActiveIdx]) {
      ev.preventDefault();
      const targetId = modalItems[modalActiveIdx].id;
      closeSearchModal();
      navigateToRecord(targetId);
    }
  });

  document.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
      ev.preventDefault();
      if (searchModal.hidden) openSearchModal();
      else closeSearchModal();
    } else if (ev.key === "Escape" && !searchModal.hidden) {
      closeSearchModal();
    } else if (
      ev.key === "/" &&
      searchModal.hidden &&
      !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName || "")
    ) {
      ev.preventDefault();
      openSearchModal();
    }
  });

  /* Hash Routing */
  function applyHashRoute() {
    const raw = window.location.hash.replace(/^#/, "");
    if (!raw) return;
    const [tab, recordId] = raw.split("/");
    if (recordId && RECORD_INDEX.has(recordId)) {
      navigateToRecord(recordId);
    } else if (tab === "kutuphane" && recordId && DOC_BY_SLUG.has(recordId)) {
      navigateToRecord(recordId);
    } else if (tab) {
      switchTab(tab, false);
    }
  }
  window.addEventListener("hashchange", applyHashRoute);

  /* Initial render */
  renderStats();
  renderKronFilters();
  renderKronEraFilters();
  renderKronList();
  renderDusFilters();
  renderDusTierFilters();
  renderDusGrid();
  renderSecFilters();
  renderLineageSvg();
  const initialNode = DATA.secere.nodes.find((n) => n.id === selectedNodeId);
  if (initialNode) renderNodeDrawer(initialNode);
  renderPoemSidebar();
  renderPoemViewer();
  renderKavFilters();
  renderKavTierFilters();
  renderKavGrid();
  renderMekFilters();
  renderGeoSvg();
  renderPlaceStrip();
  const initialPlace = DATA.mekanlar?.places?.find((p) => p.id === selectedPlaceId);
  if (initialPlace) renderPlaceDrawer(initialPlace);
  renderKayFilters();
  renderKayGrid();
  renderLibList();
  const initialDoc = DOC_BY_SLUG.get(activeDocSlug);
  if (initialDoc) renderDocViewer(initialDoc);
  applyHashRoute();
})();
