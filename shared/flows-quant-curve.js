export const CURVE_FORM = Object.freeze({
  STEP: 0.28,
  STRETCH: 2,
  UNIT: 2e-4,
  MIN_KNOTS: 8,
  MAX_KNOTS: 32,
  MAX_INDEX: 64,
});

export const knotZ = (j) => CURVE_FORM.STRETCH * Math.sinh(j * CURVE_FORM.STEP / CURVE_FORM.STRETCH);
export const knotIndex = (z) => CURVE_FORM.STRETCH * Math.asinh(z / CURVE_FORM.STRETCH) / CURVE_FORM.STEP;

export function naturalSpline(x, y) {
  const n = x.length, m = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const a = (x[i] - x[i - 1]) / 6, b = (x[i + 1] - x[i - 1]) / 3, e = (x[i + 1] - x[i]) / 6;
    const r = (y[i + 1] - y[i]) / (x[i + 1] - x[i]) - (y[i] - y[i - 1]) / (x[i] - x[i - 1]);
    const p = b - a * c[i - 1];
    c[i] = e / p;
    d[i] = (r - a * d[i - 1]) / p;
  }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  const h0 = x[1] - x[0], h1 = x[n - 1] - x[n - 2];
  return { x, y, m, n, left: (y[1] - y[0]) / h0 - h0 * m[1] / 6, right: (y[n - 1] - y[n - 2]) / h1 + h1 * m[n - 2] / 6 };
}

export function splineAt(sp, at, out) {
  const { x, y, m, n } = sp;
  if (!(at > x[0])) { out[0] = y[0] + sp.left * (at - x[0]); out[1] = sp.left; out[2] = 0; return out; }
  if (at >= x[n - 1]) { out[0] = y[n - 1] + sp.right * (at - x[n - 1]); out[1] = sp.right; out[2] = 0; return out; }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (x[mid] <= at) lo = mid; else hi = mid; }
  const h = x[hi] - x[lo], a = (x[hi] - at) / h, b = 1 - a;
  out[0] = a * y[lo] + b * y[hi] + ((a * a * a - a) * m[lo] + (b * b * b - b) * m[hi]) * h * h / 6;
  out[1] = (y[hi] - y[lo]) / h + ((3 * b * b - 1) * m[hi] - (3 * a * a - 1) * m[lo]) * h / 6;
  out[2] = a * m[lo] + b * m[hi];
  return out;
}

export function knotsOf(code) {
  if (!Array.isArray(code) || code.length < CURVE_FORM.MIN_KNOTS + 1 || code.length > CURVE_FORM.MAX_KNOTS + 1) return null;
  if (!code.every(Number.isInteger) || Math.abs(code[0]) > CURVE_FORM.MAX_INDEX) return null;
  const n = code.length - 1, z = new Float64Array(n), ratio = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    z[i] = knotZ(code[0] + i);
    ratio[i] = 1 + code[i + 1] * CURVE_FORM.UNIT;
    if (!(ratio[i] > 0)) return null;
  }
  return z[0] < 0 && z[n - 1] > 0 ? { z, ratio, n } : null;
}

export function curveFrom(code, varianceAt) {
  const kn = knotsOf(code), w0 = kn ? varianceAt(0) : null;
  if (!(w0 > 0) || !Number.isFinite(w0)) return null;
  const sd = Math.sqrt(w0), k = new Float64Array(kn.n), w = new Float64Array(kn.n);
  for (let i = 0; i < kn.n; i++) {
    k[i] = kn.z[i] * sd;
    w[i] = varianceAt(k[i]) * kn.ratio[i];
    if (!(w[i] > 0) || !Number.isFinite(w[i])) return null;
  }
  return naturalSpline(k, w);
}

export function codeOf(j0, ratios) {
  return [j0, ...Array.from(ratios, (r) => Math.round((r - 1) / CURVE_FORM.UNIT) + 0)];
}
