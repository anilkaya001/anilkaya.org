import assert from "node:assert/strict";
import * as RT from "../shared/flows-rt.js";
import * as SOCK from "../shared/flows-rt-socket.js";
import * as REAL from "../shared/flows-fall.js";
import * as HUB from "../shared/flows-rt-hub.js";
import * as ROUTES from "../shared/flows-rt-routes.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { createFakeVendor, fetchFor, createFakeVendorSocket, createVirtualTimers, socketNews } from "./rt-fixtures.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import { cronStrings, dayFirings } from "./lib/d1-budget.mjs";
import { expect, moduleSource, slice } from "./lib/source-scan.mjs";
import { shapeFdaCalendar } from "../shared/flows-catalysts.js";
import { DatabaseSync } from "node:sqlite";
import { RELATIONS_VERSION } from "../shared/flows-relations.js";
import { repeatIndex } from "../shared/flows-fall-repeat.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const DAY = "2026-09-30";
const PREV = "2026-09-29";
const T0 = easternInstant(DAY, 10 * 60);
const SKEY = "sock-key-fall-7c6b5a493827";
const NAME = "SYX101";

const ot = (o = {}) => ({
  id: "p-1", underlying_symbol: NAME, executed_at: T0, nbbo_bid: "0.70", nbbo_ask: "0.80", size: 500, price: "0.80",
  option_symbol: NAME + "261009C00060000", created_at: T0 + 40, report_flags: ["intermarket_sweep"], tags: ["ask_side", "bullish"],
  expiry: "2026-10-09", option_type: "call", open_interest: 100, strike: "60.0000000000", premium: "40000.00", volume: 600,
  underlying_price: "50.00", implied_volatility: "0.60", delta: "0.20", theta: "-0.05", gamma: "0.03", vega: "0.02", rho: "0.001",
  ...o,
});

const quiet = (o = {}) => ot({
  id: "q-1", size: 100, price: "3.00", premium: "30000.00", nbbo_bid: "2.00", nbbo_ask: "3.20", report_flags: [], tags: ["bullish"],
  open_interest: 200, volume: 300, delta: "0.45", ...o,
});

const ctxOf = (ed = 9, mcap = 10) => REAL.fallContextOf({
  session: PREV, t: [NAME, "SYA202"], ed: [ed, null], mcap: [mcap, null], units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] },
});

const log2 = Math.log2;
const expectOpen = (size, oi) => Math.min(1, log2(1 + size / Math.max(oi, 1)) / log2(9));
const expectCrowd = (vol, oi) => Math.min(1, Math.max(0, log2(vol / Math.max(oi, 1)) / 4));
const expectLever = (delta, spot, price) => Math.min(1, Math.max(0, Math.log((Math.abs(delta) * spot / price) / 5) / Math.log(20)));
const expectReach = (dollars, mcap) => Math.min(1, Math.max(0, Math.log10(dollars / mcap / 1e-8) / 4));
const expectScore = (parts) => {
  const w = { open: 0.3, lever: 0.25, urge: 0.15, reach: 0.2, crowd: 0.1 };
  let s = 0;
  let t = 0;
  for (const k of Object.keys(w)) if (parts[k] !== null) { s += w[k] * parts[k]; t += w[k]; }
  return Math.round(100 * s / t);
};

const BUCKETS = [
  ["the informed shape passes", ot(), "pass"],
  ["another day", ot({ executed_at: easternInstant(PREV, 15 * 60) }), "other-day"],
  ["a multi-leg print", ot({ trade_code: "mlet" }), "leg"],
  ["a crossed print", ot({ report_flags: ["cross_trade"] }), "leg"],
  ["a canceled print", ot({ canceled: true }), "leg"],
  ["a premium that is not size times price times 100", ot({ premium: "52000.00" }), "adjusted"],
  ["an extended-hours print", ot({ report_flags: ["extended_hours"] }), "extended"],
  ["a fund by the feed's tag", ot({ tags: ["ask_side", "etf"] }), "fund"],
  ["an index by the feed's tag", ot({ tags: ["ask_side", "index"] }), "fund"],
  ["a fund by the house table", ot({ underlying_symbol: "SPY" }), "fund"],
  ["under $25,000", ot({ size: 300, premium: "24000.00" }), "small"],
  ["sold at the bid", ot({ price: "0.70", premium: "35000.00", tags: ["bid_side"] }), "not-bought"],
  ["at the midpoint", ot({ price: "0.75", premium: "37500.00", tags: [] }), "not-bought"],
  ["no usable quote", ot({ nbbo_bid: "", nbbo_ask: "", tags: [] }), "not-bought"],
  ["a call in the money", ot({ strike: "45" }), "not-otm"],
  ["a put in the money", ot({ option_type: "put", strike: "55" }), "not-otm"],
  ["no spot price", ot({ underlying_price: "" }), "not-otm"],
  ["expiring the same day", ot({ expiry: DAY }), "tenor"],
  ["61 days out", ot({ expiry: "2026-11-30" }), "tenor"],
  ["the day's volume within the open interest", ot({ volume: 100 }), "seasoned"],
  ["no open interest", ot({ open_interest: null }), "seasoned"],
  ["no ticker", ot({ underlying_symbol: "" }), "unshaped"],
  ["no id", ot({ id: undefined }), "unshaped"],
  ["an impossible expiry", ot({ expiry: "2026-02-30" }), "unshaped"],
  ["neither a call nor a put", ot({ option_type: "x" }), "unshaped"],
];

function leafBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const ctx = ctxOf();
  for (const [title, payload, bucket] of BUCKETS) {
    let got;
    try { got = M.judge(M.fallPrintOf(payload), { session: DAY, ctx }).bucket; } catch (e) { got = "threw " + e.message; }
    want(got === bucket, `${title}: ${got} is not ${bucket}`);
  }
  const put = M.judge(M.fallPrintOf(ot({ option_type: "put", strike: "40", tags: ["ask_side", "bearish"] })), { session: DAY, ctx });
  want(put.bucket === "pass", `a put bought out of the money passes the same gates (${put.bucket})`);
  const near = M.judge(M.fallPrintOf(ot()), { session: DAY, ctx: ctxOf(3) });
  want(near.bucket === "report", `a report inside the option's life keeps a print off the flags (${near.bucket})`);
  const after = M.judge(M.fallPrintOf(ot()), { session: DAY, ctx: ctxOf(9) });
  want(after.bucket === "pass" && after.reportKnown === true && after.dte === 9, `a report after expiry does not (${after.bucket}, ${after.dte})`);
  const unread = M.judge(M.fallPrintOf(ot({ underlying_symbol: "SYB303" })), { session: DAY, ctx });
  want(unread.bucket === "pass" && unread.reportKnown === false, "a name outside the nightly universe passes, and says its report date was not read");

  const p = M.fallPrintOf(ot());
  const parts = M.componentsOf(p, { mc: 1e9 });
  const close = (a, b) => typeof a === "number" && Math.abs(a - b) < 1e-12;
  want(close(parts.open, expectOpen(500, 100)), `open is log2(1 + size / OI) over log2(9) (${parts.open})`);
  want(close(parts.crowd, expectCrowd(600, 100)), `crowd is log2(volume / OI) over log2(16) (${parts.crowd})`);
  want(close(parts.lever, expectLever(0.2, 50, 0.8)), `lever is the log of the elasticity over 5, over log 20 (${parts.lever})`);
  want(parts.urge === 1, `a sweep at the ask has the full urgency (${parts.urge})`);
  want(close(parts.reach, expectReach(40000, 1e9)), `reach is the premium's share of the company, log scale from 1e-8 to 1e-4 (${parts.reach})`);
  const score = M.scoreOf(parts);
  want(score === expectScore(parts), `the score is the weighted mean of the components, as a whole number (${score})`);
  const huge = M.componentsOf(M.fallPrintOf(ot({ size: 2000, premium: "160000.00", open_interest: 10, volume: 2500 })), { mc: 1e6 });
  want(huge.open === 1 && huge.crowd === 1 && huge.reach === 1, `a print many times its open interest, in a contract traded far past it, on a tiny company, saturates at one and never past it (${huge.open}, ${huge.crowd}, ${huge.reach})`);
  const blind = M.componentsOf(p, { mc: null });
  want(blind.reach === null && M.scoreOf(blind) === expectScore(blind), "with no market cap the reach is absent and the weights are renormalised over what is known");
  want(M.levelOf(70) === "strong" && M.levelOf(69) === "flag" && M.levelOf(55) === "flag" && M.levelOf(54) === "watch", "the lines are 55 and 70, inclusive");
  const q = M.fallPrintOf(quiet());
  const qv = M.judge(q, { session: DAY, ctx });
  const qs = M.scoreOf(M.componentsOf(q, { mc: null }));
  want(qv.bucket === "pass" && qs < 55, `an ordinary opening print passes the gates and scores under the flag line (${qv.bucket}, ${qs})`);

  const book = M.createFallBook();
  book.open(DAY, T0);
  book.setContext(ctx);
  let rows = [];
  let read = 0;
  let seed = 20261207;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 600; i++) {
    const pick = BUCKETS[Math.floor(rnd() * BUCKETS.length)][1];
    const r = book.add({ ...pick, id: "r-" + i, executed_at: pick.executed_at + Math.floor(rnd() * 1000) });
    read++;
    if (r.row) rows.push(r.row);
  }
  const f = book.funnel();
  const sum = M.FALL_FUNNEL.reduce((n, k) => n + f[k], 0);
  want(sum === read && book.read() === read, `every print read falls in exactly one bucket (${sum} of ${read})`);
  want(rows.length === f.pass, `every print that passes has a row (${rows.length} of ${f.pass})`);
  const meta = book.meta();
  const lv = meta.levels;
  want(lv.watch.n + lv.flag.n + lv.strong.n === f.pass, "and a level: watch, flag or strong");
  want(lv.strong.pc === rows.filter((r) => r.lv === "strong").reduce((n, r) => n + r.pc, 0), "each level's premium is the cents of its rows");
  const dup = book.add({ ...ot(), id: "r-dup" });
  const again = book.add({ ...ot(), id: "r-dup" });
  want(dup.bucket === "pass" && again.bucket === "duplicate", "a print that arrives twice is one print");

  const c = M.createFallBook();
  c.open(DAY, T0);
  c.add(ot({ id: "c-1" }));
  c.add(ot({ id: "c-2", strike: "65", executed_at: T0 + 60000 }));
  c.hear(T0 - 3 * 3600000, 1);
  c.headline({ ts: T0 - 30 * 60000, tickers: [NAME], headline: "An earlier headline" });
  c.headline({ ts: T0 + 14 * 60000, tickers: [NAME, "SYA202"], headline: "A later headline about the company" });
  c.headline({ ts: T0 + 20 * 60000, tickers: ["SYA202"], headline: "Not about it" });
  c.hear(T0 + 30 * 60000, 1);
  const cl = c.clusterRows();
  want(cl.length === 1 && cl[0].n === 2 && cl[0].ct === 1000 && cl[0].pc === 8000000 && cl[0].ks === 2, `two prints of one name, right and expiry make one cluster (${JSON.stringify(cl[0] && { n: cl[0].n, ct: cl[0].ct, pc: cl[0].pc, ks: cl[0].ks })})`);
  want(cl[0] && cl[0].s === Math.min(100, Math.round(cl[0].top + 4)), `a cluster scores its best print plus four points for each doubling of its prints (${cl[0] && cl[0].s})`);
  want(cl[0] && cl[0].nb === 1, `one headline named it in the two hours before its first print (${cl[0] && cl[0].nb})`);
  want(cl[0] && cl[0].na && cl[0].na.min === 14 && cl[0].na.h === "A later headline about the company", `and the first after it came 14 minutes later (${JSON.stringify(cl[0] && cl[0].na)})`);

  const saved = book.dump();
  const back = M.createFallBook();
  back.restore(saved);
  const m2 = back.meta();
  want(JSON.stringify(m2.funnel) === JSON.stringify(meta.funnel === undefined ? null : book.meta().funnel), "a restored book keeps every funnel count");
  want(JSON.stringify(m2.levels) === JSON.stringify(book.meta().levels), "and every level's count and premium");
  want(JSON.stringify(m2.clusters.map((x) => [x.ck, x.n, x.pc, x.ks])) === JSON.stringify(book.meta().clusters.map((x) => [x.ck, x.n, x.pc, x.ks])), "and its clusters");
  const replay = back.add({ ...ot(), id: "r-dup" });
  want(replay.bucket === "duplicate", "and the prints it has seen, so a resend after a restart is not counted twice");

  const u = M.fallContextOf({ session: PREV, t: ["syx101", "SYA202", "bad ticker"], ed: [3, 4.5, 1], mcap: [25, 0, 3], units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] } });
  want(u.names.get(NAME).ed === 3 && Math.abs(u.names.get(NAME).mc - 25e8) < 1e-3, "the context decodes the stored columns by their own scales");
  want(u.names.get("SYA202").ed === null && u.names.get("SYA202").mc === null, "a report count that is not whole, and a cap of zero, are absent, never zero");
  want(!u.names.has("BAD TICKER") && u.session === PREV, "and a name that is not a ticker is left out");

  const probe = M.createFallBook();
  probe.open(DAY, T0);
  probe.setContext(ctx);
  const single = probe.add(ot({ id: "s-0" })).row;
  if (!single || !Number.isFinite(single.s)) { want(false, "the informed shape passes and scores, so the strong time can be measured"); return bad; }
  const line = M.clusterScore({ top: single.s, n: 2 });
  const rule = { ...M.FALL_RULE, strongAt: line };
  const sb = M.createFallBook({ rule });
  sb.open(DAY, T0);
  sb.setContext(ctx);
  sb.add(ot({ id: "s-1", executed_at: T0 }));
  const metaAlerts = (b) => (Array.isArray(b.meta().alerts) ? b.meta().alerts : null);
  want(sb.alertRows().length === 0 && metaAlerts(sb) !== null && metaAlerts(sb).length === 0, `a cluster under the strong line (${line}) is not an alert`);
  sb.add(ot({ id: "s-2", executed_at: T0 + 90000 }));
  const al = sb.alertRows();
  want(al.length === 1 && al[0].ss === T0 + 90000 && al[0].s === line, `a cluster turns strong at the time of the print that carries it over the line (${al[0] && al[0].ss - T0})`);
  sb.add(ot({ id: "s-3", executed_at: T0 + 180000 }));
  const grown = sb.alertRows()[0];
  want(grown && grown.ss === T0 + 90000 && grown.n === 3, "and keeps that time as it grows");
  want(metaAlerts(sb) !== null && JSON.stringify(metaAlerts(sb).map((x) => [x.ck, x.ss])) === JSON.stringify(sb.alertRows().map((x) => [x.ck, x.ss])), "the strong clusters travel in the book's meta");
  const rb = M.createFallBook({ rule });
  rb.restore(sb.dump());
  want(rb.alertRows()[0] && rb.alertRows()[0].ss === T0 + 90000, "a restored book keeps the time each cluster turned strong");
  const old = sb.dump();
  old.clusters = old.clusters.map(({ ss, ...rest }) => rest);
  const ob = M.createFallBook({ rule });
  ob.restore(old);
  want(ob.alertRows()[0] && ob.alertRows()[0].ss === T0 + 180000, "a save with no strong time dates a strong cluster at its last print");
  const two = M.createFallBook({ rule: { ...M.FALL_RULE, strongAt: 0 } });
  two.open(DAY, T0);
  two.add(ot({ id: "o-1", executed_at: T0 }));
  two.add(ot({ id: "o-2", executed_at: T0 + 60000, option_symbol: NAME + "261016C00060000", expiry: "2026-10-16" }));
  want(JSON.stringify(two.alertRows().map((x) => x.e)) === JSON.stringify(["2026-10-16", "2026-10-09"]), `the strong clusters are listed newest first (${two.alertRows().map((x) => x.e).join(",")})`);
  return bad;
}

function normBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const close = (a, b, tol = 1e-12) => typeof a === "number" && Math.abs(a - b) < tol;
  const units = { ed: ["sessions", 1], mcap: ["usd", 1e-8], sig: ["fraction", 1e5], iv30: ["vol", 1000], ivp: ["pct100", 1] };
  const cx = M.fallContextOf({ session: PREV, t: [NAME, "SYA202", "SYB303"], ed: [12, null, 12], mcap: [10, null, 10], units, sig: [2130, 0, null], iv30: [453, null, 0], ivp: [92, 101, -1] });
  const u = cx.names.get(NAME);
  want(u && close(u.sig, 0.0213) && close(u.iv30, 0.453) && u.ivp === 92, `the norms decode by their own scales (${u && u.sig} ${u && u.iv30} ${u && u.ivp})`);
  const a = cx.names.get("SYA202"), b = cx.names.get("SYB303");
  want(a.sig === null && a.iv30 === null && a.ivp === null && b.sig === null && b.iv30 === null && b.ivp === null, `a zero or missing typical move, a zero 30-day IV and a percentile outside 0 to 100 are absent, never zero (${JSON.stringify([a, b])})`);
  const life = (k, n) => Math.abs(Math.log(k / 50)) / (0.0213 * Math.sqrt(n));
  const p = M.fallPrintOf(ot());
  const n = M.normsOf(p, u, DAY);
  want(close(n.z, life(60, 7)), `the strike's distance is |ln(K/S)| over the typical daily move times the root of the seven sessions to Oct 9 (${n.z} vs ${life(60, 7)})`);
  want(close(n.ivg, (0.60 - 0.453) * 100, 1e-9), `the volatility paid less the name's 30-day IV, in points (${n.ivg})`);
  const put = M.normsOf(M.fallPrintOf(ot({ option_type: "put", strike: "40", option_symbol: NAME + "261009P00040000" })), u, DAY);
  want(close(put.z, life(40, 7)), `a put's distance is measured the same way below the price (${put.z})`);
  const thx = M.normsOf(M.fallPrintOf(ot({ expiry: "2026-11-27", option_symbol: NAME + "261127C00060000" })), u, "2026-11-25");
  want(close(thx.z, life(60, 1)), `across Thanksgiving one session is left, not two days (${thx.z})`);
  const wk = M.normsOf(M.fallPrintOf(ot({ expiry: "2026-10-05", option_symbol: NAME + "261005C00060000" })), u, "2026-10-02");
  want(close(wk.z, life(60, 1)), `over a weekend one session is left, not three days (${wk.z})`);
  const blank = M.normsOf(p, a, DAY);
  want(blank.z === null && blank.ivg === null, "a name with no typical move and no 30-day IV has no distance and no gap, never zero");
  want(M.normsOf(p, null, DAY).z === null && M.normsOf(p, null, DAY).ivg === null, "and a name outside the universe has neither");
  want([[0, 50, 0.02, 4], [60, 0, 0.02, 4], [60, 50, 0, 4], [60, 50, 0.02, 0], [60, 50, 0.02, 1.5]].every((x) => M.stretchOf(...x) === null), "a distance needs a strike, a price, a typical move and a whole number of sessions");

  const book = M.createFallBook();
  book.open(DAY, T0);
  book.setContext(cx);
  const rA = book.add(ot({ id: "n-1" })).row;
  const rB = book.add(ot({ id: "n-2", strike: "70.0000000000", option_symbol: NAME + "261009C00070000", size: 2000, premium: "160000.00", volume: 2600, executed_at: T0 + 60000, created_at: T0 + 60040 })).row;
  const rC = book.add(ot({ id: "n-3", strike: "80.0000000000", option_symbol: NAME + "261009C00080000", size: 400, premium: "32000.00", volume: 2700, executed_at: T0 + 120000, created_at: T0 + 120040 })).row;
  if (!rA || !rB || !rC) { want(false, "three prints of one cluster pass and score"); return bad; }
  want(rB.s > rA.s && rB.s > rC.s, `the middle print scores highest (${rA.s} ${rB.s} ${rC.s})`);
  const r2 = (v) => Number(v.toFixed(2));
  want(rA.z === r2(life(60, 7)) && rB.z === r2(life(70, 7)) && rC.z === r2(life(80, 7)), `each scored print carries its own distance to two places (${rA.z} ${rB.z} ${rC.z})`);
  want(rA.ivg === 14.7 && rB.ivg === 14.7, `and its volatility gap in points (${rA.ivg})`);
  want(rA.ivp === 92 && rB.ivp === 92 && rC.ivp === 92, `and the name's IV percentile (${rA.ivp} ${rB.ivp} ${rC.ivp})`);
  const cl = book.clusterRows()[0];
  want(cl && cl.z === rB.z && cl.ivg === rB.ivg && cl.ivp === 92, `the cluster carries its best print's distance and gap and the name's percentile (${cl && cl.z} ${cl && cl.ivg} ${cl && cl.ivp})`);
  const back = M.createFallBook();
  back.restore(book.dump());
  const rc = back.clusterRows()[0];
  want(rc && rc.z === rB.z && rc.ivg === rB.ivg, `a restored book keeps the best print's norms (${rc && rc.z})`);
  const out = book.add(ot({ id: "n-4", underlying_symbol: "SYD404", option_symbol: "SYD404261009C00060000" })).row;
  const oc = book.clusterRows().find((x) => x.t === "SYD404");
  want(out && out.z === null && out.ivg === null && out.ivp === null && oc && oc.z === null && oc.ivg === null && oc.ivp === null, "a name outside the universe scores but carries no norms, never zeros");
  const sb = M.createFallBook();
  sb.open(DAY, T0);
  sb.setContext(cx);
  const seen = [["49.00", { report_flags: [] }], ["50.50", {}], ["51.25", {}]].map(([px, o], i) => {
    sb.add(ot({ id: "s-" + i, underlying_price: px, executed_at: T0 + i * 60000, created_at: T0 + i * 60000 + 40, ...o }));
    const d = sb.dump().clusters.find((c) => c.t === NAME);
    return d ? [d.ss, d.ssp] : [null, null];
  });
  want(seen[0][0] === null && seen[0][1] === null && seen[1][0] === T0 + 60000 && seen[1][1] === 50.5 && seen[2][1] === 50.5, `the price kept is the stock's when the cluster crossed the strong line, not its first or its last print's (${JSON.stringify(seen)})`);
  const sr = sb.clusterRows().find((x) => x.t === NAME);
  want(sr && sr.ssp === 50.5, `and the cluster row carries it (${sr && sr.ssp})`);
  const sback = M.createFallBook();
  sback.restore(sb.dump());
  const sk = sback.dump().clusters.find((c) => c.t === NAME);
  want(sk && sk.ss === T0 + 60000 && sk.ssp === 50.5, `a restored book keeps it (${sk && sk.ssp})`);
  const late = M.createFallBook();
  late.open(DAY, T0);
  late.setContext(cx);
  late.add(ot({ id: "s-9", underlying_price: "53.00", executed_at: T0 + 300000, created_at: T0 + 300040 }));
  late.restore(sb.dump());
  const lm = late.dump().clusters.find((c) => c.t === NAME);
  want(lm && lm.ss === T0 + 60000 && lm.ssp === 50.5, `a restore into a book that saw the cluster turn strong later keeps the earlier crossing and its price (${lm && lm.ss} ${lm && lm.ssp})`);
  const spy = (id, px, at, o = {}) => ot({ id, underlying_symbol: "SPY", option_symbol: "SPY261009C00600000", strike: "600.0000000000", underlying_price: px, executed_at: at, created_at: at + 40, ...o });
  const marketBook = (spyPrints, namePrints) => {
    const b = M.createFallBook();
    b.open(DAY, T0);
    b.setContext(cx);
    for (const s of spyPrints) b.add(s);
    namePrints.forEach(([px, at, o], i) => b.add(ot({ id: "mk-" + i, underlying_price: px, executed_at: at, created_at: at + 40, ...o })));
    return b;
  };
  const crossing = [["49.00", T0, { report_flags: [] }], ["50.50", T0 + 60000]];
  const mb = marketBook([
    spy("m-0", "600.10", T0 - 5000), spy("m-1", "601.20", T0 + 30000), spy("m-late", "599.00", T0 + 20000),
    spy("m-ext", "620.00", T0 + 50000, { report_flags: ["extended_hours"] }), spy("m-cxl", "630.00", T0 + 55000, { canceled: true }),
  ], crossing);
  const md = mb.dump().clusters.find((c) => c.t === NAME);
  want(md && md.ss === T0 + 60000 && md.ssm === 601.2, `MARKET: the market fund's price kept is its newest regular print within a minute of the crossing, not an older one that arrived later, an extended-hours one or a canceled one (${md && md.ssm})`);
  const mf = mb.funnel();
  want(mf.fund === 3 && mf.extended === 1 && mf.leg === 1, `and the market fund's own prints are still set aside: as a fund's, as extended hours and with the legs (${mf.fund} ${mf.extended} ${mf.leg})`);
  const mr = mb.clusterRows().find((x) => x.t === NAME);
  const ma = mb.alertRows().find((x) => x.t === NAME);
  want(mr && mr.ssm === 601.2 && ma && ma.ssm === 601.2, `the cluster row and the strong row carry it (${mr && mr.ssm} ${ma && ma.ssm})`);
  mb.add(spy("m-after", "605.00", T0 + 70000));
  mb.add(ot({ id: "mk-after", strike: "70.0000000000", option_symbol: NAME + "261009C00070000", underlying_price: "51.00", executed_at: T0 + 120000, created_at: T0 + 120040 }));
  const mafter = mb.dump().clusters.find((c) => c.t === NAME);
  want(mafter && mafter.ssm === 601.2, `a later market print does not move it (${mafter && mafter.ssm})`);
  const stale = marketBook([spy("m-old", "600.10", T0 - 30000)], crossing).dump().clusters.find((c) => c.t === NAME);
  want(stale && stale.ss === T0 + 60000 && stale.ssm === null, `a market print more than a minute from the crossing is not kept, never guessed (${stale && stale.ssm})`);
  const none = marketBook([], crossing).dump().clusters.find((c) => c.t === NAME);
  want(none && none.ssm === null, "with no market print the level is absent");
  const mback = M.createFallBook();
  mback.restore(mb.dump());
  const mk = mback.dump().clusters.find((c) => c.t === NAME);
  want(mk && mk.ssm === 601.2, `a restored book keeps it (${mk && mk.ssm})`);
  const mlate = marketBook([spy("ml-0", "610.00", T0 + 290000)], [["53.00", T0 + 300000]]);
  mlate.restore(mb.dump());
  const mlm = mlate.dump().clusters.find((c) => c.t === NAME);
  want(mlm && mlm.ss === T0 + 60000 && mlm.ssm === 601.2, `a restore into a book that saw the cluster turn strong later keeps the earlier crossing's level (${mlm && mlm.ss} ${mlm && mlm.ssm})`);
  return bad;
}

const fdaRow = (t, target, o = {}) => ({ ticker: t, drug: "Drug " + t, indication: "Indication", catalyst: "PDUFA", status: "Pending", target_date: target, has_options: true, unique_identifier: t + "|" + target, ...o });

const FDA_NAMES = [NAME, "SYA202", "SYB303", "SYC404", "SYD505"];

const fdaCalendar = () => shapeFdaCalendar([
  fdaRow(NAME, "2026-10-05"), fdaRow(NAME, "2026 Q4"), fdaRow("SYB303", "2026-Q4"), fdaRow("SYC404", "2026-10"), fdaRow("SYD505", "2026-09-29"),
], { sessionDate: PREV });

const fdaCtx = (M, block = fdaCalendar(), fdaSession = PREV) => M.fallContextOf({
  session: PREV, t: FDA_NAMES, ed: FDA_NAMES.map(() => null), mcap: FDA_NAMES.map(() => 10), units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] }, fda: block, fdaSession,
});

function fdaBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const cx = fdaCtx(M);
  const f = cx.fda;
  want(f && f.known === true && f.session === PREV && f.through === "2027-01-27", `a complete calendar with every target read is known from its own session through its 120-day horizon (${f && f.known} ${f && f.session} ${f && f.through})`);
  const at = (t, e, s = DAY, c = cx) => M.catalystBefore(c, s, t, e);
  const w = at(NAME, "2026-10-09");
  want(w.state === "within" && w.from === "2026-10-05" && w.to === "2026-10-05" && w.p === "day", `a catalyst dated to the day inside the option's life is within it, ahead of a wider window that starts earlier (${JSON.stringify(w)})`);
  const ov = at("SYB303", "2026-10-09");
  want(ov.state === "overlap" && ov.from === "2026-10-01" && ov.to === "2026-12-31" && ov.p === "quarter", `a quarter's window that only overlaps the option's life is an overlap, not within (${JSON.stringify(ov)})`);
  want(at(NAME, "2026-10-04").state === "overlap", "a day after the expiry is no hit, and the quarter still overlaps");
  const mo = at("SYC404", "2026-11-20");
  want(mo.state === "within" && mo.p === "month" && mo.from === "2026-10-01" && mo.to === "2026-10-31", `a month wholly inside a longer life is within it (${JSON.stringify(mo)})`);
  want(at("SYC404", "2026-10-09").state === "overlap", "and the same month only overlaps a life that ends inside it");
  want(at("SYD505", "2026-10-09").state === "clear", "a catalyst dated before the session is not in the option's life");
  want(at("SYA202", "2026-10-09").state === "clear", "a name the complete calendar does not list is clear inside its horizon");
  want(at("SYA202", "2027-01-27").state === "clear" && at("SYA202", "2027-01-28").state === "unknown", "clear up to the last day the calendar covers, and unknown past it");
  want(at("SYA202", "2026-10-09", "2026-09-28").state === "unknown", "a calendar built after the print's session clears nothing for it");
  want(at("SYA202", "2026-09-29").state === "unknown" && at("SYA202", "2026-02-30").state === "unknown" && at("SYA202", "2026-10-09", "nope").state === "unknown", "an expiry before the session or an impossible day is unknown");
  const plain = M.fallContextOf({ session: PREV, t: ["SYA202"], ed: [null], mcap: [10], units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] } });
  want(at("SYA202", "2026-10-09", DAY, plain).state === "unknown" && at(NAME, "2026-10-09", DAY, null).state === "unknown", "with no calendar the state is unknown, never clear");
  const cut = shapeFdaCalendar([fdaRow("SYB303", "2026-10-20"), fdaRow("SYC404", "2026-11-10"), fdaRow("SYD505", "2026-12-15")], { sessionDate: PREV, cap: 2 });
  const cc = fdaCtx(M, cut);
  want(cut.rows.length === 2 && cut.inWindow === 3 && cc.fda.through === "2026-11-09", `a calendar cut at its row cap is known only up to the day before its last kept row (${cc.fda.through})`);
  want(at("SYA202", "2026-11-09", DAY, cc).state === "clear" && at("SYA202", "2026-11-10", DAY, cc).state === "unknown", "so a name it does not list is clear before that day and unknown from it");
  const loose = shapeFdaCalendar([fdaRow("SYB303", "2026-10-20"), fdaRow("SYC404", "sometime soon")], { sessionDate: PREV });
  const lc = fdaCtx(M, loose);
  want(loose.unparsed === 1 && lc.fda.through === null && at("SYA202", "2026-10-09", DAY, lc).state === "unknown", "a calendar with a target it could not read clears no name");
  want(at("SYB303", "2026-10-30", DAY, lc).state === "within", "and still dates the catalysts it could read");
  const empty = shapeFdaCalendar([], { sessionDate: PREV });
  want(empty.status === "quiet" && fdaCtx(M, empty).fda.known === false && at("SYA202", "2026-10-09", DAY, fdaCtx(M, empty)).state === "unknown", "an empty calendar read clears no name");
  want(fdaCtx(M, { status: "unavailable", reason: "not read" }).fda.known === false && fdaCtx(M, null).fda.known === false, "nor does a calendar that was not read");
  want(fdaCtx(M, fdaCalendar(), null).fda.through === null && at("SYA202", "2026-10-09", DAY, fdaCtx(M, fdaCalendar(), null)).state === "unknown", "nor one whose session is not known");
  const day = (t, d) => ({ t, tgt: { from: d, to: d, p: "day" } });
  const unsorted = { status: "ok", rows: [day("SYB303", "2026-11-10"), day("SYC404", "2026-10-20")], inWindow: 3, unparsed: 0, horizonDays: 120 };
  want(fdaCtx(M, unsorted).fda.through === null, "a cut calendar whose rows are not in date order is known nowhere");
  for (const [why, row] of [["a bad ticker", { t: "bad ticker!", tgt: { from: "2026-10-05", to: "2026-10-05", p: "day" } }], ["a reversed window", { t: "SYB303", tgt: { from: "2026-10-09", to: "2026-10-05", p: "day" } }], ["an unknown precision", { t: "SYB303", tgt: { from: "2026-10-05", to: "2026-10-05", p: "unparsed" } }], ["an impossible day", { t: "SYB303", tgt: { from: "2026-02-30", to: "2026-03-01", p: "month" } }]]) {
    const odd = fdaCtx(M, { status: "ok", rows: [day("SYC404", "2026-10-20"), row], inWindow: 2, unparsed: 0, horizonDays: 120 });
    want(odd.fda.through === null && !odd.fda.names.has("SYB303") && odd.fda.names.has("SYC404") && at("SYB303", "2026-10-09", DAY, odd).state === "unknown", `a row with ${why} dates nothing and leaves every name unknown`);
  }
  want(M.fdaCode(w) === 1 && M.fdaWindow(w) === "2026-10-05" && M.fdaCode(ov) === 2 && M.fdaWindow(ov) === "2026-10-01/2026-12-31", "within is code 1 with its day, overlap code 2 with its window");
  want(M.fdaCode({ state: "clear" }) === 0 && M.fdaWindow({ state: "clear" }) === null && M.fdaCode({ state: "unknown" }) === null && M.fdaCode({ state: "toString" }) === null && M.fdaCode(null) === null, "clear is code 0 with no window, and anything else is no code");
  want(["2026-10-05", "2026-10-01/2026-12-31"].every(M.fdaWindowOk) && !["2026-10-05/2026-10-05", "2026-12-31/2026-10-01", "2026-02-30", "2026-10-05/", "x", null, 5].some(M.fdaWindowOk), "a window is a real day or a real span in order, and nothing else");

  const book = M.createFallBook();
  book.open(DAY, T0);
  book.setContext(cx);
  const r1 = book.add(ot({ id: "fd-1" })).row;
  book.add(ot({ id: "fd-2", strike: "70.0000000000", option_symbol: NAME + "261009C00070000", size: 2000, premium: "160000.00", volume: 2600, executed_at: T0 + 60000, created_at: T0 + 60040 }));
  want(r1 && r1.fd === 1 && r1.fdw === "2026-10-05", `a scored print carries the catalyst within its life (${r1 && r1.fd} ${r1 && r1.fdw})`);
  const cl = book.clusterRows().find((x) => x.t === NAME);
  const al = book.alertRows().find((x) => x.t === NAME);
  want(cl && cl.fd === 1 && cl.fdw === "2026-10-05" && al && al.fd === 1 && al.fdw === "2026-10-05", `and so do its cluster and its strong row (${cl && cl.fd} ${al && al.fd})`);
  const strongAt = new Map(book.alertRows().map((x) => [x.ck, x.ss]));
  want(cl && Number.isFinite(cl.ss) && cl.ss === al.ss && book.clusterRows().every((x) => (strongAt.has(x.ck) ? x.ss === strongAt.get(x.ck) : x.ss === null)), `each cluster row carries the time it turned strong, the strong row's own, and none before it does (${cl && cl.ss})`);
  const ob = book.add(ot({ id: "fd-ov", underlying_symbol: "SYB303", option_symbol: "SYB303261009C00060000", executed_at: T0 + 90000, created_at: T0 + 90040 })).row;
  want(ob && ob.fd === 2 && ob.fdw === "2026-10-01/2026-12-31", `a print whose catalyst window only overlaps carries code 2 and the window (${ob && ob.fd} ${ob && ob.fdw})`);
  const cr = book.add(ot({ id: "fd-cl", underlying_symbol: "SYA202", option_symbol: "SYA202261009C00060000", executed_at: T0 + 95000, created_at: T0 + 95040 })).row;
  want(cr && cr.fd === 0 && cr.fdw === null, `a name the complete calendar does not list is clear, code 0 (${cr && cr.fd})`);
  const late = M.createFallBook();
  late.open(DAY, T0);
  const l1 = late.add(ot({ id: "fl-1" })).row;
  late.setContext(cx);
  late.add(ot({ id: "fl-2", executed_at: T0 + 60000, created_at: T0 + 60040 }));
  const lcl = late.clusterRows().find((x) => x.t === NAME);
  want(l1 && l1.fd === null && lcl && lcl.fd === 1 && lcl.fdw === "2026-10-05", `a print scored before the calendar loaded carries no state, and its cluster takes the first state that comes (${l1 && l1.fd} ${lcl && lcl.fd})`);
  const back = M.createFallBook();
  back.restore(book.dump());
  const bc = back.clusterRows().find((x) => x.t === NAME);
  want(bc && bc.fd === 1 && bc.fdw === "2026-10-05", "a restored book keeps the state");
  const held = M.createFallBook();
  held.open(DAY, T0);
  held.add(ot({ id: "fh-1", executed_at: T0 + 300000, created_at: T0 + 300040 }));
  held.restore(book.dump());
  const hc = held.clusterRows().find((x) => x.t === NAME);
  want(hc && hc.fd === 1 && hc.fdw === "2026-10-05", `a restore into a book that saw the cluster with no calendar takes the saved state (${hc && hc.fd})`);
  const forged = book.dump();
  for (const c of forged.clusters) { c.fd = 7; c.fdw = "<b>"; }
  const fb = M.createFallBook();
  fb.restore(forged);
  want(fb.clusterRows().length > 0 && fb.clusterRows().every((x) => x.fd === null && x.fdw === null), "a saved state that is not a code, or a window that is not a span, is dropped on restore");
  return bad;
}

function othersBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const book = M.createFallBook();
  book.open(DAY, T0);
  book.setContext(ctxOf(40));
  const later = (o, ms) => ({ executed_at: T0 + ms, created_at: T0 + ms + 40, ...o });
  const a = book.add(ot({ id: "ox-a" })).row;
  const b = book.add(ot(later({ id: "ox-b", option_symbol: NAME + "261016C00060000", expiry: "2026-10-16" }, 60000))).row;
  const q = book.add(quiet(later({ id: "ox-q", option_symbol: NAME + "261023C00060000", expiry: "2026-10-23" }, 90000))).row;
  const p = book.add(ot(later({ id: "ox-p", option_symbol: NAME + "261009P00040000", option_type: "put", strike: "40.0000000000", tags: ["ask_side", "bearish"], delta: "-0.20" }, 120000))).row;
  const o = book.add(ot(later({ id: "ox-o", underlying_symbol: "SYA202", option_symbol: "SYA202261016C00060000", expiry: "2026-10-16" }, 150000))).row;
  want([a, b, q, p, o].every(Boolean) && a.s >= 55 && b.s >= 55 && q.s < 55 && p.s >= 55 && o.s >= 55, `three call expiries of one name, two at the flag line and one under it, its puts and another name's calls all score (${[a, b, q, p, o].map((r) => r && r.s).join(" ")})`);
  if (bad.length) return bad;
  const rows = new Map(book.clusterRows().map((r) => [r.ck, r]));
  const ca = rows.get(a.ck), cb = rows.get(b.ck), cq = rows.get(q.ck), cp = rows.get(p.ck), co = rows.get(o.ck);
  want(ca && cb && ca.ox === 1 && ca.oxp === cb.pc && ca.oxf === 0, `a cluster counts the one other expiry of its name and side at the flag line, with its premium (${ca && ca.ox} ${ca && ca.oxp})`);
  want(cb && cb.ox === 1 && cb.oxp === ca.pc, "and that other expiry counts the first");
  want(cq && cq.ox === 2 && cq.oxp === ca.pc + cb.pc, `a cluster under the flag line counts every flagged expiry of its name and side and not itself (${cq && cq.ox})`);
  want(cp && cp.ox === 0 && cp.oxp === 0 && cp.oxf === 0, "the other side of the same name is not counted");
  want(co && co.ox === 0 && co.oxp === 0, "nor is another name");
  const al = new Map(book.alertRows().map((r) => [r.ck, r]));
  want(al.get(a.ck) && al.get(a.ck).ox === 1 && al.get(a.ck).oxp === cb.pc && al.get(p.ck) && al.get(p.ck).ox === 0, "the strong rows carry the same counts");
  const fresh = M.createFallBook();
  fresh.restore(book.dump());
  const fr = fresh.clusterRows().find((r) => r.ck === a.ck);
  want(fr && fr.ox === 1 && fr.oxf === 0, "a restored book counts the same");
  const small = M.createFallBook({ limits: { ...M.FALL_LIMITS, clustersMax: 2 } });
  small.open(DAY, T0);
  small.setContext(ctxOf(40));
  small.add(ot({ id: "sm-a" }));
  small.add(ot(later({ id: "sm-b", option_symbol: NAME + "261016C00060000", expiry: "2026-10-16" }, 60000)));
  small.add(ot(later({ id: "sm-c", option_symbol: NAME + "261030C00060000", expiry: "2026-10-30" }, 90000)));
  const sr = small.clusterRows();
  want(sr.length === 2 && sr.every((r) => r.oxf === 1 && r.ox === 1), `a book that refused a cluster at its cap marks every count as a floor (${sr.map((r) => r.ox + "/" + r.oxf).join(" ")})`);
  const back = M.createFallBook();
  back.restore(small.dump());
  want(back.clusterRows().length === 2 && back.clusterRows().every((r) => r.oxf === 1), "and the mark survives a restore");
  const next = "2026-10-01";
  small.open(next, easternInstant(next, 10 * 60));
  small.add(ot({ id: "sm-d", executed_at: easternInstant(next, 10 * 60), created_at: easternInstant(next, 10 * 60) + 40 }));
  const nr = small.clusterRows();
  want(nr.length === 1 && nr[0].oxf === 0 && nr[0].ox === 0, "a new session starts with no mark");
  return bad;
}

function strikeBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const later = (o, ms) => ({ executed_at: T0 + ms, created_at: T0 + ms + 40, ...o });
  const P1 = ot({ id: "bk-1", strike: "55.0000000000", option_symbol: NAME + "261009C00055000" });
  const P2 = ot(later({ id: "bk-2", strike: "62.5000000000", option_symbol: NAME + "261009C00062500", size: 2000, premium: "160000.00", volume: 2100 }, 60000));
  const P3 = ot(later({ id: "bk-3", strike: "70.0000000000", option_symbol: NAME + "261009C00070000", size: 400, premium: "32000.00", report_flags: [] }, 120000));
  const bookOf = (prints, limits = M.FALL_LIMITS) => {
    const b = M.createFallBook({ limits });
    b.open(DAY, T0);
    b.setContext(ctxOf(40));
    return [b, prints.map((p) => b.add(p).row)];
  };
  const [book, [r1, r2, r3]] = bookOf([P1, P2, P3]);
  want(r1 && r2 && r3 && r1.ck === r2.ck && r2.ck === r3.ck && r2.s > r1.s && r2.s > r3.s, `three prints of one cluster on three strikes, the middle one scoring best (${[r1, r2, r3].map((r) => r && r.s).join(" ")})`);
  if (bad.length) return bad;
  const row = book.clusterRows().find((r) => r.ck === r2.ck);
  want(row && row.bk === 62.5 && row.top === r2.s, `the cluster keeps the strike of its best print beside that print's score (${row && row.bk} ${row && row.top})`);
  const al = book.alertRows().find((r) => r.ck === r2.ck);
  want(al && al.bk === 62.5, `and the strong row carries it (${al && al.bk})`);
  const fresh = M.createFallBook();
  fresh.restore(book.dump());
  const fr = fresh.clusterRows().find((r) => r.ck === r2.ck);
  want(fr && fr.bk === 62.5, `a restored book keeps it (${fr && fr.bk})`);
  const [low] = bookOf([P1]);
  low.restore(book.dump());
  const lr = low.clusterRows().find((r) => r.ck === r2.ck);
  want(lr && lr.bk === 62.5 && lr.n === 4, `a held cluster takes the strike of a better print it is restored with (${lr && lr.bk} ${lr && lr.n})`);
  const [high] = bookOf([P2]);
  const [weak] = bookOf([P3]);
  high.restore(weak.dump());
  const hr = high.clusterRows().find((r) => r.ck === r2.ck);
  want(hr && hr.bk === 62.5, `and keeps its own when the restored print is weaker (${hr && hr.bk})`);
  const [full] = bookOf([P1], { ...M.FALL_LIMITS, clustersMax: 1 });
  full.restore(book.dump());
  const ur = full.clusterRows().find((r) => r.ck === r2.ck);
  want(ur && ur.bk === 62.5 && ur.n === 4 && ur.oxf === 0, `a full book still merges a cluster it already holds, and refuses nothing (${ur && ur.bk} ${ur && ur.n} ${ur && ur.oxf})`);
  const saved = book.dump();
  for (const v of [-5, 0, "62.5", Infinity, null]) {
    const forged = M.createFallBook();
    forged.restore({ ...saved, clusters: saved.clusters.map((c) => ({ ...c, bk: v })) });
    const fv = forged.clusterRows().find((r) => r.ck === r2.ck);
    const kept = (forged.dump().clusters || []).find((c) => c.ck === r2.ck);
    want(fv && fv.bk === null && kept && kept.bk === null, `a saved strike that is not a positive number is restored as none, and saved again as none (${String(v)} -> ${fv && fv.bk}, ${kept && kept.bk})`);
  }
  return bad;
}

const PEER_NAMES = [NAME, "SYA202", "SYB303", "SYC404", "SYD505", "SYE606", "SYF707"];
const PEER_LISTS = [[0, 90, 1, 60, 2, 55, 3, 50, 1, 45], [0, 60], [], [0, 40], [], [0, 70, 1, 66, 2, 62, 3, 58, 4, 54, 6, 50], []];
const peerRel = (o = {}) => [RELATIONS_VERSION, "ok", PREV, PEER_NAMES, PEER_LISTS, ...[]].map((v, i) => (Object.hasOwn(o, i) ? o[i] : v));
const peerCtx = (M, rel = peerRel()) => M.fallContextOf({
  session: PREV, t: [NAME, "SYA202"], ed: [40, null], mcap: [10, null], units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] }, rel,
});

function peersBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const later = (o, ms) => ({ executed_at: T0 + ms, created_at: T0 + ms + 40, ...o });
  const of = (name, o = {}) => ({ underlying_symbol: name, option_symbol: name + "261009C00060000", ...o });
  const put = (name, o = {}) => ({ underlying_symbol: name, option_symbol: name + "261009P00040000", option_type: "put", strike: "40.0000000000", tags: ["ask_side", "bearish"], delta: "-0.20", ...o });
  const book = M.createFallBook();
  book.open(DAY, T0);
  book.setContext(peerCtx(M));
  const a = book.add(ot({ id: "pe-a" })).row;
  const b = book.add(ot(later(of("SYA202", { id: "pe-b" }), 30000))).row;
  const c = book.add(ot(later(put("SYB303", { id: "pe-c" }), 60000))).row;
  const d = book.add(quiet(later(of("SYC404", { id: "pe-d" }), 90000))).row;
  const e = book.add(ot(later(of("SYD505", { id: "pe-e" }), 120000))).row;
  const f = book.add(ot(later(of("SYG808", { id: "pe-f" }), 150000))).row;
  const g = book.add(ot(later(put(NAME, { id: "pe-g" }), 180000))).row;
  const r = [a, b, c, d, e, f, g];
  want(r.every(Boolean) && [a, b, c, e, f, g].every((x) => x.s >= 55) && d.s < 55, `calls on four names, puts on two and one quiet print all score (${r.map((x) => x && x.s).join(" ")})`);
  if (bad.length) return bad;
  const rows = new Map(book.clusterRows().map((x) => [x.ck, x]));
  const at = (x) => rows.get(x.ck) || {};
  const ra = at(a), rb = at(b), rc = at(c), rd = at(d), re = at(e), rf = at(f), rg = at(g);
  want(ra.pk === 3 && ra.pf === 1 && JSON.stringify(ra.pn) === JSON.stringify(["SYA202"]), `a cluster counts its partners beyond the market that have a flagged cluster on its side, by name, itself and a repeat left out (${ra.pk} ${ra.pf} ${JSON.stringify(ra.pn)})`);
  want(rb.pk === 1 && rb.pf === 1 && JSON.stringify(rb.pn) === JSON.stringify([NAME]), `and that partner counts it back (${rb.pk} ${rb.pf} ${JSON.stringify(rb.pn)})`);
  want(rd.pk === 1 && rd.pf === 1 && JSON.stringify(rd.pn) === JSON.stringify([NAME]), `a cluster under the flag line still says which of its partners are flagged (${rd.pk} ${rd.pf})`);
  want(rg.pk === 3 && rg.pf === 1 && JSON.stringify(rg.pn) === JSON.stringify(["SYB303"]), `puts count puts and not calls, a partner's quiet calls not counted at all (${rg.pk} ${rg.pf} ${JSON.stringify(rg.pn)})`);
  want(rc.pk === 0 && rc.pf === 0 && Array.isArray(rc.pn) && rc.pn.length === 0 && re.pk === 0 && re.pf === 0, "a name the relations hold with no partner has none");
  want(rf.pk === null && rf.pf === null && Array.isArray(rf.pn) && rf.pn.length === 0, `a name the relations do not hold is not known, never none (${rf.pk})`);
  const al = new Map(book.alertRows().map((x) => [x.ck, x]));
  want(al.get(a.ck) && al.get(a.ck).pf === 1 && al.get(a.ck).pk === 3 && JSON.stringify(al.get(a.ck).pn) === JSON.stringify(["SYA202"]), "the strong rows carry the same peers");
  const wide = M.createFallBook();
  wide.open(DAY, T0);
  wide.setContext(peerCtx(M));
  const w = wide.add(ot(of("SYE606", { id: "pe-w" }))).row;
  const wr = w && wide.clusterRows().find((x) => x.ck === w.ck);
  want(wr && wr.pk === 5 && wr.pf === 0, `at most five partners are held (${wr && wr.pk})`);
  const blind = M.createFallBook();
  blind.open(DAY, T0);
  blind.setContext(ctxOf(40));
  const z = blind.add(ot({ id: "pe-z" })).row;
  const zr = z && blind.clusterRows().find((x) => x.ck === z.ck);
  want(zr && zr.pk === null && zr.pf === null, "with no relations in the context every peer count is unknown");
  for (const [why, rel] of [["another version", peerRel({ 0: RELATIONS_VERSION + 1 })], ["a thin night", peerRel({ 1: "thin" })], ["partners that do not line up with the names", peerRel({ 4: [[1, 50]] })], ["no relations", null]]) {
    const ctx = peerCtx(M, rel);
    want(ctx.peers === null, `relations of ${why} are not read`);
  }
  return bad;
}

async function peersLoadBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE flows_payload (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
  const put = (id, v) => db.prepare("INSERT OR REPLACE INTO flows_payload (id, payload) VALUES (?, ?)").run(id, typeof v === "string" ? v : JSON.stringify(v));
  put("universe", { sessionDate: PREV, t: [NAME, "SYA202"], cols: { ed: [null, null], mcap: [10, 10] }, units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] } });
  put("relations", { v: RELATIONS_VERSION, status: "ok", sessionDate: PREV, t: PEER_NAMES, p: PEER_LISTS, groups: [], sectors: [] });
  const env = { DB: { prepare: (sql) => ({ first: async () => db.prepare(sql).get() ?? null }) } };
  const load = async () => { try { return await H.loadFallContextFromD1(env); } catch (e) { return { failed: String(e && e.message) }; } };
  const ctx = await load();
  want(ctx && ctx.peers && ctx.peers.session === PREV && ctx.peers.map instanceof Map && JSON.stringify(ctx.peers.map.get(NAME)) === JSON.stringify(["SYA202", "SYB303", "SYC404"]), `the hub reads the nightly relations' partners in the same statement as the universe (${ctx && ctx.peers && JSON.stringify(ctx.peers.map && ctx.peers.map.get(NAME))})`);
  for (const [why, rel] of [["a relations payload that is not JSON", "{not json"], ["relations of another version", { v: RELATIONS_VERSION + 1, status: "ok", t: PEER_NAMES, p: PEER_LISTS }], ["no relations row", null]]) {
    if (rel === null) db.prepare("DELETE FROM flows_payload WHERE id = 'relations'").run();
    else put("relations", rel);
    const c = await load();
    want(c && c.names instanceof Map && c.names.has(NAME) && c.peers === null, `with ${why} the universe still loads and no peer is known`);
  }
  return bad;
}

async function fdaLoadBattery(H, M = REAL) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE flows_payload (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
  const put = (id, v) => db.prepare("INSERT OR REPLACE INTO flows_payload (id, payload) VALUES (?, ?)").run(id, typeof v === "string" ? v : JSON.stringify(v));
  put("universe", { sessionDate: PREV, t: [NAME, "SYA202"], cols: { ed: [null, null], mcap: [10, 10] }, units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] } });
  put("events", { sessionDate: PREV, fda: shapeFdaCalendar([fdaRow(NAME, "2026-10-05")], { sessionDate: PREV }) });
  const env = { DB: { prepare: (sql) => ({ first: async () => db.prepare(sql).get() ?? null }) } };
  const load = async () => { try { return await H.loadFallContextFromD1(env); } catch (e) { return { failed: String(e && e.message) }; } };
  const ctx = await load();
  want(ctx && ctx.names instanceof Map && ctx.names.has(NAME) && ctx.fda && ctx.fda.known === true && ctx.fda.session === PREV && ctx.fda.through === "2027-01-27" && ctx.fda.names.has(NAME), `the hub reads the events payload's FDA calendar and its session in the same statement as the universe (${ctx && ctx.fda && JSON.stringify({ known: ctx.fda.known, session: ctx.fda.session, through: ctx.fda.through })})`);
  want(ctx && ctx.fda && M.catalystBefore(ctx, DAY, NAME, "2026-10-09").state === "within" && M.catalystBefore(ctx, DAY, "SYA202", "2026-10-09").state === "clear", "and the context it builds dates the catalyst");
  for (const [why, ev] of [["an events payload that is not JSON", "{not json"], ["an events payload with no calendar", { sessionDate: PREV }], ["no events row", null]]) {
    if (ev === null) db.prepare("DELETE FROM flows_payload WHERE id = 'events'").run();
    else put("events", ev);
    const c = await load();
    want(c && c.names instanceof Map && c.names.has(NAME) && c.fda && c.fda.known === false && M.catalystBefore(c, DAY, "SYA202", "2026-10-09").state === "unknown", `with ${why} the universe still loads and every name is unknown`);
  }
  db.prepare("DELETE FROM flows_payload WHERE id = 'universe'").run();
  put("events", { sessionDate: PREV, fda: shapeFdaCalendar([fdaRow(NAME, "2026-10-05")], { sessionDate: PREV }) });
  want((await load()) === null, "with no universe row there is no context, as before");
  const r = srig(H, { ctx: fdaCtx(M) });
  const a = r.join();
  await r.run(3);
  r.fake.push("option_trades", ot({ executed_at: r.state.t - 200 }));
  await r.run(2);
  const rows = wfRows(a);
  const row = rows.find((x) => x.t === NAME);
  want(row && row.fd === 1 && row.fdw === "2026-10-05", `the prints the hub sends carry the state (${row && row.fd} ${row && row.fdw})`);
  const meta = wfMeta(a);
  const mc = (meta.clusters || []).find((x) => x.t === NAME);
  want(mc && mc.fd === 1 && mc.fdw === "2026-10-05", `and so does the cluster in the frame's meta (${mc && mc.fd})`);
  return bad;
}

function switchBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  want(M.fallMode({}) === "owner" && M.fallMode({ FLOWS_FALL: "On " }) === "on" && M.fallMode({ FLOWS_FALL: "off" }) === "off" && M.fallMode({ FLOWS_FALL: "yes" }) === "owner", "the page switch is on, off or owner, and anything else is owner");
  want(M.fallOpen({ FLOWS_FALL: "owner" }, true) && !M.fallOpen({ FLOWS_FALL: "owner" }, false) && M.fallOpen({ FLOWS_FALL: "on" }, false) && !M.fallOpen({ FLOWS_FALL: "off" }, true), "owner opens it to owners alone");
  want(M.fallWatch({ FLOWS_FALL_WATCH: "always" }) === "always" && M.fallWatch({}) === "readers" && M.fallWatch({ FLOWS_FALL_WATCH: "alway" }) === "readers", "the stream is always on only when the watch switch says always");
  const env = { FLOWS_FALL: "on", FLOWS_FALL_WATCH: "always" };
  const keep = (m, day = DAY, e = env) => M.fallKeepOf(e, easternInstant(day, m));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  want(M.fallKeepDue(env, T0) === true && same(keep(10 * 60), { topics: ["wf", "nw"], ms: 12 * 60000, early: false }), "the keep-alive is due in the regular session, for twelve minutes of prints and headlines, so one missed five-minute firing does not let the hub stop");
  want(same(keep(7 * 60), { topics: ["wf"], ms: 32 * 60000, early: true }) && keep(6 * 60 + 59) === null, "and from 07:00 ET, two and a half hours before the open, for thirty-two minutes of the Waterfall alone, so one missed quarter-hour firing does not let it stop");
  want(keep(9 * 60 + 29)?.early === true && keep(9 * 60 + 30)?.early === false, "the early keep gives way to the regular one at the open");
  want(M.fallEarly(easternInstant(DAY, 9 * 60)) === true && M.fallEarly(easternInstant(DAY, 9 * 60 + 30)) === false && M.fallEarly(easternInstant(DAY, 6 * 60 + 59)) === false && M.fallEarly(easternInstant(DAY, 7 * 60)) === true, "the early window is from 07:00 ET to the open");
  want(REAL.FALL_RULE.newsBeforeMs + M.FALL_KEEP.early.marginMs === 150 * 60000, "the two hours a cluster's count reads, and half an hour more");
  want(keep(16 * 60 + 5) === null && keep(4 * 60) === null, "nothing after the close or before the early window");
  want(keep(11 * 60, "2026-10-03") === null && keep(8 * 60, "2026-10-03") === null, "nor on a Saturday");
  want(keep(8 * 60, "2026-11-26") === null && keep(10 * 60, "2026-11-26") === null, "nor on a holiday");
  want(keep(7 * 60, "2026-11-27")?.early === true && keep(12 * 60 + 30, "2026-11-27")?.early === false && keep(13 * 60 + 5, "2026-11-27") === null, "and on an early-close day it opens as usual and ends at the early close");
  want(new Date(easternInstant("2026-12-08", 7 * 60)).toISOString().slice(11, 16) === "12:00" && keep(7 * 60, "2026-12-08")?.early === true && keep(6 * 60 + 59, "2026-12-08") === null, "on a winter day the early window opens at 12:00 UTC");
  want(M.fallKeepDue({ ...env, FLOWS_FALL: "off" }, T0) === false && M.fallKeepDue({ FLOWS_FALL: "on" }, T0) === false && keep(8 * 60, DAY, { FLOWS_FALL: "on" }) === null, "nor with the page off or the watch not always");
  return bad;
}

const KEEP_ENV = Object.freeze({ FLOWS_FALL: "on", FLOWS_FALL_WATCH: "always" });

function keepsOfDay(M, jobs, day) {
  const out = [];
  for (const f of dayFirings(cronStrings(), day)) {
    const plan = jobs(f.job);
    const k = plan ? M.fallKeepOf(KEEP_ENV, f.at) : null;
    if (k && !(plan.earlyOnly && !k.early)) out.push({ at: f.at, ms: k.ms, early: k.early, topics: k.topics.slice() });
  }
  return out;
}

function keptOver(keeps, from, to) {
  const spans = keeps.map((k, i) => [k.at, i + 1 < keeps.length ? Math.min(k.at + k.ms, keeps[i + 1].at) : k.at + k.ms]);
  const runs = [];
  for (const [a, b] of spans) {
    const run = runs.at(-1);
    if (run && a <= run[1]) run[1] = Math.max(run[1], b);
    else runs.push([a, b]);
  }
  return runs.some(([a, b]) => a <= from && b >= to);
}

function cronKeepBattery(M, jobs) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const days = [["summer", DAY, 16 * 60], ["winter", "2026-12-08", 16 * 60], ["early close", "2026-11-27", 13 * 60]];
  for (const [label, day, closeMin] of days) {
    const keeps = keepsOfDay(M, jobs, day);
    const from = easternInstant(day, 9 * 60 + 30) - REAL.FALL_RULE.newsBeforeMs;
    const to = easternInstant(day, closeMin);
    want(keeps.length > 0 && keeps[0].at === easternInstant(day, 7 * 60) && keeps[0].early === true, `${label}: the first keep is the 07:00 ET firing, before the open (${keeps[0] && new Date(keeps[0].at).toISOString()})`);
    want(keptOver(keeps, from, to), `${label}: the crons keep the Waterfall from two hours before the open to the close`);
    const open = easternInstant(day, 9 * 60 + 30);
    want(keeps.every((k) => (k.at < open ? k.early && k.topics.join() === "wf" : !k.early && k.topics.join() === "wf,nw")), `${label}: before the open every keep is the Waterfall alone, from the open its prints and headlines`);
    const holes = [];
    for (let i = 0; i < keeps.length; i++) {
      const rest = keeps.filter((_, j) => j !== i);
      if (!keptOver(rest, from, to)) holes.push(new Date(keeps[i].at).toISOString().slice(11, 16));
    }
    want(holes.length === 0, `${label}: and any one firing can be missed with no gap (gaps without ${holes.join(", ")})`);
  }
  want(keepsOfDay(M, jobs, "2026-10-03").length === 0 && keepsOfDay(M, jobs, "2026-11-26").length === 0, "no keep is sent on a Saturday or a holiday");
  return bad;
}

function heardBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const HOUR = 3600000;
  const MIN = 60000;
  const book = (fn, limits = null) => {
    const b = limits ? M.createFallBook({ limits }) : M.createFallBook();
    b.open(DAY, T0);
    b.add(ot({ id: "h-1" }));
    fn(b);
    return b;
  };
  const row = (b) => b.clusterRows().find((x) => x.t === NAME) || {};
  const before = (b) => b.headline({ ts: T0 - 30 * MIN, tickers: [NAME], headline: "Before" });
  const after = (b) => b.headline({ ts: T0 + 14 * MIN, tickers: [NAME], headline: "After" });
  const said = (r) => JSON.stringify({ nb: r.nb, na: r.na ? r.na.min : null, nau: r.nau });

  let r = row(book((b) => { before(b); after(b); }));
  want(r.nb === null && r.na === null && r.nau === 1, "NOT HEARD: headlines held while nobody listened give no count before and no after, never a zero (" + said(r) + ")");
  r = row(book((b) => { b.hear(T0 - 3 * HOUR, 1); before(b); after(b); b.hear(T0 + 30 * MIN, 1); }));
  want(r.nb === 1 && r.na && r.na.min === 14 && r.nau === 0, "HEARD: listening across both stretches gives the count before and the first after (" + said(r) + ")");
  r = row(book((b) => { b.hear(T0 - HOUR, 1); before(b); after(b); b.hear(T0 + 30 * MIN, 1); }));
  want(r.nb === null && r.na && r.na.min === 14 && r.nau === 0, "LATE START: listening that began inside the two hours before leaves that count unknown, and the after known (" + said(r) + ")");
  r = row(book((b) => { b.hear(T0 - 3 * HOUR, 1); b.hear(T0 + 5 * MIN, 1); b.hear(T0 + 6 * MIN, 2); before(b); after(b); b.hear(T0 + 30 * MIN, 2); }));
  want(r.nb === 1 && r.na === null && r.nau === 1, "RECONNECT: a new connection between the first print and the headline after leaves the after unknown, however short the gap (" + said(r) + ")");
  r = row(book((b) => { b.hear(T0 - 3 * HOUR, 1); before(b); b.hear(T0 + 60 * MIN, 1); }));
  want(r.nb === 1 && r.na === null && r.nau === 0, "NONE AFTER: listening up to the last beat with no headline after is none after (" + said(r) + ")");
  r = row(book((b) => { b.hear(T0 - 3 * HOUR, 1); b.hear(T0 - 10 * MIN, 1); before(b); }));
  want(r.nb === null && r.na === null && r.nau === 1, "STOPPED: listening that stopped before the first print says nothing of either stretch (" + said(r) + ")");
  r = row(book((b) => { b.hear(T0 - 3 * HOUR, 7); b.hear(T0 + 2 * HOUR, 7); before(b); after(b); }));
  want(r.nb === 1 && r.na && r.na.min === 14, "ONE CONNECTION: beats far apart on one connection are one stretch of listening (" + said(r) + ")");

  const live = book((b) => { b.hear(T0 - 3 * HOUR, 1); before(b); b.hear(T0 + 5 * MIN, 1); });
  const saved = JSON.parse(JSON.stringify(live.newsDump()));
  want(saved.rows.some((x) => x[1] === NAME && x[2] === "Before") && saved.heard.length === 1 && saved.heard[0][0] === T0 - 3 * HOUR && saved.heard[0][1] === T0 + 5 * MIN, "SAVE: the book's headlines and its stretch of listening are saved together");
  const back = M.createFallBook();
  back.open(DAY, T0);
  back.add(ot({ id: "h-1" }));
  want(back.newsRestore(saved) === true, "and restored");
  back.hear(T0 + 6 * MIN, 9);
  after(back);
  back.hear(T0 + 30 * MIN, 9);
  r = row(back);
  want(r.nb === 1, "RESTART: the restored headlines and listening keep the count before (" + said(r) + ")");
  want(r.na === null && r.nau === 1 && back.heard().length === 2, "and the after across the restart is unknown, the gap a minute long and never bridged (" + said(r) + ", " + JSON.stringify(back.heard()) + ")");
  const late = M.createFallBook();
  late.open(DAY, T0);
  late.add(ot({ id: "h-1" }));
  late.hear(T0 + 6 * MIN, 9);
  late.newsRestore(saved);
  after(late);
  late.hear(T0 + 30 * MIN, 9);
  r = row(late);
  want(r.nb === 1 && r.na === null && r.nau === 1 && late.heard().length === 2, "RESTORED LATE: a save restored after the new connection's first beat is never joined to it (" + said(r) + ", " + JSON.stringify(late.heard()) + ")");
  want(M.createFallBook().newsRestore({ v: 2, rows: [], heard: [] }) === false && M.createFallBook().newsRestore(null) === false, "a save of another version, or none, restores nothing");

  r = row(book((b) => { b.hear(T0 - 3 * HOUR, 1); for (let i = 0; i < 21; i++) b.headline({ ts: T0 - 100 * MIN + i * MIN, tickers: [NAME], headline: "H" + i }); b.hear(T0 + 30 * MIN, 1); }));
  want(r.nb === null && r.nau === 0, "CUT: a name whose headline in the two hours before was dropped by the per-name limit has no count before (" + said(r) + ")");
  r = row(book((b) => { b.hear(T0 - 3 * HOUR, 1); b.headline({ ts: T0 - 50 * MIN, tickers: ["SYA202"], headline: "Other" }); b.headline({ ts: T0 - 40 * MIN, tickers: [NAME], headline: "Skipped" }); b.hear(T0 + 30 * MIN, 1); }, { ...M.FALL_LIMITS, newsNames: 1 }));
  want(r.nb === null && r.na === null && r.nau === 1, "FULL: a name left out because the book held as many names as it may says nothing of either stretch (" + said(r) + ")");

  const many = M.createFallBook();
  many.hear(T0 - 5 * HOUR, 1);
  const N = M.FALL_HEARD.keep + 5;
  for (let i = 0; i < N; i++) many.headline({ ts: T0 - 90 * MIN + i * 1000, tickers: ["SYB" + (100 + (i % 600))], headline: "N" + i });
  many.hear(T0 + 30 * MIN, 1);
  const d = JSON.parse(JSON.stringify(many.newsDump()));
  want(d.rows.length === M.FALL_HEARD.keep && d.floor === T0 - 90 * MIN + 4000, "FLOOR: the save keeps the newest headlines it may and names the newest it left out (" + d.rows.length + ", " + (d.floor - T0) + ")");
  const kept = M.createFallBook();
  kept.open(DAY, T0);
  kept.add(ot({ id: "h-1" }));
  kept.newsRestore(d);
  r = row(kept);
  want(kept.heard().length === 1 && kept.heard()[0][0] === d.floor + 1 && r.nb === null, "and a restore claims no listening at or before it, so a count over it is unknown (" + JSON.stringify(kept.heard()) + ", " + said(r) + ")");
  return bad;
}

async function heardHubBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const store = memoryStore();
  const open = easternInstant(DAY, 9 * 60 + 30);
  const r = srig(H, { store, ctx: ctxOf(), start: open });
  r.join(["wf"]);
  await r.run(3);
  await r.run(2 * 3600 + 15 * 60, 60000);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + "Z";
  r.fake.push("news", socketNews("A headline before", iso(r.state.t - 30 * 60000), [NAME]));
  await r.run(2);
  const first = r.state.t;
  r.fake.push("option_trades", ot({ executed_at: first, created_at: first + 40 }));
  await r.run(65, 1000);
  const savedNews = store.map.get(REAL.FALL_STORE.news + DAY);
  want(savedNews && savedNews.session === DAY && savedNews.news && savedNews.news.rows.some((x) => x[1] === NAME && x[2] === "A headline before"), "SAVE: the hub saves the book's headlines under their own key");
  want(savedNews && savedNews.news && savedNews.news.heard.length >= 1 && savedNews.news.heard[0][0] <= open + 4000 && savedNews.news.heard.at(-1)[1] >= first, "with the stretch it listened over, from the first acknowledged beat to the save (" + JSON.stringify(savedNews && savedNews.news && savedNews.news.heard) + ")");
  const day1 = await r.hub.fallDay();
  const c1 = (day1.alerts || []).find((x) => x.t === NAME) || {};
  want(c1.nb === 1 && c1.na === null && c1.nau === 0, "LIVE: the strong cluster counts the headline before, and none after while listening (" + JSON.stringify({ nb: c1.nb, na: c1.na, nau: c1.nau }) + ")");

  const r2 = srig(H, { store, ctx: ctxOf(), start: r.state.t + 2 * 60000 });
  r2.join(["wf"]);
  await r2.run(3);
  r2.fake.push("news", socketNews("A headline after the restart", iso(r2.state.t), [NAME]));
  await r2.run(3);
  const day2 = await r2.hub.fallDay();
  const c2 = (day2.alerts || []).find((x) => x.t === NAME) || {};
  want(c2.nb === 1, "RESTART: a hub that restarts restores the headlines and the listening, so the count before stands (" + JSON.stringify({ nb: c2.nb, na: c2.na, nau: c2.nau }) + ")");
  want(c2.na === null && c2.nau === 1, "and a headline after it, across the restart, is not called the first after");

  const r3 = srig(H, { ctx: ctxOf(), start: first + 10 * 60000 });
  const day3 = await r3.hub.fallDay();
  want(!day3.alerts || !day3.alerts.length || day3.alerts.every((x) => x.nb === null), "a hub with nothing saved claims no count");
  return bad;
}

async function earlyHubBattery(H, M = REAL, jobs = ROUTES.keepOfJob) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const keeps = keepsOfDay(M, jobs, DAY);
  const hours = { FLOWS_RT_SOCKET_HOURS: "session" };
  const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + "Z";
  const walker = (rig) => async (to) => {
    while (rig.state.t < to) {
      for (const k of keeps) if (k.at === rig.state.t) rig.hub.keep(k.topics, k.ms, k.at);
      await rig.run(60, 60000);
    }
  };
  const r = srig(H, { ctx: ctxOf(), start: easternInstant(DAY, 6 * 60 + 50), env: hours });
  const walk = walker(r);
  await walk(easternInstant(DAY, 6 * 60 + 59));
  want(r.fake.connectCalls === 0, "BEFORE THE WINDOW: nothing is joined before 07:00 ET");
  await walk(easternInstant(DAY, 8 * 60));
  r.fake.push("news", socketNews("A headline before the open", iso(r.state.t), [NAME]));
  await walk(easternInstant(DAY, 9 * 60 + 29));
  const before = r.fake.conns.filter((c) => c.state === "open");
  want(before.length === 1 && [...before[0].joined].join() === "news", "EARLY: before the open the Waterfall's connection holds the headlines channel alone (" + JSON.stringify(before.map((c) => [...c.joined])) + ")");
  want(!r.fake.joins.includes("option_trades"), "and the all-names prints are not joined before the open");
  want(r.fake.connectCalls === 1, "on one connection, held from 07:00 ET (" + r.fake.connectCalls + " connects)");
  want(r.hub.status().fall.early === true, "the rail's status says it is listening early");
  await walk(easternInstant(DAY, 9 * 60 + 32));
  want(before.length === 1 && before[0].state === "open" && before[0].joined.has("option_trades"), "OPEN: at the open the prints join that same connection");
  want(r.hub.status().fall.early === false, "and the status no longer says early");
  const first = r.state.t;
  r.fake.push("option_trades", ot({ id: "p-early", executed_at: first, created_at: first + 40 }));
  await r.run(65, 1000);
  const dump = r.hub.upstream.fallNewsDump();
  const heard = dump ? dump.heard : [];
  want(heard.length === 1 && heard[0][0] <= easternInstant(DAY, 7 * 60 + 2) && heard[0][1] >= first, "ONE STRETCH: the listening runs from 07:00 ET through the open as one stretch (" + JSON.stringify(heard) + ")");
  const day = await r.hub.fallDay();
  const c = (day.alerts || []).find((x) => x.t === NAME) || {};
  want(c.nb === 1 && c.na === null && c.nau === 0, "COUNT: a strong cluster two minutes after the open counts the headline at 08:00 in the two hours before it (" + JSON.stringify({ nb: c.nb, na: c.na, nau: c.nau }) + ")");

  const m = srig(H, { ctx: ctxOf(), start: easternInstant(DAY, 8 * 60), env: hours });
  m.join(["px"]);
  await m.run(30, 1000);
  want(!m.fake.joins.includes("news") && m.hub.status().fall.early === false, "MEMBERS: a member's prices before the open do not open the Waterfall's headlines");

  const q = srig(H, { ctx: ctxOf(), start: easternInstant(DAY, 6 * 60 + 50) });
  const qwalk = walker(q);
  await qwalk(easternInstant(DAY, 8 * 60));
  q.fake.push("news", socketNews("A headline nobody heard", iso(q.state.t), [NAME]));
  await qwalk(easternInstant(DAY, 9 * 60 + 32));
  want(q.fake.times.length > 0 && q.fake.times.every((t) => t >= easternInstant(DAY, 9 * 60 + 30)), "REGULAR HOURS ONLY: with the feed's connection held to the regular session nothing is joined before the open (" + q.fake.times.map((t) => new Date(t).toISOString().slice(11, 16)).join(",") + ")");
  q.fake.push("option_trades", ot({ id: "p-late", executed_at: q.state.t, created_at: q.state.t + 40 }));
  await q.run(65, 1000);
  const qd = await q.hub.fallDay();
  const qc = (qd.alerts || []).find((x) => x.t === NAME) || {};
  want(qc.nb === null, "and the cluster just after the open has no count before it, never zero (" + JSON.stringify({ nb: qc.nb }) + ")");
  return bad;
}

{
  deep(leafBattery(REAL), [], "the waterfall leaf sorts every print into one bucket, scores the informed shape by its stated components and keeps clusters, headlines and a restorable book");
  deep(heardBattery(REAL), [], "and says what headlines came before and after a cluster only over the stretches it was listening, kept across a restart");
  deep(switchBattery(REAL), [], "and its switches");
  deep(normBattery(REAL), [], "and each scored print and cluster is set against the name's own past: its typical daily move over the sessions left, and its 30-day implied volatility and percentile at the last close");
  deep(fdaBattery(REAL), [], "and each scored print and cluster says whether the FDA calendar dates a drug catalyst for its name inside the option's life, only overlaps it, rules one out, or cannot say");
  deep(othersBattery(REAL), [], "and each cluster counts the other expiries of its name and side at the flag line, with their premium, as a floor once the book has refused a cluster");
  deep(strikeBattery(REAL), [], "and each cluster keeps the strike of its best print, through the strong rows, a restore and a merge, and none for a saved strike that is not a positive number");
  deep(peersBattery(REAL), [], "and each cluster counts the names that move most with it beyond the market that have a flagged cluster on its side, by name, and none when the relations do not hold the name");
  deep(REAL.FALL_FUNNEL, ["unshaped", "other-day", "leg", "adjusted", "extended", "fund", "small", "not-bought", "not-otm", "tenor", "seasoned", "report", "duplicate", "pass"], "the funnel's buckets, in the order the gates are tried");
  deep(Object.values(REAL.FALL_RULE.weights).reduce((a, b) => a + b, 0).toFixed(12), "1.000000000000", "the weights sum to one");
  ok(RT.RT_TOPIC_KEYS.includes("wf") && RT.RT_SOCKET_ONLY.includes("wf") && !RT.RT_DEFAULT_TOPICS.includes("wf"), "the waterfall is a socket-only topic asked for by name");
  deep(RT.RT_UPSTREAM.wf.channels, ["option_trades"], "its channel is the feed's all-names prints channel");
  deep(SOCK.wantChannels({ topics: new Set(["wf"]) }).map((w) => w.channel), ["option_trades"], "and the socket joins it once");
  eq(RT.RT_TOPICS.wf.rowMax, REAL.FALL_LIMITS.rowsMax, "the hub keeps the session's newest flagged prints up to the leaf's limit");
}

const ROSTER = () => ({ clock: null, boards: { long: { rows: [] }, short: { rows: [] }, watch: { rows: [] } }, focus: null });

function memoryStore() {
  const map = new Map();
  return {
    map,
    get: async (k) => (map.has(k) ? JSON.parse(JSON.stringify(map.get(k))) : undefined),
    put: async (k, v) => { map.set(k, JSON.parse(JSON.stringify(v))); },
    delete: async (k) => map.delete(k),
  };
}

function srig(H, { start = T0, env = {}, store = null, ctx = null, noteFall = null, loadFallRepeat = null } = {}) {
  const state = { t: start };
  const vendor = createFakeVendor({ session: DAY, clock: () => state.t });
  const fake = createFakeVendorSocket({ clock: () => state.t });
  const timers = createVirtualTimers(() => state.t);
  const open = [];
  const hub = H.createHub({
    env: { FLOWS_RT_MODE: "on", FLOWS_RT_AUDIENCE: "owner", FLOWS_RT_UPSTREAM: "socket", UW_API_KEY: SKEY, UW_BASE: "http://uw.test", FLOWS_FALL: "on", FLOWS_FALL_WATCH: "always", ...env },
    now: () => state.t, fetchImpl: fetchFor(vendor), connect: fake.connect, timers, random: () => 0.5, log: () => {},
    host: { sockets: () => open.filter((s) => s.readyState === 1), wake() {}, ...(store ? { store } : {}) },
    loadRoster: async () => ROSTER(), loadFallContext: async () => ctx, noteFall, loadFallRepeat,
  });
  const join = (topics = ["wf"]) => {
    const ws = {
      readyState: 1, att: null, sent: [], exp: Date.now() + 3600e3,
      send(text) { ws.sent.push(JSON.parse(text)); },
      close() { ws.readyState = 3; },
      serializeAttachment(a) { ws.att = JSON.parse(JSON.stringify(a)); },
      deserializeAttachment() { return ws.att; },
    };
    open.push(ws);
    hub.admit(ws, { u: "anilkaya", exp: ws.exp, uep: null, topics, f: null });
    return ws;
  };
  const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const run = async (seconds, stepMs = 250) => {
    for (let i = 0; i < seconds * 1000 / stepMs; i++) {
      await hub.tick();
      await settle();
      state.t += stepMs;
      timers.fire(state.t);
      await settle();
    }
  };
  return { hub, state, fake, join, run };
}

const wfRows = (ws) => ws.sent.filter((f) => f.k === "wf").flatMap((f) => f.rows);
const wfMeta = (ws) => (ws.sent.filter((f) => f.k === "wf").at(-1) || {}).meta || {};

async function hubBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const store = memoryStore();
  const r = srig(H, { store, ctx: ctxOf() });
  const a = r.join();
  const other = r.join(["nw"]);
  await r.run(3);
  want(r.fake.joined().includes("option_trades"), "a member on the waterfall makes the hub join the all-names prints channel");
  const carriers = r.fake.conns.filter((c) => c.state === "open" && c.joined.has("option_trades"));
  want(carriers.length === 1 && [...carriers[0].joined].every((ch) => ch === "option_trades" || ch === "news"), `on a connection of its own, which carries the prints and the headlines alone (${carriers.map((c) => [...c.joined].join("+")).join(" | ")})`);
  want(r.fake.conns.filter((c) => c.state === "open").length === 2, "beside the members' own connection");
  r.fake.push("option_trades", ot({ executed_at: r.state.t - 200 }));
  r.fake.push("option_trades", quiet({ executed_at: r.state.t - 150 }));
  r.fake.push("option_trades", ot({ id: "f-1", tags: ["ask_side", "etf"], executed_at: r.state.t - 100 }));
  await r.run(2);
  const rows = wfRows(a);
  want(rows.some((x) => x.id === "p-1" && (x.lv === "flag" || x.lv === "strong")), `the flagged print reaches the member (${rows.map((x) => x.id + ":" + x.lv).join(",")})`);
  want(!rows.some((x) => x.id === "q-1"), "an ordinary print that passes the gates is counted but not sent");
  want(!rows.some((x) => x.id === "f-1"), "a fund's print is never sent");
  const flaggedRow = rows.find((x) => x.id === "p-1");
  want(flaggedRow && flaggedRow.c[3] !== null, "the name's market cap from the nightly universe gives the flag its reach");
  const meta = wfMeta(a);
  want(meta.funnel && meta.funnel.pass === 2 && meta.funnel.fund === 1, `the frame carries the funnel (${JSON.stringify(meta.funnel)})`);
  want(Array.isArray(meta.clusters) && meta.clusters.some((c) => c.t === NAME), "and the session's clusters");
  const fr = a.sent.filter((f) => f.k === "wf").at(-1);
  want(fr && fr.fresh && fr.fresh.state === "live", `the waterfall is live while the channel is acknowledged and carrying prints (${fr && fr.fresh && fr.fresh.state})`);
  await r.run(65, 1000);
  const savedKey = REAL.FALL_STORE.prefix + DAY;
  want(store.map.has(savedKey) && store.map.get(savedKey).rows.some((x) => x.id === "p-1"), "the session's flags are saved to the object's own storage within a minute");
  want(Array.isArray(store.map.get(REAL.FALL_STORE.index)) && store.map.get(REAL.FALL_STORE.index).includes(DAY), "and the saved sessions are indexed");

  const st = r.hub.status().upstream.socket;
  want(st.firehose && st.firehose.connected === true && st.firehose.joined === 2 && st.firehose.messages >= 3, `the status names the firehose connection and what it carried (${JSON.stringify(st.firehose && { c: st.firehose.connected, j: st.firehose.joined, m: st.firehose.messages })})`);
  want(st.fall && st.fall.read === 3 && st.fall.funnel.pass === 2, "and the book's own count of the prints it read");
  const mainBefore = r.fake.conns.filter((c) => c.state === "open" && !c.joined.has("option_trades"));
  a.close();
  await r.run(3);
  want(!r.fake.joined().includes("option_trades"), "once nobody reads the waterfall its connection is closed at once, the only way to leave a channel the feed has no leave for");
  want(mainBefore.length === 1 && mainBefore[0].state === "open" && mainBefore[0].joined.has("news"), "while the members' own connection stays open with the other member's channel");
  other.close();

  const k = srig(H, {});
  const kept = k.hub.keep(["wf", "nw", "px"], 7 * 60 * 1000, k.state.t);
  want(kept.kept === true, "the keep-alive is accepted with the watch switch on always");
  await k.run(3);
  const joined = k.fake.joined();
  want(joined.includes("option_trades") && joined.includes("news") && !joined.some((c) => c.startsWith("price:")), `with no reader at all the hub joins the prints and the headlines, and only those (${joined.join(",")})`);
  await k.run(7 * 60 + 15, 1000);
  want(k.fake.openCount() === 0, "and lets the connection go once the keep-alive lapses");
  const off = srig(H, { env: { FLOWS_FALL_WATCH: "readers" } });
  want(off.hub.keep(["wf"], 60000, off.state.t).kept === false, "the keep-alive is refused unless the watch is always");

  const late = srig(H, { start: easternInstant(DAY, 16 * 60 + 30), env: { FLOWS_RT_SOCKET_HOURS: "session" } });
  const lateWs = late.join(["wf", "nw"]);
  await late.run(3);
  want(late.fake.joined().includes("news"), "after the close the socket stays open for the session's other channels");
  want(!late.fake.joined().includes("option_trades"), "but the firehose is not joined, whoever asks");
  const lf = lateWs.sent.filter((f) => f.k === "wf").at(-1) || (lateWs.sent.find((f) => f.k === "ctl" && f.t === "hello") || { rows: [] }).rows.find((f) => f && f.k === "wf");
  want(lf && lf.fresh && lf.fresh.state === "closed", `and the waterfall says the market is closed (${lf && lf.fresh && lf.fresh.state})`);

  const r2 = srig(H, { store });
  const b = r2.join();
  await r2.run(3);
  const restored = wfRows(b).concat(...b.sent.filter((f) => f.k === "ctl" && f.t === "hello").map((h) => (h.rows || []).filter((x) => x && x.k === "wf").flatMap((x) => x.rows)));
  want(restored.some((x) => x.id === "p-1"), "a hub that restarts in the session restores the flags it saved");
  r2.fake.push("option_trades", ot({ executed_at: r2.state.t - 100 }));
  await r2.run(6);
  const m2 = wfMeta(b);
  want(m2.funnel && m2.funnel.duplicate >= 1 && m2.funnel.pass === 2, `and the funnel it had, so a print sent again is a duplicate (${JSON.stringify(m2.funnel)})`);

  const r3 = srig(H, { store, start: easternInstant(DAY, 17 * 60) });
  const snap = await r3.hub.snap(["wf"]);
  const wf = snap.frames.find((f) => f.k === "wf");
  want(wf && wf.rows.some((x) => x.id === "p-1"), "after the close a snapshot still gives the session's flags from storage");

  const r4 = srig(H, { store, start: easternInstant(DAY, 17 * 60), env: { FLOWS_RT_SOCKET_HOURS: "session" } });
  const c = r4.join(["wf", "nw"]);
  await r4.run(2);
  want(wfRows(c).some((x) => x.id === "p-1"), "and a member who opens the page after the close is sent them over the socket");
  want(c.sent.some((f) => f.k === "ctl" && f.t === "resync" && Array.isArray(f.meta && f.meta.k) && f.meta.k.includes("wf")), "announced as a resync of the waterfall alone, so the page takes the stored rows whole");
  const newsOnly = r4.join(["nw"]);
  await r4.run(1);
  want(!wfRows(newsOnly).length, "while a member who did not ask for the waterfall is sent none of it");

  const r5 = srig(H, { store, ctx: ctxOf() });
  r5.hub.keep(["wf", "nw"], 7 * 60 * 1000, r5.state.t);
  await r5.run(3);
  r5.fake.push("option_trades", ot({ id: "p-2", executed_at: r5.state.t - 100 }));
  await r5.run(65, 1000);
  const again = store.map.get(savedKey);
  const ids = again && Array.isArray(again.rows) ? again.rows.map((x) => x.id) : [];
  want(ids.includes("p-1") && ids.includes("p-2"), `a hub that restarts with no reader, kept on by the cron alone, takes up the saved flags before it saves again (${ids.join(",")})`);
  return bad;
}

{
  deep(await hubBattery(HUB), [], "the hub joins the prints channel for the waterfall in the regular session, sends flagged prints only, keeps it on with no reader while the watch is always, leaves it when nobody needs it, and saves and restores the session's flags");
}

const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const notesIn = (ws) => wfMeta(ws).notes || [];

async function noteBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const asked = [];
  const pending = [];
  const noteFall = (facts) => {
    asked.push(facts);
    return new Promise((res) => pending.push(() => res({ by: "model", raw: "{{ticker}} {{right}} prints drew {{premium}} in {{prints}} prints.",
      text: facts.slots.ticker + " call prints drew " + facts.slots.premium + " in " + facts.slots.prints + " prints.", modelName: "Test model", guard: null })));
  };
  const store = memoryStore();
  const r = srig(H, { store, ctx: ctxOf(), noteFall });
  const a = r.join();
  await r.run(3);
  r.fake.push("option_trades", ot({ executed_at: r.state.t - 200 }));
  await r.run(2);
  want(asked.length === 1 && asked[0].ck === NAME + "|c|2026-10-09", `a cluster at the strong line is put to the Neuron once (${asked.map((f) => f.ck).join(",")})`);
  want(asked[0] && asked[0].slots.ticker === NAME && asked[0].slots.premium === "$40.0K" && asked[0].again === false, `with its figures as slots the site prints (${asked[0] && asked[0].slots.premium})`);
  await r.run(3);
  want(asked.length === 1, "and not asked again while that note is in flight");
  const before = a.sent.length;
  pending.shift()();
  await flush();
  const pushed = a.sent.slice(before).filter((f) => f.k === "wf");
  want(pushed.some((f) => f.meta && Array.isArray(f.meta.notes) && f.meta.notes.some((n) => n.by === "model" && n.text.startsWith(NAME + " call prints drew $40.0K"))), "the note reaches the member at once, in the frame's own meta");
  await r.run(6);
  const kept = notesIn(a);
  want(kept.length === 1 && kept[0].ck === NAME + "|c|2026-10-09" && kept[0].model === "Test model" && kept[0].k === 1, `and stays on every later frame (${kept.length})`);
  r.fake.push("option_trades", ot({ id: "p-2", executed_at: r.state.t - 100 }));
  await r.run(3);
  want(asked.length === 2 && asked[1].again === true && asked[1].pc === 2 * asked[0].pc, `a cluster whose premium has doubled is put to the Neuron a second time (${asked.length})`);
  pending.shift()();
  await flush();
  r.fake.push("option_trades", ot({ id: "p-3", executed_at: r.state.t - 100, size: 2000, premium: "160000.00" }));
  await r.run(4);
  want(asked.length === 2, "but never a third");
  const st = r.hub.status().fall.notes;
  want(st.asked === 2 && st.model === 2 && st.held === 1 && st.busy === false, `the status counts the notes (${JSON.stringify(st)})`);
  await r.run(65, 1000);
  const saved = store.map.get(REAL.FALL_STORE.prefix + DAY);
  want(saved && Array.isArray(saved.notes) && saved.notes.length === 1 && saved.notes[0].k === 2, "the notes are saved with the session's book");

  const asked2 = [];
  const r2 = srig(H, { store, ctx: ctxOf(), noteFall: (f) => { asked2.push(f); return Promise.resolve(null); } });
  const b = r2.join();
  await r2.run(4);
  want(notesIn(b).some((n) => n.ck === NAME + "|c|2026-10-09" && n.k === 2), "a hub that restarts restores the notes and sends them");
  want(asked2.length === 0, "and asks nothing again for a cluster that already has its notes");

  const thrown = srig(H, { ctx: ctxOf(), noteFall: () => { throw new Error("model down"); } });
  const c = thrown.join();
  await thrown.run(3);
  thrown.fake.push("option_trades", ot({ executed_at: thrown.state.t - 200 }));
  await thrown.run(3);
  await flush();
  const rn = notesIn(c);
  want(rn.length === 1 && rn[0].by === "rule" && rn[0].text.startsWith("A call print on " + NAME), `a model that fails leaves the rule's own note (${rn.map((n) => n.by + ":" + n.text.slice(0, 30)).join("|")})`);
  want(thrown.hub.status().fall.notes.failed === 1 && thrown.hub.status().fall.notes.rule === 1, "and is counted as failed");

  const quietAsked = [];
  const off = srig(H, { ctx: ctxOf(), env: { FLOWS_FALL_NOTE: "off" }, noteFall: (f) => { quietAsked.push(f); return Promise.resolve(null); } });
  const d = off.join();
  await off.run(3);
  off.fake.push("option_trades", ot({ executed_at: off.state.t - 200 }));
  await off.run(4);
  want(quietAsked.length === 0 && notesIn(d).length === 0, "with the note switch off nothing is asked and no note is sent");

  const lateStore = memoryStore();
  const early = srig(H, { store: lateStore, ctx: ctxOf(), env: { FLOWS_FALL_NOTE: "off" } });
  early.join();
  await early.run(3);
  early.fake.push("option_trades", ot({ executed_at: early.state.t - 200 }));
  await early.run(65, 1000);
  const lateAsked = [];
  const late = srig(H, { store: lateStore, ctx: ctxOf(), start: easternInstant(DAY, 16 * 60 + 30), env: { FLOWS_RT_SOCKET_HOURS: "session" }, noteFall: (f) => { lateAsked.push(f); return Promise.resolve(null); } });
  late.join(["wf", "nw"]);
  await late.run(4);
  want(lateAsked.length === 0, "after the close a restored strong cluster is not put to the Neuron");
  return bad;
}

{
  deep(await noteBattery(HUB), [], "the hub puts each strong cluster to the Neuron once, once more when its premium doubles, one at a time, pushes the note at once and on every later frame, saves and restores it, falls back to the rule's note, and asks nothing when the switch is off or the session has closed");
}

const REPEAT_INDEX = repeatIndex([
  { session: "2026-09-29", cut: 0, clusters: [{ t: NAME, r: "c" }] },
  { session: "2026-09-28", cut: 0, clusters: [{ t: NAME, r: "p" }] },
]);

async function repeatHubBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const asked = [];
  let loads = 0;
  const r = srig(H, { ctx: ctxOf(), noteFall: (f) => { asked.push(f); return Promise.resolve(null); }, loadFallRepeat: async () => { loads++; return REPEAT_INDEX; } });
  const a = r.join();
  await r.run(3);
  r.fake.push("option_trades", ot({ executed_at: r.state.t - 200 }));
  await r.run(3);
  await flush();
  want(asked.length === 1 && asked[0].slots.keptStrong === "1 of the 2 kept sessions before this one" && asked[0].slots.keptDays === "Sep 29" && asked[0].repeat && asked[0].repeat.of === 2,
    "REPEAT: a strong cluster is put to the Neuron with the kept sessions in which its name and right were strong (" + JSON.stringify(asked[0] && { k: asked[0].slots.keptStrong, d: asked[0].slots.keptDays }) + ")");
  const said = notesIn(a);
  want(said.length === 1 && said[0].by === "rule" && said[0].text.endsWith(NAME + " calls were also strong in 1 of the 2 kept sessions before this one: Sep 29."), "and the rule's note the member is sent says so (" + (said[0] && said[0].text.slice(-90)) + ")");
  await r.run(330, 1000);
  want(loads === 1, "the index is read once for the session, also past the five minutes a failed read waits (" + loads + " reads)");
  const st = r.hub.status().fall.repeat;
  want(st && st.session === DAY && st.kept === 2, "the status names the session it was read for and how many sessions it keeps (" + JSON.stringify(st) + ")");

  const asked2 = [];
  let tries = 0;
  const f2 = srig(H, { ctx: ctxOf(), noteFall: (f) => { asked2.push(f); return Promise.resolve(null); }, loadFallRepeat: async () => { tries++; if (tries === 1) throw new Error("store down"); return REPEAT_INDEX; } });
  f2.join();
  await f2.run(3);
  f2.fake.push("option_trades", ot({ executed_at: f2.state.t - 200 }));
  await f2.run(3);
  await flush();
  want(asked2.length === 1 && !("keptStrong" in asked2[0].slots) && asked2[0].repeat === null, "a read that fails leaves the note without a repeat, never a guess");
  await f2.run(200, 1000);
  want(tries === 1, "and is not read again at once (" + tries + " reads)");
  await f2.run(120, 1000);
  want(tries === 2 && f2.hub.status().fall.repeat.session === DAY, "but again after five minutes (" + tries + " reads)");

  let junk = 0;
  const g = srig(H, { ctx: ctxOf(), noteFall: () => Promise.resolve(null), loadFallRepeat: async () => { junk++; return { v: 9, sessions: "x" }; } });
  g.join();
  await g.run(4);
  want(junk === 1 && g.hub.status().fall.repeat.session === null && g.hub.status().fall.repeat.kept === null, "an index that does not read is refused and nothing is kept for the session");

  const none = srig(H, { ctx: ctxOf(), noteFall: () => Promise.resolve(null) });
  none.join();
  await none.run(3);
  want(none.hub.status().fall.repeat.session === null, "and a hub with no loader keeps none");
  return bad;
}

{
  deep(await repeatHubBattery(HUB), [], "the hub reads the kept sessions' repeat index once a session, hands each strong cluster's note how often its name and right were strong before, keeps no guess when the read fails or does not read, and reads again after five minutes");
}

const REPEAT_HUB_PLANTS = [
  { id: "repeat-never-read", transforms: [["      this.ensureFallRepeat(now, session);\n", ""]] },
  { id: "repeat-read-every-tick", transforms: [[" || this.fallRepeatFor === session) return;", ") return;"]] },
  { id: "repeat-retried-at-once", transforms: [["    if (this.fallRepeatTried.session === session && now - this.fallRepeatTried.at < FALL_REPEAT_RETRY_MS * this.cfg.scale) return;\n", ""]] },
  { id: "repeat-never-retried", transforms: [["now - this.fallRepeatTried.at < FALL_REPEAT_RETRY_MS * this.cfg.scale) return;", "true) return;"]] },
  { id: "unreadable-index-kept", transforms: [["        if (!index) throw new Error(\"unreadable\");\n", ""]] },
  { id: "repeat-not-handed-to-the-note", transforms: [["again: prev !== null, repeat });", "again: prev !== null });"]] },
];

function routeBattery(R) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const asked = (topics) => ({ ok: true, topics, dropped: null });
  want(JSON.stringify(R.gateFall(asked(["wf"]), false)) === JSON.stringify({ ok: false }), "a member the page is closed to cannot ask for the waterfall alone");
  const mixed = R.gateFall(asked(["px", "wf"]), false);
  want(mixed.ok && JSON.stringify(mixed.topics) === JSON.stringify(["px"]) && mixed.dropped === "wf", "and asking for it beside other topics drops it and says so");
  const both = R.gateFall({ ok: true, topics: ["px", "wf"], dropped: "ht" }, false);
  want(both.dropped === "ht,wf", "beside a dropped halts topic too");
  want(R.gateFall(asked(["wf"]), true).topics.join() === "wf", "an admitted reader keeps it");
  want(JSON.stringify(R.gateFall(asked(["wn"]), false)) === JSON.stringify({ ok: false }), "a member the page is closed to cannot ask for its strong clusters alone");
  const wide = R.gateFall(asked(["px", "wn", "wf"]), false);
  want(wide.ok && JSON.stringify(wide.topics) === JSON.stringify(["px"]) && wide.dropped === "wf,wn", `and asking for both beside other topics drops both and says so (${wide.dropped})`);
  want(R.gateFall(asked(["px", "wn"]), true).topics.join() === "px,wn", "an admitted reader keeps the strong clusters");
  return bad;
}

const wnFrames = (ws) => ws.sent.filter((f) => f.k === "wn");
const wnRows = (ws) => wnFrames(ws).flatMap((f) => f.rows);

async function alertBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const pending = [];
  const noteFall = (facts) => new Promise((res) => pending.push(() => res({ by: "model", raw: "{{ticker}} {{right}} prints drew {{premium}} in {{prints}} prints.",
    text: facts.slots.ticker + " call prints drew " + facts.slots.premium + " in " + facts.slots.prints + " prints.", modelName: "Test model", guard: null })));
  const store = memoryStore();
  const r = srig(H, { store, ctx: ctxOf(), noteFall });
  const a = r.join(["wn"]);
  await r.run(3);
  want(r.fake.joined().includes("option_trades"), "a member on the strong clusters alone makes the hub join the all-names prints channel");
  const carriers = r.fake.conns.filter((c) => c.state === "open" && c.joined.has("option_trades"));
  want(carriers.length === 1 && [...carriers[0].joined].every((ch) => ch === "option_trades" || ch === "news"), "on the Waterfall's own connection");
  const at = r.state.t - 200;
  r.fake.push("option_trades", ot({ executed_at: at }));
  await r.run(2);
  want(wnFrames(a).length >= 1 && wnFrames(a)[0].snap === true, "the member's first frame of the strong clusters is a snapshot");
  const first = wnRows(a).filter((x) => x.id === NAME + "|c|2026-10-09");
  want(first.length >= 1 && first[0].ts === at && first[0].t === NAME && first[0].r === "c" && first[0].e === "2026-10-09" && first[0].n === 1 && first[0].pc === 4000000 && first[0].note === null,
    `a cluster that turns strong reaches the member as a row of its own, dated by the print that turned it (${JSON.stringify(first[0] && { ts: first[0].ts - at, n: first[0].n, pc: first[0].pc })})`);
  want(wnFrames(a).every((f) => f.fresh && f.fresh.klass === "rt"), "on the rail's own freshness class");
  { const go = pending.shift(); if (go) go(); }
  await flush();
  await r.run(1);
  const noted = wnRows(a).filter((x) => x.id === NAME + "|c|2026-10-09" && x.note);
  want(noted.length >= 1 && noted.at(-1).note.by === "model" && noted.at(-1).note.text.startsWith(NAME + " call prints drew $40.0K") && noted.at(-1).note.k === 1,
    `and again with the Neuron's note once it is written (${noted.length})`);
  r.fake.push("option_trades", ot({ id: "p-2", executed_at: r.state.t - 100 }));
  await r.run(2);
  const grown = wnRows(a).filter((x) => x.id === NAME + "|c|2026-10-09").at(-1);
  want(grown && grown.n === 2 && grown.ts === at && grown.pc === 8000000, `a later print grows the row and keeps the time it turned strong (${grown && grown.n})`);
  want(pending.length === 1, `the doubled premium asks the Neuron its second note (${pending.length})`);
  { const go = pending.shift(); if (go) go(); }
  await flush();
  await r.run(1);
  const second = wnRows(a).filter((x) => x.id === NAME + "|c|2026-10-09").at(-1);
  want(second && second.note && second.note.k === 2 && second.note.by === "model", `and the row carries the second note when it is written (${second && second.note && second.note.k})`);
  const st = r.hub.status().topics.wn;
  want(st && st.demanded === true && st.held === 1, `the status counts the strong clusters held (${JSON.stringify(st && { d: st.demanded, h: st.held })})`);
  await r.run(65, 1000);

  const r2 = srig(H, { store, ctx: ctxOf(), noteFall: () => Promise.resolve(null) });
  const b = r2.join(["wn"]);
  await r2.run(4);
  const back = wnRows(b).filter((x) => x.id === NAME + "|c|2026-10-09");
  want(back.length >= 1 && back.at(-1).ts === at && back.at(-1).n === 2 && back.at(-1).note && back.at(-1).note.by === "model" && back.at(-1).note.k === 2, `a hub that restarts restores the strong clusters with their notes and sends them (${JSON.stringify(back.at(-1) && { n: back.at(-1).n, note: back.at(-1).note })})`);

  const late = srig(H, { store, ctx: ctxOf(), start: easternInstant(DAY, 16 * 60 + 30), env: { FLOWS_RT_SOCKET_HOURS: "session" } });
  const c = late.join(["wn"]);
  await late.run(4);
  const shut = wnFrames(c).at(-1);
  want(shut && shut.fresh && shut.fresh.state === "closed" && wnRows(c).some((x) => x.id === NAME + "|c|2026-10-09"), `after the close a member is sent the session's strong clusters, marked closed (${shut && shut.fresh && shut.fresh.state})`);
  return bad;
}

{
  deep(await alertBattery(HUB), [], "the hub derives the strong clusters from the Waterfall on its own connection, dates each by the print that turned it, sends it at once, again with its note, restores it after a restart and sends it marked closed after the close");
  deep(await heardHubBattery(HUB), [], "the hub beats the book's listening while the headlines channel is acknowledged, saves its headlines and listening under their own key and restores both, so a restart neither loses a count nor bridges its own gap");
  deep(await fdaLoadBattery(HUB), [], "the hub reads the FDA calendar with the universe, keeps the universe when the calendar cannot be read, and sends the state with the prints and the clusters");
  deep(await peersLoadBattery(HUB), [], "the hub reads the nightly relations' partners with the universe, and keeps the universe when the relations cannot be read");
  deep(await earlyHubBattery(HUB), [], "from 07:00 ET the hub listens to the headlines alone on the Waterfall's own connection, and the prints join that connection at the open, so a cluster just after the open counts the two hours before it");
}

async function keepBattery(R) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const stub = (calls) => ({
    idFromName: (n) => "id:" + n,
    get: (id, opts) => ({ fetch: async (req) => { calls.push({ id, hint: opts && opts.locationHint, url: req.url, method: req.method }); return new Response(JSON.stringify({ kept: true, until: 1 }), { status: 200 }); } }),
  });
  const calls = [];
  const env = { FLOWS_RT_MODE: "on", FLOWS_RT_HINT: "enam", FLOWS_FALL: "owner", FLOWS_FALL_WATCH: "always", PULSE: stub(calls) };
  const out = await R.keepFall(env, T0);
  want(out.kept === true && calls.length === 1, "the cron keeps the waterfall on in the regular session");
  const c = calls[0] || {};
  want(c.method === "POST" && c.url === "https://pulse.internal/keep?k=wf%2Cnw&ms=720000" && c.id === "id:" + RT.RT_OBJECT_NAME && c.hint === "enam", `with one POST to the one rail object for twelve minutes of prints and headlines (${c.url})`);
  const early = easternInstant(DAY, 7 * 60 + 30);
  await R.keepFall(env, early);
  want(calls.length === 2 && calls[1].url === "https://pulse.internal/keep?k=wf&ms=1920000", `before the open it keeps the Waterfall alone for thirty-two minutes (${calls[1] && calls[1].url})`);
  await R.keepFall(env, early, { earlyOnly: true });
  want(calls.length === 3, "and a quarter-hour firing sends that early keep too");
  await R.keepFall(env, T0, { earlyOnly: true });
  want(calls.length === 3, "but a quarter-hour firing in the session sends nothing: the five-minute firing keeps it");
  await R.keepFall(env, easternInstant(DAY, 17 * 60));
  await R.keepFall(env, easternInstant(DAY, 6 * 60 + 45));
  await R.keepFall({ ...env, FLOWS_FALL: "off" }, T0);
  await R.keepFall({ ...env, FLOWS_FALL_WATCH: "" }, T0);
  await R.keepFall({ ...env, FLOWS_RT_MODE: "off" }, T0);
  want(calls.length === 3, `and never after the close, before 07:00 ET, with the page off, without the watch or with the rail off (${calls.length})`);
  want(same(R.keepOfJob("rth"), { earlyOnly: false }) && same(R.keepOfJob("summary"), { earlyOnly: true }) && same(R.keepOfJob("housekeeping"), { earlyOnly: true }), "the five-minute firing keeps before and in the session, the quarter-hour firings only before it");
  want(R.keepOfJob("focus") === null && R.keepOfJob("funds") === null && R.keepOfJob(undefined) === null && R.keepOfJob("__proto__") === null && R.keepOfJob("toString") === null, "and no other job keeps it");
  for (const day of [DAY, "2026-12-08"]) {
    const sent = [];
    const denv = { ...env, PULSE: stub(sent) };
    const wanted = [];
    const at = [];
    for (const f of dayFirings(cronStrings(), day)) {
      const plan = R.keepOfJob(f.job);
      if (!plan) continue;
      const before = sent.length;
      await R.keepFall(denv, f.at, plan);
      if (sent.length > before) at.push(f.at);
      const k = REAL.fallKeepOf(KEEP_ENV, f.at);
      if (k && !(plan.earlyOnly && !k.early)) wanted.push([f.at, "https://pulse.internal/keep?k=" + k.topics.join("%2C") + "&ms=" + k.ms]);
    }
    want(same(sent.map((x, i) => [at[i], x.url]), wanted), `${day}: every firing of the day sends exactly the keep the leaf decides (${sent.length} sent, ${wanted.length} wanted)`);
  }
  return bad;
}

{
  deep(routeBattery(ROUTES), [], "the rail's routes give the waterfall only to the readers its page admits");
  deep(await keepBattery(ROUTES), [], "and the cron's keep-alive reaches the rail object only when it is due");
  deep(cronKeepBattery(REAL, ROUTES.keepOfJob), [], "and the day's firings keep the Waterfall from two hours before the open to the close, on a summer, a winter and an early-close day, with any one firing missed");
  const worker = moduleSource("worker.js");
  const handler = slice(worker, "const job = FLOWS_LIVE.cronJob(event && event.cron, at);", "if (job === \"rth\") {");
  ok(expect(handler, /const keeps = keepOfJob\(job\);\n\s+if \(keeps\) guard\("flows waterfall keep failed", keepFall\(env, at, keeps\)\);/, { min: 1, max: 1 }) === 1, "the Worker sends the keep from every firing whose job keeps, before any job's own work");
  ok(expect(worker, /keepFall\(/, { min: 1, max: 1 }) === 1, "and from nowhere else");
}

const LEAF_PLANTS = [
  { id: "otm-inverted", transforms: [["!(p.r === \"c\" ? p.k > p.spot : p.k < p.spot)", "!(p.r === \"c\" ? p.k < p.spot : p.k > p.spot)"]] },
  { id: "sold-counted-as-bought", transforms: [["if (!(p.side > 0) || (p.tier !== \"A\" && p.tier !== \"a\")) return { bucket: \"not-bought\" };", ""]] },
  { id: "funds-not-excluded", transforms: [["if (p.fundTag || FUNDS.has(p.t)) return { bucket: \"fund\" };", ""]] },
  { id: "report-ignored", transforms: [["if (rep.before) return { bucket: \"report\" };", ""]] },
  { id: "seasoned-ignored", transforms: [["!(p.vol > p.oi)", "false"]] },
  { id: "same-day-expiry-allowed", transforms: [["  tenorMin: 1,", "  tenorMin: 0,"]] },
  { id: "open-uncapped", transforms: [["const open = Math.min(1, Math.log2(1 + p.size / oi) / Math.log2(1 + rule.openSat));", "const open = Math.log2(1 + p.size / oi) / Math.log2(1 + rule.openSat);"]] },
  { id: "weights-not-renormalised", transforms: [["return weight > 0 ? Math.round((100 * sum) / weight) : null;", "return weight > 0 ? Math.round(100 * sum) : null;"]] },
  { id: "cluster-bonus-missing", transforms: [["  const bonus = rule.clusterStep * Math.log2(Math.max(1, c.n));", "  const bonus = 0;"]] },
  { id: "duplicates-counted", transforms: [["    if (seen.has(id)) return false;", "    if (false) return false;"]] },
  { id: "restore-drops-funnel", transforms: [["      if (Number.isSafeInteger(v) && v > 0) funnel[k] += v;", ""]] },
  { id: "news-after-read-as-before", transforms: [["if (x.ts < c.first && x.ts >= c.first - rule.newsBeforeMs) before++;", "if (x.ts >= c.first - rule.newsBeforeMs) before++;"]] },
  { id: "small-in-dollars", transforms: [["if (p.cents < rule.premiumMinCents) return { bucket: \"small\" };", "if (p.cents / 100 < rule.premiumMinCents / 10000) return { bucket: \"small\" };"]] },
  { id: "adjusted-not-checked", transforms: [["if (!notionalAgrees(p.cents / 100, p.size, p.price, multiplierOf(p.t))) return { bucket: \"adjusted\" };", ""]] },
  { id: "cap-of-zero-read-as-tiny", transforms: [["mcap[i] > 0 ? mcap[i] / mcScale : null", "mcap[i] >= 0 ? mcap[i] / mcScale : null"]] },
  { id: "keep-without-always", transforms: [["  if (fallMode(env) === \"off\" || fallWatch(env) !== \"always\") return null;", "  if (fallMode(env) === \"off\") return null;"]] },
];

const HUB_PLANTS = [
  { id: "firehose-after-the-close", transforms: [["    if (!this.fallLive(now)) want.delete(\"wf\");\n", ""]] },
  { id: "keep-alive-ignored", transforms: [["    if (now < this.keepUntil) for (const k of this.keepTopics) want.add(k);\n", ""]] },
  { id: "keep-alive-unfiltered", transforms: [["    const topics = (Array.isArray(ks) ? ks : []).filter((k) => FALL_KEEP.topics.includes(k));", "    const topics = (Array.isArray(ks) ? ks : []).filter((k) => RT_TOPIC_KEYS.includes(k));"]] },
  { id: "firehose-connection-kept", transforms: [["      } else if (fallOn) {\n        fallOn = false;\n        fall.park();\n      }", "      }"]] },
  { id: "firehose-on-the-members-connection", transforms: [["  const mainPick = (topics) => new Set([...topics].filter((k) => k !== \"wf\" && k !== \"wn\"));", "  const mainPick = (topics) => new Set(topics);"]] },
  { id: "every-passing-print-sent", transforms: [["      if (!r.row || !flagged(r.row)) return;", "      if (!r.row) return;"]] },
  { id: "flags-never-saved", transforms: [["    this.saveFall(end);\n", ""]] },
  { id: "flags-never-restored", transforms: [["      await this.restoreFall(session);\n", ""]] },
  { id: "context-never-handed", transforms: [["      if (typeof plan.fallContext === \"function\") fall.setContext(plan.fallContext());\n", ""], ["        if (cx && cx !== fall.context()) fall.setContext(cx);\n", ""]] },
  { id: "context-only-at-the-flush", transforms: [["        if (cx && cx !== fall.context()) fall.setContext(cx);\n", ""]] },
  { id: "socket-after-the-close-empty", transforms: [["    if (st.topics.has(\"wf\") || st.topics.has(\"wn\")) this.fallFor(now);\n", ""]] },
  { id: "restored-rows-never-pushed", transforms: [["    if (out.rows.length > 0) this.resync([\"wf\"], \"restored\");\n", ""]] },
  { id: "closed-snapshot-empty", transforms: [["    if ((ks.includes(\"wf\") || ks.includes(\"wn\")) && !this.topics.wf.hasData && phase) await this.restoreFall(phase.session || phase.lastClosed || null);\n", ""]] },
];

const NOTE_PLANTS = [
  { id: "note-never-pushed", transforms: [["        this.emit(\"wf\", []);\n", ""]] },
  { id: "note-asked-in-flight", transforms: [["    if (this.fallNoteBusy || !this.running", "    if (!this.running"]] },
  { id: "notes-never-saved", transforms: [["notes: mine ? [...this.fallNotes.values()] : []", "notes: []"]] },
  { id: "notes-never-restored", transforms: [["    this.takeFallNotes(session, saved.notes, saved.noteStats);\n", ""]] },
  { id: "note-switch-ignored", transforms: [["noteMode(this.env) === \"off\" || ", ""]] },
  { id: "notes-after-the-close", transforms: [[" || noteMode(this.env) === \"off\" || !fallRegular(now, this.clock)) return false;", " || noteMode(this.env) === \"off\") return false;"]] },
  { id: "notes-dropped-from-later-frames", transforms: [[": up.k === \"wf\" ? this.withFallNotes(out.meta) : out.meta;", ": out.meta;"]] },
  { id: "second-note-not-said", transforms: [["again: prev !== null", "again: false"]] },
];

const FDA_PLANTS = [
  { id: "overlap-read-as-within", transforms: [["  const inside = hits.find((r) => r.from >= session && r.to <= expiry);", "  const inside = hits[0];"]] },
  { id: "clear-past-the-horizon", transforms: [["f.session > session || expiry > f.through) return { state: \"unknown\" };", "f.session > session) return { state: \"unknown\" };"]] },
  { id: "cut-calendar-read-as-complete", transforms: [["    if (block.inWindow <= block.rows.length) through = end;", "    if (true) through = end;"]] },
  { id: "unparsed-targets-ignored", transforms: [["h > 0 && block.unparsed === 0 &&", "h > 0 &&"]] },
  { id: "empty-calendar-read-as-clear", transforms: [["block.status !== \"ok\" || !Array.isArray(block.rows)) return { known: false,", "(block.status !== \"ok\" && block.status !== \"quiet\") || !Array.isArray(block.rows)) return { known: false,"]] },
  { id: "window-ended-before-the-session-counted", transforms: [[".filter((r) => r.from <= expiry && r.to >= session)", ".filter((r) => r.from <= expiry)"]] },
  { id: "unsorted-cut-trusted", transforms: [["    else if (sorted && last !== null) {", "    else if (last !== null) {"]] },
  { id: "unreadable-row-ignored", transforms: [["  if (day !== null && !odd && Number.isSafeInteger(h)", "  if (day !== null && Number.isSafeInteger(h)"]] },
  { id: "calendar-built-later-clears", transforms: [["|| f.session === null || f.session > session ||", "|| f.session === null ||"]] },
  { id: "no-state-on-the-row", transforms: [["    fd: fdaCode(verdict.catalyst),\n", "    fd: null,\n"]] },
  { id: "cluster-keeps-no-state", transforms: [["    if (c.fd === null && fdaCodeOk(row.fd)) {", "    if (false) {"]] },
  { id: "state-lost-on-restore", transforms: [["ssm: ss !== null && Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null, fd: fdaCodeOk(c.fd) ? c.fd : null,", "ssm: ss !== null && Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null, fd: null,"]] },
  { id: "restore-merge-ignores-the-state", transforms: [["      if (held.fd === null && fdaCodeOk(c.fd)) { held.fd = c.fd; held.fdw = fdaWindowOk(c.fdw) ? c.fdw : null; }\n", ""]] },
  { id: "strong-time-left-off-the-cluster-rows", transforms: [["    ss: Number.isFinite(c.ss) ? c.ss : null,\n    ssp:", "    ss: null,\n    ssp:"]] },
  { id: "forged-state-kept-on-restore", transforms: [["ssm: ss !== null && Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null, fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null };", "ssm: ss !== null && Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null, fd: c.fd, fdw: c.fdw };"], ["    fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,\n    ss: Number.isFinite(c.ss)", "    fd: c.fd, fdw: c.fdw,\n    ss: Number.isFinite(c.ss)"]] },
];

const OTHERS_PLANTS = [
  { id: "watch-level-expiries-counted", transforms: [["      if (clusterScore(c, rule) < rule.flagAt) continue;\n", ""]] },
  { id: "the-cluster-counts-itself", transforms: [["ox: all ? all.n - (self ? 1 : 0) : 0, oxp: all ? all.pc - (self ? c.pc : 0) : 0", "ox: all ? all.n : 0, oxp: all ? all.pc : 0"]] },
  { id: "both-sides-counted-together", transforms: [["  const sideKey = (c) => c.t + \"|\" + c.r;", "  const sideKey = (c) => c.t;"]] },
  { id: "a-refused-cluster-not-marked", transforms: [["      if (clusters.size >= limits.clustersMax) { dropped++; return null; }", "      if (clusters.size >= limits.clustersMax) return null;"]] },
  { id: "the-mark-lost-on-restore", transforms: [["    if (Number.isSafeInteger(saved.dropped) && saved.dropped > 0) dropped += saved.dropped;\n", ""]] },
  { id: "the-mark-kept-into-the-next-session", transforms: [["    mkt = null;\n    dropped = 0;\n  }", "    mkt = null;\n  }"]] },
  { id: "counts-left-off-the-strong-rows", transforms: [["if (c.ss !== null) all.push({ ...shownRow(c, sides), ss: c.ss });", "if (c.ss !== null) all.push({ ...shownRow(c, new Map()), ss: c.ss });"]] },
];

const STRIKE_PLANTS = [
  { id: "the-best-strike-never-kept", transforms: [["if (row.s > c.top) { c.top = row.s; c.bk = strikeOk(row.k);", "if (row.s > c.top) { c.top = row.s;"]] },
  { id: "the-latest-print-s-strike", transforms: [["if (row.s > c.top) { c.top = row.s; c.bk = strikeOk(row.k);", "c.bk = strikeOk(row.k); if (row.s > c.top) { c.top = row.s;"]] },
  { id: "the-first-print-s-strike", transforms: [["top: 0, bk: null, sw: 0", "top: 0, bk: strikeOk(p.k), sw: 0"], ["if (row.s > c.top) { c.top = row.s; c.bk = strikeOk(row.k);", "if (row.s > c.top) { c.top = row.s;"]] },
  { id: "the-best-strike-left-off-the-rows", transforms: [["ks: c.ks.size, top: c.top, bk: strikeOk(c.bk),", "ks: c.ks.size, top: c.top, bk: null,"]] },
  { id: "the-best-strike-lost-on-restore", transforms: [["ks, top: c.top, bk: strikeOk(c.bk), sw: c.sw,", "ks, top: c.top, bk: null, sw: c.sw,"]] },
  { id: "the-better-strike-not-merged", transforms: [["held.top = c.top; held.bk = strikeOk(c.bk);", "held.top = c.top;"]] },
  { id: "a-forged-strike-restored", transforms: [["ks, top: c.top, bk: strikeOk(c.bk), sw: c.sw,", "ks, top: c.top, bk: c.bk, sw: c.sw,"]] },
  { id: "a-held-cluster-refused-at-the-cap", transforms: [["      const held = clusters.get(c.ck);\n      if (!held && clusters.size >= limits.clustersMax) { dropped++; continue; }\n", "      if (clusters.size >= limits.clustersMax) { dropped++; continue; }\n      const held = clusters.get(c.ck);\n"]] },
];

const PEERS_PLANTS = [
  { id: "peers-on-the-other-side-counted", transforms: [["const hit = list.filter((q) => sides.has(sideKey({ t: q, r: c.r })));", "const hit = list.filter((q) => sides.has(sideKey({ t: q, r: \"c\" })) || sides.has(sideKey({ t: q, r: \"p\" })));"]] },
  { id: "watch-level-peers-counted", transforms: [["const hit = list.filter((q) => sides.has(sideKey({ t: q, r: c.r })));", "const hit = list.filter((q) => [...clusters.values()].some((x) => x.t === q && x.r === c.r));"]] },
  { id: "peers-left-off-the-rows", transforms: [["    ...peersOf(c, sides),\n", ""]] },
  { id: "a-name-the-relations-lack-said-to-have-none", transforms: [["if (!Array.isArray(list)) return { pk: null, pf: null, pn: [] };", "if (!Array.isArray(list)) return { pk: 0, pf: 0, pn: [] };"]] },
  { id: "relations-of-any-version-read", transforms: [["if (v !== RELATIONS_VERSION || status !== \"ok\"", "if (status !== \"ok\""]] },
  { id: "a-thin-night-read", transforms: [["if (v !== RELATIONS_VERSION || status !== \"ok\" ||", "if (v !== RELATIONS_VERSION ||"]] },
  { id: "a-name-its-own-peer", transforms: [["if (TICKER_RE.test(q) && q !== name && !list.includes(q)) list.push(q);", "if (TICKER_RE.test(q) && !list.includes(q)) list.push(q);"]] },
  { id: "a-repeated-partner-counted-twice", transforms: [["if (TICKER_RE.test(q) && q !== name && !list.includes(q)) list.push(q);", "if (TICKER_RE.test(q) && q !== name) list.push(q);"]] },
  { id: "more-than-five-peers", transforms: [["k + 1 < flat.length && list.length < FALL_PEERS.max;", "k + 1 < flat.length;"]] },
];

const PEERS_HUB_PLANTS = [
  { id: "hub-reads-no-relations", transforms: [[", rel: parseJson(row.rel, null) });", " });"]] },
  { id: "relations-read-without-their-version", transforms: [["json_extract(r.payload, '$.v', '$.status', '$.sessionDate', '$.t', '$.p')", "json_extract(r.payload, '$.status', '$.sessionDate', '$.t', '$.p')"]] },
  { id: "a-bad-relations-row-loses-the-universe", transforms: [["FROM flows_payload r WHERE r.id = 'relations' AND json_valid(r.payload)) AS rel", "FROM flows_payload r WHERE r.id = 'relations') AS rel"]] },
];

const FDA_HUB_PLANTS = [
  { id: "hub-reads-no-calendar", transforms: [["ivp: parseJson(row.ivp, null), ...eventsOf(parseJson(row.ev, null)), rel:", "ivp: parseJson(row.ivp, null), rel:"]] },
  { id: "calendar-read-without-its-session", transforms: [["json_extract(e.payload, '$.sessionDate', '$.fda')", "json_extract(e.payload, '$.fda')"]] },
  { id: "calendar-session-taken-from-the-universe", transforms: [["? { fdaSession: ev[0], fda: ev[1] }", "? { fdaSession: null, fda: ev[1] }"]] },
  { id: "a-bad-events-row-loses-the-universe", transforms: [["FROM flows_payload e WHERE e.id = 'events' AND json_valid(e.payload)) AS ev", "FROM flows_payload e WHERE e.id = 'events') AS ev"]] },
];

const BOOK_PLANTS = [
  { id: "strong-time-from-first-print", transforms: [["rule.strongAt) { c.ss = p.at; c.ssp =", "rule.strongAt) { c.ss = c.first; c.ssp ="]] },
  { id: "strong-clusters-oldest-first", transforms: [["    all.sort((a, b) => b.ss - a.ss ||", "    all.sort((a, b) => a.ss - b.ss ||"]] },
  { id: "strong-time-lost-on-restore", transforms: [["flag: c.flag, ss, ssp:", "flag: c.flag, ss: null, ssp:"]] },
  { id: "strong-clusters-left-out-of-meta", transforms: [["      alerts: alertRows(),\n", ""]] },
];

const NORM_PLANTS = [
  { id: "distance-without-the-root-of-the-sessions", transforms: [["(sig * Math.sqrt(sessions))", "(sig * sessions)"]] },
  { id: "calendar-days-for-sessions", transforms: [["  const left = sessionsBetween(session, p.e);", "  const left = daysTo(session, p.e);"]] },
  { id: "volatility-gap-as-a-fraction", transforms: [["(p.iv - u.iv30) * 100 : null", "(p.iv - u.iv30) : null"]] },
  { id: "cluster-keeps-its-last-print", transforms: [["    if (row.s > c.top) { c.top = row.s; c.bk = strikeOk(row.k); c.z = row.z; c.ivg = row.ivg; }", "    if (row.s > c.top) { c.top = row.s; c.bk = strikeOk(row.k); }\n    c.z = row.z; c.ivg = row.ivg;"]] },
  { id: "missing-typical-move-read-as-zero", transforms: [["Number.isFinite(col[i]) && col[i] > 0 ? col[i] / scale : null", "true ? (Number(col[i]) || 0) / scale : null"]] },
  { id: "norms-lost-on-restore", transforms: [["c.ssp : null, z: Number.isFinite(c.z) ? c.z : null", "c.ssp : null, z: null"]] },
  { id: "percentile-kept-past-a-hundred", transforms: [["ivp: p !== null && p <= 100 ? p : null", "ivp: p"]] },
  { id: "strong-price-from-each-print", transforms: [["    if (c.ss === null && clusterScore(c, rule) >= rule.strongAt) { c.ss = p.at; c.ssp = Number.isFinite(p.spot) && p.spot > 0 ? p.spot : null; c.ssm = marketAt(p.at); }", "    if (c.ss === null && clusterScore(c, rule) >= rule.strongAt) { c.ss = p.at; c.ssm = marketAt(p.at); }\n    c.ssp = p.spot;"]] },
  { id: "strong-price-lost-on-restore", transforms: [["ss, ssp: ss !== null && Number.isFinite(c.ssp) && c.ssp > 0 ? c.ssp : null,", "ss, ssp: null,"]] },
  { id: "restore-keeps-the-later-price", transforms: [["{ held.ss = ss; held.ssp = Number.isFinite(c.ssp) && c.ssp > 0 ? c.ssp : null; held.ssm = Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null; }", "held.ss = ss;"]] },
  { id: "market-level-from-any-name", transforms: [["if (!p || p.t !== FALL_MARKET.t || p.spot === null", "if (!p || p.spot === null"]] },
  { id: "market-level-however-old", transforms: [["mkt !== null && Math.abs(at - mkt.at) <= FALL_MARKET.freshMs ? mkt.px : null", "mkt !== null ? mkt.px : null"]] },
  { id: "market-level-from-the-last-to-arrive", transforms: [["if (mkt === null || p.at >= mkt.at) mkt =", "mkt ="]] },
  { id: "market-level-from-extended-hours", transforms: [["(p.flags & (FLAGS.extended | FLAGS.canceled)) !== 0) return;", "(p.flags & FLAGS.canceled) !== 0) return;"]] },
  { id: "market-level-moves-after-the-crossing", transforms: [["    c.n++;\n    c.ct += p.size;", "    c.n++;\n    if (c.ss !== null) c.ssm = marketAt(p.at);\n    c.ct += p.size;"]] },
  { id: "market-level-lost-on-restore", transforms: [["ssm: ss !== null && Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null, fd:", "ssm: null, fd:"]] },
  { id: "market-level-left-off-the-row", transforms: [["    ssm: Number.isFinite(c.ssm) ? c.ssm : null,\n    ...othersOf(c, sides),\n    ...peersOf(c, sides),\n  });", "    ssm: null,\n    ...othersOf(c, sides),\n    ...peersOf(c, sides),\n  });"]] },
  { id: "percentile-left-off-the-prints", transforms: [["return { z, ivg, ivp: Number.isFinite(u.ivp) ? Math.round(u.ivp) : null };", "return { z, ivg, ivp: null };"]] },
];

const ALERT_PLANTS = [
  { id: "strong-clusters-never-derived", transforms: [["    if (up.k === \"wf\") this.deriveAlerts();\n", ""]] },
  { id: "strong-clusters-without-the-firehose", transforms: [["    if (want.has(\"wn\")) want.add(\"wf\");\n", ""]] },
  { id: "strong-cluster-note-never-sent", transforms: [["        this.emit(\"wf\", []);\n        this.deriveAlerts();\n", "        this.emit(\"wf\", []);\n"]] },
  { id: "strong-clusters-not-restored", transforms: [["    this.deriveAlerts();\n    return out.rows.length > 0;", "    return out.rows.length > 0;"]] },
  { id: "strong-clusters-open-after-the-close", transforms: [["    if (k === \"wn\") return { ...this.freshOf(\"wf\", now), klass: RT_TOPICS.wn.klass };\n", ""]] },
];

const HEARD_PLANTS = [
  { id: "headlines-counted-with-nobody-listening", transforms: [["    const knownBefore = heardOver(from, c.first) && !lost(from);", "    const knownBefore = !lost(from);"]] },
  { id: "after-claimed-across-a-gap", transforms: [["after !== null ? heardOver(c.first, after.ts) && !lost(c.first) :", "after !== null ? !lost(c.first) :"]] },
  { id: "none-after-beyond-the-listening", transforms: [[": end !== null && end >= c.first && heardOver(c.first, end) && !lost(c.first);", ": !lost(c.first);"]] },
  { id: "a-reconnect-read-as-one-listening", transforms: [["    if (last && heardGen === gen && at >= last[0]) {", "    if (last && at >= last[0]) {"]] },
  { id: "restored-listening-joined-to-the-live", transforms: [["      if (last && x[0] <= last[1]) { if (x[1] > last[1]) last[1] = x[1]; }", "      if (last && x[0] - last[1] <= 120000) { if (x[1] > last[1]) last[1] = x[1]; }"]] },
  { id: "the-floor-ignored", transforms: [[".map((x) => [floor === null ? x[0] : Math.max(x[0], floor + 1), x[1]]);", ".map((x) => [x[0], x[1]]);"]] },
  { id: "a-dropped-headline-ignored", transforms: [["const lost = (a) => (cut !== null && cut >= a) || (!news.has(c.t) && skipFrom !== null);", "const lost = (a) => !news.has(c.t) && skipFrom !== null;"]] },
  { id: "a-skipped-name-read-as-heard", transforms: [["const lost = (a) => (cut !== null && cut >= a) || (!news.has(c.t) && skipFrom !== null);", "const lost = (a) => cut !== null && cut >= a;"]] },
  { id: "headlines-left-out-of-the-save", transforms: [["cuts: [...cuts.entries()], rows: kept,", "cuts: [...cuts.entries()], rows: [],"]] },
  { id: "listening-left-out-of-the-save", transforms: [["      heard: heard.map((x) => [x[0], x[1]]), cuts:", "      heard: [], cuts:"]] },
];

const HEARD_HUB_PLANTS = [
  { id: "headlines-never-saved-by-the-hub", transforms: [[".then(() => (newsDue ? this.store.put(FALL_STORE.news + book.session, { v: 1, session: book.session, at: now, news }).then(() => { this.fallNewsRev = news.rev; }) : null))", ".then(() => null)"]] },
  { id: "headlines-never-restored-by-the-hub", transforms: [["    if (heard && heard.session === session && typeof this.upstream.fallNewsRestore === \"function\") this.upstream.fallNewsRestore(heard.news);\n", ""]] },
  { id: "no-beat-from-the-news-channel", transforms: [["      if (ws && open && acked.get(\"news\") === \"ok\") fall.hear(at, gen);\n", ""]] },
];

const EARLY_LEAF_PLANTS = [
  { id: "no-early-window", transforms: [["  return !!p && p.trading === true && p.phase === \"pre\" && Number.isFinite(p.open) && Number(at) >= p.open - FALL_RULE.newsBeforeMs - FALL_KEEP.early.marginMs;", "  return false;"]] },
  { id: "early-window-without-its-margin", transforms: [["ms: 32 * 60 * 1000, marginMs: 30 * 60 * 1000 }),", "ms: 32 * 60 * 1000, marginMs: 0 }),"]] },
  { id: "early-keep-shorter-than-its-firings", transforms: [["ms: 32 * 60 * 1000, marginMs: 30 * 60 * 1000 }),", "ms: 17 * 60 * 1000, marginMs: 30 * 60 * 1000 }),"]] },
  { id: "regular-keep-of-seven-minutes", transforms: [["  ms: 12 * 60 * 1000,\n", "  ms: 7 * 60 * 1000,\n"]] },
  { id: "early-keep-opens-the-members-headlines", transforms: [["  early: Object.freeze({ topics: Object.freeze([\"wf\"]),", "  early: Object.freeze({ topics: Object.freeze([\"wf\", \"nw\"]),"]] },
];

const EARLY_HUB_PLANTS = [
  { id: "no-early-listening", transforms: [["    this.fallEarlyOn = want.has(\"wf\") && fallMode(this.env) !== \"off\" && fallEarly(now, this.clock);", "    this.fallEarlyOn = false;"]] },
  { id: "early-listening-for-any-reader", transforms: [["    this.fallEarlyOn = want.has(\"wf\") && fallMode(this.env) !== \"off\" && fallEarly(now, this.clock);", "    this.fallEarlyOn = fallMode(this.env) !== \"off\" && fallEarly(now, this.clock);"]] },
  { id: "prints-joined-before-the-open", transforms: [["  const fallPick = (topics) => new Set(topics.has(\"wf\") ? FALL_TOPICS : early() ? FALL_EARLY_TOPICS : []);", "  const fallPick = (topics) => new Set(topics.has(\"wf\") || early() ? FALL_TOPICS : []);"]] },
  { id: "an-empty-members-connection", transforms: [["      if (plan && mainPick(plan.topics).size) {", "      if (plan) {"]] },
  { id: "a-reconnect-to-add-the-prints", transforms: [["    if (!settlePrints(want, at)) {", "    if (!settlePrints(want, at) || (joined.size > 0 && want.some((w) => !joined.has(w.channel)))) {"]] },
  { id: "keep-capped-at-ten-minutes", transforms: [["    const span = Number.isFinite(ms) ? Math.min(Math.max(0, ms), FALL_KEEP.maxMs) : FALL_KEEP.ms;", "    const span = Number.isFinite(ms) ? Math.min(Math.max(0, ms), 10 * 60 * 1000) : FALL_KEEP.ms;"]] },
];

const ROUTE_PLANTS = [
  { id: "early-keeps-from-the-five-minute-firing-only", transforms: [["  summary: Object.freeze({ earlyOnly: true }),\n  housekeeping: Object.freeze({ earlyOnly: true }),\n", ""]] },
  { id: "keep-span-not-forwarded", transforms: [["  target.searchParams.set(\"ms\", String(keep.ms));", "  target.searchParams.set(\"ms\", String(420000));"]] },
  { id: "quarter-hour-firings-keep-the-session", transforms: [["  if (!keep || (earlyOnly && !keep.early)) return { kept: false, why: \"not-due\" };", "  if (!keep) return { kept: false, why: \"not-due\" };"]] },
  { id: "waterfall-to-everyone", transforms: [["  if (!asked || !asked.ok || admitted || !asked.topics.some((k) => FALL_GATED.includes(k))) return asked;", "  return asked;"]] },
  { id: "keep-alive-on-get", transforms: [["new Request(target, { method: \"POST\" })", "new Request(target, { method: \"GET\" })"]] },
  { id: "strong-clusters-to-everyone", transforms: [["const FALL_GATED = Object.freeze([\"wf\", \"wn\"]);", "const FALL_GATED = Object.freeze([\"wf\"]);"]] },
];

{
  let killed = 0;
  for (const m of LEAF_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = leafBattery(mod).length > 0 || switchBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the leaf battery`);
    if (caught) killed++;
  }
  for (const m of HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await hubBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub battery`);
    if (caught) killed++;
  }
  for (const m of NOTE_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await noteBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the note battery`);
    if (caught) killed++;
  }
  for (const m of BOOK_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = leafBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the leaf battery`);
    if (caught) killed++;
  }
  for (const m of NORM_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = normBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the norm battery`);
    if (caught) killed++;
  }
  for (const m of FDA_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = fdaBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the FDA battery`);
    if (caught) killed++;
  }
  for (const m of OTHERS_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = othersBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the other-expiries battery`);
    if (caught) killed++;
  }
  for (const m of PEERS_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = peersBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the peers battery`);
    if (caught) killed++;
  }
  for (const m of PEERS_HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await peersLoadBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub's peers battery`);
    if (caught) killed++;
  }
  for (const m of STRIKE_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = strikeBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the best-strike battery`);
    if (caught) killed++;
  }
  for (const m of FDA_HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await fdaLoadBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub's FDA battery`);
    if (caught) killed++;
  }
  for (const m of ALERT_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await alertBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the strong-cluster battery`);
    if (caught) killed++;
  }
  for (const m of HEARD_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = heardBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the listening battery`);
    if (caught) killed++;
  }
  for (const m of HEARD_HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await heardHubBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub's listening battery`);
    if (caught) killed++;
  }
  for (const m of EARLY_LEAF_PLANTS) {
    const mod = await loadMutated("shared/flows-fall.js", m.transforms);
    const caught = cronKeepBattery(mod, ROUTES.keepOfJob).length > 0 || (await earlyHubBattery(HUB, mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the day's keeps or the hub's early listening`);
    if (caught) killed++;
  }
  for (const m of EARLY_HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await earlyHubBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub's early listening battery`);
    if (caught) killed++;
  }
  for (const m of REPEAT_HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await repeatHubBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub's repeat battery`);
    if (caught) killed++;
  }
  for (const m of ROUTE_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-routes.js", m.transforms);
    const caught = routeBattery(mod).length > 0 || (await keepBattery(mod)).length > 0 || cronKeepBattery(REAL, mod.keepOfJob).length > 0;
    ok(caught, `planted: ${m.id} is caught by the route battery`);
    if (caught) killed++;
  }
  eq(killed, REPEAT_HUB_PLANTS.length + FDA_PLANTS.length + OTHERS_PLANTS.length + STRIKE_PLANTS.length + PEERS_PLANTS.length + PEERS_HUB_PLANTS.length + FDA_HUB_PLANTS.length + LEAF_PLANTS.length + HUB_PLANTS.length + NOTE_PLANTS.length + BOOK_PLANTS.length + NORM_PLANTS.length + ALERT_PLANTS.length + HEARD_PLANTS.length + HEARD_HUB_PLANTS.length + EARLY_LEAF_PLANTS.length + EARLY_HUB_PLANTS.length + ROUTE_PLANTS.length, "every planted wrong build fails");
}

console.log(`flows-rt-fall: ${checks} checks passed`);
