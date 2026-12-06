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
  return bad;
}

const base = await battery(await loadMutated(LEAF));
assert.deepEqual(base, [], "THE ESSVI LEAF passes every rule");
checks += 13;

const PLANTS = [
  ["the Gatheral-Jacquier sufficient bound in place of the exact one", [["  return Math.min(lee, Math.sqrt(best)) * (1 - ESSVI_LINES.MARGIN);", "  return Math.min(lee, 2 * Math.sqrt(theta / (1 + Math.abs(rho)))) * (1 - ESSVI_LINES.MARGIN);"]]],
  ["Lee's wing bound alone", [["  return Math.min(lee, Math.sqrt(best)) * (1 - ESSVI_LINES.MARGIN);", "  return lee * (1 - ESSVI_LINES.MARGIN);"]]],
  ["the raw form with m of the wrong sign", [["export function essviToSvi(q) {", "export function essviToSvi(q) {\n  return (() => { const r = essviToSviTrue(q); return { ...r, m: -r.m }; })();\n}\nfunction essviToSviTrue(q) {"]]],
  ["the calendar compared at one angle only", [["for (let i = 0; i <= n; i++) { xs[i] = Math.PI * i / n; ys[i] = h(xs[i]); }", "for (let i = 0; i <= n; i++) { xs[i] = Math.PI / 2; ys[i] = h(xs[i]); }"]]],
  ["the at-the-money variances left unpooled", [["  const thetas = pava(usable.map((u) => u.atm), usable.map((u) => u.x.points.length));", "  const thetas = usable.map((u) => u.atm);"]]],
  ["an inversion of the quotes never reported", [["    if (worst) inversions.push(worst);", "    void worst;"]]],
  ["interpolation linear in rho instead of rho times psi", [["  const rp = a.rho * a.psi + lam * (b.rho * b.psi - a.rho * a.psi);\n  return { theta, rho: psi > 0 ? Math.max(-ESSVI_LINES.RHO_MAX, Math.min(ESSVI_LINES.RHO_MAX, rp / psi)) : 0, psi };", "  return { theta, rho: a.rho + lam * (b.rho - a.rho), psi };"]]],
];
const only = process.env.ESSVI_PLANT ? new RegExp(process.env.ESSVI_PLANT) : null;
for (const [name, transforms] of PLANTS) {
  if (only && !only.test(name)) continue;
  let bad;
  try { bad = await battery(await loadMutated(LEAF, transforms, { salt: ++planted })); } catch (e) { bad = ["crashed: " + String(e.message).slice(0, 100)]; }
  assert.ok(bad.length > 0, "PLANTED WRONG BUILD FAILS: " + name + " (nothing was reported)");
  if (process.env.ESSVI_SHOW) console.log("  " + name + " -> " + bad.join(" | "));
}
console.log(`✓ flows-essvi: ${checks} assertions, ${planted} planted wrong builds each failed — the eSSVI leaf against independent oracles: its butterfly bound against Gatheral's g on a dense grid (no arbitrage just under it, arbitrage just over it unless Lee binds), its raw SVI form against the slice, its support-function calendar test against a dense scan of 300 pairs, a known surface recovered with every slice inside its spreads, an empty expiry interpolated between its neighbours with no arbitrage, a reported inversion of the quotes, and interpolation in theta, psi and rho times psi held free of arbitrage on 600 random cases`);
