import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";

const FILM = "site";
if (process.argv.includes("--dump")) {
  const { data: d, pure: P } = bootFilm(FILM).film;
  process.stdout.write(JSON.stringify({ x: [...d.x], y: [...d.y], vol: P.VOL, rho: P.RHO, eta: P.ETA, gamma: P.GAMMA }));
  process.exit(0);
}
const want = JSON.parse(readFileSync(new URL("fixtures-film-site.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-home-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own) {
  const tone = (id, s) => (own.pic(id).figure(s) || {}).tone;
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, d = own.film.data, w = want, L = own.light, P = own.film.pure, F = L.F, N = P.N;
  const ends = (pen, i) => [pen.f[i * F], pen.f[i * F + 1], pen.f[i * F + 2], pen.f[i * F + 3]], core = (pen, i) => pen.f[i * F + 5];
  t(digest(d.x) === w.data.x && digest(d.y) === w.data.y, "the observations on the screen are those the reference was computed from");
  t(near(d.best.a, w.coef[0]) && near(d.best.b, w.coef[1]) && near(d.best.ssr, w.ssr), "the line is statsmodels' least squares");
  t(near(d.typical, w.typical) && own.text("least").figure === L.fixed(w.typical, 2), "the typical miss is the root of the mean squared residual, and it is printed");
  for (const [tilt, miss] of w.off) {
    const l = own.text("least", undefined, { tilt });
    t(near(l.s.now, miss, 1e-9) && l.figure === L.fixed(miss, 2) && l.s.now > d.typical, `a line tilted by ${tilt} misses by ${miss}, more than the best`);
    t(l.say.includes(L.fixed(w.coef[1] + tilt, 2)) && tone("least", l.s) === "amber", `and the sentence names its slope, in amber (${l.say})`);
  }
  t(own.at("least").tilt === 0 && tone("least", own.at("least")) !== "amber", "the story ends on the best line, and the amber goes out");
  t(own.text("python").figure === L.fixed(w.coef[1], 2) && own.at("python").text === `[${L.fixed(w.coef[0], 2)}, ${L.fixed(w.coef[1], 2)}]`, "Python answers with the same two numbers");
  t(own.text("python", 2000).figure === "\u2014", "and before it answers there is no figure");
  for (const [k, n] of w.inside) { const l = own.text("left", undefined, { reach: k }); t(l.s.inside === n && l.figure === L.pct(n / N, 0) && l.say.startsWith(`${n} of ${N} `), `${n} of the misses lie within ${k} of the typical one (${l.say})`); }
  for (const [k, years, below, dense] of w.chance) { const q = P.at(P.slice(years), k); t(near(1 - q.above, below, 1e-7) && near(q.p, dense, 1e-5), `the chance below ${k} in ${years} years is the slope of the put price, ${1 - q.above} against ${below}, and the density its curvature, ${q.p} against ${dense}`); }
  for (let turn = -1.25; turn <= 1.25; turn += 0.25) { const l = own.text("one", undefined, { turn }); t(l.s.miss0 === 0 && l.figure === "0.00", `through one observation a line turned to ${turn} misses by nothing`); }
  const year = P.slice(1), cents = d.cents.k;
  t(cents.length === N - 1 && cents.every((k, i) => Math.abs(1 - P.at(year, k).above - (i + 0.5) / (N - 1)) < 1e-9), "each light on the surface is one hundredth of the chance: the i-th stands at the quantile (i - 1/2) / 100");
  t(new Set([...d.spot].slice(1)).size === N - 1 && [...d.spot].slice(1).every((c, i) => [...d.spot].slice(1).every((e, j) => i === j || (c < e) === (d.miss[i + 1] < d.miss[j + 1]))), "the lights keep their order from the misses to the chances");
  for (const strike of [-0.6, -0.3, Math.log(0.8), -0.1, 0.02, 0.2, 0.45]) {
    const l = own.text("prices", undefined, { strike }), pen = own.draw("prices", SIZES.desk, undefined, { strike }), amber = pen.groups.get("obs").at.filter((i) => pen.f[i * F + 8] === L.TONE.amber).length;
    t(Math.abs(amber - 100 * l.s.chance) <= 0.5 + 1e-9, `below ${strike} ${amber} of the hundred lights are amber, and the chance printed is ${l.figure}`);
    t(l.figure === L.pct(1 - P.at(year, strike).above, 0), "the figure is the model's chance");
  }
  t(/20% or more lower/.test(own.text("prices").say) && Math.abs(Math.exp(own.at("prices").strike) - 0.8) < 1e-9, "the story ends at a fall of a fifth");
  t(/formula/.test(own.text("prices").note), "and says that this surface is a formula");
  for (const size of ["phone", "desk", "wide"]) {
    const box = SIZES[size];
    const lines = ["one", "more", "least", "left", "prices"].map((id) => own.draw(id, box).groups.get("line").at.length);
    t(new Set(lines).size === 1 && lines[0] > 60, `${size}: one line of light travels through five pictures, mark by mark (${lines.join(", ")})`);
    const least = own.draw("least", box), a = least.groups.get("line").at, first = ends(least, a[0]), last = ends(least, a[a.length - 1]), u = box.h / (P.Y1 - P.Y0), rise = (first[1] - last[3]) / u, run = (last[2] - first[0]) / box.w * (P.X1 - P.X0);
    t(near(rise / run, w.coef[1], 1e-4), `${size}: the slope drawn is the slope printed (${rise / run})`);
    const threads = least.groups.get("threads").at, obs = least.groups.get("obs").at;
    t(threads.length === N - 1 && threads.every((i, j) => near(Math.abs(ends(least, i)[3] - ends(least, i)[1]) / u, Math.abs(d.miss[j + 1]), 1e-3)), `${size}: every amber thread is as long as its miss`);
    t(obs.length === N - 1, `${size}: a hundred others and the reader`);
    const surface = own.draw("prices", box), dots = surface.groups.get("obs").at.map((i) => [surface.f[i * F], surface.f[i * F + 1], surface.f[i * F + 4]]);
    t(dots.every((p, i) => dots.every((q, j) => i >= j || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.9 * (p[2] + q[2]))), `${size}: the hundred lights can be counted, none lies on another`);
    t(dots.every((p) => p[0] > 0 && p[0] < box.W && p[1] > 0 && p[1] < box.H), `${size}: and all hundred stand on the screen`);
    const front = surface.groups.get("line").at, sheet = surface.groups.get("sheet").at;
    t(front.every((i) => ends(surface, i)[3] < box.H), `${size}: the front of the surface stays on the screen`);
    t(Math.min(...sheet.filter((i) => core(surface, i) > 0.05).map((i) => ends(surface, i)[1])) > (box.phone ? box.y - 24 : 0), `${size}: its peak stays below the words of a phone and on a desk's screen`);
    const early = own.draw("prices", box, 1500), flat = early.groups.get("sheet").at.filter((i) => core(early, i) > 0.02).length;
    t(flat === 0, `${size}: before it bends there is one curve and no surface (${flat})`);
    for (const [id, key, values] of [["one", "turn", [-0.8, 0.2, 0.9]], ["least", "tilt", [-0.9, 0.3, 0.8]], ["left", "reach", [0.4, 1.2, 2.4]], ["prices", "strike", [-0.5, -0.1, 0.3]]]) for (const v of values) {
      const h = own.pic(id).touch, s = own.at(id, undefined, { [key]: v }), [x, y] = h.at(s, box);
      t(Math.abs(h.of(x, y, s, box) - v) < 2e-3, `${size}, ${id}: the finger at ${v} gives back ${h.of(x, y, s, box)}`);
    }
  }
  const typed = own.draw("python", SIZES.desk, 2000), done = own.draw("python", SIZES.desk), lit = (pen) => pen.groups.get("code").at.filter((i) => core(pen, i) > 0.5).length;
  t(lit(typed) > 10 && lit(typed) < lit(done) && lit(done) === done.groups.get("code").at.length, "the code is written stroke by stroke and stands whole at the end");
  t([...P.CODE.join("")].every((c) => P.GLYPHS[c]), "every letter of the code has its strokes");
  t(own.film.doors.map((q) => q.href).join(" ") === "/lab/ /flows/", "two doors at the end: the Lab and Flows");
  bad.push(...lint(own));
  checks++;
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
if (process.argv.includes("--show")) console.log(judge(bootFilm(FILM)).slice(0, 30));
else assert.deepEqual(judge(bootFilm(FILM)), [], "the film of the site");

const PLANTS = [
  ["misses averaged over the degrees of freedom", "typical = Math.sqrt(best.ssr / N)", "typical = Math.sqrt(best.ssr / (N - 2))"],
  ["a tilt that costs nothing", "s.best.ssr + s.best.sxx * tilt * tilt", "s.best.ssr"],
  ["a tilt counted once", "s.best.sxx * tilt * tilt", "s.best.sxx * Math.abs(tilt)"],
  ["a line that misses its own point", "s.miss0 = s.y[0] - (s.y[0] + s.b * (s.x[0] - s.x[0]));", "s.miss0 = s.y[0] - (s.y[0] + s.b * (s.x[1] - s.x[0]));"],
  ["a wall that counts half the misses", "if (Math.abs(s.miss[i]) <= s.within) s.inside++;", "if (s.miss[i] <= s.within && s.miss[i] >= 0) s.inside++;"],
  ["a chance without the skew", "above: cdf(d2) - phi(d2) * w1 / (2 * r)", "above: cdf(d2)"],
  ["a density without its curvature", "+ 0.5 * w2;", ";"],
  ["lights at the edges of their hundredth", "(i + 0.5) / (N - 1)))", "i / (N - 1) + 1e-6))"],
  ["amber above the price instead of below", "under = s.cents.k[c] <= s.strike;", "under = s.cents.k[c] > s.strike;"],
  ["lights that lose their order", "sort((p, q) => miss[p] - miss[q])", "sort((p, q) => q - p)"],
  ["a line that arrives in one piece", "const thread = (x0, y0, x1, y1) => Array.from({ length: BITS + 1 }, (_, i) => [mix(x0, x1, i / BITS), mix(y0, y1, i / BITS)]);", "const thread = (x0, y0, x1, y1) => [[x0, y0], [x1, y1]];"],
  ["threads to the wrong line", "p.beam(x, c.Y(s.y[i]), x, c.Y(s.a + s.b * s.x[i]), { w: 0.6, core: 0.12", "p.beam(x, c.Y(s.y[i]), x, c.Y(s.a), { w: 0.6, core: 0.12"],
  ["Python answers with the truth we drew from", "s.text = \"[\" + fixed(s.best.a, 2)", "s.text = \"[\" + fixed(TRUE_A, 2)"],
  ["a figure before the answer", "figure: (s) => (s.done ? fixed(s.best.b, 2) : \"\\u2014\")", "figure: (s) => fixed(s.best.b, 2)"],
  ["a surface that is there from the start", "on = clamp(s.rise * 2.4 - 0.4, 0, 1)", "on = 1"],
  ["a story that stops off the best line", "[4000, -0.24], [5000, 0]", "[4000, -0.24], [5000, -0.05]"],
  ["lights off the edge of the screen", "(box.phone ? 0.57 : 1.5) / WIDE", "(box.phone ? 0.92 : 2.2) / WIDE"],
  ["a formula sold as prices", "Each light is one in a hundred. This is a formula; Flows reads it from option prices.", "Each light is one in a hundred, read from option prices."],
];
let caught = 0;
for (const [what, from, to] of PLANTS) {
  let bad = [];
  try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (err) { if (/no longer applies/.test(err.message)) throw err; bad = [err.message]; }
  if (process.env.SHOW) console.log(what, "|", bad[0]);
  assert.ok(bad.length > 0, `the wrong build "${what}" passes`);
  caught++;
}
console.log(`film-site: ${checks} checks, ${caught} planted wrong builds caught`);
