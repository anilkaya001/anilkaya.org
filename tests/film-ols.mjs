import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootFilm, digest, lint, near } from "./lib/film-boot.mjs";
import { meetings } from "./lib/film-apart.mjs";

const FILM = "ols";
if (process.argv.includes("--dump")) {
  const own = bootFilm(FILM), d = own.film.data;
  await new Promise((done) => process.stdout.write(JSON.stringify({ x: [...d.x], y: [...d.y], mine: d.mine, slopes100: [...d.slopes[d.here]], slopes300: [...d.slopes[d.grid.indexOf(300)]], sxx: [...d.sxx], grid: [...d.grid] }), done));
  process.exit(0);
}

const want = JSON.parse(readFileSync(new URL("fixtures-film-ols.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-a-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, d = own.film.data, w = want, pure = own.film.pure;
  t(digest(d.x) === w.data.x && digest(d.y) === w.data.y, "the sample on the screen is the sample the reference was computed from");
  t(near(d.best.b, w.b) && near(d.best.a, w.a) && near(d.best.ssr, w.ssr) && near(d.best.se, w.se) && near(d.best.r2, w.r2), "intercept, slope, sum of squares, standard error and R squared are those of statsmodels");
  for (const [tilt, ssr] of w.tilts) {
    const s = own.at("squares", 0, { tilt });
    t(near(s.sum, ssr, 1e-8), `the line tilted by ${tilt} leaves the sum numpy adds up`);
    t(own.text("squares", 0, { tilt }).figure === own.light.fixed(ssr, 1), `and prints it: tilt ${tilt}`);
  }
  t(own.text("squares").figure === own.light.fixed(w.ssr, 1) && /No other straight line/.test(own.text("squares").say), "at rest the line is the best one and says so");
  for (const [b, a, ssr] of w.lines) t(near(pure.ssrAt(d, a - d.best.a, b - d.best.b), ssr, 1e-8), `the height of the bowl over the line ${a.toFixed(2)} + ${b.toFixed(2)}x is its sum of squares`);
  for (const push of [-0.9, -0.35, 0, 0.6]) { const s = own.at("bowl", undefined, { push }), direct = d.x.reduce((q, x, i) => q + (d.y[i] - (d.best.a + s.da) - (d.best.b + s.db) * x) ** 2, 0); t(near(s.sum, direct, 1e-8) && near(s.db, push, 1e-9), `the ball pushed by ${push} stands at the height of its own line`); }
  { const s = own.at("bowl", 3000), direct = d.x.reduce((q, x, i) => q + (d.y[i] - (d.best.a + s.da) - (d.best.b + s.db) * x) ** 2, 0); t(near(s.sum, direct, 1e-8) && s.sum > d.best.ssr, "and while it rolls"); }
  const pen = own.draw("squares", { x: 80, y: 306, w: 1280, h: 468, foot: 796, W: 1440, H: 900, top: 90, phone: false, unit: 4.6, words: 288, bare: false }, undefined, { tilt: -0.4 }), F = own.light.F;
  const sides = pen.groups.get("squares").at.filter((_, i) => i % 4 === 0).map((i) => [Math.abs(pen.f[i * F + 2] - pen.f[i * F])]), highs = pen.groups.get("squares").at.filter((_, i) => i % 4 === 1).map((i) => Math.abs(pen.f[i * F + 3] - pen.f[i * F + 1]));
  t(sides.length === 100 && sides.every(([a], i) => Math.abs(a - highs[i]) < 0.02), "every square is a square on the screen");
  const area = sides.reduce((q, [a]) => q + a * a, 0), one = own.at("squares", undefined, { tilt: -0.4 }).sum;
  const flat = own.draw("squares", { x: 80, y: 306, w: 1280, h: 468, foot: 796, W: 1440, H: 900, top: 90, phone: false, unit: 4.6, words: 288, bare: false }), rest = flat.groups.get("squares").at.filter((_, i) => i % 4 === 0).reduce((q, i) => q + (flat.f[i * F + 2] - flat.f[i * F]) ** 2, 0);
  t(near(area / rest, one / d.best.ssr, 1e-3), "and their areas add up to the figure, on one scale");
  t(d.slopes.length === d.grid.length && digest(d.slopes[d.here]) === w.data.slopes100, "the thousand slopes are the ones the reference read");
  t(near(d.slopes[d.here][0], w.b), "the first of the thousand samples is ours");
  t(near(d.spread[d.here], w.sd100) && near(d.spread[d.grid.indexOf(300)], w.sd300), "their spread is numpy's standard deviation");
  t(d.grid.every((n, i) => near(d.bell[i], 1 / Math.sqrt(w.sxx[i]))), "the law of the slope has the standard deviation sigma over the root of Sxx");
  t(own.text("bell").figure === own.light.fixed(w.sd100, 3) && own.text("bell").note.includes(own.light.fixed(1 / Math.sqrt(w.sxx[d.here]), 3)), "both are printed");
  t(own.text("bell", undefined, { n: 300 }).figure === own.light.fixed(w.sd300, 3) && /300 observations/.test(own.text("bell", undefined, { n: 300 }).say), "three hundred observations print their own spread");
  t(w.ks > 0.01, "the slopes follow the normal law they are drawn under");
  for (const [level, cover, crit] of w.levels) {
    const s = own.at("intervals", undefined, { level });
    t(near(s.t, crit, 1e-9), `the critical value at ${level} is scipy's`);
    t(s.hits === cover && s.shown === 100 && own.text("intervals", undefined, { level }).figure === `${cover} of 100`, `at ${level} ${cover} of the hundred intervals hold the true slope`);
  }
  t(own.text("intervals").figure === `${w.levels.find((q) => q[0] === 0.95)[1]} of 100`, "the count at 95% is what the picture prints at its end");
  t(own.at("intervals", 1100).shown === 0 && own.at("intervals", 4000).shown < 100 && own.at("intervals", 4000).shown > 10, "an interval is counted when it is open, not before");
  t(own.text("intervals", 2000).figure === `${own.light.fixed(w.b, 2)} \u00b1 ${own.light.fixed(w.levels.find((q) => q[0] === 0.95)[2] * w.se, 2)}` && own.text("intervals", 2000).kind === "Our slope and its 95% interval", "first our own interval stands alone, and is printed");
  const sit = own.pic("intervals").touch, box = { x: 24, y: 272, w: 342, h: 458, foot: 752, W: 390, H: 844, phone: true };
  for (const level of [0.6, 0.8, 0.95]) { const s = own.at("intervals", undefined, { level }), [x, y] = sit.at(s, box); t(x >= 369.9 || near(sit.of(x, y, s, box), level, 1e-6), "the end of our interval gives the level it was drawn from"); }
  const first = own.pic("sample").touch;
  for (const [px, py] of [[-1.3, 2.2], [0.4, -0.7], [2.5, 4.1]]) {
    const s = own.at("sample", undefined, { px, py }), back = first.of(...first.at(s, box), s, box), said = own.text("sample", undefined, { px, py }), tags = own.draw("sample", box, undefined, { px, py }).tags;
    t(near(back.px, px, 1e-9) && near(back.py, py, 1e-9), "a light that is moved stays under the finger, both ways");
    t(said.figure === `${own.light.fixed(px, 1)}, ${own.light.fixed(py, 1)}` && tags.some((q) => q.text === "x " + own.light.fixed(px, 2)) && tags.some((q) => q.text === "y " + own.light.fixed(py, 2)), `and its place is printed: ${said.figure}`);
  }
  { const s = own.at("sample"); t(s.px === d.x[d.mine] && s.py === d.y[d.mine] && own.text("sample").figure === "100", "left alone it is the observation of the sample"); }
  const line = own.pic("squares").touch;
  for (const tilt of [-1, -0.2, 0.5]) { const s = own.at("squares", undefined, { tilt }), [x, y] = line.at(s, box); t(near(line.of(x, y, s, box), tilt, 1e-9), "the finger on the line gives the tilt it was drawn from"); }
  const ball = own.pic("bowl").touch;
  for (const push of [-0.7, 0.1, 0.8]) { const s = own.at("bowl", undefined, { push }), [x, y] = ball.at(s, { ...box, top: 78 }); t(near(ball.of(x, y, s, { ...box, top: 78 }), push, 1e-5), "the finger on the ball gives its slope"); }
  if (!bad.length) bad.push(...lint(own));
  checks++;
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM)), [], "the least squares film");

const PLANTS = [
  ["the line through the origin", "b * s.best.mx, phone", "0 * s.best.mx, phone"],
  ["squares that are not square", "dir * side, side, { tone", "dir * side * 0.8, side, { tone"],
  ["a sum that forgets the intercept", "N * (da + db * s.best.mx) ** 2", "0 * (da + db * s.best.mx) ** 2"],
  ["the spread of the bell halved", "bell: Array.from(sxx, (v) => SIGMA / Math.sqrt(v))", "bell: Array.from(sxx, (v) => SIGMA / Math.sqrt(2 * v))"],
  ["standard errors with n in place of n less two", "/ (N - 2) / sxx[g])", "/ N / sxx[g])"],
  ["critical values of the normal law", "s.t = math.tOut(s.level, N - 2);", "s.t = math.tOut(s.level, 1e5);"],
  ["misses counted as hits", "if (i < s.shown && !miss) s.hits++;", "if (i < s.shown) s.hits++;"],
  ["intervals counted before they open", "Math.round(clamp(s.open - 5, 0, N))", "N"],
  ["our sample left out of the thousand", "if (k === 0 && i < N) y[i]", "if (k === 1 && i < N) y[i]"],
  ["a regression without its mean", "const c = xe - means[g] * e1;", "const c = xe;"],
  ["a picture that ends before its line stands", "[3900, -0.24], [5000, 0]]", "[3900, -0.24], [5000, 0.1]]"],
  ["a finger that reads the wrong line", "return (q - s.best.my) / v - s.best.b;", "return (q - s.best.my) / v;"],
  ["a light whose height reads the ground", "py: (c.base - y) / c.u - 3.6", "py: (c.base - y) / c.u - 3.05"],
  ["the ball beside its own height", "s.sum = s.best.ssr + s.bp * s.bp + s.ap * s.ap;", "s.sum = s.best.ssr + s.bp * s.bp;"],
  ["a sentence of eighteen words", "\"No other straight line leaves a smaller sum.\"", "\"No other straight line that you could draw through this cloud of lights would ever leave a smaller sum.\""],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const whole = (own) => ({ ...own, film: { ...own.film, pictures: own.film.pictures.map((p) => (p.touch ? p : { ...p, touch: { key: "none", min: 0, max: 0 } })) } });
const crowd = (edits) => meetings(whole(bootFilm(FILM, edits))).bad;
assert.deepEqual(crowd(), [], "words keep six pixels between them in every room, wherever a finger leaves the picture");
assert.ok(crowd([["for (const v of box.small ? [0.4, 0.8, 1.2]", "for (const v of box.small ? [0.4, 0.7, 0.8, 0.9, 1.2]"]]).length, "planted: a film whose words meet, and nobody noticed");
console.log(`\u2713 film-ols: ${checks} assertions \u2014 every figure of the least squares film is the one statsmodels and scipy compute from the lights on the screen, ${PLANTS.length} planted wrong builds caught`);
