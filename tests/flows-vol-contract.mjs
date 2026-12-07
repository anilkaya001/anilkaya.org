import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  vnum, round, rvEstimators, ivRankPercentile, varianceRiskPremium, eventVariance, forwardVol, yangZhang,
  parkinsonVol, gapShare, closeToCloseVol, rollingVol, ols, zAgainst, buildRvPanel, buildConePanel, buildTermPanel,
  buildSkewPanel, buildIvDynamics, buildVrpPanel, buildAnomalyPanel, buildSentimentPanel, buildCharacterPanel,
  characterVote, buildVolRadar, pickMonthlyExpiry, isStandardMonthly, regularSessionRows, toBars, exEventSlope, exEventVol,
  crossSectionPercentiles, volSummary, volVote, viewOfRichCheap, halfLifeClass, eventDayOf, VOL_WHY, RICH_CHEAP_WEIGHTS,
  RV_WINDOWS, MIN_HISTORY, TERM_MIN_SAMPLES, SKEW_ROLL_DTE, addDays, dayDiff,
  dailyYangZhangVariance, olsHac, harFit, harVrp, harPanel, HAR_LABEL, HAR_MIN_ROWS, HAR_SPAN,
} from "../shared/flows-vol.js";
import {
  runVolLeg, volNames, attachVol, cardXPayload, regimePayload, publishVol, volRequest, radarRequest, yearOfCandles,
  errorCode, VOL_DEPTH_READS, VOL_INDEX_NAMES, VOL_PANELS, CARD_X_CAP,
} from "../scripts/flows-legs/vol.mjs";
import { compare as cpuCompare, assertBudget } from "./lib/cpu-budget.mjs";
import { fakeVolVendor, fakeListedExpiries, weekdaysEnding } from "../scripts/flows-legs/vol-fake.mjs";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m); n++; };
const near = (a, b, tol, m) => { assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${m}: ${a} vs ${b} (tol ${tol})`); n++; };

const FX = JSON.parse(readFileSync(new URL("./fixtures-vol-probe.json", import.meta.url), "utf8"));
const S = FX.session;

{
  const r = rvEstimators({ closes: [100, 101, 99.5, 100.5, 102, 101],
    highLow: [[101.5, 99], [102, 100.2], [101, 99.1], [101.2, 99.8], [102.6, 100.4]] });
  near(r.closeToClose, 0.21292724883866165, 1e-10, "rv.estimators: close-to-close sample sd x sqrt(252)");
  near(r.zeroMeanRms, 0.19305031003860926, 1e-10, "rv.estimators: zero-mean RMS");
  near(r.parkinson, 0.18892508278422787, 1e-10, "rv.estimators: Parkinson high-low");
  const q = ivRankPercentile([0.3, 0.35, 0.4, 0.25, 0.5, 0.45, 0.32], 0.4);
  near(q.rank, 0.6, 1e-12, "iv.rank-vs-percentile: rank is the position in the min-max range");
  near(q.percentile, 0.7142857142857143, 1e-12, "iv.rank-vs-percentile: percentile counts today in");
  const v = varianceRiskPremium(0.418, 0.356);
  near(v.volPoints, 0.062, 1e-12, "vrp.variance-and-vol-units: vol points");
  near(v.variance, 0.047988, 1e-12, "vrp.variance-and-vol-units: variance");
  near(v.relativeToForecast, 0.17415730337078653, 1e-12, "vrp.variance-and-vol-units: relative to the forecast");
  near(v.ratioVar, 1.3786453730589572, 1e-12, "vrp.variance-and-vol-units: variance ratio");
  eq(varianceRiskPremium(0.418, null).volPoints, null, "a VRP with no forecast is absent, never zero");
  const e = eventVariance({ vol: 0.6, T: 0.0273972602739726 }, { vol: 0.45, T: 0.10410958904109589 });
  near(e.diffusiveVol, 0.3824264635194589, 1e-10, "event.earnings-jump-from-term: diffusive vol");
  near(e.eventSd, 0.07652557992960028, 1e-10, "event.earnings-jump-from-term: event sd");
  near(e.eventMeanAbs, 0.06105857873231369, 1e-10, "event.earnings-jump-from-term: mean absolute move");
  const none = eventVariance({ vol: 0.4, T: 0.0273972602739726 }, { vol: 0.45, T: 0.10410958904109589 });
  eq(none.eventSd, null, "event.no-premium: a front that is not elevated has no event variance, reported absent");
  eq(none.code, "no-premium", "and says which silence it is");
}

{
  const raw = [[100.0, 101.2, 99.4, 100.8], [101.1, 102.0, 100.5, 101.6], [101.0, 101.9, 99.8, 100.2],
    [100.6, 101.4, 99.9, 101.1], [101.9, 103.0, 101.5, 102.7], [102.2, 102.9, 101.0, 101.4],
    [101.8, 102.5, 100.9, 102.1], [102.6, 103.8, 102.2, 103.5]];
  const bars = raw.map((b, i) => ({ d: "2026-01-" + String(i + 1).padStart(2, "0"), o: b[0], h: b[1], l: b[2], c: b[3] }));
  near(yangZhang(bars, 5).vol, 0.1769544087627407197, 1e-12, "Yang-Zhang over five sessions matches the mpmath reference");
  near(yangZhang(bars, 7).vol, 0.18663616551437454162, 1e-12, "and over seven");
  near(gapShare(bars, 5).share, 0.17827061836998814439, 1e-12, "the overnight gap share is var(ln O/C-1) / var(ln C/C-1)");
  near(closeToCloseVol(bars, 5), 0.17952949427090954076, 1e-12, "close-to-close over five returns");
  near(parkinsonVol(bars, 5).vol, 0.15215037483476557746, 1e-12, "Parkinson over five sessions");
  eq(yangZhang(bars, 8).vol, null, "a window with no prior close for its first overnight return is absent");
  eq(yangZhang(bars, 8).code, "short-history", "and says so");
  const gapped = bars.map((b, i) => (i === 6 ? { ...b, o: null } : b));
  eq(yangZhang(gapped, 5).code, "input-absent", "a missing open silences Yang-Zhang instead of reading as zero");
  near(forwardVol({ vol: 0.4, T: 24 / 365 }, { vol: 0.36, T: 59 / 365 }).vol, 0.32977914687603537781, 1e-12,
    "forward vol between two expiries from total variance");
  eq(forwardVol({ vol: 0.5, T: 24 / 365 }, { vol: 0.3, T: 59 / 365 }).code, "calendar-arbitrage",
    "total variance falling across expiries is flagged, not rooted");
  const fit = ols([0.30, 0.32, 0.31, 0.35, 0.33, 0.36, 0.34, 0.33, 0.31, 0.32, 0.30],
    [0.32, 0.31, 0.35, 0.33, 0.36, 0.34, 0.33, 0.31, 0.32, 0.30, 0.29]);
  near(fit.slope, 0.44366197183098591549, 1e-12, "AR(1) slope by OLS");
  near(-Math.LN2 / Math.log(fit.slope), 0.85290232716748470658, 1e-10, "and its half-life -ln2/ln(phi)");
}

{
  const a = 0.01;
  const r = Array.from({ length: 300 }, (_, i) => (i % 2 ? -a : a));
  const vols = rollingVol(r, 10);
  near(vols[vols.length - 1].vol, a * Math.sqrt(10 / 9) * Math.sqrt(252), 1e-12,
    "an alternating +-a series has rolling vol a*sqrt(n/(n-1))*sqrt(252) exactly (running sums, not re-summed)");
  const bars = [];
  let c = 100;
  for (let i = 0; i < 520; i++) {
    const d = addDays("2024-06-03", i);
    c *= Math.exp(0.012 * Math.sin(i * 1.3) + 0.004 * Math.cos(i * 0.7));
    bars.push({ d, o: c * 0.999, h: c * 1.01, l: c * 0.99, c });
  }
  const { panel, rolling } = buildRvPanel(bars, { sessionDate: bars[bars.length - 1].d });
  eq(panel.status, "ok", "the realized cone builds from two years of bars");
  for (const w of RV_WINDOWS) {
    const row = panel.cone.find((x) => x.n === w);
    near(row.now, round(closeToCloseVol(bars, w), 4), 1e-9, `RV${w} today equals the direct close-to-close vol`);
    const sorted = rolling.get(w);
    ok(sorted.length === row.count && row.count <= 504 - w + 1, `RV${w} rolls over at most two years (${row.count} windows)`);
    const exact = closeToCloseVol(bars, w);
    near(row.pct, round(sorted.filter((v) => v <= exact + 1e-12).length / sorted.length, 4), 1e-9,
      `RV${w}'s percentile is the share of its own two-year windows at or below today`);
    ok(row.min <= row.p10 && row.p10 <= row.p25 && row.p25 <= row.p50 && row.p50 <= row.p75 && row.p75 <= row.p90 && row.p90 <= row.max,
      `RV${w}'s cone quantiles are ordered`);
  }
  const cone = buildConePanel({ data: [{ days: 30, volatility: "0.2", percentile: "0.5", q1: "0.1", q3: "0.3", min: "0.05",
    max: "0.5", median: "0.2", samples: 251, date: bars[bars.length - 1].d }] }, { sessionDate: bars[bars.length - 1].d, rolling });
  const rv21 = rolling.get(21);
  near(cone.tenors[0].rvPct, round(rv21.filter((v) => v <= 0.2).length / rv21.length, 4), 1e-9,
    "the 30-day IV is placed in the 21-session realized cone: the share of two-year RV21 windows at or below it");
  eq(cone.tenors[0].rvWindow, 21, "and names the realized window it was placed in");
  eq(buildRvPanel(bars, { sessionDate: bars[bars.length - 1].d, breaks: [{}, {}] }).panel.breaks, 2,
    "the repair's cut breaks are counted on the panel");
  eq(panel.breaks, null, "and an unrepaired series says none were looked for, rather than zero");
  const cut = buildRvPanel(bars, { sessionDate: bars[400].d });
  eq(cut.panel.asOf, bars[400].d, "bars after the session are never read (no look-ahead)");
  const short = buildRvPanel(bars.slice(-40), { sessionDate: bars[bars.length - 1].d });
  eq(short.panel.cone.find((x) => x.n === 252).now, null, "a window longer than the history is absent");
  eq(short.panel.cone.find((x) => x.n === 21).pct, null, "a cone with under sixty windows publishes no percentile");
  eq(short.panel.silent["cone.21.pct"], "short-history", "and names the silence");
}

{
  const p = FX.probes;
  const rows = regularSessionRows([
    p["ohlc-1d:SYA101"].row,
    { close: "338.00", high: "341.2", low: "336.1", open: "339.5", date: "2026-09-22", volume: 48211000, total_volume: 48211000, market_time: "r" },
    { close: "338.4", high: "338.9", low: "337.8", open: "338.0", date: "2026-09-22", volume: 91000, total_volume: 91000, market_time: "po" },
    { close: "339.1", high: "339.3", low: "338.6", open: "338.9", date: "2026-09-22", volume: 60000, total_volume: 60000, market_time: "pr" },
  ]);
  eq(rows.length, 1, "a day with a regular-session row keeps it alone, and the fixture row for 09-23 (pre-market) is dropped");
  ok(rows.every((r) => r.market_time === "r"), "no pre- or post-market row survives the filter");
  const bars = toBars(rows, { sessionDate: S });
  eq(bars.length, 1, "one regular bar for the session");
  eq(bars[0].c, 338, "the regular session's close is the bar's close, read from a decimal string");
  deepEq([bars[0].o, bars[0].h, bars[0].l, bars[0].v], [339.5, 341.2, 336.1, 48211000],
    "and its open, high, low and volume are read from their own fields");
  const preOnly = regularSessionRows([
    { close: "338.00", high: "341.2", low: "336.1", open: "339.5", date: "2026-09-21", volume: 48211000, market_time: "r" },
    { close: "339.1", high: "339.3", low: "338.6", open: "338.9", date: "2026-09-22", volume: 60000, market_time: "pr" },
    { close: "338.4", high: "338.9", low: "337.8", open: "338.0", date: "2026-09-22", volume: 91000, market_time: "po" },
  ]);
  eq(toBars(preOnly, { sessionDate: S }).map((b) => b.d).join(), "2026-09-21",
    "a session whose regular row has not arrived has no bar, rather than a pre- or post-market print standing in for it");
  eq(regularSessionRows([{ date: "2026-09-22", close: "1", market_time: "premarket" }]).length, 0,
    "the long form stock-state uses is off-hours too");

  const cone = buildConePanel({ data: [p["iv-dist:SYA101"].row] }, { sessionDate: S });
  eq(cone.status, "ok", "the live interpolated-iv/distribution row parses");
  const t7 = cone.tenors[0];
  eq(t7.days, 7, "days arrives as a number");
  eq(t7.iv, 0.214, "volatility is a decimal string read as vol");
  eq(t7.pct, 0.3105, "percentile is 0-1 on this route and is read without rescaling");
  near(t7.iqrPos, (0.214 - 0.2185) / (0.2685 - 0.2185), 1e-4, "IQR position (iv-q1)/(q3-q1), negative below the box");
  near(t7.rangePos, (0.214 - 0.131) / (0.482 - 0.131), 1e-4, "range position (iv-min)/(max-min)");
  eq(t7.lowSample, false, "251 samples clear the 200 floor");
  eq(cone.richCheap, null, "with one tenor the rich/cheap score is absent, not a guess from what arrived");
  eq(cone.silent.richCheap, "input-absent", "and names the silence");
  eq(cone.sameSession, true, "the row is dated on the session");
  const behind = buildConePanel({ data: [{ ...p["iv-dist:SYA101"].row, date: "2026-09-21" }] }, { sessionDate: S });
  eq(behind.sameSession, false, "a feed feed a session behind is not same-session (the stale ring)");
  eq(behind.asOf, "2026-09-21", "and its date says which session it is");
  const nv = buildConePanel({ data: [p["iv-dist:SYB202"].row] }, { sessionDate: S });
  eq(nv.tenors[0].pct, 0.0612, "SYB202's 7-day percentile reads as published");

  const term = buildTermPanel({ data: [p["term-structure-dist:SYA101"].row] }, { sessionDate: S });
  eq(term.status, "ok", "the live term-structure/distribution row parses");
  eq(term.expiries[0].expiry, "2026-09-23", "expiry read");
  eq(term.expiries[0].dte, 1, "days to expiry counted from the session");
  eq(term.expiries[0].samples, 11, "a weekly listed two weeks ago carries eleven samples");
  eq(term.expiries[0].pct, null, `and under the ${TERM_MIN_SAMPLES}-sample floor its percentile is withheld`);
  eq(term.expiries[0].pctRaw, 0.6818, "while the raw feed value stays on the row for the disclosure");
  eq(term.silent["expiry.2026-09-23.pct"], "few-samples", "with its silence named");
  const odd = buildTermPanel({ data: [{ ...p["term-structure-dist:SYA101"].row, expiry: "2026-10-16", samples: 120, percentile: "72.7" }] },
    { sessionDate: S });
  eq(odd.expiries[0].pct, null, "a well-sampled expiry whose percentile is outside 0-1 is not published");
  eq(odd.silent["expiry.2026-10-16.pct"], "implausible", "and is silent as implausible, not as few-samples");
  eq(odd.pctOutOfRange, 1, "and counted");
  const unsampled = buildTermPanel({ data: [{ ...p["term-structure-dist:SYA101"].row, expiry: "2026-10-16", samples: null }] },
    { sessionDate: S });
  eq(unsampled.silent["expiry.2026-10-16.pct"], "input-absent", "an expiry with no sample count is an absent input");
  eq(term.eventMove.sd, null, "no event move from one expiry");

  const rr25 = { data: [p["rr-skew-25:SYA101"].row] };
  const rr10 = { data: [p["rr-skew-10:SYA101"].row] };
  const skew = buildSkewPanel(rr25, rr10, { sessionDate: S, expiry: "2026-10-16" });
  eq(skew.status, "ok", "the live risk-reversal rows parse");
  eq(skew.rr25, 0.00812, "RR25 is put minus call in decimal vol, as published");
  eq(skew.rr10, 0.06941, "RR10 on the same date");
  near(skew.crash, 0.069410379539127 / 0.00812349187365, 1e-3, "crash premium is RR10/RR25 on the same date");
  eq(skew.dte, dayDiff("2026-02-19", "2026-10-16"), "and the row's maturity is counted to the fixed expiry");
  eq(skew.z, null, "one row is no history, so there is no z");
  eq(skew.silent.z, "short-history", "and the silence says why");
  const same = buildSkewPanel({ data: [p["rr-skew-025:SYA101"].row] }, null, { sessionDate: S, expiry: "2026-10-16" });
  eq(same.rr25, skew.rr25, "delta=0.25 echoes delta 25 and reads identically, as the probe settled");
  const wrong = buildSkewPanel({ data: [{ ...p["rr-skew-25:SYA101"].row, delta: 10 }] }, null, { sessionDate: S, expiry: "2026-10-16" });
  eq(wrong.status, "quiet", "a row whose echoed delta is not the one asked for is not read as 25-delta");

  const vrp = buildVrpPanel({ data: [p["vrp:SYA101"].row] }, { sessionDate: S });
  eq(vrp.status, "ok", "the live variance-risk-premium row parses");
  eq(vrp.latest.rp, 0.00489, "risk_premium is iv minus the realized vol that followed, in decimal vol");
  near(vrp.latest.variance, 0.241 * 0.241 - 0.236112 * 0.236112, 1e-6, "the variance premium iv^2-rv^2 is computed, not delivered");
  eq(vrp.latest.realizedDate, "2025-10-21", "the realized window ENDS at realized_date, twenty sessions after the iv date");
  eq(vrp.latest.rank, 0.512, "rank is 0-1");
  eq(vrp.hitRate, null, "one completed window is no hit rate");
  eq(vrp.silent.hitRate, "short-history", "and says so");

  const dyn = buildIvDynamics({ data: [p["iv-rank:SYA101"].row] }, { sessionDate: S });
  eq(dyn.vendorRank, 0.2174, "iv_rank_1y is 0-100 on this route and is published as a fraction");
  const two = buildIvDynamics({ data: [{ ...p["iv-rank:SYA101"].row, date: S, iv_rank_1y: "73.5" }, p["iv-rank:SYA101"].row] },
    { sessionDate: S });
  eq(two.vendorRank, 0.735, "the feed rank published is the session's row, not the oldest");
  eq(two.asOf, S, "with the panel dated by that row");
  eq(dyn.halfLife, null, "one row is no AR(1)");

  const anomalyBody = { data: { history: [p["vol-anomaly:SYA101"].row],
    latest: { ...p["vol-anomaly-top"].row, ticker: "AAPL", date: S } } };
  const an = buildAnomalyPanel(anomalyBody, { sessionDate: S, ours: "rich" });
  eq(an.status, "ok", "the {data:{history,latest}} envelope is read");
  eq(an.direction, "short_vol", "direction read");
  eq(an.view, "rich", "short_vol is the feed calling vol rich");
  eq(an.vote, 1, "and agrees with a rich cone");
  eq(an.components.vrpZ.std, 0.4354, "component objects are carried with their own fields");
  eq(an.components.regime.crashProbability, 0.4, "including the regime's crash probability");
  eq(an.history.d[0], "2026-06-09", "the history rows are dated");
  const signs = buildAnomalyPanel({ data: { history: [
    { date: "2026-09-16", direction: "short_vol", score: "30" }, { date: "2026-09-17", direction: "short_vol", score: "-5" },
    { date: "2026-09-18", direction: "long_vol", score: "-40" }, { date: "2026-09-21", direction: "neutral", score: "2" }],
    latest: anomalyBody.data.latest } }, { sessionDate: S, ours: "rich" });
  eq(signs.signConsistency, round(2 / 3, 3), "sign consistency is the share of directional history rows whose score sign matches");
  eq(buildAnomalyPanel(anomalyBody, { sessionDate: S, ours: "cheap" }).vote, -1, "a cheap cone disagrees");
  eq(buildAnomalyPanel(anomalyBody, { sessionDate: S, ours: null }).vote, null, "no cone reading is no vote");
  const lateLatest = buildAnomalyPanel({ data: {
    history: [{ date: "2026-09-21", direction: "long_vol", score: "-40" }, { date: S, direction: "short_vol", score: "31" },
      { date: "2026-09-23", direction: "long_vol", score: "-80" }],
    latest: { ...p["vol-anomaly-top"].row, ticker: "AAPL", date: "2026-09-23", direction: "long_vol", score: "-80" } } },
  { sessionDate: S, ours: "rich" });
  eq(lateLatest.from, "history", "a latest row dated after the session is not read; the newest history row on or before it is");
  eq(lateLatest.score, 31, "so the score is the session's, not the next day's");
  eq(lateLatest.view, "rich", "and so is the view");
  eq(lateLatest.components, null, "the components belong to the unread latest row and are not carried");
  deepEq(lateLatest.history.d, ["2026-09-21", S]);

  const se = buildSentimentPanel({ data: { history: [p["vol-sentiment:SYA101"].row],
    latest: { ...p["vol-sentiment-top"].row, ticker: "AAPL" } } }, { sessionDate: S, lean: 1 });
  eq(se.direction, "bullish", "sentiment direction read");
  eq(se.lean, 1, "bullish is +1");
  eq(se.vote, 1, "and agrees with a long board side");
  eq(se.vwks, 0.1727, "vwks is a decimal string");
  eq(se.components.avar.norm, 1, "components carry norm and value");
  const hist = Array.from({ length: 30 }, (_, i) => ({ date: addDays("2026-08-01", i), direction: "neutral",
    score: String(10 + (i % 5)), vwks: "0.01", avar: "0.001" }));
  const today = { date: S, direction: "bullish", score: "40", vwks: "0.02", avar: "0.002" };
  const sz = buildSentimentPanel({ data: { history: [...hist, today], latest: { ...today, ticker: "AAPL", sample_size: 12 } } },
    { sessionDate: S, lean: -1 });
  const prior = zAgainst(40, hist.map((h) => Number(h.score)), { min: 20 });
  near(sz.z, prior.z, 1e-3, "the sentiment z is taken against the history BEFORE today, never with today's own score in it");
  eq(sz.vote, -1, "a bullish feed against a short board side is a disagreement");

  const ch = buildCharacterPanel({ data: { history: [p["vol-character:SYA101"].row],
    latest: { ...p["vol-character:SYA101"].row, ticker: "AAPL", ar1_b: "0.97", entropy_negative: "0.4",
      entropy_conditional: "1.2", sample_size: 250, entropy_samples: 240, updated_at: S + "T23:00:00Z" } } },
  { sessionDate: "2026-06-09", ivHalfLife: 25 });
  eq(ch.character, "moderate", "the character label is read");
  eq(ch.halfLifeDays, 31.25, "half_life_days is a decimal string");
  eq(ch.hurst, 0.5834, "hurst_rv read");
  eq(ch.vote, 0, "a moderate feed class is a neutral vote");

  const radar = buildVolRadar({
    rich: { data: [p["vol-anomaly-top"].row], date: S, direction: "short_vol" },
    cheap: { data: [], date: S, direction: "long_vol" },
    bullish: { data: [p["vol-sentiment-top"].row], date: S },
    bearish: null,
  }, { sessionDate: S, carded: ["SYX505"] });
  eq(radar.status, "ok", "the radar reads the {data, date, direction} and {data, date} envelopes");
  eq(radar.rich.rows[0].t, "SYX505", "rich names come from short_vol");
  eq(radar.rich.rows[0].score, 48.263, "with the feed score");
  eq(radar.rich.rows[0].vrpZ, 0.8229, "and its components");
  eq(radar.rich.rows[0].carded, true, "joined to the carded names");
  eq(radar.cheap.status, "quiet", "an empty side is quiet");
  eq(radar.bearish.status, "unavailable", "a failed side is unavailable");
  eq(radar.bullish.rows[0].vwks, 0.1727, "sentiment rows carry vwks");
  eq(radar.asOf, S, "the radar is dated by the feed's envelope");
  deepEq(radar.carded, ["SYX505"]);
  eq(radar.vendorAt, p["vol-sentiment-top"].row.updated_at, "the radar's feed stamp is the newest updated_at among its rows");
  const later = { ...p["vol-anomaly-top"].row, ticker: "LATE", date: "2026-09-23", score: "99" };
  const mixed = buildVolRadar({ rich: { data: [later, p["vol-anomaly-top"].row], date: "2026-09-23", direction: "short_vol" } },
    { sessionDate: S, carded: [] });
  deepEq(mixed.rich.rows.map((r) => r.t), ["SYX505"]);
  eq(mixed.rich.cutAfter, 1, "a radar row dated after the session is cut and counted, however large its score");
  eq(mixed.rich.asOf, S, "and an envelope dated after the session is not the side's date: its newest kept row is");
  const allLate = buildVolRadar({ rich: { data: [later], date: "2026-09-23", direction: "short_vol" } }, { sessionDate: S });
  eq(allLate.rich.status, "quiet", "a side holding only rows after the session is quiet");
  eq(allLate.rich.code, "after-session", "and says why");
}

function deepEq(a, b) { assert.deepStrictEqual(a, b); n++; }

{
  eq(buildConePanel(null).status, "unavailable", "a failed read is unavailable");
  eq(buildConePanel(null).code, "read-failed", "with its code");
  eq(buildConePanel({ data: "x" }).status, "unreadable", "a body that is not rows is unreadable, not quiet");
  eq(buildConePanel({ data: [] }).status, "quiet", "no rows is quiet");
  eq(buildConePanel({ unexpected: 1 }).code, "unreadable-body", "an envelope without data is unreadable");
  eq(buildConePanel({ data: [{ days: 30, volatility: "0.3", date: "2026-09-23" }] }, { sessionDate: S }).code, "after-session",
    "rows dated after the session are cut, and a feed of only those is quiet with its reason");
  const tenor = (days, pct, iv = 0.3) => ({ days, volatility: String(iv), percentile: String(pct), q1: "0.25", q3: "0.35",
    min: "0.2", max: "0.5", median: "0.3", samples: 251, date: S });
  const full = buildConePanel({ data: [tenor(7, 0.2191, 0.33), tenor(30, 0.55), tenor(60, 0.61), tenor(90, 0.70, 0.3),
    tenor(180, 0.40), tenor(365, 0.35)] }, { sessionDate: S });
  near(full.richCheap, 0.083, 1e-9, "rich/cheap = weighted mean of (pct-0.5) at 0.4/0.3/0.2/0.1 across 30/60/90/180");
  near(full.coneShape, 0.2191 - 0.35, 1e-9, "cone shape = pct7 - pct365");
  near(full.slope30_90, 0, 1e-9, "the 30/90 slope is iv30/iv90 - 1");
  near(full.front7_30, 0.1, 1e-9, "the front stress is iv7/iv30 - 1");
  eq(full.view, "neutral", "0.083 is inside the +-0.15 band, so the cone takes no side");
  deepEq(Object.keys(RICH_CHEAP_WEIGHTS).map(Number), [30, 60, 90, 180]);
  const sampled = (n) => buildConePanel({ data: [{ ...tenor(30, 0.5), samples: n }] }, { sessionDate: S }).tenors[0].lowSample;
  deepEq([sampled(150), sampled(199), sampled(200), sampled(251)], [true, true, false, false]);
  const odd = buildConePanel({ data: [tenor(30, 55)] }, { sessionDate: S });
  eq(odd.tenors[0].pct, null, "a percentile outside 0-1 on a 0-1 route is refused, not rescaled by guess");
  eq(odd.pctOutOfRange, 1, "and counted");
  eq(odd.silent["tenor.30.pct"], "implausible", "and its silence names the out-of-range value, not a missing one");
  ok(!("pctOutOfRange" in odd.tenors[0]), "the per-row flag is internal and not published");
  const noBox = buildConePanel({ data: [{ ...tenor(30, 0.5), q1: null, max: "0.2" }] }, { sessionDate: S });
  eq(noBox.silent["tenor.30.iqrPos"], "input-absent", "an IQR position with no q1 is an absent input");
  eq(noBox.silent["tenor.30.rangePos"], "degenerate", "a range whose max equals its min is degenerate");
  const flatBox = buildConePanel({ data: [{ ...tenor(30, 0.5), q1: "0.3", q3: "0.3" }] }, { sessionDate: S });
  eq(flatBox.silent["tenor.30.iqrPos"], "degenerate", "while a zero IQR is degenerate");
  const implausible = buildConePanel({ data: [tenor(30, 0.5, 9.14)] }, { sessionDate: S });
  eq(implausible.status, "quiet", "an implausible iv (9.14) is dropped rather than published");
}

{
  const base = (expiry, iv, pct, samples = 251) => ({ expiry, volatility: String(iv), percentile: String(pct), samples,
    q1: String(iv - 0.02), median: String(iv), q3: String(iv + 0.02), min: String(iv - 0.05), max: String(iv + 0.05), date: S });
  const term = buildTermPanel({ data: [
    base("2026-10-02", 0.30, 0.40), base("2026-10-16", 0.31, 0.45), base("2026-10-23", 0.52, 0.95),
    base("2026-11-20", 0.42, 0.42), base("2026-12-18", 0.40, 0.40), base("2026-09-18", 0.2, 0.5),
  ] }, { sessionDate: S, earnings: { date: "2026-10-21", time: "postmarket" } });
  eq(term.expired, 1, "an expiry on or before the session is dropped");
  const onDay = buildTermPanel({ data: [base(S, 0.3, 0.5), base("2026-10-16", 0.3, 0.5)] }, { sessionDate: S });
  eq(onDay.expired, 1, "including one that expires on the session itself");
  eq(onDay.expiries.length, 1, "which leaves only the later expiry");
  const sameDay = buildTermPanel({ data: [base("2026-10-15", 0.3, 0.5), base("2026-10-16", 0.4, 0.5), base("2026-11-20", 0.35, 0.5)] },
    { sessionDate: S, earnings: { date: "2026-10-16", time: "premarket" } });
  eq(sameDay.eventExpiry, "2026-10-16", "a pre-market report on an expiry day is inside that expiry");
  const done = buildTermPanel({ data: [base("2026-10-16", 0.3, 0.5), base("2026-11-20", 0.35, 0.5)] },
    { sessionDate: S, earnings: { date: S, time: "premarket" } });
  eq(done.earnings, null, "a pre-market report on the session day has already moved the stock, so it is not upcoming");
  const zs = term.expiries.find((x) => x.expiry === "2026-11-20");
  near(zs.zShape, 0, 1e-9, "zShape is (iv - median)/(q3 - q1), zero at the median");
  const skewed = buildTermPanel({ data: [{ ...base("2026-10-16", 0.3, 0.5), median: "0.28", q1: "0.26", q3: "0.34" }] },
    { sessionDate: S });
  near(skewed.expiries[0].zShape, (0.3 - 0.28) / (0.34 - 0.26), 1e-4, "and measured in IQR units");
  eq(term.earnings.eventDay, "2026-10-22", "a post-market report moves the stock the next session");
  const ev = term.expiries.find((x) => x.expiry === "2026-10-23");
  ok(ev.event && ev.eventFirst, "the first expiry after the event day contains it");
  near(ev.premium, 0.95 - (0.45 + 0.42) / 2, 1e-9, "premium = pct - median of the neighbouring pcts");
  eq(ev.kink, true, "and above 0.3 it is a kink");
  eq(term.eventKink.expiry, "2026-10-23", "the event kink is the kink that contains earnings");
  const kinkAt = (pcts) => buildTermPanel({ data: pcts.map(([e, p, n]) => base(e, 0.3, p, n)) },
    { sessionDate: S, earnings: { date: "2026-10-21", time: "postmarket" } });
  const edge = kinkAt([["2026-10-16", 0.4], ["2026-10-23", 0.75], ["2026-11-20", 0.4]]);
  eq(edge.expiries[1].kink, true, "a premium of 0.35 clears the 0.3 kink line");
  eq(kinkAt([["2026-10-16", 0.4], ["2026-10-23", 0.65], ["2026-11-20", 0.4]]).expiries[1].kink, false,
    "and one of 0.25 does not");
  const late = kinkAt([["2026-10-16", 0.4], ["2026-10-23", 0.45], ["2026-11-20", 0.4], ["2026-12-18", 0.95],
    ["2027-01-15", 0.4]]);
  eq(late.expiries[3].kink && late.expiries[3].event, true, "a far expiry can kink, and it too spans the event");
  eq(late.eventKink, null,
    "but the event premium is read on the first trusted expiry that spans the event, so a far kink is not an event kink");
  const weekly = kinkAt([["2026-10-16", 0.4], ["2026-10-23", 0.97, 12], ["2026-11-20", 0.9], ["2026-12-18", 0.4]]);
  eq(weekly.eventExpiry, "2026-10-23", "a fresh weekly is still the first expiry after the event");
  eq(weekly.eventKink && weekly.eventKink.expiry, "2026-11-20",
    "and when its percentile is under the sample floor the premium is read on the next expiry that spans the event");
  const T0 = dayDiff(S, "2026-10-16") / 365, T1 = dayDiff(S, "2026-10-23") / 365, T2 = dayDiff(S, "2026-11-20") / 365;
  const fwd2 = (0.42 ** 2 * T2 - 0.52 ** 2 * T1) / (T2 - T1);
  const local = Math.sqrt(0.52 ** 2 * T1 - 0.31 ** 2 * T0 - fwd2 * (T1 - T0));
  near(term.eventMove.sd, local, 1e-4, "THE EVENT MOVE IS THE EVENT EXPIRY'S VARIANCE OVER THE LAST EXPIRY BEFORE THE REPORT, LESS THE DIFFUSIVE FORWARD VARIANCE AFTER IT");
  near(term.eventMove.meanAbs, local * Math.sqrt(2 / Math.PI), 1e-4, "with its mean absolute move");
  const e = eventVariance({ vol: 0.52, T: T1 }, { vol: 0.42, T: T2 });
  ok(e.eventSd > local, "the two-expiry move from the session reads the rise of the curve before the report as part of the report");
  const bracket = (preDay) => buildTermPanel({ data: [base(preDay, 0.31, 0.45), base("2026-10-23", 0.52, 0.95), base("2026-11-20", 0.42, 0.42)] },
    { sessionDate: S, earnings: { date: "2026-10-21", time: "postmarket" } });
  ok(bracket("2026-10-09").eventMove.sd > 0, "an expiry 14 days before the event expiry brackets the report");
  const wide = bracket("2026-10-08");
  eq(wide.eventMove.sd + "|" + wide.silent.eventMove, "null|far", "one 15 days before does not: the move is withheld as far, never read off a slope");
  const monthly = buildTermPanel({ data: [base("2026-10-02", 0.30, 0.4), base("2026-11-20", 0.52, 0.9), base("2026-12-18", 0.42, 0.4)] },
    { sessionDate: S, earnings: { date: "2026-10-21", time: "postmarket" } });
  eq(monthly.silent.eventMove, "far", "a report bracketed only by monthly expiries is far");
  const faint = buildTermPanel({ data: [base("2026-10-16", 0.40, 0.45), base("2026-10-23", 0.4035, 0.5), base("2026-11-20", 0.40, 0.42)] },
    { sessionDate: S, earnings: { date: "2026-10-21", time: "postmarket" } });
  eq(faint.eventMove.sd + "|" + faint.silent.eventMove, "null|noisy", "a premium under twice its quote-noise error is withheld as noisy");
  const f = term.expiries.find((x) => x.expiry === "2026-10-16");
  near(f.fwd, forwardVol({ vol: 0.30, T: dayDiff(S, "2026-10-02") / 365 }, { vol: 0.31, T: dayDiff(S, "2026-10-16") / 365 }).vol, 1e-4,
    "each expiry carries the forward vol from the one before it");
  eq(term.expiries[0].fwd, null, "the first expiry has no forward");
  const lone = buildTermPanel({ data: [base("2026-10-23", 0.52, 0.95)] },
    { sessionDate: S, earnings: { date: "2026-10-21", time: "premarket" } });
  eq(lone.eventMove.sd, null, "an event expiry with nothing after it has no event move");
  eq(lone.silent.eventMove, "single-expiry", "and says so");
  const past = buildTermPanel({ data: [base("2026-10-23", 0.52, 0.95), base("2026-11-20", 0.36, 0.42)] },
    { sessionDate: S, earnings: { date: "2026-09-10", time: "premarket" } });
  eq(past.earnings, null, "an earnings date already behind the session is not an upcoming event");
  eq(past.silent.eventMove, "no-event", "and the move is silent as no-event");
  const flat = buildTermPanel({ data: [base("2026-10-16", 0.30, 0.5), base("2026-10-23", 0.30, 0.5), base("2026-11-20", 0.36, 0.42)] },
    { sessionDate: S, earnings: { date: "2026-10-21", time: "premarket" } });
  eq(flat.silent.eventMove, "no-premium", "a front below the back carries no event variance");
  eq(eventDayOf({ date: "2026-10-23", time: "postmarket" }), "2026-10-26", "a Friday after-close report moves Monday");
  eq(eventDayOf({ date: "2026-10-21", time: "unknown" }), "2026-10-21", "an unknown time is read as the day itself");

  const cone = buildConePanel({ data: [30, 90].map((d) => ({ days: d, volatility: d === 30 ? "0.60" : "0.40",
    percentile: "0.5", q1: "0.3", q3: "0.4", min: "0.2", max: "0.6", median: "0.35", samples: 251, date: S })) }, { sessionDate: S });
  const ex = exEventSlope(cone, term, S);
  const j = term.eventMove.sd;
  near(ex.value, round(Math.sqrt((0.60 ** 2 * 30 / 365 - j * j) / (30 / 365)) / Math.sqrt((0.40 ** 2 * 90 / 365 - j * j) / (90 / 365)) - 1, 4), 1e-3,
    "the ex-event slope strips the event variance from every tenor that spans the event");
  near(exEventVol(0.60, 30, term, S).value, Math.sqrt((0.36 * 30 / 365 - j * j) / (30 / 365)), 1e-12,
    "the ex-event vol removes the event's total variance J^2 from the tenor that spans it");
  eq(exEventVol(0.60, 20, term, S).value, 0.60, "a tenor that ends before the event keeps its vol");
  eq(exEventVol(0.60, 30, lone, S).code, "single-expiry", "an event with no measured move leaves it absent, with the reason");
  eq(exEventSlope(cone, past, S).value, cone.slope30_90, "with no upcoming event the ex-event slope is the slope");
  eq(exEventSlope(cone, lone, S).value, null, "an event inside the tenor with no measured move leaves the ex-event slope absent");
}

{
  eq(pickMonthlyExpiry(["2026-09-25", "2026-10-02", "2026-10-16", "2026-11-20"], S).expiry, "2026-10-16",
    "the ~30-day standard monthly the probe used is chosen");
  const rolled = pickMonthlyExpiry(["2026-10-16", "2026-11-20"], "2026-10-10");
  eq(rolled.expiry, "2026-11-20", `a monthly under ${SKEW_ROLL_DTE} days is rolled to the next`);
  eq(rolled.rolled, true, "and the roll is recorded");
  eq(pickMonthlyExpiry(["2026-06-18", "2026-07-17"], "2026-06-01").expiry, "2026-06-18",
    "when the third Friday is a holiday (Juneteenth 2026) the listed Thursday is the monthly");
  ok(!isStandardMonthly("2026-06-18", new Set(["2026-06-19"])), "but not when the Friday itself is listed");
  const cal = pickMonthlyExpiry([], "2026-10-10");
  eq(cal.expiry, "2026-11-20", "with nothing listed the third Friday is computed");
  eq(cal.source, "calendar", "and the source says so");
  eq(pickMonthlyExpiry(["2026-09-25", "2026-10-02"], S).code, "no-monthly", "listed weeklies alone give no monthly");
}

{
  const expiry = "2026-12-18";
  const rows25 = [], rows10 = [];
  for (let i = 0; i < 70; i++) {
    const dte = 100 - i;
    const rr = 0.03 - 0.004 * Math.log(dte) + 0.002 * Math.sin(1.7 * i);
    const d = addDays(expiry, -dte);
    rows25.push({ date: d, ticker: "T", delta: 25, risk_reversal: String(rr) });
    rows10.push({ date: d, ticker: "T", delta: 10, risk_reversal: String(rr * 3) });
  }
  const today = addDays(expiry, -30);
  const rrNow = 0.03 - 0.004 * Math.log(30) + 0.006;
  rows25.push({ date: today, ticker: "T", delta: 25, risk_reversal: String(rrNow) });
  rows10.push({ date: today, ticker: "T", delta: 10, risk_reversal: String(rrNow * 3) });
  rows25.push({ date: addDays(today, 1), ticker: "T", delta: 25, risk_reversal: "0.9" });
  const skew = buildSkewPanel({ data: rows25 }, { data: rows10 }, { sessionDate: today, expiry });
  eq(skew.asOf, today, "the row after the session is cut");
  eq(skew.cutAfter, 1, "and counted");
  near(skew.zRaw, 4.6124308994073048734, 1e-3, "raw skew z = (RR25 - mean)/sd over the prior rows");
  near(skew.z, 4.2333083356610189768, 1e-3, "maturity-adjusted z = today's residual of RR25 on ln(dte), over the residual sd");
  eq(skew.zBasis, "maturity-adjusted", "and the headline z says which basis it is");
  near(skew.maturitySlope, -0.0039027798509351101185, 1e-5, "the fitted maturity slope is published");
  near(skew.mom5, 0.0076521681078669765825, 1e-5, "5-session momentum RR25_t - RR25_t-5");
  near(skew.crash, 3, 1e-3, "crash premium RR10/RR25");
  near(skew.tail, rrNow * 3 - rrNow, 1e-5, "tail = RR10 - RR25");
  near(skew.crashMedian, 3, 1e-3, "and the crash ratio's median over the window");
  eq(skew.dte, 30, "today's maturity");
  eq(skew.dteFirst, 100, "and the oldest row's, so the shrinking maturity is visible");
  eq(skew.series.d.length, 60, "the sparkline keeps sixty sessions");
  const calls = buildSkewPanel({ data: rows25.map((r) => ({ ...r, risk_reversal: String(-Math.abs(Number(r.risk_reversal))) })) },
    { data: rows10 }, { sessionDate: today, expiry });
  eq(calls.crash, null, "a call-bid (negative) RR25 has no crash ratio");
  eq(calls.silent.crash, "sign-mismatch", "and says why");
  const flat = buildSkewPanel({ data: [...rows25.slice(0, -2), { date: today, delta: 25, risk_reversal: "0.001" }] },
    { data: rows10 }, { sessionDate: today, expiry });
  eq(flat.crash, null, "an RR25 inside the 0.002 floor gives no crash ratio (the ratio of two near-zeros is noise)");
  eq(flat.silent.crash, "sign-mismatch", "and says so");
  const noTen = buildSkewPanel({ data: rows25 }, null, { sessionDate: today, expiry });
  eq(noTen.rr10, null, "a failed 10-delta read leaves RR10 absent");
  eq(noTen.silent.crash, "input-absent", "and the crash ratio silent");
  eq(buildSkewPanel({ data: rows25 }, null, { sessionDate: today, expiry: null }).code, "no-monthly", "no expiry, no skew");
}

{
  const rows = [];
  for (let i = 0; i < 80; i++) {
    rows.push({
      date: addDays("2026-01-05", i), updated_at: "x",
      volatility: String(0.30 + 0.04 * Math.sin(i / 6) + 0.01 * Math.cos(1.9 * i)),
      close: String(100 * Math.exp(0.01 * Math.sin(i / 4) - 0.002 * i)),
      iv_rank_1y: "50",
    });
  }
  const dyn = buildIvDynamics({ data: rows.slice().reverse() }, { sessionDate: rows[79].date });
  near(dyn.phi, 0.9108415856618970071, 1e-4, "AR(1) phi over the year of daily iv (rows sorted locally)");
  near(dyn.halfLife, 7.4223657404894640979, 1e-2, "IV half-life = -ln2/ln(phi) in sessions");
  near(dyn.longRun, 0.30324995975400705113, 1e-4, "long-run iv c/(1-phi)");
  near(dyn.volOfVol, 0.012664585880416473855, 1e-5, "vol-of-vol = sd of the last sixty daily iv changes");
  near(dyn.volOfVolRel, 0.692476493627988619, 1e-4, "and its relative form sd(dln iv) x sqrt(252)");
  near(dyn.spotVolCorr, -0.053169898909124305887, 1e-3, "spot-vol correlation of dln S against d iv");
  near(dyn.rank, 0.80455467025543337463, 1e-4, "iv rank over the year");
  near(dyn.pct, 0.8375, 1e-9, "iv percentile, today included");
  eq(dyn.view, "mean-reverting", "a 7.4-session half-life reads as mean-reverting");
  eq(halfLifeClass(7.42), "mean-reverting", "a half-life under ten sessions is mean-reverting");
  eq(halfLifeClass(25), "moderate", "between ten and forty it is moderate");
  eq(halfLifeClass(60), "persistent", "above forty it is persistent");
  const up = buildIvDynamics({ data: rows.map((r, i) => ({ ...r, volatility: String(0.2 + i * 0.001) })) }, { sessionDate: rows[79].date });
  eq(up.halfLife, null, "a trending iv has no half-life");
  ok(["not-mean-reverting", "oscillating", "degenerate"].includes(up.silent.halfLife), `and names why (${up.silent.halfLife})`);
}

{
  const session = "2026-09-22";
  const days = weekdaysEnding(session, 300);
  const bars = days.map((d, i) => ({ d, o: 100, h: 101, l: 99, c: 100 * Math.exp(0.01 * Math.sin(i * 0.9)) }));
  const vrpRows = [];
  for (let i = 0; i < days.length - 20; i++) {
    const iv = 0.25 + 0.02 * Math.sin(i / 9);
    vrpRows.push({ date: days[i], ticker: "T", rank: "0.5", implied_volatility: String(iv),
      realized_volatility: String(iv - (i % 3 === 0 ? -0.01 : 0.02)), realized_volatility_days: 21, implied_volatility_days: 30,
      realized_date: days[i + 20], risk_premium: String(i % 3 === 0 ? -0.01 : 0.02) });
  }
  vrpRows.push({ date: days[days.length - 5], implied_volatility: "0.3", realized_volatility: "0.2", realized_date: "2026-10-20",
    risk_premium: "0.1", rank: "0.9" });
  const vrp = buildVrpPanel({ data: vrpRows }, { sessionDate: session, iv30: 0.27, bars,
    garch: { status: "ok", avg21Vol: 20, alpha: 0.05, converged: true } });
  eq(vrp.lookAhead, 1, "a row whose realized window ends after the session is counted as look-ahead");
  ok(vrp.latest.realizedDate <= session, "and the latest ex-post reading is the last COMPLETED window");
  const win = vrpRows.filter((r) => r.realized_date <= session).slice(-252);
  const rps = win.map((r) => Number(r.risk_premium));
  const srt = rps.slice().sort((a, b) => a - b), h = srt.length >> 1;
  near(vrp.medianRp, srt.length % 2 ? srt[h] : (srt[h - 1] + srt[h]) / 2, 1e-5, "median rp over the completed windows");
  near(vrp.meanRp, rps.reduce((a, b) => a + b, 0) / rps.length, 1e-5, "and the mean");
  near(vrp.rankOwn, rps.filter((x) => x <= rps[rps.length - 1]).length / rps.length, 1e-4,
    "the latest rp's own percentile in the window");
  near(vrp.meanVariance, win.reduce((a, r) => a + Number(r.implied_volatility) ** 2 - Number(r.realized_volatility) ** 2, 0) / win.length,
    1e-6, "the mean variance premium iv^2 - rv^2");
  eq(vrp.latest.lagDays, dayDiff(vrp.latest.date, session), "lagDays counts calendar days from the latest ex-post iv date");
  near(vrp.hitRate, win.filter((r) => Number(r.risk_premium) > 0).length / win.length, 1e-4,
    "the seller hit rate is the share of the last 252 completed windows with rp > 0");
  near(vrp.exAnte.rv21, closeToCloseVol(bars, 21), 1e-4, "ex-ante RV21 is the trailing close-to-close vol at the session");
  near(vrp.exAnte.vrp, 0.27 - closeToCloseVol(bars, 21), 1e-4, "ex-ante VRP = iv30 today - trailing RV21");
  ok(vrp.exAnte.n >= MIN_HISTORY, `its z is taken against ${vrp.exAnte.n} reconstructed ex-ante values`);
  const hist = [];
  for (const r of vrpRows) {
    const i = days.indexOf(r.date);
    if (i >= 21 && r.date < session) hist.push(Number(r.implied_volatility) - closeToCloseVol(bars.slice(0, i + 1), 21));
  }
  const zz = zAgainst(0.27 - closeToCloseVol(bars, 21), hist.slice(-252));
  near(vrp.exAnte.z, zz.z, 2e-3, "and the z matches a direct reconstruction, with no row at or after the session in its history");
  near(vrp.garch.volPoints, 0.07, 1e-9, "VRP against the GARCH 21-session forecast, in vol points");
  eq(vrp.garch.weak, false, "a converged fit with alpha >= 0.01 is not weak");
  const zeroRp = vrpRows.map((r, i) => (i % 5 === 0 && r.realized_date <= session
    ? { ...r, realized_volatility: r.implied_volatility, risk_premium: "0.000000" } : r));
  const zw = zeroRp.filter((r) => r.realized_date <= session).slice(-252);
  near(buildVrpPanel({ data: zeroRp }, { sessionDate: session }).hitRate,
    zw.filter((r) => Number(r.risk_premium) > 0).length / zw.length, 1e-4,
    "a window whose realized vol equalled its implied is not a win for the premium seller");
  const weakOf = (garch) => buildVrpPanel({ data: vrpRows }, { sessionDate: session, iv30: 0.27, bars, garch }).garch.weak;
  eq(weakOf({ status: "ok", avg21Vol: 20, alpha: 0.005, converged: true }), true, "alpha under 0.01 leaves the forecast weak");
  eq(weakOf({ status: "ok", avg21Vol: 20, alpha: 0.05, converged: false }), true, "and so does a fit that did not converge");
  const onSession = buildVrpPanel({ data: [...vrpRows, { date: session, implied_volatility: "0.9", realized_volatility: null,
    realized_date: null, risk_premium: null, rank: null }] }, { sessionDate: session, iv30: 0.27, bars });
  near(onSession.exAnte.z, vrp.exAnte.z, 1e-9,
    "a VRP row dated on the session itself never enters the ex-ante history its own day is z-scored against");
  eq(onSession.exAnte.n, vrp.exAnte.n, "the history is the same length with or without it");
  const noIv = buildVrpPanel({ data: vrpRows }, { sessionDate: session, iv30: null, bars });
  eq(noIv.exAnte.vrp, null, "without today's iv30 the ex-ante VRP is absent, never zero");
  eq(noIv.silent.exAnte, "input-absent", "and its silence is named");
  eq(noIv.silent.garch, "input-absent", "as is the GARCH comparison");
  const short = buildVrpPanel({ data: vrpRows.slice(-30) }, { sessionDate: session, iv30: 0.27, bars });
  eq(short.hitRate, null, "under sixty completed windows there is no hit rate");
  const after = buildVrpPanel({ data: [{ ...vrpRows[0], date: "2026-09-23" }] }, { sessionDate: session });
  eq(after.code, "after-session", "a feed dated wholly after the session is quiet with its reason");
}

{
  const session = "2026-09-22";
  const days = weekdaysEnding(session, 300);
  const rowsWith = (positive) => {
    const out = [];
    for (let i = 0; i < 280; i++) {
      const up = positive(i);
      out.push({ date: days[i], ticker: "T", rank: "0.5", implied_volatility: "0.3", realized_volatility: up ? "0.25" : "0.35",
        realized_volatility_days: 21, implied_volatility_days: 30, realized_date: days[i + 20], risk_premium: up ? "0.05" : "-0.05" });
    }
    return out;
  };
  const half = buildVrpPanel({ data: rowsWith((i) => i % 2 === 0) }, { sessionDate: session });
  eq(half.n, 252, "the window is the last 252 completed windows");
  eq(half.hitRate, 0.5, "126 of 252 is a half");
  eq(half.nEff, 12, "252 daily windows that each span 21 sessions are about 12 independent ones");
  near(half.hitCi[0], 0.327, 5e-4, "the 80% Wilson interval on 12 independent windows, lower end");
  near(half.hitCi[1], 0.673, 5e-4, "and its upper end");
  const wide = half.hitCi[1] - half.hitCi[0];
  const naive = 2 * 1.2815515655446 * Math.sqrt(0.25 / 252);
  ok(wide > 3 * naive, `the interval (${wide.toFixed(3)}) is several times the one a count of 252 independent windows would print (${naive.toFixed(3)})`);
  const three = buildVrpPanel({ data: rowsWith((i) => i % 4 !== 0) }, { sessionDate: session });
  eq(three.hitRate, 0.75, "189 of 252 is three quarters");
  eq(three.nEff, 12, "still 12 independent windows");
  near(three.hitCi[0], 0.567, 5e-4, "the interval is asymmetric about the rate, lower end");
  near(three.hitCi[1], 0.873, 5e-4, "and upper end");
  const sixty = buildVrpPanel({ data: rowsWith((i) => i % 2 === 0).slice(-60) }, { sessionDate: session });
  eq(sixty.n, 60, "sixty completed windows is the shortest history that publishes a rate");
  eq(sixty.nEff, 2, "and counts as two independent ones");
  near(sixty.hitCi[0], 0.164, 5e-4, "with a very wide interval, lower end");
  near(sixty.hitCi[1], 0.836, 5e-4, "and upper end");
  const thin = buildVrpPanel({ data: rowsWith((i) => i % 2 === 0).slice(-59) }, { sessionDate: session });
  eq(thin.n, 59, "fifty-nine completed windows");
  eq(thin.nEff, null, "has no effective sample");
  eq(thin.hitCi, null, "and no interval");
  eq(thin.silent.nEff, "short-history", "and says why");
  eq(thin.silent.hitCi, "short-history", "for the interval too");
  const all = buildVrpPanel({ data: rowsWith(() => true) }, { sessionDate: session });
  eq(all.hitRate, 1, "every window won");
  ok(all.hitCi[0] > 0.8 && all.hitCi[1] === 1, "an all-win record still has a lower end below one and the upper end stops at one");
}

{
  eq(volVote("rich", "rich"), 1, "same view agrees");
  eq(volVote("rich", "cheap"), -1, "opposite views disagree");
  eq(volVote("neutral", "rich"), 0, "a neutral side is a zero vote");
  eq(volVote(null, "rich"), null, "a missing side is no vote");
  eq(viewOfRichCheap(0.2), "rich", "above +0.15 the cone is rich");
  eq(viewOfRichCheap(-0.2), "cheap", "below -0.15 cheap");
  eq(viewOfRichCheap(null), null, "no score, no view");
  const panel = { status: "ok", view: "mean-reverting", silent: {} };
  eq(characterVote(panel, 5).vote, 1, "a fast iv half-life agrees with a mean-reverting feed class");
  eq(characterVote(panel, 80).vote, -1, "a slow one disagrees");
  eq(characterVote(panel, null).silent.vote, "no-counterpart", "no iv half-life is no counterpart");
  const x = crossSectionPercentiles(Array.from({ length: 12 }, (_, i) => ({ v: i })), { v: (e) => e.v });
  eq([...x.values()][11].v, 1, "the largest of twelve names sits at the top of the cross-section");
  const few = crossSectionPercentiles(Array.from({ length: 5 }, (_, i) => ({ v: i })), { v: (e) => e.v });
  eq([...few.values()][0].v, null, "under ten names there is no cross-sectional percentile");
}

{
  const rows = [
    { date: "2024-09-21", close: "1" }, { date: "2025-09-22", close: "1" }, { date: "2025-09-23", close: "1" },
    { date: "2026-09-22", close: "1" }, { start_time: "2026-01-02T14:30:00Z", close: "1" }, { close: "1" },
  ];
  deepEq(yearOfCandles(rows, "2026-09-22").map((r) => r.date || r.start_time.slice(0, 10)),
    ["2025-09-23", "2026-09-22", "2026-01-02"]);
  eq(errorCode(new Error("/api/x -> HTTP 403")).code, "refused", "a 4xx is a refusal");
  eq(errorCode(new Error("/api/x -> HTTP 403")).http, 403, "with its status");
  eq(errorCode(new Error("/api/x -> HTTP 500")).code, "read-failed", "a 5xx after retries is a failed read");
  eq(errorCode(new Error("socket hang up")).code, "read-failed", "as is a network error");
  eq(errorCode(new Error("/api/x -> HTTP 429")).code, "read-failed", "and a 429 is not the feed refusing the route");
}

{
  const session = "2026-09-22";
  const candlesAAA = (await fakeVolVendor({ sessionDate: session })("/api/stock/AAA/ohlc/1d", { timeframe: "2Y", end_date: session })).data;
  const byTicker = new Map([
    ["AAA", { raw: { expiries: fakeListedExpiries(session).map((e) => ({ expiry: e })), ohlc2y: candlesAAA },
      row: { next_earnings_date: "2026-10-20", er_time: "postmarket" },
      features: { garch: { status: "ok", avg21Vol: 30, alpha: 0.04, converged: true } } }],
    ["MMM", { raw: { expiries: [] }, row: { next_earnings_date: addDays(session, 50), er_time: "premarket" }, features: {} }],
  ]);
  const deep = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG", "HHH", "III", "JJJ", "KKK"].map((t, i) => [t, i % 2 ? "long" : "short"]);
  const names = volNames({ deep, crossSection: ["LLL", "MMM", "AAA"], byTicker });
  eq(names.length, 11 + 2 + VOL_INDEX_NAMES.length, "a name already deep is not read twice as carded");
  eq(names.find((x) => x.ticker === "AAA").earnings.date, "2026-10-20", "the screener's earnings date rides with the name");
  const fake = fakeVolVendor({ sessionDate: session, names });
  const seen = [];
  const recorder = async (path, params, opts) => {
    seen.push({ path, params: { ...params }, opts });
    if (path.startsWith("/api/stock/DDD/volatility/anomaly")) throw new Error(path + " -> HTTP 403");
    if (path.startsWith("/api/stock/EEE/volatility/option-sentiment")) return { data: "not rows" };
    if (path.startsWith("/api/stock/FFF/historical-risk-reversal-skew") && params.delta === 10) throw new Error(path + " -> HTTP 500");
    return fake(path, params, opts);
  };
  let tick = 0;
  const clock = () => new Date(Date.parse("2026-09-22T21:40:00.000Z") + 1000 * tick++).toISOString();
  const leg = await runVolLeg({ uw: recorder, names, sessionDate: session, now: clock });
  ok(seen.every((c) => c.opts && c.opts.envelope === true), "every vol read asks uw() for the whole envelope");
  ok(seen.filter((c) => c.path.startsWith("/api/stock/")).every((c) => c.params.date === session || c.params.end_date === session),
    "every per-name read is dated at the session");
  ok(seen.filter((c) => /variance-risk-premium$/.test(c.path)).every((c) => c.params.days === 21),
    "the VRP is read at days=21 (the probe-confirmed horizon)");
  const rr = seen.filter((c) => /historical-risk-reversal-skew$/.test(c.path));
  ok(rr.length && rr.every((c) => (c.params.delta === 25 || c.params.delta === 10) && c.params.timeframe === "1Y" && isStandardMonthly(c.params.expiry, new Set())),
    "risk reversals are read at delta 25 and 10 on a standard monthly, over 1Y");
  eq(seen.filter((c) => /iv-rank$/.test(c.path)).length, VOL_INDEX_NAMES.length,
    "the leg reads iv-rank only for the index names; a deep name's comes from the card leg's own read");
  ok(seen.filter((c) => /iv-rank$/.test(c.path)).every((c) => c.params.timespan === "1y"), "and over 1y");
  eq(seen.filter((c) => /ohlc\/1d$/.test(c.path)).length, names.length - 1,
    "two-year candles are read only for names that arrived without them (AAA brought the enrichment's)");
  eq(seen.filter((c) => c.path === "/api/stock/AAA/ohlc/1d").length, 0, "so AAA spends no candle call");
  ok(seen.filter((c) => /ohlc\/1d$/.test(c.path)).every((c) => c.params.timeframe === "2Y"), "and over 2Y");
  const perDepth = (t) => seen.filter((c) => c.path.startsWith(`/api/stock/${t}/`) && !/ohlc/.test(c.path)).length;
  eq(perDepth("LLL"), VOL_DEPTH_READS.carded.length, "a carded name costs its two reads");
  eq(perDepth("BBB"), VOL_DEPTH_READS.deep.length, "a deep name costs its eight");
  eq(seen.filter((c) => c.path.startsWith("/api/volatility/")).length, 4, "the market radar is four reads");
  deepEq(seen.filter((c) => c.path === "/api/volatility/anomaly/top").map((c) => c.params.direction).sort(), ["long_vol", "short_vol"]);
  eq(leg.stats.calls, seen.length, "the leg counts every call it made");

  const e = (t) => leg.byTicker.get(t);
  eq(e("DDD").panels.anomaly.status, "unavailable", "a refused anomaly read is unavailable");
  eq(e("DDD").panels.anomaly.code, "refused", "as a refusal");
  eq(e("DDD").panels.anomaly.http, 403, "with the status that refused it");
  eq(e("EEE").panels.sentiment.status, "unreadable", "a sentiment body that is not the composite shape is unreadable");
  eq(e("FFF").panels.skew.rr10, null, "a failed 10-delta read leaves RR10 absent on an otherwise read skew");
  eq(e("FFF").panels.skew.status, "ok", "without silencing the 25-delta reading");
  eq(e("LLL").panels.term.code, "not-read", "a carded name's term structure is not read, and says so");
  eq(e("AAA").panels.term.earnings.date, "2026-10-20", "the deep name's term structure sees its earnings date");
  ok(e("AAA").panels.term.eventMove.sd > 0, "and prices an event move from it");
  eq(e("AAA").panels.vrp.garch.forecast, 0.3, "the GARCH forecast arrives in percent and is published as a decimal");
  ok(e("AAA").panels.vrp.exAnte.iv30ExEvent < e("AAA").panels.vrp.exAnte.iv30,
    "an earnings date inside thirty days is stripped from iv30 before the ex-ante VRP is read ex-event");
  near(e("AAA").panels.vrp.exAnte.vrpExEvent, e("AAA").panels.vrp.exAnte.iv30ExEvent - e("AAA").panels.vrp.exAnte.rv21, 1e-4,
    "and the ex-event VRP is that iv less the same trailing RV21");
  const aaaHar = e("AAA").panels.vrp.har;
  ok(aaaHar && aaaHar.vol > 0, "the deep name's VRP panel carries a HAR forecast from its candles");
  eq(aaaHar.vrpEx.iv, e("AAA").panels.vrp.exAnte.iv30ExEvent, "its ex-event forecast VRP is struck against the same event-stripped iv30");
  near(aaaHar.vrpEx.volPoints, aaaHar.vrpEx.iv - aaaHar.vol, 6e-5, "as that iv less the forecast vol");
  eq(e("AAA").panels.vrp.exAnte.iv30ExEvent < e("AAA").panels.vrp.exAnte.iv30, true, "which sits under the raw iv30");
  ok(aaaHar.vrpEx.volPoints < aaaHar.vrp.volPoints, "so the ex-event premium is under the raw one");
  eq(e("LLL").panels.vrp.exAnte.vrpExEvent, e("LLL").panels.vrp.exAnte.vrp,
    "a carded name with no earnings inside thirty days needs no term read: its ex-event VRP is its VRP");
  eq(e("LLL").panels.cone.slope30_90ExEvent, e("LLL").panels.cone.slope30_90,
    "and with none inside ninety days its ex-event slope is its slope");
  eq(e("SPY").panels.ivDyn.status, "ok", "an index name's IV dynamics come from the leg's own 1y read");
  eq(e("BBB").panels.ivDyn.code, "input-absent",
    "a deep name's IV dynamics wait for the card leg's rows, and until they arrive the input is absent (the read IS made at this depth)");
  eq(e("LLL").panels.ivDyn.code, "not-read", "while a carded name's is genuinely not read");
  ok(e("AAA").panels.cone.xPct.richCheap !== undefined, "cross-sectional percentiles are attached");
  eq(e("SPY").panels.cone.xPct.richCheap, null, "and the index names are kept out of the equity cross-section");
  eq(e("AAA").readAt, "2026-09-22T21:40:00.000Z", "each name carries the instant it was read: the OLDEST of its reads");
  ok(e("BBB").readAt > e("AAA").readAt, "so a name read later carries a later instant");
  eq(e("MMM").panels.vrp.exAnte.vrpExEvent, e("MMM").panels.vrp.exAnte.vrp,
    "a carded name reporting in fifty days has no event inside the thirty-day VRP tenor, so its ex-event VRP is its VRP");
  eq(e("MMM").panels.cone.slope30_90ExEvent, null, "but the event IS inside ninety days and its term is not read");
  eq(e("MMM").panels.cone.silent.slope30_90ExEvent, "not-read", "so the ex-event slope is silent as not-read");

  eq(e("BBB").panels.character.vote, null, "before the card leg, a deep name's character has no IV half-life to vote with");
  eq(e("BBB").panels.character.silent.vote, "no-counterpart", "and says so");
  const card = { ticker: "BBB", panels: {} };
  attachVol(card, leg, "BBB", { ivRank: { data: Array.from({ length: 251 }, (_, i) => ({
    date: addDays("2025-09-01", i), volatility: String(0.3 + 0.02 * Math.sin(i / 5)), iv_rank_1y: "40", close: "100" })) } });
  eq(e("BBB").panels.ivDyn.status, "ok", "the card leg's 1y iv-rank rows complete the deep name's IV dynamics");
  ok(card.x && card.x.vol && card.x.vol.v === 1, "and the card carries a compact vol summary under x.vol");
  eq(card.x.vol.ivDyn.halfLife, e("BBB").panels.ivDyn.halfLife, "that reads the same number the dossier publishes");
  ok(e("BBB").panels.ivDyn.view !== null, `the attached rows classify the IV half-life (${e("BBB").panels.ivDyn.view})`);
  eq(e("BBB").panels.character.ours, e("BBB").panels.ivDyn.view, "the character vote is re-cast with that class");
  eq(e("BBB").panels.character.vote, volVote(e("BBB").panels.ivDyn.view, e("BBB").panels.character.view),
    "against the feed's class");
  eq(card.x.vol.votes.character, e("BBB").panels.character.vote, "and the card summary carries the re-cast vote");
  const cardNull = { panels: {} };
  attachVol(cardNull, leg, "CCC", { ivRank: null });
  eq(e("CCC").panels.ivDyn.code, "read-failed", "a failed card-leg iv-rank read is a failed IV dynamics, not an empty one");
  const stray = { panels: {} };
  attachVol(stray, leg, "NOPE");
  eq(stray.x.vol.code, "not-read", "a card the leg never read says so rather than carrying nothing");
  const orphan = { panels: {} };
  attachVol(orphan, null, "AAA");
  eq(orphan.x.vol.code, "read-failed", "a card whose vol leg failed outright says so rather than carrying nothing");
  const bytesBefore = JSON.stringify(card).length;
  ok(bytesBefore < 2048, `the card summary is small (${bytesBefore} bytes with an empty card)`);

  const out = cardXPayload(e("AAA"), { sessionDate: session, generatedAt: "2026-09-22T21:45:00.000Z" });
  ok(out.fits && out.bytes < CARD_X_CAP, `the deep dossier fits the cap (${out.bytes} bytes)`);
  deepEq(VOL_PANELS.filter((k) => !(k in out.body)), []);
  eq(out.body.scope, "deep", "the dossier states its scope");
  eq(out.body.fresh.readAt, "2026-09-22T21:40:00.000Z", "and carries the freshness envelope with the read instant");
  eq(out.body.fresh.cadenceS, 0, "on the nightly cadence");
  for (const code of Object.keys(out.body.why)) eq(out.body.why[code], VOL_WHY[code], `the ${code} silence is explained once on the payload`);
  const tiny = cardXPayload(e("AAA"), { sessionDate: session, cap: 8 * 1024 });
  ok(tiny.shed.length > 0 && tiny.shed[0] === "sentiment.history", "over the cap the histories are shed first, sentiment first");
  const prior = { v: 7, ticker: "AAA", depth: "deep", sessionDate: session, positioning: { status: "ok", note: "net \u2212 flow" },
    why: { shed: "another leg's legend" },
    fresh: { v: 1, readAt: "2026-09-22T21:30:00.000Z", vendorAt: "2026-09-22T23:59:00.000Z", source: "nightly", cadenceS: 0 } };
  const merged = cardXPayload(e("AAA"), { sessionDate: session, generatedAt: "g", prior });
  deepEq(merged.body.positioning, prior.positioning);
  eq(merged.body.why.shed, "another leg's legend", "another leg's legend survives beside this leg's codes");
  ok(Object.keys(out.body.why).every((c) => merged.body.why[c] === VOL_WHY[c]), "and this leg's codes are all still explained");
  eq(merged.body.fresh.readAt, "2026-09-22T21:30:00.000Z", "the merged read instant is the older of the two writers'");
  eq(merged.body.fresh.vendorAt, "2026-09-22T23:59:00.000Z", "and the feed stamp the newer");
  eq(merged.body.scope, "deep", "while the vol panels and scope are this leg's");
  eq(merged.bytes, Buffer.byteLength(JSON.stringify(merged.body), "utf8"),
    "the cap is measured in UTF-8 bytes, as the ingest's bounded reader counts them, not in UTF-16 characters");
  ok(merged.bytes > JSON.stringify(merged.body).length, "which differ once any writer's text leaves ASCII");
  const stale = cardXPayload(e("AAA"), { sessionDate: session, prior: { ...prior, sessionDate: "2026-09-21" } }).body;
  eq(stale.positioning, undefined, "a card-x from another session is not carried forward");
  const partial = new Map();
  const poisoned = { ...leg, byTicker: new Map([["AAA", e("AAA")], ["ZZZ", { ticker: "ZZZ", depth: "deep", panels: null }]]) };
  const po = await publishVol(poisoned, { publish: async (k, v) => { partial.set(k, v); }, sessionDate: session, generatedAt: "g" });
  ok(partial.has("card-x:AAA") && partial.has("regime") && !partial.has("card-x:ZZZ"),
    "an entry that cannot be assembled is skipped; the others and the regime are still published");
  eq(po.failed, 1, "and it is counted as failed");
  const composed = new Map();
  await publishVol({ ...leg, byTicker: new Map([["AAA", e("AAA")]]) }, {
    publish: async (k, v) => { composed.set(k, v); }, stored: (k) => (k === "card-x:AAA" ? prior : k === "regime" ? { sessionDate: session, market: { x: 1 } } : null),
    sessionDate: session, generatedAt: "g" });
  deepEq(composed.get("card-x:AAA").positioning, prior.positioning);
  deepEq(composed.get("regime").market, { x: 1 });
  ok(composed.get("regime").volRadar && composed.get("regime").volRadar.status === "ok",
    "publishing composes with what another leg already wrote under card-x:<T> and regime this run, instead of overwriting it");
  const dossierDDD = cardXPayload(e("DDD"), { sessionDate: session }).body;
  eq(dossierDDD.why.refused, VOL_WHY.refused, "a refused read's silence is in the dossier's legend");

  const rg = regimePayload(leg, { sessionDate: session, generatedAt: "g" });
  eq(rg.volRadar.status, "ok", "the regime carries the vol radar");
  ok(typeof rg.fresh.vendorAt === "string", "and its freshness envelope carries the feed's newest stamp");
  const spyRow = rg.volRadar.bullish.rows.find((r) => r.t === "SPY");
  ok(spyRow && spyRow.carded === false,
    "an index name has a dossier but no card, so a radar row for it is not marked carded (it would link to an empty ticker page)");
  ok(!rg.volRadar.carded.includes("SPY"), "and it is not listed among the carded names");
  ok(JSON.stringify(rg).length < 16 * 1024, "and stays small");

  const published = new Map();
  const outcome = await publishVol(leg, { publish: async (k, v) => { published.set(k, v); }, sessionDate: session, generatedAt: "g" });
  eq(outcome.published, names.length, "one dossier per name is published");
  ok(published.has("regime") && published.has("card-x:SPY") && published.has("card-x:LLL"), "under card-x:<T> and regime");

  const brokenLeg = await runVolLeg({ uw: fake, names: names.slice(0, 3), sessionDate: session, radar: false,
    repair: (rows) => { if (rows.some((r) => r && r.__boom)) throw new Error("boom"); return { candles: rows, breaks: [] }; } });
  eq(brokenLeg.stats.broken.length, 0, "a repair that does not throw breaks nothing");
  const boomNames = names.slice(0, 3).map((x, i) => (i === 1 ? { ...x, candles: [{ __boom: true, date: session, close: "1" }] } : x));
  const boomLeg = await runVolLeg({ uw: fake, names: boomNames, sessionDate: session, radar: false,
    repair: (rows) => { if (rows.some((r) => r && r.__boom)) throw new Error("boom"); return { candles: rows, breaks: [] }; } });
  eq(boomLeg.byTicker.get(boomNames[1].ticker).panels.cone.status, "unreadable",
    "a name whose shaping throws is published unreadable instead of aborting the leg (and the card leg behind it)");
  eq(boomLeg.byTicker.get(boomNames[0].ticker).panels.cone.status, "ok", "and the names around it are untouched");
  ok(boomLeg.stats.broken[0].includes("boom"), "with the failure named in the run log's stats");
  const boomCard = { panels: {} };
  attachVol(boomCard, leg, "GGG", { ivRank: { get data() { throw new Error("getter"); } } });
  eq(e("GGG").panels.ivDyn.status, "unreadable", "an iv-rank body that throws while read is unreadable IV dynamics");
  eq(boomCard.x.vol.v, 1, "and the card still carries its vol summary rather than failing the card");

  const stopped = await runVolLeg({ uw: fake, names: names.slice(0, 3), sessionDate: session, radar: false,
    pool: async (items, work) => ({ results: [await work(items[0])] }) });
  eq(stopped.byTicker.get(names[1].ticker).panels.cone.code, "deadline", "a name the pool never reached is marked deadline");
  eq(stopped.radar, null, "and the radar can be left off");
  eq(volSummary(stopped.byTicker.get(names[1].ticker).panels).iv30, null, "a deadline name summarises to nulls, never zeros");
}

{
  const req = volRequest("rr25", "BRK.B", S, { expiry: "2026-10-16" });
  eq(req.path, "/api/stock/BRK.B/historical-risk-reversal-skew", "tickers with a dot stay in the path");
  deepEq(req.params, { expiry: "2026-10-16", delta: 25, timeframe: "1Y", date: S });
  deepEq(radarRequest("bearish", S).params, { direction: "bearish", limit: 50, date: S });
  eq(vnum("2.5e6"), 2.5e6, "scientific notation strings parse");
  eq(vnum(""), null, "an empty string is absent");
  eq(vnum("0.000000000042138"), 4.2138e-11, "long decimal strings parse");
  eq(round(-0.00001, 3), 0, "rounding never publishes a negative zero");
}

{
  const HF = JSON.parse(readFileSync(new URL("./fixtures-har.json", import.meta.url), "utf8"));
  ok(/statsmodels/.test(JSON.stringify(HF.provenance)) && HF.provenance.generator === "tests/gen-har-fixtures.py",
    "the HAR fixture names its generator and the statsmodels version that wrote it");
  const dv = dailyYangZhangVariance(HF.bars).map((x) => x.v);
  HF.dailyVarHead.forEach((x, i) => near(dv[i] / x, 1, 1e-12, `daily Yang-Zhang variance, session ${i + 1}, against the generator's`));
  HF.dailyVarTail.forEach((x, i) => near(dv[dv.length - 5 + i] / x, 1, 1e-12, `and at the tail, session ${i + 1}`));
  for (const ref of HF.fits) {
    const f = harFit(HF.bars, { lag: ref.lag });
    eq(f.n, ref.n, `HAR rows at Newey-West lag ${ref.lag}`);
    ref.beta.forEach((b, i) => near(f.beta[i] / b, 1, 1e-6, `HAR coefficient ${i} matches statsmodels at lag ${ref.lag}`));
    ref.se.forEach((b, i) => near(f.se[i] / b, 1, 1e-6, `Newey-West standard error ${i} matches statsmodels HAC at lag ${ref.lag}`));
    near(f.forecast / ref.forecast, 1, 1e-6, `the forecast daily variance at lag ${ref.lag}`);
    near(f.sd / ref.sd, 1, 1e-6, `and the sd of its prediction at lag ${ref.lag}`);
    near((f.lo * f.lo / 252) / ref.lo, 1, 1e-6, `the 80% lower variance bound at lag ${ref.lag}`);
    near((f.hi * f.hi / 252) / ref.hi, 1, 1e-6, `and the upper at lag ${ref.lag}`);
  }
  const hacX = [], hacY = [];
  for (let i = 0; i < 40; i++) { const x = Math.sin(i * 0.7); hacX.push([1, x]); hacY.push(2 + 3 * x + 0.1 * Math.cos(i * 1.9)); }
  const exact = olsHac(hacX, hacY, 4);
  near(exact.beta[0], 2, 0.1, "olsHac recovers the intercept of a near-exact line");
  near(exact.beta[1], 3, 0.1, "and its slope");
  eq(olsHac(hacX.slice(0, 2), hacY.slice(0, 2), 4), null, "no fit with as many rows as coefficients");
  eq(olsHac(hacX.map(() => [1, 1]), hacY, 4), null, "and none for a singular design");

  const short = harFit(HF.short.bars);
  eq(short.vol, null, "150 sessions are too few for a HAR fit");
  eq(short.code, "short-history", "and the silence is named");
  ok(HAR_MIN_ROWS > 0 && HAR_SPAN === 504, "the fit reads at most two years of sessions");

  const cut = HF.bars[HF.bars.length - 40].d;
  const asOfCut = harFit(HF.bars, { sessionDate: cut });
  const trunc = harFit(HF.bars.slice(0, HF.bars.length - 39));
  near(asOfCut.vol, trunc.vol, 1e-12, "bars after the session date never enter the fit");
  const poisoned = HF.bars.map((b, i) => (i === 100 ? { ...b, h: b.l * 0.5 } : b));
  const pf = harFit(poisoned);
  ok(pf.vol !== null && pf.n < harFit(HF.bars).n, `a corrupt bar drops the rows that contain it and the fit stands (${pf.n} rows)`);
  const flat = HF.bars.map((b) => ({ ...b, o: 100, h: 100, l: 100, c: 100 }));
  const fz = harFit(flat);
  eq(fz.vol, null, "bars with no range and no moves have no forecast");
  ok(fz.code === "degenerate" || fz.code === "input-absent", "and say why: " + fz.code);

  {
    let seed = 1;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const sigmaAt = (i) => (i === 399 ? 0.6 : i % 22 === 0 ? 0.1 : 0.002);
    const spiky = [];
    let px = 100;
    for (let i = 0; i < 400; i++) {
      const s = sigmaAt(i), o = px, c = o * (1 + s * (rnd() - 0.5) * 1.7);
      const h = Math.max(o, c) * (1 + s * rnd() * 0.5), l = Math.min(o, c) * (1 - s * rnd() * 0.5);
      spiky.push({ d: new Date(Date.UTC(2024, 0, 2) + i * 86400000).toISOString().slice(0, 10), o, h, l, c });
      px = c;
    }
    const neg = harFit(spiky);
    eq(neg.vol, null, "a fit whose forecast variance is not positive publishes no volatility, never the root of a negative");
    eq(neg.code, "non-positive-forecast", "and names it");
    ok(neg.n > HAR_MIN_ROWS, `after a fit on ${neg.n} rows, so it is the forecast that is refused and not a short history`);
    ok(typeof VOL_WHY["non-positive-forecast"] === "string" && !/no spread/.test(VOL_WHY["non-positive-forecast"]), "with its own wording, not the no-spread one");
    eq(harPanel(spiky, { iv: 0.3 }).panel, null, "and no panel is drawn from it");
  }

  const ref20 = HF.fits.find((f) => f.lag === 20);
  const hp = harPanel(HF.bars, { iv: 0.3 });
  eq(hp.panel.estimator, HAR_LABEL, "the panel labels the estimator");
  eq(HAR_LABEL, "daily-range HAR", "as daily-range HAR");
  eq(hp.panel.n, ref20.n, "and prints the rows it fitted on");
  near(hp.panel.vol, Math.sqrt(ref20.forecast * 252), 5e-5, "the forecast volatility is the annualised root of the forecast variance");
  ok(hp.panel.lo < hp.panel.vol && hp.panel.vol < hp.panel.hi, "inside its 80% interval");
  near(hp.panel.vrp.variance, 0.09 - ref20.forecast * 252, 2e-6, "the forecast VRP is iv^2 less the forecast variance");
  near(hp.panel.vrp.volPoints, 0.3 - Math.sqrt(ref20.forecast * 252), 2e-5, "and in vol points iv less the forecast vol");
  near(hp.panel.vrp.lo, 0.09 - ref20.hi * 252, 2e-6, "its lower bound pairs iv with the forecast's upper bound");
  near(hp.panel.vrp.hi, 0.09 - ref20.lo * 252, 2e-6, "and its upper with the forecast's lower");
  eq(harPanel(HF.bars, { iv: null }).panel.vrp, null, "without an iv there is no forecast VRP, never zero");
  eq(harVrp(null, 0.3), null, "nor without a forecast");
  eq(harVrp(hp.panel, -0.2), null, "nor with an iv that is not positive");
  eq(harPanel(HF.short.bars, { iv: 0.3 }).panel, null, "a short history has no panel");
}

{
  function prng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function gaussian(u) {
    return () => { let a = 0; while (a === 0) a = u(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * u()); };
  }
  function garchPath(seed, n, { omega, alpha, beta }) {
    const z = gaussian(prng(seed));
    let v = omega / (1 - alpha - beta), close = 100;
    const bars = [], vars = [];
    for (let i = 0; i < n; i++) {
      const sig = Math.sqrt(v);
      vars.push(v);
      const o = close * Math.exp(z() * sig * Math.sqrt(0.2));
      let p = o, h = o, l = o;
      for (let k = 0; k < 48; k++) { p *= Math.exp(z() * sig * Math.sqrt(0.8 / 48)); h = Math.max(h, p); l = Math.min(l, p); }
      bars.push({ d: String(i).padStart(5, "0"), o, h, l, c: p });
      const r = Math.log(p / close);
      v = omega + alpha * r * r + beta * v;
      close = p;
    }
    return { bars, vars };
  }
  const ratios = [];
  for (const par of [{ omega: 2e-6, alpha: 0.08, beta: 0.90 }, { omega: 1e-6, alpha: 0.06, beta: 0.92 }, { omega: 3e-6, alpha: 0.10, beta: 0.85 }]) {
    const pers = par.alpha + par.beta, uncond = par.omega / (1 - pers);
    let seHar = 0, seTrue = 0, m = 0;
    for (let path = 1; path <= 30; path++) {
      const P = garchPath(path * 7919 + 3, 505 + 6 * 21 + 22, par);
      const yz = dailyYangZhangVariance(P.bars).map((x) => x.v);
      for (let o = 0; o < 6; o++) {
        const T = 505 + o * 21;
        const f = harFit(P.bars.slice(T - 505, T));
        if (f.vol === null) continue;
        let truth = 0, real = 0;
        for (let j = 0; j < 21; j++) { truth += (uncond + Math.pow(pers, j) * (P.vars[T] - uncond)) / 21; real += yz[T - 1 + j] / 21; }
        seHar += (f.forecast - real) ** 2; seTrue += (truth - real) ** 2; m++;
      }
    }
    ok(m >= 170, `${m} forecast origins evaluated`);
    ratios.push(Math.sqrt(seHar / seTrue));
  }
  ratios.forEach((r, i) => ok(r <= 1.15, `on simulated GARCH paths (set ${i + 1}) the HAR forecast's RMSE against the realised daily-range variance is ${r.toFixed(3)}x the true model's, no worse than 1.15x`));

  const bars = [];
  let c = 100;
  for (let i = 0; i < 505; i++) {
    const o = c * (1 + 0.003 * Math.sin(i)), cl = o * (1 + 0.01 * Math.cos(i * 1.3));
    bars.push({ d: String(i).padStart(5, "0"), o, h: Math.max(o, cl) * 1.004, l: Math.min(o, cl) * 0.996, c: cl });
    c = cl;
  }
  const result = cpuCompare(() => harFit(bars), { windows: 16, perWindow: 5 });
  assertBudget(result, { median: 2.5, worst: 4 }, "the HAR fit over two years");
  console.log(`  har fit: ${result.subject.median.toFixed(2)} ms a name on the ${result.clock} clock, ${result.ratio.median.toFixed(2)}x the reference`);
  n++;
}

{
  const days = weekdaysEnding("2026-09-22", 520);
  const mk = (amp) => days.map((d, i) => {
    const o = 100 * (1 + 0.002 * Math.sin(i * 0.31)), c2 = o * (1 + amp * Math.cos(i * 1.1) * (1 + 0.5 * Math.sin(i / 17)));
    return { d, o, h: Math.max(o, c2) * (1 + amp / 2), l: Math.min(o, c2) * (1 - amp / 2), c: c2 };
  });
  const bars = mk(0.012);
  const rows = bars.slice(0, -20).map((b, i) => ({ date: b.d, ticker: "T", rank: "0.5", implied_volatility: "0.25", realized_volatility: "0.2",
    realized_date: bars[i + 20].d, risk_premium: "0.05" }));
  const v = buildVrpPanel({ data: rows }, { sessionDate: "2026-09-22", iv30: 0.3, bars });
  ok(v.har && v.har.vol > 0, "the VRP panel carries the HAR forecast");
  eq(v.har.estimator, "daily-range HAR", "labelled");
  near(v.har.vrp.volPoints, 0.3 - v.har.vol, 6e-5, "and the forecast VRP against today's iv30");
  eq(v.silent.har, undefined, "with no silence");
  const noIv = buildVrpPanel({ data: rows }, { sessionDate: "2026-09-22", iv30: null, bars });
  eq(noIv.har.vrp, null, "without iv30 the forecast stands and its VRP is absent");
  eq(noIv.silent.harVrp, "input-absent", "and says so");
  const noBars = buildVrpPanel({ data: rows }, { sessionDate: "2026-09-22", iv30: 0.3 });
  eq(noBars.har, null, "without bars there is no forecast");
  eq(noBars.silent.har, "input-absent", "and the silence is named");
  const few = buildVrpPanel({ data: rows }, { sessionDate: "2026-09-22", iv30: 0.3, bars: bars.slice(-100) });
  eq(few.har, null, "with too few bars there is none");
  eq(few.silent.har, "short-history", "for that reason");
  const sum = volSummary({ vrp: { ...v, status: "ok" } }, {});
  eq(sum.vrp.harVol, v.har.vol, "the card summary carries the forecast volatility");
  eq(sum.vrp.harExEvent, null, "and no ex-event forecast VRP until the leg has stripped the event");
  const stripped = { ...v, status: "ok", har: { ...v.har, vrpEx: harVrp(v.har, 0.27) } };
  eq(volSummary({ vrp: stripped }, {}).vrp.harExEvent, stripped.har.vrpEx.volPoints, "after it, the summary carries the ex-event forecast VRP in vol points");
}

console.log(`✓ flows-vol: ${n} assertions — every quant-spec known answer for the volatility family, Yang-Zhang, ` +
  "Parkinson, the gap share, forward vol, the AR(1) half-life and the maturity-adjusted skew z against an mpmath " +
  "reference, every live probe row parsed with its string numbers and 0-1 percentiles, each silence carried as a named " +
  "code rather than a zero, no row at or after the session read into a history, and the leg's reads, its failure arms, " +
  "the card summary, the dossier's cap and the regime radar exercised against the fake feed");
