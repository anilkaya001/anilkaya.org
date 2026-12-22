import { VIEW, count, dayOf, envelope, fact, figure, fin, kept, money, moveOver, nothing, pct, points, price, put, round, rowOf, shortDay, str, stripOf, strikeOf } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { clock } from "./flows-time.js";
import { addSessions, isSession, previousSession } from "./flows-calendar.js";
import { parseOsi } from "./flows-flowlab.js";
import { black76, bsmGreeks, dollarGreeks, impliedVolB76 } from "./flows-quant-bs.js";
import { sliceVolK } from "./flows-quant-smile.js";
import { sliceFromSummary } from "./flows-quant-card.js";
import { smileGate } from "./flows-gate.js";
import { quoted } from "./flows-quant-odds.js";
import { askShareRead } from "./flows-tape-stats.js";
import { askedOf, chanceLine, chanceOf, chanceText, eventSaid, fitOf, fitSaid, heldDays, hillOf, modelOf, pickDay, pricedSaid } from "./flows-ask-chance.js";
import { candlesOf, dated as readAs, engineAt, priceSaid, quoteOf, readSpot, reportOf, sameQuotes } from "./flows-ask-names.js";
import { clocked, past as agoOf, standing } from "./flows-ask-clock.js";

const cents = (v) => formatFixed(v, { dp: 2 });
const apart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b));

const letters = (t) => String(t).replace(/[^A-Z]/g, "");

export function chainOf(row, t) {
  const by = new Map();
  for (const q of row && row.ticker === t && Array.isArray(row.q) ? row.q : []) {
    const o = Array.isArray(q) ? parseOsi(q[0]) : null;
    if (!o || o.root !== letters(t)) continue;
    if (!by.has(o.expiry)) by.set(o.expiry, new Map());
    by.get(o.expiry).set(o.cp.toUpperCase() + o.strike, { bid: fin(q[1]), ask: fin(q[2]), K: o.strike, cp: o.cp.toUpperCase() });
  }
  return by;
}

function expiryOf(days, when, today) {
  if (!days.length) return null;
  if (!when) return null;
  if (when.kind === "today") return days.includes(today) ? today : null;
  if (when.from === when.to) { const d = isSession(when.to) === false ? previousSession(when.to) : when.to; return days.includes(d) ? d : null; }
  const inside = days.filter((d) => d >= when.from && d <= when.to), aim = when.aim || when.to;
  return inside.sort((a, b) => apart(a, aim) - apart(b, aim))[0] || null;
}

const nextTo = (strikes, K) => [strikes.filter((k) => k < K).pop(), strikes.find((k) => k > K)].filter((k) => k !== undefined);

function onStrike(alerts, c) {
  const rows = (alerts && Array.isArray(alerts.rows) ? alerts.rows : []).filter((r) => r && r.t === c.t && r.cp === c.cp && r.exp === c.exp && fin(r.k) === c.K && fin(r.prem) > 0);
  return rows.length ? { n: rows.length, prem: rows.reduce((a, r) => a + r.prem, 0), side: askShareRead(rows).side } : null;
}

const GREEK = Object.freeze({ delta: (G) => "a delta of " + formatFixed(G.delta, { dp: 2 }), gamma: (G) => formatFixed(G.gamma, { dp: 3 }) + " of delta for a dollar", vega: (G, g) => money(g.vegaPt, true) + " for a volatility point", theta: (G, g) => money(g.thetaDay, true) + " a day" });

export function contractLook(card, { ticker: t, right = "C", strike: K, when = null, greek = null, end = null, judge = false } = {}, { cardX = null, strips = null, quotes = null, alerts = null, now = null, today = null } = {}) {
  if (!card || !card.engine) return nothing("No option curve of " + t + " is stored.");
  if (!(fin(K) > 0)) return nothing("That strike could not be read.");
  const cp = right === "P" ? "P" : "C", word = cp === "C" ? "call" : "put", row = quotes && quotes.get(t), chain = chainOf(row, t), q = quoteOf(card, strips, t, { bars: 2, now }), { model, why } = modelOf(card, { cardX, quote: q, now }), held = heldDays(model), listedDays = [...chain.keys()].sort();
  let exp = expiryOf(listedDays, when, today);
  if (!exp && when && when.kind !== "today" && listedDays.length) return nothing("No option of " + t + " is stored for " + (when.from === when.to ? shortDay(when.to) : "those dates") + ".");
  if (!exp) { const p = why ? null : pickDay(model, when, { t, today, report: reportOf(cardX) }); if (!p || p.why) return nothing(why || p.why, p && p.offer); exp = p.day; }
  const shut = when && when.from && when.from === when.to && exp < when.to ? when.to : null, lists = (d) => Boolean((chain.get(d) || new Map()).get(cp + K));
  if (!when && !lists(exp)) exp = listedDays.filter((d) => lists(d) && (!today || d >= today)).sort((a, b) => apart(a, exp) - apart(b, exp))[0] || exp;
  const legs = chain.get(exp) || new Map(), strikes = [...legs.values()].filter((x) => x.cp === cp).map((x) => x.K).sort((a, b) => a - b), leg = legs.get(cp + K) || null, on = shortDay(exp);
  if (!leg && strikes.length) { const near = nextTo(strikes, K); return nothing("No " + strikeOf(K) + " " + word + " of " + t + " is stored for " + on + "; the nearest " + (near.length > 1 ? "are " + near.map(strikeOf).join(" and ") : "is " + strikeOf(near[0])) + "."); }
  const e = engineAt(card, exp), slice = e && smileGate(e.smile).sound ? sliceFromSummary(e) : null, k = slice ? Math.log(K / slice.F) : null, kq = slice && Array.isArray(e.smile.kq) ? e.smile.kq : null, reach = Boolean(kq) && k >= kq[0] - 1e-3 && k <= kq[1] + 1e-3, same = sameQuotes(card, row), curve = slice && reach ? sliceVolK(slice, k) : null;
  const bid = leg && leg.bid > 0 ? leg.bid : null, ask = leg && leg.ask > 0 ? leg.ask : null, two = bid !== null && ask !== null && ask > bid, mid = two ? (bid + ask) / 2 : null, fair = curve === null || !same ? null : black76(e.forward.F, e.forward.D, K, curve, e.T, cp), own = mid === null || !e || !same ? null : impliedVolB76(e.forward.F, e.forward.D, K, e.T, mid, cp), over = fair === null || mid === null ? null : mid - fair;
  const G = curve === null ? null : bsmGreeks({ S: card.engine.spot, K, r: e.forward.r, q: e.forward.qImpl, sigma: curve, T: e.T, type: cp }), g = G && dollarGreeks(G, card.engine.spot);
  const at = str(card.generatedAt), readAt = row && dayOf(row.sessionDate) ? str(row.generatedAt) : null, picked = why ? null : pickDay(model, { kind: "day", from: exp, to: exp, aim: exp }, { t, today }), sound = picked && !picked.why ? picked : null, s = sound ? sound.s : null, S = model.ok ? model.spot : q.px, itm = cp === "C" ? S > K : S < K;
  const asked = askedOf({ price: K, dir: cp === "C" ? "above" : "below" }, S), p = sound ? chanceOf(model, s, asked) : null, met = sound && !itm ? chanceOf(model, s, askedOf({ price: K, touch: true }, S)) : null, even = mid === null ? null : cp === "C" ? K + mid : K - mid, pe = sound && even > 0 ? chanceOf(model, s, askedOf({ price: even, dir: cp === "C" ? "above" : "below" }, S)) : null;
  if (!p && mid === null && G === null) return nothing("Neither a quote nor a sound curve is stored for the " + t + " " + on + " " + strikeOf(K) + " " + word + ".");
  const id = "contract/" + t + "/" + exp + "/" + strikeOf(K) + cp, name = t + " " + on + " " + strikeOf(K) + " " + word, fit = sound ? fitOf(card, sound) : null, event = p && eventSaid(t, asked, on, false), flow = onStrike(alerts, { t, cp, exp, K }), stand = flow ? standing("alerts", { session: alerts.session || alerts.sessionDate, at: alerts.readAt }, now) : null;
  const old = agoOf(q.session, now), rough = Boolean(fit && fit.loose), readDay = dayOf(row && row.sessionDate) || dayOf(card.sessionDate);
  const unquoted = "No two-sided quote is stored for the " + name + ".", asQuoted = two ? name + ": " + cents(bid) + " bid, " + cents(ask) + " ask on " + shortDay(readDay) + ". " : null;
  const judged = () => (!two ? unquoted : !same ? "The curve is of another read, so neither word is said." : curve === null ? "No sound curve reaches it, so neither word is said." : rough ? "The curve holds " + fit.held + " of " + fit.n + " quotes, too few to call it." : within ? "The curve's " + cents(fair) + " lies inside that quote." : "Its middle was " + cents(Math.abs(over)) + (over > 0 ? " over" : " under") + " the curve's " + cents(fair) + ".");
  const within = fair !== null && two && fair >= bid && fair <= ask, richer = over === null ? null : within ? "holds the curve's " + cents(fair) : cents(Math.abs(over)) + (over > 0 ? " over" : " under") + " the curve";
  const facts = [
    p ? fact(id + "/chance", "The market-implied chance that " + event + " is " + chanceText(p) + ".", "card", at, [t], [put(t, "odds", chanceText(p), "market-implied chance", { v: p[0] === p[1] ? p[0] : null, side: asked.side }), put(t, "asked", strikeOf(K), "the strike", { v: K })]) : null,
    met ? fact(id + "/touch", "The chance that " + t + " touches " + strikeOf(K) + " by " + on + " is " + chanceText(met) + ".", "card", at, [t], [put(t, "touch", chanceText(met), "chance of touching the strike on the way", { v: met[0], side: "touch" })]) : null,
    two ? fact(id + "/quote", "The " + name + " was quoted at " + cents(bid) + " bid and " + cents(ask) + " ask" + (readAt ? " at " + clock(readAt) + " on " + shortDay(row.sessionDate) : "") + (richer ? (within ? ", which " : ", its middle ") + richer : "") + ".", "quotes", readAt, [t], [put(t, "bid", cents(bid), "bid", { v: bid }), put(t, "ask", cents(ask), "ask", { v: ask }), richer && !within ? put(t, "edge", richer, "the middle of its quote against the site's curve", { v: over, side: over > 0 ? "over" : "under" }) : null]) : null,
    g ? fact(id + "/greeks", "One " + name + " carried a delta of " + formatFixed(G.delta, { dp: 2 }) + ", " + money(g.vegaPt, true) + " for a volatility point and " + money(g.thetaDay, true) + " a day.", "card", at, [t], [put(t, "delta", formatFixed(G.delta, { dp: 2 }), "delta", { v: G.delta }), put(t, "vega", money(g.vegaPt, true), "dollars for one volatility point", { v: g.vegaPt }), put(t, "theta", money(g.thetaDay, true), "dollars for one day passing", { v: g.thetaDay })]) : null,
    even === null ? null : fact(id + "/even", "Bought at its middle, the " + name + " breaks even at " + price(even) + " on " + on + (pe ? "; the market-implied chance of finishing past that is " + chanceText(pe) : "") + ".", "quotes", readAt, [t], [put(t, "even", price(even), "breakeven at expiry", { v: even }), pe ? put(t, "odds.even", chanceText(pe), "market-implied chance of finishing past breakeven", { v: pe[0], side: asked.side }) : null]),
    flow ? fact(id + "/flow", count(flow.n, "flagged window") + " held on that contract " + (flow.n === 1 ? "carries " : "carry ") + money(flow.prem) + " of premium" + (stand.running ? " so far." : " in the session of " + shortDay(alerts.session || alerts.sessionDate) + "."), "flowalerts", str(alerts.readAt), [t], [put(t, "flow", money(flow.prem), "premium flagged on this contract", { v: flow.prem })]) : null,
    fact(id + "/spot", priceSaid(t, q), q.src, q.at || at, [t], [put(t, "px", price(q.px), "price", { v: q.px })]),
  ].filter(Boolean);
  const marks = [K, even].filter((x) => x > 0).map((x) => round(x, 4)), hill = sound ? hillOf(model, s, [K, even, S]) : [], range = sound ? quoted(model, s) : null;
  return { facts, used: facts.length, view: envelope("contract", name, { ...readAs(sound ? q : { at: readAt || at, session: readDay, src: "card" }, readDay), t, sub: [fitSaid(fit), sound ? count(s, "session") + " out" : null].filter(Boolean).join(", ") || null, open: [["VIEW", t], ["SURF", t]],
    figures: [two ? figure("Bid and ask", cents(bid) + " / " + cents(ask), "text", { k: "quote", note: richer ? (within ? "" : "middle ") + richer : null }) : null, p ? figure("Finishes " + (cp === "C" ? "above " : "below ") + strikeOf(K), chanceText(p), "text", { k: "odds" }) : null, met ? figure("Touches it on the way", chanceText(met), "text", { k: "touch" }) : null, even === null ? null : figure("Breakeven", price(even), "text", { k: "even", note: pe ? chanceText(pe) + " past it" : null }), own === null ? null : figure("Volatility of the quote", own, "pct", { k: "atm", note: curve === null ? null : pct(curve) + " on the curve" })].filter(Boolean),
    exp, s, right: cp, k: K, bid, ask, mid: round(mid, 4), fair: round(fair, 4), within, even: round(even, 4), spot: round(S, 4), marks, hill, kq: range && range.map((x) => round(x, 4)), p: p ? kept(p[0]) : null, flow: flow && { ...flow, session: dayOf(alerts.session || alerts.sessionDate) },
    greeks: g ? [["Delta", formatFixed(G.delta, { dp: 2 }), "for one dollar"], ["Gamma", formatFixed(G.gamma, { dp: 3 }), "delta for one dollar"], ["Vega", money(g.vegaPt, true), "a volatility point"], ["Theta", money(g.thetaDay, true), "a day"]] : [],
    read: { t, touch: false, dir: asked.side, lo: null, hi: null, unit: "price", k: K, right: cp, exp, today: exp === today, joined: null, dates: held.map((x) => ({ e: x.expiry, n: x.s })) },
    note: shut ? "The exchange is closed on " + shortDay(shut) + "; this is " + on + "." : !two ? "No two-sided quote is stored for it." : !same ? "The quote and the curve are of two reads." : curve === null ? "No sound curve reaches this strike." : "Delta and gamma per share; vega and theta per contract, at the quote's read.",
    line: Object.hasOwn(GREEK, greek || "") && !g ? "No " + greek + " is stored for the " + name + ". " + (sound || slice ? "No sound curve reaches that strike." : "No sound curve is stored for that day.") : p && (end === "worthless" || end === "money") ? chanceLine(reads(p, end), "the " + name + " expires " + (end === "money" ? "in the money" : "worthless"), { loose: rough, old })
      : g && Object.hasOwn(GREEK, greek || "") ? name + ": " + GREEK[greek](G, g) + " on " + shortDay(card.sessionDate) + "."
        : greek === "even" ? (even === null ? unquoted : name + ": breaks even at " + price(even) + ", bought at its middle." + (pe ? " " + pricedSaid(pe, rough, old) + " of finishing past it." : ""))
          : greek === "iv" && (own !== null || curve !== null) ? name + ": an implied volatility of " + pct(own ?? curve) + " on " + shortDay(own !== null ? readDay : card.sessionDate) + (own === null ? ", read on the curve." : "." + (curve === null ? "" : " The curve read " + pct(curve) + "."))
            : judge === true ? (two ? asQuoted : "") + judged() : [asQuoted, p ? chanceLine(p, event, { loose: rough, old: two && old === shortDay(readDay) ? null : old }) : null].filter(Boolean).join(two ? "" : " ").trim() }) };
}

const NO_REPORT = Object.freeze({ far: "No two expiries stand close enough to its report to price it.", noisy: "The report's premium is within the noise of the quotes.", "no-premium": "The expiries around its report carry no extra premium." });
const medianOf = (a) => { const x = a.slice().sort((p, q) => p - q), m = x.length >> 1; return x.length ? (x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2) : null; };

const PAST = Object.freeze({ least: 4, most: 12 });
export function ordinaryVariance(card) {
  const p = card && card.panels && card.panels.pricedMove, S = p && (fin(p.spot) ?? readSpot(card)), hi = fin(p && p.realizedHigh), lo = fin(p && p.realizedLow);
  return p && p.status === "ok" && S > 0 && hi > 0 && lo > 0 ? (Math.log(hi / S) ** 2 + Math.log(S / lo) ** 2) / (2 * (fin(p.sessions) || 10)) : null;
}
export function pastDeviation(moves, usual) {
  if (moves.length < PAST.least || usual === null) return null;
  const extra = moves.reduce((a, m) => a + Math.log1p(m) ** 2, 0) / moves.length - usual;
  return extra > 0 ? Math.sqrt(extra) : null;
}

const reads = (p, end) => (end === "worthless" ? [1 - p[1], 1 - p[0]] : p);

const inside = (d, when) => { const from = dayOf(when && when.from), to = dayOf(when && when.to); return from && to ? d >= from && d <= to : null; };

const RECENT = 5;
function justTraded(card, row, next) {
  const n = row ? row("rd") : null, day = dayOf(card && card.sessionDate), d = !next && Number.isInteger(n) && n >= 0 && n <= RECENT && day ? (n === 0 ? day : addSessions(day, -n)) : null, bars = d ? candlesOf(card) : [], i = bars.findIndex((b) => b[0] === d);
  return d ? { d, chg: i > 0 ? bars[i][1] / bars[i - 1][1] - 1 : null } : null;
}

function pastSaid(t, E, about) {
  const rows = (E && Array.isArray(E.events) ? E.events : []).filter((r) => Array.isArray(r) && dayOf(r[0]) && fin(r[3]) !== null && r[3] > -1).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, PAST.most), n = rows.length;
  if (!n) return null;
  const told = (r) => pct(r[3], 2, true), hour = (r) => (r[1] === "postmarket" ? " after the close" : r[1] === "premarket" ? " before the open" : ""), asked = (r) => (r[2] > 0 ? " Options had priced " + pct(r[2]) + " either way." : ""), top = rows.reduce((a, r) => (Math.abs(r[3]) > Math.abs(a[3]) ? r : a)), rose = rows.filter((r) => r[3] > 0).length;
  return about === "last" ? t + "'s last report, of " + shortDay(rows[0][0]) + hour(rows[0]) + ", moved it " + told(rows[0]) + "." + asked(rows[0]) : about === "most" ? "The largest of " + t + "'s last " + count(n, "report move") + " was " + told(top) + ", on the report of " + shortDay(top[0]) + ", " + top[0].slice(0, 4) + "." + asked(top) : t + " rose on " + rose + " of its last " + count(n, "report") + ". The median move was " + pct(medianOf(rows.map((r) => Math.abs(r[3])))) + ", either way.";
}

function reportMove(t, card, cardX, q, when, dated, now, row, about) {
  const E = cardX && cardX.earnings, next = E && E.next, term = cardX && cardX.term, sd = fin(term && term.eventMove && term.eventMove.sd), day = dayOf(card.sessionDate), at = str(card.generatedAt);
  const past = (E && Array.isArray(E.events) ? E.events : []).filter((r) => Array.isArray(r) && dayOf(r[0]) && fin(r[3]) !== null && r[3] > -1).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-PAST.most).map((r) => [r[0], kept(r[3])]), due = next && dayOf(next.d), gone = justTraded(card, row, due), before = past.filter((r) => !(gone && r[0] <= gone.d && apart(gone.d, r[0]) < 6 * 864e5)), mid = medianOf(before.map((r) => Math.abs(r[1]))), dev = pastDeviation(before.map((r) => r[1]), ordinaryVariance(card)), old = past.length || next ? agoOf(card.sessionDate, now) : null;
  const n = next && Number.isInteger(next.sessions) ? next.sessions : null;
  if (!due && !past.length) return nothing("No report is stored for " + t + ".");
  const lo = sd > 0 && q.px ? q.px * (1 - sd) : null, hi = sd > 0 && q.px ? q.px * (1 + sd) : null, code = term && term.silent && term.silent.eventMove, whyNot = due ? NO_REPORT[code] || "No move for the report is stored." : "No date for " + t + "'s next report is stored.";
  const facts = [
    gone ? fact("move/" + t + "/traded", t + " traded its report on " + shortDay(gone.d) + (gone.chg === null ? "" : ", " + pct(gone.chg, 2, true) + " that day") + ".", "card", at, [t], gone.chg === null ? [] : [put(t, "report.day", pct(gone.chg, 2, true), "its move on the day that traded its report", { v: gone.chg, side: gone.chg > 0 ? "up" : gone.chg < 0 ? "down" : null })]) : null,
    due ? fact("move/" + t + "/report", t + "'s next report is dated " + shortDay(due) + (n === null ? "" : ", " + count(n, "session") + " after " + shortDay(day)) + (next.confirmed === true ? "" : ", a date the feed has not confirmed") + ".", "card", at, [t], [put(t, "report", shortDay(due), "the date of its next report")]) : null,
    sd > 0 ? fact("move/" + t + "/event", "Its expiries price one standard deviation of " + pct(sd) + " for the report alone.", "card", at, [t], [put(t, "move.report", pct(sd), "one standard deviation for the report alone", { v: sd })]) : null,
    dev === null ? null : fact("move/" + t + "/deviation", "Measured alike, its last " + count(before.length, "report") + " came to one standard deviation of " + pct(dev) + ", an ordinary session's variance taken out.", "card", at, [t], [put(t, "move.past.sd", pct(dev), "one standard deviation of its past report moves", { v: dev })]),
    mid === null ? null : fact("move/" + t + "/past", "Over its last " + count(before.length, "report") + " " + t + " moved " + pct(mid) + " in a session, either way, at the median.", "card", at, [t], [put(t, "move.past", pct(mid), "median move over past reports", { v: mid })]),
  ].filter(Boolean);
  return { facts, used: facts.length, view: envelope("move", t + ", the move for its report", { at, session: day, live: false, t, sub: due ? "Next on " + shortDay(due) + (next.confirmed === true ? "" : ", not confirmed") : gone ? "Traded on " + shortDay(gone.d) : null, open: [["PRICE", t], ["EARN", null]],
    figures: [gone && gone.chg !== null ? figure("Move on " + shortDay(gone.d), gone.chg, "pct", { k: "chg", signed: true, dp: 2 }) : null, sd > 0 ? figure("One deviation, report alone", sd, "pm", { k: "erImplied", note: price(lo) + " to " + price(hi) }) : null, dev === null ? null : figure("Past reports, one deviation", dev, "pm", { k: "pastSd", note: "the last " + before.length + ", measured alike" }), mid === null ? null : figure("Median past move", mid, "pm", { k: "pastMove", note: "over " + count(before.length, "report") })].filter(Boolean),
    report: due, sd: kept(sd), past, rows: [], spot: round(q.px, 4), closes: [], n: null, read: { t, exp: due, today: false, joined: null, dates: [] }, note: sd > 0 ? null : whyNot,
    line: about && pastSaid(t, E, about) ? pastSaid(t, E, about) : gone ? t + " traded its report on " + shortDay(gone.d) + (gone.chg === null ? "." : ", " + pct(gone.chg, 2, true) + " that day.") + (dated ? " No next date is stored." : mid === null ? "" : " Past ones moved " + pct(mid) + " at the median.") : dated && due && inside(due, when) === null ? t + "'s next report is dated " + shortDay(due) + (next.confirmed === true ? "." : ", not confirmed.") + (sd > 0 ? " Options price " + pct(sd) + " either way for it." : mid === null ? "" : " Past ones moved " + pct(mid) + " at the median.") : due && inside(due, when) !== null ? t + "'s next report is dated " + shortDay(due) + ", " + (inside(due, when) ? "inside" : "outside") + " the dates asked about." : sd > 0 ? (old ? "On " + old + " options priced " : "Options price ") + pct(sd) + " either way for " + t + "'s report, one deviation." + (dev === null ? "" : " Its last " + before.length + " came to " + pct(dev) + ", measured alike.") : mid === null ? whyNot : (due && code === "far" ? t + "'s next report is too far out to price" : due && NO_REPORT[code] ? "Options price no clear move for " + t + "'s report" : "No move for " + t + "'s next report is stored") + ". Past ones moved " + pct(mid) + " at the median." }) };
}

export function moveLook(card, { ticker: t, sessions = null, report = false, past: about = null, when = null, dated = false } = {}, { cardX = null, strips = null, universe = null, now = null } = {}) {
  const row = rowOf(universe, t);
  if (!card || !card.panels) { if (!row) return nothing(t + " is not among the names read each night."); if (report) return nothing("No report history is stored for " + t + "."); }
  const q = card && card.panels ? quoteOf(card, strips, t, { now }) : { px: row("px"), chg: row("chg"), src: "universe", live: false, running: false, at: str(universe.generatedAt), session: dayOf(universe.sessionDate), closes: {} };
  if (report) return reportMove(t, card, cardX, q, when, dated, now, row, about);
  const s = stripOf(strips, t), day = q.session, fresh = q.src === "strips" && s && s.iv30 > 0 ? s.iv30 : null, iv = fresh ?? fin(card && card.x && card.x.vol && card.x.vol.iv30) ?? (row ? row("iv30") : null), at = q.at || str(card && card.generatedAt);
  if (!(iv > 0) || !(q.px > 0)) return nothing("No implied volatility is stored for " + t + ".");
  const over = Number.isInteger(sessions) ? sessions : 0, days = VIEW.moves1.includes(over) || over < 1 || over > VIEW.moveMost ? VIEW.moves1.slice() : [...VIEW.moves1, sessions].sort((a, b) => a - b), n = Number.isInteger(sessions) && days.includes(sessions) ? sessions : 5;
  const then = agoOf(fresh === null ? (card && card.sessionDate) || (universe && universe.sessionDate) : day, now);
  const rows = days.map((d) => { const m = moveOver(iv, d); return [d, kept(m), round(q.px * Math.exp(-m), 4), round(q.px * Math.exp(m), 4)]; }), mine = rows.find((r) => r[0] === n);
  const facts = [fact("move/" + t, "One standard deviation of " + t + "'s stored volatility, " + pct(iv) + " a year, is " + rows.map((r) => pct(r[1]) + " over " + count(r[0], "session")).join(", ") + ".", q.src === "strips" ? "strips" : "card", at, [t], [...rows.map((r) => put(t, "move" + r[0], pct(r[1]), "one standard deviation over " + count(r[0], "session"), { v: r[1] })), put(t, "iv30", pct(iv), "30-day implied volatility", { v: iv })]),
    fact("move/" + t + "/band", "Over " + count(n, "session") + " that runs from " + price(mine[2]) + " to " + price(mine[3]) + ", from " + price(q.px) + ".", q.src, at, [t], [put(t, "band.lo", price(mine[2]), "the lower end of that move", { v: mine[2] }), put(t, "band.hi", price(mine[3]), "the upper end of that move", { v: mine[3] }), put(t, "px", price(q.px), "price", { v: q.px })])];
  return { facts, used: rows.length, view: envelope("move", t + ", the move options imply", { at, session: day, ...clocked(q), t, sub: "One standard deviation at " + pct(iv) + " a year", open: [["PRICE", t], ["ODDS", t]],
    figures: rows.map((r) => figure(count(r[0], "session"), r[1], "pm", { k: "move" + r[0], note: price(r[2]) + " to " + price(r[3]), on: r[0] === n })), rows, n, spot: round(q.px, 4), closes: (q.closes.c || []).slice(-21), iv: kept(iv), report: null, past: [], sd: null, read: { t, exp: null, today: false, joined: null, dates: [], sessions: n }, note: "About two thirds of outcomes fall inside one deviation.",
    line: (then ? "At " + then + "'s volatility one" : "One") + " deviation for " + t + " over " + count(n, "session") + (then ? " was " : " is ") + pct(mine[1]) + "." }) };
}
