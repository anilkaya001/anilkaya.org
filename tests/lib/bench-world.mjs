import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { previousSession, addSessions, ahead } from "../../shared/flows-calendar.js";
import { HORIZON_SESSIONS } from "../../shared/flows-horizon.js";
import { bodyOf, nightReading } from "./market-read-world.mjs";
import { createRouter } from "../../server/router.js";
import { flowsPageRows } from "../../server/routes/flows-pages.js";
import { nightlyFunds, liveFunds } from "./funds-fixtures.mjs";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const SEVEN = Object.freeze(["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA"]);
export const METAL_FUNDS = Object.freeze(["GLD", "SLV", "CPER", "GDX", "COPX"]);
export const METAL_STOCKS = Object.freeze(["NEM", "FCX", "SCCO", "PAAS", "WPM"]);
export const INDEXES = Object.freeze(["SPY", "QQQ", "IWM", "DIA"]);
export const SECTORS = Object.freeze(["Technology", "Communication Services", "Consumer Cyclical", "Consumer Defensive", "Healthcare", "Financial Services", "Industrials", "Energy", "Basic Materials", "Real Estate", "Utilities"]);
const ETF = Object.freeze({ Technology: "XLK", "Communication Services": "XLC", "Consumer Cyclical": "XLY", "Consumer Defensive": "XLP", Healthcare: "XLV", "Financial Services": "XLF", Industrials: "XLI", Energy: "XLE", "Basic Materials": "XLB", "Real Estate": "XLRE", Utilities: "XLU" });
export const INVENTED = Object.freeze(Array.from({ length: 60 }, (_, i) => "SY" + "ABCDEFGHIJ"[Math.floor(i / 6)] + String(101 + i)));

const UNITS = Object.freeze({ px: ["usd", 100], chg: ["fraction", 1e4], mcap: ["usd", 1e-8], iv30: ["vol", 1e3], iv30p: ["vol", 1e3], ivp: ["pct100", 1], ts: ["fraction", 1e3], fs: ["fraction", 1e3], rv20: ["vol", 1e3], vrp: ["vol", 1e3], vrpPost: ["vol", 1e3], gexAdv: ["fraction", 1e5], si: ["fraction", 1e4], sig: ["fraction", 1e5], f2: ["days per 252", 1], f3: ["days per 252", 1], ed: ["sessions", 1], rd: ["sessions", 1], tilt: ["fraction", 1e2] });
const cum = (list) => { let a = 0; return list.map((v) => (a += v)); };
const iso = (ms) => new Date(ms).toISOString();
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export function build({ seed = 1, session = "2026-12-08", open = "14:30", reads = 24, sessions = 42, band = 1 } = {}) {
  const r = rng(seed), last = previousSession(session), at0 = Date.parse(session + "T" + open + ":00Z"), now = at0 + (11 + 15 * (reads - 1) + 4) * 6e4;
  const names = [...SEVEN, ...METAL_STOCKS, ...INVENTED], n = names.length, sec = names.map((t, i) => (SEVEN.includes(t) ? [0, 0, 0, 2, 1, 1, 2][SEVEN.indexOf(t)] : METAL_STOCKS.includes(t) ? 8 : i % 11));
  const truth = { session, last, open: at0, now, names, sec, name: new Map() };
  const cols = Object.fromEntries(Object.keys(UNITS).map((k) => [k, []])), put = (k, v) => { cols[k].push(v === null ? null : Math.round(v * UNITS[k][1])); return v === null ? null : cols[k][cols[k].length - 1] / UNITS[k][1]; };
  names.forEach((t, i) => {
    const iv = 0.16 + 0.7 * r() * r(), q = { t, sector: SECTORS[sec[i]] };
    q.px = put("px", 12 + 400 * r()); q.chg = put("chg", 0.02 * gauss(r)); q.mcap = put("mcap", SEVEN.includes(t) ? 1.2e12 + 2e12 * r() : 2e9 + 3e11 * r() * r()); q.iv30 = put("iv30", iv * (0.95 + 0.1 * r())); q.iv30p = put("iv30p", iv);
    q.ivp = put("ivp", Math.floor(100 * r())); q.ts = put("ts", 0.2 * (r() - 0.5)); q.fs = put("fs", 0.2 * (r() - 0.5)); q.rv20 = put("rv20", iv * (0.6 + 0.9 * r())); q.vrp = put("vrp", q.iv30 - q.rv20); q.vrpPost = put("vrpPost", 0.1 * (r() - 0.5));
    q.gexAdv = put("gexAdv", 0.02 * gauss(r)); q.si = put("si", 0.001 + 0.12 * r() * r()); q.sig = put("sig", 0.006 + 0.03 * r()); q.f2 = put("f2", Math.floor(18 * r())); q.f3 = put("f3", Math.floor(5 * r()));
    q.ed = put("ed", i % 13 === 5 ? null : i % 7 === 2 ? 1 + Math.floor(20 * r()) : 22 + Math.floor(40 * r())); q.rd = put("rd", i % 5 === 1 ? null : Math.floor(60 * r())); q.tilt = put("tilt", 0.35 * gauss(r));
    truth.name.set(t, q);
  });
  const generatedAt = iso(Date.parse(last + "T22:32:24.000Z"));
  const universe = {
    v: 1, status: "ok", generatedAt, sessionDate: last, fresh: { v: 1, readAt: generatedAt, vendorAt: null, source: "nightly", cadenceS: 0, session: last, writer: "flows-pipeline" }, screened: n + 40, n, t: names, sectors: [...SECTORS], sec,
    units: UNITS, cols, hz: HORIZON_SESSIONS, ahead: ahead(last), edUnstated: {}, edUnstatedN: 0, edUnstatedThrough: 2, rdBasis: { asOf: last, unstated: {}, cut: [] },
  };

  const days = Array.from({ length: sessions }, (_, i) => addSessions(last, i - sessions + 1)), track = [], rowsOf = { long: [], short: [], watch: [] };
  names.forEach((t, i) => {
    const q = truth.name.get(t), s = []; let v = 80 * (r() - 0.5);
    for (let k = 0; k < sessions; k++) { v = Math.max(-96, Math.min(96, 0.82 * v + 26 * gauss(r))); s.push(Math.round(v)); }
    if (i % 6 === 0) for (let k = 0; k < 9; k++) s[k] = null;
    if (i % 17 === 3) s[sessions - 2] = null;
    if (i % 19 === 7) s[sessions - 1] = 0;
    if (t === "SYA101") { s[sessions - 2] = -18; s[sessions - 1] = 44; }
    const gone = i % 23 === 11;
    if (gone) s[sessions - 1] = null;
    const known = s.map((x, k) => [x, k]).filter((x) => x[0] !== null), end = known[known.length - 1];
    track.push({ t, s, n: known.length, last: end[0], lastAt: end[1], d1: null, run: 1 });
    q.hist = s; q.score = gone ? null : s[sessions - 1]; q.prev = s[sessions - 2];
    if (q.score === null || i % 5 === 4) { q.row = null; return; }
    const side = Math.abs(q.score) <= band ? 0 : Math.sign(q.score), row = {
      t, r: 0, s: q.score, cnv: Math.floor(100 * r()), agr: 1, bth: 2, px: q.px, chg: q.chg, gRegime: r() < 0.45 ? "short" : "long", gFlipDist: r() < 0.2 ? null : 0.12 * (r() - 0.5), sector: q.sector, nm: null, netPrem: Math.round(2.5e7 * gauss(r)),
      fam: { F: Math.round(100 * (2 * r() - 1)), P: r() < 0.4 ? null : Math.round(100 * (2 * r() - 1)), D: Math.round(100 * (2 * r() - 1)), O: Math.floor(100 * r()), V: Math.floor(100 * r()) },
      spark: null, w52: r(), ivr: r() < 0.1 ? null : r(), im: 0.05 + 0.08 * r(), hm: 0.05 + 0.08 * r(), hr: 0.05, nw: r() < 0.3, dr: Math.floor(9 * r()) - 4, ed: q.ed === null ? null : addSessions(last, q.ed), edte: null,
    };
    row.edte = row.ed ? Math.round((Date.parse(row.ed) - Date.parse(session)) / 864e5) : null;
    q.row = row;
    rowsOf[side > 0 ? "long" : side < 0 ? "short" : "watch"].push(row);
  });
  const board = (side) => { const rows = rowsOf[side].sort((a, b) => Math.abs(b.s) - Math.abs(a.s) || (a.t < b.t ? -1 : 1)); rows.forEach((q, i) => { q.r = i + 1; }); return { v: 2, status: "ok", side, generatedAt, sessionDate: last, rows, universe: n, scored: track.length, deadBand: band, shed: 0, horizonSessions: 10 }; };
  const scoretrack = { v: 2, status: "ok", generatedAt, sessionDate: last, windowSessions: sessions, deadBand: band, sessions: days.map((d) => ({ d, source: "scores", names: n, preEpoch: false })), names: track };
  const ideas = { v: 1, status: "ok", sessionDate: last, generatedAt, built: 9, n: 2, rows: [{ t: "SYA101", id: "call-debit-spread", structure: "call debit spread", dir: "bull", grade: 2 }, { t: "NVDA", id: "iron-condor", structure: "iron condor", dir: "flat", grade: 1 }] };

  const followed = [...INDEXES, ...SEVEN, ...METAL_FUNDS, ...METAL_STOCKS, ...INVENTED.slice(0, 24)], fields = ["px", "prev", "chg", "ncp", "npp", "net", "bull", "bear", "lean", "cv", "pv", "cvAsk", "pvAsk", "iv30", "ivRank", "im", "gOi", "gVol", "gDir", "pcr", "rvol", "vol", "cp", "pp", "cvBid", "pvBid", "iv30p", "qa"];
  const t = Array.from({ length: reads }, (_, i) => iso(at0 + (11 + 15 * i) * 6e4 + 25e3)), rows = {}, base = {}, px = {}, net = {}, gex = {}, ivs = {};
  truth.live = new Map(); truth.t = t;
  for (const k of followed) {
    const q = truth.name.get(k), iv30p = q ? q.iv30p : 0.12 + 0.4 * r(), prev = Math.round((q ? q.px : 30 + 500 * r()) * 100) / 100, day = iv30p / Math.sqrt(252), drift = 1.2 * gauss(r), first = Math.round(prev * (1 + day * 0.35 * gauss(r)) * 100) / 100;
    const walk = cum(Array.from({ length: reads }, () => 0.22 * gauss(r))), cells = walk.map((w, i) => (i ? Math.round((prev * (1 + day * (drift * i / reads + w)) - first) * 100) : 0)), flow = cum(Array.from({ length: reads }, () => 2400 * gauss(r))).map(Math.round);
    if (k === "SYA102") cells[9] = null;
    const end = Math.round((first + cells[reads - 1] * 0.01) * 100) / 100, chg = Math.round((end / prev - 1) * 1e6) / 1e6, ncp = Math.round(flow[reads - 1] * 1000 * (1.4 + r())), npp = ncp - flow[reads - 1] * 1000, cp = Math.round(4e7 * (0.2 + r())), pp = Math.round(3e7 * (0.2 + r())), bull = Math.round(0.45 * (cp + pp) * (0.8 + 0.3 * r())), bear = Math.round(0.45 * (cp + pp) * (0.8 + 0.3 * r()));
    rows[k] = [end, prev, chg, ncp, npp, ncp - npp, bull, bear, Math.round((bull - bear) / (cp + pp) * 1e6) / 1e6, 4000, 3000, 2000, 1400, Math.round(iv30p * 1.02 * 1e4) / 1e4, 40, 0.05, 1e8, 1e7, -2e7, 0.75, 0.8, 7000, cp, pp, 1900, 1500, iv30p, 1];
    base[k] = first; px[k] = cells; net[k] = flow; gex[k] = flow.map(() => 1); ivs[k] = flow.map(() => 1);
    truth.live.set(k, { px: end, prev, chg, iv30p, net: ncp - npp, lean: bull - bear, prem: cp + pp, price: cells.map((c) => (c === null ? null : first + c * 0.01)), path: flow.map((v) => v * 1000) });
  }
  const readAt = iso(now), fresh = (cadenceS) => ({ v: 1, readAt, vendorAt: iso(now - 4000), source: "worker", cadenceS, session, writer: "worker@tier1" });
  const strips = { v: 1, key: "live:strips", session, status: "ok", fresh: fresh(300), fields, units: {}, basis: {}, rows, asked: followed.length, returned: followed.length };
  const series = { v: 1, key: "live:strips:series", session, status: "ok", fresh: fresh(900), scale: { px: 0.01, net: 1000, gex: 10000, iv: 0.0001 }, units: {}, reset: null, t, base, cols: { px, net, gex, iv: ivs } };

  const alerts = [], expiries = [session, addSessions(session, 3), addSessions(session, 8), addSessions(session, 24), addSessions(session, 60)];
  for (let i = 0; i < 170; i++) {
    const own = i < 6 ? "SYA101" : i % 9 === 0 ? "SPY" : i % 11 === 0 ? "SPXW" : i % 14 === 0 ? "QQQ" : followed[Math.floor(followed.length * r())], cp = r() < 0.56 ? "C" : "P", prem = Math.round(1.2e5 * Math.exp(3.6 * r())), ask = r(), sided = 0.55 + 0.45 * r(), exp = expiries[Math.floor(expiries.length * r())], k = Math.round(20 + 300 * r());
    const spanStart = iso(at0 + Math.floor(340 * r()) * 6e4 + Math.floor(59e3 * r()));
    alerts.push({ t: own, oc: own + exp.slice(2).replaceAll("-", "") + cp + String(k * 1000).padStart(8, "0"), cp, k, exp, prem, size: Math.round(prem / 300), trades: 1 + Math.floor(30 * r()), askPrem: Math.round(prem * sided * ask), bidPrem: Math.round(prem * sided * (1 - ask)), sweep: r() < 0.4, floor: r() < 0.1, single: true, opening: r() < 0.5, oi: 1000, voi: 1.2, ivStart: 0.4, ivEnd: 0.41, px: 100, spanStart, spanEnd: spanStart, rule: "RepeatedHits", ruleId: "x" + i, st: null, firstAt: spanStart, lastAt: spanStart, reads: 1 });
  }
  alerts.sort((a, b) => b.prem - a.prem);
  const flowalerts = { v: 2, status: "ok", key: "live:alerts", session, generatedAt: readAt, sessionDate: session, readAt, readDay: session, refreshed: "intraday", fresh: fresh(900), rows: alerts, seen: alerts.length, unusable: 0, shed: 0, cap: 180, coverage: {}, notes: {} };

  const steps = 70, minute = (i) => iso(at0 + 5 * i * 6e4), line = (size) => cum(Array.from({ length: steps }, () => size * gauss(r))).map(Math.round), tide = { c: line(7e6), p: line(5e6) };
  truth.tide = { call: tide.c, put: tide.p, net: tide.c.map((v, i) => v - tide.p[i]), t: tide.c.map((_, i) => minute(i)) };
  const book = (size, extra = {}) => { const c = line(size), p = line(size); return { status: "ok", reason: null, date: session, basis: "cumulative", check: "agrees", n: steps, seen: steps, dropped: 0, t: tide.c.map((_, i) => minute(i)), ncp: c, npp: p, nv: c.map(() => 0), px: c.map((_, i) => 600 + i / 10), net: c.map((v, i) => v - p[i]), firstAt: minute(0), lastAt: minute(steps - 1), ...extra }; };
  const etfs = ["SPY", ...SECTORS.map((q) => ETF[q])], live = {
    v: 1, key: "live:market", session, status: "ok", fresh: fresh(300), units: {}, tide: { status: "ok", reason: null, date: session, basis: "cumulative", check: null, n: steps, seen: steps, dropped: 0, t: truth.tide.t, ncp: tide.c, npp: tide.p, nv: tide.c.map(() => 0), net: truth.tide.net, firstAt: minute(0), lastAt: minute(steps - 1) },
    sectors: { status: "ok", reason: null, rows: etfs.map((e, i) => ({ etf: e, name: i ? SECTORS[i - 1] : "S&P 500", px: 100 + i, prev: 100, chg: Math.round(1e4 * 0.01 * gauss(r)) / 1e4, callPrem: 5e6, putPrem: 4e6, bull: 3e6, bear: 2.8e6, net: 2e5, lean: 0.02, leanWhy: null, callVol: 1, putVol: 1, vol: 1 })) }, last: { tideNet: truth.tide.net[steps - 1] },
  };
  const cap = { value: 0.0052, coverage: 1, n, of: n, effN: 21.4, dollarNet: -1.4e8, equal: -0.0007, at: readAt, reason: null };
  const breadth = { v: 1, key: "live:breadth", session, status: "ok", fresh: fresh(900), units: {}, sectors: { t: truth.tide.t, rows: Object.fromEntries(SECTORS.map((q) => [q, { ...book(1.2e6), etf: ETF[q] }])) }, etf: Object.fromEntries(INDEXES.map((e) => [e, book(2e6)])), dte: { zero: book(1.5e6, { expiration: "zero_dte" }), weekly: book(2e6, { expiration: "weekly" }), share: { value: 0.12 } }, cap };

  const tideDays = Array.from({ length: 252 }, (_, i) => { const d = addSessions(last, i - 251), c = Math.round(3e8 * gauss(r)), p = Math.round(2e8 * gauss(r)); return [d, c, p, c - p, 480 + i / 2, 479 + i / 2]; });
  truth.days = tideDays;
  const daily = { v: 1, status: "ok", generatedAt, sessionDate: last, index: { symbol: "QQQ", label: "QQQ (Nasdaq-100 fund)" }, cols: ["d", "netCall", "netPut", "net", "close", "open"], days: tideDays, follow: null, followDay: null, counts: { window: 252, held: 252, absent: 0 } };
  const tilts = names.map((q) => truth.name.get(q).tilt), bull = tilts.filter((v) => v > 0).length, bear = tilts.filter((v) => v < 0).length;
  const funds = nightlyFunds({ session: last });
  const market = {
    v: 2, status: "ok", generatedAt, sessionDate: last, funds, n, screened: n + 40, premium: { netPositive: 5e8, netNegative: 4e8, net: 1e8, priced: n, oneLegged: 0, tilt: 0.1, topShare: 0.3 }, breadth: { bull, bear, flat: n - bull - bear, unpriced: 0, tilt: (bull - bear) / (bull + bear) },
    pcr: { volume: 0.61, premium: 0.55, quotedVolume: n, quotedPremium: n }, aggressor: { callAsk: 11, callBid: 10, putAsk: 5, putBid: 6, callLift: 0.52, putLift: 0.45, quoted: n }, vol: { iv30dMedian: 0.4, iv30dQuoted: n, ivRankMedian: 0.31, ivRankQuoted: n }, capTide: { v: 1, value: 0.0139, reason: null, coverage: 1, n, of: n, effN: 20, dollarNet: 3e7, equal: 0.02, excluded: {}, top: [] },
    session: { stocks: { calls: 1.5e10, puts: 7.4e9, n, of: n }, funds: { calls: 1.9e10, puts: 1.4e10, n: 71, of: 77 }, total: 5.6e10 }, notes: {},
  };
  const total = Array.from({ length: 20 }, (_, i) => { const d = addSessions(last, -i); return { date: d, callPrem: 4e10 * (0.9 + 0.2 * r()), callVol: Math.round(5e7 * (0.9 + 0.2 * r())), putPrem: 2.7e10 * (0.9 + 0.2 * r()), putVol: Math.round(3.4e7 * (0.9 + 0.2 * r())) }; });
  const pulse = {
    v: 2, status: "ok", generatedAt, sessionDate: last, readAt: generatedAt, readDay: last, refreshed: "nightly", notes: {}, cadenceMinutes: 5, tide: { status: "ok", points: Array.from({ length: 78 }, (_, i) => ({ t: iso(Date.parse(last + "T" + open + ":00Z") + 5 * i * 6e4), callPrem: 1e6 * i, putPrem: -4e5 * i, vol: 10 })), seen: 78, cap: 480, shed: 0 },
    totals: { status: "ok", rows: total, seen: 252, cap: 20, shed: 232 }, netImpact: { status: "ok", rows: followed.slice(0, 20).map((k) => ({ t: k, netPrem: Math.round(1e7 * gauss(r)) })), seen: 20, cap: 20, shed: 0 },
    oiChange: { status: "ok", rows: Array.from({ length: 20 }, (_, i) => { const own = INVENTED[i % 9], exp = i === 4 ? last : expiries[2 + (i % 3)], k = 20 + 5 * i; return { t: own, oc: own + exp.slice(2).replaceAll("-", "") + (i % 3 ? "C" : "P") + String(k * 1000).padStart(8, "0"), cp: i % 3 ? "C" : "P", k, exp, ratio: 1.2, diff: 50000 - 1900 * i, currOi: 90000 - 1000 * i, prevOi: 40000 + 900 * i, vol: 51000, trades: 12, avgPx: 0.29, pctOfTotal: 0.4 }; }), seen: 100, cap: 20, shed: 80 },
    insiders: { status: "ok", rows: [] }, darkpool: { status: "ok", rows: [] }, seasonality: { status: "ok", rows: [] }, totalsHistory: { status: "ok", date: last, sameSession: true, n: 252, from: tideDays[0][0], to: last, pcVolume: { now: 0.645, mean: 0.789, sd: 0.097, z: -1.48, reason: null }, pcPremium: { now: 0.63, mean: 0.84, sd: 0.38, z: -0.55, reason: null }, volume: { now: 8.6e7, pct: 0.96 } },
  };
  const curve = (a, b) => ({ status: "ok", date: last, tenors: [1, 5, 7, 14, 30, 60, 90, 180, 365], iv: [0, 0.2, 0.3, 0.45, 0.6, 0.75, 0.82, 0.93, 1].map((q) => Math.round((a + (b - a) * q) * 1e4) / 1e4), ts: 0.1, fs: 0.1, steep: 1.2, shape: "contango", frontInverted: false, ivp: 40, rv20: 0.3, close: 700 });
  const regime = {
    v: 1, status: "ok", generatedAt, sessionDate: last, volCurve: { status: "ok", byIndex: { SPY: curve(0.1, 0.19), QQQ: curve(0.14, 0.26), IWM: curve(0.12, 0.24) } }, zeroDte: { status: "ok" }, etfTide: { status: "ok", byEtf: {} }, impliedCorrelation: { status: "ok", byIndex: {} },
    fundFlows: { status: "ok", byEtf: Object.fromEntries([["SPY", -6016716875, -29102609889, -2.82, 255, -2], ["QQQ", 0, 2631968265, -0.07, 195, -2], ["IWM", 3426844750, 3232624338, 1.7, 223, -3]].map(([t, usd, sum, z, n, back]) => [t, { status: "ok", date: addSessions(last, back), sameSession: false, changeShares: Math.sign(usd) * 1e6, changeUsd: usd, fomc: false, cum20Usd: sum, z20: z, n, reason: null, window: 20 }])) },
    sectors: { status: "ok", rows: SECTORS.map((q) => ({ sector: q, status: "ok", date: last, sameSession: true, ncp: 3e6, npp: 1e6, net: Math.round(2e7 * gauss(r)), dir: 1, vol: 1, points: 390 })) },
  };
  const tickers = ["SPY", "QQQ", "IWM", "DIA", "XLK", "XLE", "XLF"];
  const voldesk = {
    v: 1, status: "ok", session: last, sessionDate: last, generatedAt, term: { funds: Object.fromEntries(["SPY", "QQQ", "IWM", "DIA"].map((k, j) => [k, { status: "ok", points: [3, 7, 14, 30, 60, 90, 180, 365].map((d, i) => [d, Math.round((0.11 + 0.03 * j + 0.011 * i) * 1e4) / 1e4]), iv30: 0.143 + 0.03 * j, iv90: 0.166 + 0.03 * j, slope: 2.3, state: "contango", asOf: last }])), futures: { status: "plan", why: "plan", points: [] } },
    ivrv: Object.fromEntries(["SPY", "QQQ", "IWM", "DIA"].map((k, j) => [k, { status: "failed", why: "absent", stats: { iv: 0.143 + 0.03 * j, ivHigh: 0.33 + 0.03 * j, ivLow: 0.11 + 0.02 * j, rv: 0.2 + 0.05 * j, ivPlace: 0.15 } }])), matrix: null, site: { implied: 0.2506, realized21: 0.5146, realized63: 0.3891, asOf: last }, character: { status: "unshaped" }, audit: null, basis: {},
  };
  const pairs = tickers.length * (tickers.length - 1) / 2, corr = () => Array.from({ length: pairs }, () => [Math.round(1e4 * (0.2 + 0.75 * r())) / 1e4, 63]);
  voldesk.matrix = { tickers, "3M": { status: "ok", cells: corr(), minDate: addSessions(last, -63), maxDate: last, sectorAvg: null }, "1Y": { status: "ok", cells: corr(), minDate: addSessions(last, -252), maxDate: last, sectorAvg: null } };
  const vol = { v: 1, key: "live:vol", session, status: "ok", fresh: fresh(900), units: {}, index: Object.fromEntries(["SPY", "QQQ", "IWM", "DIA"].map((k, j) => [k, { status: "ok", date: session, ...Object.fromEntries([["v1", 0.1], ["v5", 0.11], ["v7", 0.115], ["v14", 0.122], ["v30", 0.135], ["v60", 0.15], ["v90", 0.158], ["v180", 0.17], ["v365", 0.18]].map(([q, v]) => [q, Math.round((v + 0.04 * j) * 1e4) / 1e4])), rv: 0.2 + 0.02 * j }])) };

  const card = (tk) => {
    const q = truth.name.get(tk);
    if (!q || !q.row) return null;
    const closes = [], w = rng(tk.length * 991 + tk.charCodeAt(3) * 7 + seed); let v = q.px * 0.8;
    for (let i = 0; i < 251; i++) { v *= 1 + 0.014 * (w() - 0.485); const c = i === 250 ? q.px : Math.round(v * 100) / 100; closes.push([addSessions(last, i - 250), c, c, c, c, 1e6]); }
    const x = Array.from({ length: 41 }, (_, i) => Math.round(q.px * (0.9 + 0.005 * i) * 100) / 100);
    return { v: 2, status: "ok", ticker: tk, sessionDate: last, generatedAt, depth: "deep", panels: {
      context: { status: "ok", candles: closes, lead: { say: tk + " sits at the middle of its 251-session range." } },
      levels: { status: "ok", levels: [{ kind: "call_wall", label: "Call wall", px: Math.round(q.px * 1.05 * 100) / 100 }, { kind: "put_wall", label: "Put wall", px: Math.round(q.px * 0.95 * 100) / 100 }, { kind: "zero_gamma", label: "Zero gamma", px: Math.round(q.px * 0.98 * 100) / 100 }, { kind: "max_pain", label: "Max pain", px: Math.round(q.px * 100) / 100, thin: true }], zeroGamma: { profile: { x, g: x.map((p) => (p - q.px * 0.98) * 1e6) } } },
      pricedMove: { status: "ok", low: Math.round(q.px * 0.93 * 100) / 100, high: Math.round(q.px * 1.07 * 100) / 100, movePerc: 0.07 },
    } };
  };
  const assets = { v: 1, status: "ok", t: [...names, ...INDEXES, ...METAL_FUNDS], nm: [...names, ...INDEXES, ...METAL_FUNDS].map((k) => (k === "SYB107" ? "Fixture <img src=x> House" : /^SY[A-J]\d/.test(k) ? "Fixture House " + k.slice(3) : k + " fixture")), lg: [...names, ...INDEXES, ...METAL_FUNDS].map(() => 0), d: [] };

  let told = null;
  return {
    truth, now, session, last,
    body: { get reading() { return (told ||= bodyOf(nightReading(last), now)); }, "board:long": board("long"), "board:short": board("short"), "board:watch": board("watch"), scoretrack, ideas, universe, market, pulse, regime, "tide-daily": daily, flowalerts, voldesk, names: assets },
    live: { market: live, breadth, vol, strips, "strips:series": series, funds: liveFunds({ session, at: now - 60e3 }), alerts: flowalerts }, card,
  };
}

const VARS = (() => {
  const text = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8"), out = {};
  for (const line of text.slice(text.indexOf("[vars]") + 6).split(/\n\[/)[0].split("\n")) { const m = /^([A-Z][A-Z0-9_]*)\s*=\s*"([^"]*)"/.exec(line); if (m) out[m[1]] = m[2]; }
  return out;
})();
const table = createRouter(flowsPageRows({
  currentFlowsUser: async (request) => (request.headers.get("X-Test-User") ? { username: request.headers.get("X-Test-User") } : null),
  readFlowsSummary: async () => null, isOwner: () => false, voldeskOn: () => true, scenesOn: () => true,
}));
export async function pageHtml(pathname, env = {}) {
  const url = new URL(pathname, "https://bench.test");
  const res = await table.handle({ request: new Request(url, { headers: { "X-Test-User": "test" } }), url, env: { ...VARS, FLOWS_SHEETS: "", FLOWS_SNOW: "off", FLOWS_ORACLE: "off", FLOWS_RT_MODE: "off", FLOWS_DESIGN: "2", ...env }, ctx: {} });
  if (!res || res.status !== 200) throw new Error("no page at " + pathname + " (" + (res && res.status) + ")");
  return res.text();
}
export const SIZE = Object.freeze({ desk: { width: 1440, height: 900 }, wide: { width: 2560, height: 1440 }, tablet: { width: 1024, height: 768 }, phone: { width: 390, height: 844 } });
export async function openPage(browser, world, pathname, { size = "desk", reduced = true, env = {}, ...rest } = {}) {
  const phone = size === "phone", context = await browser.newContext({ viewport: SIZE[size], hasTouch: phone, isMobile: phone, reducedMotion: reduced ? "reduce" : "no-preference", timezoneId: "Asia/Tokyo" }), page = await context.newPage(), errors = [], seen = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.asked = [];
  page.on("request", (r) => page.asked.push(new URL(r.url()).pathname));
  await page.clock.install({ time: world.now });
  if (rest.hold && rest.hold.patient) await page.addInitScript(() => { const own = window.setTimeout; window.setTimeout = (f, ms, ...a) => (ms >= 15000 ? -1 : own(f, ms, ...a)); });
  const kept = new Map(), first = pathname.replace(/[?#].*$/, "");
  await serve(page, world, async (u) => { if (!kept.has(u.pathname)) kept.set(u.pathname, await pageHtml(u.pathname, env)); return kept.get(u.pathname); }, { ...rest, seen });
  kept.set(first, await pageHtml(first, env));
  await page.goto("https://bench.test" + pathname, { waitUntil: "load" });
  return { context, page, errors, seen, async done() { await context.close(); } };
}

export function answer(world, u, over = {}) {
  const route = u.pathname.replace("/api/flows/", ""), q = u.searchParams, has = (k) => Object.hasOwn(over, k);
  if (u.pathname === "/api/me/state") return has("me/state") ? over["me/state"] : { member: "test", version: 0, maxNames: 200, mode: "server", reason: null, watchlist: null, unreadable: false };
  if (u.pathname === "/api/me/since") return has("me/since") ? over["me/since"] : { v: 1, state: "first", serverNow: world.now, lastVisitMs: null, latestMs: world.now, session: world.last, base: null, missed: 0, status: "This is your first visit. Changes since now will appear here next time.", groups: [] };
  if (route === "lk") {
    const keys = String(q.get("k") || "").split(",").filter(Boolean), get = (k) => (has("lk:" + k) ? over["lk:" + k] : world.live[k] || null);
    if (keys.length === 1) return get(keys[0]);
    const out = {};
    for (const k of keys) { const p = get(k); out[k] = p ? { status: "ok", payload: p, updatedAt: world.now, fresh: { state: "live", reason: null, klass: "market", readAt: p.fresh.readAt, source: "worker", cadenceS: 300, session: p.session, liveUntil: null, staleAt: null } } : { status: "pending" }; }
    return { serverNow: world.now, phase: { phase: "rth", endsAt: null }, keys: out };
  }
  if (route === "now") return { serverNow: world.now, tier1: { at: new Date(world.now - 6e4).toISOString(), okAt: new Date(world.now - 6e4).toISOString(), why: null }, clock: null, expected: world.last, phase: { phase: "rth", endsAt: null }, keys: {} };
  const key = route === "board" ? "board:" + (q.get("side") || "long") : route === "card" ? "card:" + q.get("t") : route;
  if (has(key)) return over[key];
  if (route === "card") return world.card(q.get("t"));
  if (route === "universe" && q.get("cols")) {
    const want = new Set(q.get("cols").split(",")), U = world.body.universe, pick = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => want.has(k)));
    return { v: 1, status: "ok", generatedAt: U.generatedAt, sessionDate: U.sessionDate, fresh: U.fresh, n: U.n, projection: [...want].sort(), t: U.t, ...(want.has("sec") ? { sectors: U.sectors, sec: U.sec } : {}), cols: pick(U.cols), units: pick(U.units), hz: U.hz, ahead: U.ahead, edUnstated: U.edUnstated, edUnstatedThrough: U.edUnstatedThrough };
  }
  return world.body[key] === undefined ? null : world.body[key];
}

export function gate(test) {
  let go;
  const until = new Promise((r) => { go = r; });
  return { test: (key) => test.test(key), until, go };
}
export function turns(back) {
  const waiting = [];
  let open = false;
  return {
    patient: true, test: () => !open,
    until: (key) => new Promise((go) => { waiting.push([key, go]); }),
    async release(page) {
      const order = [];
      for (let still = 0, n = -1; still < 3; n = waiting.length) { await page.waitForTimeout(200); still = waiting.length && waiting.length === n ? still + 1 : 0; }
      for (let idle = 0; idle < 4;) {
        if (!waiting.length) { idle++; await page.waitForTimeout(200); continue; }
        idle = 0;
        waiting.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
        const [key, go] = back ? waiting.pop() : waiting.shift(), landed = page.waitForEvent("requestfinished", { predicate: (r) => r.url().endsWith(key), timeout: 20000 }).catch(() => null);
        order.push(key);
        go();
        await landed;
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
      }
      open = true;
      return order;
    },
  };
}
export const portrait = (page, root) => page.evaluate((sel) => {
  const host = document.querySelector(sel), seen = (n) => n.getClientRects().length > 0;
  return { text: host.innerText.split("\n"), marks: [...host.querySelectorAll("svg")].filter(seen).map((n) => n.outerHTML.replace(/\blx[a-z]+\d+\b/g, "lx")), lights: [...host.querySelectorAll("canvas")].filter(seen).map((c) => c.toDataURL()) };
}, root);
export function parted(a, b) {
  for (const k of ["text", "marks", "lights"]) {
    const i = a[k].findIndex((x, j) => x !== b[k][j]), at = i < 0 && a[k].length !== b[k].length ? Math.min(a[k].length, b[k].length) : i;
    if (at < 0) continue;
    const x = String(a[k][at]), y = String(b[k][at]), c = [...x].findIndex((q, j) => q !== y[j]), from = Math.max(0, c - 60);
    return [k, at, a[k].length, b[k].length, k === "lights" ? "" : x.slice(from, from + 150), k === "lights" ? "" : y.slice(from, from + 150)];
  }
  return null;
}
export const places = (page, ids) => page.evaluate((list) => Object.fromEntries(list.map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [id, [Math.round(r.top + scrollY), Math.round(r.left), Math.round(r.width)]]; })), ids);
export const cutRings = (page, root) => page.evaluate((sel) => {
  const kinds = new Map(), out = [], seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest("[inert]"); };
  for (const e of document.querySelector(sel).querySelectorAll("button, a[href], input, summary, [tabindex='0']")) {
    if (e.disabled || !seen(e)) continue;
    const k = e.tagName + "." + e.className + ">" + (e.closest(".mk-pane, .bd-hero, .bd-body, .bd-tools") || {}).id, own = kinds.get(k);
    if (own) own[1] = e; else kinds.set(k, [e, e]);
  }
  for (const [k, pair] of kinds) for (const e of new Set(pair)) {
    e.focus({ preventScroll: true });
    const c = getComputedStyle(e), wide = c.outlineStyle === "none" ? 0 : parseFloat(c.outlineWidth) || 0, by = wide + (parseFloat(c.outlineOffset) || 0), r = e.getBoundingClientRect();
    for (let p = e.parentElement; wide && p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const q = p.getBoundingClientRect(), L = q.left + p.clientLeft, T = q.top + p.clientTop, R = L + p.clientWidth, B = T + p.clientHeight;
      if (r.left < L - 0.6 || r.right > R + 0.6 || r.top < T - 0.6 || r.bottom > B + 0.6) break;
      const over = Math.max(L - r.left + by, T - r.top + by, r.right + by - R, r.bottom + by - B);
      if (over > 0.6) { out.push(k + " " + e.textContent.trim().slice(0, 20) + " by " + Math.round(over * 10) / 10 + " px"); break; }
    }
  }
  if (document.activeElement) document.activeElement.blur();
  return out;
}, root);
export const shifts = (page) => page.evaluate(() => new Promise((done) => {
  const drawn = (n) => (n && n.nodeName.startsWith("::") ? n.parentNode : n), named = (n) => n.id || (n.getAttribute && n.getAttribute("class")) || n.nodeName, said = (n) => (n ? (drawn(n) && drawn(n) !== n ? named(drawn(n)) + n.nodeName : named(n)) : "?");
  const inBar = (e) => (e.sources || []).length > 0 && e.sources.every((q) => { const n = drawn(q.node); return n instanceof Element && Boolean(n.closest("#fxBar")); });
  const out = [], watch = new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!inBar(e)) out.push([Math.round(e.value * 1e4) / 1e4, (e.sources || []).map((q) => said(q.node)).join("+").slice(0, 80)]); });
  watch.observe({ type: "layout-shift", buffered: true });
  setTimeout(() => { watch.disconnect(); done(out); }, 250);
}));

export async function serve(page, world, html, { over = {}, patch = null, hold = null, fail = null, seen = [] } = {}) {
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      const own = patch && patch[u.pathname];
      if (!own) return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
      let src = fs.readFileSync(f, "utf8");
      for (const [from, to] of own) { if (src.split(from).length !== 2) throw new Error("mutant anchor must occur once in " + u.pathname + ": " + from.slice(0, 90)); src = src.replace(from, () => to); }
      return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
    }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "rt_off", message: "off" } }) });
    if (u.pathname.startsWith("/api/")) {
      const key = u.pathname.replace("/api/flows/", "").replace("/api/", "") + u.search;
      seen.push(key);
      if (hold && hold.test(key)) { if (!hold.until) return; await (typeof hold.until === "function" ? hold.until(key) : hold.until); }
      if (fail && fail.test(key)) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal", message: "x" } }) });
      const body = answer(world, u, over);
      if (body === null) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "not_found", message: "none" } }) });
      return route.fulfill({ contentType: "application/json", headers: { "x-payload-updated": String(world.now) }, body: JSON.stringify(body) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: typeof html === "function" ? await html(u) : html });
    return route.fulfill({ status: 404, body: "" });
  });
  return seen;
}
