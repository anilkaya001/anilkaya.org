(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.minuteArt || !UI.playModel || UI.playArt) return;
  const { F, minuteArt: ART, playModel: PLAY } = UI, { line, dot, strip, clamp, toneOf } = ART;
  const LINE = 17, HAIR = 0.018;

  function curve(pts) {
    const m = pts.length, dx = [], s = [], t = [];
    for (let i = 0; i < m - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0] || 1e-4; s[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    t[0] = s[0]; t[m - 1] = s[m - 2];
    for (let i = 1; i < m - 1; i++) { const a = 2 * dx[i] + dx[i - 1], b = dx[i] + 2 * dx[i - 1]; t[i] = s[i - 1] * s[i] <= 0 ? 0 : (a + b) / (a / s[i - 1] + b / s[i]); }
    return (x) => {
      let i = 0;
      while (i < m - 2 && x > pts[i + 1][0]) i++;
      const u = clamp((x - pts[i][0]) / dx[i], 0, 1), u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * pts[i][1] + (u3 - 2 * u2 + u) * dx[i] * t[i] + (3 * u2 - 2 * u3) * pts[i + 1][1] + (u3 - u2) * dx[i] * t[i + 1];
    };
  }

  const big = (c) => c.W >= 2000;
  const lineOf = (c) => (big(c) ? 23 : LINE);
  const letter = (c) => (c.phone ? 7.2 : big(c) ? 10 : 7.8);
  const middle = (t, c) => t.y + (t.mid ? 0 : t.up ? -0.5 : 0.5) * (big(c) ? 22 : 16);
  function apart(list, c) {
    const kept = [];
    for (const t of list) {
      if (!t) continue;
      const wide = (t.text || "").length * letter(c) * (t.fig ? 1.25 : 1), left = t.align === "r" ? t.x - wide : t.align === "c" ? t.x - wide / 2 : t.x, box = [left, left + wide, middle(t, c)];
      if (kept.some((k) => Math.abs(k.box[2] - box[2]) < lineOf(c) && k.box[0] < box[1] + 8 && box[0] < k.box[1] + 8)) continue;
      kept.push({ t, box });
    }
    return kept.map((k) => k.t);
  }

  function frame(sc, c, short) {
    const { x, y, w, h } = c.pic, a = sc.axis, said = PLAY.figure({ unit: "px", v: a.px }), label = Math.max(c.phone ? 34 : 48, (said.length + 1) * letter(c) + 2), xn = x + w * (c.phone ? 0.31 : 0.29), x1 = x + w * (c.phone ? 0.82 : 0.88), per = (x1 - xn) / a.n, stop = short ? x1 : x + w;
    const Y = (v) => y + (a.hi - v) / (a.hi - a.lo) * h, V = (q) => a.hi - (q - y) / h * (a.hi - a.lo), X = (s) => xn + s * per;
    const n = sc.closes.length, back = Math.min(n - 1, Math.max(2, Math.floor((xn - x - label) / per))), inside = (v) => v >= a.lo && v <= a.hi, marks = [];
    for (const v of a.ticks) if (Math.abs(Y(v) - Y(a.px)) > 9) marks.push(line("t" + v, x + label, Y(v), stop, Y(v), 0.5, HAIR, 0, "white", { d: 0.1, dur: 1 }));
    for (let i = n - 1 - back; i < n - 1; i++) {
      const p = sc.closes[i].c, q = sc.closes[i + 1].c;
      if (inside(p) && inside(q)) marks.push(line("c" + i, X(i - n + 1), Y(p), X(i - n + 2), Y(q), c.phone ? 0.9 : 1.15, 1.2, 0.2, "white", { d: 0, dur: 1.1, heat: 0.6 }));
    }
    marks.push(line("px", xn, Y(a.px), stop, Y(a.px), 0.5, 0.16, 0, "white", { d: 0.15, dur: 1 }));
    marks.push(dot("now", xn, Y(a.px), c.phone ? 2.8 : big(c) ? 5 : 3.8, 3, 2.6, "white", { d: 0, dur: 1.1, heat: 1 }));
    const near = a.ticks.filter((v) => Math.abs(Y(v) - Y(a.px)) >= lineOf(c)), tags = near.map((v) => ({ x, y: Y(v), text: F.strike(v), align: "l", mid: true, stay: "t" })).concat({ x, y: Y(a.px), text: said, align: "l", mid: true, hot: true, stay: "px" });
    return { x, y, w, h, xn, x1, per, X, Y, V, label, marks, tags, inside, px: a.px, first: n - 1 - back };
  }

  const meets = (pts, x0, y0, x1, y1) => pts.some((q, i) => {
    if (!i) return false;
    const p = pts[i - 1], a = clamp((x0 - p[0]) / (q[0] - p[0] || 1), 0, 1), b = clamp((x1 - p[0]) / (q[0] - p[0] || 1), 0, 1), u = p[1] + (q[1] - p[1]) * a, v = p[1] + (q[1] - p[1]) * b;
    return q[0] >= x0 && p[0] <= x1 && Math.max(u, v) >= y0 && Math.min(u, v) <= y1;
  });
  const rangeOf = (yr) => [Math.min(...yr.map((r) => (r.lo === null ? r.c : r.lo))), Math.max(...yr.map((r) => (r.hi === null ? r.c : r.hi)))];
  const PART = (c) => (c.phone ? 0.7 : 0.76);

  function price(sc, c) {
    const { x, y, w, h } = c.pic, yr = sc.year, n = yr.length, cw = w * PART(c), vh = h * 0.13, ph = h - vh - 14;
    const [lo, hi] = rangeOf(yr), top = Math.max(1, ...yr.map((r) => r.vol || 0));
    const X = (i) => x + i / (n - 1) * cw, Y = (v) => y + (hi - v) / ((hi - lo) || 1) * ph, base = y + h, pts = yr.map((r, i) => [X(i), Y(r.c)]), end = pts[n - 1], run = 2.7, when = (i) => 0.15 + run * i / (n - 1), marks = [], tone = toneOf(sc.chg);
    yr.forEach((r, i) => {
      if (r.hi !== null && r.lo !== null) marks.push(line("w" + i, X(i), Y(r.hi), X(i), Y(r.lo), c.phone ? 0.4 : 0.7, 0.2, 0.03, "white", { from: [X(i), Y(r.c), X(i), Y(r.c)], d: when(i) + 0.05, dur: 0.45, info: () => F.day(r.d) + " " + F.px(r.c) }));
      if (r.vol) marks.push(line("q" + i, X(i), base, X(i), base - vh * r.vol / top, c.phone ? 0.4 : 0.8, 0.13, 0.02, "white", { from: [X(i), base, X(i), base], d: when(i) + 0.1, dur: 0.5 }));
    });
    marks.push(...strip("c", pts, c.phone ? 0.9 : 1.15, 1.6, 0.36, "white", (i) => ({ from: [pts[i][0], pts[i][1], pts[i][0], pts[i][1]], d: when(i), dur: 0.1, heat: 0.75 })));
    marks.push(dot("now", end[0], end[1], c.phone ? 2.8 : big(c) ? 5 : 3.8, 3, 3.6, "white", { from: [end[0], end[1], end[0], end[1]], d: 0.15 + run, dur: 0.45, heat: 1 }));
    const months = (cw < 230 ? [0, 1] : [0, 0.5, 1]).map((u) => { const i = Math.round(u * (n - 1)); return { x: X(i), y: c.pic.foot, text: F.day(yr[i].d) + (u ? "" : ", " + yr[i].d.slice(0, 4)), align: ["l", "c", "r"][u * 2] }; });
    const count = { ms: 150 + run * 1000, tone: "white", at: (u) => yr[Math.round(clamp(u, 0, 1) * (n - 1))].c }, beats = [{ at: 0, marks, tags: months, count }];
    if (sc.z === null) return { T: 7200, say: 3000, beats };
    const gx = x + cw + (w - cw) * 0.6, size = Math.abs(sc.z), steps = Math.max(1, Math.ceil(size - 0.05)), unit = Math.min(h * 0.46 / steps, h * 0.22), mid = clamp(end[1], y + unit * steps + 6, base - unit * steps - 6), G = (z) => mid - z * unit, scale = [], arm = c.phone ? 9 : big(c) ? 20 : 13;
    for (let k = -steps; k <= steps; k++) {
      const one = Math.abs(k) === 1;
      scale.push(line("g" + k, gx - (k === 0 ? arm * 1.7 : arm), G(k), gx + (k === 0 ? arm * 1.7 : arm), G(k), 0.5, k === 0 ? 0.5 : one ? 0.8 : 0.24, one ? 0.35 : 0, one ? "ice" : "white", { from: [end[0], end[1], end[0], end[1]], d: 0.05 * Math.abs(k), dur: 0.7 }));
      if (k < steps) for (let j = 1; j < 5; j++) scale.push(line("s" + k + "." + j, gx - arm * 0.4, G(k + j / 5), gx + arm * 0.4, G(k + j / 5), 0.5, 0.16, 0, "white", { from: [gx, G(0), gx, G(0)], d: 0.15, dur: 0.6 }));
    }
    const m = 24, hot = clamp(size, 0.12, 1), ray = Array.from({ length: m }, (_, i) => line("r" + i, gx, G(sc.z * i / m), gx, G(sc.z * (i + 1) / m), c.phone ? 2.2 : big(c) ? 4.4 : 3, 1.5, 0.3 * hot, tone, { from: [end[0], end[1], end[0], end[1]], d: 0.35 + 0.8 * i / m, dur: 0.6, heat: 0.35 + 0.6 * i / m, curl: 0.1 }));
    const off = arm + (c.phone ? 6 : 10);
    beats.push({ at: 3150, marks: [...marks.map((q) => ({ ...q, from: null, d: 0, dur: 0.5, curl: 0 })), ...scale, ...ray, dot("tip", gx, G(sc.z), c.phone ? 2.4 : 3.2, 2.6, 2.4 * hot, tone, { from: [end[0], end[1], end[0], end[1]], d: 1.1, dur: 0.6, heat: 1 })],
      tags: [...months, { x: gx + off, y: G(1), text: "+1", align: "l", mid: true, tone: "ice" }, { x: gx + off, y: G(-1), text: "\u22121", align: "l", mid: true, tone: "ice" }, { x: gx, y: c.pic.foot, text: "implied days", align: "c" }, size < 0.05 ? null : { x: gx - off, y: G(sc.z), text: F.signed(sc.z, 1), align: "r", mid: true, tone, fig: true, wait: 1300 }] });
    return { T: 8400, say: 3300, beats };
  }

  function away(sc, c, fr) {
    const yr = sc.closes, n = yr.length, cw = c.pic.w * PART(c), [lo, hi] = rangeOf(yr), ph = c.pic.h * 0.87 - 14, kx = fr.per / (cw / (n - 1)), px = (v) => hi - (v - c.pic.y) / ph * ((hi - lo) || 1), y0 = fr.Y(fr.px);
    return (p, key) => (key[0] === "e" ? [p[0], y0, p[2], y0] : key[0] === "c" ? [fr.xn + (p[0] - c.pic.x - cw) * kx, fr.Y(px(p[1])), fr.xn + (p[2] - c.pic.x - cw) * kx, fr.Y(px(p[3]))] : p);
  }
  const gone = (fr) => (key) => key[0] === "e" || (key[0] === "c" && Number(key.slice(1)) < fr.first);

  const stamp = (sc, e) => (e === "rest" ? "other" : PLAY.far(sc.day, e) ? F.day(e).slice(0, 3) + " " + e.slice(0, 4) : F.day(e));
  function columns(sc, c, room) {
    const least = (e) => Math.max(c.phone ? 48 : big(c) ? 88 : 64, stamp(sc, e).length * letter(c) + 2), pad = c.phone ? 10 : 24, most = clamp(Math.floor(room / (c.phone ? 54 : big(c) ? 130 : 92)), 3, 10), by = new Map(), cells = new Map();
    for (const q of sc.list) by.set(q.e, (by.get(q.e) || 0) + q.p);
    const rank = [...by].sort((a, b) => b[1] - a[1]).map((r) => r[0]), cols = rank.length <= most ? rank.sort() : rank.slice(0, most - 1).sort().concat("rest");
    for (const q of sc.list) {
      const e = cols.includes(q.e) ? q.e : "rest", lane = q.k > sc.axis.hi ? "hi" : q.k < sc.axis.lo ? "lo" : null, key = e + "|" + (lane || q.k), own = cells.get(key) || { e, lane, k: q.k, p: 0, wins: [] };
      own.p += q.p; own.wins.push(q);
      if (own.k !== q.k) own.k = null;
      cells.set(key, own);
    }
    const list = [...cells.values()].sort((a, b) => b.p - a.p), top = cols.map((e) => list.find((q) => q.e === e).p), need = (K) => top.reduce((s, v, i) => s + Math.max(least(cols[i]), v * K + pad), 0);
    let lo = 0, hi = room / top.reduce((a, b) => Math.max(a, b));
    for (let i = 0; i < 40; i++) { const K = (lo + hi) / 2; if (need(K) > room) hi = K; else lo = K; }
    const spare = (room - need(lo)) / cols.length, at = [];
    cols.reduce((s, e, i) => { at.push(s); return s + Math.max(least(e), top[i] * lo + pad) + spare; }, 0);
    return { cols, at, K: lo, list };
  }

  function money(sc, c) {
    const fr = frame(sc, c), { x, y, w, h, xn, Y } = fr, gap = c.phone ? 8 : 16, { cols, at, K, list } = columns(sc, c, x + w - xn - gap), marks = fr.marks.slice(), up = y - (big(c) ? 18 : 10), under = y + h + (c.phone ? 8 : 9), lanes = [["hi", up, "higher"], ["lo", under, "lower"]].filter((q) => list.some((r) => r.lane === q[0])), tags = fr.tags.filter((t) => t.stay !== "t" || lanes.every((q) => Math.abs(q[1] - t.y) >= lineOf(c))), y0 = Y(fr.px), boxes = [[x, xn + 6, y0 - 8, y0 + 8], [xn, x + w, y0 - 1, y0 + 1]];
    const where = (e) => xn + gap + at[cols.indexOf(e)], gaps = cols.flatMap((e) => { const ks = list.filter((q) => q.e === e && !q.lane).map((q) => Y(q.k)).sort((a, b) => a - b); return ks.slice(1).map((v, i) => v - ks[i]); }), hw = clamp(0.4 * Math.min(1e9, ...gaps), 1.2, c.phone ? 2.6 : big(c) ? 5 : 3.6);
    cols.forEach((e, i) => {
      const cx = where(e);
      marks.push(line("e" + i, cx, y, cx, y + h, 0.5, HAIR * 1.4, 0, "white", { from: [cx, y0, cx, y0], d: 0.25 + 0.05 * i, dur: 0.9 }));
      tags.push({ x: cx, y: c.pic.foot, text: stamp(sc, e), align: "l", wait: 400 + 50 * i });
    });
    let j = 0;
    const seen = list.map((q) => {
      const yy = q.lane === "hi" ? up : q.lane === "lo" ? under : Y(q.k), top = q.wins.some((v) => v.k === sc.top.k && v.e === sc.top.e), start = where(q.e) + 1;
      let sx = start;
      for (const win of q.wins) for (const tone of ["up", "flat", "down"]) {
        const v = win[tone] * K;
        if (v < 0.4) continue;
        marks.push(line("b" + j++, sx, yy, sx + v - (v > 5 ? 1.2 : 0), yy, hw, tone === "flat" ? 0.42 : top ? 1.3 : 0.95, tone === "flat" ? 0.05 : top ? 0.75 : 0.32, tone, { d: 0.25 + 0.45 * (sx - xn) / w, dur: 1.15, heat: top ? 0.55 : 0.2, curl: 0.07 * ((j % 5) - 2), info: () => (win.cp === "C" ? "Calls" : "Puts") + " at " + F.strike(win.k) + ", " + F.day(win.e) + ", " + F.money(win.p) }));
        sx += v;
      }
      boxes.push([start, sx, yy - hw - 1, yy + hw + 1]);
      return { q, top, start, end: sx, yy };
    });
    for (const [, at1, text] of lanes) tags.push({ x, y: at1, text, align: "l", mid: true, wait: 700 });
    for (const s of seen.sort((a, b) => b.top - a.top || b.q.p - a.q.p).slice(0, c.phone ? 3 : 6)) {
      const text = [s.q.k === null ? null : F.strike(s.q.k), s.top || !c.phone || s.q.k === null ? F.money(s.q.p) : null].filter(Boolean).join("  "), wide = text.length * letter(c) * (s.top ? 1.22 : 1.02), half = big(c) ? 12 : 9;
      const free = (soft) => [[s.end + 8, s.yy], [s.start, s.yy - hw - half - 2], [s.start, s.yy + hw + half + 2], [s.end - wide, s.yy - hw - half - 2]].find(([a, b]) => a + wide <= x + w + 1 && a >= xn && b > y - 20 && b < y + h + 14 && !boxes.some((r) => a < r[1] + 4 && a + wide > r[0] - 4 && b - half < r[3] && b + half > r[2]) && !(soft && cols.some((e) => where(e) > a + 3 && where(e) < a + wide - 3)));
      const spot = free(true) || free(false);
      if (!spot) continue;
      boxes.push([spot[0], spot[0] + wide, spot[1] - half, spot[1] + half]);
      tags.push({ x: spot[0], y: spot[1], text, align: "l", mid: true, fig: s.top, hot: !s.top, wait: 1100 });
    }
    tags.push({ x: x + w + 8, y: c.H - (c.phone ? 47 : 48), legend: [["up", "bullish"], ["down", "bearish"], ["flat", c.phone ? "no side" : "no side stated"]], align: "r", wait: 900 });
    return { T: 8200, say: 900, beats: [{ at: 0, marks, tags, leave: gone(fr), out: away(sc, c, fr), order: "y", dur: 1.1 }] };
  }

  function wall(fr, key, v, text, tone, k, tags) {
    if (v === null || !fr.inside(v)) return [];
    const right = fr.x + fr.w, off = fr.Y(v) - fr.Y(fr.px), under = off > 0 && off < 22, amber = tone === "amber";
    tags.push({ x: right, y: fr.Y(v) + (under ? 4 : -4), text, align: "r", up: !under, tone: amber ? "amber" : null, hot: !amber, wait: 700, of: key });
    return [line(key, fr.xn, fr.Y(v), right, fr.Y(v), 0.6, k, amber ? 0.5 : 0.08, tone, { d: 0.25, dur: 0.9, heat: amber ? 0.5 : 0.2 })];
  }

  function dealers(sc, c) {
    const fr = frame(sc, c), { x, w, xn, Y } = fr, start = xn + (c.phone ? 3 : 5), room = x + w - start - (c.phone ? 66 : big(c) ? 150 : 104), base = fr.marks, own = sc.strikes.filter((r) => fr.inside(r.k)), most = Math.max(...own.map((r) => Math.abs(r.g)), 1), fat = clamp(0.4 * Math.min(1e9, ...own.slice(1).map((r, i) => Math.abs(Y(r.k) - Y(own[i].k)))), 0.7, c.phone ? 2 : big(c) ? 4 : 2.8);
    const names = [["wc", sc.walls.call, c.phone ? "Call " : "Call wall "], ["wp", sc.walls.put, c.phone ? "Put " : "Put wall "]], first = [], last = [];
    const one = names.flatMap(([key, v, word]) => wall(fr, key, v, word + F.strike(v), "white", 0.34, first)), two = wall(fr, "wf", sc.flip, "Flip " + F.px(sc.flip, sc.flip < 1000 ? 2 : 0), "amber", 1.2, last).concat(names.flatMap(([key, v, word]) => wall(fr, key, v, word + F.strike(v), "white", 0.3, last)));
    const bars = own.map((r) => { const a = Math.abs(r.g) / most; return line("g" + r.k, start, Y(r.k), start + Math.max(1, a * room * 0.8), Y(r.k), fat, 0.45 + 0.75 * a, 0.05 + 0.3 * a, r.g < 0 ? "amber" : "ice", { d: 0.15, dur: 1.1, heat: 0.1 + 0.4 * a, info: () => F.strike(r.k) + ", " + (r.g < 0 ? "short " : "long ") + F.money(Math.abs(r.g)) }); });
    const top = own.reduce((a, b) => (Math.abs(b.g) > Math.abs(a.g) ? b : a), own[0] || null);
    if (top) {
      const text = F.money(top.g, true), end = start + room * 0.8, at = Y(top.k), tall = big(c) ? 23 : 18, wide = text.length * letter(c) * 1.25, through = [sc.axis.px, sc.walls.call, sc.walls.put].filter((v) => v !== null && fr.inside(v)).map(Y);
      const free = (x0, y0) => through.every((q) => q < y0 || q > y0 + tall) && bars.every((q) => q.key === "g" + top.k || q.p[2] < x0 - 4 || q.p[1] + fat < y0 || q.p[1] - fat > y0 + tall);
      const spot = [[end + 10, at - tall / 2], [end - wide, at - fat - 3 - tall], [end - wide, at + fat + 3]].find((q) => free(...q)) || [end + 10, at - tall / 2];
      first.unshift({ x: spot[0], y: spot[1] + tall / 2, text, align: "l", mid: true, fig: true, tone: top.g < 0 ? "amber" : "ice", wait: 900 });
    }
    const foot = (text) => ({ x: Math.max(x, Math.min(start, x + w - text.length * letter(c))), y: c.pic.foot, text, align: "l", wait: 500 });
    first.push(foot("dealer gamma per 1%, by strike"));
    const pts = sc.pts, lo = Math.max(sc.axis.lo, pts[0][0]), hi = Math.min(sc.axis.hi, pts[pts.length - 1][0]), rows = clamp(Math.round((Y(lo) - Y(hi)) / (c.phone ? 3 : big(c) ? 4.4 : 3.2)), 24, 200), G = (v) => PLAY.gammaAt(pts, v) || 0, max = Math.max(...Array.from({ length: rows + 1 }, (_, i) => Math.abs(G(lo + (hi - lo) * i / rows))), 1), L = (g) => start + Math.abs(g) / max * room, tip = [], veil = [], prices = Array.from({ length: rows + 1 }, (_, i) => lo + (hi - lo) * i / rows);
    if (sc.flip !== null && sc.flip > lo && sc.flip < hi) prices.splice(prices.findIndex((v) => v >= sc.flip), 0, sc.flip);
    for (let i = 0; i < prices.length; i++) {
      const v = prices[i], g = v === sc.flip ? 0 : G(v), a = Math.abs(g) / max;
      tip.push([L(g), Y(v), g]);
      veil.push(line("m" + i, start, Y(v), L(g), Y(v), c.phone ? 0.55 : big(c) ? 0.9 : 0.62, 0.16 + 0.26 * a, 0.02 + 0.045 * a, g < 0 ? "amber" : "ice", { d: 0.5 * Math.abs(v - sc.axis.px) / (hi - lo), dur: 1.2, info: () => "At " + F.px(v) + ", " + (g < 0 ? "short " : "long ") + F.money(Math.abs(g)) }));
    }
    const rim = strip("k", tip, c.phone ? 1 : big(c) ? 1.9 : 1.3, 1.9, 0.7, (i) => (tip[i][2] + tip[i + 1][2] < 0 ? "amber" : "ice"), (i) => ({ d: 0.5 * Math.abs(i / rows - 0.5), dur: 1.2, heat: 0.7 }));
    for (const [v, dir] of [[hi, -1], [lo, 1]]) { const g = G(v); if (g) last.push({ x: start, y: Y(v) + dir * (c.phone ? 7 : 9), text: g > 0 ? "long gamma" : "short gamma", align: "l", up: dir < 0, tone: g > 0 ? "ice" : "amber", wait: 900 }); }
    last.push(foot((c.phone ? "gamma" : "dealer gamma") + " per 1%, if the price stood there"));
    const yp = Y(sc.axis.px), here = sc.axis.px > lo && sc.axis.px < hi ? [dot("at", L(sc.at), yp, c.phone ? 2.8 : big(c) ? 5 : 3.8, 2.8, 2.2, sc.at < 0 ? "amber" : "ice", { from: [xn, yp, xn, yp], d: 0.7, dur: 0.8, heat: 1 })] : [];
    if (here.length && sc.flip !== null) {
      const text = F.money(sc.at, true), tall = big(c) ? 23 : 18, wide = text.length * letter(c) * 1.25, down = Math.sign(sc.axis.px - sc.flip) || 1, over = [sc.axis.px, sc.flip, sc.walls.call, sc.walls.put].filter((v) => v !== null && fr.inside(v)).map(Y), past = (y0) => Math.max(L(sc.at), ...tip.filter((q) => q[1] > y0 - 5 && q[1] < y0 + tall + 5).map((q) => q[0])) + (c.phone ? 9 : 14);
      const places = [down, -down].flatMap((d) => Array.from({ length: 2 * tall }, (_, i) => (d > 0 ? yp + 2 + i : yp - 2 - i - tall))).filter((q) => over.every((v) => v < q - 1 || v > q + tall + 1) && past(q) + wide <= x + w), tag = (y0) => ({ x: past(y0), y: y0 + tall / 2, text, align: "l", mid: true, fig: true, wait: 1300 }), named = last.filter((t) => t.of), beside = (list) => { const own = apart(list, c).length; return places.find((q) => apart([...list, tag(q)], c).length > own); };
      const y0 = [named, named.filter((t) => t.of === "wf")].map(beside).find((q) => q !== undefined);
      if (y0 !== undefined) last.splice(named.filter((t) => t.of === "wf").length, 0, tag(y0));
    }
    const [t1, t2] = [first, last].map((q) => apart(fr.tags.concat(q), c)), told = (lines, tags) => lines.filter((q) => tags.some((t) => t.of === q.key));
    return { T: 9400, say: 3900, beats: [{ at: 0, marks: [...base, ...told(one, t1), ...bars], tags: t1, leave: gone(fr), out: away(sc, c, fr), order: "y", dur: 1.1 }, { at: 3200, marks: [...base.map((m) => ({ ...m, d: 0 })), ...told(two, t2), ...veil, ...rim, ...here], tags: t2, order: "y", dur: 1.2 }] };
  }

  function odds(sc, c) {
    const fr = frame(sc, c, true), { x, y, w, h, xn, x1, Y, X } = fr, N = sc.threads.length, a = sc.axis, m = clamp(Math.min(34, Math.round((x1 - xn) / (c.phone ? 9 : 22))), 18, 34), xs = Array.from({ length: m + 1 }, (_, j) => xn + (x1 - xn) * Math.pow(j / m, 1.35)), rare = sc.rare.n, edge = N / rare;
    const thin = c.phone ? 0.62 : big(c) ? 1.1 : 0.8, flat = [], open = [], burnt = [], keys = [], rim = (a.hi - a.lo) * 0.07, near = (q) => xs.reduce((b, v, j) => (Math.abs(v - q) < Math.abs(xs[b] - q) ? j : b), 0);
    if (sc.report !== null) {
      const j = Math.max(2, near(X(sc.report))), was = X(sc.report - 1);
      xs[j] = X(sc.report);
      if (sc.report > 1) xs[Math.min(j - 1, Math.max(1, near(was)))] = was;
    }
    const seen = curve([[xn, 0], ...sc.at.map((s) => [X(s), s])]), slotAt = (s) => { const i = sc.at.findIndex((q) => q >= s - 1e-6); return i < 0 ? sc.at.length - 1 : i; };
    sc.threads.forEach((path, i) => {
      const pts = [[xn, a.px]], brk = path.findIndex((v) => v === null);
      sc.at.forEach((s, j) => { if (brk < 0 || j < brk) pts.push([X(s), path[j]]); });
      const f = curve(pts.length > 1 ? pts : [[xn, a.px], [x1, a.px]]), last = pts[pts.length - 1][0], tail = i < edge ? "down" : i >= N - edge ? "up" : null, lit = tail && (tail === "up" ? sc.rare.hi : sc.rare.lo) !== null;
      const V = xs.map((q) => (q > last + 0.5 ? null : f(q)));
      for (let j = 0; j < m; j++) {
        const p = V[j], q = V[j + 1];
        if (p === null || q === null || !fr.inside(p) || !fr.inside(q)) continue;
        const own = sc.seen[slotAt(seen(xs[j + 1]))], dim = (own && q >= own[0] * 0.995 && q <= own[1] * 1.005 ? 1 : 0.38) * clamp(Math.min(a.hi - q, q - a.lo) / rim, 0.12, 1), key = "h" + i + "." + j, at = [xs[j], Y(p), xs[j + 1], Y(q)], wait = 0.55 * Math.pow((xs[j + 1] - xn) / (x1 - xn), 0.6);
        keys.push({ key, i, at, dim });
        flat.push(line(key, xs[j], Y(a.px), xs[j + 1], Y(a.px), thin, 0.34, 0.05, "ice", { d: 0.12 * j / m, dur: 0.85 }));
        open.push(line(key, ...at, thin, 0.44 * dim, 0.07 * dim, "ice", { d: wait, dur: 1.35, heat: 0.25 }));
        burnt.push(line(key, ...at, lit ? thin * 1.5 : thin, (lit ? 1.7 : 0.3) * dim, (lit ? 0.62 : 0.045) * dim, "ice", { d: 0.35 * j / m, dur: 0.7, heat: lit ? 1 : 0.15 }));
      }
    });
    const still = fr.marks.map((q) => ({ ...q, d: 0 })), y0 = Y(a.px), home = { from: [x1, y0, x1, y0] }, end = line("end", x1, y, x1, y + h, 0.5, 0.2, 0, "white", { ...home, d: 0.7, dur: 0.9 }), cross = [line("fx", x1, y0, x1, y0, 0.5, 0, 0, "white", {}), line("fy", x1, y0, x1, y0, 0.5, 0, 0, "white", {}), dot("fp", x1, y0, 3, 0, 0, "white", {})];
    const sides = [["hi", sc.rare.hi, y], ["lo", sc.rare.lo, y + h]].filter((q) => q[1] !== null && fr.inside(q[1])), arm = c.phone ? 5 : big(c) ? 11 : 7, tails = sides.flatMap(([key, v, stop]) => [line("z" + key, x1, Y(v), x1, stop, c.phone ? 1.1 : big(c) ? 2.2 : 1.6, 1.3, 0.5, "ice", { ...home, d: 0.25, dur: 0.8, heat: 0.7 }), line("y" + key, x1 - arm, Y(v), x1 + arm, Y(v), c.phone ? 0.9 : 1.2, 1.9, 0.5, "ice", { ...home, d: 0.25, dur: 0.8, heat: 1 })]);
    const days = [{ x: xn, y: c.pic.foot, text: "today", align: "c", hot: true }, { x: x1, y: c.pic.foot, text: F.day(sc.expiry), align: "c", hot: true }], half = Math.round(sc.s / 2);
    const due = sc.report === null ? null : X(sc.report), told = due !== null && due - xn > 52 && x1 - due > 56, event = due === null ? [] : [line("rep", due, y, due, y + h, 0.6, 0.55, 0.16, "amber", { from: [due, y0, due, y0], d: 0.5, dur: 0.9, heat: 0.3 })];
    const there = sc.report === null ? [] : sc.threads.map((q) => q[slotAt(sc.report)]).filter((v) => v !== null).map(Y), under = Math.max(...there, y) < y + h - 24, over1 = Math.min(...there, y + h) > y + 24;
    if (due !== null) days.splice(1, 0, told ? { x: due, y: c.pic.foot, text: "report", align: "c", tone: "amber" } : under || over1 ? { x: due - 6, y: under ? y + h - 2 : y + 2, text: "report", align: "r", up: under, tone: "amber" } : null);
    else if (sc.s >= 6 && (x1 - xn) > 170) days.splice(1, 0, { x: X(half), y: c.pic.foot, text: F.day(sc.dates[half]), align: "c" });
    const ends = sides.map(([key, v]) => ({ x: c.phone ? x + w : x1 + arm + 7, y: Y(v), text: F.px(v, v < 1000 ? 2 : 0), align: c.phone ? "r" : "l", mid: true, fig: true, tone: "ice", wait: 500, side: key, rest: true }));
    if (c.phone) for (const t of ends) t.y += t.side === "hi" ? -12 : 12;
    const cell = { s: 0, v: 0 }, out = new Uint8Array(N);
    const read = (mx, my, paint) => {
      const s = clamp(Math.round((clamp(mx, xn, x1) - xn) / fr.per), 1, sc.s), v = fr.V(clamp(my, y, y + h)), got = sc.read(s, v), cx = X(s), cy = Y(v), hit = got.p !== null, z = slotAt(s);
      cell.s = s; cell.v = v;
      for (let i = 0; i < N; i++) { const q = sc.threads[i][z]; out[i] = hit && q !== null && (got.up ? q >= v : q <= v) ? 1 : 0; }
      for (const q of keys) {
        const lit = out[q.i], near = q.at[2] <= cx + 0.5;
        paint(q.key, q.at, lit ? thin * 1.4 : thin, (lit ? (near ? 1.5 : 0.7) : 0.2) * q.dim, (lit ? (near ? 0.5 : 0.16) : 0.03) * q.dim, "ice", lit ? 0.9 : 0.1);
      }
      for (const q of tails) paint(q.key, q.p, q.hw, 0, 0, q.tone, 0);
      paint("fx", [cx, y, cx, y + h], 0.5, 0.34, 0, "white", 0);
      paint("fy", [xn, cy, x1, cy], 0.5, 0.5, 0, "white", 0);
      paint("fp", [cx, cy, cx, cy], c.phone ? 3 : 4, 3, 3, hit ? "ice" : "white", 1);
      return { ...PLAY.laid(got), x: cx, y: cy };
    };
    const step = (dir, far, fresh) => {
      const unit = (a.hi - a.lo) / (far ? 20 : 100);
      if (fresh) { cell.s = sc.s; cell.v = a.px; }
      cell.v = clamp(cell.v + dir * unit, a.lo, a.hi);
      return [X(cell.s), Y(cell.v)];
    };
    const over = (mx, my) => mx >= xn - 6 && mx <= x1 + 14 && my >= y - 10 && my <= y + h + 10;
    return { T: 12500, say: 3000, read, step, over, beats: [
      { at: 0, marks: [...fr.marks, ...flat], tags: [...fr.tags, ...days], leave: gone(fr), out: away(sc, c, fr), order: "x", dur: 0.9 },
      { at: 1000, marks: [...still, end, ...event, ...open], tags: [...fr.tags, ...days], dur: 1.4 },
      { at: 2900, marks: [...still, { ...end, from: null, d: 0 }, ...event.map((q) => ({ ...q, from: null, d: 0 })), ...burnt, ...tails, ...cross], tags: [...fr.tags, ...days, ...ends], dur: 0.8 }] };
  }

  function fear(sc, c) {
    const { x, y, w, h } = c.pic, dates = [...new Set(sc.iv.map((r) => r.d).concat(sc.rv.map((r) => r.d)))].sort(), at = new Map(dates.map((d, i) => [d, i])), cw = w * (c.phone ? 0.86 : 0.9), all = sc.iv.map((r) => r.v).concat(sc.rv.map((r) => r.v)), hi = Math.max(...all) * 1.05, base = y + h, X = (d) => x + at.get(d) / ((dates.length - 1) || 1) * cw, Y = (v) => y + (1 - v / hi) * h;
    const iv = sc.iv.map((r) => [X(r.d), Y(r.v)]), rv = sc.rv.map((r) => [X(r.d), Y(r.v)]), end = iv[iv.length - 1], n = iv.length, marks = [line("axis", x, base, x + w, base, 0.5, 0.16, 0, "white", { d: 0, dur: 0.9 })];
    iv.forEach(([px, py], i) => marks.push(line("f" + i, px, base, px, py, c.phone ? 0.45 : big(c) ? 1.2 : 0.7, 0.085, 0.03, "ice", { d: 0.5 * (n - i) / n, dur: 1.1, info: () => F.day(sc.iv[i].d) + " " + F.pct(sc.iv[i].v, 1) })));
    if (rv.length > 1) marks.push(...strip("z", rv, c.phone ? 0.6 : 0.8, 0.6, 0.06, "white", (i) => ({ d: 0.25 + 0.5 * (n - i) / n, dur: 1.1, heat: 0.2 })));
    marks.push(...strip("k", iv, c.phone ? 0.95 : 1.25, 2, 0.9, "ice", (i) => ({ d: 0.5 * (n - i) / n, dur: 1.1, heat: 0.7 })));
    marks.push(dot("now", end[0], end[1], c.phone ? 3 : big(c) ? 5.4 : 4.2, 3, 4, "white", { d: 0, dur: 1, heat: 1 }));
    const tags = [{ x, y: c.pic.foot, text: F.day(sc.iv[0].d) + ", " + sc.iv[0].d.slice(0, 4), align: "l" }, { x: x + cw, y: c.pic.foot, text: F.day(sc.day), align: "r", hot: true }];
    const reach = w - cw - 6, x0 = x + cw + 6, rug = sc.iv.map((r, i) => line("u" + i, x0, Y(r.v), x0 + reach, Y(r.v), 0.5, 0.16, 0.02, "ice", { from: [iv[i][0], iv[i][1], iv[i][0], iv[i][1]], d: 0.6 * i / n, dur: 0.8 })), here = line("here", x0 - 3, end[1], x0 + reach + 3, end[1], c.phone ? 1.1 : 1.5, 2.4, 1.2, "white", { from: [end[0], end[1], end[0], end[1]], d: 0.75, dur: 0.6, heat: 1 });
    if (sc.own !== null && rv.length) {
      const q = rv[rv.length - 1], text = "realised " + F.pct(sc.own, 1), wide = text.length * letter(c) * 1.05 + 6, tall = big(c) ? 23 : 17, far = c.phone ? 60 : big(c) ? 110 : 80, clear = [], tails = [rv, iv].map((l) => l.slice(Math.max(0, l.findIndex((r) => r[0] >= q[0] - wide - 46) - 1)));
      for (let off = 8; off <= far && !clear.length; off += 4) for (const y0 of [q[1] + off, q[1] - off - tall]) for (const x1 of [q[0], q[0] - 20, q[0] - 44]) {
        if (!clear.length && y0 >= y - 4 && y0 + tall <= base - 4 && tails.every((l) => !meets(l, x1 - wide, y0 - 3, x1 + 2, y0 + tall + 3))) clear.push(x1, y0);
      }
      if (clear.length) tags.push({ x: clear[0], y: clear[1], text, align: "r", hot: true, wait: 900 });
    }
    tags.push({ x: x + w + 8, y: c.H - (c.phone ? 47 : 48), legend: [["ice", "implied"], ["white", "realised"]], align: "r", wait: 900 });
    const ys = rug.map((q) => q.p[1]), over = Math.min(...ys), under = Math.max(...ys), high = over - (end[1] - over < 4 ? 10 : 6), low = under + (under - end[1] < 4 ? 10 : 6), row = big(c) ? 23 : 17, said = 8 * letter(c), open = (y0) => !meets(rv, x0 + reach - said, y0 - 1, x0 + reach, y0 + row + 1) && !meets(iv, x0 + reach - said, y0 - 1, x0 + reach, y0 + row + 1);
    const spot = high - row >= y - 4 && open(high - row) ? { y: high, up: true } : low + row < base - 4 && open(low) ? { y: low } : null, year = spot ? { x: x0 + reach, text: "each day", align: "r", hot: true, wait: 700, ...spot } : [];
    return { T: 8400, say: 1300, beats: [{ at: 0, marks, tags, order: "x", dur: 1.3 }, { at: 2300, marks: [...marks.map((q) => ({ ...q, d: 0 })), ...rug, here], tags: apart(tags.filter((t) => t.text).concat(year), c).concat(tags.filter((t) => t.legend)), dur: 0.8 }] };
  }

  function report(sc, c) {
    const { x, y, w, h } = c.pic, list = sc.past, top = Math.max(...list.map((r) => Math.max(Math.abs(r.mv), r.em || 0)), sc.em || 0) * 1.12, mid = y + h * 0.5, half = h * 0.46, Y = (v) => mid - v / top * half, A = w * (c.phone ? 0.6 : 0.56), slot = A / list.length, bx = x + A + slot * 0.4, tail = w * (c.phone ? 0.13 : 0.1), days = x + w - tail - bx, marks = [line("axis", x, mid, x + w, mid, 0.5, 0.2, 0, "white", { d: 0, dur: 0.9 })], tags = [];
    const most = list.reduce((a, b) => (Math.abs(b.mv) > Math.abs(a.mv) ? b : a)), every = Math.ceil((big(c) ? 64 : 48) / slot);
    list.forEach((r, i) => {
      const cx = x + (i + 0.5) * slot, wide = slot * 0.3, tone = toneOf(r.mv), m = 9;
      if (r.em !== null) for (const q of [-1, 1]) marks.push(line("q" + i + q, cx - wide, Y(q * r.em), cx + wide, Y(q * r.em), 0.7, 0.75, 0.14, "ice", { d: 0.05 * i, dur: 1 }));
      for (let j = 0; j < m; j++) marks.push(line("b" + i + "." + j, cx, Y(r.mv * j / m), cx, Y(r.mv * (j + 1) / m), clamp(slot * 0.08, 1.8, big(c) ? 9 : 6), 0.7 + 0.5 * j / m, 0.12 + 0.2 * j / m, tone, { d: 0.05 * i + 0.03 * j, dur: 1, heat: 0.1 + 0.5 * j / m, info: () => F.day(r.d) + ", " + F.pct(r.mv, 1, true) + (r.em === null ? "" : " against \u00b1" + F.pct(r.em, 1)) }));
      if ((list.length - 1 - i) % every === 0) tags.push({ x: cx, y: c.pic.foot, text: F.day(r.d).slice(0, 3) + " \u2019" + r.d.slice(2, 4), align: "c", wait: 250 + 50 * i });
      if (r === most) tags.push({ x: cx, y: Y(r.mv) + (r.mv < 0 ? 8 : -8), text: F.pct(r.mv, 1, true), align: "c", up: r.mv >= 0, tone, fig: true, wait: 900 });
    });
    if (list.some((r) => r.em !== null)) tags.push({ x: x + w + 8, y: c.H - (c.phone ? 47 : 48), legend: [["ice", c.phone ? "priced before" : "priced before each"]], align: "r", wait: 900 });
    const n = sc.n, step = n ? days / n : 0;
    for (let i = 1; i < n; i++) marks.push(line("d" + i, bx + i * step, mid - 5, bx + i * step, mid + 5, 0.5, 0.5, 0.06, "white", { from: [bx, mid, bx, mid], d: 0.5 + 0.8 * i / n, dur: 0.4 }));
    marks.push(dot("now", bx, mid, c.phone ? 2.6 : big(c) ? 5 : 3.6, 2.8, 3, "white", { d: 0, dur: 1, heat: 1 }));
    const cx = x + w - tail / 2, wide = tail * 0.42, next = [], from = { from: [bx, mid, bx, mid] };
    tags.push({ x: c.phone ? bx - 3 : bx, y: mid + 14, text: "today", align: c.phone ? "l" : "c", hot: true, wait: 400 }, { x: cx, y: c.pic.foot, text: F.day(sc.date) + (sc.sure ? "" : " est."), align: "c", hot: true, wait: 700 });
    if (sc.em === null) next.push(dot("nx", cx, mid, c.phone ? 4 : big(c) ? 9 : 6, 2.4, 3.2, "amber", { ...from, d: 0.2, dur: 0.9, heat: 0.7 }), line("ny", cx - wide, mid, cx + wide, mid, 0.7, 0.9, 0.2, "amber", { ...from, d: 0.2, dur: 0.9, heat: 0.4 }));
    else {
      const m = Math.max(5, Math.round(2 * wide / (c.phone ? 3 : 4)));
      for (let j = 0; j < m; j++) { const qx = cx - wide + 2 * wide * (j + 0.5) / m; next.push(line("n" + j, qx, Y(sc.em), qx, Y(-sc.em), 0.6, 0.3, 0.14, "amber", { ...from, d: 0.1 + 0.02 * j, dur: 0.9 })); }
      for (const q of [-1, 1]) next.push(line("nx" + q, cx - wide, Y(q * sc.em), cx + wide, Y(q * sc.em), c.phone ? 1 : 1.4, 2.4, 1.25, "amber", { ...from, d: 0.25, dur: 0.9, heat: 0.8 }));
    }
    const fin = tags.concat(sc.em === null ? [] : [{ x: cx, y: Y(sc.em) - 15, text: "\u00b1" + F.pct(sc.em, 1), align: "c", up: true, tone: "amber", fig: true, wait: 700 }]);
    return { T: 8400, say: 1500, beats: [{ at: 0, marks, tags, order: "x", dur: 1.2 }, { at: 1700, marks: [...marks.map((q) => ({ ...q, from: null, d: 0, dur: 0.5 })), ...next], tags: fin, dur: 0.9 }] };
  }

  function ahead(sc, c) {
    const plate = ART.PLATES.next(sc, c), told = sc.steps.filter((q, i) => !c.phone || i % 2 === 0 || q === sc.top), foot = plate.beats[0].tags.filter((t) => t.y === c.pic.foot);
    let month = null;
    foot.forEach((t, i) => { const d = told[i].to; if (d.slice(0, 7) !== month) t.text = F.day(d); month = d.slice(0, 7); });
    return plate;
  }

  const AHEAD = 63, SESSION = 390;
  function one(sc, c) {
    const { x, y, w, h } = c.pic, label = c.phone ? 24 : big(c) ? 44 : 32, cw = w * (c.phone ? 0.68 : 0.7), lane = y + h - (c.phone ? 4 : 6), ph = h - (c.phone ? 46 : 62), mid = y + ph / 2, half = ph / 2, Y = (z) => mid - z / sc.top * half, X = (m) => x + label + clamp((m - sc.open) / SESSION, 0, 1) * (cw - label), tone = toneOf(sc.chg), marks = [], tags = [];
    marks.push(line("axis", x + label, mid, x + w, mid, 0.5, 0.18, 0, "white", { d: 0, dur: 0.9 }));
    for (let k = 1; k <= Math.floor(sc.top); k++) for (const q of [k, -k]) {
      marks.push(line("g" + q, x + label, Y(q), x + cw, Y(q), 0.5, k === 1 ? 0.5 : HAIR * 1.6, k === 1 ? 0.12 : 0, k === 1 ? "ice" : "white", { d: 0, dur: 0.9 }));
      if (k === 1 || half / sc.top > 30 || k === Math.floor(sc.top)) tags.push({ x, y: Y(q), text: F.signed(q), align: "l", mid: true, tone: k === 1 ? "ice" : null });
    }
    const pts = sc.path.map((q) => [X(q.m), Y(q.z)]), drawn = pts.length > 1, n = pts.length, gx = X(sc.at === null ? sc.open + SESSION : sc.at), end = drawn ? pts[n - 1] : [gx, sc.z === null ? mid : Y(sc.z)], side = (v) => (v < mid ? "up" : "down");
    if (drawn) {
      pts.forEach(([px, py], i) => marks.push(line("v" + i, px, mid, px, py, c.phone ? 0.5 : big(c) ? 1.1 : 0.7, 0.13, 0.03, side(py), { d: 0.3 * i / n, dur: 0.8 })));
      marks.push(...strip("c", pts, c.phone ? 1 : big(c) ? 1.9 : 1.3, 2, 0.6, (i) => side((pts[i][1] + pts[i + 1][1]) / 2), (i) => ({ d: 0.3 * i / n, dur: 0.8, heat: 0.65 })));
    } else if (sc.z) for (let i = 0; i < 24; i++) marks.push(line("c" + i, gx, Y(sc.z * i / 24), gx, Y(sc.z * (i + 1) / 24), c.phone ? 2 : 3, 1.5, 0.3, tone, { d: 0.3 * i / 24, dur: 0.8, heat: 0.3 + 0.6 * i / 24 }));
    marks.push(dot("now", end[0], end[1], c.phone ? 2.8 : big(c) ? 5 : 3.8, 3, 3.4, "white", { d: 0.2, dur: 0.8, heat: 1 }));
    const x0 = x + cw + (c.phone ? 6 : 14), x1 = x + w - (c.phone ? 8 : 18), step = (x1 - x0) / AHEAD, next = sc.next;
    tags.push({ x: X(sc.open), y: c.pic.foot, text: F.tick(sc.open), align: "l" }, { x: x + cw, y: c.pic.foot, text: F.tick(sc.open + SESSION), align: "r" });
    if (next && next.ahead !== null) {
      const s = Math.min(AHEAD, next.ahead), nx = x0 + s * step;
      for (let i = 1; i < s; i++) marks.push(line("d" + i, x0 + i * step, mid - 4, x0 + i * step, mid + 4, 0.5, 0.4, 0.04, "white", { d: 0.2 + 0.4 * i / AHEAD, dur: 0.6 }));
      marks.push(dot("nx", nx, mid, c.phone ? 3.2 : big(c) ? 7 : 4.6, 2.4, 2.6, "amber", { d: 0.35, dur: 0.8, heat: 0.7 }));
      tags.push({ x: nx, y: mid + (c.phone ? 12 : 16), text: next.date ? F.day(next.date) : next.ahead === 0 ? "today" : F.int(next.ahead) + (next.ahead === 1 ? " session" : " sessions"), align: nx > x + w - 40 ? "r" : "c", hot: true, wait: 700 });
    }
    let rest = x;
    if (sc.flag && sc.flag.n && sc.most > 0) {
      const K = (w * (c.phone ? 0.78 : 0.86)) / sc.most;
      let at = x;
      for (const [key, q] of [["mu", "up"], ["mf", "flat"], ["md", "down"]]) { const v = sc.flag[q] * K; if (v < 0.4) continue; marks.push(line(key, at, lane, at + v - (v > 5 ? 1.2 : 0), lane, c.phone ? 2.8 : big(c) ? 6 : 4, q === "flat" ? 0.42 : 1.1, q === "flat" ? 0.03 : 0.4, q, { d: 0.15, dur: 0.9, heat: 0.35 })); at += v; }
      const text = F.money(sc.flag.total);
      rest = at + 18 + text.length * letter(c) * 1.25;
      tags.push({ x: at + 8, y: lane, text, align: "l", mid: true, fig: true, wait: 700 }, { x: x + w + 8, y: c.H - (c.phone ? 47 : 48), legend: [["up", "bullish"], ["down", "bearish"], ["flat", c.phone ? "no side" : "no side stated"]], align: "r", stay: "legend" });
    }
    if (rest < x + w - 8) marks.push(line("lane", rest, lane, x + w, lane, 0.5, 0.06, 0, "white", { d: 0, dur: 0.9 }));
    const count = drawn ? { ms: 1000, at: (u) => sc.path[Math.round(clamp(u, 0, 1) * (n - 1))].v || 0 } : null;
    return { T: 5600, say: 450, beats: [{ at: 0, marks, tags, order: "x", dur: 0.9, count }] };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { playArt: Object.freeze({ PLATES: Object.freeze({ price, money, dealers, odds, fear, report, one, ahead, end: ART.PLATES.end }), frame }) }));
})();
