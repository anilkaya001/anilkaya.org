import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { apart } from "./lib/film-apart.mjs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";

const FILM = "mle";
if (process.argv.includes("--dump")) {
  const own = bootFilm(FILM);
  await new Promise((done) => process.stdout.write(JSON.stringify({ x: [...own.film.data.x], n: own.film.N }), done));
  process.exit(0);
}

const want = JSON.parse(readFileSync(new URL("fixtures-film-mle.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-b-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own, whole = false) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, d = own.film.data, w = want, F = own.light.F, { fixed } = own.light, { tall, hill, zeros, sure, step } = own.film;
  t(digest(d.x, 1) === w.data && d.d.n === 100 && d.x.length === 400, "the bags on the screen are the ones the reference was computed from");
  t(near(d.d.m, w.centre) && near(d.d.s, w.width) && near(d.top, w.top), "centre, width and height of the summit are those of scipy");
  for (const [m, s, l, z] of w.levels) { const p = own.text("product", undefined, { m, w: s }), h = own.text("hill", undefined, { m, w: s }); t(near(hill(d.d, m, s), l, 1e-8) && h.figure === fixed(l, 1), `the log of the product under (${m.toFixed(1)}, ${s.toFixed(1)})`); t(zeros(d.d, m, s) === z && p.figure === `${z} zeros`, `and its zeros, counted from the product itself: ${z}`); }
  { const z = w.levels.find((q) => near(q[0], w.centre))[3], p = own.text("product"); t(p.figure === `${z} zeros` && p.say.includes(`${z} zeros before the first digit`) && w.levels.every((q) => q[3] >= z), "the best curve leaves the fewest zeros"); }
  for (const ms of [0, 900, 1700, 2400]) { const p = own.pic("product"), l = own.text("product", ms), down = Array.from(d.x).slice(0, 100).filter((_, i) => p.down(l.s, i) >= 1), log = down.reduce((q, x) => q - Math.log10(Math.exp(-((x - l.s.m) ** 2) / (2 * l.s.w * l.s.w)) / (l.s.w * Math.sqrt(2 * Math.PI))), 0); t(down.length < 100 && l.s.k === down.length && l.figure === Math.floor(log) + (Math.floor(log) === 1 ? " zero" : " zeros") && l.kind.includes(String(down.length)), `the product of the ${down.length} heights that have landed`); }
  for (const [m, s] of [[504.1, 4], [500, 4], [496, 2.9]]) { const x = d.x[0], v = Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)); t(near(tall(x, m, s), v) && own.text("one", undefined, { m, w: s }).figure === fixed(v, 3), `one bag under (${m}, ${s})`); }
  w.ways.forEach((way, k) => {
    let [m, s] = way[0];
    way.forEach(([rm, rs, rl, up], i) => { t(near(m, rm, 1e-7) && near(s, rs, 1e-7) && near(hill(d.d, m, s), rl, 1e-7), `Newton from start ${k + 1}, stop ${i}`); const q = step(d.d, m, s); t(q.up === up, `start ${k + 1}, stop ${i}: whether the parabola has a top`); m = q.m; s = q.s; });
  });
  { const way = w.ways[0], n = own.text("newton"), g = (i) => fixed(way[i + 1][2] - way[i][2], 1); t(d.way.ok && d.way.path.length === 6 && n.figure === "5 steps" && n.note.startsWith(`They gain ${g(0)}, ${g(1)} and ${g(2)}`), "five steps, and what the first three gain"); }
  for (const [m, s, up] of w.lost) { const q = own.text("newton", undefined, { m, w: s }); t(step(d.d, m, s).up === up && (up || (q.figure === "Lost" && /has no top\. Newton needs a better start/.test(q.say))), `a start at (${m}, ${s}) ${up ? "curves down" : "is lost"}`); }
  t(near(own.film.CUT, w.cut), "1.92 is half the 95% point of chi-squared with one degree of freedom");
  for (const [n, m, s, half, cover] of w.sure) { const b = d.by[n], q = own.text("sure", undefined, { n }); t(near(b.m, m) && near(b.s, s) && near(sure(b).half, half, 1e-7) && q.figure === "\u00b1" + fixed(half, 2) + " g" && q.kind.includes(`${n} bags`), `the interval from ${n} bags is where the profile has fallen by 1.92`); t(cover > 0.94 && cover < 0.955, `and about 95 in 100 such intervals hold the truth: ${(100 * cover).toFixed(1)}`); }
  { const at = (n) => w.sure.find((q) => q[0] === n)[3]; t(at(400) / at(100) > 0.42 && at(400) / at(100) < 0.58 && at(100) / at(25) > 0.42 && at(100) / at(25) < 0.58, "four times the bags, about half the width"); t(own.text("sure").figure === "\u00b1" + fixed(at(100), 2) + " g", "at rest the interval is that of a hundred bags"); }
  for (const size of ["phone", "desk", "wide"]) {
    const box = SIZES[size];
    for (const [n, , , half] of w.sure) {
      const pen = own.draw("sure", box, undefined, { n }), get = (g) => pen.groups.get(g).at.map((i) => Array.from(pen.f.subarray(i * F, i * F + 8))), chord = get("chord")[0], me = get("me")[0], ridge = get("ridge").filter((m) => m[5] > 0), y = (x) => { const m = ridge.find((q) => Math.min(q[0], q[2]) <= x + 1e-6 && Math.max(q[0], q[2]) >= x - 1e-6); return m ? m[1] + (m[3] - m[1]) * (x - m[0]) / (m[2] - m[0]) : NaN; };
      const slopes = get("hill").filter((m) => m[5] > 0.002);
      t(slopes.length > 200 && slopes.every((m) => { const at = y((m[0] + m[2]) / 2); return !Number.isFinite(at) || (m[1] + m[3]) / 2 > at - 1; }) && Math.min(...slopes.map((m) => m[1])) < me[1] + 0.035 * box.h, `${size}, ${n} bags: the hill lies under its ridge and reaches the summit`);
      t([chord[0], chord[2]].every((x) => Math.abs(y(x) - chord[1]) < 0.9), `${size}, ${n} bags: the cut ends on the ridge`);
      t(Math.abs((chord[0] + chord[2]) / 2 - me[0]) < 0.02 && me[1] < chord[1], `${size}, ${n} bags: with the summit over its middle`);
      const wide = own.draw("sure", box, undefined, { n: 100 }), c = wide.groups.get("chord").at[0], len = wide.f[c * F + 2] - wide.f[c * F];
      t(Math.abs((chord[2] - chord[0]) / len - half / w.sure[2][3]) < 1e-3, `${size}, ${n} bags: as wide as the interval that is printed`);
    }
    const pen = own.draw("product", box), base = box.y + box.h, bars = pen.groups.get("obs").at.map((i) => base - pen.f[i * F + 3]), s = own.at("product"), top = Math.max(...bars);
    t(bars.length === 100 && bars.every((v, i) => Math.abs(v / bars[0] - tall(d.x[i], s.m, s.w) / tall(d.x[0], s.m, s.w)) < 2e-3) && top > 0, `${size}: a hundred beams, each as tall as the curve over its bag`);
    const walk = own.draw("newton", box), stops = walk.groups.get("stop").at.map((i) => [walk.f[i * F], walk.f[i * F + 1]]), me = walk.groups.get("me").at[0];
    t(stops.length === 6 && Math.hypot(stops[5][0] - walk.f[me * F], stops[5][1] - walk.f[me * F + 1]) < 0.5 && stops[0][1] > stops[5][1], `${size}: six stops, the last under the light`);
  }
  for (const [name, list] of [["one", [{ m: 497, w: 3.5 }, { m: 505, w: 5 }]], ["product", [{ m: 500, w: 3 }]]]) for (const v of list) { const p = own.pic(name).touch, s = own.at(name, undefined, v), box = SIZES.phone, r = p.of(...p.at(s, box), s, box); t(near(r.m, v.m, 1e-6) && near(r.w, v.w, 1e-6), `the finger on ${name} reads the curve it holds`); }
  for (const v of [{ m: 501, w: 3 }, { m: 504, w: 4 }, { m: 502.4, w: 5 }]) for (const size of ["phone", "desk"]) { const p = own.pic("hill").touch, s = own.at("hill", undefined, v), box = SIZES[size], r = p.of(...p.at(s, box), s, box); t(Math.abs(r.m - v.m) < 0.03 && Math.abs(r.w - v.w) < 0.03, `${size}: the finger on the hill finds the ground it stands on`); }
  for (const size of ["phone", "desk"]) {
    const p = own.pic("sure").touch, box = SIZES[size], from = own.at("sure", undefined, { n: 100 }), x0 = p.at(from, box)[0];
    for (const n of [25, 40, 100, 390, 400]) { const s = own.at("sure", undefined, { n }); t(p.of(...p.at(s, box), s, box) === n, `the finger on the cut at ${n} bags reads their number (${size})`); }
    let s = from, off = 0;
    for (let u = -24; u <= 48; u += 4) { s = own.at("sure", undefined, { n: p.of(x0 + u, 0, s, box) }); off = Math.max(off, Math.abs(p.at(s, box)[0] - x0 - u)); }
    t(off < 2.5, `the end of the cut stays under the finger (${size}, ${off.toFixed(2)} px off at most)`);
  }
  if (whole) { bad.push(...lint(own)); checks++; }
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM), true), [], "the maximum likelihood film");

const PLANTS = [
  ["a width divided by one less", "v = x.reduce((a, q) => a + (q - m) ** 2, 0) / n;", "v = x.reduce((a, q) => a + (q - m) ** 2, 0) / (n - 1);"],
  ["a log without its constant", "-0.5 * d.n * Math.log(2 * Math.PI) - d.n * Math.log(s)", "-d.n * Math.log(s)"],
  ["zeros counted with the first digit", "Math.floor(-hill(d, m, s) / Math.LN10)", "Math.ceil(-hill(d, m, s) / Math.LN10)"],
  ["Newton without the slope between the two", "h01 = -2 * d.n * e * w,", "h01 = 0,"],
  ["Newton that never notices it is lost", "up: h00 < 0 && det > 0", "up: true"],
  ["half a step", "m: m + dm, s: s * Math.exp(dl)", "m: m + dm / 2, s: s * Math.exp(dl / 2)"],
  ["a cut at 1.96", "CUT = 1.9207294103470625", "CUT = 1.96"],
  ["an interval that holds the width still", "half: d.s * Math.sqrt(Math.exp(2 * CUT / d.n) - 1)", "half: d.s * Math.sqrt(2 * CUT / d.n) * 0.98"],
  ["a cut that floats beside the ridge", "deepness = (1 - (s.turn || 0)) / 3.6,", "deepness = 1 / 3.6,"],
  ["a ridge that keeps one width", "Math.log(1 + ((d.m - m) / d.s) ** 2)", "((d.m - m) / d.s) ** 2 * 1.4"],
  ["the product of all hundred while they still fall", "s.z = zeros(landed ? sums(landed) : s.d, s.m, s.w);", "s.z = zeros(s.d, s.m, s.w);"],
  ["heights that forget the width", "/ (s * Math.sqrt(2 * Math.PI));", "/ (3.4 * Math.sqrt(2 * Math.PI));"],
  ["bags drawn from another seed", "SEED = \"mle 22\"", "SEED = \"mle 23\""],
  ["a hill kept from another number of bags", "s.mid, s.top0, s.wide, s.deep, s.near, s.turn, d.n].join();", "s.wide, s.deep, s.near, s.turn].join();"],
  ["a view that does not follow the summit", "s.mid = mix(s.d.m, s.b.m, s.near);", "s.mid = s.d.m;"],
  ["lines that stick out of the hill at its feet", "const u = mix(from, to, j / cols), z =", "const u = -1 + 2 * j / cols, z ="],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const rooms = apart(FILM, [["grams that crowd each other on the ground", "b[0] - a[0] < 84 && b[1] - a[1] < 17", "false"]]);
console.log(`\u2713 film-mle: ${checks} assertions \u2014 heights, products, steps and intervals are those of scipy and mpmath for the bags on the screen, ${PLANTS.length + 1} planted wrong builds caught, no word meets another in ${rooms} rooms`);
