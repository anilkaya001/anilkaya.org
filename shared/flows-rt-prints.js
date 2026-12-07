import { FLAGS, classifyPrint, num } from "./flows-tape-stats.js";
import { centsOf } from "./flows-sides.js";

export const PRINTS_LIMITS = Object.freeze({
  namesMax: 3,
  seenMax: 6000,
  bucketMs: 300000,
  bucketsMax: 24,
  pendingMax: 4000,
  staleMs: 120000,
});

export const PRINT_MULTIPLIER = 100;

export const PRINT_MULTIPLIERS = Object.freeze({ NANOS: 1, XSP: 10 });

export const multiplierOf = (t) => (Object.hasOwn(PRINT_MULTIPLIERS, t) ? PRINT_MULTIPLIERS[t] : PRINT_MULTIPLIER);

export const PRINT_FIELDS = Object.freeze([
  "t", "at", "since", "cov", "gaps", "session", "n", "used", "prem", "ask", "bid", "mid", "none", "bull", "bear",
  "dlt", "dltN", "dltOff", "sweep", "dropped", "droppedPrem", "ext", "lastAt", "lagS", "spark",
]);

const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;

const upper = (v) => (typeof v === "string" ? v.trim().toUpperCase() : "");

const kindOf = (v) => {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return s === "call" ? 1 : s === "put" ? -1 : 0;
};

export function notionalAgrees(premium, size, price, mult) {
  if (premium === null || size === null || price === null || !(size > 0) || !(price > 0)) return false;
  return Math.abs(premium - size * price * mult) <= Math.max(0.011, premium * 1e-6);
}

export function printOf(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const t = upper(payload.underlying_symbol);
  if (!TICKER_RE.test(t)) return null;
  const c = classifyPrint(payload);
  const cv = centsOf(payload.premium);
  if (c.at === null || !(c.at > 0) || cv === null || !Number.isSafeInteger(cv.cents)) return null;
  const cents = cv.cents;
  const id = c.id === null ? null : String(c.id);
  return { t, at: c.at, cents, id, kind: kindOf(payload.option_type), delta: num(payload.delta), spot: num(payload.underlying_price), c };
}

export const atMid = (c) => c.basis !== "conflict" && (c.tag === "mid_side" || (c.tag === null && c.tier === "m"));

const blank = (session, since) => ({
  session, since, cov: 0, liveFrom: since, gaps: 0,
  n: 0, used: 0, prem: 0, ask: 0, bid: 0, mid: 0, none: 0, bull: 0, bear: 0, dlt: 0, dltN: 0, dltOff: 0, sweep: 0,
  dropped: 0, droppedPrem: 0, ext: 0, lastAt: null, seen: new Set(), order: [], buckets: new Map(), oldest: null,
});

export function createPrintBook({ limits = PRINTS_LIMITS } = {}) {
  const book = new Map();

  function open(t, at, session) {
    if (!TICKER_RE.test(t) || typeof session !== "string" || !session) return false;
    const s = book.get(t);
    if (s && s.session === session) {
      if (s.liveFrom === null) s.liveFrom = at;
      return true;
    }
    if (!s && book.size >= limits.namesMax) return false;
    book.set(t, blank(session, at));
    return true;
  }

  function pause(at) {
    for (const s of book.values()) {
      if (s.liveFrom === null) continue;
      s.cov += Math.max(0, at - s.liveFrom);
      s.liveFrom = null;
      s.gaps++;
    }
  }

  function remember(s, id) {
    if (id === null) return true;
    if (s.seen.has(id)) return false;
    s.seen.add(id);
    s.order.push(id);
    if (s.order.length > limits.seenMax) s.seen.delete(s.order.shift());
    return true;
  }

  function bucket(s, at) {
    const start = Math.floor(at / limits.bucketMs) * limits.bucketMs;
    let b = s.buckets.get(start);
    if (b) return b;
    if (s.oldest !== null && start < s.oldest && s.buckets.size >= limits.bucketsMax) return null;
    b = [0, 0];
    s.buckets.set(start, b);
    if (s.oldest === null || start < s.oldest) s.oldest = start;
    if (s.buckets.size > limits.bucketsMax) {
      s.buckets.delete(s.oldest);
      let least = null;
      for (const k of s.buckets.keys()) if (least === null || k < least) least = k;
      s.oldest = least;
    }
    return b;
  }

  function add(payload, { session }) {
    const p = printOf(payload);
    if (p === null) return { ok: false, why: "unshaped" };
    const s = book.get(p.t);
    if (!s) return { ok: false, why: "unopened", t: p.t };
    if (s.session !== session) return { ok: false, why: "session", t: p.t };
    if (s.liveFrom === null) return { ok: false, why: "paused", t: p.t };
    if (!remember(s, p.id)) return { ok: false, why: "duplicate", t: p.t };
    s.n++;
    if (s.lastAt === null || p.at > s.lastAt) s.lastAt = p.at;
    const c = p.c;
    if ((c.flags & (FLAGS.multiLeg | FLAGS.excluded | FLAGS.canceled)) !== 0) {
      s.dropped++;
      s.droppedPrem += p.cents;
      return { ok: true, t: p.t, dropped: true };
    }
    s.used++;
    s.prem += p.cents;
    if ((c.flags & FLAGS.extended) !== 0) s.ext++;
    if ((c.flags & FLAGS.sweep) !== 0) s.sweep += p.cents;
    if (c.side > 0) s.ask += p.cents;
    else if (c.side < 0) s.bid += p.cents;
    else if (atMid(c)) s.mid += p.cents;
    else s.none += p.cents;
    const lean = c.side * p.kind;
    if (lean > 0) s.bull += p.cents;
    else if (lean < 0) s.bear += p.cents;
    if (c.side !== 0) {
      const mult = multiplierOf(p.t);
      const usable = p.delta !== null && Math.abs(p.delta) <= 1 && p.spot !== null && p.spot > 0 && notionalAgrees(c.premium, c.size, c.price, mult);
      if (usable) {
        s.dlt += Math.round(c.side * c.size * mult * p.delta * p.spot);
        s.dltN++;
      } else s.dltOff++;
    }
    if (lean !== 0) {
      const b = bucket(s, p.at);
      if (b) b[lean > 0 ? 0 : 1] += p.cents;
    }
    return { ok: true, t: p.t, dropped: false };
  }

  function row(t, at) {
    const s = book.get(t);
    if (!s) return null;
    const spark = [...s.buckets.entries()].sort((a, b) => a[0] - b[0]).map(([start, [bull, bear]]) => [start, bull, bear]);
    const cov = s.cov + (s.liveFrom !== null ? Math.max(0, at - s.liveFrom) : 0);
    const lagS = s.lastAt === null ? null : Math.max(0, Math.round((at - s.lastAt) / 1000));
    return [t, at, s.since, cov, s.gaps, s.session, s.n, s.used, s.prem, s.ask, s.bid, s.mid, s.none, s.bull, s.bear,
      s.dlt, s.dltN, s.dltOff, s.sweep, s.dropped, s.droppedPrem, s.ext, s.lastAt, lagS, spark];
  }

  return {
    open,
    pause,
    add,
    row,
    has: (t) => book.has(t),
    names: () => [...book.keys()],
    forget: (t) => book.delete(t),
    clear: () => book.clear(),
    size: () => book.size,
  };
}

export function shapePrints(book, batch, { at, session, every = false }) {
  const touched = new Set();
  let unshaped = 0, duplicate = 0, refused = 0;
  for (const payload of Array.isArray(batch) ? batch : []) {
    const r = book.add(payload, { session });
    if (r.ok) touched.add(r.t);
    else if (r.why === "duplicate") duplicate++;
    else if (r.why === "unshaped") unshaped++;
    else refused++;
  }
  const names = every ? book.names() : [...touched];
  const items = names.sort().map((t) => book.row(t, at)).filter(Boolean);
  let vendorAt = null;
  for (const r of items) if (r[22] !== null && (vendorAt === null || r[22] > vendorAt)) vendorAt = r[22];
  return {
    k: "tr", readAt: at, items, vendorAt, full: {}, answered: true,
    meta: { read: Array.isArray(batch) ? batch.length : 0, unshaped, duplicate, refused, via: "socket", cols: PRINT_FIELDS },
  };
}
