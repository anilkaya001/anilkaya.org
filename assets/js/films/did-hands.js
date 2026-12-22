(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, signed, rng, math } = L;
  const YEARS = 20, OPEN = 2001, WAVE = 15, NEVER = 10, EARLY = 3, LATE = 10, FIRST = 0.3, FAR = 10, LAST = 16;
  const STUDIES = 240, DRIFT = 0.2, NOISE = 0.4, BEFORE = 4, AFTER = 4, USUAL = 1.96 * Math.SQRT2 * NOISE, SEED = "did-sensitivity-231";
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)), two = (v) => fixed(v, 2);

  function leftOver(rows, sizes) {
    const n = sizes.reduce((a, b) => a + b, 0), T = rows[0].length, unit = rows.map((r) => r.reduce((a, b) => a + b, 0) / T),
      year = each(T, (t) => rows.reduce((a, r, g) => a + sizes[g] * r[t], 0) / n), all = unit.reduce((a, m, g) => a + sizes[g] * m, 0) / n;
    return rows.map((r, g) => r.map((v, t) => v - unit[g] - year[t] + all));
  }

  function calendar() {
    const starts = [EARLY, LATE], sizes = [WAVE, WAVE], law = starts.map((q) => each(YEARS, (t) => (t >= q ? 1 : 0))), rest = leftOver(law, sizes), cells = [];
    let sum = 0;
    starts.forEach((q, g) => { for (let t = q; t < YEARS; t++) { cells.push({ g, t, age: t - q, w: sizes[g] * rest[g][t] }); sum += sizes[g] * rest[g][t]; } });
    for (const c of cells) c.w /= sum;
    return cells;
  }
  const regression = (cells, gain) => cells.reduce((a, c) => a + c.w * gain(c), 0);
  const average = (cells, gain) => cells.reduce((a, c) => a + gain(c), 0) / cells.length;

  function eventStudy() {
    const starts = [EARLY, LATE, 999], sizes = [WAVE, WAVE, NEVER], ages = each(FAR + LAST + 1, (i) => i - FAR).filter((h) => h !== -1);
    const cols = ages.map((h) => leftOver(starts.map((q) => each(YEARS, (t) => (t - q === h ? 1 : 0))), sizes).flat()), w = starts.flatMap((_, g) => each(YEARS, () => sizes[g]));
    const dot = (a, b) => a.reduce((s, v, i) => s + w[i] * v * b[i], 0), A = cols.map((a) => cols.map((b) => dot(a, b)));
    return [0, 1].map((g) => {
      const y = starts.flatMap((q, j) => each(YEARS, (t) => (j === g && t >= q ? t - q + 1 : 0))), b = math.solve(A, cols.map((a) => dot(a, y)));
      return each(FAR + LAST + 1, (i) => (i === FAR - 1 ? 0 : b[i < FAR - 1 ? i : i - 1]));
    });
  }

  function studies() {
    const r = rng(SEED);
    return each(STUDIES, () => {
      const g = each(BEFORE + AFTER + 1, (i) => DRIFT * (i - BEFORE) + NOISE * r.normal()), y = g.map((v) => v - g[BEFORE]);
      return { y, worst: Math.max(...y.slice(0, BEFORE).map(Math.abs)) };
    });
  }
  function survivors(list, gate) {
    const mean = new Float64Array(BEFORE + AFTER + 1);
    let n = 0;
    for (const q of list) if (q.worst < gate) { n++; for (let i = 0; i < mean.length; i++) mean[i] += q.y[i]; }
    for (let i = 0; i < mean.length; i++) mean[i] = n ? mean[i] / n : NaN;
    return { n, mean };
  }

  const make = () => ({ cells: calendar(), event: eventStudy(), list: studies() });

  const tight = (b) => b.small || b.w < 420;
  const frame = (b, lo, hi, n, first = 0) => ({
    X: (t) => b.x + (t - first + 0.5) / n * b.w, Y: (v) => b.y + (hi - v) / (hi - lo) * b.h, V: (y) => hi - (y - b.y) / b.h * (hi - lo), step: b.w / n, base: b.y + b.h,
  });

  const LO = -1.1, HI = 6;
  const staggered = {
    id: "staggered", kind: "What the two-way regression reports", enter: 1300, hold: 9800, after: 700,
    drive: { grows: [[1500, 0], [4300, FIRST]] },
    at(s) {
      s.gain = (c) => FIRST + s.grows * c.age;
      s.est = regression(s.cells, s.gain); s.true = average(s.cells, s.gain);
    },
    figure: (s) => ({ text: signed(s.est, 2), tone: s.est < -0.005 ? "down" : s.est > 0.005 ? "up" : "" }),
    say(s) {
      if (s.grows < 0.0005) return "Gains that never grow: only now is the regression right.";
      if (!s.held && s.est > -0.005) return "The gains begin to grow, and the regression falls behind.";
      if (Math.abs(s.est) < 0.005) return "Every light is a gain, and the regression finds nothing.";
      if (s.est < 0) return "Every light is a gain. The regression reports a loss.";
      return "Growing by " + two(s.grows) + " a year: it says " + signed(s.est, 2) + ", the average gain is " + signed(s.true, 2) + ".";
    },
    note: "Simulated without noise, in staff a shop. Fifteen states pass the law in 2004, fifteen more in 2011.",
    draw(p, s, b) {
      const c = frame(b, LO, HI, YEARS), small = tight(b), r = small ? 1.05 : clamp(c.step * 0.034, 1.3, 2.6), wide = c.step * 0.74, zero = c.Y(0);
      p.as("zero", { from: null }).hairline(b.x, zero, b.x + b.w, zero, { k: 0.3 });
      p.as("stem", { from: null });
      for (const q of s.cells) {
        const y = c.Y(s.gain(q)), against = q.w < 0, m = small ? 3 : 5;
        for (let i = 0; i < m; i++) { const x = c.X(q.t) + ((i + 0.5) / m - 0.5) * wide; p.mark(x, zero, x, y, 0.5 * p.z, against ? 0.2 : q.g ? 0.09 : 0.13, against ? 0.03 : 0.01, 0, against ? 4 : 0, 0); }
      }
      p.as("obs", { lag: 0.5, by: "x" });
      for (const q of s.cells) {
        const y = c.Y(s.gain(q)), against = q.w < 0, o = { r, k: against ? 0.66 : 0.56, tone: against ? "amber" : "white", glow: against ? 0.16 : 0.06 };
        for (let i = 0; i < WAVE; i++) p.point(c.X(q.t) + ((i + 0.5) / WAVE - 0.5) * wide, y, o);
      }
      const yt = c.Y(s.true), ye = c.Y(s.est), tone = s.est < -0.005 ? "down" : s.est > 0.005 ? "up" : "white";
      p.as("truth", { from: null }).dash(b.x, yt, c.X(EARLY) - c.step * 0.6, yt, { k: 0.5, w: small ? 0.7 : 1 });
      p.as("found", { from: null }).beam(b.x, ye, b.x + b.w, ye, { tone, w: small ? 1.3 : 1.9, k: 0.86 });
      const end = c.Y(FIRST + s.grows * LAST);
      p.me(c.X(YEARS - 1), end);
      const near = Math.abs(yt - ye) < 34 * p.z;
      p.label("truth", b.x, near ? Math.min(yt, ye) - 6 : yt - 5, (small ? "average " : "average gain in staff ") + signed(s.true, 2), { up: true, hot: true });
      p.label("found", c.X(YEARS - 1) - 26 * p.z, Math.max(ye, zero) + 7 + 28 * (p.z - 1), (small ? "regression " : "the regression ") + signed(s.est, 2), { align: "r", tone, k: 1 });
      const top = c.Y(FIRST + s.grows * (small ? 9 : 10)) - (small ? 12 : 16) * p.z;
      p.label("against", c.X(small ? 12.2 : 12.5), Math.max(b.y, top - 16), small ? "counted with a minus" : "these gains are counted with a minus", { align: "r", tone: "amber", k: clamp((s.grows - 0.15) / 0.06, 0, 1) });
      for (const t of small ? [EARLY, LATE, 19] : [0, EARLY, LATE, 14, 19]) p.label("t" + t, c.X(t), b.foot, String(OPEN + t), { align: t === 19 && small ? "r" : "c", hot: t === EARLY || t === LATE });
    },
    touch: {
      key: "grows", min: 0, max: 0.34, step: 0.01, label: "How fast the gains grow", hint: "Pull the last gain down",
      at: (s, b) => { const c = frame(b, LO, HI, YEARS); return [c.X(YEARS - 1), c.Y(FIRST + s.grows * LAST)]; },
      of: (x, y, s, b) => (frame(b, LO, HI, YEARS).V(y) - FIRST) / LAST,
      text: (s) => "growth " + two(s.grows) + " a year, regression " + signed(s.est, 2) + ", average gain " + two(s.true),
    },
  };

  const DOWN = -1.35, UP = 6.4, LEADS = FAR - 1;
  const modern = {
    id: "modern", kind: "Ten years before the law", enter: 1300, hold: 10600, after: 1100, start: { late: 0.1 },
    drive: { late: [[1500, FIRST], [4300, 0.1]] },
    at(s) {
      s.path = s.event[0].map((v, i) => FIRST * v + s.late * s.event[1][i]);
      s.lead = s.path[0]; s.alike = Math.abs(s.late - FIRST) < 0.0005;
    },
    figure: (s) => ({ text: signed(s.lead, 2), tone: Math.abs(s.lead) < 0.005 ? "" : "amber" }),
    say(s) {
      if (Math.abs(s.lead) < 0.005) return "Both waves follow one path, and the " + (s.held ? "false past is gone." : "years before the law are empty.");
      if (!s.held || Math.abs(s.late - 0.1) < 0.0005) return "Nothing had happened yet. The regression sees a past that never was.";
      return s.lead > 0 ? "You move what came after the law. The years before it move." : "Now the second wave gains more, and the false past turns down.";
    },
    note: "Simulated without noise, in staff a shop: every trend is parallel. Each dot is measured from the year before the law.",
    draw(p, s, b) {
      const n = FAR + LAST + 1, c = frame(b, DOWN, UP, n, -FAR), small = tight(b), zero = c.Y(0), at = (h) => s.path[h + FAR], wave = (h, k) => (h < 0 ? 0 : k * (h + 1)), w = small ? 0.8 : 1.2;
      const cut = (c.X(-1) + c.X(0)) / 2;
      p.as("law", { from: null }).beam(cut, b.y, cut, c.base, { w: small ? 0.7 : 0.9, k: 0.34 });
      p.as("truth", { from: null }).dash(b.x, zero, cut, zero, { tone: "ice", k: 0.8, w: small ? 0.9 : 1.3, on: small ? 5 : 8, off: small ? 4 : 6 });
      p.hairline(cut, zero, b.x + b.w, zero, { k: 0.2 });
      p.as("veil", { from: null });
      const gap = small ? 2.6 : 4 * p.z, m = Math.floor((c.X(-1) - c.X(-FAR)) / gap);
      for (let i = 0; i <= m; i++) {
        const x = c.X(-FAR) + i * gap, u = (x - c.X(-FAR)) / c.step, k = Math.min(LEADS - 1, Math.floor(u)), v = mix(at(k - FAR), at(k + 1 - FAR), u - k);
        p.mark(x, zero, x, c.Y(v), 0.6 * p.z, 0.36 * Math.min(1, Math.abs(v) / 0.3), 0.05, 0, 4, 0);
      }
      p.as("first", { from: null }).path(each(LAST + EARLY + 1, (i) => [c.X(i - EARLY), c.Y(wave(i - EARLY, FIRST))]), { w, k: 0.4 });
      p.as("second", { from: null }).path(each(FAR + 10, (i) => [c.X(i - FAR), c.Y(wave(i - FAR, s.late))]), { w: w * 1.2, k: 0.72 });
      p.as("found", { from: null }).path(each(n, (i) => [c.X(i - FAR), c.Y(s.path[i])]), { tone: "amber", w: w * 0.8, k: 0.46 });
      p.as("obs", { lag: 0.4, by: "x" });
      for (let i = 0; i < n; i++) p.point(c.X(i - FAR), c.Y(s.path[i]), { tone: "amber", r: (small ? 2.1 : 3.1) * (i < LEADS ? 1.12 : 0.8), k: i < LEADS ? 0.86 : 0.5 });
      p.me(c.X(9), c.Y(wave(9, s.late)));
      p.label("law", cut + 8, c.base - 2, "the law", { quiet: true, up: true });
      const yl = c.Y(s.lead), up = s.lead >= -0.005;
      p.label("lead", c.X(-FAR) - c.step * 0.3, yl + (up ? -9 : 9), signed(s.lead, 2), { up, fig: true, tone: Math.abs(s.lead) < 0.005 ? "ice" : "amber" });
      p.label("true", b.x + (small ? 0 : c.step * 0.2), zero + (up ? 7 : -7), small ? "truth: 0" : "the truth: nothing", { tone: "ice", up: !up });
      p.label("first", small ? b.x + b.w : c.X(LAST - 1) - 10 * p.z, c.Y(wave(small ? LAST : LAST - 1, FIRST)) - 7 * p.z, small ? "wave 1" : "first wave", { align: "r", up: true });
      const end = c.Y(wave(9, s.late)), low = s.late < FIRST - 0.03, mine = zero - end < 14 * p.z ? zero + 15 * p.z : end;
      p.label("second", c.X(9) + (low ? 28 : -20) * p.z, low ? mine : end - 18 * p.z, small ? "wave 2" : "second wave", { hot: true, align: low ? "l" : "r", up: !low, mid: low });
      p.label("found", small ? c.X(9) + 28 : c.X(13), c.Y(s.path[FAR + (small ? 11 : 13)]) + (small ? 9 : 14) * p.z, small ? "regression" : "the regression", { tone: "amber", k: s.lead > 0.3 && b.w > 260 ? 1 : 0 });
      for (const h of small ? [-10, 0, 10] : [-10, -5, 0, 5, 10, 16]) p.label("t" + h, c.X(h), b.foot, h ? (h === 16 || h === -10 ? fixed(h) + (small ? "" : " years") : fixed(h)) : "0", { align: "c", k: h > -10 || up || yl + 33 * p.z < b.foot ? 1 : 0 });
    },
    touch: {
      key: "late", min: 0, max: 0.5, step: 0.02, label: "Yearly gain in the second wave", hint: "Lift the second wave",
      at: (s, b) => { const c = frame(b, DOWN, UP, FAR + LAST + 1, -FAR); return [c.X(9), c.Y(10 * s.late)]; },
      of(x, y, s, b) { const v = frame(b, DOWN, UP, FAR + LAST + 1, -FAR).V(y) / 10; return Math.abs(v - FIRST) < 0.008 ? FIRST : v; },
      text: (s) => "second wave gains " + two(s.late) + " a year, ten years before the law " + signed(s.lead, 2),
    },
  };

  const REACH = 2.9, FLOOR = -2.3, WIDE = 2.2;
  const share = (s) => fixed(100 * s.pass.n / STUDIES) + "%";
  const sensitivity = {
    id: "sensitivity", kind: "First-year effect of a law that does nothing", enter: 1300, hold: 10400, after: 1100, start: { gate: USUAL },
    drive: { gate: [[1500, WIDE], [4300, USUAL]] },
    at(s) { s.pass = survivors(s.list, s.gate); s.first = s.pass.mean[BEFORE + 1]; s.rest = survivors(s.list, USUAL).mean[BEFORE + 1]; },
    figure: (s) => ({ text: signed(s.first, 2), tone: "amber" }),
    say(s) {
      if (!s.held && s.gate < WIDE && s.gate > USUAL + 0.002) return "The test gets stricter, and the false effect grows with it.";
      if (s.held && s.first > s.rest + 0.02) return "A stricter test: " + share(s) + " of the studies pass, and the false effect grows.";
      if (s.held && s.first < s.rest - 0.02) return "A looser test: " + share(s) + " of the studies pass, and the false effect shrinks.";
      return share(s) + " of the studies look clean. They find an effect. There is none.";
    },
    note: STUDIES + " simulated studies, in staff a shop. Their groups drift apart by 0.2 a year, law or no law.",
    draw(p, s, b) {
      const n = BEFORE + AFTER + 1, c = frame(b, FLOOR, REACH, n), small = tight(b), zero = c.Y(0), cut = (c.X(BEFORE) + c.X(BEFORE + 1)) / 2, keep = (v) => clamp(c.Y(v), b.y - 2, c.base + 2);
      const lit = clamp(18 / Math.sqrt(s.pass.n + 1), 1.1, 3.6) * (small ? 0.085 : 0.1), wide = (small ? 0.5 : 0.62) * p.z;
      p.as("obs", { from: null, lag: 0.6, by: "x" });
      for (const q of s.list) {
        const on = q.worst < s.gate, k = on ? lit : 0.028;
        for (let i = 0; i < n - 1; i++) p.mark(c.X(i), keep(q.y[i]), c.X(i + 1), keep(q.y[i + 1]), wide, k, 0, 0, 0, 0);
      }
      p.as("zero", { from: null }).hairline(b.x, zero, b.x + b.w, zero, { k: 0.34 });
      p.as("law", { from: null }).beam(cut, b.y, cut, c.base, { w: small ? 0.7 : 0.9, k: 0.34 });
      const x0 = c.X(0) - c.step * 0.34, x1 = c.X(BEFORE - 1) + c.step * 0.34;
      p.as("gate", { from: null });
      for (const q of [s.gate, -s.gate]) p.beam(x0, c.Y(q), x1, c.Y(q), { w: small ? 1.2 : 1.8, k: 0.86 });
      p.as("drift", { from: null }).dash(c.X(0), c.Y(-BEFORE * DRIFT), c.X(n - 1), c.Y(AFTER * DRIFT), { tone: "ice", k: 0.62, w: small ? 0.8 : 1.1, on: small ? 5 : 8, off: small ? 4 : 7 });
      const pts = Array.from(s.pass.mean, (v, i) => [c.X(i), c.Y(v)]);
      p.as("found", { from: null }).path(pts, { tone: "amber", w: small ? 1.4 : 2.1, k: 0.9 });
      p.as("dots", { from: null });
      pts.forEach(([x, y]) => p.point(x, y, { tone: "amber", r: small ? 2.6 : 4, k: 0.95 }));
      p.me(x1, c.Y(s.gate));
      p.label("one", cut + 8, b.y, signed(s.first, 2) + (b.w < 290 ? "" : " in year one"), { fig: true, tone: "amber" });
      const broad = b.w > 690;
      if (broad || b.h > 380) p.label("thread", broad ? b.x + b.w : cut + 8, b.y + (broad ? 2 : 20), "a thread is a study", { align: broad ? "r" : "l", quiet: true });
      p.label("gate", x0, c.Y(s.gate) - 7, b.w < 290 ? "clean inside" : small ? "clean is inside" : "a clean past stays inside", { up: true, hot: true });
      p.label("law", cut + 8, c.base - 2, small ? "the law" : "the law, which does nothing", { up: true, quiet: true });
      p.label("drift", c.X(n - 1) + (small ? 6 : 10) * p.z, c.Y(AFTER * DRIFT), small ? "drift" : "the drift", { mid: true, tone: "ice" });
      for (let i = 0; i < n; i++) if (!small || i % 2 === 0) p.label("t" + i, c.X(i), b.foot, i === BEFORE ? (b.w < 760 ? "year 0" : "last year before") : signed(i - BEFORE, 0), { align: "c" });
    },
    touch: {
      key: "gate", min: 0.6, max: 2.3, step: 0.05, label: "How clean the past must look", hint: "Squeeze the gate",
      at: (s, b) => { const c = frame(b, FLOOR, REACH, BEFORE + AFTER + 1); return [c.X(BEFORE - 1) + c.step * 0.34, c.Y(s.gate)]; },
      of: (x, y, s, b) => frame(b, FLOOR, REACH, BEFORE + AFTER + 1).V(y),
      near: (x, y, s, b) => { const c = frame(b, FLOOR, REACH, BEFORE + AFTER + 1); return x < c.X(BEFORE) && Math.abs(y - c.Y(s.gate)) < 24; },
      text: (s) => share(s) + " pass, first-year effect " + signed(s.first, 2),
    },
  };

  const pure = { YEARS, WAVE, FIRST, STUDIES, DRIFT, NOISE, BEFORE, USUAL, SEED, calendar, regression, average, eventStudy, studies, survivors };
  const film = { title: "Difference in differences, by hand", poster: "staggered", make, pictures: [staggered, modern, sensitivity], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("did-hands", film);
})();
