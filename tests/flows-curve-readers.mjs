import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { loadLinked } from "./lib/linked.mjs";

const S = (name) => "shared/flows-" + name + ".js";
const SMILE = S("quant-smile"), DENSITY = S("quant-density"), ENGINE = S("quant-engine"), CARD = S("quant-card"), DUPIRE = S("quant-dupire"), GATE = S("gate"), PREMIUM = S("premium"), BANDS = S("quant-bands"), FIT = S("quant-curve-fit");
const ROOTS = [SMILE, BANDS, S("quant-curve-chain"), DENSITY, ENGINE, CARD, DUPIRE, S("quant-lsv"), GATE, PREMIUM, S("volmap"), S("quant-time")];
const FIX = JSON.parse(readFileSync(new URL("./fixtures-curve.json", import.meta.url), "utf8"));
const WORLD = {
  SYA101: { from: "2026-11-03", spot: 250 },
  SYA102: { from: "2026-11-02", spot: 180, event: "2026-11-07" },
  SYA103: { from: "2026-11-03", spot: 600 },
  SYA104: { from: "2027-01-04", spot: 120 },
};
let asked = 0, planted = 0;

const later = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const max = (xs) => xs.reduce((a, b) => Math.max(a, b), -Infinity);
const grid = (lo, hi, n) => Array.from({ length: n }, (_, i) => lo + (hi - lo) * i / (n - 1));

function erfc(x) {
  const a = Math.abs(x);
  if (a < 2.5) {
    let term = a, sum = a;
    for (let n = 1; n < 80; n++) { term *= -a * a / n; sum += term / (2 * n + 1); }
    const e = 2 / Math.sqrt(Math.PI) * sum;
    return x >= 0 ? 1 - e : 1 + e;
  }
  let f = 0;
  for (let n = 80; n > 0; n--) f = n / 2 / (a + f);
  const c = Math.exp(-a * a) / Math.sqrt(Math.PI) / (a + f);
  return x >= 0 ? c : 2 - c;
}
const N = (x) => erfc(-x / Math.SQRT2) / 2;
const volOf = (F, K, T, price) => { let lo = 1e-6, hi = 5; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (call(F, K, m * m * T) - (K < F ? F - K : 0) < price) lo = m; else hi = m; } return (lo + hi) / 2; };
const bare = (expiries) => expiries.map(({ bands, ...e }) => e);
const call = (F, K, w) => { const s = Math.sqrt(w), d = Math.log(F / K) / s + s / 2; return F * N(d) - K * N(d - s); };

function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const m = A[r][i] / A[i][i]; if (m) { for (let c = i; c < n; c++) A[r][c] -= m * A[i][c]; b[r] -= m * b[i]; } }
  }
  for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; }
  return b;
}

function own(e) {
  const { params: p, knots, base, method } = e.smile;
  const slice = (k) => p.a + p.b * (p.rho * (k - p.m) + Math.hypot(k - p.m, p.sigma));
  if (method !== "curve") return { w: slice, slice };
  assert.ok(["svi", "essvi", "svi-af"].includes(base), "the reference reads raw slices");
  const sd = Math.sqrt(slice(0)), x = knots.slice(1).map((_, i) => 2 * Math.sinh((knots[0] + i) * 0.14) * sd), y = x.map((k, i) => slice(k) * (1 + knots[i + 1] * 2e-4)), n = x.length;
  const A = Array.from({ length: 4 * (n - 1) }, () => new Float64Array(4 * (n - 1))), b = new Float64Array(4 * (n - 1));
  let r = 0;
  for (let i = 0; i < n - 1; i++) {
    const h = x[i + 1] - x[i], o = 4 * i;
    A[r][o] = 1; b[r++] = y[i];
    A[r].set([1, h, h * h, h * h * h], o); b[r++] = y[i + 1];
    if (i < n - 2) {
      A[r].set([0, 1, 2 * h, 3 * h * h, 0, -1], o); r++;
      A[r].set([0, 0, 2, 6 * h, 0, 0, -2], o); r++;
    }
  }
  A[r++][2] = 2;
  A[r].set([0, 0, 2, 6 * (x[n - 1] - x[n - 2])], 4 * (n - 2)); r++;
  const c = solve(A, b);
  const at = (k, d) => {
    let i = 0;
    while (i < n - 2 && k > x[i + 1]) i++;
    const out = k < x[0] ? k - x[0] : k > x[n - 1] ? k - x[n - 1] : 0, t = k - out - x[i], [a0, a1, a2, a3] = c.slice(4 * i, 4 * i + 4);
    const v = a0 + t * (a1 + t * (a2 + t * a3)), s = a1 + t * (2 * a2 + 3 * a3 * t);
    return d === 0 ? v + out * s : d === 1 ? s : out ? 0 : 2 * a2 + 6 * a3 * t;
  };
  return { w: (k) => at(k, 0), w1: (k) => at(k, 1), w2: (k) => at(k, 2), slice, x, sd };
}

function build(M, id, curve, stale = null) {
  const w = FIX.worlds.find((v) => v.id === id), at = WORLD[id], asOfMs = M.closeUtcMs(at.from), dear = (K, v) => (stale && stale.includes(K) ? Math.round(125 * v) / 100 : v);
  const expiries = w.expiries.filter((e) => id !== "SYA104" || e.days < 100).map((e) => ({ expiry: later(at.from, e.days), rows: e.rows.map(([K, type, bid, ask]) => ({ K, type, bid: dear(K, bid), ask: dear(K, ask), oi: 500, volume: 100, sym: null, ivSeed: null })) }));
  const state = { state: "trending", direction: "bullish", g: 3 };
  const block = M.runCardEngine({ ticker: id, asOfMs, spot: at.spot, rate: { r: 0.04, method: "given", n: 1 }, expiries, facts: [], state, pLaw: null, levels: null, event: at.event ? { date: at.event, sessions: 4 } : null, atr: null, stale: false, curve, fits: true });
  const fits = block.fits;
  delete block.fits;
  return { stored: JSON.parse(JSON.stringify(block)), text: JSON.stringify(block), fits, rows: expiries, asOfMs, spot: at.spot };
}

function indexSlices(M) {
  const w = FIX.worlds.find((v) => v.id === "SYA105"), from = "2026-12-21";
  const expiries = w.expiries.map((e) => ({ expiry: later(from, e.days), rows: e.rows.map(([K, type, bid, ask]) => ({ K, type, bid, ask, oi: 500, volume: 100, sym: null, ivSeed: null })) }));
  return M.buildSlices(expiries, { spot: 700, asOfMs: M.closeUtcMs(from), rate: 0.04, curve: null }).built.map((e) => e.slice);
}
const wasSound = (s) => s.rmseIvPts <= 3 || (s.rmseIvPts <= 8 && s.twoSided >= 3 && s.fitInTwoSided >= 0.8);
const wasGrade = (s) => (!wasSound(s) ? 0 : s.fitInSpread < 0.6 || s.why ? 1 : !["svi", "essvi", "svi-af"].includes(s.method) ? 2 : s.fitInSpread >= 0.8 && s.rmseIvPts <= 1 ? 3 : 2);

const blocks = (M) => Object.fromEntries(Object.keys(WORLD).map((id) => [id, { on: build(M, id, M.curveChain), off: build(M, id, null) }]));

function battery(M, B, stopAtFirst = false) {
  const bad = [];
  const rule = (name, pass) => { asked++; if (pass !== true) { bad.push(name); if (stopAtFirst) throw bad; } };
  const sya = B.SYA103.on, list = sya.stored.expiries, refs = list.map(own);
  rule("THE NIGHTLY'S CARD CARRIES A CURVE WHERE ONE IS TAKEN, WITH THE SLICE BENEATH IT", list.every((e, i) => e.smile.method === "curve" && e.smile.base === B.SYA103.off.stored.expiries[i].smile.method && JSON.stringify(e.smile.params) === JSON.stringify(B.SYA103.off.stored.expiries[i].smile.params) && Array.isArray(e.smile.knots)) && sya.stored.surface.curves === 8);
  rule("AND TEN OF THEM ADD AT MOST A KILOBYTE AND A HALF", Object.values(B).every(({ on, off }) => { const n = on.stored.expiries.filter((e) => e.smile.method === "curve").length; return n > 0 && (JSON.stringify(bare(on.stored.expiries)).length - JSON.stringify(off.stored.expiries).length) / n <= 153; }));
  rule("WITH THE SWITCH OFF NOTHING ON THE CARD KNOWS OF A CURVE", Object.values(B).every(({ off }) => !/curve|knots|bands/.test(off.text) && off.stored.expiries.every((e) => Math.abs(e.T * 1e4 - Math.round(e.T * 1e4)) < 1e-9)) && Object.values(B).every(({ on, off }) => JSON.stringify(on.stored.expiries.map((e) => [e.expiry, e.dte, e.sessions, e.hSessions, e.forward])) === JSON.stringify(off.stored.expiries.map((e) => [e.expiry, e.dte, e.sessions, e.hSessions, e.forward]))));
  {
    const plain = indexSlices(M);
    rule("NOR DOES AN INDEX LOSE ONE OF ITS SLICES TO A LINE DRAWN FOR CURVES: with curves off, tonight or on a live chain, each verdict and each grade is the one it was", plain.length === 7 && plain.every((s) => ["svi", "essvi", "svi-af", "essvi-interp"].includes(s.method) && M.sliceGate(s).sound === wasSound(s) && M.fitGrade(s, true).g === wasGrade(s)) && plain.filter((s) => wasSound(s) && s.rmseIvPts > 8 * M.sliceVolK(s, 0)).length >= 3);
  }
  {
    const read = list.map((e) => M.sliceFromSummary(e)), ks = refs.map((r) => grid(r.x[0] * 1.4, r.x[r.x.length - 1] * 1.4, 401));
    rule("EVERY READER GETS THE STORED CURVE, NOT THE SLICE BENEATH IT", read.every((s, i) => s && max(ks[i].map((k) => Math.abs(M.sliceTotalVariance(s, k) / refs[i].w(k) - 1))) < 1e-9) && refs.some((r, i) => max(ks[i].map((k) => Math.abs(r.slice(k) / r.w(k) - 1))) > 0.02));
    rule("THE ENGINE PRICED ON THE CURVE THE READER GETS, TO THE LAST STORED PLACE", sya.fits.every((f, i) => max(ks[i].map((k) => Math.max(Math.abs(M.sliceTotalVariance(f.slice, k) / refs[i].w(k) - 1), 1e-5 * Math.abs(M.sliceVolK(f.slice, k) / M.sliceVolK(read[i], k) - 1)))) < 1e-9));
    rule("ITS SLOPE AND ITS CURVATURE COME FROM THE SAME PLACE", read.every((s, i) => { const at = M.sliceCurve(s).at; return max(ks[i].map((k) => Math.max(Math.abs(at(k).w1 - refs[i].w1(k)) * refs[i].sd, Math.abs(at(k).w2 - refs[i].w2(k)) * refs[i].sd ** 2) / refs[i].w(k))) < 1e-7 && at(0.01).w === M.sliceCurve(s)(0.01); }));
    const F = (s) => s.F, near = (s, i) => grid(-3 * refs[i].sd, 2.5 * refs[i].sd, 41).map((k) => F(s) * Math.exp(k));
    rule("AN OPTION IS PRICED ON IT", read.every((s, i) => near(s, i).every((K) => { const c = call(F(s), K, refs[i].w(Math.log(K / F(s)))); return Math.abs(M.sliceCallU(s, K) - c) < 1e-9 * F(s) && Math.abs(M.slicePutU(s, K) - (c - F(s) + K)) < 1e-9 * F(s); })));
    const C = (s, i) => (K) => call(F(s), K, refs[i].w(Math.log(K / F(s))));
    rule("THE CHANCE OF FINISHING BELOW A PRICE IS THE SLOPE OF THOSE PRICES", read.every((s, i) => near(s, i).every((K) => { const h = 1e-4 * refs[i].sd * K; return Math.abs(M.riskNeutralCdf(s, K) - 1 - (C(s, i)(K + h) - C(s, i)(K - h)) / (2 * h)) < 2e-6; })));
    rule("AND THE DENSITY THEIR CURVATURE", read.every((s, i) => near(s, i).every((K) => { const h = 3e-3 * refs[i].sd * K, c = C(s, i); return Math.abs(M.riskNeutralPdf(s, K) - (c(K + h) - 2 * c(K) + c(K - h)) / (h * h)) * refs[i].sd * K < 3e-3; })));
    rule("A QUANTILE IS THE PRICE WITH THAT CHANCE BELOW IT", read.every((s, i) => [0.02, 0.1587, 0.5, 0.8413, 0.98].every((u) => { const K = M.riskNeutralQuantile(s, u), h = 1e-4 * refs[i].sd * K; return Math.abs(1 + (C(s, i)(K + h) - C(s, i)(K - h)) / (2 * h) - u) < 1e-5; })));
    rule("THE 25-DELTA STRIKES ARE AT 25 DELTA ON IT, AND THE STORED RISK REVERSAL IS THEIR DIFFERENCE", read.every((s, i) => { const m = M.skewMetrics(s), d = (K) => { const w = refs[i].w(Math.log(K / F(s))); return N(Math.log(F(s) / K) / Math.sqrt(w) + Math.sqrt(w) / 2); }, vol = (K) => Math.sqrt(refs[i].w(Math.log(K / F(s))) / s.T); return Math.abs(d(m.strikes.call25) - 0.25) < 1e-6 && Math.abs(d(m.strikes.put25) - 0.75) < 1e-6 && Math.abs(vol(m.strikes.put25) - vol(m.strikes.call25) - list[i].smile.rr25) <= 6e-5 && Math.abs(m.psi - refs[i].w1(0) / (2 * Math.sqrt(refs[i].w(0)))) < 1e-9; }));
    let local = 0, seen = 0;
    for (let i = 1; i < read.length; i++) for (const u of [0.25, 0.8]) for (const z of [-1.5, -0.4, 0.3, 1.1]) {
      const [a, b] = [read[i - 1], read[i]], dT = b.T - a.T, l = (t) => (1 - t) * Math.log(a.F) + t * Math.log(b.F), y = z * refs[i - 1].sd, W = (t, v) => { const x = l(t) + v; return (1 - t) * refs[i - 1].w(x - Math.log(a.F)) + t * refs[i].w(x - Math.log(b.F)); };
      const got = M.localVolBetween({ w0: M.sliceCurve(a), w1: M.sliceCurve(b), T0: a.T, T1: b.T, F0: a.F, F1: b.F, u, K: Math.exp(l(u) + y) });
      const w = W(u, y), h = 2e-3 * refs[i - 1].sd, t = 1e-4, wt = (W(u + t, y) - W(u - t, y)) / (2 * t * dT), w1 = (W(u, y + h) - W(u, y - h)) / (2 * h), w2 = (W(u, y + h) - 2 * w + W(u, y - h)) / (h * h), g = (1 - y * w1 / (2 * w)) ** 2 - w1 * w1 / 4 * (1 / w + 0.25) + w2 / 2;
      if (!(g > 0.02) || !(wt > 0)) continue;
      seen++;
      local = Math.max(local, got.lv === null ? 1 : Math.abs(got.lv / Math.sqrt(wt / g) - 1));
    }
    rule("LOCAL VOLATILITY IS DUPIRE'S ON IT", seen >= 40 && local < 0.01);
    const z = 4, touch = M.lsvTouch({ slices: list.slice(0, z).map((e, i) => ({ T: e.T, F: e.forward.F, w: M.sliceCurve(read[i]), q: e.smile.q || null })), S0: 600, T: list[z - 1].T, levels: [{ id: "up", B: 620 }, { id: "dn", B: 570 }], H: 0.2, seed: "SYA103" });
    rule("THE TOUCH MODEL RUNS ON IT AND REPRICES IT", touch.ok === true && touch.reprice.rows.every((r) => Math.abs(r.iv - Math.sqrt(refs[z - 1].w(Math.log(r.K / list[z - 1].forward.F)) / list[z - 1].T)) < 1e-6));
  }
  {
    const map = M.buildVolMap({ ticker: "SYA103", engine: sya.stored, panels: {} }, null, M);
    rule("THE VOLATILITY MAP DRAWS IT", map.rows.length === 8 && map.rows.every((r, i) => r.state === "sound" && r.iv.every((v, j) => v === null || Math.abs(v - Math.sqrt(refs[i].w(map.z[j] * r.sd) / list[i].T)) < 1e-9) && r.iv.filter((v) => v !== null).length >= 12));
    rule("THE GATE PASSES IT, AND THE ENGINE AND THE PAGE GIVE ONE VERDICT", list.every((e, i) => M.smileGate(e.smile).sound && M.sliceGate(sya.fits[i].slice) === M.smileGate(e.smile)));
    const missing = (of) => { const s = sya.fits[3].slice, level = Math.sqrt(refs[3].w(0) / list[3].T); return { ...s, rmseIvPts: 100 * of * level, fitInTwoSided: 0.5, fitInSpread: 0.5 }; };
    rule("A CURVE NINE PER CENT OF ITS LEVEL FROM ITS QUOTES IS WITHHELD BY THE ENGINE TOO, and no structure stands on it: at a seventh of volatility that is a point and a third", Math.sqrt(refs[3].w(0) / list[3].T) < 0.16 && M.sliceGate(missing(0.09)).state === "loose" && M.fitGrade(missing(0.09), true).g === 0 && M.sliceGate(missing(0.07)).sound && M.fitGrade(missing(0.07), true).g === 1);
    rule("AN IDEA MAY STAND ON IT WITH THE TOP FIT GRADE", sya.fits.every((f) => M.fitGrade(f.slice, true).g === 3) && B.SYA103.off.fits.some((f) => M.fitGrade(f.slice, true).g < 3));
    const graded = (twoSided, base = "essvi") => M.engineFacts({ built: [{ ...sya.fits[3], slice: { ...sya.fits[3].slice, base, twoSided } }], spot: sya.spot, asOfDay: WORLD.SYA103.from }).find((f) => f.id.startsWith("move.mad.")).g;
    rule("A FACT READ OFF A CURVE HAS THE TOP GRADE FROM EIGHT TWO-SIDED QUOTES, AND THE SECOND ON FEWER UNLESS THE SLICE BENEATH IS THE EXPIRY'S OWN", graded(8) === 3 && graded(7) === 2 && graded(7, "svi") === 3);
    const grade = (o, wings = true) => { const { g, why } = M.fitGrade({ ...sya.fits[3].slice, base: "essvi", twoSided: 8, fitInTwoSided: 1, fitInSpread: 1, rmseIvPts: 0.2, ...o }, wings); return g + (why ? ":" + why : ""); };
    rule("NOR HAS A STRUCTURE'S FIT: on six or seven two-sided quotes, or with one in five outside, the curve is drawn and the grade stops at two", grade({}) === "3" && grade({ twoSided: 7 }) === "2:fit.few-quotes" && grade({ twoSided: 6 }) === "2:fit.few-quotes" && grade({ twoSided: 7, base: "svi" }) === "3" && grade({ twoSided: 20, fitInTwoSided: 0.75, fitInSpread: 0.85 }) === "2:fit.in-spread");
    const week = B.SYA102.on.stored, plain = B.SYA102.off.stored;
    rule("A SLICE WHOSE WING ALONE WAS BENT SAYS SO ON THE CARD, and the surface counts it apart from the curves", week.expiries[0].smile.method === "curve" && week.expiries.every((e, i) => (e.smile.bent === undefined) === (i > 0)) && week.expiries[0].smile.bent === true && week.surface.curves === 4 && week.surface.bent === 1 && sya.stored.surface.bent === undefined);
    rule("AND IS STILL READ AS WHAT IT WAS: its verdict, its fit and its facts are graded as its slice's are", M.smileGate(week.expiries[0].smile) === M.smileGate(plain.expiries[0].smile) && [0, 1].every((i) => { const on = B.SYA102.on.fits[i].slice, off = B.SYA102.off.fits[i].slice, as = { ...on, bent: true, fitInSpread: off.fitInSpread, rmseIvPts: off.rmseIvPts, fitInTwoSided: off.fitInTwoSided, twoSided: off.twoSided, why: off.why }; return JSON.stringify(M.fitGrade(as, true)) === JSON.stringify(M.fitGrade(off, true)); }) && grade({ bent: true, base: "mixture" }) === "2:fit.mixture" && grade({ bent: true, base: "essvi-interp" }) === "2:fit.essvi-interp" && grade({ bent: true, base: "svi-repaired" }) === "2:fit.repaired" && grade({ bent: true, base: "flat", params: { sigma: 0.2 } }) === "0:fit.withheld.flat" && grade({ bent: true, base: "flat", params: { sigma: 0.2 } }, false) === "2:fit.flat");
    const factOf = (o) => M.engineFacts({ built: [{ ...sya.fits[3], slice: { ...sya.fits[3].slice, ...o } }], spot: sya.spot, asOfDay: WORLD.SYA103.from }).find((f) => f.id.startsWith("move.mad.")).g;
    rule("a fact read off one too", factOf({ base: "essvi" }) === 3 && factOf({ base: "essvi", bent: true }) === 2 && factOf({ base: "svi", bent: true }) === 3);
    const two = B.SYA102.on.fits[1].slice, straddle = (on) => {
      const b = B.SYA102[on], expiry = b.stored.expiries[1].expiry, leg = (type) => ({ type, K: 180, side: 1, qty: 1, expiry });
      const setup = M.labSetup({ asOfMs: b.asOfMs, spot: 180, facts: [], state: null, pLaw: null, levels: null, event: { date: WORLD.SYA102.event, moves: [0.05, -0.04, 0.06, 0.03, -0.07, 0.02, 0.05, -0.03] }, books: [{ fit: b.fits[1], rows: b.rows[1].rows }] });
      return M.priceStructure(setup, { family: "long-straddle", expiry, legs: [leg("C"), leg("P")] });
    }, a = straddle("on"), z = straddle("off");
    rule("A CURVE OVER A REPORT'S TWO-OUTCOME SLICE KEEPS ITS EVENT GRADE, AND MAY BE STOOD ON WHERE THE SLICE COULD NOT", two.method === "curve" && two.base === "mixture" && a.gradeParts.event === 3 && z.gradeParts.event === 3 && a.gradeParts.fit === 3 && z.gradeParts.fit === 0 && Math.abs(a.price.model - 2 * call(two.F, 180, M.sliceTotalVariance(two, Math.log(180 / two.F))) * two.D + (two.F - 180) * two.D) < 2e-4);
    const mix = M.sliceFromSummary(B.SYA102.on.stored.expiries[1]);
    rule("AND IS READ BACK FROM IT", max(grid(-0.3, 0.3, 61).map((k) => Math.abs(M.sliceTotalVariance(mix, k) / M.sliceTotalVariance(two, k) - 1))) < 1e-5);
  }
  {
    let miss = 0, told = 0;
    for (const id of ["SYA101", "SYA103"]) B[id].on.stored.expiries.forEach((e, i) => {
      if (e.smile.method !== "curve") return;
      const r = own(e), f = B[id].on.fits[i], q = M.prepareQuotes({ F: f.forward.F, D: f.forward.D, T: f.T, rows: B[id].on.rows[i].rows }).points.filter((p) => p.ivBid > 0 && p.ivAsk > 0);
      const share = q.filter((p) => { const v = Math.sqrt(r.w(p.k) / e.T); return v >= p.ivBid - 1e-6 && v <= p.ivAsk + 1e-6; }).length / q.length;
      miss = Math.max(miss, Math.abs(share - e.smile.fitInTwoSided), e.smile.twoSided === q.length ? 0 : 1);
      const all = M.prepareQuotes({ F: f.forward.F, D: f.forward.D, T: f.T, rows: B[id].on.rows[i].rows }).points, weight = all.reduce((a, p) => a + p.weight, 0);
      told = Math.max(told, Math.abs(100 * Math.sqrt(all.reduce((a, p) => a + p.weight * (Math.sqrt(r.w(p.k) / e.T) - p.iv) ** 2, 0) / weight) - e.smile.rmseIvPts));
    });
    rule("THE STORED CURVE, AT ITS STORED TIME, LIES INSIDE THE SHARE OF QUOTES THE CARD SAYS", miss <= 0.0125);
    rule("AND MISSES THEIR MIDDLES BY AS MUCH AS IT SAYS, which is the figure the gate reads", told > 0 && told <= 1e-3);
  }
  {
    const e = list[3], broken = [null, [], "x", [-12, 1, 2], e.smile.knots.map((v) => v + 0.5), [e.smile.knots[0]].concat(e.smile.knots.slice(1).map(() => -9000))];
    rule("A CODE THAT CANNOT BE READ FALLS BACK TO THE SLICE BENEATH IT", broken.every((knots) => { const s = M.sliceFromSummary({ ...e, smile: { ...e.smile, knots } }); return s !== null && s.method === e.smile.base && Math.abs(M.sliceTotalVariance(s, -0.03) - refs[3].slice(-0.03)) < 1e-12; }) && M.sliceFromSummary({ ...e, smile: { ...e.smile, base: undefined } }) === null);
  }
  {
    let off = 0, worst = 0, many = 0, uneven = 0, bytes = 0, lost = 0, kept = 0;
    const dated = build(M, "SYA103", M.curveChain, [552, 588, 612]);
    for (const on of [...Object.values(B).map((x) => x.on), dated]) on.stored.expiries.forEach((e, i) => {
      const got = M.readBands(e.bands), rows = on.rows[i].rows, f = on.fits[i], { F, D } = f.forward, sd = e.smile.atmIv * Math.sqrt(e.T);
      const two = M.prepareQuotes({ F: f.forward.F, D: f.forward.D, T: f.T, rows }).points.filter((p) => p.ivBid > 0 && p.ivAsk > 0 && Math.abs(p.k) <= 4 * sd);
      const at = got.map((b) => two.findIndex((p) => p.K === b.K)), gaps = at.slice(1).map((v, j) => v - at[j]), out = two.map((p, j) => (Math.sqrt(M.sliceTotalVariance(f.slice, p.k) / f.T) >= p.ivBid - 1e-9 && Math.sqrt(M.sliceTotalVariance(f.slice, p.k) / f.T) <= p.ivAsk + 1e-9 ? -1 : j)).filter((j) => j >= 0);
      many = Math.max(many, got.length); bytes = Math.max(bytes, JSON.stringify(e.bands).length);
      if (two.length > 32 && out.length <= 30) { lost += out.length; kept += out.filter((j) => at.includes(j)).length; }
      if (at.includes(-1) || got.length !== Math.min(32, two.length) || at[0] !== 0 || at[at.length - 1] !== two.length - 1 || gaps.some((g) => g < 1 || g > Math.max(1, Math.ceil((two.length - out.length - 1) / (31 - out.length))))) uneven++;
      if (on !== dated) for (const [j, b] of got.entries()) {
        const sides = at[j] < 0 ? [] : rows.filter((r) => r.K === b.K && two[at[j]].types.includes(r.type) && r.bid > 0);
        if (!sides.length) { off++; continue; }
        const mean = (f) => sides.reduce((a, r) => a + volOf(F, b.K, on.fits[i].T, f(r) / D - Math.max(0, r.type === "P" ? b.K - F : F - b.K)), 0) / sides.length;
        worst = Math.max(worst, Math.abs(b.lo - mean((r) => r.bid)), Math.abs(b.hi - mean((r) => r.ask)));
      }
    });
    rule("EACH EXPIRY CARRIES ITS QUOTES: the volatility of the bid and of the ask, to a hundredth of a point", off === 0 && worst < 6e-5);
    rule("ALL OF THEM UP TO THIRTY-TWO, AND PAST THAT THIRTY-TWO EVENLY CHOSEN FROM END TO END, IN UNDER 420 BYTES", many === 32 && uneven === 0 && bytes < 420);
    rule("AND EVERY QUOTE THE CURVE MISSES IS AMONG THEM, so what the words count can be seen", lost >= 9 && kept === lost);
    const row = Array.from({ length: 101 }, (_, i) => ({ K: 50 + i, k: Math.log((50 + i) / 100), ivBid: 0.2, ivAsk: 0.21 })), seen = (missed) => M.readBands(M.packBands(row, 1, (p) => missed(p.K - 50))).map((b) => b.K - 50), four = seen((i) => [0, 7, 8, 41].includes(i)), most = seen((i) => i % 2 === 0);
    rule("WHERE MOST ARE MISSED THE THIRTY-TWO ARE EVENLY CHOSEN AGAIN", [0, 7, 8, 41].every((i) => four.includes(i)) && [four, most].every((l) => l.length === 32 && new Set(l).size === 32 && l.every((i, j) => j === 0 || i > l[j - 1]) && l[31] === 100) && most.every((i, j) => i === Math.round(j * 100 / 31)));
    const code = list[3].bands, bad = [null, "x", {}, { ...code, b: code.b.slice(1) }, { ...code, w: code.w.map((v, i) => (i === 4 ? -1 : v)) }, { ...code, k: code.k.map((v, i) => (i === 4 ? 0 : v)) }, { k: [], b: [], w: [] }, { ...code, b: code.b.map((v, i) => (i === 2 ? null : v)) }];
    const p = (K, ivBid, ivAsk) => ({ K, k: Math.log(K / 100), ivBid, ivAsk }), few = M.readBands(M.packBands([p(95, null, 0.3), p(97.5, 0.21, null), p(100, 0, 0.3), p(102.5, 0.2, 0.25), p(105, 0.3, 0.2), p(900, 0.2, 0.3)], 0.1));
    rule("A QUOTE WITH NO VOLATILITY ON ONE SIDE HAS NO BAND, nor has a crossed one or one past four standard deviations", JSON.stringify(few.map((b) => [b.K, +b.lo.toFixed(4), +b.hi.toFixed(4)])) === "[[102.5,0.2,0.25]]");
    rule("AND A CODE THAT CANNOT BE READ IS NO QUOTES, never a band at zero", bad.every((c) => M.readBands(c).length === 0) && M.packBands([], 0.1) === null);
  }
  {
    const flat = list.map((e) => ({ ...e, smile: { ...e.smile, method: e.smile.base, knots: undefined, base: undefined } })), desk = M.deskSmiles(list), was = M.deskSmiles(flat);
    rule("THE DESK STILL GETS THE SHAPE IT MOVES BETWEEN CONTRACTS", desk.length === 8 && JSON.stringify(desk) === JSON.stringify(was) && !/knots|bands/.test(JSON.stringify(desk)));
    const read = (expiries) => M.contractFit({ expiry: list[4].expiry, asOfMs: sya.asOfMs, spot: 600, rate: 0.04, q: 0.012, row: { K: 610, type: "C", bid: 14.2, ask: 14.3 }, expiries }), a = read(list), b = read(flat), c = read(desk);
    rule("AND PRICES A LIVE CONTRACT WITH IT", a.slice.origin === "card-shape" && a.slice.shapeFrom === list[4].expiry && JSON.stringify(a.slice) === JSON.stringify(b.slice) && JSON.stringify(a.slice) === JSON.stringify(c.slice));
  }
  {
    const e = list[4], K = [590, 615], r = M.repriceStructure({ engine: sya.stored, expiry: e.expiry, legs: [{ type: "C", k: K[0], side: 1, qty: 1 }, { type: "C", k: K[1], side: -1, qty: 1 }] }), c = K.map((k) => e.forward.D * call(e.forward.F, k, refs[4].w(Math.log(k / e.forward.F))));
    rule("A STRUCTURE IS REPRICED ON IT IN THE BROWSER", !!r && Math.abs(r.model - (c[0] - c[1])) < 2e-4);
  }
  return bad;
}

const pristine = await loadLinked(ROOTS), BLOCKS = blocks(pristine);
assert.deepEqual(battery(pristine, BLOCKS), [], "EVERY READER READS THE STORED CURVE");
let rules = asked;

const PLANTS = [
  ["the card stores no knots", { [ENGINE]: [["...(slice.method === \"curve\" ? { base: slice.base, ...(slice.bent ? { bent: true } : {}), knots: slice.knots } : {}), ", ""]] }],
  ["the card stores its time to four places", { [ENGINE]: [["T: input.curve ? roundTo(e.T, 7) : rv(e.T),", "T: rv(e.T),"]] }],
  ["the card rounds the slice further than the curve was fitted to", { [ENGINE]: [["    params: storedParams(slice),\n", "    params: Object.fromEntries(Object.entries(storedParams(slice)).map(([k, v]) => [k, roundTo(v, 6)])),\n"]] }],
  ["the quotes stored with the switch off", { [ENGINE]: [["  const bands = curve ? packBands(", "  const bands = true ? packBands("]] }],
  ["the ask stored as a level and read as a width", { [BANDS]: [["    out.w.push(Math.round(p.ivAsk / BANDS.UNIT) - bid);", "    out.w.push(Math.round(p.ivAsk / BANDS.UNIT));"]] }, true],
  ["a quote with no bid given a band", { [BANDS]: [["fin(p.ivBid) && p.ivBid > 0 && ", ""]] }, true],
  ["the quotes nearest the lowest strike only", { [BANDS]: [["  if (two.length <= BANDS.MAX) return two;\n", "  return two.slice(0, BANDS.MAX);\n"]] }, true],
  ["the quotes chosen by a whole-number step", { [BANDS]: [["(_, i) => list[Math.round(i * (list.length - 1) / (room - 1))]);", "(_, i) => list[i * Math.ceil(list.length / room)]).filter(Boolean);"]] }, true],
  ["the missed quotes left to chance", { [BANDS]: [["const out = two.filter(missed);", "const out = [];"]] }, true],
  ["the engine names no quote its curve misses", { [ENGINE]: [["|| 0), missed) : null;", "|| 0)) : null;"]] }, true],
  ["the missed quotes put before the others", { [BANDS]: [["BANDS.MAX - out.length)].sort((a, b) => a.k - b.k);", "BANDS.MAX - out.length)];"]] }, true],
  ["the quotes' volatilities rounded to a tenth of a point", { [BANDS]: [["UNIT: 1e-4", "UNIT: 1e-3"]] }, true],
  ["a strike read as the one before it", { [BANDS]: [["out.push({ K: at / BANDS.PLACES,", "out.push({ K: (at - Math.round(k[i] * BANDS.PLACES)) / BANDS.PLACES,"]] }],
  ["a band of negative width drawn", { [BANDS]: [["!(b[i] > 0) || !(w[i] >= 0) || ", "!(b[i] > 0) || "]] }],
  ["the engine takes the curves and prices on the slices", { [ENGINE]: [["return expiryFromFit({ ...e, slice });\n  });\n  if (!surface", "return e;\n  });\n  if (!surface"]] }],
  ["the curve taken without being asked", { [CARD]: [["rank: input.rank, curve: input.curve,", "rank: input.rank, curve: curveChain,"], ["export const QUANT_CARD_VERSION", "import { curveChain } from \"./flows-quant-curve-chain.js\";\nexport const QUANT_CARD_VERSION"]] }, true],
  ["the engine's grade does not know the curve", { [ENGINE]: [[" || method === \"curve\") {\n    if ((fis", ") {\n    if ((fis"]] }],
  ["the reader takes the slice beneath the curve", { [CARD]: [["  return curveSpline(slice) ? slice : curveBase(slice);", "  return curveBase(slice);"]] }],
  ["the reader gives nothing for a code it cannot read", { [CARD]: [["  return curveSpline(slice) ? slice : curveBase(slice);", "  return curveSpline(slice) ? slice : null;"]] }],
  ["the density stands on the slice", { [DENSITY]: [["  const [w, w1, w2] = sliceAt(s, k, AT);", "  const [w, w1, w2] = sliceAt(curveBase(s) || s, k, AT);"], ["import { asSlice, sliceAt,", "import { asSlice, curveBase, sliceAt,"]] }],
  ["the chance stands on the slice", { [DENSITY]: [["  const [w, w1] = sliceAt(s, k, AT);", "  const [w, w1] = sliceAt(curveBase(s) || s, k, AT);"], ["import { asSlice, sliceAt,", "import { asSlice, curveBase, sliceAt,"]] }],
  ["options priced on the slice", { [SMILE]: [["  return black76(s.F, 1, K, volOf(s, Math.log(K / s.F)), s.T, \"C\");", "  return black76(s.F, 1, K, volOf(curveBase(s) || s, Math.log(K / s.F)), s.T, \"C\");"]] }],
  ["the curve's slope is its slice's", { [SMILE]: [["  if (s.method === \"curve\") { const sp = curveSpline(s); return sp ? splineAt(sp, k, out) : null; }\n", "  if (s.method === \"curve\") { const sp = curveSpline(s); if (!sp) return null; splineAt(sp, k, out); const v = out[0], p = sliceSvi(curveBase(s)); if (p) sviAt(p, k, out); out[0] = v; return out; }\n"]] }],
  ["the local volatility with a slope of zero", { [DUPIRE]: [["{ w: v.w, w1: v.w1, w2: v.w2 }", "{ w: v.w, w1: 0, w2: v.w2 }"]] }],
  ["a fact on any curve has the top grade", { [CARD]: [["  if (ownFit(slice) && !slice.why &&", "  if ((slice.method === \"svi\" || slice.method === \"curve\") && !slice.why &&"]] }],
  ["the curve's line asked of an index's slices", { [GATE]: [["judgedAs(smile) === \"curve\" ? fin(smile.atmIv) : null;", "fin(smile && smile.atmIv);"]] }],
  ["a curve on six or seven quotes has the top fit grade", { [ENGINE]: [["return method !== \"curve\" || ownFit(slice) ? { g: 3, why: null }", "return true ? { g: 3, why: null }"]] }],
  ["a bent wing not marked on the card", { [ENGINE]: [["...(slice.bent ? { bent: true } : {}), knots: slice.knots", "knots: slice.knots"]] }],
  ["a bent wing counted as a curve", { [ENGINE]: [["taken.set(e.expiry, slice.bent === true);", "taken.set(e.expiry, false);"]] }],
  ["a bent wing graded as a curve", { [ENGINE]: [["  const method = judgedAs(slice);\n", "  const method = slice.method;\n"]] }],
  ["the engine's gate not told of the bent wing", { [ENGINE]: [["method: slice.method, base: slice.base, bent: slice.bent, params", "method: slice.method, params"]] }],
  ["a curve's miss stored ten times too small", { [FIT]: [["rmseIvPts: st.rmseIv === null ? null : st.rmseIv * 100,", "rmseIvPts: st.rmseIv === null ? null : st.rmseIv * 10,"]] }, true],
  ["the engine's gate does not know the level", { [ENGINE]: [[", atmIv: rv(sliceVolK(slice, 0)),\n    });", ",\n    });"]] }],
  ["the gate does not know the curve", { [GATE]: [["\"svi-af\": 7, curve: 6 }", "\"svi-af\": 7 }"]] }],
  ["the desk loses the expiries that hold a curve", { [PREMIUM]: [["const method = smile && smile.method === \"curve\" ? smile.base : smile && smile.method;", "const method = smile && smile.method;"]] }],
  ["a live contract finds no shape beside a curve", { [CARD]: [["if (!smile || !isRawSvi(shapeOf(smile)) || !smile.params) return null;", "if (!smile || !isRawSvi(smile.method) || !smile.params) return null;"]] }],
  ["the nearest smile skips the expiries that hold a curve", { [CARD]: [["!e.smile || !isRawSvi(shapeOf(e.smile))) continue;", "!e.smile || !isRawSvi(e.smile.method)) continue;"]] }],
  ["the event's shape lost under the curve", { [SMILE]: [["(slice.method === \"curve\" ? slice.base : slice.method)", "slice.method"]] }],
  ["the surface does not say how many curves it holds", { [ENGINE]: [["flat: surface.flat.filter((x) => taken.get(x) !== false), curves: taken.size - bent,", "flat: surface.flat.filter((x) => taken.get(x) !== false),"]] }],
];
{
  const M = await loadLinked(ROOTS, Object.fromEntries([ENGINE, SMILE, CARD, DENSITY, DUPIRE, GATE, PREMIUM, BANDS].map((file) => [file, []])), 900);
  assert.deepEqual(battery(M, blocks(M)), [], "an unchanged copy, loaded the way a planted build is, passes: a planted build fails for its own change");
}
const only = process.env.CURVE_PLANT ? new RegExp(process.env.CURVE_PLANT) : null;
for (const [name, transforms, whole] of PLANTS) {
  if (only && !only.test(name)) continue;
  let found;
  const M = await loadLinked(ROOTS, transforms, ++planted), rebuild = whole || transforms[ENGINE] || transforms[SMILE];
  try { found = battery(M, rebuild ? blocks(M) : BLOCKS, !process.env.CURVE_SHOW); } catch (e) { found = Array.isArray(e) ? e : ["crashed: " + String(e && e.message).slice(0, 120)]; }
  assert.ok(found.length > 0, "PLANTED WRONG BUILD FAILS: " + name + " (nothing was reported)");
  if (process.env.CURVE_SHOW) console.log("  " + name + " -> " + found.map((x) => x.slice(0, 90)).join(" | "));
}
{
  const ROOT = new URL("../", import.meta.url), sources = ["shared", "server", "scripts", "assets/js"].flatMap((dir) => readdirSync(new URL(dir + "/", ROOT), { recursive: true }).filter((f) => /\.m?js$/.test(f) && !f.endsWith(".bundle.js")).map((f) => dir + "/" + f));
  const readsParameters = /\b(?:sviW[12]?|ssviToSvi|isRawSvi)\b|[[,]\s*"svi-repaired"/, knowsTheCurve = /"curve"|\bcurve: [\d[]|\bshapeOf\b/;
  const strays = (files) => files.filter(([name, src]) => !/flows-quant-(?:smile|essvi)\.js$|^scripts\/eval-/.test(name) && readsParameters.test(src) && !knowsTheCurve.test(src)).map(([name]) => name);
  const tree = sources.map((f) => [f, readFileSync(new URL(f, ROOT), "utf8")]), seen = tree.filter(([, src]) => readsParameters.test(src)).length;
  assert.ok(tree.length > 200 && seen >= 5, `the scan reads the tree (${tree.length} files, ${seen} of them name the parameters)`);
  assert.deepEqual(strays(tree), [], "A MODULE THAT READS A SMILE'S OWN PARAMETERS KNOWS THE CURVE TOO, or it drops the expiries that hold one: read them through sliceAt or curveSpline");
  const bare = [["shared/field.js", 'const q = smile.method === "ssvi" ? ssviToSvi(p) : isRawSvi(smile.method) ? p : null;'], ["shared/pack.js", 'const SVI = new Set(["svi", "svi-repaired", "svi-af", "essvi"]);']];
  assert.deepEqual(strays(bare), bare.map(([name]) => name), "and a module that reads them alone is named");
  assert.deepEqual(strays(bare.map(([name, src]) => [name, src + ' if (smile.method === "curve") return own;'])), [], "until it knows the curve");
  rules += 4;
}
console.log(`✓ flows-curve-readers: ${rules} assertions, ${planted} planted wrong builds each failed: the stored curve and its quotes through the engine, the card, the density, the desk, the gate, local volatility, the touch model, the volatility map and the browser's repricer, against a spline and prices the test computes itself`);
