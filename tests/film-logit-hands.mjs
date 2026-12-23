import { bootFilm } from "./lib/film-boot.mjs";
import { kin, prove, speaks } from "./lib/film-proof.mjs";
import { apart, BOXES, fixture, held, marks, rules, steady } from "./lib/hands-proof.mjs";

const FILM = "logit-hands", want = fixture(FILM, "gen-hands-e-fixtures.py");
const close = (a, b, e) => a.length === b.length && b.every((v, i) => Math.abs(a[i] - v) <= e), grid = (n, from, to) => Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n), many = (n, c, w) => Math.min(...n.map((x) => Math.abs(x - c))) < w;
const PAYS = grid(65, 5, 70), SPLITS = grid(20, 0, 1), LOUDS = grid(20, 0.25, 1.25);

function race(own, t) {
  const { pct, fixed } = own.light, P = own.film.pure, w = want.race, d = own.film.data, names = ["train", "bus", "car", "plane"];
  t(w.trips === 210 && fixed(w.loglik, 2) === "\u2212253.34" && w.pull.every((row, j) => close([...P.PULL[j]], row, 5.001e-6)) && P.WAYS.join() === names.join(), "the nine coefficients are those of statsmodels on the 210 trips, and the lesson's log-likelihood is theirs");
  t(d.luck.length === 200 && d.luck.every((l) => l.length === 4 && l.every(Number.isFinite)), "200 travellers have four pieces of luck each");
  const all = d.luck.flat(), mean = all.reduce((a, v) => a + v, 0) / 800, tail = all.filter((v) => v > 0).length / 800;
  t(Math.abs(mean - 0.5772) < 0.14 && Math.abs(tail - (1 - Math.exp(-1))) < 0.05, `the luck follows Gumbel's law: mean ${mean.toFixed(3)}, above zero ${tail.toFixed(3)}`);
  for (const [k, pay] of PAYS.entries()) {
    const l = own.text("race", undefined, { pay }), share = w.share[k], s = l.s, won = [0, 0, 0, 0], top = share.indexOf(Math.max(...share)), tie = Math.abs(share[0] - share[3]) < 0.015;
    for (const luck of d.luck) { const u = luck.map((e, j) => w.pull[j][0] + w.pull[j][1] * pay / 10 + w.pull[j][2] + e); won[u.indexOf(Math.max(...u))] += 1; }
    t(w.pay[k] === pay && close([...s.share], share, 2e-5), `${pay} thousand: the four chances are McFadden's formula`);
    t(l.figure === pct(share[0]) && l.kind === `By train, at ${fixed(1000 * pay, 0)} dollars a year`, `${pay} thousand: the figure is the train's chance, ${l.figure}`);
    t(tie ? /^Train and plane win equally often now/.test(l.say) : l.say === `The ${names[top]} wins ${Math.round(100 * share[top])} of 100 races, and nobody sees the other three.`, `${pay} thousand: ${l.say}`);
    t([...s.won].join() === won.join() && won.every((n, j) => Math.abs(n / 200 - share[j]) < 0.035), `${pay} thousand: the winners among the 200 are those of their own four numbers, and near the formula: ${won}`);
  }
  for (const [size, box] of Object.entries(BOXES)) for (const pay of [5, 10, 30, 70]) {
    const m = marks(own, "race", box, { pay }), where = `${size}, ${pay} thousand`, share = w.share[pay - 5], floor = m.of("floor"), base = floor[0].y0, C = floor.map((q) => (q.x0 + q.x1) / 2), dots = m.of("crowd"), lines = m.of("formula"), wide = C[1] - C[0], seen = C.map((c) => dots.filter((q) => Math.abs(q.x0 - c) < wide / 2 && q.y0 < base).length);
    t(dots.length === 200 && seen.reduce((a, n) => a + n, 0) === 200, `${where}: 200 lights stand over the four names`);
    if (pay === 10) t(seen.join() === [...own.at("race", undefined, { pay }).won].join(), `${where}: at rest each light stands with the winner of its race: ${seen}`);
    t(lines.length === 4 && lines.every((q, j) => q.tone === "ice" && Math.abs((base - q.y0) / (base - lines[0].y0) - share[j] / share[0]) < 2e-3 && Math.abs((q.x0 + q.x1) / 2 - C[j]) < 0.05), `${where}: the four lines are as high as the formula's shares`);
    const { per, dy } = P.heap(box.w / 4 * 0.84, base - box.y - (box.small ? 22 : 30), 118);
    t(Math.abs((base - lines[0].y0) - share[0] * 200 / per * dy) < 0.05 && dots.every((q) => q.y0 > box.y - 2), `${where}: a line stands where a pile of that share would end`);
    t(share.every((v, j) => m.tag("s" + j).text === pct(v) && m.tag("n" + j).text === names[j] && Math.abs(m.tag("s" + j).x - C[j]) < 0.05), `${where}: every pile carries its name and its share`);
    const [line] = m.of("line");
    t(Math.abs((m.me.x0 - line.x0) / (line.x1 - line.x0) - (pay - 5) / 65) < 1e-3 && m.tag("poor").text === "5,000 dollars a year" && m.tag("rich").text === "70,000", `${where}: the light stands at its income`);
  }
}

function tastes(own, t) {
  for (const [split, careNear, careFar, calmNear, calmFar, ...halves] of want.tastes.rows) {
    const l = own.text("tastes", undefined, { split }), near = careNear + calmNear, n = Math.round(near), s = l.s;
    t(Math.abs(near + careFar + calmFar - 30) < 1e-9 && [0, 1, 2].every((j) => Math.abs(halves[j] + halves[j + 3] - [30, 30, 40][j]) < 1e-9), `${split}: thirty buyers leave, and the town's shares stay`);
    t(Math.abs(s.near - near) < 1e-9 && Math.abs(s.careNear - careNear) < 1e-9 && Math.abs(s.careFar - careFar) < 1e-9, `${split}: each half divides its buyers by its own shares`);
    t(l.figure === String(n) && l.say.includes(String(30 - n)) && (split > 0 || l.say === "Everybody alike: 17 who wanted the cheapest car now buy the dearest.") && (split < 1 || l.say === "Two kinds of buyers: 27 take the compact, 3 the limousine."), `${split}: ${l.figure}, ${l.say}`);
    for (const [size, box] of Object.entries(BOXES)) {
      if (![0, 0.35, 0.6, 1].some((v) => Math.abs(v - split) < 1e-9)) continue;
      const m = marks(own, "tastes", box, { split }), where = `${size}, ${split}`, floor = m.of("floor"), base = floor[0].y0, C = floor.map((q) => (q.x0 + q.x1) / 2), wide = C[1] - C[0], white = m.of("careful"), teal = m.of("calm"), over = (list, j) => list.filter((q) => Math.abs(q.x0 - C[j]) < wide / 2 && q.y0 < base);
      t(white.length === 100 && teal.length === 100 && teal.every((q, i) => Math.abs(q.x0 - white[i].x0) < 0.01 && Math.abs(q.y0 - white[i].y0) < 0.01), `${where}: a hundred buyers, one light each`);
      t([0, 1, 2].map((j) => over(white, j).length).join() === [0, 30 + n, 70 - n].join(), `${where}: nobody is left at the small car, and the others stand where the sentence says`);
      const calm = [1, 2].map((j) => over(teal, j).filter((q) => q.core > 0.2).length), due = [halves[4] + calmNear, halves[5] + calmFar];
      t(split ? calm.every((v, i) => Math.abs(v - due[i]) <= 2.01) : calm.join() === "0,0" && m.tag("careful").o.k === 0, `${where}: as many teal lights in a pile as buyers at ease: ${calm} for ${due.map((v) => v.toFixed(1))}`);
      t(m.tag("near").text === `+${n}` && m.tag("far").text === `+${30 - n}` && m.tag("c0").text.startsWith("small") && m.tag("c2").text.startsWith("limousine") && m.tag("alike").text === "everybody alike", `${where}: the piles say how many joined them`);
      const [line] = m.of("line");
      t(Math.abs((m.me.x0 - line.x0) / (line.x1 - line.x0) - split) < 1e-3, `${where}: the light stands between the two towns`);
    }
  }
  const before = own.text("tastes", 0), m = marks(own, "tastes", BOXES.desk, null, 0), C = m.of("floor").map((q) => (q.x0 + q.x1) / 2), wide = C[1] - C[0];
  t(before.figure === "0" && before.say === "Three cars share a town, and now the small one is withdrawn." && C.map((c) => m.of("careful").filter((q) => Math.abs(q.x0 - c) < wide / 2).length).join() === "30,30,40", "it begins with the town as it was");
}

function trust(own, t) {
  const { pct } = own.light, P = own.film.pure, w = want.trust;
  t(w.women.join() === "100,6266" && w.homeYes === 29 && close([...P.Z], w.home, 5.01e-5) && close([...P.BETS], w.first, 5.01e-5) && P.YES.slice(0, 300).join() === w.firstYes.join(), "the hundred women it learned from and the first 300 bets are those of the lesson");
  t(close([...P.HUNDREDTHS], w.hundredths.flat(), 5.01e-3) && close([...P.HAPPENED], w.groups.map(([n, yes]) => yes / n), 1e-12) && w.groups.reduce((a, [n]) => a + n, 0) === 6266, "and so are the ten groups, with what happened in each");
  t(w.area.toFixed(2) === "0.71", "the area under the ROC curve is the one that is written in the picture");
  for (const [c, a, ...rest] of w.rows) {
    const left = rest.pop(), l = own.text("trust", undefined, { loud: c }), s = l.s, sure = rest[9];
    t(Math.abs(s.a - a) < 2e-3 && close([...s.said], rest, 1.6e-3), `${c}: the total stays right among the hundred, and the ten groups are promised what numpy finds`);
    t(Math.abs(s.left / left - 1) < 0.002, `${c}: the purse, ${s.left} for ${left}`);
    t(Math.abs(c - 0.5) < 0.06 ? l.say === "Half as loud as the bold one, it says roughly what happens." && rest.every((v, g) => Math.abs(v - P.HAPPENED[g]) < 0.085) : l.say === `Of its surest tenth it says ${pct(s.said[9])}, and 67% happen. ${c > 0.5 ? "Too sure of itself." : "Too timid."}` && Math.abs(100 * sure - parseFloat(pct(s.said[9]))) < 0.7 && (c > 0.5) === (sure > P.HAPPENED[9]) , `${c}: ${l.say}`);
  }
  t(own.text("trust").figure === "8 millionths" && own.text("trust", undefined, { loud: 0.5 }).figure === "all of it" && own.text("trust", undefined, { loud: 1.25 }).figure === "47 trillionths" && own.text("trust", undefined, { loud: 0.75 }).figure === "4%", "the bold one is left with the lesson's eight millionths, the modest one with all of it");
  t([[0.0011, "1 thousandth"], [0.00999, "10 thousandths"], [0.000395, "395 millionths"], [0.0100001, "1%"], [2e-9, "2 billionths"]].every(([v, words]) => P.remains(v) === words), "a purse is told in the unit that fits it");
  for (const [size, box] of Object.entries(BOXES)) for (const loud of [0.25, 0.5, 0.75, 1, 1.25]) {
    const m = marks(own, "trust", box, { loud }), where = `${size}, ${loud}`, s = own.at("trust", undefined, { loud }), [floor, side] = m.of("axis"), X = (v) => (v - floor.x0) / (floor.x1 - floor.x0), Y = (v) => (floor.y0 - v) / (side.y0 === floor.y0 ? floor.y0 - side.y1 : floor.y0 - side.y0), dots = m.of("groups"), miss = m.of("miss"), women = m.of("women"), dash = m.of("honest");
    t(dots.length === 10 && dots.every((q, g) => Math.abs(X(q.x0) - s.said[g]) < 2e-3 && Math.abs(Y(q.y0) - P.HAPPENED[g]) < 2e-3), `${where}: every group stands over what it was promised, as high as what happened`);
    t(miss.length === 10 && miss.every((q, g) => q.tone === "amber" && Math.abs(X(q.x0) - P.HAPPENED[g]) < 2e-3 && Math.abs(X(q.x1) - s.said[g]) < 2e-3 && Math.abs(q.y0 - dots[g].y0) < 0.05), `${where}: amber runs from the honest line to the group`);
    t(dash.every((q) => Math.abs(X(q.x0) - Y(q.y0)) < 3e-3 && Math.abs(X(q.x1) - Y(q.y1)) < 3e-3), `${where}: on the dashed line a promise is kept`);
    t(women.length === 100 && women.every((q, i) => !i || q.x0 >= women[i - 1].x0) && dots.every((q, g) => !g || q.x0 > dots[g - 1].x0), `${where}: a hundred hundredths of the women, and their order never changes`);
    t(Math.abs(m.me.x0 - dots[9].x0) < 0.05 && Math.abs(m.me.y0 - dots[9].y0) < 0.05 && m.tag("sure").text === "surest tenth" && m.tag("area").text.includes("0.71, always"), `${where}: the light is the surest tenth`);
  }
}

function judge(own, t) {
  race(own, t);
  tastes(own, t);
  trust(own, t);
  for (const [name, places] of [["race", PAYS.filter((_, i) => i % 5 === 0)], ["tastes", SPLITS], ["trust", LOUDS]]) {
    held(t, own, name, places, 1e-5);
    apart(t, own, name, places);
    steady(t, own, name, places);
  }
  speaks(t, own);
  kin(t, own);
  for (const line of rules(own)) t(false, line);
}

prove(FILM, judge, [
  ["a traveller who takes the second best", "if (v[j] + luck[j] > v[best] + luck[best]) best = j;", "if (v[j] + luck[j] < v[best] + luck[best]) best = j;"],
  ["luck with a thin tail", "-Math.log(-Math.log(1 - r.uniform()))", "r.normal()"],
  ["the bus and the car exchanged", "\"train\", \"bus\", \"car\", \"plane\"", "\"train\", \"car\", \"bus\", \"plane\""],
  ["a coefficient with two digits exchanged", "-0.57308", "-0.53708"],
  ["income in dollars where it counts in ten thousands", "b * pay / 10", "b * pay / 11"],
  ["a formula without its sum", "return e.map((v) => v / sum); };", "return e.map((v) => v / (sum + 0.01)); };"],
  ["a line that is not the formula's", "const y = base - s.share[j] * MANY / q.per * q.dy, half", "const y = base - s.won[j] / q.per * q.dy, half"],
  ["a figure for the plane under the train's name", "text: pct(s.share[0])", "text: pct(s.share[3])"],
  ["a tie that is none", "< 0.015 ?", "< 0.05 ?"],
  ["a light in the wrong pile", "at[i][0] += w * x;", "at[i][0] += (i === 7 ? 0 : w) * x;"],
  ["an income read off the wrong end", "of: (x, y, s, box) => lanes(box).P(x),", "of: (x, y, s, box) => 75 - lanes(box).P(x),"],
  ["the two halves of the town exchanged", "[55, 43, 2]", "[5, 17, 78]"],
  ["buyers who leave by the shares of the whole town", "on(care, 1) + on(calm, 1)", "TOWN[0] * TOWN[1] / (100 - TOWN[0])"],
  ["a buyer lost on the way", "seat(q, 69 - k, C(2), base)", "seat(q, 69 - k, C(0), base)"],
  ["a count that is cut off", "s.n = Math.round(s.near);", "s.n = Math.floor(s.near);"],
  ["colours for a town where everybody is alike", "tint = ease(clamp(s.split / 0.3, 0, 1))", "tint = 1"],
  ["the careful who all buy the compact", "clamp(k + 1 - (30 - s.careFar), 0, 1)", "clamp(k + 1 - (18 - s.careFar), 0, 1)"],
  ["a small car that still sells", "if (s.held) s.gone = 1;", "if (s.held) s.gone = 0.5;"],
  ["thirty who are told as twenty", "\"+\" + (30 - s.n)", "\"+\" + (20 - s.n)"],
  ["a shift that forgets the total", "a += (29 - sum) / bend;", "a += (39 - sum) / bend;"],
  ["a bet settled the wrong way", "YES[i] ? -t : t", "YES[i] ? t : -t"],
  ["a purse against the wrong quotes", "PEACE = paid(0.5, shift(0.5))", "PEACE = paid(1, shift(1))"],
  ["a group with one yes too many", "286, 311, 420", "286, 311, 430"],
  ["amber from the wrong line", "p.beam(X(HAPPENED[g]), Y(HAPPENED[g]), X(s.said[g])", "p.beam(X(0), Y(HAPPENED[g]), X(s.said[g])"],
  ["groups that stand where they ought to", "p.point(X(s.said[g]), Y(HAPPENED[g])", "p.point(X(HAPPENED[g]), Y(HAPPENED[g])"],
  ["a praise that comes too early", "< 0.06) return \"Half", "< 0.16) return \"Half"],
  ["a timid one called sure", "s.c > 0.5 ? \"Too sure", "s.c > 0.3 ? \"Too sure"],
  ["one of something in the plural", "n === 1 ? \"\" : \"s\"", "\"s\""],
  ["a word under the ring of the light", "(loud ? 27 : -27) * p.z", "(loud ? 9 : -9) * p.z"],
], "the race, the town and the purse are those of statsmodels and numpy, and every light, line and word is measured in fourteen rooms");
