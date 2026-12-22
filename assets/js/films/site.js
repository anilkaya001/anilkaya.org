(() => {
  "use strict";

  const node = typeof document === "undefined", L = node ? globalThis.__LightTest : window.Light;
  const { clamp, mix, rng, math, eye, fixed, signed, pct, TONE } = L;
  const N = 101, SEED = "site-1109", TRUE_A = 1, TRUE_B = 0.8, X0 = -3.05, X1 = 3.05, FIRST = 0.3;
  const VOL = 0.24, RHO = -0.55, ETA = 1.05, GAMMA = 0.45, SLICES = 34, STEPS = 56, WIDE = 0.86, SOON = 6 / 365;

  function make() {
    const r = rng(SEED), x = r.normals(N), e = r.normals(N), y = x.map((v, i) => TRUE_A + TRUE_B * v + e[i]), best = math.line(x, y);
    const miss = y.map((v, i) => v - best.a - best.b * x[i]), typical = Math.sqrt(best.ssr / N), pile = math.pile(miss, -3.1, 3.1, 31);
    const order = Array.from({ length: N }, (_, i) => i).sort((p, q) => Math.abs(miss[p]) - Math.abs(miss[q])), rank = new Uint16Array(N);
    order.forEach((i, k) => { rank[i] = k; });
    return { x, y, best, miss, typical, pile, rank, dates: Array.from({ length: SLICES }, (_, j) => slice(SOON + (1 - SOON) * j / (SLICES - 1))) };
  }

  const cdf = math.cdf, phi = math.pdf;
  function slice(t) {
    const th = VOL * VOL * t;
    return { t, th, fi: ETA * Math.pow(th, -GAMMA) * Math.pow(1 + th, GAMMA - 1) };
  }
  function at(sl, k) {
    const { th, fi } = sl, u = fi * k + RHO, q = Math.sqrt(u * u + 1 - RHO * RHO);
    const w = 0.5 * th * (1 + RHO * fi * k + q), w1 = 0.5 * th * fi * (RHO + u / q), w2 = 0.5 * th * fi * fi * (1 - RHO * RHO) / (q * q * q);
    const r = Math.sqrt(w), d2 = -k / r - 0.5 * r, g = (1 - 0.5 * k * w1 / w) ** 2 - 0.25 * w1 * w1 * (1 / w + 0.25) + 0.5 * w2;
    return { p: Math.max(0, g) * phi(d2) / r, above: cdf(d2) - phi(d2) * w1 / (2 * r) };
  }

  const ssrAt = (s, tilt) => s.best.ssr + s.best.sxx * tilt * tilt;
  const typicalAt = (s, tilt) => Math.sqrt(ssrAt(s, tilt) / N);

  function room(box, side = 0) {
    const w = box.w - side, u = box.h / 8.6;
    return { X: (v) => box.x + (v - X0) / (X1 - X0) * w, Y: (v) => box.y + box.h - (v + 3.1) * u, u, w };
  }
  function axes(p, box, k) {
    p.as("axis").hairline(box.x, box.y + box.h, box.x + box.w, box.y + box.h, { k: 0.17 * k }).hairline(box.x, box.y, box.x, box.y + box.h, { k: 0.1 * k });
  }
  const size = (box) => (box.phone ? 2.2 : 3);

  const one = {
    id: "one", kind: "The miss of one observation", enter: 700, hold: 8200, after: 1700,
    drive: { fall: [[300, 0], [1300, 1, "out"]], turn: [[1500, -1.25], [4300, 1.18], [6200, FIRST]] },
    at(s) { s.b = Math.tan(s.turn); s.miss0 = s.y[0] - (s.y[0] + s.b * (s.x[0] - s.x[0])); },
    figure: (s) => fixed(s.miss0, 2),
    say: () => "With one observation, every line is perfect.",
    note: () => "The line turns, and still misses by nothing.",
    draw(p, s, box) {
      const c = room(box), cx = c.X(s.x[0]), cy = c.Y(s.y[0]), far = box.w * 1.2;
      axes(p, box, 1);
      const ray = (turn, o) => { const dx = Math.cos(turn), dy = Math.sin(turn); let a = -far, b = far; for (const [v, d, lo, hi] of [[cx, dx, box.x, box.x + box.w], [cy, -dy, box.y - box.h * 0.06, box.y + box.h]]) { if (Math.abs(d) < 1e-9) continue; const q = [(lo - v) / d, (hi - v) / d].sort((m, n) => m - n); a = Math.max(a, q[0]); b = Math.min(b, q[1]); } p.beam(cx + dx * a, cy - dy * a, cx + dx * b, cy - dy * b, o); };
      p.as("fan", { from: null });
      const tilt = Math.atan2(c.u * s.b, c.w / (X1 - X0));
      for (let i = 0; i < 25; i++) { const t = -1.28 + 2.56 * i / 24, seen = s.held ? 1 : clamp((s.fan - i) / 1.5, 0, 1); ray(Math.atan2(c.u * Math.tan(t), c.w / (X1 - X0)), { w: 0.5, core: 0.13 * seen, glow: 0, heat: 0, tone: "ice" }); }
      p.as("line", { from: null });
      ray(tilt, { tone: "ice", w: box.phone ? 1.1 : 1.5, core: 2 * Math.min(1, s.fall * 1.4), glow: 0.9 * s.fall, heat: 0.6 });
      p.me(cx, mix(box.y - box.h * 0.3, cy, s.fall));
      p.label("xy", cx + (box.phone ? 14 : 20), cy + (box.phone ? 12 : 16), "x " + fixed(s.x[0], 2) + ", y " + fixed(s.y[0], 2), { hot: true, k: clamp(s.fall * 3 - 2, 0, 1) });
    },
    touch: {
      key: "turn", min: -1.25, max: 1.25, step: 0.05, label: "Slope of the line", hint: "Take the line and turn it",
      at(s, box) { const c = room(box), v = s.x[0] - 2.2; return [c.X(v), clamp(c.Y(s.y[0] - 2.2 * s.b), box.y, box.y + box.h)]; },
      of(x, y, s, box) { const c = room(box), dx = (x - c.X(s.x[0])) / c.w * (X1 - X0), dy = (c.Y(s.y[0]) - y) / c.u; return Math.abs(dx) < 0.05 ? s.turn : Math.atan(dy / dx); },
      near(x, y, s, box) { const c = room(box), dx = (x - c.X(s.x[0])) / c.w * (X1 - X0); return Math.abs(c.Y(s.y[0] + s.b * dx) - y) < 26 && Math.abs(dx) > 0.2; },
      text: (s) => `slope ${fixed(s.b, 2)}, miss ${fixed(s.miss0, 2)}`,
    },
  };
  one.drive.fan = [[1500, 0], [4300, 26, "line"]];

  const more = {
    id: "more", kind: "Observations", enter: 900, hold: 7000, after: 3600,
    drive: { land: [[500, 0], [3300, N + 8, "line"]] },
    at(s) { s.b = Math.tan(FIRST); s.a = s.y[0] - s.b * s.x[0]; s.count = Math.round(clamp(s.land - 7, 0, N - 1)) + 1; },
    figure: (s) => fixed(s.count, 0),
    say: () => "A hundred more fall around it, and the line misses them.",
    note: () => "Each amber thread is one miss.",
    draw(p, s, box) {
      const c = room(box), r = size(box);
      axes(p, box, 1);
      p.as("threads", { from: null });
      for (let i = 1; i < N; i++) { const q = clamp((s.land - i + 1) / 8, 0, 1), on = clamp(q * 3 - 2, 0, 1), x = c.X(s.x[i]); p.beam(x, c.Y(s.y[i]), x, c.Y(s.a + s.b * s.x[i]), { w: 0.6, core: 0.32 * on, glow: 0.05 * on, heat: 0, tone: "amber" }); }
      p.as("line").beam(c.X(X0), c.Y(s.a + s.b * X0), c.X(X1), c.Y(s.a + s.b * X1), { tone: "ice", w: box.phone ? 1.1 : 1.5, core: 2, glow: 0.9, heat: 0.6 });
      p.as("obs", { from: null });
      for (let i = 1; i < N; i++) { const q = clamp((s.land - i + 1) / 8, 0, 1), f = 1 - (1 - q) ** 3; p.point(c.X(s.x[i]), mix(box.y - box.h * 0.4, c.Y(s.y[i]), f), { r, k: 0.55 * Math.min(1, q * 1.7) }); }
      p.me(c.X(s.x[0]), c.Y(s.y[0]));
    },
  };

  const least = {
    id: "least", kind: "Typical miss", enter: 1300, hold: 8600, after: 900,
    drive: { tilt: [[700, -0.95], [2700, 0.7], [4000, -0.24], [5000, 0]] },
    at(s) { s.b = s.best.b + s.tilt; s.a = s.best.my - s.b * s.best.mx; s.now = typicalAt(s, s.tilt); s.off = Math.abs(s.tilt) > 0.004; },
    figure: (s) => ({ text: fixed(s.now, 2), tone: s.off ? "amber" : "" }),
    say: (s) => (s.off ? `Slope ${fixed(s.b, 2)} misses by more than the best one.` : "No other straight line misses by less."),
    note: (s) => `Least squares: the slope is ${fixed(s.best.b, 2)}.`,
    draw(p, s, box) {
      const c = room(box), r = size(box);
      axes(p, box, 0.9);
      p.as("threads");
      for (let i = 1; i < N; i++) { const x = c.X(s.x[i]), e = s.y[i] - s.a - s.b * s.x[i], k = Math.min(1, Math.abs(e) / 2.4); p.beam(x, c.Y(s.y[i]), x, c.Y(s.a + s.b * s.x[i]), { w: 0.6, core: 0.12 + 0.6 * k * k, glow: 0.12 * k * k, heat: 0, tone: "amber" }); }
      p.as("mine", { from: null }).beam(c.X(s.x[0]), c.Y(s.y[0]), c.X(s.x[0]), c.Y(s.a + s.b * s.x[0]), { w: 0.9, core: 1.1, glow: 0.35, heat: 0.4 });
      p.as("line").beam(c.X(X0), c.Y(s.a + s.b * X0), c.X(X1), c.Y(s.a + s.b * X1), { tone: "ice", w: box.phone ? 1.2 : 1.7, core: 2.3, glow: 1.2, heat: 0.8 });
      p.as("obs");
      for (let i = 1; i < N; i++) p.point(c.X(s.x[i]), c.Y(s.y[i]), { r, k: 0.5 });
      p.me(c.X(s.x[0]), c.Y(s.y[0]));
      p.label("slope", c.X(X1), c.Y(s.a + s.b * X1) - 12, "slope " + fixed(s.b, 2), { align: "r", up: true, tone: "ice", hot: true });
    },
    touch: {
      key: "tilt", min: -1.6, max: 1.2, step: 0.05, back: true, label: "Slope of the line", hint: "Take the line and tilt it",
      at(s, box) { const c = room(box), v = box.phone ? 2.1 : 2.4; return [c.X(v), c.Y(s.a + s.b * v)]; },
      of(x, y, s, box) { const c = room(box), v = (x - box.x) / c.w * (X1 - X0) + X0 - s.best.mx, q = (box.y + box.h - y) / c.u - 3.1; return Math.abs(v) < 0.4 ? s.tilt : (q - s.best.my) / v - s.best.b; },
      near(x, y, s, box) { const c = room(box), v = (x - box.x) / c.w * (X1 - X0) + X0; return Math.abs(v - s.best.mx) > 0.5 && Math.abs(c.Y(s.a + s.b * v) - y) < 26; },
      text: (s) => `slope ${fixed(s.b, 2)}, typical miss ${fixed(s.now, 2)}`,
    },
  };

  const left = {
    id: "left", kind: "Of the misses are this small", enter: 1500, hold: 8600, after: 1500,
    drive: { reach: [[1700, 0.02], [4200, 2.3], [5600, 1]] },
    at(s) { s.within = s.reach * s.typical; s.inside = 0; for (let i = 0; i < N; i++) if (Math.abs(s.miss[i]) <= s.within) s.inside++; },
    figure: (s) => pct(s.inside / N, 0),
    say: (s) => `${s.inside} of ${N} misses are smaller than ${fixed(s.within, 2)}.`,
    note: () => "What the line leaves over has a shape of its own.",
    draw(p, s, box) {
      const base = box.y + box.h, X = (v) => box.x + (v + 3.1) / 6.2 * box.w, cell = Math.min(box.w / 31, box.h * 0.94 / (s.pile.most + 0.6)), r = Math.min(cell * 0.33, box.phone ? 3.6 : 7);
      p.as("axis").hairline(box.x, base, box.x + box.w, base, { k: 0.17 });
      const spot = (i) => [X(-3.1 + 6.2 * (s.pile.col[i] + 0.5) / 31), base - (s.pile.row[i] + 0.6) * cell];
      p.as("walls", { from: "threads" });
      for (const side of [-1, 1]) p.beam(X(side * s.within), base, X(side * s.within), box.y + box.h * 0.04, { w: 0.8, core: 1, glow: 0.3, heat: 0.2 });
      p.as("curve", { from: "line" }).density(s.miss, { lo: -3.1, hi: 3.1, X, base, h: N * 0.2 * cell, top: 1, n: 90, tone: "ice", k: 0.75, w: box.phone ? 1 : 1.4, core: 1.5, glow: 0.6, area: false });
      p.as("obs", { lag: 0.45, by: "x", curl: 0.1 });
      for (let i = 1; i < N; i++) { const [x, y] = spot(i), on = Math.abs(s.miss[i]) <= s.within; p.point(x, y, { r, k: on ? 0.62 : 0.2 }); }
      const [mx, my] = spot(0);
      p.me(mx, my);
      p.label("mine", mx, base + 6, signed(s.miss[0], 2), { align: "c", hot: true });
      p.label("nil", X(0), box.foot, "0", { align: "c", k: Math.abs(mx - X(0)) > 40 ? 1 : 0 });
      p.label("wide", X(s.within) + 8, box.y + box.h * 0.04, "\u00b1" + fixed(s.within, 2), { hot: true });
    },
    touch: {
      key: "reach", min: 0.05, max: 2.7, step: 0.1, label: "Size of a miss", hint: "Take the wall and move it",
      at: (s, box) => [box.x + (s.within + 3.1) / 6.2 * box.w, box.y + box.h * 0.3],
      of: (x, y, s, box) => Math.abs((x - box.x) / box.w * 6.2 - 3.1) / s.typical,
      near: (x, y, s, box) => Math.abs(Math.abs((x - box.x) / box.w * 6.2 - 3.1) - s.within) / 6.2 * box.w < 26,
      text: (s) => `${pct(s.inside / N, 0)} of the misses are smaller than ${fixed(s.within, 2)}`,
    },
  };

  const kOf = (u) => 0.62 * u + 0.02;
  function view(s, box) {
    const lift = s.rise, wide = box.phone ? 1.02 : 0.5, H = box.phone ? 0.94 : 0.62;
    const look = eye({ yaw: (box.phone ? 0.16 : -0.24) * lift, pitch: 0.52 * lift, dist: 4.2, fov: 4.2, x: box.x + box.w * (box.phone ? 0.5 : 0.53), y: mix(box.y + box.h, box.y + box.h * (box.phone ? 0.78 : 0.72), lift), unit: Math.min(box.w * wide, box.h * 1.02) });
    return (k, p, t, out) => look(k * (box.phone ? 1.05 : 1.75) / WIDE, H * p, mix(0, 1.5 * (1 - t) - 0.75, lift), out);
  }
  const TALL = 5.6, floor = new Float64Array(4096);

  const prices = {
    id: "prices", kind: "Model-implied chance", enter: 1700, hold: 9600, after: 2200,
    drive: { rise: [[900, 0], [3600, 1]], strike: [[3800, 0.02], [5600, -0.2231435513]] },
    at(s) { const sl = s.dates[SLICES - 1]; s.fall = Math.expm1(s.strike); s.chance = 1 - at(sl, s.strike).above; },
    figure: (s) => pct(s.chance, 0),
    say: (s) => (s.strike < -0.004 ? `To end ${pct(-s.fall, 0)} or more lower, one year from now.` : `To end below ${signed(100 * s.fall, 0)}%, one year from now.`),
    note: () => "Flows reads this shape from option prices. This one is a formula.",
    draw(p, s, box) {
      const shot = view(s, box), q = [0, 0, 0], cols = Math.min(4095, Math.ceil(box.W / 3)), squeeze = (d) => d / (1 + d / TALL);
      floor.fill(1e9);
      p.as("sheet", { from: "obs", lag: 0.5, by: "y" });
      for (let j = SLICES - 1; j >= 0; j--) {
        const sl = s.dates[j], seen = j === SLICES - 1 ? 1 : s.rise, reach = 0.2 + 0.8 * Math.sqrt(sl.t), near = j / (SLICES - 1);
        let px = 0, py = 0, was = 0;
        for (let i = 0; i <= STEPS; i++) {
          const v = 2 * i / STEPS - 1, k = 0.02 + WIDE * reach * v * (0.5 + 0.5 * Math.abs(v)), d = at(sl, k).p;
          shot(k, squeeze(d) * 0.36, sl.t, q);
          const x = q[0], y = q[1], rel = Math.min(1, d * 2.5066 * Math.sqrt(sl.th));
          if (i) {
            const m = clamp(Math.round((x + px) / 6), 0, cols), clear = (y + py) / 2 < floor[m] - 0.4 ? 1 : 0, front = j === SLICES - 1, e = seen * clear * Math.pow((rel + was) / 2, 0.7) * (front ? 1 : 0.2 + 0.5 * near * near);
            p.beam(px, py, x, y, { w: front ? (box.phone ? 1.1 : 1.6) : 0.6, core: front ? 1.7 * e : 0.62 * e, glow: front ? 0.8 * e : 0.07 * e, heat: front ? 0.6 : 0.1, tone: "ice" });
          }
          px = x; py = y; was = rel;
        }
        if (s.rise > 0.02) for (let i = 0, ax = 0, ay = 0; i <= STEPS; i++) {
          const v = 2 * i / STEPS - 1, k = 0.02 + WIDE * reach * v * (0.5 + 0.5 * Math.abs(v));
          shot(k, squeeze(at(sl, k).p) * 0.36, sl.t, q);
          if (i) for (let m = clamp(Math.floor(ax / 3), 0, cols); m <= clamp(Math.ceil(q[0] / 3), 0, cols); m++) { const u = q[0] === ax ? 0 : clamp((m * 3 - ax) / (q[0] - ax), 0, 1); floor[m] = Math.min(floor[m], mix(ay, q[1], u)); }
          ax = q[0]; ay = q[1];
        }
      }
      const last = s.dates[SLICES - 1], lo = 0.02 - WIDE, rungs = box.phone ? 40 : 90, on = clamp(s.rise * 2 - 1, 0, 1);
      p.as("tail", { from: null });
      for (let i = 0; i < rungs; i++) {
        const k = mix(lo, 0.02 + WIDE, (i + 0.5) / rungs), d = squeeze(at(last, k).p) * 0.36, under = k <= s.strike ? 1 : 0;
        shot(k, 0, 1, q); const x = q[0], y = q[1];
        shot(k, d, 1, q);
        p.mark(x, y, q[0], q[1], 0.7, under * on * 0.55, under * on * 0.12, 0, TONE.amber, 0);
      }
      const [mx, my] = shot(s.strike, squeeze(at(last, s.strike).p) * 0.36, 1, q);
      const fx = mx, fy = my;
      shot(s.strike, 0, 1, q);
      p.as("strike", { from: null }).beam(fx, fy, q[0], q[1], { w: 0.8, core: 1.1 * on, glow: 0.3 * on, heat: 0.3 });
      p.me(fx, fy);
      p.label("strike", q[0], q[1] + 8, signed(100 * s.fall, 0) + "%", { align: "c", hot: true, k: on });
      shot(0, 0, 1, q);
      p.label("same", q[0], q[1] + 8, "today", { align: "c", k: on * (Math.abs(fx - q[0]) > 60 ? 1 : 0) });
    },
    touch: {
      key: "strike", min: -0.6, max: 0.45, step: 0.02, label: "How far the price has moved", hint: "Take the light and move it",
      at(s, box) { const q = view(s, box)(s.strike, 0, 1, [0, 0, 0]); return [q[0], q[1] - 24]; },
      of(x, y, s, box) { const shot = view(s, box), a = shot(-0.6, 0, 1, [0, 0, 0])[0], b = shot(0.45, 0, 1, [0, 0, 0])[0]; return mix(-0.6, 0.45, clamp((x - a) / (b - a), 0, 1)); },
      near(x, y, s, box) { const q = view(s, box)(s.strike, 0, 1, [0, 0, 0]); return Math.abs(x - q[0]) < 30 && y > box.y + box.h * 0.4; },
      text: (s) => `${pct(s.chance, 0)} to end below ${signed(100 * s.fall, 0)}%`,
    },
  };

  const line = (a, b, c, d) => [[a, b], [c, d]];
  const arc = (cx, cy, rx, ry, a0, a1) => { const n = Math.max(3, Math.round(Math.abs(a1 - a0) / 30)); return Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; }); };
  const GLYPHS = {
    ">": [[[0.12, 0.1], [0.5, 0.32], [0.12, 0.54]]], "O": [arc(0.3, 0.36, 0.2, 0.36, 90, 450)], "L": [[[0.14, 0.72], [0.14, 0], [0.5, 0]]],
    "S": [arc(0.3, 0.54, 0.18, 0.18, 35, 270).concat(arc(0.3, 0.18, 0.19, 0.18, 90, -145).slice(1))], "(": [arc(0.54, 0.29, 0.26, 0.5, 118, 242)], ")": [arc(0.06, 0.29, 0.26, 0.5, 62, -62)],
    "[": [[[0.42, 0.8], [0.24, 0.8], [0.24, -0.16], [0.42, -0.16]]], "]": [[[0.18, 0.8], [0.36, 0.8], [0.36, -0.16], [0.18, -0.16]]],
    "y": [line(0.12, 0.52, 0.31, 0), line(0.5, 0.52, 0.22, -0.2)], "X": [line(0.1, 0.72, 0.5, 0), line(0.5, 0.72, 0.1, 0)], ",": [line(0.32, 0.05, 0.25, -0.12)], ".": [line(0.3, 0.02, 0.3, 0.03)], "=": [line(0.1, 0.44, 0.5, 0.44), line(0.1, 0.22, 0.5, 0.22)], "\u2212": [line(0.12, 0.33, 0.48, 0.33)],
    "f": [arc(0.42, 0.55, 0.14, 0.17, 75, 180).concat([[0.28, 0]]), line(0.12, 0.5, 0.46, 0.5)], "i": [[[0.16, 0.52], [0.32, 0.52], [0.32, 0]], line(0.14, 0, 0.5, 0), line(0.32, 0.71, 0.32, 0.72)], "t": [[[0.26, 0.68]].concat(arc(0.4, 0.14, 0.14, 0.14, 180, 300)), line(0.1, 0.5, 0.48, 0.5)],
    "p": [line(0.12, 0.52, 0.12, -0.2), arc(0.3, 0.26, 0.18, 0.27, 180, -180)], "a": [arc(0.29, 0.26, 0.18, 0.27, 0, 360), line(0.48, 0.52, 0.48, 0)], "r": [line(0.17, 0.52, 0.17, 0), arc(0.36, 0.33, 0.19, 0.19, 180, 60)],
    "m": [line(0.08, 0.52, 0.08, 0), arc(0.19, 0.38, 0.11, 0.14, 180, 0).concat([[0.3, 0]]), arc(0.41, 0.38, 0.11, 0.14, 180, 0).concat([[0.52, 0]])], "s": [arc(0.3, 0.39, 0.16, 0.13, 35, 270).concat(arc(0.3, 0.13, 0.17, 0.13, 90, -145).slice(1))],
    "0": [arc(0.3, 0.36, 0.19, 0.36, 90, 450)], "1": [[[0.14, 0.58], [0.33, 0.72], [0.33, 0]], line(0.15, 0, 0.5, 0)], "2": [arc(0.3, 0.52, 0.19, 0.2, 165, -38).concat([[0.1, 0], [0.51, 0]])], "3": [arc(0.28, 0.54, 0.17, 0.18, 140, -90).concat(arc(0.28, 0.18, 0.2, 0.18, 90, -140).slice(1))],
    "4": [[[0.4, 0], [0.4, 0.72], [0.08, 0.2], [0.54, 0.2]]], "5": [[[0.48, 0.72], [0.17, 0.72], [0.14, 0.4]].concat(arc(0.3, 0.23, 0.2, 0.23, 130, -140))], "6": [arc(0.52, 0.28, 0.42, 0.44, 112, 180), arc(0.3, 0.22, 0.2, 0.22, 180, -180)], "7": [[[0.1, 0.72], [0.51, 0.72], [0.22, 0]]],
    "8": [arc(0.3, 0.54, 0.17, 0.18, 90, 450), arc(0.3, 0.18, 0.2, 0.18, 90, 450)], "9": [arc(0.3, 0.5, 0.2, 0.22, 0, 360), arc(0.08, 0.44, 0.42, 0.44, 0, -68)], " ": [],
  };
  const CODE = [">>> m = OLS(y, X)", ">>> m.fit().params"], TYPED = CODE[0].length + CODE[1].length;

  const python = {
    id: "python", kind: "Slope", enter: 1500, hold: 9800, after: 5200,
    drive: { typed: [[1300, 0], [4700, TYPED, "line"]], answer: [[5000, 0], [5900, 1]], drawn: [[5600, 0], [7200, 1]] },
    at(s) { s.text = "[" + fixed(s.best.a, 2) + ", " + fixed(s.best.b, 2) + "]"; s.done = s.answer > 0; },
    figure: (s) => (s.done ? fixed(s.best.b, 2) : "\u2026"),
    say: (s) => (s.done ? "Two lines of Python find the same line." : "The same question, asked in Python."),
    note: () => "In the Lab you run them yourself, in your browser.",
    draw(p, s, box) {
      const split = !box.phone, across = split ? box.w * 0.5 : box.w, em = Math.min(across / (18 * 0.6), split ? box.h * 0.15 : box.h * 0.12, 72), gap = em * 1.7, top = split ? box.y + box.h * 0.5 - gap * 1.05 + em * 0.72 : box.y + em * 0.9;
      const write = (text, row, upto, o) => {
        for (let i = 0; i < text.length; i++) {
          const x = box.x + i * 0.6 * em, y = top + row * gap, seen = clamp(upto - i, 0, 1);
          for (const stroke of GLYPHS[text[i]]) for (let j = 1; j < stroke.length; j++) p.beam(x + stroke[j - 1][0] * em, y - stroke[j - 1][1] * em, x + stroke[j][0] * em, y - stroke[j][1] * em, { ...o, core: o.core * seen, glow: o.glow * seen });
        }
      };
      const w = clamp(em * 0.036, 0.7, 2.2);
      p.as("code", { from: "sheet", lag: 0.4, by: "x" });
      write(CODE[0], 0, s.typed, { w, core: 1.1, glow: 0.22, heat: 0.4 });
      write(CODE[1], 1, s.typed - CODE[0].length, { w, core: 1.1, glow: 0.22, heat: 0.4 });
      p.as("answer", { from: null });
      write(s.text, 2, s.answer * (s.text.length + 1), { w: w * 1.15, core: 2, glow: 0.8, heat: 0.7, tone: "ice" });
      const inner = split ? { ...box, x: box.x + box.w * 0.57, w: box.w * 0.43, y: box.y + box.h * 0.06, h: box.h * 0.9 } : { ...box, y: top + gap * 2.5, h: box.y + box.h - top - gap * 2.5 }, c = room(inner), r = size(box) * 0.86;
      p.as("obs", { from: "tail" });
      for (let i = 1; i < N; i++) p.point(c.X(s.x[i]), c.Y(s.y[i]), { r, k: 0.3 + 0.22 * s.drawn });
      const to = mix(X0, X1, s.drawn);
      p.as("line", { from: null }).beam(c.X(X0), c.Y(s.best.a + s.best.b * X0), c.X(to), c.Y(s.best.a + s.best.b * to), { tone: "ice", w: box.phone ? 1.1 : 1.6, core: s.drawn ? 2.1 : 0, glow: s.drawn ? 1 : 0, heat: 0.7 });
      const row = s.typed < CODE[0].length ? 0 : 1, col = row ? s.typed - CODE[0].length : s.typed, cx = box.x + Math.floor(col + 1e-6) * 0.6 * em + 0.3 * em, cy = top + row * gap - 0.3 * em;
      p.me(mix(cx, c.X(s.x[0]), s.drawn), mix(cy, c.Y(s.y[0]), s.drawn));
    },
  };

  const film = {
    title: "In Econometrics We Trust", poster: "least", make,
    pictures: [one, more, least, left, prices, python],
    doors: [{ text: "Open the Lab", href: "/lab/" }, { text: "Enter Flows", href: "/flows/" }],
    pure: { N, SEED, TRUE_A, TRUE_B, slice, at, ssrAt, typicalAt, GLYPHS, CODE, VOL, RHO, ETA, GAMMA, SLICES, SOON },
  };
  if (node) { globalThis.__FilmTest = film; return; }
  L.film("site", film);
})();
