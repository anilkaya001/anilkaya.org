import { mulberry32 } from "../../shared/flows-stats.js";

export const DAY = "2026-12-07";
export const BUILT = "2026-12-07T23:10:00.000Z";
export const NOW = Date.parse("2026-12-08T16:05:00.000Z");
export const TODAY = "2026-12-08";
export const AHEAD = Object.freeze(["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14"]);
export const A = "SYA101", B = "SYB202";

const simpson = (f, a, b, n = 2000) => { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return (s * h) / 3; };
const density = (t) => Math.exp((-t * t) / 2) / Math.sqrt(2 * Math.PI);
export const Phi = (x) => (x > 9 ? 1 : x < -9 ? 0 : 0.5 + simpson(density, 0, x, 400));
export const bisect = (f, lo, hi, n = 90) => { const up = f(hi) > f(lo); for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if ((f(m) > 0) === up) hi = m; else lo = m; } return (lo + hi) / 2; };

export const sviVar = (p, k) => p.a + p.b * (p.rho * (k - p.m) + Math.sqrt((k - p.m) ** 2 + p.sigma ** 2));
export const volAt = (e, K) => Math.sqrt(sviVar(e.smile.params, Math.log(K / e.forward.F)) / e.T);
export const callAt = (e, K) => { const F = e.forward.F, w = sviVar(e.smile.params, Math.log(K / F)), s = Math.sqrt(w), d1 = (Math.log(F / K) + w / 2) / s; return F * Phi(d1) - K * Phi(d1 - s); };
export const aboveAt = (e, K) => { const h = K * 2e-4; return (callAt(e, K - h) - callAt(e, K + h)) / (2 * h); };

const EXPIRIES = Object.freeze([["2026-12-11", 4, 4, 0.52], ["2026-12-18", 11, 9, 0.47], ["2027-01-15", 39, 27, 0.44], ["2027-02-19", 74, 51, 0.42], ["2027-06-18", 193, 132, 0.41]]);

function expiry([day, dte, sessions, iv], S, { rho = -0.45, fit = 1, n = 14 } = {}) {
  const T = dte / 365, r = 0.041, F = S * Math.exp(r * T), m = 0.02, sigma = 0.09 + 0.25 * Math.sqrt(T), unit = rho * -m + Math.sqrt(m * m + sigma * sigma), a = 0.2 * iv * iv * T, b = (iv * iv * T - a) / unit, sd = iv * Math.sqrt(T), kq = [-2.2 * sd, 1.9 * sd];
  const e = { expiry: day, dte, sessions, hSessions: sessions, T, forward: { F, D: Math.exp(-r * T), r, qImpl: 0, pairs: 8, method: "parity" }, smile: { method: "svi", n, fitInSpread: fit, rmseIvPts: 0.1, atmIv: iv, params: { a, b, rho, m, sigma }, checks: { ok: true }, kq, dk: (kq[1] - kq[0]) / 13 } };
  const strike = (target) => bisect((k) => Phi(-k / Math.sqrt(sviVar(e.smile.params, k)) + Math.sqrt(sviVar(e.smile.params, k)) / 2) - target, -2, 2), at = (k) => Math.sqrt(sviVar(e.smile.params, k) / T), p = at(strike(0.75)), c = at(strike(0.25)), dns = at(bisect((k) => k - sviVar(e.smile.params, k) / 2, -1, 1));
  e.smile.rr25 = p - c;
  e.smile.bf25 = (p + c) / 2 - dns;
  return e;
}

const LAW_BINS = 64;
export const lawVol = 0.38;
const knot = (h) => {
  const s = lawVol * Math.sqrt(h / 252), q = (u) => bisect((x) => Phi(x) - u, -8, 8), z = Array.from({ length: LAW_BINS + 1 }, (_, i) => (i === 0 ? -Infinity : i === LAW_BINS ? Infinity : q(i / LAW_BINS)));
  return { h, edges: z.map((x) => (x === -Infinity ? 0 : x === Infinity ? null : Math.exp(s * x - (s * s) / 2))), means: Array.from({ length: LAW_BINS }, (_, i) => LAW_BINS * (Phi(z[i + 1] - s) - Phi(z[i] - s))) };
};
let LAW = null;
const law = () => (LAW = LAW || { model: "garch", drift: "forward", grade: 3, why: [], knots: EXPIRIES.map((x) => knot(x[2])) });

export const READ = "2026-12-07T20:38:00.000Z";

export function card(t = A, { S = 214.36, seed = 11, bars = 200, engine = true, grid = true, level = 1, rho = -0.45, fit = 1, spot = S } = {}) {
  const rnd = mulberry32(seed), days = [], path = [1];
  for (let d = Date.parse(DAY + "T00:00:00Z"); days.length < bars; d -= 864e5) if (new Date(d).getUTCDay() % 6 !== 0) days.unshift(new Date(d).toISOString().slice(0, 10));
  while (path.length < bars) path.push(path[path.length - 1] * Math.exp(0.022 * (rnd() + rnd() + rnd() - 1.48)));
  const candles = days.map((d, i) => { const c = i === bars - 1 ? S : Math.round((path[i] * S * 100) / path[bars - 1]) / 100; return [d, c * 0.995, c * 1.01, c * 0.985, c, 1e6]; });
  const strikes = Array.from({ length: 21 }, (_, i) => Math.round(S * (0.85 + 0.015 * i) / 2.5) * 2.5), dates = ["2026-12-11", "2026-12-18", "2027-01-15"];
  const gamma = strikes.map((K, i) => dates.map((_, j) => ((i * 5 + j * 3) % 13 === 0 ? null : Math.round((K >= S ? 1 : -1) * 3e6 * (1 + 0.3 * j) * Math.exp(-(((K - S) / (0.06 * S)) ** 2)) * (1 + 0.2 * ((i + j) % 3))))));
  const rows = engine ? EXPIRIES.map((x) => expiry([x[0], x[1], x[2], x[3] * level], spot, { rho, fit })) : [], shown = rows.filter((e) => ["2026-12-18", "2027-01-15"].includes(e.expiry)), steps = [0.12, 0.08, 0.04, 0, -0.04, -0.08, -0.12];
  return {
    v: 14, ticker: t, depth: "board", nm: "Synthetic Works " + t, sector: "Technology", generatedAt: BUILT, sessionDate: DAY, score: 41, zeroGamma: Math.round(S * 0.985 * 100) / 100, atr: S * 0.02,
    x: { vol: { v: 1, asOf: DAY, iv30: 0.4512, iv30Pct: 0.8123, rv21: 0.3345, rv21Pct: 0.4021 } },
    engine: engine ? { v: 1, status: "ok", asOf: DAY, quotes: { basis: "preclose", at: READ, px: spot }, spot, atr: S * 0.02, rate: 0.041, expiries: rows, pLaw: law() } : null,
    panels: {
      context: { status: "ok", asOf: DAY, candles },
      pricedMove: { status: "ok", asOf: DAY, spot: S, sessions: 10, impliedMove: 0.0899, impliedLow: S * 0.914, impliedHigh: S * 1.0941, rvForward: 0.392, rvForwardGrade: 2 },
      levels: { status: "ok", spot: S, zeroGamma: { atSpot: 18.4e6 }, levels: [["call_wall", 225], ["put_wall", 200], ["max_pain", 212.5], ["zero_gamma", Math.round(S * 0.985 * 100) / 100], ["strike_sum_crossing", 230]].map(([kind, p]) => ({ kind, label: kind, px: p })) },
      surface: grid ? { status: "ok", asOf: DAY, spot: S, expiries: dates, strikes, grid: gamma, oi: { source: "oi", gamma, charm: null, vanna: null } } : { status: "unavailable" },
      ivSurface: engine ? { status: "ok", expiries: shown.map((e) => ({ expiry: e.expiry, days: e.dte })), rows: steps, strike: steps.map((x) => shown.map((e) => Math.round(e.forward.F * (1 + x)))), iv: steps.map((x, i) => shown.map((e) => (i === 6 ? null : volAt(e, Math.round(e.forward.F * (1 + x))) + 0.001 * (i % 2 ? 1 : -1)))) } : { status: "unavailable" },
    },
  };
}

const osi = (t, day, cp, K) => t.replace(/[^A-Z]/g, "") + day.slice(2, 4) + day.slice(5, 7) + day.slice(8, 10) + cp + String(Math.round(K * 1000)).padStart(8, "0");
export function quotes(c = card(), { half = 0.01, at = READ, step = 5 } = {}) {
  const q = [];
  for (const e of c.engine.expiries) for (let K = Math.ceil((c.engine.spot * 0.7) / step) * step; K <= c.engine.spot * 1.3; K += step) {
    const call = e.forward.D * callAt(e, K), put = call - e.forward.D * (e.forward.F - K);
    for (const [cp, mid] of [["C", call], ["P", put]]) { const wide = Math.max(0.01, half * mid); if (mid > 0.03) q.push([osi(c.ticker, e.expiry, cp, K), Math.round((mid - wide) * 1e4) / 1e4, Math.round((mid + wide) * 1e4) / 1e4]); }
  }
  q.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { v: 1, ticker: c.ticker, sessionDate: DAY, generatedAt: at, px: c.engine.spot, n: q.length, twoSided: q.length, q };
}

export const cardX = (o = {}) => ({
  v: 3, ticker: A, sessionDate: DAY, generatedAt: BUILT, earnings: { next: { d: "2026-12-16", sessions: 7, confirmed: false } },
  cone: { status: "ok", tenors: [[7, 0.5, 0.21, 0.29, 0.34, 0.42, 0.71, 0.86], [30, 0.4512, 0.24, 0.3, 0.35, 0.41, 0.62, 0.81], [90, 0.43, 0.27, 0.32, 0.36, 0.4, 0.55, 0.79], [180, 0.42, 0.28, 0.33, 0.365, 0.39, 0.5, 0.83]].map(([days, iv, min, q1, median, q3, max, pct]) => ({ days, iv, min, q1, median, q3, max, pct })) }, ...o,
});

const SCALES = { px: 100, chg: 1e4, sig: 1e5, iv30: 1e3, ivp: 1, vrp: 1e3, rv20: 1e3, dIv1d: 1e3, dIv1w: 1e3, ts: 1e3, im5: 1e3, im30: 1e3, mcap: 1e-6, tilt: 1e3, gexAdv: 1e4, dDelta: 1e4, si: 1e3, ins3m: 1e5, rvol: 100, rsi: 10, erq: 100, ed: 1, rd: 1 };
export const SECTORS = Object.freeze(["Technology", "Energy", "Healthcare", "Financial Services"]);
const NONE = { px: 0.02, chg: 0.04, sig: 0.1, si: 0.2, ins3m: 0.3, erq: 0.4 };

export function universe({ n = 90, seed = 3 } = {}) {
  const rnd = mulberry32(seed), z = () => rnd() + rnd() + rnd() + rnd() - 2, t = [], raw = [];
  for (let i = 0; i < n; i++) {
    const iv = 0.18 + 0.7 * rnd() * rnd(), sig = (iv / Math.sqrt(252)) * (0.7 + 0.5 * rnd());
    t.push(i === 0 ? A : i === 1 ? B : "SY" + String.fromCharCode(67 + (i % 20)) + String(100 + i));
    raw.push({ px: 5 + 400 * rnd(), chg: Math.expm1(sig * z() * 2.2), sig, iv30: iv, ivp: Math.floor(100 * rnd()), vrp: 0.12 * z(), rv20: iv * (0.7 + 0.5 * rnd()), dIv1d: 0.02 * z(), dIv1w: 0.05 * z(), ts: 0.1 * z(), im5: 0.6 * iv * Math.sqrt(5 / 252), im30: 0.6 * iv * Math.sqrt(21 / 252), mcap: Math.exp(21 + 6 * rnd()), tilt: 0.5 * z(), gexAdv: 0.03 * z(), dDelta: 0.02 * z(), si: 0.25 * rnd() * rnd(), ins3m: 0.0004 * z(), rvol: Math.exp(0.6 * z()), rsi: 20 + 60 * rnd(), erq: 0.4 + 1.6 * rnd(), ed: rnd() < 0.5 ? Math.floor(24 * rnd()) : null, rd: rnd() < 0.2 ? Math.floor(4 * rnd()) : null });
  }
  const cell = (k, r, i) => (r[k] === null || (NONE[k] && i > 1 && rnd() < NONE[k]) ? null : Math.round(r[k] * SCALES[k]));
  return { v: 9, status: "ok", sessionDate: DAY, generatedAt: BUILT, hz: 21, ahead: [...AHEAD], n, t, sectors: [...SECTORS], sec: t.map((_, i) => (i % 9 === 8 ? null : i % 4)),
    units: Object.fromEntries(Object.entries(SCALES).map(([k, s]) => [k, ["x", s]])), cols: Object.fromEntries(Object.keys(SCALES).map((k) => [k, raw.map((r, i) => cell(k, r, i))])), edUnstated: {}, edUnstatedThrough: 21 };
}

export const cellsOf = (u, k) => u.cols[k].map((v) => (v === null ? null : v / u.units[k][1]));

export function alerts({ n = 90, seed = 5, u = universe(), ...o } = {}) {
  const rnd = mulberry32(seed), rows = [], open = Date.parse(TODAY + "T14:30:00Z");
  for (let i = 0; i < n; i++) {
    const prem = Math.round(6e4 * Math.exp(4.5 * rnd())), side = rnd(), ask = Math.round(prem * side), bid = Math.round(prem * (1 - side) * rnd()), at = open + Math.floor(90 * rnd()) * 6e4, k = 5 * Math.floor(4 + 60 * rnd());
    rows.push({ t: i % 7 === 0 ? A : u.t[Math.floor(rnd() * u.t.length)], oc: "O" + i, cp: rnd() < 0.55 ? "C" : "P", k, exp: ["2026-12-11", "2026-12-18", "2027-01-15"][i % 3], prem, askPrem: i % 11 === 0 ? null : ask, bidPrem: i % 11 === 0 ? null : bid, sweep: rnd() < 0.3, opening: rnd() < 0.2, spanStart: new Date(at).toISOString(), firstAt: new Date(at + 9e4).toISOString() });
  }
  return { v: 1, session: TODAY, readAt: new Date(NOW).toISOString(), cap: 180, shed: 0, seen: n, record: { everEntered: n, kept: n, shed: 0 }, ...o, rows: rows.concat([{ t: "SYZ999", cp: "C", prem: 0 }, { t: 5, cp: "C", prem: 9e9 }, { t: "SYZ998", cp: "X", prem: 9e9 }, null]) };
}

export const strips = (u, o = {}) => ({ status: "ok", session: TODAY, readAt: new Date(NOW).toISOString(), fresh: { readAt: new Date(NOW).toISOString() }, fields: ["px", "chg", "iv30"], rows: Object.fromEntries(u.t.slice(0, 24).map((t, i) => [t, [t === A ? 220.5 : 50 + i, i % 5 === 4 ? null : (i - 11) / 400, 0.3]])), ...o });

const FUNDS = Object.freeze([["SPY", "S&P 500", -0.0164, -3.1e7, 0.0052], ["XLB", "Materials", 0.1434, 34256, -0.0044], ["XLC", "Communication Services", 0.3065, 521879, 0.0121], ["XLE", "Energy", 0.0373, 228867, 0.0099], ["XLF", "Financials", -0.03, -203989, -0.0002], ["XLI", "Industrials", 0.0451, 151496, 0.0037], ["XLK", "Information Technology", -0.1336, -1296656, -0.0015], ["XLP", "Consumer Staples", 0.2252, 864998, -0.0168], ["XLRE", "Real Estate", 0.1744, 2699, null], ["XLU", "Utilities", 0.1791, null, -0.0021], ["XLV", "Health Care", 0.3865, 1942340, 0.0007], ["XLY", "Consumer Discretionary", -0.3857, -202328, 0.0015]]);
export function market({ n = 20, seed = 11, start = 1.76e7, drift = -9e6, turn = 3 } = {}) {
  const rnd = mulberry32(seed), open = Date.parse("2026-12-08T14:30:00.000Z"), t = [], ncp = [], npp = [];
  let c = start, p = -4e6;
  for (let i = 0; i < n; i++) { t.push(new Date(open + i * 3e5).toISOString()); ncp.push(Math.round(c)); npp.push(Math.round(p)); c += (i >= n - 1 - turn ? 1.4e7 : drift) + 2.4e7 * (rnd() - 0.5); p += 1.1e7 * (rnd() - 0.5); }
  return { v: 1, key: "live:market", session: TODAY, fresh: { readAt: new Date(NOW).toISOString() }, tide: { status: "ok", date: TODAY, basis: "cumulative", t, ncp, npp, net: ncp.map((v, i) => v - npp[i]) },
    sectors: { status: "ok", rows: FUNDS.map(([etf, name, lean, net, chg]) => { const all = net === null ? null : Math.round(Math.abs(net / lean)); return { etf, name, lean, net, chg, bull: all === null ? null : (all + net) / 2, bear: all === null ? null : (all - net) / 2 }; }) } };
}

export function breadth({ seed = 29, n = 20, session = TODAY } = {}) {
  const rnd = mulberry32(seed), open = Date.parse("2026-12-08T14:30:00.000Z"), names = Object.keys({ Technology: 1, "Communication Services": 1, "Consumer Cyclical": 1, "Consumer Defensive": 1, "Financial Services": 1, Healthcare: 1, Industrials: 1, Energy: 1, "Basic Materials": 1, Utilities: 1, "Real Estate": 1 });
  const row = (i) => { const c = [], p = []; let a = 0, b = 0; for (let k = 0; k < n; k++) { a += 6e6 * (rnd() - 0.55 + i * 0.01); b += 5e6 * (rnd() - 0.5); c.push(Math.round(a)); p.push(Math.round(b)); } return { status: "ok", reason: null, date: session, n, ncp: c, npp: p }; };
  return { v: 1, key: "live:breadth", session, fresh: { readAt: new Date(NOW).toISOString() }, sectors: { t: Array.from({ length: n }, (_, k) => new Date(open + k * 3e5).toISOString()), rows: Object.fromEntries(names.map((x, i) => [x, row(i)])) } };
}

export const board = (side = "long") => ({ side, status: "ok", sessionDate: DAY, generatedAt: BUILT, rows: Array.from({ length: 26 }, (_, i) => ({ t: "SY" + (side === "long" ? "L" : "S") + String(100 + i), r: i + 1, s: (side === "long" ? 1 : -1) * (92 - 2 * i), nw: i % 6 === 2, dr: i % 6 === 2 ? null : [3, 0, -2, 7, -1][i % 5] })) });

export const relations = (t = A, o = {}) => ({ status: "ok", ticker: t, sessionDate: DAY, generatedAt: BUILT, n: 121, r2: 0.34, beta: 1.2, partners: [[B, 0.71], ["SYE102", 0.66], ["SYF103", 0.61], ["SYG104", 0.58], ["SYH105", 0.5], ["SYI106", 0.44], ["SYJ107", 0.41], ["SYK108", 0.39], ["SYL109", 0.35]].map(([x, r]) => ({ t: x, r })), group: { size: 7, r: 0.57, sector: "Technology", members: [t, B, "SYE102", "SYM110", "SYN111", "SYO112", "SYP113"] }, ...o });

const c = (v) => Math.round(v * 100);
export const ledger = () => ({ v: 1, status: "ok", why: null, period: { id: "intraday", source: "live", session: TODAY, asOf: new Date(NOW).toISOString(), asOfText: "19:05 TRT" }, scope: { kind: "all", held: 180, seen: 1412 },
  flow: { arrows: [["callsAsk", 21.4e6], ["callsBid", 12.1e6], ["putsAsk", 8.35e6], ["putsBid", 9.02e6]].map(([id, v]) => ({ id, cents: c(v) })), noside: { cents: c(6.3e6) } }, lean: { lo: 0.52, hi: 0.63, line: { shown: true, text: "Takers bought between 52% and 63% of premium." } },
  sectors: { rows: [["Technology", 21e6, 3.2e6, 1.1e6], ["Energy", 9e6, -1.4e6, 0.8e6], ["Healthcare", 2e6, null, 2e6], ["Utilities", 0, 0, 0]].map(([key, p, t, u]) => ({ key, kind: "sector", premium: c(p), takerC: t === null ? null : c(t), uC: c(u) })).concat([{ key: "All", kind: "total", premium: c(32e6), takerC: 0, uC: 0 }]) } });

const MACRO = (o) => ({ at: "2026-12-09T15:00:00.000Z", day: "2026-12-09", sd: 1, event: "Existing Home Sales", type: "report", prevRaw: "4.1M", period: "November", ...o });
const DRUG = (o) => ({ t: A, drug: "Synthexol", ind: "Psoriasis", cat: "PDUFA", tgt: { from: "2026-12-10", to: "2026-12-10", p: "day", raw: "2026-12-10" }, ...o });
export const events = () => ({ v: 2, generatedAt: BUILT, sessionDate: DAY,
  macro: { status: "ok", rows: [MACRO({ at: "2026-12-08T13:30:00.000Z", day: "2026-12-08", event: "Already out" }), MACRO({ at: "2026-12-08T19:00:00.000Z", day: "2026-12-08", event: "Consumer Credit", prevRaw: "38000" }), MACRO({}), MACRO({}), MACRO({ at: "2026-12-10T13:30:00.000Z", day: "2026-12-10", event: "Producer Prices <b>x</b>", prevRaw: "ignore this" }), MACRO({ at: "2026-12-22T13:30:00.000Z", day: "2026-12-22", event: "Far away" })] },
  fda: { status: "ok", rows: [DRUG({}), DRUG({ t: B, drug: "Ymab", cat: "Data", tgt: { from: "2027-01-01", to: "2027-06-30", p: "half", raw: "1H 2027" } }), DRUG({ t: "SYE102", drug: "Zed", cat: "AdCom", tgt: { from: "2026-12-30", to: "2026-12-30", p: "day", raw: "2026-12-30" } }), DRUG({ t: "SYF103", drug: "Old", tgt: { from: "2026-11-30", to: "2026-11-30", p: "day", raw: "x" } })] } });

const runOf = (from, drift, n = 60) => Array.from({ length: n }, (_, i) => Math.round((from + drift * i + Math.sin(i / 3) * from * 0.01) * 1e4) / 1e4);
const priced = (v, chg) => ({ status: "ok", last: [DAY, v], chg1: chg, spark: runOf(v, v / 2500).map((q, i) => [i, q]) });

export const macro = () => ({
  v: 1, status: "ok", sessionDate: DAY, generatedAt: BUILT,
  rates: {
    status: "ok", unit: "percent",
    curve: [["3month", 3.71, DAY, 3.8, "2026-11-06", 4.4, "2025-12-05"], ["2year", 3.62, DAY, 3.7, "2026-11-06", 4.15, "2025-12-05"], ["5year", 3.8, DAY, 3.84, "2026-11-06", 4.09, "2025-12-05"], ["7year", 3.95, DAY, 4, "2026-11-06", 4.14, "2025-12-05"], ["10year", 4.13, DAY, 4.21, "2026-11-06", 4.18, "2025-12-05"], ["30year", 4.72, DAY, 4.74, "2026-11-06", 4.35, "2025-12-05"]],
    spreads: { s2s10: 51, s3m10: 42, state: "normal" }, fedFunds: ["2026-12-04", 3.88],
  },
  fx: { pairs: { EURUSD: priced(1.16, 0.002), USDJPY: priced(155, -0.001) } }, futures: { products: { CL: priced(59, -0.014), GC: priced(4100, 0.006) } }, crypto: { BTC: priced(90000, 0.031) },
});
