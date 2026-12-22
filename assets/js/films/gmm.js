(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, signed, rng, math } = L;
  const N = 48, TRUTH = 5, WORLDS = 400, BIAS = 1, REACH = 1.25, SEED = "gmm-264";
  const SD = Object.freeze([1, 1.2, 5, 1.4]), NAME = Object.freeze(["A", "B", "C", "D"]), EVEN = Object.freeze([1, 1, 1]);
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  function spreadOf(x, m) {
    let s = 0;
    for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2;
    return s / x.length;
  }
  function balance(means, w) {
    let a = 0, b = 0;
    for (let j = 0; j < w.length; j++) { a += w[j] * means[j]; b += w[j]; }
    return a / b;
  }
  function energy(means, w, theta) {
    let s = 0;
    for (let j = 0; j < w.length; j++) s += w[j] * (means[j] - theta) ** 2;
    return s;
  }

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

  const farthest = (x) => Math.max(...x.map((v) => Math.abs(v - TRUTH)));
  function ranked(x) {
    const at = new Int32Array(N), o = each(N, (i) => i).sort((a, b) => x[a] - x[b] || a - b);
    o.forEach((i, k) => { at[i] = k; });
    return at;
  }

  function make(kit, seed = SEED) {
    const g = rng(seed), read = (j) => Float64Array.from({ length: N }, () => TRUTH + SD[j] * g.normal());
    const x = SD.map((_, j) => read(j)), means = x.map((q) => math.mean(q)), vars = x.map((q, j) => spreadOf(q, means[j]));
    const m = SD.map(() => new Float64Array(WORLDS)), v = SD.map(() => new Float64Array(WORLDS)), tests = new Float64Array(WORLDS);
    for (let k = 0; k < WORLDS; k++) {
      for (let j = 0; j < SD.length; j++) {
        const q = read(j);
        m[j][k] = math.mean(q);
        v[j][k] = spreadOf(q, m[j][k]);
      }
      tests[k] = tension(SD.map((_, j) => m[j][k]), SD.map((_, j) => v[j][k])).J;
    }
    const three = means.slice(0, 3), even = balance(three, EVEN), wide = 1.04 * Math.max(...x.slice(0, 3).map(farthest));
    return { x, means, vars, m, v, tests, rank: x.map(ranked), three, thirds: vars.slice(0, 3), even, wide };
  }

  function answers(world, t) {
    const out = new Float64Array(WORLDS), ms = [0, 0, 0], vs = [0, 0, 0];
    for (let k = 0; k < WORLDS; k++) {
      for (let j = 0; j < 3; j++) { ms[j] = world.m[j][k]; vs[j] = world.v[j][k]; }
      out[k] = balance(ms, trust(vs, t));
    }
    return out;
  }
  function missOf(a) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += (a[i] - TRUTH) ** 2;
    return Math.sqrt(s / a.length);
  }
  const fourth = (s, bias) => tension([...s.three, s.means[3] + bias], s.vars);
  function reached(tests, J) {
    let n = 0;
    for (let i = 0; i < tests.length; i++) if (tests[i] >= J) n++;
    return n;
  }
  function often(p) {
    if (p >= 0.095) return fixed(100 * p) + " in 100";
    if (p >= 0.0095) return fixed(100 * p, 1) + " in 100";
    const q = 1 / p, e = 10 ** (Math.floor(Math.log10(q)) - 1);
    return "1 in " + fixed(Math.round(q / e) * e);
  }
  const two = (v) => fixed(v, 2);
  const pure = { N, SD, TRUTH, WORLDS, BIAS, REACH, SEED, spreadOf, balance, energy, trust, tension, answers, missOf, fourth, reached, often };

  const NEARBY = 2.05, scale = (b, reach) => (v) => b.x + b.w / 2 + (v - TRUTH) / reach * b.w / 2, close = (b) => scale(b, NEARBY);
  const value = (x, b, reach) => TRUTH + (x - b.x - b.w / 2) / (b.w / 2) * reach;
  const beamOf = (b) => ({ k: 0.88, w: b.phone ? 1.3 : 1.8 });
  function ticks(p, b, X, list) {
    for (const v of list) if (X(v) >= b.x - 1 && X(v) <= b.x + b.w + 1) p.label("x" + v, X(v), b.foot, fixed(v), { align: "c" });
  }

  function comb(p, s, b, j, X, y0, h, at, k) {
    const pitch = h / N, far = 2.6 * SD[j], x = s.x[j], cut = (v) => clamp(v, b.x, b.x + b.w), Y = (i) => y0 + (s.rank[j][i] + 0.5) * pitch;
    const w = clamp(pitch * 0.12, 0.45, 1), r = clamp(pitch * 0.27, 0.8, 3);
    p.as(NAME[j] + "pull", { from: null });
    for (let i = 0; i < N; i++) {
      const q = Math.min(1, Math.abs(x[i] - at) / far), end = X(x[i]), out = Math.max(b.x - end, end - b.x - b.w, 0), on = k * clamp(1 - out / 90, 0.16, 1);
      p.beam(cut(X(at)), Y(i), cut(end), Y(i), { w, core: on * (0.12 + 0.5 * q), glow: on * 0.05 * q, heat: 0 });
    }
    p.as(NAME[j], j ? { from: null } : undefined);
    for (let i = 0; i < N; i++) {
      const q = X(x[i]), on = q >= b.x - 1 && q <= b.x + b.w + 1 ? k : 0;
      p.point(cut(q), Y(i), { r, core: 1.5 * on, glow: 0.2 * on });
    }
  }

  const ONE = 3.3;
  const one = {
    id: "one", kind: (s) => (s.held ? "Average pull" : "One condition, one answer"), enter: 800, hold: 9400, after: 3700,
    drive: { shown: [[0, 0], [900, 1]], time: [[1500, 0], [6500, 5, "line"]] },
    at(s) {
      const swing = Math.exp(-2.4 * s.time) * (Math.cos(8.2 * s.time) + 0.29 * Math.sin(8.2 * s.time));
      if (s.theta === undefined) s.theta = s.means[0] - 1.9 * swing;
      s.pull = s.means[0] - s.theta;
    },
    figure: (s) => (s.held ? signed(s.pull, 2) : two(s.theta)),
    say(s) {
      if (Math.abs(s.pull) < 0.03) return "Each reading pulls toward itself. Here the pulls add to zero.";
      return "At " + two(s.theta) + " the readings pull " + (s.pull > 0 ? "right" : "left") + " by " + two(Math.abs(s.pull)) + " on average.";
    },
    note: N + " readings. The condition: the average of reading minus answer is zero.",
    draw(p, s, b) {
      const X = scale(b, ONE), x = X(s.theta);
      comb(p, s, b, 0, X, b.y, b.h, s.theta, s.shown);
      p.as("beam").beam(x, b.y - 6, x, b.y + b.h + 5, beamOf(b));
      p.me(X(s.x[0][0]), b.y + (s.rank[0][0] + 0.5) * b.h / N);
      ticks(p, b, X, [2, 3, 4, 5, 6, 7, 8]);
      const before = s.theta < Math.min(...s.x[0]) + 0.2;
      p.label("beam", x + (before ? -9 : 9), b.y, two(s.theta), { hot: true, align: before ? "r" : "l" });
    },
    touch: {
      key: "theta", min: TRUTH - 2.6, max: TRUTH + 2.6, step: 0.05, back: true, after: 4200, label: "The answer", hint: "Pull the beam and let go",
      at: (s, b) => [scale(b, ONE)(s.theta), b.y + b.h * 0.8],
      of: (x, y, s, b) => value(x, b, ONE),
      near: (x, y, s, b) => Math.abs(x - scale(b, ONE)(s.theta)) < 26 && y > b.y - 12 && y < b.y + b.h + 12,
      text: (s) => "answer " + two(s.theta) + ", average pull " + signed(s.pull, 2),
    },
  };

  const three = {
    id: "three", kind: "Three conditions, one unknown", enter: 1500, hold: 9800, after: 5600,
    drive: { zoom: [[2700, 0], [4300, 1]], join: [[4300, 0], [5600, 1]] },
    figure: (s) => two(s.even),
    say: (s) => "Three sources, three answers. Their pulls balance at " + two(s.even) + ".",
    note: (s) => "A says " + two(s.means[0]) + ", B " + two(s.means[1]) + ", C " + two(s.means[2]) + ". All three weigh the same.",
    draw(p, s, b) {
      const X = scale(b, s.wide * (NEARBY / s.wide) ** s.zoom), gap = b.phone ? 12 : 18 * p.z, h = (b.h - 2 * gap) / 3;
      const y = (j) => b.y + j * (h + gap), at = (j) => mix(s.means[j], s.even, s.join), reach = gap * 0.5 * s.join;
      for (let j = 0; j < 3; j++) comb(p, s, b, j, X, y(j), h, at(j), 1 - 0.45 * s.zoom);
      p.as("beam");
      for (let j = 0; j < 3; j++) p.beam(X(at(j)), y(j) - reach, X(at(j)), y(j) + h + reach, beamOf(b));
      p.as("left", { from: null });
      const miss = { tone: "amber", core: 2.4 * s.join, glow: 1.1 * s.join, heat: 0.7, w: b.phone ? 1.8 : 2.6 };
      for (let j = 0; j < 3; j++) p.beam(X(at(j)), y(j) + h / 2, X(s.means[j]), y(j) + h / 2, miss);
      p.me(clamp(X(s.x[0][0]), b.x, b.x + b.w), y(0) + (s.rank[0][0] + 0.5) * h / N);
      for (let j = 0; j < 3; j++) {
        const left = s.means[j] < s.even, x = X(s.means[j]) + (left ? -10 : 10);
        p.label(NAME[j], x, y(j) + h / 2, NAME[j] + " " + two(s.means[j]), { align: left ? "r" : "l", mid: true, hot: true });
      }
      if (s.zoom > 0.98) ticks(p, b, X, [3, 4, 5, 6, 7]);
      else p.label("left", b.x, b.foot, "low").label("right", b.x + b.w, b.foot, "high", { align: "r" });
    },
  };

  const rowsOf = (b) => (j) => b.y + (j + 0.55) * (b.phone ? 27 : clamp(b.h * 0.074, 30, 58));
  function under(b, n) {
    const y = rowsOf(b)(n - 1) + (b.phone ? 22 : 32), base = b.y + b.h;
    return { y, h: base - y, base };
  }
  const TURNS = 11, ROUND = 12;
  function coil(p, x0, x1, y, r, o) {
    const dir = x1 < x0 ? -1 : 1, len = Math.abs(x1 - x0), lead = Math.min(10, len * 0.12), body = len - 2 * lead;
    const n = TURNS * ROUND, lean = Math.min(r * 0.55, body / TURNS * 0.7);
    const wire = each(n + 1, (i) => {
      const th = 2 * Math.PI * i / ROUND;
      return [x0 + dir * (lead + body * i / n + Math.sin(th) * lean), y + Math.cos(th) * r];
    });
    p.path([[x0, y], ...wire, [x1, y]], o);
  }
  function springs(p, s, b, X, theta, means, w, o) {
    const row = rowsOf(b), total = Math.max(energy(means, w, theta), o.floor), most = Math.max(...w), tall = (b.phone ? 7 : 10) * p.z;
    means.forEach((m, j) => {
      const share = w[j] * (m - theta) ** 2 / total, stiff = w[j] / most, y = row(j), left = m < theta;
      const last = j === 3, tone = last ? "amber" : "white", k = last ? o.come : 1;
      p.as(NAME[j] + "coil", { from: last ? null : o.fresh ? NAME[j] + "pull" : undefined });
      const wire = { tone, core: k * (0.24 + 1.6 * share), glow: k * (0.04 + 0.8 * share), heat: 0.6 * share, w: (b.phone ? 0.7 : 0.9) + 0.6 * stiff };
      coil(p, X(m), X(theta), y, tall * (0.35 + 0.65 * Math.sqrt(stiff)), wire);
      p.as(NAME[j], { from: last ? null : undefined }).point(X(m), y, { r: b.phone ? 3 : 4, core: 1.8 * k, glow: 0.8 * k, tone, heat: 0.5 });
      const x = X(m) + (left ? -1 : 1) * (last ? 24 : 10) * p.z;
      p.label(NAME[j], x, y, NAME[j] + " " + two(m), { align: left ? "r" : "l", mid: true, tone: last ? "amber" : undefined, k: k * (o.seen === undefined ? 1 : o.seen) });
    });
  }

  const RISE = 0.95, topOf = (s) => energy(s.three, EVEN, s.even) + 3 * RISE * RISE;
  const valley = {
    id: "valley", kind: "The least that is left", enter: 1300, hold: 10000, after: 3500,
    drive: { show: [[900, 0], [2100, 1]], off: [[1900, -0.86], [2200, -0.86], [3700, 0]] },
    at(s) {
      s.theta = s.even + s.off;
      s.q = energy(s.three, EVEN, s.theta);
      s.floor = energy(s.three, EVEN, s.even);
    },
    figure: (s) => two(s.q),
    say: (s) => (Math.abs(s.off) < 0.005
      ? "No value makes all three pulls zero. This one misses least."
      : "At " + two(s.theta) + " the three squared pulls add to " + two(s.q) + "."),
    note: "The sum of the squared pulls: this is what GMM makes small.",
    draw(p, s, b) {
      const X = close(b), { base, h } = under(b, 3), top = topOf(s), Y = (v) => base - v / top * h, n = b.phone ? 90 : 150;
      springs(p, s, b, X, s.theta, s.three, EVEN, { floor: 0.25, fresh: true });
      p.as("floor", { from: null }).hairline(b.x, base, b.x + b.w, base);
      p.as("own", { from: null });
      for (const m of s.three) {
        const alone = each(81, (i) => { const v = TRUTH + NEARBY * (i / 40 - 1), q = (v - m) ** 2; return [X(v), q > top ? NaN : Y(q)]; });
        p.path(alone, { tone: "ice", core: 0.42 * s.show, glow: 0.02 * s.show, heat: 0, w: 0.65 });
      }
      const sum = each(n + 1, (i) => { const v = s.even + RISE * (2 * i / n - 1); return [X(v), Y(energy(s.three, EVEN, v))]; });
      p.as("valley", { from: null }).path(sum, { core: 1.8, glow: 0.75, heat: 0.6, w: b.phone ? 1.15 : 1.6, upto: s.show });
      p.as("beam").beam(X(s.theta), b.y - 4, X(s.theta), Y(s.q), { k: 0.55, w: b.phone ? 1 : 1.3 });
      const rest = { tone: "amber", core: 2.4 * s.show, glow: 1.2 * s.show, heat: 0.7, w: b.phone ? 1.8 : 2.6 };
      p.as("left").beam(X(s.even), base, X(s.even), Y(s.floor), rest);
      p.me(X(s.theta), Y(s.q));
      p.label("floor", X(s.even) + 9, base + 12, two(s.floor) + " stays", { tone: "amber", mid: true, k: b.foot - base < 20 ? 0 : s.show });
      ticks(p, b, X, [3, 4, 5, 6, 7]);
    },
    touch: {
      key: "off", min: -0.88, max: 0.88, step: 0.04, back: true, after: 3800, label: "The answer", hint: "Push the ball up the wall",
      at(s, b) { const { base, h } = under(b, 3); return [close(b)(s.theta), base - s.q / topOf(s) * h]; },
      of: (x, y, s, b) => value(x, b, NEARBY) - s.even,
      text: (s) => "answer " + two(s.theta) + ", squared pulls " + two(s.q),
    },
  };

  function railBox(b) {
    const m = b.phone ? 48 : b.W > 2000 ? 100 : 80;
    return [b.x + m, b.x + b.w - m, b.foot + (b.W > 2000 ? 11 : 8)];
  }
  const LENS = 1.05;
  const focus = {
    id: "weights", kind: "Typical miss of 400 answers", enter: 1700, hold: 11000, after: 1500,
    drive: { trust: [[2600, 0], [5200, 0.5]], seen: [[900, 0], [1500, 1]] },
    at(s) {
      s.all = answers(s, s.trust);
      s.miss = missOf(s.all);
      s.w = trust(s.thirds, s.trust);
      s.theta = balance(s.three, s.w);
    },
    figure: (s) => two(s.miss),
    say(s) {
      const v = two(s.miss) + ".";
      if (s.trust < 0.005) return "Equal trust in all three: a typical answer misses by " + v;
      if (Math.abs(s.trust - 0.5) < 0.005) return "Trust by precision: a typical answer misses by " + v;
      if (s.trust > 0.995) return "Trust in the best source alone: a typical miss of " + v;
      return (s.trust < 0.5 ? "Less trust in the noisy source" : "More trust in the best source") + ": a typical miss of " + v;
    },
    note: WORLDS + " simulated samples, each with three sources. Precision is one over the variance.",
    draw(p, s, b) {
      const X = scale(b, LENS), { y, base, h } = under(b, 3), tall = h * 0.4, n = b.phone ? 120 : 220, spot = (v) => (v - TRUTH + LENS) / (2 * LENS) * n;
      const d = math.density(s.all, TRUTH - LENS, TRUTH + LENS, n, 0.055), curve = (i) => base - tall - 5 - d[i] / 3.75 * (h - tall - 8);
      springs(p, s, b, X, s.theta, s.three, s.w, { floor: 0.2, seen: s.seen });
      p.as("beam").beam(X(s.theta), b.y - 4, X(s.theta), base, { core: 0.55, glow: 0.05, w: b.phone ? 0.9 : 1.2 });
      p.as("worlds", { from: "valley", lag: 0.7, curl: 0.15 });
      for (let i = 0; i < WORLDS; i++) p.mark(X(s.all[i]), base - tall, X(s.all[i]), base, (b.phone ? 0.55 : 0.85) * p.z, 0.32, 0.05, 0.2, 0, 0);
      const shape = each(n + 1, (i) => [X(TRUTH + LENS * (2 * i / n - 1)), curve(i)]);
      p.as("shape", { from: "own" }).path(shape, { k: (i) => 0.1 + 0.68 * Math.min(1, d[i] / 0.5), w: b.phone ? 1.1 : 1.5 });
      p.as("truth", { from: null }).dash(X(TRUTH), y, X(TRUTH), base + 4, { tone: "flat", core: 0.9, glow: 0, w: 0.6 });
      p.me(X(s.theta), curve(clamp(Math.round(spot(s.theta)), 0, n)));
      const away = TRUTH + s.miss, level = curve(Math.round(spot(away)));
      p.as("miss", { from: null }).beam(X(TRUTH), level, X(away), level, { tone: "amber", core: 1.9 * s.seen, glow: 0.7 * s.seen, heat: 0.6, w: b.phone ? 1.4 : 2 });
      p.label("miss", X(away) + 8 * p.z, level - 3, two(s.miss), { tone: "amber", up: true, k: level > y + 40 ? s.seen : 0 });
      const [x0, x1, ry] = railBox(b), middle = (x0 + x1) / 2;
      p.as("rail", { from: null }).hairline(x0, ry, x1, ry, { k: b.bare ? 0 : 0.28 });
      p.hairline(middle, ry - 5 * p.z, middle, ry + 5 * p.z, { k: b.bare ? 0 : 0.6, tone: "ice" });
      const right = s.theta < TRUTH ? s.seen : 0;
      p.label("truth", X(TRUTH) + 8, y - 2, "truth", { quiet: true, k: right });
      p.label("true", X(TRUTH) - 8, y - 2, "truth", { quiet: true, align: "r", k: s.seen - right });
      p.label("left", b.x, b.foot, "equal", { hot: s.trust < 0.25 });
      p.label("right", b.x + b.w, b.foot, b.phone ? "best" : "best alone", { align: "r", hot: s.trust > 0.75 });
    },
    touch: {
      key: "trust", min: 0, max: 1, step: 0.05, after: 5300, label: "Trust in the precise sources", hint: "Bring the answers into focus",
      at(s, b) { const [x0, x1, y] = railBox(b); return [mix(x0, x1, s.trust), y]; },
      of(x, y, s, b) {
        const [x0, x1] = railBox(b), v = (x - x0) / (x1 - x0);
        return Math.abs(v - 0.5) < 0.02 ? 0.5 : v < 0.01 ? 0 : v > 0.99 ? 1 : v;
      },
      text: (s) => "typical miss " + two(s.miss),
    },
  };

  const CRIT = 0.05, sized = (s) => fourth(s, REACH).J * 1.12, ruled = (s) => fourth(s, BIAS).J * 1.16;
  const bias = { key: "bias", min: -0.75, max: REACH, step: 0.05, label: "How far the fourth source is off" };
  const extra = {
    id: "fourth", kind: "A fourth condition", enter: 1500, hold: 10400, after: 3400, start: { bias: BIAS },
    drive: { come: [[1300, 0], [3600, 1]], seen: [[800, 0], [1400, 1]] },
    at(s) {
      s.off = s.bias * s.come;
      s.t = fourth(s, s.off);
      s.odd = math.chi2(s.t.J, 3) < CRIT;
    },
    figure: (s) => ({ text: "J " + fixed(s.t.J, 1), tone: s.odd ? "amber" : "" }),
    say: (s) => (s.odd ? "Four sources disagree: " : "Four sources fit together: ") + "a tension of " + fixed(s.t.J, 1) + " is left.",
    note: (s) => "The fourth source reads "
      + (Math.abs(s.off) < 0.005 ? "true here" : two(Math.abs(s.off)) + " too " + (s.off > 0 ? "high" : "low")) + ". We made it so.",
    draw(p, s, b) {
      const X = close(b), { base, h } = under(b, 4), most = sized(s), Y = (v) => base - v / most * h, n = b.phone ? 90 : 150;
      const t = s.t, old = tension(s.three, s.thirds), half = (c, v) => Math.sqrt(Math.max(0, v - c.J)) * c.se;
      springs(p, s, b, X, t.theta, [...s.three, s.means[3] + s.off], t.w, { floor: 3, come: s.come, seen: s.seen });
      const bowl = (c) => each(n + 1, (i) => {
        const v = c.theta + half(c, most) * (2 * i / n - 1);
        return [X(v), Y(c.J + ((v - c.theta) / c.se) ** 2)];
      });
      p.as("floor", { from: "rail" }).hairline(b.x, base, b.x + b.w, base);
      p.as("own", { from: "shape" }).path(bowl(old), { tone: "ice", core: 0.7, glow: 0.05, heat: 0, w: 0.8 });
      p.as("valley", { from: "worlds" }).path(bowl(t), { core: 1.8, glow: 0.75, heat: 0.6, w: b.phone ? 1.15 : 1.6 });
      p.as("beam").beam(X(t.theta), b.y - 4, X(t.theta), Y(t.J), { k: 0.5, w: b.phone ? 0.95 : 1.25 });
      p.as("left", { from: null }).beam(X(t.theta), base, X(t.theta), Y(t.J), { tone: "amber", core: 2.6, glow: 1.6, heat: 0.8, w: b.phone ? 2 : 3 });
      p.me(X(t.theta), Y(t.J));
      const side = t.theta < old.theta ? 1 : -1, k = clamp(s.come * 4, 0, 1), y = Math.min(base - 12, (base + Y(t.J)) / 2), x = X(t.theta);
      const wall = half(old, (base - y) / h * most), near = X(old.theta - side * wall), room = side * (X(old.theta + side * wall) - x);
      const inside = room > (b.phone ? 88 : b.W > 2000 ? 140 : 104), way = inside ? side : -side;
      const from = inside ? x : side > 0 ? Math.min(x, near) : Math.max(x, near), rim = X(old.theta + side * half(old, most));
      p.label("left", from + 14 * way * p.z, y, "tension " + fixed(t.J, 1), { tone: "amber", mid: true, align: way > 0 ? "l" : "r", k });
      const word = (b.phone ? "without D " : "without the fourth ") + fixed(old.J, 1);
      p.label("old", rim + 10 * side * p.z, Y(most) + 6, word, { tone: "ice", align: side > 0 ? "l" : "r", mid: true, k });
      ticks(p, b, X, [3, 4, 5, 6, 7]);
    },
    touch: {
      ...bias, after: 3700, hint: "Take the fourth source",
      at: (s, b) => [close(b)(s.means[3] + s.off), rowsOf(b)(3)],
      of: (x, y, s, b) => value(x, b, NEARBY) - s.means[3],
      text: (s) => "off by " + signed(s.bias, 2) + ", tension " + fixed(s.t.J, 1),
    },
  };

  const HIGH = 0.07, law = (x) => (x > 0 ? Math.sqrt(x) * Math.exp(-x / 2) / Math.sqrt(2 * Math.PI) : 0);
  function biasFor(s, J) {
    let lo = 0, hi = BIAS;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fourth(s, m).J < J) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  const test = {
    id: "test", kind: "Hansen\u2019s test", enter: 1900, hold: 11000, after: 2100, start: { bias: BIAS },
    drive: { show: [[1800, 0], [3000, 1]] },
    at(s) {
      s.J = fourth(s, s.bias).J;
      s.n = reached(s.tests, s.J);
    },
    figure: (s) => ({ text: s.n + " of " + WORLDS, tone: s.n < CRIT * WORLDS ? "amber" : "" }),
    say: (s) => "Of " + WORLDS + " samples with four true sources, " + (s.n || "none") + " reached " + fixed(s.J, 1) + ".",
    note: (s) => "The \u03c7\u00b2 curve gives " + often(math.chi2(s.J, 3)) + ". It never says which source is wrong.",
    draw(p, s, b) {
      const most = ruled(s), X = (v) => b.x + Math.min(v, most) / most * b.w, base = b.y + b.h, tip = b.y + b.h * HIGH;
      const bins = b.phone ? 44 : 72, step = most / bins, full = new Int32Array(bins), n = b.phone ? 110 : 200;
      const top = Math.max(WORLDS * step * 0.29, 1), Y = (v) => base - v / top * b.h * 0.94, r = clamp(Math.min(b.w / bins * 0.34, b.h * 0.94 / top * 0.42), 1.2, 6) / p.z;
      p.as("floor").hairline(b.x, base, b.x + b.w, base);
      p.as("worlds", { from: "valley", lag: 0.9, curl: 0.2 });
      const calm = { r, core: 0.62, glow: 0.03, heat: 0 }, rare = s.n < CRIT * WORLDS;
      const over = rare ? { r: r * 1.15, core: 2.4, glow: 1.3, heat: 0.7, tone: "amber" } : { r, core: 1.9, glow: 0.22, heat: 0.4 };
      for (let i = 0; i < WORLDS; i++) {
        const c = Math.min(bins - 1, Math.floor(s.tests[i] / step)), k = full[c]++;
        p.point(X((c + 0.5) * step), Y(k + 0.5), s.tests[i] >= s.J ? over : calm);
      }
      const at = (i) => most * (i / n) ** 1.6, high = (v) => WORLDS * step * law(v);
      const lit = (i) => s.show * (0.25 + 0.55 * Math.min(1, law(at(i)) / 0.03));
      p.as("law", { from: "own" }).path(each(n + 1, (i) => [X(at(i)), Y(high(at(i)))]), { tone: "ice", k: lit, w: b.phone ? 1.1 : 1.5 });
      p.as("left").beam(X(s.J), base, X(s.J), tip, { tone: "amber", core: 2.4, glow: 1.3, heat: 0.8, w: b.phone ? 1.4 : 2 });
      p.me(X(s.J), tip);
      const back = X(s.J) > b.x + b.w * 0.6;
      p.label("J", X(s.J) + (back ? -1 : 1) * 24 * p.z, tip, "ours " + fixed(s.J, 1), { align: back ? "r" : "l", mid: true, fig: true });
      const c0 = Math.floor(5.6 / step), room = Math.ceil((b.phone ? 88 : b.W > 2000 ? 210 : 156) / b.w * bins);
      const clear = Y(Math.max(high(5.6), ...full.subarray(c0, c0 + room + 1))) - 12;
      p.label("law", X(5.6) + 4, clear, "\u03c7\u00b2, 3 degrees" + (b.phone ? "" : " of freedom"), { tone: "ice", up: true, k: s.show });
      for (let v = 0; v < most; v += 10) p.label("x" + v, X(v), b.foot, v ? fixed(v) : "no tension", { align: v ? "c" : "l" });
    },
    touch: {
      ...bias, min: 0, max: BIAS, after: 3100, hint: "Make the fourth source honest",
      at: (s, b) => [b.x + Math.min(1, s.J / ruled(s)) * b.w, b.y + b.h * HIGH],
      of: (x, y, s, b) => biasFor(s, clamp((x - b.x) / b.w, 0, 1) * ruled(s)),
      text: (s) => "tension " + fixed(s.J, 1) + ", reached by " + test.figure(s).text,
    },
  };

  const film = { title: "Generalized method of moments", poster: "valley", make, pictures: [one, three, valley, focus, extra, test], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("gmm", film);
})();
