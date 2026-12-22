import assert from "node:assert/strict";
import * as BATTERY from "./lib/book-face.mjs";
import { loadBook } from "./lib/book-variant.mjs";

const FILES = ["flows-book-value.js", "flows-book-sim.js", "flows-book-risk.js", "flows-book-say.js", "flows-book-engine.js", "flows-book-picture.js"];
const REAL = await loadBook(FILES), ALL = ["words", "picture", "engine", "desk"];

let held = 0;
for (const name of ALL) {
  const L = await BATTERY[name](REAL);
  held += L.n;
  assert.deepEqual(L.bad.slice(0, 8), [], `${name}: ${L.bad.length} of ${L.n} fail`);
}

const S = "flows-book-say.js", P = "flows-book-picture.js", E = "flows-book-engine.js";
const PLANTS = [
  ["a loss said to be certain where it is one time in twenty", "words", S, [["if (loss > 0 && often > OFTEN)", "if (loss > 0 && often > 0)"]]],
  ["a loss that stops said to be rare", "words", S, [["if (loss > 0 && often > OFTEN)", "if (false)"]]],
  ["the smallest carrier named", "words", S, [["sort((a, b) => b.share - a.share)", "sort((a, b) => a.share - b.share)"]]],
  ["the model's reading said to be the market's", "words", S, [["said: \"Model-implied\"", "said: \"Market-implied\""]]],
  ["the far side of a chance", "words", S, [["const down = below <= above", "const down = below > above"]]],
  ["a small chance rounded away", "words", S, [["tiny = p > 0 && p < 0.0095", "tiny = false"]]],
  ["shares that add to ninety nine", "words", S, [["out[i]++;", ""]]],
  ["an offset hidden", "words", S, [["Number.isFinite(v) ? v * 100 : 0", "Number.isFinite(v) ? Math.max(0, v) * 100 : 0"]]],
  ["the far expiry said first", "words", S, [["map((l) => l.x))].sort()", "map((l) => l.x))].sort().reverse()"]]],
  ["a sentence too long to read", "words", S, [["part(\": down more than \"), sum(loss), part(` on ${on}, one time in twenty.`)", "part(\": down more than \"), sum(loss), part(` on ${on}, which happens on about one path in every twenty of the ones drawn here.`)"]]],
  ["a loss of nothing lit as a gain", "words", S, [["v < 0 ? \"up\" : undefined", "\"up\""]]],
  ["a short answer that keeps its strikes", "words", S, [["what: p.brief || p.what", "what: p.what"]]],
  ["a node drawn one session early", "picture", P, [["out.push({ at: n.at,", "out.push({ at: n.at - 1,"]]],
  ["a spread that grows with time and not its root", "picture", P, [["root = Math.sqrt;", "root = (v) => v;"]]],
  ["light below what can be lost", "picture", P, [["fold(row, rows, (hi - read(1)) * per, 1);", ""]]],
  ["a floor blurred to half its light", "picture", P, [["if (back >= 0 && back < n) row[back] += row[past];", ""]]],
  ["bands evened past their anchors", "picture", P, [["const end = to - start < 1.5 * each ? to : start + each;", "const end = to;"]]],
  ["bands not evened", "picture", P, [["y += even(i) * scale;", "y += q[i + 1] - q[i];"]]],
  ["an exposure set column by column", "picture", P, [["const per = exposureOf(frames, last, rows, hi - lo), sum", "let per = 1; const sum"], ["for (let k = 0; k < rows; k++) out[k * cols + c]", "per = 1.2 / Math.max(...sum) * many; for (let k = 0; k < rows; k++) out[k * cols + c]"]]],
  ["a hole where the light narrows", "picture", P, [["r = Math.floor(reach), more = reach - r;", "r = Math.round(reach), more = 0;"]]],
  ["the days before a floor burnt out", "picture", P, [["Math.min(end, Math.sqrt(end * usual))", "end"]]],
  ["a slice read from gain to loss", "picture", P, [["PICTURE.SOFT_FIRST)).reverse());", "PICTURE.SOFT_FIRST)));"]]],
  ["the worst tenth called a twentieth", "picture", P, [["k = Math.max(1, Math.round(BOOK_RISK.TAIL * s.length))", "k = Math.max(1, Math.round(2 * BOOK_RISK.TAIL * s.length))"]]],
  ["a chance that counts the amount itself", "picture", P, [["if (hit) return chanceOf(field.sorted[hit.node], y);", "if (hit) return chanceOf(field.sorted[hit.node], y + 40);"]]],
  ["labels that overlap", "picture", P, [["if (top(b) - (top(a) + gap * (a.items.length - 1)) >= gap - 1e-9)", "if (top(b) - (top(a) + gap * (a.items.length - 1)) >= gap / 2)"]]],
  ["words that touch", "picture", P, [["ends[lane].every(([p, q]) => b + gap <= p || a >= q + gap)", "true"]]],
  ["a chance on a day said to be until it", "words", S, [["${usd(amount, true)} on ${sayDay(day, asOf)}`, some:", "${usd(amount, true)} by ${sayDay(day, asOf)}`, some:"]]],
  ["an answer that reads until its day", "words", S, [["part(` on ${on}, one time in twenty.`)]);\n  else out", "part(` by ${on}, one time in twenty.`)]);\n  else out"]]],
  ["the ends of a range rounded to the nearest", "words", S, [["(up ? Math.ceil(v / s - 1e-9) : Math.floor(v / s + 1e-9)) * s", "Math.round(v / s) * s"]]],
  ["a range that leaves its own figure out", "picture", "flows-book-risk.js", [["own + quantile(v, p) - middle", "quantile(v, p)"]]],
  ["a range held to its figure on one side", "picture", "flows-book-risk.js", [["return [BOOK_RISK.RANGE.LOW, BOOK_RISK.RANGE.HIGH].map((p) => own + quantile(v, p) - middle);", "return [Math.min(own, quantile(v, 0.05)), Math.max(own, quantile(v, 0.95)), middle].slice(0, 2);"]]],
  ["two slices each drawn to its own height", "picture", P, [["return peak > 0 ? mass.map((row) => row.map((v) => v / peak)) : mass;", "return mass.map((row) => { const own = Math.max(...row); return row.map((v) => v / own); });"]]],
  ["the other reading that is the same one", "desk", E, [["(m === \"options\" ? \"history\" : \"options\")", "m"]]],
  ["a second reading where only one is stored", "desk", E, [["...(bothRead(own) ? [", "...(true ? ["]]],
  ["a level load laid on one position", "words", S, [["own.length > 2 && top.share < LEADS && top.share < LEADS_BY * own[1].share", "false"]]],
  ["a drawn figure to the dollar", "words", S, [["export const drawn = (v, plus = false) => { const m = stepOf(Math.abs(v), 3)", "export const drawn = (v, plus = false) => { const m = 1"]]],
  ["two drawn figures rounded into one", "words", S, [["apart < 1 ? Infinity : stepOf(apart, 2)", "Infinity"]]],
  ["a usual count that is the mean", "words", S, [["if (sum >= 1 - side) return [lo, k];", "if (sum >= 0.5) return [lo, k];"]]],
  ["a change of days called today's", "words", S, [["(!whole ? `since ${sayDay(prior, asOf)}` : ", "(false ? \"\" : "]]],
  ["a price before the open counted with the day before", "engine", E, [["const sessionOn = (ms) => { const d = etDayOf(ms); return isSession(d) ? d : sessionBefore(d); };", "const sessionOn = (ms) => clockAt(ms).day;"]]],
  ["the stored session's change under a later day's name", "engine", E, [["book.live.map((p) => book.names[p.name].rec.at).sort().pop() || book.clock.day", "book.clock.day"]]],
  ["a missing night unsaid", "engine", E, [["whole: prior === sessionBefore(on)", "whole: true"]]],
  ["a line given the change of a session it was not held in", "engine", E, [["later = since !== null && since > change.on", "later = false"]]],
  ["a line counted from a close before it was opened", "engine", E, [["fresh = !later && since !== null && (prior === null || since > prior)", "fresh = !later && since === change.on"]]],
  ["a last day unsaid until the open", "engine", E, [["if (l.x === day) {", "if (l.x === day && book.clock.left > 0) {"]]],
  ["days left counted from the last session", "engine", E, [["calendarDays(etDayOf(book.clock.ms), end)", "calendarDays(book.clock.day, end)"]]],
  ["the close before valued at tonight's volatility", "engine", E, [["rec.u > 0 && day === sessionBefore(rec.at)", "false"]]],
  ["two volatilities a calendar day set against each other as they stand", "engine", E, [["bounded(Math.log(rec.u) + 0.5 * Math.log(monthOf(model, 0) / monthOf(model, timeOf(model, closeUtcMs(day)))))", "bounded(Math.log(rec.u))"]]],
  ["tonight's step back taken from the last close too", "engine", E, [["rec.u > 0 && day === sessionBefore(rec.at)", "rec.u > 0"]]],
  ["a stored session's change that runs on after it", "engine", E, [["until = Math.min(book.clock.ms, closeUtcMs(change.on))", "until = book.clock.ms"]]],
  ["a report under the day the price answers it", "words", S, [["put(e.kind === \"report\" ? e.said : e.day,", "put(e.day,"]]],
  ["a stated report called a guess with its neighbour", "words", S, [["e.t, e.sure, isGuess(e));", "e.t, e.sure, false);"]]],
  ["an offset called a share below zero", "words", S, [["(v < -0.0005 ? `${share(-v)} offsets` : share(Math.max(0, v)))", "share(v)"]]],
  ["a range left on the other side", "words", S, [["(down ? range : [1 - range[1], 1 - range[0]])", "range"]]],
  ["a model value to the dollar", "words", S, [["(Math.abs(v) >= 10 ? 10 ** (Math.floor(Math.log10(Math.abs(v))) - 1) : 1)", "1"]]],
  ["option prices said to know how names move together", "words", S, [["MEASURE_WORDS[measure].many && names > 1", "false"]]],
  ["the draw's own error said to be the past's", "picture", P, [["return hit ? chanceRange(range, hit.node, y, chanceOf(field.sorted[hit.node], y).below) : null;", "const b = hit && chanceOf(field.sorted[hit.node], y).below; return hit ? [b - 0.003, b + 0.003] : null;"]]],
  ["some close until then read on the day itself", "picture", P, [["shareBelow(reach[hit.node].low, y)", "shareBelow(reach[hit.node].high, y) * 0 + 0.0951"]]],
  ["a past as long as it is stored", "picture", P, [["Math.max(PICTURE.PAST_LEAST, Math.round(last / PICTURE.PAST_EACH))", "have"]]],
  ["the last close marked at today's volatility", "engine", E, [["asWas = { ...a.model, lift: liftAt(a, prior) }", "asWas = a.model"]]],
  ["an unconfirmed date as if it were set", "words", S, [["isGuess(e) ? \", est.\" : \"\"", "false ? \", est.\" : \"\""]]],
  ["a small change under a rough unit said to be nothing", "words", S, [["r === 0 && v !== 0 && unit > 1", "false"]]],
  ["a report named by the day after it", "engine", E, [["kind: \"report\", t, day: ev.d, when", "kind: \"report\", t, day: ev.r, when"]]],
  ["a call bought said to be assigned", "engine", E, [["if (!short || !(pays > 0)) return;", "if (!(pays > 0)) return;"]]],
  ["an ex-date after the expiry", "engine", E, [["exerciseBefore(rec.dv, l.x, day)", "exerciseBefore(rec.dv, \"2028-01-21\", day)"]]],
  ["a deep put unsaid", "engine", E, [["if (l.y === \"P\" && onFloor(", "if (false && onFloor("]]],
  ["a last day unsaid", "engine", E, [["if (l.x === day) {", "if (false) {"]]],
  ["today charged with the night before a line was opened", "engine", E, [["const before = later ? null : fresh ? cost :", "const before = later ? null : false ? cost :"]]],
  ["an older card under the newest date", "engine", E, [["old: a.rec.s < book.pack.session", "old: false"]]],
  ["a model value with no word", "engine", E, [["l.marks.some((m) => ROUGH_MARKS.includes(m))", "false"]]],
  ["a trial that takes the book's place", "desk", E, [["if (!tried) { book = own; trial++; }", "book = own;"]]],
  ["a trial on paths of its own", "desk", "flows-book-sim.js", [["streamOf(book.seed, \"dates\")", "streamOf(book.seed, \"dates\", book.live.length)"]]],
  ["paths of a session that has closed", "desk", E, [["turned: !!was && turned(was, book.clock)", "turned: false"]]],
  ["profit of a book without its prices", "engine", E, [["const priced = rows.filter((r) => r.profit !== null)", "const priced = rows"]]],
  ["today counted from the wrong close", "engine", E, [["prior = before[before.length - 1] || null;", "prior = before[before.length - 2] || null;"]]],
  ["an expected ex-dividend taken as certain", "engine", E, [["rec.dv.d > day && rec.dv.k === \"declared\"", "rec.dv.d > day"]]],
  ["the last date called the next one", "engine", E, [["(a.day < b.day ? -1 : a.day > b.day ? 1 : 0))[0]", "(a.day < b.day ? 1 : a.day > b.day ? -1 : 0))[0]"]]],
  ["a leg listed twice as two expiries", "engine", E, [["if (had) { if (!had.of.includes(p.i)) had.of.push(p.i); } else", ""]]],
  ["the loss line counted a dollar short", "engine", E, [["Math.max(0.5, Math.abs(t.var) * 0.002) - t.var", "-t.var - 1e6"]]],
  ["the horizon one session long", "engine", E, [["horizon: H,\n", "horizon: H - 1,\n"]]],
  ["a run that was overtaken goes on", "desk", E, [["current = () => mine === (tried ? trial : turn)", "current = () => true"]]],
  ["a price that starts the paths again", "desk", E, [["          book = open(m);\n", "          run(m);\n"]]],
  ["a fault kept quiet", "desk", E, [["say(\"fault\", m.id, { why:", "void ({ why:"]]],
  ["what nothing limits said to be nothing", "words", S, [["(v === null ? NO_LIMIT :", "(v === null ? \"Nothing\" :"]]],
  ["the most to lose where the most to make stands", "words", S, [["lose: mostOf(least, -1), make: mostOf(most, 1)", "lose: mostOf(most, -1), make: mostOf(least, 1)"]]],
  ["a range that ends on a sentence too long to read", "words", S, [["The next can be worse.", "What comes next can be worse than anything these names have shown in all the days stored here."]]],
  ["a book said to be limited with a line it cannot value", "engine", E, [["ends: book.idle.length ? null : bookEnds(ends)", "ends: bookEnds(ends)"]]],
  ["a line given the ends of the book", "engine", E, [["ends: positionEnds(own)", "ends: bookEnds(ends)"]]],
  ["the reader's driver forgotten", "desk", E, [["view = { driver: m.driver, shock: m.shock }; say(\"grid\"", "say(\"grid\""]]],
];
const only = process.env.BOOK_PLANT ? new RegExp(process.env.BOOK_PLANT) : null;
let caught = 0;
for (const [name, battery, file, edits] of PLANTS) {
  if (only && !only.test(name)) continue;
  let bad = null;
  try { bad = (await BATTERY[battery](await loadBook(FILES, { [file]: edits }))).bad; } catch (error) { if (/found|transform|matched|occurs|reach/i.test(error.message)) throw error; bad = [String(error)]; }
  assert.ok(bad.length > 0, `${name}: no check failed`);
  caught++;
}
console.log(`flows-book-face: ok (${held} assertions, ${caught} planted builds caught)`);
