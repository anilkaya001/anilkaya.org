(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.light || UI.minuteArt) return;
  const { F, TONE = UI.light.TONE } = UI;

  const N = 1500, BINS = 0.0001;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const phi = (x) => Math.exp(-0.5 * x * x) / 2.5066282746;
  const toneOf = (v) => (v > 0 ? "up" : v < 0 ? "down" : "white");

  function noise(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const line = (key, x0, y0, x1, y1, hw, k, e, tone, more) => ({ key, p: [x0, y0, x1, y1], hw, k, e, tone, ...more });
  const dot = (key, x, y, r, k, e, tone, more) => line(key, x, y, x, y, r, k, e, tone, more);

  function smooth(pts, n) {
    const m = pts.length, out = [];
    if (m < 2) return pts.slice();
    const dx = [], s = [], t = [];
    for (let i = 0; i < m - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0] || BINS; s[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    t[0] = s[0]; t[m - 1] = s[m - 2];
    for (let i = 1; i < m - 1; i++) t[i] = s[i - 1] * s[i] <= 0 ? 0 : (() => { const a = 2 * dx[i] + dx[i - 1], b = dx[i] + 2 * dx[i - 1]; return (a + b) / (a / s[i - 1] + b / s[i]); })();
    const lo = pts[0][0], hi = pts[m - 1][0];
    for (let j = 0, i = 0; j <= n; j++) {
      const x = lo + (hi - lo) * j / n;
      while (i < m - 2 && x > pts[i + 1][0]) i++;
      const u = (x - pts[i][0]) / dx[i], u2 = u * u, u3 = u2 * u;
      out.push([x, (2 * u3 - 3 * u2 + 1) * pts[i][1] + (u3 - 2 * u2 + u) * dx[i] * t[i] + (3 * u2 - 2 * u3) * pts[i + 1][1] + (u3 - u2) * dx[i] * t[i + 1]]);
    }
    return out;
  }

  const strip = (key, pts, hw, k, e, tone, more) => pts.slice(1).map((q, i) => line(key + i, pts[i][0], pts[i][1], q[0], q[1], hw, k, e, typeof tone === "function" ? tone(i) : tone, typeof more === "function" ? more(i) : more));

  function tide(sc, c) {
    const { x, y, w, h } = c.pic, pts = sc.tide.pts, open = sc.tide.open, span = sc.tide.close - open;
    const vals = pts.map((p) => p.net), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), room = (hi - lo) || 1;
    const X = (m) => x + (m - open) / span * w, Y = (v) => y + (hi - v) / room * h, y0 = Y(0);
    const raw = pts.map((p) => [X(p.m), Y(p.net)]), end = raw[raw.length - 1], len = end[0] - raw[0][0];
    const nLine = clamp(Math.round(len / c.unit), 40, 420), nCurt = clamp(Math.round(len / (c.phone ? 2.4 : 3.4)), 60, 460);
    const run = 2.5, when = (px) => 0.15 + run * (px - raw[0][0]) / Math.max(1, len);
    const curve = smooth(raw, nLine), veil = smooth(raw, nCurt);
    const signAt = (v) => (v < y0 ? "up" : "down");
    const first = [line("axis", x, y0, x + w, y0, 0.5, 0.16, 0, "white", { from: [x, y0, x, y0], d: 0, dur: 1.4 })];
    veil.forEach(([px, py], i) => first.push(line("v" + i, px, y0, px, py, c.phone ? 0.55 : 0.7, 0.075 + 0.05 * Math.min(1, Math.abs(py - y0) / h), 0.02, signAt(py), { from: [px, py, px, py], d: when(px), dur: 0.55 })));
    first.push(...strip("t", curve, c.phone ? 0.95 : 1.15, 2.1, 0.42, (i) => signAt((curve[i][1] + curve[i + 1][1]) / 2), (i) => ({ from: [curve[i][0], curve[i][1], curve[i][0], curve[i][1]], d: when(curve[i][0]), dur: 0.12, heat: 0.75 })));
    first.push(dot("now", end[0], end[1], c.phone ? 2.4 : 3.2, 2.6, 2.4, "white", { from: [end[0], end[1], end[0], end[1]], d: 0.15 + run, dur: 0.5, heat: 1 }));
    const ticks = [0, 0.5, 1].map((u) => ({ x: x + u * w, y: c.pic.foot, text: F.tick(open + u * span), align: ["l", "c", "r"][u * 2] }));
    const beats = [{ at: 0, marks: first, tags: ticks, count: { ms: 150 + run * 1000, at: (u) => { const m = open + u * (pts[pts.length - 1].m - open); let i = 0; while (i < pts.length - 1 && pts[i + 1].m <= m) i++; return pts[i].net; } } }];
    let T = 5200, say = 2700;
    if (sc.year) {
      const days = [...sc.year.days.map((r) => ({ ...r })), { d: sc.tide.day, net: vals[vals.length - 1], now: true }], n = days.length;
      const a = Math.min(0, ...days.map((r) => r.net)), b = Math.max(0, ...days.map((r) => r.net)), YY = (v) => y + (b - v) / ((b - a) || 1) * h, z = YY(0);
      const pitch = w / n, bar = (r, slot, age, sorted) => {
        const px = x + (slot + 0.5) * pitch, lit = r.now ? 1 : 0;
        return line(r.now ? "now" : "d" + r.d, px, z, px, YY(r.net), clamp(pitch * 0.3, 0.42, 2.6) + (lit ? (c.phone ? 0.7 : 1) : 0), lit ? 3 : sorted ? (sorted === "far" ? 0.6 : 0.15) : 0.4, lit ? 1.5 : 0.035, lit ? "white" : toneOf(r.net),
          { info: () => F.day(r.d) + " " + F.money(r.net, true), heat: lit ? 1 : 0, d: (r.now ? 0 : 0.1 + 0.55 * Math.log2(1 + age) / 8), dur: 1.15, take: !!r.now,
            from: r.now ? null : [x - w * (0.02 + 0.9 * Math.log2(1 + age) / 8), z, x - w * (0.02 + 0.9 * Math.log2(1 + age) / 8), YY(r.net)] });
      };
      const slot = days.map((_, i) => i), rank = slot.slice().sort((p, q) => days[p].net - days[q].net || p - q), place = [];
      rank.forEach((i, at) => { place[i] = at; });
      const own = place[n - 1], ground = () => line("axis", x, z, x + w, z, 0.5, 0.14, 0, "white", { d: 0, dur: 1 });
      const far = (i) => (sc.less ? place[i] > own : place[i] < own);
      beats.push({ at: 3300, marks: [ground(), ...days.map((r, i) => bar(r, i, n - 1 - i, null))], fold: "now", tags: [{ x, y: c.pic.foot, text: F.day(days[0].d) + ", " + days[0].d.slice(0, 4), align: "l" }, { x: x + w, y: c.pic.foot, text: F.day(days[n - 1].d), align: "r" }], dur: 1.15 });
      const px = x + (own + 0.5) * pitch, share = F.pct(sc.share, 0), side = sc.less ? (px + x + w) / 2 : (x + px) / 2, room2 = sc.less ? x + w - px : px - x;
      beats.push({ at: 5600, marks: [ground(), ...days.map((r, i) => ({ ...bar(r, place[i], 0, far(i) ? "far" : "near"), d: 0.5 * Math.abs(place[i] - i) / n, dur: 1.25, curl: 0.12 * Math.sign(place[i] - i), from: null }))],
        tags: [{ x: clamp(px, x + 24, x + w - 24), y: c.pic.foot, text: ctxDay(sc), align: "c", hot: true }, room2 > 90 ? { x: side, y: c.pic.foot, text: share + (sc.less ? " higher" : " lower"), align: "c" } : null] });
      T = 9200; say = 6000;
    }
    return { T, say, beats };
  }
  const LINE = 17;
  const ctxDay = () => "Today";

  function money(sc, c) {
    const { x, y, w, h } = c.pic, all = sc.money.names, rows = clamp(Math.floor((h + 6) / (c.phone ? 40 : 46)), 4, c.phone ? 11 : 12), names = all.slice(0, rows);
    const rest = all.slice(rows), pitch = Math.min(h / names.length, c.phone ? 52 : 64), top = y + (h - pitch * names.length) / 2, left = x + (c.phone ? 78 : 132), right = x + w - (c.phone ? 62 : 104);
    const second = names.length > 1 ? names[1].prem : names[0].prem, wide = names[0].prem > 3 * second, max = wide ? second * 2.2 : names[0].prem, K = (right - left) / max, marks = [], tags = [];
    names.forEach((e, r) => {
      const cy = top + (r + 0.5) * pitch, hw = clamp(pitch * 0.1, 2.4, 6);
      const own = wide && r === 0 ? (right - left) / e.prem : K;
      let px = left, j = 0;
      for (const tone of ["up", "flat", "down"]) for (const win of e.wins) {
        const v = win[tone] * own;
        if (v < 0.35) continue;
        const gap = v > 3 ? 1 : 0;
        marks.push(line(e.t + tone + j++, px, cy, px + v - gap, cy, hw, tone === "flat" ? 0.4 : 0.85, tone === "flat" ? 0.02 : 0.07, tone, { d: 0.05 * r + 0.25 * (px - left) / (right - left), dur: 1.05, heat: 0.12, info: () => e.t + " " + F.money(win.prem) }));
        px += v;
      }
      tags.push({ x, y: cy, name: e.t, align: "l", mid: true, wait: 520 + r * 55 }, { x: px + 10, y: cy, text: F.money(e.prem), align: "l", mid: true, wait: 900 + r * 55, fig: true });
    });
    marks.push(line("axis", left - 6, top, left - 6, top + pitch * names.length, 0.5, 0.2, 0, "white", { d: 0, dur: 0.9 }));
    if (wide) tags.push({ x: right, y: top + pitch * 0.5 + 22, text: names[0].t + " is drawn to its own scale", align: "r", mid: true, wait: 1200 });
    if (rest.length && c.W >= 360) tags.push({ x: x + w, y: c.pic.foot, text: "+" + rest.length + (c.phone ? "" : " names") + ", " + F.money(rest.reduce((s, e) => s + e.prem, 0)), align: "r" });
    tags.push({ x, y: c.pic.foot, legend: [["up", "bullish"], ["down", "bearish"], ["flat", "not stated"]], align: "l", wait: 900 });
    return { T: 8200, beats: [{ at: 0, marks, tags, order: "y", dur: 1.1 }] };
  }

  function moves(sc, c) {
    const { x, y, w, h } = c.pic, rows = sc.moves.rows, n = rows.length, big = Math.max(...rows.map((r) => Math.abs(r.z)));
    const edge = clamp(Math.ceil(big * 2) / 2, 3, 4.5), sd = Math.sqrt(rows.reduce((s, r) => s + Math.min(9, r.z * r.z), 0) / n) || 1;
    const top = h - (c.phone ? 6 : 10), pitch = clamp(Math.sqrt(top * w * Math.min(1, sd) / (2 * edge * n * 0.46)), 3.4, c.phone ? 9 : 15), cols = Math.max(8, Math.floor(w / pitch)), step = 2 * edge / cols;
    const X = (z) => x + (clamp(z, -edge, edge) + edge) / (2 * edge) * w, base = y + h, stack = new Map(), rnd = noise(n * 7919 + 17), marks = [], where = new Map();
    const slotOf = (z) => clamp(Math.floor((clamp(z, -edge, edge - 1e-9) + edge) / step), 0, cols - 1), full = new Map();
    for (const r of rows) full.set(slotOf(r.z), (full.get(slotOf(r.z)) || 0) + 1);
    const sorted = rows.slice().sort((a, b) => Math.abs(a.z) - Math.abs(b.z) || (a.t < b.t ? -1 : 1)), dy = Math.min(pitch, top / Math.max(1, n * step * phi(0), ...full.values()));
    for (const r of sorted) {
      const col = slotOf(r.z), k = stack.get(col) || 0, a = Math.abs(r.z), far = a >= 2;
      stack.set(col, k + 1);
      const px = x + (col + 0.5) * pitch * (w / (cols * pitch)), py = base - (k + 0.5) * dy;
      where.set(r.t, [px, py]);
      marks.push(dot("n" + r.t, px, py, Math.min(pitch, dy) * (far ? 0.36 : 0.32), far ? 2.4 : a >= 1 ? 0.42 : 0.15, far ? 1.1 : a >= 1 ? 0.03 : 0.01, a >= 1 ? toneOf(r.z) : "white", { d: 0.7 * rnd(), dur: 1.1 + 0.5 * rnd(), curl: 0.5 * (rnd() - 0.5), heat: far ? 0.8 : 0, z: r.z, info: () => r.t + " " + F.pct(r.chg, 1, true) + ", " + F.px(a, 1) + " implied days" }));
    }
    const axis = line("axis", x, base + 1, x + w, base + 1, 0.5, 0.16, 0, "white", { d: 0.2, dur: 1 });
    const pts = Array.from({ length: 121 }, (_, i) => { const z = -edge + 2 * edge * i / 120; return [X(z), base - n * step * phi(z) * dy]; });
    const curve = strip("u", pts, c.phone ? 0.75 : 0.95, 1.3, 0.3, "ice", (i) => ({ from: [pts[i][0], pts[i][1], pts[i][0], pts[i][1]], d: 1.1 * i / 120, dur: 0.25, heat: 0.5 }));
    const ticks = [-4, -2, 0, 2, 4].filter((z) => Math.abs(z) < edge).map((z) => ({ x: X(z), y: c.pic.foot, text: z === 0 ? "0" : F.signed(z), align: "c" }));
    const posts = [-2, 2].map((z) => line("p" + z, X(z), base, X(z), y + h * 0.22, 0.5, 0.22, 0, "white", { from: [X(z), base, X(z), base], d: 0.2, dur: 0.7 }));
    const labels = sorted.filter((r) => Math.abs(r.z) >= 2).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, c.phone ? 3 : 8).map((r) => ({ x: where.get(r.t)[0], y: where.get(r.t)[1] - 12, text: r.t, align: "c", tone: toneOf(r.z), up: true }));
    const taken = [];
    const clear = labels.filter((l) => { const ok = taken.every((q) => Math.abs(q.x - l.x) > 38 || Math.abs(q.y - l.y) > 16); if (ok) taken.push(l); return ok; });
    return { T: 9000, spot: where, beats: [{ at: 0, marks: [axis, ...marks], tags: ticks, order: "x", dur: 1.6 }, { at: 2300, marks: [axis, ...marks.map((m) => ({ ...m, d: 0, dur: 0.6, curl: 0 })), ...posts, ...curve], tags: [...ticks, ...clear, { x: X(-1.25) - 10, y: base - n * step * phi(1.25) * dy, text: "usual", align: "r", mid: true, tone: "ice" }] }] };
  }

  function one(sc, c, held) {
    const { x, y, w, h } = c.pic, yr = sc.year, n = yr.length, part = c.phone ? 0.68 : 0.72, cw = w * part, vh = h * 0.13, ph = h - vh - 14;
    const lo = Math.min(...yr.map((r) => (r.lo === null ? r.c : r.lo))), hi = Math.max(...yr.map((r) => (r.hi === null ? r.c : r.hi))), top = Math.max(1, ...yr.map((r) => r.vol || 0));
    const X = (i) => x + i / (n - 1) * cw, Y = (v) => y + (hi - v) / ((hi - lo) || 1) * ph, base = y + h, pts = yr.map((r, i) => [X(i), Y(r.c)]), end = pts[n - 1], marks = [];
    const late = (i) => 0.75 + 1.5 * (n - 1 - i) / n, up = toneOf(sc.z);
    yr.forEach((r, i) => {
      if (r.hi !== null && r.lo !== null) marks.push(line("w" + i, X(i), Y(r.hi), X(i), Y(r.lo), c.phone ? 0.4 : 0.7, 0.2, 0.03, "white", { from: [X(i), Y(r.c), X(i), Y(r.c)], d: late(i) + 0.1, dur: 0.5, info: () => F.day(r.d) + " " + F.px(r.c) }));
      if (r.vol) marks.push(line("q" + i, X(i), base, X(i), base - vh * r.vol / top, c.phone ? 0.4 : 0.8, 0.13, 0.02, "white", { from: [X(i), base, X(i), base], d: late(i) + 0.25, dur: 0.5 }));
    });
    marks.push(...strip("c", pts, c.phone ? 0.85 : 1.1, 1.5, 0.34, "white", (i) => ({ from: [pts[i + 1][0], pts[i + 1][1], pts[i + 1][0], pts[i + 1][1]], d: late(i), dur: 0.1, heat: 0.7 })));
    marks.push(dot("n" + sc.t, end[0], end[1], c.phone ? 2.8 : 3.8, 3, 4.2, up, { d: 0, dur: 1, heat: 1, curl: 0.15, take: true }));
    const gx = x + cw + (w - cw) * 0.62, mid = y + h * 0.5, steps = Math.max(1, Math.ceil(Math.abs(sc.z))), unit = Math.min(h * 0.46 / steps, h * 0.2), G = (z) => mid - z * unit, scale = [];
    for (let k = -steps; k <= steps; k++) scale.push(line("g" + k, gx - (k === 0 ? 20 : 11), G(k), gx + (k === 0 ? 20 : 11), G(k), 0.5, k === 0 ? 0.5 : Math.abs(k) === 1 ? 0.7 : 0.24, Math.abs(k) === 1 ? 0.3 : 0, Math.abs(k) === 1 ? "ice" : "white", { from: [gx, G(k), gx, G(k)], d: 0.1 + 0.05 * Math.abs(k), dur: 0.6 }));
    const m = 24, ray = Array.from({ length: m }, (_, i) => line("r" + i, gx, G(sc.z * i / m), gx, G(sc.z * (i + 1) / m), c.phone ? 2.2 : 3, 1.5, 0.3, up, { from: [end[0], end[1], end[0], end[1]], d: 0.25 + 0.7 * i / m, dur: 0.6, heat: 0.35 + 0.6 * i / m, curl: 0.1 }));
    const months = [0, 0.5, 1].map((u) => { const i = Math.round(u * (n - 1)); return { x: X(i), y: c.pic.foot, text: F.day(yr[i].d), align: ["l", "c", "r"][u * 2] }; });
    const out = (o) => { const k = 3.2, q = held && held.get(sc.t) || [x + w / 2, y + h / 2]; return [0, 2].flatMap((j) => [q[0] + (o[j] - q[0]) * k, q[1] + (o[j + 1] - q[1]) * k]); };
    return { T: 8600, beats: [{ at: 0, marks, tags: months, out, dur: 1 }, { at: 3300, marks: [...marks.map((q) => ({ ...q, from: null, d: 0, dur: 0.5, curl: 0 })), ...scale, ...ray], tags: [...months, { x: gx + (c.phone ? 16 : 20), y: G(1), text: "+1", align: "l", mid: true, tone: "ice" }, { x: gx + (c.phone ? 16 : 20), y: G(-1), text: "\u22121", align: "l", mid: true, tone: "ice" }, { x: gx, y: c.pic.foot, text: "implied days", align: "c" }, { x: gx - (c.phone ? 16 : 26), y: G(sc.z), text: F.signed(sc.z, 1), align: "r", mid: true, tone: up, fig: true }] }] };
  }

  function fear(sc, c) {
    const { x, y, w, h } = c.pic, dMax = sc.curve[sc.curve.length - 1].d, root = (d) => Math.sqrt(d) - Math.sqrt(sc.curve[0].d), vs = [...sc.curve.map((p) => p.v), ...sc.past.map((p) => p.v), sc.now, sc.rv === null ? 0 : sc.rv], hi = Math.max(...vs) * 1.06;
    const X = (d) => x + root(d) / root(dMax) * w, Y = (v) => y + (1 - v / hi) * h, pts = smooth(sc.curve.map((p) => [X(p.d), Y(p.v)]), clamp(Math.round(w / c.unit), 50, 260)), at = X(30), reach = c.phone ? 17 : 30, base = y + h;
    const inside = dMax >= 30, marks = [line("axis", x, base, x + w, base, 0.5, 0.16, 0, "white", { d: 0, dur: 0.8 })];
    const veil = smooth(sc.curve.map((p) => [X(p.d), Y(p.v)]), clamp(Math.round(w / 4), 60, 300));
    veil.forEach(([px, py], i) => marks.push(line("f" + i, px, base, px, py, 0.6, 0.05, 0.035, "ice", { d: 0.35 * i / veil.length, dur: 1.1 })));
    marks.push(...strip("k", pts, c.phone ? 0.95 : 1.2, 1.9, 1, "ice", (i) => ({ d: 0.5 * i / pts.length, dur: 1.1, heat: 0.7 })));
    if (sc.rv !== null) for (let i = 0, q = c.phone ? 7 : 9; x + i * q < x + w; i++) marks.push(line("z" + i, x + i * q, Y(sc.rv), x + i * q + q * 0.42, Y(sc.rv), 0.6, 0.75, 0.16, "amber", { d: 0.8 + 0.7 * i * q / w, dur: 0.5 }));
    const past = inside ? sc.past.map((p, i) => line("h" + i, at - reach, Y(p.v), at + reach, Y(p.v), 0.5, 0.22, 0.05, "white", { from: [at, Y(sc.now), at, Y(sc.now)], d: 0.012 * i, dur: 0.7, info: () => F.day(p.d) + " " + F.pct(p.v, 1) })) : [];
    const spot = inside ? [dot("spot", at, Y(sc.now), c.phone ? 3 : 4.2, 3, 4, "white", { from: [at, base, at, base], d: 0.1, dur: 0.8, heat: 1 })] : [];
    const ticks = [1, 7, 30, 90, 180, 365].filter((d) => d <= dMax && d >= sc.curve[0].d && !(c.phone && (d === 180 || d === 7))).map((d) => ({ x: X(d), y: c.pic.foot, text: d === 365 ? "1 year" : d === 1 ? "1 day" : d + (c.phone ? "" : " days"), align: d === 365 ? "r" : d === 1 && c.phone ? "l" : "c" }));
    const last = sc.curve[sc.curve.length - 1].v, a = Y(last) - 12, b = sc.rv === null ? 0 : Y(sc.rv) - 10, apart = Math.abs(a - b) >= LINE ? b : b > a ? a + LINE : a - LINE;
    const rest = [{ x: x + w, y: a, text: F.pct(last, 1), align: "r", tone: "ice", up: true }, sc.rv === null ? null : { x: x + w, y: apart, text: "moved " + F.pct(sc.rv, 1), align: "r", tone: "amber", up: true }];
    const beats = [{ at: 0, marks, tags: [...ticks, ...rest], order: "x", dur: 1.4 }];
    if (inside) beats.push({ at: 2000, marks: [...marks.map((m) => ({ ...m, d: 0, dur: 0.6 })), ...past, ...spot], tags: [...ticks, ...rest, sc.past.length ? { x: at + reach + 8, y: Y(Math.max(...sc.past.map((p) => p.v))), text: "last " + sc.past.length + " sessions", align: "l", mid: true } : null] });
    return { T: 8200, beats };
  }

  function next(sc, c) {
    const { x, y, w, h } = c.pic, steps = sc.steps, room = steps.reduce((s, q) => s + (q.k > 1 ? 1.9 : 1), 0), unit = w / room, gap = Math.min(6, unit * 0.14), hi = Math.max(...steps.map((s) => s.sd || 0)) * 1.12, mid = y + h * 0.5, half = h * 0.36, G = (v) => v / hi * half;
    const marks = [line("axis", x, mid, x + w, mid, 0.5, 0.2, 0, "white", { d: 0, dur: 0.9 })], tags = [], at = new Map();
    let px = x;
    steps.forEach((s, i) => {
      const bw = unit * (s.k > 1 ? 1.9 : 1), x0 = px + gap / 2, x1 = px + bw - gap / 2, cx = (x0 + x1) / 2, big = s === sc.top, tone = big ? "amber" : "ice";
      at.set(s.to, cx);
      if (s.sd !== null) {
        const v = G(s.sd), m = Math.max(3, Math.round((x1 - x0) / (c.phone ? 2.2 : 3)));
        for (let j = 0; j < m; j++) { const qx = x0 + (j + 0.5) / m * (x1 - x0); marks.push(line("b" + i + "." + j, qx, mid + v, qx, mid - v, 0.6, big ? 0.26 : 0.1, big ? 0.16 : 0.05, tone, { d: 0.07 * i, dur: 1, info: () => F.day(s.to) + " \u00b1" + F.pct(s.sd, 2) })); }
        for (const q of [-1, 1]) marks.push(line("e" + i + q, x0, mid + q * v, x1, mid + q * v, c.phone ? 0.9 : 1.2, big ? 2.6 : 1.1, big ? 1.8 : 0.6, tone, { d: 0.07 * i + 0.1, dur: 1, heat: big ? 0.9 : 0.4 }));
      }
      if (!c.phone || i % 2 === 0 || big) tags.push({ x: cx, y: c.pic.foot, text: c.phone ? s.to.slice(8).replace(/^0/, "") : F.day(s.to), align: "c", hot: big, wait: 300 + 60 * i });
      if (big) tags.push({ x: cx, y: mid - G(s.sd) - 12, text: "\u00b1" + F.pct(s.sd, 2), align: "c", tone: "amber", fig: true, up: true, wait: 900 });
      px += bw;
    });
    const spots = [...at.keys()];
    const own = new Map();
    for (const m of sc.marks) { const d = spots.find((k) => k >= m.d); if (!d) continue; const e = own.get(d) || { macro: [], names: [] }; e.macro.push(...m.macro); e.names.push(...m.names); own.set(d, e); }
    const placed = [];
    for (const [d, e] of [...own].sort((a, b) => at.get(a[0]) - at.get(b[0]))) {
      const cx = at.get(d), step = steps.find((s) => s.to === d);
      for (const text of [...new Set(e.macro)].slice(0, 2)) {
        const half = text.length * 3.5 + 3;
        let ty = mid - G(step && step.sd !== null ? step.sd : 0) - (step === sc.top ? 34 : 12);
        while (placed.some((q) => Math.abs(q.x - cx) < q.half + half && Math.abs(q.y - ty) < LINE)) ty -= LINE;
        if (ty - LINE < y) continue;
        placed.push({ x: cx, y: ty, half });
        tags.push({ x: cx, y: ty, text, align: "c", up: true, wait: 1200, slim: c.phone });
      }
      if (e.names.length) tags.push({ x: cx, y: y + h - 14, names: e.names.slice(0, c.phone ? 1 : 3), more: Math.max(0, e.names.length - (c.phone ? 1 : 3)), align: "c", wait: 1400 });
    }
    return { T: 8200, beats: [{ at: 0, marks, tags, order: "x", dur: 1.6 }] };
  }

  function mine(sc, c) {
    const { x, y, w, h } = c.pic, rows = sc.rows.slice(0, c.phone ? 10 : 12), pitch = Math.min(h / rows.length, 58), top = y + (h - pitch * rows.length) / 2, left = x + (c.phone ? 84 : 140), right = x + w - (c.phone ? 60 : 96), big = Math.max(1.5, ...rows.map((r) => Math.abs(r.z))), zero = (left + right) / 2, K = (right - left) / 2 / big, marks = [], tags = [];
    marks.push(line("axis", zero, top, zero, top + pitch * rows.length, 0.5, 0.24, 0, "white", { d: 0, dur: 0.8 }));
    for (const q of [-1, 1]) marks.push(line("one" + q, zero + q * K, top, zero + q * K, top + pitch * rows.length, 0.5, 0.12, 0, "ice", { d: 0.1, dur: 0.8 }));
    rows.forEach((r, i) => {
      const cy = top + (i + 0.5) * pitch, tone = toneOf(r.z), far = Math.abs(r.z) >= 1, m = 10;
      for (let j = 0; j < m; j++) marks.push(line("m" + i + "." + j, zero + r.z * K * j / m, cy, zero + r.z * K * (j + 1) / m, cy, clamp(pitch * 0.07, 1.6, 3.6), far ? 1.3 : 0.6, far ? 0.6 : 0.2, tone, { d: 0.05 * i, dur: 1, heat: far ? 0.5 : 0.1, info: () => r.t + " " + F.pct(r.chg, 1, true) }));
      tags.push({ x, y: cy, name: r.t, align: "l", mid: true, wait: 250 + 50 * i }, { x: x + w, y: cy, text: F.pct(r.chg, 1, true), align: "r", mid: true, tone, fig: true, wait: 450 + 50 * i });
    });
    if (K < 60) tags.push({ x: zero, y: c.pic.foot, text: "\u00b11 implied day", align: "c" });
    else tags.push({ x: zero + K, y: c.pic.foot, text: "+1 implied day", align: "c" }, { x: zero - K, y: c.pic.foot, text: "\u22121", align: "c" });
    return { T: 7000, beats: [{ at: 0, marks, tags, order: "y", dur: 1.2 }] };
  }

  const GLYPH = "M4.8 19V7.34C4.8 6.72 4.8 5.96 5.28 5.48C5.76 5 6.52 5 7.14 5C7.19 5 8.76 5 10.16 7.59C10.82 8.81 11.57 10.85 12 12C12.43 13.15 13.18 15.19 13.84 16.41C15.24 19 16.81 19 16.86 19C17.48 19 18.24 19 18.72 18.52C19.2 18.04 19.2 17.28 19.2 16.66V5";

  function end(sc, c) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", GLYPH);
    const L = path.getTotalLength(), m = 260, size = Math.min(c.W * 0.56, c.H * 0.34, 380), k = size / 24, cx = c.W / 2, cy = c.H * (c.phone ? 0.4 : 0.38), q = [], rnd = noise(41);
    for (let i = 0; i <= m; i++) { const p = path.getPointAtLength(L * i / m); q.push([cx + (p.x - 12) * k, cy + (p.y - 12) * k]); }
    const marks = strip("N", q, Math.max(1.6, k * 0.3), 1.9, 0.9, "white", (i) => ({ d: 0.5 * rnd(), dur: 1.3, heat: 0.8, curl: 0.7 * (rnd() - 0.5) }));
    return { T: Infinity, beats: [{ at: 0, marks, tags: [], dur: 1.8, order: "rank" }] };
  }

  const PLATES = { tide, money, moves, one, fear, next, mine, end };

  function couple(olds, marks, how) {
    const pairs = [], byKey = new Map(), left = [], want = [];
    marks.forEach((m, j) => byKey.set(m.key, j));
    olds.forEach((o, i) => { if (byKey.has(o.key)) pairs.push([i, byKey.get(o.key)]); else left.push(i); });
    const met = new Set(pairs.map((p) => p[1])), takers = [];
    marks.forEach((m, j) => { if (m.take) takers.push(j); if (!met.has(j) && !m.from) want.push(j); });
    const mid = (p) => [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2], axis = how.order === "y" ? 1 : 0;
    if (how.leave) for (let k = left.length - 1; k >= 0; k--) if (how.leave(olds[left[k]].key)) pairs.push([left.splice(k, 1)[0], -1]);
    if (how.fold !== undefined && byKey.has(how.fold)) { for (const i of left) pairs.push([i, byKey.get(how.fold)]); left.length = 0; }
    if (left.length && want.length) {
      if (how.order !== "rank") {
        left.sort((a, b) => mid(olds[a].p)[axis] - mid(olds[b].p)[axis] || a - b);
        want.sort((a, b) => mid(marks[a].p)[axis] - mid(marks[b].p)[axis] || a - b);
      }
      const n = Math.min(Math.max(left.length, want.length), N - pairs.length);
      for (let i = 0; i < n; i++) pairs.push([left[Math.floor(i * left.length / n)], want[Math.floor(i * want.length / n)]]);
      want.length = 0;
    } else for (const i of left) pairs.push([i, -1]);
    const seen = new Set(pairs.map((p) => p[1]));
    marks.forEach((m, j) => { if (!seen.has(j)) pairs.push([-1, j]); });
    return pairs.slice(0, N);
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { minuteArt: Object.freeze({ N, PLATES, couple, smooth, noise, mix, clamp, line, dot, strip, toneOf, TONE }) }));
})();
