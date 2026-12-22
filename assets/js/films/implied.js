(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, signed, math } = L, { abs, exp, floor, hypot, log, max, min, round, sqrt } = Math;
  const { pdf } = math, NODES = 651, FINE = 0.02, FAR = 6.5;
  let heights = null, slopes = null;
  function cdf(x) {
    if (!heights) [heights, slopes] = [math.cdf, pdf].map((f) => Float64Array.from({ length: NODES }, (_, i) => f(i * FINE - FAR)));
    const u = min(max((x + FAR) / FINE, 0), NODES - 1 - 1e-9), i = floor(u), t = u - i;
    return heights[i] + t * t * (3 - 2 * t) * (heights[i + 1] - heights[i]) + FINE * t * (1 - t) * ((1 - t) * slopes[i] - t * slopes[i + 1]);
  }
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const thin = (b) => (b.small ? 0.8 : 1), caught = (off, to, v) => (abs(off) < 4 ? to : v);

  const QUIET = 0.14, FALL = -0.1, WIDE = 0.06, LOSS = 1 - exp(FALL + WIDE * WIDE / 2), LEVEL = 90, TRUE_FALLS = 0.25;
  const KINDS = 16, LO = 34, STEP = 0.25, CELLS = 540;
  const middle = (n) => log(100) + LOSS - QUIET * QUIET / 2 + n * FALL, spread = (n) => hypot(QUIET, sqrt(n) * WIDE);
  function poisson(rate) {
    const w = new Float64Array(KINDS);
    w[0] = exp(-rate);
    for (let n = 1; n < KINDS; n++) w[n] = w[n - 1] * rate / n;
    return w;
  }
  function below(level, falls) {
    const w = poisson(falls);
    let s = 0;
    for (let n = 0; n < KINDS; n++) s += w[n] * cdf((log(level) - middle(n)) / spread(n));
    return s;
  }
  function years() {
    const share = [], high = [];
    for (let n = 0; n < KINDS; n++) {
      const m = middle(n), s = spread(n);
      share.push(Float64Array.from({ length: CELLS + 1 }, (_, i) => cdf((log(LO + i * STEP) - m) / s)));
      high.push(Float64Array.from({ length: CELLS + 1 }, (_, i) => { const x = LO + i * STEP; return pdf((log(x) - m) / s) / (s * x); }));
    }
    return { share, high };
  }
  function law(kinds, falls) {
    const w = poisson(falls), share = new Float64Array(CELLS + 1), high = new Float64Array(CELLS + 1), at = new Float64Array(100);
    for (let n = 0; n < KINDS; n++) for (let i = 0; i <= CELLS; i++) { share[i] += w[n] * kinds.share[n][i]; high[i] += w[n] * kinds.high[n][i]; }
    for (let k = 0, i = 1; k < 100; k++) {
      const want = (k + 0.5) / 100;
      while (i < CELLS && share[i] < want) i++;
      at[k] = LO + (i - 1 + (want - share[i - 1]) / (share[i] - share[i - 1])) * STEP;
    }
    return { share, high, at };
  }
  const heightOf = (one, x) => { const u = clamp((x - LO) / STEP, 0, CELLS - 1e-9), i = floor(u); return mix(one.high[i], one.high[i + 1], u - i); };
  const TENTH = 10;
  function fearAt(s, x) {
    let a = 1, b = 8;
    for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (below(x, m * TRUE_FALLS) < (TENTH - 0.5) / 100) a = m; else b = m; }
    return (a + b) / 2;
  }

  const SEEN = [44, 158], golden = (i) => 0.05 + 0.92 * ((i * 0.6180339887 + 0.31) % 1);
  function mirror(b, s) {
    const X = (v) => b.x + (v - SEEN[0]) / (SEEN[1] - SEEN[0]) * b.w, ground = b.y + b.h * 0.5, unit = b.h * 0.47 / s.tall;
    return { X, V: (x) => SEEN[0] + (x - b.x) / b.w * (SEEN[1] - SEEN[0]), ground, unit };
  }
  const fear = {
    id: "fear", enter: 900, hold: 12500, after: 500, start: {},
    drive: { world: [[100, 0], [1700, 1]], glass: [[3300, 0], [4700, 1]], fear: [[6300, 1], [9000, 4]] },
    at(s) {
      s.priced = below(LEVEL, s.fear * TRUE_FALLS);
      s.today = 100 * exp(LOSS * (1 - s.fear / 4));
      s.q = law(s.kinds, s.fear * TRUE_FALLS);
    },
    kind: (s) => (s.glass > 0.5 || s.held ? "A ticket: one dollar if the fund ends below 90" : "A hundred years of one fund"),
    figure: (s) => (s.glass > 0.5 || s.held ? fixed(100 * s.priced) + " cents" : fixed(100 * s.happens) + " of 100"),
    say(s) {
      const n = fixed(100 * s.happens);
      if (!s.held && s.glass <= 0.5) return `In ${n} years of 100 it ends below 90.`;
      if (s.fear < 1.05) return `Without fear a ticket costs its chance: ${n} cents.`;
      return s.held ? `It pays in ${n} years of 100, and costs ${fixed(100 * s.priced)} cents.` : `It pays in ${n} years of 100, and nobody is wrong.`;
    },
    note(s) {
      if (!s.held && s.glass <= 0.5) return "An invented fund. Once in four years it falls by a tenth.";
      if (s.fear < 1.05) return "The price is a true reflection of the world.";
      return `The world stays as it is. A dollar after a fall is worth ${fixed(s.fear, 1).replace(".0", "")} ordinary ones.`;
    },
    draw(p, s, b) {
      const { X, ground, unit } = mirror(b, s), r = b.small ? 2.5 : 4.2, line = X(LEVEL), n = b.small ? 110 : 200;
      const hill = (one, way, grown) => each(n + 1, (i) => { const v = mix(SEEN[0], SEEN[1], i / n); return [X(v), ground + way * unit * heightOf(one, v) * grown]; });
      p.as("ground", { from: null }).hairline(b.x, ground, b.x + b.w, ground, { k: 0.3 });
      p.as("years", { from: null, lag: 0.7, by: "x" });
      for (let i = 0; i < 100; i++) {
        const x = s.p.at[i], hot = x < LEVEL;
        p.point(X(x), ground - unit * heightOf(s.p, x) * golden(i) * s.world, { r, core: hot ? 2.6 : 0.5, glow: hot ? 1.3 : 0.05, heat: hot ? 0.8 : 0 });
      }
      p.as("cents", { from: "years" });
      for (let i = 0; i < 100; i++) {
        const x = s.q.at[i], hot = x < LEVEL, k = s.glass;
        p.point(X(x), ground + unit * heightOf(s.q, x) * golden(i), { r, tone: "ice", core: k * (hot ? 2.6 : 0.5), glow: k * (hot ? 1.3 : 0.05), heat: hot ? 0.6 : 0 });
      }
      p.as("world", { from: null }).path(hill(s.p, -1, s.world), { k: 0.5, w: thin(b) });
      p.as("price", { from: null }).path(hill(s.q, 1, 1), { tone: "ice", core: 0.9 * s.glass, glow: 0.12 * s.glass, w: thin(b) });
      p.as("line", { from: null }).beam(line, b.y, line, b.y + b.h, { core: 0.5, glow: 0, w: 0.6 });
      const at = this.touch.at(s, b);
      if (s.glass > 0.5) p.me(...at); else p.me(X(s.p.at[13]), ground - unit * heightOf(s.p, s.p.at[13]) * golden(13) * s.world);
      const side = line - (b.small ? 8 : 14);
      p.label("happens", side, b.y + (b.small ? 2 : 10), fixed(100 * s.happens) + " years", { align: "r", fig: true });
      p.label("priced", side, b.y + b.h - (b.small || b.h < 200 ? 18 : 30), fixed(100 * s.priced) + " cents", { align: "r", fig: true, tone: "ice", k: s.glass });
      p.label("world", b.x + b.w, b.y + (b.small ? 2 : 10), "what happens", { align: "r" });
      p.label("price", b.x + b.w, b.y + b.h - (b.small || b.h < 200 ? 18 : 30), "what is paid", { align: "r", tone: "ice", k: s.glass });
      for (const v of [60, 90, 120, 150]) p.label("x" + v, X(v), b.foot, String(v), { align: "c", hot: v === LEVEL });
    },
    touch: {
      key: "fear", min: 1, max: 8, step: 0.25, after: 9100, label: "Fear", hint: "Pull the reflection toward the fear",
      at(s, b) { const { X, ground, unit } = mirror(b, s), x = s.q.at[TENTH - 1]; return [X(x), ground + unit * heightOf(s.q, x) * golden(TENTH - 1)]; },
      of: (x, y, s, b) => fearAt(s, mirror(b, s).V(x)),
      text: (s) => "fear " + fixed(s.fear, 2) + ", the ticket costs " + fixed(100 * s.priced) + " cents",
    },
  };

  const SHARE = 100, INTEREST = 0.04, QUARTER = 0.25, WIDTH = hypot(0.32 * sqrt(QUARTER), WIDE), D = exp(-INTEREST * QUARTER), STRIKES = each(9, (i) => 80 + 5 * i);
  const forward = (rent) => SHARE * exp((INTEREST - rent) * QUARTER);
  const rentOf = (f) => INTEREST - log(f / SHARE) / QUARTER;
  function black(f, strike, side) { const d = log(f / strike) / WIDTH + WIDTH / 2; return D * side * (f * cdf(side * d) - strike * cdf(side * (d - WIDTH))); }
  const cross = (b) => ({ X: (k) => b.x + (k - 78) / 44 * b.w, K: (x) => 78 + (x - b.x) / b.w * 44, zero: b.y + b.h * 0.5, unit: b.h * 0.5 / 26 });
  const line = {
    id: "line", enter: 1000, hold: 11500, after: 500, start: {},
    drive: { up: [[100, 0], [1500, 1]], less: [[2500, 0], [4300, 1]], pair: [[5200, 0], [6000, 1]], rent: [[6600, 0], [8600, 0.12]] },
    at(s) {
      s.f = forward(s.rent); s.call = black(s.f, SHARE, 1); s.put = black(s.f, SHARE, -1);
      s.missing = SHARE * (1 - exp(-s.rent * QUARTER));
    },
    kind: "A call and a put on one share, both at 100",
    figure: (s) => (s.pair > 0.5 || s.held ? { text: "$" + fixed(s.missing, 2) + " rent", tone: s.missing > 0.005 ? "amber" : "" } : "$" + fixed(s.call, 2)),
    say(s) {
      if (!s.held && s.less < 0.5) return `The call costs ${fixed(s.call, 2)}, the put ${fixed(s.put, 2)}.`;
      if (!s.held && s.pair < 0.5) return "Call less put, strike by strike: a straight line.";
      if (s.missing < 0.005) return "No rent: the call costs a dollar more, and that is interest.";
      if (abs(s.call - s.put) < 0.02) return "Call and put cost the same. Rent and interest cancel.";
      if (!s.held) return "The put costs more than the call, and nobody expects a fall.";
      return `Call ${fixed(s.call, 2)}, put ${fixed(s.put, 2)}: the gap is ${s.put > s.call ? "rent, less a dollar of interest" : "a dollar of interest, less rent"}.`;
    },
    note(s) {
      if (!s.held && s.pair < 0.5) return "Nine strikes, three months to run, all on one invented share.";
      return `To borrow the share costs ${fixed(100 * s.rent, 1).replace(".0", "")}% a year. The forward is a bill, not a forecast.`;
    },
    draw(p, s, b) {
      const { X, zero, unit } = cross(b), r = b.small ? 2.4 : 4, C = (k) => black(s.f, k, 1), P = (k) => black(s.f, k, -1), Y = (v) => zero - v * unit, n = 60, at = (i) => 78 + 44 * i / n;
      const straight = (k) => D * (s.f - k), plain = (k) => SHARE - D * k, seen = clamp(4 * s.less - 3, 0, 1), gap = b.small ? 8 : 14;
      p.as("ground", { from: null }).hairline(b.x, zero, b.x + b.w, zero, { k: 0.34 });
      p.as("ladder", { from: null });
      for (const k of STRIKES) p.beam(X(k), Y(-P(k) * s.up), X(k), Y(C(k) * s.up), { w: b.small ? 1.4 : 2.4, core: 0.26, glow: 0.03 });
      p.as("world", { from: null }).path(each(n + 1, (i) => [X(at(i)), Y(C(at(i)) * s.up)]), { k: 0.3, w: thin(b) }).path(each(n + 1, (i) => [X(at(i)), Y(-P(at(i)) * s.up)]), { k: 0.3, w: thin(b) });
      p.as("years", { lag: 0.4, by: "x" });
      for (const k of STRIKES) p.point(X(k), Y(C(k) * s.up), { r, core: 1.5, glow: 0.5 });
      for (const k of STRIKES) p.point(X(k), Y(-P(k) * s.up), { r, core: 1.5, glow: 0.5 });
      p.as("missing", { from: null });
      for (const k of STRIKES) p.beam(X(k), Y(plain(k)), X(k), Y(straight(k)), { tone: "amber", w: (k === SHARE ? 1.6 : 1) * (b.small ? 2.4 : 4), core: s.pair * (k === SHARE ? 1.7 : 0.75), glow: s.pair * (k === SHARE ? 0.6 : 0.2), heat: 0.15 });
      p.as("plain", { from: null }).dash(X(78), Y(plain(78)), X(122), Y(plain(122)), { tone: "ice", core: 0.55 * s.pair, glow: 0, w: 0.7 });
      p.as("price", {}).beam(X(78), Y(straight(78)), X(122), Y(straight(122)), { tone: "ice", w: 1.2 * thin(b), core: 0.9 * seen, glow: 0.2 * seen });
      p.as("cents", { lag: 0.4, by: "x" });
      for (const k of STRIKES) p.point(X(k), Y(C(k) - s.less * P(k)), { r: r * 1.1, tone: "ice", core: 2.2 * min(1, 3 * s.less), glow: 0.9 * min(1, 3 * s.less), heat: 0.3 });
      p.as("mark", { from: null }).hairline(X(s.f), zero, X(s.f), b.y + b.h, { tone: "ice", k: 0.4 * seen });
      p.me(X(s.f), mix(Y(C(s.f) * s.up), zero, s.less));
      p.label("calls", X(113), Y(C(113) * s.up) - (b.small ? 7 : 12), "calls", { align: "c", up: true });
      p.label("puts", X(87), Y(-P(87) * s.up) + (b.small ? 7 : 12), "puts", { align: "c" });
      p.label("missing", X(s.f) + gap, b.y + b.h - (b.small ? 18 : 28), "rent " + fixed(s.missing, 2), { tone: "amber", fig: true, k: s.pair });
      p.label("plain", X(82), Y(plain(82)) - 4, "without rent", { up: true, tone: "ice", k: s.pair });
      p.label("forward", X(s.f) - gap, b.y + b.h - (b.small ? 18 : 28), "forward " + fixed(s.f, 2), { align: "r", tone: "ice", fig: true, k: seen });
      for (const k of [80, 90, 100, 110, 120]) p.label("k" + k, X(k), b.foot, String(k), { align: "c", hot: k === SHARE });
    },
    touch: {
      key: "rent", min: 0, max: 0.24, step: 0.0025, after: 8800, label: "Rent of the share", hint: "Pull the forward: raise the rent",
      at: (s, b) => { const { X, zero } = cross(b); return [X(s.f), zero]; },
      of: (x, y, s, b) => caught(x - cross(b).X(SHARE), INTEREST, rentOf(cross(b).K(x))),
      text: (s) => "rent " + fixed(100 * s.rent, 1) + "% a year, the forward is " + fixed(s.f, 2),
    },
  };

  const BID = [0.05, 0.15, 0.2, 0.4, 0.65, 1, 1.55, 2.3, 3.35, 2.2, 1.4, 0.8, 0.45, 0.2, 0.1], ASK = [0.15, 0.2, 0.3, 0.5, 0.75, 1.15, 1.7, 2.5, 3.55, 2.35, 1.5, 0.9, 0.55, 0.3, 0.15];
  const AT = BID.map((_, i) => 80 + 2.5 * i), LOGS = AT.map((k) => log(k / 100)), PUSHED = 4;
  const sold = (vol, k) => { const side = k < 100 ? -1 : 1, d = log(100 / k) / vol + vol / 2; return side * (100 * cdf(side * d) - k * cdf(side * (d - vol))); };
  function volOf(price, k) { let a = 1e-3, b = 1; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (sold(m, k) < price) a = m; else b = m; } return (a + b) / 2; }
  function fair(k) {
    const w = poisson(QUARTER);
    let call = 0;
    for (let n = 0; n < KINDS; n++) { const f = 100 * exp(LOSS * QUARTER + n * (FALL + WIDE * WIDE / 2)), v = hypot(QUIET * sqrt(QUARTER), sqrt(n) * WIDE), d = log(f / k) / v + v / 2; call += w[n] * (f * cdf(d) - k * cdf(d - v)); }
    return k < 100 ? call - 100 + k : call;
  }
  function spline(y) {
    const n = y.length, h = LOGS[1] - LOGS[0], m = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) {
      const a = LOGS[i] - LOGS[i - 1], e = LOGS[i + 1] - LOGS[i], q = 2 * (a + e) - a * c[i - 1];
      c[i] = e / q; d[i] = (6 * ((y[i + 1] - y[i]) / e - (y[i] - y[i - 1]) / a) - a * d[i - 1]) / q;
    }
    for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
    return (x) => {
      let i = 0;
      while (i < n - 2 && x > LOGS[i + 1]) i++;
      const e = LOGS[i + 1] - LOGS[i], u = x - LOGS[i], v = LOGS[i + 1] - x, p = y[i] / e - m[i] * e / 6, q = y[i + 1] / e - m[i + 1] * e / 6;
      return [(m[i] * v ** 3 + m[i + 1] * u ** 3) / (6 * e) + p * v + q * u, (m[i + 1] * u * u - m[i] * v * v) / (2 * e) - p + q, (m[i] * v + m[i + 1] * u) / e];
    };
  }
  function chance(curve, k) {
    const x = log(k / 100), [w, w1, w2] = curve(x), root = sqrt(w), g = (1 - x * w1 / (2 * w)) ** 2 - w1 * w1 / 4 * (1 / w + 0.25) + w2 / 2;
    return g * pdf(x / root + root / 2) / (root * k);
  }
  const curveAt = (d, cents) => spline(d.vols.map((v, i) => (i === PUSHED ? volOf(d.fair[i] + cents / 100, AT[i]) : v) ** 2));
  function centsOf(d, wanted) { let a = -3, b = 5; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (chance(curveAt(d, m), AT[PUSHED]) > wanted) a = m; else b = m; } return (a + b) / 2; }
  const TOPS = 0.075;
  function twin(b) {
    const mid = b.y + b.h * 0.42, low = b.y + b.h, UNDER = b.h < 240 ? -0.032 : -0.026, X = (k) => b.x + (k - 78.5) / 38 * b.w;
    return { X, V: (v) => mid - (b.small ? 8 : 14) - (v - 0.145) / (0.245 - 0.145) * (b.h * 0.42 - (b.small ? 8 : 14)), Q: (q) => low - (q - UNDER) / (TOPS - UNDER) * (low - mid), q: (y) => UNDER + (low - y) / (low - mid) * (TOPS - UNDER) };
  }
  const wiggle = {
    id: "wiggle", enter: 1000, hold: 12000, after: 500, start: {},
    drive: { quotes: [[100, 0], [1300, 1]], through: [[1600, 0], [3200, 1]], law: [[3600, 0], [5000, 1]], cents: [[6400, 0], [9000, 4]] },
    at(s) { s.curve = curveAt(s, s.cents); s.q = chance(s.curve, AT[PUSHED]); },
    kind: (s) => (s.law > 0.5 || s.held ? "The chance of the dollar around 90" : "Fifteen prices, each with bid and ask"),
    figure: (s) => (s.law > 0.5 || s.held ? { text: fixed(100 * s.q, 1) + "%", tone: s.q < 0 ? "amber" : "" } : "15 bars"),
    say(s) {
      if (!s.held && s.law < 0.5) return s.through < 0.5 ? "A bar is where buyers and sellers stand." : "One smooth curve passes through every bar.";
      if (abs(s.q) < 0.0005) return "Here the chance is gone, and the curve still looks perfect.";
      return s.q < 0 ? "The curve passes every bar and promises less than nothing." : "Bend the curve twice and you read every chance.";
    },
    note(s) {
      if (!s.held && s.law < 0.5) return "An invented fund, three months to run, strikes from 80 to 115.";
      const c = fixed(abs(s.cents), 1).replace(".0", "");
      return abs(s.cents) < 0.05 ? "Every price here is fair." : `One price of the fifteen moved by ${c} cent${c === "1" ? "" : "s"}, inside its bar.`;
    },
    draw(p, s, b) {
      const { X, V, Q } = twin(b), r = b.small ? 2.2 : 3.6, n = b.small ? 90 : 150, at = (i) => 80 + 35 * i / n, year = 1 / sqrt(QUARTER), vol = (k) => sqrt(s.curve(log(k / 100))[0]) * year;
      p.as("years", { lag: 0.4, by: "x" });
      for (let i = 0; i < AT.length; i++) p.beam(X(AT[i]), V(mix(s.vols[i], s.lows[i], s.quotes) * year), X(AT[i]), V(mix(s.vols[i], s.highs[i], s.quotes) * year), { w: b.small ? 2.6 : 5, core: i === PUSHED ? 0.95 : 0.42, glow: i === PUSHED ? 0.16 : 0.04 });
      p.as("price", { from: null }).path(each(n + 1, (i) => [X(at(i)), V(vol(at(i)))]), { upto: s.through, tone: "ice", core: 0.95, glow: 0.14, w: thin(b) });
      p.as("cents", { lag: 0.4, by: "x" });
      for (let i = 0; i < AT.length; i++) p.point(X(AT[i]), V(vol(AT[i])), { r, tone: "ice", core: 1.6 * s.through, glow: 0.5 * s.through, heat: 0.2 });
      p.as("ground", { from: null }).hairline(b.x, Q(0), b.x + b.w, Q(0), { k: 0.4 });
      const law = each(n + 1, (i) => [X(at(i)), chance(s.curve, at(i))]);
      p.as("law", { from: null });
      for (let i = 0; i <= n; i++) { const q = law[i][1]; p.beam(law[i][0], Q(0), law[i][0], Q(q * s.law), { w: 0.8, tone: q < 0 ? "amber" : "ice", core: q < 0 ? 1.2 : 0.16, glow: q < 0 ? 0.5 : 0.03 }); }
      p.as("edge", { from: null }).path(law.map(([x, q]) => [x, Q(q * s.law)]), { tone: "ice", core: 0.9 * s.law, glow: 0.14 * s.law, w: thin(b) });
      p.as("line", { from: null }).hairline(X(90), V(vol(90)), X(90), Q(s.q * s.law), { k: 0.3 * s.law });
      p.me(X(90), mix(V(vol(90)), Q(s.q), s.law), {});
      p.label("bars", b.x + b.w, V(0.235), "volatility", { align: "r" });
      p.label("law", b.x + b.w, Q(0.066), "chance", { align: "r", tone: "ice", k: s.law });
      p.label("zero", b.x + b.w, Q(0) + (b.small ? 5 : 8), "nothing", { align: "r", k: s.law });
      for (const k of [80, 90, 100, 110]) p.label("k" + k, X(k), b.foot, String(k), { align: "c", hot: k === 90 });
    },
    touch: {
      key: "cents", min: -3, max: 5, step: 0.05, after: 9200, label: "The price at 90, in cents", hint: "Push the chance at 90 below nothing",
      at: (s, b) => { const { X, Q } = twin(b); return [X(90), Q(s.q)]; },
      of: (x, y, s, b) => centsOf(s, twin(b).q(y)),
      text: (s) => "the price at 90 moved by " + signed(s.cents, 1) + " cents, the chance is " + fixed(100 * s.q, 1) + "%",
    },
  };

  const RECORD = "o.n<o*n{p2oLp(nmoFntnTnxp[oOoGn]p5o]o1nJp,oZpBoop=oOo=ouoBo+oZoVmfnZodoXnln6oRoUo?o}obp9oio|nDoapOp@o4ocoZnfo}o:ouoQp(o2o_oGoSn=oYoVotojmoo;n{n5nSn_oPognepGo:n_ovn_n?nZo-oGp;ompEoQpLo-oco,nHoNnwoNodnWo&oTllozo4oepOnyp<oOmxoNn]p@n@p6o,oioooooHm^o=n-%,o5og_Yorp:n5p]o]nwmCo]oio'oOouoop+nfo-nap7oynkp3o<n>oeonp^o5p(p0otoOo%pEo7obnLoMoungoApUo:njnLo6nTp5nup>n>o%nsoMn5odnsnvoEoAouo9oeo{o>ohoAp7o~p&pGpwo?o2o[p/n2oCo9],p@pdouo=ofpEp6ovoGo}ojo[nSn@oTn<nRnIEVpXp:nbo]p3oep0oAp)oEo5onp0pYoqnxoHoJp/nhp%n3nVo9o7p0mOo%o5o_olnSp6o&oxp/ngo{p>omo/ozl[pMnPoUp'oLpJonofpLn5ozn^n8pUpCmWo-o3p]oNozmlpFonnSpCoso/o}njZ=pQn{oHnCp*p=o}o=pHp3pAnjp&noo,ohnGo+pMosnaocoUoBnyoip.p3o^nbn+oKoEopoon6oZo[p,ohnbp]c[owoxosdIohovnkoUnwnLo}n?oCo,nep3iXp#p)pKoYn]oNo@pLp?oZnooEp5oio_obnmp=o{oZoooOp1eHpNo6oIn|o+pjoxoaofolojo.nYnFp)p2o&p,ocnfp4oupLonoRp4oGototjRo|p5oKoZpToQo,o%olo#ozo_o;p1oGp5okp/p(p1oOnEp@o:onp0p:p#mzp%olnoo{p'onoFpUpCoCoqogp&oZosp.n)o,o5ojo7o[p/oKp_o(oUo[o6opoIoRo^nno?oUnU";
  const digit = (text, i) => { const c = text.charCodeAt(i); return c - 35 - (c > 36) - (c > 92) - (c > 96); };
  const TEN = 120;
  function record() {
    const gain = each(480, (i) => digit(RECORD, 2 * i) * 89 + digit(RECORD, 2 * i + 1) - 6400), sum = new Float64Array(481);
    gain.forEach((g, i) => { sum[i + 1] = sum[i] + g; });
    return { gain, sum };
  }
  function seen(gain, day) {
    const w = gain.slice(day - TEN, day), m = math.mean(w), sd = sqrt(w.reduce((q, g) => q + (g - m) ** 2, 0) / (TEN - 1));
    return { mean: m, t: m / (sd / sqrt(TEN)), worst: min(...w) };
  }
  const book = (b, s) => ({ X: (i) => b.x + i / 480 * b.w, Y: (v) => b.y + b.h - v / s.all * b.h });
  const decade = {
    id: "decade", enter: 1000, hold: 12000, after: 500, start: {},
    drive: { grown: [[100, 0], [3400, 120, "line"]], day: [[3600, 120], [4600, 124, "line"], [6200, 124], [7000, 125]], rest: [[8800, 0], [10200, 1]] },
    at(s) { s.day = round(s.day); s.ten = seen(s.gain, s.day); },
    kind: "Ten years of selling insurance, and their t value",
    figure: (s) => ({ text: s.grown < 119.5 && !s.held ? fixed(s.grown / 12) + (round(s.grown / 12) === 1 ? " year" : " years") : fixed(s.ten.t, 1), tone: s.ten.worst < -300 && (s.held || s.grown >= 119.5) ? "amber" : "" }),
    say(s) {
      if (!s.held && s.grown < 119.5) return "Paid every month, and almost nothing happens.";
      if (s.ten.worst >= -300) return "Not one fall in ten years. It looks like skill.";
      if (s.day === 125) return `One month earlier the last ten years said ${fixed(seen(s.gain, 124).t, 1)}.`;
      return `The worst month ate ${fixed(-s.ten.worst / s.usual)} good ones.`;
    },
    note: (s) => (!s.held && s.grown < 119.5 ? "They sell insurance against the falls of an invented fund." : s.ten.worst >= -300 ? "Its noise was measured in months that carried no risk." : "The business never changed. Only the month you look at did."),
    draw(p, s, b) {
      const { X, Y } = book(b, s), from = s.day - TEN, ahead = s.held ? 1 : s.rest, start = Y(s.sum[from]), end = Y(s.sum[s.day]);
      p.as("ground", { from: null }).hairline(b.x, b.y + b.h, b.x + b.w, b.y + b.h, { k: 0.3 });
      p.as("years", { lag: 0.6, by: "x" });
      for (let i = 0; i < 480; i++) {
        const inside = i >= from && i < s.day, there = i < s.grown || i < s.day && s.grown > 119.5 ? 1 : ahead * 0.55, fall = s.gain[i] < -300, on = inside ? 1 : 0.42;
        p.beam(X(i), Y(s.sum[i]), X(i + 1), Y(s.sum[i + 1]), { w: (b.small ? 1.5 : 2.4) * (inside ? 1.25 : 0.8), tone: fall ? "amber" : "white", core: there * on * (fall ? 1.6 : 1.15), glow: there * on * (fall ? 0.7 : 0.22) });
      }
      p.as("average", { from: null }).beam(X(from), start, X(s.day), end, { tone: "ice", w: 1, core: s.grown > 119.5 || s.held ? 0.7 : 0, glow: 0.05 });
      p.as("ends", { from: null }).hairline(X(from), start, X(from), b.y + b.h, { k: 0.3 }).hairline(X(s.day), end, X(s.day), b.y + b.h, { k: 0.3 });
      const go = s.grown > 119.5 || s.held ? s.day : s.grown, i = min(479, floor(go));
      p.me(X(go), Y(mix(s.sum[i], s.sum[i + 1], go - i)));
      p.label("ten", (X(from) + X(s.day)) / 2, b.y + b.h - (b.small ? 5 : 8), "ten years", { align: "c", up: true, k: !b.small && b.h > 330 && (s.grown > 119.5 || s.held) ? 1 : 0 });
      p.label("sum", b.x, b.y, "what they kept", {});
      for (const y of [0, 10, 20, 30, 40]) p.label("y" + y, X(12 * y), b.foot, y ? String(y) : "year 0", { align: y === 0 ? "l" : y === 40 ? "r" : "c" });
    },
    touch: {
      key: "day", min: 120, max: 480, step: 1, after: 7200, label: "The month you look", hint: "Pull the day you look along the record",
      at: (s, b) => { const { X, Y } = book(b, s); return [X(s.day), Y(s.sum[s.day])]; },
      of: (x, y, s, b) => (x - b.x) / b.w * 480,
      text: (s) => "month " + s.day + ", t " + fixed(s.ten.t, 1),
    },
  };

  const NEWS = "MGUHaWMU]hIXTMYTXLPSPPJQROPUKVNQNWVPM_TGPOVNJ[@FLLOPWEhUJLL?SHLGLPF]FLPUQQSSITKGOLRRKROD[POVEJWAI]UHPUJOSP[QNRLJNK_bM:MUKUUKNILHL[NXREOMFMYYMJPSYLIOAOSBVLNNOOL@WOTQZOLg[VY[@LQTKQHNAM]FTFHdIOL;OUEFITHVUBEPHVYKXUQXMSLI^^RYNKU]QRPJBRF]RUWHH[TQVAXRTUbVPJgANNIKNELPBMOLMLKHSOO[YM^PYC_OKJ=GJ]PMYSKJBO@VCPXJOaMWWBSFRRYPRSdSaLIVKRPc_cWPObHMJYPX[hX?@O]JNFLSPRWOJ<GZFKIPTJITDRJNVUWKPJHMRPPHPR_MXPiW^W";
  const STRIKE = 100, DAILY = 1.5, NEAR = 0.25, LAST = 1 / 26, SESSION = 390;
  const width = (left) => DAILY * sqrt(max(left, LAST)), hedge = (x, left) => cdf((x - STRIKE) / width(left));
  function price(news, left, push) {
    const goal = STRIKE + push / 2 + news, w = 1 / width(left);
    let a = goal - abs(push) - 1e-9, b = goal + abs(push) + 1e-9;
    for (let i = 0; i < 34; i++) { const m = (a + b) / 2; if (m + push * cdf((m - STRIKE) * w) < goal) a = m; else b = m; }
    return (a + b) / 2;
  }
  function near(push) { const g = (x) => x + push * hedge(x, 0) - STRIKE - push / 2; return cdf(g(STRIKE + NEAR) / DAILY) - cdf(g(STRIKE - NEAR) / DAILY); }
  function normal(p) { let a = -6, b = 6; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (cdf(m) < p) a = m; else b = m; } return (a + b) / 2; }
  function morning() {
    const news = new Float64Array(SESSION + 1), z = each(100, (i) => DAILY * normal((i + 0.5) / 100));
    for (let i = 0; i < SESSION; i++) news[i + 1] = news[i] + (digit(NEWS, i) - 44) / 100;
    return { news, z };
  }
  const PEAK = 0.82, court = (b) => { const w = b.w * (b.small ? 0.7 : 0.72), half = b.h * 0.5 - 17, mid = b.y + b.h * 0.5, side = b.x + w + b.w * 0.05, wide = b.w * (b.small ? 0.24 : 0.22) / PEAK; return { X: (i) => b.x + i / SESSION * w, Y: (v) => mid - (v - STRIKE) / 2.75 * half, out: (v, push, u = 1) => side + wide * u * dense(v, push) }; };
  const strike = {
    id: "strike", enter: 1000, hold: 12500, after: 500, start: {},
    drive: { time: [[200, 0], [4200, 1, "line"]], days: [[4400, 0], [5600, 1]], push: [[6400, 0], [9000, 1]] },
    at(s) { s.near = near(s.push); s.caught = round(100 * s.near); s.closes = s.z.map((u) => price(u, 0, s.push)); },
    kind: "Days that end at the strike",
    figure: (s) => fixed(100 * s.near) + " of 100",
    say(s) {
      if (abs(s.push) < 0.03) return "Nobody hedges. Luck alone brings these days to the strike.";
      return s.push > 0 ? "Hedgers bought, so they lean. The strike catches the price." : "Hedgers sold, so they chase. The strike throws the price away.";
    },
    note: (s) => (abs(s.push) < 0.03 ? "One invented day. News is worth a dollar and a half." : "Same strike, same open interest, same news."),
    draw(p, s, b) {
      const { X, Y, out } = court(b), r = b.small ? 1.9 : 3.2, upto = s.held ? 1 : s.time, n = SESSION / (b.small ? 3 : 2), at = (i) => i * (b.small ? 3 : 2), left = (m) => 1 - m / SESSION, mine = each(n + 1, (i) => price(s.news[at(i)], left(at(i)), s.push));
      p.as("ground", { from: null }).dash(b.x, Y(STRIKE), b.x + b.w, Y(STRIKE), { tone: "ice", core: 0.7, glow: 0.04, w: 0.8, on: 7, off: 5 });
      p.as("alone", { from: null }).path(each(n + 1, (i) => [X(at(i)), Y(STRIKE + s.news[at(i)])]), { upto, core: 0.32, glow: 0, w: 0.7 });
      p.as("day", { from: "average" }).path(mine.map((v, i) => [X(at(i)), Y(v)]), { upto, core: 1.3, glow: 0.32, w: 1.2 * thin(b) });
      const k = s.held ? 1 : s.days, order = s.closes.map((v, i) => [abs(v - STRIKE), i]).sort((q, w) => q[0] - w[0]).slice(0, s.caught).map((q) => q[1]), lit = new Set(order);
      p.as("pile", { from: null }).path(each(81, (i) => { const v = STRIKE + (i - 40) * 0.068; return [out(v, s.push), Y(v)]; }), { core: 0.3 * k, glow: 0.03 * k, w: thin(b) });
      p.as("closes", { from: "years", lag: 0.5 });
      s.closes.forEach((v, i) => { const hot = lit.has(i); p.point(out(v, s.push, golden(i)), Y(clamp(v, STRIKE - 2.72, STRIKE + 2.72)), { r, core: k * (hot ? 2.4 : 0.55), glow: k * (hot ? 1.1 : 0.05), heat: hot ? 0.7 : 0 }); });
      const m = s.held ? SESSION : min(SESSION, s.time * SESSION), i = floor(m);
      p.me(mix(X(m), out(STRIKE, s.push), k), Y(mix(price(mix(s.news[i], s.news[min(SESSION, i + 1)], m - i), left(m), s.push), STRIKE, k)));
      p.label("strike", X(7), Y(STRIKE) + (b.small ? 5 : 8), b.small ? "strike" : "strike 100", { tone: "ice" });
      p.label("alone", b.x, b.y, "one day, minute by minute", {});
      p.label("closes", b.x + b.w, b.y, b.small ? "100 closes" : "100 such days: the close", { align: "r", k: s.days });
      p.label("band", b.x + b.w, b.foot, b.small ? "lit: ±25¢" : "lit: within 25 cents", { align: "r", k: s.held ? 1 : s.days });
      for (const [q, t] of [[0, "open"], [SESSION / 2, "noon"], [SESSION, "close"]]) p.label("t" + q, X(q), b.foot, t, { align: q === 0 ? "l" : q === SESSION ? "r" : "c" });
    },
    touch: {
      key: "push", min: -0.7, max: 1.5, step: 0.01, after: 9200, label: "The hedgers' push", hint: "Pull the closes out at the strike, or push them away",
      at: (s, b) => { const { Y, out } = court(b); return [out(STRIKE, s.push), Y(STRIKE)]; },
      of(x, y, s, b) { const { out } = court(b), a = out(STRIKE, 0); return caught(x - a, 0, (x - a) / (out(STRIKE, 1) - a)); },
      text: (s) => "a push of " + signed(s.push, 2) + ", " + fixed(100 * s.near) + " days in 100 end at the strike",
    },
  };
  function dense(v, push) { const w = width(0), u = v + push * hedge(v, 0) - STRIKE - push / 2; return (1 + push * pdf((v - STRIKE) / w) / w) * pdf(u / DAILY) / DAILY; }

  const FIRST = "-,-),#-L%2#A#4%c%%&w#/#A%-#/%F%J#=#R#D#1#=%Z&*#N#F#O%e%Z#H#{&D#(#i#&%G#B#H%q%-%5", BARS = [1.96, 3.23, 1.96, 1.96, 1.96];
  const LATER = [[6.63, -2.95, -3.85], [6.3, 4.29, 3.4], [6.93, 6.18, -1.86], [-1.77, -4.93, -5.81]], LUCKY = { 9: [0.14, -6.53, -7.4], 30: [0.98, -8.65, -9.55] };
  function forty() {
    const rows = each(40, (i) => { const t = (digit(FIRST, 2 * i) * 89 + digit(FIRST, 2 * i + 1)) / 100; return [t, t, ...(LATER[i] || LUCKY[i] || [0, 0, 0])]; });
    const stop = rows.map((t) => { for (let g = 0; g < 5; g++) if (t[g] <= BARS[g]) return g + clamp(t[g] / BARS[g], 0, 1); return 6; });
    const rank = stop.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]), row = new Float64Array(40);
    rank.forEach(([, i], k) => { row[i] = (k % 2 ? 1 : -1) * Math.ceil(k / 2); });
    return { rows, stop, row };
  }
  const GATES = ["found", "40 tries", "later", "costs", "rent"], TAIL = 0.42, BEND = 4.5;
  const hall = (b) => ({ X: (u) => b.x + u / (5 + TAIL) * b.w, Y: (row) => b.y + b.h * 0.5 + row / 20.6 * b.h * 0.46, U: (x) => (x - b.x) / b.w * (5 + TAIL) });
  const gone = (u) => (u <= BEND ? u : BEND + (u - BEND) * 1.6), asked = (v) => (v <= BEND ? v : BEND + (v - BEND) / 1.6);
  const gates = {
    id: "gates", enter: 1000, hold: 13000, after: 500, start: {},
    drive: { front: [[300, 0], [2100, 1], [3300, 1], [4500, 2], [5500, 2], [6500, 3], [7400, 3], [8400, 4], [9200, 4], [10400, 5]] },
    at(s) { s.through = floor(s.front + 1e-9); s.left = s.stop.filter((v) => v >= s.front - 1e-9).length; },
    kind: "Forty signals that say they foresee prices",
    figure: (s) => (s.front < 0.02 ? "40" : fixed(s.left) + " of 40"),
    say: (s) => ["Thirty-six of them are pure chance.", "Six passed. Two of the six are chance.", "Four passed the bar that forty tries need.", "One was true until everybody knew it.", "One was right and paid it all in trading costs.", "One is left. The other paid its gain as rent."][s.through],
    note: (s) => (s.through < 5 ? "A light goes as far as its evidence carries it." : "Invented shares, ten years, and a gate for every question."),
    draw(p, s, b) {
      const { X, Y } = hall(b), r = b.small ? 2.1 : 3.4, front = gone(s.front);
      p.as("walls", { from: null });
      for (let g = 1; g <= 5; g++) p.beam(X(g), b.y, X(g), b.y + b.h, { w: 0.8, core: s.front >= g - 1e-9 ? 0.75 : 0.3, glow: 0.03 });
      p.as("tracks", { from: null });
      s.stop.forEach((v, i) => { const e = min(front, v), on = v >= s.front - 1e-9; p.beam(X(0), Y(s.row[i]), X(e), Y(s.row[i]), { w: b.small ? 0.8 : 1.1, core: on ? 0.75 : 0.2, glow: on ? 0.1 : 0 }); });
      p.as("signals", { from: "closes", lag: 0.5, by: "y" });
      s.stop.forEach((v, i) => { const e = min(front, v), on = v >= s.front - 1e-9; p.point(X(e), Y(s.row[i]), { r, tone: on ? "white" : "amber", core: on ? 2.2 : 0.75, glow: on ? 0.9 : 0.12, heat: on ? 0.6 : 0 }); });
      p.me(X(front), Y(0));
      const counts = [6, 4, 3, 2, 1];
      for (let g = 1; g <= 5; g++) { p.label("n" + g, X(g) - (b.small ? 6 : 10), b.y, String(counts[g - 1]), { align: "r", fig: true, k: s.front >= g - 1e-9 ? 1 : 0 }); p.label("g" + g, X(g), b.foot, GATES[g - 1], { align: "c", hot: s.through === g }); }
    },
    touch: {
      key: "front", min: 0, max: 5, step: 0.05, after: 10600, label: "How far they are asked", hint: "Push the forty through the gates",
      at: (s, b) => { const { X, Y } = hall(b); return [X(gone(s.front)), Y(0)]; },
      of: (x, y, s, b) => asked(hall(b).U(x)),
      text: (s) => fixed(s.left) + " of 40 are left after " + ["no gate", "one gate", "two gates", "three gates", "four gates", "five gates"][s.through],
    },
  };

  function make() {
    const kinds = years(), p = law(kinds, TRUE_FALLS);
    const prices = AT.map(fair), vols = prices.map((v, i) => volOf(v, AT[i])), ten = record();
    return { kinds, p, tall: max(...p.high), happens: below(LEVEL, TRUE_FALLS), fair: prices, vols, lows: BID.map((v, i) => volOf(v, AT[i])), highs: ASK.map((v, i) => volOf(v, AT[i])), ...ten, all: max(...ten.sum), usual: math.mean(ten.gain.filter((g) => g > -300)), ...morning(), ...forty() };
  }
  const pure = { D, black, chance, price, dense };

  const film = { title: "What option prices know", poster: "fear", make, pictures: [fear, line, wiggle, decade, strike, gates], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("implied", film);
})();
