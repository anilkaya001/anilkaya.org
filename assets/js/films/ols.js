(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, math, eye, fixed, TONE } = L;
  const N = 100, REPS = 1000, MOST = 400, TRUE_A = 1, TRUE_B = 0.8, SIGMA = 1, STEP = 5, LEAST = 40, SPAN = 0.56, RIM = 11, LEVEL = 0.95;

  function make() {
    const r = rng("ols-7"), x = r.normals(MOST), grid = [];
    for (let n = LEAST; n <= MOST; n += STEP) grid.push(n);
    const at = new Map(grid.map((n, i) => [n, i])), slopes = grid.map(() => new Float64Array(REPS)), sxx = new Float64Array(grid.length),
      means = new Float64Array(grid.length);
    let s1 = 0, s2 = 0;
    for (let i = 0; i < MOST; i++) {
      s1 += x[i]; s2 += x[i] * x[i]; const g = at.get(i + 1); if (g !== undefined) { means[g] = s1 / (i + 1); sxx[g] = s2 - s1 * s1 / (i + 1); }
    }
    const y = new Float64Array(N), se = new Float64Array(REPS), here = at.get(N);
    for (let k = 0; k < REPS; k++) {
      let e1 = 0, xe = 0, ee = 0;
      for (let i = 0; i < MOST; i++) {
        const e = SIGMA * r.normal();
        if (k === 0 && i < N) y[i] = TRUE_A + TRUE_B * x[i] + e;
        e1 += e; xe += x[i] * e; ee += e * e;
        const g = (i + 1) % STEP === 0 ? at.get(i + 1) : undefined;
        if (g === undefined) continue;
        const c = xe - means[g] * e1;
        slopes[g][k] = TRUE_B + c / sxx[g];
        if (g === here) se[k] = Math.sqrt((ee - e1 * e1 / N - c * c / sxx[g]) / (N - 2) / sxx[g]);
      }
    }
    const xs = x.slice(0, N), best = math.line(xs, y);
    let mine = 0;
    for (let i = 1; i < N; i++) {
      const d = (q) => Math.abs(xs[q] - 1.05) + 0.4 * Math.abs(Math.abs(y[q] - best.a - best.b * xs[q]) - 1.25); if (d(i) < d(mine)) mine = i;
    }
    const order = Array.from({ length: REPS }, (_, i) => i).sort((a, b) => slopes[here][a] - slopes[here][b]), rank = new Uint16Array(REPS);
    order.forEach((i, k) => { rank[i] = k; });
    return { x: xs, y, best, mine, px: xs[mine], py: y[mine], grid, slopes, sxx, se, rank, ranked: slopes.map((v) => math.sorted(v)), bell: Array.from(sxx, (v) => SIGMA / Math.sqrt(v)), spread: slopes.map((v) => math.sd(v)), here, root: Math.sqrt(best.sxx) };
  }

  const ssrAt = (s, da, db) => s.best.ssr + N * (da + db * s.best.mx) ** 2 + s.best.sxx * db * db;
  const said = (v) => fixed(v, v > 0.99 ? 1 : 0, 2) + "%";
  const spot = (n) => Math.round((clamp(n, LEAST, MOST) - LEAST) / STEP);

  function cloud(box, alone) {
    const wide = box.phone || alone, side = wide ? 0 : box.small ? 40 : 64, w = box.w - side - (wide ? 0 : box.small ? 24 : 40),
      h = box.phone && !alone ? box.h - 74 : box.h,
      X = (v) => box.x + (v + 3.05) / 6.1 * w, u = h / 9, Y = (v) => box.y + h - (v + 3.6) * u;
    return { X, Y, u, w, h, base: box.y + h, col: box.x + box.w - side / 2, row: box.y + box.h - 10 };
  }
  function axes(p, box, c, k) {
    p.as("axis").hairline(box.x, c.base, box.x + c.w, c.base, { k: 0.17 * k });
    p.hairline(box.x, box.y, box.x, c.base, { k: 0.1 * k });
  }
  function dots(p, s, X, Y, o) {
    p.as("obs", { lag: 0.35, curl: 0.12 });
    for (let i = 0; i < N; i++) if (i !== s.mine) p.point(X(s.x[i]), Y(s.y[i]), o);
  }

  const sample = {
    id: "sample", kind: (s) => (s.held ? "This light" : "One sample"), enter: 900, hold: 7400, after: 1500,
    drive: { land: [[1000, 0], [3600, N + 8, "line"]] },
    at(s) { s.count = Math.round(clamp(s.land - 7, 0, N - 1)) + 1; },
    figure: (s) => (s.held ? `${fixed(s.px, 1)}, ${fixed(s.py, 1)}` : fixed(s.count)),
    say: (s) => (s.held ? "Across is its x. Up is its y." : s.count < 2 ? "One observation: an x and a y." : "Each light is one observation: an x and a y."),
    note: "Simulated here: y = 1 + 0.8x + noise, so the truth is known.",
    draw(p, s, box) {
      const c = cloud(box, true), mx = c.X(s.px), my = c.Y(s.py), o = { r: box.small ? 2.1 : 2.8, k: 0, glow: 0 };
      axes(p, box, c, 1);
      p.as("obs", { from: null });
      for (let i = 0, k = 0; i < N; i++) {
        if (i === s.mine) continue;
        const q = clamp((s.land - k) / 8, 0, 1), f = 1 - (1 - q) ** 3;
        k++;
        o.k = 0.52 * Math.min(1, q * 1.6); o.glow = 0.9 * q * (1 - q);
        p.point(c.X(s.x[i]), mix(box.y - box.h * 0.35, c.Y(s.y[i]), f), o);
      }
      p.as("drop", { from: null }).beam(mx, my, mx, c.base, { w: 0.6, k: 0.3 }).beam(mx, my, box.x, my, { w: 0.6, k: 0.3 });
      p.me(mx, my);
      p.label("mx", mx, c.base + 10, "x " + fixed(s.px, 2), { align: "c", hot: true });
      p.label("my", box.x + 8, my - 2, "y " + fixed(s.py, 2), { up: true, hot: true });
    },
    touch: {
      key: "px", key2: "py", limits: { px: [-2.9, 2.9], py: [-3.2, 5] }, step: 0.1, step2: 0.1, back: true, after: 3700,
      label: "Place of one observation", hint: "Take the light and move it",
      at(s, box) { const c = cloud(box, true); return [c.X(s.px), c.Y(s.py)]; },
      of(x, y, s, box) { const c = cloud(box, true); return { px: (x - box.x) / c.w * 6.1 - 3.05, py: (c.base - y) / c.u - 3.6 }; },
      text: (s) => `x ${fixed(s.px, 2)}, y ${fixed(s.py, 2)}`,
    },
  };

  const squares = {
    id: "squares", kind: "Sum of squares", enter: 1200, hold: 9600, after: 900,
    drive: { tilt: [[700, -0.95], [2500, 0.62], [3900, -0.24], [5000, 0]], found: [[4900, 0], [5000, 1, "line"]] },
    at(s) {
      s.sum = ssrAt(s, -s.tilt * s.best.mx, s.tilt); s.slope = s.best.b + s.tilt;
      s.rest = Math.abs(s.tilt) < 0.004 && (s.held || s.found > 0.5);
    },
    figure: (s) => ({ text: fixed(s.sum, 1), tone: s.rest ? "" : "amber" }),
    say: (s) => (s.rest ? "No other straight line leaves a smaller sum." : `Slope ${fixed(s.slope, 2)} leaves ${fixed(s.sum - s.best.ssr, 1)} more than the best line.`),
    note: (s) => `Each miss, squared, is a square. The best slope is ${fixed(s.best.b, 2)}.`,
    draw(p, s, box) {
      const c = cloud(box), b = s.slope, a = s.best.my - b * s.best.mx, phone = box.phone, H = (phone ? box.w : box.h) / 262,
        wide = box.small ? 8 : clamp(box.w * 0.0105, 12, 24), gap = box.small ? 6 : 6 * p.z, base = phone ? box.x : c.base;
      axes(p, box, c, 0.8);
      let up = 0;
      for (let i = 0; i < N; i++) {
        const e = s.y[i] - a - b * s.x[i], x = c.X(s.x[i]), y0 = c.Y(s.y[i]), y1 = c.Y(a + b * s.x[i]), side = Math.abs(y1 - y0), own = i === s.mine,
          far = Math.min(1, Math.abs(e) / 2.4), dir = Math.abs(s.x[i]) > 1.1 ? -Math.sign(s.x[i]) : e > 0 ? 1 : -1, top = Math.min(y0, y1);
        p.as("squares", { from: "obs", lag: 0.5 })
          .square(x, top, dir * side, side, { tone: "amber", k: own ? 0.72 : (phone ? 0.08 : 0.13) + 0.42 * far * far, w: own ? 1 : 0.6, glow: own ? 0.2 : 0.012 });
        p.as("veil", { from: "obs", lag: 0.5 });
        for (let j = 1, m = Math.min(16, Math.max(1, Math.floor(side / gap))); j <= 16; j++) {
          const q = x + dir * side * (j < m ? j / m : 0);
          p.mark(q, top, q, top + side, 0.6, j < m ? (phone ? 0.022 : 0.03) + 0.055 * far * far + (own ? 0.07 : 0) : 0, 0, 0, TONE.amber, 0);
        }
        const t = e * e * H, m = up + t / 2, hw = Math.max(0.12, (t - (t > 2 ? 0.8 : 0)) / 2), core = own ? 2.4 : 0.16 + 0.5 * far,
          glow = own ? 0.6 : 0.02, tone = own ? 0 : TONE.amber;
        p.as("sum", { from: "obs", lag: 0.4, by: "i" });
        if (phone) p.mark(base + m, c.row - wide, base + m, c.row + wide, hw, core, glow, own ? 0.7 : 0, tone, 0);
        else p.mark(c.col - wide, base - m, c.col + wide, base - m, hw, core, glow, own ? 0.7 : 0, tone, 0);
        up += t;
      }
      const least = s.best.ssr * H, lit = { w: 0.8, k: s.rest ? 0.4 : 0.8 };
      p.as("least", { from: null });
      if (phone) p.beam(base + least, c.row - wide - 8, base + least, c.row + wide + 8, lit);
      else p.beam(c.col - wide - 10, base - least, c.col + wide + 10, base - least, lit);
      dots(p, s, c.X, c.Y, { r: box.small ? 1.9 : 2.5, k: 0.5 });
      p.as("line", { from: null })
        .beam(c.X(-3), c.Y(a - 3 * b), c.X(3), c.Y(a + 3 * b), { tone: "ice", w: box.small ? 1.1 : 1.5, core: 2, glow: 1, heat: 0.7 });
      p.me(c.X(s.x[s.mine]), c.Y(s.y[s.mine]));
      if (phone) p.label("sum", box.x, c.row + 14, "their sum", {}).label("least", base + least, c.row + 14, "least", { align: "c", hot: !s.rest });
      else p.label("sum", c.col, box.foot, "their sum", { align: "c" }).label("least", c.col - wide - 14, base - least, "least", { align: "r", mid: true, hot: !s.rest });
    },
    touch: {
      key: "tilt", min: -1.7, max: 1, step: 0.05, back: true, label: "Slope of the line", hint: "Take the line and tilt it",
      at(s, box) { const c = cloud(box), x = 2.2; return [c.X(x), c.Y(s.best.my + (s.best.b + s.tilt) * (x - s.best.mx))]; },
      of(x, y, s, box) {
        const c = cloud(box), v = Math.max(0.6, (x - box.x) / c.w * 6.1 - 3.05 - s.best.mx), q = (c.base - y) / c.u - 3.6;
        return (q - s.best.my) / v - s.best.b;
      },
      near(x, y, s, box) {
        const c = cloud(box), b = s.best.b + s.tilt, X0 = c.X(0), Y0 = c.Y(s.best.my - b * s.best.mx), X1 = c.X(3),
          Y1 = c.Y(s.best.my + b * (3 - s.best.mx)), l = Math.hypot(X1 - X0, Y1 - Y0);
        return x > X0 + 30 && Math.abs((Y1 - Y0) * (x - X0) - (X1 - X0) * (y - Y0)) / l < 26;
      },
      text: (s) => `slope ${fixed(s.slope, 2)}, sum of squares ${fixed(s.sum, 1)}`,
    },
  };

  function basin(s, box) {
    const phone = box.phone, tight = phone && box.h < 330, wide = !phone && !box.bare, room = box.foot - box.top;
    const unit = phone ? Math.min(box.w / 1.72, box.h * (tight ? 0.68 : 0.42)) : box.bare ? Math.min(box.w / 1.9, box.h / 1.5) : Math.min(room / 1.55, box.small ? box.w * 0.36 : box.W * 0.27);
    const cx = wide ? box.x + box.w * (box.small ? 0.64 : 0.71) : box.x + box.w / 2,
      cy = phone ? box.y + unit * 1.0 : box.bare ? box.y + box.h * 0.62 : box.top + room * (box.words && box.W < 1200 && !box.small ? 0.66 : 0.6);
    const at = eye({ yaw: s.yaw, pitch: mix(0.03, 0.56, s.lift), dist: 4, fov: 3.2, x: cx, y: cy, unit }), up = 0.95;
    const high = phone ? 128 : Math.min(box.h * 0.64, box.w * 0.24);
    const inset = tight || box.bare ? null : { x: box.x, y: box.y + box.h - high, w: phone ? box.w : Math.min(box.w * 0.29, 640), h: high };
    return { at, up, unit, cx, cy, inset, put: (bp, ap, out) => at(bp / RIM, (bp * bp + ap * ap) / (RIM * RIM) * up - 0.3, ap / RIM, out) };
  }
  const bowl = {
    id: "bowl", kind: "Sum of squares", enter: 1500, hold: 9800, after: 900,
    drive: { rad: [[900, 9.6], [6000, 0, "out"]], ang: [[900, 2.5], [6000, 9.4, "out"]], yaw: [[0, -0.62], [9000, -0.2]], push: [[0, 0]], lift: [[0, 1]] },
    at(s) {
      s.bp = s.rad * Math.cos(s.ang) + s.root * s.push; s.ap = s.rad * Math.sin(s.ang);
      s.db = s.bp / s.root; s.da = s.ap / Math.sqrt(N) - s.db * s.best.mx;
      s.sum = s.best.ssr + s.bp * s.bp + s.ap * s.ap; s.rest = s.sum - s.best.ssr < 0.02;
    },
    figure: (s) => ({ text: fixed(s.sum, 1), tone: s.rest ? "" : "amber" }),
    say: (s) => (s.rest ? "Every line is one point. The best lies at the bottom." : `Now the light is a line: slope ${fixed(s.best.b + s.db, 2)}, height its sum.`),
    note: "Across, the slope. Into the picture, the intercept. Up, the sum of squares.",
    draw(p, s, box) {
      const g = basin(s, box), q = [0, 0, 0], o = { tone: "ice", w: 0.8, k: 0, glow: 0 }, phone = box.small;
      p.as("bowl", { from: "squares", lag: 0.5, by: "x" });
      const seg = (b0, a0, b1, a1, k) => {
        g.put(b0, a0, q); const x = q[0], y = q[1]; g.put(b1, a1, q); o.k = k; o.glow = k > 0.4 ? 0.12 : 0.01; p.beam(x, y, q[0], q[1], o);
      };
      const wall = (b, a) => (Math.sin(s.yaw) * b + Math.cos(s.yaw) * a > 0 ? 1 : 0.5);
      for (let r = 1; r <= 9; r++) {
        const R = RIM * Math.sqrt(r / 9), m = 56;
        for (let j = 0; j < m; j++) {
          const t = 2 * Math.PI * j / m, u = 2 * Math.PI * (j + 1) / m;
          seg(R * Math.cos(t), R * Math.sin(t), R * Math.cos(u), R * Math.sin(u), (r === 9 ? 0.62 : 0.2 + 0.22 * (1 - r / 9)) * wall(Math.cos(t), Math.sin(t)));
        }
      }
      for (let j = 0; j < 24; j++) {
        const t = 2 * Math.PI * j / 24, m = 8;
        for (let r = 0; r < m; r++) seg(RIM * r / m * Math.cos(t), RIM * r / m * Math.sin(t), RIM * (r + 1) / m * Math.cos(t), RIM * (r + 1) / m * Math.sin(t), 0.17 * wall(Math.cos(t), Math.sin(t)));
      }
      const floor = (bp, out) => g.at(bp / RIM, -0.52, 0, out), A = floor(-RIM, []), B = floor(RIM, []), C = floor(s.bp, []), D = floor(0, []),
        ball = g.put(s.bp, s.ap, []);
      p.as("slopes", { from: null }).beam(A[0], A[1], B[0], B[1], { w: 0.6, k: 0.3 });
      p.beam(D[0], D[1] - 7, D[0], D[1] + 7, { w: 0.7, k: 0.45, tone: "ice" });
      p.as("plumb", { from: null }).beam(ball[0], ball[1], C[0], C[1], { w: 0.6, k: 0.36 });
      const i = g.inset, b = s.best.b + s.db, a = s.best.a + s.da;
      if (i) {
        const X = (v) => i.x + (v + 3.05) / 6.1 * i.w, Y = (v) => i.y + i.h - (v + 3.6) / 9 * i.h, cut = (v) => clamp(a + b * v, -3.6, 5.4);
        const back = (v, w) => (Math.abs(b) > 1e-6 && w !== a + b * v ? clamp((w - a) / b, -3.05, 3.05) : v);
        p.as("axis").hairline(i.x, i.y + i.h, i.x + i.w, i.y + i.h, { k: 0.14 }).hairline(i.x, i.y, i.x, i.y + i.h, { k: 0.08 });
        dots(p, s, X, Y, { r: phone ? 1.3 : 1.7, k: 0.36 });
        p.point(X(s.x[s.mine]), Y(s.y[s.mine]), { r: phone ? 1.3 : 1.7, k: 0.36 });
        const y0 = cut(-3), y1 = cut(3), x0 = back(-3, y0), x1 = back(3, y1);
        p.as("line").beam(X(x0), Y(y0), X(x1), Y(y1), { tone: "ice", w: 1.1, core: 1.7, glow: 0.5, heat: 0.6 });
      }
      p.me(ball[0], ball[1], { r: phone ? 4 : 6, glow: 3 });
      p.label("slope", C[0], C[1] + 12, "slope " + fixed(b, 2), { align: "c", hot: true, tone: "ice" });
    },
    touch: {
      key: "push", min: -1.05, max: 1.05, step: 0.05, back: true, after: 6100, label: "Slope of the line", hint: "Push the light up the wall",
      at(s, box) { const g = basin(s, box), q = g.put(s.bp, s.ap, []); return [q[0], q[1]]; },
      of(x, y, s, box) {
        const g = basin(s, box), q = [0, 0, 0];
        let lo = -RIM, hi = RIM;
        for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (g.put(m, 0, q)[0] < x) lo = m; else hi = m; }
        return (lo + hi) / 2 / s.root;
      },
      text: (s) => `slope ${fixed(s.best.b + s.db, 2)}, sum of squares ${fixed(s.sum, 1)}`,
    },
  };

  function scale(box) {
    const w = box.w, X = (v) => box.x + (v - TRUE_B + SPAN) / (2 * SPAN) * w;
    return { X, ppu: w / (2 * SPAN), base: box.y + box.h, back: (x) => (x - box.x) / w * 2 * SPAN - SPAN + TRUE_B };
  }
  function heap(s, box) {
    const c = scale(box), g = spot(s.n), v = s.ranked[g], se = s.bell[g],
      p = clamp(Math.sqrt(box.h * 0.9 * c.ppu * s.bell[s.here] * 2.5066 / REPS), 4, 22), cols = Math.max(20, Math.floor(box.w / p)),
      pw = box.w / cols, pile = math.pile(v, TRUE_B - SPAN, TRUE_B + SPAN, cols), dy = Math.min(p, box.h * 0.97 / pile.most);
    const law = (z) => REPS * pw / c.ppu / se * math.pdf((z - TRUE_B) / se) * dy;
    let own = 0;
    while (own < REPS - 1 && v[own] < s.slopes[g][0]) own++;
    return { ...c, g, v, se, pw, dy, pile, law, own, x: (k) => box.x + (pile.col[k] + 0.5) * pw, y: (k) => c.base - (pile.row[k] + 0.5) * dy };
  }
  const bell = {
    id: "bell", kind: "Spread of a thousand slopes", enter: 1500, hold: 9600, after: 700,
    drive: { grow: [[2700, 0], [4300, 1]], n: [[0, N]] },
    at(s) { s.g = spot(s.n); s.size = s.grid[s.g]; s.sd = s.spread[s.g]; s.se1 = s.bell[s.g]; s.ours = s.slopes[s.g][0]; },
    figure: (s) => fixed(s.sd, 3),
    say: (s) => (s.size === N ? "Every new sample gives another slope. Their spread is the standard error." : `With ${s.size} observations in each sample, slopes stray ${s.size > N ? "less" : "further"}.`),
    note: (s) => `The formula says ${fixed(s.se1, 3)} for ${s.size} observations. Ours is one of the thousand.`,
    draw(p, s, box) {
      const c = heap(s, box), r = Math.min(c.pw, Math.max(c.dy, 3)) * 0.33, o = { tone: "ice", r, k: 0.44, glow: 0.012 };
      p.as("axis").hairline(box.x, c.base + 1, box.x + box.w, c.base + 1, { k: 0.2 });
      p.as("slope", { from: "bowl", lag: 1.1, curl: 0.25 });
      for (let i = 0; i < REPS; i++) { const k = s.rank[i]; o.k = k === c.own ? 0 : 0.44; p.point(c.x(k), c.y(k), o); }
      const top = Math.min(box.h * 1.02, c.law(TRUE_B) + 26);
      p.as("truth", { from: null }).dash(c.X(TRUE_B), c.base, c.X(TRUE_B), c.base - top, { k: 0.5 });
      const pts = [];
      for (let i = 0; i <= 150; i++) { const v = TRUE_B - SPAN + 2 * SPAN * i / 150; pts.push([c.X(v), c.base - Math.min(box.h * 1.02, c.law(v))]); }
      const peak = Math.min(box.h * 1.02, c.law(TRUE_B));
      p.as("law", { from: null })
        .path(pts, { upto: s.grow, w: box.small ? 0.9 : 1.2, k: (i) => 0.2 + 0.68 * Math.sqrt((c.base - pts[i][1]) / peak) });
      const e = c.X(TRUE_B + c.se), h = c.base - Math.min(box.h * 1.02, c.law(TRUE_B + c.se));
      p.as("edge", { from: null }).beam(c.X(TRUE_B), h, mix(c.X(TRUE_B), e, s.grow), h, { w: 0.8, k: 0.75 * s.grow });
      p.me(c.x(c.own), c.y(c.own), { r: Math.max(r * 1.25, 3) });
      for (const v of box.small ? [0.4, 0.8, 1.2] : [0.4, 0.6, 0.8, 1, 1.2]) p.label("t" + v, c.X(v), box.foot, v === TRUE_B ? (box.small ? "true 0.8" : "true slope 0.8") : fixed(v, 1), { align: "c", hot: v === TRUE_B });
      const far = c.X(TRUE_B + 1.75 * c.se) + 18;
      p.hairline(e + 18, h, Math.max(e + 18, far - 8), h, { k: 0.3 * s.grow });
      if (s.grow > 0.99) p.label("se", far, h, box.small ? fixed(c.se, 2) : "one standard error, " + fixed(c.se, 2), { mid: true, hot: true });
    },
    touch: {
      key: "n", min: LEAST, max: MOST, step: 20, back: true, after: 4400, label: "Observations in each sample", hint: "Pull the edge of the bell in",
      at(s, box) { const c = heap(s, box); return [c.X(TRUE_B + c.se), c.base - Math.min(box.h * 1.02, c.law(TRUE_B + c.se))]; },
      of(x, y, s, box) {
        const want = Math.max(0.01, scale(box).back(x) - TRUE_B);
        let best = 0;
        for (let i = 1; i < s.bell.length; i++) if (Math.abs(s.bell[i] - want) < Math.abs(s.bell[best] - want)) best = i;
        return s.grid[best];
      },
      text: (s) => `${s.size} observations, standard error ${fixed(s.se1, 3)}`,
    },
  };

  const intervals = {
    id: "intervals", kind: (s) => (s.shown > 1 ? "Intervals that hold the truth" : "Our slope and its 95% interval"), enter: 1300, hold: 11400, after: 900,
    drive: { open: [[900, 0], [1300, 6, "line"], [2900, 6], [6600, N + 6, "line"]], level: [[0, LEVEL]] },
    at(s) {
      s.t = math.tOut(s.level, N - 2); s.shown = Math.round(clamp(s.open - 5, 0, N)); s.hits = 0; s.low = [];
      const v = s.slopes[s.here];
      for (let i = 0; i < N; i++) { const miss = Math.abs(v[i] - TRUE_B) > s.t * s.se[i]; s.low.push(miss); if (i < s.shown && !miss) s.hits++; }
      s.lost = s.shown - s.hits;
    },
    figure: (s) => (s.shown > 1 ? `${s.hits} of ${s.shown}` : `${fixed(s.slopes[s.here][0], 2)} \u00b1 ${fixed(s.t * s.se[0], 2)}`),
    say: (s) => (s.held ? `At ${said(s.level)} confidence, ${s.lost || "none"} of these hundred miss${s.lost === 1 ? "es" : ""}.` : s.shown < 2 ? "One sample gives one interval around its slope." : s.shown < N ? "A new sample every time, and an interval around each slope." : `${s.lost} intervals miss the truth. In practice nobody can tell which.`),
    note: "95% is about the procedure over many samples, not about this one interval.",
    draw(p, s, box) {
      const c = scale(box), v = s.slopes[s.here], room = box.small ? 26 : 30, pitch = (box.h - room) / (N - 1),
        Y = (i) => (i ? box.y + (i - 0.5) * pitch : c.base - 6), o = { w: Math.min(1, pitch * 0.2), k: 0.4, glow: 0.01, tone: "ice" },
        d = { r: Math.min(1.7, pitch * 0.34), k: 0.5, glow: 0, tone: "ice" };
      p.as("truth").dash(c.X(TRUE_B), c.base + 2, c.X(TRUE_B), box.y - 4, { k: 0.5 });
      p.as("ci", { from: null });
      for (let i = 0; i < N; i++) {
        const q = ease((s.open - i) / 6), half = q * s.t * s.se[i], miss = s.low[i] && q >= 1, x0 = clamp(c.X(v[i] - half), 0, box.W),
          x1 = clamp(c.X(v[i] + half), 0, box.W);
        o.k = i ? (miss ? 0.86 : 0.34) * Math.min(1, q * 2) : 0.8;
        o.tone = miss ? "amber" : "ice";
        o.glow = miss ? 0.5 : i ? 0.006 : 0.4;
        o.w = i ? (miss ? 1 : Math.min(0.9, pitch * 0.2)) : 1.2;
        p.beam(x0, Y(i), x1, Y(i), o);
      }
      p.as("slope", { lag: 0.6 });
      for (let i = 0; i < N; i++) { d.k = i ? (s.low[i] ? 0.9 : 0.5) : 0; d.tone = s.low[i] ? "amber" : "ice"; p.point(c.X(v[i]), Y(i), d); }
      const half = s.t * s.se[0] * ease(s.open / 6);
      p.as("ends", { from: null });
      for (const g of [-1, 1]) {
        const x = clamp(c.X(v[0] + g * half), 6, box.W - 6); p.beam(x, Y(0) - 7, x, Y(0) + 7, { w: 1.1, k: 0.8, tone: "ice" });
      }
      p.me(c.X(v[0]), Y(0));
      for (const q of box.small ? [0.4, 0.8, 1.2] : [0.4, 0.6, 0.8, 1, 1.2]) p.label("t" + q, c.X(q), box.foot, q === TRUE_B ? (box.small ? "true 0.8" : "true slope 0.8") : fixed(q, 1), { align: "c", hot: q === TRUE_B });
      p.label("ours", Math.max(box.x, c.X(v[0] - half) - 12), Y(0), "ours", { align: "r", mid: true, hot: true });
    },
    touch: {
      key: "level", min: 0.5, max: 0.999, step: 0.01, back: true, after: 6800, label: "Confidence level", hint: "Take the end of ours and widen it",
      at(s, box) { const c = scale(box), v = s.slopes[s.here][0]; return [clamp(c.X(v + s.t * s.se[0]), 20, box.W - 20), c.base - 6]; },
      of(x, y, s, box) { const v = s.slopes[s.here][0], t = Math.max(0.05, (scale(box).back(x) - v) / s.se[0]); return math.tIn(t, N - 2); },
      text: (s) => `${said(s.level)} confidence, ${s.hits} of ${s.shown} hold the truth`,
    },
  };

  const film = { title: "Ordinary least squares", poster: "squares", make, pictures: [sample, squares, bowl, bell, intervals], pure: { N, REPS, TRUE_A, TRUE_B, SIGMA, ssrAt } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("ols", film);
})();
