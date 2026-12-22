import assert from "node:assert/strict";
import {
  buildCard, buildLevels, buildGammaProfile, buildPath, buildCongress,
  buildCalendar, buildDisplacement, buildPricedMove, buildContext, buildSurface,
  buildCohort, COHORT_ROWS, COHORT_NOTES,
  indexMarketCross, indexCrossFeed, readCrossFeed, buildMarketCross,
  measureOrder, measureOiBasis, CROSS_NOTES,
  numOrNull, polarityOf, POLARITY, pickMaxPain, pickMaxPainRow, CARD_SCHEMA_VERSION,
  HORIZON_SESSIONS, RICHNESS_LINE, lastRangeOf, expiryGammaShare, MAX_PAIN_MIN_SHARE, SPOT_EXPOSURE_PAGE,
  SURFACE_OI_LEGS, SURFACE_OI_BASIS,
} from "../shared/flows-card.js";
import { STATE_LINES } from "../shared/flows-neuron.js";
import { readFileSync, readdirSync } from "node:fs";
import { nightlySource } from "./lib/source-scan.mjs";
import { horizonMove } from "../shared/flows-features.js";
import { blackScholesGreeks } from "../shared/flows-variation.js";
import { buildAggressor } from "../shared/flows-chain.js";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const near = (a, b, eps, msg) => { assert.ok(Math.abs(a - b) <= eps, `${msg} — got ${a}, want ${b}`); checks++; };

{
  eq(numOrNull(undefined), null, "undefined is null, not zero");
  eq(numOrNull(null), null, "null is null");
  eq(numOrNull(""), null, "an empty string is null");
  eq(numOrNull("abc"), null, "an unparseable string is null");
  eq(numOrNull(NaN), null, "NaN is null");
  eq(numOrNull(Infinity), null, "Infinity is null");
  eq(numOrNull("0"), 0, "a genuine zero is still zero");
  eq(numOrNull(0), 0, "a genuine numeric zero survives");
  eq(numOrNull("12.5"), 12.5, "a numeric string parses");
}

{
  eq(polarityOf("netPutPremium"), -1,
     "THE ENTRY THIS TABLE EXISTS FOR: positive net put premium is put buying, which is bearish");
  eq(polarityOf("netCallPremium"), +1, "net call premium is bullish when positive");
  eq(polarityOf("riskReversal"), -1,
     "risk reversal is IV(put) - IV(call), so negative means calls bid and bullish");
  eq(polarityOf("netGamma"), 0, "a gamma regime has no direction of its own");
  eq(polarityOf("purity"), 0, "a confidence measure is never coloured directionally");
  eq(polarityOf("nonsense_field"), 0,
     "an unknown field is neutral rather than guessed — no call site may colour what it cannot name");
  ok(Object.isFrozen(POLARITY), "the polarity table cannot be mutated at runtime");
  ok(Object.values(POLARITY).every((v) => v === 1 || v === -1 || v === 0),
     "every polarity is exactly +1, -1 or 0");
}

{
  const l = buildLevels({ spot: 100, atr: 4, zeroGamma: 96, strikeSumCrossing: 97.5, maxPain: 105, callWall: 110, putWall: 90 });
  eq(l.status, "ok", "a complete level set resolves");
  eq(l.levels.find((x) => x.kind === "strike_sum_crossing").label, "Strike-sum crossing",
     "the cumulative strike-sum crossing keeps its own name and is never called the flip (defect 4 of the spec's list, F3)");
  eq(l.levels.find((x) => x.kind === "zero_gamma").label, "Zero-gamma level", "the true zero-gamma level is its own kind");
  ok(!l.levels.some((x) => x.kind === "gamma_flip"), "no level is published under the ambiguous gamma_flip kind");
  const wrongSide = buildLevels({ spot: 43.23, atr: 1.41, callWall: 45, putWall: 48 });
  ok(!wrongSide.levels.some((x) => x.kind === "put_wall"),
     "a put wall above spot (card B: 48 against spot 43.23) is not published as a put wall: walls come from the book on their own side of spot");
  near(l.levels[1].distPct, -0.04, 1e-9, "the zero-gamma level sits at -4%");
  near(l.levels[1].distAtr, -1, 1e-9, "and at -1 ATR");
  ok(l.levels.every((x, i, arr) => i === 0 || Math.abs(x.distPct) >= Math.abs(arr[i - 1].distPct)),
     "levels are ordered nearest-first");

  const noAtr = buildLevels({ spot: 100, atr: 0, zeroGamma: 96 });
  eq(noAtr.levels[0].distAtr, null, "with no ATR the sigma distance is null, never Infinity");
  ok(Number.isFinite(noAtr.levels[0].distPct), "but the percent distance still resolves");

  eq(buildLevels({ spot: 0 }).status, "unavailable", "no spot means no levels");
  eq(buildLevels({ spot: 100, atr: 4 }).status, "unavailable", "no levels at all is unavailable");
  ok(!("levels" in buildLevels({ spot: 0 })), "an unavailable panel carries no numbers at all");

  const csx = buildLevels({ spot: 46.305, atr: 0.9519, strikeSumCrossing: 45.5, callWall: 60, putWall: 44,
    band: { min: 32, max: 60 } });
  const cw = csx.levels.find((x) => x.kind === "call_wall");
  eq(cw.edge, "window",
     "a call wall on the last strike of the ladder (CSX 2026-09-21: 60 = bandMax, 14 ATR out) is " +
     "marked as the window's edge, not read as where the book peaks");
  eq(cw.label, "Call wall (window edge)", "in the label every reader prints");
  ok(/last strike of the open-interest book/.test(cw.note), "with the reason beside it");
  const pw = csx.levels.find((x) => x.kind === "put_wall");
  ok(!("edge" in pw) && pw.label === "Put wall", "while a wall inside the window is unmarked");
  ok(!("edge" in csx.levels.find((x) => x.kind === "strike_sum_crossing")),
     "and only a wall can sit on the edge: a crossing there is still a sign change");
  const edgeNear = buildLevels({ spot: 100, atr: 4, putWall: 98, band: { min: 98, max: 130 } });
  ok(/may sit beyond it/.test(edgeNear.lead.say),
     `a nearest level on the edge says so in the lead (${edgeNear.lead.say})`);
  ok(!("edge" in buildLevels({ spot: 100, atr: 4, callWall: 110 }).levels[0]),
     "and with no window stated nothing is marked");
}

{

  const ladder = [
    { strike: "90", call_gamma_ask: "0.6e8", call_gamma_bid: "0.4e8",
      put_gamma_ask: "-3e8", put_gamma_bid: "-2e8" },
    { strike: "100", call_gamma_ask: "1.2e8", call_gamma_bid: "0.8e8",
      put_gamma_ask: "-0.6e8", put_gamma_bid: "-0.4e8" },
    { strike: "110", call_gamma_ask: "5e8", call_gamma_bid: "4e8",
      put_gamma_ask: "-0.6e8", put_gamma_bid: "-0.4e8" },
  ];
  const g = buildGammaProfile(ladder, { spot: 100 });
  eq(g.status, "ok", "a ladder resolves");
  eq(g.flowPeakLong, 110, "the flow ladder's most positive strike is its flow long peak, not a wall");
  eq(g.flowPeakShort, 90, "and its most negative the flow short peak");
  ok(!("callWall" in g) && !("putWall" in g), "the flow ladder publishes no field named a wall (defect 4)");
  near(g.bars[0].g, -4e8, 1, "all four aggressor legs are SUMMED, not differenced");

  const wrongNames = buildGammaProfile(
    [{ strike: "100", call_gamma: "1e9", put_gamma: "-2e8" }], { spot: 100 },
  );
  ok(wrongNames.status === "unavailable" || wrongNames.bars.every((b) => b.g !== 0),
     "a row with no aggressor-split gamma is dropped, never drawn as zero gamma");

  const wide = Array.from({ length: 500 }, (_, i) => ({
    strike: String(50 + i), call_gamma_ask: "6e5", call_gamma_bid: "4e5",
    put_gamma_ask: "-1e5", put_gamma_bid: "-1e5",
  }));
  const bucketed = buildGammaProfile(wide, { spot: 200, maxBars: 60 });
  ok(bucketed.bars.length <= 60, `500 strikes reduce to at most 60 bars (${bucketed.bars.length})`);
  ok(bucketed.bucketed === true, "and the card says it was bucketed");
  eq(bucketed.strikes, 500, "while still reporting the true ladder depth");

  eq(buildGammaProfile([]).status, "unavailable", "an empty ladder is unavailable");
  eq(buildGammaProfile(null).status, "unavailable", "a null ladder is unavailable");
}

{
  const t0 = Date.parse("2026-08-24T13:30:00Z");
  const ticks = Array.from({ length: 390 }, (_, i) => ({
    tape_time: new Date(t0 + i * 60000).toISOString(),
    net_delta: "100", net_call_premium: "1000", net_put_premium: "400",
  }));
  const p = buildPath(ticks, { sessionDate: "2026-08-24" });
  eq(p.status, "ok", "a full session resolves");
  eq(p.series.length, 78, "390 minutes downsample to 78 buckets");
  eq(p.netDelta, 39000, "the series is CUMULATED, not the raw per-tick values");

  eq(p.netDeltaUnit, "delta-weighted contracts, side-signed",
     "netDelta ships the unit it is in, named from how it is summed");
  eq(p.netPremiumUnit, "US dollars, net premium, side-signed",
     "and netPremium ships its own — a ratio and a dollar sum never share a block " +
     "without their units");
  eq(p.netPremium, 390 * 600, "net premium is call buying minus put buying");
  ok(p.series[77][0] > p.series[0][0], "the cumulative curve rises across the session");
  eq(p.asOf, "2026-08-24", "the panel carries the session it describes");

  const gappy = [
    { tape_time: new Date(t0).toISOString(), net_delta: "500", net_call_premium: "0", net_put_premium: "0" },
    { tape_time: new Date(t0 + 300 * 60000).toISOString(), net_delta: "0", net_call_premium: "0", net_put_premium: "0" },
    { tape_time: new Date(t0 + 380 * 60000).toISOString(), net_delta: "100", net_call_premium: "0", net_put_premium: "0" },
  ];
  const gp = buildPath(gappy);
  ok(gp.series.every(([d]) => d >= 500 - 1e-9),
     "the running total carries forward through quiet buckets rather than dropping to zero");

  eq(p.series[77][1], p.netPremium,
     "the last bucket's premium IS the published session total — the premium leg " +
     "is a measured series, not a placeholder beside the delta one");
  ok(p.series.every((row) => Array.isArray(row) && row.length === 2),
     "every bucket is a [delta, premium] pair");
  ok(p.series[77][1] > p.series[0][1],
     "and the premium leg cumulates across the session in its own units");

  eq(p.persistence, 1,
     "a tape that moves the same way every minute has persistence 1, not an unpublished field");
  near(p.concentration, 20 / 390, 1e-9,
     "on a perfectly uniform session the busiest 5% of minutes carry 5% of the movement");
  near(p.centroid, 0.5, 1e-9, "and its movement-weighted mean minute sits at mid-session");

  const spikeTicks = Array.from({ length: 390 }, (_, i) => ({
    tape_time: new Date(t0 + i * 60000).toISOString(),
    net_delta: i === 5 ? "39000" : "0", net_call_premium: "0", net_put_premium: "0",
  }));
  const spike = buildPath(spikeTicks, { sessionDate: "2026-08-24" });
  eq(spike.netDelta, p.netDelta,
     "THE FIXTURE PAIR: one 09:35 print and a session-long worked order with the " +
     "SAME end-of-day net delta — the totals cannot tell them apart");
  eq(spike.concentration, 1,
     "but the spike put every unit of its movement in the busiest 5% of minutes");
  ok(spike.concentration > p.concentration * 10,
     "which separates it from the worked order by an order of magnitude");
  ok(spike.persistence < 0.01 && p.persistence === 1,
     "and only one of its 390 minutes moved with the day's direction");
  ok(spike.centroid < 0.05, "an early spike reports an early centroid");

  const flat = buildPath(Array.from({ length: 30 }, (_, i) => ({
    tape_time: new Date(t0 + i * 60000).toISOString(),
    net_delta: "0", net_call_premium: "0", net_put_premium: "0",
  })), { sessionDate: "2026-08-24" });
  eq(flat.status, "ok", "a motionless tape is still a tape: the panel resolves");
  eq(flat.persistence, null, "with no movement there is no direction to persist in — null, not 0");
  eq(flat.concentration, null, "and no busiest minute — null, not the flattest possible session");
  eq(flat.centroid, null, "and no weighted mean minute — null, not a confident midday");

  ok(!("persistence" in buildPath([])),
     "an unavailable path panel carries no signature fields at all, not null ones a " +
     "renderer might paint");

  eq(buildPath([]).status, "unavailable", "no tape is unavailable");
  eq(buildPath([{ tape_time: "nonsense", net_delta: "1" }]).status, "unavailable",
     "unparseable timestamps are unavailable, not an empty chart");
}

{
  const trades = [
    { name: "A Member", member_type: "house", issuer: "self", txn_type: "Purchase",
      transaction_date: "2026-06-10", filed_at_date: "2026-08-25", amounts: "$1,001 - $15,000" },
    { name: "B Member", member_type: "senate", issuer: "spouse", txn_type: "Sale",
      transaction_date: "2026-08-20", filed_at_date: "2026-08-23", amounts: "$50,001 - $100,000" },
  ];
  const c = buildCongress(trades, { asOf: "2026-08-24" });
  eq(c.status, "ok", "disclosed transactions resolve");
  eq(c.trades[0].member, "B Member", "most recent transaction first");
  eq(c.trades[0].disclosureLagDays, 3, "a prompt filing shows a short lag");
  eq(c.trades[1].disclosureLagDays, 76,
     "THE INFORMATIVE NUMBER: a June trade surfacing in August is 76 days old");
  eq(c.trades[0].issuer, "spouse", "the issuer is shown, never collapsed into the member");
  eq(c.trades[0].side, "sell", "a Sale is a sell");
  eq(c.trades[1].side, "buy", "a Purchase is a buy");
  eq(c.trades[1].amountRange, "$1,001 - $15,000",
     "the amount is the bracket verbatim — a midpoint would be fabricated precision");
  eq(c.trades[1].amountLow, 1001, "the bracket bounds are parsed for sorting, not for display");
  eq(c.trades[1].amountHigh, 15000, "both bounds are kept");

  const asText = JSON.stringify(c);
  ok(!/"return"|"avgReturn"|"trackRecord"|"winRate"/.test(asText),
     "the panel claims no return, and for the ONE reason that cannot expire: a " +
     "disclosure reports an opening with no paired closing print. This message " +
     "also used to argue that congress-trader has no pagination — which was " +
     "true, then stopped being true when the feed documented `page` and " +
     "`date_from`, and the political section now walks exactly that ladder. A " +
     "refusal resting on a feed limitation has to be re-read when the feed " +
     "changes, or it becomes folklore that outlives its own reason");

  eq(buildCongress([]).status, "quiet",
     "A TAPE THAT WAS READ AND NAMED NOBODY IS QUIET, not unavailable — still " +
     "never '0 congressional buyers', but a fact about the filings rather than " +
     "about the request");
  eq(buildCongress(null).status, "unavailable",
     "while a tape that was never read for this name is unavailable");
  ok(buildCongress([]).reason !== buildCongress(null).reason,
     "and the two carry different sentences, so the distinction survives into " +
     "prose as well as into the status");
  eq(buildCongress(null).status, "unavailable", "a failed fetch is unavailable");
  ok(!("trades" in buildCongress([])), "and it carries no numbers");
}

{
  eq(pickMaxPain([{ expiry: "2026-09-18", max_pain: "210" },
                  { expiry: "2026-08-28", max_pain: "195" }]), 195,
     "the nearest expiry's max pain is the one that pins");
  eq(pickMaxPain([]), null, "no expiries yields null, not zero");
  eq(pickMaxPain([{ expiry: "2026-08-28", max_pain: "" }]), null, "an empty value is null");
}

{
  const t0 = Date.parse("2026-08-24T13:30:00Z");
  const full = {
    ticker: "TEST",
    row: { close: "100" },
    features: {
      spot: 100, atr: 4, gammaFlip: 96, netGamma: -8e8, gRegime: "short",
      flipSide: "short_below", spotGammaShare: -0.4, flipCount: 1,
      bandMin: 70, bandMax: 130,
      score: 71, conviction: 64, agreement: 1, breadth: 3, coverage: 1, gate: 1.2,
      fam: { F: 60, P: -20, D: 30, V: 55, O: 62 },
      otmShare: 0.62, vegaTilt: 1.4,
      iv30: 0.42, rv30: 0.31, vrp: 0.11, ivRank: 0.66, ivMomentum: 0.03,
      impliedMovePerc: 0.048,
      closes: Array.from({ length: 42 }, (_, i) => 90 + i * 0.25),
      r5: 0.012, r21: 0.05, r42: 0.11, week52Pos: 0.72,
    },
    weights: { F: 2.1, P: 0.9, D: 0.8 },
    expiries: [
      { expiry: "2026-08-28", call_gamma: "6e8", put_gamma: "-2e8" },
      { expiry: "2026-09-18", call_gamma: "2e8", put_gamma: "-1e8" },
      { expiry: "2026-12-18", call_gamma: "5e7", put_gamma: "-5e7" },
    ],

    strikes: [{ strike: "95", call_gamma_ask: "0.6e8", call_gamma_bid: "0.4e8",
                put_gamma_ask: "-2.4e8", put_gamma_bid: "-1.6e8",
                call_gamma_oi: "1.2e8", put_gamma_oi: "-3.1e8",
                call_gamma_vol: "0.3e8", put_gamma_vol: "-0.9e8" },
              { strike: "105", call_gamma_ask: "4e8", call_gamma_bid: "3e8",
                put_gamma_ask: "-0.6e8", put_gamma_bid: "-0.4e8",
                call_gamma_oi: "6.4e8", put_gamma_oi: "-0.8e8",
                call_gamma_vol: "2.1e8", put_gamma_vol: "-0.2e8" }],
    ticks: Array.from({ length: 60 }, (_, i) => ({
      tape_time: new Date(t0 + i * 60000).toISOString(),
      net_delta: "50", net_call_premium: "800", net_put_premium: "300",
    })),
    maxPain: [{ expiry: "2026-08-28", max_pain: "102" }],
    congress: [{ name: "M", member_type: "house", issuer: "self", txn_type: "Purchase",
                 transaction_date: "2026-08-01", filed_at_date: "2026-08-20",
                 amounts: "$1,001 - $15,000" }],
    generatedAt: "2026-08-25T09:15:00Z",
    sessionDate: "2026-08-24",
  };

  const complete = buildCard(full);
  eq(complete.v, CARD_SCHEMA_VERSION, "the card carries its schema version");

  eq(CARD_SCHEMA_VERSION, 3,
     "schema version 3 is where the flow ladder's extremes became flow peaks, the walls moved to the " +
     "open-interest book, the strike-sum crossing and zero gamma got their own names and the priced " +
     "move's VRP split into forward and trailing; version 2 made V and O unsigned gauges, and the " +
     "renderer's legacy floor is still below 2");
  eq(complete.sessionDate, "2026-08-24",
     "THE SESSION, not the run date: a pre-open job reads the previous completed session");
  ok(complete.generatedAt !== complete.sessionDate, "the two dates are distinct fields");
  eq(complete.strikeSumCrossing, 96,
     "the strike-sum crossing is a top-level field under its own name — the gamma panel draws its line from it");
  ok(!("gammaFlip" in complete), "and no field on the card is called gammaFlip any more");
  eq(complete.atr, 4, "and ATR travels with it, so distances can be shown in sigma");

  ok(complete.quality,
     "the card publishes a quality block at all, rather than leaving the two gate " +
     "inputs computable but unpublished");
  eq((complete.quality || {}).otmShare, 0.62,
     "the OTM share of directional flow reaches the card");
  eq((complete.quality || {}).vegaTilt, 1.4,
     "and so does vega flow per unit of delta flow — the cleanest reason to " +
     "suppress a directional read rather than misread it as a view");
  eq(polarityOf("otmShare"), 0, "neither carries a direction of its own");
  eq(polarityOf("vegaTilt"), 0, "so neither may ever be coloured directionally");
  eq((buildCard({ ...full, features: null }).quality || {}).otmShare, null,
     "with no greek-flow the OTM share is null, NEVER 0 — zero is the TOP of that " +
     "column once it is oriented, and a missing source scoring better than a present " +
     "one is a bug this repository has already shipped twice");
  eq((buildCard({ ...full, features: null }).quality || {}).vegaTilt, null,
     "and the vega tilt likewise: no delta flow to divide by is 'no directional view', " +
     "never zero vol content");
  eq((buildCard({ ...full,
    features: { ...full.features, otmShare: null, vegaTilt: null } }).quality || {}).otmShare, null,
     "a null from positioningQuality survives as a null rather than parsing to zero");

  eq(buildCard({ ...full, features: null }).strikeSumCrossing, null,
     "with no features the flip is null, never 0 — 'spot is exactly at the flip' " +
     "is the most actionable state on the card and must never be manufactured");
  for (const key of ["gamma", "levels", "path", "congress", "calendar",
                     "displacement", "pricedMove", "context"]) {
    eq(complete.panels[key].status, "ok", `panel ${key} resolves when every source is present`);
  }

  const SOURCES = ["strikes", "ticks", "maxPain", "congress", "features", "row", "expiries"];
  const PANEL_OF = {
    strikes: "gamma", ticks: "path", congress: "congress", expiries: "calendar",
  };

  for (const source of SOURCES) {
    for (const empty of [[], null, undefined]) {
      const card = buildCard({ ...full, [source]: empty });

      const walk = (node, path, out) => {
        if (node === null || node === undefined) return out;
        if (typeof node === "number") { out.push([path, node]); return out; }
        if (Array.isArray(node)) { node.forEach((v, i) => walk(v, `${path}[${i}]`, out)); return out; }
        if (typeof node === "object") {
          for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`, out);
        }
        return out;
      };
      const numbers = walk(card, "card", []);
      ok(numbers.every(([, v]) => Number.isFinite(v)),
         `every surviving number is finite with ${source} missing`);

      const panel = PANEL_OF[source];
      if (panel) {

        const expected = (panel === "congress" && Array.isArray(empty))
          ? "quiet" : "unavailable";
        eq(card.panels[panel].status, expected,
           `panel ${panel} reports ${expected} when ${source} is ${JSON.stringify(empty) || "undefined"}`);
        ok(card.panels[panel].reason, `and gives a reason`);
        const stray = walk(card.panels[panel], `panels.${panel}`, []);
        ok(stray.length === 0,
           `an unavailable ${panel} panel carries no numbers at all ` +
           `(found: ${stray.map(([k, v]) => `${k}=${v}`).join(", ") || "none"})`);
      }

      for (const [other, p] of Object.entries(card.panels)) {
        if (other === panel) continue;
        if (p.status !== "ok") continue;
        ok(walk(p, other, []).every(([, v]) => Number.isFinite(v)),
           `panel ${other} still holds finite numbers with ${source} missing`);
      }

      for (const p of Object.values(card.panels)) {

        ok(p.status === "ok" || p.status === "unavailable" || p.status === "quiet",
           `every panel is a tagged union with ${source} missing`);
        if (p.status !== "ok") {
          ok(typeof p.reason === "string" && p.reason.length > 0,
             `and every non-ok panel says WHICH silence it is, in words, with ` +
             `${source} missing — a bare status is a blank the reader cannot read`);
        }
      }

      eq(card.ticker, "TEST", `the card survives ${source} being missing`);
    }
  }

  const noLevels = buildCard({ ...full, features: null, maxPain: null });
  ok(noLevels.panels.levels.status === "unavailable"
     || noLevels.panels.levels.levels.every((l) => l.kind !== "strike_sum_crossing" && l.kind !== "zero_gamma"),
     "with no features there is no crossing or zero-gamma level — never 'spot is exactly at the flip'");

  const emptyCongress = buildCard({ ...full, congress: [] });
  eq(emptyCongress.panels.congress.status, "quiet",
     "A READ THAT FOUND NOTHING IS QUIET. The tape was fetched and this ticker " +
     "appeared in no filing — a fact about the filings, and the only one of " +
     "the three silences that is about the world rather than about the request");
  ok(/read and named no member/.test(emptyCongress.panels.congress.reason),
     "with the sentence saying which of the three it is, not just that it is empty");
  ok(!("buys" in emptyCongress.panels.congress),
     "and still no '0 congressional buyers' — a quiet panel carries no numbers either");

  const unreadCongress = buildCard({ ...full, congress: null });
  eq(unreadCongress.panels.congress.status, "unavailable",
     "A READ THAT DID NOT HAPPEN IS UNAVAILABLE. The pipeline's market-wide " +
     "fetch can throw and its per-name fallback is deadline-gated, and either " +
     "way the run knows — it just used to drop the knowledge on the floor with " +
     "`congressByTicker.get(t) || []`");
  ok(/not read for this name/.test(unreadCongress.panels.congress.reason),
     "saying so in words, so the two dead states are distinguishable in prose too");

  const preFieldCongress = buildCard({ ...full, congress: undefined });
  eq(preFieldCongress.panels.congress.status, "unavailable",
     "and a card from before the pipeline learned the distinction reads as " +
     "unavailable rather than claiming a measurement it never made");

  const never = "this name was measured in the run's cross-section but is not on today's board";
  const crossCard = buildCard({ ...full, chain: null, congress: [], unfetched: never });
  for (const key of ["aggressor", "ivSurface", "skewTerm", "topContracts"]) {
    eq(crossCard.panels[key].reason, never,
       `a cross-section card's ${key} gives the reason its chain was never requested, the same ` +
       "sentence its other withheld panels give — not a deadline that never happened");
  }
  eq(crossCard.panels.congress.status, "quiet",
     "and a cross-section card handed the market-wide tape reads it: quiet, not unfetched");
  const failed = "the option-chain read for this name failed this session";
  eq(buildCard({ ...full, chain: null, chainMissing: failed }).panels.topContracts.reason, failed,
     "a deep name whose chain read failed says it failed");
  const unreached = buildCard({ ...full, chain: null }).panels.topContracts.reason;
  ok(/stopped before reaching this name/.test(unreached) && /deadline/.test(unreached),
     "while a deep name the chain lane never reached keeps the deadline sentence");
  ok(!/morning|evening|night/.test(unreached),
     "AND IT NAMES NO TIME OF DAY: the only schedule is 21:30 UTC, after the close, so 'the first it " +
     `gives up on a slow morning' blamed a run that no longer exists (${unreached})`);
}

{
  const ctx = buildContext({
    closes: [10, 11, 12, 13],
    closeDates: ["2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27"],
  }, { asOf: "2026-08-27" });
  eq(ctx.closes.length, ctx.closeDates.length,
     "closes and closeDates are the same length");
  assert.deepEqual(ctx.closeDates, ["2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27"],
     "and pair up in order when nothing is dropped"); checks++;
  eq(ctx.dropped, 0, "with nothing dropped");

  const gappy = buildContext({
    closes: [10, null, 12, 0, 14],
    closeDates: ["2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28"],
  }, { asOf: "2026-08-28" });
  assert.deepEqual(gappy.closes, [10, 12, 14],
     "the null and the non-positive close are dropped, as they always were"); checks++;
  assert.deepEqual(gappy.closeDates, ["2026-08-24", "2026-08-26", "2026-08-28"],
     "AND THEIR DATES GO WITH THEM. The surviving closes are 10, 12, 14 and " +
     "they happened on the 24th, 26th and 28th — not the 24th, 25th and 26th. " +
     "A dates array filtered separately from the closes, or not filtered at " +
     "all, would have said the second and third here, putting every point on " +
     "the wrong day and the score overlay out of step with the price it is " +
     "drawn against"); checks++;
  eq(gappy.dropped, 2,
     "and the count of removed sessions is published, because a non-zero " +
     "value is exactly when index stops being time in these arrays");
  eq(gappy.closes.length, gappy.closeDates.length,
     "the two arrays stay the same length across the filter");

  const undated = buildContext({ closes: [10, 11, 12] }, { asOf: "2026-08-27" });
  ok(!("closeDates" in undated),
     "a card published before this field existed OMITS it rather than carrying " +
     "nulls — an absent key is a different fact from a date that could not be read");
  eq(undated.datedSessions, 0,
     "with the dated count at zero, so a time-axis chart knows it cannot draw");
  eq(undated.sessions, 3, "while the positional series is unaffected");

  const halfDated = buildContext({
    closes: [10, 11, 12], closeDates: ["2026-08-24", null, "2026-08-26"],
  }, { asOf: "2026-08-26" });
  eq(halfDated.closeDates[1], null, "a candle with no readable date keeps its slot as null");
  eq(halfDated.datedSessions, 2,
     "and datedSessions counts what can be placed on a time axis, which is not " +
     "the same as sessions — a chart that joined on date and trusted `sessions` " +
     "would silently plot two points and label them three");
}

{

  const signed = buildCalendar([
    { expiry: "2026-08-28", call_gamma: "1e9", put_gamma: "-999000000" },
    { expiry: "2026-09-18", call_gamma: "5e6", put_gamma: "0" },
  ], { asOf: "2026-08-24" });
  ok(signed.schedule[0].share > 0.99,
     `the front week carries the book: gross, not the signed residual (got ${signed.schedule[0].share})`);
  eq(signed.halfLifeExpiry, "2026-08-28", "and it is the half-life");
  eq(signed.schedule[0].days, 4, "days to expiry are measured from the SESSION, not the clock");
  eq(signed.halfLifeDays, 4, "the half-life carries its own horizon in days");

  const cal = buildCalendar([
    { expiry: "2026-08-28", call_gamma: "600", put_gamma: "0" },
    { expiry: "2026-09-25", call_gamma: "400", put_gamma: "0" },
  ], { asOf: "2026-08-24" });

  ok(Math.abs(cal.meanLifeDays - 15.2) < 0.05,
     `mean life is the gamma-weighted average horizon (got ${cal.meanLifeDays})`);

  const split = buildCalendar([
    { expiry: "2026-08-28", call_gamma: "300", put_gamma: "0" },
    { expiry: "2026-08-28", call_gamma: "300", put_gamma: "0" },
    { expiry: "2026-09-25", call_gamma: "400", put_gamma: "0" },
  ], { asOf: "2026-08-24" });
  ok(Math.abs(split.meanLifeDays - cal.meanLifeDays) < 1e-9,
     "mean life survives a repartition of the chain");
  ok(split.frontLoad !== cal.frontLoad,
     "while frontLoad does not — which is why it is not the comparable number");

  ok(buildCalendar([], { asOf: "2026-08-24" }).status === "unavailable", "an empty chain is unavailable");

  const wireCal = buildCalendar([
    { expiry: "2026-08-28", call_gex: "6e8", put_gex: "-2e8" },
    { expiry: "2026-09-18", call_gex: "2e8", put_gex: "-1e8" },
  ], { asOf: "2026-08-24" });
  ok(wireCal.status === "ok", "buildCalendar reads the wire's call_gex / put_gex legs");
  ok(wireCal.schedule.length === 2, "both wire-named expiries reach the schedule");
  ok(wireCal.schedule[0].share > 0.7,
     "put_gex is dealer-signed, so the gross front-week share sums the legs");

  ok(buildCalendar([{ expiry: "2026-08-28", call_gamma: null, put_gamma: null }]).status === "unavailable",
     "rows the feed returned with null greeks are NOT a measured zero — this is " +
     "the exact shape that made family V identically zero on all 34 live names");
  eq(buildCalendar(cal.schedule.length ? [] : []).asOf, null, "an unavailable calendar carries no date");

  const pm = buildPricedMove({
    spot: 100, impliedMovePerc: 0.05, iv30: 0.42, rv30: 0.31,
    asOf: "2026-08-24", sessions: 10,
  });
  eq(pm.low, 95, "the band's low is spot times one minus the implied move");
  eq(pm.high, 105, "and its high the mirror");

  eq([pm.horizonDays, pm.horizonRule].join("|"), "11|about 11 days",
     "the quote is labelled by the span its own size implies at the name's 30-day volatility, because the feed documents one span and sends another");
  ok(!("horizonExpiry" in pm), "and carries no date, so no renderer can print one");
  {
    const cdf = (z) => { let s = z, t = z; for (let k = 1; k < 60; k++) { t *= -z * z / (2 * k); s += t / (2 * k + 1); } return 0.5 + s / Math.sqrt(2 * Math.PI); };
    const quote = (vol, days) => 0.85 * 2 * (2 * cdf(vol * Math.sqrt(days / 365) / 2) - 1);
    for (const vol of [0.12, 0.42, 0.9]) for (const days of [2, 7, 14, 30, 45, 90]) {
      const got = buildPricedMove({ spot: 100, impliedMovePerc: quote(vol, days), iv30: vol, asOf: "2026-08-24" });
      ok(Math.abs(got.horizonDays - days) <= Math.max(1, days * 0.03), `a 0.85 straddle to ${days} days at ${vol} is read as ${got.horizonDays} days`);
      eq(got.horizonRule, got.horizonDays === 30 ? "the next 30 days" : "about " + got.horizonDays + " days", "and said in days");
    }
    eq(buildPricedMove({ spot: 100, impliedMovePerc: quote(0.42, 30), iv30: 0.42, asOf: "2026-08-24" }).horizonDays, 30, "the figure the feed sends is the 30-day one");
    const blind = buildPricedMove({ spot: 100, impliedMovePerc: 0.05, iv30: null, asOf: "2026-08-24" });
    ok(blind.horizonDays === null && blind.horizonRule === null, "with no volatility to test it against, no span is claimed");
    ok(/over a span it does not state/.test(JSON.stringify(blind.lead)) && !/end-of-week/.test(JSON.stringify(blind.lead)), "and the sentence says so");
  }

  eq(pm.sessions, 10, "the horizon is published beside the numbers derived from it");

  ok(Math.abs(pm.impliedMove - 0.42 * Math.sqrt(10 / 252)) < 1e-5,
     `the fixed-horizon move is the square-root-of-time scaling (got ${pm.impliedMove})`);
  ok(Math.abs(pm.realizedMove - 0.31 * Math.sqrt(10 / 252)) < 1e-5,
     "and the realized band uses the same rule, so the two are comparable");
  ok(pm.impliedMove > pm.realizedMove,
     "a positive variance risk premium means the priced band is wider than the delivered one");
  ok(Math.abs(Math.log(pm.impliedHigh / 100) - pm.impliedMove) < 1e-4 &&
     Math.abs(Math.log(100 / pm.impliedLow) - pm.impliedMove) < 1e-4,
     "the published prices agree with the published fraction, as log-normal ends");
  ok(100 - pm.impliedLow < pm.impliedHigh - 100,
     `so the band is not symmetric in price: the down end sits closer to spot (${pm.impliedLow}, ${pm.impliedHigh})`);
  eq(pm.band, "lognormal", "and it says which band it is");
  ok(/Log-normal band/.test(pm.bandNote) && /no skew reading/.test(pm.bandNote),
     "with a note naming the construction and why no skew was applied");
  ok(Math.abs(Math.log(pm.realizedHigh / 100) - pm.realizedMove) < 1e-4,
     "the realized band is built the same way, so the two stay comparable");

  const wing = (putTraded, callTraded, k = 0.06) => ({
    status: "ok", skew: k,
    skewBasis: { expiry: "2026-09-04", days: 11, putTraded, callTraded, putIv: 0.45, callIv: 0.39 },
  });
  const skewed = buildPricedMove({ spot: 100, iv30: 0.42, rv30: 0.31, sessions: 10,
    skew: wing(1, 1) });
  eq(skewed.band, "skew", "with both wings traded the band leans on the card's skew");
  near(Math.log(100 / skewed.impliedLow), 0.45 * Math.sqrt(10 / 252), 1e-4,
    "its down end at iv30 plus half the put-minus-call skew");
  near(Math.log(skewed.impliedHigh / 100), 0.39 * Math.sqrt(10 / 252), 1e-4,
    "and its up end at iv30 minus half");
  ok(skewed.impliedLow < pm.impliedLow && skewed.impliedHigh < pm.impliedHigh,
     "so a put-bid skew moves both ends down, which is the invalidation level the state reads");
  eq(skewed.impliedMove, pm.impliedMove, "while the published move stays the at-the-money figure");
  ok(/Skew-adjusted/.test(skewed.bandNote) && /11-day/.test(skewed.bandNote),
     `and the note names the wing tenor it borrowed (${skewed.bandNote.slice(0, 80)})`);
  assert.deepEqual([skewed.bandSkew.skew, skewed.bandSkew.days], [0.06, 11], "the skew it used rides the panel"); checks++;
  ok(/leaning down on the wing skew/.test(skewed.lead.say), `the lead says which way it leans (${skewed.lead.say})`);
  eq(buildPricedMove({ spot: 100, iv30: 0.42, rv30: 0.31, sessions: 10, skew: wing(1, 0) }).band, "lognormal",
     "a skew resting on a wing that did not trade today is not applied");
  ok(/did not trade today/.test(buildPricedMove({ spot: 100, iv30: 0.42, rv30: 0.31, sessions: 10,
    skew: wing(0, 1) }).bandNote), "and the note says so");
  eq(buildPricedMove({ spot: 100, iv30: 0.05, rv30: 0.31, sessions: 10, skew: wing(1, 1, 0.2) }).band,
     "lognormal", "nor is a skew wider than twice the level, which would put a wing below zero");

  const wbd = {
    spot: 30.8, impliedMovePerc: 0.007, iv30: 0.033, rv30: 0.3727,
    ivRank: 0, ivMomentum: 0.033 - 0.282, sessions: 10,
  };
  const pinned = buildPricedMove({ ...wbd, lastRange: { range: 0.0021, date: "2026-09-22" } });
  eq(pinned.richness, "event-pinned",
     "a deal-pinned name (WBD 2026-09-21: iv30 3.3% after 28.2% a week earlier, rank 0, a 0.21% " +
     "range the session after a +10.8% jump) is not read as cheap premium");
  assert.deepEqual(pinned.pin.signals, ["collapse", "floor", "ratio"], "every implied-volatility signal fired"); checks++;
  ok(pinned.pin.rangeRatio < 0.35, `and the price's own range confirms the pin (${pinned.pin.rangeRatio})`);
  ok(/pinned by an event/.test(pinned.lead.say) && /no rich-or-cheap verdict/.test(pinned.lead.say),
     `the lead says so rather than calling it cheap (${pinned.lead.say})`);
  const jumpDay = buildPricedMove({ ...wbd, lastRange: { range: 0.0412, date: "2026-09-21" } });
  eq(jumpDay.richness, "event-pinned",
     "on the announcement session itself (WBD 2026-09-21: 29.65-30.92, a 4.1% range, 1.76 of daily " +
     "realized) an implied move under a quarter of realized withholds the verdict on its own — the " +
     "range cannot confirm a pin on the day the jump happens, and requiring it would read the deal as " +
     `cheap premium whenever the in-progress bar is cut from the candles (${jumpDay.pin && jumpDay.pin.rangeRatio})`);
  const crush = { spot: 100, iv30: 0.25, rv30: 0.42, ivRank: 0.3, ivMomentum: 0.25 - 0.6, sessions: 10 };
  eq(buildPricedMove({ ...crush, lastRange: { range: 0.03, date: "2026-09-22" } }).richness, "cheap",
     "while an implied collapse alone (a post-earnings crush, 60% to 25%) on a name still trading a " +
     "normal range stays a cheap verdict");
  eq(buildPricedMove({ ...crush, lastRange: { range: 0.004, date: "2026-09-22" } }).richness, "event-pinned",
     "and the same collapse on a session that barely traded is confirmed as a pin by the range");
  const partial = [["2026-09-18", 28.06, 28.13, 27.74, 27.8, 44151430],
    ["2026-09-21", 29.76, 30.92, 29.65, 30.8, 234091401],
    ["2026-09-22", 30.83, 30.835, 30.77, 30.805, 50940895]];
  eq(lastRangeOf(partial, { through: "2026-09-21" }).date, "2026-09-21",
     "the range is read from the last completed session, never from a bar still trading after it");
  eq(lastRangeOf(partial).date, "2026-09-22", "and with no session stated, from the last candle");
  eq(lastRangeOf(partial, { through: "2026-09-17" }), null, "and none when no candle closes by the session");
  eq(buildPricedMove({ ...wbd, lastRange: null }).richness, "event-pinned",
     "with no range to read, an implied move under a quarter of realized is pin enough");
  eq(buildPricedMove({ ...wbd, ivMomentum: 0, ivRank: 0.5, iv30: 0.3, lastRange: null }).richness,
     "cheap", "and an ordinary cheap name fires no pin signal at all");

  ok(Math.abs(horizonMove(0.42, { sessions: 252 }) - 0.42) < 1e-12,
     "a full year of sessions returns the annual figure unchanged");
  ok(horizonMove(0.42, { sessions: 40 }) > horizonMove(0.42, { sessions: 10 }),
     "and a longer horizon is a wider band");
  ok(horizonMove(null) === null && horizonMove(0) === null && horizonMove(-1) === null,
     "a missing or non-positive vol has no horizon move, rather than zero");
  ok(horizonMove(0.4, { sessions: 0 }) === null, "and neither does a zero horizon");
  ok(HORIZON_SESSIONS > 0, "the default horizon is a positive number of sessions");

  const noQuote = buildPricedMove({ spot: 100, impliedMovePerc: null, iv30: 0.42, rv30: 0.2, asOf: "2026-08-24" });
  eq(noQuote.status, "ok", "no feed quote is not a dead panel when implied vol is present");
  eq(noQuote.movePerc, null, "the quoted band is withheld");
  ok(noQuote.impliedMove > 0, "while the fixed-horizon band is published");
  const noIv = buildPricedMove({ spot: 100, impliedMovePerc: 0.05, iv30: null, rv30: null, asOf: "2026-08-24" });
  eq(noIv.status, "ok", "and the reverse");
  eq(noIv.impliedMove, null, "with the fixed-horizon band withheld");
  ok(noIv.movePerc > 0, "and the quote published");
  ok(buildPricedMove({ spot: 100, impliedMovePerc: null, iv30: null }).status === "unavailable",
     "neither band means no panel");
  eq(pm.richness, "rich", "a variance risk premium a tenth or more of realised is a rich band");
  eq(buildPricedMove({ spot: 100, impliedMovePerc: 0.05, iv30: 0.26, rv30: 0.3, asOf: "2026-08-24" }).richness,
     "cheap", "and one a tenth or more below it a cheap band");
  eq(buildPricedMove({ spot: 100, impliedMovePerc: 0.05, iv30: 0.32, rv30: 0.3, asOf: "2026-08-24" }).richness,
     "fair", "while a premium inside a tenth of realised either way is fair, the same line the implied state reads, so the page never says cheap beside a state that says fair");
  eq(buildPricedMove({ spot: 100, impliedMovePerc: 0.05, asOf: "2026-08-24" }).richness,
     null, "with no realized-vol baseline there is no richness claim, not a default one");
  {
    const page = ["flows-ticker.js", "flows-ticker-vol.js"].map((f) => readFileSync(new URL("../assets/js/" + f, import.meta.url), "utf8")).join("\n");
    const line = /const RICHNESS_LINE = ([\d.]+);/.exec(page);
    ok(line && Number(line[1]) === RICHNESS_LINE && RICHNESS_LINE === STATE_LINES.VRP_RELATIVE,
       "the ticker page derives the band at the SAME line the card and the implied state use — it is an IIFE " +
       "and cannot import the constant, so the copy is pinned here. Production served AMAT's band as " +
       "'rich' from a card built before #121 while Neuron read the same vrp/rv30 of 6% as fair");
    const bands = [...page.matchAll(/\["Band", ([^\]]+)\]/g)].map((m) => m[1]);
    ok(bands.length >= 1 && bands.every((b) => /^richnessBand\(pm\)/.test(b)),
       `and every Band row it prints — the volatility module's, since the glance frame replaced the hero's — is the derived band, not the stored field a stale card carries (${bands.join(" | ")})`);
  }
  eq(buildPricedMove({ spot: 100, impliedMovePerc: 0.05, iv30: 0.35, asOf: "2026-08-24" }).richness,
     null, "and a premium without the realised level it is measured against is not a band either");
  ok(buildPricedMove({ spot: 100, impliedMovePerc: null }).status === "unavailable",
     "no quoted move means no band — never a zero-width one at spot");
  ok(buildPricedMove({ spot: 0, impliedMovePerc: 0.05 }).status === "unavailable",
     "and no spot means no band either");
  eq(buildPricedMove({ spot: 100, impliedMovePerc: null, iv30: 0.4, asOf: "2026-08-24" }).horizonRule, null,
     "with no feed quote there is no rule to state either");

  for (const k of ["iv30", "rv30", "vrp", "vrpTrailing", "vrpForward", "vrpForwardVar", "vrpForwardRel", "rvForward",
    "ivMomentum", "impliedMovePerc", "spotGammaShare"]) {
    eq(polarityOf(k), 0, `${k} carries no direction`);
  }
  {
    const fwd = buildPricedMove({ spot: 43.23, impliedMovePerc: 0.05, iv30: 0.419, rv30: 0.356, rvForward: 0.46, rvForwardGrade: 3, sessions: 10 });
    near(fwd.vrpTrailing, 0.419 - 0.356, 1e-9, "the trailing premium is implied minus the last 21 sessions' realised, and is named trailing (defect 7)");
    near(fwd.vrpForward, 0.419 - 0.46, 1e-9, "the forward premium is implied minus the GARCH 21-session average");
    near(fwd.vrpForwardVar, 0.419 * 0.419 - 0.46 * 0.46, 1e-9, "and in variance terms, IV30 squared minus E[RV squared] (spec D4)");
    near(fwd.vrpForwardRel, (0.419 - 0.46) / 0.46, 1e-6, "relative to the forward realised level");
    eq(fwd.richnessFrom, "forward", "a graded GARCH forecast decides the band");
    eq(fwd.richness, "fair", "so card B's 'rich' against trailing RV reads fair against the forward (-8.9% of the forecast)");
    ok(!("vrp" in fwd), "and no field on the panel is a bare 'vrp' any more");
    const weak = buildPricedMove({ spot: 43.23, impliedMovePerc: 0.05, iv30: 0.419, rv30: 0.356, rvForward: 0.46, rvForwardGrade: 1, sessions: 10 });
    eq(weak.richnessFrom, "trailing", "an unsettled GARCH (grade 1) does not decide; the trailing premium does, and says so");
    eq(weak.richness, "rich", "which on card B's numbers reads rich");
  }

  const surf = buildPricedMove({
    spot: 100, impliedMovePerc: 0.05, iv30: 0.4, rv30: null,
    ivRank: 0.5, ivMomentum: 0.02, asOf: "2026-08-24",
  });
  eq(surf.rv30, null, "a missing realized vol stays null beside a live implied one");
  eq(surf.ivRank, 0.5, "IV rank travels with the band it qualifies");
  eq(surf.ivMomentum, 0.02, "and so does the week's IV change");

  const disp = buildDisplacement([
    { strike: "90", call_gamma_oi: "100", put_gamma_oi: "-100", call_gamma_vol: "0", put_gamma_vol: "0" },
    { strike: "110", call_gamma_oi: "0", put_gamma_oi: "0", call_gamma_vol: "100", put_gamma_vol: "-100" },
  ], { atr: 4, spot: 100 });
  eq(disp.oiCentroid, 90, "the standing book's gamma centroid");
  eq(disp.volCentroid, 110, "and today's");
  eq(disp.gapAtr, 5, "the gap is expressed in ATR units, which is what compares across names");
  eq(polarityOf("displacement"), +1, "displacement is signed: positive means gamma building ABOVE");
  eq(buildDisplacement([
    { strike: "90", call_gamma_oi: "100", put_gamma_oi: "0", call_gamma_vol: "100", put_gamma_vol: "0" },
  ], { atr: 0, spot: 100 }).gapAtr, null,
     "a distance in sigma units with no sigma is no number, not a small one");
  ok(buildDisplacement([], { atr: 4 }).status === "unavailable", "no ladder, no displacement");

  const ctx = buildContext({ closes: [10, 11, 12], r5: 0.01, r21: null, r42: 0.2, week52Pos: 0.5, changePct: 0.02 });
  eq(ctx.r21, null, "a window too short to measure stays null");
  eq(ctx.closes.length, 3, "the closes travel for the card's own chart");
  ok(buildContext({ closes: [], r5: null, r21: null, r42: null, week52Pos: null, changePct: null })
     .status === "unavailable", "no history at all is unavailable");

  const mp = pickMaxPainRow([
    { expiry: "2026-09-18", max_pain: "120" },
    { expiry: "2026-08-28", max_pain: "102" },
  ]);
  eq(mp.expiry, "2026-08-28", "the NEAREST expiry, whatever order the feed returned");
  eq(mp.px, 102, "with its level");
  eq(pickMaxPain([]), null, "an empty chain has no max pain");
  eq(pickMaxPainRow([{ expiry: "2026-08-28", max_pain: null }]), null,
     "and a null level is dropped rather than parsed to zero");

  const stale = [
    { expiry: "2026-05-15", max_pain: "70" },
    { expiry: "2026-08-28", max_pain: "102" },
    { expiry: "2026-09-18", max_pain: "120" },
  ];
  eq(pickMaxPainRow(stale, { asOf: "2026-08-24" }).expiry, "2026-08-28",
     "an expired row is skipped, not published as the nearest level");
  eq(pickMaxPainRow(stale).expiry, "2026-05-15",
     "and with no session date the old behaviour is unchanged, so the guard is the date");
  eq(pickMaxPainRow([{ expiry: "2026-05-15", max_pain: "70" }], { asOf: "2026-08-24" }), null,
     "a chain whose every expiry has passed reports NO max pain, never a stale one");
  eq(pickMaxPainRow(stale, { asOf: "2026-08-28" }).expiry, "2026-09-18",
     "AN EXPIRY DATED ON THE SESSION EXPIRED AT ITS CLOSE, as on every other panel: the run fires " +
     "after the close, and the calendar, greeks, term structure and surface already drop it");

  const opex = buildCard({
    ticker: "OPEX",
    row: { close: "100" },
    features: { spot: 100, atr: 4, gammaFlip: 96 },
    strikes: [], ticks: [], expiries: [], congress: [],
    maxPain: [{ expiry: "2026-09-18", max_pain: "100" }, { expiry: "2026-09-25", max_pain: "105" }],
    generatedAt: "2026-09-18T21:40:00Z", sessionDate: "2026-09-18",
  });
  const painLevel = opex.panels.levels.status === "ok"
    ? opex.panels.levels.levels.find((l) => l.kind === "max_pain") : null;
  eq(painLevel && painLevel.px, 105,
     "so a Friday opex card's max pain is the next expiry's, not the level of contracts that settled at the close");

  const staleCard = buildCard({
    ticker: "STALE",
    row: { close: "100" },
    features: { spot: 100, atr: 4, gammaFlip: 96 },
    strikes: [], ticks: [], expiries: [], congress: [],
    maxPain: [{ expiry: "2026-05-15", max_pain: "70" }],
    generatedAt: "2026-08-25T09:15:00Z", sessionDate: "2026-08-24",
  });
  ok(staleCard.panels.levels.status === "unavailable"
     || staleCard.panels.levels.levels.every((l) => l.kind !== "max_pain"),
     "so a four-month-stale chain puts no max-pain level on the rail");
}

{

  const cell = (strike, expiry, call, put) => ({
    strike: String(strike), expiry,
    call_gamma_ask: String(call * 0.6), call_gamma_bid: String(call * 0.4),
    put_gamma_ask: String(put * 0.6), put_gamma_bid: String(put * 0.4),
  });

  const rows = [
    cell(90, "2026-08-28", 1e7, -5e7), cell(90, "2026-09-18", 2e6, -1e7),
    cell(100, "2026-08-28", 4e7, -2e7), cell(100, "2026-09-18", 8e6, -4e6),
    cell(110, "2026-08-28", 9e7, -1e7), cell(110, "2026-09-18", 2e7, -2e6),
  ];
  const surf = buildSurface(rows, { spot: 100, asOf: "2026-08-25" });
  eq(surf.status, "ok", "a strike x expiry response builds a surface");
  assert.deepEqual(surf.expiries, ["2026-08-28", "2026-09-18"]); checks++;
  assert.deepEqual(surf.strikes, [90, 100, 110]); checks++;
  eq(surf.atSpot, 100, "the strike nearest spot is named");

  surf.strikes.forEach((k, i) => {
    const across = surf.grid[i].reduce((a, v) => a + (v ?? 0), 0);
    near(across, surf.rowTotals[i], Math.abs(surf.rowTotals[i]) * 1e-9 + 1,
         `strike ${k} reconciles across expiries`);
  });

  const det = surf.grid[0][0] * surf.grid[2][1] - surf.grid[0][1] * surf.grid[2][0];
  ok(Math.abs(det) > 1e-6,
     "the fixture carries a genuine joint, not an outer product of two marginals");

  eq(surf.flowPeakLong.strike, 110, "the surface's flow long peak is the most positive row in the drawn window");
  eq(surf.flowPeakShort.strike, 90, "and its flow short peak the most negative; neither is called a wall, because the surface is flow");
}

{
  const cell = (strike, expiry, g) => ({
    strike: String(strike), expiry,
    call_gamma_ask: String(g), call_gamma_bid: "0", put_gamma_ask: "0", put_gamma_bid: "0",
  });

  const sparse = buildSurface([
    cell(100, "2026-08-28", 5e6),
    cell(110, "2026-09-18", 3e6),
  ], { spot: 105 });
  eq(sparse.status, "ok");
  const at100 = sparse.strikes.indexOf(100);
  const sep = sparse.expiries.indexOf("2026-09-18");
  ok(sparse.grid[at100][sep] === null,
     "a pair the feed did not return is null, not a confident zero");

  const noLegs = buildSurface([
    cell(100, "2026-08-28", 5e6),
    { strike: "105", expiry: "2026-08-28" },
  ], { spot: 100 });
  ok(!noLegs.strikes.includes(105), "a row carrying no gamma leg never reaches the grid");

  const many = [];
  for (let j = 0; j < 12; j++) {
    const d = new Date(Date.UTC(2026, 7, 28) + j * 7 * 86400000).toISOString().slice(0, 10);

    many.push(cell(100, d, j === 11 ? 9e9 : 1e6));
  }
  const windowed = buildSurface(many, { spot: 100, maxExpiries: 4 });
  assert.deepEqual(windowed.expiries, many.slice(0, 4).map((r) => r.expiry)); checks++;
  ok(!windowed.expiries.includes(many[11].expiry),
     "the biggest far-dated column does not jump the queue past the near term");
  eq(windowed.expiriesShown, 4, "and the window says how much it is showing");
  eq(windowed.expiriesTotal, 12, "out of how much there is");

  const ladder = [];
  for (let i = 0; i < 30; i++) ladder.push(cell(80 + i, "2026-08-28", 1e6));
  const centred = buildSurface(ladder, { spot: 95, maxStrikes: 5 });
  assert.deepEqual(centred.strikes, [93, 94, 95, 96, 97]); checks++;
  const atEdge = buildSurface(ladder, { spot: 80, maxStrikes: 5 });
  eq(atEdge.strikes.length, 5, "spot at the low edge still yields a full window");
  eq(atEdge.strikes[0], 80, "anchored where the data starts");
  const atTop = buildSurface(ladder, { spot: 109, maxStrikes: 5 });
  eq(atTop.strikes.length, 5, "and at the high edge too");
  eq(atTop.strikes[4], 109);
}

{
  const cell = (strike, expiry, g) => ({
    strike: String(strike), expiry,
    call_gamma_ask: String(g), call_gamma_bid: "0", put_gamma_ask: "0", put_gamma_bid: "0",
  });

  const rows = [];
  for (let i = 0; i < 21; i++) rows.push(cell(90 + i, "2026-08-28", 1e6));
  rows.push(cell(100, "2026-09-18", 1e9));
  const capped = buildSurface(rows, { spot: 100 });
  ok(capped.scaleCap < capped.peak,
     `the scale caps below the peak (cap ${capped.scaleCap}, peak ${capped.peak})`);
  ok(capped.clipped >= 1, "and reports how many cells were clipped rather than flattening them");
  ok(capped.scaleCap > 0, "a capped scale is still a positive scale");

  const flat = buildSurface([cell(100, "2026-08-28", 5e6)], { spot: 100 });
  ok(flat.scaleCap > 0, "a single-valued grid still has a usable scale");

  for (const [args, why] of [
    [[[], { spot: 100 }], "an empty response"],
    [[null, { spot: 100 }], "a null response"],
    [[[cell(100, "2026-08-28", 1e6)], { spot: null }], "no spot"],
    [[[cell(100, "2026-08-28", 1e6)], { spot: 0 }], "a zero spot"],
  ]) {
    const out = buildSurface(...args);
    eq(out.status, "unavailable", `${why} yields unavailable`);
    ok(out.reason && !("grid" in out), `${why} carries a reason and no numbers`);
  }
}

{
  const flow = { call_gamma_ask: "6e6", call_gamma_bid: "4e6", put_gamma_ask: "-3e6", put_gamma_bid: "-1e6" };
  const withOi = (strike, expiry, oi) => ({ strike: String(strike), expiry, ...flow, ...oi });
  const full = (k) => ({
    call_gamma_oi: String(k * 1e6), put_gamma_oi: String(-k * 4e5),
    call_charm_oi: String(k * 2.5e5), put_charm_oi: String(k * 1.5e5),
    call_vanna_oi: String(-k * 3e5), put_vanna_oi: String(k * 1e5),
  });

  const rows = [
    withOi(90, "2026-08-28", full(1)), withOi(90, "2026-09-18", full(2)),
    withOi(100, "2026-08-28", full(3)),
    withOi(110, "2026-08-28", full(4)), withOi(110, "2026-09-18", full(5)),
  ];
  const surf = buildSurface(rows, { spot: 100, asOf: "2026-08-25" });
  eq(surf.status, "ok");
  ok(surf.oi && surf.oi.source === "vendor", "the surface keeps the feed's open-interest legs and says whose they are");
  eq(surf.oi.basis, SURFACE_OI_BASIS, "with the sentence that names their basis and the unit the feed does not state for charm and vanna");
  assert.deepEqual(Object.keys(SURFACE_OI_LEGS), ["gamma", "charm", "vanna"]); checks++;
  for (const name of ["gamma", "charm", "vanna"]) {
    ok(Array.isArray(surf.oi[name]) && surf.oi[name].length === surf.strikes.length &&
       surf.oi[name].every((row) => row.length === surf.expiries.length),
       `the ${name} grid has the strike-by-expiry shape of the flow grid, so one index reads both`);
  }
  eq(surf.oi.gamma[0][0], 1e6 - 4e5, "a cell is the call leg plus the put leg as the feed signs them (gamma, 90 strike, first expiry)");
  eq(surf.oi.charm[2][1], 5 * 2.5e5 + 5 * 1.5e5, "charm of the 110 strike in the second expiry");
  eq(surf.oi.vanna[1][0], -3 * 3e5 + 3 * 1e5, "vanna of the 100 strike in the first expiry");
  eq(surf.oi.gamma[1][1], null, "a pair the feed did not return is null in the new grids as in the flow grid");
  eq(surf.grid[1][1], null, "and in the same cell");

  const stripped = buildSurface(rows.map((r) => {
    const out = { ...r };
    for (const legs of Object.values(SURFACE_OI_LEGS)) for (const f of legs) delete out[f];
    return out;
  }), { spot: 100, asOf: "2026-08-25" });
  eq(stripped.oi, null, "a response without the open-interest fields carries oi: null, not grids of nulls");
  assert.deepEqual({ ...surf, oi: null }, stripped); checks++;

  const onlyCharm = buildSurface([
    withOi(100, "2026-08-28", { call_charm_oi: "7e5", put_charm_oi: "1e5" }),
    withOi(105, "2026-08-28", { call_charm_oi: "0", put_charm_oi: "0" }),
  ], { spot: 100 });
  eq(onlyCharm.oi.gamma, null, "a quantity the feed did not return at all is a null grid");
  eq(onlyCharm.oi.vanna, null, "for each quantity on its own");
  eq(onlyCharm.oi.charm[onlyCharm.strikes.indexOf(100)][0], 8e5, "while the one it returned is kept");
  eq(onlyCharm.oi.charm[onlyCharm.strikes.indexOf(105)][0], 0, "a measured zero stays a zero");

  const oneLeg = buildSurface([withOi(100, "2026-08-28", { call_vanna_oi: "-2e5" })], { spot: 100 });
  eq(oneLeg.oi.vanna[0][0], -2e5, "one leg alone is the cell's value, the missing leg is not read as a zero that was measured");

  const noFlow = buildSurface([
    withOi(100, "2026-08-28", full(1)),
    { strike: "105", expiry: "2026-08-28", ...full(9) },
  ], { spot: 100 });
  ok(!noFlow.strikes.includes(105), "a row that carries open-interest legs but no flow leg still opens no cell");
  eq(noFlow.oi.gamma.length, noFlow.strikes.length, "so the new grids never outrun the flow grid");

  const noisy = buildSurface([withOi(100, "2026-08-28", {
    call_gamma_oi: "123456789.123456789", put_gamma_oi: "0.000123456789", call_charm_oi: "x", put_charm_oi: null,
  })], { spot: 100 });
  eq(noisy.oi.gamma[0][0], 123456789, "values from 1,000 up are stored as whole numbers, which is what keeps 504 of them small");
  eq(noisy.oi.charm, null, "and an unparseable leg is no leg");
  const tiny = buildSurface([withOi(100, "2026-08-28", { call_gamma_oi: "0.000123456789", put_gamma_oi: "0" })], { spot: 100 });
  eq(tiny.oi.gamma[0][0], 0.000123457, "small values keep six significant digits");

  const card = buildCard({
    ticker: "TEST", row: { close: "100" }, features: null, strikes: [], ticks: [], expiries: [], maxPain: [], congress: [],
    surface: rows, chain: null, generatedAt: null, sessionDate: "2026-08-28", weights: null,
  });
  eq(card.panels.surface.status, "ok");
  assert.deepEqual(card.panels.surface.oi, surf.oi); checks++;
  eq(buildCard({
    ticker: "TEST", row: { close: "100" }, features: null, strikes: [], ticks: [], expiries: [], maxPain: [], congress: [],
    surface: [], chain: null, generatedAt: null, sessionDate: "2026-08-28", weights: null,
  }).panels.surface.oi, undefined, "an unavailable surface carries no oi field at all");
}

{
  const root = new URL("../", import.meta.url);
  const told = (src) => /\bon the feed's convention \(dealers long calls, short puts\)/i.test(src);
  const readers = [];
  for (const [dir, ext] of [["shared/", /\.js$/], ["assets/js/", /\.js$/], ["scripts/", /\.mjs$/], ["scripts/flows-legs/", /\.mjs$/]]) {
    for (const f of readdirSync(new URL(dir, root))) {
      if (!ext.test(f) || /\.bundle\.js$/.test(f) || f === "flows-card.js" || (dir === "scripts/" && f === "flows-pipeline.mjs")) continue;
      const src = readFileSync(new URL(dir + f, root), "utf8");
      if (/surface\??\.oi\b|\.oi\??\.(gamma|charm|vanna)\b|SURFACE_OI_LEGS/.test(src) && !told(src)) readers.push(dir + f);
    }
  }
  ok(readers.length === 0,
     "no AI fact, chart, brief or card consumer reads the stored open-interest grids until the registry ids of P3-19 exist " +
     "(or a reader labels them the feed's with the dealer clause); the nightly's shedder is their one writer besides the card builder, " +
     `and these read them: ${readers.join(", ")}`);
  const said = readFileSync(new URL("shared/flows-ask-gamma.js", root), "utf8"), bare = said.replace("On the feed's convention (dealers long calls, short puts), dealers", "Dealers");
  ok(told(said) && bare !== said && !told(bare), "the bar's gamma by strike opens on whose convention it is, and a build that leaves the clause out is a reader without it");
}

{
  const base = {
    ticker: "TEST", row: { close: "100" }, features: null,
    strikes: [], ticks: [], expiries: [], maxPain: [], congress: [],
    surface: [], chain: null, generatedAt: null, sessionDate: "2026-08-28",
    weights: null,
  };
  const dead = buildCard(base).panels;
  for (const key of ["darkpool", "oiDeltas", "volContext"]) {
    eq(dead[key].status, "unavailable",
       `an omitted ${key} raw defaults to a FAILED read — unavailable`);
    ok(dead[key].reason, "with a reason");
    ok(dead[key].note && dead[key].note.length > 60,
       "and the panel's own prose rides even when it is empty");
  }

  const quiet = buildCard({ ...base, darkpool: [], oiDeltas: [], termStructure: [], ivRank: [] }).panels;
  eq(quiet.darkpool.status, "quiet",
     "while a feed that ANSWERED with nothing is quiet — a different fact, " +
     "worth a different sentence on the page");
  eq(quiet.volContext.status, "quiet", "for the vol context too");

  const halfDead = buildCard({ ...base, darkpool: [], oiDeltas: [], termStructure: null, ivRank: [] }).panels.volContext;
  eq(halfDead.status, "unavailable",
     "a term half that never landed and a rank half read empty is NOT a quiet panel");
  ok(/term structure could not be read this run/.test(halfDead.reason),
     "and the reason names the half that failed — " + halfDead.reason);
  const halfLive = buildCard({ ...base, darkpool: [], oiDeltas: [],
    termStructure: [{ expiry: "2026-09-18", dte: 21, volatility: "0.3" }], ivRank: null }).panels.volContext;
  eq(halfLive.status, "ok", "one live half is still a panel");
  eq(halfLive.ivRank.status, "unavailable", "whose other half says unavailable for itself, never quiet");
  const garbled = buildCard({ ...base, darkpool: { data: "nope" }, oiDeltas: "x", termStructure: [], ivRank: [] }).panels;
  eq(garbled.darkpool.status, "unreadable", "a malformed dark-pool body is unreadable on the card");
  eq(garbled.oiDeltas.status, "unreadable", "as is a malformed OI body");

  const live = buildCard({
    ...base,
    darkpool: [{ executed_at: "2026-08-28T14:00:00Z", price: "100", size: 1000, premium: "100000" }],
    oiDeltas: [{ option_symbol: "TEST260918C00100000", oi_change: "500", curr_oi: 900 }],
    termStructure: [{ expiry: "2026-09-18", dte: 21, volatility: "0.3", implied_move_perc: "0.041" }],
    ivRank: [{ date: "2026-08-28", volatility: "0.3", iv_rank_1y: "44.0" }],
  }).panels;
  eq(live.darkpool.status, "ok", "a fed dark-pool panel is ok");
  eq(live.darkpool.rows[0].prem, 100000, "with the print's own dollars");
  eq(live.oiDeltas.rows[0].k, 100, "the OI delta's contract comes off the shared parser");
  eq(live.volContext.term.rows[0].impliedMovePerc, 0.041, "and the implied move survives as a number");
  eq(live.volContext.ivRank.rows[0].rank1y, 44, "beside a rank whose unit the payload states");
}

{
  const peers = [
    { t: "AAA", s: 71 }, { t: "BBB", s: 12 }, { t: "CCC", s: 3 },
    { t: "DDD", s: 0 },
    { t: "EEE", s: -8 }, { t: "GGG", s: -20 },
    { t: "FFF", s: null },
  ];
  const c = buildCohort({ ticker: "AAA", sector: "Technology", peers, pooled: false, minGroup: 3 });

  eq(c.status, "ok", "a cohort with scored peers is ok");
  eq(c.sector, "Technology", "and it NAMES the cohort, which is the panel's entire point");
  eq(c.n, 6,
     "counting the six peers that carried a score. The seventh carried null and was " +
     "DROPPED rather than coerced: Number(null) is 0, zero sits at the centre of the " +
     "dead band, and a phantom zero would drag the median — the one number this panel " +
     "is read for — toward a value nobody measured");
  eq(c.rank, 1, "this name is the strongest in its cohort");
  eq(c.score, 71, "at the score every other surface prints for it");
  eq(c.median, 1.5,
     "against a cohort median of 1.5 — so the name stands out from its own sector rather " +
     "than riding it, which is the answer the panel exists to give");
  eq(c.best, 71, "the cohort's extremes are published");
  eq(c.worst, -20, "signed, so the short end is not folded onto the long");

  eq(c.sameSide, 3, "three peers share this name's sign");
  eq(c.otherSide, 2, "two oppose it");
  eq(c.neutral, 1,
     "and the name scoring exactly zero is counted APART — it sits at the centre of the " +
     "dead band and holds no position, so folding it into either side would invent one");
  eq(c.sameSide + c.otherSide + c.neutral, c.n,
     "the three counts partition the cohort exactly, so a reader can check the arithmetic " +
     "rather than take it");

  eq(buildCohort({ ticker: "AAA", peers: [{ t: "AAA", s: 10 }, { t: "BBB", s: 4 }] }).median, 7,
     "an even-length cohort takes the mean of its two middle values — a list of two must " +
     "not report its larger member as the median, which is what a naive middle index does");
  eq(buildCohort({ ticker: "AAA", peers: [{ t: "AAA", s: 5 }] }).median, 5,
     "and a cohort of one is its own median");
  eq(buildCohort({ ticker: "AAA", peers: [{ t: "AAA", s: 5 }] }).n, 1,
     "with a size of one, which is itself the finding on that card");

  eq(c.pooled, false, "a level with enough members is reported as not pooled");
  eq(buildCohort({ ticker: "AAA", peers, pooled: true }).pooled, true,
     "and a pooled level says so — the name WAS adjusted, against a cohort that is not " +
     "its sector, which is the case a reader most needs flagged");
  eq(buildCohort({ ticker: "AAA", peers }).pooled, null,
     "while a caller that said nothing yields NULL, not false. 'This level was not pooled' " +
     "and 'nobody told this panel whether it was' are different facts, and the second must " +
     "not render as the reassuring first");
  eq(buildCohort({ ticker: "AAA", peers, sector: "" }).sector, null,
     "an empty sector label is null rather than an empty string a renderer would print");

  const many = Array.from({ length: 40 }, (_, i) => ({ t: "T" + i, s: 40 - i }));
  many.push({ t: "AAA", s: 100 });
  const big = buildCohort({ ticker: "AAA", peers: many });
  eq(big.n, 41, "the cohort's SIZE is the whole cohort");
  eq(big.rows.length, COHORT_ROWS,
     "while the rows carried are capped — a reader who cannot see the names behind the " +
     "median has a number to trust rather than a comparison to check, and forty names is " +
     "not a comparison either");
  eq(big.shown, COHORT_ROWS, "and the payload states the cut rather than leaving it inferred");
  ok(big.n > big.shown, "so the two numbers genuinely differ on this fixture");
  eq(big.rows[0].t, "AAA", "the rows are ordered strongest first");
  eq(big.rank, 1, "and the rank is over the WHOLE cohort, not over the shown slice");

  const tied = buildCohort({ ticker: "BBB", peers: [
    { t: "CCC", s: 5 }, { t: "AAA", s: 5 }, { t: "BBB", s: 5 }] });
  assert.deepEqual(tied.rows.map((r) => r.t), ["AAA", "BBB", "CCC"],
    "a cohort where every score ties is ordered by ticker, so a re-run writes identical " +
    "bytes rather than whatever the input order happened to be"); checks++;
  eq(tied.rank, 2, "and this name's rank falls out of that same total order");

  const noPeers = buildCohort({ ticker: "AAA" });
  eq(noPeers.status, "unavailable",
     "no peer list at all is UNAVAILABLE — the pool was not carried into the build");
  ok(/score itself is unaffected/.test(noPeers.reason),
     "and the reason says the score is unaffected, because a reader seeing an unavailable " +
     "panel beside a confident +71 needs to know which of the two is in doubt");
  ok(!("n" in noPeers) && !("median" in noPeers),
     "an unavailable panel carries no numbers at all");

  const allNull = buildCohort({ ticker: "AAA", peers: [{ t: "BBB", s: null }, { t: "CCC" }] });
  eq(allNull.status, "quiet",
     "a peer list that ARRIVED and held no scored name is QUIET — measured emptiness, not " +
     "an absent source, and the two are opposite facts about the same blank space");
  ok(!("median" in allNull), "and carries no numbers either");

  const absent = buildCohort({ ticker: "ZZZ", peers });
  eq(absent.status, "quiet",
     "a cohort that was measured but does not contain this name is QUIET rather than an " +
     "error: a card can be built for a name the scorer dropped after the cohort was " +
     "assembled, and inventing a rank for it would be worse than saying so");
  ok(/held 6 name/.test(absent.reason),
     "and the reason still reports the cohort's own size, which is the part that was measured");

  eq(buildCohort({}).status, "unavailable", "no ticker is unavailable, not a throw");

  ok(COHORT_NOTES.median.length > 40 && /near zero is/.test(COHORT_NOTES.median),
     "the payload carries the note that a median near zero is the ORDINARY outcome of " +
     "neutralisation and not a finding — without it a reader draws a sector call out of " +
     "a number that has had the sector removed from it");
  ok(/reference bucket/.test(COHORT_NOTES.pooled),
     "and the note explaining that a pooled name was adjusted against a cohort that is " +
     "not its sector");
  eq(c.notes, COHORT_NOTES, "the notes ride on the panel rather than on the renderer");
}

{
  const oiRow = (t, change, i) => ({
    option_symbol: `${t}260918C0015${i}000`,
    underlying_symbol: t,
    oi_change: String(change),
    last_oi: 40000,
    curr_oi: 40000 + change,
    curr_date: "2026-08-21", last_date: "2026-08-20",
  });

  const oiRaw = { data: [
    oiRow("AAA", 9000, 1), oiRow("BBB", 5000, 2), oiRow("AAA", 4000, 3),
    oiRow("CCC", 1000, 4), oiRow("DDD", -2000, 5),
  ] };
  const dpRaw = { data: [
    { ticker: "BBB", premium: "8000000", executed_at: "2026-08-21T19:59:00Z", price: "10", size: 800000 },
    { ticker: "AAA", premium: "3000000", executed_at: "2026-08-21T19:40:00Z", price: "10", size: 300000 },
    { ticker: "EEE", premium: "9000000", executed_at: "2026-08-21T19:02:00Z", price: "10", size: 900000 },
  ] };
  const names = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG", "HHH", "III", "JJJ"];
  const idx = indexMarketCross({
    oiChange: oiRaw, darkpool: dpRaw,
    limits: { oiChange: 5, darkpool: 100 },
    tickers: names, sessionDate: "2026-08-24",
  });

  eq(measureOrder([9, 5, 4, 1, -2]), "descending", "a falling list is descending");
  eq(measureOrder([1, 2, 3]), "ascending", "and a rising one ascending");
  eq(measureOrder([1, 3, 2]), null, "a list that turns is neither, and says so");
  eq(measureOrder([4, 4, 4]), null,
     "a list of identical values is reported as UNORDERED rather than as descending — it " +
     "satisfies both tests, and the reading that claims least is the honest one");
  eq(measureOrder([9, null, 4]), null,
     "one gap makes the sequence unjudgeable: an ordering measured across a hole is a " +
     "claim about rows nobody read");
  eq(measureOrder([7]), null, "one row is not an order");

  eq(measureOiBasis([{ oi_change: "500", curr_oi: 1500, last_oi: 1000 }]).basis, "contracts",
     "a change that reconciles with curr_oi minus last_oi is a CONTRACT COUNT");

  eq(measureOiBasis([
    { oi_change: "15.6149126946672959", curr_oi: 35207, last_oi: 2119 },
    { oi_change: "0.21534300646906180330", curr_oi: 33253, last_oi: 27361 },
  ]).basis, "ratio",
     "and the feed's own documented example reconciles as a RATIO of the previous " +
     "snapshot — the two forms are what this reconciliation exists to tell apart");
  eq(measureOiBasis([{ oi_change: "9", curr_oi: 500, last_oi: 100 }]).basis, null,
     "a change that reconciles as neither resolves to no basis at all, rather than to the " +
     "more plausible-looking of two guesses");
  eq(measureOiBasis([{ oi_change: "5" }]).checked, 0,
     "rows without both snapshots are not checked, and an unchecked row votes for nothing");

  const a = readCrossFeed(idx.oiChange, "AAA");
  eq(a.status, "ok", "a name inside the feed reads ok");
  eq(a.present, true, "and says so as data");
  eq(a.rank, 1, "its rank is the BEST position it holds, not its last");
  eq(a.population, 5, "and the rank travels with the population it sits inside");
  eq(a.count, 2, "with the number of its own rows in the feed, so one line and a whole book " +
     "are not the same reading");
  eq(a.value, 9000, "the value it ranked on is published");
  eq(a.unit, "contracts", "with its unit");
  eq(a.unitOne, "contract", "and the singular that agrees with a value of one");
  eq(a.kind, "count", "and the kind a renderer needs to format it at all");

  const f = readCrossFeed(idx.oiChange, "FFF");
  eq(f.status, "quiet",
     "a name the feed was READ without finding is QUIET, not unavailable: the request " +
     "succeeded and the market answered, and only the third silence is a fact about the market");
  eq(f.present, false, "and it is present:false rather than a missing key");
  eq(f.population, 5, "the absence still carries the population it was measured against");
  eq(f.cut, -2000, "and the value the last place actually held, so a near miss and a name " +
     "nowhere near it are different readings on the page");
  eq(f.ordered, "descending", "which is only a cut-off because the ordering was measured");
  eq(f.capped, true,
     "and the feed FILLED the five rows this call asked for, so the name really was below a cut");
  ok(/did not/.test(f.reason) === false && /is not in/.test(f.reason),
     "the sentence states the absence without claiming the name was quiet");
  ok(/selection, not about this name's own/.test(f.reason),
     "and says outright that this is a fact about a market-wide selection rather than " +
     "about the name — the reading that turns 'not extreme today' into 'nothing happened' " +
     "is the one this panel exists to prevent");
  ok(!("rank" in f) && !("value" in f),
     "a name outside the feed carries NO rank and NO value: a rank of zero or a value of " +
     "zero would be the confident-zero defect wearing a cross-section's clothes");

  const loose = indexMarketCross({
    oiChange: oiRaw, darkpool: dpRaw,
    limits: { oiChange: 100, darkpool: 100 },
    tickers: names, sessionDate: "2026-08-24",
  });
  eq(loose.oiChange.capped, false,
     "five rows against a request for a hundred is a feed that was not truncated by this run");
  ok(/fewer rows than the 100 requested/.test(readCrossFeed(loose.oiChange, "FFF").reason),
     "and the absence says so, because 'below the cut' would assert a threshold this run " +
     "never imposed");

  const dp = readCrossFeed(idx.darkpool, "AAA");
  eq(dp.ordered, "descending", "the print feed came back newest first");
  eq(dp.orderedBy, "execution time, newest first",
     "and the ordering is named, because a rank inside a recency list means something " +
     "entirely different from a rank inside a size list");
  eq(dp.cut, null, "so there is no dollar cut-off to quote");
  eq(dp.cutAt, "2026-08-21T19:02:00Z",
     "and the cut is the TIME the market-wide window reaches back to — the fact that " +
     "actually decides whether a name could have been in it");
  eq(dp.kind, "money", "the print's size is money");
  eq(dp.at, "2026-08-21T19:40:00Z", "and its own print carries the stamp it was ranked at");

  eq(idx.oiChange.asOf, "2026-08-21", "the feed publishes the session ITS OWN ROWS describe");
  eq(idx.oiChange.asOfStated, true, "and says that it stated one");
  eq(idx.oiChange.sameSession, false,
     "which is NOT the session the cards describe — the feed updates this feed at about " +
     "06:45 ET and this pipeline runs after the close, so a live join is normally a prior " +
     "session's cross-section laid onto today's per-name data");
  const sameDay = indexMarketCross({
    oiChange: oiRaw, darkpool: dpRaw, limits: { oiChange: 5 },
    tickers: names, sessionDate: "2026-08-21",
  });
  eq(sameDay.oiChange.sameSession, true, "a feed dated to the card's own session says so");
  const undated = indexMarketCross({
    oiChange: { data: oiRaw.data.map((r) => ({ ...r, curr_date: undefined })) },
    darkpool: dpRaw, limits: { oiChange: 5 },
    tickers: names, sessionDate: "2026-08-24",
  });
  eq(undated.oiChange.asOfStated, false, "a feed that states no date of its own says THAT");
  eq(undated.oiChange.sameSession, null,
     "and sameSession is NULL, never false: 'this ranking is from another session' and " +
     "'nobody said which session this ranking is from' are different facts, and the " +
     "second must not render as the first");
  eq(readCrossFeed(undated.oiChange, "AAA").asOf, null,
     "the per-name reading carries the refusal too, rather than borrowing the card's date");

  const lateEve = indexCrossFeed("darkpool", { data: [
    { ticker: "AAA", premium: 900000, executed_at: "2026-01-06T00:10:00Z" },
    { ticker: "BBB", premium: 800000, executed_at: "2026-01-06T00:45:00Z" },
  ] }, { limit: 2, tickers: ["AAA", "BBB"], sessionDate: "2026-01-05" });
  eq(lateEve.asOf, "2026-01-05",
     "a print executed 19:10 ET belongs to that evening's session, though its UTC stamp " +
     "reads the next day — the ISO prefix of an instant is not its Eastern day");
  eq(lateEve.sameSession, true,
     "so a feed made entirely of late prints IS this card's session, and the page no " +
     "longer disowns rows that are its own");
  eq(lateEve.asOfSessions, 1,
     "and they span ONE session, not two — the count that would have printed " +
     "'its rows span 2 sessions' over a feed inside a single evening");

  const summerEve = indexCrossFeed("darkpool", { data: [
    { ticker: "AAA", premium: 900000, executed_at: "2026-07-07T00:10:00Z" },
  ] }, { limit: 1, tickers: ["AAA"], sessionDate: "2026-07-06" });
  eq(summerEve.asOf, "2026-07-06",
     "and the same holds under EDT, so the answer is read through the zone rather than " +
     "an offset that is right for half the year");

  const mkOi = (v) => ({ underlying_symbol: "AAA", option_symbol: "AAA260918C00150000",
                         oi_change: String(v), oi_diff_plain: v, curr_oi: 100 + v,
                         last_oi: 100, curr_date: "2026-08-21" });
  const desc = indexCrossFeed("oiChange",
    { data: [199, 196, 193, 190].map(mkOi) },
    { limit: 4, tickers: ["AAA"], sessionDate: "2026-08-21" });
  const asc = indexCrossFeed("oiChange",
    { data: [190, 193, 196, 199].map(mkOi) },
    { limit: 4, tickers: ["AAA"], sessionDate: "2026-08-21" });
  eq(desc.ordered, "descending", "a feed running downwards is measured as such");
  eq(asc.ordered, "ascending", "and one running upwards as such — the reason to measure");
  eq(desc.cut, 190, "the cut is the last-included value in ranked order");
  eq(asc.cut, 190,
     "which on an ASCENDING feed is the first row, not the last: publishing 199 there " +
     "would announce the feed's own maximum as the floor everything cleared");
  const noOrder = indexCrossFeed("oiChange",
    { data: [190, 199, 193, 196].map(mkOi) },
    { limit: 4, tickers: ["AAA"], sessionDate: "2026-08-21" });
  eq(noOrder.ordered, null, "a feed in no measurable order says so");
  eq(noOrder.cut, null,
     "and publishes NO cut, because a value from an arbitrary position is not a threshold");

  eq(indexCrossFeed("oiChange", undefined, { tickers: names }).status, "unavailable",
     "a feed the run never carried in is unavailable");
  eq(indexCrossFeed("oiChange", { __failed: "HTTP 500" }, { tickers: names }).status, "unavailable",
     "and so is one whose fetch threw");
  ok(/HTTP 500/.test(indexCrossFeed("oiChange", { __failed: "HTTP 500" }, {}).reason),
     "with the feed's own reason carried through rather than paraphrased");
  const emptyFeed = indexCrossFeed("darkpool", { data: [] },
    { limit: 100, tickers: names, sessionDate: "2026-08-24" });
  eq(emptyFeed.status, "quiet",
     "a feed that ANSWERED and held nothing is quiet — the request worked and the market " +
     "was silent, which is the one arm of the three that is a reading");
  eq(emptyFeed.coverage.in, 0,
     "the INDEX's coverage is a measured zero rather than an absent count");
  ok(/none missed it/.test(readCrossFeed(emptyFeed, "AAA").reason),
     "and a name's reading against an empty feed says nobody made it and nobody missed it, " +
     "which is not the same sentence as missing a cut");

  const gappy = indexCrossFeed("oiChange", { data: [
    { underlying_symbol: "AAA", oi_change: null, curr_oi: 10, last_oi: 5 },
    { underlying_symbol: "BBB", oi_change: "300", curr_oi: 305, last_oi: 5 },
  ] }, { limit: 100, tickers: ["AAA", "BBB"] });
  eq(gappy.population, 1,
     "a row whose change the feed did not publish is counted OUT of the population, not " +
     "carried at zero — Number(null) is 0 and a zero here would rank a name on a reading " +
     "nobody took");
  eq(readCrossFeed(gappy, "AAA").present, false,
     "so the name with the unpublished change reads as not in the feed rather than as a " +
     "contract change of nothing");

  const panel = buildMarketCross(idx, "AAA", { asOf: "2026-08-24" });
  eq(panel.status, "ok", "the panel is ok when at least one feed was measured");
  eq(panel.asOf, "2026-08-24", "and carries the session the CARD describes");
  eq(panel.feeds.oiChange.rank, 1, "with each feed's own reading under its own key");
  eq(panel.coverage.oiChange.of, 10, "and the coverage of the join across the deep names");
  ok(!("coverage" in panel.feeds.oiChange),
     "which lives on the PANEL and not on each feed reading: how far the join reached is a " +
     "fact about the join, identical on all fifty cards, and the same number in two places " +
     "on one payload is two numbers that will eventually stop agreeing");
  eq(panel.coverage.oiChange.in, 4,
     "measured, not asserted: four of the ten names carded appear in this feed");
  eq(panel.coverage.darkpool.in, 3, "and three of them in the print feed");
  eq(panel.notes, CROSS_NOTES, "the prose rides on the payload, since shared/ never reaches a browser");

  eq(buildMarketCross(null, "AAA").status, "unavailable",
     "no index at all is an unavailability, not an absence of market activity");
  const bothDown = buildMarketCross({
    oiChange: indexCrossFeed("oiChange", { __failed: "timeout" }, {}),
    darkpool: indexCrossFeed("darkpool", null, {}),
  }, "AAA");
  eq(bothDown.status, "unavailable", "and so is a run where neither feed could be read");
  const halfDown = buildMarketCross({
    oiChange: idx.oiChange,
    darkpool: indexCrossFeed("darkpool", { __failed: "timeout" }, {}),
  }, "AAA");
  eq(halfDown.status, "ok",
     "but ONE feed down and one read is an ordinary run, and the reader gets the half " +
     "that exists rather than a blank panel");
  eq(halfDown.feeds.darkpool.status, "unavailable", "with the dead half saying which it is");

  const bare = { ticker: "AAA", row: { close: "100" }, features: {}, sessionDate: "2026-08-24" };
  eq(buildCard({ ...bare, marketCross: idx }).panels.marketRank.status, "ok",
     "buildCard mounts the join as a panel of its own");
  eq(buildCard({ ...bare, marketCross: idx }).panels.marketRank.feeds.oiChange.rank, 1,
     "carrying this name's own reading rather than the whole index");
  eq(buildCard(bare).panels.marketRank.status, "unavailable",
     "and a card built without the index says so rather than omitting the key, which is " +
     "what lets a renderer tell a failed run from a card that predates the join");

  ok(/SELECTIONS/.test(CROSS_NOTES.absence),
     "the payload states in words that these lists are selections rather than the market");
  ok(/exchange-traded-fund/.test(CROSS_NOTES.absence),
     "and names the exclusion the feed documents — the open-interest list carries no index " +
     "or fund contracts, so a fund's absence from it is a fact about the list's construction " +
     "and not a reading of the fund");
  ok(/06:45/.test(CROSS_NOTES.timing) && /17:30 Eastern/.test(CROSS_NOTES.timing) &&
     !/05:15/.test(CROSS_NOTES.timing),
     "and names both clocks, which is the whole of the timing trap — the pipeline's being " +
     "the post-close schedule it now fires on, not the 05:15 one it never kept");
  ok(/population/.test(CROSS_NOTES.rank),
     "and says a rank is meaningless without the population beside it");
}

{
  const greekLadder = (call, put) => [
    { expiry: "2026-09-18", call_vanna: call, put_vanna: put },
    { expiry: "2026-10-16", call_vanna: 10, put_vanna: -10 },
  ];
  const vannaSay = (call, put) => {
    const card = buildCard({
      ticker: "T", row: {}, features: {},
      expiries: greekLadder(call, put), sessionDate: "2026-09-08",
    });
    const lead = card.panels.vanna && card.panels.vanna.lead;
    return lead ? lead.say : "";
  };

  ok(/split evenly between the call and put legs/.test(vannaSay(500, -500)),
     "a greek expiry whose call and put legs are equal in magnitude says they are " +
     "split evenly, never that one carries it"); checks++;
  ok(!/mostly/.test(vannaSay(500, -500)),
     "and the word 'mostly' does not appear on a measured balance"); checks++;
  ok(/carried mostly by the call leg/.test(vannaSay(900, -100)),
     "a strictly larger call leg is named as carrying it"); checks++;
  ok(/carried mostly by the put leg/.test(vannaSay(100, -900)),
     "and so is a strictly larger put leg — the tie-break is not a default to calls"); checks++;

  const aggrRows = [];
  for (let i = 0; i < 40; i++) {
    aggrRows.push({

      option_symbol: `T260918C${String((100 + i) * 1000).padStart(8, "0")}`,
      volume: 100, ask_volume: 60, bid_volume: 40,
    });
  }

  const noSpot = buildAggressor(aggrRows, { spot: 0 });
  eq(noSpot.status, "ok", "the no-spot aggressor fixture builds a live ladder"); checks++;
  ok(noSpot.lead, "and carries a lead to assert against"); checks++;
  {
    ok(/low-strike end/.test(noSpot.lead.say),
       "with no usable spot the ladder keeps the LOWEST strikes, and the lead says so " +
       "rather than claiming they were drawn nearest the money"); checks++;
    ok(!/nearest the money/.test(noSpot.lead.say),
       "and never claims a selection the code did not make"); checks++;
  }
  const withSpot = buildAggressor(aggrRows, { spot: 120 });
  eq(withSpot.status, "ok", "and so does the with-spot one"); checks++;
  {
    ok(!/low-strike end/.test(withSpot.lead.say),
       "and with a usable spot the low-strike wording is not used instead"); checks++;
  }

  const cancelling = [
    { option_symbol: "T260918C00100000", volume: 100, ask_volume: 100, bid_volume: 0 },
    { option_symbol: "T260918P00100000", volume: 200, ask_volume: 150, bid_volume: 50 },
  ];
  const zeroed = buildAggressor(cancelling, { spot: 100 });
  eq(zeroed.status, "ok", "the cancelling-aggressor fixture builds a live ladder"); checks++;
  ok(zeroed.lead, "and carries a lead"); checks++;
  {
    ok(/cancel/.test(zeroed.lead.say),
       "a strike whose call and put aggressor cancel says exactly that"); checks++;
    ok(!/(same|equal) size/.test(zeroed.lead.say),
       "and never that calls and puts were lifted in the same size, which a zero " +
       "signed net does not establish"); checks++;
  }
}

{
  const session = "2026-08-24";
  const day = (n) => new Date(Date.parse(session + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const candles = [];
  let px = 100;
  for (let i = 45; i >= 0; i--) {
    const d = new Date(Date.parse(session + "T00:00:00Z") - i * 86400000);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    px *= Math.exp((i % 2 ? 1 : -1) * 0.012);
    candles.push([d.toISOString().slice(0, 10), px, px * 1.01, px * 0.99, px, 2e6 + i * 1e4]);
  }
  candles.push([day(1), 140, 150, 130, 145, 9e8]);
  const row = (dte) => {
    let gc = 0, gp = 0, dc = 0, dp = 0, vc = 0, vp = 0, cc = 0, cp = 0;
    for (const k of [85, 95, 100, 105, 115]) {
      const c = blackScholesGreeks({ spot: 100, strike: k, days: dte, vol: 0.4, rate: 0.04, type: "C" });
      const p = blackScholesGreeks({ spot: 100, strike: k, days: dte, vol: 0.4, rate: 0.04, type: "P" });
      gc += c.gamma * 4e5; gp += p.gamma * 2e5; dc += c.delta * 4e5; dp += p.delta * 2e5;
      vc += c.vanna * 4e5; vp += p.vanna * 2e5; cc += 50 * c.charmPerDay * 4e5; cp += 50 * p.charmPerDay * 2e5;
    }
    return { expiry: day(dte), call_gex: gc, put_gex: -gp, call_delta: dc, put_delta: dp,
      call_vanna: vc, put_vanna: vp, call_charm: cc, put_charm: cp };
  };
  const expiries = [{ ...row(4), expiry: day(0) }, row(4), row(11), row(32)];
  const input = {
    ticker: "VAR", row: { close: "100" },
    features: { spot: 100, atr: 2, netGamma: 5e5, gRegime: "long", gRegimeFrom: "book", gammaBookRaw: 1234,
      gammaBookShare: 0.3, iv30: 0.4, candles, closes: candles.map((c) => c[4]), closeDates: candles.map((c) => c[0]) },
    strikes: [], ticks: [], expiries, generatedAt: "2026-08-25T09:00:00Z", sessionDate: session,
    ivRank: [], termStructure: [],
    variation: { probe: { call: "raw", put: "raw" }, kc: { status: "ok", value: 50, n: 200, iqrRatio: 0.2 },
      unit: { family: "share", used: "share" }, vannaScale: { status: "agree", ratio: 1, n: 5 } },
  };
  const card = buildCard(input);
  const v = card.panels.variation;
  eq(v.status, "ok", "every card carries the hedging panel, built from the expiry ladder the card already reads");
  eq(v.gammaSource, "book", "its gamma channel is the open-interest book");
  eq(v.inputs.expiries.live, 3, "the expiry that lapsed at the session's close is not in the book");
  ok(v.inputs.rollOff && v.inputs.rollOff.expiries === 1 && /context, not a flow/.test(v.inputs.rollOff.what),
     "and its delta is published as context with no flow sign");
  ok(v.inputs.adv > 1e8 && v.inputs.adv < 3e8, `the candle dated after the session does not reach the typical day (${v.inputs.adv})`);
  eq(card.regime.bookGamma, v.inputs.gammaBook, "the regime carries the book's net in dollars per 1% beside the flow's");
  eq(card.regime.labelFrom, "book", "and says the label was read from the book");
  eq(card.regime.labelValue, 1234, "with the number the label was read from beside it (defect 5)");
  eq(card.regime.label, "long", "so the label agrees with the sign of that number");
  eq(card.regime.flowLabel, "long", "and the flow's own label is published separately, never in the label's place");
  ok(!("netGamma" in card.regime), "no field in the regime is an unlabelled 'netGamma' that could be read as the book");
  {
    const b = buildCard({ ...input, features: { ...input.features, netGamma: 161614, gammaBookRaw: -2.5e5, gRegime: "long", gRegimeFrom: "flow" } });
    eq(b.regime.label, "short", "card B's shape, a positive flow next to a negative book, is labelled short from the book");
    ok(b.regime.labelValue < 0 && b.regime.flowGamma > 0, "with the book's negative number as its value and the flow kept as flow");
    const f = buildCard({ ...input, features: { ...input.features, gammaBookRaw: null, netGamma: -3e5 } });
    eq(f.regime.labelFrom, "flow", "with no book the label says it was read from the flow");
    ok(f.regime.label === "short" && f.regime.labelValue === -3e5, "and carries the flow's own number");
  }
  eq(card.panels.calendar.schedule[0].expiry, day(4), "the roll-off starts at the first live expiry");
  ok(card.panels.vanna.rows.every((r) => r.expiry > session), "and so does every greek ladder");

  const noVanna = buildCard({ ...input, expiries: expiries.map((r) => ({ ...r, call_vanna: null, put_vanna: null })) });
  const nv = noVanna.panels.variation;
  eq(nv.status, "ok", "ablating the vanna rows leaves the panel standing");
  eq(nv.channels.vanna, null, "with vanna silent");
  ok(nv.silences.some((q) => q.channel === "vanna"), "and saying so");
  ok(nv.channels.gamma && nv.channels.charm, "while gamma and charm keep their readings");
  eq(nv.channels.gamma.perSigma, v.channels.gamma.perSigma, "unchanged");
  eq(nv.channels.charm.perSession, v.channels.charm.perSession, "both of them");

  const cross = buildCard({ ...input, ivRank: null, termStructure: null, unfetched: "never requested" });
  eq(cross.panels.variation.status, "ok", "a cross-section card builds the panel too, from the enrichment already in hand");
  ok(cross.panels.variation.silences.some((q) => q.channel === "vannaSize" && /0 daily implied-volatility changes/.test(q.reason)),
     "with the vol size silent, since the implied-volatility history is a deep-card read");

  const bare = buildCard({ ...input, variation: undefined });
  ok(bare.panels.variation.silences.some((q) => q.code === "kc-unmeasured") &&
     bare.panels.variation.silences.some((q) => q.code === "vanna-unchecked"),
     "with no run-level probes the charm and vanna dollars stay silent rather than borrowing a default");

  ok(card.panels.vanna.dealerRule === "call − put" && card.panels.vanna.rows.every((r) => r.dealer !== null),
     "with the run's probe reading both legs raw, the vanna ladder publishes its dealer net per expiry");
  const unsettled = buildCard({ ...input, variation: { ...input.variation, probe: { call: "raw", put: "undetermined" } } });
  for (const k of ["vanna", "charm"]) {
    ok(unsettled.panels[k].dealerRule === null && unsettled.panels[k].rows.every((r) => r.dealer === null) &&
       /could not settle/.test(unsettled.panels[k].dealerWhy || ""),
       `when the probe cannot settle the put leg, the ${k} ladder publishes no dealer net and says why`);
  }
  eq(unsettled.panels.variation.conventions.putToDealer.vanna, null,
     "the hedging panel silences the same net, so the two surfaces cannot disagree");
  eq(unsettled.panels.deltaExposure.dealerRule, "call − put", "while delta, whose put sign the probe does not test, keeps its net");
  const negated = buildCard({ ...input, variation: { ...input.variation, probe: { call: "raw", put: "negated" } } });
  const nr = negated.panels.charm.rows[0];
  ok(negated.panels.charm.dealerRule === "call + put" && Math.abs(nr.dealer - (nr.call + nr.put)) < 1e-6,
     "and a probe that finds put charm negated nets charm as call + put, matching the hedging panel's multiplier");
  eq(negated.panels.variation.conventions.putToDealer.charm, 1, "which uses the same sign");

  const inverted = buildLevels({ spot: 100, atr: 2, callWall: 95, putWall: 104, maxPain: 100 });
  const lab = Object.fromEntries(inverted.levels.map((l) => [l.kind, l.label]));
  ok(!("call_wall" in lab) && !("put_wall" in lab),
     "a call wall below spot or a put wall above it is not published at all: the book's walls are argmax on their own side of spot");
  const usual = buildLevels({ spot: 100, atr: 2, callWall: 104, putWall: 95 });
  eq(Object.fromEntries(usual.levels.map((l) => [l.kind, l.label])).call_wall, "Call wall",
     "while one on the conventional side keeps its name");

  const vc = buildCard({ ...input, termStructure: [{ expiry: day(4), dte: 3, volatility: 0.4 }, { expiry: session, dte: 0, volatility: 0.9 }],
    ivRank: [{ date: day(1), volatility: 0.5, close: 101 }, { date: session, volatility: 0.4, close: 100 }] }).panels.volContext;
  eq(vc.term.rows.length, 1, "the term structure drops the expiry that lapsed at the session's close");
  eq(vc.term.rows[0].dte, 4, "and counts days from the session, as the greeks on the same card do, not the feed's 3");
  ok(vc.ivRank.rows.every((r) => r.date <= session) && vc.ivRank.afterSession === 1,
     "the implied-volatility history drops the row dated after the session and counts it");
}

{
  const row = (i) => ({ strike: String(50 + i), call_gamma_ask: "6e5", call_gamma_bid: "4e5", put_gamma_ask: "-1e5", put_gamma_bid: "-1e5" });
  const page = (n) => Array.from({ length: n }, (_, i) => row(i));
  eq(SPOT_EXPOSURE_PAGE, 500, "the strike-ladder page is 500 rows, the limit the nightly asks for");
  ok(buildGammaProfile(page(SPOT_EXPOSURE_PAGE), { spot: 200 }).truncated === true,
     "UW-F12: a ladder that fills the feed's 500-row page is flagged truncated, since strikes beyond it were never read and its sums depend on the window");
  ok(buildGammaProfile(page(SPOT_EXPOSURE_PAGE - 1), { spot: 200 }).truncated === false, "and one row short of a full page is not");
  const pipe = nightlySource();
  ok(/pathFor\("spot-exposures-strike", \{ ticker \}\), \{ \.\.\.band, \.\.\.dated, limit: SPOT_EXPOSURE_PAGE \}/.test(pipe),
     "and the nightly asks for exactly that page through the same constant");

  const priceOnly = [{ price: "100", call_gamma_ask: "1e8", call_gamma_bid: "1e8", put_gamma_ask: "-1e8", put_gamma_bid: "-1e8", call_gamma_oi: "1e9", put_gamma_oi: "-1e9" }];
  eq(buildGammaProfile(priceOnly, { spot: 100 }).status, "unavailable",
     "UW-F14: a by-strike row that carries only `price` (the underlying's, not a strike) is not a strike: its gamma is not stacked on the spot");
  eq(buildSurface([{ price: "100", expiry: "2026-09-18", call_gamma_ask: "1e8", call_gamma_bid: "1e8", put_gamma_ask: "-1e8", put_gamma_bid: "-1e8" }], { spot: 100 }).status,
     "unavailable", "and neither is the surface's");
  eq(buildGammaProfile([{ strike: "95", price: "100.4", call_gamma_ask: "1e8", call_gamma_bid: "1e8", put_gamma_ask: "0", put_gamma_bid: "0" }], { spot: 100 }).bars[0].k, 95,
     "while a row with both keeps the strike");
}

{
  const exp = (expiry, c, p) => ({ expiry, call_gex: String(c), put_gex: String(p) });
  const rows = [exp("2026-09-18", 1e5, -1e5), exp("2026-10-16", 3e5, -2e5), exp("2026-11-20", 5e5, -4e5), exp("2026-09-15", 9e9, -9e9)];
  near(expiryGammaShare(rows, "2026-09-18", { asOf: "2026-09-15" }), 2e5 / (2e5 + 5e5 + 9e5), 1e-4,
       "UW-F13: an expiry's share is its gross gamma over the live book's, with the contracts that expired at the close left out");
  eq(expiryGammaShare(rows, "2026-09-15", { asOf: "2026-09-15" }), 0, "so an expiry that has already closed holds none of it");
  eq(expiryGammaShare([], "2026-09-18", { asOf: "2026-09-15" }), null, "an empty book has no share to state");
  eq(expiryGammaShare(rows, null, { asOf: "2026-09-15" }), null, "and no expiry has none");
  const lv = buildLevels({ spot: 100, atr: 2, maxPain: 101, maxPainExpiry: "2026-09-18", maxPainShare: 0.1, callWall: 110, putWall: 90 });
  const pain = lv.levels.find((x) => x.kind === "max_pain");
  ok(pain.expiry === "2026-09-18" && pain.share === 0.1 && pain.thin === true && pain.line === MAX_PAIN_MIN_SHARE,
     "the max-pain level carries its expiry, its share of the book and whether that share is under the line");
  ok(buildLevels({ spot: 100, atr: 2, maxPain: 101, maxPainExpiry: "2026-09-18", maxPainShare: 0.4 }).levels[0].thin === false,
     "a share over the line is not thin");
  ok(!("expiry" in buildLevels({ spot: 100, atr: 2, maxPain: 101 }).levels[0]), "and a level with no expiry given carries none");
  const complete = buildCard({
    ticker: "ZZZ", row: { close: "100" }, features: { spot: 100, atr: 2 }, strikes: [], ticks: [], sessionDate: "2026-09-15",
    expiries: rows, maxPain: [{ expiry: "2026-09-18", max_pain: "101" }, { expiry: "2026-10-16", max_pain: "99" }],
  });
  const cp = complete.panels.levels.levels.find((x) => x.kind === "max_pain");
  ok(cp && cp.expiry === "2026-09-18" && cp.thin === true && cp.share < MAX_PAIN_MIN_SHARE,
     `and the card publishes it: the nearest expiry holds ${cp && cp.share} of a book whose other expiries dwarf it`);
}

console.log(`✓ flows-card: ${checks} assertions — numOrNull discipline, field polarity, ATR-normalised levels, dealer-signed gamma, cumulated path, dated gross roll-off, a priced band that is never a forecast, a full source-ablation sweep, wave-2 panels holding the three-silences boundary, a cohort panel that finally names the cross-section the score was neutralised against, and a market-wide join whose ordering and unit are MEASURED rather than assumed, whose absences are quiet with the cut they missed, and whose rank never claims the session it was not read in`);
