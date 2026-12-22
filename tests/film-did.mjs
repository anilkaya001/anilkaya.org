import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { apart } from "./lib/film-apart.mjs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";

const FILM = "did";
if (process.argv.includes("--dump")) {
  const own = bootFilm(FILM), d = own.film.data;
  process.stdout.write(JSON.stringify({ g: d.shops.map((s) => s.g), y: d.shops.map((s) => [...s.y]), law: own.film.LAW }));
  process.exit(0);
}

const want = JSON.parse(readFileSync(new URL("fixtures-film-did.json", import.meta.url), "utf8"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-b-fixtures.py", import.meta.url))).digest("hex");
let checks = 0;

function judge(own, whole = false) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, q = own.film.data.q, w = want, F = own.light.F, { fixed, signed } = own.light;
  const same = (e, r) => near(e.est, r[0]) && near(e.se, r[1]) && near(e.lo, r[2]) && near(e.hi, r[3]);
  t(digest(own.film.data.shops.flatMap((s) => [...s.y]), 1) === w.data && own.film.data.shops.length === 80, "the eighty shops on the screen are the ones the reference was computed from");
  t(q.a.every((v, i) => near(v, w.a[i])) && q.b.every((v, i) => near(v, w.b[i])), "the two lines are the regions' means");
  t(near(q.gap, w.gap) && near(q.stray, w.stray) && near(q.gainA, w.gainA) && near(q.gainB, w.gainB), "gap, its largest stray and both gains");
  t(near(q.crit, w.crit) && q.dates.slice(1).every((e, i) => same(e, w.dates[i])), "every date of the law gives the estimate and the interval of the regression with HC2 errors");
  t(q.dates.slice(1).every((e, i) => near(e.est, w.fixed[i], 1e-8) && near(e.se, w.clustered[i], 1e-8)), "and those of the panel regression with shop and quarter effects, clustered by shop");
  t(q.quarters.every((e, i) => same(e, w.quarters[i])), "every quarter against quarter 6");
  t(q.quarters.filter((_, i) => i !== 5).every((e, i) => near(e.est, w.event[i], 1e-8)), "the leads and lags are the event study's");
  for (const [bend, effect] of w.bends) { t(near(q.effect(bend), effect), `a drift of ${bend} leaves ${effect.toFixed(2)}`); t(own.text("path", undefined, { bend }).figure === signed(effect, 1), `and prints it, drift ${bend}`); }
  t(near(q.even, w.even, 1e-7) && /did nothing/.test(own.text("path", undefined, { bend: q.even }).say), "the drift that leaves nothing of the effect");
  t(own.text("step").figure === fixed(w.gap, 1) && own.text("step").note.includes(fixed(w.stray, 2)), "the step prints the gap and how far it strays");
  { const s = own.text("step", undefined, { lift: 5.1 }); t(s.figure === "0.0" && /lies on region A/.test(s.say), "lifted by the gap, B lies on A"); }
  t(own.text("law").figure === signed(w.gainA, 1) && own.text("law").say.includes(fixed(w.gainA, 1)) && own.text("law").note.includes(fixed(w.gainB, 1)), "the law prints both gains");
  w.walk.forEach(([a, b], k) => { const l = own.text("law", undefined, { go: 6 + k }); t(near(l.s.up[0], a) && near(l.s.up[1], b) && l.figure === signed(a, 1) && l.say.includes(`gain${k < 5 ? "ed" : ""} ${fixed(a, 1)}`) && l.note.includes(`gained ${fixed(b, 1)} as well`), `${k + 1} quarters into the law`); });
  t(own.text("path").figure === signed(w.dates[5][0], 1) && fixed(Math.round(w.gainA * 10) / 10 - Math.round(w.gainB * 10) / 10, 1) === fixed(w.dates[5][0], 1), "the effect is one gain less the other, in print as well");
  for (const bend of [-4, 0, 3]) { const path = w.gainB + bend * 3.5 / 6, l = own.text("path", undefined, { bend }); t(l.figure === signed(w.gainA - path, 1) && l.note.startsWith(signed(w.gainA, 1) + " less " + signed(path, 1) + "."), `a path bent by ${bend} is what the printed gain is less`); }
  { const leads = w.quarters.slice(0, 5).filter((e) => e[2] <= 0 && e[3] >= 0).length, l = own.text("leads"); t(leads === 5 && /^The early intervals hold zero/.test(l.say) && l.figure === signed(w.quarters[11][0], 1) && l.say.includes(fixed(w.quarters[11][0], 1)), "all five leads hold zero and the last lag is printed"); }
  for (let k = 0; k < 12; k++) { const l = own.text("leads", undefined, { t: k }), e = w.quarters[k]; t(l.figure === signed(e[0], 1) && (k === 5 ? /yardstick/.test(l.say) : e[2] <= 0 ? /holds zero/.test(l.say) : /clear of zero/.test(l.say)), `quarter ${k + 1} says what its interval says`); }
  for (let d = 1; d <= 6; d++) { const l = own.text("placebo", undefined, { when: d }), e = w.dates[d - 1]; t(l.figure === signed(e[0], 1) && l.note.includes(fixed(e[2], 1) + " to " + fixed(e[3], 1)) && (d === 6 ? /true date/.test(l.say) : e[2] <= 0 && e[3] >= 0 && /nothing is found/.test(l.say)), `the date before quarter ${d + 1}`); }
  for (const size of ["phone", "desk", "wide"]) {
    const box = SIZES[size], pen = own.draw("step", box), at = (g) => pen.groups.get(g).at.map((i) => Array.from(pen.f.subarray(i * F, i * F + 5))), px = (v) => v * (at("rung")[0][1] - at("rung")[0][3]) / (w.a[0] - w.b[0]);
    t(at("rung").every((m, k) => Math.abs(m[1] - m[3] - px(w.a[k] - w.b[k])) < 0.02), `${size}: every rung is as long as its quarter's gap`);
    const lift = own.draw("step", box, undefined, { lift: 2 }), r = lift.groups.get("rung").at.map((i) => lift.f[i * F + 1] - lift.f[i * F + 3]);
    t(r.every((v, k) => Math.abs(v - px(w.a[k] - w.b[k] - 2)) < 0.02), `${size}: and shorter by what B is lifted`);
    const law = own.draw("law", box, undefined, { go: 8 }), bar = ["A", "B"].map((n) => { const i = law.groups.get("gain" + n).at[0]; return law.f[i * F + 1] - law.f[i * F + 3]; });
    t(Math.abs(bar[0] / bar[1] - w.walk[2][0] / w.walk[2][1]) < 1e-3, `${size}: both gains are drawn to one scale, three quarters into the law`);
    const path = own.draw("path", box), fill = path.groups.get("effect").at.map((i) => [path.f[i * F], path.f[i * F + 1], path.f[i * F + 3], path.f[i * F + 8]]), last = fill.at(-1);
    t(fill.length > 20 && fill.every((m) => m[2] < m[1] + 0.02 && m[3] === own.light.TONE.up) && fill.some((m) => m[1] - m[2] > 0.8 * px(2)), `${size}: the gap after the law is filled between the dashed path and region A`);
    t(last[0] < own.pic("path").touch.at(own.at("path"), box)[0] + 0.5, `${size}: and ends at quarter 12`);
    const lead = own.draw("leads", box), spans = lead.groups.get("span").at.map((i) => [lead.f[i * F + 1], lead.f[i * F + 3]]), unit = (spans[0][1] - spans[0][0]) / (w.quarters[0][3] - w.quarters[0][2]);
    t(spans.length === 11 && spans.every(([a, b], k) => { const e = w.quarters[k < 5 ? k : k + 1]; return Math.abs(b - a - unit * (e[3] - e[2])) < 0.02; }), `${size}: every interval is drawn to one scale`);
  }
  for (const [name, key, list] of [["step", "lift", [0, 3, 8]], ["law", "go", [6, 8.5, 11]], ["path", "bend", [-6, 0, 4.6, 7]], ["leads", "t", [0, 5, 11]], ["placebo", "when", [1, 3, 6]]]) for (const v of list) { const p = own.pic(name).touch, s = own.at(name, undefined, { [key]: v }), box = SIZES.phone; t(near(p.of(...p.at(s, box), s, box), v, 1e-6), `the finger on ${name} at ${v} reads ${v}`); }
  if (whole) { bad.push(...lint(own)); checks++; }
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.deepEqual(judge(bootFilm(FILM), true), [], "the difference in differences film");

const PLANTS = [
  ["the second difference left out", "est = mean(p) - mean(q), se", "est = mean(p), se"],
  ["the control's variance left out of the error", "Math.sqrt(variance(p) / p.length + variance(q) / q.length)", "Math.sqrt(variance(p) / p.length)"],
  ["an interval of the normal law", "crit = tOut(0.95, A.length + B.length - 2)", "crit = 1.959964"],
  ["the after period counted from the law's own quarter before", "over(s.y, d, end) - over(s.y, 0, d)", "over(s.y, d, end) - over(s.y, 0, d - 1 || 1)"],
  ["placebo dates that look past the law", "const end = d === LAW ? T : LAW;", "const end = T;"],
  ["leads against the first quarter", "twice((s) => s.y[t] - s.y[LAW - 1])", "twice((s) => s.y[t] - s.y[0])"],
  ["a dashed path without its gap", "b.map((v, t) => v + gap + (t >= LAW", "b.map((v, t) => v + 0.8 * gap + (t >= LAW"],
  ["a drift that arrives at once", "bend * (t - LAW + 1) / (T - LAW) : 0", "bend : 0"],
  ["a bent path whose gain stays region B's", "signed(s.q.gainA - s.e, 1)", "signed(s.q.gainB, 1)"],
  ["the gain of region B printed as A's", "A's shops gain \" + fixed(s.q.gainA, 1)", "A's shops gain \" + fixed(s.q.gainB, 1)"],
  ["a running gain that counts the quarters before", "mean(y.slice(LAW, s.n + 1))", "mean(y.slice(0, s.n + 1))"],
  ["a lifted B whose rungs stay", "y0 = c.Y(q.b[t] + up), y1 = c.Y(q.a[t]);", "y0 = c.Y(q.b[t]), y1 = c.Y(q.a[t]);"],
  ["leads that all hold zero whatever they are", "held: leads.filter((q) => q.lo <= 0 && q.hi >= 0).length", "held: 4"],
  ["a shop drawn from another seed", "SEED = \"did 40\"", "SEED = \"did 41\""],
  ["a finger that forgets the drift's start", ".V(y) - s.q.path(0)[T - 1]", ".V(y) - s.q.b[T - 1]"],
];
const alive = [];
for (const [name, from, to] of PLANTS) { let bad; try { bad = judge(bootFilm(FILM, [[from, to]])); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
const rooms = apart(FILM, [["two regions whose names lie on each other", "Math.max(0, 11 * p.z - Math.abs(yb - ya) / 2)", "0"]]);
console.log(`\u2713 film-did: ${checks} assertions \u2014 every figure of the film is the one statsmodels computes from the shops on the screen, ${PLANTS.length + 1} planted wrong builds caught, no word meets another in ${rooms} rooms`);
