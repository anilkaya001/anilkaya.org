import { VIEW, MEASURES, columnOf, count, dayOf, envelope, fact, figure, fin, gapSaid, kept, listed, money, moveOver, nothing, ofYear, pct, points, price, put, richness, round, rowOf, said, shareBelow, shortDay, signOf, str, strikeOf, stripOf, universeOk, yearShare } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { closesOfCard } from "./flows-closes.js";
import { addSessions } from "./flows-calendar.js";
import { clock } from "./flows-time.js";
import { clocked, past, standing } from "./flows-ask-clock.js";
import { impliedVolB76 } from "./flows-quant-bs.js";
import { skewMetrics, sliceVolK } from "./flows-quant-smile.js";
import { sliceFromSummary } from "./flows-quant-card.js";
import { parseOsi } from "./flows-flowlab.js";
import { quoted } from "./flows-quant-odds.js";
import { askedOf, bandOf, byDay, chanceLine, chanceOf, chanceText, eventSaid, fitOf, fitSaid, heldDays, hillOf, middleOf, modelOf, ownChance, ownLaw, pickDay, pricedSaid, quotesAt, quotesText, rest, share, spotAt, wasOn } from "./flows-ask-chance.js";

const LEVEL = Object.freeze({ call_wall: "call", put_wall: "put", max_pain: "pain", zero_gamma: "flip" });
const LEVEL_SAY = Object.freeze({ call: "call wall", put: "put wall", flip: "gamma flip", pain: "max pain" });

export function levelsOf(card) {
  const L = card && card.panels && card.panels.levels, out = {};
  if (L && L.status === "ok" && Array.isArray(L.levels)) for (const l of L.levels) if (l && LEVEL[l.kind] && fin(l.px) !== null && !(l.kind === "max_pain" && l.thin === true)) out[LEVEL[l.kind]] = l.px;
  if (out.flip === undefined && card && fin(card.zeroGamma) !== null) out.flip = card.zeroGamma;
  return out;
}

const levelText = (k, v) => (k === "flip" ? price(v) : strikeOf(v));
const levelSaid = (lv) => ["call", "put", "flip", "pain"].filter((k) => lv[k] !== undefined).map((k) => (k === "pain" ? "" : "the ") + LEVEL_SAY[k] + " at " + levelText(k, lv[k]));
const levelPuts = (t, lv) => ["call", "put", "flip", "pain"].filter((k) => lv[k] !== undefined).map((k) => put(t, k, levelText(k, lv[k]), LEVEL_SAY[k], { v: lv[k] }));

export const readSpot = (card) => {
  const e = card && card.engine, p = (card && card.panels) || {};
  return fin(e && e.spot) ?? fin(p.pricedMove && p.pricedMove.spot) ?? fin(p.levels && p.levels.spot);
};

const fromStrip = (s, now, closes) => { const st = standing("strips", s, now); return { px: s.px, chg: s.chg, src: "strips", live: st.live, running: st.running, at: s.at, session: s.session, closes }; };

export function quoteOf(card, strips, t, { bars = VIEW.closes, now = null } = {}) {
  const s = stripOf(strips, t), closes = closesOfCard(card, { bars, minBars: 2 }), day = dayOf(card && card.sessionDate), c = closes.c || [];
  if (s && s.session && (!day || s.session > day)) return fromStrip(s, now, closes);
  const last = c.length ? c[c.length - 1] : readSpot(card), prev = c.length > 1 ? c[c.length - 2] : null;
  return { px: last, chg: last !== null && prev ? last / prev - 1 : null, src: "card", live: false, running: false, at: str(card && card.generatedAt), session: day, closes };
}

function gapsOf(card, n) {
  const list = card && card.panels && card.panels.context && Array.isArray(card.panels.context.candles) ? card.panels.context.candles : [];
  const days = list.filter((k) => Array.isArray(k) && dayOf(k[0]) === k[0] && fin(k[4]) > 0).map((k) => Date.parse(k[0] + "T00:00:00Z") / 864e5).sort((a, b) => a - b).slice(-n);
  return days.length === n && n > 1 ? days.slice(1).map((d, i) => d - days[i]) : null;
}

const FIRM = /(?:,|\s+(?:&|and))?\s+(?:inc|incorporated|corp|corporation|co|company|ltd|limited|plc|llc|n\.v|s\.a)\.?$/i;
export const firmSaid = (nm) => { const own = str(nm), short = own ? own.replace(FIRM, "").replace(FIRM, "").trim() : ""; return short.length > 1 ? short : own; };

const missing = (t) => nothing(t + " is not among the names read each night.");
const curveless = (t) => nothing("No option curve of " + t + " is stored.");
const stamped = (card) => ({ at: str(card.generatedAt), session: dayOf(card.sessionDate), live: false });
export const dated = (q, day) => ({ at: q.at, session: q.session, ...clocked(q), base: q.src === "strips" && day && day !== q.session ? day : null });

export function priceSaid(t, q, more = "") {
  const px = price(q.px), chg = q.chg === null ? "" : ", " + pct(q.chg, 2, true);
  if (q.live) return t + " is at " + px + (chg && chg + " on the day") + more + ".";
  if (q.running) return t + " was at " + px + " at " + clock(q.at) + chg + more + ".";
  return q.src === "strips" ? t + " ended " + shortDay(q.session) + " at " + px + chg + more + "." : t + " closed at " + px + " on " + shortDay(q.session) + chg + more + ".";
}
const pricePuts = (t, q) => [put(t, "px", price(q.px), "price", { v: q.px }), q.chg === null ? null : put(t, "day", pct(q.chg, 2, true), "change on " + (q.live ? "the day" : shortDay(q.session)), { v: q.chg, side: signOf(q.chg) })];

const ivNow = (strips, t, day, now) => { const s = stripOf(strips, t); return s && s.iv30 > 0 && s.at && s.session && day && s.session > day ? { v: s.iv30, at: s.at, session: s.session, ...standing("strips", s, now) } : null; };
const ivWhen = (n) => (n.running ? clock(n.at) : shortDay(n.session));
const impliedFigure = (iv, own, n, day) => figure("30-day implied", n ? n.v : iv, "pct", { k: "iv30", rail: own, note: [n && iv !== null ? pct(iv) + " at " + shortDay(day) : null, ofYear(own)].filter(Boolean).join(", ") || null });
const impliedFacts = (id, t, iv, own, n, day, source, at) => [
  iv === null ? null : fact(id, t + "'s 30-day implied volatility was " + pct(iv) + " at the close of " + shortDay(day) + (own === null ? "" : ", " + ofYear(own)) + ".", source, at, [t], [put(t, "iv30", pct(iv), "30-day implied volatility", { v: iv }), own === null ? null : put(t, "ivp", own + "%", "share of its past year with a lower implied volatility", { v: own, side: own >= 75 ? "high" : own <= 25 ? "low" : null })]),
  n ? fact(id + "/now", t + "'s 30-day implied volatility read " + pct(n.v) + (n.running ? " at " + clock(n.at) : " at the end of " + shortDay(n.session)) + (iv === null ? "" : ", " + gapSaid(n.v - iv, "the close before")) + ".", "strips", n.at, [t], [put(t, "iv30.now", pct(n.v), "30-day implied volatility at " + ivWhen(n), { v: n.v })]) : null,
].filter(Boolean);

const moveFigure = (iv, n, o = {}) => (moveOver(iv, n) === null ? null : figure("One deviation, " + count(n, "session"), moveOver(iv, n), "pm", { k: "move" + n, ...o }));
const priceFigures = (q, z) => [figure("Price", q.px, "num", { k: "px", dp: 2 }), q.chg === null ? null : figure("Day", q.chg, "pct", { k: "chg", signed: true, dp: 2, note: z === null ? null : formatFixed(Math.abs(z), { dp: 1 }) + " typical days" })];
const moveFact = (id, t, iv, n, q, source, at) => { const m = moveOver(iv, n); return m === null || !(q.px > 0) ? null : fact(id, "One standard deviation of " + t + "'s stored volatility over " + count(n, "session") + " is " + pct(m) + ", from " + price(q.px * Math.exp(-m)) + " to " + price(q.px * Math.exp(m)) + ".", source, at, [t], [put(t, "move" + n, pct(m), "one standard deviation over " + count(n, "session"), { v: m })]); };
const typicalOf = (chg, sig) => (sig > 0 && chg !== null && chg > -1 ? Math.log(1 + chg) / sig : null);

function nameFromRow(t, row, universe, strips, { beside, now, when, today }) {
  const s = stripOf(strips, t), at = str(universe.generatedAt), day = dayOf(universe.sessionDate), q = s && s.session && s.session > day ? fromStrip(s, now, {}) : { px: row("px"), chg: row("chg"), src: "universe", live: false, running: false, at, session: day }, iv = row("iv30"), own = yearShare(universe, t, null), ed = row("ed"), n = ivNow(strips, t, day, now), base = n ? n.v : iv;
  if (q.px === null) return nothing("No price is stored for " + t + ".");
  const gone = !beside && when && today && dayOf(when.from) <= today && !(when.from === when.to && when.to === q.session), z = typicalOf(q.chg, row("sig")), line = (gone ? "Only the last close of " + t + " is stored. " : "") + priceSaid(t, q), facts = [fact("name/" + t, line, q.src, q.at, [t], pricePuts(t, q)), ...impliedFacts("name/" + t + "/iv", t, iv, own, n, day, "universe", at)];
  if (!beside) facts.push(moveFact("name/" + t + "/move", t, base, 10, q, "universe", at));
  return { facts: facts.filter(Boolean), used: facts.length, view: envelope("name", t + ", price and key figures", { ...dated(q, day), t, open: [["PRICE", t]], px: round(q.px, 4), chg: kept(q.chg), closes: [], first: null, last: null, gaps: null, levels: {}, asked: null, band: null, sig: kept(row("sig")), report: null, span: null, note: "No card is stored, so no price line is drawn.",
    figures: [...priceFigures(q, z), iv === null && !n ? null : impliedFigure(iv, own, n, day), beside ? null : moveFigure(base, 10), ed === null || !day ? null : figure("Next report trades", shortDay(addSessions(day, ed)), "text", { k: "report", note: count(ed, "session") + " after " + shortDay(day) }), z === null ? null : figure("Move, in typical days", z, "num", { k: "days", signed: true, dp: 1, spare: true })].filter(Boolean), line }) };
}

export const candlesOf = (card) => ((card && card.panels && card.panels.context && Array.isArray(card.panels.context.candles) ? card.panels.context.candles : []).filter((k) => Array.isArray(k) && dayOf(k[0]) === k[0] && fin(k[4]) > 0).map((k) => [k[0], k[4]]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));

export function spanOf(card, q, when, today) {
  const from = dayOf(when && when.from), to = dayOf(when && when.to);
  if (!from || !to || !today || from > today || from > to) return null;
  const all = candlesOf(card), now = q.src === "strips" && q.px > 0 && to >= q.session && (!all.length || q.session > all[all.length - 1][0]) ? [q.session, q.px] : null, held = all.filter((k) => k[0] >= from && k[0] <= to), end = now || held[held.length - 1] || null, base = all.filter((k) => k[0] < from).pop() || null, first = held[0] || now;
  if (now && !held.length && from === to) return null;
  if (!end || !base) return { gap: end ? "Its stored closes begin on " + shortDay(all[0][0]) + ". " : (from === to ? "No close of that day is stored. " : "No close of those days is stored. ") };
  return { from: first[0], to: end[0], open: base, end, chg: end[1] / base[1] - 1, live: Boolean(now) && (q.live || q.running), n: held.length + (now ? 1 : 0) };
}

function spanSaid(t, s) {
  const way = s.chg > 0 ? (s.live ? " is up " : " rose ") : s.chg < 0 ? (s.live ? " is down " : " fell ") : null, size = pct(Math.abs(s.chg), 2);
  if (way === null) return t + (s.live ? " is level with" : " ended level with") + " its " + shortDay(s.open[0]) + " close, at " + price(s.end[1]) + ".";
  return t + way + size + (s.live ? " since the " + shortDay(s.open[0]) + " close, at " : s.n === 1 ? " on " + shortDay(s.to) + ", to " : " from " + shortDay(s.from) + " to " + shortDay(s.to) + ", to ") + price(s.end[1]) + ".";
}

export function nameLook(card, { ticker: t, price: asked = null, beside = false, when = null } = {}, { universe = null, strips = null, cardX = null, now = null, today = null } = {}) {
  if (!card || !card.panels) { const row = rowOf(universe, t); return row ? nameFromRow(t, row, universe, strips, { beside, now, when, today }) : missing(t); }
  const q = quoteOf(card, strips, t, { now }), lv = levelsOf(card), P = card.panels, vol = card.x && card.x.vol, row = rowOf(universe, t), at = str(card.generatedAt), day = dayOf(card.sessionDate), n = ivNow(strips, t, day, now);
  if (q.px === null) return nothing("No price is stored for " + t + ".");
  const next = cardX && cardX.earnings && cardX.earnings.next, iv = fin(vol && vol.iv30), own = yearShare(universe, t, fin(vol && vol.iv30Pct)), base = n ? n.v : iv, z = typicalOf(q.chg, row ? row("sig") : null), m = beside ? null : moveOver(base, 10);
  const gamma = fin(P.levels && P.levels.zeroGamma && P.levels.zeroGamma.atSpot), days = next && Number.isInteger(next.sessions) && dayOf(next.d) ? next.sessions : null, sure = next && next.confirmed === true;
  const span = beside ? null : spanOf(card, q, when, today), asks = span && !span.gap, spanned = asks ? spanSaid(t, span) : null;
  const figures = [
    ...priceFigures(q, z),
    asks && span.n > 1 ? figure(span.live ? "Since " + shortDay(span.open[0]) : shortDay(span.from) + " to " + shortDay(span.to), span.chg, "pct", { k: "spanMove", signed: true, dp: 2, note: "from " + price(span.open[1]) }) : null,
    iv === null && !n ? null : impliedFigure(iv, own, n, day),
    gamma === null ? null : figure("Dealer gamma, all expiries", gamma, "money", { k: "gex", signed: true, hue: "gamma" }),
    days === null ? null : figure("Next report" + (sure ? "" : ", not confirmed"), shortDay(next.d), "text", { k: "report", note: count(days, "session") + " after " + shortDay(day) }),
    beside ? null : moveFigure(base, 10, { spare: true }),
  ].filter(Boolean);
  const walls = levelSaid(lv), facts = [fact("name/" + t, priceSaid(t, q), q.src, q.at || at, [t], pricePuts(t, q)), ...impliedFacts("name/" + t + "/iv", t, iv, own, n, day, "card", at)];
  if (asks) facts.push(fact("name/" + t + "/span", t + " moved " + pct(span.chg, 2, true) + " from its " + shortDay(span.open[0]) + " close of " + price(span.open[1]) + " to " + price(span.end[1]) + " on " + shortDay(span.to) + ".", span.live ? "strips" : "card", span.live ? q.at : at, [t], [put(t, "span", pct(span.chg, 2, true), "its change over the days asked about", { v: span.chg, side: signOf(span.chg) })]));
  if (m !== null) facts.push(moveFact("name/" + t + "/move", t, base, 10, q, "card", at));
  if (z !== null) facts.push(fact("name/" + t + "/days", t + "'s move " + (q.live ? "on the day" : "on " + shortDay(q.session)) + " is " + formatFixed(z, { dp: 1, plus: true }) + " of its typical days.", q.src, q.at || at, [t], [put(t, "days", formatFixed(z, { dp: 1, plus: true }), "the day's move in typical days", { v: z, side: signOf(z) })]));
  if (walls.length) facts.push(fact("name/" + t + "/levels", t + "'s stored levels are " + listed(walls) + ".", "card", at, [t], levelPuts(t, lv)));
  if (days !== null) facts.push(fact("name/" + t + "/report", t + "'s next report is dated " + shortDay(next.d) + ", " + count(days, "session") + " after " + shortDay(day) + (sure ? "" : ", a date the feed has not confirmed") + ".", "card", at, [t], [put(t, "report", shortDay(next.d), "the date of its next report")]));
  return { facts: facts.filter(Boolean), used: facts.length, view: envelope("name", t + ", price and levels", {
    ...dated(q, day), t, sub: firmSaid(card.nm), open: [["PRICE", t]], figures,
    px: round(q.px, 4), chg: kept(q.chg), closes: q.closes.c || [], first: q.closes.first || null, last: q.closes.d || null, gaps: q.closes.c ? gapsOf(card, q.closes.c.length) : null, levels: lv, asked: fin(asked),
    band: m === null ? null : { lo: round(q.px * Math.exp(-m), 4), hi: round(q.px * Math.exp(m), 4), n: 10 }, sig: kept(row ? row("sig") : null), report: days === null ? null : { d: dayOf(next.d), n: days, sure }, span: asks ? { from: span.from, to: span.to, n: span.n, chg: kept(span.chg) } : null, line: spanned || (span ? span.gap : "") + priceSaid(t, q, walls.length ? "; " + walls[0].replace(/^the /, "") : ""),
  }) };
}

const ownSaid = (own) => (own >= 100 ? "the highest of its year" : own <= 0 ? "the lowest of its year" : "above " + own + "% of its year");

export function volLook(card, { ticker: t, lead = null } = {}, { cardX = null, strips = null, universe = null, now = null } = {}) {
  if (!card || !card.x || !card.x.vol) return volFromRow(t, universe, strips, now, lead);
  const v = card.x.vol, cone = cardX && cardX.cone && cardX.cone.status === "ok" && Array.isArray(cardX.cone.tenors) ? cardX.cone.tenors : [], at = str(card.generatedAt), P = card.panels || {}, pm = P.pricedMove && P.pricedMove.status === "ok" ? P.pricedMove : null;
  const iv = fin(v.iv30), own = yearShare(universe, t, fin(v.iv30Pct)), rv = fin(v.rv21), rvp = fin(v.rv21Pct) === null ? null : round(100 * v.rv21Pct, 0), model = pm && fin(pm.rvForwardGrade) >= 1 ? fin(pm.rvForward) : null, day = dayOf(card.sessionDate), n = ivNow(strips, t, day, now);
  if (iv === null) return nothing("No implied volatility is stored for " + t + ".");
  const tenors = cone.filter((x) => x && fin(x.days) !== null && fin(x.iv) !== null && fin(x.median) !== null)
    .map((x) => ({ d: x.days, iv: kept(x.iv), lo: kept(x.min), q1: kept(x.q1), md: kept(x.median), q3: kept(x.q3), hi: kept(x.max), p: fin(x.pct) === null ? null : round(x.pct * 100, 0) })).sort((a, b) => a.d - b.d);
  return volSaid(t, { iv, own, rv, rvp, model, day, at, tenors, n, span: "Realised, 21 sessions", said: "the last 21 sessions", src: "card", stamp: stamped(card), old: past(day, now), lead });
}

function volFromRow(t, universe, strips, now, lead) {
  const row = rowOf(universe, t), iv = row ? row("iv30") : null;
  if (iv === null) return missing(t);
  const at = str(universe.generatedAt), day = dayOf(universe.sessionDate);
  return volSaid(t, { iv, own: yearShare(universe, t, null), rv: row("rv20"), rvp: null, model: null, day, at, tenors: [], n: ivNow(strips, t, day, now), span: "Realised, a month", said: "the past month", src: "universe", stamp: { at, session: day, live: false }, old: past(day, now), lead });
}

function volLed(lead, t, { iv, own, rv, rvp, day, tenors, n, said, old, gap }) {
  const on = shortDay(day), near = tenors[0], far = tenors[tenors.length - 1], then = old ? "On " + old + " " : "";
  if (lead === "iv") return n ? t + "'s 30-day implied volatility is " + pct(n.v) + ". It was " + pct(iv) + " on " + on + (own === null ? "." : ", " + ownSaid(own) + ".") : t + "'s 30-day implied volatility " + (old ? "was " : "is ") + pct(iv) + (old ? " on " + old : "") + (own === null ? "." : ", " + ownSaid(own) + ".");
  if (lead === "rv" && rv !== null) return t + " realised " + pct(rv) + " over " + said.replace("the last ", "").replace("past ", "") + " to " + on + (rvp === null ? "." : ", " + ownSaid(rvp) + ".");
  if (lead === "vrp" && gap !== null) return then + t + (old ? " implied " : " implies ") + pct(iv) + " against " + pct(rv) + " realised: " + (Math.abs(gap) < 5e-4 ? "level." : points(Math.abs(gap)) + " points " + (gap > 0 ? "over." : "under."));
  if (lead === "term" && near && far && near !== far) return then + t + (old ? " implied " : " implies ") + pct(near.iv) + " at " + near.d + " days, " + pct(far.iv) + " at " + far.d + ": " + (Math.abs(far.iv - near.iv) < 0.01 ? "about flat." : far.iv > near.iv ? "rising." : "falling.");
  return null;
}

function volSaid(t, { iv, own, rv, rvp, model, day, at, tenors, n, span, said, src, stamp, old, lead = null }) {
  const gap = rv === null ? null : iv - rv, vs = model === null ? null : iv - model, word = richness(own, gap);
  const figures = [
    impliedFigure(iv, own, null, day),
    n ? figure("30-day implied, " + ivWhen(n), n.v, "pct", { k: "ivnow", note: Math.abs(n.v - iv) < 5e-4 ? "level since the close" : points(n.v - iv, 1, true) + " points since" }) : null,
    rv === null ? null : figure(span, rv, "pct", { k: "rv", rail: rvp, note: ofYear(rvp) }),
    gap === null ? null : figure("Implied less realised", gap, "pts", { k: "vrp", signed: true }),
    model === null ? null : figure("Site's model, 30 days", model, "pct", { k: "model", note: "implied " + gapSaid(vs), spare: true }),
  ].filter(Boolean);
  const facts = impliedFacts("vol/" + t, t, iv, own, n, day, src, at);
  if (rv !== null) facts.push(fact("vol/" + t + "/realised", t + " realised a volatility of " + pct(rv) + " over " + said + ", and the implied stood " + gapSaid(gap, "it") + ".", src, at, [t], [put(t, "rv", pct(rv), "realised volatility over " + said, { v: rv }), put(t, "gap", gapSaid(gap), "implied against realised", { v: gap, side: gap > 0 ? "over" : gap < 0 ? "under" : null })]));
  if (word !== null && word !== "ordinary") facts.push(fact("vol/" + t + "/word", "By its share of the year and its gap to realised together, " + t + "'s volatility is " + (word === "mixed" ? "mixed: the two do not agree" : word) + ".", src, at, [t], [put(t, "word", word, "rich, cheap or mixed", { side: word })]));
  if (model !== null) facts.push(fact("vol/" + t + "/model", "The site's model puts " + t + "'s volatility over the next 30 days at " + pct(model) + ", and the implied stood " + gapSaid(vs, "it") + ".", "card", at, [t], [put(t, "rv.model", pct(model), "the site's model of the next 30 days' volatility", { v: model })]));
  const near = tenors[0], far = tenors[tenors.length - 1];
  if (near && far && near !== far) facts.push(fact("vol/" + t + "/term", t + "'s implied volatility runs from " + pct(near.iv) + " at " + near.d + " days to " + pct(far.iv) + " at " + far.d + " days.", "card-x", at, [t], [put(t, "iv" + near.d, pct(near.iv), "implied volatility at " + near.d + " days", { v: near.iv }), put(t, "iv" + far.d, pct(far.iv), "implied volatility at " + far.d + " days", { v: far.iv })]));
  const both = own === null ? null : gap === null ? ownSaid(own) : ownSaid(own) + ", " + (Math.abs(gap) < 5e-4 ? "level with realised" : points(Math.abs(gap)) + " points " + (gap > 0 ? "over" : "under") + " realised");
  return { facts, used: facts.length, view: envelope("vol", t + " implied volatility against its own year", { ...stamp, t, sub: tenors.length ? "By days to expiry, " + pct(near.iv, 0) + " to " + pct(far.iv, 0) : null, open: [["VOL", t], ["MAP", t]], figures, tenors, iv: kept(iv), rv: kept(rv), model: kept(model), now: n ? { v: kept(n.v), at: n.at } : null, nowOn: n ? ivWhen(n) : null, rvp, word,
    line: volLed(lead, t, { iv, own, rv, rvp, day, tenors, n, said, old, gap }) || (both === null ? t + "'s 30-day implied volatility was " + pct(iv) + " on " + shortDay(day) + "." : old ? t + "'s volatility was " + (word === null ? pct(iv) : word) + " on " + old + ". It stood " + (own <= 0 || own >= 100 ? "at " : "") + both + "." : t + "'s volatility is " + (word === null ? pct(iv) : word) + ": " + both + ".") }) };
}

export const engineAt = (card, day) => (card && card.engine && Array.isArray(card.engine.expiries) ? card.engine.expiries : []).find((e) => e && e.expiry === day) || null;

export function sameQuotes(card, row) {
  const held = card && card.engine && card.engine.quotes;
  return Boolean(row && held && typeof held.at === "string" && row.generatedAt === held.at && Array.isArray(row.q));
}

function ticksOf(card, e, row) {
  if (!sameQuotes(card, row)) return null;
  const { F, D } = e.forward, kq = e.smile.kq, out = new Map(), letters = String(row.ticker).replace(/[^A-Z]/g, "");
  for (const q of row.q) {
    const o = Array.isArray(q) ? parseOsi(q[0]) : null;
    if (!o || o.root !== letters || o.expiry !== e.expiry || !(q[1] > 0) || !(q[2] > q[1]) || (o.cp === "c") !== (o.strike >= F)) continue;
    const k = Math.log(o.strike / F);
    if (k < kq[0] - 1e-3 || k > kq[1] + 1e-3) continue;
    const type = o.cp === "c" ? "C" : "P", b = impliedVolB76(F, D, o.strike, e.T, q[1], type), a = impliedVolB76(F, D, o.strike, e.T, q[2], type);
    if (b !== null && a !== null) out.set(o.strike, [o.strike, kept(round(b, 5)), kept(round(a, 5))]);
  }
  return out.size ? [...out.values()].sort((x, y) => x[0] - y[0]).slice(0, 160) : null;
}

const readBack = (t, picked, model, asked) => ({ t, touch: Boolean(asked && asked.touch), dir: asked ? asked.side : null, lo: asked && asked.lo !== null ? round(asked.lo, 4) : null, hi: asked && asked.hi !== null ? round(asked.hi, 4) : null, unit: asked && asked.pct ? "pct" : "price", k: asked && asked.k !== null ? round(asked.k, 4) : null, exp: picked.day, today: picked.s === 0 || picked.today, joined: picked.joined, dates: heldDays(model).map((q) => ({ e: q.expiry, n: q.s })) });

export function smileLook(card, { ticker: t, when = null, level = false } = {}, { cardX = null, strips = null, quotes = null, now = null, today = null } = {}) {
  if (!card || !card.engine) return curveless(t);
  const at = str(card.generatedAt), { model, why } = modelOf(card, { cardX, quote: quoteOf(card, strips, t, { bars: 2, now }), now }), picked = why ? { why } : pickDay(model, when, { t, today, report: reportOf(cardX) });
  if (picked.why) return nothing(picked.why, picked.offer);
  if (picked.joined) return nothing("No " + shortDay(picked.day) + " curve of " + t + " is stored; " + (picked.joined[0] ? "those beside it are " + shortDay(picked.joined[0]) + " and " + shortDay(picked.joined[1]) : "the first is " + shortDay(picked.joined[1])) + ".", { t, exp: picked.joined[1], dates: heldDays(model).map((q) => ({ e: q.expiry, n: q.s })) });
  const e = engineAt(card, picked.day), slice = e && sliceFromSummary(e), kq = e && Array.isArray(e.smile.kq) && fin(e.smile.kq[0]) !== null && fin(e.smile.kq[1]) !== null ? e.smile.kq : null;
  if (!slice || !kq) return nothing("The " + shortDay(picked.day) + " curve of " + t + " could not be read.");
  const F = slice.F, sk = skewMetrics(slice), curve = Array.from({ length: VIEW.curve }, (_, i) => { const k = kq[0] + ((kq[1] - kq[0]) * i) / (VIEW.curve - 1); return [round(F * Math.exp(k), 4), round(sliceVolK(slice, k), 5)]; }).filter((x) => x[1] !== null);
  const volK = (K) => sliceVolK(slice, Math.log(K / F)), atm = sliceVolK(slice, 0), p25 = sk ? sk.strikes.put25 : null, c25 = sk ? sk.strikes.call25 : null, vp = p25 === null ? null : volK(p25), vc = c25 === null ? null : volK(c25), rr = vp === null || vc === null ? null : vp - vc, fly = rr === null ? null : (vp + vc) / 2 - atm;
  const old = past(card.sessionDate, now), fit = fitOf(card, picked), row = quotes && quotes.get(t), ticks = ticksOf(card, e, row), on = shortDay(picked.day), steep = rr === null ? null : points(Math.abs(rr)) + " points " + (rr >= 0 ? "over" : "under");
  const facts = [fact("smile/" + t + "/" + picked.day, t + "'s implied volatility for " + on + " was " + pct(atm) + " at the money" + (steep ? ", with its 25-delta put " + steep + " its 25-delta call" : "") + (fit ? ", " + fitSaid(fit) : "") + ".", "card", at, [t], [put(t, "atm", pct(atm), "at-the-money volatility for " + on, { v: atm }), rr === null ? null : put(t, "skew", points(Math.abs(rr)) + " points", "25-delta put against 25-delta call", { v: rr, side: rr >= 0 ? "over" : "under" })])];
  return { facts, used: 1, view: envelope("smile", t + " smile for " + on, { ...stamped(card), t, sub: fitSaid(fit) || null, open: [["SURF", t], ["MAP", t]],
    figures: [figure("At the money", atm, "pct", { k: "atm" }), rr === null ? null : figure("25\u0394 put less call", rr, "pts", { k: "skew", signed: true }), fly === null ? null : figure("25\u0394 wings less at the money", fly, "pts", { k: "fly", signed: true })].filter(Boolean),
    exp: picked.day, F: round(F, 4), spot: round(readSpot(card), 4), atm: kept(atm), curve, ticks: ticks || [], put25: p25 === null ? null : round(p25, 4), call25: c25 === null ? null : round(c25, 4), read: readBack(t, picked, model, null), note: ticks ? null : "The quotes behind this curve are not stored.",
    line: steep && level !== true ? (old ? "On " + old + " a" : "A") + " 25-delta put " + (old ? "carried " : "carries ") + points(Math.abs(rr)) + " volatility points " + (rr >= 0 ? "more" : "less") + " than the call." : level === true ? (old ? "On " + old + " " : "") + t + "'s " + on + " volatility " + (old ? "was " : "is ") + pct(atm) + " at the money." + (steep ? " Its 25-delta put " + (old ? "carried " : "carries ") + points(Math.abs(rr)) + " points " + (rr >= 0 ? "more" : "less") + " than the call." : "") : t + "'s " + on + " volatility was " + pct(atm) + " at the money." + (old ? " That was on " + old + "." : "") }) };
}

export const reportOf = (cardX) => (cardX && cardX.earnings && cardX.earnings.next) || null;

const sidesOf = { above: "above", below: "below", between: "between", outside: "outside", touch: "touch" };

export function oddsLook(card, call = {}, { cardX = null, strips = null, quotes = null, now = null, today = null } = {}) {
  const t = call.ticker;
  if (!card || !card.engine) return curveless(t);
  const q = quoteOf(card, strips, t, { bars: 2, now }), at = str(card.generatedAt), { model, why } = modelOf(card, { cardX, quote: q, now });
  if (why) return nothing(why + " No chance is read for " + t + ".");
  const picked = pickDay(model, call.when || null, { t, today, report: reportOf(cardX) });
  if (picked.why) return nothing(picked.why, picked.offer);
  const old = past(q.session, now), s = picked.s, S = spotAt(model, s), core = fin(call.central), mid = core === null ? null : middleOf(model, s, core), asked = core !== null ? mid && askedOf({ range: { ...mid, unit: "price", out: false } }, S) : askedOf(call, S, q.chg > -1 ? q.px / (1 + q.chg) : null), day = dayOf(card.sessionDate), on = shortDay(picked.day);
  if (!asked) return nothing(core === null ? "That price could not be read for " + t + "." : "The quotes of " + t + " for " + on + " do not reach across the middle " + pct(core, 0) + ".");
  if (asked.stay && asked.side && (asked.side === "above" ? S <= asked.k : S >= asked.k)) return nothing(t + " is already " + (asked.side === "above" ? "below " : "above ") + strikeOf(round(asked.k, 2)) + ", at " + price(S) + ".");
  const p = asked.kind === "either" ? chanceOf(model, s, { ...asked, kind: "above" }) : chanceOf(model, s, asked);
  if (asked.kind !== "where" && !p) return nothing("The quotes of " + t + " for " + on + " do not reach that price.");
  const fit = fitOf(card, picked), own = ownLaw(card, model, s), finish = asked.kind === "touch" ? chanceOf(model, s, { ...asked, kind: asked.k > S ? "above" : "below" }) : null, m = asked.kind === "either" ? ownChance(own, { ...asked, kind: "above" }) : ownChance(own, asked);
  const K = asked.k === null ? null : strikeOf(round(asked.k, 2)), row = quotes && quotes.get(t), w = asked.k === null || asked.kind === "touch" ? null : quotesAt(model, picked, asked.k, row, t), loose = Boolean(fit && fit.loose), leads = loose && w !== null && w.day === null, below = asked.kind === "below", range = w && quotesText(w, below);
  const kq = quoted(model, s), band = bandOf(model, s), half = band[1] !== null && band[3] !== null ? price(band[1]) + " to " + price(band[3]) : null, exact = p && share(p[0]) === share(p[1]), text = p && chanceText(p), id = "odds/" + t + "/" + picked.day, event = eventSaid(t, asked.kind === "either" ? { ...asked, kind: "above", side: "above" } : asked, on, s === 0 || picked.today);
  const by = asked.kind === "where" || asked.kind === "either" ? byDay(model, { ...asked, kind: "above", k: asked.k ?? S }) : byDay(model, asked), hill = hillOf(model, s, [asked.k, asked.lo, asked.hi, S]), marks = [asked.k, asked.lo, asked.hi].filter((x) => x !== null).map((x) => round(x, 4));
  const more = leads ? " The fitted curve " + (old ? "said " : "says ") + text + "." : loose && w ? " Quotes of " + shortDay(w.day) + " allowed " + range + " at that distance." : asked.kind === "touch" && finish && !asked.stay ? " Finishing " + (asked.k > S ? "above" : "below") + " it " + (old ? "was " : "is ") + chanceText(finish) + "." : "";
  const plain = mid ? "Options place" + (old ? "d " : " ") + (loose ? "about " : "") + pct(core, 0) + " of " + t + "'s " + on + " finishes between " + price(mid.lo) + " and " + price(mid.hi) + "."
    : asked.kind === "where" ? (half ? "Options place" + (old ? "d" : "") + " half of " + t + "'s " + on + " finishes between " + price(band[1]) + " and " + price(band[3]) + "." : t + "'s quotes do not reach across the middle half on " + on + ".")
    : asked.kind === "either" ? pricedSaid(p, loose, old) + " " + t + " finishes above " + K + ", " + rest(p[0]) + " below" + (s === 0 || picked.today ? ", today." : ", on " + on + ".") : null;
  const says = plain === null ? chanceLine(p, event, { loose: loose || asked.kind === "touch", range: leads ? range : null, old, more }) : old ? wasOn(plain, more, old) : plain + more;
  const beyond = Boolean(kq) && marks.some((x) => x < kq[0] * 0.995 || x > kq[1] * 1.005), end = beyond ? strikeOf(round(marks.some((x) => x > kq[1]) ? kq[1] : kq[0], 0)) : null;
  const rep = call.when && call.when.kind === "report" ? reportOf(cardX) : null;
  const shut = call.when && call.when.from && call.when.from === call.when.to && picked.day < call.when.to ? call.when.to : null;
  const notes = [shut ? "The exchange is closed on " + shortDay(shut) + "; this is " + on + "." : null, rep && dayOf(rep.d) ? "Its report is dated " + shortDay(rep.d) + "; this is the " + (call.when.how === "before" ? "last curve before it." : "first curve past it.") : null, beyond ? "Quotes for that day end near " + end + ", so the chance is a bound." : null, picked.joined ? "No option expires that day; it is read between " + (picked.joined[0] ? shortDay(picked.joined[0]) + " and " + shortDay(picked.joined[1]) : "now and " + shortDay(picked.joined[1])) + "." : null, asked.kind === "touch" ? "Touching is solved along the same curves, day by day." : null].filter(Boolean);
  const carried = Math.abs(model.ok ? model.read.move : 1) < 5e-5 ? "" : ", carried from the " + shortDay(day) + " curves to " + price(S), facts = [], place = asked.kind === "either" ? "odds.above" : asked.kind === "touch" ? "touch" : "odds";
  if (p) facts.push(fact(id + "/" + (marks.join("-") || "where") + "/" + asked.kind, "The market-implied chance that " + event + (asked.pct && asked.lo !== null ? ", " + (asked.kind === "between" ? "from " : "outside ") + strikeOf(round(asked.lo, 2)) + " to " + strikeOf(round(asked.hi, 2)) + "," : "") + " is " + text + (asked.kind === "either" ? ", and below it " + rest(p[0]) : "") + carried + ".", "card", at, [t], [put(t, place, text, asked.kind === "touch" ? "chance of touching it on the way" : "market-implied chance", { v: exact ? (p[0] + p[1]) / 2 : null, side: asked.stay ? null : asked.kind === "either" ? "above" : sidesOf[asked.kind] }), asked.kind === "either" ? put(t, "odds.below", rest(p[0]), "market-implied chance of finishing below", { v: 1 - p[0], side: "below" }) : null, K === null ? null : put(t, "asked", K, "the price asked about", { v: asked.k }), asked.lo === null ? null : put(t, "asked.lo", strikeOf(round(asked.lo, 2)), "the lower price asked about", { v: asked.lo }), asked.hi === null ? null : put(t, "asked.hi", strikeOf(round(asked.hi, 2)), "the upper price asked about", { v: asked.hi })]));
  if (finish && !asked.stay) facts.push(fact(id + "/finish", "The chance of finishing " + (asked.k > S ? "above " : "below ") + K + " is " + chanceText(finish) + "; touching on the way is likelier than finishing there.", "card", at, [t], [put(t, "odds", chanceText(finish), "chance of finishing past it", { v: finish[0], side: asked.k > S ? "above" : "below" })]));
  if (w) facts.push(fact(id + "/quotes", w.day ? "On " + shortDay(w.day) + " the listed call and put spreads allowed " + range + " for a finish that far from the price." : "The listed call and put spreads allow " + range + " for the same.", "quotes", str(row.generatedAt), [t], [put(t, "quotes", range, "the range the listed quotes allow")]));
  if (m !== null) facts.push(fact(id + "/model", "The site's model-implied chance of the same is " + share(m) + ".", "card", at, [t], [put(t, "odds.model", share(m), "the site's own model's chance", { v: m, side: asked.kind === "either" ? "above" : sidesOf[asked.kind] })]));
  if (half) facts.push(fact(id + "/band", "For " + on + " options place half of the finishes of " + t + " between " + price(band[1]) + " and " + price(band[3]) + ".", "card", at, [t], [put(t, "half.lo", price(band[1]), "a quarter of finishes fall below it", { v: band[1] }), put(t, "half.hi", price(band[3]), "a quarter of finishes fall above it", { v: band[3] })]));
  facts.push(fact(id + "/spot", priceSaid(t, q), q.src, q.at || at, [t], pricePuts(t, q)));
  if (fit) facts.push(fact(id + "/fit", "The curve behind it holds " + fitSaid(fit) + ".", "card", at, [t], [put(t, "fit", fit.held + " of " + fit.n, "quotes inside their spread", { v: fit.share })]));
  const title = mid ? t + ", the middle " + pct(core, 0) + " " + (s === 0 ? "today" : "on " + on) : asked.kind === "where" ? t + ", where it finishes " + (s === 0 ? "today" : "on " + on) : asked.kind === "either" ? t + ", above or below " + K + (s === 0 ? " today" : " on " + on) : event, head = asked.kind === "touch" ? (asked.stay ? "Never touches it" : "Touches it on the way") : asked.kind === "either" ? "Finishes above " + K : "Options price";
  return { facts, used: facts.length, view: envelope("odds", title.length <= 64 ? title : t + " on " + on, {
    at: q.at || at, session: q.session, ...clocked(q), base: q.src === "strips" && day !== q.session ? day : null, t, sub: [fitSaid(fit), s === 0 ? "what is left of today" : count(s, "session") + " out"].filter(Boolean).join(", "), open: [["ODDS", t], ["SURF", t]],
    figures: [mid ? figure("Middle range", price(mid.lo) + " to " + price(mid.hi), "text", { k: "middle", note: pct(core, 0) + " of its finishes" }) : p ? (leads ? figure("Quotes allow", range, "text", { k: "quotes" }) : figure(head, text, "text", { k: "odds" })) : null, leads && !mid ? figure("The fitted curve", text, "text", { k: "odds" }) : null, asked.kind === "either" ? figure("Finishes below", rest(p[0]), "text", { k: "odds" }) : null, finish && !asked.stay ? figure("Finishes past it", chanceText(finish), "text", { k: "odds" }) : null, range && !leads ? figure(w.day ? "Quotes allowed, " + shortDay(w.day) : "Quotes allow", range, "text", { k: "quotes", note: w.day ? "at that distance" : null }) : null, m === null ? null : figure("Site's model", share(m), "text", { k: "oddsModel" }), asked.k !== null && !asked.flat && Math.abs(asked.k / S - 1) >= 5e-4 ? figure("From the price", asked.k / S - 1, "pct", { k: "from", signed: true, spare: true }) : null, half ? figure("Half finish inside", half, "text", { k: "half", spare: asked.kind !== "where" }) : null].filter(Boolean).slice(0, 5),
    exp: picked.day, s, kind2: asked.kind, k: asked.k === null ? null : round(asked.k, 4), marks, p: p ? kept(p[0]) : null, spot: round(S, 4), kq: kq && kq.map((x) => round(x, 4)), beyond, band, by, hill, own: own ? hill.map((x) => round(own(x[0]), 5)) : null, fit, read: readBack(t, picked, model, asked), note: notes[0] || null, more: notes.slice(1), line: says,
  }) };
}
