import assert from "node:assert/strict";
import { buildFactIndex, selectFacts, numeralsIn, guardAnswer, renderFactsPlain, promptFor,
         tickerCoverage, shedCardFacts, emptySilences, fileSilence, SILENCE_KINDS,
         promptForSummary, renderSummaryPlain, summaryFingerprint, cardFacts, CARD_CORE_FACTS,
         refreshIntradayFacts, briefAge, INTRADAY_SOURCES, levelMislabels, factSession,
         BRIEF_BYTE_BUDGET, briefBytes, briefOver }
  from "../shared/flows-ask.js";
import { FLOWS_MAX_PAYLOAD_BYTES } from "../shared/flows-live-worker.js";
import { loadMutated } from "./truth/mutants.mjs";
import { buildBrief, briefStoreFrom } from "../shared/flows-brief.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const same = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const STAMP = "2026-09-04T08:10:00.000Z";
const NEWEST = "2026-09-04T09:31:00.000Z";

const LONG = {
  status: "ok", side: "long", sessionDate: "2026-09-04", generatedAt: STAMP,
  gateOrigin: "2026-09-04", gateDays: 7,
  scored: 118, neutral: 3, cleared: 44, shed: 0,
  memory: { sessionDate: "2026-09-03" },
  rows: [
    { t: "SYN46", r: 1, s: 59, cnv: 96, dr: 2, r0: 3, nw: false, hy: false,
      edte: 1, ed: "2026-09-05", gFlipDist: 0.1224 },
    { t: "SYN35", r: 2, s: 58, cnv: 81, dr: -1, r0: 1, nw: false, hy: false,
      edte: 43, gFlipDist: 5.1 },
  ],
};

const SHORT = {
  status: "ok", side: "short", sessionDate: "2026-09-04", generatedAt: STAMP,
  gateOrigin: "2026-09-04", gateDays: 7,
  scored: 118, neutral: 3, cleared: 53, shed: 3,
  memory: { sessionDate: "2026-09-03" },
  rows: [
    { t: "SYN19", r: 5, s: -37, cnv: 91, dr: -4, r0: 1, nw: false, hy: false,
      edte: 0, ed: "2026-09-04", gFlipDist: -0.9 },
  ],
};

const WATCH = {
  status: "ok", side: "watch", sessionDate: "2026-09-04", generatedAt: STAMP,
  scored: 118, neutral: 3, deadBand: 1,
  rows: [{ t: "SYN24", r: 1, s: 0, cnv: 60, resid: -0.008 }],
};

const EVENTS = {
  status: "ok", sessionDate: "2026-09-04", generatedAt: STAMP,
  gateOrigin: "2026-09-04", gateDays: 7, inWindow: 87, shown: 8, cap: 200,
  rows: [{ t: "SYN15", d: "2026-09-04", dte: 0 }],
};

const SECTOR_PREMIUM = {
  status: "ok", generatedAt: STAMP, returned: 4, measured: 3, quiet: 1, unreadable: 0,
  units: { leanRatio: "ratio", netPremiumUsd: "usd" },
  sectors: [
    { sector: "Technology", etf: "XLK", leanRatio: 0.42, netPremiumUsd: 512000000, read: "ok" },
    { sector: "Energy", etf: "XLE", leanRatio: -0.31, netPremiumUsd: -41000000, read: "ok" },
    { sector: "Financials", etf: "XLF", leanRatio: 0.07, netPremiumUsd: 8100000, read: "ok" },
    { sector: "Utilities", etf: "XLU", leanRatio: null, read: "quiet" },
  ],
};

const MARKET = {
  status: "ok", generatedAt: STAMP, sessionDate: "2026-09-04",
  n: 118, screened: 140,
  premium: { netPositive: 900000000, netNegative: 812000000, net: 88000000,
    priced: 112, oneLegged: 6, tilt: 0.0513, topShare: 0.4212 },
  breadth: { bull: 61, bear: 57, flat: 0, unpriced: 6, tilt: 0.0345 },
  pcr: { volume: 0.83, premium: 0.91, quotedVolume: 118, quotedPremium: 117 },
  aggressor: { callAsk: 41, callBid: 35, putAsk: 22, putBid: 24,
    callLift: 0.54, putLift: 0.48, quoted: 104 },
  vol: { iv30dMedian: 0.4127, iv30dQuoted: 116, ivRankMedian: 0.31, ivRankQuoted: 114 },
};

const MOVERS = {
  status: "ok", generatedAt: STAMP, sessionDate: "2026-09-04",
  universe: 140, cap: 15, ranked: 131, priced: 112,
  unrankedChange: 9, unrankedPremium: 28,
  risers: [{ t: "SYN46", px: 41.2, chg: 0.0412, netPrem: 1200000 }],
  fallers: [{ t: "SYN19", px: 18.4, chg: -0.0377, netPrem: -400000 }],
  premium: { basis: "byName",
    bullish: [{ t: "SYN35", netPrem: 41000000 }],
    bearish: [{ t: "SYN30", netPrem: -18000000 }] },
};

const UNUSUAL = {
  status: "ok", generatedAt: STAMP, sessionDate: "2026-09-04",
  namesSeen: 34, namesTruncated: 2, namesComplete: 32,
  contracts: { rows: [], shown: 50, eligible: 5953, cap: 50, perName: 3, capBound: "rows",
    aggressorReported: 44, notionalReported: 50 },
  names: { rows: [], shown: 25, ranked: 96, universe: 140, unranked: 44, cap: 25 },
};

const NEWS = {
  status: "ok", generatedAt: NEWEST, sessionDate: "2026-09-04",
  rows: [{ headline: "SYN46 files an 8-K" }],
  requested: 100, returned: 100, kept: 60, cap: 60, capped: true, shed: 40,
  atVendorLimit: true, unusable: 0, undatedKept: 0, undatedSeen: 2,
  newest: "2026-09-04T02:14:00.000Z", oldest: "2026-09-03T13:02:00.000Z",
  ordered: true, orderedBy: "createdAt", orderedDesc: true,
};

const ALERTS = {
  status: "ok", generatedAt: STAMP, readAt: "2026-09-04T08:33:58.572Z",
  refreshed: "nightly",
  rows: [{ t: "SYN35" }, { t: "SYN23" }],
  seen: 2, unusable: 0, shed: 0, cap: 200,
  vendorLimit: 200, vendorTruncated: false,
};

const TRIX = {
  status: "ok", generatedAt: STAMP, span: 15, price: "log",
  basis: "SPDR Select Sector ETFs, not GICS index levels",
  measured: 3,
  sectors: [
    { sector: "Technology", etf: "XLK", trix: 61 },
    { sector: "Energy", etf: "XLE", trix: 44 },
    { sector: "Financials", etf: "XLF", trix: 52 },
    { sector: "Utilities", etf: "XLU", trix: null, reason: "no candles" },
  ],
};

const RECORD = {
  status: "ok", generatedAt: STAMP,
  retained: 21, firstSession: "2026-08-03", lastSession: "2026-09-03",
  horizons: [], sessions: [], epoch: null,
};

const SCORETRACK = {
  status: "ok", generatedAt: STAMP,
  windowSessions: 21, deadBand: 1,
  names: [{ t: "SYN46" }, { t: "SYN35" }],
  namesSeen: 130, namesShed: 128, shedBy: "bytes", namesBytes: 24000,
};

const POLITICAL = {
  generatedAt: STAMP, readAt: "2026-09-04T07:02:00.000Z",
  window: { from: "2026-06-06", to: "2026-09-04", days: 90 },
  source: { route: "congress/recent-trades", pages: 3, pageLimit: 100 },
  filings: 25, unusable: 3, latestFiled: "2026-09-02", freshFilings: 4,
  buyers: { status: "ok", rows: [{ who: "A" }] },
  assets: { status: "ok", rows: [{ t: "SYN46" }] },
  recent: { status: "quiet", rows: [] },
  holders: { status: "unavailable", reason: "not fetched" },
};

const PULSE = {
  generatedAt: STAMP, cadenceMinutes: 15, notes: { refused: "no forecast" },
  tide: { status: "ok", rows: [{ m: 1 }] },
  totals: { status: "ok", rows: [{ m: 2 }] },
  darkpool: { status: "quiet", rows: [] },
  insiders: { status: "unavailable", reason: "not fetched" },
};

const META = {
  generatedAt: STAMP, sessionDate: "2026-09-04",
  universe: 140, enriched: 128, liquid: 96,
  cardsBuilt: 34, cardsFailed: 0, cardsSkipped: 2,
  apiCalls: 812, probes: {},
};

const STORE = {
  "board:long": LONG, "board:short": SHORT, "board:watch": WATCH,
  events: EVENTS, flowalerts: ALERTS, "sector:premium": SECTOR_PREMIUM,
  market: MARKET, movers: MOVERS, unusual: UNUSUAL, news: NEWS,
  "sector:trix": TRIX, pulse: PULSE, political: POLITICAL,
  scoretrack: SCORETRACK, record: RECORD, meta: META,
};

const INDEX = buildFactIndex(STORE);
const byId = (id) => INDEX.facts.find((f) => f.id === id);

{
  same(numeralsIn("1,234 contracts changed hands"), ["1,234"],
     "a grouped figure is one token, kept exactly as written — 1,234 and 1234 are two " +
     "different strings and only one of them can have been quoted");
  same(numeralsIn("$1.2M of premium"), ["1.2"],
     "the currency mark and the magnitude letter are UNITS, not part of the number, so a " +
     "model that rewrites a published 1200000 as $1.2M has written a numeral nobody " +
     "published and is caught");
  same(numeralsIn("-3.4% against 0.5 over 12 sessions"), ["-3.4", "0.5", "12"],
     "a signed percentage, a decimal and a bare integer all read as their numeral");
  same(numeralsIn("nothing measurable here"), [],
     "prose with no figures yields no tokens rather than an empty string");
  same(numeralsIn(null), [],
     "and a non-string is absent rather than coerced — the house rule the whole file " +
     "is organised around");

  same(numeralsIn("Of 118, 61 leaned bullish"), ["118", "61"],
     "a comma that ends a clause is punctuation and stays OUT of the token: '118,' " +
     "matches nothing in a fact that wrote 118 with a space after it, so the guard " +
     "refused a verbatim quote and named a refused token that is not a number");
  same(numeralsIn("1,234 of 5,678,900"), ["1,234", "5,678,900"],
     "while a separator BETWEEN digits is still part of the number, on one group and " +
     "on three — that distinction is the reason the token keeps commas at all");

  same(numeralsIn("The session dated 2026-09-04"), ["2026", "09", "04"],
     "a hyphen between digits is a date, not a sign: this used to scan as 2026, -09 " +
     "and -04, and a caller reading the refusal was told the model had written two " +
     "negative figures it never wrote");
  same(numeralsIn("a fall of -0.0377 on the day"), ["-0.0377"],
     "while a sign where a number BEGINS is still a sign, which is the reading the " +
     "movers' change ratios depend on");
}

{
  const breadth = byId("market/breadth");
  ok(breadth, "the market-wide breadth reading reaches the index");
  eq(breadth.n.flatNames, 0,
     "a session in which exactly 0 names were balanced reports that 0 — Number(null) is " +
     "also 0, which is why absence is tested before coercion and never after");
  ok(/\b0 were exactly balanced\b/.test(breadth.say),
     "and the zero is in the SENTENCE too, not only in the machine-readable pin: " +
     "withholding it would turn a measured balance into a hole a reader fills in");

  const run = byId("meta/run");
  ok(/\b0 failed\b/.test(run.say),
     "the same on the run summary — 0 cards failed is the good outcome and is stated " +
     "rather than suppressed as uninteresting");

  const thin = buildFactIndex({ market: { ...MARKET,
    premium: { ...MARKET.premium, net: null } } });
  ok(!thin.facts.find((f) => f.id === "market/premium"),
     "a net premium that was never published produces NO sentence about net premium");
  ok(thin.facts.find((f) => f.id === "market/breadth"),
     "while the readings that did arrive on the same key are still stated — one absent " +
     "field silences its own sentence and not the surface");
  for (const f of INDEX.facts.concat(thin.facts)) {
    ok(!/\b(null|undefined|NaN)\b/.test(f.say),
       `no fact ever prints an absence as a word — "${f.say.slice(0, 50)}"`);
  }
}

{

  const tornStore = {
    ...STORE,
    news: { status: "quiet", generatedAt: STAMP, rows: [], returned: 0, kept: 0 },
    market: "not an object at all",
  };
  delete tornStore.political;
  const torn = buildFactIndex(tornStore);

  const pending = torn.silences.pending.find((q) => q.source === "political");
  const quiet = torn.silences.quiet.find((q) => q.source === "news");
  const unreadable = torn.silences.unreadable.find((q) => q.source === "market");

  ok(pending, "a key the reader does not hold is PENDING — the pipeline has not published " +
     "it for this session, so nothing was measured and nothing is claimed");
  ok(quiet, "a key published with nothing in it is QUIET, which is a reading");
  ok(unreadable, "and a key that arrived unparseable is UNREADABLE — a fault on this page " +
     "rather than a fact about the session");

  ok(!torn.silences.unreadable.some((q) => q.source === "political"),
     "an absent key is never reported as unreadable: 'could not be read' says a fault " +
     "happened here, and nothing failed when a key was simply never written");

  const nulledRead = buildFactIndex({ ...STORE, political: null });
  ok(nulledRead.silences.unreadable.some((q) => q.source === "political"),
     "a key whose read returned null is UNREADABLE — published or not, what failed was " +
     "the reading of it, and that is a fault on this side");
  ok(!nulledRead.silences.pending.some((q) => q.source === "political"),
     "and it is never also called pending, because a failed read is not an unwritten key");

  const sentences = new Set([pending.say, quiet.say, unreadable.say]);
  eq(sentences.size, 3,
     "the three carry three different sentences — two outages worded alike is how a " +
     "reader concludes there was one outage, or worse, that the market was quiet");

  const kinds = ["pending", "unreadable", "quiet"];
  for (const kind of kinds) {
    for (const q of torn.silences[kind]) {
      eq(q.kind, kind, `every entry filed under ${kind} says so on itself, so a caller ` +
        "cannot lose the distinction by flattening the three lists");
    }
  }

  const nulled = buildFactIndex({ "board:long": null, "board:short": null, market: null });
  ok(nulled.silences.unreadable.some((q) => q.what === "bullish board"),
     "a board whose read returned null is UNREADABLE — null is what readFlowsPayload " +
     "hands back when the read itself failed, and that is a fault on this side");
  ok(!nulled.silences.pending.some((q) => q.what === "bullish board"),
     "and never pending: a reader told the job has not run waits for a job that already " +
     "ran");
  ok(nulled.silences.unreadable.some((q) => q.source === "market"),
     "and the other half of the index says the same thing about the same kind of null");

  const blank = buildFactIndex({ "board:long": undefined, market: undefined });
  ok(blank.silences.pending.some((q) => q.what === "bullish board"),
     "a board key written as undefined is PENDING — nothing was measured and nothing " +
     "is claimed");
  ok(blank.silences.pending.some((q) => q.source === "market"),
     "and a surface key written as undefined is pending as well, rather than a fault " +
     "reported on a surface nothing had tried to publish");
  eq(blank.silences.unreadable.length, 0,
     "with no fault claimed anywhere on that store: an absent key is not a failed read " +
     "on either half of this index");

  const cold = buildFactIndex({});
  eq(cold.facts.length, 0, "an empty store yields no facts, which is not the same as no news");
  eq(cold.silences.unreadable.length, 0,
     "and reports NO fault at all: telling a reader something could not be read, on a " +
     "morning when the job has simply not run, sends them looking for a breakage that " +
     "does not exist");
  eq(cold.silences.quiet.length, 0,
     "and claims no measured emptiness either — nothing was measured, so 'nothing is " +
     "scheduled' is not a reading anybody took");
  ok(cold.silences.pending.length > 10,
     "every surface is pending instead, each saying so in its own sentence");
  ok(cold.silences.pending.some((q) => /neither board has been published/i.test(q.say)),
     "including the comparison against yesterday, which is unavailable rather than broken");

  const calendarOnly = buildFactIndex({
    events: { status: "ok", generatedAt: STAMP, rows: [] } });
  ok(!calendarOnly.silences.quiet.some((q) => q.what === "the next session"),
     "a measured-empty calendar beside three unpublished surfaces does not make the " +
     "next session a measured emptiness — 'no name sits on a threshold this session' " +
     "is read from the two boards and the watch board, and none of the three had been " +
     "published");
  ok(calendarOnly.silences.pending.some((q) => q.what === "the next session"),
     "it is pending instead, because an emptiness nobody measured is not a reading");
  ok(calendarOnly.silences.quiet.some((q) => q.what === "the earnings calendar"),
     "while the calendar that WAS read and held no dated report keeps its own quiet " +
     "silence: that one is a measurement, and a re-filing that swallowed it would lose " +
     "a reading to fix a claim");

  const oneBoard = buildFactIndex({
    "board:short": { status: "ok", side: "short", generatedAt: STAMP, scored: 118 } });
  ok(!oneBoard.silences.unreadable.some((q) => /neither board could be read/i.test(q.say)),
     "one board never published is not 'neither board could be read' — the briefing " +
     "reaches that sentence the moment neither side yields rows, and it sends a reader " +
     "hunting a breakage on a morning when half the run has simply not finished");
  ok(oneBoard.silences.pending.some((q) => q.what === "both boards"),
     "the comparison against the previous session is pending, and it says which half is " +
     "missing rather than blaming this page for both");
  ok(oneBoard.silences.unreadable.some((q) => q.what === "bearish board"),
     "while the board that DID arrive carrying no rows keeps its own fault beside it: " +
     "one silence of each kind, still told apart");

  const nextBroken = buildFactIndex({
    "board:long": null, "board:short": null, "board:watch": null, events: null });
  ok(nextBroken.silences.unreadable.some((q) => q.what === "the next session"),
     "when every surface the next session is read from failed to read, the next session " +
     "is UNREADABLE — not a job that has not run, and not an empty calendar");
  ok(!nextBroken.silences.quiet.some((q) => q.what === "the next session"),
     "and never quiet, which would be this page reporting a calendar it never read");

  const feeds = INDEX.silences.quiet.filter((q) => q.source === "pulse");
  const dead = INDEX.silences.unreadable.filter((q) => q.source === "pulse");
  eq(feeds.length, 1, "a pulse feed that was measured and empty is one quiet silence");
  eq(dead.length, 1, "and a feed that never fetched is unreadable, separately");
  eq(dead[0].reason, "not fetched",
     "carrying the publisher's own reason as data beside the sentence rather than " +
     "inside it");
  eq(byId("pulse/coverage").n.answeredFeeds, 2,
     "while the fact counts the feeds that ANSWERED — a census is a reading and the two " +
     "silences above are not folded into it");
}

{
  const { picked } = selectFacts(INDEX, "how did the prints lean on premium");
  const breadth = byId("market/breadth");

  const faithful = guardAnswer(
    "Of the 118 names read, 61 leaned bullish and 57 leaned bearish.", [breadth]);
  ok(faithful.ok,
     "an answer that only restates figures from the facts it was given is ACCEPTED — a " +
     "guard that fired on a faithful restatement would be the defect");
  eq(faithful.rejected.length, 0, "with nothing refused");

  const invented = guardAnswer(
    "Of the 118 names read, 61 leaned bullish, which is 52 percent of the tape.",
    [breadth]);
  eq(invented.ok, false,
     "a figure the model DERIVED is refused even though every input to it was quoted: " +
     "52 appears in no fact, so it was computed, and computation is where a briefing " +
     "starts inventing");
  ok(invented.rejected.includes("52"),
     "and the refused token is named, so a caller can log what was caught");
  ok(!/\d/.test(invented.reason),
     "while the REASON carries no figures of its own — printing it under a " +
     "deterministic answer must not put an unquoted number back on the page in the " +
     "sentence explaining why an unquoted number was refused");

  const reformatted = guardAnswer("Net premium was $88M.", [byId("market/premium")]);
  eq(reformatted.ok, false,
     "and a rewrite of 88000000 into $88M is arithmetic too — the published figure is " +
     "the one that was measured, in the units it was measured in");

  const dated = guardAnswer("The 2026 session was read on the 4th.", [breadth]);
  ok(dated.ok,
     "a four-digit year and a small ordinal pass unquoted, because dates and ordinals " +
     "are how sentences are written and a guard nobody can satisfy gets switched off");

  const zero = guardAnswer("Nothing cleared: 0 names.",
    [{ id: "x", say: "Two names cleared the band.", n: {} }]);
  eq(zero.ok, false,
     "but ZERO is not whitelisted with the other small integers — it is the one figure " +
     "this product refuses to let anything except a measurement produce");
  ok(zero.rejected.includes("0"), "and it is named as the reason");

  const worded = guardAnswer("Nothing cleared: zero names.",
    [{ id: "x", say: "Two names cleared the band.", n: {} }]);
  eq(worded.ok, false,
     "a zero written as a word is refused exactly as the digit is — a fabricated zero " +
     "is the defect whichever way it is spelled");
  ok(worded.rejected.includes("zero"), "and the word is named among the refused tokens");
  eq(worded.invented, true,
     "and it is filed as an invented figure rather than as a claim about the future, " +
     "because a caller branches on which of the two failures it was");

  const scale = guardAnswer("The median IV rank sits on a zero-to-one scale.",
    [byId("market/vol")]);
  ok(scale.ok,
     "a zero the facts themselves put in front of the model passes, because the guard " +
     "asks whether a figure was handed over and not whether it is a zero");

  const paused = guardAnswer("Of 118, 61 leaned bullish and 57 leaned bearish.", [breadth]);
  ok(paused.ok,
     "a figure quoted exactly and then followed by a comma is ACCEPTED — the fact wrote " +
     "118 with a space after it and the answer wrote it with a comma, and those are the " +
     "same measurement however the sentence goes on");
  same(paused.rejected, [],
     "with nothing refused, and in particular no '118,' offered to a caller as a figure " +
     "the model invented");

  const stamped = guardAnswer("The 2026-09-04 session read 118 names.", [breadth]);
  ok(stamped.ok,
     "and so is an ISO date beside a quoted count: the month and day used to scan as " +
     "-09 and -04, refusing a faithful answer and reporting two negative figures that " +
     "were never written as arithmetic the model had done");

  const empty = guardAnswer("   ", picked);
  eq(empty.ok, false,
     "an empty answer is refused rather than shown: there is nothing to check and " +
     "nothing to read");
  ok(!/\d/.test(empty.reason), "and that reason is figure-free as well");
}

{
  const picked = [byId("market/breadth")];
  const willed = guardAnswer("The board will lean bullish tomorrow.", picked);
  eq(willed.ok, false,
     "'will' is refused wherever it appears in an answer — tests/flows-brief.mjs runs " +
     "this same scan over the next-session facts, and a guarantee that held for the " +
     "module and evaporated in the prose would be no guarantee");
  ok(willed.rejected.includes("will"), "and the verb is named");

  eq(guardAnswer("A reversal is expected into the close.", picked).ok, false,
     "so is 'expected'");
  eq(guardAnswer("Premium should keep rising.", picked).ok, false, "and 'should'");
  eq(guardAnswer("It is likely to continue.", picked).ok, false, "and 'likely'");
  eq(guardAnswer("The tape is going to turn.", picked).ok, false, "and 'going to'");

  const FORECAST = /\b(?:will|should|expect\w*|likely|going to|forecast\w*|predict\w*|anticipat\w*|poised|target\w*|odds)\b/i;
  for (const f of INDEX.facts) {
    ok(!FORECAST.test(f.say),
       `no fact in the index claims the future — "${f.say.slice(0, 55)}"`);
  }
}

{
  const picked = [byId("market/breadth")];
  for (const said of ["It expects to rally.", "The desk predicts a move.", "Spot is poised to gap up.", "A price target of 100 is anticipated.",
    "The odds favour a break.", "Forecasts differ.", "Premium is expectation-driven.", "It anticipates a squeeze."]) {
    eq(guardAnswer(said, picked).ok, false, `N-F5: "${said}" claims the future and is refused by the stem, where the exact-word list let it through`);
  }
  for (const said of ["Would it rally?", "It could break the wall.", "Price may reach the wall.", "Volume might fade."]) {
    eq(guardAnswer(said, picked).ok, true, `"${said}" is a modal, left alone where the site's own deterministic answers say "could not be read" and "may be missing"`);
    eq(guardAnswer(said, picked, { modals: true }).ok, false, `and refused for the prose a model writes about a name, which asks for the modal check`);
  }
  eq(guardAnswer("The aggressor split could not be read.", picked, { modals: true }).ok, true, "a modal used to say something could NOT be read is a statement about the data, not the market");
  eq(guardAnswer("The name reports in May and again in June.", picked, { modals: true }).ok, true, "and the month May is not the modal: only the lowercase word is");
  eq(guardAnswer("The cap is 5 names.", picked, { modals: true, smallIntegers: true }).ok, true, "a plain sentence still passes with the modal check on");
}

{
  const levels = [{ kind: "call_wall", px: 67 }, { kind: "put_wall", px: 70 }, { kind: "max_pain", px: 72.5 }, { kind: "zero_gamma", px: 66.1 },
    { kind: "strike_sum_crossing", px: 68.32 }, { kind: "spot", px: 70.22 }];
  const facts = [{ say: "The call wall is at 67.00 and the put wall at 70.00, max pain 72.50, zero gamma 66.10, crossing 68.32, spot 70.22, 0.15 ATR, 60%." }];
  const g = (text) => guardAnswer(text, facts, { smallIntegers: false, levels });
  eq(g("The call wall at 67.00 and the put wall at 70.00 bracket spot 70.22.").ok, true, "N-F5: prices beside their own labels pass");
  eq(g("Max pain at 72.50 sits above the zero-gamma level at 66.10.").ok, true, "including max pain and the zero-gamma level");
  const wrongCall = g("The call wall at 70.00 caps the move.");
  ok(!wrongCall.ok && wrongCall.mislabeled === true && wrongCall.invented === false && wrongCall.rejected.includes("call wall 70.00"),
     "70.00 is a real figure of the card, so the numeral check passes it, but it is the PUT wall: a call wall at 70.00 is refused as a mislabelled level");
  eq(g("The put wall at 67.00 holds.").mislabeled, true, "and the put wall at the call wall's price is refused too");
  eq(g("The max pain at 66.10 pulls it back.").mislabeled, true, "max pain at the flip's price");
  eq(g("Spot 72.50 is above the wall.").mislabeled, true, "and a spot that is really the max-pain price");
  eq(g("A close above the call wall. Then 70.00 matters.").ok, true, "a price a full sentence away from a label is not attached to it");
  eq(g("The put wall 70.00 is 0.15 ATR below spot 70.22, and 60% of the ladder sits under spot.").ok, true, "percentages, ATR multiples and counts are not prices");
  eq(g("The flip at 68.32 and the flip at 66.10 both count.").ok, true, "a bare 'flip' may be either the strike-sum crossing or the zero-gamma level");
  eq(g("The gamma flip at 67.00 is close.").mislabeled, true, "but not the call wall's price");
  {
    const raw = [{ kind: "zero_gamma", px: 66.1234 }, { kind: "call_wall", px: 67 }, { kind: "strike_sum_crossing", px: 68.3214 }];
    const rawFacts = [{ say: "Zero gamma 66.12, call wall 67.00, crossing 68.32." }];
    const r = (text) => guardAnswer(text, rawFacts, { smallIntegers: false, levels: raw });
    eq(r("The zero-gamma level at 66.12 and the strike-sum crossing at 68.32 bracket it.").ok, true, "a level held at four decimals is quoted at the two the card prints, and the comparison is to the cent");
    eq(r("The call wall at 66.12 is close.").mislabeled, true, "and its rounded price is still the zero-gamma level's, not the call wall's");
  }
  eq(levelMislabels("The call wall at 70.00.", []).length, 0, "with no levels on the card there is nothing to attribute against");
  eq(levelMislabels("The call wall at 70.00.", null).length, 0, "and a missing list is the same");
  eq(guardAnswer("The call wall at 70.00.", facts, { smallIntegers: false }).ok, true, "the check only runs for a caller that passes the card's levels");
}

{
  const capped = selectFacts(INDEX, "", { max: 3 });
  eq(capped.picked.length, 3, "the cap is obeyed");
  eq(capped.capped, true, "and reported as true when facts were left out");
  ok(/\bof \d+ facts\b/.test(capped.why),
     "with the POPULATION stated: the cap here is ours, so the total is exactly " +
     "reportable and a list that truncates silently would read as the whole index");

  const pooled = { facts: [] };
  for (let k = 0; k < 40; k++) {
    pooled.facts.push({ id: "p" + k, topic: k < 9 ? ["premium"] : ["zzz"],
      say: "A reading.", n: {}, source: "market", at: null });
  }
  const cut = selectFacts(pooled, "premium", { max: 3 });
  eq(cut.capped, true, "nine facts matched and three fitted, so the list was cut");
  ok(/\b3 of the 9 facts that matched\b/.test(cut.why),
     "and the sentence counts the nine that matched, not the forty in the index: the " +
     "cap dropped six, and 'of 40' would say it dropped thirty-seven");

  const many = { facts: [] };
  for (let k = 0; k < 5; k++) {
    many.facts.push({ id: "sym" + k, topic: ["syn46"], say: "A.", n: {},
      source: "movers", at: null });
  }
  for (let k = 0; k < 4; k++) {
    many.facts.push({ id: "top" + k, topic: ["premium"], say: "B.", n: {},
      source: "market", at: null });
  }
  const three = selectFacts(many, "SYN46 premium please", { max: 3 });
  eq(three.picked.length, 3, "three facts are served");
  ok(/\b3 of the 5 facts about SYN46\b/.test(three.why),
     "and the ticker tally counts THOSE three against the five that matched the name, " +
     "and names the name — a number in a sentence has to describe the list the sentence " +
     "is about, and 'matched a ticker' never said which");

  ok(!/the rest/.test(three.why) && /\b0 of the 4 facts that matched the words premium\b/.test(three.why),
     "with no remainder claimed among the three: every fact served here matched the " +
     "ticker, and the four topic-word facts the cap cut are counted as 0 of 4 served " +
     "rather than invented as a second group out of the same three facts");
  ok(/\b5 of the 5 facts about SYN46 and 2 of the 4 facts that matched the words premium\b/
       .test(selectFacts(many, "SYN46 premium please", { max: 7 }).why),
     "while a genuine remainder is still named, with its own count over its own " +
     "population, because that clause is a reading when the facts behind it exist");

  const unmatched = selectFacts(INDEX, "zqx wibble frobnicate");
  eq(unmatched.picked[0].source, "brief",
     "an unmatched question leads with the briefing, which is what its sentence says " +
     "and what SOURCE_ORDER exists to decide — led by recency it opened on the news " +
     "tape, and on a live store it would open on the run summary");
  ok(/in the order the briefing states them/.test(unmatched.why),
     "and the sentence making that claim is the one being held to it");

  const order = selectFacts(INDEX, "zqx wibble frobnicate",
    { max: INDEX.facts.length }).picked.map((f) => f.source);
  ok(order.indexOf("market") !== -1 && order.indexOf("market") < order.indexOf("news"),
     "and the market-wide reading precedes the news tape even though the news tape " +
     "carries the newer stamp — recency breaks a tie between two facts, it does not " +
     "decide which section a reader is shown first");

  const roomy = selectFacts(INDEX, "", { max: INDEX.facts.length + 5 });
  eq(roomy.capped, false, "and false when everything fitted — capped is a fact, not a mood");

  const nonsense = selectFacts(INDEX, "zqx wibble frobnicate");
  ok(nonsense.picked.length > 0,
     "a question that matches nothing still returns the session's headline readings: an " +
     "empty answer while the index holds facts is a worse answer than the wrong ones");
  ok(/matched/i.test(nonsense.why),
     "and the selection SAYS it matched nothing, so the caller can lead with that " +
     "rather than implying the facts were chosen for the question");

  const named = selectFacts(INDEX, "what is going on with SYN46 in the news");
  ok(named.picked[0].topic.includes("syn46"),
     "a ticker named in the question outranks a topic word, because a question naming a " +
     "symbol is asking about that symbol");

  const empty = selectFacts({ facts: [] }, "anything");
  eq(empty.picked.length, 0, "an empty index selects nothing");
  eq(empty.capped, false, "and does not claim to have capped anything");

  const two = { facts: [
    { id: "a", topic: ["market", "breadth"], say: "A.", n: {}, source: "market", at: null },
    { id: "b", topic: ["syn46", "movers"], say: "B.", n: {}, source: "movers", at: null },
  ] };
  eq(selectFacts(two, "is SYN46 a market name?").picked[0].id, "b",
     "with lowercase in the question, SYN46 is read as a ticker and wins outright");
  eq(selectFacts(two, "IS SYN46 A MARKET NAME?").picked[0].id, "a",
     "shouted, no token is treated as a ticker, both facts match one word each, and the " +
     "tie falls to the fixed source order rather than to whichever fact was indexed first");
}

{

  const q = "what is the premium doing on PLTR";
  const blind = selectFacts(INDEX, q);
  const plainBlind = renderFactsPlain(blind.picked, q);
  ok(!/bear on what you asked/.test(plainBlind),
     "a question naming a symbol no served fact is about does NOT lead with \"these are " +
     "the published readings that bear on what you asked\" merely because a topic word " +
     "matched — that sentence attaches every figure below it to the name typed");
  ok(/None of the readings below is about PLTR\./.test(plainBlind),
     "it leads with the withholding, naming the symbol, in the open and ahead of every " +
     "reading");
  ok(/They are the session's readings on the other words in the question/.test(plainBlind),
     "and then says what the readings ARE about — the topic words that did match — rather " +
     "than leaving a reader to guess why they are there");
  ok(!/nothing (has been )?published/i.test(plainBlind) && !/this index holds/i.test(plainBlind),
     "and it claims only what it can see: not \"nothing published\" (the name may be on a " +
     "board and hold a card) and not \"this index holds no reading\" (it is handed the picked " +
     "facts, never the index) — the diagnosis belongs to a roster that can make it");

  const qc = "what is going on with SYN46";
  const covered = renderFactsPlain(selectFacts(INDEX, qc).picked, qc);
  ok(/bear on what you asked/.test(covered),
     "a symbol a served fact IS about still gets the confident lead: the sentence was not " +
     "deleted, it was made conditional on the thing it claims");
  ok(!/None of the readings below/.test(covered), "and carries no withholding");

  const topical = renderFactsPlain(selectFacts(INDEX, "premium").picked, "premium");
  ok(/bear on what you asked/.test(topical),
     "a question with no symbol in it, matched on a topic word, is answered by readings " +
     "that genuinely bear on it");

  const qm = "SYN46 versus PLTR premium";
  const mixed = renderFactsPlain(selectFacts(INDEX, qm).picked, qm);
  ok(/bear on SYN46\./.test(mixed) && /None of the readings below is about PLTR\./.test(mixed),
     "a question naming one covered and one uncovered symbol says which is which, rather " +
     "than claiming both or withholding both");

  const qd = "what about SYN99 premium";
  const digits = selectFacts(INDEX, qd);
  const plainDigits = renderFactsPlain(digits.picked, qd);
  ok(!/SYN99/.test(plainDigits) && /the name you asked about/.test(plainDigits),
     "a symbol carrying a digit is referred to as \"the name you asked about\" rather than " +
     "printed, because printing it would put a numeral on the page that no fact carries");
  ok(guardAnswer(plainDigits, digits.picked).ok,
     "and the plain reading for it passes the guard, which is the reason for the rule");

  const told = promptFor(blind.picked, q);
  ok(/COVERAGE: the question names PLTR/.test(told.user),
     "the model's user turn carries a COVERAGE line naming the uncovered symbol");
  ok(/Do not attribute any figure to it/.test(told.user),
     "and tells it not to attach a figure to that name");
  ok(/7\. If a COVERAGE line/.test(told.system),
     "and the system rules carry the matching rule, so the instruction is not only in the " +
     "turn a model may skim");
  const untold = promptFor(selectFacts(INDEX, qc).picked, qc);
  ok(!/COVERAGE:/.test(untold.user),
     "while a question whose symbol IS covered carries no coverage line — a withholding " +
     "stated where nothing is withheld is noise a model learns to ignore");

  const cov = tickerCoverage(selectFacts(INDEX, "PLTR SYN46 premium").picked,
    "PLTR SYN46 premium");
  ok(cov.miss.includes("pltr") && cov.hit.includes("syn46") && cov.wordHit === true,
     "tickerCoverage splits hit from miss and reports the topic-word match separately");
  const dig = tickerCoverage(digits.picked, qd);
  ok(dig.miss.length === 1 && dig.missSaid.length === 0,
     "and a name with a digit is in `miss` but not in `missSaid`, the printable subset");

  const pronoun = "Should I buy SYN46";
  const pc = tickerCoverage(selectFacts(INDEX, pronoun).picked, pronoun);
  ok(pc.hit.includes("syn46") && pc.miss.length === 0,
     "an uncovered I is not withheld: the covered name is the hit and `miss` is empty");
  const plainLead = renderFactsPlain(selectFacts(INDEX, pronoun).picked, pronoun);
  ok(/^These are the published readings that bear on what you asked\./.test(plainLead) &&
     !/about I\b/.test(plainLead),
     "so the plain lead is the covered lead, with no sentence about I");
  const article = "A read on PLTR";
  const ac = tickerCoverage(selectFacts(INDEX, article).picked, article);
  ok(!ac.miss.includes("a") && ac.miss.includes("pltr"),
     "an uncovered A is dropped while the uncovered name beside it stays withheld");
  const covA = tickerCoverage([{ topic: ["a"], say: "Agilent holds rank 3." }], "is A a buy");
  ok(covA.hit.includes("a") && covA.miss.length === 0,
     "a covered A is a hit — Agilent trades as A, and a fact about it is about it");
  const ford = tickerCoverage([], "what about F today");
  ok(ford.miss.length === 1 && ford.miss[0] === "f",
     "F stays withheld: the rule is the two English letters and no wider");
  const onlyI = tickerCoverage([], "Should I");
  ok(onlyI.hit.length === 0 && onlyI.miss.length === 0,
     "a question naming nothing but I names nothing");
}

{

  for (const question of ["what happened today", "SYN46", "zqx", ""]) {
    const { picked } = selectFacts(INDEX, question);
    const plain = renderFactsPlain(picked, question);
    const verdict = guardAnswer(plain, picked);
    ok(verdict.ok,
       `the deterministic answer to "${question}" passes the guard it exists to satisfy` +
       (verdict.ok ? "" : " — refused: " + verdict.rejected.join(", ")));
  }

  for (const f of INDEX.facts) {
    const verdict = guardAnswer(renderFactsPlain([f], "x"), [f]);
    ok(verdict.ok, `and one fact alone renders to an answer that passes: "${f.id}"` +
       (verdict.ok ? "" : " — refused: " + verdict.rejected.join(", ")));
  }

  const nothing = renderFactsPlain([], "what happened");
  ok(guardAnswer(nothing, []).ok,
     "even with nothing to say, the sentence that says so carries no figure and no verb " +
     "the guard would refuse");
  ok(!/error|failed|sorry/i.test(nothing),
     "and it reads as an answer rather than as a breakage: the facts were always " +
     "deterministic, so a reader who lands here has lost the phrasing and nothing else");

  ok(!/^Nothing has been published/.test(nothing),
     "the empty answer does not open by declaring the pipeline silent, which is one of " +
     "three possibilities and the only one it cannot see from here");
  for (const [silence, re] of [["pending", /published/i],
    ["unreadable", /could not be read/i], ["quiet", /measured/i]]) {
    ok(re.test(nothing),
       `it names the ${silence} silence among the three it refuses to choose between, ` +
       "so a reader is told what is unknown rather than told the wrong one of them");
  }

  const readFailed = {};
  for (const key of Object.keys(STORE)) {
    readFailed[key] = { status: "unreadable", generatedAt: STAMP, reason: "read failed" };
  }
  const broken = buildFactIndex(readFailed);
  eq(broken.facts.length, 0, "every key published and every one unreadable yields no facts");
  ok(broken.silences.unreadable.length > 10,
     "and a fault named on every surface, which is where a reader learns what happened");
  ok(!/^Nothing has been published/.test(
       renderFactsPlain(selectFacts(broken, "what happened today").picked, "what happened")),
     "so the answer served beside those faults does not tell a reader the opposite of " +
     "what they say");

  const answered = renderFactsPlain(selectFacts(INDEX, "premium").picked, "premium");
  ok(!/premium\?/.test(answered),
     "the question is never quoted back, because a reader's own figures would then ride " +
     "into an answer that is supposed to contain only published ones");
}

{

  let scanned = 0;
  for (const f of INDEX.facts) {
    const quoted = new Set();
    for (const v of Object.values(f.n)) {
      if (typeof v === "number") quoted.add(String(v));
      else if (typeof v === "string") quoted.add(v);
      else if (Array.isArray(v)) for (const x of v) quoted.add(String(x));
    }

    let stripped = f.say;
    for (const v of quoted) {
      if (typeof v === "string" && /\D/.test(v)) stripped = stripped.split(v).join(" ");
    }
    for (const lit of stripped.match(/-?\d+(?:\.\d+)?/g) || []) {
      scanned++;
      ok(quoted.has(lit) || quoted.has(String(Number(lit))),
         `every figure in a fact is pinned in n — "${lit}" in "${f.say.slice(0, 55)}"`);
    }
  }
  ok(scanned >= 30,
     `the scan inspected real numbers (${scanned}) rather than passing over empty prose`);
}

{
  const brief = INDEX.facts.filter((f) => f.source === "brief");
  ok(brief.length >= 3,
     "the three-session briefing reaches the index through shared/flows-brief.js rather " +
     "than being written a second time — two derivations of 'what moved' is how two " +
     "surfaces end up disagreeing about one session");
  ok(brief.some((f) => f.id.startsWith("brief:today/")),
     "today's section is there");
  ok(brief.some((f) => f.id.startsWith("brief:next/")),
     "and the next-session section, which is the one the forecast scan above protects");

  eq(INDEX.generatedAt, NEWEST,
     "the index is stamped with the NEWEST reading it was built from, which is a " +
     "measurement — Date.now() here would be impure and would stamp it with the " +
     "reader's clock instead of the run that produced the numbers");

  for (const f of INDEX.facts) {
    ok(Array.isArray(f.topic) && f.topic.length > 0, `every fact carries keywords: ${f.id}`);
    ok(typeof f.source === "string" && f.source, `and names the key it came from: ${f.id}`);
    ok(f.n && typeof f.n === "object" && !Array.isArray(f.n),
       `and pins its numbers in an OBJECT keyed by what each number is, so the units ` +
       `travel with the value: ${f.id}`);
  }

  ok(!INDEX.facts.some((f) => f.source === "sector:premium"),
     "the sector premium lean belongs to the briefing, which already reads that key");
  ok(byId("sector:trix/coverage"),
     "while sector momentum is this index's own — a different quantity from the premium " +
     "lean, and the two may disagree for weeks with neither being wrong");
}

{
  const { picked } = selectFacts(INDEX, "how did the market lean", { max: 4 });
  const { system, user } = promptFor(picked, "how did the market lean");

  ok(/arithmetic/i.test(system), "the system prompt forbids arithmetic in as many words");
  ok(/never write a number/i.test(system),
     "and forbids any number that is not already in the supplied facts");
  for (const word of ["PENDING", "UNREADABLE", "QUIET"]) {
    ok(system.includes(word),
       `the three silences are named in the prompt too, ${word} among them — a model that ` +
       "merged them would answer 'nothing happened' for a job that has not run");
  }
  ok(/units travel with numbers/i.test(system),
     "and units are required to travel with the numbers they belong to");

  ok(user.includes("how did the market lean"), "the question reaches the model");
  for (const f of picked) {
    ok(user.includes(f.say), `and every selected fact is handed over verbatim: ${f.id}`);
  }
  ok(!/^\s*1\./m.test(user),
     "the facts are listed UNNUMBERED: a model asked to cite 'fact 15' writes a 15 that " +
     "no payload published, and its own answer would then be refused for a numeral this " +
     "prompt handed it");
}

{

  const short = buildFactIndex({ news: { ...NEWS, requested: 100, returned: 63,
    atVendorLimit: true } });
  ok(!short.facts.some((f) => f.id === "news/ceiling"),
     "a vendor-limit flag standing beside a return well UNDER the request states no " +
     "ceiling: 63 rows came back against a request for 100, so the population is 63 " +
     "and known, and 'unknown and at least 63' is this rule running backwards");
  ok(short.facts.some((f) => f.id === "news/coverage"),
     "while the counts that were measured are still stated — a disagreement between a " +
     "flag and its arithmetic silences the claim built on it, not the surface");

  const atLimit = byId("news/ceiling");
  ok(atLimit && /feed's own limit of 100 rows/.test(atLimit.say),
     "and a response that really did fill the request keeps the ceiling sentence, " +
     "because that is the fact that separates a population we bounded from one they did");

  const cover = (extra) => buildFactIndex({ news: { ...NEWS, requested: 100, returned: 63, kept: 60, cap: 60, ...extra } })
    .facts.find((f) => f.id === "news/coverage");
  const one = cover({});
  ok(/holds 60 headlines of the 63 rows the feed returned against a request for 100, under a cap of 60 rows\./.test(one.say) && !("majorRows" in one.n),
     `one read is stated as one read (${one.say})`);
  const two = cover({ majorRead: { returned: 55 } });
  ok(/holds 60 headlines, drawn from the 63 rows its newest read returned against a request for 100 and the 55 rows of a second read of major headlines, under a cap of 60 rows\./.test(two.say),
     `two reads are stated as two, so the 60 are never said to come from the 63 alone (${two.say})`);
  eq(two.n.majorRows, 55, "and the second read's count is a number the guard knows");
  const failed = cover({ majorRead: { returned: null } });
  eq(failed.say, one.say, "a second read that failed is not counted as a read that returned nothing");

  const thinTape = buildFactIndex({ market: { ...MARKET,
    premium: { ...MARKET.premium, priced: 3, topShare: 1 } } });
  ok(!thinTape.facts.some((f) => f.id === "market/concentration"),
     "a tape that priced three names states no five-name concentration reading: the " +
     "ratio would be 1 because all three names are inside the top five, and a reader " +
     "would have read total concentration off a tape too thin to measure any");
  ok(thinTape.facts.some((f) => f.id === "market/premium"),
     "and the other readings on the same key are untouched, as they are for any absent " +
     "field — one sentence that cannot be said does not silence a surface");
  ok(byId("market/concentration"),
     "while a tape that priced 112 names keeps it, because there are five names there " +
     "to be the largest of");

  const junked = buildFactIndex({ flowalerts: { ...ALERTS, unusable: 5 } });
  const alerts = junked.facts.find((f) => f.id === "flowalerts/coverage");
  ok(/5 rows the feed sent that this page could not read/.test(alerts.say),
     "rows the feed sent that could not be shaped are named beside the count, not " +
     "folded into it: they are a fault on this page, and '2 of the 2 alerts read' " +
     "reads as a page holding everything that arrived");
  eq(alerts.n.unusableRows, 5, "and pinned like every other figure in the sentence");

  eq(byId("flowalerts/coverage").n.unusableRows, 0,
     "a read that shaped every row says so with a measured 0 rather than by leaving " +
     "the clause out — Number(null) is 0 and this one was counted");

  const dayLong = buildFactIndex({ flowalerts: { ...ALERTS, seen: 943, shed: 763, cap: 180, rows: Array.from({ length: 180 }, () => ALERTS.rows[0]), record: { date: "2026-12-21", reads: 68, union: 943, entered: 763, everEntered: 37513 } } }).facts.find((f) => f.id === "flowalerts/coverage");
  eq(dayLong.say, "The feed flagged 37,513 windows today across 68 reads. The page holds the 180 largest by premium.",
     "a record of many reads states what the feed flagged all day, never the 943 that met in its last read");
  eq([dayLong.n.flaggedToday, dayLong.n.reads, dayLong.n.keptAlerts].join(), "37513,68,180", "and pins the three figures it says");

  const uncounted = buildFactIndex({ flowalerts: { ...ALERTS, unusable: null } });
  const quietOn = uncounted.facts.find((f) => f.id === "flowalerts/coverage");
  ok(!/could not read/.test(quietOn.say),
     "while a read that carried NO count of its own says nothing about unreadable rows: " +
     "shared/flows-alerts.js publishes null there precisely so that a count nobody took " +
     "is never printed as a zero");
  ok(!Object.hasOwn(quietOn.n, "unusableRows"),
     "and pins no figure it does not have");
}

import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
{
  const ROOT = new URL("../", import.meta.url);
  const browser = await chromium.launch();
  const STAMP2 = "2026-09-04T08:10:00.000Z";
  let briefBody = null;
  let askBody = null;
  let sentBody = null;
  const SPEND = { spend: { day: "2026-09-04", calls: 7, tokensIn: 41000, tokensOut: 3100,
    allowanceNeurons: 10000, neurons: 1588, remaining: 8412 },
    cap: { neurons: 30000, calls: 2500, readShare: 0.75, readsStopAt: 22500, allowanceNeurons: 10000 } };

  const shell = (mode) => `<!doctype html><html><head>
<link rel="stylesheet" href="/assets/css/base.css"><link rel="stylesheet" href="/assets/css/flows.css">
<link rel="stylesheet" href="/assets/css/flows-ask.css"></head>
<body class="flows-body"><main class="flows-main"><p class="visually-hidden" id="askStatus" role="status"></p>
<div id="askApp"${mode ? ` data-mode="${mode}"` : ""}></div></main>
<script src="/assets/js/flows-ui.js"></script><script src="/assets/js/flows-ask.js"></script></body></html>`;

  const pages = [];
  const mount = async (mode, href) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    pages.push(page);
    page._errors = [];
    page.on("pageerror", (e) => page._errors.push(e.message));
    await page.route("**/*", async (route) => {
      const req = route.request();
      const u = new URL(req.url());
      const json = (body) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
      if (u.pathname === "/api/flows/ask") { sentBody = JSON.parse(req.postData() || "null"); return json(askBody); }
      if (u.pathname === "/api/flows/brief") return json(briefBody);
      if (u.pathname === "/api/flows/ai-usage") return json(SPEND);
      if (u.pathname.startsWith("/assets/")) {
        return route.fulfill({ contentType: (u.pathname.endsWith(".css") ? "text/css" : "text/javascript") + "; charset=utf-8",
          body: await readFile(new URL("." + u.pathname, ROOT)) });
      }
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: shell(mode) });
    });
    await page.goto(href || "https://x.test/flows/side/");
    await page.waitForFunction(() => !!document.getElementById("askQ") && !!document.querySelector("#askMeter .ak-meter"));
    return page;
  };

  const read = (page, sel) => page.evaluate((sel) => {
    const root = document.querySelector(sel);
    const out = { open: "", visible: "", marks: [], infos: [] };
    if (!root) return out;
    out.open = root.textContent;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walk.nextNode())) {
      if (n.parentElement.closest(".visually-hidden, [hidden]")) continue;
      out.visible += n.textContent + " ";
    }
    out.marks = [...root.querySelectorAll("[data-empty]")].map((x) => x.getAttribute("data-empty"));
    for (const t of root.querySelectorAll("[data-info]")) {
      t.click();
      const pop = document.getElementById("fxPop");
      out.infos.push({ fact: t.getAttribute("data-fact"), cls: String(t.getAttribute("class") || ""), text: pop ? pop.textContent : "" });
      window.FlowsUI.closeInfo();
    }
    out.info = out.infos.map((i) => i.text).join(" \n ");
    out.all = out.open + " \n " + out.info;
    return out;
  }, sel);

  const ask = async (page, payload, question) => {
    askBody = payload;
    sentBody = null;
    await page.fill("#askQ", question);
    await page.evaluate(() => document.getElementById("askForm").requestSubmit());
    await page.waitForFunction(() => !!document.querySelector("#askAnswer .ak-a"), null, { timeout: 5000 });
    return read(page, "#askAnswer");
  };

  {
    const page = await mount();
    const host = await ask(page, {
      status: "pending", question: "what changed on the short board?", answer: null,
      llm: false, facts: [], guard: null, model: null,
      note: "The briefing has not been published for this session yet, so there is " +
        "nothing measured to answer from. Nothing is claimed about the market by that.",
    }, "what changed on the short board?");

    same(host.marks, ["pending"],
       "a question asked before the session's first pipeline run is answered with the " +
       "PENDING mark and nothing else: the key has not been written, which is not the " +
       "same fact as a payload this page could not read");
    ok(/has not been published for this session yet/.test(host.all),
       "and it is the route's own sentence that is carried, because the route is where " +
       "the state was established");
    ok(!/fault on this page/.test(host.all),
       "a pipeline that has not run yet is never reported as a fault on this page — the " +
       "reader would go looking for a break in the one case where nothing is broken");
    ok(!/quoted from a payload/.test(host.all),
       "and nothing claims a reading was assembled from published facts, because on this " +
       "envelope there are none: facts is empty and answer is null");
  }

  {
    const page = await mount();
    const host = await ask(page, {
      answer: "The long board cleared 44 names.", llm: true, capped: false, facts: [],
      silences: null, why: "", model: "@cf/zai-org/glm-4.7-flash", note: null,
      guard: { ok: false, rejected: [], numerals: [], invented: false, forecast: false,
        reason: "The model returned no text, so there is nothing to check and nothing " +
          "to show." },
    }, "what cleared?");

    ok(/discarded before it reached this page/.test(host.all),
       "a guard verdict of ok:false is a refusal even when it names no token, and the " +
       "page says so: an empty `rejected` counts how many tokens were refused, and a " +
       "measured 0 is a reading rather than a verdict");
    ok(/Model refused/.test(host.visible),
       "and the refusal is marked in the open, on the provenance tag a reader sees without " +
       "opening anything");
    ok(!/came back from a language model/.test(host.all),
       "so the answer is never introduced as the model's wording over a verdict that " +
       "threw that wording away — llm:true reports only that a model was ASKED");
    ok(!/found every one of them already written/.test(host.all),
       "and the audit trail does not report a clean scan inside the answer the guard " +
       "refused, which is the same empty list read as a pass one paragraph lower");
  }

  {
    const page = await mount();
    const host = await ask(page, {
      answer: "The long board cleared 44 names.", llm: false, capped: false, facts: [],
      silences: null, why: "", model: "@cf/zai-org/glm-4.7-flash",
      guard: { ok: false, rejected: ["1200000"], numerals: ["1200000"], invented: true,
        forecast: false, reason: "The answer stated a figure that appears in none of the " +
          "facts it was given. The refused tokens are listed in `rejected`." },
      note: "The generated wording was discarded: it stated a figure that appears in " +
        "none of the measurements it was given, which means it was computed rather " +
        "than quoted. What follows is the pipeline's own wording, and every figure in " +
        "it was measured.",
    }, "what cleared?");

    ok(!/No model wrote any part of it/.test(host.all),
       "the route sets llm:false on a refusal to say whose wording is being SERVED, and " +
       "reading it as 'no model was asked' printed that denial directly above the " +
       "qualifier explaining that the model's wording had been discarded");
    ok(/what it wrote was refused before it reached this page/.test(host.all),
       "a fired guard is itself the proof a model wrote something, so that is what the " +
       "provenance says");
    ok(!/listed in `rejected`/.test(host.all),
       "and the discard sentence is the route's `note`, never guard.reason, which ends " +
       "by naming a JSON field — right for a developer and wrong for a page");
  }

  {
    const page = await mount();
    const noModel = {
      answer: "The long board cleared 44 names.", llm: false, guard: null, capped: false,
      facts: [], silences: null, why: "", model: "@cf/zai-org/glm-4.7-flash", note: null,
    };
    const spent = await ask(page, { ...noModel, llmFailure: "allowance",
      note: "The free daily allowance for the model is spent for today. It resets at " +
        "03:00 TRT (00:00 UTC). The readings below were measured by the pipeline and are unaffected.",
    }, "what cleared?");
    ok(/resets at 03:00 TRT \(00:00 UTC\)/.test(spent.all),
       "a spent allowance is reported as a spent allowance, with the reset the reader " +
       "needs in order to know when to come back");
    ok(!/did not state why/.test(spent.all),
       "and never as the unreachable-for-an-unstated-reason answer, which is a different " +
       "fact: one says come back tomorrow, the other says nobody knows");

    const unconfigured = await ask(page, { ...noModel,
      note: "No model is configured for this site, so the reading below is the " +
        "pipeline's own wording. Every figure in it was measured.",
    }, "what cleared?");
    ok(/No model is configured for this site/.test(unconfigured.all),
       "the route's own sentence is carried on the branch that carries `note` and no " +
       "cause word at all — which is the branch a site with no AI binding takes on " +
       "every question it is ever asked");
    ok(!/did not state why/.test(unconfigured.all),
       "so the most permanent no-model state this route has is never reported as an " +
       "unexplained one");

    for (const cause of ["allowance", "budget"]) {
      const bare = await ask(page, { ...noModel, llmFailure: cause }, "what cleared?");
      ok(/resets at 03:00 TRT \(00:00 UTC\)\./.test(bare.all) && !/resets at 00:00 UTC/.test(bare.all),
         "the page's own sentence for a spent " + cause + " gives the reset in Turkiye time with the UTC source in brackets");
    }

    const noCapacity = await ask(page, { ...noModel, llmFailure: "capacity" }, "what cleared?");
    ok(/no capacity for this question just now/.test(noCapacity.all),
       "and the cause word alone is enough, which is what LLM_REASONS is for: a route " +
       "that sends the code without a sentence still reaches the reader with the " +
       "distinction the brief insists on — 3040 means ask again now, 3036 means " +
       "come back tomorrow, and nothing of the allowance went on this one");
    ok(!/did not state why/.test(noCapacity.all),
       "rather than falling through to the third answer, which is reserved for a model " +
       "that was unreachable for a reason nobody can read");
  }

  {
    const page = await mount();
    const host = await ask(page, {
      answer: "A reading.", llm: false, guard: null, capped: false, silences: null,
      why: "", model: null, note: null,
      facts: [{ id: "board/long/tilt", n: { cleared: 44 }, source: "board:long", at: STAMP2 }],
    }, "what cleared?");

    ok(/1 fact was handed to the answer above/.test(host.info),
       "the count line in the answer's method disclosure states one fact was handed to the answer");
    ok(host.marks.includes("unreadable"),
       "and a fact carrying no `say` is drawn as a NAMED gap rather than as an empty " +
       "figure, because the count is confident and a blank beneath a confident count " +
       "reads as a rendering fault rather than as a payload that lost a field");
    ok(/without the sentence that states it/.test(host.info),
       "worded as the gap it is, in the figure's own disclosure — a silence that lost its " +
       "wording has always been named, and a reading is not owed less");
  }

  {
    const page = await mount();
    const host = await ask(page, {
      answer: "A reading.", llm: false, guard: null, capped: false, facts: [],
      why: "", model: null, note: null,
      silences: { quiet: [{ kind: "pending", what: "sector premium",
        say: "The sector premium key was measured and held no rows." }] },
    }, "what about the sector premium?");

    same(host.marks, ["quiet"],
       "a silence filed under `quiet` is drawn QUIET even when its own `kind` field says " +
       "pending: the publisher's filing is the publisher's answer, and trusting the " +
       "field let a measured, empty market wear the mark of a job that never ran");
    ok(/The sector premium key was measured and held no rows/.test(host.info),
       "and its sentence is one tap away on the glyph that marks it");
  }

  {
    briefBody = {
      generatedAt: STAMP2, sessionDate: "2026-09-04", warningsChecked: 9,
      today: null, yesterday: null, next: null,
      warnings: [
        { severity: "blocking", sources: ["board:long", "board:short"] },
        { severity: "critical", say: "Two surfaces disagree about the session date." },
      ],
    };
    const page = await mount();
    await page.waitForSelector(".ak-warns");
    const brief = await read(page, ".ak-warns");
    const sev = await page.evaluate(() => [...document.querySelectorAll(".ak-warn-sev")].map((n) => n.textContent));
    const marks = await page.evaluate(() => [...document.querySelectorAll(".ak-warn-mark")].map((n) => n.textContent));

    same(sev, ["blocking", "critical"],
       "a severity this page has no mark for keeps the word its publisher chose. The " +
       "lookup was a truth test over the mark table, so an unknown level was relabelled " +
       "`note` — the least severe of the three, asserted on the publisher's behalf, on " +
       "the one surface whose job is to say how much a thing matters");
    same(marks, ["!!", "?"],
       "and is marked as unknown rather than given the mark of a level it was not");
    ok(/without the sentence that states it/.test(brief.info),
       "a warning that lost its `say` is named as a gap in its own disclosure: the module " +
       "counts it as a thing to know before reading the rest, so drawing it blank told the " +
       "reader there was something to know and then showed them nothing");
    ok(/2 things to know before reading the rest/.test(brief.info),
       "while the count keeps both, because a warning that arrived is a warning that arrived");
    ok(/2/.test(await page.evaluate(() => document.querySelector('[data-metric="found"]').textContent)),
       "and the count is on the surface as a figure, not only inside the disclosure");
    briefBody = null;
  }

  {
    const page = await mount();
    const facts = [
      { id: "a", say: "The long board cleared 44 names.", n: {}, topic: [], source: "brief", at: STAMP2 },
      { id: "b", say: "The short board cleared 53 names.", n: {}, topic: [], source: "brief", at: STAMP2 },
    ];
    const plainAnswer = "These are the published readings that bear on what you asked.\n\n" +
      "- The long board cleared 44 names.\n" +
      "- The short board cleared 53 names.\n\n" +
      "Every figure above is quoted from a payload this pipeline published; none of it " +
      "was computed for this answer.";
    const host = await ask(page, {
      answer: plainAnswer, llm: false, guard: null, capped: false, facts,
      silences: null, why: "", model: null,
      note: "No model is configured for this site, so the reading below is the pipeline's " +
        "own wording. Every figure in it was measured.",
    }, "what cleared?");
    const times = (hay, needle) => hay.split(needle).length - 1;
    const chipText = host.infos.filter((i) => i.fact).map((i) => i.text).join(" \n ");
    const how = (host.infos.find((i) => /ak-how/.test(i.cls)) || { text: "" }).text;

    eq(times(host.open, "The long board cleared 44 names."), 1,
       "a fact that carries no figure is drawn as its sentence, once: a dash over the word " +
       "Reading told the reader nothing, and the answer's dashed lines are not painted beside it");
    const figured = await ask(page, {
      answer: plainAnswer, llm: false, guard: null, capped: false,
      facts: facts.map((f, i) => ({ ...f, n: { cleared: [44, 53][i] } })),
      silences: null, why: "", model: null, note: null,
    }, "what cleared?");
    eq(times(figured.open, "The long board cleared 44 names."), 0,
       "when the answer IS the fact list, no sentence is painted on the surface: the " +
       "deterministic answer's dashed lines become the figures, and the list below them used " +
       "to restate every one of them, so the page said everything it had to say twice");
    eq(times(figured.infos.filter((i) => i.fact).map((i) => i.text).join(" \n "), "The long board cleared 44 names."), 1,
       "and the sentence of a fact with a figure is one tap away on that figure");
    eq(times(chipText, "The long board cleared 44 names."), 1,
       "and each sentence is carried ONCE, in the disclosure of the figure that draws it — " +
       "never a second copy wearing the authority of evidence for the first");
    eq(times(chipText, "The short board cleared 53 names."), 1, "and so is the second");
    ok(/2 facts were handed to the answer above\. All of them come from the brief key, built /.test(how),
       "what the method disclosure keeps is the provenance, stated once with its denominator: " +
       "the key and the stamp both facts share, in one sentence rather than under each of them");
    ok(/Their sentences are the lines in the answer above; each is drawn once/.test(how),
       "and the count line says where the sentences went, so a reader is not left wondering " +
       "whether a list went missing");
    eq(times(how, "built "), 1,
       "the shared stamp is stated exactly once in the method, rather than under every one " +
       "of up to fourteen sentences that all came from the same run");
    ok(!/built /i.test(host.visible),
       "and no build stamp is painted on the surface at all");
  }

  {
    const page = await mount();
    const facts = [
      { id: "a", say: "The long board cleared 44 names.", n: {}, topic: [], source: "brief", at: STAMP2 },
      { id: "b", say: "The short board cleared 53 names.", n: {}, topic: [], source: "market", at: "2026-09-04T09:31:00.000Z" },
    ];
    const host = await ask(page, {
      answer: "The session leans long, and the short side is the wider of the two.",
      llm: true, capped: false, facts, silences: null, why: "", model: "m", note: null,
      guard: { ok: true, rejected: [], numerals: [], invented: false, forecast: false },
    }, "how does the session lean?");
    const chips = host.infos.filter((i) => i.fact);
    const how = (host.infos.find((i) => /ak-how/.test(i.cls)) || { text: "" }).text;
    eq(chips.length, 2,
       "where the answer is the model's prose the facts still carry their sentences, one " +
       "figure each: the dedupe is measured against the served text, never assumed from the " +
       "`llm` flag, which reports whether a model was ASKED and not whose wording is served");
    ok(chips.every((c) => /cleared \d+ names/.test(c.text)),
       "and each figure's disclosure holds its own sentence");
    ok(/1 of them comes from the brief key, built [^;]+; the other 1 names its own key and stamp under itself\./.test(how),
       "and where the facts do NOT share one origin the count line says so with both " +
       "numbers over the same population, rather than naming a majority as though it were " +
       "all of them — AND BOTH HALVES AGREE WITH THEIR OWN COUNT: '1 of them come ... the " +
       "other 1 name their own key' is prose a reader can see was assembled — " + how.slice(0, 240));
    ok(/Sourcemarket/.test(chips.find((c) => c.fact === "b").text.replace(/\s+/g, "")),
       "the fact from the other key names that key in its own disclosure");

    const mixed = await ask(page, {
      answer: "The session leans long.",
      llm: true, capped: false, silences: null, why: "", model: "m", note: null,
      guard: { ok: true, rejected: [], numerals: [], invented: false, forecast: false },
      facts: [
        { id: "a", say: "The long board cleared 44 names.", n: {}, topic: [], source: "brief", at: STAMP2 },
        { id: "b", say: "The session tilts long.", n: {}, topic: [], source: "brief", at: STAMP2 },
        { id: "c", say: "The short board cleared 53 names.", n: {}, topic: [], source: "market", at: "2026-09-04T09:31:00.000Z" },
      ],
    }, "how does the session lean?");
    ok(/2 of them come from the brief key, built [^;]+; the other 1 names its own key and stamp under itself\./.test(mixed.info),
       "two from one key and one from another puts a plural verb and a singular in the " +
       "same sentence, which is the case that proves the halves are agreed with their own " +
       "counts rather than with each other");
  }

  {
    const page = await mount();
    const facts = [{ id: "a", say: "The long board cleared 44 names.", n: {}, topic: [], source: "brief", at: STAMP2 }];
    const withheld = "Nothing indexed is about ZZZ, so no reading below is about it.";
    const host = await ask(page, {
      answer: "The long side is the busier of the two today.", llm: true, capped: false,
      facts, silences: null, model: "m", note: null, withheld,
      why: "Nothing indexed is about ZZZ. Picked 1 of the 1 fact that matched the words board.",
      guard: { ok: true, rejected: [], numerals: [], invented: false, forecast: false },
    }, "what about ZZZ");

    ok(/ZZZ not covered/.test(host.visible),
       "the withholding is IN THE OPEN on the model-worded branch, as a tag beside the " +
       "answer, where nothing else says it: the model's prose is about the market and a " +
       "reader takes it for an answer to the name they typed unless told otherwise");
    ok(/Nothing indexed is about ZZZ, so no reading below is about it/.test(host.info),
       "and the tag opens onto the route's own sentence");
    ok(/Nothing indexed is about ZZZ\. Picked /.test(host.info),
       "and the audit trail still holds `why` entire, because a record with a hole cut in " +
       "it is worse than a sentence read twice");

    const plain = await ask(page, {
      answer: "None of the readings below is about ZZZ. Nothing else in the question " +
        "matched a topic the published payloads carry, so these are the session's " +
        "headline readings.\n\n- The long board cleared 44 names.",
      llm: false, guard: null, capped: false, facts, silences: null, model: null,
      note: "No model is configured for this site.", withheld,
      why: "Nothing indexed is about ZZZ. Picked 1 of the 1 fact that matched the words board.",
    }, "what about ZZZ");
    ok(!/not covered/.test(plain.visible),
       "while the deterministic answer's own lead carries it, so it is not lifted a second " +
       "time — the rule is that a withholding is in the open, not that it is printed twice");
    ok(/None of the readings below is about ZZZ/.test(plain.visible),
       "and the control that keeps that assertion from passing against a page which simply " +
       "stopped saying it: the coverage claim is the answer's own visible lead");
  }

  {
    const dock = await mount("dock");
    await dock.fill("#askQ", "");
    await dock.evaluate(() => document.getElementById("askForm").requestSubmit());
    const d = await read(dock, "#askAnswer");
    ok(!/briefing (above|below)/.test(d.all),
       "the rail never points at a briefing on the page: paintBrief is skipped when docked, " +
       "so on every route this box is docked on that sentence would direct a reader to a " +
       "region that is not on the page");
    ok(!/\/flows\/ask/.test(d.all), "and it points at no page that no longer exists");

    const page = await mount();
    await page.fill("#askQ", "");
    await page.evaluate(() => document.getElementById("askForm").requestSubmit());
    const p = await read(page, "#askAnswer");
    ok(/briefing below/.test(p.all),
       "while on /flows/ask, where the briefing IS drawn below the box, the sentence says so " +
       "— the control that stops the fix from being 'delete the reference everywhere'");
  }

  {
    const page = await mount("dock");
    const first = await page.evaluate(() => {
      const app = document.getElementById("askApp");
      const walk = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walk.nextNode())) {
        if (!n.textContent.trim() || n.parentElement.closest(".visually-hidden")) continue;
        return n.parentElement.closest("button") ? n.parentElement.closest("button").className : n.parentElement.className;
      }
      return null;
    });
    ok(first && /^ak-example/.test(first),
       "the first thing a reader meets in the rail is the examples, not a paragraph: what " +
       "was there was a 335-character guarantee, which answered 'what can I ask this?' in " +
       "prose where three buttons answer it in three lines — first said was " + first);
    const app = await read(page, "#askApp");
    ok(!/live readings it keeps through the session/.test(app.open),
       "the guarantee is folded, because it is reassurance about what the box will NOT do " +
       "and nothing in it changes what a visible number means");
    ok(/live readings it keeps through the session/.test(app.info),
       "and it is folded rather than deleted: every word of it is one tap below the field it constrains");
    const said = app.info.replace(/\s+/g, " ");
    ok(/answers from what this site has already stored: the nightly payloads, with the live readings it keeps through the session laid over them/.test(said) &&
       /it also reads the dossier the site holds for that stock/.test(said) &&
       /whichever it has stored\. A stock nobody has opened may have fewer of them\. Asking places no market-data request of its own\. It performs no arithmetic/.test(said),
       "THE GUARANTEE SAYS WHAT THE BOX DOES (P1-42): the answer route lays the live keys over the brief " +
       "(briefWithLive) and a question that names a stock reads its dossier from what is stored only " +
       "(askDossierFor asks for cacheOnly), so the sentence says stored, says the dossier may be thin for a stock " +
       "nobody opened, and says asking places no market-data request, beside the arithmetic rule that holds");
    {
      const { SOURCES } = await import("../shared/flows-dossier-worker.js");
      const named = { info: "profile", profile: "profile", news: "news", analysts: "analysts",
        financials: "financials", breakdown: "financials", ownership: "holders", earnings: "earnings",
        estimates: "earnings", levels: "dark-pool levels", short: "short interest", insiders: "insider trades" };
      const unnamed = SOURCES.filter((s) => s.id !== "quote" && (!named[s.id] || !said.includes(named[s.id])));
      eq(unnamed.map((s) => s.id).join(","), "",
         "THE GUARANTEE NAMES EVERY STORED SOURCE THE DOSSIER CAN HOLD: each entry of the dossier's SOURCES table " +
         "except the live quote, which the answer path never fetches, is named in the sentence; a source added to " +
         "the table without a word here fails this line");
      ok(!/can call the market-data feed/.test(said) && !/up to [a-z]+ requests a question/.test(said) && !/already published/.test(said),
         "and it no longer says the box can call the feed, nor caps its requests, nor claims everything is already published");
    }
    ok(!/reads nothing live/i.test(said),
       "and it still does not claim the box reads nothing live: the answer route lays the live keys over the brief");
    ok(!/of 10,000/.test(app.visible) && !/of 10,000 model credits/.test(app.info),
       "THE METER IS NEVER MEASURED AGAINST THE FREE ALLOWANCE: on Workers Paid the limit the Worker enforces is the site's own " +
       "daily budget, and the 10,000 free credits only mark where billing starts");
    ok(/28,412 of 30,000 credits · the site.s daily budget/.test(app.visible.replace(/\s+/g, " ")),
       "while the meter stays OPEN, with its condition beside it, because its numbers are a " +
       "withholding about capacity rather than a reassurance — a budget you can only see " +
       "after spending from it is a receipt");
    const ex = await page.evaluate(() => [...document.querySelectorAll(".ak-example")].map((b) => b.getAttribute("title")));
    eq(ex.length, 3, "three examples are offered");
    eq(await page.evaluate(() => [...document.querySelectorAll(".ak-example")].filter((b) => b.hasAttribute("aria-label")).length), 0, "no example overrides its content with an aria-label, so the name starts with the printed words");
    for (const printed of ["Short board changes", "Where the session stands", "Before the next session"]) {
      eq(await page.getByRole("button", { name: printed }).count(), 1, "voice control can say " + printed + ": the accessible name contains the visible phrase");
    }
    ok(ex.every((b) => !/SYN|NVDA|AAPL/.test(b)),
       "and not one of them names a ticker before a payload has said which names this " +
       "session holds readings for: a symbol written into the renderer would go stale the " +
       "first session the roster changed, and it would go stale looking like an offer");
    await page.click(".ak-example >> nth=1");
    eq(await page.inputValue("#askQ"), ex[1], "pressing one fills the field with it");
    eq(await page.evaluate(() => document.getElementById("askAnswer").textContent), "",
       "and sends nothing: a button that spent a model call on one click would spend it " +
       "out of the allowance the meter beside it exists to show a reader before they decide");
  }

  {
    const page = await mount("dock", "https://x.test/flows/ticker/?t=syn046");
    const app = await read(page, "#askApp");
    ok(/Asking about SYN046 — the name on this page/.test(app.open),
       "the rail reads `?t=` off the page it is mounted on and says which name that is, " +
       "for a SIX-character name — docked on every gated route, it knew neither the route " +
       "nor the name, so a reader who opened it on one name's page and typed 'what " +
       "changed' was answered about the market");
    ok(/SYN046/.test(app.visible), "and the name is on the surface as a tag, not only in a sentence for assistive technology");
    eq(await page.inputValue("#askQ"), "",
       "and it prefills NOTHING — a field that opened already holding a symbol puts words " +
       "in a reader's question that the reader did not write");
    await page.click(".ak-onpage-go");
    eq(await page.inputValue("#askQ"), "SYN046",
       "the button inserts the symbol into the field, for a reader who wants it inside a " +
       "question of their own");

    const facts = [{ id: "a", say: "SYN046 is rank 1 of 2 on the long board.", n: {},
      topic: ["syn046"], source: "card:SYN046", at: STAMP2 }];
    const host = await ask(page, {
      answer: "SYN046 leads the long board.", llm: false, guard: null, capped: false,
      facts, silences: null, why: "", model: null, subject: "SYN046", subjectApplied: true,
      note: "No model is configured for this site.",
    }, "what changed");
    eq(sentBody.subject, "SYN046",
       "and the name travels to the route as its own field beside the question, because " +
       "whether to use it depends on whether the reader named a ticker themselves and " +
       "shared/flows-ask.js is the module that decides that");
    ok(/SYN046 added/.test(host.visible),
       "the answer marks in the open that the page's name was added, because a reader who " +
       "typed no symbol and is handed readings about one is owed where it came from");
    ok(/the name on the page this was asked from/.test(host.info),
       "and the mark opens onto the sentence that says so");
    ok(/What is new for SYN046\?/.test(await page.evaluate(() => document.getElementById("askExamples").textContent)),
       "and the examples above the field are rebuilt from the names this answer proves the " +
       "index holds readings for, rather than from a list written into the renderer");

    const looked = await ask(await mount("dock", "https://x.test/flows/ticker/?t=syn046"), {
      answer: "SYN046 leads the long board.", llm: true, guard: null, capped: false,
      facts, silences: null, why: "", model: null, subject: "SYN046", subjectApplied: false,
      tools: { by: "model", guard: null, facts: 3, ran: [{ name: "flagged", ticker: "SYN046", right: "calls", facts: 3 }, { name: "neuron", facts: 0 }],
        silences: [{ tool: "neuron", say: "The Neuron has written no live read this session yet." }] },
    }, "who is buying calls in SYN046");
    ok(/Looked up/.test(looked.visible), "AN ANSWER THE NEURON LOOKED THINGS UP FOR says so on its surface");
    ok(/Before answering, the Neuron looked up the session's flagged windows on SYN046 in calls and the Neuron's live reads, chosen by the model\. Each lookup reads what the site already stores and calls no feed\. The Neuron has written no live read this session yet\./.test(looked.info),
       "and the mark opens onto what it looked up, who chose it, that no feed was called, and what it did not find: " + looked.info.slice(0, 400));
    const plain = await ask(await mount("dock", "https://x.test/flows/ticker/?t=syn046"), {
      answer: "SYN046 leads the long board.", llm: true, guard: null, capped: false,
      facts, silences: null, why: "", model: null, subject: "SYN046", subjectApplied: false,
      tools: { by: "off", guard: null, facts: 0, ran: [], silences: [] },
    }, "what changed");
    ok(!/Looked up/.test(plain.visible), "an answer with no lookup carries no such mark");
  }

  {
    const dotted = await mount("dock", "https://x.test/flows/ticker/?t=brk.b");
    ok(/Asking about BRK\.B — the name on this page/.test((await read(dotted, "#askApp")).open),
       "a share-class symbol carrying a dot is a name, not a malformed token: readTicker() " +
       "in flows-ticker.js accepts /^[A-Z][A-Z0-9.-]{0,9}$/ and hands `?t=BRK.B` a page, " +
       "so a rail docked to that page that refuses the same string answers about the " +
       "market and says nothing about having ignored it");
    const hyphen = await mount("dock", "https://x.test/flows/ticker/?t=rds-a");
    ok(/Asking about RDS-A — the name on this page/.test((await read(hyphen, "#askApp")).open),
       "and so is one carrying a hyphen — the two punctuation marks a symbol is allowed, " +
       "and the two the first version of this bound rejected");
    const junk = await mount("dock", "https://x.test/flows/ticker/?t=not%20a%20symbol");
    ok(!/the name on this page/.test((await read(junk, "#askApp")).open),
       "while a value that is not shaped like a symbol at all draws no sentence: the bound " +
       "is widened to the route's own shape, not removed, because `?t=` is a query string " +
       "anybody can type into");
  }

  {
    briefBody = {
      generatedAt: STAMP2, sessionDate: "2026-09-04", warningsChecked: 4,
      warningsQuestions: 4, warnings: [], today: null, yesterday: null, next: null,
      facts: [
        { id: "brief/tilt", say: "The session tilts long.", n: {}, topic: [], source: "brief", at: STAMP2 },
        { id: "card:SYN46/standing", say: "SYN46 is rank 1 of 2 on the long board.",
          n: {}, topic: ["syn46"], source: "card:SYN46", at: STAMP2 },
      ],
      silences: { pending: [], unreadable: [], quiet: [] },
    };
    const page = await mount();
    await page.waitForSelector("#askBrief .ak-region");
    const ex = await page.evaluate(() => [...document.querySelectorAll(".ak-example")].map((b) => b.getAttribute("title")));
    ok(ex.some((q) => /What is new for SYN46\?/.test(q)),
       "on /flows/ask, where the briefing IS fetched, the first example names a name the " +
       "index has just proved it holds readings for — a `card:` source is a per-name " +
       "reading, so the offer is measured rather than written into the renderer");
    ok(ex.every((b) => !/SYN46/.test(b) || /new for SYN46/.test(b)),
       "and only that one: the other two stay topic questions, because two of the three " +
       "offers are about the session rather than about any name");
    briefBody = null;
  }

  {
    const page = await mount("dock", "https://x.test/flows/side/?side=long");
    ok(await page.evaluate(() => !document.querySelector(".ak-onpage")),
       "a route whose URL names no ticker draws no hint about one");
    await ask(page, { answer: "A reading.", llm: false, guard: null, capped: false,
      facts: [], silences: null, why: "", model: null, note: null }, "what changed");
    eq(sentBody.subject, null,
       "and sends none, so the selection is never handed a name nobody is looking at");
  }

  {
    const page = await mount("dock", "https://x.test/flows/waterfall/");
    ok(await page.evaluate(() => !document.querySelector("#askSel .ak-onpage")), "THE SELECTION: a page that marks none shows none");
    await page.evaluate(() => { document.body.setAttribute("data-ask-sel-label", "SYX303 calls · Jan 15"); document.body.setAttribute("data-ask-sel", "SYX303|c|2027-01-15"); });
    await page.waitForSelector("#askSel .ak-onpage");
    const shown = await read(page, "#askSel");
    ok(/SYX303 calls · Jan 15/.test(shown.visible) && /selected/.test(shown.visible), "a selection the page makes is shown in the dock as it is made: " + shown.visible);
    ok(/Selected on this page: SYX303 calls · Jan 15\. A question that points at it, such as what is this, is answered about it\./.test(shown.open), "with the sentence that says what it does");
    const host = await ask(page, { answer: "A reading.", llm: false, guard: null, capped: false, facts: [], silences: null, why: "", model: null, note: null,
      subject: "SYX303", subjectApplied: true, selected: "SYX303 calls expiring 2027-01-15" }, "what is this cluster?");
    eq(sentBody.sel, "SYX303|c|2027-01-15", "and travels with the question");
    ok(/the name of the cluster selected on the page, SYX303 calls expiring 2027-01-15/.test(host.info), "the answer says its name came from the selection");
    await page.evaluate(() => { document.body.setAttribute("data-ask-sel", "SYX303|c|2027-01-15\"><b>x</b>"); });
    await ask(page, { answer: "A reading.", llm: false, guard: null, capped: false, facts: [], silences: null, why: "", model: null, note: null }, "what is this?");
    eq(sentBody.sel, null, "a selection that is not a plain key is not sent");
    await page.evaluate(() => { document.body.removeAttribute("data-ask-sel"); document.body.removeAttribute("data-ask-sel-label"); });
    await page.waitForFunction(() => !document.querySelector("#askSel .ak-onpage"));
    ok(true, "and a cleared selection leaves the dock");
    await page.evaluate(() => { document.body.setAttribute("data-ask-sel-label", "<img src=x onerror=alert(1)>"); document.body.setAttribute("data-ask-sel", "SYX101|p|2026-12-18"); });
    await page.waitForSelector("#askSel .ak-onpage");
    ok(await page.evaluate(() => !document.querySelector("#askSel img") && /<img src=x/.test(document.getElementById("askSel").textContent)), "a label is printed as text");
    same(page._errors, [], "with no page error");
  }

  {
    const page = await mount();
    await ask(page, {
      answer: "Readings.", llm: false, guard: null, capped: false, silences: null, why: "", model: null, note: null,
      facts: [
        { id: "brief:today/alerts", say: "184 flagged windows in today's prints across 14 reads on 2026-09-22, 180 of them held on the page.",
          n: { flagged: 180, seen: 184, reads: 14 }, topic: [], source: "brief", at: STAMP2 },
        { id: "neuron:SYN7/variation", say: "SYN7 — Where hedging flow comes from (robustness 3 of 3): Next session, time alone moves dealer hedges to buy $16.02M of SYN7.",
          n: { robustness: 3, charmPerSession: -16023457 }, topic: ["syn7"], source: "card:SYN7", at: STAMP2 },
        { id: "neuron:SYN7/charm", say: "SYN7 — Charm by expiry (robustness 2 of 3): Time decay concentrates at 2026-09-25.",
          n: { robustness: 2, seen: 18, cap: 12, shed: 6 }, topic: ["syn7"], source: "card:SYN7", at: STAMP2 },
      ],
    }, "what about SYN7?");
    const by = Object.fromEntries((await page.evaluate(() => [...document.querySelectorAll("#askAnswer .ak-fact")].map((b) => [b.getAttribute("data-fact"), {
      v: b.querySelector(".ak-fact-v").textContent, tone: b.querySelector(".ak-fact-v").getAttribute("data-tone"),
      s: (b.querySelector(".ak-fact-s") || {}).textContent || "" }]))));
    eq(by["brief:today/alerts"].v, "184",
       "the alerts figure is the windows flagged on the tape, the number its own sentence leads with: `flagged` " +
       "on this fact counts the rows HELD on the page, and heading the tile with it under 'Flagged windows' " +
       "contradicted the sentence one tap below it");
    ok(/180 held/.test(by["brief:today/alerts"].s) && /14 reads/.test(by["brief:today/alerts"].s),
       "and the held count and the reads sit beside it, labelled (" + by["brief:today/alerts"].s + ")");
    eq(by["neuron:SYN7/variation"].v, "Buy $16.0M",
       "charm is dealer delta, and the hedge it forces is its negative: −$16.0M of charm is dealers BUYING " +
       "$16.0M, which is what the pipeline's own sentence says. Printing the raw −$16.0M in red under " +
       "'Hedging flow' told a reader the opposite of the sentence behind it");
    eq(by["neuron:SYN7/variation"].tone, "up", "and it wears the colour of the side it trades");
    eq(by["neuron:SYN7/charm"].v, "12 of 18",
       "a Neuron reading that publishes only its coverage is drawn as that coverage, not as whichever count " +
       "happened to be the first numeric field");
    briefBody = null;
  }

  const thrown = pages.flatMap((p) => p._errors);
  eq(thrown.length, 0, "and the renderer threw nothing across every mount above: " + thrown.join(" | "));
  await browser.close();
}

{
  const CARD = (t, over) => ({
    v: "2", ticker: t, generatedAt: STAMP, sessionDate: "2026-09-04",
    score: 59, conviction: 96, gammaFlip: null,
    regime: { label: "short", crossings: 0, flipSide: null },
    panels: {
      gamma: { status: "ok", spot: 386.4, callWall: 450.16, putWall: 293.66,
        strikes: 41, bandMin: 270.48, bandMax: 502.32 },
      pricedMove: { status: "ok", impliedMove: 0.0928123, realizedMove: 0.03681, sessions: 10,
        impliedLow: 350.54, impliedHigh: 422.26, horizonRule: "the nearest end-of-week expiry" },
      path: { status: "ok", netPremium: 20352135, persistence: 0.7948717948717948, minutes: 390 },
      volContext: { status: "ok", ivRank: { status: "ok", rankUnit: "percent 0-100, as published",
        rows: [{ date: "2026-09-03", rank1y: 52.15 }] } },
    },
    ...(over || {}),
  });
  const withPanels = (t, patch, over) => {
    const c = CARD(t, over);
    for (const [k, v] of Object.entries(patch)) c.panels[k] = { ...c.panels[k], ...v };
    return c;
  };
  const store = {
    "board:long": { generatedAt: STAMP, status: "ok",
      rows: [{ t: "SYN46", r: 1, s: 59 }, { t: "SYN47", r: 2, s: 41 }] },
    "board:short": { generatedAt: STAMP, status: "ok", rows: [{ t: "SYN90", r: 1, s: -50 }] },
    "card:SYN46": CARD("SYN46"),

    "card:SYN47": CARD("SYN47", { gammaFlip: 412.5,
      regime: { label: "long", crossings: 1, flipSide: "short_below" } }),

    "card:SYN90": withPanels("SYN90",
      { gamma: { putWall: null }, path: { persistence: 0.00003 } },
      { regime: { label: "short", crossings: null, flipSide: null } }),

    "card:ZZZ": withPanels("ZZZ",
      { volContext: { ivRank: { status: "ok", rankUnit: "fraction 0-1", rows: [{ date: "2026-09-03", rank1y: 0.52 }] } } }),

    "card:NUL": null,
    market: MARKET,
  };
  const idx = buildFactIndex(store);
  const of = (t) => idx.facts.filter((f) => f.source === "card:" + t);
  const one = (t, tail) => of(t).find((f) => f.id.endsWith("/" + tail)) || null;

  assert.deepEqual(idx.cardNames, ["SYN46", "SYN47", "SYN90", "ZZZ"],
    "names are ordered long board by rank, then short, then the cards no board holds — the " +
    "order a shed takes from the end — and a card whose read failed (null) is not a name");
  checks++;
  eq(of("SYN46").length, 5, "a full card yields five readings");
  ok(of("SYN46").every((f) => f.topic.includes("syn46")),
     "every one of them carries the ticker as a topic in the form questionTickers() emits, " +
     "so the name in a question reaches the facts about it with no change to selection");
  ok(of("SYN46").every((f) => f.at === STAMP && f.source === "card:SYN46"),
     "and each is stamped with the card's own run and sourced to the card's own key");

  const st46 = one("SYN46", "standing"), stZ = one("ZZZ", "standing");
  ok(/rank 1 of 2 on the long board/.test(st46.say) && st46.n.boardRank === 1 && st46.n.boardRows === 2,
     "a boarded name's standing names its rank WITH the side's row count, in the sentence and in n");
  ok(!/rank/.test(stZ.say) && !("boardRank" in stZ.n),
     "a name no board holds gets no rank clause rather than a rank on a board that is not there");
  ok(/agreement 96 of 100/.test(st46.say) && st46.n.convictionOf100 === 96,
     "the agreement is printed over its 100, never bare");

  const g46 = one("SYN46", "gamma"), g47 = one("SYN47", "gamma"), g90 = one("SYN90", "gamma");
  ok(/no strike-sum crossing is published \(0 crossings\)/.test(g46.say) && g46.n.crossings === 0 && !("strikeSumCrossingPx" in g46.n),
     "crossings 0 with no flip is said as the finding it is — net gamma never changed sign — " +
     "with the measured zero pinned in n and no flip price invented");
  ok(/strike-sum crossing is at 412\.5 \(short below\)/.test(g47.say) &&
     g47.n.strikeSumCrossingPx === 412.5 && g47.n.crossings === 1,
     "a legacy card's gammaFlip is quoted under its own name, the strike-sum crossing, with its side and underscores read as words");
  ok(/peaks at 450\.16 long and 293\.66 short, flow extremes and not walls/.test(g47.say) &&
     g47.n.flowPeakLongPx === 450.16 && !("callWallPx" in g47.n),
     "and a legacy card with no open-interest book calls the flow ladder's extremes flow peaks, never walls (defect 4)");
  {
    const modern = buildFactIndex({ "card:NEW": CARD("NEW", {
      gammaFlip: undefined, strikeSumCrossing: 390, zeroGamma: 381.2,
      regime: { label: "long", labelFrom: "book", labelValue: 2e6, crossings: 1, crossingSide: "long_below" },
      panels: { ...CARD("NEW").panels,
        gamma: { status: "ok", spot: 386.4, flowPeakLong: 450.16, flowPeakShort: 293.66, strikes: 41, bandMin: 270.48, bandMax: 502.32 },
        levels: { status: "ok", spot: 386.4, levels: [{ kind: "call_wall", px: 400 }, { kind: "put_wall", px: 370 }, { kind: "zero_gamma", px: 381.2 }] } },
    }) }).facts;
    const gm = modern.find((x) => x.id.endsWith("/gamma"));
    ok(gm && /^For NEW at spot 386\.4, the open-interest book's call wall is at 400 and its put wall at 370; total dealer gamma changes sign at 381\.2\./.test(gm.say) &&
       gm.n.callWallPx === 400 && gm.n.putWallPx === 370 && gm.n.zeroGammaPx === 381.2,
       `a schema-3 card's gamma fact reads the book's walls and the zero-gamma level (${gm && gm.say})`);
    ok(!/crossing|peak/.test(gm.say) && !("strikeSumCrossingPx" in gm.n) && !("flowPeakLongPx" in gm.n) &&
       !modern.some((x) => x.id.endsWith("/walls")),
       "and one fact, not two, with the true level only: the strike-sum crossing and the flow peaks stay on the card page, " +
       "because a second per-name fact pushed ten of fifty names out of the brief's byte budget");
    const noZero = buildFactIndex({ "card:NZ": CARD("NZ", {
      gammaFlip: undefined, strikeSumCrossing: 390, zeroGamma: null,
      regime: { label: "long", labelFrom: "book", labelValue: 2e6, crossings: 1, crossingSide: "long_below" },
      panels: { ...CARD("NZ").panels,
        levels: { status: "ok", spot: 386.4, levels: [{ kind: "call_wall", px: 400 }, { kind: "put_wall", px: 370 }] } },
    }) }).facts.find((x) => x.id.endsWith("/gamma"));
    ok(noZero && /put wall at 370\. The flow's strike-sum crossing is at 390 \(long below\)\./.test(noZero.say) &&
       noZero.n.strikeSumCrossingPx === 390 && !("zeroGammaPx" in noZero.n),
       `a card whose zero-gamma level did not solve quotes the crossing under its own name instead (${noZero && noZero.say})`);
  }
  ok(/^Today's gamma flow in SYN47 at spot/.test(g47.say) && !/Dealer gamma for/.test(g47.say),
     "the ladder the walls are read from is named as today's flow, not as the dealer book the label now reads");
  eq(g90, null,
     "and a card whose put wall did not build has NO gamma fact at all — a sentence with a " +
     "hole is worse than none — while its other readings survive: " +
     of("SYN90").map((f) => f.id.split("/")[1]).join(","));
  ok(of("SYN90").length === 4 && one("SYN90", "standing") && one("SYN90", "move") && one("SYN90", "flow"),
     "four of five survive the missing wall");
  {
    const src = (t, labelFrom, gamma) => buildFactIndex({ ["card:" + t]: withPanels(t, gamma ? { gamma } : {},
      { regime: { label: "short", crossings: 0, flipSide: null, ...(labelFrom ? { labelFrom } : {}) } }) }).facts;
    const said = (facts, tail) => (facts.find((x) => x.id.endsWith("/" + tail)) || {}).say || "";
    ok(/; the open-interest gamma book is short\./.test(said(src("BK1", "book"), "standing")),
       "a label read from the open-interest book says so, instead of placing a whole-book net 'at spot'");
    ok(/; today's added gamma is short\./.test(said(src("FL1", "flow"), "standing")),
       "a label that fell back to today's flow says that");
    ok(/; dealer gamma is labelled short\./.test(said(src("OLD1", null), "standing")),
       "and a card that predates the label's source claims neither");
    const inverted = said(src("INV1", "book", { callWall: 380, putWall: 395 }), "gamma");
    ok(/peaks at 380 long and 395 short/.test(inverted) &&
       !/call wall|put wall/.test(inverted),
       `a flow ladder's extremes are flow peaks on whichever side of spot they sit, and never walls (${inverted.slice(0, 120)})`);
  }
  {

    const unm = buildFactIndex({ "card:UNM": withPanels("UNM", {}, { regime: { label: "short", crossings: null, flipSide: null } }) });
    const gu = unm.facts.find((f) => f.id === "card:UNM/gamma");
    ok(gu && !/flip|crossing/.test(gu.say) && !("crossings" in gu.n) && !("strikeSumCrossingPx" in gu.n),
       "a null crossings — a ladder not measured — gets NEITHER clause: not a level, and not " +
       "'no level', which over an unmeasured ladder is the confident zero in prose");
  }

  const mv = one("SYN46", "move"), fl = one("SYN46", "flow"), fl90 = one("SYN90", "flow");
  ok(/is 0\.0928 of spot as a fraction/.test(mv.say) && mv.n.impliedMoveFraction === 0.0928 && !/0\.0928123/.test(mv.say),
     "a full-precision fraction is rounded to four decimals ONCE, and the sentence and n agree " +
     "so a model that restates 0.0928 is restating a figure it was given");
  ok(/summed to 20352135 US dollars/.test(fl.say) && fl.n.netPremiumUsd === 20352135,
     "a dollar sum is written as published — never as millions, which is arithmetic");
  ok(/persistence of 0\.00003 as a ratio/.test(fl90.say) && fl90.n.persistenceRatio === 0.00003,
     "a reading four decimals would round to 0 keeps its precision: a measured 0.00003 printed " +
     "as 0 is the confident zero with a measurement behind it");
  ok(/over \d+ sessions is .* over the same horizon\.$/.test(mv.say) && !/end-of-week|the horizon is/.test(mv.say),
     "the priced move's horizon is its sessions; the span of the feed's own figure belongs to that figure, which this sentence does not print");

  const iv46 = one("SYN46", "ivrank"), ivZ = one("ZZZ", "ivrank");
  ok(iv46 && /52\.15 percent on 2026-09-03/.test(iv46.say) && iv46.n.ivRank1yPct === 52.15,
     "an IV rank whose unit is published as a percent is quoted as one, dated");
  eq(ivZ, null,
     "and one published as a fraction is NOT quoted — a card carries two IV ranks in two units, " +
     "and this reads only the one whose unit travels with it");

  const sel = selectFacts(idx, "what is new for SYN46 calls");
  const srcs = sel.picked.map((f) => f.source);
  eq(srcs.filter((s) => s === "card:SYN46").length, 5,
     "the question that failed on the live site now selects all five of the name's readings");
  ok(!srcs.some((s) => s === "card:SYN47" || s === "card:SYN90" || s === "card:ZZZ"),
     "and none of another name's");
  const plain = renderFactsPlain(sel.picked, "what is new for SYN46 calls");
  ok(/^These are the published readings that bear on what you asked/.test(plain),
     "so the lead is the covered one — the withholding lead was correct while the index was " +
     "blind and would be a lie now");
  const g = guardAnswer(plain, sel.picked);
  ok(g.ok && g.numerals.length >= 20,
     "and the fallback built from them passes the guard it exists to satisfy, scanning " +
     g.numerals.length + " figures");
  const mk = selectFacts(idx, "how is net premium today");
  eq(mk.picked[0].source, "market",
     "a market-wide question still leads with the market fact: a card's flow fact matches the " +
     "topic word too, and on a tie the source order decides, with cards last");

  const all = idx.facts.filter((f) => f.source.startsWith("card:"));
  const shed = shedCardFacts(all, idx.cardNames, (facts) => facts.length - 12);
  assert.deepEqual(shed.namesIndexed, { of: 4, indexed: 2, shed: 2 },
    "over a budget that fits twelve facts, the two least-read names are shed WHOLE and the " +
    "count published carries its denominator");
  checks++;
  ok(shed.facts.every((f) => f.source === "card:SYN46" || f.source === "card:SYN47"),
     "the surviving facts are the top of the long board, untouched");
  ok(shed.facts.filter((f) => f.source === "card:SYN46").length === 5,
     "no fact was taken from the middle of a name that survived");
  const none = shedCardFacts(all, idx.cardNames, () => -1);
  ok(none.facts.length === all.length && none.namesIndexed.shed === 0 && none.namesIndexed.indexed === 4,
     "and under budget nothing is shed and the count says all four are indexed");

  const kindOf = (f) => String(f.id).split("/").pop();
  const perNameCount = (facts, t) => facts.filter((f) => f.source === "card:" + t).length;
  const fullCount = new Map(idx.cardNames.map((t) => [t, perNameCount(all, t)]));
  const coreOnly = all.filter((f) => CARD_CORE_FACTS.includes(kindOf(f))).length;
  const last = idx.cardNames[idx.cardNames.length - 1];
  const lastExtra = all.filter((f) => f.source === "card:" + last && !CARD_CORE_FACTS.includes(kindOf(f))).length;
  ok(lastExtra > 0, "the least-read name carries a reading beyond its core, so there is something to lean");
  const lean = shedCardFacts(all, idx.cardNames, (facts) => facts.length - (all.length - lastExtra), { lean: CARD_CORE_FACTS });
  eq(lean.namesIndexed.shed, 0, "LEAN: a small overrun leans a name instead of shedding one whole");
  eq(lean.namesIndexed.indexed, 4, "so every name stays indexed");
  assert.deepEqual(lean.leaned, [last], "and the name leaned is the last in the order, the least read"); checks++;
  ok(lean.facts.filter((f) => f.source === "card:" + last).every((f) => CARD_CORE_FACTS.includes(kindOf(f))),
     "it keeps only its core readings: " + CARD_CORE_FACTS.join(", "));
  ok(idx.cardNames.slice(0, -1).every((t) => perNameCount(lean.facts, t) === fullCount.get(t)),
     "and every stronger name keeps all of its readings");
  eq(lean.namesIndexed.lean, 1, "the published count carries how many names were leaned");
  const deep = shedCardFacts(all, idx.cardNames, (facts) => facts.length - coreOnly, { lean: CARD_CORE_FACTS });
  ok(deep.namesIndexed.shed === 0 && deep.leaned.length === 4 && deep.facts.length === coreOnly,
     "a budget that fits only the core readings leans every name, weakest first, and still sheds none");
  const tight = shedCardFacts(all, idx.cardNames, (facts) => facts.length - 3, { lean: CARD_CORE_FACTS });
  ok(tight.namesIndexed.shed > 0 && tight.namesIndexed.indexed + tight.namesIndexed.shed === 4 &&
     tight.leaned.every((t) => idx.cardNames.indexOf(t) < tight.namesIndexed.indexed),
     "only when the core readings of every name cannot fit does the shed drop names whole, and the lean list never names a shed name");
  const plainShed = shedCardFacts(all, idx.cardNames, (facts) => facts.length - 12);
  ok(!Object.hasOwn(plainShed.namesIndexed, "lean"), "without the lean option the shed is unchanged");

  {
    const wide = { note: "\u2014 \u00b7 \u2265 ".repeat(40) };
    const text = JSON.stringify({ ...wide, facts: [] });
    eq(briefBytes({ ...wide, facts: [] }), Buffer.byteLength(text, "utf8"), "THE BRIEF IS MEASURED IN BYTES, the unit of the ingest cap");
    ok(briefBytes({ ...wide, facts: [] }) > text.length + 150, "which a dash, a middle dot and a comparison sign make larger than the count of characters");
    eq(briefOver(wide, [], text.length + 10), Buffer.byteLength(text, "utf8") - text.length - 10, "so a brief that fits by characters can still be over by bytes, and the shed sees it");
    ok(briefOver(wide, [], text.length + 10) > 0 && briefOver({ a: 1 }, []) < 0, "over is positive past the budget and negative under it");
    ok(BRIEF_BYTE_BUDGET === 120 * 1024 && BRIEF_BYTE_BUDGET <= FLOWS_MAX_PAYLOAD_BYTES - 8 * 1024, "the budget leaves eight kibibytes under the door's cap for the stamps added after the shed");
    const byChars = await loadMutated("shared/flows-ask.js", [["BRIEF_ENCODER.encode(JSON.stringify(payload)).length", "JSON.stringify(payload).length"]]);
    ok(byChars.briefOver(wide, [], text.length + 10) <= 0, "PLANTED WRONG BUILD FAILS: counted in characters, the same brief reads as inside its budget");
  }

  let scanned = 0;
  for (const f of all) {
    const quoted = new Set();
    for (const v of Object.values(f.n)) {
      if (typeof v === "number") quoted.add(String(v));
      else if (typeof v === "string") quoted.add(v);
    }
    let stripped = f.say;
    for (const v of quoted) if (/\D/.test(v)) stripped = stripped.split(v).join(" ");
    for (const lit of stripped.match(/-?\d+(?:\.\d+)?/g) || []) {
      scanned++;
      ok(quoted.has(lit) || quoted.has(String(Number(lit))),
         `every figure in a per-name fact is pinned in n — "${lit}" in "${f.say.slice(0, 60)}"`);
    }
  }
  ok(scanned >= 30, `the per-name scan inspected real numbers (${scanned})`);
}

{
  const CARD = (t, over) => ({
    v: "2", ticker: t, generatedAt: STAMP, sessionDate: "2026-09-04",
    score: 59, conviction: 96, gammaFlip: null,
    regime: { label: "short", crossings: 0, flipSide: null },
    panels: {
      gamma: { status: "ok", spot: 386.4, callWall: 450.16, putWall: 293.66,
        strikes: 41, bandMin: 270.48, bandMax: 502.32 },
      pricedMove: { status: "ok", impliedMove: 0.0928123, realizedMove: 0.03681, sessions: 10,
        impliedLow: 350.54, impliedHigh: 422.26, horizonRule: "the nearest end-of-week expiry" },
      path: { status: "ok", netPremium: 20352135, persistence: 0.7948717948717948, minutes: 390 },
      volContext: { status: "ok", ivRank: { status: "ok", rankUnit: "percent 0-100, as published",
        rows: [{ date: "2026-09-03", rank1y: 52.15 }] } },
    },
    ...(over || {}),
  });
  const store = {
    "board:long": { generatedAt: STAMP, status: "ok",
      rows: [{ t: "SYN46", r: 1, s: 59 }, { t: "SYN47", r: 2, s: 41 }] },
    "board:short": { generatedAt: STAMP, status: "ok", rows: [{ t: "SYN90", r: 1, s: -50 }] },

    "card:SYN46": CARD("SYN46"),
    "card:SYN47": CARD("SYN47", { regime: { label: "long", crossings: 1, flipSide: "short_below" }, gammaFlip: 412.5 }),
    "card:SYN90": CARD("SYN90"),
    market: MARKET,
  };
  const idx = buildFactIndex(store);
  const standing = idx.facts.find((f) => f.id === "card:SYN46/standing");
  ok(standing && standing.n.regime === "short" && standing.n.side === "long",
     "the fixture holds the leak's shape: regime 'short' and side 'long' are both pinned in n");
  ok(standing.topic.includes("syn46"),
     "the pinned ticker is a topic — a name begins with a capital, and the rule admits it");
  ok(!standing.topic.includes("short") && !standing.topic.includes("long"),
     "while the pinned regime and side are NOT topics: a word that describes a reading is " +
     "not a name the reading is about, and it begins with a lowercase letter");

  const shortBoard = selectFacts(idx, "which names are on the short board");
  ok(shortBoard.picked.length > 0 && shortBoard.picked[0].topic.includes("short"),
     "'which names are on the short board' leads with a fact whose topic carries the " +
     "board's route name — the briefing's bearish leader, given 'short' as a synonym");
  ok(!shortBoard.picked.some((f) => f.source === "card:SYN46" || f.source === "card:SYN47"),
     "and serves no long-board name's card fact on the word 'short'");

  const flood = { facts: [
    ...[1, 2].map((k) => ({ id: "market/g" + k, topic: ["gamma", "dealer"], say: "M.", n: {}, source: "market", at: null })),
    ...["A1", "A2", "A3", "A4", "A5", "A6", "A1"].map((t, k) => ({ id: "card:" + t + "/gamma" + k,
      topic: [t.toLowerCase(), "gamma", "dealer"], say: "C.", n: { ticker: t }, source: "card:" + t, at: null })),
  ] };
  const gam = selectFacts(flood, "where is dealer gamma");
  eq(gam.picked.length, 6, "two market-wide facts and four per-name ones are served — not nine");
  ok(gam.picked[0].source === "market" && gam.picked[1].source === "market",
     "the market-wide readings come first, ahead of every per-name copy of the same word");
  const names = gam.picked.slice(2).map((f) => f.source);
  same(names, ["card:A1", "card:A2", "card:A3", "card:A4"],
     "then four names in the index's own order, one fact each — A1's second fact is not served");
  eq(gam.capped, false, "and the flood rule is not the cap: nothing here was cut by max");
  ok(/2 of the 2 facts that matched the words dealer, gamma and 4 per-name readings on the words dealer, gamma, one each from 4 of the 6 names that carry one/.test(gam.why),
     "and the sentence counts both populations by name, so the two names left out are " +
     "in the open — " + gam.why);
  const named = selectFacts(flood, "A5 gamma");
  ok(named.picked[0].source === "card:A5",
     "while a name that is TYPED is not a word-only match: A5's fact leads on the name");

  const pair = { facts: [] };
  for (let k = 0; k < 10; k++) {
    pair.facts.push({ id: "a" + k, topic: ["aaa"], say: "A.", n: {}, source: "movers", at: null });
  }
  for (let k = 0; k < 10; k++) {
    pair.facts.push({ id: "b" + k, topic: ["bbb"], say: "B.", n: {}, source: "movers", at: null });
  }
  const dealt = selectFacts(pair, "compare AAA and BBB");
  eq(dealt.picked.filter((f) => f.topic.includes("aaa")).length, 7, "seven facts about the first name");
  eq(dealt.picked.filter((f) => f.topic.includes("bbb")).length, 7, "and seven about the second — dealt, not ranked");
  ok(dealt.picked[0].topic.includes("aaa") && dealt.picked[1].topic.includes("bbb"),
     "alternating from the first fact, so a short cap still holds both names");
  ok(/7 of the 10 facts about AAA and 7 of the 10 facts about BBB, cut at the cap of 14\./.test(dealt.why),
     "and the sentence names both — " + dealt.why);

  const miss = selectFacts(idx, "what is new for XYZ calls");
  ok(/^Nothing indexed is about XYZ\. Picked /.test(miss.why),
     "a typed name with no fact opens the sentence, before the counts — " + miss.why);

  ok(/^Nothing indexed is about XYZ, so no reading below is about it\.$/.test(miss.withheld),
     "the withholding travels as its own field, whole, and claims only what this module " +
     "can see — the index, which is what it holds — " + miss.withheld);
  ok(!/Picked /.test(miss.withheld),
     "and it carries none of the accounting, which is the half that folds");
  eq(selectFacts(idx, "what is new for SYN46 calls").withheld, null,
     "a question whose every name is covered withholds nothing and says so with null " +
     "rather than with an empty string: there is no sentence here, not a sentence with no " +
     "words in it");
  const nothingMatched = selectFacts(idx, "zqx qqq");
  ok(/Nothing in the question matched a ticker or a topic word in the index/
     .test(nothingMatched.withheld) &&
     /rather than an answer to what was asked/.test(nothingMatched.withheld),
     "and the other withholding this module makes — nothing matched at all, so what is " +
     "served is the session's headline readings — says in the open that it is not an " +
     "answer to the question, which is the whole of what a reader needs to know about it");

  ok(!miss.why.includes(miss.withheld),
     "the withholding is not a substring of the audit trail it duplicates: `why` says " +
     "\"Nothing indexed is about XYZ. Picked …\" and the field says \"Nothing indexed is " +
     "about XYZ, so no reading below is about it.\" — two sentences for two places, and " +
     "neither found inside the other — why: " + miss.why + " | withheld: " + miss.withheld);
  ok(!nothingMatched.why.includes(nothingMatched.withheld),
     "and the same on the branch where nothing matched at all, where `why` counts what was " +
     "served out of what exists and the field says these are headline readings rather than " +
     "an answer — why: " + nothingMatched.why + " | withheld: " + nothingMatched.withheld);

  const onPage = selectFacts(idx, "what is new for calls", { subject: { tickers: ["SYN46"] } });
  eq(onPage.subjectApplied, true, "with no name typed, the page's name is applied");
  ok(onPage.picked[0].topic.includes("syn46") &&
     onPage.picked.filter((f) => f.source === "card:SYN46").length >= 4,
     "and the facts about the page's name lead the answer to a question that typed none — " +
     "the briefing's own sentence about it first, then its card");
  ok(/facts about SYN46, the name on this page and 1 of the 1 fact that matched the words calls/.test(onPage.why),
     "and the sentence says the name came from the page — " + onPage.why);
  const typedOver = selectFacts(idx, "what about SYN47", { subject: { tickers: ["SYN46"] } });
  eq(typedOver.subjectApplied, false, "a typed name overrides the page outright");
  ok(!typedOver.picked.some((f) => f.source === "card:SYN46"),
     "so nothing about the page's name is served on a question about another");
  const plainOnPage = renderFactsPlain(onPage.picked, "what is new for calls");
  eq(guardAnswer(plainOnPage, onPage.picked).ok, true,
     "and the fallback answer over a subject-led pick passes the guard — the subject " +
     "changes which facts are picked, never what a fact says");
  const junkSubject = selectFacts(idx, "what is new for calls", { subject: { tickers: ["nvda", 7, "syn-46", "BAD SYMBOL"] } });
  ok(junkSubject.subjectApplied === true && !/undefined/.test(junkSubject.why),
     "a malformed subject is filtered, never thrown on and never printed");

  same(Object.keys(buildFactIndex({}).silences), [...SILENCE_KINDS],
     "the index files four kinds of silence, in the stylesheet's order");
  ok(SILENCE_KINDS.includes("unavailable"), "and unavailable is the fourth");
  const box = emptySilences();
  fileSilence(box, "unavailable", "the IV rank", "It spoke, and this field was not in it.", "card:SYN46", null);
  eq(box.unavailable.length, 1, "an unavailable silence lands in its own list");
  assert.throws(() => fileSilence(box, "bogus", "x", "y", "z", null), /unknown silence kind: bogus/,
    "and a kind this product has not named throws rather than vanishing");
  checks++;

  ok(INDEX.facts.some((f) => f.source === "brief" && f.lead && Array.isArray(f.lead.keys) && f.lead.keys.length > 0),
     "a briefing fact that names which figure leads its sentence keeps that spec in the index");
  ok(INDEX.facts.every((f) => f.source !== "brief" ? f.lead === undefined : true),
     "and no other surface invents one");

  const told = promptFor(onPage.picked, "what is new for calls").system;
  ok(/3\. FOUR KINDS OF SILENCE ARE FOUR DIFFERENT FACTS/.test(told) && /UNAVAILABLE means/.test(told),
     "rule 3 names four silences, unavailable among them");
}

{
  const index = { ...INDEX, sessionDate: "2026-09-04" };
  const before = index.facts.filter((f) => f.source === "flowalerts");
  ok(before.length >= 1, "the nightly index carries at least one flow-alert fact to replace");
  const fresh = {
    ...ALERTS, readAt: "2026-09-04T18:00:00.000Z", refreshed: "intraday",
    rows: [{ t: "SYN35" }, { t: "SYN23" }, { t: "SYN99" }, { t: "SYN12" }], seen: 4,
  };
  const next = refreshIntradayFacts(index, { flowalerts: fresh });
  const after = next.facts.filter((f) => f.source === "flowalerts");
  eq(next.replaced.flowalerts, after.length, "the count replaced is the count now present");
  ok(after.some((f) => /holds 4 of the 4 alerts/.test(f.say)),
     "the flow-alert fact now quotes the intraday count, not last night's");
  ok(after.every((f) => f.at === "2026-09-04T18:00:00.000Z"),
     "and is stamped with the READ, not the nightly build — readAt is what the cron writes");
  eq(next.refreshedAt, "2026-09-04T18:00:00.000Z", "the index records when it was refreshed");
  eq(next.facts.length - index.facts.length, after.length - before.length,
     "nothing else entered or left the index");
  eq(next.facts.findIndex((f) => f.source === "flowalerts"),
     index.facts.findIndex((f) => f.source === "flowalerts"),
     "the rebuilt facts sit where the old ones sat, so selection order is unchanged");
  same(index.facts.filter((f) => !INTRADAY_SOURCES.includes(f.source)).map((f) => f.id),
       next.facts.filter((f) => !INTRADAY_SOURCES.includes(f.source)).map((f) => f.id),
       "every fact from a nightly surface is untouched, id for id");
  eq(INDEX.facts.filter((f) => f.source === "flowalerts")[0].say, before[0].say,
     "and the input index was not mutated");

  const quiet = refreshIntradayFacts(index, { flowalerts: { status: "quiet", rows: [] } });
  same(quiet.facts.map((f) => f.id), index.facts.map((f) => f.id),
       "a quiet read replaces nothing — the same rule the cron applies to the feed itself");
  const pendingOnly = refreshIntradayFacts(index, { pulse: { status: "pending" } });
  same(pendingOnly.facts.map((f) => f.id), index.facts.map((f) => f.id),
       "a pending feed replaces nothing either");
  eq(refreshIntradayFacts(index, {}).refreshedAt, null,
     "with nothing to read from, no refresh stamp is invented");

  const briefAlerts = (x) => x.facts.find((f) => f.id === "brief:today/alerts");
  ok(/^2 flagged windows in today's prints, read 2026-09-04 11:33 TRT\.$/.test(briefAlerts(index).say),
     "the nightly index carries the brief's own count of the alert feed");
  eq(briefAlerts(next).say, "4 flagged windows in today's prints, read 2026-09-04 21:00 TRT.",
     "AND THE REFRESH REBUILDS IT from the feed it just wrote. Production served '60 flagged windows " +
     "on the tape, read 17:20' beside 'holds 180 of the 226 alerts read' at 20:15, because only facts " +
     "whose source is the feed were replaced and this one's source is the brief");
  eq(briefAlerts(next).at, "2026-09-04T18:00:00.000Z", "stamped with the read it quotes");
  eq(next.facts.findIndex((f) => f.id === "brief:today/alerts"), index.facts.findIndex((f) => f.id === "brief:today/alerts"),
     "in the slot it held, so selection order is unchanged");
  eq(next.replaced.brief, 1, "and the rebuilt brief fact is counted, so the cron writes the index back");
  eq(quiet.facts.find((f) => f.id === "brief:today/alerts").say, briefAlerts(index).say,
     "a quiet read leaves the brief's count alone, the same rule as the feed's own facts");

  const withToday = { ...index, today: buildBrief(briefStoreFrom(STORE)).today };
  const told = refreshIntradayFacts(withToday, { flowalerts: fresh });
  eq(told.today.facts.find((f) => f.id === "alerts").say, briefAlerts(next).say,
     "the Where-the-session-stands list the ask page draws from brief.today says the same sentence");
  eq(withToday.today.facts.find((f) => f.id === "alerts").say, briefAlerts(index).say,
     "without mutating the stored brief it was handed");

  const intraday = refreshIntradayFacts(index, { flowalerts: { ...fresh,
    vendorLimit: null, vendorTruncated: null, readLimit: 60, readTruncated: true } });
  ok(!intraday.facts.some((f) => f.id === "flowalerts/ceiling"),
     "the vendor-ceiling fact is gone once the merge stops carrying the nightly read's vendorTruncated");
  const ceiling = intraday.facts.find((f) => f.id === "flowalerts/read-ceiling");
  ok(ceiling && /this site's own cap of 60 rows per read/.test(ceiling.say) && !/feed's maximum/.test(ceiling.say),
     "an intraday read that came back full names THIS SITE's 60-row cap, never 'the feed's maximum of " +
     "200 rows' the nightly read measured and the intraday merge used to carry forward");
  eq(ceiling.n.readLimitRows, 60, "with the cap pinned for the guard");
  ok(!refreshIntradayFacts(index, { flowalerts: { ...fresh, vendorLimit: null, vendorTruncated: null,
    readLimit: 60, readTruncated: false } }).facts.some((f) => /^flowalerts\/(read-)?ceiling$/.test(f.id)),
     "and a read that fitted under it states no ceiling");
}

{
  const idx = { sessionDate: "2026-09-10", generatedAt: "2026-09-10T22:00:00Z", facts: [] };
  const current = briefAge(idx, new Date("2026-09-11T14:00:00Z"));
  eq(current.stale, false, "on the next day inside the session, the prior close is current");
  eq(current.expected, "2026-09-10", "and the expected session is the one the index has");
  const late = briefAge(idx, new Date("2026-09-12T15:00:00Z"));
  eq(late.stale, true, "a day later, with 2026-09-11 closed and unpublished, it is stale");
  eq(late.expected, "2026-09-11", "and the sentence names the session that is missing");
  ok(/2026-09-10/.test(late.say) && /2026-09-11/.test(late.say),
     "both dates are in the reader's sentence");
  eq(briefAge({ facts: [] }, new Date()).stale, false,
     "an index with no session date cannot be called stale — nothing to compare");
  eq(briefAge(idx).expected, null, "and with no clock there is no expectation");

  const { user } = promptFor(INDEX.facts.slice(0, 2), "what happened", late);
  ok(/session of 2026-09-10/.test(user), "the prompt tells the model which session the facts are");
  ok(/STALE:/.test(user) && /2026-09-11 has not been published/.test(user),
     "and, when stale, says which session is missing in the same words the reader sees");
  const { user: fresh } = promptFor(INDEX.facts.slice(0, 2), "what happened",
    { ...current, refreshedAt: "2026-09-11T13:45:00Z" });
  ok(/re-read at 2026-09-11T13:45:00Z/.test(fresh) && !/STALE/.test(fresh),
     "a current index says when its intraday readings were re-read and carries no stale line");
  const { user: bare } = promptFor(INDEX.facts.slice(0, 2), "what happened");
  ok(/describe one trading session/.test(bare),
     "with no meta at all the header still opens the facts, dated only as 'one session'");
  ok(/session of 2026-09-10/.test(promptForSummary(INDEX.facts.slice(0, 3), late).user),
     "the summary lane is dated the same way");
}

{
  const nightly = { ...INDEX, sessionDate: "2026-09-04", generatedAt: "2026-09-04T22:00:00Z" };
  const alertRead = (at) => ({ ...ALERTS, readAt: at, refreshed: "intraday",
    rows: [{ t: "SYN35" }, { t: "SYN23" }, { t: "SYN99" }, { t: "SYN12" }], seen: 4 });
  const monday = refreshIntradayFacts(nightly, { flowalerts: alertRead("2026-09-08T14:45:00.000Z") });
  const age = briefAge(monday, new Date("2026-09-08T14:50:00Z"));
  eq(age.stale, false, "a Friday briefing read on Monday morning before the close is still the current nightly");
  eq(age.liveSession, "2026-09-08", "but the alert feed re-read on Monday belongs to Monday's session");
  const { user } = promptFor(monday.facts, "where does the session stand", age);
  ok(/two trading sessions/.test(user) && /briefing facts describe the session of 2026-09-04/.test(user) &&
     /describe the session of 2026-09-08/.test(user),
     "THE HEADER SAYS THE FACTS SPAN TWO SESSIONS and which is which: the Ask answer mixed Monday's live flagged " +
     "windows with Friday's board leaders as one 'session' because the header dated everything to the briefing");
  ok(/name that session in the same sentence/.test(user), "and requires the answer to name the briefing's session whenever it uses one of its facts");
  const lines = user.split("\n").filter((l) => l.startsWith("- "));
  const boardLines = lines.filter((l) => /scored|board/i.test(l) && !/flagged windows|alerts read/.test(l));
  ok(boardLines.length > 0 && boardLines.every((l) => l.startsWith("- [session 2026-09-04] ")),
     "every board fact is tagged with Friday's session: " + boardLines.slice(0, 2).join(" | "));
  const liveLines = lines.filter((l) => /holds 4 of the 4 alerts|4 flagged windows/.test(l));
  ok(liveLines.length >= 1 && liveLines.every((l) => l.startsWith("- [session 2026-09-08] ")),
     "and the re-read alert facts with Monday's: " + liveLines.join(" | "));
  ok(lines.every((l) => /^- \[session 2026-09-0[48]\] /.test(l)), "no fact goes untagged when two sessions are mixed");
  const summaryLines = promptForSummary(monday.facts, age).user.split("\n").filter((l) => l.startsWith("- "));
  ok(summaryLines.length > 0 && summaryLines.every((l) => /^- \[session 2026-09-0[48]\] /.test(l)) && /two trading sessions/.test(promptForSummary(monday.facts, age).user),
     "the board summary's prompt carries the same header and tags, so neither lane claims tags it does not print");
  eq(monday.facts.filter((f) => factSession(f, age) === "2026-09-08").every((f) => INTRADAY_SOURCES.includes(f.source) || f.id.startsWith("brief:today/")), true,
     "only a re-read live source is ever dated to the later session");
  const sameDay = refreshIntradayFacts(nightly, { flowalerts: alertRead("2026-09-04T18:00:00.000Z") });
  const sameAge = briefAge(sameDay, new Date("2026-09-04T18:05:00Z"));
  eq(sameAge.liveSession, null, "a re-read inside the briefing's own session is one session");
  const one = promptFor(sameDay.facts, "where does the session stand", sameAge).user;
  ok(!/\[session /.test(one) && /These facts describe the trading session of 2026-09-04/.test(one),
     "so nothing is tagged and the header is unchanged");
}

console.log(`✓ flows-ask: ${checks} assertions — an index whose every figure is quoted from a ` +
  `published payload, three silences that stay three from the store all the way into the ` +
  `answer, deterministic selection that caps truthfully and never returns nothing while it ` +
  `holds something, a guard that refuses an invented figure and a claim about the future, ` +
  `and a fallback answer that passes the guard it exists to satisfy, whose lead is now a ` +
  `claim about coverage — a name asked about that no served fact is about is withheld in ` +
  `the open, named where the guard allows it and referred to where it does not, and the ` +
  `model is told the same withholding so a market-wide figure cannot be attached to it; ` +
  `plus five per-name readings from every card, in which a measured zero crossings, a ` +
  `measured flip level and an unmeasured ladder are three sentences, a fraction is rounded ` +
  `once and never to zero, an IV rank is quoted only in the unit it publishes, and the shed ` +
  `that keeps the key under the ingest cap drops whole names from the least-read end and ` +
  `counts what it kept against what it was handed; and a selection whose topics are names ` +
  `and never the words that describe a reading, that serves the market-wide reading before ` +
  `four names' copies of it, deals two names evenly, reads the page's own name below a ` +
  `typed one, and says in one sentence every name it found and every name it did not; ` +
  `and a renderer that prints each selected sentence once rather than as an answer and ` +
  `again as evidence for itself, states the key and the stamp its facts share once with ` +
  `their denominator instead of under every one of them, lifts a withholding out of the ` +
  `method disclosure on the branch where nothing else carries it, words the two sentences ` +
  `about the briefing for the mount they are drawn on, opens the docked rail onto three ` +
  `examples built from names a payload named rather than onto a folded guarantee, and ` +
  `reads the name of the page it is docked to off that page's own URL`);

{
  const FACTS = [
    { id: "a", say: "NVDA net gamma is +847,213 contracts for the 2026-09-11 session." },
    { id: "b", say: "SPY put/call ratio is 0.72, against a 20-day average of 0.91." },
    { id: "c", say: "The dark-pool surface was quiet: it was measured and holds nothing." },
  ];

  ok(/question/i.test(renderFactsPlain([], "")),
     "renderFactsPlain with no question still talks about the question, which is why " +
     "the summary lane needs its own fallback rather than an empty string");
  ok(!/question/i.test(renderSummaryPlain([])),
     "and renderSummaryPlain names no question, because none was asked");
  ok(!/Question:/.test(promptForSummary(FACTS).user),
     "promptForSummary emits no empty `Question:` line for a model to answer");
  ok(promptForSummary(FACTS).user.includes("+847,213"),
     "and it hands the model the facts verbatim, which is what the guard checks against");

  for (const [label, picked] of [["with nothing in hand", []], ["with facts in hand", FACTS]]) {
    const verdict = guardAnswer(renderSummaryPlain(picked), picked, { smallIntegers: false });
    ok(verdict.ok, `the plain summary ${label} passes the guard the model's wording must ` +
       `pass (refused: ${verdict.rejected.join(", ")})`);
  }

  const spelled = guardAnswer("Three of the surfaces answered this session.", FACTS,
                              { smallIntegers: false });
  ok(!spelled.ok && spelled.rejected.includes("three"),
     "a count spelled in words is refused when no fact supports it, exactly as the same " +
     "count in digits would be");
  ok(spelled.invented === true,
     "and it is reported as an invented figure rather than as a claim about the future");

  const digitBacked = guardAnswer("The ratio is 0.72 against a 20-day average.", FACTS,
                                  { smallIntegers: false });
  ok(digitBacked.ok, "a figure quoted from a fact still passes");

  const wordFromDigits = guardAnswer("The average covers twenty days.", FACTS,
                                     { smallIntegers: false });
  ok(wordFromDigits.ok,
     "and a fact written in digits licenses the same number written in words — `20` in a " +
     "fact and `twenty` in the prose are one claim, and refusing that would be pedantry " +
     "rather than honesty");

  ok(guardAnswer("The one reading that matters is NVDA's.", FACTS, { smallIntegers: false }).ok,
     "`one` is not scanned, because it is a pronoun at least as often as it is a count");

  ok(guardAnswer("There are 3 surfaces.", FACTS).ok,
     "the default whitelist lets a bare small integer through");
  ok(!guardAnswer("There are 3 surfaces.", FACTS, { smallIntegers: false }).ok,
     "and the summary lane turns it off, because an unsupported small count in a summary " +
     "reads as authoritative");

  eq(summaryFingerprint(FACTS), summaryFingerprint(FACTS.slice()),
     "the same facts fingerprint the same, so a firing that changed nothing spends nothing");
  ok(summaryFingerprint(FACTS) !== summaryFingerprint(FACTS.slice(0, 2)),
     "a fact dropping out moves it");
  ok(summaryFingerprint(FACTS) !== summaryFingerprint(
       [FACTS[0], { id: "b", say: "SPY put/call ratio is 0.73, against a 20-day average of 0.91." }, FACTS[2]]),
     "and so does a figure changing inside one, which is the case the clock would miss");
  ok(summaryFingerprint([]) !== summaryFingerprint(FACTS),
     "an empty session is not the same fingerprint as a full one");

  ok(summaryFingerprint(FACTS) !== summaryFingerprint([FACTS[2], FACTS[1], FACTS[0]]),
     "and re-ordering the same facts is a different prompt, so it is a different fingerprint");

  const one = promptForSummary(FACTS, {}, { subject: "NVDA" });
  ok(/ONE name, NVDA,/.test(one.system) && /about NVDA only/.test(one.system),
     "a subject narrows the summary prompt to one name, named in the system rules");
  ok(/two or three plain sentences/.test(one.system) && !/three or four/.test(one.system),
     "and asks for two or three sentences rather than the board's three or four");
  ok(/Facts measured for NVDA this session:/.test(one.user),
     "the facts header names the subject");
  eq(promptForSummary(FACTS, {}, { subject: "nvda" }).system, promptForSummary(FACTS, {}).system,
     "a subject that is not a ticker is ignored rather than trusted");
  eq(promptForSummary(FACTS, {}, {}).user, promptForSummary(FACTS, {}).user,
     "and no subject leaves the board prompt byte-identical");

  const thin = {
    ticker: "THN", status: "ok", depth: "cross-section", sessionDate: "2026-09-04",
    generatedAt: STAMP, score: 12, conviction: 40, regime: { label: "long gamma" }, panels: {},
  };
  eq(cardFacts({ "card:THN": thin }).facts.length, 0,
     "the board index still skips a cross-section card by default");
  const thinFacts = cardFacts({ "card:THN": thin }, { includeThin: true }).facts;
  ok(thinFacts.length === 1 && /THN scored 12/.test(thinFacts[0].say),
     "and the per-name lane reads it when asked to, because a thin card is still that name's card");
}

{
  ok(summaryFingerprint([{ say: "ab" }, { say: "c" }]) !== summaryFingerprint([{ say: "a" }, { say: "bc" }]),
     "the boundary between two facts is part of the fingerprint, so moving a word across it is a change");
  ok(summaryFingerprint([{ say: "net −1.2" }]) !== summaryFingerprint([{ say: "net -1.2" }]),
     "and the fingerprint reads UTF-8 bytes, so the minus sign U+2212 and a hyphen are two different facts");
  const SAID = [{ say: "net −1.2 bn across 55 names" }, { say: "IV rank 52.15" }, { say: "call wall 450.16" }];
  const aligned = summaryFingerprint(SAID);
  const encode = TextEncoder.prototype.encode;
  TextEncoder.prototype.encode = function (str) {
    const b = encode.call(this, str);
    const pooled = new Uint8Array(b.length + 5);
    pooled.set(b, 1);
    return pooled.subarray(1, 1 + b.length);
  };
  let pooled;
  try { pooled = summaryFingerprint(SAID); } finally { TextEncoder.prototype.encode = encode; }
  eq(pooled, aligned,
     "and an encoder that hands back a view into a pooled buffer at an odd offset gives the same fingerprint instead of " +
     "a RangeError inside the half-hourly cron");
}

{
  const { spawnSync } = await import("node:child_process");
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const names = Array.from({ length: 55 }, (_, i) =>
    "N" + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)) + "X");
  const synthCard = (t, i) => ({
    v: "2", ticker: t, generatedAt: STAMP, sessionDate: "2026-09-04", depth: "board",
    score: 60 - i, conviction: 90 - (i % 40), strikeSumCrossing: 380 + i * 1.37, zeroGamma: 377.2 + i,
    regime: { label: i % 2 ? "long" : "short", labelFrom: "book", labelValue: 2e6 + i * 1e5, crossings: i % 3,
      crossingSide: "long_below" },
    panels: {
      gamma: { status: "ok", spot: 386.4 + i, callWall: 450.16 + i, putWall: 293.66 + i, strikes: 41,
        bandMin: 270.48, bandMax: 502.32 },
      pricedMove: { status: "ok", impliedMove: 0.0928123 + i / 1000, realizedMove: 0.03681 + i / 2000, sessions: 10,
        impliedLow: 350.54 + i, impliedHigh: 422.26 + i, horizonRule: "the nearest end-of-week expiry" },
      path: { status: "ok", netPremium: 20352135 + i * 91723, persistence: 0.7948717948717948 - i / 100, minutes: 390 },
      volContext: { status: "ok", ivRank: { status: "ok", rankUnit: "percent 0-100, as published",
        rows: [{ date: "2026-09-03", rank1y: 52.15 + i / 3 }] } },
    },
  });
  const store = { ...STORE,
    "board:long": { ...LONG, rows: names.slice(0, 28).map((t, i) => ({ t, r: i + 1, s: 60 - i, cnv: 90 })) },
    "board:short": { ...SHORT, rows: names.slice(28).map((t, i) => ({ t, r: i + 1, s: -60 + i, cnv: 90 })) } };
  names.forEach((t, i) => { store["card:" + t] = synthCard(t, i); });
  const brief = JSON.stringify(buildFactIndex(store));
  const facts = JSON.parse(brief).facts.length;
  ok(facts >= 285 && brief.length >= 110 * 1024,
     `the timed brief is production-sized: ${facts} facts in ${(brief.length / 1024).toFixed(0)} KB, against the ` +
     "291 facts and 118 KB of the 2026-09-24 production brief");

  const dir = mkdtempSync(join(tmpdir(), "flows-ask-cpu-"));
  const file = join(dir, "brief.json");
  writeFileSync(file, brief);
  writeFileSync(join(dir, "feeds.json"), JSON.stringify({ pulse: PULSE, flowalerts: ALERTS }));
  const child = [
    "import { readFileSync } from 'node:fs';",
    "const cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; };",
    "const text = readFileSync(process.argv[1], 'utf8');",
    "const feeds = readFileSync(process.argv[2], 'utf8');",
    `const A = await import(${JSON.stringify(new URL("../shared/flows-ask.js", import.meta.url).href)});`,
    "const run = () => {",
    "  const w0 = performance.now(), c0 = cpu();",
    "  let index = JSON.parse(text);",
    "  index = A.refreshIntradayFacts(index, JSON.parse(feeds));",
    "  const facts = index.facts;",
    "  A.summaryFingerprint(facts);",
    "  const w1 = performance.now(), c1 = cpu();",
    "  const age = A.briefAge(index, new Date());",
    "  A.renderSummaryPlain(facts);",
    "  A.promptForSummary(facts, age);",
    "  A.guardAnswer(facts.slice(0, 6).map((f) => f.say).join(' '), facts, { smallIntegers: false });",
    "  return { unchanged: w1 - w0, full: performance.now() - w0, unchangedCpu: c1 - c0, fullCpu: cpu() - c0 };",
    "};",
    "const cold = run();",
    "for (let i = 0; i < 5; i++) run();",
    "const c1 = cpu();",
    "for (let i = 0; i < 20; i++) run();",
    "console.log(JSON.stringify({ ...cold, warm: (cpu() - c1) / 20 }));",
  ].join("\n");
  const runs = [];
  const PROCESSES = 21;
  for (let i = 0; i < PROCESSES; i++) {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", child, file, join(dir, "feeds.json")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    runs.push(JSON.parse(r.stdout.trim()));
  }
  rmSync(dir, { recursive: true, force: true });
  const least = (k) => Math.min(...runs.map((r) => r[k]));
  const mean = (k) => runs.reduce((a, r) => a + r[k], 0) / runs.length;
  const median = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[runs.length >> 1];
  const cold = (k) => {
    const cpu = mean(k + "Cpu"), wall = least(k);
    return cpu <= wall ? { ms: cpu, clock: `thread CPU, mean of ${PROCESSES} fresh processes` }
      : { ms: wall, clock: `wall, least of ${PROCESSES} fresh processes` };
  };
  const SUMMARY_CPU = { unchangedColdMs: 6.5, fullColdMs: 9.5, warmMs: 3.5 };
  const unchanged = cold("unchanged"), full = cold("full");
  ok(unchanged.ms <= SUMMARY_CPU.unchangedColdMs,
     `THE HALF-HOURLY SUMMARY REFRESH, COLD, on a production-sized brief: parse, intraday merge and fingerprint take ` +
     `${unchanged.ms.toFixed(2)} ms (${unchanged.clock}; wall least ${least("unchanged").toFixed(2)}, median ` +
     `${median("unchanged").toFixed(2)}), inside ${SUMMARY_CPU.unchangedColdMs} ms of the Workers Free 10 ms cap; this is ` +
     "every firing whose facts did not move. CPU is what the cap meters and the thread clock ticks in 4 ms steps here, " +
     "so a single cold run is read on it only as a mean across processes; a loaded machine inflates wall time, not that mean");
  ok(full.ms <= SUMMARY_CPU.fullColdMs,
     `and a firing that asks the model adds the brief's age, the prompt and the guard: ${full.ms.toFixed(2)} ms ` +
     `cold (${full.clock}; wall least ${least("full").toFixed(2)}), under ${SUMMARY_CPU.fullColdMs} ms`);
  ok(median("warm") <= SUMMARY_CPU.warmMs,
     `and ${median("warm").toFixed(2)} ms on the thread CPU clock once the isolate is warm (ceiling ${SUMMARY_CPU.warmMs} ms)`);
  console.log(`  summary refresh CPU: unchanged path ${unchanged.ms.toFixed(2)} ms cold (${unchanged.clock}), full path ` +
    `${full.ms.toFixed(2)} ms cold (${full.clock}), ${median("warm").toFixed(2)} ms warm (${facts} facts, ` +
    `${(brief.length / 1024).toFixed(0)} KB); CPU means ${mean("unchangedCpu").toFixed(2)} / ${mean("fullCpu").toFixed(2)} ms`);
}

{
  const { askModels, aiChain } = await import("../shared/flows-ai.js");
  const chain = aiChain({ FLOWS_ASK_MODEL: "@cf/zai-org/glm-4.7-flash", FLOWS_ASK_FALLBACK_MODEL: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" });
  const facts = INDEX.facts.slice(0, 6);
  const quoted = facts[0].say;
  const { system, user } = promptForSummary(facts, briefAge(INDEX, new Date("2026-09-04T15:00:00Z")));
  for (const [code, calls] of [["5007: No such model", 2], ["5035: not on your plan", 2], ["3036: account limit", 1]]) {
    const asked = [];
    const ai = { run: async (model) => { asked.push(model); if (asked.length === 1) throw new Error("AiError: " + code); return { response: quoted }; } };
    const said = await askModels(ai, chain, [{ role: "system", content: system }, { role: "user", content: user }], {}, null, { error() {} });
    eq(asked.length, calls, `the summary path with a primary that throws ${code.slice(0, 4)} asks ${calls} model${calls > 1 ? "s" : ""}`);
    if (calls === 2) {
      ok(said.text === quoted && said.failedOver && guardAnswer(said.text, facts, { smallIntegers: false }).ok,
         "and the fallback's summary is served through the same guard as the primary's would have been");
    } else {
      ok(said.text === null && said.guard === "unreachable:allowance",
         "while a spent allowance keeps the pipeline's own wording and asks nobody else");
    }
  }
}
