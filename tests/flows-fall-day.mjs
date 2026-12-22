import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-fall-day.js";
import * as STORE from "../server/fall-day.js";
import * as TOOLS from "../shared/flows-ask-tools.js";
import * as ASKS from "../server/ask-tools.js";
import * as REAL from "../shared/flows-fall.js";
import * as HUB from "../shared/flows-rt-hub.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { compactDp, formatScaled } from "../shared/flows-display-round.js";
import { clock } from "../shared/flows-time.js";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { FIXTURE_ROSTER } from "./lib/fixture-roster.mjs";
import { createFakeVendor, fetchFor, createFakeVendorSocket, createVirtualTimers } from "./rt-fixtures.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const DAY = "2026-12-04";
const CLOSE = Date.parse("2026-12-04T21:00:00Z");
const MIN = 60000;
const money = (cents) => formatScaled(cents / 100, compactDp, "$");

const CL = (o) => ({ t: "SYX101", r: "c", e: "2026-12-18", s: 80, ss: CLOSE - 120 * MIN, pc: 5000000, n: 3, top: 91, ct: 1200, ks: 2, sw: 1,
  first: CLOSE - 150 * MIN, last: CLOSE - 100 * MIN, nb: 0, na: null, ...o });
const NOTE = (ck, o) => ({ ck, by: "model", text: "Three call prints on two strikes, one of them a sweep.", at: CLOSE - 110 * MIN, k: 3, ...o });

function body(o = {}) {
  return {
    v: 1, session: DAY, rule: "fall-v1", whole: true,
    funnel: { pass: 410, small: 9000, "not-bought": 12000, "Bad Key": 3, neg: -2, frac: 1.5 },
    levels: { watch: { n: 300, pc: 900000000 }, flag: { n: 40, pc: 400000000 }, strong: { n: 9, pc: 150000000 } },
    alerts: [
      CL({ ck: "SYX101|c|2026-12-18", pc: 60000000 }),
      CL({ ck: "SYX202|p|2026-12-11", t: "SYX202", r: "p", e: "2026-12-11", s: 91, pc: 7500000, n: 1, ks: 1, sw: 0, top: null, bk: -5, fd: 5, fdw: "2026-12-31/2026-10-01", ox: -3, oxp: 10, pk: 2, pf: 3, pn: ["SYA101", "SYB202", "SYC303"] }),
      CL({ ck: "SYX303|c|2027-01-15", t: "SYX303", e: "2027-01-15", s: 91, pc: 41000000, n: 5, ks: 3, sw: 2, top: 84, bk: 142.5, z: 2.36, ivg: 12.34, ivp: 92, ssp: 123.45, ssm: 601.2, nb: null, nau: 1, fd: 1, fdw: "2026-12-15", ox: 2, oxp: 3400000, oxf: 1, pk: 4, pf: 2, pn: ["SYA202", "SYB303"] }),
      CL({ ck: "SYX404|c|2026-12-18", t: "SYX404", s: 80, pc: 5000000, fd: 2, fdw: "2026-10-01/2026-12-31", na: { ts: CLOSE - 90 * MIN, min: 60, h: "A headline" } }),
      CL({ ck: "SYX101|c|2026-12-18", s: 99, pc: 1 }),
      CL({ ck: "bad-r", t: "SYX505", r: "x" }),
      CL({ ck: "bad-n", t: "SYX606", n: 0 }),
      CL({ ck: "bad-e", t: "SYX707", e: "2026-02-30" }),
      CL({ ck: "bad-ss", t: "SYX808", ss: null }),
      CL({ ck: "bad-pc", t: "SYX909", pc: 0 }),
      null,
    ],
    notes: [
      NOTE("SYX101|c|2026-12-18"),
      NOTE("SYX303|c|2027-01-15", { by: "rule", text: "Five call prints on three strikes scored strong." }),
      NOTE("SYX202|p|2026-12-11", { by: "someone", text: "Not a note." }),
      NOTE("SYX404|c|2026-12-18", { text: "" }),
      NOTE("SYXOTHER|c|2026-12-18"),
      { by: "model", text: "No cluster key." },
    ],
    ...o,
  };
}

function leafBattery(M) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const run = (name, f) => { try { f(); } catch (e) { bad.push(name + " threw: " + e.message); } };
  run("gates", () => {
    const full = M.fallDayGates('{"small":3,"pass":1,"fund":-2}', '{"strong":{"n":1,"pc":5},"flag":{"n":1.5,"pc":2}}');
    want(JSON.stringify(full) === JSON.stringify({ funnel: { small: 3, pass: 1 }, levels: { watch: null, flag: null, strong: { n: 1, pc: 5 } } }), "GATES: a kept session's gates read back from their text, only whole counts (" + JSON.stringify(full) + ")");
    for (const [f, l] of [[null, null], ["{}", "{}"], ["{broken", "[]"], ['{"small":"3"}', '{"strong":null}']]) {
      const none = M.fallDayGates(f, l);
      want(none.funnel === null && none.levels === null, "gates that were not kept are null, never empty or zero (" + JSON.stringify([f, l, none]) + ")");
    }
  });
  run("due", () => {
    want(M.fallDayDue(CLOSE + 5 * MIN - 1) === null, "DUE: not before five minutes after the close");
    want(M.fallDayDue(CLOSE + 5 * MIN) === DAY, "due from five minutes after the close");
    want(M.fallDayDue(CLOSE + 6 * 60 * MIN - 1) === DAY, "and up to six hours after it");
    want(M.fallDayDue(CLOSE + 6 * 60 * MIN) === null, "and not after");
    want(M.fallDayDue(CLOSE - 60 * MIN) === null, "not in the session");
    want(M.fallDayDue(Date.parse("2026-12-05T22:00:00Z")) === null, "not on a Saturday");
    want(M.fallDayDue(Date.parse("2026-12-25T21:30:00Z")) === null, "not on a holiday");
    want(M.fallDayDue(Date.parse("2026-11-26T21:30:00Z")) === null, "not on Thanksgiving");
    const early = Date.parse("2026-11-27T18:00:00Z");
    want(M.fallDayDue(early + 5 * MIN) === "2026-11-27", "an early close is due five minutes after its own close");
    want(M.fallDayDue(early + 4 * MIN) === null, "and not before");
    want(M.fallDayDue(NaN) === null && M.fallDayDue("2026-12-04T22:00:00Z") === null, "a non-number is never due");
  });
  run("doc", () => {
    const at = CLOSE + 30 * MIN;
    const doc = M.fallDayDoc(body(), DAY, at);
    want(doc && doc.v === 1 && doc.session === DAY && doc.rule === "fall-v1" && doc.whole === true, "DOC: the session, rule and whole flag");
    want(doc && doc.writtenAt === new Date(at).toISOString(), "written at the tick's own instant");
    const ids = doc ? doc.clusters.map((c) => c.id) : [];
    want(JSON.stringify(ids) === JSON.stringify(["SYX303|c|2027-01-15", "SYX202|p|2026-12-11", "SYX101|c|2026-12-18", "SYX404|c|2026-12-18"]), "valid clusters once each, by score, then premium, then id (" + ids.join(",") + ")");
    const by = doc ? Object.fromEntries(doc.clusters.map((c) => [c.id, c])) : {};
    want(by["SYX101|c|2026-12-18"] && by["SYX101|c|2026-12-18"].s === 80 && by["SYX101|c|2026-12-18"].pc === 60000000, "the first of two rows for one cluster is kept");
    want(by["SYX101|c|2026-12-18"] && by["SYX101|c|2026-12-18"].note && by["SYX101|c|2026-12-18"].note.by === "model", "a model note is joined to its cluster");
    want(by["SYX303|c|2027-01-15"] && by["SYX303|c|2027-01-15"].note && by["SYX303|c|2027-01-15"].note.by === "rule", "and the rule's");
    want(by["SYX202|p|2026-12-11"] && by["SYX202|p|2026-12-11"].note === null, "a note by anyone else is dropped");
    want(by["SYX404|c|2026-12-18"] && by["SYX404|c|2026-12-18"].note === null, "and an empty one");
    want(by["SYX202|p|2026-12-11"] && by["SYX202|p|2026-12-11"].top === null, "an absent top strike stays absent, never zero");
    want(by["SYX303|c|2027-01-15"] && by["SYX303|c|2027-01-15"].ss === CLOSE - 120 * MIN, "the time each turned strong is kept");
    const n3 = by["SYX303|c|2027-01-15"], n1 = by["SYX101|c|2026-12-18"];
    want(n3 && n3.z === 2.36 && n3.ivg === 12.34 && n3.ivp === 92, "and the best print's distance, volatility gap and the name's percentile (" + JSON.stringify(n3 && [n3.z, n3.ivg, n3.ivp]) + ")");
    want(n1 && n1.z === null && n1.ivg === null && n1.ivp === null && n1.ssp === null && n1.ssm === null, "a cluster with no norms keeps none, never zeros");
    want(n3 && n3.ssp === 123.45, "and the stock's price when it turned strong, from which its outcome can be measured (" + (n3 && n3.ssp) + ")");
    want(n3 && n3.ssm === 601.2, "and the market fund's at that moment, from which the market's own move can be taken out (" + (n3 && n3.ssm) + ")");
    const n4 = by["SYX404|c|2026-12-18"], n2 = by["SYX202|p|2026-12-11"];
    want(n3 && n3.fd === 1 && n3.fdw === "2026-12-15" && n4 && n4.fd === 2 && n4.fdw === "2026-10-01/2026-12-31", "and whether the FDA calendar dated a catalyst inside the option's life, or a window overlapping it, with its day or window (" + JSON.stringify(n3 && [n3.fd, n3.fdw, n4 && n4.fd, n4 && n4.fdw]) + ")");
    want(n1 && n1.fd === null && n1.fdw === null && n2 && n2.fd === null && n2.fdw === null, "a cluster with no state keeps none, and a code outside the three or a reversed window is dropped (" + JSON.stringify(n2 && [n2.fd, n2.fdw]) + ")");
    const n3n = by["SYX303|c|2027-01-15"], n4n = by["SYX404|c|2026-12-18"];
    want(n4n && n4n.na === 60 && n4n.nat === CLOSE - 90 * MIN, "the first headline after a cluster is kept with its minutes and its time, so a later read can tell it came after the cluster turned strong (" + JSON.stringify(n4n && [n4n.na, n4n.nat]) + ")");
    want(n3n && n3n.na === null && n3n.nat === null, "and a cluster whose stretch after was not heard keeps neither");
    want(n3 && n3.nb === null && n3.na === null && n3.nau === 1 && n1 && n1.nb === 0 && n1.nau === 0, "a stretch of headlines the hub did not hear stays unknown in the kept session, never a count of zero (" + JSON.stringify(n3 && [n3.nb, n3.na, n3.nau]) + ")");
    want(doc && JSON.stringify(doc.funnel) === JSON.stringify({ pass: 410, small: 9000, "not-bought": 12000 }), "the funnel keeps whole counts under its own keys (" + JSON.stringify(doc && doc.funnel) + ")");
    want(doc && doc.levels.strong.n === 9 && doc.levels.flag.pc === 400000000, "and the levels");
    want(doc && doc.n === 4 && doc.cut === 0, "n and cut");
    want(M.fallDayDoc(body({ session: "2026-12-03" }), DAY, at) === null, "another session's book is not kept as this one");
    want(M.fallDayDoc(body({ alerts: null }), DAY, at) === null, "nor a body with no cluster list");
    want(M.fallDayDoc(body(), DAY, NaN) === null, "nor one with no instant");
    const many = M.fallDayDoc(body({ alerts: Array.from({ length: 405 }, (_, i) => CL({ ck: "SYZ" + i, t: "SYZ" + i, s: 70 + (i % 30) })) }), DAY, at);
    want(many && many.n === 400 && many.cut === 5, "at most four hundred clusters, the rest counted as cut");
    want(many && many.clusters.every((c, i, a) => i === 0 || a[i - 1].s >= c.s), "the cut takes the weakest");
  });
  run("fit", () => {
    const long = "x".repeat(700);
    const doc = M.fallDayDoc(body({ alerts: Array.from({ length: 400 }, (_, i) => CL({ ck: "SYQ" + i, t: "SYQ" + i, s: 70 + (i % 30) })),
      notes: Array.from({ length: 400 }, (_, i) => NOTE("SYQ" + i, { text: long })) }), DAY, CLOSE + MIN * 30);
    const fit = M.fallDayFit(doc);
    const size = (d) => Buffer.byteLength(JSON.stringify(d));
    want(size(doc) > M.FALL_DAY.capBytes, "FIT: the test document is over the cap");
    want(fit && size(fit) <= M.FALL_DAY.capBytes, "the fitted one is under it");
    want(fit && fit.n < doc.n && fit.cut === doc.cut + (doc.n - fit.n) && fit.n === fit.clusters.length, "with the shed clusters counted");
    const one = fit ? { ...doc, n: fit.n + 1, cut: doc.cut + doc.n - fit.n - 1, clusters: doc.clusters.slice(0, fit.n + 1) } : null;
    want(one && size(one) > M.FALL_DAY.capBytes, "and as many as fit");
    const small = M.fallDayDoc(body(), DAY, CLOSE + 30 * MIN);
    want(M.fallDayFit(small) === small, "a document under the cap is kept whole");
    want(M.fallDayText(doc) === null && typeof M.fallDayText(small) === "string", "TEXT: over the cap is refused");
  });
  run("read", () => {
    const doc = M.fallDayDoc(body(), DAY, CLOSE + 30 * MIN);
    const text = JSON.stringify(doc);
    want(JSON.stringify(M.readFallDay(text, DAY)) === text, "READ: a stored document reads back as written");
    want(M.readFallDay(text, "2026-12-03") === null, "under its own session only");
    want(M.readFallDay(JSON.stringify({ ...doc, v: 2 }), DAY) === null, "of its own version");
    want(M.readFallDay("{not json", DAY) === null && M.readFallDay(JSON.stringify({ ...doc, clusters: null }), DAY) === null, "and never from a broken one");
    const rows = M.fallDayRows(doc);
    want(rows.length === 4 && rows.every((r) => r.session === DAY), "ROWS: each kept cluster as a row of its session");
    const r = rows.find((x) => x.id === "SYX303|c|2027-01-15");
    want(r && r.ts === CLOSE - 120 * MIN && r.first === CLOSE - 150 * MIN, "turned strong at its own time");
    want(r && r.note && r.note.by === "rule" && r.note.k === null, "with its note");
    want(r && r.z === 2.36 && r.ivg === 12.34 && r.ivp === 92 && r.ssp === 123.45 && r.ssm === 601.2, "and its norms, its price and the market's when strong, for the Ask box's lookup");
    const r4 = rows.find((x) => x.id === "SYX404|c|2026-12-18"), r3 = rows.find((x) => x.id === "SYX303|c|2027-01-15"), r1 = rows.find((x) => x.id === "SYX101|c|2026-12-18");
    want(r4 && r4.na && r4.na.min === 60 && r4.na.ts === CLOSE - 90 * MIN && r4.nb === 0 && r4.nau === 0 && r3 && r3.na === null && r3.nb === null && r3.nau === 1 && r1 && r1.na === null && r1.nau === 0, "and the session's rows carry the headlines before and after for the Ask box's lookup (" + JSON.stringify(r4 && [r4.na, r4.nb, r4.nau]) + ")");
    want(r && r.fd === 1 && r.fdw === "2026-12-15" && r4 && r4.fd === 2 && r4.fdw === "2026-10-01/2026-12-31", "and its FDA state, for the Ask box's lookup (" + JSON.stringify(r && [r.fd, r.fdw]) + ")");
    const r2 = rows.find((x) => x.id === "SYX202|p|2026-12-11");
    want(r && r.ox === 2 && r.oxp === 3400000 && r.oxf === 1 && r2 && r2.ox === null && r2.oxp === null && r2.oxf === 0 && r4 && r4.ox === null, "and the other expiries of its name and side with their premium and floor mark, a forged or missing count kept as none (" + JSON.stringify(r && [r.ox, r.oxp, r.oxf]) + ")");
    const d3 = doc.clusters.find((c) => c.id === "SYX303|c|2027-01-15"), d2 = doc.clusters.find((c) => c.id === "SYX202|p|2026-12-11");
    want(d3 && d3.bk === 142.5 && d3.top === 84 && d2 && d2.bk === null && r && r.bk === 142.5 && r.top === 84 && r2 && r2.bk === null && r4 && r4.bk === null, "and the best print's strike beside that print's score, a forged or missing strike kept as none (" + JSON.stringify([d3 && d3.bk, d2 && d2.bk, r && r.bk, r2 && r2.bk]) + ")");
    want(d3 && d3.pk === 4 && d3.pf === 2 && JSON.stringify(d3.pn) === JSON.stringify(["SYA202", "SYB303"]) && d2 && d2.pk === null && d2.pf === null && d2.pn.length === 0 && r && r.pk === 4 && r.pf === 2 && JSON.stringify(r.pn) === JSON.stringify(["SYA202", "SYB303"]) && r2 && r2.pk === null && r4 && r4.pk === null && r4.pn.length === 0, "and how many of its partners beyond the market were flagged on its side, and which, a forged or missing count kept as none (" + JSON.stringify([d3 && d3.pk, d3 && d3.pf, d2 && d2.pk, r && r.pf]) + ")");
    want(M.fallDayRows(null).length === 0 && M.fallDayRows({ session: "x", clusters: [] }).length === 0, "nothing from nothing");
  });
  return bad;
}

deep(leafBattery(LEAF), [], "THE LEAF: due window, document, fit, text, read back and rows");

function d1() {
  const f = fakeD1();
  return f;
}

const hubOf = (b) => async () => b;

async function storeBattery(S) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const at = CLOSE + 30 * MIN;
  const on = (f, o = {}) => ({ DB: f.D1, FLOWS_FALL: "owner", ...o });
  try {
    {
      const f = d1();
      const n0 = f.trips.length;
      const off = await S.fallDayTick(on(f, { FLOWS_FALL: "off" }), at, { hub: hubOf(body()) });
      want(off.skipped === "off" && f.trips.length === n0, "TICK: off reads nothing");
      const early = await S.fallDayTick(on(f), CLOSE + MIN, { hub: hubOf(body()) });
      want(early.skipped === "not-due" && f.trips.length === n0, "not due reads nothing");
      const none = await S.fallDayTick(on(f), at, { hub: async () => null });
      want(none.skipped === "no-hub" && none.session === DAY, "no hub: nothing written");
      const other = await S.fallDayTick(on(f), at, { hub: hubOf(body({ session: "2026-12-03" })) });
      want(other.skipped === "no-book", "another session's book: nothing written");
      want(f.db.prepare("SELECT count(*) AS n FROM flows_fall_day").get().n === 0, "and no row");
      const wrote = await S.fallDayTick(on(f), at, { hub: hubOf(body()) });
      want(wrote.wrote === true && wrote.n === 4 && wrote.session === DAY, "a due tick with the book writes the session (" + JSON.stringify(wrote) + ")");
      const row = f.db.prepare("SELECT session, written_at, n, payload FROM flows_fall_day WHERE session = ?").get(DAY);
      want(row && row.written_at === at && row.n === 4, "its row: session, instant and count");
      const doc = row ? JSON.parse(row.payload) : null;
      want(doc && doc.clusters.length === 4 && doc.clusters[0].id === "SYX303|c|2027-01-15", "and the document");
      const held = await S.fallDayTick(on(f), at + 30 * MIN, { hub: hubOf(body({ alerts: [CL({ ck: "SYXNEW|c|2026-12-18", t: "SYXNEW" })] })) });
      want(held.skipped === "held", "a later tick finds the session held");
      const again = f.db.prepare("SELECT payload FROM flows_fall_day WHERE session = ?").get(DAY);
      want(again && again.payload === row.payload, "and never rewrites it");
    }
    {
      const f = d1();
      for (let i = 0; i < 35; i++) {
        const day = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
        f.db.prepare("INSERT INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)").run(day, Date.UTC(2026, 9, 1 + i, 21, 30), i, i === 33 ? "{broken" : i === 32 ? JSON.stringify({ v: 1, session: day, clusters: [] }) : JSON.stringify({ v: 1, session: day, clusters: [], funnel: { small: 900 + i, pass: 40, "Not a gate": 7, fund: -1 }, levels: { watch: { n: 30, pc: 5000 }, flag: { n: 8, pc: 700 }, strong: { n: 2, pc: 300 } } }));
      }
      const days = await S.readFallDays({ DB: f.D1 }, { limit: 999 });
      want(days.length === 30, "LIST: at most thirty sessions (" + days.length + ")");
      want(days[0].session === "2026-11-04" && days[29].session === "2026-10-06", "newest first (" + (days[0] && days[0].session) + ")");
      want(days[0].n === 34 && days[0].writtenAt === new Date(Date.UTC(2026, 9, 35, 21, 30)).toISOString(), "with the count and the write time");
      want(JSON.stringify(days[0].funnel) === JSON.stringify({ small: 934, pass: 40 }) && JSON.stringify(days[0].levels) === JSON.stringify({ watch: { n: 30, pc: 5000 }, flag: { n: 8, pc: 700 }, strong: { n: 2, pc: 300 } }), "GATES: each session of the list carries its funnel and its levels, a key that is no gate and a negative count left out (" + JSON.stringify(days[0].funnel) + ")");
      want(days[1].session === "2026-11-03" && days[1].funnel === null && days[1].levels === null, "a session whose document cannot be read is still listed, its gates null");
      want(days[2].funnel === null && days[2].levels === null, "and one kept without gates has null gates, never zeros (" + JSON.stringify(days[2]) + ")");
      const last = await S.readFallDayLast({ DB: f.D1 });
      want(last && last.session === "2026-11-04", "LAST: the newest kept session");
      const doc = await S.readFallDayDoc({ DB: f.D1 }, "2026-10-05");
      want(doc && doc.status === "ok" && doc.session === "2026-10-05", "DAY: a kept session");
      const absent = await S.readFallDayDoc({ DB: f.D1 }, "2026-12-01");
      want(absent && absent.status === "absent" && absent.why === "not-kept", "a session not kept is absent, with its reason");
      f.db.prepare("INSERT INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)").run("2026-12-02", 1, 0, "{broken");
      const broken = await S.readFallDayDoc({ DB: f.D1 }, "2026-12-02");
      want(broken && broken.status === "unavailable" && broken.why === "unreadable", "an unreadable row is unavailable, never empty");
    }
    {
      const asked = [];
      const ns = (answer) => ({ idFromName: (n) => n, get: () => ({ fetch: async (req) => { asked.push(req.url); return answer(); } }) });
      want(await S.hubFallDay({ FLOWS_RT_MODE: "on" }) === null, "HUB: no binding, no body");
      want(await S.hubFallDay({ FLOWS_RT_MODE: "off", PULSE: ns(() => new Response(JSON.stringify(body()))) }) === null, "the rail off, no body");
      const got = await S.hubFallDay({ FLOWS_RT_MODE: "on", PULSE: ns(() => new Response(JSON.stringify(body()))) });
      want(got && got.session === DAY && asked.at(-1) === "https://pulse.internal/fallday", "the hub's whole-session route is asked (" + asked.at(-1) + ")");
      want(await S.hubFallDay({ FLOWS_RT_MODE: "on", PULSE: ns(() => new Response("[]")) }) === null, "a list is not a body");
      want(await S.hubFallDay({ FLOWS_RT_MODE: "on", PULSE: ns(() => new Response("{}", { status: 503 })) }) === null, "a refusal is no body");
      const t0 = Date.now();
      let guard = null;
      const hung = await Promise.race([S.hubFallDay({ FLOWS_RT_MODE: "on", PULSE: ns(() => new Promise(() => {})) }, { timeoutMs: 60 }),
        new Promise((r) => { guard = setTimeout(() => r("hung"), 2000); })]);
      clearTimeout(guard);
      want(hung === null && Date.now() - t0 < 2000, "a hub that does not answer is given up");
    }
  } catch (e) {
    bad.push("threw " + e.message);
  }
  return bad;
}

deep(await storeBattery(STORE), [], "THE STORE: the tick's gates, one write a session, the list, the day, the newest and the hub read");

{
  const f = d1();
  const kept = LEAF.fallDayDoc(body(), DAY, CLOSE + 30 * MIN);
  f.db.prepare("INSERT INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)").run(DAY, CLOSE + 30 * MIN, kept.n, JSON.stringify(kept));
  const env = { DB: f.D1 };
  const past = await ASKS.fallRows(env, { open: true });
  ok(past.status === "ok" && past.kept === true && past.session === DAY && past.rows.length === 4, "ASK: with the hub unread the lookup reads the newest kept session");
  const said = TOOLS.waterfallFacts(past, {});
  const total = kept.clusters.reduce((n, c) => n + c.pc, 0);
  eq(said.facts[0].say, "4 clusters of prints scored strong in the session of " + DAY + ", " + money(total) + " of premium in them.", "and says it as a closed session, never so far");
  ok(said.facts.some((x) => x.say.startsWith("SYX303 calls expiring 2027-01-15: a strong cluster of 5 prints on 3 strikes") && x.say.includes("strong from " + clock(CLOSE - 120 * MIN))), "each cluster from its kept figures");
  ok(said.facts.some((x) => x.id === "tool:waterfall/note/SYX101|c|2026-12-18" && x.say.includes("Three call prints")), "with the Neuron's note");
  const named = await ASKS.fallRows(env, { open: true, day: DAY });
  ok(named.status === "ok" && named.kept === true, "a question naming the kept session reads it");
  const absent = await ASKS.fallRows(env, { open: true, day: "2026-12-01" });
  deep(absent, { status: "absent", session: "2026-12-01" }, "a named session not kept is absent");
  eq(TOOLS.waterfallFacts(absent, {}).silence, "The Waterfall kept no record of the session of 2026-12-01.", "and said so");
  deep(await ASKS.fallRows(env, { open: false }), { status: "closed" }, "closed to a member");
  const live = { idFromName: (n) => n, get: () => ({ fetch: async () => new Response(JSON.stringify([{ k: "wn", meta: { session: "2026-12-07" }, rows: [] }])) }) };
  const now = await ASKS.fallRows({ DB: f.D1, PULSE: live, FLOWS_RT_MODE: "on" }, { open: true });
  ok(now.status === "ok" && now.kept !== true && now.session === "2026-12-07", "a readable hub is preferred to the archive, even with no strong cluster yet");
  eq(TOOLS.waterfallFacts(now, {}).facts[0].say, "No cluster of prints has scored strong in the session of 2026-12-07 so far.", "and is said as the session so far");
  eq(TOOLS.askedSession("what was strong on 2026-12-04?"), "2026-12-04", "ASKED: a date in the question names the session");
  eq(TOOLS.askedSession("on 2026-02-30"), null, "an impossible date names none");
  eq(TOOLS.askedSession("today"), null, "and no date names none");
}

{
  const book = REAL.createFallBook();
  const T0 = easternInstant("2026-09-30", 10 * 60);
  book.open("2026-09-30", T0);
  const strong = (i) => ({
    id: "s-" + i, underlying_symbol: "SYB" + (100 + i), executed_at: T0 + i * 1000, nbbo_bid: "0.07", nbbo_ask: "0.08", size: 5000, price: "0.08",
    option_symbol: "SYB" + (100 + i) + "261009C00060000", created_at: T0 + i * 1000 + 40, report_flags: ["intermarket_sweep"], tags: ["ask_side", "bullish"],
    expiry: "2026-10-09", option_type: "call", open_interest: 100, strike: "60.0000000000", premium: "40000.00", volume: 6000,
    underlying_price: "50.00", implied_volatility: "0.60", delta: "0.20", theta: "-0.05", gamma: "0.03", vega: "0.02", rho: "0.001",
  });
  let passed = 0;
  for (let i = 0; i < 75; i++) if (book.add(strong(i)).bucket === "pass") passed++;
  eq(passed, 75, "BOOK: seventy-five prints of the strong shape pass every gate");
  const all = book.alertRows(REAL.FALL_LIMITS.clustersMax);
  const sent = book.meta().alerts;
  ok(all.length === 75 && all.every((c) => Number.isFinite(c.ss)), "the book holds all seventy-five strong clusters (" + all.length + ")");
  eq(sent.length, REAL.FALL_LIMITS.alertsSent, "while the frame a page reads carries the newest sixty");
  const doc = LEAF.fallDayDoc({ v: 1, session: "2026-09-30", rule: "fall-v1", whole: true, funnel: book.meta().funnel, levels: book.meta().levels, alerts: all, notes: [] }, "2026-09-30", T0 + 7 * 3600e3);
  eq(doc.n, 75, "so the archive of a whole book keeps every strong cluster");
}

{
  const DAYH = "2026-09-30";
  const T0 = easternInstant(DAYH, 10 * 60);
  const state = { t: T0 };
  const vendor = createFakeVendor({ session: DAYH, clock: () => state.t });
  const fake = createFakeVendorSocket({ clock: () => state.t });
  const timers = createVirtualTimers(() => state.t);
  const open = [];
  const hub = HUB.createHub({
    env: { FLOWS_RT_MODE: "on", FLOWS_RT_AUDIENCE: "owner", FLOWS_RT_UPSTREAM: "socket", UW_API_KEY: "sock-key-fall-day-1234", UW_BASE: "http://uw.test", FLOWS_FALL: "on", FLOWS_FALL_WATCH: "always" },
    now: () => state.t, fetchImpl: fetchFor(vendor), connect: fake.connect, timers, random: () => 0.5, log: () => {},
    host: { sockets: () => open.filter((s) => s.readyState === 1), wake() {} },
    loadRoster: async () => ({ clock: null, boards: { long: { rows: [] }, short: { rows: [] }, watch: { rows: [] } }, focus: null }), loadFallContext: async () => null,
  });
  const ws = { readyState: 1, att: null, sent: [], exp: Date.now() + 3600e3, send(text) { ws.sent.push(JSON.parse(text)); }, close() { ws.readyState = 3; },
    serializeAttachment(a) { ws.att = JSON.parse(JSON.stringify(a)); }, deserializeAttachment() { return ws.att; } };
  open.push(ws);
  hub.admit(ws, { u: "anilkaya", exp: ws.exp, uep: null, topics: ["wf"], f: null });
  const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const run = async (seconds) => { for (let i = 0; i < seconds * 4; i++) { await hub.tick(); await settle(); state.t += 250; timers.fire(state.t); await settle(); } };
  await run(3);
  const empty = await hub.fallDay();
  ok(empty.session === null || Array.isArray(empty.alerts), "HUB: a book with nothing yet answers without throwing");
  for (let i = 0; i < 70; i++) {
    fake.push("option_trades", { id: "h-" + i, underlying_symbol: "SYC" + (100 + i), executed_at: state.t - 200, nbbo_bid: "0.07", nbbo_ask: "0.08", size: 5000, price: "0.08",
      option_symbol: "SYC" + (100 + i) + "261009C00060000", created_at: state.t - 160, report_flags: ["intermarket_sweep"], tags: ["ask_side", "bullish"],
      expiry: "2026-10-09", option_type: "call", open_interest: 100, strike: "60.0000000000", premium: "40000.00", volume: 6000,
      underlying_price: "50.00", implied_volatility: "0.60", delta: "0.20", theta: "-0.05", gamma: "0.03", vega: "0.02", rho: "0.001" });
  }
  await run(4);
  const day = await hub.fallDay();
  ok(day.session === DAYH && day.whole === true, "the hub's session route answers the book's own session, whole (" + JSON.stringify({ s: day.session, w: day.whole }) + ")");
  eq(day.alerts.length, 70, "with every strong cluster, past the sixty a page is sent");
  ok(day.funnel && day.funnel.pass === 70 && day.levels && day.levels.strong && day.levels.strong.n >= 70, "and the session's funnel and levels");
  const doc = LEAF.fallDayDoc(day, DAYH, state.t);
  eq(doc && doc.n, 70, "which the archive keeps whole");
}

const PLANTS = [
  ["the list's gates left off", "server/fall-day.js", [[", ...fallDayGates(r.funnel, r.levels) }", " }"]]],
  ["an unreadable document breaks the list", "server/fall-day.js", [["CASE WHEN json_valid(payload) THEN json_extract(payload, '$.funnel') END AS funnel", "json_extract(payload, '$.funnel') AS funnel"]]],
  ["the levels read from the funnel", "server/fall-day.js", [["json_extract(payload, '$.levels')", "json_extract(payload, '$.funnel')"]]],
  ["gates that were not kept read as empty", "shared/flows-fall-day.js", [["Object.keys(g.funnel).length ? g.funnel : null", "g.funnel"]]],
  ["due at the close", "shared/flows-fall-day.js", [["at >= close + FALL_DAY.dueAfterMs", "at >= close"]]],
  ["due on a holiday", "shared/flows-fall-day.js", [["!isTradingDay(day, clock)", "false"]]],
  ["a window that never ends", "shared/flows-fall-day.js", [[" && at < close + FALL_DAY.windowMs", ""]]],
  ["premium before score", "shared/flows-fall-day.js", [["clusters.sort((a, b) => (b.s - a.s) || (b.pc - a.pc)", "clusters.sort((a, b) => (b.pc - a.pc) || (b.s - a.s)"]]],
  ["another session's book kept", "shared/flows-fall-day.js", [["|| src.session !== session ", ""]]],
  ["the last duplicate wins", "shared/flows-fall-day.js", [["if (!row || seen.has(row.id)) continue;", "if (!row) continue; if (seen.has(row.id)) { clusters.splice(clusters.findIndex((x) => x.id === row.id), 1); }"]]],
  ["a note from anyone", "shared/flows-fall-day.js", [["if (n.by !== \"model\" && n.by !== \"rule\") return null;", ""]]],
  ["the cut not counted", "shared/flows-fall-day.js", [["cut: clusters.length - kept.length,", "cut: 0,"]]],
  ["the cap ignored", "shared/flows-fall-day.js", [["return bytesOf(text) <= FALL_DAY.capBytes ? text : null;", "return text;"]]],
  ["a fit that sheds everything", "shared/flows-fall-day.js", [["if (bytesOf(JSON.stringify(at(mid))) <= FALL_DAY.capBytes) lo = mid;", "if (false) lo = mid;"]]],
  ["any version read", "shared/flows-fall-day.js", [["doc.v !== FALL_DAY.v || ", ""]]],
  ["strong from the first print", "shared/flows-fall-day.js", [["id: c.id, ts: c.ss,", "id: c.id, ts: c.first,"]]],
  ["an unheard stretch after kept as heard", "shared/flows-fall-day.js", [[" nat: c.na && finite(c.na.min) && finite(c.na.ts) ? c.na.ts : null, nau: c.nau === 1 ? 1 : 0,", " nat: c.na && finite(c.na.min) && finite(c.na.ts) ? c.na.ts : null, nau: 0,"]]],
  ["the market's level when strong dropped from the kept session", "shared/flows-fall-day.js", [["    ssm: finite(c.ssm) && c.ssm > 0 ? c.ssm : null,\n    ssp:", "    ssm: null,\n    ssp:"]]],
  ["the FDA state dropped from the kept session", "shared/flows-fall-day.js", [["    fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,\n    ssm:", "    fd: null, fdw: null,\n    ssm:"]]],
  ["a forged FDA window kept in the session", "shared/flows-fall-day.js", [["fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,\n    ssm:", "fdw: c.fdw,\n    ssm:"], ["    fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: c.fdw,", "    fd: c.fd, fdw: c.fdw,"]]],
  ["the FDA state dropped from the session's rows", "shared/flows-fall-day.js", [["      fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,\n      nb:", "      fd: null, fdw: null,\n      nb:"]]],
  ["the headline's time dropped from the kept session", "shared/flows-fall-day.js", [[" nat: c.na && finite(c.na.min) && finite(c.na.ts) ? c.na.ts : null,", " nat: null,"]]],
  ["the headlines dropped from the session's rows", "shared/flows-fall-day.js", [["na: Number.isSafeInteger(c.na) && c.na >= 0 ? { min: c.na, ts: finite(c.nat) ? c.nat : null } : null, nau: c.nau === 1 ? 1 : 0,\n      ssp:", "na: null, nau: 0,\n      ssp:"]]],
  ["the price when strong dropped from the kept session", "shared/flows-fall-day.js", [["    ssp: finite(c.ssp) && c.ssp > 0 ? c.ssp : null,\n    ...othersOk(c),\n    ...peersOk(c),\n  };", "    ssp: null,\n    ...othersOk(c),\n    ...peersOk(c),\n  };"]]],
  ["the other expiries dropped from the kept session", "shared/flows-fall-day.js", [["    ssp: finite(c.ssp) && c.ssp > 0 ? c.ssp : null,\n    ...othersOk(c),\n    ...peersOk(c),\n  };", "    ssp: finite(c.ssp) && c.ssp > 0 ? c.ssp : null,\n    ...peersOk(c),\n  };"]]],
  ["the peers dropped from the kept session", "shared/flows-fall-day.js", [["    ...othersOk(c),\n    ...peersOk(c),\n  };", "    ...othersOk(c),\n  };"]]],
  ["the peers dropped from the session's rows", "shared/flows-fall-day.js", [["      ...othersOk(c),\n      ...peersOk(c),\n    });", "      ...othersOk(c),\n    });"]]],
  ["the best strike dropped from the kept session", "shared/flows-fall-day.js", [["e: c.e, s: c.s, top: finite(c.top) ? c.top : null, bk: finite(c.bk) && c.bk > 0 ? c.bk : null, n: c.n,", "e: c.e, s: c.s, top: finite(c.top) ? c.top : null, n: c.n,"]]],
  ["a forged strike kept in the session", "shared/flows-fall-day.js", [["e: c.e, s: c.s, top: finite(c.top) ? c.top : null, bk: finite(c.bk) && c.bk > 0 ? c.bk : null, n: c.n,", "e: c.e, s: c.s, top: finite(c.top) ? c.top : null, bk: c.bk, n: c.n,"]]],
  ["the best strike dropped from the session's rows", "shared/flows-fall-day.js", [["top: c.top, bk: finite(c.bk) && c.bk > 0 ? c.bk : null, n: c.n,", "top: c.top, n: c.n,"]]],
  ["the other expiries dropped from the session's rows", "shared/flows-fall-day.js", [["      outB: c.outB && typeof c.outB === \"object\" ? c.outB : null,\n      ...othersOk(c),", "      outB: c.outB && typeof c.outB === \"object\" ? c.outB : null,"]]],
  ["a row rewritten", "server/fall-day.js", [["INSERT OR IGNORE INTO flows_fall_day", "INSERT OR REPLACE INTO flows_fall_day"], ["  if (held) return { skipped: \"held\", session };\n", ""]]],
  ["the held check skipped", "server/fall-day.js", [["  if (held) return { skipped: \"held\", session };\n", ""]]],
  ["the snapshot read instead of the whole book", "server/fall-day.js", [["https://pulse.internal/fallday", "https://pulse.internal/snap?k=wf,wn"]]],
  ["no deadline on the hub", "server/fall-day.js", [["setTimeout(() => no(new Error(\"late\")), timeoutMs)", "setTimeout(() => {}, timeoutMs)"]]],
  ["the list unbounded", "server/fall-day.js", [["Math.max(1, Math.min(FALL_DAY.listMax, limit))", "Math.max(1, limit)"]]],
  ["an unreadable row read as empty", "server/fall-day.js", [["{ v: FALL_DAY.v, session, status: \"unavailable\", why: \"unreadable\" }", "{ v: FALL_DAY.v, session, status: \"ok\", clusters: [] }"]]],
];

for (const [title, file, transforms] of PLANTS) {
  const M = await loadMutated(file, transforms);
  const got = file.startsWith("shared/") ? leafBattery(M) : await storeBattery(M);
  ok(got.length > 0, "PLANTED: " + title + " must fail its battery");
}

console.log("flows-fall-day: " + checks + " checks; " + PLANTS.length + " planted wrong builds fail");
