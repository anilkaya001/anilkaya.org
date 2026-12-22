import { normInv } from "../../shared/flows-quant-bs.js";
import { isSession, shiftDay } from "../../shared/flows-quant-time.js";
import { xoshiro128ss } from "../../shared/flows-rng.js";

export const AT = "2026-12-18";

const memo = new Map();
export function sessionsTo(day, n) {
  const key = day + n;
  if (!memo.has(key)) {
    const out = [day];
    let d = day;
    while (out.length < n) { d = shiftDay(d, -1); if (isSession(d)) out.push(d); }
    memo.set(key, out.reverse());
  }
  return memo.get(key);
}

const calendarGap = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
export const MEAN = 1 + 0.3 * 113 / 252;
export const weightOf = (a, b) => (1 + 0.3 * (calendarGap(a, b) - 1)) / MEAN;
export function sessionsAfter(day, n) {
  const out = [];
  let d = day;
  while (out.length < n) { d = shiftDay(d, 1); if (isSession(d)) out.push(d); }
  return out;
}
export const weightsAfter = (day, n) => { const d = [day, ...sessionsAfter(day, n)]; return d.slice(1).map((v, i) => weightOf(d[i], v)); };
export const onCalendar = (r, day = AT) => { const d = sessionsTo(day, r.length + 1); return r.map((v, i) => v * Math.sqrt(weightOf(d[i], d[i + 1]))); };

export function shuffled(list, seed) {
  const rng = xoshiro128ss(seed), a = Array.from(list);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng.uniform() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function standard(list) {
  const n = list.length, m = list.reduce((s, v) => s + v, 0) / n, sd = Math.sqrt(list.reduce((s, v) => s + (v - m) ** 2, 0) / n);
  return list.map((v) => (v - m) / sd);
}

export const gaussPool = (n, seed) => standard(shuffled(Array.from({ length: n }, (_, i) => normInv((i + 0.5) / n)), seed));

export function against(z, seed) {
  const e = gaussPool(z.length, seed), dot = z.reduce((s, v, i) => s + v * e[i], 0) / z.reduce((s, v) => s + v * v, 0);
  return standard(e.map((v, i) => v - dot * z[i]));
}

export const tied = (z, rho, seed) => { const e = against(z, seed); return z.map((v, i) => rho * v + Math.sqrt(1 - rho * rho) * e[i]); };

export function closesFrom(returns, px) {
  const out = new Array(returns.length + 1);
  out[returns.length] = px;
  for (let i = returns.length - 1; i >= 0; i--) out[i] = out[i + 1] / Math.exp(returns[i]);
  return out;
}

export const flatLaw = (sigma) => [sigma * sigma, 0, 0, sigma * sigma, 3];

export function surface(px, level, { skew = -0.3, wide = 0.9, slope = 0, days = [["2026-12-24", 6], ["2027-01-08", 21], ["2027-01-15", 28], ["2027-01-22", 35]], carry = 0.02, rate = 0.04 } = {}) {
  return days.map(([e, d]) => {
    const T = d / 365, atm = level * (d / 28) ** slope, w = atm * atm * T, b = wide * atm * Math.sqrt(T) / 2, sigma = 0.25 * Math.sqrt(T), rho = skew, a = w - b * sigma * Math.sqrt(1 - rho * rho) * 0.98;
    return [e, T, px * Math.exp(carry * T), Math.exp(-rate * T), "sound", atm, [-1, 1], [a, b, rho, 0, sigma]];
  });
}

export function recordOf({ t, px, sec = "Technology", r, b = null, r2 = null, g = null, v = null, ev = null, ex = [], xt = [] }) {
  return { t, s: AT, at: AT, px, sec, ex, xt, g, v, ev, dv: null, b, r2, c: closesFrom(onCalendar(r), px) };
}

export const packOf = (records, market = records[0].t) => ({ v: 1, status: "ok", market, session: AT, dates: sessionsTo(AT, records[0].c.length), names: records, absent: [], logos: {} });

export const shares = (t, n, e = null) => ({ t, f: "shares", n, e, legs: [{ q: 1, y: "S", k: null, x: null }] });
export const option = (t, n, y, k, x, e = null) => ({ t, f: "single", n, e, legs: [{ q: 1, y, k, x }] });

export function garchPath(rng, n, { long, alpha, beta, z, s2 = long }) {
  const r = new Array(n), omega = long * (1 - alpha - beta);
  let h = s2;
  for (let i = 0; i < n; i++) { r[i] = Math.sqrt(h) * z(rng, i); h = omega + alpha * r[i] * r[i] + beta * h; }
  return { r, next: h };
}
