import { easternDay, isTradingDay, sessionClose } from "./flows-freshness.js";
import { smileGate } from "./flows-gate.js";
import { legGate } from "./flows-quant-structures.js";

export const PRECLOSE = Object.freeze({
  V: 1,
  LEAD_MIN: 22,
  GUARD_MIN: 2,
  EARLY_MIN: 150,
  MAX_AGE_MIN: 30,
  MAX_ROWS: 1500,
  MIN_SHARE: 0.5,
  CALLS_PER_NAME: 4,
  MAX_CALLS: 4000,
  DONE_SHARE: 0.5,
  MODES: Object.freeze(["off", "shadow", "cards"]),
  NIGHT_WHY: Object.freeze(["absent", "unusable", "thin", "unpriced", "none"]),
  TODAY_VOLUME_SHARE: 0.7,
  DISPATCH_FROM_MIN: 45,
  DISPATCH_UNTIL_MIN: 5,
  DISPATCH_MODES: Object.freeze(["off", "on"]),
  SPREAD_BINS: Object.freeze([0.05, 0.1, 0.15, 0.25, 0.5, 1]),
});

export const QUOTES_KIND = "quotes";

export const QUOTES_PREV_KIND = "quotes-prev";

export const quotesKey = (ticker) => QUOTES_KIND + ":" + ticker;

export const quotesPrevKey = (ticker) => QUOTES_PREV_KIND + ":" + ticker;

const num = (v) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

export function precloseMode(value) {
  const word = String(value ?? "").trim().toLowerCase();
  return word === "off" ? "off" : word === "cards" ? "cards" : "shadow";
}

export function precloseWindow(day, clock = null) {
  if (typeof day !== "string" || !isTradingDay(day, clock)) return null;
  const closeMs = sessionClose(day, clock);
  if (!Number.isFinite(closeMs)) return null;
  return { day, closeMs, startMs: closeMs - PRECLOSE.LEAD_MIN * 60000, endMs: closeMs - PRECLOSE.GUARD_MIN * 60000 };
}

export function precloseAction(nowMs, clock = null) {
  const day = Number.isFinite(nowMs) ? easternDay(nowMs) : null;
  const w = day ? precloseWindow(day, clock) : null;
  if (!w) return { act: "leave", why: "no session today", day: day || null };
  if (nowMs >= w.endMs) return { act: "leave", why: "the window has passed", ...w };
  if (nowMs >= w.startMs) return { act: "read", ...w };
  if (w.startMs - nowMs > PRECLOSE.EARLY_MIN * 60000) return { act: "leave", why: "too early", ...w };
  return { act: "wait", waitMs: w.startMs - nowMs, ...w };
}

export function precloseDispatchMode(value) {
  return String(value ?? "").trim().toLowerCase() === "on" ? "on" : "off";
}

export function precloseDispatchDue(nowMs, clock = null, dispatchedDay = null) {
  const day = Number.isFinite(nowMs) ? easternDay(nowMs) : null;
  const w = day ? precloseWindow(day, clock) : null;
  if (!w) return { due: false, why: "no session today", day: day || null };
  if (nowMs < w.startMs - PRECLOSE.DISPATCH_FROM_MIN * 60000) return { due: false, why: "before", ...w };
  if (nowMs >= w.startMs - PRECLOSE.DISPATCH_UNTIL_MIN * 60000) return { due: false, why: "late", ...w };
  if (dispatchedDay === day) return { due: false, why: "dispatched", ...w };
  return { due: true, why: "due", ...w };
}

export function snapQuotes(rows) {
  const held = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    const sym = r && typeof r.option_symbol === "string" ? r.option_symbol.trim().toUpperCase() : "";
    const bid = r ? num(r.nbbo_bid) : null, ask = r ? num(r.nbbo_ask) : null;
    if (!sym || held.has(sym) || bid === null || ask === null || bid < 0 || !(ask > 0) || ask < bid) continue;
    held.set(sym, [sym, bid, ask]);
    if (held.size >= PRECLOSE.MAX_ROWS) break;
  }
  const q = [...held.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { q, twoSided: q.reduce((n, row) => n + (row[1] > 0 ? 1 : 0), 0) };
}

export function snapBody({ ticker, sessionDate, at, px = null, rows, fixture = false }) {
  const { q, twoSided } = snapQuotes(rows);
  const spot = num(px);
  const body = { v: PRECLOSE.V, ticker, sessionDate, generatedAt: new Date(at).toISOString(), px: spot !== null && spot > 0 ? spot : null, n: q.length, twoSided, q };
  if (fixture) body.fixture = true;
  return body;
}

export function usableSnap(body, { ticker, sessionDate, closeMs, allowFixture = false } = {}) {
  const no = (why) => ({ ok: false, why });
  if (!body || typeof body !== "object" || Array.isArray(body)) return no("absent");
  if (body.v !== PRECLOSE.V) return no("version");
  if (body.ticker !== ticker) return no("ticker");
  if (body.sessionDate !== sessionDate) return no("session");
  if (body.fixture === true && !allowFixture) return no("fixture");
  const at = typeof body.generatedAt === "string" ? Date.parse(body.generatedAt) : NaN;
  if (!Number.isFinite(at) || !Number.isFinite(closeMs)) return no("time");
  if (at >= closeMs) return no("after-close");
  if (closeMs - at > PRECLOSE.MAX_AGE_MIN * 60000) return no("too-early");
  if (!(num(body.px) > 0)) return no("no-spot");
  if (!Array.isArray(body.q) || !body.q.length) return no("empty");
  return { ok: true, why: null, at };
}

export function overlayQuotes(rows, body) {
  const held = new Map();
  for (const row of body && Array.isArray(body.q) ? body.q : []) {
    if (Array.isArray(row) && typeof row[0] === "string" && num(row[1]) !== null && num(row[2]) !== null) held.set(row[0], row);
  }
  let matched = 0, quoted = 0;
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== "object") continue;
    const sym = typeof r.option_symbol === "string" ? r.option_symbol.trim().toUpperCase() : "";
    const bid = num(r.nbbo_bid), ask = num(r.nbbo_ask);
    if (bid !== null && ask !== null && ask > 0) quoted++;
    const q = held.get(sym);
    if (q) { matched++; out.push({ ...r, nbbo_bid: num(q[1]), nbbo_ask: num(q[2]) }); } else out.push({ ...r, nbbo_bid: null, nbbo_ask: null });
  }
  const share = quoted ? matched / quoted : 0;
  return { rows: out, matched, quoted, held: held.size, share, usable: matched > 0 && share >= PRECLOSE.MIN_SHARE };
}

export function precloseStamp({ at = null, px = null, closeMs = null } = {}) {
  const atMs = typeof at === "string" ? Date.parse(at) : typeof at === "number" ? at : NaN;
  const spot = num(px);
  if (!Number.isFinite(atMs) || !Number.isFinite(closeMs) || !(atMs < closeMs) || closeMs - atMs > PRECLOSE.MAX_AGE_MIN * 60000) return null;
  if (spot === null || !(spot > 0)) return null;
  return { basis: "preclose", at: new Date(atMs).toISOString(), px: spot, before: Math.round((closeMs - atMs) / 60000) };
}

export function fundPrep({ ticker, rows, spot, quotes, fit }) {
  const body = (quotes && quotes.bodies.get(ticker)) || null, laid = body ? overlayQuotes(rows, body) : null;
  const stamp = laid && laid.usable ? precloseStamp({ at: body.generatedAt, px: body.px, closeMs: quotes.closeMs }) : null;
  let early = null;
  if (stamp) { try { early = fit(laid.rows, stamp.px); } catch { early = null; } }
  if (early) return { ...early, spot: stamp.px, stamp, why: null, matched: laid.matched, quoted: laid.quoted };
  const night = fit(rows, spot);
  return night ? { ...night, spot, stamp: null, why: !body ? (quotes && quotes.whyOf.get(ticker)) || "none" : laid.usable ? "unpriced" : "thin", matched: laid ? laid.matched : 0, quoted: laid ? laid.quoted : 0 } : null;
}

export function nightStamp(why) {
  return { basis: "night", why: PRECLOSE.NIGHT_WHY.includes(why) ? why : "absent" };
}

const isBlock = (b) => !!b && typeof b === "object" && !Array.isArray(b);

export function pickEngine({ mode, night = null, pre = null, stamp = null, why = null } = {}) {
  if (mode !== "cards") return { block: isBlock(night) ? night : null, basis: isBlock(night) ? "night" : null };
  if (isBlock(pre) && stamp && stamp.basis === "preclose") return { block: { ...pre, quotes: stamp }, basis: "preclose" };
  if (!isBlock(night)) return { block: null, basis: null };
  return { block: { ...night, quotes: nightStamp(why) }, basis: "night" };
}

export function emptyCards() {
  return { preclose: 0, night: 0, why: Object.fromEntries(PRECLOSE.NIGHT_WHY.map((k) => [k, 0])) };
}

export function countCard(acc, picked) {
  if (!acc || !picked || !picked.block) return acc;
  if (picked.basis === "preclose") acc.preclose++;
  else if (picked.basis === "night") {
    acc.night++;
    const why = picked.block.quotes && picked.block.quotes.why;
    if (typeof why === "string" && Object.prototype.hasOwnProperty.call(acc.why, why)) acc.why[why]++;
  }
  return acc;
}

export function emptyTally() {
  return { names: 0, withIdeas: 0, structures: 0, graded: 0, legs: 0, legsPass: 0, spread: new Array(PRECLOSE.SPREAD_BINS.length + 1).fill(0), gate: { sound: 0, flat: 0, bound: 0, thin: 0, loose: 0, none: 0 } };
}

export function blockTally(acc, block) {
  if (!block || typeof block !== "object") return acc;
  acc.names++;
  if (Array.isArray(block.ideas) && block.ideas.length) acc.withIdeas++;
  for (const e of Array.isArray(block.expiries) ? block.expiries : []) {
    const state = smileGate(e && e.smile).state;
    acc.gate[state] = (acc.gate[state] || 0) + 1;
  }
  for (const s of Array.isArray(block.structures) ? block.structures : []) {
    acc.structures++;
    if (Number.isFinite(s.grade) && s.grade >= 1) acc.graded++;
    for (const l of Array.isArray(s.legs) ? s.legs : []) {
      if (!l || l.type === "S") continue;
      const bid = num(l.bid), ask = num(l.ask);
      if (bid === null || ask === null || !(bid > 0) || ask < bid) continue;
      acc.legs++;
      if (legGate({ bid, ask, oi: 1e9 }, 1).pass) acc.legsPass++;
      const rel = (ask - bid) / ((ask + bid) / 2);
      let bin = PRECLOSE.SPREAD_BINS.findIndex((edge) => rel <= edge);
      if (bin < 0) bin = PRECLOSE.SPREAD_BINS.length;
      acc.spread[bin]++;
    }
  }
  return acc;
}

export function medianSpread(tally) {
  const total = tally.spread.reduce((a, b) => a + b, 0);
  if (!total) return null;
  let seen = 0;
  for (let i = 0; i < tally.spread.length; i++) {
    seen += tally.spread[i];
    if (seen * 2 >= total) return i < PRECLOSE.SPREAD_BINS.length ? PRECLOSE.SPREAD_BINS[i] : null;
  }
  return null;
}

export function precloseSummary({ mode, sessionDate, names, post, pre, cards = null }) {
  const view = (t) => ({ names: t.names, withIdeas: t.withIdeas, structures: t.structures, graded: t.graded, legs: t.legs, legsPass: t.legsPass, spread: t.spread.slice(), gate: { ...t.gate } });
  const out = { v: PRECLOSE.V, mode, sessionDate, names: { ...names }, post: view(post), pre: view(pre) };
  if (mode === "cards" && cards) out.cards = { preclose: cards.preclose, night: cards.night, why: { ...cards.why } };
  return out;
}

export function orderNames({ funds = [], today = null, stored = [] } = {}) {
  const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
  const seen = new Set();
  const out = [];
  const add = (list) => { for (const t of Array.isArray(list) ? list : []) if (typeof t === "string" && TICKER.test(t) && !seen.has(t)) { seen.add(t); out.push(t); } };
  add(funds);
  add(today);
  add(stored);
  return out;
}
