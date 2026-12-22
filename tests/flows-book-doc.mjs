import assert from "node:assert/strict";
import { loadBook } from "./lib/book-variant.mjs";

const REAL = await loadBook(["flows-book-doc.js"]);
const X = "2027-01-15", Y = "2027-03-19";
const opt = (q, y, k, x = X) => ({ q, y, k, x }), stock = (q) => ({ q, y: "S", k: null, x: null });
const SHAPES = [
  ["single", [opt(1, "C", 100)]], ["single", [opt(1, "P", 95)]], ["shares", [stock(1)]],
  ["vertical", [opt(1, "C", 100), opt(-1, "C", 110)]], ["vertical", [opt(1, "P", 100), opt(-1, "P", 90)]],
  ["straddle", [opt(1, "C", 100), opt(1, "P", 100)]], ["strangle", [opt(1, "P", 90), opt(1, "C", 110)]],
  ["butterfly", [opt(1, "C", 90), opt(-2, "C", 100), opt(1, "C", 110)]], ["condor", [opt(1, "P", 80), opt(-1, "P", 90), opt(-1, "P", 100), opt(1, "P", 110)]],
  ["iron condor", [opt(1, "P", 80), opt(-1, "P", 90), opt(-1, "C", 110), opt(1, "C", 120)]], ["iron butterfly", [opt(1, "P", 90), opt(-1, "P", 100), opt(-1, "C", 100), opt(1, "C", 110)]],
  ["calendar", [opt(-1, "C", 100, X), opt(1, "C", 100, Y)]], ["diagonal", [opt(-1, "C", 110, X), opt(1, "C", 100, Y)]],
  ["risk reversal", [opt(-1, "P", 90), opt(1, "C", 110)]], ["collar", [opt(1, "P", 90), opt(-1, "C", 110)]], ["synthetic", [opt(1, "C", 100), opt(-1, "P", 100)]],
  ["covered call", [stock(100), opt(-1, "C", 110)]], ["protective put", [stock(100), opt(1, "P", 90)]], ["ratio", [opt(1, "C", 100), opt(-2, "C", 110)]],
  ["custom", [opt(1, "C", 100), opt(-1, "P", 90, Y), opt(2, "C", 120, Y)]],
];
const at = (t, f, n, e, legs) => ({ t, f, n, e, legs });
const priceOf = (l, S) => (l.y === "S" ? S : l.y === "C" ? Math.max(0, S - l.k) + 3 : Math.max(0, l.k - S) + 2);
const worth = (p, S) => p.n * p.legs.reduce((s, l) => s + l.q * (l.y === "S" ? 1 : 100) * priceOf(l, S), 0);

function battery(M) {
  const bad = [];
  let n = 0;
  const hold = (ok, what) => { n++; if (!ok) bad.push(what); };
  const same = (a, b, what) => hold(JSON.stringify(a) === JSON.stringify(b), what);
  const all = SHAPES.map(([f, legs], i) => at("SYB" + (200 + i), f, i % 3 === 0 ? -2 : 3, i % 4 === 0 ? null : f === "collar" ? -1.25 : 3.45, legs));
  const doc = { at: 1, books: [{ n: "Income", p: [] }, { n: "Kenar çubuğu", p: all }] }, packed = M.packBooks(doc), back = M.openBooks(JSON.parse(JSON.stringify(packed)));
  hold(back.ok, "a book of every shape opens again: " + JSON.stringify(back).slice(0, 80));
  same(back.doc, doc, "and is the same book");
  hold(M.KINDS.length === new Set(M.KINDS).size && all.every((p) => M.KINDS.includes(p.f)), "each kind is on the list once");
  const one = (p, more = {}) => M.openBooks({ v: 1, at: 0, books: [{ n: "A", p: [p] }], ...more });
  const good = ["SYB200", 0, 1, 2.5, [[1, "C", 100, 270115]]];
  hold(one(good).ok, "a plain call opens");
  const turned = (i, v) => { const c = JSON.parse(JSON.stringify(good)); c[i] = v; return c; }, leg = (l) => turned(4, [l]);
  const wrong = {
    "a name in small letters": turned(0, "syb200"), "a name with markup": turned(0, "<B>"), "a number for a name": turned(0, 7), "an unknown kind": turned(1, 99), "a kind by its word": turned(1, "single"),
    "no contracts": turned(2, 0), "half a contract": turned(2, 1.5), "a count beyond reason": turned(2, 2e6), "a count as text": turned(2, "3"), "a price as text": turned(3, "2.5"), "a price beyond reason": turned(3, 1e7),
    "no legs": turned(4, []), "nine legs": turned(4, Array.from({ length: 9 }, () => [1, "C", 100, 270115])), "a leg of nothing": leg([0, "C", 100, 270115]), "half a leg": leg([0.5, "C", 100, 270115]), "an unknown side": leg([1, "X", 100, 270115]),
    "a strike of zero": leg([1, "C", 0, 270115]), "a strike below zero": leg([1, "C", -5, 270115]), "a strike as text": leg([1, "C", "100", 270115]), "the thirtieth of February": leg([1, "C", 100, 270230]), "a month of thirteen": leg([1, "C", 100, 271301]),
    "a day as text": leg([1, "C", 100, "2027-01-15"]), "a leg with more": leg([1, "C", 100, 270115, 1]), "shares with a strike": leg([1, "S", 100]), "an option called shares": turned(1, 1), "a position of six": [...good, 1], "a position that is an object": { t: "SYB200" },
  };
  for (const [what, p] of Object.entries(wrong)) { const r = one(p); hold(!r.ok && r.code === "position", what + " is refused"); }
  for (const [what, raw] of Object.entries({ "nothing": null, "a list": [], "text": "x", "another version": { ...packed, v: 2 }, "a key too many": { ...packed, extra: 1 }, "no books": { v: 1, at: 0, books: [] }, "a place past the end": { ...packed, at: 2 }, "a place before the start": { ...packed, at: -1 }, "a place between": { ...packed, at: 0.5 }, "a book that is a list": { v: 1, at: 0, books: [[]] }, "a book with more": { v: 1, at: 0, books: [{ n: "A", p: [], q: 1 }] }, "six books": { v: 1, at: 0, books: "ABCDEF".split("").map((n) => ({ n, p: [] })) }, "a name twice": { v: 1, at: 0, books: [{ n: "A", p: [] }, { n: "a", p: [] }] }, "a name twice in capitals": { v: 1, at: 0, books: [{ n: "a", p: [] }, { n: "A", p: [] }] }, "a book without a name": { v: 1, at: 0, books: [{ n: " ", p: [] }] }, "a name with markup in it": { v: 1, at: 0, books: [{ n: "<b>A</b>", p: [] }] }, "a name past its length": { v: 1, at: 0, books: [{ n: "A".repeat(25), p: [] }] } })) {
    const r = M.openBooks(raw); hold(r.ok === false && typeof r.code === "string", what + " is refused");
  }
  const many = (count, name) => Array.from({ length: count }, (_, i) => at(name(i), "single", 1, null, [opt(1, "C", 100 + i)]));
  hold(M.openBooks(M.packBooks({ at: 0, books: [{ n: "A", p: many(200, () => "SYB200") }] })).ok && M.openBooks(M.packBooks({ at: 0, books: [{ n: "A", p: many(201, () => "SYB200") }] })).code === "legs", "two hundred legs and no more");
  hold(M.openBooks(M.packBooks({ at: 0, books: [{ n: "A", p: many(40, (i) => "SYB" + (200 + i)) }] })).ok && M.openBooks(M.packBooks({ at: 0, books: [{ n: "A", p: many(41, (i) => "SYB" + (200 + i)) }] })).code === "names", "forty names and no more");
  const empty = M.emptyBooks(), put = M.putPosition(empty, all[0]);
  hold(put.ok && empty.books[0].p.length === 0 && put.doc.books[0].p.length === 1, "putting one in leaves the old document as it was");
  const full = { at: 0, books: [{ n: "A", p: many(199, () => "SYB200") }] };
  hold(M.putPosition(full, all[3]).code === "legs" && M.putPosition(full, all[0]).ok, "two legs do not fit where one does");
  hold(M.putPosition({ at: 0, books: [{ n: "A", p: many(40, (i) => "SYB" + (200 + i)) }] }, at("SYB900", "single", 1, null, [opt(1, "C", 5)])).code === "names", "a name past the fortieth is refused");
  hold(M.putPosition(empty, at("SYB200", "single", 1.5, null, [opt(1, "C", 5)])).code === "position", "what could not be read back is not put in");
  const four = { at: 1, books: [{ n: "A", p: all.slice(0, 2) }, { n: "B", p: [all[0], all[3], all[5], all[3]] }] }, held = JSON.stringify(four), kinds = (r) => r.doc.books[1].p.map((p) => p.t);
  same(kinds(M.dropPosition(four, 1, all[3])), [all[0].t, all[5].t, all[3].t], "a position goes from its own place");
  same(kinds(M.dropPosition(four, 3, all[3])), [all[0].t, all[3].t, all[5].t], "even where another is like it");
  same(kinds(M.dropPosition(four, 0, all[5])), [all[0].t, all[3].t, all[3].t], "and is found where another tab moved it");
  hold(M.dropPosition(four, 0, all[7]).code === "moved" && M.swapPosition(four, 0, all[7], all[2]).code === "moved", "one that is gone is not guessed at");
  same(kinds(M.swapPosition(four, 1, all[3], all[8])), [all[0].t, all[8].t, all[5].t, all[3].t], "an edit keeps its place");
  same(kinds(M.swapPosition(four, 9, all[5], all[8])), [all[0].t, all[3].t, all[8].t, all[3].t], "wherever that is now");
  hold(M.swapPosition({ at: 0, books: [{ n: "A", p: many(200, () => "SYB200") }] }, 3, many(200, () => "SYB200")[3], all[0]).ok && M.swapPosition({ at: 0, books: [{ n: "A", p: many(200, () => "SYB200") }] }, 3, many(200, () => "SYB200")[3], all[3]).code === "legs", "an edit in a full book may take the legs it leaves and no more");
  hold(JSON.stringify(four) === held && JSON.stringify(M.dropPosition(four, 1, all[3]).doc.books[0]) === JSON.stringify(four.books[0]), "neither touches another book or the old document");
  hold(M.sameBooks(doc, back.doc) && !M.sameBooks(doc, { ...doc, at: 0 }) && !M.sameBooks(doc, null) && M.sameBooks(null, null) && !M.sameBooks(four, M.dropPosition(four, 3, all[3]).doc), "two copies are the same or they are not");
  same([M.bookNamed(four, "B"), M.bookNamed(four, "b"), M.bookNamed(four, "C")], [1, -1, -1], "a book is found by its name");
  hold(M.cleanName("  My \u202E <b>book</b>\u0000 ") === "My bbook/b" && M.cleanName("é".normalize("NFD")) === "é" && [...M.cleanName("😀".repeat(30))].length === 24, "a name loses what does not print");
  hold(M.nameBook(doc, "income").code === "taken" && M.nameBook(doc, " ").code === "name" && M.nameBook(doc, "Hedges").name === "Hedges", "a name is taken once, whatever its case");

  const engine = (q, y, k, x = X) => ({ side: q < 0 ? "short" : "long", qty: Math.abs(q), type: y, k, expiry: x, mid: priceOf({ y, k }, 104) });
  for (const [f, legs] of SHAPES.filter(([f]) => f !== "shares" && f !== "ratio" && f !== "custom")) {
    for (const sign of [1, -1]) {
      for (const turn of [0, 1]) {
        const raw = legs.map((l) => (l.y === "S" ? { side: sign < 0 ? "short" : "long", qty: 1, type: "S" } : engine(l.q * sign, l.y, l.k, l.x)));
        if (turn) raw.reverse();
        const e = legs.reduce((s, l) => s + l.q * sign * (l.y === "S" ? 1.04 : 1) * priceOf(l, l.y === "S" ? 1 : 104), 0), p = M.positionFrom({ t: "SYB200", legs: raw, e, n: 4 });
        const twin = sign < 0 ? { "covered call": "custom", "protective put": "custom", "risk reversal": "collar", collar: "risk reversal" }[f] : null;
        hold(p !== null && p.f === (twin || f), `${f} ${sign} ${turn} is known by its legs: ${p && p.f}`);
        if (!p) continue;
        for (const S of [70, 93, 104, 131]) hold(Math.abs(worth(p, S) - 4 * legs.reduce((s, l) => s + sign * l.q * (l.y === "S" ? 1 : 100) * priceOf(l, S), 0)) < 1e-9, `${f} ${sign} keeps its value`);
        hold(Math.abs(p.n * p.e - 4 * e) < 1e-9, `${f} ${sign} keeps what it cost`);
        hold(p.n === (twin ? 4 : 4 * sign), `${f} ${sign} has the sign of its direction: ${p.n}`);
        hold(M.openBooks(M.packBooks({ at: 0, books: [{ n: "A", p: [p] }] })).ok, `${f} ${sign} can be kept`);
        if (p.f !== "custom") same(p.legs.map((l) => [l.q * (twin ? -1 : 1), l.y, l.k, l.x]), legs.map((l) => [l.q, l.y, l.k, l.x]), `${f} ${sign} has the legs a typed one has`);
      }
    }
  }
  const ratio = M.positionFrom({ t: "SYB200", legs: [engine(1, "C", 100), engine(-2, "C", 110)], e: 1, n: 1 });
  hold(ratio.f === "custom" && ratio.n === 1 && ratio.legs.length === 2, "a shape without a word is kept leg by leg");
  hold(M.positionFrom({ t: "SYB200", legs: [engine(1, "C", 100), engine(1, "P", 90, Y), engine(-1, "C", 100, "2027-02-19")] }).f === "custom", "three dates have no word");
  for (const [what, x] of Object.entries({ "no legs": { t: "SYB200", legs: [] }, "a name that is not one": { t: "syb", legs: [engine(1, "C", 100)] }, "no expiry": { t: "SYB200", legs: [{ side: "long", type: "C", k: 100 }] }, "no strike": { t: "SYB200", legs: [{ side: "long", type: "C", expiry: X }] }, "no count": { t: "SYB200", legs: [engine(1, "C", 100)], n: 0 }, "nine": { t: "SYB200", legs: Array.from({ length: 9 }, () => engine(1, "C", 100)) } })) hold(M.positionFrom(x) === null, what + " makes no position");
  hold(M.positionFrom({ t: "SYB200", legs: [{ side: -1, qty: 3, type: "P", K: 90, expiry: X }], e: -2, n: 2 }).n === -2 || M.positionFrom({ t: "SYB200", legs: [{ side: -1, qty: 3, type: "P", K: 90, expiry: X }], e: -2, n: 2 }).f === "custom", "a leg of three is not read as one");
  return { n, bad };
}

const real = battery(REAL);
assert.deepEqual(real.bad.slice(0, 10), [], `${real.bad.length} of ${real.n} fail`);
const F = "flows-book-doc.js";
const PLANTS = [
  ["a day off by a century", [["`20${s.slice(0, 2)}-", "`19${s.slice(0, 2)}-"]]],
  ["a day that does not exist", [["|| t.toISOString().slice(0, 10) !== d ? null : d", "? null : d"]]],
  ["the last book lost", [["books: doc.books.map((b) => ({ n: b.n", "books: doc.books.slice(0, -1).map((b) => ({ n: b.n"]]],
  ["a price of nothing kept as zero", [["p.e === undefined ? null : p.e", "p.e || 0"]]],
  ["half a contract", [["!Number.isInteger(n) || Math.abs(n) > 1e6", "Math.abs(n) > 1e6"]]],
  ["more legs than a book holds", [["> BOOK_DOC.LEGS) return bad(\"legs\");", "> BOOK_DOC.LEGS + 1) return bad(\"legs\");"]]],
  ["more names than a book holds", [["> BOOK_DOC.NAMES) return bad(\"names\");", "> 1e9) return bad(\"names\");"]]],
  ["a sixth book", [["raw.books.length > BOOK_DOC.BOOKS", "raw.books.length > 6"]]],
  ["two books of one name", [["seen.has(name.toLowerCase())", "seen.has(name)"]]],
  ["keys let through", [["|| Object.keys(raw).sort().join() !== \"at,books,v\"", ""]]],
  ["a document changed in place", [["return { ok: true, doc: within(doc, [...book.p, checked]) };", "book.p.push(checked); return { ok: true, doc };"]]],
  ["a position taken by its place alone", [["return list[at] && text(list[at]) === key ? at : list.findIndex((p) => text(p) === key);", "return at;"]]],
  ["the first of two alike taken", [["return list[at] && text(list[at]) === key ? at : list.findIndex((p) => text(p) === key);", "return list.findIndex((p) => text(p) === key);"]]],
  ["an edit sent to the end", [["[...p.slice(0, i), p[last], ...p.slice(i, last)]", "p"]]],
  ["two copies called the same by their names", [["JSON.stringify(a && packBooks(a)) === JSON.stringify(b && packBooks(b))", "!!a === !!b"]]],
  ["a short read as a long", [["l.side === \"short\" || l.side === -1 ? -1 : 1", "l.side === -1 ? -1 : 1"]]],
  ["a count forgotten", [["Number.isInteger(l.qty) && l.qty > 0 ? l.qty : 1", "1"]]],
  ["a put called a call", [["l.type === \"P\" ? \"P\" : \"C\"", "\"C\""]]],
  ["a credit spread called a debit", [["\"-1C 1C\": [\"vertical\", -1]", "\"-1C 1C\": [\"vertical\", 1]"]]],
  ["the price without its sign", [["e: fin(e) ? e * sign : null", "e: fin(e) ? e : null"]]],
  ["the legs without their sign", [["q: l.q * sign }", "q: l.q }"]]],
  ["the count without its sign", [["n: n * sign, e", "n, e"]]],
  ["the far month sold", [["far.q === 1 && near.q === -1 ? 1 : -1", "far.q === 1 && near.q === -1 ? -1 : 1"]]],
  ["a covered call of one share", [["q: side * qty * 100, y: \"S\"", "q: side * qty, y: \"S\""]]],
  ["markup in a book's name", [["\\p{Cf}<>]", "\\p{Cf}]"]]],
];
for (const [name, edits] of PLANTS) {
  const L = battery(await loadBook([F], { [F]: edits }));
  assert.ok(L.bad.length > 0, "planted and not caught: " + name);
}
console.log(`flows-book-doc: ok (${real.n} assertions, ${PLANTS.length} planted builds caught)`);
