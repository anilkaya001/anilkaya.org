import { answer, speaks } from "./lib/film-proof.mjs";
import { bootFilm, digest, near } from "./lib/film-boot.mjs";
import { clear, grips, labels, marks, prints, prove, reference, ROOMS, story } from "./lib/hands-rooms.mjs";

const FILM = "ols-hands";
answer({ "--dump": () => { const d = bootFilm(FILM).film.data; return { score: Array.from(d.score), pay: Array.from(d.pay) }; } });
const want = reference(FILM, "gen-hands-b-fixtures.py");
const held = (key, v) => ({ [key]: v }), smooth = (x) => { const u = Math.min(1, Math.max(0, x)); return 6 * u ** 5 - 15 * u ** 4 + 10 * u ** 3; };
const NAMES = ["a year", "in two years", "in four years", "in thirteen years", "in twenty-six years", "a country"].map((q) => new RegExp(`^One piece of news ${q}[:,] `)), SIZES = [1, 2, 4, 13, 26, 52];
const passing = (t) => t.filter((v) => Math.abs(v) > 1.96).length, cents = (b) => Math.floor(100 * b + 0.5);

function judge(own, t, whole) {
  const w = want, d = own.film.data, { TONE, signed } = own.light, m = d.m;
  t(d.laws.length === 6 && d.laws.every((col, k) => col.length === 300 && col.every((v, i) => Math.abs(v / 100 - w.laws[k][i]) <= 0.005 + 1e-6)), "every one of the 300 laws has the t statistic of its regression, at every size of the pieces");
  t(d.ireland.length === 52 && d.ireland.every((v, i) => Math.abs(v / 100 - w.ireland[i]) <= 0.005 + 1e-9), "Ireland's years are births less the country's and the year's average");
  t(d.luck.every((z, k) => Math.abs(own.light.math.cdf(z) - (k + 0.5) / d.luck.length) < 1e-9), "the curve of luck alone holds the quantiles of the normal law");
  for (const v of [...Array.from({ length: 51 }, (_, k) => k / 10).filter((q) => Math.abs(q % 1 - 0.5) > 1e-6), ...[0, 1, 2, 3, 4].flatMap((q) => [q + 0.48, q + 0.52])]) {
    const l = own.text("robust", undefined, held("glue", v)), i = Math.min(4, Math.floor(v)), u = smooth((v - i - 0.45) / 0.1), size = u < 0.5 ? i : i + 1, seen = passing(Array.from(l.s.t, (x) => 1.0001 * x)), where = `glued ${v}`;
    t(l.s.n === w.passed[size] && passing(w.laws[size]) === w.passed[size] && Math.abs(parseFloat(l.figure) - w.passed[size] / 3) <= 0.5 + 1e-9, `${where}: ${l.figure} of the laws pass, the regressions say ${(w.passed[size] / 3).toFixed(2)}`);
    t(NAMES[size].test(l.say) && l.say.includes(l.figure) && NAMES[size].test(own.pic("robust").touch.text(l.s)), `${where}: "${l.say}" names the size of the pieces it counts`);
    t(u < 1e-9 || u > 1 - 1e-9 ? seen === w.passed[size] : seen <= w.passed[i] && seen >= w.passed[i + 1], `${where}: ${seen} needles are lit, on their way from ${w.passed[i]} to ${w.passed[i + 1]}`);
  }
  t(own.text("robust").figure === "69%" && own.text("robust", undefined, held("glue", 5)).figure === "5%", "a year a piece and a country a piece are the lesson's two numbers");
  t(digest([...d.score, ...d.pay]) === w.data, "the people on the screen are the ones the reference regressed");
  t(near(m.slope, w.course.slope) && near(m.s1 - m.s0, w.course.gap) && [m.s1, m.s0, m.y1, m.y0].every((v, i) => near(v, w.course.means[i])), "the slope of the score and the four averages");
  { const i = [...d.score].indexOf(m.lead[0]); t(i >= 0 && i < 120 && d.pay[i] === m.lead[1] && Math.abs(m.lead[1] - w.course.means[2] - w.course.slope * (m.lead[0] - w.course.means[0])) < 0.03, "the finger holds one of the trained, and that person lies on the slope through the trained's average"); }
  t([w.course.apart, w.course.equal, w.course.slope].every((v, i) => v >= w.course.usual[i][0] && v <= w.course.usual[i][1]), "and this lot is an ordinary one, in the middle half of 20,000");
  for (let k = 0; k <= 40; k++) {
    const q = k / 40, gap = w.course.apart - q * w.course.slope * w.course.gap, l = own.text("controls", undefined, held("hold", q));
    t(near(l.s.gap, gap, 1e-9) && prints(l.figure, gap, 2), `${q} held: ${l.figure} is printed, the regressions give ${gap.toFixed(4)}`);
    t(q === 0 ? /^The lot was fair: the trained earn 1\.06 euros more an hour\.$/.test(l.say) : q === 1 ? /the untrained are the abler\. A gain of 1\.06 looks like a loss\.$/.test(l.say) : Math.abs(gap) < 0.03 ? /do nothing/.test(l.say) : /^\d+% of the way to one score/.test(l.say) && Math.abs(parseFloat(l.say) - 100 * q) < 0.5 + 1e-9 && l.say.endsWith((gap > 0 ? "the gain is down to " : "the course seems to cost ") + own.light.fixed(Math.abs(gap), 2) + "."), `${q} held: "${l.say}" is true there`);
  }
  story(t, own, "controls", [[/^The lot was fair.* 1\.06 /, (s) => s.hold < 0.005], [/gain melts on the way/, (s) => s.gap > 0 && s.gap < w.course.apart], [/gain turns into a loss/, (s) => s.gap <= 0 && s.hold <= 0.995], [/A gain of 1\.06 looks like a loss/, (s) => s.hold > 0.995]]);
  for (const [q, end] of [[2e-16, 0], [0.004, 0], [0.996, 1]]) { const s = own.at("controls", undefined, held("hold", q)), h = own.pic("controls").touch; t(h.of(...h.at(s, ROOMS.lesson), s, ROOMS.lesson) === end && own.text("controls", undefined, held("hold", q)).say === own.text("controls", undefined, held("hold", end)).say, `${q} held: the finger is at its end, and the words are those of the end`); }
  t(own.text("controls").figure === "\u22120.95" && near(own.at("controls").gap, w.course.equal, 1e-9), "with the score held it is the regression's own coefficient");
  t(d.income.length === 235 && d.income.every((v, i) => Math.abs(v - w.income[i]) <= 0.05 + 1e-6 && Math.abs(d.food[i] - w.food[i]) <= 0.005 + 1e-6), "the families' francs are Engel's");
  for (const [q, a, b, under, on] of w.lines) {
    const l = own.text("quantile", undefined, held("tau", q)), k = l.s.line, where = `${q} in 100`;
    t(Math.abs(k.b - b) < 2e-4 && Math.abs(k.a + 980 * k.b - a - 980 * b) < 0.1, `${where}: the line is the one the check loss chooses`);
    t(l.figure === cents(b) + " centimes", `${where}: ${l.figure} is printed, linear programming says ${(100 * b).toFixed(2)}`);
    const below = (e) => d.income.filter((x, i) => d.food[i] < k.a + k.b * x + e).length;
    t(below(-0.15) <= under && under <= below(0.15) && under <= 2.35 * q + 1e-9 && under + on >= 2.35 * q - 1e-9, `${where}: ${under} families lie under it, as many as the check loss leaves there`);
    const off = cents(b) - cents(w.mean[1]);
    t(l.say === `${off ? (q === 50 ? "On the middle line" : "On this line") : "Here"} ${cents(b)} centimes of one more franc go to food${off ? ". The average says 49." : ", as the average says."}`, `${where}: "${l.say}" says what the centimes are for, and what the average says`);
    t(own.draw("quantile", ROOMS.lesson, undefined, held("tau", q)).tags.some((g) => g.id === "line" && g.text === (q % 10 ? `${q} in 100` : `${q / 10} in 10`) + " families below"), `${where}: and the line names its place`);
  }
  for (const [q, value] of [[90, 69], [75, 64], [50, 56], [25, 47], [10, 40]]) t(own.text("quantile", undefined, held("tau", q)).figure === value + " centimes", `the lesson's ${value} centimes at ${q} in 100`);
  story(t, own, "quantile", [[/^On the middle line 56 centimes /, (s) => s.at === 50], [/^Higher up, more than the average\u2019s 49 centimes go to food/, (s) => s.at > 50 && s.at < 90 && cents(w.lines[s.at - 5][2]) > 49], [/^On this line 69 centimes /, (s) => s.at === 90]]);
  story(t, own, "robust", [[/^One piece of news a year: 69%/, (s) => s.glue === 0]]);
  t(cents(w.mean[1]) === 49 && own.text("quantile").figure === "69 centimes", "the average line and the rest");
  for (const [size, b] of Object.entries(ROOMS)) {
    for (const v of [0, 2, 3, 5]) {
      const pen = own.draw("robust", b, undefined, held("glue", v)), needles = marks(own, pen, "obs"), bars = marks(own, pen, "bars"), base = needles[0].y0, unit = (base - bars[0].y0) / 1.96, x = own.pic("robust").touch.at(own.at("robust", undefined, held("glue", v)), b)[0], links = marks(own, pen, "glue"), where = `${size}, glued ${v}`;
      t(needles.length === 300 && needles.every((q, i) => Math.abs(base - q.y1 - unit * w.laws[v][i]) < 0.006 * unit + 0.02), `${where}: every needle is as high as its t statistic`);
      t(needles.filter((q) => q.tone === TONE.amber).length === w.passed[v], `${where}: those beyond the bar are marked`);
      t(links.filter((q) => q.core > 0).length === 52 - 52 / SIZES[v] && Math.abs((x - b.x) / b.w * 52 - SIZES[v] + 0.5) < 1e-6, `${where}: ${52 / SIZES[v]} pieces are drawn, and the handle ends the first`);
      for (const near of [0.3, -0.3]) if (v + near > 0 && v + near < 5) t(marks(own, own.draw("robust", b, undefined, held("glue", v + near)), "glue").filter((q) => q.core > 0).length === 52 - 52 / SIZES[v], `${where}, the finger ${near} away: the chain still shows the pieces that the words count`);
      const luck = marks(own, pen, "luck");
      t(luck.every((q) => Math.abs((base - q.y0) / unit - d.luck[Math.round((q.x0 - b.x) / b.w * d.luck.length - 0.5)]) < 1e-3), `${where}: luck alone is drawn to the needles' scale`);
    }
    for (const q of [0, 0.4, 1]) {
      const gap = w.course.apart - q * w.course.slope * w.course.gap, pen = own.draw("controls", b, undefined, held("hold", q)), lights = marks(own, pen, "obs"), beam = marks(own, pen, "gap")[0], mean = (l) => l.reduce((a, v) => a + v.y0, 0) / l.length, at = own.film.pictures[1].touch, y = (h) => at.at(own.at("controls", undefined, held("hold", h)), b)[1], unit = (y(1) - y(0)) / (w.course.slope * (m.lead[0] - m.common)), where = `${size}, ${q} held`;
      t(Math.abs(beam.y0 - beam.y1 - unit * gap) < 0.03, `${where}: the gap is as long as the number printed`);
      t(Math.abs(mean(lights.slice(120)) - mean(lights.slice(0, 120)) - unit * gap) < 0.03, `${where}: and as the distance between the averages of the lights`);
      t(beam.tone === (gap > 0 ? TONE.up : TONE.down), `${where}: its tone is its sign`);
      { const lot = marks(own, pen, "lot"), tag = pen.tags.find((g) => g.id === "lot"); t(Math.abs(lot[0].y0 - lot[0].y1 - unit * w.course.apart) < 0.03 && tag.text === "the lot said +1.06" && (q > 0.5) === tag.o.k > 0, `${where}: what the lot said stays in sight once the score has taken it away`); }
    }
    for (const q of [5, 30, 35, 50, 90]) {
      const [, a, slope] = w.lines[q - 5], pen = own.draw("quantile", b, undefined, held("tau", q)), line = marks(own, pen, "line")[0], mean = marks(own, pen, "mean")[0], x = (id) => pen.tags.find((g) => g.id === id).x, sx = (x("t2500") - x("t500")) / 2000, dots = marks(own, pen, "obs"), i = 40, sy = (dots[i].y0 - dots[200].y0) / (w.food[200] - w.food[i]), where = `${size}, ${q} in 100`;
      t(Math.abs((line.y0 - line.y1) / (line.x1 - line.x0) * sx / sy - slope) < 3e-4 && Math.abs((mean.y0 - mean.y1) / (mean.x1 - mean.x0) * sx / sy - w.mean[1]) < 3e-4, `${where}: the two slopes on the screen are the two that are printed`);
      t(Math.abs(dots[i].y0 - line.y0 + (w.food[i] - a - slope * 377) * sy) < 0.2, `${where}: line and families share one scale`);
      t(mean.tone === (cents(slope) === cents(w.mean[1]) ? TONE.white : TONE.amber), `${where}: the average line is marked where it misses`);
      t(marks(own, pen, "fan").every((m, k) => Math.abs((m.y0 - m.y1) / (m.x1 - m.x0) * sx / sy - w.lines[[10, 25, 50, 75, 90][k] - 5][2]) < 3e-4) && marks(own, pen, "fan").length === 5, `${where}: the lesson's five lines stand behind it, a fan`);
    }
  }
  grips(t, own, "robust", [0, 0.5, 1.4, 2, 3, 4.2, 5], 1e-6);
  grips(t, own, "controls", [0, 0.25, 0.53, 0.8, 1], 1e-6);
  grips(t, own, "quantile", [5, 20, 30, 50, 75, 90, 95], 1e-6);
  clear(t, own, "controls", [0, 0.17, 0.5, 0.8, 1]);
  clear(t, own, "quantile", [5, 23, 32, 50, 60, 90]);
  if (whole) { labels(t, own); speaks(t, own); }
}

prove(FILM, judge, [
  ["a bar of its own", "BAR = 1.96", "BAR = 2.1"],
  ["only the positive side counted", "Math.abs(t) > BAR - 1e-9", "t > BAR - 1e-9"],
  ["laws read a column too far", "mix(s.laws[i][k], s.laws[i + 1][k], u)", "mix(s.laws[i][k], s.laws[5][k], u)"],
  ["a piece called by the wrong size", "\"in four years\"", "\"in three years\""],
  ["years linked across the pieces", "((t + 1) % size ? 0.8 : 0)", "(t % size ? 0.8 : 0)"],
  ["a chain that shows other pieces than the words", "tied(t, SIZES[stop + 1]), u)", "tied(t, SIZES[stop + 1]), clamp(s.glue - stop, 0, 1))"],
  ["needles higher than their statistic", "c.Y(t * s.rise), half", "c.Y(1.1 * t * s.rise), half"],
  ["a course that adds two euros", "pay[i] = 12 + score[i]", "pay[i] = 12 + (i < HALF ? 1 : 0) + score[i]"],
  ["a slope that forgets who was trained", "const d = score[i] - (i < HALF ? s1 : s0);", "const d = score[i] - (s1 + s0) / 2;"],
  ["a gap that only half moves", "hold * m.slope * (m.s1 - m.s0)", "0.5 * hold * m.slope * (m.s1 - m.s0)"],
  ["a finger on somebody who was not trained", "LEAD = 103", "LEAD = 183"],
  ["another lot", "ols-controls-10881", "ols-controls-10882"],
  ["lights that slide along another slope", "y - q * m.slope * (x - m.common)", "y - q * 1.7 * (x - m.common)"],
  ["a loss drawn as a gain", "s.gap < -0.03 ? \"down\" : \"white\"", "s.gap < -1.5 ? \"down\" : \"up\""],
  ["the line through the wrong families", "s.pairs[tau - LEAST]", "s.pairs[Math.max(0, tau - LEAST - 1)]"],
  ["the average called right a centime off", "s.right = !s.off", "s.right = Math.abs(s.off) < 2"],
  ["the average quoted with the line's own number", ". The average says \" + fixed(s.mean)", ". The average says \" + fixed(s.cents)"],
  ["centimes that go to nothing", " centimes of one more franc go to food\"", " centimes of one more franc\""],
  ["words among the families", "p.label(\"line\", b.x + b.w, Math.min(b.y, at - 42 * p.z),", "p.label(\"line\", c.X(2950), c.Y(1000),"],
  ["a fan of other lines", "const l = lineAt(s, q); p.hairline", "const l = lineAt(s, q + 5); p.hairline"],
  ["the lot forgotten at the end", "clamp(5 * q - 3.2, 0, 1)", "clamp(1.8 - 5 * q, 0, 1)"],
  ["a way of no per cent", "if (s.hold < 0.005) return", "if (!s.hold) return"],
  ["the count of one test under the name of the next", "s.n = s.passes[s.size]", "s.n = s.passes[Math.min(5, i + 1)]"],
  ["needles that stop on their way", "ease((v - i - 0.45) / 0.1)", "ease((v - i - 0.45) / 0.9)"],
  ["food read as income", "food = list(FOOD).map((v) => v / 100)", "food = list(FOOD).map((v) => v / 101)"],
  ["a sentence that changes with every frame of the story", "if (!s.held) return \"Everybody", "if (s.held) return \"Everybody"],
  ["a slope that is not the one printed", "c.X(x1), c.Y(a + slope * x1), { tone: \"ice\"", "c.X(x1), c.Y(a + slope * x1 * 0.98), { tone: \"ice\""],
], "300 laws, 240 people and Engel's 91 lines are those of numpy, scipy and statsmodels at every place of the finger");
