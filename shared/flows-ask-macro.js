import { dayOf, envelope, fact, figure, fin, kept, largestMove, nothing, pct, put, round, shortDay, signOf, str } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { macroStrip } from "./flows-macro-strip.js";
import { quoteOf } from "./flows-ask-names.js";

export const TENORS = Object.freeze({ "3month": ["3M", 0.25], "2year": ["2Y", 2], "5year": ["5Y", 5], "7year": ["7Y", 7], "10year": ["10Y", 10], "30year": ["30Y", 30] });
export const CROSS_SAID = Object.freeze({ "10Y": "10-year yield", "2s10s": "10y less 2y", EURUSD: "Euro", USDJPY: "Dollar in yen", GBPUSD: "Pound", CL: "Crude oil", NG: "Natural gas", GC: "Gold", SI: "Silver", BTC: "Bitcoin" });
export const CROSS_FUNDS = Object.freeze([["SPY", "S&P 500"], ["QQQ", "Nasdaq 100"], ["IWM", "Russell 2000"]]);
const CROSS_ORDER = Object.freeze(["10Y", "2s10s", "EURUSD", "USDJPY", "GBPUSD", "CL", "NG", "GC", "SI", "BTC"]);
const FLAT_BP = 5;

const yieldSaid = (v) => formatFixed(v, { dp: 2, suffix: "%" });
const bpSaid = (v) => formatFixed(v, { dp: 0, plus: true }) + " bp";
const stateSaid = Object.freeze({ inverted: "inverted", flat: "flat", normal: "rising" });

export function ratesLook(macro) {
  const R = macro && macro.rates && macro.rates.status === "ok" ? macro.rates : null, at = macro && str(macro.generatedAt);
  const rows = (R && Array.isArray(R.curve) ? R.curve : []).filter((r) => Array.isArray(r) && Object.hasOwn(TENORS, r[0]) && fin(r[1]) !== null && dayOf(r[2]))
    .map((r) => [TENORS[r[0]][0], TENORS[r[0]][1], r[1], fin(r[3]), fin(r[5]), r[2], dayOf(r[4]), dayOf(r[6])]).sort((a, b) => a[1] - b[1]);
  if (rows.length < 2) return nothing("No Treasury curve is stored.");
  const of = (k) => rows.find((r) => r[0] === k) || null, ten = of("10Y"), day = rows.reduce((d, r) => (r[5] > d ? r[5] : d), rows[0][5]);
  const gap = (k) => { const a = of("2Y"), b = of("10Y"); return a && b && a[k] !== null && b[k] !== null ? (b[k] - a[k]) * 100 : null; }, spread = gap(2), was = gap(4), state = spread === null ? null : spread < -FLAT_BP ? "inverted" : spread > FLAT_BP ? "normal" : "flat", fed = Array.isArray(R.fedFunds) ? fin(R.fedFunds[1]) : null;
  const month = ten && ten[3] !== null ? (ten[2] - ten[3]) * 100 : null, year = ten && ten[4] !== null ? (ten[2] - ten[4]) * 100 : null;
  const facts = [
    fact("rates/curve", "Treasury yields on " + shortDay(day) + ": " + rows.map((r) => r[0] + " " + yieldSaid(r[2])).join(", ") + ".", "macro", at, [], rows.map((r) => put(null, "y" + r[0], yieldSaid(r[2]), "the " + r[0] + " Treasury yield", { v: r[2] }))),
    ten && month !== null ? fact("rates/ten", "The 10-year yield stood " + bpSaid(month) + " from a month before" + (year === null ? "" : " and " + bpSaid(year) + " from a year before") + ".", "macro", at, [], [put(null, "y10.month", bpSaid(month), "the 10-year's change over a month", { v: month, side: signOf(month) }), year === null ? null : put(null, "y10.year", bpSaid(year), "the 10-year's change over a year", { v: year, side: signOf(year) })]) : null,
    spread === null ? null : fact("rates/spread", "The 10-year yield less the 2-year was " + bpSaid(spread) + (was === null ? "" : ", against " + bpSaid(was) + " a year before") + ".", "macro", at, [], [put(null, "s2s10", bpSaid(spread), "10-year less 2-year", { v: spread, side: signOf(spread) })]),
    fed === null ? null : fact("rates/fed", "The effective federal funds rate was " + yieldSaid(fed) + ".", "macro", at, [], [put(null, "fed", yieldSaid(fed), "the effective federal funds rate", { v: fed })]),
  ].filter(Boolean);
  const lead = ten ? "The 10-year yield was " + yieldSaid(ten[2]) + " on " + shortDay(day) + (month === null || Math.round(month) === 0 ? "" : ", " + formatFixed(Math.abs(month), { dp: 0 }) + " bp " + (month > 0 ? "higher" : "lower") + " in a month") + "." : "Treasury yields were read on " + shortDay(day) + ".";
  return { facts, used: facts.length, view: envelope("rates", "Treasury curve", { at, session: day, live: false, sub: state === null ? null : "The curve is " + stateSaid[state], open: [["RATES", null]],
    figures: [
      ten ? figure("10-year", ten[2] / 100, "pct", { dp: 2, on: true, note: month === null ? null : bpSaid(month) + " in a month" }) : null,
      spread === null ? null : figure("10-year less 2-year", bpSaid(spread), "text", { note: was === null ? null : bpSaid(was) + " a year ago" }),
      fed === null ? null : figure("Fed funds", fed / 100, "pct", { dp: 2 }),
    ].filter(Boolean),
    rows: rows.map((r) => [r[0], r[1], round(r[2], 4), r[3], r[4], r[6], r[7]]), spread: kept(spread), state, note: "Yields are the last ones published, a day or two behind.", line: lead }) };
}

function spreadMonth(macro) {
  const curve = macro && macro.rates && Array.isArray(macro.rates.curve) ? macro.rates.curve : [], of = (k) => curve.find((r) => Array.isArray(r) && r[0] === k) || [], ten = of("10year"), two = of("2year"), v = [ten[1], two[1], ten[3], two[3]].map(fin);
  return v.some((x) => x === null) || dayOf(ten[4]) !== dayOf(two[4]) ? null : (v[0] - v[1] - (v[2] - v[3])) * 100;
}

const lineOf = (values, n = 42) => (Array.isArray(values) ? values.filter((v) => fin(v) !== null).slice(-n).map((v) => round(v, 4)) : []);

export function crossLook(macro, { cards = null, strips = null, now = null } = {}) {
  const rows = [], at = (macro && str(macro.generatedAt)) || null;
  let read = null, live = false;
  for (const [t, name] of CROSS_FUNDS) {
    const card = cards && cards.get(t) && cards.get(t).card;
    if (!card || !card.panels) continue;
    const q = quoteOf(card, strips, t, { bars: 42, now });
    if (q.px === null) continue;
    read = q.at || read;
    live = live || q.live === true;
    rows.push({ k: t, name, t, kind: "price", v: round(q.px, 4), chg: kept(q.chg), d: q.session, sp: lineOf((q.closes.c || []).concat(q.src === "strips" ? [q.px] : [])) });
  }
  const strip = new Map(macroStrip(macro).map((x) => [x.k, x]));
  for (const k of CROSS_ORDER) {
    const x = strip.get(k);
    if (!x) continue;
    const bp = x.kind === "yield" ? (fin(x.was) === null ? null : (x.v - x.was) * 100) : x.kind === "spread" ? spreadMonth(macro) : null;
    rows.push({ k, name: CROSS_SAID[k], t: null, kind: x.kind, v: round(x.v, 5), chg: x.kind === "yield" || x.kind === "spread" ? null : kept(x.chg), bp: round(bp, 1), d: x.d, sp: lineOf(x.sp) });
  }
  if (rows.length < 3) return nothing("The cross-asset figures are not published.");
  const priced = rows.filter((r) => fin(r.chg) !== null), days = [...new Set(rows.map((r) => r.d).filter(Boolean))].sort(), day = days[days.length - 1] || null;
  const facts = [fact("cross", "Across markets: " + priced.map((r) => r.name + " " + pct(r.chg, 2, true) + " on " + shortDay(r.d)).join(", ") + ".", "macro", at, [], priced.map((r) => put(null, "x." + r.k, pct(r.chg, 2, true), r.name + "'s last daily change", { v: r.chg, side: signOf(r.chg) })))];
  return { facts, used: rows.length, view: envelope("cross", "Across markets", { at: read || at, session: day, live, running: live, sub: "Last value, its daily change, and 42 sessions", open: [["MACRO", null]], figures: [], rows, day,
    note: null, line: largestMove(rows, live) }) };
}

