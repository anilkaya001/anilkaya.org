import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as LEAF from "../shared/flows-quant-analogue.js";
import { loadMutated } from "./truth/mutants.mjs";
import { makeRng } from "./truth/rng.mjs";
import { NULL_WORLDS, flagRate, sessionsWorld } from "./lib/analogue-world.mjs";

const PATH = "shared/flows-quant-analogue.js";
const FIX = JSON.parse(readFileSync(new URL("./fixtures-analogue.json", import.meta.url), "utf8"));
let checks = 0, planted = 0, ruled = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

ok(FIX.provenance.sha256 === createHash("sha256").update(readFileSync(new URL("./gen-analogue-fixtures.py", import.meta.url))).digest("hex"), "THE FIXTURE CAME FROM THE COMMITTED GENERATOR: run it again after a change");
ok(["numpy", "scipy", "sklearn"].every((k) => /^\d+\.\d+/.test(FIX.provenance[k])), "the reference names the versions it was computed with");

const near = (a, b, tol = 1e-9) => (a === null || b === null || a === undefined || b === undefined ? (a ?? null) === (b ?? null) : Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)));
const same = (a, b, tol) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => (Array.isArray(v) ? same(v, b[i], tol) : near(v, b[i], tol)));
const input = (w) => ({ days: w.days, closes: w.closes, breaks: w.breaks, hist: w.hist });
const medianOf = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };

function battery(M) {
  const bad = [];
  ruled = 0;
  const rule = (name, pass) => { ruled++; if (pass !== true) bad.push(name); };
  const read = {};
  for (const [key, w] of Object.entries(FIX.worlds)) {
    const e = w.expect, q = M.analogue(input(w));
    read[key] = q;
    rule(`${key}: the status and the count of sessions that could be matched`, q.status === e.status && q.eligible === e.eligible);
    if (!e.measures) continue;
    rule(`${key}: the measures used and the ones left out`, q.measures.join() === e.measures.join() && q.left.join() === e.left.join() && near(q.typical, e.typical));
    if (!e.fan) continue;
    rule(`${key}: today's state, raw and scaled, equals numpy's`, same(q.today.state, e.state) && same(q.today.scaled, e.scaled) && same(q.today.path, e.path));
    rule(`${key}: the shrinkage equals scikit-learn's Ledoit and Wolf`, near(q.shrink, e.shrink));
    rule(`${key}: the sessions matched against run from the same first day to the same last day`, q.from === e.from && q.to === e.to);
    rule(`${key}: the cases are the same sessions`, q.cases.map((c) => c.day).join() === e.cases.map((c) => c.day).join());
    rule(`${key}: each case's nearness, state and what followed`, q.cases.length === e.cases.length && q.cases.every((c, k) => near(c.weight, e.cases[k].weight, 1e-8) && same(c.state, e.cases[k].state) && same(c.ahead, e.cases[k].ahead) && same(c.change, e.cases[k].change)));
    rule(`${key}: the nearest session's distance is scipy's Mahalanobis distance`, near(q.nearest, Math.min(...e.far), 1e-8));
    rule(`${key}: the fan of every session's path is numpy's quantiles`, same(q.fan, e.fan) && same(q.usual, e.usual));
    rule(`${key}: how many separate cases they are worth`, same(q.worth, e.worth, 1e-8));
    if (e.status !== "ok") { rule(`${key}: no test is made and nothing is claimed`, q.p === undefined && q.finding === undefined); continue; }
    rule(`${key}: how often each horizon beat an ordinary session`, same(q.beat, e.beat, 1e-8));
    rule(`${key}: the permutation p, the p of each horizon and the band chance alone fills`, near(q.p, e.p) && same(q.each, e.each) && same(q.z, e.z, 1e-7) && same(q.band, e.band, 1e-8));
    rule(`${key}: the middle path of the cases`, same(q.middle, e.middle));
    rule(`${key}: the finding`, JSON.stringify(q.finding) === JSON.stringify(e.finding));
    rule(`${key}: a difference is claimed exactly when a horizon leaves its band`, (q.finding !== null) === q.beat.some((v, j) => v < q.band[j][0] || v > q.band[j][1]));
  }

  const w = FIX.worlds.followed, n = w.days.length;
  const early = M.analogue(input(w), { at: n - 21 });
  const cutShort = (v) => v.slice(0, n - 20);
  const alone = M.analogue({ days: cutShort(w.days), closes: cutShort(w.closes), breaks: [], hist: Object.fromEntries(Object.entries(w.hist).map(([k, v]) => [k, v.slice(0, n - 19)])) });
  const later = { ...input(w), closes: w.closes.map((c, i) => (i > n - 21 ? c * (1.5 + 0.02 * i) : c)), hist: { ...w.hist, g: w.hist.g.map((v, i) => (i > n - 20 ? -9e7 : v)), np: w.hist.np.map((v, i) => (i > n - 20 ? 8e8 : v)) } };
  rule("NOTHING AFTER THE MATCHED SESSION IS READ: a run at an earlier day equals a run on a record that ends there, whatever came later", early.status === "ok" && JSON.stringify(early) === JSON.stringify(alone) && JSON.stringify(M.analogue(later, { at: n - 21 })) === JSON.stringify(early));
  const full = M.statesOf(M.seriesOf(input(w))), part = M.statesOf(M.seriesOf({ ...input(w), days: w.days.slice(0, 150), closes: w.closes.slice(0, 150) }));
  rule("A SESSION'S STATE IS WHAT WAS KNOWN AT ITS OWN CLOSE: the first 150 sessions read the same with or without the rest", part.X.every((c, j) => c.every((v, i) => v === full.X[j][i])) && part.day.every((v, i) => v === full.day[i]));

  for (const key of ["own", "young", "followed", "split"]) {
    const q = read[key], days = FIX.worlds[key].days, last = days.length - 1;
    if (!q.cases || !q.cases.length) { rule(`${key}: cases to read`, false); continue; }
    rule(`${key}: today is not one of its own cases and every case had ten sessions to follow`, q.cases.every((c) => c.i + 10 <= last && c.day !== q.today.day));
    rule(`${key}: no two cases are within five sessions of each other`, q.cases.every((c, k) => !k || c.i - q.cases[k - 1].i >= 6));
    rule(`${key}: at most twenty cases, each nearer than two ordinary sessions are to each other`, q.cases.length <= 20 && q.cases.every((c) => c.far < 1 && c.weight > 0));
    rule(`${key}: they are worth no more than their number`, q.worth.every((v, j) => v <= q.cases.length + 1e-9 && (!j || v <= q.worth[j - 1] + 1e-9)));
  }
  const b = FIX.worlds.split.breaks[0], bi = FIX.worlds.split.days.indexOf(b);
  rule("NO CASE READS ACROSS A SPLIT", read.split.cases && read.split.cases.every((c) => c.i > bi + 60));
  rule("THE SAME PAGE GIVES THE SAME ANSWER EVERY TIME", JSON.stringify(M.analogue(input(w))) === JSON.stringify(read.followed));
  const shuffled = { ...input(w), hist: Object.fromEntries(Object.entries(w.hist).map(([k, v]) => [k, [...v].reverse()])) };
  rule("THE HISTORY IS JOINED BY ITS DATE, NOT BY ITS PLACE IN THE LIST", JSON.stringify(M.analogue(shuffled)) === JSON.stringify(read.followed));
  const twin = { ...input(w), closes: w.closes.map((c) => c * 7) };
  const t = M.analogue(twin);
  rule("THE PRICE'S UNIT DOES NOT MATTER", t.finding && t.p === read.followed.p && same(t.beat, read.followed.beat));
  const flipped = { ...input(w), closes: w.closes.map((c) => 10000 / c) }, fl = M.analogue({ ...flipped, hist: null }), un = M.analogue({ ...input(w), hist: null });
  rule("NO FLOW HISTORY IS SAID AS ABSENT, NEVER READ AS ZERO", un.left.join() === "gamma,premium,putcall,interest" && un.today.state.slice(5).every((v) => v === null) && fl.left.length === 4);
  return bad;
}

const clean = battery(LEAF);
assert.deepEqual(clean, [], "the leaf breaks a rule: " + clean.join(" | "));
checks += ruled;

{
  const rng = makeRng("analogue:parts");
  for (let k = 0; k < 60; k++) {
    const m = 63 + Math.floor(rng.uniform() * 200), v = Array.from({ length: m }, () => (rng.uniform() < 0.1 ? null : Math.round(rng.normal() * 40) / 10));
    const got = LEAF.trailing(v, 100, 20, (s, c) => LEAF.madSorted(s, c, LEAF.medianSorted(s, c)));
    v.forEach((x, t) => {
      const past = v.slice(Math.max(0, t - 99), t + 1).filter((y) => y !== null);
      const want = x === null || past.length < 20 ? null : medianOf(past.map((y) => Math.abs(y - medianOf(past))));
      assert.ok(near(got[t], want, 1e-12), `trailing deviation at ${t}: ${got[t]} against ${want}`);
    });
  }
  ok(true, "THE TRAILING MEDIAN DEVIATION EQUALS A SORT OF EVERY WINDOW, over gaps and ties");
  for (let k = 0; k < 300; k++) {
    const m = 30 + Math.floor(rng.uniform() * 60), at = [];
    let day = 0;
    for (let i = 0; i < m; i++) { day += rng.uniform() < 0.1 ? 4 : 1; at.push(day); }
    const d2 = at.map(() => rng.uniform() * 4), bar = 2.6, picks = LEAF.pickCases(at, d2, { cases: 5, gap: 6, bar });
    const chain = (radius) => { const out = []; for (let e = 0; e < m; e++) if (d2[e] <= radius && d2[e] < bar && (!out.length || at[e] - at[out[out.length - 1]] >= 6)) out.push(e); return out; };
    const radii = d2.filter((v) => v < bar).sort((a, b) => a - b), first = radii.find((r) => chain(r).length >= 5);
    assert.deepEqual(picks, chain(first === undefined ? radii[radii.length - 1] ?? -1 : first));
  }
  ok(true, "THE CASES ARE THE FIRST TO COME WITHIN THE SMALLEST RADIUS THAT HOLDS ENOUGH OF THEM, over 300 random calendars");
  ok(LEAF.pickCases([1, 2, 3], [9, 9, 9], { bar: 2 }).length === 0, "with nothing near there are no cases");
  const A = [4, 1, 0.5, 1, 3, 0.2, 0.5, 0.2, 2], G = LEAF.cholesky(A, 3);
  const back = Array.from({ length: 9 }, (_, i) => { let v = 0; for (let k = 0; k < 3; k++) v += G[Math.floor(i / 3) * 3 + k] * G[(i % 3) * 3 + k]; return v; });
  ok(same(back, A, 1e-12) && LEAF.cholesky([1, 2, 2, 1], 2) === null, "the factor multiplies back to the matrix, and a matrix that is not a covariance has none");
  ok(near(LEAF.squaredDistance(LEAF.cholesky([4, 0, 0, 9], 2), 2, [2, 3], [0, 0]), 2), "two units of two and three of three are one deviation each: a squared distance of 2");
  ok(near(LEAF.worthOf([0, 5], [1, 1], 10), 4 / 3) && near(LEAF.worthOf([0, 5], [1, 1], 5), 2) && near(LEAF.worthOf([0, 100, 200], [1, 0.5, 0.5], 10), 4 / 1.5), "worth by hand: half-shared windows, separate windows, unequal weights");
  ok(LEAF.weightedMedian([3, 1, 2], [1, 1, 1]) === 2 && LEAF.weightedMedian([1, 2], [1, 1]) === 1.5 && LEAF.weightedMedian([1, 2, 3], [5, 1, 1]) === 1, "the weighted middle by hand");
  ok(same(Array.from(LEAF.centredRanks([5, 1, 1, 9])), [0.125, -0.25, -0.25, 0.375]), "ranks are centred and ties share their middle");
}

const nulls = NULL_WORLDS.map((kind) => [kind, flagRate(LEAF.analogue, kind, 1000)]);
for (const [kind, r] of nulls) ok(r.rate <= 0.07 && r.rate >= 0.02, `NULL WORLD ${kind}: AT MOST 7% OF NAMES ARE FLAGGED (${(100 * r.rate).toFixed(1)}% of ${r.read})`);
const bare = flagRate(LEAF.analogue, "ordinary", 600, { flows: false }), young = flagRate(LEAF.analogue, "regimes", 600, { n: 185 });
ok(bare.rate <= 0.07 && young.rate <= 0.07, `the same with prices alone (${(100 * bare.rate).toFixed(1)}%) and on a short history (${(100 * young.rate).toFixed(1)}%)`);
const pooled = [...nulls.map((r) => r[1]), bare, young], all = pooled.reduce((a, r) => a + r.flagged, 0) / pooled.reduce((a, r) => a + r.read, 0);
ok(all <= 0.06, `over the five null worlds together ${(100 * all).toFixed(2)}% are flagged`);
const up = flagRate(LEAF.analogue, "planted", 400, { drift: 1.4 }), down = flagRate(LEAF.analogue, "planted", 400, { drift: -1.4 });
ok(up.rate > 0.5 && up.up / up.flagged > 0.97, `PLANTED WORLD: MOST NAMES ARE FLAGGED AND THE RIGHT WAY (${(100 * up.rate).toFixed(0)}% of ${up.read}, ${up.up} of ${up.flagged} up)`);
ok(down.rate > 0.5 && down.up / down.flagged < 0.03, `most of a falling one too (${(100 * down.rate).toFixed(0)}% of ${down.read})`);

const NEAREST = `  const taken = at.map((_, e) => e).filter((e) => d2[e] < bar).sort((x, y) => d2[x] - d2[y]);
  for (const e of taken) if (out.length < cases && out.every((o) => Math.abs(at[o] - at[e]) >= gap)) out.push(e);
  return out.sort((x, y) => x - y);
}

export function centredRanks`;
const PLANTS = [
  ["the typical day is read from the whole year, later sessions included", [["const day = trailing(r, YEAR, WARM, typicalOf);", "const whole = Float64Array.from(r.filter(fin)).sort(), day = r.map((v, i) => (v === null || i < WARM ? null : typicalOf(whole, whole.length)));"]]],
  ["gamma's place is read from the whole year", [["X[5] = trailing(S.g, YEAR, WARM_FLOW, placeOf);", "X[5] = S.g.map((v) => { const s = Float64Array.from(S.g.filter(fin)).sort(); return v === null ? null : placeOf(s, s.length, v); });"]]],
  ["premium is sized by the whole year", [["size[i] === null ? null : v / size[i]", "size[n - 1] === null ? null : v / size[n - 1]"]]],
  ["the nearest of each cluster is taken, which reads the days after it", [["  thin(radii[a], out);\n  return out;\n}\n\nexport function centredRanks", NEAREST]]],
  ["cases may stand side by side", [["at[e] - last >= gap", "at[e] - last >= 1"]]],
  ["cases stand five apart, not more", [["GAP: 6,", "GAP: 5,"]]],
  ["today's own run is counted among what followed", [["i + HMAX <= T && S.run[i + HMAX] >= HMAX", "i < T"], ["(S.L[i + k] - S.L[i]) / day[i]", "(S.L[Math.min(T, i + k)] - S.L[i]) / day[i]"], ["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => (S.L[Math.min(T, i + h)] - S.L[i]) / day[i])"]]],
  ["the last ten sessions are matched on half a window", [["i + HMAX <= T && S.run[i + HMAX] >= HMAX", "i + 5 <= T"], ["(S.L[i + k] - S.L[i]) / day[i]", "(S.L[Math.min(T, i + k)] - S.L[i]) / day[i]"], ["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => (S.L[Math.min(T, i + h)] - S.L[i]) / day[i])"]]],
  ["the test looks one way only", [["Math.max(top[q], Math.abs(D[q * J + j] - mean[j]) / sd[j])", "Math.max(top[q], (D[q * J + j] - mean[j]) / sd[j])"]]],
  ["the best of three horizons is judged as if it were the only one", [["const p = share(top[0])", "const lone = (j) => { let c = 0; for (let q = 0; q < N; q++) if (Math.abs(D[q * J + j] - mean[j]) / sd[j] >= Math.abs(z[j]) - 1e-12) c++; return c / N; }, p = Math.min(...z.map((_, j) => lone(j)))"]]],
  ["single sessions are shuffled instead of blocks", [["Math.max(2, Math.round(m / block))", "m"]]],
  ["the seed is the clock", [["u = mulberry32(seed)", "u = mulberry32(seed + Math.floor(performance.now() * 1000))"]]],
  ["the observed answer is left out of its own share", [["return c / N; };", "return (c - 1) / (N - 1); };"]]],
  ["distance ignores how the measures move together", [["i === j ? shrink * m : 0", "0"], ["(1 - shrink) * S[i * p + j] +", "(i === j ? S[i * p + j] : 0) +"]]],
  ["the covariance is not shrunk", [["shrink = d2 > 0 ? b2 / d2 : 0;", "shrink = 0;"]]],
  ["the shrinkage target is the unit matrix", [["shrink * m : 0", "shrink : 0"]]],
  ["the history is joined by its place in the list", [["const j = at.get(d), x", "const j = days.indexOf(d) + 1, x"]]],
  ["a split is read as a move", [[" && !cut.has(days[i - 1]) && !cut.has(days[i])", ""]]],
  ["every case weighs the same", [["w = picks.map((e) => 1 - d2[e] / (2 * p))", "w = picks.map(() => 1)"]]],
  ["the count is printed as if windows never shared a day", [["Math.max(0, 1 - Math.abs(at[i] - at[j]) / h)", "(i === j ? 1 : 0)"]]],
  ["a measure has no limit", [["Math.max(-A.CLIP, Math.min(A.CLIP, (x - m) / s))", "(x - m) / s"]]],
  ["the middle and the spread are the mean's", [["m = v.length ? medianSorted(v, v.length) : null;", "m = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;"]]],
  ["what followed is counted in raw returns", [["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => S.L[i + h] - S.L[i])"]]],
  ["the high is the high of the whole record", [["for (let k = i - HIGH + 1; k < i; k++)", "for (let k = 0; k < i; k++)"]]],
  ["volatility divides by the count, not one less", [["q / (MONTH - 1)", "q / MONTH"]]],
  ["a missing history reads as zero", [["return fin(x) ? x : null; });", "return fin(x) ? x : 0; });"]]],
  ["a session far from every other still gets cases", [["{ bar: 2 * p }", "{}"], ["1 - d2[e] / (2 * p)", "1 / (1 + d2[e])"]]],
  ["two near sessions are enough to answer", [["MIN_WORTH: 5,", "MIN_WORTH: 1,"]]],
  ["thirty sessions are enough history", [["MIN_SESSIONS: 100,", "MIN_SESSIONS: 30,"]]],
  ["the level is ten in a hundred", [["LEVEL: 0.05,", "LEVEL: 0.1,"]]],
  ["what followed is measured against zero, not against an ordinary session", [["blockTest(Y.map(centredRanks), picks", "blockTest(Y.map((y) => y.map((v) => Math.sign(v) / 2)), picks"]]],
  ["the outcome starts on the matched day itself", [["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => (S.L[i + h] - S.L[i - 1]) / day[i])"]]],
  ["the direction is dropped", [["up: test.z[best] > 0", "up: true"]]],
];
for (const [name, transforms] of PLANTS) {
  const M = await loadMutated(PATH, transforms);
  let bad;
  try { bad = battery(M); } catch (error) { bad = ["throws " + error.message]; }
  assert.ok(bad.length > 0, `PLANTED BUILD NOT CAUGHT: ${name}`);
  planted++;
}
const convicted = [];
for (const [name, transforms, floor] of [[PLANTS[3][0], PLANTS[3][1], 0.08], [PLANTS[9][0], PLANTS[9][1], 0.08]]) {
  const M = await loadMutated(PATH, transforms), r = flagRate(M.analogue, "ordinary", 800);
  convicted.push(`${name}: ${(100 * r.rate).toFixed(1)}%`);
  ok(r.rate > floor, `THE NULL WORLD CONVICTS IT TOO: ${name} (${(100 * r.rate).toFixed(1)}% flagged)`);
}
const q = LEAF.analogue(sessionsWorld("ordinary", 5));
ok(q.status === "ok" && q.cases.length > 5, "a world's name reads");

console.log(nulls.map(([k, r]) => `${k} ${(100 * r.rate).toFixed(2)}% of ${r.read} (${r.cases.toFixed(1)} cases worth ${r.worth.toFixed(1)}, ${r.apart} with no close match)`).join("; "));
console.log(`prices alone ${(100 * bare.rate).toFixed(2)}%, short history ${(100 * young.rate).toFixed(2)}%, all null worlds ${(100 * all).toFixed(2)}%; planted ${(100 * up.rate).toFixed(1)}% up, ${(100 * down.rate).toFixed(1)}% down`);
console.log(`flagged in the null world by a wrong build: ${convicted.join("; ")}`);
console.log(`✓ flows-analogue: ${checks} assertions, ${planted} planted wrong builds caught`);
