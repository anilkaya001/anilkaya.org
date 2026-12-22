import { VIEW, MEASURES, columnOf, count, dayOf, envelope, fact, figure, fin, kept, listed, money, nothing, pct, points, price, round, rowOf, said, shareBelow, shortDay, str, strikeOf, stripOf, universeOk } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { closesOfCard } from "./flows-closes.js";
import { clock } from "./flows-time.js";
import { riskNeutralCdf, riskNeutralQuantile, lawCdf } from "./flows-quant-density.js";
import { skewMetrics, sliceVolK } from "./flows-quant-smile.js";
import { lawAtSessions, sliceFromSummary } from "./flows-quant-card.js";
import { smileGate } from "./flows-gate.js";

const LEVEL = Object.freeze({ call_wall: "call", put_wall: "put", max_pain: "pain", zero_gamma: "flip" });

export function levelsOf(card) {
  const L = card && card.panels && card.panels.levels, out = {};
  if (L && L.status === "ok" && Array.isArray(L.levels)) for (const l of L.levels) if (l && LEVEL[l.kind] && fin(l.px) !== null) out[LEVEL[l.kind]] = l.px;
  if (out.flip === undefined && card && fin(card.zeroGamma) !== null) out.flip = card.zeroGamma;
  return out;
}

const levelSaid = (lv) => [lv.call === undefined ? null : "the call wall at " + strikeOf(lv.call), lv.put === undefined ? null : "the put wall at " + strikeOf(lv.put), lv.flip === undefined ? null : "the gamma flip at " + price(lv.flip), lv.pain === undefined ? null : "max pain at " + strikeOf(lv.pain)].filter(Boolean);

const spotOf = (card) => {
  const e = card && card.engine, p = (card && card.panels) || {};
  return fin(e && e.spot) ?? fin(p.pricedMove && p.pricedMove.spot) ?? fin(p.levels && p.levels.spot);
};

export function quoteOf(card, strips, t, bars = VIEW.closes) {
  const live = stripOf(strips, t), closes = closesOfCard(card, { bars, minBars: 2 }), day = dayOf(card && card.sessionDate), kept = closes.c || [];
  if (live && (!day || !live.session || live.session >= day)) return { px: live.px, chg: live.chg, live: true, at: live.at, session: live.session, closes };
  const last = kept.length ? kept[kept.length - 1] : spotOf(card), prev = kept.length > 1 ? kept[kept.length - 2] : null;
  return { px: last, chg: last !== null && prev ? last / prev - 1 : null, live: false, at: str(card && card.generatedAt), session: day, closes };
}

function gapsOf(card, n) {
  const list = card && card.panels && card.panels.context && Array.isArray(card.panels.context.candles) ? card.panels.context.candles : [];
  const days = list.filter((k) => Array.isArray(k) && dayOf(k[0]) === k[0] && fin(k[4]) > 0).map((k) => Date.parse(k[0] + "T00:00:00Z") / 864e5).sort((a, b) => a - b).slice(-n);
  return days.length === n && n > 1 ? days.slice(1).map((d, i) => d - days[i]) : null;
}

const priced = (q) => (q.live ? " at " + clock(q.at) + (q.session ? " on " + q.session : "") : " at the close of " + q.session);
const missing = (t) => nothing("No card is stored for " + t + ", so nothing about it was drawn.");
const stamped = (card, q = null) => (q && q.live ? { at: q.at, session: q.session, live: true } : { at: str(card.generatedAt), session: dayOf(card.sessionDate), live: false });
const ofYear = (p) => (p === null ? null : "above " + pct(p, 0) + " of its year");
const gapSaid = (gap) => points(Math.abs(gap)) + " points " + (gap >= 0 ? "over" : "under");
const ivSince = (strips, t, day) => { const s = stripOf(strips, t); return s && s.iv30 > 0 && s.at && s.session && day && s.session > day ? s : null; };
const impliedFigure = (iv, own, now, day) => figure("30-day implied", now ? now.iv30 : iv, "pct", { rail: own === null ? null : round(own * 100, 0), note: [now && iv !== null ? pct(iv) + " at " + shortDay(day) : null, ofYear(own)].filter(Boolean).join(", ") || null });
const impliedFacts = (id, t, iv, own, now, day, source, at, place = "") => [
  iv === null ? null : fact(id, t + "'s 30-day implied volatility was " + pct(iv) + (now ? " at the close of " + day : "") + (own === null ? "" : ", above " + pct(own, 0) + " of its past year") + place + ".", source, at, [t]),
  now ? fact(id + "/now", t + "'s 30-day implied volatility read " + pct(now.iv30) + " at " + clock(now.at) + " on " + now.session + (iv === null ? "" : Math.abs(now.iv30 - iv) < 5e-4 ? ", level with that close" : ", " + gapSaid(now.iv30 - iv) + " that close") + ".", "strips", now.at, [t]) : null,
].filter(Boolean);

function nameFromRow(t, row, universe, strips) {
  const live = stripOf(strips, t), px = live ? live.px : row("px"), chg = live ? live.chg : row("chg"), iv = row("iv30"), own = row("ivp") === null ? null : row("ivp") / 100, im5 = row("im5"), sig = row("sig"), ed = row("ed"), at = str(universe.generatedAt), day = dayOf(universe.sessionDate), now = ivSince(strips, t, day), q = { px, chg, live: Boolean(live), at: live ? live.at : at, session: live ? live.session : day };
  if (px === null) return nothing("No price is stored for " + t + ".");
  const z = sig > 0 && chg !== null && chg > -1 ? Math.log(1 + chg) / sig : null, facts = [fact("name/" + t, t + " traded at " + price(px) + priced(q) + (chg === null ? "" : ", " + pct(chg, 2, true) + " on the day") + ".", live ? "strips" : "universe", q.at, [t])];
  facts.push(...impliedFacts("name/" + t + "/iv", t, iv, own, now, day, "universe", at));
  if (im5 !== null) facts.push(fact("name/" + t + "/move", "Options priced a move of " + pct(im5) + " either way in " + t + " over 5 days.", "universe", at, [t]));
  return { facts, used: facts.length, view: envelope("name", t + ", price and key figures", { at: q.at, session: q.session, live: q.live, base: q.live && day !== q.session ? day : null, t, open: [["PRICE", t]], px: round(px, 4), chg: kept(chg), closes: [], first: null, last: null, gaps: null, levels: {}, asked: null, band: null, note: "No card is stored, so no price line is drawn.",
    figures: [iv === null && !now ? null : impliedFigure(iv, own, now, day), im5 === null ? null : figure("Implied, 5 days", im5, "pm"), z === null ? null : figure("Move, in typical days", z, "num", { signed: true, dp: 1 }), ed === null ? null : figure("Next report", count(ed, "session"), "text", { note: "after " + shortDay(day) })].filter(Boolean),
    line: t + " is at " + price(px) + (chg === null ? "." : ", " + pct(chg, 2, true) + " on the day.") }) };
}

export function nameLook(card, { ticker: t, price: asked = null } = {}, { universe = null, strips = null, cardX = null } = {}) {
  if (!card || !card.panels) { const row = rowOf(universe, t); return row ? nameFromRow(t, row, universe, strips) : missing(t); }
  const q = quoteOf(card, strips, t), lv = levelsOf(card), P = card.panels, vol = card.x && card.x.vol, row = rowOf(universe, t), at = str(card.generatedAt), day = dayOf(card.sessionDate), now = ivSince(strips, t, day);
  if (q.px === null) return nothing("No price is stored for " + t + ".");
  const pm = P.pricedMove && P.pricedMove.status === "ok" && fin(P.pricedMove.impliedMove) !== null && Number.isInteger(P.pricedMove.sessions) ? P.pricedMove : null, next = cardX && cardX.earnings && cardX.earnings.next;
  const iv = fin(vol && vol.iv30), own = fin(vol && vol.iv30Pct), sig = row ? row("sig") : null, z = sig > 0 && q.chg !== null && q.chg > -1 ? Math.log(1 + q.chg) / sig : null;
  const gamma = fin(P.levels && P.levels.zeroGamma && P.levels.zeroGamma.atSpot), days = next && Number.isInteger(next.sessions) && dayOf(next.d) ? next.sessions : null, sure = next && next.confirmed === true;
  const figures = [
    iv === null && !now ? null : impliedFigure(iv, own, now, day),
    pm ? figure("Implied, " + count(pm.sessions, "session"), pm.impliedMove, "pm") : null,
    z === null ? null : figure("Move, in typical days", z, "num", { signed: true, dp: 1 }),
    gamma === null ? null : figure("Dealer gamma per 1%", gamma, "money", { signed: true, hue: "gamma" }),
    days === null ? null : figure("Next report" + (sure ? "" : ", not confirmed"), shortDay(next.d), "text", { note: count(days, "session") }),
  ].filter(Boolean);
  const facts = [fact("name/" + t, t + " traded at " + price(q.px) + priced(q) + (q.chg === null ? "" : ", " + pct(q.chg, 2, true) + " on the day") + ".", q.live ? "strips" : "card", q.at || at, [t])];
  facts.push(...impliedFacts("name/" + t + "/iv", t, iv, own, now, day, "card", at));
  if (pm) facts.push(fact("name/" + t + "/move", "Options priced a move of " + pct(pm.impliedMove) + " either way in " + t + " over " + count(pm.sessions, "session") + (fin(pm.impliedLow) !== null && fin(pm.impliedHigh) !== null ? ", from " + price(pm.impliedLow) + " to " + price(pm.impliedHigh) : "") + ".", "card", at, [t]));
  const walls = levelSaid(lv);
  if (walls.length) facts.push(fact("name/" + t + "/levels", t + "'s stored levels are " + listed(walls) + ".", "card", at, [t]));
  if (days !== null) facts.push(fact("name/" + t + "/report", t + "'s next report is dated " + next.d + ", " + count(days, "session") + " after " + card.sessionDate + (sure ? "" : ", a date the feed has not confirmed") + ".", "card", at, [t]));
  return { facts, used: facts.length, view: envelope("name", t + ", price and levels", {
    ...stamped(card, q), base: q.live && day !== q.session ? day : null, t, sub: str(card.nm), open: [["PRICE", t]], figures,
    px: round(q.px, 4), chg: kept(q.chg), closes: q.closes.c || [], first: q.closes.first || null, last: q.closes.d || null, gaps: q.closes.c ? gapsOf(card, q.closes.c.length) : null, levels: lv, asked: fin(asked),
    band: pm && fin(pm.impliedLow) !== null && fin(pm.impliedHigh) !== null ? { lo: round(pm.impliedLow, 4), hi: round(pm.impliedHigh, 4), n: pm.sessions } : null,
    line: t + " is at " + price(q.px) + (q.chg === null ? "" : ", " + pct(q.chg, 2, true) + " on the day") + (walls.length ? "; " + walls[0].replace(/^the /, "") + "." : "."),
  }) };
}

export function volLook(card, { ticker: t } = {}, { cardX = null, strips = null } = {}) {
  if (!card || !card.x || !card.x.vol) return missing(t);
  const v = card.x.vol, cone = cardX && cardX.cone && cardX.cone.status === "ok" && Array.isArray(cardX.cone.tenors) ? cardX.cone.tenors : [], at = str(card.generatedAt), P = card.panels || {}, pm = P.pricedMove && P.pricedMove.status === "ok" ? P.pricedMove : null;
  const iv = fin(v.iv30), own = fin(v.iv30Pct), rv = fin(v.rv21), rvp = fin(v.rv21Pct), model = pm && fin(pm.rvForwardGrade) >= 1 ? fin(pm.rvForward) : null, day = dayOf(card.sessionDate), now = ivSince(strips, t, day);
  if (iv === null) return nothing("No implied volatility is stored for " + t + ".");
  const tenors = cone.filter((x) => x && fin(x.days) !== null && fin(x.iv) !== null && fin(x.median) !== null)
    .map((x) => ({ d: x.days, iv: kept(x.iv), lo: kept(x.min), q1: kept(x.q1), md: kept(x.median), q3: kept(x.q3), hi: kept(x.max), p: fin(x.pct) === null ? null : round(x.pct * 100, 0) })).sort((a, b) => a.d - b.d);
  const gap = rv === null ? null : iv - rv, vs = model === null ? null : iv - model;
  const figures = [
    impliedFigure(iv, own, null, day),
    now ? figure("30-day implied, " + clock(now.at), now.iv30, "pct", { note: Math.abs(now.iv30 - iv) < 5e-4 ? "level since the close" : points(now.iv30 - iv, 1, true) + " points since" }) : null,
    rv === null ? null : figure("Realised, 21 sessions", rv, "pct", { rail: rvp === null ? null : round(rvp * 100, 0), note: ofYear(rvp) }),
    gap === null ? null : figure("Implied less realised", gap, "pts", { signed: true }),
    model === null ? null : figure("Site's model, 30 days", model, "pct", { note: "implied " + gapSaid(vs), spare: true }),
  ].filter(Boolean);
  const place = own === null ? "" : own >= 0.75 ? ", high for its own range" : own <= 0.25 ? ", low for its own range" : ", inside its usual range";
  const facts = impliedFacts("vol/" + t, t, iv, own, now, day, "card", at, place);
  if (rv !== null) facts.push(fact("vol/" + t + "/realised", t + " realised a volatility of " + pct(rv) + " over the last 21 sessions, and the implied stood " + gapSaid(gap) + " it.", "card", at, [t]));
  if (model !== null) facts.push(fact("vol/" + t + "/model", "The site's model puts " + t + "'s volatility over the next 30 days at " + pct(model) + ", and the implied stood " + gapSaid(vs) + " it.", "card", at, [t]));
  const near = tenors[0], far = tenors[tenors.length - 1];
  if (near && far && near !== far) facts.push(fact("vol/" + t + "/term", t + "'s implied volatility runs from " + pct(near.iv) + " at " + near.d + " days to " + pct(far.iv) + " at " + far.d + " days.", "card-x", at, [t]));
  const word = own === null ? null : own >= 0.75 ? "rich" : own <= 0.25 ? "cheap" : "ordinary";
  return { facts, used: facts.length, view: envelope("vol", t + " implied volatility against its own year", { ...stamped(card), t, sub: tenors.length ? "By days to expiry, " + pct(near.iv, 0) + " to " + pct(far.iv, 0) : null, open: [["VOL", t], ["MAP", t]], figures, tenors, iv: kept(iv), rv: kept(rv), model: kept(model), now: now ? { v: kept(now.iv30), at: now.at } : null,
    line: word === null ? t + "'s 30-day implied volatility is " + pct(iv) + "." : t + "'s volatility is " + word + " for its year" + (gap === null ? "." : Math.abs(gap) < 0.005 ? ", and level with what it realised." : ", and " + count(Math.round(Math.abs(gap) * 100), "point") + " " + (gap >= 0 ? "over" : "under") + " what it realised.") }) };
}

export const soundExpiries = (card) => (card && card.engine && Array.isArray(card.engine.expiries) ? card.engine.expiries : [])
  .filter((e) => e && dayOf(e.expiry) && fin(e.T) > 0 && fin(e.sessions) !== null && fin(e.dte) !== null && e.forward && fin(e.forward.F) > 0 && e.smile && smileGate(e.smile).sound && sliceFromSummary(e));

const apart = (a, b) => Math.abs(Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z"));

export function pickExpiry(rows, when = null, days = VIEW.tenor) {
  if (!rows.length) return null;
  if (!when) return rows.reduce((b, e) => (Math.abs((e.dte ?? 0) - days) < Math.abs((b.dte ?? 0) - days) ? e : b));
  const inside = rows.filter((e) => e.expiry >= when.from && e.expiry <= when.to), pool = inside.length ? inside : rows;
  return pool.reduce((b, e) => (apart(e.expiry, when.aim) < apart(b.expiry, when.aim) ? e : b));
}

const spread = (lo, hi, n, f) => Array.from({ length: n }, (_, i) => { const x = lo + ((hi - lo) * i) / (n - 1); return [round(x, 4), round(f(x), 5)]; });
const lawOk = (l) => Boolean(l) && fin(l.grade) >= 1 && Array.isArray(l.knots) && l.knots.length > 0 && l.knots.every((k) => k && fin(k.h) > 0 && Array.isArray(k.edges) && Array.isArray(k.means) && k.edges.length === k.means.length + 1);
const chance = (p) => pct(p, p < 0.1 || p > 0.9 ? 1 : 0);

export function oddsLook(card, { ticker: t, price: asked = null, dir = "above", when = null, move = null } = {}, { strips = null } = {}) {
  if (!card || !card.engine) return missing(t);
  const rows = soundExpiries(card), e = pickExpiry(rows, when), S = spotOf(card), at = str(card.generatedAt), q = quoteOf(card, strips, t, 2);
  if (!e || !(S > 0)) return nothing("No expiry of " + t + " has a curve that passed its checks, so no probability was read.");
  const slice = sliceFromSummary(e), F = slice.F, now = q.px ?? S, given = fin(asked) > 0 && asked < 1e7, own = given || (fin(move) !== null && move > -1), K = given ? asked : own ? now * (1 + move) : now, below = dir === "below";
  const flip = (above) => (below ? 1 - above : above), p = flip(1 - riskNeutralCdf(slice, K));
  const law = lawOk(card.engine.pLaw) ? lawAtSessions(card.engine.pLaw, { sessions: e.sessions, hSessions: e.hSessions, forwardOverSpot: F / S, S }) : null, m = law ? flip(1 - lawCdf(law, K)) : null;
  const kq = Array.isArray(e.smile.kq) && fin(e.smile.kq[0]) !== null && fin(e.smile.kq[1]) !== null ? e.smile.kq.map((k) => F * Math.exp(k)) : null, beyond = kq !== null && (K < kq[0] || K > kq[1]);
  const band = [0.05, 0.25, 0.5, 0.75, 0.95].map((u) => riskNeutralQuantile(slice, u)), lo = Math.min(riskNeutralQuantile(slice, 0.01), K * 0.985, now * 0.99), hi = Math.max(riskNeutralQuantile(slice, 0.99), K * 1.015, now * 1.01);
  const by = rows.map((x) => ({ e: x.expiry, n: x.sessions, p: kept(flip(1 - riskNeutralCdf(sliceFromSummary(x), K))) }));
  const word = below ? "below" : "at or above", K2 = round(K, 2), on = shortDay(e.expiry), far = when !== null && (e.expiry < when.from || e.expiry > when.to), id = "odds/" + t + "/" + e.expiry;
  const facts = [fact(id + "/" + K2 + "/" + (below ? "below" : "above"), "The market-implied probability that " + t + " finishes " + word + " " + strikeOf(K2) + " on " + e.expiry + " is " + chance(p) + ", " + count(e.sessions, "session") + " after " + card.sessionDate + (beyond ? "; that price is beyond the quoted strikes" : "") + (far ? "; no expiry inside the asked dates has a sound curve, so the nearest was read" : "") + ".", "card", at, [t])];
  if (m !== null) facts.push(fact(id + "/model", "The site's model-implied probability of the same is " + chance(m) + ".", "card", at, [t]));
  facts.push(fact(id + "/band", "For " + e.expiry + " the market puts half of the probability for " + t + " between " + price(band[1]) + " and " + price(band[3]) + ", and nine tenths between " + price(band[0]) + " and " + price(band[4]) + ".", "card", at, [t]));
  facts.push(fact(id + "/spot", t + " traded at " + price(now) + priced(q) + (own ? ", and " + strikeOf(K2) + " is " + pct(K / now - 1, 1, true) + " from there" : "") + ".", q.live ? "strips" : "card", q.at || at, [t]));
  return { facts, used: facts.length, view: envelope("odds", t + (own ? " " + word + " " + strikeOf(K2) + " on " + on : ", where it finishes on " + on), {
    ...stamped(card), t, sub: count(e.sessions, "session") + " from " + shortDay(card.sessionDate), open: [["ODDS", t], ["SURF", t]],
    figures: [figure("Market-implied", p, "pct", { dp: p < 0.1 || p > 0.9 ? 1 : 0 }), m === null ? null : figure("Model-implied", m, "pct", { dp: m < 0.1 || m > 0.9 ? 1 : 0 }), own ? figure("From the price", K / now - 1, "pct", { signed: true }) : null, figure("Half fall inside", price(band[1]) + " to " + price(band[3]), "text")].filter(Boolean),
    exp: e.expiry, k: round(K, 4), asked: own, dir: below ? "below" : "above", p: kept(p), m: kept(m), spot: round(now, 4), F: round(F, 4), kq: kq && kq.map((x) => round(x, 4)), beyond, band: band.map((x) => round(x, 4)), by,
    curve: spread(lo, hi, VIEW.cdf, (x) => 1 - riskNeutralCdf(slice, x)), model: law ? spread(lo, hi, VIEW.cdf, (x) => 1 - lawCdf(law, x)) : null,
    note: beyond ? "Beyond the quoted strikes, the curve is extended." : far ? "The nearest expiry with a sound curve." : null,
    line: "The market puts " + chance(p) + " on " + t + (below ? " below " : " above ") + strikeOf(K2) + (m === null ? "." : "; the site's model, " + chance(m) + "."),
  }) };
}

export function smileLook(card, { ticker: t, when = null } = {}) {
  if (!card || !card.engine) return missing(t);
  const rows = soundExpiries(card), S = card.panels && card.panels.ivSurface && card.panels.ivSurface.status === "ok" ? card.panels.ivSurface : null, at = str(card.generatedAt);
  const held = S && Array.isArray(S.expiries) ? S.expiries.map((x) => x && x.expiry) : [], drawn = rows.filter((e) => held.includes(e.expiry) && e.dte >= 7), e = pickExpiry(when || !drawn.length ? rows : drawn, when);
  if (!e) return nothing("No expiry of " + t + " has a curve that passed its checks, so no smile was drawn.");
  const slice = sliceFromSummary(e), F = slice.F, kq = Array.isArray(e.smile.kq) && fin(e.smile.kq[0]) !== null && fin(e.smile.kq[1]) !== null ? e.smile.kq : [-0.2, 0.2], sk = skewMetrics(slice);
  const curve = Array.from({ length: VIEW.curve }, (_, i) => { const k = kq[0] + ((kq[1] - kq[0]) * i) / (VIEW.curve - 1); return [round(F * Math.exp(k), 4), round(sliceVolK(slice, k), 5)]; }).filter((x) => x[1] !== null);
  const col = held.indexOf(e.expiry), lo = F * Math.exp(kq[0]) * 0.98, hi = F * Math.exp(kq[1]) * 1.02;
  const quotes = col < 0 || !Array.isArray(S.iv) || !Array.isArray(S.strike) ? [] : S.iv.map((r, i) => [fin(S.strike[i] && S.strike[i][col]), fin(r && r[col])]).filter(([K, v]) => K !== null && v !== null && K >= lo && K <= hi).map(([K, v]) => [K, kept(v)]).sort((a, b) => a[0] - b[0]);
  const atm = fin(e.smile.atmIv), rr = fin(e.smile.rr25), bf = fin(e.smile.bf25), n = Number.isInteger(e.smile.n) ? e.smile.n : null, on = shortDay(e.expiry), steep = rr === null ? null : points(Math.abs(rr)) + " points " + (rr >= 0 ? "over" : "under");
  const facts = [fact("smile/" + t + "/" + e.expiry, t + "'s implied volatility for " + e.expiry + " is " + pct(atm) + " at the money" + (steep ? ", with its 25-delta put " + steep + " its 25-delta call" : "") + (n === null ? "" : ", fitted to " + n + " quotes") + ".", "card", at, [t])];
  return { facts, used: 1, view: envelope("smile", t + " smile for " + on, { ...stamped(card), t, sub: (n === null ? "" : n + " quotes, ") + count(e.sessions, "session") + " out", open: [["SURF", t], ["MAP", t]],
    figures: [figure("At the money", atm, "pct"), rr === null ? null : figure("25\u0394 put less call", rr, "pts", { signed: true }), bf === null ? null : figure("25\u0394 wings less middle", bf, "pts", { signed: true })].filter(Boolean),
    exp: e.expiry, F: round(F, 4), spot: round(spotOf(card), 4), atm: kept(atm), curve, quotes, put25: sk ? round(sk.strikes.put25, 4) : null, call25: sk ? round(sk.strikes.call25, 4) : null,
    line: steep ? "A 25-delta put carries " + points(Math.abs(rr)) + " volatility points " + (rr >= 0 ? "more" : "less") + " than the call." : t + "'s " + on + " volatility is " + pct(atm) + " at the money." }) };
}

export function gammaLook(card, { ticker: t } = {}, { strips = null } = {}) {
  if (!card || !card.panels) return missing(t);
  const G = card.panels.surface && card.panels.surface.status === "ok" ? card.panels.surface : null, grid = G && G.oi && Array.isArray(G.oi.gamma) ? G.oi.gamma : null, at = str(card.generatedAt), lv = levelsOf(card), q = quoteOf(card, strips, t, 2);
  if (!grid || !Array.isArray(G.strikes)) return nothing("No dealer gamma by strike is stored for " + t + ".");
  const days = Array.isArray(G.expiries) ? G.expiries : [], used = days.map((_, j) => j).filter((j) => grid.some((r) => Array.isArray(r) && fin(r[j]) !== null)), front = used.length ? used[0] : 0;
  const rows = G.strikes.map((K, i) => {
    const cells = (Array.isArray(grid[i]) ? grid[i] : []).map(fin), got = cells.filter((v) => v !== null), first = cells[front] ?? null;
    return [fin(K), got.length ? Math.round(got.reduce((x, y) => x + y, 0)) : null, first === null ? null : Math.round(first)];
  }).filter((x) => x[0] !== null).sort((x, y) => x[0] - y[0]);
  const read = rows.filter((x) => x[1] !== null);
  if (!read.length) return nothing("Every strike of " + t + "'s dealer gamma came back empty.");
  const book = fin(card.panels.levels && card.panels.levels.zeroGamma && card.panels.levels.zeroGamma.atSpot), peak = read.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a)), side = book === null ? null : book >= 0 ? "long" : "short", n = used.length;
  const facts = [];
  if (book !== null) facts.push(fact("gamma/" + t, "On the feed's convention (dealers long calls, short puts), dealers hold " + money(Math.abs(book)) + " of " + side + " gamma in " + t + " per 1% move at the stored price.", "card", at, [t]));
  facts.push(fact("gamma/" + t + "/peak", "The largest strike of " + t + "'s dealer gamma is " + strikeOf(peak[0]) + ", " + money(peak[1], true) + " per 1% move over " + count(n, "nearby expiry", "nearby expiries") + ", on the feed's convention.", "card", at, [t]));
  const walls = levelSaid(lv);
  if (walls.length) facts.push(fact("gamma/" + t + "/levels", t + "'s gamma levels are " + listed(walls) + (q.px === null ? "" : ", with the price at " + price(q.px) + priced(q)) + ".", "card", at, [t]));
  return { facts, used: facts.length, view: envelope("gamma", t + " dealer gamma by strike", { ...stamped(card), t, sub: "Open interest, " + count(n, "nearby expiry", "nearby expiries"), open: [["GEX", t], ["HEDGE", t]],
    figures: [book === null ? null : figure("At the price, per 1%", book, "money", { signed: true, hue: "gamma", note: "dealers " + side + " gamma" }), figure("Largest strike", strikeOf(peak[0]), "text", { note: money(peak[1], true) }), lv.flip === undefined ? null : figure("Gamma flip", price(lv.flip), "text", { note: q.px === null ? null : pct(lv.flip / q.px - 1, 1, true) + " from the price" })].filter(Boolean),
    rows, front: used.length > 1 ? str(days[front]) : null, spot: round(q.px ?? spotOf(card), 4), levels: lv, note: "On the feed's convention: dealers long calls, short puts.",
    line: (side === null ? "Dealer gamma in " + t + " peaks" : "Dealers are " + side + " gamma in " + t + "; it peaks") + " at " + strikeOf(peak[0]) + (lv.flip === undefined ? "." : ", flipping at " + price(lv.flip) + ".") }) };
}

const COMPARED = Object.freeze(["chg", "iv30", "ivp", "vrp", "im5", "sig", "tilt", "gexAdv", "si", "mcap"]);

function cardMeasure(card, key) {
  const x = card && card.x && card.x.vol;
  if (!x) return null;
  if (key === "iv30") return fin(x.iv30);
  if (key === "ivp") return fin(x.iv30Pct) === null ? null : x.iv30Pct * 100;
  if (key === "rv20") return fin(x.rv21);
  if (key === "vrp") return fin(x.iv30) === null || fin(x.rv21) === null ? null : x.iv30 - x.rv21;
  return null;
}

export function compareLook(cards, { tickers = [] } = {}, { universe = null, strips = null, relations = null } = {}) {
  const names = tickers.filter((t) => cards.get(t) || rowOf(universe, t)).slice(0, VIEW.names);
  if (names.length < 2) return nothing("Fewer than two of the names asked are stored, so nothing was compared.");
  const quotes = names.map((t) => {
    const card = cards.get(t), row = rowOf(universe, t);
    return card ? quoteOf(card, strips, t, VIEW.pair) : { px: stripOf(strips, t) ? stripOf(strips, t).px : null, chg: row("chg"), live: false, closes: {} };
  }), moving = quotes.find((q) => q.live && q.at) || null, first = names.map((t) => cards.get(t)).find((c) => c && dayOf(c.sessionDate)) || null;
  const at = str(universe && universe.generatedAt) ?? str(first && first.generatedAt), session = dayOf(universe && universe.sessionDate) ?? dayOf(first && first.sessionDate), n = universeOk(universe) ? universe.t.length : 0;
  const rows = COMPARED.map((key) => {
    const m = MEASURES[key], col = n ? columnOf(universe, key) : null;
    const own = names.map((t) => cardMeasure(cards.get(t), key)), v = key === "chg" ? quotes.map((q) => q.chg) : own.every((x) => x !== null) ? own : names.map((t, i) => (rowOf(universe, t) || (() => null))(key) ?? own[i]);
    return { key, label: m.label, unit: m.unit, dp: m.dp, signed: m.signed, v: v.map(kept), p: v.map((x, i) => (col && !(key === "chg" && quotes[i].live) ? shareBelow(col, x) : null)) };
  }).filter((r) => r.v.some((x) => x !== null));
  const rel = names.length === 2 && relations ? relations(names[0]) : null, pair = (rel && Array.isArray(rel.partners) ? rel.partners : []).find((p) => p && p.t === names[1] && fin(p.r) !== null) || null, slug = names.join("-"), facts = [];
  for (const r of rows) {
    if (r.v.filter((x) => x !== null).length < 2) continue;
    const day = r.key === "chg" && moving;
    facts.push(fact("compare/" + slug + "/" + r.key, (day ? "By the move on the day at " + clock(moving.at) : "By " + MEASURES[r.key].say) + ": " + listed(names.map((t, i) => (r.v[i] === null ? null : t + " " + said(r.unit, r.v[i], r))).filter(Boolean)) + ".", day ? "strips" : "universe", day ? moving.at : at, names));
  }
  if (pair) facts.push(fact("compare/" + slug + "/r", names[0] + " and " + names[1] + " move together beyond the market, with a rank correlation of " + formatFixed(pair.r, { dp: 2 }) + ".", "relations", at, names));
  const series = names.map((_, i) => { const c = quotes[i].closes.c; return c && c.length > 1 ? c.slice(-VIEW.pair) : null; }), days = Math.min(...series.filter(Boolean).map((c) => c.length)), ivp = rows.find((r) => r.key === "ivp"), full = ivp && ivp.v.every((x) => x !== null);
  const order = full ? names.map((t, i) => [t, ivp.v[i]]).sort((a, b) => b[1] - a[1]) : null, whole = (x) => formatFixed(x, { dp: 0 }) + "%";
  return { facts, used: facts.length, view: envelope("compare", listed(names) + " side by side", { at, session, live: false, moved: moving ? moving.at : null, sub: n ? "Placed among " + n + " names" : null, open: names.map((t) => ["PRICE", t]), names, rows, r: pair ? pair.r : null,
    quotes: quotes.map((q) => ({ px: round(q.px, 4), chg: kept(q.chg), live: Boolean(q.live) })), days: Number.isFinite(days) ? days : 0, series: series.map((c) => (c ? c.slice(-days).map((x, _, a) => round(x / a[0] - 1, 5)) : null)),
    line: order ? order[0][0] + "'s volatility is above " + whole(order[0][1]) + " of its year, " + order[order.length - 1][0] + "'s above " + whole(order[order.length - 1][1]) + "." : null }) };
}
