import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadLinked } from "./lib/linked.mjs";

const FORM = "shared/flows-quant-curve.js", FIT = "shared/flows-quant-curve-fit.js", CHAIN = "shared/flows-quant-curve-chain.js", SMILE = "shared/flows-quant-smile.js", ENGINE = "shared/flows-quant-engine.js";
const ROOTS = [FORM, FIT, CHAIN, SMILE, "shared/flows-quant-density.js", ENGINE];
const FIX = JSON.parse(readFileSync(new URL("./fixtures-curve.json", import.meta.url), "utf8"));
let checks = 0, planted = 0, asked = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const max = (xs) => xs.reduce((a, b) => Math.max(a, b), -Infinity), mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

const pristine = await loadLinked(ROOTS);

function settled(M, id) {
  const w = FIX.worlds.find((x) => x.id === id);
  let prev = null;
  const list = w.expiries.map((e, i) => {
    const { points } = M.prepareQuotes({ F: e.F, D: e.D, T: e.T, rows: e.rows.map(([K, type, bid, ask]) => ({ K, type, bid, ask })) });
    const slice = M.fitSlice({ F: e.F, D: e.D, T: e.T, points, prev, event: id === "SYA102" && i === 1 ? { firstAfter: true, sigmaD: null } : null });
    prev = slice;
    return { expiry: id + "-" + e.days, T: e.T, F: e.F, D: e.D, forward: { F: e.F, D: e.D, r: 0.04, q: 0.012 }, points, slice, rows: [] };
  });
  return { truth: w.expiries, list: M.settleExpiries(list).list };
}
const WORLDS = Object.fromEntries(FIX.worlds.map((w) => [w.id, settled(pristine, w.id)]));

function errors(M, slice, truth, points) {
  const lo = Math.log(points[0].K / slice.F), hi = Math.log(points[points.length - 1].K / slice.F);
  const chance = truth.chance.filter(([K]) => Math.log(K / slice.F) >= lo && Math.log(K / slice.F) <= hi).map(([K, p]) => Math.abs(1 - M.riskNeutralCdf(slice, K) - p));
  const calls = truth.calls.map(([K, c]) => Math.abs(M.sliceCallU(slice, K) - c) / slice.F);
  return { chance: max(chance), chanceMean: mean(chance), call: max(calls), callMean: mean(calls) };
}

const dense = (M, slice, n = 6000) => {
  const s = Math.sqrt(M.sliceTotalVariance(slice, 0));
  let worst = Infinity;
  for (let i = 0; i <= n; i++) {
    const k = (-9 + 18 * i / n) * s, h = 1e-4 * s, w = M.sliceTotalVariance(slice, k), a = M.sliceTotalVariance(slice, k - h), b = M.sliceTotalVariance(slice, k + h);
    if (!(w > 0) || !(a > 0) || !(b > 0)) return -1;
    const w1 = (b - a) / (2 * h), w2 = (b - 2 * w + a) / (h * h);
    worst = Math.min(worst, (1 - k * w1 / (2 * w)) ** 2 - w1 * w1 / 4 * (1 / w + 0.25) + w2 / 2);
  }
  return worst;
};
const tell = (id, truth, was, held, before, after) => { if (process.env.CURVE_SHOW) console.log("  " + id, held.map((h, i) => `${truth[i].days}d ${was[i].hit}->${h.hit}/${h.n} chance ${(100 * before[i].chance).toFixed(2)}->${(100 * after[i].chance).toFixed(2)} price ${(1e4 * before[i].call).toFixed(2)}->${(1e4 * after[i].call).toFixed(2)} bp`).join(", ")); };
const lift = (M, lower, upper, n = 4000) => {
  const s = Math.sqrt(M.sliceTotalVariance(upper, 0));
  let worst = Infinity;
  for (let i = 0; i <= n; i++) { const k = (-6 + 12 * i / n) * s, a = M.sliceTotalVariance(lower, k), b = M.sliceTotalVariance(upper, k); if (Number.isFinite(a) && Number.isFinite(b)) worst = Math.min(worst, b - a); }
  return worst;
};
const inside = (M, slice, points) => {
  let n = 0, hit = 0;
  for (const p of points) { if (!(p.ivBid > 0) || !(p.ivAsk >= p.ivBid)) continue; const iv = Math.sqrt(M.sliceTotalVariance(slice, p.k) / slice.T); n++; if (iv >= p.ivBid - 1e-9 && iv <= p.ivAsk + 1e-9) hit++; }
  return { n, hit };
};

const quotesOf = (varianceAt, T, zs, sd, half) => zs.map((z) => { const k = z * sd, iv = Math.sqrt(varianceAt(k) / T); return { K: 100 * Math.exp(k), k, iv, ivBid: iv - half, ivAsk: iv + half, weight: 1 }; });
const zs = (lo, hi, n) => Array.from({ length: n }, (_, i) => lo + (hi - lo) * i / (n - 1));
const flat = (T, vol) => ({ method: "essvi", T, F: 100, D: 1, params: { a: vol * vol * T, b: 0, rho: 0, m: 0, sigma: 0.1 } });

const CLOSE = [
  [[0.03, 0.28, 0.22, 0.14, -1.5, 2, 15, 0.0022], [0.04, 0.3, 0.05, -0.01, -2.7, 1.7, 25, 0.0028], [0.055, 0.29, 0.06, -0.17, -2.9, 2.9, 22, 0.0023]],
  [[0.03, 0.31, 0.12, -0.27, -2.7, 1.1, 19, 0.0024], [0.04, 0.31, 0.09, 0.26, -1.4, 3.1, 18, 0.0016], [0.055, 0.31, 0.16, -0.3, -1.5, 2.1, 18, 0.002]],
  [[0.03, 0.31, 0.19, 0.05, -2.9, 3.3, 20, 0.0018], [0.04, 0.32, 0.19, -0.21, -1.2, 1.8, 16, 0.0013], [0.055, 0.28, 0.19, 0.16, -1.8, 1, 19, 0.0026]],
].map((rows) => rows.map(([T, vol, bend, skew, lo, hi, n, half]) => { const sd = vol * Math.sqrt(T); return { T, slice: flat(T, vol), points: quotesOf((k) => sd * sd * (1 + bend * (k / sd) ** 2 + skew * k / sd), T, zs(lo, hi, n), sd, half) }; }));

const CROWDED = [
  [[0.03, 0.33, 0.13, 0.22, -1.1, 3, 24, 0.0026], [0.04, 0.28, 0.18, -0.3, -1.8, 0.9, 25, 0.001], [0.055, 0.32, 0.21, -0.32, -2.1, 1.1, 17, 0.0012]],
  [[0.03, 0.31, 0.23, 0.26, -2.8, 1.6, 8, 0.0024], [0.04, 0.33, 0.15, -0.14, -2.9, 1.8, 26, 0.0038], [0.055, 0.32, 0.03, 0.05, -2, 1.3, 14, 0.0015]],
  [[0.03, 0.28, 0.17, -0.2, -1.7, 0.9, 20, 0.0035], [0.04, 0.32, 0.17, -0.25, -1.1, 2.7, 20, 0.0018], [0.055, 0.3, 0.05, 0.26, -1.8, 2.6, 16, 0.0035]],
].map((rows) => rows.map(([T, vol, bend, skew, lo, hi, n, half]) => { const sd = vol * Math.sqrt(T); return { T, slice: flat(T, vol), points: quotesOf((k) => sd * sd * (1 + bend * (k / sd) ** 2 + skew * k / sd), T, zs(lo, hi, n), sd, half) }; }));

const between = (M, before, after, T, k) => { const a = before ? M.sliceTotalVariance(before, k) : 0, from = before ? before.T : 0; return a + (M.sliceTotalVariance(after, k) - a) * (T - from) / (after.T - from); };

function roomLeft(M, list, final, i) {
  const { slice: own, points } = list[i], base = { ...own, params: M.storedParams(own), raw: undefined }, now = inside(M, final[i], points).hit;
  const [floor, cap] = [final[i - 1], final[i + 1]].map((s) => (s ? { at: (k) => M.sliceTotalVariance(s, k), ...M.wingsOf(s) } : null)), T = base.T;
  for (const firm of [1, 4, 16]) {
    const fit = M.fitCurve({ points, T, base, floor, cap, firm }), slice = fit.ok ? M.curveSlice(base, points, fit.knots) : null;
    if (!slice || !slice.checks.ok || inside(M, slice, points).hit <= now) return 0;
    if ([[final[i - 1], slice], [slice, final[i + 1]]].some(([a, b]) => a && b && M.calendarRoom(a, b) < 0)) continue;
    const held = M.heldOutScore({ points, T, base, floor, cap, firm });
    return held && held.rmse <= M.quoteScore(base, points).rmse ? inside(M, slice, points).hit - now : 0;
  }
  return 0;
}

function battery(M, stopAtFirst = false) {
  const bad = [];
  const rule = (name, pass) => { asked++; if (pass !== true) { bad.push(name); if (stopAtFirst) throw bad; } };
  {
    const base = { method: "svi", T: 0.1, F: 100, D: 0.99, params: { a: 0.002, b: 0.05, rho: -0.4, m: 0.01, sigma: 0.08 } }, ratios = Array.from({ length: 24 }, (_, i) => 1 + 0.07 * Math.sin(1.7 * i));
    const code = M.codeOf(-12, ratios), slice = { ...base, method: "curve", base: "svi", knots: code }, sd = Math.sqrt(M.sliceTotalVariance(base, 0));
    let knot = 0, bend = 0, step = 0;
    for (let i = 0; i < 24; i++) { const k = 2 * Math.sinh((i - 12) * 0.28 / 2) * sd; knot = Math.max(knot, Math.abs(M.sliceTotalVariance(slice, k) / (M.sliceTotalVariance(base, k) * ratios[i]) - 1)); }
    const v = new Float64Array(3), a = new Float64Array(3), b = new Float64Array(3);
    for (let i = 0; i <= 900; i++) {
      const k = (-7 + 14 * i / 900) * sd, h = 1e-5 * sd;
      M.sliceAt(slice, k, v); M.sliceAt(slice, k - h, a); M.sliceAt(slice, k + h, b);
      bend = Math.max(bend, Math.abs((b[0] - a[0]) / (2 * h) - v[1]) * sd / v[0], Math.abs((b[1] - a[1]) / (2 * h) - v[2]) * sd * sd / v[0]);
      step = Math.max(step, Math.abs(b[2] - a[2]) * sd * sd / v[0]);
    }
    rule("A STORED CURVE GIVES BACK ITS KNOTS TO HALF A STORED UNIT", code.every(Number.isInteger) && code[0] === -12 && knot <= 1.1e-4);
    rule("ITS SLOPE AND CURVATURE ARE THE DERIVATIVES OF THE VALUE IT GIVES, AND THE CURVATURE HAS NO JUMP", bend < 1e-4 && step < 2e-3);
    M.sliceAt(slice, -9 * sd, a); M.sliceAt(slice, -8 * sd, b);
    rule("BEYOND THE LAST KNOT IT IS A STRAIGHT LINE", a[2] === 0 && b[2] === 0 && a[1] === b[1] && Math.abs(b[0] - a[0] - a[1] * sd) < 1e-12);
    rule("A CODE THAT IS NOT ONE GIVES NO CURVE", [null, [], [-12, 1, 2], [-12, ...ratios.map(() => 0.5)], [-12, ...ratios.map(() => -6000)], [3, ...ratios.map(() => 0)], [-12, ...Array(40).fill(0)]].every((knots) => M.curveSpline({ ...slice, knots }) === null));
  }
  {
    const T = 0.08, sd = 0.2 * Math.sqrt(T), truth = (k) => sd * sd * (1 - 0.5 * k / sd * 0.12 + 0.03 * (k / sd) ** 2), points = quotesOf(truth, T, zs(-2.5, 1.8, 22), sd, 0.002);
    const base = flat(T, 0.2), fit = M.fitCurve({ points, T, base }), slice = fit.ok ? M.curveSlice(base, points, fit.knots) : null, got = slice ? inside(M, slice, points) : { n: 1, hit: 0 };
    rule("THE CURVE PASSES INSIDE EVERY QUOTE OF A SMOOTH SMILE ITS PRIOR MISSES", got.hit === got.n && M.quoteScore(base, points).share < 0.3);
    rule("AND TELLS ITS OWN SHARE, ERROR AND LOWEST DENSITY", !!slice && slice.fitInTwoSided === 1 && slice.rmseIvPts < 0.1 && slice.checks.ok === true && Math.abs(slice.checks.butterfly.minG - dense(M, slice)) < 0.02);
    const hurt = points.map((p, i) => (i === 9 ? { ...p, iv: p.iv + 0.02, ivBid: p.ivBid + 0.02, ivAsk: p.ivAsk + 0.02 } : p)), f2 = M.fitCurve({ points: hurt, T, base }), s2 = f2.ok ? M.curveSlice(base, hurt, f2.knots) : null;
    rule("ONE QUOTE TEN HALF-WIDTHS AWAY IS LEFT ALONE, THE OTHERS STAY INSIDE AND THE DENSITY IS NOT BENT TO REACH IT", !!s2 && !!slice && inside(M, s2, hurt).hit === hurt.length - 1 && s2.checks.butterfly.minG >= slice.checks.butterfly.minG / 2);
    const few = M.fitCurve({ points: points.slice(0, 2), T, base });
    rule("TWO QUOTES GIVE NO CURVE, AND SAY SO", few.ok === false && few.why === "few" && few.knots === null);
    const lost = M.fitCurve({ points, T, base: { ...base, params: { ...base.params, a: -1 } } });
    rule("A SLICE WITH NO VARIANCE GIVES NO CURVE, AND SAYS SO", lost.ok === false && lost.why === "slice");
  }
  {
    const T = 0.05, sd = 0.3 * Math.sqrt(T), spike = quotesOf((k) => sd * sd * (1 + 0.9 * Math.exp(-((k / sd) ** 2) / 0.02)), T, zs(-1.5, 1.5, 25), sd, 0.004), base = flat(T, 0.3);
    const fit = M.fitCurve({ points: spike, T, base }), slice = fit.ok ? M.curveSlice(base, spike, fit.knots) : null;
    rule("QUOTES THAT IMPLY A NEGATIVE DENSITY ARE MISSED RATHER THAN FOLLOWED", !!slice && inside(M, slice, spike).hit < spike.length && dense(M, slice) >= -1e-6);
    const calm = quotesOf(() => sd * sd, T, zs(-1, 1, 15), sd, 0.004), f5 = M.fitCurve({ points: calm, T, base, floor: { at: (k) => sd * sd * (1 + 0.9 * Math.exp(-((k / sd) ** 2) / 0.02)), left: null, right: null, reach: 4 * sd } }), s5 = f5.ok ? M.curveSlice(base, calm, f5.knots) : null;
    rule("A NEIGHBOUR THAT ASKS FOR MORE THAN A DENSITY CAN GIVE IS CROSSED BEFORE THE DENSITY TURNS NEGATIVE", !!s5 && dense(M, s5) >= -1e-6);
    const steep = quotesOf((k) => sd * sd * (1 - 0.35 * k / sd), T, zs(-2, 0.6, 20), sd, 0.003), f3 = M.fitCurve({ points: steep, T, base }), sp = f3.ok ? M.curveSpline(M.curveSlice(base, steep, f3.knots)) : null;
    rule("THE WINGS RISE OUTWARD OR LIE FLAT AND KEEP LEE'S BOUND", !!sp && sp.left <= 0 && sp.left >= -2 && sp.right >= 0 && sp.right <= 2);
    const wild = 1.5, panic = quotesOf((k) => wild * wild + 2.6 * (Math.hypot(k, 0.2) - 0.2) * (k < 0 ? 1 : 0.4), 1, zs(-2, 1, 16), wild, 0.05), f6 = M.fitCurve({ points: panic, T: 1, base: flat(1, wild) }), s6 = f6.ok ? M.curveSlice(flat(1, wild), panic, f6.knots) : null;
    rule("QUOTES THAT ASK FOR A STEEPER WING THAN LEE ALLOWS GET A CURVE AT THE BOUND, NOT A CURVE THAT IS THEN THROWN AWAY", !!s6 && s6.checks.ok === true && M.curveSpline(s6).left < -1.95 && M.curveSpline(s6).left >= -2);
    const rising = { method: "essvi", T: 0.1, F: 100, D: 1, params: { a: 0.006, b: 0.03, rho: -0.1, m: 0, sigma: 0.1 } }, bump = (at, up) => M.curveSlice(rising, calm, M.codeOf(-13, Array.from({ length: 26 }, (_, i) => (i === at ? 1 + up : 1))));
    rule("A DENSITY THAT IS NEGATIVE BETWEEN TWO KNOTS AND NOWHERE ELSE IS FOUND", [[9, 0.04], [10, 0.04], [10, 0.1], [13, 0.05], [13, 0.1]].every(([at, up]) => { const s = bump(at, up); return s.checks.ok === false && Math.abs(s.checks.butterfly.minG - dense(M, s)) < 0.05; }) && bump(10, 0.01).checks.ok === true);
    const crash = quotesOf((k) => sd * sd * (1 + 0.93 * k / sd), T, zs(-0.7, 0.4, 14), sd, 0.004), f4 = M.fitCurve({ points: crash, T, base }), s4 = f4.ok ? M.curveSlice(base, crash, f4.knots) : null;
    rule("NO KNOT BEYOND THE QUOTES FALLS UNDER A QUARTER OF ITS PRIOR", !!s4 && s4.knots.slice(1).every((d, i) => { const z = 2 * Math.sinh((s4.knots[0] + i) * 0.28 / 2); return (z >= -0.7 && z <= 0.4) || 1 + d * 2e-4 >= 0.25 - 2e-3; }));
  }
  for (const [id, lines] of Object.entries({
    SYA101: { chance: 0.004, call: 1.2e-4, share: 1 },
    SYA102: { chance: 0.004, call: 1.2e-4, share: 1 },
    SYA103: { chance: 0.006, call: 2.5e-5, share: 0.99 },
    SYA104: { chance: 0.004, call: 3e-4, share: 1 },
  })) {
    const { truth, list } = WORLDS[id], got = M.curveChain(list), final = got.map((g, i) => g.slice || list[i].slice);
    const quoted = list.map((e, i) => inside(M, final[i], e.points)), was = list.map((e) => inside(pristine, e.slice, e.points));
    const after = final.map((s, i) => errors(M, s, truth[i], list[i].points)), before = list.map((e, i) => errors(pristine, e.slice, truth[i], e.points));
    if (M === pristine) tell(id, truth, was, quoted, before, after);
    rule(id + ": EVERY EXPIRY LIES INSIDE ITS QUOTES", quoted.every((q) => q.hit >= lines.share * q.n));
    rule(id + ": THE CHANCE OF FINISHING ABOVE A STRIKE IS THE TRUE ONE WITHIN " + 100 * lines.chance + " POINTS", max(after.map((e) => e.chance)) <= lines.chance);
    rule(id + ": AN OPTION AT A STRIKE WITH NO QUOTE IS PRICED WITHIN " + (1e4 * lines.call).toFixed(2) + " BASIS POINTS OF THE FORWARD", max(after.map((e) => e.call)) <= lines.call);
    const taken = got.map((g, i) => i).filter((i) => got[i].mode === "curve");
    rule(id + ": WHERE A CURVE IS TAKEN IT IS NEARER THE TRUTH THAN THE SLICE IT REPLACES", taken.length > 0 && taken.every((i) => after[i].chanceMean < before[i].chanceMean && after[i].callMean < before[i].callMean && quoted[i].hit > was[i].hit));
    rule(id + ": NO DENSITY IS NEGATIVE ON THE STORED FORM", final.every((s, i) => got[i].slice === null || dense(M, s) >= -1e-6));
    rule(id + ": AND NO EXPIRY LIES UNDER THE ONE BEFORE IT", final.every((s, i) => i === 0 || (got[i].slice === null && got[i - 1].slice === null) || lift(M, final[i - 1], s) >= 0));
    rule(id + ": A CURVE'S CODE IS AT MOST 150 BYTES OF 9 TO 33 WHOLE NUMBERS", got.every((g) => g.slice === null || (JSON.stringify(g.slice.knots).length <= 150 && g.slice.knots.length <= 33 && g.slice.knots.every(Number.isInteger))));
    rule(id + ": EACH CURVE TELLS ITS MISS, ITS QUOTES AND ITS SHARE AS THEY ARE", taken.every((i) => {
      let sum = 0, weight = 0;
      for (const p of list[i].points) { sum += p.weight * (Math.sqrt(M.sliceTotalVariance(final[i], p.k) / final[i].T) - p.iv) ** 2; weight += p.weight; }
      return Math.abs(final[i].rmseIvPts - 100 * Math.sqrt(sum / weight)) < 1e-9 && final[i].rmseIvPts > 0 && final[i].twoSided === quoted[i].n && Math.abs(final[i].fitInTwoSided * quoted[i].n - quoted[i].hit) < 1e-9;
    }));
    rule(id + ": THE SLICE STAYS WITH ITS CURVE AS THE READER WILL HAVE IT, ROUNDED TO EIGHT PLACES", got.every((g, i) => g.slice === null || (g.slice.base === list[i].slice.method && Object.values(g.slice.params).every((v) => v === null || Math.abs(v * 1e8 - Math.round(v * 1e8)) < 1e-3))));
  }
  {
    const T1 = 0.05, T2 = 0.1, s1 = 0.3 * Math.sqrt(T1), s2 = 0.3 * Math.sqrt(T2), tilt = (sd, c) => (k) => sd * sd * (1 + c * (k / sd) ** 2 - 0.2 * k / sd);
    const near = { T: T1, slice: flat(T1, 0.3), points: quotesOf(tilt(s1, 0.12), T1, zs(-1.4, 1.4, 21), s1, 0.0015) }, far = { T: T2, slice: flat(T2, 0.3), points: quotesOf(tilt(s2, 0.02), T2, zs(-3, 3, 31), s2, 0.0015) };
    const [a, b] = M.curveChain([near, far]);
    rule("WHERE ONE EXPIRY IS QUOTED AND ITS NEIGHBOUR IS NOT, THE UNQUOTED WING GIVES WAY AND BOTH STAY INSIDE THEIR QUOTES", !!a.slice && !!b.slice && inside(M, a.slice, near.points).hit === 21 && inside(M, b.slice, far.points).hit === 31 && lift(M, a.slice, b.slice) >= 0);
    const [aloneA, aloneB] = [near, far].map((e) => M.curveChain([e])[0].slice), moved = (free, now, k) => Math.abs(M.sliceTotalVariance(now, k) - M.sliceTotalVariance(free, k));
    rule("PAST THE QUOTES OF BOTH THE EXPIRY QUOTED FURTHER OUT KEEPS ITS SHAPE AND THE OTHER GIVES WAY", !!a.slice && !!b.slice && [3.2, 3.6].every((z) => M.sliceTotalVariance(aloneA, z * s2) > M.sliceTotalVariance(aloneB, z * s2) && moved(aloneB, b.slice, z * s2) < 0.25 * moved(aloneA, a.slice, z * s2)));
    const own = { ...near, slice: { method: "svi", T: T1, F: 100, D: 1, params: { a: 0.0045 - 0.05 * 0.06, b: 0.05, rho: -0.05, m: 0, sigma: 0.06 } } }, after = { ...far, points: quotesOf(tilt(s2, 0.08), T2, zs(-3, 3, 31), s2, 0.0015) };
    own.points = quotesOf((k) => M.sliceTotalVariance(own.slice, k), T1, zs(-1.2, 1.2, 17), s1, 0.0015);
    const [c, d] = M.curveChain([own, after]), alone = M.curveChain([{ ...after }])[0];
    rule("A SLICE INSIDE ALL ITS QUOTES BENDS ONLY ITS UNQUOTED WING", !!alone.slice && M.calendarRoom(own.slice, alone.slice) < 0 && c.mode === "wing" && !!c.slice && inside(M, c.slice, own.points).hit === 17 && own.points.every((p) => Math.abs(Math.sqrt(M.sliceTotalVariance(c.slice, p.k) / T1) - p.iv) < 1e-3) && d.mode === "curve" && inside(M, d.slice, after.points).hit === 31 && lift(M, c.slice, d.slice) >= 0);
    const rising = { method: "svi", T: 0.05, F: 100, D: 1, params: { a: 0.0044, b: 0.06, rho: -0.1, m: 0, sigma: 0.06 } }, report = { method: "mixture", T: 0.07, F: 100, D: 1, params: { J: 0.08, sigmaD: 0.35 } };
    const week = [rising, report].map((slice) => { const w = (k) => M.sliceTotalVariance(slice, k); return { T: slice.T, slice, points: quotesOf(w, slice.T, zs(-1.2, 1.2, 12), Math.sqrt(w(0)), 0.004) }; }), bent = M.curveChain(week), stand = bent.map((g, i) => g.slice || week[i].slice);
    rule("A SLICE WHOSE WING ALONE WAS BENT IS MARKED, AND KEEPS THE REASON IT WAS GIVEN; A CURVE HAS NEITHER", [a, b, d].every((s) => !!s.slice && s.slice.bent === undefined && s.slice.why === null) && !!c.slice && c.slice.bent === true && !!bent[1].slice && bent[1].slice.bent === true && M.curveSlice({ ...week[0].slice, why: "fit.one-sided" }, week[0].points, bent[1].slice.knots, true).why === "fit.one-sided" && M.curveSlice({ ...week[0].slice, why: "fit.one-sided" }, week[0].points, bent[1].slice.knots).why === null);
    rule("A REPORT WEEK'S TWO-PEAKED EXPIRY AND THE ONE BEFORE IT BEND THEIR UNQUOTED WINGS UNTIL NEITHER CROSSES, AND IT IS STILL READ AS A REPORT WEEK", lift(M, rising, report) < -0.03 && bent[1].mode === "wing" && M.shapeOf(stand[1]) === "mixture" && lift(M, stand[0], stand[1]) >= 0 && week.every((x, i) => inside(M, stand[i], x.points).hit === 12 && dense(M, stand[i]) >= -1e-6));
    const quiet = M.curveChain([{ ...week[0], slice: flat(0.05, 0.25), points: quotesOf(() => 0.05 * 0.0625, 0.05, zs(-1.2, 1.2, 12), 0.25 * Math.sqrt(0.05), 0.004) }, week[1]]);
    rule("AND KEEP THEIR SLICES WHERE THEY DO NOT CROSS", quiet.every((g) => g.slice === null && g.why === "inside"));
    const steep = { method: "svi", T: 0.05, F: 100, D: 1, params: { a: 0.0033, b: 0.07, rho: -0.63, m: 0, sigma: 0.03 } }, peaks = { method: "mixture", T: 0.063, F: 100, D: 1, params: { J: 0.09, sigmaD: 0.42 } };
    const pair = [[steep, 1.4], [peaks, 0.3]].map(([slice, z]) => { const w = (k) => M.sliceTotalVariance(slice, k); return { T: slice.T, slice, points: quotesOf(w, slice.T, zs(-z, z, 8), Math.sqrt(w(0)), 0.004) }; }), lone = M.curveChain(pair), left = lone.map((g, i) => g.slice || pair[i].slice);
    rule("WHERE THE TWO CANNOT BOTH BEND, THE ONE NOT QUOTED THERE BENDS ALONE", lift(M, steep, peaks) < -0.05 && lone[0].slice === null && lone[1].mode === "wing" && lone[1].why === "inside" && lift(M, left[0], left[1]) >= 0 && dense(M, left[1]) >= -1e-6 && inside(M, left[1], pair[1].points).hit === 8);
    const tight = CLOSE.map((list) => { const got = M.curveChain(list); return { list, got, final: got.map((g, i) => g.slice || list[i].slice) }; });
    rule("NO EXPIRY HOLDS FEWER QUOTES THAN A CURVE DRAWN BETWEEN ITS NEIGHBOURS AS THEY STAND WOULD", tight.every(({ list, got, final }) => got.every((g, i) => g.mode === "curve" && roomLeft(M, list, final, i) === 0)));
    rule("AND THAT ROOM IS USED WITHOUT A CROSSING OR A NEGATIVE DENSITY", tight.every(({ final }) => final.every((s, i) => dense(M, s) >= -1e-6 && (i === 0 || lift(M, final[i - 1], s) >= 0))));
    rule("AN EXPIRY THE CALENDAR REFUSED IS DRAWN AGAIN ONCE ITS NEIGHBOURS HAVE SETTLED", (() => { const got = M.curveChain(CROWDED[2]), final = got.map((g, i) => g.slice || CROWDED[2][i].slice); return got.every((g) => g.mode === "curve" && g.why === null) && inside(M, final[1], CROWDED[2][1].points).hit >= 15 && final.every((s, i) => dense(M, s) >= -1e-6 && (i === 0 || lift(M, final[i - 1], s) >= 0)); })());
    rule("WHAT A CURVE SAYS OF ITS LEFT-OUT QUOTES IS WHAT ONE DRAWN BETWEEN ITS NEIGHBOURS SCORES, never what it would score alone", CROWDED.every((list) => {
      const got = M.curveChain(list), final = got.map((g, i) => g.slice || list[i].slice), side = (s) => (s ? { at: (k) => M.sliceTotalVariance(s, k), ...M.wingsOf(s) } : null);
      return got.some((g) => g.mode === "curve") && got.every((g, i) => { if (g.mode !== "curve") return true; const own = M.heldOutScore({ points: list[i].points, T: list[i].T, base: { ...list[i].slice, params: M.storedParams(list[i].slice) }, floor: side(final[i - 1]), cap: side(final[i + 1]) }); return own.rmse <= g.before.rmse && g.held.rmse >= 0.9 * own.rmse; });
    }));
    {
      const line = (T, vol, c, lo, hi, n) => { const sd = vol * Math.sqrt(T); return { T, slice: flat(T, vol), points: quotesOf(tilt(sd, c), T, zs(lo, hi, n), sd, 0.0015) }; }, thin = (T, params, at, half = 0.004) => { const slice = { method: "svi", T, F: 100, D: 1, params, why: "fit.one-sided" }, w = (k) => M.sliceTotalVariance(slice, k); return { T, slice, points: quotesOf(w, T, at, Math.sqrt(w(0)), half) }; };
      const early = line(0.05, 0.3, 0.05, -2, 2, 21), late = line(0.1, 0.3, 0.03, -3, 2.5, 27), steep = { a: 0.0055, b: 0.09, rho: -0.5, m: 0, sigma: 0.02 }, low = { a: 0.0105, b: 0.0001, rho: 0, m: 0, sigma: 0.05 }, first = { a: 0.0018, b: 0.09, rho: -0.6, m: 0, sigma: 0.02 };
      const chain = (list) => { const got = M.curveChain(list), final = got.map((g, i) => g.slice || list[i].slice); return { list, got, final, held: list.map((e, i) => inside(M, final[i], e.points)), sound: final.every((s, i) => dense(M, s) >= -1e-6 && (i === 0 || lift(M, final[i - 1], s) >= 0)) }; };
      const cases = [[early, thin(0.07, steep, [-0.6, -0.2, 0.2, 0.5]), late], [early, thin(0.07, steep, [-0.2, 0.3]), late], [early, { ...thin(0.07, steep, [0.1]), points: [] }, late], [early, thin(0.065, steep, [-0.4, 0, 0.4]), thin(0.08, steep, [-0.4, 0, 0.4]), late], [thin(0.03, first, [-0.4, 0, 0.4]), early, late], [early, late, thin(0.12, low, [-0.4, 0, 0.4])], [early, late, thin(0.12, low, [0])]].map(chain);
      rule("AN EXPIRY WITH TOO FEW QUOTES FOR A CURVE NEVER MOVES ONE THAT HAS THEM: both neighbours hold every quote, wherever it stands and whatever its wings say", cases.every(({ list, got, held }) => list.every((e, i) => e.points.length < 6 || (got[i].mode === "curve" && held[i].hit === held[i].n))));
      rule("IT IS DRAWN BETWEEN THEM INSTEAD, WITH NO CROSSING AND NO NEGATIVE DENSITY, and is still read as the slice it is", cases.every(({ list, got, sound }) => sound && list.every((e, i) => e.points.length >= 6 || (got[i].mode === "wing" && got[i].why === "few" && got[i].slice.bent === true && got[i].slice.base === "svi" && got[i].slice.why === "fit.one-sided" && got[i].slice.twoSided === e.points.length))));
      rule("IT KEEPS ITS OWN QUOTES WHERE THEY LIE BETWEEN ITS NEIGHBOURS", [1, 5, 6].every((c) => { const i = cases[c].list.findIndex((e) => e.points.length < 6); return cases[c].held[i].n > 0 && cases[c].held[i].hit === cases[c].held[i].n; }));
      rule("AND WHERE THEY CONTRADICT THEM, OR IT HAS NONE, IT LIES WHERE TIME PUTS IT BETWEEN THE TWO: the gate then judges it on the quotes it misses", [[0, 1], [2, 1], [4, 0]].every(([c, i]) => { const { final, list, got } = cases[c]; return zs(-3, 3, 13).every((z) => { const k = z * s1, w = between(M, i ? final[i - 1] : null, final[i + 1], list[i].T, k); return Math.abs(M.sliceTotalVariance(final[i], k) / w - 1) < 0.005; }) && (c === 2 || got[i].slice.rmseIvPts > 3); }));
      const calm = thin(0.07, { a: 0.0062, b: 0.0255, rho: -0.765, m: 0, sigma: 0.05 }, [-0.2, 0.3]), quiet = chain([early, calm, line(0.1, 0.34, 0.06, -3, 2.5, 27)]);
      rule("ONE THAT CROSSES NEITHER IS LEFT AS IT IS", quiet.sound && quiet.got[1].slice === null && quiet.got[1].mode === "slice" && quiet.got[1].why === "few");
      const [shut, open] = [1.02, 1.01].map((up) => { const { list, got, final } = chain([early, thin(0.07, steep, [-0.2, 0.3]), { T: 0.1, slice: flat(0.1, 0.3 * Math.sqrt(up / 2)), points: quotesOf((k) => up * tilt(s1, 0.05)(k), 0.1, zs(-2, 2, 21), s1, 0.0015) }]), room = (s) => Math.min(M.calendarRoom(final[0], s), M.calendarRoom(s, final[2])); return { own: room(list[1].slice), now: room(final[1]), says: got[1].slice && got[1].slice.checks.calendar }; });
      rule("WHERE ITS NEIGHBOURS LEAVE NO CLEAN SEAT IT TAKES THE ONE THAT CROSSES LEAST AND SAYS SO, never its slice that crosses a thousand times as far", shut.own < -0.05 && shut.now < 0 && shut.now > shut.own / 1000 && shut.says !== null && shut.says.ok === false && Math.abs(shut.says.worstGap - shut.now) < 1e-12 && open.own < -0.05 && open.now >= 0 && open.says.ok === true);
    }
    const under = (share) => { const list = [near, { T: T2, slice: flat(T2, 0.3), points: quotesOf((k) => share * tilt(s1, 0.12)(k), T2, zs(-1.2, 1.2, 21), s2, 0.0004) }], got = M.curveChain(list), final = got.map((g, i) => g.slice || list[i].slice); return { got, final, held: final.map((s, i) => inside(M, s, list[i].points).hit) }; }, apart = under(0.6), none = under(0.3);
    rule("TWO EXPIRIES WHOSE QUOTES CONTRADICT EACH OTHER NEVER CROSS, AND NEITHER HOLDS FEWER THAN ITS SLICE", [apart, none].every(({ got, final, held }) => lift(M, final[0], final[1]) >= 0 && final.every((s) => dense(M, s) >= -1e-6) && held.every((n, i) => n >= got[i].before.inside)) && apart.held[0] >= 10);
    rule("ONE THAT CAN HOLD NONE OF ITS QUOTES BESIDE THE OTHER KEEPS ITS SLICE AND SAYS IT WAS THE CALENDAR, and the other then holds all of its own", none.got[1].mode === "slice" && none.got[1].slice === null && none.got[1].why === "calendar" && none.got[0].mode === "curve" && none.held[0] === 21);
  }
  {
    const T = 0.1, sd = 0.25 * Math.sqrt(T), smooth = (k) => sd * sd * (1 - 0.15 * k / sd + 0.05 * (k / sd) ** 2), e = (points, slice = flat(T, 0.25)) => ({ T, points, slice });
    const only = (x) => M.curveChain([x])[0], good = quotesOf(smooth, T, zs(-2, 1.6, 20), sd, 0.002);
    rule("FIVE QUOTES KEEP THE SLICE, SIX MAY TAKE THE CURVE", only(e(good.filter((_, i) => i % 4 === 0))).why === "few" && only(e(quotesOf(smooth, T, zs(-2, 1.6, 6), sd, 0.002))).mode === "curve");
    rule("A SLICE INSIDE EVERY QUOTE IS KEPT", only(e(quotesOf((k) => sd * sd, T, zs(-2, 1.6, 20), sd, 0.004))).why === "inside");
    let seed = 11;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const noisy = zs(-2, 1.6, 24).map((z) => { const k = z * sd, iv = 0.25 + 0.03 * (rnd() - 0.5); return { K: 100 * Math.exp(k), k, iv, ivBid: iv - 0.008, ivAsk: iv + 0.008, weight: 1 }; }), n = only(e(noisy));
    rule("QUOTES THAT ARE NOISE AROUND THE SLICE KEEP IT: THE CURVE FITS THEM BETTER AND PREDICTS THEM WORSE", n.why === "held" && n.slice === null && n.held.rmse > n.before.rmse);
    const taken = only(e(good));
    rule("AND A TAKEN CURVE PREDICTS ITS HELD-OUT QUOTES AT LEAST AS WELL AS THE SLICE FITS THEM", taken.mode === "curve" && taken.held.rmse <= taken.before.rmse && taken.held.n === 20);
    rule("AN EXPIRY WITH NO SLICE IS LEFT AS IT IS", only({ T, points: good, slice: null }).why === "slice" && M.curveChain([]).length === 0);
    const marked = (T, by) => { const sd = 0.35 * Math.sqrt(T), smile = (k) => sd * sd * (1 + 0.05 * (k / sd) ** 2 - 0.2 * k / sd + 0.04 * Math.sin(2.2 * k / sd)), points = quotesOf(smile, T, zs(-2.2, 1.6, 16), sd, 0.003).map((p, i) => (i === 5 ? { ...p, iv: p.iv + by, ivBid: p.ivBid + by, ivAsk: p.ivAsk + by } : p)); return { expiry: "e" + T, T, F: 100, D: 1, forward: { F: 100, D: 1, r: 0.04, q: 0 }, points, rows: [], smile, slice: M.fitSlice({ F: 100, D: 1, T, points }) }; };
    const stale = [0.05, 0.12].map((T) => marked(T, 0.08)); let told = null, alone = null, without = null;
    const drawnOn = M.settleExpiries(stale, { curve: (list, help) => { alone = M.curveChain(list); told = M.curveChain(list, help); without = help.refit(1)(2, 5); return told; } }).list, off = M.settleExpiries(stale).list, gone = (s, i) => max(stale[i].points.filter((_, j) => j !== 5).map((p) => Math.abs(Math.sqrt(M.sliceTotalVariance(s, p.k) / s.T) - Math.sqrt(stale[i].smile(p.k) / s.T))));
    rule("ONE STALE QUOTE DOES NOT TURN AN EXPIRY BACK TO ITS SLICE: slice and curve are asked for the same left-out quotes, each drawn without them, and no quote counts for more than three of its half-widths", alone.every((g) => g.why === "held") && told.every((g) => g.mode === "curve" && g.held.rmse > g.before.rmse && g.held.near < 0.006) && drawnOn.every((x, i) => x.slice.method === "curve" && inside(M, x.slice, stale[i].points).hit >= 13 && gone(x.slice, i) < 0.5 * gone(off[i].slice, i)));
    const kept = stale[1].points.filter((_, i) => i % 5 !== 2), bare = M.fitSlice({ F: 100, D: 1, T: 0.12, points: kept, prev: stale[0].slice }), beside = M.settleExpiries([stale[0], { ...stale[1], points: kept, slice: bare }]).list[1].slice;
    rule("THE SLICE IT IS ASKED AGAINST IS THE ONE THE SURFACE WOULD HOLD WITHOUT THOSE QUOTES, its neighbours beside it", without !== null && without.method === beside.method && JSON.stringify(without.params) === JSON.stringify(beside.params) && JSON.stringify(without.params) !== JSON.stringify(bare.params));
    let grain = 322;
    const hush = () => { grain = (grain * 1103515245 + 12345) % 2147483648; return grain / 2147483648; }, hiss = (hush(), hush(), zs(-2, 1.6, 16).map((z) => { const k = z * sd, iv = 0.25 - 0.03 * z + 0.01 * z * z + 0.03 * (hush() - 0.5); return { K: 100 * Math.exp(k), k, iv, ivBid: iv - 0.008, ivAsk: iv + 0.008, weight: 1 }; }));
    const loud = { expiry: "n", T, F: 100, D: 1, forward: { F: 100, D: 1, r: 0.04, q: 0 }, points: hiss, rows: [], slice: M.fitSlice({ F: 100, D: 1, T, points: hiss }) }; let heard = null;
    M.settleExpiries([loud], { curve: (list, help) => { heard = [M.curveChain(list, help)[0], help.refit(0)]; return [{ slice: null }]; } });
    const folds = M.leftOutScore(hiss, heard[1]), apart = [0, 1, 2, 3, 4].map((f) => { const kept = hiss.filter((_, i) => i % 5 !== f), s = M.settleExpiries([{ ...loud, points: kept, slice: M.fitSlice({ F: 100, D: 1, T, points: kept }) }]).list[0].slice; return hiss.filter((_, i) => i % 5 === f).map((p) => Math.min(Math.abs(Math.sqrt(M.sliceTotalVariance(s, p.k) / T) - p.iv), 0.024) ** 2); }).flat();
    rule("BUT NOISE STILL DOES: the curve that follows it predicts it worse than its slice does, rebuilt on the same four fifths of the quotes", heard[0].why === "held" && heard[0].slice === null && Math.abs(folds.near - Math.sqrt(mean(apart))) < 1e-9 && folds.n === 16 && heard[0].held.near > 1.05 * folds.near);
    const again = M.curveChain([e(good)])[0];
    rule("THE SAME QUOTES GIVE THE SAME CURVE", JSON.stringify(again.slice.knots) === JSON.stringify(taken.slice.knots));
  }
  {
    const svi = (T, params) => ({ method: "svi", T, F: 100, D: 1, params }), wOf = (p) => (k) => p.a + p.b * (p.rho * (k - p.m) + Math.sqrt((k - p.m) ** 2 + p.sigma ** 2));
    const calm = { a: 0.01, b: 0.04, rho: -0.3, m: 0.05, sigma: 0.25 }, far = { a: -0.12, b: 0.9, rho: 0.85, m: 0.8, sigma: 0.35 };
    const row = (T, params, lo, hi) => ({ expiry: "e" + T, T, F: 100, D: 1, forward: { F: 100, D: 1, r: 0.04, q: 0 }, points: quotesOf(wOf(params), T, zs(lo, hi, 11), 1, 0.004), slice: svi(T, params), rows: [] });
    const list = [row(0.25, calm, -0.25, 0.15), row(0.5, far, -0.4, 0.15)], off = M.settleExpiries(list).list.map((x) => x.slice), on = M.settleExpiries(list, { curve: M.curveChain }).list.map((x) => x.slice);
    rule("WITH NO CURVE ASKED FOR THE SLICES ARE THE ONES THEY WERE, A WING THAT IS NO DENSITY INCLUDED", off[1].method === "svi" && off[1].params.m === far.m && dense(M, off[1]) < -0.5);
    rule("WITH CURVES EVERY EXPIRY OF THE SURFACE HAS A DENSITY OUT TO ITS WINGS, THE SLICES THAT STAY SLICES TOO", on.every((x, i) => dense(M, x, 9000) >= -1e-6 && inside(M, x, list[i].points).hit === 11) && lift(M, on[0], on[1]) >= 0);
    const under = (l) => l.map((e, i) => ({ slice: i === 1 ? { ...e.slice, params: { ...l[0].slice.params, a: l[0].slice.params.a / 2, b: l[0].slice.params.b / 2 } } : null })), crossed = M.settleExpiries(list, { curve: under }).surface, straight = M.settleExpiries(list, { curve: M.curveChain }).surface;
    rule("A CURVE THAT CROSSES ITS NEIGHBOUR WHERE THEY ARE QUOTED IS COUNTED AMONG THE CHECKS THE PAGE NAMES, and one that does not is not", crossed.ok === false && crossed.violations.length === 1 && crossed.violations[0].kind === "curve" && crossed.violations[0].from === list[0].expiry && crossed.violations[0].to === list[1].expiry && crossed.violations[0].gap < -1e-3 && straight.violations.length === 0);
    const alone = M.settleExpiries([list[1]], { curve: M.curveChain }).list[0].slice, vol = (x, p) => Math.sqrt(M.sliceTotalVariance(x, p.k) / x.T);
    rule("SUCH A WING IS BENT WITH NO NEIGHBOUR TO ASK FOR IT, AND THE SLICE IS KEPT AT EVERY QUOTE", alone.method === "curve" && alone.base === "svi" && alone.params.m === far.m && dense(M, alone, 9000) >= -1e-6 && list[1].points.every((p) => Math.abs(vol(alone, p) - vol(off[1], p)) < 1e-3));
    rule("AND A SLICE THAT NEEDS NEITHER A CURVE NOR A BENT WING IS THE ONE IT IS WITH NO CURVE ASKED FOR", JSON.stringify(M.settleExpiries([list[0]], { curve: M.curveChain }).list[0].slice) === JSON.stringify(M.settleExpiries([list[0]]).list[0].slice));
  }
  return bad;
}

ok(FIX.provenance.sha256 === createHash("sha256").update(readFileSync(new URL("./gen-curve-fixtures.py", import.meta.url))).digest("hex"), "the fixture was written by the committed generator");
ok(FIX.provenance.quadratureAgainstMpmath < 1e-10, "and its quadrature agrees with 20-digit arithmetic");
const base = battery(pristine);
assert.deepEqual(base, [], "THE CURVE PASSES EVERY RULE");
checks += asked;
{
  const M = pristine, { truth, list } = WORLDS.SYA105, got = M.curveChain(list), final = got.map((g, i) => g.slice || list[i].slice);
  const held = final.map((s, i) => inside(M, s, list[i].points)), was = list.map((e) => inside(M, e.slice, e.points)), off = final.map((s, i) => errors(M, s, truth[i], list[i].points)), before = list.map((e, i) => errors(M, e.slice, truth[i], e.points));
  tell("SYA105", truth, was, held, before, off);
  ok(was.every((h) => h.hit < 0.3 * h.n) && held.every((h) => h.hit >= 0.97 * h.n), "AN INDEX WITH AN EXPIRY ALMOST EVERY DAY: where the slices held under three quotes in ten, every curve holds 97 in a hundred, though each quote was struck two cents off");
  ok(got.every((g, i) => g.mode === "curve" && roomLeft(M, list, final, i) === 0), "and none is left with room it does not use");
  ok(off.every((e, i) => e.chance <= 0.01 && e.chance < before[i].chance / 2 && e.call <= 5e-5 && e.call < before[i].call / 4), "the chance of finishing above a strike is out by a point at most and by under half the slice's error, and an option by half a basis point of the forward");
  ok(final.every((s, i) => dense(M, s) >= -1e-6 && (i === 0 || lift(M, final[i - 1], s) >= 0)), "with no negative density and no expiry under the one before it, a day apart or not");
}

const PLANTS = [
  ["the unit of the code and of the reader differ", { [FORM]: [["Math.round((r - 1) / CURVE_FORM.UNIT)", "Math.round((r - 1) / 1.5e-4)"]] }],
  ["the code cut instead of rounded", { [FORM]: [["Math.round((r - 1) / CURVE_FORM.UNIT) + 0", "Math.floor((r - 1) / CURVE_FORM.UNIT)"]] }],
  ["knots evenly spaced in the reader alone", { [FORM]: [["export const knotZ = (j) => CURVE_FORM.STRETCH * Math.sinh(j * CURVE_FORM.STEP / CURVE_FORM.STRETCH);", "export const knotZ = (j) => j * CURVE_FORM.STEP;"]] }],
  ["wings that keep bending", { [FORM]: [["if (at >= x[n - 1]) { out[0] = y[n - 1] + sp.right * (at - x[n - 1]); out[1] = sp.right; out[2] = 0; return out; }", "if (at >= x[n - 1]) { out[0] = y[n - 1] + sp.right * (at - x[n - 1]) + (at - x[n - 1]) ** 2; out[1] = sp.right; out[2] = 0; return out; }"]] }],
  ["the slope with the wrong sign on the curvature", { [FORM]: [["((3 * b * b - 1) * m[hi] - (3 * a * a - 1) * m[lo])", "((3 * b * b - 1) * m[hi] + (3 * a * a - 1) * m[lo])"]] }],
  ["any code accepted", { [FORM]: [["  if (!code.every(Number.isInteger) || Math.abs(code[0]) > CURVE_FORM.MAX_INDEX) return null;\n", ""]] }],
  ["no density constraint", { [FIT]: [["    keepPositive(job, y);\n", ""]] }],
  ["the density of the stored form never checked", { [FIT]: [["checks: { ok: minG >= 0, butterfly: { ok: minG >= 0, minG }", "checks: { ok: true, butterfly: { ok: true, minG: 1 }"]] }],
  ["wings free to turn down", { [FIT]: [["  addRow(rows, knots, \"p\", n - 1, L.STEEP, L.OUTWARD, L.HOLD);\n", ""], ["  addRow(rows, knots, \"p\", 0, -L.STEEP, -L.OUTWARD, L.HOLD);\n", ""], ["Math.min(outward ? Infinity : -1, ", "Math.min(Infinity, "]] }],
  ["no floor under the variance", { [FIT]: [["  for (let i = 0; i < n; i++) addRow(rows, knots, \"w\", i, 1 / prior[i], L.LOW * prior[i], L.HOLD);\n", ""]] }],
  ["the band ignored, only the middle pulled", { [FIT]: [["  BREACH: 20,", "  BREACH: 1e-9,"]] }],
  ["a broken band priced without limit", { [FIT]: [["  BREACH: 20,", "  BREACH: 1000,"]] }],
  ["the ask taken for the bid", { [FIT]: [["const lo = p.ivBid * p.ivBid * T / variance, hi = p.ivAsk * p.ivAsk * T / variance;", "const hi = p.ivBid * p.ivBid * T / variance, lo = p.ivAsk * p.ivAsk * T / variance;"]] }],
  ["no smoothing at all", { [FIT]: [["  RATIO_BEND: 30,", "  RATIO_BEND: 1e-6,"], ["  DENSITY_BEND: 10,", "  DENSITY_BEND: 1e-6,"]] }],
  ["smoothed until it is the slice again", { [FIT]: [["  RATIO_BEND: 30,", "  RATIO_BEND: 3e6,"]] }],
  ["the quotes read at the wrong place", { [FIT]: [["at = job.ladder.rows(quotes.map((q) => q.k / job.sd))", "at = job.ladder.rows(quotes.map((q) => q.k / job.sd * 1.02))"]] }],
  ["the calendar not in the programme", { [FIT]: [["  stayBetween(job, floor, cap, firm);\n", ""]] }],
  ["the floor of the calendar used as its cap", { [FIT]: [["const between = (table, field, r, lo, hi, scale, margin) => {", "const between = (table, field, r, hi, lo, scale, margin) => {"]] }],
  ["the held-out quotes left in the fit", { [FIT]: [["points: points.filter((_, i) => i % F !== f), T", "points, T"]] }],
  ["one fold held out of five", { [FIT]: [["for (let f = 0; f < F; f++) {", "for (let f = 0; f < 1; f++) {"]] }],
  ["the calendar not checked", { [CHAIN]: [["  let worst = Infinity;\n  for (let i = 0; i <= points; i++) {", "  let worst = Infinity;\n  for (let i = 0; i < 0; i++) {"]] }],
  ["the calendar checked near the money alone", { [CHAIN]: [["const reach = calendarReach(lower, upper);", "const reach = calendarReach(lower, upper) / 12;"]] }],
  ["the last sweep between the final neighbours left out", { [CHAIN]: [["pass < L.SWEEPS && chain.map(redrawn)", "pass < 0 && chain.map(redrawn)"]] }],
  ["the last sweep passes over the slices that still cross", { [CHAIN]: [["clear(chain, i, row.slice) ? null : \"wing\"", "null"]] }],
  ["the last sweep takes a curve that crosses its neighbour", { [CHAIN]: [["if (clear(chain, i, next.slice)) return predicts(next)", "if (i >= 0) return predicts(next)"]] }],
  ["the last sweep measures against the slices its neighbours no longer have", { [CHAIN]: [["const wallOf = (slice, other) => (other ? wall(other.slice, calendarReach(slice, other.slice)) : null);", "const wallOf = (slice, other) => (other ? wall(other.own, calendarReach(slice, other.own)) : null);"]] }],
  ["quotes and wings weighed alike between two expiries", { [CHAIN]: [["return off <= 0 ? 1 : L.UNQUOTED * Math.exp(-L.FADE / firm * Math.min(off / widest, 20));", "return 1;"]] }],
  ["beyond both ranges the longer quoted expiry gives way as much as the shorter", { [CHAIN]: [["L.UNQUOTED * Math.exp(-L.FADE / firm * Math.min(off / widest, 20))", "L.UNQUOTED"]] }],
  ["the calendar priced above the density", { [FIT]: [["  DENSITY_FIRST: 10,", "  DENSITY_FIRST: 0.1,"]] }],
  ["slices left to cross where neither takes a curve", { [CHAIN]: [["if (calendarRoom(chain[i - 1].slice, chain[i].slice) < 0) { bend(chain[i - 1]); bend(chain[i]); }", "if (false) { bend(chain[i - 1]); bend(chain[i]); }"], ["clear(chain, i, row.slice) ? null : \"wing\"", "null"]] }],
  ["slices bent whether they cross or not", { [CHAIN]: [["row.bends && !row.whole) {", "row.bends) {"], ["  chain.forEach((row, i) => { if (row.mode === \"wing\" && row.whole && clear(chain, i, row.own)) drop(row); });\n", ""]] }],
  ["an inside slice never bends its wing", { [CHAIN]: [["return { ...row, score, bends: true,", "return { ...row, score, bends: false,"]] }],
  ["a curve's miss stored ten times too small", { [FIT]: [["rmseIvPts: st.rmseIv === null ? null : st.rmseIv * 100,", "rmseIvPts: st.rmseIv === null ? null : st.rmseIv * 10,"]] }],
  ["the density looked at in forty-one places", { [FIT]: [["  DENSITY_POINTS: 2000,", "  DENSITY_POINTS: 40,"]] }],
  ["the programme lets a wing be twice as steep as Lee allows", { [FIT]: [["  LEE: 1.98,", "  LEE: 4,"]] }],
  ["a bent wing not marked", { [CHAIN]: [["curveSlice(row.base, row.points, fit.knots, wing)", "curveSlice(row.base, row.points, fit.knots)"]] }],
  ["every curve marked as a bent wing", { [CHAIN]: [["curveSlice(row.base, row.points, fit.knots, wing)", "curveSlice(row.base, row.points, fit.knots, true)"]] }],
  ["a bent wing loses its slice's reason", { [FIT]: [["why: (bent && base.why) || null,", "why: null,"]] }],
  ["a bent wing free to leave its slice", { [FIT]: [["own = wing ? sliceTotalVariance(base, q.k) / w0 : q.mid;", "own = wing ? 1.1 * sliceTotalVariance(base, q.k) / w0 : q.mid;"]] }],
  ["any curve taken, better or not", { [CHAIN]: [["  if (!yields && (wing ? s.inside < row.score.inside : s.inside <= row.score.inside)) return { why: \"share\" };\n", ""], ["why: score.inside === score.n ? \"inside\" : null", "why: null"]] }],
  ["no curve asked to predict", { [CHAIN]: [["  if (row.held.rmse <= row.score.rmse) return true;\n", "  return true;\n"]] }],
  ["left-out quotes predicted without the neighbours", { [CHAIN]: [["base: row.base, floor: row.floor, cap: row.cap, firm: row.firm });", "base: row.base });"]] }],
  ["a curve that loses to the slice's own fit refused outright", { [CHAIN]: [["return !!own && row.held.near <= own.near;", "return false;"]] }],
  ["a stale quote counted in full", { [CHAIN]: [["return !!own && row.held.near <= own.near;", "return !!own && row.held.rmse <= own.rmse;"]] }],
  ["any curve the strict test refuses taken all the same", { [CHAIN]: [["return !!own && row.held.near <= own.near;", "return !!own;"]] }],
  ["the slice judged on quotes it has seen", { [ENGINE]: [["points = e.points.filter((_, j) => j % folds !== f), event", "points = e.points, event"]] }],
  ["the slice rebuilt without its neighbours' surface", { [ENGINE]: [["  return slice ? settleSlices(list.map((x, j) => (j === i ? { ...e, points, slice } : x))).list[i].slice : null;\n", "  return slice;\n"]] }],
  ["an expiry the calendar refused never drawn again", { [CHAIN]: [["row.why === \"calendar\" ? \"curve\" : null", "null"]] }],
  ["an expiry with too few quotes a wall to the others", { [CHAIN]: [["thin = chain.filter((row) => row.why === \"few\")", "thin = []"]] }],
  ["a thin expiry drawn in its own slice's shape", { [CHAIN]: [["shape = timeBetween(row, before, after)", "shape = (k) => sliceTotalVariance(row.base, k)"]] }],
  ["a thin expiry that never yields to its neighbours", { [CHAIN]: [["for (const yields of [false, true])", "for (const yields of [false])"]] }],
  ["a thin expiry that always yields", { [CHAIN]: [["for (const yields of [false, true])", "for (const yields of [true])"]] }],
  ["a thin expiry drawn again though it crosses nothing", { [CHAIN]: [["let least = { room: row.whole ? roomBeside(beside, i, row.own) : -Infinity, got: null };", "let least = { room: -Infinity, got: null };"]] }],
  ["a seat that is not clean given up for the slice", { [CHAIN]: [["if (room > least.room) least = { room, got };", "if (room >= 0) least = { room, got };"]] }],
  ["a curve that crosses told as none broken", { [ENGINE]: [["if (c && c.worst < -1e-6) violations.push({ kind: \"curve\",", "if (false) violations.push({ kind: \"curve\","]] }],
  ["a crossing seat that says it is clean", { [CHAIN]: [["{ ok: Math.min(...room) >= 0, worstGap", "{ ok: true, worstGap"]] }],
  ["time between two expiries read as halfway", { [CHAIN]: [["share = (row.base.T - from) / (after.slice.T - from)", "share = 0.5"]] }],
  ["the level left free where nothing is quoted", { [FIT]: [["fixed.square(L.PULL, 1); }", "fixed.square(1e-9, 1); }"]] }],
  ["a curve on any number of quotes", { [FIT]: [["  MIN_QUOTES: 6,", "  MIN_QUOTES: 3,"]] }],
  ["the curve fitted to a slice the reader does not have", { [CHAIN]: [["params: storedParams(own), raw: undefined", "params: own.params, raw: undefined"]] }],
  ["the reader's slice rounded to four places", { [SMILE]: [["const PARAM_PLACES = 8;", "const PARAM_PLACES = 4;"]] }],
  ["a wing that is no density left as it is", { [CHAIN]: [["row.bends && !row.whole) {", "row.bends && false) {"]] }],
  ["a wing bent for its density handed back because it crosses nothing", { [CHAIN]: [["if (row.mode === \"wing\" && row.whole && clear(chain, i, row.own)) drop(row);", "if (row.mode === \"wing\" && clear(chain, i, row.own)) drop(row);"]] }],
  ["a slice's density looked for near the money alone", { [FIT]: [["  SLICE_REACH: 8,", "  SLICE_REACH: 1,"]] }],
  ["the curves taken whether they were asked for or not", { [ENGINE]: [["return typeof curve === \"function\" ? takeCurves(settled, curve, list) :", "return true ? takeCurves(settled, curve || CURVES, list) :"], ["export function settleExpiries(", "import { curveChain as CURVES } from \"./flows-quant-curve-chain.js\";\nexport function settleExpiries("]] }],
  ["the curve read as its slice", { [SMILE]: [["  if (s.method === \"curve\") { const sp = curveSpline(s); return sp ? splineAt(sp, k, out) : null; }\n", "  if (s.method === \"curve\") return curveSpline(s) ? sliceAt(curveBase(s), k, out) : null;\n"]] }],
];
const only = process.env.CURVE_PLANT ? new RegExp(process.env.CURVE_PLANT) : null;
for (const [name, transforms] of PLANTS) {
  if (only && !only.test(name)) continue;
  let found;
  try { found = battery(await loadLinked(ROOTS, transforms, ++planted), !process.env.CURVE_SHOW); } catch (e) { found = Array.isArray(e) ? e : /mutant did not apply/.test(e.message) ? [] : ["crashed: " + String(e.message).slice(0, 100)]; if (/mutant did not apply/.test(e.message)) throw e; }
  assert.ok(found.length > 0, "PLANTED WRONG BUILD FAILS: " + name + " (nothing was reported)");
  if (process.env.CURVE_SHOW) console.log("  " + name + " -> " + found.map((x) => x.slice(0, 90)).join(" | "));
}
console.log(`✓ flows-curve: ${checks} assertions, ${planted} planted wrong builds each failed: the curve of an expiry against option worlds with known laws (mixtures, a report with two peaks, stochastic volatility with and without jumps, an index with an expiry almost every day), its stored form, its density and calendar on that form, its held-out rule and what it keeps when it is refused`);
