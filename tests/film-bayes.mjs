import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootFilm, lint, near, SIZES } from "./lib/film-boot.mjs";
import { apart } from "./lib/film-apart.mjs";
import { answer, grips, kin, labels, prove, speaks } from "./lib/film-proof.mjs";
import { clean, ringed, roomy } from "./lib/film-room.mjs";

const FILM = "bayes";
answer({ "--dump": () => { const { film } = bootFilm(FILM), d = film.data; return { y: d.y, n: d.n.map((v) => Math.round(1e4 * v)), index: d.index }; } });

const want = JSON.parse(readFileSync(new URL(`./fixtures-film-${FILM}.json`, import.meta.url), "utf8"));
assert.equal(want.provenance.generator_sha256, createHash("sha256").update(readFileSync(new URL("./gen-films-bayes-implied-fixtures.py", import.meta.url))).digest("hex"), "the fixture was written by the generator as it stands: run it again");

function judge(own, t) {
  const d = own.film.data, P = own.film.pure, L = own.light, F = L.F, w = want, two = (v) => L.fixed(v, 2), whole = (v) => L.fixed(v);
  const all = (pen, name) => pen.groups.get(name).at.map((i) => Array.from(pen.f.subarray(i * F, i * F + F)));
  const LOOK = ["phone", "desk", "figure"], close = (a, b, e = 0.05) => Math.abs(a - b) < e;

  for (const [worth, one] of w.opinion) { const l = own.text("loans", undefined, { worth }); t(near(own.at("loans", undefined, { worth }).one, one, 1e-9) && l.figure === "1 in " + whole(one) && l.say.includes(whole(worth)), `an opinion worth ${worth} loans and 500 without a failure give 1 in ${one}: ${l.figure}`); }
  t(own.text("loans").figure === "1 in 450" && own.text("loans", undefined, { worth: 0 }).figure === "0", "one in 450 at rest, and nothing without an opinion");
  for (const size of LOOK) for (const worth of [0, 5, 100, 400, 700, 1000]) {
    const pen = own.draw("loans", SIZES[size], undefined, { worth }), made = all(pen, "loans"), told = all(pen, "opinion").filter((q) => q[5] > 0.01), burn = told.filter((q) => q[8] === L.TONE.amber), b = SIZES[size];
    t(made.length === 500 && new Set(made.map((q) => q[0].toFixed(2) + "," + q[1].toFixed(2))).size === 500 && made.every((q) => q[5] > 0.9), `${size}: five hundred loans, five hundred lights`);
    t(told.length === worth && burn.length === Math.ceil(worth / 200), `${size}: an opinion worth ${worth} is ${worth} lights, and one in 200 burns`);
    t([...made, ...told].every((q) => q[0] > b.x - 1 && q[0] < b.x + b.w + 1 && q[1] > b.y - 1 && q[1] < b.y + b.h + 1), `${size}: and all of them in the picture`);
  }

  for (const [off, held, miss] of w.lens) {
    const s = own.at("focus", undefined, { off, own: held }), l = own.text("focus", undefined, { off, own: held });
    t(near(s.miss, miss, 1e-9) && l.figure === two(miss), `a guess off by ${off} and held within ${held} has a squared miss of ${miss}`);
    if (Math.abs(miss - 1) > 0.02) t(/harm/.test(l.say) === miss > 1, `and the sentence knows whether it helps: ${l.say}`);
  }
  for (const [held, edge] of w.walls) { t(near(own.at("focus", undefined, { off: 0, own: held }).edge, edge, 1e-7), `held within ${held} a guess may be off by ${edge}`); t(/worth exactly nothing/.test(own.text("focus", undefined, { off: edge, own: held }).say), "and on the wall it is worth nothing"); }
  t(own.text("focus").figure === "0.50" && own.text("focus").note.includes("1.7"), "off by one and held within one, the misses are halved");
  for (const size of LOOK) for (const [off, held] of [[1, 1], [-2.5, 0.6], [3, 1.5], [0, 0.3]]) {
    const pen = own.draw("focus", SIZES[size], undefined, { off, own: held }), top = all(pen, "loans"), low = all(pen, "opinion"), rays = all(pen, "rays"), me = all(pen, "me")[0], b = SIZES[size], X = (v) => b.x + b.w / 2 + v / 3.4 * b.w / 2, share = held * held / (1 + held * held);
    t(top.every((q, i) => close(q[0], X(d.normals[i]), 0.02)) && low.every((q, i) => close(q[0], X(share * d.normals[i] + (1 - share) * off), 0.02)), `${size}: every estimate lands where the guess pulls it`);
    t(rays.every((q) => close(q[2], me[0], 0.02) && close(q[3], me[1], 0.02)) && close(me[0], X(off), 0.02), `${size}: and all the rays meet in the guess`);
    const plane = all(pen, "plane")[0][1];
    t(rays.every((q, i) => { const u = (plane - q[1]) / (q[3] - q[1]); return close(q[0] + u * (q[2] - q[0]), low[i][0], 0.05); }), `${size}: each ray passes its own light on the plane`);
    const wall = all(pen, "walls"), depth = (me[1] - top[0][1]) / (plane - top[0][1]);
    t(close(depth, 1 + held * held, 0.001) && wall.every((q) => { const z = (q[1] - top[0][1]) / (plane - top[0][1]); return close(Math.abs(q[0] - X(0)) / (X(1) - X(0)), Math.sqrt(2 * z - 1), 0.002); }), `${size}: the wall is where the misses are the same with the guess and without it`);
  }

  for (const [tau, odds] of w.bets) {
    const own1 = { wide: Math.log10(tau) }, s = own.at("bets", undefined, own1), l = own.text("bets", undefined, own1);
    t(near(s.odds, odds, 1e-7) && l.figure === L.fixed(Math.max(odds, 1 / odds), Math.max(odds, 1 / odds) < 9.95 ? 1 : 0) + " to 1", `a bet on effects of ${tau} errors has odds of ${odds}: ${l.figure}`);
    t(Math.abs(Math.log(odds)) < 0.06 ? /for .* against/.test(l.kind) : /against/.test(l.kind) === odds < 1, "and the line above names the side");
  }
  t(own.text("bets").figure === "11 to 1" && /against/.test(own.text("bets").kind) && Math.abs(P.oddsOf(Math.log10(w.top[0])) - w.top[1]) < 1e-6 && P.oddsOf(0) < w.top[1] && P.oddsOf(1) < w.top[1], "eleven to one against at rest; the best bet is the one scipy finds");
  for (const size of LOOK) for (const wide of [0, 0.477, 1.95, 3]) {
    const pen = own.draw("bets", SIZES[size], undefined, { wide }), lines = all(pen, "scale"), dots = all(pen, "two"), me = all(pen, "me")[0], tenth = lines[1][1] - lines[0][1], s = own.at("bets", undefined, { wide });
    t(close((dots[0][1] - dots[1][1]) / tenth, Math.log10(s.odds), 0.004), `${size}: the two lights are as many tenths apart as the odds say, at ${wide}`);
    t(close((me[1] - lines[0][1]) / tenth + 1, 0.5 * Math.log10(1 + s.r), 0.004), `${size}: the finger holds the top of the wide bell`);
  }

  t(near(P.NECK, w.neck, 1e-12), "the share below the line is the normal law's");
  for (const [stop, low, , high] of w.walks) { const s = own.at("neck", undefined, { open: stop / P.STOPS }); t(s.run.low >= low - 1e-9 && s.run.low <= high + 1e-9, `opened by ${stop} eighths the walkers report ${s.run.low}, in the middle half of four hundred teams in numpy, ${low} to ${high}`); t(own.text("neck", undefined, { open: stop / P.STOPS }).figure.startsWith(L.fixed(100 * s.run.low, 1)), "and the figure prints it"); }
  t(own.text("neck").figure === "0.0%" && /not one has been in the neck/.test(own.text("neck").say) && own.text("neck").note.includes("9.1%"), "at rest nobody has seen the neck");
  for (const size of LOOK) for (const open of [0, 0.25, 0.6, 1]) {
    const pen = own.draw("neck", SIZES[size], undefined, { open }), dots = all(pen, "loans"), line = all(pen, "line")[0][1], me = all(pen, "me")[0], s = own.at("neck", undefined, { open }), wall = all(pen, "walls").filter((q) => q[0] > me[0] - 1e6), run = s.run.dots, deep = dots.filter((q) => q[1] > line + 0.01).length;
    t(dots.length === run.length / 2 && deep === [...run].filter((v, i) => i % 2 === 0 && v < -4).length, `${size}: opened by ${open}, as many lights below the line as reports from the neck`);
    t(close(me[1], line, 0.01) && wall.some((q) => Math.min(Math.abs(q[0] - me[0]), Math.abs(q[2] - me[0])) < Math.abs(q[2] - q[0]) + 0.6 && Math.min(q[1], q[3]) <= line + 0.01 && Math.max(q[1], q[3]) >= line - 0.01), `${size}: the finger holds the wall at the line`);
  }

  t(d.y.every((v, i) => v === w.y[i]) && d.n.every((v, i) => near(v, w.n[i] / 1e4)), "the 301 counties are those of the file");
  t(d.top === w.ends[0] && d.low === w.ends[1], "and the two ends of the list are its ends");
  for (const [k, after] of w.pulled) { const n = d.n[d.top], s = own.at("table", undefined, { pull: k / (k + n) }), place = 1 + after.filter((v) => v > after[w.ends[0]]).length, say = own.text("table", undefined, { pull: k / (k + n) }).say; t(s.place === place && (place === 1 ? /leads still/.test(say) : say.includes(`number ${place} now`)), `with ${k * 1e4} imagined residents the county that led is number ${place}: ${say}`); t(after.every((v, i) => near(s.after[i], v, 1e-9)), `with ${k * 1e4} imagined residents every county lies where the formula puts it`); }
  for (const [k, error] of w.errors) { const n = d.n[d.top], pull = k === null ? 1 : k / (k + n), s = own.at("table", undefined, { pull }), l = own.text("table", undefined, { pull }); t(near(s.miss, error, 1e-9) && l.note.includes(whole(error) + "."), `and the error against the hidden half is ${error}: ${l.note}`); }
  t(own.text("table").figure === "47" && own.text("table").note.endsWith("32.") && own.text("table", undefined, { pull: 0 }).figure === "87", "87 becomes 47, and the error 32");
  t(own.at("table").place === 6 && /number 6 now/.test(own.text("table").say), "and the county that led falls to the sixth place");
  t(own.at("table").after[d.low] > 32.5 && own.at("table").after[d.low] < 33.5, "and the county without a death is believed to have 33");
  for (const size of LOOK) for (const pull of [0, 0.4, 0.775, 1]) {
    const pen = own.draw("table", SIZES[size], undefined, { pull }), b = SIZES[size], raw = all(pen, "raw"), after = all(pen, "pulled"), me = all(pen, "me")[0], miss = all(pen, "miss")[0], edge = all(pen, "profile"), s = own.at("table", undefined, { pull }), Y = (v) => b.y + b.h - v / 97 * b.h;
    t(raw.length === 301 && raw.every((q, i) => close(q[1], Y(d.rate[i]), 0.02) && close(q[0], after[i][0], 0.01)) && after.every((q, i) => close(q[1], Y(s.after[i]), 0.02)), `${size}: every county stands at its rate and at its pulled rate`);
    t(close(me[1], after[d.top][1], 0.01) && close(miss[1], me[1], 0.01), `${size}: the finger holds the highest, and the error stands at its height`);
    const at = edge.reduce((a, q) => (Math.abs(q[1] - me[1]) < Math.abs(a[1] - me[1]) ? q : a));
    t(close(at[0], miss[2], b.w * 0.03) && [...raw, ...after].every((q) => q[1] > b.y - 1 && q[1] < b.y + b.h + 1), `${size}: and reaches its own curve`);
  }

  t(d.q.every((v, i) => near(v, w.inflation[i], 1e-9)), "inflation is computed from the file's index");
  for (const [share, lift, early, late] of w.memory) {
    const s = own.at("forget", undefined, { share }), l = own.text("forget", undefined, { share });
    t(near(s.belief[s.spot], lift, 1e-9) && near(s.early, early, 1e-9) && near(s.late, late, 1e-9), `with ${share} the belief of 1980 is ${lift}, and it misses by ${early} and ${late}`);
    t(l.note.includes(L.fixed(early, 1) + " points before 1984") && l.note.includes(L.fixed(late, 1) + " after") && l.figure === (3 / share >= 23.5 ? whole(3 / share / 12) + " years" : whole(3 / share) + " months"), `and the words say so: ${l.figure}, ${l.note}`);
  }
  t([300, 1500, 3100].every((ms) => /^(19[5-9]\d|200\d)$/.test(own.text("forget", ms).figure)), "while the quarters come the figure is their year");
  t(own.text("forget").figure === "8 months" && own.text("forget", undefined, { share: 0.01 }).figure === "25 years", "eight months at rest, twenty-five years at the other end");
  for (const size of LOOK) for (const share of [0.01, 0.37, 1]) {
    const pen = own.draw("forget", SIZES[size], undefined, { share }), b = SIZES[size], raw = all(pen, "raw"), path = all(pen, "belief"), threads = all(pen, "threads"), me = all(pen, "me")[0], s = own.at("forget", undefined, { share }), Y = (v) => b.y + (17 - v) / 31.5 * b.h;
    t(raw.length === 202 && raw.every((q, i) => close(q[1], Y(d.q[i]), 0.02) && q[1] > b.y - 1 && q[1] < b.y + b.h + 1), `${size}: every quarter stands at its inflation`);
    t(path.length === 201 && path.every((q, i) => close(q[1], Y(s.belief[i]), 0.02)) && threads.every((q, i) => close(q[1], raw[i][1], 0.01) && close(q[3], Y(s.belief[i]), 0.02)), `${size}: the belief is the one held before the quarter came`);
    t(close(me[1], Y(s.belief[s.spot]), 0.01) && close(d.when[s.spot], 1980, 1e-9), `${size}: the finger holds the belief of 1980`);
  }

  const num = (text) => { const q = text.replace(/\u2212/g, "-").replace(/,/g, "").match(/-?\d+(\.\d+)?/); return q ? Number(q[0]) : NaN; };
  const TRUE = {
    loans: (l, s) => (s.worth < 0.5 ? l.figure === "0" && /never/.test(l.say) : l.figure.startsWith("1 in ") && l.say.includes(`worth ${whole(s.worth)} has seen`)),
    focus: (l) => (num(l.figure) > 1.005 ? /harm/.test(l.say) : num(l.figure) < 0.995 ? /help|together/.test(l.say) : /nothing|harm|help/.test(l.say)),
    bets: (l, s) => (/nothing at all/.test(l.say) ? num(l.figure) <= 1.1 : num(l.figure) >= 1.1 && /explains/.test(l.say) === s.odds > 1 && /loses/.test(l.say) === s.odds < 1),
    neck: (l) => (/not one/.test(l.say) ? l.figure === "0.0%" : /some/.test(l.say) ? num(l.figure) > 0 && num(l.figure) < 7.5 : num(l.figure) >= 7.5),
    table: (l, s) => (s.pull < 0.02 || s.pull > 0.98 ? !/number/.test(l.say) : /leads still/.test(l.say) === (s.place === 1) && (s.place === 1 || num(l.say) === s.place)),
    forget: (l) => !/\d/.test(l.say) || l.say.includes(l.figure),
  };
  for (const [name, holds] of Object.entries(TRUE)) {
    const h = own.pic(name).touch, lim = h.limits ? h.limits[h.key] : [h.min, h.max];
    for (let k = 0; k <= 400; k++) for (const held of h.key2 ? [0.4, 1, 1.4] : [null]) { const own1 = { [h.key]: lim[0] + (lim[1] - lim[0]) * k / 400, ...(held ? { [h.key2]: held } : {}) }, l = own.text(name, undefined, own1); t(holds(l, l.s), `${name} at ${JSON.stringify(own1)}: the sentence and the figure say the same: ${l.figure}, ${l.say}`); }
  }

  {
    const all = Array.from({ length: 401 }, (_, k) => own.text("table", undefined, { pull: k / 400 })), missed = all.map((l) => Number(l.note.match(/(\d+)\.$/)[1])), low = Math.min(...missed);
    t(low === 32 && missed[310] === 32, `the smallest error of the whole pull is printed as 32, and at rest: ${low}`);
    all.forEach((l, k) => t(/misses least/.test(l.say) === (missed[k] === low), `table at ${k / 400}: "least" is said where the error is the least, and only there: ${missed[k]}, ${l.say}`));
  }

  grips(t, own, "loans", [0, 120, 400, 755, 1000]);
  grips(t, own, "bets", [0, 0.6, 1.95, 3, 3.3]);
  grips(t, own, "neck", [0, 0.125, 0.5, 0.875, 1]);
  grips(t, own, "table", [0, 0.31, 0.775, 1]);
  grips(t, own, "forget", [0.01, 0.12, 0.37, 0.81, 1]);
  for (const size of Object.keys(SIZES)) for (const [off, held] of [[-3, 0.3], [1, 1], [2.2, 0.7], [3, 1.5]]) {
    const h = own.pic("focus").touch, b = SIZES[size], s = own.at("focus", undefined, { off, own: held }), [x, y] = h.at(s, b), back = h.of(x, y, s, b);
    t(near(back.off, off, 1e-9) && near(back.own, held, 1e-6) && x > b.x - 1 && x < b.x + b.w + 1 && y > b.y - 14 && y < b.H - 12, `${size}, focus: the finger at ${off} and ${held} gives back ${back.off} and ${back.own}`);
  }
  kin(t, own);
  labels(t, own);
  speaks(t, own);
  clean(t, own);
  ringed(t, own);
  roomy(t, own);
  for (const line of lint(own)) t(false, line);
}

apart(FILM, [["two words on one plane", "p.label(\"said\", s.off < 0 ? b.x + b.w : b.x, Y(1) + (b.small ? 5 : 8),", "p.label(\"said\", b.x, b.y + 4,"]]);

prove(FILM, judge, [
  ["an opinion that counts twice", "FAILS * (1 + LOANS / w)", "FAILS * (1 + LOANS / (2 * w))"],
  ["an opinion whose first failure comes late", "BURN = [0, 287,", "BURN = [99, 287,"],
  ["a guess as firm as its square", "s.pull = s.come / (1 + s.own * s.own);", "s.pull = s.come / (1 + s.own);"],
  ["a miss without its bias", "return w * w + ((1 - w) * off) ** 2;", "return w * w;"],
  ["a wall that forgets the estimate's own error", "s.edge = sqrt(1 + 2 * s.own * s.own);", "s.edge = sqrt(2 * s.own * s.own);"],
  ["a bet that costs nothing to spread", "return exp(SEEN * SEEN / 2 * r / (1 + r)) / sqrt(1 + r);", "return exp(SEEN * SEEN / 2 * r / (1 + r));"],
  ["odds at two errors", "const SEEN = 3;", "const SEEN = 2;"],
  ["a bell on a scale of its own", "tall = (x, r) => log10(pdf(x / sqrt(1 + r)) / sqrt(1 + r))", "tall = (x, r) => log10(pdf(x / sqrt(1 + r)))"],
  ["walkers who take every step", "if (log(g.uniform()) < to - from) q.set(t);", "q.set(t);"],
  ["walkers on another hill", "slope[0] = -u[0] / 9", "slope[0] = -u[0] / 4"],
  ["a neck that starts at three", "DEEP = -4,", "DEEP = -3,"],
  ["a crowd that is nobody", "(s.y[i] + s.k * CROWD) / (s.n[i] + s.k)", "s.y[i] / (s.n[i] + s.k)"],
  ["an error against the half that was seen", "- y[i] / (2 * h * h);", "+ y[i] / (2 * h * h);"],
  ["a county of another size", "n.push(number(COUNTIES, i + 2, 3) / 1e4);", "n.push(number(COUNTIES, i + 2, 3) / 1.01e4);"],
  ["a belief that knows the quarter it forecasts", "e += (s.q[i] - b[i]) ** 2;", "e += (s.q[i] - b[i + 1]) ** 2;"],
  ["a belief drawn a quarter early", "Y(s.belief[i])]), { tone: \"ice\", core: 1.2 * k", "Y(s.belief[i + 1])]), { tone: \"ice\", core: 1.2 * k"],
  ["inflation by the quarter", "400 * log(index[i + 1] / index[i])", "100 * log(index[i + 1] / index[i])"],
  ["a memory of one over the share in years", "const m = 3 / share;", "const m = 12 / share;"],
  ["a finger that lifts the wrong year", "HELD = 1980;", "HELD = 1975;"],
  ["a wall the finger does not hold", "/ (2.6 - DEEP / 2), 0, 1);", "/ (2.6 - DEEP / 3), 0, 1);"],
  ["a word above its picture", "p.label(\"miss\", right, b.y,", "p.label(\"miss\", right, b.y - 8,"],
  ["a span that the sentence forgets", "`Of fifty years of prices, ${span(s.share)} count.`", "`Of fifty years of prices, 8 months count.`"],
  ["a rank that never changes", "s.place === 1 ? \"It leads still", "s.place < 9 ? \"It leads still"],
  ["a sentence that pushes into the picture", "\"Four walkers explore a hill. They agree.\"", "\"Four walkers explore one and the same hill, and in the end their reports agree.\""],
  ["a sentence of fifteen words", "\"Counting alone says it can never happen.\"", "\"Counting alone says that such a thing can never, ever happen to any of us here.\""],
  ["a number under the ring of the light", "p.label(\"top\", X(n) - 25,", "p.label(\"top\", X(n) - gap,"],
  ["two years that meet on a small phone", "w === 1960 && b.w > 270", "w === 1960"],
  ["a small county's number on the names of the sizes", "min(Y(s.after[s.low]) + gap, b.foot - (b.small ? 22 : 30))", "Y(s.after[s.low]) + gap"],
  ["words that a bell runs through", "[\"0.1\", \"0.01\", \"0.001\"]", "[\"a tenth\", \"a hundredth\", \"a thousandth\"]"],
  ["a list that misses least too early", "fixed(s.miss) === s.least", "s.miss < 36"],
], "every figure of the Bayesian film is the one numpy, scipy and statsmodels compute from the same worlds");
