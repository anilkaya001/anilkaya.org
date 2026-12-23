import { kin, prove, speaks } from "./lib/film-proof.mjs";
import { apart, BOXES, clear, fixture, held, marks, rules, steady } from "./lib/hands-proof.mjs";

const FILM = "var-hands", want = fixture(FILM, "gen-hands-g-fixtures.py");
const near = (a, b, e) => Math.abs(a - b) <= e, HUNDREDTH = 5.01e-3;
const TURNS = want.stories.rows.map(([turn]) => turn), LAGS = Array.from({ length: 13 }, (_, i) => 4 + i), STOPS = want.invented.stops.map((_, i) => i);
const LESSON = { 4: ["+0.64", "\u22122.55"], 8: ["\u22120.31", "\u22122.73"], 12: ["\u22121.68", "\u22122.62"], 16: ["\u22122.28", "\u22122.86"] };

function stories(own, t) {
  const { pct, fixed } = own.light, P = own.film.pure, w = want.stories, [summer, autumn] = w.named;
  t(P.GROWTH.length === w.surprises.length && w.surprises.every(([a, b], i) => near(P.GROWTH[i], a, HUNDREDTH) && near(P.PRICE[i], b, HUNDREDTH)), "the cloud is the 198 residuals of statsmodels");
  t(P.SUMMER === summer && P.AUTUMN === autumn && near(P.ARC, w.arc, 0.05), `the two named quarters and an arc of ${w.arc} degrees, ${P.ARC}`);
  for (const [turn, share, demand0, supply0, demand1, supply1, d0, d1, s0, s1] of w.rows) {
    const l = own.text("stories", undefined, { turn: Math.min(turn, P.ARC) }), s = l.s, at = turn.toFixed(1);
    t(near(s.share, share, 2e-3) && l.figure === pct(s.share), `${at}: demand's share of output's surprises, ${s.share} for ${share}`);
    t([[s.summer.demand, demand0], [s.summer.supply, supply0], [s.autumn.demand, demand1], [s.autumn.supply, supply1], [s.demand[0], d0], [s.demand[1], d1], [s.supply[0], s0], [s.supply[1], s1]].every(([a, b]) => near(a, b, 1e-2)), `${at}: the parts of the two quarters and the two axes are those of numpy`);
    t(demand1 < 0 && supply0 < 0 && l.say === `Demand\u2019s part in output\u2019s surprises. In 2008 demand fell by ${fixed(-s.autumn.demand, 1)}, and it falls in every story.`, `${at}: ${l.say}`);
  }
  t(own.text("stories", undefined, { turn: 0 }).figure === "3%" && own.text("stories", undefined, { turn: P.ARC }).figure === "100%", "the data allow every answer between 3 and 100 per cent, as the lesson says");
  t([[-1.1, 1.7], [-2.2, -1.4], [-4.7, -1.8], [-1.1, 4.3]].every(([a, b], i) => near(w.reach[2 * i], a, 0.05) && near(w.reach[2 * i + 1], b, 0.05)), "the lesson's table of the two quarters");
  for (const [size, box] of Object.entries(BOXES)) for (const turn of [0, 18, 36, 60, P.ARC]) {
    const m = marks(own, "stories", box, { turn }), s = own.at("stories", undefined, { turn }), where = `${size}, ${turn.toFixed(0)} degrees`, [flat, up] = m.of("axis"), X = (v) => up.x0 + v * (flat.x1 - flat.x0) / 25.5, Y = (v) => flat.y0 - v * (up.y0 - up.y1) / 20.4, dots = m.of("quarters"), told = m.of("told"), shape = m.of("shape"), axes = m.of("names");
    t(dots.length === 198 && dots.every((q, i) => near(q.x0, X(P.GROWTH[i]), 0.05) && near(q.y0, Y(P.PRICE[i]), 0.05)), `${where}: 198 lights stand at the surprises of their quarters`);
    t(dots.every((q) => q.x0 > box.x && q.x0 < box.x + box.w && q.y0 > box.y - 1 && q.y0 < box.y + box.h), `${where}: no quarter falls out of the picture`);
    t(told.length === 4 && [[summer, "summer"], [autumn, "autumn"]].every(([i, name], j) => { const [one, two] = told.slice(2 * j, 2 * j + 2), part = s[name].demand; return one.tone === "ice" && two.tone === "violet" && near(one.x0, X(0), 0.05) && near(one.y0, Y(0), 0.05) && near(one.x1, X(part * s.demand[0]), 0.05) && near(one.y1, Y(part * s.demand[1]), 0.05) && near(two.x0, one.x1, 0.02) && near(two.y0, one.y1, 0.02) && near(two.x1, dots[i].x0, 0.02) && near(two.y1, dots[i].y0, 0.02) && near((two.x1 - two.x0) / (X(1) - X(0)), s[name].supply * s.supply[0], 0.02) && near((two.y0 - two.y1) / (Y(0) - Y(1)), s[name].supply * s.supply[1], 0.02); }), `${where}: so much demand and so much supply lead from the middle to each named quarter`);
    t(Math.min(...shape.map((q) => { const dx = q.x1 - q.x0, dy = q.y1 - q.y0, u = Math.max(0, Math.min(1, ((m.me.x0 - q.x0) * dx + (m.me.y0 - q.y0) * dy) / (dx * dx + dy * dy))); return Math.hypot(q.x0 + u * dx - m.me.x0, q.y0 + u * dy - m.me.y0); })) < 0.6, `${where}: the light runs on the shape of the cloud, which no turn changes`);
    t(axes.length === 4 && near((axes[0].y0 - axes[0].y1) * (m.me.x0 - axes[0].x0), (axes[0].y0 - m.me.y0) * (axes[0].x1 - axes[0].x0), 2) && axes[0].tone === "ice" && axes[2].tone === "violet" && m.tag("demand").o.tone === "ice" && m.tag("supply").o.tone === "violet", `${where}: the light holds the end of demand`);
    t(axes.every((q) => q.x1 > box.x - 1 && q.x1 < box.x + box.w + 1 && q.y1 > box.y - 1 && q.y1 < box.y + box.h + 1), `${where}: both axes end inside the picture`);
  }
}

function twenty(own, t) {
  const { signed, fixed } = own.light, P = own.film.pure, w = want.twenty;
  t(w.worked.every((row, i) => row.every((v, h) => near(P.WORK[i][h], v, HUNDREDTH))) && w.looked.every((row, i) => row.every((v, h) => near(P.LOOK[i][h], v, HUNDREDTH))), "both answers at every horizon and with every number of lags are those of statsmodels");
  for (const lags of LAGS) {
    const l = own.text("twenty", undefined, { lags }), s = l.s, a = w.worked[lags - 4][20], b = w.looked[lags - 4][20];
    t(s.n === lags && near(s.apart, a - b, 0.0101) && l.figure === fixed(s.apart, 1) && l.kind === `Points between the two answers, with ${lags} lags`, `${lags} lags: ${l.figure} for ${a - b}`);
    t(l.say === `Points apart after five years. Worked out: ${signed(s.worked, 2)}%. Looked up in the record: ${signed(s.looked, 2)}%.` && near(s.worked, a, HUNDREDTH) && near(s.looked, b, HUNDREDTH), `${lags} lags: ${l.say}`);
    if (LESSON[lags]) t(LESSON[lags].every((v) => l.say.includes(v)), `${lags} lags: the lesson's table says ${LESSON[lags].join(" and ")}, the picture ${l.say}`);
  }
  t(own.text("twenty").figure === "2.4" && own.text("twenty", 0).figure === "3.2", "it begins with four lags and rests at eight");
  for (const [size, box] of Object.entries(BOXES)) for (const lags of [4, 8, 12, 16]) {
    const m = marks(own, "twenty", box, { lags }), where = `${size}, ${lags} lags`, [calm] = m.of("calm"), i = lags - 4, gap = m.one("gap"), unit = (gap.y1 - gap.y0) / (P.WORK[i][20] - P.LOOK[i][20]), X = (h) => calm.x0 + (calm.x1 - calm.x0) * h / 20, Y = (v) => calm.y0 - v * unit, steps = m.of("steps"), record = m.of("record"), looks = m.of("looks"), ends = m.of("ends"), feet = m.of("feet"), [line] = m.of("line");
    t(steps.length === 20 && steps.every((q, h) => near(q.x0, X(h), 0.05) && near(q.y0, Y(P.WORK[i][h]), 0.05) && near(q.y1, Y(P.WORK[i][h + 1]), 0.05) && q.tone === "ice") && feet.length === 21 && feet.every((q, h) => near(q.x0, X(h), 0.05) && near(q.y0, Y(P.WORK[i][h]), 0.05)), `${where}: what is worked out goes step by step, twenty times`);
    t(record.length === 20 && looks.length === 20 && record.every((q, k) => near(q.x0, X(k + 1), 0.05) && near(q.y0, Y(P.LOOK[i][k + 1]), 0.05) && near(looks[k].x0, X(0), 0.05) && near(looks[k].y0, Y(0), 0.05) && near(looks[k].x1, q.x0, 0.05) && near(looks[k].y1, q.y0, 0.05)), `${where}: what is looked up goes straight from today to every quarter`);
    t(gap.tone === "amber" && near(gap.x0, X(20), 0.05) && near(gap.y0, Y(P.WORK[i][20]), 0.05) && near(gap.y1, Y(P.LOOK[i][20]), 0.05), `${where}: amber joins the two answers after five years`);
    t(ends.length === 26 && ends.every((q, k) => near(q.y0, Y((k < 13 ? P.WORK : P.LOOK)[k % 13][20]), 0.05) && q.tone === (k < 13 ? "ice" : "white")) && m.of("others").length === 520, `${where}: the answers with every other number of lags stay in sight`);
    t(near((m.me.x0 - line.x0) / (line.x1 - line.x0), i / 12, 1e-3) && m.tag("few").text === "4 lags" && m.tag("many").text === "16 lags" && m.tag("worked").text === "worked out" && m.tag("looked").text === "looked up", `${where}: the light stands at the number of lags`);
    t([...steps, ...record, ...ends, ...m.of("others")].every((q) => q.y1 > box.y - 1 && q.y1 < line.y0 - 12), `${where}: no answer leaves the picture`);
  }
}

function invented(own, t) {
  const { fixed } = own.light, P = own.film.pure, w = want.invented;
  t(w.rate.every((v, i) => near(P.RATE[i], v, HUNDREDTH)) && w.quarters === 109 && P.TIGHT.join() === w.stops.map((q) => q.tight ?? "Infinity").join(), "the bill rate from 1983 to 1989, the 109 quarters and the list of beliefs are those of the lesson");
  for (const [i, { path, held: hold }] of w.stops.entries()) {
    const l = own.text("invented", undefined, { firm: i }), s = l.s, free = 36 - hold.reduce((a, v) => a + v, 0);
    t(path.every((v, k) => near(P.PATH[i][k], v, HUNDREDTH)) && hold.every((v, k) => near(P.HOLD[i][k], v, HUNDREDTH)) && near(P.FREE[i], free, 0.09), `${P.TIGHT[i]}: the forecast and the hold of the belief on every number are those of the stacked regression, ${P.FREE[i]} for ${free}`);
    t(near(s.says, path[7], HUNDREDTH) && l.figure === fixed(s.says, 1) + "%" && l.say === `The forecast for 1989, where 8.2% came. ${i ? `The real quarters settle ${fixed(s.free, 0)} of its 36 numbers.` : "All 36 numbers are learned from 109 quarters."}`, `${P.TIGHT[i]}: ${l.figure}, ${l.say}`);
  }
  const of = (tight) => own.text("invented", undefined, { firm: P.TIGHT.indexOf(tight) }).figure;
  t(of(Infinity) === "\u22128.5%" && of(0.2) === "0.5%" && of(0.15) === "1.9%" && own.text("invented").figure === "1.9%" && own.text("invented", 0).figure === "\u22128.5%", "the lesson's forecasts: \u22128.5 without a belief, 0.5 and 1.9 with one");
  for (const [size, box] of Object.entries(BOXES)) for (const i of [0, 4, 10, 13]) {
    const m = marks(own, "invented", box, { firm: i }), where = `${size}, ${P.TIGHT[i]}`, [flat, now] = m.of("calm"), miss = m.one("miss"), unit = (miss.y1 - miss.y0) / (P.RATE[24] - P.PATH[i][7]), X = (k) => flat.x0 + (flat.x1 - flat.x0) * k / 8, Y = (v) => flat.y0 - v * unit, past = m.of("past"), came = m.of("came"), asked = m.of("asked"), learned = m.of("learned"), believed = m.of("believed"), [line] = m.of("line"), sum = (list, top) => list.reduce((a, q) => a + q.core, 0) / top;
    t(past.length === 16 && came.length === 8 && [...past, ...came].every((q, k) => near(q.x0, X(k - 16), 0.06) && near(q.y0, Y(P.RATE[k]), 0.06) && near(q.y1, Y(P.RATE[k + 1]), 0.06) && q.tone === "white"), `${where}: what happened is white, before and after the spring of 1987`);
    t(asked.length === 8 && asked.every((q, k) => near(q.y1, Y(P.PATH[i][k]), 0.06) && near(q.x1, X(k + 1), 0.06) && q.tone === "ice") && near(asked[0].y0, Y(P.RATE[16]), 0.06) && near(asked[0].x0, now.x0, 0.06), `${where}: the forecast starts from that spring`);
    t(miss.tone === "amber" && near(miss.x0, X(8), 0.05) && near(miss.y0, came[7].y1, 0.06) && near(miss.y1, asked[7].y1, 0.06), `${where}: amber is the distance from the forecast to what came`);
    t(learned.length === 36 && believed.length === 35 && learned.every((q) => q.tone === "white") && believed.every((q) => q.tone === "violet") && near(sum(learned, 0.95), P.FREE[i], 0.02) && near(sum(believed, 0.72), 36 - P.FREE[i], 0.02), `${where}: 36 lights share out what is learned and what is believed`);
    t(believed.every((q, k) => near(q.x0, learned[k + 1].x0, 0.02) && near(q.y0, learned[k + 1].y0, 0.02)) && near(learned[0].y0, learned[1].y0, 0.02) && learned.every((q) => q.x0 > box.x && q.x0 < now.x0 - 6 && q.y0 > past[12].y1 + 6 && q.y0 < line.y0 - 12), `${where}: the lights stand in the free corner under the past`);
    t(near((m.me.x0 - line.x0) / (line.x1 - line.x0), i / 13, 1e-3) && m.tag("loose").text === "no belief" && m.tag("tight").text === "a firm belief" && m.tag("came").text === "8.2% came" && m.tag("near").text === "a quarter ago" && m.tag("far").text === "five quarters ago" && m.tag("near").y < m.tag("far").y, `${where}: the light stands at the firmness of the belief`);
    t(m.of("others").every((q) => q.y1 < line.y0 - 12), `${where}: no forecast leaves the picture`);
  }
}

function judge(own, t) {
  stories(own, t);
  twenty(own, t);
  invented(own, t);
  const turns = [0, ...TURNS.filter((_, i) => i % 5 === 4).map((v) => Math.min(v, own.film.pure.ARC))];
  for (const [name, places] of [["stories", turns], ["twenty", LAGS], ["invented", STOPS]]) {
    held(t, own, name, places, 1e-5);
    apart(t, own, name, places);
    steady(t, own, name, places);
  }
  clear(t, own, "stories", turns, ["demand", "supply", "summer", "autumn"], ["told", "names"]);
  clear(t, own, "twenty", LAGS, ["today", "worked", "looked", "later"], ["steps", "gap"]);
  clear(t, own, "invented", STOPS, ["now", "came", "near", "far", "zero"], ["past", "came", "asked", "miss"]);
  speaks(t, own);
  kin(t, own);
  for (const line of rules(own)) t(false, line);
}

prove(FILM, judge, [
  ["a quarter with two digits exchanged", "GROWTHS = \"", "GROWTHS = \"1"],
  ["a share without its square", "share: s * s,", "share: s,"],
  ["supply's share under demand's name", "share: s * s,", "share: c * c,"],
  ["axes that turn the other way", "supply: lay(c, -s)", "supply: lay(c, s)"],
  ["shocks that are not freed from each other", "(b - ROOT[1] * z) / ROOT[2]", "b / ROOT[2]"],
  ["a quarter told by another angle", "supply: z * c - v * s", "supply: z * c + v * s"],
  ["an arc of ninety degrees", "ARC = 90 - START * 180 / Math.PI", "ARC = 90"],
  ["the wrong summer", "SUMMER = 57", "SUMMER = 58"],
  ["a path that ends beside its quarter", "X(a[0]), Y(a[1]), X(GROWTH[i]), Y(PRICE[i])", "X(a[0]), Y(a[1]), X(GROWTH[i]), Y(a[1])"],
  ["a shape that follows the names", "lay(REACH * Math.cos(i * Math.PI / 36), REACH * Math.sin(i * Math.PI / 36))", "lay(REACH * Math.cos(i * Math.PI / 36), REACH * s.share * Math.sin(i * Math.PI / 36))"],
  ["demand praised for a fall", "demand fell by ${fixed(-s.autumn.demand, 1)}", "demand fell by ${fixed(s.autumn.demand, 1)}"],
  ["a finger that is read without the cloud's shape", "Math.atan2(z, v) - START", "Math.atan2(v, z) - START"],
  ["an answer with a year missing", "WORK = table(WORKED).map((row) => [0, ...row])", "WORK = table(WORKED).map((row) => [0, 0, ...row.slice(1)])"],
  ["a gap that adds up", "s.apart = s.worked - s.looked;", "s.apart = s.worked + s.looked;"],
  ["the two answers under each other's name", "Worked out: ${signed(s.worked, 2)}%", "Worked out: ${signed(s.looked, 2)}%"],
  ["lags that are counted from three", "s.n = FEW + s.now.n;", "s.n = FEW - 1 + s.now.n;"],
  ["looks that go step by step", "p.hairline(X(0), Y(0), X(h), Y(look[h])", "p.hairline(X(h - 1), Y(look[h - 1]), X(h), Y(look[h])"],
  ["amber after four years", "p.as(\"gap\", { from: null }).beam(X(FAR), Y(work[FAR]), X(FAR), Y(look[FAR])", "p.as(\"gap\", { from: null }).beam(X(16), Y(work[16]), X(16), Y(look[16])"],
  ["answers that are cut off below", "(0.85 - v) / 4.4", "(0.85 - v) / 2.6"],
  ["a name on the line it names", "Y(Math.max(work[5], work[8])) - 7", "Y(Math.max(work[5], work[8])) + 6"],
  ["numbers counted without the belief", "NUMBERS - row.reduce((sum, v) => sum + v, 0)", "NUMBERS - row.reduce((sum, v) => Math.max(sum, v), 0)"],
  ["a forecast for one year", "s.says = PATH[s.n][ON - 1];", "s.says = PATH[s.n][3];"],
  ["a truth of another quarter", "CAME = RATE[BACK + ON]", "CAME = RATE[BACK + ON - 1]"],
  ["lights that hide what is believed", "core: 0.72 * glide(HOLD, s.now, i)", "core: 0.72 * (1 - glide(HOLD, s.now, i))"],
  ["a constant that is believed", "held = i < 0 ? 0 : glide(HOLD, s.now, i)", "held = i < 0 ? 1 : glide(HOLD, s.now, i)"],
  ["amber from today's rate", "p.as(\"miss\", { from: null }).beam(X(ON), Y(CAME)", "p.as(\"miss\", { from: null }).beam(X(ON), Y(RATE[BACK])"],
  ["a slider read off the wrong end", "V: (x) => LAST * (x - c.x0) / (c.x1 - c.x0)", "V: (x) => LAST * (c.x1 - x) / (c.x1 - c.x0)"],
  ["a name under the ring of the light", ".label(\"tight\", box.x + box.w, box.foot,", ".label(\"tight\", box.x + box.w, box.foot - 20,"],
], "a cloud under every pair of names, twenty steps beside twenty looks, and quarters that never happened are those of numpy and statsmodels, and every light, line and word is measured in fourteen rooms");
