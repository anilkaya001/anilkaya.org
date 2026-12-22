import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { meetings } from "./lib/film-apart.mjs";

const FILM = "panel";
if (process.argv.includes("--dump")) {
  const d = bootFilm(FILM).film.data;
  await new Promise((done) => process.stdout.write(JSON.stringify({ x: [...d.x], y: [...d.y], own: d.own, mine: d.mine }), done));
  process.exit(0);
}
const want = JSON.parse(readFileSync(new URL("fixtures-film-panel.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-a-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, d = own.film.data, w = want, L = own.light, P = own.film.pure;
  t(digest(d.x) === w.data.x && digest(d.y) === w.data.y, "the panel on the screen is the panel the reference was computed from");
  t(near(d.pooled, w.pooled) && d.pooled < 0, "the pooled slope is statsmodels' and slopes the wrong way");
  t(near(d.within, w.within) && near(d.se, w.se) && d.df === w.df, "the within slope and its error are those of the regression on eight dummies");
  t(near(d.between, w.between), "the between slope is the regression on eight averages");
  t(near(d.random, w.random, 1e-8) && near(d.seRandom, w.seRandom, 1e-8) && near(d.keep, w.keep), "random effects is generalised least squares with the Swamy and Arora variances");
  t(near(d.hausman, w.hausman, 1e-7) && near(d.p, w.p, 1e-6), "Hausman's statistic and its p value");
  t(d.random > d.pooled + 0.1 && d.random < d.within - 0.1, "random effects stands inside the dial, not at an end of it");
  t(own.text("pooled").figure === L.signed(w.pooled, 2) && own.text("levels").figure === L.signed(w.within, 2), "both are printed");
  for (const [pull, b] of w.pulls) { const s = own.at("slide", undefined, { pull }); t(near(s.b, b, 1e-8) && own.text("slide", undefined, { pull }).figure === L.signed(b, 2), `with ${pull} of each average taken away the line is the regression on the moved lights`); }
  t(own.at("slide").pull === 1 && near(own.at("slide").b, w.within), "the slide ends at the within slope");
  t(own.at("slide", 1200).b < 0, "and begins at the pooled one");
  for (const [l, b] of w.weights) t(near(P.slopeAt(d.q, l), b, 1e-8), `the dial at weight ${l} is the regression on the lights of its inset`);
  t(near(P.slopeAt(d.q, 1e9), w.between), "the far end of the dial is between");
  for (const [lift, pooled, within] of w.lifts) { const s = own.at("levels", undefined, { lift }); t(near(s.wrong, pooled, 1e-8), `a firm lifted by ${lift} moves the pooled slope as it should`); t(near(s.within, within, 1e-8), "and never the slope inside the firms"); }
  for (const [move, b, half] of w.moves) { const s = own.at("within", undefined, { move }); t(near(s.b, b, 1e-8) && near(s.half, half, 1e-8), `one observation moved by ${move} moves slope and interval as the regression says`); }
  t(near(own.at("within").half, w.half, 1e-8) && own.text("within").figure === `${L.signed(w.within, 2)} \u00b1 ${L.fixed(w.half, 2)}`, "the interval of the within slope has 87 degrees of freedom");
  t(own.at("dial").near === "random" && own.text("dial").figure === L.signed(w.random, 2) && own.text("dial").note.includes("H = " + L.fixed(w.hausman)), "the dial ends at random effects and prints Hausman");
  for (const [u, name, b] of [[0, "within", w.within], [0.5, "pooled", w.pooled], [1, "between", w.between]]) { const s = own.at("dial", undefined, { u }); t(s.near === name && near(s.b, b, 1e-6), `the dial at ${u} is ${name}`); }
  for (const size of ["phone", "desk"]) {
    const box = SIZES[size], pen = own.draw("slide", box), at = pen.groups.get("own").at, F = L.F, slope = (i) => (pen.f[i * F + 3] - pen.f[i * F + 1]) / (pen.f[i * F + 2] - pen.f[i * F]), one = pen.groups.get("turned").at[0], onLine = (i) => { const x = pen.f[i * F], y = pen.f[i * F + 1]; return Math.abs(pen.f[one * F + 1] + slope(one) * (x - pen.f[one * F]) - y); };
    t(at.length === 8 && at.every((i) => Math.abs(slope(i) - slope(one)) < 1e-3 && onLine(i) < 0.2), size + ": at the end the eight lines and the one line are the same line");
    const early = own.draw("slide", box, 1200), e = early.groups.get("own").at, l = early.groups.get("line").at[0], sl = (i) => (early.f[i * F + 3] - early.f[i * F + 1]) / (early.f[i * F + 2] - early.f[i * F]);
    t(e.every((i) => sl(i) * sl(l) < 0), size + ": at the start they slope against each other");
    for (const [name, key, values] of [["slide", "pull", [0.1, 0.5, 0.9]], ["levels", "lift", [-1, 0.5, 1.9]], ["within", "move", [-2, 0.4, 1]], ["dial", "u", [0.3, 0.62, 0.9]]]) for (const v of values) { const touch = own.pic(name).touch, s = own.at(name, undefined, { [key]: v }), [x, y] = touch.at(s, box); t(near(touch.of(x, y, s, box), v, 1e-6), `${size}, ${name}: the finger gives back the number it was drawn from (${v})`); }
  }
  if (!bad.length) bad.push(...lint(own));
  checks++;
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM)), [], "the panel film");

const PLANTS = [
  ["averages of all, not of each firm", "gx[g] += x[i] / T;", "gx[g] += x[i] / N;"],
  ["averages weighted once, not twelve times", "bxx += T * u * u; bxy += T * u * v;", "bxx += u * u; bxy += u * v;"],
  ["the weight not squared", "(q.wxy + l * l * q.bxy) / (q.wxx + l * l * q.bxx)", "(q.wxy + l * q.bxy) / (q.wxx + l * q.bxx)"],
  ["the averages' cost forgotten", "df = N - G - 1", "df = N - 2"],
  ["the between variance over eight", "(q.byy - between * q.bxy) / (G - 2)", "(q.byy - between * q.bxy) / G"],
  ["Hausman with the variances added", "/ (vf - vr)", "/ (vf + vr)"],
  ["a slide that stops short", "drive: { pull: [[1200, 0], [5600, 1]] }", "drive: { pull: [[1200, 0], [5600, 0.94]] }"],
  ["a lift that also tilts the eight", "s.wrong = (s.q.wxy + xy)", "s.wrong = (s.q.wxy + 1.1 * xy)"],
  ["an average that ignores the moved year", "s.move * s.move * (1 - 1 / T)", "s.move * s.move"],
  ["lines of eight slopes", "f.Y(my + reach * s.within), { tone", "f.Y(my + reach * s.within * (1 + 0.1 * g)), { tone"],
  ["a dial that names the wrong stop", "s.u < 0.004 ? \"within\"", "s.u < 0.004 ? \"between\""],
  ["a finger with its sign turned", "return ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy);", "return -((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy);"],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const whole = (own) => ({ ...own, film: { ...own.film, pictures: own.film.pictures.map((p) => (p.touch ? p : { ...p, touch: { key: "none", min: 0, max: 0 } })) } });
const crowd = (edits) => meetings(whole(bootFilm(FILM, edits))).bad;
assert.deepEqual(crowd(), [], "words keep six pixels between them in every room, wherever a finger leaves the picture");
assert.ok(crowd([["Math.max(y - 10, box.y + 18)", "y - 10"]]).length, "planted: a film whose words meet, and nobody noticed");
console.log(`\u2713 film-panel: ${checks} assertions \u2014 pooled, within, between and random effects are the regressions statsmodels and matrix algebra give for the lights on the screen, at every step of the slide, ${PLANTS.length} planted wrong builds caught`);
