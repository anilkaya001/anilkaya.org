import { mulberry32, quantileSorted } from "../../shared/flows-stats.js";
import { SESSION_DAYS, addSessions, sessionIndex } from "../../shared/flows-calendar.js";

export const WORLD_SESSION = "2026-12-18";
export const SECTORS = Object.freeze(["Basic Materials", "Communication Services", "Consumer Cyclical", "Consumer Defensive", "Energy", "Financial Services", "Healthcare", "Industrials", "Real Estate", "Technology", "Utilities"]);

const UNITS = Object.freeze({ px: ["usd", 100], chg: ["fraction", 10000], mcap: ["usd", 1e-8], iv30: ["vol", 1000], iv30p: ["vol", 1000], sig: ["fraction", 100000], ed: ["sessions", 1], rd: ["sessions", 1] });
const at = (day, hhmm) => day + "T" + hhmm + ":00-05:00";
const stamp = (day) => day + "T22:30:00.000Z";
const nameOf = (i) => "SY" + "ABCDEFGHJK"[Math.floor(i / 100)] + String(100 + (i % 100) * 7 % 700 + (i % 7)).padStart(3, "0");

function normal(rand) {
  const u = Math.max(1e-9, rand()), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function closes(rand, n, usual, last, start) {
  const out = [start];
  for (let i = 1; i < n; i++) out.push(out[i - 1] * Math.exp(i === n - 1 ? last * usual : normal(rand) * usual * 0.95));
  return out;
}

function tideDaily(rand, s, days) {
  const usual = 0.011, px = closes(rand, days.length, usual, s.index, 600), nets = [], rows = [];
  for (let i = 1; i < days.length - 1; i++) nets.push(Math.round((Math.log(px[i] / px[i - 1]) / usual) * 9e7 + normal(rand) * 1.4e8));
  const sorted = [...nets].sort((a, b) => a - b), net = s.net ?? Math.round(quantileSorted(sorted, s.tide));
  days.forEach((d, i) => rows.push([d, Math.round((i === 0 ? 1e7 : i === days.length - 1 ? net : nets[i - 1]) * 0.6), -Math.round((i === 0 ? 1e7 : i === days.length - 1 ? net : nets[i - 1]) * 0.4), i === 0 ? 1e7 : i === days.length - 1 ? net : nets[i - 1], Math.round(100 * px[i]) / 100, Math.round(100 * px[Math.max(0, i - 1)]) / 100]));
  return { net, tide: { v: 1, status: "ok", sessionDate: s.session, generatedAt: stamp(s.session), index: { symbol: "NDX", label: "Nasdaq 100" }, cols: ["d", "netCall", "netPut", "net", "close", "open"], days: rows, followDay: { sameSign: { k: 200, n: 252, share: s.agree ?? 0.79 } } } };
}

function pulse(s, net) {
  const from = s.from ?? Math.round(-0.25 * net), points = [], early = 6 * (Math.abs(net) + Math.abs(from) + 1e6);
  for (let m = 7 * 60 + 30; m < 9 * 60 + 30; m += 5) points.push({ t: at(s.session, String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0")), callPrem: m % 10 ? early : 0, putPrem: m % 10 ? 0 : early, vol: 1 });
  for (let i = 0; i <= 78; i++) {
    const f = i / 78, v = Math.round(from + (net - from) * f + (i === 0 || i === 78 ? 0 : Math.sin(i * 1.7) * Math.abs(net - from) * 0.02));
    const m = 9 * 60 + 30 + i * 5;
    points.push({ t: at(s.session, String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0")), callPrem: Math.round(v * 0.55), putPrem: Math.round(-v * 0.45), vol: 1000 + i });
  }
  return { v: 1, sessionDate: s.session, generatedAt: stamp(s.session), tide: { date: s.session, points } };
}

function stocks(rand, s) {
  const n = s.names ?? 330, rows = [], big = s.big ?? { move: null, cap: 0.24 };
  for (let i = 0; i < n; i++) rows.push({ t: nameOf(i), sec: i % SECTORS.length, cap: Math.round(2e9 * Math.exp(Math.abs(normal(rand)) * 1.2)), sig: 0.012 + rand() * 0.02, z: 0.15 + rand() * 1.1, r: rand(), iv: 0.25 + rand() * 0.4, q: rand() });
  const rest = rows.slice(5).reduce((a, r) => a + r.cap, 0), five = (big.cap * rest) / (1 - big.cap);
  const parts = big.parts ?? [0.3, 0.22, 0.19, 0.16, 0.13];
  rows.slice(0, 5).forEach((r, i) => { r.cap = Math.round(five * parts[i]); });
  const order = [...rows].sort((a, b) => a.r - b.r), rising = Math.round(s.up * n);
  order.forEach((r, i) => { r.way = i < rising ? 1 : -1; });
  for (const r of rows) {
    const over = s.sectors && s.sectors[SECTORS[r.sec]];
    r.chg = r.way * r.z * 0.011;
    if (over && Number.isFinite(over.move)) r.chg = over.move + r.way * r.z * 0.003;
  }
  if (big.move !== null && big.move !== undefined) rows.slice(0, 5).forEach((r, i) => { r.chg = Array.isArray(big.move) ? big.move[i] : big.move; });
  const byIv = [...rows].sort((a, b) => a.q - b.q), rise = Math.round((s.ivUp ?? 0.5) * n);
  byIv.forEach((r, i) => { r.dv = i < rise ? 0.0005 + 0.0195 * (1 - i / Math.max(1, rise)) : -0.0005 - 0.0195 * ((i - rise) / Math.max(1, n - rise)); });
  const mid = [...rows].map((r) => r.dv).sort((a, b) => a - b)[Math.floor(n / 2)], shift = (s.iv ?? 0) / 100 - mid;
  for (const r of rows) { const v = r.dv + shift; r.before = r.iv; r.iv = Math.max(0.05, r.iv + (Math.sign(v) === Math.sign(r.dv) ? v : Math.sign(r.dv) * 0.001)); }
  return rows;
}

function universe(s, rows) {
  const col = (f, unit) => rows.map((r) => { const v = f(r); return v === null ? null : Math.round(v * unit); });
  return {
    v: 1, status: "ok", sessionDate: s.session, generatedAt: stamp(s.session), t: rows.map((r) => r.t), sectors: SECTORS, sec: rows.map((r) => r.sec), units: UNITS, hz: 21, edUnstated: {}, edUnstatedThrough: 99, rdBasis: { unstated: {} },
    cols: { chg: col((r) => r.chg, 10000), mcap: col((r) => r.cap, 1e-8), iv30: col((r) => r.iv, 1000), iv30p: col((r) => r.before, 1000), sig: col((r) => r.sig, 100000), ed: rows.map(() => 40), rd: rows.map(() => 30) },
  };
}

function fundFlows(s) {
  const own = { SPY: { sum: 1.1e9, z: 0.2, below: 0.58, last: 2.4e8 }, QQQ: { sum: 6.2e8, z: 0.1, below: 0.54, last: 0 }, IWM: { sum: -3.1e8, z: -0.3, below: 0.38, last: -9.4e7 } }, byEtf = {};
  for (const [t, base] of Object.entries(own)) {
    const r = { ...base, late: 1, n: 231, ...((s.funds || {})[t] || {}) };
    byEtf[t] = { status: "ok", date: r.day || addSessions(s.session, -r.late), sameSession: r.late === 0, changeShares: Math.round(r.last / 100), changeUsd: r.last, fomc: false, cum20Usd: r.sum, z20: r.z, below20: r.below, n: r.n, reason: null, window: 20 };
  }
  return { status: "ok", byEtf };
}

function regime(s, rows) {
  const iv = s.curve ?? [0.13, 0.135, 0.138, 0.142, 0.15, 0.158, 0.165, 0.175, 0.185];
  const curve = (k) => ({ status: "ok", date: s.session, tenors: [1, 5, 7, 14, 30, 60, 90, 180, 365], iv: iv.map((v) => Math.round(1000 * v * k) / 1000), ivp: s.ivYear ?? 48, rv20: s.realised ?? 0.14, close: 600 });
  return {
    v: 1, sessionDate: s.session, generatedAt: stamp(s.session), ...(s.funds === null ? {} : { fundFlows: fundFlows(s) }), volCurve: { byIndex: { SPY: curve(1), QQQ: curve(1.3), IWM: curve(1.4) } },
    sectors: { rows: SECTORS.map((sector, i) => {
      const own = rows.filter((r) => SECTORS[r.sec] === sector), move = own.reduce((a, r) => a + r.cap * r.chg, 0) / own.reduce((a, r) => a + r.cap, 0), over = s.sectors && s.sectors[sector];
      const net = over && Number.isFinite(over.tide ?? over.net) ? over.tide ?? over.net : Math.round((Math.sign(move) || 1) * (4e6 + i * 1e6));
      return { sector, status: "ok", sameSession: true, date: s.session, ncp: Math.round(net * 0.7), npp: -Math.round(net * 0.3) };
    }) },
  };
}

const swept = (net, gross, sided = 0.9) => { const cp = Math.round(gross * 0.6), bu = Math.round((gross * sided + net) / 2); return { cp, pp: gross - cp, cv: 1e6, pv: 6e5, bu, be: bu - net, n: 30, sided: 30, vols: 30, badSides: 0, top: [] }; };

function market(s, rows) {
  if (s.sweep === null) return { v: 1, status: "ok", sessionDate: s.session, funds: { sweep: { v: 1, status: "failed", session: s.session } } };
  const classes = { etfs: swept(3e7, 2.1e9), indices: swept(-2.2e8, 4.4e9) };
  SECTORS.forEach((sector, i) => {
    const own = rows.filter((r) => SECTORS[r.sec] === sector), move = own.reduce((a, r) => a + r.cap * r.chg, 0), over = (s.sectors && s.sectors[sector]) || {}, gross = over.gross ?? 2.4e8 + i * 3e7;
    classes["stock:" + sector] = swept(Number.isFinite(over.net) ? over.net : Math.round((Math.sign(move) || 1) * gross * 0.02), gross);
  });
  return { v: 1, status: "ok", sessionDate: s.session, generatedAt: stamp(s.session), funds: { sweep: { v: 1, session: s.session, status: "ok", why: null, read: { pages: 12, truncated: false, ...(s.sweep || {}) }, classes } } };
}

const FUTURES = Object.freeze([["ZN", 0.0028, 108], ["ZB", 0.006, 112], ["CL", 0.02, 71], ["GC", 0.012, 2650], ["6E", 0.004, 1.05], ["6J", 0.005, 0.0066]]);
function futures(rand, s) {
  const days = SESSION_DAYS.slice(sessionIndex(s.session) - 62, sessionIndex(s.session) + 1);
  return Object.fromEntries(FUTURES.map(([sym, usual, start], i) => {
    const px = closes(rand, days.length, usual, (s.rates || {})[sym] ?? (i % 2 ? -0.4 : 0.3), start), n = px.length - 1;
    return [sym, { status: "ok", sym: sym + "H7", label: "Mar 2027", last: [s.session, px[n]], chg1: px[n] / px[n - 1] - 1, rv21: 0.1, spark: days.map((d, k) => [d, px[k]]) }];
  }));
}

export function yearOf(rand, s, rows, tide) {
  if (s.year === null) return null;
  const days = tide.days.slice(-250).map((r) => r[0]), px = tide.days.slice(-251).map((r) => r[4]), T = 250, col = () => new Float64Array(T), out = { session: s.session, names: rows.length, days, up: col(), down: col(), equal: col(), iv: col(), ivUp: col(), ivDown: col(), spread: col(), hi: col(), lo: col(), sectors: [...SECTORS], moves: SECTORS.map(col), lean: SECTORS.map(col) };
  const clip = (v) => Math.max(0.03, Math.min(0.96, v)), last = T - 1, cap = rows.reduce((a, r) => a + r.cap, 0);
  for (let i = 0; i < last; i++) {
    const m = 100 * (px[i + 1] / px[i] - 1), up = clip(0.5 + 0.16 * m + 0.05 * normal(rand));
    out.up[i] = up; out.down[i] = 0.99 - up; out.equal[i] = 0.009 * m + 0.001 * normal(rand);
    out.iv[i] = i < T - (s.priced ?? 200) ? NaN : -0.9 * m + 0.5 * normal(rand); out.ivUp[i] = clip(0.5 + 0.2 * out.iv[i]); out.ivDown[i] = 0.98 - out.ivUp[i];
    const moves = SECTORS.map(() => m / 100 + 0.006 * normal(rand));
    moves.forEach((v, k) => { out.moves[k][i] = v; out.lean[k][i] = Math.sign(v) * 0.012 + 0.018 * normal(rand); });
    out.hi[i] = Math.max(...moves); out.lo[i] = Math.min(...moves); out.spread[i] = 100 * (out.hi[i] - out.lo[i]);
  }
  const dv = rows.map((r) => r.iv - r.before).sort((a, b) => a - b), n = rows.length, sums = SECTORS.map((_, k) => rows.filter((r) => r.sec === k)).map((own) => own.reduce((a, r) => a + r.cap * r.chg, 0) / own.reduce((a, r) => a + r.cap, 0));
  out.up[last] = rows.filter((r) => r.chg > 0).length / n; out.down[last] = rows.filter((r) => r.chg < 0).length / n; out.equal[last] = rows.reduce((a, r) => a + r.chg, 0) / n;
  out.iv[last] = 100 * (n % 2 ? dv[(n - 1) / 2] : (dv[n / 2 - 1] + dv[n / 2]) / 2); out.ivUp[last] = dv.filter((v) => v > 0).length / n; out.ivDown[last] = dv.filter((v) => v < 0).length / n;
  sums.forEach((v, k) => { out.moves[k][last] = v; out.lean[k][last] = 0; });
  out.hi[last] = Math.max(...sums); out.lo[last] = Math.min(...sums); out.spread[last] = 100 * (out.hi[last] - out.lo[last]);
  return cap > 0 ? out : null;
}

function alerts(rand, s, rows) {
  const out = [], heavy = s.flagged ?? 0.35;
  for (let i = 0; i < 120; i++) out.push({ t: rows[i % 60].t, cp: i % 3 ? "C" : "P", k: 100, exp: i % 9 === 0 ? s.session : addSessions(s.session, 20), prem: Math.round((2e5 + rand() * 6e5) * (i % 60 < 5 ? 1 + 24 * heavy : 1)), askPrem: 1e5, bidPrem: 5e4 });
  return { v: 2, sessionDate: s.session, readAt: stamp(s.session), rows: out.sort((a, b) => b.prem - a.prem) };
}

function events(s) {
  const wait = s.release === undefined ? 3 : s.release, day = wait === null ? null : addSessions(s.session, wait), next = addSessions(s.session, 2), rows = [];
  if (day) rows.push({ at: day + "T13:30:00.000Z", day, sd: wait, event: "Consumer Price Index M/M", type: "report", tag: "cpi", prev: 0.2 });
  return {
    v: 1, sessionDate: s.session, generatedAt: stamp(s.session), macro: { rows },
    earningsCalendar: { status: "ok", tonight: { rows: [] }, reaction: { status: "quiet" }, sessions: s.report === null ? [] : [{ date: next, premarket: { rows: [{ t: "SYR401", em: 0.061, mcap: 5.2e10 }] }, afterhours: { rows: [{ t: "SYR402", em: 0.08, mcap: 2e9 }] } }] },
  };
}

function relations(s, rows) {
  const groups = SECTORS.slice(0, 6).map((_, k) => ({ m: rows.map((r, i) => [r, i]).filter(([r]) => r.sec === k).slice(0, 9).map(([, i]) => i), r: 60, sec: k }));
  return { v: 1, status: "ok", sessionDate: s.session, generatedAt: stamp(s.session), t: rows.map((r) => r.t), sectors: SECTORS, groups };
}

function track(rand, s, rows) {
  const days = SESSION_DAYS.slice(sessionIndex(s.session) - 41, sessionIndex(s.session) + 1);
  const names = rows.slice(0, 120).map((r) => { const v = days.map(() => Math.round((rand() - 0.5) * 120)); return { t: r.t, s: v, last: v[41], run: 1 + Math.floor(rand() * 6) }; });
  return { v: 1, sessionDate: s.session, generatedAt: stamp(s.session), deadBand: 1, sessions: days.map((d) => ({ d })), names };
}

const board = (s, side, rows) => ({ v: 1, side, sessionDate: s.session, generatedAt: stamp(s.session), rows: rows.slice(side === "long" ? 0 : 30, side === "long" ? 30 : 60).map((r, i) => ({ t: r.t, r: i + 1, s: side === "long" ? 80 - i : i - 80, r0: i + 4, dr: i === 7 ? 22 : 3, nw: false })) });

function card(rand, s, ticker, days, usual, last, gamma) {
  const px = closes(rand, days.length, usual, last, 500), close = px[px.length - 1], flip = gamma ? Math.round(100 * close * gamma.flip) / 100 : null;
  const xs = Array.from({ length: 121 }, (_, i) => Math.round(100 * close * (0.85 + i * 0.0025)) / 100);
  const schedule = [2, 6, 15, 40].map((k, i) => ({ expiry: addSessions(s.session, k), share: (s.expiries ?? [0.05, 0.08, 0.22, 0.12])[i], days: k }));
  return {
    v: 7, ticker, sessionDate: s.session, generatedAt: stamp(s.session), regime: { bookGamma: gamma ? gamma.book ?? gamma.at : null },
    panels: {
      context: { status: "ok", candles: days.map((d, i) => [d, px[i], px[i] * 1.004, px[i] * 0.996, px[i], 1e6]) },
      levels: { zeroGamma: gamma ? { px: flip, count: 1, g: gamma.grade ?? 2, coverage: 0.8, atSpot: gamma.at, profile: { x: xs, g: xs.map((x) => (gamma.at * Math.tanh((x - flip) / (0.02 * close))) / Math.tanh((close - flip) / (0.02 * close))) } } : {} },
      calendar: { status: "ok", schedule },
    },
  };
}

export function marketWorld(spec = {}) {
  const s = { session: WORLD_SESSION, seed: 11, index: 1, up: 0.6, tide: 0.6, iv: 0, ivUp: 0.5, ...spec }, rand = mulberry32(s.seed);
  const days = SESSION_DAYS.slice(sessionIndex(s.session) - 251, sessionIndex(s.session) + 1), rows = stocks(rand, s), { net, tide } = tideDaily(rand, s, days);
  const gamma = s.gamma === null ? { spy: null, qqq: null } : { spy: { at: 3.2e9, flip: 0.985, ...s.gamma }, qqq: { at: 1.4e9, flip: 0.98 } };
  const input = {
    tide, pulse: pulse(s, net), universe: universe(s, rows), regime: regime(s, rows), alerts: alerts(rand, s, rows), events: events(s), relations: relations(s, rows), track: track(rand, s, rows),
    dispersion: { v: 1, sessionDate: s.session, implied: { rho: s.corr ?? 0.3 }, realised: { 21: { rho: 0.34 }, 63: { rho: 0.33 } } },
    macro: { v: 1, sessionDate: s.session, generatedAt: stamp(s.session), rates: { status: "ok", curve: [["2year", 4.1, s.session, 4.0, days[230]], ["10year", 4.4, s.session, 4.25, days[230]]] }, futures: { status: "ok", products: futures(rand, s) }, fx: { pairs: Object.fromEntries(["EURUSD", "USDJPY", "GBPUSD", "USDCAD", "AUDUSD", "USDCHF"].map((k, i) => [k, { status: "ok", last: [s.session, 1.1], chg1: (k.startsWith("USD") ? 1 : -1) * (i === 5 ? -0.001 : 0.002) }])) }, commodities: { wti: { status: "ok", last: [s.session, 70], chg1: -0.012 } } },
    market: market(s, rows), long: board(s, "long", rows), short: board(s, "short", rows),
    spy: card(rand, s, "SPY", days, 0.009, s.spy ?? s.index, gamma.spy), qqq: card(rand, s, "QQQ", days, 0.012, s.index, gamma.qqq), iwm: card(rand, s, "IWM", days, 0.012, s.small ?? (s.spy ?? s.index) * 0.8, null),
  };
  input.year = yearOf(mulberry32(s.seed + 7000), s, rows, tide);
  for (const key of s.drop || []) delete input[key];
  return { session: s.session, spec: s, input };
}

export const WORLDS = Object.freeze({
  "a broad rally": { spec: { index: 1.6, up: 0.78, tide: 0.7, iv: -0.4, ivUp: 0.35 }, hold: ["broad-rise"], not: ["narrow-rise", "broad-fall", "narrow-fall", "quiet", "pinned", "rotation", "rise-unpaid", "one-name", "vol-with-rise", "calm-fall"] },
  "a narrow rally": { spec: { index: 1.3, up: 0.36, tide: 0.6, big: { move: 0.03, cap: 0.3 }, iv: 0.1 }, hold: ["narrow-rise"], not: ["broad-rise", "broad-fall", "quiet", "pinned", "fall-bought", "one-name"] },
  "a fall option money bought": { spec: { index: -1.7, up: 0.3, tide: 0.9, iv: 0.5, ivUp: 0.6 }, hold: ["fall-bought", "broad-fall"], not: ["rise-unpaid", "premium-with", "broad-rise", "quiet", "narrow-fall", "premium-alone"] },
  "a pinned quiet day": { spec: { index: 0.1, spy: 0.12, small: 0.15, up: 0.52, tide: 0.5, iv: -0.1, gamma: { at: 4.1e9, flip: 0.97 } }, hold: ["pinned", "quiet"], not: ["short-gamma", "premium-alone", "vol-alone", "broad-rise", "broad-fall", "rotation"] },
  "a volatility spike on a flat index": { spec: { index: -0.08, spy: 0.1, up: 0.47, tide: 0.42, iv: 2.4, ivUp: 0.9, gamma: { at: -2.1e9, flip: 1.03 } }, hold: ["vol-alone"], not: ["quiet", "pinned", "stress", "vol-with-rise", "relief", "short-gamma"] },
  "a rotation": { spec: { index: 0.2, spy: 0.3, up: 0.5, tide: 0.55, iv: 0.1, sectors: { Energy: { move: 0.031 }, Utilities: { move: -0.024 }, Technology: { move: -0.006 }, Healthcare: { move: 0.009 } }, gamma: null }, hold: ["rotation"], not: ["broad-rise", "broad-fall", "pinned", "premium-alone", "vol-alone"] },
  "a day one name carried": { spec: { index: 1.2, up: 0.55, tide: 0.62, big: { move: [0.14, 0.004, 0.003, -0.002, 0.001], cap: 0.2, parts: [0.2, 0.25, 0.2, 0.2, 0.15] } }, hold: ["one-name"], not: ["narrow-rise", "quiet", "broad-fall", "narrow-fall", "rise-unpaid"] },
  "a day with half the packets missing": { spec: { index: -1.1, up: 0.3, tide: 0.2, drop: ["universe", "regime", "dispersion", "alerts", "relations", "track", "long", "short", "macro"], gamma: { at: 2.2e9, flip: 0.99 } }, hold: [], not: ["broad-fall", "narrow-fall", "stress", "quiet", "rotation", "one-name", "sector-against", "fall-bought"], missing: ["breadth", "vol", "sectors", "flagged", "groups", "boards", "rates"] },
});
