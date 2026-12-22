import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as LEAF from "../shared/flows-attrib.js";
import { marketResidual } from "../shared/flows-relations.js";
import { loadMutated } from "./truth/mutants.mjs";
import { makeRng } from "./truth/rng.mjs";

const PATH = "shared/flows-attrib.js";
const FIX = JSON.parse(readFileSync(new URL("./fixtures-attrib.json", import.meta.url), "utf8"));
let checks = 0, planted = 0, ruled = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

ok(FIX.provenance.sha256 === createHash("sha256").update(readFileSync(new URL("./gen-attrib-fixtures.py", import.meta.url))).digest("hex"), "THE FIXTURE CAME FROM THE COMMITTED GENERATOR: run it again after a change");
ok(/^\d+\.\d+/.test(FIX.provenance.numpy), "the reference names the version it was computed with");

const near = (a, b, tol = 1e-9) => ((a ?? null) === null || (b ?? null) === null ? (a ?? null) === (b ?? null) : Math.abs(a - b) <= tol);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const bars = (closes) => closes.map((c, i) => ({ d: FIX.days[i], c }));
const reacts = (t, j) => (FIX.reacts[j] || []).includes(t);
const input = () => ({
  payload: FIX.payload, market: { t: "SPY", bars: bars(FIX.market), breaks: [] }, reacts,
  names: FIX.names.map((x) => ({ t: x.t, industry: x.industry, bars: bars(x.closes), breaks: x.breaks })),
  funds: FIX.funds.map((x) => ({ t: x.t, set: x.set, holds: x.holds, bars: bars(x.closes), breaks: x.breaks })),
});
const mapOf = (o) => (t) => (Object.hasOwn(o, t) ? o[t] : null);
const over = (v, n) => (v === null ? null : v / n);

function battery(M) {
  const bad = [];
  ruled = 0;
  const rule = (name, pass) => { ruled++; if (pass !== true) bad.push(name); };
  const split = M.buildSplit(input()), payload = { ...FIX.payload, split };
  rule("the night's block is built, and the market's last session is a whole number of basis points", split !== null && split.m === FIX.last);
  if (!split) return bad;
  rule("the year of own days is numpy's count of every day of every name, in quarters of its own typical day", same(split.yr, FIX.year) && split.yr.reduce((a, v) => a + v, 0) === FIX.payload.n.reduce((a, v) => a + v, 0));
  const views = new Map(FIX.expect.map((e) => [e.t, M.splitOf(payload, e.t)])), names = FIX.payload.t.concat(split.more.t);
  for (const e of FIX.expect) {
    const v = views.get(e.t), i = names.indexOf(e.t);
    if (!v) { rule(`${e.t}: has a view`, false); continue; }
    rule(`${e.t}: what it is split against, its name, and how many others it takes`, v.by === e.by && (v.label ?? null) === e.label && v.least === e.least && (v.named ?? null) === e.named);
    rule(`${e.t}: beta and the loading are numpy's least squares`, near(v.beta, e.beta / 100) && near(v.loading, over(e.loading, 100)));
    rule(`${e.t}: their errors allow for days of unequal size (HC3, from the matrices)`, near(v.betaSe, e.betaSe / 1000) && near(v.loadingSe, over(e.loadingSe, 1000)));
    rule(`${e.t}: how much the set moves as one`, near(v.shared, over(e.shared, 1000)));
    rule(`${e.t}: the shares of its variance add to one hundred`, near(v.share.market, e.market / 100) && near(v.share.group, e.group / 100) && near(v.share.market + v.share.group + v.share.own, 1, 1e-12));
    rule(`${e.t}: its own typical day, its days past two and three of them, and its last session`, near(v.typical, e.typical / 1e5) && split.o2[i] === e.past[0] && split.o3[i] === e.past[1] && near(v.last, over(e.last, 1e4)));
    rule(`${e.t}: the others, never itself`, v.others.map((o) => o[0]).sort().join() === [...e.others].sort().join() && !v.others.some((o) => o[0] === e.t));
    rule(`${e.t}: each other name's beta is its own, and whether it has just reported`, v.others.every((o) => near(o[1], views.get(o[0]).beta) && o[3] === reacts(o[0], 0)));
    rule(`${e.t}: the day it stands on, and whether that day is its report's`, v.day === FIX.days[FIX.days.length - 1] && near(v.market.last, FIX.last / 1e4) && v.reacted === reacts(e.t, 0));
  }
  FIX.splits.forEach((s, n) => {
    const k = n + 1, q = M.splitMove(M.splitOf(payload, s.t, { elapsed: s.elapsed }), { move: s.move, market: s.market, others: mapOf(s.moves) }), e = s.expect;
    if (!q) { rule(`split ${k}: is made`, false); return; }
    rule(`split ${k} of ${s.t}: the parts, what they are uncertain by, and whether their sign is decided`, same(q.parts.map((p) => [p.v, p.span, p.sure]), e.parts));
    rule(`split ${k}: the parts add up to the move as printed, in whole basis points`, q.move === e.move && q.market === e.market && q.parts.reduce((a, p) => a + p.v, 0) === q.move);
    rule(`split ${k}: how many were priced, who reported and was left out, and why a part is missing`, q.priced === e.priced && q.of === e.of && (q.missing ?? null) === e.missing && q.left.map((x) => x.t).sort().join() === e.left.join());
    rule(`split ${k}: the own part in its own typical days`, near(q.times, e.times, 1e-9) && near(q.loading, over(e.loading, 100)) && (q.mean ?? null) === e.mean);
    rule(`split ${k}: the last part is called own only when nothing is left unread`, q.parts[q.parts.length - 1].id === (e.missing ? "rest" : "own"));
    const hundredth = (x) => (x < 0 ? -1 : 1) * Math.floor((Math.abs(x) * 2 + 100) / 200);
    rule(`split ${k}: THE PRINTED FACTORS MULTIPLY OUT TO THE PRINTED PARTS`, q.parts[0].v === hundredth(Math.round(q.beta * 100) * q.market) + 0 && (q.loading === null || q.parts[1].v === hundredth(Math.round(q.loading * 100) * q.mean) + 0));
    rule(`split ${k}: the members' own marks are the figures the group's part was made of`, q.loading === null || q.mean === Math.sign(q.members.reduce((a, x) => a + x.beyond, 0)) * Math.floor(Math.abs(q.members.reduce((a, x) => a + x.beyond, 0)) / q.priced + 0.5) + 0);
  });
  FIX.columns.forEach((c) => {
    const q = M.ownColumns(payload, { market: c.market, change: mapOf(c.change), elapsed: c.elapsed });
    rule(`the whole column ${c.elapsed} sessions on is what each name's own split says, to the basis point`, q !== null && same(q.own, c.own) && same(q.z, c.z) && same(q.span, c.span));
    rule(`the column ${c.elapsed} sessions on names who reported`, q !== null && q.reacted.map((i) => FIX.payload.t[i]).sort().join() === FIX.reacts[c.elapsed].filter((t) => FIX.payload.t.includes(t)).sort().join());
  });
  const night = M.ownColumns(payload);
  rule("with no later day the column is the night's own session", night !== null && night.market.chg === FIX.last && night.chg.every((v, i) => v === FIX.expect[i].last));
  rule("the column carries that year, and none when the night has none", night !== null && same(night.year, FIX.year) && M.ownColumns({ ...payload, split: { ...split, yr: undefined } }).year === null);

  const v = views.get("SYA101"), others = mapOf({ SYA102: -0.02, SYA103: -0.03, SYA104: -0.3, SYA105: -0.02, SYA106: 0 });
  const calm = M.splitMove(v, { move: 0.001, market: 0.004, others }), wild = M.splitMove(v, { move: 0.25, market: 0.004, others }), part = (q, id) => q.parts.find((x) => x.id === id).v;
  rule("A NAME'S OWN MOVE NEVER LEAKS INTO ITS GROUP PART: a 25% day leaves market and group where a quiet one had them", part(calm, "group") === part(wild, "group") && part(calm, "market") === part(wild, "market"));
  rule("A MEMBER ON ITS OWN REPORT DAY DOES NOT MOVE THE GROUP: 30% down after a report is not the others' day", same(M.splitMove(v, { move: 0.001, market: 0.004, others: (t) => (t === "SYA104" ? 0.3 : others(t)) }).parts, calm.parts) && calm.left.length === 1 && calm.left[0].t === "SYA104" && calm.of === 4);
  const shocked = input();
  shocked.names = shocked.names.map((x) => (x.t === "SYA101" ? { ...x, bars: x.bars.map((b, i) => (i > 60 && i < 90 ? { ...b, c: b.c * (1 + 0.01 * ((i * 7) % 11)) } : b)) } : x));
  const after = M.buildSplit(shocked), before = FIX.payload.t.indexOf("SYA102");
  rule("the others' loadings do move when a member's history does, so the test above can see a leak", after !== null && after.gl[before] !== split.gl[before]);
  const two = M.splitMove(v, { move: 0.01, market: 0, others: (t) => (t === "SYA102" || t === "SYA103" ? 0.02 : null) });
  rule("TWO PRICED MEMBERS ARE NOT A GROUP", two.missing === "few" && two.parts.length === 2 && two.times === null && two.priced === 2);
  const lone = M.splitMove(views.get("SYM801"), { move: 0.012, market: 0.001, others: (t) => (t === "SYM802" ? 0.0118 : null) });
  rule("ONE OTHER FUND THAT HOLDS THE SAME METAL IS ENOUGH: a gold fund's day is gold's", lone.missing === null && lone.parts.length === 3 && Math.abs(part(lone, "own")) <= 4 && part(lone, "group") > 100);
  rule("and a fund with no second of its kind is split against the market alone, its rest named by what it holds", views.get("SYM803").by === null && views.get("SYM803").named === "Silver" && !views.get("SYM804").others.some((o) => o[0] === "SYM801"));
  const early = M.splitMove({ beta: 1.2 }, { move: 0.01, market: 0.005 });
  rule("BEFORE THE FIRST NIGHT THERE IS MARKET AND REST, and it says which", early.missing === "unfitted" && early.parts.map((p) => p.id).join() === "market,rest" && early.parts[0].v === 60 && early.parts[0].span === null && early.parts[0].sure === null);
  rule("nothing is split without a price, a market or a beta", M.splitMove(v, { move: null, market: 0 }) === null && M.splitMove(v, { move: 0.01, market: NaN }) === null && M.splitMove({ beta: null }, { move: 0.01, market: 0 }) === null && M.splitMove(null, { move: 0, market: 0 }) === null);
  const still = M.splitMove(v, { move: 0, market: 0, others: () => 0 });
  rule("a day with no move has three plain zeros, none with a decided sign", still.parts.length === 3 && still.parts.every((p) => Object.is(p.v, 0) && p.sure === false));
  rule("an unknown name, a thin night and a night with no block have no view", M.splitOf(payload, "SYZ999") === null && M.splitOf(FIX.payload, "SYA101") === null && M.splitOf({ ...payload, status: "thin" }, "SYA101") === null && M.splitOf(null, "SYA101") === null && M.ownColumns(FIX.payload) === null);
  const absent = input();
  absent.names = absent.names.slice(1);
  rule("A NIGHT THAT CANNOT READ A NAME IT LISTED WRITES NO BLOCK", M.buildSplit(absent) === null);
  rule("a market record that ends a session early writes none either", M.buildSplit({ ...input(), market: { t: "SPY", bars: [{ d: "2026-05-01", c: 499 }, ...bars(FIX.market).slice(0, -1)], breaks: [] } }) === null);
  rule("the industries are read back by name", (() => { const m = M.industriesOf(payload); return m.get("SYA101") === "Semiconductors" && !m.has("SYE501") && M.industriesOf(FIX.payload).size === 0; })());
  return bad;
}

const clean = battery(LEAF);
assert.deepEqual(clean, [], "the leaf breaks a rule: " + clean.join(" | "));
checks += ruled;

{
  const against = FIX.expect.find((e) => e.t === "SYH811"), under = FIX.expect.find((e) => e.t === "SYJ821");
  ok(against.by === "industry" && under.by === null, "THE FIXTURE STANDS ON BOTH SIDES OF THE LINE: one name's set explains 5.07% of its moves and is used, the other's 4.93% and is not");
}

{
  const rng = makeRng("attrib:planted"), W = 126, K = 21, errors = { scaled: 0, plain: 0 }, z = [], ratio = [], cover = { n: 0, held: 0 };
  for (let g = 0; g < 40; g++) {
    const load = Array.from({ length: K }, () => 0.7 + 0.6 * rng.uniform()), own = Array.from({ length: K }, () => 0.8 + 0.6 * rng.uniform());
    const day = () => { const f = rng.normal(); return load.map((a, i) => 0.01 * (a * f + own[i] * rng.normal())); };
    const E = load.map(() => new Float64Array(W));
    for (let t = 0; t < W; t++) day().forEach((v, i) => { E[i][t] = v; });
    const set = load.map((_, i) => i), shared = LEAF.sharedPart(E, set);
    for (let i = 0; i < K; i++) {
      const side = LEAF.othersMean(E, set, i), fit = marketResidual(E[i], side), rest = set.filter((j) => j !== i), a = rest.reduce((s, j) => s + load[j], 0) / rest.length;
      const truth = (load[i] * a) / (a * a + rest.reduce((s, j) => s + own[j] ** 2, 0) / rest.length ** 2), error = LEAF.slopeError(side, fit.e);
      ratio.push(fit.beta / truth);
      cover.n++;
      if (Math.abs(fit.beta - truth) <= 1.96 * error) cover.held++;
      const view = { by: "group", beta: 1, betaSe: 0, loading: fit.beta, loadingSe: error, shared, share: { market: 0, group: fit.r2, own: 1 - fit.r2 }, typical: LEAF.typicalOf(fit.e), others: rest.map((j) => ["N" + j, 1, null]) };
      for (let d = 0; d < 6; d++) {
        const f = rng.normal(), moves = load.map((b, j) => 0.01 * (b * f + own[j] * rng.normal())), seen = new Set(rest.filter((j) => rng.uniform() < 0.25));
        const q = LEAF.splitMove(view, { move: moves[i], market: 0, others: (t) => (seen.has(Number(t.slice(1))) ? moves[Number(t.slice(1))] : null) });
        if (q.missing) continue;
        z.push(Math.abs(q.times));
        const real = 100 * load[i] * f;
        errors.scaled += (q.loading * q.mean - real) ** 2;
        errors.plain += (fit.beta * q.mean - real) ** 2;
      }
    }
  }
  const middle = ratio.sort((a, b) => a - b)[ratio.length >> 1], calm = z.sort((a, b) => a - b)[z.length >> 1], beyond = z.filter((v) => v > 2).length / z.length;
  ok(Math.abs(middle - 1) < 0.02, `PLANTED LOADINGS COME BACK (middle of ${ratio.length} fitted over planted: ${middle.toFixed(3)})`);
  ok(cover.held / cover.n > 0.92 && cover.held / cover.n < 0.98, `THE RANGE PRINTED BESIDE A PART HOLDS THE TRUTH ABOUT AS OFTEN AS IT SAYS (${(100 * cover.held / cover.n).toFixed(1)}% of ${cover.n} at 95%)`);
  ok(errors.scaled < errors.plain * 0.97, `WITH FEW MEMBERS PRICED THE SMALLER LOADING IS CLOSER TO THE TRUTH (squared error ${(errors.scaled / errors.plain).toFixed(3)} of the night's loading)`);
  ok(Math.abs(calm - 0.6745) < 0.03 && beyond > 0.03 && beyond < 0.065, `THE OWN PART'S TYPICAL DAY IS TYPICAL: half of ${z.length} days are under ${calm.toFixed(3)} deviations and ${(100 * beyond).toFixed(1)}% over two`);
  console.log(`planted loadings: middle ratio ${middle.toFixed(3)} over ${ratio.length}, ranges hold ${(100 * cover.held / cover.n).toFixed(1)}%; squared error of the group part ${(errors.scaled / errors.plain).toFixed(3)} of the unscaled one; own days beyond two typical ${(100 * beyond).toFixed(1)}%`);
}

{
  const rng = makeRng("attrib:uneven"), W = 126, cover = { hc: 0, plain: 0, n: 1500 };
  for (let k = 0; k < cover.n; k++) {
    const x = Float64Array.from({ length: W }, () => 0.01 * rng.normal()), y = Float64Array.from(x, (v) => 1.3 * v + 0.012 * (0.4 + 60 * Math.abs(v)) * rng.normal()), f = marketResidual(y, x);
    let xx = 0; const m = x.reduce((a, b) => a + b, 0) / W;
    for (const v of x) xx += (v - m) ** 2;
    const usual = Math.sqrt(f.e.reduce((a, v) => a + v * v, 0) / (W - 2) / xx);
    if (Math.abs(f.beta - 1.3) <= 1.96 * LEAF.slopeError(x, f.e)) cover.hc++;
    if (Math.abs(f.beta - 1.3) <= 1.96 * usual) cover.plain++;
  }
  ok(cover.hc / cover.n > 0.92 && cover.plain / cover.n < 0.9, `WHEN BIG MARKET DAYS ARE THE NOISY ONES THE RANGE STILL HOLDS (${(100 * cover.hc / cover.n).toFixed(1)}%), where the textbook one would hold ${(100 * cover.plain / cover.n).toFixed(1)}%`);
}

const SPREAD = Object.freeze({ T: 126, K: 7, WORLDS: 700, MARKET: 0.009, SIDE: 0.012, OWN: 0.012 });
function holding(M, { big = 1, priced = SPREAD.K - 1, seed = "attrib:parts" } = {}) {
  const rng = makeRng(seed), { T, K } = SPREAD, ids = Array.from({ length: K }, (_, i) => "SYA" + (101 + i)), out = { market: 0, group: 0, own: 0, n: 0 }, wide = [];
  for (let w = 0; w < SPREAD.WORLDS; w++) {
    const beta = ids.map(() => 0.5 + 1.7 * rng.uniform()), load = ids.map(() => 0.5 + rng.uniform()), noise = ids.map(() => SPREAD.OWN * (0.7 + 0.8 * rng.uniform()));
    const session = (size) => { const m = SPREAD.MARKET * size * rng.normal(), f = SPREAD.SIDE * rng.normal(); return [m, ids.map((_, i) => beta[i] * m + load[i] * f + noise[i] * rng.normal())]; };
    const past = Array.from({ length: T }, () => session(1)), m = Float64Array.from(past, (v) => v[0]), R = ids.map((_, i) => Float64Array.from(past, (v) => v[1][i])), fits = R.map((r) => marketResidual(r, m)), E = fits.map((f) => f.e);
    const set = ids.map((_, i) => i), rest = set.slice(1), side = M.othersMean(E, set, 0), fit = marketResidual(E[0], side), share = (1 - fits[0].r2) * fit.r2;
    if (M.loadingT(fit) < 2 || share < 0.05) continue;
    const [now, moves] = session(big), a = rest.reduce((s, j) => s + load[j], 0) / rest.length, common = (a * SPREAD.SIDE) ** 2;
    const view = { by: "group", least: 3, beta: fits[0].beta, betaSe: M.slopeError(m, E[0]), loading: fit.beta, loadingSe: M.slopeError(side, fit.e), shared: M.sharedPart(E, set), share: { market: fits[0].r2, group: share, own: 1 - fits[0].r2 - share }, typical: M.typicalOf(fit.e), others: rest.map((j) => [ids[j], fits[j].beta, null, false]) };
    const on = rest.slice(0, priced), q = M.splitMove(view, { move: moves[0], market: now, others: (t) => (on.includes(ids.indexOf(t)) ? moves[ids.indexOf(t)] : null) });
    const g = (load[0] * a * SPREAD.SIDE ** 2) / (common + rest.reduce((s, j) => s + noise[j] ** 2, 0) / rest.length ** 2), kept = M.reliability(view.shared, rest.length, on.length);
    const market = beta[0] * now, group = g * kept * (on.reduce((s, j) => s + moves[j] - beta[j] * now, 0) / on.length), real = { market, group, own: moves[0] - market - group };
    out.n++;
    for (const p of q.parts) if (Math.abs(p.v / 1e4 - real[p.id]) <= (p.span + 1) / 1e4) out[p.id]++;
    wide.push(q.parts[2].span / Math.max(1, q.parts[0].span));
  }
  return { ...out, rate: Object.fromEntries(["market", "group", "own"].map((id) => [id, out[id] / out.n])) };
}
const holds = (r) => ["market", "group", "own"].every((id) => r.rate[id] > 0.92 && r.rate[id] < 0.985), toldOf = (r) => ["market", "group", "own"].map((id) => id + " " + (100 * r.rate[id]).toFixed(1) + "%").join(", ") + " of " + r.n;
const quietDay = holding(LEAF), bigDay = holding(LEAF, { big: 2.5, seed: "attrib:big" });
ok(holds(quietDay) && holds(bigDay), `EACH PRINTED RANGE HOLDS ITS OWN TRUE PART ABOUT NINETEEN TIMES IN TWENTY, on an ordinary day (${toldOf(quietDay)}) and on a market day two and a half times as large (${toldOf(bigDay)})`);
console.log(`ranges hold the true part: ordinary day ${toldOf(quietDay)}; large day ${toldOf(bigDay)}`);

ok(LEAF.bpOf(-0.025) === -250 && LEAF.bpOf(0.00125) === 13 && LEAF.bpOf(-0.00005) === -1 && LEAF.bpOf(null) === null && Object.is(LEAF.bpOf(-0.000001), 0), "units are rounded half away from zero, as the header prints them, and never a minus zero");
ok(["BANKS - DIVERSIFIED", "SEMICONDUCTORS", "REIT - RETAIL", "  Oil  &  gas ", "<b>x</b>", "", null, 7, "x".repeat(60)].map(LEAF.industryLabel).join("|") === "Banks|Semiconductors|REITs|Oil & gas|||||", "an industry's name is cut at its dash, set in sentence case, and refused when it is not a plain name");

const PLANTS = [
  ["the year of own days counts the funds too", [["if (i < N && usual > 0) for", "if (usual > 0) for"]]],
  ["the year of own days is in returns, not in typical days", [["out.yr[yearBin((v * 1e5) / usual)]++", "out.yr[yearBin(v * 100)]++"]]],
  ["a day beyond the last quarter is dropped from the year", [["if (has(v)) out.yr[yearBin((v * 1e5) / usual)]++", "if (has(v) && Math.abs((v * 1e5) / usual) < ATTRIB.YEAR_EDGE) out.yr[yearBin((v * 1e5) / usual)]++"]]],
  ["the group's mean includes the name itself", [["if (j !== i && has(E[j][t]))", "if (has(E[j][t]))"]]],
  ["a name is listed among its own others", [["others: set.filter((k) => k !== i).map(", "others: set.map("]]],
  ["the others' market parts are left in", [["beyond: bpOf(v) - timesHundredths(at(b, 2), M)", "beyond: bpOf(v)"]]],
  ["the others are read with this name's beta", [["beyond: bpOf(v) - timesHundredths(at(b, 2), M)", "beyond: bpOf(v) - timesHundredths(at(view.beta, 2), M)"]]],
  ["the loading ignores how many are priced", [["const q = grouped ? reliability(view.shared, K, k) : 1, mean", "const q = 1, mean"]]],
  ["two others are enough", [["  OTHERS: 3,", "  OTHERS: 2,"]]],
  ["A REPORTER'S MOVE IS AVERAGED INTO THE GROUP", [["if (reacted) left.push(row); else members.push(row);", "members.push(row);"]]],
  ["the reporters of the night are left out whatever the day", [["out = new Set(s.rx[elapsed] || [])", "out = new Set(s.rx[0] || [])"]]],
  ["the whole column averages the reporters in", [["for (const j of q.set) if (!reacted[j]) {", "for (const j of q.set) {"], ["counted = !reacted[i]", "counted = true"]]],
  ["log returns are multiplied where plain ones are printed", [["const R = bpOf(move), M = bpOf(market)", "const R = bpOf(Math.log1p(move)), M = bpOf(Math.log1p(market))"]]],
  ["the parts are rounded from full figures, so the workings do not multiply out", [["group = grouped ? timesHundredths(load, mean) : 0", "group = grouped ? at(view.loading * q * (members.reduce((a, x) => a + x.beyond, 0) / k), 0) : 0"]]],
  ["an unread group part is called the name's own", [["part(grouped || alone ? \"own\" : \"rest\"", "part(\"own\""]]],
  ["a stand-in that runs against the name is used", [["loadingT(f) >= ATTRIB.LOADING_T", "Math.abs(loadingT(f)) >= ATTRIB.LOADING_T"]]],
  ["any stand-in is used, however weak", [["loadingT(f) >= ATTRIB.LOADING_T", "true"], ["LEAST_SHARE: 0.05", "LEAST_SHARE: 0"]]],
  ["a set that explains almost nothing is used", [["LEAST_SHARE: 0.05", "LEAST_SHARE: 0.049"]]],
  ["a set that explains a twentieth is refused", [["LEAST_SHARE: 0.05", "LEAST_SHARE: 0.051"]]],
  ["a weak group is not tried again as an industry", [["return g >= 0 ? [[1, payload.groups[g].m, ATTRIB.OTHERS], ...stand] : stand;", "return g >= 0 ? [[1, payload.groups[g].m, ATTRIB.OTHERS]] : stand;"]]],
  ["the metals, their miners and their stocks are one set", [["sets.indexOf(more[i - N].set)", "(more[i - N].set ? 0 : -1)"], ["(x.set === v ? N + k : -1)", "(x.set ? N + k : -1)"]]],
  ["the error is the textbook one", [["v = (d * e[t]) / Math.max(1e-9, 1 - 1 / n - (d * d) / xx)", "v = d * Math.sqrt(e.reduce((a, z) => a + (has(z) ? z * z : 0), 0) / (n - 2))"]]],
  ["a sign is decided at one error, not two", [["SPAN: 1.96", "SPAN: 1"]]],
  ["the own part's range forgets the group's", [["Math.hypot(spanL, spanM * Math.sqrt(1 - held * q))", "spanM"]]],
  ["THE GROUP'S RANGE FORGETS THAT THE OTHERS' BETAS ARE ESTIMATES TOO", [["Math.hypot(spanL, spanM * Math.sqrt(held * q))", "spanL"]]],
  ["the whole column's range is not the name's own", [["* Math.sqrt(1 - held * q), side)", ", side)"]]],
  ["the group's share is of what the market left, not of the whole", [["at((1 - x.fit.r2) * fit.r2, 2)", "at(fit.r2, 2)"]]],
  ["the typical day is a standard deviation", [["ATTRIB.MAD * median(v.map((x) => Math.abs(x - m)))", "Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length)"]]],
  ["the typical day includes the group's part", [["usual = at(typicalOf(e), 5)", "usual = at(typicalOf(E[i]), 5)"]]],
  ["days past two typical ones are counted past two and a half", [["past(2) : null", "past(2.5) : null"]]],
  ["the last session is the first one", [["last = m.length - 1;", "last = 0;"]]],
  ["the industry is asked after the sector", [["[[2, industry.get(lines[i]), ATTRIB.OTHERS], [3, sector.get(payload.sectors[payload.sec[i]]), ATTRIB.OTHERS]]", "[[3, sector.get(payload.sectors[payload.sec[i]]), ATTRIB.OTHERS], [2, industry.get(lines[i]), ATTRIB.OTHERS]]"]]],
  ["a group of three is split against its two others", [["set.length > least ? set : null", "set.length > 1 ? set : null"], ["set, i, least) : null, f", "set, i, 1) : null, f"]]],
  ["the label is the commonest line, whatever its share", [["top && top[1].length / set.length >= ATTRIB.LABEL_SHARE", "top"], ["LABEL_SHARE: 0.6", "LABEL_SHARE: 0"]], "label"],
  ["a missing price is a price of zero", [["const v = others ? others(t) : last;", "const v = others ? others(t) ?? 0 : last ?? 0;"]]],
  ["how the set moves as one counts each name with itself", [["both += (s * s - q) / (n * (n - 1));", "both += (s * s) / (n * n);"]]],
  ["the own part is measured by the night's typical day whatever is priced", [["typical * Math.sqrt((1 - held * q) / (1 - held))", "typical"]]],
  ["before the first night the rest is called own", [["fitted = view.by !== undefined", "fitted = true"]]],
  ["a name the night cannot read is skipped", [["if (rows.some((x) => !x)) return null;", ""], ["{ t: x.t, r, fit } : null; };", "{ t: x.t, r, fit } : { t: x.t, r: m, fit: marketResidual(m, m) }; };"], ["(known.has(t) ? read(known.get(t)) : null)", "read(known.get(t) || { t, bars: market.bars, breaks: [] })"], ["payload.t.map((t) => known.get(t).industry || null)", "payload.t.map((t) => (known.get(t) || {}).industry || null)"]]],
  ["the reading is of the day before the night's session", [["if (!dates || dates[dates.length - 1] !== payload.basis.to) return null;", "if (!dates) return null;"]]],
  ["a split day is read as a move", [["const r = returnsOn(dates, x.bars, x.breaks), fit", "const r = returnsOn(dates, x.bars, []), fit"]]],
];
const crashed = [];
for (const [name, transforms] of PLANTS) {
  const M = await loadMutated(PATH, transforms);
  let bad;
  try { bad = battery(M); } catch (error) { bad = ["throws " + error.message]; crashed.push(name); }
  if (name.startsWith("the label is")) {
    const p = structuredClone(FIX.payload), i = input();
    i.names = i.names.map((x, k) => (k < 6 ? { ...x, industry: ["Semiconductors", "Semiconductors", "Semiconductors", "Software", "Computer hardware", "Biotechnology"][k] } : x));
    const view = (L) => L.splitOf({ ...p, split: L.buildSplit({ ...i, payload: p }) }, "SYA101").label;
    ok(view(LEAF) === "Technology", "a group with no line held by 60% of it is named by its sector");
    bad = view(M) === "Technology" ? [] : ["the label"];
  }
  assert.ok(bad.length > 0, `PLANTED BUILD NOT CAUGHT: ${name}`);
  planted++;
}
ok(crashed.length === 0, `EVERY PLANTED BUILD FAILS A RULE, NONE BY CRASHING: ${crashed.join("; ")}`);
{
  const M = await loadMutated(PATH, PLANTS.find((p) => p[0].startsWith("THE GROUP'S RANGE"))[1]), r = holding(M, { big: 2.5, seed: "attrib:big" });
  ok(!holds(r) && r.rate.group < 0.85, `AND THE TRUTH CONVICTS THAT RANGE, not only the fixture: it holds the group's part ${(100 * r.rate.group).toFixed(1)}% of the time where it says 95`);
}
console.log(`✓ flows-attrib: ${checks} assertions, ${planted} planted wrong builds caught`);
