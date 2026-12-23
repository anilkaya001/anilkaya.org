import { kin, prove, speaks } from "./lib/film-proof.mjs";
import { apart, BOXES, clear, fixture, held, marks, rules, steady } from "./lib/hands-proof.mjs";

const FILM = "panel-hands", want = fixture(FILM, "gen-hands-f-fixtures.py");
const near = (a, b, e) => Math.abs(a - b) <= e, mean = (list) => list.reduce((a, v) => a + v, 0) / list.length, spread = (list) => { const m = mean(list); return Math.sqrt(mean(list.map((v) => (v - m) ** 2))); };
const LAWS = want.memories.rows.map(([law]) => law), STOPS = want.halves.rows.map(([rows]) => rows), PACES = Array.from({ length: 129 }, (_, i) => i);

function memories(own, t) {
  const { pct, fixed } = own.light, P = own.film.pure, w = want.memories;
  t(Math.abs(w.seen["0.0"] - 0.05) < 0.012 && Math.abs(w.seen["0.8"] - w.rows[16][2]) < 0.02 && Math.abs(w.seen["1.0"] - w.rows[20][2]) < 0.02, "four thousand simulated studies raise as many false alarms as the formula says");
  for (const [law, price, alarms] of w.rows) {
    const l = own.text("memories", undefined, { law }), s = l.s;
    t(near(s.price, price, 1e-9) && near(s.missed, price - 1, 1e-9), `${law}: the price is the sum over all pairs of years, ${s.price} for ${price}`);
    t(near(s.alarms, alarms, 2e-6) && l.figure === pct(s.alarms), `${law}: false alarms, ${s.alarms} for ${alarms}`);
    t(price < 1.05 ? l.say === "A law that forgets: the long memory of the shocks does no harm." && alarms < 0.06 : l.say === `The ordinary error counts the ridge, and misses ${fixed(price - 1, 1)} times as much beside it.`, `${law}: ${l.say}`);
  }
  t(own.text("memories").figure === "33%" && own.text("memories", undefined, { law: 1 }).figure === "46%" && own.text("memories", 0).figure === "5%", "the three prices of the lesson: 5, 33 and 46 per cent");
  for (const [size, box] of Object.entries(BOXES)) {
    const c = P.land(box), all = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [0, c.tall].map((y) => [...c.see(x, y, z)])));
    t(all.every(([x, y], i) => x >= box.x - 0.5 && x <= box.x + box.w + 0.5 && y <= c.base + 0.5 && (y >= box.y + 21.5 || (i % 2 && i !== 1 && i !== 7))), `${size}: the mountain stands inside its picture`);
    for (const law of [0, 0.4, 0.8, 1]) {
      const m = marks(own, "memories", box, { law }), where = `${size}, ${law}`, pairs = m.of("pairs"), tops = m.of("tops"), row = w.rows.find(([v]) => near(v, law, 1e-9));
      t(pairs.length === 400 && pairs.filter((q) => q.tone === "white").length === 20 && tops.filter((q) => q.tone === "white").length === 20, `${where}: twenty years with themselves are white, 380 pairs are amber`);
      t(pairs.every((q, i) => { const year = i % 20, other = Math.floor(i / 20), far = Math.abs(year - other), high = far ? (law * 0.8) ** far : 1, [x0, y0] = [...c.see((year - 9.5) / 9.5, 0, (other - 9.5) / 9.5)], [x1, y1] = [...c.see((year - 9.5) / 9.5, high * c.tall, (other - 9.5) / 9.5)]; return near(q.x0, x0, 0.02) && near(q.y0, y0, 0.02) && near(q.x1, x1, 0.02) && near(q.y1, y1, 0.02) && near(tops[i].x0, x1, 0.02) && near(tops[i].y0, y1, 0.02); }), `${where}: every needle is as high as the two memories multiplied`);
      t(m.of("slopes").every((q) => q.tone === "amber") && m.tag("missed").text === `${Math.round(20 * (row[1] - 1))} missed` && m.tag("first").text.startsWith("20 counted") && (law ? m.tag("missed").o.k === 1 : m.tag("missed").o.k === 0), `${where}: ${m.tag("missed").text}`);
      const [line] = m.of("line");
      t(near((m.me.x0 - line.x0) / (line.x1 - line.x0), law, 1e-3) && m.tag("fresh").text === "the law forgets" && m.tag("stays").text === "it stays for ever", `${where}: the light stands at the law's memory`);
    }
  }
}

function halves(own, t) {
  const { fixed } = own.light, P = own.film.pure, w = want.halves, d = own.film.data;
  t([...P.STOPS].join() === STOPS.join() && d.full.length === 8 && d.half.length === 8 && [...d.full, ...d.half].every((list) => list.length === 40 && list.every(Number.isFinite)), "forty studies at eight numbers of rows");
  for (const [i, [rows, whole, split, ends]] of w.rows.entries()) {
    const l = own.text("halves", undefined, { rows }), s = l.s, by = w.spread[i], off = [d.full[i], d.half[i]].map((list, j) => (mean([...list]) - [whole, split][j]) / (by[j] / Math.sqrt(40)));
    t(s.n === rows && near(s.whole, whole, 1e-9) && near(s.split, split, 1e-9) && near(s.ends, ends, 1e-9), `${rows} rows: Nickell's formula and the traces of numpy agree: ${s.whole} for ${whole}`);
    t(l.figure === fixed(whole, 2) && l.kind === `Reported for a memory of 0.50, with ${rows} rows a firm` && l.say === `Half the rows miss by about twice as much. The line through both ends at ${fixed(ends, 2)}.`, `${rows} rows: ${l.figure}, ${l.say}`);
    t((0.5 - split) / (0.5 - whole) > 1.8 && (0.5 - split) / (0.5 - whole) < 2.2 && Math.abs(ends - 0.5) < 0.035, `${rows} rows: half the rows miss about twice as far, and the line ends near the truth`);
    t(off.every((z) => Math.abs(z) < 3.2) && [d.full[i], d.half[i]].every((list, j) => { const q = spread([...list]) / by[j]; return q > 0.6 && q < 1.45; }), `${rows} rows: the forty studies scatter about the formula as numpy's do: ${off.map((z) => z.toFixed(1))}`);
    if (![6, 10, 14, 20].includes(rows)) continue;
    for (const [size, box] of Object.entries(BOXES)) {
      const m = marks(own, "halves", box, { rows }), where = `${size}, ${rows} rows`, dash = m.of("truth"), line = m.one("line"), [one, two] = m.of("miss"), home = m.of("home"), dots = m.of("studies"), X1 = line.x1, edge = home[0].x0, top = dash[0].y0, unit = (two.y1 - two.y0) / (0.5 - split), Y = (v) => top + (0.5 - v) * unit;
      t(near((X1 - m.me.x0) / (X1 - edge), 3 / rows, 2e-3) && near((X1 - line.x0) / (X1 - edge), 6 / rows, 2e-3), `${where}: a place is one over the rows, and the halves stand twice as far from the wall`);
      t(near(one.y0, top, 0.05) && near(two.y0, top, 0.05) && near(one.y1, Y(whole), 0.05) && near(m.me.y0, Y(whole), 0.05) && one.tone === "amber" && two.tone === "amber", `${where}: amber hangs from the truth to what is reported`);
      t(near(line.y0, Y(split), 0.05) && near(line.y1, Y(ends), 0.05) && line.tone === "ice" && near(line.y0 + (line.y1 - line.y0) * (m.me.x0 - line.x0) / (line.x1 - line.x0), m.me.y0, 0.1), `${where}: the line runs through both and ends where it is said to`);
      t(dots.length === 120 && [0, 1, 2].every((g) => near(mean(dots.slice(40 * g, 40 * g + 40).map((q) => q.y0)), Y(mean([...d.full[i]].map((f, k) => [f, d.half[i][k], 2 * f - d.half[i][k]][g]))), 0.05)) && dots.every((q) => q.y0 > 0 && q.y0 < box.y + box.h + 6), `${where}: 120 lights are the forty studies, their halves and their corrected slopes`);
      t(home.every((q) => { const back = (X1 - q.x0) / (X1 - edge) / 3; return back < 0.02 || near(q.y0, Y(P.nickell(1 / back)), 0.4); }), `${where}: the thin curve is the way home`);
      t(m.tag("full").text === `${rows} rows` && m.tag("half").text === `halves of ${rows / 2}` && m.tag("ends").text === fixed(ends, 2) && m.tag("ever").text === "for ever" && near(m.tag("full").x, m.me.x0, 0.05), `${where}: every column carries its name`);
    }
  }
  t(own.text("halves").figure === "0.34" && own.text("halves").say.endsWith("ends at 0.51.") && near(want.halves.rows[2][2], 0.17, 0.005), "at rest it stands at ten rows, as the lesson's table does: 0.34, and 0.17 with five");
}

function storm(own, t) {
  const { signed, fixed } = own.light, P = own.film.pure, w = want.storm;
  t(P.LANDS === 188 && P.DOSE.every((v, i) => near(v, w.dose[i], 5.01e-4)) && P.FALL.every((v, i) => near(v, w.fall[i], 5.01e-4)) && near(P.STORM, w.storm, 5e-4), "the doses and the falls of 188 countries are those of statsmodels");
  t(P.NAMED.map(([i]) => w.names[i]).join() === "Congo, Dem. Rep.,Mongolia" && Math.max(...w.fall) === w.fall[P.NAMED[0][0]] && Math.min(...w.fall) === w.fall[P.NAMED[1][0]], "the two countries that are named are the two ends");
  for (const first of PACES) {
    const l = own.text("storm", undefined, { pace: first }), s = l.s, due = w.seems[first], idle = Math.abs(s.seems) < 0.06, who = first === 128 ? "the sixty fastest falls" : first === 0 ? "the sixty slowest falls" : due < 0 ? "faster falls than elsewhere" : "slower falls than elsewhere";
    t(near(s.seems, due, 1e-3) && l.figure === signed(s.seems, 2) && s.idle === idle && Math.abs(due) > 0.001 === true, `from ${first}: a regression with country and year effects finds ${due}, the picture ${s.seems}`);
    t(l.say === (idle ? "Chosen from the middle, the programme seems to do nothing. That is the truth." : `With ${who}, an idle programme seems to ${due < 0 ? "cut" : "raise"} births by ${fixed(Math.abs(s.seems), 2)}.`), `from ${first}: ${l.say}`);
  }
  t(own.text("storm").figure === "\u22121.55" && own.text("storm", undefined, { pace: 0 }).figure === "+1.16" && own.text("storm", 0).s.idle, "it begins with a choice that does no harm and ends at the lesson's 1.55");
  for (const [size, box] of Object.entries(BOXES)) for (const pace of [0, 40, 77, 128]) {
    const m = marks(own, "storm", box, { pace }), where = `${size}, from ${pace}`, s = own.at("storm", undefined, { pace }), [calm] = m.of("calm"), rain = m.of("rain"), lands = m.of("lands"), law = m.one("law"), dash = m.of("others")[0], gap = m.one("seems"), ring = m.of("middle"), unit = (law.y1 - law.y0) / (-2.83 * P.STORM), Y = (v) => calm.y0 - v * unit, X = (v) => law.x0 + (law.x1 - law.x0) * (v + 0.34) / 2.83;
    t(rain.length === 188 && lands.length === 188 && lands.every((q, i) => near(q.x0, X(P.DOSE[i]), 0.05) && near(q.y0, Y(P.FALL[i]), 0.05) && near(rain[i].y0, calm.y0, 0.02) && near(rain[i].y1, q.y0, 0.02) && near(rain[i].x0, q.x0, 0.02)), `${where}: every country falls from the calm line as far as its births did, at its own dose`);
    const lit = Math.max(...lands.map((q) => q.core)) * 0.8, bright = lands.map((q, i) => [q.core > lit, i]).filter(([on]) => on).map(([, i]) => i);
    t(bright.length === 60 && bright[0] === pace && bright[59] === pace + 59, `${where}: sixty lights are chosen, ${bright.length} are lit`);
    t(near(dash.y0, Y(s.rest), 0.05) && near(gap.y0, dash.y0, 0.05) && near((gap.y0 - gap.y1) / unit, w.seems[pace], 2e-3) && near(gap.x0, X(s.dose), 0.05) && gap.tone === "amber" && near(Math.min(...ring.map((q) => q.y0)) + Math.max(...ring.map((q) => q.y0)), 2 * gap.y1, 0.6), `${where}: amber is the step from what is expected of all to what the chosen did`);
    const [line] = m.of("line");
    t(near((m.me.x0 - line.x0) / (line.x1 - line.x0), pace / 128, 1e-3) && m.tag("slow").text === "slowest falls" && m.tag("fast").text === "fastest falls" && m.tag("top").text === "DR Congo", `${where}: the light stands where the sixty begin`);
    t(lands.every((q) => q.y0 > box.y && q.y0 < line.y0 - 8), `${where}: no country falls out of the picture`);
  }
}

function judge(own, t) {
  memories(own, t);
  halves(own, t);
  storm(own, t);
  for (const [name, places] of [["memories", LAWS], ["halves", STOPS], ["storm", PACES.filter((i) => i % 8 === 0)]]) {
    held(t, own, name, places, 1e-5);
    apart(t, own, name, places);
    steady(t, own, name, places);
  }
  clear(t, own, "halves", STOPS, ["true", "ends", "half", "ever"], ["line", "miss"]);
  clear(t, own, "storm", [0, 40, 77, 128], ["rest"], ["others", "seems"]);
  speaks(t, own);
  kin(t, own);
  for (const line of rules(own)) t(false, line);
}

prove(FILM, judge, [
  ["a law that forgets nothing in the sum", "(law * FADE) ** k", "FADE ** k"],
  ["memories that are added", "(law * FADE) ** k", "((law + FADE) / 2) ** k"],
  ["a price without its second half", "sum += 2 * (1 - k / YEARS)", "sum += (1 - k / YEARS)"],
  ["pairs that do not thin out", "2 * (1 - k / YEARS) * kept", "2 * kept"],
  ["one tail of the normal law", "math.tail(Z95 / Math.sqrt(s.price)) * 2", "math.tail(Z95 / Math.sqrt(s.price))"],
  ["a price where its root belongs", "Z95 / Math.sqrt(s.price)", "Z95 / s.price"],
  ["a mountain higher than its numbers", "a = at(t, u, 0), b = at(t, u, h);", "a = at(t, u, 0), b = at(t, u, Math.sqrt(h));"],
  ["a count that forgets the years", "Math.round(s.missed * YEARS)", "Math.round(s.missed * 10)"],
  ["a mountain that leaves its room", "Math.min((box.w - 8) / (x1 - x0), (c.base - top) / (y1 - y0))", "(box.w - 8) / (x1 - x0)"],
  ["a harm that is denied", "s.missed < 0.05 ?", "s.missed < 0.6 ?"],
  ["a bias that forgets the memory", "(1 + rho) * A", "A"],
  ["a formula without its lower line", "(rows - 1 - 2 * rho * A / (1 - rho))", "(rows - 1)"],
  ["halves of the wrong length", "s.split = nickell(s.n / 2);", "s.split = nickell(s.n - 2);"],
  ["a line that ends too early", "s.ends = 2 * s.whole - s.split;", "s.ends = 1.5 * s.whole - 0.5 * s.split;"],
  ["studies without their averages", "sums[0] += ab - a * b / rows;", "sums[0] += ab;"],
  ["studies of another memory", "TRUTH * y[t - 1] + r.normal()", "0.7 * y[t - 1] + r.normal()"],
  ["studies of ten firms", "FIRMS = 100", "FIRMS = 10"],
  ["the second half taken twice", "inside(y, 0, rows / 2, all[i][1])", "inside(y, rows / 2, rows / 2, all[i][1])"],
  ["amber from the wrong height", "p.beam(x, Y(TRUTH), x, Y(v)", "p.beam(x, Y(0.6), x, Y(v)"],
  ["columns at the rows themselves", "X: (back) => mix(x1, x0, back * FEW / 2)", "X: (back) => mix(x1, x0, Math.sqrt(back * FEW / 2))"],
  ["a country with two digits exchanged", "FALLS = \"", "FALLS = \"1"],
  ["fifty chosen and called sixty", "CHOSEN = 60", "CHOSEN = 50"],
  ["the others with the chosen among them", "const rest = (fallAll - fall) / LAST;", "const rest = fallAll / LANDS;"],
  ["a programme that is praised", "s.seems < 0 ? \"cut\" : \"raise\"", "s.seems < 0 ? \"raise\" : \"cut\""],
  ["harm that is called none", "Math.abs(s.seems) < 0.06", "Math.abs(s.seems) < 0.2"],
  ["the wrong sixty lit", "clamp(Math.min(i - s.first + 1, s.first + CHOSEN - i), 0, 1); p.point", "clamp(Math.min(i - s.first + 9, s.first + CHOSEN - i), 0, 1); p.point"],
  ["a storm of another size", "STORM = math.mean(FALL)", "STORM = 1.3 * math.mean(FALL)"],
  ["a slider read off the wrong end", "V: (x) => LAST * (x - c.x0) / (c.x1 - c.x0)", "V: (x) => LAST * (c.x1 - x) / (c.x1 - c.x0)"],
  ["a name under the ring of the light", ".label(\"fast\", box.x + box.w, box.foot", ".label(\"fast\", box.x + box.w, box.foot - 20"],
], "two memories, two halves and one storm are those of numpy and statsmodels, and every light, line and word is measured in fourteen rooms");
