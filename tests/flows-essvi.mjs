import assert from "node:assert/strict";
import { loadMutated } from "./truth/mutants.mjs";

const LEAF = "shared/flows-quant-essvi.js";
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

let seed = 20261206;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const between = (a, b) => a + (b - a) * rnd();

const wOf = (q, k) => { const p = q.psi / q.theta, x = p * k; return (q.theta / 2) * (1 + q.rho * x + Math.sqrt((x + q.rho) * (x + q.rho) + 1 - q.rho * q.rho)); };
const gOf = (q, k) => {
  const p = q.psi / q.theta, x = p * k, R = Math.sqrt((x + q.rho) * (x + q.rho) + 1 - q.rho * q.rho);
  const w = (q.theta / 2) * (1 + q.rho * x + R), w1 = (q.theta / 2) * p * (q.rho + (x + q.rho) / R), w2 = (q.theta / 2) * p * p * (1 - q.rho * q.rho) / (R * R * R);
  return (1 - k * w1 / (2 * w)) ** 2 - (w1 * w1 / 4) * (1 / w + 1 / 4) + w2 / 2;
};
const minG = (q) => { let m = Infinity; const p = q.psi / q.theta; for (let i = 0; i <= 6000; i++) { const x = Math.sinh(-12 + 24 * i / 6000); m = Math.min(m, gOf(q, x / p)); } return m; };
const rawW = (r, k) => r.a + r.b * (r.rho * (k - r.m) + Math.sqrt((k - r.m) * (k - r.m) + r.sigma * r.sigma));
const rawG = (r, k) => {
  const x = k - r.m, R = Math.sqrt(x * x + r.sigma * r.sigma), w = rawW(r, k), w1 = r.b * (r.rho + x / R), w2 = r.b * r.sigma * r.sigma / (R * R * R);
  return (1 - k * w1 / (2 * w)) ** 2 - (w1 * w1 / 4) * (1 / w + 1 / 4) + w2 / 2;
};
const lowest = (f, from, to, n = 4000) => { let m = Infinity; for (let i = 0; i <= n; i++) m = Math.min(m, f(from + (to - from) * i / n)); return m; };
const minGap = (lo, hi, from = -3, to = 3, n = 6000) => { let m = Infinity; for (let i = 0; i <= n; i++) { const k = from + (to - from) * i / n; m = Math.min(m, wOf(hi, k) - wOf(lo, k)); } return m; };

async function battery(E) {
  seed = 20261206;
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  {
    let worstUnder = Infinity, loose = 0, n = 0;
    for (const theta of [0.002, 0.01, 0.05, 0.2, 0.6]) for (const rho of [-0.9, -0.5, 0, 0.4, 0.8]) {
      const top = E.psiMax(theta, rho), lee = 4 / (1 + Math.abs(rho));
      worstUnder = Math.min(worstUnder, minG({ theta, rho, psi: top * (1 - 1e-4) }));
      const capped = top >= lee * (1 - 1e-5);
      if (!capped && minG({ theta, rho, psi: top * (1 + 2e-3) }) >= 0) loose++;
      n++;
    }
    rule("just under the bound no slice has butterfly arbitrage, by Gatheral's g on a dense grid", worstUnder >= -1e-10);
    rule("the bound is tight: two thousandths above it g turns negative, unless Lee's 4/(1+|rho|) binds first", loose === 0 && n === 25);
  }
  {
    let worst = 0;
    for (let i = 0; i < 200; i++) {
      const q = { theta: between(0.001, 0.5), rho: between(-0.95, 0.95), psi: 0 };
      q.psi = between(0.05, 0.95) * E.psiMax(q.theta, q.rho);
      const r = E.essviToSvi(q);
      for (const k of [-2, -0.7, -0.1, 0, 0.15, 0.9, 2.5]) worst = Math.max(worst, Math.abs(rawW(r, k) - wOf(q, k)));
    }
    rule("the raw SVI form of a slice is the same total variance at every strike", worst < 1e-12);
  }
  {
    let disagree = 0, tested = 0;
    for (let i = 0; i < 300; i++) {
      const lo = { theta: between(0.005, 0.2), rho: between(-0.9, 0.6), psi: 0 };
      lo.psi = between(0.1, 0.9) * E.psiMax(lo.theta, lo.rho);
      const hi = { theta: lo.theta * between(1.02, 2.5), rho: between(-0.9, 0.6), psi: 0 };
      hi.psi = between(0.1, 0.95) * E.psiMax(hi.theta, hi.rho);
      const gap = E.calendarGap(lo, hi).gap, dense = Math.min(minGap(lo, hi), minGap(lo, hi, -30, 30, 6000));
      if (Math.abs(dense) < 1e-9) continue;
      tested++;
      if ((gap >= -1e-12) !== (dense >= 0)) disagree++;
    }
    rule("the support-function calendar test agrees with a dense scan of the two total variances on every pair", disagree === 0 && tested > 200);
  }
  {
    const truth = [[7, -0.55, 0.12], [14, -0.5, 0.16], [30, -0.45, 0.2], [60, -0.42, 0.26], [120, -0.4, 0.33]];
    let s2 = 9;
    const noise = () => { s2 = (s2 * 1103515245 + 12345) % 2147483648; return s2 / 2147483648 - 0.5; };
    const list = truth.map(([d, rho, psi]) => {
      const T = d / 365, th = 0.2 * 0.2 * T * (1 + d / 400), q = { theta: th, rho, psi: Math.min(psi, 0.9 * 2 * Math.sqrt(th / (1 + Math.abs(rho)))) };
      const points = [];
      for (let k = -0.4; k <= 0.25 + 1e-9; k += 0.025) { const iv = Math.sqrt(wOf(q, k) / T) * (1 + 0.002 * noise()); points.push({ k, iv, w: iv * iv * T, ivBid: iv - 0.004, ivAsk: iv + 0.004, weight: 1 }); }
      return { T, F: 100, D: 1, points, truth: q };
    });
    list.splice(2, 0, { T: 21 / 365, F: 100, D: 1, points: [] });
    const r = E.calibrateSurface(list);
    const qs = list.filter((x) => x.truth).map((x) => x.truth);
    const sound = qs.every((q, j) => minG(q) >= -1e-12 && (j === 0 || minGap(qs[j - 1], q, -30, 30) >= 0));
    const own = r ? r.slices.filter((s, i) => list[i].truth) : [];
    const close = own.length === 5 && own.every((s, j) => { const q = qs[j]; return Math.abs(s.q.theta / q.theta - 1) < 0.02 && Math.abs(s.q.rho - q.rho) < 0.04 && Math.abs(s.q.psi / q.psi - 1) < 0.06; });
    rule("a surface drawn from known, arbitrage-free eSSVI parameters is recovered: theta within 2%, rho within 0.04, psi within 6%", sound && !!r && close);
    rule("every calibrated slice fits inside its quotes' spreads", own.every((s) => s.fitInSpread === 1));
    const mid = r && r.slices[2];
    rule("an expiry with no quotes is interpolated on the surface, between its neighbours with no calendar arbitrage", !!mid && mid.method === "essvi-interp" && minGap(r.slices[1].q, mid.q, -30, 30) >= -1e-12 && minGap(mid.q, r.slices[3].q, -30, 30) >= -1e-12);
    rule("the surface reports itself free of calendar and butterfly arbitrage", !!r && r.check.calendar.ok && r.check.butterfly.ok && (r.inversions || []).length === 0);
    let crossings = 0;
    for (let j = 1; j < r.slices.length; j++) if (minGap(r.slices[j - 1].q, r.slices[j].q, -30, 30) < -1e-12) crossings++;
    rule("and a dense scan finds no crossing between any two neighbouring slices", crossings === 0);
  }
  {
    const mk = (d, scale) => { const T = d / 365, q = { theta: 0.04 * T * scale, rho: -0.4, psi: 0.15 }; const points = []; for (let k = -0.3; k <= 0.2 + 1e-9; k += 0.025) { const iv = Math.sqrt(wOf(q, k) / T); points.push({ k, iv, w: iv * iv * T, ivBid: iv - 0.003, ivAsk: iv + 0.003, weight: 1 }); } return { T, F: 100, D: 1, points }; };
    const inv = E.calibrateSurface([mk(30, 1), mk(60, 0.4)]);
    rule("a back month priced below the front month beyond both spreads is reported as an inversion of the quotes", !!inv && inv.inversions.length === 1 && inv.inversions[0].from === 0 && inv.inversions[0].to === 1 && inv.inversions[0].gap < 0);
    rule("and the surface laid over it is still free of calendar arbitrage", !!inv && inv.check.calendar.ok);
  }
  {
    let bad2 = 0, n2 = 0, kept = 0, same = 0;
    for (let i = 0; i < 200; i++) {
      const a = { theta: between(0.005, 0.1), rho: between(-0.9, 0.9), psi: 0 };
      a.psi = between(0.2, 0.9) * E.psiMax(a.theta, a.rho);
      const b = { theta: a.theta * between(1.2, 3), rho: between(-0.9, 0.9), psi: 0 };
      b.psi = Math.max(E.psiMin(a, b.rho), between(0.2, 0.9) * E.psiMax(b.theta, b.rho));
      if (b.psi > E.psiMax(b.theta, b.rho) || minGap(a, b, -30, 30) < 0) continue;
      for (const lam of [0.25, 0.5, 0.75]) {
        const th = a.theta + lam * (b.theta - a.theta), m = E.betweenSlices(a, b, th);
        n2++;
        if (!m || m.theta !== th || minGap(a, m, -30, 30) < -1e-12 || minGap(m, b, -30, 30) < -1e-12 || minG(m) < -1e-10) { bad2++; continue; }
        const psi = a.psi + lam * (b.psi - a.psi), corbetta = { theta: th, rho: (a.rho * a.psi + lam * (b.rho * b.psi - a.rho * a.psi)) / psi, psi };
        if (minGap(a, corbetta, -30, 30) >= 1e-9 && minGap(corbetta, b, -30, 30) >= 1e-9 && minG(corbetta) > 1e-9) { kept++; if (Math.abs(m.rho - corbetta.rho) < 1e-12 && Math.abs(m.psi - corbetta.psi) < 1e-12) same++; }
      }
    }
    rule("a slice interpolated between two arbitrage-free slices is free of calendar and butterfly arbitrage against both", bad2 === 0 && n2 > 300);
    rule("where the interpolation linear in psi and rho times psi is free of arbitrage it is kept exactly", kept > 200 && same === kept);
  }
  {
    const F = { a: 0.02, b: 0.1, rho: -0.4, m: 0, sigma: 0.1 }, Ef = { a: 0.025, b: 0.05, rho: -0.4, m: 0, sigma: 0.1 };
    const at = (p, T) => ({ a: p.a * T, b: p.b * T, rho: p.rho, m: p.m, sigma: p.sigma });
    const quotes = (T, n) => { const out = []; for (let i = 0; i < n; i++) { const k = -0.3 + 0.6 * i / (n - 1), iv = Math.sqrt(rawW(F, k)); out.push({ k, iv, w: iv * iv * T, ivBid: iv - 0.002, ivAsk: iv + 0.002, weight: 1 }); } return out; };
    const [T0, T1, T2] = [0.05, 0.1, 0.12];
    const s0 = { method: "svi", T: T0, params: at(F, T0) };
    const e = (T) => ({ method: "essvi", T, params: at(Ef, T), n: 25, dk: 0.025, q: { theta: rawW(at(Ef, T), 0), rho: -0.4, psi: 0.1 } });
    const own = (T) => ({ method: "svi", T, params: at(F, T) });
    const p1 = quotes(T1, 25), p2 = quotes(T2, 25);
    const r1 = E.refineSlice(e(T1), own(T1), p1, s0, e(T2));
    const st = (params) => { let s = 0; for (const q of p1) { const v = Math.sqrt(rawW(params, q.k) / T1); s += (v - q.iv) ** 2; } return Math.sqrt(s / p1.length); };
    rule("an own fit that crosses a neighbouring slice is approached only as far as the surface allows: arbitrage-free, closer to the quotes, wings no steeper than the neighbour's",
      !!r1 && r1.method === "svi-af" && E.sliceInSurface(r1.params, T1, -0.3, 0.3, s0, e(T2)) && st(r1.params) < st(e(T1).params) * 0.98 && r1.params.b <= at(Ef, T2).b * (1 + 1e-9) && r1.params.b > at(Ef, T1).b * 1.05);
    const chain = E.refineChain([{ slice: s0, orig: s0, points: quotes(T0, 25) }, { slice: e(T1), orig: own(T1), points: p1 }, { slice: e(T2), orig: own(T2), points: p2 }]);
    rule("and once the neighbour takes its own fit, a second pass takes the blocked one whole", chain.slices[1].method === "svi" && chain.slices[2].method === "svi" && chain.refined === 2 && Math.abs(chain.slices[1].params.b - at(F, T1).b) < 1e-15);
    rule("a fit of a five-parameter form on fewer than seven quotes is never offered, so the surface's own slice stands", E.refineSlice(e(T1), own(T1), quotes(T1, 6), s0, e(T2)) === null);
    const G = { a: 0.025, b: 0.1, rho: -0.4, m: 0, sigma: 0.004 };
    const pk = quotes(T1, 25).map((q) => { const iv = Math.sqrt(rawW(G, q.k)); return { ...q, iv, w: iv * iv * T1, ivBid: iv - 0.002, ivAsk: iv + 0.002 }; });
    const rk = E.refineSlice(e(T1), { method: "svi", T: T1, params: at(G, T1) }, pk, s0, null);
    rule("a candidate the page's gate would withhold as kinked is never taken, though it fits its quotes best", rk === null || rk.params.sigma >= 0.45 * 0.025);
  }
  {
    const T = 0.5, far = { a: -0.12, b: 0.9, rho: 0.85, m: 0.8, sigma: 0.35 }, reach = (p) => 8 * Math.sqrt(rawW(p, 0)), low = (p) => lowest((k) => rawG(p, k), -reach(p), reach(p));
    const points = Array.from({ length: 11 }, (_, i) => { const k = -0.4 + 0.055 * i, iv = Math.sqrt(rawW(far, k) / T); return { k, iv, w: iv * iv * T, ivBid: iv - 0.004, ivAsk: iv + 0.004, weight: 1 }; });
    const start = E.calibrateSurface([{ T, F: 100, D: 1, points }]).slices[0], settle = (o) => E.refineChain([{ slice: start, orig: { method: "svi", T, params: far }, points }], o).slices[0], near = settle(), wide = settle({ wide: true });
    rule("an own fit whose density turns negative six deviations out is taken whole on the look over its quotes, as it always was", lowest((k) => rawG(far, k), -0.9, 0.65) > 0.3 && low(far) < -0.5 && near.method === "svi" && near.params.m === far.m);
    rule("and refused on the wide look: what stands has a positive density out to eight deviations and lies inside every quote", wide.fitInSpread === 1 && low(wide.params) > 0);
    const lower = { a: 0.01, b: 0.053, rho: 0.223, m: 0.999, sigma: 0.363 }, upper = { a: -0.013, b: 0.062, rho: 0.251, m: 1.369, sigma: 0.843 }, gap = (k) => rawW(upper, k) - rawW(lower, k), slice = (params, t) => ({ method: "svi", T: t, params });
    const seen = (w) => [E.sliceInSurface(lower, 0.4, -0.35, 0.2, null, slice(upper, 0.5), w), E.sliceInSurface(upper, 0.5, -0.35, 0.2, slice(lower, 0.4), null, w)];
    rule("a crossing beyond the quotes is seen by the wide look alone, against the next expiry and against the one before", lowest(gap, -0.85, 0.7) > 0.005 && lowest(gap, -reach(lower), reach(lower)) < -0.01 && Math.min(low(lower), low(upper)) > 0 && seen(false).join() === "true,true" && seen(true).join() === "false,false");
  }
  return bad;
}

const base = await battery(await loadMutated(LEAF));
assert.deepEqual(base, [], "THE ESSVI LEAF passes every rule");
checks += 20;

const PLANTS = [
  ["the Gatheral-Jacquier sufficient bound in place of the exact one", [["  return Math.min(lee, Math.sqrt(best)) * (1 - ESSVI_LINES.MARGIN);", "  return Math.min(lee, 2 * Math.sqrt(theta / (1 + Math.abs(rho)))) * (1 - ESSVI_LINES.MARGIN);"]]],
  ["Lee's wing bound alone", [["  return Math.min(lee, Math.sqrt(best)) * (1 - ESSVI_LINES.MARGIN);", "  return lee * (1 - ESSVI_LINES.MARGIN);"]]],
  ["the raw form with m of the wrong sign", [["export function essviToSvi(q) {", "export function essviToSvi(q) {\n  return (() => { const r = essviToSviTrue(q); return { ...r, m: -r.m }; })();\n}\nfunction essviToSviTrue(q) {"]]],
  ["the calendar compared at one angle only", [["for (let i = 0; i <= n; i++) { xs[i] = Math.PI * i / n; ys[i] = h(xs[i]); }", "for (let i = 0; i <= n; i++) { xs[i] = Math.PI / 2; ys[i] = h(xs[i]); }"]]],
  ["the at-the-money variances left unpooled", [["  const thetas = pava(usable.map((u) => u.atm), usable.map((u) => u.x.points.length));", "  const thetas = usable.map((u) => u.atm);"]]],
  ["an inversion of the quotes never reported", [["    if (worst) inversions.push(worst);", "    void worst;"]]],
  ["interpolation linear in rho instead of rho times psi", [["  const rp = a.rho * a.psi + lam * (b.rho * b.psi - a.rho * a.psi);\n  return { theta, rho: psi > 0 ? Math.max(-ESSVI_LINES.RHO_MAX, Math.min(ESSVI_LINES.RHO_MAX, rp / psi)) : 0, psi };", "  return { theta, rho: a.rho + lam * (b.rho - a.rho), psi };"]]],
];
PLANTS.push(
  ["no search toward an own fit the surface blocks", [["for (let i = 0; i < ESSVI_LINES.REFINE_STEPS; i++) {", "for (let i = 0; i < 0; i++) {"]]],
  ["one refinement pass only", [["pass < ESSVI_LINES.REFINE_PASSES", "pass < 1"]]],
  ["a blend kept without the surface check", [["if (fits(p)) { lo = mid; found = p; } else hi = mid;", "{ lo = mid; found = p; }"]]],
  ["a candidate taken without the page's gate", [["    if (!smileGate({ method, n: pts.length, rmseIvPts: st.rmseIv === null ? null : st.rmseIv * 100, ...twoSidedOf(st), params, dk, kq: [kMin, kMax] }).sound) return false;\n", ""]]],
  ["the wide look no wider than the quotes and their pad", [["  WIDE_SD: 8,", "  WIDE_SD: 1,"]]],
  ["the wide look taken without being asked for", [["const [from, to] = wide ? wideRange(params, kMin, kMax) : [kMin, kMax];", "const [from, to] = wideRange(params, kMin, kMax);"]]],
  ["the next expiry compared over the quotes alone", [["    const lo = from - SMILE_LINES.CHECK_PAD, hi = to + SMILE_LINES.CHECK_PAD;", "    const lo = kMin - SMILE_LINES.CHECK_PAD, hi = kMax + SMILE_LINES.CHECK_PAD;"]]],
  ["the chain keeps the wide look to itself", [["out[j + 1] : null, wide);", "out[j + 1] : null);"]]],
);
const only = process.env.ESSVI_PLANT ? new RegExp(process.env.ESSVI_PLANT) : null;
for (const [name, transforms] of PLANTS) {
  if (only && !only.test(name)) continue;
  let bad;
  const build = await loadMutated(LEAF, transforms, { salt: ++planted });
  try { bad = await battery(build); } catch (e) { bad = ["crashed: " + String(e.message).slice(0, 100)]; }
  assert.ok(bad.length > 0, "PLANTED WRONG BUILD FAILS: " + name + " (nothing was reported)");
  if (process.env.ESSVI_SHOW) console.log("  " + name + " -> " + bad.join(" | "));
}
console.log(`✓ flows-essvi: ${checks} assertions, ${planted} planted wrong builds each failed — the eSSVI leaf against independent oracles: its butterfly bound against Gatheral's g on a dense grid (no arbitrage just under it, arbitrage just over it unless Lee binds), its raw SVI form against the slice, its support-function calendar test against a dense scan of 300 pairs, a known surface recovered with every slice inside its spreads, an empty expiry interpolated between its neighbours with no arbitrage, a reported inversion of the quotes, and interpolation in theta, psi and rho times psi held free of arbitrage on 600 random cases, and the refinement on the surface: an own fit that crosses a neighbouring slice approached only as far as the exact checks allow, taken whole on a second pass once the neighbour takes its own fit, and never on fewer than seven quotes or when the page's gate would call it kinked`);
