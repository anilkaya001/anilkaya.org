import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { easternClock, isRefreshWindow, REFRESH_CADENCE_MINUTES, easternDay, lastCompletedSession,
  isTradingDay, isHoliday, isEarlyCloseDay, prevTradingDay, nextTradingDay, priorTradingDays, phaseAt, expectedNightlySession,
  freshnessState, sessionOpen, easternInstant, closeMinutes, PHASE_MINUTES, FRESH_CLASSES, classOf }
  from "../shared/flows-freshness.js";
import * as TRT from "../shared/flows-time.js";
import { nyseHolidays, nyseEarlyCloses, closeUtcMs, etDayOf } from "../shared/flows-quant-time.js";
import { briefAge } from "../shared/flows-ask.js";
import { sessionsBetween } from "../shared/flows-cross.js";
import { nextSessionAfter } from "../shared/flows-variation.js";
import { serveNow, RTH_CRON, FOCUS_CRON, FUNDS_CRON, HOUSEKEEPING_CRON, SUMMARY_CRON } from "../shared/flows-live-worker.js";
import { LIVE_KEYS } from "../shared/flows-live.js";
import { MARKET_STALE_MS, MARKET_CRON_STALE_MS, marketRefreshDue } from "../shared/markets.js";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const same = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

{
  const summer = easternClock(new Date("2026-07-08T13:31:00Z"));
  eq(summer.weekday, "Wed", "a July instant lands on the right Eastern weekday");
  eq(summer.minutes, 9 * 60 + 31, "and 13:31Z is 09:31 Eastern under daylight time");

  const winter = easternClock(new Date("2026-01-14T13:31:00Z"));
  eq(winter.minutes, 8 * 60 + 31,
    "the SAME UTC wall-clock is 08:31 Eastern in January — the hour the gate " +
    "must not treat as equal to July's");

  eq(easternClock("not a date"), null, "an unreadable instant is null, not NaN minutes");
}

{
  ok(isRefreshWindow(new Date("2026-07-08T13:31:00Z")), "summer 09:31 ET is inside");
  ok(!isRefreshWindow(new Date("2026-07-08T13:14:00Z")), "summer 09:14 ET is before the window");
  ok(isRefreshWindow(new Date("2026-07-08T13:15:00Z")), "the 09:15 edge is inclusive");
  ok(isRefreshWindow(new Date("2026-07-08T20:15:00Z")), "and so is the 16:15 close-settle edge");
  ok(!isRefreshWindow(new Date("2026-07-08T20:16:00Z")), "16:16 ET is outside");

  ok(isRefreshWindow(new Date("2026-01-14T14:31:00Z")), "winter 09:31 ET is inside");
  ok(!isRefreshWindow(new Date("2026-01-14T13:31:00Z")),
    "winter 08:31 ET is OUTSIDE even though the same UTC instant was inside in " +
    "July — the assertion that catches an offset table gone stale");
  ok(isRefreshWindow(new Date("2026-01-14T21:15:00Z")), "winter 16:15 ET is inside");
  ok(!isRefreshWindow(new Date("2026-01-14T21:16:00Z")), "winter 16:16 ET is not");
}

{
  ok(!isRefreshWindow(new Date("2026-07-11T14:00:00Z")), "a Saturday refreshes nothing");
  ok(!isRefreshWindow(new Date("2026-07-12T14:00:00Z")), "nor a Sunday");
  ok(!isRefreshWindow(new Date("garbage")), "an invalid date refuses rather than throwing");
}

{
  eq(easternDay("2026-01-06T00:10:00Z"), "2026-01-05",
    "19:10 ET on 2026-01-05 under EST is the FIFTH's session, though its UTC stamp " +
    "reads the sixth — the ISO prefix of that instant is the wrong day");
  eq(easternDay("2026-07-07T00:10:00Z"), "2026-07-06",
    "and 20:10 ET on 2026-07-06 under EDT is the sixth's, so the answer is read " +
    "through the zone rather than a fixed offset");
  eq(easternDay("2026-01-05T14:30:00Z"), "2026-01-05",
    "a mid-session instant is its own day, which is the case that made the bug " +
    "invisible until the feed ran late");
  eq(easternDay(new Date("2026-01-06T00:10:00Z")), "2026-01-05",
    "a Date object answers the same as its ISO string");

  for (const v of [null, undefined, 0, "", "   ", false, "Thursday", "2026-09", NaN]) {
    eq(easternDay(v), null,
      `an unusable instant (${JSON.stringify(v)}) is null, never a coerced day — ` +
      `new Date(null) is the epoch and would have dated it 1969-12-31`);
  }
}

{
  same([FRESH_CLASSES.rt, FRESH_CLASSES.rtSlow, FRESH_CLASSES.rtNews].map((c) => [c.cadenceS, c.liveS, c.staleS, c.source, c.extended]),
    [[5, 15, 60, "hub", true], [10, 30, 120, "hub", true], [30, 75, 300, "hub", true]],
    "the stream classes are in the table: rt 5/15/60, rtSlow 10/30/120, rtNews 30/75/300, source hub, extended hours on");
  eq(classOf({ cadenceS: 10 }), "tape", "a bare cadence of 10 s is still a tape: the hub classes are named, never inferred");
  eq(classOf({ cadenceS: 5 }), "quote", "and a bare 5 s is still a quote");
  const mon = "2026-09-28";
  const read = (h, m) => easternInstant(mon, h * 60 + m);
  for (const [klass, live] of [["rt", true], ["market", false]]) {
    const pre = freshnessState({ klass, readAt: read(8, 0) - 2000, session: mon }, read(8, 0));
    eq(pre.state, live ? "live" : "closed", `${klass}: a read two seconds old at 08:00 ET is ${live ? "live, because the stream class applies its windows before the open" : "closed, as every legacy class is before the open"}`);
    const post = freshnessState({ klass, readAt: read(17, 0) - 2000, session: mon }, read(17, 0));
    eq(post.state, live ? "live" : "closed", `${klass}: and at 17:00 ET`);
  }
  eq(freshnessState({ klass: "rt", readAt: read(8, 0) - 2000, session: mon }, read(8, 0) + 61000).state, "stale", "rt: a pre-market read with no successor goes stale after a minute rather than staying closed");
  eq(freshnessState({ klass: "rt", readAt: read(19, 59), session: mon }, read(20, 5)).reason, "session-final", "rt: after 20:00 ET the last read is the session's final one");
  eq(freshnessState({ klass: "rt", readAt: read(10, 0), session: mon }, read(10, 0) + 20000).state, "fresh", "rt: in the session it is live to 15 s, fresh to 60 s");
}

const YEAR_NOW = new Date().getUTCFullYear();
const FIRST_YEAR = YEAR_NOW - 1;
const LAST_YEAR = YEAR_NOW + 6;

{
  const zone = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false,
  });
  const parts = (ms) => Object.fromEntries(zone.formatToParts(ms).map((x) => [x.type, x.value]));
  let compared = 0;
  const misses = [];
  const quantMisses = [];
  for (let ms = Date.UTC(FIRST_YEAR, 0, 1); ms < Date.UTC(LAST_YEAR + 1, 0, 1); ms += 30 * 60000) {
    const p = parts(ms);
    const day = `${p.year}-${p.month}-${p.day}`;
    const minutes = (Number(p.hour) % 24) * 60 + Number(p.minute);
    const c = easternClock(ms);
    if (easternDay(ms) !== day || c.minutes !== minutes || c.weekday !== p.weekday) {
      if (misses.length < 5) misses.push(new Date(ms).toISOString());
    }
    if (etDayOf(ms) !== day && quantMisses.length < 5) quantMisses.push(new Date(ms).toISOString());
    compared++;
  }
  eq(misses.length, 0,
    `the Eastern clock is arithmetic (the US daylight rule: second Sunday of March to first Sunday of ` +
    `November, 02:00 local) so a cold Worker isolate never pays the 16-23 ms ICU zone load inside its ` +
    `10 ms CPU budget, and it is proven equal to the IANA America/New_York zone at every half hour ` +
    `from ${FIRST_YEAR} to ${LAST_YEAR}, a window computed from today's date so it never ages out ` +
    `(${compared} instants; first misses ${misses.join(", ")}) — a change in the law ` +
    `reaches ICU first and fails here rather than drifting silently`);
  eq(quantMisses.length, 0,
    `and the options engine's own day rule (flows-quant-time etDayOf) is held to the same zone at the same ` +
    `instants (first misses ${quantMisses.join(", ")})`);

  const closeMisses = [];
  for (let t = Date.UTC(FIRST_YEAR, 0, 1); t < Date.UTC(LAST_YEAR + 1, 0, 1); t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const p = parts(closeUtcMs(day));
    const want = isEarlyCloseDay(day) ? "13:00" : "16:00";
    if (`${p.year}-${p.month}-${p.day}` !== day || `${p.hour}:${p.minute}` !== want) {
      if (closeMisses.length < 5) closeMisses.push(day + " " + p.hour + ":" + p.minute);
    }
    if (easternInstant(day, closeMinutes(day)) !== closeUtcMs(day) && closeMisses.length < 5) closeMisses.push(day + " disagrees");
  }
  eq(closeMisses.length, 0,
    `the engine's expiry close (closeUtcMs, on its own daylight rule usDst) is 16:00 New York on every day from ` +
    `${FIRST_YEAR} to ${LAST_YEAR} and 13:00 on each early close, read back through ICU, and the freshness ` +
    `calendar puts the same close at the same instant (first misses ${closeMisses.join(", ")})`);
}

const NYSE_PUBLISHED = Object.freeze({
  2026: { holidays: ["2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03",
    "2026-09-07", "2026-11-26", "2026-12-25"], early: ["2026-11-27", "2026-12-24"] },
  2027: { holidays: ["2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05",
    "2027-09-06", "2027-11-25", "2027-12-24"], early: ["2027-11-26"] },
  2028: { holidays: ["2028-01-17", "2028-02-21", "2028-04-14", "2028-05-29", "2028-06-19", "2028-07-04",
    "2028-09-04", "2028-11-23", "2028-12-25"], early: ["2028-07-03", "2028-11-24"] },
});

{
  for (const [y, want] of Object.entries(NYSE_PUBLISHED)) {
    same([...nyseHolidays(Number(y))].sort(), want.holidays,
      `the computed ${y} NYSE holidays are the exchange's published list, observed-day rules included ` +
      `(Juneteenth and Independence Day on a Saturday close the Friday, New Year's Day on a Saturday closes nothing)`);
    same([...nyseEarlyCloses(Number(y))].sort(), want.early,
      `and the ${y} 13:00 early closes are its published list: the day after Thanksgiving, and 3 July and 24 December ` +
      `only when they fall Monday to Thursday`);
  }
}

{
  let cases = 0;
  const noonMs = (day) => easternInstant(day, 12 * 60);
  for (let y = 2026; y <= 2032; y++) {
    for (const h of [...nyseHolidays(y)].sort()) {
      ok(!isTradingDay(h) && isHoliday(h), `${h} is closed by the computed calendar, with no clock`);
      const next = nextTradingDay(h);
      const prev = prevTradingDay(next);
      ok(next > h && prev < h && isTradingDay(next) && isTradingDay(prev), `${h} sits between the sessions ${prev} and ${next}`);
      const noon = noonMs(next);
      const nightly = { readAt: easternInstant(prev, 20 * 60 + 8), session: prev, cadenceS: 0 };
      const f = freshnessState(nightly, noon);
      eq(f.state, "fresh",
        `AT 12:00 ET ON ${next}, THE SESSION AFTER THE ${h} HOLIDAY, the ${prev} nightly is fresh (${f.reason}, expected ${f.expected})`);
      eq(expectedNightlySession(noon), prev, `and the nightly expected then is ${prev}, never the holiday`);
      const age = briefAge({ sessionDate: prev }, new Date(noon));
      ok(age.expected === prev && age.stale === false,
        `and the AI brief's age says the same: expected ${age.expected}, not stale`);
      eq(lastCompletedSession(noon), prev, `and the last completed session at that noon is ${prev}`);
      eq(phaseAt(easternInstant(prev, 17 * 60)).nextOpen, sessionOpen(next),
        `the evening of ${prev} opens next on ${next}, skipping ${h}`);
      eq(phaseAt(noonMs(h)).phase, "closed", `and ${h} itself is closed at noon`);
      eq(nextSessionAfter(prev).date, next, "the variation horizon steps over it too");
      eq(sessionsBetween(prev, next), 1, "and the cross-section counts one session across it");
      cases++;
    }
  }
  ok(cases >= 60, `${cases} NYSE holidays from 2026 to 2032 walked`);

  for (let y = 2026; y <= 2032; y++) {
    for (const d of nyseEarlyCloses(y)) {
      eq(phaseAt(easternInstant(d, 13 * 60 + 5)).phase, "post",
        `at 13:05 on the ${d} early close the session is over with no clock at all`);
      eq(phaseAt(easternInstant(d, 12 * 60 + 55)).phase, "rth", "and it traded until 13:00");
    }
  }
}

{
  eq(FRESH_CLASSES.nightly.graceS, 5 * 3600,
    "the nightly is due five hours after the close: runs on 2026-09-23 and 09-24 started 23:48 and 23:56 UTC and " +
    "wrote meta at 00:08 UTC, 20:08 ET, so a three-hour grace called every weekday evening stale for an hour");
  const wed = "2026-09-23";
  eq(expectedNightlySession(easternInstant(wed, 20 * 60 + 59)), "2026-09-22", "at 20:59 ET the evening's run is not yet due");
  eq(expectedNightlySession(easternInstant(wed, 21 * 60)), wed, "and from 21:00 it is");
  eq(expectedNightlySession(easternInstant("2026-11-27", 20 * 60 + 59)), "2026-11-25",
    "an early close is NOT due five hours after its 13:00 close: the pipeline cron is fixed on the wall clock and the " +
    "dispatch opens at 17:15 ET on every session, so at 20:59 ET the day after Thanksgiving the Wednesday nightly is current");
  eq(expectedNightlySession(easternInstant("2026-11-27", 21 * 60)), "2026-11-27", "and the early close's own is due at 21:00");
  eq(expectedNightlySession(easternInstant("2028-07-03", 20 * 60 + 8)), "2028-06-30",
    "an EDT early close waits for 21:00 too, past the 20:08 ET its run lands");
  {
    const s = freshnessState({ klass: "nightly", session: "2026-11-25", readAt: easternInstant("2026-11-25", 20 * 60 + 8) },
      easternInstant("2026-11-27", 19 * 60 + 5));
    ok(s.state === "fresh" && s.staleAt === easternInstant("2026-11-27", 21 * 60),
      "so the 11-25 nightly is fresh at 19:05 ET on the early close, and goes stale at 21:00, not 18:00");
  }
}

{
  const day = "2026-10-14";
  const clock = { day: "2026-10-15", trading: null, earlyClose: null, closedDays: [day] };
  ok(isTradingDay(day) && !isTradingDay(day, clock),
    "A PAST TAPE-PROVEN CLOSURE (flows_clock.closed_days) closes a day the computed calendar thought traded");
  eq(expectedNightlySession(easternInstant("2026-10-15", 12 * 60), clock), "2026-10-13",
    "so the morning after it the nightly expected is the session before the closure");
  eq(prevTradingDay("2026-10-15", clock), "2026-10-13", "and the previous session skips it");
  same(priorTradingDays("2026-10-15", 3, clock), ["2026-10-13", "2026-10-12", "2026-10-09"], "priorTradingDays walks back over a tape-proven closure and the weekend");
  same(priorTradingDays("2026-09-08", 3), ["2026-09-04", "2026-09-03", "2026-09-02"], "and over Labor Day");
  same(priorTradingDays("2026-04-06", 3), ["2026-04-02", "2026-04-01", "2026-03-31"], "and over Good Friday");
  same(priorTradingDays("2026-11-30", 2), ["2026-11-27", "2026-11-25"], "and over Thanksgiving, keeping the short Friday");
  same(priorTradingDays("2026-09-22", 0), [], "a count of zero is empty");
  same(priorTradingDays("2026-09-22", -2), [], "so is a negative one");
  same(priorTradingDays("garbage", 3), [], "an unparseable day has no prior sessions");
  same(priorTradingDays("2026-09-22", Number.NaN), [], "and a count that is not a number asks for none");
  eq(priorTradingDays("2026-09-22", 252).length, 252, "a year of sessions is answered whole");
  ok(priorTradingDays("2026-09-22", 252).every((d, i, list) => isTradingDay(d) && (i === 0 || d < list[i - 1])), "every one a trading day, newest first");
  ok(isTradingDay(day, { closedDays: "2026-10-14" }), "a closed_days value that is not an array is ignored, not trusted");
  ok(!isTradingDay("2026-10-15", { day: "2026-10-15", trading: 0 }) && isTradingDay("2026-10-15", { day: "2026-10-14", trading: 0 }),
    "today's tape verdict closes today and never another day");
  ok(isTradingDay("2026-11-26", { day: "2026-11-26", trading: 1 }),
    "and a tape that saw today trade outranks the computed holiday, so a rule change can never silence a live session");
  eq(closeMinutes("2026-11-20", { day: "2026-11-20", earlyClose: 1 }), PHASE_MINUTES.earlyClose,
    "an unscheduled early close the tape detected is honoured");
}

{
  const env = { DB: { prepare: () => ({ first: async () => null, bind() { return this; } }), batch: async (list) => list.map(() => ({ results: [] })) } };
  const body = await serveNow(env, new URL("https://x.test/api/flows/now"), easternInstant("2026-11-27", 12 * 60),
    { json: (b) => b, HttpError: Error });
  eq(body.expected, "2026-11-25",
    "/api/flows/now carries the server's expected nightly session, so the page pill stops keeping its own " +
    "weekday calendar: at noon the day after Thanksgiving it is the Wednesday before, not the holiday");
}

{
  const code = [
    "const cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; };",
    `const F = await import(${JSON.stringify(new URL("../shared/flows-freshness.js", import.meta.url).href)});`,
    "const at = Date.parse('2026-11-27T17:00:00Z');",
    "const w0 = performance.now(), c0 = cpu();",
    "F.phaseAt(at, null); F.freshnessState({ readAt: at - 3600e3, session: '2026-11-25', cadenceS: 0 }, at, null);",
    "const cold = Math.min(performance.now() - w0, cpu() - c0 + 4);",
    "const N = 5000; const c1 = cpu();",
    "for (let i = 0; i < N; i++) { F.phaseAt(at + i * 60000, null); F.expectedNightlySession(at + i * 60000, null); }",
    "console.log(JSON.stringify({ cold, warmUs: (cpu() - c1) / N * 1000 }));",
  ].join("\n");
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8" });
  const m = JSON.parse(r.stdout.trim());
  ok(m.cold < 3, `the calendar's first phase and nightly verdict in a fresh process cost ${m.cold.toFixed(2)} ms, ` +
    "holiday table built once per year, well inside the Worker's 10 ms");
  ok(m.warmUs < 50, `and ${m.warmUs.toFixed(1)} µs per phase plus nightly verdict warm`);
}

{
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const crons = (/crons\s*=\s*\[([^\]]*)\]/.exec(toml) || [, ""])[1];
  const rth = /"(\d+)-59\/(\d+) 13-21 \* \* MON-FRI"/.exec(crons);
  ok(rth, `wrangler.toml carries the market-hours clock (${crons.trim()})`);
  eq(REFRESH_CADENCE_MINUTES, Number(rth[2]),
    "the cadence pages quote matches the wrangler.toml market-hours cron step — a page " +
    "promising 5-minute freshness against a 15-minute clock would be lying politely");
  const focus = /"(\d+)-(\d+)\/(\d+) 13-21 \* \* MON-FRI"/g;
  const clocks = [...crons.matchAll(focus)].map((m) => m.slice(1).map(Number));
  const [start, end, step] = clocks.find(([a]) => a !== Number(rth[1])) || [];
  ok(crons.includes(`"${RTH_CRON}"`) && crons.includes(`"${FOCUS_CRON}"`) && FOCUS_CRON === `${start}-${end}/${step} 13-21 * * MON-FRI`,
    `wrangler.toml carries the focus clock beside Tier 1's (${FOCUS_CRON})`);
  eq(step * 60, LIVE_KEYS["live:focus"].cadenceS,
    "and live:focus promises the cadence its cron keeps, so its Live pill lapses when a tick is missed, not before");
  ok(start % step !== Number(rth[1]) % step && end - start > 60 - 2 * step,
    `the focus ticks (minute ${start} of every ${step}) fall between Tier 1's (minute ${rth[1]}), on every step of the hour`);
  ok(crons.includes(`"${FUNDS_CRON}"`) && FUNDS_CRON === "2-57/5 13-21 * * MON-FRI" && LIVE_KEYS["live:funds"].cadenceS === 5 * 60,
    `wrangler.toml carries the funds clock (${FUNDS_CRON}), a minute after Tier 1's and a minute before the focus tick's, and live:funds promises its five-minute cadence`);
  ok(crons.includes(`"${HOUSEKEEPING_CRON}"`) && crons.includes(`"${SUMMARY_CRON}"`),
    "wrangler.toml carries the half-hour housekeeping clock and the quarter-hour summary clock beside them");
  const minutesOf = (cron) => {
    const field = cron.split(" ")[0];
    if (/^\*\/\d+$/.test(field)) { const n = Number(field.slice(2)); return Array.from({ length: 60 / n }, (_, i) => i * n); }
    return field.split(",").map(Number);
  };
  same(minutesOf(HOUSEKEEPING_CRON), [0, 30], "housekeeping fires on the hour and the half hour");
  same(minutesOf(SUMMARY_CRON), [15, 45], "the summary on the quarters between, so the two never share a firing");
  const cadenceMs = 30 * 60 * 1000;
  ok(MARKET_CRON_STALE_MS < cadenceMs,
    `the housekeeping cron refreshes a market snapshot older than ${MARKET_CRON_STALE_MS / 60000} minutes: under its own ` +
    "30-minute cadence, so a snapshot it wrote is due again at its next firing even when that firing is early by a few seconds");
  ok(MARKET_CRON_STALE_MS < MARKET_STALE_MS && MARKET_STALE_MS === 45 * 60 * 1000,
    `and under the reader's ${MARKET_STALE_MS / 60000}-minute staleness, so the cron, not a reader, keeps the snapshot fresh: ` +
    "before this the cron waited for 45 minutes of age and a reader in the window between found a stale snapshot and " +
    "fetched eight Yahoo quotes inline");
  eq(marketRefreshDue(26 * 60 * 1000, false), true, "outside the refresh window a 26-minute-old snapshot is refreshed");
  eq(marketRefreshDue(25 * 60 * 1000, false), false, "a 25-minute-old one is not");
  eq(marketRefreshDue(44 * 60 * 1000, true), true, "inside the window every firing refreshes");
  eq(marketRefreshDue(0, true), true, "whatever the age");
  eq(marketRefreshDue(Infinity, false), true, "a database with no snapshot is refreshed");
  eq(marketRefreshDue(NaN, false), true, "and so is one whose age cannot be read");
  eq(marketRefreshDue(-60 * 1000, false), false, "a snapshot stamped in the future counts as fresh");
}

{
  eq(lastCompletedSession(new Date("2026-07-08T21:00:00Z")), "2026-07-08",
    "Wednesday 17:00 ET: today's session has closed and settled, so today");
  eq(lastCompletedSession(new Date("2026-07-08T18:00:00Z")), "2026-07-07",
    "Wednesday 14:00 ET: today is still open, so yesterday");
  eq(lastCompletedSession(new Date("2026-07-08T20:15:00Z")), "2026-07-07",
    "the 16:15 settle edge itself still counts the day as open — the same edge the " +
    "refresh window keeps inclusive");
  eq(lastCompletedSession(new Date("2026-07-11T15:00:00Z")), "2026-07-10",
    "Saturday: the Friday before");
  eq(lastCompletedSession(new Date("2026-07-13T12:00:00Z")), "2026-07-10",
    "Monday 08:00 ET: still Friday, across the weekend");
  eq(lastCompletedSession(new Date("2026-01-14T21:30:00Z")), "2026-01-14",
    "Wednesday 16:30 ET in January — closed under standard time, where the same UTC " +
    "instant would still be open in July");
  eq(lastCompletedSession(new Date("2026-07-14T02:30:00Z")), "2026-07-13",
    "22:30 ET on Monday is Tuesday in UTC and is still Monday's session in New York");
  eq(lastCompletedSession("nope"), null, "an unreadable instant is null");
}

{
  const vm = await import("node:vm");
  const src = readFileSync(new URL("../assets/js/flows-ui.js", import.meta.url), "utf8");
  const pill = (iso, answer) => {
    const asked = [];
    let release = null;
    const ctx = {
      console, setTimeout, clearTimeout, setInterval, clearInterval, URL, AbortController,
      location: { href: "https://x.test/flows/" },
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      document: { addEventListener() {}, removeEventListener() {}, getElementById: () => null, querySelector: () => null,
        documentElement: { dataset: {}, style: {} }, body: { dataset: {} }, hidden: false },
      fetch: (url) => {
        asked.push(String(url));
        const body = typeof answer === "function" ? answer(asked.length - 1) : answer;
        return new Promise((resolve) => {
          release = () => resolve({ ok: body !== null, status: body ? 200 : 503, headers: { get: () => null },
            clone() { return this; }, json: async () => body, text: async () => JSON.stringify(body) });
        });
      },
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`(() => { const Real = Date; let fixed = Real.parse(${JSON.stringify(iso)}); globalThis.advance = (ms) => { fixed += ms; };
      globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(fixed); }
        static now() { return fixed; } }; })();`, ctx);
    vm.runInContext(src, ctx);
    return { ctx, UI: ctx.window.FlowsUI, asked, release: async () => { if (release) release(); for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); } };
  };

  {
    const F = pill("2026-10-12T12:00:00Z", null).UI.F;
    const inst = [Date.UTC(2026, 9, 11, 22, 30), Date.UTC(2026, 0, 1, 20, 59, 59), "2026-03-08T07:30:00Z", "2026-11-01T05:59:59Z",
      "2026-10-11T22:30:00+02:00", "2026-10-11 22:30:00.123456Z", "2026-10-11T22:30Z", new Date("2027-03-14T07:00:00Z"), 1767225600000,
      "2026-10-11", "2026-10-11T10:00:00", "2026-02-30T10:00:00Z", "2026-10-11T25:00:00Z", "0050-10-11T10:00:00Z", "junk", "", null, undefined,
      NaN, Infinity, -1, 0, 1, 8.64e15, 1e20, new Date(NaN), {}, [], true, "2026-10-11T10:00:00+25:00", "2026-10-11T10:00:00-0530"];
    const days = ["2026-10-12", "2026-11-02", "2026-02-30", "2026-10", "junk", null, "2026-10-12T00:00:00Z", "0050-10-12"];
    for (let h = 0; h < 24 * 800; h += 5) inst.push(Date.UTC(2026, 0, 1) + h * 3600000 + 1234567);
    for (const v of inst) {
      const c = TRT.clock(v);
      eq(F.time(v), c === null ? F.time(NaN) : c, "F.time equals the oracle clock for " + String(v));
      eq(F.time(v, false), TRT.clock(v, false) === null ? F.time(NaN) : TRT.clock(v, false), "and without the zone");
      eq(F.stamp(v), TRT.stamp(v), "F.stamp equals the oracle for " + String(v));
      eq(F.trtDay(v), TRT.day(v), "F.trtDay equals the oracle for " + String(v));
      for (const n of [Date.UTC(2026, 9, 11, 23, 0), "2026-10-11T10:00:00Z", "junk", null])
        eq(F.when(v, n), TRT.when(v, n), "F.when equals the oracle for " + String(v) + " against " + String(n));
      for (const d of days) eq(F.axis(v, d), TRT.axisMinutes(v, d), "F.axis equals the oracle for " + String(v) + " on " + String(d));
    }
    for (const m of [0, 1, 59, 60, 90, 1439, 1440, 1500, 2879, -1, -60, 12.7, NaN, Infinity, "5", null, undefined])
      eq(F.tick(m), TRT.tick(m), "F.tick equals the oracle for " + String(m));
    let n = 0;
    for (let d = "2026-01-01"; d < "2028-01-01"; d = new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10)) {
      const dow = new Date(d + "T12:00:00Z").getUTCDay();
      if (dow === 0 || dow === 6) continue;
      const o = TRT.axisMinutes(sessionOpen(d), d);
      eq(F.open(d), o, "F.open equals the oracle axis of the exchange open on " + d);
      n++;
    }
    ok(n > 480, "the open was swept over every weekday of two years");
    eq(F.open("2026-10-12"), 990, "the summer open is minute 990");
    eq(F.open("2026-11-02"), 1050, "the winter open is minute 1050");
    eq(F.open("2026-02-30"), null, "an impossible day has no open");
    eq(F.time("2026-10-11"), F.time(NaN), "a date-only instant prints the dash");
    eq(F.time("2026-10-11T10:00:00"), F.time(NaN), "and so does a zone-less one");
    eq(F.time("2026-10-12T13:31:00Z"), "16:31 TRT", "13:31Z is 16:31 TRT");
    eq(F.axis("2026-11-03T05:00:00Z", "2026-11-02") > F.axis("2026-11-02T22:00:00Z", "2026-11-02"), true,
      "the winter after-hours axis keeps increasing across TRT midnight");
    ok(!/ ET\b/.test(F.time(Date.now())), "no ET label is printed");
  }
  {
    const live = { expected: "2026-10-12", phase: { phase: "rth", endsAt: "2026-10-12T20:00:00.000Z" } };
    const p = pill("2026-10-12T14:00:00Z", live);
    p.ctx.fetch("/api/flows/now?k=market");
    await p.release();
    p.UI.freshness({ sessionDate: "2026-10-12", source: "board", generatedAt: "2026-10-12T12:30:00Z", readAt: "2026-10-11T18:00:00Z" });
    const d = p.UI.freshness.details();
    const f = Object.fromEntries(d.facts);
    eq(f.Market, "Open \u00b7 closes 23:00 TRT", "the Market fact says when the regular session closes in TRT");
    eq(f.Built, "15:30 TRT", "a Built time on the viewer's TRT day drops the date");
    eq(f["Price read"], "2026-10-11 21:00 TRT", "and another day keeps it");
    ok(d.notes.some((x) => /T\u00fcrkiye time \(TRT, UTC\+3, no daylight saving\)\. Session dates are US exchange dates\./.test(x)), "the popover carries the TRT note");
    ok(/today\u2019s session/.test(d.lead), "a session of the viewer's TRT day is today's");
    const pre = pill("2026-10-12T10:00:00Z", { expected: "2026-10-09", phase: { phase: "pre", endsAt: "2026-10-12T13:30:00.000Z" } });
    pre.ctx.fetch("/api/flows/now?k=market");
    await pre.release();
    eq(Object.fromEntries(pre.UI.freshness.details().facts).Market, "Pre-market \u00b7 opens 16:30 TRT", "the pre-market fact");
    const post = pill("2026-11-02T22:00:00Z", { expected: "2026-11-02", phase: { phase: "post", endsAt: "2026-11-03T01:00:00.000Z" } });
    post.ctx.fetch("/api/flows/now?k=market");
    await post.release();
    eq(Object.fromEntries(post.UI.freshness.details().facts).Market, "After hours \u00b7 ends 04:00 TRT", "the after-hours fact, in winter");
    const wk = pill("2026-10-10T12:00:00Z", { expected: "2026-10-09", phase: { phase: "closed", endsAt: "2026-10-12T08:00:00.000Z", nextOpen: "2026-10-12T13:30:00.000Z" } });
    wk.ctx.fetch("/api/flows/now?k=market");
    await wk.release();
    eq(Object.fromEntries(wk.UI.freshness.details().facts).Market, "Closed \u00b7 opens Mon 16:30 TRT", "a weekend close names the Monday open in TRT");
    const wint = pill("2026-11-28T12:00:00Z", { expected: "2026-11-27", phase: { phase: "closed", endsAt: "2026-11-30T09:00:00.000Z", nextOpen: "2026-11-30T14:30:00.000Z" } });
    wint.ctx.fetch("/api/flows/now?k=market");
    await wint.release();
    eq(Object.fromEntries(wint.UI.freshness.details().facts).Market, "Closed \u00b7 opens Mon 17:30 TRT", "and in winter it is 17:30");
    const old = pill("2026-10-10T12:00:00Z", { expected: "2026-10-09", phase: { phase: "closed", endsAt: "2026-10-12T08:00:00.000Z" } });
    old.ctx.fetch("/api/flows/now?k=market");
    await old.release();
    eq(Object.fromEntries(old.UI.freshness.details().facts).Market, "Closed", "an old server without nextOpen keeps the bare word");
    const late = pill("2026-10-12T22:30:00Z", { expected: "2026-10-12", phase: { phase: "post", endsAt: "2026-10-13T01:00:00.000Z" } });
    late.ctx.fetch("/api/flows/now?k=market");
    await late.release();
    late.UI.freshness({ sessionDate: "2026-10-12", source: "board" });
    ok(!/today\u2019s session/.test(late.UI.freshness.details().lead), "at 01:30 TRT on the 13th the 12th's session is not today's");
    ok(/Oct 12/.test(late.UI.freshness.details().lead), "it is named by its US date");
  }
  {
    const fresh = readFileSync(new URL("../assets/js/flows-fresh.js", import.meta.url), "utf8");
    const build = async (iso, expected, phase) => {
      const p = pill(iso, { serverNow: Date.parse(iso), expected, phase, keys: {} });
      p.ctx.fetch("/api/flows/now?k=market");
      await p.release();
      vm.runInContext(fresh, p.ctx);
      return p;
    };
    const closedPhase = { phase: "closed", endsAt: "2026-10-19T08:00:00.000Z", nextOpen: "2026-10-19T13:30:00.000Z" };
    const sat = await build("2026-10-17T12:00:00Z", "2026-10-16", closedPhase);
    const E = (p, extra) => p.ctx.window.FlowsUI.freshFrom({ state: "stale", reason: "missed-close", klass: "market", session: "2026-10-16", readAt: "2026-10-16T18:00:00.000Z", ...extra },
      { serverNow: Date.parse("2026-10-17T12:00:00Z"), phase: closedPhase });
    sat.UI.freshness({ sessionDate: "2026-10-16", source: "boards" });
    sat.UI.freshness({ ff: E(sat), source: "live:market" });
    eq(sat.UI.freshness.state(), "closed", "A CLOSED WEEKEND IS ONE WORD: a live key that never saw the Friday close (missed-close) does not turn a current Friday session Stale");
    ok(/The market is closed\. These readings are the last completed session, Oct 16/.test(sat.UI.freshness.details().lead), "and its popover says it is closed on the last completed session");
    sat.UI.freshness({ ff: E(sat, { reason: "behind", klass: "nightly" }), source: "events" });
    eq(sat.UI.freshness.state(), "stale", "a payload that is truly behind (not a missed close) still turns the closed pill Stale");
    const open = await build("2026-10-16T15:00:00Z", "2026-10-15", { phase: "rth", endsAt: "2026-10-16T20:00:00.000Z" });
    open.UI.freshness({ sessionDate: "2026-10-15", source: "boards" });
    open.UI.freshness({ ff: open.ctx.window.FlowsUI.freshFrom({ state: "stale", reason: "missed-close", klass: "market", session: "2026-10-15", readAt: "2026-10-15T18:00:00.000Z" }, { serverNow: Date.parse("2026-10-16T15:00:00Z"), phase: { phase: "rth" } }), source: "live:market" });
    eq(open.UI.freshness.state(), "stale", "while the market is open the same stale entry still counts");
  }
  {
    const p = pill("2026-09-23T20:30:00-04:00", null);
    const m = p.UI.freshness.market();
    ok(m.expected === "2026-09-22" && m.source === "local",
      "THE PILL'S OWN FALLBACK waits for the nightly until 21:00 ET, when it really lands (20:08 ET on 2026-09-24), " +
      "rather than calling every evening stale from 17:45");
    eq(pill("2026-09-23T21:00:00-04:00", null).UI.freshness.market().expected, "2026-09-23", "and expects it from 21:00");
  }
  {
    const p = pill("2026-11-27T12:00:00-05:00", { expected: "2026-11-25", phase: { phase: "rth", endsAt: "2026-11-27T18:00:00.000Z" } });
    p.UI.freshness({ sessionDate: "2026-11-25", source: "board" });
    ok(p.asked.length === 1 && /\/api\/flows\/now$/.test(p.asked[0]),
      "the day after Thanksgiving the weekday fallback would call the Wednesday session stale, so the pill asks the server once");
    eq(p.UI.freshness.state(), "fresh", "and while it asks it never flashes stale");
    await p.release();
    const m = p.UI.freshness.market();
    ok(m.expected === "2026-11-25" && m.source === "server" && m.open === true,
      "then it dates the page by the server's expected nightly session and the server's phase, not its own weekday calendar");
    eq(p.UI.freshness.state(), "fresh", "so the Wednesday session is current on the Friday after Thanksgiving, not stale");
    p.UI.freshness({ sessionDate: "2026-11-25", source: "board" });
    eq(p.asked.length, 1, "and it asks no more while the server's answer is fresh");
    for (let i = 0; i < 12; i++) {
      p.ctx.advance(2 * 60 * 1000);
      p.UI.freshness.market();
      p.UI.freshness.state();
    }
    eq(p.asked.length, 1,
      "NOR AN HOUR LATER: the local weekday calendar still runs ahead of the server around a holiday, but it has not moved " +
      "since the server answered, so no open tab sends /api/flows/now every minute for the day");
    p.ctx.advance(9 * 3600 * 1000 - 24 * 60 * 1000);
    p.UI.freshness.market();
    eq(p.asked.length, 2, "and once the local calendar moves on (21:00 ET) it asks the server again");
  }
  {
    const p = pill("2026-11-27T12:00:00-05:00", null);
    p.UI.freshness({ sessionDate: "2026-11-24", source: "board" });
    await p.release();
    eq(p.UI.freshness.state(), "stale", "when the server cannot be reached, the fallback's stale stands: a truly old page still says so");
  }
  {
    const p = pill("2026-09-25T12:00:00-04:00", { expected: "2026-09-24", phase: { phase: "rth", endsAt: "2026-09-25T20:00:00.000Z" } });
    p.ctx.fetch("/api/flows/now?k=market");
    await p.release();
    p.UI.freshness({ sessionDate: "2026-09-16", source: "card", primary: true });
    p.UI.freshness({ sessionDate: "2026-09-24", source: "card-x" });
    eq(p.UI.freshness.state(), "stale",
      "A PRIMARY SOURCE DATES THE PAGE: a 09-16 card with a 09-24 card-x beside it is stale, where the newest-wins rule said " +
      "Sep 24 over MU's nine-day-old price");
    const q = pill("2026-09-25T12:00:00-04:00", null);
    q.UI.freshness({ sessionDate: "2026-09-16", source: "a" });
    q.UI.freshness({ sessionDate: "2026-09-24", source: "b" });
    eq(q.UI.freshness.state(), "fresh", "without a primary the newest session still wins, as before");
  }
  {
    const fresh = readFileSync(new URL("../assets/js/flows-fresh.js", import.meta.url), "utf8");
    const rth = { phase: "rth", session: "2026-09-29", trading: true, endsAt: "2026-09-29T20:00:00.000Z" };
    const p = pill("2026-09-29T13:45:00-04:00", { serverNow: Date.parse("2026-09-29T13:45:00-04:00"), expected: "2026-09-28", phase: rth, keys: {} });
    const vmNow = () => p.ctx.Date.now();
    p.ctx.fetch("/api/flows/now?k=market");
    await p.release();
    vm.runInContext(fresh, p.ctx);
    const UI = p.ctx.window.FlowsUI;
    const entry = (state, session, extra = {}) => UI.freshFrom({ state, reason: state === "stale" ? "behind" : "session", klass: "nightly", session, readAt: "2026-09-29T02:00:00.000Z", ...extra },
      { serverNow: vmNow(), phase: rth });
    UI.freshness({ sessionDate: "2026-09-28", source: "boards" });
    UI.freshness({ readAt: new Date(vmNow() - 60000).toISOString(), live: true, source: "live:market" });
    eq(UI.freshness.state(), "fresh", "boards current and a price read a minute ago, with no streamed price registered, is Fresh and not Live");
    UI.freshness({ ff: { stateAt: () => "live" }, source: "rt:px", role: "primary" });
    eq(UI.freshness.state(), "live", "the home page as it stands: a streamed price registered as the primary entry and inside its window is Live");
    UI.freshness({ ff: entry("fresh", "2026-09-28"), source: "regime" });
    UI.freshness({ ff: entry("fresh", "2026-09-28"), source: "market" });
    eq(UI.freshness.state(), "live", "with every other payload current the pill stays Live");
    ok(/Everything else is the last completed session/.test(UI.freshness.details().lead), "and says so");
    UI.freshness({ ff: entry("stale", "2026-09-15", { reason: "behind" }), source: "events" });
    UI.freshness({ ff: entry("stale", "2026-09-22", { reason: "behind" }), source: "scoretrack" });
    eq(UI.freshness.state(), "stale",
      "THE PILL IS THE WORST CASE: two payloads a week behind turn it stale under a fresh price read and a current board " +
      "(it read Live, 'Everything else is the last completed session', with the two old dates only inside the popover)");
    const d = UI.freshness.details();
    ok(/Past the server.s stale line: Events, Scoretrack\./.test(d.lead) && !/Everything else is the last completed session/.test(d.lead),
      "the popover's lead names the lagging payloads and no longer claims the rest is the last completed session");
    const payloads = d.facts.find((f) => f[0] === "Payloads");
    eq(payloads && payloads[1], "4 of 6 current", "counts them against every payload the page registered (boards, the streamed price, regime, market, events, scoretrack)");

    UI.freshness({ ff: entry("fresh", "2026-09-28"), source: "events" });
    UI.freshness({ ff: entry("fresh", "2026-09-28"), source: "scoretrack" });
    eq(UI.freshness.state(), "live", "a payload that catches up (re-registered current) clears the pill");
    const lapse = vmNow() + 10 * 60000;
    UI.freshness({ ff: { stateAt: () => (vmNow() >= lapse ? "stale" : "live") }, source: "strips" });
    eq(UI.freshness.state(), "live", "A SOURCE THAT LAPSES BY THE CLOCK: live while its window runs");
    p.ctx.advance(11 * 60000);
    eq(UI.freshness.state(), "stale", "and the pill turns stale on its own when the window ends, with no new data and no call from the page");
    ok(/Past the server.s stale line: Live prices\./.test(UI.freshness.details().lead), "naming it");
    eq(UI.freshAggregate(["live", "fresh"], "rth"), "live", "page aggregate: live if any module is live");
    const P = (state) => ({ state, role: "primary" }), Q = (state) => ({ state, role: "secondary" });
    eq(UI.freshAll([P("live"), Q("fresh")]), "live", "freshAll: every primary entry live and none stale is live, a merely fresh secondary entry notwithstanding");
    eq(UI.freshAll([P("live"), P("fresh")]), "fresh", "a primary entry that is not live keeps the page from Live");
    eq(UI.freshAll(["live", "live", Q("live")]), "fresh", "and without a primary entry nothing is Live, however many entries are");
    eq(UI.freshAll([P("live"), "stale"]), "stale", "an entry with no role that is stale is stale");
    eq(UI.freshAll([P("stale")]), "stale", "and so is a primary one");
    eq(UI.freshAll([P("live"), Q("stale")]), "fresh", "a stale secondary entry takes the page off Live but is only Fresh: a thin topic does not turn the pill into a Stale it would be ignored for");
    eq(UI.freshAll([]), "fresh", "an empty list claims nothing");
    eq(UI.freshAggregate(["live", "stale"], "rth"), "stale", "stale if any is stale");
    eq(UI.freshAggregate(["fresh", "closed"], "post"), "closed", "closed outside the session when nothing is live");
    eq(UI.freshAggregate([], "rth"), "pending", "and pending before any payload");
    eq(UI.freshAggregate(["fresh", "closed"], "rth"), "fresh", "a fresh module in session outranks a closed one");
    eq(UI.freshAggregate(["closed", "closed"], "rth"), "closed", "and all closed is closed");
    eq(UI.freshAggregate([null, { stateAt: () => "stale" }]), "stale", "an absent module is skipped and a module object is asked for its state");
  }
  {
    const at = "2026-09-29T13:45:00-04:00";
    const rth = { phase: "rth", session: "2026-09-29", trading: true, endsAt: "2026-09-29T20:00:00.000Z" };
    const p = pill(at, { serverNow: Date.parse(at), expected: "2026-09-28", phase: rth, keys: {} });
    p.ctx.fetch("/api/flows/now?k=market");
    await p.release();
    p.UI.freshness({ sessionDate: "2026-09-28", source: "boards" });
    p.UI.freshness({ readAt: new Date(Date.parse(at) - 60000).toISOString(), live: true, source: "live:market" });
    p.UI.freshness({ sessionDate: "2026-09-28", source: "regime" });
    eq(p.UI.freshness.state(), "fresh", "every dated source on the expected session and a price read a minute ago, with no streamed price, is Fresh");
    p.UI.freshness({ ff: { stateAt: () => "live" }, source: "rt:px", role: "primary" });
    eq(p.UI.freshness.state(), "live", "with the streamed price inside its window, every dated source on the expected session is Live");
    ok(/Everything else is the last completed session/.test(p.UI.freshness.details().lead), "says the rest is the last completed session");
    p.UI.freshness({ sessionDate: "2026-09-22", source: "regime" });
    p.UI.freshness({ sessionDate: "2026-09-15", source: "events" });
    const d = p.UI.freshness.details();
    eq(p.UI.freshness.state(), "live",
      "SESSION-DATED SOURCES ARE JUDGED BY THEIR NEWEST DATE: the pill stays Live under a price read a minute ago (only a source that carries the server's verdict can turn it stale)");
    ok(!/Everything else is the last completed session/.test(d.lead) && /2 of 4 payloads are older: Regime Sep 22, Events Sep 15\./.test(d.lead),
      `BUT THE LEAD NO LONGER CONTRADICTS ITS FACTS: it named 'Everything else is the last completed session' above Regime Sep 22 and Events Sep 15 (${d.lead})`);
    eq(d.facts.find((f) => f[0] === "Payloads")[1], "2 of 4 current", "and the count agrees with the lead");
  }
  {
    const p = pill("2026-09-29T13:45:00-04:00", null);
    p.UI.freshness({ sessionDate: "2026-09-29", source: "board" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "live:strips" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "live:news" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "board?side=long" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "board?side=short" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "lk?k=market" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "flowalerts" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "pulse" });
    const lead = p.UI.freshness.details().lead;
    eq(lead, "Past the server\u2019s stale line: Live prices, Headlines, Board, Market, Flow alerts, Pulse.",
      `READER-FACING NAMES: no live: prefix, no query string, a source's two queries named once, the internal keys in words (${lead})`);
    eq(p.UI.freshness.details().facts.find((f) => f[0] === "Payloads")[1], "1 of 8 current",
      "and the count is of sources, not of names: two boards behind one name are still two lapsed payloads");
  }
  {
    const p = pill("2026-09-29T13:45:00-04:00", null);
    p.UI.freshness({ sessionDate: "2026-09-28", source: "board" });
    p.UI.freshness({ ff: { stateAt: () => "stale" }, source: "strips" });
    eq(p.UI.freshness.state(), "stale", "A PAGE WITHOUT THE HELPER (the boards) registers its own verdict: a stale overlay turns the pill stale");
    eq(p.UI.freshness.details().facts.find((f) => f[0] === "Expected")[1], null, "and the popover does not call the session behind");
    ok(/Past the server.s stale line: Live prices\./.test(p.UI.freshness.details().lead), "it names the source that lapsed instead of repeating the session line");
    const bar = { dataset: {}, setAttribute() {}, replaceChildren() {} };
    const q = pill("2026-09-29T13:45:00-04:00", null);
    const anyEl = () => new Proxy({ dataset: {}, style: {}, classList: { add() {}, remove() {} } }, { get: (t, k) => (k in t ? t[k] : () => anyEl()) });
    q.ctx.Node = class {};
    q.ctx.document.createElementNS = anyEl;
    q.ctx.document.createElement = anyEl;
    q.ctx.document.getElementById = (id) => (id === "fxFresh" ? bar : null);
    q.UI.freshness({ sessionDate: "2026-09-29", source: "board" });
    q.UI.freshness({ ff: { stateAt: () => "stale" }, source: "strips" });
    eq(bar.dataset.label, "Stale", "and the pill's word is Stale, not the board's own date, when the session is current and a source is not");
    eq(bar.dataset.state, "stale", "the pill states it");
    eq(q.ctx.document.body.dataset.fxFresh, "stale", "AND THE BODY STATES WHAT THE PILL STATES: the brand mark's rules read the body, so a state written on the pill alone would leave the mark lit beside a stale pill");
  }
  {
    const fresh = readFileSync(new URL("../assets/js/flows-fresh.js", import.meta.url), "utf8");
    const rth = { phase: "rth", session: "2026-09-29", trading: true, endsAt: "2026-09-29T20:00:00.000Z" };
    const at = Date.parse("2026-09-29T13:45:00-04:00");
    const entry = (klass, readAgo, state, reason) => ({ updatedAt: 1, state, reason, klass, readAt: new Date(at - readAgo).toISOString(),
      session: "2026-09-29", cadenceS: 900, liveUntil: new Date(at - readAgo + 1200000).toISOString(), staleAt: new Date(at - readAgo + 2700000).toISOString(), source: "actions" });
    const body = { serverNow: at, expected: "2026-09-28", phase: rth, keys: {
      "live:market": entry("market", 120000, "live", "cadence"), "live:strips": entry("breadth", 3 * 3600000, "stale", "behind") } };
    const p = pill("2026-09-29T13:45:00-04:00", body);
    vm.runInContext(fresh, p.ctx);
    const UI = p.ctx.window.FlowsUI;
    UI.freshness({ sessionDate: "2026-09-28", source: "boards" });
    UI.freshness({ readAt: new Date(at - 60000).toISOString(), live: true, source: "live:market" });
    UI.freshness({ ff: { stateAt: () => "live" }, source: "rt:px", role: "primary" });
    eq(UI.freshness.state(), "live", "before the first beat the page reads Live");
    const hb = UI.heartbeat({ keys: ["market", "strips"], page: "overview" });
    await p.release();
    hb.stop();
    eq(UI.freshness.state(), "stale",
      "EVERY KEY THE HEARTBEAT READS IS A SOURCE: a strips key three hours old turns the pill stale on the first beat, with no call from the page " +
      "(the page needed a line per region, and the home page made two of them)");
    ok(/Past the server.s stale line: Live prices\./.test(UI.freshness.details().lead), "and the popover names it");
    ok(UI.freshness.details().facts.find((f) => f[0] === "Payloads")[1] === "3 of 4 current", "against the sources registered (boards, the streamed price, market, strips)");
  }
  {
    const fresh = readFileSync(new URL("../assets/js/flows-fresh.js", import.meta.url), "utf8");
    const closed = { phase: "closed", session: "2026-09-28", trading: false, endsAt: "2026-09-29T08:00:00.000Z" };
    const p = pill("2026-09-28T18:00:00-04:00", (i) => ({ serverNow: Date.now(), expected: i ? "2026-09-28" : "2026-09-25", phase: closed, keys: {} }));
    vm.runInContext(fresh, p.ctx);
    const UI = p.ctx.window.FlowsUI;
    UI.freshness({ sessionDate: "2026-09-25", source: "board", primary: true });
    const hb = UI.heartbeat({ keys: ["market"], page: "overview" });
    ok(p.asked.length === 1 && /\/api\/flows\/now\?k=market$/.test(p.asked[0]),
      "A HEARTBEAT PAGE ACROSS THE NIGHTLY: at 18:00 ET Monday the heartbeat's keyed beat is the only /api/flows/now request");
    eq(UI.freshness.state(), "closed", "and the pill holds closed while that beat is in flight rather than asking bare beside it");
    await p.release();
    eq(UI.freshness.state(), "closed", "the beat says the Friday session is still the expected one, so the Friday readings are current");
    p.ctx.advance(179 * 60 * 1000);
    UI.freshness.state();
    eq(p.asked.length, 1, "for the rest of the evening nothing asks: the heartbeat sleeps through the closed phase and the pill agrees with it");
    p.ctx.advance(60 * 1000);
    eq(UI.freshness.state(), "closed", "at 21:00 ET the local calendar moves on to Monday and the pill asks once, holding its verdict while it does");
    ok(p.asked.length === 2 && /\/api\/flows\/now$/.test(p.asked[1]),
      "one bare /api/flows/now of its own, because a heartbeat that last answered three hours ago is asleep until pre-open, not running");
    await p.release();
    eq(UI.freshness.state(), "stale", "and the answer, expected 2026-09-28, turns the Friday readings stale: the archive landed and this tab is behind it");
    ok(/Sep 25 session; the last completed session is Sep 28/.test(UI.freshness.details().lead), "which the popover says in words");
    p.ctx.advance(4.5 * 3600 * 1000);
    UI.freshness.state();
    eq(p.asked.length, 2, "and it asks no more all night: the server's answer is the newer session and the local calendar has not moved again");
    hb.stop();
  }
  {
    const fresh = readFileSync(new URL("../assets/js/flows-fresh.js", import.meta.url), "utf8");
    const p = pill("2026-09-28T21:30:00-04:00", null);
    vm.runInContext(fresh, p.ctx);
    const UI = p.ctx.window.FlowsUI;
    UI.freshness({ sessionDate: "2026-09-25", source: "board", primary: true });
    const hb = UI.heartbeat({ keys: ["market"], page: "overview" });
    await p.release();
    eq(UI.freshness.state(), "closed", "A HEARTBEAT WHOSE BEATS FAIL: for the first 20 s of the page the pill waits for the beat that never answers");
    p.ctx.advance(25 * 1000);
    eq(UI.freshness.state(), "closed", "then it asks for itself, holding its verdict while the request is out");
    ok(p.asked.length === 2 && /\/api\/flows\/now$/.test(p.asked[1]), "a failed keyed beat is not a running heartbeat, so the pill's own fallback is not suppressed");
    await p.release();
    eq(UI.freshness.state(), "stale", "and when that fails too the local calendar's stale stands, as it did before the heartbeat existed");
    hb.stop();
  }
}

console.log(`✓ flows-freshness: ${checks} assertions — an Eastern clock and the engine's own day and close rules ` +
  `proven equal to the IANA zone at every half hour ${FIRST_YEAR}-${LAST_YEAR} rather than a fixed offset, one NYSE ` +
  `calendar matching the exchange's published 2026-2028 holidays and early closes, every holiday to 2032 stepped over ` +
  `by the nightly, the brief, the phase, the variation horizon and the session count, a window inclusive at both stated edges, the same UTC ` +
  `instant inside in July and outside in January, dead weekends, and a cadence constant the ` +
  `pages can quote without lying, and an instant's EASTERN day told from the first ten ` +
  `characters of its ISO stamp — with the epoch refused rather than published as 1969`);
