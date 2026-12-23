import { kin, prove, speaks } from "./lib/film-proof.mjs";
import { apart, BOXES, clear, fixture, held, marks, rules, steady } from "./lib/hands-proof.mjs";

const FILM = "gmm-hands", want = fixture(FILM, "gen-hands-h-fixtures.py");
const near = (a, b, e) => Math.abs(a - b) <= e, HUNDREDTH = 5.01e-3;
const FEARS = want.wall.stops.map(([fear]) => fear), WALKS = FEARS.map((_, i) => i), WALKED = WALKS.filter((i) => i % 3 === 0 || i > 70);
const DREADS = want.kernel.rows.map(([fear]) => fear), BANDS = want.shops.bands.map((v) => Math.round(v * 1000) / 10);
const LESSON = { wall: { 0: "11.5", 0.5: "7.5", 1: "3.3", 2.5: "0.0", 5: "1.0", 10: "2.1", 20: "2.7", 40: "3.0", 60: "2.9" }, kernel: { 0: ["48.5", "48.5"], 5: ["59.5", "33.0"] }, shops: { 10: ["10.2%", "12.3%"] } };
const fearAt = (walk) => { const i = Math.floor(walk), a = Math.log1p(FEARS[i]); return Math.expm1(a + (walk - i) * (Math.log1p(FEARS[i + 1]) - a)); };
const between = (v, lines) => { const l = lines.find((q) => v >= q.x0 - 0.02 && v <= q.x1 + 0.02), u = (v - l.x0) / (l.x1 - l.x0 || 1); return l.y0 + u * (l.y1 - l.y0); };

function wall(own, t) {
  const { fixed } = own.light, P = own.film.pure, w = want.wall;
  t(P.FEARS.length === FEARS.length && FEARS.every((fear, i) => near(P.FEARS[i], fear, 1e-9) && near(P.HEIGHT[i], w.stops[i][1], HUNDREDTH)), "the valley is the lowest criterion at every fear, for 200 quarters");
  t(near(P.WATER, w.line, HUNDREDTH) && near(fearAt(P.SHORE), w.shore, HUNDREDTH) && P.USUAL === 5 && near(P.USUAL, w.answer + 1.96 * w.error, 0.05) && w.answer - 1.96 * w.error < 0, `the line of chance, the shore and the usual interval: ${P.WATER}, ${fearAt(P.SHORE)}, ${P.USUAL}`);
  for (const [i, [fear, height]] of w.stops.entries()) {
    const l = own.text("wall", undefined, { walk: i }), shown = fixed(fear, fear && fear < 10 ? 1 : 0);
    t(l.figure === fixed(P.HEIGHT[i], 1) && near(l.s.height, height, HUNDREDTH) && l.kind === `Height of the criterion at a fear of ${shown}`, `a fear of ${shown}: ${l.figure} for ${height}`);
    t(l.say === `The data\u2019s complaint against a fear of ${shown}. ${height > w.line ? "Luck alone seldom gets past 3.8." : "Up to 3.8 it may be luck."}`, `a fear of ${shown}: ${l.say}`);
    if (LESSON.wall[fear]) t(l.figure === LESSON.wall[fear], `a fear of ${fear}: the lesson's table says ${LESSON.wall[fear]}, the picture ${l.figure}`);
  }
  t(near(w.lesson.find(([fear]) => fear === 1)[1], 3.26, HUNDREDTH) && w.stops.filter(([fear]) => fear > w.shore).every(([, height]) => height < w.line) && w.stops.filter(([fear]) => fear < w.shore).every(([, height]) => height > w.line), "every fear past the shore is under water, and no fear before it");
  for (const [size, box] of Object.entries(BOXES)) for (const walk of [null, ...WALKED]) {
    const m = marks(own, "wall", box, walk === null ? null : { walk }), where = `${size}, wall${walk === null ? "" : " at " + walk}`, c = P.valley(box), curve = m.of("valley"), [line] = m.of("height"), usual = m.one("usual");
    t(near(m.me.y0, between(m.me.x0, curve), 0.3), `${where}: the light walks on the valley`);
    t(near(line.x0, m.me.x0, 0.02) && near(line.x1, m.me.x0, 0.02) && near(line.y0, c.y0, 0.02) && near(line.y1, m.me.y0, 0.02), `${where}: the height stands from the ground to the light`);
    t(usual.tone === "amber" && near(usual.x0, c.X(0), 0.02) && near(usual.x1, c.X(5), 0.02) && near(usual.y0, c.y0, 0.02) && near(usual.y1, c.y0, 0.02), `${where}: amber lies over the usual interval`);
    t(curve.every((q, i) => near(q.y0, c.y0 - (c.y0 - c.Y(1)) * w.stops[i][1], 0.4) && q.y0 > box.y - 1 && q.y0 < box.y + box.h + 1), `${where}: the valley is as high as the criterion`);
    const water = m.of("water"), level = c.Y(w.line);
    t(water.length > 40 && water.every((q) => near(q.y0, level, 0.4) && q.y1 > level - 0.5 && near(q.y1, between(Math.min(q.x0, curve.at(-1).x1), curve), 1) && q.x0 >= c.X(w.shore) - 1), `${where}: the water fills the valley up to the line`);
    t(near(m.one("line").x0, c.X(w.shore), 1) && m.of("line").at(-1).x1 > c.X(45), `${where}: the line begins at the shore and has no end`);
  }
}

function kernel(own, t) {
  const { fixed } = own.light, P = own.film.pure, w = want.kernel;
  for (const [fear, slump, boom, ...worth] of w.rows) {
    const l = own.text("kernel", undefined, { fear });
    t(near(l.s.slump, slump, 1e-9) && near(l.s.boom, boom, 1e-9) && l.figure === fixed(slump, 1) && l.kind === `Price of the slump ticket at a fear of ${fixed(fear, 1)}`, `a fear of ${fear}: the slump ticket costs ${l.figure} for ${slump}`);
    t(l.say === `Price of the slump ticket. The boom ticket costs ${fixed(boom, 1)}; both pay 50 on average.`, `a fear of ${fear}: ${l.say}`);
    t([0.945, 0.98, 1, 1.03, 1.095].every((g, i) => near(P.worth(g, fear), worth[i], 1e-9)), `a fear of ${fear}: what a dollar is worth at five growths`);
    const lesson = LESSON.kernel[fear];
    if (lesson) t(l.figure === lesson[0] && l.say.includes(`costs ${lesson[1]};`), `a fear of ${fear}: the lesson says ${lesson.join(" and ")}, the picture ${l.figure}, ${l.say}`);
  }
  for (const [size, box] of Object.entries(BOXES)) for (const fear of [null, ...DREADS]) {
    const m = marks(own, "kernel", box, fear === null ? null : { fear }), where = `${size}, kernel${fear === null ? "" : " at " + fear}`, c = P.states(box), curve = m.of("worth"), row = w.rows.find(([v]) => v === (fear === null ? 5 : fear));
    const tickets = m.of("tickets"), timing = m.of("timing"), unit = (c.base - c.Y(1)), flat = c.base - unit * w.patience;
    t(tickets.length === 2 && timing.length === 2 && tickets.every((q) => q.tone === "ice") && timing.every((q) => q.tone === "amber"), `${where}: two tickets, and amber for their timing`);
    for (const [i, g] of [0.96, 1.08].entries()) {
      const top = c.base - unit * row[1 + i] / 50;
      t(near(tickets[i].x0, c.X(g), 0.02) && near(tickets[i].y0, c.base, 0.02) && near(tickets[i].y1, Math.max(top, flat), 0.05), `${where}: ticket ${i} stands as high as its price, or as the price without fear`);
      t(near(timing[i].x0, c.X(g), 0.02) && near(timing[i].y0, flat, 0.05) && near(timing[i].y1, top, 0.05), `${where}: amber runs from the price without fear to the price`);
      t(near(between(c.X(g), curve), top, 0.6) && near(m.of("tops")[i].y0, top, 0.05), `${where}: the curve passes through the top of ticket ${i}`);
    }
    t(near(between(c.X(1), curve), flat, 0.5) && curve.every((q) => q.y0 > box.y + 8 && q.y0 < c.base), `${where}: where nothing grows, fear changes nothing, and the curve stays inside`);
    t(m.tag("slump").text === `slump ticket ${fixed(row[1], 1)}` && m.tag("boom").text === `boom ticket ${fixed(row[2], 1)}`, `${where}: both prices stand over the picture`);
  }
}

function replay(right, band) {
  const path = [];
  let tag = 0;
  for (const v of right) { if (v - tag > band || tag - v > band) tag = v; path.push(tag); }
  return path;
}

function shops(own, t) {
  const { pct } = own.light, P = own.film.pure, w = want.shops, right = w.history.map((v) => 100 * v);
  t(P.RIGHT.length === 84 && right.every((v, i) => near(P.RIGHT[i], v, HUNDREDTH)), "the right price wanders as numpy drew it");
  for (const [i, [share, size]] of w.seen.entries()) {
    const band = BANDS[i], l = own.text("shops", undefined, { band });
    t(near(l.s.share, share, 5.1e-5) && near(l.s.size, size, 5.1e-5) && l.figure === pct(l.s.share, 1), `a band of ${band}: ${l.figure} for ${share}`);
    t(l.say === `Prices that change in a month, by ${pct(l.s.size, 1)} on average. Your town shows 10% and 12%.`, `a band of ${band}: ${l.say}`);
    if (LESSON.shops[band]) t(l.figure === LESSON.shops[band][0] && l.say.includes(LESSON.shops[band][1]), `a band of ${band}: the lesson says ${LESSON.shops[band].join(" and ")}, the picture ${l.figure}, ${l.say}`);
  }
  for (const [band, share, size, a, b] of w.long) { const at = w.seen[BANDS.indexOf(Math.round(band * 1000) / 10)]; t(near(at[0], share, 5 * 4.6 * a) && near(at[1], size, 5 * 4.6 * b), `a band of ${band}: 20,000 shops agree with 400,000: ${at} for ${share} and ${size}`); }
  for (const band of BANDS) { const path = replay(P.RIGHT, band), own1 = P.tags(band); t(path.every((v, i) => near(v, own1[i], 1e-9)), `a band of ${band}: the tag moves when it is off by more than the band, and to the right price`); }
  t(replay(P.RIGHT, 10).filter((v, i, all) => v !== (i ? all[i - 1] : 0)).length === 8, "eight changes in seven years, as a town with one in ten a month would show");
  for (const [size, box] of Object.entries(BOXES)) for (const band of [null, ...BANDS]) {
    const m = marks(own, "shops", box, band === null ? null : { band }), where = `${size}, shops${band === null ? "" : " at " + band}`, c = P.years(box), path = replay(P.RIGHT, band === null ? 10 : band), b = band === null ? 10 : band;
    const Y = (v) => c.Y(v), tag = m.of("tag"), changes = m.of("changes"), lit = changes.filter((q) => q.core > 0), moves = path.map((v, i) => [i, i ? path[i - 1] : 0, v]).filter(([, was, is]) => was !== is);
    t(tag.length === 84 && tag.every((q, i) => near(q.y0, Y(path[i]), 0.05) && near(q.y1, q.y0, 0.01) && q.tone === "white"), `${where}: the tag is white and stands where the rule puts it`);
    t(lit.length === moves.length && lit.every((q, k) => near(q.x0, c.X(moves[k][0]), 0.05) && near(q.y0, Y(moves[k][1]), 0.05) && near(q.y1, Y(moves[k][2]), 0.05) && q.tone === "amber"), `${where}: ${lit.length} changes in amber for ${moves.length}`);
    const edges = m.of("edges");
    t(edges.length === 168 && edges.slice(0, 84).every((q, i) => near(q.y0, Y(path[i] + b), 0.05)) && edges.slice(84).every((q, i) => near(q.y0, Y(path[i] - b), 0.05)), `${where}: the band lies as far over the tag as under it`);
    const walk = m.of("right");
    t(walk.length === 84 && walk.every((q, i) => near(q.y1, Y(P.RIGHT[i]), 0.05) && q.tone === "ice"), `${where}: the right price is ice`);
    t([...tag, ...edges, ...walk, ...lit].every((q) => Math.min(q.y0, q.y1) > box.y + 6 && Math.max(q.y0, q.y1) < c.base + 0.5), `${where}: nothing leaves the picture`);
    t(P.RIGHT.every((v, i) => Math.abs(v - path[i]) <= b + 1e-9), `${where}: no price is left outside its band`);
  }
}

function judge(own, t) {
  wall(own, t);
  kernel(own, t);
  shops(own, t);
  for (const [name, places] of [["wall", WALKED], ["kernel", DREADS], ["shops", BANDS]]) {
    held(t, own, name, places);
    apart(t, own, name, places);
    steady(t, own, name, places);
  }
  clear(t, own, "wall", WALKED, ["wall", "water", "usual", "far"], ["valley", "line", "usual", "height"]);
  clear(t, own, "kernel", DREADS, ["slump", "boom", "none", "calm", "dread"], ["worth", "tickets", "timing", "fearless", "line"]);
  clear(t, own, "shops", BANDS, ["tag", "right", "narrow", "wide"], ["tag", "right", "changes", "edges", "line"]);
  speaks(t, own);
  kin(t, own);
  for (const line of rules(own)) t(false, line);
}

prove(FILM, judge, [
  ["a height with a digit too many", "HEIGHTS = \"", "HEIGHTS = \"1"],
  ["fears on other stops", "...run(3.2, 5, 0.2)", "...run(3.2, 5, 0.3)"],
  ["the chance of two moments", "WATER = 3.84", "WATER = 5.99"],
  ["a usual interval of one error", "USUAL = 5", "USUAL = 3.7"],
  ["a shore at the next stop", "SHORE = WET - (WATER - HEIGHT[WET]) / (HEIGHT[WET - 1] - HEIGHT[WET])", "SHORE = WET"],
  ["a light that stays on the ground", "x = c.P(s.walk), y = Y(along(HEIGHT, s.walk));", "x = c.P(s.walk), y = c.y0;"],
  ["luck named on the wrong side of the line", "s.height > WATER ?", "s.height < WATER ?"],
  ["water under the valley", "...curve.slice(WET)], Y(WATER)", "...curve.slice(WET)], c.y0"],
  ["a finger read on an even scale", "return i - 1 + (u - PLACE[i - 1]) / (PLACE[i] - PLACE[i - 1]);", "return END * u;"],
  ["words under the ring of the light", "Y(WATER) - 17", "Y(WATER) - 4"],
  ["a wall that runs through its name", "X(0.3) + (small ? 32 : 40)", "X(0.3) - 6"],
  ["a valley cut off above", "HIGH = 12.2", "HIGH = 9"],
  ["a ticket that pays for sure", "50 * worth(growth, fear)", "100 * worth(growth, fear)"],
  ["another patience", "PATIENCE = 0.97", "PATIENCE = 0.99"],
  ["a deeper slump", "SLUMP = 0.96", "SLUMP = 0.95"],
  ["the slump's price under the boom's name", "s.boom = ticket(BOOM, s.n)", "s.boom = ticket(SLUMP, s.n)"],
  ["amber from the ground", "p.beam(X(g), Y(PATIENCE), X(g), Y(worth(g, s.fear)), more)", "p.beam(X(g), c.base, X(g), Y(worth(g, s.fear)), more)"],
  ["a ticket that hides its amber", "Y(Math.min(PATIENCE, worth(g, s.fear)))", "Y(worth(g, s.fear))"],
  ["a buyer who loves a bad year", "growth ** -fear", "growth ** fear"],
  ["fear in whole steps", "s.n = Math.round(s.fear * 2) / 2", "s.n = Math.round(s.fear)"],
  ["a month lost", "RIGHT = list(WANDERS)", "RIGHT = list(WANDERS).slice(1)"],
  ["a tag that only rises", "Math.abs(v - tag) > band", "v - tag > band"],
  ["a tag that goes to the edge of its band", "> band) tag = v;", "> band) tag += Math.sign(v - tag) * band;"],
  ["the share of the next band", "const i = Math.round((s.n - NARROW) * 2);", "const i = Math.min(32, Math.round((s.n - NARROW) * 2) + 1);"],
  ["a share under the size's name", "s.size = SIZE[i] / 100", "s.size = SHARE[i] / 100"],
  ["a band on one side", "for (const side of [1, -1])", "for (const side of [1, 0])"],
  ["amber a month late", "p.beam(X(t), Y(was), X(t), Y(tag[t])", "p.beam(X(t + 1), Y(was), X(t + 1), Y(tag[t])"],
  ["amber in every month", "on = was === tag[t] ? 0 : 1", "on = 1"],
  ["a slider read off the wrong end", "NARROW + (WIDE - NARROW) * (x - c.x0) / (c.x1 - c.x0)", "WIDE - (WIDE - NARROW) * (x - c.x0) / (c.x1 - c.x0)"],
  ["another town", "Your town shows ${pct(0.1)}", "Your town shows ${pct(0.2)}"],
], "the valley of a saver, the prices of two tickets and the shops with a band are those of numpy and statsmodels, and every light, line and word is measured in fourteen rooms");
