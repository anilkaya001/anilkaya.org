export const DUPIRE = Object.freeze({
  H_REL: 0.005,
  H_MIN: 1e-6,
  G_MIN: 1e-6,
  LV_MAX: 4,
  HURST_MIN_N: 4,
  HURST_SPAN: 4,
  HURST_MIN_T: 2 / 365,
});

export const LOCAL_WHY = Object.freeze({
  input: "an input is missing",
  density: "the smile implies no positive density at this strike",
  calendar: "total variance falls with time at this strike",
  unstable: "the local volatility is above 400%, beyond what the surface supports",
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);

export function smileDerivs(wOf, k, h) {
  if (typeof wOf.at === "function" && !fin(h)) {
    const v = wOf.at(k);
    return v && fin(v.w) && fin(v.w1) && fin(v.w2) ? { w: v.w, w1: v.w1, w2: v.w2 } : null;
  }
  const b = wOf(k);
  if (!fin(b)) return null;
  const s = fin(h) && h > 0 ? h : Math.max(DUPIRE.H_MIN, DUPIRE.H_REL * Math.sqrt(Math.abs(b)));
  const a = wOf(k - s), c = wOf(k + s);
  if (!fin(a) || !fin(c)) return null;
  return { w: b, w1: (c - a) / (2 * s), w2: (c - 2 * b + a) / (s * s) };
}

export function densityG(y, w, w1, w2) {
  const h = 1 - (y * w1) / (2 * w);
  return h * h - ((w1 * w1) / 4) * (1 / w + 1 / 4) + w2 / 2;
}

export function localVolBetween({ w0, w1, T0, T1, F0, F1, u, K }) {
  if (typeof w1 !== "function" || !fin(T0) || !fin(T1) || !(T1 > T0) || !(T0 >= 0) || !(F0 > 0) || !(F1 > 0) || !fin(u) || u < 0 || u > 1 || !(K > 0)) return { lv: null, why: "input" };
  if (typeof w0 !== "function" && T0 !== 0) return { lv: null, why: "input" };
  const d0 = typeof w0 === "function" ? smileDerivs(w0, Math.log(K / F0)) : { w: 0, w1: 0, w2: 0 };
  const d1 = smileDerivs(w1, Math.log(K / F1));
  if (!d0 || !d1) return { lv: null, why: "input" };
  const dT = T1 - T0, T = T0 + dT * u;
  const y = Math.log(K) - ((1 - u) * Math.log(F0) + u * Math.log(F1));
  const w = (1 - u) * d0.w + u * d1.w, wy = (1 - u) * d0.w1 + u * d1.w1, wyy = (1 - u) * d0.w2 + u * d1.w2;
  const mu = Math.log(F1 / F0) / dT;
  const dwT = (d1.w - d0.w) / dT + wy * mu;
  if (!(w > 0) || !(T > 0)) return { lv: null, why: "input" };
  const g = densityG(y, w, wy, wyy);
  if (!fin(g) || !fin(dwT)) return { lv: null, why: "input" };
  if (g < DUPIRE.G_MIN) return { lv: null, why: "density", g, dwT };
  if (dwT <= 0) return { lv: null, why: "calendar", g, dwT };
  const lv = Math.sqrt(dwT / g);
  if (!(lv <= DUPIRE.LV_MAX)) return { lv: null, why: "unstable", g, dwT };
  return { lv, why: null, g, dwT, w, T, y };
}

export function atmSkew(q, T) {
  if (!q || !fin(q.theta) || !fin(q.rho) || !fin(q.psi) || !(q.theta > 0) || !(T > 0)) return null;
  return (q.rho * q.psi) / (2 * Math.sqrt(q.theta * T));
}

export function skewHurst(rows) {
  const pts = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || !(r.T >= DUPIRE.HURST_MIN_T)) continue;
    const s = atmSkew(r.q, r.T);
    if (s === null || s === 0) continue;
    pts.push({ T: r.T, s });
  }
  const n = pts.length;
  if (n < DUPIRE.HURST_MIN_N) return { H: null, why: "few", n };
  if (!pts.every((p) => Math.sign(p.s) === Math.sign(pts[0].s))) return { H: null, why: "sign", n };
  const Ts = pts.map((p) => p.T);
  if (Math.max(...Ts) / Math.min(...Ts) < DUPIRE.HURST_SPAN) return { H: null, why: "span", n };
  const xs = pts.map((p) => Math.log(p.T)), ys = pts.map((p) => Math.log(Math.abs(p.s)));
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (ys[i] - my); }
  const b = sxy / sxx, a = my - b * mx;
  let ssr = 0;
  for (let i = 0; i < n; i++) { const e = ys[i] - a - b * xs[i]; ssr += e * e; }
  const se = Math.sqrt(ssr / (n - 2) / sxx);
  return { H: b + 0.5, se, n, tMin: Math.min(...Ts), tMax: Math.max(...Ts), sign: Math.sign(pts[0].s), why: null };
}
