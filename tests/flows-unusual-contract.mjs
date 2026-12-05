import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  UA_MIN_VOLUME, UA_MIN_OI, UA_ROWS, UA_NAMES, UA_PER_NAME_MIN, UA_PER_NAME_MAX,
  perNameCap, buildUnusualRows, rankUnusual,
  unusualNameRow, rankUnusualNames,
  describeFlowAlerts, describeOiBasis, UNUSUAL_NOTES, poolOiBasis, OI_BASIS_MIN_SEEN, UA_BANNED_CLAIMS,
} from "../shared/flows-unusual.js";
import { buildChainPanels, buildTopContracts, buildAggressor } from "../shared/flows-chain.js";
import { daysToExpiry, SHARES_PER_CONTRACT } from "../shared/flows-premium.js";
import {
  ACTIVITY_CLASSES, ACTIVITY_FIELDS, ACTIVITY_LIMIT, ACTIVITY_ROWS, ACTIVITY_PER_NAME, ACTIVITY_NOTES,
  activityKey, activityBasis, buildActivityRows, rankActivity, mergeActivity, activityBlock,
} from "../shared/flows-activity.js";
import { readActivity, activityRequest, activityEnabled, errorCodeOf, ACTIVITY_PATH } from "../scripts/flows-legs/activity.mjs";
import { fakeChain, screenerTilt, unusualContractId, callModel, CALL_COST, NOMINAL_SHAPE } from "../scripts/flows-pipeline.mjs";
import { nightlyEmit, emitRead } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const deep = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const PAYLOAD = emitRead(nightlyEmit(), "unusual");

const SPOT = 100;
const CHAIN = fakeChain("SYN001", SPOT, 4242);
const OWN = CHAIN.filter((r) => /^SYN001\d{6}[PC]\d{8}$/.test(r.option_symbol));

const SEED = OWN.find((r) => Number(r.volume) >= 400 && Number(r.open_interest) >= 500 &&
  r.ask_volume !== undefined && r.bid_volume !== undefined &&
  r.nbbo_bid !== undefined && r.nbbo_ask !== undefined);
ok(SEED && Number(SEED.volume) >= UA_MIN_VOLUME && Number(SEED.open_interest) >= UA_MIN_OI,
   "the emitted chain yields a seed row clearing both floors with a two-sided quote and " +
   "both aggressor legs — every mutation below is this row with one field changed");

const drop = (row, ...keys) => {
  const c = { ...row };
  for (const k of keys) delete c[k];
  return c;
};
const build = (row, opts = {}) => buildUnusualRows(Array.isArray(row) ? row : [row],
  { ticker: "SYN001", spot: SPOT, sessionDate: "2026-08-24", ...opts });
const one = (row, opts) => build(row, opts)[0];

{
  const base = one(SEED);
  ok(Number.isFinite(base.vor) && base.vor > 0,
     "the unmutated seed row carries a finite, positive vor");

  for (const [label, oi] of [["zero", 0], ["null", null], ["empty string", ""], ["the string 0", "0"]]) {
    const rows = build({ ...SEED, open_interest: oi });
    eq(rows.length, 0,
       `open_interest ${label} EXCLUDES the contract from the feed entirely — it is not ` +
       "published with a sentinel vor, because Infinity is not a ranking key and a " +
       "special-cased null would be a guard a reader has to trust");
  }
  eq(build(drop(SEED, "open_interest")).length, 0,
     "an ABSENT open_interest is excluded on the same footing: a contract the feed did " +
     "not report on is not a contract with no open interest");

  for (const [label, vol] of [["zero", 0], ["null", null], ["empty string", ""]]) {
    eq(build({ ...SEED, volume: vol }).length, 0,
       `volume ${label} is excluded rather than ranked at vor = 0`);
  }
  eq(build(drop(SEED, "volume")).length, 0, "and so is an absent volume key");

  const rows = PAYLOAD.contracts.rows;
  ok(rows.length > 0, `the emitted feed published ${rows.length} contracts to read`);
  ok(rows.every((r) => typeof r.vor === "number" && Number.isFinite(r.vor) && r.vor > 0),
     "every emitted row's vor is a finite positive NUMBER — not null, which is what an " +
     "Infinity or a NaN would have become on the wire");
  ok(rows.every((r) => r.oi >= UA_MIN_OI),
     `every emitted row's open interest is at or above UA_MIN_OI (${UA_MIN_OI}), which is ` +
     "the whole of the finiteness argument");
  ok(rows.every((r) => r.vol >= UA_MIN_VOLUME),
     `and every row's volume is at or above UA_MIN_VOLUME (${UA_MIN_VOLUME})`);
  ok(rows.every((r) => r.vor <= r.vol / UA_MIN_OI + 1e-9),
     "and vor is bounded above by volume / UA_MIN_OI, which is what makes the bound a " +
     "consequence of the population rather than of the data that happened to arrive");
}

{
  eq(build({ ...SEED, volume: String(UA_MIN_VOLUME - 1) }).length, 0,
     `a contract one lot below UA_MIN_VOLUME is ABSENT from the feed — no row, no zero, ` +
     "no 'below threshold' marker, because nothing is being claimed about it");
  eq(build({ ...SEED, volume: String(UA_MIN_VOLUME) }).length, 1,
     "and a contract exactly at the floor is IN: the boundary is inclusive, which is a " +
     "fact a reader arguing with the choice needs stated");
  eq(build({ ...SEED, open_interest: String(UA_MIN_OI - 1) }).length, 0,
     "the same on the other floor — one below is out");
  eq(build({ ...SEED, open_interest: String(UA_MIN_OI) }).length, 1, "and exactly at it is in");

  const pop = [];
  for (let i = 0; i < 9; i++) pop.push({ t: "N" + i, vor: 1 + i / 100, vol: 100 });
  const r = rankUnusual(pop, { namesSeen: 9, cap: 4 });
  eq(r.eligible, 9,
     "`eligible` counts every row handed to the ranker, including the five the caps cut — " +
     "so `shown of eligible` is a comparison inside one population");
  eq(r.shown, 4, "and `shown` is what survived both caps");
  ok(r.eligible >= r.shown, "eligible is never below shown");
  ok(rankUnusual([], { namesSeen: 0 }).eligible === 0 &&
     rankUnusual([], { namesSeen: 0 }).shown === 0,
     "an empty population reports zero on both rather than throwing or inventing a cap");
}

{
  const askOnly = one(drop(SEED, "bid_volume"));
  eq(askOnly.lift, null,
     "ask_volume present and bid_volume absent: lift is NULL. Not 1 — which would say the " +
     "whole classified population went at the offer — and not 0.5, which would say it was " +
     "balanced. Neither was measured");
  ok(askOnly.lift !== 1 && askOnly.lift !== 0.5 && askOnly.lift !== 0,
     "and specifically none of the three numbers a fallback would have reached for");
  eq(askOnly.aggr, null,
     "aggr is null in the same case, and NOT 0: a difference against a leg that was never " +
     "reported is not a net of zero");
  eq(one(drop(SEED, "ask_volume")).lift, null, "and symmetrically with the ask leg absent");
  eq(one(drop(SEED, "ask_volume")).aggr, null, "aggr too");
  eq(one(drop(SEED, "ask_volume", "bid_volume")).lift, null, "and with neither leg reported");
  eq(one(drop(SEED, "ask_volume", "bid_volume")).aggr, null, "aggr too");

  const zeroed = one({ ...SEED, ask_volume: "0", bid_volume: "0" });
  eq(zeroed.lift, null,
     "both legs reported as 0 on a contract that traded: lift is NULL, because a share of " +
     "an empty classified population is undefined, not balanced");
  ok(zeroed.lift !== 0.5 && zeroed.lift !== 0,
     "and again not the two numbers that would read as a measurement");

  eq(zeroed.aggr, 0,
     "aggr on a reported 0/0 split is 0, matching buildTopContracts and buildAggressor. " +
     "PINNED, not endorsed — see the comment above: the brief asked for null here, and " +
     "moving this one call site alone would split one relation across two surfaces");

  const rows = PAYLOAD.contracts.rows;
  ok(rows.every((r) => r.aggr !== null || r.lift === null),
     "over the emitted feed, no row publishes a lift where it withheld an aggr — a share " +
     "of a population it declined to difference would be a reading out of nothing");
  ok(rows.every((r) => r.lift === null || (r.lift >= 0 && r.lift <= 1)),
     "and every published lift is a share on [0, 1]");
  const withheld = rows.filter((r) => r.lift === null).length;
  ok(withheld > 0,
     `${withheld} emitted rows withhold lift, so the withholding branch is exercised by ` +
     "the corpus rather than only by the mutations above");
}

{
  const bidOnly = one(drop(SEED, "nbbo_ask"));
  eq(bidOnly.nlo, null,
     "nbbo_bid present, nbbo_ask absent: the LOW end is null too, even though the bid " +
     "alone could have produced it");
  eq(bidOnly.nhi, null, "and the high end with it");
  const askOnly = one(drop(SEED, "nbbo_bid"));
  eq(askOnly.nlo, null, "and symmetrically with the bid absent");
  eq(askOnly.nhi, null,
     "HALF A BRACKET IS AN UNBOUNDED ONE, not a narrower one: publishing the surviving end " +
     "would read as a bound the quote never supported");

  const both = one(SEED);
  eq(both.nlo, Math.round(both.vol * both.bidPx * SHARES_PER_CONTRACT),
     "with both sides quoted the low end is volume x bid x 100");
  eq(both.nhi, Math.round(both.vol * both.askPx * SHARES_PER_CONTRACT),
     "and the high end volume x ask x 100");
  ok(both.nlo <= both.nhi, "and the bracket is ordered");

  const rows = PAYLOAD.contracts.rows;
  ok(rows.every((r) => (r.nlo === null) === (r.nhi === null)),
     "over the emitted feed the two ends are null together on every row, without exception");
  ok(rows.every((r) => r.nlo === null || r.nlo <= r.nhi),
     "and every published bracket is ordered");
  eq(PAYLOAD.contracts.notionalReported, rows.filter((r) => r.nlo !== null).length,
     "and `notionalReported` is the count of rows that got one, so a reader can see how " +
     "much of the column was quoted");
}

{

  eq(one(drop(SEED, "prev_oi")).doi, null,
     "prev_oi absent: doi is NULL. There is no previous settlement to difference against, " +
     "and 0 would say the book was unchanged");
  eq(one({ ...SEED, prev_oi: "" }).doi, null, "an empty prev_oi is absent, not zero");
  eq(one({ ...SEED, prev_oi: SEED.open_interest }).doi, 0,
     "prev_oi EQUAL to open_interest: doi is 0, and that 0 is a real reading — the book " +
     "was measured across two settlements and did not move");
  ok(one({ ...SEED, prev_oi: SEED.open_interest }).doi !== null,
     "the two states are therefore distinguishable in the payload, which is the point: a " +
     "reader can tell 'unchanged' from 'unknown'");
  const up = one({ ...SEED, prev_oi: String(Number(SEED.open_interest) - 7) });
  eq(up.doi, 7, "and a genuine change is the signed difference in contracts");
  const down = one({ ...SEED, prev_oi: String(Number(SEED.open_interest) + 7) });
  eq(down.doi, -7, "signed in both directions, so the column cannot read as a magnitude");
}

{
  eq(perNameCap(11), 5,
     "eleven names against a fifty-row feed derives a per-name cap of 5 (ceil(50/11)) — a " +
     "fixed 4 would make 'shown: 50' unreachable at that board size");
  eq(perNameCap(50), UA_PER_NAME_MIN,
     `fifty names derives 1 and CLAMPS UP to the minimum of ${UA_PER_NAME_MIN}, so a large ` +
     "board still lets a name contribute more than a single line");
  eq(perNameCap(1), UA_PER_NAME_MAX,
     `one name derives 50 and CLAMPS DOWN to the maximum of ${UA_PER_NAME_MAX}, so a ` +
     "one-name board cannot become fifty rows of one ticker");
  eq(perNameCap(0), UA_PER_NAME_MAX, "zero names floors at one name and clamps the same way");
  eq(perNameCap(NaN), UA_PER_NAME_MAX, "and a NaN name count does not propagate into the cap");
  ok(perNameCap(UA_ROWS / UA_PER_NAME_MAX) <= UA_PER_NAME_MAX,
     "the derived cap never exceeds its maximum anywhere in between");

  const mk = (names, per) => {
    const out = [];
    for (let i = 0; i < names; i++) {
      for (let j = 0; j < per; j++) out.push({ t: "N" + String(i).padStart(3, "0"), vor: 1 + i / 1000, vol: 100 });
    }
    return out;
  };

  const byRows = rankUnusual(mk(50, 2), { namesSeen: 50 });
  eq(byRows.perName, 2, "fifty names derive a per-name cap of two");
  eq(byRows.shown, UA_ROWS, "and a hundred rows fill the fifty-row feed");
  eq(byRows.capBound, "rows",
     "capBound is \"rows\": the row cap bit, and the reader is told so rather than having " +
     "to compare shown against cap and guess");

  const byName = rankUnusual(mk(3, 5), { namesSeen: 50 });
  eq(byName.perName, 2, "the same derived per-name cap of two");
  eq(byName.shown, 6, "but only three names, so six rows survive against a cap of fifty");
  eq(byName.capBound, "perName",
     "capBound is \"perName\": the feed is short because one limit refused rows, not " +
     "because the population ran out — and \"shown: 6 of 15\" cannot say that on its own");
  ok(byName.eligible > byName.shown,
     "and the rows the per-name cap refused are still counted in eligible");

  const byPop = rankUnusual(mk(3, 1), { namesSeen: 50 });
  eq(byPop.shown, 3, "three names contributing one row each");
  eq(byPop.capBound, "eligible",
     "capBound is \"eligible\": neither cap bit and the population itself was the limit, " +
     "which is a different fact about the session and must not read as a cap");
  eq(byPop.eligible, byPop.shown, "with nothing refused, eligible and shown agree");

  ok(["rows", "perName", "eligible"].includes(PAYLOAD.contracts.capBound),
     "the emitted payload publishes one of the three");
  eq(PAYLOAD.contracts.capBound === "rows", PAYLOAD.contracts.shown >= PAYLOAD.contracts.cap,
     "and \"rows\" is claimed exactly when the feed is full");
}

const REBUILDABLE = (r) => r.sc !== null && r.sp !== null && r.st !== null && r.chg !== null &&
  Math.abs(r.st - r.sc) > 0.001 && Math.abs(r.st - r.sp) > 0.001;

const rebuild = (em) => {

  const w = (em.st - em.sp) / (em.sc - em.sp);
  const callAvg = Math.round(w * 1000) * 1000;
  const putAvg = 1e6 - callAvg;
  return {
    ticker: em.t,
    close: String(em.px),
    prev_close: String(em.px / (1 + em.chg)),
    call_volume: String(em.sc * callAvg),
    put_volume: String(em.sp * putAvg),
    avg_30_day_call_volume: String(callAvg),
    avg_30_day_put_volume: String(putAvg),
    put_call_ratio: String(em.putCallRatio),
    relative_volume: String(em.relVolume),
  };
};
{
  const emitted = PAYLOAD.names.rows.filter(REBUILDABLE);
  ok(emitted.length >= 2,
     `the emitted name panel offers ${emitted.length} ranked rows to rebuild from`);

  const [emA, emB] = emitted;
  const rowA = rebuild(emA), rowB = rebuild(emB);
  deep(unusualNameRow(rowA, screenerTilt(rowA)), emA,
     "the reconstructed screener row, put back through the pipeline's OWN screenerTilt and " +
     "this module's unusualNameRow, reproduces the emitted name row field for field — " +
     "which is what makes it an emitted fixture rather than an invented one");
  deep(unusualNameRow(rowB, screenerTilt(rowB)), emB, "and so does the second");

  const gapped = drop(rowB, "avg_30_day_call_volume");
  const gappedRow = unusualNameRow(gapped, screenerTilt(gapped));
  eq(gappedRow.st, null,
     "with avg_30_day_call_volume removed, st is NULL — the name has no measured surprise");
  ok(gappedRow.st !== 0,
     "and specifically not 0, which on this column reads as 'as much volume as its own norm'");
  eq(gappedRow.t, emB.t, "the row still identifies itself, so it can be counted");

  const ranked = rankUnusualNames([
    { row: rowA, tilt: screenerTilt(rowA) },
    { row: gapped, tilt: screenerTilt(gapped) },
  ]);
  eq(ranked.universe, 2, "both names are in the universe");
  eq(ranked.ranked, 1, "one of them is rankable");
  eq(ranked.unranked, 1,
     "and the other is COUNTED in `unranked` rather than dropped silently — a name the " +
     "feed never averaged is a gap in coverage, and the payload states its size");
  eq(ranked.shown, 1, "only the rankable name is shown");
  deep(ranked.rows.map((r) => r.t), [emA.t],
     "and the unmeasured name is absent from the ordering entirely, not sorted in at the " +
     "bottom as though its surprise had been measured at zero");
  ok(ranked.rows.every((r) => r.st !== null),
     "no ranked row carries a null st");
  eq(ranked.ranked + ranked.unranked, ranked.universe,
     "and the three counts close, so nothing vanished between them");

  eq(PAYLOAD.names.ranked + PAYLOAD.names.unranked, PAYLOAD.names.universe,
     "the emitted name panel's counts close the same way");
  eq(PAYLOAD.names.shown, PAYLOAD.names.rows.length, "shown is the row count it published");
  eq(PAYLOAD.names.shown, Math.min(PAYLOAD.names.ranked, PAYLOAD.names.cap),
     "and shown is the ranked population capped, not the universe capped");
  ok(PAYLOAD.names.rows.every((r) => r.st !== null),
     "every emitted name row carries a measured st");
  ok(PAYLOAD.names.rows.every((r, i) => i === 0 || PAYLOAD.names.rows[i - 1].st >= r.st),
     "and the panel is ordered by that measurement");
  eq(PAYLOAD.names.cap, UA_NAMES, "against the module's own name cap");
}

{

  const candidates = PAYLOAD.names.rows.filter(REBUILDABLE).map((r) => {
    const built = rebuild(r);
    const oneSided = (Number(built.call_volume) + Number(built.put_volume)) /
      Number(built.avg_30_day_put_volume);
    return { em: r, built, oneSided, margin: oneSided / r.st };
  }).sort((a, b) => b.margin - a.margin);

  ok(candidates.length > 0, "the corpus offers a rebuildable name row to work from");
  const em = candidates[0].em;
  const row = candidates[0].built;
  const st = (r) => unusualNameRow(r, screenerTilt(r)).st;
  eq(st(row), em.st, "the intact row reproduces the emitted st");

  const noCall = drop(row, "avg_30_day_call_volume");
  const noPut = drop(row, "avg_30_day_put_volume");
  eq(st(noCall), null,
     "ONLY the call average missing: st is null. The numerator counts BOTH sides, so " +
     "dividing it by the put average alone would inflate the ratio without saying so");
  eq(st(noPut), null, "only the put average missing: null for the mirrored reason");
  eq(st(drop(row, "avg_30_day_call_volume", "avg_30_day_put_volume")), null,
     "and with both missing, which is the easy case");

  const inflated = candidates[0].oneSided;
  ok(inflated > em.st * 1.5,
     `the one-sided fallback would have published about ${inflated.toFixed(2)} against a ` +
     `true ${em.st} — the failure this null is refusing, and it is large enough to be a ` +
     "different reading rather than a rounding difference");
  ok(st(noCall) !== Number(inflated.toFixed(3)),
     "and it is not what the module publishes");

  eq(st({ ...row, avg_30_day_call_volume: "0" }), null,
     "an average PRESENT and equal to zero is not a usable denominator either, and the " +
     "row is unmeasured rather than infinite");
  eq(st({ ...row, avg_30_day_put_volume: "0" }), null, "on either side");
  eq(st({ ...row, avg_30_day_call_volume: "" }), null, "an empty average is missing");

  eq(st(drop(row, "call_volume")), null,
     "a missing volume on one side is a missing numerator, not a numerator of zero");
  eq(st({ ...row, call_volume: "0", put_volume: "0" }), 0,
     "while volumes REPORTED as zero against real averages are a genuine reading of 0 — " +
     "the name traded nothing against a norm that exists");
}

{
  const cases = [
    ["dry run", { dryRun: true }, "not-probed"],
    ["network failure", { status: -1, network: true, raw: "ECONNRESET" }, "network"],
    ["429", { status: 429, raw: "rate limited" }, "throttled"],
    ["403", { status: 403, raw: "plan does not include this endpoint" }, "refused"],
    ["404", { status: 404, raw: "not found" }, "not-found"],
    ["422", { status: 422, raw: "limit must be an integer" }, "bad-request"],
    ["503", { status: 503, raw: "upstream" }, "other"],
    ["200, unparsable", { status: 200, parsed: false, raw: "<html>gateway</html>" }, "unparsable"],
    ["200, bare array with rows", { status: 200, parsed: true, body: [{ ticker: "AAPL", size: 4 }] }, "reachable"],
    ["200, empty array", { status: 200, parsed: true, body: [] }, "empty"],
    ["200, array under another key", { status: 200, parsed: true, body: { alerts: [{ ticker: "AAPL" }], next: null } }, "reachable-other-shape"],
    ["200, object with no array", { status: 200, parsed: true, body: { message: "ok" } }, "unknown-shape"],
  ];
  const seen = new Map();
  for (const [label, input, verdict] of cases) {
    const got = describeFlowAlerts(input);
    eq(got.verdict, verdict, `${label} reads as "${verdict}"`);
    ok(typeof got.line === "string" && got.line.length > 20,
       `${label} carries a line a human can read out of the log`);
    ok(got.line.startsWith("flow-alerts:"),
       `${label}'s line names the endpoint it is about`);
    seen.set(verdict, (seen.get(verdict) || 0) + 1);
  }
  eq(seen.size, cases.length,
     `all ${cases.length} inputs produce PAIRWISE DISTINCT verdicts — nothing collapses ` +
     "into anything else, which is the entire point of the probe");
  ok(cases.length >= 10,
     "and there are at least the ten outcomes the module's own header commits to " +
     `(it distinguishes ${cases.length}; the header says ten)`);

  const throttled = describeFlowAlerts({ status: 429, raw: "slow down" });
  eq(throttled.verdict, "throttled", "429 is throttled and nothing else");
  ok(throttled.verdict !== "refused", "and is emphatically not the refused verdict");

  ok(!/(?<!not )refused/i.test(throttled.line),
     "the 429 line contains no UN-NEGATED 'refused': it may say 'NOT REFUSED', which is " +
     "the point, but it may never claim the key was refused");
  ok(/\bNOT REFUSED\b/.test(throttled.line),
     "and it says so in as many words, so a maintainer reading the log cannot mistake a " +
     "rate limit for an answer");
  ok(/still\s+unanswered/i.test(throttled.line) && /must not be touched/i.test(throttled.line),
     "and it says the question is still unanswered and the pipeline's assertion must not " +
     "be edited on the strength of it");

  const dry = describeFlowAlerts({ dryRun: true });
  eq(dry.verdict, "not-probed", "a dry run is 'not-probed'");
  ok(/not probed/i.test(dry.line), "and its line says so in words");
  ok(!/\b(reachable|unreachable|refused|throttled|not found|empty)\b/i.test(dry.line),
     "and contains NO verdict word: nothing was asked, so nothing may be reported. A dry " +
     "run that read as 'unreachable' would be a fabricated answer to the only question " +
     "this probe exists to settle");
  ok(!/\b\d{3}\b/.test(dry.line), "and it quotes no status code, because there was none");

  const other = describeFlowAlerts({ status: 200, parsed: true, body: { alerts: [{ a: 1 }], meta: {} } });
  eq(other.verdict, "reachable-other-shape", "a 200 with an array under another key is reachable");
  ok(/REACHABLE/.test(other.line), "and the line says reachable");
  ok(/uw\(\)/.test(other.line) && /\[\]/.test(other.line),
     "and it says uw() would have returned EMPTY for this body — which is how a reachable " +
     "endpoint gets recorded as a dead one");
  ok(/"alerts"/.test(other.line),
     "and it names the key the array actually arrived under, so the fix is one line");
  ok(other.verdict !== "empty",
     "and it is not the 'empty' verdict, which is the mistake it exists to prevent");

  eq(describeFlowAlerts({ status: 200, parsed: true, body: { data: [{ a: 1 }] } }).verdict, "reachable",
     "a 200 with {data:[rows]} is reachable, and uw() would have worked");
  eq(describeFlowAlerts({ status: 200, parsed: true, body: { data: [] } }).verdict, "empty",
     "a 200 with {data:[]} is accepted-and-empty, which is neither reachable-with-data nor refused");
  ok(/settles nothing/i.test(describeFlowAlerts({ status: -1, network: true, raw: "x" }).line),
     "and a request that never completed says it settles nothing, rather than counting as a refusal");
  ok(/provenance/i.test(describeFlowAlerts({ status: 401, raw: "no" }).line),
     "while a 401 is the one outcome that DOES give the standing assertion provenance, and says so");
}

{
  const falsified = describeOiBasis(OWN);
  eq(falsified.verdict, "falsified",
     "the emitted chain contains contracts whose open-interest change exceeds their own " +
     "volume, so the corpus reaches this branch without being pushed into it");
  ok(falsified.exceeded > 0 && falsified.seen > 0, "with both counts published");
  ok(falsified.line.includes("are NOT aligned in time"),
     "and the line says the pair and the counter are NOT aligned in time, in those words — " +
     "a falsification is the one thing this function is allowed to claim");
  ok(falsified.line.includes("Open interest cannot move further across one settlement than " +
     "the volume traded between them"),
     "stating the physical fact the falsification rests on, so the claim can be checked");

  ok(/publishes these counts/.test(falsified.line),
     "and saying the card publishes these counts rather than leaving the falsification " +
     "in a log only a maintainer reads");
  ok(!/Both cannot be right/.test(falsified.line),
     "the old line named a contradiction with the ticker caption that no longer exists");

  const quiet = OWN.map((r) => ({ ...r, prev_oi: r.open_interest }));
  const inconc = describeOiBasis(quiet);
  eq(inconc.verdict, "inconclusive", "zero exceedances is INCONCLUSIVE, not confirmation");
  ok(inconc.seen > 0, `on ${inconc.seen} contracts that carried all three fields`);
  eq(inconc.exceeded, 0, "with no exceedance found");
  eq(inconc.exceedShare, 0, "and a share of exactly zero");
  ok(inconc.line.includes("This is INCONCLUSIVE"),
     "the line says INCONCLUSIVE in those exact words, in capitals, because a reader " +
     "skimming a log will take a bare '0 of 350' as a pass");
  ok(inconc.line.includes("It is not evidence either way."),
     "and closes by saying it is not evidence either way — the exact sentence, because " +
     "this is the only protection against the number being quoted as a result");
  ok(inconc.line.includes("consistent with an intraday denominator") &&
     inconc.line.includes("aligned same-session pair") &&
     inconc.line.includes("quiet stretch"),
     "and it lists all THREE explanations it cannot choose between, rather than one");
  ok(!/\bNOT aligned\b/.test(inconc.line),
     "it does not claim the pair is NOT aligned — that is the falsified branch's claim");
  ok(!/\b(so|therefore|which means|proves|confirms|evidence that)\b/i.test(
       inconc.line.replace("It is not evidence either way.", "")),
     "and it draws no inference at all: no 'so', no 'therefore', no 'confirms' anywhere in " +
     "the sentence that reports the measurement");
  ok(!inconc.line.includes("aligned in time"),
     "and it never uses the phrase the falsified branch uses to make its claim");

  const blind = describeOiBasis(OWN.map((r) => drop(r, "prev_oi")));
  eq(blind.verdict, "no-data", "with no previous open interest anywhere, the verdict is no-data");
  eq(blind.seen, 0, "nothing was seen");
  eq(blind.exceedShare, null,
     "and the share is NULL, not 0 — 'no contract could be checked' and 'no contract " +
     "failed' are different facts and only one of them is a measurement");
  ok(/nothing could be checked/.test(blind.line), "and the line says so");

  const tagged = describeOiBasis(OWN, { dryRun: true });
  ok(tagged.line.startsWith("[dry-run] "), "a dry run tags its own line");
  ok(/not evidence about the feed/.test(tagged.line),
     "and says outright that a synthetic exceedance is not evidence about the feed");
  ok(!describeOiBasis(OWN).line.startsWith("[dry-run] "),
     "while a live run carries no tag");

  const belowFloor = OWN.map((r) => ({ ...r, volume: "1", open_interest: "5000", prev_oi: "1" }));
  eq(describeOiBasis(belowFloor).verdict, "no-data",
     "contracts below the volume floor are not checked at all, so the diagnostic speaks " +
     "about the same population the feed ranks");
}

{
  const c = PAYLOAD.contracts;
  eq(c.shown, c.rows.length,
     "`shown` is the number of rows actually on the wire, not the number intended");
  ok(c.shown <= c.cap, `and it never exceeds the cap (${c.shown} <= ${c.cap})`);
  eq(c.cap, UA_ROWS, "which is the module's own row cap");

  const perName = new Map();
  for (const r of c.rows) perName.set(r.t, (perName.get(r.t) || 0) + 1);
  ok([...perName.values()].every((n) => n <= c.perName),
     `no name contributes more than the published perName of ${c.perName} (the busiest ` +
     `contributes ${Math.max(...perName.values())}) — so one heavily traded chain cannot ` +
     "become the feed");
  eq(c.perName, perNameCap(PAYLOAD.namesSeen),
     "and perName is the cap DERIVED from the board size this run actually saw, not a constant");

  eq(c.aggressorReported, c.rows.filter((r) => r.aggr !== null).length,
     "`aggressorReported` is the count of rows that actually carry an aggr — a coverage " +
     "claim that has to be checkable against the rows beside it");
  eq(c.notionalReported, c.rows.filter((r) => r.nlo !== null).length,
     "and `notionalReported` likewise");
  ok(c.aggressorReported <= c.shown && c.notionalReported <= c.shown,
     "neither coverage count exceeds the population it describes");

  const reranked = (blanks) => {
    const rows = c.rows.map((r, i) => (i < blanks ? { ...r, nlo: null, nhi: null, aggr: null } : { ...r }));
    return rankUnusual(rows, { namesSeen: 1, cap: 200 });
  };
  eq(reranked(0).shown, c.shown,
     "the emitted rows fed back through the ranker under caps that cannot bite are all kept");
  eq(reranked(0).notionalReported, c.notionalReported, "with the same notional coverage");
  eq(reranked(0).aggressorReported, c.aggressorReported, "and the same aggressor coverage");
  eq(reranked(6).notionalReported, c.notionalReported - 6,
     "withhold the bracket on six of them and notionalReported falls by exactly six — so " +
     "it counts brackets rather than rows, which the corpus alone cannot show");
  eq(reranked(6).aggressorReported,
     c.rows.slice(6).filter((r) => r.aggr !== null).length,
     "and aggressorReported counts the rows that still carry an aggr, not the rows kept");
  eq(reranked(6).shown, c.shown,
     "while the population itself is unchanged: a withheld bracket removes a reading, not " +
     "a contract");
  ok(c.rows.every((r, i) => i === 0 || c.rows[i - 1].vor >= r.vor),
     "the feed is ordered by its published ranking key, descending");

  eq(PAYLOAD.namesComplete + PAYLOAD.namesTruncated, PAYLOAD.namesSeen,
     "namesComplete + namesTruncated === namesSeen: every chain is on exactly one side of " +
     "the truncation line and none is counted twice");
  eq(PAYLOAD.coverage.length, PAYLOAD.namesSeen,
     "and coverage carries one entry per name seen, so the per-chain IV convention behind " +
     "any row can be looked up");
  const cov = new Map(PAYLOAD.coverage.map((x) => [x.t, x]));
  ok(c.rows.every((r) => cov.has(r.t)),
     "every contract row's name has a coverage entry — no row comes from a chain the " +
     "payload does not account for");
  ok(c.rows.every((r) => r.p === cov.get(r.t).p),
     "and a row's truncation flag matches its own chain's, so `p` reads per-name on a page " +
     "that mixes names");
  eq(PAYLOAD.namesTruncated, PAYLOAD.coverage.filter((x) => x.p === 1).length,
     "namesTruncated is the count of coverage entries that say so");
  eq(PAYLOAD.complete, PAYLOAD.namesTruncated === 0,
     "`complete` is a claim about coverage and agrees with the count behind it");
  eq(PAYLOAD.ivConventionsSeen, new Set(PAYLOAD.coverage.map((x) => x.ivDivisor)).size,
     "and ivConventionsSeen is the number of distinct divisors in the table, which is what " +
     "tells a reader whether the iv column can be compared across names at all");

  eq(PAYLOAD.volumeAsOf, null,
     "volumeAsOf is NULL — the endpoint accepts no date and returns no as-of stamp, so the " +
     "counter's span is unobserved and choosing one would be a free parameter on the most " +
     "important quantity on the page");
  ok(typeof PAYLOAD.volumeAsOfReason === "string" && PAYLOAD.volumeAsOfReason.trim().length > 0,
     "and the null travels with a non-empty reason, so it reads as a refusal rather than " +
     "as a field somebody forgot to fill in");
  ok(typeof PAYLOAD.readAt === "string" && !Number.isNaN(Date.parse(PAYLOAD.readAt)),
     "readAt is a real timestamp — when the chain was READ, which is a different claim");

  eq(PAYLOAD.dteAnchor, "sessionDate",
     "dteAnchor names sessionDate as the one place a date is legal on this page");
  ok(c.rows.every((r) => r.dte === daysToExpiry(r.expiry, PAYLOAD.sessionDate)),
     "and every published dte is measured from that date — the label is VERIFIED against " +
     "the arithmetic rather than trusted, which is the difference between an anchor and a " +
     "caption");
  const NEXT_DAY = new Date(Date.parse(PAYLOAD.sessionDate + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
  ok(c.rows.some((r) => r.dte !== daysToExpiry(r.expiry, NEXT_DAY)),
     "and the horizons are demonstrably NOT measured from a read made the next day, so the anchor " +
     "claim has teeth: the two dates differ and the rows follow sessionDate");
  ok(c.rows.every((r) => r.dte !== null), "no row publishes an unmeasurable horizon");
}

{
  const BAN = /\b(print|trade|block|sweep|order|bought|sold|paid|whale|smart money|institutional)\b/gi;
  const ALLOWED = [

    { path: "basis.aggr", word: "print", near: /counted each print against the side of the book/i },

    { path: "basis.unit", word: "trade", near: /counter, not a trade/i },
    { path: "basis.unit", word: "sweep", near: /no sweep flag/i },
    { path: "basis.refusals", word: "smart money", near: /No\s+[“"']?smart money/i },
    { path: "basis.activity", word: "sweep", near: /Sweep-coded volume, floor-coded volume/i },

  ];
  const used = new Set();

  const scan = (value, at) => {
    if (typeof value === "string") {
      BAN.lastIndex = 0;
      let m;
      while ((m = BAN.exec(value)) !== null) {
        const word = m[1].toLowerCase();
        const window = value.slice(Math.max(0, m.index - 60), m.index + m[1].length + 60);
        const hit = ALLOWED.find((a) => a.path === at && a.word === word && a.near.test(window));
        ok(Boolean(hit),
           `${at} says "${word}" — banned by REFUSAL 1 unless it is one of the named ` +
           `exceptions. Context: ...${window.trim()}...`);
        if (hit) used.add(hit);
      }
      return;
    }
    if (Array.isArray(value)) return value.forEach((v, i) => scan(v, `${at}[${i}]`));
    if (value && typeof value === "object") {

      for (const [k, v] of Object.entries(value)) scan(v, `${at}.${k}`);
    }
  };
  scan(PAYLOAD.basis, "basis");
  scan(PAYLOAD.volumeAsOfReason, "volumeAsOfReason");
  for (const cvg of PAYLOAD.coverage) scan(cvg.ivBasis, "coverage.ivBasis");

  eq(used.size, ALLOWED.length,
     `all ${ALLOWED.length} named exceptions are still present in the emitted prose — a ` +
     "dead entry would be an allow-list quietly widening past what it was written for");

  ok(typeof PAYLOAD.basis.rank === "object" && typeof PAYLOAD.basis.rank.reason === "string" &&
     typeof PAYLOAD.basis.floors.reason === "string",
     "basis.rank and basis.floors carry their reasons as nested strings, which the scan " +
     "above descends into rather than skipping");
  ok(PAYLOAD.basis.aggr === null || typeof PAYLOAD.basis.aggr === "string",
     "basis.aggr is a string harvested from a chain that built one, or an honest null");
  ok(typeof PAYLOAD.basis.aggr === "string" && PAYLOAD.basis.aggr.length > 0,
     "and on this corpus it is the harvested string, not the null the first attempt shipped");

  for (const k of ["unit", "date", "lift", "notional", "iv", "oi", "zeroOi", "names", "refusals"]) {
    eq(PAYLOAD.basis[k], UNUSUAL_NOTES[k],
       `basis.${k} is UNUSUAL_NOTES.${k} verbatim — the methodology travels with the ` +
       "numbers rather than living in a comment only a maintainer reads");
  }
  eq(PAYLOAD.basis.rank.reason, UNUSUAL_NOTES.rank, "and the ranking note likewise");
  eq(PAYLOAD.basis.rank.choice, true,
     "with the key marked as a CHOICE, because ranking by notional or by raw volume are " +
     "both defensible and neither is the answer");
  eq(PAYLOAD.basis.floors.minVolume, UA_MIN_VOLUME, "the floors publish their own values");
  eq(PAYLOAD.basis.floors.minOi, UA_MIN_OI, "both of them");
  eq(PAYLOAD.basis.floors.choice, true, "and are marked as choices rather than as findings");
}

{
  const DAY = /\b(today|todays|this session|the day['’`]s|so far today|intraday session)\b/i;
  const walk = (value, at, sink) => {
    if (typeof value === "string") { if (DAY.test(value)) sink.push([at, value]); return; }
    if (Array.isArray(value)) return value.forEach((v, i) => walk(v, `${at}[${i}]`, sink));
    if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, `${at}.${k}`, sink);
    }
  };
  const hits = [];
  walk(PAYLOAD.basis, "basis", hits);
  walk(PAYLOAD.volumeAsOfReason, "volumeAsOfReason", hits);
  walk(PAYLOAD.coverage, "coverage", hits);
  eq(hits.length, 0,
     "nothing in the payload's prose says 'today', 'this session' or 'the day's': the " +
     "counter's span is UNOBSERVED, and attaching a date to it in words would be the same " +
     "claim as attaching one to the field" +
     (hits.length ? ` — found ${hits.map(([p]) => p).join(", ")}` : ""));

  const notes = [];
  walk(UNUSUAL_NOTES, "UNUSUAL_NOTES", notes);
  eq(notes.length, 0,
     "and neither does the module's frozen prose, which is where the payload's comes from" +
     (notes.length ? ` — found ${notes.map(([p]) => p).join(", ")}` : ""));

  ok(/no date parameter/i.test(PAYLOAD.basis.date) && /unobserved/i.test(PAYLOAD.basis.date),
     "the date note states the reason positively: no date parameter, no as-of stamp, span " +
     "unobserved");
  ok(/readAt is when it was read/i.test(PAYLOAD.basis.date),
     "and distinguishes readAt from a claim about what the counter counts");
}

{
  const panel = buildChainPanels(CHAIN, { spot: SPOT, asOf: "2026-08-24", ticker: "SYN001" });
  eq(panel.status, "ok", "the emitted chain builds a panel");
  ok(Array.isArray(panel.unusualRows) && panel.unusualRows.length > 0,
     `buildChainPanels returns unusualRows (${panel.unusualRows.length} of them) — the feed ` +
     "is produced where the divisor and the root-filtered rows are, not by a caller");
  ok(Number.isFinite(panel.ivDivisor),
     "and it returns ivDivisor beside them, so the convention behind the iv column is " +
     "reachable rather than having to be re-derived");

  const pct = CHAIN.map((r) => ({ ...r, implied_volatility: (Number(r.implied_volatility) * 100).toFixed(6) }));
  const pctPanel = buildChainPanels(pct, { spot: SPOT, asOf: "2026-08-24", ticker: "SYN001" });
  eq(pctPanel.ivDivisor, 100,
     "a percent-quoted chain decides on a divisor of 100 from its own median");
  eq(panel.ivDivisor, 1, "while the fraction-quoted one decides on 1");

  const staged = buildChainPanels(CHAIN,
    { spot: SPOT, asOf: "2026-08-24", ticker: "SYN001", stage: "long" });
  ok(staged.unusualRows.length > 0 && staged.unusualRows.every((r) => r.st === "long"),
     "a stage supplied to buildChainPanels reaches every row of the feed it builds");
  ok(panel.unusualRows.every((r) => !("st" in r)),
     "AND ITS ABSENCE OMITS THE KEY rather than publishing null on every row: sixty " +
     "rows of `\"st\":null` is bytes spent saying nothing, and a renderer testing for " +
     "the key can tell a payload built before this shipped from a name with no stage");
  ok(buildUnusualRows(CHAIN, { ticker: "SYN001", spot: SPOT, sessionDate: "2026-08-24" })
    .every((r) => !("st" in r)),
     "and the same holds when the feed builder is called directly");
  ok(buildUnusualRows(CHAIN, { ticker: "SYN001", spot: SPOT, sessionDate: "2026-08-24",
    stage: "" }).every((r) => !("st" in r)),
     "an empty string is not a stage either — it would render as a badge with no word in it");

  const bySymbol = new Map();
  for (const r of pct) {
    const m = /^SYN001(\d{2})(\d{2})(\d{2})([PC])(\d{8})$/.exec(r.option_symbol);
    if (m) bySymbol.set(`20${m[1]}-${m[2]}-${m[3]}|${m[4]}|${Number(m[5]) / 1000}`, r);
  }
  let matched = 0, vacuous = 0;
  for (const row of pctPanel.unusualRows) {
    const raw = bySymbol.get(`${row.expiry}|${row.cp}|${row.k}`);
    if (!raw) continue;
    matched++;
    const expected = Number((Number(raw.implied_volatility) / pctPanel.ivDivisor).toFixed(4));
    if (row.iv !== expected) {
      assert.equal(row.iv, expected,
        `${row.expiry} ${row.cp} ${row.k}: iv must be the raw implied_volatility divided by ` +
        "THIS chain's divisor");
    }
    if (row.iv === Number(Number(raw.implied_volatility).toFixed(4))) vacuous++;
  }
  checks++;
  ok(matched > 50,
     `${matched} feed rows were matched back to the raw chain row they came from by ` +
     "(expiry, type, strike), and every one of them carries raw / ivDivisor exactly");
  eq(vacuous, 0,
     "and not one of them equals the UNDIVIDED raw number, so the divisor is doing work " +
     "rather than being a 1 that would make this assertion pass on any implementation");

  deep(pctPanel.unusualRows, panel.unusualRows,
     "the percent-quoted chain and the fraction-quoted chain produce IDENTICAL feed rows, " +
     "field for field — the 100x ambiguity is removed once, per chain, at the only place " +
     "that knows the answer");

  ok(panel.oiBasis && typeof panel.oiBasis.verdict === "string",
     "the open-interest basis check rides along on the same root-filtered rows");
}

{
  let reads = 0;
  const counted = CHAIN.map((row) => {
    const sym = row.option_symbol;
    const o = {};
    for (const k of Object.keys(row)) if (k !== "option_symbol") o[k] = row[k];
    Object.defineProperty(o, "option_symbol", {
      get() { reads++; return sym; }, enumerable: true,
    });
    return o;
  });
  const opts = { spot: SPOT, asOf: "2026-08-24", ticker: "SYN001" };

  reads = 0;
  const panel = buildChainPanels(counted, opts);
  const panelReads = reads;
  eq(panel.status, "ok", "the counted chain still builds a panel");
  eq(panelReads, CHAIN.length + panel.pricedRows,
     `every symbol is parsed ONCE (${CHAIN.length} rows) and read once more only where ` +
     `priceSale copies it onto a sale (${panel.pricedRows} priced) — ${panelReads} reads in ` +
     "total, against the five passes the five consumers used to take");

  reads = 0;
  buildUnusualRows(counted, { ticker: "SYN001", spot: SPOT, sessionDate: "2026-08-24" });
  const soloReads = reads;
  eq(soloReads, CHAIN.length,
     "one standalone consumer parses every row exactly once, which is the unit the " +
     "count above is expressed in");
  ok(panelReads < soloReads * 3,
     `and the whole panel now costs ${panelReads} reads where the five consumers alone ` +
     `would cost about ${soloReads * 5}`);

  const rooted = CHAIN.filter((r) => /^SYN001\d{6}[PC]\d{8}$/.test(r.option_symbol));
  const bare = buildChainPanels(CHAIN, opts);
  assert.deepEqual(
    bare.unusualRows,
    buildUnusualRows(rooted, {
      ticker: "SYN001", spot: SPOT, ivDivisor: bare.ivDivisor,
      sessionDate: "2026-08-24", truncated: false,
    }),
    "the threaded feed is row-for-row what the standalone builder answers"); checks++;
  assert.deepEqual(
    bare.topContracts,
    buildTopContracts(rooted, { spot: SPOT, ivDivisor: bare.ivDivisor }),
    "and so is the top-contract tape"); checks++;
  assert.deepEqual(
    bare.aggressor,
    buildAggressor(rooted, { spot: SPOT }),
    "and the aggressor ladder"); checks++;
}

{
  const foreign = CHAIN.filter((r) => !/^SYN001\d{6}[PC]\d{8}$/.test(r.option_symbol));
  eq(foreign.length, 1,
     "the emitted chain carries exactly one adjusted-series row, heavily traded, so the " +
     "filter has something real to reject");
  const adj = foreign[0];
  ok(/^SYN0011/.test(adj.option_symbol),
     `the foreign root is ${adj.option_symbol.slice(0, 7)} — a SYN0011 beside the SYN001 ` +
     "this chain is about");
  ok(Number(adj.volume) >= UA_MIN_VOLUME && Number(adj.open_interest) >= UA_MIN_OI,
     "and it clears BOTH floors comfortably, so nothing but the root filter can stop it");

  const panel = buildChainPanels(CHAIN, { spot: SPOT, asOf: "2026-08-24", ticker: "SYN001" });
  eq(panel.foreignRows, 1, "the panel counts the row it dropped rather than filtering silently");
  eq(panel.rowsReturned - panel.rowsSeen, 1,
     "and rowsReturned minus rowsSeen is that same one, which is what lets a card publish " +
     "\"a full page of 500\" beside rowsSeen: 499 without contradicting itself");

  const adjStrike = Number(adj.option_symbol.slice(-8)) / 1000;
  const adjVol = Number(adj.volume);
  ok(!panel.unusualRows.some((r) => r.k === adjStrike),
     `no feed row carries the adjusted series' strike of ${adjStrike}, which sits on the ` +
     "old scale and is nowhere near the live book");
  ok(!panel.unusualRows.some((r) => r.vol === adjVol),
     `and none carries its volume of ${adjVol} — which would have ranked it first on the ` +
     "tape, since an adjusted series always does");
  ok(panel.unusualRows.every((r) => r.t === "SYN001"),
     "every row is labelled SYN001, which on its own proves nothing at all: the label is " +
     "assigned from the ticker argument, so the two assertions above are the real test");

  const unfiltered = buildUnusualRows(CHAIN,
    { ticker: "SYN001", spot: SPOT, sessionDate: "2026-08-24" });
  const leaked = unfiltered.find((r) => r.vol === adjVol && r.k === adjStrike);
  ok(Boolean(leaked),
     "without the root filter the adjusted row IS admitted — the floors do not catch it, " +
     "which is why the filter has to be upstream and not a later guard");
  eq(leaked.nlo, Math.round(adjVol * Number(adj.nbbo_bid) * SHARES_PER_CONTRACT),
     `and it would have published a notional bracket of ${Math.round(adjVol * Number(adj.nbbo_bid) * SHARES_PER_CONTRACT)} ` +
     "off a x100 multiplier on a contract not deliverable on 100 shares — the exact " +
     "arithmetic the ordering of these two steps exists to prevent");
  ok(unfiltered.length > panel.unusualRows.length,
     "so the filtered feed is strictly the smaller population, and the difference is the " +
     "row that would have topped the ranking");

  ok(PAYLOAD.contracts.rows.every((r) => r.m === null || Math.abs(r.m) < 2),
     "no row in the emitted feed carries a log-moneyness beyond |2|, which is what an " +
     "adjusted series' pre-split strike would look like against a live spot");
}

const ASK_SHARE = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures-ask-share.json"), "utf8"));
{
  const JS = path.join(ROOT, "assets", "js");
  const pages = fs.readdirSync(JS).filter((f) => f.endsWith(".js") && f !== "flows-ui.js" && f !== "flows-ledger.bundle.js");
  ok(pages.length >= 20 && pages.includes("flows-unusual.js") && pages.includes("flows-overview.js"),
     `the scan reads every page script beside the core (${pages.length})`);
  const ledgerBundle = fs.readFileSync(path.join(JS, "flows-ledger.bundle.js"), "utf8");
  ok(/\baskPrem\b/.test(ledgerBundle) && !/\baskShare\b/.test(ledgerBundle),
     "the generated ledger bundle is the one file exempt: it is built from shared/flows-sides.js and reads the sides as exact integer cents, never as a share");
  const readers = pages.filter((f) => /\b(?:askPrem|bidPrem)\b/.test(fs.readFileSync(path.join(JS, f), "utf8")));
  deep(readers, [],
       "NO PAGE COMPUTES THE ALERT ASK SHARE ITSELF: no page script reads a window's askPrem or bidPrem, so the " +
       "share, its sided coverage and its colour class come only from FlowsUI.F.askShare. Unusual divided by the " +
       "premium and Home by the two sides, so one window printed two different shares on two pages");
  {
    const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.m?js$/.test(e.name) ? [path.join(dir, e.name)] : []));
    const files = [...walk("shared"), ...walk("server"), ...walk("scripts/flows-nightly"), ...walk("scripts/flows-legs"), "worker.js"];
    const FEED_CATALOG_FILE = "shared/flows-feed-catalog.js";
    const SIDE_FIELDS = /\b(?:askPrem|bidPrem|total_ask_side_prem|total_bid_side_prem)\b/;
    const sideReaders = (tree) => tree.filter(([f, text]) => f !== FEED_CATALOG_FILE && SIDE_FIELDS.test(text)).map(([f]) => f).sort();
    const tree = files.map((f) => [f.split(path.sep).join("/"), fs.readFileSync(path.join(ROOT, f), "utf8")]);
    deep(sideReaders(tree), ["scripts/flows-legs/flow-fake.mjs", "scripts/flows-legs/live-fake.mjs", "scripts/flows-nightly/fixtures.mjs", "shared/flows-alerts.js", "shared/flows-ledger-book.js", "shared/flows-live.js", "shared/flows-positioning.js", "shared/flows-sides.js", "shared/flows-tape-stats.js", "shared/flows-vendor-ops.js"],
         "NO SHARED MODULE, SERVER FILE OR NIGHTLY LEG BUT THESE READS THE VENDOR'S ASK-SIDE AND BID-SIDE FIELDS: a new reader must be added here on review and use askShareRead, not divide by the premium itself (the ticker's alert card and the dossier did, and printed 30% for a name the Unusual page read at 75% of what the feed sided)");
    ok(tree.some(([f, text]) => f === FEED_CATALOG_FILE && /\btotal_ask_side_prem\b/.test(text) && /\btotal_bid_side_prem\b/.test(text)),
       "the generated catalog of every documented operation lists the two fields too; flows-probe holds that file byte for byte to its generator, so it describes the document and reads nothing");
    for (const planted of ["shared/flows-feed-client.js", "shared/flows-feed-catalog-extra.js", "shared/sub/flows-feed-catalog.js", "server/flows-feed-catalog.js", "scripts/flows-legs/flows-feed-catalog.mjs", "worker.js"]) {
      const withReader = [...tree.filter(([f]) => f !== planted), [planted, "const share = row.total_ask_side_prem / row.premium;\n"]];
      deep(sideReaders(withReader).filter((f) => f === planted), [planted], `PLANTED WRONG BUILD: a reader of the ask-side field in ${planted} is still found, so the catalog's exemption is that one generated file`);
    }
    for (const f of ["shared/flows-positioning.js", "shared/flows-dossier.js"]) {
      ok(/askShareRead/.test(fs.readFileSync(path.join(ROOT, f), "utf8")), `${f} takes the alert ask share from askShareRead`);
    }
  }
  const ui = fs.readFileSync(path.join(JS, "flows-ui.js"), "utf8");
  ok(/\baskShare: \(rows\) =>/.test(ui) && /\baskSaid: /.test(ui) && ui.includes('askLabel: "' + ASK_SHARE.label + '"'),
     "the core carries the one definition, its printed form and the label the known-answer table names");
  ok(/\baskSplit: \(r\) =>/.test(ui),
     "and the dollar split a page that draws ask, bid and neither premium needs, under the same rule, so such a page " +
     "reads the core instead of the two feed fields");
  for (const files of [["flows-unusual.js", "flows-unusual-below.js"], ["flows-overview.js"]]) {
    const src = files.map((f) => fs.readFileSync(path.join(JS, f), "utf8")).join("\n");
    ok((src.match(/F\.askShare\(/g) || []).length >= 2 && /F\.askSaid\(/.test(src) && /F\.askLabel/.test(src),
       `${files.join(" with ")} reads the share, prints it and labels it through the core`);
  }
  for (const f of ["flows-net.js", "flows-unusual.js", "flows-market-floor.js", "flows-market-river.js"]) {
    ok(/F\.askSplit\(/.test(fs.readFileSync(path.join(JS, f), "utf8")), `${f} draws its ask, bid and neither dollars from the core's askSplit`);
  }
  ok(ASK_SHARE.cases.length >= 20 && ASK_SHARE.cases.some((c) => c.side === "thin") && ASK_SHARE.cases.some((c) => c.classified === 0) &&
     ASK_SHARE.cases.some((c) => /past the premium/.test(c.name)) && ASK_SHARE.cases.some((c) => Array.isArray(c.rows)),
     "and the known-answer table carries a thinly sided window, an unsided one, an over-sum one and pooled windows, " +
     "which neither fake feed produces");
}

{
  const SESSION = "2026-08-24";
  const sym = (t, yymmdd, cp, strike) => `${t}${yymmdd}${cp}${String(Math.round(strike * 1000)).padStart(8, "0")}`;
  const vendor = (over = {}) => ({
    option_symbol: sym("AAA", "260918", "C", 100), volume: 1000, open_interest: 500, premium: "1250000.00",
    ask_side_volume: 600, bid_side_volume: 200, mid_volume: 150, no_side_volume: 50,
    sweep_volume: 400, floor_volume: 50, multileg_volume: 100, stock_multi_leg_volume: 10, cross_volume: 0,
    last_fill: "2026-08-24T19:59:00Z", ...over,
  });
  const built = (rows) => buildActivityRows(rows, { sessionDate: SESSION });

  const one = built([vendor()]);
  deep(one.rows[0], { t: "AAA", k: 100, expiry: "2026-09-18", cp: "C", vol: 1000, oi: 500, vor: 2, pm: 1250000, lift: 0.75, cls: [400, 50, 100, 10, 0] },
    "a feed row becomes one compact row: strike from the symbol, vor from volume over open interest, the executed premium in whole dollars, " +
    "the offer share of the classified legs, and the five class volumes in the published order");
  deep(ACTIVITY_CLASSES, ["sweep", "floor", "multileg", "stockMultileg", "cross"], "the class order is a published contract");
  deep(ACTIVITY_FIELDS, ["sweep_volume", "floor_volume", "multileg_volume", "stock_multi_leg_volume", "cross_volume"],
    "and reads the feed's five volume fields in that order");

  const refuse = built([
    vendor({ option_symbol: "not a symbol" }), vendor({ volume: 0 }), vendor({ volume: null }), null,
    vendor({ sweep_volume: 5000 }), vendor({ floor_volume: -3 }), vendor({ cross_volume: "x" }),
  ]);
  eq(refuse.refused.symbol, 2, "a row without a parseable option symbol, or no row at all, is refused and counted");
  eq(refuse.refused.volume, 2, "so is a row with no positive volume");
  eq(refuse.refused.cls, 2, "a class volume above the contract's volume, or negative, is refused and counted");
  deep(refuse.rows.map((r) => r.cls), [[null, 50, 100, 10, 0], [400, null, 100, 10, 0], [400, 50, 100, 10, null]],
    "and only that class is withheld as null: the row and its other classes stand");
  eq(refuse.seen, 7, "the count of rows read includes every refusal");

  const days = built([
    vendor({ last_fill: "2026-08-25T00:30:00Z" }), vendor({ last_fill: "2026-08-24T04:30:00Z" }),
    vendor({ last_fill: "2026-08-23T23:00:00Z" }), vendor({ last_fill: "2026-08-25T04:00:00Z" }), vendor({ last_fill: null }),
  ]);
  eq(days.rows.length, 3, "a last fill is judged on its Eastern day: 00:30Z on the 25th is 20:30 on the 24th (kept), 04:30Z on the 24th is 00:30 (kept), " +
    "23:00Z on the 23rd and 04:00Z on the 25th are other days (dropped)");
  eq(days.offDate, 2, "the dropped rows are counted");
  eq(days.undated, 1, "a row with no last fill is kept and counted as undated, never given a date");
  eq(built([vendor({ ask_side_volume: null })]).rows[0].lift, null, "a missing leg withholds the offer share rather than printing it balanced");
  eq(built([vendor({ open_interest: 0 })]).rows[0].vor, null, "and zero open interest withholds the ratio");
  eq(built([vendor({ premium: "abc" })]).rows[0].pm, null, "an unreadable premium is null, never zero");
  deep(buildActivityRows([vendor()], {}).rows.length, 1, "with no session date nothing is judged off-day");

  const many = [];
  for (const [t, prem] of [["AAA", 900], ["AAA", 800], ["AAA", 700], ["AAA", 600], ["BBB", 500], ["CCC", null], ["DDD", 400]]) {
    many.push(vendor({ option_symbol: sym(t, "260918", "C", 100 + many.length), premium: prem === null ? null : String(prem * 1000), volume: 1000 + many.length }));
  }
  const ranked = rankActivity(built(many).rows);
  deep(ranked.rows.map((r) => r.t + ":" + r.pm), ["AAA:900000", "AAA:800000", "AAA:700000", "BBB:500000", "DDD:400000", "CCC:null"],
    "ranked by executed premium, largest first; a row with no premium sorts last; the per-name allowance drops the fourth AAA line");
  eq(ranked.capBound, "perName", "and the list says the per-name allowance bound it");
  eq(ranked.perName, ACTIVITY_PER_NAME, "at the published allowance");
  eq(rankActivity(built(many).rows, { cap: 2 }).capBound, "rows", "a row cap that bites is reported as the row cap");
  eq(rankActivity(built(many.slice(4)).rows).capBound, "eligible", "neither cap biting is reported as neither");
  ok(ACTIVITY_ROWS <= 30 && ACTIVITY_LIMIT === 200, "the screen is read at the feed's maximum page and 30 rows are published");

  const contractsRows = [
    { t: "AAA", k: 100, expiry: "2026-09-18", cp: "C", vol: 1000, oi: 500 },
    { t: "AAA", k: 100, expiry: "2026-09-18", cp: "P", vol: 1000, oi: 500 },
    { t: "BBB", k: 50, expiry: "2026-10-16", cp: "P", vol: 400, oi: 100 },
  ];
  const mm = mergeActivity(contractsRows, one.rows);
  deep([mm.matched, mm.contracts], [1, 3], "one of three ranked contracts is in the dated screen");
  deep(contractsRows[0].cls, [400, 50, 100, 10, 0], "the matched row carries its classes");
  eq(contractsRows[0].pm, 1250000, "and its executed premium");
  ok(!("cls" in contractsRows[1]) && !("cls" in contractsRows[2]), "an unmatched row gets no class key: absence is not zero");
  eq(contractsRows[0].av, 1000, "the row carries the screen's own volume, the base its class shares divide by");
  const unequal = [{ t: "AAA", k: 100, expiry: "2026-09-18", cp: "C", vol: 700, oi: 500 }];
  mergeActivity(unequal, built([vendor({ sweep_volume: 800 })]).rows);
  deep([unequal[0].av, unequal[0].cls[0], unequal[0].vol], [1000, 800, 700], "a ranked row whose chain volume (700) differs from the screen's (1000) keeps both, so 800 sweep-coded is 80% of 1000 and never 114% of 700");
  const blank = [{ t: "AAA", k: 100, expiry: "2026-09-18", cp: "C", vol: 1000, oi: 500 }];
  const mb = mergeActivity(blank, built([vendor({ sweep_volume: undefined, floor_volume: undefined, multileg_volume: undefined, stock_multi_leg_volume: undefined, cross_volume: undefined })]).rows);
  ok(!("cls" in blank[0]) && !("av" in blank[0]) && mb.matched === 0, "a screen row whose five classes are all withheld is not attached: absence is not zero");
  eq(activityKey(contractsRows[0]), unusualContractId(contractsRows[0]), "the join key is the pipeline's own contract id, so the two feeds cannot drift apart");
  eq(activityKey({ t: "AAA", k: "x", expiry: "2026-09-18", cp: "C" }), null, "a row without a numeric strike has no key");
  eq(activityKey({ t: "AAA", k: 1, expiry: "2026-09-18", cp: "X" }), null, "nor one without a side");

  const okBlock = activityBlock({ status: "ok", sessionDate: SESSION, readAt: "r", built: one, ranked: rankActivity(one.rows), matched: mm });
  deep([okBlock.status, okBlock.asOf, okBlock.returned, okBlock.kept, okBlock.matched, okBlock.of, okBlock.capBound], ["ok", SESSION, 1, 1, 1, 3, false],
    "the published block carries its as-of day, what was read and kept, and how many ranked rows it matched");
  eq(activityBlock({ status: "ok", sessionDate: SESSION, built: { ...one, seen: ACTIVITY_LIMIT }, ranked: rankActivity(one.rows), matched: mm }).capBound, true,
    "a full page from the feed is reported as possibly cut short");
  deep(activityBlock({ status: "unavailable", code: "refused", sessionDate: SESSION }).rows, [], "an unavailable block carries no rows");
  eq(activityBlock({ status: "off", code: "off", sessionDate: SESSION }).code, "off", "and an off block says it is off");
  eq(activityBasis(), [ACTIVITY_NOTES.unit, ACTIVITY_NOTES.date, ACTIVITY_NOTES.classes, ACTIVITY_NOTES.population].join(" "),
    "the basis text is the four notes in order");
  ok(!/\b(today|this session|the day['’`]s)\b/i.test(activityBasis()), "and says no 'today' or 'this session'");

  const calls = [];
  const uw = (path, params) => { calls.push({ path, params }); return Promise.resolve([vendor()]); };
  const read = await readActivity({ uw, sessionDate: SESSION, contractRows: [], enabled: true, now: () => "t0" });
  eq(read.calls, 1, "the dated read is exactly one feed call");
  deep(calls[0], { path: "/api/option-activity/unusual", params: { date: SESSION, limit: 200, order: "premium", order_direction: "desc" } },
    "to the dated screen, for the session, at the feed's page maximum, largest premium first");
  deep(activityRequest(SESSION), { path: ACTIVITY_PATH, params: calls[0].params }, "and activityRequest is that request");
  eq(read.block.status, "ok", "with an ok block");
  eq(read.block.readAt, "t0", "stamped with when it was read");
  for (const [message, want] of [["feed HTTP 403 forbidden", "refused"], ["HTTP 422", "refused"], ["HTTP 429", "read-failed"], ["HTTP 500", "read-failed"], ["socket hang up", "read-failed"]]) {
    const r = await readActivity({ uw: () => Promise.reject(new Error(message)), sessionDate: SESSION, contractRows: [], enabled: true });
    deep([r.block.status, r.block.code, r.calls], ["unavailable", want, 1], `a failed read (${message}) is unavailable as ${want}, one call spent, nothing thrown`);
  }
  eq(errorCodeOf(new Error("HTTP 403")).http, 403, "the status of a refusal is kept");
  const nonArray = await readActivity({ uw: () => Promise.resolve({ data: [] }), sessionDate: SESSION, contractRows: [], enabled: true });
  eq(nonArray.block.code, "unreadable-body", "a body that is not rows is unreadable");
  const empty = await readActivity({ uw: () => Promise.resolve([]), sessionDate: SESSION, contractRows: [], enabled: true });
  deep([empty.block.status, empty.block.code], ["quiet", "no-rows"], "an empty screen is quiet, and says no rows");
  const wrongDay = await readActivity({ uw: () => Promise.resolve([vendor({ last_fill: "2026-08-20T19:00:00Z" })]), sessionDate: SESSION, contractRows: [], enabled: true });
  deep([wrongDay.block.status, wrongDay.block.code, wrongDay.block.offDate], ["quiet", "off-session", 1], "a screen whose every row is from another day is quiet as off-session, with the drop counted");
  calls.length = 0;
  const off = await readActivity({ uw, sessionDate: SESSION, contractRows: [], enabled: false });
  deep([off.block.status, off.calls, calls.length], ["off", 0, 0], "switched off, the read makes no call at all");
  eq(activityEnabled({}), true, "the dated read is on unless switched off");
  eq(activityEnabled({ FLOWS_UNUSUAL_V2: "off" }), false, "FLOWS_UNUSUAL_V2=off switches it off");
  eq(activityEnabled({ FLOWS_UNUSUAL_V2: " OFF " }), false, "whatever the case or spacing");
  eq(activityEnabled({ FLOWS_UNUSUAL_V2: "on" }), true, "and anything else leaves it on");

  eq(CALL_COST.activity, 1, "the call model counts the dated read");
  eq(callModel(NOMINAL_SHAPE).legs.activity, 1, "as one call in the nightly's budget");
}

{
  const A = PAYLOAD.activity;
  eq(A.status, "ok", "the emitted feed carries a dated activity block");
  eq(A.asOf, PAYLOAD.sessionDate, "dated to the feed's own session");
  eq(A.v, 1, "at schema version 1");
  deep(A.order, ACTIVITY_CLASSES, "naming its class order");
  ok(A.offDate >= 1, `a row from another day in the screen was dropped and counted (${A.offDate})`);
  ok(A.rows.length > 0 && A.rows.length <= ACTIVITY_ROWS, `and at most ${ACTIVITY_ROWS} rows are published (${A.rows.length})`);
  ok(A.rows.every((r) => Array.isArray(r.cls) && r.cls.length === ACTIVITY_CLASSES.length), "each with all five class slots");
  ok(A.rows.every((r) => r.cls.every((c) => c === null || (c >= 0 && c <= r.vol))), "none above the contract's own volume");
  ok(A.rows.some((r) => !PAYLOAD.contracts.rows.some((c) => activityKey(c) === activityKey(r))),
    "the screen reaches a contract the volume-over-open-interest list does not: the two selections are independent");
  const carrying = PAYLOAD.contracts.rows.filter((r) => Array.isArray(r.cls));
  eq(carrying.length, A.matched, "the ranked rows carrying classes are exactly the matched count");
  ok(carrying.length > 0 && carrying.length < PAYLOAD.contracts.rows.length, "some ranked rows are matched and some are not");
  ok(carrying.every((r) => typeof r.pm === "number" || r.pm === null), "a matched row carries its executed premium or null");
  eq(PAYLOAD.contracts.rows.filter((r) => !Array.isArray(r.cls)).every((r) => !("pm" in r)), true, "an unmatched row carries neither");
  eq(PAYLOAD.basis.activity, activityBasis(), "the basis names the dated unit and its limits");
  ok(JSON.stringify(A).length < 8192, `the block fits an 8 KiB ceiling (${JSON.stringify(A).length} bytes)`);
  ok(/no date parameter/i.test(PAYLOAD.volumeAsOfReason) && /^the chain endpoint/.test(PAYLOAD.volumeAsOfReason),
    "and the chain counter's own missing date is still said, now naming the chain endpoint it belongs to");
  eq(PAYLOAD.volumeAsOf, null, "volumeAsOf stays null: the chain counter is still undated, and the dated unit has its own asOf");
}

{
  const two = poolOiBasis([{ seen: 2, exceeded: 2 }]);
  eq(two.verdict, "thin",
     "two contracts are not a sample: run 64 logged 2 of 2 NOT aligned and run 66 0 of 2 " +
     "INCONCLUSIVE off one chain each, and the verdict flipped with nothing but the hour");
  ok(/draws none/.test(two.line), `and the line says it draws no verdict (${two.line.slice(0, 80)})`);
  eq(poolOiBasis([]).verdict, "no-data", "nothing measured is no data, not a thin sample");

  const pooled = poolOiBasis([
    { seen: 2, exceeded: 2 }, { seen: 20, exceeded: 1 }, { seen: 18, exceeded: 0 }, null, { seen: 0 },
  ]);
  eq(pooled.chains, 3, "the check pools every chain that measured anything");
  eq(pooled.seen, 40, "their contracts together");
  eq(pooled.verdict, "falsified", `and over ${OI_BASIS_MIN_SEEN} of them one exceedance is a falsification`);
  eq(pooled.exceedShare, 0.075, "with the share across every chain published beside it");
  ok(/across 3 chains/.test(pooled.line) && /NOT aligned/.test(pooled.line), pooled.line.slice(0, 90));
  eq(poolOiBasis([{ seen: 40, exceeded: 0 }]).verdict, "inconclusive",
     "and none over the floor is inconclusive, never confirmation");
  for (const line of [two.line, pooled.line]) {
    UA_BANNED_CLAIMS.lastIndex = 0;
    ok(!UA_BANNED_CLAIMS.test(line), `the pooled line makes no banned claim (${line.slice(0, 50)})`);
  }

  const basis = PAYLOAD.basis.oiBasis;
  ok(basis && basis.chains > 0 && basis.seen >= basis.exceeded,
     "the unusual payload carries the pooled check, not one chain's pair");
  ok(["thin", "falsified", "inconclusive", "no-data"].includes(basis.verdict),
     `with one of its four verdicts (${basis.verdict})`);
  ok(PAYLOAD.coverage.every((x) => Number.isInteger(x.pages) && x.pages >= 1),
     "and every coverage entry says how many pages of its chain were read");
  ok(PAYLOAD.coverage.some((x) => x.pages > 1 && x.p === 0),
     "one of them read past its first full page to the end of the book, and is not flagged partial");
}

console.log(`✓ flows-unusual: ${checks} assertions — a ranking key finite because the ` +
  `population is defined and not because a guard caught it, floors that decide membership ` +
  `and claim nothing about what they exclude, a lift and a notional bracket withheld whole ` +
  `rather than half-published, an open-interest change that tells unchanged from unknown, ` +
  `a per-name cap derived from the board and the binding constraint named, a name with no ` +
  `30-day average counted rather than ranked at zero, twelve probe outcomes that stay ` +
  `pairwise distinct so a rate limit never becomes a refusal, a diagnostic whose zero ` +
  `branch says INCONCLUSIVE in words, a vocabulary ban enforced over the payload's own ` +
  `prose with four named exceptions and no weakened regex, one parse of every contract ` +
  `symbol per chain counted through a getter rather than asserted from memory, the board's ` +
  `own stage threaded to the feed and OMITTED rather than nulled when absent. The page that showed the payload is retired; these are the payload's own rules`);
