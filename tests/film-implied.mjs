import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootFilm, lint, near, SIZES } from "./lib/film-boot.mjs";
import { apart } from "./lib/film-apart.mjs";
import { answer, grips, kin, labels, prove, speaks } from "./lib/film-proof.mjs";
import { clean, ringed, roomy, wide } from "./lib/film-room.mjs";

const FILM = "implied";
answer({ "--dump": () => { const { film } = bootFilm(FILM), d = film.data; return { gain: d.gain, news: [...d.news], first: d.rows.map((r) => r[0]), rows: d.rows }; } });

const want = JSON.parse(readFileSync(new URL(`./fixtures-film-${FILM}.json`, import.meta.url), "utf8"));
assert.equal(want.provenance.generator_sha256, createHash("sha256").update(readFileSync(new URL("./gen-films-bayes-implied-fixtures.py", import.meta.url))).digest("hex"), "the fixture was written by the generator as it stands: run it again");

function judge(own, t) {
  const d = own.film.data, P = own.film.pure, L = own.light, F = L.F, w = want, two = (v) => L.fixed(v, 2), whole = (v) => L.fixed(v);
  const all = (pen, name) => pen.groups.get(name).at.map((i) => Array.from(pen.f.subarray(i * F, i * F + F)));
  const LOOK = ["phone", "desk", "figure"], close = (a, b, e = 0.05) => Math.abs(a - b) < e;

  for (const [falls, chance, today] of w.fear) {
    const own1 = { fear: falls }, s = own.at("fear", undefined, own1), l = own.text("fear", undefined, own1);
    t(near(s.priced, chance, 1e-8) && l.figure === whole(100 * chance) + " cents", `with a fear of ${falls} the ticket costs ${chance}`);
    t(near(s.today, today, 1e-8), `and the fund costs ${today} today`);
    t(near(s.happens, w.fear[0][1], 1e-8) && l.say.includes(whole(100 * w.fear[0][1])), "what happens stays as it is");
  }
  for (const [falls, places] of w.marks) { const q = own.at("fear", undefined, { fear: falls }).q; t(places.every((x, i) => close(q.at[9 * i], x, 0.012)), `with a fear of ${falls} every ninth cent lies where scipy finds its place`); }
  t(own.text("fear").figure === "29 cents" && /14 years of 100/.test(own.text("fear").say) && own.text("fear", undefined, { fear: 1 }).figure === "14 cents", "29 cents for 14 years of 100, and 14 without fear");
  for (const size of LOOK) for (const falls of [1, 4, 8]) {
    const pen = own.draw("fear", SIZES[size], undefined, { fear: falls }), line = all(pen, "line")[0][0], up = all(pen, "years"), down = all(pen, "cents"), ground = all(pen, "ground")[0][1], s = own.at("fear", undefined, { fear: falls });
    const lit = (rows) => rows.filter((q) => q[5] > 2).length;
    t(up.length === 100 && down.length === 100 && up.every((q) => q[1] <= ground + 0.01) && down.every((q) => q[1] >= ground - 0.01), `${size}: a hundred years above the line and a hundred cents below it`);
    t(Math.abs(lit(up) - 100 * s.happens) < 1 && Math.abs(lit(down) - 100 * s.priced) < 1 && up.every((q) => q[5] > 2 === q[0] < line) && down.every((q) => q[5] > 2 === q[0] < line), `${size}: at ${falls} the lit ones are those left of 90, as many as the figure says`);
  }

  for (const [rent, forward, call, put, missing] of w.line) {
    const s = own.at("line", undefined, { rent }), l = own.text("line", undefined, { rent });
    t(near(s.f, forward, 1e-7) && near(s.call, call, 1e-7) && near(s.put, put, 1e-7) && near(s.missing, missing, 1e-6), `at a rent of ${rent} the integrals of the law give ${forward}, ${call}, ${put} and ${missing}`);
    t(l.figure === "$" + two(missing) + " rent" && (rent === 0 || /same/.test(l.say) === Math.abs(call - put) < 0.02) && (rent < 0.005 || Math.abs(rent - 0.04) < 1e-9 || l.say.includes(`Call ${two(call)}, put ${two(put)}:`) && /gap is rent, less/.test(l.say) === put > call), `and the words say so: ${l.figure}, ${l.say}`);
  }
  t(own.text("line").figure === "$2.96 rent" && w.line[12][3] > w.line[12][2] && /put costs more than the call/.test(own.text("line").say) && own.text("line").note.includes("12%") && /same/.test(own.text("line", undefined, { rent: 0.04 }).say), "2.96 are missing at rest, and at the rate of interest call and put cost the same");
  for (const size of LOOK) for (const rent of [0, 0.12, 0.24]) {
    const pen = own.draw("line", SIZES[size], undefined, { rent }), zero = all(pen, "ground")[0][1], dots = all(pen, "cents"), tops = all(pen, "years"), gaps = all(pen, "missing"), s = own.at("line", undefined, { rent }), unit = (tops[9][1] - tops[0][1]) / (P.black(s.f, 80, 1) + P.black(s.f, 80, -1)), me = all(pen, "me")[0];
    if (rent === 0.12) t(w.ladder.every(([c, p], i) => close((zero - tops[i][1]) / unit, c, 0.02) && close((tops[9 + i][1] - zero) / unit, p, 0.02)), `${size}: every call and every put is as long as its price`);
    t(dots.every((q, i) => close((zero - q[1]) / unit, P.D * (s.f - 80 - 5 * i), 0.02)), `${size}: call less put lies on one line, at ${rent}`);
    t(gaps.every((q) => close((q[3] - q[1]) / unit, s.missing, 0.02)), `${size}: the same ${two(s.missing)} is missing at every strike`);
    t(["rent " + two(s.missing), "forward " + two(s.f), "without rent"].every((q) => pen.tags.some((c) => c.text === q)), `${size}: the picture names the rent, the forward and the line without it, at ${rent}`);
    t(close(me[1], zero, 0.01) && close(me[0], dots[4][0] + (s.f - 100) / 5 * (dots[5][0] - dots[4][0]), 0.05), `${size}: the finger holds the forward, where the line crosses nothing`);
    t([...tops, ...dots].every((q) => q[1] > SIZES[size].y - 1 && q[1] < SIZES[size].y + SIZES[size].h + 1), `${size}: no price leaves the picture at ${rent}`);
  }

  t(w.prices.every((v, i) => near(d.fair[i], v, 1e-7)) && w.vols.every((v, i) => near(d.vols[i], v, 1e-7)), "the fair prices and their volatilities are scipy's");
  for (const [cents, chance] of w.pushed) { const s = own.at("wiggle", undefined, { cents }), l = own.text("wiggle", undefined, { cents }); t(Math.abs(s.q - chance) < 1e-8, `${cents} cents away the spline's law says ${chance} at 90: ${s.q}`); t(l.figure === L.fixed(100 * chance, 1) + "%" || Math.abs(chance) < 1e-6, `and the figure prints it: ${l.figure}`); }
  for (const [cents, places] of w.away) { const s = own.at("wiggle", undefined, { cents }); t(places.every(([k, q]) => Math.abs(P.chance(s.curve, k) - q) < 2e-6), `the law with ${cents} cents is the second difference of the prices it gives`); }
  t(/gone/.test(own.text("wiggle", undefined, { cents: w.zero }).say) && own.text("wiggle").figure.startsWith("\u2212") && /inside its bar/.test(own.text("wiggle").note), "a chance dies inside the bid and the ask");
  t(d.fair[4] + 0.05 < 0.75 && d.fair[4] - 0.03 > 0.65, "the finger never takes the price out of its bar");
  for (const size of LOOK) for (const cents of [-3, 0, 4, 5]) {
    const pen = own.draw("wiggle", SIZES[size], undefined, { cents }), bars = all(pen, "years"), dots = all(pen, "cents"), law = all(pen, "law"), ground = all(pen, "ground")[0][1], me = all(pen, "me")[0], s = own.at("wiggle", undefined, { cents });
    t(bars.every((q, i) => dots[i][1] <= Math.max(q[1], q[3]) + 0.01 && dots[i][1] >= Math.min(q[1], q[3]) - 0.01), `${size}: at ${cents} cents the curve passes every bar between its ends`);
    t(law.every((q) => q[8] === L.TONE.amber === q[3] > ground + 1e-6), `${size}: amber is what lies below nothing`);
    t(close((ground - me[1]) / (ground - law[80 * (law.length - 1) / 140 | 0][3]), s.q / P.chance(s.curve, 80 + 35 * (80 * (law.length - 1) / 140 | 0) / (law.length - 1)), 0.01), `${size}: the finger is as high as the chance at 90`);
  }

  t(d.gain.every((g, i) => g === w.gain[i]), "the 480 months are those of the lesson, to the point");
  w.t.forEach((v, i) => { const s = own.at("decade", undefined, { day: 120 + i }); t(near(s.ten.t, v, 1e-9) && s.ten.worst === w.worst[i], `ten years that end in month ${120 + i} have a t of ${v}`); if (i % 7 === 0) t(own.text("decade", undefined, { day: 120 + i }).figure === L.fixed(v, 1), "and the figure prints it"); });
  t(own.text("decade").figure === L.fixed(w.t[5], 1) && own.text("decade").say.includes(L.fixed(w.t[4], 1)) && w.t[4] > 15 * w.t[5], "one month takes the evidence away");
  for (const size of LOOK) for (const day of [120, 125, 333, 480]) {
    const pen = own.draw("decade", SIZES[size], undefined, { day }), b = SIZES[size], path = all(pen, "years"), me = all(pen, "me")[0], mean = all(pen, "average")[0], sum = d.sum;
    t(path.length === 480 && path.every((q, i) => close(q[3], b.y + b.h - sum[i + 1] / sum[480] * b.h, 0.06)), `${size}: the path is the sum of the months`);
    t(close(me[1], path[day - 1][3], 0.01) && close(me[0], b.x + day / 480 * b.w, 0.05), `${size}: the finger stands at the end of the ten years`);
    t(close(mean[1], day > 120 ? path[day - 121][3] : b.y + b.h, 0.06) && close(mean[3], me[1], 0.01), `${size}: the ice line joins both ends of them`);
  }

  for (const [push, share] of w.pins) { const s = own.at("strike", undefined, { push }), l = own.text("strike", undefined, { push }); t(near(s.near, share, 1e-8) && l.figure === whole(100 * share) + " of 100", `a push of ${push} ends at the strike on ${share} of the days`); t(/lean/.test(l.say) === push > 0.03 && /chase/.test(l.say) === push < -0.03, "and the sentence knows the side"); }
  t(own.text("strike").figure === "29 of 100" && own.text("strike", undefined, { push: 0 }).figure === "13 of 100" && own.text("strike", undefined, { push: -0.7 }).figure === "2 of 100", "29, 13 and 2 days in 100, as the lesson says");
  for (const [push, marks] of w.paths) t(marks.every(([m, v]) => Math.abs(P.price(d.news[m], 1 - m / 390, push) - v) < 1e-6), `with a push of ${push} the day runs where scipy's root finder puts it`);
  for (const [push, marks] of w.closes) { const s = own.at("strike", undefined, { push }); t(marks.every((v, i) => Math.abs(s.closes[11 * i] - v) < 1e-6), `and so do the hundred closes with ${push}`); }
  for (const size of LOOK) for (const push of [-0.7, 0, 1, 1.5]) {
    const pen = own.draw("strike", SIZES[size], undefined, { push }), closes = all(pen, "closes"), s = own.at("strike", undefined, { push }), line = all(pen, "ground")[0][1], lit = closes.filter((q) => q[5] > 2), dim = closes.filter((q) => q[5] <= 2), off = (q) => Math.abs(q[1] - line);
    t(lit.length === Math.round(100 * s.near) && Math.max(...lit.map(off)) <= Math.min(...dim.map(off)) + 0.01, `${size}: with ${push} the lit closes are the ${lit.length} nearest the strike`);
    t(closes.every((q) => q[0] <= SIZES[size].x + SIZES[size].w + 1), `${size}: no close leaves the picture`);
    const pile = all(pen, "pile"), me = all(pen, "me")[0], foot = pile[0][0] - (pile[40][0] - pile[0][0]) / (P.dense(100, push) / P.dense(97.28, push) - 1), area = pile.reduce((a, q) => a + ((q[0] + q[2]) / 2 - foot) * (q[1] - q[3]), 0), band = pile.filter((q) => Math.abs((q[1] + q[3]) / 2 - line) <= Math.abs(pile[0][1] - line) * 0.25 / 2.72).reduce((a, q) => a + ((q[0] + q[2]) / 2 - foot) * (q[1] - q[3]), 0);
    t(close(me[0], pile[40][0], 0.01) && close(me[1], line, 0.01), `${size}: with ${push} the finger holds the pile where it stands at the strike`);
    t(area > 0 && Math.abs(band / area - s.near) < 0.035 + 0.08 * s.near, `${size}: with ${push} the part of the pile within 25 cents is the share that is printed: ${(band / area).toFixed(3)} and ${s.near.toFixed(3)}`);
  }

  t(w.stop.every((v, i) => close(v, d.stop[i], 0.004)), "every signal stops where its t value stops it");
  w.gates.forEach((n, i) => { const l = own.text("gates", undefined, { front: i + 1 }); t(l.figure === `${n} of 40`, `behind gate ${i + 1} stand ${n}: ${l.figure}`); });
  t(own.text("gates").figure === "1 of 40" && d.row[w.best] === 0, "one is left at the end, and it is the slow one, in the middle");
  for (const size of LOOK) for (const front of [0, 0.6, 1, 2.3, 4, 5]) {
    const pen = own.draw("gates", SIZES[size], undefined, { front }), dots = all(pen, "signals"), me = all(pen, "me")[0], on = dots.filter((q) => q[5] > 2), l = own.text("gates", undefined, { front });
    t(on.length === (front < 0.02 ? 40 : Number(l.figure.split(" ")[0])) && on.every((q) => close(q[0], me[0], 0.02)), `${size}: at ${front} as many lights stand at the front as the figure says`);
    t(new Set(dots.map((q) => q[1].toFixed(2))).size === 40, `${size}: forty rows`);
  }

  const num = (text) => { const q = text.replace(/\u2212/g, "-").replace(/,/g, "").match(/-?\d+(\.\d+)?/); return q ? Number(q[0]) : NaN; };
  const TRUE = {
    fear: (l, s) => (s.fear < 1.05 ? l.say.endsWith(l.figure + ".") : l.say.includes(l.figure)),
    line: (l, s) => (/same/.test(l.say) ? Math.abs(num(l.figure) - 1) < 0.03 : /No rent/.test(l.say) ? num(l.figure) === 0 : Math.abs(Math.abs(s.put - s.call) - Math.abs(s.missing - 0.995)) < 0.001 && /less a dollar/.test(l.say) === s.put > s.call),
    wiggle: (l) => (/gone/.test(l.say) ? num(l.figure) === 0 : /less than nothing/.test(l.say) ? num(l.figure) < 0 : num(l.figure) > 0),
    decade: (l, s) => (/Not one fall/.test(l.say) ? s.ten.worst >= -300 && num(l.figure) > 20 : s.ten.worst < -300 && (s.day === 125 || num(l.say) === Math.round(-s.ten.worst / s.usual))),
    strike: (l, s) => (/No hedgers/.test(l.say) ? l.figure === "13" || Math.abs(s.push) < 0.03 : /lean/.test(l.say) ? num(l.figure) >= 13 && /bought/.test(l.say) : num(l.figure) <= 13 && /sold/.test(l.say)),
    gates: (l, s) => { const g = Math.floor(s.front + 1e-9); return l.say.startsWith(["Thirty-six", "Six passed", "Four passed", "One was true", "One was right", "One is left"][g]) && num(l.figure) <= [40, 6, 4, 3, 2, 1][g]; },
  };
  for (const [name, holds] of Object.entries(TRUE)) { const h = own.pic(name).touch; for (let k = 0; k <= 400; k++) { const v = h.min + (h.max - h.min) * k / 400, l = own.text(name, undefined, { [h.key]: v }); t(holds(l, l.s), `${name} at ${v}: the sentence and the figure say the same: ${l.figure}, ${l.say}`); } }

  grips(t, own, "fear", [1, 1.75, 3.5, 6, 8], { error: 1e-3 });
  grips(t, own, "line", [0, 0.0025, 0.12, 0.2, 0.24]);
  grips(t, own, "wiggle", [-3, -1.2, 0.4, 2.8, 5], { error: 1e-5 });
  grips(t, own, "decade", [120, 125, 260, 402, 480]);
  grips(t, own, "strike", [-0.7, -0.2, 0.35, 1, 1.5], { error: 1e-5 });
  grips(t, own, "gates", [0, 0.85, 2.4, 4.5, 4.8, 5]);
  wide(t, own, "line", /cost the same/);
  wide(t, own, "strike", /No hedgers/);
  kin(t, own);
  labels(t, own);
  speaks(t, own);
  clean(t, own);
  ringed(t, own);
  roomy(t, own);
  for (const line of lint(own)) t(false, line);
}

apart(FILM, [["a gate with a long name", "\"40 tries\"", "\"after forty honest tries\""]]);

prove(FILM, judge, [
  ["a fear that changes what happens", "p = law(kinds, TRUE_FALLS);", "p = law(kinds, 4 * TRUE_FALLS);"],
  ["a ticket at the price of its chance", "s.priced = below(LEVEL, s.fear * TRUE_FALLS);", "s.priced = below(LEVEL, TRUE_FALLS);"],
  ["falls that all have one size", "spread = (n) => hypot(QUIET, sqrt(n) * WIDE)", "spread = (n) => QUIET"],
  ["cents counted from the middle of the hill", "p.point(X(x), ground + unit * heightOf(s.q, x) * golden(i)", "p.point(X(x + 2), ground + unit * heightOf(s.q, x) * golden(i)"],
  ["a rent added to the forward", "SHARE * exp((INTEREST - rent) * QUARTER)", "SHARE * exp((INTEREST + rent) * QUARTER)"],
  ["a put priced as a call", "return D * side * (f * cdf(side * d) - strike * cdf(side * (d - WIDTH)));", "return D * (f * cdf(d) - strike * cdf(d - WIDTH));"],
  ["a gap that grows with the strike", "plain = (k) => SHARE - D * k,", "plain = (k) => SHARE - k,"],
  ["a spline with a slope at its ends", "m[i] = d[i] - c[i] * m[i + 1];", "m[i] = d[i];"],
  ["a law that forgets the slope of the smile", "- w1 * w1 / 4 * (1 / w + 0.25) + w2 / 2;", "+ w2 / 2;"],
  ["a negative chance clipped at nothing", "return g * pdf(x / root + root / 2) / (root * k);", "return max(0, g * pdf(x / root + root / 2) / (root * k));"],
  ["the wrong price moved", "PUSHED = 4;", "PUSHED = 5;"],
  ["months a day too long", "return { gain, sum };", "gain[7]++; return { gain, sum };"],
  ["a spread over all the months but one too few", "/ (TEN - 1));", "/ TEN);"],
  ["ten years that start a month late", "gain.slice(day - TEN, day)", "gain.slice(day - TEN + 1, day + 1)"],
  ["hedgers who only ever lean", "goal = STRIKE + push / 2 + news", "goal = STRIKE + abs(push) / 2 + news"],
  ["a hedge that sharpens for ever", "LAST = 1 / 26", "LAST = 1 / 390"],
  ["a pile that leaves the finger", "{ const v = STRIKE + (i - 40) * 0.068; return [out(v, s.push), Y(v)]; }", "{ const v = STRIKE + (i - 40) * 0.068; return [out(v, 1), Y(v)]; }"],
  ["closes within half a dollar", "NEAR = 0.25", "NEAR = 0.5"],
  ["a second gate as low as the first", "BARS = [1.96, 3.23, 1.96, 1.96, 1.96]", "BARS = [1.96, 1.96, 1.96, 1.96, 1.96]"],
  ["a count that forgets who stands at the door", "s.left = s.stop.filter((v) => v >= s.front - 1e-9).length;", "s.left = s.stop.filter((v) => v > s.front + 1e-9).length;"],
  ["a price of a call that is not one", "\"rent \" + fixed(s.missing, 2), {", "\"rent \" + fixed(s.call, 2), {"],
  ["a moment too narrow for a finger", "caught(x - cross(b).X(SHARE), INTEREST, rentOf(cross(b).K(x)))", "rentOf(cross(b).K(x))"],
  ["a finger that pulls the forward twice as far", "K: (x) => 78 + (x - b.x) / b.w * 44", "K: (x) => 78 + (x - b.x) / b.w * 47"],
  ["a word above its picture", "p.label(\"happens\", side, b.y + (b.small ? 2 : 10),", "p.label(\"happens\", side, b.y - 12,"],
  ["a sentence that counts who is left, not who passed", "\"Four passed the bar that forty tries need.\"", "\"Now only four of all the forty are left.\""],
  ["a good month of another size", "-s.ten.worst / s.usual)} good ones", "-s.ten.worst / 100)} good ones"],
  ["a sentence that pushes into the picture", "\"Paid every month, and almost nothing happens.\"", "\"Every month they are paid, and in almost every month nothing happens.\""],
  ["a sentence of fifteen words", "\"Not one fall in ten years. It looks like skill.\"", "\"Not one single fall in all of these ten years, so it looks like skill now.\""],
  ["a number under the ring of the light", "? -0.032 : -0.026", "? -0.032 : -0.021"],
  ["two gates whose names meet on a small phone", 'GATES[g - 1], { align: "c"', 'GATES[g - 1], { align: g === 5 ? "r" : "c"'],
  ["a word that the day runs through", "p.label(\"strike\", X(7),", "p.label(\"strike\", b.x,"],
], "every figure of the film on option prices is the one numpy and scipy find in the lessons' invented worlds");
