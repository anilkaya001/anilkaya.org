import { dayOf, envelope, fact, figure, fin, kept, money, nothing, pct, round, shortDay, str } from "./flows-ask-kit.js";
import { CLASSIFIED_FLOOR_CENTS } from "./flows-sides.js";
import { boundaries, clock, instantOf } from "./flows-time.js";

const HOUR = 36e5;
export const DAY_VIEW = Object.freeze({ points: 90, least: 2, floor: CLASSIFIED_FLOOR_CENTS / 100 });

export const SECTOR_FUND = Object.freeze({ XLK: "Technology", XLC: "Communication Services", XLY: "Consumer Cyclical", XLP: "Consumer Defensive", XLF: "Financial Services", XLV: "Healthcare", XLI: "Industrials", XLE: "Energy", XLB: "Basic Materials", XLU: "Utilities", XLRE: "Real Estate" });

const readOf = (doc) => str(doc && doc.fresh && doc.fresh.readAt);
const zero = (v) => (v > 0 ? "above zero" : v < 0 ? "below zero" : "at zero");

export function tideRows(doc) {
  const T = doc && doc.tide;
  if (!T || T.status !== "ok" || !Array.isArray(T.t) || !Array.isArray(T.ncp) || !Array.isArray(T.npp)) return [];
  return T.t.map((t, i) => ({ at: instantOf(t), c: fin(T.ncp[i]), p: fin(T.npp[i]) }))
    .filter((r) => r.at !== null && r.c !== null && r.p !== null).map((r) => ({ ...r, n: r.c - r.p })).sort((a, b) => a.at - b.at);
}

export function tideLook(doc) {
  const rows = tideRows(doc), day = dayOf(doc && doc.tide && doc.tide.date) || dayOf(doc && doc.session), at = readOf(doc);
  if (rows.length < DAY_VIEW.least || !day) return nothing("No market tide is stored for the session.");
  const last = rows[rows.length - 1], high = rows.reduce((b, r) => (r.n > b.n ? r : b)), low = rows.reduce((b, r) => (r.n < b.n ? r : b)), side = Math.sign(last.n);
  let k = rows.length - 1;
  while (k > 0 && Math.sign(rows[k - 1].n) === side) k--;
  const since = side === 0 ? null : k === 0 ? "all session" : "since " + clock(rows[k].at), then = [...rows].reverse().find((r) => r.at <= last.at - HOUR) || null, hour = then ? last.n - then.n : null, hours = boundaries(day);
  const stand = money(last.n, true), extreme = rows.length > 6 && last !== rows[0] ? (last === high ? "high" : last === low ? "low" : null) : null, step = Math.max(1, Math.ceil(rows.length / DAY_VIEW.points)), shown = rows.filter((_, i) => (rows.length - 1 - i) % step === 0);
  const facts = [
    fact("tide/now", "The market tide, net call premium less net put premium, stood at " + stand + " at " + clock(last.at) + " on " + day + ", from " + money(last.c, true) + " in calls and " + money(last.p, true) + " in puts.", "tide", at),
    fact("tide/range", "The tide's highest reading of the session was " + money(high.n, true) + " at " + clock(high.at) + " and its lowest " + money(low.n, true) + " at " + clock(low.at) + ".", "tide", at),
    since === null ? null : fact("tide/since", "The tide has stood " + zero(side) + " " + since + ".", "tide", at),
    hour === null ? null : fact("tide/hour", "The tide moved by " + money(hour, true) + " over the last hour.", "tide", at),
  ].filter(Boolean);
  return { facts, used: facts.length, view: envelope("tide", "Market tide", { at, session: day, live: true, sub: "Net option premium, " + shortDay(day), open: [["TIDE", null], ["SECT", null]],
    from: hours ? Math.min(hours.open.ms, rows[0].at) : rows[0].at, to: Math.max(hours ? hours.close.ms : last.at, last.at), points: shown.map((r) => [r.at, Math.round(r.n), Math.round(r.c), Math.round(r.p)]),
    figures: [figure("Tide", last.n, "money", { signed: true }), figure("Net calls", last.c, "money", { signed: true }), figure("Net puts", last.p, "money", { signed: true, hue: "puts" }), hour === null ? null : figure("Last hour", hour, "money", { signed: true })].filter(Boolean),
    note: "Calls bought less sold, minus the same for puts.",
    line: extreme ? "The tide is at its " + extreme + " of the session, " + stand + "." : "The tide stands at " + stand + (since === null ? "." : ", " + zero(side) + " " + since + "."),
  }) };
}

export function sectorRows(doc) {
  const S = doc && doc.sectors;
  return (S && S.status === "ok" && Array.isArray(S.rows) ? S.rows : []).filter((r) => r && typeof r.etf === "string" && Object.hasOwn(SECTOR_FUND, r.etf) && fin(r.lean) !== null)
    .map((r) => ({ t: r.etf, name: str(r.name) || SECTOR_FUND[r.etf], lean: r.lean, net: fin(r.net), chg: fin(r.chg), gross: fin(r.bull) === null || fin(r.bear) === null ? null : r.bull + r.bear })).sort((a, b) => b.lean - a.lean || (a.t < b.t ? -1 : 1));
}

const way = (v) => (v > 0 ? "bullish" : v < 0 ? "bearish" : "level");
const thin = (r) => r.gross !== null && r.gross < DAY_VIEW.floor;
const lined = (rows, key, dp) => rows.map((r) => r.name + " (" + r.t + ") " + pct(r[key], dp, true)).join(", ");

export function sectorsLook(doc, { sector = null } = {}) {
  const rows = sectorRows(doc), day = dayOf(doc && doc.session), at = readOf(doc), when = instantOf(at);
  if (rows.length < DAY_VIEW.least || !day) return nothing("No sector tides are stored for the session.");
  const S = doc.sectors.rows, index = S.find((r) => r && r.etf === "SPY" && fin(r.lean) !== null) || null, up = rows.filter((r) => r.lean > 0).length, slight = rows.filter(thin), told = rows.length - slight.length < DAY_VIEW.least ? rows : rows.filter((r) => !thin(r)), first = told[0], last = told[told.length - 1], under = "under " + money(DAY_VIEW.floor), mine = sector ? rows.findIndex((r) => SECTOR_FUND[r.t] === sector) : -1, own = mine < 0 ? null : rows[mine];
  const stamp = (when === null ? "" : " at " + clock(when)) + " on " + day, moved = rows.filter((r) => r.chg !== null).sort((a, b) => b.chg - a.chg), n = rows.length;
  const facts = [
    fact("sectors/lean", "By net over gross option premium" + stamp + " the sector funds lean, most bullish first: " + lined(rows, "lean", 1) + ".", "sectors", at, rows.map((r) => r.t)),
    moved.length > 1 ? fact("sectors/day", "On the day" + stamp + " the sector funds moved, best first: " + lined(moved, "chg", 2) + ".", "sectors", at, rows.map((r) => r.t)) : null,
    slight.length ? fact("sectors/thin", "Only " + under + " of option premium stands behind these leans: " + slight.map((r) => r.name + " (" + r.t + ")").join(", ") + ".", "sectors", at, slight.map((r) => r.t)) : null,
    index ? fact("sectors/index", "The S&P 500 fund (SPY) leans " + way(index.lean) + " by the same measure, " + pct(index.lean, 1, true) + ".", "sectors", at, ["SPY"]) : null,
    own ? fact("sectors/" + own.t, own.name + " ranks number " + (mine + 1) + " of " + n + " sector funds by that lean, at " + pct(own.lean, 1, true) + (own.chg === null ? "" : ", and is " + pct(own.chg, 2, true) + " on the day") + ".", "sectors", at, [own.t]) : null,
  ].filter(Boolean);
  const pair = first.lean > 0 && last.lean < 0 ? first.name + " leans most bullish, " + pct(first.lean, 1, true) + "; " + last.name + " most bearish, " + pct(last.lean, 1, true) + "." : first.lean > 0 ? first.name + " leans most bullish, " + pct(first.lean, 1, true) + "; " + last.name + " least, " + pct(last.lean, 1, true) + "." : last.name + " leans most bearish, " + pct(last.lean, 1, true) + "; " + first.name + " least, " + pct(first.lean, 1, true) + ".";
  return { facts, used: rows.length, view: envelope("sectors", "Sector tides", { at, session: day, live: true, sub: "Net over gross option premium, " + shortDay(day), open: [["SECT", null], ["TIDE", null]],
    floor: DAY_VIEW.floor, rows: rows.map((r) => [r.t, r.name, round(r.lean, 6), r.net, kept(r.chg), r.gross]), mark: own ? own.t : null,
    note: up + " of " + n + (up === 1 ? " leans" : " lean") + " bullish" + (index ? "; the S&P 500 fund, " + pct(index.lean, 1, true) : "") + "." + (slight.length ? " Hollow: " + under + " of premium." : ""),
    line: own ? own.name + " leans " + way(own.lean) + ", " + pct(own.lean, 1, true) + (thin(own) ? ", on only " + money(own.gross) + " of premium." : ", number " + (mine + 1) + " of " + n + " sector funds.") : pair,
  }) };
}
