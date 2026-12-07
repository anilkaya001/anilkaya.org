import { centsOf } from "./flows-sides.js";
import { easternDay } from "./flows-freshness.js";

export const GAMMA_LIMITS = Object.freeze({
  namesMax: 2,
  staleMs: 120000,
  pendingMax: 8000,
  rowsMax: 8000,
});

export const GAMMA_FIELDS = Object.freeze(["t", "e", "k", "at", "oi", "day"]);

export const GAMMA_BOOK = Object.freeze(["call_gamma_oi", "put_gamma_oi"]);

export const GAMMA_DAY = Object.freeze(["call_gamma_ask_vol", "call_gamma_bid_vol", "put_gamma_ask_vol", "put_gamma_bid_vol"]);

const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const STRIKE_RE = /^\d{1,7}(?:\.\d{1,4})?$/;

const upper = (v) => (typeof v === "string" ? v.trim().toUpperCase() : "");

export function realDay(text) {
  if (typeof text !== "string" || !DAY_RE.test(text)) return false;
  const d = new Date(text + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

export function strikeOf(v) {
  const text = typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v.trim() : "";
  if (!STRIKE_RE.test(text)) return null;
  const k = Number(text);
  return k > 0 ? k : null;
}

export function legsCents(payload, fields) {
  let total = 0;
  let seen = 0;
  for (const f of fields) {
    const v = payload[f];
    if (v === undefined || v === null || v === "") continue;
    const c = centsOf(v, { signed: true });
    if (!c) return undefined;
    total += c.cents;
    seen++;
  }
  if (!seen) return null;
  return Number.isSafeInteger(total) ? total : undefined;
}

export function gammaRowOf(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const t = upper(payload.ticker);
  if (!TICKER_RE.test(t)) return null;
  const e = typeof payload.expiry === "string" ? payload.expiry.trim() : "";
  if (!realDay(e)) return null;
  const k = strikeOf(payload.strike);
  if (k === null) return null;
  const at = payload.timestamp;
  if (!Number.isSafeInteger(at) || at <= 0) return null;
  const oi = legsCents(payload, GAMMA_BOOK);
  const day = legsCents(payload, GAMMA_DAY);
  if (oi === undefined || day === undefined) return null;
  if (oi === null && day === null) return null;
  return [t, e, k, at, oi, day];
}

export const gammaKey = (row) => row[0] + "|" + row[1] + "|" + row[2];

export function shapeGamma(batch, { at, session }) {
  const latest = new Map();
  let unshaped = 0;
  let refused = 0;
  let expired = 0;
  let read = 0;
  for (const payload of Array.isArray(batch) ? batch : []) {
    read++;
    const row = gammaRowOf(payload);
    if (!row) { unshaped++; continue; }
    if (typeof session === "string") {
      if (easternDay(row[3]) !== session) { refused++; continue; }
      if (row[1] < session) { expired++; continue; }
    }
    const key = gammaKey(row);
    const held = latest.get(key);
    if (!held || row[3] >= held[3]) latest.set(key, row);
  }
  const items = [...latest.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[2] - b[2]));
  let vendorAt = null;
  for (const r of items) if (vendorAt === null || r[3] > vendorAt) vendorAt = r[3];
  return { k: "gs", readAt: at, items, vendorAt, meta: { read, unshaped, refused, expired, via: "socket", cols: GAMMA_FIELDS }, full: {}, answered: true };
}

export function createGammaState() {
  return { rows: new Map(), evicted: 0 };
}

export function mergeGamma(state, items, { cap = GAMMA_LIMITS.rowsMax * GAMMA_LIMITS.namesMax } = {}) {
  const changed = [];
  for (const it of Array.isArray(items) ? items : []) {
    const key = gammaKey(it);
    const prev = state.rows.get(key);
    if (prev) {
      if (it[3] < prev[3]) continue;
      if (prev[4] === it[4] && prev[5] === it[5]) { if (it[3] > prev[3]) state.rows.set(key, it); continue; }
    }
    state.rows.set(key, it);
    changed.push(it);
  }
  if (state.rows.size > cap) {
    const order = [...state.rows.entries()].sort((a, b) => a[1][3] - b[1][3] || (a[0] < b[0] ? -1 : 1));
    const drop = state.rows.size - Math.floor(cap * 0.9);
    for (let i = 0; i < drop; i++) state.rows.delete(order[i][0]);
    state.evicted += drop;
  }
  return changed;
}

export function keepGammaNames(state, names) {
  if (!state || !(state.rows instanceof Map)) return 0;
  const keep = new Set(names);
  let gone = 0;
  for (const [key, row] of [...state.rows.entries()]) if (!keep.has(row[0])) { state.rows.delete(key); gone++; }
  return gone;
}

export function gammaSnapshot(state) {
  return [...state.rows.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[2] - b[2]));
}
