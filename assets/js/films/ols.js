(() => {
  "use strict";

  const node = typeof document === "undefined", L = node ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, math, eye, fixed, signed } = L;
  const N = 100, REPS = 1000, MOST = 400, TRUE_A = 1, TRUE_B = 0.8, SIGMA = 1, STEP = 5, LEAST = 40, SPAN = 0.55, RIM = 11;
  const words = (n) => fixed(n, 0);

  function make() {
    const r = rng("ols-7"), x = r.normals(MOST), grid = [];
    for (let n = LEAST; n <= MOST; n += STEP) grid.push(n);
    const at = new Map(grid.map((n, i) => [n, i])), slopes = grid.map(() => new Float64Array(REPS)), sxx = new Float64Array(grid.length), means = new Float64Array(grid.length);
    let s1 = 0, s2 = 0;
    for (let i = 0; i < MOST; i++) { s1 += x[i]; s2 += x[i] * x[i]; const g = at.get(i + 1); if (g !== undefined) { means[g] = s1 / (i + 1); sxx[g] = s2 - s1 * s1 / (i + 1); } }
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
    for (let i = 1; i < N; i++) { const d = (q) => Math.abs(xs[q] - 1.05) + 0.4 * Math.abs(Math.abs(y[q] - best.a - best.b * xs[q]) - 1.25); if (d(i) < d(mine)) mine = i; }
    return { x: xs, y, best, mine, grid, slopes, sxx, se, bell: Array.from(sxx, (v) => SIGMA / Math.sqrt(v)), spread: slopes.map((v) => math.sd(v)), here };
  }

  const ssrAt = (s, da, db) => s.best.ssr + N * (da + db * s.best.mx) ** 2 + s.best.sxx * db * db;
  const snap = (n) => clamp(Math.round(n / STEP) * STEP, LEAST, MOST);

  function cloud(box) {
    const side = box.phone ? 30 : 64, w = box.w - side - (box.phone ? 14 : 40), X = (v) => box.x + (v + 3.05) / 6.1 * w, u = box.h / 9, Y = (v) => box.y + box.h - (v + 3.6) * u;
    return { X, Y, u, w, col: box.x + box.w - side / 2, side };
  }

  const ink = { r: 2.6, k: 0.5 }, dim = { r: 2.2, k: 0.3 };
  function axes(p, box, c, k) {
    p.as("axis").hairline(box.x, box.y + box.h, box.x + c.w, box.y + box.h, { k: 0.17 * k });
    p.hairline(box.x, box.y, box.x, box.y + box.h, { k: 0.1 * k });
  }
  function dots(p, s, X, Y, o) {
    p.as("obs", { lag: 0.35, curl: 0.12 });
    for (let i = 0; i < N; i++) if (i !== s.mine) p.point(X(s.x[i]), Y(s.y[i]), o);
  }

  const one = {
    id: "sample", kind: "One sample", enter: 900, hold: 7600, after: 1500,
    drive: { land: [[1100, 0], [3900, N + 8, "line"]] },
    at(s) { s.count = Math.round(clamp(s.land - 7, 0, N - 1)) + 1; },
    figure: (s) => words(s.count),
    say: (s) => (s.count < 2 ? "One observation: an x and a y." : "Each light is one observation: an x and a y."),
    note: () => "Simulated here: y = 1 + 0.8x + noise, so the truth is known.",
    draw(p, s, box) {
      const c = cloud(box), mx = c.X(s.x[s.mine]), my = c.Y(s.y[s.mine]), base = box.y + box.h, r = box.phone ? 2.1 : 2.8;
      axes(p, box, c, 1);
      p.as("obs", { from: null });
      for (let i = 0, k = 0; i < N; i++) {
        if (i === s.mine) continue;
        const q = clamp((s.land - k) / 8, 0, 1), f = 1 - (1 - q) ** 3;
        k++;
        p.point(c.X(s.x[i]), mix(box.y - box.h * 0.35, c.Y(s.y[i]), f), { r, k: 0.52 * Math.min(1, q * 1.6), glow: 0.35 * q * (1 - q) });
      }
      p.as("drop", { from: null }).beam(mx, my, mx, base, { w: 0.6, k: 0.3 }).beam(mx, my, box.x, my, { w: 0.6, k: 0.3 });
      p.me(mx, my);
      p.label("mx", mx, box.foot, "x " + fixed(s.x[s.mine], 2), { align: "c", hot: true });
      p.label("my", box.x + 8, my, "y " + fixed(s.y[s.mine], 2), { up: true, hot: true });
    },
  };

  const two = {
    id: "squares", kind: "Sum of squares", enter: 1200, hold: 9600, after: 900,
    drive: { tilt: [[700, -0.95], [2500, 0.62], [3900, -0.24], [5000, 0]] },
    at(s) { s.sum = ssrAt(s, -s.tilt * s.best.mx, s.tilt); s.slope = s.best.b + s.tilt; },
    figure: (s) => ({ text: fixed(s.sum, 1), tone: Math.abs(s.tilt) < 0.004 ? "" : "amber" }),
    say: (s) => (Math.abs(s.tilt) < 0.004 ? "No other straight line leaves a smaller sum." : `Slope ${fixed(s.slope, 2)} leaves ${fixed(s.sum - s.best.ssr, 1)} more than the best line.`),
    note: (s) => `Each miss, squared, is a square. The best slope is ${fixed(s.best.b, 2)}.`,
    draw(p, s, box) {
      const c = cloud(box), b = s.slope, a = s.best.my - b * s.best.mx, base = box.y + box.h, H = box.h / 245, wide = box.phone ? 7 : 13, gap = box.phone ? 5 : 6;
      axes(p, box, c, 0.8);
      let up = base;
      for (let i = 0; i < N; i++) {
        const e = s.y[i] - a - b * s.x[i], x = c.X(s.x[i]), y0 = c.Y(s.y[i]), y1 = c.Y(a + b * s.x[i]), side = Math.abs(y1 - y0), own = i === s.mine, far = Math.min(1, Math.abs(e) / 2.4), k = own ? 0.7 : 0.13 + 0.42 * far * far;
        const dir = e > 0 ? 1 : -1;
        p.as("squares", { from: "obs", lag: 0.5 }).square(x, Math.min(y0, y1), dir * side, side, { tone: "amber", k, w: own ? 1 : 0.6, glow: own ? 0.2 : 0.02 });
        p.as("veil", { from: "obs", lag: 0.5 });
        for (let j = 1, m = Math.min(16, Math.max(1, Math.floor(side / gap))); j <= 16; j++) { const on = j < m; p.mark(x + dir * side * (on ? j / m : 0), Math.min(y0, y1), x + dir * side * (on ? j / m : 0), Math.max(y0, y1), 0.6, on ? 0.035 + 0.05 * far + (own ? 0.07 : 0) : 0, 0, 0, L.TONE.amber, 0); }
        const t = e * e * H;
        p.as("sum", { from: "obs", lag: 0.4, by: "i" }).mark(c.col - wide, up - t / 2, c.col + wide, up - t / 2, Math.max(0.12, (t - (t > 2 ? 0.8 : 0)) / 2), own ? 2.4 : 0.16 + 0.5 * far, own ? 0.6 : 0.02, own ? 0.7 : 0, own ? 0 : L.TONE.amber, 0);
        up -= t;
      }
      const least = base - s.best.ssr * H, over = s.sum - s.best.ssr > 0.05;
      p.as("least", { from: null }).beam(c.col - wide - 10, least, c.col + wide + 10, least, { w: 0.8, k: over ? 0.8 : 0.4 });
      dots(p, s, c.X, c.Y, { r: box.phone ? 1.9 : 2.5, k: 0.5 });
      p.as("line", { from: null }).beam(c.X(-3), c.Y(a - 3 * b), c.X(3), c.Y(a + 3 * b), { tone: "ice", w: box.phone ? 1.1 : 1.5, core: 2, glow: 1, heat: 0.7 });
      p.me(c.X(s.x[s.mine]), c.Y(s.y[s.mine]));
      p.label("least", c.col + wide + 10, box.foot, "their sum", { align: "r" });
      p.label("slope", c.X(3), c.Y(a + 3 * b) - 12, "slope " + fixed(b, 2), { align: "r", up: true, tone: "ice", hot: true });
    },
    touch: {
      key: "tilt", min: -1.7, max: 1.1, step: 0.05, back: true, after: 5000, label: "Slope of the line", hint: "Take the line and tilt it",
      at(s, box) { const c = cloud(box), x = box.phone ? 2.1 : 2.3; return [c.X(x), c.Y(s.best.my + (s.best.b + s.tilt) * (x - s.best.mx))]; },
      of(x, y, s, box) { const c = cloud(box), v = Math.max(0.6, (x - box.x) / c.w * 6.1 - 3.05 - s.best.mx), q = -(y - box.y - box.h) / c.u - 3.6; return (q - s.best.my) / v - s.best.b; },
      near(x, y, s, box) { const c = cloud(box), b = s.best.b + s.tilt, X0 = c.X(0), Y0 = c.Y(s.best.my - b * s.best.mx), X1 = c.X(3), Y1 = c.Y(s.best.my + b * (3 - s.best.mx)), l = Math.hypot(X1 - X0, Y1 - Y0); return x > X0 + 30 && Math.abs((Y1 - Y0) * (x - X0) - (X1 - X0) * (y - Y0)) / l < 26; },
      text: (s) => `slope ${fixed(s.slope, 2)}, sum of squares ${fixed(s.sum, 1)}`,
    },
  };

  const film = {
    title: "Ordinary least squares", poster: "squares", make,
    pictures: [one, two],
    pure: { N, REPS, TRUE_A, TRUE_B, SIGMA, ssrAt, snap, SPAN, RIM },
  };
  if (node) { globalThis.__FilmTest = film; return; }
  L.film("ols", film);
})();
