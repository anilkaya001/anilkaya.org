import assert from "node:assert/strict";
import { normCdf } from "../shared/flows-quant-bs.js";
import { loadMutated } from "./truth/mutants.mjs";

const LEAF = "shared/flows-quant-dupire.js";
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

let seed = 20261207;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const between = (a, b) => a + (b - a) * rnd();

const essvi = (q) => (k) => { const x = q.psi * k; return 0.5 * (q.theta + q.rho * x + Math.sqrt((x + q.rho * q.theta) ** 2 + q.theta * q.theta * (1 - q.rho * q.rho))); };
const raw = (p) => (k) => p.a + p.b * (p.rho * (k - p.m) + Math.sqrt((k - p.m) ** 2 + p.sigma * p.sigma));
const black = (x, w) => { if (!(w > 0)) return Math.max(1 - x, 0); const s = Math.sqrt(w), d1 = (-Math.log(x) + w / 2) / s; return normCdf(d1) - x * normCdf(d1 - s); };

function oracle(wd, u, K) {
  const W = (KK, uu) => (1 - uu) * (wd.W0 ? wd.W0(Math.log(KK / wd.F0)) : 0) + uu * wd.W1(Math.log(KK / wd.F1));
  const Ft = (uu) => Math.exp((1 - uu) * Math.log(wd.F0) + uu * Math.log(wd.F1));
  const c = (x, uu) => black(x, W(x * Ft(uu), uu));
  const x = K / Ft(u), hu = 1e-4, hx = 0.01 * Math.sqrt(W(K, u)) * x, dT = wd.T1 - wd.T0;
  const ct = (c(x, u + hu) - c(x, u - hu)) / (2 * hu * dT);
  const cxx = (c(x + hx, u) - 2 * c(x, u) + c(x - hx, u)) / (hx * hx);
  if (!(ct > 0) || !(cxx > 0)) return null;
  return Math.sqrt((2 * ct) / (x * x * cxx));
}

function slice(theta) {
  for (;;) {
    const rho = between(-0.85, -0.05);
    const top = Math.min(4 / (1 + Math.abs(rho)), Math.sqrt((4 * theta) / (1 + Math.abs(rho))));
    return { theta, rho, psi: top * between(0.15, 0.8) };
  }
}

function world() {
  for (;;) {
    const T0 = between(0.01, 0.4), T1 = T0 + between(0.02, 0.5);
    const v0 = between(0.18, 0.6), v1 = v0 * between(0.85, 1.2);
    const q0 = slice(v0 * v0 * T0), th1 = Math.max(v1 * v1 * T1, q0.theta * 1.05);
    const d = between(0.0, 0.5) * q0.psi, psi1 = q0.psi + d;
    const top1 = Math.min(4 / 1.85, Math.sqrt((4 * th1) / 1.85));
    if (psi1 > top1) continue;
    const a0 = q0.rho * q0.psi, a1 = Math.max(-0.85 * psi1, Math.min(-0.05 * psi1, a0 + between(-1, 1) * d));
    const q1 = { theta: th1, rho: a1 / psi1, psi: psi1 };
    const F0 = between(20, 900), F1 = F0 * Math.exp(between(-0.03, 0.06) * (T1 - T0));
    const useRaw = rnd() < 0.3;
    const toRaw = (q) => { const s = Math.sqrt(1 - q.rho * q.rho); return { a: q.theta * (1 - q.rho * q.rho) / 2, b: q.psi / 2, rho: q.rho, m: -q.rho * q.theta / q.psi, sigma: s * q.theta / q.psi }; };
    return { T0, T1, F0, F1, q0, q1, W0: useRaw ? raw(toRaw(q0)) : essvi(q0), W1: useRaw ? raw(toRaw(q1)) : essvi(q1) };
  }
}

function hurstWorld(H, n, rho = -0.6, noise = 0) {
  const c = between(0.08, 0.4), sig = between(0.2, 0.5);
  const Ts = Array.from({ length: n }, (_, i) => (4 / 365) * Math.pow(30, i / (n - 1)));
  return Ts.map((T) => {
    const theta = sig * sig * T, skew = c * Math.pow(T, H - 0.5) * Math.exp(noise * between(-1, 1));
    return { T, q: { theta, rho, psi: Math.abs((2 * skew * Math.sqrt(theta * T)) / rho) } };
  });
}

function ols(rows) {
  const xs = rows.map((r) => Math.log(r.T)), ys = rows.map((r) => Math.log(Math.abs((r.q.rho * r.q.psi) / (2 * Math.sqrt(r.q.theta * r.T)))));
  const n = xs.length, A = [[n, xs.reduce((a, b) => a + b, 0)], [xs.reduce((a, b) => a + b, 0), xs.reduce((a, b) => a + b * b, 0)]];
  const v = [ys.reduce((a, b) => a + b, 0), xs.reduce((a, b, i) => a + b * ys[i], 0)];
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const slope = (A[0][0] * v[1] - A[1][0] * v[0]) / det, icpt = (v[0] - A[0][1] * slope) / A[0][0];
  const ssr = xs.reduce((a, x, i) => a + (ys[i] - icpt - slope * x) ** 2, 0);
  return { H: slope + 0.5, se: Math.sqrt(ssr / (n - 2) / (A[1][1] - A[0][1] * A[0][1] / n)) };
}

async function battery(M) {
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  seed = 20261207;
  let compared = 0, worst = 0, valid = 0, tried = 0;
  for (let i = 0; i < 400; i++) {
    const wd = world();
    for (let j = 0; j < 6; j++) {
      const u = between(0.05, 0.95), Ft = Math.exp((1 - u) * Math.log(wd.F0) + u * Math.log(wd.F1));
      const T = wd.T0 + (wd.T1 - wd.T0) * u, sd = Math.sqrt(wd.q0.theta / wd.T0 * T);
      const K = Ft * Math.exp(between(-1.6, 1.6) * sd);
      tried++;
      const got = M.localVolBetween({ w0: wd.W0, w1: wd.W1, T0: wd.T0, T1: wd.T1, F0: wd.F0, F1: wd.F1, u, K });
      const want = oracle(wd, u, K);
      if (got.lv !== null) valid++;
      if (got.lv === null || want === null) continue;
      compared++;
      worst = Math.max(worst, Math.abs(got.lv - want) / want);
    }
  }
  rule("THE LOCAL VOLATILITY EQUALS DUPIRE'S FORMULA ON FORWARD-NORMALISED CALL PRICES (worst relative gap " + worst.toExponential(2) + " over " + compared + " points)", compared > 1500 && worst < 3e-4);
  rule("ON CALENDAR-ORDERED, BUTTERFLY-FREE SLICES ALMOST EVERY POINT HAS A LOCAL VOLATILITY (" + valid + " of " + tried + ")", valid / tried > 0.97);
  seed = 99;
  let short = 0, shortWorst = 0;
  for (let i = 0; i < 120; i++) {
    const q = slice(between(0.0005, 0.02)), T1 = between(0.01, 0.2), S = between(20, 900), F1 = S * Math.exp(between(0, 0.05) * T1);
    const wd = { T0: 0, T1, F0: S, F1, W0: null, W1: essvi(q) };
    const u = between(0.1, 0.9), K = F1 * Math.exp(between(-1, 1) * Math.sqrt(q.theta));
    const got = M.localVolBetween({ w0: null, w1: wd.W1, T0: 0, T1, F0: S, F1, u, K }), want = oracle(wd, u, K);
    if (got.lv === null || want === null) continue;
    short++;
    shortWorst = Math.max(shortWorst, Math.abs(got.lv - want) / want);
  }
  rule("FROM TIME ZERO THE SPOT IS THE FORWARD AND THE VARIANCE STARTS AT ZERO (" + short + " points, worst " + shortWorst.toExponential(2) + ")", short > 100 && shortWorst < 3e-4);
  const flat = (v) => () => v;
  const f = M.localVolBetween({ w0: flat(0.04 * 0.1), w1: flat(0.04 * 0.3), T0: 0.1, T1: 0.3, F0: 100, F1: 100, u: 0.5, K: 100 });
  rule("A FLAT 20% SURFACE HAS A FLAT 20% LOCAL VOLATILITY", f.lv !== null && Math.abs(f.lv - 0.2) < 1e-9);
  const step = M.localVolBetween({ w0: flat(0.04 * 0.1), w1: flat(0.04 * 0.1 + 0.09 * 0.2), T0: 0.1, T1: 0.3, F0: 100, F1: 100, u: 0.3, K: 120 });
  rule("A TERM STRUCTURE OF 20% THEN 30% FORWARD VOLATILITY GIVES 30% LOCALLY BETWEEN THE EXPIRIES", step.lv !== null && Math.abs(step.lv - 0.3) < 1e-9);
  const qa = { theta: 0.02, rho: -0.5, psi: 0.2 }, qb = { theta: 0.015, rho: -0.5, psi: 0.18 };
  const cal = M.localVolBetween({ w0: essvi(qa), w1: essvi(qb), T0: 0.1, T1: 0.2, F0: 100, F1: 100, u: 0.5, K: 100 });
  rule("TOTAL VARIANCE THAT FALLS WITH TIME IS WITHHELD AS A CALENDAR BREAK, NEVER A ZERO", cal.lv === null && cal.why === "calendar");
  const arb = { a: -0.02, b: 0.9, rho: -0.2, m: 0, sigma: 0.01 };
  const scan = [];
  for (let k = -0.3; k <= 0.3; k += 0.001) scan.push(M.localVolBetween({ w0: flat(0.002), w1: raw(arb), T0: 0.05, T1: 0.1, F0: 100, F1: 100, u: 0.9, K: 100 * Math.exp(k) }));
  const negs = scan.filter((r) => typeof r.g === "number" && r.g < 1e-6);
  rule("A SMILE WITH NO POSITIVE DENSITY IS WITHHELD AS SUCH, HOWEVER SLIGHTLY NEGATIVE", negs.length > 0 && negs.some((r) => r.g > -1) && negs.every((r) => r.lv === null && r.why === "density"));
  const bump = M.localVolBetween({ w0: flat(0.04 * 0.1), w1: flat(0.04 * 0.1 + 64 * 0.2), T0: 0.1, T1: 0.3, F0: 100, F1: 100, u: 0.5, K: 100 });
  rule("A LOCAL VOLATILITY ABOVE 400% IS WITHHELD AS UNSTABLE", bump.lv === null && bump.why === "unstable" && M.LOCAL_WHY.unstable.includes("400%"));
  for (const bad2 of [{ w0: flat(0.01), w1: null }, { w0: flat(0.01), w1: flat(0.02), T0: 0.3, T1: 0.2 }, { w0: null, w1: flat(0.02), T0: 0.1 }, { w0: flat(0.01), w1: flat(0.02), K: 0 }, { w0: flat(0.01), w1: flat(0.02), u: 1.2 }]) {
    const r = M.localVolBetween(Object.assign({ T0: 0.1, T1: 0.2, F0: 100, F1: 100, u: 0.5, K: 100 }, bad2));
    rule("A MISSING OR IMPOSSIBLE INPUT IS WITHHELD AS INPUT " + JSON.stringify(Object.keys(bad2)), r.lv === null && r.why === "input");
  }
  const q = { theta: 0.03, rho: -0.4, psi: 0.25 }, x = (k) => { const R = Math.sqrt((q.psi * k) ** 2 + 2 * q.rho * q.psi * q.theta * k + q.theta * q.theta); return { w1: 0.5 * (q.rho * q.psi + (q.psi * q.psi * k + q.rho * q.psi * q.theta) / R), w2: (q.theta * q.theta * q.psi * q.psi * (1 - q.rho * q.rho)) / (2 * R ** 3) }; };
  let dWorst = 0;
  for (let k = -0.8; k <= 0.8; k += 0.05) { const d = M.smileDerivs(essvi(q), k), e = x(k); dWorst = Math.max(dWorst, Math.abs(d.w1 - e.w1), Math.abs(d.w2 - e.w2) / Math.max(1, e.w2)); }
  rule("THE SMILE'S SLOPE AND CURVATURE MATCH THE CLOSED FORMS OF eSSVI WITHIN THE TRUNCATION OF A STEP OF HALF A PERCENT OF A STANDARD DEVIATION (worst " + dWorst.toExponential(2) + ")", dWorst < 3e-5);
  seed = 5;
  for (const H of [0.05, 0.1, 0.25, 0.5, 0.7]) {
    const r = M.skewHurst(hurstWorld(H, 6));
    rule("AN AT-THE-MONEY SKEW THAT FALLS AS T^(H-1/2) GIVES H = " + H, r.H !== null && Math.abs(r.H - H) < 1e-9 && r.se < 1e-9 && r.n === 6);
  }
  let hw = 0;
  for (let i = 0; i < 60; i++) {
    const rows = hurstWorld(between(0.02, 0.45), 4 + Math.floor(rnd() * 8), -between(0.2, 0.9), 0.3);
    const r = M.skewHurst(rows), o = ols(rows);
    hw = Math.max(hw, Math.abs(r.H - o.H), Math.abs(r.se - o.se));
  }
  rule("H AND ITS STANDARD ERROR EQUAL AN INDEPENDENT LEAST-SQUARES SOLVE ON NOISY SKEWS (worst " + hw.toExponential(2) + ")", hw < 1e-9);
  rule("THREE EXPIRIES ARE TOO FEW FOR H", M.skewHurst(hurstWorld(0.1, 3)).why === "few");
  const mixed = hurstWorld(0.1, 6); mixed[2] = { T: mixed[2].T, q: Object.assign({}, mixed[2].q, { rho: 0.4 }) };
  rule("SKEWS OF BOTH SIGNS GIVE NO H", M.skewHurst(mixed).why === "sign");
  const near = hurstWorld(0.1, 6).map((r, i) => ({ T: 0.1 + 0.01 * i, q: r.q }));
  rule("EXPIRIES THAT SPAN LESS THAN A FACTOR OF FOUR IN TIME GIVE NO H", M.skewHurst(near).why === "span");
  const tiny = hurstWorld(0.1, 5);
  tiny.unshift({ T: 1 / 365, q: { theta: 0.0001, rho: -0.9, psi: 0.5 } });
  const rt = M.skewHurst(tiny);
  rule("AN EXPIRY UNDER TWO DAYS IS LEFT OUT OF H", rt.n === 5 && Math.abs(rt.H - 0.1) < 1e-9);
  rule("A SLICE WITH NO SKEW OR NO LEVEL HAS NO AT-THE-MONEY SKEW", M.atmSkew({ theta: 0, rho: -0.5, psi: 0.2 }, 0.1) === null && M.atmSkew(null, 0.1) === null);
  return bad;
}

const base = await battery(await loadMutated(LEAF));
ok(base.length === 0, "the leaf passes its own battery: " + base.join("; "));

const PLANTS = [
  ["the forward's drift left out of the time derivative", [["const dwT = (d1.w - d0.w) / dT + wy * mu;", "const dwT = (d1.w - d0.w) / dT;"]]],
  ["a half for the quarter in the density term", [["(1 / w + 1 / 4)", "(1 / w + 1 / 2)"]]],
  ["the moneyness term's sign flipped", [["const h = 1 - (y * w1) / (2 * w);", "const h = 1 + (y * w1) / (2 * w);"]]],
  ["the curvature term doubled", [["+ w2 / 2;", "+ w2;"]]],
  ["the time step taken from zero", [["const dwT = (d1.w - d0.w) / dT", "const dwT = (d1.w - d0.w) / T1"]]],
  ["moneyness read against the far forward", [["const y = Math.log(K) - ((1 - u) * Math.log(F0) + u * Math.log(F1));", "const y = Math.log(K / F1);"]]],
  ["a calendar break drawn as a volatility", [["if (dwT <= 0) return", "if (dwT < -1) return"]]],
  ["no density test", [["if (g < DUPIRE.G_MIN) return", "if (g < -1) return"]]],
  ["the unstable cap dropped", [["if (!(lv <= DUPIRE.LV_MAX))", "if (!(lv <= 1e9))"]]],
  ["H taken as the slope minus a half", [["H: b + 0.5", "H: b - 0.5"]]],
  ["the skew scaled by sqrt(theta / T)", [["(2 * Math.sqrt(q.theta * T))", "(2 * Math.sqrt(q.theta / T))"]]],
  ["the skew's sign test dropped", [["if (!pts.every((p) => Math.sign(p.s) === Math.sign(pts[0].s))) return { H: null, why: \"sign\", n };", ""]]],
  ["a standard error on n - 1 degrees of freedom", [["ssr / (n - 2) / sxx", "ssr / (n - 1) / sxx"]]],
];
for (const [name, transforms] of PLANTS) {
  let bad;
  try { bad = await battery(await loadMutated(LEAF, transforms, { salt: ++planted })); } catch (e) { bad = ["crashed: " + String(e.message).slice(0, 100)]; }
  ok(bad.length > 0, "planted wrong build survived: " + name);
}

console.log(`✓ flows-dupire: ${checks} assertions, ${PLANTS.length} planted wrong builds each failed — Dupire local volatility on the surface's own interpolation (total variance linear in time at a fixed strike, forwards log-linear) against Dupire's formula on forward-normalised Black prices by finite differences over 2,400 points and from time zero, the flat and stepped term structures worked by hand, calendar breaks, no density and unstable values withheld with their reason, the slope and curvature against eSSVI's closed forms, and the rough-volatility reading H from the at-the-money skew's power law against exact worlds and an independent least-squares solve, with its three refusals`);
