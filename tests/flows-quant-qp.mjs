import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadMutated } from "./truth/mutants.mjs";

const LEAF = "shared/flows-quant-qp.js";
const FIX = JSON.parse(readFileSync(new URL("./fixtures-curve.json", import.meta.url), "utf8"));
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

let seed = 20261222;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-300)) * Math.cos(2 * Math.PI * rnd());

function drawn() {
  const n = 5 + Math.floor(rnd() * 50), p = 4, w = p + 1, H = new Float64Array(n * w), g = new Float64Array(n), rows = [];
  for (let q = 0; q < n + 6; q++) {
    const at = Math.floor(rnd() * (n - 3)), a = [gauss(), gauss(), gauss(), gauss()];
    for (let i = 0; i < 4; i++) for (let j = 0; j <= i; j++) H[(at + i) * w + p + j - i] += a[i] * a[j];
  }
  for (let i = 0; i < n; i++) { H[i * w + p] += 0.05; g[i] = gauss(); }
  for (let q = 0; q < 3 * n; q++) rows.push([Math.floor(rnd() * (n - 2)), [gauss(), gauss(), gauss()], -0.3 + 0.8 * gauss(), Math.exp(Math.log(0.5) + rnd() * Math.log(2000))]);
  return { n, p, H, g, rows };
}

const storeOf = (M, rows, capacity = 2, width = 1) => { const s = M.rowStore(capacity, width); for (const [at, v, b, c] of rows) s.add(v.map((_, e) => at + e), v, v.length, b, c); return s; };

function certificate({ n, p, H, g, rows }, sol) {
  const w = p + 1, grad = Array.from(g, (v) => -v);
  for (let i = 0; i < n; i++) for (let j = Math.max(0, i - p); j <= i; j++) { const h = H[i * w + p + j - i]; grad[i] += h * sol.y[j]; if (j < i) grad[j] += h * sol.y[i]; }
  let worst = 0;
  rows.forEach(([at, v, b, c], r) => {
    const l = sol.price[r], room = v.reduce((s, a, e) => s + a * sol.y[at + e], 0) - b;
    v.forEach((a, e) => { grad[at + e] -= l * a; });
    worst = Math.max(worst, -l, l - c, l * Math.max(room, 0) / Math.max(1, c), (c - l) * Math.max(-room, 0) / Math.max(1, c));
  });
  const scale = Math.max(1, ...rows.map((r) => r[3]));
  return Math.max(worst, Math.max(...grad.map(Math.abs)) / scale);
}

function battery(M) {
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  let far = 0, priced = 0;
  for (const q of FIX.programmes) {
    const w = q.p + 1, H = new Float64Array(q.n * w);
    q.H.forEach((row, i) => row.forEach((v, e) => { H[i * w + q.p + e - (row.length - 1)] = v; }));
    const sol = M.solveQp({ n: q.n, p: q.p, H, g: Float64Array.from(q.g), rows: storeOf(M, q.rows).rows, tol: 1e-9 });
    if (!sol.ok) { far = Infinity; continue; }
    q.y.forEach((v, i) => { far = Math.max(far, Math.abs(v - sol.y[i])); });
    q.price.forEach((v, r) => { priced = Math.max(priced, Math.abs(v - sol.price[r]) / Math.max(1, q.rows[r][3])); });
  }
  rule("THE MINIMISER EQUALS THE ONE CERTIFIED IN 40-DIGIT ARITHMETIC ON TWELVE PROGRAMMES", FIX.programmes.length === 12 && far < 1e-6);
  rule("AND SO DO THE PRICES OF ITS ROWS", priced < 1e-5);
  seed = 20261222;
  let worst = 0, failed = 0, most = 0;
  for (let i = 0; i < 400; i++) {
    const q = drawn(), sol = M.solveQp({ ...q, rows: storeOf(M, q.rows, 256, 4).rows });
    if (!sol.ok) { failed++; continue; }
    worst = Math.max(worst, certificate(q, sol) / (2 * q.rows.length)); most = Math.max(most, sol.iterations);
  }
  rule("FOUR HUNDRED RANDOM PROGRAMMES ALL SETTLE", failed === 0);
  rule("AND EACH ANSWER CARRIES ITS PROOF: THE GRADIENT, THE PRICES AND THE SLACKS MEET THE OPTIMALITY CONDITIONS WITHIN THE STATED TOLERANCE A ROW (" + worst.toExponential(1) + ")", worst <= M.QP_LINES.TOL);
  rule("WITHIN THIRTY STEPS", most <= 30);
  {
    const n = 9, p = 3, w = p + 1, full = Array.from({ length: n }, () => new Array(n).fill(0)), H = new Float64Array(n * w);
    for (let i = 0; i < n; i++) for (let j = Math.max(0, i - p); j <= i; j++) { const v = i === j ? 6 + i : 1 / (1 + i - j); H[i * w + p + j - i] = v; full[i][j] = full[j][i] = v; }
    const x = Array.from({ length: n }, (_, i) => Math.sin(i + 1)), b = Float64Array.from(full.map((r) => r.reduce((s, v, j) => s + v * x[j], 0)));
    const free = M.solveQp({ n, p, H, g: b, rows: M.rowStore(1, 1).rows });
    rule("WITH NO ROWS THE ANSWER IS THE LINEAR SOLVE", free.ok && x.every((v, i) => Math.abs(v - free.y[i]) < 1e-12));
    const L = H.slice(), y = b.slice();
    rule("THE BANDED FACTOR AND SOLVE REPRODUCE A KNOWN VECTOR", M.bandCholesky(L, n, p) === true && Array.from(M.bandSolve(L, n, p, y)).every((v, i) => Math.abs(v - x[i]) < 1e-12));
  }
  {
    const one = (rows, g = 0) => M.solveQp({ n: 1, p: 0, H: Float64Array.from([1]), g: Float64Array.from([g]), rows: storeOf(M, rows).rows, tol: 1e-10 });
    const clash = one([[0, [1], 1, 50], [0, [-1], 1, 3]]);
    rule("TWO ROWS THAT CONTRADICT EACH OTHER ARE SETTLED BY PRICE, NOT REFUSED", clash.ok && Math.abs(clash.y[0] - 1) < 1e-6);
    const cheap = one([[0, [1], 1, 0.4]]);
    rule("A ROW CHEAPER THAN ITS PULL IS BROKEN AND PAID FOR", cheap.ok && Math.abs(cheap.y[0] - 0.4) < 1e-6 && Math.abs(cheap.price[0] - 0.4) < 1e-6 && Math.abs(cheap.short[0] - 0.6) < 1e-6);
    const slack = one([[0, [1], -2, 9]], 0.5);
    rule("A ROW THAT HOLDS ANYWAY COSTS NOTHING", slack.ok && Math.abs(slack.y[0] - 0.5) < 1e-6 && Math.abs(slack.price[0]) < 1e-6);
  }
  {
    const s = storeOf(M, [[0, [1, 2, 3], 4, 5], [2, [6], 7, 8]]);
    s.cut(1); s.add([1, 2], [9, 10], 2, 11, 12);
    const R = s.rows;
    rule("ROWS CUT FROM THE STORE ARE GONE AND THE NEXT ONES TAKE THEIR PLACE", R.m === 2 && R.ptr[1] === 3 && R.ptr[2] === 5 && R.val[3] === 9 && R.idx[4] === 2 && R.rhs[1] === 11 && R.cost[1] === 12);
  }
  {
    const base = () => ({ n: 2, p: 1, H: Float64Array.from([0, 1, 0, 1]), g: Float64Array.from([0, 0]), rows: storeOf(M, [[0, [1, 1], 1, 2]]).rows });
    const wrong = [{ ...base(), n: 0 }, { ...base(), g: Float64Array.from([0, NaN]) }, { ...base(), H: Float64Array.from([0, NaN, 0, 1]) }, { ...base(), p: 0 },
      { ...base(), rows: storeOf(M, [[0, [1, NaN], 1, 2]]).rows }, { ...base(), rows: storeOf(M, [[0, [1, 1], NaN, 2]]).rows }, { ...base(), rows: storeOf(M, [[0, [1, 1], 1, Infinity]]).rows }, { ...base(), rows: storeOf(M, [[0, [1, 1], 1, 0]]).rows }];
    rule("A PROGRAMME THAT IS NOT ONE IS REFUSED AS SUCH, WITH NO ANSWER", wrong.every((q) => { let r; try { r = M.solveQp(q); } catch { return false; } return r.ok === false && r.why === "input" && r.y === null; }) && M.solveQp(base()).ok);
    const flat = M.solveQp({ n: 2, p: 1, H: Float64Array.from([0, 0, 0, 0]), g: Float64Array.from([1, 1]), rows: M.rowStore(1, 1).rows });
    rule("A PROGRAMME WITH NO CURVATURE IS REFUSED AS SINGULAR", flat.ok === false && flat.why === "singular" && typeof M.QP_WHY[flat.why] === "string");
    seed = 5;
    const q = drawn(), few = M.solveQp({ ...q, rows: storeOf(M, q.rows).rows, maxIt: 2 });
    rule("A PROGRAMME STOPPED BEFORE ITS TOLERANCE SAYS SO AND GIVES NO ANSWER", few.ok === false && few.why === "iterations" && few.y === null);
  }
  return bad;
}

ok(FIX.provenance.sha256 === createHash("sha256").update(readFileSync(new URL("./gen-curve-fixtures.py", import.meta.url))).digest("hex"), "the fixture was written by the committed generator");
ok(/^\d/.test(FIX.provenance.scipy) && /^\d/.test(FIX.provenance.mpmath), "and names the versions it was written with");
const base = battery(await loadMutated(LEAF));
assert.deepEqual(base, [], "THE SOLVER PASSES EVERY RULE");
checks += 16;

const PLANTS = [
  ["the price of a broken row never capped", [["      else if (dl[r] > 0) a = Math.min(a, v[r] / dl[r]);\n", ""]]],
  ["the rows pull the wrong way", [["    addTransposed(rows, l, -1, rd);", "    addTransposed(rows, l, 1, rd);"]]],
  ["a tolerance a thousand times loose", [["  TOL: 1e-7,", "  TOL: 1e-3,"], ["const met = (q) => q.mu <= tol && q.primal <= tol && q.dual <= tol;", "const met = (q) => q.mu <= tol * 1e4 && q.primal <= tol * 1e4 && q.dual <= tol * 1e4;"]]],
  ["every row priced alike", [["      cost[m] = price;", "      cost[m] = Math.min(price, 1);"]]],
  ["the right-hand side ignored", [["    const slack = Ay[r] - rhs[r];", "    const slack = Ay[r];"], ["      off[r] = Ay[r] + t[r] - rhs[r] - s[r];", "      off[r] = Ay[r] + t[r] - s[r];"]]],
  ["the shortfall left out of the row", [["      off[r] = Ay[r] + t[r] - rhs[r] - s[r];", "      off[r] = Ay[r] - rhs[r] - s[r];"]]],
  ["an answer given at the step limit", [["  return met(q) ? {", "  return true ? {"]]],
  ["the band one entry short in the factor", [["from = lo > j - p ? lo : j - p;", "from = lo > j - p + 1 ? lo : j - p + 1;"]]],
  ["the band one entry short in the solve", [["    let s = b[i];\n    for (let k = lo; k < i; k++) s -= L[ri + k] * b[k];", "    let s = b[i];\n    for (let k = lo + 1; k < i; k++) s -= L[ri + k] * b[k];"]]],
  ["a cut that keeps the old entries", [["    cut(count) { m = count; nz = ptr[count]; },", "    cut(count) { m = count; },"]]],
  ["the store that forgets on growing", [["const to = new from.constructor(size); to.set(from); return to;", "return new from.constructor(size);"]]],
  ["figures that are not finite let through", [["  if (!usable({ n, p, H, g, rows, start })) return fail(\"input\");", "  if (!(n > 0)) return fail(\"input\");"]]],
  ["a step to the very edge", [["  STEP: 0.995,", "  STEP: 1,"]]],
  ["no centring", [["    aim(free * free, left * left * left * q.mu);", "    aim(0, 0);"]]],
];
for (const [name, transforms] of PLANTS) {
  let bad;
  try { bad = battery(await loadMutated(LEAF, transforms, { salt: ++planted })); } catch (e) { bad = ["crashed: " + String(e.message).slice(0, 100)]; }
  assert.ok(bad.length > 0, "PLANTED WRONG BUILD FAILS: " + name + " (nothing was reported)");
  if (process.env.QP_SHOW) console.log("  " + name + " -> " + bad.join(" | "));
}
console.log(`✓ flows-quant-qp: ${checks} assertions, ${planted} planted wrong builds each failed: the elastic quadratic programme against twelve solutions certified in 40-digit arithmetic, 400 random programmes each with its optimality conditions checked, contradictions settled by price, and every refusal`);
