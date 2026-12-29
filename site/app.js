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

  const AUTH_LABELS = {
    mutabakat: "Akademik Mutabakat",
    "guclu-kabul": "Güçlü Kabul",
    tartismali: "Metin Tenkidi / Tartışmalı",
  };

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, val] of Object.entries(attrs)) {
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

  /* Stats bar */
  function renderStats() {
    const allEntries = [
      ...DATA.kronoloji.entries,
      ...DATA.dusunurler.entries,
      ...DATA.secere.nodes,
      ...DATA.siirler.entries,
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
      { value: tierCount["T1-ARSIV"], label: "T1 Arşiv" },
      { value: tierCount["T2-KRONIK"], label: "T2 Kronik" },
      { value: tierCount["T3-MENKIBE"], label: "T3 Menkıbe" },
      { value: tierCount["T4-ANALIZ"], label: "T4 Analiz" },
    ];
    statsBar.replaceChildren(
      ...cards.map((c) =>
        el("div", { className: "stat-card" }, [
          el("div", { className: "stat-value", textContent: String(c.value) }),
          el("div", { className: "stat-label", textContent: c.label }),
        ])
      )
    );
  }

  /* Tabs */
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      tabPanels.forEach((p) => {
        const show = p.id === `tab-${target}`;
        p.classList.toggle("active", show);
        p.hidden = !show;
      });
    });
  });

  /* Tab 1: Kronoloji */
  let kronTier = "ALL";
  const kronSearch = document.getElementById("kron-search");
  const kronFilters = document.getElementById("kron-tier-filters");
  const kronList = document.getElementById("kron-list");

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
    const q = kronSearch.value.trim().toLocaleLowerCase("tr");
    const items = DATA.kronoloji.entries.filter((entry) => {
      if (kronTier !== "ALL" && entry.epistemic_tier !== kronTier) return false;
      if (!q) return true;
      const hay = [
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
    });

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

        return el("article", { className: "timeline-item" }, [
          el("div", { className: "item-meta" }, metaChildren),
          el("h3", { textContent: entry.title }),
          el("p", { textContent: entry.summary }),
          entry.themes && entry.themes.length
            ? el(
                "div",
                { className: "tag-row" },
                entry.themes.map((th) => el("span", { className: "tag", textContent: `#${th}` }))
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
  const dusSearch = document.getElementById("dus-search");
  const dusFilters = document.getElementById("dus-cat-filters");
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

  function renderDusGrid() {
    const q = dusSearch.value.trim().toLocaleLowerCase("tr");
    const items = DATA.dusunurler.entries.filter((entry) => {
      if (dusCat !== "ALL" && entry.category !== dusCat) return false;
      if (!q) return true;
      const hay = [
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

    if (items.length === 0) {
      dusGrid.replaceChildren(
        el("div", { className: "empty-state", textContent: "Filtreyle eşleşen düşünür veya kaynak bulunamadı." })
      );
      return;
    }

    dusGrid.replaceChildren(
      ...items.map((entry) =>
        el("article", { className: "card" }, [
          el("div", { className: "item-meta" }, [
            el("span", { textContent: entry.period }),
            el("span", { textContent: "·" }),
            el("span", { textContent: entry.discipline }),
            formatTierBadge(entry.epistemic_tier),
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
  const secFilters = document.getElementById("sec-branch-filters");
  const svgEl = document.getElementById("lineage-svg");
  const drawerEl = document.getElementById("node-drawer");

  const SVG_POS = {
    "hbv-0201": [490, 42], // Somuncu Baba
    "hbv-0202": [490, 118], // Hacı Bayram
    "hbv-0203": [210, 206], // Akşemseddin
    "hbv-0204": [510, 206], // Ömer Sikkînî
    "hbv-0205": [745, 206], // Yazıcıoğlu Mehmed
    "hbv-0206": [895, 206], // Ahmed Bîcan
    "hbv-0207": [745, 290], // Eşrefoğlu Rûmî
    "hbv-0208": [895, 290], // Şeyhî
    "hbv-0209": [105, 294], // İbrahim Tennûrî
    "hbv-0210": [285, 294], // Akbıyık Sultan
    "hbv-0211": [285, 378], // Üftâde
    "hbv-0212": [285, 462], // Aziz Mahmud Hüdâyî
    "hbv-0213": [285, 546], // İsmail Hakkı Bursevî
    "hbv-0214": [510, 290], // Bünyamin Ayâşî
    "hbv-0215": [510, 366], // Pîr Ali Aksarâyî
    "hbv-0216": [430, 446], // İsmail Maşukî
    "hbv-0217": [600, 446], // Ahmed Sârbân
    "hbv-0218": [600, 514], // Hüsameddin Ankaravî
    "hbv-0219": [600, 578], // Hamza Bâlî
    "hbv-0220": [815, 578], // Sarı Abdullah Efendi
  };

  function svgCreate(tag, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      node.setAttribute(k, String(v));
    }
    return node;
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

    svgEl.replaceChildren();

    // Edges
    for (const edge of DATA.secere.edges) {
      const p1 = SVG_POS[edge.source];
      const p2 = SVG_POS[edge.target];
      if (!p1 || !p2) continue;
      const srcNode = nodeMap[edge.source];
      const tgtNode = nodeMap[edge.target];
      const visible =
        secBranch === "ALL" || srcNode.branch === secBranch || tgtNode.branch === secBranch;

      const line = svgCreate("line", {
        x1: p1[0],
        y1: p1[1],
        x2: p2[0],
        y2: p2[1],
        stroke: branchColors[tgtNode.branch] || "#999",
        "stroke-width": 2,
        "stroke-opacity": 0.72,
        class: `graph-edge ${visible ? "" : "dimmed"}`,
      });
      svgEl.appendChild(line);
    }

    // Nodes
    const boxW = 136;
    const boxH = 42;
    for (const node of DATA.secere.nodes) {
      const pos = SVG_POS[node.id];
      if (!pos) continue;
      const color = branchColors[node.branch] || "#666";
      const visible = secBranch === "ALL" || node.branch === secBranch || node.id === "hbv-0202";
      const selected = node.id === selectedNodeId;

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
          "stroke-width": selected ? 3 : 1.8,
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
      formatTierBadge(node.epistemic_tier),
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
          { style: "margin:0;padding-left:1.1rem;font-size:0.86rem" },
          incoming.map((e) =>
            el("li", {
              textContent: `${nodeMap[e.source]?.name || e.source} → (${e.relation})`,
            })
          )
        )
      );
    }

    if (outgoing.length) {
      children.push(el("div", { className: "drawer-section-title", textContent: "Sonraki Halkalar" }));
      children.push(
        el(
          "ul",
          { style: "margin:0;padding-left:1.1rem;font-size:0.86rem" },
          outgoing.map((e) =>
            el("li", {
              textContent: `${nodeMap[e.target]?.name || e.target} (${e.relation})`,
            })
          )
        )
      );
    }

    children.push(buildSourcesBlock(node.sources));
    drawerEl.replaceChildren(...children);
  }

  /* Tab 4: Şiir & Şerh Okuyucu */
  let activePoemId = DATA.siirler.entries[0]?.id;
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
              renderPoemSidebar();
              renderPoemViewer();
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

  function renderPoemViewer() {
    const poem = DATA.siirler.entries.find((p) => p.id === activePoemId);
    if (!poem) return;

    const nodes = [
      el("div", { className: "item-meta" }, [
        formatTierBadge(poem.epistemic_tier),
        el("span", {
          className: "auth-pill",
          textContent: AUTH_LABELS[poem.authenticity_status] || poem.authenticity_status,
        }),
        el("span", { textContent: poem.period }),
      ]),
      el("h2", { textContent: poem.title }),
      el("div", { className: "card-subtitle", textContent: `${poem.meter} · ${poem.central_metaphor}` }),
    ];

    if (poem.stanzas && poem.stanzas.length) {
      nodes.push(
        el(
          "div",
          { className: "stanzas" },
          poem.stanzas.map((stanza) =>
            el(
              "div",
              { className: "stanza" },
              stanza.map((line) => el("div", { textContent: line }))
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
      nodes.push(el("div", { className: "drawer-section-title", textContent: "Sözlükçe" }));
      nodes.push(
        el(
          "div",
          { className: "glossary-grid" },
          poem.glossary.map((g) =>
            el("div", { className: "glossary-card" }, [
              el("strong", { textContent: g.term }),
              el("span", { textContent: g.meaning }),
            ])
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

  /* Initial render */
  renderStats();
  renderKronFilters();
  renderKronList();
  renderDusFilters();
  renderDusGrid();
  renderSecFilters();
  renderLineageSvg();
  const initialNode = DATA.secere.nodes.find((n) => n.id === selectedNodeId);
  if (initialNode) renderNodeDrawer(initialNode);
  renderPoemSidebar();
  renderPoemViewer();
})();
