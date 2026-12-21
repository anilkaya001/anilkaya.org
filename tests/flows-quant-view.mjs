import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyTransforms, absolutise } from "./truth/mutants.mjs";
import { compare } from "./lib/cpu-budget.mjs";
import { buildQuantBundle, VIEW_BUNDLE_ENTRY, VIEW_BUNDLE_OUT, VIEW_GLOBAL } from "../scripts/build-flows-quant-bundle.mjs";
import * as density from "../shared/flows-quant-density.js";
import { sliceCallU } from "../shared/flows-quant-smile.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
const LAW = "shared/flows-quant-view.js", SEARCH = "shared/flows-quant-view-search.js";
const fx = JSON.parse(readFileSync(path.join(HERE, "fixtures-view.json"), "utf8"));

let checks = 0, planted = 0;
const ok = (c, m) => { if (!c) assert.fail(m); checks++; };
const near = (a, b, tol, m) => ok(typeof a === "number" && Number.isFinite(a) && Math.abs(a - b) <= tol, `${m}: ${a} against ${b}`);
const rel = (a, b, tol, m) => near(a, b, tol * Math.max(1e-12, Math.abs(b)), m);

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const dataUrl = (text) => "data:text/javascript;base64," + Buffer.from(text).toString("base64");
async function variant({ law = [], search = [] } = {}, salt = 0) {
  const read = (rel2) => readFileSync(path.join(ROOT, rel2), "utf8"), dir = path.join(ROOT, "shared");
  const lawUrl = law.length ? dataUrl(absolutise(applyTransforms(read(LAW), law, LAW), dir) + "\n".repeat(salt)) : pathToFileURL(path.join(ROOT, LAW)).href;
  const body = applyTransforms(read(SEARCH), search, SEARCH).replace('"./flows-quant-view.js"', JSON.stringify(lawUrl));
  const V = await import(lawUrl);
  const Q = law.length || search.length ? await import(dataUrl(absolutise(body, dir) + "\n".repeat(salt))) : await import(pathToFileURL(path.join(ROOT, SEARCH)).href);
  return { V, Q };
}

const sliceOf = (w) => ({ method: "svi", T: w.T, F: w.F, D: w.D, params: w.params });
const lawsOf = (V) => fx.worlds.map((w) => V.marketLaw(sliceOf(w), w.kq));
const viewOf = (law, v) => ({ c: law.m + v.shift * law.sd, sL: v.sL, sR: v.sR });
const legKey = (legs) => legs.map((l) => (l.qty > 0 ? "+" : "") + l.qty + l.type + l.K).join(" ");
const refKey = (legs) => legs.map(([t, K, q]) => (q > 0 ? "+" : "") + q + t + K).join(" ");
const offered = (part) => {
  const longs = part.filter((l) => l.qty > 0), shorts = part.filter((l) => l.qty < 0), spread = (l) => l.type === shorts[0].type && l.K !== shorts[0].K;
  if (shorts.length > 1 || !longs.length || longs.length > 2) return false;
  if (shorts.length) return longs.some((l, i) => spread(l) && (longs.length === 1 || longs[1 - i].K !== shorts[0].K || longs[1 - i].type !== shorts[0].type));
  const put = longs.find((l) => l.type === "P"), call = longs.find((l) => l.type === "C");
  return longs.length === 1 || (!!put && !!call && put.K <= call.K);
};
const pay = (legs, S) => legs.reduce((v, l) => v + l.qty * (l.type === "C" ? Math.max(S - l.K, 0) : Math.max(l.K - S, 0)), 0);

const BATTERY = {
  law({ V }) {
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], r = w.law;
      ok(law.ok, `${w.name} has a law`);
      rel(law.sd, r.sd, 2e-9, `${w.name} deviation`);
      for (const [k, a] of [["q10", law.q10], ["m", law.m], ["q90", law.q90]]) near(a, r[k], 1e-10, `${w.name} ${k}`);
      near(law.left, r.left, 1e-11, `${w.name} mass below its quotes`);
      near(law.right, r.right, 1e-11, `${w.name} mass above its quotes`);
      rel(law.bend, fx.bend * r.sd, 2e-9, `${w.name} bend`);
    });
    const w = fx.worlds[0];
    ok(V.marketLaw(sliceOf(w), null).ok === false && V.marketLaw(sliceOf(w), [0.1, 0.1]).ok === false && V.marketLaw(null, w.kq).ok === false, "no law without a curve and a range");
    ok(V.marketLaw(sliceOf(w), [-0.02, 0.4]).why === "reach" && V.marketLaw(sliceOf(w), [-0.4, 0.02]).why === "reach", "a curve quoted on one side is refused");
    ok(Object.isFrozen(V.VIEW) && V.VIEW.SLOPE_LO === fx.slope[0] && V.VIEW.SLOPE_HI === fx.slope[1] && V.VIEW.SELL_MIN === fx.sellMin, "the slope limits and the least sale are the registered ones");
  },

  warp({ V }) {
    const r = rng(7);
    for (let i = 0; i < 1500; i++) {
      const sL = 0.35 + 2.65 * r(), sR = 0.35 + 2.65 * r(), d = 0.01 + 0.2 * r(), z = (r() - 0.5) * 3;
      const y = V.warp(z, sL, sR, d);
      near(V.unwarp(y, sL, sR, d), z, 1e-10, "the inverse returns the point");
      const h = 1e-6, slope = (V.warp(z + h, sL, sR, d) - V.warp(z - h, sL, sR, d)) / (2 * h);
      near(V.warpSlope(z, sL, sR, d), slope, 1e-6, "the slope is the derivative");
      ok(slope >= Math.min(sL, sR) - 1e-6 && slope <= Math.max(sL, sR) + 1e-6, "the slope stays between the two ends");
    }
    near(V.warp(0, 0.4, 2.8, 0.1), 0, 1e-15, "the median stays put");
    near(V.warpSlope(-40, 0.4, 2.8, 0.1), 0.4, 1e-4, "far below the slope is the left one");
    near(V.warpSlope(40, 0.4, 2.8, 0.1), 2.8, 1e-4, "far above the slope is the right one");
  },

  handles({ V }) {
    const r = rng(11);
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i];
      for (const v of w.views) {
        const view = viewOf(law, v), p = V.pricesOf(law, view);
        v.prices.forEach((x, k) => rel(p[k], x, 1e-9, `${w.name} handle ${k}`));
        const s = V.solveView(law, v.prices);
        near(s.c, v.solved[0], 1e-9, "the median is yours");
        near(s.sL, v.solved[1], 1e-6, "the left slope");
        near(s.sR, v.solved[2], 1e-6, "the right slope");
      }
      const M = [law.q10, law.q90].map((q) => { const z = q - law.m, u = Math.hypot(z, law.bend) - law.bend; return [(z - u) / 2, (z + u) / 2]; });
      ok(M[0][0] * M[1][1] - M[1][0] * M[0][1] < 0, "the determinant is negative, so one answer");
      for (let t = 0; t < 14; t++) {
        const y = [-(0.1 + 6 * r()) * law.sd, (0.1 + 6 * r()) * law.sd], hold = [-1, 0, 1][t % 3], W = hold < 0 ? [V.VIEW.HOLD, 1] : hold > 0 ? [1, V.VIEW.HOLD] : [1, 1];
        const got = V.solveSlopes(law, y, W), err = (a, b) => W[0] * (M[0][0] * a + M[0][1] * b - y[0]) ** 2 + W[1] * (M[1][0] * a + M[1][1] * b - y[1]) ** 2;
        ok(got.every((x) => x >= 0.35 - 1e-12 && x <= 3 + 1e-12), "the slopes stay inside their limits");
        let least = Infinity;
        for (let a = 0; a <= 60; a++) for (let b = 0; b <= 60; b++) least = Math.min(least, err(0.35 + 2.65 * a / 60, 0.35 + 2.65 * b / 60));
        ok(err(got[0], got[1]) <= least + 1e-12 + 1e-9 * least, "past the limits the nearest prices are taken");
      }
      const far = V.solveView(law, [law.F * Math.exp(law.m - 9 * law.sd), law.F * Math.exp(law.m), law.F * Math.exp(law.q90)], 1), back = V.pricesOf(law, far);
      ok(Math.abs(Math.log(back[2] / law.F) - law.q90) < 0.02 * law.sd, "the handle you do not drag holds");
    });
    const law = lawsOf(V)[0];
    ok(V.solveView(law, [100, 90, 110]) === null && V.solveView(law, [90, 100]) === null && V.solveView(law, [90, null, 110]) === null && V.solveView(law, [-1, 100, 110]) === null, "prices out of order are refused");
    ok(V.solveView(law, [1, 2, 3]).c === law.lo, "the median stays inside the quotes");
  },

  view({ V }) {
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], grid = V.growthGrid(law, w.quotes.map((q) => q.K).filter((K, k, a) => a.indexOf(K) === k));
      const same = V.weigh(law, grid, V.marketView(law));
      near(same.kl, 0, 1e-12, "your view as the market's is worth nothing");
      near(same.mass, 1, 1e-9, "the market's law has mass one");
      for (const v of w.views) {
        const view = viewOf(law, v), g = V.weigh(law, grid, view);
        rel(g.kl, v.kl, 2e-7, `${w.name} ${v.shift}/${v.sL}/${v.sR} relative entropy`);
        near(g.mass, 1, 2e-9, "your law has mass one");
        near(g.left, v.left, 1e-10, "your mass below the quotes");
        near(g.right, v.right, 1e-10, "your mass above the quotes");
        w.points.forEach((x, k) => rel(V.ratioAt(law, view, x), v.ratio[k], 1e-5, "the ratio at a point"));
        rel(V.ratioAt(law, view, law.lo - 0.2), v.left / w.law.left, 1e-8, "below the quotes one ratio");
        rel(V.ratioAt(law, view, law.hi + 0.2), v.right / w.law.right, 1e-8, "above the quotes one ratio");
        const cost = grid.q.reduce((s, q, k) => s + q * (g.p[k] / q), 0);
        near(cost, 1, 2e-9, "the ideal payoff costs one");
        V.pricesOf(law, view).forEach((p, k) => near(V.viewCdf(law, view, Math.log(p / law.F)), [0.1, 0.5, 0.9][k], 1e-9, "a handle sits at its own chance"));
      }
    });
  },

  growth({ V }) {
    const r = rng(23);
    for (let t = 0; t < 400; t++) {
      const n = 3 + Math.floor(r() * 9), R = new Float64Array(n), p = new Float64Array(n);
      let mass = 0;
      for (let i = 0; i < n; i++) { R[i] = i ? r() * (r() < 0.3 ? 12 : 2) - 0.8 * r() : -1; p[i] = 0.05 + r(); mass += p[i]; }
      for (let i = 0; i < n; i++) { p[i] /= mass; R[i] = Math.max(-1, R[i]); }
      const g = (u) => R.reduce((s, x, i) => s + p[i] * Math.log(1 + u * x), 0), b = V.bestShare(R, p);
      let peak = 0, share = 0;
      for (let i = 0; i <= 4000; i++) { const u = i / 4000 * (1 - 1e-9), v = g(u); if (v > peak) { peak = v; share = u; } }
      ok(b.growth >= peak - 1e-12 && Math.abs(b.growth - peak) < 1e-5 && (peak === 0 || Math.abs(b.share - share) < 6e-4), "the best share grows wealth fastest");
      const mu = R.reduce((s, x, i) => s + p[i] * x, 0);
      if (!(mu > 0)) ok(b.share === 0 && b.growth === 0, "a losing payoff takes no share");
    }
    const two = V.bestShare(Float64Array.of(-1, 2), Float64Array.of(0.4, 0.6));
    near(two.share, 0.4, 1e-9, "a two for one payoff at six in ten takes the textbook share");
    near(two.growth, 0.4 * Math.log(0.6) + 0.6 * Math.log(1.8), 1e-12, "and grows by the textbook amount");
    ok(V.bestShare(Float64Array.of(-1, 5), Float64Array.of(0, 1)).share > 0.999, "a sure gain takes all it may");
  },

  search({ V, Q }) {
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], strikes = V.quoteStrikes(law, w.quotes), search = Q.createSearch(law, strikes);
      ok(strikes.length === new Set(w.quotes.map((q) => q.K)).size, `${w.name} keeps every strike`);
      for (const v of w.views) {
        const out = search.read(viewOf(law, v), V.VIEW.REST), quick = search.read(viewOf(law, v)), at = `${w.name} ${v.shift}/${v.sL}/${v.sR}`;
        ok(quick.peak.growth > v.winner.growth * 0.98, `${at} is within two parts in a hundred while dragging: ${quick.peak.growth / v.winner.growth}`);
        ok(out.why === null && out.tried === v.winner.structures, `${at} searches ${v.winner.structures} structures: ${out.tried}`);
        ok(legKey(search.legsOf(out.peak.shape, out.peak.a, out.peak.b)) === refKey(v.winner.legs) || Math.abs(v.winner.growth - v.winner.runnerGrowth) < 1e-6 * v.winner.growth, `${at} finds ${refKey(v.winner.legs)}: ${legKey(search.legsOf(out.peak.shape, out.peak.a, out.peak.b))}`);
        rel(out.peak.growth, v.winner.growth, 6e-6, `${at} growth`);
        near(out.peak.share, v.winner.share, 2e-4, `${at} share`);
        rel(out.peak.L, v.winner.loss, 1e-8, `${at} worst loss`);
      }
      for (const f of w.fixed) {
        const view = { c: law.m + f.view[0] * law.sd, sL: f.view[1], sR: f.view[2] };
        const grid = V.growthGrid(law, strikes.map((s) => s.K)), g = V.weigh(law, grid, view), legs = f.legs.map(([type, K, qty]) => ({ type, K, qty }));
        const b = V.bestShare(grid.S.map((S) => (pay(legs, S) - f.cost) / f.loss), g.p);
        if (f.growth > 0) rel(b.growth, f.growth, 6e-6, `${w.name} ${refKey(f.legs)} growth`);
        near(b.share, f.share, 2e-5, `${w.name} ${refKey(f.legs)} share`);
      }
    });
  },

  book({ V, Q }) {
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], strikes = V.quoteStrikes(law, w.quotes), search = Q.createSearch(law, strikes), view = viewOf(law, w.views[4]);
      const quote = new Map(w.quotes.map((q) => [q.type + q.K, q]));
      search.read(view);
      const { mean, callM, putM } = search.means(), b = search.book, expect = (f) => { let t = 0; for (let k = 0; k < search.grid.n; k++) t += search.prob[k] * f(search.grid.S[k]); return t; };
      for (let p = 0; p < b.np; p += 3) near(mean[p], expect((S) => Math.min(Math.max(S - b.K[b.pi[p]], 0), b.w[p])), 1e-9 * w.F, "a spread's mean by sums over strikes");
      for (let k = 0; k < b.n; k++) { near(callM[k], expect((S) => Math.max(S - b.K[k], 0)), 1e-9 * w.F, "a call's mean"); near(putM[k], expect((S) => Math.max(b.K[k] - S, 0)), 1e-9 * w.F, "a put's mean"); }
      const shown = search.read(view).peak, exact = search.grow(search.measure(shown.shape, shown.a, shown.b)).growth;
      rel(search.rough(shown.shape, shown.a, shown.b), exact, 0.05, "the condensed law ranks close to the full one");
      const seen = new Set();
      for (const view2 of w.views.map((x) => viewOf(law, x))) for (const m of search.read(view2).all) {
        const legs = search.legsOf(m.shape, m.a, m.b);
        seen.add(Q.SHAPES[m.shape]);
        for (const l of legs) {
          const q = quote.get(l.type + l.K);
          ok(l.bid === q.bid && l.ask === q.ask, "a leg carries its own quote");
          if (l.qty < 0) ok((l.type === "C" ? l.K >= w.F : l.K < w.F) && l.bid >= 0.05, "an option sold is out of the money and brings five cents or more");
        }
        const actual = legs.reduce((t, l) => t + l.qty * (l.qty > 0 ? l.ask : l.bid), 0) / w.D;
        const fair = legs.reduce((t, l) => t + l.qty * (sliceCallU(law.slice, l.K) - (l.type === "P" ? w.F - l.K : 0)) + Math.abs(l.qty) * (l.ask - l.bid) / 2 / w.D, 0);
        const floor = Math.min(...[0, ...strikes.map((s) => s.K)].map((S) => pay(legs, S)));
        near(m.L, Math.max(actual, fair) - floor, 1e-9 * w.F, "the worst loss is the dearer of the quotes and the curve with half spreads, less the least payoff");
        ok(legs.length <= 4 && legs.reduce((t, l) => t + Math.abs(l.qty), 0) <= 4, "four legs at most");
      }
      ok(seen.size >= 9, `${w.name} fills most shapes: ${seen.size}`);
    });
  },

  properties({ V, Q }) {
    const r = rng(41);
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], fair = V.sketchStrikes(law), free = Q.createSearch(law, fair), strikes = V.quoteStrikes(law, w.quotes);
      const wide = (x) => V.quoteStrikes(law, w.quotes.map((q) => ({ ...q, bid: Math.max(0, q.bid - x), ask: q.ask + x })));
      const books = [Q.createSearch(law, strikes), ...[0.05, 0.2].map((x) => Q.createSearch(law, wide(x * w.F / 100)))], dear = Q.createSearch(law, wide(w.F));
      ok(free.read(V.marketView(law)).why === "same" && books[0].read(V.marketView(law)).why === "same", "the market's own view finds no structure");
      for (let t = 0; t < 5; t++) {
        const view = V.holdView(law, { c: law.m + (r() - 0.5) * 2 * law.sd, sL: 0.5 + 1.8 * r(), sR: 0.5 + 1.8 * r() });
        const f = free.read(view);
        ok(f.why === null && f.peak.growth <= f.kl * (1 + 1e-9), "no structure beats the ideal at fair prices");
        for (const m of f.all) ok(m.growth <= f.kl * (1 + 1e-9), "nor does any other shape");
        let last = Infinity;
        for (const b of books) { const o = b.read(view), g = o.peak ? o.peak.growth : 0; ok(g <= last * (1 + 1e-6), "a wider spread never helps"); last = g; }
        ok(dear.read(view).why === "costs", "costs can eat a view whole");
        const o = books[0].read(view);
        if (o.why) continue;
        const legs = (m) => books[0].legsOf(m.shape, m.a, m.b).length;
        ok(o.best.growth >= o.peak.growth - 0.01 * o.kl - 1e-12 && legs(o.best) <= legs(o.peak), "a leg earns a point of fit or goes");
        ok(o.others.length <= 2 && o.others.every((m) => m.shape !== o.best.shape && m.growth >= 0.3 * o.best.growth && m.growth <= o.best.growth), "the alternatives are other shapes, no better and at least three tenths as good");
      }
      const tiny = V.holdView(law, { c: law.m + 1e-4 * law.sd, sL: 1, sR: 1 });
      ok(["same", "costs"].includes(books[0].read(tiny).why), "a hair's breadth of a view buys nothing");
    });
    ok(Q.createSearch(lawsOf(V)[0], V.quoteStrikes(lawsOf(V)[0], fx.worlds[0].quotes).slice(0, 3)).read({ c: 0.03, sL: 1, sR: 1 }).why === "strikes", "three strikes are too few");
  },

  stakes({ V, Q }) {
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], search = Q.createSearch(law, V.quoteStrikes(law, w.quotes));
      for (const v of w.views) {
        const o = search.read(viewOf(law, v)), legs = search.legsOf(o.best.shape, o.best.a, o.best.b), c = search.stakes(o.best), at = V.VIEW.STAKE_AT;
        near(c.at[0], 0, 0, "the curve starts at no stake");
        near(c.growth[0], 0, 0, "and grows by nothing there");
        rel(c.at[at], o.best.share, 1e-12, "one point stands on the best share");
        rel(c.growth[at], o.best.growth, 1e-9, "where it grows by the figure on the card");
        ok(c.growth.every((g) => g <= c.growth[at] + 1e-12), "and by more than anywhere else");
        ok(c.growth.every((g, k) => k < 2 || g - 2 * c.growth[k - 1] + c.growth[k - 2] < 1e-12), "the curve bends down all the way");
        ok(c.at.length > at && (c.at.length === V.VIEW.STAKE_TO + 1 || c.at[c.at.length - 1] + o.best.share / at > V.VIEW.SHARE_MAX), "it runs past the peak");
        const k = 9, floor = Math.min(...[0, ...legs.map((l) => l.K), 9 * w.F].map((S) => pay(legs, S))), wealth = (S) => 1 + c.at[k] * ((pay(legs, S) - floor) / o.best.L - 1);
        let g = 0;
        for (let j = 0; j < search.grid.n; j++) g += search.prob[j] * Math.log(wealth(search.grid.S[j]));
        rel(c.growth[k], g, 1e-6, "a stake grows wealth by the mean log of what it leaves");
      }
      ok(search.stakes({ shape: 0, a: 0, b: -1, share: 0 }) === null, "no share, no curve");
    });
  },

  ties({ V, Q }) {
    let doubles = 0, parts = 0;
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], sketch = V.sketchStrikes(law), search = Q.createSearch(law, sketch), quoted = Q.createSearch(law, V.quoteStrikes(law, w.quotes));
      const views = [];
      for (const shift of [-0.9, -0.4, 0, 0.3, 0.8]) for (const [sL, sR] of [[1.4, 1.4], [1.7, 0.8], [0.8, 1.7], [0.6, 0.7]]) views.push({ c: law.m + shift * law.sd, sL, sR });
      const say = (s2, o) => [o.best, ...o.others].map((m) => legKey(s2.legsOf(m.shape, m.a, m.b)) + " " + m.growth.toPrecision(9)).join(" | ");
      const first = views.map((v) => { const o = search.read(v); return o.why || say(search, o); });
      views.forEach((v, k) => {
        const o = search.read(v);
        if (o.why) return;
        for (const m of [o.best, ...o.others]) {
          const longs = search.legsOf(m.shape, m.a, m.b).filter((l) => l.qty > 0), P = longs.filter((l) => l.type === "P").map((l) => l.K), C = longs.filter((l) => l.type === "C").map((l) => l.K);
          if (P.length && C.length) { doubles++; ok(Math.max(...P) <= Math.min(...C), `of two that pay alike the one out of the money is shown: ${say(search, o)}`); }
        }
        for (const m of [o.best, ...o.others]) {
          const legs = search.legsOf(m.shape, m.a, m.b), units = legs.flatMap((l) => Array.from({ length: Math.abs(l.qty) }, () => ({ ...l, qty: Math.sign(l.qty) })));
          for (let mask = 1; mask < (1 << units.length) - 1; mask++) {
            const part = units.filter((_, i) => mask & (1 << i));
            if (!offered(part) || new Set(part.map((l) => l.type + l.K)).size >= legs.length) continue;
            const cost = part.reduce((t, l) => t + l.qty * (l.qty > 0 ? l.ask : l.bid) / law.D, 0), least = Math.min(...[0, ...part.map((l) => l.K)].map((S) => pay(part, S)));
            const g = V.bestShare(search.grid.S.map((S) => (pay(part, S) - cost) / (cost - least)), search.prob);
            parts++;
            ok(m.growth >= (m.whole - 0.01 * o.kl) * (1 - 2e-6) && !(g.growth > m.whole - 0.01 * o.kl * (1 - 1e-6)), `the fewest legs within a point of the best: ${legKey(legs)} at ${(m.growth / o.kl).toFixed(4)}, ${legKey(part)} at ${(g.growth / o.kl).toFixed(4)}, from ${(m.whole / o.kl).toFixed(4)}`);
          }
        }
        ok(first[k] === say(search, o), "a view reads the same whatever was read before it");
      });
      for (const v of w.views.slice(0, 3)) {
        const view = viewOf(law, v), fresh = Q.createSearch(law, V.quoteStrikes(law, w.quotes)).read(view), used = quoted.read(view);
        ok(say(quoted, fresh) === say(quoted, used), "a fresh search agrees with a used one");
        quoted.read(viewOf(law, w.views[5]), V.VIEW.REST);
      }
    });
    ok(doubles > 20 && parts > 200, `the tie and the part come up: ${doubles}, ${parts}`);
  },

  describe({ V, Q }) {
    const names = new Set();
    fx.worlds.forEach((w, i) => {
      const law = lawsOf(V)[i], search = Q.createSearch(law, V.quoteStrikes(law, w.quotes));
      for (const v of w.views) {
        const view = viewOf(law, v), o = search.read(view);
        for (const m of o.all) {
          const d = search.describe(m, view, o.kl), legs = d.legs;
          names.add(d.name);
          const cost = legs.reduce((t, l) => t + l.qty * (l.qty > 0 ? l.ask : l.bid), 0);
          near(d.cost, cost * 100, 1e-6, "what one lot costs at the quotes");
          const at = [0, ...legs.map((l) => l.K), 9 * w.F], pl = at.map((S) => (pay(legs, S) - cost) * 100);
          near(d.worst, Math.min(...pl), 1e-6, `${d.name} worst loss`);
          const calls = legs.reduce((t, l) => t + (l.type === "C" ? l.qty : 0), 0);
          ok(calls >= 0 && d.unlimited === calls > 0, "the gain is open only with a net call");
          if (!d.unlimited) near(d.best, Math.max(...pl.slice(0, -1)), 1e-6, `${d.name} best gain`); else ok(d.best === null, "an open gain has no figure");
          for (const b of d.breakevens) near(pay(legs, b) - cost, 0, 1e-6 * w.F, "a breakeven pays nothing");
          const chance = (cdf) => { let t = 0; const N = 6000; let prev = 0; for (let k = 1; k <= N; k++) { const S = 4 * w.F * k / N, c = cdf(Math.log(S / law.F)); if (pay(legs, S - 2 * w.F / N) - cost > 0) t += c - prev; prev = c; } return t + (pay(legs, 4 * w.F) - cost > 0 ? 1 - prev : 0); };
          near(d.chance.market, chance(law.cdf), 6e-3, `${d.name} chance under the market`);
          near(d.chance.view, chance((x) => V.viewCdf(law, view, x)), 9e-3, `${d.name} chance under your view`);
          near(d.fit, m.growth / o.kl, 1e-12, "the fit is a share of the ideal");
          ok(d.fit > 0 && d.fit <= 1 && d.share > 0 && d.share < 1, "a fit and a share are fractions");
          const signs = legs.map((l) => (l.qty > 0 ? "+" : "-") + l.type).join("");
          const want = { "+C": "Long call", "+P": "Long put", "+C-C": "Call debit spread", "-C+C": /^(Call credit spread|Call backspread)$/, "+P-P": /^(Put credit spread|Put backspread)$/, "-P+P": "Put debit spread", "+P-P-C+C": /iron condor$/i, "-P+P+C-C": "Reverse iron condor" }[signs];
          if (want instanceof RegExp) ok(want.test(d.name), `${signs} is named ${d.name}`); else if (want && !legs.some((l) => Math.abs(l.qty) > 1)) ok(d.name === want, `${signs} is named ${d.name}`);
          if (signs === "+P+C") ok(d.name === (legs[0].K === legs[1].K ? "Long straddle" : "Long strangle"), "a put and a call");
        }
      }
    });
    ok(names.size >= 12, `the names in use: ${[...names].join(", ")}`);
  },

  presets({ V, Q }) {
    const w = fx.worlds[0], law = lawsOf(V)[0], q = V.pricesOf(law, V.marketView(law));
    [law.q10, law.m, law.q90].forEach((x, k) => rel(q[k], law.F * Math.exp(x), 1e-12, "the market's own handles"));
    const p = (id, extra) => V.presetView(law, id, extra);
    near(p("higher").c, law.m + 0.5 * law.sd, 1e-12, "higher is half a deviation up");
    near(p("lower").c, law.m - 0.5 * law.sd, 1e-12, "lower is half a deviation down");
    ok(p("quiet").sL === 0.7 && p("quiet").sR === 0.7 && p("wild").sL === 1.5 && p("quiet").c === law.m, "quiet and wild change the width alone");
    const J = 0.6 * law.sd, want = Math.sqrt((law.sd ** 2 - J * J + (1.5 * J) ** 2) / law.sd ** 2);
    near(p("report", { jump: J }).sL, want, 1e-12, "a report half as large again than priced");
    ok(p("report") === null && p("report", { jump: 2 * law.sd }) === null && p("site") === null && p("nonsense") === null, "a preset without its figure is not offered");
    const target = V.pricesOf(law, { c: 0.02, sL: 1.2, sR: 0.8 }), site = p("site", { prices: target });
    near(site.sL, 1.2, 1e-9, "the site's law keeps its low price");
    near(site.sR, 0.8, 1e-9, "and its high price");
    const bins = density.lawBinned({ S: 100, ...density.binnedFromLognormal({ sigma: 0.3, T: 0.1, bins: 64 }) }), got = V.lawPrices(bins);
    [0.1, 0.5, 0.9].forEach((u, k) => near(density.lawCdf(bins, got[k]), u, 1e-6, "the site's law at its own chances"));
    ok(V.lawPrices(null) === null, "no law, no prices");
    const dense = [];
    for (let K = 60; K <= 160; K += 0.5) for (const type of ["C", "P"]) dense.push({ K, type, bid: 1, ask: 1.1 });
    const thin = V.quoteStrikes(law, dense), inside = dense.filter((r) => Math.log(r.K / law.F) >= law.lo && Math.log(r.K / law.F) <= law.hi).map((r) => r.K);
    ok(thin.length === 45 && thin[0].K === Math.min(...inside) && thin[44].K === Math.max(...inside), "a long chain is thinned to forty five and keeps its ends");
    ok(thin.every((s, k) => !k || s.K > thin[k - 1].K), "the strikes ascend");
    const gap = (z) => { const k = thin.findIndex((s) => s.z >= z); return thin[k].z - thin[k - 1].z; };
    ok(gap(0) <= gap(-2), "strikes stay closer together where the market expects the price");
    ok(V.quoteStrikes(law, [{ K: 100, type: "P", bid: 2, ask: 1 }, { K: 95, type: "P", bid: -1, ask: 1 }, { K: 95, type: "C", bid: 5, ask: 6 }, { K: 500, type: "C", bid: 1, ask: 2 }, { K: 105, type: "C", bid: 1, ask: null }]).length === 0, "crossed, negative, far and one-legged quotes are left out");
    const sketch = V.sketchStrikes(law);
    ok(sketch.length >= 8 && sketch.every((s) => s.K % 5 === 0), "the sketch stands on round strikes");
    for (const s of sketch) if (s.C) near(s.C.bid, w.D * sliceCallU(law.slice, s.K), 1e-12, "at the curve's own value");
    ok([[12, 1], [140, 5], [712, 10], [2400, 25], [7400, 100]].every(([S, step]) => V.listedStep(S) === step), "round strikes by price");
    ok(Q.SHAPES.length === 11, "eleven shapes");
  },
};

const base = await variant();
for (const [name, run] of Object.entries(BATTERY)) { const before = checks; run(base); console.log(`${name}: ${checks - before}`); }

const generator = readFileSync(path.join(HERE, "gen-view-fixtures.py"));
ok(createHash("sha256").update(generator).digest("hex") === fx.provenance.sha256, "the fixture was written by the generator in the tree");
ok(/^\d/.test(fx.provenance.numpy) && /^\d/.test(fx.provenance.scipy) && /^\d/.test(fx.provenance.mpmath), "its libraries are named");

const code = await buildQuantBundle(VIEW_BUNDLE_ENTRY, VIEW_GLOBAL);
ok(code === readFileSync(path.join(ROOT, VIEW_BUNDLE_OUT), "utf8"), "the bundle is current: run node scripts/build-flows-quant-bundle.mjs");
{
  const box = vm.createContext({});
  vm.runInContext(code + ";globalThis.out = FlowsQuant.view;", box);
  const B = box.out, w = fx.worlds[1], law = B.marketLaw(sliceOf(w), Array.from(w.kq)), search = B.createSearch(law, B.quoteStrikes(law, w.quotes));
  ok(law.ok, "the bundle reads a law");
  const o = search.read(viewOf(law, w.views[0]), B.VIEW.REST);
  rel(o.peak.growth, w.views[0].winner.growth, 6e-6, "the bundle finds the same structure");
  ok(typeof B.smileGate === "function" && typeof B.sliceFromSummary === "function" && typeof B.lawAtSessions === "function" && typeof B.isMonthly === "function" && typeof B.optionSymbol === "function", "the bundle carries what the page reads a card with");
}

{
  const { V, Q } = base, w = fx.worlds[3], law = lawsOf(V)[3], rows = [];
  for (let i = 0; i < 45; i++) { const K = Math.round(w.F * Math.exp(law.lo + (law.hi - law.lo) * (i + 0.5) / 45) * 10) / 10, c = w.D * sliceCallU(law.slice, K); for (const [type, v] of [["C", c], ["P", c - w.D * (w.F - K)]]) rows.push({ K, type, bid: Math.max(0.01, v - 0.03), ask: v + 0.04 }); }
  const search = Q.createSearch(law, V.quoteStrikes(law, rows)), views = w.views.map((v) => viewOf(law, v));
  ok(search.book.n === 45 && search.tried > 400000, `forty five strikes hold ${search.tried} structures`);
  const every = { coarse: 45, starts: 30 }, some = views.slice(0, 3);
  let drag = 0, rest = 0;
  for (const v of some) { const all = search.read(v, every).peak.growth; drag = Math.max(drag, 1 - search.read(v).peak.growth / all); rest = Math.max(rest, 1 - search.read(v, V.VIEW.REST).peak.growth / all); }
  console.log(`growth left behind against every structure: ${(100 * drag).toFixed(3)}% while dragging, ${(100 * rest).toFixed(3)}% at rest`);
  ok(drag < 0.02 && rest < 0.005 && rest <= drag + 1e-9, `the search leaves ${drag} and ${rest} behind`);
  let turn = 0;
  const c = compare(() => search.read(views[turn++ % views.length]), { windows: 12, perWindow: 8, warmup: 40 }), ratio = c.subject.median / c.reference.median;
  console.log(`search over 45 strikes, ${search.tried} structures: ${c.subject.median.toFixed(2)} ms of CPU a view, ${ratio.toFixed(2)} times the reference`);
  ok(ratio < 3.2, `a view costs ${c.subject.median} ms, ${ratio} times the reference`);
}

const WRONG = [
  ["another bend", ["law", "handles"], { law: [["  BEND: 0.35,", "  BEND: 0.5,"]] }],
  ["the inverse takes the other root", ["warp"], { law: [["(a * Y - b * Math.sqrt(", "(a * Y + b * Math.sqrt("]] }],
  ["the slope forgets the lean", ["warp"], { law: [["+ (sR - sL) * z / Math.sqrt(", "- (sR - sL) * z / Math.sqrt("]] }],
  ["the density is not divided by the stretch", ["view"], { law: [["return law.pdf(law.m + z) / warpSlope(z, v.sL, v.sR, law.bend);", "return law.pdf(law.m + z);"]] }],
  ["the tail below adds nothing to the entropy", ["view"], { law: [["  if (left > 0) kl += left * Math.log(rl);\n", ""]] }],
  ["the entropy is taken the other way round", ["view"], { law: [["kl += p * Math.log(p / grid.q[i]);", "kl += grid.q[i] * Math.log(grid.q[i] / p);"]] }],
  ["the ratio beyond the quotes is held at its edge", ["view"], { law: [["if (x <= law.lo) return viewCdf(law, v, law.lo) / law.left;", "if (x <= law.lo) x = law.lo;"]] }],
  ["the two slopes change places", ["handles"], { law: [["return { c: clamp(x[1], law.lo, law.hi), sL, sR };", "return { c: clamp(x[1], law.lo, law.hi), sL: sR, sR: sL };"]] }],
  ["the handle you leave alone slips", ["handles"], { law: [["  HOLD: 1e4,", "  HOLD: 1,"]] }],
  ["the slopes are not limited", ["law"], { law: [["  SLOPE_HI: 3,", "  SLOPE_HI: 9,"]] }],
  ["the best share walks downhill", ["growth"], { law: [["if (d > 0) lo = u; else hi = u;", "if (d > 0) hi = u; else lo = u;"]] }],
  ["an option is sold at its offer", ["search"], { search: [["short = put ? pb[j] : cb[j],", "short = put ? pa[j] : ca[j],"]] }],
  ["the premium is not carried to expiry", ["search"], { search: [["(priced(s[type]) ? s[type][k] / D : NaN)", "(priced(s[type]) ? s[type][k] : NaN)"]] }],
  ["a cheap quote is credited as an edge", ["book"], { search: [["    now.C = A > E ? A : E;\n", "    now.C = A;\n"]] }],
  ["options are sold in the money", ["book"], { search: [["const put = K[j] < F,", "const put = K[j] >= F,"]] }],
  ["a spread's mean forgets its far strike", ["book"], { search: [["mean[p] = callM[pi[p]] - callM[pj[p]];", "mean[p] = callM[pi[p]];"]] }],
  ["a put's mean forgets the stock", ["book"], { search: [["putM[k] = callM[k] - all + K[k];", "putM[k] = callM[k];"]] }],
  ["the condensed law drops its last cell", ["book", "search"], { search: [["for (let j = 0; j < A0.length; j++) if (A0[j] > 1e-13)", "for (let j = 0; j < A0.length - 2; j++) if (A0[j] > 1e-13)"]] }],
  ["the reverse condor loses only its price", ["search", "book"], { search: [["    now.L = now.C - low;\n", "    now.L = shape === WINGS ? Math.max(1, now.C) : now.C - low;\n"]] }],
  ["the walk stands still", ["search"], { law: [["  CLIMB: 12,", "  CLIMB: 0,"], ["  STARTS: 4,", "  STARTS: 1,"]] }],
  ["useless legs stay", ["properties"], { law: [["  EARN: 0.01,", "  EARN: 0.2,"]] }],
  ["the alternatives repeat the answer", ["properties"], { search: [["if (t.shape === best.shape || t.growth > best.growth || t.growth < best.growth * VIEW.NEAR || repeats(t, best) || others.some((o) => o.shape === t.shape || repeats(t, o))) continue;", "t.shape = best.shape;"]] }],
  ["a stake grows wealth by its mean", ["stakes"], { search: [["for (let i = 0; i < live; i++) v += pc[i] * Math.log(1 + u * R[i]);", "for (let i = 0; i < live; i++) v += pc[i] * u * R[i];"]] }],
  ["the stake curve is another structure's", ["stakes"], { search: [["    if (!(m.share > 0) || !hold(m.shape, m.a, m.b)) return null;\n    fill(ls, live, pc, R);\n", "    if (!(m.share > 0)) return null;\n"]] }],
  ["the twin in the money is shown", ["ties"], { search: [["if (!C || !P || P[1] <= C[1]) return m;", "if (m) return m;"]] }],
  ["a leg made idle by the turn stays", ["ties"], { search: [["own = trim(outward(trim(m, line)), line);", "own = outward(trim(m, line));"]] }],
  ["the second trim gives up a second point", ["ties"], { search: [["own = trim(outward(trim(m, line)), line);", "own = trim(outward(trim(m, line)), line - VIEW.EARN * kl);"]] }],
  ["one read leaks into the next", ["ties", "search"], { search: [["T0.fill(0); T1.fill(0); A0.fill(0); A1.fill(0);", "T0.fill(0); T1.fill(0); A0.fill(0);"]] }],
  ["one contract is one share", ["describe"], { search: [["cost: cost * CONTRACT_SHARES,", "cost,"]] }],
  ["your chance is the market's", ["describe"], { search: [["view: chance((x) => viewCdf(law, view, x))", "view: chance(law.cdf)"]] }],
  ["a credit is called a debit", ["describe"], { search: [["if (shape === BULL) return buyPut[a] ? \"Put credit spread\" : \"Call debit spread\";", "if (shape === BULL) return \"Call debit spread\";"]] }],
  ["a losing payoff still takes a share", ["growth"], { law: [["  if (!(mu > 0)) return { share: 0, growth: 0 };\n", "  if (!(mu > 0)) return { share: 0.2, growth: mu };\n"]] }],
  ["higher means lower", ["presets"], { law: [['if (id === "higher") return at(PRESET.SHIFT, 1);', 'if (id === "higher") return at(-PRESET.SHIFT, 1);']] }],
  ["the report's own variance is counted twice", ["presets"], { law: [["(PRESET.REPORT * PRESET.REPORT - 1)", "(PRESET.REPORT * PRESET.REPORT)"]] }],
  ["the strikes thin out where the price is expected", ["presets"], { law: [["(0.05 + normPdf(out[i].z))", "(0.05 + 1 / (0.05 + normPdf(out[i].z)))"]] }],
  ["an option is sold for a cent or two", ["search"], { law: [["  SELL_MIN: 0.05,", "  SELL_MIN: 0,"]] }],
  ["the search counts what it cannot trade", ["search"], { search: [["if (okC(k) && !(k === pj[p] && !buyPut[p])) total++;", "if (okC(k)) total++;"]] }],
];

let salt = 1;
for (const [title, sections, build] of WRONG) {
  const mods = await variant(build, salt++);
  const held = checks;
  let caught = null;
  for (const s of sections) { try { BATTERY[s](mods); } catch (e) { caught = e; break; } }
  checks = held;
  assert.ok(caught, `the planted build passed: ${title}`);
  assert.ok(caught instanceof assert.AssertionError, `${title} fails by a check, not a crash: ${caught && caught.stack}`);
  planted++;
}
console.log(`flows-quant-view: ${checks} checks, ${planted} planted wrong builds caught`);
