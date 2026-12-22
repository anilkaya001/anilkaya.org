import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { apart } from "./lib/film-apart.mjs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";

const FILM = "var";
const picks = (own, n) => { const r = own.light.rng(own.film.SEED + " again"), m = own.film.T - 1; return Array.from({ length: n * m }, () => r.int(m)); };
if (process.argv.includes("--dump")) {
  const own = bootFilm(FILM), d = own.film.data;
  await new Promise((done) => process.stdout.write(JSON.stringify({ y: [...d.y], h: own.film.H, draws: 1000, picks: picks(own, 1000) }), done));
  process.exit(0);
}

const want = JSON.parse(readFileSync(new URL("fixtures-film-var.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-b-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own, whole = false) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, d = own.film.data, w = want, F = own.light.F, { fixed, signed, pct } = own.light, H = own.film.H, all = (p, q, e = 1e-9) => p.length === q.length && Array.from(p).every((v, i) => near(v, q[i], e));
  t(digest(d.y, 2) === w.data && d.rows.length === 160, "the hundred and sixty quarters on the screen are the ones the reference was computed from");
  t(all(d.est.c, w.c) && all(d.est.A.flat(), w.A.flat()), "constants and weights are the least squares fit of statsmodels");
  t(all(d.est.P.flat(), w.P.flat()), "one standard deviation of each surprise, in the order output, prices, rate");
  t(all([0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => d.est.P[i].reduce((s, v, k) => s + v * d.est.P[j][k], 0))), w.S.flat()), "and they make up the covariance of the surprises, divided by the degrees of freedom");
  t(Math.max(...w.moduli) < 1, "the fitted system comes to rest");
  t(all(d.R, w.irf.flat()), "every ripple at every quarter");
  t(all(d.S, w.shares.flat()), "every share of every forecast error");
  t(all(d.echoes, w.echoes) && d.best === w.echoes.indexOf(Math.max(...w.echoes)), "the correlations of output with the later rate, and the best of them");
  t(all(d.known, w.known), "what the past explains, by series");
  t(d.low === w.low, "the quarter in which output is lowest");
  const col = (r) => [0, 1, 2].flatMap((i) => Array.from({ length: H + 1 }, (_, h) => r[h * 9 + i * 3 + 2]));
  t(w.first.every((r, k) => all(col(d.draws(3)[k]), r, 1e-8)), "a history re-made from the same surprises gives the ripple statsmodels fits to it");
  const at = [0, 9, 19, 29, 38];
  for (const [m, k] of [["25", 0], ["1000", 5]]) t(w.fans[m].every((row, c) => row.every((v, q) => near(d.fan(k)[c * 39 + at[q]], v, 1e-6))), `the band of ${m} refits is numpy's, quarter by quarter`);
  const spread = (ms) => { const pen = own.draw("band", SIZES.desk, ms), g = pen.groups.get("fan0").at, n = g.length / 39, y = (q) => pen.f[g[q * n + 9 * n / H] * F + 1]; return y(0) - y(38); }, full = (k) => d.fan(k)[9 * 39 + 38] - d.fan(k)[9 * 39], count = (ms) => own.text("band", ms).figure;
  t(own.pic("band").drive.go.slice(1).every(([ms, k]) => count(ms) === fixed(own.film.MARKS[k]) && near(spread(ms) / spread(9500), full(k) / full(5), 1e-3)), "whenever the count rests, the band is made of that many refits");
  t(Array.from({ length: 48 }, (_, i) => i * 200).every((ms) => spread(ms) < 0.05 || count(ms) !== "0"), "no band stands open while the count still says zero");
  t(d.agree() === w.below && own.text("band").say.startsWith("For the first " + w.below + " quarters") && own.text("band").figure === "1,000", "the band stays below zero for as long as the sentence says");
  for (const q of [0, 3, 9, 24]) { const l = own.text("band", undefined, { q }), row = w.fans["1000"][q]; t(l.figure === signed(w.irf[q][2], 2) && l.say.includes(fixed(row[0], 2) + " and " + fixed(row[4], 2)), `the band read at quarter ${q}`); }
  for (let k = 0; k <= 12; k++) t(own.text("series", undefined, { lag: k }).figure === fixed(w.echoes[k], 2), `slid by ${k} quarters it prints their correlation`);
  { const l = own.text("series"); t(l.figure === fixed(Math.max(...w.echoes), 2) && l.say.includes("fit best " + d.best + " quarters"), "at rest the best fit is printed"); }
  for (const q of [d.spot, d.spot - 4, d.spot + 2]) { const l = own.text("surprise", undefined, { q }), g = w.forecast[q - 1], y = d.rows[q][0]; t(l.figure === signed(y - g, 2) && l.say.includes("promised " + fixed(g, 2)) && l.say.includes("came in at " + fixed(y, 2)) && l.kind.includes("quarter " + (q + 1)), `the surprise of quarter ${q + 1}`); }
  { const s = own.at("surprise"), r = d.rows[s.t - 1]; t(near(s.sum[0], w.c[0]) && [0, 1, 2].every((i) => near(s.sum[i + 1] - s.sum[i], w.A[0][i] * r[i])) && near(s.sum[3], w.forecast[s.t - 1]), "the three parts add up to the forecast"); const mid = own.text("surprise", 1700 + 5200 * 5 / 8 + 1); t(/Promised/.test(mid.kind) && Math.abs(Number(mid.figure.replace("\u2212", "-")) - s.sum[2]) < 0.006, "and the figure counts them as they come"); }
  for (const pull of [-1.6, -0.7, 0.4, 1]) { const l = own.text("shock", undefined, { pull }), v = w.irf.map((r) => r[2] * pull), far = v.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0); t(l.figure === signed(far, 2) && l.say.includes(fixed(Math.abs(pull * w.P[2][2]), 2)) && l.say.includes(w.low + " quarters later") && (pull < 0 ? /highest/ : /lowest/).test(l.say), `a pull of ${pull} standard deviations`); }
  for (let h = 1; h <= H; h++) {
    const l = own.text("shares", undefined, { q: h }), r = w.shares[h - 1].slice(0, 3).map((v) => v * 100), base = r.map((v) => Math.floor(v + 1e-9)), sums = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => base.map((v, i) => v + ((k >> i) & 1))).filter((v) => v[0] + v[1] + v[2] === 100);
    const least = sums.map((v) => [v.reduce((s, x, i) => s + (x - r[i]) ** 2, 0), v]).sort((a, b) => a[0] - b[0])[0][1], said = [...(l.note.match(/(\d+)%/g) || []).slice(0, 2), l.figure].map((v) => parseInt(v, 10));
    t(h === 1 ? /None of it/.test(l.say) && r[2] < 1e-10 && l.figure === "0%" : /That much/.test(l.say) && said.join() === least.join() && said[0] + said[1] + said[2] === 100 && own.pic("shares").touch.text(l.s).endsWith(l.figure), `the shares ${h} quarters ahead are whole numbers that make 100: ${said} for ${r.map((v) => v.toFixed(2))}`);
  }
  for (const size of ["phone", "desk", "wide"]) {
    const box = SIZES[size], pen = own.draw("shares", box), get = (p, g) => p.groups.get(g).at.map((i) => Array.from(p.f.subarray(i * F, i * F + 5)));
    for (let i = 0; i < 3; i++) { const parts = [0, 1, 2].map((j) => get(pen, "part" + i + j)), tall = parts[0].map((m, k) => parts.reduce((s, p) => s + p[k][1] - p[k][3], 0)); t(tall.every((v) => Math.abs(v - tall[0]) < 0.02) && parts[0].every((m, k) => Math.abs(parts[1][k][1] - m[3]) < 0.01 && Math.abs(parts[2][k][1] - parts[1][k][3]) < 0.01), `${size}: the shares of wall ${i + 1} stand on each other and fill it`); t([0, 1, 2].every((j) => near((parts[j].at(-1)[1] - parts[j].at(-1)[3]) / tall[0], w.shares[H - 1][i * 3 + j], 1e-4)), `${size}: and end at the shares of quarter 24`); }
    const shock = own.draw("shock", box), string = get(shock, "s0"), base = get(shock, "fret")[0][1], K = (base - string[0][1] - (base - Math.max(...string.map((m) => m[1])))) / w.irf[w.low][2] * -1;
    t(string.length === 159 && K > 0 && Math.abs((base - string.at(-1)[3]) / (base - Math.max(...string.map((m) => m[1]))) - w.irf[H][2] / w.irf[w.low][2]) < 0.02, `${size}: output's string has the shape of its ripple`);
    const step = own.draw("surprise", box), s = own.at("surprise"), bars = [0, 1, 2].map((i) => get(step, "part" + i)[0]), unit = (bars[0][3] - bars[0][1]) / (s.sum[0] - s.sum[1]), me = get(step, "me")[0], ring = get(step, "ring0").slice(-18 * 5), miss = get(step, "miss0").find((m) => Math.abs(m[0] - me[0]) < 0.01);
    t(bars.every((m, i) => Math.abs(m[3] - m[1] - unit * (s.sum[i] - s.sum[i + 1])) < 0.02) && miss && Math.abs(miss[3] - miss[1] + unit * s.miss) < 0.02 && Math.abs(me[1] - miss[3]) < 0.01 && ring.length > 0, `${size}: parts and surprise are drawn to one scale and the light ends on the observation`);
  }
  for (const [name, key, list] of [["series", "lag", [0, 4, 11]], ["surprise", "q", [d.spot - 2, d.spot, d.spot + 2]], ["shock", "pull", [-1.5, 0.3, 1]], ["band", "q", [0, 6, 24]], ["shares", "q", [1, 7, 24]]]) for (const v of list) for (const size of ["phone", "desk"]) { const p = own.pic(name).touch, s = own.at(name, undefined, { [key]: v }), box = SIZES[size]; t(near(p.of(...p.at(s, box), s, box), v, 1e-6), `the finger on ${name} at ${v} reads ${v} (${size})`); }
  if (whole) { bad.push(...lint(own)); checks++; }
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM), true), [], "the vector autoregression film");

const PLANTS = [
  ["a covariance divided by all the quarters", "M[at + 4 + j] / Math.sqrt(n - 4)", "M[at + 4 + j] / Math.sqrt(n)"],
  ["a fit that forgets a quarter", "for (let t = 1; t <= n; t++) {\n      for (let i = 0; i < 6; i++)", "for (let t = 2; t <= n; t++) {\n      for (let i = 0; i < 6; i++)"],
  ["a ripple that starts one quarter late", "const i = Math.floor(q / 3) % 3, j = q % 3, b = (Math.floor(q / 9) - 1) * 9 + j;", "const i = Math.floor(q / 3) % 3, j = q % 3, b = (Math.floor(q / 9) - 1 - (q >= 18)) * 9 + j;"],
  ["a ripple that forgets prices", "+ A[i][1] * out[b + 3] + A[i][2] * out[b + 6]", "+ A[i][2] * out[b + 6]"],
  ["shares of ripples, not of their squares", "sum[i * 3 + j] += R[h * 9 + i * 3 + j] ** 2;", "sum[i * 3 + j] += Math.abs(R[h * 9 + i * 3 + j]);"],
  ["shares of one quarter alone", "sum[i * 3 + j] += R[h * 9 + i * 3 + j] ** 2;", "sum[i * 3 + j] = R[h * 9 + i * 3 + j] ** 2;"],
  ["re-made histories that begin at zero", "out.set(y.subarray(0, 3));", "out.fill(0);"],
  ["surprises drawn series by series", "const k = 3 * pick(n); for (let i = 0; i < 3; i++) out[3 * t + i] = next(q, out, t, i) + u[k + i];", "for (let i = 0; i < 3; i++) out[3 * t + i] = next(q, out, t, i) + u[3 * pick(n) + i];"],
  ["a band of 90%", "math.quantile(v, (q + 1) / 40, true)", "math.quantile(v, 0.05 + 0.9 * q / 38, true)"],
  ["a band that opens before a history is re-made", "MARKS[clamp(Math.ceil(s.go - 1e-6), 0, 5)]", "s.go < 0 ? 0 : MARKS[clamp(Math.floor(s.go + 1e-6), 0, 5)]"],
  ["a band counted from the pull itself", "let h = 1; while (h <= H && f[h * FAN + FAN - 1] < 0) h++; return h - 1;", "let h = 1; while (h <= H && f[h * FAN + FAN - 1] < 0) h++; return h;"],
  ["a band said to stay below zero for good", "For the first ${s.agree()} quarters", "For ${s.agree()} quarters"],
  ["shares rounded one by one", "for (let k = 0, left = 100 - n[0] - n[1] - n[2]; k < left; k++) n[order[k]]++;\n    return n.map((x) => x + \"%\");", "return v.map((x) => pct(x));"],
  ["what is left given to the smallest remainder", "v[b] * 100 - n[b] - (v[a] * 100 - n[a]) || a - b", "v[a] * 100 - n[a] - (v[b] * 100 - n[b]) || a - b"],
  ["output matched with the earlier rate", "corr(rows.slice(0, rows.length - k).map((y) => y[0]), rows.slice(k).map((y) => y[2]))", "corr(rows.slice(k).map((y) => y[0]), rows.slice(0, rows.length - k).map((y) => y[2]))"],
  ["parts that leave out the constant", "s.sum = [s.est.c[0]];", "s.sum = [0];"],
  ["walls whose shares overlap", "a = (j ? part(h, i, 0) : 0) + (j === 2 ? part(h, i, 1) : 0)", "a = j ? part(h, i, 0) : 0"],
  ["a pull printed in the wrong unit", "s.v = [0, 1, 2].map((i) => Array.from({ length: H + 1 }, (_, h) => s.R[h * 9 + i * 3 + 2] * s.pull));", "s.v = [0, 1, 2].map((i) => Array.from({ length: H + 1 }, (_, h) => s.R[h * 9 + i * 3 + 2] / s.R[8] * s.pull));"],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const rooms = apart(FILM, [["a last quarter that covers the one before it", "h === H || c.X(H, 2) - c.X(h, 2) > 124", "true"]]);
console.log(`\u2713 film-var: ${checks} assertions \u2014 weights, ripples, shares and the thousand refits are those of statsmodels, ${PLANTS.length + 1} planted wrong builds caught, no word meets another in ${rooms} rooms`);
