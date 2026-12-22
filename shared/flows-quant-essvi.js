import { atmTotalVariance, calendarCheck, fitStats, fitSviRepaired, pava, pointsToArrays, quoteSpacing, sliceChecks, SMILE_LINES, sviButterflyCheck, sviW, sviWingCheck, twoSidedOf } from "./flows-quant-smile.js";
import { SMILE_GATE, smileGate } from "./flows-gate.js";

export const ESSVI_LINES = Object.freeze({
  RHO_MAX: 0.999,
  PSI_FLOOR: 1e-8,
  MARGIN: 1e-6,
  DENSITY_GRID: 240,
  DENSITY_SPAN: 14,
  MIN_QUOTES: 3,
  PSI_SCAN: 48,
  ATM_TOL: 1e-3,
  RHO_GRID: 41,
  BRENT_TOL: 1e-10,
  BRENT_IT: 100,
  BISECT_IT: 48,
  GAP_GRID: 64,
  GAP_TOL: 1e-13,
  CHECK_POINTS: 601,
  CHECK_PAD: 0.5,
  WIDE_SD: 8,
  PENALTY: 1e300,
  REFINE_STEPS: 10,
  REFINE_PASSES: 3,
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const GOLD = 0.3819660112501051;

export function essviW(q, k) {
  const u = q.psi * k;
  return 0.5 * (q.theta + q.rho * u + Math.sqrt((u + q.rho * q.theta) * (u + q.rho * q.theta) + q.theta * q.theta * (1 - q.rho * q.rho)));
}

export function essviToSvi(q) {
  const s = Math.sqrt(1 - q.rho * q.rho);
  return { a: q.theta * (1 - q.rho * q.rho) / 2, b: q.psi / 2, rho: q.rho, m: -q.rho * q.theta / q.psi, sigma: s * q.theta / q.psi };
}

export function densityTerms(rho, x) {
  const R = Math.sqrt((x + rho) * (x + rho) + 1 - rho * rho);
  const f = 1 + rho * x + R, f1 = rho + (x + rho) / R, f2 = (1 - rho * rho) / (R * R * R);
  const h = 1 - x * f1 / (2 * f);
  return { A: h * h, B: f2 / 4 - f1 * f1 / (8 * f), C: f1 * f1 / 64 };
}

export function psiMax(theta, rho) {
  const lee = 4 / (1 + Math.abs(rho));
  const ratio = (u) => { const t = densityTerms(rho, Math.sinh(u)), D = t.C - t.B / theta; return D > 0 ? t.A / D : ESSVI_LINES.PENALTY; };
  const n = ESSVI_LINES.DENSITY_GRID, span = ESSVI_LINES.DENSITY_SPAN;
  const us = new Float64Array(n + 1), vs = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) { us[i] = -span + 2 * span * i / n; vs[i] = ratio(us[i]); }
  let best = Infinity;
  for (let i = 0; i <= n; i++) {
    best = Math.min(best, vs[i]);
    const left = i === 0 ? Infinity : vs[i - 1], right = i === n ? Infinity : vs[i + 1];
    if (vs[i] <= left && vs[i] <= right && vs[i] < ESSVI_LINES.PENALTY) best = Math.min(best, brentMin(ratio, us[Math.max(0, i - 1)], us[Math.min(n, i + 1)], 1e-12, 80).f);
  }
  return Math.min(lee, Math.sqrt(best)) * (1 - ESSVI_LINES.MARGIN);
}

export function psiMin(prev, rho) {
  if (!prev) return ESSVI_LINES.PSI_FLOOR;
  return Math.max(prev.psi * (1 - prev.rho) / (1 - rho), prev.psi * (1 + prev.rho) / (1 + rho), ESSVI_LINES.PSI_FLOOR) * (1 + ESSVI_LINES.MARGIN);
}

export function support(q, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const x = q.psi * c + q.rho * q.theta * s;
  return q.theta * s + q.rho * q.psi * c + Math.sqrt(x * x + q.theta * q.theta * (1 - q.rho * q.rho) * s * s);
}

export function brentMin(f, a, b, tol = ESSVI_LINES.BRENT_TOL, maxIt = ESSVI_LINES.BRENT_IT) {
  let x = a + GOLD * (b - a), w = x, v = x, fx = f(x), fw = fx, fv = fx, d = 0, e = 0;
  for (let it = 0; it < maxIt; it++) {
    const m = 0.5 * (a + b), t1 = tol * Math.abs(x) + 1e-15, t2 = 2 * t1;
    if (Math.abs(x - m) <= t2 - 0.5 * (b - a)) break;
    let golden = true;
    if (Math.abs(e) > t1) {
      const r = (x - w) * (fx - fv);
      let q = (x - v) * (fx - fw);
      let p = (x - v) * q - (x - w) * r;
      q = 2 * (q - r);
      if (q > 0) p = -p; else q = -q;
      const eOld = e;
      e = d;
      if (Math.abs(p) < Math.abs(0.5 * q * eOld) && p > q * (a - x) && p < q * (b - x)) {
        d = p / q;
        const u = x + d;
        if (u - a < t2 || b - u < t2) d = x < m ? t1 : -t1;
        golden = false;
      }
    }
    if (golden) { e = (x < m ? b : a) - x; d = GOLD * e; }
    const u = x + (Math.abs(d) >= t1 ? d : d > 0 ? t1 : -t1);
    const fu = f(u);
    if (fu <= fx) {
      if (u < x) b = x; else a = x;
      v = w; fv = fw; w = x; fw = fx; x = u; fx = fu;
    } else {
      if (u < x) a = u; else b = u;
      if (fu <= fw || w === x) { v = w; fv = fw; w = u; fw = fu; } else if (fu <= fv || v === x || v === w) { v = u; fv = fu; }
    }
  }
  return { x, f: fx };
}

export function calendarGap(lower, upper) {
  const n = ESSVI_LINES.GAP_GRID, h = (a) => support(upper, a) - support(lower, a);
  const xs = new Float64Array(n + 1), ys = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) { xs[i] = Math.PI * i / n; ys[i] = h(xs[i]); }
  let best = { a: 0, gap: ys[0] };
  for (let i = 0; i <= n; i++) {
    if (ys[i] < best.gap) best = { a: xs[i], gap: ys[i] };
    const left = i === 0 ? Infinity : ys[i - 1], right = i === n ? Infinity : ys[i + 1];
    if (ys[i] <= left && ys[i] <= right) {
      const r = brentMin(h, xs[Math.max(0, i - 1)], xs[Math.min(n, i + 1)], 1e-12, 80);
      if (r.f < best.gap) best = { a: r.x, gap: r.f };
    }
  }
  return best;
}

function calendarOk(lower, upper) {
  return calendarGap(lower, upper).gap >= -ESSVI_LINES.GAP_TOL * Math.max(upper.theta, 1e-12);
}

function sse(theta, rho, psi, d) {
  let s = 0;
  const q = { theta, rho, psi };
  for (let i = 0; i < d.ks.length; i++) { const r = essviW(q, d.ks[i]) - d.ws[i]; s += d.W[i] * r * r; }
  return s;
}

export function bestPsi(theta, rho, prev, d) {
  const lo = psiMin(prev, rho), hi = psiMax(theta, rho);
  if (!(lo <= hi)) return null;
  const f = (psi) => sse(theta, rho, psi, d);
  let r = brentMin(f, lo, hi);
  if (!prev || calendarOk(prev, { theta, rho, psi: r.x })) return { psi: r.x, f: r.f };
  if (!calendarOk(prev, { theta, rho, psi: lo })) return null;
  let a = lo, b = r.x;
  for (let i = 0; i < ESSVI_LINES.BISECT_IT; i++) {
    const m = 0.5 * (a + b);
    if (calendarOk(prev, { theta, rho, psi: m })) a = m; else b = m;
  }
  r = brentMin(f, lo, a);
  if (calendarOk(prev, { theta, rho, psi: r.x })) return { psi: r.x, f: r.f };
  return { psi: a, f: f(a) };
}

export function calibrateSlice({ theta, prev, ks, ws, W }) {
  const d = { ks, ws, W };
  const R = ESSVI_LINES.RHO_MAX, n = ESSVI_LINES.RHO_GRID;
  const F = (rho) => { const b = bestPsi(theta, rho, prev, d); return b ? b.f : ESSVI_LINES.PENALTY; };
  const grid = [];
  for (let i = 0; i < n; i++) grid.push(-R + 2 * R * i / (n - 1));
  let best = null, bi = -1;
  grid.forEach((rho, i) => { const b = bestPsi(theta, rho, prev, d); if (b && (!best || b.f < best.f)) { best = { rho, ...b }; bi = i; } });
  if (prev) { const b = bestPsi(theta, prev.rho, prev, d); if (b && (!best || b.f < best.f)) { best = { rho: prev.rho, ...b }; bi = -1; } }
  if (!best) return null;
  if (bi >= 0) {
    const r = brentMin(F, grid[Math.max(0, bi - 1)], grid[Math.min(n - 1, bi + 1)]);
    if (r.f < best.f) { const b = bestPsi(theta, r.x, prev, d); if (b && b.f <= best.f) best = { rho: r.x, ...b }; }
  }
  return { theta, rho: best.rho, psi: best.psi, sse: best.f };
}

export function interpolateSlice(a, b, theta) {
  const lam = b.theta > a.theta ? Math.min(1, Math.max(0, (theta - a.theta) / (b.theta - a.theta))) : 0;
  const psi = a.psi + lam * (b.psi - a.psi);
  const rp = a.rho * a.psi + lam * (b.rho * b.psi - a.rho * a.psi);
  return { theta, rho: psi > 0 ? Math.max(-ESSVI_LINES.RHO_MAX, Math.min(ESSVI_LINES.RHO_MAX, rp / psi)) : 0, psi };
}

const BETWEEN_K = Object.freeze([-2, -1.4, -1, -0.7, -0.45, -0.25, -0.1, 0, 0.1, 0.25, 0.45, 0.7, 1, 1.4, 2]);

export function betweenSlices(a, b, theta) {
  const target = interpolateSlice(a, b, theta);
  const fits = (q) => q.psi > 0 && q.psi <= psiMax(q.theta, q.rho) && calendarOk(a, q) && calendarOk(q, b);
  if (fits(target)) return target;
  const scale = Math.sqrt(target.theta);
  const dist = (q) => { let d = 0; for (const z of BETWEEN_K) { const k = z * scale, e = essviW(q, k) - essviW(target, k); d += e * e; } return d; };
  let best = null;
  for (let i = 0; i <= ESSVI_LINES.RHO_GRID - 1; i++) {
    const rho = -ESSVI_LINES.RHO_MAX + 2 * ESSVI_LINES.RHO_MAX * i / (ESSVI_LINES.RHO_GRID - 1);
    const top = psiMax(theta, rho);
    for (let j = 1; j <= ESSVI_LINES.PSI_SCAN; j++) {
      const q = { theta, rho, psi: top * j / ESSVI_LINES.PSI_SCAN };
      const d = dist(q);
      if (best && d >= best.d) continue;
      if (fits(q)) best = { q, d };
    }
  }
  return best ? best.q : null;
}

export function shortEnd(first, theta) {
  return { theta, rho: first.rho, psi: first.psi * Math.min(1, theta / first.theta) };
}

export function longEnd(last, theta) {
  return { theta: Math.max(theta, last.theta), rho: last.rho, psi: last.psi };
}

function thetaAt(T, known) {
  if (!known.length) return null;
  if (known.length === 1) return known[0].theta * T / known[0].T;
  if (T <= known[0].T) return known[0].theta * T / known[0].T;
  const z = known[known.length - 1], y = known[known.length - 2];
  if (T >= z.T) return z.theta + (T - z.T) * Math.max(0, (z.theta - y.theta) / (z.T - y.T));
  for (let i = 1; i < known.length; i++) {
    const a = known[i - 1], b = known[i];
    if (T <= b.T) return a.theta + (T - a.T) * (b.theta - a.theta) / (b.T - a.T);
  }
  return z.theta;
}

export function sliceOf(q, input, method) {
  const raw = essviToSvi(q);
  const points = input.points || [];
  const ks = points.map((p) => p.k);
  const stats = points.length ? fitStats(raw, points, input.T) : { n: 0, rmseIv: null, fitInSpread: null, twoSided: 0, fitInTwoSided: null };
  return {
    method, T: input.T, F: input.F, D: fin(input.D) ? input.D : 1,
    params: raw, q: { theta: q.theta, rho: q.rho, psi: q.psi }, raw,
    n: points.length, kMin: ks.length ? Math.min(...ks) : null, kMax: ks.length ? Math.max(...ks) : null,
    dk: quoteSpacing(ks), fitInSpread: stats.fitInSpread, ...twoSidedOf(stats), rmseIvPts: stats.rmseIv === null ? null : stats.rmseIv * 100,
  };
}

export function sliceCheck(q, T, kMin, kMax) {
  const lo = (fin(kMin) ? kMin : -1) - ESSVI_LINES.CHECK_PAD, hi = (fin(kMax) ? kMax : 1) + ESSVI_LINES.CHECK_PAD;
  const raw = essviToSvi(q);
  const step = (hi - lo) / (ESSVI_LINES.CHECK_POINTS - 1);
  const butterfly = sviButterflyCheck({ svi: raw, T, kGrid: [lo, hi, step] });
  const lee = sviWingCheck({ b: raw.b, rho: raw.rho });
  return { ok: butterfly.ok && lee.ok, minG: butterfly.minG, lee: lee.ok };
}

export function calibrateSurface(list) {
  const items = (list || []).map((x, i) => ({ i, T: x.T, F: x.F, D: x.D, points: (x.points || []).filter((p) => p && fin(p.k) && fin(p.iv)).slice().sort((a, b) => a.k - b.k) }))
    .filter((x) => fin(x.T) && x.T > 0).sort((a, b) => a.T - b.T);
  if (!items.length) return null;
  const usable = [];
  for (const x of items) {
    if (x.points.length < ESSVI_LINES.MIN_QUOTES) continue;
    const atm = atmTotalVariance(x.points, x.T);
    if (fin(atm) && atm > 0) usable.push({ x, atm });
  }
  if (!usable.length) return null;
  const thetas = pava(usable.map((u) => u.atm), usable.map((u) => u.x.points.length));
  const band = (u) => {
    let p = u.x.points[0];
    for (const q of u.x.points) if (Math.abs(q.k) < Math.abs(p.k)) p = q;
    const lo = fin(p.ivBid) && p.ivBid > 0 ? p.ivBid * p.ivBid * u.x.T : u.atm * (1 - ESSVI_LINES.ATM_TOL);
    const hi = fin(p.ivAsk) && p.ivAsk > 0 ? p.ivAsk * p.ivAsk * u.x.T : u.atm * (1 + ESSVI_LINES.ATM_TOL);
    return [Math.min(lo, u.atm), Math.max(hi, u.atm)];
  };
  const bands = usable.map(band), inversions = [];
  for (let j = 1; j < usable.length; j++) {
    let worst = null;
    for (let i = 0; i < j; i++) { const gap = bands[j][1] - bands[i][0]; if (gap < 0 && (worst === null || gap < worst.gap)) worst = { from: usable[i].x.i, to: usable[j].x.i, gap }; }
    if (worst) inversions.push(worst);
  }
  const known = [];
  let prev = null;
  for (let j = 0; j < usable.length; j++) {
    const { x } = usable[j];
    const d = pointsToArrays(x.points, x.T, "iv");
    const q = calibrateSlice({ theta: thetas[j], prev, ks: d.ks, ws: d.ws, W: d.W }) || (prev ? { theta: thetas[j], rho: prev.rho, psi: prev.psi } : null);
    if (!q) continue;
    known.push({ ...q, T: x.T, i: x.i });
    prev = q;
  }
  if (!known.length) return null;
  const byIndex = new Map(known.map((k) => [k.i, k]));
  const out = new Array(list.length).fill(null);
  for (const x of items) {
    const own = byIndex.get(x.i);
    if (own) { out[x.i] = sliceOf(own, x, "essvi"); continue; }
    const theta = thetaAt(x.T, known);
    if (!(theta > 0)) continue;
    let q;
    if (x.T <= known[0].T) q = shortEnd(known[0], theta);
    else if (x.T >= known[known.length - 1].T) q = longEnd(known[known.length - 1], theta);
    else {
      let a = known[0], b = known[known.length - 1];
      for (let j = 1; j < known.length; j++) if (known[j].T >= x.T) { a = known[j - 1]; b = known[j]; break; }
      q = betweenSlices(a, b, Math.min(Math.max(theta, a.theta), b.theta));
      if (!q) continue;
    }
    out[x.i] = sliceOf(q, x, "essvi-interp");
  }
  const order = items.map((x) => out[x.i]).filter(Boolean);
  let calWorst = Infinity, bfWorst = Infinity, calOk = true, bfOk = true;
  for (let j = 0; j < order.length; j++) {
    const s = order[j];
    const c = sliceCheck(s.q, s.T, s.kMin, s.kMax);
    if (!c.ok) bfOk = false;
    if (fin(c.minG)) bfWorst = Math.min(bfWorst, c.minG);
    let cal = null;
    if (j > 0) {
      const g = calendarGap(order[j - 1].q, s.q).gap;
      calWorst = Math.min(calWorst, g);
      cal = { ok: g >= -ESSVI_LINES.GAP_TOL * Math.max(s.q.theta, 1e-12), worstGap: g };
      if (!cal.ok) calOk = false;
    }
    s.checks = { ok: c.ok && (!cal || cal.ok), butterfly: { ok: c.ok, minG: c.minG }, calendar: cal };
  }
  return {
    slices: out, calibrated: known.length, interpolated: order.length - known.length, inversions,
    check: { calendar: { ok: calOk, worst: calWorst === Infinity ? null : calWorst }, butterfly: { ok: bfOk, worst: bfWorst === Infinity ? null : bfWorst } },
  };
}

const REFINE_SLOPE_TOL = 1e-12;
const slopesUnder = (lo, hi) => !lo || !hi || (hi.b * (1 + hi.rho) >= lo.b * (1 + lo.rho) - REFINE_SLOPE_TOL && hi.b * (1 - hi.rho) >= lo.b * (1 - lo.rho) - REFINE_SLOPE_TOL);

export function wideRange(params, kMin, kMax) {
  const reach = Math.max(0, ESSVI_LINES.WIDE_SD * Math.sqrt(Math.max(0, sviW(params, 0))) - SMILE_LINES.CHECK_PAD);
  return [Math.min(kMin, -reach), Math.max(kMax, reach)];
}

export function sliceInSurface(params, T, kMin, kMax, prev, next, wide = false) {
  if (!params || !(T > 0)) return false;
  const [from, to] = wide ? wideRange(params, kMin, kMax) : [kMin, kMax];
  const chk = sliceChecks(params, T, from, to, prev || null);
  if (!chk.ok) return false;
  if (next) {
    const lo = from - SMILE_LINES.CHECK_PAD, hi = to + SMILE_LINES.CHECK_PAD;
    const cal = calendarCheck({ slices: [{ method: "svi", T, params }, next], kGrid: [lo, hi, (hi - lo) / (SMILE_LINES.CHECK_POINTS - 1)] });
    if (!cal.ok) return false;
  }
  return slopesUnder(prev && prev.params, params) && slopesUnder(params, next && next.params);
}

const betterFit = (a, b) => {
  const fa = a.fitInSpread === null ? -1 : a.fitInSpread, fb = b.fitInSpread === null ? -1 : b.fitInSpread;
  if (fa > fb + 1e-9) return true;
  if (fa < fb - 1e-9) return false;
  return a.rmseIv !== null && (b.rmseIv === null || a.rmseIv < b.rmseIv * (1 - 1e-3));
};

const mixRaw = (a, b, l) => ({ a: a.a + (b.a - a.a) * l, b: a.b + (b.b - a.b) * l, rho: a.rho + (b.rho - a.rho) * l, m: a.m + (b.m - a.m) * l, sigma: a.sigma + (b.sigma - a.sigma) * l });

export function refineSlice(cur, orig, points, prev, next, wide = false) {
  if (!cur || !(cur.method === "essvi" || cur.method === "svi-af") || !(cur.T > 0) || !cur.params) return null;
  const pts = (points || []).filter((p) => p && fin(p.k) && (fin(p.iv) || fin(p.w))).slice().sort((a, b) => a.k - b.k);
  if (pts.length < Math.max(ESSVI_LINES.MIN_QUOTES, SMILE_GATE.MIN_QUOTES.svi)) return null;
  const T = cur.T, kMin = pts[0].k, kMax = pts[pts.length - 1].k, start = cur.params, dk = quoteSpacing(pts.map((p) => p.k));
  let best = null, bs = fitStats(start, pts, T);
  const fits = (params) => sliceInSurface(params, T, kMin, kMax, prev, next, wide);
  const take = (method, params) => {
    const st = fitStats(params, pts, T);
    if (!betterFit(st, bs)) return false;
    if (!smileGate({ method, n: pts.length, rmseIvPts: st.rmseIv === null ? null : st.rmseIv * 100, ...twoSidedOf(st), params, dk, kq: [kMin, kMax] }).sound) return false;
    best = { method, params, st }; bs = st;
    return true;
  };
  const toward = (method, target) => {
    if (fits(target)) return take(method, target);
    let lo = 0, hi = 1, found = null;
    for (let i = 0; i < ESSVI_LINES.REFINE_STEPS; i++) {
      const mid = (lo + hi) / 2, p = mixRaw(start, target, mid);
      if (fits(p)) { lo = mid; found = p; } else hi = mid;
    }
    return found ? take("svi-af", found) : false;
  };
  if (orig && orig.method === "svi" && orig.params) toward("svi", orig.params);
  if ((!best || best.method !== "svi") && bs.fitInSpread !== 1 && pts.some((p) => fin(p.iv))) {
    const r = fitSviRepaired({ T, points: pts.filter((p) => fin(p.iv)), prev: prev ? [prev] : [], next: next ? [next] : [] }, start);
    if (r && r.params) toward("svi-af", r.params);
  }
  if (!best) return null;
  return { ...cur, method: best.method, params: best.params, raw: best.params, fitInSpread: best.st.fitInSpread, ...twoSidedOf(best.st), rmseIvPts: best.st.rmseIv === null ? null : best.st.rmseIv * 100, base: cur.base || cur.q || null };
}

export function refineChain(chain, { wide = false } = {}) {
  const out = chain.map((c) => c.slice);
  const touched = new Set();
  for (let pass = 0; pass < ESSVI_LINES.REFINE_PASSES; pass++) {
    let moved = false;
    for (let j = 0; j < out.length; j++) {
      const c = chain[j], s = out[j];
      if (!s || !(s.method === "essvi" || s.method === "svi-af")) continue;
      const pick = refineSlice(s, c.orig, c.points, j > 0 ? out[j - 1] : null, j + 1 < out.length ? out[j + 1] : null, wide);
      if (pick) { out[j] = pick; touched.add(j); moved = true; }
    }
    if (!moved) break;
  }
  return { slices: out, refined: touched.size };
}
