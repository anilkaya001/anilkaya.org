import { median } from "./flows-stats.js";
import { xoshiro128ss } from "./flows-rng.js";

export const MARKET_DEAL = Object.freeze({ deals: 500, five: 5 });

const TWINS = Object.freeze({ GOOG: "GOOGL", FOX: "FOXA", NWS: "NWSA", BRKA: "BRKB" });
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const wayOf = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

export function oneClass(stocks) {
  const at = new Set(stocks.map((s) => s.t)), other = new Map(stocks.filter((s) => at.has(TWINS[s.t])).map((s) => [TWINS[s.t], s]));
  return stocks.filter((s) => !at.has(TWINS[s.t])).map((s) => {
    const twin = other.get(s.t);
    return twin ? { ...s, cap: s.cap + twin.cap, chg: (s.cap * s.chg + twin.cap * twin.chg) / (s.cap + twin.cap) } : s;
  });
}

function sharesOf(cap, chg, top) {
  let day = 0;
  for (let i = 0; i < cap.length; i++) day += cap[i] * chg[i];
  const way = wayOf(day);
  let gross = 0;
  top.fill(0);
  for (let i = 0; i < cap.length; i++) {
    const part = way * cap[i] * chg[i];
    if (!(part > 0)) continue;
    gross += part;
    if (part <= top[top.length - 1]) continue;
    let k = top.length - 1;
    while (k > 0 && top[k - 1] < part) { top[k] = top[k - 1]; k -= 1; }
    top[k] = part;
  }
  return gross > 0 ? { five: top.reduce((a, v) => a + v, 0) / gross, lead: top[0] / gross } : null;
}

export function dealt(rows, seed, deals = MARKET_DEAL.deals) {
  const known = rows.map((r) => r.sig).filter((v) => v > 0), usual = known.length ? median(known) : null;
  if (usual === null || rows.length < 50) return null;
  const n = rows.length, cap = Float64Array.from(rows, (r) => r.cap), sig = Float64Array.from(rows, (r) => (r.sig > 0 ? r.sig : usual)), z = Float64Array.from(rows, (r, i) => r.chg / sig[i]);
  const rng = xoshiro128ss(seed), chg = new Float64Array(n), top = new Float64Array(MARKET_DEAL.five), five = [], lead = [];
  for (let d = 0; d < deals; d++) {
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng.uniform() * (i + 1)), t = z[i]; z[i] = z[j]; z[j] = t; }
    for (let i = 0; i < n; i++) chg[i] = z[i] * sig[i];
    const s = sharesOf(cap, chg, top);
    if (s) { five.push(s.five); lead.push(s.lead); }
  }
  return five.length === deals ? { deals, five: five.sort((a, b) => a - b), lead: lead.sort((a, b) => a - b) } : null;
}

export const chanceOf = (sorted, v) => ({ p: Math.round((1000 * sorted.filter((x) => x < v).length) / sorted.length) / 1000, n: sorted.length, mid: median(sorted) });

export function carriedBy(stocks, seed) {
  const rows = oneClass(stocks), total = rows.reduce((a, s) => a + s.cap, 0), day = rows.reduce((a, s) => a + s.cap * s.chg, 0) / total, way = wayOf(day);
  const side = rows.filter((s) => way !== 0 && wayOf(s.chg) === way).map((s) => ({ t: s.t, part: Math.abs(s.cap * s.chg), cap: s.cap, chg: s.chg })).sort((a, b) => b.part - a.part || byName(a.t, b.t));
  const gross = side.reduce((a, s) => a + s.part, 0), five = side.slice(0, MARKET_DEAL.five);
  if (!(gross > 0) || five.length < MARKET_DEAL.five) return null;
  const share = five.reduce((a, s) => a + s.part, 0) / gross, lead = five[0], hands = dealt(rows, seed);
  return {
    day, way, five: share, fiveCap: five.reduce((a, s) => a + s.cap, 0) / total, names: five.map((s) => [s.t, Math.round((1000 * s.part) / gross) / 1000, Math.round((1000 * s.cap) / total) / 1000]),
    lead: { t: lead.t, share: lead.part / gross, cap: lead.cap / total, day: lead.chg },
    chance: hands ? { five: chanceOf(hands.five, share), lead: chanceOf(hands.lead, lead.part / gross) } : null,
  };
}
