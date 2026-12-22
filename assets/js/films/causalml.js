(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, fixed, signed, pct, rng } = L;
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const small = (b) => b.small || b.w < 560;
  const zoom = (b) => clamp(b.W / 1440, 1, 1.7), one = (v) => fixed(v, 1), two = (v) => fixed(v, 2), odds = (p) => 1 / (1 + Math.exp(-p));

  const STUDIES = 1000, WORTH = 0.3, TIE = 2, SIZE = 200, NEAR = 0.03, WIDE = 0.3, BINS = 40, LOUD = 5.4, DEAR = 4;
  function chi(g, df) {
    const d = df / 2 - 1 / 3;
    for (;;) {
      const x = g.normal(), v = (1 + x / Math.sqrt(9 * d)) ** 3;
      if (v > 0 && Math.log(1 - g.uniform()) < x * x / 2 + d * (1 - v + Math.log(v))) return Math.sqrt(2 * d * v);
    }
  }
  function people(g) {
    const a = chi(g, SIZE - 1), b = g.normal(), c = chi(g, SIZE - 2), p = g.normal(), q = g.normal(), r = chi(g, SIZE - 3);
    return [a * a, a * b, b * b + c * c, a * p, b * p + c * q, p * p + q * q + r * r];
  }
  function study([xx, xv, vv, xe, ve, ee]) {
    const xd = TIE * xx + xv, dd = TIE * xd + TIE * xv + vv, xy = WORTH * xx + xe, dy = WORTH * xd + TIE * xe + ve, yy = WORTH * xy + WORTH * xe + ee;
    const det = dd * xx - xd * xd, kept = (dy * xx - xy * xd) / det, column = (xy * dd - dy * xd) / det;
    return { kept, lost: dy / dd, loud: Math.abs(column) / Math.sqrt((yy - kept * dy - column * xy) / (SIZE - 3) * dd / det) };
  }
  function studies(seed) {
    const g = rng(seed), all = each(STUDIES, () => study(people(g)));
    const at = (price) => {
      const heap = new Uint16Array(BINS);
      let near = 0, lost = 0;
      for (const q of all) {
        const v = q.loud > price ? q.kept : q.lost, c = Math.floor((v + WIDE) / (2 * WIDE) * BINS);
        if (q.loud <= price) lost++;
        if (Math.abs(v) < NEAR) near++;
        if (c >= 0 && c < BINS) heap[c]++;
      }
      return { near, lost, heap };
    };
    return { all, at, twice: at(0).heap };
  }
  function sieve(b) {
    const low = b.y + b.h, cut = b.y + b.h * 0.6;
    return { X: (v) => b.x + (v + WIDE) / (2 * WIDE) * b.w, Y: (t) => cut - Math.min(t, LOUD) / LOUD * (cut - b.y), H: (n) => low - n / 180 * b.h * 0.34, low, hand: b.x + b.w * 0.9, back: (y) => (cut - y) / (cut - b.y) * LOUD };
  }
  const selection = {
    id: "selection", enter: 1000, hold: 11000, after: 1800,
    drive: { fall: [[300, 0], [1900, 1]], heap: [[2000, 0], [2800, 1]], price: [[3300, 0], [6300, 2.5]] },
    at(s) { s.q = s.price < 0.01 ? s.studies.at(0) : s.studies.at(s.price); },
    kind: (s) => (s.heap ? "Studies of 1,000 that come near the truth" : "What the course truly adds"),
    figure: (s) => (s.heap ? { text: fixed(s.q.near), tone: s.q.near > 250 ? "up" : "amber" } : "0"),
    say(s) {
      const { near, lost } = s.q;
      if (!s.heap) return "A thousand studies measure a course that does nothing.";
      if (lost > 940) return fixed(lost) + " studies dropped the column. They agree, and they are wrong.";
      return "One study in " + fixed(STUDIES / near) + " sees that the course does nothing. " + (lost ? fixed(lost) + " dropped a column that looked useless." : "All of them keep the column.");
    },
    note: "Simulated studies of 200 people. Near means within 0.03. Asked twice: which column tells who goes?",
    draw(p, s, b) {
      const g = sieve(b), sm = small(b), y = g.Y(s.price), r = sm ? 1.25 : 1.9, { heap } = s.q;
      p.as("study", { by: "i", lag: 0.3 });
      s.studies.all.forEach((q, i) => {
        const u = ease(clamp((s.price - q.loud) / 0.3, 0, 1)), v = mix(q.kept, q.lost, u), on = ease(clamp(s.fall * 2 - i / STUDIES, 0, 1)), hit = Math.abs(q.loud > s.price ? q.kept : q.lost) < NEAR;
        p.point(g.X(v), mix(b.y, g.Y(q.loud), on), { r, tone: hit ? "up" : q.loud > s.price ? "white" : "amber", core: on * (hit ? 1.5 : 0.85), glow: on * (hit ? 0.3 : 0.1), heat: 0.2 });
      });
      p.as("floor", { from: null }).hairline(b.x, g.low, b.x + b.w, g.low);
      p.as("rule", { from: null }).dash(g.X(0), b.y, g.X(0), g.low, { tone: "ice", k: 0.55, w: 0.8 });
      p.as("bar", { from: null });
      const w = b.w / BINS;
      for (let c = 0; c < BINS; c++) { const x = b.x + (c + 0.5) * w, near = Math.abs(c + 0.5 - BINS / 2) < NEAR / WIDE * BINS / 2; p.mark(x, g.low, x, g.H(heap[c] * s.heap), w * 0.4, heap[c] && s.heap ? near ? 1.1 : 0.3 : 0, near ? 0.25 * s.heap : 0, 0.1, near ? 2 : 0, 0); }
      p.as("twice", { from: null }).path(each(BINS, (c) => [b.x + (c + 0.5) * w, g.H(s.studies.twice[c])]), { tone: "ice", k: 0.72 * s.heap, w: sm ? 1 : 1.5 });
      const on = clamp(s.heap * 2 - 1, 0, 1);
      p.as("price", { from: null }).beam(b.x, y, b.x + b.w, y, { k: 0.7 * on, w: sm ? 1.1 : 1.6 });
      p.me(mix(g.X(0), g.hand, ease(on)), mix(b.y, y, ease(on)));
      p.label("kept", b.x, y - 6 * p.z, "column kept", { up: true, k: on });
      p.label("lost", b.x, y + 5 * p.z, "column dropped", { tone: "amber", k: on * (s.price > 0.55 ? 1 : 0) });
      p.label("twice", g.X(-0.09), g.H(52) - 4 * p.z, "asked twice", { align: "r", up: true, tone: "ice", k: s.heap });
      for (const v of [-0.3, 0, 0.3]) p.label("x" + v, g.X(v), b.foot, v ? signed(v, 1) : "the truth: 0", { align: v < 0 ? "l" : v ? "r" : "c", hot: !v });
    },
    touch: {
      key: "price", min: 0, max: DEAR, step: 0.1, after: 6400, label: "How loud a column must be to stay", hint: "Raise the bar for the column",
      at: (s, b) => { const g = sieve(b); return [g.hand, g.Y(s.price)]; }, of: (x, y, s, b) => sieve(b).back(y),
      near: (x, y, s, b) => Math.abs(y - sieve(b).Y(s.price)) < 26 && x > b.x - 10 && x < b.x + b.w + 10,
      text: (s) => "bar at " + one(s.price) + ", " + s.q.near + " of 1,000 studies near the truth",
    },
  };

  const PULL = 1.5, AGES = 400;
  function law() {
    let e = 0, w = 0, ee = 0, ew = 0;
    for (let i = 0; i < AGES; i++) { const u = (2 * i + 1) / AGES - 1, c = odds(PULL * (3 * u * u - 1)), v = 20 - 5 * u * u; e += c / AGES; w += v / AGES; ee += c * c / AGES; ew += c * v / AGES; }
    const cov = e * w - ew, spread = ee - e * e, all = e * (1 - e);
    return { most: cov / all, mean: w, goes: e, once: (q) => q * cov / all, twice: (q) => q * q * cov / (all - spread + q * q * spread) };
  }
  function strip(b, most) {
    const sm = small(b), wide = Math.min(b.w, b.h * 2.6), x0 = b.x + (b.w - wide) / 2, low = Math.min(b.y + b.h - (sm ? 4 : 8), b.foot - 27);
    const inset = (at) => ({ x: x0 + wide * at, y: b.y + (sm ? 22 : 28), w: wide * 0.24, h: b.h * 0.24 }), c = inset(0.44), who = inset(0.76);
    return { X: (q) => x0 + (1 - q) * wide, Y: (v) => low - v / most * (low - b.y - 10), low, x0, wide, back: (x) => 1 - (x - x0) / wide, U: (q, u) => q.x + (u + 1) / 2 * q.w, W: (q, v) => q.y + q.h - v * q.h, c, who };
  }
  const orthogonal = {
    id: "orthogonal", enter: 1500, hold: 10500, after: 1700,
    drive: { left: [[2200, 1], [5400, 0.2]], seen: [[900, 0], [1900, 1]] },
    at(s) { s.a = s.law.once(s.left); s.c = s.law.twice(s.left); },
    kind: "What is still missed, in thousands a year",
    figure: (s) => ({ text: two(s.c), tone: s.c < 0.005 ? "up" : "" }),
    say(s) {
      if (s.left > 0.995) return "The machine knows nothing. One forecast or two, the miss is the same.";
      if (s.left < 0.005) return "Both forecasts are exact. Nothing is missed.";
      return pct(s.left) + " of both mistakes is left. Multiplied they cost " + two(s.c) + ", one alone " + two(s.a) + ".";
    },
    note: "The course truly adds 1.0. The machine forecasts pay, and who goes. Computed, not simulated.",
    draw(p, s, b) {
      const g = strip(b, s.law.most), sm = small(b), x = g.X(s.left), w = sm ? 1.3 : 2, n = 60;
      p.as("floor", { from: "floor" }).beam(g.x0, g.low, g.x0 + g.wide, g.low, { k: 0.5, w: sm ? 1 : 1.4 });
      p.as("once", { from: "price" }).beam(g.X(1), g.Y(s.law.most), g.X(0), g.low, { tone: "amber", k: 0.62 * s.seen, w });
      p.as("twice", { from: "twice" }).path(each(n + 1, (i) => [g.X(1 - i / n), g.Y(s.law.twice(1 - i / n))]), { tone: "ice", k: 0.8 * s.seen, w });
      p.as("fall", { from: "rule" }).dash(x, g.low, x, g.Y(s.a), { tone: "amber", k: 0.6 * s.seen, w: 0.8, on: 3, off: 4 });
      p.as("miss", { from: null }).beam(x, g.low, x, g.Y(s.c), { tone: "ice", k: 0.9 * s.seen, w: w * 1.3 });
      p.as("plane", { from: null }).point(x, g.Y(s.a), { r: sm ? 3 : 4.6, tone: "amber", k: 0.95 * s.seen });
      const m = sm ? 24 : 36, curves = [[g.c, (u) => 1 - u * u, (s.law.mean - 15) / 5], [g.who, (u) => odds(PULL * (3 * u * u - 1)), s.law.goes]], guess = ([, truth, mean], u) => mean + (1 - s.left) * (truth(u) - mean);
      p.as("age", { from: "study" });
      for (const q of curves) for (let i = 0; i <= m; i++) { const u = 2 * i / m - 1, x1 = g.U(q[0], u); p.mark(x1, g.W(q[0], q[1](u)), x1, g.W(q[0], guess(q, u)), (sm ? 0.7 : 1) * p.z, 0.55 * s.seen, 0.12 * s.seen, 0, 4, 0); }
      p.as("guess", { from: "bar" });
      for (const q of curves) p.path(each(m + 1, (i) => [g.U(q[0], 2 * i / m - 1), g.W(q[0], guess(q, 2 * i / m - 1))]), { k: 0.75 * s.seen, w: sm ? 1 : 1.5 });
      p.me(x, g.Y(s.c));
      p.label("once", g.X(0.44) + 9 * p.z, g.Y(s.law.once(0.44)), "pay alone", { up: true, tone: "amber", k: s.seen });
      const free = (from, to) => clamp(Math.max(from - x, x - to) / (8 * p.z) - 0.5, 0, 1), left = g.X(0.6) - 17 * p.z;
      p.label("twice", left, g.Y(s.law.twice(0.6)) + 8 * p.z, "both", { align: "r", tone: "ice", k: s.seen * free(left - 32 * p.z, left) });
      p.label("floor", g.X(0.94), g.low - 5 * p.z, "no miss", { up: true, quiet: true, k: free(g.X(0.94), g.X(0.94) + 50 * p.z) });
      p.label("pay", g.c.x + g.c.w / 2, b.y, "pay, by age", { align: "c", k: s.seen });
      p.label("who", g.who.x + g.who.w, b.y, "who goes", { align: "r", k: s.seen });
      p.label("times", g.c.x + g.c.w + g.wide * 0.04, g.c.y + g.c.h / 2, "\u00d7", { align: "c", mid: true, fig: true, tone: "amber", k: s.seen });
      p.label("none", g.x0, b.foot, "knows nothing", { quiet: true });
      p.label("all", g.x0 + g.wide, b.foot, "knows everything", { align: "r", quiet: true });
    },
    touch: {
      key: "left", min: 0, max: 1, step: 0.02, after: 5500, label: "Share of both mistakes that is left", hint: "Teach the machine: bring it down",
      at: (s, b) => { const g = strip(b, s.law.most); return [g.X(s.left), g.Y(s.law.twice(s.left))]; }, of: (x, y, s, b) => strip(b, s.law.most).back(x),
      text: (s) => pct(s.left) + " of both mistakes left, pay alone misses " + two(s.a) + ", both " + two(s.c),
    },
  };

  const CROWD = 2000, HARD = 3;
  function office(seed, voice) {
    const g = rng(seed), h = rng(voice), who = each(CROWD, () => {
      const u = 2 * g.uniform() - 1, last = g.normal(), q = g.uniform();
      return { u, last, bar: 3 * u * u - 1 - 0.5 * u, luck: Math.log(q / (1 - q)) };
    });
    for (const q of who) q.pay = 20 - 5 * q.u * q.u + 2 * q.last + Math.sqrt(5) * h.normal();
    const at = (pull) => {
      const w = new Float64Array(CROWD), went = new Uint8Array(CROWD), sum = [0, 0], sq = [0, 0], pay = [0, 0], n = [0, 0], top = [0, 0];
      let loud = 0;
      who.forEach((q, i) => {
        const v = pull * (q.bar - 0.3 * q.last), k = q.luck < v ? 1 : 0;
        went[i] = k; w[i] = 1 + Math.exp(k ? -v : v);
        n[k]++; sum[k] += w[i]; sq[k] += w[i] * w[i]; pay[k] += w[i] * (q.pay + k * (1 - 1.5 * q.u));
        if (!k && w[i] > top[0]) { top[0] = w[i]; loud = i; }
      });
      return { w, went, stayed: n[0], voices: sum[0] * sum[0] / sq[0], loud, share: top[0] / sum[0], answer: pay[1] / sum[1] - pay[0] / sum[0] };
    };
    return { who, at };
  }
  function yard(b) {
    const wide = Math.min(b.w, b.h * 2.4), x0 = b.x + (b.w - wide) / 2, low = b.y + b.h - 18 * zoom(b), high = low - b.y - Math.min(small(b) ? 44 : 64 * zoom(b), b.h * 0.24);
    return { X: (u) => x0 + (u + 1) / 2 * wide, Y: (v) => low - v * high, back: (y) => { const v = clamp((low - y) / high, 0.02, 0.5); return Math.log((1 - v) / v); }, x0, wide };
  }
  const robust = {
    id: "robust", enter: 1600, hold: 10500, after: 1700,
    drive: { pull: [[2300, 0], [5800, HARD]], seen: [[900, 0], [1900, 1]] },
    at(s) { s.q = s.office.at(s.pull); s.real = 1; },
    kind: (s) => "Voices left among " + fixed(s.q.stayed) + " who stayed",
    figure: (s) => ({ text: fixed(s.q.voices), tone: s.q.voices < s.q.stayed / 10 ? "amber" : "" }),
    say(s) {
      const { stayed, voices, share, answer } = s.q;
      if (s.pull < 0.02) return "A coin decides who goes. " + fixed(stayed) + " stay, and each has one voice.";
      return fixed(stayed) + " stayed and speak like " + fixed(voices) + ". " + (share < 0.1 ? "The few of a rare age speak for many." : "This unlucky office finds " + one(answer) + ", the truth is 1.0.");
    },
    note: (s) => (s.q.share < 0.1 ? "Simulated: 2,000 people. A light is as large as the voice it needs." : "Simulated. An unlucky office: half of all such offices keep over 160 voices."),
    draw(p, s, b) {
      const g = yard(b), sm = small(b), { w, went, loud } = s.q, unit = sm ? 0.62 : 1.1, n = 70;
      p.as("crowd", { by: "x", lag: 0.4 });
      s.office.who.forEach((q, i) => {
        const r = unit * Math.sqrt(w[i]), k = went[i], big = clamp((w[i] - 6) / 60, 0, 1);
        p.point(g.X(q.u), g.Y(odds(q.luck + 0.3 * s.pull * q.last)), { r, tone: k ? "teal" : "white", core: s.seen * mix(k ? 0.5 : 0.75, 0.5, big), glow: s.seen * mix(0.05, 0.3, big), heat: 0 });
      });
      p.as("rule", { from: "twice" }).path(each(n + 1, (i) => { const u = 2 * i / n - 1; return [g.X(u), g.Y(odds(s.pull * (3 * u * u - 1 - 0.5 * u)))]; }), { tone: "ice", k: 0.85 * s.seen, w: sm ? 1.3 : 2 });
      p.me(g.X(0), g.Y(odds(-s.pull)));
      const left = s.office.who[loud].u < 0;
      p.label("loud", g.X(left ? -1 : 1), b.y, "one person: " + pct(s.q.share), { align: left ? "l" : "r", hot: true, k: s.q.share > 0.05 ? s.seen : 0 });
      p.label("stay", g.X(0), b.y, "stayed", { align: "c", k: sm && s.q.share > 0.05 ? 0 : s.seen });
      p.label("went", g.X(0), b.y + b.h - 16 * p.z, "went to the course", { align: "c", tone: "teal", k: s.seen * (s.pull < 1.5 ? 1 : 0) });
      for (const v of [20, 40, 60]) p.label("x" + v, g.X((v - 40) / 20), b.foot, v === 40 ? "40 years old" : String(v), { align: v < 40 ? "l" : v > 40 ? "r" : "c" });
    },
    touch: {
      key: "pull", min: 0, max: HARD, step: 0.05, after: 5900, label: "How strongly the office chooses", hint: "Bend the rule: choose harder",
      at: (s, b) => { const g = yard(b); return [g.X(0), g.Y(odds(-s.pull))]; }, of: (x, y, s, b) => yard(b).back(y),
      text: (s) => s.q.stayed + " stayed and speak like " + fixed(s.q.voices) + ", answer " + one(s.q.answer),
    },
  };

  const HALF = 1000, RING = 0.2, GRID = 15, EDGE = 0.1;
  function land(seed) {
    const g = rng(seed), maps = each(2, () => each(HALF, () => { const x = g.uniform(), y = g.uniform(), k = g.uniform() < 0.5 ? 1 : 0; return { x, y, k, pay: 20 - 5 * (2 * x - 1) ** 2 + 3 * g.normal() + k }; }));
    const gain = (half, x, y) => {
      const n = [0, 0], sum = [0, 0];
      for (const q of maps[half]) if ((q.x - x) ** 2 + (q.y - y) ** 2 < RING * RING) { n[q.k]++; sum[q.k] += q.pay; }
      return { n: n[0] + n[1], gain: sum[1] / n[1] - sum[0] / n[0] };
    };
    const spot = (i) => EDGE + (1 - 2 * EDGE) * i / (GRID - 1), cells = each(2, (half) => each(GRID * GRID, (i) => gain(half, spot(i % GRID), spot(Math.floor(i / GRID))).gain));
    const top = cells[0].reduce((a, v, i) => (v > cells[0][a] ? i : a), 0);
    return { maps, gain, spot, cells, best: [spot(top % GRID), spot(Math.floor(top / GRID))] };
  }
  function sheets(b) {
    const tall = b.h > b.w, head = b.W > 2000 ? 30 : 20, gap = small(b) ? 28 : 60, side = tall ? Math.min(b.w * 0.74, (b.h - gap - head) / 2) : Math.min((b.w - gap) / 2, b.h - head), x0 = tall ? b.x : b.x + (b.w - 2 * side - gap) / 2;
    const at = [0, 1].map((k) => (tall ? [x0, b.y + head + k * (side + gap)] : [x0 + k * (side + gap), b.y + head]));
    return { tall, side, at, P: (k, x, y) => [at[k][0] + x * side, at[k][1] + (1 - y) * side] };
  }
  const honest = {
    id: "honest", enter: 1700, hold: 10500, after: 1900, start: {},
    drive: { seen: [[900, 0], [2100, 1]], hunt: [[2300, 0], [3700, 1]], other: [[3900, 0], [5000, 1]] },
    at(s) {
      if (s.x === undefined) s.x = mix(0.5, s.land.best[0], s.hunt);
      if (s.y === undefined) s.y = mix(0.5, s.land.best[1], s.hunt);
      s.q = [0, 1].map((k) => s.land.gain(k, s.x, s.y));
    },
    kind: "Gain in this ring, in thousands a year",
    figure: (s) => ({ text: signed(s.q[0].gain, 1), tone: Math.abs(s.q[0].gain - 1) > 0.5 ? "amber" : "" }),
    say(s) {
      const a = one(s.q[0].gain), c = one(s.q[1].gain);
      if (!s.other) return "Everybody here gains exactly 1.0. Find the group that gains most.";
      return "Everybody gains exactly 1.0. In this ring one half shows " + a + ", the other " + c + ".";
    },
    note: "Simulated: a coin sends half of 2,000 people. The first 1,000 draw the map, the others test it.",
    draw(p, s, b) {
      const g = sheets(b), sm = small(b), cell = g.side / GRID;
      p.as("cell", { from: "crowd", lag: 0.4 });
      s.land.cells.forEach((map, k) => map.forEach((v, i) => {
        const [x, y] = g.P(k, s.land.spot(i % GRID), s.land.spot(Math.floor(i / GRID))), u = clamp(v / 2.4, 0, 1.1), on = k ? s.other : s.seen;
        p.point(x, y, { r: cell * 0.46 * Math.sqrt(u) / p.z, tone: k ? "ice" : "white", core: on * (0.08 + 0.9 * u * u), glow: on * 0.35 * u ** 3, heat: 0.3 * u });
      }));
      p.as("ring", { from: "rule" });
      const turn = (i) => [s.x + RING * Math.cos(i * Math.PI / 24), s.y - RING * Math.sin(i * Math.PI / 24)], inside = (i) => turn(i + 0.5).every((v) => v > -0.01 && v < 1.01);
      [0, 1].forEach((k) => p.path(each(49, (i) => g.P(k, ...turn(i))), { k: (i) => (inside(i) ? 0.85 * (k ? s.other : s.seen) : 0), tone: k ? "ice" : "white", w: sm ? 1.1 : 1.7 }));
      p.me(...g.P(0, s.x, s.y));
      [0, 1].forEach((k) => {
        const [x, y] = g.at[k], on = k ? s.other : s.seen;
        p.label("half" + k, x, y - 3 * p.z, k ? "the other half" : "one half", { up: true, tone: k ? "ice" : undefined, k: on });
        if (k) for (const [q, word] of [[0, "young"], [1, "old"]]) p.label(word, x + q * g.side, y + g.side + 5 * p.z, word, { align: q ? "r" : "l", quiet: true, k: on });
        if (k && b.x + b.w - x - g.side > 76 * p.z) for (const [q, word] of [[0, "much school"], [1, "little"]]) p.label(word, x + g.side + 8 * p.z, y + q * g.side, word, { up: !!q, quiet: true, k: on });
        p.label("gain" + k, x + g.side + (g.tall ? 14 : 0), y + (g.tall ? g.side / 2 : -3 * p.z), signed(s.q[k].gain, 1), { fig: true, mid: g.tall, up: !g.tall, align: g.tall ? "l" : "r", tone: k ? "ice" : undefined, k: on });
      });
    },
    touch: {
      key: "x", key2: "y", limits: { x: [EDGE, 1 - EDGE], y: [EDGE, 1 - EDGE] }, step: 0.04, step2: 0.04, after: 5100, label: "Where the ring lies on the map", hint: "Move the ring: hunt for the largest gain",
      at: (s, b) => sheets(b).P(0, s.x, s.y),
      of: (x, y, s, b) => { const g = sheets(b); return { x: (x - g.at[0][0]) / g.side, y: 1 - (y - g.at[0][1]) / g.side }; },
      near: (x, y, s, b) => { const g = sheets(b); return x > g.at[0][0] - 8 && x < g.at[0][0] + g.side + 8 && y > g.at[0][1] - 8 && y < g.at[0][1] + g.side + 8; },
      text: (s) => "first half " + signed(s.q[0].gain, 1) + ", other half " + signed(s.q[1].gain, 1),
    },
  };

  const SENT = 1000, FIRST = 25, TRUE = 0.2, DAWN = 60;
  function campaign(seed) {
    const g = rng(seed), n = [0, 0, 0, 0], yes = [0, 0, 0, 0], sent = each(4, () => new Uint16Array(SENT + 1)), said = each(4, () => new Uint16Array(SENT + 1));
    for (let t = 1; t <= SENT; t++) {
      let k = (t - 1) % 4;
      if (t > 4 * FIRST) { k = 0; for (let j = 1; j < 4; j++) if (yes[j] / n[j] > yes[k] / n[k]) k = j; }
      n[k]++;
      if (g.uniform() < TRUE) yes[k]++;
      for (let j = 0; j < 4; j++) { sent[j][t] = n[j]; said[j][t] = yes[j]; }
    }
    const rank = each(4, (k) => k).sort((a, b) => n[b] - n[a] || a - b);
    const share = (k, t) => { const i = Math.floor(t), of = (j) => said[k][j] / Math.max(1, sent[k][j]); return i < t ? mix(of(i), of(i + 1), t - i) : of(i); };
    return { sent, said, rank, share };
  }
  function files(b) {
    const right = small(b) ? 88 : 130, wide = b.w - right;
    return { X: (t) => b.x + Math.sqrt(t / SENT) * wide, Y: (v) => b.y + b.h - clamp((v - 0.06) / 0.34, 0, 1) * b.h, back: (x) => SENT * clamp((x - b.x) / wide, 0, 1) ** 2, wide };
  }
  const letters = {
    id: "letters", enter: 1700, hold: 10500, after: 1700,
    drive: { t: [[900, DAWN], [2600, 4 * FIRST, "line"], [5800, SENT, "line"]] },
    at(s) {
      s.now = clamp(Math.round(s.t), DAWN, SENT);
      const c = s.campaign, q = c.rank.map((k) => ({ k, n: c.sent[k][s.now], v: c.share(k, s.now) }));
      s.rows = [...q].sort((a, b2) => b2.n - a.n || c.rank.indexOf(a.k) - c.rank.indexOf(b2.k));
      s.least = s.rows[3]; s.lead = s.rows[0];
    },
    kind: (s) => (s.now <= 100 ? "Letters sent so far" : "Answers to the letter sent least"),
    figure: (s) => (s.now <= 100 ? fixed(s.now) : { text: pct(s.least.v), tone: Math.abs(s.least.v - TRUE) > 0.03 ? "amber" : "" }),
    say(s) {
      if (s.now <= 100) return "Four letters, all equally good. Each goes to 25 people first.";
      return "All four letters are equally good. The one with bad luck is not sent again.";
    },
    note: "One simulated campaign. Over 4,000 such campaigns the letter sent least shows 13.2% instead of 20%.",
    draw(p, s, b) {
      const g = files(b), sm = small(b), c = s.campaign, n = 90, x = g.X(s.t);
      p.as("floor", { from: "ring" }).hairline(b.x, b.y + b.h, b.x + g.wide, b.y + b.h);
      p.as("truth", { from: null }).dash(b.x, g.Y(TRUE), x, g.Y(TRUE), { tone: "ice", k: 0.7, w: 0.9 });
      p.as("letter", { from: "cell" });
      c.rank.forEach((k, order) => {
        for (let i = 1; i <= n; i++) {
          const a = Math.max(DAWN, Math.min(s.t, Math.round(SENT * ((i - 1) / n) ** 2))), e = Math.max(DAWN, Math.min(s.t, Math.round(SENT * (i / n) ** 2))), on = e > a, asked = c.sent[k][Math.ceil(e)] > c.sent[k][Math.floor(a)];
          p.beam(g.X(a), g.Y(c.share(k, a)), g.X(e), g.Y(c.share(k, e)), { k: on ? (asked ? 0.85 : 0.42) : 0, tone: order ? "amber" : "white", w: sm ? 1.2 : 1.9 });
        }
      });
      p.as("end", { from: null });
      c.rank.forEach((k, order) => p.point(x, g.Y(c.share(k, s.t)), { r: sm ? 2.6 : 4, tone: order ? "amber" : "white", k: 0.8 }));
      p.me(x, g.Y(c.share(c.rank[0], s.t)));
      const rows = s.rows.map((q) => ({ ...q, y: g.Y(q.v) })).sort((a, b2) => a.y - b2.y), gap = 17 * (sm ? 1 : p.z);
      for (let j = 0; j < 8; j++) for (let i = 1; i < 4; i++) { const d = gap - (rows[i].y - rows[i - 1].y); if (d > 0) { rows[i].y += d / 2; rows[i - 1].y -= d / 2; } }
      for (const q of rows) p.label("end" + q.k, x + 19 * p.z, q.y, pct(q.v) + " of " + q.n, { mid: true, tone: q.k === c.rank[0] ? undefined : "amber", hot: q.k === c.rank[0] });
      p.label("truth", b.x, g.Y(TRUE) + 5 * p.z, b.w < 320 ? "20%" : "truly 20%", { tone: "ice" });
      p.label("first", g.X(100), b.foot, "25 each", { align: "c" });
      p.label("last", g.X(SENT), b.foot, "1,000 letters", { align: "c" });
    },
    touch: {
      key: "t", min: 4 * FIRST, max: SENT, step: 20, after: 5900, label: "Letters sent so far", hint: "Send more letters, or call them back",
      at: (s, b) => { const g = files(b); return [g.X(s.t), g.Y(s.campaign.share(s.campaign.rank[0], s.t))]; }, of: (x, y, s, b) => files(b).back(x),
      text: (s) => s.now + " letters, " + s.rows.map((q) => pct(q.v) + " of " + q.n).join(", "),
    },
  };

  const SEED = "causal-36";
  const make = () => ({ studies: studies(SEED), law: law(), office: office("office-137275", "voice-664"), land: land("land-435"), campaign: campaign("letters-8571") });
  const pure = { SEED, people, studies, law, office, land, campaign, NEAR, STUDIES, BINS, WIDE, GRID, RING, EDGE, SENT, TRUE };

  const film = { title: "Causal machine learning", poster: "robust", make, pictures: [selection, orthogonal, robust, honest, letters], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("causalml", film);
})();
