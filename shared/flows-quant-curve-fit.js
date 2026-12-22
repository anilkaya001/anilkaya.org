import { solveQp, rowStore } from "./flows-quant-qp.js";
import { CURVE_FORM, codeOf, knotIndex, knotZ } from "./flows-quant-curve.js";
import { curveSpline, fitStatsOf, gatheralG, sliceAt, sliceTotalVariance, twoSidedOf } from "./flows-quant-smile.js";

export const CURVE_LINES = Object.freeze({
  MIN_QUOTES: 6,
  CORE: 4,
  PAD: 0.5,
  PULL: 1,
  BREACH: 20,
  SHRINK: 0.02,
  HOLD: 1000,
  DENSITY_FIRST: 10,
  RATIO_BEND: 30,
  DENSITY_BEND: 10,
  WING_DRIFT: 10,
  WIDTH_FLOOR: 1e-4,
  LOW: 0.25,
  LEE: 1.98,
  OUTWARD: 5e-3,
  STEEP: 100,
  G_AIM: 0.01,
  G_OK: 0.003,
  PER_KNOT: 3,
  REACH: Object.freeze([1.15, 1.4, 2, 3]),
  ROUNDS: 8,
  SETTLED: 1e-3,
  NEARLY: 3e-2,
  FOLDS: 5,
  FAR: 3,
  DENSITY_POINTS: 2000,
  DENSITY_REACH: 1.5,
  SLICE_REACH: 8,
  CAL_POINTS: 800,
  CAL_MARGIN: 5e-4,
  CAL_SLOPE: 4e-3,
  CAL_SCALE: 0.01,
  CAL_GAP: 2.5,
  CAL_WING: 12,
  CAL_FIRMER: 4,
  CAL_FIRMEST: 16,
  SWEEPS: 3,
  UNQUOTED: 1e-3,
  FADE: 2,
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);
export const isTwoSided = (p) => fin(p.ivBid) && p.ivBid > 0 && fin(p.ivAsk) && p.ivAsk >= p.ivBid;

function basisOn(z) {
  const n = z.length, t = new Float64Array(n + 6);
  t.set(z, 3);
  for (let k = 1; k <= 3; k++) { t[3 - k] = z[0] - k * (z[1] - z[0]); t[n + 2 + k] = z[n - 1] + k * (z[n - 1] - z[n - 2]); }
  const raw = (j, x, V, D, E) => {
    const i = j + 3, a0 = t[i + 1] - t[i], a1 = t[i + 1] - t[i - 1], b1 = t[i + 2] - t[i];
    const T0 = t[i + 1] - t[i - 2], T1 = t[i + 2] - t[i - 1], T2 = t[i + 3] - t[i];
    const q0 = (t[i + 1] - x) / a0, q1 = (x - t[i]) / a0;
    const p0 = (t[i + 1] - x) / a1 * q0, p1 = (x - t[i - 1]) / a1 * q0 + (t[i + 2] - x) / b1 * q1, p2 = (x - t[i]) / b1 * q1;
    V[0] = (t[i + 1] - x) / T0 * p0;
    V[1] = (x - t[i - 2]) / T0 * p0 + (t[i + 2] - x) / T1 * p1;
    V[2] = (x - t[i - 1]) / T1 * p1 + (t[i + 3] - x) / T2 * p2;
    V[3] = (x - t[i]) / T2 * p2;
    D[0] = -3 * p0 / T0; D[1] = 3 * (p0 / T0 - p1 / T1); D[2] = 3 * (p1 / T1 - p2 / T2); D[3] = 3 * p2 / T2;
    const d0 = -2 * q0 / a1, d1 = 2 * (q0 / a1 - q1 / b1), d2 = 2 * q1 / b1;
    E[0] = -3 * d0 / T0; E[1] = 3 * (d0 / T0 - d1 / T1); E[2] = 3 * (d1 / T1 - d2 / T2); E[3] = 3 * d2 / T2;
  };
  const V = new Float64Array(4), D = new Float64Array(4), E = new Float64Array(4);
  raw(0, z[0], V, D, E);
  const l1 = -E[1] / E[0], l2 = -E[2] / E[0];
  raw(n - 2, z[n - 1], V, D, E);
  const r1 = -E[2] / E[3], r2 = -E[1] / E[3];
  const natural = (j, F, out, o) => {
    let a = F[0], b = F[1], c = F[2], d = F[3];
    if (j === 0) { a = F[1] + l1 * F[0]; b = F[2] + l2 * F[0]; c = F[3]; d = 0; }
    if (j === n - 2) { c += r1 * d; b += r2 * d; d = 0; }
    out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = d;
  };
  return (xs) => {
    const m = xs.length, table = { n, m, x: Float64Array.from(xs), at: new Int32Array(m), w: new Float64Array(4 * m), p: new Float64Array(4 * m), q: new Float64Array(4 * m) };
    for (let r = 0; r < m; r++) {
      const x = Math.min(z[n - 1], Math.max(z[0], xs[r])), over = xs[r] - x;
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (z[mid] <= x) lo = mid; else hi = mid; }
      raw(lo, x, V, D, E);
      table.at[r] = Math.max(0, lo - 1);
      natural(lo, V, table.w, 4 * r);
      natural(lo, D, table.p, 4 * r);
      natural(lo, E, table.q, 4 * r);
      if (over !== 0) for (let e = 4 * r; e < 4 * r + 4; e++) { table.w[e] += over * table.p[e]; table.q[e] = 0; }
    }
    return table;
  };
}

const LADDERS = new Map();

export function ladderFor(j0, n) {
  const key = j0 + ":" + n;
  if (!LADDERS.has(key)) {
    const z = Float64Array.from({ length: n }, (_, i) => knotZ(j0 + i)), rows = basisOn(z), xs = [];
    for (let i = 0; i < n - 1; i++) for (let q = 0; q < CURVE_LINES.PER_KNOT; q++) xs.push(z[i] + (z[i + 1] - z[i]) * q / CURVE_LINES.PER_KNOT);
    xs.push(z[n - 1]);
    for (const m of CURVE_LINES.REACH) xs.push(z[0] * m, z[n - 1] * m);
    LADDERS.set(key, { j0, n, z, rows, knots: rows(z), checks: rows(xs) });
  }
  return LADDERS.get(key);
}

export function ladderRange(zLo, zHi) {
  const L = CURVE_LINES;
  let j0 = Math.floor(knotIndex(Math.min(zLo - L.PAD, -L.CORE)) + 0.25), j1 = Math.ceil(knotIndex(Math.max(zHi + L.PAD, L.CORE)) - 0.25);
  while (j1 - j0 + 1 > CURVE_FORM.MAX_KNOTS) { if (-j0 > j1) j0++; else j1--; }
  return { j0, n: j1 - j0 + 1 };
}

const evalRow = (table, field, r, y) => {
  const F = table[field], s = table.at[r];
  let v = 0;
  for (let e = 0; e < 4 && s + e < table.n; e++) v += F[4 * r + e] * y[s + e];
  return v;
};

function coefficients(ladder, values) {
  const { n, knots } = ladder, lo = new Float64Array(n), mid = new Float64Array(n), up = new Float64Array(n), y = Float64Array.from(values);
  for (let i = 0; i < n; i++) for (let e = 0; e < 4; e++) {
    const j = knots.at[i] + e, v = knots.w[4 * i + e];
    if (j === i - 1) lo[i] = v; else if (j === i) mid[i] = v; else if (j === i + 1 && j < n) up[i] = v;
  }
  for (let i = 1; i < n; i++) { const m = lo[i] / mid[i - 1]; mid[i] -= m * up[i - 1]; y[i] -= m * y[i - 1]; }
  for (let i = n - 1; i >= 0; i--) y[i] = (y[i] - (i < n - 1 ? up[i] * y[i + 1] : 0)) / mid[i];
  return y;
}

const BAND = 7;
const IX = new Int32Array(16), VX = new Float64Array(16);

function normalEquations(n) {
  const w = BAND + 1, H = new Float64Array(n * w), g = new Float64Array(n), row = new Float64Array(n);
  let lo = n, hi = -1;
  return {
    H, g,
    blend(table, field, r, c) {
      const F = table[field], s = table.at[r];
      for (let e = 0; e < 4 && s + e < n; e++) row[s + e] += c * F[4 * r + e];
      if (s < lo) lo = s;
      if (s + 3 > hi) hi = Math.min(n - 1, s + 3);
    },
    square(weight, target) {
      for (let i = lo; i <= hi; i++) {
        const v = row[i];
        if (v !== 0) {
          g[i] += weight * v * target;
          for (let j = Math.max(lo, i - BAND); j <= i; j++) H[i * w + BAND + j - i] += weight * v * row[j];
        }
      }
      for (let i = lo; i <= hi; i++) row[i] = 0;
      lo = n; hi = -1;
    },
  };
}

function addRow(rows, table, field, r, scale, bound, price) {
  const F = table[field], s = table.at[r];
  let count = 0;
  for (let e = 0; e < 4 && s + e < table.n; e++) if (F[4 * r + e] !== 0) { IX[count] = s + e; VX[count++] = scale * F[4 * r + e]; }
  rows.add(IX, VX, count, scale * bound, price);
}

export function densityOn(z, w, p, q, sd) {
  const a = 1 - z * p / (2 * w);
  return a * a - p * p / (4 * w) - sd * sd * p * p / 16 + q / 2;
}

function linearDensity(table, r, y, sd, out) {
  const z = table.x[r], w = Math.max(evalRow(table, "w", r, y), 0.05), p = evalRow(table, "p", r, y), q = evalRow(table, "q", r, y);
  const a = 1 - z * p / (2 * w), g = densityOn(z, w, p, q, sd);
  out.w = a * z * p / (w * w) + p * p / (4 * w * w);
  out.p = -a * z / w - p / (2 * w) - sd * sd * p / 8;
  out.rest = g - out.w * w - out.p * p - 0.5 * q;
  return g;
}

function readQuotes(points, T, variance) {
  const out = [];
  for (const p of points) {
    if (!isTwoSided(p) || !fin(p.iv)) continue;
    const lo = p.ivBid * p.ivBid * T / variance, hi = p.ivAsk * p.ivAsk * T / variance;
    out.push({ k: p.k, lo, hi, mid: p.iv * p.iv * T / variance, half: Math.max((hi - lo) / 2, CURVE_LINES.WIDTH_FLOOR) });
  }
  return out;
}

const second = (i) => [[i - 1, 1], [i, -2], [i + 1, 1]];

const MIN_ALONE = 3;

function pullToQuotes(job, quotes, wing) {
  const L = CURVE_LINES, { fixed, rows, base, w0 } = job, at = job.ladder.rows(quotes.map((q) => q.k / job.sd));
  if (!quotes.length) for (let i = 0; i < job.ladder.n; i++) { fixed.blend(job.ladder.knots, "w", i, 1 / job.prior[i]); fixed.square(L.PULL, 1); }
  quotes.forEach((q, i) => {
    const scale = 1 / q.half, own = wing ? sliceTotalVariance(base, q.k) / w0 : q.mid;
    fixed.blend(at, "w", i, scale);
    fixed.square(L.PULL, own * scale);
    addRow(rows, at, "w", i, scale, Math.min(own, q.lo + L.SHRINK * q.half), L.BREACH);
    addRow(rows, at, "w", i, -scale, Math.max(own, q.hi - L.SHRINK * q.half), L.BREACH);
  });
}

function keepSmooth(job, zLo, zHi) {
  const L = CURVE_LINES, { fixed, prior } = job, { n, z, knots } = job.ladder;
  for (let i = 1; i < n - 1; i++) {
    for (const [j, c] of second(i)) fixed.blend(knots, "w", j, c / prior[j]);
    fixed.square(L.RATIO_BEND, 0);
  }
  for (let i = 0; i < n - 1; i++) {
    if (z[i + 1] >= zLo && z[i] <= zHi) continue;
    fixed.blend(knots, "w", i, -1 / prior[i]);
    fixed.blend(knots, "w", i + 1, 1 / prior[i + 1]);
    fixed.square(L.WING_DRIFT, 0);
  }
}

function holdShape(job) {
  const L = CURVE_LINES, { rows, prior, sd } = job, { n, knots } = job.ladder;
  addRow(rows, knots, "p", 0, L.STEEP, -L.LEE / sd, L.HOLD);
  addRow(rows, knots, "p", 0, -L.STEEP, -L.OUTWARD, L.HOLD);
  addRow(rows, knots, "p", n - 1, -L.STEEP, L.LEE / sd, L.HOLD);
  addRow(rows, knots, "p", n - 1, L.STEEP, L.OUTWARD, L.HOLD);
  for (let i = 0; i < n; i++) addRow(rows, knots, "w", i, 1 / prior[i], L.LOW * prior[i], L.HOLD);
}

function stayBetween(job, floor, cap, firm) {
  if (!floor && !cap) return;
  const L = CURVE_LINES, { rows, sd, w0 } = job, { n, z, knots, checks } = job.ladder;
  const between = (table, field, r, lo, hi, scale, margin) => {
    const room = fin(lo) && fin(hi) ? Math.min(margin, Math.max(0, hi - lo) / 4) : margin;
    if (fin(lo)) addRow(rows, table, field, r, 1 / scale, lo + room, L.HOLD);
    if (fin(hi)) addRow(rows, table, field, r, -1 / scale, hi - room, L.HOLD);
  };
  const edge = (bound, side, sign) => (bound && fin(bound[side]) ? sign * bound[side] / sd : null);
  const reach = Math.max(floor ? floor.reach : 0, cap ? cap.reach : 0) / sd, xs = Array.from(checks.x).filter((x) => x >= z[0] && x <= z[n - 1]);
  for (let q = 1; q <= L.CAL_WING; q++) for (const end of [z[0], z[n - 1]]) if (reach > Math.abs(end)) xs.push(end + Math.sign(end) * (reach - Math.abs(end)) * q / L.CAL_WING);
  const beside = job.ladder.rows(xs);
  for (let r = 0; r < beside.m; r++) {
    const k = beside.x[r] * sd, lo = floor ? floor.at(k) : null, hi = cap ? cap.at(k) : null, own = fin(lo) ? lo : hi;
    if (own > 0) between(beside, "w", r, fin(lo) ? lo / w0 : null, fin(hi) ? hi / w0 : null, L.CAL_SCALE * own / w0, firm * L.CAL_MARGIN * own / w0);
  }
  between(knots, "p", n - 1, edge(floor, "right", 1), edge(cap, "right", 1), 1, firm * L.CAL_SLOPE);
  between(knots, "p", 0, edge(cap, "left", -1), edge(floor, "left", -1), 1, firm * L.CAL_SLOPE);
}

function smoothDensity(job, y, target) {
  const { n, knots } = job.ladder, eq = normalEquations(n), bend = [], lin = { w: 0, p: 0, rest: 0 };
  eq.H.set(job.fixed.H);
  eq.g.set(job.fixed.g);
  for (let i = 0; i < n; i++) { linearDensity(knots, i, y, job.sd, lin); bend.push({ ...lin }); }
  for (let i = 1; i < n - 1; i++) {
    let rest = 0;
    for (const [j, c] of second(i)) {
      eq.blend(knots, "w", j, c * bend[j].w);
      eq.blend(knots, "p", j, c * bend[j].p);
      eq.blend(knots, "q", j, c * 0.5);
      rest += c * (bend[j].rest - target[j]);
    }
    eq.square(CURVE_LINES.DENSITY_BEND, -rest);
  }
  return eq;
}

function keepPositive(job, y) {
  const { n, checks } = job.ladder, lin = { w: 0, p: 0, rest: 0 };
  for (let r = 0; r < checks.m; r++) {
    linearDensity(checks, r, y, job.sd, lin);
    const s = checks.at[r];
    let count = 0;
    for (let e = 0; e < 4 && s + e < n; e++) { IX[count] = s + e; VX[count++] = lin.w * checks.w[4 * r + e] + lin.p * checks.p[4 * r + e] + 0.5 * checks.q[4 * r + e]; }
    job.rows.add(IX, VX, count, CURVE_LINES.G_AIM - lin.rest, CURVE_LINES.DENSITY_FIRST * CURVE_LINES.HOLD);
  }
}

const densityAt = (table, r, y, sd) => {
  const w = evalRow(table, "w", r, y);
  return w > 0 ? densityOn(table.x[r], w, evalRow(table, "p", r, y), evalRow(table, "q", r, y), sd) : -1;
};

export function fitCurve({ points, T, base, floor = null, cap = null, firm = 1, wing = false, shape = null }) {
  const L = CURVE_LINES, fail = (why) => ({ ok: false, why, knots: null, rounds: 0 });
  const w0 = base ? sliceTotalVariance(base, 0) : null;
  if (!(w0 > 0) || !(T > 0)) return fail("slice");
  const sd = Math.sqrt(w0), quotes = readQuotes(points || [], T, w0);
  if (quotes.length < (shape ? 0 : MIN_ALONE)) return fail("few");
  const zq = quotes.length ? quotes.map((q) => q.k / sd) : [0], zLo = Math.min(...zq), zHi = Math.max(...zq);
  const { j0, n } = ladderRange(zLo, zHi), ladder = ladderFor(j0, n), { z, knots, checks } = ladder;
  const own = Float64Array.from(z, (x) => sliceTotalVariance(base, x * sd) / w0), prior = shape ? Float64Array.from(z, (x) => shape(x * sd) / w0) : own;
  if (![own, prior].every((list) => list.every((v) => fin(v) && v > 0))) return fail("slice");
  const job = { ladder, base, sd, w0, prior, fixed: normalEquations(n), rows: rowStore(2 * quotes.length + 3 * checks.m + n + 8, 4) };
  pullToQuotes(job, quotes, wing);
  keepSmooth(job, zLo, zHi);
  holdShape(job);
  stayBetween(job, floor, cap, firm);
  const lasting = job.rows.rows.m, start = coefficients(ladder, prior), target = Float64Array.from(z, (_, i) => densityAt(knots, i, start, sd));
  let y = start, round = 0;
  while (round < L.ROUNDS) {
    const eq = smoothDensity(job, y, target);
    job.rows.cut(lasting);
    keepPositive(job, y);
    const sol = solveQp({ n, p: BAND, H: eq.H, g: eq.g, rows: job.rows.rows, start: y });
    if (!sol.ok) return { ...fail("solver"), detail: sol.why, rounds: round };
    let move = 0, lowest = Infinity;
    for (let i = 0; i < n; i++) move = Math.max(move, Math.abs(sol.y[i] - y[i]) / prior[i]);
    y = sol.y;
    round++;
    for (let r = 0; r < checks.m; r++) lowest = Math.min(lowest, densityAt(checks, r, y, sd));
    if (lowest >= L.G_OK && move < (round > 1 ? L.NEARLY : L.SETTLED)) break;
  }
  const ratios = Float64Array.from(z, (_, i) => evalRow(knots, "w", i, y) / own[i]);
  return ratios.every(fin) ? { ok: true, why: null, knots: codeOf(j0, ratios), rounds: round } : fail("solver");
}

export function curveSlice(base, points, knots, bent = false) {
  const slice = { ...base, method: "curve", base: base.method, knots, ...(bent ? { bent } : {}) };
  if (!curveSpline(slice)) return null;
  const st = fitStatsOf((k) => sliceTotalVariance(slice, k), points, base.T), minG = lowestDensity(slice);
  return { ...slice, why: (bent && base.why) || null, fitInSpread: st.fitInSpread, ...twoSidedOf(st), rmseIvPts: st.rmseIv === null ? null : st.rmseIv * 100, checks: { ok: minG >= 0, butterfly: { ok: minG >= 0, minG }, calendar: null } };
}

export function quoteScore(slice, points) {
  const L = CURVE_LINES;
  let n = 0, inside = 0, sum = 0, near = 0;
  for (const p of points) {
    if (!isTwoSided(p)) continue;
    const w = sliceTotalVariance(slice, p.k), iv = w > 0 ? Math.sqrt(w / slice.T) : 0, miss = Math.abs(iv - p.iv);
    const most = L.FAR * Math.max((p.ivAsk - p.ivBid) / 2, L.WIDTH_FLOOR);
    n++;
    if (iv >= p.ivBid - 1e-12 && iv <= p.ivAsk + 1e-12) inside++;
    sum += miss * miss;
    near += Math.min(miss, most) ** 2;
  }
  return { n, inside, share: n ? inside / n : null, rmse: n ? Math.sqrt(sum / n) : null, near: n ? Math.sqrt(near / n) : null };
}

export function leftOutScore(points, sliceWithout) {
  const F = CURVE_LINES.FOLDS;
  let n = 0, inside = 0, sum = 0, near = 0;
  for (let f = 0; f < F; f++) {
    const slice = sliceWithout(f, F);
    if (!slice) return null;
    const s = quoteScore(slice, points.filter((_, i) => i % F === f));
    if (!s.n) continue;
    n += s.n; inside += s.inside; sum += s.rmse * s.rmse * s.n; near += s.near * s.near * s.n;
  }
  return n ? { n, inside, share: inside / n, rmse: Math.sqrt(sum / n), near: Math.sqrt(near / n) } : null;
}

export function heldOutScore({ points, T, base, floor = null, cap = null, firm = 1 }) {
  return leftOutScore(points, (f, F) => {
    const fit = fitCurve({ points: points.filter((_, i) => i % F !== f), T, base, floor, cap, firm });
    const slice = fit.ok ? { ...base, method: "curve", base: base.method, knots: fit.knots } : null;
    return slice && curveSpline(slice) ? slice : null;
  });
}

const AT = new Float64Array(3);

function lowestOver(slice, lo, hi, points) {
  let worst = Infinity;
  for (let i = 0; i <= points; i++) {
    const k = lo + (hi - lo) * i / points, v = sliceAt(slice, k, AT);
    worst = Math.min(worst, v[0] > 0 ? gatheralG(k, v[0], v[1], v[2]) : -1);
  }
  return worst;
}

export function lowestDensity(slice, points = CURVE_LINES.DENSITY_POINTS) {
  const sp = curveSpline(slice), L = CURVE_LINES;
  if (!sp) return -Infinity;
  const outward = Math.max(Math.abs(sp.left), Math.abs(sp.right)) <= 2 && sp.left <= 0 && sp.right >= 0;
  return Math.min(outward ? Infinity : -1, lowestOver(slice, sp.x[0] * L.DENSITY_REACH, sp.x[sp.n - 1] * L.DENSITY_REACH, points));
}

export function hasDensity(slice, points = CURVE_LINES.DENSITY_POINTS) {
  if (slice.method === "mixture") return true;
  const reach = CURVE_LINES.SLICE_REACH * Math.sqrt(sliceTotalVariance(slice, 0));
  return lowestOver(slice, -reach, reach, points) >= 0;
}
