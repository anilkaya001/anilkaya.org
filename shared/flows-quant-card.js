import { parityForward, black76, bsmGreeks, impliedVolB76, normPdf, forwardDelta, CONTRACT_SHARES } from "./flows-quant-bs.js";
import { asSlice, sliceVolK, sliceTotalVariance, skewMetrics, eventTermFit, eventShape, sliceCallU, slicePutU, sviW, sviG, SMILE_LINES, isRawSvi, shapeOf, curveBase, curveSpline } from "./flows-quant-smile.js";
import { impliedMove, lawFromSlice, lawBinned, binsAtHorizon, modelFreeWindow, rndMoments, MIN_HORIZON_SESSIONS } from "./flows-quant-density.js";
import {
  runEngine, buildExpiry, ENGINE_VERSION, ENGINE_LINES, expiryProfile, normaliseLeg, lawIntervalsProb, lawExpect,
  expiryFromFit, setupEngine, cardCarry, settleExpiries, rankModeOf, roundTo,
} from "./flows-quant-engine.js";
import { gammaProfile } from "./flows-quant-dealer.js";
import { hedgeField } from "./flows-quant-hedge.js";
import { judgedAs, ownFit } from "./flows-gate.js";
import { etDayOf, calendarDays, yearFraction, sessionsBetween, remainingSessions, isMonthly, shiftDay, SESSIONS_PER_YEAR } from "./flows-quant-time.js";

export { rankModeOf };

export const QUANT_CARD_VERSION = 1;
export const QUANT_CARD_LINES = Object.freeze({
  MAX_EXPIRIES: 10, MAX_DTE: 200, MIN_ROWS: 3, SIG: 5,
  COVER_GOOD: 0.85, COVER_FAIR: 0.5, FLIP_CONVENTION_CAP: 2, FLIP_NEAR_ATR: 2, PROFILE_STRIDE: 3,
  PUBLISH_STRUCTURES: 5, RATE_MIN_DAYS: 20, RATE_MAX_DAYS: 200, RATE_LO: -0.01, RATE_HI: 0.15,
  XS_MIN_NAMES: 10, IV_PERCENT_LINE: 5, EVENT_MIN_MOVES: 3, EVENT_MIN_JUMP: 1e-4,
  EVENT_FIT_PRE: 2, EVENT_FIT_POST: 4, EVENT_FIT_AFTER_DAYS: 80, EVENT_FIT_RESID: 0.03,
  PARITY_SYMBOLS: Object.freeze(["SPX", "SPXW", "SPY"]),
});
export const FACT_UNITS = Object.freeze([
  "vol", "volpt", "frac", "px", "usd", "usdPer1pct", "usdPerVolPt", "usdPerDay", "days", "sessions", "count", "ratio", "var",
]);

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const sig = (v, d = QUANT_CARD_LINES.SIG) => (fin(v) ? (v === 0 ? 0 : Number(v.toPrecision(d))) : null);
const dp = (v, d) => {
  if (!fin(v)) return null;
  const f = Math.pow(10, d);
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
};
function median(xs) {
  const s = xs.filter(fin).slice().sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const OPTION_SYMBOL_RE = /^([A-Z0-9]+)(\d{2})(\d{2})(\d{2})([PC])(\d{8})$/;

export function parseSymbol(symbol) {
  if (typeof symbol !== "string") return null;
  const m = OPTION_SYMBOL_RE.exec(symbol.trim().toUpperCase());
  if (!m) return null;
  const month = Number(m[3]), day = Number(m[4]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const strike = Number(m[6]) / 1000;
  if (!(strike > 0)) return null;
  return { ticker: m[1], expiry: "20" + m[2] + "-" + m[3] + "-" + m[4], type: m[5], strike };
}

export function chainRowsByExpiry(rows, opts = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const ivs = [];
  for (const r of list) { const v = num(r && r.implied_volatility); if (v !== null && v > 0) ivs.push(v); }
  const m = median(ivs);
  const divisor = m !== null && m > QUANT_CARD_LINES.IV_PERCENT_LINE ? 100 : 1;
  const by = new Map();
  const seen = new Set();
  let foreign = 0, expired = 0;
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const p = parseSymbol(r.option_symbol);
    if (!p) continue;
    if (opts.ticker && p.ticker !== opts.ticker) { foreign++; continue; }
    if (opts.sessionDate && !(p.expiry > opts.sessionDate)) { expired++; continue; }
    const sym = r.option_symbol.trim().toUpperCase();
    if (seen.has(sym)) continue;
    seen.add(sym);
    const iv = num(r.implied_volatility);
    const volume = num(r.volume);
    const tape = typeof r.last_tape_time === "string" ? Date.parse(r.last_tape_time) : NaN;
    const untraded = Number.isFinite(tape) && opts.sessionDate ? etDayOf(tape) < opts.sessionDate
      : volume !== null ? !(volume > 0) : false;
    if (!by.has(p.expiry)) by.set(p.expiry, []);
    by.get(p.expiry).push({
      K: p.strike, type: p.type, bid: num(r.nbbo_bid), ask: num(r.nbbo_ask), oi: num(r.open_interest),
      volume, sym, ivSeed: iv !== null && iv > 0 ? iv / divisor : null, untraded,
    });
  }
  const expiries = [...by.keys()].sort().map((expiry) => ({
    expiry, rows: by.get(expiry).sort((a, b) => a.K - b.K || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0)),
  }));
  return { expiries, divisor, foreign, expired, contracts: seen.size };
}

function pairsOf(rows) {
  const calls = new Map(), puts = new Map();
  for (const r of rows) {
    if (!fin(r.bid) || !fin(r.ask) || !(r.bid > 0) || !(r.ask >= r.bid)) continue;
    (r.type === "C" ? calls : puts).set(r.K, r);
  }
  const out = [];
  for (const K of [...calls.keys()].sort((a, b) => a - b)) {
    const c = calls.get(K), p = puts.get(K);
    if (!p) continue;
    out.push({ K, call: (c.bid + c.ask) / 2, put: (p.bid + p.ask) / 2, spreadCall: c.ask - c.bid, spreadPut: p.ask - p.bid });
  }
  return out;
}

function seedNear(rows, S) {
  let best = null, d = Infinity;
  for (const r of rows) if (fin(r.ivSeed) && r.ivSeed > 0 && Math.abs(r.K - S) < d) { d = Math.abs(r.K - S); best = r.ivSeed; }
  return best;
}

export const QUOTE_IV_BASIS = "NBBO mid inverted on Black-76 against a put-call parity forward; the feed's own IV only seeds the solver and is never the reading";

export function quoteImpliedVols(priced, { spot, rate, q = 0, asOfMs = null } = {}) {
  const list = Array.isArray(priced) ? priced : [];
  const r = fin(rate) ? rate : ENGINE_LINES.RATE_FALLBACK;
  const carry = fin(q) ? q : 0;
  const ivRate = { r, method: fin(rate) ? "given" : "fallback" };
  if (!(spot > 0)) return list.map((p) => ({ ...p, ivVendor: p.iv, iv: null, ivQuote: "no-spot", ivRate }));
  const TICK = 0.05;
  const byExpiry = new Map();
  for (const p of list) {
    if (!p || typeof p.expiry !== "string") continue;
    if (!byExpiry.has(p.expiry)) byExpiry.set(p.expiry, []);
    byExpiry.get(p.expiry).push(p);
  }
  const out = new Map();
  for (const [expiry, group] of [...byExpiry.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const days = group.find((p) => fin(p.days)) ? group.find((p) => fin(p.days)).days : null;
    const exact = fin(asOfMs) ? yearFraction(asOfMs, expiry) : null;
    const T = exact !== null ? exact : fin(days) ? days / 365 : null;
    if (!(T > 0)) { for (const p of group) out.set(p, { iv: null, why: "expired" }); continue; }
    const D = Math.exp(-r * T);
    const rows = group.map((p) => ({ K: p.strike, type: p.type, bid: p.bid, ask: p.ask, ivSeed: p.iv }));
    const f = parityForward({ S: spot, T, chain: pairsOf(rows), sigmaSeed: seedNear(rows, spot), D });
    const F = f ? f.F : spot * Math.exp((r - carry) * T);
    let atmSeed = null, best = Infinity;
    for (const r of rows) if (fin(r.ivSeed) && r.ivSeed > 0 && Math.abs(Math.log(r.K / F)) < best) { best = Math.abs(Math.log(r.K / F)); atmSeed = r.ivSeed; }
    const sq = Math.sqrt(T);
    const atmVega = atmSeed === null ? null : normPdf(atmSeed * sq / 2);
    for (const p of group) {
      const bid = p.bid, ask = p.ask;
      if (!fin(bid) || !(bid > 0) || !fin(ask) || !(ask >= bid)) { out.set(p, { iv: null, why: "one-sided" }); continue; }
      const mid = (bid + ask) / 2;
      const intrinsic = D * Math.max(0, p.type === "P" ? p.strike - F : F - p.strike);
      if (!(mid >= TICK - 1e-12) || !(mid - intrinsic >= 0.5 * TICK - 1e-12)) { out.set(p, { iv: null, why: "tick" }); continue; }
      if (!((ask - bid) / mid <= 0.6)) { out.set(p, { iv: null, why: "spread" }); continue; }
      const iv = impliedVolB76(F, D, p.strike, T, mid, p.type, fin(p.iv) && p.iv > 0 ? p.iv : null);
      if (iv === null) { out.set(p, { iv: null, why: "bounds" }); continue; }
      if (atmVega !== null) {
        const k = Math.log(p.strike / F), nu = iv * sq;
        if (!(normPdf(-k / nu + nu / 2) >= 0.01 * atmVega)) { out.set(p, { iv: null, why: "vega" }); continue; }
      }
      out.set(p, { iv, why: null, F });
    }
  }
  return list.map((p) => {
    const q = out.get(p) || { iv: null, why: "unparsed" };
    return { ...p, ivVendor: p.iv, iv: q.iv, ivQuote: q.why, ivRate };
  });
}

export function parityRate(expiries, { spot, asOfMs, symbol = null } = {}) {
  if (!(spot > 0) || !fin(asOfMs)) return null;
  const L = QUANT_CARD_LINES;
  const points = [];
  for (const e of expiries || []) {
    const T = yearFraction(asOfMs, e.expiry);
    if (!(T >= L.RATE_MIN_DAYS / 365 && T <= L.RATE_MAX_DAYS / 365)) continue;
    const f = parityForward({ S: spot, T, chain: pairsOf(e.rows), sigmaSeed: seedNear(e.rows, spot) });
    if (!f || f.method !== "regression" || !(f.r >= L.RATE_LO && f.r <= L.RATE_HI)) continue;
    points.push({ expiry: e.expiry, T: dp(T, 4), r: dp(f.r, 5), pairs: f.pairs });
  }
  if (!points.length) return null;
  return { r: dp(median(points.map((p) => p.r)), 5), method: "parity:" + (symbol || "index"), n: points.length, points };
}

export function treasuryRate(raw) {
  let rows = raw;
  for (let i = 0; i < 3 && rows && !Array.isArray(rows) && typeof rows === "object"; i++) rows = rows.data;
  if (!Array.isArray(rows)) return null;
  let best = null;
  for (const r of rows) {
    const v = num(r && r.value), d = r && typeof r.date === "string" ? r.date.slice(0, 10) : null;
    if (v === null || !d || !(v > -5 && v < 30)) continue;
    if (!best || d > best.date) best = { date: d, value: v };
  }
  if (!best) return null;
  return { r: dp(Math.log(1 + best.value / 100), 5), method: "treasury:3month", yield: best.value, date: best.date, n: 1 };
}

export function chooseRate({ parity = null, treasury = null } = {}) {
  if (parity && fin(parity.r)) return parity;
  if (treasury && fin(treasury.r)) return treasury;
  return { r: ENGINE_LINES.RATE_FALLBACK, method: "constant", n: 0 };
}

export function buildSlices(expiries, { spot, asOfMs, rate, event = null, curve = null, exercise = null } = {}) {
  const L = QUANT_CARD_LINES;
  const asOfDay = etDayOf(asOfMs);
  const eligible = (expiries || [])
    .filter((e) => e && typeof e.expiry === "string" && e.expiry > asOfDay && calendarDays(asOfDay, e.expiry) <= L.MAX_DTE)
    .filter((e) => e.rows.filter((r) => fin(r.bid) && r.bid > 0).length >= L.MIN_ROWS)
    .slice().sort((a, b) => (a.expiry < b.expiry ? -1 : 1))
    .slice(0, L.MAX_EXPIRIES);
  const firstAfter = event && event.date ? (eligible.find((e) => e.expiry >= event.date) || null) : null;
  const built = [];
  let prev = null, first = null;
  for (const e of eligible) {
    const ex = buildExpiry({
      expiry: e.expiry, rows: e.rows, spot, asOfMs, rate, prev, first, exercise,
      event: firstAfter && firstAfter.expiry === e.expiry ? { firstAfter: true, sigmaD: null } : null,
    });
    if (!ex) continue;
    built.push(ex);
    prev = ex.slice;
    first = first || ex;
  }
  const settled = settleExpiries(built, { curve });
  return { built: settled.list, input: eligible, surface: settled.surface };
}


const tauOf = (e) => (e && fin(e.hSessions) && e.hSessions > 0 ? e.hSessions / SESSIONS_PER_YEAR : null);

function targetTau(built, days) {
  const e = built.find((x) => x && typeof x.expiry === "string" && Number.isInteger(x.dte) && fin(x.hSessions) && fin(x.sessions));
  if (!e || !fin(days)) return null;
  const asOfDay = shiftDay(e.expiry, -e.dte);
  const target = asOfDay ? shiftDay(asOfDay, Math.round(days)) : null;
  if (!target) return null;
  const tau = (Math.max(0, e.hSessions - e.sessions) + sessionsBetween(asOfDay, target)) / SESSIONS_PER_YEAR;
  return tau > 0 ? tau : null;
}

export function constantMaturity(built, days, exEvent = null) {
  const j2 = exEvent && typeof exEvent.date === "string" && fin(exEvent.J2) && exEvent.J2 > 0 ? exEvent.J2 : 0;
  const pts = built.map((e) => ({ days: e.T * 365, tau: tauOf(e), w: sliceTotalVariance(e.slice, 0), e })).filter((p) => fin(p.w) && p.w > 0 && p.tau !== null);
  if (!pts.length) return null;
  const tT = targetTau(built, days);
  if (tT === null) return null;
  if (j2) for (const p of pts) if (p.e.expiry >= exEvent.date) p.w -= j2;
  pts.sort((a, b) => a.days - b.days);
  let lo = null, hi = null;
  for (const p of pts) { if (p.days <= days) lo = p; if (p.days >= days && !hi) hi = p; }
  if (lo && hi && lo !== hi) {
    const t = (tT - lo.tau) / (hi.tau - lo.tau);
    const w = lo.w + t * (hi.w - lo.w);
    return { vol: Math.sqrt(Math.max(w, 0) / (days / 365)), w, tau: tT, lo: lo.e, hi: hi.e, extrapolated: false };
  }
  const only = lo || hi;
  if (!only) return null;
  if (Math.abs(only.days - days) > Math.max(5, days * 0.5)) return null;
  const w = only.w * tT / only.tau;
  return { vol: Math.sqrt(Math.max(w, 0) / (days / 365)), w, tau: tT, lo: only.e, hi: only.e, extrapolated: true };
}

function fitGradeOf(slice) {
  if (!slice) return 0;
  if (judgedAs(slice) === "flat") return 1;
  if (fin(slice.fitInSpread) && slice.fitInSpread < ENGINE_LINES.FIT_FAIR_IN_SPREAD) return 1;
  if (ownFit(slice) && !slice.why && (slice.fitInSpread === null || slice.fitInSpread >= ENGINE_LINES.FIT_CLEAN_IN_SPREAD)) return 3;
  return 2;
}

export function eventJump(built, event) {
  if (!event || !event.date) return null;
  const L = QUANT_CARD_LINES;
  const horizon = shiftDay(event.date, L.EVENT_FIT_AFTER_DAYS);
  const pre = built.filter((e) => e.expiry < event.date).slice(-L.EVENT_FIT_PRE);
  const post = built.filter((e) => e.expiry >= event.date && (horizon === null || e.expiry < horizon)).slice(0, L.EVENT_FIT_POST);
  if (!post.length || pre.length + post.length < 2) return { J: null, why: "event.slices" };
  const front = post[0], back = post[1] || null;
  const used = [];
  const points = [];
  for (const e of pre.concat(post)) {
    const tau = tauOf(e);
    if (tau === null) return { J: null, why: "event.clock", front: front.expiry, back: back ? back.expiry : null };
    const mf = modelFreeWindow(e.slice);
    if (!mf) continue;
    points.push({ tau, w: mf.w, post: e.expiry >= event.date });
    used.push(e.expiry);
  }
  const fit = eventTermFit(points);
  const priced = fit.why === null && fin(fit.J) && fit.J >= L.EVENT_MIN_JUMP;
  const poor = priced && fit.dof > 0 && fit.resid > L.EVENT_FIT_RESID;
  const out = {
    J: priced ? fit.J : null, J2: priced ? fit.J2 : null, meanAbs: null, kappa: null, shape: null, shapeWhy: null, k3: null,
    diffusiveVol: fin(fit.sigma) ? fit.sigma : null, beta: fin(fit.beta) ? fit.beta : null,
    seJ: fin(fit.seJ) ? fit.seJ : null, n: fit.n, dof: fit.dof, resid: fit.resid,
    why: fit.why || (priced ? (poor ? "event.residual" : null) : "event.no-premium"),
    basis: "model-free", front: front.expiry, back: back ? back.expiry : null, used,
  };
  if (!priced) return out;
  const tf = tauOf(front);
  const wD = fit.sigma2 * tf + (fin(fit.beta) ? fit.beta * tf * tf : 0);
  const F = asSlice(front.slice).F;
  const shape = eventShape({ J2: fit.J2, wD, straddle: (sliceCallU(front.slice, F) + slicePutU(front.slice, F)) / F });
  out.meanAbs = shape.M;
  out.kappa = shape.identified ? shape.kappa : null;
  out.shape = shape.identified ? { family: shape.family, lambda: shape.lambda, edge: shape.edge } : null;
  out.shapeWhy = shape.identified ? null : shape.why;
  const prior = pre.length ? pre[pre.length - 1] : null;
  const tp = prior ? tauOf(prior) : null;
  if (tp !== null) {
    const cum = (slice) => { const m = rndMoments(slice); return m && fin(m.skewness) && m.varianceLog > 0 ? m.skewness * Math.pow(m.varianceLog, 1.5) : null; };
    const kf = cum(front.slice), kp = cum(prior.slice);
    out.k3 = kf !== null && kp !== null ? kf - kp * tf / tp : null;
  }
  return out;
}

const BOOK_MIXED_SHARE = 0.01;

export function bookLevels(strikeRows, { spot } = {}) {
  if (!(spot > 0)) return null;
  const rows = [];
  let pos = 0, neg = 0, posN = 0, negN = 0;
  for (const r of strikeRows || []) {
    const k = num(r && r.strike);
    const c = num(r && r.call_gamma_oi), p = num(r && r.put_gamma_oi);
    if (k === null || !(k > 0) || (c === null && p === null)) continue;
    if (p !== null && p > 0) { pos += p; posN++; }
    if (p !== null && p < 0) { neg -= p; negN++; }
    rows.push({ k, c: c === null ? 0 : c, p: p === null ? 0 : p });
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a.k - b.k);
  const sign = neg >= pos ? 1 : -1;
  const mixed = pos > 0 && neg > 0
    && (Math.min(pos, neg) / (pos + neg) > BOOK_MIXED_SHARE || (posN !== negN && (negN > posN) !== (neg >= pos)));
  let callWall = null, putWall = null, magnet = null, cBest = 0, pBest = 0, mBest = 0, gex = 0;
  for (const r of rows) {
    const put = sign * r.p;
    if (r.k >= spot && r.c > cBest) { cBest = r.c; callWall = r.k; }
    if (r.k <= spot && Math.abs(r.p) > pBest) { pBest = Math.abs(r.p); putWall = r.k; }
    const book = r.c + put;
    gex += book;
    if (Math.abs(book) > mBest) { mBest = Math.abs(book); magnet = r.k; }
  }
  return {
    callWall, putWall, magnet: mixed ? null : magnet, gex: mixed ? null : gex, strikes: rows.length,
    putSign: pos + neg === 0 ? "none" : mixed ? "mixed" : sign === 1 ? "dealer" : "holder", bandMin: rows[0].k, bandMax: rows[rows.length - 1].k,
  };
}

export function bookContracts(built) {
  const contracts = [];
  for (const e of built || []) {
    for (const row of e.rows) {
      if (!fin(row.oi) || !(row.oi > 0) || !fin(row.K)) continue;
      const vol = sliceVolK(e.slice, Math.log(row.K / e.slice.F));
      if (!fin(vol) || !(vol > 0)) continue;
      contracts.push({ K: row.K, T: e.T, sigma: vol, type: row.type, oi: row.oi, expiry: e.expiry });
    }
  }
  return contracts;
}

const nearMonth = (built) => built.slice().sort((a, b) => Math.abs(a.dte - 30) - Math.abs(b.dte - 30) || a.T - b.T)[0];

export function hedgeOf(built, { spot, asOfDay } = {}) {
  if (!built || !built.length) return null;
  const near = nearMonth(built);
  return hedgeField({ spot, asOfDay, contracts: bookContracts(built), r: near.r, q: near.qImpl, vol: sliceVolK(near.slice, 0) });
}

export function zeroGammaOf(built, { spot, atr = null, vendorGross = null } = {}) {
  if (!(spot > 0) || !built || !built.length) return null;
  const contracts = bookContracts(built);
  if (!contracts.length) return null;
  const near = nearMonth(built);
  const prof = gammaProfile({ spot, contracts, r: near.r, q: near.qImpl });
  const mid = prof.grid.length >> 1;
  let gross = 0;
  for (const c of contracts) {
    const gr = bsmGreeks({ S: spot, K: c.K, r: near.r, q: near.qImpl, sigma: c.sigma, T: c.T, type: c.type });
    if (gr) gross += c.oi * CONTRACT_SHARES * gr.gamma * spot * spot * 0.01;
  }
  const coverage = fin(vendorGross) && vendorGross > 0 ? gross / vendorGross : null;
  const L = QUANT_CARD_LINES;
  const nearby = prof.flips.filter((x) => !(fin(atr) && atr > 0) || Math.abs(x - spot) <= L.FLIP_NEAR_ATR * atr);
  const coverageG = coverage === null ? 2 : coverage >= L.COVER_GOOD ? 3 : coverage >= L.COVER_FAIR ? 2 : 1;
  const g = Math.min(L.FLIP_CONVENTION_CAP, coverageG);
  const why = coverage === null ? "flip.coverage-unmeasured" : coverage < L.COVER_GOOD ? "flip.coverage" : "flip.convention";
  const stride = L.PROFILE_STRIDE;
  const px = [], gx = [];
  for (let i = 0; i < prof.grid.length; i += stride) { px.push(dp(prof.grid[i], 4)); gx.push(sig(prof.gex[i])); }
  return {
    px: prof.flip === null ? null : dp(prof.flip, 4), count: prof.flips.length,
    nearby: nearby.map((x) => dp(x, 4)), atSpot: sig(prof.gex[mid]), coverage: coverage === null ? null : dp(coverage, 4),
    contracts: contracts.length, expiries: built.length, g, why, profile: { x: px, g: gx },
  };
}

function atrOf(px, spot, atr) {
  return fin(px) && fin(spot) && fin(atr) && atr > 0 ? dp((px - spot) / atr, 3) : null;
}

export function factMap(facts) {
  const out = {};
  for (const f of facts || []) if (f && typeof f.id === "string") out[f.id] = { v: fin(f.v) ? f.v : null, g: fin(f.g) ? f.g : 0 };
  return out;
}

function factRow(id, v, u, g, extra = {}) {
  const value = fin(v) ? v : null;
  const out = { id, v: value, u, g: value === null ? 0 : Math.max(0, Math.min(3, g)) };
  if (value === null) out.why = extra.why || "absent";
  else if (extra.why) out.why = extra.why;
  if (fin(extra.atr)) out.atr = extra.atr;
  if (extra.x) out.x = true;
  if (fin(extra.q)) out.q = extra.q;
  return out;
}

export function engineFacts(input) {
  const { built = [], spot, atr = null, card = null, garch = null, zero = null, book = null, event = null, jump = null, coneThin = null } = input;
  const xs = input.crossSection || {};
  const facts = [];
  const add = (...a) => { facts.push(factRow(...a)); };
  const panels = card && card.panels && typeof card.panels === "object" ? card.panels : {};
  const ok = (p) => p && typeof p === "object" && p.status === "ok";
  const cm = {};
  for (const d of [7, 30, 90]) {
    const c = constantMaturity(built, d);
    cm[d] = c;
    const g = c ? Math.min(fitGradeOf(c.lo.slice), fitGradeOf(c.hi.slice), c.extrapolated ? 2 : 3) : 0;
    add("iv.cm." + d, c ? dp(c.vol, 4) : null, "vol", g, c ? {} : { why: "iv.no-slice" });
  }
  const pm = ok(panels.pricedMove) ? panels.pricedMove : null;
  const rank = pm && fin(pm.ivRank) && pm.ivRank >= 0 && pm.ivRank <= 1 ? pm.ivRank : null;
  add("iv.rank.1y", rank === null ? null : dp(rank, 4), "frac", 2, rank === null ? { why: "iv.rank-absent" } : {});
  const volX = card && card.x && typeof card.x === "object" && card.x.vol && typeof card.x.vol === "object" ? card.x.vol : null;
  const pctile = volX && fin(volX.iv30Pct) && volX.iv30Pct >= 0 && volX.iv30Pct <= 1 ? volX.iv30Pct : null;
  add("iv.pctile.30.1y", pctile === null ? null : dp(pctile, 4), "frac", coneThin === true ? 1 : 2,
    pctile === null ? { why: "iv.pctile-absent" } : {});
  const iv30 = cm[30] ? cm[30].vol : null, iv7 = cm[7] ? cm[7].vol : null, iv90 = cm[90] ? cm[90].vol : null;
  const gOf = (id) => { const f = facts.find((x) => x.id === id); return f ? f.g : 0; };
  const slope = iv30 !== null && iv90 !== null && iv90 > 0 ? iv30 / iv90 - 1 : null;
  add("term.slope.30_90", slope === null ? null : dp(slope, 4), "frac", Math.min(gOf("iv.cm.30"), gOf("iv.cm.90")));
  add("term.front.7_30", iv7 !== null && iv30 !== null && iv30 > 0 ? dp(iv7 / iv30 - 1, 4) : null, "frac", Math.min(gOf("iv.cm.7"), gOf("iv.cm.30")));
  let slopeEx = slope, exWhy = null;
  const evDays = event && event.date && input.asOfDay ? calendarDays(input.asOfDay, event.date) : null;
  const exEvent = evDays !== null && evDays > 0 && jump && fin(jump.J) ? { date: event.date, J2: jump.J * jump.J } : null;
  const exOf = (d) => { const c = constantMaturity(built, d, exEvent); return c ? c.vol : null; };
  if (slope !== null && exEvent) {
    const e30 = exOf(30), e90 = exOf(90);
    slopeEx = e30 !== null && e90 !== null && e90 > 0 ? e30 / e90 - 1 : null;
  } else if (slope !== null && evDays !== null && evDays > 0 && evDays <= 90) {
    exWhy = "event.unremoved";
  }
  add("term.slope.30_90.exEvent", slopeEx === null ? null : dp(slopeEx, 4), "frac",
    Math.min(gOf("term.slope.30_90"), exWhy ? 1 : 3), exWhy ? { why: exWhy } : {});
  const near30 = built.slice().sort((a, b) => Math.abs(a.dte - 30) - Math.abs(b.dte - 30) || a.T - b.T)[0] || null;
  const sk = near30 && near30.slice.method !== "mixture" ? skewMetrics(near30.slice) : null;
  const skG = near30 ? Math.min(fitGradeOf(near30.slice), near30.slice.method === "flat" ? 0 : 3) : 0;
  add("skew.rr25.30", sk ? dp(sk.rr25, 4) : null, "vol", skG, sk ? {} : { why: "skew.no-slice" });
  add("skew.bf25.30", sk ? dp(sk.bf25, 4) : null, "vol", skG, sk ? {} : { why: "skew.no-slice" });
  add("skew.rr25.30.pct", fin(xs.rr25Pct) ? dp(xs.rr25Pct, 4) : null, "frac", 2, fin(xs.rr25Pct) ? { x: true } : { why: xs.why || "xs.absent" });
  if (near30) {
    const mv = impliedMove(near30.slice);
    add("move.mad." + near30.expiry, mv ? dp(mv.fraction, 4) : null, "frac", fitGradeOf(near30.slice));
  }
  const carryEx = built.filter((e) => e.dte >= 45 && e.dte <= 120).sort((a, b) => Math.abs(a.dte - 75) - Math.abs(b.dte - 75))[0] || near30;
  add("carry.implied", carryEx && fin(carryEx.qImpl) ? dp(carryEx.qImpl, 4) : null, "frac",
    carryEx && carryEx.forward && carryEx.forward.method === "rate-only" ? 0 : carryEx && carryEx.forward && carryEx.forward.pairs >= 3 ? 3 : 2);
  const gg = garch && garch.status === "ok" ? garch : null;
  const gGrade = gg && fin(gg.grade) ? gg.grade : gg ? (gg.converged === false ? 1 : 2) : 0;
  const gWhy = gg && Array.isArray(gg.why) && gg.why.length ? gg.why[0] : gg ? null : "garch.absent";
  const avg = gg && fin(gg.avg21Vol) ? gg.avg21Vol / 100 : null;
  add("garch.avg.21", avg === null ? null : dp(avg, 4), "vol", gGrade, gWhy ? { why: gWhy } : {});
  const hl = gg && fin(gg.persistence) && gg.persistence > 0 && gg.persistence < 1 ? Math.log(0.5) / Math.log(gg.persistence) : null;
  add("garch.halfLife", hl === null ? null : dp(hl, 2), "sessions", gGrade, gWhy ? { why: gWhy } : {});
  add("garch.grade", gg ? gGrade : null, "count", gg ? 3 : 0, gWhy ? { why: gWhy } : {});
  let ivEx = iv30, vrpWhy = null;
  if (iv30 !== null && exEvent) ivEx = exOf(30);
  else if (iv30 !== null && evDays !== null && evDays > 0 && evDays <= 30) vrpWhy = "vrp.event-inside";
  const vrpG = Math.min(gOf("iv.cm.30"), gGrade, vrpWhy ? 1 : 3);
  const vVol = ivEx !== null && avg !== null ? ivEx - avg : null;
  add("vrp.var.21", ivEx !== null && avg !== null ? dp(ivEx * ivEx - avg * avg, 5) : null, "var", vrpG, vrpWhy ? { why: vrpWhy } : gWhy ? { why: gWhy } : {});
  add("vrp.vol.21", vVol === null ? null : dp(vVol, 4), "vol", vrpG, vrpWhy ? { why: vrpWhy } : gWhy ? { why: gWhy } : {});
  add("vrp.rel.21", vVol !== null && avg > 0 ? dp(vVol / avg, 4) : null, "frac", vrpG, vrpWhy ? { why: vrpWhy } : gWhy ? { why: gWhy } : {});
  const rv = pm && fin(pm.rv30) ? pm.rv30 : null;
  add("rv.cc.21", rv === null ? null : dp(rv, 4), "vol", 2);
  add("vrp.trailing.21", iv30 !== null && rv !== null ? dp(iv30 - rv, 4) : null, "vol", 1, { why: "vrp.trailing-rv" });
  const lvl = (id, px, g, why) => add(id, fin(px) ? dp(px, 4) : null, "px", g, { atr: atrOf(px, spot, atr), ...(why ? { why } : {}) });
  lvl("level.callWall", book ? book.callWall : null, book ? 3 : 0, book ? null : "book.absent");
  lvl("level.putWall", book ? book.putWall : null, book ? 3 : 0, book ? null : "book.absent");
  lvl("level.magnet", book ? book.magnet : null, book && book.putSign !== "mixed" ? 3 : 0, book ? (book.putSign === "mixed" ? "book.put-sign" : null) : "book.absent");
  const regime = card && card.regime && typeof card.regime === "object" ? card.regime : {};
  const clash = zero && fin(zero.atSpot) && zero.atSpot !== 0 && fin(regime.bookGamma) && regime.bookGamma !== 0 &&
    Math.sign(zero.atSpot) !== Math.sign(regime.bookGamma);
  const flipG = zero ? (clash ? Math.min(zero.g, 1) : Math.min(zero.g, QUANT_CARD_LINES.FLIP_CONVENTION_CAP)) : 0;
  lvl("level.flip", zero ? zero.px : null, flipG, zero ? (clash ? "flip.sign-at-spot" : zero.why) : "flip.no-chain");
  add("level.flip.count", zero ? zero.count : null, "count", flipG, zero ? {} : { why: "flip.no-chain" });
  const cross = card && fin(card.strikeSumCrossing) ? card.strikeSumCrossing : null;
  lvl("level.strikeSumCrossing", cross, 2, cross === null ? "crossing.none" : null);
  const lv = ok(panels.levels) && Array.isArray(panels.levels.levels) ? panels.levels.levels : [];
  const pain = lv.find((x) => x && x.kind === "max_pain") || null;
  lvl("level.maxPain", pain ? pain.px : null, pain ? (pain.thin === true ? 1 : 2) : 0, pain ? (pain.thin === true ? "pain.thin-expiry" : null) : "pain.absent");
  const gp = ok(panels.gamma) ? panels.gamma : null;
  lvl("level.flowPeakLong", gp ? gp.flowPeakLong : null, gp ? 1 : 0, gp ? null : "flow.absent");
  lvl("level.flowPeakShort", gp ? gp.flowPeakShort : null, gp ? 1 : 0, gp ? null : "flow.absent");
  const reg = regime;
  add("gex.book", fin(reg.bookGamma) ? sig(reg.bookGamma) : null, "usdPer1pct", 2,
    fin(reg.bookGamma) ? {} : { why: fin(reg.bookGammaRaw) ? "book.no-spot" : "book.absent" });
  add("gex.flow", fin(reg.flowGamma) ? sig(reg.flowGamma) : null, "usdPer1pct", 1, fin(reg.flowGamma) ? {} : { why: "flow.absent" });
  add("event.days", evDays !== null && evDays >= 0 ? evDays : null, "days", event ? (event.confirmed ? 3 : 2) : 0,
    event ? (event.confirmed ? {} : { why: "event.estimated" }) : { why: "event.none-listed" });
  add("event.confirmed", event ? (event.confirmed ? 1 : 0) : null, "count", event ? 3 : 0, event ? {} : { why: "event.none-listed" });
  const hist = event && Array.isArray(event.moves) ? event.moves.filter(fin).map(Math.abs) : [];
  const histMed = hist.length >= QUANT_CARD_LINES.EVENT_MIN_MOVES ? median(hist) : null;
  add("move.event.hist.medianAbs", histMed === null ? null : dp(histMed, 4), "frac", hist.length >= 6 ? 3 : 2,
    histMed === null ? { why: event ? "event.few-moves" : "event.none-listed" } : {});
  const jMad = jump && fin(jump.meanAbs) ? jump.meanAbs : null;
  const evG = jMad === null ? 0 : jump.shapeWhy || jump.why ? 1 : fin(jump.dof) && jump.dof >= 1 ? 3 : 2;
  const evWhy = jMad === null ? { why: jump ? jump.why || "event.no-jump" : event ? "event.slices" : "event.none-listed" } : jump.shapeWhy || jump.why ? { why: jump.shapeWhy || jump.why } : {};
  add("move.event", jMad === null ? null : dp(jMad, 4), "frac", evG, evWhy);
  add("move.event.ratio", jMad !== null && histMed > 0 ? dp(jMad / histMed, 4) : null, "ratio", Math.min(hist.length >= 6 ? 2 : 1, evG || 3),
    jMad !== null && histMed > 0 ? {} : { why: jMad === null ? "event.no-jump" : "event.few-moves" });
  return facts;
}

export function engineLevels({ book = null, zero = null, card = null, atr = null } = {}) {
  const panels = card && card.panels ? card.panels : {};
  const lv = panels.levels && panels.levels.status === "ok" && Array.isArray(panels.levels.levels) ? panels.levels.levels : [];
  const pain = lv.find((x) => x && x.kind === "max_pain") || null;
  return {
    callWall: book ? book.callWall : null, putWall: book ? book.putWall : null, magnet: book ? book.magnet : null,
    flip: zero ? zero.px : null, maxPain: pain ? pain.px : null, atr: fin(atr) ? atr : null,
  };
}

export function engineState(state) {
  const s = state && typeof state === "object" ? state : null;
  if (!s) return { state: "undetermined", direction: null, confidence: 0, preferred: ["no position"], avoid: [] };
  return {
    state: typeof s.state === "string" ? s.state : "undetermined",
    direction: s.direction === "bullish" || s.direction === "bearish" ? s.direction : null,
    confidence: fin(s.confidence) ? s.confidence : 0,
    premium: typeof s.premium === "string" ? s.premium : null,
    preferred: Array.isArray(s.preferred) ? s.preferred.slice() : ["no position"],
    avoid: Array.isArray(s.avoid) ? s.avoid.slice() : [],
  };
}

export function engineEvent(event, jump, facts) {
  if (!event || !event.date) return null;
  const fm = factMap(facts);
  const ratio = fm["move.event.ratio"] ? fm["move.event.ratio"].v : null;
  return {
    date: event.date, confirmed: !!event.confirmed, moves: (event.moves || []).filter(fin).map((m) => dp(m, 4)),
    jq: jump && fin(jump.J) ? dp(jump.J, 5) : null, realizedOverImplied: fin(event.realizedOverImplied) ? dp(event.realizedOverImplied, 4) : null,
    ratio, kappa: jump && fin(jump.kappa) ? dp(jump.kappa, 3) : null, shape: jump && jump.shape ? jump.shape.family : null,
    k3: jump && fin(jump.k3) ? sig(jump.k3, 3) : null,
  };
}

export function compactLaw(law) {
  if (!law) return null;
  return {
    model: law.model || null, drift: "forward", grade: fin(law.grade) ? law.grade : null, why: Array.isArray(law.why) ? law.why.slice() : [],
    knots: (law.knots || []).map((k) => ({ h: k.h, edges: k.edges.map((e) => (e === null ? null : sig(e))), means: k.means.map((m) => sig(m)) })),
    params: law.params ? Object.fromEntries(Object.keys(law.params).sort().map((key) => [key, sig(law.params[key], 8)])) : null,
    ewmaVol: sig(law.ewmaVol, 4), coneMedianVol: sig(law.coneMedianVol, 4), vol: sig(law.vol, 4),
  };
}

export function compactEngine(out, extra = {}) {
  const L = QUANT_CARD_LINES;
  const byId = new Map(out.structures.map((s) => [s.id, s]));
  const keep = [];
  const push = (id) => { if (id && byId.has(id) && !keep.includes(id)) keep.push(id); };
  for (const id of out.ideas) push(id);
  if (out.noTrade && out.noTrade.closest) push(out.noTrade.closest);
  const rest = out.structures.filter((s) => fin(s.score)).slice().sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  for (const s of rest) { if (keep.length >= L.PUBLISH_STRUCTURES) break; push(s.id); }
  const structures = keep.map((id) => byId.get(id));
  return {
    v: QUANT_CARD_VERSION, engine: ENGINE_VERSION, asOf: out.asOf, spot: out.spot,
    atr: fin(extra.atr) ? dp(extra.atr, 4) : null,
    rate: extra.rate ? { r: extra.rate.r, method: extra.rate.method, n: extra.rate.n || 0 } : null,
    assumptions: { exercise: "european", ...(extra.early ? { early: "priced" } : {}), carry: "continuous", drift: "forward", equityPremium: 0, intraday: "time-uniform" },
    liquidity: out.liquidity, ...(out.surface ? { surface: out.surface } : {}), expiries: out.expiries,
    facts: extra.facts || [], state: extra.state || null, levels: extra.levels || null, event: extra.event || null,
    zeroGamma: extra.zeroGamma || null, pLaw: extra.pLaw || null,
    structures, ideas: out.ideas.slice(), noTrade: out.noTrade,
    priced: out.structures.length,
    families: out.families.filter((f) => f.score > 0 || f.veto.length).slice(0, 8).map((f) => ({ family: f.family, score: f.score, veto: f.veto })),
    ...(out.rank === "v2" ? { rank: "v2" } : {}),
  };
}

export function engineStale({ cardSession = null, blockAsOf = null, expectedSession = null } = {}) {
  const day = (v) => (typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : null);
  const card = day(cardSession), block = day(blockAsOf), expected = day(expectedSession);
  if (card && expected && card < expected) return true;
  return !!(card && block && block < card);
}

export function runCardEngine(input) {
  const asOfMs = fin(input.asOfMs) ? input.asOfMs : Date.parse(input.asOf);
  const out = runEngine({
    ticker: input.ticker || null, asOf: asOfMs, spot: input.spot, rate: input.rate ? input.rate.r : ENGINE_LINES.RATE_FALLBACK,
    rateMethod: input.rate && typeof input.rate.method === "string" ? input.rate.method : "fallback",
    expiries: input.expiries, facts: factMap(input.facts), state: engineState(input.state), pLaw: input.pLaw || null,
    levels: input.levels || null, event: input.event || null, stale: !!input.stale, curves: false,
    topFamilies: input.topFamilies, fits: !!input.fits, rank: input.rank, curve: input.curve, exercise: input.exercise,
  });
  const block = compactEngine(out, {
    atr: input.atr, rate: input.rate, facts: input.facts, state: engineState(input.state), levels: input.levels,
    event: input.event, zeroGamma: input.zeroGamma, pLaw: input.publishLaw === false ? null : compactLaw(input.pLaw), early: typeof input.exercise === "function",
  });
  if (input.fits) Object.assign(block, { asOfMs, stale: !!input.stale, fits: out.fits });
  return block;
}

export function bookRows(calls, puts, ticker) {
  const want = typeof ticker === "string" && ticker ? ticker.trim().toUpperCase() : null;
  const seen = new Set();
  const out = [];
  const add = (r, type) => {
    if (!r || typeof r.sym !== "string") return;
    const p = parseSymbol(r.sym);
    if (!p || p.type !== type || (want && p.ticker !== want)) return;
    const sym = r.sym.trim().toUpperCase();
    if (seen.has(sym)) return;
    seen.add(sym);
    const iv = num(r.iv), volume = num(r.vol);
    out.push({
      K: p.strike, type, bid: num(r.bid), ask: num(r.ask), oi: num(r.oi), volume, sym,
      ivSeed: iv !== null && iv > 0 ? iv : null, untraded: volume !== null ? !(volume > 0) : false,
    });
  };
  for (const r of Array.isArray(calls) ? calls : []) add(r, "C");
  for (const r of Array.isArray(puts) ? puts : []) add(r, "P");
  return out.sort((a, b) => a.K - b.K || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0));
}

function transferredSlice({ entry, T, F, D, K, iv }) {
  const smile = entry && entry.smile;
  if (!smile || !isRawSvi(shapeOf(smile)) || !smile.params) return null;
  const p = smile.params;
  if (!["a", "b", "rho", "m", "sigma"].every((key) => fin(p[key]))) return null;
  const k = Math.log(K / F);
  const target = iv * iv * T;
  const at = (s) => s * s * sviW(p, k / s);
  let lo = 0.05, hi = 20;
  if (!(at(lo) < target && at(hi) > target)) return null;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi);
    if (at(mid) < target) lo = mid; else hi = mid;
    if (hi / lo - 1 < 1e-13) break;
  }
  const s = Math.sqrt(lo * hi);
  if (!(s >= 0.25 && s <= 4)) return null;
  const params = { a: s * s * p.a, b: s * p.b, rho: p.rho, m: s * p.m, sigma: s * p.sigma };
  for (let i = -30; i <= 30; i++) if (!(sviG(params, k + i * 0.01) >= 0)) return null;
  return { method: "svi", T, F, D, params, n: 1, fitInSpread: null, rmseIvPts: null, why: "fit.card-shape", origin: "card-shape", shapeFrom: entry.expiry, scale: s };
}

export const QUANT_CODE_TEXT = Object.freeze({
  "world.event-missing": "An earnings report falls inside this expiry and the card holds no report move to weigh it, so a real-world figure would leave it out and read too high. None is shown.",
  "quote.one-sided": "No two-sided quote (the bid is zero or missing), so no implied volatility can be read.",
  "iv.below-intrinsic": "The bid is below the option's discounted intrinsic value, so no volatility fits it and none of the premium is time value.",
  "iv.no-time-value": "The mid is within half a tick of the discounted intrinsic value, so the volatility it implies is not identified.",
  "iv.unbounded-below": "The bid sits on the intrinsic floor, so the quote bounds the volatility only from above.",
  "expired": "The contract has expired.",
  "spot.missing": "There is no spot price to price against.",
  "fit.contract-iv": "A lognormal at this contract's own volatility: a tight quote near the money, where skew changes the odds little.",
  "fit.contract-iv.wide": "A lognormal at this contract's own volatility, from a wide quote, so that volatility is uncertain.",
  "fit.contract-iv.far": "A lognormal at this contract's own volatility, but the strike is over a standard deviation out, where skew moves the odds.",
  "fit.card-shape": "The smile shape from the nightly card, re-levelled to this contract's volatility.",
});

export function codeText(code) {
  return typeof code === "string" && Object.prototype.hasOwnProperty.call(QUANT_CODE_TEXT, code) ? QUANT_CODE_TEXT[code] : null;
}

function expiryFrame(input) {
  const { expiry, asOfMs, spot: S } = input;
  const r = fin(input.rate) ? input.rate : ENGINE_LINES.RATE_FALLBACK;
  const rateMethod = typeof input.rateMethod === "string" ? input.rateMethod : fin(input.rate) ? "given" : "fallback";
  const q = fin(input.q) ? input.q : cardCarry(input.facts);
  const T = yearFraction(asOfMs, expiry);
  if (!(T > 0)) return { bad: "expired" };
  if (!(S > 0)) return { bad: "spot.missing" };
  const carry = q === null ? 0 : q;
  const fwd = input.fwd && typeof input.fwd === "object" ? input.fwd : null;
  const used = fwd && fin(fwd.F) && fwd.F > 0 && (fwd.src === "parity" || fwd.src === "blend") ? fwd : null;
  const F = used ? used.F : S * Math.exp((r - carry) * T);
  return { T, S, r, rateMethod, q, carry: used ? r - Math.log(F / S) / T : carry, F, D: Math.exp(-r * T), fwd: used };
}

export function leanFrame(input) {
  return expiryFrame(input);
}

export function leanRead(frame, row) {
  const got = readContract(frame, row, false);
  return got ? { iv: got.read.iv, via: got.via } : null;
}

export function leanDelta(frame, K, iv) {
  return roundTo(forwardDelta(frame.F, K, iv, frame.T, "C"), 4);
}

function contractFrame(input) {
  const f = expiryFrame(input);
  if (f.bad) return f;
  const { row } = input;
  if (!row || !fin(row.K)) return { bad: "quote.one-sided" };
  return f;
}

function oppositeQuote(row) {
  const two = (x) => x && fin(x.bid) && fin(x.ask) && x.bid > 0 && x.ask >= x.bid;
  return two(row.opposite) ? { K: row.K, type: row.type === "C" ? "P" : "C", bid: row.opposite.bid, ask: row.opposite.ask } : null;
}

function nearestSmile(expiries, expiry, T) {
  if (!Array.isArray(expiries)) return null;
  let best = null, gap = Infinity;
  for (const e of expiries) {
    if (!e || !fin(e.T) || !(e.T > 0) || !e.smile || !isRawSvi(shapeOf(e.smile))) continue;
    const d = e.expiry === expiry ? 0 : Math.abs(Math.log(e.T / T));
    if (d < gap) { gap = d; best = e; }
  }
  return best !== null && gap <= Math.log(4) ? best : null;
}

function diagnose(f, row) {
  const call = row.type === "C";
  const intrinsic = Math.max(0, call ? f.S - row.K : row.K - f.S);
  const floor = f.D * Math.max(0, call ? f.F - row.K : row.K - f.F);
  const two = fin(row.bid) && fin(row.ask) && row.bid > 0 && row.ask >= row.bid;
  const out = { code: null, text: null, intrinsic, floor, mid: null, timeValue: null, bid: fin(row.bid) ? row.bid : null, ask: fin(row.ask) ? row.ask : null };
  if (!two) return { ...out, code: "quote.one-sided", text: codeText("quote.one-sided") };
  const mid = (row.bid + row.ask) / 2, tick = SMILE_LINES.TICK;
  out.mid = mid;
  out.timeValue = mid - intrinsic;
  if (!(floor > 0)) return out;
  const usd = (v) => "$" + v.toFixed(2);
  if (row.bid < floor - 1e-9) {
    return { ...out, code: "iv.below-intrinsic", text: `The bid (${usd(row.bid)}) is below the option's discounted intrinsic value (${usd(floor)}), so no volatility is consistent with it and none of the premium is time value.` };
  }
  if (mid - floor < 0.5 * tick - 1e-12) {
    return { ...out, code: "iv.no-time-value", text: `The mid (${usd(mid)}) is within half a tick of the option's discounted intrinsic value (${usd(floor)}), so almost none of it is time value and the volatility it implies is not identified.` };
  }
  if (row.bid - floor < 0.5 * tick - 1e-12) {
    return { ...out, code: "iv.unbounded-below", text: `The bid (${usd(row.bid)}) sits on the option's intrinsic floor (${usd(floor)}), so the quote bounds the volatility only from above.` };
  }
  return out;
}

export function contractDiagnosis(input) {
  const f = contractFrame(input);
  if (f.bad) return { code: f.bad, text: codeText(f.bad) };
  return diagnose(f, input.row);
}

function pricedVol(f, K, type, bid, ask, seed, width = true) {
  const mid = (bid + ask) / 2;
  const iv = impliedVolB76(f.F, f.D, K, f.T, mid, type, seed);
  if (!fin(iv) || !(iv > 0)) return null;
  if (!width) return { iv, width: null, spreadRel: (ask - bid) / mid };
  const lo = impliedVolB76(f.F, f.D, K, f.T, bid, type, iv), hi = impliedVolB76(f.F, f.D, K, f.T, ask, type, iv);
  return { iv, width: lo === null || hi === null ? Infinity : hi - lo, spreadRel: (ask - bid) / mid };
}

function readContract(f, row, width = true) {
  const seed = fin(row.ivSeed) && row.ivSeed > 0 ? row.ivSeed : null;
  const own = fin(row.bid) && fin(row.ask) && row.bid > 0 && row.ask >= row.bid;
  if (!own) return null;
  const diag = diagnose(f, row);
  let read = null, via = "own";
  if (diag.code !== null) {
    const opp = oppositeQuote(row);
    if (!opp) return null;
    read = pricedVol(f, opp.K, opp.type, opp.bid, opp.ask, seed, width);
    via = "opposite";
  } else {
    const otm = row.type === "P" ? row.K < f.F : row.K >= f.F;
    const early = row.type === "C" && f.fwd !== null && f.fwd.ee === true;
    const opp = otm && !early ? null : oppositeQuote(row);
    read = opp ? pricedVol(f, opp.K, opp.type, opp.bid, opp.ask, seed, width) : null;
    if (read) via = "opposite";
    else read = pricedVol(f, row.K, row.type, row.bid, row.ask, seed, width);
  }
  return read ? { read, via } : null;
}

export function contractFit(input) {
  const { expiry, asOfMs, row } = input;
  const f = contractFrame(input);
  if (f.bad) return null;
  const { S, T, F, D, r, rateMethod, q, carry } = f;
  const got = readContract(f, row);
  if (!got) return null;
  const { read, via } = got;
  const iv = read.iv;
  const day = etDayOf(asOfMs);
  const head = {
    expiry, T, dte: calendarDays(day, expiry), sessions: sessionsBetween(day, expiry), hSessions: remainingSessions(asOfMs, expiry), monthly: isMonthly(expiry),
    forward: { F, D, r, q: carry, pairs: f.fwd ? f.fwd.n : 0, method: f.fwd ? f.fwd.src : "rate-only", rateMethod, carry: q === null ? "none" : "card" },
    points: 1,
  };
  const contract = { spreadRel: (row.ask - row.bid) / ((row.ask + row.bid) / 2), z: Math.abs(Math.log(row.K / F)) / (iv * Math.sqrt(T)), ivWidth: read.width, iv, via };
  const entry = nearestSmile(input.expiries, expiry, T);
  const shaped = entry ? transferredSlice({ entry, T, F, D, K: row.K, iv }) : null;
  if (shaped) return { ...head, slice: { ...shaped, contract } };
  return { ...head, slice: { method: "flat", T, F, D, params: { sigma: iv }, n: 1, fitInSpread: null, rmseIvPts: null, why: "fit.contract-iv", origin: "contract", contract } };
}

export function labSetup(input) {
  const list = (Array.isArray(input.books) ? input.books : [])
    .filter((b) => b && b.fit && b.fit.slice && b.fit.forward)
    .map((b) => expiryFromFit({ ...b.fit, rows: b.rows }))
    .sort((a, b) => (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : 0));
  return setupEngine({
    asOf: input.asOfMs, spot: input.spot, facts: factMap(input.facts), state: engineState(input.state), pLaw: input.pLaw || null,
    levels: input.levels || null, event: input.event || null, stale: !!input.stale, lawCache: input.lawCache, crossesEarnings: input.crossesEarnings,
  }, list);
}

export function sliceFromSummary(e) {
  if (!e || !e.forward || !e.smile) return null;
  const { method, base, knots, params = {} } = e.smile, at = { method, T: e.T, F: e.forward.F, D: e.forward.D, params: params || {} };
  if (method !== "curve") return asSlice(at);
  const slice = { ...at, base, knots };
  return curveSpline(slice) ? slice : curveBase(slice);
}

export function lawAtSessions(pLaw, { sessions, hSessions, forwardOverSpot = 1, S }) {
  if (!pLaw || !(S > 0)) return null;
  const h = fin(hSessions) ? Math.max(MIN_HORIZON_SESSIONS, hSessions) : Math.max(1, sessions || 1);
  const bins = binsAtHorizon(pLaw, h, forwardOverSpot);
  return bins ? lawBinned({ S, edges: bins.edges, means: bins.means }) : null;
}

export function repriceStructure(input) {
  const block = input.engine;
  const legsIn = Array.isArray(input.legs) ? input.legs : [];
  if (!block || !Array.isArray(block.expiries) || !legsIn.length) return null;
  const exp = block.expiries.find((e) => e.expiry === (input.expiry || legsIn[0].expiry)) || null;
  const slice = sliceFromSummary(exp);
  if (!slice) return null;
  const S = fin(input.spot) ? input.spot : block.spot;
  const legs = legsIn.map((l) => normaliseLeg({ type: l.type, K: fin(l.K) ? l.K : l.k, side: l.side, qty: l.qty }));
  const priced = legs.map((l) => {
    if (l.type === "S") return { ...l, model: S, iv: null, div: S / slice.D - slice.F };
    const iv = sliceVolK(slice, Math.log(l.K / slice.F));
    return { ...l, iv, model: iv === null ? null : black76(slice.F, slice.D, l.K, iv, slice.T, l.type) };
  });
  if (priced.some((l) => l.model === null)) return null;
  const model = priced.reduce((s, l) => s + l.side * l.qty * l.model, 0);
  const cost = fin(input.cost) ? input.cost : model;
  const prof = expiryProfile(priced, cost);
  const qLaw = lawFromSlice(slice);
  const eq = lawExpect(qLaw, prof.pieces);
  const pLaw = lawAtSessions(block.pLaw, { sessions: exp.sessions, hSessions: exp.hSessions, forwardOverSpot: slice.F / S, S });
  const ep = pLaw ? lawExpect(pLaw, prof.pieces) : null;
  const lot = 100;
  return {
    legs: priced.map((l) => ({ type: l.type, k: l.type === "S" ? null : l.K, side: l.side, qty: l.qty, iv: dp(l.iv, 4), model: dp(l.model, 4) })),
    model: dp(model, 4), cost: dp(cost, 4),
    maxProfit: prof.maxProfit === null ? null : dp(prof.maxProfit * lot, 2), maxLoss: prof.maxLoss === null ? null : dp(prof.maxLoss * lot, 2),
    profitUnbounded: prof.profitUnbounded, lossUnbounded: prof.lossUnbounded,
    breakevens: prof.breakevens.map((b) => dp(b, 4)),
    popQ: dp(lawIntervalsProb(qLaw, prof.profitIntervals), 4), popP: pLaw ? dp(lawIntervalsProb(pLaw, prof.profitIntervals), 4) : null,
    evQ: dp((slice.D * eq - cost) * lot, 2), evP: ep === null ? null : dp((slice.D * ep - cost) * lot, 2),
    edge: ep === null ? null : dp(slice.D * (ep - eq) * lot, 2),
  };
}

export function structureLegsText(s) {
  return (s.legs || []).map((l) => (l.side > 0 ? "+" : "−") + (l.qty > 1 ? l.qty : "") + l.type + (l.k === null ? "" : String(l.k))).join(" ");
}

