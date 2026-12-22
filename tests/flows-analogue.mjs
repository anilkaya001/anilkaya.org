import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as LEAF from "../shared/flows-quant-analogue.js";
import { loadMutated } from "./truth/mutants.mjs";
import { makeRng } from "./truth/rng.mjs";
import { NULL_WORLDS, flagRate, leanOf, sessionsWorld, weekdayShare } from "./lib/analogue-world.mjs";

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
    if (q.status !== e.status) { read[key] = {}; continue; }
    if (!e.measures) continue;
    rule(`${key}: the measures used and the ones left out`, q.measures.join() === e.measures.join() && q.left.join() === e.left.join() && near(q.typical, e.typical));
    if (!e.fan) continue;
    rule(`${key}: today's state, raw and scaled, equals numpy's`, same(q.today.state, e.state) && same(q.today.scaled, e.scaled) && same(q.today.path, e.path));
    rule(`${key}: HOW FAR EACH OF TODAY'S MEASURES STANDS FROM THE YEAR is said without the limit the distance is held to`, same(q.today.off, e.off) && q.today.off.every((v, j) => v === null ? q.today.scaled[j] === null : near(q.today.scaled[j], Math.max(-4, Math.min(4, v)))));
    rule(`${key}: the shrinkage equals scikit-learn's Ledoit and Wolf`, near(q.shrink, e.shrink));
    rule(`${key}: the sessions matched against run from the same first day to the same last day`, q.from === e.from && q.to === e.to);
    rule(`${key}: the cases are the same sessions`, q.cases.map((c) => c.day).join() === e.cases.map((c) => c.day).join());
    rule(`${key}: each case's nearness, state and what followed`, q.cases.length === e.cases.length && q.cases.every((c, k) => near(c.weight, e.cases[k].weight, 1e-8) && same(c.state, e.cases[k].state) && same(c.ahead, e.cases[k].ahead) && same(c.change, e.cases[k].change)));
    rule(`${key}: THE THREE NEAREST SESSIONS ARE THE NEAREST OF ALL BY SCIPY'S MAHALANOBIS DISTANCE, and each says whether it was counted and, if not, whether it stood beside a counted one or too far`, near(q.near[0].far, Math.min(...e.far), 1e-8) && q.near.length === 3 && q.near.every((c, k) => c.day === e.near[k].day && near(c.far, e.near[k].far, 1e-8) && c.counted === e.near[k].counted && c.why === e.near[k].why && same(c.change, e.near[k].change)));
    rule(`${key}: what followed every session of the year is numpy's, one figure a session`, same(q.year, e.year));
    rule(`${key}: the fan of every session's path is numpy's quantiles`, same(q.fan, e.fan) && same(q.usual, e.usual));
    rule(`${key}: how many separate cases they are worth`, same(q.worth, e.worth, 1e-8));
    if (e.status !== "ok") { rule(`${key}: no test is made and nothing is claimed`, q.p === undefined && q.finding === undefined); continue; }
    rule(`${key}: how often each horizon beat an ordinary session`, same(q.beat, e.beat, 1e-8));
    rule(`${key}: every arrangement is counted once, and the p, the p of each horizon and the band chance alone fills come from all of them`, q.arrangements === e.arrangements && near(q.p, e.p) && same(q.each, e.each) && same(q.z, e.z, 1e-7) && same(q.band, e.band, 1e-8));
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
    rule(`${key}: at most twelve cases, each nearer than three quarters of the squared distance between two ordinary sessions`, q.cases.length <= 12 && q.cases.every((c) => c.far * c.far < 0.75 && c.weight > 0));
    rule(`${key}: they are worth no more than their number`, q.worth.every((v, j) => v <= q.cases.length + 1e-9 && (!j || v <= q.worth[j - 1] + 1e-9)));
  }
  const blocks = [2, 3, 4, 5, 6, 7].find((k) => [2, 6, 24, 120, 720, 5040][k - 2] === read.followed.arrangements / read.followed.eligible);
  rule("ONE NAME ALONE CAN BE NAMED ON A NIGHT OF 900: what was seen recurs once a block among the arrangements, and that share is under a tenth of one in 900", Boolean(blocks) && blocks / read.followed.arrangements <= 0.1 / 900);
  const b = FIX.worlds.split.breaks[0], bi = FIX.worlds.split.days.indexOf(b);
  rule("NO CASE READS ACROSS A SPLIT", Boolean(read.split.cases) && read.split.cases.every((c) => c.i > bi + 60));
  rule("THE SAME PAGE GIVES THE SAME ANSWER EVERY TIME", JSON.stringify(M.analogue(input(w))) === JSON.stringify(read.followed));
  const shuffled = { ...input(w), hist: Object.fromEntries(Object.entries(w.hist).map(([k, v]) => [k, [...v].reverse()])) };
  rule("THE HISTORY IS JOINED BY ITS DATE, NOT BY ITS PLACE IN THE LIST", JSON.stringify(M.analogue(shuffled)) === JSON.stringify(read.followed));
  const twin = { ...input(w), closes: w.closes.map((c) => c * 7) };
  const t = M.analogue(twin);
  rule("THE PRICE'S UNIT DOES NOT MATTER", Boolean(t.finding) && t.p === read.followed.p && same(t.beat, read.followed.beat));
  const flipped = { ...input(w), closes: w.closes.map((c) => 10000 / c) }, fl = M.analogue({ ...flipped, hist: null }), un = M.analogue({ ...input(w), hist: null });
  rule("NO FLOW HISTORY IS SAID AS ABSENT, NEVER READ AS ZERO", Boolean(un.left && un.today && fl.left) && un.left.join() === "gamma,premium,putcall" && un.today.state.slice(5).every((v) => v === null) && fl.left.length === 3);
  for (const [k, night] of FIX.nights.entries()) {
    const names = night.p.map((v, i) => ({ t: "SYA" + (100 + i), p: v, h: 5, up: i % 2 === 0 })), out = M.tonight([...names].reverse().concat([{ t: "SYB201", p: null }, { t: "SYB202" }]));
    rule(`night ${k}: THE NAMES THAT CARRY A DIFFERENCE ARE SCIPY'S BENJAMINI AND HOCHBERG SET, over every name read together`, Object.keys(out.named).sort().join() === night.reject.map((i) => "SYA" + (100 + i)).join() && night.reject.every((i) => JSON.stringify(out.named["SYA" + (100 + i)]) === JSON.stringify([5, i % 2 === 0 ? 1 : 0, night.p[i]])));
    rule(`night ${k}: how many were read, how many looked at, and how many one in twenty would have named`, out.names === night.p.length + 2 && out.read === night.p.length && out.chance === night.p.filter((v) => v <= 0.05).length);
  }
  for (const c of FIX.inside) {
    const e = c.expect, q = M.windowsInside({ days: c.days, closes: c.closes, breaks: c.breaks, reports: c.reports }, { sessions: e.sessions, move: e.move });
    rule(`${c.name}: the year's windows, the ones inside the priced move and the ones that held a report are numpy's count`, q !== null && ["windows", "separate", "inside", "held", "heldInside"].every((k) => q[k] === e[k]) && near(q.share, e.share));
  }
  const c0 = FIX.inside[0];
  rule("no window is counted without a horizon and a priced move", M.windowsInside(c0, { sessions: 0, move: 0.05 }) === null && M.windowsInside(c0, { sessions: 5, move: null }) === null && M.windowsInside(c0, { sessions: 5, move: 0 }) === null);
  rule("a record shorter than the horizon has no windows and no share, not a share of zero", (() => { const q = M.windowsInside({ days: c0.days.slice(0, 4), closes: c0.closes.slice(0, 4) }, { sessions: 5, move: 0.05 }); return q.windows === 0 && q.share === null && q.separate === 0; })());
  const week = ["2026-08-20", "2026-08-21", "2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28"], on = (e) => JSON.stringify(M.reactionsOf(week, [e]));
  rule("A REPORT MOVES THE SESSION IT CAN MOVE: before the open its own day, after the close the next session, with no stated time both, on a day without a session the next one, and it keeps its own date", on(["2026-08-24", "premarket", 0.05]) === JSON.stringify([{ on: "2026-08-24", said: "2026-08-24" }]) && on(["2026-08-24", "postmarket", 0.05]) === JSON.stringify([{ on: "2026-08-25", said: "2026-08-24" }]) && on(["2026-08-21", "postmarket", 0.05]) === JSON.stringify([{ on: "2026-08-24", said: "2026-08-21" }]) && on(["2026-08-24", "unknown", null]) === JSON.stringify([{ on: "2026-08-24", said: "2026-08-24" }, { on: "2026-08-25", said: "2026-08-24" }]) && on(["2026-08-22", "premarket", null]) === JSON.stringify([{ on: "2026-08-24", said: "2026-08-22" }]) && on(["2026-08-28", "postmarket", null]) === "[]" && on(["2026-08-19", "premarket", null]) === "[]" && M.reactionDays(week, [["2026-08-24", "postmarket", 0.05]]).join() === "2026-08-25");
  const crosses = (i, most) => { const r = M.reportAhead(week, i, [{ on: "2026-08-26", said: "2026-08-25" }], most); return r ? r.after + r.said : null; };
  rule("A CASE CROSSES A REPORT WHEN THE REPORT MOVED ONE OF THE SESSIONS THAT FOLLOWED IT, never its own", crosses(3) === "12026-08-25" && crosses(0) === "42026-08-25" && crosses(4) === null && crosses(5) === null && crosses(0, 3) === null && M.reportAhead(week, 0, null) === null);
  rule("A MEASURE IS MATCHED ON ONLY WHEN IT IS KNOWN FOR FOUR SESSIONS OF FIVE: at 81 in 100 it is used, at 66 it is left out and said", Boolean(read.most.left && read.part.left) && read.most.left.length === 0 && read.part.left.join() === "gamma,premium,putcall");
  const kept = M.sessionsOf({ panels: { context: { candles: [["2026-08-20", 1, 2, 1, 10, 5], ["2026-08-21", 1, 2, 1, null, 5], ["2026-08-24", 1, 2, 1, 11, 5], ["2026-08-25", 1, 2, 1, 0, 5], "none"], breaks: [{ date: "2026-08-24" }, null] } } });
  rule("A SESSION WITH NO CLOSE KEEPS ITS PLACE AND ITS CLOSE IS ABSENT, not dropped, so no move is read across it", kept.days.join() === "2026-08-20,2026-08-21,2026-08-24,2026-08-25" && JSON.stringify(kept.closes) === "[10,null,11,null]" && kept.breaks.join() === "2026-08-24" && kept.hist === null);
  const lost = FIX.worlds.gap.closes.indexOf(null);
  rule("NO CASE READS ACROSS A MISSING CLOSE, before it or after it", lost > 0 && Boolean(read.gap.cases) && read.gap.cases.length > 0 && read.gap.cases.every((c) => c.i + 10 < lost || c.i > lost + 60) && read.gap.near.every((c) => c.i + 10 < lost || c.i > lost + 60));
  rule("THE OPEN INTEREST COLUMN IS NOT READ: its weekday jump cannot choose a case", JSON.stringify(M.analogue({ ...input(w), hist: { ...w.hist, oi: w.hist.days.map((_, i) => (i % 5 ? 1e6 : 2e6)) } })) === JSON.stringify(read.followed));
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

const nulls = NULL_WORLDS.map((kind) => [kind, flagRate(LEAF.analogue, kind, 800)]);
for (const [kind, r] of nulls) ok(r.rate <= 0.07 && r.rate >= 0.02, `NULL WORLD ${kind}: AT MOST 7% OF NAMES ARE FLAGGED (${(100 * r.rate).toFixed(1)}% of ${r.read})`);
const bare = flagRate(LEAF.analogue, "ordinary", 500, { flows: false }), young = flagRate(LEAF.analogue, "regimes", 500, { n: 185 }), calm = flagRate(LEAF.analogue, "planted", 500, { drift: 0 });
ok(bare.rate <= 0.08 && young.rate <= 0.08 && calm.rate <= 0.08, `the same with prices alone (${(100 * bare.rate).toFixed(1)}%), on a short history (${(100 * young.rate).toFixed(1)}%) and after a shock that nothing follows (${(100 * calm.rate).toFixed(1)}%)`);
const pooled = [...nulls.map((r) => r[1]), bare, young, calm], all = pooled.reduce((a, r) => a + r.flagged, 0) / pooled.reduce((a, r) => a + r.read, 0);
ok(all <= 0.06, `over the six null worlds together ${(100 * all).toFixed(2)}% are flagged`);
const WORLD = 800;
const rows = [0.2, 0.6, 1.4].map((d) => { const up = flagRate(LEAF.analogue, "planted", 400, { drift: d }), down = flagRate(LEAF.analogue, "planted", 400, { drift: -d }); return { d, up, down, rate: (up.flagged + down.flagged) / (up.read + down.read), among: (up.among + down.among) / (up.read + down.read) }; });
ok(rows[0].rate < 0.1 && rows[1].rate > 0.12 && rows[1].rate < 0.26 && rows[2].rate > 0.36 && rows[2].rate < 0.56, `THE POWER THE PAGE STATES: a drift of 0.2, 0.6 and 1.4 typical days on each of the five days after is found in ${rows.map((r) => (100 * r.rate).toFixed(0)).join(", ")} names of 100 by themselves`);
ok(rows[2].among > 0 && rows[2].among < 0.05, `ONE NAME ALONE CAN STILL BE NAMED AMONG ${WORLD}: the largest drift in ${(100 * rows[2].among).toFixed(1)} of 100`);
ok(rows[2].up.up / rows[2].up.flagged > 0.97 && rows[2].down.up / rows[2].down.flagged < 0.03, `and the right way: ${rows[2].up.up} of ${rows[2].up.flagged} up, ${rows[2].down.flagged - rows[2].down.up} of ${rows[2].down.flagged} down`);
const LEAN = 150, leans = (q) => q.high.weaker > q.high.stronger && q.low.stronger > q.low.weaker && q.high.weaker + q.high.stronger <= 0.08 * q.high.read && q.low.weaker + q.low.stronger <= 0.08 * q.low.read && q.high.ten > 0.465 && q.high.ten < 0.49 && q.low.ten > 0.5 && q.low.ten < 0.535;
const lean = leanOf(LEAF.analogue, LEAN), told = (q) => `at a 63-session high ${q.high.weaker} of ${q.high.read} are called weaker and ${q.high.stronger} stronger, ten sessions on the nearest beat an ordinary one ${(100 * q.high.ten).toFixed(1)}% of the time; at a low ${q.low.weaker} and ${q.low.stronger}, ${(100 * q.low.ten).toFixed(1)}%`;
ok(leans(lean), `THE INFORMATION TEXT'S WARNING IS TRUE, AND NO LARGER THAN MEASURED: in null worlds the false findings lean against the last month's trend: ${told(lean)}`);
const monday = weekdayShare(LEAF.analogue, 200);
ok(monday.today === 1 && monday.share < 0.27, `TODAY'S WEEKDAY DOES NOT CHOOSE THE CASES: matched on a Monday, ${(100 * monday.share).toFixed(0)}% of ${monday.cases} cases are Mondays, where a fifth would be chance`);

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
  ["today's own run is counted among what followed", [["i + HMAX <= T && S.run[i + HMAX] >= HMAX", "i < T"], ["out.push((S.L[i + k] - S.L[i]) / day[i])", "out.push((S.L[Math.min(T, i + k)] - S.L[i]) / day[i])"], ["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => (S.L[Math.min(T, i + h)] - S.L[i]) / day[i])"]]],
  ["the last ten sessions are matched on half a window", [["i + HMAX <= T && S.run[i + HMAX] >= HMAX", "i + 5 <= T"], ["out.push((S.L[i + k] - S.L[i]) / day[i])", "out.push((S.L[Math.min(T, i + k)] - S.L[i]) / day[i])"], ["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => (S.L[Math.min(T, i + h)] - S.L[i]) / day[i])"]]],
  ["the test looks one way only", [["const z = Math.abs(v[q] - c) / s;", "const z = (v[q] - c) / s;"]]],
  ["the best of three horizons is judged as if it were the only one", [["const p = share(top[0])", "const lone = (j) => { let c = 0; for (let q = 0; q < N; q++) if (Math.abs(D[j][q] - mean[j]) / sd[j] >= Math.abs(z[j]) - 1e-12) c++; return c / N; }, p = Math.min(...z.map((_, j) => lone(j)))"]]],
  ["the blocks are so long that no count can name one name on a night of 900", [["BLOCK: 30,", "BLOCK: 36,"]]],
  ["the arrangements are a sample, not all of them", [["all = orders(nb),", "all = orders(nb).filter((_, i) => i % 3 === 0),"]]],
  ["the order the blocks are laid in never changes", [["all = orders(nb),", "all = orders(nb).slice(0, 1),"]]],
  ["the bar is as wide as two ordinary sessions", [["BAR: 0.75,", "BAR: 1,"]]],
  ["twenty cases are asked for", [["CASES: 12,", "CASES: 20,"]]],
  ["the nearest named are the nearest that were counted", [[".slice(0, A.NEAR).map((e) => { const counted", ".filter((e) => picks.includes(e)).slice(0, A.NEAR).map((e) => { const counted"]]],
  ["every session named as near is said to be counted", [["const counted = picks.includes(e);", "const counted = true;"]]],
  ["a session left out for standing beside another is said to be too far", [["d2[e] < bar && beside(e) ? \"beside\" : \"far\"", "\"far\""]]],
  ["a session too far to count is said to stand beside another", [["d2[e] < bar && beside(e) ? \"beside\" : \"far\"", "\"beside\""]]],
  ["a report after the close moves its own day", [["if (!late) out.set(days[i], e[0]);", "out.set(days[i], e[0]);"], ["if (!early && next < days.length)", "if (!late && !early && next < days.length)"]]],
  ["a case crosses the report of its own day", [["for (let k = 1; k <= most && i + k < days.length; k++)", "for (let k = 0; k <= most && i + k < days.length; k++)"]]],
  ["a report keeps the day it moved, not its own date", [["out.set(days[next], e[0])", "out.set(days[next], days[next])"]]],
  ["one block lands a session late when the year is laid out again", [["R[j][start + x - cut[b]]", "R[j][(start + x - cut[b] + (b === 2 ? 1 : 0)) % m]"]]],
  ["the edge of chance is read one place too low", [["edge = nth(top, N - 1 - Math.floor(ANALOGUE.LEVEL * N))", "edge = nth(top, N - 1 - Math.floor(2 * ANALOGUE.LEVEL * N))"]]],
  ["a name is named by its own five in a hundred", [["named = read.filter((_, i) => bh.reject[i] === true)", "named = read.filter((r) => r.p <= ANALOGUE.LEVEL)"]]],
  ["the names are held together at one in five", [["FDR: 0.1,", "FDR: 0.2,"]]],
  ["the name is read off the wrong place in the list", [["named = read.filter((_, i) => bh.reject[i] === true)", "named = read.filter((_, i) => bh.reject[read.length - 1 - i] === true)"]]],
  ["a window across a split is counted", [["|| cut.has(days[k])) whole = false", ") whole = false"], ["let whole = !cut.has(days[i])", "let whole = true"]]],
  ["a window that starts on its report counts it", [["if (k > i && told.has(days[k])) report = true;", "if (told.has(days[k])) report = true;"]]],
  ["only rises are asked to stay inside", [["const within = Math.abs(w.move) <= move;", "const within = w.move <= move;"]]],
  ["overlapping windows are said to be separate", [["if (w.at - sessions >= free) { out.separate++; free = w.at; }", "out.separate++;"]]],
  ["the separate windows are the count over the length, which loses the last of them", [["  out.share = out.inside / out.windows;", "  out.share = out.inside / out.windows;\n  out.separate = Math.max(1, Math.floor(out.windows / sessions));"]]],
  ["separate windows are said to share a day", [["if (w.at - sessions >= free)", "if (w.at - sessions > free)"]]],
  ["today is said to stand no further from the year than the limit", [["return k < 0 ? null : (X[j][T] - scale[k][0]) / scale[k][1]; }", "return k < 0 ? null : cols[k][T]; }"]]],
  ["the window is a session short", [["move: closes[i + sessions] / closes[i] - 1", "move: closes[i + sessions - 1] / closes[i] - 1"]]],
  ["the observed answer is left out of its own share", [["return c / N; };", "return (c - 1) / (N - 1); };"]]],
  ["distance ignores how the measures move together", [["i === j ? shrink * m : 0", "0"], ["(1 - shrink) * S[i * p + j] +", "(i === j ? S[i * p + j] : 0) +"]]],
  ["the covariance is not shrunk", [["shrink = d2 > 0 ? b2 / d2 : 0;", "shrink = 0;"]]],
  ["the shrinkage target is the unit matrix", [["shrink * m : 0", "shrink : 0"]]],
  ["the history is joined by its place in the list", [["const j = at.get(d), x = j === undefined || !hist[key]", "const j = days.indexOf(d) + 1, x = !hist || !hist[key]"]]],
  ["a split is read as a move", [[" && !cut.has(days[i - 1]) && !cut.has(days[i])", ""]]],
  ["every case weighs the same", [["w = picks.map((e) => 1 - d2[e] / bar)", "w = picks.map(() => 1)"]]],
  ["the count is printed as if windows never shared a day", [["Math.max(0, 1 - Math.abs(at[i] - at[j]) / h)", "(i === j ? 1 : 0)"]]],
  ["a measure has no limit", [["Math.max(-A.CLIP, Math.min(A.CLIP, (x - m) / s))", "(x - m) / s"]]],
  ["the middle and the spread are the mean's", [["m = v.length ? medianSorted(v, v.length) : null;", "m = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;"]]],
  ["what followed is counted in raw returns", [["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => S.L[i + h] - S.L[i])"]]],
  ["the high is the high of the whole record", [["for (let k = i - HIGH + 1; k < i; k++)", "for (let k = 0; k < i; k++)"]]],
  ["volatility divides by the count, not one less", [["q / (MONTH - 1)", "q / MONTH"]]],
  ["a measure known for two sessions of three is matched on", [["MIN_SHARE: 0.8,", "MIN_SHARE: 0.5,"]]],
  ["a measure known for four sessions of five is left out", [["MIN_SHARE: 0.8,", "MIN_SHARE: 0.9,"]]],
  ["a missing close is bridged from the one before it", [["const a = closes[i - 1], b = closes[i];", "const a = closes[i - 1] ?? closes[i - 2], b = closes[i];"]]],
  ["a session with no close is dropped from the record", [["Array.isArray(k) && isDay(k[0])) : [];", "Array.isArray(k) && isDay(k[0]) && fin(k[4]) && k[4] > 0) : [];"]]],
  ["a missing history reads as zero", [["return fin(x) ? x : null; });", "return fin(x) ? x : 0; });"]]],
  ["a session far from every other still gets cases", [["pickCases(el, d2, { bar })", "pickCases(el, d2, {})"], ["1 - d2[e] / bar", "1 / (1 + d2[e])"]]],
  ["two near sessions are enough to answer", [["MIN_WORTH: 5,", "MIN_WORTH: 1,"]]],
  ["thirty sessions are enough history", [["MIN_SESSIONS: 100,", "MIN_SESSIONS: 30,"]]],
  ["the level is ten in a hundred", [["LEVEL: 0.05,", "LEVEL: 0.1,"]]],
  ["what followed is measured against zero, not against an ordinary session", [["blockTest(Y.map(centredRanks), picks", "blockTest(Y.map((y) => y.map((v) => Math.sign(v) / 2)), picks"]]],
  ["the outcome starts on the matched day itself", [["Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])", "Float64Array.from(el, (i) => (S.L[i + h] - S.L[i - 1]) / day[i])"]]],
  ["the direction is dropped", [["up: test.z[best] > 0", "up: true"]]],
];
const crashed = [];
for (const [name, transforms] of PLANTS) {
  const M = await loadMutated(PATH, transforms);
  let bad;
  try { bad = battery(M); } catch (error) { bad = ["throws " + error.message]; crashed.push(name + " (" + error.message + ")"); }
  assert.ok(bad.length > 0, `PLANTED BUILD NOT CAUGHT: ${name}`);
  planted++;
}
ok(crashed.length === 0, `EVERY PLANTED BUILD FAILS A RULE, NONE BY CRASHING: ${crashed.join("; ")}`);
const convicted = [];
{
  const M = await loadMutated(PATH, PLANTS.find((x) => x[0].startsWith("the blocks are so long"))[1]), r = flagRate(M.analogue, "planted", 300, { drift: 1.4 });
  convicted.push(`blocks of 36: ${(100 * r.among / r.read).toFixed(1)}% named among ${WORLD}`);
  ok(r.among === 0, `THE POWER ROW CONVICTS THE LONGER BLOCKS: ${(100 * r.among / r.read).toFixed(1)}% could be named among ${WORLD}`);
}
{
  const M = await loadMutated(PATH, [
    ['"gamma", "premium", "putcall"]', '"gamma", "premium", "putcall", "interest"]'],
    ["    g: col(\"g\"), np: col(\"np\"),", "    g: col(\"g\"), np: col(\"np\"), oi: col(\"oi\"),"],
    ["  return { day, X };", "  X[8] = trailing(S.oi.map((v, i) => (i && v > 0 && S.oi[i - 1] > 0 ? Math.log(v / S.oi[i - 1]) : null)), YEAR, WARM_FLOW, unusualOf);\n  return { day, X };"],
  ]), r = weekdayShare(M.analogue, 200);
  convicted.push(`open interest put back: ${(100 * r.share).toFixed(0)}% Mondays`);
  ok(r.share > 0.4, `THE WEEKDAY RULE CONVICTS THE MEASURE THAT WAS DROPPED: with open interest back, ${(100 * r.share).toFixed(0)}% of a Monday's cases are Mondays`);
}
for (const [name, floor] of [["the nearest of each cluster is taken, which reads the days after it", 0.07], ["the best of three horizons is judged as if it were the only one", 0.08]]) {
  const transforms = PLANTS.find((x) => x[0] === name)[1];
  const M = await loadMutated(PATH, transforms), r = flagRate(M.analogue, "ordinary", 800);
  convicted.push(`${name}: ${(100 * r.rate).toFixed(1)}%`);
  ok(r.rate > floor, `THE NULL WORLD CONVICTS IT TOO: ${name} (${(100 * r.rate).toFixed(1)}% flagged)`);
}
{
  const M = await loadMutated(PATH, PLANTS.find((x) => x[0] === "the direction is dropped")[1]), r = leanOf(M.analogue, 40);
  convicted.push(`the direction dropped: ${r.high.stronger} of ${r.high.read} stronger at a high`);
  ok(!leans(r), `THE LEAN CONVICTS A FINDING THAT DROPS ITS DIRECTION: ${told(r)}`);
}
const q = LEAF.analogue(sessionsWorld("ordinary", 5));
ok(q.status === "ok" && q.cases.length > 5, "a world's name reads");

console.log(nulls.map(([k, r]) => `${k} ${(100 * r.rate).toFixed(2)}% of ${r.read} (${r.cases.toFixed(1)} cases worth ${r.worth.toFixed(1)}, ${r.apart} with no close match)`).join("; "));
console.log(`prices alone ${(100 * bare.rate).toFixed(2)}%, short history ${(100 * young.rate).toFixed(2)}%, a shock nothing follows ${(100 * calm.rate).toFixed(2)}%, all null worlds ${(100 * all).toFixed(2)}%; ${rows.map((r) => `drift ${r.d}: ${(100 * r.up.rate).toFixed(1)}% up, ${(100 * r.down.rate).toFixed(1)}% down, ${(100 * r.among).toFixed(1)}% alone among ${WORLD}`).join("; ")}`);
console.log(told(lean));
console.log(`flagged in the null world by a wrong build: ${convicted.join("; ")}`);
console.log(`✓ flows-analogue: ${checks} assertions, ${planted} planted wrong builds caught`);
