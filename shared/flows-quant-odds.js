import { normCdf, normInv, normPdf, touchProbability } from "./flows-quant-bs.js";
import { sviW, sviW1, sviW2, gatheralG, ssviToSvi, isRawSvi, mixtureComponents, curveSpline } from "./flows-quant-smile.js";
import { splineAt } from "./flows-quant-curve.js";
import { parseDay, isSession, shiftDay, sessionsBetween, calendarDays, sessionFractionLeft, openUtcMs, etDayOf } from "./flows-quant-time.js";

export const ODDS = Object.freeze({
  VERSION: 2,
  LINES: Object.freeze([0.05, 0.25, 0.5, 0.75, 0.95]),
  TARGET: 30,
  PAST: 0.3, CLOSE: 0.02,
  BODY: 0.25,
  MISS: 0.08,
  INSIDE: 0.5,
  SLACK: 0.005,
  ROUND: 6e-4,
  HABIT: 4,
  TAIL: 0.005,
  PROBES: 81,
  VERTEX: 24,
  REACH: 7,
  G_TOL: 1e-9,
  W_TOL: 1e-12,
  MAX_SESSIONS: 400,
  FAR: 4,
  LEAST: 1e-3,
});

export const ODDS_WHY = Object.freeze({
  engine: "This card holds no fitted option curves.",
  gate: "The check on the curves did not load.",
  spot: "The card states no price for its curves.",
  none: "No expiry has a curve that passed its checks.",
  past: "Every expiry with a sound curve has passed.",
  mixture: "Two outcomes were fitted, so it stands for its own day only.",
  narrow: "Its quotes do not reach across its own middle half.",
  misses: "Its curve misses its own quotes.",
  clock: "Its session count does not match the exchange calendar.",
  shape: "Its stored curve could not be read.",
  density: "Its curve implies a negative density.",
  cross: "The curves on either side cross.",
  moved: "The price has moved too far since the options were read.",
  far: "the expiries around it are too far apart",
  noisy: "it is within quote noise",
  "no-premium": "the options carry no premium for it",
  unpublished: "the card states no priced move for it",
  unread: "the report's own figures did not load",
  exceeds: "it is larger than its two expiries allow",
  small: "it is no larger than an ordinary session",
  apart: "two expiries a session apart already hold it",
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const dayOf = (v) => (typeof v === "string" && parseDay(v) ? v.slice(0, 10) : null);
const refuse = (why, left = []) => Object.freeze({ ok: false, why, knots: [], twos: [], left, dates: [], last: 0, report: null, ex: null, today: null });
const sessionOf = (from, day) => sessionsBetween(from, day) + (isSession(day) ? 0 : 1);

export function sessionDays(from, to) {
  const out = [];
  if (!parseDay(from) || !parseDay(to)) return out;
  for (let d = shiftDay(from, 1), n = 0; d && d <= to && n < 4000; d = shiftDay(d, 1), n++) if (isSession(d)) out.push(d);
  return out;
}

const AT = new Float64Array(3), BLEND = new Float64Array(3);
const varAt = (p, k) => (p.sp ? p.c * splineAt(p.sp, k, AT)[0] : sviW(p, k));
const slopeAt = (p, k) => (p.sp ? p.c * splineAt(p.sp, k, AT)[1] : sviW1(p, k));
const bendAt = (p, k) => (p.sp ? p.c * splineAt(p.sp, k, AT)[2] : sviW2(p, k));
function threeAt(p, k, out) {
  if (p.sp) { splineAt(p.sp, k, out); for (let i = 0; i < 3; i++) out[i] *= p.c; return; }
  const x = k - p.m, v = p.sigma * p.sigma, r = Math.sqrt(x * x + v);
  out[0] = p.a + p.b * (p.rho * x + r);
  out[1] = p.b * (p.rho + x / r);
  out[2] = (p.b * v) / (r * r * r);
}
const scaledBy = (p, c) => (p.sp ? { sp: p.sp, c: p.c * c } : { ...p, a: p.a * c, b: p.b * c });

function curveParams({ smile, T }) {
  const { base, knots, params } = smile, sp = curveSpline({ method: "curve", base, knots, params, T, F: 1, D: 1 });
  return sp ? { sp, c: 1 } : rawParams({ method: base, params });
}

function rawParams(smile) {
  const p = smile && smile.params;
  if (!p || typeof p !== "object") return null;
  const q = smile.method === "ssvi" ? ssviToSvi(p) : isRawSvi(smile.method) ? p : null;
  if (!q || ![q.a, q.b, q.rho, q.m, q.sigma].every(fin) || !(q.sigma > 0) || q.b < 0 || Math.abs(q.rho) > 1) return null;
  return { a: q.a, b: q.b, rho: q.rho, m: q.m, sigma: q.sigma };
}

const mix = (lo, hi, L, f, k) => (lo ? (1 - L) * f(lo, k) : 0) + L * f(hi, k);

function survival(k, w, d) {
  if (!(w > 0)) return k < 0 ? 1 : 0;
  const s = Math.sqrt(w), z = -k / s - s / 2;
  return normCdf(z) - (normPdf(z) * d) / (2 * s);
}

const leastVariance = (p) => (p.sp ? p.c * Math.min(...p.sp.y) : p.a + p.b * p.sigma * Math.sqrt(1 - p.rho * p.rho));

function probesOf(lo, hi) {
  const s = Math.sqrt(varAt(hi, 0)), out = [];
  for (let i = 0; i < ODDS.PROBES; i++) out.push(s * ODDS.REACH * ((2 * i) / (ODDS.PROBES - 1) - 1));
  for (const p of lo ? [lo, hi] : [hi]) {
    if (p.sp) p.sp.x.forEach((x, i, xs) => { out.push(x); if (i) out.push((x + xs[i - 1]) / 2); });
    else for (let i = 0; i <= ODDS.VERTEX; i++) out.push(p.m + p.sigma * Math.sinh(3 * ((2 * i) / ODDS.VERTEX - 1)));
  }
  return out;
}

function sliceFault(lo, hi, L, probes) {
  for (const k of probes) {
    const w = mix(lo, hi, L, varAt, k), d = mix(lo, hi, L, slopeAt, k);
    if (!(w > 0)) return "density";
    const p = survival(k, w, d);
    if (p < ODDS.TAIL || p > 1 - ODDS.TAIL) continue;
    if (gatheralG(k, w, d, mix(lo, hi, L, bendAt, k)) < -ODDS.G_TOL) return "density";
  }
  return null;
}

function crosses(lo, hi, probes) {
  for (const k of probes) {
    const a = varAt(lo, k), b = varAt(hi, k), p = survival(k, b, slopeAt(hi, k));
    if (p >= ODDS.TAIL && p <= 1 - ODDS.TAIL && b - a < -ODDS.W_TOL) return true;
  }
  return false;
}

export function strikeNear(px) {
  for (const step of [100, 50, 25, 10, 5, 2.5, 1, 0.5]) { const v = Math.round(px / step) * step; if (v > 0 && Math.abs(v - px) <= ODDS.ROUND * px) return v; }
  return px;
}

const missed = (m) => fin(m.rmseIvPts) && fin(m.atmIv) && m.atmIv > 0 && fin(m.fitInTwoSided) && m.fitInTwoSided < ODDS.INSIDE && m.rmseIvPts / (100 * m.atmIv) > ODDS.MISS;
const reaches = (q) => !!q.kq && survival(q.kq[0], varAt(q.p, q.kq[0]), slopeAt(q.p, q.kq[0])) >= 1 - ODDS.BODY && survival(q.kq[1], varAt(q.p, q.kq[1]), slopeAt(q.p, q.kq[1])) <= ODDS.BODY;

function twoOf(e, base) {
  const { params } = e.smile, sd = params && params.sigmaD * Math.sqrt(e.T);
  if (!(sd > 0) || !fin(sd)) return null;
  const parts = mixtureComponents({ method: "mixture", T: e.T, F: base.F, params }).map((c) => ({ w: c.w, x: Math.log(c.f) }));
  return parts.every((c) => c.w >= 0 && fin(c.x)) ? { ...base, sd, parts } : null;
}

function knotsOf(engine, asOf, gate) {
  const knots = [], twos = [], left = [], rate = engine.rate && fin(engine.rate.r) ? engine.rate.r : null;
  const list = engine.expiries.filter((e) => e && dayOf(e.expiry) && dayOf(e.expiry) > asOf)
    .slice().sort((a, b) => (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : 0));
  for (const e of list) {
    const expiry = dayOf(e.expiry), s = sessionsBetween(asOf, expiry);
    const out = (code, why) => left.push({ expiry, sessions: s, code, why: why || ODDS_WHY[code] });
    if (knots.length && knots[knots.length - 1].expiry === expiry) continue;
    const verdict = gate(e.smile);
    if (!verdict || verdict.sound !== true) { out(verdict && verdict.state ? verdict.state : "none", verdict && verdict.why); continue; }
    const F = e.forward && e.forward.F, early = s < 1 || s > ODDS.MAX_SESSIONS || (fin(e.sessions) && e.sessions !== s);
    const kq = Array.isArray(e.smile.kq) && fin(e.smile.kq[0]) && fin(e.smile.kq[1]) ? e.smile.kq.slice(0, 2) : null;
    const base = { expiry, s, days: calendarDays(asOf, expiry), F, lnF: Math.log(F), D: e.forward && fin(e.forward.D) ? e.forward.D : null, r: e.forward && fin(e.forward.r) ? e.forward.r : rate, kq, ends: kq && kq.map((k) => strikeNear(F * Math.exp(k))) };
    if (e.smile.method === "mixture") { const two = early || !(F > 0) ? null : twoOf(e, base); if (two) twos.push(two); out("mixture"); continue; }
    if (early) { out("clock"); continue; }
    if (missed(e.smile)) { out("misses"); continue; }
    const p = e.smile.method === "curve" ? curveParams(e) : rawParams(e.smile);
    if (!p || !fin(F) || !(F > 0) || !(varAt(p, 0) > 0)) { out("shape"); continue; }
    if (!(leastVariance(p) > 0) || sliceFault(null, p, 1, probesOf(null, p))) { out("density"); continue; }
    knots.push({ ...base, p, method: e.smile.method, joined: e.smile.method === "essvi-interp" });
  }
  knots.forEach((q, i) => {
    if (!q.joined) return;
    const before = knots.slice(0, i).reverse().find((x) => !x.joined && x.kq), after = knots.slice(i + 1).find((x) => !x.joined && x.kq);
    q.kq = before && after ? [Math.max(before.kq[0], after.kq[0]), Math.min(before.kq[1], after.kq[1])] : null;
    q.ends = null;
  });
  for (const q of knots) if (!reaches(q)) left.push({ expiry: q.expiry, sessions: q.s, code: "narrow", why: ODDS_WHY.narrow });
  left.sort((a, b) => (a.expiry < b.expiry ? -1 : 1));
  return { knots: knots.filter(reaches), twos, left };
}

export function usualTime(earnings) {
  const next = earnings && earnings.next, rows = earnings && Array.isArray(earnings.events) ? earnings.events.filter((r) => Array.isArray(r) && dayOf(r[0])) : [];
  if (!next || next.when !== "unknown") return null;
  const last = rows.slice().sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, ODDS.HABIT).map((r) => r[1]);
  return last.length === ODDS.HABIT && (last[0] === "postmarket" || last[0] === "premarket") && last.every((w) => w === last[0]) ? last[0] : null;
}

function reportOf(engine, term, asOf, knots, usual) {
  const ev = engine.event, date = ev && dayOf(ev.date);
  if (!date || date <= asOf || !knots.length) return null;
  const late = usual === "postmarket" && isSession(date), session = sessionOf(asOf, date) + (late ? 1 : 0), last = knots[knots.length - 1].s;
  const base = { date, confirmed: ev.confirmed === true, usual: usual || null, session, inside: session <= last, step: false, share: null, move: null, code: null };
  if (!base.inside) return base;
  const j = knots.findIndex((q) => q.s >= session), hi = knots[j], lo = j ? knots[j - 1] : null, n = hi.s - (lo ? lo.s : 0);
  if (n === 1) return { ...base, share: 1, code: "apart" };
  if (!term || term.status !== "ok") return { ...base, code: "unread" };
  if (term.earnings && dayOf(term.earnings.eventDay) !== date) return { ...base, code: "unpublished" };
  const sd = term.eventMove && fin(term.eventMove.sd) && term.eventMove.sd > 0 ? term.eventMove.sd : null;
  if (sd === null) {
    const code = term.silent && term.silent.eventMove;
    return { ...base, code: Object.prototype.hasOwnProperty.call(ODDS_WHY, code) ? code : "unpublished" };
  }
  const whole = varAt(hi.p, 0) - (lo ? varAt(lo.p, 0) : 0), shareOf = (m) => (m * m) / whole;
  const why = (m) => { const x = shareOf(m); return x > 0 && x < 1 ? (x * n > 1 ? null : "small") : "exceeds"; };
  const code = why(sd), move = code === "exceeds" && fin(ev.jq) && ev.jq > 0 && why(ev.jq) === null ? ev.jq : sd;
  return why(move) ? { ...base, move, code } : { ...base, step: true, move, share: shareOf(move) };
}

const atm = (m, t) => (t > 0 ? mix(m.seg[t] ? m.knots[m.seg[t] - 1].p : null, m.knots[m.seg[t]].p, m.L[t], varAt, 0) : 0);

function faults(knots, L) {
  return knots.map((hi, j) => {
    const lo = j ? knots[j - 1] : null, probes = lo ? probesOf(lo.p, hi.p) : null;
    if (!lo) return null;
    if (crosses(lo.p, hi.p, probes)) return "cross";
    for (let t = lo.s + 1; t < hi.s; t++) { const code = sliceFault(lo.p, hi.p, L[t], probes); if (code) return code; }
    return null;
  });
}

function spentBy(base, s0, at) {
  if (!s0) return 0;
  const r = base.report, before = atm(base, s0 - 1), today = atm(base, s0) - before, left = fin(at) ? sessionFractionLeft(at, base.dates[s0]) : 0;
  const j = base.seg[s0], whole = atm(base, base.knots[j].s) - (j ? atm(base, base.knots[j - 1].s) : 0);
  const jump = left < 1 && r && r.share && r.session === s0 ? r.share * whole : 0;
  return before + jump + (1 - left) * (today - jump);
}

function dayLeft(base, s0, move, spent) {
  const q = s0 ? base.knots[base.seg[s0]] : null, w = q && q.s === s0 ? varAt(q.p, 0) : 0, c = w > 0 ? 1 - spent / w : 0;
  if (!(c > ODDS.LEAST)) return null;
  return { expiry: q.expiry, D: q.D, lnF: q.lnF + move, share: c, p: scaledBy(q.p, c), kq: q.kq && [q.kq[0] + Math.max(0, -move), q.kq[1] + Math.min(0, -move)] };
}

function carry(base, now) {
  const day = now ? dayOf(now.day) : null;
  if (!day || day < base.asOf || !fin(now.px) || !(now.px > 0)) return base;
  const s0 = sessionsBetween(base.asOf, day), last = base.last - s0;
  if (last < 0) return refuse("past", base.left);
  const move = Math.log(now.px) - base.lnF[s0], j0 = base.seg[s0 + 1], spent = spentBy(base, s0, now.at);
  const today = dayLeft(base, s0, move, spent);
  if (last < 1) return Object.freeze({ ...refuse("past", base.left), today });
  if (Math.abs(move) > ODDS.FAR * Math.sqrt(atm(base, Math.max(1, s0)))) return refuse("moved", base.left);
  const gone = calendarDays(base.asOf, base.dates[s0]), whole = atm(base, base.knots[j0].s) - spent, was = atm(base, base.knots[j0].s) - (j0 ? atm(base, base.knots[j0 - 1].s) : 0);
  const near = (kq) => kq && [kq[0] + Math.max(0, -move), kq[1] + Math.min(0, -move)], open = s0 && fin(now.at) ? sessionFractionLeft(now.at, base.dates[s0]) : 0;
  const knots = base.knots.slice(j0).map((q) => {
    const c = 1 - spent / varAt(q.p, 0);
    return { ...q, s: q.s - s0, days: q.days - gone, F: q.F * Math.exp(move), lnF: q.lnF + move, p: scaledBy(q.p, c), kq: near(q.kq) };
  });
  if (knots.some((q) => !(varAt(q.p, 0) > 0))) return refuse("cross", base.left);
  const seg = new Int32Array(last + 1), L = new Float64Array(last + 1), lnF = new Float64Array(last + 1), r = base.report;
  lnF[0] = Math.log(now.px);
  for (let t = 1; t <= last; t++) {
    const u = s0 + t;
    seg[t] = base.seg[u] - j0;
    L[t] = seg[t] ? base.L[u] : (atm(base, u) - spent) / whole;
    lnF[t] = base.lnF[u] + move;
  }
  const twos = base.twos.filter((q) => q.s > s0).map((q) => ({ ...q, s: q.s - s0, days: q.days - gone, F: q.F * Math.exp(move), lnF: q.lnF + move, sd: q.sd * Math.sqrt((q.s - s0 + open) / q.s), kq: near(q.kq) }));
  const report = r && r.session > s0 ? { ...r, session: r.session - s0, share: r.share && base.seg[r.session] === j0 ? (r.share * was) / whole : r.share } : null, ex = base.ex && base.ex.session > s0 ? { ...base.ex, session: base.ex.session - s0 } : null;
  return { ...base, today, asOf: base.dates[s0], spot: now.px, knots, twos, dates: base.dates.slice(s0), last, seg, L, lnF, report, ex, read: { ...base.read, move } };
}

export function readsOf(cardX) {
  const x = cardX && typeof cardX === "object" ? cardX : {}, parts = x.vx && x.vx.parts, paid = parts && parts.dividends && parts.dividends.x;
  return { term: x.term || null, usual: usualTime(x.earnings), ex: (paid && paid.nextEx) || null };
}

export function lastSession(at) {
  if (!fin(at)) return null;
  let day = etDayOf(at);
  for (let i = 0; i < 12 && !(isSession(day) && openUtcMs(day) <= at); i++) day = shiftDay(day, -1);
  return isSession(day) ? day : null;
}

export function oddsModel(card, readers = {}) {
  const engine = card && card.engine;
  if (!engine || !Array.isArray(engine.expiries)) return refuse("engine");
  if (typeof readers.smileGate !== "function") return refuse("gate");
  const asOf = dayOf(engine.asOf), spot = engine.spot;
  if (!asOf || !fin(spot) || !(spot > 0)) return refuse("spot");
  const { knots, twos, left } = knotsOf(engine, asOf, readers.smileGate);
  if (!knots.length) return refuse("none", left);
  const last = knots[knots.length - 1].s, dates = [asOf, ...sessionDays(asOf, knots[knots.length - 1].expiry)];
  const report = reportOf(engine, readers.term, asOf, knots, readers.usual), day = dayOf(readers.ex), x = day && day > asOf ? sessionOf(asOf, day) : 0;
  let ex = null;
  const seg = new Int32Array(last + 1), L = new Float64Array(last + 1), lnF = new Float64Array(last + 1);
  lnF[0] = Math.log(spot);
  knots.forEach((hi, j) => {
    const lo = j ? knots[j - 1] : null, s0 = lo ? lo.s : 0, d0 = lo ? lo.days : 0, f0 = lo ? lo.lnF : lnF[0], n = hi.s - s0;
    const total = hi.lnF - f0, over = hi.days - d0, fall = x > s0 && x <= hi.s && hi.r !== null ? total - (hi.r * over) / 365 : 0;
    if (fall < 0) ex = { date: day, session: x, fall };
    const at = report && report.step && n > 1 && report.session > s0 && report.session <= hi.s ? report.session - s0 : 0;
    for (let i = 1; i <= n; i++) {
      const t = s0 + i, after = at && i >= at ? 1 : 0;
      seg[t] = j;
      L[t] = i === n ? 1 : at ? after * report.share + ((i - after) / (n - 1)) * (1 - report.share) : i / n;
      const gone = calendarDays(asOf, dates[t]) - d0;
      lnF[t] = i === n ? hi.lnF : fall < 0 ? f0 + (hi.r * gone) / 365 + (t >= x ? fall : 0) : f0 + (gone / over) * total;
    }
  });
  const m = carry({ asOf, spot, knots, twos, left, dates, last, seg, L, lnF, report, ex, today: null, read: { asOf, spot, move: 0 } }, readers.now);
  return m.why ? m : Object.freeze({ ok: true, why: null, ...m, held: faults(m.knots, m.L) });
}

const whole = (model, session) => !!model && model.ok && Number.isInteger(session) && session >= 1 && session <= model.last;
const twoAt = (model, session) => (model && model.ok && model.twos.find((q) => q.s === session)) || null;

const closing = (model, session) => (session === 0 && model && model.today ? model.today : null);

function sliceAt(model, session) {
  const now = closing(model, session);
  if (now) return { lo: null, hi: now.p, L: 1, lnF: now.lnF };
  if (!whole(model, session)) return null;
  const j = model.seg[session], hi = model.knots[j], L = model.L[session];
  if (session !== hi.s && model.held[j]) return null;
  return { lo: session !== hi.s && j ? model.knots[j - 1].p : null, hi: hi.p, L, lnF: model.lnF[session] };
}

function sliceWithin(model, t) {
  const s = Math.ceil(t);
  if (!fin(t) || !(t > 0) || !whole(model, s)) return null;
  const j = model.seg[s], hi = model.knots[j], first = j ? model.knots[j - 1].s : 0, f = t - (s - 1), r = model.report, x = model.ex;
  if (model.held[j] && !(f === 1 && s === hi.s)) return null;
  const L0 = s - 1 === first ? 0 : model.L[s - 1], leap = r && r.share && r.session === s ? r.share : 0, fall = x && x.session === s ? x.fall : 0;
  return { lo: j ? model.knots[j - 1].p : null, hi: hi.p, L: L0 + leap + f * (model.L[s] - L0 - leap), lnF: model.lnF[s - 1] + fall + f * (model.lnF[s] - model.lnF[s - 1] - fall) };
}

export const drawn = (model, session) => sliceAt(model, session) !== null;

const pairAbove = (q, k) => q.parts.reduce((a, c) => a + c.w * normCdf(-(k - c.x) / q.sd - q.sd / 2), 0);
const pairDensity = (q, k) => q.parts.reduce((a, c) => a + c.w * normPdf(-(k - c.x) / q.sd - q.sd / 2), 0) / q.sd;

export function above(model, session, K) {
  const q = twoAt(model, session), c = q || sliceAt(model, session);
  if (!c || !fin(K)) return null;
  if (!(K > 0)) return 1;
  const k = Math.log(K) - c.lnF;
  return Math.min(1, Math.max(0, q ? pairAbove(q, k) : survival(k, mix(c.lo, c.hi, c.L, varAt, k), mix(c.lo, c.hi, c.L, slopeAt, k))));
}

export function density(model, session, K) {
  const q = twoAt(model, session), c = q || sliceAt(model, session);
  if (!c || !fin(K) || !(K > 0)) return null;
  const k = Math.log(K) - c.lnF;
  if (q) return pairDensity(q, k) / K;
  const w = mix(c.lo, c.hi, c.L, varAt, k), s = Math.sqrt(w);
  return (gatheralG(k, w, mix(c.lo, c.hi, c.L, slopeAt, k), mix(c.lo, c.hi, c.L, bendAt, k)) * normPdf(-k / s - s / 2)) / (s * K);
}

function rootOf(at, step) {
  let a = -step, b = step;
  for (let i = 0; i < 80 && at(a).miss > 0; i++) a -= step;
  for (let i = 0; i < 80 && at(b).miss < 0; i++) b += step;
  let k = (a + b) / 2;
  for (let i = 0; i < 100; i++) {
    const { miss, slope } = at(k);
    if (miss === 0) break;
    if (miss > 0) b = k; else a = k;
    let next = slope > 0 ? k - miss / slope : NaN;
    if (!(next > a && next < b)) next = (a + b) / 2;
    const moved = Math.abs(next - k);
    k = next;
    if (moved < 1e-15 || b - a < 1e-15) break;
  }
  return k;
}

export function quantile(model, session, p) {
  const q = twoAt(model, session), c = q || sliceAt(model, session);
  if (!c || !(p > 0 && p < 1)) return null;
  if (q) return Math.exp(rootOf((k) => ({ miss: 1 - p - pairAbove(q, k), slope: pairDensity(q, k) }), q.sd) + q.lnF);
  return Math.exp(rootOf((k) => {
    const w = mix(c.lo, c.hi, c.L, varAt, k), d = mix(c.lo, c.hi, c.L, slopeAt, k), s = Math.sqrt(w), z = -k / s - s / 2, n = normPdf(z);
    return { miss: 1 - p - normCdf(z) + (n * d) / (2 * s), slope: (gatheralG(k, w, d, mix(c.lo, c.hi, c.L, bendAt, k)) * n) / s };
  }, Math.sqrt(mix(c.lo, c.hi, c.L, varAt, 0))) + c.lnF);
}

const curved = (c) => !!(c.hi.sp || (c.lo && c.lo.sp));

function blendAt(c, k) {
  BLEND.fill(0);
  for (const [p, m] of [[c.hi, c.L], [c.lo, c.lo ? 1 - c.L : 0]]) {
    if (!(m > 0)) continue;
    threeAt(p, k, AT);
    for (let i = 0; i < 3; i++) BLEND[i] += m * AT[i];
  }
  return BLEND;
}

const lightOf = (k, w, d, e) => { const s = Math.sqrt(w), z = k / s + s / 2, h = 1 - (k * d) / (2 * w); return Math.max(0, ((h * h - d * d * (0.25 / w + 0.0625) + 0.5 * e) * normPdf(z)) / s); };

export function column(model, session, prices, out) {
  const q = twoAt(model, session), c = sliceAt(model, session), n = prices.length;
  if (q) { for (let i = 0; i < n; i++) out[i] = above(model, session, prices[i]); return out; }
  if (!c) { for (let i = 0; i < n; i++) out[i] = NaN; return out; }
  if (curved(c)) {
    for (let i = 0; i < n; i++) { const k = Math.log(prices[i]) - c.lnF, B = prices[i] > 0 ? blendAt(c, k) : null; out[i] = B ? Math.min(1, Math.max(0, survival(k, B[0], B[1]))) : 1; }
    return out;
  }
  const { a, b, rho, m, sigma } = c.hi, L = c.L, M = c.lo ? 1 - L : 0, lnF = c.lnF, v = sigma * sigma;
  const g = c.lo || c.hi, ga = g.a, gb = g.b, gr = g.rho, gm = g.m, gv = g.sigma * g.sigma;
  for (let i = 0; i < n; i++) {
    const K = prices[i];
    if (!(K > 0)) { out[i] = 1; continue; }
    const k = Math.log(K) - lnF, x = k - m, r = Math.sqrt(x * x + v);
    let w = L * (a + b * (rho * x + r)), d = L * b * (rho + x / r);
    if (M > 0) { const y = k - gm, q = Math.sqrt(y * y + gv); w += M * (ga + gb * (gr * y + q)); d += M * gb * (gr + y / q); }
    const s = Math.sqrt(w), z = -k / s - s / 2, u = normCdf(z) - (normPdf(z) * d) / (2 * s);
    out[i] = u > 0 ? (u < 1 ? u : 1) : 0;
  }
  return out;
}

export function glow(model, t, prices, out) {
  const s = Math.ceil(t), q = whole(model, s) && t > 0 ? twoAt(model, s) : null, c = sliceWithin(model, t), n = prices.length;
  if (c) shine(c, prices, out); else for (let i = 0; i < n; i++) out[i] = NaN;
  if (!q) return out;
  const own = c ? t - (s - 1) : 1;
  for (let i = 0; i < n; i++) out[i] = (own < 1 ? (1 - own) * out[i] : 0) + (prices[i] > 0 ? own * pairDensity(q, Math.log(prices[i]) - q.lnF) : 0);
  return out;
}

function shine(c, prices, out) {
  const n = prices.length;
  if (curved(c)) {
    for (let i = 0; i < n; i++) { const k = Math.log(prices[i]) - c.lnF, B = prices[i] > 0 ? blendAt(c, k) : null; out[i] = B ? lightOf(k, B[0], B[1], B[2]) : 0; }
    return;
  }
  const { a, b, rho, m, sigma } = c.hi, L = c.L, M = c.lo ? 1 - L : 0, lnF = c.lnF, v = sigma * sigma;
  const g = c.lo || c.hi, ga = g.a, gb = g.b, gr = g.rho, gm = g.m, gv = g.sigma * g.sigma, root = normPdf(0);
  for (let i = 0; i < n; i++) {
    const K = prices[i];
    if (!(K > 0)) { out[i] = 0; continue; }
    const k = Math.log(K) - lnF, x = k - m, r = Math.sqrt(x * x + v);
    let w = L * (a + b * (rho * x + r)), d = L * b * (rho + x / r), e = (L * b * v) / (r * r * r);
    if (M > 0) { const y = k - gm, q = Math.sqrt(y * y + gv); w += M * (ga + gb * (gr * y + q)); d += M * gb * (gr + y / q); e += (M * gb * gv) / (q * q * q); }
    const s = Math.sqrt(w), z = k / s + s / 2, h = 1 - (k * d) / (2 * w), f = ((h * h - ((d * d) / 4) * (1 / w + 0.25) + e / 2) * root * Math.exp((-z * z) / 2)) / s;
    out[i] = f > 0 ? f : 0;
  }
}

export const spreadAt = (model, session) => { const c = sliceAt(model, session); return c ? Math.sqrt(mix(c.lo, c.hi, c.L, varAt, 0)) : null; };

export function quoted(model, session) {
  const q = twoAt(model, session);
  const at = q || closing(model, session);
  if (at) return at.kq && at.kq[1] >= at.kq[0] ? [Math.exp(at.kq[0] + at.lnF), Math.exp(at.kq[1] + at.lnF)] : null;
  const c = sliceAt(model, session);
  if (!c) return null;
  const j = model.seg[session], hi = model.knots[j], lo = session !== hi.s && j ? model.knots[j - 1] : null;
  if (!hi.kq || (lo && !lo.kq)) return null;
  const a = lo ? Math.max(lo.kq[0], hi.kq[0]) : hi.kq[0], b = lo ? Math.min(lo.kq[1], hi.kq[1]) : hi.kq[1];
  return b >= a ? [Math.exp(a + c.lnF), Math.exp(b + c.lnF)] : null;
}

export function inside(model, session, K) {
  const q = quoted(model, session);
  return !!q && fin(K) && K >= q[0] * (1 - ODDS.SLACK) && K <= q[1] * (1 + ODDS.SLACK);
}

const PATH = { STEPS: 64, NODES: 220, SMALL: 0.05, FAR: 4.5, SOFT: 4, LEAPS: 64, LEAST: 0.05, MOST: 25 };

const stretch = (model, session, s) => {
  if (session === 0) return { lo: null, hi: closing(model, 0).p, from: 0, to: 1, leap: 0, fall: 0, lnF0: model.today.lnF, lnF1: model.today.lnF };
  const j = model.seg[s], hi = model.knots[j], first = j ? model.knots[j - 1].s : 0, r = model.report, x = model.ex, from = s - 1 === first ? 0 : model.L[s - 1], leap = r && r.share && r.session === s ? r.share : 0, fall = x && x.session === s ? x.fall : 0;
  return model.held[j] ? null : { lo: j ? model.knots[j - 1].p : null, hi: hi.p, from: from + leap, to: model.L[s], leap, fall, lnF0: model.lnF[s - 1] + fall, lnF1: model.lnF[s] };
};

function onTheWay(model, session, lnS, lnK, sd) {
  const up = lnK > lnS, far = Math.abs(lnK - lnS), nb = Math.max(3, Math.round(far / (PATH.SMALL * sd))), h = Math.max(far / nb, (PATH.FAR * sd) / PATH.NODES), n = Math.ceil((far + PATH.FAR * sd) / h), way = up ? -1 : 1, y = (i) => lnK + way * i * h;
  const u = new Float64Array(n + 1), next = new Float64Array(n + 1), c = new Float64Array(n + 1), sessions = Math.max(1, session), sub = Math.ceil(PATH.STEPS / sessions);
  const at = (q) => { const z = way * (q - lnK) / h, i = Math.floor(z); return z <= 0 ? 1 : i >= n ? 0 : u[i] + (z - i) * (u[i + 1] - u[i]); };
  u[0] = 1;
  for (let s = sessions, done = 0; s >= 1; s--) {
    const q = stretch(model, session, s);
    if (!q) return null;
    const { lo, hi } = q, dL = (q.to - q.from) / sub, drift = (q.lnF1 - q.lnF0) / sub, over = (k) => varAt(hi, k) - (lo ? varAt(lo, k) : 0);
    for (let j = sub - 1; j >= 0; j--, done++) {
      const L = q.from + (j + 0.5) * dL, lnF = q.lnF0 + (j + 0.5) * drift, main = Math.max(1e-12, over(0) * dL), soft = done < PATH.SOFT ? 1 : 0.5;
      c[0] = 0;
      next[0] = 1;
      for (let i = 1; i < n; i++) {
        const k = y(i) - lnF;
        threeAt(hi, k, AT);
        let w = L * AT[0], w1 = L * AT[1], w2 = L * AT[2], more = AT[0];
        if (lo) { const M = 1 - L; threeAt(lo, k, BLEND); w += M * BLEND[0]; w1 += M * BLEND[1]; w2 += M * BLEND[2]; more -= BLEND[0]; }
        const v = Math.min(PATH.MOST * main, Math.max(main / PATH.MOST, (more * dL) / Math.max(PATH.LEAST, gatheralG(k, w, w1, w2)))), a = v / (2 * h * h), b = (way * (drift - v / 2)) / (2 * h), rest = 1 - soft;
        const rhs = u[i] + rest * ((a - b) * u[i - 1] - 2 * a * u[i] + (a + b) * u[i + 1]), den = 1 + 2 * soft * a + soft * (b - a) * c[i - 1];
        c[i] = (soft * (a + b)) / den;
        next[i] = (rhs + soft * (a - b) * next[i - 1]) / den;
      }
      for (let i = n - 1; i >= 1; i--) u[i] = next[i] + c[i] * u[i + 1];
    }
    if (q.leap > 0 || q.fall) {
      const leaps = Array.from({ length: PATH.LEAPS }, (_, i) => normInv((i + 0.5) / PATH.LEAPS));
      for (let i = 1; i < n; i++) { const from = y(i) + q.fall, v = Math.max(0, q.leap * over(from - q.lnF0)), root = Math.sqrt(v); next[i] = v > 0 ? leaps.reduce((t, z) => t + at(from - v / 2 + root * z), 0) / PATH.LEAPS : at(from); }
      for (let i = 1; i < n; i++) u[i] = next[i];
    }
  }
  return at(lnS);
}

export function touch(model, session, K) {
  const c = sliceAt(model, session), S = model && (session === 0 ? c && Math.exp(c.lnF) : model.spot);
  if (!c || !fin(K) || !(K > 0) || !(S > 0)) return null;
  if (K === S) return 1;
  const up = K > S, over = above(model, session, K), beyond = up ? over : 1 - over, way = onTheWay(model, session, Math.log(S), Math.log(K), Math.sqrt(mix(c.lo, c.hi, c.L, varAt, 0)));
  if (way !== null) return Math.min(1, Math.max(beyond, way));
  const mid = above(model, session, Math.exp(c.lnF)), free = touchProbability({ S, level: K, vol: Math.sqrt(mix(c.lo, c.hi, c.L, varAt, Math.log(K) - c.lnF)), T: 1, r: c.lnF - Math.log(S), q: 0 });
  return free ? Math.min(1, Math.max(beyond, (free.touch + Math.min(1, beyond / (up ? mid : 1 - mid))) / 2)) : null;
}

export function rungs(model, session) {
  const q = quoted(model, session), out = [];
  if (!q) return out;
  const at = twoAt(model, session) || model.knots.find((x) => x.s === session), ends = q.map((v, i) => (at && at.ends && Math.abs(at.ends[i] / v - 1) <= ODDS.SLACK ? at.ends[i] : v));
  for (const line of ODDS.LINES) {
    const v = quantile(model, session, 1 - line);
    if (inside(model, session, v)) { out.push({ line, p: line, px: v, last: false }); continue; }
    const px = v > q[1] ? ends[1] : ends[0];
    if (!out.some((r) => r.px === px)) out.push({ line, p: above(model, session, px), px, last: true });
  }
  return out.filter((r) => r.last || !out.some((x) => x.last && Math.abs(x.p - r.p) < ODDS.CLOSE));
}

export const atRead = (model, K) => (model && model.ok && model.asOf === model.read.asOf && fin(K) && K > 0 ? K * Math.exp(-model.read.move) : null);

export const datesOf = (model) => (model && model.ok ? model.knots.concat(model.twos).map((q) => ({ expiry: q.expiry, s: q.s, D: q.D })).sort((a, b) => a.s - b.s) : []);

export function horizonOf(model, chosen) {
  if (!model || !model.ok) return null;
  const pick = datesOf(model).find((q) => q.expiry === chosen && q.s <= model.last);
  return pick || model.knots.reduce((best, q) => (Math.abs(q.s - ODDS.TARGET) < Math.abs(best.s - ODDS.TARGET) ? q : best));
}

export function reachOf(model, at) {
  const far = horizonOf(model, null);
  if (!far) return 0;
  return Math.max(far.s, at ? Math.min(model.last, Math.round(at.s * (1 + ODDS.PAST))) : 0);
}

export function reasons(model) {
  if (!model) return { why: ODDS_WHY.engine, used: [], joined: [], left: [], held: [], report: null, ex: null };
  const held = [];
  if (model.ok) model.held.forEach((code, j) => { if (code) held.push({ from: j ? model.knots[j - 1].expiry : model.asOf, to: model.knots[j].expiry, code, why: ODDS_WHY[code] }); });
  const r = model.report;
  return {
    why: model.ok ? null : ODDS_WHY[model.why],
    used: model.knots.filter((q) => !q.joined).map((q) => q.expiry),
    joined: model.knots.filter((q) => q.joined).map((q) => q.expiry),
    left: model.left.map((q) => ({ expiry: q.expiry, code: q.code, why: q.why })),
    held,
    report: r && r.inside ? { date: r.date, usual: r.usual, step: r.step, move: r.step ? r.move : null, why: r.step ? null : ODDS_WHY[r.code] } : null,
    ex: model.ex ? model.ex.date : null,
  };
}
