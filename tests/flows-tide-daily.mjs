import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as LEAF from "../shared/flows-tide-daily.js";
import * as LEG from "../scripts/flows-legs/tide-daily.mjs";
import { fakeIndexRows, fakeTideRows } from "../scripts/flows-legs/tide-daily-fake.mjs";
import { CALL_COST, callModel, NOMINAL_SHAPE, CALL_BUDGET } from "../scripts/flows-nightly/vendor-params.mjs";
import { STAGES } from "../scripts/flows-nightly/stages.mjs";
import { DEEPEN } from "../shared/flows-deepen.js";
import { CODES, validate } from "../shared/flows-contracts.js";
import { productById } from "../shared/flows-products.js";
import { INGEST_VIEW_KEY_RE } from "../server/store.js";
import { lintText } from "./lib/copy-lint.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const same = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const CAL = JSON.parse(readFileSync(new URL("fixtures-calendar.json", import.meta.url), "utf8"));
const REF = JSON.parse(readFileSync(new URL("fixtures-tide-daily.json", import.meta.url), "utf8"));
const HOLIDAYS = new Set(CAL.holidays);
const EARLY = new Map(CAL.earlyCloses.map((e) => [e.d, Number(e.close.slice(0, 2)) * 60 + Number(e.close.slice(3))]));

const NY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function nyParts(ms) {
  const p = Object.fromEntries(NY.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
function nyInstant(day, minutes) {
  const [y, m, d] = day.split("-").map(Number);
  for (const off of [4, 5]) {
    const ms = Date.UTC(y, m - 1, d, 0, minutes) + off * 3600000;
    const p = nyParts(ms);
    if (p.day === day && p.minutes === minutes) return { ms, off };
  }
  throw new Error("no instant for " + day + " " + minutes);
}
const closeOf = (day) => nyInstant(day, EARLY.get(day) || 16 * 60).ms;
const isSessionDay = (day) => {
  const w = new Date(day + "T00:00:00Z").getUTCDay();
  return w !== 0 && w !== 6 && !HOLIDAYS.has(day);
};
function sessionsEnding(day, n) {
  const out = [];
  for (let ms = Date.parse(day + "T00:00:00Z"); out.length < n; ms -= 86400000) {
    const d = new Date(ms).toISOString().slice(0, 10);
    if (isSessionDay(d)) out.push(d);
  }
  return out.reverse();
}

let seed = 0x7ade2026;
const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const pick = (list) => list[Math.floor(rnd() * list.length)];
const shuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const SESSION = "2026-08-24";
const NEXT = "2026-08-25";
const WINDOW = sessionsEnding(SESSION, 252);
const WINDOW_NEXT = sessionsEnding(NEXT, 252);
const stamp = (day, minutes, form = "z") => {
  const at = nyInstant(day, minutes);
  if (form === "z") return new Date(at.ms).toISOString();
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0"), mm = String(minutes % 60).padStart(2, "0");
  return `${day}T${hh}:${mm}:00-0${at.off}:00`;
};
const row = (day, minutes, call, put, form) => ({ timestamp: stamp(day, minutes, form), net_call_premium: call, net_put_premium: put, net_volume: 1 });

const wordy = (v) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^[-+.\d]/.test(v.trim()) && /\d/.test(v) && Number.isFinite(Number(v)) ? Number(v) : null);
const dollars = (v) => Math.sign(v) * Math.floor(Math.abs(v) + 0.5) + 0;
function oracleReading(rows, day, slackMin = 10) {
  if (!rows.length) return { ok: false, why: "empty" };
  let last = null, ofDay = 0;
  rows.forEach((r) => {
    const at = typeof r.timestamp === "string" ? Date.parse(r.timestamp) : NaN;
    if (!Number.isFinite(at) || nyParts(at).day !== day) return;
    ofDay++;
    const c = wordy(r.net_call_premium), p = wordy(r.net_put_premium);
    if (c === null || p === null) return;
    if (last === null || at > last.at) last = { at, c, p };
  });
  if (!ofDay) return { ok: false, why: "other" };
  if (!last) return { ok: false, why: "unshaped" };
  if (last.at < closeOf(day) - slackMin * 60000) return { ok: false, why: "partial" };
  return { ok: true, netCall: dollars(last.c), netPut: dollars(last.p), net: dollars(last.c) - dollars(last.p) };
}

const READING_DAYS = ["2026-08-24", "2026-07-02", "2026-12-04", "2026-11-27", "2026-12-24", "2026-03-09", "2026-11-02", "2025-12-04"];
function randomDay(day) {
  const minutes = shuffle(Array.from({ length: 106 }, (_, i) => 450 + i * 5)).slice(0, 2 + Math.floor(rnd() * 30));
  const rows = [];
  const value = () => {
    const v = (rnd() - 0.5) * 2e9;
    const kind = rnd();
    return kind < 0.4 ? v.toFixed(4) : kind < 0.7 ? v : kind < 0.8 ? Math.round(v) + 0.5 : kind < 0.9 ? String(Math.round(v)) : -(Math.round(v) + 0.5);
  };
  for (const m of minutes) {
    const r = row(day, m, value(), value(), rnd() < 0.5 ? "z" : "off");
    const cut = rnd();
    if (cut < 0.06) r.net_call_premium = pick([null, "", "n/a", undefined, true]);
    else if (cut < 0.12) r.net_put_premium = pick([null, "", "n/a", undefined, false]);
    else if (cut < 0.15) r.timestamp = pick(["", "yesterday", null, 20260824]);
    rows.push(r);
  }
  const before = sessionsEnding(day, 2)[0];
  for (let i = 0; i < 3; i++) rows.push(row(before, 600 + i * 55, value(), value(), "z"));
  if (rnd() < 0.3) rows.push(row(day, 19 * 60 + 30, value(), value(), "z"));
  if (rnd() < 0.2) rows.push(null, "row", 7);
  return shuffle(rows);
}

function leafBattery(L) {
  const bad = [];
  const rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const J = (v) => JSON.stringify(v);

  rule("constants: a year of sessions, twenty days to state anything, sixty-three recent, ninety per cent for an index", () =>
    L.TIDE_DAYS === 252 && L.TIDE_FOLLOW_MIN_DAYS === 20 && L.TIDE_RECENT_DAYS === 63 && L.TIDE_INDEX_MIN_SHARE === 0.9 && L.TIDE_TRIES_MAX === 3 &&
    L.TIDE_CLOSE_SLACK_MIN === 10 && L.TIDE_READS_MAX === 260 && L.TIDE_Z === 1.96 && L.TIDE_RANK_VAR === 1.06 && L.TIDE_DAILY_KEY === "tide-daily");
  rule("indexes: the Nasdaq-100 first, then its fund", () => J(L.TIDE_INDEXES.map((i) => [i.symbol, i.label, i.said])) === J([["NDX", "Nasdaq-100", "the Nasdaq-100"], ["QQQ", "QQQ (Nasdaq-100 fund)", "QQQ"]]));
  rule("cols: the six columns in their stated order", () => J(L.TIDE_COLS) === J(["d", "netCall", "netPut", "net", "close", "open"]));

  rule("window: 252 sessions ending at the session, by the exchange's own holiday list", () => J(L.windowDays(SESSION)) === J(WINDOW) && J(L.windowDays(NEXT)) === J(WINDOW_NEXT));
  rule("window: a shorter count, and a day that is not a session has none", () => J(L.windowDays(SESSION, 3)) === J(WINDOW.slice(-3)) && L.windowDays("2026-08-23").length === 0 && L.windowDays("2026-07-03").length === 0 && L.windowDays("nope").length === 0);
  rule("previous day: the session before, across a weekend and a holiday", () => L.previousDay("2026-08-24") === "2026-08-21" && L.previousDay("2026-07-06") === "2026-07-02" && L.previousDay("2026-08-23") === null);

  rule("figure: numbers and numeric text, nothing else", () =>
    L.figure("12.5") === 12.5 && L.figure(" -3e2 ") === -300 && L.figure(".5") === 0.5 && L.figure(7) === 7 && L.figure("+4") === 4 &&
    [null, undefined, "", " ", "n/a", "0x10", "1e", "12,5", "Infinity", NaN, Infinity, true, [], {}].every((v) => L.figure(v) === null));

  rule("reading: 240 random days equal an independent reading through the zone database", () => {
    for (let i = 0; i < 240; i++) {
      const day = pick(READING_DAYS), rows = randomDay(day);
      const want = oracleReading(rows.filter((r) => r !== null && typeof r === "object"), day), got = L.dayReading(rows, day);
      if (got.ok !== want.ok) return false;
      if (!want.ok && got.why !== want.why) return false;
      if (want.ok && (got.netCall !== want.netCall || got.netPut !== want.netPut || got.net !== want.net)) return false;
    }
    return true;
  });
  rule("reading: the last reading of the date wins, whatever the order of the rows", () => {
    const rows = [row(SESSION, 600, "5", "9"), row(SESSION, 965, "-451000000.4", "145000000.4"), row(SESSION, 900, "1", "2")];
    return [rows, rows.slice().reverse(), [rows[1], rows[2], rows[0]]].every((list) => { const g = L.dayReading(list, SESSION); return g.ok && g.netCall === -451000000 && g.netPut === 145000000 && g.net === -596000000 && g.n === 3; });
  });
  rule("reading: net is net calls less net puts of the whole dollars stored", () => { const g = L.dayReading([row(SESSION, 960, "100.4", "-50.4")], SESSION); return g.ok && g.netCall === 100 && g.netPut === -50 && g.net === 150; });
  rule("reading: a half dollar rounds away from zero on both sides", () => { const g = L.dayReading([row(SESSION, 960, 145000000.5, -145000000.5)], SESSION); return g.ok && g.netCall === 145000001 && g.netPut === -145000001; });
  rule("reading: a reading after the close of the same Eastern date counts, though its UTC date is the next", () => {
    const g = L.dayReading([row(SESSION, 960, "1", "1"), row(SESSION, 20 * 60 + 30, "77", "11")], SESSION);
    return g.ok && g.netCall === 77 && g.net === 66 && stamp(SESSION, 20 * 60 + 30).slice(0, 10) === "2026-08-25";
  });
  rule("reading: ten minutes before the close is the line, from both sides", () =>
    L.dayReading([row(SESSION, 950, "1", "2")], SESSION).ok === true && J(L.dayReading([row(SESSION, 949, "1", "2")], SESSION).why) === J("partial") &&
    L.dayReading([row(SESSION, 949, "1", "2")], SESSION, { slackMin: 11 }).ok === true);
  rule("reading: an early close moves the line to one o'clock", () =>
    L.dayReading([row("2026-11-27", 775, "1", "2")], "2026-11-27").ok === true && L.dayReading([row("2026-11-27", 765, "1", "2")], "2026-11-27").why === "partial" &&
    L.dayReading([row("2026-08-24", 775, "1", "2")], "2026-08-24").why === "partial");
  rule("reading: summer and winter offsets, written with Z or with the offset, read the same", () =>
    ["2026-07-02", "2026-12-04"].every((day) => J(L.dayReading([row(day, 960, "3", "1", "z")], day)) === J(L.dayReading([row(day, 960, "3", "1", "off")], day)) && L.dayReading([row(day, 960, "3", "1", "off")], day).ok));
  rule("reading: no rows, rows of another date, and rows with one figure are three different answers", () =>
    L.dayReading([], SESSION).why === "empty" && L.dayReading(null, SESSION).why === "empty" &&
    L.dayReading([row("2026-08-21", 960, "1", "2")], SESSION).why === "other" &&
    L.dayReading([row(SESSION, 960, null, "2"), row(SESSION, 955, "1", "")], SESSION).why === "unshaped");
  rule("reading: a row with one figure never stands in for the last reading", () => { const g = L.dayReading([row(SESSION, 955, "10", "4"), row(SESSION, 960, "99", null)], SESSION); return g.ok && g.netCall === 10 && g.netPut === 4; });
  rule("reading: a day that is not a session is never read", () => L.dayReading([row("2026-08-22", 960, "1", "2")], "2026-08-22").ok === false);

  const heldOf = (days) => new Map(days.map((d, i) => [d, { netCall: 1000 + i, netPut: 400 - i }]));
  const stored = (days, extra = {}) => ({ v: 1, cols: L.TIDE_COLS.slice(), days: days.map((d, i) => [d, 1000 + i, 400 - i, 600 + 2 * i, null, null]), ...extra });
  rule("held: the stored days inside the window, read by column name", () => {
    const h = L.heldDays(stored(WINDOW.slice(-3)), WINDOW);
    const turned = { v: 1, cols: ["netPut", "d", "netCall"], days: [[7, WINDOW[251], 9]] };
    return h.size === 3 && J(h.get(WINDOW[251])) === J({ netCall: 1002, netPut: 398 }) && J([...L.heldDays(turned, WINDOW)]) === J([[WINDOW[251], { netCall: 9, netPut: 7 }]]);
  });
  rule("held: a day outside the window, a broken row and another version hold nothing", () =>
    L.heldDays(stored(["2020-01-02"]), WINDOW).size === 0 && L.heldDays({ v: 1, cols: L.TIDE_COLS.slice(), days: [[WINDOW[0], 1.5, 2, 0, null, null], "x", [WINDOW[1]]] }, WINDOW).size === 0 &&
    L.heldDays({ ...stored(WINDOW.slice(-3)), v: 2 }, WINDOW).size === 0 && L.heldDays(null, WINDOW).size === 0 && L.heldDays({ v: 1, cols: ["d"], days: [] }, WINDOW).size === 0);
  rule("tries: kept for days in the window that are still not held", () => {
    const held = heldOf([WINDOW[251]]);
    return J(L.triesOf({ tries: { [WINDOW[250]]: 2, [WINDOW[251]]: 1, "2020-01-02": 3, [WINDOW[249]]: 0, [WINDOW[248]]: "2" } }, WINDOW, held)) === J({ [WINDOW[250]]: 2 }) && J(L.triesOf(null, WINDOW, held)) === "{}";
  });

  rule("plan: the newest missing sessions first, under the cap", () => {
    const p = L.planReads({ window: WINDOW, held: new Map(), cap: 12 });
    return J(p.ask) === J(WINDOW.slice(-12).reverse()) && p.waiting === 240 && p.given === 0;
  });
  rule("plan: a held session is never asked for, and a session tried three times is given up", () => {
    const held = heldOf([WINDOW[251], WINDOW[249]]);
    const p = L.planReads({ window: WINDOW, held, tries: { [WINDOW[250]]: 3, [WINDOW[248]]: 2 }, cap: 3 });
    return J(p.ask) === J([WINDOW[248], WINDOW[247], WINDOW[246]]) && p.given === 1 && p.waiting === 252 - 2 - 1 - 3;
  });
  rule("plan: nothing to ask when the window is held, and a cap of zero asks nothing", () =>
    L.planReads({ window: WINDOW, held: heldOf(WINDOW) }).ask.length === 0 && J(L.planReads({ window: WINDOW, held: new Map(), cap: 0 })) === J({ ask: [], waiting: 252, given: 0 }));

  const bars = (days, o = 100, c = 101) => days.map((d, i) => ({ d, o: o + i, c: c + i }));
  rule("index map: positive closes by day, an open that is not positive is no open", () => {
    const m = L.indexMap([{ d: "2026-08-24", o: 10, c: 11 }, { d: "2026-08-21", o: 0, c: 9 }, { d: "2026-08-20", o: 5, c: 0 }, { d: "bad", o: 1, c: 1 }, null]);
    return m.size === 2 && J(m.get("2026-08-24")) === J({ c: 11, o: 10 }) && J(m.get("2026-08-21")) === J({ c: 9, o: null });
  });
  const series = (ndx, qqq) => [ndx && { symbol: "NDX", label: "Nasdaq-100", said: "the Nasdaq-100", map: L.indexMap(bars(ndx)) }, qqq && { symbol: "QQQ", label: "QQQ (Nasdaq-100 fund)", said: "QQQ", map: L.indexMap(bars(qqq)) }].filter(Boolean);
  const TEN = WINDOW.slice(-10);
  rule("index: the Nasdaq-100 when it covers nine days in ten, though the fund covers all", () => { const p = L.chooseIndex(series(TEN.slice(1), TEN), TEN); return p.symbol === "NDX" && p.covered === 9 && p.share === 0.9; });
  rule("index: the fund when the Nasdaq-100 covers eight in ten", () => L.chooseIndex(series(TEN.slice(2), TEN), TEN).symbol === "QQQ");
  rule("index: when neither covers nine in ten, the one that covers more, the Nasdaq-100 on a tie", () =>
    L.chooseIndex(series(TEN.slice(5), TEN.slice(3)), TEN).symbol === "QQQ" && L.chooseIndex(series(TEN.slice(4), TEN.slice(0, 6)), TEN).symbol === "NDX");
  rule("index: none when nothing was read or nothing falls on a held day", () =>
    L.chooseIndex([], TEN) === null && L.chooseIndex(series(["2020-01-02"], null), TEN) === null && L.chooseIndex(null, TEN) === null);

  rule("follow: every world of the reference, both bases, to the last digit", () => REF.worlds.every((w) => {
    const rows = w.rows.map(([net, open, close, prev]) => ({ net, open, close, prev }));
    return J(L.followOf(rows, "session")) === J(w.session) && J(L.followOf(rows, "day")) === J(w.day);
  }));
  rule("follow: the reference was made with this module's constants", () => J(REF.constants) === J({ z: L.TIDE_Z, rankVar: L.TIDE_RANK_VAR, minDays: L.TIDE_FOLLOW_MIN_DAYS, recentDays: L.TIDE_RECENT_DAYS }));
  rule("follow: a day with a zero tide or a flat index is in the correlation and not in the count of directions", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ net: i === 0 ? 0 : i % 2 ? 5 + i : -5 - i, open: 100, close: i === 1 ? 100 : i % 2 ? 101 + i / 100 : 99 - i / 100, prev: 100 }));
    const f = L.followOf(rows, "session");
    return f.n === 30 && f.sameSign.n === 28 && f.sameSign.k === 28 && f.corr.n === 30;
  });

  const HELD = heldOf(WINDOW);
  const full = { symbol: "NDX", label: "Nasdaq-100", said: "the Nasdaq-100", map: L.indexMap(sessionsEnding(SESSION, 253).map((d, i) => ({ d, o: 20000 + i * 3 + 0.004, c: 20000 + i * 3 + ((i * 7) % 11) - 5 + 0.005 }))) };
  const at = Date.parse("2026-08-24T21:45:00Z");
  rule("build: the held days ascending, six cells each, net the difference, prices to the cent half up", () => {
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full });
    const last = b.payload.days[251], want = full.map.get(SESSION);
    return b.ok && b.payload.days.length === 252 && J(b.payload.days.map((r) => r[0])) === J(WINDOW) && b.payload.days.every((r) => r.length === 6 && r[3] === r[1] - r[2]) &&
      last[4] === Math.round(want.c * 100 + 1e-7) / 100 && last[5] === Math.round(want.o * 100 + 1e-7) / 100 && String(last[4]).endsWith(".01") === (Math.round((want.c % 1) * 1000) === 5 ? true : String(last[4]).endsWith(".01"));
  });
  rule("build: stamped, versioned, named, and the problems list is empty", () => {
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full, read: 4 });
    const p = b.payload;
    return p.v === 1 && p.status === "ok" && p.generatedAt === "2026-08-24T21:45:00.000Z" && p.sessionDate === SESSION && J(p.cols) === J(L.TIDE_COLS) && J(p.index) === J({ symbol: "NDX", label: "Nasdaq-100" }) &&
      J(p.counts) === J({ window: 252, held: 252, absent: 0, closes: 252, read: 4 }) && p.rule === L.TIDE_RULE && !("fixture" in p) && L.tideProblems(p).length === 0 && b.bytes === Buffer.byteLength(J(p));
  });
  rule("build: a session the ledger does not hold is not in it, and is never a zero", () => {
    const held = heldOf(WINDOW.filter((_, i) => i % 3 !== 1));
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held, index: full });
    return b.payload.days.length === 168 && b.payload.counts.absent === 84 && !b.payload.days.some((r) => r[0] === WINDOW[1]) && L.tideProblems(b.payload).length === 0;
  });
  rule("build: the day-to-day move is from the previous session's close, though the ledger does not hold that session", () => {
    const days = WINDOW.slice(-40).filter((_, i) => i % 2 === 0);
    const held = new Map(days.map((d, i) => [d, { netCall: i % 2 ? 900 : -900, netPut: 0 }]));
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held, index: full });
    const rows = days.map((d) => ({ net: held.get(d).netCall, close: full.map.get(d).c, open: full.map.get(d).o, prev: full.map.get(sessionsEnding(d, 2)[0]).c }));
    return b.payload.followDay.n === 20 && J({ ...b.payload.followDay, said: undefined }) === J({ ...L.followOf(rows, "day"), said: undefined }) && J(b.payload.followDay.sameSign) !== J(L.followOf(rows.map((r, i) => ({ ...r, prev: i ? rows[i - 1].close : null })), "day").sameSign);
  });
  rule("build: no index, no closes, no sentence, and the tide still stands", () => {
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: null });
    return b.ok && b.payload.index === null && b.payload.days.every((r) => r[4] === null && r[5] === null) && b.payload.follow.sameSign === null && b.payload.follow.said === null && b.payload.counts.closes === 0 && L.tideProblems(b.payload).length === 0;
  });
  rule("build: an index with no close on any held day is not named", () => {
    const off = { ...full, map: L.indexMap([{ d: "2020-01-02", o: 1, c: 2 }]) };
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: off });
    return b.payload.index === null && b.payload.follow.said === null;
  });
  rule("build: the sentence names the index by its spoken name, with whole per cents", () => {
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full });
    const s = b.payload.follow.sameSign, text = b.payload.follow.said;
    const pct = (v) => Math.floor(v * 100 + 0.5 + 1e-9);
    const fund = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: { ...full, symbol: "QQQ", label: "QQQ (Nasdaq-100 fund)", said: "QQQ" } });
    return text === `Same direction as the Nasdaq-100 on ${s.k} of ${s.n} days (${pct(s.share)}%, ${pct(s.lo)} to ${pct(s.hi)})` && fund.payload.follow.said.startsWith("Same direction as QQQ on ") &&
      J(fund.payload.index) === J({ symbol: "QQQ", label: "QQQ (Nasdaq-100 fund)" }) && b.payload.followDay.said.startsWith("Same direction as the Nasdaq-100 on ");
  });
  rule("build: tries are kept only for sessions of the window that are still not held", () => {
    const held = heldOf(WINDOW.slice(2));
    const b = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held, index: full, tries: { [WINDOW[0]]: 2, [WINDOW[5]]: 1, "2020-01-02": 3, [WINDOW[1]]: 0 } });
    return J(b.payload.tries) === J({ [WINDOW[0]]: 2 });
  });
  rule("build: nothing held is no ledger, a bad session is refused, and a ledger over its budget is not written", () =>
    L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: new Map(), index: full }).why === "empty" && L.buildTideDaily({ at, session: "x", window: WINDOW, held: HELD }).ok === false &&
    L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full, budgetBytes: 4000 }).why === "budget");
  rule("build: the fixture stamp is there only when asked", () => L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full, fixture: true }).payload.fixture === true);

  rule("prior index: the stored closes and opens by day, under the stored symbol", () => {
    const p = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full }).payload;
    const k = L.priorIndex(p);
    return k.symbol === "NDX" && k.said === "the Nasdaq-100" && k.map.size === 252 && k.map.get(SESSION).c === p.days[251][4] && k.map.get(SESSION).o === p.days[251][5] && L.covered(k, WINDOW) === 252 && L.covered(null, WINDOW) === 0;
  });
  rule("prior index: none without an index, with an unknown symbol, or in another version", () => {
    const p = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full }).payload;
    return L.priorIndex({ ...p, index: null }) === null && L.priorIndex({ ...p, index: { symbol: "SPX", label: "x" } }) === null && L.priorIndex({ ...p, v: 2 }) === null && L.priorIndex(null) === null;
  });

  rule("problems: each kind of broken ledger is named", () => {
    const p = L.buildTideDaily({ at, session: SESSION, window: WINDOW, held: HELD, index: full }).payload;
    const broken = (f) => { const q = JSON.parse(J(p)); f(q); return L.tideProblems(q); };
    return broken((q) => { q.days[3][3] += 1; }).includes("net") && broken((q) => { [q.days[3], q.days[4]] = [q.days[4], q.days[3]]; }).includes("day") &&
      broken((q) => { q.days[3][4] = null; }).includes("open") && broken((q) => { q.days[3][4] = -1; }).includes("close") && broken((q) => { q.cols[1] = "call"; }).includes("cols") &&
      broken((q) => { q.index = null; }).includes("index") && broken((q) => { q.index.label = "The index"; }).includes("index") && broken((q) => { q.days[3].pop(); }).includes("row") &&
      broken((q) => { q.v = 2; }).includes("v") && broken((q) => { q.days = []; }).includes("days") && broken((q) => { q.sessionDate = WINDOW[100]; }).includes("ahead") &&
      broken((q) => { q.days[3][0] = "2026-08-23"; }).includes("day") && broken((q) => { q.days[3][1] = 1.5; }).includes("net");
  });
  return bad;
}

const tidePath = "/api/market/market-tide";
const barsPath = (symbol) => `/api/stock/${symbol}/ohlc/1d`;
function scripted({ tide = (day) => fakeTideRows(day), bars = (symbol, end) => fakeIndexRows(symbol, end) } = {}) {
  const calls = [];
  const uw = async (p, params = {}) => {
    calls.push({ path: p, params });
    if (p === tidePath) return tide(params.date);
    for (const symbol of ["NDX", "QQQ"]) if (p === barsPath(symbol)) return bars(symbol, params.end_date);
    throw Object.assign(new Error("HTTP 404"), { status: 404 });
  };
  return { uw, calls, asked: () => calls.filter((c) => c.path === tidePath).map((c) => c.params.date), symbols: () => calls.filter((c) => c.path !== tidePath).map((c) => c.path.split("/")[3]) };
}
const refuse = () => { throw Object.assign(new Error("HTTP 503"), { status: 503 }); };
async function go(G, { feed = scripted(), prior = { payload: null, absent: true }, sessionDate = SESSION, ...rest } = {}) {
  const written = [];
  const out = await G.runTideDaily({ sessionDate, uw: feed.uw, readPrior: typeof prior === "function" ? prior : async () => prior, publish: async (key, payload) => { written.push([key, JSON.parse(JSON.stringify(payload))]); }, ...rest });
  return { out, written, feed, payload: written.length ? written[written.length - 1][1] : null };
}

async function legBattery(G) {
  const bad = [];
  const rule = async (name, fn) => { let pass = false; try { pass = (await fn()) === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const J = (v) => JSON.stringify(v);
  const first = await go(LEG, { cap: 12 });
  const year = await go(LEG, {});

  await rule("first run: the newest sessions first, one read a session, then the index once", async () => {
    const r = await go(G, { cap: 12 });
    return r.out.state === "published" && J(r.feed.asked()) === J(WINDOW.slice(-12).reverse()) && r.feed.calls.slice(0, 12).every((c) => c.path === tidePath && J(c.params) === J({ date: c.params.date, interval_5m: "true" })) &&
      J(r.feed.symbols()) === J(["NDX"]) && J(r.feed.calls[12]) === J({ path: barsPath("NDX"), params: { timeframe: "2Y", end_date: SESSION } }) && r.out.out.calls === 13 && r.out.out.waiting === 240;
  });
  await rule("first run: one write, under the ledger's key, of a ledger with no problem", async () => {
    const r = await go(G, { cap: 12 });
    return r.written.length === 1 && r.written[0][0] === "tide-daily" && r.payload.days.length === 12 && J(r.payload.days.map((d) => d[0])) === J(WINDOW.slice(-12)) && J(r.payload.index) === J({ symbol: "NDX", label: "Nasdaq-100" }) &&
      LEAF.tideProblems(r.payload).length === 0 && J(r.payload.counts) === J({ window: 252, held: 12, absent: 240, closes: 12, read: 12 });
  });
  await rule("first run: each day is the feed's last reading of that date", async () => {
    const r = await go(G, { cap: 4 });
    return r.payload.days.every(([day, netCall, netPut]) => { const want = oracleReading(fakeTideRows(day), day); return want.ok && want.netCall === netCall && want.netPut === netPut; });
  });
  await rule("an unreadable ledger: nothing is read and nothing is written", async () => {
    for (const prior of [{ payload: null, failed: true, status: 503 }, { payload: null, status: 0 }, { payload: undefined }, null, async () => { throw new Error("down"); }]) {
      const r = await go(G, { prior });
      if (r.out.state !== "stood" || r.feed.calls.length !== 0 || r.written.length !== 0) return false;
    }
    return true;
  });
  await rule("the next night: only the new session and the missing ones are asked, newest first", async () => {
    const r = await go(G, { prior: { payload: first.payload }, sessionDate: NEXT, cap: 5 });
    return J(r.feed.asked()) === J([NEXT, ...WINDOW.slice(-16, -12).reverse()]) && r.payload.days.length === 17 && r.payload.sessionDate === NEXT && r.out.out.read === 5;
  });
  await rule("a held year: one read for the new session, one for the index", async () => {
    const r = await go(G, { prior: { payload: year.payload }, sessionDate: NEXT });
    return J(r.feed.asked()) === J([NEXT]) && r.feed.calls.length === 2 && r.payload.days.length === 252 && r.payload.days[0][0] === WINDOW_NEXT[0] && r.payload.days[251][0] === NEXT;
  });
  const X = WINDOW[250];
  await rule("a read that fails is asked again and is not counted as a try", async () => {
    const feed = scripted({ tide: (day) => (day === X ? refuse() : fakeTideRows(day)) });
    const one = await go(G, { feed, cap: 4 });
    const two = await go(G, { feed: scripted(), prior: { payload: one.payload }, cap: 4 });
    return one.out.out.failed === 1 && J(one.payload.tries) === "{}" && !one.payload.days.some((d) => d[0] === X) && two.feed.asked()[0] === X && two.payload.days.some((d) => d[0] === X);
  });
  await rule("an answer with no rows is a try, three end the asking, and asking for all starts again", async () => {
    const empty = () => scripted({ tide: (day) => (day === X ? [] : fakeTideRows(day)) });
    let prior = { payload: null, absent: true };
    const seen = [];
    for (let i = 0; i < 4; i++) { const r = await go(G, { feed: empty(), prior, cap: 3 }); seen.push([r.feed.asked().includes(X), r.payload.tries[X] || 0, r.out.out.given]); prior = { payload: r.payload }; }
    const again = await go(G, { feed: scripted(), prior, all: true });
    return J(seen) === J([[true, 1, 0], [true, 2, 0], [true, 3, 0], [false, 3, 1]]) && again.feed.asked().length === 252 && again.payload.days.length === 252 && J(again.payload.tries) === "{}";
  });
  await rule("rows of another date are not this session's", async () => {
    const r = await go(G, { feed: scripted({ tide: (day) => fakeTideRows(day === X ? WINDOW[249] : day) }), cap: 3 });
    return r.out.out.other === 1 && !r.payload.days.some((d) => d[0] === X) && r.payload.tries[X] === 1 && r.payload.days.length === 2;
  });
  await rule("a session cut short is not written", async () => {
    const r = await go(G, { feed: scripted({ tide: (day) => (day === X ? fakeTideRows(day).slice(0, 2) : fakeTideRows(day)) }), cap: 3 });
    return r.out.out.partial === 1 && !r.payload.days.some((d) => d[0] === X) && r.payload.days.length === 2;
  });
  await rule("the index: the fund when the Nasdaq-100 is refused, and the ledger says so", async () => {
    const r = await go(G, { feed: scripted({ bars: (s, end) => (s === "NDX" ? refuse() : fakeIndexRows(s, end)) }), cap: 30 });
    return J(r.feed.symbols()) === J(["NDX", "QQQ"]) && J(r.payload.index) === J({ symbol: "QQQ", label: "QQQ (Nasdaq-100 fund)" }) && r.payload.follow.said.startsWith("Same direction as QQQ on ") && r.payload.counts.closes === 30;
  });
  await rule("the index: the fund when the Nasdaq-100 answers with a few bars", async () => {
    const r = await go(G, { feed: scripted({ bars: (s, end) => (s === "NDX" ? fakeIndexRows(s, end).slice(-10) : fakeIndexRows(s, end)) }), cap: 30 });
    return r.payload.index.symbol === "QQQ" && r.payload.counts.closes === 30;
  });
  await rule("the index: the fund is not asked when the Nasdaq-100 answered", async () => J((await go(G, { cap: 30 })).feed.symbols()) === J(["NDX"]));
  await rule("the index: neither read on a first run, and the tide is written without closes", async () => {
    const r = await go(G, { feed: scripted({ bars: refuse }), cap: 30 });
    return r.out.state === "published" && r.payload.index === null && r.payload.days.every((d) => d[4] === null && d[5] === null) && r.payload.follow.said === null && r.payload.days.length === 30;
  });
  await rule("the index: neither read tonight, and the stored closes stand", async () => {
    const r = await go(G, { feed: scripted({ bars: refuse }), prior: { payload: year.payload }, sessionDate: NEXT });
    const kept = new Map(year.payload.days.map((d) => [d[0], d[4]]));
    return r.payload.index.symbol === "NDX" && r.payload.counts.closes === 251 && r.payload.days[251][4] === null && r.payload.days.slice(0, 251).every((d) => d[4] === kept.get(d[0]));
  });
  await rule("the index: a few bars tonight do not replace a stored year of closes", async () => {
    const r = await go(G, { feed: scripted({ bars: (s, end) => (s === "NDX" ? fakeIndexRows(s, end).slice(-10) : refuse()) }), prior: { payload: year.payload }, sessionDate: NEXT });
    return r.payload.counts.closes === 251 && r.payload.index.symbol === "NDX";
  });
  await rule("the deadline: passed before the start, nothing is read or written", async () => {
    const r = await go(G, { prior: { payload: year.payload }, sessionDate: NEXT, stop: () => true });
    return r.out.state === "late" && r.feed.calls.length === 0 && r.written.length === 0;
  });
  await rule("the deadline: reached mid-run, what was read is written and the rest is left", async () => {
    let n = 0;
    const feed = scripted();
    const r = await go(G, { feed, cap: 12, stop: () => feed.calls.length >= 3 && ++n > 0 });
    return r.feed.asked().length === 3 && r.out.out.read === 3 && r.out.out.late === 9 && r.payload.days.length === 3 && r.feed.symbols().length === 0 && r.payload.index === null;
  });
  await rule("a refusal to publish invented data is never swallowed", async () => {
    const leak = Object.assign(new Error("fixture"), { fixtureLeak: true });
    let a = false, b = false, c = false;
    try { await go(G, { feed: scripted({ tide: () => { throw leak; } }), cap: 2 }); } catch (e) { a = e === leak; }
    try { await G.runTideDaily({ sessionDate: SESSION, uw: scripted().uw, readPrior: async () => ({ payload: null, absent: true }), publish: async () => { throw leak; }, cap: 2 }); } catch (e) { b = e === leak; }
    try { await go(G, { feed: scripted({ bars: () => { throw leak; } }), cap: 2 }); } catch (e) { c = e === leak; }
    return a && b && c;
  });
  await rule("the stamp is the run's when given, the clock's otherwise, and the fixture flag only when asked", async () => {
    const given = await go(G, { cap: 2, generatedAt: "2026-08-24T21:45:00Z", fixture: true });
    const clock = await go(G, { cap: 2, now: () => Date.parse("2026-08-24T23:00:00Z") });
    return given.payload.generatedAt === "2026-08-24T21:45:00.000Z" && given.payload.fixture === true && clock.payload.generatedAt === "2026-08-24T23:00:00.000Z" && !("fixture" in clock.payload);
  });
  await rule("a day that is not a session is refused before anything is read", async () => {
    const r = await go(G, { sessionDate: "2026-08-23" });
    return r.out.state === "failed" && r.feed.calls.length === 0 && r.written.length === 0;
  });
  await rule("nothing readable on a first run writes nothing", async () => {
    const r = await go(G, { feed: scripted({ tide: refuse }), cap: 5 });
    return r.out.state === "empty" && r.written.length === 0 && r.out.out.failed === 5 && r.feed.symbols().length === 0;
  });
  return bad;
}

same(leafBattery(LEAF), [], "THE LEAF: every rule of the daily tide holds");
same(await legBattery(LEG), [], "THE LEG: every rule of the daily tide's reads holds");
const RULES = { leaf: 0, leg: 0 };
{
  const src = readFileSync(fileURLToPath(import.meta.url), "utf8");
  RULES.leaf = (src.slice(src.indexOf("function leafBattery"), src.indexOf("const tidePath")).match(/\n {2}rule\(/g) || []).length;
  RULES.leg = (src.slice(src.indexOf("async function legBattery"), src.indexOf("same(leafBattery(LEAF)")).match(/\n {2}await rule\(/g) || []).length;
  ok(RULES.leaf >= 40 && RULES.leg >= 20, `the batteries hold ${RULES.leaf} and ${RULES.leg} rules`);
}

{
  eq(REF.worlds.length, 10, "THE REFERENCE holds ten worlds");
  ok(/^[0-9a-f]{64}$/.test(REF.provenance.generatorSha256) && REF.provenance.generator === "tests/gen-tide-fixtures.py" && /synthetic/.test(REF.provenance.nature), "it names its generator and says it is synthetic");
  const { createHash } = await import("node:crypto");
  eq(createHash("sha256").update(readFileSync(path.join(ROOT, "tests/gen-tide-fixtures.py"))).digest("hex"), REF.provenance.generatorSha256, "and the generator has not changed since it was written");
  ok(REF.worlds.some((w) => w.session.sameSign === null) && REF.worlds.some((w) => w.session.corr === null && w.session.sameSign !== null) && REF.worlds.some((w) => w.session.corr && w.session.corr.r < 0),
    "the worlds include too few days, a tide that never moves and a tide that runs against the index");
}

{
  const built = (await go(LEG, {})).payload;
  const said = [LEAF.TIDE_RULE, built.follow.said, built.followDay.said];
  same(said.flatMap((s) => lintText(s)), [], "THE WORDS: the rule and both sentences pass the copy rules (no forecast word, fourteen words a sentence)");
  ok(!/predict|lead|signal|forecast|will|expect/i.test(said.join(" ")), "and none claims more than a same-day association");
  const ALLOW = { allowSynthetic: true, allowFixture: true };
  const v = validate("tide-daily", built, ALLOW);
  same(v.structural, [], "THE CONTRACT accepts a ledger the leg wrote");
  const broke = (f) => { const q = JSON.parse(JSON.stringify(built)); f(q); return validate("tide-daily", q, ALLOW).structural.map((s) => s.code + ":" + s.path); };
  ok(broke((q) => { q.days[4][3] += 1; }).includes(CODES.badShape + ":days[4]") && broke((q) => { q.cols.pop(); }).includes(CODES.badShape + ":cols") && broke((q) => { q.days = []; }).includes(CODES.badShape + ":days") &&
     broke((q) => { q.v = 2; }).includes(CODES.schemaVersion + ":v") && broke((q) => { q.days[7][0] = q.days[6][0]; }).includes(CODES.badShape + ":days[7]") && broke((q) => { q.days[2][4] = 0; }).includes(CODES.badShape + ":days[2]"),
     "and refuses a net that is not the difference, a missing column, an empty ledger, another version, a repeated day and a close of zero");
  const product = productById("tide-daily");
  ok(product && product.capBytes === 32 * 1024 && LEAF.TIDE_BUDGET_BYTES === product.capBytes, "THE REGISTRY knows the product, and its cap is the leaf's budget");
  ok(INGEST_VIEW_KEY_RE.test("tide-daily") && !INGEST_VIEW_KEY_RE.test("tide-daily:x") && !INGEST_VIEW_KEY_RE.test("tide"), "the ingest door's grammar admits the key and nothing near it");
  ok(Buffer.byteLength(JSON.stringify(built)) < 0.6 * LEAF.TIDE_BUDGET_BYTES, "a full year is well inside the budget: " + Buffer.byteLength(JSON.stringify(built)) + " bytes");
}

{
  const at = STAGES.findIndex((s) => s.id === "tide-daily");
  ok(at > 0 && STAGES[at - 1].id === "macro" && STAGES[at].isolation === "isolated" && JSON.stringify(STAGES[at].publishes) === JSON.stringify(["tide-daily"]),
    "THE NIGHTLY has the stage after macro, isolated, publishing the ledger alone");
  eq(CALL_COST.tideDaily, 14, "its reads are counted: twelve sessions and two index reads a night");
  eq(callModel(NOMINAL_SHAPE).legs.tideDaily, CALL_COST.tideDaily, "the call model carries them");
  ok(DEEPEN.baselineCalls >= CALL_BUDGET, `and the deepening baseline (${DEEPEN.baselineCalls}) still covers the nominal budget (${CALL_BUDGET})`);
  const section = readFileSync(path.join(ROOT, "scripts/flows-nightly/sections/tide-daily.mjs"), "utf8");
  ok(/export const TIDE_NIGHTLY_READS = CALL_COST\.tideDaily - TIDE_INDEXES\.length;/.test(section) && /cap: DRY_RUN \? Infinity : TIDE_NIGHTLY_READS,/.test(section), "the stage reads at most twelve sessions a night, and the dry run fills the year");
  ok(/if \(error && error\.fixtureLeak\) throw error;/.test(section) && /stop: \(\) => Date\.now\(\) > deadline,/.test(section), "it stops at the run's deadline and never swallows a fixture refusal");
  const main = readFileSync(path.join(ROOT, "scripts/flows-pipeline.mjs"), "utf8");
  ok(main.indexOf("await runTideDailyStage(ctx);") > main.indexOf("await runMacroStage(ctx);") && main.indexOf("await runTideDailyStage(ctx);") < main.indexOf("await runRecord(ctx);"), "and the entry runs it where the table says");
}

{
  const run = spawnSync(process.execPath, ["scripts/flows-tide-daily.mjs", "--dry-run"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: "" } });
  ok(run.status === 0 && /tide-daily: 252 of 252 sessions held \(252 read now/.test(run.stdout) && /index NDX on 252 days, 253 feed call\(s\)/.test(run.stdout), "THE ENTRY's dry run fills a year from the fixture feed and exits 0: " + run.stdout.trim().split("\n").pop().slice(0, 160));
  const bare = spawnSync(process.execPath, ["scripts/flows-tide-daily.mjs"], { cwd: ROOT, encoding: "utf8", env: { PATH: process.env.PATH } });
  ok(bare.status === 1 && /missing required environment variables: UW_API_KEY, FLOWS_INGEST_TOKEN/.test(bare.stderr), "without its credentials it names them and exits 1 before any read");
  const yml = readFileSync(path.join(ROOT, ".github/workflows/flows-tide-daily.yml"), "utf8");
  ok(/^on:\n {2}workflow_dispatch:/m.test(yml) && !/schedule:/.test(yml), "THE WORKFLOW runs on request alone: the nightly keeps the ledger");
  ok(/concurrency:\n {2}group: flows-tide-daily\n {2}cancel-in-progress: false/.test(yml), "one run at a time, and a waiting one is never cancelled");
  ok(/^permissions:\n {2}contents: read$/m.test(yml) && !/write/.test(yml), "it holds a read-only token");
  ok(/run: node scripts\/flows-tide-daily\.mjs --dry-run/.test(yml) && yml.indexOf("--dry-run") < yml.indexOf("UW_API_KEY"), "it proves itself on fixtures before the step that holds a credential");
  ok(!/uses: [^\n]*@v\d/.test(yml) && (yml.match(/uses: [^\n]*@[0-9a-f]{40}/g) || []).length === 2 && /timeout-minutes: 25/.test(yml), "every action is pinned to a commit, and the job is bounded at 25 minutes");
}

const LEAF_PATH = "shared/flows-tide-daily.js";
const LEAF_PLANTS = [
  ["a day by its UTC date", [["if (!Number.isFinite(at) || easternDay(at) !== day) continue;", "if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== day) continue;"]]],
  ["the first reading of the date", [["if (last === null || at >= last.at) last = { at, netCall, netPut };", "if (last === null || at <= last.at) last = { at, netCall, netPut };"]]],
  ["a session cut short is written", [["  if (last.at < sessionClose(day) - slackMin * 60000) return { ok: false, why: \"partial\", n: ofDay, at: last.at };\n", ""]]],
  ["no slack before the close", [["if (last.at < sessionClose(day) - slackMin * 60000)", "if (last.at < sessionClose(day))"]]],
  ["net is calls plus puts", [["return { ok: true, netCall, netPut, net: netCall - netPut, at: last.at, n: ofDay };", "return { ok: true, netCall, netPut, net: netCall + netPut, at: last.at, n: ofDay };"]]],
  ["dollars cut, not rounded", [["const netCall = rounded(last.netCall, 0), netPut = rounded(last.netPut, 0);", "const netCall = Math.trunc(last.netCall), netPut = Math.trunc(last.netPut);"]]],
  ["a missing figure read as zero", [["    if (netCall === null || netPut === null) continue;\n    if (last === null", "    if (netCall === null && netPut === null) continue;\n    if (last === null"], ["last = { at, netCall, netPut };", "last = { at, netCall: netCall || 0, netPut: netPut || 0 };"]]],
  ["any text read as a number", [["  if (!/^[+-]?(\\d+\\.?\\d*|\\.\\d+)(e[+-]?\\d+)?$/i.test(text)) return null;\n", ""]]],
  ["rows of another date taken for no rows", [["  if (ofDay === 0) return { ok: false, why: \"other\", n: 0 };", "  if (ofDay === 0) return { ok: false, why: \"empty\", n: 0 };"]]],
  ["a window one session long", [["return SESSION_DAYS.slice(Math.max(0, at - n + 1), at + 1);", "return SESSION_DAYS.slice(Math.max(0, at - n), at + 1);"]]],
  ["the previous calendar day", [["return at === null || at === 0 ? null : SESSION_DAYS[at - 1];", "return at === null || at === 0 ? null : new Date(Date.parse(day + \"T00:00:00Z\") - 86400000).toISOString().slice(0, 10);"]]],
  ["the oldest missing session first", [["  for (let i = window.length - 1; i >= 0; i--) {\n    const day = window[i];\n    if (held.has(day)) continue;\n    if ((tries", "  for (let i = 0; i < window.length; i++) {\n    const day = window[i];\n    if (held.has(day)) continue;\n    if ((tries"]]],
  ["the cap on reads ignored", [["    if (ask.length < Math.max(0, cap)) ask.push(day);\n    else waiting++;", "    ask.push(day);"]]],
  ["a session asked for ever", [["    if ((tries[day] || 0) >= triesMax) { given++; continue; }\n", ""]]],
  ["a day outside the window held", [["if (!wanted.has(day) || !Number.isSafeInteger(netCall) || !Number.isSafeInteger(netPut)) continue;", "if (!Number.isSafeInteger(netCall) || !Number.isSafeInteger(netPut)) continue;"]]],
  ["the stored columns read by place", [["  const d = at(\"d\"), c = at(\"netCall\"), p = at(\"netPut\");\n  if (d < 0 || c < 0 || p < 0) return held;", "  const d = 0, c = 1, p = 2;"]]],
  ["any index with a bar is enough", [["const enough = scored.find((s) => s.share >= minShare);", "const enough = scored.find((s) => s.covered > 0);"]]],
  ["the fund preferred", [["const enough = scored.find((s) => s.share >= minShare);", "const enough = scored.slice().reverse().find((s) => s.share >= minShare);"]]],
  ["the session's move from the previous close", [["const from = basis === \"day\" ? row.prev : row.open;", "const from = basis === \"day\" ? row.open : row.prev;"]]],
  ["a flat day counted as the same direction", [["    if (sign(x) === 0 || sign(y) === 0) continue;\n", ""]]],
  ["a direction stated from a handful of days", [["  if (n >= minDays) {\n    const band = wilson", "  if (n >= 1) {\n    const band = wilson"]]],
  ["the plain variance for a rank correlation", [["const se = Math.sqrt(TIDE_RANK_VAR / (pairs.length - 3));", "const se = Math.sqrt(1 / (pairs.length - 3));"]]],
  ["a product-moment correlation", [["import { spearman, wilson } from \"./flows-stats.js\";", "import { pearson as spearman, wilson } from \"./flows-stats.js\";"]]],
  ["a ninety per cent interval", [["export const TIDE_Z = 1.96;", "export const TIDE_Z = 1.645;"]]],
  ["the recent window is the whole year", [["const recent = measure(pairsOf(rows.slice(-recentDays)), minDays, z);", "const recent = measure(pairsOf(rows), minDays, z);"]]],
  ["the move from the previous held day", [["    const before = index ? index.map.get(previousDay(day)) : null;", "    const before = index && days.length ? index.map.get(days[days.length - 1][0]) : null;"]]],
  ["a session not held written as zero", [["    const got = held.get(day);\n    if (!got) continue;", "    const got = held.get(day) || { netCall: 0, netPut: 0 };"]]],
  ["an index named with no close", [["index: index && closes > 0 ? { symbol: index.symbol, label: index.label } : null,", "index: index ? { symbol: index.symbol, label: index.label } : null,"]]],
  ["the sentence names the label", [["return { ...follow, said: followSaid(follow, index ? index.said : null) };", "return { ...follow, said: followSaid(follow, index ? index.label : null) };"]]],
  ["tries kept for held sessions", [["if (window.includes(day) && !held.has(day) && tries[day] > 0) kept[day] = tries[day];", "if (window.includes(day) && tries[day] > 0) kept[day] = tries[day];"]]],
  ["a ledger over its budget written", [["  if (bytes > budgetBytes) return { ok: false, why: \"budget\", bytes };\n", ""]]],
  ["prices to the dollar", [["const r2 = (v) => rounded(v, 2);", "const r2 = (v) => rounded(v, 0);"]]],
  ["an unknown index kept from the store", [["  if (!known || d < 0 || c < 0) return null;", "  if (d < 0 || c < 0) return null;"], ["return map.size ? { symbol: known.symbol, label: known.label, said: known.said, map } : null;", "return map.size ? { symbol: payload.index.symbol, label: payload.index.label, said: \"it\", map } : null;"]]],
  ["a net that is not the difference passes the check", [["if (!Number.isSafeInteger(netCall) || !Number.isSafeInteger(netPut) || net !== netCall - netPut) { out.push(\"net\"); break; }", "if (!Number.isSafeInteger(netCall) || !Number.isSafeInteger(netPut)) { out.push(\"net\"); break; }"]]],
  ["days out of order pass the check", [["sessionIndex(day) === null || day <= before) { out.push(\"day\"); break; }", "sessionIndex(day) === null) { out.push(\"day\"); break; }"]]],
];
for (const [title, transforms] of LEAF_PLANTS) {
  const mod = await loadMutated(LEAF_PATH, transforms, { salt: ++planted });
  ok(leafBattery(mod).length > 0, "PLANTED WRONG BUILD in the leaf, " + title + ": a rule fails");
}

const LEG_PATH = "scripts/flows-legs/tide-daily.mjs";
const LEG_PLANTS = [
  ["an unreadable ledger taken for an empty one", [["  if (!prior || prior.failed || prior.payload === undefined || (prior.payload === null && prior.absent !== true)) {\n    return { state: \"stood\", line: \"  tide-daily: the stored ledger could not be read — nothing read, the stored row stands\" };\n  }\n", "  if (!prior) prior = { payload: null, absent: true };\n"]]],
  ["a failed read counted as a try", [["      out.failed++;\n      continue;", "      out.failed++;\n      tries[date] = (tries[date] || 0) + 1;\n      continue;"]]],
  ["an empty answer not counted", [["      out[got.why]++;\n      tries[date] = (tries[date] || 0) + 1;", "      out[got.why]++;"]]],
  ["the fund always asked", [["    if (pick && pick.share >= TIDE_INDEX_MIN_SHARE) return pick;\n", ""]]],
  ["the first index that answers is taken", [["    if (pick && pick.share >= TIDE_INDEX_MIN_SHARE) return pick;", "    if (pick) return pick;"]]],
  ["the stored closes dropped when the index is not read", [["const kept = priorIndex(prior.payload);", "const kept = null;"]]],
  ["a few bars tonight replace the stored closes", [["const index = fresh && (fresh.share >= TIDE_INDEX_MIN_SHARE || covered(fresh, days) >= covered(kept, days)) ? fresh : (kept || fresh);", "const index = fresh || kept;"]]],
  ["the ledger is never written", [["  await publish(TIDE_DAILY_KEY, built.payload);\n", ""]]],
  ["the ledger written under another key", [["  await publish(TIDE_DAILY_KEY, built.payload);", "  await publish(\"pulse\", built.payload);"]]],
  ["a fixture refusal from the feed swallowed", [["    } catch (error) {\n      if (leak(error)) throw error;\n      out.failed++;", "    } catch (error) {\n      out.failed++;"]]],
  ["a fixture refusal from the index read swallowed", [["    } catch (error) {\n      if (leak(error)) throw error;\n      bars = null;", "    } catch (error) {\n      bars = null;"]]],
  ["asking for all asks only the missing", [["  const held = all ? new Map() : heldDays(prior.payload, window);\n  const tries = all ? {} : triesOf(prior.payload, window, held);", "  const held = heldDays(prior.payload, window);\n  const tries = triesOf(prior.payload, window, held);"]]],
  ["the deadline ignored at the start", [["  if (stop()) return { state: \"late\", line: \"  tide-daily: the run's deadline had passed — nothing read, the stored row stands\" };\n", ""]]],
  ["the deadline ignored between reads", [["    if (stop()) { out.late++; continue; }\n", ""]]],
  ["the index read after the deadline", [["  for (const candidate of TIDE_INDEXES) {\n    if (stop()) break;", "  for (const candidate of TIDE_INDEXES) {"]]],
  ["the tide asked for without its date", [["export const tideParams = (date) => ({ date, ...TIDE_INTERVAL });", "export const tideParams = () => ({ ...TIDE_INTERVAL });"]]],
  ["the tide asked for in one-minute rows", [["export const tideParams = (date) => ({ date, ...TIDE_INTERVAL });", "export const tideParams = (date) => ({ date });"]]],
  ["a year of bars for a year of sessions", [["export const TIDE_INDEX_TIMEFRAME = \"2Y\";", "export const TIDE_INDEX_TIMEFRAME = \"1Y\";"]]],
  ["bars not cut at the session", [["export const indexParams = (sessionDate) => ({ timeframe: TIDE_INDEX_TIMEFRAME, end_date: sessionDate });", "export const indexParams = () => ({ timeframe: TIDE_INDEX_TIMEFRAME });"]]],
  ["the run's stamp ignored", [["at: Number.isFinite(stamped) ? stamped : now(),", "at: now(),"]]],
  ["every ledger stamped a fixture", [["tries, read: out.read, fixture });", "tries, read: out.read, fixture: true });"]]],
  ["a day that is not a session read", [["  if (!window.length) return { state: \"failed\", line: `  tide-daily: ${sessionDate} is not a session the calendar knows — nothing read` };\n", "  if (!window.length) window.push(sessionDate);\n"]]],
  ["the index asked for with nothing held", [["const fresh = days.length ? await readIndexes({ uw, sessionDate, days, stop, budget }) : null;", "const fresh = await readIndexes({ uw, sessionDate, days, stop, budget });"]]],
];
for (const [title, transforms] of LEG_PLANTS) {
  const mod = await loadMutated(LEG_PATH, transforms, { salt: ++planted });
  let failed;
  try { failed = (await legBattery(mod)).length > 0; } catch { failed = true; }
  ok(failed, "PLANTED WRONG BUILD in the leg, " + title + ": a rule fails");
}

console.log(`✓ flows-tide-daily: ${checks} assertions, ${RULES.leaf + RULES.leg} rules in two batteries, ${planted} planted wrong builds each failed — the daily tide ledger against the Nasdaq-100: a day is the feed's last reading of that date by the Eastern clock and is refused when the session was cut short, the ledger keeps a year of sessions and asks only for what it lacks, the index is the Nasdaq-100 or its fund and never a mix, the same-direction share and the rank correlation equal a scipy reference on ten synthetic worlds, and an unreadable store or a passed deadline writes nothing`);
