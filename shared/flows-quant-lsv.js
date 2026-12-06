import { localVolBetween, atmSkew } from "./flows-quant-dupire.js";
import { impliedVolB76, touchProbability, normPdf } from "./flows-quant-bs.js";
import { fnv1a32, xoshiro128ss, normalDraw } from "./flows-rng.js";

export const LSV = Object.freeze({
  VERSION: 1,
  PAIRS: 2048,
  STEPS_PER_YEAR: 365,
  MIN_STEPS: 16,
  MAX_STEPS: 120,
  BINS: 61,
  SPAN: 5,
  BAND: 1.06,
  FACTORS: 8,
  MIX: 0.5,
  SKEW_T: 30 / 365,
  ETA_MAX: 3,
  ETA_REF: 1,
  RHO_MIN: 0.15,
  RHO_MAX: 0.9,
  H_MIN: 0.02,
  H_SMOOTH: 0.5,
  STEP_SD_MAX: 0.5,
  REPRICE_PTS: 1,
  REPRICE_Z: 4,
  REPRICE_AT: Object.freeze([-1, -0.5, 0, 0.5, 1]),
  EXTRAP_MAX: 0.05,
});

export const LSV_WHY = Object.freeze({
  input: "an input is missing",
  local: "the surface gives no local volatility on the way to this expiry",
  reprice: "the simulated paths miss the smile by more than a point beyond their own noise",
  extrapolated: "too many paths ran where the surface gives no local volatility",
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function roughKernel(H, T, dt, n = LSV.FACTORS) {
  if (!fin(H) || !(H > 0) || !(T > 0) || !(dt > 0) || !(T > dt)) return null;
  if (H >= LSV.H_SMOOTH) return [{ c: 1, g: 0 }];
  const a = 0.5 - H, lo = 0.1 / T, hi = 10 / dt, edges = [0];
  for (let i = 0; i < n; i++) edges.push(lo * Math.pow(hi / lo, i / (n - 1)));
  const out = [];
  for (let i = 1; i <= n; i++) {
    const e0 = edges[i - 1], e1 = edges[i], c = (Math.pow(e1, a) - Math.pow(e0, a)) / a;
    out.push({ c, g: (Math.pow(e1, a + 1) - Math.pow(e0, a + 1)) / (a + 1) / c });
  }
  let s1 = 0, s2 = 0;
  for (let j = 0; j <= 40; j++) {
    const t = dt * Math.pow(T / dt, j / 40), r = kernelAt(out, t) / Math.pow(t, -a);
    s1 += r;
    s2 += r * r;
  }
  const A = (s1 / s2) * Math.sqrt(2 * H);
  return out.map((f) => ({ c: f.c * A, g: f.g }));
}

export function kernelAt(kern, t) {
  let k = 0;
  for (const f of kern) k += f.c * Math.exp(-f.g * t);
  return k;
}

export function surfaceInputs(slices) {
  const ss = (Array.isArray(slices) ? slices : []).filter((s) => s && s.q && fin(s.T) && s.T > 0);
  if (!ss.length) return { rho: null, skew: null, skewT: null };
  const near = ss.reduce((a, b) => (Math.abs(Math.log(b.T / LSV.SKEW_T)) < Math.abs(Math.log(a.T / LSV.SKEW_T)) ? b : a));
  return { rho: fin(near.q.rho) ? near.q.rho : null, skew: atmSkew(near.q, near.T), skewT: near.T };
}

export function lsvParams({ H = null, rho = null, skew = null, skewT = null } = {}) {
  const Hu = fin(H) ? clamp(H, LSV.H_MIN, LSV.H_SMOOTH) : LSV.H_SMOOTH;
  const r = fin(rho) ? clamp(rho, -LSV.RHO_MAX, LSV.RHO_MAX) : 0;
  let full = LSV.ETA_REF, basis = "reference";
  if (Math.abs(r) >= LSV.RHO_MIN && fin(skew) && skew !== 0 && Math.sign(skew) === Math.sign(r) && skewT > 0) {
    full = (2 * (Hu + 0.5) * (Hu + 1.5) * Math.abs(skew) * Math.pow(skewT, 0.5 - Hu)) / (Math.abs(r) * Math.sqrt(2 * Hu));
    basis = "skew";
  }
  return { H: Hu, Hmeasured: fin(H), rho: r, eta: Math.min(LSV.ETA_MAX, LSV.MIX * full), basis };
}

export function repriceVerdict(rows, gate = {}) {
  const pts = fin(gate.pts) ? gate.pts : LSV.REPRICE_PTS, zc = fin(gate.z) ? gate.z : LSV.REPRICE_Z;
  let worst = 0, z = 0, refuse = false;
  for (const r of Array.isArray(rows) ? rows : []) {
    const g = r && fin(r.gap) ? Math.abs(r.gap) : Infinity, se = r && fin(r.se) && r.se > 0 ? r.se : 0;
    const zz = se > 0 ? g / se : g > 0 ? Infinity : 0;
    if (g > worst) worst = g;
    if (zz > z) z = zz;
    if (g > pts && zz > zc) refuse = true;
  }
  return { worst, z, refuse };
}

function smooth(sum, cnt, out, hb) {
  const B = sum.length, R = Math.max(1, Math.ceil(4 * hb)), w = new Float64Array(R + 1);
  for (let d = 0; d <= R; d++) w[d] = Math.exp(-0.5 * (d / hb) * (d / hb));
  for (let j = 0; j < B; j++) {
    let a = 0, b = 0;
    for (let d = -R; d <= R; d++) {
      const i = j + d;
      if (i < 0 || i >= B) continue;
      a += w[d < 0 ? -d : d] * sum[i];
      b += w[d < 0 ? -d : d] * cnt[i];
    }
    out[j] = b > 1e-9 ? a / b : NaN;
  }
}

export function lsvRunner(input) {
  const { slices, S0, T, levels, H = null, seed = "lsv", pairs = LSV.PAIRS, model = null, gate = {} } = input || {};
  const failed0 = (why) => ({ step: () => true, done: true, result: () => ({ ok: false, why, version: LSV.VERSION }) });
  const ss = (Array.isArray(slices) ? slices : []).filter((s) => s && fin(s.T) && s.T > 0 && s.F > 0 && typeof s.w === "function").sort((a, b) => a.T - b.T);
  if (!ss.length || !(S0 > 0) || !(T > 0) || T > ss[ss.length - 1].T * (1 + 1e-9) || !(pairs >= 16)) return failed0("input");
  const end = ss.find((s) => Math.abs(s.T - T) <= 1e-9 * T), wEnd = end ? end.w(0) : null;
  if (!(wEnd > 0)) return failed0("input");
  const sdT = Math.sqrt(wEnd);
  const par = model || lsvParams({ H, ...surfaceInputs(ss) });
  const steps = clamp(Math.ceil(T * LSV.STEPS_PER_YEAR), LSV.MIN_STEPS, LSV.MAX_STEPS), dt = T / steps, sdt = Math.sqrt(dt);
  const kern = par.eta > 0 ? roughKernel(par.H, T, dt) || [{ c: 1, g: 0 }] : [];
  const nf = kern.length, decay = kern.map((f) => Math.exp(-f.g * dt));
  const shock = kern.map((f) => (f.g > 0 ? Math.sqrt((1 - Math.exp(-2 * f.g * dt)) / (2 * f.g)) : sdt));
  const knots = [{ T: 0, l: Math.log(S0) }].concat(ss.map((s) => ({ T: s.T, l: Math.log(s.F) })));
  const lnF = (t) => {
    for (let i = 1; i < knots.length; i++) if (t <= knots[i].T) return knots[i - 1].l + ((t - knots[i - 1].T) / (knots[i].T - knots[i - 1].T)) * (knots[i].l - knots[i - 1].l);
    return knots[knots.length - 1].l;
  };
  const lvAt = (t, x) => {
    let i = ss.findIndex((s) => s.T >= t);
    if (i < 0) i = ss.length - 1;
    const s1 = ss[i], s0 = i > 0 ? ss[i - 1] : null, T0 = s0 ? s0.T : 0;
    return localVolBetween({ w0: s0 ? s0.w : null, w1: s1.w, T0, T1: s1.T, F0: s0 ? s0.F : S0, F1: s1.F, u: clamp((t - T0) / (s1.T - T0), 0, 1), K: Math.exp(lnF(t) + x) }).lv;
  };
  const lv = (Array.isArray(levels) ? levels : []).filter((l) => l && l.B > 0);
  const B = LSV.BINS, X = LSV.SPAN * sdT, dx = (2 * X) / (B - 1), N = 2 * pairs, nl = lv.length;
  const xs = new Float64Array(N), xl = new Float64Array(N), x0s = new Float64Array(N), x0l = new Float64Array(N);
  const vs = new Float64Array(N), vl = new Float64Array(N), V = new Float64Array(N).fill(1), Y = new Float64Array(N * nf);
  const sv = new Float64Array(N * nl).fill(1), svl = new Float64Array(N * nl).fill(1);
  const lvg = new Float64Array(B), lev = new Float64Array(B), sumV = new Float64Array(B), cnt = new Float64Array(B), m = new Float64Array(B), filled = new Uint8Array(B);
  const z1 = new Float64Array(pairs), z2 = new Float64Array(pairs);
  const rng = xoshiro128ss(fnv1a32(String(seed)));
  const side = lv.map((l) => (l.B >= S0 ? 1 : -1)), lnB = lv.map((l) => Math.log(l.B));
  const r2 = Math.sqrt(1 - par.rho * par.rho);
  for (let l = 0; l < nl; l++) if (side[l] > 0 ? lnB[l] <= Math.log(S0) : lnB[l] >= Math.log(S0)) for (let p = 0; p < N; p++) { sv[p * nl + l] = 0; svl[p * nl + l] = 0; }
  let j = 0, failed = null, extrap = 0, capped = 0;
  const at = (arr, x) => {
    const f = (x + X) / dx;
    if (f <= 0) return arr[0];
    if (f >= B - 1) return arr[B - 1];
    const i = Math.floor(f);
    return arr[i] + (f - i) * (arr[i + 1] - arr[i]);
  };
  const cross = (s, k, a0, a1, b0, b1, sd, v) => {
    if (s[k] === 0) return;
    const d0 = sd > 0 ? b0 - a0 : a0 - b0, d1 = sd > 0 ? b1 - a1 : a1 - b1;
    if (d0 <= 0 || d1 <= 0) s[k] = 0;
    else if (v > 0) s[k] *= 1 - Math.exp((-2 * d0 * d1) / v);
  };
  const step = (count) => {
    for (let c = 0; c < count && j < steps && !failed; c++, j++) {
      const t0 = j * dt, t1 = t0 + dt;
      let good = 0;
      for (let b = 0; b < B; b++) {
        const v = lvAt(t0 + dt / 2, -X + b * dx);
        lvg[b] = fin(v) ? v : NaN;
        filled[b] = fin(v) ? 0 : 1;
        if (fin(v)) good++;
      }
      if (!good) { failed = "local"; break; }
      for (let b = 0; b < B; b++) if (filled[b]) {
        let lo = b - 1, hi = b + 1;
        while (lo >= 0 && filled[lo]) lo--;
        while (hi < B && filled[hi]) hi++;
        lvg[b] = lo >= 0 && (hi >= B || b - lo <= hi - b) ? lvg[lo] : lvg[hi];
      }
      if (nf) {
        let mean = 0;
        for (let p = 0; p < N; p++) {
          let s = 0;
          for (let f = 0; f < nf; f++) s += kern[f].c * Y[p * nf + f];
          V[p] = Math.exp(par.eta * s);
          mean += V[p];
        }
        mean /= N;
        let mx = 0, mx2 = 0;
        sumV.fill(0);
        cnt.fill(0);
        for (let p = 0; p < N; p++) {
          V[p] /= mean;
          const x = xs[p], f = clamp((x + X) / dx, 0, B - 1 - 1e-9), i = Math.floor(f), u = f - i;
          mx += x;
          mx2 += x * x;
          sumV[i] += (1 - u) * V[p];
          cnt[i] += 1 - u;
          sumV[i + 1] += u * V[p];
          cnt[i + 1] += u;
        }
        const sd = Math.sqrt(Math.max(0, mx2 / N - (mx / N) * (mx / N)));
        smooth(sumV, cnt, m, Math.max(0.75, (LSV.BAND * sd * Math.pow(N, -0.2)) / dx));
        for (let b = 0; b < B; b++) lev[b] = lvg[b] / Math.sqrt(fin(m[b]) && m[b] > 1e-9 ? m[b] : 1);
      } else lev.set(lvg);
      for (let q = 0; q < pairs; q++) { z1[q] = normalDraw(rng); z2[q] = normalDraw(rng); }
      let es = 0, el = 0;
      for (let p = 0; p < N; p++) {
        const q = p >> 1, g = p & 1 ? -1 : 1, a = g * z1[q], e = g * z2[q], w = par.rho * a + r2 * e;
        const xa = xs[p], xb = xl[p], fi = Math.round((xa + X) / dx);
        if (fi >= 0 && fi < B && filled[fi]) extrap++;
        let s1 = at(lev, xa) * Math.sqrt(V[p]) * sdt, s2 = at(lvg, xb) * sdt;
        if (s1 > LSV.STEP_SD_MAX) { s1 = LSV.STEP_SD_MAX; capped++; }
        if (s2 > LSV.STEP_SD_MAX) { s2 = LSV.STEP_SD_MAX; capped++; }
        x0s[p] = xa;
        x0l[p] = xb;
        xs[p] = xa - 0.5 * s1 * s1 + s1 * w;
        xl[p] = xb - 0.5 * s2 * s2 + s2 * w;
        vs[p] = s1 * s1;
        vl[p] = s2 * s2;
        es += Math.exp(xs[p]);
        el += Math.exp(xl[p]);
        for (let f = 0; f < nf; f++) Y[p * nf + f] = decay[f] * Y[p * nf + f] + shock[f] * a;
      }
      const cs = Math.log(es / N), cl = Math.log(el / N), f0 = lnF(t0), f1 = lnF(t1);
      for (let p = 0; p < N; p++) {
        xs[p] -= cs;
        xl[p] -= cl;
        for (let l = 0; l < nl; l++) {
          const b0 = lnB[l] - f0, b1 = lnB[l] - f1, k = p * nl + l;
          cross(sv, k, x0s[p], xs[p], b0, b1, side[l], vs[p]);
          cross(svl, k, x0l[p], xl[p], b0, b1, side[l], vl[p]);
        }
      }
    }
    return j >= steps || !!failed;
  };
  const est = (s, l) => {
    let a = 0, b = 0;
    for (let q = 0; q < pairs; q++) {
      const v = 1 - (s[2 * q * nl + l] + s[(2 * q + 1) * nl + l]) / 2;
      a += v;
      b += v * v;
    }
    const p = a / pairs;
    return { p, se: Math.sqrt(Math.max(0, b / pairs - p * p) / (pairs - 1)) };
  };
  const gap = (l) => {
    let a = 0, b = 0;
    for (let q = 0; q < pairs; q++) {
      const i = 2 * q * nl + l, i2 = (2 * q + 1) * nl + l, v = (svl[i] + svl[i2] - sv[i] - sv[i2]) / 2;
      a += v;
      b += v * v;
    }
    const d = a / pairs;
    return { d, se: Math.sqrt(Math.max(0, b / pairs - d * d) / (pairs - 1)) };
  };
  const ivOf = (arr, k, Tn) => {
    let a = 0, b = 0;
    const K = Math.exp(k), put = k < 0, pay = (x) => (put ? Math.max(0, K - Math.exp(x)) : Math.max(0, Math.exp(x) - K));
    for (let q = 0; q < pairs; q++) {
      const v = (pay(arr[2 * q]) + pay(arr[2 * q + 1])) / 2;
      a += v;
      b += v * v;
    }
    const price = a / pairs, sp = Math.sqrt(Math.max(0, b / pairs - price * price) / (pairs - 1));
    const iv = impliedVolB76(1, 1, K, Tn, price, put ? "P" : "C", null);
    if (iv === null) return { iv: null, se: null };
    const vega = normPdf(-k / (iv * Math.sqrt(Tn)) + (iv * Math.sqrt(Tn)) / 2) * Math.sqrt(Tn);
    return { iv, se: vega > 0 ? sp / vega : null };
  };
  const result = () => {
    if (failed) return { ok: false, why: failed, version: LSV.VERSION, steps: j, model: par };
    if (j < steps) return null;
    const Fend = end.F, rows = [];
    for (const z of LSV.REPRICE_AT) {
      const k = z * sdT, w = end.w(k), iv = w > 0 ? Math.sqrt(w / T) : null;
      const a = ivOf(xs, k, T), b = ivOf(xl, k, T);
      const gap = (m) => (iv !== null && m.iv !== null ? (m.iv - iv) * 100 : null);
      rows.push({ z, K: Fend * Math.exp(k), iv, lsv: a.iv, lv: b.iv, gap: gap(a), se: a.se === null ? null : a.se * 100, gapLocal: gap(b), seLocal: b.se === null ? null : b.se * 100 });
    }
    const va = repriceVerdict(rows.map((r) => ({ gap: r.gap, se: r.se })), gate), vb = repriceVerdict(rows.map((r) => ({ gap: r.gapLocal, se: r.seLocal })), gate);
    const touch = lv.map((l, i) => {
      const wB = end.w(Math.log(l.B / Fend)), volB = wB > 0 ? Math.sqrt(wB / T) : null;
      const bs = volB === null ? null : touchProbability({ S: S0, level: l.B, vol: volB, T, r: Math.log(Fend / S0) / T, q: 0 });
      return { id: l.id === undefined ? i : l.id, B: l.B, side: side[i] > 0 ? "up" : "down", lsv: est(sv, i), lv: est(svl, i), effect: gap(i), bs: bs ? bs.touch : null };
    });
    const share = extrap / (N * steps);
    const why = va.refuse || vb.refuse ? "reprice" : share > LSV.EXTRAP_MAX ? "extrapolated" : null;
    return { ok: why === null, why, version: LSV.VERSION, T, steps, pairs, model: par, factors: nf, touch, reprice: { worst: va.worst, z: va.z, worstLocal: vb.worst, zLocal: vb.z, rows }, extrapolated: share, capped: capped / (2 * N * steps) };
  };
  return { step, result, get done() { return j >= steps || !!failed; } };
}

export function lsvTouch(input) {
  const run = lsvRunner(input);
  while (!run.step(1 << 30));
  return run.result();
}
