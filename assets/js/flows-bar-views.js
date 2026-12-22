(() => {
  "use strict";
  const UI = window.FlowsUI, C = UI && UI.chart;
  if (!UI || !C || UI.barViews) return;
  const { h, s, glyph, num, clamp, F, tone, cssVar, DASH, MID } = UI, X = UI.lux || null;
  const DAY = 864e5, fx = C.fx1, list = (v) => (Array.isArray(v) ? v : []), last = (a) => a[a.length - 1];
  const TIMES = "\u00d7", PM = "\u00b1", DELTA = "\u0394";

  const INK = Object.freeze({ white: "--label-1", ice: "--ice", up: "--up", down: "--down", amber: "--warn", gold: "--lvl-flip", violet: "--lvl-pain", long: "--g-long", short: "--g-short", call: "--lvl-call", put: "--lvl-put", dim: "--label-3" });
  const PLAIN = Object.freeze({ "--ice": "--s-blue", "--up": "--up-mark", "--down": "--down-mark", "--warn": "--s-orange" });
  const LIT = new Set(["white", "ice", "up", "down", "amber"]), SERIES = ["white", "ice", "violet", "gold"];
  const token = (t) => INK[t] || t;
  const ink = (t) => cssVar(token(t)) || cssVar(PLAIN[token(t)] || "--label-2");

  const path = (g, d, o = {}) => s("path", { d, fill: "none", stroke: ink(o.tone || "white"), "stroke-width": o.w || 1.4, "stroke-opacity": o.a || null, "stroke-dasharray": o.dash || null, "clip-path": o.clip || null, "stroke-linejoin": "round", "stroke-linecap": o.cap || "round" }, g);
  const beam = (g, d, o = {}) => (X && LIT.has(o.tone || "white") ? X.beam(g, d, o) : path(g, d, o));
  const dot = (g, x, y, o = {}) => (X && LIT.has(o.tone || "white") ? X.point(g, x, y, o) : s("circle", { cx: fx(x), cy: fx(y), r: o.r || 2.2, fill: ink(o.tone || "white") }, g));
  const veil = (svg, t, a0, a1) => C.vGrad(svg, ink(t), a0, a1);
  const wide = (t) => String(t).length * 6.1 + 2;
  const text = (g, x, y, t, cls, anchor, fill) => s("text", { x: fx(x), y: fx(y), class: cls || "lx-tx-3", "text-anchor": anchor || null, text: t, style: fill ? { fill: ink(fill) } : null }, g);
  const run = (x1, y1, x2, y2) => "M" + fx(x1) + " " + fx(y1) + "L" + fx(x2) + " " + fx(y2);
  const rule = (g, x1, y1, x2, y2, cls) => s("path", { class: cls || "lx-hair", d: run(x1, y1, x2, y2) }, g);
  const poly = (pts) => pts.map((p, i) => (i ? "L" : "M") + fx(p[0]) + " " + fx(p[1])).join("");

  function say(unit, v, o = {}) {
    if (unit === "text") return v === null || v === undefined || v === "" ? DASH : String(v);
    if (num(v) === null) return DASH;
    const dp = Number.isInteger(o.dp) ? o.dp : 1;
    if (unit === "money") return F.money(v, o.signed === true);
    if (unit === "pct") return F.pct(v, dp, o.signed === true);
    if (unit === "pm") return PM + F.pct(v, dp);
    if (unit === "pts") return F.pts(v, dp) + " pts";
    if (unit === "bp") return F.signed(v * 1e4, dp) + " bp";
    if (unit === "x") return F.px(v, dp) + TIMES;
    return o.signed ? F.signed(v, dp) : F.px(v, dp);
  }
  const chance = (p) => (num(p) === null ? DASH : p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : F.pct(p, 0));

  const mark = (t, size) => (UI.asset ? UI.asset.mark(t, { size }) : h("span", { class: "qb-tile", "aria-hidden": "true" }, String(t).slice(0, 2)));
  const nameLink = (t) => h("a", { class: "qv-nm", href: "/flows/ticker/?t=" + encodeURIComponent(t) }, mark(t, 18), h("b", null, t));
  const quiet = (why) => h("p", { class: "qb-none" }, why);

  const LEAST_PLOT = 64;
  function plot(el, w, animate, label) {
    const H = Math.max(LEAST_PLOT, Math.round(el.clientHeight) || 0), svg = s("svg", { class: "lx-svg", width: w, height: H, viewBox: "0 0 " + w + " " + H, role: "img", "aria-label": label }, el);
    if (animate && !STILL.has(el) && !UI.reduced()) { el.classList.add("is-new"); setTimeout(() => el.classList.remove("is-new"), 700); }
    return [svg, H];
  }

  function along(svg, ticks, y, lo, hi, cls) {
    let end = -Infinity;
    for (const t of ticks) {
      const half = wide(t.text) / 2, x = clamp(t.x, lo + half, hi - half);
      if (Math.abs(x - t.x) > half || x - half < end + 8) continue;
      text(svg, x, y, t.text, t.cls || cls, "middle", t.fill);
      end = x + half;
    }
  }

  const steps3 = (lo, hi, said, y, top, bottom) => C.niceTicks(lo, hi, 3).filter((q) => y(q) > top && y(q) < bottom).map((q) => ({ q, t: said(q) }));
  const roomOf = (ticks) => Math.ceil(Math.max(0, ...ticks.map((k) => String(k.t).length * 7.2))) + 8;

  const AXIS_GAP = 13;
  function levels(svg, ticks, y, x0, x1, end) {
    const said = [];
    for (const k of ticks) { rule(svg, x0, y(k.q), x1, y(k.q)); if (said.some((q) => Math.abs(q - y(k.q)) < AXIS_GAP)) continue; said.push(y(k.q)); text(svg, end ? x1 + 8 : x0 - 8, y(k.q) + 3.8, k.t, "lx-tx-3 is-ax", end ? "start" : "end"); }
  }

  function stack(items, lo, hi) {
    const rows = [], put = items.map((t) => {
      const half = wide(t.text) / 2, cx = clamp(t.x, lo + half, hi - half);
      let r = rows.findIndex((q) => q.every((b) => Math.abs(b[0] - cx) > b[1] + half + 6));
      if (r < 0) r = rows.push([]) - 1;
      rows[r].push([cx, half]);
      return { ...t, cx, r };
    });
    return { rows: rows.length, draw(svg) { const g = s("g", { class: "qv-tops" }, svg); for (const t of put) text(g, t.cx, 10 + t.r * 13, t.text, t.cls || "lx-tx-2", "middle", t.fill); } };
  }

  function gutter(svg, items, x, lo, hi) {
    const kept = items.filter((q) => q && num(q.y) !== null).map((q) => ({ ...q, y0: clamp(q.y, lo, hi), y: clamp(q.y, lo, hi) }));
    for (const t of C.spread(kept, 13.5, lo, hi)) {
      if (Math.abs(t.y - t.y0) > 1.5) s("path", { class: "lx-hair", d: run(x - 9, t.y0, x - 2, t.y) }, svg);
      text(svg, x, t.y + 3.8, t.text, t.cls || "lx-tx-2", null, t.fill);
    }
  }

  const cross = (el, svg, o) => C.scrub(el, svg, { xh: 0.5, ...o });
  const key = (t) => C.part(t, "k"), val = (t, k) => h("b", k ? { "data-tone": k } : null, t);

  function datesOf(v) {
    if (!v.first || !Array.isArray(v.gaps)) return null;
    let ms = Date.parse(v.first + "T00:00:00Z");
    return [v.first, ...v.gaps.map((g) => new Date((ms += g * DAY)).toISOString().slice(0, 10))];
  }

  const LEVELS = [["call", "Call"], ["flip", "Flip"], ["put", "Put"], ["pain", "Pain"]], LVL = { call: "call", put: "put", flip: "gold", pain: "violet" };
  const levelText = (k, v) => (k === "flip" ? F.px(v) : F.strike(v));

  function drawName(v) {
    const days = datesOf(v), c = list(v.closes), lv = v.levels || {};
    return (el, w, animate) => {
      if (c.length < 2) { el.append(quiet(v.note || "No daily closes are stored.")); return; }
      const now = num(v.px) ?? last(c), [svg, H] = plot(el, w, animate, v.t + ", " + c.length + " daily closes, now " + F.px(now)), right = 82, top = 12, bot = 18, fwd = v.band ? clamp(w * 0.17, 44, 130) : 0, x1 = w - right - fwd;
      let lo = Math.min(...c, now), hi = Math.max(...c, now);
      if (v.band) { lo = Math.min(lo, v.band.lo); hi = Math.max(hi, v.band.hi); }
      const span = hi - lo || hi * 0.02, near = LEVELS.filter(([k]) => num(lv[k]) !== null && lv[k] >= lo - span * 0.16 && lv[k] <= hi + span * 0.16);
      for (const [k] of near) { lo = Math.min(lo, lv[k]); hi = Math.max(hi, lv[k]); }
      const pad = (hi - lo) * 0.05, y = C.lin(lo - pad, hi + pad, H - bot, top), x = C.lin(0, c.length - 1, 0, x1);
      if (v.band) {
        const at = (q, k) => [x1 + fwd * q, y(now + (v.band[k] - now) * Math.sqrt(q))], q = Array.from({ length: 25 }, (_, i) => i / 24), up = q.map((i) => at(i, "hi")), dn = q.map((i) => at(i, "lo"));
        s("path", { d: poly(up) + poly([...dn].reverse()).replace("M", "L") + "Z", fill: ink("ice"), "fill-opacity": 0.13 }, svg);
        path(svg, poly(up), { tone: "ice", w: 1, a: 0.6 });
        path(svg, poly(dn), { tone: "ice", w: 1, a: 0.6 });
        text(svg, x1 + 4, H - 5, PM + F.pct(Math.log(v.band.hi / now), 1) + ", " + v.band.n + " sessions", "lx-tx-3", null, "ice");
      }
      for (const [k] of near) path(svg, run(0, y(lv[k]), w - right, y(lv[k])), { tone: LVL[k], w: 1, a: 0.75, dash: "1 3" });
      const line = C.monoPath(c.map((p, i) => [x(i), y(p)]));
      s("path", { d: line + "L" + fx(x1) + " " + (H - bot) + "L0 " + (H - bot) + "Z", fill: veil(svg, "white", 0.12, 0) }, svg);
      beam(svg, line, { w: 1.4, k: 0.45 });
      if (Math.abs(last(c) - now) > 1e-9) path(svg, run(x1, y(last(c)), x1, y(now)), { w: 1.4 });
      dot(svg, x1, y(now), { r: 2.6, k: 1 });
      gutter(svg, [{ y: y(now), text: F.px(now), cls: "lx-tx-1" }, ...near.map(([k, label]) => ({ y: y(lv[k]), text: label + " " + levelText(k, lv[k]), fill: LVL[k] }))], w - right + 10, top, H - bot - 8);
      if (days) along(svg, C.dateTicks(days, (i) => x(i), 5, 2, x1, w < 420).map((t) => ({ x: x(t.i), text: t.text })), H - 5, 0, x1 - 6);
      cross(el, svg, { xs: c.map((_, i) => x(i)), top, bottom: H - bot, label: v.t + " daily closes", onMove: (i) => ({ parts: [key(days ? F.day(days[i]) : c.length - 1 - i + " sessions back"), val(F.px(c[i]))], dots: [{ x: x(i), y: y(c[i]), color: "--label-1", r: 3 }] }) });
    };
  }

  function drawVol(v) {
    const T = list(v.tenors);
    return (el, w, animate) => {
      if (T.length < 2) { el.append(quiet("No term of implied volatility is stored.")); return; }
      const [svg, H] = plot(el, w, animate, v.t + " implied volatility by days to expiry, against its own year"), right = 92, bot = 18, here = T[0].d <= 30 && last(T).d >= 30;
      const now = here && v.now && num(v.now.v) !== null ? v.now.v : null, core = T.flatMap((t) => [t.q1, t.md, t.q3, t.iv]).concat(now).filter((q) => num(q) !== null), ends = T.flatMap((t) => [t.lo, t.hi]).filter((q) => num(q) !== null);
      let lo = Math.min(...core), hi = Math.max(...core);
      const wing = (hi - lo) * 0.5 || 0.02;
      lo = Math.max(lo - wing, Math.min(lo, ...ends));
      hi = Math.min(hi + wing, Math.max(hi, ...ends));
      const room = hi - lo, refs = [["rv", "realised"], ["model", "site's model"]].filter(([k]) => here && num(v[k]) !== null).map(([k, label]) => ({ k, v: v[k], label, off: v[k] > hi + room * 0.35 ? 1 : v[k] < lo - room * 0.35 ? -1 : 0 }));
      for (const r of refs) if (!r.off) { lo = Math.min(lo, r.v); hi = Math.max(hi, r.v); }
      const top = refs.length ? 26 : 12, pad = (hi - lo) * 0.07, y = C.lin(Math.max(0, lo - pad), hi + pad, H - bot, top), ticks = steps3(lo, hi, (q) => F.pct(q, 0), y, top, H - bot - 4), left = roomOf(ticks), x = C.scale("log", T[0].d, last(T).d, left + 6, w - right), band = (a, b) => C.monoPath(T.map((t) => [x(t.d), y(t[a])])) + "L" + C.monoPath([...T].reverse().map((t) => [x(t.d), y(t[b])])).slice(1) + "Z", known = (...k) => T.every((t) => k.every((q) => num(t[q]) !== null));
      levels(svg, ticks, y, left, w - right);
      if (known("lo", "hi")) s("path", { d: band("hi", "lo"), fill: ink("white"), "fill-opacity": 0.05, "clip-path": C.clipRect(svg, 0, top - 6, w, H - bot - top + 6) }, svg);
      if (known("q1", "q3")) s("path", { d: band("q3", "q1"), fill: ink("white"), "fill-opacity": 0.1 }, svg);
      if (known("md")) path(svg, C.monoPath(T.map((t) => [x(t.d), y(t.md)])), { tone: "dim", w: 1, dash: "1 3" });
      beam(svg, C.monoPath(T.map((t) => [x(t.d), y(t.iv)])), { tone: "ice", w: 1.6, k: 0.7 });
      for (const t of T) dot(svg, x(t.d), y(t.iv), { tone: "ice", r: 2, k: 0.3 });
      const x30 = here ? x(30) : 0;
      let lead = left;
      for (const r of refs) {
        const t = r.label + " " + F.pct(r.v, 0) + (r.off > 0 ? " \u2191" : r.off < 0 ? " \u2193" : ""), dash = r.k === "model" ? "3 2" : null;
        path(svg, run(lead, 8, lead + 13, 8), { w: 1.6, dash });
        text(svg, lead + 18, 11.8, t, "lx-tx-2");
        lead += 18 + wide(t) + 14;
        if (!r.off) path(svg, run(x30 - 8, y(r.v), x30 + 8, y(r.v)), { w: 1.8, dash });
      }
      if (now !== null) { const t30 = T.find((t) => t.d === 30); if (t30) path(svg, run(x30, y(t30.iv), x30, y(now)), { tone: "ice", w: 1.2 }); s("circle", { cx: fx(x30), cy: fx(y(now)), r: 3.4, fill: ink("--lx-void"), stroke: ink("ice"), "stroke-width": 1.5 }, svg); }
      gutter(svg, [{ y: y(last(T).iv), text: F.pct(last(T).iv, 0) + " implied", cls: "lx-tx-1", fill: "ice" }, known("md") ? { y: y(last(T).md), text: F.pct(last(T).md, 0) + " its median", cls: "lx-tx-3" } : null], w - right + 10, top, H - bot);
      along(svg, T.map((t) => ({ x: x(t.d), text: t.d + "d" })), H - 5, left, w - right + 12);
      cross(el, svg, { xs: T.map((t) => x(t.d)), top, bottom: H - bot, label: v.t + " implied volatility by days to expiry", onMove: (i) => { const t = T[i]; return { parts: [key(t.d + " days"), val(F.pct(t.iv, 1)), num(t.p) === null ? null : key("above " + F.int(t.p) + "% of its year"), num(t.md) === null ? null : key("median " + F.pct(t.md, 1))], dots: [{ x: x(t.d), y: y(t.iv), color: token("ice"), r: 3 }] }; } });
    };
  }

  const volAt = (K, k) => { let i = 1; while (i < K.length - 1 && K[i][0] < k) i++; const [a, b] = [K[i - 1], K[i]]; return a[1] + ((b[1] - a[1]) * (k - a[0])) / (b[0] - a[0] || 1); };
  const spotName = "quotes' spot";

  function drawSmile(v) {
    const K = list(v.curve), Q = list(v.ticks).filter((q) => num(q[1]) !== null && num(q[2]) !== null);
    return (el, w, animate) => {
      if (K.length < 3) { el.append(quiet("No fitted curve is stored.")); return; }
      const [svg, H] = plot(el, w, animate, v.t + " implied volatility by strike for " + F.day(v.exp) + ", with each quote from bid to ask"), top = 28, bot = 18, xs = K.map((p) => p[0]), cut = K.map((p) => p[1]), floor = Math.min(...cut), roof = Math.max(...cut), room = roof - floor || 0.02;
      const lo = Math.max(0, Math.min(floor - room * 0.12, ...Q.map((q) => Math.max(q[1], floor - room * 0.35)))), hi = Math.max(roof + room * 0.08, ...Q.map((q) => Math.min(q[2], roof + room * 0.35))), y = C.lin(lo, hi, H - bot, top), inside = (k) => k >= xs[0] && k <= last(xs);
      const ticks = steps3(lo, hi, (q) => F.pct(q, 0), y, top + 4, H - bot - 4), edge = w - roomOf(ticks), x = C.lin(xs[0], last(xs), 2, edge - 2);
      levels(svg, ticks, y, 0, edge, true);
      const cage = C.clipRect(svg, 0, top - 6, edge, H - bot - top + 8);
      for (const [k, b, a] of Q) if (inside(k)) { const m = volAt(K, k), holds = m >= b - 1e-9 && m <= a + 1e-9; s("path", { d: run(x(k), y(b), x(k), y(a)), stroke: ink(holds ? "white" : "dim"), "stroke-opacity": holds ? 0.95 : 0.55, "stroke-width": holds ? 2 : 1.2, fill: "none", "clip-path": cage, class: holds ? "is-in" : "is-out" }, svg); }
      beam(svg, C.monoPath(K.map((p) => [x(p[0]), y(p[1])])), { tone: "ice", w: 1.6, k: 0.7 });
      const tops = [];
      if (num(v.spot) !== null && inside(v.spot)) { rule(svg, x(v.spot), top - 4, x(v.spot), H - bot, "lx-ref"); tops.push({ x: x(v.spot), text: spotName + " " + F.px(v.spot), cls: "lx-tx-1" }); }
      for (const [k, word] of [[v.put25, "put"], [v.call25, "call"]]) if (num(k) !== null && inside(k)) { const m = volAt(K, k); if (y(m) > top + 8) path(svg, run(x(k), top - 2, x(k), y(m) - 6), { tone: "ice", w: 1, a: 0.45 }); dot(svg, x(k), y(m), { tone: "ice", r: 2.8, k: 0.9 }); tops.push({ x: x(k), text: "25" + DELTA + " " + word + " " + F.pct(m, 0), fill: "ice" }); }
      stack(tops, 0, w).draw(svg);
      along(svg, C.niceTicks(xs[0], last(xs), w < 420 ? 4 : 7).map((k) => ({ x: x(k), text: F.strike(k) })), H - 5, 0, edge + 6);
      cross(el, svg, { xs: xs.map((k) => x(k)), top, bottom: H - bot, label: v.t + " implied volatility by strike", onMove: (i) => { const near = Q.length ? Q.reduce((a, b) => (Math.abs(b[0] - xs[i]) < Math.abs(a[0] - xs[i]) ? b : a)) : null; return { parts: [key("strike " + F.px(xs[i], 1)), val(F.pct(K[i][1], 1)), near && Math.abs(near[0] - xs[i]) < (last(xs) - xs[0]) / 60 ? key(F.strike(near[0]) + " quoted " + F.pct(near[1], 1) + " to " + F.pct(near[2], 1)) : null], dots: [{ x: x(xs[i]), y: y(K[i][1]), color: token("ice"), r: 3 }] }; } });
    };
  }

  function drawGamma(v) {
    const R = list(v.rows).filter((r) => num(r[0]) !== null), lv = v.levels || {}, here = num(v.now) ?? num(v.spot);
    return (el, w, animate) => {
      if (!R.length) { el.append(quiet("No strike carries a reading.")); return; }
      const [svg, H] = plot(el, w, animate, v.t + " dealer gamma by strike, on the feed's convention"), bot = 18, left = 44, n = R.length, step = (w - left) / n, bw = clamp(step * 0.46, 2, 14), x = (i) => left + step * (i + 0.5);
      const at = (p) => { let i = 0; while (i < n - 1 && R[i + 1][0] <= p) i++; const a = R[i], b = R[Math.min(n - 1, i + 1)]; return p <= R[0][0] ? x(0) - Math.min(step / 2, 8) : p >= R[n - 1][0] ? x(n - 1) + Math.min(step / 2, 8) : x(i) + ((p - a[0]) / (b[0] - a[0] || 1)) * step; };
      const marks = LEVELS.filter(([k]) => num(lv[k]) !== null).map(([k, label]) => ({ x: at(lv[k]), text: (lv[k] < R[0][0] ? "\u2190 " : "") + label + " " + levelText(k, lv[k]) + (lv[k] > R[n - 1][0] ? " \u2192" : ""), fill: LVL[k] }));
      if (here !== null) marks.unshift({ x: at(here), text: F.px(here), cls: "lx-tx-1" });
      const lay = stack(marks, left, w), top = 10 + lay.rows * 13, vals = R.map((r) => num(r[1]) ?? 0), neg = Math.min(0, ...vals), pos = Math.max(0, ...vals), big = Math.max(-neg, pos, 1), y = C.lin(neg < 0 ? neg - big * 0.05 : 0, pos + big * 0.05, H - bot, top);
      const axis = [];
      for (const q of C.niceTicks(neg, pos, 3)) if (Math.abs(q) > big * 0.02) { rule(svg, left, y(q), w, y(q)); if (axis.some((a) => Math.abs(a - y(q)) < AXIS_GAP)) continue; axis.push(y(q)); text(svg, 0, y(q) + 3.8, F.money(q)); }
      for (const m of marks) path(svg, run(m.x, top - 2, m.x, H - bot), { tone: m.fill || "white", w: 1, a: m.fill ? 0.6 : 0.95, dash: m.fill ? "1 3" : null });
      lay.draw(svg);
      s("path", { class: "lx-rule-l", d: run(left, y(0), w, y(0)) }, svg);
      R.forEach((r, i) => {
        if (num(r[1]) === null) { s("path", { d: run(x(i) - 3, y(0), x(i) + 3, y(0)), stroke: ink("dim"), "stroke-width": 2, "stroke-dasharray": "1.5 1.5", class: "is-null" }, svg); return; }
        const bar = (q, o) => { const a = y(Math.max(0, q)), b = y(Math.min(0, q)); s("rect", { x: fx(x(i) - bw / 2), y: fx(a), width: fx(bw), height: fx(Math.max(1, b - a)), rx: 1, fill: ink(r[1] >= 0 ? "long" : "short"), "fill-opacity": o }, svg); };
        bar(r[1], 0.42);
        if (v.front && num(r[2]) !== null && r[2] !== 0 && Math.sign(r[2]) === Math.sign(r[1])) bar(Math.abs(r[2]) > Math.abs(r[1]) ? r[1] : r[2], 1);
      });
      along(svg, R.map((r, i) => ({ x: x(i), text: F.strike(r[0]) })), H - 5, left, w);
      cross(el, svg, { xs: R.map((_, i) => x(i)), top, bottom: H - bot, label: v.t + " dealer gamma by strike", onMove: (i) => { const r = R[i]; return { parts: [key("strike " + F.strike(r[0])), num(r[1]) === null ? key("no reading") : val(F.money(r[1], true) + " per 1%"), num(r[2]) === null || !v.front ? null : key(F.money(r[2], true) + " in " + F.day(v.front))] }; } });
    };
  }

  const slope = (K, A, S, n) => A.map((_, i) => { const a = Math.max(0, i - n), b = Math.min(K.length - 1, i + n); return Math.max(0, ((A[a] - A[b]) / (K[b] - K[a] || 1)) * S); });

  function answered(v, K) {
    const lo = K[0], hi = last(K), m = list(v.marks), k = num(v.k);
    if (v.kind2 === "where") return Array.isArray(v.band) && num(v.band[1]) !== null && num(v.band[3]) !== null ? [[v.band[1], v.band[3]]] : [];
    if (v.kind2 === "between") return [[m[0], m[1]]];
    if (v.kind2 === "outside") return [[lo, m[0]], [m[1], hi]];
    if (k === null) return [];
    const under = v.kind2 === "below" || (v.kind2 === "touch" && num(v.spot) !== null && k < v.spot) || (v.kind === "contract" && v.right === "P");
    return under ? [[lo, k]] : [[k, hi]];
  }

  function drawOdds(v) {
    const S = list(v.hill).filter((p) => Array.isArray(p) && p.length > 2 && p.every((q) => num(q) !== null)), K = S.map((p) => p[0]), D = S.map((p) => p[2]), own = list(v.own).length === S.length && S.length ? slope(K, v.own, v.spot, 3) : null, kind = v.kind2 || (v.right === "P" ? "below" : "above"), here = num(v.now) ?? num(v.spot), nowSaid = v.live || num(v.now) !== null ? " now" : "";
    return (el, w, animate) => {
      if (S.length < 5) { el.append(quiet("No curve is stored for this expiry.")); return; }
      const said = v.figures.find((f) => f.k === "odds" || f.k === "quotes"), [svg, H] = plot(el, w, animate, v.title + (said && kind !== "where" ? ": " + said.value : "")), bot = 18, x = C.lin(K[0], last(K), 0, w), big = Math.max(...D, ...(own || [0])) || 1, base = H - bot, seen = (q) => num(q) !== null && q > K[0] && q < last(K);
      const levels = list(v.marks).slice(0, 2).map((q, i) => ({ q, even: v.kind === "contract" && i === 1 })).filter((m) => seen(m.q) && Math.abs(m.q - here) >= here * 5e-4), tags = levels.map((m) => ({ x: x(m.q), text: m.even ? "breakeven " + F.px(m.q) : F.strike(m.q), cls: "lx-tx-1", fill: "ice" })).concat(seen(here) ? [{ x: x(here), text: F.px(here) + nowSaid, cls: "lx-tx-1" }] : []);
      const lay = stack(tags, 0, w), top = 14 + Math.max(1, lay.rows) * 13, y = C.lin(0, big * 1.04, base, top);
      const line = C.monoPath(S.map((p) => [x(p[0]), y(p[2])])), full = line + "L" + fx(w) + " " + base + "L0 " + base + "Z", parts = answered(v, K).map(([a, b]) => [clamp(x(a), 0, w), clamp(x(b), 0, w)]).filter(([a, b]) => b > a), slit = ([a, b]) => C.clipRect(svg, a, 0, b - a, H), faint = kind === "touch";
      s("path", { d: full, fill: ink("white"), "fill-opacity": 0.045 }, svg);
      for (const p of parts) s("path", { d: full, fill: veil(svg, "ice", faint ? 0.2 : 0.55, faint ? 0.05 : 0.14), "clip-path": slit(p), class: "is-asked" }, svg);
      const kq = Array.isArray(v.kq) ? v.kq.map((q) => clamp(x(q), 0, w)) : [0, w], held = C.clipRect(svg, kq[0], 0, kq[1] - kq[0], H);
      for (const [a, b] of [[0, kq[0]], [kq[1], w]]) if (b - a > 2) path(svg, line, { tone: "ice", w: 1, a: 0.55, dash: "1 3", clip: slit([a, b]) });
      path(svg, line, { tone: "ice", w: 1.2, a: 0.75, clip: held });
      if (!faint) for (const p of parts) beam(svg, line, { tone: "ice", w: 1.7, k: 0.8, clip: slit([Math.max(p[0], kq[0]), Math.min(p[1], kq[1])]) });
      s("path", { class: "lx-rule-l", d: run(0, base, w, base) }, svg);
      if (own) {
        const O = own.map((q, i) => [x(K[i]), y(q)]);
        path(svg, C.monoPath(O), { tone: "white", w: 1, a: 0.7, dash: "4 3" });
      }
      if (seen(here)) path(svg, run(x(here), top - 4, x(here), base), { w: 1, a: 0.95 });
      for (const m of levels) beam(svg, run(x(m.q), top - 4, x(m.q), base), { tone: "ice", w: m.even ? 1 : 1.4, k: m.even ? 0 : 0.8, cap: "butt", dash: m.even ? "1 3" : null });
      lay.draw(svg);
      if (said && kind !== "where" && !faint) {
        const lay = (at, t, cls, fill) => { const tw = String(t).length * 8.4; let a = 0, q = 0; for (const p of S) { const px = x(p[0]); if (at.some(([l, r]) => px >= l && px <= r)) { a += p[2]; q += p[2] * px; } } const cx = a ? q / a : 0, h1 = base - y(Math.max(...S.filter((p) => Math.abs(x(p[0]) - cx) < tw / 2).map((p) => p[2]), 0)), fits = at.some(([l, r]) => r - l > tw + 6 && cx - tw / 2 > l && cx + tw / 2 < r); if (a && fits && h1 > 24 && Math.abs(cx - x(here)) > tw / 2 + 3) text(svg, cx, base - 9, t, cls, "middle", fill); };
        lay(parts, said.value, "qv-in");
        const under = v.figures.filter((f) => f.k === "odds")[1];
        if (kind === "either" && under) lay([[0, clamp(x(v.k), 0, w)]], under.value, "qv-in is-rest");
      }
      along(svg, C.niceTicks(K[0], last(K), w < 420 ? 4 : 8).map((k) => ({ x: x(k), text: F.strike(k) })), H - 5, 10, w - 10);
      const under = kind === "below" || (v.read && v.read.dir === "below");
      cross(el, svg, { xs: S.map((p) => x(p[0])), top, bottom: base, label: "The chance by price for " + v.t, onMove: (i) => { const p = under ? 1 - S[i][1] : S[i][1], q = own ? (under ? 1 - v.own[i] : v.own[i]) : null, off = Array.isArray(v.kq) && (K[i] < v.kq[0] || K[i] > v.kq[1]); return { parts: [key((under ? "below " : "above ") + F.px(K[i], K[i] < 10 ? 2 : 1)), val(chance(p)), q === null ? null : key("model " + chance(q)), off ? key("past the quotes") : null], dots: [{ x: x(K[i]), y: y(D[i]), color: token("ice"), r: 3 }] }; } });
    };
  }

  const window9 = (all, i, n) => { const from = clamp(i - n + 3, 0, Math.max(0, all.length - n)); return all.slice(from, from + n); };
  function byDate(v) {
    const all = list(v.by).filter((b) => num(b.p) !== null);
    if (all.length < 2 || v.kind2 === "where") return null;
    const on = all.findIndex((b) => b.e === v.exp), near = window9(all, on, 6);
    return h("ol", { class: "qv-by", "aria-label": "The same chance by stored date" }, window9(all, on, 9).map((b) => h("li", { "data-on": b.e === v.exp ? "1" : null, "data-far": near.includes(b) ? null : "1" }, h("b", { "data-ask": "none" }, chance(b.p)), h("i", { style: { "--p": clamp(b.p, 0, 1) }, "aria-hidden": "true" }), h("span", null, F.day(b.e)))));
  }

  function drawQuote(v) {
    return (el, w, animate) => {
      const all = [v.bid, v.ask, v.fair].filter((q) => num(q) !== null), [svg] = plot(el, w, animate, "Bid " + F.px(v.bid) + ", ask " + F.px(v.ask) + (num(v.fair) === null ? "" : ", on the curve " + F.px(v.fair))), span = Math.max(...all) - Math.min(...all) || v.ask * 0.02 || 0.05, lo = Math.max(0, Math.min(...all) - span * 0.9), hi = Math.max(...all) + span * 0.9, x = C.lin(lo, hi, 2, w - 2), y = 44;
      s("path", { class: "lx-rule-l", d: run(0, y, w, y) }, svg);
      beam(svg, run(x(v.bid), y, x(v.ask), y), { w: 2, k: 0.6, cap: "butt" });
      for (const [q, word, end] of [[v.bid, "bid", "end"], [v.ask, "ask", "start"]]) { path(svg, run(x(q), y - 9, x(q), y), { w: 1.6, cap: "butt" }); text(svg, clamp(x(q) + (end === "end" ? 3 : -3), end === "end" ? 40 : 0, end === "end" ? w : w - 40), y - 14, word + " " + F.px(q), "lx-tx-1", end); }
      if (num(v.fair) !== null) { beam(svg, run(x(v.fair), y, x(v.fair), y + 12), { tone: "ice", w: 1.8, k: 0.9, cap: "butt" }); const t = "curve " + F.px(v.fair), half = wide(t) / 2; text(svg, clamp(x(v.fair), half, w - half), y + 24, t, "lx-tx-1", "middle", "ice"); }
    };
  }

  function contractBody(v) {
    const chart = h("div", { class: "qv-c is-bleed" }), quote = h("div", { class: "qv-c is-quote" }), G = list(v.greeks), two = num(v.bid) !== null && num(v.ask) !== null;
    if (list(v.hill).length) mount(chart, drawOdds(v)); else chart.append(quiet(v.note || "No sound curve is stored for this expiry."));
    if (two) mount(quote, drawQuote(v));
    const aside = two || G.length ? h("div", { class: "qv-side" }, two ? quote : null, G.length ? h("dl", { class: "qv-greeks" }, G.map(([k, t, per]) => h("div", null, h("dt", null, k), h("dd", { "data-ask": { Delta: "deltaT", Gamma: "gammaT", Vega: "vegaT", Theta: "thetaT" }[k] || "none" }, t), h("dd", { class: "is-per" }, per)))) : null) : null;
    return [h("div", { class: "qv-pair" + (aside ? " is-contract" : "") }, chart, aside)];
  }

  function drawMove(v) {
    const R = list(v.rows), c = list(v.closes);
    return (el, w, animate) => {
      if (!R.length) { el.append(quiet(v.note || "No move is stored.")); return; }
      const [svg, H] = plot(el, w, animate, v.t + ", one standard deviation either way over " + R.map((r) => r[0]).join(", ") + " sessions"), top = 22, bot = 18, far = last(R), S = v.spot, lo = Math.min(...c, far[2]), hi = Math.max(...c, far[3]), pad = (hi - lo) * 0.06, y = C.lin(lo - pad, hi + pad, H - bot, top), ticks = steps3(lo, hi, F.strike, y, top, H - bot - 4), left = roomOf(ticks), x0 = c.length > 1 ? left + (w - left) * 0.28 : left + 6, x = C.lin(0, far[0], x0, w - 54), at = (q, k) => [x(q), y(S * Math.exp((k * Math.log(far[3] / S) * Math.sqrt(q)) / Math.sqrt(far[0])))], q = Array.from({ length: 43 }, (_, i) => (i / 42) ** 2 * far[0]), up = q.map((i) => at(i, 1)), dn = q.map((i) => at(i, -1));
      levels(svg, ticks, y, left, w);
      s("path", { d: poly(up) + poly([...dn].reverse()).replace("M", "L") + "Z", fill: ink("ice"), "fill-opacity": 0.1 }, svg);
      for (const p of [up, dn]) path(svg, poly(p), { tone: "ice", w: 1.2, a: 0.8 });
      path(svg, run(x0, y(S), x(far[0]), y(S)), { w: 1, a: 0.5, dash: "1 3" });
      if (c.length > 1) beam(svg, C.monoPath(c.map((p, i) => [C.lin(0, c.length - 1, left, x0)(i), y(p)])), { w: 1.4, k: 0.4 });
      const said = [];
      for (const [n, m, a, b] of [...R].sort((p, q) => (q[0] === v.n) - (p[0] === v.n))) {
        const on = n === v.n, px = x(n), t = PM + F.pct(m, 1), half = wide(t) / 2, at = Math.min(px, w - half);
        beam(svg, run(px, y(b), px, y(a)), { tone: "ice", w: on ? 2 : 1.2, k: on ? 1 : 0, a: on ? null : 0.7, cap: "butt" });
        if (said.some(([c, r]) => Math.abs(c - at) < r + half + 6)) continue;
        said.push([at, half]);
        text(svg, at, 10, t, on ? "lx-tx-1" : "lx-tx-2", "middle", on ? "ice" : null);
      }
      dot(svg, x0, y(S), { r: 2.6, k: 1 });
      along(svg, [{ x: x0, text: F.px(S), cls: "lx-tx-1" }, ...R.map((r, i) => ({ x: x(r[0]), text: r[0] + (i === R.length - 1 ? " sessions" : ""), cls: r[0] === v.n ? "lx-tx-1" : "lx-tx-3" }))], H - 5, left, w);
      cross(el, svg, { xs: R.map((r) => x(r[0])), top, bottom: H - bot, label: v.t + " implied move by sessions", onMove: (i) => { const [n, m, a, b] = R[i]; return { parts: [key(n + (n === 1 ? " session" : " sessions")), val(PM + F.pct(m, 1)), key(F.px(a) + " to " + F.px(b))] }; } });
    };
  }

  function drawPast(v) {
    const P = list(v.past), sd = num(v.sd);
    return (el, w, animate) => {
      if (!P.length) { el.append(quiet("No past report is stored for " + v.t + ".")); return; }
      const [svg, H] = plot(el, w, animate, v.t + ", its move at each of the last " + P.length + " reports" + (sd === null ? "" : ", against " + F.pct(sd, 1) + " priced now")), top = 18, bot = 46, right = sd === null ? 4 : 86, big = Math.max(...P.map((p) => Math.abs(p[1])), sd || 0) || 0.01, y = C.lin(-big, big, H - bot, top), step = (w - right) / P.length, x = (i) => step * (i + 0.5), bw = clamp(step * 0.3, 3, 12);
      if (sd !== null) { s("rect", { x: 0, y: fx(y(sd)), width: fx(w - right), height: fx(y(-sd) - y(sd)), fill: ink("ice"), "fill-opacity": 0.1 }, svg); for (const q of [sd, -sd]) path(svg, run(0, y(q), w - right, y(q)), { tone: "ice", w: 1.2, a: 0.85 }); gutter(svg, [{ y: y(sd), text: PM + F.pct(sd, 1) + " now", cls: "lx-tx-1", fill: "ice" }], w - right + 8, top, H - bot); }
      s("path", { class: "lx-rule-l", d: run(0, y(0), w - right, y(0)) }, svg);
      const clear = (m) => { const up = m >= 0, at = up ? y(m) - 5 : y(m) + 12, line = sd === null ? null : y(up ? sd : -sd); return line !== null && line > at - 11 && line < at + 4 ? (up ? line - 4 : line + 12) : at; };
      P.forEach(([, m], i) => { const t = tone(m) || "dim"; s("rect", { x: fx(x(i) - bw / 2), y: fx(Math.min(y(0), y(m))), width: fx(bw), height: fx(Math.max(1, Math.abs(y(m) - y(0)))), rx: 1, fill: ink(t), "fill-opacity": sd !== null && Math.abs(m) > sd ? 1 : 0.55 }, svg); if (step > 42) text(svg, x(i), clear(m), F.pct(m, 1, true), "lx-tx-2", "middle"); });
      along(svg, P.map((p, i) => ({ x: x(i), text: F.day(p[0]) })), H - 18, 0, w - right);
      along(svg, P.map((p, i) => ({ x: x(i), text: i && P[i - 1][0].slice(0, 4) === p[0].slice(0, 4) ? "" : p[0].slice(0, 4), cls: "lx-tx-2" })).filter((t) => t.text), H - 4, 0, w - right);
      cross(el, svg, { xs: P.map((_, i) => x(i)), top, bottom: H - bot, first: true, label: v.t + " past report moves", onMove: (i) => ({ parts: [key(F.day(P[i][0]) + ", " + P[i][0].slice(0, 4)), val(F.pct(P[i][1], 1, true), tone(P[i][1])), sd === null ? null : key(F.px(Math.abs(P[i][1]) / sd, 1) + TIMES + " what is priced now")] }) });
    };
  }

  function hourTicks(from, to, x, w) {
    const out = [];
    for (let m = Math.ceil(from / 36e5) * 36e5; m <= to; m += 36e5) out.push({ x: x(m), text: F.time(m, false) });
    return w < 420 ? out.filter((_, i) => i % 2 === 0) : out;
  }

  function drawTide(v) {
    const P = list(v.points).filter((p) => Array.isArray(p) && p.length > 3 && p.every((q) => num(q) !== null));
    return (el, w, animate) => {
      if (P.length < 2) { el.append(quiet("No tide is stored for the session.")); return; }
      const end = last(P), [svg, H] = plot(el, w, animate, "Net calls and net puts from " + F.time(P[0][0]) + " to " + F.time(end[0]) + "; the tide between them is " + F.money(end[1], true)), right = 92, top = 10, bot = 18, from = Math.min(num(v.from) ?? P[0][0], P[0][0]), to = Math.max(num(v.to) ?? end[0], end[0]), all = P.flatMap((p) => [p[2], p[3]]).concat(0), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.06 || 1, y = C.lin(lo - pad, hi + pad, H - bot, top), ticks = steps3(lo, hi, F.money, y, top, H - bot - 4), left = roomOf(ticks), x = C.lin(from, to, left, w - right), way = (k) => poly(P.map((p) => [x(p[0]), y(p[k])]));
      levels(svg, ticks, y, left, w - right);
      s("path", { class: "lx-rule-l", d: run(left, y(0), w - right, y(0)) }, svg);
      const area = way(2) + poly([...P].reverse().map((p) => [x(p[0]), y(p[3])])).replace("M", "L") + "Z", over = C.clipRect(svg, 0, 0, w, H), t = tone(end[1]) === "down" ? "down" : "up";
      s("path", { d: area, fill: ink(t), "fill-opacity": 0.13, "clip-path": over }, svg);
      const hatch = P.filter((_, i) => i % Math.max(1, Math.round((P.length * 9) / Math.max(1, x(end[0]) - x(P[0][0])))) === 0);
      s("path", { d: hatch.map((p) => run(x(p[0]), y(p[2]), x(p[0]), y(p[3]))).join(""), stroke: ink(t), "stroke-opacity": 0.28, fill: "none" }, svg);
      beam(svg, way(3), { tone: "down", w: 1.4, k: 0.4 });
      beam(svg, way(2), { tone: "up", w: 1.4, k: 0.4 });
      beam(svg, run(x(end[0]), y(end[2]), x(end[0]), y(end[3])), { tone: t, w: 2, k: 0.9, cap: "butt" });
      gutter(svg, [{ y: y(end[2]), text: "Calls " + F.money(end[2], true), cls: "lx-tx-1" }, { y: y(end[3]), text: "Puts " + F.money(end[3], true), cls: "lx-tx-1" }, { y: (y(end[2]) + y(end[3])) / 2, text: "Net " + F.money(end[1], true), cls: "lx-tx-1", fill: t }], x(end[0]) + 9, top, H - bot);
      along(svg, hourTicks(from, to, x, w), H - 5, left, w - right + 8);
      cross(el, svg, { xs: P.map((p) => x(p[0])), top, bottom: H - bot, label: "The tide by minute", onMove: (i) => { const p = P[i]; return { parts: [key(F.time(p[0])), val("net " + F.money(p[1], true), tone(p[1])), key("calls " + F.money(p[2], true)), key("puts " + F.money(p[3], true))], dots: [{ x: x(p[0]), y: y(p[2]), color: token("up"), r: 3 }, { x: x(p[0]), y: y(p[3]), color: token("down"), r: 3 }] }; } });
    };
  }

  const steps = (lo, hi) => { const out = [], from = Math.floor(Math.log10(lo)); for (let k = from; k <= Math.log10(hi); k++) for (const m of hi / lo > 20 ? [1, 2.5, 5] : [1, 1.5, 2, 3, 5, 7]) { const q = m * 10 ** k; if (q >= lo && q <= hi) out.push(q); } return out; };
  const sides = (r) => (num(r[6]) + num(r[7]) > 0 ? F.pct(r[6], 0) + " ask, " + F.pct(r[7], 0) + " bid" : "no side stated");
  const leg = (r) => F.strike(r[2]) + (r[1] === "C" ? "C" : "P");
  const YEAR_FROM = 330;
  const due = (r, whole = false) => { const far = Date.parse(r[3]) - num(r[5]) > YEAR_FROM * DAY && num(r[5]) !== null; return far ? (whole ? F.day(r[3]) : F.day(r[3]).split(" ")[0]) + " " + r[3].slice(0, 4) : F.day(r[3]); };
  const lean = (r) => (r[8] > 0 ? "up" : r[8] < 0 ? "down" : "dim");

  function drawFlagged(v) {
    const R = list(v.rows).filter((r) => num(r[5]) !== null && num(r[4]) > 0).sort((a, b) => a[5] - b[5]);
    return (el, w, animate) => {
      if (!R.length || num(v.from) === null) { el.append(quiet("No window carries its time.")); return; }
      const [svg, H] = plot(el, w, animate, (v.t || "The market") + ", " + R.length + " flagged windows by time and premium"), left = 40, top = 8, bot = 18, from = Math.min(v.from, ...R.map((r) => r[5])), to = Math.max(v.to, from + 36e5), big = Math.max(...R.map((r) => r[4])), least = Math.min(...R.map((r) => r[4])), x = C.lin(from, to, left + 6, w - 10), y = C.scale("log", least * 0.8, big * 1.35, H - bot, top + 4), rad = (p) => clamp(6 * Math.sqrt(p / big), 1.6, 6);
      let under = Infinity;
      for (const q of steps(least * 0.85, big * 1.25)) if (under - y(q) > 24) { under = y(q); rule(svg, left, under, w, under); text(svg, 0, under + 3.8, F.money(q)); }
      s("path", { class: "lx-rule-l", d: run(left, H - bot, w, H - bot) }, svg);
      const marks = R.map((r) => ({ r, x: x(r[5]), y: y(r[4]), q: rad(r[4]), t: lean(r) }));
      for (const m of [...marks].sort((a, b) => b.q - a.q)) {
        const k = 0.2 + 0.7 * (m.q / 6);
        if (m.r[1] === "P") { if (X && m.t !== "dim") s("circle", { class: "lx-halo", cx: fx(m.x), cy: fx(m.y), r: fx(m.q * 2), fill: ink(m.t), "fill-opacity": fx(0.16 * k) }, svg); s("path", { d: "M" + fx(m.x) + " " + fx(m.y - m.q * 1.2) + "l" + fx(m.q * 1.2) + " " + fx(m.q * 1.2) + "l" + fx(-m.q * 1.2) + " " + fx(m.q * 1.2) + "l" + fx(-m.q * 1.2) + " " + fx(-m.q * 1.2) + "Z", fill: "none", stroke: ink(m.t), "stroke-width": 1.5, class: "is-put" }, svg); }
        else if (m.t === "dim") s("circle", { cx: fx(m.x), cy: fx(m.y), r: fx(m.q), fill: ink("dim"), "fill-opacity": 0.7 }, svg);
        else dot(svg, m.x, m.y, { tone: m.t, r: fx(m.q), k });
      }
      const boxes = marks.map((m) => [m.x - m.q, m.y - m.q, m.x + m.q, m.y + m.q]);
      let room = w < 420 ? 4 : 9;
      for (const m of [...marks].sort((a, b) => b.r[4] - a.r[4])) {
        if (!room) break;
        const t = v.t ? leg(m.r) + " " + due(m.r) : m.r[0], tw = wide(t), spots = [[m.x + m.q + 5, m.y + 4], [m.x - m.q - 5 - tw, m.y + 4], [m.x - tw / 2, m.y - m.q - 5], [m.x - tw / 2, m.y + m.q + 12]];
        const at = spots.find(([a, b]) => a > left && a + tw < w && b > 10 && b < H - bot - 2 && boxes.every((q) => a + tw + 4 < q[0] || a - 4 > q[2] || b + 1 < q[1] || b - 11 > q[3]));
        if (!at) continue;
        room--;
        boxes.push([at[0], at[1] - 11, at[0] + tw, at[1] + 1]);
        text(svg, at[0], at[1], t, "lx-tx-1");
      }
      along(svg, hourTicks(from, to, x, w), H - 5, left - 8, w);
      cross(el, svg, { xs: marks.map((m) => m.x), ys: marks.map((m) => m.y), rs: marks.map((m) => m.q), reach: 26, xh: 0, top, bottom: H - bot, first: true, label: "Flagged windows", onMove: (i) => { const r = marks[i].r; return { noLine: true, parts: [key(F.time(r[5])), val(r[0] + " " + leg(r) + " " + due(r, true)), val(F.money(r[4])), key(sides(r))], dots: [{ x: marks[i].x, y: marks[i].y, r: marks[i].q + 4, fill: "none", cls: "qb-hit" }] }; } });
    };
  }

  function histogram(v, o) {
    const d = v.dist;
    return (el, w, animate) => {
      const [svg] = plot(el, w, animate, o.label), base = 34, n = d.counts.length, big = Math.max(...d.counts, 1), step = w / n, x = C.lin(d.lo, d.hi, 0, w);
      d.counts.forEach((q, i) => { const tall = q ? Math.max(1.5, (q / big) * 28) : 0, mid = d.lo + ((i + 0.5) * (d.hi - d.lo)) / n, on = o.on(mid); if (tall) s("rect", { x: fx(i * step + 1), y: fx(base - tall), width: fx(Math.max(1, step - 2)), height: fx(tall), fill: ink(on ? o.color(mid) : "white"), "fill-opacity": on ? 1 : 0.26 }, svg); });
      s("path", { class: "lx-rule-l", d: run(0, base, w, base) }, svg);
      for (const m of o.marks) path(svg, run(clamp(x(m.v), 1, w - 1), 2, clamp(x(m.v), 1, w - 1), base), { w: m.solid ? 1.6 : 1, dash: m.solid ? null : "1 3", cap: "butt" });
      along(svg, o.marks.map((m) => ({ x: clamp(x(m.v), 0, w), text: m.text, cls: m.solid ? "lx-tx-1" : "lx-tx-3" })).sort((a, b) => a.x - b.x), base + 12, 0, w);
    };
  }

  const LONG = 34;
  function room(host, o, beside, most) {
    if (!getComputedStyle(host).contain.includes("size")) return Math.min(most, o.rows || 8);
    return clamp(Math.floor((host.clientHeight - beside) / (parseFloat(getComputedStyle(host).getPropertyValue("--qv-h")) || 24)), 3, Math.min(most, o.rows && o.most ? o.rows : most));
  }
  const heads = (cls, cells) => h("p", { class: "qv-th " + cls, "aria-hidden": "true" }, cells.map((c) => h("span", null, c)));
  const signed = (q, big, open) => h("i", { class: "qv-z", "aria-hidden": "true" }, num(q) === null ? null : h("i", { "data-tone": tone(q), "data-open": open ? "1" : null, style: { "--w": clamp(Math.abs(q) / (big || 1), 0, 1) } }));
  const upto = (a, b, t) => h("i", { class: "qv-b", "aria-hidden": "true" }, h("i", { "data-tone": t || null, style: { "--a": clamp(a, 0, 1), "--b": clamp(b, 0, 1) } }));
  const day = (q, dp) => h("span", { class: "qv-n", "data-ask": "chg", "data-tone": num(q) === null ? null : tone(q) }, num(q) === null ? DASH : F.pct(q, dp === undefined ? 1 : dp, true));

  function movesBody(v, host, o) {
    const n = room(host, o, v.dist ? 76 : 22, LONG), rows = list(v.rows).slice(0, n), big = Math.max(...rows.map((r) => Math.abs(r[2])), v.k || 2) * 1.02, out = [];
    if (v.dist) { const strip = h("div", { class: "qv-c is-hist" }); mount(strip, histogram(v, { label: "Every name's move in typical days", on: (m) => Math.abs(m) >= v.k, color: (m) => tone(m) || "dim", marks: [{ v: -v.k, text: F.signed(-v.k, 0) }, { v: 0, text: "0 typical days" }, { v: v.k, text: F.signed(v.k, 0) }] })); out.push(strip); }
    out.push(rows.length ? h("ol", { class: "qv-rows is-mv" }, rows.map((r) => h("li", null, nameLink(r[0]), h("span", { class: "qv-k" }, r[3] ? "report" : ""), signed(r[2], big), h("b", { class: "qv-n", "data-ask": "days" }, F.px(Math.abs(r[2]), 1) + TIMES), day(r[1])))) : quiet(v.line));
    return out;
  }

  const placesSaid = (m) => (m === "new" ? "New since the board before" : num(m) ? Math.abs(m) + (Math.abs(m) === 1 ? " place" : " places") + (m > 0 ? " higher" : " lower") + " than on the board before" : null);
  const PRICED = /^(?:iv|move|value|vrp|dIv|ts)/;

  function screenBody(v, host, o) {
    const value = v.column === "value", board = v.column === "score", beside = (v.dist ? 60 : 0) + (value ? 18 : 0) + (v.mark ? 26 : 0), rows = list(v.rows).slice(0, room(host, o, beside, LONG)), vals = rows.map((r) => r[1]).concat(v.mark ? [v.mark.v] : []), lo = v.full ? v.full[0] : Math.min(0, ...vals), hi = v.full ? v.full[1] : Math.max(0, ...vals), at = (q) => (hi - lo ? (q - lo) / (hi - lo) : 0), f = { dp: v.dp, signed: v.signed }, k = value ? "ivp" : v.column, out = [];
    const line = (t, q, i, on, m) => h("li", { "data-on": on ? "1" : null }, h("span", { class: "qv-i" }, String(i)), nameLink(t), upto(at(Math.min(0, q)), at(Math.max(0, q)), v.dir ? tone(q) : PRICED.test(v.column) ? "ice" : null), board ? h("small", { class: "qv-mv", title: placesSaid(m) }, m === "new" ? "new" : num(m) ? [glyph(tone(m)), String(Math.abs(m)), h("span", { class: "visually-hidden" }, m > 0 ? " places higher" : " places lower")] : null) : null, h("b", { class: "qv-n", "data-ask": k, "data-tone": v.dir ? tone(q) : null }, say(v.unit, q, f)), value ? h("span", { class: "qv-n", "data-ask": "vrp" }, num(m) === null ? DASH : F.pts(m, 1) + " pts") : null);
    if (value) out.push(heads("is-va", ["", "", "Place in its year", "", "Less realised"]));
    out.push(h("ol", { class: "qv-rows " + (board ? "is-bd" : value ? "is-va" : "is-sc") }, rows.map((r, i) => line(r[0], r[1], i + 1, v.t === r[0], r[2])), v.mark ? line(v.mark.t, v.mark.v, v.mark.n, true, v.mark.gap) : null));
    if (v.dist) {
      const strip = h("div", { class: "qv-c is-hist" }), edge = rows.length ? last(rows)[1] : null, high = v.order !== "low", marks = [{ v: v.dist.median, text: "median " + say(v.unit, v.dist.median, f) }];
      if (v.mark) marks.push({ v: v.mark.v, text: v.mark.t, solid: true });
      mount(strip, histogram(v, { label: F.int(v.dist.n) + " names by " + v.title.toLowerCase(), on: (m) => edge !== null && (high ? m >= edge : m <= edge), color: (m) => (v.dir ? tone(m) || "dim" : PRICED.test(v.column) ? "ice" : "white"), marks }));
      out.push(strip);
    }
    return out;
  }

  const WHEN = Object.freeze({ bmo: "before the open", amc: "after the close", unst: "time not stated" });
  const weekday = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(d + "T12:00:00Z").getUTCDay()] : "");
  const size = (q) => h("span", { class: "qv-n qv-k", "data-ask": "mcap" }, num(q) === null ? DASH : F.money(q));

  function reportsBody(v, host) {
    const alone = list(v.days).length === 1, per = alone ? (host.clientWidth >= 1200 ? LONG : 20) : host.clientWidth && host.clientWidth < 700 ? 4 : 9, days = list(v.days).map((d) => ({ ...d, rows: list(d.rows).slice(0, per) })), moved = days.some((d) => d.rows.some((r) => num(r[2]) !== null)), big = Math.max(0.02, ...days.flatMap((d) => d.rows.map((r) => Math.abs(num(r[2]) ?? 0)))), later = list(v.later), rest = later.length ? h("ol", { class: "qv-rows is-later" }, later.map((r) => h("li", null, nameLink(r[0]), h("span", { class: "qv-n" }, F.day(r[1])), size(r[2])))) : null;
    const grid = days.some((d) => d.n > 0) || days.length && !later.length, slot = (r) => h("small", { class: "qv-k", title: WHEN[r[3]] || null }, r[3] === "bmo" ? "open" : r[3] === "amc" ? "close" : ""), went = (r) => h("span", { class: "qv-n", "data-ask": "chg", "data-tone": num(r[2]) === null ? null : tone(r[2]) }, num(r[2]) === null ? DASH : F.pct(r[2], alone ? 2 : 1, true));
    return [grid ? h("ol", { class: "qv-cal" + (alone ? " is-alone" : ""), style: { "--n": days.length } }, days.map((d) => h("li", null, h("p", null, h("b", null, weekday(d.d)), h("span", null, F.day(d.d)), h("em", null, d.n ? String(d.n) : DASH)),
      h("ul", { class: "qv-rows " + (alone ? "is-one" : "is-rep"), "data-moved": alone && moved ? "1" : null, "data-few": alone && d.rows.length < 9 ? "1" : null }, d.rows.map((r) => h("li", null, nameLink(r[0]), slot(r), alone && moved ? signed(r[2], big) : null, alone && moved ? went(r) : null, !alone && num(r[2]) !== null ? went(r) : size(r[1])))), d.n > list(d.rows).length ? h("p", { class: "qv-k" }, "and " + (d.n - d.rows.length) + " more") : null))) : null,
    rest ? h("p", { class: "qv-cap" }, grid ? "Then, the largest by date" : "The largest, by date") : null, rest];
  }

  function eventsBody(v) {
    const line = (r) => (r[0] === "macro" ? h("li", null, h("time", null, F.time(r[1], false)), h("span", { class: "qv-ev-n", title: r[2] }, r[2], r[3] ? h("small", null, r[3]) : null), r[4] ? h("span", { class: "qv-n qv-k" }, "prev " + r[4]) : null) : h("li", null, h("time", null, "FDA"), h("span", { class: "qv-ev-n" }, nameLink(r[2]), h("small", null, [r[3], r[4]].filter(Boolean).join(", "))), null));
    const days = list(v.days).filter((d) => list(d.rows).length);
    return [days.length ? h("ol", { class: "qv-cal is-ev", style: { "--n": Math.min(3, days.length) } }, days.map((d) => h("li", null, h("p", null, h("b", null, weekday(d.d)), h("span", null, F.day(d.d))), h("ul", { class: "qv-rows is-ev" }, d.rows.map(line))))) : null,
      list(v.later).length ? h("ul", { class: "qv-rows is-fda" }, v.later.map((r) => h("li", null, nameLink(r[0]), h("span", { class: "qv-k", title: [r[1], r[2]].filter(Boolean).join(", ") }, [r[1], r[2]].filter(Boolean).join(", ")), h("b", { class: "qv-n" }, F.day(r[3]) + (r[4] ? " to " + F.day(r[4]) : ""))))) : null];
  }

  function partnersBody(v, host, o) {
    const n = room(host, o, 20, 8), more = list(v.more);
    return [h("div", { class: "qv-pair" }, h("div", null, heads("is-pt", ["Partner", "Rank correlation", "", "Day"]), h("ol", { class: "qv-rows is-pt" }, list(v.rows).slice(0, n).map(([t, r, chg]) => h("li", { "data-on": v.mark === t ? "1" : null }, nameLink(t), upto(0, clamp(r, 0, 1)), h("b", { class: "qv-n", "data-ask": "none" }, F.px(r, 2)), day(chg))))),
      more.length ? h("div", null, h("p", { class: "qv-th is-one" }, h("span", null, "Also in the group")), h("ul", { class: "qv-rows is-more" }, more.slice(0, n * 3).map((r) => h("li", null, nameLink(r[0]), day(r[1]))))) : null)];
  }

  function ledgerBody(v, host, o) {
    const all = v.bought + v.sold + v.unknown || 1, seg = (cls, q, label) => h("span", { class: cls, style: { "--w": q / all }, title: label + " " + F.money(q) }), rows = list(v.rows).slice(0, room(host, o, 74, 13) * (host.clientWidth >= 640 ? 2 : 1)), big = Math.max(...rows.map((r) => Math.abs(num(r[2]) ?? 0)), 1);
    return [h("div", { class: "qv-stack", role: "img", "aria-label": "Bought " + F.money(v.bought) + ", side unknown " + F.money(v.unknown) + ", sold " + F.money(v.sold) }, h("div", null, seg("is-buy", v.bought, "Bought"), seg("is-unk", v.unknown, "Side unknown"), seg("is-sell", v.sold, "Sold")), h("p", { "aria-hidden": "true" }, h("span", null, "Bought"), h("span", null, "half"), h("span", null, "Sold"))),
      rows.length ? heads("is-led", ["Sector", "Bought less sold", "", "Held"]) : null,
      h("ol", { class: "qv-rows is-led" }, rows.map((r) => { const q = num(r[2]); return h("li", null, h("span", null, r[0]), signed(q, big, q !== null && Math.abs(q) <= (r[3] || 0)), h("b", { class: "qv-n", "data-ask": "none" }, q === null ? DASH : F.money(q, true)), h("span", { class: "qv-n qv-k", "data-ask": "held" }, F.money(r[1]))); }))];
  }

  function sectorsBody(v) {
    const rows = list(v.rows), moved = v.by === "chg", funds = v.funds === true, of = (r) => (moved ? r[4] : funds ? r[3] : r[1]), big = Math.max(...rows.map((r) => Math.abs(num(of(r)) ?? 0)), moved ? 0.001 : funds ? 0.01 : 1), thin = (r) => num(r[5]) !== null && num(r[5]) < (num(v.floor) ?? 0);
    return [h("p", { class: "qv-th is-sec", "aria-hidden": "true" }, h("span", null, "Sector"), h("span", { class: "qv-ways" }, h("span", null, moved ? "Down" : "Bearish"), h("span", null, moved ? "Up" : "Bullish")), h("span", null, moved ? "Day" : funds ? "" : "Net"), h("span", null, "Fund"), h("span", null, "Its options"), h("span", null, moved ? "On" : "Its day")),
      h("ol", { class: "qv-rows is-sec" }, rows.map((r) => h("li", { "data-on": v.mark && (v.mark === r[0] || v.mark === r[2]) ? "1" : null }, h("b", null, r[0]), signed(of(r), big, funds && !moved && thin(r)), moved ? h("b", { class: "qv-n", "data-ask": "chg", "data-tone": tone(r[4]) }, F.pct(r[4], 2, true)) : h("b", { class: "qv-n", "data-ask": "sectorNet", "data-tone": num(r[1]) === null ? null : tone(r[1]) }, funds ? "" : num(r[1]) === null ? DASH : F.money(r[1], true)), h("span", { class: "qv-k" }, r[2]), h("span", { class: "qv-n", "data-ask": "sector", "data-thin": thin(r) ? "1" : null, "data-tone": num(r[3]) === null || thin(r) ? null : tone(r[3]), title: num(r[5]) === null ? null : "On " + F.money(r[5]) + " of premium" }, num(r[3]) === null ? DASH : F.pct(r[3], 1, true)), moved ? h("span", { class: "qv-n qv-k", "data-ask": "none" }, num(r[5]) === null ? DASH : F.money(r[5])) : day(r[4]))))];
  }

  function flaggedBody(v, host, o) {
    const chart = h("div", { class: "qv-c" }), few = v.t && list(v.rows).length < 6, rows = list(v.rows).slice(0, room(host, o, 4, 14));
    mount(chart, drawFlagged(v));
    return [h("div", { class: "qv-pair is-fl", "data-few": few ? "1" : null }, chart, h("ol", { class: "qv-rows is-fl" }, rows.map((r) => h("li", null, v.t ? h("b", null, leg(r)) : nameLink(r[0]), h("span", { class: "qv-k" }, v.t ? due(r) + (num(r[5]) === null ? "" : " " + MID + " " + F.time(r[5], false)) : leg(r) + " " + due(r)), h("i", { class: "qv-ab", title: sides(r), "aria-label": sides(r), role: "img" }, h("i", { style: { "--w": clamp(num(r[6]) || 0, 0, 1) } }), h("i", { style: { "--w": clamp(num(r[7]) || 0, 0, 1) } })), h("b", { class: "qv-n", "data-ask": "none", "data-tone": lean(r) === "dim" ? null : lean(r) }, F.money(r[4]))))))];
  }

  function drawCompare(v) {
    const L = list(v.series);
    return (el, w, animate) => {
      const kept = L.map((c, i) => ({ c, i })).filter((q) => Array.isArray(q.c) && q.c.length > 1);
      if (!kept.length) { el.append(quiet("No daily closes are stored for these names.")); return; }
      const n = Math.max(...kept.map((q) => q.c.length)), [svg, H] = plot(el, w, animate, "Closes over " + n + " sessions, each from zero"), right = 84, top = 8, bot = 18, all = kept.flatMap((q) => q.c), lo = Math.min(0, ...all), hi = Math.max(0, ...all), pad = (hi - lo) * 0.06 || 0.01, y = C.lin(lo - pad, hi + pad, H - bot, top), ticks = steps3(lo, hi, (q) => (q === 0 ? "0%" : F.pct(q, 0, true)), y, top, H - bot - 4), left = roomOf(ticks), x = C.lin(0, n - 1, left, w - right);
      levels(svg, ticks, y, left, w - right);
      s("path", { class: "lx-rule-l", d: run(left, y(0), w - right, y(0)) }, svg);
      for (const { c, i } of [...kept].reverse()) { beam(svg, C.monoPath(c.map((q, k) => [x(k), y(q)])), { tone: SERIES[i], w: 1.5, k: 0.45 }); dot(svg, x(c.length - 1), y(last(c)), { tone: SERIES[i], r: 2.2, k: 0.7 }); }
      gutter(svg, kept.map(({ c, i }) => ({ y: y(last(c)), text: v.names[i] + " " + F.pct(last(c), 0, true), cls: "lx-tx-1", fill: SERIES[i] })), w - right + 10, top, H - bot);
      along(svg, [{ x: 0, text: n - 1 + " sessions back" }, { x: w - right, text: "last close" }].map((t, i) => ({ ...t, x: i ? w - right - wide(t.text) / 2 : left + wide(t.text) / 2 })), H - 5, left, w - right);
      cross(el, svg, { xs: Array.from({ length: n }, (_, k) => x(k)), top, bottom: H - bot, label: "Closes from zero", onMove: (k) => ({ parts: [key(n - 1 - k ? n - 1 - k + " back" : "last close"), ...kept.flatMap(({ c, i }) => [key(v.names[i]), val(F.pct(c[k], 1, true))])], dots: kept.map(({ c, i }) => ({ x: x(k), y: y(c[k]), color: token(SERIES[i]), r: 3 })) }) });
    };
  }

  function drawPair(v) {
    const P = list(v.points).filter((p) => num(p[1]) !== null && num(p[2]) !== null), [a, b] = v.names, near = P.length - (v.span || 0);
    return (el, w, animate) => {
      if (P.length < 2) { el.append(quiet("Too few common sessions are stored.")); return; }
      const [svg, H] = plot(el, w, animate, a + "'s daily move against " + b + "'s over " + P.length + " sessions, correlation " + F.px(v.r, 2)), top = 8, bot = 32, big = (k) => Math.max(...P.map((p) => Math.abs(p[k])), 0.002) * 1.06, bx = big(1), by = big(2), pc = (q) => (q === 0 ? "0%" : F.pct(q, Math.abs(q) < 0.0095 ? 1 : 0, true)), y = C.lin(-by, by, H - bot, top), ticks = steps3(-by, by, pc, y, top, H - bot - 4), left = roomOf(ticks), x = C.lin(-bx, bx, left, w - 6);
      levels(svg, ticks, y, left, w - 6);
      s("path", { class: "lx-rule-l", d: run(left, y(0), w - 6, y(0)) + run(x(0), top, x(0), H - bot) }, svg);
      along(svg, C.niceTicks(-bx, bx, w < 420 ? 3 : 6).filter((q) => Math.abs(q) < bx).map((q) => ({ x: x(q), text: pc(q) })), H - bot + 14, left, w - 6);
      text(svg, (left + w) / 2, H - 4, b + ", daily move", "lx-tx-3", "middle");
      const [c, m] = v.fit;
      text(svg, m < 0 ? w - 12 : left + 6, top + 9, a + ", daily move", "lx-tx-3", m < 0 ? "end" : null);
      const ends = m ? [(-by - c) / m, (by - c) / m].sort((p, q) => p - q) : [-bx, bx], lo = Math.max(-bx, ends[0]), hi = Math.min(bx, ends[1]);
      if (hi > lo) path(svg, run(x(lo), y(c + m * lo), x(hi), y(c + m * hi)), { tone: "ice", w: 1.4, a: 0.9 });
      P.forEach((p, i) => s("circle", { class: "qv-at", cx: fx(x(p[1])), cy: fx(y(p[2])), r: 2.3, fill: ink("white"), "fill-opacity": i >= near ? 0.95 : 0.34 }, svg));
      const end = last(P);
      dot(svg, x(end[1]), y(end[2]), { tone: "ice", r: 3, k: 1 });
      cross(el, svg, { xs: P.map((p) => x(p[1])), ys: P.map((p) => y(p[2])), top, bottom: H - bot, xh: 0, label: a + " against " + b + ", one dot a session", onMove: (i) => ({ parts: [key(F.day(P[i][0])), key(a), val(F.pct(P[i][2], 1, true), tone(P[i][2])), key(b), val(F.pct(P[i][1], 1, true), tone(P[i][1]))], dots: [{ x: x(P[i][1]), y: y(P[i][2]), color: "--label-1", r: 3.5 }] }) });
    };
  }

  function drawRoll(v) {
    const R = list(v.roll), P = list(v.points).slice(-R.length);
    return (el, w, animate) => {
      if (R.length < 2) return;
      const [svg, H] = plot(el, w, animate, "Their correlation over the " + v.span + " sessions before each day, " + F.px(last(R), 2) + " now"), top = 8, bot = 32, right = 44, y = C.lin(-1, 1, H - bot, top), left = 24, x = C.lin(0, R.length - 1, left, w - right);
      levels(svg, [1, 0.5, 0, -0.5, -1].map((q) => ({ q, t: F.signed(q, q % 1 ? 1 : 0) })), y, left, w - right);
      s("path", { class: "lx-rule-l", d: run(left, y(0), w - right, y(0)) }, svg);
      path(svg, run(left, y(v.r), w - right, y(v.r)), { tone: "ice", w: 1, a: 0.8, dash: "2 4" });
      const line = R.map((q, i) => [x(i), num(q)]).filter((q) => q[1] !== null).map((q) => [q[0], y(q[1])]);
      beam(svg, C.monoPath(line), { w: 1.4, k: 0.45 });
      dot(svg, last(line)[0], last(line)[1], { r: 2.6, k: 1 });
      gutter(svg, [{ y: last(line)[1], text: F.px(last(R), 2), cls: "lx-tx-1" }, { y: y(v.r), text: F.px(v.r, 2), fill: "ice" }], w - right + 10, top, H - bot);
      along(svg, C.dateTicks(P.map((p) => p[0]), (i) => x(i), 4, 2, w - right, w < 420).map((t) => ({ x: x(t.i), text: t.text })), H - bot + 14, left, w - right);
      text(svg, (left + w - right) / 2, H - 4, "Correlation over " + v.span + " sessions", "lx-tx-3", "middle");
      cross(el, svg, { xs: R.map((_, i) => x(i)), top, bottom: H - bot, label: "Their correlation over " + v.span + " sessions", onMove: (i) => ({ parts: [key(F.day(P[i][0])), val(F.px(R[i], 2))], dots: num(R[i]) === null ? [] : [{ x: x(i), y: y(R[i]), color: "--label-1", r: 3 }] }) });
    };
  }

  function pairBody(v) {
    const cloud = h("div", { class: "qv-c" }), roll = h("div", { class: "qv-c" });
    mount(cloud, drawPair(v));
    if (list(v.roll).length > 1) mount(roll, drawRoll(v));
    return [h("div", { class: "qv-pair is-two" }, cloud, list(v.roll).length > 1 ? roll : null)];
  }

  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const RATED = Object.freeze({ chg: "chg", iv30: "iv30", ivp: "ivp", vrp: "vrp", tilt: "tilt", beta: "beta", mcap: "mcap", sig: "sig", rvol: "rvol", skew: "skew", ts: "term" });
  function compareBody(v) {
    const chart = h("div", { class: "qv-c" }), n = v.names.length;
    mount(chart, drawCompare(v));
    const head = h("tr", null, h("th", { scope: "col" }, "Measure"), h("th", { scope: "col" }, "Among all names"), v.names.map((t, i) => h("th", { scope: "col", class: "qv-n" }, h("i", { class: "qv-sw", style: { "--c": "var(" + token(SERIES[i]) + ")" }, "aria-hidden": "true" }), t)));
    const line = (r) => h("tr", null, h("th", { scope: "row" }, cap(r.label), r.key === "chg" && v.base ? h("span", { class: "qv-as" }, (v.live || v.running) && v.at ? F.time(v.at) : F.day(v.session)) : null), h("td", null, r.p.some((p) => num(p) !== null) ? h("i", { class: "qv-pl", role: "img", "aria-label": v.names.map((t, i) => (num(r.p[i]) === null ? null : t + " above " + r.p[i] + "% of names")).filter(Boolean).join(", ") }, r.p.map((p, i) => (num(p) === null ? null : h("i", { style: { "--p": p / 100, "--c": "var(" + token(SERIES[i]) + ")" } })))) : null), r.v.map((q) => h("td", { class: "qv-n", "data-ask": RATED[r.key] || "none" }, say(r.unit, q, r))));
    const drawn = list(v.series).filter((c) => Array.isArray(c) && c.length > 1).length > 1, gone = v.names.filter((_, i) => list(v.rows).some((r) => num(r.v[i]) === null));
    return [h("div", { class: "qv-pair is-cmp" }, drawn ? chart : null, h("div", { class: "qv-tw" }, h("table", { class: "qv-t is-cmp", "data-n": n }, h("thead", null, head), h("tbody", null, list(v.rows).map(line))), gone.length ? h("p", { class: "qv-gone" }, DASH + " is not stored for " + gone.join(", ") + ".") : null))];
  }

  function defineBody(v) {
    const p = v.place, strip = h("div", { class: "qv-c is-hist" });
    if (p && p.dist) mount(strip, histogram({ dist: p.dist }, { label: "Where it sits among " + F.int(p.n) + " names", on: (m) => m <= p.v, color: () => "ice", marks: [{ v: p.v, text: v.t || "here", solid: true }] }));
    return [h("p", { class: "qv-how" }, v.how), p && p.dist ? strip : null];
  }

  const pp = (q) => (num(q) === null ? DASH : F.pct(q, 1));
  const TABLE = {
    name: (v) => { const d = datesOf(v); return { head: ["Session", "Close"], rows: list(v.closes).map((c, i) => [d ? F.day(d[i]) : String(i + 1), F.px(c)]).reverse() }; },
    vol: (v) => ({ head: ["Days", "Implied", "Low", "Lower quarter", "Median", "Upper quarter", "High", "Above"], rows: list(v.tenors).map((t) => [String(t.d), ...["iv", "lo", "q1", "md", "q3", "hi"].map((k) => pp(t[k])), num(t.p) === null ? DASH : t.p + "%"]).concat(v.now ? [["30, at " + F.time(v.now.at), F.pct(v.now.v, 1), DASH, DASH, DASH, DASH, DASH, DASH]] : []) }),
    smile: (v) => ({ head: ["Strike", "Fitted", "Bid", "Ask"], rows: list(v.ticks).length ? v.ticks.filter((q) => v.curve.length > 2 && q[0] >= v.curve[0][0] && q[0] <= last(v.curve)[0]).map((q) => [F.strike(q[0]), pp(volAt(v.curve, q[0])), pp(q[1]), pp(q[2])]) : list(v.curve).filter((_, i) => i % 4 === 0).map((q) => [F.px(q[0]), pp(q[1]), DASH, DASH]) }),
    gamma: (v) => ({ head: ["Strike", "These expiries", v.front ? F.day(v.front) : "First expiry"], rows: list(v.rows).map((r) => [F.strike(r[0]), num(r[1]) === null ? DASH : F.money(r[1], true), num(r[2]) === null ? DASH : F.money(r[2], true)]).reverse() }),
    odds: (v) => { const under = v.read && v.read.dir === "below", f = (q) => (num(q) === null ? DASH : pp(under ? 1 - q : q)); return { head: ["Price", under ? "Options, below" : "Options, above", "Site's model"], rows: list(v.hill).filter((_, i) => i % 3 === 0).map((p, i) => [F.px(p[0], 1), f(p[1]), f(v.own ? v.own[i * 3] : null)]) }; },
    contract: (v) => ({ head: ["Measure", "Value"], rows: v.figures.map((f) => [f.label, say(f.unit, f.value, f)]).concat(num(v.fair) === null ? [] : [["Value on the curve", F.px(v.fair)]], list(v.greeks).map(([k, t, per]) => [k + ", " + per, t])) }),
    move: (v) => (list(v.rows).length ? { head: ["Sessions", "One deviation", "From", "To"], rows: v.rows.map((r) => [String(r[0]), PM + F.pct(r[1], 1), F.px(r[2]), F.px(r[3])]) } : { head: ["Report", "Move"], rows: list(v.past).length ? list(v.past).map((p) => [F.day(p[0]) + ", " + p[0].slice(0, 4), F.pct(p[1], 1, true)]).reverse() : list(v.figures).map((f) => [f.label, say(f.unit, f.value, f)]) }),
    define: (v) => ({ head: ["Term", "Meaning"], rows: [[v.title, v.what + " " + v.how], ...v.figures.map((f) => [f.label, say(f.unit, f.value, f)])] }),
    flagged: (v) => ({ head: ["Time", "Name", "Contract", "Expiry", "Premium", "Side"], rows: list(v.rows).map((r) => [num(r[5]) === null ? DASH : F.time(r[5], false), r[0], leg(r), due(r, true), F.money(r[4]), sides(r)]) }),
    moves: (v) => ({ head: ["Name", "Move", "Typical days", "Report"], rows: list(v.rows).map((r) => [r[0], F.pct(r[1], 2, true), F.signed(r[2], 1), r[3] ? "yes" : ""]) }),
    screen: (v) => { const line = (i, t, q, m) => [String(i), t, say(v.unit, q, v), ...(v.column === "score" ? [m === "new" ? "new" : num(m) === null ? DASH : m ? F.signed(m) : "0"] : v.column === "value" ? [num(m) === null ? DASH : F.pts(m, 1) + " pts"] : [])]; return { head: ["Rank", "Name", v.column === "score" ? "Score" : v.column === "value" ? "Place in its year" : cap(v.title), ...(v.column === "score" ? ["Change in rank"] : v.column === "value" ? ["Less realised"] : [])], rows: list(v.rows).map((r, i) => line(i + 1, r[0], r[1], r[2])).concat(v.mark ? [line(v.mark.n, v.mark.t, v.mark.v, v.mark.gap)] : []) }; },
    reports: (v) => ({ head: ["Session", "Name", "Market value", "Time", "Move that day"], rows: list(v.days).flatMap((d) => list(d.rows).map((r) => [F.day(d.d), r[0], num(r[1]) === null ? DASH : F.money(r[1]), WHEN[r[3]] || DASH, num(r[2]) === null ? DASH : F.pct(r[2], 2, true)])).concat(list(v.later).map((r) => [F.day(r[1]), r[0], num(r[2]) === null ? DASH : F.money(r[2]), DASH, DASH])) }),
    events: (v) => ({ head: ["Day", "Time", "Event", "Reading before"], rows: list(v.days).flatMap((d) => d.rows.map((r) => (r[0] === "macro" ? [F.day(d.d), F.time(r[1], false), r[2] + (r[3] ? " " + MID + " " + r[3] : ""), r[4] || DASH] : [F.day(d.d), DASH, r[2] + ", " + [r[3], r[4]].filter(Boolean).join(", "), DASH]))).concat(list(v.later).map((r) => [F.day(r[3]), DASH, r[0] + ", " + [r[1], r[2]].filter(Boolean).join(", "), DASH])) }),
    pair: (v) => ({ head: ["Session", v.names[0], v.names[1]], rows: list(v.points).map((p) => [F.day(p[0]), F.pct(p[2], 2, true), F.pct(p[1], 2, true)]).reverse() }),
    partners: (v) => ({ head: ["Name", "Rank correlation", "Day"], rows: list(v.rows).map((r) => [r[0], F.px(r[1], 2), num(r[2]) === null ? DASH : F.pct(r[2], 1, true)]) }),
    ledger: (v) => ({ head: ["Sector", "Premium", "Bought less sold", "Side unknown"], rows: list(v.rows).map((r) => [r[0], F.money(r[1]), num(r[2]) === null ? DASH : F.money(r[2], true), F.money(r[3])]) }),
    tide: (v) => ({ head: ["Time", "Tide", "Net calls", "Net puts"], rows: list(v.points).filter((p, i, P) => i === P.length - 1 || Math.round((p[0] - v.from) / 6e4) % 30 === 0).map((p) => [F.time(p[0], false), ...p.slice(1).map((q) => F.money(q, true))]).reverse() }),
    sectors: (v) => ({ head: ["Sector", "Net premium", "Fund", "Its options lean", "Its premium", "Its day"], rows: list(v.rows).map((r) => [r[0], num(r[1]) === null ? DASH : F.money(r[1], true), r[2], num(r[3]) === null ? DASH : F.pct(r[3], 1, true), num(r[5]) === null ? DASH : F.money(r[5]), num(r[4]) === null ? DASH : F.pct(r[4], 2, true)]) }),
    rates: (v) => ({ head: ["Maturity", "Yield", "A month ago", "A year ago"], rows: list(v.rows).map((r) => [r[0], ...[r[2], r[3], r[4]].map((q) => (num(q) === null ? DASH : F.px(q, 2) + "%"))]) }),
    cross: (v) => ({ head: ["Market", "Last", "Change", "Of"], rows: list(v.rows).map((r) => [r.name, crossSaid(r), num(r.chg) !== null ? F.pct(r.chg, 2, true) : num(r.bp) === null ? DASH : F.signed(r.bp, 0) + " bp in a month", F.day(r.d)]) }),
    compare: (v) => ({ head: ["Measure", ...v.names], rows: list(v.rows).map((r) => [cap(r.label), ...r.v.map((q) => say(r.unit, q, r))]) }),
  };

  const TENOR = /^(\d+)([MY])$/;
  function drawRates(v) {
    const R = list(v.rows).filter((r) => num(r[1]) > 0 && num(r[2]) !== null);
    return (el, w, animate) => {
      if (R.length < 2) { el.append(quiet("No Treasury curve is stored.")); return; }
      const [svg, H] = plot(el, w, animate, "Treasury yields by maturity, " + R.map((r) => r[0] + " " + F.px(r[2], 2) + "%").join(", ")), top = 14, bot = 18, left = 40, end = 82, lines = [[4, "dim", "a year ago"], [3, "ice", "a month ago"], [2, "white", "now"]].map(([k, t, word]) => ({ k, t, word, pts: R.filter((r) => num(r[k]) !== null) })).filter((l) => l.pts.length > 1);
      const all = lines.flatMap((l) => l.pts.map((r) => r[l.k])), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo || 0.1) * 0.1, y = C.lin(lo - pad, hi + pad, H - bot, top), x = C.lin(Math.log(R[0][1]), Math.log(last(R)[1]), left + 4, w - end);
      for (const q of C.niceTicks(lo, hi, H < 150 ? 3 : 5)) { rule(svg, left, y(q), w - end, y(q)); text(svg, 0, y(q) + 3.8, F.px(q, 2) + "%"); }
      for (const l of lines) {
        const d = C.monoPath(l.pts.map((r) => [x(Math.log(r[1])), y(r[l.k])]));
        if (l.t === "white") beam(svg, d, { w: 1.6, k: 0.6 }); else path(svg, d, { tone: l.t, w: 1.1, a: l.t === "ice" ? 0.8 : 1, dash: l.t === "dim" ? "1 3" : null });
      }
      for (const r of lines[lines.length - 1].pts) dot(svg, x(Math.log(r[1])), y(r[2]), { r: 2.4, k: 0.7 });
      gutter(svg, lines.map((l) => ({ y: y(last(l.pts)[l.k]), text: l.word, cls: l.t === "white" ? "lx-tx-1" : "lx-tx-3", fill: l.t === "ice" ? "ice" : null })), w - end + 10, top, H - bot - 8);
      along(svg, R.map((r) => ({ x: x(Math.log(r[1])), text: r[0].replace(TENOR, "$1$2") })), H - 5, left, w - end + 14);
      cross(el, svg, { xs: R.map((r) => x(Math.log(r[1]))), top, bottom: H - bot, label: "Treasury yields by maturity", onMove: (i) => { const r = R[i]; return { parts: [key(r[0]), val(F.px(r[2], 2) + "%"), num(r[3]) === null ? null : key("a month ago " + F.px(r[3], 2) + "%"), num(r[4]) === null ? null : key("a year ago " + F.px(r[4], 2) + "%")], dots: [{ x: x(Math.log(r[1])), y: y(r[2]), color: "--label-1", r: 3 }] }; } });
    };
  }

  const crossSaid = (r) => (r.kind === "yield" ? F.px(r.v, 2) + "%" : r.kind === "spread" ? F.signed(r.v, 0) + " bp" : num(r.v) >= 1000 ? F.int(r.v) : num(r.v) < 10 ? F.px(r.v, 4) : F.px(r.v, 2));
  function crossBody(v, host, o) {
    const rows = list(v.rows).slice(0, room(host, o, 0, 13)), big = Math.max(0.002, ...rows.map((r) => Math.abs(num(r.chg) ?? 0)));
    const line = (r) => { const P = list(r.sp).filter((q) => num(q) !== null), lo = Math.min(...P), hi = Math.max(...P), svg = s("svg", { class: "qv-sp", viewBox: "0 0 100 18", preserveAspectRatio: "none", "aria-hidden": "true" }); if (P.length > 1) s("path", { d: poly(P.map((q, i) => [(i / (P.length - 1)) * 100, 16 - ((q - lo) / (hi - lo || 1)) * 14])), "vector-effect": "non-scaling-stroke" }, svg); return svg; };
    return [h("ol", { class: "qv-rows is-cr" }, rows.map((r) => h("li", { title: "On " + F.day(r.d) }, r.t ? nameLink(r.t) : h("span", { class: "qv-nm" }, h("b", null, r.name)), h("span", { class: "qv-i" }, r.d === v.day ? "" : F.day(r.d)), line(r), h("b", { class: "qv-n", "data-ask": "none" }, crossSaid(r)), num(r.chg) !== null ? signed(r.chg, big) : h("span", { class: "qv-i" }, num(r.bp) === null ? "" : [h("span", { class: "qv-in-a" }, "in a "), "month"]), num(r.chg) !== null ? day(r.chg, 2) : h("span", { class: "qv-n qv-k", title: num(r.bp) === null ? "No daily change is stored" : null }, num(r.bp) === null ? DASH : F.signed(r.bp, 0) + " bp"))))];
  }

  const DRAW = { name: drawName, vol: drawVol, smile: drawSmile, gamma: drawGamma, odds: drawOdds, tide: drawTide, rates: drawRates, move: (v) => (list(v.rows).length ? drawMove(v) : drawPast(v)) };
  const BODY = { moves: movesBody, screen: screenBody, reports: reportsBody, events: eventsBody, partners: partnersBody, pair: pairBody, ledger: ledgerBody, compare: compareBody, sectors: sectorsBody, flagged: flaggedBody, contract: contractBody, define: defineBody, cross: crossBody };
  const KINDS = Object.freeze([...Object.keys(DRAW), ...Object.keys(BODY)]), BLEED = new Set(["odds"]);

  const FLAT = new Set(["from", "netCalls", "netPuts"]);
  const toneOf = (f) => (f.hue === "gamma" ? { up: "long", down: "short" }[tone(num(f.value) ?? 0)] || null : f.signed && !FLAT.has(f.k) && ["pct", "money", "num"].includes(f.unit) ? tone(num(f.value) ?? 0) : null);
  function gauge(q, t) {
    const el = h("i", { class: "qv-g lx-plot", "aria-hidden": "true" });
    if (X) X.rule(el, { lo: 0, hi: 100, v: clamp(q, 0, 100), from: 0, tone: t, k: 0.75, ticks: 10, major: 5, tall: 9 });
    return el;
  }
  const shareOf = (v, f) => (f.k === "odds" && num(v.p) !== null && v.kind2 !== "touch" ? v.p * 100 : num(f.rail));
  const quoted = (line, said) => new RegExp("(?:^|[^\\d.,])" + said.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\d%]|[.,]\\d)").test(line);
  function duo(v, line) {
    const r = v.kind === "compare" && list(v.names).length === 2 ? list(v.rows).find((q) => q.v.every((x) => num(x) !== null && quoted(line, say(q.unit, x, q)))) : null;
    if (!r) return null;
    return { at: -1, nodes: [h("div", { class: "qb-duo" }, v.names.map((t, i) => { const said = say(r.unit, r.v[i], r), to = toneOf({ ...r, k: r.key, value: r.v[i] }); return h("div", null, h("small", null, h("i", { class: "qv-sw", style: { "--c": "var(" + token(SERIES[i]) + ")" } }), t), h("b", { "data-long": "1", "data-tone": to }, X ? X.fig(said, { size: "xl", tone: to }) : said)); }))] };
  }
  const VERDICT = Object.freeze(["rich", "cheap", "mixed", "ordinary"]);
  function verdict(v, line) {
    if (!VERDICT.includes(v.word) || !line.includes(" " + v.word)) return null;
    const own = list(v.figures).find((f) => f.k === "iv30"), share = own ? num(own.rail) : null;
    return { at: -1, nodes: [h("b", { "data-long": v.word.length > 6 ? "1" : null }, cap(v.word)), share === null ? null : gauge(share, "ice")].filter(Boolean) };
  }
  function ranked(v, line) {
    const f = v.kind === "moves" ? { unit: "pct", dp: 2, signed: true, k: "chg" } : { unit: v.unit, dp: v.dp, signed: v.signed, k: v.column }, r = list(v.rows).concat(v.mark && v.mark.t ? [[v.mark.t, v.mark.v]] : []).find((q) => num(q[1]) !== null && line.split(/[^A-Za-z0-9.]+/).includes(q[0]) && quoted(line, say(f.unit, q[1], f)));
    if (!r) return null;
    const said = say(f.unit, r[1], f), to = toneOf({ ...f, value: r[1] });
    return { at: -1, nodes: [h("div", { class: "qb-duo" }, h("div", null, h("small", null, r[0]), h("b", { "data-long": said.length > 7 ? "1" : null, "data-tone": to }, X ? X.fig(said, { size: "xl", tone: to }) : said)))] };
  }
  function hero(v, line) {
    if (v.kind === "compare") return duo(v, line);
    if (v.kind === "screen" || v.kind === "moves") return ranked(v, line);
    if (v.kind === "vol" && v.word) return verdict(v, line);
    const all = list(v.figures).map((f) => say(f.unit, f.value, f)), bare = (x) => x.replace(/^\u00b1/, ""), at = [list(v.figures).findIndex((f, i) => f.on && quoted(line, bare(all[i]))), all.findIndex((x) => /\d/.test(x) && x.length <= 14 && quoted(line, bare(x)))].find((i) => i >= 0);
    if (at === undefined) return null;
    const f = v.figures[at], t = toneOf(f), share = shareOf(v, f);
    return { at, nodes: [h("b", { "data-tone": t, "data-long": all[at].length > 7 ? "1" : null }, X ? X.fig(all[at], { size: "xl", tone: t }) : all[at]), share === null ? null : gauge(share, "ice")].filter(Boolean) };
  }
  const figures = (v, { skip = -1, only = null } = {}) => list(v.figures).map((f, i) => ({ f, i })).filter(({ f, i }) => i !== skip && (!only || only.has(f.k))).map(({ f, i }, _, kept) => {
    const all = list(v.figures), said = say(f.unit, f.value, f), t = toneOf(f), lead = skip < 0 && i === Math.max(kept[0].i, all.findIndex((q) => q.on)), share = lead ? shareOf(v, f) : num(f.rail);
    return h("div", { class: lead ? "is-lead" : null, "data-on": f.on ? "1" : null, "data-spare": f.spare ? "1" : null }, h("dt", null, f.k === "oddsModel" ? h("i", { class: "qv-dash", "aria-hidden": "true" }) : null, f.label), h("dd", null, h("b", { "data-ask": f.k || "none", "data-tone": t }, X ? X.fig(said, { size: lead ? "l" : "m", tone: t }) : said), share === null ? null : gauge(share, ["odds", "iv30", "ivp", "ivrank"].includes(f.k) ? "ice" : "white")), f.note ? h("dd", { class: "is-note" }, f.note) : null);
  });

  function tableOf(v) {
    const t = TABLE[v.kind](v);
    return h("div", { class: "qv-tw", tabindex: "0", role: "region", "aria-label": v.title + ", as a table" }, h("table", { class: "qv-t" }, h("caption", { class: "visually-hidden" }, v.title), h("thead", null, h("tr", null, t.head.map((x, i) => h("th", { scope: "col", class: i ? "qv-n" : null }, x)))), h("tbody", null, t.rows.map((r) => h("tr", null, r.map((x, i) => (i ? h("td", { class: "qv-n" }, x) : h("th", { scope: "row" }, x))))))));
  }

  let live = [], calm = false;
  const STILL = new WeakSet(), mount = (el, paint) => { if (calm) STILL.add(el); const m = C.mount(el, paint); live.push(m); return m; };

  function draw(v, host, o = {}) {
    if (!v || !KINDS.includes(v.kind)) return null;
    live = [];
    calm = o.still === true;
    host.replaceChildren();
    if (o.table) { host.append(tableOf(v)); return { redraw() {}, turn: null, destroy() { host.replaceChildren(); } }; }
    if (DRAW[v.kind]) {
      const el = h("div", { class: "qv-c" + (BLEED.has(v.kind) ? " is-bleed" : "") }), extra = v.kind === "odds" ? byDate(v) : null;
      host.append(...[el, extra].filter(Boolean));
      mount(el, DRAW[v.kind](v));
    } else host.append(...BODY[v.kind](v, host, o).filter(Boolean));
    const held = live;
    return { redraw: () => held.forEach((m) => m.redraw(false)), turn: DRAW[v.kind] ? (next) => held[0].set(DRAW[next.kind](next), false) : null, destroy: () => { held.forEach((m) => m.destroy()); host.replaceChildren(); } };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { barViews: Object.freeze({ KINDS, draw, figures, hero, say, table: (v) => TABLE[v.kind](v) }) }));
})();
