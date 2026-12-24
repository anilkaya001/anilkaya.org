import { gammaAt } from "./flows-quant-dealer.js";
import { fixedHalfUp } from "./flows-display-round.js";
import { YEAR_SECONDS, closeUtcMs, isSession, shiftDay } from "./flows-quant-time.js";

export const HEDGE_LINES = Object.freeze({ V: 1, SESSIONS: 15, SIDE: 20, REACH: 2.4, SPAN_MIN: 0.05, SPAN_MAX: 0.45, SCALE: 999, LEAVES: 6 });

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const round = (v, dp) => Number(fixedHalfUp(v, dp));
const sig = (v, n) => (v > 0 ? round(v, Math.max(0, n - 1 - Math.floor(Math.log10(v)))) : 0);

export function sessionsAhead(day, count) {
  const out = [];
  for (let d = shiftDay(day, 1), i = 0; d && out.length < count && i < 60; d = shiftDay(d, 1), i++) if (isSession(d)) out.push(d);
  return out;
}

export function agedBook(contracts, years) {
  return years > 0 ? contracts.map((c) => ({ ...c, T: c.T - years })).filter((c) => c.T > 1e-9) : contracts;
}

export function hedgeField({ spot, asOfDay, contracts, r = 0, q = 0, vol } = {}) {
  const L = HEDGE_LINES;
  if (!(spot > 0) || !(vol > 0) || !Array.isArray(contracts) || !contracts.length) return null;
  const from = closeUtcMs(asOfDay), days = [asOfDay, ...sessionsAhead(asOfDay, L.SESSIONS)];
  if (!fin(from) || days.length !== L.SESSIONS + 1) return null;
  const span = sig(Math.min(L.SPAN_MAX, Math.max(L.SPAN_MIN, L.REACH * vol * Math.sqrt(L.SESSIONS / 252))), 4);
  const px = Array.from({ length: 2 * L.SIDE + 1 }, (_, j) => spot * Math.exp(span * (j - L.SIDE) / L.SIDE));
  const rows = days.map((day) => {
    const at = gammaAt(agedBook(contracts, (closeUtcMs(day) - from) / (YEAR_SECONDS * 1000)), r, q);
    return px.map(at);
  });
  const peak = Math.max(...rows.flat().map(Math.abs));
  if (!(peak > 0) || !fin(peak)) return null;
  const alone = new Map();
  for (const c of contracts) alone.set(c.expiry, [...(alone.get(c.expiry) || []), { ...c, type: "C" }]);
  const gross = [...alone].map(([day, list]) => [day, gammaAt(list, r, q)(spot)]), whole = gross.reduce((a, g) => a + g[1], 0);
  const last = days[days.length - 1];
  const off = whole > 0 ? gross.filter(([day, g]) => day <= last && g / whole >= 0.01).sort((a, b) => b[1] - a[1]).slice(0, L.LEAVES).map(([day, g]) => [day, round(g / whole, 3)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)) : [];
  return { v: L.V, spot, span, vol: sig(vol, 4), days, unit: sig(peak / L.SCALE, 6), g: rows.map((row) => row.map((v) => Math.round(v / peak * L.SCALE) || 0)), off };
}
