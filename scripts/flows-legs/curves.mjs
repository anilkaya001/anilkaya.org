import { createHash } from "node:crypto";
import { curveChain } from "../../shared/flows-quant-curve-chain.js";

export const curveMode = (value) => (typeof value === "string" && value.trim().toLowerCase() === "on" ? "on" : "off");

const quoted = (v) => (typeof v === "number" ? v : NaN);

export function chainKey(list) {
  const nums = [], words = [];
  for (const { slice, points } of list) {
    words.push(slice ? slice.method : "none");
    nums.push(points.length, ...(slice ? [slice.T, slice.F, ...Object.keys(slice.params).sort().map((k) => quoted(slice.params[k]))] : []));
    for (const p of points) nums.push(p.k, quoted(p.iv), quoted(p.ivBid), quoted(p.ivAsk));
  }
  return createHash("sha1").update(words.join()).update(Float64Array.from(nums)).digest("base64");
}

export function curveKeeper(solve = curveChain) {
  const held = new Map(), tally = { chains: 0, again: 0, failed: 0, ms: 0 };
  return {
    tally,
    chain(list, help) {
      const key = chainKey(list), kept = held.get(key);
      if (kept) { tally.again++; return kept; }
      const from = process.cpuUsage();
      let got;
      try { got = solve(list, help); } catch { tally.failed++; got = list.map(() => ({ slice: null, mode: "slice", why: "solver" })); }
      const used = process.cpuUsage(from);
      tally.ms += (used.user + used.system) / 1000;
      tally.chains++;
      held.set(key, got);
      return got;
    },
  };
}

const KEEPER = curveKeeper();

export const curveSolver = (mode) => (curveMode(mode) === "on" ? KEEPER.chain : null);
export const curveCost = () => ({ ...KEEPER.tally });

export const emptyShares = () => ({ expiries: 0, curve: 0, share: [] });

export function countShares(shares, block) {
  for (const e of block && Array.isArray(block.expiries) ? block.expiries : []) {
    const s = e && e.smile;
    if (!s) continue;
    shares.expiries++;
    if (s.method === "curve" && s.bent !== true) shares.curve++;
    if (s.twoSided >= 20 && typeof s.fitInTwoSided === "number") shares.share.push(s.fitInTwoSided);
  }
  return shares;
}

const at = (sorted, u) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(u * sorted.length))] : null);

export function shareSummary(shares, cost = curveCost()) {
  const s = shares.share.slice().sort((a, b) => a - b);
  return { expiries: shares.expiries, curve: shares.curve, quoted: s.length, inside: [0.1, 0.25, 0.5].map((u) => at(s, u)), failed: cost.failed, ms: Math.round(cost.ms) };
}

export function curveLine(mode, summary) {
  const pct = (v) => (v === null ? "none" : `${Math.round(100 * v)}%`), [low, , mid] = summary.inside;
  return `  curves (${curveMode(mode)}): ${summary.curve} of ${summary.expiries} expiry smile(s) take the quoted curve; of ${summary.quoted} with 20 or more two-sided quotes ` +
    `the median has ${pct(mid)} of them inside and a tenth have under ${pct(low)}` + (summary.ms ? `; ${summary.ms}ms of CPU` : "") + (summary.failed ? `, ${summary.failed} chain(s) failed and kept their slices` : "");
}
