import { hedgeField } from "../../shared/flows-quant-hedge.js";
import { closeUtcMs } from "../../shared/flows-quant-time.js";

const PLAN = [["2026-08-28", 0.6, -1], ["2026-09-04", 0.9, -1], ["2026-09-18", 2.4, 1], ["2026-10-16", 1.1, 1], ["2026-12-18", 0.8, 1]];

export function inventedBook(spot, day, vol = 0.32) {
  const out = [];
  for (const [expiry, size, side] of PLAN) for (let k = -8; k <= 8; k++) {
    const K = Number((spot * (1 + 0.02 * k)).toFixed(2)), T = (closeUtcMs(expiry) - closeUtcMs(day)) / (365 * 86400000), sigma = vol - 0.25 * Math.log(K / spot);
    const c = size * 9000 * Math.exp(-((k - 3) ** 2) / 9), p = size * 9000 * Math.exp(-((k + 2) ** 2) / 8);
    out.push({ K, T, sigma, type: "C", oi: Math.round(side > 0 ? 1.6 * c : 0.5 * c), expiry }, { K, T, sigma, type: "P", oi: Math.round(side > 0 ? 0.5 * p : 1.9 * p), expiry });
  }
  return out;
}

export const inventedHedge = (spot, day, over = {}) => hedgeField({ spot, asOfDay: day, contracts: inventedBook(spot, day), r: 0.04, q: 0, vol: 0.32, ...over });
