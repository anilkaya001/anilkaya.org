import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as SMILE from "../shared/flows-quant-smile.js";
import * as ENGINE from "../shared/flows-quant-engine.js";
import { SMILE_GATE, smileGate } from "../shared/flows-gate.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };
const eq = (a, b, m) => { checks++; assert.deepEqual(a, b, m); };

const SMILE_FILE = "shared/flows-quant-smile.js";
const ENGINE_FILE = "shared/flows-quant-engine.js";
const OLD = await loadMutated(SMILE_FILE, [["  SIGMA_OVER_SPACING: 0.5,", "  SIGMA_OVER_SPACING: 0,"]]);

const T = 30 / 365;
const rnd = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ivOf = (p) => (k) => Math.sqrt(Math.max(SMILE.sviW(p, k), 1e-12) / T);
const quotes = (ks, iv, half, noise, r) => ks.map((k) => {
  const mid = iv(k) + (r ? (r() - 0.5) * 2 * noise : 0);
  return { k, iv: mid, ivBid: mid - half, ivAsk: mid + half, weight: 1 / Math.pow(2 * half + 0.005, 2) };
});
const grid = (lo, step, n) => Array.from({ length: n }, (_, i) => lo + step * i);
const fit = (M, points) => M.fitSlice({ F: 100, D: 1, T, points: points.map((p) => ({ ...p })) });
const stored = (s) => ENGINE.smileSummary(s);
const gate = (s) => smileGate(stored(s));

const SMOOTH = [
  ["a linear skew on seven quotes", quotes([-0.12, -0.08, -0.05, -0.02, 0.01, 0.04, 0.08], (k) => 0.30 - 0.5 * k, 0.004, 0, null)],
  ["a rounded low right of the money", quotes([-0.15, -0.11, -0.08, -0.05, -0.02, 0.01, 0.04, 0.07, 0.10], (k) => 0.26 + 0.45 * Math.abs(k - 0.06), 0.004, 0, null)],
];
{
  const r = rnd(20261206);
  for (let i = 0; i < 24; i++) {
    const truth = { a: 0.002 + 0.006 * r(), b: 0.03 + 0.07 * r(), rho: -0.7 + 0.9 * r(), m: -0.03 + 0.06 * r(), sigma: 0.06 + 0.14 * r() };
    SMOOTH.push(["smooth truth " + i + " (sigma " + truth.sigma.toFixed(3) + ")", quotes(grid(-0.15, 0.025, 13), ivOf(truth), 0.004, 0.0015, r)]);
  }
}
let same = 0, worstDrift = 0;
for (const [name, points] of SMOOTH) {
  const a = fit(OLD, points), b = fit(SMILE, points);
  if (!(a.params.sigma >= SMILE.sigmaFloor(points.map((p) => p.k)))) continue;
  same++;
  eq([b.method, b.fitInSpread, b.why || null], [a.method, a.fitInSpread, a.why || null], "a fit above the floor keeps its shape, its share in spread and its reason: " + name);
  const drift = Math.max(Math.abs(b.rmseIvPts - a.rmseIvPts), ...Object.keys(a.params).map((k) => Math.abs(b.params[k] - a.params[k])));
  ok(drift < 1e-6, `A FIT ABOVE THE FLOOR IS THE FIT IT WAS, to the solver's own tolerance (${drift.toExponential(1)}): ` + name);
  worstDrift = Math.max(worstDrift, drift);
  ok(gate(b).sound, "and it is sound: " + name);
}
ok(same >= 22, `the identity is held on ${same} of ${SMOOTH.length} smooth smiles`);

const KINKED = [
  ["a sharp low between two quotes", quotes(grid(-0.15, 0.025, 13), ivOf({ a: 0.005, b: 0.08, rho: -0.3, m: 0.0125, sigma: 0.004 }), 0.004, 0, null)],
  ["a sharp low on a quote", quotes(grid(-0.15, 0.025, 13), ivOf({ a: 0.005, b: 0.08, rho: -0.3, m: 0, sigma: 0.004 }), 0.004, 0, null)],
];
{
  const r = rnd(77);
  for (let i = 0; i < 16; i++) {
    const step = [0.02, 0.025, 0.03, 0.04][i % 4];
    const truth = { a: 0.003 + 0.004 * r(), b: 0.05 + 0.06 * r(), rho: -0.5 + 0.6 * r(), m: -0.04 + 0.08 * r(), sigma: 0.001 + 0.004 * r() };
    KINKED.push(["sharp truth " + i + " (sigma " + truth.sigma.toFixed(4) + ", spacing " + step + ")", quotes(grid(-6 * step, step, 13), ivOf(truth), 0.004, 0.001, r)]);
  }
}
let cured = 0, worstRmse = 0, worstFis = 1;
for (const [name, points] of KINKED) {
  const a = fit(OLD, points), b = fit(SMILE, points);
  const floor = SMILE.sigmaFloor(points.map((p) => p.k));
  if (gate(a).state !== "bound") continue;
  cured++;
  ok(b.method === "svi" || b.method === "svi-repaired" || b.method === "ssvi", "a kinked smile still gets a curve: " + name + " (" + b.method + ")");
  if (b.method !== "ssvi") ok(b.params.sigma >= floor - 1e-12, `its kink is at least half the quote spacing wide (${b.params.sigma.toFixed(4)} against ${floor.toFixed(4)}): ` + name);
  ok(gate(b).sound, "THE CURVE THE OLD FITTER KINKED IS SOUND: " + name + " (" + gate(b).state + ")");
  ok(b.rmseIvPts <= 0.6, `and it stays within 0.6 volatility points of its quotes (${b.rmseIvPts.toFixed(3)}): ` + name);
  ok(b.fitInSpread >= 0.8, `with at least four quotes in five inside their spread (${b.fitInSpread}): ` + name);
  worstRmse = Math.max(worstRmse, b.rmseIvPts);
  worstFis = Math.min(worstFis, b.fitInSpread);
}
ok(cured >= 14, `the old fitter kinked ${cured} of ${KINKED.length} sharp smiles, and each is cured`);

{
  const points = KINKED[0][1];
  const ks = points.map((p) => p.k);
  const rep = SMILE.fitSviRepaired({ T, points: points.map((p) => ({ ...p })) }, { a: 0.005, b: 0.08, rho: -0.3, m: 0.0125, sigma: 0.0005 });
  ok(rep.params.sigma >= SMILE.sigmaFloor(ks) - 1e-12, `the repair fitter keeps the same floor (${rep.params.sigma.toFixed(4)})`);
  ok(Math.abs(SMILE.quoteSpacing(ks) - 0.025) < 1e-12 && Math.abs(SMILE.sigmaFloor(ks) - 0.0125) < 1e-12, "the spacing is the median gap and the floor half of it");
  eq(SMILE.quoteSpacing([-0.1, -0.1, 0, 0.3]), 0.2, "a strike quoted twice adds no gap: the median of 0.1 and 0.3");
  eq([SMILE.quoteSpacing([]), SMILE.quoteSpacing([0.2]), SMILE.sigmaFloor([])], [null, null, SMILE.SMILE_LINES.SIGMA_FLOOR], "no quotes, or one, leave the absolute floor");
  eq(SMILE.sigmaFloor([0, 0.004, 0.008]), SMILE.SMILE_LINES.SIGMA_FLOOR, "and strikes closer than a hundredth never push the floor under it");
  const flat = SMILE.fitSlice({ F: 100, D: 1, T, points: [{ k: 0, iv: 0.3, ivBid: 0.29, ivAsk: 0.31 }, { k: 0.05, iv: 0.29, ivBid: 0.28, ivAsk: 0.3 }] });
  eq([flat.method, flat.why, flat.dk], ["flat", "fit.few-quotes", 0.05], "two quotes are one volatility, with its reason and its spacing kept");
}

{
  const b = fit(SMILE, KINKED[0][1]);
  const sum = stored(b);
  eq([sum.dk, sum.why, sum.kq], [0.025, null, [-0.15, 0.15]], "THE STORED SMILE KEEPS ITS SPACING, to four places, beside its range");
  eq(stored({ ...b, why: "fit.one-sided" }).why, "fit.one-sided", "and the fitter's reason when it gave one");
  eq([stored({ ...b, dk: undefined }).dk, stored({ ...b, why: "" }).why, stored({ ...b, why: 7 }).why], [null, null, null], "a slice with no spacing or reason stores a null for each");
  ok(smileGate(sum) === ENGINE.sliceGate(b), "the engine reads the gate through the stored form of a slice, so the nightly and the page give one verdict");
}

const slice = (o = {}) => ({ method: "svi", T, F: 100, D: 1, n: 13, kMin: -0.15, kMax: 0.15, dk: 0.025, fitInSpread: 1, rmseIvPts: 0.2, params: { a: 0.005, b: 0.08, rho: -0.3, m: 0.0125, sigma: 0.08 }, ...o });
function grades(E) {
  const bad = [];
  const want = (got, exp, m) => { if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push(m + ": " + JSON.stringify(got)); };
  want(E.fitGrade(slice(), true), { g: 3, why: null }, "a clean curve grades 3");
  want(E.fitGrade(slice({ params: { ...slice().params, sigma: 0.001 } }), true), { g: 0, why: "fit.withheld.bound" }, "a kinked curve grades 0");
  want(E.fitGrade(slice({ params: { ...slice().params, sigma: 0.001 } }), false), { g: 0, why: "fit.withheld.bound" }, "for a straddle too");
  want(E.fitGrade(slice({ params: { ...slice().params, sigma: 0.008 } }), true), { g: 0, why: "fit.withheld.bound" }, "a kink of a third of the spacing grades 0");
  want(E.fitGrade(slice({ params: { ...slice().params, sigma: 0.001, m: 0.4 } }), true), { g: 0, why: "fit.withheld.bound" }, "a corner beyond the last quote is withheld too");
  want(E.fitGrade(slice({ params: { ...slice().params, sigma: 0.2, m: 0.4 } }), true), { g: 3, why: null }, "a smooth low beyond the last quote withholds nothing");
  want(E.fitGrade(slice({ n: 6 }), true), { g: 0, why: "fit.withheld.thin" }, "a curve on six quotes grades 0");
  want(E.fitGrade(slice({ rmseIvPts: 3.2 }), true), { g: 0, why: "fit.withheld.loose" }, "a curve more than three points from its quotes grades 0");
  want(E.fitGrade({ method: "flat", T, F: 100, D: 1, n: 2, params: { sigma: 0.3 }, why: "fit.few-quotes" }, true), { g: 0, why: "fit.withheld.flat" }, "one volatility grades 0 for a structure that reads the wings");
  want(E.fitGrade({ method: "flat", T, F: 100, D: 1, n: 2, params: { sigma: 0.3 }, why: "fit.few-quotes" }, false), { g: 2, why: "fit.flat" }, "and keeps its 2 for a straddle, which reads only the money");
  want(E.fitGrade(slice({ method: "svi-repaired" }), true), { g: 2, why: "fit.repaired" }, "a repaired curve that passes keeps its 2");
  want(E.fitGrade(slice({ why: "fit.one-sided" }), true), { g: 1, why: "fit.one-sided" }, "a one-sided curve that passes keeps its 1 and its reason");
  want(E.fitGrade(slice({ params: { ...slice().params, rho: -1 } }), true), { g: 3, why: null }, "rho at its limit with a smooth low is not withheld");
  want(E.fitGrade(null, true), { g: 0, why: "fit.none" }, "no slice grades 0");
  want(E.sliceGate(null).state, "none", "and has no verdict");
  return bad;
}
eq(grades(ENGINE), [], "NO STRUCTURE IS GRADED ON A CURVE THE GATE WITHHOLDS, and the straddle keeps the one volatility it needs");

const SMILE_PLANTS = [
  ["the spacing floor ignored by the fitter", [["  const sFloor = sigmaFloor(ks);\n  const lnSLo = Math.log(sFloor)", "  const sFloor = SMILE_LINES.SIGMA_FLOOR;\n  const lnSLo = Math.log(sFloor)"]]],
  ["a floor of a tenth of the spacing", [["  SIGMA_OVER_SPACING: 0.5,", "  SIGMA_OVER_SPACING: 0.1,"]]],
  ["the widest gap, not the median", [["  return gaps.length % 2 ? gaps[h] : (gaps[h - 1] + gaps[h]) / 2;", "  return gaps[gaps.length - 1];"]]],
  ["the repair fitter free to kink", [["sigma: Math.max(sFloor, Math.exp(v[4])) });", "sigma: Math.exp(v[4]) });"]]],
  ["a strike quoted twice counted as a gap of zero", [["if (d > 1e-9) gaps.push(d);", "gaps.push(d);"]]],
  ["the spacing not kept on the slice", [["...base, method, params, n: points.length, kMin, kMax, dk,", "...base, method, params, n: points.length, kMin, kMax,"]]],
  ["the flat slice loses its spacing", [["n: points.length, dk: quoteSpacing(points.map((p) => p.k)), fitInSpread: null", "n: points.length, fitInSpread: null"]]],
];
function smileBattery(M) {
  const bad = [];
  let cures = 0;
  for (const [name, points] of KINKED) {
    if (gate(fit(OLD, points)).state !== "bound") continue;
    const b = fit(M, points);
    const g = smileGate(ENGINE.smileSummary(b));
    if (g.sound) cures++; else bad.push("not cured: " + name);
  }
  const ks = KINKED[0][1].map((p) => p.k);
  const rep = M.fitSviRepaired({ T, points: KINKED[0][1].map((p) => ({ ...p })) }, { a: 0.005, b: 0.08, rho: -0.3, m: 0.0125, sigma: 0.0005 });
  if (!(rep.params.sigma >= 0.0125 - 1e-12)) bad.push("the repair fitter kinked");
  if (Math.abs(M.quoteSpacing(ks) - 0.025) > 1e-12) bad.push("the spacing is not the median gap");
  if (M.quoteSpacing([-0.1, -0.1, 0, 0.3]) !== 0.2) bad.push("a repeated strike moved the spacing");
  if (M.fitSlice({ F: 100, D: 1, T, points: KINKED[0][1].map((p) => ({ ...p })) }).dk === undefined) bad.push("the slice carries no spacing");
  if (M.fitSlice({ F: 100, D: 1, T, points: [{ k: 0, iv: 0.3, ivBid: 0.29, ivAsk: 0.31 }, { k: 0.05, iv: 0.29, ivBid: 0.28, ivAsk: 0.3 }] }).dk !== 0.05) bad.push("the flat slice carries no spacing");
  let moved = 0;
  for (const [, points] of SMOOTH.slice(0, 8)) {
    const a = fit(M, points).params, b = fit(SMILE, points).params;
    if (Object.keys(b).some((k) => !(Math.abs(a[k] - b[k]) < 1e-6))) moved++;
  }
  if (moved) bad.push(moved + " smooth fits moved");
  return bad;
}
eq(smileBattery(SMILE), [], "the fitter passes its own battery");
for (const [name, transforms] of SMILE_PLANTS) {
  const M = await loadMutated(SMILE_FILE, transforms);
  const bad = smileBattery(M);
  ok(bad.length > 0, `planted wrong build "${name}" is caught (${bad[0] || "NOT CAUGHT"})`);
}

const ENGINE_PLANTS = [
  ["a withheld curve keeps its grade", [["  if (!verdict.sound) return { g: 0, why: \"fit.withheld.\" + verdict.state };\n", ""]]],
  ["a withheld curve graded 1", [["return { g: 0, why: \"fit.withheld.\" + verdict.state };", "return { g: 1, why: \"fit.withheld.\" + verdict.state };"]]],
  ["the straddle loses the one volatility it needs", [["  if (verdict.state === \"flat\" && !dependsOnWings) return { g: 2, why: \"fit.flat\" };\n", ""]]],
  ["one volatility kept for a structure that reads the wings", [["if (verdict.state === \"flat\" && !dependsOnWings)", "if (verdict.state === \"flat\")"]]],
  ["the gate reads no spacing", [["      kq: fin(slice.kMin) && fin(slice.kMax) ? [roundTo(slice.kMin, 3), roundTo(slice.kMax, 3)] : null,\n      dk: fin(slice.dk) ? roundTo(slice.dk, 4) : null, atmIv: rv(sliceVolK(slice, 0)),\n    });", "      kq: null,\n      dk: null, atmIv: rv(sliceVolK(slice, 0)),\n    });"]]],
  ["the gate reads no quote count", [["method: slice.method, params: slice.params, n: slice.n || null, rmseIvPts", "method: slice.method, params: slice.params, n: null, rmseIvPts"]]],
  ["the gate reads no error", [["n: slice.n || null, rmseIvPts: roundTo(slice.rmseIvPts, 3),", "n: slice.n || null, rmseIvPts: null,"]]],
];
for (const [name, transforms] of ENGINE_PLANTS) {
  const E = await loadMutated(ENGINE_FILE, transforms);
  const bad = grades(E);
  ok(bad.length > 0, `planted wrong build "${name}" is caught (${bad[0] || "NOT CAUGHT"})`);
}

const WIDE_TRUTH = { a: 0.006, b: 0.06, rho: -0.4, m: 0, sigma: 0.12 };
const zigzag = (half, swing, oneSided = false) => grid(-0.15, 0.025, 13).map((k, i) => {
  const mid = ivOf(WIDE_TRUTH)(k) + (i % 2 ? swing : -swing);
  return { k, iv: mid, ivBid: oneSided ? null : mid - half, ivAsk: mid + half, weight: 1 / Math.pow(2 * half + 0.005, 2) };
});
function wideBattery(M, E) {
  const bad = [];
  const say = (c, m) => { if (!c) bad.push(m); };
  const at = (half, swing, oneSided) => M.fitSlice({ F: 100, D: 1, T, points: zigzag(half, swing, oneSided) });
  const wide = at(0.12, 0.05), tight = at(0.005, 0.05), one = at(0.12, 0.05, true);
  const sw = E.smileSummary(wide), st = E.smileSummary(tight), so = E.smileSummary(one);
  say(sw.twoSided === 13 && sw.fitInTwoSided >= 0.8 && sw.rmseIvPts > 3 && sw.rmseIvPts <= 8,
    "the wide chain's fit sits inside four in five of its two-sided spreads, more than three points from the mids: " + JSON.stringify({ two: sw.twoSided, share: sw.fitInTwoSided, rmse: sw.rmseIvPts }));
  say(smileGate(sw).sound && E.sliceGate(wide).sound, "so it is drawn, on the page's gate and the engine's alike");
  say(E.fitGrade(wide, true).g >= 1, "and a structure priced on it is graded");
  say(smileGate(st).state === "loose" && E.fitGrade(tight, true).g === 0, "the same mids with tight quotes stay withheld: the fit misses their spreads");
  say(so.twoSided === 0 && so.fitInTwoSided === null && smileGate(so).state === "loose", "quotes with no bid count for nothing, so the three-point rule stands");
  return bad;
}
eq(wideBattery(SMILE, ENGINE), [], "A CURVE INSIDE WIDE TWO-SIDED QUOTES IS DRAWN AND GRADED; tight or one-sided quotes keep the three-point rule");
const WIDE_SMILE_PLANTS = [
  ["one-sided quotes counted as two-sided", [["if (fin(p.ivBid) && fin(p.ivAsk) && p.ivBid > 0 && p.ivAsk >= p.ivBid) { two++; if (inside) inTwo++; }\n  }\n  return {\n    n, rmseW", "if (fin(p.ivBid) || fin(p.ivAsk)) { two++; if (inside) inTwo++; }\n  }\n  return {\n    n, rmseW"]]],
  ["the slice drops the two-sided share", [["fitInSpread: stats.fitInSpread, ...twoSidedOf(stats), rmseIvPts", "fitInSpread: stats.fitInSpread, rmseIvPts"]]],
];
const WIDE_ENGINE_PLANTS = [
  ["the card stores no two-sided share", [["    fitInTwoSided: rpr(slice.fitInTwoSided), twoSided: Number.isInteger(slice.twoSided) ? slice.twoSided : null, rmseIvPts: roundTo(slice.rmseIvPts, 3),", "    rmseIvPts: roundTo(slice.rmseIvPts, 3),"]]],
  ["the engine's gate reads no two-sided share", [["      fitInTwoSided: rpr(slice.fitInTwoSided), twoSided: Number.isInteger(slice.twoSided) ? slice.twoSided : null,\n", ""]]],
];
for (const [name, transforms] of WIDE_SMILE_PLANTS) {
  const bad = wideBattery(await loadMutated(SMILE_FILE, transforms), ENGINE);
  ok(bad.length > 0, `planted wrong build "${name}" is caught (${bad[0] || "NOT CAUGHT"})`);
}
for (const [name, transforms] of WIDE_ENGINE_PLANTS) {
  const bad = wideBattery(SMILE, await loadMutated(ENGINE_FILE, transforms));
  ok(bad.length > 0, `planted wrong build "${name}" is caught (${bad[0] || "NOT CAUGHT"})`);
}

{
  const dir = nightlyEmit();
  const files = fs.readdirSync(dir).filter((f) => /^-card-[A-Z][A-Z0-9.\-]*\.json$/.test(f));
  let cards = 0, expiries = 0, graded = 0, ideas = 0, carried = 0;
  const loose = [];
  for (const f of files) {
    const card = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    const e = card.engine;
    if (!e || !Array.isArray(e.expiries)) continue;
    cards++;
    const verdict = new Map();
    for (const x of e.expiries) {
      expiries++;
      verdict.set(x.expiry, smileGate(x.smile));
      if (x.smile && "dk" in x.smile && "why" in x.smile) carried++;
    }
    for (const s of Array.isArray(e.structures) ? e.structures : []) {
      const on = [...new Set([s.expiry, ...(s.legs || []).map((l) => l.expiry)].filter(Boolean))].map((x) => verdict.get(x));
      const fine = on.every((v) => v && (v.sound || (v.state === "flat" && s.family === "long-straddle")));
      if (s.grade >= 1) { graded++; if (!fine) loose.push(card.ticker + " " + s.id + " grade " + s.grade + " on " + on.map((v) => (v ? v.state : "?")).join("+")); }
      if ((e.ideas || []).includes(s.id)) { ideas++; if (!fine) loose.push(card.ticker + " idea " + s.id); }
    }
  }
  ok(cards >= 40 && expiries >= 100, `the dry-run emit carries engine blocks to read (${cards} cards, ${expiries} expiries)`);
  eq(carried, expiries, "every stored smile in the emit carries its spacing and its reason, null included");
  eq(loose, [], `IN THE EMIT NO GRADED STRUCTURE AND NO IDEA STANDS ON A WITHHELD CURVE (${graded} graded, ${ideas} ideas)`);
  ok(graded > 0, "and the emit does grade structures, so the check is not empty");
}

ok(SMILE_GATE.KINK_OVER_SPACING < SMILE.SMILE_LINES.SIGMA_OVER_SPACING, "the gate's line is inside the fitter's floor");
console.log(`flows-smile-floor: ${checks} checks passed - ${same} smooth fits unchanged to ${worstDrift.toExponential(0)}, ${cured} kinked smiles cured (worst error ${worstRmse.toFixed(2)} points, worst share in spread ${worstFis.toFixed(2)}), no grade on a withheld curve, a curve inside wide two-sided quotes drawn, and ${SMILE_PLANTS.length + ENGINE_PLANTS.length + WIDE_SMILE_PLANTS.length + WIDE_ENGINE_PLANTS.length} planted wrong builds`);
