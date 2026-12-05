import { LIMITS, REGISTRY_VERSION } from "../../shared/ff-contract.js";
import { HOUSE_WIRES, compileHouse, houseRows } from "../../shared/ff-house.js";
import { expectedHitsPerNight } from "../../shared/ff-stats.js";
import { addSessions } from "../../shared/ff-session.js";
import { createFfStore } from "../../server/ff-store.js";
import { clauseHashOf } from "../../shared/ff-grammar.js";
import { hitIdOf, makeWorld, seedWire, seedHit, seedRecord, seedRun, NAMES } from "./ff-b-world.mjs";
import { clone } from "./ff-c-kit.mjs";

const SESSION = "2026-10-26";
const AT = Date.parse("2026-10-26T23:00:00Z");
const LIVE_AT = Date.parse("2026-10-27T15:30:00Z");
const LIVE_SESSION = "2026-10-27";
const WIRE = "w-aaaaaaaaaaaaaaaa";
const wid = (c) => "w-" + c + "a".repeat(15);
const WIRE2 = wid("b");

const all = (w, sql, ...a) => w.f.db.prepare(sql).all(...a).map((r) => ({ ...r }));
const one = (w, sql, ...a) => {
  const r = w.f.db.prepare(sql).get(...a);
  return r === undefined ? undefined : { ...r };
};

const body = (over = {}) => ({
  v: 1, cadence: "nightly", scope: { kind: "names", symbols: ["SYA101"] }, all: [{ m: "flow.net_premium.z20", op: ">=", x: 3 }], persist: 1, cooldown: { unit: "session", n: 5 }, ...over,
});

const metrics = (over = {}) => {
  const n = NAMES.length;
  const zs = NAMES.map((_, i) => (i === 0 ? 500 : i === 1 ? 120 : 10));
  return {
    v: 1, sessionDate: SESSION, generatedAt: "2026-10-26T22:50:00.000Z", registryVersion: 1, t: NAMES,
    cols: { "flow.net_premium.z20": zs, "earn.sessions": NAMES.map((_, i) => 3 + i), "earn.confirmed": NAMES.map(() => 1) },
    n: { "flow.net_premium.z20": NAMES.map(() => 20) }, f: {}, why: {}, sectors: null, windows: { carry: { n: 0 }, carded: n }, ...over,
  };
};

const alerts = (day = SESSION, rows = []) => ({ v: 1, day, sessionDate: day, readAt: day + "T20:00:00.000Z", generatedAt: day + "T20:00:00.000Z", rows });

const WINDOWS = [
  { t: "SYA101", oc: "SYA101261113C00105000", cp: "C", k: 105, exp: "2026-11-13", prem: 2000000, size: 400, voi: 3, px: 100, opening: true, spanStart: "2026-10-26T15:00:00.000Z" },
  { t: "SYA102", oc: "SYA102261218P00095000", cp: "P", k: 95, exp: "2026-12-18", prem: 5000000, size: 400, voi: 3, px: 100, opening: true, spanStart: "2026-10-26T15:10:00.000Z" },
  { t: "SYA101", oc: "SYA101261030C00100000", cp: "C", k: 100, exp: "2026-10-30", prem: 900000, size: 100, voi: 1, px: 100, opening: false, spanStart: "2026-10-26T15:20:00.000Z" },
  { t: "SYB201", oc: "SYB201261106P00090000", cp: "P", k: 90, exp: "2026-11-06", prem: 1500000, size: 250, voi: 2, px: 100, opening: true, spanStart: "2026-10-26T15:30:00.000Z" },
  { t: "SYB202", oc: "SYB202261120C00095000", cp: "C", k: 95, exp: "2026-11-20", prem: 800000, size: 120, voi: 2, px: 100, opening: true, spanStart: "2026-10-26T15:40:00.000Z" },
];

function make(M, { env = {}, store = null } = {}) {
  const w = makeWorld({ now: AT, env: { FF_MODE: "on", ...env } });
  const real = createFfStore({ ensureFf: async () => {} });
  const payloads = new Map();
  const flowsStore = {
    async readMany(_env, keys) {
      return new Map(keys.filter((k) => payloads.has(k)).map((k) => [k, { payload: clone(payloads.get(k)), updatedAt: AT }]));
    },
  };
  const ev = M.evalMod.createEvaluator({ store: store || real, flowsStore, now: () => AT });
  return { w, ev, payloads, store: real };
}

const wireRow = (w, over) => seedWire(w.f, {
  member: "alice.one", id: WIRE, title: "A wire", cadence: "nightly", scopeKind: "names", symbols: ["SYA101"], astJson: JSON.stringify(body()), effective: "2026-10-01", ...over,
});

async function basic(M, R) {
  const { w, ev, payloads } = make(M);
  payloads.set("ff-metrics", metrics());
  wireRow(w, {});
  const out = await ev.nightly(w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "basic: done");
  const hits = all(w, "SELECT * FROM ff_hit");
  R.eq(hits.length, 1, "basic: one hit, SYA101 at 5.00 sigma, and none for the quiet names");
  const h = hits[0];
  R.eq([h.stream, h.member_id, h.wire_id, h.subject, h.symbol, h.session, h.evaluator, h.state], ["alice.one", "alice.one", WIRE, "n:SYA101", "SYA101", SESSION, "nightly", "delivered"], "basic: the hit row");
  R.eq(h.hit_id, hitIdOf(WIRE, h.dedupe_key), "basic: the hit id is the first 20 base32 characters of sha256(wire|key)");
  R.ok(h.dedupe_key.startsWith("n:SYA101:" + SESSION + ":"), "basic: dedupe key is subject, session, clause hash");
  R.eq(h.fired_at, AT, "basic: fired at the evaluation time");
  const ev1 = JSON.parse(h.evidence_json);
  R.ok(JSON.stringify(ev1).includes("5"), "basic: the evidence holds the value");
  R.eq(ev1.clauses[0].m, "flow.net_premium.z20", "basic: the evidence names the metric");
  R.eq(ev1.clauses[0].value, 5, "basic: the evidence value is the z, descaled from the leg's integer");
  const rc = all(w, "SELECT * FROM ff_receipt WHERE wire_id = ?", WIRE);
  R.eq(rc.length, 1, "basic: one receipt");
  R.eq([rc[0].status, rc[0].names_evaluated, rc[0].hits, rc[0].hits_capped, rc[0].run_id, rc[0].looks_expected], ["evaluated", 1, 1, 0, "nightly:" + SESSION, 1], "basic: receipt");
  R.eq(rc[0].evaluated_at, AT, "basic: receipt evaluation time");
  const run = one(w, "SELECT * FROM ff_run WHERE id = ?", "nightly:" + SESSION);
  R.eq([run.status, run.kind, run.attempts, run.hits_written], ["done", "nightly", 1, 1], "basic: run row");
  R.ok(run.wires_evaluated >= 1, "basic: run counts wires");
  R.eq(all(w, "SELECT id FROM ff_wire WHERE layer = 'house'").length, HOUSE_WIRES.length, "basic: house wires are seeded once");
  const st = all(w, "SELECT * FROM ff_state WHERE wire_id = ?", WIRE);
  R.eq(st.length, 1, "basic: the fired name carries state");
  R.eq(st[0].subject, "n:SYA101", "basic: state subject");

  const again = await ev.nightly(w.env, { session: SESSION, at: AT + 1000 });
  R.eq(again.status, "not_claimed", "rerun: a finished night is not claimed again");
  R.eq(all(w, "SELECT * FROM ff_hit").length, 1, "rerun: no second hit");

  w.f.db.prepare("DELETE FROM ff_state").run();
  w.f.db.prepare("UPDATE ff_run SET status = 'failed', lease_until = NULL WHERE id = ?").run("nightly:" + SESSION);
  const forced = await ev.nightly(w.env, { session: SESSION, at: AT + 2000 });
  R.eq(forced.status, "done", "rerun: a failed night is claimed again");
  R.eq(forced.result.hits.length, 0, "rerun: the engine sees the stored hit and proposes nothing");
  R.eq(forced.hitsWritten, 0, "rerun: nothing written");
  R.eq(all(w, "SELECT * FROM ff_hit").length, 1, "rerun: still one hit");
  R.eq(one(w, "SELECT attempts FROM ff_run WHERE id = ?", "nightly:" + SESSION).attempts, 2, "rerun: attempts counted");
}

async function modes(M, R) {
  let k = make(M, { env: { FF_MODE: "off" } });
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, {});
  let out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(out.status, "off", "mode: off evaluates nothing");
  R.eq(all(k.w, "SELECT * FROM ff_run").length, 0, "mode: off claims no run");
  R.eq(all(k.w, "SELECT * FROM ff_receipt").length, 0, "mode: off writes no receipt");
  k = make(M, { env: { FF_MODE: "bogus" } });
  R.eq((await k.ev.nightly(k.w.env, { session: SESSION, at: AT })).status, "off", "mode: anything but on or shadow is off");

  k = make(M, { env: { FF_MODE: "shadow" } });
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, {});
  out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "mode: shadow evaluates");
  R.eq(all(k.w, "SELECT state FROM ff_hit").map((r) => r.state), ["held"], "mode: shadow holds every hit");

  k = make(M);
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, {});
  k.w.f.db.prepare("INSERT INTO ff_switches (scope, target, state, reason, set_at) VALUES ('evaluator', 'all', 'off', 'drill', ?)").run(AT);
  R.eq((await k.ev.nightly(k.w.env, { session: SESSION, at: AT })).status, "off", "switch: evaluator off");
  R.eq(all(k.w, "SELECT * FROM ff_hit").length, 0, "switch: evaluator off writes no hit");
  R.eq(one(k.w, "SELECT status FROM ff_run WHERE id = ?", "nightly:" + SESSION).status, "failed", "switch: the claimed run is closed, not left running");

  k = make(M);
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, {});
  wireRow(k.w, { id: WIRE2, member: "bob.two" });
  k.w.f.db.prepare("INSERT INTO ff_switches (scope, target, state, reason, set_at) VALUES ('wire', ?, 'off', 'drill', ?)").run(WIRE, AT);
  k.w.f.db.prepare("INSERT INTO ff_switches (scope, target, state, reason, set_at) VALUES ('member', 'bob.two', 'hold', 'drill', ?)").run(AT);
  out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  const r1 = one(k.w, "SELECT * FROM ff_receipt WHERE wire_id = ?", WIRE);
  R.eq([r1.status, r1.reason], ["not_evaluated", "switch_off"], "switch: a wire off is a receipt with its reason");
  const bob = all(k.w, "SELECT wire_id, state FROM ff_hit");
  R.eq(bob, [{ wire_id: WIRE2, state: "held" }], "switch: a member on hold is evaluated and held, a wire off is not evaluated");

  k = make(M);
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, {});
  k.w.f.db.prepare("INSERT INTO ff_switches (scope, target, state, reason, set_at) VALUES ('wire', ?, 'hold', 'a', ?)").run(WIRE, AT);
  k.w.f.db.prepare("INSERT INTO ff_switches (scope, target, state, reason, set_at) VALUES ('member', 'alice.one', 'off', 'b', ?)").run(AT);
  await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(one(k.w, "SELECT reason FROM ff_receipt WHERE wire_id = ?", WIRE).reason, "switch_off", "switch: the most restrictive matching row wins");
}

async function sources(M, R) {
  let k = make(M);
  wireRow(k.w, {});
  await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  let r = one(k.w, "SELECT status, reason, hits FROM ff_receipt WHERE wire_id = ?", WIRE);
  R.eq(r, { status: "not_evaluated", reason: "source_missing", hits: 0 }, "source: no payload at all is source_missing");
  R.eq(all(k.w, "SELECT * FROM ff_hit").length, 0, "source: missing writes no hit");
  R.eq(one(k.w, "SELECT status FROM ff_run WHERE id = ?", "nightly:" + SESSION).status, "done", "source: the run itself is done");

  k = make(M);
  k.payloads.set("ff-metrics", metrics({ sessionDate: "2026-10-16", generatedAt: "2026-10-16T22:50:00.000Z" }));
  wireRow(k.w, {});
  await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  r = one(k.w, "SELECT status, reason FROM ff_receipt WHERE wire_id = ?", WIRE);
  R.eq(r, { status: "not_evaluated", reason: "source_stale" }, "source: an old payload is stale, never carried forward");
  R.eq(all(k.w, "SELECT * FROM ff_hit").length, 0, "source: stale writes no hit");

  k = make(M);
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, { id: wid("c"), status: "paused" });
  wireRow(k.w, { id: wid("d"), status: "retired" });
  wireRow(k.w, { id: wid("e"), effective: "2026-10-27" });
  wireRow(k.w, { id: wid("f"), astJson: "not json" });
  wireRow(k.w, { id: wid("g"), cadence: "live", astJson: JSON.stringify(body({ cadence: "live", all: [{ m: "contract.premium", op: ">=", x: 1000000 }] })) });
  wireRow(k.w, {});
  const out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "wires: a malformed record does not stop the night");
  const ids = all(k.w, "SELECT wire_id FROM ff_receipt WHERE wire_id LIKE 'w-%' ORDER BY wire_id").map((x) => x.wire_id);
  R.eq(ids, [WIRE], "wires: paused, retired, not yet effective, malformed and live wires get no nightly receipt");
  R.eq(all(k.w, "SELECT wire_id FROM ff_hit").map((x) => x.wire_id), [WIRE], "wires: only the armed nightly wire fires");
}

async function capsAndCounts(M, R) {
  const k = make(M);
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, {});
  for (let i = 0; i < LIMITS.hitsPerMemberWirePerSession; i++) seedHit(k.w.f, { stream: "alice.one", wire: WIRE, symbol: "SYB" + (200 + i), session: SESSION, key: "n:SYB" + (200 + i) + ":" + SESSION + ":x" + i, evaluator: "nightly" });
  const out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "cap: done");
  R.eq(all(k.w, "SELECT * FROM ff_hit WHERE wire_id = ?", WIRE).length, LIMITS.hitsPerMemberWirePerSession, "cap: a wire at its ten for the session writes no more");
  const r = one(k.w, "SELECT hits, hits_capped FROM ff_receipt WHERE wire_id = ?", WIRE);
  R.eq([r.hits, r.hits_capped], [0, 1], "cap: the receipt says one was capped and none written");

  const k2 = make(M);
  k2.payloads.set("ff-metrics", metrics());
  wireRow(k2.w, {});
  const refuse = {
    ...k2.store,
    writeHits: async () => [false],
  };
  const k3 = make(M, { store: refuse });
  k3.payloads.set("ff-metrics", metrics());
  wireRow(k3.w, {});
  await k3.ev.nightly(k3.w.env, { session: SESSION, at: AT });
  const rr = one(k3.w, "SELECT hits, hits_capped FROM ff_receipt WHERE wire_id = ?", WIRE);
  R.eq([rr.hits, rr.hits_capped], [0, 1], "settle: a hit the store refused is counted as capped, not as a hit");
}

async function windows(M, R) {
  const k = make(M);
  const carry = { from: "2026-10-23", reason: null, n: 3, t: ["SYA101", "SYA102", "SYB201"], oc: ["C1", "C2", "C3"], prem: [3000000, 2000000, 100000], voi: [4, 5, 9], oic: [75, 10, null], spanStart: ["2026-10-23T15:00:00.000Z", null, null] };
  k.payloads.set("ff-metrics", metrics({ windows: { carry, carded: 10 } }));
  k.payloads.set("flowalerts", alerts(SESSION, WINDOWS));
  wireRow(k.w, {
    scopeKind: "universe", astJson: JSON.stringify(body({ scope: { kind: "universe" }, all: [{ m: "contract.dte", op: "<=", x: 21 }, { m: "contract.premium", op: ">=", x: 1000000 }] })),
  });
  wireRow(k.w, {
    id: WIRE2, scopeKind: "universe", astJson: JSON.stringify(body({ scope: { kind: "universe" }, all: [{ m: "contract.otm_pct", op: ">=", x: 4 }, { m: "contract.vol_oi", op: ">=", x: 1.5 }] })),
  });
  const w3 = wid("c");
  wireRow(k.w, {
    id: w3, scopeKind: "universe", astJson: JSON.stringify(body({ scope: { kind: "universe" }, all: [{ m: "contract.oi_confirm", op: ">=", x: 0.5 }, { m: "contract.premium", op: ">=", x: 1000000 }] })),
  });
  const out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "windows: done");
  const subj = (id) => all(k.w, "SELECT subject FROM ff_hit WHERE wire_id = ? ORDER BY subject", id).map((x) => x.subject);
  R.eq(subj(WIRE), ["c:SYA101:SYA101261113C00105000", "c:SYB201:SYB201261106P00090000"], "windows: days to expiry from the session and the premium bar, by hand");
  R.eq(subj(WIRE2), ["c:SYA101:SYA101261113C00105000", "c:SYA102:SYA102261218P00095000", "c:SYB201:SYB201261106P00090000"], "windows: out of the money from strike and underlying, calls and puts, and volume over open interest");
  R.eq(subj(w3), ["c:SYA101:C1"], "windows: yesterday's window confirmed tonight, the share descaled from the leg's integer, an unobservable one never matched");
  const rcpt = one(k.w, "SELECT names_evaluated, names_absent FROM ff_receipt WHERE wire_id = ?", w3);
  R.ok(rcpt.names_absent >= 1, "windows: the unobservable confirmations are counted as absent, not as no");
}

async function houseNight(M, R) {
  const k = make(M);
  const s = "2026-12-08";
  const at = Date.parse("2026-12-08T23:00:00Z");
  k.payloads.set("ff-metrics", metrics({ sessionDate: s, generatedAt: "2026-12-08T22:50:00.000Z" }));
  const early = make(M);
  early.payloads.set("ff-metrics", metrics({ sessionDate: "2026-12-04", generatedAt: "2026-12-04T22:50:00.000Z" }));
  await early.ev.nightly(early.w.env, { session: "2026-12-04", at: Date.parse("2026-12-04T23:00:00Z") });
  R.eq(all(early.w, "SELECT wire_id FROM ff_receipt WHERE wire_id LIKE 'h-%'").length, 0, "house: a version that takes effect on a later session is not evaluated before it");
  const out = await k.ev.nightly(k.w.env, { session: s, at });
  R.eq(out.status, "done", "house: done");
  const ids = new Set(all(k.w, "SELECT wire_id FROM ff_receipt").map((r) => r.wire_id));
  const nightly = HOUSE_WIRES.filter((e) => e.body.cadence === "nightly" || e.catchup === true);
  R.ok(nightly.length > 0, "house: some nightly house wires");
  for (const e of nightly) R.ok(ids.has(e.id), "house: a receipt for " + e.id);
  for (const e of HOUSE_WIRES.filter((x) => x.body.cadence === "live" && x.catchup !== true)) R.ok(!ids.has(e.id), "house: no nightly receipt for live-only " + e.id);
}

async function gap(M, R) {
  const k = make(M);
  wireRow(k.w, {});
  seedRun(k.w.f, { id: "nightly:2026-10-23", kind: "nightly", session: "2026-10-23" });
  const before = Date.parse("2026-10-26T17:00:00Z");
  R.eq((await k.ev.gap(k.w.env, { at: before })).status, "none", "gap: before the deadline nothing is late");
  const after = Date.parse("2026-10-27T01:30:00Z");
  const late = await k.ev.gap(k.w.env, { at: after });
  R.eq([late.status, late.session, late.reason], ["flagged", SESSION, "run_late"], "gap: after the deadline with no run, the night is late");
  const rc = one(k.w, "SELECT status, reason, looks, evaluated_at FROM ff_receipt WHERE wire_id = ? AND session = ?", WIRE, SESSION);
  R.eq(rc, { status: "not_evaluated", reason: "run_late", looks: 0, evaluated_at: null }, "gap: the member wire's receipt");
  R.eq(all(k.w, "SELECT wire_id FROM ff_receipt WHERE wire_id LIKE 'h-%'").length, HOUSE_WIRES.filter((e) => e.effectiveSession <= SESSION).length, "gap: house wires effective by then are flagged too");

  seedRun(k.w.f, { id: "nightly:" + SESSION, kind: "nightly", session: SESSION, status: "failed", error: "x", finishedAt: null });
  k.w.f.db.prepare("DELETE FROM ff_receipt").run();
  const failed = await k.ev.gap(k.w.env, { at: after });
  R.eq(failed.reason, "run_failed", "gap: a failed run is named as failed");
  R.eq(one(k.w, "SELECT reason FROM ff_receipt WHERE wire_id = ?", WIRE).reason, "run_failed", "gap: receipt reason");

  k.w.f.db.prepare("UPDATE ff_run SET status = 'done', finished_at = ? WHERE id = ?").run(after, "nightly:" + SESSION);
  k.w.f.db.prepare("DELETE FROM ff_receipt").run();
  R.eq((await k.ev.gap(k.w.env, { at: after })).status, "none", "gap: a done night is not late");
  R.eq(all(k.w, "SELECT * FROM ff_receipt").length, 0, "gap: a done night writes nothing");

  k.w.f.db.prepare("UPDATE ff_run SET status = 'running', lease_until = ? WHERE id = ?").run(after + 60000, "nightly:" + SESSION);
  R.eq((await k.ev.gap(k.w.env, { at: after })).status, "none", "gap: a night inside its lease is running, not late");

  const off = make(M, { env: { FF_MODE: "off" } });
  R.eq((await off.ev.gap(off.w.env, { at: after })).status, "off", "gap: off checks nothing");

  const k2 = make(M);
  k2.payloads.set("ff-metrics", metrics());
  wireRow(k2.w, {});
  await k2.ev.gap(k2.w.env, { at: after });
  const out = await k2.ev.nightly(k2.w.env, { session: SESSION, at: Date.parse("2026-10-27T02:00:00Z") });
  R.eq(out.status, "done", "late: the night runs after being flagged");
  const up = one(k2.w, "SELECT status, late, hits FROM ff_receipt WHERE wire_id = ? AND session = ?", WIRE, SESSION);
  R.eq(up, { status: "evaluated", late: 1, hits: 1 }, "late: a late run upgrades the flagged receipt and marks it late");
}

async function live(M, R) {
  const k = make(M);
  k.payloads.set("live:alerts", { ...alerts(LIVE_SESSION, WINDOWS.map((r) => ({ ...r, exp: r.exp, spanStart: "2026-10-27T15:00:00.000Z" }))), readAt: "2026-10-27T15:28:00.000Z", day: LIVE_SESSION });
  wireRow(k.w, {
    scopeKind: "universe", cadence: "live", astJson: JSON.stringify(body({ cadence: "live", scope: { kind: "universe" }, cooldown: { unit: "session", n: 1 }, all: [{ m: "contract.dte", op: "<=", x: 21 }, { m: "contract.premium", op: ">=", x: 1000000 }] })),
  });
  const out = await k.ev.live(k.w.env, { at: LIVE_AT });
  R.eq(out.status, "done", "live: done");
  const hits = all(k.w, "SELECT subject, evaluator, session FROM ff_hit ORDER BY subject");
  R.eq(hits.map((h) => h.subject), ["c:SYA101:SYA101261113C00105000", "c:SYB201:SYB201261106P00090000"], "live: the windows that pass, dte counted from the window's day");
  R.eq(hits.map((h) => [h.evaluator, h.session]), [["live", LIVE_SESSION], ["live", LIVE_SESSION]], "live: evaluator and session");
  const run = one(k.w, "SELECT kind, status, hits_written FROM ff_run WHERE id = ?", "live:" + LIVE_SESSION);
  R.eq(run, { kind: "live", status: "done", hits_written: 2 }, "live: the tick is recorded on the session's run row");
  const again = await k.ev.live(k.w.env, { at: LIVE_AT + 300000 });
  R.eq(again.status, "done", "live: the next tick runs");
  R.eq(all(k.w, "SELECT * FROM ff_hit").length, 2, "live: the same windows do not fire twice in a session");

  const closed = await k.ev.live(k.w.env, { at: Date.parse("2026-10-27T22:30:00Z") });
  R.eq(closed.status, "closed", "live: no ticks outside the regular session");
  const weekend = await k.ev.live(k.w.env, { at: Date.parse("2026-10-31T15:30:00Z") });
  R.eq(weekend.status, "closed", "live: none on a weekend");

  const stale = make(M);
  stale.payloads.set("live:alerts", { ...alerts(LIVE_SESSION, WINDOWS), readAt: "2026-10-27T13:00:00.000Z", day: LIVE_SESSION });
  wireRow(stale.w, {
    scopeKind: "universe", cadence: "live", astJson: JSON.stringify(body({ cadence: "live", scope: { kind: "universe" }, cooldown: { unit: "session", n: 1 }, all: [{ m: "contract.premium", op: ">=", x: 1000000 }] })),
  });
  await stale.ev.live(stale.w.env, { at: LIVE_AT });
  R.eq(all(stale.w, "SELECT * FROM ff_hit").length, 0, "live: a record two hours old is stale, no hit");
  R.eq(one(stale.w, "SELECT reason FROM ff_receipt WHERE wire_id = ?", WIRE).reason, "source_stale", "live: stale is a receipt reason");

  const prev = make(M);
  prev.payloads.set("live:alerts", { ...alerts(SESSION, WINDOWS), readAt: "2026-10-27T15:28:00.000Z", day: SESSION });
  wireRow(prev.w, {
    scopeKind: "universe", cadence: "live", astJson: JSON.stringify(body({ cadence: "live", scope: { kind: "universe" }, cooldown: { unit: "session", n: 1 }, all: [{ m: "contract.premium", op: ">=", x: 1000000 }] })),
  });
  await prev.ev.live(prev.w.env, { at: LIVE_AT });
  R.eq(all(prev.w, "SELECT * FROM ff_hit").length, 0, "live: yesterday's record is not today's");

  const none = make(M);
  wireRow(none.w, {
    scopeKind: "universe", cadence: "live", astJson: JSON.stringify(body({ cadence: "live", scope: { kind: "universe" }, cooldown: { unit: "session", n: 1 }, all: [{ m: "contract.premium", op: ">=", x: 1000000 }] })),
  });
  await none.ev.live(none.w.env, { at: LIVE_AT });
  R.eq(one(none.w, "SELECT reason FROM ff_receipt WHERE wire_id = ?", WIRE).reason, "source_missing", "live: no record at all is missing");
}

const quantile = (list, q) => {
  const v = list.slice().sort((a, b) => a - b);
  if (!v.length) return null;
  const h = (v.length - 1) * q;
  const lo = Math.floor(h);
  return lo + 1 < v.length ? v[lo] + (h - lo) * (v[lo + 1] - v[lo]) : v[lo];
};

const receipt = (w, o) => w.f.db.prepare(
  "INSERT INTO ff_receipt (wire_id, version, session, status, reason, looks, looks_expected, names_evaluated, names_absent, hits, hits_capped, late, evaluated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, 0, ?)",
).run(o.wire, o.version || 1, o.session, o.status || "evaluated", o.status === "not_evaluated" ? o.reason || "run_late" : null, o.evaluated ?? 0, o.absent ?? 0, o.hits ?? 0, o.capped ?? 0, o.status === "not_evaluated" ? null : AT - 86400000);

const stateRow = (w, o) => w.f.db.prepare(
  "INSERT INTO ff_state (wire_id, subject, version, phase, cnt, last_session, cool_until, detector_json) VALUES (?, ?, 1, ?, 0, ?, ?, ?)",
).run(o.wire, o.subject, o.phase, o.last || "2026-10-20", o.cool === undefined ? null : o.cool, o.det === undefined ? null : o.det);

async function records(M, R) {
  const k = make(M);
  k.payloads.set("ff-metrics", metrics());
  wireRow(k.w, {});
  receipt(k.w, { wire: WIRE, session: "2026-10-21", evaluated: 1, absent: 0, hits: 1, capped: 2 });
  receipt(k.w, { wire: WIRE, session: "2026-10-22", evaluated: 0, absent: 1 });
  receipt(k.w, { wire: WIRE, session: "2026-10-23", status: "not_evaluated", reason: "run_late", evaluated: 5, absent: 5, capped: 4 });
  const base = Date.parse("2026-10-21T23:00:00Z");
  seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: "2026-10-21", subject: "n:SYA101", firedAt: base, dataAsOf: base - 10000 });
  seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: "2026-10-20", subject: "n:SYA102", symbol: "SYA102", firedAt: base, dataAsOf: base - 20000 });
  seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: "2026-10-19", subject: "n:SYB201", symbol: "SYB201", firedAt: base, dataAsOf: base - 100000 });
  const gone = seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: "2026-10-16", subject: "n:SYB202", symbol: "SYB202", firedAt: base, dataAsOf: base - 500000 });
  k.w.f.db.prepare("UPDATE ff_hit SET withdrawn_at = ?, withdrawn_reason = 'bad data' WHERE hit_id = ?").run(base + 1, gone.hitId);
  const paused = wid("p");
  wireRow(k.w, { id: paused, status: "paused" });
  receipt(k.w, { wire: paused, session: "2026-10-21", evaluated: 1 });
  const out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "records: done");
  const rec = one(k.w, "SELECT * FROM ff_record WHERE wire_id = ? AND version = 1 AND period = 'all'", WIRE);
  R.ok(rec !== undefined, "records: the night writes the wire's all-time record");
  if (!rec) return;
  const live = all(k.w, "SELECT fired_at, data_as_of FROM ff_hit WHERE wire_id = ? AND withdrawn_at IS NULL", WIRE);
  const rc = all(k.w, "SELECT status, names_evaluated, names_absent, hits_capped FROM ff_receipt WHERE wire_id = ?", WIRE);
  const capped = rc.reduce((n, r) => n + r.hits_capped, 0);
  R.eq(live.length, 4, "records: three stored hits and tonight's one stand, the withdrawn one does not");
  R.eq(capped, 6, "records: the receipts hold six capped firings");
  R.eq(rec.firings, live.length + capped, "records: firings are the stored hits that stand plus every capped one");
  R.eq(rec.sessions, rc.filter((r) => r.status === "evaluated").length, "records: sessions are the evaluated nights, a missed night is not one");
  R.eq(rec.sessions, 3, "records: three evaluated nights");
  const ev = rc.filter((r) => r.status === "evaluated");
  const want = ev.reduce((n, r) => n + r.names_evaluated, 0) / ev.reduce((n, r) => n + r.names_evaluated + r.names_absent, 0);
  R.ok(Math.abs(rec.coverage - want) < 1e-4, "records: coverage is names read over names asked on evaluated nights: " + rec.coverage + " against " + want);
  R.ok(rec.coverage > 0.5 && rec.coverage < 1, "records: and here it is two in three");
  const lats = live.map((h) => (h.fired_at - h.data_as_of) / 1000);
  R.eq(rec.lat_p50_s, Math.round(quantile(lats, 0.5)), "records: the median latency of the hits, in seconds");
  R.eq(rec.lat_p95_s, Math.round(quantile(lats, 0.95)), "records: the 95th percentile, interpolated");
  R.ok(rec.lat_p95_s > rec.lat_p50_s && rec.lat_p95_s < Math.max(...lats), "records: the 95th percentile is above the median and under the slowest hit");
  R.eq([rec.budget, rec.placebo, rec.placebo_n, rec.confirmation, rec.confirm_n], [null, null, null, null, null], "records: no calibration and no confirmation is a null, never a zero");
  const why = JSON.parse(rec.null_reasons);
  R.eq([why.budget, why.placebo, why.confirmation], ["no_calibration", "no_calibration", "not_window_wire"], "records: each null carries its reason");
  R.eq(rec.updated_at, AT, "records: stamped with the evaluation");
  R.eq(one(k.w, "SELECT count(*) AS n FROM ff_record WHERE wire_id = ?", paused).n, 0, "records: a paused wire is not evaluated and gets no record");
  const house = all(k.w, "SELECT wire_id, firings, sessions FROM ff_record WHERE wire_id LIKE 'h-t%'");
  R.eq(house.length, HOUSE_WIRES.length, "records: every house wire has a record");
  R.ok(house.every((r) => r.firings === 0 || r.sessions >= 1), "records: a house wire that fired was evaluated");
  const quiet = house.find((r) => r.wire_id === "h-t08");
  R.eq(quiet && quiet.firings, 0, "records: a wire that never fired has zero firings, a real zero");
  const idle = JSON.parse(one(k.w, "SELECT null_reasons FROM ff_record WHERE wire_id = 'h-t08'").null_reasons);
  R.eq(idle.lat_p50_s, "no_firings", "records: its latency is a null with the reason");

  const before = all(k.w, "SELECT * FROM ff_record ORDER BY wire_id");
  const second = await k.ev.nightly(k.w.env, { session: SESSION, at: AT + 5000 });
  R.eq(second.status, "not_claimed", "records: a finished night is not run again");
  R.eq(all(k.w, "SELECT * FROM ff_record ORDER BY wire_id"), before, "records: and leaves every record as it was");

  const next = "2026-10-27";
  k.payloads.set("ff-metrics", metrics({ sessionDate: next, generatedAt: "2026-10-27T22:50:00.000Z" }));
  const third = await k.ev.nightly(k.w.env, { session: next, at: AT + 86400000 });
  R.eq(third.status, "done", "records: the next night runs");
  const rec2 = one(k.w, "SELECT firings, sessions, updated_at FROM ff_record WHERE wire_id = ?", WIRE);
  R.eq(rec2.sessions, 4, "records: the next night adds a session");
  R.eq(rec2.firings, rec.firings, "records: a name that is still firing adds no firing");
  R.eq(rec2.updated_at, AT + 86400000, "records: and the record moves with it");
}

async function confirms(M, R) {
  const k = make(M);
  const from = "2026-10-23";
  const carry = {
    from, reason: null, n: 5, t: ["SYA101", "SYA102", "SYB201", "SYC301", "SYC302"], oc: ["C1", "C2", "C3", "C4", "C5"], prem: [3000000, 2000000, 100000, 1500000, 1500000],
    voi: [4, 5, 9, 2, 2], size: [400, 300, 200, 150, 120], oic: [75, 10, null, 70, 69], spanStart: [null, null, null, null, null],
  };
  k.payloads.set("ff-metrics", metrics({ windows: { carry, carded: 10 } }));
  k.payloads.set("flowalerts", alerts(SESSION, [{ t: "SYA101", oc: "C1", cp: "C", k: 105, exp: "2026-11-13", prem: 2000000, size: 400, voi: 3, px: 100, opening: true, spanStart: "2026-10-26T15:00:00.000Z" }]));
  const plain = JSON.stringify(body({ scope: { kind: "universe" }, all: [{ m: "contract.premium", op: ">=", x: 1000000 }] }));
  wireRow(k.w, { scopeKind: "universe", astJson: plain });
  const w3 = wid("c");
  wireRow(k.w, { id: w3, scopeKind: "universe", astJson: JSON.stringify(body({ scope: { kind: "universe" }, all: [{ m: "contract.oi_confirm", op: ">=", x: 0.5 }, { m: "contract.premium", op: ">=", x: 1000000 }] })) });
  const fired = Date.parse(from + "T16:00:00Z");
  const prior = {};
  for (const [sym, oc] of [["SYA101", "C1"], ["SYA102", "C2"], ["SYB201", "C3"], ["SYC301", "C4"], ["SYC302", "C5"], ["SYB202", "C9"]]) {
    prior[oc] = seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: from, subject: "c:" + sym + ":" + oc, symbol: sym, firedAt: fired, dataAsOf: fired - 30000, evaluator: "live" }).hitId;
  }
  const name = seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: from, subject: "n:SYA101", firedAt: fired, dataAsOf: fired - 30000 }).hitId;
  const older = seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: "2026-10-22", subject: "c:SYA101:C1", firedAt: fired - 86400000, dataAsOf: fired - 86400000 - 30000 }).hitId;
  const out = await k.ev.nightly(k.w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "confirms: done");
  const row = (id) => one(k.w, "SELECT status, share, n, reason, filled_at FROM ff_confirm WHERE hit_id = ?", id);
  R.eq(row(prior.C1), { status: "confirmed", share: 0.75, n: 400, reason: null, filled_at: AT }, "confirms: three quarters of the window shows in the next open interest, confirmed");
  R.eq(row(prior.C2), { status: "not_confirmed", share: 0.1, n: 300, reason: null, filled_at: AT }, "confirms: a tenth is not confirmed, with its share");
  R.eq(row(prior.C3), { status: "unobservable", share: null, n: 200, reason: "not_in_largest_changes", filled_at: AT }, "confirms: a window outside the ten largest changes is unobservable, never a no");
  R.eq(row(prior.C4).status, "confirmed", "confirms: exactly 0.70 is confirmed");
  R.eq(row(prior.C5).status, "not_confirmed", "confirms: 0.69 is not");
  R.eq(row(prior.C9), { status: "unobservable", share: null, n: null, reason: "not_carried", filled_at: AT }, "confirms: a window the carry never held is unobservable");
  R.eq(row(name), undefined, "confirms: a hit on a name has no confirmation");
  R.eq(row(older), undefined, "confirms: only the carried session's hits are judged");
  const own = all(k.w, "SELECT hit_id, subject FROM ff_hit WHERE wire_id = ? AND session = ?", w3, SESSION);
  R.eq(own.map((h) => h.subject), ["c:SYA101:C1", "c:SYC301:C4", "c:SYC302:C5"], "confirms: the confirmation wire fires on the carried windows over its bar");
  R.eq(row(own[0].hit_id), { status: "confirmed", share: 0.75, n: 400, reason: null, filled_at: AT }, "confirms: its own hit is filed with the share it fired on");
  const tonight = all(k.w, "SELECT hit_id, subject FROM ff_hit WHERE wire_id = ? AND session = ?", WIRE, SESSION);
  R.ok(tonight.some((h) => h.subject === "c:SYA101:C1"), "confirms: the plain wire fires tonight on the same contract");
  R.eq(row(tonight.find((h) => h.subject === "c:SYA101:C1").hit_id), undefined, "confirms: tonight's window is not judged by yesterday's carry; it waits a night");
  const rec = one(k.w, "SELECT confirmation, confirm_n, null_reasons FROM ff_record WHERE wire_id = ?", WIRE);
  R.eq([rec.confirmation, rec.confirm_n], [0.5, 4], "confirms: two of the four judged windows confirmed, the unobservable ones outside the share");
  const rec3 = one(k.w, "SELECT confirmation, confirm_n FROM ff_record WHERE wire_id = ?", w3);
  R.eq([rec3.confirmation, rec3.confirm_n], [2 / 3, 3].map((x) => Math.round(x * 10000) / 10000), "confirms: the confirmation wire's own record");
  const again = await k.store.writeConfirms(k.w.env, [{ hit_id: prior.C1, status: "not_confirmed", share: 0.1, n: 1, reason: null, filled_at: AT + 1 }]);
  R.eq(again, 0, "confirms: a filed confirmation is never rewritten");
  R.eq(row(prior.C1).status, "confirmed", "confirms: and keeps its first verdict");
  const ghost = await k.store.writeConfirms(k.w.env, [{ hit_id: "a".repeat(20), status: "confirmed", share: 1, n: 1, reason: null, filled_at: AT }]);
  R.eq(ghost, 0, "confirms: no row for a hit that does not exist");
  let threw = false;
  try {
    await k.store.writeConfirms(k.w.env, [{ hit_id: prior.C2, status: "unobservable", share: 0.2, n: 1, reason: null, filled_at: AT }]);
  } catch {
    threw = true;
  }
  R.ok(threw, "confirms: an unobservable row with a share is refused");

  const none = make(M);
  none.payloads.set("ff-metrics", metrics());
  wireRow(none.w, { scopeKind: "universe", astJson: plain });
  await none.ev.nightly(none.w.env, { session: SESSION, at: AT });
  R.eq(one(none.w, "SELECT count(*) AS n FROM ff_confirm").n, 0, "confirms: no carry, no confirmation rows");
  R.eq(JSON.parse(one(none.w, "SELECT null_reasons FROM ff_record WHERE wire_id = ?", WIRE).null_reasons).confirmation, "no_confirmations", "confirms: a window wire with nothing judged says so");
}

async function bounded(M, R) {
  const k = make(M);
  const liveBody = JSON.stringify(body({ cadence: "live", scope: { kind: "universe" }, cooldown: { unit: "session", n: 1 }, all: [{ m: "contract.premium", op: ">=", x: 1000000 }] }));
  wireRow(k.w, { scopeKind: "universe", cadence: "live", astJson: liveBody });
  const night = wid("n");
  wireRow(k.w, { id: night, scopeKind: "universe", astJson: JSON.stringify(body({ scope: { kind: "universe" } })) });
  for (let i = 0; i < 400; i++) stateRow(k.w, { wire: night, subject: "n:X" + i, phase: "cooling", cool: "2026-12-31" });
  for (let i = 0; i < 300; i++) receipt(k.w, { wire: night, session: new Date(Date.parse("2025-01-01T00:00:00Z") + i * 86400000).toISOString().slice(0, 10), evaluated: 10 });
  const old = Date.parse("2026-09-01T16:00:00Z");
  for (let i = 0; i < 300; i++) {
    const day = new Date(Date.parse("2025-06-01T00:00:00Z") + i * 86400000).toISOString().slice(0, 10);
    seedHit(k.w.f, { stream: "alice.one", wire: WIRE, session: day, subject: "c:SYA101:OLD" + i, firedAt: old, dataAsOf: old - 1000, evaluator: "live" });
    seedHit(k.w.f, { stream: "house", wire: "h-t03", session: day, subject: "c:SYA101:OLD" + i, firedAt: old, dataAsOf: old - 1000, evaluator: "live" });
  }
  k.payloads.set("live:alerts", { ...alerts(LIVE_SESSION, WINDOWS), readAt: "2026-10-27T15:28:00.000Z", day: LIVE_SESSION });
  const from = k.w.f.trips.length;
  const out = await k.ev.live(k.w.env, { at: LIVE_AT });
  R.eq(out.status, "done", "bounded: the live tick runs");
  const read = k.w.f.rowsRead(from);
  R.ok(read < 320, "bounded: a live tick reads its own wires and the tail of each hit stream, not 400 state rows, 300 receipts and 600 old hits: " + read + " rows");
  const mine = all(k.w, "SELECT subject FROM ff_hit WHERE wire_id = ? AND session = ?", WIRE, LIVE_SESSION).length;
  R.ok(mine >= 1, "bounded: and it still fires on today's windows");
  const again = k.w.f.trips.length;
  await k.ev.live(k.w.env, { at: LIVE_AT + 300000 });
  R.eq(all(k.w, "SELECT subject FROM ff_hit WHERE wire_id = ? AND session = ?", WIRE, LIVE_SESSION).length, mine, "bounded: the next tick finds today's hits in the tail and fires none of them twice");
  R.ok(k.w.f.rowsRead(again) < 320, "bounded: and reads no more for it");

  const t = make(M);
  wireRow(t.w, { scopeKind: "universe", cadence: "live", astJson: liveBody });
  const tails = M.evalMod.hitTails();
  R.ok(tails.house >= M.evalMod.HOUSE_SESSION_CAP && tails.member >= LIMITS.hitsPerMemberPerSession, "bounded: a tail is at least a session's cap, so a session's hits always fit in it");
  const stamp = Date.parse("2026-10-27T15:00:00Z");
  for (const stream of ["house", "alice.one"]) {
    const wire = stream === "house" ? "h-t03" : WIRE;
    const tail = stream === "house" ? tails.house : tails.member;
    seedHit(t.w.f, { stream, wire, session: LIVE_SESSION, subject: "c:SYA101:FAR", firedAt: stamp, dataAsOf: stamp - 1000, evaluator: "live" });
    for (let i = 0; i < tail + 10; i++) seedHit(t.w.f, { stream, wire, session: "2026-10-26", subject: "c:SYA101:PAD" + i, firedAt: stamp, dataAsOf: stamp - 1000, evaluator: "live" });
    seedHit(t.w.f, { stream, wire, session: LIVE_SESSION, subject: "c:SYA101:NEAR", firedAt: stamp, dataAsOf: stamp - 1000, evaluator: "live" });
  }
  const seen = t.w.f.db.prepare(M.evalMod.EVAL_SQL.hits).all(LIVE_SESSION, "live", tails.house, tails.member).map((r) => r.wire_id + " " + r.dedupe_key.split(":")[2]).sort();
  R.eq(seen, ["h-t03 NEAR", WIRE + " NEAR"], "bounded: the statement reads the tail of the house stream and of each member with an armed wire, and only the session's hits in it");

  const n = make(M);
  n.payloads.set("ff-metrics", metrics());
  wireRow(n.w, {});
  stateRow(n.w, { wire: WIRE, subject: "n:SYA101", phase: "cooling", cool: "2026-10-30", last: "2026-10-23", det: JSON.stringify({ c: clauseHashOf(body()) }) });
  await n.ev.nightly(n.w.env, { session: SESSION, at: AT });
  R.eq(all(n.w, "SELECT * FROM ff_hit").length, 0, "bounded: the night still reads its own state, a name inside its quiet period does not fire");

  const f = make(M);
  f.payloads.set("ff-metrics", metrics());
  const stateBody = JSON.stringify(body({ all: [{ m: "earn.sessions", op: "<=", x: 10 }] }));
  wireRow(f.w, { astJson: stateBody });
  receipt(f.w, { wire: WIRE, session: "2026-10-22", status: "not_evaluated", reason: "run_late" });
  await f.ev.nightly(f.w.env, { session: SESSION, at: AT });
  R.eq(all(f.w, "SELECT * FROM ff_hit").length, 0, "bounded: a missed night is not a first look, so a state wire still waits for its first evaluated one");
}

async function telemetry(M, R) {
  const w = makeWorld({ now: AT, env: { FF_MODE: "on" } });
  const real = createFfStore({ ensureFf: async () => {} });
  const payloads = new Map([["ff-metrics", metrics()]]);
  const flowsStore = { async readMany(_env, keys) { return new Map(keys.filter((x) => payloads.has(x)).map((x) => [x, { payload: clone(payloads.get(x)), updatedAt: AT }])); } };
  let t = AT;
  const ev = M.evalMod.createEvaluator({ store: real, flowsStore, now: () => (t += 700) });
  wireRow(w, {});
  const from = w.f.trips.length;
  const out = await ev.nightly(w.env, { session: SESSION, at: AT });
  R.eq(out.status, "done", "telemetry: done");
  const run = one(w, "SELECT started_at, finished_at, rows_read, rows_written, status FROM ff_run WHERE id = ?", "nightly:" + SESSION);
  const trips = w.f.trips.slice(from);
  const inner = trips.slice(1, -1);
  const read = inner.reduce((n, x) => n + (x.rows || 0), 0);
  const written = inner.reduce((n, x) => n + (x.written || 0), 0);
  R.ok(read > 0 && written > 0, "telemetry: the night read and wrote rows");
  R.eq([run.rows_read, run.rows_written], [read, written], "telemetry: the run row holds the rows the night read and wrote, counted by the database");
  R.ok(run.finished_at > run.started_at, "telemetry: the run finishes after it starts");
  R.eq(run.started_at, AT, "telemetry: and starts at its claim");

  const k = make(M);
  const liveBody = JSON.stringify(body({ cadence: "live", scope: { kind: "universe" }, cooldown: { unit: "session", n: 1 }, all: [{ m: "contract.premium", op: ">=", x: 1000000 }] }));
  wireRow(k.w, { scopeKind: "universe", cadence: "live", astJson: liveBody });
  k.payloads.set("live:alerts", { ...alerts(LIVE_SESSION, WINDOWS), readAt: "2026-10-27T15:28:00.000Z", day: LIVE_SESSION });
  await k.ev.live(k.w.env, { at: LIVE_AT });
  const one1 = one(k.w, "SELECT rows_read, rows_written FROM ff_run WHERE id = ?", "live:" + LIVE_SESSION);
  R.ok(one1.rows_read > 0 && one1.rows_written > 0, "telemetry: a live tick records its rows");
  await k.ev.live(k.w.env, { at: LIVE_AT + 300000 });
  const two = one(k.w, "SELECT rows_read, rows_written FROM ff_run WHERE id = ?", "live:" + LIVE_SESSION);
  R.ok(two.rows_read > one1.rows_read, "telemetry: and the session's row adds the next tick's");
}

async function prune(M, R) {
  const k = make(M);
  wireRow(k.w, {});
  stateRow(k.w, { wire: WIRE, subject: "n:A", phase: "cooling", cool: "2026-10-23" });
  stateRow(k.w, { wire: WIRE, subject: "n:B", phase: "cooling", cool: "2026-10-26" });
  stateRow(k.w, { wire: WIRE, subject: "n:C", phase: "cooling", cool: "2026-10-27" });
  stateRow(k.w, { wire: WIRE, subject: "n:D", phase: "firing", cool: "2026-10-01" });
  stateRow(k.w, { wire: WIRE, subject: "n:E", phase: "pending" });
  const gone = await k.store.pruneStates(k.w.env, "2026-10-26");
  R.eq(gone, 1, "prune: one quiet period ended before the session");
  R.eq(all(k.w, "SELECT subject FROM ff_state ORDER BY subject").map((r) => r.subject), ["n:B", "n:C", "n:D", "n:E"], "prune: a quiet period that ends on or after the session stays, and so does a name still firing or pending");
}

function pure(M, R) {
  const E = M.evalMod;
  R.eq([E.quantileOf([], 0.5), E.quantileOf([4], 0.95), E.quantileOf([1, 2, 3, 4], 0.5), E.quantileOf([10, 20, 100], 0.95)], [null, 4, 2.5, 92], "pure: quantiles interpolate, and none of nothing is null");
  const stub = (meta) => ({ results: [{ a: 1 }, { a: 2 }], meta });
  const fakeDb = {
    prepare: () => {
      const st = { bind: () => st, all: async () => stub({ rows_read: 7 }), run: async () => stub({ rows_written: 3, changes: 1 }) };
      return st;
    },
    batch: async (list) => list.map(() => stub({ rows_read: 2, rows_written: 5 })),
  };
  const meter = E.meterDb(fakeDb);
  R.ok(meter.tally.read === 0 && meter.tally.written === 0, "pure: a meter starts at nothing");
  return (async () => {
    const st = meter.db.prepare("x").bind(1);
    await st.all();
    await st.run();
    R.eq(await st.first(), { a: 1 }, "pure: first is the first row");
    R.eq(await st.first("a"), 1, "pure: first of a column is its value");
    await meter.db.batch([st, st]);
    R.eq([meter.tally.read, meter.tally.written, meter.tally.trips], [7 + 7 + 7 + 4, 3 + 10, 5], "pure: the meter adds what the database reports for every call");
    const bare = E.meterDb({ prepare: () => ({ all: async () => ({ results: [] }) }), batch: async () => [] });
    await bare.db.prepare("x").all();
    R.eq(bare.tally.read, 0, "pure: a database that reports nothing counts nothing");
  })().then(() => pureRest(M, R));
}

function pureRest(M, R) {
  const E = M.evalMod;
  const wiresIn = [{ wire_id: "a", version: 2, ast_json: JSON.stringify({ all: [{ m: "contract.premium", op: ">=", x: 1 }] }), capped: 3, sessions: 10, names_evaluated: 30, names_absent: 10 }];
  const one1 = E.recordsOf({ wires: wiresIn, hits: [{ wire_id: "a", version: 2, lat_ms: 4000 }, { wire_id: "a", version: 1, lat_ms: 9000 }, { wire_id: "a", version: 2, lat_ms: -5 }], confirms: [{ wire_id: "a", version: 2, confirmed: 3, refuted: 1 }], calibration: { "a@2": { budget: 1.5, placebo: 0.8, placeboN: 400 } }, at: 9 })[0];
  R.eq([one1.firings, one1.sessions, one1.coverage, one1.lat_p50_s, one1.confirmation, one1.confirm_n, one1.budget, one1.placebo, one1.placebo_n, one1.null_reasons],
    [5, 10, 0.75, 4, 0.75, 4, 1.5, 0.8, 400, null], "pure: a record from its parts: two hits of this version and three capped, an impossible latency counted as a firing with no time, calibration carried");
  R.eq(E.confirmRowsOf({ carry: null, hits: [{ hit_id: "x", subject: "c:A:B", session: "2026-10-23" }], session: SESSION, at: 1 }), [], "pure: no carry, no rows");
  const oneCarry = { from: "2026-10-23", n: 1, t: ["A"], oc: ["B"], size: [50], oic: [80] };
  const judged = E.confirmRowsOf({
    carry: oneCarry, session: SESSION, at: 7,
    hits: [
      { hit_id: "h1", subject: "c:A:B", session: "2026-10-23" }, { hit_id: "h2", subject: "c:A:B", session: "2026-10-22" }, { hit_id: "h3", subject: "c:A:B", session: SESSION },
      { hit_id: "h4", subject: "c:A:B", session: SESSION, carried: true }, { hit_id: "h1", subject: "c:A:B", session: "2026-10-23" },
    ],
  });
  R.eq(judged.map((r) => r.hit_id), ["h1", "h4"], "pure: the carried session's hits and tonight's hits on carried windows are judged, once each; another session's and tonight's own windows are not");
  R.eq(judged[0], { hit_id: "h1", status: "confirmed", share: 0.8, n: 50, reason: null, filled_at: 7 }, "pure: a judged row");
  R.eq(E.otmPct("C", 105, 100), 5, "pure: a call struck above the price is out of the money");
  R.eq(E.otmPct("P", 105, 100), -5, "pure: a put struck above the price is in the money");
  R.eq(E.otmPct("P", 90, 100), 10, "pure: a put struck below the price is out of the money");
  R.eq(E.otmPct("C", 0, 100), null, "pure: no strike, no distance");
  R.eq(E.otmPct("X", 90, 100), null, "pure: unknown side");
  R.eq(E.otmPct("C", 90, 0), null, "pure: no price");
  R.eq(E.stampOf("2026-10-26T15:00:00.000Z"), Date.parse("2026-10-26T15:00:00Z"), "pure: an ISO stamp");
  R.eq(E.stampOf(1790000000000), 1790000000000, "pure: a millisecond stamp");
  R.eq(E.stampOf("soon"), null, "pure: junk is absent");
  R.eq(E.expandRuns([0, [3, 5], 9, [7, 6], "x", [20, 30]], 10), [0, 3, 4, 5, 9], "pure: runs expand, bad ranges are dropped, out of range is clipped");
  const sw = (wire, rows) => E.resolveSwitch(wire, rows);
  R.eq(sw({ id: "a", layer: "member", memberId: "m", template: "custom" }, []), "on", "pure: no row is on");
  R.eq(sw({ id: "a", layer: "member", memberId: "m", template: "custom" }, [{ scope: "template", target: "T01", state: "off" }]), "on", "pure: another template's row does not apply");
  R.eq(sw({ id: "a", layer: "member", memberId: "m", template: "T01" }, [{ scope: "template", target: "T01", state: "hold" }, { scope: "wire", target: "a", state: "on" }]), "hold", "pure: hold beats on");
  R.eq(sw({ id: "h-t01", layer: "house", memberId: null, template: "T01" }, [{ scope: "house", target: "*", state: "off" }]), "off", "pure: the house switch");
  R.eq(sw({ id: "a", layer: "member", memberId: "m", template: "custom" }, [{ scope: "house", target: "*", state: "off" }]), "on", "pure: the house switch is not a member's");
  R.eq(E.capUsedOf([{ wire_id: "a", member_id: "m" }, { wire_id: "a", member_id: "m" }, { wire_id: "h", member_id: null }]).global, 3, "pure: cap counts");
  R.eq([...E.capUsedOf([{ wire_id: "a", member_id: "m" }, { wire_id: "a", member_id: "m" }]).wire.entries()], [["a", 2]], "pure: cap by wire");
  R.eq([...E.firstLooksOf([{ wire_id: "a", version: 2, session: "2026-10-01" }]).entries()], [["a@2", "2026-10-01"]], "pure: first looks keyed wire@version");
}

const S2 = "2026-12-08";
const AT2 = Date.parse("2026-12-08T23:00:00Z");

const houseMetrics = (over = {}) => {
  const first = (hot, rest) => NAMES.map((_, i) => (i === 0 ? hot : rest));
  return {
    v: 1, sessionDate: S2, generatedAt: "2026-12-08T22:50:00.000Z", registryVersion: REGISTRY_VERSION, t: NAMES,
    cols: {
      "flow.net_premium.z20": first(1500, 10), "earn.sessions": NAMES.map((_, i) => 3 + (i % 5)), "earn.confirmed": NAMES.map(() => 1),
      "vol.rr25_med5.30d.x0": first(1, 0), "vol.rr25_med5.30d": first(30, -20),
      "vol.iv.30d.chg1d": first(60, 1), "vol.iv.30d.zvov": first(1500, 10), "earn.clear_10": NAMES.map(() => 1),
    },
    n: { "flow.net_premium.z20": NAMES.map(() => 20), "vol.iv.30d.zvov": NAMES.map(() => 60) }, f: {}, why: {}, sectors: null, windows: { carry: { n: 0 }, carded: NAMES.length }, ...over,
  };
};

const INSIDE = { control: "bh", status: "ok", why: null, nights: 480, size: 648, placebo: 21, nightsHit: 21, maxNight: 1, rate: 0.2188, expected: 26.5881, budget: 0.277, p: 0.8843, verdict: "inside", replay: { nights: 60, hits: 1, nightsHit: 1 } };
const OUTSIDE = { ...INSIDE, placebo: 300, rate: 3.125, p: 0, verdict: "outside" };
const FACT = { control: "fact", status: "ok", why: null, nights: 504, size: 531, placebo: 2, nightsHit: 2, maxNight: 1, rate: 0.0198, expected: null, budget: null, p: null, verdict: null, replay: { nights: 36, hits: 7, nightsHit: 7 } };
const NO_HISTORY = { control: "bh", status: "no_history", why: "no_stored_history", skipped: [] };

const calPayload = (wires, over = {}) => ({ v: 1, sessionDate: S2, generatedAt: "2026-12-08T22:55:00.000Z", registryVersion: REGISTRY_VERSION, method: {}, wires, ...over });

const upper5 = (t) => {
  const theta = Math.atan(t / Math.sqrt(5));
  const c = Math.cos(theta);
  return (1 - (2 / Math.PI) * (theta + Math.sin(theta) * c * (1 + (2 / 3) * c * c))) / 2;
};

const weekly = (size, threshold) => Number((5 * expectedHitsPerNight(size, upper5(threshold), 0.05)).toFixed(4));

async function houseRun(M, { calibration = undefined, records = [], env = {}, switches = [], metricsOver = {}, before = null } = {}) {
  const k = make(M, { env });
  k.payloads.set("ff-metrics", houseMetrics(metricsOver));
  if (calibration !== undefined) k.payloads.set("ff-calibration", calibration);
  for (const r of records) seedRecord(k.w.f, r);
  for (const [scope, target, state] of switches) k.w.f.db.prepare("INSERT INTO ff_switches (scope, target, state, reason, set_at) VALUES (?, ?, ?, 'drill', ?)").run(scope, target, state, AT2);
  if (before) before(k);
  const out = await k.ev.nightly(k.w.env, { session: S2, at: AT2 });
  const hit = (id) => one(k.w, "SELECT state, subject FROM ff_hit WHERE wire_id = ?", id) || null;
  const rec = (id) => {
    const r = one(k.w, "SELECT budget, placebo, placebo_n, null_reasons FROM ff_record WHERE wire_id = ? AND version = 2 AND period = 'all'", id);
    return r ? { budget: r.budget, placebo: r.placebo, placeboN: r.placebo_n, reasons: r.null_reasons ? JSON.parse(r.null_reasons) : {} } : null;
  };
  return { k, out, hit, rec };
}

async function calibration(M, R) {
  const FULL = { "h-t01@2": INSIDE, "h-t06@2": FACT, "h-t05@2": NO_HISTORY };
  const t5ok = { wire: "h-t05", version: 2, firings: 0, sessions: 20 };

  let x = await houseRun(M, { calibration: calPayload(FULL), records: [t5ok] });
  R.eq(x.out.status, "done", "calibration: done");
  R.eq(x.hit("h-t01"), { state: "delivered", subject: "n:SYA101" }, "calibration: a wire inside its budget on shuffled history delivers");
  R.eq(x.hit("h-t06"), { state: "delivered", subject: "n:SYA101" }, "calibration: a fact wire delivers, it has no budget to be outside");
  R.eq(x.hit("h-t05"), { state: "delivered", subject: "n:SYA101" }, "calibration: a wire with no history to replay delivers on twenty quiet sessions of its own record");
  R.eq(x.out.held, ["h-t04@2", "h-t08@2"], "calibration: the wires the calibration did not cover are held, and named on the run");
  R.eq(x.rec("h-t01"), { budget: 0.277, placebo: 0.2188, placeboN: 480, reasons: { coverage: undefined, confirmation: "not_window_wire" } }.reasons.confirmation && { budget: 0.277, placebo: 0.2188, placeboN: 480, reasons: x.rec("h-t01").reasons }, "calibration: the record takes the budget, the placebo rate and its nights");
  R.eq([x.rec("h-t01").reasons.delivery, x.rec("h-t01").reasons.budget, x.rec("h-t01").reasons.placebo], [undefined, undefined, undefined], "calibration: a delivering, measured wire has no reason to state");
  R.eq([x.rec("h-t06").budget, x.rec("h-t06").reasons.budget, x.rec("h-t06").placebo, x.rec("h-t06").placeboN, x.rec("h-t06").reasons.delivery], [null, "fact_wire", 0.0198, 504, undefined], "calibration: a fact wire's record has a placebo rate and says why it has no budget");
  R.eq([x.rec("h-t05").budget, x.rec("h-t05").placebo, x.rec("h-t05").reasons.placebo, x.rec("h-t05").reasons.delivery], [weekly(NAMES.length, 2), null, "no_history", undefined], "calibration: with no history the budget is the registered null's over the names read, and the placebo says why it is absent");
  R.eq([x.rec("h-t04").reasons.delivery, x.rec("h-t04").reasons.placebo, x.rec("h-t04").budget], ["calibration_warming", "no_calibration", weekly(NAMES.length, 2.5)], "calibration: an uncovered wire's record says it is held until measured");
  R.eq([x.rec("h-t02").reasons.budget, x.rec("h-t02").reasons.placebo, x.rec("h-t02").reasons.delivery], ["fact_wire", "no_calibration", undefined], "calibration: an uncovered fact wire is not held");

  x = await houseRun(M, { calibration: calPayload({ ...FULL, "h-t01@2": OUTSIDE }), records: [t5ok] });
  R.eq(x.hit("h-t01"), { state: "held", subject: "n:SYA101" }, "calibration: a wire outside its budget is evaluated and its hit is held");
  R.eq(x.rec("h-t01").reasons.delivery, "calibration_outside", "calibration: and its record says so");
  R.eq([x.rec("h-t01").budget, x.rec("h-t01").placebo], [0.277, 3.125], "calibration: with the figures that put it outside");
  R.ok(x.out.held.includes("h-t01@2"), "calibration: the run names it");
  R.eq(x.hit("h-t06").state, "delivered", "calibration: the other wires are not touched");

  x = await houseRun(M, {});
  R.eq(x.hit("h-t01").state, "held", "calibration: with no calibration stored a tested wire is held");
  R.eq(x.rec("h-t01").reasons.delivery, "calibration_warming", "calibration: held until measured");
  R.eq(x.hit("h-t06").state, "delivered", "calibration: and a fact wire still delivers");
  R.eq(x.hit("h-t05").state, "held", "calibration: a wire with neither a placebo nor a record is held");

  const old = (n) => calPayload(FULL, { sessionDate: addSessions(S2, -n) });
  x = await houseRun(M, { calibration: old(5) });
  R.eq(x.hit("h-t01").state, "delivered", "calibration: a calibration five sessions old still stands");
  x = await houseRun(M, { calibration: old(6) });
  R.eq([x.hit("h-t01").state, x.rec("h-t01").reasons.placebo], ["held", "no_calibration"], "calibration: one six sessions old is not used");
  x = await houseRun(M, { calibration: calPayload(FULL, { sessionDate: addSessions(S2, 1) }) });
  R.eq(x.hit("h-t01").state, "held", "calibration: one dated after the session is not used");
  x = await houseRun(M, { calibration: calPayload(FULL, { registryVersion: REGISTRY_VERSION - 1 }) });
  R.eq(x.hit("h-t01").state, "held", "calibration: one measured under another registry is not used");
  x = await houseRun(M, { calibration: calPayload(null) });
  R.eq(x.hit("h-t01").state, "held", "calibration: a payload with no wires is not used");
  x = await houseRun(M, { calibration: calPayload({ "h-t01@1": INSIDE }) });
  R.eq(x.hit("h-t01").state, "held", "calibration: another version's figures do not cover this version");

  x = await houseRun(M, { calibration: calPayload({ "h-t01@2": { ...INSIDE, status: "warming", nights: 30 } }) });
  R.eq([x.hit("h-t01").state, x.rec("h-t01").reasons.placebo, x.rec("h-t01").placebo], ["held", "few_nights", null], "calibration: a verdict on too few nights is not a verdict");
  x = await houseRun(M, { calibration: calPayload({ "h-t01@2": { ...INSIDE, nights: undefined } }) });
  R.eq(x.hit("h-t01").state, "held", "calibration: an entry with no nights is not a measurement");
  x = await houseRun(M, { calibration: calPayload({ "h-t01@2": { ...INSIDE, verdict: "fine" } }) });
  R.eq([x.hit("h-t01").state, x.rec("h-t01").reasons.delivery], ["held", "calibration_outside"], "calibration: a verdict that is not the word inside is outside");

  x = await houseRun(M, { calibration: calPayload(FULL), records: [{ ...t5ok, sessions: 19 }] });
  R.eq([x.hit("h-t05").state, x.rec("h-t05").reasons.delivery], ["held", "calibration_warming"], "record rule: nineteen sessions is not yet a measurement");
  x = await houseRun(M, { calibration: calPayload(FULL), records: [{ ...t5ok, firings: 12 }] });
  R.eq([x.hit("h-t05").state, x.rec("h-t05").reasons.delivery], ["held", "record_outside"], "record rule: twelve firings in twenty sessions against about one expected is outside");
  x = await houseRun(M, { calibration: calPayload(FULL), records: [{ ...t5ok, firings: 5 }] });
  R.eq(x.hit("h-t05").state, "delivered", "record rule: five in twenty is inside one in a thousand");
  x = await houseRun(M, { calibration: calPayload(FULL), records: [{ ...t5ok, firings: 7 }] });
  R.eq(x.hit("h-t05").state, "held", "record rule: seven in twenty is not");
  x = await houseRun(M, { calibration: calPayload(FULL), records: [{ wire: "h-t05", version: 1, firings: 0, sessions: 30 }] });
  R.eq(x.hit("h-t05").state, "held", "record rule: another version's quiet record does not vouch for this one");
  x = await houseRun(M, { calibration: calPayload({ ...FULL, "h-t01@2": OUTSIDE }), records: [{ wire: "h-t01", version: 2, firings: 0, sessions: 40 }] });
  R.eq(x.hit("h-t01").state, "held", "record rule: a quiet record does not overrule a placebo that is outside");

  x = await houseRun(M, { calibration: calPayload({ ...FULL, "h-t01@2": OUTSIDE }), switches: [["wire", "h-t01", "off"]] });
  R.eq(x.hit("h-t01"), null, "switch: a wire switched off stays off, a hold does not reopen it");
  R.eq(one(x.k.w, "SELECT status, reason FROM ff_receipt WHERE wire_id = 'h-t01'"), { status: "not_evaluated", reason: "switch_off" }, "switch: and its receipt says switch_off");
  x = await houseRun(M, { calibration: calPayload(FULL), switches: [["wire", "h-t01", "hold"]] });
  R.eq(x.hit("h-t01").state, "held", "switch: an operator's hold stands whatever the calibration says");
  x = await houseRun(M, { calibration: calPayload(FULL), records: [t5ok], env: { FF_MODE: "shadow" } });
  R.eq([x.hit("h-t01").state, x.hit("h-t06").state], ["held", "held"], "shadow: every hit is held in shadow, inside its budget or not");
  R.eq(x.rec("h-t01").reasons.delivery, undefined, "shadow: and the record does not blame the calibration for it");

  x = await houseRun(M, { calibration: calPayload(FULL), before: (k) => {
    wireRow(k.w, { effective: "2026-10-01" });
  } });
  R.eq(one(x.k.w, "SELECT state FROM ff_hit WHERE wire_id = ?", WIRE).state, "delivered", "member: a member's wire is never held by a house calibration");
  R.eq(JSON.parse(one(x.k.w, "SELECT null_reasons FROM ff_record WHERE wire_id = ?", WIRE).null_reasons).budget, "no_calibration", "member: and its record says no calibration covers it");
}

async function advance(M, R) {
  const seedV1 = (k) => {
    for (const e of HOUSE_WIRES) {
      const { wire, version } = houseRows(e, 1000);
      k.w.f.db.prepare("INSERT INTO ff_wire (id, layer, member_id, title, status, status_at, current_version, origin, created_at) VALUES (?, 'house', NULL, ?, 'armed', ?, 1, NULL, ?)").run(wire.id, wire.title, 1000, 1000);
      k.w.f.db.prepare("INSERT INTO ff_wire_version (wire_id, version, template, cadence, scope_kind, control, exp_week, clause_hash, ast_json, ast_hash, sentence, registry_version, effective_session, created_at) VALUES (?, 1, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1, '2026-11-02', ?)")
        .run(version.wire_id, version.template, version.cadence, version.scope_kind, version.control, version.clause_hash, version.ast_json, "b".repeat(64), "the first version", 1000);
    }
    const t01 = HOUSE_WIRES.find((e) => e.id === "h-t01");
    stateRow(k.w, { wire: "h-t01", subject: "n:SYA101", phase: "cooling", cool: "2026-12-12", last: "2026-12-04", det: JSON.stringify({ c: clauseHashOf(t01.body) }) });
    stateRow(k.w, { wire: "h-t06", subject: "n:SYA101", phase: "cooling", cool: "2026-12-12", last: "2026-12-04", det: JSON.stringify({ c: "0000000000" }) });
  };
  const x = await houseRun(M, { calibration: calPayload({ "h-t01@2": INSIDE, "h-t06@2": FACT }), before: seedV1 });
  R.eq(x.out.status, "done", "advance: done");
  R.eq(all(x.k.w, "SELECT DISTINCT current_version AS v FROM ff_wire WHERE layer = 'house'"), [{ v: 2 }], "advance: every house wire moves to the version the code runs");
  R.eq(all(x.k.w, "SELECT version, COUNT(*) AS n FROM ff_wire_version WHERE wire_id LIKE 'h-%' GROUP BY version ORDER BY version"), [{ version: 1, n: HOUSE_WIRES.length }, { version: 2, n: HOUSE_WIRES.length }], "advance: the first version's rows are kept beside the second's");
  R.eq(all(x.k.w, "SELECT DISTINCT sentence FROM ff_wire_version WHERE version = 1"), [{ sentence: "the first version" }], "advance: and are not rewritten");
  R.eq(all(x.k.w, "SELECT DISTINCT version FROM ff_receipt WHERE wire_id LIKE 'h-%'"), [{ version: 2 }], "advance: the night's receipts are the second version's");
  R.eq(all(x.k.w, "SELECT DISTINCT status_at FROM ff_wire WHERE layer = 'house'"), [{ status_at: AT2 }], "advance: the move is stamped with the run's time");
  R.eq(all(x.k.w, "SELECT DISTINCT created_at FROM ff_wire WHERE layer = 'house'"), [{ created_at: 1000 }], "advance: the wire keeps its creation time");
  R.eq(x.hit("h-t01"), null, "advance: a quiet period survives the move when the clauses are the same");
  R.eq(x.hit("h-t06"), { state: "delivered", subject: "n:SYA101" }, "advance: a quiet period of other clauses does not, the wire is a new question");
  const s3 = addSessions(S2, 1);
  x.k.payloads.set("ff-metrics", houseMetrics({ sessionDate: s3, generatedAt: s3 + "T22:50:00.000Z" }));
  const next = await x.k.ev.nightly(x.k.w.env, { session: s3, at: AT2 + 86400000 });
  R.eq(next.status, "done", "advance: the next night runs");
  R.eq(all(x.k.w, "SELECT DISTINCT status_at FROM ff_wire WHERE layer = 'house'"), [{ status_at: AT2 }], "advance: a wire already on the version is not stamped again");
  R.eq(all(x.k.w, "SELECT COUNT(*) AS n FROM ff_wire_version WHERE wire_id LIKE 'h-%'")[0].n, 2 * HOUSE_WIRES.length, "advance: and no row is added");
}

function calibrationPure(M, R) {
  const E = M.evalMod;
  const wire = (id) => compileHouse(HOUSE_WIRES.find((e) => e.id === id));
  const t01 = wire("h-t01");
  const t06 = wire("h-t06");
  const t08 = wire("h-t08");
  const view = (wires, over = {}) => E.calibrationView(calPayload(wires, over), S2);
  R.eq(E.calibrationView(null, S2).status, "missing", "view: nothing stored is missing");
  R.eq(E.calibrationView({ v: 2, sessionDate: S2, registryVersion: REGISTRY_VERSION, wires: {} }, S2).status, "missing", "view: another payload version is missing");
  R.eq(E.calibrationView(calPayload({}, { sessionDate: "x" }), S2).status, "missing", "view: no session date is missing");
  R.eq(view({}, { registryVersion: 1 }).status, REGISTRY_VERSION === 1 ? "ok" : "registry", "view: another registry version is named");
  R.eq([view({}).status, view({}, { sessionDate: addSessions(S2, -5) }).status, view({}, { sessionDate: addSessions(S2, -6) }).status, view({}, { sessionDate: addSessions(S2, 1) }).status], ["ok", "ok", "stale", "stale"], "view: the session itself and five back stand, six back and tomorrow do not");
  R.eq(E.EVAL_LIMITS.calibrationMaxAge, 5, "view: five sessions");

  const snap = { symbols: NAMES, sectors: { names: ["Technology", "Energy", "Utilities"] } };
  R.eq([E.familySize(t01, snap), E.familySize(t08, snap), E.familySize(t08, { symbols: NAMES, sectors: null })], [NAMES.length, 3, 0], "size: names for a name wire, sectors for a sector wire");
  R.ok(Math.abs(E.nullPerNight(t01, 648) - expectedHitsPerNight(648, upper5(3), 0.05)) < 1e-12, "null: the registered expectation at the wire's own threshold tail");
  R.eq([E.nullPerNight(t06, 648), E.nullPerNight(t01, 0)], [null, null], "null: none for a fact wire or an empty family");

  const ok = E.calibrationFor(t01, view({ "h-t01@2": INSIDE }), 648);
  R.eq(ok, { budget: 0.277, placebo: 0.2188, placeboN: 480, reasons: {}, verdict: "inside" }, "for: a measured wire takes the payload's figures");
  R.eq(E.calibrationFor(t01, view({ "h-t01@2": OUTSIDE }), 648).verdict, "outside", "for: outside");
  const fact = E.calibrationFor(t06, view({ "h-t06@2": FACT }), 648);
  R.eq(fact, { budget: null, placebo: 0.0198, placeboN: 504, reasons: { budget: "fact_wire" }, verdict: null }, "for: a fact wire has a placebo and no verdict");
  const none = E.calibrationFor(t01, E.calibrationView(null, S2), 648);
  R.eq(none, { budget: weekly(648, 3), placebo: null, placeboN: null, reasons: { placebo: "no_calibration" }, verdict: null }, "for: with nothing stored the budget is still the registered one");
  R.eq(E.calibrationFor(t01, view({ "h-t01@2": NO_HISTORY }), 648).reasons, { placebo: "no_history" }, "for: no history");
  R.eq(E.calibrationFor(t01, view({ "h-t01@2": { ...INSIDE, status: "warming" } }), 648).reasons, { placebo: "few_nights" }, "for: few nights");
  R.eq(E.calibrationFor(t01, view({ "h-t01@2": "inside" }), 648).verdict, null, "for: an entry that is not an object is no entry");

  const rec = (firings, sessions, over = {}) => ({ wire_id: "h-t01", version: 2, firings, sessions, ...over });
  R.eq(E.holdFor(t01, { verdict: "inside" }, null, 648), null, "hold: inside delivers");
  R.eq(E.holdFor(t01, { verdict: "outside" }, rec(0, 100), 648), "calibration_outside", "hold: outside is held whatever the record");
  R.eq(E.holdFor(t01, { verdict: null }, null, 648), "calibration_warming", "hold: unmeasured with no record is warming");
  R.eq(E.holdFor(t01, { verdict: null }, rec(0, 19), 648), "calibration_warming", "hold: nineteen sessions");
  R.eq(E.holdFor(t01, { verdict: null }, rec(0, 20), 648), null, "hold: twenty quiet sessions deliver");
  R.eq(E.holdFor(t01, { verdict: null }, rec(0, 20, { version: 1 }), 648), "calibration_warming", "hold: another version's record");
  R.eq(E.holdFor(t01, { verdict: null }, rec(0, 20, { wire_id: "h-t05" }), 648), "calibration_warming", "hold: another wire's record");
  R.eq(E.holdFor(t01, { verdict: null }, rec(null, 20), 648), "calibration_warming", "hold: a record with no firings count");
  R.eq(E.holdFor(t01, { verdict: null }, rec(0, 20), 0), "calibration_warming", "hold: an empty family cannot be judged");
  const mu = 20 * expectedHitsPerNight(648, upper5(3), 0.05);
  const tail = (k) => {
    let term = Math.exp(-mu);
    let below = 0;
    for (let i = 0; i < k; i++) {
      below += term;
      term = (term * mu) / (i + 1);
    }
    return 1 - below;
  };
  for (let k = 0; k <= 12; k++) R.eq(E.holdFor(t01, { verdict: null }, rec(k, 20), 648), tail(k) < 0.001 ? "record_outside" : null, "hold: " + k + " firings in twenty sessions against the Poisson tail");
  R.eq(E.holdFor(t06, { verdict: null }, null, 648), null, "hold: a fact wire is never held by calibration");
  R.eq(E.holdFor({ ...t01, layer: "member" }, { verdict: "outside" }, null, 648), null, "hold: nor a member's wire");
  R.eq(E.HOLD_REASONS, ["calibration_outside", "record_outside", "calibration_warming"], "hold: the three reasons");

  const holds = new Map([["h-t01@2", "calibration_outside"], ["h-t05@2", "calibration_warming"]]);
  const set = (rows) => Object.fromEntries(E.compileHouseSet(rows, holds).map((w) => [w.id, w.switch]));
  R.eq([set([])["h-t01"], set([])["h-t05"], set([])["h-t06"]], ["hold", "hold", "on"], "set: a held wire compiles with a hold, the others on");
  R.eq(set([{ scope: "wire", target: "h-t01", state: "off" }])["h-t01"], "off", "set: off stays off");
  R.eq(set([{ scope: "wire", target: "h-t06", state: "hold" }])["h-t06"], "hold", "set: an operator's hold stays");
  R.eq(Object.values(Object.fromEntries(E.compileHouseSet([]).map((w) => [w.id, w.switch]))).every((v) => v === "on"), true, "set: with no holds every wire is on");
  R.eq(E.compileHouseSet([], new Map([["h-t01@1", "calibration_outside"]])).find((w) => w.id === "h-t01").switch, "on", "set: a hold on another version does not apply");

  const hc = E.houseCalibration({ payload: calPayload({ "h-t01@2": OUTSIDE, "h-t06@2": FACT }), session: S2, snapshot: snap, records: [{ wire_id: "h-t05", version: 2, firings: 0, sessions: 25 }] });
  R.eq(hc.status, "ok", "house: the payload's status");
  R.eq([...hc.holds.entries()].sort(), [["h-t01@2", "calibration_outside"], ["h-t04@2", "calibration_warming"], ["h-t08@2", "calibration_warming"]], "house: the holds, by wire and version");
  R.eq(Object.keys(hc.calibration), HOUSE_WIRES.map((e) => e.id + "@" + e.version), "house: a calibration entry for every house wire");
  R.eq(hc.calibration["h-t01@2"].delivery, "calibration_outside", "house: the reason travels to the record");
  R.eq(hc.calibration["h-t05@2"].delivery, null, "house: a wire that delivers has none");
}

export async function battery(M, R, only = null) {
  const pick = (n) => !only || only.includes(n);
  if (pick("pure")) await pure(M, R);
  if (pick("calibration")) {
    calibrationPure(M, R);
    await calibration(M, R);
    await advance(M, R);
  }
  if (pick("records")) await records(M, R);
  if (pick("confirms")) await confirms(M, R);
  if (pick("bounded")) await bounded(M, R);
  if (pick("telemetry")) await telemetry(M, R);
  if (pick("prune")) await prune(M, R);
  if (pick("basic")) await basic(M, R);
  if (pick("modes")) await modes(M, R);
  if (pick("sources")) await sources(M, R);
  if (pick("caps")) await capsAndCounts(M, R);
  if (pick("windows")) await windows(M, R);
  if (pick("house")) await houseNight(M, R);
  if (pick("gap")) await gap(M, R);
  if (pick("live")) await live(M, R);
}
