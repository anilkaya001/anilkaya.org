(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, signed, rng, math } = L;
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)), two = (v) => fixed(v, 2);
  const tight = (b) => b.small || b.w < 420;
  const plane = (b, x0, x1, y0, y1, w = b.w, h = b.h) => ({
    X: (v) => b.x + (v - x0) / (x1 - x0) * w, Y: (v) => b.y + (y1 - v) / (y1 - y0) * h, U: (x) => x0 + (x - b.x) / w * (x1 - x0), V: (y) => y1 - (y - b.y) / h * (y1 - y0), base: b.y + h, w, h,
  });

  const US = Object.freeze({ n: 200, b: 0.3947870436537396, cross: -0.07441656088250546, own: 1.0998881440938928, F: 48.05372731554198 });
  const bend = (v) => US.own - 2 * v * US.cross + v * v;
  const refuse = (v, F) => Math.abs(US.b - v) * Math.sqrt(F / bend(v));
  function kept(F, bar) {
    const c = bar * bar, A = F - c, B = F * US.b - c * US.cross, D = B * B - A * (F * US.b * US.b - c * US.own);
    if (A > 0) return { shape: "in", lo: (B - Math.sqrt(D)) / A, hi: (B + Math.sqrt(D)) / A };
    if (D <= 0) return { shape: "all", lo: -Infinity, hi: Infinity };
    return { shape: "out", lo: (B - Math.sqrt(D)) / A, hi: Infinity, gap: (B + Math.sqrt(D)) / A };
  }
  function usual(F) {
    const se = Math.sqrt(bend(US.b) / F);
    return { lo: US.b - 1.96 * se, hi: US.b + 1.96 * se };
  }

  const LEFT = -2.3, RIGHT = 4.3, ARM = 3.55, HIGH = 8.8, LAND = 0.82, NEAR = refuse(ARM, 1);
  const far = (v) => fixed(v, Math.abs(v) < 9.995 ? 2 : Math.abs(v) < 99.95 ? 1 : 0);
  const weak = {
    id: "weak", kind: "Effects the data cannot refuse", enter: 1300, hold: 10400, after: 1100,
    drive: { F: [[1200, 6], [4000, US.F]] },
    at(s) { s.set = kept(s.F, s.bar); s.usual = usual(s.F); s.wider = (s.set.hi - s.set.lo) / (s.usual.hi - s.usual.lo) - 1; },
    figure: (s) => (s.set.shape === "in" ? far(s.set.lo) + " to " + far(s.set.hi) : { text: s.set.shape === "out" ? "all but a gap" : "any effect", tone: "amber" }),
    say(s) {
      const F = "First-stage F " + fixed(s.F, 1);
      if (s.set.shape === "all") return F + ": the data refuse no effect. The usual interval still has two ends.";
      if (s.set.shape === "out") return F + " fails its own test: what is kept has no end.";
      if (s.set.hi > RIGHT) return F + ": the upper end is running away.";
      return s.held ? F + ": what is kept is " + fixed(100 * s.wider) + "% wider than the usual interval." : "Effects above the water are refused. What is kept has two ends.";
    },
    note: "Does spending grow with the interest rate? United States, 1959 to 2009 (Federal Reserve Bank of St. Louis).",
    draw(p, s, b) {
      const small = tight(b), c = plane(b, LEFT, RIGHT, 0, HIGH, b.w, b.h * LAND), n = small ? 90 : 170, wet = c.Y(s.bar), t = (v) => refuse(v, s.F), at = (i) => mix(LEFT, RIGHT, i / n);
      p.as("floor", { from: null }).hairline(b.x, c.base, b.x + b.w, c.base, { k: 0.26 });
      p.as("water", { from: null });
      const gap = small ? 2.4 : 3.6 * p.z, m = Math.floor(b.w / gap);
      for (let i = 0; i <= m; i++) {
        const x = b.x + i * gap, y = c.Y(t(c.U(x))), on = y > wet;
        p.mark(x, on ? y : wet, x, wet, 0.6 * p.z, on ? 0.34 : 0, on ? 0.05 : 0, 0, 1, 0);
      }
      p.as("level", { from: null }).dash(b.x, wet, b.x + b.w, wet, { k: 0.42, w: 0.6 });
      const lo = Math.max(LEFT, s.set.lo), hi = Math.min(RIGHT, s.set.hi), X0 = c.X(lo), X1 = c.X(hi), o = { tone: "ice", w: small ? 1.5 : 2.2, k: 0.95 };
      p.as("set", { from: null }).beam(X0, wet, X1, wet, o);
      p.as("shore", { from: null });
      for (const [v, x] of [[s.set.lo, X0], [s.set.hi, X1]]) p.beam(x, wet, x, c.base, { tone: "ice", w: small ? 0.7 : 1, k: v > LEFT && v < RIGHT ? 0.6 : 0 });
      p.as("land", { from: null }).path(each(n + 1, (i) => [c.X(at(i)), c.Y(Math.min(HIGH, t(at(i))))]), { w: small ? 1.2 : 1.7, k: 0.84 });
      const yu = b.y + b.h * (small ? 0.89 : 0.9), u0 = c.X(Math.max(LEFT, s.usual.lo)), u1 = c.X(Math.min(RIGHT, s.usual.hi)), tick = (small ? 4 : 6) * p.z;
      p.as("usual", { from: null }).beam(u0, yu, u1, yu, { tone: "amber", w: small ? 1.1 : 1.6, k: 0.7 });
      for (const [v, x] of [[s.usual.lo, u0], [s.usual.hi, u1]]) p.beam(x, yu - tick, x, yu + tick, { tone: "amber", w: small ? 0.9 : 1.2, k: v > LEFT && v < RIGHT ? 0.8 : 0 });
      const roof = c.Y(Math.sqrt(s.F));
      p.as("roof", { from: null }).dash(c.X(1.6), roof, b.x + b.w, roof, { tone: s.set.shape === "in" ? "white" : "amber", k: 0.5, w: small ? 0.6 : 0.8 });
      p.me(c.X(ARM), c.Y(t(ARM)));
      const word = { tone: "ice", fig: true };
      p.label("lo", X0 - 7, wet + 4, far(s.set.lo), { ...word, align: "r", k: s.set.lo > LEFT + 0.35 ? 1 : 0 });
      p.label("hi", X1 + 7, wet + 4, far(s.set.hi), { ...word, k: c.X(ARM) - X1 > 72 * p.z ? 1 : 0 });
      p.label("away", b.x + b.w, wet - 16, "no end", { ...word, align: "r", up: true, tone: "amber", k: s.set.shape === "in" ? 0 : 1 });
      p.label("F", c.X(ARM) - 28 * p.z, Math.max(b.y + 16, s.set.shape === "in" ? roof - 5 : wet - 16), (small ? "" : "the ceiling: ") + "first-stage F " + fixed(s.F, 1), { align: "r", up: true, hot: true, tone: s.set.shape === "in" ? "" : "amber" });
      p.label("usual", clamp((u0 + u1) / 2, b.x + 60, b.x + b.w - 60), yu + tick, (small ? "usual: " : "the usual interval: ") + two(s.usual.lo) + " to " + two(s.usual.hi), { tone: "amber", align: "c" });
      for (const v of [-2, -1, 0, 1, 2, 3, 4]) p.label("t" + v, c.X(v), b.foot, v > -2 ? fixed(v) : small ? "effect" : "effect " + fixed(v), { align: "c" });
      p.label("bar", b.x, wet - 4, small ? "refused" : "refused at 5%", { up: true, quiet: true, k: s.F > 10 ? 1 : 0 });
    },
    touch: {
      key: "F", min: 0.4, max: 60, step: 1, label: "First-stage F", hint: "Press the far slope under the water",
      at: (s, b) => { const c = plane(b, LEFT, RIGHT, 0, HIGH, b.w, b.h * LAND); return [c.X(ARM), c.Y(refuse(ARM, s.F))]; },
      of: (x, y, s, b) => (Math.max(0, plane(b, LEFT, RIGHT, 0, HIGH, b.w, b.h * LAND).V(y)) / NEAR) ** 2,
      text: (s) => "F " + fixed(s.F, 1) + ", kept: " + (s.set.shape === "in" ? far(s.set.lo) + " to " + far(s.set.hi) : s.set.shape === "out" ? "all but " + far(s.set.gap) + " to " + far(s.set.lo) : "every effect"),
    },
  };

  const DRAW = 0.27, ALWAYS = 0.54, OREGON = [0.15, 0.41], LAW = [0.9, 0.95], MIDDLE = 0.28, THERE = 0.925, SLOPE = (DRAW - ALWAYS) / (MIDDLE - OREGON[0] / 2);
  const visits = (u) => DRAW + SLOPE * (u - MIDDLE), PEOPLE = 100;
  function windowAt(c) {
    if (c <= MIDDLE) { const t = (c - OREGON[0] / 2) / (MIDDLE - OREGON[0] / 2); return [OREGON[0] * t, mix(OREGON[0], OREGON[1], t)]; }
    const t = (c - MIDDLE) / (THERE - MIDDLE);
    return [mix(OREGON[0], LAW[0], t), mix(OREGON[1], LAW[1], t)];
  }
  const late = {
    id: "late", kind: "What a fair study would report", enter: 1300, hold: 9600, after: 900, start: { place: MIDDLE },
    drive: { open: [[1000, 0], [2400, 1]] },
    at(s) {
      [s.p0, s.p1] = windowAt(s.place);
      s.v = visits((s.p0 + s.p1) / 2);
      s.where = Math.abs(s.place - MIDDLE) < 0.004 ? "oregon" : Math.abs(s.place - THERE) < 0.008 ? "law" : "";
    },
    figure: (s) => ({ text: signed(s.v, 2), tone: s.v > 0.005 ? "up" : s.v < -0.005 ? "down" : "" }),
    say(s) {
      const v = two(Math.abs(s.v)) + (s.v > 0 ? " more" : " fewer");
      if (s.where === "oregon") return "Oregon\u2019s draw moved these people. Insured, they made " + v + " emergency visits.";
      if (s.where === "law") return "Massachusetts moved these. Oregon\u2019s line says " + v + ". Both can be right.";
      if (Math.abs(s.v) < 0.02) return "The same insurance, and here the sign turns.";
      return "The line says " + v + " emergency visits for these people.";
    },
    note: "Visits to the emergency room in 19 months, from Kowalski (2023). Dashed: a straight line drawn further, an assumption.",
    draw(p, s, b) {
      const small = tight(b), c = plane(b, 0, 1, -0.82, 0.74), zero = c.Y(0), w = small ? 1 : 1.5, pitch = b.w / PEOPLE;
      p.as("zero", { from: null }).hairline(b.x, zero, b.x + b.w, zero, { k: 0.34 });
      p.as("obs", { lag: 0.6, by: "x" });
      for (let i = 0; i < PEOPLE; i++) {
        const u = (i + 0.5) / PEOPLE, on = u > s.p0 && u < s.p1, v = visits(u), k = on ? s.open : 0;
        p.mark(c.X(u), zero, c.X(u), c.Y(v), Math.min(pitch * 0.3, 2.4 * p.z), mix(0.13, 1.05, k), 0.34 * k, 0.3 * k, on ? (v > 0 ? 2 : 3) : 0, 0);
      }
      p.as("heads", { lag: 0.6, by: "x" });
      for (let i = 0; i < PEOPLE; i++) {
        const u = (i + 0.5) / PEOPLE, on = u > s.p0 && u < s.p1, v = visits(u);
        p.point(c.X(u), c.Y(v), { r: Math.min(pitch * 0.36, 3.2), k: on ? 0.85 : 0.3, tone: on ? (v > 0 ? "up" : "down") : "white", glow: on ? 0.5 : 0 });
      }
      const line = (a, z) => [c.X(a), c.Y(visits(a)), c.X(z), c.Y(visits(z))];
      p.as("line", { from: null }).beam(...line(...OREGON), { w: w * 0.8, k: 0.7 });
      p.as("guess", { from: null }).dash(...line(OREGON[1], 1), { w: w * 0.55, k: 0.42 }).dash(...line(0, OREGON[0]), { w: w * 0.55, k: 0.42 });
      const y = c.Y(s.v), xa = c.X(s.p0), xb = c.X(s.p1);
      p.as("walls", { from: null });
      for (const x of [xa, xb]) p.hairline(x, Math.min(zero, y) - 10 * p.z, x, Math.max(zero, y) + 10 * p.z, { k: 0.3 * s.open });
      p.as("found", { from: null }).beam(mix((xa + xb) / 2, xa, s.open), y, mix((xa + xb) / 2, xb, s.open), y, { tone: "ice", w: small ? 1.7 : 2.5, k: 0.95 });
      p.me((xa + xb) / 2, y);
      const under = zero + (small ? 19 : 26) * p.z, over = zero - (small ? 19 : 26) * p.z, tick = (small ? 4 : 6) * p.z;
      p.as("marks", { from: null });
      for (const [[a, z], h] of [[OREGON, under], [LAW, over]]) { p.beam(c.X(a), h, c.X(z), h, { w: 0.7, k: 0.6 }); for (const q of [a, z]) p.beam(c.X(q), h - tick, c.X(q), h + tick, { w: 0.7, k: 0.6 }); }
      p.label("oregon", c.X(MIDDLE), under + tick + 3, small ? "Oregon" : "Oregon\u2019s draw", { align: "c", hot: s.where === "oregon" });
      p.label("law", c.X(1), over - tick - 3, small ? "Massachusetts" : "the law in Massachusetts", { align: "r", up: true, hot: s.where === "law" });
      const inside = s.place < 0.66;
      p.label("v", inside ? xb + 8 * p.z : Math.min(xa - 8 * p.z, (xa + xb) / 2 - 24 * p.z), inside ? y : y + 6 * p.z, signed(s.v, 2), { align: inside ? "l" : "r", mid: inside, fig: true, tone: "ice", k: inside && s.v < (b.w < 290 ? 0.25 : 0.07) ? 0 : s.open });
      p.label("unit", b.x + b.w, b.y, "emergency visits added" + (small ? "" : " by insurance"), { align: "r", quiet: true });
      p.label("ruler", b.x, c.base - 2, small ? "dashed: an assumption" : "dashed: Oregon\u2019s line drawn further, an assumption", { up: true, quiet: true });
      p.label("left", b.x, b.foot, small ? "keen" : "keen to be insured").label("right", b.x + b.w, b.foot, "reluctant", { align: "r" });
    },
    touch: {
      key: "place", min: 0.075, max: THERE, step: 0.02, label: "Whom the study moved", hint: "Drag the window along the row",
      at: (s, b) => { const c = plane(b, 0, 1, -0.82, 0.74); return [c.X((s.p0 + s.p1) / 2), c.Y(s.v)]; },
      of(x, y, s, b) { const v = plane(b, 0, 1, -0.82, 0.74).U(x); return Math.abs(v - MIDDLE) < 0.012 ? MIDDLE : v > THERE - 0.012 ? THERE : v; },
      near: (x, y, s, b) => { const c = plane(b, 0, 1, -0.82, 0.74); return x > c.X(s.p0) - 12 && x < c.X(s.p1) + 12 && Math.abs(y - c.Y(s.v)) < 40; },
      text: (s) => "people " + fixed(100 * s.p0) + " to " + fixed(100 * s.p1) + " of 100, " + signed(s.v, 2) + " visits",
    },
  };

  const JUDGES = 100, CASES = 50, RATE = 0.4, SEED = "iv2sls-designs-12089", MOST = 0.1;
  function held(luck, rate) {
    let q = (1 - rate) ** CASES, sum = q, k = 0;
    while (sum < luck && k < CASES) { q *= (CASES - k) / (k + 1) * rate / (1 - rate); k++; sum += q; }
    return k;
  }
  const trueRate = (g, spread) => clamp(RATE + spread * g, 0.02, 0.98);
  function firstStages(T) {
    const n = JUDGES * CASES;
    let sum = 0, between = 0, cross = 0, own = 0;
    for (const t of T) { sum += t; between += t * t / CASES; cross += t * (t - 1) / (CASES - 1); own += (t * (t - 1) ** 2 + (CASES - t) * t * t) / (CASES - 1) ** 2; }
    const c = sum * sum / n, all = sum - c, F = (part) => part / ((all - part) / (n - 2));
    return { inside: F(between - c), outside: F((cross - c) ** 2 / (own - c)) };
  }
  function court(s, spread) {
    const T = Array.from(s.g, (g, j) => held(s.luck[j], trueRate(g, spread)));
    return { T, order: each(JUDGES, (j) => j).sort((a, b) => T[a] - T[b] || s.g[a] - s.g[b]), ...firstStages(T) };
  }
  const says = (F) => (F < 1 ? "below 1" : fixed(F));
  const TOP = 0.86, SIDE = 0.13;
  const designs = {
    id: "designs", kind: "First-stage F, your own case left in", enter: 1300, hold: 9800, after: 1000,
    drive: { spread: [[1300, MOST], [4300, 0]] },
    at(s) { Object.assign(s, court(s, s.spread)); s.points = fixed(100 * s.spread); },
    figure: (s) => ({ text: "F " + fixed(s.inside), tone: "amber" }),
    say(s) {
      if (s.spread < (s.held ? 0.005 : 0.0004)) return "All judges are alike, and F is still " + fixed(s.inside) + ". Your own case did that.";
      if (!s.held && s.spread < MOST) return "The judges grow alike, and the honest F runs out.";
      return "True rates stray by about " + s.points + " point" + (s.points === "1" ? "" : "s") + ": F says " + fixed(s.inside) + ", honestly " + says(s.outside) + ".";
    },
    note: "Simulated: a hundred judges, fifty cases each. A column is the share one judge holds. How far the true rates stray is a standard deviation.",
    draw(p, s, b) {
      const small = tight(b), w = b.w * (1 - SIDE), c = plane(b, 0, JUDGES, 0, TOP, w), pitch = w / JUDGES, level = c.Y(RATE);
      p.as("floor", { from: null }).hairline(b.x, c.base, b.x + w, c.base, { k: 0.3 });
      p.as("obs", { lag: 0.5, by: "x" });
      s.order.forEach((j, i) => { const v = s.T[j] / CASES, off = Math.min(1, Math.abs(v - RATE) / 0.16); p.mark(c.X(i + 0.5), c.base, c.X(i + 0.5), c.Y(v), pitch * 0.31, 0.2 + 0.24 * off, 0.02, 0, 0, 0); });
      p.as("tops", { lag: 0.5, by: "x" });
      s.order.forEach((j, i) => { const y = c.Y(s.T[j] / CASES); p.mark(c.X(i + 0.16), y, c.X(i + 0.84), y, (small ? 0.9 : 1.3) * p.z, 1.7, 0.4, 0.5, 0, 0); });
      p.as("level", { from: null }).dash(b.x, level, b.x + b.w, level, { k: 0.3, w: 0.6 });
      p.as("true", { lag: 0.5, by: "x" });
      s.order.forEach((j, i) => p.point(c.X(i + 0.5), c.Y(trueRate(s.g[j], s.spread)), { tone: "ice", r: Math.min(pitch * 0.42, 2.6), k: 0.75, glow: 0.12 }));
      const x = b.x + b.w * (1 - SIDE * 0.36), hi = c.Y(trueRate(s.high, s.spread)), lo = c.Y(trueRate(s.low, s.spread)), tick = (small ? 5 : 8) * p.z, o = { tone: "ice", w: small ? 1.2 : 1.8, k: 0.85 };
      p.as("spread", { from: null }).beam(x, lo, x, hi, o).beam(x - tick, lo, x + tick, lo, o).beam(x - tick, hi, x + tick, hi, o);
      p.me(x, hi);
      p.label("true", b.x + b.w, Math.min(hi, level) - 26 * p.z, small ? "truth" : b.w < 760 ? "true rates" : "their true rates", { align: "r", up: true, tone: "ice" });
      p.label("out", b.x, b.y + b.h * 0.05, (small ? "without your case: F " : "without your own case: F ") + says(s.outside), { tone: "ice", fig: true });
      p.label("mild", b.x, b.foot, small ? "holds few" : "judges who hold few").label("strict", b.x + w, b.foot, small ? "holds many" : "judges who hold many", { align: "r" });
    },
    touch: {
      key: "spread", min: 0, max: MOST, step: 0.01, label: "How far apart the judges truly are", hint: "Pull the true rates apart",
      at: (s, b) => [b.x + b.w * (1 - SIDE * 0.36), plane(b, 0, 1, 0, TOP).Y(trueRate(s.high, s.spread))],
      of(x, y, s, b) { const v = (plane(b, 0, 1, 0, TOP).V(y) - RATE) / s.high; return v < 0.005 ? 0 : v; },
      text: (s) => "straying by " + s.points + (s.points === "1" ? " point" : " points") + ", F " + fixed(s.inside) + ", without your own case " + says(s.outside),
    },
  };

  function make() {
    const r = rng(SEED), g = r.normals(JUDGES), luck = r.fill(JUDGES, r.uniform);
    return { bar: math.tOut(0.95, US.n - 2), g, luck, high: Math.max(...g), low: Math.min(...g) };
  }
  const pure = { US, refuse, kept, usual, visits, windowAt, JUDGES, CASES, RATE, SEED, held, trueRate, firstStages, court };
  const film = { title: "Instrumental variables, by hand", poster: "weak", make, pictures: [weak, late, designs], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("iv2sls-hands", film);
})();
