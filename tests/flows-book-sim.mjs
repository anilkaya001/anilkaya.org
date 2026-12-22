import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as BATTERY from "./lib/book-battery.mjs";
import { loadBook } from "./lib/book-variant.mjs";

const FX = JSON.parse(readFileSync(new URL("./fixtures-book.json", import.meta.url), "utf8"));
const FILES = ["flows-book-value.js", "flows-book-sim.js", "flows-book-risk.js"];
const REAL = await loadBook(FILES), ALL = ["kernels", "filters", "closedForms", "measures", "tails", "shocks", "splits", "sheets", "lastDay", "today", "together", "ranges", "records", "longRun", "coverage"];
const run = (M, name) => BATTERY[name](M, name === "tails" ? FX : undefined);

let held = 0, said = null;
for (const name of ALL) {
  const L = run(REAL, name);
  held += L.n;
  if (L.said) said = L.said;
  assert.deepEqual(L.bad.slice(0, 8), [], `${name}: ${L.bad.length} of ${L.n} fail`);
}

const S = "flows-book-sim.js", R = "flows-book-risk.js", V = "flows-book-value.js";
const PLANTS = [
  ["dates drawn apart for each name", "coverage", S, [["fillDates(fit.z, marketZ, rho, fnv1a32(t));", "fillDates(fit.z, marketZ, rho, fnv1a32(t)).map((_, q, all) => all[(q + 57 * i) % all.length]);"]]],
  ["dates drawn apart for each name, two names", "closedForms", S, [["fillDates(fit.z, marketZ, rho, fnv1a32(t));", "fillDates(fit.z, marketZ, rho, fnv1a32(t)).map((_, q, all) => all[(q + 57 * i) % all.length]);"]]],
  ["a draw that is not filtered", "coverage", S, [["start = law ? law.next : fit.next,", "start = fit.long,"], ["z[i] = (r[i] - mean) / Math.sqrt(s2);", "z[i] = (r[i] - mean) / Math.sqrt(long);"]]],
  ["a weekend that weighs one night", "closedForms", S, [["weights = ends.map((v, j) => (v - (j ? ends[j - 1] : time.at(clock.ms))) / MEAN_SESSION)", "weights = ends.map((v, j) => (j || !open ? 1 : clock.left))"]]],
  ["past returns read without their weekends", "filters", S, [["const own = [], r = weights ? raw.map((v, i) => v / Math.sqrt(weights[i])) : raw;", "const own = [], r = raw;"]]],
  ["the report left out", "coverage", S, [["const report = reportOf(model, days, fit.long, clock.ms);", "const report = null;"]]],
  ["the report always up", "shocks", S, [["jump[p] = lean < 0 ? -by : by;", "jump[p] = by;"]]],
  ["the report as large as it used to be", "shocks", S, [["want = ev.j || Math.sqrt", "want = rms || Math.sqrt"]]],
  ["same-day reports each on their own", "shocks", S, [["const lean = a.tie * normals", "const lean = 0 * normals"], ["rest = Math.sqrt(1 - a.tie * a.tie)", "rest = 1"]]],
  ["a price that drifts", "closedForms", S, [["const lift = Math.exp(drift[i][j]) * m / expInto(eS, lx, m, 1)", "const lift = (expInto(eS, lx, m, 1), 1)"]]],
  ["the skew counted twice", "shocks", S, [["u = keep * v[p] + k - psi * r[p];", "u = keep * v[p] + k;"]]],
  ["a volatility without bounds", "shocks", S, [["v[p] = u < lo ? lo : u > hi ? hi : u;", "v[p] = u;"]]],
  ["a volatility that creeps up", "shocks", S, [["ev[p] *= even; back[p] = 1 / ev[p];", "back[p] = 1 / ev[p];"]]],
  ["volatility risk of its own for every name", "shocks", S, [["TOGETHER: 0.35", "TOGETHER: 0"]]],
  ["one volatility for every name", "shocks", S, [["TOGETHER: 0.35", "TOGETHER: 1"]]],
  ["single days instead of runs", "closedForms", S, [["CHUNK: 2000, BLOCK: 5", "CHUNK: 2000, BLOCK: 1"]]],
  ["the first two thousand paths again and again", "closedForms", S, [["  function step() {\n    if (done >= size) return false;", "  function step() {\n    if (done >= size) return false;\n    Object.assign(past, streamOf(book.seed, \"dates\"));"]]],
  ["the smile left out of the options' law", "measures", S, [["normCdf(-d) + normPdf(d) * slope / (2 * root)", "normCdf(-d)"]]],
  ["the options' law never used", "measures", S, [["implied = fair ? law(i, j) : null;", "implied = null;"]]],
  ["options valued on the life that remains, under option prices", "measures", S, [["read = fair ? varianceBetween : varianceLeft;", "read = varianceLeft;"]]],
  ["a gain left to the seller before expiry", "measures", S, [["(k.goal * m - plain) / over", "1"]]],
  ["a put that pays like a call", "kernels", S, [["v = D * (put ? c - em + 1 : c)", "v = D * c"]]],
  ["a path on which a put is worth less than exercising it", "kernels", S, [["else out[p] += w * (v > pays ? v : pays);", "else out[p] += w * v;"]]],
  ["a missing day drawn from nowhere", "filters", S, [["out[i] = rho * market[i] + keep *", "out[i] = keep *"]]],
  ["a report day in the recursion", "filters", S, [["hid = !seen || masked[i] === 1", "hid = !seen"]]],
  ["a past report drawn on an ordinary day", "closedForms", S, [["if (at > 0) masked[at - 1] = 1;", "if (at > 1e9) masked[at - 1] = 1;"]]],
  ["the cash of an expired leg lost", "closedForms", S, [["if (settled[k]) for (let p = 0; p < m; p++) tmp[p] += settled[k][p];", ""]]],
  ["an option on its last day paid nothing", "lastDay", S, [["days = [...(open ? [clock.day] : []), ...daysAhead(clock.day, sessions)]", "days = daysAhead(clock.day, sessions)"], ["next = open ? 1 : 0", "next = 0"]]],
  ["the sold leg of a calendar forgotten", "lastDay", S, [["kind: book.days[j] === l.x ? 1 : 2, w,", "kind: j > 0 && book.days[j] === l.x ? 1 : 2, w,"]]],
  ["an expired option worth nothing", "sheets", S, [["return close > 0 ? close : leg.x > m.rec.at ? m.S0 : null;", "return 0;"]]],
  ["profit counted from today's value", "measures", S, [["return c === null || !p.whole ? book.value0[k] : c;", "return book.value0[k];"]]],
  ["today's move never heard of", "today", S, [["const move = prices[t] > 0 && then > 0 && !jumped ? Math.log(S0 / rec.px) - model.carry(then) : null;", "const move = null;"]]],
  ["today's move forgotten overnight", "today", S, [["(day * day + blind) / whole;", "(by * by + blind) / whole;"]]],
  ["today's move that never lifts the surface", "today", S, [["if (dyn && move !== null) model.lift =", "if (false) model.lift ="]]],
  ["a name's draws that hang on its place in the list", "together", S, [["streamOf(book.seed, \"name\", a.t)", "streamOf(book.seed, \"name\", book.names.indexOf(a) + book.names.length)"]]],
  ["one day in ten called one in twenty", "tails", R, [["TAIL: 0.05", "TAIL: 0.1"]]],
  ["the split of another day", "tails", S, [["if (parts && node === H) {", "if (parts && node === 0) {"]]],
  ["the sector counted once", "splits", R, [["together += 2 * covariance", "together += covariance"]]],
  ["the drivers split by the beta of ordinary days", "splits", S, [["correlation(a.z, m.z).r * a.sd / m.sd);", "correlation(a.z, m.z).r * Math.sqrt(a.long / m.long));"]]],
  ["beta left out of the drivers", "splits", S, [["lay((p) => a.b * mk.one[p]);", "lay((p) => mk.one[p]);"]]],
  ["a report counted as the name's own day", "splits", S, [["split.report[off + p] += tmp[p] - was[p];", "split.own[i][off + p] += tmp[p] - was[p];"]]],
  ["gamma as the market weighted by beta once", "sheets", R, [["bendMarket: gamma * S * S * 0.01 * a.b * a.b", "bendMarket: gamma * S * S * 0.01 * a.b"]]],
  ["a weekend of one day", "splits", R, [["const day = daysAhead(book.clock.day, 1)[0], ms = closeUtcMs(day);", "const day = daysAhead(book.clock.day, 1)[0], ms = book.clock.ms + 86400000;"]]],
  ["the market's move given to every name", "sheets", R, [["slopeOn(a, from) * move", "move"]]],
  ["the past at today's price", "sheets", R, [["priceAt(legAt(a.model, l, t), l, c));", "priceAt(legAt(a.model, l, t), l, a.S0));"]]],
  ["the past at today's tenor", "sheets", R, [["c = a.rec.c[at.get(d)], t = timeOf(a.model, closeUtcMs(d));", "c = a.rec.c[at.get(d)], t = timeOf(a.model, book.clock.ms);"]]],
  ["a range that is the draw's own", "ranges", R, [["tables.push(one(resampled(book.rows, rng)))", "tables.push(one(Int32Array.from({ length: book.rows }, (_, i) => (i + tables.length) % book.rows)))"]]],
  ["single days drawn for the range", "ranges", R, [["PATHS: 2000, BLOCK: 10", "PATHS: 2000, BLOCK: 1"]]],
  ["on some close before read as on the last", "ranges", R, [["if (v < low[p]) low[p] = v;", "low[p] = v;"]]],
  ["a record that looks ahead", "records", R, [["const cut = quantile(line.slice(0, d).sort(), BOOK_RISK.TAIL)", "const cut = quantile(line.slice(0, d).sort(), BOOK_RISK.TAIL * 2)"]]],
  ["a record on the wrong day's move", "records", R, [["n.gain(n.a.raw[d])", "n.gain(n.a.raw[Math.max(0, d - 1)])"]]],
  ["one report however long the leg lives", "longRun", R, [["j += BOOK_RISK.REPORT_EVERY", "j += 1e9"]]],
  ["a leg past three years drawn all the same", "longRun", R, [["if (n > BOOK_SIM.FAR_SESSIONS) { out.set(k, { far: true }); return; }", ""]]],
];
const missed = [];
for (const [name, battery, file, edits] of PLANTS) if (!run(await loadBook(FILES, { [file]: edits }), battery).bad.length) missed.push(`${battery}: ${name}`);
assert.deepEqual(missed, [], "every planted wrong build is caught");
console.log(`flows-book-sim: ok (${held} assertions, ${PLANTS.length} planted builds caught; over 400 worlds the 5, 25, 50, 75 and 95% lines held ${said.hits.map((h) => (h / 4).toFixed(1)).join(", ")}% of outcomes, the shortfall averaged ${said.shortfall.toFixed(2)} and ${said.withReport.toFixed(2)} with a report)`);
