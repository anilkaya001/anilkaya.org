import { isDeepStrictEqual } from "node:util";
import { BUDGET } from "../../shared/ff-contract.js";
import { prevSession } from "../../shared/ff-session.js";
import { shapeStrips, LIVE_KEYS } from "../../shared/flows-live.js";
import { fakeFlowAlerts, fakeScreenerRows } from "../../scripts/flows-legs/live-fake.mjs";
import { HOST, LIVE_TOKEN, MEMBER, OWNER, fire, mountEnv, send, store } from "./ff-u-mount.mjs";

export const DAY = "2026-10-26";
export const OPEN = Date.parse("2026-10-26T13:30:00Z");
export const CLOSE = Date.parse("2026-10-26T20:00:00Z");
export const PRIOR = "2026-10-23";
const WINTER = "2026-12-07";
const WINTER_OPEN = Date.parse("2026-12-07T14:30:00Z");
const WINTER_CLOSE = Date.parse("2026-12-07T21:00:00Z");
const EARLY = "2026-12-24";
const EARLY_OPEN = Date.parse("2026-12-24T14:30:00Z");
const EARLY_CLOSE = Date.parse("2026-12-24T18:00:00Z");
const MIN = 60000;
const QUARTER = 15 * MIN;
const NAMES = ["SYA101", "SYA102", "SYB201"];
const LOOP = "http://127.0.0.1";

export function recorder() {
  const fails = [];
  let checks = 0;
  return {
    ok(group, cond, msg) {
      checks++;
      if (!cond) fails.push({ group, msg });
    },
    eq(group, a, b, msg) {
      checks++;
      if (!isDeepStrictEqual(a, b)) fails.push({ group, msg: msg + " | got " + String(JSON.stringify(a)).slice(0, 220) + " want " + String(JSON.stringify(b)).slice(0, 220) });
    },
    get fails() { return fails; },
    get checks() { return checks; },
  };
}

const label = (i) => "q" + String(i).padStart(2, "0");
const rowsOf = (f, sql, ...args) => f.db.prepare(sql).all(...args).map((r) => ({ ...r }));
const arch = (f) => rowsOf(f, "SELECT session, slot, src, body FROM ff_arch ORDER BY session, slot, src");
const keys = (f) => arch(f).map((r) => r.session + "/" + r.slot + "/" + r.src);

const cumulative = (k, i) => ({ cv: 1000 * (k + 1) + 37 * (k + 1) * i, pv: 500 * (k + 1) + 11 * (k + 2) * i, cp: 250000 * (k + 1) + 9100 * (k + 1) * i, pp: 120000 * (k + 1) + 4300 * (k + 3) * i });

export function strips(session, at, i = 0, { names = NAMES, date = session } = {}) {
  const raw = {
    data: names.map((ticker, k) => {
      const c = cumulative(k, i);
      return {
        ticker, date, close: (100 + k + i * 0.25).toFixed(2), prev_close: (100 + k).toFixed(2), call_volume: c.cv, put_volume: c.pv,
        call_premium: String(c.cp), put_premium: String(c.pp), net_call_premium: String(c.cp / 10), net_put_premium: String(c.pp / 10),
        quote_time: new Date(at - 4000).toISOString(),
      };
    }),
  };
  return shapeStrips(raw, { at, session, names, writer: "worker@tier2" });
}

const seedLive = (f, key, payload, at, session) => f.live(key, payload, at, session, { cadenceS: LIVE_KEYS[key].cadenceS, source: "worker", writer: "worker@tier2" });
const seedText = (f, key, text, at, session) => f.db.prepare(
  "INSERT OR REPLACE INTO flows_live (id, payload, read_at, session, cadence_s, source, writer, updated_at) VALUES (?, ?, ?, ?, ?, 'worker', 'worker@tier2', ?)",
).run(key, text, at, session, LIVE_KEYS[key].cadenceS, at);
const setSwitch = (f, scope, target, state) => f.db.prepare(
  "INSERT OR REPLACE INTO ff_switches (scope, target, state, reason, set_at) VALUES (?, ?, ?, 'test', 1)",
).run(scope, target, state);

const breadthBody = (session, at) => ({ v: 1, key: "live:breadth", session, fresh: { v: 1, readAt: new Date(at).toISOString(), session }, sectors: { t: [at], rows: {} } });
const alertsBody = (session, at) => ({ v: 2, key: "live:alerts", session, sessionDate: session, readAt: new Date(at).toISOString(), fresh: { v: 1, readAt: new Date(at).toISOString(), session }, rows: [], status: "quiet" });

const plansOf = (f, sql, args) => f.db.prepare("EXPLAIN QUERY PLAN " + sql).all(...args).map((r) => r.detail);

const GROUPS = {
  async pure(M, R) {
    const A = M.archive;
    const g = "pure";
    R.eq(g, [A.ARCHIVE.table, A.ARCHIVE.switchScope, A.ARCHIVE.switchTarget, A.ARCHIVE.slotMs, A.ARCHIVE.closeSlot, A.ARCHIVE.bodyMax, A.ARCHIVE.sessionsKept, A.ARCHIVE.armAfterSessions],
      ["ff_arch", "channel", "archive", QUARTER, "close", 131072, 120, 60], "the archive's figures are the contract's");
    R.eq(g, [A.ARCHIVE.closeAfterMs, A.ARCHIVE.closeWindowMs], [30 * MIN, 180 * MIN], "the closing rows are taken from thirty minutes after the close, for three hours");
    R.eq(g, [A.ARCHIVE.sources, A.ARCHIVE_SOURCES, A.ARCHIVE.statusChecked], [{ strips: "live:strips", breadth: "live:breadth", alerts: "live:alerts" }, ["strips", "breadth", "alerts"], ["strips"]],
      "three live keys are archived and only the strips snapshot states a status the archive reads");
    R.eq(g, [BUDGET.archive.slotsPerSession, BUDGET.archive.rowsPerSession], [390 / BUDGET.archive.slotMinutes, 390 / BUDGET.archive.slotMinutes + BUDGET.archive.closeRows],
      "the contract's rows a session are a regular session's slots plus the closing rows");
    R.ok(g, A.ARCHIVE.armAfterSessions < A.ARCHIVE.sessionsKept, "more sessions are kept than a detector needs to arm");

    const cases = [[DAY, OPEN, CLOSE, 26], [WINTER, WINTER_OPEN, WINTER_CLOSE, 26], [EARLY, EARLY_OPEN, EARLY_CLOSE, 14]];
    for (const [day, open, close, slots] of cases) {
      const b = A.sessionBounds(day);
      R.eq(g, b, { session: day, open, close }, day + ": the bounds are the session's open and close");
      R.eq(g, [A.slotCount(b), A.rowsExpected(b)], [slots, slots + 3], day + ": slots and rows expected");
      R.eq(g, [A.slotOf(open - 1, b), A.slotOf(open, b), A.slotOf(close - 1, b), A.slotOf(close, b)], [null, "q00", label(slots - 1), null], day + ": the first and last instants of the session");
      for (let i = 1; i < slots; i++) {
        const edge = open + i * QUARTER;
        if (A.slotOf(edge - 1, b) !== label(i - 1) || A.slotOf(edge, b) !== label(i)) R.ok(g, false, day + ": the boundary of slot " + i);
      }
      R.ok(g, true, day + ": every quarter-hour boundary");
      const from = close + 30 * MIN;
      R.eq(g, [A.closeDue(from - 1, b), A.closeDue(from, b), A.closeDue(from + 180 * MIN - 1, b), A.closeDue(from + 180 * MIN, b)], [false, true, true, false], day + ": the window in which the closing rows are taken");
    }
    R.eq(g, [A.sessionBounds("2026-10-25"), A.sessionBounds("2026-11-26"), A.sessionBounds("nope"), A.sessionBounds(null)], [null, null, null, null], "a day that is not a session has no bounds");
    R.eq(g, [A.slotOf(OPEN, null), A.slotOf(NaN, A.sessionBounds(DAY)), A.slotCount(null), A.rowsExpected(null), A.closeDue(CLOSE + 31 * MIN, null), A.closeDue(NaN, A.sessionBounds(DAY))],
      [null, null, 0, 0, false, false], "and without bounds nothing is a slot and nothing is due");
    R.eq(g, [A.slotLabel(0), A.slotLabel(9), A.slotLabel(10), A.slotLabel(25), A.slotLabel(-1), A.slotLabel(100), A.slotLabel(1.5)], ["q00", "q09", "q10", "q25", null, null, null], "a slot label is zero padded so labels sort in time order");
    R.ok(g, [...Array(26).keys()].map(A.slotLabel).join() === [...Array(26).keys()].map(A.slotLabel).sort().join(), "and they do");

    let d = WINTER;
    for (let i = 0; i < 119; i++) d = prevSession(d);
    R.eq(g, A.pruneBefore(WINTER), d, "the prune keeps 120 sessions: everything before the 119th session back is deleted");
    R.eq(g, [A.pruneBefore("2026-12-06"), A.pruneBefore(""), A.pruneBefore(null)], [null, null, null], "and a day that is not a session prunes nothing");
  },

  async slots(M, R) {
    const g = "slots";
    const f = store();
    const st = M.storeMod.createFfStore({ ensureFf: async () => {} });
    const env = { DB: f.D1 };
    const B = { session: DAY, open: OPEN, close: CLOSE };
    try {
      R.eq(g, await st.archiveSlot(env, B), 0, "with no live row stored nothing is archived");
      const firsts = new Map();
      let wrong = 0;
      for (let i = 0; i < 78; i++) {
        const at = OPEN + 2 * MIN + i * 5 * MIN + (i % 7) * 1000;
        const payload = strips(DAY, at, i);
        seedLive(f, "live:strips", payload, at, DAY);
        const from = f.trips.length;
        const n = await st.archiveSlot(env, B);
        const slot = label(Math.floor((at - OPEN) / QUARTER));
        if (n !== (firsts.has(slot) ? 0 : 1)) wrong++;
        if (f.trips.length - from !== 1) wrong++;
        if (!firsts.has(slot)) firsts.set(slot, JSON.stringify(payload));
      }
      R.eq(g, wrong, 0, "78 five-minute passes: each statement is one trip and writes a row only for the first landing in its quarter hour");
      const held = arch(f);
      R.eq(g, held.map((r) => r.slot), [...Array(26).keys()].map(label), "a regular session leaves 26 slot rows, q00 to q25");
      R.ok(g, held.every((r) => r.session === DAY && r.src === "strips" && r.body === firsts.get(r.slot)), "each row is the stored payload of the first landing in its slot, byte for byte");

      const post = strips(DAY, CLOSE, 99);
      seedLive(f, "live:strips", post, CLOSE, DAY);
      R.eq(g, [await st.archiveSlot(env, B), arch(f).length], [0, 26], "a read at the close is not a slot row");

      f.db.exec("DELETE FROM ff_arch");
      seedLive(f, "live:strips", strips(DAY, OPEN - 1, 0), OPEN - 1, DAY);
      R.eq(g, [await st.archiveSlot(env, B), arch(f).length], [0, 0], "nor is a read before the open");
      seedLive(f, "live:strips", strips(PRIOR, OPEN + 3 * MIN, 0), OPEN + 3 * MIN, PRIOR);
      R.eq(g, [await st.archiveSlot(env, B), arch(f).length], [0, 0], "a stored row of another session is not archived under this one");

      for (const [name, payload] of [
        ["quiet", shapeStrips({ data: [] }, { at: OPEN + 2 * MIN, session: DAY, names: NAMES, writer: "worker@tier2" })],
        ["unavailable", shapeStrips(undefined, { at: OPEN + 2 * MIN, session: DAY, names: NAMES, writer: "worker@tier2" })],
        ["prior", strips(DAY, OPEN + 2 * MIN, 0, { date: PRIOR })],
      ]) {
        seedLive(f, "live:strips", payload, OPEN + 2 * MIN, DAY);
        R.eq(g, [payload.status, await st.archiveSlot(env, B), arch(f).length], [name, 0, 0], "a " + name + " snapshot does not take the slot");
      }
      seedText(f, "live:strips", "{not json", OPEN + 2 * MIN, DAY);
      R.eq(g, [await st.archiveSlot(env, B), arch(f).length], [0, 0], "a stored row that is not JSON is skipped without an error");
      const good = strips(DAY, OPEN + 7 * MIN, 1);
      seedLive(f, "live:strips", good, OPEN + 7 * MIN, DAY);
      R.eq(g, [await st.archiveSlot(env, B), arch(f).map((r) => [r.slot, r.body === JSON.stringify(good)])], [1, [["q00", true]]], "so the next pass of the same quarter hour, which did read the feed, takes it");

      f.db.exec("DELETE FROM ff_arch");
      const fat = { ...strips(DAY, OPEN + 2 * MIN, 0), pad: "x".repeat(131072) };
      seedLive(f, "live:strips", fat, OPEN + 2 * MIN, DAY);
      R.ok(g, JSON.stringify(fat).length > 131072, "fixture: the body is over the table's cap");
      R.eq(g, [await st.archiveSlot(env, B), arch(f).length], [0, 0], "a body over the table's cap is not archived and does not fail the statement");

      const live = strips(DAY, OPEN + 17 * MIN, 3);
      seedLive(f, "live:strips", live, OPEN + 17 * MIN, DAY);
      for (const state of ["off", "hold"]) {
        setSwitch(f, "channel", "archive", state);
        R.eq(g, [await st.archiveSlot(env, B), arch(f).length], [0, 0], "the channel:archive switch at " + state + " writes nothing");
      }
      setSwitch(f, "channel", "archive", "on");
      setSwitch(f, "channel", "email", "off");
      setSwitch(f, "evaluator", "archive", "off");
      R.eq(g, [await st.archiveSlot(env, B), keys(f)], [1, [DAY + "/q01/strips"]], "an on row writes, and another channel's or another scope's switch does not stop it");
      f.db.exec("DELETE FROM ff_switches; DELETE FROM ff_arch");
      R.eq(g, [await st.archiveSlot(env, B), keys(f)], [1, [DAY + "/q01/strips"]], "no row means on");
      R.eq(g, await st.archiveSlot(env, B), 0, "and the same snapshot is never written twice");

      const sql = M.storeMod.SQL.archiveSlot.text;
      const plan = plansOf(f, sql, [DAY, OPEN, CLOSE, QUARTER]);
      R.ok(g, plan.length > 0 && plan.every((d) => !/^SCAN/.test(d)), "the statement reads the live row and the switch by their keys: " + plan.join(" | "));
      R.eq(g, await M.storeMod.createFfStore({ ensureFf: async () => {} }).archiveSlot({}, B), null, "without a database the store answers null");

      const winter = store();
      try {
        const wb = { session: WINTER, open: WINTER_OPEN, close: WINTER_CLOSE };
        const at = WINTER_OPEN + 6 * 3600000 + 20 * MIN;
        seedLive(winter, "live:strips", strips(WINTER, at, 5), at, WINTER);
        R.eq(g, [await st.archiveSlot({ DB: winter.D1 }, wb), keys(winter)], [1, [WINTER + "/q25/strips"]], "in standard time the last quarter hour is still q25");
      } finally {
        winter.db.close();
      }
    } finally {
      f.db.close();
    }
  },

  async close(M, R) {
    const g = "close";
    const f = store();
    const st = M.storeMod.createFfStore({ ensureFf: async () => {} });
    const env = { DB: f.D1 };
    try {
      R.eq(g, [await st.archiveClose(env, DAY), arch(f).length], [0, 0], "with nothing stored there is nothing to close");
      const s = strips(DAY, CLOSE + 12 * MIN, 80);
      const b = breadthBody(DAY, CLOSE + 12 * MIN);
      const a = alertsBody(DAY, CLOSE + 12 * MIN);
      seedLive(f, "live:strips", s, CLOSE + 12 * MIN, DAY);
      seedLive(f, "live:breadth", b, CLOSE + 12 * MIN, DAY);
      seedLive(f, "live:alerts", a, CLOSE + 12 * MIN, DAY);
      const from = f.trips.length;
      R.eq(g, await st.archiveClose(env, DAY), 3, "the three closing rows are written");
      R.eq(g, [f.trips.length - from, f.trips[from].kind, f.trips[from].sqls.length], [1, "batch", 3], "in one batch of three statements");
      const held = Object.fromEntries(arch(f).map((r) => [r.src, r]));
      R.eq(g, [Object.keys(held).sort(), [...new Set(arch(f).map((r) => r.session + "/" + r.slot))]], [["alerts", "breadth", "strips"], [DAY + "/close"]], "one row a source, in the close slot of the session");
      R.eq(g, [held.strips.body === JSON.stringify(s), held.breadth.body === JSON.stringify(b), held.alerts.body === JSON.stringify(a)], [true, true, true], "each the stored payload, byte for byte");
      seedLive(f, "live:alerts", alertsBody(DAY, CLOSE + 20 * MIN), CLOSE + 20 * MIN, DAY);
      R.eq(g, [await st.archiveClose(env, DAY), arch(f).find((r) => r.src === "alerts").body === JSON.stringify(a)], [0, true], "a second firing writes nothing and rewrites nothing");
      R.eq(g, await st.archiveClose(env, PRIOR), 0, "another session's close finds no stored row of its own");

      f.db.exec("DELETE FROM ff_arch");
      seedLive(f, "live:strips", shapeStrips({ data: [] }, { at: CLOSE + 12 * MIN, session: DAY, names: NAMES, writer: "worker@tier2" }), CLOSE + 12 * MIN, DAY);
      R.eq(g, [await st.archiveClose(env, DAY), keys(f)], [2, [DAY + "/close/alerts", DAY + "/close/breadth"]], "a strips snapshot that read nothing is left out; breadth and alerts, which state no such status, are kept as stored");
      R.eq(g, alertsBody(DAY, 1).status, "quiet", "fixture: the alerts body kept above is itself a quiet one");

      f.db.exec("DELETE FROM ff_arch");
      seedLive(f, "live:strips", s, CLOSE + 12 * MIN, DAY);
      setSwitch(f, "channel", "archive", "off");
      R.eq(g, [await st.archiveClose(env, DAY), arch(f).length], [0, 0], "the switch at off writes no closing row");
      f.db.exec("DELETE FROM ff_switches");
      seedLive(f, "live:breadth", breadthBody(PRIOR, CLOSE), CLOSE, PRIOR);
      R.eq(g, [await st.archiveClose(env, DAY), keys(f)], [2, [DAY + "/close/alerts", DAY + "/close/strips"]], "a stored breadth row of another session is not filed under this one");

      const plan = plansOf(f, M.storeMod.SQL.archiveClose.text, [DAY, "strips", "live:strips", 1]);
      R.ok(g, plan.length > 0 && plan.every((d) => !/^SCAN/.test(d)), "the statement reads by key: " + plan.join(" | "));
    } finally {
      f.db.close();
    }
  },

  async prune(M, R) {
    const g = "prune";
    const f = store();
    const st = M.storeMod.createFfStore({ ensureFf: async () => {} });
    const env = { DB: f.D1 };
    try {
      const days = [];
      let d = WINTER;
      for (let i = 0; i < 125; i++) {
        days.unshift(d);
        d = prevSession(d);
      }
      const ins = f.db.prepare("INSERT INTO ff_arch (session, slot, src, body) VALUES (?, ?, ?, '{}')");
      for (const day of days) {
        ins.run(day, "q00", "strips");
        ins.run(day, "close", "alerts");
      }
      const before = M.archive.pruneBefore(WINTER);
      R.eq(g, before, days[5], "fixture: 125 sessions held, the cut is the sixth");
      const from = f.trips.length;
      R.eq(g, await st.pruneArchive(env, before), 10, "the prune deletes the rows of the five sessions past the 120 kept");
      R.eq(g, f.trips.length - from, 1, "in one trip");
      const left = rowsOf(f, "SELECT DISTINCT session FROM ff_arch ORDER BY session").map((r) => r.session);
      R.eq(g, [left.length, left[0], left[left.length - 1]], [120, days[5], WINTER], "120 sessions stay, the oldest the cut itself");
      R.eq(g, await st.pruneArchive(env, before), 0, "and a second prune deletes nothing");
      const plan = plansOf(f, M.storeMod.SQL.archivePrune.text, [before]);
      R.ok(g, plan.every((p) => !/^SCAN/.test(p)), "the prune walks the key's range, not the table: " + plan.join(" | "));
    } finally {
      f.db.close();
    }
  },

  async state(M, R) {
    const g = "state";
    const f = store();
    const st = M.storeMod.createFfStore({ ensureFf: async () => {} });
    const env = { DB: f.D1 };
    try {
      R.eq(g, await st.archiveState(env), { first: null, last: null, lastRows: 0, switch: "on" }, "an empty archive: no first, no last, no rows, and no switch row means on");
      const ins = f.db.prepare("INSERT INTO ff_arch (session, slot, src, body) VALUES (?, ?, ?, '{}')");
      for (const slot of ["q00", "q01", "q02"]) ins.run(PRIOR, slot, "strips");
      for (const slot of ["q00", "q01"]) ins.run(DAY, slot, "strips");
      ins.run(DAY, "close", "breadth");
      setSwitch(f, "channel", "archive", "hold");
      setSwitch(f, "channel", "aa-other", "off");
      setSwitch(f, "evaluator", "archive", "off");
      const from = f.trips.length;
      R.eq(g, await st.archiveState(env), { first: PRIOR, last: DAY, lastRows: 3, switch: "hold" }, "the first and last session held, the rows of the last, and the archive's own switch as stored");
      R.eq(g, [f.trips.length - from, f.rowsRead(from) <= 8], [1, true], "in one trip and a handful of rows: " + f.rowsRead(from));
      const plan = plansOf(f, M.storeMod.SQL.archiveState.text, []);
      R.ok(g, plan.every((p) => !/^SCAN (ff_arch|ff_switches)\b(?! USING)/.test(p)), "no table is walked whole: " + plan.join(" | "));

      const view = M.ops.archiveView;
      R.eq(g, view(null), { kept: 120, armsAfter: 60, read: false, why: "the archive could not be read" }, "an unread archive says so");
      R.eq(g, view({ mode: "off" }), { kept: 120, armsAfter: 60, read: false, why: "Fire & Forget is off" }, "with Fire & Forget off it says that instead");
      R.eq(g, view({ first: null, last: null, lastRows: 0, switch: "on" }), { kept: 120, armsAfter: 60, read: true, present: false, switch: "on", why: "no session has been archived yet" }, "an empty archive is read and absent, never zero sessions");
      R.eq(g, view({ first: null, last: null, lastRows: 0, switch: "off" }).why, "the archive switch is off", "and names the switch when that is why");
      R.eq(g, view({ first: PRIOR, last: DAY, lastRows: 3, switch: "on" }),
        { kept: 120, armsAfter: 60, read: true, present: true, switch: "on", first: PRIOR, last: DAY, span: 2, lastRows: 3, lastExpected: 29 }, "a held archive: its span in sessions and the last session's rows against the 29 a regular session leaves");
      R.eq(g, view({ first: EARLY, last: EARLY, lastRows: 17, switch: "on" }).lastExpected, 17, "an early close expects 17");
    } finally {
      f.db.close();
    }
  },

  async decode(M, R) {
    const g = "decode";
    const A = M.archive;
    const f = store();
    const st = M.storeMod.createFfStore({ ensureFf: async () => {} });
    const env = { DB: f.D1 };
    const B = { session: DAY, open: OPEN, close: CLOSE };
    try {
      const taken = [];
      for (const i of [0, 3, 6, 12]) {
        const at = OPEN + 2 * MIN + i * 5 * MIN;
        seedLive(f, "live:strips", strips(DAY, at, i), at, DAY);
        await st.archiveSlot(env, B);
        taken.push({ i, at });
      }
      const closeAt = CLOSE + 10 * MIN;
      seedLive(f, "live:strips", strips(DAY, closeAt, 79), closeAt, DAY);
      seedLive(f, "live:breadth", breadthBody(DAY, closeAt), closeAt, DAY);
      await st.archiveClose(env, DAY);
      taken.push({ i: 79, at: closeAt });
      const held = arch(f);
      R.eq(g, held.map((r) => r.slot + "/" + r.src), ["close/breadth", "close/strips", "q00/strips", "q01/strips", "q02/strips", "q04/strips"], "fixture: four slots, with q03 missing, and the close");

      const snaps = A.stripSnapshots(held);
      R.eq(g, snaps.map((s) => [s.slot, s.readAt, s.readable]), [["q00", taken[0].at, true], ["q01", taken[1].at, true], ["q02", taken[2].at, true], ["q04", taken[3].at, true], ["close", closeAt, true]],
        "the strips snapshots in time order, the close last, each with its own read time; breadth is not a strips snapshot");
      for (const field of ["cv", "pv", "cp", "pp"]) {
        const series = A.stripSeries(held, field);
        const want = Object.fromEntries(NAMES.map((t, k) => [t, taken.map(({ i }) => cumulative(k, i)[field])]));
        R.eq(g, [series.field, series.slots, series.readAt, series.unreadable, series.values], [field, ["q00", "q01", "q02", "q04", "close"], taken.map((t) => t.at), [], want], field + ": the series is each name's stored figure at each snapshot");
        const blocks = A.stripBlocks(series);
        const wantBlocks = Object.fromEntries(NAMES.map((t, k) => [t, taken.slice(1).map((cur, j) => ({
          from: series.slots[j], to: series.slots[j + 1], minutes: (cur.at - taken[j].at) / MIN, delta: cumulative(k, cur.i)[field] - cumulative(k, taken[j].i)[field],
        }))]));
        R.eq(g, blocks, wantBlocks, field + ": a block is the change between consecutive snapshots with the minutes it spans");
      }
      R.eq(g, A.stripBlocks(A.stripSeries(held, "cv")).SYA101.map((b) => b.minutes), [15, 15, 30, (closeAt - taken[3].at) / MIN], "a missing slot widens the block, which says how many minutes it covers");
      R.eq(g, A.stripSeries(held, "no_such_field").values, Object.fromEntries(NAMES.map((t) => [t, [null, null, null, null, null]])), "a field the snapshot does not carry is null at every slot, never zero");

      const gappy = held.map((r) => (r.slot === "q01" ? { ...r, body: "{broken" } : r.slot === "q02" ? { ...r, body: JSON.stringify({ ...JSON.parse(r.body), rows: { SYA101: JSON.parse(r.body).rows.SYA101 } }) } : r));
      const s2 = A.stripSeries(gappy, "cv");
      R.eq(g, [s2.unreadable, s2.values.SYA101, s2.values.SYA102], [["q01"], [cumulative(0, 0).cv, null, cumulative(0, 6).cv, cumulative(0, 12).cv, cumulative(0, 79).cv], [cumulative(1, 0).cv, null, null, cumulative(1, 12).cv, cumulative(1, 79).cv]],
        "an unreadable body is named and is null for every name; a name a snapshot lacks is null there");
      const b2 = A.stripBlocks(s2);
      R.eq(g, [b2.SYA101.map((b) => b.delta), b2.SYA102.map((b) => b.delta)], [[null, null, cumulative(0, 12).cv - cumulative(0, 6).cv, cumulative(0, 79).cv - cumulative(0, 12).cv], [null, null, null, cumulative(1, 79).cv - cumulative(1, 12).cv]],
        "and a block with a null end is null: nothing is bridged or filled");
      R.eq(g, [A.stripSnapshots(null), A.stripSnapshots([{ slot: "zz", src: "strips", body: "{}" }, { slot: "q00", src: "alerts", body: "{}" }]), A.stripBlocks(null)], [[], [], {}], "rows that are not strips snapshots decode to nothing");
      const live = JSON.parse(held.find((r) => r.slot === "q00").body);
      R.eq(g, [Array.isArray(live.fields), live.fields.includes("cv") && live.fields.includes("pp"), typeof live.rows, live.status, typeof live.fresh.readAt], [true, true, "object", "ok", "string"],
        "the decoder reads the fields, rows, status and read time the live pass writes today");
    } finally {
      f.db.close();
    }
  },

  async native(M, R, clock) {
    const g = "native";
    const worker = await M.load();
    const at = clock.set(OPEN + 91 * MIN);
    const f = store();
    const env = mountEnv(f.D1, { FLOWS_LIVE_MODE: "worker", UW_API_KEY: "test-only" });
    f.db.prepare("INSERT INTO flows_clock (id, day, trading, early_close) VALUES (1, ?, 1, 0)").run(DAY);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      clock.at += 300;
      const u = new URL(url);
      if (u.pathname === "/api/screener/stocks") return Response.json(fakeScreenerRows((u.searchParams.get("ticker") || "").split(",").filter(Boolean), { session: DAY, dated: true, now: clock.at }));
      if (u.pathname === "/api/option-trades/flow-alerts") return Response.json(fakeFlowAlerts({ tickers: ["NVDA"], count: 1, session: DAY, now: clock.at }));
      return Response.json({ data: [] });
    };
    const tick = async (when) => {
      const pending = [];
      await worker.scheduled({ cron: "1-59/5 13-21 * * MON-FRI", scheduledTime: when }, env, { waitUntil: (p) => pending.push(p) });
      for (const p of pending) await p;
      for (const p of pending) await p;
    };
    try {
      await tick(at);
      const live = rowsOf(f, "SELECT payload, read_at, session FROM flows_live WHERE id = 'live:strips'")[0];
      R.ok(g, Boolean(live) && JSON.parse(live.payload).status === "ok", "fixture: the Worker's own pass stored an ok strips snapshot");
      const held = arch(f);
      R.eq(g, held.map((r) => [r.session, r.slot, r.src, r.body === (live || {}).payload]), [[DAY, label(Math.floor(((live || {}).read_at - OPEN) / QUARTER)), "strips", true]],
        "the committed pass archived that snapshot under the quarter hour of its own read time");
      R.eq(g, held[0] && held[0].slot, "q06", "which at 91 minutes into the session is q06");
      const again = f.trips.length;
      await tick(at);
      R.eq(g, f.trips.slice(again).flatMap((t) => t.sqls).filter((s) => /ff_arch/.test(s)), [], "a duplicate slot, which runs no pass, issues no archive statement");
      const later = clock.set(at + 5 * MIN);
      await tick(later);
      R.eq(g, keys(f), [DAY + "/q06/strips"], "the next pass of the same quarter hour adds nothing");
      const next = clock.set(at + 15 * MIN);
      await tick(next);
      R.eq(g, keys(f), [DAY + "/q06/strips", DAY + "/q07/strips"], "and the first pass of the next quarter hour adds its row");

      const off = store();
      try {
        const offEnv = mountEnv(off.D1, { FLOWS_LIVE_MODE: "worker", UW_API_KEY: "test-only", FF_MODE: "off" });
        off.db.prepare("INSERT INTO flows_clock (id, day, trading, early_close) VALUES (1, ?, 1, 0)").run(DAY);
        const pending = [];
        await worker.scheduled({ cron: "1-59/5 13-21 * * MON-FRI", scheduledTime: next + 5 * MIN }, offEnv, { waitUntil: (p) => pending.push(p) });
        for (const p of pending) await p;
        R.eq(g, [rowsOf(off, "SELECT COUNT(*) AS n FROM flows_live WHERE id = 'live:strips'")[0].n, off.trips.flatMap((t) => t.sqls).filter((s) => /\bff_[a-z_]+/.test(s))], [1, []],
          "with Fire & Forget off the pass still stores its strips and no Fire & Forget statement is issued");
      } finally {
        off.db.close();
      }
    } finally {
      globalThis.fetch = originalFetch;
      f.db.close();
    }
  },

  async ingest(M, R, clock) {
    const g = "ingest";
    const worker = await M.load();
    const at = clock.set(OPEN + 47 * MIN);
    const f = store();
    const env = mountEnv(f.D1, { FLOWS_LIVE_TOKEN: LIVE_TOKEN });
    try {
      const post = (key, body) => send(worker, env, "/api/flows/ingest?key=" + key, { method: "POST", as: null, bearer: LIVE_TOKEN, body, host: LOOP });
      const payload = { ...strips(DAY, at - 20000, 4, { names: ["NVDA", "SPY", "QQQ"] }) };
      payload.fresh = { ...payload.fresh, source: LIVE_KEYS["live:strips"].writer, writer: "flows-live" };
      const res = await post("live:strips", payload);
      R.eq(g, res.status, 200, "fixture: the loop's strips write is accepted: " + res.text.slice(0, 160));
      const live = rowsOf(f, "SELECT payload FROM flows_live WHERE id = 'live:strips'")[0];
      R.eq(g, arch(f).map((r) => [r.session, r.slot, r.src, r.body === (live || {}).payload]), [[DAY, "q03", "strips", true]], "an accepted strips write from the loop archives its quarter hour too");
      const bad = await send(worker, env, "/api/flows/ingest?key=live:strips", { method: "POST", as: null, bearer: "wrong-token-wrong-token-wrong-token", body: payload, host: LOOP });
      const from = f.trips.length;
      R.ok(g, bad.status !== 200, "fixture: a write with the wrong token is refused");
      const refused = await send(worker, env, "/api/flows/ingest?key=live:strips", { method: "POST", as: null, bearer: "wrong-token-wrong-token-wrong-token", body: payload, host: LOOP });
      R.eq(g, [refused.status !== 200, f.trips.slice(from).flatMap((t) => t.sqls).filter((s) => /ff_arch/.test(s))], [true, []], "a refused write issues no archive statement");
    } finally {
      f.db.close();
    }
  },

  async housekeeping(M, R, clock, log) {
    const g = "housekeeping";
    const worker = await M.load();
    const f = store();
    const env = mountEnv(f.D1);
    try {
      const s = strips(DAY, CLOSE + 12 * MIN, 80);
      seedLive(f, "live:strips", s, CLOSE + 12 * MIN, DAY);
      seedLive(f, "live:breadth", breadthBody(DAY, CLOSE + 12 * MIN), CLOSE + 12 * MIN, DAY);
      seedLive(f, "live:alerts", alertsBody(DAY, CLOSE + 12 * MIN), CLOSE + 12 * MIN, DAY);
      const at = (ms) => clock.set(ms);
      await fire(worker, env, at(CLOSE));
      R.eq(g, arch(f).length, 0, "at the close itself nothing is closed: the pass runs for 25 more minutes");
      await fire(worker, env, at(CLOSE + 30 * MIN));
      R.eq(g, keys(f), [DAY + "/close/alerts", DAY + "/close/breadth", DAY + "/close/strips"], "the firing thirty minutes after the close files the three closing rows");
      const from = f.trips.length;
      await fire(worker, env, at(CLOSE + 60 * MIN));
      R.eq(g, [arch(f).length, f.trips.slice(from).filter((t) => t.sqls.some((q) => /INTO ff_arch/.test(q))).length], [3, 1], "the next firing asks again, in one batch, and writes nothing");
      f.db.exec("DELETE FROM ff_arch");
      const late = f.trips.length;
      await fire(worker, env, at(CLOSE + 210 * MIN));
      R.eq(g, [arch(f).length, f.trips.slice(late).flatMap((t) => t.sqls).filter((q) => /ff_arch/.test(q))], [0, []], "three and a half hours after the close the window is over and no statement is issued");

      const ins = f.db.prepare("INSERT INTO ff_arch (session, slot, src, body) VALUES (?, 'q00', 'strips', '{}')");
      let d = DAY;
      const days = [];
      for (let i = 0; i < 123; i++) {
        days.unshift(d);
        d = prevSession(d);
      }
      for (const day of days) ins.run(day);
      await fire(worker, env, at(Date.parse("2026-10-27T05:00:00Z")));
      R.eq(g, rowsOf(f, "SELECT COUNT(DISTINCT session) AS n FROM ff_arch")[0].n, 123, "outside the prune window nothing is deleted");
      await fire(worker, env, at(Date.parse("2026-10-27T07:10:00Z")));
      const left = rowsOf(f, "SELECT DISTINCT session FROM ff_arch ORDER BY session").map((r) => r.session);
      R.eq(g, [left.length, left[0], left[left.length - 1]], [120, days[3], DAY], "the 03:00 ET firing keeps the 120 sessions up to the last closed one");

      f.db.exec("DELETE FROM ff_arch");
      const logged = log.lines.length;
      f.fail(/INTO ff_arch/);
      const out = await fire(worker, env, at(CLOSE + 30 * MIN));
      f.fail(null);
      R.eq(g, [out.threw, out.settled.includes("rejected")], [null, false], "a closing write the store refuses does not fail the firing");
      R.ok(g, log.lines.slice(logged).some((l) => l.event === "ff archive close failed" && l.level === "warn"), "it is logged as a warning");
      R.ok(g, f.trips.some((t) => t.sqls.some((q) => /FROM ff_run WHERE id = /.test(q))), "and the gap check of the same firing still ran");

      const offStore = store();
      try {
        const offEnv = mountEnv(offStore.D1, { FF_MODE: "off" });
        seedLive(offStore, "live:strips", s, CLOSE + 12 * MIN, DAY);
        await fire(worker, offEnv, at(CLOSE + 30 * MIN));
        R.eq(g, offStore.trips.flatMap((t) => t.sqls).filter((q) => /\bff_[a-z_]+/.test(q)), [], "with Fire & Forget off the firing touches no Fire & Forget table");
      } finally {
        offStore.db.close();
      }
    } finally {
      f.fail(null);
      f.db.close();
    }
  },

  async ops(M, R, clock) {
    const g = "ops";
    const worker = await M.load();
    clock.set(CLOSE + 40 * MIN);
    const f = store();
    const env = mountEnv(f.D1, { FLOWS_OPS: "on", FLOWS_RT_USERS: OWNER });
    try {
      const empty = await send(worker, env, "/api/flows/ops?part=coverage", { as: OWNER });
      R.eq(g, [empty.status, empty.json && empty.json.coverage ? empty.json.coverage.archive : null], [200, { kept: 120, armsAfter: 60, read: true, present: false, switch: "on", why: "no session has been archived yet" }],
        "the owner's coverage part says the archive is empty, not zero sessions");
      const ins = f.db.prepare("INSERT INTO ff_arch (session, slot, src, body) VALUES (?, ?, 'strips', '{}')");
      ins.run(PRIOR, "q00");
      for (let i = 0; i < 26; i++) ins.run(DAY, label(i));
      const full = await send(worker, env, "/api/flows/ops?part=coverage", { as: OWNER });
      R.eq(g, full.json.coverage.archive, { kept: 120, armsAfter: 60, read: true, present: true, switch: "on", first: PRIOR, last: DAY, span: 2, lastRows: 26, lastExpected: 29 }, "then the sessions held and the last session's rows against the 29 expected");
      const from = f.trips.length;
      const plain = await send(worker, env, "/api/flows/ops", { as: OWNER });
      R.eq(g, [plain.status, plain.json.coverage, f.trips.slice(from).flatMap((t) => t.sqls).filter((q) => /ff_arch/.test(q))], [200, null, []], "the default part reads no archive row");
      const member = await send(worker, env, "/api/flows/ops?part=coverage", { as: MEMBER });
      R.eq(g, [member.status, member.code], [403, "forbidden"], "a member who is not an owner is refused");
      const offEnv = mountEnv(f.D1, { FLOWS_OPS: "on", FLOWS_RT_USERS: OWNER, FF_MODE: "off" });
      const off = await send(worker, offEnv, "/api/flows/ops?part=coverage", { as: OWNER });
      R.eq(g, off.json.coverage.archive, { kept: 120, armsAfter: 60, read: false, why: "Fire & Forget is off" }, "with Fire & Forget off the part says so and reads nothing");
      f.fail(/FROM ff_arch/);
      const broken = await send(worker, env, "/api/flows/ops?part=coverage", { as: OWNER });
      f.fail(null);
      R.eq(g, [broken.status, broken.json.coverage.archive, Array.isArray(broken.json.coverage.keys)], [200, { kept: 120, armsAfter: 60, read: false, why: "the archive could not be read" }, true],
        "an archive that cannot be read is a stated absence and the rest of the part still answers");
    } finally {
      f.fail(null);
      f.db.close();
    }
  },
};

GROUPS.reader = async function reader(M, R, clock) {
  const g = "reader";
  const now = clock.set(CLOSE + 40 * MIN);
  const f = store();
  const env = { DB: f.D1, FLOWS_OPS: "on" };
  try {
    let calls = 0;
    const deps = (archive) => ({ ensureFlowsTables: async () => {}, now: () => now, archive });
    const held = { first: PRIOR, last: DAY, lastRows: 29, switch: "on" };
    const plain = await M.ops.readOps(env, deps(async () => { calls++; return held; }), {});
    R.eq(g, [calls, plain.coverage, plain.why === undefined], [0, null, true], "the default part does not ask for the archive");
    const ai = await M.ops.readOps(env, deps(async () => { calls++; return held; }), { part: "ai" });
    R.eq(g, [calls, ai.coverage], [0, null], "nor does the model part");
    const cov = await M.ops.readOps(env, deps(async () => { calls++; return held; }), { part: "coverage" });
    R.eq(g, [calls, cov.coverage && cov.coverage.archive], [1, { kept: 120, armsAfter: 60, read: true, present: true, switch: "on", first: PRIOR, last: DAY, span: 2, lastRows: 29, lastExpected: 29 }],
      "the coverage part asks once and carries the view");
    const thrown = await M.ops.readOps(env, deps(async () => { throw new Error("no such table: ff_arch"); }), { part: "coverage" });
    R.eq(g, [thrown.why === undefined, Array.isArray(thrown.coverage && thrown.coverage.keys), thrown.coverage && thrown.coverage.archive],
      [true, true, { kept: 120, armsAfter: 60, read: false, why: "the archive could not be read" }], "an archive read that throws leaves the rest of the part standing");
    const unwired = await M.ops.readOps(env, deps(undefined), { part: "coverage" });
    R.eq(g, [Array.isArray(unwired.coverage.keys), Object.hasOwn(unwired.coverage, "archive")], [true, false], "a reader given no archive says nothing about it");
  } finally {
    f.db.close();
  }
};

GROUPS.budget = async function budget(M, R) {
  const g = "budget";
  const { FF_BUDGET_PARAMS: P, FF_ROW_COSTS: C, FF_TABLE_ROW_COSTS: T, ffRows } = await import("./d1-budget-ff.mjs");
  const { firingCounts } = await import("./d1-budget.mjs");
  const f = store();
  try {
    R.eq(g, [P.archiveRowsPerSession, P.archiveCloseAttempts], [BUDGET.archive.rowsPerSession, (BUDGET.archive.closeWindowMin / 30) * BUDGET.archive.closeRows],
      "the budget prices the contract's rows a session and one closing batch at each half-hourly firing of the closing window");
    R.eq(g, P.archiveSlotAttempts, firingCounts().weekday.rth, "and one slot statement for every firing of the cron that runs the pass");
    R.eq(g, [C.archiveInsert, C.archiveDelete], [T.ff_arch, T.ff_arch], "an archive row costs what its table and key cost, written or deleted");
    const lookups = (sql, args) => plansOf(f, sql, args).filter((d) => /^SEARCH/.test(d)).length;
    const slot = lookups(M.storeMod.SQL.archiveSlot.text, [DAY, OPEN, CLOSE, QUARTER]);
    const close = lookups(M.storeMod.SQL.archiveClose.text, [DAY, "strips", "live:strips", 1]);
    R.ok(g, slot >= 1 && slot + 1 <= C.archiveAttemptRead && close >= 1 && close + 1 <= C.archiveAttemptRead,
      `a statement looks up ${slot} and ${close} rows by key and probes the key it would write, inside the ${C.archiveAttemptRead} rows the budget prices`);
    const base = ffRows().housekeeping;
    const none = ffRows({ ...P, archiveRowsPerSession: 0, archiveSlotAttempts: 0, archiveCloseAttempts: 0 }).housekeeping;
    R.eq(g, [base[0] - none[0], base[1] - none[1]], [29 * 4, (108 + 18) * 3 + 29 * 2], "which is 116 rows written and 436 read a weekday");
  } finally {
    f.db.close();
  }
};

export const GROUP_NAMES = Object.keys(GROUPS);

export async function runGroups(M, groups, clock, log) {
  const R = recorder();
  for (const name of groups) {
    try {
      await GROUPS[name](M, R, clock, log);
    } catch (error) {
      R.ok(name, false, name + " threw: " + (error && error.stack ? error.stack.split("\n").slice(0, 4).join(" | ") : error));
    }
  }
  return R;
}

export { HOST };
