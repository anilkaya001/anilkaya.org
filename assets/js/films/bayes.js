(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, math, rng } = L, { pdf } = math, { abs, cos, exp, floor, log, log10, max, min, round, sin, sqrt, PI } = Math;
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)), thin = (b) => (b.small ? 0.8 : 1);
  const digit = (text, i) => { const c = text.charCodeAt(i); return c - 35 - (c > 36) - (c > 92) - (c > 96); };
  const number = (text, i, k) => { let v = 0; for (let j = 0; j < k; j++) v = v * 89 + digit(text, i + j); return v; };

  const LOANS = 500, FAILS = 200, MOST = 1000, BURN = [0, 287, 455, 668, 890];
  const nextOne = (w) => (w > 0 ? FAILS * (1 + LOANS / w) : Infinity);
  function field(b) {
    const all = LOANS + MOST, rows = max(8, floor(sqrt(all * b.h / b.w))), c = min(b.w / (all / rows + 1.5), b.h / rows), top = b.y + (b.h - rows * c) / 2, seam = b.x + (LOANS / rows + 1) * c;
    return { rows, c, top, seam, spot: (i, x0) => [x0 + (floor(i / rows) + 0.5) * c, top + (i % rows + 0.5) * c] };
  }
  const loans = {
    id: "loans", enter: 900, hold: 11500, after: 500, start: {},
    drive: { made: [[100, 0], [2600, 500, "line"]], year: [[2900, 0], [4100, 1]], worth: [[5600, 0], [8200, 400]] },
    at(s) { s.one = nextOne(s.worth); s.asked = s.worth > 0.5 || s.held; },
    kind: (s) => (s.asked ? "The chance that the next loan fails" : s.year > 0.5 ? "Loans that failed within the year" : "Loans made this morning"),
    figure: (s) => (!s.asked ? (s.year > 0.5 ? "0 of 500" : fixed(s.made) + (round(s.made) === 1 ? " loan" : " loans")) : s.worth < 0.5 ? "0" : "1 in " + fixed(s.one)),
    say(s) {
      if (!s.asked) return s.year > 0.5 ? "Not one has failed. So the next one never will?" : "A bank lends to 500 firms of its best grade.";
      if (s.worth < 0.5) return "Counting alone says it can never happen.";
      return `Not one of 500 failed. An opinion worth ${fixed(s.worth)} has seen it happen.`;
    },
    note: (s) => (!s.asked ? "Every light is a loan." : s.worth < 0.5 ? "Nobody who lends money believes that." : "The opinion: one in 200. It counts like loans that were never made."),
    draw(p, s, b) {
      const { c, spot, seam } = field(b), r = max(1.1, c * 0.2) / p.z, waits = ceilOf(s.worth);
      p.as("loans", { from: null, by: "x", lag: 0.6 });
      for (let i = 0; i < LOANS; i++) { const [x, y] = spot(i, b.x), k = clamp(s.made - i, 0, 1); p.point(x, y, { r, core: k * 1.05, glow: k * 0.16, heat: 0 }); }
      p.as("opinion", { from: null });
      for (let i = 0; i < MOST; i++) {
        if (i >= waits && i % 8 && !BURN.includes(i)) continue;
        const [x, y] = spot(i, seam), k = clamp(s.worth - i, 0, 1), hot = BURN.includes(i);
        p.point(x, y, { r: hot ? r * 1.8 : r, tone: hot ? "amber" : "ice", core: k * (hot ? 2.8 : 0.5), glow: k * (hot ? 2.2 : 0.05), heat: hot ? 0.5 : 0 });
      }
      const [x, y] = this.touch.at(s, b);
      p.as("edge", { from: null }).beam(x, field(b).top, x, field(b).top + field(b).rows * c, { tone: "ice", w: 0.8, core: s.asked ? 0.7 : 0, glow: 0 });
      if (s.asked) p.me(x, y); else p.me(...spot(max(0, min(LOANS, ceilOf(s.made)) - 1), b.x));
      p.label("seen", b.x, b.foot, b.small ? "500 made" : "500 loans made", {});
      p.label("worth", max(seam, b.x), b.foot, s.worth < 0.5 ? "no opinion" : "an opinion worth " + fixed(s.worth), { tone: "ice", k: s.asked ? 1 : 0 });
    },
    touch: {
      key: "worth", min: 0, max: MOST, step: 5, after: 8400, label: "What the opinion is worth, in loans", hint: "Pull the opinion wider, or to nothing",
      at(s, b) { const { rows, c, top, seam } = field(b); return [seam + s.worth / rows * c, top + rows * c / 2]; },
      of(x, y, s, b) { const { rows, c, seam } = field(b); return (x - seam) / c * rows; },
      text: (s) => "an opinion worth " + fixed(s.worth) + " loans" + (s.worth < 0.5 ? ", no failure is possible" : ", 1 in " + fixed(s.one)),
    },
  };
  const ceilOf = (v) => floor(v + 0.999999);

  const RAYS = 160, PLANE = 0.285, WINDOW = 3.4;
  const missWith = (off, own) => { const w = own * own / (1 + own * own); return w * w + ((1 - w) * off) ** 2; };
  const lens = (b) => { const top = b.y + (b.small ? 20 : b.W > 2000 ? 40 : 28), tall = b.y + b.h - top - (b.h < 220 ? 6 : 0); return { X: (v) => b.x + b.w / 2 + v / WINDOW * b.w / 2, Y: (deep) => top + deep * PLANE * tall, U: (x) => (x - b.x - b.w / 2) / (b.w / 2) * WINDOW, deep: (y) => (y - top) / (PLANE * tall) }; };
  const wrong = (off) => { const v = fixed(abs(off), 1); return v === "1.0" ? "one error" : v + " errors"; };
  const focus = {
    id: "focus", enter: 1000, hold: 11500, after: 500, start: {},
    drive: { fall: [[100, 0], [1900, 1]], come: [[3000, 0], [5600, 1]], off: [[3000, 0], [6400, 0], [8200, 1]], own: [[3000, 1], [8200, 1]], walls: [[8200, 0], [9200, 1]] },
    at(s) { s.pull = s.come / (1 + s.own * s.own); s.miss = s.come > 0.999 ? missWith(s.off, s.own) : (1 - s.pull) ** 2 + (s.pull * s.off) ** 2; s.edge = sqrt(1 + 2 * s.own * s.own); },
    kind: "Squared miss, where no guess gives 1",
    figure: (s) => ({ text: fixed(s.miss, 2), tone: s.miss > 1.005 ? "amber" : "" }),
    say(s) {
      if (s.come < 0.02) return "Each estimate falls where chance lets it.";
      if (abs(s.miss - 1) < 0.005) return "On the wall a guess is worth exactly nothing.";
      if (s.miss > 1) return "Beyond the wall the guess does harm.";
      return abs(s.off) < 0.05 ? "A guess pulls them together, as a lens does light." : `Off by ${wrong(s.off)}, the guess still helps.`;
    },
    note: (s) => (s.come < 0.02 ? "The dashed line is the truth." : `Held as firmly as this, it may be off by ${fixed(s.edge, 1)}.`),
    draw(p, s, b) {
      const { X, Y } = lens(b), r = b.small ? 1.7 : 2.8, deep = 1 / max(s.pull, 1e-6), end = min(1 / PLANE, deep), h = s.held ? 1 : s.fall, walls = s.held ? 1 : s.walls, at = (z, d) => z + (s.off - z) * d * s.pull;
      p.as("truth", { from: null }).dash(X(0), b.y, X(0), b.y + b.h, { core: 0.5, glow: 0.02, w: 0.7 });
      p.as("rays", { from: null });
      for (const z of s.normals) p.beam(X(z), Y(0), X(at(z, end * h)), Y(end * h), { w: 0.6, core: 0.16 + 0.1 * s.come, glow: 0.01 });
      p.as("loans", { lag: 0.5, by: "x" });
      for (const z of s.normals) p.point(X(z), Y(0), { r, core: 0.95, glow: 0.12, heat: 0 });
      p.as("opinion", {});
      for (const z of s.normals) p.point(X(at(z, 1)), Y(min(1, h * end)), { r, tone: "ice", core: 1.7 * h, glow: 0.5 * h, heat: 0.2 });
      p.as("plane", { from: null }).hairline(b.x, Y(1), b.x + b.w, Y(1), { tone: "ice", k: 0.35 });
      const wall = (side) => each(41, (i) => { const d = 1 + i / 40 * (1 / PLANE - 1); return [X(side * sqrt(2 * d - 1)), Y(d)]; });
      p.as("walls", { from: null }).path(wall(-1), { tone: "amber", core: 0.95 * walls, glow: 0.12 * walls, w: thin(b) }).path(wall(1), { tone: "amber", core: 0.95 * walls, glow: 0.12 * walls, w: thin(b) });
      p.me(X(at(0, end)), Y(end));
      p.label("made", b.x, b.y, "estimates", {});
      p.label("said", s.off < 0 ? b.x + b.w : b.x, Y(1) + (b.small ? 5 : 8), b.w < 290 ? "after" : "after the guess", { tone: "ice", align: s.off < 0 ? "r" : "l", k: s.held ? 1 : clamp(3 * s.come - 1.4, 0, 1) });
      p.label("truth", X(0) + (b.small ? 7 : 12), b.y, "the truth", { hot: true });
      for (const v of [-3, 0, 3]) p.label("x" + v, X(v), b.foot, fixed(v), { align: "c" });
    },
    touch: {
      key: "off", key2: "own", limits: { off: [-3, 3], own: [0.3, 1.5] }, step: 0.05, step2: -0.05, after: 9300, label: "Where the guess lies, and how firmly it is held", hint: "Move the focus: how wrong may it be?",
      at: (s, b) => { const { X, Y } = lens(b); return [X(s.off), Y(1 + s.own * s.own)]; },
      of: (x, y, s, b) => { const { U, deep } = lens(b); return { off: U(x), own: sqrt(max(0.01, deep(y) - 1)) }; },
      text: (s) => "a guess off by " + fixed(abs(s.off), 2) + " errors, held within " + fixed(s.own, 2) + ", the squared miss is " + fixed(s.miss, 2),
    },
  };

  const SEEN = 3;
  const tall = (x, r) => log10(pdf(x / sqrt(1 + r)) / sqrt(1 + r)), oddsOf = (wide) => { const r = 10 ** (2 * wide); return exp(SEEN * SEEN / 2 * r / (1 + r)) / sqrt(1 + r); };
  const often = (odds) => { const v = max(odds, 1 / odds); return fixed(v, v < 9.95 ? 1 : 0); };
  const scale = (b) => ({ X: (x) => b.x + b.w / 2 + x / 6.4 * b.w / 2, Y: (v) => b.y - (v + 0.32) / 4.1 * b.h, V: (y) => -(y - b.y) / b.h * 4.1 - 0.32, last: -4.42 });
  const bets = {
    id: "bets", enter: 1000, hold: 11500, after: 500, start: {},
    drive: { none: [[100, 0], [1300, 1]], some: [[2300, 0], [3600, 1]], wide: [[5200, 0.477], [8600, 3]] },
    at(s) { s.r = 10 ** (2 * s.wide); s.odds = oddsOf(s.wide); s.on = s.some > 0.5 || s.held; },
    kind: (s) => (!s.on ? "An estimate, three errors from zero" : abs(log(s.odds)) < 0.06 ? "Odds for an effect, and against it" : s.odds >= 1 ? "Odds for an effect" : "Odds against an effect"),
    figure: (s) => (!s.on ? "t = 3" : { text: often(s.odds) + " to 1", tone: s.odds < 0.95 ? "amber" : "" }),
    say(s) {
      if (!s.on) return "Without any effect it would hardly ever land there.";
      if (abs(log(s.odds)) < 0.06) return "The same estimate, and it says nothing at all.";
      return s.odds > 1 ? "A bet on real effects explains it better." : "Pressed flat to be neutral, the bet on an effect loses.";
    },
    note: (s) => (!s.on ? "Each line down is ten times less likely." : `The bet allows effects of about ${fixed(10 ** s.wide)} error${round(10 ** s.wide) === 1 ? "" : "s"}. The estimate never moved.`),
    draw(p, s, b) {
      const { X, Y, last } = scale(b), n = 90, at = (i) => -6.4 + 12.8 * i / n, floorY = b.y + b.h, shut = (y) => min(y, floorY);
      p.as("scale", { from: null });
      for (let k = 1; k <= 4; k++) p.hairline(b.x, Y(-k - 0.399), b.x + b.w, Y(-k - 0.399), { k: 0.1 });
      const bell = (r, k) => each(n + 1, (i) => [X(at(i)), shut(mix(floorY, Y(tall(at(i), r)), k))]);
      const none = bell(0, s.none), some = bell(s.r, s.on && s.held ? 1 : s.some);
      p.as("loans", { from: "loans" }).path(none, { core: 1, glow: 0.18, w: 1.2 * thin(b) });
      p.as("fill", { from: null }).area(none, floorY, { core: 0.09, glow: 0.02, gap: b.small ? 4 : 7 });
      p.as("opinion", { from: "opinion" }).path(some, { tone: "ice", core: 1, glow: 0.22, w: 1.2 * thin(b) });
      p.as("fill1", { from: null }).area(some, floorY, { tone: "ice", core: 0.1, glow: 0.02, gap: b.small ? 4 : 7 });
      const x = X(SEEN), a = Y(max(last, tall(SEEN, 0))), c = Y(max(last, tall(SEEN, s.r))), k = s.held ? 1 : s.some, r = b.small ? 3 : 4.6;
      p.as("seen", { from: null }).beam(x, b.y, x, floorY, { w: 0.8, core: 0.5, glow: 0.02 });
      p.as("gap", { from: null }).beam(x, a, x, mix(a, c, k), { tone: s.odds >= 1 ? "ice" : "amber", w: b.small ? 3 : 5, core: 1.6 * k, glow: 0.7 * k });
      p.as("two", { from: null }).point(x, a, { r, core: 2.4, glow: 1 }).point(x, mix(a, c, k), { r, tone: "ice", core: 2.4 * k, glow: 1.2 * k, heat: 0.4 });
      p.me(X(0), s.on ? Y(tall(0, s.r)) : Y(tall(0, 0)) + (1 - s.none) * (floorY - Y(tall(0, 0))));
      const past = Y(tall(5.7, s.r));
      (b.small ? ["0.1", "0.01", "0.001"] : ["a tenth", "a hundredth", "a thousandth"]).forEach((t, i) => { const y = Y(-1.399 - i) - (b.small ? 3 : 5); p.label("s" + i, b.x + b.w, y, t, { align: "r", up: true, k: clamp(abs(y - 8 - past) / 4 - 1.7, 0, 1) }); });
      p.label("seen", x + (b.small ? 7 : 12), b.y, "the estimate", {});
      p.label("none", X(-1.1) - (b.small ? 6 : 10), Y(tall(1.1, 0)), "no effect", { align: "r", up: true });
      p.label("some", b.x, min(floorY - (b.small ? 8 : 6), mix(floorY, Y(tall(6.4 - 830 / b.w, s.r)), k) - (b.small ? 5 : 8)), "an effect", { up: true, tone: "ice", k });
      for (const v of [-6, -3, 0, 3, 6]) p.label("x" + v, X(v), b.foot, fixed(v), { align: "c", hot: v === 3 });
    },
    touch: {
      key: "wide", min: 0, max: 3.3, step: 0.01, after: 8800, label: "How wide the bet is", hint: "Press the wide bell flat",
      at: (s, b) => { const { X, Y } = scale(b); return [X(0), Y(tall(0, s.r))]; },
      of(x, y, s, b) { const h = 10 ** scale(b).V(y), q = 1 / (2 * PI * h * h) - 1; return q > 1 ? log10(q) / 2 : 0; },
      text: (s) => "a bet on effects of " + fixed(10 ** s.wide) + " errors, " + (s.odds >= 1 ? fixed(s.odds, 1) + " to 1 for" : fixed(1 / s.odds, 1) + " to 1 against"),
    },
  };

  const DEEP = -4, SPREAD = 3, SMALL = 9, WARM = 100, KEPT = 500, STEP = 0.3, HOPS = 10, STOPS = 8, NECK = math.cdf(DEEP / SPREAD);
  function walk(open, seed) {
    const g = rng(seed), a = 1 - open, out = [];
    let low = 0;
    for (let w = 0; w < 4; w++) {
      const q = new Float64Array(SMALL + 1), t = new Float64Array(SMALL + 1), m = new Float64Array(SMALL + 1), f = new Float64Array(SMALL + 1);
      for (let j = 0; j <= SMALL; j++) q[j] = g.normal();
      const hill = (u, slope) => {
        const e = exp(-a * u[0]);
        let sum = 0;
        for (let j = 1; j <= SMALL; j++) { sum += u[j] * u[j]; slope[j] = -e * u[j]; }
        slope[0] = -u[0] / 9 - SMALL / 2 * a + a * e * sum / 2;
        return -u[0] * u[0] / 18 - SMALL / 2 * a * u[0] - e * sum / 2;
      };
      for (let i = 0; i < WARM + KEPT; i++) {
        let from = hill(q, f), to = 0;
        for (let j = 0; j <= SMALL; j++) { m[j] = g.normal(); from -= m[j] * m[j] / 2; t[j] = q[j]; m[j] += STEP / 2 * f[j]; }
        for (let h = 1; h <= HOPS; h++) {
          for (let j = 0; j <= SMALL; j++) t[j] += STEP * m[j];
          to = hill(t, f);
          for (let j = 0; j <= SMALL; j++) m[j] += (h < HOPS ? STEP : STEP / 2) * f[j];
        }
        for (let j = 0; j <= SMALL; j++) to -= m[j] * m[j] / 2;
        if (log(g.uniform()) < to - from) q.set(t);
        if (i >= WARM) { if (q[0] < DEEP) low++; if (i % 4 === 0) out.push(q[0], q[1]); }
      }
    }
    return { dots: Float64Array.from(out), low: low / (4 * KEPT) };
  }
  const WALL = 2, V0 = -9.5, V1 = 9;
  const cave = (b, open) => { const a = 1 - open, wide = 2.6 * exp(2.6 * a); return { X: (z) => b.x + b.w / 2 + z / wide * b.w / 2, Y: (v) => b.y + b.h * (V1 - v) / (V1 - V0), wall: (v) => WALL * exp(a * v / 2), a, wide }; };
  const neck = {
    id: "neck", enter: 1000, hold: 9500, after: 500, start: {},
    drive: { seen: [[200, 0], [3600, 1, "line"]], known: [[4600, 0], [6000, 1]], open: [[0, 0]] },
    at(s) { s.stop = round(s.open * STOPS); s.run = s.runs[s.stop]; },
    kind: "Share of the neck in what four walkers report",
    figure: (s) => ({ text: fixed(100 * s.run.low, s.run.low < 0.0995 ? 1 : 0) + "%", tone: s.run.low < 0.02 && (s.known > 0.5 || s.held) ? "amber" : "" }),
    say(s) {
      if (s.known < 0.5 && !s.held) return "Four walkers explore a hill. They agree.";
      if (s.run.low === 0) return "All four agree, and not one has been in the neck.";
      return s.run.low < 0.075 ? "The neck opens, and some of them fall in." : "The same model, rewritten: they walk right in.";
    },
    note: (s) => (s.known < 0.5 && !s.held ? "Each light is one report." : `In truth ${fixed(100 * NECK, 1)}%${s.stop ? ". The walkers are no better." : " lies below the line."}`),
    draw(p, s, b) {
      const c = cave(b, s.open), { X, Y } = c, n = 70, r = b.small ? 1.6 : 2.6, k = s.held ? 1 : s.known, d = s.run.dots, m = d.length / 2, edge = (side) => each(n + 1, (i) => { const v = mix(V0, V1, i / n); return [X(side * c.wall(v)), c.wall(v) < c.wide ? Y(v) : NaN]; });
      p.as("loans", { from: "loans", by: "y", lag: 0.5 });
      for (let i = 0; i < m; i++) { const v = d[2 * i], z = d[2 * i + 1] * exp((s.stop / STOPS - s.open) * v / 2), deep = v < DEEP, on = clamp((s.held ? 1 : s.seen) * m - i, 0, 1), x = X(z), out = x < b.x || x > b.x + b.w; p.point(clamp(x, b.x, b.x + b.w), clamp(Y(v), b.y, b.y + b.h), { r, core: out ? 0 : on * (deep ? 2.4 : 0.85), glow: out ? 0 : on * (deep ? 1.1 : 0.1), heat: deep ? 0.7 : 0 }); }
      p.as("walls", { from: "opinion" }).path(edge(-1), { tone: "ice", core: 0.7 * k, glow: 0.08 * k, w: thin(b) }).path(edge(1), { tone: "ice", core: 0.7 * k, glow: 0.08 * k, w: thin(b) });
      p.as("line", { from: null }).dash(b.x, Y(DEEP), b.x + b.w, Y(DEEP), { tone: "amber", core: 0.8 * k, glow: 0.05 * k, w: 0.8 });
      const [x, y] = this.touch.at(s, b);
      p.me(k > 0.5 ? x : X(d[2 * (min(m, ceilOf(s.seen * m)) || 1) - 1]), k > 0.5 ? y : Y(d[2 * (min(m, ceilOf(s.seen * m)) || 1) - 2]));
      const left = X(-c.wall(DEEP)), free = left > b.x + (b.small ? 120 : 160);
      p.label("neck", left > b.x + 76 ? b.x : left + 8, Y(DEEP) + (b.small ? 5 : 8), "the neck", { tone: "amber", k });
      const high = X(-c.wall(8.4));
      p.label("top", b.x, b.y, "groups differ much", { k: free && (high < b.x || high > b.x + (b.small ? 120 : 160)) ? 1 : 0 });
      p.label("low", b.x, b.y + b.h - (b.small ? 16 : 20), "hardly at all", { k: free ? 1 : 0 });
    },
    touch: {
      key: "open", min: 0, max: 1, step: 0.125, after: 6200, label: "How far the neck is opened", hint: "Pull the wall of the neck open",
      at(s, b) { const c = cave(b, s.open); return [c.X(c.wall(DEEP)), c.Y(DEEP)]; },
      of(x, y, s, b) { const u = (x - b.x - b.w / 2) / (b.w / 2); return clamp(1 + log(max(1e-6, u * 2.6 / WALL)) / (2.6 - DEEP / 2), 0, 1); },
      text: (s) => "the neck is opened by " + fixed(100 * s.stop / STOPS) + "%, the walkers report " + fixed(100 * s.run.low, 1) + "% below the line",
    },
  };

  const COUNTIES = "#%#)####*=#'#+Z#(#+_#'#,F#(#-j#%#.b#)#.|#)#0@#)#0B#)#0R#+#0^#)#1u#*#2K#'#2Q#'#2n#&#2s#,#2w#-#42#+#4[#(#5;#*#5{#*#6E#/#6g#(#7)#+#80#+#83#(#8@#*#8_#4#8_#'#8i#,#9f#,#:%#(#:D#-#:Q#.#;;#+#;P#,#;X#)#;^#/#</#(#<6#0#<?#/#<H#-#<J#1#<S#5#<^#/#<p#.#<r#(#=/#(#=8#,#=H#*#>'#,#>7#4#>u#.#?%#(#?4#/#?a#.#?o#/#?p#-#?v#/#@7#2#A.#*#AO#,#B8#0#Bc#3#Bg#-#Bh#1#Bs#6#C;#3#C<#0#CF#/#DO#0#DR#0#D_#2#Dw#0#D}#'#E=#)#F@#+#F|#-#G'#/#Gl#2#H1#6#HD#/#H|#/#I9#(#I;#1#J7#.#J?#.#JP#-#J~#/#K5#0#KL#(#Kt#4#L/#8#L6#)#Lb#3#M)#3#MC#0#MF#+#MK#+#M^#0#Mz#9#Nd#4#Nf#1#O)#4#OH#,#Of#0#Q'#8#Q~#9#R[#3#Rj#1#SL#1#SU#.#TL#:#T^#2#Ta#4#UJ#1#V8#<#Wu#?#XM#4#XY#@#Y8#/#Yi#0#Z;#2#ZW#>#[;#?#[n#5#]^#8#]i#0#^(#8#^F#0#^G#<#^W#?#^y#=#_)#7#_U#9#_z#,#fS#3#fs#:#h_#9#i8#I#i>#;#iG#6#i_#=#in#>#j:#5#jx#?#kF#1#ku#1#lh#3#nI#E#pJ#<#rs#;#s3#6#sV#<#sW#9#se#D#sw#;#tH#D#tn#4#ty#A#u##E#uz#8#wS#7#wu#?#x*#.#xk#F#xt#H#y8#>#y9#E#z?#<#{F#I#}##F#}5#I#~t#8#~{#@%#H#B%#e#?%#y#Q%'8#K%'c#A%(0#:%(H#?%)/#7%)B#B%*1#F%*J#G%*r#9%-W#6%.[#M%11#F%2T#W%2_#B%2r#D%5%#J%5/#6%5F#N%6L#b%6x#7%9W#A%;>#5%;g#A%;w#M%<}#C%>j#G%@'#?%@T#I%Bu#6%Dq#M%E5#K%ED#M%Gk#c%MX#R%R;#S%Sk#H%Ss#O%Xa#Q%ZT#R%].#Q%^?#U%_a#[%aF#f%c^#f%fB#h%hq#^%j4#Y%k?#W%lR#H%q<#@%sN#a%u##K%u}#o%v,#M%wU#T%wp#I&'X#n&(M#n&*W#T&*|#d&.c#W&03#m&1@#b&3<#l&6x#a&8P%&&8l#X&9C#g&Aa#s&DM#z&E]#W&JV#h&Pb#Y&Qa#_&SL#q&T>#~&Ug#y&Xk#T&Yv#k&^Z#M&cx#o&hM#u&t?#e&y4%%&yA%'')~#b'*Z#e'.K#e'0g#q'4~#l'6L%%'9y%:'?u%2'Af%@'Dv%A'St#L'V^#y'X|%%'cd%,'eX%''mO%3'r/%+(?:%Y(JR%4(S-%](Wz%m(xM%J)0y%v)J.%3*%^&%*5}%e*hf%p+02%t+S('G+X|&j+t-&_+v{&n+z,'#,%7&h,I3&l-BR((/2u";
  const CROWD = 35.7, IMAGINED = 0.635;
  function places() {
    const y = [], n = [];
    for (let i = 0; i < COUNTIES.length; i += 5) { y.push(number(COUNTIES, i, 2)); n.push(number(COUNTIES, i + 2, 3) / 1e4); }
    const rate = y.map((v, i) => v / n[i]), top = rate.indexOf(max(...rate)), low = rate.indexOf(min(...rate));
    const all = y.reduce((a, v) => a + v, 0), half = n.reduce((a, v) => a + v, 0) / 2;
    const error = (k) => {
      let e = 0;
      for (let i = 0; i < y.length; i++) {
        const h = n[i] / 2, b = k === Infinity ? 1 / half : k / half / (h + k), a = b + 1 / h + (k === Infinity ? 0 : 1 / (h + k)), m = a * y[i] / 2 + b * (all - y[i]) / 2 - y[i] / h;
        e += m * m + (a * a * y[i] + b * b * (all - y[i])) / 4 - y[i] / (2 * h * h);
      }
      return e / y.length;
    };
    return { y, n, rate, top, low, error };
  }
  const map = (b) => ({ X: (n) => b.x + (log10(n * 1e4) - 2.6) / 2.4 * b.w, Y: (v) => b.y + b.h - v / 97 * b.h, V: (y) => (b.y + b.h - y) / b.h * 97 });
  const table = {
    id: "table", enter: 1100, hold: 12000, after: 500, start: {},
    drive: { shown: [[100, 0], [1900, 1]], lead: [[2600, 0], [3600, 1]], pull: [[5400, 0], [8400, 0.7755]], judged: [[4600, 0], [5400, 1]] },
    at(s) {
      const n = s.n[s.top];
      s.k = s.pull > 0.9995 ? Infinity : n * s.pull / (1 - s.pull);
      s.after = s.rate.map((v, i) => (s.k === Infinity ? CROWD : (s.y[i] + s.k * CROWD) / (s.n[i] + s.k)));
      s.place = 1 + s.after.filter((v) => v > s.after[s.top]).length;
      s.miss = s.error(s.k);
    },
    kind: (s) => (s.lead > 0.5 || s.held ? "The county that led 301, deaths per 10,000" : "Three hundred and one counties"),
    figure: (s) => (s.lead > 0.5 || s.held ? fixed(s.after[s.top]) : "301"),
    say(s) {
      if (!s.held && s.lead < 0.5) return "Each light is a county: its size and its rate.";
      if (s.pull < 0.02) return "Small places lead, at the top and at the bottom.";
      if (s.pull > 0.98) return "Now all are the crowd, and no county is heard.";
      return s.place === 1 ? "It leads still, and the whole list misses less." : `It is number ${s.place} now, and the list misses ${fixed(s.miss) === s.least ? "least" : "less"}.`;
    },
    note: (s) => (!s.held && s.lead < 0.5 ? "Breast cancer among white women, over twenty years. From Rice's book on statistics." : !s.held && s.pull < 0.02 ? "The highest has 1,838 women and girls, the lowest 559." : `Rice's counties. Against a hidden half of the deaths the error is ${fixed(s.miss)}.`),
    draw(p, s, b) {
      const { X, Y } = map(b), r = b.small ? 1.7 : 2.9, k = s.held ? 1 : s.shown, j = s.held ? 1 : s.judged, h = s.held ? 1 : s.lead;
      p.as("ground", { from: null }).hairline(b.x, Y(CROWD), b.x + b.w, Y(CROWD), { tone: "ice", k: 0.5 });
      p.as("threads", { from: null });
      s.rate.forEach((v, i) => p.hairline(X(s.n[i]), Y(v), X(s.n[i]), Y(s.after[i]), { k: 0.2 * k }));
      p.as("raw", { from: "loans", lag: 0.6, by: "x" });
      s.rate.forEach((v, i) => { const e = i === s.top || i === s.low; p.point(X(s.n[i]), Y(v), { r: e ? r * 1.25 : r, core: k * (e && h > 0.5 ? 2 : 0.62 - 0.3 * min(1, 2 * s.pull)), glow: k * (e && h > 0.5 ? 0.7 : 0.05), heat: 0 }); });
      p.as("pulled", { from: "loans" });
      s.after.forEach((v, i) => { const e = i === s.top || i === s.low, on = min(1, 6 * s.pull) * k; p.point(X(s.n[i]), Y(v), { r: e ? r * 1.4 : r, tone: "ice", core: on * (e ? 2.4 : 1), glow: on * (e ? 1.2 : 0.14), heat: e ? 0.4 : 0 }); });
      const right = b.x + b.w, reach = b.w * (b.small ? 0.42 : 0.34) / 200, n = s.n[s.top], own = s.rate[s.top];
      p.as("profile", { from: null }).path(each(61, (i) => { const u = i / 60; return [right - s.profile[i] * reach, Y(own + u * (CROWD - own))]; }), { tone: "amber", core: 0.6 * j, glow: 0.05 * j, w: thin(b) });
      p.as("miss", { from: null }).beam(right, Y(s.after[s.top]), right - s.miss * reach, Y(s.after[s.top]), { tone: "amber", w: b.small || b.h < 220 ? 2.4 : 5, core: 1.6 * j, glow: 0.6 * j });
      p.me(X(n), Y(s.after[s.top]));
      const gap = b.small ? 8 : 14;
      p.label("top", X(n) - 25, Y(s.after[s.top]), fixed(s.after[s.top]), { align: "r", mid: true, fig: true, tone: s.pull > 0.02 ? "ice" : "white", k: h * clamp(5 - 12 * s.pull, 0, 1) });
      p.label("low", X(s.n[s.low]) + gap, s.pull > 0.02 ? min(Y(s.after[s.low]) + gap, b.foot - (b.small ? 22 : 30)) : Y(s.after[s.low]), fixed(s.after[s.low]), { mid: s.pull < 0.02, fig: true, tone: s.pull > 0.02 ? "ice" : "white", k: h });
      p.label("miss", right, b.y, "error " + fixed(s.miss), { align: "r", tone: "amber", fig: true, k: j });
      for (const [v, t] of [[1e3, "1,000"], [1e4, "10,000"], [1e5, "100,000"]]) p.label("n" + v, min(X(v / 1e4), right), b.foot, t + (v === 1e4 && !b.small ? " women and girls" : ""), { align: v === 1e5 ? "r" : "c" });
    },
    touch: {
      key: "pull", min: 0, max: 1, step: 0.005, after: 8600, label: "How far the crowd pulls", hint: "Pull the leader down to the crowd",
      at: (s, b) => { const { X, Y } = map(b); return [X(s.n[s.top]), Y(s.after[s.top])]; },
      of: (x, y, s, b) => (s.rate[s.top] - map(b).V(y)) / (s.rate[s.top] - CROWD),
      text: (s) => (s.k === Infinity ? "all counties as one" : fixed(s.k * 1e4) + " imagined women each") + ", the county that led has " + fixed(s.after[s.top]) + ", the error " + fixed(s.miss),
    },
  };

  const PRICES = "'_['bS'dk'e#'fw'g&'i<'j='iz'k4'kr'lS'nK'nU'pC'q&'qN'sp'tQ'v^'vi'wT'xa'zM'{X'}p'~[(&6(*d(,Z(1-(1a(3w(7=(:_(?1(BR(H0(L](Q/(Ws(^O(e-(kq(rX(w+(|d)'@))V)/4)2U)5x)9>)<a)A2)Fk)R%)W])iD)vq**L*7y*K'*Y^*cQ*nh*xr+'|++B+5L+?V+HU+W2+b1+k0+wP,)},;{,My,^a,w;-78-Oz-qH.6~.J,.cc/#k/://U,/lK/wb/~I0?Q0F:0D#0N.0YC0fX0u51'b10a1;v1B^1Q:1Y.1d-1sp1fC1oB1w62)c28>2D_2R02^E2lr2{M3053>m3T13et3o~4,X4<@4N>4pt5#O5(}55B5@W5Ly5Y>5g_5u06&P61g69Y6E{6Mo6Wy6gI6r_7#%72[7;Z7Ef7S67dy7o(7|S8/%84]8::8FZ8L88NN8Ye8cW8lV8z(9('97j9E:9W89mL9zy:3':<&:G;:IQ:J]:]Z:fN:s{;(c;/J;5(;BS;R;;_[;sf<+o<7)<MS<W^=16=3L=B)=XS=OT=dC=~e>3^>Gn>oX?%M?Y>?E{>k}>qV?*j?@>";
  const BREAK = 1984, HELD = 1980;
  function years() {
    const index = each(PRICES.length / 3, (i) => number(PRICES, 3 * i, 3) / 1000), q = each(index.length - 1, (i) => 400 * log(index[i + 1] / index[i])), when = q.map((_, i) => 1959 + (i + 1) / 4);
    return { index, q, when, first: (q[0] + q[1] + q[2] + q[3]) / 4, spot: when.indexOf(HELD) };
  }
  function believe(s, share) { const out = new Float64Array(s.q.length + 1); out[0] = s.first; for (let i = 0; i < s.q.length; i++) out[i + 1] = out[i] + share * (s.q[i] - out[i]); return out; }
  function missed(s, b, from, to) { let e = 0, n = 0; s.when.forEach((w, i) => { if (w >= from && w < to) { e += (s.q[i] - b[i]) ** 2; n++; } }); return sqrt(e / n); }
  const shareOf = (s, want) => { let a = 0.01, b = 1; for (let i = 0; i < 44; i++) { const m = (a + b) / 2; if (believe(s, m)[s.spot] < want) a = m; else b = m; } return (a + b) / 2; };
  const span = (share) => { const m = 3 / share; return m >= 23.5 ? fixed(m / 12) + " years" : fixed(m) + " months"; };
  const chart = (b) => ({ X: (w) => b.x + (w - 1959) / 50.75 * b.w, Y: (v) => b.y + (17 - v) / 31.5 * b.h, V: (y) => 17 - (y - b.y) / b.h * 31.5 });
  const forget = {
    id: "forget", enter: 1100, hold: 12500, after: 500, start: {},
    drive: { time: [[200, 0], [3200, 1, "line"]], think: [[3600, 0], [5200, 1]], share: [[5800, 0.01], [9000, 0.37]] },
    at(s) { s.belief = believe(s, s.share); s.early = missed(s, s.belief, 1960, BREAK); s.late = missed(s, s.belief, BREAK, 2100); s.on = s.held || s.think > 0.5; },
    kind: (s) => (s.on ? "How much of the past the belief stands on" : "Inflation in the United States, by quarter"),
    figure: (s) => (s.on ? span(s.share) : String(floor(s.when[min(s.q.length - 1, floor(s.time * s.q.length))] - 0.1))),
    say(s) {
      if (!s.on) return "What do you expect for the next quarter?";
      if (s.share < 0.03) return "All the past counts. The seventies never arrive.";
      if (s.share > 0.9) return "It believes the last quarter, accidents and all.";
      return s.share > 0.3 && s.share < 0.45 ? `Of fifty years of prices, ${span(s.share)} count.` : "The belief forgets, so that it can learn.";
    },
    note: (s) => (!s.on ? "Each light is a quarter, as a yearly rate." : `Prices from FRED. It misses by ${fixed(s.early, 1)} points before 1984, by ${fixed(s.late, 1)} after.`),
    draw(p, s, b) {
      const { X, Y } = chart(b), r = b.small ? 1.8 : 2.9, n = s.q.length, k = s.held ? 1 : s.think, go = (s.held ? 1 : s.time) * n;
      p.as("ground", { from: null }).hairline(b.x, Y(0), b.x + b.w, Y(0), { k: 0.3 });
      p.as("threads", { from: null });
      s.q.forEach((v, i) => p.beam(X(s.when[i]), Y(v), X(s.when[i]), Y(s.belief[i]), { w: 0.6, tone: "amber", core: 0.34 * k * (abs(v - s.belief[i]) > 4 ? 1.7 : 1), glow: 0.02 * k }));
      p.as("raw", { from: "raw", lag: 0.6, by: "x" });
      s.q.forEach((v, i) => { const on = clamp(go - i, 0, 1); p.point(X(s.when[i]), Y(v), { r, core: on * 0.95, glow: on * 0.14, heat: 0 }); });
      p.as("belief", { from: "pulled" }).path(s.q.map((_, i) => [X(s.when[i]), Y(s.belief[i])]), { tone: "ice", core: 1.2 * k, glow: 0.3 * k, w: 1.5 * thin(b) });
      p.as("era", { from: null }).hairline(X(BREAK), b.y, X(BREAK), b.y + b.h, { k: 0.3 * k });
      const i = min(n - 1, floor(go));
      if (s.on) p.me(X(HELD), Y(s.belief[s.spot])); else p.me(X(s.when[i]), Y(s.q[i]));
      p.label("early", X(BREAK) - (b.small ? 7 : 12), b.y + b.h - (b.small ? 16 : 24), "misses by " + fixed(s.early, 1), { align: "r", tone: "amber", fig: !b.small, k });
      p.label("late", X(BREAK) + (b.small ? 7 : 12), b.y, "misses by " + fixed(s.late, 1), { tone: "amber", fig: !b.small, k });
      for (const w of [1960, 1970, 1980, 1990, 2000]) p.label("w" + w, X(w), b.foot, String(w), { align: w === 1960 && b.w > 270 ? "l" : "c", hot: w === 1980 });
      p.label("ten", b.x, Y(10), "10%", { mid: true }); p.label("zero", b.x, Y(0) + (b.small ? 4 : 7), "0%", {});
    },
    touch: {
      key: "share", min: 0.01, max: 1, step: 0.01, after: 9200, label: "How fast the belief forgets", hint: "Lift the belief of 1980",
      at: (s, b) => { const { X, Y } = chart(b); return [X(HELD), Y(s.belief[s.spot])]; },
      of: (x, y, s, b) => shareOf(s, chart(b).V(y)),
      text: (s) => "each quarter moves the belief by " + fixed(100 * s.share) + "%, so it stands on " + span(s.share),
    },
  };

  function normal(p) { let a = -5, b = 5; for (let i = 0; i < 44; i++) { const m = (a + b) / 2; if (math.cdf(m) < p) a = m; else b = m; } return (a + b) / 2; }
  const SEEDS = [1, 1, 1, 1, 1, 1, 5, 1, 2];
  function make() {
    const t = places(), n = t.n[t.top], profile = each(61, (i) => t.error(i === 60 ? Infinity : n * (i / 60) / (1 - i / 60)));
    return { ...t, ...years(), normals: each(RAYS, (i) => normal((i + 0.5) / RAYS)), runs: SEEDS.map((q, i) => walk(i / STOPS, "neck-" + i + "-" + q)), profile, least: fixed(min(...profile)) };
  }
  const pure = { nextOne, oddsOf, walk, believe, missed, NECK, CROWD, IMAGINED, STOPS, SEEDS };

  const film = { title: "Bayesian econometrics", poster: "focus", make, pictures: [loans, focus, bets, neck, table, forget], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("bayes", film);
})();
