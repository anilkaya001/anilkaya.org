(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxName) return;
  const { h, s, F, isNum, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, pathOf, rule, fam, toneOf, hue, f1, fade, nextId } = L;

  const cell = (k, text, tone) => h("span", { class: "lx-cell", "data-tone": tone || null }, h("span", null, k), h("b", null, text));
  const signedPts = (v) => (isNum(v) === null ? DASH : F.signed(v * 100, 1));
  const share = (v, dp) => (isNum(v) === null ? DASH : F.pct(v, dp));

  function parts(c) {
    const p = c.parts || {};
    if (c.id === "volatility") return [["vs realised", signedPts(p.prem)], ["Skew", signedPts(p.skew)]];
    if (c.id === "flow") return [["Net delta", isNum(p.nd) === null ? DASH : F.num(p.nd, true)], ["NOPE", isNum(p.nope) === null ? DASH : F.pct(p.nope, 1, true)]];
    if (c.id === "positioning") return [["Float short", share(p.float, 1)], ["Borrow", share(p.borrow, 2)], ["Insiders", isNum(p.insiders) === null ? DASH : F.money(p.insiders, true), toneOf(p.insiders)]];
    if (c.id === "earnings") return [["Priced", isNum(p.priced) === null ? DASH : "\u00b1" + F.pct(p.priced, 1)], ["Typical", isNum(p.realised) === null ? DASH : "\u00b1" + F.pct(p.realised, 1)], ["Beat priced", p.of ? p.beat + " of " + p.of : DASH]];
    if (c.id === "range") return (c.chips || []).map((k) => [k.k, k.text, k.tone]);
    return [];
  }

  const plot = (paint) => { const el = h("div", { class: "lx-plot lx-bleed lx-cardplot" }); stage(el, paint); return el; };
  const text = (svg, x, y, t, cls, anchor) => s("text", { class: cls || "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || "start", text: t }, svg);

  function term(c) {
    const rows = (c.term || []).filter((r) => isNum(r.v) !== null && r.d > 0);
    if (rows.length < 2) return null;
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, "Implied volatility from " + F.pct(rows[0].v, 1) + " at " + rows[0].d + " days to " + F.pct(rows[rows.length - 1].v, 1) + " at " + rows[rows.length - 1].d + " days");
      const vs = rows.map((r) => r.v), lo = Math.min(...vs), hi = Math.max(...vs), l0 = Math.log(rows[0].d), l1 = Math.log(rows[rows.length - 1].d);
      const X = (d) => 14 + (l1 === l0 ? 0.5 : (Math.log(d) - l0) / (l1 - l0)) * (W - 28), Y = (v) => 14 + (hi - v) / ((hi - lo) || 1) * (H - 14 - 24);
      const pts = rows.map((r) => [X(r.d), Y(r.v)]), d = smooth(pts);
      s("path", { d: d + `L${f1(pts[pts.length - 1][0])} ${H - 16}L${f1(pts[0][0])} ${H - 16}Z`, fill: fade(svg, "white", 0.08, 0, nextId("v")) }, svg);
      beam(svg, d, { w: 1.5, k: 0.55 });
      let at = rows[0];
      for (const r of rows) if (Math.abs(r.d - 30) < Math.abs(at.d - 30)) at = r;
      s("path", { class: "lx-hair", d: `M${f1(X(at.d))} ${f1(Y(at.v) + 6)}V${H - 15}` }, svg);
      point(svg, X(at.d), Y(at.v), { r: 2.4, k: 1 });
      text(svg, 14, H - 4, rows[0].d + "d");
      if (at !== rows[0] && at !== rows[rows.length - 1]) text(svg, X(at.d), H - 4, at.d + "d", null, "middle");
      text(svg, W - 14, H - 4, rows[rows.length - 1].d + "d", null, "end");
    });
  }

  function flow(c) {
    const all = c.series ? c.series.p : null, ps = all ? all.map((v, i) => [i, v]).filter((r) => r[1] !== null) : [];
    if (ps.length < 2) return null;
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, "Net premium through the session, ending at " + F.money(c.series.net, true));
      const vs = ps.map((r) => r[1]), hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), n = all.length - 1;
      const X = (i) => i / n * (W - 8), Y = (v) => 8 + (hi - v) / ((hi - lo) || 1) * (H - 8 - 22), zero = Math.round(Y(0)) + 0.5;
      const pts = ps.map((r) => [X(r[0]), Y(r[1])]), d = pathOf(pts), e = pts[pts.length - 1], tone = toneOf(c.series.net);
      for (const [t, a, b] of [["up", 0, zero], ["down", zero, H]]) {
        const cl = L.clip(svg, 0, a, W, b - a);
        const g = fade(svg, t, t === "up" ? 0.26 : 0.03, t === "up" ? 0.03 : 0.26, nextId("f"));
        s("path", { d: d + `L${f1(e[0])} ${zero}L${f1(pts[0][0])} ${zero}Z`, fill: g, "clip-path": cl }, svg);
        beam(svg, d, { tone: t, w: 1.4, k: 0.55, clip: cl });
      }
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, svg);
      point(svg, e[0], e[1], { tone, r: 2.2, k: 1 });
      if (c.series.t0) text(svg, 14, H - 4, c.series.t0);
      if (c.series.t1) text(svg, W - 14, H - 4, c.series.t1, null, "end");
    });
  }

  function shorts(c) {
    const vs = (c.path || []).map((r) => r[1]);
    if (vs.length < 2) return null;
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, "Short volume over " + vs.length + " sessions, ending at " + F.pct(vs[vs.length - 1], 0) + (isNum(c.mean) === null ? "" : " against a mean of " + F.pct(c.mean, 0)));
      const all = isNum(c.mean) === null ? vs : vs.concat(c.mean), lo = Math.min(...all), hi = Math.max(...all);
      const X = (i) => i / (vs.length - 1) * (W - 8), Y = (v) => 8 + (hi - v) / ((hi - lo) || 1) * (H - 8 - 24);
      const pts = vs.map((v, i) => [X(i), Y(v)]);
      if (isNum(c.mean) !== null) { s("path", { class: "lx-ref", d: `M0 ${f1(Y(c.mean))}H${W}` }, svg); text(svg, 14, H - 4, "60-day mean " + F.pct(c.mean, 0)); }
      beam(svg, smooth(pts), { w: 1.4, k: 0.45 });
      const e = pts[pts.length - 1];
      point(svg, e[0], e[1], { r: 2.2, k: 1 });
    });
  }

  function reports(c) {
    const rows = c.bars || [];
    if (!rows.length) return null;
    return plot((el, W, H) => {
      const n = rows.length + (isNum(c.next) === null ? 0 : 1), pitch = (W - 28) / n, bw = Math.min(9, pitch * 0.42), half = Math.min(18, pitch * 0.74) / 2;
      const top = Math.max(0.01, ...rows.map((r) => Math.max(Math.abs(r.mv || 0), r.em || 0)), c.next || 0), y0 = Math.round((H - 18) / 2) + 0.5, per = (y0 - 5) / top;
      const svg = svgIn(el, W, H, "The last " + rows.length + " report moves, signed, inside the move options priced for each");
      s("path", { class: "lx-rule-l", d: `M0 ${y0}H${W}` }, svg);
      const jaw = (x, v, cls) => s("path", { class: cls, d: `M${f1(x - half)} ${f1(y0 - v * per)}H${f1(x + half)}M${f1(x - half)} ${f1(y0 + v * per)}H${f1(x + half)}` }, svg);
      rows.forEach((r, i) => {
        const x = 14 + pitch * (i + 0.5);
        if (r.em !== null) jaw(x, r.em, "lx-rule-r lx-jaw");
        if (r.mv === null) return;
        const tone = toneOf(r.mv), y = y0 - r.mv * per, id = nextId("e"), defs = svg.querySelector("defs") || s("defs", null, svg);
        const lg = s("linearGradient", { id, x1: 0, x2: 0, y1: r.mv > 0 ? 1 : 0, y2: r.mv > 0 ? 0 : 1 }, defs);
        s("stop", { offset: 0, "stop-color": hue(tone), "stop-opacity": 0.08 }, lg);
        s("stop", { offset: 1, "stop-color": hue(tone), "stop-opacity": 0.6 }, lg);
        s("rect", { x: f1(x - bw / 2), y: f1(Math.min(y, y0)), width: f1(bw), height: f1(Math.max(1, Math.abs(y - y0))), fill: `url(#${id})` }, svg);
        beam(svg, `M${f1(x - bw / 2)} ${f1(y)}H${f1(x + bw / 2)}`, { tone, w: 1.6, k: r.em !== null && Math.abs(r.mv) > r.em ? 1 : 0.45, cap: "butt" });
      });
      if (isNum(c.next) !== null) { const x = 14 + pitch * (rows.length + 0.5); beam(svg, `M${f1(x - half)} ${f1(y0 - c.next * per)}H${f1(x + half)}M${f1(x - half)} ${f1(y0 + c.next * per)}H${f1(x + half)}`, { tone: "amber", w: 1.4, k: 0.8, cap: "butt" }); }
      text(svg, 14, H - 4, "Last " + rows.length + " reports");
      if (isNum(c.next) !== null) text(svg, W - 14, H - 4, "Next", null, "end");
    });
  }

  function range(c) {
    const cs = (c.closes || []).filter((v) => isNum(v) !== null);
    if (cs.length < 20 || c.pos === null) return null;
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, "Daily closes over a year between " + F.px(c.lo) + " and " + F.px(c.hi));
      const lo = Math.min(...cs), hi = Math.max(...cs), X = (i) => i / (cs.length - 1) * (W - 8), Y = (v) => 16 + (hi - v) / ((hi - lo) || 1) * (H - 16 - 18);
      const pts = cs.map((v, i) => [X(i), Y(v)]), d = pathOf(pts), e = pts[pts.length - 1];
      s("path", { class: "lx-ref", d: `M0 ${f1(Y(hi))}H${W}M0 ${f1(Y(lo))}H${W}` }, svg);
      s("path", { d: d + `L${f1(e[0])} ${H}L0 ${H}Z`, fill: fade(svg, "white", 0.09, 0, nextId("r")) }, svg);
      beam(svg, d, { w: 1.3, k: 0.45 });
      point(svg, e[0], e[1], { r: 2.2, k: 1 });
      text(svg, 14, Y(hi) - 5, F.px(c.hi));
      text(svg, 14, Y(lo) + 13, F.px(c.lo));
    });
  }

  function card(c) {
    if (c.missing) return { body: null, parts: null };
    const body = c.id === "signal" ? fam(c.rows.map((r) => ({ k: r.k, v: r.v, signed: r.signed, text: r.text })), "Score families")
      : c.id === "volatility" ? term(c) : c.id === "flow" ? flow(c) : c.id === "positioning" ? shorts(c) : c.id === "earnings" ? reports(c) : range(c);
    const cells = parts(c);
    return { body, parts: cells.length ? h("div", { class: "lx-cells", "aria-hidden": "true" }, cells.map((x) => cell(...x))) : null };
  }

  function readings(host, v) {
    const by = new Map([...host.querySelectorAll(".ui-gchip")].map((n) => [((n.querySelector(".ui-chip-l") || n).textContent || "").trim(), n]));
    const add = (key, o) => {
      const n = by.get(key);
      if (!n || isNum(o.v) === null) return;
      const d = h("span", { class: "lx-plot ft-read-i", "aria-hidden": "true" });
      n.append(d);
      rule(d, o);
    };
    add("Score", { lo: -100, hi: 100, v: v.score, from: 0, tone: toneOf(v.score), k: 0.3 + 0.7 * Math.abs(v.score || 0) / 100, ticks: 20, major: 10, tall: 13 });
    add("Conviction", { lo: 0, hi: 100, v: v.conviction, from: 0, tone: "white", k: 0.6, ticks: 20, major: 10, tall: 13 });
    add("IV rank", { lo: 0, hi: 100, v: v.ivRank, from: 0, tone: "ice", k: 0.6, ticks: 20, major: 10, tall: 13 });
  }

  function cited(list) {
    const rows = list.map((c, i) => ({ c, n: i + 1 })).filter(({ c }) => c.untrusted !== true && String(c.display).length < 30);
    return h("div", { class: "ln-cited" }, h("span", { class: "lx-lead-k" }, "What it cites"),
      h("ul", { "aria-label": "Figures the reading cites" }, rows.map(({ c, n }) => h("li", { title: c.asOf ? "As of " + F.time(c.asOf) : "No source time" }, h("i", null, String(n)), h("span", null, c.label), h("b", null, /^20\d\d-\d\d-\d\d$/.test(c.display) ? F.day(c.display) : c.display)))));
  }

  const chips = document.getElementById("ftChips"), inner = chips && chips.closest(".ft-hero-in");
  if (inner) inner.append(chips);
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxName: Object.freeze({ card, readings, cited }) }));
})();
