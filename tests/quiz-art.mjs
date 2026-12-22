import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const FIX = JSON.parse(read("tests/fixtures-quiz-art.json"));
const PLACEMENT = JSON.parse(read("assets/data/placement-bank.json")).questions;
const REVIEW = JSON.parse(read("assets/data/review-bank.json")).items;
const CHALLENGE = JSON.parse(read("assets/data/challenge-bank.json")).items;
const ART = read("assets/js/quiz-art.js");
const FRAME = read("assets/js/quiz.js");

function boot(source, name) {
  const world = {};
  vm.runInThisContext("(function (globalThis) {" + source + "\n})")(world);
  assert(world[name], name + " did not show itself outside a page");
  return world[name];
}
const edited = (source, changes) => changes.reduce((text, [from, to]) => {
  assert.equal(text.split(from).length, 2, "a planted build no longer applies: " + from.slice(0, 60));
  return text.replace(from, () => to);
}, source);

const BOXES = [
  { x: 640, y: 90, w: 700, h: 700, foot: 830, phone: false, wide: false, W: 1440, H: 900 },
  { x: 24, y: 210, w: 342, h: 236, foot: 474, phone: true, wide: false, W: 390, H: 844 },
  { x: 24, y: 260, w: 272, h: 132, foot: 420, phone: true, wide: false, W: 320, H: 720 },
  { x: 1120, y: 150, w: 1290, h: 1130, foot: 1330, phone: false, wide: true, W: 2560, H: 1440 },
];
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const close = (a, b, what, tol) => assert(near(a, b, tol), `${what}: ${a} against ${b}`);
const solve = (rows, right) => {
  const n = rows[0].length, a = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)), rows.reduce((s, r, k) => s + r[i] * right[k], 0)]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j;
    [a[i], a[p]] = [a[p], a[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const f = a[j][i] / a[i][i]; for (let k = i; k <= n; k++) a[j][k] -= f * a[i][k]; }
  }
  return a.map((r, i) => r[n] / r[i]);
};
const pageOf = (box, spec, art) => art.plate(spec, box);
const own = (art, id) => ({ seed: art.seedOf(id), ...art.OWN[id] });
const tagsOf = (part) => part.tags.filter(Boolean);
const said = (part) => tagsOf(part).map((t) => t.text);

const JUDGES = {
  statistics(art) {
    const s = art.stats;
    for (const w of FIX.lines) { const f = s.ols(w.x, w.y); close(f.slope, w.slope, "least-squares slope", 1e-10); close(f.level, w.level, "least-squares level", 1e-10); }
    const e = s.eigen2(FIX.var.A), want = FIX.var.roots;
    close(e[0][0], want[0][0], "real part of the root"); close(Math.abs(e[0][1]), want[0][1], "imaginary part of the root");
    close(Math.hypot(...e[0]), FIX.var.modulus, "modulus of the root");
    assert.deepEqual([...s.VA.map((r) => [...r])], FIX.var.A); assert.deepEqual([...s.VS.map((r) => [...r])], FIX.var.S);
    for (const [order, name] of [[0, "first"], [1, "second"]]) {
      const got = s.irf(FIX.var.A, FIX.var.S, order, 16);
      FIX.var[name].forEach((m, h) => m.forEach((row, i) => row.forEach((v, j) => close(got[h][i][j], v, `${name} ordering, step ${h}`))));
    }
    for (const w of FIX.crossings) s.agree(w.rows).forEach((v, i) => close(v, w.best[i], "least-squares crossing"));
    FIX.curves.z.forEach((z, i) => { close(s.logistic(z), FIX.curves.logistic[i], "logistic"); close(s.phi(z), FIX.curves.density[i], "normal density"); });
    for (const w of FIX.within) {
      const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, groups = [...new Set(w.g)], mx = groups.map((g) => mean(w.x.filter((_, i) => w.g[i] === g))), my = groups.map((g) => mean(w.y.filter((_, i) => w.g[i] === g)));
      close(s.ols(w.x.map((v, i) => v - mx[w.g[i]]), w.y.map((v, i) => v - my[w.g[i]])).slope, w.within, "within slope", 1e-9);
      close(s.ols(w.x, w.y).slope, w.pooled, "pooled slope", 1e-9);
    }
  },
  draws(art) {
    const r = art.rng(77), n = 40000, z = Array.from({ length: n }, () => r.normal()), m = (k) => z.reduce((s, v) => s + v ** k, 0) / n;
    assert(Math.abs(m(1)) < 4 / Math.sqrt(n), "the normal draws have a mean"); assert(Math.abs(m(2) - 1) < 4 * Math.sqrt(2 / n), "the normal draws have another variance");
    assert(Math.abs(m(3)) < 4 * Math.sqrt(15 / n), "the normal draws lean"); assert(Math.abs(m(4) - 3) < 4 * Math.sqrt(96 / n), "the normal draws have other tails");
    const u = Array.from({ length: n }, () => r.uniform()); assert(Math.min(...u) >= 0 && Math.max(...u) < 1); assert(Math.abs(u.reduce((s, v) => s + v, 0) / n - 0.5) < 4 / Math.sqrt(12 * n));
    assert.deepEqual([...Array(5)].map(() => art.rng(5).normal()), Array(5).fill(art.rng(5).normal()), "a seed does not repeat");
  },
  line(art) {
    for (const b of BOXES) for (const id of ["ols-slope-meaning", "ols-heteroskedasticity"]) {
      const spec = own(art, id), p = pageOf(b, spec, art), fit = solve(p.data.x.map((x) => [1, x]), p.data.y);
      close(fit[0], spec.a, "the drawn line's level is the fit of the drawn points", 1e-8); close(fit[1], spec.slope, "the drawn line's slope is the fit of the drawn points", 1e-8);
      const f = p.ask.marks.filter((m) => m.key.startsWith("f")), dots = p.ask.marks.filter((m) => /^o\d/.test(m.key));
      assert.equal(dots.length, p.data.x.length, "a point is missing");
      const [x0, y0] = f[0].p, [, , x1, y1] = f[f.length - 1].p, at = (x) => y0 + (y1 - y0) * (x - x0) / (x1 - x0);
      close(p.on[1], at(p.on[0]), "a right answer lies on the line", 1e-9); assert(Math.abs(p.off[1] - at(p.off[0])) > 20 * (b.phone ? 0.5 : 1), "a wrong answer lies off the line");
      close(p.foot[1], at(p.foot[0]), "the residual ends on the line", 1e-9); assert.equal(p.foot[0], p.off[0], "the residual is upright");
      const free = dots.reduce((s, m) => s + (at(m.p[0]) - m.p[1]), 0); assert(Math.abs(free) < 1e-6 * b.H, "the drawn residuals do not sum to zero");
    }
    const step = pageOf(BOXES[0], own(art, "ols-slope-meaning"), art);
    assert.deepEqual(said(step.done).slice(-2), ["1", "0.5"], "one step to the right, half a step up");
    const run = step.done.marks.find((m) => m.key === "run").p, rise = step.done.marks.find((m) => m.key === "rise").p, unit = BOXES[0].w / 6;
    close(run[2] - run[0], unit, "the step is one unit of x"); const f = step.ask.marks.filter((m) => m.key.startsWith("f")), slope = (f[0].p[1] - f[f.length - 1].p[3]) / 6;
    close(rise[1] - rise[3], slope, "the rise is the slope of the line");
    const fan = pageOf(BOXES[0], own(art, "ols-heteroskedasticity"), art);
    assert.equal(fan.done.slopes.length, 22); assert(Math.abs(fan.done.slopes.reduce((s, v) => s + v, 0) / 22 - 0.62) < 0.06, "the samples have another middle");
    assert.equal(said(fan.done).pop(), "22 samples, one middle");
  },
  differences(art) {
    const item = PLACEMENT.find((q) => q.id === "did-two-by-two"), p = pageOf(BOXES[0], own(art, item.id), art), numbers = item.prompt.match(/\d+(?=[ ,.])/g).map(Number).slice(0, 4);
    assert.deepEqual([...art.OWN[item.id].values], [20, 31, 18, 23]); assert.deepEqual(numbers, [20, 31, 18, 23], "the picture's numbers are the question's");
    assert.equal(p.gap, item.answer); assert.equal(said(p.done).pop(), String(item.answer));
    assert(!said(p.ask).includes(String(item.answer)), "the picture gives the answer away");
    const y = (part, key) => part.marks.find((m) => m.key === "end" + key).p[1], per = (y(p.ask, "t0") - y(p.ask, "t1")) / 11;
    close((y(p.ask, "c0") - y(p.ask, "c1")) / 5, per, "one scale for both groups", 1e-9);
    const gap = p.done.marks.find((m) => m.key === "gap").p; close((gap[1] - gap[3]) / per, item.answer, "the lit gap is the estimate to scale", 1e-9);
    const other = REVIEW.find((q) => /40 → 62/.test(q.prompt)), spec = art.specFor(other);
    assert.equal(spec.of, "did"); assert.equal(pageOf(BOXES[1], spec, art).gap, other.answer, "the review's own table");
  },
  series(art) {
    for (const b of BOXES) {
      const p = pageOf(b, own(art, "var-reduced-form-basics"), art), ring = p.done.marks.filter((m) => /^u\d/.test(m.key)), cx = ring.reduce((s, m) => s + m.p[0], 0) / ring.length, cy = ring.reduce((s, m) => s + m.p[1], 0) / ring.length, R = Math.hypot(ring[0].p[0] - cx, ring[0].p[1] - cy);
      for (const m of ring) close(Math.hypot(m.p[0] - cx, m.p[1] - cy), R, "the circle is round", 1e-6);
      const roots = p.done.marks.filter((m) => m.key.startsWith("ev")).map((m) => [(m.p[0] - cx) / R, (cy - m.p[1]) / R]);
      assert.equal(roots.length, 2);
      roots.sort((u, v) => v[1] - u[1]).forEach(([a, i], k) => { close(a, FIX.var.roots[0][0], "a root's place", 1e-6); close(Math.abs(i), FIX.var.roots[0][1], "a root's height", 1e-6); assert(k ? i < 0 : i > 0); });
      assert(said(p.done).includes("root " + FIX.var.modulus.toFixed(2)), "the printed root"); assert(Math.hypot(...roots[0]) < 1, "a stable system has its roots inside");
    }
  },
  responses(art) {
    const p = pageOf(BOXES[0], own(art, "var-cholesky-ordering"), art);
    FIX.var.first.forEach((m, h) => close(p.one[h], m[1][0], "the first ordering's path")); FIX.var.second.forEach((m, h) => close(p.two[h], m[1][0], "the second ordering's path"));
    assert(p.one.some((v, h) => Math.abs(v - p.two[h]) > 0.1), "two orderings, one path: the picture would say True");
    const stems = p.ask.marks.filter((m) => /^av\d/.test(m.key)); assert.equal(stems.length, 17);
    const scale = (stems[0].p[1] - stems[0].p[3]) / p.one[0]; stems.forEach((m, h) => close((m.p[1] - m.p[3]) / scale, p.one[h], "a stem to scale", 1e-9));
  },
  curve(art) {
    for (const b of BOXES) for (const id of ["logit-odds-ratio", "logit-interpretation-set"]) {
      const spec = own(art, id), p = pageOf(b, spec, art), rails = ["p0", "p1"].map((k) => p.ask.marks.find((m) => m.key === k).p[1]), up = (y) => (rails[0] - y) / (rails[0] - rails[1]), span = spec.span || 4.6 / spec.beta, f = p.ask.marks.filter((m) => /^f\d/.test(m.key));
      for (const m of f) { const x = (m.p[0] - b.x) / b.w * 2 * span - span; close(up(m.p[1]), 1 / (1 + Math.exp(-spec.beta * x)), "the curve is the logistic", 1e-9); }
    }
    const odds = pageOf(BOXES[0], own(art, "logit-odds-ratio"), art); assert.deepEqual(said(odds.done).filter((t) => /^\d+$/.test(t)).slice(-4), ["1", "2", "4", "8"], "the odds double");
    const item = PLACEMENT.find((q) => q.id === "logit-odds-ratio"); assert.equal(Math.round(Math.exp(art.OWN[item.id].beta)), item.answer); assert(!said(odds.ask).includes(String(item.answer)), "the picture gives the odds ratio away");
    const slopes = said(pageOf(BOXES[0], own(art, "logit-interpretation-set"), art).done).filter((t) => /\./.test(t)).map(Number), at = (v) => 1.2 * v * (1 - v), P = (u) => 1 / (1 + Math.exp(-4.6 * u));
    [-0.62, 0, 0.62].forEach((u, i) => close(slopes[i], Number(at(P(u)).toFixed(2)), "a marginal effect"));
    assert(slopes[1] > slopes[0] && slopes[1] > slopes[2], "the effect depends on where the reader stands");
  },
  groups(art) {
    for (const seed of [1, 2, 3, 4, 5]) for (const b of BOXES) {
      const p = art.plate({ of: "panel", seed }, b), rows = p.units.flatMap((u, g) => u.x.map((x) => [x, ...p.units.map((_, k) => (k === g ? 1 : 0))])), y = p.units.flatMap((u) => u.y);
      close(solve(rows, y)[0], p.within, "the within slope equals the dummies' slope", 1e-8);
      close(solve(p.units.flatMap((u) => u.x.map((x) => [1, x])), y)[1], p.pooled, "the pooled slope", 1e-8);
      assert(p.within > 0 && p.pooled < 0, "every unit rises while the pool falls");
    }
  },
  counts(art) {
    for (const [id, m, k] of [["gmm-j-degrees-freedom", 7, 3]]) {
      const item = PLACEMENT.find((q) => q.id === id), p = pageOf(BOXES[0], own(art, id), art), bars = (part) => new Set(part.marks.filter((q) => /^b\d/.test(q.key) && q.k > 1).map((q) => q.key.split("_")[0])).size;
      assert.equal(m - k, item.answer); assert.equal(p.free, item.answer); assert.equal(bars(p.ask), m, "one beam a condition"); assert.equal(bars(p.done), m - k, "the beams left are the degrees of freedom");
      assert(said(p.done).includes(`${item.answer} left to test`)); assert(!said(p.ask).some((t) => t.includes("left")), "the picture gives the count away");
    }
    const q = REVIEW.find((i) => /m = 5 moment/.test(i.prompt)), spec = art.specFor(q); assert.equal(spec.of, "bars"); assert.equal(pageOf(BOXES[1], spec, art).free, q.answer);
    for (const b of BOXES) {
      const p = pageOf(b, own(art, "panel-hausman-choice"), art), dots = p.ask.marks.filter((m) => m.key.startsWith("o")), lit = dots.filter((m) => m.k > 1);
      assert.equal(dots.length, 1000, "a thousand points"); assert.equal(lit.length, 2, "two of them lit"); assert.equal(said(p.ask)[0], "2 in 1,000");
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = Math.min(b.w, b.h) / 2; assert(dots.every((m) => Math.hypot(m.p[0] - cx, m.p[1] - cy) <= R + 1e-9));
      const inner = dots.filter((m) => Math.hypot(m.p[0] - cx, m.p[1] - cy) <= R * Math.SQRT1_2).length; assert(Math.abs(inner - 500) <= 2, "equal area, equal number");
    }
    const beams = pageOf(BOXES[0], own(art, "gmm-identification-count"), art); assert.equal(new Set(beams.ask.marks.map((m) => m.key.split("_")[0])).size, 4); assert.equal(said(beams.done)[0], "6 crossings, no single point");
    solve(beams.rows.map((r) => [r[0], r[1]]), beams.rows.map((r) => r[2])).forEach((v, i) => close(v, beams.best[i], "the light sits where the squared misses are least", 1e-8));
  },
  weights(art) {
    const p = pageOf(BOXES[0], own(art, "gmm-efficient-weight"), art), [[a, c], [, d]] = [p.S[0], p.S[1]], det = a * d - c * c, ring = (part) => part.marks.filter((m) => /^r\d/.test(m.key)).map((m) => [(m.p[0] - p.centre[0]) / p.unit[0], (p.centre[1] - m.p[1]) / p.unit[1]]);
    for (const [x, y] of ring(p.ask)) close((d * x * x - 2 * c * x * y + a * y * y) / det, 4, "the ellipse is two standard deviations of S", 1e-8);
    for (const [x, y] of ring(p.done)) close(x * x + y * y, 4, "weighted by the inverse it is a circle", 1e-8);
    const pts = (part) => part.marks.filter((m) => /^o\d/.test(m.key)).map((m) => [(m.p[0] - p.centre[0]) / p.unit[0], (p.centre[1] - m.p[1]) / p.unit[1]]), ask = pts(p.ask), done = pts(p.done);
    ask.forEach(([x, y], i) => close((d * x * x - 2 * c * x * y + a * y * y) / det, done[i][0] ** 2 + done[i][1] ** 2, "the same moment before and after", 1e-8));
  },
  likelihood(art) {
    for (const w of FIX.rates) assert(Math.abs(w.best - w.searched) < 2e-6, "the reference searches another summit");
    for (const seed of [1, 9, 41]) {
      const p = art.plate({ of: "hill", seed }, BOXES[0]), n = p.data.length, sum = p.data.reduce((s, v) => s + v, 0), L = (t) => n * Math.log(t) - t * sum;
      close(p.best, n / sum, "the summit is one over the mean"); for (const t of [0.9, 0.99, 1.01, 1.1]) assert(L(p.best) > L(p.best * t), "a higher point beside the summit");
      p.steps.slice(1).forEach((t, i) => { const s = p.steps[i]; close(t, s + (n / s - sum) / (n / (s * s)), "a Newton step"); });
      assert(Math.abs(p.steps[p.steps.length - 1] - p.best) < 1e-3 * p.best, "the climb does not arrive");
    }
  },
  forecast(art) {
    for (const seed of [2, 3]) {
      const p = art.plate({ of: "fan", seed }, BOXES[0]); FIX.ar.sd.forEach((v, k) => { close(p.sd[k], v, "the width at step " + k); close(FIX.ar.closed[k], v, "the closed form"); });
      const last = p.y[p.y.length - 1]; p.f.forEach((v, k) => close(v, 0.82 ** k * last, "the forecast decays"));
      const X = p.ask.marks.filter((m) => /^b3u\d/.test(m.key)), low = p.ask.marks.filter((m) => /^b3l\d/.test(m.key)), mid = p.ask.marks.filter((m) => /^m\d/.test(m.key)); X.forEach((m, k) => close(mid[k].p[1] - m.p[1], low[k].p[1] - mid[k].p[1], "the band is even about the forecast", 1e-6));
      const per = (mid[5].p[1] - X[5].p[1]) / (1.96 * p.sd[5]); X.forEach((m, k) => close((mid[k].p[1] - m.p[1]) / per, 1.96 * p.sd[k], "the band is 1.96 widths", 1e-6));
    }
  },
  days(art) {
    let past = 0, all = 0;
    for (let seed = 1; seed <= 60; seed++) for (const b of BOXES.slice(0, 2)) {
      const p = art.plate({ of: "returns", seed }, b), hits = p.y.filter((v, t) => v < -2.33 * p.s[t]).length;
      assert.equal(p.past, hits); assert.equal(said(p.ask)[0], `${hits} of ${p.y.length} days past the line`); assert.equal(p.ask.marks.filter((m) => m.tone === "amber").length, hits, "an amber day that broke nothing"); past += hits; all += p.y.length;
    }
    close(2.33, FIX.tail.z, "one day in a hundred", 3e-3); assert(Math.abs(past / all - 0.01) < 4 * Math.sqrt(0.0099 / all), "the line is not a one per cent line");
    const bell = art.plate({ of: "bell", seed: 8 }, BOXES[0]), m = bell.draws.reduce((s, v) => s + v, 0) / bell.draws.length; assert(Math.abs(m) < 4 / Math.sqrt(bell.draws.length)); assert.equal(said(bell.ask)[0], "460 averages of 30 draws"); assert.equal(bell.ask.marks.filter((q) => /^o\d/.test(q.key)).length, 460);
  },
  ahead(art) {
    const days = [["2026-12-23", 3], ["2026-12-29", 6], ["2027-01-05", 1], ["2027-02-20", 2]], b = BOXES[0], p = art.horizon(b, { today: "2026-12-22", days }), base = p.rest[1], tall = days.map((_, i) => p.ask.marks.find((m) => m.key === "b" + i)).map((m) => m.p[1] - m.p[3]), place = days.map((_, i) => p.ask.marks.find((m) => m.key === "b" + i).p[0] - b.x);
    [1, 7, 14, 60].forEach((g, i) => close(place[i] / place[0], Math.sqrt(g), "a day's place", 1e-9)); close((tall[1] - tall[0]) / (tall[0] - tall[2]), 3 / 2, "a beam's height grows with the count", 1e-9);
    assert(base > 0 && said(p.ask).includes("tomorrow") && said(p.ask).includes("in 7 days") && said(p.ask).includes("6"));
  },
  map(art) {
    const topics = ["ols", "iv2sls", "did", "panel", "var", "logit", "gmm"];
    for (const b of BOXES) {
      const marks = PLACEMENT.map((q, i) => ({ i, topic: q.topic, state: "wait" })), p = art.map(b, { total: 15, topics, marks }), seat = marks.map((m) => p.ask.marks.find((k) => k.key === "w" + m.i).p), rows = topics.map((t) => p.ask.marks.find((m) => m.key === "m" + t + "0").p[1]);
      seat.forEach((s, i) => close(s[1], rows[topics.indexOf(marks[i].topic)], "a waiting question lies on its method's line", 1e-9)); assert.equal(p.hops, 14);
      for (let i = 0; i < 14; i++) { close(p.hop(i, 0)[1], seat[i][1], "a hop starts on a question"); close(p.hop(i, 1)[0], seat[i + 1][0], "a hop ends on the next"); assert(p.hop(i, 0.4)[1] < Math.max(seat[i][1], seat[i + 1][1]), "a hop goes up first"); }
      const end = art.map(b, { total: 15, topics, marks: marks.map((m) => ({ ...m, state: m.i % 3 ? "on" : "off" })) }); marks.forEach((m) => { const y = end.ask.marks.find((k) => k.key === "w" + m.i).p[1], row = rows[topics.indexOf(m.topic)]; if (m.i % 3) close(y, row, "a right answer on the line"); else assert(row - y > 6, "a wrong answer off the line"); });
      assert(p.ask.marks.length <= 1240);
    }
  },
  honest(art) {
    let plates = 0;
    const specs = [...PLACEMENT.map((q) => [q.id, art.specFor(q)]), ...REVIEW.map((q) => [q.id, art.specFor(q)]), ...CHALLENGE.map((q) => [q.id, art.specFor(q)])];
    assert.equal(specs.length, 15 + 106 + 252);
    for (const [id, spec] of specs) for (const b of BOXES) {
      const p = pageOf(b, spec, art); plates++;
      for (const part of [p.ask, p.done]) {
        assert(part.marks.length <= 1240, id + " asks for more light than there is"); assert.equal(new Set(part.marks.map((m) => m.key)).size, part.marks.length, id + " names two marks alike");
        for (const m of part.marks) { assert([...m.p, m.hw, m.k, m.e].every(Number.isFinite), id + " draws a mark nowhere"); assert(m.hw > 0 && m.k >= 0 && m.e >= 0); assert(["white", "ice", "amber", "flat"].includes(m.tone), id + " uses a colour that means a sign"); assert(m.p[0] >= -60 && m.p[2] <= b.W + 60 && m.p[1] >= b.y - b.h * 0.2 && m.p[3] <= b.y + b.h * 1.2, id + " draws outside the picture"); }
        for (const t of tagsOf(part)) { assert(Number.isFinite(t.x) && Number.isFinite(t.y), id + " places a word nowhere"); assert(!/NaN|undefined|null|-0\b|Infinity|-\d/.test(t.text), `${id} says ${t.text}`); assert(t.text.split(/\s+/).length <= 14); }
      }
      for (const [x, y] of [p.on, p.off, p.foot, p.rest]) assert(x >= -1 && x <= b.W + 1 && y >= b.y - 60 && y <= b.y + b.h + 60, id + " sends the light out of the picture");
      assert(Math.hypot(p.off[0] - p.on[0], p.off[1] - p.on[1]) > 8, id + ": right and wrong look the same");
    }
    assert.equal(plates, 373 * 4);
    for (const q of PLACEMENT) assert(art.OWN[q.id], q.id + " has no picture of its own"); assert.equal(Object.keys(art.OWN).length, 15);
    for (const q of PLACEMENT.filter((q) => art.OWN[q.id].figure)) { const flat = (s) => s.normalize("NFC").replace(/[\s()]/g, ""); assert(flat(q.prompt).includes(flat(art.OWN[q.id].figure).replace("β=", "")), q.id + ": the large figure is not in the question"); }
  },
  labels(art) {
    const wide = (t, b) => { const per = { fig: b.phone ? 10 : b.wide ? 19 : 14, big: b.phone ? 25 : b.wide ? 76 : 48, var: b.phone ? 14 : b.wide ? 30 : 22 }[t.cls] || (b.phone ? 6.4 : b.wide ? 8.8 : 6.9), high = { fig: b.phone ? 24 : b.wide ? 42 : 32, big: b.phone ? 48 : b.wide ? 136 : 88, var: b.phone ? 30 : b.wide ? 60 : 44 }[t.cls] || (b.phone ? 16 : b.wide ? 24 : 18), w = per * (t.text.length + (t.sub ? t.sub.length * 0.6 + 1 : 0)), x = t.x - (t.align === "r" ? w : t.align === "c" ? w / 2 : 0), y = t.y - (t.up ? high : t.mid ? high / 2 : 0); return [x, y, x + w, y + high]; };
    for (const q of PLACEMENT) for (const b of BOXES) for (const part of ["ask", "done"]) {
      const list = tagsOf(pageOf(b, art.specFor(q), art)[part]).map((t) => [t, wide(t, b)]);
      for (const [t, r] of list) assert(r[0] >= -4 && r[2] <= b.W + 4, `${q.id} ${part} at ${b.W}: "${t.text}" leaves the page`);
      list.forEach(([t, r], i) => list.slice(i + 1).forEach(([u, s]) => assert(r[2] <= s[0] + 1 || s[2] <= r[0] + 1 || r[3] <= s[1] + 3 || s[3] <= r[1] + 3, `${q.id} ${part} at ${b.W}: "${t.text}" lies on "${u.text}"`)));
    }
  },
};

const FRAMES = {
  words(q) {
    const texts = [...PLACEMENT, ...REVIEW, ...CHALLENGE].flatMap((i) => [i.prompt, i.title, i.explanation, i.explain, i.hint, i.lead, ...(i.choices || [])]).filter((t) => typeof t === "string");
    assert(texts.length > 2000);
    for (const t of texts) { assert.equal(q.runs(t).map((r) => r.s).join(""), t, "typesetting changed a text: " + t.slice(0, 80)); assert(q.runs(t).every((r) => r.s.length && (!r.as || r.c))); }
    const set = (t) => q.runs(t).filter((r) => r.as).map((r) => [r.as, r.c, r.hat ? 1 : 0].join(""));
    assert.deepEqual(set("A fitted model is y = 2 + 0.5x."), ["vary0", "varx0"]); assert.deepEqual(set("the slope β̂ and xᵀx"), ["varβ1", "varx0", "upT", "varx0"].slice(0, 1).concat(set("the slope β̂ and xᵀx").slice(1)));
    assert.deepEqual(set("ḡ′Sḡ and x̄ₜ₋₁"), ["barg0", "varS0", "barg0", "varx1", "lot0", "lo−0"]); assert.deepEqual(set("don't take a word as a letter, it's A I"), []); assert.deepEqual(set("the 1990s and the 3rd, e.g. a t-test, i.e. the U.S. case"), ["vart0"]); assert.deepEqual(set("yᵢₜ = αᵢ + βxᵢₜ"), ["vary0", "loi0", "lot0", "varα0", "loi0", "varβ0", "varx0", "loi0", "lot0"]); assert.deepEqual(set("an S-shaped curve of P(y=1), S = ḡḡ′"), ["vary0", "varS0", "barg0", "barg0"]); assert.deepEqual(set("(XᵀX)⁻¹Xᵀy"), ["varX0", "upT0", "varX0", "varX0", "upT0", "vary0"]);
  },
  figures(q) {
    let shown = 0;
    for (const i of [...REVIEW, ...CHALLENGE]) { const f = q.figure(i.prompt); if (!f) continue; shown++; const flat = (s) => s.replace(/\s/g, ""); assert(flat(i.prompt).includes(flat(f)), "a figure the question does not have: " + f); assert(f.length <= 34 && !/[a-z]{4,}/i.test(f), "a figure made of words: " + f); assert.equal((f.match(/[([]/g) || []).length, (f.match(/[)\]]/g) || []).length, "an open bracket: " + f); }
    assert(shown >= 10, "hardly a formula is set large: " + shown);
    assert.equal(q.figure("A fitted model is y = 2 + 0.5x. What now?"), "y = 2 + 0.5x"); assert.equal(q.figure("Which statement is right?"), ""); assert.equal(q.figure("Let treated = 1 after the reform."), "", "a word is not a formula"); assert.equal(q.figure("Suppose f(x = 2 holds."), "", "half a bracket is not a formula");
  },
  reasons(q) {
    for (const i of [...PLACEMENT, ...REVIEW, ...CHALLENGE]) { const t = String(i.explanation || i.explain || "").trim(); if (!t) continue; const [a, b] = q.first(t); assert.equal((a + " " + b).trim().replace(/\s+/g, " "), t.replace(/\s+/g, " "), "a reason lost a word"); assert(a && !/^[a-z]/.test(b), "a reason cut inside a sentence: " + b.slice(0, 40)); }
    assert.deepEqual([...q.first("The slope is 0.5. It is not 50%.")], ["The slope is 0.5.", "It is not 50%."]);
  },
  flow(q) {
    const mark = (key, x, from) => ({ key, p: [x, 0, x, 0], ...(from ? { from: [x, 0, x, 0] } : {}) }), olds = [0, 1, 2, 3].map((i) => ({ key: "a" + i, p: [i, 0, i, 0] }));
    const same = q.couple(olds, [mark("a2", 9), mark("a0", 5), mark("z", 1)]); assert(same.some(([i, j]) => i === 2 && j === 0) && same.some(([i, j]) => i === 0 && j === 1), "a mark that stays must stay itself");
    for (const [n, m] of [[4, 9], [40, 7], [900, 1100], [1240, 1240], [0, 5], [5, 0]]) { const a = Array.from({ length: n }, (_, i) => ({ key: "a" + i, p: [i, 0, i, 0] })), b = Array.from({ length: m }, (_, i) => mark("b" + i, i)), c = q.couple(a, b); assert(c.length <= q.N && c.length >= Math.min(q.N, Math.max(n, m)), "light lost between two pictures"); assert.equal(new Set(c.filter((p) => p[1] >= 0).map((p) => p[1])).size, m, "a mark nobody becomes"); assert.equal(new Set(c.filter((p) => p[0] >= 0).map((p) => p[0])).size, n, "a mark that goes nowhere"); }
  },
};

const failures = (judges, thing) => Object.entries(judges).filter(([, judge]) => { try { judge(thing); return false; } catch (error) { if (error.code !== "ERR_ASSERTION") throw error; return true; } }).map(([name]) => name);

const art = boot(ART, "__QuizArtTest"), frame = boot(FRAME, "__QuizTest");
for (const judge of Object.values(JUDGES)) judge(art);
for (const judge of Object.values(FRAMES)) judge(frame);
assert.equal(FIX.provenance.sha256, createHash("sha256").update(read("tests/" + FIX.provenance.generator)).digest("hex"), "the generator changed without its fixture");

const PLANTED = [
  ["the line is not the fit", "line", [["e: e[i] - f.level - f.slope * v, y: a + slope * v + e[i] - f.level - f.slope * v", "e: e[i], y: a + slope * v + e[i]"]]],
  ["least squares through the origin", "statistics", [["return { slope, level: my - slope * mx };", "return { slope, level: my - slope * mx * 0.9 };"]]],
  ["the second ordering is the first", "statistics", [["const P = order === 0 ? chol2(S)", "const P = order >= 0 ? chol2(S)"]]],
  ["a real root for a complex pair", "statistics", [["[[tr / 2, Math.sqrt(-q)], [tr / 2, -Math.sqrt(-q)]]", "[[tr / 2 + Math.sqrt(-q), 0], [tr / 2 - Math.sqrt(-q), 0]]"]]],
  ["the root's real part printed as its size", "series", [["\"root \" + Math.hypot(ev[0][0], ev[0][1]).toFixed(2)", "\"root \" + Math.abs(ev[0][0]).toFixed(2)"]]],
  ["an effect that forgets the control group", "differences", [["gap = t1 - t0 - (c1 - c0)", "gap = t1 - t0"]]],
  ["the answer printed before the question is answered", "differences", [["const ask = { marks: [...posts, ...go(\"t\", t0, t1, \"white\", 0.15), ...go(\"c\", c0, c1, \"ice\", 0.25), ...ends], tags };", "const ask = { marks: [...posts, ...go(\"t\", t0, t1, \"white\", 0.15), ...go(\"c\", c0, c1, \"ice\", 0.25), ...ends], tags: [...tags, { x: X(1), y: b.y, text: String(gap), align: \"l\" }] };"]]],
  ["probabilities printed as odds", "curve", [["text: String(Math.round(Math.exp(beta * v)))", "text: String(Math.round(10 * P(v)))"]]],
  ["a probit in place of the logit", "curve", [["P = (v) => logistic(beta * v), n = b.phone ? 40 : 74", "P = (v) => logistic(1.7 * beta * v), n = b.phone ? 40 : 74"]]],
  ["the pooled slope as the within slope", "groups", [["within = ols(wx, wy)", "within = ols(all.map((p) => p[0]), all.map((p) => p[1]))"]]],
  ["degrees of freedom count the parameters", "counts", [["free: m - k", "free: k"]]],
  ["three lit points for two", "counts", [["lit = Math.round(o.p * 1000)", "lit = Math.round(o.p * 1000) + 1"]]],
  ["a disc crowded in the middle", "counts", [["const q = R * Math.sqrt((i + 0.5) / 1000)", "const q = R * (i + 0.5) / 1000"]]],
  ["the light sits on the first crossing", "counts", [["best = agree(rows), S", "best = solve2([[rows[0][0], rows[0][1]], [rows[1][0], rows[1][1]]], [rows[0][2], rows[1][2]]), S"]]],
  ["an ellipse of another matrix", "weights", [["const ring = (key, M, s, tone, d) => strip(key, curve(80, (u) => { const a = Math.cos(2 * Math.PI * u) * s,", "const ring = (key, M, s, tone, d) => strip(key, curve(80, (u) => { const a = Math.cos(2 * Math.PI * u) * s * 1.1,"]]],
  ["a summit beside the summit", "likelihood", [["best = n / sum, lo", "best = n / sum * 1.05, lo"]]],
  ["a forecast whose width never grows", "forecast", [["Math.sqrt(range(k, (j) => ar ** (2 * j)).reduce((s, v) => s + v, 0))", "Math.sqrt(k ? 1 : 0)"]]],
  ["days counted past the wrong side", "days", [["past = y.map((q, t) => q < -2.33 * s[t])", "past = y.map((q, t) => Math.abs(q) > 2.33 * s[t])"]]],
  ["a line at one deviation", "days", [["past = y.map((q, t) => q < -2.33 * s[t])", "past = y.map((q, t) => q < -1 * s[t])"]]],
  ["days ahead spaced by their order", "ahead", [["X = (g) => b.x + Math.sqrt(g / span) * b.w, most", "X = (g) => b.x + g / span * b.w, most"]]],
  ["a wrong answer drawn on the line", "map", [["Y(m.topic) - (m.state === \"off\" ? up : 0)", "Y(m.topic)"]]],
  ["a hop that falls short", "map", [["return [lerp(p[0], q[0], u), lerp(p[1], q[1], u) - 4 * u * (1 - u) * high(p, q)];", "return [lerp(p[0], q[0], u * 0.96), lerp(p[1], q[1], u) - 4 * u * (1 - u) * high(p, q)];"]]],
  ["a right answer off the line", "line", [["on: [X(at), Y(a + s * at)], off", "on: [X(at), Y(a + s * at + 0.4)], off"]]],
  ["two marks of one name", "honest", [["dot(\"d\" + i, X(gap[i]), tops[i]", "dot(\"b\" + i, X(gap[i]), tops[i]"], ["strip(\"t\", range(n, (t) => [X(t), Y(c[t])])", "strip(\"s\", range(n, (t) => [X(t), Y(c[t])])"]]],
  ["a loss coloured red", "honest", [["\"two walks, one tie\"", "\"two walks, one tie at NaN\""]]],
  ["labels in one place", "labels", [["y: Y(1) + 8, text: \"1\", align: \"l\" }, { x: b.x + b.w, y: Y(0) - 8, text: \"0\", align: \"r\", up: true }", "y: Y(1) + 8, text: \"1\", align: \"l\" }, { x: b.x, y: Y(1) + 8, text: \"0\", align: \"l\" }"]]],
  ["a generator with a lean", "draws", [["spare = v * m;\n      return u * m;", "spare = v * m;\n      return Math.abs(u * m) * 0.2 + u * m;"]]],
];
const BROKEN = [
  ["typesetting that drops the hat", "words", [["out.push({ s: m[2] + m[3], as: \"var\"", "out.push({ s: m[2], as: \"var\""]]],
  ["the article set as a variable", "words", [["([b-zB-DF-HJ-Z](?!", "([a-zA-Z](?!"]]],
  ["a sentence set as a formula", "figures", [["!/[a-z]{4,}|^P\\(/i.test(m) &&", ""]]],
  ["a formula with an open bracket", "figures", [[" && (m.match(/[([]/g) || []).length === (m.match(/[)\\]]/g) || []).length", ""]]],
  ["a reason cut at a decimal point", "reasons", [["[.!?])\\s+(?=[A-ZΑ-Ω“\"'β(])", "[.!?])\\s*(?=[A-ZΑ-Ω“\"'β(0-9])"]]],
  ["marks forgotten between two pictures", "flow", [["marks.forEach((m, j) => { if (!met.has(j)) out.push([-1, j]); });", ""]]],
  ["a mark that becomes another mark", "flow", [["if (j !== undefined) { out.push([i, j]); met.add(j); } else left.push(i);", "left.push(i);"]]],
];
let caught = 0;
for (const [name, judge, changes] of PLANTED) { const hit = failures({ [judge]: JUDGES[judge] }, boot(edited(ART, changes), "__QuizArtTest")); assert.deepEqual(hit, [judge], "a planted wrong build passed: " + name); caught++; }
for (const [name, judge, changes] of BROKEN) { const hit = failures({ [judge]: FRAMES[judge] }, boot(edited(FRAME, changes), "__QuizTest")); assert.deepEqual(hit, [judge], "a planted wrong build passed: " + name); caught++; }

console.log(`Quiz pictures OK: 373 questions drawn at four sizes, every figure held to numpy ${FIX.provenance.numpy}, scipy ${FIX.provenance.scipy} and statsmodels ${FIX.provenance.statsmodels}, ${caught} planted wrong builds caught.`);
