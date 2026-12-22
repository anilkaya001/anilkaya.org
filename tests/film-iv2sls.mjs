import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { meetings } from "./lib/film-apart.mjs";

const FILM = "iv2sls";
if (process.argv.includes("--dump")) {
  const d = bootFilm(FILM).film.data;
  await new Promise((done) => process.stdout.write(JSON.stringify({ x: [...d.x], y: [...d.y], z: [...d.z], u: [...d.u], v: [...d.v], szv: [...d.szv], sze: [...d.sze] }), done));
  process.exit(0);
}
const want = JSON.parse(readFileSync(new URL("fixtures-film-iv2sls.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-a-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, d = own.film.data, w = want, L = own.light, F = L.F, lit = (pen, i) => pen.f[i * F + 5] > 1e-3;
  t(digest(d.x) === w.data.x && digest(d.y) === w.data.y && digest(d.u) === w.data.u, "the sample on the screen is the sample the reference was computed from");
  t(near(own.at("hidden").b, w.plain) && own.text("hidden").figure === L.signed(w.plain, 2), "the plain line is statsmodels'");
  for (const [tie, b] of w.ties) { const s = own.at("hidden", undefined, { tie }); t(near(s.b, b) && own.text("hidden", undefined, { tie }).figure === L.signed(b, 2), `with ability paying ${tie} the line is the regression on the moved lights`); }
  t(w.halves[0] === 100 && w.halves[1] === 100, "a hundred won and a hundred lost");
  t(near(d.gapU, w.gap) && own.text("lottery").figure === L.signed(w.gap, 2), "the gap in ability between the halves");
  t(near(d.g.dx, w.jump) && near(d.F, w.F) && own.text("first").figure === L.signed(w.jump, 1) + " years" && own.text("first").note.includes("F is " + L.fixed(w.F)), "the first stage and its F");
  t(near(d.iv, w.iv) && near(w.iv, w.two) && near(d.seIv, w.se), "two stages give the instrument's slope, with the error of two stage least squares");
  t(own.text("second").figure === `${L.signed(w.iv, 2)} \u00b1 ${L.fixed(1.96 * w.se, 2)}`, "slope and interval are printed");
  for (const [fold, b] of w.folds) t(near(own.at("second", undefined, { fold }).b, b), `gathered by ${fold} the line is the regression on the lights where they are`);
  t(near(own.at("second").b, w.iv) && near(own.at("second", 900).b, w.plain), "the gathering begins at the plain line and ends at two stages");
  for (const [pi, median, outside, f, lie, some] of w.weak) {
    const s = own.at("weak", undefined, { pi });
    t(near(s.median, median) && s.outside === outside && near(s.nowF, f, 1e-8) && near(s.lie, lie), `a lottery worth ${pi} years: median, strays, F and where the plain line goes`);
    t(some.every((b, k) => near(s.est[k], b, 1e-6)), `a lottery worth ${pi} years: each estimate is two stage least squares on its own sample`);
    const l = own.text("weak", undefined, { pi });
    t(l.figure === L.signed(median, 2) && l.note.includes(L.fixed(f, 1)) && l.note.includes(L.fixed(outside) + " of 1,000"), `a lottery worth ${pi} years: all are printed`);
  }
  for (const size of ["phone", "desk", "wide"]) {
    const box = SIZES[size];
    for (const [tie, b] of w.ties.slice(1, 4)) { const pen = own.draw("hidden", box, undefined, { tie }), i = pen.groups.get("line").at[0] * F, u = box.w / (d.x1 - d.x0), v = box.h / (d.y1 - d.y0); t(Math.abs(-(pen.f[i + 3] - pen.f[i + 1]) / v / ((pen.f[i + 2] - pen.f[i]) / u) - b) < 1e-3, `${size}: the line that is drawn has the slope that is printed (${tie})`); }
    const cut = own.draw("lottery", box), at = cut.groups.get("obs").at, half = box.x + box.w / 2;
    t(at.length === 200 && at.every((i, k) => (cut.f[i * F] > half) === (d.z[k] === 1)), `${size}: winners stand right, losers left`);
    const step = own.draw("first", box), j = step.groups.get("jump").at, last = j[j.length - 1] * F;
    t(Math.abs((step.f[last + 1] - step.f[last + 3]) - w.jump / (d.x1 - d.x0) * box.h) < 0.05, `${size}: the white step is as high as the first stage`);
    for (const [pi, , outside] of w.weak) { const pen = own.draw("weak", box, undefined, { pi }), n = pen.groups.get("est").at.filter((i) => lit(pen, i)).length; t(Math.abs(n - (1000 - outside)) <= 1, `${size}: ${1000 - outside} estimates stand in the frame at ${pi} (${n})`); }
    for (const [name, key, values] of [["hidden", "tie", [0.2, 0.8, 1.4]], ["second", "fold", [0.3, 0.6, 0.9]], ["weak", "pi", [0.4, 1.1, 2.3]]]) for (const q of values) { const touch = own.pic(name).touch, s = own.at(name, undefined, { [key]: q }), [x, y] = touch.at(s, box); t(near(touch.of(x, y, s, box), q, 1e-6), `${size}, ${name}: the finger gives back the number it was drawn from (${q})`); }
  }
  if (!bad.length) bad.push(...lint(own));
  checks++;
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM)), [], "the instrumental variables film");

const PLANTS = [
  ["ability that does not reach pay", "y[i] = TRUE_B * x[i] + GAMMA * a + q", "y[i] = TRUE_B * x[i] + q"],
  ["the slope of means turned over", "iv = g.dy / g.dx", "iv = g.dx / g.dy"],
  ["the error of the second stage alone", "ssr += (y[i] - a - iv * x[i]) ** 2;", "ssr += (y[i] - a - iv * (z[i] ? g.x1 : g.x0)) ** 2;"],
  ["an F without its variance", "F: g.dx * g.dx * N / 4 / s2x", "F: g.dx * g.dx * N / 4"],
  ["weights that are not squared", "const l = (1 - s.fold) ** 2;", "const l = 1 - s.fold;"],
  ["a gathering that stops short", "drive: { fold: [[1500, 0], [5400, 1]] }", "drive: { fold: [[1500, 0], [5400, 0.9]] }"],
  ["estimates without the noise of the first stage", "s.sze[k] / (s.pi * S + s.szv[k])", "s.sze[k] / (s.pi * S)"],
  ["the mean where the median is named", "s.median = math.quantile(s.sorted, 0.5, true)", "s.median = math.mean(s.sorted)"],
  ["strays that are not counted", "s.outside = s.sorted.reduce((q, v) => q + (v < LO || v >= HI ? 1 : 0), 0)", "s.outside = s.sorted.reduce((q, v) => q + (v < LO ? 1 : 0), 0)"],
  ["a plain line that forgets the lottery", "GAMMA / (1 + NOISE_X * NOISE_X + s.pi * s.pi / 4)", "GAMMA / (1 + NOISE_X * NOISE_X)"],
  ["winners on the left", "X0[s.z[i]] + (row[i] % 2", "X0[1 - s.z[i]] + (row[i] % 2"],
  ["a step of half its height", "mix(y0, y1, s.jump), { w: 1.6", "mix(y0, y1, s.jump / 2), { w: 1.6"],
  ["a finger that forgets the drift", "- TRUE_B - s.drift) / s.bias", "- TRUE_B) / s.bias"],
  ["a gap measured the wrong way round", "su += (z[i] ? 1 : -1)", "su += (z[i] ? -1 : 1)"],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const RAISED = /^weak in (desk|wide), held at \{[^}]*\}: "\+\d\.\d years" stands above its picture$/;
const whole = (own) => ({ ...own, film: { ...own.film, pictures: own.film.pictures.map((p) => (p.touch ? p : { ...p, touch: { key: "none", min: 0, max: 0 } })) } });
const crowd = (edits) => meetings(whole(bootFilm(FILM, edits))).bad.filter((b) => !RAISED.test(b));
assert.deepEqual(crowd(), [], "words keep six pixels between them in every room, wherever a finger leaves the picture");
assert.ok(crowd([["* g.ppu > 58)", "* g.ppu > 5)"]]).length, "planted: a film whose words meet, and nobody noticed");
console.log(`\u2713 film-iv2sls: ${checks} assertions \u2014 the plain line, both stages, their error and a thousand estimates under a weak lottery are statsmodels' for the lights on the screen, ${PLANTS.length} planted wrong builds caught`);
