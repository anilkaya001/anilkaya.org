(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxBoard) return;
  const { h, s, F, isNum, DASH, fmtSigned } = UI;
  const { smooth, halo, rule, emission, toneOf, hue, hot, clamp, f1 } = L;
  const CODE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const DRIVERS = [["F", "Flow", true], ["P", "Positioning", true], ["D", "Path", true], ["O", "Quality", false], ["V", "Volatility", false]];

  function unpack(text) {
    if (typeof text !== "string" || text.length < 4 || text.length % 2) return null;
    const out = [];
    for (let i = 0; i < text.length; i += 2) {
      const a = CODE.indexOf(text[i]), b = CODE.indexOf(text[i + 1]);
      if (a < 0 || b < 0) return null;
      out.push((a * 64 + b) / 4095);
    }
    return out;
  }

  const box = (w, hh, cls) => s("svg", { class: cls, width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, "aria-hidden": "true", focusable: "false" });

  function closesCell(row) {
    const v = unpack(row.spark);
    if (!v) return h("span", { class: "bd-dash", title: "No closes on this row" }, DASH);
    const W = 96, H = 20, svg = box(W, H, "bd-cl"), pts = v.map((q, i) => [1 + i / (v.length - 1) * (W - 8), 3 + (1 - q) * (H - 6)]), d = smooth(pts), e = pts[pts.length - 1], tone = toneOf(isNum(row.chg));
    halo(svg, d, { tone: "white", w: 1.1, k: 0.25 });
    s("path", { d, fill: "none", stroke: hot("white"), "stroke-width": 1.1, "stroke-linejoin": "round" }, svg);
    s("circle", { class: "lx-halo", cx: f1(e[0]), cy: f1(e[1]), r: 4, fill: hue(tone), "fill-opacity": 0.22 }, svg);
    s("circle", { cx: f1(e[0]), cy: f1(e[1]), r: 1.8, fill: hot(tone) }, svg);
    return h("span", { class: "bd-cl-w", title: v.length + " sessions to the ranking close, high to low" }, svg);
  }

  function driverCell(row) {
    const fam = row.fam && typeof row.fam === "object" ? row.fam : null;
    if (!fam) return h("span", { class: "bd-dash", title: "No breakdown on this row" }, DASH);
    const W = 70, H = 26, svg = box(W, H, "bd-drv"), mid = 13, said = [];
    s("path", { class: "lx-rule-l", d: `M0 ${mid + 0.5}H${W}` }, svg);
    DRIVERS.forEach(([k, name, signed], i) => {
      const v = isNum(fam[k]), x = 7 + i * 14;
      said.push(name + " " + (v === null ? "not scored" : signed ? fmtSigned(v) : String(v)));
      if (v === null) { s("circle", { cx: x, cy: mid + 0.5, r: 1.2, fill: hue("flat") }, svg); return; }
      const m = clamp(Math.abs(v) / 100, 0, 1), tall = Math.max(1, m * 11.5), up = !signed || v >= 0, tone = signed ? toneOf(v) : "white", y = up ? mid - tall : mid + 1;
      s("rect", { class: "lx-halo", x: x - 4, y: f1(y - 1.5), width: 8, height: f1(tall + 3), rx: 3, fill: hue(tone), "fill-opacity": (0.05 + 0.15 * m).toFixed(3) }, svg);
      s("rect", { x: x - 1.5, y: f1(y), width: 3, height: f1(tall), fill: m > 0.6 ? hot(tone) : hue(tone), "fill-opacity": (0.45 + 0.55 * m).toFixed(2) }, svg);
    });
    return h("span", { class: "bd-drv-w", role: "img", "aria-label": said.join(", "), title: said.join(", ") }, svg);
  }

  function scoreCell(row) {
    const n = isNum(row.s), w = n === null ? 0 : clamp(Math.abs(n) / 100, 0, 1);
    return h("span", { class: "bd-sc", "data-tone": toneOf(n) }, h("b", null, n === null ? DASH : fmtSigned(n)), h("i", { "aria-hidden": "true" }, h("em", { style: { "--w": w.toFixed(3) } })));
  }

  const rangeCell = (row) => {
    const v = isNum(row.w52);
    if (v === null) return h("span", { class: "bd-dash", title: "No 52-week range on this row" }, DASH);
    const W = 54, svg = box(W, 12, "bd-rg"), x = f1(1.5 + clamp(v, 0, 1) * (W - 3));
    s("path", { class: "lx-rule-l", d: `M0 9.5H${W}M0.5 6V9M${W - 0.5} 6V9M${W / 2} 7V9` }, svg);
    s("path", { d: `M${x} 1V9.5`, stroke: hot("white"), "stroke-width": 1.8, fill: "none" }, svg);
    s("path", { class: "lx-halo", d: `M${x} 1V9.5`, stroke: hue("white"), "stroke-width": 6, "stroke-opacity": 0.16, fill: "none" }, svg);
    return h("span", { role: "img", "aria-label": F.pct(v, 0) + " of the 52-week range", title: F.pct(v, 0) + " of the way from the 52-week low to the high" }, svg);
  };

  function moveCell(row, top, horizon) {
    const m = isNum(row.hm), r = isNum(row.hr);
    if (m === null) return h("span", { class: "bd-dash", title: "No usable 30-day implied volatility for this name" }, "\u00b1" + DASH);
    const W = 46, svg = box(W, 12, "bd-ap"), mid = W / 2, x = (q) => clamp(q / top, 0.03, 1) * (mid - 1);
    if (r !== null) s("rect", { x: f1(mid - x(r)), y: 4.5, width: f1(2 * x(r)), height: 3, fill: hue("flat"), "fill-opacity": 0.8 }, svg);
    s("path", { d: `M${f1(mid - x(m) + 2.5)} 1.5h-2.5v9h2.5M${f1(mid + x(m) - 2.5)} 1.5h2.5v9h-2.5`, fill: "none", stroke: hot("white"), "stroke-width": 1.2 }, svg);
    return h("span", { class: "bd-mv", title: "Options imply " + F.pct(m, 1) + " either way over " + (horizon || 10) + " sessions" + (r === null ? "" : "; the realised range scales to " + F.pct(r, 1)) + ". A priced range, not a forecast." }, svg, h("span", null, "\u00b1" + F.pct(m, 1)));
  }

  function columns(base, kit) {
    const of = (key) => base.find((c) => c.key === key), top = () => Math.max(0.02, ...kit.rows().map((r) => Math.max(isNum(r.hm) || 0, isNum(r.hr) || 0)));
    return [
      of("r"), of("t"),
      { ...of("s"), cell: scoreCell },
      { key: "drv", label: "F P D O V", title: "What drives the score: flow, positioning, path, quality, volatility", cell: driverCell },
      { ...of("cnv"), cell: (row) => { const n = isNum(row.cnv); return h("span", { class: "bd-n", title: kit.convictionTitle(row) || null, style: n === null ? null : { "--k": clamp(0.42 + (n - 50) / 80, 0.42, 1).toFixed(2) } }, n === null ? DASH : String(Math.round(n))); } },
      { key: "cls", label: "42 sessions", title: "Closes to the ranking session", cell: closesCell },
      { ...of("px"), title: "Last price", sort: null, cell: (row) => h("span", { class: "bd-px" + (row.__live ? " is-live" : "") }, F.px(isNum(row.px), 2)) },
      { key: "chg", label: "Day", title: "Change today", sort: { first: "desc", get: (row) => isNum(row.chg) }, cell: (row) => h("span", { class: "bd-chg", "data-tone": toneOf(isNum(row.chg)) }, F.pct(isNum(row.chg), 2, true)) },
      { key: "rng", label: "52 weeks", title: "Position in the 52-week range", sort: { first: "desc", get: (row) => isNum(row.w52) }, cell: rangeCell },
      of("netPrem"),
      { ...of("hm"), label: "Implied", cell: (row) => moveCell(row, top(), kit.horizon()) },
      of("g"), of("ivr"), of("vrpP"), of("siP"),
      { key: "ed", label: "Reports", title: "Next earnings date", sort: { first: "asc", get: (row) => isNum(row.edte) }, cell: (row) => (row.ed ? h("span", { class: "bd-n bd-ed", "data-near": isNum(row.edte) !== null && row.edte <= 20 ? "" : null, title: "Reports in " + row.edte + " days" }, F.day(row.ed)) : h("span", { class: "bd-dash", title: "No dated report" }, DASH)) },
      of("idea"),
    ].filter(Boolean);
  }

  function dials(hero, o) {
    const chips = [...hero.querySelectorAll(".ui-gchip")];
    const side = o.side === "short" ? -1 : 1, scores = o.rows.map((r) => isNum(r.s)).filter((v) => v !== null);
    const add = (i, sub, draw) => {
      const chip = chips[i];
      if (!chip) return;
      const el = h("span", { class: "lx-plot bd-dial" });
      chip.append(h("span", { class: "bd-sub" }, sub), el);
      draw(el);
    };
    if (o.scored) add(0, "of " + o.scored + " scored", (el) => rule(el, { lo: 0, hi: o.scored, v: o.cleared, from: 0, tone: "white", k: 0.7, ticks: 40, major: 20, tall: 13, label: o.cleared + " of " + o.scored + " scored names cleared the band" }));
    if (o.fresh !== null) add(1, "of " + o.rows.length + " shown", (el) => rule(el, { lo: 0, hi: o.rows.length, v: o.fresh, from: 0, tone: "ice", k: 0.7, ticks: 40, major: 20, tall: 13, label: o.fresh + " of " + o.rows.length + " are new" }));
    add(2, "every name, 0 to " + (side < 0 ? "\u2212100" : "+100"), (el) => emission(el, scores.map(Math.abs), { lo: 0, hi: 100, v: o.median === null ? null : Math.abs(o.median), tone: side < 0 ? "down" : "up", mark: side < 0 ? "down" : "up", label: "Every score on this board, the median marked" }));
    if (o.gross) add(3, F.pct(o.net / o.gross, 0, true) + " of gross", (el) => rule(el, { lo: -1, hi: 1, v: o.net / o.gross, from: 0, tone: toneOf(o.net), k: 0.8, ticks: 40, major: 20, tall: 13, label: "Net premium over gross premium" }));
    if (o.known) add(4, "of " + o.known, (el) => rule(el, { lo: 0, hi: o.known, v: o.shortG, from: 0, tone: "amber", k: 0.7, ticks: 40, major: 20, tall: 13, label: o.shortG + " of " + o.known + " names short gamma" }));
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxBoard: Object.freeze({ columns, dials, unpack }) }));
})();
