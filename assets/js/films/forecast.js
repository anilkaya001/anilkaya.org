(() => {
  "use strict";

  const L = globalThis.Light || globalThis.__LightTest;
  const { clamp, mix, fixed, signed, rng, math } = L;
  const DAYS = 160, MORE = 100, PHI = 0.8, LAGS = 24, FAN = 24, SEED = "forecast 1";

  function memory(y, n, lags) {
    let mu = 0;
    for (let t = 0; t < n; t++) mu += y[t];
    mu /= n;
    const c = new Float64Array(lags + 1);
    for (let k = 0; k <= lags; k++) { let s = 0; for (let t = k; t < n; t++) s += (y[t] - mu) * (y[t - k] - mu); c[k] = s / n; }
    return { n, mu, c0: c[0], r: Float64Array.from(c, (v) => v / c[0]), band: 1.96 / Math.sqrt(n) };
  }
  const fit = (y, n) => { const m = memory(y, n, 1), r = m.r[1]; return { mu: m.mu, r, s: Math.sqrt(m.c0 * (1 - r * r)) }; };
  const ahead = (f, today, h) => ({ mean: f.mu + f.r ** h * (today - f.mu), sd: f.s * Math.sqrt((1 - f.r ** (2 * h)) / (1 - f.r * f.r)) });
  const lost = (m) => { for (let k = 1; k < m.r.length; k++) if (Math.abs(m.r[k]) < m.band) return k; return m.r.length; };
  const zOf = (level) => { let a = 0, b = 8; for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (2 * math.cdf(c) - 1 < level) a = c; else b = c; } return (a + b) / 2; };

  function promises(y) {
    const at = new Float64Array(MORE), sd = new Float64Array(MORE), miss = new Float64Array(MORE);
    for (let i = 0; i < MORE; i++) { const n = DAYS + i, a = ahead(fit(y, n), y[n - 1], 1); at[i] = a.mean; sd[i] = a.sd; miss[i] = y[n] - a.mean; }
    return { at, sd, miss };
  }
  const kept = (p, z) => { let n = 0; for (let i = 0; i < p.miss.length; i++) if (Math.abs(p.miss[i]) <= z * p.sd[i]) n++; return n; };

  function make(seed = SEED) {
    const g = rng(seed), y = new Float64Array(DAYS + MORE);
    y[0] = g.normal() / Math.sqrt(1 - PHI * PHI);
    for (let t = 1; t < y.length; t++) y[t] = PHI * y[t - 1] + g.normal();
    const mem = memory(y, DAYS, LAGS), f = fit(y, DAYS), p = promises(y);
    let top = 0;
    for (const v of y) top = Math.max(top, Math.abs(v));
    return { y, mem, f, p, top: top * 1.04, end: y[DAYS - 1], z95: zOf(0.95) };
  }

  const days = (n) => n + (n === 1 ? " day" : " days");
  const lagOf = (s) => clamp(Math.round(s.lag), 1, LAGS);
  const range = (s, today) => { const a = ahead(s.f, today, 1); return [a.mean - s.z95 * a.sd, a.mean + s.z95 * a.sd, a.mean]; };

  const say = {
    series: () => "Each day keeps something of the day before.",
    past(s) {
      const k = lagOf(s), r = s.mem.r[k];
      if (Math.abs(r) < s.mem.band) return "After " + days(k) + ", what is left cannot be told from noise.";
      if (r < 0) return "After " + days(k) + " a day\u2019s distance has changed its sign.";
      return fixed(r, 2) + " of a day\u2019s distance is left " + (k === 1 ? "one day" : days(k)) + " later.";
    },
    memory(s) { const k = lost(s.mem); return k > LAGS ? "After " + days(LAGS) + " the memory still stands above noise." : "After " + days(k) + " the memory cannot be told from noise."; },
    fan(s) { const [a, b] = range(s, s.today); return s.held ? "Today at " + signed(s.today, 1) + " puts tomorrow between " + signed(a, 1) + " and " + signed(b, 1) + "." : "The forecast fades to the average while the doubt opens."; },
    tomorrow(s) { const [a, b] = range(s, s.end), v = s.y[DAYS]; return "Tomorrow came at " + signed(v, 1) + ", " + (v >= a && v <= b ? "inside" : "outside") + " the 95% range."; },
    promise(s) { return "Each forecast promised " + fixed(100 * s.level, 0) + "%. Of 100, " + kept(s.p, zOf(s.level)) + " kept it."; },
  };
  const figure = {
    series: (s) => signed(s.y[Math.round((s.upto === undefined ? 1 : s.upto) * (DAYS - 1))], 1),
    past: (s) => fixed(s.mem.r[lagOf(s)], 2),
    memory: (s) => { const k = lost(s.mem); return days(Math.min(k, LAGS)); },
    fan: (s) => signed(range(s, s.today)[2], 1),
    tomorrow: (s) => signed(s.y[DAYS], 1),
    promise: (s) => kept(s.p, zOf(s.level)) + " of 100",
  };
  const note = {
    series: () => "Simulated: 0.8 of yesterday\u2019s distance from the average, plus chance.",
    past: () => "No point changed its height. Only the axis under it did.",
    memory: () => "Band: where a series without memory stays 95% of the time.",
    fan: () => "Normal shocks. The error in the estimate itself is left out.",
    tomorrow: () => "The days after it are one path, not more tests.",
    promise: () => "Each forecast saw only the days before it.",
  };

  const PURE = { id: "forecast", DAYS, MORE, LAGS, PHI, SEED, make, memory, fit, ahead, lost, zOf, promises, kept, range, say, figure, note };
  if (typeof document === "undefined") { globalThis.__FilmTest = PURE; return; }

  const levelY = (s, b, top = s.top) => (v) => b.y + b.h / 2 - v / top * (b.h / 2);
  const dayX = (b) => (t) => b.x + t / (DAYS - 1) * b.w;
  const cloudBox = (b, side) => (b.phone ? { x: b.x, y: b.y, w: b.w, h: mix(b.h, b.h * 0.42, side) } : { x: b.x, y: b.y, w: mix(b.w, b.h * 0.98, side), h: b.h });

  function series(p, s, b) {
    const X = dayX(b), Y = levelY(s, b), end = s.upto * (DAYS - 1), k = Math.floor(end), v = k < DAYS - 1 ? mix(s.y[k], s.y[k + 1], end - k) : s.y[k];
    p.as("mean").hairline(b.x, Y(s.f.mu), b.x + b.w, Y(s.f.mu));
    p.as("line").path(Array.from({ length: DAYS }, (_, t) => [X(t), Y(s.y[t])]), { upto: s.upto, k: 0.5, w: b.phone ? 0.8 : 1 });
    p.as("days");
    for (let t = 0; t < DAYS; t++) p.point(X(t), Y(s.y[t]), { r: b.phone ? 1.1 : 1.7, core: t <= end ? 1.1 : 0, glow: t <= end ? 0.05 : 0 });
    p.me(X(end), Y(v));
    p.label("a", b.x, b.foot, "day 1").label("b", b.x + b.w, b.foot, "day " + DAYS + ", today", { align: "r" }).label("mean", b.x + b.w, Y(s.f.mu) - 6, "average", { align: "r", up: true, quiet: true });
  }

  function cloud(p, s, b, side) {
    const c = cloudBox(b, side), Y = levelY(s, c), X = (v) => c.x + c.w / 2 + v / s.top * (c.w / 2), k = Math.min(LAGS, Math.floor(s.lag)), fr = Math.min(1, s.lag - k), mu = s.f.mu, r = s.mem.r[lagOf(s)];
    p.as("mean").hairline(c.x, Y(mu), c.x + c.w, Y(mu)).hairline(X(mu), c.y, X(mu), c.y + c.h);
    p.as("days", { lag: 0.5, by: "x" });
    for (let t = 0; t < DAYS; t++) {
      const on = t > k, x = on ? mix(s.y[t - k], s.y[Math.max(0, t - k - 1)], fr) : mu;
      p.point(X(x), Y(s.y[t]), { r: b.phone ? 1.5 : 2.2, core: on ? 0.95 : 0, glow: on ? 0.1 : 0 });
    }
    const reach = s.top * 0.92, cut = Math.min(reach, r ? (s.top * 0.98 - Math.abs(mu)) / Math.abs(r) : reach), n = DAYS - 1;
    p.as("fit", { from: "line" }).path(Array.from({ length: n + 1 }, (_, i) => { const v = mu - cut + 2 * cut * i / n; return [X(v), Y(mu + r * (v - mu))]; }), { tone: "ice", k: 0.62, w: b.phone ? 0.9 : 1.2 });
    const e = DAYS - 1;
    return { c, X, Y, at: [X(mix(s.y[e - k], s.y[e - k - 1], fr)), Y(s.y[e])] };
  }

  function past(p, s, b) {
    const q = cloud(p, s, b, 0), k = lagOf(s);
    p.me(q.at[0], q.at[1]);
    p.label("x", q.c.x + q.c.w, b.foot, k === 1 ? "the day before" : k + " days before", { align: "r" }).label("y", q.c.x, q.c.y, "each day", { quiet: false });
  }

  const barBox = (b) => (b.phone ? { x: b.x, y: b.y + b.h * 0.48, w: b.w, h: b.h * 0.52 } : { x: b.x + b.h * 0.98 + b.w * 0.05, y: b.y, w: b.w * 0.95 - b.h * 0.98, h: b.h });
  const LOW = 0.36;

  function bars(s, b) {
    const q = barBox(b), base = q.y + q.h / (1 + LOW), X = (k) => q.x + (k - 0.5) / LAGS * q.w, Y = (r) => base - r * q.h / (1 + LOW);
    return { q, base, X, Y };
  }

  function memoryArt(p, s, b) {
    const { q, base, X, Y } = bars(s, b), gone = Math.min(LAGS, lost(s.mem)), wide = q.w / LAGS * 0.2;
    cloud(p, s, b, s.side);
    p.as("axis").hairline(q.x, base, q.x + q.w, base);
    p.as("noise").dash(q.x, Y(s.mem.band), q.x + q.w, Y(s.mem.band), { k: 0.22, w: 0.5 }).dash(q.x, Y(-s.mem.band), q.x + q.w, Y(-s.mem.band), { k: 0.22, w: 0.5 });
    p.as("bars", { from: null });
    for (let k = 1; k <= LAGS; k++) {
      const r = s.mem.r[k], up = clamp(s.lag - k + 1, 0, 1), over = Math.abs(r) >= s.mem.band && k < gone;
      p.beam(X(k), base, X(k), mix(base, Y(r), up), { w: Math.max(1.4, wide), core: up ? (over ? 1.05 : 0.28) : 0, glow: up ? (over ? 0.3 * Math.abs(r) + 0.04 : 0) : 0, heat: over ? 0.4 : 0 });
    }
    p.as("curve", { from: null }).path(Array.from({ length: LAGS }, (_, i) => [X(i + 1), Y(s.f.r ** (i + 1))]), { tone: "ice", k: 0.55, w: b.phone ? 0.8 : 1.1, upto: clamp((s.lag - 1) / (LAGS - 1), 0.001, 1) });
    const m = Math.min(s.lag, gone), i = Math.floor(m), r = mix(s.mem.r[i], s.mem.r[Math.min(LAGS, i + 1)], m - i);
    p.me(X(m), Y(r) - (b.phone ? 5 : 7));
    p.label("l1", X(1), b.foot, "1 day", { align: "c" });
    for (const k of [6, 12, 18, 24]) p.label("l" + k, X(k), b.foot, String(k), { align: "c", hot: false });
    p.label("noise", q.x + q.w, Y(s.mem.band) - 5, "noise reaches here", { align: "r", up: true, quiet: true });
    p.label("curve", X(4) + 8, Y(s.f.r ** 4) - 4, fixed(s.f.r, 2) + " to the power of the days", { tone: "ice", up: true, k: clamp((s.lag - 8) / 6, 0, 1) });
  }

  function fanBox(b) {
    const back = b.phone ? 20 : 34, pitch = b.w / (back + FAN), x0 = b.x + back * pitch;
    return { back, pitch, x0, X: (t) => x0 + (t - DAYS + 1) * pitch };
  }

  function fanArt(p, s, b, today, seen) {
    const { back, pitch, x0, X } = fanBox(b), Y = levelY(s, b), f = s.f, first = DAYS - 1 - back, val = (t) => (t === DAYS - 1 ? today : s.y[t]);
    p.as("mean").hairline(b.x, Y(f.mu), b.x + b.w, Y(f.mu));
    p.as("days");
    for (let t = 0; t < DAYS; t++) p.point(X(Math.max(first - 2, t)), Y(val(t)), { r: b.phone ? 1.3 : 1.9, core: t >= first ? 1.1 : 0, glow: t >= first ? 0.05 : 0 });
    p.as("past", { from: "fit" }).path(Array.from({ length: back + 1 }, (_, i) => [X(first + i), Y(val(first + i))]), { k: 0.5, w: b.phone ? 0.8 : 1 });
    const gap = b.phone ? 3.6 : 5.4, cols = Math.floor(FAN * pitch / gap), rows = b.phone ? 22 : 26, one = ahead(f, today, 1).sd;
    p.as("fan", { from: null, lag: 0.7, by: "x" });
    for (let i = 1; i <= cols; i++) {
      const x = x0 + i * gap, h = i * gap / pitch, a = ahead(f, today, h), lit = clamp(s.open * (cols + 12) - i, 0, 12) / 12;
      if (!lit) continue;
      for (let j = 0; j < rows; j++) {
        const z0 = -2.9 + 5.8 * j / rows, z1 = z0 + 5.8 / rows, z = (z0 + z1) / 2, d = Math.exp(-0.5 * z * z) * Math.min(1.25, one / a.sd);
        p.mark(x, Y(a.mean + z0 * a.sd), x, Y(a.mean + z1 * a.sd), b.phone ? 0.75 : 0.9, 0.62 * d * lit, 0.035 * d * lit, 0, 1, 0);
      }
    }
    const curve = Array.from({ length: LAGS }, (_, i) => [X(DAYS - 1 + (i + 1) * FAN / LAGS), Y(ahead(f, today, (i + 1) * FAN / LAGS).mean)]);
    p.as("curve").path([[x0, Y(today)], ...curve], { tone: "ice", k: 0.72 * s.open, w: b.phone ? 0.9 : 1.2 });
    p.as("edge", { from: null });
    for (const q of [-1, 1]) p.path(Array.from({ length: 49 }, (_, i) => { const h = i * FAN / 48, a = ahead(f, today, h); return [X(DAYS - 1 + h), Y(a.mean + q * s.z95 * a.sd)]; }), { tone: "ice", core: 0.34 * s.open, glow: 0, heat: 0, w: 0.5 });
    p.label("mean", b.x, Y(f.mu) + 5, "average", { quiet: true });
    p.label("now", x0, b.foot, "today", { align: "c", hot: true }).label("then", b.x + b.w, b.foot, FAN + " days on", { align: "r" });
    if (!seen) { const a = ahead(f, today, FAN); p.label("p95", b.x + b.w, Y(a.mean + s.z95 * a.sd) - 5, "95%", { align: "r", up: true, tone: "ice", k: s.open }); }
    return { X, Y, x0, pitch };
  }

  function fan(p, s, b) { const q = fanArt(p, s, b, s.today, false); p.me(q.x0, q.Y(s.today)); }

  function tomorrow(p, s, b) {
    const { X, Y } = fanArt(p, s, b, s.end, true), T = DAYS - 1, [lo, hi] = range(s, s.end), g = clamp(s.gate, 0, 1), k = Math.floor(s.day), v = mix(s.y[T + k], s.y[Math.min(T + FAN, T + k + 1)], s.day - k), tick = b.phone ? 4 : 7;
    p.as("gate", { from: "edge" }).beam(X(T + 1), Y(lo), X(T + 1), mix(Y(lo), Y(hi), g), { tone: "ice", k: 0.8 * g, w: b.phone ? 1 : 1.4 });
    for (const q of [lo, hi]) p.beam(X(T + 1) - tick, Y(q), X(T + 1) + tick, Y(q), { tone: "ice", k: 0.7 * g, w: 0.8 });
    p.as("came", { from: null }).path(Array.from({ length: FAN }, (_, i) => [X(T + i), Y(s.y[T + i])]), { upto: s.day / (FAN - 1), k: 0.55, w: b.phone ? 0.9 : 1.1 });
    p.as("arrived", { from: null });
    for (let i = 1; i <= k; i++) p.point(X(T + i), Y(s.y[T + i]), { r: b.phone ? 1.3 : 1.9, core: 1.1, glow: 0.05 });
    p.me(X(T + s.day), Y(v));
    p.label("hi", X(T + 1) + tick + 5, Y(hi) - 4, signed(hi, 1), { tone: "ice", up: true, k: g }).label("lo", X(T + 1) + tick + 5, Y(lo) + 2, signed(lo, 1), { tone: "ice", k: g });
  }

  function promise(p, s, b) {
    const z = zOf(s.level), n = MORE, X = (i) => b.x + (i + 0.5) / n * b.w, most = Math.max(...s.p.sd), top = mix(s.top, 3.1 * most, s.flat), Y = levelY(s, b, top), wide = clamp(b.w / n * 0.24, 0.7, 3), mid = (i) => s.p.at[i] * (1 - s.flat);
    p.as("mean").hairline(b.x, Y(0), b.x + b.w, Y(0));
    p.as("bars", { from: "fan", lag: 0.5, by: "x" });
    for (let i = 0; i < n; i++) { const out = Math.abs(s.p.miss[i]) > z * s.p.sd[i], r = z * s.p.sd[i]; p.beam(X(i), Y(mid(i) - r), X(i), Y(mid(i) + r), { tone: "ice", w: wide, core: out ? 0.5 : 0.24, glow: out ? 0.12 : 0.03, heat: 0 }); }
    p.as("days", { lag: 0.5, by: "x" });
    for (let i = 0; i < DAYS; i++) {
      if (i >= n) { p.point(b.x - 4, Y(0), { core: 0, glow: 0 }); continue; }
      const out = Math.abs(s.p.miss[i]) > z * s.p.sd[i];
      p.point(X(i), Y(mid(i) + s.p.miss[i]), { tone: out ? "amber" : "white", r: b.phone ? (out ? 2.2 : 1.3) : out ? 3.4 : 2.1, core: out ? 2.6 : 0.95, glow: out ? 2.4 : 0.05, heat: out ? 0.9 : 0.2 });
    }
    p.me(X(0), Y(mid(0) + s.p.miss[0]));
    const r = z * s.p.sd[n - 1];
    p.label("a", b.x, b.foot, "first forecast").label("b", b.x + b.w, b.foot, "hundredth", { align: "r" });
    p.label("top", b.x + b.w, Y(mid(n - 1) + r) - 6, fixed(100 * s.level, 0) + "% range", { align: "r", up: true, tone: "ice", k: s.flat });
  }

  L.film("forecast", {
    title: "Forecasting", make, poster: "fan",
    pictures: [
      { id: "series", kind: DAYS + " days", figure: figure.series, say: say.series, note: note.series, after: 2500, drive: { upto: [[0, 0], [150, 0], [2700, 1, "line"]] }, draw: series, hold: 6400, enter: 700 },
      { id: "past", kind: "What yesterday says", figure: figure.past, say: say.past, note: note.past, start: { lag: 1 }, enter: 1500, hold: 8600, draw: past, after: 1300,
        touch: { key: "lag", min: 1, max: LAGS, step: 1, label: "Days back", hint: "Slide further back", at: (s, b) => [b.x + (s.lag - 1) / (LAGS - 1) * b.w, b.foot - 14], of: (x, y, s, b) => 1 + clamp((x - b.x) / b.w, 0, 1) * (LAGS - 1), text: (s) => days(lagOf(s)) + " back, " + figure.past(s) } },
      { id: "memory", kind: "Memory, day by day", figure: figure.memory, say: say.memory, note: note.memory, drive: { side: [[0, 1], [10, 1]], lag: [[0, 1], [1300, 1], [4700, LAGS, "line"]] }, enter: 1200, after: 4600, hold: 9200, draw: memoryArt },
      { id: "fan", kind: "Tomorrow, before it comes", figure: figure.fan, say: say.fan, note: note.fan, drive: { open: [[0, 0], [500, 0], [2300, 1]] }, at: (s) => { if (s.today === undefined) s.today = s.end; }, enter: 1200, after: 1800, hold: 9000, draw: fan,
        touch: { key: "today", min: -5, max: 5, step: 0.1, back: true, label: "Today\u2019s value", hint: "Lift today", at: (s, b) => [fanBox(b).x0, levelY(s, b)(s.today)], of: (x, y, s, b) => -(y - b.y - b.h / 2) / (b.h / 2) * s.top, text: (s) => signed(s.today, 1) + ", tomorrow " + figure.fan(s) } },
      { id: "tomorrow", kind: "Tomorrow", figure: figure.tomorrow, say: say.tomorrow, note: note.tomorrow, start: { open: 1 }, drive: { gate: [[0, 0], [700, 1]], day: [[0, 0], [900, 0], [1700, 1], [3000, 1], [7400, FAN - 1, "line"]] }, enter: 500, after: 1700, hold: 8600, draw: tomorrow },
      { id: "promise", kind: "A hundred forecasts, one day ahead", figure: figure.promise, say: say.promise, note: note.promise, start: { level: 0.95 }, drive: { flat: [[0, 0], [2200, 0], [3500, 1]] }, enter: 1500, after: 3200, hold: 9600, draw: promise,
        touch: { key: "level", min: 0.2, max: 0.99, step: 0.01, label: "The level promised", hint: "Promise less, or more", at: (s, b) => [b.x + b.w - (b.phone ? 2 : 6), levelY(s, b, 3.1 * Math.max(...s.p.sd))(zOf(s.level) * s.p.sd[MORE - 1])], of: (x, y, s, b) => { const z = Math.max(0, (b.y + b.h / 2 - y) / (b.h / 2) * 3.1 * Math.max(...s.p.sd) / s.p.sd[MORE - 1]); return 2 * math.cdf(z) - 1; }, text: (s) => figure.promise(s) + " kept at " + fixed(100 * s.level, 0) + "%" } },
    ],
  });
})();
