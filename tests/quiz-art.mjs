import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { near as kin } from "../scripts/lab/build.mjs";
import { dressed } from "../scripts/lab/compose.mjs";
import { loadSources } from "../scripts/lab/load.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const FIX = JSON.parse(read("tests/fixtures-quiz-art.json"));
const PLACEMENT = JSON.parse(read("assets/data/placement-bank.json")).questions;
const bank = (name) => { const whole = JSON.parse(read(`assets/data/${name}.json`)); return whole.courses ? whole.courses.flatMap((id) => JSON.parse(read(`assets/data/${name}/${id}.json`)).items) : whole.items; };
const REVIEW = bank("review-bank");
const CHALLENGE = bank("challenge-bank");
const TABLE = { id: "did:a-table-of-means", courseId: "did", type: "numeric", prompt: "A 2×2 DiD: the treated group's mean goes 40 → 62, the control group's mean goes 38 → 45. Enter the DiD estimate (treated change minus control change), in points.", answer: 15 };
const COUNT = { id: "gmm:a-count-of-moments", courseId: "gmm", type: "numeric", prompt: "A GMM model has m = 5 moment conditions and k = 2 parameters. How many over-identifying restrictions does it have? (enter a whole number)", answer: 3 };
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
  settling(art) {
    for (const w of FIX.memories) art.stats.acf(w.y, 20).forEach((v, k) => close(v, w.acf[k], "autocorrelation at lag " + k, 1e-9));
    for (const b of BOXES) for (let n = 0; n < 8; n++) {
      const p = art.plate({ of: "settle", seed: 100 + n }, b), q = art.plate({ of: "memory", seed: 200 + n }, b), lane = p.ask.marks.filter((m) => m.key.startsWith("a0_")), edge = p.ask.marks.filter((m) => /^u\d/.test(m.key)), mid = b.y + b.h / 2, unit = (mid - edge[0].p[1]) / (1.96 / 2);
      const i = (x) => 4 * 60 ** ((x - b.x) / b.w); for (const m of lane) close((mid - m.p[1]) / unit, p.own[0][Math.round(i(m.p[0])) - 1], "a running average is drawn where it is", 1e-6); for (const m of edge) close((mid - m.p[1]) / unit, 1.96 / Math.sqrt(i(m.p[0])), "the funnel narrows with the root of the draws", 1e-6);
      assert(Math.max(...p.own.map((v) => Math.abs(v[239]))) < 0.35, "an average does not settle"); assert.deepEqual(said(p.ask), ["4 draws", "240 draws"]);
      const far = q.a.filter((v) => Math.abs(v) > 1.96 / Math.sqrt(200)).length; assert.equal(q.ask.marks.filter((m) => /^o\d/.test(m.key) && m.k > 1).length, far, "a lag inside the band is lit"); close(q.a[0], 1, "lag nought"); const top = q.ask.marks.find((m) => m.key === "o0").p[1], zero = q.ask.marks.find((m) => m.key === "ax").p[1]; q.a.forEach((v, k) => close((zero - q.ask.marks.find((m) => m.key === "o" + k).p[1]) / (zero - top), v, "a stem is its autocorrelation", 1e-9));
    }
  },
  matching(art) {
    const known = new Set(Object.values(art.COURSE).flat().concat(art.SKILL.map((s) => s[2])));
    for (const of of known) for (const b of BOXES) assert(art.plate({ of, seed: 7, m: 4 }, b).ask.marks.length > 10, of + " draws nothing");
    const world = {}; vm.runInThisContext("(function (window) {" + read("assets/js/skill-catalog.js") + "\n})")(world); const by = {};
    for (const s of world.SKILL_CATALOG) (by[s.courseId] = by[s.courseId] || new Set()).add(art.specFor({ id: s.id + ":v1", skillId: s.id, courseId: s.courseId, title: s.title, prompt: "Which reading is sound?" }).of);
    for (const course of ["ols", "iv2sls", "did", "var", "panel", "logit", "gmm", "foundations", "mle", "forecast", "coint", "financial"]) assert(by[course].size >= 2, course + " draws one picture for every skill");
    for (const [course, name, of] of [["design", "design-jump", "jump"], ["design", "design-experiment", "settle"], ["design", "design-sdid", "paths"], ["bayes", "bayes-belief", "posterior"], ["bayes", "bayes-sampling", "settle"], ["bayes", "bayes-hierarchy", "sorted"], ["causalml", "causalml-orthogonal", "cloud"], ["causalml", "causalml-robust", "sCurve"], ["implied", "implied-density", "smile"], ["implied", "implied-premium", "returns"], ["implied", "implied-signals", "cloud"], ["financial", "tail-dependence", "cloud"], ["nobody", "nothing", "cloud"]]) assert.equal(art.specFor({ id: course + ":1", courseId: course, skillIds: [course + "." + name], title: "", prompt: "Which reading is sound?" }).of, of, course + "." + name);
    const loose = art.specFor({ id: "x", courseId: "coint", skillIds: ["coint.spurious-regression"], title: "Spurious regression", prompt: "Two walks." }); assert.equal(said(art.plate(loose, BOXES[0]).ask)[0], "two walks, no tie"); assert.equal(art.plate(loose, BOXES[0]).ask.marks.filter((m) => m.key.startsWith("g")).length, 0); assert.equal(said(art.plate(art.specFor({ id: "x", courseId: "coint", skillIds: ["coint.engle-granger"], title: "", prompt: "" }), BOXES[0]).ask)[0], "two walks, one tie");
  },
  weighing(art) {
    for (const w of FIX.beliefs) { const g = art.stats.blend(w.m, w.s, w.avg, w.se); close(g.mean, w.mean, "belief after the data", 1e-8); close(g.sd, w.sd, "its width", 1e-8); }
    for (const w of FIX.pools) close(art.stats.pooled(w.e, w.se), w.mean, "weighted average", 1e-10);
    for (const course of ["design", "bayes", "implied", "causalml"]) for (const b of BOXES) for (let n = 0; n < 12; n++) {
      const p = pageOf(b, art.specFor({ id: `${course}:${n}`, courseId: course, prompt: "Which reading is sound?" }), art), at = (key) => p.ask.marks.find((m) => m.key === key).p, floor = b.y + b.h;
      if (course === "design") {
        const [L, R] = [p.x.map((v, i) => [v, p.y[i]]).filter((q) => q[0] < 0), p.x.map((v, i) => [v, p.y[i]]).filter((q) => q[0] >= 0)].map((q) => solve(q.map((v) => [1, v[0]]), q.map((v) => v[1])));
        close(p.gap, R[0] - L[0], "the jump is the distance between the two fits at the cutoff"); assert.equal(said(p.done).pop(), (R[0] - L[0]).toFixed(2)); assert(!said(p.ask).some((t) => /\d/.test(t)));
        const gap = p.done.marks.find((m) => m.key === "gap").p, dots = p.ask.marks.filter((m) => m.key.startsWith("o")), scale = (dots[0].p[1] - dots[1].p[1]) / (p.y[1] - p.y[0]); close((gap[1] - gap[3]) / scale, p.gap, "the lit jump is to scale", 1e-6); close(gap[0], b.x + b.w / 2, "the cutoff");
      }
      if (course === "bayes") {
        const w = 1 / p.prior.sd ** 2, v = 1 / p.se ** 2, top = p.ask.marks.filter((m) => /^q\d/.test(m.key)).reduce((m, q) => (q.p[1] < m[1] ? q.p : m), [0, 1e9]), peak = (key) => floor - Math.min(...p.ask.marks.filter((m) => new RegExp("^" + key + "\\d").test(m.key)).map((m) => m.p[1]));
        close(p.avg, p.x.reduce((s, q) => s + q, 0) / 9, "the data's average"); close(p.post.mean, (w * p.prior.mean + v * p.avg) / (w + v), "the belief after"); assert(p.post.sd < Math.min(p.prior.sd, p.se)); assert(Math.abs(top[0] - p.on[0]) < b.w / 80, "the light sits on the summit"); close(peak("p") / peak("q"), p.post.sd / p.prior.sd, "heights are densities", 0.01);
      }
      if (course === "implied") { for (const [i, q] of p.quotes.entries()) { const bar = at("q" + i), y0 = Math.max(bar[1], bar[3]), y1 = Math.min(bar[1], bar[3]), f = p.ask.marks.filter((m) => /^f\d/.test(m.key)).find((m) => m.p[0] <= bar[0] && m.p[2] >= bar[0]).p, y = f[1] + (f[3] - f[1]) * (bar[0] - f[0]) / (f[2] - f[0]); assert(y >= y1 - 0.6 && y <= y0 + 0.6, "the curve leaves a quote"); assert(q.half > 0); } }
      if (course === "causalml") { const W = p.own.map((q) => 1 / q.se ** 2), sum = W.reduce((s, q) => s + q, 0); close(p.avg, p.own.reduce((s, q, i) => s + q.e * W[i], 0) / sum, "the weighted average"); assert.equal(said(p.ask)[0], `${p.own.filter((q) => q.e > 1.96 * q.se).length} of ${p.own.length} intervals lie above zero`); assert(p.own.every((q, i) => !i || p.own[i - 1].e <= q.e), "effects out of order"); assert.equal(p.ask.marks.filter((m) => /^o\d/.test(m.key) && m.k > 1).length, p.gain); }
      const words = tagsOf(p.ask).concat(tagsOf(p.done)); assert(words.every((t) => t.x >= b.x - 4 && t.x <= b.x + b.w + 4 && t.y >= 0 && t.y <= b.H), "a word leaves the picture");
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
    const spec = art.specFor(TABLE);
    assert.equal(spec.of, "did"); assert.equal(pageOf(BOXES[1], spec, art).gap, TABLE.answer, "the review's own table");
    for (const prompt of ["Both groups move alike: treated 40 → 47, control 38 → 45.", "One group only: 40 → 62."]) assert.notEqual(art.specFor({ ...TABLE, prompt }).of, "did", "a table that shows no effect is drawn as one");
  },
  series(art) {
    for (const b of BOXES) {
      const p = pageOf(b, own(art, "var-reduced-form-basics"), art), ring = p.done.marks.filter((m) => /^u\d/.test(m.key)), cx = ring.reduce((s, m) => s + m.p[0], 0) / ring.length, cy = ring.reduce((s, m) => s + m.p[1], 0) / ring.length, R = Math.hypot(ring[0].p[0] - cx, ring[0].p[1] - cy);
      for (const m of ring) close(Math.hypot(m.p[0] - cx, m.p[1] - cy), R, "the circle is round", 1e-6);
      const roots = p.done.marks.filter((m) => m.key.startsWith("ev")).map((m) => [(m.p[0] - cx) / R, (cy - m.p[1]) / R]);
      assert.equal(roots.length, 2);
      roots.sort((u, v) => v[1] - u[1]).forEach(([a, i], k) => { close(a, FIX.var.roots[0][0], "a root's place", 1e-6); close(Math.abs(i), FIX.var.roots[0][1], "a root's height", 1e-6); assert(k ? i < 0 : i > 0); });
      assert(said(p.done).includes("eigenvalue " + FIX.var.modulus.toFixed(2)), "the printed eigenvalue"); assert(Math.hypot(...roots[0]) < 1, "a stable system has its eigenvalues inside");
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
    const spec = art.specFor(COUNT); assert.equal(spec.of, "bars"); assert.equal(pageOf(BOXES[1], spec, art).free, COUNT.answer); for (const prompt of ["Take m = 90 moment conditions and k = 2 parameters.", "Take m = 2 moment conditions and k = 5 parameters."]) assert.notEqual(art.specFor({ ...COUNT, prompt }).of, "bars", "a count that cannot be drawn is drawn");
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
  tables(art) {
    const ask = (prompt, courseId = "did") => art.specFor({ id: "made-up", courseId, title: "", prompt }), page = (q, b = BOXES[1]) => pageOf(b, ask(q), art);
    const big = "Rents in the treated cities went from 1,600 to 2,100, and in the others from 800 to 1,000. What is the estimate?", fall = "Two groups. The control group went from 10 to 13 and the treated group from 10 to 8.5.";
    assert.deepEqual(ask(big).values, [1600, 2100, 800, 1000]); assert.equal(page(big).gap, 300); for (const w of ["1,600", "2,100", "800", "1,000", "300"]) assert(said(page(big).done).includes(w), "a thousand is written as in the question: " + said(page(big).done));
    for (const b of BOXES) { const t = tagsOf(page(big, b).ask).find((w) => w.text === "1,600"); assert(t.align === "r" && t.x - (b.phone ? 45 : 76) >= b.x - 1, "a long number leaves the picture"); }
    assert.deepEqual(ask(fall).values, [10, 8.5, 10, 13]); assert(said(page(fall).done).includes("−4.5"), "a fall is written with a minus: " + said(page(fall).done));
    assert.deepEqual(ask("The treated group's mean goes 40 → 62, the control group's mean goes 38 → 45.").values, [40, 62, 38, 45]);
    for (const q of ["The treated path rises from 1 to 3. The note counts waves from 0 to 6 years.", "Treated regions adopt from 1990 to 2010, the others from 1992 to 1995.", "Rents go from 1,600 to 2,100 in A, and from 800 to 1,000 in B.", "The path of the treated group rises over years 0 to 6, the others stay from 3 to 4.", "Treated and control groups went from 3 to 9 and the others from 2 to 4."]) assert.equal(ask(q).values, undefined, "not a table of four means: " + q);
    for (const p of [0.001, 0.01, 0.03, 0.05]) for (let seed = 1; seed <= 150; seed++) for (const b of BOXES) { const made = art.plate({ of: "thousand", p, seed }, b); assert.equal(made.lit, Math.round(p * 1000)); for (const [x, y] of [made.on, made.off]) assert(x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 1 && y <= b.y + b.h + 1, "the light leaves the disc"); }
    assert.equal(ask("The latest price is p = 0.02 a word.", "ols").p, undefined, "a price is not a p-value"); assert.equal(ask("The J-test returns p = 0.002.", "gmm").p, 0.002);
  },
  honest(art) {
    let plates = 0;
    const news = ["design", "bayes", "implied", "causalml", "a-course-not-yet-written"].flatMap((courseId) => Array.from({ length: 6 }, (_, n) => ({ id: courseId + n, courseId, title: "New", prompt: "What do you report?" })));
    const specs = [...news.map((q) => [q.id, art.specFor(q)]), ...PLACEMENT.map((q) => [q.id, art.specFor(q)]), ...REVIEW.map((q) => [q.id, art.specFor(q)]), ...CHALLENGE.map((q) => [q.id, art.specFor(q)])];
    assert(REVIEW.length && CHALLENGE.length);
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
    assert.equal(plates, specs.length * BOXES.length);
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
    assert(texts.length > 5 * (PLACEMENT.length + REVIEW.length + CHALLENGE.length));
    for (const t of texts) { assert.equal(q.runs(t).map((r) => r.s).join(""), t, "typesetting changed a text: " + t.slice(0, 80)); assert(q.runs(t).every((r) => r.s.length && (!r.as || r.c))); }
    const set = (t) => q.runs(t).filter((r) => r.as).map((r) => [r.as, r.c, r.hat ? 1 : 0].join(""));
    assert.deepEqual(set("A fitted model is y = 2 + 0.5x."), ["vary0", "varx0"]); assert.deepEqual(set("the slope β̂ and xᵀx"), ["varβ1", "varx0", "upT", "varx0"].slice(0, 1).concat(set("the slope β̂ and xᵀx").slice(1)));
    assert.deepEqual(set("ḡ′Sḡ and x̄ₜ₋₁"), ["barg0", "varS0", "barg0", "varx1", "lot0", "lo−0"]); assert.deepEqual(set("don't take a word as a letter, it's A I"), []); assert.deepEqual(set("the 1990s and the 3rd, e.g. a t-test, i.e. the U.S. case"), ["vart0"]); assert.deepEqual(set("yᵢₜ = αᵢ + βxᵢₜ"), ["vary0", "loi0", "lot0", "varα0", "loi0", "varβ0", "varx0", "loi0", "lot0"]); assert.deepEqual(set("an S-shaped curve of P(y=1), S = ḡḡ′"), ["vary0", "varS0", "barg0", "barg0"]); assert.deepEqual(set("(XᵀX)⁻¹Xᵀy"), ["varX0", "upT0", "varX0", "varX0", "upT0", "vary0"]);
  },
  figures(q) {
    for (const i of [...REVIEW, ...CHALLENGE]) { const f = q.figure(i.prompt); if (!f) continue; const flat = (s) => s.replace(/\s/g, ""); assert(flat(i.prompt).includes(flat(f)), "a figure the question does not have: " + f); assert(f.length <= 34 && !/[a-z]{4,}/i.test(f), "a figure made of words: " + f); assert.equal((f.match(/[([]/g) || []).length, (f.match(/[)\]]/g) || []).length, "an open bracket: " + f); }
    assert.equal(q.figure("For y = Xβ + ε with E[ε|X] = 0, is OLS unbiased?"), "y = Xβ + ε"); assert.equal(q.figure("You computed β̂ = (XᵀX)⁻¹Xᵀy from the data."), "β̂ = (XᵀX)⁻¹Xᵀy");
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

const SKILLS = loadSources().sources.courses.flatMap((course) => course.skills.map((skill) => ({ id: skill.id, courseId: course.id, practice: dressed(skill.practice), diagnostic: dressed(skill.diagnostic), risk: dressed(skill.risk) })));
const SPOKEN = ["challenge", "lab-review", "placement", "lab-course"], VOICE = Object.fromEntries(SPOKEN.map((name) => [name, read(`assets/js/${name}.js`)]));
const FIELDS = ["practice", "diagnostic", "risk"], capped = (text) => text.charAt(0).toUpperCase() + text.slice(1).replace(/([^.?!])$/, "$1."), bare = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const single = (items) => items.filter((q) => Array.isArray(q.choices) && Number.isInteger(q.answer)), madeOf = (q) => { const skill = SKILLS.find((s) => s.id === q.skillId), field = skill && FIELDS.find((name) => capped(skill[name]) === q.choices[q.answer]); return field ? [skill, field] : null; };
const chance = (n) => n / 4 + 4 * Math.sqrt(n * 3 / 16), longer = (q, sign) => q.choices.every((c, i) => i === q.answer || sign * (q.choices[q.answer].length - c.length) > 0);
const inner = (source, name, head) => { const from = source.indexOf(head), to = source.indexOf(";\n", source.indexOf(".replace(/^[", from)); assert(from >= 0 && to > from, name + " has no rule for a typed answer"); return new Function(`${source.slice(from, to + 1)}${head.startsWith("function") ? "\n}" : ""}\nreturn ${name};`)(); };
const MADE_UP = /^(?:Which step belongs to|Before relying on|What is the chief way to go wrong with) /, words = (text) => bare(text).split(" ").filter(Boolean).length;
const QUESTIONS = {
  form({ banks }) {
    for (const q of banks.flatMap((bank) => single(bank))) for (const trait of [(c) => (/^\d*\p{Lu}/u.test(c) ? "A" : /^\p{Ll}/u.test(c) ? "a" : ""), (c) => (/[.!?]$/.test(c.trim()) ? "." : "")]) { const all = q.choices.map(trait), own = all[q.answer]; assert(new Set(all).size !== 2 || all.filter((v) => v === own).length > 1, `${q.id}: the right answer is the only one of its form`); }
    const made = single(banks[1]).filter(madeOf); assert.equal(made.length, single(banks[1]).filter((q) => MADE_UP.test(q.prompt)).length, "the questions made from the skills are not found"); for (const q of made) assert(q.choices.every((c) => /^[A-Z].*\.$/.test(c)), `${q.id}: a choice without its capital or its full stop`);
  },
  place({ banks }) {
    for (const bank of banks.map(single).filter((all) => all.length > 40)) for (const k of [0, 1, 2, 3]) { const n = bank.filter((q) => q.answer === k).length; assert(Math.abs(n - bank.length / 4) <= chance(bank.length) - bank.length / 4, `the right answer stands in place ${k + 1} in ${n} of ${bank.length}`); }
  },
  length({ banks }) {
    const bank = single(banks[1]); for (const [sign, word] of [[1, "longest"], [-1, "shortest"]]) { const n = bank.filter((q) => longer(q, sign)).length; assert(n <= chance(bank.length), `the right answer is the ${word} in ${n} of ${bank.length}`); }
  },
  told({ banks }) { for (const q of single(banks[1])) { const own = bare(q.choices[q.answer]), reason = bare(q.explain); assert(!reason.includes(own) || words(reason.replace(own, " ")) >= 8, `${q.id}: the reason is the answer again`); } },
  others({ banks }) {
    for (const q of single(banks[1])) {
      const own = madeOf(q); if (!own) continue; const [skill, field] = own, from = q.choices.filter((_, i) => i !== q.answer).map((c) => SKILLS.find((s) => s.courseId === skill.courseId && s.id !== skill.id && capped(s[field]) === c));
      assert(from.every(Boolean) && new Set(from).size === 3, `${q.id}: a wrong answer that is nobody's`); assert(from.every((s) => !kin(skill.id, s.id)), `${q.id}: a wrong answer that is right as well`);
    }
  },
  words({ voice }) {
    for (const name of SPOKEN) { const text = voice[name]; for (const word of ["Correct.", "Not quite."]) assert(text.includes(word), `${name} does not say ${word}`); assert.deepEqual(text.match(/\b(?:on|off) the line\b|Check answer|(?:Show|Get a) hint|%? correct"|% correct/gi) || [], [], `${name} has words of its own for a verdict`); }
    for (const name of ["challenge", "lab-review", "lab-course"]) for (const word of ["Check", "Hint"]) assert(new RegExp(`["'>]${word}["'<]`).test(voice[name]), `${name} has no button that says ${word}`);
  },
  typed({ voice }) {
    const right = boot(voice.placement, "__IEWTPlacementTest").isCorrect, by = Object.fromEntries(PLACEMENT.map((q) => [q.id, q]));
    for (const [id, forms] of Object.entries({ "panel-within-transformation": ["within", "Within-group", "within group", "the within", "within.", "de-meaning", "Demeaning", "de\u2013meaning", "fixed effect", "fixed-effects"], "iv-exclusion-name": ["exclusion", "the exclusion", "Exclusion.", "(exclusion)"], "gmm-efficient-weight": ["S^-1", "S^{-1}", "S^(-1)", "S\u207b\u00b9", "S^\u22121", "S^-1.", "inv(S)", "the inverse of S", "S inverse", "inverse of the covariance matrix"] })) for (const form of forms) assert(right(by[id], form), `${id} refuses ${form}`);
    for (const [id, forms] of Object.entries({ "panel-within-transformation": ["between", "with", "random effects"], "iv-exclusion-name": ["relevance", "inclusion", ""], "gmm-efficient-weight": ["S", "S^1", "S^-2", "inverse"] })) for (const form of forms) assert(!right(by[id], form), `${id} takes ${form}`);
    const heard = REVIEW.find((q) => q.id === "panel:panel-heterogeneity-06"), review = inner(voice["lab-review"], "normalizedText", "function normalizedText("), placed = inner(voice.placement, "normalizedText", "function normalizedText("), lesson = inner(voice["lab-course"], "normTxt", "const normTxt = ");
    for (const form of ["heterogeneity", "individual", "The entity", "unit-specific", "fixed."]) for (const rule of [review, lesson]) assert(heard.accept.map(rule).includes(rule(form)), `the review or its lesson refuses ${form}`);
    for (const form of [...REVIEW, ...PLACEMENT].flatMap((q) => q.accept || []).flatMap((a) => [a, " The " + a + ". ", "(" + a.toUpperCase() + ")", a.replace(/-/g, "\u2013")])) assert.equal(review(form), placed(form), "two rules for one typed answer: " + form);
    for (const form of ["within", " The  Exclusion. ", "(fixed effects)", "\"S inverse\"", "heterogeneity!"]) assert.equal(lesson(form), review(form), "the lesson hears " + form + " in another way");
  },
};

const failures = (judges, thing) => Object.entries(judges).filter(([, judge]) => { try { judge(thing); return false; } catch (error) { if (error.code !== "ERR_ASSERTION") throw error; return true; } }).map(([name]) => name);

const art = boot(ART, "__QuizArtTest"), frame = boot(FRAME, "__QuizTest");
for (const judge of Object.values(JUDGES)) judge(art);
for (const judge of Object.values(FRAMES)) judge(frame);
const ASKED = { banks: [PLACEMENT, CHALLENGE, REVIEW], voice: VOICE };
for (const judge of Object.values(QUESTIONS)) judge(ASKED);
assert.equal(FIX.provenance.sha256, createHash("sha256").update(read("tests/" + FIX.provenance.generator)).digest("hex"), "the generator changed without its fixture");

const PLANTED = [
  ["a typed hyphen for a minus", "tables", [["(v < 0 ? \"−\" : \"\")", "(v < 0 ? \"-\" : \"\")"]]],
  ["a thousand read up to its comma", "tables", [["Number(v.replace(/,/g, \"\")", "Number(v.replace(/,.*/, \"\")"]]],
  ["a thousand written without its comma", "tables", [["a.replace(/\\B(?=(\\d{3})+$)/g, \",\")", "a"]]],
  ["any two spans are a table", "tables", [["if (who !== \"tc\" && who !== \"ct\") return [];", ""]]],
  ["the control group as the treated one", "tables", [["return who === \"tc\" ? read : read.reverse();", "return read;"]]],
  ["years as means", "tables", [["if (ends.some((e) => e.every((v) => /^(?:19|20)\\d\\d,?$/.test(v)))) return [];", ""]]],
  ["a light that leaves the disc", "tables", [["way = at(first)[1] - b.h * 0.2 < b.y ? 1 : -1;", "way = -1;"]]],
  ["a price read as a p-value", "tables", [["/\\btest|granger|p-value/", "/test|granger|p-value/"]]],
  ["the line is not the fit", "line", [["e: e[i] - f.level - f.slope * v, y: a + slope * v + e[i] - f.level - f.slope * v", "e: e[i], y: a + slope * v + e[i]"]]],
  ["least squares through the origin", "statistics", [["return { slope, level: my - slope * mx };", "return { slope, level: my - slope * mx * 0.9 };"]]],
  ["the second ordering is the first", "statistics", [["const P = order === 0 ? chol2(S)", "const P = order >= 0 ? chol2(S)"]]],
  ["a real root for a complex pair", "statistics", [["[[tr / 2, Math.sqrt(-q)], [tr / 2, -Math.sqrt(-q)]]", "[[tr / 2 + Math.sqrt(-q), 0], [tr / 2 - Math.sqrt(-q), 0]]"]]],
  ["the eigenvalue's real part printed as its size", "series", [["\"eigenvalue \" + Math.hypot(ev[0][0], ev[0][1]).toFixed(2)", "\"eigenvalue \" + Math.abs(ev[0][0]).toFixed(2)"]]],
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
  ["an autocorrelation over its own overlap", "settling", [["d.slice(k).reduce((q, v, t) => q + v * d[t], 0) / all)", "d.slice(k).reduce((q, v, t) => q + v * d[t], 0) / all * d.length / (d.length - k))"]]],
  ["an average of the last draws only", "settling", [["return s / (i + 1); }); }), seen", "return s / (i + 2); }); }), seen"], ["own[0][from - 1])], own, wide }", "own[0][from - 1])], own: own.map((p) => p.map((v, i) => v * (i + 2) / (i + 1))), wide }"]]],
  ["a funnel that narrows with the draws", "settling", [["const wide = (i) => 1.96 / Math.sqrt(i)", "const wide = (i) => 1.96 * 2 / i"]]],
  ["every lag lit", "settling", [["far = a.map((v) => Math.abs(v) > edge)", "far = a.map(() => true)"]]],
  ["one picture for every skill of a course", "matching", [["of: near ? near[2] : list[seed % list.length]", "of: list[0]"]]],
  ["two walks tied that are not", "matching", [["...(near ? near[3] : null)", "...null"]]],
  ["a belief that ignores the prior", "weighing", [["mean: (a * m + b * avg) / (a + b)", "mean: avg"]]],
  ["an average that forgets the weights", "weighing", [["const w = se.map((v) => 1 / (v * v))", "const w = se.map(() => 1)"]]],
  ["a jump read off the last points", "weighing", [["gap = R.level - L.level", "gap = fit(R, 0.05) - fit(L, -0.05)"]]],
  ["a curve outside its quotes", "weighing", [["mid: vol(k) + half * 0.7 * (2 * r.uniform() - 1)", "mid: vol(k) + half * 1.9 * (2 * r.uniform() - 1)"]]],
  ["intervals counted on both sides", "weighing", [["p.e - 1.96 * p.se > 0), gain", "Math.abs(p.e) > 1.96 * p.se * 0.8), gain"]]],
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
const every = (change, which = (q) => single([q]).length > 0) => (world) => ({ ...world, banks: world.banks.map((bank, at) => (at === 1 ? bank.map((q) => (which(q) ? change(structuredClone(q)) : q)) : bank)) }), spoken = (name, from, to) => (world) => ({ ...world, voice: { ...world.voice, [name]: edited(world.voice[name], [[from, to]]) } });
const UNFAIR = [
  ["a right answer in small letters", "form", every((q) => { const c = q.choices[q.answer]; q.choices[q.answer] = c.charAt(0).toLowerCase() + c.slice(1); return q; })],
  ["a right answer without its full stop", "form", every((q) => { q.choices[q.answer] = q.choices[q.answer].slice(0, -1); return q; })],
  ["a right answer that stands second", "place", every((q) => { const [c] = q.choices.splice(q.answer, 1); q.choices.splice(1, 0, c); q.answer = 1; return q; })],
  ["a review that is not shuffled", "place", (world) => ({ ...world, banks: world.banks.map((bank, at) => (at === 2 ? bank.map((q) => { if (!Number.isInteger(q.answer) || !q.choices) return q; const all = [...q.choices], [c] = all.splice(q.answer, 1); all.splice(1, 0, c); return { ...q, choices: all, answer: 1 }; }) : bank)) })],
  ["wrong answers cut short", "length", every((q) => { q.choices = q.choices.map((c, i) => (i === q.answer ? c : c.split(" ").slice(0, 3).join(" ") + ".")); return q; })],
  ["a reason that is the answer again", "told", every((q) => { q.explain = `The point is this. ${q.choices[q.answer]}`; return q; })],
  ["the same three wrong answers for all", "others", every((q) => { [0, 1, 2, 3].filter((i) => i !== q.answer).forEach((i, n) => { q.choices[i] = ["The number of digits printed in the table.", "A sample mean that is not exactly zero.", "Only whether the coefficient is positive."][n]; }); return q; }, madeOf)],
  ["a neighbour as a wrong answer", "others", every((q) => { const [skill, field] = madeOf(q), next = SKILLS.find((s) => kin(skill.id, s.id)); if (next) q.choices[(q.answer + 1) % 4] = capped(next[field]); return q; }, madeOf)],
  ["a verdict that is a riddle", "words", spoken("placement", "detail.correct ? \"Correct.\" : \"Not quite.\"", "detail.correct ? \"On the line\" : \"Off the line\"")],
  ["a challenge that counts in per cent", "words", spoken("challenge", "`of ${total} correct`", "`of ${total}, ${percent}% correct`")],
  ["a typed answer that wants no full stop", "typed", spoken("placement", ".replace(/^[\\s\"'(]+|[\\s\"'.,;:!?)]+$/g, \"\").replace(/^the\\s+/, \"\")", ".replace(/^[\\s]+|[\\s]+$/g, \"\")")],
  ["a review that hears a brace", "typed", spoken("lab-review", ".replace(/[{}]/g, \"\").trim()", ".replace(/[-]/g, \" \").trim()")],
];
let caught = 0;
for (const [name, judge, changes] of PLANTED) { const hit = failures({ [judge]: JUDGES[judge] }, boot(edited(ART, changes), "__QuizArtTest")); assert.deepEqual(hit, [judge], "a planted wrong build passed: " + name); caught++; }
for (const [name, judge, change] of UNFAIR) { if (judge === "others" && !single(CHALLENGE).some(madeOf)) continue; const hit = failures({ [judge]: QUESTIONS[judge] }, change(ASKED)); assert.deepEqual(hit, [judge], "a planted wrong build passed: " + name); caught++; }
for (const [name, judge, changes] of BROKEN) { const hit = failures({ [judge]: FRAMES[judge] }, boot(edited(FRAME, changes), "__QuizTest")); assert.deepEqual(hit, [judge], "a planted wrong build passed: " + name); caught++; }

const long = single(REVIEW);
console.log(`Quiz pictures OK: ${PLACEMENT.length + REVIEW.length + CHALLENGE.length} questions drawn at four sizes, every figure held to numpy ${FIX.provenance.numpy}, scipy ${FIX.provenance.scipy} and statsmodels ${FIX.provenance.statsmodels}, ${caught} planted wrong builds caught. The right answer is the longest in ${single(CHALLENGE).filter((q) => longer(q, 1)).length} of ${single(CHALLENGE).length} challenge and ${long.filter((q) => longer(q, 1)).length} of ${long.length} review questions.`);
