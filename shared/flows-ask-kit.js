import { compactDp, fixedHalfUp, formatFixed, formatScaled } from "./flows-display-round.js";

export const VIEW = Object.freeze({
  v: 1, flagged: 72, moves: 34, rank: 34, perDay: 9, reportDays: 5, partners: 8, members: 24, closes: 126, pair: 63, curve: 41, cdf: 61, bins: 32, names: 4, macro: 12, fda: 8, drugs: 20, sectors: 13, strikes: 21, year: 252, moveMost: 63, moves1: Object.freeze([1, 5, 10, 21]),
});

export const VIEW_KINDS = Object.freeze(["flagged", "moves", "screen", "reports", "partners", "ledger", "events", "name", "smile", "gamma", "odds", "compare", "vol", "tide", "sectors", "contract", "define", "move", "pair", "rates", "cross"]);

const measure = (label, unit, say, more) => Object.freeze({ label, unit, say, high: "Highest", low: "Lowest", dp: 1, signed: false, dir: false, ...more });

export const MEASURES = Object.freeze({
  chg: measure("day change", "pct", "the move in the last session", { dp: 2, day: true, signed: true, dir: true, high: "Largest", low: "Lowest" }),
  mcap: measure("market value", "money", "market value", { high: "Largest", low: "Smallest" }),
  iv30: measure("30-day implied volatility", "pct", "30-day implied volatility"),
  ivp: measure("IV percentile", "of100", "the share of its past year with a lower implied volatility", { dp: 0 }),
  vrp: measure("implied less realised", "pts", "30-day implied less a month's realised volatility", { signed: true }),
  rv20: measure("realised volatility", "pct", "a month's realised volatility"),
  dIv1d: measure("one-day IV change", "pts", "the one-day change in 30-day implied volatility", { day: true, signed: true, high: "Largest", turned: "one-day IV fall" }),
  dIv1w: measure("one-week IV change", "pts", "the one-week change in 30-day implied volatility", { signed: true, high: "Largest", turned: "one-week IV fall" }),
  ts: measure("30 over 90-day IV", "pct", "30-day over 90-day implied volatility, less one", { line: "30-day over 90-day IV", signed: true }),
  sig: measure("typical day", "pct", "the size of an ordinary daily move", { dp: 2, high: "Largest", low: "Smallest" }),
  tilt: measure("flow tilt", "pct", "net call less net put premium over all premium", { dp: 0, day: true, signed: true, dir: true, high: "Most positive", low: "Most negative" }),
  gexAdv: measure("dealer gamma, of daily volume", "pct", "dealer gamma per 1% move over daily dollar volume, on the feed's convention", { line: "dealer gamma for its volume", dp: 2, signed: true, high: "Most positive", low: "Most negative" }),
  dDelta: measure("flow delta", "pct", "directional delta of the day's flow over daily share volume", { dp: 2, day: true, signed: true, dir: true, high: "Most positive", low: "Most negative" }),
  si: measure("short interest", "pct", "shares sold short over the float"),
  ins3m: measure("insider net buying", "bp", "insider buys less sells over three months, against shares outstanding", { signed: true, dir: true, high: "Largest", turned: "insider net selling" }),
  rvol: measure("relative volume", "x", "shares traded against their 30-day average", { day: true }),
  rsi: measure("RSI", "of100", "the 14-session relative strength index", { dp: 0 }),
  erq: measure("report moves over implied", "x", "moves on past reports over the moves options had priced", { line: "ratio of report moves to implied", dp: 2 }),
});

export const VOL_MEASURES = Object.freeze(["iv30", "ivp", "vrp", "rv20", "dIv1d", "dIv1w", "ts"]);

const DAY_RE = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const MON = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);

export const fin = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const str = (v) => (typeof v === "string" && v ? v : null);
export const round = (v, dp) => (fin(v) === null ? null : Math.sign(v) * Number(fixedHalfUp(Math.abs(v), dp)));
export const kept = (v) => round(v, 8);
export const dayOf = (v) => (typeof v === "string" && DAY_RE.test(v.slice(0, 10)) ? v.slice(0, 10) : null);
export const shortDay = (d) => (dayOf(d) ? MON[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10)) : "\u2014");
export const money = (v, plus = false) => formatScaled(v, compactDp, "$", plus);
export const pct = (v, dp = 1, plus = false) => formatFixed(v, { dp, shift: 2, suffix: "%", plus });
export const points = (v, dp = 1, plus = false) => formatFixed(v, { dp, shift: 2, plus });
export const price = (v) => formatFixed(v, { dp: 2 });
export const priceLive = (t, px, chg, more = "") => t + " is at " + price(px) + (fin(chg) === null ? "" : ", " + pct(chg, 2, true) + " on the day") + more + ".";
export const typicalOf = (chg, sig) => (sig > 0 && fin(chg) !== null && chg > -1 ? Math.log(1 + chg) / sig : null);
export const typicalNote = (z) => (fin(z) === null ? null : formatFixed(Math.abs(z), { dp: 1 }) + " typical days");
export const flipNote = (flip, px) => (fin(flip) === null || !(px > 0) ? null : pct(flip / px - 1, 1, true) + " from the price");
export const spanNote = (lo, hi) => price(lo) + " to " + price(hi);
const PROPER = Object.freeze([["s&p", "S&P"], ["nasdaq", "Nasdaq"], ["russell", "Russell"], ["bitcoin", "Bitcoin"]]);
export function largestMove(rows, live) {
  const top = rows.filter((r) => fin(r.chg) !== null).reduce((b, r) => (!b || Math.abs(r.chg) > Math.abs(b.chg) ? r : b), null);
  return top && "The largest daily change " + (live && top.t ? "is " : "was ") + PROPER.reduce((x, [a, b]) => x.replace(a, b), top.name.toLowerCase()) + ", " + pct(top.chg, 2, true) + " on " + shortDay(top.d) + ".";
}
export const strikeOf = (k) => formatFixed(k, { dp: Number.isInteger(k) ? 0 : 2 });
export const count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
export const capital = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
export const listed = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

export function said(unit, v, { dp = 1, signed = false } = {}) {
  if (fin(v) === null) return "\u2014";
  if (unit === "money") return money(v, signed);
  if (unit === "pct") return pct(v, dp, signed);
  if (unit === "pts") return points(v, dp, signed) + " points";
  if (unit === "bp") return Math.abs(v) >= 0.01 ? pct(v, 1, signed) + " of its shares" : formatFixed(v, { dp, shift: 4, plus: signed }) + " basis points";
  if (unit === "of100") return formatFixed(v, { dp }) + " of 100";
  if (unit === "x") return formatFixed(v, { dp }) + "\u00d7";
  return formatFixed(v, { dp, plus: signed });
}

export const fact = (id, say, source, at, tickers = [], put = []) => ({ id: "tool:" + id, topic: ["tool", ...new Set(tickers.filter((t) => typeof t === "string" && t))], say, source, at: typeof at === "string" ? at : null, grade: 2, put: put.filter(Boolean) });
export const put = (t, key, said, say, { v = null, side = null } = {}) => (said === null || said === undefined ? null : { p: (t ? t + "." : "") + key, t: t || null, said: String(said), say, v: fin(v), side });
export const placesOf = (facts) => new Map((Array.isArray(facts) ? facts : []).flatMap((f) => (f && Array.isArray(f.put) ? f.put : [])).filter((x) => x && typeof x.p === "string").map((x) => [x.p, x]));
export const signOf = (v) => (fin(v) === null ? null : v > 0 ? "up" : v < 0 ? "down" : null);
export const nothing = (silence, read = null) => ({ facts: [], used: 0, silence, ...(read ? { read } : {}) });
export const envelope = (kind, title, { other = null, ...o }) => ({ v: VIEW.v, kind, title, sub: null, at: null, session: null, live: false, open: [], figures: [], note: null, ...o, line: other ? [other, o.line].filter(Boolean).join(" ") : o.line || null });
export const figure = (label, value, unit, o = {}) => ({ label, value, unit, ...o });

export function columnOf(universe, key) {
  const col = universe && universe.cols && universe.cols[key], unit = universe && universe.units && universe.units[key];
  if (!Array.isArray(col) || !Array.isArray(unit) || !fin(unit[1])) return null;
  return col.map((v) => (fin(v) === null ? null : v / unit[1]));
}

export const universeOk = (u) => Boolean(u) && u.status === "ok" && Array.isArray(u.t) && u.t.every((t) => typeof t === "string" && t !== "");

export function rowOf(universe, t) {
  const i = universeOk(universe) ? universe.t.indexOf(t) : -1;
  return i < 0 ? null : (key) => {
    const col = universe.cols && universe.cols[key], unit = universe.units && universe.units[key];
    return Array.isArray(col) && Array.isArray(unit) && fin(unit[1]) && fin(col[i]) !== null ? col[i] / unit[1] : null;
  };
}

export function shareBelow(values, v) {
  if (fin(v) === null) return null;
  let below = 0, same = 0, n = 0;
  for (const x of values) if (fin(x) !== null) { n++; if (x < v) below++; else if (x === v) same++; }
  return n ? Math.round((100 * (below + same / 2)) / n) : null;
}

export function histogram(values, bins = VIEW.bins) {
  const xs = values.filter((v) => fin(v) !== null).sort((a, b) => a - b);
  if (xs.length < 20) return null;
  const at = (p) => xs[Math.round(p * (xs.length - 1))], lo = at(0.01), hi = at(0.99);
  if (!(hi > lo)) return null;
  const counts = new Array(bins).fill(0);
  for (const v of xs) counts[Math.min(bins - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * bins)))]++;
  const mid = xs.length >> 1;
  return { lo: kept(lo), hi: kept(hi), counts, median: kept(xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2), n: xs.length };
}

export function stripOf(strips, t) {
  if (!strips || strips.status !== "ok" || !strips.rows || !Array.isArray(strips.fields) || !Object.hasOwn(strips.rows, t) || !Array.isArray(strips.rows[t])) return null;
  const row = strips.rows[t], at = (k) => { const i = strips.fields.indexOf(k); return i < 0 ? null : fin(row[i]); };
  return at("px") > 0 ? { px: at("px"), chg: at("chg"), iv30: at("iv30"), session: dayOf(strips.session), at: str(strips.fresh && strips.fresh.readAt) || str(strips.readAt) } : null;
}

export function overlayLive(universe, strips) {
  if (!universeOk(universe) || !strips || strips.status !== "ok" || !strips.rows || !dayOf(strips.session) || !(dayOf(strips.session) > dayOf(universe.sessionDate))) return universe;
  const unit = universe.units && universe.units.chg;
  if (!Array.isArray(unit) || !fin(unit[1])) return universe;
  let n = 0;
  const chg = universe.t.map((t) => { const s = stripOf(strips, t); if (!s || s.chg === null) return null; n++; return s.chg * unit[1]; });
  if (!n) return universe;
  const at = str(strips.fresh && strips.fresh.readAt) || str(strips.readAt);
  return { ...universe, sessionDate: strips.session, generatedAt: at, live: n, cols: { ...universe.cols, chg } };
}

export const moveOver = (vol, sessions) => (fin(vol) > 0 && sessions > 0 ? vol * Math.sqrt(sessions / VIEW.year) : null);

export const RICH = Object.freeze({ high: 75, low: 25 });

export function richness(own, gap) {
  if (fin(own) === null || fin(gap) === null) return null;
  if (own >= RICH.high) return gap > 0 ? "rich" : "mixed";
  if (own <= RICH.low) return gap < 0 ? "cheap" : "mixed";
  return "ordinary";
}

export function yearShare(universe, t, stored) {
  const row = rowOf(universe, t), v = row ? row("ivp") : null, s = v !== null ? v : fin(stored) === null ? null : 100 * stored;
  return s === null ? null : round(Math.min(100, Math.max(0, s)), 0);
}

export const ofYear = (own) => (own === null ? null : own >= 100 ? "the highest of its year" : own <= 0 ? "the lowest of its year" : "above " + own + "% of its year");
export const gapSaid = (gap, from = "") => (Math.abs(gap) < 5e-4 ? "level with " + (from || "it") : points(Math.abs(gap)) + " points " + (gap > 0 ? "over" : "under") + (from ? " " + from : ""));
