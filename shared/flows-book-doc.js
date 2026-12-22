import { isTickerShape } from "./flows-book-lex.js";

export const BOOK_DOC = Object.freeze({ V: 1, BOOKS: 5, LEGS: 200, NAMES: 40, POSITION_LEGS: 8, NAME_CHARS: 24, FIRST: "Main" });

export const KINDS = Object.freeze([
  "single", "shares", "vertical", "straddle", "strangle", "butterfly", "condor", "iron condor", "iron butterfly", "calendar", "diagonal",
  "risk reversal", "collar", "synthetic", "covered call", "protective put", "ratio", "custom",
]);

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const SIDES = new Set(["C", "P", "S"]);

const packDay = (d) => Number(d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10));
const openDay = (n) => {
  if (!Number.isInteger(n) || n < 200101 || n > 991231) return null;
  const s = String(n), d = `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4)}`, t = new Date(d + "T00:00:00Z");
  return Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d ? null : d;
};

export function cleanName(raw) {
  const name = String(raw ?? "").normalize("NFC").replace(/[\p{Cc}\p{Cf}<>]/gu, "").replace(/\s+/g, " ").trim();
  return [...name].slice(0, BOOK_DOC.NAME_CHARS).join("").trim();
}

const packPosition = (p) => [p.t, KINDS.indexOf(p.f), p.n, p.e === undefined ? null : p.e, p.legs.map((l) => (l.y === "S" ? [l.q, "S"] : [l.q, l.y, l.k, packDay(l.x)])), ...(p.o ? [packDay(p.o)] : [])];

function openPosition(raw) {
  if (!Array.isArray(raw) || raw.length < 5 || raw.length > 6) return null;
  const [t, kind, n, e, legs] = raw, f = KINDS[kind], o = raw.length === 6 ? openDay(raw[5]) : undefined;
  if (o === null) return null;
  if (!isTickerShape(t) || !f || !fin(n) || n === 0 || !(e === null || (fin(e) && Math.abs(e) <= 1e6)) || !Array.isArray(legs) || !legs.length || legs.length > BOOK_DOC.POSITION_LEGS) return null;
  if (f === "shares" ? Math.abs(n) > 1e9 : !Number.isInteger(n) || Math.abs(n) > 1e6) return null;
  const out = [];
  for (const l of legs) {
    if (!Array.isArray(l) || !Number.isInteger(l[0]) || l[0] === 0 || Math.abs(l[0]) > 1000 || !SIDES.has(l[1])) return null;
    if (l[1] === "S") { if (l.length !== 2) return null; out.push({ q: l[0], y: "S", k: null, x: null }); continue; }
    const x = openDay(l[3]);
    if (l.length !== 4 || !fin(l[2]) || !(l[2] > 0) || l[2] > 1e5 || x === null) return null;
    out.push({ q: l[0], y: l[1], k: l[2], x });
  }
  if ((f === "shares") !== (out.length === 1 && out[0].y === "S")) return null;
  return o ? { t, f, n, e, legs: out, o } : { t, f, n, e, legs: out };
}

export function packBooks(doc) {
  return { v: BOOK_DOC.V, at: doc.at, books: doc.books.map((b) => ({ n: b.n, p: b.p.map(packPosition) })) };
}

export function openBooks(raw) {
  const bad = (code) => ({ ok: false, code });
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.v !== BOOK_DOC.V || !Array.isArray(raw.books) || Object.keys(raw).sort().join() !== "at,books,v") return bad("shape");
  if (!raw.books.length || raw.books.length > BOOK_DOC.BOOKS) return bad("books");
  if (!Number.isInteger(raw.at) || raw.at < 0 || raw.at >= raw.books.length) return bad("shape");
  const books = [], seen = new Set();
  for (const b of raw.books) {
    if (!b || typeof b !== "object" || !Array.isArray(b.p) || Object.keys(b).sort().join() !== "n,p" || typeof b.n !== "string") return bad("shape");
    const name = cleanName(b.n);
    if (!name || name !== b.n || seen.has(name.toLowerCase())) return bad("name");
    seen.add(name.toLowerCase());
    const p = b.p.map(openPosition);
    if (p.some((x) => x === null)) return bad("position");
    if (p.reduce((s, x) => s + x.legs.length, 0) > BOOK_DOC.LEGS) return bad("legs");
    if (new Set(p.map((x) => x.t)).size > BOOK_DOC.NAMES) return bad("names");
    books.push({ n: name, p });
  }
  return { ok: true, doc: { at: raw.at, books } };
}

export const emptyBooks = () => ({ at: 0, books: [{ n: BOOK_DOC.FIRST, p: [] }] });

export function canHold(book, position) {
  const legs = book.p.reduce((s, x) => s + x.legs.length, 0) + position.legs.length, names = new Set([...book.p.map((x) => x.t), position.t]).size;
  return legs > BOOK_DOC.LEGS ? "legs" : names > BOOK_DOC.NAMES ? "names" : null;
}

const within = (doc, p) => ({ at: doc.at, books: doc.books.map((b, i) => (i === doc.at ? { n: b.n, p } : b)) });

export function putPosition(doc, position) {
  const book = doc.books[doc.at], full = canHold(book, position);
  if (full) return { ok: false, code: full };
  const checked = openPosition(packPosition(position));
  if (!checked) return { ok: false, code: "position" };
  return { ok: true, doc: within(doc, [...book.p, checked]) };
}

const text = (p) => JSON.stringify(packPosition(p));
function placeOf(list, at, was) {
  const key = text(was);
  return list[at] && text(list[at]) === key ? at : list.findIndex((p) => text(p) === key);
}

export function dropPosition(doc, at, was) {
  const list = doc.books[doc.at].p, i = placeOf(list, at, was);
  return i < 0 ? { ok: false, code: "moved" } : { ok: true, doc: within(doc, list.filter((p, j) => j !== i)) };
}

export function swapPosition(doc, at, was, position) {
  const i = placeOf(doc.books[doc.at].p, at, was), cut = dropPosition(doc, at, was);
  if (!cut.ok) return cut;
  const next = putPosition(cut.doc, position);
  if (!next.ok) return next;
  const p = next.doc.books[doc.at].p, last = p.length - 1;
  return { ok: true, doc: within(doc, [...p.slice(0, i), p[last], ...p.slice(i, last)]) };
}

export const sameBooks = (a, b) => JSON.stringify(a && packBooks(a)) === JSON.stringify(b && packBooks(b));
export const bookNamed = (doc, name) => doc.books.findIndex((b) => b.n === name);

export function nameBook(doc, raw) {
  const name = cleanName(raw);
  if (!name) return { ok: false, code: "name" };
  if (doc.books.some((b) => b.n.toLowerCase() === name.toLowerCase())) return { ok: false, code: "taken" };
  return { ok: true, name };
}

export function structureLegs(structure) {
  const legs = Array.isArray(structure) ? structure : [];
  const out = legs.map((l) => {
    const side = l.side === "short" || l.side === -1 ? -1 : 1, qty = Number.isInteger(l.qty) && l.qty > 0 ? l.qty : 1, k = fin(l.K) ? l.K : l.k, x = l.expiry || l.x || null;
    return l.type === "S" ? { q: side * qty * 100, y: "S", k: null, x: null } : { q: side * qty, y: l.type === "P" ? "P" : "C", k, x };
  });
  return out.length && out.length <= BOOK_DOC.POSITION_LEGS && out.every((l) => l.y === "S" || (fin(l.k) && l.k > 0 && /^\d{4}-\d{2}-\d{2}$/.test(l.x || ""))) ? out : null;
}

const shapeOf = (legs) => {
  const o = legs.filter((l) => l.y !== "S").sort((a, b) => a.k - b.k || (a.y < b.y ? 1 : -1)), days = new Set(o.map((l) => l.x)), q = o.map((l) => l.q + l.y).join(" "), stock = legs.filter((l) => l.y === "S").reduce((s, l) => s + l.q, 0);
  if (stock === 100 && q === "-1C") return ["covered call", 1];
  if (stock === 100 && q === "1P") return ["protective put", 1];
  if (stock || days.size > 2) return ["custom", 1];
  if (days.size === 2) {
    if (o.length !== 2 || o[0].y !== o[1].y || o[0].q !== -o[1].q || Math.abs(o[0].q) !== 1) return ["custom", 1];
    const [near, far] = o.slice().sort((a, b) => (a.x < b.x ? -1 : 1));
    return [o[0].k === o[1].k ? "calendar" : "diagonal", far.q === 1 && near.q === -1 ? 1 : -1];
  }
  const same = o.length >= 2 && o[0].k === o[1].k;
  const table = {
    "1C": ["single", 1], "-1C": ["single", -1], "1P": ["single", 1], "-1P": ["single", -1], "1C -1C": ["vertical", 1], "-1C 1C": ["vertical", -1], "-1P 1P": ["vertical", 1], "1P -1P": ["vertical", -1],
    "1P 1C": [same ? "straddle" : "strangle", 1], "-1P -1C": [same ? "straddle" : "strangle", -1], "1C -2C 1C": ["butterfly", 1], "-1C 2C -1C": ["butterfly", -1], "1P -2P 1P": ["butterfly", 1], "-1P 2P -1P": ["butterfly", -1],
    "1C -1C -1C 1C": ["condor", 1], "-1C 1C 1C -1C": ["condor", -1], "1P -1P -1P 1P": ["condor", 1], "-1P 1P 1P -1P": ["condor", -1],
    "1P -1P -1C 1C": [o.length === 4 && o[1].k === o[2].k ? "iron butterfly" : "iron condor", 1], "-1P 1P 1C -1C": [o.length === 4 && o[1].k === o[2].k ? "iron butterfly" : "iron condor", -1],
    "-1P 1C": [same ? "synthetic" : "risk reversal", 1], "1P -1C": [same ? "synthetic" : "collar", same ? -1 : 1],
  };
  return table[q] || ["custom", 1];
};

export function positionFrom({ t, legs, e = null, n = 1 }) {
  const list = structureLegs(legs);
  if (!list || !isTickerShape(t) || !Number.isInteger(n) || n < 1) return null;
  const [f, sign] = shapeOf(list), unit = list.map((l) => ({ ...l, q: l.q * sign }));
  const first = f === "straddle" || f === "synthetic" ? "C" : "P";
  if (f !== "custom") unit.sort((a, b) => (a.y === "S" ? -1 : b.y === "S" ? 1 : a.x === b.x ? a.k - b.k || (a.y === first ? -1 : 1) : a.x < b.x ? -1 : 1));
  if (f === "vertical" && unit[0].q < 0) unit.reverse();
  return { t, f, n: n * sign, e: fin(e) ? e * sign : null, legs: unit };
}
