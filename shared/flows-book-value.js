import { black76, bsmGreeks } from "./flows-quant-bs.js";
import { asSlice, curveBase, curveSpline, sliceTotalVariance } from "./flows-quant-smile.js";
import { CLOSED_DAY, marketClock } from "./flows-market-clock.js";
import { closeUtcMs, etDayOf, isSession, openUtcMs, sessionFractionLeft, shiftDay, yearFraction, YEAR_SECONDS } from "./flows-quant-time.js";

export const BOOK_VALUE = Object.freeze({
  CLOCK: "exchange sessions, a closed day at a stated share", CLOSED_DAY,
  SMILE: "sticky strike",
  TENOR: "remaining tenor",
  LEFT: "what is left of today's surface",
  FLOOR: "what exercising pays",
  FAR: "the nearest sound curve, in standard deviations",
  SHOCK: "parallel across strikes, fading with the root of time past 30 days",
  FADE_YEARS: 30 / 365, SHOCK_MIN: Math.log(0.5), SHOCK_MAX: Math.log(2), EVENT_SHARE: 0.9, LOT: 100, RATE: 0.04, LEAST: 1e-10,
});

const EPS = 1e-9;
const YEAR_MS = YEAR_SECONDS * 1000;
const EVENT_ODDS = BOOK_VALUE.EVENT_SHARE / (1 - BOOK_VALUE.EVENT_SHARE);

export const multOf = (leg) => (leg.y === "S" ? 1 : BOOK_VALUE.LOT);
export const sessionBefore = (day) => { let d = shiftDay(day, -1); while (!isSession(d)) d = shiftDay(d, -1); return d; };
export function exerciseBefore(dv, expiry, day) {
  if (dv.k === "declared") return dv.d > day && dv.d <= expiry ? { day: dv.d, to: null, by: sessionBefore(dv.d) } : null;
  return dv.to > day && dv.d <= expiry ? { day: dv.d, to: dv.to, by: null } : null;
}
export const exercisePays = (leg, S) => (leg.y === "C" ? Math.max(0, S - leg.k) : leg.y === "P" ? Math.max(0, leg.k - S) : S);

const lerp = (xs, ys, x) => {
  const n = xs.length;
  if (!n) return 0;
  if (x <= xs[0]) return ys[0] * x / xs[0];
  if (x >= xs[n - 1]) return ys[n - 1] * x / xs[n - 1];
  let i = 1;
  while (xs[i] < x) i++;
  const f = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[i - 1] + f * (ys[i] - ys[i - 1]);
};

const curveOf = (curve, T, F, D, atm) => {
  if (Array.isArray(curve)) return asSlice({ method: "svi", T, F, D, params: { a: curve[0], b: curve[1], rho: curve[2], m: curve[3], sigma: curve[4] } });
  if (curve && curve.m === "curve") {
    const own = asSlice({ method: "curve", base: curve.b, knots: curve.k, T, F, D, params: curve.p });
    return curveSpline(own) ? own : curveBase(own) || curveOf(null, T, F, D, atm);
  }
  if (curve) return asSlice({ method: curve.m, T, F, D, params: curve });
  return asSlice({ method: "flat", T, F, D, params: { sigma: atm } });
};

export function openName(rec, { rate = BOOK_VALUE.RATE, now = null } = {}) {
  const from = closeUtcMs(rec.at), clock = marketClock(rec.at), fits = [];
  for (const [e, , F, D, gate, atm, kq, curve] of rec.ex) {
    const T = yearFraction(from, e);
    if (T > EPS) fits.push({ e, T, V: clock.of(e), F, D, atm, kq, gate, sound: curve !== null, slice: curveOf(curve, T, F, D, atm) });
  }
  fits.sort((a, b) => a.T - b.T);
  const Ts = fits.map((n) => n.T), Ls = fits.map((n) => Math.log(n.F / rec.px)), Rs = fits.map((n) => -Math.log(n.D));
  const carry = (T) => (fits.length ? lerp(Ts, Ls, Math.max(T, 0)) : rate * T), interest = (T) => (fits.length ? lerp(Ts, Rs, Math.max(T, 0)) : rate * T);
  const rest = rec.xt.map(([e, iv]) => {
    const T = yearFraction(from, e), F = rec.px * Math.exp(carry(T)), D = Math.exp(-interest(T));
    return { e, T, V: clock.of(e), F, D, atm: iv, kq: null, gate: "term", sound: false, slice: curveOf(null, T, F, D, iv) };
  }).filter((n) => n.T > EPS);
  const nodes = [...fits, ...rest].sort((a, b) => a.T - b.T), sound = nodes.filter((n) => n.sound);
  for (const n of nodes) if (!n.sound && sound.length) n.like = sound.filter((s) => s.T <= n.T).pop() || sound[0];
  const ev = rec.ev && rec.ev.r ? { day: rec.ev.r, T: (openUtcMs(rec.ev.r) - from) / YEAR_MS, J2: rec.ev.j ? rec.ev.j * rec.ev.j : 0 } : null;
  const since = now === null ? 0 : Math.max(0, (now - from) / YEAR_MS), extra = (T) => interest(T) - carry(T);
  const seen = new Map(), units = (T) => { let v = seen.get(T); if (v === undefined) { v = clock.at(from + T * YEAR_MS); seen.set(T, v); } return v; };
  return { t: rec.t, rec, from, px: rec.px, now: since, lift: 0, nodes, carry, interest, units, ev: ev && ev.T > EPS ? ev : null, paid: (T) => (T > since ? Math.exp(extra(T) - extra(since)) : 1) };
}

const curveAt = (n, K) => {
  const k = Math.log(K / n.F), w = sliceTotalVariance(n.slice, k);
  if (!n.like || !(w > 0)) return w;
  const mid = sliceTotalVariance(n.like.slice, 0);
  return mid > 0 ? w * sliceTotalVariance(n.like.slice, k * Math.sqrt(mid / w)) / mid : w;
};

const plainAtNode = (model, n, K) => {
  const w = curveAt(n, K);
  if (!(w > 0)) return 0;
  return model.ev && model.ev.J2 > 0 && n.T >= model.ev.T - EPS ? w - Math.min(model.ev.J2, BOOK_VALUE.EVENT_SHARE * w) : w;
};

export function plainVariance(model, K, units) {
  const { nodes } = model, n = nodes.length;
  if (!n || !(units > 0)) return 0;
  if (units <= nodes[0].V) return plainAtNode(model, nodes[0], K) * units / nodes[0].V;
  if (units >= nodes[n - 1].V) return plainAtNode(model, nodes[n - 1], K) * units / nodes[n - 1].V;
  let i = 1;
  while (nodes[i].V < units) i++;
  const f = (units - nodes[i - 1].V) / (nodes[i].V - nodes[i - 1].V);
  return (1 - f) * plainAtNode(model, nodes[i - 1], K) + f * plainAtNode(model, nodes[i], K);
}

const fadeOf = (tau) => Math.min(1, Math.sqrt(BOOK_VALUE.FADE_YEARS / Math.max(tau, EPS)));
const jumpLeft = (model, K, t, T) => {
  const ev = model.ev;
  return !ev || !(ev.J2 > 0) || t >= ev.T - EPS || ev.T > T + EPS ? 0 : Math.min(ev.J2, EVENT_ODDS * plainVariance(model, K, model.units(T)));
};
const plainLeft = (model, K, t, T) => plainVariance(model, K, model.units(T) - model.units(t)) * (model.lift ? Math.exp(2 * model.lift * fadeOf(T - t)) : 1);

export const varianceLeft = (model, K, t, T) => plainLeft(model, K, t, T) + jumpLeft(model, K, t, T);

export function varianceBetween(model, K, t, T) {
  const at = Math.max(0, model.now);
  return t <= at + EPS ? varianceLeft(model, K, at, T) : Math.max(BOOK_VALUE.LEAST, varianceLeft(model, K, at, T) - varianceLeft(model, K, at, t));
}

export function clockAt(ms) {
  let day = etDayOf(ms), left = 0;
  if (isSession(day) && ms >= openUtcMs(day)) left = ms < closeUtcMs(day) ? sessionFractionLeft(ms, day) : 0;
  else day = sessionBefore(day);
  return { ms, day, left };
}

export const clockOfClose = (day) => ({ ms: closeUtcMs(day), day, left: 0 });

export function daysAhead(day, n) {
  const out = [];
  let d = day;
  while (out.length < n) { d = shiftDay(d, 1); if (isSession(d)) out.push(d); }
  return out;
}

export const timeOf = (model, ms) => (ms - model.from) / YEAR_MS;

const readLeg = (model, leg, t, T, w) => ({
  T, tau: T - t, G: Math.exp(model.carry(T) - model.carry(t)), D: Math.exp(model.interest(t) - model.interest(T)),
  sigma: Math.sqrt(Math.max(w, 0) / (T - t)), fade: fadeOf(T - t),
});

export function legAt(model, leg, t, read = varianceLeft) {
  if (leg.y === "S") return { stock: true, grow: model.paid(t) };
  const T = yearFraction(model.from, leg.x);
  if (!(T - t > EPS)) return { done: true, T, tau: 0 };
  if (!model.nodes.length) return null;
  return readLeg(model, leg, t, T, read(model, leg.k, t, T));
}

export const bounded = (v) => Math.min(BOOK_VALUE.SHOCK_MAX, Math.max(BOOK_VALUE.SHOCK_MIN, v));

const modelPrice = (c, leg, S, v) => black76(S * c.G, c.D, leg.k, c.sigma * Math.exp(v * c.fade), c.tau, leg.y);

export function priceAt(c, leg, S, v = 0) {
  if (c === null) return null;
  if (c.stock) return S * c.grow;
  return c.done ? exercisePays(leg, S) : Math.max(exercisePays(leg, S), modelPrice(c, leg, S, v));
}

export const onFloor = (c, leg, S) => c !== null && !c.stock && !c.done && exercisePays(leg, S) >= modelPrice(c, leg, S, 0);

export function greeksAt(c, leg, S) {
  if (c === null) return null;
  if (c.stock) return { delta: c.grow, gamma: 0, vega: 0 };
  const paid = exercisePays(leg, S) > 0;
  if (c.done || (paid && onFloor(c, leg, S))) return { delta: paid ? (leg.y === "C" ? 1 : -1) : 0, gamma: 0, vega: 0 };
  if (!(c.sigma > 0)) { const on = leg.y === "C" ? S * c.G > leg.k : S * c.G < leg.k; return { delta: on ? (leg.y === "C" ? 1 : -1) * c.G * c.D : 0, gamma: 0, vega: 0 }; }
  const r = -Math.log(c.D) / c.tau, g = bsmGreeks({ S, K: leg.k, r, q: r - Math.log(c.G) / c.tau, sigma: c.sigma, T: c.tau, type: leg.y });
  return { delta: g.delta, gamma: g.gamma, vega: g.vega };
}

export function decayOf(model, leg, S, t, to) {
  if (leg.y === "S") return { time: 0, report: 0 };
  const now = legAt(model, leg, t);
  if (now === null || now.done) return { time: 0, report: 0 };
  const from = priceAt(now, leg, S);
  if (!(now.T - to > EPS)) return { time: exercisePays(leg, S) - from, report: 0 };
  const units = model.units(now.T), plain = plainLeft(model, leg.k, t, now.T) * (units - model.units(to)) / (units - model.units(t)), jump = jumpLeft(model, leg.k, t, now.T), after = jumpLeft(model, leg.k, to, now.T);
  const held = priceAt(readLeg(model, leg, to, now.T, plain + jump), leg, S);
  return { time: held - from, report: jump > 0 && after === 0 ? priceAt(readLeg(model, leg, to, now.T, plain), leg, S) - held : 0 };
}

export function legMarks(model, leg) {
  if (leg.y === "S") return [];
  if (!model.nodes.length) return ["none"];
  const node = model.nodes.find((n) => n.e === leg.x), last = model.nodes[model.nodes.length - 1], out = [];
  if (!node) out.push(leg.x > last.e ? "beyond" : "between");
  else if (node.gate === "term") out.push("far");
  else if (!node.sound) out.push("one");
  else if (node.kq) { const k = Math.log(leg.k / node.F); if (k < node.kq[0] - 1e-3 || k > node.kq[1] + 1e-3) out.push("outside"); }
  return out;
}

export const ROUGH_MARKS = Object.freeze(["beyond", "between", "far", "one", "outside"]);

export function positionValue(model, pos, S, t, v = 0) {
  let sum = 0;
  for (const leg of pos.legs) {
    const p = priceAt(legAt(model, leg, t), leg, S, v);
    if (p === null) return null;
    sum += leg.q * multOf(leg) * p;
  }
  return pos.n * sum;
}

export const costOf = (pos) => (pos.e === null || pos.e === undefined ? null : pos.n * pos.e * (pos.f === "shares" ? 1 : BOOK_VALUE.LOT));

export const skewAt = (model, tau, t = 0) => {
  const T = t + tau, F = model.px * Math.exp(model.carry(T)), h = 0.02;
  const up = varianceLeft(model, F * Math.exp(h), t, T), down = varianceLeft(model, F * Math.exp(-h), t, T);
  return up > 0 && down > 0 ? Math.log(up / down) / (4 * h) : 0;
};
