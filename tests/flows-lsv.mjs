import assert from "node:assert/strict";
import { touchProbability } from "../shared/flows-quant-bs.js";
import { loadMutated } from "./truth/mutants.mjs";

const LEAF = "shared/flows-quant-lsv.js";
let checks = 0, planted = 0, ruled = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const essvi = (q) => (k) => { const x = q.psi * k; return 0.5 * (q.theta + q.rho * x + Math.sqrt((x + q.rho * q.theta) ** 2 + q.theta * q.theta * (1 - q.rho * q.rho))); };
const flat = (s, T) => () => s * s * T;
const S0 = 100;
const flatChain = (vol, mu, days) => days.map((d) => ({ T: d / 365, F: S0 * Math.exp((mu * d) / 365), w: flat(vol, d / 365) }));
const skewChain = (rho, slope) => [7, 14, 30, 60, 90].map((d) => {
  const T = d / 365, th = 0.12 * T + 0.0003, psi = slope * Math.sqrt(th) * Math.pow(T, 0.05);
  return { T, F: S0 * Math.exp(0.01 * T), w: essvi({ theta: th, rho, psi }), q: { theta: th, rho, psi } };
});
const SIGMA0 = { H: 0.5, rho: 0, eta: 0 };

async function battery(M) {
  const bad = [];
  ruled = 0;
  const rule = (name, pass) => { ruled++; if (pass !== true) bad.push(name); };
  let kw = 0;
  for (const H of [0.05, 0.1, 0.2, 0.3, 0.45]) for (const T of [7 / 365, 0.25, 1]) {
    const dt = T / Math.min(120, Math.max(16, Math.ceil(T * 365))), k = M.roughKernel(H, T, dt);
    for (let j = 0; j <= 200; j++) {
      const t = dt * Math.pow(T / dt, j / 200);
      kw = Math.max(kw, Math.abs(M.kernelAt(k, t) / (Math.sqrt(2 * H) * Math.pow(t, H - 0.5)) - 1));
    }
  }
  rule("THE EXPONENTIAL FACTORS REPRODUCE THE ROUGH KERNEL sqrt(2H) t^(H-1/2) FROM ONE STEP TO THE HORIZON (worst relative gap " + kw.toExponential(2) + ")", kw < 0.01);
  const one = M.roughKernel(0.5, 0.25, 0.25 / 91);
  rule("H OF ONE HALF OR MORE IS ONE BROWNIAN FACTOR", one.length === 1 && one[0].c === 1 && one[0].g === 0 && M.roughKernel(0.62, 0.25, 0.25 / 91).length === 1);
  const pe = M.lsvParams({ H: 0.1, rho: -0.6, skew: -0.4, skewT: 30 / 365 });
  const want = Math.min(M.LSV.ETA_MAX, M.LSV.MIX * (2 * 0.6 * 1.6 * 0.4 * Math.pow(30 / 365, 0.4)) / (0.6 * Math.sqrt(0.2)));
  rule("VOL OF VOL IS HALF OF WHAT THE ROUGH-BERGOMI SKEW FORMULA NEEDS FOR THE OBSERVED SKEW", Math.abs(pe.eta - want) < 1e-12 && pe.basis === "skew" && pe.H === 0.1);
  const pr = M.lsvParams({ H: 0.1, rho: 0.05, skew: -0.4, skewT: 30 / 365 }), ps = M.lsvParams({ H: 0.1, rho: 0.6, skew: -0.4, skewT: 30 / 365 }), pn = M.lsvParams({ rho: -0.6, skew: -0.4, skewT: 30 / 365 });
  rule("A SKEW THAT CANNOT IDENTIFY THE VOL OF VOL TAKES THE STATED REFERENCE, AND NO H MEANS ONE HALF", pr.basis === "reference" && pr.eta === M.LSV.MIX * M.LSV.ETA_REF && ps.basis === "reference" && pn.H === 0.5 && pn.Hmeasured === false);
  const zs = [], zc = [];
  for (let s = 0; s < 12; s++) {
    for (const [mu, days, vol, T, levels] of [[0, [10, 30, 60], 0.3, 30 / 365, [110, 90]], [0.05, [20, 45, 90], 0.35, 45 / 365, [112, 89]]]) {
      const r = M.lsvTouch({ slices: flatChain(vol, mu, days), S0, T, levels: levels.map((B) => ({ B })), model: SIGMA0, seed: "cf" + s + mu });
      for (const t of r.touch) {
        const c = touchProbability({ S: S0, level: t.B, vol, T, r: mu }).touch;
        (mu ? zc : zs).push((t.lsv.p - c) / t.lsv.se);
      }
    }
  }
  const mz = (a) => a.reduce((x, y) => x + y, 0) / a.length, mz2 = (a) => a.reduce((x, y) => x + y * y, 0) / a.length;
  rule("ON A FLAT SURFACE THE PATHS TOUCH A LEVEL AS OFTEN AS THE CLOSED FORM SAYS (mean z " + mz(zs).toFixed(2) + ", mean z squared " + mz2(zs).toFixed(2) + ")", Math.abs(mz(zs)) < 3 / Math.sqrt(zs.length) && mz2(zs) < 2.2);
  rule("WITH CARRY THE BARRIER FOLLOWS THE FORWARD AND STILL MATCHES THE CLOSED FORM (mean z " + mz(zc).toFixed(2) + ", mean z squared " + mz2(zc).toFixed(2) + ")", Math.abs(mz(zc)) < 3 / Math.sqrt(zc.length) && mz2(zc) < 2.2);
  const sk = skewChain(-0.7, 0.5);
  let rep = 0, repL = 0, okAll = true, dyn = 0, effOk = true;
  for (const H of [0.08, 0.3, null]) {
    const r = M.lsvTouch({ slices: sk, S0, T: 60 / 365, levels: [{ B: 115 }, { B: 85 }], H, seed: "rep" + H });
    okAll = okAll && r.ok === true && r.why === null && r.model.basis === "skew";
    rep = Math.max(rep, r.reprice.z);
    repL = Math.max(repL, r.reprice.zLocal);
    effOk = effOk && r.touch.every((t) => Math.abs(t.effect.d - (t.lsv.p - t.lv.p)) < 1e-12);
  }
  for (const seed of ["dyn1", "dyn2"]) {
    const r = M.lsvTouch({ slices: flatChain(0.3, 0, [10, 30, 60]), S0, T: 30 / 365, levels: [{ B: 110 }, { B: 90 }], model: { H: 0.1, rho: -0.7, eta: 1.5 }, seed });
    okAll = okAll && r.ok === true;
    rep = Math.max(rep, r.reprice.z);
    for (const t of r.touch) dyn = Math.max(dyn, Math.abs(t.effect.d) / t.effect.se);
  }
  rule("THE CALIBRATED PATHS REPRICE A SKEWED SURFACE AT EVERY TESTED STRIKE WITHIN THEIR OWN NOISE (worst " + rep.toFixed(2) + " standard errors, local volatility alone " + repL.toFixed(2) + ")", okAll && rep < 3.5 && repL < 3.5);
  let asym = 0, asymV = 0;
  for (const seed of ["rs1", "rs2"]) {
    const [neg, pos] = [-0.7, 0.7].map((rho) => M.lsvTouch({ slices: flatChain(0.3, 0, [10, 30, 60]), S0, T: 30 / 365, levels: [{ B: 110 }, { B: 90 }], model: { H: 0.1, rho, eta: 1.5 }, seed }).touch);
    asym += pos[0].lsv.p - neg[0].lsv.p + neg[1].lsv.p - pos[1].lsv.p;
    for (const t of [...neg, ...pos]) asymV += t.lsv.se * t.lsv.se;
  }
  rule("A NEGATIVE SPOT-VOLATILITY CORRELATION MAKES THE UP SIDE HARDER AND THE DOWN SIDE EASIER TO TOUCH THAN A POSITIVE ONE (tilt " + (asym / Math.sqrt(asymV)).toFixed(1) + " standard errors)", asym / Math.sqrt(asymV) > 4);
  rule("THE STOCHASTIC PART CHANGES A PATH QUANTITY THAT THE SMILE ALONE DOES NOT FIX, MEASURED ON COMMON RANDOM NUMBERS (largest gap " + dyn.toFixed(1) + " of its own standard errors)", effOk && dyn > 3);
  const a = M.lsvTouch({ slices: sk, S0, T: 30 / 365, levels: [{ B: 108 }, { B: 93 }], model: { H: 0.3, rho: -0.5, eta: 0 }, seed: "same" });
  rule("WITH NO VOL OF VOL THE MODEL IS LOCAL VOLATILITY, NUMBER FOR NUMBER", a.touch.every((t) => t.lsv.p === t.lv.p && t.lsv.se === t.lv.se));
  const b1 = M.lsvTouch({ slices: sk, S0, T: 30 / 365, levels: [{ B: 108 }], H: 0.1, seed: "det" });
  const run = M.lsvRunner({ slices: sk, S0, T: 30 / 365, levels: [{ B: 108 }], H: 0.1, seed: "det" });
  let n = 0;
  while (!run.step(3)) n++;
  const b2 = run.result();
  rule("THE SAME SEED GIVES THE SAME NUMBERS, IN ONE PASS OR IN CHUNKS", n > 1 && JSON.stringify(b1) === JSON.stringify(b2));
  const up = M.lsvTouch({ slices: sk, S0, T: 30 / 365, levels: [{ B: 100 }, { B: 99.5 }, { B: 120 }], H: 0.1, seed: "side" });
  rule("A LEVEL AT THE SPOT IS TOUCHED FOR CERTAIN AND EACH LEVEL TAKES ITS SIDE FROM THE SPOT", up.touch[0].lsv.p === 1 && up.touch[0].lsv.se === 0 && up.touch[0].side === "up" && up.touch[1].side === "down" && up.touch[2].side === "up" && up.touch[2].lsv.p < 0.2);
  const v = (rows) => M.repriceVerdict(rows);
  rule("A REPRICING GAP IS REFUSED ONLY WHEN IT IS BOTH OVER A POINT AND OVER FOUR OF ITS OWN STANDARD ERRORS",
    v([{ gap: 2, se: 0.2 }]).refuse === true && v([{ gap: -2, se: 0.2 }]).refuse === true && v([{ gap: 2, se: 0.8 }]).refuse === false && v([{ gap: 0.9, se: 0.05 }]).refuse === false
    && v([{ gap: null, se: 0.1 }]).refuse === true && v([{ gap: 0.2, se: 0.1 }, { gap: 1.5, se: 0.3 }]).refuse === true && v([]).refuse === false);
  const forced = M.lsvTouch({ slices: sk, S0, T: 30 / 365, levels: [{ B: 110 }], H: 0.1, seed: "gate", gate: { pts: 0, z: 0 } });
  const clean = M.lsvTouch({ slices: sk, S0, T: 30 / 365, levels: [{ B: 110 }], H: 0.1, seed: "gate" });
  rule("A RUN WHOSE GAP FAILS THE GATE IS REFUSED WITH THAT REASON, AND EVERY GAP CARRIES ITS STANDARD ERROR", forced.ok === false && forced.why === "reprice" && clean.ok === true && clean.reprice.rows.every((r) => r.se > 0 && r.se < 1.5 && r.seLocal > 0) && clean.reprice.z < M.LSV.REPRICE_Z);
  const off = M.lsvTouch({ slices: sk, S0, T: 40 / 365, levels: [{ B: 110 }], H: 0.1 }), none = M.lsvTouch({ slices: [], S0, T: 0.1, levels: [] });
  rule("A HORIZON THAT IS NOT AN EXPIRY, OR NO SURFACE, IS REFUSED AS A MISSING INPUT", off.ok === false && off.why === "input" && none.ok === false && none.why === "input");
  const hole = [{ T: 30 / 365, F: S0, w: (k) => (Math.abs(k) < 0.08 ? 0.09 * 30 / 365 : 0.002 + 0.9 * (Math.abs(k) - 0.08)) }];
  const hr = M.lsvTouch({ slices: hole, S0, T: 30 / 365, levels: [{ B: 112 }], H: 0.1, seed: "hole" });
  rule("PATHS IN BINS WHERE THE SURFACE GIVES NO LOCAL VOLATILITY ARE COUNTED, AND TOO MANY ARE REFUSED", hr.extrapolated > 0 && (hr.extrapolated <= M.LSV.EXTRAP_MAX || hr.why !== null));
  const cal = [{ T: 10 / 365, F: S0, w: () => 0.004 }, { T: 30 / 365, F: S0, w: () => 0.002 }];
  const cr = M.lsvTouch({ slices: cal, S0, T: 30 / 365, levels: [{ B: 110 }], H: 0.1, seed: "cal" });
  rule("A SURFACE WHOSE TOTAL VARIANCE FALLS WITH TIME GIVES NO LOCAL VOLATILITY AND NO PATHS", cr.ok === false && cr.why === "local");
  return bad;
}

const base = await battery(await loadMutated(LEAF));
for (const b of base) ok(false, b);
checks += ruled;
ok(base.length === 0, "the correct build passes every rule");
const PLANTS = [
  ["no Brownian bridge between the steps", [["else if (v > 0) s[k] *= 1 - Math.exp((-2 * d0 * d1) / v);", "else if (v < 0) s[k] *= 1 - Math.exp((-2 * d0 * d1) / v);"]]],
  ["the barrier held at the spot's distance instead of following the forward", [["const b0 = lnB[l] - f0, b1 = lnB[l] - f1, k = p * nl + l;", "const b0 = lnB[l] - Math.log(S0), b1 = lnB[l] - Math.log(S0), k = p * nl + l;"]]],
  ["leverage that ignores the conditional expectation of the variance", [["lev[b] = lvg[b] / Math.sqrt(fin(m[b]) && m[b] > 1e-9 ? m[b] : 1);", "lev[b] = lvg[b];"]]],
  ["a kernel without its sqrt(2H) normalisation", [["const A = (s1 / s2) * Math.sqrt(2 * H);", "const A = s1 / s2;"]]],
  ["the vol of vol taken whole instead of the stated share", [["eta: Math.min(LSV.ETA_MAX, LSV.MIX * full)", "eta: Math.min(LSV.ETA_MAX, full)"]]],
  ["the up and down sides swapped", [["const side = lv.map((l) => (l.B >= S0 ? 1 : -1))", "const side = lv.map((l) => (l.B >= S0 ? -1 : 1))"]]],
  ["a standard error over particles instead of antithetic pairs", [["return { p, se: Math.sqrt(Math.max(0, b / pairs - p * p) / (pairs - 1)) };", "return { p, se: Math.sqrt(Math.max(0, b / pairs - p * p) / (4 * pairs)) };"]]],
  ["the repricing gate never wired to the reason", [["const why = va.refuse || vb.refuse ? \"reprice\"", "const why = false ? \"reprice\""]]],
  ["a gate that ignores Monte Carlo noise", [["if (g > pts && zz > zc) refuse = true;", "if (g > pts) refuse = true;"]]],
  ["a gate that ignores the size of the gap", [["if (g > pts && zz > zc) refuse = true;", "if (zz > zc) refuse = true;"]]],
  ["a price standard error without the vega", [["return { iv, se: vega > 0 ? sp / vega : null };", "return { iv, se: sp };"]]],
  ["bins without a local volatility never counted", [["if (fi >= 0 && fi < B && filled[fi]) extrap++;", ""]]],
  ["the factors driven by the spot's own shock", [["Y[p * nf + f] = decay[f] * Y[p * nf + f] + shock[f] * a;", "Y[p * nf + f] = decay[f] * Y[p * nf + f] + shock[f] * w;"]]],
  ["no local volatility treated as zero volatility", [["if (!good) { failed = \"local\"; break; }", "if (!good) lvg.fill(0);"]]],
];
for (const [name, transforms] of PLANTS) {
  let bad;
  try { bad = await battery(await loadMutated(LEAF, transforms, { salt: ++planted })); } catch (e) { bad = ["crashed: " + String(e.message).slice(0, 100)]; }
  ok(bad.length > 0, `PLANTED WRONG BUILD (${name}) FAILS A RULE`);
  console.log(`  planted: ${name} -> ${bad[0]}`);
}
console.log(`✓ flows-lsv: ${checks} assertions, ${PLANTS.length} planted wrong builds each failed — the rough local stochastic volatility model by particles: the exponential factors against the rough kernel, the vol of vol from the observed skew by the rough-Bergomi formula at the stated share, touch chances against the closed form on flat surfaces with and without carry over twelve seeds with calibrated standard errors, repricing of skewed surfaces, the stochastic part's effect on a path quantity, local volatility recovered with no vol of vol, determinism in chunks, the sides of a level, and the refusals for repricing, inputs, extrapolated bins and a falling total variance`);
