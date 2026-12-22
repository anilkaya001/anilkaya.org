(() => {
  "use strict";

  const U = window.FlowsUI, B = U && U.bench, V = U && U.events;
  if (!B || !V) return;
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { put, why, box, cell } = T, { $, known } = B, { beam, point, f1, clamp } = L, K = V.kit;
  const S = V.state(), MID = " \u00b7 ", BLANK = "\u2060";
  const few = () => (S.risk ? "Fewer than " + K.ENOUGH + " past reports with both moves" : "The past reports were not read");

  const whenSaid = (r) => (r.at ? "at " + F.time(r.at) : r.when === "premarket" ? "before the open" : r.when === "postmarket" ? "after the close" : "time not stated");
  const whenShort = (r) => (r.at ? F.time(r.at, false) : K.WHEN[r.when] || null);
  const enough = (r) => known(r.hist.meanLog) && r.hist.n >= K.ENOUGH;
  const mean = (r) => (enough(r) ? Math.exp(r.hist.meanLog) : null);
  const beat = (r) => (known(r.hist.beat) && r.hist.n >= K.ENOUGH ? Math.round(r.hist.beat * r.hist.n) : null);
  const ofIt = (v) => F.px(v, 2) + "\u00d7";
  const hostOf = (id) => { const n = $(id); if (n) B.present(n); return n; };

  function headScale(host, key, sig, draw) {
    const c = host.querySelector('.lx-th [data-k="' + key + '"]'), w = c ? c.clientWidth : 0;
    if (!w || c.evSig === w + "|" + sig) return;
    c.evSig = w + "|" + sig;
    const svg = s("svg", { class: "lx-mk", width: w, height: 14, viewBox: "0 0 " + w + " 14", "aria-hidden": "true", focusable: "false" });
    draw(svg, w);
    c.replaceChildren(svg);
  }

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
    nameOf({ min: 82, firm: false }),
    { k: "d", t: "Reports", min: 48, f: B.stacked((r) => ({ a: F.day(r.d), b: whenShort(r) || U.DASH })) },
    K.reportCell({ min: 88, w: "minmax(88px, 1fr)", t: "Last 12" }),
    { k: "p", t: "Priced", min: 62, f: B.stacked((r) => ({ a: r.priced === null ? U.DASH : K.both(r.priced, 1), b: mean(r) === null ? U.DASH : "past " + ofIt(mean(r)) })) },
  ] : [
    nameOf({ min: w < 560 ? 64 : w < 700 ? 140 : 172, fr: 1, firm: w >= 560 }),
    { k: "d", t: "Reports", l: true, min: 42, by: byDate, first: "asc", f: (n, r) => put(n, F.day(r.d)) },
    { k: "h", t: "When", l: true, min: 34, f: (n, r) => { put(n, whenShort(r)); why(n, whenSaid(r)[0].toUpperCase() + whenSaid(r).slice(1)); } },
    { k: "p", t: "Priced", min: 48, by: (r) => r.priced, f: (n, r) => { put(n, r.priced === null ? null : K.both(r.priced, 1)); why(n, K.reportSaid(r)); } },
    K.reportCell({ min: 120, w: "minmax(120px, 1.25fr)", t: "Its last 12 moves" }),
    { k: "b", t: "Beat implied", said: "Past reports that moved more than was implied", min: 66, p: 1, by: (r) => (beat(r) === null ? null : r.hist.beat), f: (n, r) => { put(n, beat(r) === null ? null : beat(r) + " of " + r.hist.n); why(n, beat(r) === null ? few() : null); } },
    forest({ min: 110, p: 2 }),
    { k: "a", t: "Of implied", said: "Past moves over what was implied, averaged", min: 52, by: mean, first: "asc", f: (n, r) => { put(n, mean(r) === null ? null : ofIt(mean(r))); why(n, mean(r) === null ? few() : null); } },
    { k: "m", t: "Median", said: "The median past report move", min: 46, p: 3, by: (r) => r.past, f: (n, r) => put(n, r.past === null ? null : K.both(r.past, 1)) },
    { k: "v", t: "IV rank", said: "Implied volatility within its past year", min: 44, p: 4, by: (r) => r.raw.ivr, f: (n, r) => put(n, known(r.raw.ivr) ? F.num(Math.round(r.raw.ivr * 100)) : null) },
    { k: "f", t: "Call tilt", said: "Bullish less bearish premium, a share of both", min: 48, p: 5, by: (r) => r.raw.pt, f: (n, r) => put(n, known(r.raw.pt) ? F.pct(r.raw.pt, 0, true) : null, L.toneOf(r.raw.pt)) },
    { k: "s", t: "Score", min: 40, p: 6, by: (r) => r.raw.s, f: (n, r) => { put(n, known(r.raw.s) ? U.fmtSigned(Math.round(r.raw.s)) : null, L.toneOf(r.raw.s)); why(n, known(r.raw.s) ? null : "Not on a board tonight"); } },
  ]);

  function drawPast(r) {
    const ev = ((r.risk && r.risk.ev) || []).filter((e) => known(e[2])).slice(0, 12).reverse();
    return (el, W, H) => {
      el.evAt = null;
      const svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), gl = 34, foot = 46, n = ev.length + 1, col = (W - gl) / n, X = (i) => gl + (i + 0.5) * col, mid = Math.round((H - foot + 14) / 2) + 0.5;
      const top = Math.max(0.02, r.priced || 0, ...ev.flatMap((e) => [Math.abs(e[2]), e[1] || 0])) * 1.06, Y = (v) => mid - v / top * (mid - 18), bar = clamp(col * 0.42, 7, 26);
      for (const v of B.ticks(0, top, 2).at) for (const q of v ? [v, -v] : [0]) {
        const y = Math.round(Y(q)) + 0.5;
        s("path", { class: q ? "lx-hair" : "lx-rule-l", d: `M${gl} ${y}H${W}` }, g);
        s("text", { class: "lx-tx-3", x: 0, y: y + 4, text: q ? F.pct(q, 0, true) : "0" }, g);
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
        n, near: (px) => clamp(Math.floor((px - gl) / col), 0, n - 1),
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
      { k: "Beat implied", v: beat(r) === null ? null : beat(r) + " of " + r.hist.n, why: beat(r) === null ? few() : null },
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
    B.scrub(plot, { label: "Past reports", count: () => (plot.evAt ? plot.evAt.n : 0), near: (x) => (plot.evAt ? plot.evAt.near(x) : null), at: (i) => (plot.evAt ? plot.evAt.at(i) : null) });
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
      $("evRep").querySelector(".ui-mod-h").append(all);
      const axis = (at) => headScale(at, "q", scale.key, (svg, w) => { const X = scale.x(w); let end = -9; for (const q of scale.at) { const x = X(q), half = String(q).length * 2.9; if (q !== 1 && (x - half < end || Math.abs(x - X(1)) < half + 10)) continue; end = x + half + 5; s("text", { class: q === 1 ? "lx-tx-1" : "lx-tx-3", x: f1(clamp(x, half, w - half)), y: 11, "text-anchor": "middle", text: String(q) + (q === 1 ? "\u00d7" : "") }, svg); } });
      reports = T.table(host, {
        label: "Reports", key: (r) => r.key, sorts: true, get scroll() { return B.flow(); }, fill: [24, 34], cols: reportCols, said: reportSaid, on: (r) => !B.flow() && r.t === S.one,
        href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t),
        pick(r, e) { if (e.metaKey || e.ctrlKey || e.shiftKey) return false; if (B.flow()) openOne(r); else { S.own = true; S.one = r.t; K.tabs.set("t", r.t); reports.paint(); paintOne(); U.announce(reportSaid(r)); } return true; },
        fit: (shown, n) => { all.textContent = shown < n ? "+" + (n - shown) + " more" : "All"; axis(host); },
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

  function drawReacted(rows) {
    return (el, W, H) => {
      const svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), gl = W < 560 ? 30 : 40, n = rows.length, col = Math.min((W - gl) / n, W > 1200 ? 240 : 150), size = col < 46 ? 6.7 : 7.8, step = Math.max(...rows.map((r) => r.t.length)) * size > col - 3 ? 13 : 0, foot = 40 + step, x0 = gl + ((W - gl) - col * n) / 2, X = (i) => x0 + (i + 0.5) * col, bar = clamp(col * 0.4, 10, 84);
      const up = Math.max(0.02, ...rows.map((r) => Math.max(r.v, r.im || 0))) * 1.08, dn = Math.max(0.02, ...rows.map((r) => Math.max(-r.v, r.im || 0))) * 1.08, Y = (v) => 12 + (up - v) / (up + dn) * (H - foot - 18), mid = Math.round(Y(0)) + 0.5;
      const t = B.ticks(-dn, up, clamp(Math.round(H / 130), 3, 9));
      for (const v of t.at) { const y = Math.round(Y(v)) + 0.5; s("path", { class: v ? "lx-hair" : "lx-rule-l", d: `M${gl} ${y}H${W}` }, g); s("text", { class: "lx-tx-3", x: 0, y: y + 4, text: v ? F.pct(v, t.by < 0.01 ? 1 : 0, true) : "0" }, g); }
      const cut = rows.findIndex((r) => !(r.ratio > 1));
      if (cut > 0 && cut < n) {
        const x = Math.round(X(cut) - col / 2) + 0.5;
        s("path", { class: "lx-ref", d: `M${x} 0V${H}` }, g);
        if (col > 40) { s("text", { class: "lx-tx-3", x: x - 8, y: 10, "text-anchor": "end", text: "more than implied" }, g); s("text", { class: "lx-tx-3", x: x + 8, y: 10, text: "less" }, g); }
      }
      rows.forEach((r, i) => {
        const x = X(i), tone = L.toneOf(r.v), out = r.ratio > 1;
        if (r.im !== null) {
          s("rect", { class: "ev-col", x: f1(x - bar / 2), y: f1(Y(r.im)), width: f1(bar), height: f1(Y(-r.im) - Y(r.im)) }, g);
          s("path", { class: "lx-rule-r", d: `M${f1(x - bar / 2)} ${f1(Y(r.im))}h${f1(bar)}M${f1(x - bar / 2)} ${f1(Y(-r.im))}h${f1(bar)}` }, g);
        }
        beam(g, `M${f1(x)} ${mid}V${f1(Y(r.v))}`, { tone, w: 2, k: out ? 0.6 : 0, cap: "butt" });
        point(g, x, Y(r.v), { tone, r: 3.4, k: out ? 1 : 0.2 });
        const lab = Y(r.v) + (r.v < 0 ? 18 : -10), side = known(r.im) && Math.abs(lab - Y(r.v < 0 ? -r.im : r.im)) < 9;
        s("text", { class: out ? "lx-tx-1" : "lx-tx-2", x: f1(side ? x + bar / 2 + 5 : x), y: f1(side ? Y(r.v) + 4 : lab), "text-anchor": side ? "start" : "middle", text: F.pct(r.v, 1, true) }, g);
        s("text", { class: col < 46 ? (out ? "lx-tx-1" : "lx-tx-2") : out ? "bx-n1" : "bx-n2", x: f1(x), y: H - 20 - (i % 2 ? 0 : step), "text-anchor": "middle", text: r.t }, g);
        s("text", { class: out ? "lx-tx-1" : "lx-tx-3", x: f1(x), y: H - 4, "text-anchor": "middle", text: r.ratio === null ? U.DASH : ofIt(r.ratio) }, g);
      });
    };
  }

  function drawRatios(rows) {
    return (el, W, H) => {
      const svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), past = S.model.reports.map(mean).filter(known), own = rows.filter((r) => r.ratio > 0), all = past.concat(own.map((r) => r.ratio), [0.5, 2]);
      const a = Math.log(Math.max(0.05, Math.min(...all) * 0.9)), b = Math.log(Math.max(...all) * 1.1), X = (q) => 6 + (Math.log(q) - a) / (b - a) * (W - 12), y = H - 34, p = pooled();
      if (p) { s("rect", { class: "ev-col", x: f1(X(p.lo)), y: y - 14, width: f1(X(p.hi) - X(p.lo)), height: 28 }, g); s("text", { class: "lx-tx-2", x: f1(X(p.mean)), y: H - 4, "text-anchor": "middle", text: "usual " + ofIt(p.mean) }, g); }
      s("path", { class: "lx-rule-l", d: `M0 ${y + 0.5}H${W}` }, g);
      s("path", { class: "ev-one", d: `M${Math.round(X(1)) + 0.5} 14V${y + 16}` }, g);
      s("text", { class: "lx-tx-1", x: f1(X(1)), y: H - 4, "text-anchor": "middle", text: W < 560 ? "implied" : "as implied" }, g);
      for (const q of [0.1, 0.25, 0.5, 2, 4]) if (Math.log(q) > a && Math.log(q) < b && (!p || Math.abs(X(q) - X(p.mean)) > 50)) s("text", { class: "lx-tx-3", x: f1(X(q)), y: H - 4, "text-anchor": "middle", text: q + "\u00d7" }, g);
      for (const q of past) s("path", { class: "ev-stem", d: `M${f1(X(q))} ${y + 1}v9` }, g);
      const tags = own.map((r) => ({ r, x: X(r.ratio) })).sort((m, k) => m.x - k.x), rowsAt = [];
      for (const q of tags) {
        const w = q.r.t.length * 7 + 8;
        let k = rowsAt.findIndex((end) => end <= q.x - w / 2);
        if (k < 0) { k = rowsAt.length; rowsAt.push(0); }
        rowsAt[k] = q.x + w / 2;
        point(g, q.x, y, { tone: L.toneOf(q.r.v), r: 3, k: q.r.ratio > 1 ? 0.9 : 0.2 });
        s("text", { class: q.r.ratio > 1 ? "lx-tx-1" : "lx-tx-2", x: f1(clamp(q.x, w / 2, W - w / 2)), y: f1(y - 12 - k * 13), "text-anchor": "middle", text: q.r.t }, g);
      }
    };
  }

  let react = null, after = null, closes = null, asked = "";
  function paintReaction() {
    const E = S.events, rows = reacted(), host = hostOf("evReaB"), day = E.recent && E.recent.asOf ? E.recent.asOf : E.sessionDate, q = (E.earningsCalendar && E.earningsCalendar.reaction) || {};
    if (!rows.length) { react = null; host.replaceChildren(); B.absent(host, "No reporter reacted on " + F.day(day) + "."); }
    else {
      if (!react) {
        react = { plot: h("div", { class: "lx-plot bx-fill" }), sub: h("p", { class: "bx-sub" }, h("b", null, "Moved over implied"), h("span", { class: "lx-meta" })), strip: h("div", { class: "lx-plot ev-strip" }) };
        host.replaceChildren(react.plot, react.sub, react.strip);
        for (const n of [react.plot, react.strip]) n.setAttribute("role", "img");
      }
      react.sub.lastChild.textContent = S.model.reports.some((r) => mean(r) !== null) ? "a tick is a screened name's average" : "";
      react.plot.setAttribute("aria-label", rows.map((r) => r.t + " " + F.pct(r.v, 1, true) + (r.im === null ? "" : " on " + K.both(r.im, 1) + " implied")).join(", ") + ".");
      react.strip.setAttribute("aria-label", rows.filter((r) => r.ratio !== null).map((r) => r.t + " " + ofIt(r.ratio)).join(", ") + ".");
      L.stage(react.plot, drawReacted(rows));
      L.stage(react.strip, drawRatios(rows));
    }
    B.rest($("evReaM"), B.dated(day) + (known(q.medianRatio) && rows.length && !B.flow() ? MID + "median " + ofIt(q.medianRatio) + " of implied" : ""));
    paintAfter(rows, day);
  }

  function pathCell(o) {
    return {
      k: "sp", t: "Closes, report marked", min: 96, w: "minmax(96px, 1.5fr)", ...o,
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
  const afterCols = (w) => [
    nameOf({ min: w < 420 ? 92 : 120, fr: 1, firm: w >= 420 }),
    { k: "d", t: "Reacted", l: true, min: 44, f: (n, r) => put(n, r.day ? F.day(r.day) : r.ago + " back") },
    { k: "v", t: "Move", min: 50, f: (n, r) => { const v = moveOf(r); put(n, v === null ? null : F.pct(v, 1, true), L.toneOf(v)); why(n, v === null ? "No stored closes for this name" : null); } },
    { k: "g", t: "Typical days", said: "The move over the name's typical daily move", min: 66, p: 2, f: (n, r) => put(n, known(r.sig) ? F.px(Math.abs(r.sig), 1) + "\u00d7" : null) },
    { k: "c", t: "Since then", said: "From that close to the last", min: 50, p: 1, f: (n, r) => { const v = sinceOf(r); put(n, r.ago ? (v === null ? null : F.pct(v, 1, true)) : null, L.toneOf(v)); why(n, r.ago ? null : "It reacted in the last session"); } },
    pathCell({ p: 1 }),
  ];
  function paintAfter(rows, day) {
    const E = S.events, host = hostOf("evJstB"), cal = ($("evCal").dataset.past || "").split(",").filter(Boolean), at = cal.indexOf(day), dayOf = (n) => (at - n >= 0 ? cal[at - n] : null);
    const seen = new Set(), list = [];
    const add = (r) => { if (!seen.has(r.t)) { seen.add(r.t); list.push(r); } };
    for (const r of rows) add({ t: r.t, v: r.v, sig: r.sig, ago: 0, day });
    for (const [t, v, sig] of (E.recent && E.recent.rows) || []) add({ t, v, sig, ago: 0, day });
    for (const [t, ago] of (E.recent && E.recent.laterRows) || []) add({ t, v: null, sig: null, ago, day: dayOf(ago) });
    if (!list.length) { after = null; host.replaceChildren(); B.absent(host, "No screened name reported in the last five sessions."); return; }
    if (!after) after = T.table(host, { label: "After the report", key: (r) => r.t, get scroll() { return B.flow(); }, get fill() { return [26, B.WIDE.matches ? 140 : 72]; }, cols: afterCols, href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t), said: (r) => r.t + ", reacted " + (r.day ? F.day(r.day) : r.ago + " sessions ago") });
    after.set(list);
    B.rest($("evJstM"), "five sessions to " + F.day(day));
    const names = list.map((r) => r.t).slice(0, 30).join(",");
    if (asked === names) return;
    asked = names;
    B.json("/api/flows/closes?t=" + encodeURIComponent(names)).then((r) => { closes = r.body && r.body.names ? r.body : false; after.paint(); });
  }

  const tgtSaid = (g) => (!g ? null : g.p === "day" ? F.day(g.from) : g.p === "quarter" ? "Q" + (Math.floor((+g.from.slice(5, 7) - 1) / 3) + 1) + " " + g.from.slice(0, 4) : g.p === "half" ? (+g.from.slice(5, 7) < 7 ? "H1 " : "H2 ") + g.from.slice(0, 4) : F.day(g.from) + " to " + F.day(g.to));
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
    nameOf({ min: 88, firm: false }),
    { k: "u", t: "What", l: true, min: 104, w: "minmax(104px, 1fr)", f: B.stacked((r) => ({ a: r.kind, b: r.drug || r.ind })) },
    { k: "d", t: "When", min: 58, f: (n, r) => put(n, tgtSaid(r.tgt)) },
    windowCell({ min: 70, w: "minmax(70px, 0.7fr)", p: 1 }),
  ] : [
    nameOf({ min: w < 560 ? 72 : 120, fr: 1, firm: w >= 560 }),
    { k: "d", t: "When", l: true, min: 58, f: (n, r) => put(n, tgtSaid(r.tgt)) },
    { k: "c", t: "What", l: true, min: 112, f: (n, r) => { n.classList.add("bx-cut"); put(n, r.kind); why(n, r.st && r.st !== "Unknown" ? r.st.replace(/\s+/g, " ") : null); } },
    windowCell(),
    { k: "u", t: "Drug", l: true, min: 90, w: "minmax(90px, 0.8fr)", p: 1, f: (n, r) => { n.classList.add("bx-cut"); put(n, r.drug); why(n, [r.drug, r.ind].filter(Boolean).join(", ") || null); } },
    { k: "m", t: "Value", said: "Market value", min: 52, p: 2, f: (n, r) => put(n, known(r.mcap) ? F.money(r.mcap) : null) },
  ]);
  const fdaAxis = (at) => headScale(at, "g", String(horizon().a), (svg, w) => { const z = horizon(), X = z.x(w); let end = -9; for (const [d, t] of monthsOf(z)) { const x = X(d) + 4; if (x < end || x + 22 > w) continue; s("text", { class: "lx-tx-3", x: f1(x), y: 11, text: t }, svg); end = x + 28; } });
  const fdaSaid = (r) => r.t + ", " + r.kind + ", " + (tgtSaid(r.tgt) || "no date stated");
  const openName = (r) => (r.t ? "/flows/ticker/?t=" + encodeURIComponent(r.t) : null);

  const named = (rows) => rows.filter((r) => !r.band).length;
  function onwards(rows, n) {
    const next = rows[n], last = rows[n - 1];
    if (!next || last.band) return next ? rows.slice(n - 1) : [];
    const b = next.band ? null : rows.slice(0, n).filter((r) => r.band).pop();
    return b ? [{ ...b, band: b.band + ", continued", key: b.key + "+", note: "" }, ...rows.slice(n)] : rows.slice(n);
  }
  function listOf(id, label, rows, o) {
    const host = hostOf(id + "B"), pane = $(id), cap = o.brief || B.flow() ? o.phone || 8 : null, wide = B.WIDE.matches && !o.brief, split = wide && rows.length > (host.clientHeight - 24) / 28 ? 2 : 0;
    if (!pane.evAll) {
      pane.evAll = B.more("All", () => B.sheet(label, pane.evNote || "", (body) => T.table(body, { ...o, label, scroll: true, fit: () => { if (o.axis) o.axis(body); } }).set(pane.evRows)), "All of " + label);
      pane.querySelector(".ui-mod-h").append(pane.evAll);
    }
    pane.evRows = rows;
    const count = () => { const n = named(pane.evRows) - pane.evT.reduce((a, t) => a + named(t.rows.slice(0, t.shown)), 0); pane.evAll.hidden = n < 1; pane.evAll.textContent = "+" + n + " more"; if (o.axis) o.axis(host); };
    if (pane.evSplit !== split) {
      pane.evSplit = split;
      host.replaceChildren();
      host.classList.toggle("is-split", split > 0);
      if (split) host.style.setProperty("--split", o.split || "repeat(2, minmax(0, 1fr))"); else host.style.removeProperty("--split");
      pane.evT = [];
      const next = () => {
        const [a, b] = pane.evT, n = a.shown, last = pane.evRows[n - 1];
        for (const el of a.root.querySelectorAll(".lx-band")) el.classList.remove("is-last");
        if (n < pane.evRows.length && last.band) a.root.querySelector(".lx-tb").lastElementChild.classList.add("is-last");
        if (b) b.set(onwards(pane.evRows, n));
      };
      for (let i = 0; i < (split || 1); i++) { const at = split ? h("div", { class: "bx-b" }) : host; if (split) host.append(at); pane.evT.push(T.table(at, { ...o, label, fill: o.brief || split ? null : [24, wide ? 40 : 32], get scroll() { return !!o.brief || B.flow(); }, fit: split && !i ? next : count })); }
    }
    pane.evT[0].set(cap ? rows.slice(0, cap) : rows);
  }

  function paintFda() {
    const f = S.events.fda || {}, rows = S.model.fda, host = hostOf("evFdaB");
    if (!rows.length) { B.absent(host, f.status === "ok" ? "No FDA date falls in the window." : "The FDA calendar was not read tonight."); return; }
    listOf("evFda", "FDA dates", rows, { key: (r) => r.key, cols: fdaCols, href: openName, said: fdaSaid, axis: fdaAxis, phone: 12 });
    $("evFda").evNote = "windows as the feed states them";
    B.rest($("evFdaM"), rows.filter((r) => r.fixed).length + " of " + rows.length + " name a day" + (known(f.noOptions) && f.noOptions && !B.flow() ? MID + f.noOptions + " without options left out" : ""));
  }

  const EVENT_WAIT = "The first event-risk read lands after tonight's run.", EVENT_BAD = "This part could not be read just now.";
  const lackRisk = () => (S.riskAt === "wait" ? "" : S.riskAt === "pending" ? EVENT_WAIT : EVENT_BAD);
  function riskless(id) { const host = hostOf(id + "B"); if (S.riskAt === "wait") B.wait(host); else B.absent(host, lackRisk()); }

  function issueRows() {
    const q = (S.risk && S.risk.issues) || {}, out = [], kind = (r) => (r.kind === "etf" ? "fund" : r.kind || "");
    const ipo = (q.ipos && q.ipos.rows) || [], listed = (q.listed && q.listed.rows) || [], gone = (q.delisted && q.delisted.rows) || [], stockFirst = (a, b) => (a.kind === "etf") - (b.kind === "etf");
    if (ipo.length) { out.push({ band: "To list", key: "=ipo", note: q.ipos.total > ipo.length ? ipo.length + " of " + q.ipos.total : "" }); for (const r of ipo) out.push({ key: "i" + r.t, t: r.t, name: r.name, d: r.d, v: r.lo > 0 && r.hi > 0 ? "$" + F.px(r.lo, 0) + " to $" + F.px(r.hi, 0) : null, said: r.lo > 0 && r.hi > 0 ? "The offer range" : "The offer range is not stated" }); }
    if (listed.length) { out.push({ band: "Listed", key: "=new", note: (q.listed.total > listed.length ? listed.length + " of " + q.listed.total + ", " : "") + listed.filter((r) => r.kind === "etf").length + " funds" }); for (const r of listed.slice().sort(stockFirst)) out.push({ key: "n" + r.t, t: r.t, name: r.name, d: r.d, v: kind(r), said: r.ex }); }
    if (gone.length) { out.push({ band: "Delisted", key: "=out", note: (q.delisted.days || []).length + " sessions to " + F.day(q.delisted.asOf) }); for (const r of gone) out.push({ key: "o" + r.t, t: r.t, name: r.name, d: r.d, v: kind(r), said: r.ex }); }
    return out;
  }
  function paintIssues() {
    if (!$("evIss")) return;
    if (!S.risk) return riskless("evIss");
    const rows = issueRows(), n = rows.filter((r) => r.t).length;
    if (!n) return B.absent(hostOf("evIssB"), "No listing or delisting was read.");
    listOf("evIss", "New issues", rows, { key: (r) => r.key, href: openName, said: (r) => r.t + ", " + (r.name || ""), phone: 8, cols: [nameOf({ min: 160 }), { k: "v", t: "Kind", min: 68, f: (q, r) => { put(q, r.v); why(q, r.said || null); } }, { k: "d", t: "Date", min: 44, f: (q, r) => put(q, r.d ? F.day(r.d) : null) }] });
    B.rest($("evIssM"), "listed to " + F.day(S.risk.issues.listed.asOf));
  }

  function paintPolicy() {
    if (!$("evPol")) return;
    if (!S.risk) return riskless("evPol");
    const p = S.risk.policy || {}, plan = (p.schedule && p.schedule.rows) || [], posts = (p.posts && p.posts.rows) || [], out = [];
    if (plan.length) { out.push({ band: "Schedule", key: "=plan", note: "as published" }); plan.forEach((r, i) => out.push({ key: "p" + i, at: r.at, text: r.text })); }
    if (posts.length) { out.push({ band: "Posts", key: "=post", note: "quoted, cut at 280 characters" }); posts.forEach((r, i) => out.push({ key: "q" + i, at: r.at, text: r.text })); }
    if (!out.length) return B.absent(hostOf("evPolB"), "No schedule or post was read.");
    listOf("evPol", "Policy", out, { key: (r) => r.key, phone: 8, split: "minmax(0, 0.8fr) minmax(0, 1fr)", cols: [{ k: "d", t: "TRT", l: true, min: 78, f: (n, r) => put(n, F.day(F.trtDay(r.at)) + " " + F.time(r.at, false)) }, { k: "x", t: "What", l: true, lead: true, min: 120, w: "minmax(120px, 1fr)", f: (n, r) => { n.classList.add("bx-cut"); put(n, r.text); why(n, r.text); } }] });
    $("evPol").evNote = "quoted as published; times in TRT";
    B.rest($("evPolM"), "quoted, not judged");
  }

  const HALTS = { LUDP: "volatility pause", LUDS: "volatility pause", M: "volatility pause", T1: "news pending", T2: "news released", T3: "news, resumption set", T5: "single-stock pause", T6: "extraordinary activity", T8: "fund issue", T12: "information requested", H4: "not in compliance", H9: "filings not current", H10: "regulatory suspension", H11: "regulatory concern" };
  function paintHalts() {
    const own = $("evHal"), live = window.FlowsUI.rt && window.FlowsUI.rt.halts ? window.FlowsUI.rt.halts() : null, rows = (live || []).concat((S.risk && S.risk.halts14 && S.risk.halts14.rows) || []);
    if (!own) return;
    own.hidden = !rows.length;
    if (!rows.length) return;
    listOf("evHal", "Halts", rows.map((r, i) => ({ ...r, key: "h" + i, ms: r.ts || Date.parse(r.at) })).sort((a, b) => b.ms - a.ms), { key: (r) => r.key, href: openName, said: (r) => r.t + ", " + (r.state || ""), brief: true, phone: 6, cols: [nameOf({ min: 90, firm: false }), { k: "s", t: "State", l: true, min: 60, f: (n, r) => put(n, r.state ? r.state.replace(/_/g, " ") : null) }, { k: "x", t: "Reason", l: true, min: 110, w: "minmax(110px, 1fr)", f: (n, r) => put(n, HALTS[r.reason] || r.reason || "no reason given") }, { k: "d", t: "TRT", min: 78, f: (n, r) => put(n, known(r.ms) ? F.day(F.trtDay(r.ms)) + " " + F.time(r.ms, false) : null) }] });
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
