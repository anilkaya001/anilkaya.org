import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

import {
  buildEvents, eventRow, sessionsToEarnings, calendarDaysTo, ivPathOf,
  IV_PATH_LABELS, EVENT_ROWS, EVENTS_NOTES,
} from "../shared/flows-events.js";
import { eventsPage } from "../shared/flows-pages.js";
import { HORIZON_SESSIONS, horizonEnd, previousSession } from "../shared/flows-calendar.js";
import { horizonMove, TRADING_YEAR } from "../shared/flows-features.js";
import { EARNINGS_GATE_DAYS, daysToEarnings, screenerTilt } from "../scripts/flows-pipeline.mjs";
import { nextTradingDay } from "../shared/flows-freshness.js";
import { historyDigest } from "../shared/flows-catalysts.js";
import { nightlyEmit, emitRead } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const deep = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const near = (a, b, msg, tol = 1e-9) => {
  assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg} (got ${a}, want ${b})`);
  checks++;
};

const PAYLOAD = emitRead(nightlyEmit(), "events");

const ROWS = PAYLOAD.rows;

const SESSION_DATE = "2026-08-24";
const GATE_ORIGIN = "2026-08-26";

const tiltOf = (over = {}) => ({
  iv30: 0.3000, ivMomentum: 0.0100, iv30d1d: 0.2900, iv30d1m: 0.2800,
  ivRank: 0.5000, impliedMovePerc: 0.0500, relVolume: 1.50, ...over,
});
const nameAt = (ticker, date, over = {}) => ({
  row: { ticker, close: "100.00", next_earnings_date: date, sector: "Technology" },
  tilt: tiltOf(over),
});

const plusDays = (origin, n) =>
  new Date(Date.parse(origin + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

const gateDteFrom = (origin) => (date) =>
  daysToEarnings({ next_earnings_date: date }, origin);

{
  ok(/^\d{4}-\d{2}-\d{2}$/.test(PAYLOAD.sessionDate),
     `sessionDate is published as an ISO date (${PAYLOAD.sessionDate})`);
  ok(/^\d{4}-\d{2}-\d{2}$/.test(PAYLOAD.gateOrigin),
     `gateOrigin is published as an ISO date (${PAYLOAD.gateOrigin})`);

  ok(PAYLOAD.gateOrigin > PAYLOAD.sessionDate,
     `the gate's origin (${PAYLOAD.gateOrigin}), the next session, is strictly later than the last ` +
     `completed session (${PAYLOAD.sessionDate}) — the corpus can tell the two clocks apart`);
  eq(PAYLOAD.gateOrigin, nextTradingDay(PAYLOAD.sessionDate, null),
     "and it is the first NYSE trading day after the session, not the wall-clock date the run happened " +
     "to fire on — after the close that would be the session itself, a day early");
  eq(PAYLOAD.sessionDate, SESSION_DATE,
     "and the dry run's sessionDate is the anchor every hand count below is written against");
  eq(PAYLOAD.gateDays, EARNINGS_GATE_DAYS,
     "the payload republishes the gate width from the pipeline's own constant");
  eq(PAYLOAD.cap, EVENT_ROWS, "and the cap from the module's");
  eq(PAYLOAD.windowSessions, HORIZON_SESSIONS, "and the window, in trading sessions, from the calendar's one horizon");
  eq(PAYLOAD.windowDays, undefined, "the calendar-day window is gone, because 21 calendar days is about 15 sessions and no longer the horizon");
  eq(PAYLOAD.through, horizonEnd(previousSession(PAYLOAD.gateOrigin)), "and the payload names the last session the window reaches");

  ok(ROWS.every((r) => Number.isInteger(r.dte)),
     `all ${ROWS.length} rows carry an integer dte — CALENDAR days, the gate's unit`);
  ok(ROWS.every((r) => Number.isInteger(r.sdte)),
     "and an integer sdte — trading SESSIONS, the priced move's unit");
  ok(ROWS.every((r) => r.dte >= 0 && r.sdte >= 0),
     "neither of them ever negative");
}

{

  const row = eventRow(nameAt("CLK", "2026-08-31").row, tiltOf(), { gateOrigin: GATE_ORIGIN });
  eq(row.sdte, 3,
     "sdte counts SESSIONS from gateOrigin: Wed 26 → Mon 31 is Thu, Fri, Mon");
  eq(row.dte, 5, "dte counts CALENDAR days over the same span, weekend included");
  eq(sessionsToEarnings("2026-08-31", SESSION_DATE), 5,
     "the sessionDate reckoning of the same row is 5 sessions — written down here so the " +
     "test cannot be satisfied by a module that used the last completed session");
  eq(calendarDaysTo("2026-08-31", SESSION_DATE), 7, "or 7 calendar days");
  ok(row.sdte !== 5 && row.dte !== 7,
     "and the module publishes neither of those, on either horizon");

  const built = buildEvents([nameAt("CLK", "2026-08-31")],
    { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  eq(built.rows[0].sdte, 3, "buildEvents holds both clocks and still counts from gateOrigin");
  eq(built.rows[0].dte, 5, "on both horizons");
  eq(built.gateOrigin, GATE_ORIGIN, "publishing the origin it counted from");
  eq(built.sessionDate, SESSION_DATE, "beside the session every PRICE describes");

  const between = eventRow(nameAt("MID", "2026-08-25").row, tiltOf(), { gateOrigin: GATE_ORIGIN });
  eq(between.sdte, null,
     "a name reporting between the two clocks has ALREADY REPORTED as of gateOrigin — null");
  eq(between.dte, null, "on both horizons");
  eq(sessionsToEarnings("2026-08-25", SESSION_DATE), 1,
     "while the sessionDate reckoning calls it one session away, and would seat it at the " +
     "top of the calendar two days after it reported");
  const midBuilt = buildEvents([nameAt("MID", "2026-08-25")],
    { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  eq(midBuilt.rows.length, 0, "so it is not published at all");
  eq(midBuilt.inWindow, 0, "and not counted as in the window");

  const agrees = ROWS.filter((r) => sessionsToEarnings(r.d, PAYLOAD.gateOrigin) === r.sdte).length;
  eq(agrees, ROWS.length,
     `all ${ROWS.length} emitted rows reproduce their published sdte from gateOrigin`);
  const differs = ROWS.filter((r) => sessionsToEarnings(r.d, PAYLOAD.sessionDate) !== r.sdte).length;
  eq(differs, ROWS.length,
     `and all ${ROWS.length} of them DISAGREE with the sessionDate reckoning — the corpus ` +
     `separates the two clocks on every single row, so agreeing with one is evidence`);
}

{

  eq(sessionsToEarnings("2026-08-31", "2026-08-28"), 1,
     "Friday → Monday is ONE session, not the three calendar days between them");
  eq(calendarDaysTo("2026-08-31", "2026-08-28"), 3,
     "and the calendar count over that same span is 3 — the gate's unit, and the window's");
  eq(sessionsToEarnings("2026-09-02", "2026-08-26"), 5,
     "Wednesday → the next Wednesday is five sessions: Thu, Fri, Mon, Tue, Wed");
  eq(calendarDaysTo("2026-09-02", "2026-08-26"), 7, "and seven calendar days");
  eq(sessionsToEarnings("2026-08-31", "2026-08-24"), 5,
     "Monday → the next Monday is five sessions, the weekend removed once");
  eq(calendarDaysTo("2026-08-31", "2026-08-24"), 7, "and seven days");

  let swept = 0, held = 0;
  for (let i = 0; i < 400; i++) {
    const d = plusDays("2026-01-01", i);
    const s = sessionsToEarnings(d, "2026-01-01"), c = calendarDaysTo(d, "2026-01-01");
    swept++; if (s <= c) held++;
  }
  eq(held, swept,
     `over ${swept} spans from one origin the session count never exceeds the calendar ` +
     `count — the two functions are individually coherent`);

  eq(sessionsToEarnings("2026-08-26", "2026-08-26"), 0,
     "a name reporting on the origin itself is 0 sessions — a measurement");
  eq(calendarDaysTo("2026-08-26", "2026-08-26"), 0, "and 0 calendar days");
  eq(sessionsToEarnings("2026-08-29", "2026-08-28"), 0,
     "and Friday → Saturday is 0 sessions: a real count of the weekdays in between");
  eq(calendarDaysTo("2026-08-29", "2026-08-28"), 1,
     "though one calendar day — the two units genuinely disagree here, which is the point");
  ok(sessionsToEarnings("2026-08-26", "2026-08-26") !== null, "neither of which is null");

  eq(sessionsToEarnings("2026-08-24", "2026-08-26"), null,
     "a date already past returns null sessions — it is not this page's row");
  eq(calendarDaysTo("2026-08-24", "2026-08-26"), null,
     "and null calendar days, rather than the negative the subtraction would give");
  eq(calendarDaysTo("2026-08-25", "2026-08-26"), null, "including yesterday, one day back");
  ok(!ROWS.some((r) => r.sdte < 0 || r.dte < 0),
     "and no emitted row carries a negative count on either horizon");

  for (const [bad, why] of [
    [null, "a null date"], [undefined, "an absent field"], ["", "an empty string"],
    ["2026-8-4", "an unpadded date"], ["not-a-date", "a non-date"],
    ["20260904", "an unseparated date"], ["2026-09-04T00:00:00Z", "a full timestamp"],
    ["2026-13-45", "a well-SHAPED date that is not a date"],
  ]) {
    eq(sessionsToEarnings(bad, GATE_ORIGIN), null, `${why} returns null sessions, never 0`);
    eq(calendarDaysTo(bad, GATE_ORIGIN), null, `${why} returns null days, never 0`);
  }
  eq(sessionsToEarnings("2026-09-04", null), null, "a missing origin returns null sessions");
  eq(calendarDaysTo("2026-09-04", null), null, "and null days");
  eq(sessionsToEarnings("2026-09-04", "2026-9-4"), null, "as does a malformed origin");
  eq(calendarDaysTo("2026-09-04", "2026-9-4"), null, "on both horizons");
}

{

  const tilt = screenerTilt({
    ticker: "IVX", iv30d: "0.4000", iv30d_1w: "0.3500",
    iv30d_1d: "0.3800", iv30d_1m: "0.3000", iv_rank: "50",
  });
  ok(!("iv30d_1w" in tilt),
     "screenerTilt NEVER exposes iv30d_1w — the −1w point is not on the wire in this shape");
  ok(Number.isFinite(tilt.ivMomentum),
     "what it exposes is ivMomentum, the difference iv30 − iv30d_1w");
  near(tilt.ivMomentum, 0.4 - 0.35, "which is that difference and nothing else", 1e-12);

  const p = ivPathOf(tilt);
  near(p[1], Number((tilt.iv30 - tilt.ivMomentum).toFixed(4)),
     "so the path's −1w point is iv30 − ivMomentum, reconstructed", 1e-12);
  near(p[1], 0.35, "which recovers the 0.3500 the screener row actually carried", 1e-12);

  const invented = ivPathOf({ iv30: 0.4, iv30d_1w: 0.35, iv30d1d: 0.38, iv30d1m: 0.30 });
  eq(invented[1], null,
     "an invented iv30d_1w with no ivMomentum yields null at −1w — the field is not read");
  eq(invented[3], 0.4, "while the points that ARE on the wire still land");
  eq(invented[0], 0.30, "at both ends");

  eq(ivPathOf({ ivMomentum: 0.01 })[1], null, "ivMomentum with no iv30 withholds −1w");
  eq(ivPathOf({ iv30: 0.4 })[1], null, "and iv30 with no ivMomentum withholds it too");

  const built = ROWS.filter((r) => r.ivPath[1] !== null).length;
  ok(built > 0 && built === ROWS.filter((r) => r.iv !== null).length,
     `${built} of ${ROWS.length} emitted rows carry a reconstructed −1w point, exactly the ` +
     `rows that carry an iv30 — a module reading tilt.iv30d_1w would publish zero of them`);
  ok(ROWS.filter((r) => r.ivPath[3] === null).every((r) => r.ivPath[1] === null),
     "and the reconstructed point never outlives the point it is reconstructed from");
  ok(ROWS.some((r) => r.ivPath[1] === null && r.ivPath[0] !== null && r.ivPath[2] !== null),
     "the withholding branch is exercised by the corpus: a row whose −1w is null while its " +
     "−1m and −1d are measured");
}

{
  eq(ivPathOf({}).length, 4, "an empty tilt still yields four points");
  deep(ivPathOf({}), [null, null, null, null], "all of them null, none of them zero");
  eq(ivPathOf(null).length, 4, "as does no tilt at all");
  eq(ivPathOf(undefined).length, 4, "and an undefined one");

  const p = ivPathOf({ iv30: 0.44, ivMomentum: 0.04, iv30d1d: 0.42, iv30d1m: 0.36 });
  deep(p, [0.36, 0.40, 0.42, 0.44],
     "OLDEST FIRST: −1m, −1w, −1d, now — a reversed strip reads as a collapse");
  eq(p[0], 0.36, "index 0 is the month-ago point");
  eq(p[3], 0.44, "and index 3 is now");

  deep(ivPathOf({ iv30: 0.44, ivMomentum: 0.04, iv30d1m: 0.36 }), [0.36, 0.40, null, 0.44],
     "a missing −1d stays a hole at index 2 rather than sliding the strip");

  deep(PAYLOAD.ivPath.labels, [...IV_PATH_LABELS],
     "the payload publishes the module's own labels");
  eq(PAYLOAD.ivPath.labels.length, 4, "four of them");
  ok(ROWS.every((r) => Array.isArray(r.ivPath) && r.ivPath.length === PAYLOAD.ivPath.labels.length),
     "and every emitted row's path is the same length as the label list it is read against — " +
     "the labels are stated once in the header, so a length drift would mislabel every row");
}

{
  const args = { gateOrigin: GATE_ORIGIN };

  const today = eventRow({ ticker: "A", close: "50", next_earnings_date: GATE_ORIGIN }, tiltOf(), args);
  eq(today.sdte, 0, "a name reporting on the origin has zero sessions left");
  eq(today.ev, null, "so its priced move is null — there is no horizon to scale to");
  ok(today.ev !== 0, "and specifically not 0, which would read as 'the market charges nothing'");
  eq(today.iv, 0.3, "while its volatility is still published, because that IS measured");

  const noIv = eventRow({ ticker: "B", close: "50", next_earnings_date: "2026-09-04" },
    tiltOf({ iv30: null }), args);
  eq(noIv.sdte, 7, "Wed 26 → Fri Sep 4 is seven sessions");
  eq(noIv.ev, null, "with no iv30 there is nothing to scale, so ev is null");
  ok(noIv.ev !== 0, "not 0");
  eq(noIv.iv, null, "and the volatility column says so too");

  const noDate = eventRow({ ticker: "C", close: "50", next_earnings_date: null }, tiltOf(), args);
  eq(noDate.sdte, null, "no date, no session count");
  eq(noDate.ev, null, "and no priced move");
  const past = eventRow({ ticker: "D", close: "50", next_earnings_date: "2026-08-20" }, tiltOf(), args);
  eq(past.sdte, null, "a date already past is null too");
  eq(past.ev, null, "and prices nothing");

  const m = eventRow({ ticker: "E", close: "50", next_earnings_date: "2026-09-04" },
    tiltOf({ iv30: 0.4000 }), args);
  eq(m.sdte, 7, "seven sessions to the report");
  eq(m.dte, 9, "over nine calendar days");
  near(m.ev, Number(horizonMove(0.4, { sessions: 7 }).toFixed(4)),
     "and ev is horizonMove of the name's own iv over the SESSIONS", 1e-12);
  near(m.ev, 0.4 * Math.sqrt(7 / TRADING_YEAR),
     "which is the annualised vol scaled by the square root of sessions over the trading year",
     5e-5);
  ok(Math.abs(m.ev - 0.4 * Math.sqrt(9 / TRADING_YEAR)) > 1e-3,
     "and NOT by the nine calendar days beside them — the calendar reading is a different " +
     "number and the assertion says so rather than trusting the field name");

  ok(!ROWS.some((r) => r.ev === 0),
     "no emitted row publishes a priced move of exactly 0 — unmeasured is null here");
  const unmeasured = ROWS.filter((r) => r.ev === null);
  ok(unmeasured.length > 0, `${unmeasured.length} emitted rows withhold a priced move`);
  ok(unmeasured.every((r) => r.sdte === 0 || r.sdte === null || r.iv === null),
     "and every one of them is unmeasured for a stated reason: no sessions left, or no iv");
  ok(unmeasured.some((r) => r.iv === null),
     "the no-volatility branch is exercised by the corpus; the zero-session branch is not " +
     "reachable from it at this hour (§15 explains why) and is covered by (a) above");
  const measured = ROWS.filter((r) => r.ev !== null);
  ok(measured.length > 0, `${measured.length} emitted rows price a move`);
  for (const r of measured) {

    assert.ok(Math.abs(r.ev - horizonMove(r.iv, { sessions: r.sdte })) <= 2e-4,
      `${r.t}: ev ${r.ev} is iv ${r.iv} scaled over ${r.sdte} SESSIONS, not ${r.dte} days`);
  }
  checks++;
  ok(measured.every((r) => r.ev > 0 && r.sdte > 0 && r.iv > 0),
     "and every priced row has a positive vol, a positive horizon and a positive price");
}

{
  const built = buildEvents([
    nameAt("INWIN", "2026-09-04"),
    nameAt("NODATE", null),
    nameAt("PAST", "2026-08-20"),
    { row: { ticker: "BADDATE", close: "10", next_earnings_date: "tbd" }, tilt: tiltOf() },
  ], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });

  deep(built.rows.map((r) => r.t), ["INWIN"],
     "only the dated, still-future name is published — an undated name is not a name " +
     "reporting far away, and seating it after one scheduled in three weeks reads as an order");
  eq(built.inWindow, 1, "the undated name is not counted in the window either");
  eq(built.shown, 1, "nor shown");
  eq(built.universe, 4, "the universe is every name handed in");
  eq(built.dated, 2, "two of them carry a well-formed date (INWIN and PAST)");
  eq(built.undated, 2, "and two do not: the null and the unparseable one");
  eq(built.dated + built.undated, built.universe,
     "dated + undated closes on the universe — no name is lost between the two counts");
  ok(!built.rows.some((r) => r.t === "NODATE"), "NODATE appears in no row");
  ok(!built.rows.some((r) => r.d === null), "and no published row carries a null date");

  eq(PAYLOAD.dated + PAYLOAD.undated, PAYLOAD.universe,
     `the emitted payload closes the same way: ${PAYLOAD.dated} + ${PAYLOAD.undated} = ` +
     `${PAYLOAD.universe}`);
  ok(PAYLOAD.undated > 0,
     `${PAYLOAD.undated} emitted names carry no earnings date, so the exclusion branch runs`);
  ok(PAYLOAD.dated >= PAYLOAD.inWindow,
     "and the dated count is at least the in-window count — a dated name outside the window " +
     "is still dated");
  ok(ROWS.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.d)),
     "every published row carries an ISO date");
}

{

  const built = buildEvents([
    nameAt("AAA", "2026-09-04", { iv30: 0.90 }),
    nameAt("ZZZ", "2026-08-27", { iv30: 0.95 }),
    nameAt("BBB", "2026-08-27", { iv30: 0.20 }),
  ], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });

  deep(built.rows.map((r) => r.t), ["BBB", "ZZZ", "AAA"],
     "date first, then ticker — BBB leads its own date on name, not on price");
  const byEv = [...built.rows].sort((a, b) => (b.ev ?? -1) - (a.ev ?? -1)).map((r) => r.t);
  deep(byEv, ["AAA", "ZZZ", "BBB"],
     "ranking the same three by priced move gives the exact reverse");
  ok(JSON.stringify(built.rows.map((r) => r.t)) !== JSON.stringify(byEv),
     "so the published order is demonstrably NOT the ev order — this is a calendar, and a " +
     "calendar sorted by anything but time stops being one");
  ok(built.rows[0].ev < built.rows[1].ev,
     "the first row published is not the most expensive one");

  let sorted = true;
  for (let i = 1; i < ROWS.length; i++) {
    const a = ROWS[i - 1], b = ROWS[i];
    if (a.d > b.d || (a.d === b.d && a.t > b.t)) sorted = false;
  }
  ok(sorted, "the emitted rows are non-decreasing in date, and in ticker within a date");
  ok(ROWS.every((r, i) => i === 0 || ROWS[i - 1].dte <= r.dte),
     "and non-decreasing in dte, which is what makes the row order readable as a calendar");
  const evOrder = [...ROWS].sort((a, b) => (b.ev ?? -1) - (a.ev ?? -1)).map((r) => r.t);
  ok(JSON.stringify(ROWS.map((r) => r.t)) !== JSON.stringify(evOrder),
     "while the emitted order differs from the ev ranking, so the corpus can tell them apart");
  ok(ROWS.some((r, i) => i > 0 && ROWS[i - 1].d === r.d),
     "the corpus contains at least one date shared by two names, so the tie-break runs");
}

{
  eq(PAYLOAD.shown, ROWS.length, "shown is the published row count, not an intention");
  ok(PAYLOAD.shown <= PAYLOAD.cap, `shown (${PAYLOAD.shown}) is within the cap (${PAYLOAD.cap})`);
  ok(PAYLOAD.shown <= PAYLOAD.inWindow,
     `and within the in-window population (${PAYLOAD.inWindow})`);

  eq(PAYLOAD.capBound, PAYLOAD.inWindow > PAYLOAD.shown,
     `capBound states whether the cap bound (${PAYLOAD.inWindow} in window, ` +
     `${PAYLOAD.shown} shown of ${PAYLOAD.cap} seats)`);
  eq(PAYLOAD.beyondCap, PAYLOAD.inWindow - PAYLOAD.shown,
     "and beyondCap counts what it did not show — a measured zero when it showed everything");
  eq(PAYLOAD.lastShownDate, ROWS.length ? ROWS[ROWS.length - 1].d : null,
     "while lastShownDate is the newest date the drawing can speak for");
  ok(!ROWS.some((r) => r.sdte >= PAYLOAD.windowSessions),
     `no published row is more than ${PAYLOAD.windowSessions - 1} sessions from the gate's origin, which is ${PAYLOAD.windowSessions} sessions from the session`);
  ok(!ROWS.some((r) => r.d > PAYLOAD.through),
     "and none reports after the window's last session");
  ok(!ROWS.some((r) => r.dte === null || r.sdte === null),
     "and none carries a null on either horizon");

  const straddle = eventRow(nameAt("STRADDLE", "2026-09-09").row, tiltOf(),
    { gateOrigin: GATE_ORIGIN });
  eq(straddle.dte, 14, "Wed 26 → Wed Sep 9 is fourteen calendar days");
  eq(straddle.sdte, 9, "and nine trading sessions: Labor Day, Monday Sep 7, is a weekday the exchange is shut");
  const wide = buildEvents([nameAt("STRADDLE", "2026-09-09"), nameAt("INSIDE", "2026-09-02")],
    { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE, windowSessions: 10 });
  deep(wide.rows.map((r) => r.t), ["INSIDE", "STRADDLE"],
     "a 10-SESSION window keeps a name 14 calendar days out, because Labor Day is not a session: " +
     "ten sessions from the last completed one, where a bound tested in calendar days would drop it");
  const cut = buildEvents([nameAt("STRADDLE", "2026-09-09"), nameAt("INSIDE", "2026-09-02")],
    { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE, windowSessions: 9 });
  deep(cut.rows.map((r) => r.t), ["INSIDE"], "and a 9-session window drops it, the tenth session out");
  eq(cut.inWindow, 1, "and does not count it as in the window");
  eq(cut.rows[0].dte, 7, "while the name that is genuinely inside is kept, seven calendar days out");
  eq(cut.rows[0].sdte, 5, "at five sessions from the gate's origin");
  eq(cut.windowSessions, 9, "and the payload says which window it was built on");

  const post = (t, d, when) => ({ row: { ticker: t, close: "100.00", next_earnings_date: d, er_time: when, sector: "Technology" }, tilt: tiltOf() });
  const edge = buildEvents([post("PRE", "2026-09-23", "premarket"), post("POST", "2026-09-23", "postmarket"), post("UNK", "2026-09-23", "unknown"), post("LATE", "2026-09-24", "premarket")],
    { gateOrigin: "2026-08-25", sessionDate: "2026-08-24" });
  deep(edge.rows.map((r) => r.t), ["PRE", "UNK"],
     "the window is measured to the impact session: before the open on the 21st session out is inside, after the close that day lands on the 22nd and is outside, " +
     "an unstated time keeps the earlier candidate, and the 22nd is outside");
  eq(edge.through, "2026-09-23", "the last session of the window is 21 sessions after the last completed one, which is 23 September from 24 August with Labor Day shut");

  const far = buildEvents([
    nameAt("D4", "2026-09-04"), nameAt("D1", "2026-08-27"),
    nameAt("D3", "2026-09-02"), nameAt("D2", "2026-08-31"),
  ], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE, cap: 2 });
  deep(far.rows.map((r) => r.t), ["D1", "D2"],
     "the cap keeps the two NEAREST reports, in date order, whatever order they arrived in");
  eq(far.shown, 2, "shown is the capped count");
  eq(far.inWindow, 4, "while inWindow is the uncapped population — the two are different facts");

  eq(far.capBound, true, "a cap that bound says so");
  eq(far.beyondCap, 2, "and counts the named rows inside the window it does not show");
  eq(far.lastShownDate, "2026-08-31",
     "and names the date the drawing stops at — which is NOT the window's edge, and is " +
     "the distinction the note used to get wrong");
  ok(far.lastShownDate < far.rows[0].d ? false : true,
     "lastShownDate is the newest drawn date, so it is at or after the first row's");

  const roomy = buildEvents([
    nameAt("D4", "2026-09-04"), nameAt("D1", "2026-08-27"),
  ], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE, cap: 10 });
  eq(roomy.capBound, false, "a cap with room to spare says that instead");
  eq(roomy.beyondCap, 0, "with nothing held back");
  eq(roomy.lastShownDate, "2026-09-04", "and the drawing reaches the farthest name it has");

  const none = buildEvents([], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  eq(none.lastShownDate, null, "an empty table names no last date rather than inventing one");
  eq(none.capBound, false, "and a cap cannot bind on nothing");
}

{
  const tilt = tiltOf({
    premiumTilt: 0.4123456, netTilt: -0.2, volTilt: 0.05,
    surpriseTilt: 1.25, oiTilt: -0.011, putCallRatio: 0.7654,
  });
  const row = eventRow(nameAt("FLOW", "2026-09-04").row, tilt, { gateOrigin: GATE_ORIGIN });
  near(row.pt, 0.4123, "the premium tilt rides the row");
  near(row.nt, -0.2, "the net tilt with its sign");
  near(row.vt, 0.05, "the aggressed-contract tilt");
  near(row.sut, 1.25, "the volume-surprise log ratio");
  near(row.ot, -0.011, "the open-interest tilt");
  near(row.pcr, 0.77, "and the feed's put/call ratio, rounded to two");

  const quiet = eventRow(nameAt("QUIET", "2026-09-04").row,
    tiltOf({ premiumTilt: null, netTilt: undefined, volTilt: "", surpriseTilt: null,
             oiTilt: null, putCallRatio: null }),
    { gateOrigin: GATE_ORIGIN });
  for (const k of ["pt", "nt", "vt", "sut", "ot", "pcr"]) {
    eq(quiet[k], null, `${k} is null when the tilt was not measured, never a balanced 0`);
  }
  eq(eventRow(nameAt("ZERO", "2026-09-04").row, tiltOf({ premiumTilt: 0 }),
    { gateOrigin: GATE_ORIGIN }).pt, 0,
    "while a MEASURED zero tilt publishes as zero — the two are different facts");

  const priced = eventRow(nameAt("PREM", "2026-09-04").row,
    tiltOf({ iv30: 0.40, impliedMovePerc: 0.09 }), { gateOrigin: GATE_ORIGIN });
  ok(priced.ev !== null && priced.im !== null, "both horizons are measured on this row");
  near(priced.evp, Number((priced.im / priced.ev).toFixed(2)),
    "the event premium is the feed's quote over the benchmark, exactly");
  ok(priced.evp > 1,
     `and on a 40% name reporting in ${priced.sdte} sessions the feed's quote is ` +
     `${priced.evp}x the constant-vol benchmark — which is the whole reason the ` +
     "benchmark may not be labelled a market quote");
  ok(Math.abs(priced.evp - (priced.im + priced.ev) / 2) > 0.01,
     "it is NOT the average of the two horizons, which EVENTS_NOTES.vendorMove refuses " +
     "because an average of two numbers quoted to two horizons is quoted to neither");

  eq(eventRow(nameAt("NOIM", "2026-09-04").row, tiltOf({ impliedMovePerc: null }),
    { gateOrigin: GATE_ORIGIN }).evp, null,
    "with no feed quote there is no premium to state, and none is stated");
  eq(eventRow(nameAt("NOIV", "2026-09-04").row, tiltOf({ iv30: null }),
    { gateOrigin: GATE_ORIGIN }).evp, null,
    "and with no benchmark to divide by, likewise — never an infinity and never a 1.0");

  const built = buildEvents([nameAt("FLOW", "2026-09-04")],
    { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  for (const k of ["pt", "nt", "vt", "sut", "ot", "pcr", "rvol"]) {
    ok(typeof built.flow.labels[k] === "string" && built.flow.labels[k].length > 10,
       `the header names the ${k} column rather than leaving a short key unexplained`);
  }
  ok(/unit-free/.test(built.flow.units),
     "and states that the group shares a unit, which is why it may share an axis");
  ok(/no feed call/.test(EVENTS_NOTES.flow),
     "the flow note says what it cost");
  ok(/CONSTANT-VOL/.test(EVENTS_NOTES.priced) && /variance accrues/.test(EVENTS_NOTES.priced),
     "the priced note now names the assumption a scheduled report violates");
  ok(/below the feed/.test(EVENTS_NOTES.priced),
     "and states which side of the feed's quote the benchmark is expected to sit");
  ok(/ratio of two published numbers/.test(EVENTS_NOTES.eventPremium),
     "the event-premium note names its construction");
  ok(/ENDS/.test(EVENTS_NOTES.cap) && /never attributed to the window/.test(EVENTS_NOTES.cap),
     "and the cap note refuses the attribution the old drawing made");
}

{

  const survivesGate = (dte) => dte === null || dte < 0 || dte > EARNINGS_GATE_DAYS;
  const isGated = (dte) => dte !== null && dte >= 0 && dte <= EARNINGS_GATE_DAYS;

  const gateDte = gateDteFrom(GATE_ORIGIN);
  const atGate = plusDays(GATE_ORIGIN, EARNINGS_GATE_DAYS);
  const pastGate = plusDays(GATE_ORIGIN, EARNINGS_GATE_DAYS + 1);

  eq(gateDte(atGate), EARNINGS_GATE_DAYS, `${atGate} is exactly EARNINGS_GATE_DAYS from the origin`);
  eq(gateDte(pastGate), EARNINGS_GATE_DAYS + 1, `and ${pastGate} is one day past it`);

  ok(isGated(gateDte(atGate)),
     "a name at exactly EARNINGS_GATE_DAYS is GATED — the boundary is inclusive");
  ok(!survivesGate(gateDte(atGate)), "and the pipeline's own gate removed it before scoring");
  ok(!isGated(gateDte(pastGate)), "a name one day further out is NOT gated");
  ok(survivesGate(gateDte(pastGate)), "and the gate let it through to be scored");
  ok(isGated(gateDte(atGate)) !== survivesGate(gateDte(atGate)) &&
     isGated(gateDte(pastGate)) !== survivesGate(gateDte(pastGate)),
     "the two predicates are exact complements ON BOTH SIDES of the boundary — this is why " +
     "EARNINGS_GATE_DAYS was named, and a literal in either site would let them drift");
  eq(PAYLOAD.gateDays, EARNINGS_GATE_DAYS,
     "and the payload publishes that same constant, so the page labels against the gate that ran");

  const built = buildEvents([nameAt("GATED", atGate), nameAt("CLEAR", pastGate)], {
    gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE,

    stageOf: (t) => (isGated(gateDte(t === "GATED" ? atGate : pastGate)) ? "gated" : "eligible"),
  });
  eq(built.byStage.gated, 1, "exactly one of the pair is labelled gated on the page");
  eq(built.byStage.eligible, 1, "and exactly one is not");
  const g = built.rows.find((r) => r.t === "GATED"), c = built.rows.find((r) => r.t === "CLEAR");
  eq(g.st, "gated", "the name at the boundary is the gated one");
  eq(g.dte, EARNINGS_GATE_DAYS, "and its published dte IS the gate width, to the day");
  eq(c.st, "eligible", "the name one day past it is the clear one");
  eq(c.dte, EARNINGS_GATE_DAYS + 1, "and its published dte is one past the gate width");
  ok(g.dte <= PAYLOAD.gateDays && c.dte > PAYLOAD.gateDays,
     "so a reader can check the label against the number beside it and find them agreeing — " +
     "which is the whole reason dte is published in the gate's unit");

  const mixed = buildEvents([
    nameAt("S1", "2026-08-27"), nameAt("S2", "2026-08-28"), nameAt("S3", "2026-08-31"),
  ], {
    gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE,
    stageOf: (t) => (t === "S1" ? "gated" : t === "S2" ? "board:long" : null),
  });
  eq(Object.values(mixed.byStage).reduce((a, b) => a + b, 0), mixed.shown,
     "byStage sums to shown");
  eq(mixed.byStage.unclassified, 1,
     "and a name the funnel never labelled is counted as UNCLASSIFIED rather than dropped — " +
     "a stage histogram that quietly loses a row misstates the funnel it exists to describe");

  eq(Object.values(PAYLOAD.byStage).reduce((a, b) => a + b, 0), PAYLOAD.shown,
     `the emitted byStage sums to shown (${PAYLOAD.shown})`);
  ok(Object.keys(PAYLOAD.byStage).length > 1,
     "over more than one stage, so the histogram is not a single bucket");
  ok((PAYLOAD.byStage.gated || 0) > 0,
     `${PAYLOAD.byStage.gated} emitted rows are labelled gated — the population this page ` +
     `exists to publish is non-empty`);
  for (const [k, n] of Object.entries(PAYLOAD.byStage)) {
    assert.equal(n, ROWS.filter((r) => (r.st || "unclassified") === k).length,
      `byStage.${k} is the actual count of rows carrying that stage`);
  }
  checks++;

  const gatedRows = ROWS.filter((r) => r.st === "gated");
  ok(gatedRows.length > 0 && gatedRows.every((r) => r.dte <= PAYLOAD.gateDays),
     `all ${gatedRows.length} gated rows report within gateDays (${PAYLOAD.gateDays}) — no row ` +
     `is labelled gated beside a number that says it is outside the gate`);
  const insideGate = ROWS.filter((r) => r.dte <= PAYLOAD.gateDays);
  ok(insideGate.length > 0 && insideGate.every((r) => r.st === "gated"),
     `and all ${insideGate.length} rows reporting within gateDays ARE labelled gated — no name ` +
     `inside the gate reaches the page under a stage that claims the board had an opinion`);
  ok(ROWS.some((r) => r.st !== "gated"),
     "while the corpus contains ungated rows too, so the label is discriminating rather than " +
     "applied to everything that reaches this page");
  eq(gatedRows.length, insideGate.length,
     "the two populations are the same population, counted two ways");

  for (const r of ROWS) {
    assert.equal(r.dte, daysToEarnings({ next_earnings_date: r.d }, PAYLOAD.gateOrigin),
      `${r.t} (${r.d}): dte is the gate's own count, reproduced from the published gateOrigin`);
  }
  checks++;

  const local = eventRow(nameAt("PT", "2026-08-31").row, tiltOf(), { gateOrigin: GATE_ORIGIN });
  eq(local.dte, 5, "the module counts calendar days from gateOrigin itself");
  eq(local.dte, daysToEarnings({ next_earnings_date: "2026-08-31" }, GATE_ORIGIN),
     "and lands on exactly what the gate's own function returns for the same span — one " +
     "computation, not two that happen to agree");
  eq(eventRow({ ticker: "PT" }, tiltOf(), { gateOrigin: GATE_ORIGIN }).dte, null,
     "and a name with no date has no horizon, whatever any caller might wish to supply");

}

{
  const TEN = Array.from({ length: 10 }, (_, i) =>
    nameAt("N" + String(i).padStart(2, "0"), "2026-09-02"));
  const opts = { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE };

  const all = buildEvents(TEN, { ...opts, featuresOf: () => ({ rv30: 0.22 }) });
  eq(all.shown, 10, "ten names published");
  eq(all.rvMeasured, 10, "and ten realized-vol readings when every name carries one");

  const WITHHELD = new Set(["N01", "N03", "N05", "N07"]);
  const some = buildEvents(TEN, {
    ...opts, featuresOf: (t) => (WITHHELD.has(t) ? null : { rv30: 0.22 }),
  });
  eq(some.shown, 10, "the same ten names are still published");
  eq(some.rvMeasured, 6,
     "but rvMeasured falls to 6 — it moved by exactly the four that were withheld");
  eq(all.rvMeasured - some.rvMeasured, WITHHELD.size,
     "the delta IS the withheld count, which a rows.length counter cannot reproduce");
  eq(some.rows.filter((r) => r.rv === null).length, 4,
     "and the four withheld rows publish a null rv rather than a zero one");
  ok(!some.rows.some((r) => r.rv === 0),
     "no row reports a realized vol of exactly 0, which is what a zero-fill would look like");

  const capped = buildEvents(TEN, {
    ...opts, cap: 5, featuresOf: (t) => (WITHHELD.has(t) ? null : { rv30: 0.22 }),
  });
  eq(capped.shown, 5, "five seats");
  eq(capped.inWindow, 10, "of ten qualifying names");
  eq(capped.rvMeasured, capped.rows.filter((r) => r.rv !== null).length,
     "and rvMeasured counts the PUBLISHED rows that carry one, not the qualifying ones");
  eq(capped.rvMeasured, 3, "which here is three of the five shown");

  const noVol = buildEvents(
    TEN.map((n, i) => (i < 3 ? { ...n, tilt: tiltOf({ iv30: null }) } : n)), opts);
  eq(noVol.shown, 10, "ten names again");
  eq(noVol.evMeasured, 7, "and seven priced moves — the three without an iv30 are not counted");
  eq(buildEvents(TEN, opts).evMeasured - noVol.evMeasured, 3,
     "the counter moved by exactly the three that lost their volatility");

  eq(PAYLOAD.rvMeasured, ROWS.filter((r) => r.rv !== null).length,
     `rvMeasured (${PAYLOAD.rvMeasured}) is the actual non-null count`);
  eq(PAYLOAD.evMeasured, ROWS.filter((r) => r.ev !== null).length,
     `evMeasured (${PAYLOAD.evMeasured}) is the actual non-null count`);
  ok(PAYLOAD.rvMeasured < PAYLOAD.shown,
     `and rvMeasured (${PAYLOAD.rvMeasured}) is strictly below shown (${PAYLOAD.shown}) — a ` +
     `counter that returned rows.length would fail on this corpus, not pass it`);
  ok(PAYLOAD.evMeasured < PAYLOAD.shown,
     `as is evMeasured (${PAYLOAD.evMeasured}) — realized vol is enriched-only and the ` +
     `coverage gap is published rather than left to be inferred from the em dashes`);
}

{

  const em = ROWS.find((r) => r.px !== null);
  ok(em && em.px > 0, `an emitted row carries a positive close to mutate (${em.t} at ${em.px})`);
  const screener = {
    ticker: em.t, close: em.px.toFixed(2), next_earnings_date: em.d, sector: em.sector,
  };
  const rebuilt = eventRow(screener, tiltOf(),
    { gateOrigin: PAYLOAD.gateOrigin, gateDte: em.dte });
  eq(rebuilt.px, em.px,
     "the reconstructed screener row reproduces the emitted px exactly, field for field");
  eq(rebuilt.dte, em.dte, "and its dte");
  eq(rebuilt.sdte, em.sdte, "and its sdte");

  for (const [close, why] of [
    [0, "a numeric zero"],
    [null, "an absent close"],
    ["", "an empty string"],
    [-5, "a negative close"],
    ["0.00", "a zero that arrived as a string, which is how the wire sends it"],
    [undefined, "a missing key"],
  ]) {
    const mutated = eventRow({ ...screener, close }, tiltOf(),
      { gateOrigin: PAYLOAD.gateOrigin, gateDte: em.dte });
    assert.equal(mutated.px, null, `px is null for ${why}`);
    assert.notEqual(mutated.px, 0,
      `and specifically not 0 for ${why} — a zero price is a quote, not a silence`);
    checks += 2;
  }

  const stillThere = eventRow({ ...screener, close: null }, tiltOf(),
    { gateOrigin: PAYLOAD.gateOrigin, gateDte: em.dte });
  eq(stillThere.d, em.d, "a name with no close still carries its report date");
  eq(stillThere.t, em.t, "and its ticker");
  ok(!ROWS.some((r) => r.px === 0), "and no emitted row publishes a price of exactly 0");
}

{
  ok(PAYLOAD.announce && typeof PAYLOAD.announce === "object", "the payload carries an announce block");
  eq(PAYLOAD.announce.status, "unavailable",
     "whose status is 'unavailable' — the column is not attempted, it is declared absent");
  ok(typeof PAYLOAD.announce.reason === "string" && PAYLOAD.announce.reason.length > 0,
     "with a non-empty reason, so the blank column cannot be read as an absence of events");
  eq(PAYLOAD.announce.reason, EVENTS_NOTES.announce,
     "and the reason is the module's own published prose, not a second wording of it");
  ok(ROWS.every((r) => r.when === null),
     `all ${ROWS.length} rows publish a null 'when' — the column is withheld WHOLE rather ` +
     `than half-filled, because a column populated for the first fortnight and blank after ` +
     `invites exactly the wrong inference about the names in the blank half`);
  ok(!ROWS.some((r) => r.when === "" || r.when === "unknown" || r.when === "?"),
     "and none of them fills the hole with a placeholder that would sort or read as a value");
  eq(eventRow({ ticker: "X", close: "10", next_earnings_date: "2026-09-04" },
    tiltOf(), { gateOrigin: GATE_ORIGIN }).when, null,
     "the module itself publishes null there unconditionally — a future run that starts " +
     "populating this column has to change this test deliberately");
}

{
  deep(PAYLOAD.notes, { ...EVENTS_NOTES },
     "the payload publishes the module's notes verbatim, not a paraphrase of them");

  ok(/not a forecast/i.test(EVENTS_NOTES.priced),
     "notes.priced states in words that the priced move is NOT A FORECAST");

  ok(/BENCHMARK/.test(EVENTS_NOTES.priced),
     "and says what it IS: a constant-vol BENCHMARK computed by this desk, not a quote");
  ok(!/what the option market is CHARGING/.test(EVENTS_NOTES.priced),
     "and no longer claims to be what the option market is charging — square-root-of-time " +
     "is a model of a quote, not a quote, and a scheduled report is the case that breaks it");
  ok(/square root of time/i.test(EVENTS_NOTES.priced),
     "naming the construction, so the number can be checked rather than trusted");
  ok(/no rate, no dividend/i.test(EVENTS_NOTES.priced),
     "and stating that no free parameter entered it");
  ok(/sessions between the run and the report/i.test(EVENTS_NOTES.priced),
     "and naming the UNIT it scales over — sessions, not the calendar days beside them");

  ok(/two clocks/i.test(EVENTS_NOTES.clocks), "notes.clocks says there are two clocks");
  ok(/do not share an origin/i.test(EVENTS_NOTES.clocks), "and that they do not share an origin");
  ok(/last completed session/i.test(EVENTS_NOTES.clocks),
     "it names the first origin — the last completed session, which every PRICE describes");
  ok(/next session after it/i.test(EVENTS_NOTES.clocks) && !/05:15/.test(EVENTS_NOTES.clocks),
     "and the second — the next session after it, which every DAY COUNT uses, and not the " +
     "run's own wall-clock date, which after the close is the session itself");
  ok(/gate/i.test(EVENTS_NOTES.clocks),
     "tying the second to the gate that actually ran, which is why it is the one that counts");

  ok(/NYSE trading days/i.test(EVENTS_NOTES.sessions) && /scheduled holidays are not sessions/i.test(EVENTS_NOTES.sessions),
     "notes.sessions states that sessions are NYSE trading days, scheduled holidays removed");
  ok(/did not schedule/i.test(EVENTS_NOTES.sessions),
     "and ADMITS the one thing the count cannot know in advance: a closure the exchange did not schedule");
  eq(sessionsToEarnings("2026-11-30", "2026-11-25"), 2,
     "SESSIONS SKIP THE EXCHANGE'S HOLIDAYS: from Wednesday 2026-11-25 to Monday 11-30 is Friday's early close and " +
     "Monday, two sessions, where counting weekdays said three because Thanksgiving is a weekday");
  eq(nextTradingDay("2026-11-25", null), "2026-11-27",
     "and the gate's origin after the session before Thanksgiving is the Friday after it, not the holiday");

  ok(/FORBIDDEN/.test(EVENTS_NOTES.gate),
     "notes.gate says a gated name is one the board was FORBIDDEN from holding an opinion on, " +
     "which is a different fact from having none");
  ok(/[Nn]ever by the priced move/.test(EVENTS_NOTES.order),
     "notes.order states the sort is never by the priced move");
  ok(/quoted to neither/i.test(EVENTS_NOTES.vendorMove),
     "notes.vendorMove states why the two implied moves are not averaged: an average of two " +
     "numbers quoted to two horizons is quoted to neither");
  ok(/enriched/i.test(EVENTS_NOTES.coverage),
     "and notes.coverage states that realized vol is enriched-only, which is what rvMeasured counts");
}

{

  for (const [d, why] of [
    ["2026-08-27", "one calendar day, one session"],
    ["2026-08-29", "a Saturday target — two sessions inside three calendar days"],
    ["2026-08-31", "across a weekend"],
    ["2026-09-09", "two weeks out"],
  ]) {
    const r = eventRow({ ticker: "U", next_earnings_date: d, close: 10 }, {},
      { gateOrigin: GATE_ORIGIN });
    ok(r.sdte <= r.dte,
       `${d}: sdte ${r.sdte} <= dte ${r.dte} — ${why}. A weekday count larger than the ` +
       `calendar count containing it is arithmetically impossible for one span, and is ` +
       `what two origins produce`);
  }
  const crossed = ROWS.filter((r) => r.sdte > r.dte);
  eq(crossed.length, 0,
     `and no emitted row crosses the units either (${crossed.length} of ${ROWS.length})`);

  const drifted = ROWS.filter(
    (r) => r.dte !== daysToEarnings({ next_earnings_date: r.d }, PAYLOAD.gateOrigin));
  eq(drifted.length, 0,
     "every published dte is reproducible from the gateOrigin the payload states — the page " +
     "does not hold a second opinion about the gate's own count, and a reader can check it");

  const undated = buildEvents([{ row: { ticker: "NODATE" }, tilt: {} }],
    { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  eq(undated.inWindow, 0, "a name with no earnings date is not admitted to the calendar");
  eq(undated.rows.length, 0, "and appears in no row");
  eq(undated.undated, 1, "and is counted as undated, once");
  const nd = eventRow({ ticker: "NODATE" }, {}, { gateOrigin: GATE_ORIGIN });
  eq(nd.dte, null, "its calendar horizon is null");
  eq(nd.sdte, null, "and so is its session horizon — both are null together, always");
}

const HTML = eventsPage({ username: "test" }).replace(/<script[^>]*><\/script>/g, "");
const SHEETS = ["assets/css/base.css", "assets/css/flows.css", "assets/css/flows-feeds.css"];

async function openEvents(browser, payload, opts = {}) {
  const page = await browser.newPage({ viewport: { width: opts.width || 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: HTML }));
  await page.addInitScript(([pl, mode, updatedAt, cx]) => {
    const answer = (o) => ({ ...o, clone: () => ({ text: () => Promise.resolve("") }) });
    window.__asked = [];
    window.fetch = (url) => {
      if (String(url).indexOf("/api/flows/events") < 0) {
        window.__asked.push(String(url));
        const t = /card-x\?t=([^&]+)/.exec(String(url));
        const body = t && cx && cx[decodeURIComponent(t[1])] ? cx[decodeURIComponent(t[1])] : { status: "pending" };
        return Promise.resolve(answer({ ok: true, status: 200, headers: { get: () => null }, json: () => Promise.resolve(JSON.parse(JSON.stringify(body))) }));
      }
      if (mode === "http") {
        return Promise.resolve(answer({ ok: false, status: 503, headers: { get: () => null }, json: () => Promise.resolve({}) }));
      }
      return Promise.resolve(answer({
        ok: true, status: 200,
        headers: { get: () => String(updatedAt) },
        json: () => (mode === "parse"
          ? Promise.reject(new SyntaxError("Unexpected end of JSON input"))
          : Promise.resolve(JSON.parse(JSON.stringify(pl)))),
      }));
    };
  }, [payload, opts.mode || "", opts.updatedAt || Date.now(), opts.cx || null]);
  if (opts.now) await page.clock.setFixedTime(opts.now);
  await page.goto("https://x.test/flows/events/", { waitUntil: "domcontentloaded" });
  if (opts.css) for (const sheet of SHEETS) await page.addStyleTag({ path: path.join(ROOT, sheet) });
  if (opts.css && opts.extraCss) await page.addStyleTag({ content: opts.extraCss });
  await page.addScriptTag({ path: path.join(ROOT, "assets/js/flows-ui.js") });
  if (opts.js) await page.addScriptTag({ content: opts.js });
  else await page.addScriptTag({ path: path.join(ROOT, "assets/js/flows-events.js") });
  await page.waitForFunction(() => !/^Loading/.test(document.getElementById("evStatus").textContent), null, { timeout: 15000 });
  return { page, errors };
}

const disclose = (page, selector) => page.evaluate(async (sel) => {
  const b = document.querySelector(sel);
  if (!b) return null;
  b.click();
  await new Promise((r) => setTimeout(r, 30));
  const pop = document.getElementById("fxPop");
  const text = pop ? pop.textContent : null;
  window.FlowsUI.closeInfo();
  return text;
}, selector);

{
  const browser = await chromium.launch();
  try {
    const render = async (payload) => {
      const { page, errors } = await openEvents(browser, payload);
      const read = await page.evaluate(() => {
        const slot = document.querySelector('[data-rail-count="events"]');
        return {
          present: !!slot,
          text: slot ? slot.textContent.trim() : null,
          hidden: slot ? slot.hidden : null,
          status: document.getElementById("evStatus").textContent,
          rows: document.querySelectorAll("#evEarn .fe-erow:not(.fu-head)").length,
          quiet: !!document.querySelector('#evEarn .ui-silent[data-state="quiet"]'),
        };
      });
      await page.close();
      return { ...read, errors };
    };

    const capped = buildEvents([
      nameAt("D4", "2026-09-04"), nameAt("D1", "2026-08-27"),
      nameAt("D3", "2026-09-02"), nameAt("D2", "2026-08-31"),
    ], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE, cap: 2 });
    eq(capped.shown, 2, "the fixture draws two rows");
    eq(capped.inWindow, 4,
       "out of a population of four — the two integers the badge has to tell apart");

    const cap = await render(capped);
    deep(cap.errors, [], `the calendar renders without throwing (${cap.errors[0] || "clean"})`);

    ok(cap.present, "the events page emits the badge slot the renderer queries");
    eq(cap.rows, 2, "the earnings list draws the two rows the cap left it");
    eq(cap.text, "4",
       "and the badge reads 4 — the names reporting inside the window, which is the " +
       "population the page was asked about and not the length of its own list");
    ok(cap.text !== String(capped.shown),
       `and never ${capped.shown}, the post-cap count it used to publish: a badge that ` +
       `means "as many as we chose to draw" is the truncation the cap already performed, ` +
       `restated in the nav as a fact about the market`);
    eq(cap.hidden, false, "and it is revealed, because a population did arrive");

    ok(/2 of 4 names reporting inside the/.test(cap.status),
       `the status sentence beside it names the same four (${cap.status.slice(0, 60)}…)`);
    ok(/the cap holds the list to 2/.test(cap.status),
       "and says out loud that the two on the page are a choice this page made");

    const withheld = { ...capped };
    delete withheld.inWindow;
    const held = await render(withheld);
    eq(held.rows, 2, "a payload with no population still draws its rows");
    eq(held.text, "", "but the badge is left empty rather than filled from them");
    eq(held.hidden, true, "and stays hidden, which is the page declining to answer");

    const quiet = buildEvents([], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
    eq(quiet.inWindow, 0, "an empty universe measures a population of zero");
    const none = await render(quiet);
    eq(none.rows, 0, "the earnings list draws no row");
    ok(none.quiet, "and the module says so with the quiet mark rather than going blank");
    eq(none.text, "0",
       "and the badge prints the zero — 'no name reports this week' is a reading, and " +
       "withholding it is indistinguishable from a calendar that never published");
    eq(none.hidden, false, "so the slot is revealed to carry it");
  } finally {
    await browser.close();
  }
}

{
  const BUILT_AT = "2026-09-05T01:28:48.123Z";

  const STAGES = {
    LONG: "board:long", SHORT: "board:short", GATE: "gated",
    OPEN: "eligible", ZERO: "eligible", NOIV: "eligible", NOEV: "eligible",
  };
  const CAL = buildEvents([
    nameAt("LONG", plusDays(GATE_ORIGIN, 14)),
    nameAt("SHORT", plusDays(GATE_ORIGIN, 14)),
    nameAt("GATE", plusDays(GATE_ORIGIN, 3)),
    nameAt("OPEN", plusDays(GATE_ORIGIN, 17)),
    nameAt("ZERO", plusDays(GATE_ORIGIN, 0)),
    nameAt("NOIV", plusDays(GATE_ORIGIN, 10), { iv30: null }),
    nameAt("NOEV", plusDays(GATE_ORIGIN, 12)),
  ], {
    gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE,
    stageOf: (t) => STAGES[t] || "screened",
  });
  CAL.generatedAt = BUILT_AT;

  const byT = (t) => CAL.rows.find((r) => r.t === t);
  eq(byT("ZERO").sdte, 0, "the fixture has a name with zero sessions left to price");
  eq(byT("ZERO").ev, null, "and so no priced move — a horizon of nothing, not a zero move");
  eq(byT("NOIV").iv, null, "a second name carries no 30-day implied volatility");
  eq(byT("NOIV").ev, null, "and so no priced move either — a different absence, same blank");
  ok(byT("NOEV").ev !== null && byT("NOEV").iv !== null && byT("NOEV").sdte > 0,
     "the third row publishes both inputs and a priced move before the mutation");
  byT("NOEV").ev = null;

  const browser = await chromium.launch();
  try {
    const render = async (payload, opts = {}) => {
      const { page, errors } = await openEvents(browser, payload, opts);
      const read = await page.evaluate(() => {
        const rows = {};
        for (const r of document.querySelectorAll("#evEarn .fe-erow:not(.fu-head)")) {
          const use = r.querySelector(".fe-etk use");
          rows[r.dataset.t] = {
            title: r.getAttribute("title") || "",
            glyph: use ? use.getAttribute("href") : null,
            glyphCls: use ? use.parentNode.getAttribute("class") : null,
            realized: r.dataset.realized,
            realizedGlyph: (r.querySelector(".ui-dash .ui-state") || {}).dataset?.state || null,
          };
        }
        const legend = [...document.querySelectorAll("#evWeek .fe-legend .ui-key b")].map((b) => Number(b.textContent));
        const weekChips = document.querySelectorAll("#evWeek .fe-chip").length;
        const weekBars = [...document.querySelectorAll("#evWeek .fe-chip-bar")].map((b) => b.style.width);
        const earnCard = document.getElementById("evEarnCard");
        const silentEarn = document.querySelector("#evEarn .ui-silent");
        const week = document.querySelector("#evWeek .fe-week");
        const stale = document.getElementById("evStale");
        return {
          status: { text: document.getElementById("evStatus").textContent.trim(), kind: document.getElementById("evStatus").dataset.empty || null },
          earnState: earnCard.dataset.state || null,
          silentGlyph: silentEarn ? silentEarn.querySelector("use").getAttribute("href") : null,
          modules: [...document.querySelectorAll(".fd-mod")].map((m) => m.dataset.state || null),
          rows, legend, weekChips, weekBars,
          weekOver: week ? week.scrollWidth - week.clientWidth : null,
          pageOver: document.documentElement.scrollWidth - window.innerWidth,
          stale: stale ? { hidden: stale.hidden } : null,
          weekDays: [...document.querySelectorAll("#evWeek .fe-col:not(.fe-labels) .fe-dh span")].map((n) => n.textContent),
          nextBadges: [...document.querySelectorAll("#evWeek .fe-next")].map((n) => n.textContent),
          noMacro: [...document.querySelectorAll("#evWeek .fe-c-macro")].map((n) => ({ none: n.querySelector(".fe-none") !== null, text: (n.querySelector(".fe-none") || {}).textContent || "", filled: n.childElementCount > 0 })),
        };
      });
      read.about = await disclose(page, "#evAboutSlot .ui-info");
      read.earnPop = await page.evaluate(async () => {
        const b = document.querySelector("#evEarnCard .ui-info");
        if (!b) return null;
        b.click();
        await new Promise((r) => setTimeout(r, 30));
        const pop = document.getElementById("fxPop");
        const d = pop && pop.querySelector("details.fe-how");
        const out = pop ? {
          lead: (pop.querySelector(".ui-lead") || {}).textContent || "",
          dts: [...pop.querySelectorAll("dt")].map((n) => n.textContent),
          dds: [...pop.querySelectorAll("dd")].map((n) => n.textContent),
          how: d ? { open: d.open, summary: d.querySelector("summary").textContent, paras: d.querySelectorAll("p").length } : null,
          fits: pop.scrollHeight <= pop.clientHeight,
        } : null;
        window.FlowsUI.closeInfo();
        return out;
      });
      read.stalePop = read.stale && !read.stale.hidden ? await disclose(page, "#evStale") : null;
      read.why = await disclose(page, "#evEarn .ui-silent button");
      await page.close();
      return { ...read, errors };
    };

    for (const width of [2560, 1440, 390, 320]) {
      const r = await render(CAL, { width, css: true });
      deep(r.errors, [], `[${width}] the calendar renders without throwing`);
      ok(r.weekOver !== null && r.weekOver <= 1,
         `[${width}] the week grid fits its module (${r.weekOver}px over): the days are laid out in ` +
         `the width they are given, never squeezed past it or scrolled out of sight`);
      ok(r.pageOver <= 1, `[${width}] and the page does not scroll sideways (${r.pageOver}px)`);
    }
    const wide = await render(CAL, { width: 2560, css: true });

    eq(wide.rows.LONG.glyph, "#g-up",
       "a name on the long side of the board wears the up triangle, apex above its base (▲)");
    ok(/is-long/.test(wide.rows.LONG.glyphCls), "classed long, so it takes the up colour");
    eq(wide.rows.SHORT.glyph, "#g-down",
       "and a short name the down triangle (▼) — two shapes, not two fills: a mark that " +
       "differs by hue alone is one mark in greyscale, and the side the board took is the " +
       "one fact this glyph exists to carry");
    eq(wide.rows.GATE.glyph, "#g-shield", "a gated name wears the shield, a third shape");

    ok(wide.weekChips >= 1 && wide.weekChips < CAL.rows.length,
       `the week draws ${wide.weekChips} of the ${CAL.rows.length} names in the window, so a legend that counted ` +
       "the window instead of the week could not pass the next assertion");
    eq(wide.legend.reduce((a, b) => a + b, 0), wide.weekChips,
       `and the week's legend counts sum to the ${wide.weekChips} names the week draws: every drawn name sits in ` +
       "exactly one stage, and a count whose population is not the grid above it is the bare count the lane " +
       "labels used to be refused for");
    ok(wide.legend.every((v) => v > 0), "and no key is printed for a stage the week does not draw");
    ok(wide.weekBars.includes("100%"),
       `the implied-move bars are scaled to the largest move the week draws (${wide.weekBars.join(", ")}), ` +
       "not to a larger one reported weeks out and drawn nowhere in this module");

    ok(/0s: no sessions left to price/.test(wide.rows.ZERO.title),
       "a name with no sessions left states 0s — a measured horizon of zero SESSIONS, with its " +
       "unit attached so it can never be read as a zero move");
    ok(/not measured for this name/.test(wide.rows.NOIV.title),
       "a name with no implied volatility says its priced move was not measured");
    ok(/not published for this row, and not zero/.test(wide.rows.NOEV.title),
       "and a row that published neither keeps its own sentence");
    eq(new Set([wide.rows.ZERO.title, wide.rows.NOIV.title, wide.rows.NOEV.title].map((t) => t.split(" · ")[2])).size, 3,
       "three absences, three statements: the priced move now rides with each row's detail, " +
       "and none of the three collapses into another");
    ok(/5\.67% priced over/.test(wide.rows.LONG.title),
       "and a row that has a priced move still carries it, in per cent: 30% implied volatility over nine sessions, " +
       "Labor Day not among them");

    for (const t of Object.keys(wide.rows)) {
      eq(wide.rows[t].realized, "pending",
         `[${t}] with no past-report history on the payload, the typical move is PENDING, not empty`);
      eq(wide.rows[t].realizedGlyph, "pending",
         `[${t}] and the slot shows the em dash with the pending glyph rather than a zero or a blank`);
    }

    ok(/Built/.test(wide.about || "") && /2026-09-05 04:28 TRT/.test(wide.about || ""),
       `the built instant is a Turkiye time stamp and names its zone, in the page's own disclosure: ` +
       `"${String(wide.about).slice(0, 120)}"`);
    ok(!/\d+\/\d+\/\d{4}/.test(wide.about || ""),
       "and no slashed locale date survives anywhere in it");

    ok(wide.earnPop && /^Names reporting inside the window, nearest first\./.test(wide.earnPop.lead) &&
       wide.earnPop.lead.length < 140 && wide.earnPop.lead.split(/(?<=\.)\s+/).every((t) => t.split(/\s+/).length <= 14),
       `the Earnings popover opens on one short lead of sentences of at most 14 words: "${wide.earnPop && wide.earnPop.lead}"`);
    ok(wide.earnPop && wide.earnPop.dts.includes("Typical") && !wide.earnPop.dts.includes("Hit"),
       "it defines Typical beside the counts, and Hit only when the payload carries the history rule");
    ok(wide.earnPop && wide.earnPop.how === null, "with no notes on the payload there is no fold to open and no empty one is drawn");
    const noted = await render({ ...CAL, notes: EVENTS_NOTES, historyRule: "Long one-day straddles opened at the close before each report." }, { css: true });
    ok(noted.earnPop && noted.earnPop.dts.includes("Hit") && noted.earnPop.dts.includes("Typical"),
       "with the history rule on the payload Hit is defined beside Typical");
    ok(noted.earnPop && noted.earnPop.how && noted.earnPop.how.open === false && noted.earnPop.how.summary === "How it is measured" && noted.earnPop.how.paras === 4,
       `the payload's own notes are kept behind one closed How it is measured fold (${noted.earnPop && noted.earnPop.how && noted.earnPop.how.paras} paragraphs of four)`);
    ok(noted.earnPop && noted.earnPop.lead === wide.earnPop.lead, "and the lead above it is the same short one");
    ok(wide.earnPop && wide.earnPop.fits, "and the popover does not scroll inside its own box");

    ok(wide.earnPop && wide.earnPop.dts.includes("Sun, moon") && wide.earnPop.dds[wide.earnPop.dts.indexOf("Sun, moon")] === "before the open, after the close, where the feed states it",
       "the Earnings popover says what the sun and the moon beside a name mean, where the feed states a time");
    const TIMED = { ...CAL, earningsCalendar: { status: "ok", tonight: { rows: [{ t: "LONG", when: "postmarket" }, { t: "SHORT", when: "premarket" }, { t: "GATE", when: "unknown" }] } } };
    const timed = await render(TIMED, { width: 2560, css: true });
    deep(timed.errors, [], "the earnings rows render with stated times without throwing");
    ok(/ reports [^\u00b7]* after the close \u00b7 priced /.test(timed.rows.LONG.title), "a name the feed calendar says reports after the close says so in its row title: " + timed.rows.LONG.title);
    ok(/ reports [^\u00b7]* before the open \u00b7 priced /.test(timed.rows.SHORT.title), "and one before the open says that: " + timed.rows.SHORT.title);
    ok(!/before the open|after the close/.test(timed.rows.GATE.title), "a time the feed does not state adds no words");
    ok(!/before the open|after the close/.test(timed.rows.OPEN.title), "nor does a name with no calendar row");
    eq(timed.rows.LONG.title.split(" \u00b7 ").length, wide.rows.LONG.title.split(" \u00b7 ").length, "and the title keeps its segments, the time riding inside the date's");
    const SRCE = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
    const TIME_JS = '(when === "premarket" ? " before the open" : when === "postmarket" ? " after the close" : "")';
    ok(SRCE.split(TIME_JS).length === 2, "the planted builds change the page exactly once");
    for (const [title, js, caught] of [
      ["the two phrases swapped", SRCE.replace(TIME_JS, () => '(when === "premarket" ? " after the close" : when === "postmarket" ? " before the open" : "")'), (r) => !/after the close/.test(r.LONG.title)],
      ["the time said for an unstated one too", SRCE.replace(TIME_JS, () => '(when === "premarket" ? " before the open" : " after the close")'), (r) => /after the close/.test(r.GATE.title)],
      ["no time in the title", SRCE.replace(TIME_JS, () => '""'), (r) => !/after the close/.test(r.LONG.title)],
    ]) {
      const bad = await render(TIMED, { width: 2560, css: true, js });
      ok(caught(bad.rows), "PLANTED WRONG BUILD, " + title + ": the titles differ from the real page's");
    }
    const noFact = await render(CAL, { width: 2560, css: true, js: SRCE.replace('["Sun, moon", "before the open, after the close, where the feed states it"],', () => "") });
    ok(!noFact.earnPop.dts.includes("Sun, moon"), "PLANTED WRONG BUILD, the sun and moon fact deleted: the popover differs from the real page's");

    const pending = await render({ status: "pending" }, { css: true });
    const quiet = await render(
      buildEvents([], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE }), { css: true });
    const unreadable = await render(CAL, { mode: "parse", css: true });
    const failed = await render(CAL, { mode: "http", css: true });

    const kinds = {
      pending: pending.status.kind, quiet: quiet.status.kind,
      unreadable: unreadable.status.kind, failed: failed.status.kind,
    };
    deep(kinds, { pending: "pending", quiet: "quiet", unreadable: "unreadable", failed: "failed" },
         `each silence names itself on the status line (${JSON.stringify(kinds)})`);
    const states = {
      pending: pending.earnState, quiet: quiet.earnState,
      unreadable: unreadable.earnState, failed: failed.earnState,
    };
    deep(states, { pending: "pending", quiet: "quiet", unreadable: "withheld", failed: "unavailable" },
         `and the module wears the matching glyph state (${JSON.stringify(states)}): a key the ` +
         "pipeline has not written is pending, a measured emptiness is quiet, bytes that do not " +
         "parse are withheld, and a request that never landed is unavailable");
    eq(new Set(Object.values(states)).size, 4, "four states, four marks — not one hairline for all of them");
    const glyphs = [pending, quiet, unreadable, failed].map((r) => r.silentGlyph);
    eq(new Set(glyphs).size, 4,
       `and four different glyphs in the stand-in itself (${glyphs.join(", ")}), so the state is ` +
       "legible without the colour and without the sentence");
    for (const [name, r] of [["pending", pending], ["unreadable", unreadable], ["failed", failed]]) {
      ok(r.modules.every((m) => m === states[name]),
         `[${name}] every module on the page shares that one state (${r.modules.join(", ")}) — ` +
         "a page whose surfaces disagree about which silence it is in has told the reader nothing");
    }

    ok(/does not parse/.test(unreadable.status.text),
       `the unreadable state says the bytes do not parse: "${unreadable.status.text}"`);
    ok(!/[Rr]efresh/.test(unreadable.status.text),
       "and offers no refresh, because the bytes are in the store and a refresh fetches " +
       "the same ones — the remedy that exists is the next run, and it says so");
    ok(/Unexpected end of JSON input/.test(unreadable.status.text),
       "the parser's own words are still carried, for whoever has to fix the publish");
    ok(/does not parse/.test(unreadable.why || ""),
       "and the module's own Why opens the same sentence");
    ok(/Refresh to try again/.test(failed.status.text),
       `a request that never landed DOES keep the refresh: "${failed.status.text}"`);
    ok(/HTTP 503/.test(failed.status.text), "with the status the transport actually returned");
    ok(/did not parse/.test(unreadable.about || "") && /could not be fetched/.test(failed.about || ""),
       "and the page's own disclosure fails the same way the numbers did, in the same words");

    ok(!/notes block/.test(pending.about || ""),
       "a pending key does not describe the absence of a run as a published payload with a " +
       "hole in it");
    ok(/has not published this key yet/.test(pending.status.text),
       "and says what is actually true: the run has not happened");
    ok(/carries no notes block/.test(quiet.about || "") ||
       Object.keys(EVENTS_NOTES).some((k) => (quiet.about || "").includes(String(EVENTS_NOTES[k]).slice(1, 40))),
       "while a quiet payload — published, measured, empty — still explains itself, in the " +
       "pipeline's own notes or in the sentence that says its notes are not on it");
    ok(!/Method/.test(pending.about || ""),
       "and the pending one carries no method section at all, because nothing was published to explain");

    const noNotes = { ...CAL };
    delete noNotes.notes;
    const bare = await render(noNotes);
    ok(/carries no notes block/.test(bare.about || ""),
       "a payload that arrived and parsed without a notes block says so in its disclosure");
    ok(!/unexplained/.test(bare.about || ""),
       "and does not call the readings unexplained: they were measured, and it is the method " +
       "behind them that is missing");

    const HOUR = 3600000;
    const WED = Date.parse("2026-10-07T15:00:00Z");
    const old3 = await render(CAL, { now: WED, updatedAt: WED - 72 * HOUR });
    eq(old3.stale && old3.stale.hidden, false, "a calendar written three days ago raises the stale pill");
    ok(/last written 3 days ago/.test(old3.stalePop || ""),
       `whose disclosure counts in whole days: "${String(old3.stalePop).slice(0, 80)}…"`);
    ok(/3 days ago — these counts are that run's, not today's/.test(old3.status.text),
       `and the status sentence carries the qualifier ON the day counts it qualifies ` +
       `("${old3.status.text.slice(-90)}")`);

    const old1 = await render(CAL, { now: WED, updatedAt: WED - 34 * HOUR });
    ok(/last written 1 day ago/.test(old1.stalePop || ""),
       `one day is "1 day", not "1 day(s)": "${String(old1.stalePop).slice(0, 60)}…"`);
    ok(!/day\(s\)/.test(String(old1.stalePop) + old1.status.text),
       "and no parenthesised plural is left anywhere in the pair");
    const MON = Date.parse("2026-10-05T15:01:00Z");
    const weekend = await render(CAL, { now: MON, updatedAt: Date.parse("2026-10-03T00:30:00Z") });
    eq(weekend.stale && weekend.stale.hidden, true,
       "A CALENDAR WRITTEN FRIDAY EVENING IS STILL CURRENT ON MONDAY MORNING: 62 hours of weekend is not a missed run, so no stale pill (the owner saw one on 2026-10-05)");
    const BEFORE = Date.parse("2026-08-25T15:00:00Z");
    const LATE = Date.parse("2026-08-28T15:00:00Z");
    const early = await render(CAL, { now: BEFORE, updatedAt: BEFORE - HOUR });
    eq(early.weekDays.join(","), "Aug 26,Aug 27,Aug 28,Aug 31,Sep 1", "before the run's day zero the week lists its five sessions");
    eq(early.nextBadges.join(","), "Next", "and the first of them is badged Next");
    const late = await render(CAL, { now: LATE, updatedAt: LATE - HOUR });
    eq(late.weekDays.join(","), "Aug 28,Aug 31,Sep 1", "TWO DAYS INTO A STALE CALENDAR THE WEEK DROPS ITS PAST DAYS instead of listing Wednesday and Thursday as the week ahead");
    eq(late.nextBadges.join(","), "Today", "and the session whose day it is reads Today, never Next, and no day that has gone carries a badge");
    ok(late.noMacro.length === 3 && late.noMacro.every((m) => !m.none || m.text === "\u2014"), "a macro cell with no print is the em dash placeholder, never other text");
    const plantedSrc = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
    ok(/d === nowDay \? "Today" : "Next"/.test(plantedSrc) && /allDays\.filter\(\(d\) => d >= nowDay\)/.test(plantedSrc), "the two guards are in the served source, so a build without either is the failure this block names");
    const missed = await render(CAL, { now: Date.parse("2026-10-06T03:00:00Z"), updatedAt: Date.parse("2026-10-03T00:30:00Z") });
    eq(missed.stale && missed.stale.hidden, false, "while the same calendar once Monday's run is overdue (after 02:00 UTC Tuesday) raises it");
    eq(wide.stale && wide.stale.hidden, true, "while a fresh payload raises no pill");
    ok(!/that run's, not today's/.test(wide.status.text),
       "and adds no qualifier, so the day counts are stated flat only when they ARE today's");

    const NEXT_ORIGIN = "2026-08-25";
    const nextCal = buildEvents([nameAt("NXT", plusDays(NEXT_ORIGIN, 9))], { gateOrigin: NEXT_ORIGIN, sessionDate: SESSION_DATE });
    eq(nextCal.gateOrigin, NEXT_ORIGIN, "a calendar whose origin is the session after its session date");
    const nextRead = await render(nextCal, { width: 1440 });
    ok(/prices are the 2026-08-24 session's closes; day counts start at Aug 25(\.| \u00b7|$)/.test(nextRead.status.text),
       `the status line says day counts start at the origin's date: "${nextRead.status.text.slice(-90)}"`);
    ok(!/run's own session date|earnings gate|every day count is measured/.test(nextRead.status.text),
       "and drops the clause that called the next session the run's own session date");
    const STATUS_SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
    const STATUS_FROM = 'day counts start at " + (go ? F.day(go) : "the run\'s date")';
    ok(STATUS_SRC.split(STATUS_FROM).length === 2, "the planted status builds change the page exactly once");
    const oldStatus = 'every day count is measured from " + (go ? go + ", the run\'s own session date and the origin the earnings gate used" : "the run\'s own session date")';
    const oldRead = await openEvents(browser, nextCal, { width: 1440, js: STATUS_SRC.replace(STATUS_FROM, () => oldStatus) });
    const oldText = await oldRead.page.evaluate(() => document.getElementById("evStatus").textContent);
    await oldRead.page.close();
    ok(/run's own session date/.test(oldText) && !/day counts start at Aug 25/.test(oldText),
       "PLANTED WRONG BUILD, the old clause: the wording assertions above fail on it");
    const rawStatus = await openEvents(browser, nextCal, { width: 1440, js: STATUS_SRC.replace(STATUS_FROM, () => 'day counts start at " + (go ? go : "the run\'s date")') });
    const rawText = await rawStatus.page.evaluate(() => document.getElementById("evStatus").textContent);
    await rawStatus.page.close();
    ok(!/day counts start at Aug 25/.test(rawText) && /day counts start at 2026-08-25/.test(rawText),
       "PLANTED WRONG BUILD, the date left as an ISO string: the date assertion above fails on it");
  } finally {
    await browser.close();
  }
}


{
  const CAL = buildEvents([
    nameAt("NEWA", plusDays(GATE_ORIGIN, 1)),
    nameAt("NEWB", plusDays(GATE_ORIGIN, 2)),
    nameAt("OLDC", plusDays(GATE_ORIGIN, 3)),
    nameAt("THIN", plusDays(GATE_ORIGIN, 4)),
    nameAt("EDGE", plusDays(GATE_ORIGIN, 5)),
  ], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  const digest = (mv, em) => ({ status: "ok", n: 8, r: 1.2, beat: 0.5, hit: 0.625, drift: 0.01, mv, em });
  CAL.history = {
    NEWA: digest(0.0432, 0.0611),
    NEWB: digest(0.0226, null),
    OLDC: { status: "ok", n: 8, r: 0.9, beat: 0.25, hit: 0.375, drift: null },
    THIN: { status: "thin", reason: "few", n: 2 },
    EDGE: historyDigest({ status: "ok", n: 8, medianRatio: 1.1, beat: 0.5, ls1dHit: 0.5, drift: 0.01,
      medianAbsMove: 0.0234513, impliedNext: { em: 0.0755275 } }),
  };
  const cx = { OLDC: { ticker: "OLDC", earnings: { status: "ok", medianAbsMove: 0.0178, ls1dHit: 0.375, impliedNext: { em: 0.0733 } } } };
  const browser = await chromium.launch();
  try {
    const read = async (payload) => {
      const { page, errors } = await openEvents(browser, payload, { width: 1440, css: true, cx });
      await page.waitForFunction(() => {
        const r = document.querySelector('#evEarn .fe-erow[data-t="OLDC"]');
        return r && r.dataset.realized !== "pending";
      }, null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(100);
      const out = await page.evaluate(() => {
        const rows = {};
        for (const r of document.querySelectorAll("#evEarn .fe-erow:not(.fu-head)")) {
          const v = r.querySelectorAll(".fu-v");
          rows[r.dataset.t] = { realized: r.dataset.realized, implied: v[0] ? v[0].textContent : null, typical: v[1] ? v[1].textContent : null,
            hit: v[2] ? v[2].textContent : null, real: !!r.querySelector(".fe-pair .is-real") };
        }
        return { rows, asked: window.__asked.slice() };
      });
      await page.close();
      return { ...out, errors };
    };
    const got = await read(CAL);
    deep(got.errors, [], `the lane renders from the payload's digest without throwing (${got.errors[0] || "clean"})`);
    deep(got.asked.filter((u) => /card-x/.test(u)), ["/api/flows/card-x?t=OLDC"],
      `the page asks card-x only for the one ok name whose digest predates the median and implied fields ` +
      `(${got.asked.join(", ") || "none"}); the two names the digest already carries cost no request, and the thin name none`);
    eq(got.rows.NEWA.realized, "ok", "a digest carrying mv paints the typical move as measured, not pending");
    eq(got.rows.NEWA.typical, "\u00b14.3%", "the typical move is the digest's median absolute move");
    eq(got.rows.NEWA.implied, "\u00b16.1%",
      "and the implied move is the digest's em, ahead of the row's own implied move to the next expiry (5.0%)");
    eq(got.rows.NEWA.hit, "63%", "the hit share rides on the same digest");
    ok(got.rows.NEWA.real, "and the gray bar is drawn");
    eq(got.rows.NEWB.typical, "\u00b12.3%", "a digest with a median but no implied move still paints the median");
    eq(got.rows.NEWB.implied, "\u00b15.0%", "and falls back to the row's implied move, as the card-x read did when impliedNext was absent");
    eq(got.rows.OLDC.realized, "ok", "an old digest without the fields still fills from the per-name read");
    eq(got.rows.OLDC.typical, "\u00b11.8%", "with the card's median move");
    eq(got.rows.OLDC.implied, "\u00b17.3%", "and the card's implied move");
    eq(got.rows.THIN.realized, "quiet", "a thin digest stays quiet, with no request");
    eq(got.rows.EDGE.typical, "\u00b12.3%",
      "a median of 0.0234513 read through the real digest paints \u00b12.3%, the tenth the unrounded card-x value gives, not the \u00b12.4% a four-place digest showed");
    eq(got.rows.EDGE.implied, "\u00b17.6%",
      "and an implied move of 0.0755275 paints \u00b17.6%, not the \u00b17.5% a four-place 0.0755 showed");

    const old = JSON.parse(JSON.stringify(CAL));
    for (const t of ["NEWA", "NEWB"]) { delete old.history[t].mv; delete old.history[t].em; }
    const back = await read(old);
    deep(back.asked.filter((u) => /card-x/.test(u)).sort(),
      ["/api/flows/card-x?t=NEWA", "/api/flows/card-x?t=NEWB", "/api/flows/card-x?t=OLDC"],
      "a payload written before the fields existed falls back to one read per ok name, as before");
    eq(back.rows.NEWA.realized, "pending", "and a name whose card has not been published reads pending, not a zero");
    eq(back.rows.OLDC.typical, "\u00b11.8%", "while a name whose card answers fills from it");
  } finally {
    await browser.close();
  }
}


{
  const print = (at, event, extra = {}) => ({ at, day: at.slice(0, 10), sd: 1, event, type: "report", tag: null,
    prev: 1.1, prevRaw: "1.1%", forecast: -0.3, forecastRaw: "-0.3%", period: "August", ...extra });
  const A = print(GATE_ORIGIN + "T12:30:00.000Z", "Durable Goods");
  const B = print(GATE_ORIGIN + "T14:00:00.000Z", "New Home Sales", { prevRaw: "607000", forecastRaw: "620000" });
  const CAL = buildEvents([nameAt("WEEK", plusDays(GATE_ORIGIN, 1))], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  CAL.macro = { status: "ok", rows: [A, { ...A }, B, { ...B }], seen: 4, past: 0 };
  CAL.catalysts = { status: "ok", rows: [] };
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      const { page, errors } = await openEvents(browser, CAL, { width, css: true });
      const r = await page.evaluate(() => ({
        weekState: document.getElementById("evWeekCard") ? document.getElementById("evWeekCard").dataset.state || null : null,
        lanes: [...document.querySelectorAll("#evWeek .fe-lane > span:first-child")].map((n) => n.textContent),
        divCells: document.querySelectorAll("#evWeek .fe-c-div").length,
        macroRows: document.querySelectorAll("#evMacro .fe-mrow:not(.fu-head)").length,
        weekMacro: document.querySelectorAll("#evWeek .fe-c-macro > :not(.fe-none)").length,
        forecast: (document.querySelector("#evMacro .fe-mrow:not(.fu-head) .fu-strong") || {}).textContent,
        heads: [...document.querySelectorAll("#evMacro .fe-mrow.fu-head span")].map((e) => [e.textContent, e.title]),
        listTimes: [...document.querySelectorAll("#evMacro .fe-mrow:not(.fu-head) .fe-edate small")].map((n) => n.textContent.trim()),
        weekTimes: [...document.querySelectorAll("#evWeek .fe-c-macro .fe-time")].map((n) => n.textContent.trim()),
        text: document.getElementById("evMacro").textContent + document.getElementById("evWeek").textContent,
        over: document.documentElement.scrollWidth - window.innerWidth,
      }));
      deep(r.listTimes, ["15:30", "17:00"], `[${width}] a print given as 12:30 and 14:00 UTC reads 15:30 and 17:00 in the list, the zone named once in the lead`);
      deep(r.weekTimes, ["15:30", "17:00"], `[${width}] and the same in the week`);
      ok(!/\b(AM|PM|ET)\b/.test(r.text), `[${width}] with no Eastern clock on the page`);
      deep(errors, [], `[${width}] the week renders with no ex-dividend producer and without throwing`);
      deep(r.lanes, ["Macro", "Earnings", "FDA"],
        `[${width}] a week with no ex-dividend rows draws no ex-dividend lane: no run reads the feed's dividends ` +
        "route on this plan, and a permanently unavailable lane dragged the whole module onto the unavailable glyph");
      eq(r.divCells, 0, `[${width}] and no empty cell per day stands in for it`);
      ok(r.weekState !== "unavailable", `[${width}] so the module is not marked unavailable for a lane with no producer (${r.weekState})`);
      eq(r.macroRows, 2, `[${width}] the feed's doubled prints are drawn once each in the Macro list`);
      eq(r.weekMacro, 2, `[${width}] and once each in the week`);
      eq(r.forecast, "\u22120.3%", `[${width}] and a negative raw forecast keeps the true minus sign`);
      deep(r.heads.filter(([t]) => t === "Forecast" || t === "Prior"), [["Forecast", "Consensus forecast"], ["Prior", "Previous reading"]],
        `[${width}] the Forecast and Prior headers carry their definitions where the lead no longer does`);
      ok(r.over <= 1, `[${width}] and nothing overflows (${r.over}px)`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

{
  const print = (at, event, extra = {}) => ({ at, day: at.slice(0, 10), sd: 1, event, type: "report", tag: null, period: "August", ...extra });
  const CAL = buildEvents([nameAt("WEEK", plusDays(GATE_ORIGIN, 1))], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  CAL.macro = { status: "ok", seen: 3, past: 0, rows: [
    print(GATE_ORIGIN + "T12:30:00.000Z", "Initial Jobless Claims", { prevRaw: "199000", forecastRaw: null }),
    print(GATE_ORIGIN + "T14:00:00.000Z", "Housing Starts", { prevRaw: "1300000", forecastRaw: "1250000" }),
    print(GATE_ORIGIN + "T15:00:00.000Z", "Consumer Credit", { prevRaw: "-12500", forecastRaw: "0.4%" }),
  ] };
  CAL.catalysts = { status: "ok", rows: [] };
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      const { page, errors } = await openEvents(browser, CAL, { width, css: true });
      const rows = await page.evaluate(() => [...document.querySelectorAll("#evMacro .fe-mrow:not(.fu-head)")].map((r) => {
        const v = r.querySelectorAll(".fu-v");
        return [...v].map((c) => ({ text: c.textContent.trim(), title: c.getAttribute("title"), aria: c.getAttribute("aria-label") }));
      }));
      eq(rows.length, 3, `[${width}] three prints are listed`);
      eq(rows[0][0].text, "—", `[${width}] a print with no consensus shows the em dash`);
      ok(/no consensus/i.test(rows[0][0].title || "") && /no consensus/i.test(rows[0][0].aria || ""), `[${width}] AND SAYS WHY: the feed calendar carries no consensus for it (${JSON.stringify(rows[0][0])})`);
      eq(rows[0][1].text, "199K", `[${width}] a raw integer prior of 199000 is grouped as 199K`);
      eq(rows[0][1].title, "199000", `[${width}] with the feed's own text kept in the title`);
      deep([rows[1][0].text, rows[1][1].text], ["1.25M", "1.30M"], `[${width}] and millions read 1.25M and 1.30M, not 1250000 and 1300000`);
      deep([rows[2][0].text, rows[2][1].text], ["0.4%", "−12.5K"], `[${width}] a percent stays as the feed wrote it and a negative integer keeps the true minus`);
      deep(errors, [], `[${width}] no page error`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

{
  const NEXT_CAL = buildEvents([nameAt("WEEKX", plusDays(GATE_ORIGIN, 1))], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  const browser = await chromium.launch();
  try {
    const marks = async (now) => {
      const { page, errors } = await openEvents(browser, NEXT_CAL, { now });
      const r = await page.evaluate(() => ({
        marks: [...document.querySelectorAll("#evWeek .fe-next")].map((n) => n.textContent),
        cols: document.querySelectorAll("#evWeek .fe-col:not(.fe-labels)").length,
      }));
      await page.close();
      return { ...r, errors };
    };
    const onDay = await marks(Date.parse(GATE_ORIGIN + "T15:00:00Z"));
    deep(onDay.errors, [], "the week renders on the gate day");
    deep(onDay.marks, ["Today"], "on a session day exactly that day reads Today and no other column is marked");
    const before = await marks(Date.parse("2026-08-20T15:00:00Z"));
    deep(before.marks, ["Next"], "before the first session in the list the first upcoming day alone reads Next");
    const past = await marks(Date.parse("2026-12-01T15:00:00Z"));
    deep(past.marks, [], "when every listed day is already past no column reads Today or Next");
    ok(past.cols > 0, "and the past days are still drawn");
  } finally {
    await browser.close();
  }
}

{
  const base = buildEvents([nameAt("WEEK", plusDays(GATE_ORIGIN, 1))], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  base.earningsCalendar = { status: "ok", reaction: { status: "ok", n: 1, medianRatio: 1.1, beat: 0.5, rows: [["RAA", 0.08, 0.05, 1.6]] } };
  const withRecent = (recent) => ({ ...JSON.parse(JSON.stringify(base)), recent });
  const OK = { status: "ok", asOf: SESSION_DATE, within: 5, hz: 21, n: 8, counts: [3, 2], cut: [], unstated: 1, older: 2,
    rows: [["RAA", 0.0821, 2.14], ["RBB", -0.0412, -1.18], ["RCC", null, null]], laterRows: [["RDD", 2, 0], ["REE", 4, 1]] };
  const browser = await chromium.launch();
  try {
    const read = async (payload, width = 1440, js = null) => {
      const { page, errors } = await openEvents(browser, payload, { width, css: true, js });
      const out = await page.evaluate(() => {
        const box = document.querySelector("#evReact .fe-recent");
        if (!box) return null;
        const tiles = [...box.querySelectorAll(".ui-metric")].map((m) => [m.querySelector(".ui-metric-l").textContent, m.querySelector(".ui-metric-n") ? m.querySelector(".ui-metric-n").textContent : null, (m.querySelector(".ui-metric-s") || {}).textContent || null]);
        const rowsOf = (label) => [...box.querySelectorAll('[aria-label^="' + label + '"] a.fe-rrow')].map((a) => [a.querySelector("b").textContent, ...[...a.querySelectorAll(".fu-v")].map((v) => v.textContent), a.getAttribute("href"), a.getAttribute("title")]);
        const tail = document.querySelector('#evReact > .fe-beyond[aria-label^="Names that reacted two or more"]');
        const lead = box.firstElementChild;
        return { lead: lead ? [lead.tagName, lead.className, lead.textContent, lead.getAttribute("aria-label")] : null, tails: document.querySelectorAll('#evReact > .fe-beyond[aria-label^="Names that reacted two or more"]').length, tiles, rows: rowsOf("Names in their reaction session"), later: tail ? [...tail.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("title")]) : null, tail: tail ? tail.textContent.replace(/\s+/g, " ").trim() : null, cells: [...box.querySelectorAll("a.fe-rrow")].map((a) => { const v = [...a.querySelectorAll(".fu-v")].pop(); return [v.textContent, v.getAttribute("title"), v.getAttribute("aria-label")]; }), head: [...box.querySelectorAll(".fu-head")].map((h) => h.textContent.replace(/\s+/g, " ").trim()), silent: [...box.querySelectorAll(".ui-silent")].map((x) => x.textContent.replace(/\s+/g, " ").trim()), overflow: document.scrollingElement.scrollWidth > innerWidth, text: box.innerText };
      });
      if (out && out.silent.length) out.why = await disclose(page, "#evReact .fe-recent .ui-silent button");
      await page.close();
      return { box: out, errors };
    };
    const subsOf = async (payload, js = null) => {
      const { page, errors } = await openEvents(browser, payload, { width: 1440, css: true, js });
      const out = await page.evaluate(() => [...document.querySelectorAll("#evReact p.fe-sub")].map((p) => [p.textContent, p.parentElement.id, p.nextElementSibling ? p.nextElementSibling.className : null, p.nextElementSibling ? p.nextElementSibling.textContent.replace(/\s+/g, " ").trim() : null]));
      await page.close();
      return { subs: out, errors };
    };
    const ok1 = await read(withRecent(OK));
    deep(ok1.errors, [], "the reaction tab renders the reacted-lately block without throwing");
    deep(ok1.box.tiles.map((t) => [t[0], t[1], t[2]]), [["Reaction session", "3", null], ["Reacted one session ago", "2", null], ["Report time not stated", "1", null]], "it counts the names by the Moves page's own labels, the three counts adding to the names that reacted lately, and a measured zero is printed as 0");
    deep(ok1.box.rows.map((r) => r.slice(0, 4)), [["RAA", "+8.2%", "+2.1", "/flows/ticker/?t=RAA"], ["RBB", "−4.1%", "−1.2", "/flows/ticker/?t=RBB"], ["RCC", "—", "—", "/flows/ticker/?t=RCC"]],
      "and lists the names that reacted on the session in the payload's order, the move in per cent and in typical days, each a link to its ticker, a move not read as a dash");
    ok(/typical days/.test(ok1.box.rows[0][4]) && /no typical day published/.test(ok1.box.rows[2][4]), "a name with no typical day says so in its title, never a zero");
    deep(ok1.box.cells.map((c) => [c[0], c[1], c[2]]), [["+2.1", null, null], ["\u22121.2", null, null], ["\u2014", "No typical day published.", "None: No typical day published."]],
      "a name with a typical-day figure keeps its figure with no label, and the one with none prints the dash with its reason in the title and the accessible name");
    deep(ok1.box.later.map((r) => [r[0], r[1]]), [["RDD", "/flows/ticker/?t=RDD"], ["REE", "/flows/ticker/?t=REE"]], "the names that reacted two to five sessions ago are one line of links, grouped by age, with no move beside them since the move on their reaction day is not in the universe");
    ok(/^Reacted 2\u20135 sessions ago, with the move on their reaction day not carried here\. 2 sessions: RDD \u00b7 4 sessions: REE \(time not stated\)$/.test(ok1.box.tail), "worded as the range it covers and the reason there is no move, and a name whose report time is not stated says so beside it: " + ok1.box.tail);
    ok(/reacted 2 sessions ago$/.test(ok1.box.later[0][2]), "each name's title says its age");
    ok(/reacted 4 sessions ago, report time not stated, so it may be one session older$/.test(ok1.box.later[1][2]), "and a name whose time is not stated says in its title that its age is the later of two");
    deep(ok1.box.lead, ["P", "fe-sub", "Reacted lately", null], "the reacted-lately block opens on one short heading with no label, before its three counts");
    const both = await subsOf(withRecent(OK));
    deep(both.errors, [], "the two headings render without throwing");
    deep(both.subs.map((x) => x[0]), ["Reacted lately", "Realized against the priced move"], "the Reaction tab names its two blocks, so they do not read as one table");
    ok(/ui-metrics/.test(both.subs[0][2]) && /Reaction session/.test(both.subs[0][3]), "the first heading sits directly above the day-move counts");
    ok(both.subs[1][1] === "evReact" && /ui-metrics/.test(both.subs[1][2]) && /Realized ÷ implied/.test(both.subs[1][3]), "and the second directly above the Realized ÷ implied tiles");
    eq(ok1.box.tails, 1, "the headings carry no label, so the tail of older names is still the one labelled line");
    const noRecent = await subsOf(JSON.parse(JSON.stringify(base)));
    deep(noRecent.subs.map((x) => x[0]), ["Realized against the priced move"], "with no reacted-lately block only the second heading is drawn");
    const silentReact = JSON.parse(JSON.stringify(withRecent(OK)));
    silentReact.earningsCalendar.reaction = { status: "ok", n: 0, rows: [] };
    deep((await subsOf(silentReact)).subs.map((x) => x[0]), ["Reacted lately"], "and with a silent reaction block only the first heading shows");
    ok(!/Aug 24|reported|tape/i.test(ok1.box.text), "and says nothing of a date it does not hold, of a report time it does not know or of a tape");
    eq(ok1.box.overflow, false, "with no sideways scroll at 1440");
    const narrow = await read(withRecent(OK), 390);
    eq(narrow.box.overflow, false, "or at 390");
    const many = await read(withRecent({ ...OK, older: 30 }));
    ok(/REE \(time not stated\) and 28 more$/.test(many.box.tail), "names past the ones the payload carries are counted, not hidden: " + many.box.tail);
    const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
    const builds = [
      ["the unstated flag not printed beside the name", 'if (x[2] === 1) parts.push(" (time not stated)");', "", (b) => !/REE \(time not stated\)/.test(b.tail)],
      ["the unstated flag printed beside every name", 'if (x[2] === 1) parts.push(" (time not stated)");', 'if (true) parts.push(" (time not stated)");', (b) => /RDD \(time not stated\)/.test(b.tail)],
      ["the title does not say the age may be one older", ', report time not stated, so it may be one session older', "", (b) => !/one session older/.test(b.later[1][2])],
      ["the title says it of every name", '(x[2] === 1 ? ", report time not stated, so it may be one session older" : "")', '", report time not stated, so it may be one session older"', (b) => /one session older/.test(b.later[0][2])],
    ];
    for (const [title, from, to, caught] of builds) {
      ok(SRC.split(from).length === 2, "the planted build changes the page exactly once: " + title);
      const bad = await read(withRecent(OK), 1440, SRC.replace(from, () => to));
      ok(caught(bad.box), "PLANTED WRONG BUILD, " + title + ": the tail or its titles differ from the real page's");
    }
    const H1 = 'sub("Reacted lately")', H2 = 'sub("Realized against the priced move")';
    for (const [title, js] of [
      ["the two headings swapped", SRC.replace(H1, () => "@@").replace(H2, () => H1).replace("@@", () => H2)],
      ["the second heading dropped", SRC.replace(H2 + ",\n", () => "")],
      ["the first heading dropped", SRC.replace(H1 + ", ", () => "")],
      ["the headings back under the fitter's note class", SRC.replaceAll('class: "fe-sub"', () => 'class: "fe-beyond"')],
    ]) {
      ok(js !== SRC, "the planted build changes the page: " + title);
      const bad = await subsOf(withRecent(OK), js);
      ok(JSON.stringify(bad.subs.map((x) => x[0])) !== JSON.stringify(both.subs.map((x) => x[0])), "PLANTED WRONG BUILD, " + title + ": the headings differ from the real page's");
    }
    const withRule = { ...JSON.parse(JSON.stringify(base)), recent: OK };
    withRule.earningsCalendar.reaction.rule = "Realized move over the implied move, less one.";
    const reactRead = async (js = null) => {
      const { page, errors } = await openEvents(browser, withRule, { width: 1440, css: true, js });
      const out = await page.evaluate(async () => {
        const heads = [...document.querySelectorAll("#evReact > .fe-rrow.fu-head")].filter((r) => r.querySelector(".fe-dv-axis"));
        const first = heads[0] ? heads[0].firstElementChild : null;
        const b = document.querySelector("#evReactCard .ui-info");
        let pop = null;
        if (b) {
          b.click();
          await new Promise((r) => setTimeout(r, 30));
          const el = document.getElementById("fxPop");
          pop = el ? { dts: [...el.querySelectorAll("dt")].map((n) => n.textContent), dds: [...el.querySelectorAll("dd")].map((n) => n.textContent), text: el.textContent } : null;
          window.FlowsUI.closeInfo();
        }
        return { heads: heads.length, label: first ? first.textContent : null, title: first ? first.getAttribute("title") : null, pop };
      });
      await page.close();
      return { ...out, errors };
    };
    const rr = await reactRead();
    deep(rr.errors, [], "the reaction tab renders with its rule without throwing");
    eq(rr.heads, 1, "the second list has one header row with the axis");
    eq(rr.label, "Name \u00b7 move", "the small signed figure under each name in the realized list is labelled by the header of its column");
    ok(/^Realized/.test(rr.title || ""), "and the header says in its title that it is the realized one-day move: " + rr.title);
    ok(rr.pop && ["Day move", "Typical days", "Move"].every((k) => rr.pop.dts.includes(k)), "the Reaction info names the first list's two columns and the second list's signed figure: " + (rr.pop && rr.pop.dts.join(", ")));
    ok(rr.pop && /Realized move over the implied move, less one\./.test(rr.pop.text), "and still carries the rule note");
    for (const [title, from, to, caught] of [
      ["the header says Name alone", '"Name " + MID + " move"', '"Name"', (r) => r.label !== "Name \u00b7 move"],
      ["the header has no title", '{ title: "Realized one-day move under each name" }', "null", (r) => !/^Realized/.test(r.title || "")],
      ["the popover has no column definitions", 'facts: [["Day move", "price change on the reaction session"], ["Typical days", "that change over the name\'s typical day"], ["Move", "realized move under a name, behind its ratio"]],', "", (r) => !r.pop || !r.pop.dts.includes("Day move")],
    ]) {
      ok(SRC.split(from).length === 2, "the planted build changes the page exactly once: " + title);
      const bad = await reactRead(SRC.replace(from, () => to));
      ok(caught(bad), "PLANTED WRONG BUILD, " + title + ": the labels differ from the real page's");
    }
    const bareTypical = 'n(x[2]) === null ? cell(null, "No typical day published.", { class: "fu-v" }) : h("span", { class: "fu-v" }, typical(x[2]))';
    ok(SRC.split(bareTypical).length === 2, "the planted build changes the page exactly once: a bare typical-days dash");
    const bare = await read(withRecent(OK), 1440, SRC.replace(bareTypical, () => 'h("span", { class: "fu-v" }, typical(x[2]))'));
    ok(bare.box.cells[2][1] === null && bare.box.cells[2][2] === null, "PLANTED WRONG BUILD, a bare typical-days dash: no reason on the dash is what the new assertion catches");
    const cutDay = await read(withRecent({ ...OK, counts: [3, null], unstated: null, cut: [1, 2] }));
    deep(cutDay.box.tiles.map((t) => [t[0], t[1], t[2]]), [["Reaction session", "3", null], ["Reacted one session ago", "—", "report ledger cut that day"], ["Report time not stated", "—", "report ledger cut that day"]], "A DAY THE REPORT LEDGER WAS CUT ON IS A DASH WITH ITS REASON, never a partial count");
    const gone = await read(withRecent({ status: "unavailable", reason: "withheld_budget", within: 5 }));
    ok(gone.box && /size budget/.test(gone.box.why || "") && gone.box.tiles.length === 0, "a report column withheld for the universe's size budget says so and counts nothing");
    const none = await read(withRecent({ status: "unavailable", reason: "not_published", within: 5 }));
    ok(none.box && /ships with the next nightly run/.test(none.box.why || ""), "a payload from before the column says it is pending, not empty");
    const nowin = await read(withRecent({ status: "unavailable", reason: "no_window", within: 5 }));
    ok(nowin.box && /does not state the earnings window/.test(nowin.box.why || ""), "a universe with no earnings window says so");
    const quiet = await read(withRecent({ status: "quiet", reason: "none_recent", asOf: SESSION_DATE, within: 5, hz: 21, n: 0, counts: [0, 0], cut: [], unstated: 0, older: 0, rows: [], laterRows: [] }));
    ok(quiet.box && /No name has reacted to a report in the last 5 sessions/.test(quiet.box.why || ""), "a measured nothing says so");
    const old = await read({ ...JSON.parse(JSON.stringify(base)) });
    eq(old.box, null, "a payload with no block at all draws none, and the reaction list is as it was");
  } finally {
    await browser.close();
  }
}

{
  const CAL = buildEvents([
    nameAt("FULL", plusDays(GATE_ORIGIN, 1)),
    nameAt("NOHIT", plusDays(GATE_ORIGIN, 2)),
    nameAt("THIN", plusDays(GATE_ORIGIN, 3)),
    nameAt("OUT", plusDays(GATE_ORIGIN, 4)),
  ], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  CAL.history = {
    FULL: { status: "ok", n: 8, r: 1.2, beat: 0.5, hit: 0.625, drift: 0.01, mv: 0.0432, em: 0.0611 },
    NOHIT: { status: "ok", n: 8, r: 1.2, beat: 0.5, hit: null, drift: 0.01, mv: 0.0311, em: 0.0511 },
    THIN: { status: "thin", reason: "few", n: 2 },
  };
  const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
  const WINDOW_REASON = "Past reports are read only for names reporting within ten sessions.";
  const browser = await chromium.launch();
  try {
    const read = async (js = null) => {
      const { page, errors } = await openEvents(browser, CAL, { width: 1440, css: true, js });
      const rows = await page.evaluate(() => {
        const out = {};
        for (const r of document.querySelectorAll("#evEarn .fe-erow:not(.fu-head)")) {
          const v = [...r.querySelectorAll(".fu-v")];
          const dash = (c) => { const d = c.querySelector(".ui-dash"); const g = c.querySelector(".ui-state"); return { text: c.textContent.trim(), title: g ? g.getAttribute("title") : c.getAttribute("title"), aria: d ? d.getAttribute("aria-label") : c.getAttribute("aria-label") }; };
          out[r.dataset.t] = { typical: dash(v[1]), hit: dash(v[2]) };
        }
        return out;
      });
      await page.close();
      return { rows, errors };
    };
    const got = await read();
    deep(got.errors, [], "the earnings list renders without throwing");
    eq(got.rows.OUT.typical.title, WINDOW_REASON, "a name outside the history window shows its reason, in 11 words, beside the Typical dash");
    eq(got.rows.OUT.typical.aria, "None: " + WINDOW_REASON, "and in the dash's accessible name");
    eq(got.rows.OUT.hit.text, "\u2014", "its Hit is a dash");
    eq(got.rows.OUT.hit.title, WINDOW_REASON, "with the same reason in its title, not a bare dash");
    eq(got.rows.OUT.hit.aria, "None: " + WINDOW_REASON, "and in its accessible name");
    eq(got.rows.THIN.typical.title, "Fewer reports than the statistic needs (2).", "a thin history names the count it holds");
    eq(got.rows.THIN.hit.title, "Fewer reports than the statistic needs (2).", "and says it under Hit too");
    eq(got.rows.NOHIT.typical.text, "\u00b13.1%", "a name with a median keeps its typical move");
    eq(got.rows.NOHIT.hit.text, "\u2014", "a median with no hit rate prints a dash under Hit");
    eq(got.rows.NOHIT.hit.title, "No hit rate on card.", "and says there is no hit rate on its card");
    eq(got.rows.NOHIT.hit.aria, "None: No hit rate on card.", "in the accessible name as well");
    eq(got.rows.FULL.hit.text, "63%", "a name with both keeps its figure");
    ok(got.rows.FULL.hit.aria === null, "and puts no label on a figure");
    ok(WINDOW_REASON.split(/\s+/).length <= 14, "the reason is at most 14 words");
    for (const [title, from, to, caught] of [
      ["the dash loses its reason and prints the one-word glyph title", 'title: st.reason || def(st).word', 'title: def(st).word', (r) => r.rows.OUT.typical.title !== WINDOW_REASON],
      ["the dash has no accessible name", '"aria-label": st.reason ? "None: " + st.reason : null', '"aria-label": null', (r) => r.rows.OUT.typical.aria === null],
      ["the Hit dash is bare", 'x.hit === null ? cell(null, reSt && reSt.reason || "No hit rate on card.", { class: "fu-v fu-wide" }) :', 'x.hit === null ? h("span", { class: "fu-v fu-wide" }, DASH) :', (r) => r.rows.OUT.hit.title === null || r.rows.OUT.hit.title === ""],
      ["the Hit dash of a name with a median has no reason", 'reSt && reSt.reason || "No hit rate on card."', 'reSt && reSt.reason', (r) => r.rows.NOHIT.hit.title !== "No hit rate on card."],
    ]) {
      ok(SRC.split(from).length === 2, "the planted build changes the page exactly once: " + title);
      const bad = await read(SRC.replace(from, () => to));
      ok(caught(bad), "PLANTED WRONG BUILD, " + title + ": the dashes differ from the real page's");
    }
  } finally {
    await browser.close();
  }
}

{
  const SAT = "2026-08-29", SAT_AFTER = "2026-09-05", BEFORE_FIRST = "2026-08-25", FRI = "2026-08-28";
  const CAL = buildEvents([nameAt("WEEK", plusDays(GATE_ORIGIN, 1))], { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  CAL.catalysts = { status: "ok", rows: [] };
  CAL.fda = { status: "ok", inWindow: 5, rows: [
    { t: "SYF101", cat: "PDUFA date", st: "PDUFA", carded: false, tgt: { p: "day", from: SAT, raw: "Aug 29" } },
    { t: "SYF102", cat: "Data readout", st: "Phase 3", carded: false, tgt: { p: "day", from: FRI, raw: "Aug 28" } },
    { t: "SYF103", cat: "PDUFA date", st: "PDUFA", carded: false, tgt: { p: "day", from: SAT_AFTER, raw: "Sep 5" } },
    { t: "SYF104", cat: "Data readout", st: "Phase 2", carded: false, tgt: { p: "day", from: BEFORE_FIRST, raw: "Aug 25" } },
    { t: "SYF105", cat: "PDUFA date", st: "PDUFA", carded: false, tgt: { p: "month", from: "2026-10-01", to: "2026-10-31", raw: "October" } },
  ] };
  const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
  const browser = await chromium.launch();
  try {
    const read = async (width, js = null) => {
      const { page, errors } = await openEvents(browser, CAL, { width, css: true, js });
      const out = await page.evaluate(() => {
        const cols = [...document.querySelectorAll("#evWeek .fe-col:not(.fe-labels)")].map((c) => ({
          day: c.dataset.day,
          fda: [...c.querySelectorAll(".fe-c-fda .fe-pill")].map((p) => ({ t: p.querySelector("b").textContent, text: p.textContent.trim(), title: p.getAttribute("title") })),
          none: !!c.querySelector(".fe-c-fda .fe-none"),
        }));
        const target = {};
        for (const r of document.querySelectorAll("#evFda .fe-frow:not(.fu-head)")) { const v = r.querySelector(".fu-v"); target[r.querySelector(".fu-tk b").textContent] = v.textContent.trim(); }
        const beyond = document.querySelector("#evWeek .fe-beyond");
        const week = document.querySelector("#evWeek .fe-week");
        return { cols, target, beyond: beyond ? beyond.textContent : null, weekOver: week.scrollWidth - week.clientWidth, over: document.documentElement.scrollWidth - innerWidth };
      });
      await page.close();
      return { ...out, errors };
    };
    for (const width of [1440, 1024, 390]) {
      const r = await read(width);
      deep(r.errors, [], `[${width}] the week renders with a weekend FDA date inside it`);
      deep(r.cols.map((c) => c.day), ["2026-08-26", "2026-08-27", "2026-08-28", "2026-08-31", "2026-09-01"], `[${width}] the week lists its five sessions, with no weekend column`);
      const at = (d) => r.cols.find((c) => c.day === d);
      deep(at("2026-08-31").fda.map((p) => p.t), ["SYF101"], `[${width}] a Saturday date between two listed sessions rides in the next session's column`);
      ok(/Sat$/.test(at("2026-08-31").fda[0].text), `[${width}] tagged with its weekday (${at("2026-08-31").fda[0].text})`);
      ok(/ \u00b7 Sat Aug 29$/.test(at("2026-08-31").fda[0].title), `[${width}] and its own date in the title (${at("2026-08-31").fda[0].title})`);
      deep(at("2026-08-28").fda.map((p) => [p.t, /Sat|Sun/.test(p.text)]), [["SYF102", false]], `[${width}] a date on a listed session stays in its column with no weekday suffix`);
      eq(at("2026-08-28").fda[0].title.includes("Aug 28 \u00b7"), false, `[${width}] and no second date in its title`);
      eq(at("2026-08-31").none, false, `[${width}] the Monday FDA lane no longer reads No FDA date`);
      eq(at("2026-08-26").none && at("2026-08-27").none && at("2026-09-01").none, true, `[${width}] and the empty days still say No FDA date`);
      eq(r.cols.filter((c) => c.fda.some((p) => p.t === "SYF101")).length, 1, `[${width}] the weekend date is in one column only`);
      eq(r.cols.filter((c) => c.fda.some((p) => p.t === "SYF103" || p.t === "SYF104")).length, 0, `[${width}] a date after the last session and one before the first are in no column`);
      ok(/next FDA date Sat Sep 5/.test(r.beyond || ""), `[${width}] the date after the five sessions is in the footer (${r.beyond})`);
      eq(r.target.SYF101, "Sat Aug 29", `[${width}] the FDA tab's Target prints the weekday`);
      eq(r.target.SYF102, "Fri Aug 28", `[${width}] on a session day too`);
      eq(r.target.SYF105, "Oct 2026", `[${width}] and a month window still prints the window`);
      ok(r.weekOver <= 1 && r.over <= 1, `[${width}] nothing overflows (${r.weekOver}px, ${r.over}px)`);
    }
    for (const [title, from, to, caught] of [
      ["only a date on a session is placed", '(f.tgt.from === d || (k > 0 && f.tgt.from > list[k - 1] && f.tgt.from < d))', "f.tgt.from === d", (r) => !r.cols.some((c) => c.fda.some((p) => p.t === "SYF101"))],
      ["the weekday suffix is dropped from the pill", 'FDA_CAT(f.cat) + (off ? " " + weekday(f.tgt.from) : "")', "FDA_CAT(f.cat)", (r) => !/Sat$/.test(((r.cols.find((c) => c.day === "2026-08-31") || { fda: [{ text: "" }] }).fda[0] || { text: "" }).text)],
      ["the FDA tab's Target has no weekday", 'point ? weekday(f.tgt.from) + " " + F.day(f.tgt.from) : windowLabel(f.tgt)', "point ? F.day(f.tgt.from) : windowLabel(f.tgt)", (r) => r.target.SYF101 !== "Sat Aug 29"],
      ["a date before the window is pulled into the first column", '(k > 0 && f.tgt.from > list[k - 1] && f.tgt.from < d)', "f.tgt.from < d", (r) => r.cols.some((c) => c.fda.some((p) => p.t === "SYF104"))],
    ]) {
      ok(SRC.split(from).length === 2, "the planted build changes the page exactly once: " + title);
      const bad = await read(1440, SRC.replace(from, () => to));
      ok(caught(bad), "PLANTED WRONG BUILD, " + title + ": the week or the FDA tab differ from the real page's");
    }
  } finally {
    await browser.close();
  }
}

{
  const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
  const day = (n) => plusDays(GATE_ORIGIN, n);
  const names = [];
  for (let i = 0; i < 7; i++) names.push(nameAt("WK" + i, day(1)));
  for (let i = 0; i < 5; i++) names.push(nameAt("WF" + i, day(2)));
  for (let i = 0; i < 2; i++) names.push(nameAt("WM" + i, day(5)));
  const CAL = buildEvents(names, { gateOrigin: GATE_ORIGIN, sessionDate: SESSION_DATE });
  CAL.macro = { status: "ok", rows: [], seen: 0, past: 0 };
  CAL.catalysts = { status: "ok", rows: [] };
  CAL.fda = { status: "ok", inWindow: 1, rows: [{ t: "SYF201", cat: "PDUFA date", st: "PDUFA", carded: false, tgt: { p: "day", from: day(2), raw: "Aug 28" } }] };
  const browser = await chromium.launch();
  try {
    const read = async (js = null) => {
      const { page, errors } = await openEvents(browser, CAL, { width: 1440, css: true, js });
      const out = await page.evaluate(() => {
        const cols = [...document.querySelectorAll("#evWeek .fe-col:not(.fe-labels)")].map((c) => {
          const more = c.querySelector(".fe-c-earn .fe-more");
          return {
            day: c.dataset.day,
            chips: c.querySelectorAll(".fe-c-earn .fe-chip").length,
            hiddenChips: c.querySelectorAll(".fe-c-earn .fe-chip[hidden]").length,
            more: more ? { hidden: more.hidden, shown: more.getClientRects().length > 0, text: more.textContent, popup: more.getAttribute("aria-haspopup"), expanded: more.getAttribute("aria-expanded"), label: more.getAttribute("aria-label") } : null,
            macroNone: (c.querySelector(".fe-c-macro .fe-none") || {}).textContent || null,
            fdaNone: (c.querySelector(".fe-c-fda .fe-none") || {}).textContent || null,
          };
        });
        const mod = document.querySelector("#evWeek").closest(".fd-mod");
        const probe = document.createElement("button");
        probe.className = "fd-all";
        probe.type = "button";
        window.__allClicks = 0;
        probe.addEventListener("click", () => { window.__allClicks++; });
        mod.append(probe);
        const seven = document.querySelector('#evWeek .fe-col[data-day="' + document.querySelector("#evWeek .fe-c-earn .fe-more").closest(".fe-col").dataset.day + '"] .fe-more');
        seven.click();
        return {
          cols, clicks: window.__allClicks, afterText: seven.textContent, afterExpanded: seven.getAttribute("aria-expanded"),
          afterHidden: document.querySelectorAll("#evWeek .fe-chip[hidden]").length, fewer: /Fewer/.test(document.getElementById("evWeek").textContent),
        };
      });
      await page.close();
      return { ...out, errors };
    };
    const r = await read();
    deep(r.errors, [], "the week with crowded days renders without throwing");
    const at = (d) => r.cols.find((c) => c.day === d);
    eq(at(day(1)).chips, 7, "a day with seven reporting names draws seven chips");
    eq(at(day(1)).hiddenChips, 1, "and holds the seventh back behind the cap");
    deep(at(day(1)).more, { hidden: false, shown: true, text: "+1", popup: "dialog", expanded: null, label: "+1 more, show all" }, "its cell writes its own +1 on a button that opens a dialog, not a toggle");
    eq(at(day(2)).chips, 5, "a day with five names draws five chips");
    ok(at(day(2)).more !== null && at(day(2)).more.hidden && !at(day(2)).more.shown, "and carries a marker the fitter can write into, hidden until it cuts");
    eq(at(day(5)).more, null, "a day with two names carries no marker");
    eq(r.clicks, 1, "pressing +1 presses the module's Show all button");
    eq(r.afterText, "+1", "and the marker does not become Fewer");
    eq(r.afterExpanded, null, "and carries no expanded state");
    eq(r.afterHidden, 1, "and shows no name of its own accord");
    eq(r.fewer, false, "and no Fewer is written in the week");
    eq(at(day(1)).macroNone, "No macro print", "an empty macro cell names its lane");
    eq(at(day(1)).fdaNone, "No FDA date", "and an empty FDA cell names its lane");
    eq(at(day(2)).fdaNone, null, "a day with an FDA date has no such line");
    eq(r.cols.every((c) => c.macroNone === "No macro print"), true, "every empty macro cell reads the same");
    for (const [title, from, to, caught] of [
      ["the marker toggles in place again", 'more.addEventListener("click", () => more.closest(".fd-mod")?.querySelector(".fd-all")?.click());', 'more.addEventListener("click", () => { more.textContent = "Fewer"; });', (x) => x.clicks !== 1 || x.afterText !== "+1"],
      ["a marker that is never hidden", "more.hidden = earn.length <= cap;", "more.hidden = false;", (x) => !x.cols.find((c) => c.day === day(2)).more.hidden],
      ["no marker below the cap", "if (earn.length > 3) {", "if (earn.length > cap) {", (x) => x.cols.find((c) => c.day === day(2)).more === null],
      ["the marker keeps its aria-expanded toggle", '"aria-haspopup": "dialog", "aria-label"', '"aria-expanded": "false", "aria-label"', (x) => x.cols.find((c) => c.day === day(1)).more.popup !== "dialog"],
      ["the marker has no name beyond its count", ', "aria-label": "+" + (earn.length - cap) + " more, show all"', "", (x) => x.cols.find((c) => c.day === day(1)).more.label !== "+1 more, show all"],
      ["the macro lane is not named", '"No macro print")', '"No print")', (x) => x.cols.some((c) => c.macroNone !== "No macro print")],
      ["the FDA lane is not named", '"No FDA date")', '"No date")', (x) => x.cols.some((c) => c.fdaNone !== null && c.fdaNone !== "No FDA date")],
    ]) {
      ok(SRC.split(from).length === 2, "the planted build changes the page exactly once: " + title);
      const bad = await read(SRC.replace(from, () => to));
      ok(caught(bad), "PLANTED WRONG BUILD, " + title + ": the week differs from the real page's");
    }
  } finally {
    await browser.close();
  }
}

{
  const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-events.js"), "utf8");
  const fda = { status: "ok", inWindow: 2, rows: [
    { t: "SYF301", cat: "PDUFA date", st: "PDUFA", carded: false, tgt: { p: "day", from: "2026-08-31", raw: "Aug 31" } },
    { t: "SYF302", cat: "PDUFA date", st: "PDUFA", carded: false, tgt: { p: "day", from: "2026-09-05", raw: "Sep 5" } },
  ] };
  const make = (sessionDate) => {
    const c = buildEvents([nameAt("WEEK", plusDays(GATE_ORIGIN, 1))], { gateOrigin: GATE_ORIGIN, sessionDate });
    c.catalysts = { status: "ok", rows: [] };
    c.fda = fda;
    return c;
  };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const expected = (sessionDate, horizon) => {
    const t0 = Date.parse(sessionDate + "T00:00:00Z"), t1 = t0 + horizon * 86400000;
    const labels = [];
    const first = new Date(t0);
    for (let y = first.getUTCFullYear(), m = first.getUTCMonth() + 1; ; m++) {
      const t = Date.UTC(y, m, 1);
      if (t > t1) break;
      labels.push({ text: MON[new Date(t).getUTCMonth()], frac: (t - t0) / (t1 - t0) });
    }
    return { labels, lead: labels.length === 0 || labels[0].frac > 0.2 ? MON[first.getUTCMonth()] : null };
  };
  const browser = await chromium.launch();
  try {
    const read = async (payload, width, js = null, extraCss = null) => {
      const { page, errors } = await openEvents(browser, payload, { width, css: true, js, extraCss });
      const out = await page.evaluate(() => {
        const axis = document.querySelector("#evFda .fe-axis");
        const row = document.querySelector("#evFda .fe-frow:not(.fu-head)");
        return {
          axisLeft: axis.getBoundingClientRect().left,
          axisRight: axis.getBoundingClientRect().right,
          labels: [...axis.children].map((s) => ({ text: s.textContent, left: parseFloat(s.style.left), transform: getComputedStyle(s).transform, x: s.getBoundingClientRect().left, w: s.getBoundingClientRect().width })),
          ticks: [...row.querySelectorAll(".fe-tick")].map((t) => t.getBoundingClientRect().left + t.getBoundingClientRect().width / 2),
        };
      });
      await page.close();
      return { ...out, errors };
    };
    for (const [sessionDate, width] of [["2026-08-24", 1440], ["2026-08-24", 390], ["2026-08-03", 1440], ["2026-08-03", 390]]) {
      const want = expected(sessionDate, 120);
      const r = await read(make(sessionDate), width);
      const tag = `[${sessionDate} at ${width}]`;
      deep(r.errors, [], `${tag} the FDA tab renders`);
      deep(r.labels.map((l) => l.text), (want.lead ? [want.lead] : []).concat(want.labels.map((l) => l.text)), `${tag} the axis labels the month lines inside the horizon, and the session's own month only when its stretch is wide enough`);
      eq(want.lead !== null, sessionDate === "2026-08-03", `${tag} the leading label belongs to the early session date alone`);
      ok(r.labels.every((l) => l.transform === "none"), `${tag} no label is centred on its line (${r.labels.map((l) => l.transform).join(",")})`);
      const months = r.labels.slice(want.lead ? 1 : 0);
      eq(months.length, r.ticks.length, `${tag} every month line has a label`);
      ok(r.labels.every((l) => l.x >= r.axisLeft - 0.5 && l.x + l.w <= r.axisRight + 0.5), `${tag} every label lies inside the axis (${r.labels.map((l) => l.text + " " + (l.x + l.w - r.axisRight).toFixed(1)).join(", ")})`);
      months.forEach((l, i) => {
        const fits = r.ticks[i] + l.w <= r.axisRight + 0.5;
        ok(fits ? Math.abs(l.x - r.ticks[i]) <= 1.5 : Math.abs(l.x + l.w - r.axisRight) <= 1.5, `${tag} ${l.text} starts on its month line, or ends at the axis edge when it would run past it (${l.x.toFixed(1)} against ${r.ticks[i].toFixed(1)})`);
      });
      if (sessionDate === "2026-08-03") ok(months.some((l, i) => r.ticks[i] + l.w > r.axisRight + 0.5), `${tag} the month line on the horizon's end is one that would run past the axis`);
      if (want.lead) ok(Math.abs(r.labels[0].x - r.axisLeft) <= 1, `${tag} and the leading label starts at the axis's left edge`);
    }
    const lead = 'h("span", { class: "fe-axis" }, [...(at(months[0] || end) > 0.2 ? [start] : []), ...months]';
    const centred = ".fe-axis > span { transform: translateX(-50%); }";
    ok(SRC.split(lead).length === 2, "the planted build changes the page exactly once: no leading label");
    const noLead = await read(make("2026-08-03"), 1440, SRC.replace(lead, () => 'h("span", { class: "fe-axis" }, [...months]'));
    ok(noLead.labels[0].text !== "Aug", "PLANTED WRONG BUILD, no leading label: the early session's own month goes unlabelled");
    const spill = await read(make("2026-08-03"), 390, null, ".fe-axis > span { translate: none; }");
    ok(spill.labels.some((l) => l.x + l.w > spill.axisRight + 0.5), "PLANTED WRONG BUILD, no shift at the end: the last label runs past the axis");
    const centredRead = await read(make("2026-08-24"), 1440, null, centred);
    ok(centredRead.labels.some((l) => l.transform === "none") === false && centredRead.labels.some((l) => Math.abs(l.x - centredRead.ticks[0]) > 1.5), "PLANTED WRONG BUILD, labels centred on their lines: the transform and the start differ from the real page's");
  } finally {
    await browser.close();
  }
}

console.log(`✓ flows-events: ${checks} assertions — a session count measured from the ` +
  `next session and never from the last completed session, with the wrong integer ` +
  `written down beside every right one, a window bound tested in the unit its name carries ` +
  `over a span constructed to straddle it, a weekend that is one session and not three, a ` +
  `past date that is null and not zero on both horizons, a −1w point reconstructed from a ` +
  `difference because the wire has never carried the level, a priced move scaled by sessions ` +
  `and never by the calendar days beside them, an undated name excluded and counted rather ` +
  `than seated at the end of a calendar, an order that is date-then-name over a corpus where ` +
  `the price ranking is its reverse, a gate boundary built by arithmetic from the constant ` +
  `both sites share and agreeing in both directions over the payload, a dte that is the ` +
  `gate's own number rather than a second opinion about it, coverage counters that move by ` +
  `exactly the number withheld from them, a price that refuses a zero close in six shapes, ` +
  `an announce column withheld whole with its reason published, the sentences that keep ` +
  `the page from claiming a forecast, and a rail badge read off a rendered page that counts ` +
  `the names reporting rather than the rows the cap left on it, withholds where no ` +
  `population was published, and prints a measured zero — and, drawn at four widths, a week grid that fits its module with no sideways scroll, board sides told apart by two triangle shapes and gated names by a third, a legend whose stage counts sum to the names drawn, three absences of the priced move kept as three statements, a typical move that is pending rather than empty until its history is published, an ISO instant in the page's own disclosure, and four silences that name themselves apart — on the status line, on the module's glyph state and in four different glyphs — the published-but-unparseable one no longer offering a refresh that would read the same broken bytes back, and the pending one no longer describing an empty store as a published payload missing its notes`);
