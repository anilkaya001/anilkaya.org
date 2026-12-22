import assert from "node:assert/strict";
import { AS_OF, COVERED, KNOWN, LEGS, LINES, LISTED, TABLES } from "./lib/book-lines.mjs";
import { speak } from "./lib/book-speak.mjs";
import { loadBook } from "./lib/book-variant.mjs";
import { xoshiro128ss } from "../shared/flows-rng.js";

const FILES = ["flows-book-lex.js", "flows-book-parse.js", "flows-book-dates.js", "flows-book-table.js"];
const REAL = await loadBook(FILES);

const said = (M, r) => {
  if (!r.ok) return `NO ${r.code}`;
  const d = M.resolvePosition(r.pos, LISTED, AS_OF);
  if (!d.ok) return `NO ${d.code} ${d.date}${d.near.length ? " near " + d.near.join(" ") : ""}`;
  return M.printPosition(d.pos) + (d.took.length ? " took " + d.took.join(" ") : "") + (d.beyond.length ? " beyond" : "");
};

function table(M) {
  const bad = [];
  let n = 0;
  const hold = (label, got, want) => { n++; if (got !== want) bad.push(`${label}: ${got} not ${want}`); };
  for (const [line, want] of LINES) hold(JSON.stringify(line.slice(0, 60)), said(M, M.parseLine(line, { asOf: AS_OF })), want);
  const signed = (v) => (v > 0 ? "+" : "") + v;
  for (const [line, want] of LEGS) {
    const r = M.parseLine(line, { asOf: AS_OF }), d = r.ok ? M.resolvePosition(r.pos, LISTED, AS_OF) : null;
    hold(`the legs of ${line}`, d && d.ok ? `${d.pos.n} @${d.pos.e}: ${d.pos.legs.map((l) => `${signed(l.q)}${l.y}${l.k ?? ""}${l.x ? "@" + l.x : ""}`).join(" ")}` : JSON.stringify(r), want);
  }
  for (const [line, want] of COVERED) hold(JSON.stringify(line), said(M, M.parseLine(line, { asOf: AS_OF, known: new Set(KNOWN) })), want);
  for (const [name, text, want] of TABLES) {
    const got = M.parseText(text, { asOf: AS_OF }).rows.map((r) => said(M, r));
    hold(name, JSON.stringify(got), JSON.stringify(want));
  }
  return { bad, n };
}

function trips(M) {
  const bad = [];
  let n = 0;
  for (const [line] of LINES) {
    const r = M.parseLine(line, { asOf: AS_OF });
    const d = r.ok ? M.resolvePosition(r.pos, LISTED, AS_OF) : null;
    if (!d || !d.ok) continue;
    n += 2;
    const once = M.resolvePosition(d.pos, LISTED, AS_OF);
    if (!once.ok || JSON.stringify(once.pos) !== JSON.stringify(d.pos)) bad.push(`${line}: its own date is not read a second time (${JSON.stringify(once)})`);
    const again = M.parseLine(M.printPosition(d.pos), { asOf: AS_OF }), back = again.ok ? M.resolvePosition(again.pos, LISTED, AS_OF) : null;
    if (!back || !back.ok || JSON.stringify(back.pos) !== JSON.stringify(d.pos)) bad.push(`${line} printed as ${M.printPosition(d.pos)} came back as ${back && back.ok ? M.printPosition(back.pos) : JSON.stringify(again)}`);
  }
  return { bad, n };
}

const WORDS = ["10", "-5", "+3", "x4", "2x", "NVDA", "SPY", "sofi", "C", "p", "call", "puts", "Jan", "Jan 15", "15jan27", "2027-01-15", "6/18", "1/15/27", "Fri", "45dte", "200", "180p", "220c", "680/670", "150/160/170",
  "90/95/110/115", "spread", "butterfly", "iron", "condor", "straddle", "strangle", "calendar", "covered", "ratio", "1x2", "3.45", "@1.20", "$2", "cr", "db", "credit", "long", "short", "sell", "to", "open", "NVDA  270115C00200000",
  "(5)", "1,250", "%", "&", "''", "--", "0", ".", "15th", "shares", "at", "bull", "bear", "\u00a0", "\ud83d\ude00", "1e5", "NaN", "nan", "Infinity", "null", "200/", "/200", "@@", "x", "'27", "\u2212"];
const NUMBERS = /\d+(?:,\d{3})*(?:\.\d+)?|\.\d+/g;

function fuzz(M, rounds, seed) {
  const rng = xoshiro128ss(seed), pick = (list) => list[Math.floor(rng.uniform() * list.length)], bad = [];
  let read = 0;
  for (let i = 0; i < rounds; i++) {
    let line = "";
    if (i % 4 === 3) { const n = 1 + Math.floor(rng.uniform() * 40); for (let j = 0; j < n; j++) line += String.fromCharCode(32 + Math.floor(rng.uniform() * 95)); }
    else line = Array.from({ length: 1 + Math.floor(rng.uniform() * 8) }, () => pick(WORDS)).join(pick([" ", " ", "  ", ",", ""]));
    let r = null;
    try { r = M.parseLine(line, { asOf: AS_OF, known: i % 2 ? null : new Set([...KNOWN, "SOFI"]) }); } catch (e) { bad.push(`threw on ${JSON.stringify(line)}: ${e.message}`); continue; }
    if (!r.ok) { if (typeof r.why !== "string" || r.why.split(/\s+/).length > 14) bad.push(`no plain reason for ${JSON.stringify(line)}`); continue; }
    read++;
    const p = r.pos, there = new Set((line.normalize("NFKC").match(NUMBERS) || []).flatMap((x) => [Number(x.replace(/,/g, "")), Number(x) / 1000, ...x.split(",").map(Number)]));
    const has = (v) => [...there].some((x) => Math.abs(x - v) < 1e-9) || [...there].some((x) => Math.abs(Number(String(x).slice(-8)) / 1000 - v) < 1e-9);
    if (!(Number.isFinite(p.n) && p.n !== 0) || !(Math.abs(p.n) === 1 || has(Math.abs(p.n)))) bad.push(`quantity ${p.n} from ${JSON.stringify(line)}`);
    if (p.e !== null && !(has(Math.abs(p.e)) || /,\d{1,2}(?!\d)/.test(line))) bad.push(`price ${p.e} from ${JSON.stringify(line)}`);
    if (p.legs.length < 1 || p.legs.length > 4) bad.push(`${p.legs.length} legs from ${JSON.stringify(line)}`);
    for (const l of p.legs) {
      if (l.y === "S") { if (l.k !== null || l.x !== null) bad.push(`shares with a strike from ${JSON.stringify(line)}`); continue; }
      if (!(l.k > 0) || !(has(l.k) || /[CP]\d{8}/i.test(line))) bad.push(`strike ${l.k} from ${JSON.stringify(line)}`);
      if (!l.x || !/\d|jan|fri/i.test(line)) bad.push(`an expiry out of nothing in ${JSON.stringify(line)}`);
      if (!new RegExp(l.y === "C" ? "c|fly|condor|straddle|strangle|iron" : "p|condor|straddle|strangle|fly|iron", "i").test(line)) bad.push(`a ${l.y} out of nothing in ${JSON.stringify(line)}`);
    }
    if (p.f === "shares" && /\b(?:call|puts|spread|straddle|condor|butterfly)\b/i.test(line)) bad.push(`shares read from ${JSON.stringify(line)}`);
  }
  return { bad, n: rounds, read };
}

function spoken(M, rounds, seed) {
  const rng = xoshiro128ss(seed), bad = [];
  for (let i = 0; i < rounds; i++) {
    const { line, want } = speak(rng), got = said(M, M.parseLine(line, { asOf: AS_OF })).replace(/ took .*/, "");
    if (got !== want) bad.push(`${JSON.stringify(line)}: ${got} not ${want}`);
  }
  return { bad, n: rounds };
}

function limits(M) {
  const bad = [], one = (t, legs = 1) => ({ t, legs: Array.from({ length: legs }, () => ({})) });
  const many = Array.from({ length: 45 }, (_, i) => one("N" + i)), a = M.takeWithin([], many);
  if (a.taken.length !== 40 || a.over.length !== 5) bad.push(`forty names: ${a.taken.length}`);
  const b = M.takeWithin([one("A", 4)], Array.from({ length: 60 }, () => one("A", 4)));
  if (b.taken.length !== 49 || b.over.length !== 11) bad.push(`two hundred legs: ${b.taken.length}`);
  if (M.takeWithin(many.slice(0, 40), [one("N3")]).taken.length !== 1) bad.push("a held name is not a new one");
  const junk = M.parseText(Array.from({ length: 30 }, (_, i) => (i % 3 ? "10 NVDA Jan 15 200 C 1" : "what is this line")).join("\n"), { asOf: AS_OF }).rows;
  if (junk.length !== 30 || junk.filter((r) => !r.ok && r.why && r.line).length !== 10) bad.push("an unread row was dropped");
  return { bad, n: 4 };
}

function prices(M) {
  const leg = (q, y, k) => ({ q, y, k, x: "2027-01-15" }), one = (e, ...legs) => ({ t: "SYB201", f: "option", n: 10, e, legs }), call = (e, k = 145) => one(e, leg(1, "C", k)), bad = [];
  const CASES = [
    ["a lot's price beside its mark", [call(345), 4.1, 143], 3.45], ["a lot's price under its stock's", [call(52), 0.5, 143], 0.52], ["a share's price", [call(3.45), 4.1, 143], null], ["a price that fell to a tenth", [call(34.5), 4.1, 143], null],
    ["a call dearer than its stock", [call(345, 250), 0.004, 143], 3.45], ["a call the stock could once have carried", [call(120, 250), 0.004, 143], null], ["a put dearer than its strike", [one(345, leg(1, "P", 200)), 0.02, 143], 3.45],
    ["a deep put", [one(180, leg(1, "P", 200)), null, 143], null], ["a spread taken in", [one(-120, leg(-1, "P", 60), leg(1, "P", 55)), -1.2, 61], -1.2], ["nothing to hold it against", [call(345), null, null], null],
    ["no price typed", [call(null), 4.1, 143], null], ["shares", [{ ...one(23000, { q: 1, y: "S" }), f: "shares" }, 230, 230], null],
  ];
  for (const [name, args, want] of CASES) { const got = M.perShare(...args); if (got !== want) bad.push(`${name}: ${got} not ${want}`); }
  return { bad, n: CASES.length };
}

const all = (M, deep = false) => {
  const parts = [["table", table(M)], ["round trip", trips(M)], ["fuzz", fuzz(M, deep ? 40000 : 1500, 7)], ["spoken", spoken(M, deep ? 12000 : 800, 11)], ["limits", limits(M)], ["prices", prices(M)]];
  return { bad: parts.flatMap(([k, r]) => r.bad.slice(0, 6).map((b) => `${k}: ${b}`)), n: parts.reduce((s, [, r]) => s + r.n, 0), read: parts[2][1].read };
};

const real = all(REAL, true);
assert.deepEqual(real.bad, [], "the parser reads the table");
assert.ok(LINES.length >= 160 && real.read > 500, `${LINES.length} lines and ${real.read} fuzzed lines read`);

const L = "flows-book-lex.js", P = "flows-book-parse.js", D = "flows-book-dates.js", T = "flows-book-table.js";
const PLANTS = [
  ["a minus sign lost", L, [["const minus = [m[1], m[3], m[5]].filter((s) => s === \"-\").length + (m[2] ? 1 : 0)", "const minus = 0"]]],
  ["parentheses read as a plus", L, [["filter((s) => s === \"-\").length + (m[2] ? 1 : 0), plus", "filter((s) => s === \"-\").length, plus"]]],
  ["a count after the name read as a day", L, [["(named && next !== null", "(false && next !== null"]]],
  ["a count after the name taken for a price", "flows-book-parse.js", [["|| leads(rest[0]))", ")"]]],
  ["a strike after a day read as a day", L, [["/^[\\s-]?(\\d{1,2})\\s+\\$?\\d/.exec(rest)", "/^[\\s-]?(\\d{1,2})(?!\\d)/.exec(rest)"]]],
  ["month and day swapped", L, [["const spec = okDay(a, b) ? { m: a, d: b } : okDay(b, a) ? { m: b, d: a } : null;", "const spec = okDay(b, a) ? { m: b, d: a } : okDay(a, b) ? { m: a, d: b } : null;"]]],
  ["the exchange's strike not divided", L, [["Number(m[4]) / 1000)]", "Number(m[4]))]"]]],
  ["a thousands comma read as a decimal", L, [["raw.replace(/,/g, \"\")", "raw.replace(\",\", \".\")"]]],
  ["the unicode minus kept", L, [["[\\u2212\\u2010-\\u2015\\uFE58\\uFE63\\uFF0D]", "[\\u2010-\\u2015\\uFE58\\uFE63\\uFF0D]"]]],
  ["a credit read as a debit", P, [["return said || cash || 1;", "return said || 1;"]]],
  ["a long put spread that is short", P, [["[opt(1, \"P\", b), opt(-1, \"P\", a)];\n    case \"ratio\"", "[opt(1, \"P\", a), opt(-1, \"P\", b)];\n    case \"ratio\""]]],
  ["a butterfly with one body", P, [["opt(-2, type, b)", "opt(-1, type, b)"]]],
  ["an iron condor bought when sold", P, [["said === 1 ? -1 : 1;\n  if (cash === 1", "said === 1 ? 1 : -1;\n  if (cash === 1"]]],
  ["an unread word ignored", P, [["  if (other) return refuse(\"unread\", other.raw);\n  if (!isTickerShape", "  if (!isTickerShape"]]],
  ["a leftover number ignored", P, [["  if (rest.length) stop(\"numbers\", rest[0].raw);\n  if (qty === null) qty = 1;", "  if (qty === null) qty = 1;"]]],
  ["half a contract kept", P, [["if (!Number.isInteger(qty)) stop(\"whole\");", ""]]],
  ["a closing order kept as a holding", P, [["if (toks.some((t) => t.role === \"shut\")) stop(\"shut\");", ""]]],
  ["the sign against the words ignored", P, [["if (said && said !== sign) stop(\"sign\"); said = sign;", "said = sign;"]]],
  ["a calendar long the near month", P, [["[opt(-1, type, a, dates[0]), opt(1, type, a, dates[1])]", "[opt(1, type, a, dates[0]), opt(-1, type, a, dates[1])]"]]],
  ["a missing right taken for a call", P, [["else stop(\"right\"); }\n  if (UNTYPED", "else type = \"C\"; }\n  if (UNTYPED"]]],
  ["an unlisted date moved silently", D, [["return { ok: false, code: \"listed\", date: day, near: nearest(days, day, 2) };", "return { ok: true, date: nearest(days, day, 1)[0], took: false, unlisted: false, beyond: false };"]]],
  ["a taken date not said", D, [["return { ok: true, date, took: true, unlisted: false, beyond: date > last };", "return { ok: true, date, took: false, unlisted: false, beyond: date > last };"]]],
  ["a past expiry kept", D, [["if (day < asOf) return { ok: false, code: \"past\", date: day, near: [] };", ""]]],
  ["the third Friday kept on a holiday", D, [["if (isMonthly(day)) return day;", "if (weekdayOf(day) === 5 && i > 0) return day;"]]],
  ["a date once read not read again", D, [["resolveSpec(specOf(l.x), listed, asOf)", "resolveSpec(l.x, listed, asOf)"]]],
  ["a wrong weekday let through", D, [["if (!loose && spec.wd !== undefined && weekdayOf(day) !== spec.wd)", "if (false)"]]],
  ["one date offered", D, [["near: nearest(days, day, 2)", "near: nearest(days, day, 1)"]]],
  ["total cost read as cost a share", T, [["Math.abs(total) / (Math.abs(n) * mult)", "Math.abs(total)"]]],
  ["the market price taken for the entry", T, [["cols.total === undefined && cols.other === undefined && cols.price", "cols.price"], ["e = each !== null ? Math.abs(each) : total !== null ?", "e = lone !== null ? lone : each !== null ? Math.abs(each) : total !== null ?"]]],
  ["a row with no quantity dropped", T, [["filter((cells) => !isBlank(cells))", "filter((cells) => !isBlank(cells) && cellNumber(cells[head.cols.qty]) !== null)"]]],
  ["the side column ignored", T, [["const n = side ? side * Math.abs(qtyCell) : qtyCell;", "const n = qtyCell;"]]],
  ["another multiplier read as 100", T, [["if (!shares && mult !== 100) return refuse(\"adjusted\");", ""]]],
  ["a dash in the symbol read as short", T, [["replace(/^-(?=\\.?[A-Z]{1,6}\\s*\\d{6}[CP])/i, \"\")", "replace(/^$/, \"\")"], ["const n = side ? side * Math.abs(qtyCell) : qtyCell;", "const n = (side ? side * Math.abs(qtyCell) : qtyCell) * Math.sign(r.pos.n);"]]],
  ["a lot's price believed", T, [["if (over >= BOOK_LIMITS.over[0] && over <= BOOK_LIMITS.over[1]) return each;", ""]]],
  ["a price no option can have believed", T, [["return most !== null && Math.abs(pos.e) > most && Math.abs(each) <= most ? each : null;", "return null;"]]],
  ["a put held to its stock's price", T, [["(l.y === \"P\" ? l.k : S)", "S"]]],
  ["a fair price doubted", T, [["over: Object.freeze([40, 250])", "over: Object.freeze([4, 250])"]]],
  ["more names than the book takes", T, [["(names.has(p.t) || names.size < limits.names)", "true"]]],
];
for (const [name, file, edits] of PLANTS) {
  const r = all(await loadBook(FILES, { [file]: edits }));
  assert.ok(r.bad.length > 0, `planted and not caught: ${name}`);
}
console.log(`flows-book-parse: ok (${real.n} assertions, ${LINES.length} lines, ${real.read} fuzzed lines read, ${PLANTS.length} planted builds caught)`);
