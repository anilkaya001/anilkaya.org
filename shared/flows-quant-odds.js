import { normCdf, normPdf } from "./flows-quant-bs.js";
import { sviW, sviW1, sviW2, gatheralG, ssviToSvi, isRawSvi } from "./flows-quant-smile.js";
import { parseDay, isSession, shiftDay, sessionsBetween, calendarDays, sessionFractionLeft, openUtcMs, etDayOf } from "./flows-quant-time.js";

export const ODDS = Object.freeze({
  VERSION: 1,
  LINES: Object.freeze([0.05, 0.25, 0.5, 0.75, 0.95]),
  NEAR: 15,
  TARGET: 30,
  TAIL: 0.005,
  PROBES: 81,
  VERTEX: 24,
  REACH: 7,
  G_TOL: 1e-9,
  W_TOL: 1e-12,
  MAX_SESSIONS: 400,
  FAR: 4,
});

export const ODDS_WHY = Object.freeze({
  engine: "This card holds no fitted option curves.",
  gate: "The check on the curves did not load.",
  spot: "The card states no price for its curves.",
  none: "No expiry has a curve that passed its checks.",
  past: "Every expiry with a sound curve has passed.",
  mixture: "A two-state report fit, which the field cannot join.",
  clock: "Its session count does not match the exchange calendar.",
  shape: "Its stored curve could not be read.",
  density: "Its curve implies a negative density.",
  cross: "The curves on either side cross.",
  moved: "The price has moved too far since the options were read.",
  far: "the expiries around it are too far apart",
  noisy: "it is within quote noise",
  "no-premium": "the options carry no premium for it",
  unpublished: "the card states no priced move for it",
  exceeds: "it is larger than its two expiries allow",
  small: "it is no larger than an ordinary session",
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const dayOf = (v) => (typeof v === "string" && parseDay(v) ? v.slice(0, 10) : null);
const refuse = (why, left = []) => Object.freeze({ ok: false, why, knots: [], left, dates: [], last: 0, report: null });

export function sessionDays(from, to) {
  const out = [];
  if (!parseDay(from) || !parseDay(to)) return out;
  for (let d = shiftDay(from, 1), n = 0; d && d <= to && n < 4000; d = shiftDay(d, 1), n++) if (isSession(d)) out.push(d);
  return out;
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

const leastVariance = (p) => p.a + p.b * p.sigma * Math.sqrt(1 - p.rho * p.rho);

function probesOf(lo, hi) {
  const s = Math.sqrt(sviW(hi, 0)), out = [];
  for (let i = 0; i < ODDS.PROBES; i++) out.push(s * ODDS.REACH * ((2 * i) / (ODDS.PROBES - 1) - 1));
  for (const p of lo ? [lo, hi] : [hi]) for (let i = 0; i <= ODDS.VERTEX; i++) out.push(p.m + p.sigma * Math.sinh(3 * ((2 * i) / ODDS.VERTEX - 1)));
  return out;
}

function sliceFault(lo, hi, L, probes) {
  for (const k of probes) {
    const w = mix(lo, hi, L, sviW, k), d = mix(lo, hi, L, sviW1, k);
    if (!(w > 0)) return "density";
    const p = survival(k, w, d);
    if (p < ODDS.TAIL || p > 1 - ODDS.TAIL) continue;
    if (gatheralG(k, w, d, mix(lo, hi, L, sviW2, k)) < -ODDS.G_TOL) return "density";
  }
  return null;
}

function crosses(lo, hi, probes) {
  for (const k of probes) {
    const a = sviW(lo, k), b = sviW(hi, k), p = survival(k, b, sviW1(hi, k));
    if (p >= ODDS.TAIL && p <= 1 - ODDS.TAIL && b - a < -ODDS.W_TOL) return true;
  }
  return false;
}

function knotsOf(engine, asOf, gate) {
  const knots = [], left = [];
  const list = engine.expiries.filter((e) => e && dayOf(e.expiry) && dayOf(e.expiry) > asOf)
    .slice().sort((a, b) => (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : 0));
  for (const e of list) {
    const expiry = dayOf(e.expiry), s = sessionsBetween(asOf, expiry);
    const out = (code, why) => left.push({ expiry, sessions: s, code, why: why || ODDS_WHY[code] });
    if (knots.length && knots[knots.length - 1].expiry === expiry) continue;
    const verdict = gate(e.smile);
    if (!verdict || verdict.sound !== true) { out(verdict && verdict.state ? verdict.state : "none", verdict && verdict.why); continue; }
    if (e.smile.method === "mixture") { out("mixture"); continue; }
    if (s < 1 || s > ODDS.MAX_SESSIONS || (fin(e.sessions) && e.sessions !== s)) { out("clock"); continue; }
    const p = rawParams(e.smile), F = e.forward && e.forward.F;
    if (!p || !fin(F) || !(F > 0) || !(sviW(p, 0) > 0)) { out("shape"); continue; }
    if (!(leastVariance(p) > 0) || sliceFault(null, p, 1, probesOf(null, p))) { out("density"); continue; }
    const kq = Array.isArray(e.smile.kq) && fin(e.smile.kq[0]) && fin(e.smile.kq[1]) ? e.smile.kq.slice(0, 2) : null;
    knots.push({ expiry, s, days: calendarDays(asOf, expiry), F, lnF: Math.log(F), p, method: e.smile.method, joined: e.smile.method === "essvi-interp", kq });
  }
  knots.forEach((q, i) => {
    if (!q.joined) return;
    const before = knots.slice(0, i).reverse().find((x) => !x.joined && x.kq), after = knots.slice(i + 1).find((x) => !x.joined && x.kq);
    q.kq = before && after ? [Math.max(before.kq[0], after.kq[0]), Math.min(before.kq[1], after.kq[1])] : null;
  });
  return { knots, left };
}

function reportOf(engine, term, asOf, knots) {
  const ev = engine.event, date = ev && dayOf(ev.date);
  if (!date || date <= asOf || !knots.length) return null;
  const session = sessionsBetween(asOf, date) + (isSession(date) ? 0 : 1), last = knots[knots.length - 1].s;
  const base = { date, confirmed: ev.confirmed === true, session, inside: session <= last, step: false, share: null, move: null, code: null };
  if (!base.inside) return base;
  const j = knots.findIndex((q) => q.s >= session), hi = knots[j], lo = j ? knots[j - 1] : null, n = hi.s - (lo ? lo.s : 0);
  if (n === 1) return { ...base, step: true, share: 1 };
  const read = term && term.status === "ok" && term.eventMove && typeof term.eventMove === "object" && (!term.earnings || dayOf(term.earnings.eventDay) === date) ? term : null;
  const sd = read && fin(read.eventMove.sd) && read.eventMove.sd > 0 ? read.eventMove.sd : null;
  if (read && sd === null) {
    const code = read.silent && read.silent.eventMove;
    return { ...base, code: Object.prototype.hasOwnProperty.call(ODDS_WHY, code) ? code : "unpublished" };
  }
  const move = fin(ev.jq) && ev.jq > 0 ? ev.jq : sd;
  if (move === null) return { ...base, code: "unpublished" };
  const share = (move * move) / (sviW(hi.p, 0) - (lo ? sviW(lo.p, 0) : 0));
  if (!(share > 0 && share < 1)) return { ...base, move, code: "exceeds" };
  if (share * n <= 1) return { ...base, move, code: "small" };
  return { ...base, step: true, move, share };
}

const atm = (m, t) => (t > 0 ? mix(m.seg[t] ? m.knots[m.seg[t] - 1].p : null, m.knots[m.seg[t]].p, m.L[t], sviW, 0) : 0);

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
  const jump = left < 1 && r && r.step && r.session === s0 ? r.share * whole : 0;
  return before + jump + (1 - left) * (today - jump);
}

function carry(base, now) {
  const day = now ? dayOf(now.day) : null;
  if (!day || day < base.asOf || !fin(now.px) || !(now.px > 0)) return base;
  const s0 = sessionsBetween(base.asOf, day), last = base.last - s0;
  if (last < 1) return refuse("past", base.left);
  const move = Math.log(now.px) - base.lnF[s0], j0 = base.seg[s0 + 1], spent = spentBy(base, s0, now.at);
  if (Math.abs(move) > ODDS.FAR * Math.sqrt(atm(base, Math.max(1, s0)))) return refuse("moved", base.left);
  const gone = calendarDays(base.asOf, base.dates[s0]), whole = atm(base, base.knots[j0].s) - spent;
  const knots = base.knots.slice(j0).map((q) => {
    const c = 1 - spent / sviW(q.p, 0);
    return { ...q, s: q.s - s0, days: q.days - gone, F: q.F * Math.exp(move), lnF: q.lnF + move, p: { ...q.p, a: q.p.a * c, b: q.p.b * c }, kq: q.kq && [q.kq[0] + Math.max(0, -move), q.kq[1] + Math.min(0, -move)] };
  });
  if (knots.some((q) => !(sviW(q.p, 0) > 0))) return refuse("cross", base.left);
  const seg = new Int32Array(last + 1), L = new Float64Array(last + 1), lnF = new Float64Array(last + 1), r = base.report;
  lnF[0] = Math.log(now.px);
  for (let t = 1; t <= last; t++) {
    const u = s0 + t;
    seg[t] = base.seg[u] - j0;
    L[t] = seg[t] ? base.L[u] : (atm(base, u) - spent) / whole;
    lnF[t] = base.lnF[u] + move;
  }
  return { ...base, asOf: base.dates[s0], spot: now.px, knots, dates: base.dates.slice(s0), last, seg, L, lnF, report: r && r.session > s0 ? { ...r, session: r.session - s0 } : null, read: { ...base.read, move } };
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
  const { knots, left } = knotsOf(engine, asOf, readers.smileGate);
  if (!knots.length) return refuse("none", left);
  const last = knots[knots.length - 1].s, dates = [asOf, ...sessionDays(asOf, knots[knots.length - 1].expiry)];
  const report = reportOf(engine, readers.term, asOf, knots);
  const seg = new Int32Array(last + 1), L = new Float64Array(last + 1), lnF = new Float64Array(last + 1);
  lnF[0] = Math.log(spot);
  knots.forEach((hi, j) => {
    const lo = j ? knots[j - 1] : null, s0 = lo ? lo.s : 0, d0 = lo ? lo.days : 0, f0 = lo ? lo.lnF : lnF[0], n = hi.s - s0;
    const at = report && report.step && n > 1 && report.session > s0 && report.session <= hi.s ? report.session - s0 : 0;
    for (let i = 1; i <= n; i++) {
      const t = s0 + i, after = at && i >= at ? 1 : 0;
      seg[t] = j;
      L[t] = i === n ? 1 : at ? after * report.share + ((i - after) / (n - 1)) * (1 - report.share) : i / n;
      lnF[t] = i === n ? hi.lnF : f0 + ((calendarDays(asOf, dates[t]) - d0) / (hi.days - d0)) * (hi.lnF - f0);
    }
  });
  const m = carry({ asOf, spot, knots, left, dates, last, seg, L, lnF, report, read: { asOf, spot, move: 0 } }, readers.now);
  return m.why ? m : Object.freeze({ ok: true, why: null, ...m, held: faults(m.knots, m.L) });
}

function sliceAt(model, session) {
  if (!model || !model.ok || !Number.isInteger(session) || session < 1 || session > model.last) return null;
  const j = model.seg[session], hi = model.knots[j], L = model.L[session];
  if (session !== hi.s && model.held[j]) return null;
  return { lo: session !== hi.s && j ? model.knots[j - 1].p : null, hi: hi.p, L, lnF: model.lnF[session] };
}

export const drawn = (model, session) => sliceAt(model, session) !== null;

export function above(model, session, K) {
  const c = sliceAt(model, session);
  if (!c || !fin(K)) return null;
  if (!(K > 0)) return 1;
  const k = Math.log(K) - c.lnF;
  return Math.min(1, Math.max(0, survival(k, mix(c.lo, c.hi, c.L, sviW, k), mix(c.lo, c.hi, c.L, sviW1, k))));
}

export function density(model, session, K) {
  const c = sliceAt(model, session);
  if (!c || !fin(K) || !(K > 0)) return null;
  const k = Math.log(K) - c.lnF, w = mix(c.lo, c.hi, c.L, sviW, k), s = Math.sqrt(w);
  return (gatheralG(k, w, mix(c.lo, c.hi, c.L, sviW1, k), mix(c.lo, c.hi, c.L, sviW2, k)) * normPdf(-k / s - s / 2)) / (s * K);
}

export function quantile(model, session, p) {
  const c = sliceAt(model, session);
  if (!c || !(p > 0 && p < 1)) return null;
  const at = (k) => {
    const w = mix(c.lo, c.hi, c.L, sviW, k), d = mix(c.lo, c.hi, c.L, sviW1, k), s = Math.sqrt(w), z = -k / s - s / 2, n = normPdf(z);
    return { miss: 1 - p - normCdf(z) + (n * d) / (2 * s), slope: (gatheralG(k, w, d, mix(c.lo, c.hi, c.L, sviW2, k)) * n) / s };
  };
  const step = Math.sqrt(mix(c.lo, c.hi, c.L, sviW, 0));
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
  return Math.exp(k + c.lnF);
}

export function column(model, session, prices, out) {
  const c = sliceAt(model, session), n = prices.length;
  if (!c) { for (let i = 0; i < n; i++) out[i] = NaN; return out; }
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

export function quoted(model, session) {
  const c = sliceAt(model, session);
  if (!c) return null;
  const j = model.seg[session], hi = model.knots[j], lo = session !== hi.s && j ? model.knots[j - 1] : null;
  if (!hi.kq || (lo && !lo.kq)) return null;
  const a = lo ? Math.max(lo.kq[0], hi.kq[0]) : hi.kq[0], b = lo ? Math.min(lo.kq[1], hi.kq[1]) : hi.kq[1];
  return b >= a ? [Math.exp(a + c.lnF), Math.exp(b + c.lnF)] : null;
}

export function horizonOf(model, chosen) {
  if (!model || !model.ok) return null;
  const pick = model.knots.find((q) => q.expiry === chosen);
  if (pick && pick.s >= ODDS.NEAR) return pick;
  return model.knots.reduce((best, q) => (Math.abs(q.s - ODDS.TARGET) < Math.abs(best.s - ODDS.TARGET) ? q : best));
}

export function reasons(model) {
  if (!model) return { why: ODDS_WHY.engine, used: [], left: [], held: [], report: null };
  const held = [];
  if (model.ok) model.held.forEach((code, j) => { if (code) held.push({ from: j ? model.knots[j - 1].expiry : model.asOf, to: model.knots[j].expiry, code, why: ODDS_WHY[code] }); });
  const r = model.report;
  return {
    why: model.ok ? null : ODDS_WHY[model.why],
    used: model.knots.map((q) => q.expiry),
    left: model.left.map((q) => ({ expiry: q.expiry, code: q.code, why: q.why })),
    held,
    report: r && r.inside ? { date: r.date, step: r.step, why: r.step ? null : ODDS_WHY[r.code] } : null,
  };
}
