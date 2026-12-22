import { VIEW, MEASURES, columnOf, dayOf, envelope, fact, fin, kept, listed, nothing, pct, put, round, rowOf, said, shareBelow, shortDay, str, stripOf, universeOk, yearShare } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { clock } from "./flows-time.js";
import { clocked, past, standing } from "./flows-ask-clock.js";
import { quoteOf } from "./flows-ask-names.js";

const COMPARED = Object.freeze(["chg", "iv30", "ivp", "vrp", "sig", "tilt", "gexAdv", "si", "mcap"]);

function cardMeasure(card, key) {
  const x = card && card.x && card.x.vol;
  if (!x) return null;
  if (key === "iv30") return fin(x.iv30);
  if (key === "rv20") return fin(x.rv21);
  if (key === "vrp") return fin(x.iv30) === null || fin(x.rv21) === null ? null : x.iv30 - x.rv21;
  return null;
}

const stored = (universe, card, t) => yearShare(universe, t, fin(card && card.x && card.x.vol && card.x.vol.iv30Pct));

function quoted(card, universe, strips, t, now) {
  if (card) return quoteOf(card, strips, t, { bars: VIEW.pair, now });
  const s = stripOf(strips, t), row = rowOf(universe, t), day = dayOf(universe && universe.sessionDate);
  if (s && s.session && s.session > day) return { px: s.px, chg: s.chg, src: "strips", ...standing("strips", s, now), at: s.at, session: s.session, closes: {} };
  return { px: row("px"), chg: row("chg"), src: "universe", live: false, running: false, at: str(universe.generatedAt), session: day, closes: {} };
}

function levelsSaid(rows, old) {
  const top = rows[0], low = rows[rows.length - 1], many = rows.length > 2;
  return (old ? "On " + old + " " : "") + top[0] + "'s volatility " + (old ? "was " : "is ") + (many ? "highest, " : "") + pct(top[1]) + ", " + low[0] + "'s " + (many ? "lowest, " : "") + pct(low[1]) + ".";
}

function yearsSaid(rows, old) {
  const top = rows[0], low = rows[rows.length - 1], end = (own) => (own >= 100 ? "at the highest of its year" : own <= 0 ? "at the lowest of its year" : "above " + own + "%"), first = end(top[1]);
  return top[0] + "'s " + (old ? "stood " : "stands ") + first + (first.startsWith("above") ? " of its year" : "") + ", " + low[0] + "'s " + end(low[1]) + ".";
}

export function compareLook(cards, { tickers = [] } = {}, { universe = null, strips = null, relations = null, now = null } = {}) {
  const names = tickers.filter((t) => cards.get(t) || rowOf(universe, t)).slice(0, VIEW.names);
  if (names.length < 2) return nothing("Fewer than two of the names asked are stored, so nothing was compared.");
  const quotes = names.map((t) => quoted(cards.get(t), universe, strips, t, now)), first = names.map((t) => cards.get(t)).find((c) => c && dayOf(c.sessionDate)) || null, one = quotes.every((q) => q.session === quotes[0].session), moving = quotes.find((q) => q.src === "strips" && q.at) || null;
  const at = str(universe && universe.generatedAt) ?? str(first && first.generatedAt), session = dayOf(universe && universe.sessionDate) ?? dayOf(first && first.sessionDate), n = universeOk(universe) ? universe.t.length : 0;
  const rows = COMPARED.map((key) => {
    const m = MEASURES[key], col = n ? columnOf(universe, key) : null, own = key === "ivp" ? names.map((t) => stored(universe, cards.get(t), t)) : names.map((t) => cardMeasure(cards.get(t), key));
    const v = key === "chg" ? quotes.map((q) => q.chg) : own.every((x) => x !== null) ? own : names.map((t, i) => (rowOf(universe, t) || (() => null))(key) ?? own[i]);
    return { key, label: m.label, unit: m.unit, dp: m.dp, signed: m.signed, v: v.map(kept), p: v.map((x, i) => (key === "ivp" ? x : col && !(key === "chg" && quotes[i].session !== session) ? shareBelow(col, x) : null)) };
  }).filter((r) => r.v.some((x) => x !== null));
  const rel = names.length === 2 && relations ? relations(names[0]) : null, pair = (rel && Array.isArray(rel.partners) ? rel.partners : []).find((p) => p && p.t === names[1] && fin(p.r) !== null) || null, slug = names.join("-"), facts = [];
  const day = (q) => (q.running ? (q.live ? "on the day" : "at " + clock(q.at)) : "on " + shortDay(q.session));
  for (const r of rows) {
    if (r.v.filter((x) => x !== null).length < 2) continue;
    const chg = r.key === "chg", places = names.map((t, i) => (r.v[i] === null ? null : put(t, chg ? "day" : r.key, said(r.unit, r.v[i], r), r.key === "ivp" ? "share of its past year with a lower implied volatility" : MEASURES[r.key].label, { v: r.v[i], side: r.signed ? (r.v[i] > 0 ? "up" : r.v[i] < 0 ? "down" : null) : null })));
    facts.push(fact("compare/" + slug + "/" + r.key, (chg ? "By the move" + (one ? " " + day(quotes[0]) : "") : "By " + MEASURES[r.key].say) + ": " + listed(names.map((t, i) => (r.v[i] === null ? null : t + " " + said(r.unit, r.v[i], r) + (chg && !one ? " " + day(quotes[i]) : ""))).filter(Boolean)) + ".", chg && moving ? "strips" : "universe", chg && moving ? moving.at : at, names, places));
  }
  if (pair) facts.push(fact("compare/" + slug + "/r", names[0] + " and " + names[1] + " move together beyond the market, with a rank correlation of " + formatFixed(pair.r, { dp: 2 }) + ".", "relations", at, names, [put(null, "pair.r", formatFixed(pair.r, { dp: 2 }), "rank correlation beyond the market", { v: pair.r })]));
  const series = names.map((_, i) => { const c = quotes[i].closes.c; return c && c.length > 1 ? c.slice(-VIEW.pair) : null; }), days = Math.min(...series.filter(Boolean).map((c) => c.length)), ivp = rows.find((r) => r.key === "ivp"), full = ivp && ivp.v.every((x) => x !== null);
  const iv = rows.find((r) => r.key === "iv30"), levels = iv && iv.v.every((x) => x !== null) ? names.map((t, i) => [t, iv.v[i]]).sort((a, b) => b[1] - a[1]) : null, old = past(session, now);
  return { facts, used: facts.length, view: envelope("compare", listed(names) + " side by side", { at: moving ? moving.at : at, session: moving ? moving.session : session, ...clocked(moving), base: moving && moving.session !== session ? session : null, sub: n ? "Placed among " + n + " names" : null, open: names.map((t) => ["PRICE", t]), names, rows, r: pair ? pair.r : null,
    quotes: quotes.map((q) => ({ px: round(q.px, 4), chg: kept(q.chg), live: Boolean(q.live), session: q.session })), days: Number.isFinite(days) ? days : 0, series: series.map((c) => (c ? c.slice(-days).map((x, _, a) => round(x / a[0] - 1, 5)) : null)),
    line: levels ? levelsSaid(levels, old) + (full ? " " + yearsSaid(names.map((t, i) => [t, ivp.v[i]]).sort((a, b) => b[1] - a[1]), old) : "") : null }) };
}
