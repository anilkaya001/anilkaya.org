import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-fall-out.js";
import * as STORE from "../server/fall-out.js";
import { flowsFallRows, FALL_DAY_ROW_CEILING, FALL_RECORD_ROW_CEILING } from "../server/routes/flows-fall.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { tCritical975, wilson } from "../shared/flows-stats.js";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

const D = "2026-12-08";
const D1 = "2026-12-09";
const MIN = 60000;
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const r3 = (v) => Math.round(v * 1000) / 1000;
const r5 = (v) => Math.round(v * 1e5) / 1e5;

const CL = (o) => ({ id: "SYX101|c|2026-12-18", t: "SYX101", r: "c", e: "2026-12-18", s: 91, ss: easternInstant(D, 13 * 60), ssp: 100, ...o });
const UNI = (session, rows) => ({
  sessionDate: session, t: rows.map((r) => r[0]), units: { px: ["usd", 100], sig: ["fraction", 1e5] },
  cols: { px: rows.map((r) => r[1]), sig: rows.map((r) => r[2]) },
});
const closes = (u) => LEAF.universeCloses({ session: u.sessionDate, t: u.t, px: u.cols.px, sig: u.cols.sig, units: u.units });

function leafBattery(M) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const open = easternInstant(D, 9 * 60 + 30);
  const shut = easternInstant(D, 16 * 60);
  want(M.restOf(D, open) === 1, "REST: a cluster strong at the open has the whole session left");
  want(close(M.restOf(D, easternInstant(D, 13 * 60)), 3 / 6.5), "at one in the afternoon three of six and a half hours are left");
  want(close(M.restOf(D, shut - MIN), M.FALL_OUT.restFloor), "a minute before the close takes the floor of fifteen minutes");
  want(close(M.restOf("2026-11-27", easternInstant("2026-11-27", 12 * 60)), 1 / 3.5), "on the early close after Thanksgiving the session ends at one");
  want(M.restOf("2026-12-08", null) === null && M.restOf("not a day", open) === null, "no instant or no day has no rest");

  const up = M.outcomeOf(CL(), { session: D, h: 1, close: 102, sig: 0.02 });
  const want1 = Math.log(1.02) / (0.02 * Math.sqrt(3 / 6.5 + 1));
  want(close(up.z, want1) && close(up.signed, want1) && up.side === 1, `OUTCOME: a call bought and a rise is the flagged way, in typical moves over the root of the rest and the session (${up.z} vs ${want1})`);
  const down = M.outcomeOf(CL({ r: "p", ssp: 50 }), { session: D, h: 0, close: 49, sig: 0.015 });
  const want0 = Math.log(49 / 50) / (0.015 * Math.sqrt(3 / 6.5));
  want(close(down.z, want0) && close(down.signed, -want0) && down.signed > 0, `a put bought and a fall is the flagged way (${down.signed})`);
  const miss = [
    [CL({ r: "x" }), { close: 102, sig: 0.02 }, "side"], [CL({ ssp: null }), { close: 102, sig: 0.02 }, "price"], [CL({ ssp: 0 }), { close: 102, sig: 0.02 }, "price"],
    [CL(), { close: null, sig: 0.02 }, "close"], [CL(), { close: 0, sig: 0.02 }, "close"], [CL(), { close: 102, sig: 0 }, "scale"], [CL(), { close: 102, sig: null }, "scale"],
    [CL({ ss: null }), { close: 102, sig: 0.02 }, "time"],
  ];
  want(miss.every(([c, o, why]) => M.outcomeOf(c, { session: D, h: 1, ...o }).why === why), "each missing input is named, never measured as zero");

  const u = closes(UNI(D1, [["SYX101", 10200, 2000], ["SYX202", 4900, 1500], ["SYX303", 0, 1000], ["SYX404", 3000, null]]));
  want(u && u.session === D1 && close(u.names.get("SYX101").px, 102) && close(u.names.get("SYX101").sig, 0.02), "UNIVERSE: each column by its own scale");
  want(u.names.get("SYX303").px === null && u.names.get("SYX404").sig === null, "a zero or missing close or typical move is absent");

  const day = { session: D, clusters: [
    CL(), CL({ id: "SYX202|p|2026-12-18", t: "SYX202", r: "p", s: 76, ssp: 50 }), CL({ id: "SYX303|c|2026-12-18", t: "SYX303", s: 84 }),
    CL({ id: "SYX404|c|2026-12-18", t: "SYX404", s: 95 }), CL({ id: "SYX505|c|2026-12-18", t: "SYX505", s: 88 }), CL({ id: "SYX606|c|2026-12-18", t: "SYX606", s: 80, ssp: null }),
  ] };
  const doc = M.fallOutDoc(day, u, { h: 1, at: D1, writtenAt: Date.parse("2026-12-10T01:30:00Z") });
  want(doc && doc.n === 2 && doc.rows.length === 2, `DOC: two clusters measured (${doc && doc.n})`);
  want(doc && doc.miss.close === 2 && doc.miss.scale === 1 && doc.miss.price === 1, `and the rest counted by reason (${doc && JSON.stringify(doc.miss)})`);
  const r101 = doc && doc.rows.find((r) => r[0] === "SYX101|c|2026-12-18");
  want(r101 && r101[1] === 91 && r101[2] === 1 && r101[3] === 0.0198 && r101[4] === r3(want1), `a row is id, score, side, log return and z (${JSON.stringify(r101)})`);
  const st = doc && doc.stats;
  const signedOf = (r) => r[2] * r[4];
  const all = doc ? doc.rows.map(signedOf) : [];
  want(st && st.all.n === 2 && close(st.all.sum, r3(all[0] + all[1]), 1e-9) && st.all.hits === all.filter((v) => v > 0).length, `STATS: every band sums its signed moves (${JSON.stringify(st && st.all)})`);
  want(st && st["90"].n === 1 && st["70"].n === 1 && st["80"].n === 0, "and each cluster counts in its own score band");
  want(M.fallOutDoc(day, u, { h: 0, at: D1 }) === null, "a horizon that is not the sessions between the session and the close is refused");
  want(M.fallOutDoc(day, closes(UNI("2026-12-10", [["SYX101", 10200, 2000]])), { h: 1, at: D1 }) === null, "a universe of another session is refused");
  const text = doc ? M.fallOutText(doc) : null;
  want(text && M.readFallOut(text, D) && M.readFallOut(text, D1) === null && M.readFallOut(text.replace('"v":1', '"v":2'), D) === null, "READ: a stored outcome reads back only for its session and version");

  const due = M.fallOutDue(["2026-12-09", "2026-12-08", "2026-12-01", "2026-11-25"], "2026-12-09");
  want(JSON.stringify(due) === JSON.stringify([["2026-12-09", 0], ["2026-12-08", 1]]), `DUE: the sessions inside five of the close (${JSON.stringify(due)})`);
  want(JSON.stringify(M.fallOutDue(["2026-11-25"], "2026-11-27")) === JSON.stringify([["2026-11-25", 1]]), "Thanksgiving is not a session");
  want(JSON.stringify(M.fallOutDue(["2026-12-04"], "2026-12-07")) === JSON.stringify([["2026-12-04", 1]]), "nor is a weekend");
  want(M.fallOutDue(["2026-12-08"], null).length === 0, "no universe, nothing due");

  const sessions = [
    ["2026-11-24", [1.2, -0.4, 0.9]], ["2026-11-25", [0.3]], ["2026-11-27", [-1.1, -0.2]], ["2026-11-30", [0.8, 0.5, 0.1, -0.3]],
    ["2026-12-01", [2.1]], ["2026-12-02", [-0.6, 0.4]], ["2026-12-03", [0.2, 0.2, 0.2]], ["2026-12-04", [-0.9]],
    ["2026-12-07", [1.5, -0.1]], ["2026-12-08", [0.05, 0.6]],
  ];
  const statRows = sessions.map(([s, xs]) => ({ session: s, h: 1, stats: { all: { n: xs.length, sum: r3(xs.reduce((a, b) => a + b, 0)), hits: xs.filter((x) => x > 0).length }, "70": { n: 0, sum: 0, hits: 0 }, "80": { n: 0, sum: 0, hits: 0 }, "90": { n: xs.length, sum: r3(xs.reduce((a, b) => a + b, 0)), hits: xs.filter((x) => x > 0).length } } }));
  const rec = M.fallRecord(statRows);
  const cell = rec.cells.find((c) => c.h === 1 && c.band === "all");
  const xs = sessions.flatMap(([, v]) => v);
  const N = xs.length;
  const G = sessions.length;
  const mean = xs.reduce((a, b) => a + b, 0) / N;
  let ss = 0;
  for (const [, v] of sessions) { const e = v.reduce((a, b) => a + (b - mean), 0); ss += e * e; }
  const se = Math.sqrt((G / (G - 1)) * ss) / N;
  const t = tCritical975(G - 1);
  want(cell && cell.n === N && cell.g === G && cell.status === "ok", `RECORD: counts and sessions, and ten sessions read (${cell && cell.n} ${cell && cell.g} ${cell && cell.status})`);
  want(cell && close(cell.mean, r3(mean), 1e-12), `the mean signed move (${cell && cell.mean} vs ${mean})`);
  want(cell && cell.meanCi && close(cell.meanCi[0], r3(mean - t * se)) && close(cell.meanCi[1], r3(mean + t * se)), `its interval clustered by session with t on sessions less one (${cell && JSON.stringify(cell.meanCi)} vs ${r3(mean - t * se)} ${r3(mean + t * se)})`);
  const p = xs.filter((x) => x > 0).length / N;
  let sp = 0;
  for (const [, v] of sessions) { const e = v.filter((x) => x > 0).length - v.length * p; sp += e * e; }
  const vc = ((G / (G - 1)) * sp) / (N * N);
  const nEff = Math.min(N, Math.max(G, (p * (1 - p)) / vc));
  const w = wilson(p, nEff);
  want(cell && close(cell.hit, Math.round(p * 1e4) / 1e4) && cell.hitCi && close(cell.hitCi[0], Math.round(w[0] * 1e4) / 1e4) && close(cell.hitCi[1], Math.round(w[1] * 1e4) / 1e4), `the share the flagged way, its Wilson range on the sessions' effective count (${cell && JSON.stringify([cell.hit, cell.hitCi])} vs ${p} ${JSON.stringify(w)})`);
  const thin = M.fallRecord(statRows.slice(0, 9)).cells.find((c) => c.h === 1 && c.band === "all");
  want(thin && thin.status === "thin" && thin.g === 9, "nine sessions are a sketch");
  const one = M.fallRecord(statRows.slice(0, 1)).cells.find((c) => c.h === 1 && c.band === "all");
  want(one && one.meanCi === null && one.hitCi === null, "one session has no range");
  const allHit = M.fallRecord([{ session: "2026-12-07", h: 0, stats: { all: { n: 1, sum: 0.8, hits: 1 } } }, { session: "2026-12-08", h: 0, stats: { all: { n: 1, sum: 0.5, hits: 1 } } }]).cells.find((c) => c.h === 0 && c.band === "all");
  want(allHit && allHit.hit === 1 && allHit.hitCi && allHit.hitCi[0] < 0.5, `two hits of two never read as certain (${allHit && JSON.stringify(allHit.hitCi)})`);
  const none = rec.cells.find((c) => c.h === 5 && c.band === "all");
  want(none && none.status === "none" && none.n === 0 && none.mean === null, "a horizon with no outcome is none, never zero");
  want(rec.sessions === 10 && rec.through === "2026-12-08", "the record names its sessions and the last");

  const att = M.attachOutcomes({ session: D, clusters: day.clusters }, [doc, { ...doc, h: 0, rows: doc.rows.map((r) => [r[0], r[1], r[2], r[3], 0.5]) }]);
  const a101 = att.clusters.find((c) => c.id === "SYX101|c|2026-12-18");
  const a202 = att.clusters.find((c) => c.id === "SYX202|p|2026-12-18");
  want(a101 && a101.out && a101.out[1] === r3(want1) && a101.out[0] === 0.5, "ATTACH: each kept cluster gets its signed move by horizon");
  want(a202 && a202.out && a202.out[1] > 0 && a202.out[0] === -0.5, "a put's move is signed the flagged way");
  want(JSON.stringify(att.outH) === "[0,1]" && att.clusters.find((c) => c.id === "SYX606|c|2026-12-18").out === null, "and the horizons measured are listed, a cluster with none has none");

  const fits = M.relationsFits({ status: "ok", market: "SPY", t: ["SYX101", "SYX202", "SYX606", "SYX707"], bm: [150, 80, 100, null], r2: [36, 97, 50, 20] });
  want(fits && fits.names.size === 3 && fits.names.get("SYX101").beta === 1.5 && fits.names.get("SYX101").r2 === 0.36 && !fits.names.has("SYX707"), "FITS: beta and R squared from the relations payload by their scale, a name missing either left out");
  want(M.relationsFits({ status: "thin", market: "SPY", t: [], bm: [], r2: [] }) === null && M.relationsFits({ status: "ok", market: "QQQ", t: ["SYX101"], bm: [100], r2: [50] }) === null, "a thin payload, or one fitted against another fund, gives none");
  const cb = CL({ ssm: 600 });
  const ob = M.outcomeOf(cb, { session: D, h: 1, close: 102, sig: 0.02 });
  const bb = M.beyondOf(cb, ob, { h: 1, sig: 0.02, mclose: 606, fit: { beta: 1.5, r2: 0.36 } });
  const wantB = (Math.log(1.02) - 1.5 * Math.log(1.01)) / (0.02 * Math.sqrt(1 - 0.36) * Math.sqrt(3 / 6.5 + 1));
  want(bb && close(bb.z, wantB) && close(bb.signed, wantB), `BEYOND: the move less beta times the market fund's, over the part of the typical move the market does not explain (${bb && bb.z} vs ${wantB})`);
  const capB = M.beyondOf(cb, ob, { h: 1, sig: 0.02, mclose: 606, fit: { beta: 1.5, r2: 0.97 } });
  want(capB && close(capB.z, (Math.log(1.02) - 1.5 * Math.log(1.01)) / (0.02 * Math.sqrt(1 - 0.9) * Math.sqrt(3 / 6.5 + 1))), "an R squared above nine in ten is held there, so the residual scale is never near zero");
  const pb = CL({ r: "p", ssp: 50, ssm: 600 });
  const po = M.outcomeOf(pb, { session: D, h: 0, close: 49, sig: 0.015 });
  const pB = M.beyondOf(pb, po, { h: 0, sig: 0.015, mclose: 594, fit: { beta: 1, r2: 0.5 } });
  const wantP = (Math.log(49 / 50) - Math.log(594 / 600)) / (0.015 * Math.sqrt(0.5) * Math.sqrt(3 / 6.5));
  want(pB && close(pB.z, wantP) && close(pB.signed, -wantP), `a put's move beyond the market is signed the flagged way (${pB && pB.signed})`);
  const fit1 = { beta: 1, r2: 0.5 };
  want(M.beyondOf(CL(), ob, { h: 1, sig: 0.02, mclose: 606, fit: fit1 }).why === "market" && M.beyondOf(cb, ob, { h: 1, sig: 0.02, mclose: null, fit: fit1 }).why === "market"
    && M.beyondOf(cb, ob, { h: 1, sig: 0.02, mclose: 606, fit: null }).why === "beta" && M.beyondOf(cb, { why: "close" }, { h: 1, sig: 0.02, mclose: 606, fit: fit1 }).why === "outcome",
  "with no market level, no market close or no fit there is no beyond, never a guess");

  const ub = closes(UNI(D1, [["SYX101", 10200, 2000], ["SYX202", 4900, 1500], ["SYX505", 3000, 1000], ["SYX606", 4000, 1000], ["SPY", 60600, 1000]]));
  const dayB = { session: D, clusters: [
    CL({ ssm: 600 }), CL({ id: "SYX202|p|2026-12-18", t: "SYX202", r: "p", s: 76, ssp: 50, ssm: 600 }), CL({ id: "SYX303|c|2026-12-18", t: "SYX303", s: 84, ssm: 600 }),
    CL({ id: "SYX505|c|2026-12-18", t: "SYX505", s: 88, ssp: 29, ssm: 600 }), CL({ id: "SYX606|c|2026-12-18", t: "SYX606", s: 80, ssp: 41 }),
  ] };
  const docB = M.fallOutDoc(dayB, ub, { h: 1, at: D1, fits });
  want(docB && docB.n === 4 && docB.nb === 2 && JSON.stringify(docB.missB) === JSON.stringify({ outcome: 1, market: 1, beta: 1 }), `DOC: beyond measured where the level, the close and the fit are all known, the rest counted by reason (${docB && docB.nb} ${docB && JSON.stringify(docB.missB)})`);
  want(docB && docB.nb + Object.values(docB.missB).reduce((a, b) => a + b, 0) === dayB.clusters.length, "every kept cluster is measured beyond the market or counted once by its reason");
  const b101 = docB && docB.rows.find((r) => r[0] === "SYX101|c|2026-12-18");
  const b606 = docB && docB.rows.find((r) => r[0] === "SYX606|c|2026-12-18");
  want(b101 && b101[5] === r5(Math.log(1.02) - 1.5 * Math.log(1.01)) && b101[6] === r3(wantB) && b606 && b606[5] === null && b606[6] === null, `a row adds the move beyond the market and its typical moves, null when not measured (${JSON.stringify(b101)} ${JSON.stringify(b606)})`);
  const sB = docB && docB.stats;
  const beyondSigned = docB ? docB.rows.filter((r) => Number.isFinite(r[6])).map((r) => r[2] * r[6]) : [];
  want(sB && sB.all.bn === 2 && close(sB.all.bsum, r3(beyondSigned[0] + beyondSigned[1]), 1e-9) && sB.all.bhits === beyondSigned.filter((v) => v > 0).length && sB.all.n === 4, `STATS: the beyond sums beside the raw ones (${JSON.stringify(sB && sB.all)})`);

  const shift = (xs) => xs.map((x) => r3(x - 0.3));
  const sessionsB = sessions.map(([s, xs]) => [s, shift(xs)]);
  const withB = statRows.map((row, i) => {
    const xb = sessionsB[i][1];
    return { ...row, stats: { ...row.stats, all: { ...row.stats.all, bn: xb.length, bsum: r3(xb.reduce((a, b) => a + b, 0)), bhits: xb.filter((x) => x > 0).length } } };
  });
  const recB = M.fallRecord(withB).cells.find((c) => c.h === 1 && c.band === "all");
  const xsB = sessionsB.flatMap(([, v]) => v);
  const meanB = xsB.reduce((a, b) => a + b, 0) / N;
  let ssB = 0;
  for (const [, v] of sessionsB) { const e = v.reduce((a, b) => a + (b - meanB), 0); ssB += e * e; }
  const seB = Math.sqrt((G / (G - 1)) * ssB) / N;
  const pB2 = xsB.filter((x) => x > 0).length / N;
  let spB = 0;
  for (const [, v] of sessionsB) { const e = v.filter((x) => x > 0).length - v.length * pB2; spB += e * e; }
  const vcB = ((G / (G - 1)) * spB) / (N * N);
  const wB = wilson(pB2, Math.min(N, Math.max(G, (pB2 * (1 - pB2)) / vcB)));
  const cbx = recB && recB.beyond;
  want(cbx && cbx.n === N && cbx.g === G && cbx.status === "ok" && close(cbx.mean, r3(meanB), 1e-12) && close(cbx.meanCi[0], r3(meanB - t * seB)) && close(cbx.meanCi[1], r3(meanB + t * seB)), `RECORD: the beyond cell's mean and its clustered range (${cbx && JSON.stringify([cbx.mean, cbx.meanCi])})`);
  want(cbx && close(cbx.hit, Math.round(pB2 * 1e4) / 1e4) && close(cbx.hitCi[0], Math.round(wB[0] * 1e4) / 1e4) && close(cbx.hitCi[1], Math.round(wB[1] * 1e4) / 1e4), "and its share the flagged way with its Wilson range on the clustered count");
  want(recB && close(recB.mean, r3(mean), 1e-12) && recB.n === N, "the raw cell beside it is unchanged");
  const oldCell = rec.cells.find((c) => c.h === 1 && c.band === "all");
  want(oldCell && oldCell.beyond && oldCell.beyond.status === "none" && oldCell.beyond.n === 0 && oldCell.beyond.mean === null, "stats kept without beyond sums give a beyond cell of none, never zero");

  const attB = M.attachOutcomes({ session: D, clusters: dayB.clusters }, [docB]);
  const ab101 = attB.clusters.find((c) => c.id === "SYX101|c|2026-12-18");
  const ab202 = attB.clusters.find((c) => c.id === "SYX202|p|2026-12-18");
  const ab606 = attB.clusters.find((c) => c.id === "SYX606|c|2026-12-18");
  want(ab101 && ab101.outB && ab101.outB[1] === r3(wantB) && ab606 && ab606.out && ab606.outB === null, "ATTACH: each kept cluster gets its move beyond the market by horizon, none where it was not measured");
  want(ab202 && ab202.outB && ab202.outB[1] === r3(-1 * docB.rows.find((r) => r[0] === "SYX202|p|2026-12-18")[6]), "a put's beyond move is signed the flagged way");
  return bad;
}

function universeRow(f, session, rows) {
  f.db.prepare("INSERT OR REPLACE INTO flows_payload (id, payload, updated_at) VALUES ('universe', ?, ?)").run(JSON.stringify(UNI(session, rows)), Date.parse(session + "T23:00:00Z"));
}

function relationsRow(f, rel) {
  f.db.prepare("INSERT OR REPLACE INTO flows_payload (id, payload, updated_at) VALUES ('relations', ?, ?)").run(JSON.stringify({ v: 1, status: "ok", sessionDate: D, basis: { market: "SPY" }, ...rel }), Date.parse(D + "T23:00:00Z"));
}

function keep(f, session, clusters) {
  f.db.prepare("INSERT INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)").run(session, Date.parse(session + "T21:30:00Z"), clusters.length, JSON.stringify({ v: 1, session, clusters }));
}

async function storeBattery(S, L = LEAF) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const at = Date.parse("2026-12-10T01:30:00Z");
  try {
    {
      const f = fakeD1();
      const env = { DB: f.D1, FLOWS_FALL: "owner" };
      const off = await S.fallOutTick({ ...env, FLOWS_FALL: "off" }, at);
      want(off.skipped === "off" && f.trips.length === 0, "TICK: off reads nothing");
      const empty = await S.fallOutTick(env, at);
      want(empty.skipped === "no-universe", "no universe, nothing to measure");
      keep(f, D, [CL({ ssm: 600 }), CL({ id: "SYX202|p|2026-12-18", t: "SYX202", r: "p", s: 76, ssp: 50 })]);
      universeRow(f, D, [["SYX101", 10100, 2000], ["SYX202", 4950, 1500], ["SPY", 60600, 1000]]);
      relationsRow(f, { t: ["SYX101", "SYX202"], bm: [150, 80], r2: [36, 40] });
      const t0 = f.trips.length;
      const first = await S.fallOutTick(env, at);
      want(JSON.stringify(first.wrote) === JSON.stringify([D + "+0"]) && first.at === D, `the session's own close is horizon zero (${JSON.stringify(first)})`);
      want(f.trips.length - t0 <= 4, `in at most four trips (${f.trips.length - t0})`);
      const row = f.db.prepare("SELECT session, h, at, n, stats, payload FROM flows_fall_out WHERE session = ? AND h = 0").get(D);
      want(row && row.at === D && row.n === 2 && JSON.parse(row.stats).all.n === 2, "its row: session, horizon, the close's session, count and stats");
      const p0 = row ? JSON.parse(row.payload) : null;
      const r0 = p0 && p0.rows.find((x) => x[0] === "SYX101|c|2026-12-18");
      const want0 = (Math.log(1.01) - 1.5 * Math.log(1.01)) / (0.02 * Math.sqrt(1 - 0.36) * Math.sqrt(3 / 6.5));
      want(r0 && r0[6] === r3(want0) && p0.nb === 1 && p0.missB.market === 1 && JSON.parse(row.stats).all.bn === 1, `and beyond the market, from the relations row's beta and the universe's close of the market fund (${r0 && r0[6]} vs ${r3(want0)})`);
      const again = await S.fallOutTick(env, at + 30 * MIN);
      want(again.skipped === "held", "a later tick finds it held");
      want(f.db.prepare("SELECT count(*) AS n FROM flows_fall_out").get().n === 1, "and writes nothing");
      universeRow(f, D1, [["SYX101", 10200, 2000], ["SYX202", 4900, 1500]]);
      keep(f, D1, [CL({ id: "SYX303|c|2026-12-18", t: "SYX303", ss: easternInstant(D1, 10 * 60), ssp: 30 })]);
      const next = await S.fallOutTick(env, at + 24 * 60 * MIN);
      want(JSON.stringify(next.wrote) === JSON.stringify([D1 + "+0", D + "+1"]), `the next close measures both kept sessions (${JSON.stringify(next.wrote)})`);
      const r1 = JSON.parse(f.db.prepare("SELECT payload FROM flows_fall_out WHERE session = ? AND h = 1").get(D).payload);
      want(r1.at === D1 && r1.rows.length === 2 && r1.rows[0][4] === r3(Math.log(1.02) / (0.02 * Math.sqrt(3 / 6.5 + 1))), "measured to the next close");
      const nothing = JSON.parse(f.db.prepare("SELECT payload FROM flows_fall_out WHERE session = ? AND h = 0").get(D1).payload);
      want(nothing.n === 0 && nothing.miss.close === 1, "a name the universe lacks is counted, never measured");
      const rec = await S.readFallRecord({ DB: f.D1 });
      const c0 = rec.cells.find((c) => c.h === 0 && c.band === "all");
      const c1 = rec.cells.find((c) => c.h === 1 && c.band === "all");
      want(rec.sessions === 2 && c0.n === 2 && c0.g === 1 && c1.n === 2 && c1.g === 1, `RECORD: read from the stored stats (${JSON.stringify([rec.sessions, c0.n, c0.g, c1.n])})`);
      const outs = await S.readFallOuts({ DB: f.D1 }, D);
      want(outs.length === 2 && outs.every((o) => o.session === D), "OUTS: a session's outcomes by horizon");
      const withOut = await S.withOutcomes({ DB: f.D1 }, { v: 1, status: "ok", session: D, clusters: [CL(), CL({ id: "SYX202|p|2026-12-18", t: "SYX202", r: "p", s: 76, ssp: 50 })] });
      want(JSON.stringify(withOut.outH) === "[0,1]" && withOut.clusters[0].out && L.FALL_OUT.horizons.includes(0) && withOut.clusters[0].out[0] === r3(Math.log(1.01) / (0.02 * Math.sqrt(3 / 6.5))), "the kept session read with its outcomes");
      const absent = await S.withOutcomes({ DB: f.D1 }, { v: 1, status: "absent", session: "2026-12-01" });
      want(absent.status === "absent" && absent.outH === undefined, "an absent session is left alone");
    }
    {
      const f = fakeD1();
      keep(f, "2026-12-01", [CL({ ss: easternInstant("2026-12-01", 11 * 60) })]);
      universeRow(f, D1, [["SYX101", 10200, 2000]]);
      const old = await S.fallOutTick({ DB: f.D1, FLOWS_FALL: "owner" }, at);
      want(old.skipped === "nothing-due", `a session six closes back is past the last horizon (${JSON.stringify(old)})`);
    }
  } catch (error) {
    bad.push("threw: " + (error && error.message));
  }
  return bad;
}

async function routeBattery() {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const rows = flowsFallRows({ ensureFlowsTables: async () => {}, readDays: async () => [], readDay: async () => ({}), readRecord: async (env, o) => ({ v: 1, sessions: 0, through: null, minSessions: 10, cells: [], rows: o.rows }), isOwner: (env, u) => u === "owner" });
  const rec = rows.find((r) => r.id === "flows.fall-record");
  want(rec && rec.path === "/api/flows/fall-record" && rec.auth === "flows" && rec.methods.join() === "GET", "ROUTE: the record is a GET behind the Flows session");
  const env = { DB: {}, FLOWS_FALL: "owner" };
  let refused = null;
  try { await rec.handler({ env, session: { username: "member" }, url: new URL("https://x.test/api/flows/fall-record") }); } catch (e) { refused = e; }
  want(refused && refused.code === "fall_off", "a member the switch does not admit gets fall_off");
  const res = await rec.handler({ env, session: { username: "owner" }, url: new URL("https://x.test/api/flows/fall-record") });
  const body = await res.json();
  want(body.rows === LEAF.FALL_OUT.recordRows && FALL_RECORD_ROW_CEILING === LEAF.FALL_OUT.recordRows, "an owner reads at most the record's ceiling of rows");
  want(FALL_DAY_ROW_CEILING === 1 + LEAF.FALL_OUT.horizons.length, "a kept session reads its row and its six horizons");
  return bad;
}

eq((leafBattery(LEAF)).join(" | "), "", "the leaf");
eq((await storeBattery(STORE)).join(" | "), "", "the store");
eq((await routeBattery()).join(" | "), "", "the route");

const PLANTS = [
  ["the rest counted from the open", "shared/flows-fall-out.js", [["(close - ss) / (close - open)", "(close - open) / (close - open)"]], "leaf"],
  ["no root of the time", "shared/flows-fall-out.js", [["const z = ret / (sig * Math.sqrt(rest + h));", "const z = ret / (sig * (rest + h));"]], "leaf"],
  ["a put signed like a call", "shared/flows-fall-out.js", [['export const sideOf = (r) => (r === "c" ? 1 : r === "p" ? -1 : null);', 'export const sideOf = (r) => (r === "c" || r === "p" ? 1 : null);']], "leaf"],
  ["no floor on the rest", "shared/flows-fall-out.js", [["Math.max(FALL_OUT.restFloor, (close - ss) / (close - open))", "Math.max(0, (close - ss) / (close - open))"]], "leaf"],
  ["a missing close read as the price", "shared/flows-fall-out.js", [['if (!finite(close) || !(close > 0)) return { why: "close" };', 'if (!finite(close) || !(close > 0)) close = c.ssp;']], "leaf"],
  ["any universe taken", "shared/flows-fall-out.js", [["|| uni.session !== at) return null;", ") return null;"]], "leaf"],
  ["calendar days for sessions", "shared/flows-fall-out.js", [["    const h = sessionsBetween(d, universeSession);", "    const h = Math.round((Date.parse(universeSession) - Date.parse(d)) / 864e5);"]], "leaf"],
  ["no small-sample factor", "shared/flows-fall-out.js", [["return ((G / (G - 1)) * ss) / (N * N);", "return ss / (N * N);"]], "leaf"],
  ["a normal for the t", "shared/flows-fall-out.js", [["const t = tCritical975(G - 1);", "const t = 1.96;"]], "leaf"],
  ["the share's range on every flag", "shared/flows-fall-out.js", [["const nEff = iid > 0 && vc > 0 ? Math.min(N, Math.max(G, iid * N / vc)) : iid > 0 ? N : G;", "const nEff = N;"]], "leaf"],
  ["a sketch read as a rate", "shared/flows-fall-out.js", [['status: G < FALL_OUT.minSessions ? "thin" : "ok"', 'status: "ok"']], "leaf"],
  ["outcomes unsigned on the kept session", "shared/flows-fall-out.js", [["by.get(r[0])[o.h] = round(r[2] * r[4], 3);", "by.get(r[0])[o.h] = round(r[4], 3);"]], "leaf"],
  ["beta ignored", "shared/flows-fall-out.js", [["const aret = o.ret - fit.beta * mret;", "const aret = o.ret - mret;"]], "leaf"],
  ["the market's move added", "shared/flows-fall-out.js", [["const aret = o.ret - fit.beta * mret;", "const aret = o.ret + fit.beta * mret;"]], "leaf"],
  ["the whole typical move for the residual", "shared/flows-fall-out.js", [["const scale = sig * Math.sqrt(1 - Math.min(FALL_OUT.r2Cap, fit.r2));", "const scale = sig;"]], "leaf"],
  ["R squared uncapped", "shared/flows-fall-out.js", [["Math.min(FALL_OUT.r2Cap, fit.r2)", "fit.r2"]], "leaf"],
  ["betas against another fund", "shared/flows-fall-out.js", [['if (status !== "ok" || market !== FALL_OUT.market ||', 'if (status !== "ok" ||']], "leaf"],
  ["a missing market level read as no move", "shared/flows-fall-out.js", [['  if (!finite(c.ssm) || !(c.ssm > 0) || !finite(mclose) || !(mclose > 0)) return { why: "market" };\n', ""], ["const mret = Math.log(mclose / c.ssm);", "const mret = finite(c.ssm) && c.ssm > 0 && finite(mclose) && mclose > 0 ? Math.log(mclose / c.ssm) : 0;"]], "leaf"],
  ["beyond counted from the raw move", "shared/flows-fall-out.js", [["const beyond = finite(r[6]) ? r[2] * r[6] : null;", "const beyond = finite(r[6]) ? r[2] * r[4] : null;"]], "leaf"],
  ["the beyond record from the raw sums", "shared/flows-fall-out.js", [["beyond.push({ n: s.bn, sum: s.bsum, hits: s.bhits })", "beyond.push({ n: s.bn, sum: s.sum, hits: s.bhits })"]], "leaf"],
  ["beyond unsigned on the kept session", "shared/flows-fall-out.js", [["byB.get(r[0])[o.h] = round(r[2] * r[6], 3);", "byB.get(r[0])[o.h] = round(r[6], 3);"]], "leaf"],
  ["the relations row not read", "server/fall-out.js", [["  const fits = r ? relationsFits(", "  const fits = false ? relationsFits("]], "store"],
  ["a held outcome rewritten", "server/fall-out.js", [["INSERT OR IGNORE INTO flows_fall_out", "INSERT OR REPLACE INTO flows_fall_out"], ["  if (!todo.length) return { skipped: \"held\", at: U };\n", ""], ["const todo = due.filter(([d, h]) => !held.has(d + \"|\" + h));", "const todo = due;"]], "store"],
  ["the held check skipped", "server/fall-out.js", [["const todo = due.filter(([d, h]) => !held.has(d + \"|\" + h));", "const todo = due;"]], "store"],
  ["the record reads the wrong column", "server/fall-out.js", [["stats: parse(r.stats, null)", "stats: null"]], "store"],
];

let killed = 0;
for (const [title, file, transforms, kind] of PLANTS) {
  const M = await loadMutated(file, transforms);
  const got = kind === "leaf" ? leafBattery(M) : await storeBattery(M);
  ok(got.length > 0, "PLANTED: " + title + " must fail its battery");
  killed++;
}
eq(killed, PLANTS.length, "every planted wrong build fails");

console.log("flows-fall-out: " + checks + " checks; " + PLANTS.length + " planted wrong builds fail");
