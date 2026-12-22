import { VIEW, MEASURES, columnOf, count, dayOf, envelope, fact, figure, fin, gapSaid, kept, listed, nothing, ofYear, pct, put, round, rowOf, said, shareBelow, shortDay, str, stripOf, universeOk, yearShare } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { clock } from "./flows-time.js";
import { clocked, past, standing } from "./flows-ask-clock.js";
import { candlesOf, quoteOf } from "./flows-ask-names.js";
import { RELATIONS, marketResidual, rankCorr, rankInterval, returnsOn, windowDates } from "./flows-relations.js";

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

function levelsSaid(rows, old, noun = "volatility", shown = pct) {
  const top = rows[0], low = rows[rows.length - 1], many = rows.length > 2;
  return (old ? "On " + old + " " : "") + top[0] + "'s " + noun + " " + (old ? "was " : "is ") + (many ? "highest, " : "") + shown(top[1]) + ", " + low[0] + "'s " + (many ? "lowest, " : "") + shown(low[1]) + ".";
}

function yearsSaid(rows, old) {
  const top = rows[0], low = rows[rows.length - 1], end = (own) => (own >= 100 ? "at the highest of its year" : own <= 0 ? "at the lowest of its year" : "above " + own + "%"), first = end(top[1]);
  return top[0] + "'s " + (old ? "stood " : "stands ") + first + (first.startsWith("above") ? " of its year" : "") + ", " + low[0] + "'s " + end(low[1]) + ".";
}

const barsOf = (card) => candlesOf(card).map(([d, c]) => ({ d, c }));

export function pairOf(cards, a, b, session = null) {
  const fund = cards.get(RELATIONS.MARKET), dates = fund ? windowDates(barsOf(fund), session, RELATIONS.WINDOW) : null;
  if (!dates || a === RELATIONS.MARKET || b === RELATIONS.MARKET) return null;
  const m = returnsOn(dates, barsOf(fund)), raw = [a, b].map((t) => returnsOn(dates, barsOf(cards.get(t)))), [x, y] = raw.map((e) => marketResidual(e, m)), got = x && y ? rankCorr(x.e, y.e) : null;
  return got && got.r !== null && got.n >= RELATIONS.MIN_DAYS ? { r: got.r, n: got.n, whole: rankCorr(raw[0], raw[1]).r } : null;
}

const PAIR = Object.freeze({ least: 30, roll: 21 });
const two = (v) => formatFixed(v, { dp: 2 });

function fitted(points) {
  const n = points.length, mx = points.reduce((s, p) => s + p[1], 0) / n, my = points.reduce((s, p) => s + p[2], 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [, x, y] of points) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  return sxx > 0 && syy > 0 ? { r: sxy / Math.sqrt(sxx * syy), slope: sxy / sxx, start: my - (sxy / sxx) * mx } : null;
}

export function pairLook(cards, { tickers = [], beta = false } = {}, { now = null } = {}) {
  const [a, b] = tickers[0] === RELATIONS.MARKET ? [tickers[1], tickers[0]] : tickers;
  if (!a || !b || a === b) return nothing("Two names are needed to measure a pair.");
  const lost = [a, b].filter((t) => !barsOf(cards.get(t)).length);
  if (lost.length) return nothing("No daily closes of " + listed(lost) + " are stored, so the pair was not measured.");
  const own = cards.get(a), session = dayOf(own.sessionDate), M = RELATIONS.MARKET, base = barsOf(cards.get(M)).length ? barsOf(cards.get(M)) : barsOf(own), dates = windowDates(base, session, RELATIONS.WINDOW) || base.map((q) => q.d);
  const [ra, rb] = [a, b].map((t) => returnsOn(dates, barsOf(cards.get(t)))), points = [];
  for (let i = 0; i < ra.length; i++) if (ra[i] === ra[i] && rb[i] === rb[i]) points.push([dates[i + 1], rb[i], ra[i]]);
  const n = points.length;
  if (n < PAIR.least) return nothing("Only " + count(n, "common session") + " of " + a + " and " + b + " " + (n === 1 ? "is" : "are") + " stored, too few to measure.");
  const all = fitted(points);
  if (!all) return nothing("One of the two did not move, so the pair was not measured.");
  const { r, slope, start } = all, ci = rankInterval(r, n, 1), free = pairOf(cards, a, b, session), fund = b === M, sure = ci && (ci[0] > 0 || ci[1] < 0), way = !sure ? " moved on their own" : r > 0 ? " moved together" : " moved against each other";
  const at = str(own.generatedAt), last = points[n - 1][0], slug = "pair/" + a + "-" + b, rho = free ? free.r : null, ci2 = free ? rankInterval(free.r, free.n) : null, range = (q) => "95% between " + two(q[0]) + " and " + two(q[1]);
  const facts = [
    fact(slug, "Over the " + n + " sessions to " + shortDay(last) + " the daily moves of " + a + " and " + b + " had a correlation of " + two(r) + ", with a 95% interval from " + two(ci[0]) + " to " + two(ci[1]) + ".", "card", at, [a, b], [put(null, "pair.r", two(r), "correlation of daily moves", { v: r, side: r > 0 ? "up" : "down" })]),
    rho === null ? null : fact(slug + "/beyond", "Beyond the market, by ranks, it was " + two(rho) + ".", "card", at, [a, b], [put(null, "pair.rho", two(rho), "rank correlation beyond the market", { v: rho, side: rho > 0 ? "up" : "down" })]),
    fact(slug + "/beta", "For a move of 1% in " + b + ", " + a + " moved " + two(slope) + "% on the line of best fit.", "card", at, [a, b], [put(a, "beta." + b, two(slope), "its beta to " + b, { v: slope })]),
  ].filter(Boolean);
  const lead = "Over " + count(n, "session") + " " + a + " and " + b + way + ", correlation " + two(r) + ".", beyond = rho === null ? "" : " Beyond the market, by ranks, it was " + two(rho) + ".", sloped = a + "'s beta to " + b + " was " + two(slope);
  return { facts, used: facts.length, view: envelope("pair", a + " and " + b + ", day by day", { at, session, live: false, names: [a, b], sub: count(n, "session") + " to " + shortDay(last), open: [["PRICE", a], ["PRICE", b]],
    figures: [figure("Correlation", r, "num", { k: "pairR", dp: 2, note: range(ci) }), rho === null ? null : figure("Beyond the market, by ranks", rho, "num", { k: "rho", dp: 2, note: range(ci2) }), figure(a + "'s beta to " + b, slope, "num", { k: "betaTo", dp: 2, note: "for 1% in " + b })].filter(Boolean),
    points: points.map(([d, x, y]) => [d, round(x, 5), round(y, 5)]), fit: [kept(start), kept(slope)], r: kept(r), rho: kept(rho), n, span: PAIR.roll, roll: points.map((_, i) => { const q = i + 1 < PAIR.roll ? null : fitted(points.slice(i + 1 - PAIR.roll, i + 1)); return q && round(q.r, 3); }).slice(PAIR.roll - 1), note: "Each dot is a session: " + b + " across, " + a + " up. Bright ones are the last " + PAIR.roll + ".",
    line: beta === true ? sloped + " over " + count(n, "session") + ". Their correlation was " + two(r) + "." : lead + (fund ? " " + sloped + "." : beyond) }) };
}

const together = (a, b, r) => (r >= RELATIONS.FLOOR ? a + " and " + b + " move together beyond the market, a rank correlation of " : a + " and " + b + (r <= -RELATIONS.FLOOR ? " move against each other" : " move on their own") + " beyond the market, correlation ") + formatFixed(r, { dp: 2 }) + ".";

function pairsSaid(names, pairs, relations) {
  const other = names.length === 2 && names.includes(RELATIONS.MARKET) ? names.find((t) => t !== RELATIONS.MARKET) : null, rel = other && relations ? relations(other) : null;
  if (rel && fin(rel.beta) !== null) return other + "'s beta to " + RELATIONS.MARKET + " is " + formatFixed(rel.beta, { dp: 2 }) + (fin(rel.r2) === null ? "." : "; " + RELATIONS.MARKET + " explains " + pct(rel.r2, 0) + " of its moves.");
  if (!pairs.length) return "The correlation of " + listed(names) + " could not be measured.";
  const top = pairs.reduce((x, y) => (y.r > x.r ? y : x));
  return names.length === 2 ? together(top.a, top.b, top.r) + (fin(top.whole) === null ? "" : " With the market's own moves left in, " + formatFixed(top.whole, { dp: 2 }) + ".") : "Of these, " + top.a + " and " + top.b + " track each other most, a rank correlation of " + formatFixed(top.r, { dp: 2 }) + ".";
}

function rowSaid(names, r, { quotes, one, old }) {
  const all = names.map((t, i) => [t, r.v[i], quotes[i]]).filter((x) => x[1] !== null), gone = names.filter((_, i) => r.v[i] === null), m = MEASURES[r.key], shown = (v) => said(r.unit, v, r), lost = gone.length ? "No " + (m.line || m.label) + " of " + listed(gone) + " is stored." : "";
  if (all.length < 2) return lost;
  all.sort((a, b) => b[1] - a[1]);
  if (r.key === "chg" && !one) return all.slice(0, 3).map((x, i) => x[0] + (i ? " " : " moved ") + shown(x[1]) + (x[2].running ? " today" : " on " + shortDay(x[2].session))).join(", ") + "." + (lost ? " " + lost : "");
  if (r.key === "chg") return (one ? (quotes[0].running ? "So far today " : "On " + shortDay(quotes[0].session) + " ") : "") + all[0][0] + (one && quotes[0].live ? " is " : " moved ") + shown(all[0][1]) + ", " + all.slice(1, 3).map((x) => x[0] + " " + shown(x[1])).join(", ") + "." + (lost ? " " + lost : "");
  return levelsSaid(all, old, m.line || m.label, shown) + (lost ? " " + lost : "");
}

function richerSaid(names, rows, old) {
  const read = ["ivp", "vrp"].map((key) => rows.find((r) => r.key === key && r.v.every((x) => x !== null)));
  if (read.includes(undefined)) return null;
  const top = read.map((r) => { const all = names.map((t, i) => ({ t, v: r.v[i], shown: said(r.unit, r.v[i], r) })).sort((a, b) => b.v - a.v); return all[0].shown === all[1].shown ? null : all[0].t; });
  if (!top[0] && !top[1]) return null;
  const was = old ? " was " : " is ", more = was + (names.length > 2 ? "richest " : "richer "), on = old ? "On " + old + " " : "", moves = "what it " + (old ? "moved" : "moves"), of = (r, t) => r.v[names.indexOf(t)], year = (t) => ofYear(of(read[0], t)), gap = (t, from) => gapSaid(of(read[1], t), from), one = top[0] || top[1];
  if (top[0] && top[1] && top[0] !== top[1]) return on + top[0] + more + "for its " + (old ? "" : "own ") + "year, " + top[1] + " against " + moves + ". " + top[0] + "'s" + was + year(top[0]) + ", " + top[1] + "'s " + gap(top[1], "realised") + ".";
  return on + one + (top[0] === top[1] ? "'s volatility" + more + "on both counts" : more + (top[0] ? "for its year, level against " + moves : "against " + moves + ", level for its year")) + ". It" + was + year(one) + ", " + gap(one, moves) + ".";
}

const APART = Object.freeze({ least: 25, never: /^(?:chg|mcap|gexAdv)$/ });
function apartSaid(names, rows, old) {
  const far = rows.filter((r) => !APART.never.test(r.key) && r.p.every((x) => x !== null)).map((r) => ({ r, d: Math.max(...r.p) - Math.min(...r.p) })).sort((a, b) => b.d - a.d)[0];
  if (!far || far.d < APART.least) return "";
  const { r } = far, m = MEASURES[r.key], ranked = names.map((t, i) => [t, r.v[i]]).sort((a, b) => b[1] - a[1]), [top, low] = [ranked[0], ranked[ranked.length - 1]];
  return " " + (r.key === "ivp" ? yearsSaid([top, low], old).replace("'s ", "'s volatility ") : "They differ most on " + (m.line || m.label) + ": " + top[0] + " " + said(r.unit, top[1], r) + ", " + low[0] + " " + said(r.unit, low[1], r) + ".");
}

export function compareLook(cards, { tickers = [], by = null, wide = false, judge = false } = {}, { universe = null, strips = null, relations = null, now = null } = {}) {
  const names = tickers.filter((t) => cards.get(t) || rowOf(universe, t)).slice(0, VIEW.names);
  if (names.length < 2) return nothing("Fewer than two of the names asked are stored, so nothing was compared.");
  const quotes = names.map((t) => quoted(cards.get(t), universe, strips, t, now)), first = names.map((t) => cards.get(t)).find((c) => c && dayOf(c.sessionDate)) || null, one = quotes.every((q) => q.session === quotes[0].session), moving = quotes.find((q) => q.src === "strips" && q.at) || null;
  const at = str(universe && universe.generatedAt) ?? str(first && first.generatedAt), session = dayOf(universe && universe.sessionDate) ?? dayOf(first && first.sessionDate), n = universeOk(universe) ? universe.t.length : 0;
  const rows = COMPARED.map((key) => {
    const m = MEASURES[key], col = n ? columnOf(universe, key) : null, own = key === "ivp" ? names.map((t) => stored(universe, cards.get(t), t)) : names.map((t) => cardMeasure(cards.get(t), key));
    const v = key === "chg" ? quotes.map((q) => q.chg) : own.every((x) => x !== null) ? own : names.map((t, i) => (rowOf(universe, t) || (() => null))(key) ?? own[i]);
    return { key, label: m.label, unit: m.unit, dp: m.dp, signed: m.signed, v: v.map(kept), p: v.map((x, i) => (key === "ivp" ? x : col && !(key === "chg" && quotes[i].session !== session) ? shareBelow(col, x) : null)) };
  }).filter((r) => r.v.some((x) => x !== null));
  const held = (a, b) => { const rel = relations ? relations(a) : null; return (rel && Array.isArray(rel.partners) ? rel.partners : []).find((p) => p && p.t === b && fin(p.r) !== null) || null; };
  const pairs = names.length !== 2 && by !== "partners" ? [] : names.flatMap((a, i) => names.slice(i + 1).map((b) => { const own = by === "partners" ? pairOf(cards, a, b, session) : null, p = held(a, b) || held(b, a) || own; return p && { a, b, r: p.r, whole: own && own.whole }; })).filter(Boolean), pair = names.length === 2 ? pairs[0] || null : null, slug = names.join("-"), facts = [];
  const day = (q) => (q.running ? (q.live ? "on the day" : "at " + clock(q.at)) : "on " + shortDay(q.session));
  for (const r of rows) {
    if (r.v.filter((x) => x !== null).length < 2) continue;
    const chg = r.key === "chg", places = names.map((t, i) => (r.v[i] === null ? null : put(t, chg ? "day" : r.key, said(r.unit, r.v[i], r), r.key === "ivp" ? "share of its past year with a lower implied volatility" : MEASURES[r.key].label, { v: r.v[i], side: r.signed ? (r.v[i] > 0 ? "up" : r.v[i] < 0 ? "down" : null) : null })));
    facts.push(fact("compare/" + slug + "/" + r.key, (chg ? "By the move" + (one ? " " + day(quotes[0]) : "") : "By " + MEASURES[r.key].say) + ": " + listed(names.map((t, i) => (r.v[i] === null ? null : t + " " + said(r.unit, r.v[i], r) + (chg && !one ? " " + day(quotes[i]) : ""))).filter(Boolean)) + ".", chg && moving ? "strips" : "universe", chg && moving ? moving.at : at, names, places));
  }
  if (pair) facts.push(fact("compare/" + slug + "/r", names[0] + " and " + names[1] + " move together beyond the market, with a rank correlation of " + formatFixed(pair.r, { dp: 2 }) + ".", "relations", at, names, [put(null, "pair.r", formatFixed(pair.r, { dp: 2 }), "rank correlation beyond the market", { v: pair.r })]));
  const series = names.map((_, i) => { const c = quotes[i].closes.c; return c && c.length > 1 ? c.slice(-VIEW.pair) : null; }), days = Math.min(...series.filter(Boolean).map((c) => c.length)), ivp = rows.find((r) => r.key === "ivp"), full = ivp && ivp.v.every((x) => x !== null);
  const iv = rows.find((r) => r.key === "iv30"), levels = iv && iv.v.every((x) => x !== null) ? names.map((t, i) => [t, iv.v[i]]).sort((a, b) => b[1] - a[1]) : null, old = past(session, now);
  const richer = judge === true && by === "ivp" ? richerSaid(names, rows, old) : null;
  if (richer) facts.unshift(fact("compare/" + slug + "/richer", richer, "universe", at, names));
  return { facts, used: facts.length, view: envelope("compare", listed(names) + " side by side", { at: moving ? moving.at : at, session: moving ? moving.session : session, ...clocked(moving), base: moving && moving.session !== session ? session : null, sub: n ? "Placed among " + n + " names" : null, open: names.map((t) => ["PRICE", t]), names, rows, r: pair ? pair.r : null,
    quotes: quotes.map((q) => ({ px: round(q.px, 4), chg: kept(q.chg), live: Boolean(q.live), session: q.session })), days: Number.isFinite(days) ? days : 0, series: series.map((c) => (c ? c.slice(-days).map((x, _, a) => round(x / a[0] - 1, 5)) : null)),
    line: richer || (by === "partners" ? pairsSaid(names, pairs, relations) : by && by !== "iv30" ? (rows.some((r) => r.key === by) ? rowSaid(names, rows.find((r) => r.key === by), { quotes, one, old }) + (wide ? apartSaid(names, rows, old) : "") : "No " + ((MEASURES[by] || {}).line || (MEASURES[by] || {}).label || "figure") + " of " + listed(names) + " is stored.") : levels ? levelsSaid(levels, old) + (full ? " " + yearsSaid(names.map((t, i) => [t, ivp.v[i]]).sort((a, b) => b[1] - a[1]), old) : "") : null) }) };
}
