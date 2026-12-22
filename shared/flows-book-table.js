import { cleanText, isTickerShape, readNumber } from "./flows-book-lex.js";
import { parseLine, refuse } from "./flows-book-parse.js";

export const BOOK_LIMITS = Object.freeze({ over: Object.freeze([40, 250]), legs: 200, names: 40, lines: 1000 });

const HEADS = Object.freeze({
  symbol: "symbol|ticker|instrument|contract|security|financial instrument|local symbol|option symbol|symbol description|position name",
  under: "underlying|underlying symbol|root|root symbol|underlying ticker",
  desc: "description|name|security description|desc|instrument description",
  qty: "quantity|qty|position|pos|contracts|size|units|net qty|open quantity|quantity held|net quantity|shares|qty quantity|position qty",
  side: "side|long short|l s|direction|buy sell|action|position type",
  each: "average cost|avg cost|average price|avg price|trade price|open price|unit cost|cost share|cost per share|price paid|purchase price|cost price|avg open price|average open price|entry price|entry|avg trade price|average cost basis|cost basis share|price paid per share",
  total: "cost basis|cost basis total|total cost|total cost basis|cost|book cost|cost value|book value",
  price: "price",
  other: "mark|last|last price|close price|current price|market value|mkt value|value|p l|unrealized p l|day change|gain loss|total gain loss|closing price|current value|net liq",
  strike: "strike|strike price",
  expiry: "expiration|expiry|exp|expiration date|exp date|expiry date|maturity|expires|exp day",
  right: "put call|call put|p c|c p|right|option type|put or call|callput|putcall|opt type",
  type: "type|asset class|security type|instrument type|asset category|sec type|asset type|product type|kind",
  mult: "multiplier|mult|contract size",
});
const HEAD_OF = new Map(Object.entries(HEADS).flatMap(([k, list]) => list.split("|").map((w) => [w, k])));

export function splitRow(line, sep) {
  const out = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) { if (c === "\"") { if (line[i + 1] === "\"") { cell += "\""; i++; } else quoted = false; } else cell += c; }
    else if (c === "\"" && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) { out.push(cell.trim()); cell = ""; }
    else cell += c;
  }
  out.push(cell.trim());
  return out;
}

const headKey = (cell) => HEAD_OF.get(cell.toLowerCase().replace(/[^a-z]+/g, " ").trim()) || null;

function headerOf(rows) {
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const cols = {};
    rows[i].forEach((c, j) => { const k = headKey(c); if (k && !(k in cols)) cols[k] = j; });
    const named = "symbol" in cols || "under" in cols || "desc" in cols;
    if (named && "qty" in cols) return { at: i, cols };
  }
  return null;
}

function separatorOf(lines) {
  let best = null;
  for (const sep of ["\t", ";", ",", "|"]) {
    const rows = lines.map((l) => splitRow(l, sep)), head = headerOf(rows);
    if (head && (!best || Object.keys(head.cols).length > Object.keys(best.head.cols).length)) best = { sep, rows, head };
  }
  return best;
}

const cellNumber = (cell) => (cell === undefined || cell === null || /^[-–—]*$/.test(cell.trim()) || /^n\/?a$/i.test(cell.trim()) ? null : readNumber(cleanText(cell)));
const rightOf = (cell) => (/^c(?:all)?s?$/i.test(cell || "") ? "C" : /^p(?:ut)?s?$/i.test(cell || "") ? "P" : null);
const sideOf = (cell) => (/^(?:short|sell|sold|s|sto)$/i.test(cell || "") ? -1 : /^(?:long|buy|bought|b|l|bto)$/i.test(cell || "") ? 1 : 0);

const tidy = (cell) => cleanText(cell).replace(/^-(?=\.?[A-Z]{1,6}\s*\d{6}[CP])/i, "").replace(/\b100\b(?=\s*\(|\s+\d{1,2}\s+[A-Z]{3}\b)/i, " ").replace(/\((?:weeklys?|monthlys?|quarterlys?)\)/gi, " ").replace(/\b(?:inc|corp|corporation|co|ltd|plc|class [a-c]|com|common stock|trust|etf|spdr|s&p 500)\b\.?/gi, " ");

function readContract(row, cols, opts) {
  const cell = (k) => (cols[k] === undefined ? "" : cleanText(row[cols[k]] || ""));
  const under = cell("under"), symbol = cell("symbol"), desc = cell("desc");
  const strike = cellNumber(cell("strike")), right = rightOf(cell("right")) || rightOf(cell("type")), expiry = cell("expiry");
  const root = [under, symbol.split(/\s+/)[0], symbol].map((x) => x.toUpperCase().replace(/^\./, "").replace("/", ".")).find((x) => isTickerShape(x)) || null;
  if (strike !== null && strike > 0 && right && expiry && root) return parseLine(`${root} ${expiry} ${strike} ${right}`, opts);
  const tries = [tidy(symbol), tidy(desc)].filter(Boolean), option = /option|opt\b|call|put/i.test(cell("type")) || right !== null || strike !== null;
  let first = null;
  for (const text of tries) {
    const r = /\d/.test(text) ? parseLine(text, opts) : null;
    if (r && r.ok && r.pos.f !== "shares") return r;
    if (r && !r.ok && first === null) first = r;
  }
  if (option) return first || refuse("strike");
  if (root && (!symbol || symbol.toUpperCase().replace("/", ".") === root || !first)) return parseLine(`1 ${root}`, opts);
  return first || refuse("name");
}

function readRow(row, cols, opts) {
  const qtyCell = cellNumber(cols.qty === undefined ? "" : row[cols.qty]);
  if (qtyCell === null) return { ok: false, code: "quantity", what: null, why: "No quantity in this row." };
  if (qtyCell === 0) return refuse("zero");
  const r = readContract(row, cols, opts);
  if (!r.ok) return r;
  const side = cols.side === undefined ? 0 : sideOf(cleanText(row[cols.side] || "")), shares = r.pos.f === "shares";
  const n = side ? side * Math.abs(qtyCell) : qtyCell;
  if (!shares && !Number.isInteger(n)) return refuse("whole");
  const mult = shares ? 1 : cellNumber(cols.mult === undefined ? "" : row[cols.mult]) || 100;
  if (!shares && mult !== 100) return refuse("adjusted");
  const each = cellNumber(cols.each === undefined ? "" : row[cols.each]), total = cellNumber(cols.total === undefined ? "" : row[cols.total]);
  const lone = cols.each === undefined && cols.total === undefined && cols.other === undefined && cols.price !== undefined ? cellNumber(row[cols.price]) : null;
  const e = each !== null ? Math.abs(each) : total !== null ? Math.abs(total) / (Math.abs(n) * mult) : lone !== null ? Math.abs(lone) : null;
  return { ok: true, pos: { ...r.pos, n, e: e === null ? null : Math.round(e * 1e6) / 1e6 } };
}

const isBlank = (cells) => cells.every((c) => !c || /^[-–—\s]*$/.test(c));

export function parseText(text, opts = {}) {
  const lines = String(text ?? "").slice(0, 400000).split(/\r\n|\r|\n|\u2028|\u2029/).map((l) => l.replace(/\u00a0/g, " ")).filter((l) => l.trim()).slice(0, BOOK_LIMITS.lines);
  const table = lines.length > 1 ? separatorOf(lines) : null;
  if (table) {
    const { rows, head } = table;
    return { table: true, rows: rows.slice(head.at + 1).filter((cells) => !isBlank(cells)).map((cells) => ({ line: cells.filter(Boolean).join("  "), ...readRow(cells, head.cols, opts) })) };
  }
  const split = lines.flatMap((l) => (/\t/.test(l) ? [splitRow(l, "\t").map((c) => c.replace(/(\d),(?=\d{3}\b)/g, "$1")).join(" ")] : l.split(/;(?=\s*\S)/)));
  return { table: false, rows: split.map((l) => ({ line: l.trim(), ...parseLine(l, opts) })) };
}

export const legCount = (pos) => pos.legs.length;

const mostOf = (pos, S) => pos.legs.reduce((a, l) => a + (l.q * pos.e > 0 ? Math.abs(l.q) * (l.y === "P" ? l.k : S) : 0), 0);
export function perShare(pos, mark, S = null) {
  if (pos.f === "shares" || !pos.e) return null;
  const each = Math.round(pos.e * 1e4) / 1e6, over = mark === null || Math.abs(mark) < 0.01 ? 0 : Math.abs(pos.e / mark), most = S > 0 ? mostOf(pos, S) : null;
  if (over >= BOOK_LIMITS.over[0] && over <= BOOK_LIMITS.over[1]) return each;
  return most !== null && Math.abs(pos.e) > most && Math.abs(each) <= most ? each : null;
}

export function takeWithin(held, coming, limits = BOOK_LIMITS) {
  const names = new Set(held.map((p) => p.t)), taken = [], over = [];
  let legs = held.reduce((a, p) => a + legCount(p), 0);
  for (const p of coming) {
    const fits = legs + legCount(p) <= limits.legs && (names.has(p.t) || names.size < limits.names);
    if (!fits) { over.push(p); continue; }
    taken.push(p); names.add(p.t); legs += legCount(p);
  }
  return { taken, over };
}
