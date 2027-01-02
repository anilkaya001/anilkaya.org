(() => {
  "use strict";

  const U = window.FlowsUI, B = U && U.bench, V = U && U.events;
  if (!B || !V) return;
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { put, why, box, cell } = T, { $, known, headScale } = B, { beam, point, f1, clamp } = L, K = V.kit;
  const S = V.state(), MID = " \u00b7 ", BLANK = "\u2060";
  const few = () => (S.risk ? "Fewer than " + K.ENOUGH + " past reports with both moves" : "The past reports were not read");

  const whenSaid = (r) => (r.at ? "at " + F.time(r.at) : r.when === "premarket" ? "before the open" : r.when === "postmarket" ? "after the close" : "time not stated");
  const whenShort = (r) => (r.at ? F.time(r.at, false) : K.WHEN[r.when] || null);
  const enough = (r) => known(r.hist.meanLog) && r.hist.n >= K.ENOUGH;
  const mean = (r) => (enough(r) ? Math.exp(r.hist.meanLog) : null);
  const beat = (r) => (known(r.hist.beat) && r.hist.n >= K.ENOUGH ? Math.round(r.hist.beat * r.hist.n) : null);
  const beatSaid = (r) => (known(r.hist.beatLo) && known(r.hist.beatHi) ? beat(r) + " of " + r.hist.n + " moved more than implied; 95% interval " + F.pct(r.hist.beatLo, 0) + " to " + F.pct(r.hist.beatHi, 0) : null);
  const ofIt = (v) => F.px(v, 2) + "\u00d7";
  const hostOf = (id) => { const n = $(id); if (n) B.present(n); return n; };

  function ratioScale(rows) {
    const own = rows.filter(enough), lo = Math.min(0.5, ...own.map((r) => Math.exp(r.hist.lo))), hi = Math.max(1.6, ...own.map((r) => Math.exp(r.hist.hi)));
    const a = Math.log(Math.max(0.08, lo * 0.96)), b = Math.log(Math.min(6, hi * 1.06));
    return { key: f1(a * 100) + "," + f1(b * 100), x: (w) => (q) => 2 + (clamp(Math.log(q), a, b) - a) / (b - a) * (w - 4), at: [0.125, 0.25, 0.5, 1, 2, 4].filter((q) => Math.log(q) > a && Math.log(q) < b) };
  }

  const pooled = () => { const p = S.risk && S.risk.risk && S.risk.risk.pooled; return p && known(p.meanLog) && p.n >= 5 ? { mean: Math.exp(p.meanLog), lo: Math.exp(p.lo), hi: Math.exp(p.hi), n: p.n } : null; };
  let scale = null, one = null, reports = null, sheetOne = null;

  const forest = (o) => ({
    k: "q", t: "Moved over implied", min: 110, w: "minmax(110px, 1fr)", ...o,
    f(n, r, c) {
      const ok = enough(r), p = pooled();
      why(n, ok ? "Past moves averaged " + ofIt(mean(r)) + " of implied, 95% interval " + F.px(Math.exp(r.hist.lo), 2) + " to " + F.px(Math.exp(r.hist.hi), 2) : few());
      box(n, c.w, c.h, [c.w, c.h, scale.key, r.hist.meanLog, r.hist.lo, r.hist.hi, p && p.mean].join("|"), (svg) => {
        const X = scale.x(c.w), y = Math.round(c.h / 2) + 0.5;
        if (p) s("rect", { class: "ev-col", x: f1(X(p.lo)), y: 0, width: f1(X(p.hi) - X(p.lo)), height: c.h }, svg);
        s("path", { class: "ev-one", d: `M${Math.round(X(1)) + 0.5} 0V${c.h}` }, svg);
        if (!ok) return;
        s("path", { class: "ev-stem", d: `M${f1(X(Math.exp(r.hist.lo)))} ${y}H${f1(X(Math.exp(r.hist.hi)))}` }, svg);
        point(svg, X(mean(r)), y, { tone: "white", r: 2.4, k: r.hist.verdict === "rich" || r.hist.verdict === "cheap" ? 0.9 : 0.1 });
      });
    },
  });

  const nameOf = (o) => cell.name(o);
  const reportSaid = (r) => r.t + ", " + B.dated(r.d) + " " + whenSaid(r) + ", " + (r.priced === null ? "no move priced" : "priced " + K.both(r.priced, 1)) + (mean(r) === null ? "" : ", past moves " + ofIt(mean(r)) + " of implied");
  const byDate = (r) => r.d + (r.when === "premarket" ? "a" : r.when === "postmarket" ? "c" : "b");
  const reportCols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    { ...B.under({ min: w < 320 ? 82 : 100 }), lo: 78 },
    { k: "d", t: "Reports", min: 48, lo: 44, f: B.stacked((r) => ({ a: F.day(r.d), b: whenShort(r) || "" })) },
    K.reportCell({ min: 70, lo: 48, w: "minmax(70px, 0.6fr)", t: "Last 12" }),
    { k: "p", t: "Of implied", min: 72, lo: 66, f: B.stacked((r) => ({ a: mean(r) === null ? null : ofIt(mean(r)), b: r.priced === null ? "" : K.both(r.priced, 1) + " now" })) },
  ] : [
    nameOf({ min: w < 560 ? 64 : w < 700 ? 140 : 172, fr: 1, firm: w >= 560 }),
    { k: "d", t: "Reports", l: true, min: 42, by: byDate, first: "asc", f: (n, r) => put(n, F.day(r.d)) },
    { k: "h", t: "When", l: true, min: 34, f: (n, r) => { put(n, whenShort(r)); why(n, whenSaid(r)[0].toUpperCase() + whenSaid(r).slice(1)); } },
    { k: "p", t: "Priced", min: 48, by: (r) => r.priced, f: (n, r) => { put(n, r.priced === null ? null : K.both(r.priced, 1)); why(n, K.reportSaid(r)); } },
    K.reportCell({ min: 120, w: "minmax(120px, 1.25fr)", t: "Its last 12 moves" }),
    { k: "b", t: "Beat implied", said: "Past reports that moved more than was implied", min: 66, p: 1, by: (r) => (beat(r) === null ? null : r.hist.beat), f: (n, r) => { put(n, beat(r) === null ? null : beat(r) + " of " + r.hist.n); why(n, beat(r) === null ? few() : beatSaid(r)); } },
    forest({ min: 110, p: 2 }),
    { k: "a", t: "Of implied", said: "Past moves over what was implied, averaged", min: 52, by: mean, first: "asc", f: (n, r) => { put(n, mean(r) === null ? null : ofIt(mean(r))); why(n, mean(r) === null ? few() : null); } },
    { k: "m", t: "Median", said: "The median past report move", min: 46, p: 3, by: (r) => r.past, f: (n, r) => put(n, r.past === null ? null : K.both(r.past, 1)) },
    { k: "v", t: "IV rank", said: "Implied volatility within its past year", min: 44, p: 4, by: (r) => r.raw.ivr, f: (n, r) => put(n, known(r.raw.ivr) ? F.int(r.raw.ivr * 100) : null) },
    { k: "f", t: "Call tilt", said: "Bullish less bearish premium, a share of both", min: 48, p: 5, by: (r) => r.raw.pt, f: (n, r) => put(n, known(r.raw.pt) ? F.pct(r.raw.pt, 0, true) : null, L.toneOf(r.raw.pt)) },
    { k: "s", t: "Score", min: 40, p: 6, by: (r) => r.raw.s, f: (n, r) => { put(n, known(r.raw.s) ? U.fmtSigned(Math.round(r.raw.s)) : null, L.toneOf(r.raw.s)); why(n, known(r.raw.s) ? null : "Not on a board tonight"); } },
  ]);

  function drawPast(r) {
    const ev = ((r.risk && r.risk.ev) || []).filter((e) => known(e[2])).slice(0, 12).reverse();
    return (el, W, H) => {
      el.evAt = null;
      const svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), gl = 34, foot = 46, n = ev.length + 1, col = (W - gl) / n, X = (i) => gl + (i + 0.5) * col;
      const reach = Math.max(0.02, r.priced || 0, ...ev.map((e) => e[1] || 0)), up = Math.max(reach, ...ev.map((e) => e[2])) * 1.05, dn = Math.max(reach, ...ev.map((e) => -e[2])) * 1.05, Y = (v) => 18 + (up - v) / (up + dn) * (H - foot - 18), mid = Math.round(Y(0)) + 0.5, bar = clamp(col * 0.42, 7, 26);
      const t = B.ticks(-dn, up, clamp(Math.round(H / 70), 3, 7));
      for (const q of t.at) {
        const y = Math.round(Y(q)) + 0.5;
        s("path", { class: q ? "lx-hair" : "lx-rule-l", d: `M${gl} ${y}H${W}` }, g);
        s("text", { class: "lx-tx-3", x: 0, y: y + 4, text: q ? F.pct(q, t.by < 0.01 ? 1 : 0, true) : "0" }, g);
      }
      s("text", { class: "lx-tx-3", x: 0, y: H - 4, text: col < 34 ? "EPS %" : "EPS" }, g);
      ev.forEach((e, i) => {
        const x = X(i), im = e[1], v = e[2], tone = L.toneOf(v), out = known(im) && Math.abs(v) > im;
        if (i && e[0].slice(0, 4) !== ev[i - 1][0].slice(0, 4)) { s("path", { class: "lx-hair", d: `M${Math.round(x - col / 2) + 0.5} 8V${H - foot + 4}` }, g); s("text", { class: "lx-tx-3", x: f1(x - col / 2 + 4), y: 10, text: e[0].slice(0, 4) }, g); }
        if (known(im) && im > 0) {
          s("rect", { class: "ev-col", x: f1(x - bar / 2), y: f1(Y(im)), width: f1(bar), height: f1(Y(-im) - Y(im)) }, g);
          s("path", { class: "lx-rule-r", d: `M${f1(x - bar / 2)} ${f1(Y(im))}h${f1(bar)}M${f1(x - bar / 2)} ${f1(Y(-im))}h${f1(bar)}` }, g);
        }
        beam(g, `M${f1(x)} ${mid}V${f1(Y(v))}`, { tone, w: 1.8, k: out ? 0.5 : 0, cap: "butt" });
        point(g, x, Y(v), { tone, r: 2.8, k: out ? 1 : 0.15 });
        s("text", { class: "lx-tx-3", x: f1(x), y: H - 32, "text-anchor": "middle", text: F.day(e[0]).split(" ")[0] }, g);
        s("text", { class: "lx-tx-3", x: f1(x), y: H - 20, "text-anchor": "middle", text: String(+e[0].slice(8)) }, g);
        s("text", { class: "lx-tx-2", x: f1(x), y: H - 4, "text-anchor": "middle", text: known(e[3]) ? (Math.abs(e[3]) >= 9.995 ? ">9\u00d7" : F.pct(e[3], 0, true).replace(/%$/, col < 34 ? "" : "%")) : U.DASH }, g);
      });
      const x = X(n - 1);
      s("path", { class: "lx-hair", d: `M${Math.round(x - col / 2) + 0.5} 8V${H - foot + 4}` }, g);
      if (r.priced !== null) {
        s("path", { d: `M${f1(x - bar / 2)} ${f1(Y(r.priced))}h${f1(bar)}V${f1(Y(-r.priced))}h${f1(-bar)}Z`, fill: L.fade(svg, "white", 0.2, 0.05, L.nextId("ev")) }, g);
        for (const q of [1, -1]) beam(g, `M${f1(x - bar / 2)} ${f1(Y(q * r.priced))}h${f1(bar)}`, { tone: "white", w: 1.6, k: 0.8, cap: "butt" });
        s("text", { class: "bx-n1", x: W, y: f1(Math.max(12, Y(r.priced) - 7)), "text-anchor": "end", text: K.both(r.priced, 1) }, g);
      } else s("text", { class: "lx-tx-3", x: f1(x), y: f1(mid - 8), "text-anchor": "middle", text: U.DASH }, g);
      s("text", { class: "lx-tx-1", x: f1(x), y: H - 32, "text-anchor": "middle", text: F.day(r.d).split(" ")[0] }, g);
      s("text", { class: "lx-tx-1", x: f1(x), y: H - 20, "text-anchor": "middle", text: String(+r.d.slice(8)) }, g);
      const cross = s("g", { "aria-hidden": "true" }, svg);
      el.evAt = {
        keys: ev.map((q) => q[0]).concat(r.d), n, near: (px) => clamp(Math.floor((px - gl) / col), 0, n - 1),
        at(i) {
          cross.replaceChildren();
          const read = el.evRead;
          if (i === null) { B.read(read, null); return null; }
          s("rect", { class: "ev-over", x: f1(X(i) - col / 2), y: 0, width: f1(col), height: H }, cross);
          const e = ev[i], text = e ? F.day(e[0]) + " " + e[0].slice(0, 4) + ": moved " + F.pct(e[2], 1, true) + (known(e[1]) ? " on " + K.both(e[1], 1) + " implied" : "") : F.day(r.d) + ": " + (r.priced === null ? "not priced yet" : "priced " + K.both(r.priced, 1));
          B.read(read, text);
          return text;
        },
      };
    };
  }

  function factsOf(r) {
    const u = r.risk && r.risk.sur;
    return [
      { k: "Priced", v: r.priced === null ? null : K.both(r.priced, 1), why: r.priced === null ? "No surface of its own tonight" : r.from === "own" ? "One standard deviation, from its own surface" : "The feed's expected move" },
      { k: "Median past move", v: r.past === null ? null : K.both(r.past, 1), why: r.past === null ? few() : null },
      { k: "Beat implied", v: beat(r) === null ? null : beat(r) + " of " + r.hist.n, why: beat(r) === null ? few() : beatSaid(r) },
      { k: "Of implied", v: mean(r) === null ? null : ofIt(mean(r)), why: mean(r) === null ? few() : "95% interval " + F.px(Math.exp(r.hist.lo), 2) + " to " + F.px(Math.exp(r.hist.hi), 2) },
      { k: "Now inside", v: r.inside === null ? null : r.inside + " of " + r.moves.length, why: r.inside === null ? "Needs a priced move and " + K.ENOUGH + " past ones" : "Past moves inside the move priced now" },
      { k: "Moved with EPS", v: u && u.n ? u.with + " of " + u.n : null, why: "Reports whose move had the sign of the EPS surprise" },
    ];
  }

  function onePane(host, readNode, tall) {
    const plot = h("div", { class: "lx-plot bx-fill" }), facts = h("div", { class: "bx-facts ev-facts" }), gap = h("div");
    host.append(gap, plot, facts);
    if (tall) plot.classList.add("is-tall");
    plot.evRead = readNode;
    B.scrub(plot, { label: "Past reports", keys: () => (plot.evAt ? plot.evAt.keys : []), count: () => (plot.evAt ? plot.evAt.n : 0), near: (x) => (plot.evAt ? plot.evAt.near(x) : null), at: (i) => (plot.evAt ? plot.evAt.at(i) : null) });
    return {
      set(r) {
        const none = !((r.risk && r.risk.ev) || []).some((e) => known(e[2]));
        plot.hidden = none;
        if (none) B.absent(gap, S.risk ? "No past report is stored for this name." : "The past reports were not read."); else gap.replaceChildren();
        plot.setAttribute("aria-label", reportSaid(r) + ". Arrow keys read each past report.");
        L.stage(plot, drawPast(r));
        L.facts(facts, factsOf(r));
      },
    };
  }

  const linkTo = (r) => h("a", { class: "ui-more", href: "/flows/ticker/?t=" + encodeURIComponent(r.t) }, "Open " + r.t);
  const oneMeta = (r) => B.dated(r.d) + ", " + whenSaid(r);
  function openOne(r) {
    B.sheet(r.t, oneMeta(r), (body) => { const note = h("p", { class: "lx-meta ev-read" }, BLANK); body.append(note); sheetOne = onePane(body, note, true); sheetOne.set(r); body.append(h("p", { class: "bx-foot" }, linkTo(r))); });
  }

  function paintOne() {
    const host = hostOf("evOneB"), r = S.model.reports.find((x) => x.t === S.one);
    if (!host || !r) return;
    if (!one) { one = onePane(host, $("evOneM"), false); one.go = $("evOne").querySelector(".ui-mod-h"); }
    $("evOneT").textContent = r.t + (host.clientWidth < 420 ? "" : ", report by report");
    B.rest($("evOneM"), oneMeta(r));
    const had = one.go.querySelector("a.ui-more");
    if (had) had.remove();
    one.go.append(linkTo(r));
    one.set(r);
  }

  function paintReports() {
    const M = S.model, rows = M.reports, host = hostOf("evRepB"), p = pooled();
    if (!rows.length) { B.absent(host, "No screened name reports in the window."); B.absent(hostOf("evOneB"), "Nothing to show without a report."); return; }
    scale = ratioScale(rows);
    if (!S.own || !rows.some((r) => r.t === S.one)) { const to = K.tabs.param("t"); S.one = (rows.find((r) => r.t === to) || rows.find((r) => r.priced !== null && r.moves.length) || rows.find((r) => r.moves.length) || rows[0]).t; }
    if (!reports) {
      const all = B.more("All", () => B.sheet("Reports", "through " + F.day(S.events.through), (body) => T.table(body, { label: "Reports", key: (r) => r.key, scroll: true, sorts: true, cols: reportCols, said: reportSaid, href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t), fit: () => axis(body) }).set(S.model.reports)), "Every report");
      const axis = (at) => headScale(at, "q", scale.key, (svg, w) => { const X = scale.x(w); let end = -9; for (const q of scale.at) { const x = X(q), half = String(q).length * 2.9; if (q !== 1 && (x - half < end || Math.abs(x - X(1)) < half + 10)) continue; end = x + half + 5; s("text", { class: q === 1 ? "lx-tx-1" : "lx-tx-3", x: f1(clamp(x, half, w - half)), y: 11, "text-anchor": "middle", text: String(q) + (q === 1 ? "\u00d7" : "") }, svg); } });
      reports = T.table(host, {
        label: "Reports", key: (r) => r.key, sorts: true, get scroll() { return B.flow(); }, get most() { return B.few(); }, get fill() { return B.flow() ? null : [24, 34]; }, cols: reportCols, said: reportSaid, on: (r) => !B.flow() && r.t === S.one,
        href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t),
        pick(r, e) { if (e.metaKey || e.ctrlKey || e.shiftKey) return false; if (B.flow()) openOne(r); else { S.own = true; S.one = r.t; K.tabs.set("t", r.t); reports.paint(); paintOne(); U.announce(reportSaid(r)); } return true; },
        fit: (shown, n) => { B.hang($("evRep"), all); all.hidden = shown >= n && B.flow(); all.textContent = shown < n ? "+" + (n - shown) + " more" : "All"; axis(host); },
      });
    }
    reports.set(rows);
    B.rest($("evRepM"), "through " + F.day(S.events.through) + (p && !B.flow() ? MID + "shaded: all " + p.n + " names, " + F.px(p.lo, 2) + " to " + F.px(p.hi, 2) + " of implied" : ""));
    paintOne();
  }

  function reacted() {
    const E = S.events, q = (E.earningsCalendar && E.earningsCalendar.reaction) || {}, days = new Map(((E.recent && E.recent.rows) || []).map((r) => [r[0], r[2]]));
    return ((q && q.rows) || []).filter((r) => known(r[1])).map(([t, v, im, ratio]) => ({ t, v, im: known(im) && im > 0 ? im : null, ratio: known(ratio) ? ratio : null, sig: days.get(t) ?? null })).sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1));
  }

  function hill(svg, g, xs, o) {
    if (xs.length < 40) return;
    const wide = 2.4 * o.cell, k = o.cell / (wide * Math.sqrt(2 * Math.PI)), n = Math.round((o.x1 - o.x0) / (o.cell / 2)), pts = [];
    for (let i = 0; i <= n; i++) {
      const x = o.x0 + (o.x1 - o.x0) * i / n;
      let v = 0;
      for (const u of xs) for (const q of u - o.x0 < 3 * wide ? [x - u, x + u - 2 * o.x0] : [x - u]) v += Math.exp(-q * q / (2 * wide * wide));
      pts.push([x, o.base - v * k * o.step]);
    }
    const d = L.smooth(pts);
    s("path", { d: d + `L${f1(o.x1)} ${f1(o.base)}L${f1(o.x0)} ${f1(o.base)}Z`, fill: L.fade(svg, "white", 0.1, 0.01, L.nextId("h")) }, g);
    beam(g, d, { tone: "white", w: 1.2, k: 0.35, a: 0.55 });
  }
  function drawPile(rows, past) {
    return (el, W, H) => {
      const svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), slim = W < 560, big = W > 1500, own = rows.filter((r) => r.ratio !== null), lo = 0.1, a = Math.log(lo), b = Math.log(Math.max(2.2, ...past, ...own.map((r) => r.ratio)) * 1.08);
      const bars = clamp(past.length / 3.8, slim ? 24 : 44, slim ? 42 : 112), cell = clamp((W - 16) / bars, 6, 26), under = past.filter((q) => q < lo).length, block = clamp(Math.ceil(under / 6), 0, 6), pad = block ? (block + 0.5) * cell + 8 : 0;
      const X = (q) => (q < lo && block ? 8 + block * cell / 2 : 8 + pad + (Math.log(Math.max(q, lo)) - a) / (b - a) * (W - 16 - pad)), one = X(1), lines = 5, low = 16 + lines * (big ? 15 : 13), axis = H - 18 - low, bins = new Map();
      if (axis < 90) return;
      for (const q of past) if (q >= lo) { const k = Math.floor((X(q) - one) / cell); bins.set(k, (bins.get(k) || 0) + 1); }
      const most = Math.max(1, Math.ceil(under / (block || 1)), ...bins.values()), head = 44, step = Math.min(cell, (axis - 6 - head) / most), r = Math.min(cell, step) * (big ? 0.29 : 0.34), mid = L.median(past);
      for (const q of [lo, 0.25, 0.5, 2, 4]) if (Math.log(q) < b) {
        const x = q === lo ? Math.max(14, 8 + block * cell / 2) : clamp(X(q), 14, W - 14);
        if (q > lo || block) s("path", { class: "lx-hair", d: `M${Math.round(q > lo ? X(q) : 12 + block * cell) + 0.5} ${head}V${H - 16}` }, g);
        s("text", { class: "lx-tx-3", x: f1(x), y: H - 4, "text-anchor": "middle", text: (q === lo ? "<" : "") + q + "\u00d7" }, g);
      }
      hill(svg, g, past.filter((q) => q >= lo).map(X), { x0: X(lo), x1: W - 8, cell, step, base: axis - 6 });
      for (let i = 0; i < under; i++) s("circle", { class: "ev-dot", cx: f1(8 + (i % block + 0.5) * cell), cy: f1(axis - 6 - (Math.floor(i / block) + 0.5) * step), r: f1(r) }, g);
      for (const [k, n] of bins) for (let i = 0; i < n; i++) s("circle", { class: k < 0 ? "ev-dot" : "ev-dot is-over", cx: f1(one + (k + 0.5) * cell), cy: f1(axis - 6 - (i + 0.5) * step), r: f1(r) }, g);
      s("path", { class: "ev-one", d: `M${Math.round(one) + 0.5} 0V${H - 16}` }, g);
      s("text", { class: "lx-tx-1", x: f1(one), y: H - 4, "text-anchor": "middle", text: "1\u00d7" }, g);
      s("path", { class: "lx-rule-l", d: `M0 ${Math.round(axis) + 0.5}H${W}` }, g);
      if (past.length) {
        const over = past.filter((q) => q > 1).length, x = f1(X(mid)), at = axis - 6 - (bins.get(Math.floor((X(mid) - one) / cell)) || 0) * step;
        for (const [n, side, text] of [[past.length - over, -1, "moved less than implied"], [over, 1, "moved more"]]) {
          s("text", { class: "lx-tag is-net", x: f1(one + side * 10), y: 17, "text-anchor": side < 0 ? "end" : "start", text: F.pct(n / past.length, 0) }, g);
          s("text", { class: "lx-tx-3", x: f1(one + side * 10), y: 32, "text-anchor": side < 0 ? "end" : "start", text }, g);
        }
        if (X(mid) < one - (slim ? 70 : 150)) { s("path", { class: "lx-ref", d: `M${x} ${f1(at - 4)}V${head + 14}` }, g); s("text", { class: "lx-tx-2", x, y: head + 8, "text-anchor": "middle", text: "median " + ofIt(mid) }, g); }
      }
      const tags = own.slice().sort((p, q) => q.ratio - p.ratio).map((q) => ({ q, x: X(q.ratio), text: q.t + (slim ? "" : " " + F.pct(q.v, 1, true)) })).map((q) => ({ ...q, w: q.text.length * 6.5 + 14, x1: q.q.ratio > 1 ? W : one })), set = new Map(K.flags(tags, W, lines).map((q) => [q.q.t, q])), tall = big ? 15 : 13;
      for (const q of tags) {
        const f = set.get(q.q.t), tone = L.toneOf(q.q.v), y = f ? axis + 14 + (f.row + 1) * tall - 3 : null;
        if (f) {
          s("path", { class: "ev-pole", d: `M${f1(q.x)} ${f1(axis + 4)}V${f1(y + 1)}` }, g);
          const t = s("text", { class: q.q.ratio > 1 ? "lx-tx-1" : "lx-tx-2", x: f1(q.x + (f.flip ? -5 : 5)), y: f1(y), "text-anchor": f.flip ? "end" : "start", text: q.q.t + (slim ? "" : " ") }, g);
          if (!slim) s("tspan", { "data-tone": tone, class: "ev-toned", text: F.pct(q.q.v, 1, true) }, t);
        }
        point(g, q.x, axis, { tone, r: 3.4, k: q.q.ratio > 1 ? 1 : 0.25 });
      }
    };
  }

  let pile = null, after = null, shownAfter = [], closes = null, asked = "";
  function paintReaction() {
    const E = S.events, rows = reacted(), host = hostOf("evReaB"), day = E.recent && E.recent.asOf ? E.recent.asOf : E.sessionDate, past = K.past();
    if (!rows.length && !past.length) { pile = null; host.replaceChildren(); B.absent(host, "No reporter reacted on " + F.day(day) + "."); }
    else {
      if (!pile) { pile = h("div", { class: "lx-plot bx-fill", role: "img" }); host.replaceChildren(pile); }
      pile.setAttribute("aria-label", (past.length ? past.length + " past reports, " + F.pct(past.filter((q) => q > 1).length / past.length, 0) + " moved more than implied. " : "") + rows.map((r) => r.t + " " + F.pct(r.v, 1, true) + (r.im === null ? "" : " on " + K.both(r.im, 1) + " implied")).join(", ") + ".");
      L.stage(pile, drawPile(rows, past));
    }
    B.rest($("evReaM"), !past.length ? B.dated(day) : B.flow() ? past.length + " past reports" : "a dot is one of " + past.length + " past reports, the line their smoothed count; the lights reacted on " + B.dated(day));
    paintAfter(rows, day, past);
    paintSplit();
  }

  const SECTOR = Object.freeze({ "Basic Materials": "Materials", "Communication Services": "Communication", "Consumer Cyclical": "Cyclical", "Consumer Defensive": "Defensive", "Financial Services": "Financials", Healthcare: "Health care", "Real Estate": "Real estate" }), LEAST = 24;
  function splits() {
    const all = K.pastRows(), whole = K.often(all), ims = all.map((q) => q.im).sort((a, b) => a - b), cut = [0.25, 0.5, 0.75].map((q) => ims[Math.floor(q * ims.length)]), at = (v) => F.pct(v, 1);
    if (!whole || whole.n < 4 * LEAST) return null;
    const by = (key) => { const m = new Map(); for (const q of all) { const k = key(q); if (k) m.set(k, (m.get(k) || []).concat(q)); } return m; };
    const group = (band, list) => { const own = list.filter(([, q]) => q.length >= LEAST).map(([name, q]) => ({ key: band + name, name, ...K.often(q), each: q.map((x) => x.ratio) })); return own.length > 1 ? [{ band, key: "=" + band }, ...own] : []; };
    const years = [...by((q) => q.d.slice(0, 4))].sort((a, b) => (a[0] < b[0] ? 1 : -1)), sectors = [...by((q) => (q.sec ? SECTOR[q.sec] || q.sec : null))].sort((a, b) => b[1].filter((q) => q.ratio > 1).length / b[1].length - a[1].filter((q) => q.ratio > 1).length / a[1].length);
    const sizes = ["under " + at(cut[0]), at(cut[0]) + " to " + at(cut[1]), at(cut[1]) + " to " + at(cut[2]), "over " + at(cut[2])].map((name, i) => [name, all.filter((q) => cut.filter((c) => q.im >= c).length === i)]);
    const rows = [{ key: "all", name: "All of them", ...whole, each: all.map((x) => x.ratio), whole: true }, ...group("By implied move", sizes), ...group("By direction", [["Moved up", all.filter((q) => q.v > 0)], ["Moved down", all.filter((q) => q.v < 0)]]), ...group("By year", years), ...group("By sector", sectors)];
    return { rows, whole, told: rows.filter((r) => known(r.p) && !r.whole && (r.lo > whole.p || r.hi < whole.p)).length, of: rows.filter((r) => known(r.p) && !r.whole).length };
  }
  const splitSaid = (r) => (r.band ? r.band : r.name + ": " + r.k + " of " + r.n + " moved more than implied; 95% interval " + F.pct(r.lo, 0) + " to " + F.pct(r.hi, 0) + ", counted by " + r.names + " names");
  let split = null, cutAt = null;
  function paintSplit() {
    const host = hostOf("evSpl" + "B");
    if (!host || !B.WIDE.matches) return;
    cutAt = splits();
    if (!cutAt) { split = null; host.replaceChildren(); return B.absent(host, "Too few past reports are stored to split."); }
    if (!split) split = T.table(host, {
      label: "Share of past reports that moved more than implied, by group", key: (r) => r.key, fill: [22, 44], said: splitSaid,
      cols: () => [
        { k: "s", t: "Group", l: true, min: 116, w: "minmax(116px, 0.5fr)", f: (n, r) => put(n, r.name) },
        { k: "n", t: "Reports", min: 48, f: (n, r) => put(n, F.int(r.n)) },
        { k: "p", t: "Beat it", min: 44, f: (n, r) => put(n, F.pct(r.p, 0)) },
        { k: "e", t: "Each report; the line is 1\u00d7", said: "Each past move over what was implied, from a tenth to four times", min: 190, w: "minmax(190px, 1.15fr)", f(n, r, c) {
          box(n, c.w, c.h, [c.w, c.h, r.key, r.n, r.k].join("|"), (svg) => {
            const X = (v) => 2 + Math.log(clamp(v, 0.1, 4) / 0.1) / Math.log(40) * (c.w - 4), y = f1(c.h / 2 - 6), draw = (list) => list.map((v) => `M${f1(X(v))} ${y}v12`).join("");
            s("path", { class: "ev-each", d: draw(r.each.filter((v) => !(v > 1))) }, svg);
            s("path", { class: "ev-each is-past", d: draw(r.each.filter((v) => v > 1)) }, svg);
            s("path", { class: "lx-ref", d: `M${Math.round(X(1)) + 0.5} 0V${c.h}` }, svg);
          });
        } },
        { k: "g", t: "95% interval; the line is all of them", min: 150, w: "minmax(150px, 1fr)", f(n, r, c) {
          why(n, splitSaid(r));
          box(n, c.w, c.h, [c.w, c.h, r.lo, r.hi, r.p, cutAt.whole.p].join("|"), (svg) => {
            const X = (v) => 3 + clamp(v / 0.75, 0, 1) * (c.w - 6), y = Math.round(c.h / 2) + 0.5, told = !r.whole && (r.lo > cutAt.whole.p || r.hi < cutAt.whole.p);
            s("path", { class: "lx-hair", d: `M0 ${y}H${c.w}` }, svg);
            s("path", { class: "lx-ref", d: `M${Math.round(X(cutAt.whole.p)) + 0.5} 0V${c.h}` }, svg);
            s("path", { d: `M${f1(X(r.lo))} ${y}H${f1(X(r.hi))}M${f1(X(r.lo))} ${y - 4}v8M${f1(X(r.hi))} ${y - 4}v8`, stroke: L.hue(told || r.whole ? "white" : "flat"), "stroke-width": 1.4, fill: "none" }, svg);
            point(svg, X(r.p), y, { tone: "white", r: 2.8, k: told || r.whole ? 1 : 0 });
          });
        } },
      ],
    });
    split.set(cutAt.rows);
    B.rest($("evSplM"), cutAt.told ? cutAt.told + " of " + cutAt.of + " groups differ from the whole" : "no group can be told from the whole");
  }

  function pathCell(o) {
    return {
      k: "sp", t: "Closes", said: "A month of closes; the line marks the report", min: 96, w: "minmax(96px, 1fr)", ...o,
      f(n, r, c) {
        const c0 = closes && closes.names[r.t], v = c0 ? c0.c.slice(-22 - r.ago) : null;
        if (!v || v.length < 3) { n.lxK = null; n.replaceChildren(); n.lxV = undefined; put(n, null); why(n, closes === null ? "Reading its closes" : closes ? "No stored closes for this name" : "Its closes could not be read"); return; }
        if (n.lxV !== undefined) { n.textContent = ""; n.lxV = undefined; }
        why(n, null);
        box(n, c.w, c.h, [c.w, c.h, r.ago, v.join()].join("|"), (svg) => {
          const k = v.length - 1 - r.ago, lo = Math.min(...v), hi = Math.max(...v), X = (i) => 1 + i / (v.length - 1) * (c.w - 8), Y = (q) => 5 + (hi - q) / ((hi - lo) || 1) * (c.h - 10), pts = v.map((q, i) => [X(i), Y(q)]);
          s("path", { class: "lx-hair", d: `M${Math.round((X(k - 1) + X(k)) / 2) + 0.5} 1V${c.h - 1}` }, svg);
          s("path", { class: "ev-line", d: L.smooth(pts.slice(0, k)) }, svg);
          beam(svg, L.pathOf([pts[k - 1], pts[k]]), { tone: L.toneOf(v[k] - v[k - 1]), w: 1.6, k: 0.6 });
          if (r.ago) s("path", { class: "ev-line is-on", d: L.smooth(pts.slice(k)) }, svg);
          point(svg, pts[v.length - 1][0], pts[v.length - 1][1], { tone: r.ago ? "white" : L.toneOf(v[k] - v[k - 1]), r: 2, k: 0.4 });
        });
      },
    };
  }

  const moveOf = (r) => { if (known(r.v)) return r.v; const c = closes && closes.names[r.t] ? closes.names[r.t].c : null, k = c ? c.length - 1 - r.ago : 0; return k > 0 ? c[k] / c[k - 1] - 1 : null; };
  const sinceOf = (r) => { const c = closes && closes.names[r.t] ? closes.names[r.t].c : null; return !r.ago || !c || c.length <= r.ago ? null : c[c.length - 1] / c[c.length - 1 - r.ago] - 1; };
  const LATE = "Implied is stored for the last session only";
  const impliedWhy = (r) => (r.im !== null ? null : r.ago ? LATE : "The feed gave no implied move");
  const beyond = (r) => { const past = K.past(); return r.ratio === null || !past.length ? null : past.filter((q) => q < r.ratio).length / past.length; };
  const traced = () => !!closes && shownAfter.filter((r) => { const q = closes.names[r.t]; return q && q.c.length > 2; }).length * 2 >= shownAfter.length;
  const afterCols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    B.under({ min: w < 320 ? 78 : 98 }),
    { k: "v", t: "Move", min: 54, f: B.stacked((r) => ({ a: moveOf(r) === null ? U.DASH : F.pct(moveOf(r), 1, true), b: r.day ? F.day(r.day) : r.ago + " back" })) },
    K.moves((r) => ({ im: r.im, v: moveOf(r), k: r.ratio > 1 ? 1 : 0.2 }), { k: "g", t: "Against implied", min: 86, lo: 60, w: "minmax(86px, 1fr)" }),
    { k: "q", t: "Of it", min: 44, f: (n, r) => { put(n, r.ratio === null ? null : ofIt(r.ratio)); why(n, impliedWhy(r)); } },
  ] : [
    nameOf({ min: 150, fr: 0.7 }),
    { k: "d", t: "Reacted", l: true, min: 48, f: (n, r) => put(n, r.day ? F.day(r.day) : r.ago + " back") },
    { k: "v", t: "Move", min: 50, by: moveOf, f: (n, r) => { const v = moveOf(r); put(n, v === null ? null : F.pct(v, 1, true), L.toneOf(v)); why(n, v === null ? "No stored closes for this name" : null); } },
    { k: "i", t: "Implied", min: 50, by: (r) => r.im, f: (n, r) => { put(n, r.im === null ? null : K.both(r.im, 1)); why(n, impliedWhy(r)); } },
    K.moves((r) => ({ im: r.im, v: moveOf(r), k: r.ratio > 1 ? 1 : 0.2 }), { k: "g", t: "Move inside implied", min: 130, w: "minmax(130px, 1fr)" }),
    { k: "q", t: "Of implied", min: 58, by: (r) => r.ratio, f: (n, r) => { put(n, r.ratio === null ? null : ofIt(r.ratio)); why(n, impliedWhy(r)); } },
    cell.share((r) => ({ v: beyond(r), text: beyond(r) === null ? null : F.pct(beyond(r), 0), said: beyond(r) === null ? impliedWhy(r) : "Share of the stored past reports that moved less, against what was implied" }), { k: "z", t: "Larger than", said: "Share of the stored past reports it exceeds", min: 120, w: "minmax(120px, 0.5fr)", p: 1, by: beyond, room: 40 }),
    { k: "y", t: "Typical days", said: "The move over the name's typical daily move", min: 70, p: 3, by: (r) => (known(r.sig) ? Math.abs(r.sig) : null), f: (n, r) => { put(n, known(r.sig) ? F.px(Math.abs(r.sig), 1) + "\u00d7" : null); why(n, known(r.sig) ? null : r.ago ? "Stored for the last session only" : "Not a screened name"); } },
    { k: "c", t: "Since then", said: "From that close to the last", min: 60, p: 2, by: sinceOf, f: (n, r) => { const v = sinceOf(r); put(n, r.ago ? (v === null ? null : F.pct(v, 1, true)) : null, L.toneOf(v)); why(n, r.ago ? null : "It reacted in the last session"); } },
    traced() ? pathCell({ p: 1 }) : null,
  ]);
  function paintAfter(rows, day) {
    const E = S.events, host = hostOf("evJstB"), cal = ($("evCal").dataset.past || "").split(",").filter(Boolean), at = cal.indexOf(day), dayOf = (n) => (at - n >= 0 ? cal[at - n] : null);
    const seen = new Set(), list = [];
    const add = (r) => { if (!seen.has(r.t)) { seen.add(r.t); list.push({ im: null, ratio: null, sig: null, v: null, ...r }); } };
    for (const r of rows) add({ ...r, ago: 0, day });
    for (const [t, v, sig] of (E.recent && E.recent.rows) || []) add({ t, v, sig, ago: 0, day });
    for (const [t, ago] of (E.recent && E.recent.laterRows) || []) add({ t, ago, day: dayOf(ago) });
    if (!list.length) { after = null; host.replaceChildren(); B.absent(host, "No screened name reported in the last five sessions."); return; }
    if (!after) after = B.whole("evJst", "After the report", () => $("evJstM").textContent, (at, fit) => T.table(at, { label: "After the report", key: (r) => r.t, sorts: true, get scroll() { return !fit || B.flow(); }, get most() { return fit ? B.few() : undefined; }, get fill() { return fit && !B.flow() ? [24, B.WIDE.matches ? 64 : 46] : null; }, cols: afterCols, href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t), said: (r) => r.t + ", reacted " + (r.day ? F.day(r.day) : r.ago + " sessions ago"), fit }), () => shownAfter);
    const show = () => {
      const has = closes === null ? list : list.filter((r) => known(moveOf(r))), left = list.length - has.length;
      shownAfter = has;
      after.set(has);
      B.rest($("evJstM"), "five sessions to " + F.day(day) + (closes === false ? MID + "their closes could not be read" : left && !B.flow() ? MID + left + " more reported without a stored close" : ""));
    };
    show();
    const names = list.map((r) => r.t).slice(0, 30).join(",");
    if (asked === names) return;
    asked = names;
    B.json("/api/flows/closes?t=" + encodeURIComponent(names)).then((r) => { closes = r.body && r.body.names ? r.body : false; show(); });
  }

  const whole = (g) => g.from.slice(8) === "01" && new Date(Date.parse(g.to + "T00:00:00Z") + 864e5).getUTCDate() === 1, mon = (d) => F.day(d).slice(0, 3);
  const tgtSaid = (g) => (!g ? null : g.p === "day" ? F.day(g.from) : g.p === "quarter" ? "Q" + (Math.floor((+g.from.slice(5, 7) - 1) / 3) + 1) + " " + g.from.slice(0, 4) : g.p === "half" ? (+g.from.slice(5, 7) < 7 ? "H1 " : "H2 ") + g.from.slice(0, 4) : whole(g) ? (g.from.slice(0, 7) === g.to.slice(0, 7) ? mon(g.from) + " " + g.from.slice(0, 4) : mon(g.from) + " to " + mon(g.to)) : F.day(g.from) + " to " + F.day(g.to));
  const whenWide = () => Math.max(58, ...S.model.fda.map((r) => Math.ceil((tgtSaid(r.tgt) || "").length * 6.2)));
  const DAY = 864e5, atDay = (d) => Date.parse(d + "T00:00:00Z") / DAY;
  const horizon = () => { const E = S.events, a = atDay(E.sessionDate), n = (E.fda && E.fda.horizonDays) || 120; return { a, n, x: (w) => (d) => clamp((d - a) / n, 0, 1) * (w - 6) + 3 }; };
  function monthsOf(z) { const out = [], d = new Date((z.a + 1) * DAY); d.setUTCDate(1); for (let i = 0; i < 8; i++) { d.setUTCMonth(d.getUTCMonth() + 1); const t = d.getTime() / DAY; if (t >= z.a + z.n) break; out.push([t, F.day(new Date(t * DAY).toISOString().slice(0, 10)).slice(0, 3)]); } return out; }
  const windowCell = (o) => ({
    k: "g", t: "Window", min: 100, w: "minmax(100px, 1.5fr)", ...o,
    f(n, r, c) {
      const z = horizon();
      why(n, r.tgt ? "Stated as " + (r.tgt.raw || tgtSaid(r.tgt)) : "No date is stated");
      box(n, c.w, c.h, [c.w, c.h, z.a, r.tgt && r.tgt.from, r.tgt && r.tgt.to].join("|"), (svg) => {
        const X = z.x(c.w), y = Math.round(c.h / 2) + 0.5;
        s("path", { class: "lx-hair", d: monthsOf(z).map(([d]) => `M${Math.round(X(d)) + 0.5} 0V${c.h}`).join("") }, svg);
        if (!r.tgt) return;
        const a = atDay(r.tgt.from), b = atDay(r.tgt.to);
        if (r.fixed) { point(svg, X(a), y, { tone: "white", r: 3, k: 0.8 }); return; }
        s("path", { class: "ev-span", d: `M${f1(X(a))} ${y}H${f1(X(b))}` }, svg);
        if (b <= z.a + z.n) s("path", { class: "lx-rule-r", d: `M${f1(X(b))} ${y - 4}v8` }, svg);
        if (a >= z.a) s("path", { class: "lx-rule-r", d: `M${f1(X(a))} ${y - 4}v8` }, svg);
      });
    },
  });
  const fdaCols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    { ...B.under({ min: 96 }), lo: 86 },
    { k: "u", t: "What", l: true, min: 104, lo: 88, w: "minmax(104px, 1fr)", f: B.stacked((r) => ({ a: r.kind, b: r.drug || r.ind })) },
    { k: "d", t: "When", min: whenWide(), f: (n, r) => put(n, tgtSaid(r.tgt)) },
    windowCell({ min: 70, w: "minmax(70px, 0.7fr)", p: 1 }),
  ] : [
    nameOf({ min: w < 560 ? 72 : 120, fr: 1, firm: w >= 560 }),
    { k: "d", t: "When", l: true, min: whenWide(), f: (n, r) => put(n, tgtSaid(r.tgt)) },
    { k: "c", t: "What", l: true, min: 112, f: (n, r) => { n.classList.add("bx-cut"); put(n, r.kind); why(n, r.st && r.st !== "Unknown" ? r.st.replace(/\s+/g, " ") : null); } },
    windowCell(),
    { k: "u", t: "Drug", l: true, min: 90, w: "minmax(90px, 0.8fr)", p: 1, f: (n, r) => { n.classList.add("bx-cut"); put(n, r.drug); why(n, [r.drug, r.ind].filter(Boolean).join(", ") || null); } },
    { k: "m", t: "Value", said: "Market value", min: 52, p: 2, f: (n, r) => put(n, known(r.mcap) ? F.money(r.mcap) : null) },
  ]);
  const fdaAxis = (at) => headScale(at, "g", String(horizon().a), (svg, w) => { const z = horizon(), X = z.x(w); let end = -9; for (const [d, t] of monthsOf(z)) { const x = X(d) + 4; if (x < end || x + 22 > w) continue; s("text", { class: "lx-tx-3", x: f1(x), y: 11, text: t }, svg); end = x + 28; } });
  const fdaSaid = (r) => r.t + ", " + r.kind + ", " + (tgtSaid(r.tgt) || "no date stated");
  const openName = (r) => (r.t ? "/flows/ticker/?t=" + encodeURIComponent(r.t) : null);

  function onwards(rows, got, key) {
    const has = new Set(got.map(key)), at = rows.findIndex((r) => !has.has(key(r)));
    if (at < 0) return [];
    const left = rows.slice(at).filter((r) => !has.has(key(r))), b = left[0].band ? null : rows.slice(0, at).filter((r) => r.band).pop();
    return b ? [{ ...b, band: b.band + ", continued", key: b.key + "+", note: "" }, ...left] : left;
  }
  function listOf(id, label, rows, o) {
    const host = o.host ? o.host() : hostOf(id + "B"), pane = $(id), cap = o.brief || B.flow() ? o.phone || 8 : null, wide = B.WIDE.matches && !o.brief, split = wide && rows.length > (host.clientHeight - 24) / 28 ? 2 : 0;
    if (!pane.evAll) {
      pane.evAll = B.more("All", () => B.sheet(label, pane.evNote || "", (body) => T.table(body, { ...o, label, scroll: true, fit: () => { if (o.axis) o.axis(body); } }).set(pane.evRows)), "All of " + label);
    }
    pane.evRows = rows;
    const count = () => { B.hang(pane, pane.evAll); const shown = new Set(pane.evT.flatMap((t) => t.painted).map(o.key)), n = pane.evRows.filter((r) => !r.band && !shown.has(o.key(r))).length; pane.evAll.hidden = n < 1; pane.evAll.textContent = "+" + n + " more"; if (o.axis) o.axis(host); };
    if (pane.evSplit !== split || !host.firstChild) {
      pane.evSplit = split;
      host.replaceChildren();
      host.classList.toggle("is-split", split > 0);
      pane.evT = [];
      const next = () => { const [a, b] = pane.evT; if (b) b.set(onwards(pane.evRows, a.painted, o.key)); };
      for (let i = 0; i < (split || 1); i++) { const at = split ? h("div", { class: "bx-b" }) : host; if (split) host.append(at); pane.evT.push(T.table(at, { ...o, label, hold: split ? false : o.hold, get fill() { return o.brief || B.flow() ? null : split ? (o.row ? [o.row(), o.row()] : null) : [24, wide ? 40 : 32]; }, get scroll() { return !!o.brief || B.flow(); }, fit: split && !i ? next : count })); }
    }
    pane.evT[0].set(rows, { cap });
  }

  const roundMoney = (v) => F.money(v).replace(/\.0+(?=[KMBT]$)/, "");
  let due = null;
  function fdaHost() {
    const host = hostOf("evFdaB");
    if (!due || due.parentNode !== host) {
      due = h("div", { class: "lx-plot ev-due", "aria-hidden": "true" });
      const under = (e) => { const b = due.getBoundingClientRect(); return due.evAt ? due.evAt(e.clientX - b.left, e.clientY - b.top) : null; };
      due.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; const r = under(e); due.style.cursor = r ? "pointer" : ""; B.read($("evFdaM"), r ? fdaSaid(r) + ", " + F.money(r.mcap) : null); });
      due.addEventListener("pointerleave", () => B.read($("evFdaM"), null));
      due.addEventListener("click", (e) => { const r = under(e); if (r) location.assign(openName(r)); });
      host.replaceChildren(due, h("div", { class: "bx-b ev-due-l" }));
    }
    const list = due.nextElementSibling, n = S.model.fda.length, lines = n < 25 ? n : Math.ceil(n / 2);
    due.evRow = Math.floor(clamp((host.clientHeight * 0.46 - 28) / lines, 26, 34));
    list.style.flex = B.WIDE.matches ? "0 0 " + Math.max(180, Math.min(lines * due.evRow + 28, host.clientHeight - 300)) + "px" : "";
    return list;
  }
  function drawDue(el, W, H) {
    const z = horizon(), slim = W < 480, rows = S.model.fda.filter((r) => r.tgt && known(r.mcap) && r.mcap > 0).sort((a, b) => b.fixed - a.fixed || b.mcap - a.mcap), svg = L.svgIn(el, W, H, ""), g = s("g", null, svg);
    if (!rows.length) { s("text", { class: "lx-tx-3", x: 0, y: f1(H / 2), text: U.DASH + "  No company value is stored for these names." }, g); return; }
    const size = rows.map((r) => Math.log10(r.mcap)), lo = Math.min(...size) - 0.15, hi = Math.max(...size) + 0.18, x0 = 44, x1 = W - 1, y1 = H - 18;
    const X = (d) => x0 + clamp((d - z.a) / z.n, 0, 1) * (x1 - x0), Y = (m) => 4 + (hi - Math.log10(m)) / (hi - lo) * (y1 - 8);
    for (let p = Math.ceil(lo); p <= hi; p++) { const y = Math.round(Y(10 ** p)) + 0.5; s("path", { class: "lx-hair", d: `M${x0} ${y}H${x1}` }, g); s("text", { class: "lx-tx-3", x: 0, y: y + 4, text: roundMoney(10 ** p) }, g); }
    let end = -9;
    for (const [d, t] of monthsOf(z)) { const x = Math.round(X(d)) + 0.5; s("path", { class: "lx-hair", d: `M${x} 0V${y1}` }, g); if (x + 26 > x1 || x < end) continue; s("text", { class: "lx-tx-3", x: x + 4, y: H - 4, text: t }, g); end = x + 34; }
    const at = rows.map((r) => ({ r, y: Y(r.mcap), a: X(atDay(r.tgt.from)), b: X(atDay(r.tgt.to)), cut: atDay(r.tgt.to) > z.a + z.n })), taken = [], lines = [], told = new Set();
    for (const q of at) {
      if (q.r.fixed) { point(g, q.a, q.y, { tone: "white", r: slim ? 3 : 3.6, k: 0.9 }); taken.push([q.a - 6, q.y - 6, q.a + 6, q.y + 6]); continue; }
      s("path", { class: "ev-due-w", d: `M${f1(q.a)} ${f1(q.y)}H${f1(q.b)}` + (q.cut ? "" : `M${f1(q.b)} ${f1(q.y - 3)}v6`) }, g);
      lines.push([q.a, q.y - 2, q.b + 1, q.y + 2]);
    }
    el.evAt = (x, y) => { let best = null, near = 13; for (const q of at) { const d = q.r.fixed ? Math.hypot(q.a - x, q.y - y) - 3 : Math.hypot(Math.max(q.a - x, 0, x - q.b), q.y - y); if (d < near) { near = d; best = q.r; } } return best; };
    for (const q of at) {
      const full = !slim && q.r.drug && q.r.drug.length < 22 ? "  " + q.r.drug : "", right = (q.r.fixed ? q.a : q.b) + 9, id = q.r.t + Math.round(q.y);
      if (told.has(id)) continue;
      for (const drug of q.r.fixed ? [full] : full && W > 1000 ? [full, ""] : [""]) {
        const w = (q.r.t.length * 7.8 + drug.length * 5.9) * (slim ? 1.18 : 1), spots = [[right, q.y - 6], ...(q.r.fixed ? [[q.a - 9 - w, q.y - 6], [q.a - w / 2, q.y - 22], [q.a - w / 2, q.y + 9]] : [])], clear = (over) => spots.find(([x, y]) => x > x0 && x + w < x1 && y > 0 && y + 12 < y1 && !over.some((b) => x < b[2] && x + w > b[0] && y < b[3] && y + 12 > b[1])), hit = clear(taken.concat(lines)) || (q.r.fixed ? clear(taken) : null);
        if (!hit) continue;
        told.add(id);
        taken.push([hit[0], hit[1], hit[0] + w, hit[1] + 12]);
        const line = s("text", { class: q.r.fixed ? "bx-n1 is-over-line" : "lx-tx-3", x: f1(hit === spots[1] ? hit[0] + w : hit[0]), y: f1(hit[1] + 10), "text-anchor": hit === spots[1] ? "end" : null }, g);
        line.append(q.r.t);
        if (drug) s("tspan", { class: "lx-tx-3", dx: 6, text: drug.trim() }, line);
        break;
      }
    }
  }

  function paintFda() {
    const f = S.events.fda || {}, rows = S.model.fda;
    if (!rows.length) { B.absent(hostOf("evFdaB"), f.status === "ok" ? "No FDA date falls in the window." : "The FDA calendar was not read tonight."); return; }
    listOf("evFda", "FDA dates", rows, { key: (r) => r.key, cols: fdaCols, href: openName, said: fdaSaid, axis: fdaAxis, phone: 12, host: fdaHost, row: () => due.evRow });
    L.stage(due, drawDue);
    $("evFda").evNote = "windows as the feed states them";
    B.rest($("evFdaM"), !B.roomy() ? "up: company value" : "up: company value; light: a named day; line: a stated window" + (known(f.noOptions) && f.noOptions ? MID + f.noOptions + " names without options left out" : ""));
  }

  const EVENT_WAIT = "The first event-risk read lands after tonight's run.", EVENT_BAD = "This part could not be read just now.";
  const lackRisk = () => (S.riskAt === "wait" ? "" : S.riskAt === "pending" ? EVENT_WAIT : EVENT_BAD);
  function riskless(id) { const host = hostOf(id + "B"); if (S.riskAt === "wait") B.wait(host); else B.absent(host, lackRisk()); }

  const PART = /[\s,-]+(unit|warrant|right)s?\b.*$/i, SHARE = /[\s,-]+(?:class|cl)\.? [a-z]\b.*$/i;
  function issue(raw, kind) {
    const t = String(raw || "").replace(/\s+/g, " ").trim(), m = kind === "fund" ? null : PART.exec(t);
    return { name: (m ? t.slice(0, m.index) : t).replace(kind === "fund" ? /$^/ : SHARE, ""), v: m ? m[1].toLowerCase() : kind, raw: t };
  }
  function issueRows() {
    const q = (S.risk && S.risk.issues) || {}, out = [], kind = (r) => (r.kind === "etf" ? "fund" : r.kind || "");
    const ipo = (q.ipos && q.ipos.rows) || [], listed = (q.listed && q.listed.rows) || [], gone = (q.delisted && q.delisted.rows) || [], stockFirst = (a, b) => (a.kind === "etf") - (b.kind === "etf");
    if (ipo.length) { out.push({ band: "To list", key: "=ipo", note: q.ipos.total > ipo.length ? ipo.length + " of " + q.ipos.total : "" }); for (const r of ipo) out.push({ key: "i" + r.t, t: r.t, name: issue(r.name, "").name, raw: r.name, d: r.d, v: r.lo > 0 && r.hi > 0 ? "$" + F.px(r.lo, 0) + " to $" + F.px(r.hi, 0) : null, said: r.lo > 0 && r.hi > 0 ? "The offer range" : "The offer range is not stated" }); }
    if (listed.length) { out.push({ band: "Listed", key: "=new", note: (q.listed.total > listed.length ? listed.length + " of " + q.listed.total + ", " : "") + listed.filter((r) => r.kind === "etf").length + " funds" }); for (const r of listed.slice().sort(stockFirst)) out.push({ key: "n" + r.t, t: r.t, d: r.d, said: r.ex, ...issue(r.name, kind(r)) }); }
    if (gone.length) { out.push({ band: "Delisted", key: "=out", note: (q.delisted.days || []).length + " sessions to " + F.day(q.delisted.asOf) }); for (const r of gone) out.push({ key: "o" + r.t, t: r.t, d: r.d, said: r.ex, ...issue(r.name, kind(r)) }); }
    return out;
  }
  function paintIssues() {
    if (!$("evIss")) return;
    if (!S.risk) return riskless("evIss");
    const rows = issueRows(), n = rows.filter((r) => r.t).length;
    if (!n) return B.absent(hostOf("evIssB"), "No listing or delisting was read.");
    listOf("evIss", "New issues", rows, { key: (r) => r.key, href: openName, said: (r) => r.t + ", " + (r.raw || r.name || ""), phone: 8, cols: [{ ...nameOf({ min: 160 }), lo: 120 }, { k: "v", t: "Kind", min: 68, f: (q, r) => { put(q, r.v); why(q, r.said || null); } }, { k: "d", t: "Date", min: 44, f: (q, r) => put(q, r.d ? F.day(r.d) : null) }] });
    B.rest($("evIssM"), "listed to " + F.day(S.risk.issues.listed.asOf));
  }

  const ROUTINE = /executive time|pool call time|press office: lid|\blid (?:until|has been called)|in-house pool|out-of-town/i;
  const stamp = (at) => F.day(F.trtDay(at)) + " " + F.time(at, false);
  const quote = (r) => h("li", null, h("time", { datetime: r.at || null }, r.at ? stamp(r.at) : U.DASH), h("p", null, r.text));
  const part = (title, note, rows, none) => h("section", null, h("h3", null, title, h("span", { class: "lx-meta" }, note)), rows.length ? h("ul", null, rows.map(quote)) : h("p", { class: "bx-none" }, none));
  function paintPolicy() {
    const pane = $("evPol");
    if (!pane) return;
    if (!S.risk) return riskless("evPol");
    const p = S.risk.policy || {}, plan = ((p.schedule && p.schedule.rows) || []).filter((r) => r.text), posts = ((p.posts && p.posts.rows) || []).filter((r) => r.text), host = hostOf("evPolB");
    if (!plan.length && !posts.length) return B.absent(host, "No schedule or post was read.");
    const due = plan.filter((r) => !ROUTINE.test(r.text)), meant = posts.filter((r) => (r.tags || []).length || (r.tickers || []).length), left = plan.length - due.length;
    const few = B.WIDE.matches ? 8 : 4, hid = Math.max(0, due.length - few) + Math.max(0, meant.length - few), rest = plan.length + posts.length - due.length - meant.length + hid;
    const body = (all) => [
      part("Schedule", all ? "as published" : left ? left + " routine left out" : "", all ? plan : due.slice(0, few), plan.length ? "Only routine entries are on it." : "No schedule was read."),
      part("Posts", all ? "quoted, cut at 280 characters" : meant.length + " of " + posts.length + " name a market topic", all ? posts : meant.slice(0, few), posts.length ? "None names rates, trade, energy, tax or a ticker." : "No post was read."),
    ];
    if (!pane.evAll) { pane.evAll = B.more("All", () => B.sheet("Policy", "quoted, not judged; times in TRT", (at) => at.append(h("div", { class: "ev-pol" }, pane.evBody(true)))), "The whole schedule and every post"); }
    B.hang(pane, pane.evAll);
    pane.evBody = body;
    pane.evAll.hidden = !rest;
    pane.evAll.textContent = "+" + rest + " more";
    host.replaceChildren(h("div", { class: "ev-pol" }, body(false)));
    B.rest($("evPolM"), "quoted, not judged; times in TRT");
  }

  const HALTS = { LUDP: "volatility pause", LUDS: "volatility pause", M: "volatility pause", T1: "news pending", T2: "news released", T3: "news, resumption set", T5: "single-stock pause", T6: "extraordinary activity", T8: "fund issue", T12: "information requested", H4: "not in compliance", H9: "filings not current", H10: "regulatory suspension", H11: "regulatory concern" };
  function paintHalts() {
    const own = $("evHal"), live = window.FlowsUI.rt && window.FlowsUI.rt.halts ? window.FlowsUI.rt.halts() : null, rows = (live || []).concat((S.risk && S.risk.halts14 && S.risk.halts14.rows) || []);
    if (!own) return;
    own.hidden = !rows.length;
    if (!rows.length) return;
    const id = T.numbered();
    listOf("evHal", "Halts", rows.map((r) => ({ ...r, key: id([r.t, r.ts || r.at].join("|")), ms: r.ts || Date.parse(r.at) })).sort((a, b) => b.ms - a.ms), { key: (r) => r.key, href: openName, said: (r) => r.t + ", " + (r.state || ""), brief: true, phone: 6, cols: [nameOf({ min: 90, firm: false }), { k: "s", t: "State", l: true, min: 60, f: (n, r) => put(n, r.state ? r.state.replace(/_/g, " ") : null) }, { k: "x", t: "Reason", l: true, min: 110, w: "minmax(110px, 1fr)", f: (n, r) => put(n, HALTS[r.reason] || r.reason || "no reason given") }, { k: "d", t: "TRT", min: 78, f: (n, r) => put(n, known(r.ms) ? F.day(F.trtDay(r.ms)) + " " + F.time(r.ms, false) : null) }] });
    B.rest($("evHalM"), "times in TRT");
  }
  let rail = null;
  function watchHalts() {
    if (rail || document.getElementById("ev").dataset.halts !== "on") return;
    rail = true;
    U.defer("ev-halts", { when: "now" }).then(() => { const rt = window.FlowsUI.rt; if (!rt) return; rt.connect({ topics: ["ht"], primary: [] }); rt.on("ht", paintHalts); paintHalts(); });
  }

  function paint(view) {
    if (!S.model) return;
    if (view === "reports") paintReports();
    else if (view === "reaction") paintReaction();
    else if (view === "more") { paintFda(); paintIssues(); paintPolicy(); paintHalts(); watchHalts(); }
  }

  V.attach({ paint: (view) => { if (S.events) paint(view); else for (const n of document.querySelectorAll("#evV-" + view + " .bx-b")) K.blank(n); } });
})();
