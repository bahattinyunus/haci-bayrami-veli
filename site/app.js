(function () {
  "use strict";

  const DATA = window.HBV_ARCHIVE_DATA;
  if (!DATA) {
    document.body.innerHTML =
      "<p style='padding:2rem;font-family:sans-serif'>Veri paketi yüklenemedi. Lütfen <code>python scripts/build_site_data.py</code> çalıştırın.</p>";
    return;
  }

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

  const MODULE_LABELS = {
    kronoloji: "Kronoloji",
    dusunurler: "Düşünürler",
    secere: "Şecere",
    siirler: "Şiirler",
    kavramlar: "Kavramlar",
    mekanlar: "Mekânlar",
  };

  /* Build unified record lookup index for cross-references & global search */
  const RECORD_INDEX = new Map();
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
    if (DATA.kavramlar && DATA.kavramlar.entries) {
      for (const k of DATA.kavramlar.entries) {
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
    }
    if (DATA.mekanlar && DATA.mekanlar.places) {
      for (const m of DATA.mekanlar.places) {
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

  /* Toast */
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

  function formatCitation(entry) {
    const src = entry.sources && entry.sources[0];
    const srcText = src ? ` Kaynak: ${src.author}, ${src.work}${src.year ? " (" + src.year + ")" : ""}.` : "";
    return `Hacı Bayram-ı Veli Araştırma Arşivi [${entry.id}]. "${entry.title}" (${entry.epistemic_tier}).${srcText} https://github.com/bahattinyunus/haci-bayrami-veli`;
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

  /* Archive citation button */
  document.getElementById("cite-archive-btn").addEventListener("click", () => {
    const bib =
      "Hacı Bayram-ı Veli Açık Kaynaklı Araştırma Arşivi (CC BY-SA 4.0). " +
      "https://github.com/bahattinyunus/haci-bayrami-veli";
    copyText(bib, "Arşiv atıf bilgisi panoya kopyalandı.");
  });

  /* Stats & Epistemic distribution bar */
  function renderStats() {
    const allEntries = [
      ...DATA.kronoloji.entries,
      ...DATA.dusunurler.entries,
      ...DATA.secere.nodes,
      ...DATA.siirler.entries,
      ...((DATA.kavramlar && DATA.kavramlar.entries) || []),
      ...((DATA.mekanlar && DATA.mekanlar.places) || []),
    ];
    const tierCount = { "T1-ARSIV": 0, "T2-KRONIK": 0, "T3-MENKIBE": 0, "T4-ANALIZ": 0 };
    for (const item of allEntries) {
      if (tierCount[item.epistemic_tier] !== undefined) tierCount[item.epistemic_tier] += 1;
    }

    const statsBar = document.getElementById("stats-bar");
    const cards = [
      { value: allEntries.length, label: "Toplam Kayıt" },
      { value: DATA.kronoloji.entries.length, label: "Kronoloji" },
      { value: DATA.dusunurler.entries.length, label: "Düşünür" },
      { value: DATA.secere.nodes.length, label: "Şecere Düğümü" },
      { value: DATA.siirler.entries.length, label: "Şiir / Tenkit" },
      { value: (DATA.kavramlar && DATA.kavramlar.entries.length) || 0, label: "Kavram" },
      { value: (DATA.mekanlar && DATA.mekanlar.places.length) || 0, label: "Tarihsel Merkez" },
    ];
    statsBar.replaceChildren(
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
        return el("span", null, [
          el("span", { className: "legend-dot", style: `background:${TIER_COLORS[t]}` }),
          `${TIER_LABELS[t]}: ${tierCount[t]} (%${pct})`,
        ]);
      })
    );
    document.getElementById("tier-bar-wrap").replaceChildren(track, legend);
  }

  /* Tabs & Hash Routing */
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");
  let activeTab = "kronoloji";

  function switchTab(target, updateHash = true) {
    const valid = Array.from(tabBtns).some((b) => b.dataset.tab === target);
    if (!valid) return;
    activeTab = target;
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
      return;
    }

    // List/grid tabs: reset filters so target is visible, then scroll & pulse
    if (rec.tab === "kronoloji") {
      kronTier = "ALL";
      kronSearch.value = "";
      renderKronFilters();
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
      kavSearch.value = "";
      renderKavFilters();
      renderKavGrid();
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
  let kronAsc = true;
  const kronSearch = document.getElementById("kron-search");
  const kronFilters = document.getElementById("kron-tier-filters");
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

  function renderKronList() {
    const q = kronSearch.value.trim().toLocaleLowerCase("tr").replace(/^#/, "");
    const items = DATA.kronoloji.entries
      .filter((entry) => {
        if (kronTier !== "ALL" && entry.epistemic_tier !== kronTier) return false;
        if (!q) return true;
        const hay = [
          entry.id,
          entry.title,
          entry.summary,
          entry.location,
          entry.period,
          ...(entry.themes || []),
          ...entry.sources.map((s) => `${s.author} ${s.work}`),
        ]
          .join(" ")
          .toLocaleLowerCase("tr");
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
              title: "Bu kayda atıf kopyala",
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
                    title: `#${th} temasına göre filtrele`,
                    onClick: () => {
                      kronSearch.value = `#${th}`;
                      renderKronList();
                    },
                  })
                )
              )
            : null,
          buildSourcesBlock(entry.sources),
        ]);
      })
    );
  }
  kronSearch.addEventListener("input", renderKronList);

  /* Tab 2: Düşünürler */
  let dusCat = "ALL";
  let dusTier = "ALL";
  const dusSearch = document.getElementById("dus-search");
  const dusFilters = document.getElementById("dus-cat-filters");
  const dusTierFilters = document.getElementById("dus-tier-filters");
  const dusMeta = document.getElementById("dus-meta");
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

  function renderDusGrid() {
    const q = dusSearch.value.trim().toLocaleLowerCase("tr");
    const items = DATA.dusunurler.entries.filter((entry) => {
      if (dusCat !== "ALL" && entry.category !== dusCat) return false;
      if (dusTier !== "ALL" && entry.epistemic_tier !== dusTier) return false;
      if (!q) return true;
      const hay = [
        entry.id,
        entry.name,
        entry.title,
        entry.discipline,
        entry.primary_work,
        entry.lens,
        entry.summary,
        ...(entry.themes || []),
      ]
        .join(" ")
        .toLocaleLowerCase("tr");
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
      ...items.map((entry) =>
        el("article", { className: "card", "data-record-id": entry.id }, [
          el("div", { className: "item-header-row" }, [
            el("div", { className: "item-meta" }, [
              el("span", { textContent: entry.period }),
              el("span", { textContent: "·" }),
              el("span", { textContent: entry.discipline }),
              formatTierBadge(entry.epistemic_tier),
            ]),
            el("button", {
              type: "button",
              className: "cite-mini-btn",
              textContent: "Atıf",
              onClick: () => copyText(formatCitation(entry), `${entry.name} atıfı kopyalandı.`),
            }),
          ]),
          el("h3", { textContent: entry.name }),
          el("div", { className: "card-subtitle", textContent: entry.primary_work }),
          el("div", { className: "lens-box", textContent: entry.lens }),
          el("p", { textContent: entry.summary }),
          buildSourcesBlock(entry.sources),
        ])
      )
    );
  }
  dusSearch.addEventListener("input", renderDusGrid);

  /* Tab 3: Bayramiyye Şeceresi (Interactive SVG) */
  let secBranch = "ALL";
  let selectedNodeId = "hbv-0202";
  let secZoom = 1;
  const secFilters = document.getElementById("sec-branch-filters");
  const svgEl = document.getElementById("lineage-svg");
  const drawerEl = document.getElementById("node-drawer");

  const SVG_POS = {
    "hbv-0201": [490, 42],
    "hbv-0202": [490, 118],
    "hbv-0203": [210, 206],
    "hbv-0204": [510, 206],
    "hbv-0205": [745, 206],
    "hbv-0206": [895, 206],
    "hbv-0207": [745, 290],
    "hbv-0208": [895, 290],
    "hbv-0209": [105, 294],
    "hbv-0210": [285, 294],
    "hbv-0211": [285, 378],
    "hbv-0212": [285, 462],
    "hbv-0213": [285, 546],
    "hbv-0214": [510, 290],
    "hbv-0215": [510, 366],
    "hbv-0216": [430, 446],
    "hbv-0217": [600, 446],
    "hbv-0218": [600, 514],
    "hbv-0219": [600, 578],
    "hbv-0220": [815, 578],
  };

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
    const connectedIds = new Set([selectedNodeId]);
    for (const edge of DATA.secere.edges) {
      if (edge.source === selectedNodeId) connectedIds.add(edge.target);
      if (edge.target === selectedNodeId) connectedIds.add(edge.source);
    }

    svgEl.replaceChildren();

    for (const edge of DATA.secere.edges) {
      const p1 = SVG_POS[edge.source];
      const p2 = SVG_POS[edge.target];
      if (!p1 || !p2) continue;
      const srcNode = nodeMap[edge.source];
      const tgtNode = nodeMap[edge.target];
      const visible =
        secBranch === "ALL" || srcNode.branch === secBranch || tgtNode.branch === secBranch;
      const isDirect = edge.source === selectedNodeId || edge.target === selectedNodeId;

      const line = svgCreate("line", {
        x1: p1[0],
        y1: p1[1],
        x2: p2[0],
        y2: p2[1],
        stroke: branchColors[tgtNode.branch] || "#999",
        "stroke-width": isDirect ? 3 : 2,
        "stroke-opacity": isDirect ? 0.95 : 0.65,
        class: `graph-edge ${visible ? "" : "dimmed"} ${isDirect ? "highlighted" : ""}`,
      });
      svgEl.appendChild(line);
    }

    const boxW = 136;
    const boxH = 42;
    for (const node of DATA.secere.nodes) {
      const pos = SVG_POS[node.id];
      if (!pos) continue;
      const color = branchColors[node.branch] || "#666";
      const visible = secBranch === "ALL" || node.branch === secBranch || node.id === "hbv-0202";
      const selected = node.id === selectedNodeId;
      const neighbor = connectedIds.has(node.id);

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
          "stroke-width": selected ? 3 : neighbor ? 2.4 : 1.6,
        })
      );

      const label = svgCreate("text", {
        x: boxW / 2,
        y: 18,
        "text-anchor": "middle",
        fill: selected ? "#fff" : "var(--ink)",
        "font-size": 10.8,
        "font-weight": 700,
      });
      label.textContent = node.name.length > 21 ? `${node.name.slice(0, 19)}…` : node.name;
      g.appendChild(label);

      const sub = svgCreate("text", {
        x: boxW / 2,
        y: 33,
        "text-anchor": "middle",
        fill: selected ? "rgba(255,255,255,0.9)" : "var(--ink-muted)",
        "font-size": 9,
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

    children.push(buildSourcesBlock(node.sources));
    drawerEl.replaceChildren(...children);
  }

  /* Tab 4: Şiir & Şerh Okuyucu */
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

  function highlightLine(line, term) {
    if (!term) return [line];
    const cleanTerm = term.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!cleanTerm) return [line];
    const re = new RegExp(`(${cleanTerm})`, "gi");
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
          title: "Yazı boyutunu küçült",
          onClick: () => {
            poemFontSize = Math.max(0.9, +(poemFontSize - 0.08).toFixed(2));
            renderPoemViewer();
          },
        }),
        el("button", {
          type: "button",
          className: "btn-secondary btn-sm",
          textContent: "A+",
          title: "Yazı boyutunu büyüt",
          onClick: () => {
            poemFontSize = Math.min(1.45, +(poemFontSize + 0.08).toFixed(2));
            renderPoemViewer();
          },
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

    if (poem.doc_path) {
      nodes.push(
        el("p", { style: "margin-top:1rem;font-size:0.86rem" }, [
          el("a", {
            className: "btn-link",
            href: `../${poem.doc_path}`,
            textContent: "Tam Metin Tenkidi ve Şerh Dosyasını Aç",
          }),
        ])
      );
    }

    nodes.push(buildSourcesBlock(poem.sources));
    poemViewerEl.replaceChildren(...nodes);
  }

  /* Tab 5: Kavramlar Sözlüğü */
  let kavCat = "ALL";
  const kavSearch = document.getElementById("kav-search");
  const kavFilters = document.getElementById("kav-cat-filters");
  const kavMeta = document.getElementById("kav-meta");
  const kavGrid = document.getElementById("kav-grid");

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

  function renderKavGrid() {
    if (!DATA.kavramlar) return;
    const q = kavSearch.value.trim().toLocaleLowerCase("tr");
    const items = DATA.kavramlar.entries.filter((entry) => {
      if (kavCat !== "ALL" && entry.category !== kavCat) return false;
      if (!q) return true;
      const hay = [
        entry.id,
        entry.term,
        entry.title,
        entry.etymology || "",
        entry.definition,
        entry.bayrami_context,
        ...(entry.themes || []),
      ]
        .join(" ")
        .toLocaleLowerCase("tr");
      return hay.includes(q);
    });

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
          entry.doc_path
            ? el("div", { className: "card-actions" }, [
                el("a", {
                  className: "btn-link btn-sm",
                  href: `../${entry.doc_path}`,
                  textContent: "İlgili İnceleme Dosyası",
                }),
              ])
            : null,
          buildSourcesBlock(entry.sources),
        ])
      )
    );
  }
  kavSearch.addEventListener("input", renderKavGrid);

  /* Tab 6: Coğrafi Ağ & Mekânlar (Interactive SVG Map) */
  let mekRegion = "ALL";
  let selectedPlaceId = DATA.mekanlar?.places?.[1]?.id || DATA.mekanlar?.places?.[0]?.id;
  const mekFilters = document.getElementById("mek-region-filters");
  const geoSvgEl = document.getElementById("geo-svg");
  const placeDrawerEl = document.getElementById("place-drawer");

  // Equirectangular projection tuned for Bosna (lon 18.4, lat 43.8) to Kayseri (lon 35.5, lat 38.3)
  function projectGeo(lat, lon) {
    const minLon = 16.8;
    const maxLon = 37.2;
    const minLat = 37.0;
    const maxLat = 45.2;
    const padX = 56;
    const padY = 48;
    const w = 960 - padX * 2;
    const h = 520 - padY * 2;
    const x = padX + ((lon - minLon) / (maxLon - minLon)) * w;
    const y = padY + ((maxLat - lat) / (maxLat - minLat)) * h;
    return [Math.round(x), Math.round(y)];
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

    // Slight visual offset for Solfasol vs Ulus since they are both in Ankara
    if (coords["hbv-0501"] && coords["hbv-0502"]) {
      coords["hbv-0501"] = [coords["hbv-0502"][0] + 18, coords["hbv-0502"][1] - 26];
    }

    geoSvgEl.replaceChildren();

    // Background water & subtle graticule
    geoSvgEl.appendChild(
      svgCreate("rect", { x: 0, y: 0, width: 960, height: 520, rx: 10, fill: "var(--map-water)" })
    );

    // Stylized Anatolia + Balkans landmass backdrop
    const landmass = svgCreate("path", {
      d: "M 35 120 Q 120 75 260 115 L 430 165 L 540 215 Q 690 190 925 225 L 925 465 L 470 465 Q 380 410 340 315 L 220 265 L 60 220 Z",
      fill: "var(--map-land)",
      stroke: "var(--border)",
      "stroke-width": 1.2,
    });
    geoSvgEl.appendChild(landmass);

    // Subtle coordinate grid lines
    for (let gx = 120; gx < 960; gx += 140) {
      geoSvgEl.appendChild(
        svgCreate("line", {
          x1: gx,
          y1: 0,
          x2: gx,
          y2: 520,
          stroke: "var(--map-grid)",
          "stroke-dasharray": "3 5",
          "stroke-width": 1,
        })
      );
    }
    for (let gy = 100; gy < 520; gy += 110) {
      geoSvgEl.appendChild(
        svgCreate("line", {
          x1: 0,
          y1: gy,
          x2: 960,
          y2: gy,
          stroke: "var(--map-grid)",
          "stroke-dasharray": "3 5",
          "stroke-width": 1,
        })
      );
    }

    // Sea labels
    const seaLabels = [
      { x: 640, y: 120, text: "KARADENİZ" },
      { x: 350, y: 395, text: "EGE DENİZİ" },
      { x: 700, y: 495, text: "AKDENİZ" },
    ];
    for (const sl of seaLabels) {
      const t = svgCreate("text", {
        x: sl.x,
        y: sl.y,
        fill: "var(--ink-muted)",
        opacity: 0.45,
        "font-size": 11,
        "letter-spacing": 3,
        "font-weight": 700,
      });
      t.textContent = sl.text;
      geoSvgEl.appendChild(t);
    }

    // Routes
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
      const path = svgCreate("path", {
        d: `M ${p1[0]} ${p1[1]} Q ${midX} ${midY} ${p2[0]} ${p2[1]}`,
        fill: "none",
        stroke: regionColors[tPlace.region] || "#888",
        "stroke-width": isDirect ? 2.8 : 1.7,
        "stroke-dasharray": rt.epistemic_tier === "T4-ANALIZ" ? "6 4" : "none",
        "stroke-opacity": isDirect ? 0.95 : 0.55,
        class: `graph-edge ${visible ? "" : "dimmed"}`,
      });
      geoSvgEl.appendChild(path);
    }

    // Place markers
    for (const place of DATA.mekanlar.places) {
      const pos = coords[place.id];
      if (!pos) continue;
      const color = regionColors[place.region] || "#666";
      const visible = mekRegion === "ALL" || place.region === mekRegion || place.id === "hbv-0502";
      const selected = place.id === selectedPlaceId;

      const g = svgCreate("g", {
        class: `graph-node ${visible ? "" : "dimmed"} ${selected ? "selected" : ""}`,
        transform: `translate(${pos[0]}, ${pos[1]})`,
        role: "button",
        tabindex: "0",
        "aria-label": place.title,
      });

      if (selected) {
        g.appendChild(
          svgCreate("circle", {
            r: 16,
            fill: color,
            opacity: 0.2,
          })
        );
      }

      g.appendChild(
        svgCreate("circle", {
          r: selected ? 9 : 7,
          fill: selected ? color : "var(--surface)",
          stroke: color,
          "stroke-width": selected ? 3 : 2.5,
        })
      );

      const labelY = place.id === "hbv-0501" ? -14 : place.id === "hbv-0509" ? 22 : -13;
      const lbl = svgCreate("text", {
        x: 0,
        y: labelY,
        "text-anchor": "middle",
        fill: "var(--ink)",
        "font-size": selected ? 11.5 : 10.5,
        "font-weight": selected ? 700 : 600,
      });
      lbl.textContent = place.name;
      g.appendChild(lbl);

      const select = () => {
        selectedPlaceId = place.id;
        renderGeoSvg();
        renderPlaceDrawer(place);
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
            const otherId = rt.source === place.id ? rt.target : rt.source;
            const other = placeMap[otherId];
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
      children.push(
        el("div", { className: "card-actions" }, [
          el("a", {
            className: "btn-link btn-sm",
            href: `../${place.doc_path}`,
            textContent: "İlgili İnceleme Dosyası",
          }),
        ])
      );
    }

    children.push(buildSourcesBlock(place.sources));
    placeDrawerEl.replaceChildren(...children);
  }

  /* Global Search Modal (Ctrl+K / '/') */
  const searchModal = document.getElementById("search-modal");
  const globalSearchInput = document.getElementById("global-search-input");
  const globalSearchResults = document.getElementById("global-search-results");
  const globalSearchCount = document.getElementById("global-search-count");
  let modalItems = [];
  let modalActiveIdx = 0;

  function openSearchModal() {
    searchModal.hidden = false;
    globalSearchInput.value = "";
    modalActiveIdx = 0;
    renderGlobalSearchResults();
    requestAnimationFrame(() => globalSearchInput.focus());
  }

  function closeSearchModal() {
    searchModal.hidden = true;
  }

  function renderGlobalSearchResults() {
    const q = globalSearchInput.value.trim().toLocaleLowerCase("tr");
    const all = Array.from(RECORD_INDEX.values());
    modalItems = q
      ? all.filter((r) => r.haystack.toLocaleLowerCase("tr").includes(q)).slice(0, 24)
      : all.slice(0, 12);

    if (modalActiveIdx >= modalItems.length) modalActiveIdx = 0;
    globalSearchCount.textContent = `${modalItems.length} sonuç`;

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
  }

  document.getElementById("global-search-btn").addEventListener("click", openSearchModal);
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

  /* Handle initial hash route */
  function applyHashRoute() {
    const raw = window.location.hash.replace(/^#/, "");
    if (!raw) return;
    const [tab, recordId] = raw.split("/");
    if (recordId && RECORD_INDEX.has(recordId)) {
      navigateToRecord(recordId);
    } else if (tab) {
      switchTab(tab, false);
    }
  }
  window.addEventListener("hashchange", applyHashRoute);

  /* Initial render */
  renderStats();
  renderKronFilters();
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
  renderKavGrid();
  renderMekFilters();
  renderGeoSvg();
  const initialPlace = DATA.mekanlar?.places?.find((p) => p.id === selectedPlaceId);
  if (initialPlace) renderPlaceDrawer(initialPlace);
  applyHashRoute();
})();
