(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, math, fixed, pct, TONE } = L;
  const MEAN = 5, EACH = 30, LOTS = 300, N = EACH * LOTS, LONG = 28, GHOSTS = 100, REACH = 2000, FIRST = 5, STOPS = 44, BOOT = 1000, AIR = 260;
  const min = (v, d = 1) => fixed(v, d) + " min";

  const lawOf = (n) => {
    let f = 0;
    for (let k = 2; k < n; k++) f += Math.log(k);
    return (m) => (m <= 0 ? (n === 1 ? 1 / MEAN : 0) : Math.exp(Math.log(n / MEAN) + (n - 1) * Math.log(n * m / MEAN) - n * m / MEAN - f));
  };

  function make() {
    const r = rng("foundations-337"), wait = r.fill(N, () => MEAN * r.expo()), order = math.sorted(wait);
    const sum = new Float64Array(LOTS), means = [];
    for (let k = 0; k < EACH; k++) { for (let g = 0; g < LOTS; g++) sum[g] += wait[g * EACH + k]; means.push(sum.map((v) => v / (k + 1))); }
    const last = means[EACH - 1], by = Array.from({ length: LOTS }, (_, i) => i).sort((a, b) => last[a] - last[b]), rank = new Uint16Array(LOTS);
    by.forEach((i, k) => { rank[i] = k; });
    const at = Array.from({ length: STOPS + 1 }, (_, i) => Math.round(FIRST * (REACH / FIRST) ** (i / STOPS))), paths = [];
    for (let g = 0; g <= GHOSTS; g++) {
      const p = new Float64Array(STOPS + 1);
      let s = 0, i = 0;
      for (let n = 1; n <= REACH; n++) { s += g ? MEAN * r.expo() : wait[n - 1]; while (i <= STOPS && at[i] === n) p[i++] = s / n; }
      paths.push(p);
    }
    const own = wait.slice(0, EACH), picks = new Uint8Array(BOOT * EACH), boot = new Float64Array(BOOT), mine = new Uint8Array(BOOT);
    for (let b = 0; b < BOOT; b++) {
      let s = 0;
      for (let k = 0; k < EACH; k++) { const i = r.int(EACH); picks[b * EACH + i]++; s += own[i]; }
      boot[b] = s / EACH;
      mine[b] = picks[b * EACH];
    }
    const ordered = Array.from({ length: BOOT }, (_, i) => i).sort((a, b) => boot[a] - boot[b]), place = new Uint16Array(BOOT);
    ordered.forEach((i, k) => { place[i] = k; });
    const long = wait.reduce((q, v) => q + (v >= LONG ? 1 : 0), 0);
    return { wait, mark: wait[0], long, average: math.mean(wait), median: math.quantile(order, 0.5, true), means, ranked: means.map((v) => math.sorted(v)), rank, sds: means.map((v) => math.sd(v)), mids: means.map((v) => math.mean(v)), at, paths, own, picks, boot, mine, place };
  }

  const LAW = lawOf(EACH);
  const line = (box, lo, hi) => ({ X: (v) => box.x + (v - lo) / (hi - lo) * box.w, ppu: box.w / (hi - lo), back: (x) => lo + (x - box.x) / box.w * (hi - lo), base: box.y + box.h, lo, hi });
  function ticks(p, box, c, all, unit, stop = 1e9) {
    const list = all.filter((v) => v >= c.lo && v <= c.hi * 0.985 && c.X(v) < stop);
    list.forEach((v) => {
      p.label("t" + v, c.X(v), box.foot, v === list[list.length - 1] || !box.small ? fixed(v) + (unit ? " " + unit : "") : fixed(v), { align: v === c.lo ? "l" : "c" });
    });
  }

  const law1 = lawOf(1);
  function shape(box, c, top, law = law1) {
    const n = 150, pts = [];
    for (let i = 0; i <= n; i++) { const v = c.lo + (c.hi - c.lo) * i / n; pts.push([c.X(v), c.base - Math.min(box.h * 1.04, law(v) * top)]); }
    return pts;
  }

  const one = {
    id: "one", kind: (s) => (s.held ? "A wait of" : "One wait for a bus"), enter: 900, hold: 7600, after: 2300,
    drive: { show: [[200, 0], [1500, 1]], fall: [[1700, 0], [2700, 1, "out"]] },
    figure: (s) => min(s.mark),
    say: (s) => (s.held ? `${pct(Math.exp(-s.mark / MEAN))} of all waits are longer than this one.` : "One draw from chance. Nobody could have known it."),
    note: `Simulated: waits whose true average is ${fixed(MEAN)} minutes.`,
    draw(p, s, box) {
      const c = line(box, 0, LONG), top = box.h * 0.94 / law1(0), pts = shape(box, c, top), x = c.X(s.mark), h = law1(s.mark) * top,
        gap = box.small ? 2.6 : 4;
      p.as("axis").hairline(box.x, c.base + 1, box.x + box.w, c.base + 1, { k: 0.2 });
      p.as("law", { from: null }).path(pts, { tone: "ice", w: box.small ? 1 : 1.4, k: (i) => 0.3 + 0.6 * Math.sqrt(1 - i / 150), upto: s.show });
      p.as("veil", { from: null });
      for (let q = box.x; q <= box.x + box.w; q += gap) p.mark(q, c.base, q, c.base - law1(c.back(q)) * top, 0.6, (s.held && q >= x ? 0.34 : 0.075) * s.show, 0.02 * s.show, 0, TONE.ice, 0);
      p.as("drop", { from: null }).beam(x, c.base - h * 0.62, x, c.base, { w: 0.7, k: 0.5 * s.fall });
      p.me(x, mix(c.base - h * 0.62, c.base - 4, s.fall));
      ticks(p, box, c, [0, 5, 10, 15, 20, 25], "min");
    },
    touch: {
      key: "mark", min: 0, max: 25, step: 0.5, back: true, after: 2800, label: "Length of the wait", hint: "Take the light and move it",
      at(s, box) { const c = line(box, 0, LONG); return [c.X(s.mark), c.base - 4]; },
      of: (x, y, s, box) => line(box, 0, LONG).back(x),
      text: (s) => `a wait of ${min(s.mark)}, ${pct(Math.exp(-s.mark / MEAN))} are longer`,
    },
  };

  let laid = null;
  function dust(s, box) {
    if (laid && laid.box === box && laid.wait === s.wait) return laid;
    const c = line(box, 0, LONG), p = Math.sqrt(box.h * 0.92 * MEAN * c.ppu / N), cols = Math.round(box.w / p),
      pile = math.pile(s.wait, 0, LONG, cols), pw = box.w / cols, dy = Math.min(box.h * 0.985 / pile.most, p);
    laid = { box, wait: s.wait, c, pw, dy, pile, x: Float64Array.from(pile.col, (q) => box.x + (q + 0.5) * pw), y: Float64Array.from(pile.row, (q) => c.base - (q + 0.5) * dy) };
    return laid;
  }
  const many = {
    id: "many", kind: "Waits so far", enter: 800, hold: 9000, after: 1500,
    drive: { land: [[300, AIR], [5000, N + AIR, "line"]], mark: [[5300, 0], [6000, 1]] },
    at(s) { s.count = clamp(Math.round(s.land - AIR), 1, N); },
    figure: (s) => fixed(s.count),
    say: "The shape appears: most waits are short, and a few are very long.",
    note: (s) => `Of all ${fixed(N)}: average ${fixed(s.average, 2)} minutes, median ${fixed(s.median, 2)}.`,
    draw(p, s, box) {
      const g = dust(s, box), { c } = g, o = { r: Math.min(g.pw, g.dy) * 0.37 / p.z, k: 0, glow: 0, heat: 0 }, { col, row } = g.pile,
        full = new Uint16Array(g.pile.full.length);
      for (let i = 0; i < N && i < s.land; i++) if (row[i] >= full[col[i]]) full[col[i]] = row[i] + 1;
      p.as("axis").hairline(box.x, c.base + 1, box.x + box.w, c.base + 1, { k: 0.2 });
      p.as("draw", { from: null });
      for (let i = 0; i < N; i++) {
        const q = clamp((s.land - i) / AIR, 0, 1), up = (row[i] + 1) / full[col[i]], u2 = up * up;
        o.core = i && q > 0 && s.wait[i] < LONG ? (q < 1 ? 1.4 : 0.3 + 1.5 * u2 * u2 * u2) : 0;
        o.heat = up > 0.97 ? 0.6 : 0;
        p.point(g.x[i], q < 1 ? mix(box.y, g.y[i], q * q) : g.y[i], o);
      }
      const pts = shape(box, c, N * g.pw / c.ppu * g.dy);
      p.as("law").path(pts, { tone: "ice", w: box.small ? 1 : 1.4, k: (i) => (0.3 + 0.6 * Math.sqrt(1 - i / 150)) * s.mark });
      p.as("marks", { from: null });
      for (const [name, v, up] of [["median", s.median, 0.86], ["average", s.average, 0.7]]) {
        const x = c.X(v), y = c.base - box.h * up * s.mark;
        p.beam(x, c.base, x, y, { w: 1, k: 0.9 * s.mark, glow: 0.3 * s.mark });
        if (s.mark > 0.9) p.label(name, x + 8, y, name + " " + fixed(v, 1), { hot: true });
      }
      p.me(g.x[0], g.y[0], { r: box.small ? 2.6 : 3.4 });
      ticks(p, box, c, box.small ? [0, 5, 10, 15, 20] : [0, 5, 10, 15, 20, 25], "min");
      if (s.mark > 0.9) p.label("long", box.x + box.w, c.base - 16, `${s.long} waited over ${LONG}`, { align: "r", up: true });
    },
  };

  const SPAN = 12;
  function bell(s, box) {
    const c = line(box, 0, SPAN), g = s.size - 1, v = s.ranked[g], sd = MEAN / Math.sqrt(s.size),
      pitch = clamp(Math.sqrt(box.h * 0.86 * MEAN / Math.sqrt(EACH) * box.w / SPAN * 2.5066 / LOTS), 6, box.W < 2000 ? 22 : 29),
      cols = Math.max(12, Math.round(box.w / pitch)), pile = math.pile(v, 0, c.hi, cols), pw = box.w / cols,
      dy = Math.min(pitch, box.h * 0.97 / pile.most), top = LOTS * pw / c.ppu * dy;
    let own = 0;
    while (own < LOTS - 1 && v[own] < s.means[g][0]) own++;
    return { c, g, v, sd, pw, dy, pile, top, own, x: (k) => box.x + (pile.col[k] + 0.5) * pw, y: (k) => c.base - (pile.row[k] + 0.5) * dy };
  }
  const averages = {
    id: "averages", kind: (s) => (s.size === 1 ? "Single waits" : `Averages of ${s.size} waits`), enter: 2000, hold: 10400, after: 900,
    drive: { n: [[0, EACH]], grow: [[3200, 0], [4900, 1]] },
    at(s) { s.size = clamp(Math.round(s.n), 1, EACH); s.sd = s.sds[s.size - 1]; s.mid = s.mids[s.size - 1]; },
    figure: (s) => `${fixed(s.mid, 1)} \u00b1 ${fixed(s.sd, 1)}`,
    say: (s) => (s.size === EACH ? "Average thirty waits at a time: the lopsided shape stands up as a bell." : s.size === 1 ? "One at a time, the waits are as lopsided as ever." : `With ${s.size} in each average, some of the tilt is left.`),
    note: (s) => `Theory: a spread of ${fixed(MEAN / Math.sqrt(s.size), 2)} minutes. Dashed is the normal curve, solid the exact law.`,
    draw(p, s, box) {
      const g = bell(s, box), { c } = g, o = { r: Math.min(g.pw, Math.max(4, g.dy)) * 0.34 / p.z, k: 0.5, glow: 0.015 }, phone = box.small,
        cap = (q) => Math.min(box.h * 1.03, q);
      p.as("axis").hairline(box.x, c.base + 1, box.x + box.w, c.base + 1, { k: 0.2 });
      p.as("mean", { from: "draw", lag: 1, curl: 0.12 });
      let beyond = 0;
      for (let i = 0; i < LOTS; i++) {
        const k = s.rank[i], out = g.v[k] >= SPAN;
        if (out) beyond++;
        o.k = out || k === g.own ? 0 : 0.5;
        o.glow = o.k ? 0.015 : 0;
        p.point(g.x(k), g.y(k), o);
      }
      const law = lawOf(s.size), exact = shape(box, c, g.top, law), peak = Math.max(...exact.map((q) => c.base - q[1])), normal = [];
      for (let i = 0; i < 90; i++) {
        const v = c.hi * i / 90, on = i % 2 === 0 && i / 90 <= s.grow;
        normal.push(on ? [c.X(v), c.base - cap(math.pdf((v - MEAN) / g.sd) / g.sd * g.top), c.X(v + c.hi / 90 * 0.9), c.base - cap(math.pdf((v + c.hi / 90 * 0.9 - MEAN) / g.sd) / g.sd * g.top)] : null);
      }
      p.as("normal", { from: null });
      normal.forEach((q) => {
        if (q) p.beam(q[0], q[1], q[2], q[3], { w: 0.8, k: 0.55 }); else p.beam(box.x, c.base, box.x, c.base, { k: 0, core: 0, glow: 0 });
      });
      p.as("law", { from: null })
        .path(exact, { tone: "ice", w: phone ? 1 : 1.4, k: (i) => 0.24 + 0.66 * Math.sqrt(Math.max(0, c.base - exact[i][1]) / peak), upto: s.grow });
      const e = c.X(MEAN + g.sd), h = c.base - cap(law(MEAN + g.sd) * g.top);
      p.as("edge", { from: null }).beam(c.X(MEAN), h, mix(c.X(MEAN), e, s.grow), h, { w: 0.8, k: 0.75 * s.grow });
      p.me(g.x(g.own), g.y(g.own), { r: Math.max(o.r * 1.2, 3) });
      ticks(p, box, c, box.small ? [0, 3, 6, 9] : [0, 2, 4, 6, 8, 10], "min", beyond ? box.x + box.w - 104 : 1e9);
      if (beyond) p.label("beyond", box.x + box.w, box.foot, `${beyond} over ${SPAN}`, { align: "r" });
    },
    touch: {
      key: "n", min: 1, max: EACH, step: 1, back: true, after: 5000, label: "Waits in each average", hint: "Pull the edge of the bell out",
      at(s, box) { const g = bell(s, box); return [g.c.X(MEAN + g.sd), g.c.base - Math.min(box.h * 1.03, lawOf(s.size)(MEAN + g.sd) * g.top)]; },
      of: (x, y, s, box) => (MEAN / Math.max(0.2, line(box, 0, SPAN).back(x) - MEAN)) ** 2,
      text: (s) => `averages of ${s.size}, spread ${fixed(s.sd, 2)} minutes`,
    },
  };

  const WALL = 10.6;
  function road(box) {
    const span = Math.log(REACH / FIRST), base = box.y + box.h;
    return { base, X: (n) => box.x + Math.log(n / FIRST) / span * box.w, back: (x) => FIRST * Math.exp(clamp((x - box.x) / box.w, 0, 1) * span), Y: (v) => base - clamp(v, 0, WALL) / WALL * box.h };
  }
  const between = (path, u) => {
    const at = clamp(u, 0, 1) * STOPS, i = Math.min(STOPS - 1, Math.floor(at)); return mix(path[i], path[i + 1], at - i);
  };
  const funnel = {
    id: "funnel", kind: "Our average so far", enter: 1300, hold: 10200, after: 1100,
    drive: { u: [[1200, 0], [6400, 1]] },
    at(s) {
      s.stop = Math.round(s.u * STOPS); s.count = s.at_(s.stop); s.now = s.paths[0][s.stop]; s.half = 1.96 * MEAN / Math.sqrt(s.count); s.inside = 0;
      for (let g = 1; g <= GHOSTS; g++) if (Math.abs(s.paths[g][s.stop] - MEAN) <= s.half) s.inside++;
    },
    figure: (s) => min(s.now, 2),
    say: (s) => `After ${fixed(s.count)} waits the average is ${Math.abs(s.now - MEAN) < 0.005 ? "at" : fixed(Math.abs(s.now - MEAN), 2) + " from"} the truth.`,
    note: (s) => `The funnel holds about 95% of averages at each point. Here: ${s.inside} of ${GHOSTS}.`,
    draw(p, s, box) {
      const c = road(box), n = STOPS, phone = box.small, X = Array.from(s.at, c.X), up = s.u * n;
      p.as("axis").hairline(box.x, c.base + 1, box.x + box.w, c.base + 1, { k: 0.2 });
      p.as("truth", { from: null }).dash(box.x, c.Y(MEAN), box.x + box.w, c.Y(MEAN), { k: 0.45 });
      p.as("ghost", { from: "mean", lag: 0.5 });
      for (let g = 1; g <= GHOSTS; g++) {
        const path = s.paths[g];
        for (let i = 0; i < n; i++) {
          const q = clamp(up - i, 0, 1);
          p.mark(X[i], c.Y(path[i]), mix(X[i], X[i + 1], q), c.Y(mix(path[i], path[i + 1], q)), 0.5, q && path[i] < WALL && path[i + 1] < WALL ? 0.115 : 0, 0, 0, 0, 0);
        }
      }
      p.as("wall", { from: "law" });
      for (const d of [-1, 1]) for (let i = 0; i < n; i++) {
        const a = MEAN + d * 1.96 * MEAN / Math.sqrt(s.at[i]), b = MEAN + d * 1.96 * MEAN / Math.sqrt(s.at[i + 1]),
          out = Math.max(Math.abs(a - WALL / 2), Math.abs(b - WALL / 2)) > WALL / 2;
        p.beam(X[i], c.Y(a), X[i + 1], c.Y(b), { tone: "ice", w: phone ? 1 : 1.4, k: out ? 0 : 0.8, core: out ? 0 : undefined, glow: out ? 0 : undefined });
      }
      const x = c.X(s.count), y0 = c.Y(Math.min(WALL, MEAN + s.half)), y1 = c.Y(Math.max(0, MEAN - s.half));
      p.as("now", { from: null }).beam(x, y0, x, y1, { w: 0.7, k: 0.45, tone: "ice" });
      p.as("stand", { from: null });
      for (let g = 1; g <= GHOSTS; g++) {
        const v = s.paths[g][s.stop], out = Math.abs(v - MEAN) > s.half && v <= WALL;
        p.mark(x, c.Y(v), x, c.Y(v), (phone ? 1.6 : 2.2) * p.z, out ? 1.6 : 0, out ? 0.5 : 0, out ? 0.5 : 0, TONE.amber, 0);
      }
      p.as("ours", { from: null });
      for (let i = 0; i < n; i++) {
        const q = clamp(up - i, 0, 1), a = s.paths[0][i], b = mix(a, s.paths[0][i + 1], q);
        p.beam(X[i], c.Y(a), mix(X[i], X[i + 1], q), c.Y(b), { w: phone ? 1 : 1.4, k: q ? 0.92 : 0, core: q ? undefined : 0, glow: q ? 0.55 : 0 });
      }
      p.me(mix(X[Math.min(n - 1, Math.floor(up))], X[Math.min(n, Math.floor(up) + 1)], up - Math.floor(up)), c.Y(between(s.paths[0], s.u)));
      for (const t of phone ? [5, 50, 500, 2000] : [5, 20, 50, 200, 500, 2000]) p.label("t" + t, c.X(t), box.foot, fixed(t) + (t === FIRST ? " waits" : ""), { align: t === FIRST ? "l" : t === REACH ? "r" : "c" });
      p.label("truth", box.x + box.w, c.Y(MEAN - 1.96 * MEAN / Math.sqrt(500)) + 8, `true average ${fixed(MEAN)}`, { align: "r" });
    },
    touch: {
      key: "u", min: 0, max: 1, step: 1 / STOPS, back: false, after: 6500, label: "Number of waits", hint: "Take our light back to fewer waits",
      at(s, box) { const c = road(box); return [c.X(s.count), c.Y(s.now)]; },
      of: (x, y, s, box) => clamp((x - box.x) / box.w, 0, 1),
      text: (s) => `${fixed(s.count)} waits, average ${min(s.now, 2)}, ${s.inside} of ${GHOSTS} inside the funnel`,
    },
  };

  const FAR = 20.6;
  function theatre(s, box) {
    const c = line(box, 0, FAR), floor = c.base, stage = box.y + box.h * 0.5, high = box.h * 0.49,
      p = clamp(Math.sqrt(high * 0.9 * 0.86 * c.ppu * 2.5066 / BOOT), 2.2, 13), cols = Math.max(30, Math.round(box.w / p)), pw = box.w / cols,
      pile = math.pile(s.list, 0, FAR, cols), dy = Math.min(p, high * 0.97 / pile.most), rows = box.phone ? 10 : box.small ? 7 : 13,
      lift = box.small ? 30 : 22, step = (floor - stage - lift - 26) / rows;
    return { c, floor, stage, high, pw, dy, pile, rows, step, top: BOOT * pw / c.ppu * dy, Y: (q) => floor - lift - (q + 0.5) * step };
  }
  const bootstrap = {
    id: "bootstrap", kind: (s) => (s.se === null ? "Average of our thirty waits" : "Bootstrap standard error"), enter: 1400, hold: 12400, after: 1300,
    drive: { k: [[1300, 0], [2300, 1, "line"], [3000, 2, "line"], [3600, 3, "line"], [5200, 30, "line"], [7800, BOOT, "line"]], far: [[0, null]] },
    at(s) {
      const x0 = s.own[0], x = s.held && typeof s.far === "number" ? s.far : x0;
      s.first = x; s.done = clamp(Math.round(s.k), 0, BOOT); s.list = new Float64Array(BOOT);
      for (let b = 0; b < BOOT; b++) s.list[b] = s.boot[b] + s.mine[b] * (x - x0) / EACH;
      const sample = Float64Array.from(s.own); sample[0] = x;
      s.se = s.done > 1 ? math.sd(s.list.subarray(0, s.done)) : null; s.mid = math.mean(sample); s.plain = math.sd(sample) / Math.sqrt(EACH);
      const seq = s.held ? Array.from({ length: BOOT }, (_, i) => i).sort((a, b) => s.list[a] - s.list[b]) : null;
      s.queue = seq || s.queue0;
    },
    figure: (s) => (s.se === null ? min(s.mid, 2) : min(s.se, 2)),
    say: (s) => (s.done < 30 ? "One sample of thirty waits, drawn again with replacement." : s.held ? "The bootstrap knows the sample and nothing else." : "One sample, drawn again a thousand times, shows how far its average strays."),
    note: (s) => (s.done < BOOT ? (s.done < 1 ? `The true average is ${fixed(MEAN)}. We have only these thirty.` : s.done < 2 ? "Redrawn once." : `Redrawn ${fixed(s.done)} times.`) : `Formula ${fixed(s.plain, 2)}, truth ${fixed(MEAN / Math.sqrt(EACH), 2)}. The ghosts gather around our average, not around 5.`),
    draw(p, s, box) {
      const g = theatre(s, box), { c } = g, phone = box.small, r = phone ? 2 : 3, X = (i) => c.X(i ? s.own[i] : s.first);
      p.as("axis").hairline(box.x, g.floor + 1, box.x + box.w, g.floor + 1, { k: 0.2 })
        .hairline(box.x, g.stage + 1, box.x + box.w, g.stage + 1, { k: 0.12 });
      const o = { r, k: 0.62, glow: 0.02 }, e = { r: r * 0.8, core: 0, glow: 0, heat: 0, tone: "ice" },
        w = { w: phone ? 0.8 : 1, core: 0, glow: 0, tone: "ice", heat: 0.5 };
      p.as("sample", { from: "ghost" });
      for (let i = 0; i < EACH; i++) { o.k = i ? 0.66 : 0; p.point(X(i), g.floor - r - 3, o); }
      for (let q = 0; q < g.rows; q++) {
        const b = s.done - 1 - q, live = b >= 0, y = g.Y(q), fade = live ? (1 - q / g.rows) ** 0.8 : 0;
        p.as("ghosts", { from: null });
        for (let i = 0; i < EACH; i++) {
          const n = live ? s.picks[b * EACH + i] : 0;
          e.core = n ? (0.2 + 0.26 * n) * fade : 0;
          e.glow = n > 1 ? 0.03 * n * fade : 0;
          e.r = r * (n > 1 ? 0.72 + 0.16 * n : 0.72);
          p.point(X(i), y, e);
        }
        const v = live ? c.X(s.list[b]) : c.X(s.mid);
        w.core = live ? 1.7 * fade : 0; w.glow = live ? 0.35 * fade : 0;
        p.as("strokes", { from: null }).beam(v, y - g.step * 0.34, v, y + g.step * 0.34, w);
      }
      const col = g.pile.col, full = new Map(), row = new Uint16Array(BOOT),
        dot = { r: Math.min(g.pw, Math.max(2, g.dy)) * 0.37 / p.z, core: 0.6, glow: 0.004, heat: 0, tone: "ice" };
      for (const i of s.queue) { if (i >= s.done) continue; const q = full.get(col[i]) || 0; row[i] = q; full.set(col[i], q + 1); }
      p.as("boot", { from: null });
      for (let i = 0; i < BOOT; i++) {
        dot.core = i < s.done ? 0.62 : 0; p.point(box.x + (col[i] + 0.5) * g.pw, g.stage - (row[i] + 0.5) * g.dy, dot);
      }
      const last = s.done ? c.X(s.list[s.done - 1]) : c.X(s.mid);
      p.as("drop", { from: null })
        .beam(last, g.Y(0) - g.step * 0.4, last, g.stage, { w: 0.6, k: s.done && s.done < BOOT ? 0.42 : 0.16, tone: "ice" });
      const pts = shape({ ...box, h: g.high }, { ...c, base: g.stage }, g.top, LAW), lit = clamp((s.k - 700) / 300, 0, 1);
      p.as("truth", { from: null });
      for (let i = 0; i < 150; i++) {
        const on = i % 2 === 0 && g.stage - pts[i][1] > 1;
        p.beam(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], { w: 0.9, core: on ? 1.1 * lit : 0, glow: on ? 0.1 * lit : 0 });
      }
      p.as("centre", { from: null }).beam(c.X(s.mid), g.floor, c.X(s.mid), g.floor + 7, { w: 0.9, k: 0.7 });
      p.me(X(0), g.floor - r - 3, { r: phone ? 2.8 : 4.2 });
      ticks(p, box, c, [0, 5, 10, 15, 20], "min");
      p.label("one", box.x + box.w, g.floor - (phone ? 10 : 7), "our sample", { align: "r", up: true, hot: true });
      p.label("all", box.x + box.w, g.stage + 8, phone ? `redrawn, last ${g.rows}` : `the last ${g.rows} redrawn samples`, { align: "r", tone: "ice" });
      p.label("pile", box.x + box.w, g.stage - 8, "their averages", { align: "r", up: true, tone: "ice", hot: true });
      if (lit > 0.98) p.label("dash", c.X(MEAN + 1.5), g.stage - g.top * LAW(MEAN) * 0.72, phone ? "truth" : "dashed: how averages of thirty truly spread", {});
    },
    touch: {
      key: "far", min: 0, max: FAR - 0.4, step: 0.5, back: true, after: 7700, label: "Length of our wait", hint: "Take our wait and make it longer",
      at(s, box) { const g = theatre(s, box); return [g.c.X(s.first), g.floor - (box.small ? 4 : 6)]; },
      of: (x, y, s, box) => clamp(line(box, 0, FAR).back(x), 0, FAR - 0.4),
      text: (s) => `our wait ${min(s.first)}, bootstrap standard error ${fixed(s.se === null ? 0 : s.se, 2)} minutes`,
    },
  };

  const film = { title: "Foundations", poster: "funnel", make: () => { const d = make(), queue0 = new Array(BOOT); d.place.forEach((k, i) => { queue0[k] = i; }); return { ...d, queue0, at_: (i) => d.at[i] }; }, pictures: [one, many, averages, funnel, bootstrap], pure: { MEAN, EACH, LOTS, N, GHOSTS, BOOT, lawOf } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("foundations", film);
})();
