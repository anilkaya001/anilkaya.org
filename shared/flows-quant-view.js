import { normPdf } from "./flows-quant-bs.js";
import { asSlice } from "./flows-quant-smile.js";
import { riskNeutralCdf, riskNeutralDensityK, riskNeutralQuantile, rndMoments, gaussLegendre, lawQuantile } from "./flows-quant-density.js";

export const VIEW = Object.freeze({
  VERSION: 2,
  BEND: 0.35,
  SLOPE_LO: 0.35,
  SLOPE_HI: 3,
  MIDDLE: Object.freeze([0.16, 0.84]),
  CELLS: 24,
  STRIKES: 45,
  COARSE: 10,
  STARTS: 4,
  REST: Object.freeze({ coarse: 20, starts: 8 }),
  STRIDE: 2,
  SPLIT: 24,
  CHASE: 0.85,
  CLIMB: 12,
  EARN: 0.01,
  SELL_MIN: 0.05,
  TIE: 1e-6,
  NEAR: 0.3,
  ALIKE: 0.985,
  RUNNERS: 2,
  SHARE_CAP: 0.25,
  SHARE_MAX: 1 - 1e-9,
  STAKE_AT: 24,
  STAKE_TO: 54,
  SAME_KL: 1e-6,
  HOLD: 1e4,
  MASS_TOL: 1e-4,
  STRIKES_MIN: 4,
  REACH: Object.freeze([0.2, 0.8]),
  TAIL_U: 1e-9,
  TAIL_NODES: 6,
  TAIL_PANELS: 3,
  LEVELS: Object.freeze([0.1, 0.5, 0.9]),
});

export const PRESET = Object.freeze({ SHIFT: 0.5, QUIET: 0.7, WILD: 1.5, REPORT: 1.5 });

export const VIEW_WHY = Object.freeze({
  curve: "curve", mass: "mass", reach: "reach", same: "same", costs: "costs", strikes: "strikes",
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function warp(z, sL, sR, d) {
  return ((sL + sR) * z + (sR - sL) * (Math.sqrt(z * z + d * d) - d)) / 2;
}

export function warpSlope(z, sL, sR, d) {
  return ((sL + sR) + (sR - sL) * z / Math.sqrt(z * z + d * d)) / 2;
}

export function unwarp(y, sL, sR, d) {
  const a = (sL + sR) / 2, b = (sR - sL) / 2, Y = y + b * d, P = sL * sR;
  return (a * Y - b * Math.sqrt(Y * Y + P * d * d)) / P;
}

export function lawFault(input, range) {
  const slice = asSlice(input);
  const lo = Array.isArray(range) ? range[0] : null, hi = Array.isArray(range) ? range[1] : null;
  if (!slice || !(slice.T > 0) || !(slice.F > 0) || !(slice.D > 0) || !fin(lo) || !fin(hi) || !(hi > lo)) return VIEW_WHY.curve;
  const left = riskNeutralCdf(slice, slice.F * Math.exp(lo)), right = 1 - riskNeutralCdf(slice, slice.F * Math.exp(hi));
  return left > 0 && right > 0 && left <= VIEW.REACH[0] && 1 - right >= VIEW.REACH[1] ? null : VIEW_WHY.reach;
}

export function marketLaw(input, range) {
  const why = lawFault(input, range);
  if (why) return { ok: false, why };
  const slice = asSlice(input), [lo, hi] = range, F = slice.F;
  const cdf = (x) => riskNeutralCdf(slice, F * Math.exp(x));
  const pdf = (x) => riskNeutralDensityK(slice, x);
  const at = (u) => Math.log(riskNeutralQuantile(slice, u) / F);
  const mo = rndMoments(slice), sd = Math.sqrt(mo.varianceLog);
  if (!fin(sd) || !(sd > 0) || !(Math.abs(mo.mass - 1) <= VIEW.MASS_TOL)) return { ok: false, why: VIEW_WHY.mass };
  const [q10, m, q90] = VIEW.LEVELS.map(at), [low, high] = VIEW.MIDDLE.map(at), half = (high - low) / 2;
  const law = { ok: true, slice, F, D: slice.D, T: slice.T, lo, hi, sd, half, bend: VIEW.BEND * half, m, q10, q90, left: cdf(lo), right: 1 - cdf(hi), cdf, pdf, at };
  const grid = nodesOf(law, Array.from({ length: VIEW.CELLS + 1 }, (_, i) => lo + (hi - lo) * i / VIEW.CELLS));
  law.nodes = Object.freeze({ z: grid.x.map((x) => x - m), q: grid.q });
  law.level = meanLog(law, 1, 1);
  return Object.freeze(law);
}

export const marketView = (law) => ({ c: law.m, sL: 1, sR: 1 });

function meanLog(law, sL, sR) {
  const { z, q } = law.nodes;
  let t = 0;
  for (let i = 0; i < z.length; i++) t += q[i] * Math.exp(warp(z[i], sL, sR, law.bend));
  return Math.log(t);
}

export const driftOf = (law, v) => v.c - law.m + meanLog(law, v.sL, v.sR) - law.level;

export const moveOf = (law, v) => Math.expm1(driftOf(law, v));

export function levelView(law, sL, sR, drift = 0) {
  const v = holdView(law, { c: law.m, sL, sR });
  return holdView(law, { ...v, c: law.m + drift - meanLog(law, v.sL, v.sR) + law.level });
}

export const widenView = (law, v, k) => levelView(law, v.sL * k, v.sR * k, driftOf(law, v));

export const carryView = (from, to, v) => levelView(to, v.sL, v.sR, driftOf(from, v) * to.half / from.half);

export function pricesOf(law, v) {
  return [law.q10, law.m, law.q90].map((q) => law.F * Math.exp(v.c + warp(q - law.m, v.sL, v.sR, law.bend)));
}

export function holdView(law, v) {
  return { c: clamp(v.c, law.lo, law.hi), sL: clamp(v.sL, VIEW.SLOPE_LO, VIEW.SLOPE_HI), sR: clamp(v.sR, VIEW.SLOPE_LO, VIEW.SLOPE_HI) };
}

function handleRows(law) {
  return [law.q10, law.q90].map((q) => {
    const z = q - law.m, u = Math.sqrt(z * z + law.bend * law.bend) - law.bend;
    return [(z - u) / 2, (z + u) / 2];
  });
}

export function solveSlopes(law, y, weights = [1, 1]) {
  const M = handleRows(law), lo = VIEW.SLOPE_LO, hi = VIEW.SLOPE_HI;
  const det = M[0][0] * M[1][1] - M[1][0] * M[0][1];
  const s = [(y[0] * M[1][1] - y[1] * M[0][1]) / det, (M[0][0] * y[1] - M[1][0] * y[0]) / det];
  if (s[0] >= lo && s[0] <= hi && s[1] >= lo && s[1] <= hi) return s;
  let best = null, least = Infinity;
  for (const fixed of [0, 1]) for (const edge of [lo, hi]) {
    const free = 1 - fixed;
    let num = 0, den = 0;
    for (let i = 0; i < 2; i++) { num += weights[i] * M[i][free] * (y[i] - M[i][fixed] * edge); den += weights[i] * M[i][free] * M[i][free]; }
    const other = clamp(num / den, lo, hi), at = fixed ? [other, edge] : [edge, other];
    let err = 0;
    for (let i = 0; i < 2; i++) err += weights[i] * (M[i][0] * at[0] + M[i][1] * at[1] - y[i]) ** 2;
    if (err < least) { least = err; best = at; }
  }
  return best;
}

export function solveView(law, prices, hold = 0) {
  const x = Array.isArray(prices) ? prices.map((p) => (fin(p) && p > 0 ? Math.log(p / law.F) : NaN)) : [];
  if (x.length !== 3 || !x.every(fin) || !(x[0] < x[1]) || !(x[1] < x[2])) return null;
  const [sL, sR] = solveSlopes(law, [x[0] - x[1], x[2] - x[1]], hold < 0 ? [VIEW.HOLD, 1] : hold > 0 ? [1, VIEW.HOLD] : [1, 1]);
  return { c: clamp(x[1], law.lo, law.hi), sL, sR };
}

export function viewCdf(law, v, x) {
  return law.cdf(law.m + unwarp(x - v.c, v.sL, v.sR, law.bend));
}

export function viewPdf(law, v, x) {
  const z = unwarp(x - v.c, v.sL, v.sR, law.bend);
  return law.pdf(law.m + z) / warpSlope(z, v.sL, v.sR, law.bend);
}

export function presetView(law, id, extra = {}) {
  if (id === "market") return marketView(law);
  if (id === "higher") return levelView(law, 1, 1, PRESET.SHIFT * law.half);
  if (id === "lower") return levelView(law, 1, 1, -PRESET.SHIFT * law.half);
  if (id === "quiet") return levelView(law, PRESET.QUIET, PRESET.QUIET);
  if (id === "wild") return levelView(law, PRESET.WILD, PRESET.WILD);
  if (id === "report") {
    const j = extra.jump;
    if (!fin(j) || !(j > 0) || !(j < law.sd)) return null;
    const s = Math.sqrt(1 + (PRESET.REPORT * PRESET.REPORT - 1) * (j * j) / (law.sd * law.sd));
    return levelView(law, s, s);
  }
  if (id === "site") return Array.isArray(extra.prices) ? solveView(law, extra.prices) : null;
  return null;
}

export function lawPrices(binned) {
  if (!binned) return null;
  const out = VIEW.LEVELS.map((u) => lawQuantile(binned, u));
  return out.every((p) => fin(p) && p > 0) && out[0] < out[1] && out[1] < out[2] ? out : null;
}

export function quoteStrikes(law, rows, max = VIEW.STRIKES) {
  const by = new Map();
  for (const r of rows || []) {
    if (!r || !(r.K > 0) || (r.type !== "C" && r.type !== "P") || !fin(r.bid) || !fin(r.ask) || !(r.bid >= 0) || !(r.ask > 0) || !(r.ask >= r.bid)) continue;
    const x = Math.log(r.K / law.F);
    if (x < law.lo - 1e-9 || x > law.hi + 1e-9) continue;
    if (!by.has(r.K)) by.set(r.K, { K: r.K, z: (x - law.m) / law.half, C: null, P: null });
    by.get(r.K)[r.type] = { bid: r.bid, ask: r.ask, sym: r.sym || null };
  }
  const out = [...by.values()].filter((s) => (s.K >= law.F ? s.C : s.P)).sort((a, b) => a.K - b.K);
  while (out.length > max) {
    let at = -1, least = Infinity;
    for (let i = 1; i + 1 < out.length; i++) {
      const v = (out[i + 1].z - out[i - 1].z) * (0.05 + normPdf(out[i].z));
      if (v < least) { least = v; at = i; }
    }
    out.splice(at, 1);
  }
  return out;
}

function nodesOf(law, xs) {
  const X = [], W = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], b = xs[i + 1], n = clamp(Math.ceil(4 + 3 * (b - a) / law.bend), 4, 16), g = gaussLegendre(n);
    for (let r = 0; r < n; r++) { X.push((a + b) / 2 + (b - a) / 2 * g.x[r]); W.push((b - a) / 2 * g.w[r]); }
  }
  const inside = X.length;
  const tail = (from, dir, mass) => {
    const end = law.at(dir > 0 ? 1 - VIEW.TAIL_U : VIEW.TAIL_U), span = Math.max(0.01 * law.sd, (end - from) * dir), g = gaussLegendre(VIEW.TAIL_NODES);
    const at = [], w = [];
    let sum = 0;
    for (let q = 0; q < VIEW.TAIL_PANELS; q++) {
      const u0 = Math.pow(q / VIEW.TAIL_PANELS, 1.5), u1 = Math.pow((q + 1) / VIEW.TAIL_PANELS, 1.5);
      for (let r = 0; r < VIEW.TAIL_NODES; r++) {
        const x = from + dir * span * ((u0 + u1) / 2 + (u1 - u0) / 2 * g.x[r]), v = (u1 - u0) / 2 * g.w[r] * Math.max(0, law.pdf(x));
        at.push(x); w.push(v); sum += v;
      }
    }
    for (let i = 0; i < at.length; i++) { X.push(at[i]); W.push(w[i] * mass / sum); }
  };
  tail(law.lo, -1, law.left);
  const split = X.length;
  tail(law.hi, 1, law.right);
  const x = Float64Array.from(X), w = Float64Array.from(W);
  return { x, w, S: x.map((v) => law.F * Math.exp(v)), q: x.map((v, i) => (i < inside ? law.pdf(v) * w[i] : w[i])), inside, split, n: x.length };
}

export function growthGrid(law, strikes = []) {
  const xs = [law.lo];
  for (const K of strikes) { const x = Math.log(K / law.F); if (x > xs[xs.length - 1] + 1e-9 && x < law.hi - 1e-9) xs.push(x); }
  xs.push(law.hi);
  return nodesOf(law, xs);
}

export function weigh(law, grid, v, out = new Float64Array(grid.n)) {
  let kl = 0, mass = 0;
  for (let i = 0; i < grid.inside; i++) {
    const p = viewPdf(law, v, grid.x[i]) * grid.w[i];
    out[i] = p;
    if (p > 0) { mass += p; kl += p * Math.log(p / grid.q[i]); }
  }
  const left = viewCdf(law, v, law.lo), right = 1 - viewCdf(law, v, law.hi);
  const rl = left / law.left, rr = right / law.right;
  for (let i = grid.inside; i < grid.split; i++) out[i] = grid.w[i] * rl;
  for (let i = grid.split; i < grid.n; i++) out[i] = grid.w[i] * rr;
  if (left > 0) kl += left * Math.log(rl);
  if (right > 0) kl += right * Math.log(rr);
  return { p: out, kl: Math.max(0, kl), left, right, mass: mass + left + right };
}

export function ratioAt(law, v, x) {
  if (x <= law.lo) return viewCdf(law, v, law.lo) / law.left;
  if (x >= law.hi) return (1 - viewCdf(law, v, law.hi)) / law.right;
  const q = law.pdf(x);
  return q > 0 ? viewPdf(law, v, x) / q : 1;
}

export function growthAt(R, p, n, u) {
  let g = 0;
  for (let i = 0; i < n; i++) g += p[i] * Math.log(1 + u * R[i]);
  return g;
}

export function bestShare(R, p, n = R.length, cap = VIEW.SHARE_MAX) {
  let mu = 0;
  for (let i = 0; i < n; i++) mu += p[i] * R[i];
  if (!(mu > 0)) return { share: 0, growth: 0 };
  if (cap < VIEW.SHARE_MAX) {
    let d = 0;
    for (let i = 0; i < n; i++) d += p[i] * R[i] / (1 + cap * R[i]);
    if (d >= 0) return { share: cap, growth: growthAt(R, p, n, cap) };
  }
  let lo = 0, hi = cap, u = Math.min(0.2, cap / 2);
  for (let it = 0; it < 60; it++) {
    let d = 0, h = 0;
    for (let i = 0; i < n; i++) { const t = R[i] / (1 + u * R[i]), pt = p[i] * t; d += pt; h -= pt * t; }
    if (d > 0) lo = u; else hi = u;
    let next = u - d / h;
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    const step = Math.abs(next - u);
    u = next;
    if (step < 1e-10) break;
  }
  return { share: u, growth: growthAt(R, p, n, u) };
}
