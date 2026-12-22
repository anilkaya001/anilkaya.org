(() => {
  "use strict";

  const L = globalThis.Light || globalThis.__LightTest;
  const { clamp, mix, ease, fixed, signed, rng, math } = L;
  const N = 48, SD = Object.freeze([1, 1.2, 5, 1.4]), TRUTH = 5, WORLDS = 400, BIAS = 1, SEED = "gmm 1", NAME = Object.freeze(["A", "B", "C", "D"]);

  const spreadOf = (x, m) => { let s = 0; for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2; return s / x.length; };
  const balance = (means, w) => { let a = 0, b = 0; for (let j = 0; j < w.length; j++) { a += w[j] * means[j]; b += w[j]; } return a / b; };
  const energy = (means, w, theta) => { let s = 0; for (let j = 0; j < w.length; j++) s += w[j] * (means[j] - theta) ** 2; return s; };

  function trust(vars, t) {
    const low = Math.min(...vars);
    if (t >= 1) return vars.map((q) => (q === low ? 1 : 0));
    const k = t / (1 - t);
    return vars.map((q) => (low / q) ** k);
  }

  function tension(means, vars) {
    const w = vars.map((q) => N / q), theta = balance(means, w);
    let sum = 0;
    for (const q of w) sum += q;
    return { theta, J: energy(means, w, theta), se: 1 / Math.sqrt(sum), df: means.length - 1, w };
  }

  function make(seed = SEED) {
    const g = rng(seed), read = (j) => Float64Array.from({ length: N }, () => TRUTH + SD[j] * g.normal());
    const x = SD.map((_, j) => read(j)), means = x.map((q) => math.mean(q)), vars = x.map((q, j) => spreadOf(q, means[j]));
    const m = SD.map(() => new Float64Array(WORLDS)), v = SD.map(() => new Float64Array(WORLDS)), tests = new Float64Array(WORLDS);
    for (let k = 0; k < WORLDS; k++) {
      for (let j = 0; j < SD.length; j++) { const q = read(j); m[j][k] = math.mean(q); v[j][k] = spreadOf(q, m[j][k]); }
      tests[k] = tension(SD.map((_, j) => m[j][k]), SD.map((_, j) => v[j][k])).J;
    }
    const rank = x.map((q) => { const o = Array.from(q, (_, i) => i).sort((a, b) => q[a] - q[b] || a - b), at = new Int32Array(N); o.forEach((i, k) => { at[i] = k; }); return at; });
    return { x, means, vars, m, v, tests, rank, three: means.slice(0, 3), even: balance(means.slice(0, 3), [1, 1, 1]) };
  }

  function answers(world, t) {
    const out = new Float64Array(WORLDS), ms = [0, 0, 0], vs = [0, 0, 0];
    for (let k = 0; k < WORLDS; k++) { for (let j = 0; j < 3; j++) { ms[j] = world.m[j][k]; vs[j] = world.v[j][k]; } out[k] = balance(ms, trust(vs, t)); }
    return out;
  }
  const missOf = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - TRUTH) ** 2; return Math.sqrt(s / a.length); };
  const fourth = (s, bias) => tension([s.means[0], s.means[1], s.means[2], s.means[3] + bias], s.vars);
  const reached = (tests, J) => { let n = 0; for (let i = 0; i < tests.length; i++) if (tests[i] >= J) n++; return n; };

  const pullAt = (s) => s.means[0] - s.theta;
  const two = (v) => fixed(v, 2), rest = (s) => !s.held;
  const often = (p) => { if (p >= 0.095) return fixed(100 * p, 0) + " in 100"; if (p >= 0.0095) return fixed(100 * p, 1) + " in 100"; const q = 1 / p, e = 10 ** (Math.floor(Math.log10(q)) - 1); return "1 in " + fixed(Math.round(q / e) * e, 0); };

  const say = {
    one: (s) => { const q = pullAt(s); return Math.abs(q) < 0.005 || rest(s) ? "Each reading pulls toward itself. Here the pulls add to zero." : "At " + two(s.theta) + " the readings pull " + (q > 0 ? "right" : "left") + " by " + two(Math.abs(q)) + " on average."; },
    three: (s) => "Three sources, three answers. Their pulls balance at " + two(s.even) + ".",
    valley: (s) => (rest(s) ? "No value makes all three pulls zero. This one misses least." : "At " + two(s.theta) + " the three squared pulls add to " + two(energy(s.three, [1, 1, 1], s.theta)) + "."),
    weights(s) {
      const v = two(missOf(answers(s, s.trust)));
      if (s.trust < 0.005) return "Equal trust in all three: a typical answer misses by " + v + ".";
      if (Math.abs(s.trust - 0.5) < 0.005) return "Trust by precision: a typical answer misses by " + v + ".";
      if (s.trust > 0.995) return "Trust in the best source alone: a typical miss of " + v + ".";
      return s.trust < 0.5 ? "Less trust in the noisy source: a typical miss of " + v + "." : "More trust in the best source: a typical miss of " + v + ".";
    },
    fourth(s) { const q = fourth(s, s.bias); return (1 - math.chi2(q.J, 3) > 0.95 ? "Four sources disagree: " : "Four sources fit together: ") + "a tension of " + fixed(q.J, 1) + " is left."; },
    test(s) { const J = fourth(s, s.bias).J, n = reached(s.tests, J); return "Of 400 samples with four true sources, " + (n === 0 ? "none" : n) + " reached " + fixed(J, 1) + "."; },
  };
  const figure = {
    one: (s) => (rest(s) ? two(s.means[0]) : signed(pullAt(s), 2)),
    three: (s) => two(s.even),
    valley: (s) => two(energy(s.three, [1, 1, 1], s.theta)),
    weights: (s) => two(missOf(answers(s, s.trust))),
    fourth: (s) => "J " + fixed(fourth(s, s.bias).J, 1),
    test: (s) => reached(s.tests, fourth(s, s.bias).J) + " of 400",
  };
  const note = {
    one: () => N + " readings of source A. The condition: on average, reading less answer is zero.",
    three: (s) => "A says " + two(s.means[0]) + ", B " + two(s.means[1]) + ", C " + two(s.means[2]) + ". Equal weights.",
    valley: () => "The sum of squared pulls, equal weights: the objective of GMM.",
    weights: () => "400 simulated samples. The truth is 5. Precision is one over the variance.",
    fourth: (s) => (Math.abs(s.bias) < 0.005 ? "The fourth source reads true here. We made it so." : "The fourth source reads " + two(Math.abs(s.bias)) + " too " + (s.bias > 0 ? "high" : "low") + ". We made it so."),
    test: (s) => "The \u03c7\u00b2 curve with 3 degrees of freedom gives " + often(math.chi2(fourth(s, s.bias).J, 3)) + ". It names no culprit.",
  };

  const PURE = { id: "gmm", N, SD, TRUTH, WORLDS, BIAS, SEED, make, spreadOf, balance, energy, trust, tension, answers, missOf, fourth, reached, often, pullAt, say, figure, note };
  if (typeof document === "undefined") { globalThis.__FilmTest = PURE; return; }

  const scale = (b, lo, hi) => (v) => b.x + (v - lo) / (hi - lo) * b.w;
  const NEARBY = 2.05;
  const close = (b) => scale(b, TRUTH - NEARBY, TRUTH + NEARBY);

  function comb(p, s, b, j, X, y0, h, at, k = 1, tone = "white") {
    const pitch = h / N, far = 2.6 * SD[j], x = s.x[j];
    p.as(NAME[j] + "pull");
    for (let i = 0; i < N; i++) { const y = y0 + (s.rank[j][i] + 0.5) * pitch, d = Math.abs(x[i] - at) / far; p.beam(X(at), y, X(x[i]), y, { core: k * (0.1 + 0.5 * Math.min(1, d)), glow: k * 0.05 * Math.min(1, d), heat: 0, tone, w: clamp(pitch * 0.12, 0.5, 1) }); }
    p.as(NAME[j]);
    for (let i = 0; i < N; i++) { const y = y0 + (s.rank[j][i] + 0.5) * pitch; p.point(X(x[i]), y, { r: clamp(pitch * 0.27, 0.9, 3), core: 1.5 * k, glow: 0.22 * k, tone }); }
  }

  function one(p, s, b) {
    const X = scale(b, TRUTH - 3.3, TRUTH + 3.3), q = s.rank[0][0], y = b.y + (q + 0.5) * b.h / N;
    comb(p, s, b, 0, X, b.y, b.h, s.theta, s.in);
    p.as("beam").beam(X(s.theta), b.y - 6, X(s.theta), b.y + b.h + 4, { k: 0.85, w: b.phone ? 1.3 : 1.8 });
    p.me(X(s.x[0][0]), y);
    ticks(p, b, X, [2, 3, 4, 5, 6, 7, 8]);
    p.label("beam", X(s.theta) + 8, b.y - 8, two(s.theta), { hot: true, up: false });
  }
  const ticks = (p, b, X, list) => { for (const v of list) { const x = X(v); if (x >= b.x - 2 && x <= b.x + b.w + 2) p.label("x" + v, x, b.foot, String(v).replace("-", "\u2212"), { align: "c" }); } };

  const rowsOf = (b, n) => { const gap = b.phone ? 30 : clamp(b.h * 0.075, 32, 58); return (j) => b.y + (j + 0.6) * gap; };
  function coil(p, x0, x1, y, o) {
    const L0 = x1 - x0, dir = Math.sign(L0) || 1, len = Math.abs(L0), lead = Math.min(10, len * 0.12), turns = o.turns || 11, n = turns * 12, r = o.r, a = [[x0, y]], body = len - 2 * lead;
    for (let i = 0; i <= n; i++) { const u = i / n, th = 2 * Math.PI * turns * u; a.push([x0 + dir * (lead + body * u + Math.sin(th) * Math.min(r * 0.55, body / turns * 0.7)), y - Math.sin(th - Math.PI / 2) * r - (i === 0 || i === n ? 0 : 0)]); }
    a.push([x1, y]);
    p.path(a, { tone: o.tone, core: o.core, glow: o.glow, heat: o.heat, w: o.w });
  }

  function springs(p, s, b, X, theta, means, w, o = {}) {
    const row = rowsOf(b, means.length), total = energy(means, w, theta) || 1, most = Math.max(...w), tall = b.phone ? 7 : 11;
    means.forEach((m, j) => {
      const share = w[j] * (m - theta) ** 2 / Math.max(total, o.floor || 0), stiff = w[j] / most, tone = o.tone && o.tone[j] || "white", y = row(j), k = (o.k === undefined ? 1 : o.k) * (o.own && o.own[j] !== undefined ? o.own[j] : 1);
      p.as(NAME[j] + "coil", { from: o.from ? NAME[j] + "pull" : undefined });
      coil(p, X(m), X(theta), y, { r: tall * (0.35 + 0.65 * Math.sqrt(stiff)), tone, core: k * (0.22 + 1.5 * share), glow: k * (0.04 + 0.75 * share), heat: 0.6 * share, w: (b.phone ? 0.7 : 0.9) + 0.6 * stiff });
      p.as(NAME[j]).point(X(m), y, { r: b.phone ? 3 : 4, core: 1.7 * k, glow: 0.7 * k, tone, heat: 0.5 });
      const left = m < theta;
      p.label(NAME[j], X(m) + (left ? -9 : 9), y, NAME[j] + (b.phone ? "" : " " + two(m)), { align: left ? "r" : "l", mid: true, tone: tone === "white" ? undefined : tone, k });
    });
    return row(means.length - 1) + tall;
  }

  function three(p, s, b) {
    const wide = scale(b, TRUTH - 13.5, TRUTH + 13.5), near = close(b), f = clamp(s.fold, 0, 1), X = (v) => mix(wide(v), near(v), f), gap = b.phone ? 8 : 12, h = (b.h - 2 * gap) / 3, row = rowsOf(b, 3);
    if (s.fold < 0.5) for (let j = 0; j < 3; j++) comb(p, s, b, j, X, b.y + j * (h + gap), h, s.means[j], 1);
    else springs(p, s, b, X, s.even, s.three, [1, 1, 1], { from: true });
    p.as("beam");
    if (s.fold < 0.5) for (let j = 0; j < 3; j++) p.beam(X(s.means[j]), b.y + j * (h + gap), X(s.means[j]), b.y + j * (h + gap) + h, { k: 0.8, w: b.phone ? 1.2 : 1.6 });
    else p.beam(X(s.even), b.y, X(s.even), b.y + b.h, { k: 0.85, w: b.phone ? 1.3 : 1.8 });
    const q = (s.rank[0][0] + 0.5) * h / N;
    if (s.fold < 0.5) p.me(X(s.x[0][0]), b.y + q); else p.me(X(s.means[0]), row(0));
  }

  const lowBox = (b, n) => { const top = rowsOf(b, n)(n - 1) + (b.phone ? 22 : 34); return { y: top, h: b.y + b.h - top }; };
  const TOP = 4.4;

  function valley(p, s, b) {
    const X = close(b), q = lowBox(b, 3), base = q.y + q.h, w = [1, 1, 1], Y = (v) => base - v / TOP * q.h, reach = 1.98, floor = energy(s.three, w, s.even), n = b.phone ? 90 : 160;
    springs(p, s, b, X, s.theta, s.three, w, { floor: 0.25 });
    p.as("floor").hairline(b.x, base, b.x + b.w, base);
    p.as("own", { from: null });
    s.three.forEach((m) => p.path(Array.from({ length: 61 }, (_, i) => { const v = TRUTH - NEARBY + 2 * NEARBY * i / 60; return [X(v), Y(Math.min(TOP, (v - m) ** 2))]; }), { tone: "ice", core: 0.32 * s.show, glow: 0.02 * s.show, heat: 0, w: 0.6 }));
    const curve = Array.from({ length: n + 1 }, (_, i) => { const v = TRUTH - reach + 2 * reach * i / n; return [X(v), energy(s.three, w, v)]; }).filter((d) => d[1] <= TOP).map(([x, v]) => [x, Y(v)]);
    p.as("valley", { from: null }).path(curve, { k: 0.72, w: b.phone ? 1.1 : 1.5, upto: s.show });
    p.as("beam").beam(X(s.theta), b.y, X(s.theta), Y(energy(s.three, w, s.theta)), { k: 0.5, w: b.phone ? 1 : 1.3 });
    p.as("left", { from: null }).beam(X(s.even), base, X(s.even), Y(floor), { tone: "amber", k: 0.85 * s.show, w: b.phone ? 1.6 : 2.4 });
    p.me(X(s.theta), Y(energy(s.three, w, s.theta)));
    p.label("floor", X(s.even) + 10, (base + Y(floor)) / 2, two(floor) + " that no value removes", { tone: "amber", mid: true, k: s.show });
    ticks(p, b, X, [3, 4, 5, 6, 7]);
  }

  function weights(p, s, b) {
    const X = close(b), q = lowBox(b, 3), base = q.y + q.h, a = answers(s, s.trust), w = trust(s.vars.slice(0, 3), s.trust), own = balance(s.three, w), tall = q.h * 0.3, bw = 0.055, n = b.phone ? 120 : 220, d = math.density(a, TRUTH - NEARBY, TRUTH + NEARBY, n, bw), top = 3.6;
    springs(p, s, b, X, own, s.three, w, { floor: 0.2 });
    p.as("beam").beam(X(own), b.y, X(own), base, { k: 0.32, w: b.phone ? 0.9 : 1.2 });
    p.as("worlds", { from: "valley", lag: 0.6, curl: 0.15 });
    for (let i = 0; i < WORLDS; i++) p.mark(X(a[i]), base - tall, X(a[i]), base, b.phone ? 0.55 : 0.8, 0.3, 0.03, 0, 0, 0);
    p.as("shape", { from: "own" }).path(Array.from(d, (v, i) => [X(TRUTH - NEARBY + 2 * NEARBY * i / n), base - tall - 4 - v / top * (q.h - tall - 8)]), { k: 0.75, w: b.phone ? 1.1 : 1.5 });
    p.as("truth", { from: null }).dash(X(TRUTH), q.y, X(TRUTH), base, { tone: "flat", k: 0.5, w: 0.5 });
    const at = d[clamp(Math.round((own - TRUTH + NEARBY) / (2 * NEARBY) * n), 0, n)];
    p.me(X(own), base - tall - 4 - at / top * (q.h - tall - 8));
    const [x0, x1, y] = railBox(b);
    p.as("rail").hairline(x0, y, x1, y, { k: 0.3 }).hairline((x0 + x1) / 2, y - 5, (x0 + x1) / 2, y + 5, { k: 0.6 });
    p.label("a", b.x, b.foot, "equal").label("b", b.x + b.w, b.foot, b.phone ? "best" : "best alone", { align: "r" }).label("mid", (x0 + x1) / 2, b.foot + 16, "by precision", { align: "c", quiet: true });
  }
  const railBox = (b) => { const m = b.phone ? 44 : 78; return [b.x + m, b.x + b.w - m, b.foot + 8]; };

  function fourthArt(p, s, b) {
    const X = close(b), t = fourth(s, s.bias * s.come), means = [...s.three, s.means[3] + s.bias * s.come], q = lowBox(b, 4), base = q.y + q.h, most = 46, Y = (v) => base - v / most * q.h, old = tension(s.three, s.vars.slice(0, 3)), n = b.phone ? 90 : 160;
    springs(p, s, b, X, t.theta, means, t.w, { floor: 3, tone: { 3: "amber" }, own: { 3: s.come } });
    const bowl = (c) => Array.from({ length: n + 1 }, (_, i) => { const v = TRUTH - NEARBY + 2 * NEARBY * i / n; return [X(v), c.J + ((v - c.theta) / c.se) ** 2]; }).filter((d) => d[1] <= most).map(([x, v]) => [x, Y(v)]);
    p.as("floor").hairline(b.x, base, b.x + b.w, base);
    p.as("own", { from: null }).path(bowl(old), { tone: "ice", k: 0.42, w: 0.8 });
    p.as("valley", { from: "worlds" }).path(bowl(t), { k: 0.75, w: b.phone ? 1.1 : 1.5 });
    p.as("beam").beam(X(t.theta), b.y, X(t.theta), Y(t.J), { k: 0.4, w: b.phone ? 0.9 : 1.2 });
    p.as("left", { from: null }).beam(X(t.theta), base, X(t.theta), Y(t.J), { tone: "amber", k: 0.95, w: b.phone ? 2 : 3 });
    p.me(X(t.theta), Y(t.J));
    p.label("left", X(t.theta) + 12, (base + Y(t.J)) / 2, "tension " + fixed(t.J, 1), { tone: "amber", mid: true });
    p.label("old", X(old.theta) - 12, base - 8, "three alone: " + fixed(old.J, 1), { tone: "ice", align: "r", up: true });
    ticks(p, b, X, [3, 4, 5, 6, 7]);
  }

  function test(p, s, b) {
    const J = fourth(s, s.bias).J, most = 32, X = (v) => b.x + Math.min(v, most) / most * b.w, base = b.y + b.h, bins = b.phone ? 40 : 64, step = most / bins, full = new Int32Array(bins), n = b.phone ? 110 : 200, f = (x) => (x > 0 ? Math.sqrt(x) * Math.exp(-x / 2) / Math.sqrt(2 * Math.PI) : 0), top = WORLDS * step * 0.29, Y = (v) => base - v / top * b.h * 0.96;
    p.as("floor").hairline(b.x, base, b.x + b.w, base);
    p.as("worlds", { from: "valley", lag: 0.8, curl: 0.2 });
    const r = clamp(Math.min(b.w / bins * 0.32, b.h * 0.96 / top * 0.42), 1.3, 5);
    for (let i = 0; i < WORLDS; i++) { const c = Math.min(bins - 1, Math.floor(s.tests[i] / step)), k = full[c]++, over = s.tests[i] >= J; p.point(X((c + 0.5) * step), Y(k + 0.5), { r, core: over ? 2.1 : 0.7, glow: over ? 1.2 : 0.05, tone: over ? "amber" : "white", heat: over ? 0.7 : 0 }); }
    p.as("law", { from: "own" }).path(Array.from({ length: n + 1 }, (_, i) => { const v = most * i / n; return [X(v), Y(WORLDS * step * f(v))]; }), { tone: "ice", k: 0.78 * s.show, w: b.phone ? 1.1 : 1.5 });
    p.as("left").beam(X(J), base, X(J), b.y + b.h * 0.3, { tone: "amber", k: 0.8, w: b.phone ? 1.4 : 2 });
    p.me(X(J), b.y + b.h * 0.3);
    p.label("J", X(J), b.y + b.h * 0.3 - 14, "ours, " + fixed(J, 1), { align: "c", up: true, fig: true });
    p.label("law", X(5.2), Y(WORLDS * step * f(5.2)) - 6, "\u03c7\u00b2, 3 degrees of freedom", { tone: "ice", up: true, k: s.show });
    for (const v of [0, 5, 10, 15, 20, 25, 30]) p.label("x" + v, X(v), b.foot, v ? String(v) : "no tension", { align: v ? "c" : "l" });
  }

  const swing = (s) => { const t = s.time / 1000, x0 = -1.9; s.theta = s.theta === undefined ? s.means[0] + (t <= 0 ? x0 : x0 * Math.exp(-2.6 * t) * (Math.cos(8.2 * t) + 0.3 * Math.sin(8.2 * t))) : s.theta; };
  const hand = (b) => (x) => TRUTH - NEARBY + (x - b.x) / b.w * 2 * NEARBY;
  const biasTouch = (hint) => ({ key: "bias", min: -1, max: 1.5, step: 0.05, label: "How far the fourth source is off", hint });
  L.film("gmm", {
    title: "Generalized method of moments", make, poster: "valley",
    pictures: [
      { id: "one", kind: "One moment condition", figure: figure.one, say: say.one, note: note.one, drive: { in: [[0, 0], [900, 1]], time: [[0, 0], [1500, 0], [5500, 4000, "line"]] }, at: swing, enter: 900, after: 3000, hold: 9000, draw: one,
        touch: { key: "theta", min: TRUTH - 2.6, max: TRUTH + 2.6, step: 0.05, back: true, after: 3600, label: "The answer", hint: "Take the beam and let go", at: (s, b) => [scale(b, TRUTH - 3.3, TRUTH + 3.3)(s.theta), b.y + b.h * 0.5], of: (x, y, s, b) => TRUTH - 3.3 + (x - b.x) / b.w * 6.6, near: (x, y, s, b) => Math.abs(x - scale(b, TRUTH - 3.3, TRUTH + 3.3)(s.theta)) < 26 && y > b.y - 10 && y < b.y + b.h + 10, text: (s) => "answer " + two(s.theta) + ", average pull " + signed(pullAt(s), 2) } },
      { id: "three", kind: "Three conditions, one unknown", figure: figure.three, say: say.three, note: note.three, drive: { fold: [[0, 0], [3000, 0], [4600, 1]] }, enter: 1300, after: 3800, hold: 8200, draw: three },
      { id: "valley", kind: "The least that is left", figure: figure.valley, say: say.valley, note: note.valley, at: (s) => { if (s.theta === undefined) s.theta = s.even - 1.25 * (1 - s.roll); }, drive: { show: [[0, 0], [400, 0], [1700, 1]], roll: [[0, 1], [500, 1], [1500, 0], [1700, 0], [3000, 1]] }, enter: 900, after: 3000, hold: 9400, draw: valley,
        touch: { key: "theta", min: TRUTH - 1.7, max: TRUTH + 1.7, step: 0.05, back: true, after: 3100, label: "The answer", hint: "Push the ball up the wall", at: (s, b) => { const q = lowBox(b, 3); return [close(b)(s.theta), q.y + q.h - energy(s.three, [1, 1, 1], s.theta) / TOP * q.h]; }, of: (x, y, s, b) => { const v = hand(b)(x), far = Math.sqrt(Math.max(0, (TOP * 0.94 - energy(s.three, [1, 1, 1], s.even)) / 3)); return clamp(v, s.even - far, s.even + far); }, text: (s) => "answer " + two(s.theta) + ", squared pulls " + figure.valley(s) } },
      { id: "weights", kind: "400 samples, 400 answers", figure: figure.weights, say: say.weights, note: note.weights, drive: { trust: [[0, 0], [2200, 0], [4600, 0.5]] }, enter: 1500, after: 1300, hold: 10400, draw: weights,
        touch: { key: "trust", min: 0, max: 1, step: 0.05, after: 4700, label: "Trust in the precise sources", hint: "Bring the answers into focus", at: (s, b) => { const [x0, x1, y] = railBox(b); return [mix(x0, x1, s.trust), y]; }, of: (x, y, s, b) => { const [x0, x1] = railBox(b), v = (x - x0) / (x1 - x0); return Math.abs(v - 0.5) < 0.02 ? 0.5 : v; }, text: (s) => "typical miss " + figure.weights(s) } },
      { id: "fourth", kind: "A fourth condition", figure: figure.fourth, say: say.fourth, note: note.fourth, start: { bias: BIAS }, drive: { come: [[0, 0], [1100, 0], [3200, 1]] }, enter: 1300, after: 2800, hold: 9400, draw: fourthArt,
        touch: { ...biasTouch("Take the fourth source"), after: 3300, at: (s, b) => [close(b)(s.means[3] + s.bias), rowsOf(b, 4)(3)], of: (x, y, s, b) => hand(b)(x) - s.means[3], text: (s) => "fourth source off by " + signed(s.bias, 2) + ", " + figure.fourth(s) } },
      { id: "test", kind: "Hansen\u2019s test", figure: figure.test, say: say.test, note: note.test, start: { bias: BIAS }, drive: { show: [[0, 0], [1500, 0], [2600, 1]] }, enter: 1700, after: 2000, hold: 10400, draw: test,
        touch: { ...biasTouch("Make the fourth source honest"), at: (s, b) => [b.x + Math.min(32, fourth(s, s.bias).J) / 32 * b.w, b.y + b.h * 0.3], of: (x, y, s, b) => { const want = clamp((x - b.x) / b.w, 0, 0.98) * 32; let lo = 0, hi = 1.5; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fourth(s, m).J < want) lo = m; else hi = m; } return (lo + hi) / 2; }, text: (s) => "J " + fixed(fourth(s, s.bias).J, 1) + ", " + figure.test(s) + " reached it" } },
    ],
  });
})();
