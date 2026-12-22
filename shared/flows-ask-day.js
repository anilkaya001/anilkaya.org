import { dayOf, envelope, fact, figure, fin, kept, money, nothing, pct, put, round, shortDay, signOf, str } from "./flows-ask-kit.js";
import { CLASSIFIED_FLOOR_CENTS } from "./flows-sides.js";
import { boundaries, clock, instantOf } from "./flows-time.js";
import { clocked, notKept, readOf, standing } from "./flows-ask-clock.js";

const HOUR = 36e5, END = 6e5;
export const DAY_VIEW = Object.freeze({ points: 90, least: 2, floor: CLASSIFIED_FLOOR_CENTS / 100 });

export const SECTOR_FUND = Object.freeze({ XLK: "Technology", XLC: "Communication Services", XLY: "Consumer Cyclical", XLP: "Consumer Defensive", XLF: "Financial Services", XLV: "Healthcare", XLI: "Industrials", XLE: "Energy", XLB: "Basic Materials", XLU: "Utilities", XLRE: "Real Estate" });

const zero = (v) => (v > 0 ? "above zero" : v < 0 ? "below zero" : "at zero");

export function tideRows(doc) {
  const T = doc && doc.tide;
  if (!T || T.status !== "ok" || !Array.isArray(T.t) || !Array.isArray(T.ncp) || !Array.isArray(T.npp)) return [];
  return T.t.map((t, i) => ({ at: instantOf(t), c: fin(T.ncp[i]), p: fin(T.npp[i]) }))
    .filter((r) => r.at !== null && r.c !== null && r.p !== null).map((r) => ({ ...r, n: r.c - r.p })).sort((a, b) => a.at - b.at);
}

function stood(st, day, last, closed) {
  if (st.live) return ["The tide stands ", ""];
  if (closed) return ["The tide ended " + shortDay(day) + " ", ""];
  return ["The tide stood ", " at " + clock(last) + (st.running ? "" : " on " + shortDay(day))];
}

export function tideLook(doc, { when = null } = {}, { now = null } = {}) {
  const rows = tideRows(doc), day = dayOf(doc && doc.tide && doc.tide.date) || dayOf(doc && doc.session), at = readOf(doc);
  if (rows.length < DAY_VIEW.least || !day) return nothing("No market tide is stored for the session.");
  const last = rows[rows.length - 1], high = rows.reduce((b, r) => (r.n > b.n ? r : b)), low = rows.reduce((b, r) => (r.n < b.n ? r : b)), side = Math.sign(last.n), hours = boundaries(day), st = standing("market", { session: day, at }, now), closed = Boolean(hours) && last.at >= hours.close.ms - END, other = notKept("The tide", when, day);
  let k = rows.length - 1;
  while (k > 0 && Math.sign(rows[k - 1].n) === side) k--;
  const since = side === 0 ? null : k === 0 ? "all session" : "since " + clock(rows[k].at), then = [...rows].reverse().find((r) => r.at <= last.at - HOUR) || null, hour = then ? last.n - then.n : null;
  const stand = money(last.n, true), extreme = rows.length > 6 && last !== rows[0] ? (last === high ? "high" : last === low ? "low" : null) : null, step = Math.max(1, Math.ceil(rows.length / DAY_VIEW.points)), shown = rows.filter((_, i) => (rows.length - 1 - i) % step === 0), [head, tail] = stood(st, day, last.at, closed);
  const facts = [
    fact("tide/now", "The market tide, net call premium less net put premium, stood at " + stand + " at " + clock(last.at) + " on " + shortDay(day) + ", from " + money(last.c, true) + " in calls and " + money(last.p, true) + " in puts.", "tide", at, [], [put(null, "tide", stand, "the market tide", { v: last.n, side: signOf(last.n) }), put(null, "tide.calls", money(last.c, true), "net call premium", { v: last.c, side: signOf(last.c) }), put(null, "tide.puts", money(last.p, true), "net put premium", { v: last.p, side: signOf(last.p) })]),
    fact("tide/range", "The tide's highest reading of that session was " + money(high.n, true) + " at " + clock(high.at) + " and its lowest " + money(low.n, true) + " at " + clock(low.at) + ".", "tide", at, [], [put(null, "tide.high", money(high.n, true), "the tide's highest reading", { v: high.n }), put(null, "tide.low", money(low.n, true), "the tide's lowest reading", { v: low.n })]),
    since === null ? null : fact("tide/since", "The tide had stood " + zero(side) + " " + since + ".", "tide", at),
    hour === null ? null : fact("tide/hour", "The tide moved by " + money(hour, true) + " over the last hour read.", "tide", at, [], [put(null, "tide.hour", money(hour, true), "the tide's change over the last hour read", { v: hour, side: signOf(hour) })]),
    other ? fact("tide/day", other, "tide", at) : null,
  ].filter(Boolean);
  return { facts, used: facts.length, view: envelope("tide", "Market tide", { at, session: day, ...clocked(st), sub: "Net option premium, " + shortDay(day), open: [["TIDE", null], ["SECT", null]],
    from: hours ? Math.min(hours.open.ms, rows[0].at) : rows[0].at, to: Math.max(hours ? hours.close.ms : last.at, last.at), points: shown.map((r) => [r.at, Math.round(r.n), Math.round(r.c), Math.round(r.p)]),
    figures: [figure("Tide", last.n, "money", { k: "tide", signed: true }), figure("Net calls", last.c, "money", { k: "netCalls", signed: true }), figure("Net puts", last.p, "money", { k: "netPuts", signed: true }), hour === null ? null : figure("Last hour read", hour, "money", { k: "tideHour", signed: true })].filter(Boolean),
    other, note: "Calls bought less sold, minus the same for puts.",
    line: head + (extreme ? "at its " + extreme + " of the session, " + stand + tail + "." : "at " + stand + tail + (since === null || tail ? "." : ", " + zero(side) + " " + since + ".")),
  }) };
}

export function fundRows(doc) {
  const S = doc && doc.sectors;
  return (S && S.status === "ok" && Array.isArray(S.rows) ? S.rows : []).filter((r) => r && typeof r.etf === "string" && Object.hasOwn(SECTOR_FUND, r.etf) && fin(r.lean) !== null)
    .map((r) => ({ t: r.etf, name: SECTOR_FUND[r.etf], lean: r.lean, net: fin(r.net), chg: fin(r.chg), gross: fin(r.bull) === null || fin(r.bear) === null ? null : r.bull + r.bear }));
}

const latest = (a) => { for (let i = a.length - 1; i >= 0; i--) if (fin(a[i]) !== null) return i; return -1; };

export function sectorRows(doc) {
  const S = doc && doc.sectors, times = S && Array.isArray(S.t) ? S.t : [], out = [];
  for (const [fund, name] of Object.entries(SECTOR_FUND)) {
    const r = S && S.rows && Object.hasOwn(S.rows, name) ? S.rows[name] : null;
    if (!r || r.status !== "ok" || !Array.isArray(r.ncp) || !Array.isArray(r.npp)) continue;
    const i = latest(r.ncp), c = fin(r.ncp[i]), p = fin(r.npp[i]);
    if (c !== null && p !== null) out.push({ fund, name, net: c - p, c, p, at: instantOf(times[i]) });
  }
  return out.sort((a, b) => b.net - a.net || (a.name < b.name ? -1 : 1));
}

const way = (v) => (v > 0 ? "bullish" : v < 0 ? "bearish" : "level");
const thin = (r) => r.gross !== null && r.gross < DAY_VIEW.floor;

function fundsOnly(doc, sector, now) {
  const rows = fundRows(doc).sort((a, b) => b.lean - a.lean || (a.t < b.t ? -1 : 1)), day = dayOf(doc && doc.session), at = readOf(doc);
  if (rows.length < DAY_VIEW.least || !day) return nothing("No premium by sector is stored for the session.");
  const st = standing("market", { session: day, at }, now), told = rows.filter((r) => !thin(r)), top = (told.length ? told : rows)[0], mine = sector ? rows.find((r) => r.name === sector) : null, r = mine || top, on = st.running ? "" : " on " + shortDay(day);
  const facts = rows.map((x) => fact("sectors/fund/" + x.t, "Options on " + x.t + ", the " + x.name + " fund, leaned " + pct(x.lean, 1, true) + (x.gross === null ? "" : " on " + money(x.gross) + " of premium") + ".", "sectors", at, [x.t], [put(x.t, "lean", pct(x.lean, 1, true), "net over gross premium in the fund's own options", { v: x.lean, side: way(x.lean) })]));
  return { facts, used: rows.length, silence: "Every name's premium by sector was not read.", view: envelope("sectors", "Sector funds, by their own options", { at, session: day, ...clocked(st), sub: "Net over gross premium in each fund, " + shortDay(day), open: [["SECT", null]], funds: true, rows: rows.map((x) => [x.name, null, x.t, round(x.lean, 6), kept(x.chg), x.gross]), mark: mine ? mine.name : null, note: "Each fund's own options, not the names in the sector.",
    line: r.t + "'s options lean" + (st.running ? "" : "ed") + (mine ? " " : " most ") + way(r.lean) + on + ", " + pct(r.lean, 1, true) + (r.gross === null ? "." : ", on " + money(r.gross) + ".") }) };
}

function fundsMoved(doc, { when = null, order = null } = {}, now = null) {
  const rows = fundRows(doc).filter((r) => r.chg !== null).sort((a, b) => b.chg - a.chg || (a.t < b.t ? -1 : 1)), day = dayOf(doc && doc.session), at = readOf(doc), n = rows.length;
  if (n < DAY_VIEW.least || !day) return null;
  const st = standing("market", { session: day, at }, now), up = rows.filter((r) => r.chg > 0).length, other = notKept("The sector funds' move", when, day), ends = [[rows[0], st.running ? "leads" : "led"], [rows[n - 1], st.running ? "trails" : "trailed"]], told = order === "low" ? [ends[1], ends[0]] : ends;
  const facts = [
    fact("sectors/moved", "On " + shortDay(day) + " the " + n + " sector funds moved, best first: " + rows.map((r) => r.name + " (" + r.t + ") " + pct(r.chg, 2, true)).join(", ") + ".", "sectors", at, rows.map((r) => r.t), rows.map((r) => put(r.t, "day", pct(r.chg, 2, true), "the fund's change on the day", { v: r.chg, side: signOf(r.chg) }))),
    fact("sectors/up", up + " of the " + n + " sector funds stood above the close before.", "sectors", at),
    other ? fact("sectors/other", other, "sectors", at) : null,
  ].filter(Boolean);
  return { facts, used: n, view: envelope("sectors", "Sector funds by the day's move", { at, session: day, ...clocked(st), sub: "Price of each sector's fund, " + shortDay(day), open: [["SECT", null], ["MOVES", null]], by: "chg", funds: true,
    figures: [...told.map(([r], i) => figure(r.name, r.chg, "pct", { k: "chg", signed: true, dp: 2, on: i === 0, note: r.t })), figure("Above zero", up + " of " + n, "text", { k: "sectorSold" })],
    rows: (order === "low" ? [...rows].reverse() : rows).map((r) => [r.name, null, r.t, round(r.lean, 6), kept(r.chg), r.gross]), mark: told[0][0].name, floor: DAY_VIEW.floor, other, note: st.running ? "The move so far, from the close before." : "From the close before.",
    line: (st.running ? "" : "On " + shortDay(day) + " ") + told.map(([r, verb], i) => r.name + " " + verb + (i || !st.running ? "" : " so far today") + ", " + r.t + " " + pct(r.chg, 2, true) + ".").join(" ") }) };
}

export function sectorsLook(breadth, market, { sector = null, when = null, order = null, by = null } = {}, { now = null } = {}) {
  const moved = by === "chg" && !sector ? fundsMoved(market, { when, order }, now) : null;
  if (moved) return moved;
  const rows = sectorRows(breadth), day = dayOf(breadth && breadth.session);
  if (rows.length < DAY_VIEW.least || !day) return fundsOnly(market, sector, now);
  const at = readOf(breadth), st = standing("breadth", { session: day, at }, now), last = rows.reduce((m, r) => Math.max(m, r.at ?? 0), 0) || instantOf(at), same = dayOf(market && market.session) === day, funds = new Map(same ? fundRows(market).map((r) => [r.name, r]) : []), n = rows.length, sum = rows.reduce((a, r) => a + r.net, 0), sold = rows.filter((r) => r.net < 0).length;
  const mine = sector ? rows.findIndex((r) => r.name === sector) : -1, own = mine < 0 ? null : rows[mine], first = rows[0], low = rows[n - 1], other = notKept("Premium by sector", when, day), stamp = " at " + clock(last) + " on " + shortDay(day), side = (v) => (v > 0 ? "bullish" : v < 0 ? "bearish" : null), of = own && funds.get(own.name);
  const facts = [
    fact("sectors/net", "By the net option premium of every name in it" + stamp + ", most bullish first: " + rows.map((r) => r.name + " " + money(r.net, true)).join(", ") + ".", "sectors", at, [], rows.map((r) => put(null, "sector." + r.fund, money(r.net, true), "net option premium of the " + r.name + " names", { v: r.net, side: side(r.net) }))),
    fact("sectors/sum", sold + " of the " + n + " sectors stood below zero, and together they stood at " + money(sum, true) + ".", "sectors", at, [], [put(null, "sectors.net", money(sum, true), "net option premium over the sectors", { v: sum, side: side(sum) })]),
    funds.size ? fact("sectors/funds", "In the options of each sector's own fund, net over gross premium: " + rows.filter((r) => funds.has(r.name)).map((r) => r.fund + " " + pct(funds.get(r.name).lean, 1, true)).join(", ") + ".", "sectors", at, [...funds.values()].map((r) => r.t), [...funds.values()].map((r) => put(r.t, "lean", pct(r.lean, 1, true), "net over gross premium in the fund's own options", { v: r.lean, side: side(r.lean) }))) : null,
    funds.size ? fact("sectors/day", "On that day the funds moved: " + [...funds.values()].filter((r) => r.chg !== null).sort((a, b) => b.chg - a.chg).map((r) => r.t + " " + pct(r.chg, 2, true)).join(", ") + ".", "sectors", at, [...funds.values()].map((r) => r.t), [...funds.values()].filter((r) => r.chg !== null).map((r) => put(r.t, "day", pct(r.chg, 2, true), "the fund's change on the day", { v: r.chg, side: signOf(r.chg) }))) : null,
    own ? fact("sectors/" + own.fund, own.name + " ranked number " + (mine + 1) + " of " + n + " from the most bullish, at " + money(own.net, true) + ".", "sectors", at) : null,
    other ? fact("sectors/other", other, "sectors", at) : null,
  ].filter(Boolean);
  const apart = first.net > 0 && low.net < 0, ends = [[first, apart ? ["leads", "led"] : ["stands highest", "stood highest"]], [low, apart ? ["trails", "trailed"] : ["stands lowest", "stood lowest"]]], told = order === "low" ? [ends[1], ends[0]] : ends;
  const went = of && of.chg !== null ? pct(of.chg, 2, true) : null, rank = mine === 0 ? "the highest of " + n : mine === n - 1 ? "the lowest of " + n : "number " + (mine + 1) + " of " + n;
  const alone = own ? (st.running ? "" : "On " + shortDay(day) + " ") + (went ? of.t + (st.running ? " is " + went + " so far today. " : " closed " + went + ". ") : "") + own.name + (own.name.endsWith("s") ? "' " : "'s ") + "net option premium " + (st.live ? "is " : "was ") + money(own.net, true) + ", " + rank + " sectors." : null;
  const pair = (st.running ? "" : "On " + shortDay(day) + " ") + told.map(([r, verb], i) => r.name + " " + verb[st.live ? 0 : 1] + ", " + money(r.net, true) + (i ? "." : " of net premium.")).join(" ");
  return { facts, used: n, view: envelope("sectors", "Premium by sector", { at, session: day, ...clocked(st), sub: "Every name's net option premium, " + shortDay(day), open: [["SECT", null], ["TIDE", null]],
    figures: [own ? figure(own.name, own.net, "money", { k: "sectorNet", signed: true, on: true, note: went ? of.t + " " + went + " on the day" : null }) : null, figure("All " + n + " sectors", sum, "money", { k: "sectorNet", signed: true }), figure("Below zero", sold + " of " + n, "text", { k: "sectorSold" }), of ? figure(of.t + "'s own options", of.lean, "pct", { k: "sector", signed: true, note: of.gross === null ? null : "on " + money(of.gross) }) : null].filter(Boolean),
    rows: rows.map((r) => { const f = funds.get(r.name); return [r.name, Math.round(r.net), r.fund, f ? round(f.lean, 6) : null, f ? kept(f.chg) : null, f ? f.gross : null]; }), mark: own ? own.name : null, floor: DAY_VIEW.floor,
    other, note: (funds.size ? "Fund columns read that fund's own options and its move." : "The funds were read in another session, so they are left out."),
    line: alone || pair,
  }) };
}
