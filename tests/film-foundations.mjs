import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { meetings } from "./lib/film-apart.mjs";

const FILM = "foundations";
if (process.argv.includes("--dump")) {
  const d = bootFilm(FILM).film.data;
  await new Promise((done) => process.stdout.write(JSON.stringify({ wait: [...d.wait], own: [...d.own], picks: [...d.picks], at: [...d.at] }), done));
  process.exit(0);
}
const want = JSON.parse(readFileSync(new URL("fixtures-film-foundations.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-a-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, d = own.film.data, w = want, L = own.light, P = own.film.pure, F = L.F, lit = (pen, i) => pen.f[i * F + 5] > 1e-3;
  t(digest(d.wait) === w.data.wait, "the waits on the screen are the waits the reference was computed from");
  t(digest(d.paths.slice(1).flatMap((p) => [...p])) === w.data.ghosts, "the hundred ghosts are running averages of their own waits");
  t(digest(d.boot) === w.data.boot, "each redrawn average is the average of the waits that were picked");
  t(w.exponential > 0.01, "the waits are exponential with mean five");
  t(d.wait[0] === w.first && own.text("one").figure === L.fixed(w.first, 1) + " min", "the first figure is our wait");
  for (const [mark, longer] of w.longer) t(own.text("one", undefined, { mark }).say === `${L.pct(longer)} of all waits are longer than this one.` && own.text("one", undefined, { mark }).figure === L.fixed(mark, 1) + " min", `how many wait longer than ${mark} minutes`);
  t(near(d.average, w.average) && near(d.median, w.median) && d.long === w.long, "average, median and the long waits of nine thousand");
  t(own.text("many").note === `Of all 9,000: average ${L.fixed(w.average, 2)} minutes, median ${L.fixed(w.median, 2)}.` && own.text("many").figure === "9,000", "and they are printed");
  for (const [n, mid, sd, theory] of w.sizes) {
    const s = own.at("averages", undefined, { n }), l = own.text("averages", undefined, { n });
    t(s.size === n && near(s.mid, mid) && near(s.sd, sd), `averages of ${n}: their mean and spread`);
    t(l.figure === `${L.fixed(mid, 1)} \u00b1 ${L.fixed(sd, 1)}` && l.note.includes(L.fixed(theory, 2)), `averages of ${n}: printed beside the theory`);
  }
  for (const [n, v, p] of w.laws) t(near(P.lawOf(n)(v), p, 1e-9), `the exact law of an average of ${n} at ${v}`);
  t(Math.abs(w.critical - 1.96) < 1e-3, "1.96 is the normal's");
  for (const [i, n, mean, half, inside] of w.stops) {
    const s = own.at("funnel", undefined, { u: i / 44 });
    t(s.count === n && near(s.now, mean) && near(s.half, half) && s.inside === inside, `after ${n} waits: our average, the funnel and the ghosts inside it`);
    t(own.text("funnel", undefined, { u: i / 44 }).note.includes(`Here: ${inside} of 100`), `after ${n} waits: the count is printed`);
  }
  t(own.at("funnel").count === 2000, "the road ends at two thousand waits");
  t(near(own.at("bootstrap").se, w.boot) && near(own.at("bootstrap").plain, w.formula) && near(own.at("bootstrap").mid, w.ours), "the bootstrap standard error of a thousand redraws beside the formula");
  t(near(own.at("bootstrap", 5200).se, w.boot30), "and of the first thirty while they come");
  t(own.text("bootstrap").figure === L.fixed(w.boot, 2) + " min" && own.text("bootstrap").note.includes(L.fixed(w.formula, 2)) && own.text("bootstrap").note.includes(L.fixed(w.truth, 2)), "all three are printed");
  t(own.text("bootstrap", 200).kind === "Average of our thirty waits" && own.text("bootstrap", 200).figure === L.fixed(w.ours, 2) + " min", "before the first redraw the figure is our average, and says so");
  t(w.rows[0] === 30 && w.rows[1] === 30 && w.even > 0.001, "every redraw picks thirty, each wait as often as the next");
  for (const [far, se, mid, plain] of w.fars) { const s = own.at("bootstrap", undefined, { far }); t(near(s.se, se) && near(s.mid, mid) && near(s.plain, plain), `our wait moved to ${far}: every figure follows`); }
  for (const size of ["phone", "desk", "wide"]) {
    const box = SIZES[size];
    for (const ms of [1200, 3000, 9000]) { const pen = own.draw("many", box, ms), s = own.at("many", ms), at = pen.groups.get("draw").at, seen = at.filter((i) => lit(pen, i)).length, shown = d.wait.reduce((q, v, i) => q + (i && v < 28 && i < s.land ? 1 : 0), 0); t(at.length === 9000 && Math.abs(seen - shown) <= 1, `${size}: the lights in the picture at ${ms} are the count (${seen}, ${shown})`); }
    const down = own.draw("many", box), rest = down.groups.get("draw").at.map((i) => down.f[i * F + 1]);
    for (const ms of [2000, 4100]) { const pen = own.draw("many", box, ms), landed = pen.groups.get("draw").at.filter((i, k) => Math.abs(pen.f[i * F + 1] - rest[k]) < 1e-3).length; t(Math.abs(landed - own.at("many", ms).count) <= 3 && own.text("many", ms).figure === L.fixed(own.at("many", ms).count), `${size}: the figure at ${ms} is the number of lights that have landed (${landed})`); }
    const stand = (u) => { const pen = own.draw("funnel", box, undefined, { u }), at = pen.groups.get("stand").at; return at.filter((i) => pen.f[i * F + 8] === L.TONE.amber && lit(pen, i)).length; };
    for (const [i, , , , inside] of w.stops.slice(2)) t(stand(i / 44) === 100 - inside, `${size}: the amber ones are those outside the funnel at stop ${i}`);
    { const pen = own.draw("many", box), at = pen.groups.get("law").at, c = box.w / 28, dust = pen.groups.get("draw").at, rows = new Map(); for (const i of dust) if (lit(pen, i)) { const x = pen.f[i * F]; rows.set(x, (rows.get(x) || 0) + 1); }
      const xs = [...rows.keys()].sort((a, b) => a - b), pitch = xs[1] - xs[0], tall = (x) => { const j = Math.min(at.length - 1, Math.floor((x - box.x) / (box.w / at.length))); return box.y + box.h - pen.f[at[j] * F + 1]; }, step = Math.min(...dust.filter((i) => lit(pen, i)).map((i) => box.y + box.h - pen.f[i * F + 1])) * 2, sum = [0, 0];
      for (const x of xs.slice(0, Math.floor(xs.length / 3))) { sum[0] += rows.get(x) * step; sum[1] += tall(x); }
      t(Math.abs(sum[0] / sum[1] - 1) < 0.03 && pitch > 0 && c > 0, `${size}: the piles stand as high as the law says (${(sum[0] / sum[1]).toFixed(3)})`); }
    const pen = own.draw("averages", box), at = pen.groups.get("mean").at, xs = at.map((i) => pen.f[i * F]), mid = xs.reduce((a, b) => a + b, 0) / xs.length, truth = box.x + 5 / 12 * box.w;
    t(at.length === 300 && Math.abs(mid - truth) < box.w * 0.012, `${size}: three hundred averages stand around five`);
    for (const n of [1, 3, 30]) { const q = own.draw("averages", box, undefined, { n }), seen = q.groups.get("mean").at.filter((i) => lit(q, i)).length, inside = d.ranked[n - 1].filter((v) => v < 12).length; t(Math.abs(seen - inside) <= 1, `${size}: with ${n} in each average the frame holds ${inside} (${seen})`); }
    for (const [name, key, values] of [["one", "mark", [3, 9, 21]], ["averages", "n", [3, 11, 24]], ["funnel", "u", [0.25, 0.5, 0.75]], ["bootstrap", "far", [1.5, 9, 18]]]) for (const v of values) { const touch = own.pic(name).touch, s = own.at(name, undefined, { [key]: v }), [x, y] = touch.at(s, box); t(Math.abs(touch.of(x, y, s, box) - v) < (name === "averages" ? 1e-6 : 0.015), `${size}, ${name}: the finger gives back the number it was drawn from (${v}, ${touch.of(x, y, s, box)})`); }
  }
  if (!bad.length) bad.push(...lint(own));
  checks++;
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM)), [], "the foundations film");

const PLANTS = [
  ["waits that are not exponential", "() => MEAN * r.expo()), order", "() => 2 * MEAN * r.uniform()), order"],
  ["averages divided by thirty from the start", "sum.map((v) => v / (k + 1))", "sum.map((v) => v / EACH)"],
  ["a running average one wait behind", "p[i++] = s / n;", "p[i++] = s / (n + 1);"],
  ["a funnel of one spread", "s.half = 1.96 * MEAN / Math.sqrt(s.count)", "s.half = MEAN / Math.sqrt(s.count)"],
  ["ghosts counted from our average", "Math.abs(s.paths[g][s.stop] - MEAN) <= s.half", "Math.abs(s.paths[g][s.stop] - s.now) <= s.half"],
  ["a redraw of twenty-nine", "for (let k = 0; k < EACH; k++) { const i = r.int(EACH);", "for (let k = 1; k < EACH; k++) { const i = r.int(EACH);"],
  ["a bootstrap that forgets our moved wait", "s.boot[b] + s.mine[b] * (x - x0) / EACH", "s.boot[b]"],
  ["our wait counted once in every redraw", "s.mine[b] * (x - x0) / EACH", "(x - x0) / EACH"],
  ["the formula without its root", "math.sd(sample) / Math.sqrt(EACH)", "math.sd(sample) / EACH"],
  ["the law of a sum, not of an average", "(n - 1) * Math.log(n * m / MEAN) - n * m / MEAN - f", "(n - 1) * Math.log(m / MEAN) - m / MEAN - f"],
  ["the average printed as the median", "average ${fixed(s.average, 2)} minutes, median ${fixed(s.median, 2)}", "average ${fixed(s.median, 2)} minutes, median ${fixed(s.average, 2)}"],
  ["long waits not counted", "q + (v >= LONG ? 1 : 0)", "q + (v > 2 * LONG ? 1 : 0)"],
  ["amber for those inside", "out = Math.abs(v - MEAN) > s.half && v", "out = Math.abs(v - MEAN) <= s.half && v"],
  ["lights that land before they are counted", "s.count = clamp(Math.round(s.land - AIR), 1, N)", "s.count = clamp(Math.round(s.land * 1.2), 1, N)"],
  ["shorter waits counted as longer", "`${pct(Math.exp(-s.mark / MEAN))} of all", "`${pct(1 - Math.exp(-s.mark / MEAN))} of all"],
  ["a finger that forgets the square", "line(box, 0, SPAN).back(x) - MEAN)) ** 2", "line(box, 0, SPAN).back(x) - MEAN)) ** 1"],
  ["averages beyond the frame heaped at its edge", "out = g.v[k] >= SPAN;", "out = false;"],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const whole = (own) => ({ ...own, film: { ...own.film, pictures: own.film.pictures.map((p) => (p.touch ? p : { ...p, touch: { key: "none", min: 0, max: 0 } })) } });
const crowd = (edits) => meetings(whole(bootFilm(FILM, edits))).bad;
assert.deepEqual(crowd(), [], "words keep six pixels between them in every room, wherever a finger leaves the picture");
assert.ok(crowd([["&& c.X(v) < stop", ""]]).length, "planted: a film whose words meet, and nobody noticed");
console.log(`\u2713 film-foundations: ${checks} assertions \u2014 nine thousand waits, their averages, the funnel and the bootstrap are what numpy and scipy give for the lights on the screen, under the finger too, ${PLANTS.length} planted wrong builds caught`);
