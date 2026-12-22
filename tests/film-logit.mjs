import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { apart } from "./lib/film-apart.mjs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";

const FILM = "logit";
if (process.argv.includes("--dump")) {
  const rows = bootFilm(FILM).film.data.rows;
  await new Promise((done) => process.stdout.write(JSON.stringify({ h: rows.map((r) => r.h), y: rows.map((r) => r.y) }), done));
  process.exit(0);
}

const want = JSON.parse(readFileSync(new URL("fixtures-film-logit.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-b-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own, whole = false) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { rows, q } = own.film.data, w = want, F = own.light.F, { fixed, pct } = own.light, N = own.film.N;
  t(digest(rows.map((r) => r.h), 1) + digest(rows.map((r) => r.y), 0) === w.data && rows.length === 140, "the students on the screen are the ones the reference was computed from");
  t(q.passed === w.passed && own.text("outcomes").figure === `${w.passed} of 140`, "how many passed");
  t(q.best[0] === w.best[0] && q.best[1] === w.best[1] && own.text("outcomes", undefined, { cut: 7 }).note.includes(`${fixed(w.best[0], 1)} hours, misses ${w.best[1]}.`), "the best cut and what it misses");
  for (const [cut, n] of w.cuts) {
    const l = own.text("outcomes", undefined, { cut }), pen = own.draw("outcomes", SIZES.desk, undefined, { cut }), lit = pen.groups.get("obs").at.filter((i) => pen.f[i * F + 8] === own.light.TONE.amber).length, me = rows[q.me];
    t(l.figure === `${n} of 140` && l.say.includes(`${fixed(cut, 1)} hours: ${n} students`), `a cut at ${cut} hours misses ${n}`);
    t(lit === n - ((me.h >= cut) === (me.y === 1) ? 0 : 1), `and lights those it misses, ${cut} hours`);
  }
  t(near(q.line.a, w.line[0]) && near(q.line.b, w.line[1]) && q.over === w.over && own.text("line").note.includes(`${w.over} of its 140`), "the straight line and the promises that leave 0 to 100%");
  t(near(q.logit.a, w.logit[0], 1e-8) && near(q.logit.b, w.logit[1], 1e-8) && near(q.logit.mid, w.mid, 1e-8), "the logit of statsmodels");
  t(near(q.probit.a, w.probit[0], 1e-7) && near(q.probit.b, w.probit[1], 1e-7), "the probit of statsmodels");
  t(near(q.top, w.top) && own.text("likelihood").figure === fixed(w.top, 1) && own.text("likelihood").note.includes(fixed(w.top, 1)), "the top of the hill is the log-likelihood of the fit");
  t(near(q.apart, w.apart, 1e-7) && own.text("curve").note.includes(fixed(100 * w.apart, 1) + " points"), "how far the two curves ever part");
  t(near(q.mean, w.average, 1e-8) && own.text("slope").note.includes(fixed(100 * w.average, 1) + ".") && own.text("slope").note.includes(fixed(100 * w.line[1], 1)), "the average marginal effect and the slope of the straight line");
  for (const [b, l] of w.curves) { const s = own.text("likelihood", undefined, { b }); t(near(s.s.l, l, 1e-8) && s.figure === fixed(l, 1), `a curve of steepness ${b.toFixed(2)} has the log-likelihood statsmodels gives it`); }
  t(w.curves.every(([, l]) => l <= w.top + 1e-9), "and none stands above the top");
  for (const [h, straight, logit, probit, slope] of w.points) {
    const a = own.text("line", undefined, { h }), b = own.text("curve", undefined, { h }), c = own.text("slope", undefined, { h });
    t(near(a.s.v, straight, 1e-8) && a.figure === pct(straight) && (straight > 1 ? /chance of passing/ : straight < 0 ? /below zero/ : /the line promises/).test(a.say), `${h} hours on the straight line`);
    t(near(b.s.v, logit, 1e-8) && b.figure === pct(logit, 1) && b.say.includes("logit " + pct(logit, 1)) && b.say.includes("probit " + pct(probit, 1)) && b.say.includes("straight line " + pct(straight)), `${h} hours on the curves`);
    t(near(c.s.m, slope, 1e-8) && c.figure === fixed(100 * slope, 1) + " points", `the slope at ${h} hours`);
  }
  const me = rows[q.me].h; t(me === Math.max(...rows.map((r) => r.h)) && own.text("line").figure === pct(w.line[0] + w.line[1] * me) && w.line[0] + w.line[1] * me > 1.25, "the student of the story is the one the line promises most");
  t(near(own.text("slope").s.h, 7.4) && /At 7.4 hours/.test(own.text("slope").say), "the last picture ends on a slope that is printed");
  for (const size of ["phone", "desk", "wide"]) {
    const box = SIZES[size], pen = own.draw("likelihood", box), rail = pen.groups.get("rail").at.map((i) => pen.f[i * F + 1]), span = rail[1] - rail[0], comb = pen.groups.get("obs").at.map((i) => [Math.abs(pen.f[i * F + 1] - pen.f[i * F + 3]) / span, pen.f[i * F + 8]]);
    t(comb.length === 140 && comb.every(([v], i) => Math.abs(v - w.chances[i]) < 2e-4), `${size}: every beam is as long as the chance given to what happened`);
    t(comb.every(([v, tone]) => (tone === own.light.TONE.amber) === (v < 0.2)) && comb.some(([v]) => v < 0.2), `${size}: and amber where that chance was under a fifth`);
    const slope = own.draw("slope", box), c = slope.groups.get("touch").at.map((i) => Array.from(slope.f.subarray(i * F, i * F + 4)))[0], r = slope.groups.get("rail").at.map((i) => slope.f[i * F + 1]), rise = (c[1] - c[3]) / (r[1] - r[0]) / ((c[2] - c[0]) / box.w * 12);
    t(Math.abs(rise - own.text("slope").s.m) < 1e-4, `${size}: the line that touches the curve has the slope that is printed`);
    const line = own.draw("line", box), over = line.groups.get("over").at.map((i) => line.f[i * F]), low = -w.line[0] / w.line[1], high = (1 - w.line[0]) / w.line[1], at = (h) => box.x + h / 12 * box.w;
    t(over.length > 10 && over.every((x) => x < at(low) + 0.01 || x > at(high) - 0.01) && over.some((x) => x < at(low)) && over.some((x) => x > at(high)), `${size}: the promises beyond 0 and 100% are lit, and only they`);
    const dots = own.draw("outcomes", box), get = (p, g) => p.groups.get(g).at.map((i) => [p.f[i * F], p.f[i * F + 1]]), out = [...get(dots, "obs"), ...get(dots, "me")], line2 = get(dots, "rail").map((m) => m[1]);
    t(out.length === 140 && out.filter((m) => m[1] < line2[0]).length === w.passed && out.filter((m) => m[1] > line2[1]).length === 140 - w.passed, `${size}: nobody lies between`);
  }
  for (const [name, key, list] of [["outcomes", "cut", [0, 5.3, 12]], ["line", "h", [0.4, 6, 11]], ["curve", "h", [1, 5.4, 12]], ["likelihood", "b", [0.5, 1.45, 3.9]], ["slope", "h", [2, 5.4, 9]]]) for (const v of list) for (const size of ["phone", "desk"]) { const p = own.pic(name).touch, s = own.at(name, undefined, { [key]: v }), box = SIZES[size]; t(near(p.of(...p.at(s, box), s, box), v, 1e-6), `the finger on ${name} at ${v} reads ${v} (${size})`); }
  for (const [name, v] of [["line", { h: 7 }], ["curve", { h: 7 }], ["slope", { h: 7 }]]) { const box = SIZES.desk, pen = own.draw(name, box, undefined, v), i = pen.groups.get("me").at[0], s = own.at(name, undefined, v), [x, y] = own.pic(name).touch.at(s, box); t(Math.abs(pen.f[i * F] - x) < 0.01 && Math.abs(pen.f[i * F + 1] - y) < 0.01, `the handle of ${name} sits on the traveller`); }
  t(N === 140, "a hundred and forty");
  if (whole) { bad.push(...lint(own)); checks++; }
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM), true), [], "the logit film");

const PLANTS = [
  ["a cut that forgives those who failed", "(q.h >= cut) !== (q.y === 1)", "q.h < cut && q.y === 1"],
  ["missed students that stay white", "tone: off ? \"amber\" : \"white\"", "tone: \"white\""],
  ["one Newton step", "for (; steps < 60; steps++) {", "for (; steps < 1; steps++) {"],
  ["a probit with the logit's weights", "w = probit ? g * (g + z) : p * (1 - p);", "w = p * (1 - p);\n        if (probit && steps > 3) break;"],
  ["a likelihood that counts only those who passed", "rows.reduce((s, q) => s - Math.log1p(Math.exp((q.y ? -1 : 1) * b * (q.h - mid))), 0)", "rows.reduce((s, q) => s - (q.y ? 1 : 0) * Math.log1p(Math.exp(-b * (q.h - mid))), 0)"],
  ["beams measured from the wrong rail", "p.beam(x, c.Y(q.y ? 0 : 1), x, c.Y(v), { tone: low", "p.beam(x, c.Y(0), x, c.Y(v), { tone: low"],
  ["surprises that are not lit", "low = g < 0.2;", "low = g < 0.02;"],
  ["a marginal effect without the curve", "const slope = (h) => logit.b * at(h) * (1 - at(h));", "const slope = (h) => logit.b * at(h);"],
  ["the effect at the average student for the average effect", "mean: math.mean(rows.map((q) => slope(q.h)))", "mean: slope(line.mx)"],
  ["promises counted beyond 100% alone", "straight(q.h) > 1 || straight(q.h) < 0).length", "straight(q.h) > 1).length"],
  ["a touching line that is too steep", "up = c.Y(s.v + s.m) - y,", "up = c.Y(s.v + 1.2 * s.m) - y,"],
  ["a line that is not turned about the means", "f = (h) => s.q.line.my + s.q.line.b * s.turn * (h - s.q.line.mx)", "f = (h) => s.q.line.a + s.q.line.b * s.turn * h + 0.02"],
  ["the probit's distance read at one point", "apart = Math.max(apart, Math.abs(at(i / 100) - too(i / 100)));", "apart = Math.abs(at(6) - too(6));"],
  ["students drawn from another seed", "SEED = \"logit 43\"", "SEED = \"logit 44\""],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const rooms = apart(FILM, [["every third hour on a phone", "small(box) ? [0, 6, 12] : [0, 3, 6, 9, 12]", "[0, 3, 6, 9, 12]"]]);
console.log(`\u2713 film-logit: ${checks} assertions \u2014 every figure of the film is the one statsmodels computes from the students on the screen, ${PLANTS.length + 1} planted wrong builds caught, no word meets another in ${rooms} rooms`);
