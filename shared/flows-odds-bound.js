import { bracketBook } from "./flows-quant-bracket.js";

export const BOUND = Object.freeze({ V: 1, UNIT: 10000, ACROSS: 3, DAYS: 130 });

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const letters = (s) => String(s).replace(/[^A-Z]/g, "");
const EPS = 1e-9;

export function chainsOf(row, parse) {
  const by = new Map();
  for (const q of row && Array.isArray(row.q) ? row.q : []) {
    const osi = Array.isArray(q) ? parse(q[0]) : null;
    if (!osi || osi.root !== letters(row.ticker) || !(osi.strike > 0) || !fin(q[1]) || !fin(q[2])) continue;
    if (!by.has(osi.expiry)) by.set(osi.expiry, new Map());
    const chain = by.get(osi.expiry);
    if (!chain.has(osi.strike)) chain.set(osi.strike, { K: osi.strike, cb: null, ca: null, pb: null, pa: null });
    const leg = chain.get(osi.strike);
    if (osi.cp === "c") { leg.cb = q[1]; leg.ca = q[2]; } else { leg.pb = q[1]; leg.pa = q[2]; }
  }
  return [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([e, chain]) => ({ e, rows: [...chain.values()].sort((a, b) => a.K - b.K) }));
}

const down = (v) => (fin(v) ? Math.max(0, Math.min(BOUND.UNIT, Math.floor(v * BOUND.UNIT + EPS))) : null);
const up = (v) => (fin(v) ? Math.max(0, Math.min(BOUND.UNIT, Math.ceil(v * BOUND.UNIT - EPS))) : null);

function sideOf(rows, book) {
  const k = [], lo = [], hi = [];
  for (const r of rows) {
    const b = book(r.K), l = b ? down(b.lo) : null, h = b ? up(b.hi) : null;
    if (l === null && h === null) continue;
    k.push(r.K); lo.push(l); hi.push(h);
  }
  return [k, lo, hi];
}

export function boundsOf(row, { ticker, parse }) {
  const none = { v: BOUND.V, ticker, at: null, px: null, x: [] };
  if (!row || typeof row !== "object" || row.ticker !== ticker || !fin(row.px) || !(row.px > 0) || typeof row.generatedAt !== "string") return none;
  const x = [], end = Date.parse(row.generatedAt) + BOUND.DAYS * 86400000;
  for (const { e, rows } of chainsOf(row, parse)) {
    if (!(Date.parse(e + "T00:00:00Z") <= end)) continue;
    const found = rows.findIndex((r) => r.K >= row.px), at = found < 0 ? rows.length : found;
    const first = rows[Math.max(0, at - BOUND.ACROSS)], past = rows[at + BOUND.ACROSS];
    const calls = rows.filter((r) => r.K >= first.K), puts = past ? rows.filter((r) => r.K < past.K) : rows;
    const c = sideOf(calls, bracketBook(calls, first.K)), p = sideOf(puts, bracketBook(puts, Infinity));
    if (c[0].length || p[0].length) x.push({ e, c, p });
  }
  return { v: BOUND.V, ticker, at: row.generatedAt, px: row.px, x };
}

export function rangeAt(bounds, expiry, B, D) {
  const row = bounds && Array.isArray(bounds.x) ? bounds.x.find((x) => x.e === expiry) : null;
  if (!row || !fin(B) || !(B > 0) || !fin(D) || !(D > 0) || !fin(bounds.px)) return null;
  const above = B >= bounds.px, [k, lo, hi] = above ? row.c : row.p;
  let under = -1, over = k.length;
  for (let i = 0; i < k.length; i++) { if (k[i] <= B) under = i; if (k[i] >= B && over === k.length) over = i; }
  const least = above ? (over < k.length ? lo[over] : null) : under >= 0 ? lo[under] : null;
  const most = above ? (under >= 0 ? hi[under] : null) : over < k.length ? hi[over] : null;
  if (!fin(least) || !fin(most)) return null;
  const l = Math.min(1, least / BOUND.UNIT / D), h = Math.min(1, most / BOUND.UNIT / D);
  if (l > h) return null;
  return above ? { lo: l, hi: h } : { lo: 1 - h, hi: 1 - l };
}

export const wholeRange = (range) => (range ? { lo: Math.max(0, Math.floor(100 * range.lo + EPS)), hi: Math.min(100, Math.ceil(100 * range.hi - EPS)) } : null);
