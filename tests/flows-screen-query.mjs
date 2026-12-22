import assert from "node:assert/strict";
import { loadScreen } from "./lib/screen-variant.mjs";
import { UNDERSTOOD, SORTED, REFUSED, STRICT, EXCLUDE, PLAIN, TICKERS, gt, lt, ge, le, span, top, sec, not, near } from "./lib/screen-phrases.mjs";
import { lintText } from "./lib/copy-lint.mjs";
import { drawer, SECTOR_NAMES, universeOf, extrasOf } from "./lib/screen-world.mjs";
import * as Q from "../shared/flows-screen-query.js";
import { lex } from "../shared/flows-screen-lex.js";
import { MEASURES, SECTORS, measureOf } from "../shared/flows-screen-measures.js";
import { NAMED_SCREENS } from "../shared/flows-screen-named.js";
import { openScreen, runScreen, joinUniverse } from "../shared/flows-screen.js";
import { HORIZON_SESSIONS } from "../shared/flows-horizon.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const J = JSON.stringify;

function drawFilter(d, k) {
  const m = measureOf(k), dp = m.kind === "cap" ? 0 : m.dp, unit = { cap: 1e8, cash: 1e4, count: 100 }[m.kind] || 1;
  const v = () => Number((Math.round((m.signed ? d.u() * 200 - 100 : d.u() * 100) * 10 ** dp) / 10 ** dp).toFixed(dp)) * unit + 0;
  const r = d.u();
  if (r < 0.2) return { kind: "top", k, side: d.chance(0.5) ? "top" : "bottom", ...(d.chance(0.6) ? { p: 1 + d.int(100) } : { n: 1 + d.int(300) }) };
  let lo = d.chance(0.6) ? v() : null, hi = lo === null || d.chance(0.4) ? v() : null;
  if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
  if (lo !== null && lo === hi) return span(k, lo, hi);
  return span(k, lo, hi, lo !== null && d.chance(0.5), hi !== null && d.chance(0.5));
}

function drawQuery(d) {
  const keys = MEASURES.map((m) => m.k), out = [], used = new Set(), count = 1 + d.int(5);
  while (out.length < count) {
    const r = d.u();
    if (r < 0.78) { const k = d.pick(keys); if (used.has(k)) continue; used.add(k); out.push(drawFilter(d, k)); continue; }
    const id = r < 0.92 ? "sector" : "near";
    if (used.has(id)) continue;
    used.add(id);
    if (id === "near") { out.push(near(d.pick([...TICKERS]))); continue; }
    const names = SECTOR_NAMES.filter(() => d.chance(0.3));
    out.push(d.chance(0.6) ? sec(...(names.length ? names : ["Energy"])) : not(...(names.length ? names : ["Energy"])));
  }
  return out;
}

function battery(P) {
  const bad = [], must = (c, m) => { if (!c) bad.push(m); };
  const read = (text) => P.parseQuery(text, { tickers: TICKERS });
  for (const [text, want] of UNDERSTOOD) {
    const got = read(text);
    must(J(got.filters) === J(want) && got.left.length === 0, `${J(text)} was read as ${P.printQuery(got.filters)} and left ${J(got.left.map((l) => l.text))}`);
    const kept = P.parseQuery(text, { tickers: TICKERS, strict: true });
    must(J(kept.filters) === J(want) && kept.left.length === 0, `${J(text)} once entered reads ${P.printQuery(kept.filters)}`);
  }
  for (const [text, want, word, say] of STRICT) {
    const got = P.parseQuery(text, { tickers: TICKERS, strict: true }), lost = got.left[0];
    must(J(got.filters) === J(want), `${J(text)} once entered keeps ${P.printQuery(got.filters)}`);
    must(Boolean(lost) && lost.word === word && lost.text.includes(word) && text.slice(lost.at, lost.end) === lost.text, `${J(text)} names ${J(lost && lost.word)}`);
    must(!say || say.test((lost && lost.say) || ""), `${J(text)} once entered says ${J(lost && lost.say)}`);
  }
  for (const t of TICKERS) for (const strict of [true, false]) {
    const got = P.parseQuery(P.printQuery([near(t), top("ivp", 10)]), { tickers: TICKERS, strict });
    must(J(got.filters) === J([near(t), top("ivp", 10)]) && !got.left.length, `moves with ${t} is not read back`);
  }
  for (const word of EXCLUDE) for (const strict of [true, false]) {
    const of = (text) => P.parseQuery(text, { tickers: TICKERS, strict });
    must(J(of(`${word} tech`).filters) === J([not("Technology")]), `${J(word + " tech")} reads ${P.printQuery(of(`${word} tech`).filters)}`);
    for (const plain of PLAIN) {
      const own = of(plain).filters.map(J), got = of(`${word} ${plain}`);
      must(own.length === 1 && !got.filters.some((f) => own.includes(J(f))), `${J(`${word} ${plain}`)} is answered with the names it leaves out`);
      must(got.filters.length === 0 || /report/.test(plain), `${J(`${word} ${plain}`)} keeps ${P.printQuery(got.filters)}`);
    }
  }
  for (const [text, want, sort] of SORTED) {
    const got = read(text);
    must(J(got.filters) === J(want) && J(got.sort) === J(sort) && !got.left.length, `${J(text)} sorts by ${J(got.sort)}`);
  }
  for (const [text, want, left, say] of REFUSED) {
    const got = read(text), why = got.left[0] ? got.left[0].say : undefined;
    must(J(got.filters) === J(want), `${J(text)} kept ${P.printQuery(got.filters)}`);
    must(got.left.length > 0 && (!left || J(got.left.map((l) => l.text)) === J(left)), `${J(text)} names ${J(got.left.map((l) => l.text))} as not understood`);
    must(!say || say.test(why || ""), `${J(text)} says ${J(why)}`);
    must(say !== null || !left || why === null, `${J(text)} has no reason to give, and gives ${J(why)}`);
    must(got.left.every((l) => text.slice(l.at, l.end) === l.text), `${J(text)} points at the words it names`);
  }
  for (const m of MEASURES) {
    const size = m.kind === "cap" || m.kind === "cash" ? "2b" : "2", got = read(`${m.head} over ${size}`), sorted = read(`sort by ${m.head}`);
    if (P.TWO_MEANINGS.includes(m.head)) { must(!got.filters.length && Boolean(got.left[0] && got.left[0].say), `the heading ${m.head} means two things, and the box does not say what to write`); continue; }
    must(got.filters.length === 1 && got.filters[0].k === m.k && !got.left.length, `the heading ${m.head} over a column is read as ${P.printQuery(got.filters) || J(got.left.map((l) => l.say))}`);
    must(J(sorted.sort) === J([{ k: m.k, d: m.first }]), `sort by ${m.head} sorts by ${J(sorted.sort)}`);
  }
  const d = drawer(20261221);
  for (let q = 0; q < 1500; q++) {
    const filters = drawQuery(d), text = P.printQuery(filters), got = read(d.chance(0.5) ? text : d.chance(0.5) ? text.toLowerCase() : text.toUpperCase());
    if (J(got.filters) !== J(filters) || got.left.length) { bad.push(`printed ${J(text)} from ${J(filters)} reads back as ${J(got.filters)} ${J(got.left)}`); break; }
  }
  const words = [...new Set([...UNDERSTOOD, ...REFUSED].flatMap(([t]) => t.split(/\s+/)))];
  for (let q = 0; q < 2500; q++) {
    const text = Array.from({ length: 1 + d.int(9) }, () => d.pick(words)).join(d.chance(0.9) ? " " : ", "), got = read(text), again = read(P.printQuery(got.filters));
    if (J(again.filters) !== J(got.filters) || again.left.length) { bad.push(`${J(text)} prints ${J(P.printQuery(got.filters))}, which reads back otherwise`); break; }
    if (!got.left.every((l) => l.text && text.slice(l.at, l.end) === l.text)) { bad.push(`${J(text)} points at other words`); break; }
    if (new Set(got.filters.map(P.filterId)).size !== got.filters.length) { bad.push(`${J(text)} filters one measure twice`); break; }
  }
  const M = P.mergeFilters;
  must(J(M([lt("ivp", 20)], [gt("ivp", 5)])) === J([span("ivp", 5, 20, true, true)]), "a new lower limit keeps the upper one");
  must(J(M([span("ivp", 5, 20)], [lt("ivp", 30)])) === J([span("ivp", 5, 30, false, true)]), "a new upper limit replaces the old one");
  must(J(M([lt("ivp", 20)], [gt("ivp", 50)])) === J([gt("ivp", 50)]), "a limit that leaves nothing replaces the filter");
  must(J(M([lt("ivp", 20), sec("Energy")], [top("ivp", 10)])) === J([top("ivp", 10), sec("Energy")]), "a rank replaces a range in its place");
  must(J(M([top("ivp", 10)], [ge("ivp", 40)])) === J([ge("ivp", 40)]), "a range replaces a rank");
  must(J(M([sec("Energy")], [sec("Technology")])) === J([sec("Technology")]) && J(M([le("ed", 5)], [near("SYA101")])) === J([le("ed", 5), near("SYA101")]), "a sector list replaces the sector list, another kind is added");
  const s = (t) => P.suggest(t).map((x) => x.text);
  must(s("iv r")[0] === "IV rank" && s("short")[0] === "Short interest" && s("ene")[0] === "Energy" && s("vrp")[0] === "IV less realised" && s("").length === 0 && s("zzz").length === 0, "suggestions start with what was typed: " + J([s("iv r"), s("short"), s("ene"), s("vrp")]));
  must(new Set(s("iv")).size === s("iv").length && s("iv").length <= 7, "a measure is suggested once");
  must(J(P.tailOf("iv percentile under 20, sho")) === J({ at: 24, text: "sho" }) && P.tailOf("iv percentile under 20").text === "" && P.tailOf("").text === "", "the unfinished end of the text");
  must((read("iv percentile under").left[0] || {}).open === true && (read("banana, tech").left[0] || {}).open === false, "an unfinished clause is told from a wrong one");
  must(read("iv percentile under 20").notes.length === 0 && read("iv rank under 20").notes.length === 0 && /5 sessions/.test(read("report within a week").notes[0] || ""), "a word that is read as another says so");
  must(!/percentile/i.test(P.printQuery(read("iv rank under 20").filters)), "the rank is never read as the percentile");
  return bad;
}

ok(UNDERSTOOD.length + SORTED.length + REFUSED.length >= 120, "the table holds at least 120 phrases");
eq(battery(Q), [], "the grammar reads every phrase as the table says");

{
  const seen = new Map();
  for (const m of MEASURES) for (const w of [m.label, ...m.words]) {
    const key = lex(w).map((t) => t.s).join(" ");
    ok(!seen.has(key) || seen.get(key) === m.k, `"${w}" names ${seen.get(key)} and ${m.k}`);
    seen.set(key, m.k);
  }
  for (const m of MEASURES) for (const w of [m.label, ...m.words]) {
    const v = m.kind === "cap" || m.kind === "cash" ? "2b" : "2", got = Q.parseQuery(`${w} over ${v}`);
    ok(got.left.length === 0 && got.filters.length === 1 && got.filters[0].k === m.k, `"${w} over ${v}" reads as ${J(got.filters)} ${J(got.left)}`);
  }
  for (const [name, , words] of SECTORS) for (const w of words) eq(Q.parseQuery(w).filters, [sec(name)], w);
  ok(SECTORS.every((s) => SECTOR_NAMES.includes(s[0])) && SECTORS.length === 11, "eleven sectors, named as the universe names them");
}

{
  const lines = [...MEASURES.flatMap((m) => [m.def, m.note]), ...STRICT.flatMap(([t]) => Q.parseQuery(t, { tickers: TICKERS, strict: true }).left.map((l) => l.say)), ...NAMED_SCREENS.map((s) => s.why)].filter(Boolean);
  for (const [text] of [...REFUSED, ...UNDERSTOOD]) { const got = Q.parseQuery(text, { tickers: TICKERS }); lines.push(...got.notes, ...got.left.map((l) => l.say).filter(Boolean)); }
  for (const line of new Set(lines)) eq(lintText(line).filter((x) => x.rule !== "tickers" && x.rule !== "stance"), [], line);
  const u = universeOf(7, 500), S = openScreen(joinUniverse(u, extrasOf(7, u)));
  for (const s of NAMED_SCREENS) {
    const got = Q.parseQuery(s.q);
    ok(got.filters.length > 0 && got.left.length === 0 && got.notes.length === 0, s.name + " reads whole");
    eq(Q.parseQuery(Q.printQuery(got.filters)).filters, got.filters, s.name + " prints back");
    ok(runScreen(S, got.filters).applied.every(Boolean), s.name + " applies to the universe");
    ok(/^[a-zA-Z0-9]+:-?1$/.test(s.sort) && measureOf(s.sort.split(":")[0]), s.name + " sorts by a measure");
  }
  eq(NAMED_SCREENS.length, 8, "eight named screens");
  ok(NAMED_SCREENS.filter((s) => /no report/.test(s.q)).length === 4 && NAMED_SCREENS.every((s) => !/no report/.test(s.q) || s.q.includes(`no report in ${HORIZON_SESSIONS}`)), "no report ahead uses the site's horizon");
}

const MEMBERS = (() => {
  const raw = (w, k, i) => { const list = w.cols[k], v = list ? list[i] : null; return v === null ? null : v / w.units[k][1]; };
  const clear = (w, i) => (w.cols.ed[i] === null ? w.cols.rd[i] !== null && w.cols.rd[i] <= 40 : w.cols.ed[i] > 21);
  const move = (w, i) => { const c = raw(w, "chg", i), day = raw(w, "sig", i); return c === null || !day ? null : Math.abs(Math.log(1 + c) / day); };
  const calm = (w, i) => { const rv = raw(w, "rv20", i), day = raw(w, "sig", i); return rv !== null && day > 0 && rv / (day * Math.sqrt(252)) < 1.005; };
  const under = (v, x) => v !== null && v < x, over = (v, x) => v !== null && v > x;
  const tenth = (w, k, i) => { const all = w.cols[k].filter((v) => v !== null), v = w.cols[k][i]; return v !== null && all.filter((x) => x > v).length < Math.ceil(all.length / 10); };
  return {
    cheap: (w, i) => under(raw(w, "ivp", i), 10) && clear(w, i),
    tight: (w, i) => under(raw(w, "ivp", i), 10) && under(raw(w, "spr", i), 0.1005) && clear(w, i),
    rich: (w, i) => tenth(w, "vrp", i) && calm(w, i) && clear(w, i),
    short: (w, i) => under(raw(w, "gexAdv", i), -0.005) && over(move(w, i), 1.495),
    bullish: (w, i) => over(raw(w, "tilt", i), 0.249) && over(raw(w, "secDiv", i), 0.249),
    event: (w, i) => w.cols.ed[i] !== null && w.cols.ed[i] <= 5 && under(raw(w, "ivp", i), 50),
    insiders: (w, i) => w.cols.ins3m[i] !== null && raw(w, "ins3m", i) * raw(w, "mcap", i) > 0.99e6,
    quiet: (w, i) => under(move(w, i), 1.005) && calm(w, i) && over(raw(w, "dIv1w", i), 0.0195) && clear(w, i),
  };
})();
function strangers(screens) {
  const bad = [];
  for (const seed of [3, 7, 11]) {
    const u = universeOf(seed, 500), w = joinUniverse(u, extrasOf(seed, u)), S = openScreen(w);
    for (const s of screens) {
      const run = runScreen(S, Q.parseQuery(s.q).filters), odd = [...run.rows.subarray(0, run.n)].filter((i) => !MEMBERS[s.id](w, i));
      if (odd.length) bad.push(`${s.name}: ${odd.length} of ${run.n} do not belong`);
      if (seed === 7 && !run.n) bad.push(`${s.name}: no name to judge it by`);
    }
  }
  return bad;
}
eq(strangers(NAMED_SCREENS), [], "every name of a named screen is what its title and its sentence say, from the stored cells");
for (const [name, id, q] of [["Short gamma lets an empty book in", "short", "dealers short gamma, moved more than 1.5 typical days"], ["Short gamma asks for long gamma", "short", "dealers long gamma, moved more than 1.5 typical days"], ["Cheap to its year asks for the dear end", "cheap", "iv percentile over 90, no report in 21"], ["Cheap lets reports in", "cheap", "iv percentile under 10"],
  ["Tight takes any spread", "tight", "iv percentile under 10, no report in 21"], ["Rich lets reports in", "rich", "top 10% iv less realised, realised vs typical under 1"], ["Bullish leans the other way", "bullish", "bearish tilt over 25%, tilt vs sector over 25 pts"],
  ["Insiders buying has no floor", "insiders", "insiders buying"], ["Quiet lets reports in", "quiet", "moved less than 1 typical day, realised vs typical under 1, 1-week iv change over 2 pts"], ["A report near is a report passed", "event", "reported within 5 sessions, iv percentile under 50"]])
  ok(strangers(NAMED_SCREENS.map((s) => (s.id === id ? { ...s, q } : s))).length > 0, "PLANTED WRONG BUILD caught: " + name);

const PLANTS = [
  ["over lets the figure in", { "flows-screen-query.js": [["op === \"gt\" ? [v, null, true, false]", "op === \"gt\" ? [v, null, false, false]"]] }],
  ["at most is read as under", { "flows-screen-query.js": [["op === \"le\" ? [null, v, false, false]", "op === \"le\" ? [null, v, false, true]"]] }],
  ["down keeps the sign", { "flows-screen-query.js": [["range(k, null, less(v), false, op === \"gt\")", "range(k, null, v, false, op === \"gt\")"]] }],
  ["a size is scaled with the noise of a float", { "flows-screen-query.js": [["times(n.v, u ? u.value.mul : 1)", "n.v * (u ? u.value.mul : 1)"]] }],
  ["or is read as and", { "flows-screen-query.js": [["if (or >= 0 && any) {", "if (or >= 0 && any && false) {"]] }],
  ["a bare size is taken as dollars", { "flows-screen-query.js": [["Math.abs(n.v) < 1e6 && n.v !== 0", "false"]] }],
  ["a wrong unit is ignored", { "flows-screen-query.js": [["other = u ? null : ANY_UNIT.at(T, n.next)", "other = null"]] }],
  ["dollars fit every measure", { "flows-screen-query.js": [["if (n.usd && kind !== \"usd\" && kind !== \"cap\" && kind !== \"cash\")", "if (false)"]] }],
  ["a percent of shares is a hundredth of a bp", { "flows-screen-query.js": [["bp: unit([[1, BP_WORDS], [100, PCT_WORDS]])", "bp: unit([[1, BP_WORDS], [1, PCT_WORDS]])"]] }],
  ["all but tech is tech", { "flows-screen-query.js": [[", ...WHOLE.flatMap((w) => BUT.flatMap((x) => [`${w} ${x}`, `${w}, ${x}`]))]", "]"]] }],
  ["all is stepped over before the word that turns it round", { "flows-screen-query.js": [["if (r.bad && !r.hold && FILL.has(read.w(i)))", "if (r.bad && FILL.has(read.w(i)))"]] }],
  ["a list after not keeps its second sector", { "flows-screen-query.js": [["[\"or\", \"and\", \",\", \"/\", \"+\", ...(not ? [\"nor\"] : [])]", "(not ? [\"or\", \"nor\", \"/\"] : [\"or\", \"and\", \",\", \"/\", \"+\"])"]] }],
  ["ago is read as ahead", { "flows-screen-query.js": [["const past = f.k === \"ed\" && AWAY.rd.has(w(j)), k = past ? \"rd\" : f.k;", "const k = f.k; while (AWAY.rd.has(w(j))) j++;"]] }],
  ["the name of a measure keeps the figure after it", { "flows-screen-query.js": [["let less = MEASURE_BOOK.shorter(T, i, hit.next); less;", "let less = null; less;"]] }],
  ["or more is left over after a move", { "flows-screen-query.js": [["const way = op ? null : post(a.next); return", "const way = null; return"]] }],
  ["not tech is tech", { "flows-screen-query.js": [["not ? { kind: \"sector\", out: names } : { kind: \"sector\", in: names }", "{ kind: \"sector\", in: names }"]] }],
  ["no report within is report within", { "flows-screen-query.js": [["if (no) return dated(range(\"ed\", a.v, null, true)", "if (no) return dated(range(\"ed\", null, a.v)"]] }],
  ["earnings in five is read as within five", { "flows-screen-query.js": [["      if (!ahead.value) return { bad: fail(SAY.near, i) };\n", ""]] }],
  ["a contradiction is dropped in silence", { "flows-screen-query.js": [["else drop(i, r.next, both === undefined ? SAY.one : `This contradicts ${printFilter(filters[at])}.`, false);", ""]] }],
  ["the later limit wins inside one text", { "flows-screen-query.js": [["      if (both) filters[at] = both;", "      if (both) filters[at] = f;"]] }],
  ["a week is seven sessions", { "flows-screen-query.js": [["export const WEEK = 5;", "export const WEEK = 7;"]] }],
  ["the shortest name of a measure wins", { "flows-screen-lex.js": [["if (at.has(key)) found = { value: at.get(key), next: i + len };", "if (at.has(key) && !found) found = { value: at.get(key), next: i + len };"]] }],
  ["a minus sign is dropped", { "flows-screen-lex.js": [["-Number(size.replace(/,/g, \"\"))", "Number(size.replace(/,/g, \"\"))"]] }],
  ["a thousands comma ends the number", { "flows-screen-lex.js": [["(?:\\d{1,3}(?:,\\d{3})+(?![\\d,])|\\d+)", "(?:\\d+)"]] }],
  ["an unknown ticker is taken", { "flows-screen-query.js": [["if (tickers && !tickers.has(t))", "if (false)"]] }],
  ["the words not understood are not named", { "flows-screen-query.js": [["      drop(or >= 0 ? or : i, end, r.bad.say, r.open && end >= T.length);\n", ""]] }],
  ["a filter prints another word", { "flows-screen-query.js": [["const UNDER = (open) => (open ? \"under\" : \"at most\");", "const UNDER = (open) => (open ? \"at most\" : \"under\");"]] }],
  ["a cap prints in the wrong size", { "flows-screen-query.js": [["a >= 1e9 ? [1e9, \"B\"]", "a >= 1e9 ? [1e9, \"M\"]"]] }],
  ["a short range drops its unit's sign", { "flows-screen-query.js": [["printed(lo, kind), tail = TAIL[kind];", "printed(Math.abs(lo), kind), tail = TAIL[kind];"]] }],
  ["a new limit throws the other away", { "flows-screen-query.js": [["out[at] = join(f.lo !== null ? { ...old, lo: null, loOpen: false } : { ...old, hi: null, hiOpen: false }, f) || f;", "out[at] = f;"]] }],
  ["iv rank is read as the percentile", { "flows-screen-measures.js": [["[\"iv rank\", \"ivr\", \"implied volatility rank\"", "[\"iv ranking\", \"ivr\", \"implied volatility rank\""], ["[\"iv percentile\", \"ivp\"", "[\"iv percentile\", \"iv rank\", \"ivp\""]] }],
  ["what is understood is applied beside a refused word", { "flows-screen-query.js": [["      filters.splice(0, filters.length, ...was[0]);\n", ""]] }],
  ["not is skipped before anything but a sector", { "flows-screen-query.js": [["if (not) return { bad: fail(SAY.not, i), whole: true, hold: true, next: Math.max(not.next, i + 1), open: false };", "if (not) return { bad: fail(null, i), open: false };"]] }],
  ["a bare second limit is refused", { "flows-screen-query.js": [["if (more && !more.bad && more.f.kind === \"range\")", "if (false)"]] }],
  ["a ticker that is also a small word is skipped", { "flows-screen-query.js": [["j = tickers && plain && tickers.has(text.slice(plain.at, plain.end).toUpperCase()) ? n.next : fill(n.next);", "j = fill(n.next);"]] }],
  ["insiders buying a sum is read as basis points", { "flows-screen-query.js": [["k === \"ins3m\" ? [[\"insd\", \"cash\"], [k, \"bp\"]] : ", ""]] }],
  ["losers are read as gainers", { "flows-screen-query.js": [["side: who.value === \"1\" ? \"top\" : \"bottom\"", "side: \"top\""]] }],
  ["put tilt is read as tilt", { "flows-screen-query.js": [["whole: vague.value === SIGN, open: false", "open: false"]] }],
  ["the box does not know the page's own headings", { "flows-screen-query.js": [["  ...MEASURES.filter((m) => !TWO_MEANINGS.includes(m.head)).map((m) => [m.head, { k: m.k }]),\n", ""]] }],
  ["a heading with two meanings is guessed", { "flows-screen-query.js": [["MEASURES.filter((m) => !TWO_MEANINGS.includes(m.head))", "MEASURES"]] }],
  ["insiders alone is read as buying", { "flows-screen-query.js": [[" && T.slice(i, hit.next).some((t) => t.s.startsWith(\"buy\"))", ""]] }],
  ["a refused or gives no reason", { "flows-screen-query.js": [["r.bad && r.bad.say && r.bad.say !== SAY.first ? r.bad.say : or >= 0 ? SAY.or : r.bad.say", "r.bad ? r.bad.say : SAY.or"]] }],
  ["one measure against another asks for a figure", { "flows-screen-query.js": [["!other ? `${m.label}", "true ? `${m.label}"]] }],
  ["a share over a hundred is taken", { "flows-screen-query.js": [["n.v > 0 && n.v <= 100", "n.v >= 0"]] }],
];

for (const [name, plants] of PLANTS) {
  const P = await loadScreen("flows-screen-query.js", plants);
  let bad;
  try { bad = battery(P); } catch (e) { bad = ["threw: " + String(e.message).slice(0, 90)]; }
  if (process.env.SHOW_PLANTS) console.log(name.padEnd(46), bad.length, "|", (bad[0] || "SURVIVED").slice(0, 120));
  ok(bad.length > 0 && !/^threw/.test(bad[0]), `a planted wrong build ${bad.length ? "crashed" : "survived"}: ${name} ${bad[0] || ""}`);
}

console.log(`✓ flows-screen-query: ${checks} assertions over ${UNDERSTOOD.length} phrases read, ${SORTED.length} sorts and ${REFUSED.length} refusals, 1,500 printed queries read back and 2,500 word salads that stay consistent; ${PLANTS.length} planted wrong builds each failed`);
