import { readFileSync } from "node:fs";
import { barsPayload } from "../../shared/flows-bars.js";
import { boundsOf } from "../../shared/flows-odds-bound.js";
import { parseOsi } from "../../shared/flows-flowlab.js";
import { normCdf } from "../../shared/flows-quant-bs.js";
import { isSession } from "../../shared/flows-quant-time.js";

const FIX = JSON.parse(readFileSync(new URL("../fixtures-odds.json", import.meta.url), "utf8"));
export const copy = (v) => JSON.parse(JSON.stringify(v));
export const AS_OF = "2026-12-18", READ_AT = "2026-12-18T20:38:00.000Z", NOW = Date.parse("2026-12-18T22:30:00Z"), NAME = "SYA101";
const CARRY = 1.004;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function rows(n, seed, step, last, end) {
  const r = rng(seed), days = [], out = [];
  for (let d = Date.parse(last + "T00:00:00Z"); days.length < n; d -= 86400000 * step) { const iso = new Date(d).toISOString().slice(0, 10); if (step === 7 || isSession(iso)) days.push(iso); }
  let p = end;
  for (const date of days) {
    const c = p, o = c * (1 + (r() - 0.5) * 0.03);
    out.push({ date, open: o.toFixed(2), high: (Math.max(o, c) * (1 + r() * 0.008)).toFixed(2), low: (Math.min(o, c) * (1 - r() * 0.008)).toFixed(2), close: c.toFixed(2), volume: Math.round(1e6 * (0.5 + r())), total_volume: 1, market_time: "r" });
    p = o * (1 + (r() - 0.5) * 0.01);
  }
  return out;
}
const pay = (tf, list, session = AS_OF) => barsPayload({ ticker: NAME, tf, body: { data: list }, readAt: Math.max(NOW, Date.parse(session + "T22:30:00Z")), session });
const hours = (end) => Array.from({ length: 40 }, (_, i) => { const t = Date.parse("2026-12-18T20:30:00Z") - i * 3600000, c = end * (1 + 0.002 * Math.sin(i)); return { start_time: new Date(t).toISOString().replace(".000Z", "Z"), end_time: new Date(t + 3600000).toISOString().replace(".000Z", "Z"), open: c.toFixed(2), high: (c * 1.002).toFixed(2), low: (c * 0.998).toFixed(2), close: c.toFixed(2), volume: 1000, total_volume: 1000, market_time: "r" }; });

const w = (p, k) => p.a + p.b * (p.rho * (k - p.m) + Math.sqrt((k - p.m) ** 2 + p.sigma ** 2));
const osi = (e, cp, K) => `SYA101${e.slice(2, 4)}${e.slice(5, 7)}${e.slice(8, 10)}${cp}${String(Math.round(K * 1000)).padStart(8, "0")}`;

function sessionAfter(iso, n) { let d = iso; for (let k = 0; k < n;) { d = new Date(Date.parse(d + "T00:00:00Z") + 86400000).toISOString().slice(0, 10); if (isSession(d)) k++; } return d; }

export function quotesOf(card, step, half) {
  const q = [];
  for (const e of card.engine.expiries) {
    const F = e.forward.F, D = e.forward.D;
    for (let K = Math.ceil((F * Math.exp(e.smile.kq[0])) / step) * step; K <= F * Math.exp(e.smile.kq[1]); K += step) {
      const k = Math.log(K / F), v = w(e.smile.params, k), s = Math.sqrt(v), d2 = -k / s - s / 2, call = D * (F * normCdf(d2 + s) - K * normCdf(d2)), put = call - D * (F - K), side = (x) => [Math.max(0, Math.floor((x - half) * 100) / 100), Math.ceil((x + half) * 100) / 100];
      q.push([osi(e.expiry, "C", K).replace("SYA101", "SYA"), ...side(call)], [osi(e.expiry, "P", K).replace("SYA101", "SYA"), ...side(put)]);
    }
  }
  return { v: 1, ticker: "SYA", sessionDate: AS_OF, generatedAt: READ_AT, px: card.engine.quotes.px, n: q.length, twoSided: q.length, q };
}

export function world(name, { change = () => {}, step = 5, half = 0.04, x = {}, levels = null, since = "2026-12-17", ahead = 0, times = 1 } = {}) {
  const card = copy(FIX.worlds.find((v) => v.name === name).card), spot = (card.engine.spot *= times), end = spot * CARRY;
  card.ticker = NAME;
  card.engine.expiries.forEach((e) => { e.forward.F *= times; e.forward.D = Math.exp(-0.045 * e.sessions / 252); });
  card.engine.quotes = { basis: "preclose", at: READ_AT, px: spot, before: 22 };
  const newest = ahead ? sessionAfter(AS_OF, ahead) : AS_OF, daily = rows(260, 5, 1, newest, end);
  const event = card.engine.event;
  const cardX = { status: "ok", term: event ? { status: "ok", eventMove: { sd: event.jq }, silent: {}, earnings: { eventDay: event.date, date: event.date } } : null, ...x };
  change(card, cardX);
  card.panels = { ...(card.panels || {}), context: { candles: daily.slice(0, 30).reverse().map((r) => [r.date, Number(r.open), Number(r.high), Number(r.low), Number(r.close), r.volume]) } };
  const bars = { "1d": pay("1d", daily, newest), "1w": pay("1w", rows(110, 6, 7, "2026-12-14", end)), "1h": pay("1h", hours(end)), "15m": pay("15m", hours(end)) };
  const bounds = { ...boundsOf(quotesOf(card, step, half), { ticker: "SYA", parse: parseOsi }), since };
  const at = (f) => Math.round((spot * f) / step) * step;
  return {
    card, cardX, spot, last: bars["1d"].c[bars["1d"].n - 1], bounds, now: NOW, bars: (tf) => bars[tf] || bars["1d"],
    levels: levels || [{ kind: "call_wall", label: "Call", px: at(1.06) }, { kind: "put_wall", label: "Put", px: at(0.95) }, { kind: "gamma_flip", label: "Flip", px: Math.round(spot * 0.973 * 100) / 100 }],
  };
}

export const LAYERS = Object.freeze([
  Object.freeze({ defer: "odds", src: "flows-quant-odds.bundle.js" }),
  Object.freeze({ defer: "odds", src: "flows-ticker-odds.js", layer: "odds", label: "Odds", sizes: "1h 4h 1d 1w" }),
]);
