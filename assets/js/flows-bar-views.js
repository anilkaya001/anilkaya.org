(() => {
  "use strict";
  const UI = window.FlowsUI, C = UI && UI.chart;
  if (!UI || !C || UI.barViews) return;
  const { h, s, glyph, num, clamp, F, tone, cssVar, DASH, MID } = UI;
  const SERIES = ["--s-blue", "--s-orange", "--s-purple", "--s-teal"];
  const DAY = 864e5;
  const ink = (c) => cssVar(c);
  const fx = C.fx1;
  const list = (v) => (Array.isArray(v) ? v : []);
  const line = (g, x1, y1, x2, y2, cls, o) => s("line", { x1: fx(x1), y1: fx(y1), x2: fx(x2), y2: fx(y2), class: cls, ...o }, g);
  const text = (g, x, y, t, cls, o) => s("text", { x: fx(x), y: fx(y), text: t, class: cls || null, ...o }, g);
  const tall = (el, least) => Math.max(least || 150, Math.round(el.clientHeight) || 0);
  const wide = (t) => String(t).length * 6.1 + 4;

  function say(unit, v, o = {}) {
    if (unit === "text") return v === null || v === undefined || v === "" ? DASH : String(v);
    if (num(v) === null) return DASH;
    const dp = Number.isInteger(o.dp) ? o.dp : 1;
    if (unit === "money") return F.money(v, o.signed === true);
    if (unit === "pct") return F.pct(v, dp, o.signed === true);
    if (unit === "pm") return "\u00b1" + F.pct(v, dp);
    if (unit === "pts") return F.pts(v, dp) + " pts";
    if (unit === "bp") return F.signed(v * 1e4, dp) + " bp";
    if (unit === "x") return F.px(v, dp) + "\u00d7";
    return o.signed ? F.signed(v, dp) : F.px(v, dp);
  }

  const mark = (t, size) => (UI.asset ? UI.asset.mark(t, { size }) : h("span", { class: "qb-tile", "aria-hidden": "true" }, String(t).slice(0, 2)));
  const nameLink = (t) => h("a", { class: "qb-nm", href: "/flows/ticker/?t=" + encodeURIComponent(t) }, mark(t, 20), h("b", null, t));
  const quiet = (why) => h("p", { class: "qb-none" }, why);
  const note = (keys) => h("p", { class: "qb-lg" }, keys.map(([shape, color, label]) => h("span", null, h("i", { "data-m": shape, style: { "--c": "var(" + color + ")" }, "aria-hidden": "true" }), label)));

  function place(items, lo, hi, gap) {
    const kept = items.filter((x) => x && num(x.y) !== null).map((x) => ({ ...x, y0: x.y, y: clamp(x.y, lo, hi) }));
    return C.spread(kept, gap, lo, hi);
  }

  function gutterLabels(svg, items, x, lo, hi) {
    for (const t of place(items, lo, hi, 13.5)) {
      if (Math.abs(t.y - t.y0) > 1.5) s("path", { d: "M" + fx(x - 8) + " " + fx(clamp(t.y0, lo, hi)) + "L" + fx(x - 1) + " " + fx(t.y), stroke: ink("--label-4"), fill: "none" }, svg);
      if (t.color) s("rect", { x: fx(x + 1), y: fx(t.y - 4), width: 2.5, height: 8, rx: 1.2, fill: ink(t.color) }, svg);
      text(svg, x + (t.color ? 7 : 2), t.y + 3.8, t.text, t.cls || "tx-2");
    }
  }

  const xLabels = (svg, ticks, y, lo, hi) => {
    let end = -Infinity;
    for (const t of ticks) {
      const half = wide(t.text) / 2, x = clamp(t.x, lo + half, hi - half);
      if (Math.abs(x - t.x) > half || x - half < end + 6) continue;
      text(svg, x, y, t.text, t.cls || null, { "text-anchor": "middle" });
      end = x + half;
    }
  };

  function datesOf(v) {
    if (!v.first || !Array.isArray(v.gaps)) return null;
    let ms = Date.parse(v.first + "T00:00:00Z");
    return [v.first, ...v.gaps.map((g) => new Date((ms += g * DAY)).toISOString().slice(0, 10))];
  }

  const LEVELS = [["call", "Call wall", "--lvl-call"], ["flip", "Flip", "--lvl-flip"], ["put", "Put wall", "--lvl-put"], ["pain", "Max pain", "--lvl-pain"]];

  function drawName(v) {
    const days = datesOf(v), c = list(v.closes), lv = v.levels || {};
    return (el, w, animate) => {
      if (c.length < 2) { el.append(quiet(v.note || "No daily closes are stored.")); return; }
      const H = tall(el), right = 90, top = 8, bot = 20, fwd = v.band ? clamp(w * 0.12, 34, 90) : 8, x1 = w - right - fwd, last = num(v.px) ?? c[c.length - 1];
      let lo = Math.min(...c, last), hi = Math.max(...c, last);
      if (v.band) { lo = Math.min(lo, v.band.lo); hi = Math.max(hi, v.band.hi); }
      const span = hi - lo || hi * 0.02, near = LEVELS.filter(([k]) => num(lv[k]) !== null && lv[k] >= lo - span * 0.16 && lv[k] <= hi + span * 0.16);
      for (const [k] of near) { lo = Math.min(lo, lv[k]); hi = Math.max(hi, lv[k]); }
      if (num(v.asked) !== null && v.asked > lo - span * 1.5 && v.asked < hi + span * 1.5) { lo = Math.min(lo, v.asked); hi = Math.max(hi, v.asked); }
      const pad = (hi - lo) * 0.05, y = C.lin(lo - pad, hi + pad, H - bot, top), x = C.lin(0, c.length - 1, 2, x1), up = last >= c[0], col = up ? "--up-mark" : "--down-mark";
      const svg = C.svgRoot(el, w, H, animate, v.t + ", " + c.length + " daily closes, now " + F.px(last));
      if (v.band) {
        s("path", { d: "M" + fx(x1) + " " + fx(y(last)) + "L" + fx(w - right) + " " + fx(y(v.band.hi)) + "L" + fx(w - right) + " " + fx(y(v.band.lo)) + "Z", fill: ink("--accent"), "fill-opacity": 0.16 }, svg);
        line(svg, x1, y(last), w - right, y(v.band.hi), null, { stroke: ink("--accent"), "stroke-opacity": 0.6 });
        line(svg, x1, y(last), w - right, y(v.band.lo), null, { stroke: ink("--accent"), "stroke-opacity": 0.6 });
      }
      for (const [k, , color] of near) line(svg, 2, y(lv[k]), w - right, y(lv[k]), null, { stroke: ink(color), "stroke-opacity": 0.55, "stroke-dasharray": "5 4" });
      const pts = c.map((p, i) => [x(i), y(p)]), path = C.monoPath(pts);
      s("path", { d: path + "L" + fx(x1) + " " + (H - bot) + "L2 " + (H - bot) + "Z", fill: C.vGrad(svg, ink(col), 0.16, 0) }, svg);
      s("path", { d: path, class: "ln draw", stroke: ink(col), pathLength: 1 }, svg);
      const inside = num(v.asked) !== null && v.asked >= lo - pad && v.asked <= hi + pad;
      if (inside) line(svg, 2, y(v.asked), w - right, y(v.asked), null, { stroke: ink("--label-1"), "stroke-width": 1.4 });
      s("circle", { cx: fx(x1), cy: fx(y(last)), r: 4, fill: ink(col), class: "ring" }, svg);
      gutterLabels(svg, [{ y: y(last), text: F.px(last), cls: "tx-1 tx-b" }, ...near.map(([k, label, color]) => ({ y: y(lv[k]), text: F.strike(lv[k]) + " " + label, color })), inside ? { y: y(v.asked), text: F.strike(v.asked) + " asked", cls: "tx-1 tx-b", color: "--label-1" } : null], w - right + 6, top + 4, H - bot);
      if (days) xLabels(svg, C.dateTicks(days, (i) => x(i), 5, 2, x1, w < 420).map((t) => ({ x: x(t.i), text: t.text })), H - 5, 0, x1 + 4);
      C.scrub(el, svg, { xs: c.map((_, i) => x(i)), top, bottom: H - bot, label: v.t + " daily closes", onMove: (i) => ({ parts: [C.part(days ? F.day(days[i]) : c.length - 1 - i + " sessions back", "k"), h("b", null, F.px(c[i]))], dots: [{ x: x(i), y: y(c[i]), color: col }] }) });
    };
  }

  function drawVol(v) {
    const T = list(v.tenors);
    return (el, w, animate) => {
      if (T.length < 2) { el.append(quiet("No term of implied volatility is stored.")); return; }
      const H = tall(el), right = 96, top = 10, bot = 20, x = C.scale("log", T[0].d, T[T.length - 1].d, 14, w - right - 8);
      const now = v.now && num(v.now.v) !== null && T[0].d <= 30 && T[T.length - 1].d >= 30 ? v.now.v : null, all = T.flatMap((t) => [t.lo, t.hi, t.iv]).concat(now).filter((q) => num(q) !== null);
      let lo = Math.min(...all), hi = Math.max(...all);
      const room = hi - lo, refs = [["rv", "realised", "--s-orange"], ["model", "site's model", "--s-purple"]].filter(([k]) => num(v[k]) !== null).map(([k, label, color]) => ({ k, v: v[k], label, color, off: v[k] > hi + room * 0.6 ? 1 : v[k] < lo - room * 0.6 ? -1 : 0 }));
      for (const r of refs) if (!r.off) { lo = Math.min(lo, r.v); hi = Math.max(hi, r.v); }
      const pad = (hi - lo) * 0.06, y = C.lin(Math.max(0, lo - pad), hi + pad, H - bot, top), band = (a, b) => C.monoPath(T.map((t) => [x(t.d), y(t[a])])) + "L" + C.monoPath([...T].reverse().map((t) => [x(t.d), y(t[b])])).slice(1) + "Z";
      const svg = C.svgRoot(el, w, H, animate, v.t + " implied volatility by days to expiry against its own year");
      const ticks = C.niceTicks(lo, hi, 3).filter((q) => y(q) > top + 16 && y(q) < H - bot - 6), free = (t) => (q) => [t.iv, t.md, ...refs.filter((r) => !r.off).map((r) => r.v)].every((o) => num(o) === null || Math.abs(y(o) - y(q) + 8) > 9), ends = free(T[T.length - 1]), left = !ticks.every(ends) && ticks.every(free(T[0]));
      for (const q of ticks) { line(svg, 0, y(q), w - right, y(q), "hair"); if (left || ends(q)) text(svg, left ? 0 : w - right, y(q) - 4, F.pct(q, 0), "tx-3", { "text-anchor": left ? "start" : "end" }); }
      line(svg, 0, H - bot, w - right, H - bot, "base");
      if (T.every((t) => num(t.lo) !== null && num(t.hi) !== null)) s("path", { d: band("hi", "lo"), fill: ink("--label-1"), "fill-opacity": 0.05 }, svg);
      if (T.every((t) => num(t.q1) !== null && num(t.q3) !== null)) s("path", { d: band("q3", "q1"), fill: ink("--label-1"), "fill-opacity": 0.09 }, svg);
      s("path", { d: C.monoPath(T.map((t) => [x(t.d), y(t.md)])), class: "ln", stroke: ink("--label-3") }, svg);
      for (const r of refs) if (!r.off) line(svg, 0, y(r.v), w - right, y(r.v), null, { stroke: ink(r.color), "stroke-dasharray": "5 4", "stroke-opacity": 0.9 });
      s("path", { d: C.monoPath(T.map((t) => [x(t.d), y(t.iv)])), class: "ln draw", stroke: ink("--s-blue"), "stroke-width": 2, pathLength: 1 }, svg);
      for (const t of T) s("circle", { cx: fx(x(t.d)), cy: fx(y(t.iv)), r: 4, fill: ink("--s-blue"), class: "ring" }, svg);
      const thirty = T.find((t) => t.d === 30), end = T[T.length - 1];
      if (now !== null) { if (thirty) line(svg, x(30), y(thirty.iv), x(30), y(now), null, { stroke: ink("--s-blue"), "stroke-width": 1.5 }); s("circle", { cx: fx(x(30)), cy: fx(y(now)), r: 4, fill: ink("--mat-opaque"), stroke: ink("--s-blue"), "stroke-width": 1.75 }, svg); }
      gutterLabels(svg, [{ y: y(end.iv), text: F.pct(end.iv, 0) + " implied", color: "--s-blue", cls: "tx-1 tx-b" }, { y: y(end.md), text: F.pct(end.md, 0) + " median", color: "--label-3" }, ...refs.map((r) => ({ y: r.off ? (r.off > 0 ? top + 4 : H - bot) : y(r.v), text: F.pct(r.v, 0) + " " + r.label + (r.off > 0 ? " \u2191" : r.off < 0 ? " \u2193" : ""), color: r.color }))], w - right + 4, top + 4, H - bot);
      xLabels(svg, T.map((t) => ({ x: x(t.d), text: t.d + "d" })), H - 5, 0, w - right + 8);
      C.scrub(el, svg, { xs: T.map((t) => x(t.d)), top, bottom: H - bot, label: v.t + " implied volatility by tenor", onMove: (i) => { const t = T[i]; return { parts: [C.part(t.d + " days", "k"), h("b", null, F.pct(t.iv, 1)), t.p === null ? null : C.part("above " + F.int(t.p) + "% of its year", "k")], dots: [{ x: x(t.d), y: y(t.iv), color: "--s-blue" }] }; } });
    };
  }

  const volAt = (K, k) => { let i = 1; while (i < K.length - 1 && K[i][0] < k) i++; const [a, b] = [K[i - 1], K[i]]; return a[1] + ((b[1] - a[1]) * (k - a[0])) / (b[0] - a[0] || 1); };
  const wings = (v) => { const K = list(v.curve); if (K.length < 3) return null; const q = [["put", v.put25], ["call", v.call25]].filter(([, k]) => num(k) !== null && k > K[0][0] && k < K[K.length - 1][0]); return q.length ? "25\u0394 " + q.map(([side, k]) => side + " " + F.pct(volAt(K, k), 0)).join(", ") : null; };

  function drawSmile(v) {
    const K = list(v.curve), Q = list(v.quotes);
    return (el, w, animate) => {
      if (K.length < 3) { el.append(quiet("No fitted curve is stored.")); return; }
      const H = tall(el), right = 46, top = 16, bot = 20, xs = K.map((p) => p[0]), x = C.lin(xs[0], xs[xs.length - 1], 6, w - right), ys = K.map((p) => p[1]).concat(Q.map((q) => q[1])), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * 0.08 || 0.01, y = C.lin(lo - pad, hi + pad, H - bot, top);
      const svg = C.svgRoot(el, w, H, animate, v.t + " implied volatility by strike for " + F.day(v.exp));
      for (const q of C.niceTicks(lo, hi, 3)) if (y(q) > top && y(q) < H - bot - 2) { line(svg, 0, y(q), w - right, y(q), "hair"); text(svg, w - right + 6, y(q) + 3.8, F.pct(q, 0), "tx-3"); }
      line(svg, 0, H - bot, w - right, H - bot, "base");
      const at = (k) => volAt(K, k);
      const tops = [];
      if (num(v.spot) !== null && v.spot > xs[0] && v.spot < xs[xs.length - 1]) { line(svg, x(v.spot), top, x(v.spot), H - bot, null, { stroke: ink("--label-3"), "stroke-dasharray": "5 4" }); tops.push({ x: x(v.spot), text: "price " + F.px(v.spot) }); }
      for (const k of [v.put25, v.call25]) if (num(k) !== null && k > xs[0] && k < xs[xs.length - 1]) { line(svg, x(k), y(at(k)), x(k), H - bot, null, { stroke: ink("--s-orange"), "stroke-opacity": 0.6 }); C.marker(svg, "dia", x(k), y(at(k)), ink("--s-orange"), 3.4); }
      for (const q of Q) s("circle", { cx: fx(x(q[0])), cy: fx(y(q[1])), r: 2.6, fill: "none", stroke: ink("--label-2"), "stroke-width": 1.2 }, svg);
      s("path", { d: C.monoPath(K.map((p) => [x(p[0]), y(p[1])])), class: "ln draw", stroke: ink("--s-blue"), "stroke-width": 2, pathLength: 1 }, svg);
      xLabels(svg, tops.sort((a, b) => a.x - b.x), top - 6, 0, w - right);
      xLabels(svg, C.niceTicks(xs[0], xs[xs.length - 1], w < 420 ? 4 : 7).map((k) => ({ x: x(k), text: F.strike(k) })), H - 5, 0, w - right + 8);
      C.scrub(el, svg, { xs: xs.map((k) => x(k)), top, bottom: H - bot, label: v.t + " implied volatility by strike", onMove: (i) => ({ parts: [C.part("strike " + F.px(K[i][0], 1), "k"), h("b", null, F.pct(K[i][1], 1))], dots: [{ x: x(K[i][0]), y: y(K[i][1]), color: "--s-blue" }] }) });
    };
  }

  function drawGamma(v) {
    const R = list(v.rows).filter((r) => num(r[0]) !== null), lv = v.levels || {};
    return (el, w, animate) => {
      if (!R.length) { el.append(quiet("No strike carries a reading.")); return; }
      const H = tall(el), right = 56, bot = 20, n = R.length, step = (w - right) / n, bw = clamp(step * 0.62, 3, 24), x = (i) => step * (i + 0.5), at = (p) => { let i = 0; while (i < n - 1 && R[i + 1][0] <= p) i++; const a = R[i], b = R[Math.min(n - 1, i + 1)]; return p <= R[0][0] ? x(0) - Math.min(step / 2, 8) : p >= R[n - 1][0] ? x(n - 1) + Math.min(step / 2, 8) : x(i) + ((p - a[0]) / (b[0] - a[0] || 1)) * step; };
      const marks = [["spot", "price", "--label-1"], ...LEVELS.map(([k, label, color]) => [k, label.toLowerCase(), color])].map(([k, label, color]) => ({ p: k === "spot" ? v.spot : lv[k], label, color, k })).filter((m) => num(m.p) !== null).sort((a, b) => (a.k === "spot" ? -1 : b.k === "spot" ? 1 : a.p - b.p)), rows = [];
      for (const m of marks) {
        m.x = at(m.p);
        m.text = m.label + " " + (m.k === "spot" || m.k === "flip" ? F.px(m.p) : F.strike(m.p));
        m.half = wide(m.text) / 2;
        m.cx = clamp(m.x, m.half, w - right - m.half);
        m.row = rows.findIndex((r) => r.every((q) => Math.abs(q.cx - m.cx) > q.half + m.half + 6));
        if (m.row < 0) m.row = rows.push([]) - 1;
        rows[m.row].push(m);
      }
      const top = 6 + Math.max(1, rows.length) * 13, big = Math.max(...R.map((r) => Math.abs(num(r[1]) ?? 0)), 1), neg = Math.min(0, ...R.map((r) => num(r[1]) ?? 0)), pos = Math.max(0, ...R.map((r) => num(r[1]) ?? 0)), y = C.lin(neg < 0 ? neg - big * 0.04 : 0, pos + big * 0.04, H - bot, top);
      const svg = C.svgRoot(el, w, H, animate, v.t + " dealer gamma by strike, on the feed's convention");
      for (const q of C.niceTicks(neg, pos, 3)) if (Math.abs(q) > big * 0.02) { line(svg, 0, y(q), w - right, y(q), "hair"); text(svg, w - right + 6, y(q) + 3.8, F.money(q), "tx-3"); }
      line(svg, 0, y(0), w - right, y(0), "base");
      R.forEach((r, i) => {
        if (num(r[1]) === null) { s("rect", { x: fx(x(i) - bw / 2), y: fx(y(0) - 7), width: fx(bw), height: 7, rx: 2, fill: "none", stroke: ink("--label-4"), "stroke-dasharray": "2 2" }, svg); return; }
        const col = ink(r[1] >= 0 ? "--g-long" : "--g-short"), bar = (q, o) => { const a = y(Math.max(0, q)), b = y(Math.min(0, q)); s("rect", { x: fx(x(i) - bw / 2), y: fx(a), width: fx(bw), height: fx(Math.max(1, b - a)), rx: Math.min(3, bw / 3), fill: col, "fill-opacity": o, class: "grow", style: { "--i": i, "--origin": q >= 0 ? "bottom" : "top" } }, svg); };
        bar(r[1], 0.42);
        if (v.front && num(r[2]) !== null && Math.sign(r[2]) === Math.sign(r[1])) bar(Math.abs(r[2]) > Math.abs(r[1]) ? r[1] : r[2], 1);
      });
      for (const m of marks) {
        line(svg, m.x, top - 2, m.x, H - bot, null, { stroke: ink(m.color), "stroke-opacity": m.k === "spot" ? 0.9 : 0.6, "stroke-dasharray": m.k === "spot" ? null : "5 4" });
        text(svg, m.cx, 9 + m.row * 13, m.text, m.k === "spot" ? "tx-1 tx-b" : null, { "text-anchor": "middle" });
      }
      xLabels(svg, R.map((r, i) => ({ x: x(i), text: F.strike(r[0]) })), H - 5, 0, w - right);
      C.scrub(el, svg, { xs: R.map((_, i) => x(i)), top, bottom: H - bot, xh: 0.4, label: v.t + " dealer gamma by strike", onMove: (i) => { const r = R[i]; return { parts: [C.part("strike " + F.strike(r[0]), "k"), num(r[1]) === null ? C.part("no reading", "k") : h("b", null, F.money(r[1], true) + " per 1%"), num(r[2]) === null || !v.front ? null : C.part(F.money(r[2], true) + " in " + F.day(v.front), "k")] }; } });
    };
  }

  const slopeOf = (P, k) => P.map((p, i) => { const a = P[Math.max(0, i - k)], b = P[Math.min(P.length - 1, i + k)]; return [p[0], Math.max(0, (a[1] - b[1]) / (b[0] - a[0] || 1))]; });

  function drawOdds(v) {
    const S = list(v.curve), M = list(v.model);
    return (el, w, animate) => {
      if (S.length < 5) { el.append(quiet("No curve is stored for this expiry.")); return; }
      const H = tall(el), top = 26, bot = 20, D = slopeOf(S, 1), E = M.length ? slopeOf(M, 3) : [], x = C.lin(S[0][0], S[S.length - 1][0], 4, w - 4), big = Math.max(...D.map((d) => d[1]), ...E.map((d) => d[1])) || 1, y = C.lin(0, big * 1.06, H - bot, top), below = v.dir === "below", K = num(v.k);
      const svg = C.svgRoot(el, w, H, animate, v.t + " on " + F.day(v.exp) + ": where the market puts the price" + (v.asked ? ", " + F.pct(v.p, 0) + " " + (below ? "below " : "at or above ") + F.strike(K) : ""));
      const pts = D.map((d) => [x(d[0]), y(d[1])]), hill = C.monoPath(pts), full = hill + "L" + fx(x(S[S.length - 1][0])) + " " + (H - bot) + "L" + fx(x(S[0][0])) + " " + (H - bot) + "Z";
      s("path", { d: full, fill: ink("--label-1"), "fill-opacity": 0.06 }, svg);
      if (v.asked && K !== null) { const clip = below ? C.clipRect(svg, 0, 0, x(K), H) : C.clipRect(svg, x(K), 0, w - x(K), H); s("path", { d: full, fill: ink("--accent"), "fill-opacity": 0.34, "clip-path": clip, class: "fade" }, svg); }
      else if (Array.isArray(v.band)) s("path", { d: full, fill: ink("--accent"), "fill-opacity": 0.26, "clip-path": C.clipRect(svg, x(v.band[1]), 0, x(v.band[3]) - x(v.band[1]), H), class: "fade" }, svg);
      if (E.length) s("path", { d: C.monoPath(E.map((d) => [x(d[0]), y(d[1])])), class: "ln", stroke: ink("--s-orange"), "stroke-dasharray": "5 4" }, svg);
      s("path", { d: hill, class: "ln draw", stroke: ink("--s-blue"), "stroke-width": 2, pathLength: 1 }, svg);
      line(svg, 0, H - bot, w, H - bot, "base");
      const tags = [];
      if (num(v.spot) !== null) { line(svg, x(v.spot), top - 4, x(v.spot), H - bot, null, { stroke: ink("--label-3"), "stroke-dasharray": "5 4" }); tags.push({ x: x(v.spot), text: F.px(v.spot) + " now" }); }
      if (v.asked && K !== null) { line(svg, x(K), top - 4, x(K), H - bot, null, { stroke: ink("--label-1"), "stroke-width": 1.4 }); tags.push({ x: x(K), text: F.strike(K) + " asked", cls: "tx-1 tx-b" }); }
      tags.sort((a, b) => (a.cls ? -1 : 1) - (b.cls ? -1 : 1));
      const put = [];
      for (const t of tags) { const half = wide(t.text) / 2 + 3, met = put.find((q) => Math.abs(q.cx - t.x) < q.half + half), cx = clamp(!met ? t.x : t.x < met.x ? Math.min(t.x, met.x - half) : Math.max(t.x, met.x + half), half, w - half); put.push({ x: t.x, cx, half }); text(svg, cx, 9 + (met ? 12 : 0), t.text, t.cls || null, { "text-anchor": "middle" }); }
      xLabels(svg, C.niceTicks(S[0][0], S[S.length - 1][0], w < 420 ? 4 : 7).map((k) => ({ x: x(k), text: F.strike(k) })), H - 5, 0, w);
      C.scrub(el, svg, { xs: S.map((p) => x(p[0])), top, bottom: H - bot, label: "Probability by price for " + v.t, onMove: (i) => { const p = below ? 1 - S[i][1] : S[i][1], m = M[i] ? (below ? 1 - M[i][1] : M[i][1]) : null; return { parts: [C.part((below ? "below " : "at or above ") + F.px(S[i][0], 1), "k"), h("b", null, F.pct(p, p < 0.1 || p > 0.9 ? 1 : 0)), m === null ? null : C.part("model " + F.pct(m, m < 0.1 || m > 0.9 ? 1 : 0), "k")], dots: [{ x: x(S[i][0]), y: y(D[i][1]), color: "--s-blue" }] }; } });
    };
  }

  const around = (all, i, n) => { const from = clamp(i - n + 3, 0, Math.max(0, all.length - n)); return all.slice(from, from + n); };
  const byExpiry = (v) => (list(v.by).length > 1 ? h("ul", { class: "qb-by", "aria-label": "The same probability by expiry" }, around(v.by, v.by.findIndex((b) => b.e === v.exp), 9).map((b) => h("li", { "data-on": b.e === v.exp ? "1" : null }, h("i", { style: { "--p": clamp(b.p, 0, 1) }, "aria-hidden": "true" }), h("b", null, F.pct(b.p, b.p < 0.1 || b.p > 0.9 ? 1 : 0)), h("span", null, F.day(b.e))))) : null);

  function drawFlagged(v) {
    const R = list(v.rows).filter((r) => num(r[5]) !== null && num(r[4]) > 0).sort((a, b) => a[5] - b[5]);
    return (el, w, animate) => {
      if (!R.length || num(v.from) === null) { el.append(quiet("No window carries its time.")); return; }
      const H = tall(el), right = 50, top = 8, bot = 20, from = Math.min(v.from, ...R.map((r) => r[5])), to = Math.max(v.to, from + 36e5), big = Math.max(...R.map((r) => r[4])), least = Math.min(...R.map((r) => r[4])), x = C.lin(from, to, 8, w - right - 6), y = C.scale("log", least * 0.8, big * 1.3, H - bot, top + 4), rad = (p) => clamp(12 * Math.sqrt(p / big), 3, 12);
      const svg = C.svgRoot(el, w, H, animate, (v.t || "The market") + ", " + R.length + " flagged windows by time and premium");
      let under = Infinity;
      for (const q of steps(least * 0.85, big * 1.25)) if (under - y(q) > 24) { under = y(q); line(svg, 0, under, w - right, under, "hair"); text(svg, w - right + 5, under + 3.8, F.money(q), "tx-3"); }
      line(svg, 0, H - bot, w - right, H - bot, "base");
      const marks = R.map((r) => ({ r, x: x(r[5]), y: y(r[4]), q: rad(r[4]), c: r[8] > 0 ? "--up-mark" : r[8] < 0 ? "--down-mark" : "--s-gray" })), g = s("g", { class: "fade" }, svg);
      for (const m of [...marks].sort((a, b) => b.q - a.q)) {
        const o = { fill: ink(m.c), "fill-opacity": 0.72, class: "qb-dot" };
        if (m.r[1] === "P") s("rect", { x: fx(m.x - m.q * 0.8), y: fx(m.y - m.q * 0.8), width: fx(m.q * 1.6), height: fx(m.q * 1.6), rx: 1.5, transform: "rotate(45 " + fx(m.x) + " " + fx(m.y) + ")", ...o }, g);
        else s("circle", { cx: fx(m.x), cy: fx(m.y), r: fx(m.q), ...o }, g);
      }
      const boxes = marks.map((m) => [m.x - m.q, m.y - m.q, m.x + m.q, m.y + m.q]);
      let left = w < 420 ? 4 : 8;
      for (const m of [...marks].sort((a, b) => b.r[4] - a.r[4])) {
        if (!left) break;
        const t = v.t ? F.strike(m.r[2]) + (m.r[1] === "C" ? "C " : "P ") + F.day(m.r[3]) : m.r[0], tw = wide(t), spots = [[m.x + m.q + 4, m.y + 4], [m.x - m.q - 4 - tw, m.y + 4], [m.x - tw / 2, m.y - m.q - 4], [m.x - tw / 2, m.y + m.q + 11]];
        const at = spots.find(([a, b]) => a > 0 && a + tw < w - right && b > 10 && b < H - bot - 2 && boxes.every((q) => a + tw < q[0] || a > q[2] || b < q[1] || b - 9 > q[3]));
        if (!at) continue;
        left--;
        boxes.push([at[0], at[1] - 9, at[0] + tw, at[1]]);
        text(svg, at[0], at[1], t, "tx-1");
      }
      const hours = [];
      for (let m = Math.ceil(from / 36e5) * 36e5; m <= to; m += 36e5) hours.push({ x: x(m), text: F.time(m, false) });
      xLabels(svg, w < 420 ? hours.filter((_, i) => i % 2 === 0) : hours, H - 5, 0, w - right + 8);
      C.scrub(el, svg, { xs: marks.map((m) => m.x), ys: marks.map((m) => m.y), rs: marks.map((m) => m.q), reach: 26, xh: 0, top, bottom: H - bot, first: true, label: "Flagged windows", onMove: (i) => { const r = marks[i].r; return { noLine: true, parts: [h("b", null, r[0] + " " + F.strike(r[2]) + (r[1] === "C" ? "C" : "P")), C.part(F.day(r[3]), "k"), h("b", null, F.money(r[4])), C.part(sides(r), "k"), C.part(F.time(r[5]), "k")], dots: [{ x: marks[i].x, y: marks[i].y, r: marks[i].q + 2, fill: "none", cls: "qb-hit" }] }; } });
    };
  }

  function drawTide(v) {
    const P = list(v.points).filter((p) => Array.isArray(p) && p.length > 3 && p.every((q) => num(q) !== null));
    return (el, w, animate) => {
      if (P.length < 2) { el.append(quiet("No tide is stored for the session.")); return; }
      const H = tall(el), right = 100, top = 10, bot = 20, last = P[P.length - 1], from = Math.min(num(v.from) ?? P[0][0], P[0][0]), to = Math.max(num(v.to) ?? last[0], last[0]), x = C.lin(from, to, 2, w - right);
      const all = P.flatMap((p) => [p[1], p[2], p[3]]).concat(0), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.06 || 1, y = C.lin(lo - pad, hi + pad, H - bot, top), y0 = y(0), way = (k) => "M" + P.map((p) => fx(x(p[0])) + " " + fx(y(p[k]))).join("L");
      const svg = C.svgRoot(el, w, H, animate, "The market tide from " + F.time(P[0][0]) + " to " + F.time(last[0]) + ", now " + F.money(last[1], true));
      const clear = (a, b, at) => P.every((p) => x(p[0]) < a - 3 || x(p[0]) > b + 3 || [1, 2, 3].every((k) => y(p[k]) < at - 15 || y(p[k]) > at + 3));
      const ticks = C.niceTicks(lo, hi, 3).filter((q) => y(q) > top + 12 && Math.abs(y(q) - y0) > 16).map((q) => { const said = F.money(q, true), long = wide(said), at = y(q); return { at, said, l: clear(0, long, at), r: clear(w - right - long, w - right, at) }; }), left = ticks.filter((t) => t.l).length >= ticks.filter((t) => t.r).length;
      for (const t of ticks) { line(svg, 0, t.at, w - right, t.at, "hair"); if (left ? t.l : t.r) text(svg, left ? 0 : w - right, t.at - 4, t.said, "tx-3", { "text-anchor": left ? "start" : "end" }); }
      const edge = [];
      P.forEach((p, i) => { const a = P[i - 1]; if (i && a[1] * p[1] < 0) edge.push([x(a[0] + ((p[0] - a[0]) * a[1]) / (a[1] - p[1])), y0]); edge.push([x(p[0]), y(p[1])]); });
      for (const [pick, c] of [[Math.min, "--up-mark"], [Math.max, "--down-mark"]]) s("path", { d: "M" + fx(edge[0][0]) + " " + fx(y0) + "L" + edge.map(([a, b]) => fx(a) + " " + fx(pick(b, y0))).join("L") + "L" + fx(edge[edge.length - 1][0]) + " " + fx(y0) + "Z", fill: ink(c), "fill-opacity": 0.16, class: "fade" }, svg);
      line(svg, 0, y0, w - right, y0, "base");
      if (w - right - x(last[0]) > 6) line(svg, x(last[0]) + 5, y(last[1]), w - right, y(last[1]), null, { stroke: ink("--label-4"), "stroke-dasharray": "2 4" });
      s("path", { d: way(3), class: "ln", stroke: ink("--down-mark"), "stroke-width": 1.4, "stroke-dasharray": "4 3" }, svg);
      s("path", { d: way(2), class: "ln", stroke: ink("--up-mark"), "stroke-width": 1.4 }, svg);
      s("path", { d: way(1), class: "ln draw", stroke: ink("--label-1"), "stroke-width": 2, pathLength: 1 }, svg);
      s("circle", { cx: fx(x(last[0])), cy: fx(y(last[1])), r: 4, fill: ink("--label-1"), class: "ring" }, svg);
      gutterLabels(svg, [{ y: y(last[1]), text: F.money(last[1], true) + " tide", color: "--label-1", cls: "tx-1 tx-b" }, { y: y(last[2]), text: F.money(last[2], true) + " calls", color: "--up-mark" }, { y: y(last[3]), text: F.money(last[3], true) + " puts", color: "--down-mark" }], w - right + 4, top + 4, H - bot);
      const hours = [];
      for (let m = Math.ceil(from / 36e5) * 36e5; m <= to; m += 36e5) hours.push({ x: x(m), text: F.time(m, false) });
      xLabels(svg, w < 420 ? hours.filter((_, i) => i % 2 === 0) : hours, H - 5, 0, w - right + 8);
      C.scrub(el, svg, { xs: P.map((p) => x(p[0])), top, bottom: H - bot, label: "Market tide", onMove: (i) => { const p = P[i]; return { parts: [C.part(F.time(p[0]), "k"), h("b", { "data-tone": tone(p[1]) }, F.money(p[1], true)), C.part("calls " + F.money(p[2], true) + ", puts " + F.money(p[3], true), "k")], dots: [{ x: x(p[0]), y: y(p[1]), color: "--label-1" }] }; } });
    };
  }

  function sectorsBody(v) {
    const rows = list(v.rows), big = Math.max(...rows.map((r) => Math.abs(num(r[2]) ?? 0)), 0.01), thin = (r) => num(r[5]) !== null && num(r[5]) < (num(v.floor) ?? 0);
    return [h("p", { class: "qb-th is-sec", "aria-hidden": "true" }, h("span", null, "Sector fund"), h("span", { class: "qb-ways" }, h("span", null, "Bearish"), h("span", null, "Bullish")), h("span", null, "Lean"), h("span", null, "Net"), h("span", null, "Day")),
      h("ol", { class: "qb-rows is-sec" }, rows.map((r) => h("li", { "data-on": v.mark === r[0] ? "1" : null }, h("span", { title: r[1] + ", " + r[0] }, h("b", null, r[1]), h("small", null, r[0])), zBar(r[2], big, thin(r)), h("b", { class: "qb-n", "data-ask": "sector", "data-tone": thin(r) ? null : tone(r[2]), "data-thin": thin(r) ? "1" : null }, F.pct(r[2], 1, true), thin(r) ? h("span", { class: "visually-hidden" }, " on " + F.money(r[5]) + " of premium") : null), h("span", { class: "qb-n" }, num(r[3]) === null ? DASH : F.money(r[3], true)), h("span", { class: "qb-n", "data-ask": "chg", "data-tone": tone(num(r[4]) ?? 0) }, num(r[4]) === null ? DASH : F.pct(r[4], 1, true)))))];
  }

  const steps = (lo, hi) => { const out = [], from = Math.floor(Math.log10(lo)); for (let k = from; k <= Math.log10(hi); k++) for (const m of hi / lo > 20 ? [1, 2.5, 5] : [1, 1.5, 2, 3, 5, 7]) { const q = m * 10 ** k; if (q >= lo && q <= hi) out.push(q); } return out; };
  const sides = (r) => (num(r[6]) + num(r[7]) > 0 ? F.pct(r[6], 0) + " ask, " + F.pct(r[7], 0) + " bid" : "no side stated");
  const flaggedList = (v, n) => h("ol", { class: "qb-rows is-fl" }, list(v.rows).slice(0, n).map((r) => h("li", null, v.t ? h("b", null, F.strike(r[2]) + (r[1] === "C" ? "C" : "P")) : nameLink(r[0]), h("span", { class: "qb-k" }, v.t ? F.day(r[3]) + (num(r[5]) === null ? "" : " " + MID + " " + F.time(r[5])) : F.strike(r[2]) + (r[1] === "C" ? "C " : "P ") + F.day(r[3])), sideBar(r), h("b", { class: "qb-n" }, F.money(r[4])))));
  const sideBar = (r) => h("i", { class: "qb-side", title: sides(r), "aria-label": sides(r), role: "img" }, h("i", { style: { "--w": clamp(num(r[6]) || 0, 0, 1) } }), h("i", { style: { "--w": clamp(num(r[7]) || 0, 0, 1) } }));

  function histogram(v, o) {
    const d = v.dist;
    return (el, w, animate) => {
      const H = 58, n = d.counts.length, big = Math.max(...d.counts, 1), step = w / n, x = C.lin(d.lo, d.hi, 0, w), svg = C.svgRoot(el, w, H, animate, o.label);
      d.counts.forEach((q, i) => { const hh = q ? Math.max(1.5, (q / big) * 30) : 0, mid = d.lo + ((i + 0.5) * (d.hi - d.lo)) / n; if (hh) s("rect", { x: fx(i * step + 0.75), y: fx(44 - hh), width: fx(Math.max(1, step - 1.5)), height: fx(hh), rx: 1, fill: ink(o.on(mid) ? o.color(mid) : "--s-gray"), "fill-opacity": o.on(mid) ? 0.95 : 0.55 }, svg); });
      line(svg, 0, 44, w, 44, "base");
      for (const m of o.marks) line(svg, clamp(x(m.v), 1, w - 1), m.top || 6, clamp(x(m.v), 1, w - 1), 44, null, { stroke: ink(m.color || "--label-2"), "stroke-dasharray": m.solid ? null : "5 4", "stroke-width": m.solid ? 1.6 : 1 });
      xLabels(svg, o.marks.map((m) => ({ x: clamp(x(m.v), 0, w), text: m.text, cls: m.solid ? "tx-1 tx-b" : null })).sort((a, b) => a.x - b.x), 56, 0, w);
    };
  }

  const zBar = (z, big, open) => h("i", { class: "qb-z", "aria-hidden": "true" }, h("i", { "data-tone": tone(z), "data-open": open ? "1" : null, style: { "--w": clamp(Math.abs(z) / big, 0, 1) } }));

  function movesBody(v, n) {
    const rows = list(v.rows).slice(0, n), big = Math.max(...rows.map((r) => Math.abs(r[2])), v.k || 2) * 1.02, out = [];
    const d = v.dist, host = h("div", { class: "qb-hist" });
    if (d) { mount(host, histogram(v, { label: "Every name's move in typical days", on: (m) => Math.abs(m) >= v.k, color: (m) => (m > 0 ? "--up-mark" : "--down-mark"), marks: [{ v: -v.k, text: F.signed(-v.k, 0) }, { v: 0, text: "0" }, { v: v.k, text: F.signed(v.k, 0) }] })); out.push(host); }
    out.push(rows.length ? h("ol", { class: "qb-rows is-mv" }, rows.map((r) => h("li", null, nameLink(r[0]), h("span", { class: "qb-k" }, r[3] ? "report" : ""), zBar(r[2], big), h("b", { class: "qb-n", "data-ask": "chg", "data-tone": tone(r[1]) }, F.pct(r[1], 1, true)), h("span", { class: "qb-k qb-n", "data-ask": "days" }, F.px(Math.abs(r[2]), 1) + "\u00d7")))) : quiet(v.line));
    if (v.today && v.today.row) out.push(h("p", { class: "qb-vn" }, "Today so far, " + F.int(v.today.n) + " live names: furthest " + v.today.row[0] + ", " + F.signed(v.today.row[2], 1) + " typical days."));
    return out;
  }

  const placesSaid = (m) => (m === "new" ? "New since the board before" : num(m) ? Math.abs(m) + (Math.abs(m) === 1 ? " place" : " places") + (m > 0 ? " higher" : " lower") + " than on the board before" : null);

  function screenBody(v, n) {
    const rows = list(v.rows).slice(0, n), vals = rows.map((r) => r[1]), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), at = (q) => (hi - lo ? (q - lo) / (hi - lo) : 0), o = { dp: v.dp, signed: v.signed }, out = [];
    const bar = (q) => h("i", { class: "qb-hb", "aria-hidden": "true" }, h("i", { "data-tone": v.dir ? tone(q) : v.signed && q < 0 ? "below" : null, style: { "--a": at(Math.min(0, q)), "--b": at(Math.max(0, q)) } }));
    const moved = rows.some((r) => r.length > 2), row = (t, q, i, on, m) => h("li", { "data-on": on ? "1" : null }, h("span", { class: "qb-i" }, String(i)), nameLink(t), bar(q), moved ? h("small", { class: "qb-mv", title: placesSaid(m) }, m === "new" ? "new" : num(m) ? [glyph(m > 0 ? "up" : "down"), String(Math.abs(m)), h("span", { class: "visually-hidden" }, m > 0 ? " places higher" : " places lower")] : null) : null, h("b", { class: "qb-n", "data-ask": v.column }, say(v.unit, q, o)));
    out.push(h("ol", { class: "qb-rows is-sc" + (moved ? " is-bd" : "") }, rows.map((r, i) => row(r[0], r[1], i + 1, v.t === r[0], r[2])), v.mark ? row(v.mark.t, v.mark.v, v.mark.n, true) : null));
    if (v.dist) {
      const host = h("div", { class: "qb-hist" }), edge = rows.length ? rows[rows.length - 1][1] : null, high = v.order !== "low", marks = [{ v: v.dist.median, text: "median " + say(v.unit, v.dist.median, o) }];
      if (v.mark) marks.push({ v: v.mark.v, text: v.mark.t, solid: true, color: "--label-1" });
      mount(host, histogram(v, { label: F.int(v.dist.n) + " names by " + v.title.toLowerCase(), on: (m) => edge !== null && (high ? m >= edge : m <= edge), color: (m) => (v.dir ? (m < 0 ? "--down-mark" : "--up-mark") : v.signed && m < 0 ? "--s-orange" : "--s-blue"), marks }));
      out.push(host);
    }
    return out;
  }

  const WHEN = { bmo: "before the open", amc: "after the close", unst: "time not stated" };
  const slot = (w) => (w === "bmo" || w === "amc" ? h("small", null, WHEN[w]) : null);

  function reportsBody(v) {
    const later = list(v.later);
    return [h("ol", { class: "qb-cal", style: { "--n": list(v.days).length } }, list(v.days).map((d) => h("li", null, h("p", null, h("b", null, weekday(d.d)), h("span", null, F.day(d.d)), h("em", null, d.n ? String(d.n) : DASH)),
      h("ul", null, list(d.rows).map((r) => h("li", null, nameLink(r[0]), h("span", { class: "qb-n" }, num(r[2]) === null ? DASH : say("pm", r[2], { dp: 1 })), slot(r[3])))), d.n > list(d.rows).length ? h("p", { class: "qb-k" }, "and " + (d.n - d.rows.length) + " more") : null))),
    later.length ? h("div", { class: "qb-after" }, h("p", null, "Then, the largest by date"), h("ul", null, later.map((r) => h("li", null, nameLink(r[0]), h("span", { class: "qb-k" }, F.day(r[1])))))) : null];
  }

  const weekday = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(d + "T12:00:00Z").getUTCDay()] : "");

  function eventsBody(v) {
    const row = (r) => (r[0] === "macro" ? h("li", null, h("time", null, F.time(r[1], false)), h("span", null, r[2], r[3] ? h("small", null, r[3]) : null), h("b", { class: "qb-n", title: "The previous reading" }, r[4] || "")) : h("li", null, h("time", null, "FDA"), h("span", null, nameLink(r[2]), h("small", null, [r[3], r[4]].filter(Boolean).join(", "))), null));
    const days = list(v.days).filter((d) => d.rows.length);
    return [h("ol", { class: "qb-ev", style: { "--n": Math.max(1, days.length) } }, days.map((d) => h("li", null, h("p", null, h("b", null, weekday(d.d)), h("span", null, F.day(d.d))), h("ul", null, d.rows.map(row))))),
      list(v.later).length ? h("ul", { class: "qb-rows is-lt" }, v.later.map((r) => h("li", null, nameLink(r[0]), h("span", null, [r[1], r[2]].filter(Boolean).join(", ")), h("b", { class: "qb-n" }, F.day(r[3]) + (r[4] ? " to " + F.day(r[4]) : ""))))) : null];
  }

  function partnersBody(v, n) {
    const row = ([t, r, chg]) => h("li", null, nameLink(t), h("i", { class: "qb-hb", "aria-hidden": "true" }, h("i", { style: { "--a": 0, "--b": clamp(r, 0, 1) } })), h("b", { class: "qb-n" }, F.px(r, 2)), h("span", { class: "qb-n", "data-tone": tone(chg) }, num(chg) === null ? DASH : F.pct(chg, 1, true)));
    return [h("div", { class: "qb-pair is-pt" }, h("div", null, h("p", { class: "qb-th" }, h("span", null, "Partner"), h("span", null, "Rank correlation"), h("span", null, "Day")), h("ol", { class: "qb-rows is-pt" }, list(v.rows).slice(0, n).map(row))),
      list(v.more).length ? h("div", { class: "qb-after" }, h("p", null, "Also in the group"), h("ul", null, v.more.slice(0, n * 3).map((r) => h("li", null, nameLink(r[0]), h("span", { class: "qb-n", "data-tone": tone(r[1]) }, num(r[1]) === null ? "" : F.pct(r[1], 1, true)))))) : null)];
  }

  function ledgerBody(v, n) {
    const all = v.bought + v.sold + v.unknown || 1, seg = (cls, q, label) => h("span", { class: cls, style: { "--w": q / all }, title: label + " " + F.money(q) }), rows = list(v.rows).slice(0, n), big = Math.max(...rows.map((r) => Math.abs(num(r[2]) ?? 0)), 1);
    return [h("div", { class: "qb-stack", role: "img", "aria-label": "Bought " + F.money(v.bought) + ", side unknown " + F.money(v.unknown) + ", sold " + F.money(v.sold) }, h("div", null, seg("is-buy", v.bought, "Bought"), seg("is-unk", v.unknown, "Side unknown"), seg("is-sell", v.sold, "Sold")), h("i", { class: "qb-half", "aria-hidden": "true" })),
      h("p", { class: "qb-lg is-ends" }, h("span", null, "Bought " + F.money(v.bought)), h("span", null, "Side unknown " + F.money(v.unknown)), h("span", null, "Sold " + F.money(v.sold))),
      rows.length ? h("p", { class: "qb-lg" }, "By sector: bought less sold, then premium held.") : null,
      h("ol", { class: "qb-rows is-led" }, rows.map((r) => { const q = num(r[2]); return h("li", null, h("span", null, r[0]), h("i", { class: "qb-z", "aria-hidden": "true" }, q === null ? null : h("i", { "data-tone": tone(q), "data-open": Math.abs(q) <= (r[3] || 0) ? "1" : null, style: { "--w": clamp(Math.abs(q) / big, 0, 1) } })), h("b", { class: "qb-n" }, q === null ? DASH : F.money(q, true)), h("span", { class: "qb-k qb-n" }, F.money(r[1]))); }))];
  }

  function drawCompare(v) {
    const L = list(v.series);
    return (el, w, animate) => {
      const kept = L.map((c, i) => ({ c, i })).filter((q) => Array.isArray(q.c) && q.c.length > 1);
      if (!kept.length) { el.append(quiet("No daily closes are stored for these names.")); return; }
      const H = tall(el), right = 76, top = 10, bot = 8, all = kept.flatMap((q) => q.c), lo = Math.min(0, ...all), hi = Math.max(0, ...all), pad = (hi - lo) * 0.06 || 0.01, y = C.lin(lo - pad, hi + pad, H - bot, top), n = Math.max(...kept.map((q) => q.c.length)), x = C.lin(0, n - 1, 2, w - right), svg = C.svgRoot(el, w, H, animate, "Closes over " + n + " sessions, each from zero");
      line(svg, 0, y(0), w - right, y(0), "base");
      for (const { c, i } of kept) s("path", { d: C.monoPath(c.map((q, k) => [x(k), y(q)])), class: "ln draw", stroke: ink(SERIES[i]), "stroke-width": 1.8, pathLength: 1 }, svg);
      gutterLabels(svg, kept.map(({ c, i }) => ({ y: y(c[c.length - 1]), text: v.names[i] + " " + F.pct(c[c.length - 1], 0, true), color: SERIES[i], cls: "tx-1 tx-b" })), w - right + 4, top + 2, H - bot);
      C.scrub(el, svg, { xs: Array.from({ length: n }, (_, k) => x(k)), top, bottom: H - bot, label: "Closes from zero", onMove: (k) => ({ parts: [C.part(n - 1 - k ? n - 1 - k + " sessions back" : "last close", "k"), ...kept.flatMap(({ c, i }) => [C.part(v.names[i], "k"), h("b", null, F.pct(c[k], 1, true))])], dots: kept.map(({ c, i }) => ({ x: x(k), y: y(c[k]), color: SERIES[i] })) }) });
    };
  }

  function compareBody(v) {
    const chart = h("div", { class: "qb-vc" }), n = v.names.length;
    mount(chart, drawCompare(v));
    const head = h("tr", null, h("th", { scope: "col" }, "Measure"), h("th", { scope: "col" }, "Among all names"), v.names.map((t, i) => h("th", { scope: "col", class: "qb-n" }, h("i", { class: "qb-sw", style: { "--c": "var(" + SERIES[i] + ")" }, "aria-hidden": "true" }), t)));
    const row = (r) => h("tr", null, h("th", { scope: "row" }, cap(r.label)), h("td", null, r.p.some((p) => num(p) !== null) ? h("i", { class: "qb-pl", role: "img", "aria-label": v.names.map((t, i) => (num(r.p[i]) === null ? null : t + " above " + r.p[i] + "% of names")).filter(Boolean).join(", ") }, r.p.map((p, i) => (num(p) === null ? null : h("i", { style: { "--p": p / 100, "--c": "var(" + SERIES[i] + ")" } })))) : h("span", { class: "qb-k" }, r.key === "chg" && v.moved ? F.time(v.moved) : DASH)), r.v.map((q) => h("td", { class: "qb-n" }, say(r.unit, q, r))));
    return [h("div", { class: "qb-pair" }, chart, h("div", { class: "qb-tw" }, h("table", { class: "qb-t is-cmp", "data-n": n }, h("thead", null, head), h("tbody", null, list(v.rows).map(row)))))];
  }

  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

  const TABLE = {
    name: (v) => { const d = datesOf(v); return { head: ["Session", "Close"], rows: list(v.closes).map((c, i) => [d ? F.day(d[i]) : String(i + 1), F.px(c)]).reverse() }; },
    vol: (v) => ({ head: ["Days", "Implied", "Low", "Lower quarter", "Median", "Upper quarter", "High", "Above"], rows: list(v.tenors).map((t) => [String(t.d), ...["iv", "lo", "q1", "md", "q3", "hi"].map((k) => (num(t[k]) === null ? DASH : F.pct(t[k], 1))), num(t.p) === null ? DASH : t.p + "%"]).concat(v.now ? [["30, at " + F.time(v.now.at), F.pct(v.now.v, 1), DASH, DASH, DASH, DASH, DASH, DASH]] : []) }),
    smile: (v) => ({ head: ["Strike", "Fitted volatility"], rows: list(v.curve).map((p) => [F.px(p[0], 1), F.pct(p[1], 1)]) }),
    gamma: (v) => ({ head: ["Strike", "All expiries", v.front ? F.day(v.front) : "First expiry"], rows: list(v.rows).map((r) => [F.strike(r[0]), num(r[1]) === null ? DASH : F.money(r[1], true), num(r[2]) === null ? DASH : F.money(r[2], true)]).reverse() }),
    odds: (v) => ({ head: ["Price", v.dir === "below" ? "Market, below" : "Market, at or above", "Site's model"], rows: list(v.curve).filter((_, i) => i % 3 === 0).map((p, i) => { const m = list(v.model)[i * 3], f = (q) => (v.dir === "below" ? 1 - q : q); return [F.px(p[0], 1), F.pct(f(p[1]), 1), m ? F.pct(f(m[1]), 1) : DASH]; }) }),
    flagged: (v) => ({ head: ["Time", "Name", "Contract", "Expiry", "Premium", "Side"], rows: list(v.rows).map((r) => [num(r[5]) === null ? DASH : F.time(r[5], false), r[0], F.strike(r[2]) + (r[1] === "C" ? "C" : "P"), F.day(r[3]), F.money(r[4]), sides(r)]) }),
    moves: (v) => ({ head: ["Name", "Move", "Typical days", "Report"], rows: list(v.rows).map((r) => [r[0], F.pct(r[1], 2, true), F.signed(r[2], 1), r[3] ? "yes" : ""]) }),
    screen: (v) => (v.column === "score" ? { head: ["Rank", "Name", "Score", "Change in rank"], rows: list(v.rows).map((r, i) => [String(i + 1), r[0], say(v.unit, r[1], v), r[2] === "new" ? "new" : num(r[2]) === null ? DASH : r[2] ? F.signed(r[2]) : "0"]) } : { head: ["Rank", "Name", cap(v.title)], rows: list(v.rows).map((r, i) => [String(i + 1), r[0], say(v.unit, r[1], v)]).concat(v.mark ? [[String(v.mark.n), v.mark.t, say(v.unit, v.mark.v, v)]] : []) }),
    reports: (v) => ({ head: ["Session", "Name", "Market value", "Implied, 5 days", "Time"], rows: list(v.days).flatMap((d) => list(d.rows).map((r) => [F.day(d.d), r[0], num(r[1]) === null ? DASH : F.money(r[1]), num(r[2]) === null ? DASH : say("pm", r[2]), WHEN[r[3]] || DASH])).concat(list(v.later).map((r) => [F.day(r[1]), r[0], F.money(r[2]), num(r[3]) === null ? DASH : say("pm", r[3]), DASH])) }),
    events: (v) => ({ head: ["Day", "Time", "Event", "Previous"], rows: list(v.days).flatMap((d) => d.rows.map((r) => (r[0] === "macro" ? [F.day(d.d), F.time(r[1], false), r[2] + (r[3] ? " " + MID + " " + r[3] : ""), r[4] || DASH] : [F.day(d.d), DASH, r[2] + ", " + [r[3], r[4]].filter(Boolean).join(", "), DASH]))) }),
    partners: (v) => ({ head: ["Name", "Rank correlation", "Day"], rows: list(v.rows).map((r) => [r[0], F.px(r[1], 2), num(r[2]) === null ? DASH : F.pct(r[2], 1, true)]) }),
    ledger: (v) => ({ head: ["Sector", "Premium", "Bought less sold", "Side unknown"], rows: list(v.rows).map((r) => [r[0], F.money(r[1]), num(r[2]) === null ? DASH : F.money(r[2], true), F.money(r[3])]) }),
    tide: (v) => ({ head: ["Time", "Tide", "Net calls", "Net puts"], rows: list(v.points).filter((p, i, P) => i === P.length - 1 || Math.round((p[0] - v.from) / 6e4) % 30 === 0).map((p) => [F.time(p[0], false), ...p.slice(1).map((q) => F.money(q, true))]).reverse() }),
    sectors: (v) => ({ head: ["Sector", "Fund", "Lean", "Net", "Premium", "Day"], rows: list(v.rows).map((r) => [r[1], r[0], F.pct(r[2], 1, true), num(r[3]) === null ? DASH : F.money(r[3], true), num(r[5]) === null ? DASH : F.money(r[5]), num(r[4]) === null ? DASH : F.pct(r[4], 2, true)]) }),
    compare: (v) => ({ head: ["Measure", ...v.names], rows: list(v.rows).map((r) => [cap(r.label) + (r.key === "chg" && v.moved ? ", " + F.time(v.moved) : ""), ...r.v.map((q) => say(r.unit, q, r))]) }),
  };

  const DRAW = { name: drawName, vol: drawVol, smile: drawSmile, gamma: drawGamma, odds: drawOdds, flagged: drawFlagged, tide: drawTide };
  const LEGEND = {
    gamma: (v) => [["bar", "--g-long", "Long gamma"], ["bar", "--g-short", "Short gamma"], ...(v.front ? [["bar", "--label-1", F.day(v.front) + " solid, later pale"]] : [])],
    odds: (v) => [["line", "--s-blue", "Market"], ...(v.model ? [["dash", "--s-orange", "Site's model"]] : [])],
    flagged: () => [["dot", "--s-gray", "Calls"], ["dia", "--s-gray", "Puts"], ["dot", "--up-mark", "Bullish side"], ["dot", "--down-mark", "Bearish side"]],
    smile: (v) => [["line", "--s-blue", "Fitted curve"], ...(list(v.quotes).length ? [["ring", "--label-2", "Quotes"]] : []), ...(wings(v) ? [["dia", "--s-orange", wings(v)]] : [])],
    vol: (v) => [["line", "--s-blue", "Implied"], ...(v.now ? [["ring", "--s-blue", "At " + F.time(v.now.at)]] : []), ["band", "--label-1", "Its year, middle half darker"]],
  };
  const BODY = { moves: movesBody, screen: screenBody, reports: reportsBody, events: eventsBody, partners: partnersBody, ledger: ledgerBody, compare: compareBody, sectors: sectorsBody };
  const KINDS = Object.freeze([...Object.keys(DRAW), ...Object.keys(BODY)]);

  const figures = (v) => list(v.figures).map((f) => h("div", null, h("dt", null, f.label), h("dd", null, h("b", { "data-tone": f.hue === "puts" ? tone(-(num(f.value) ?? 0)) : f.hue === "gamma" ? { up: "long", down: "short" }[tone(num(f.value) ?? 0)] : f.signed && (f.unit === "pct" || f.unit === "money" || f.unit === "num") ? tone(num(f.value) ?? 0) : null }, say(f.unit, f.value, f)), num(f.rail) === null ? null : h("i", { class: "qb-rail", "aria-hidden": "true" }, h("i", { style: { left: clamp(f.rail, 0, 100) + "%" } })), f.note ? h("small", { "data-spare": f.spare ? "1" : null }, f.note) : null)));

  function tableOf(v) {
    const t = TABLE[v.kind](v);
    return h("div", { class: "qb-tw", tabindex: "0", role: "region", "aria-label": v.title + ", as a table" }, h("table", { class: "qb-t" }, h("caption", { class: "visually-hidden" }, v.title), h("thead", null, h("tr", null, t.head.map((x, i) => h("th", { scope: "col", class: i ? "qb-n" : null }, x)))), h("tbody", null, t.rows.map((r) => h("tr", null, r.map((x, i) => (i ? h("td", { class: "qb-n" }, x) : h("th", { scope: "row" }, x))))))));
  }

  let live = [];
  const mount = (el, paint) => { const m = C.mount(el, paint); live.push(m); return m; };

  function draw(v, host, o = {}) {
    if (!v || !KINDS.includes(v.kind)) return null;
    live = [];
    host.replaceChildren();
    if (o.table) { host.append(tableOf(v)); return { redraw() {}, destroy() { host.replaceChildren(); } }; }
    if (DRAW[v.kind]) {
      const legend = LEGEND[v.kind] ? note(LEGEND[v.kind](v)) : null, el = h("div", { class: "qb-vc" }), extra = v.kind === "odds" ? byExpiry(v) : v.kind === "flagged" ? flaggedList(v, o.rows || 7) : null;
      host.append(...(v.kind === "flagged" ? [h("div", { class: "qb-pair is-fl", "data-few": v.t && list(v.rows).length < 6 ? "1" : null }, h("div", null, legend, el), extra)] : [legend, el, extra]).filter(Boolean));
      mount(el, DRAW[v.kind](v));
    } else host.append(...BODY[v.kind](v, o.rows || 10).filter(Boolean));
    const held = live;
    return { redraw: () => held.forEach((m) => m.redraw(false)), destroy: () => { held.forEach((m) => m.destroy()); host.replaceChildren(); } };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { barViews: Object.freeze({ KINDS, draw, figures, say, table: (v) => TABLE[v.kind](v) }) }));
})();
