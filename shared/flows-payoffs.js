export const PAYOFFS = Object.freeze({ v: 1, namesMax: 40, legsMax: 4 });

export const PAYOFFS_RULE = "Best grade first, then expected value per dollar at risk.";

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const numOr = (v) => (finite(v) ? v : null);
const pair = (a, b) => [numOr(a), numOr(b)];

export function leadOf(card) {
  const e = card && card.engine;
  if (!e || !Array.isArray(e.structures) || !Array.isArray(e.ideas) || !e.ideas.length) return null;
  return e.structures.find((s) => s && s.id === e.ideas[0]) || null;
}

function legOf(l) {
  if (!l || !["C", "P", "S"].includes(l.type) || !finite(l.side) || !finite(l.qty)) return null;
  if (l.type !== "S" && !(finite(l.k) && l.k > 0)) return null;
  return [l.side * l.qty, l.type, l.type === "S" ? null : l.k, typeof l.expiry === "string" ? l.expiry : null, ...pair(l.bid, l.ask), numOr(l.iv), numOr(l.delta)];
}

function endOf(s) {
  const g = s.grid;
  if (new Set(s.legs.filter((l) => l.expiry).map((l) => l.expiry)).size < 2 || !g || !Array.isArray(g.spot) || !Array.isArray(g.vol) || !Array.isArray(g.pnl) || !Array.isArray(g.days)) return null;
  const flat = g.vol.indexOf(0), last = g.days.length - 1;
  if (flat < 0 || last < 0) return null;
  const pts = g.spot.map((x, i) => [x, g.pnl[i] && g.pnl[i][flat] ? g.pnl[i][flat][last] : null]).filter((p) => finite(p[0]) && finite(p[1]));
  return pts.length > 2 ? [...new Map(pts.map((p) => [p[0], p])).values()].sort((a, b) => a[0] - b[0]) : null;
}

export function payoffRow(ticker, card) {
  const s = leadOf(card);
  if (!s || !Array.isArray(s.legs) || !s.legs.length || s.legs.length > PAYOFFS.legsMax) return null;
  const legs = s.legs.map(legOf), price = s.price || {}, ev = s.ev || {}, prob = s.prob || {}, cap = s.capital || {};
  if (legs.some((l) => l === null) || !finite(price.fill) || !finite(card.engine.spot) || typeof s.expiry !== "string") return null;
  const band = Array.isArray(ev.pBand) ? ev.pBand.filter(finite) : [];
  return {
    t: ticker, id: s.family, dir: s.dir || null, risk: s.risk || null, g: numOr(s.grade), score: numOr(s.score), x: s.expiry, dte: numOr(s.dte), px: card.engine.spot,
    legs, cost: price.fill, mp: s.profitUnbounded ? null : numOr(s.maxProfit), ml: s.lossUnbounded ? null : numOr(s.maxLoss), pu: s.profitUnbounded === true, lu: s.lossUnbounded === true,
    be: (Array.isArray(s.breakevens) ? s.breakevens : []).filter(finite), q: numOr(prob.popQ), p: numOr(prob.popP),
    ev: numOr(ev.p), lo: band.length ? Math.min(...band) : null, hi: band.length ? Math.max(...band) : null, cap: numOr(cap.value), end: endOf(s),
  };
}

export const byRule = (a, b) => (b.g === null ? -1 : b.g) - (a.g === null ? -1 : a.g) || (b.score === null ? -Infinity : b.score) - (a.score === null ? -Infinity : a.score) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0);

export function ideaTickers(ideas, isTicker) {
  const rows = ideas && Array.isArray(ideas.rows) ? ideas.rows : [];
  return [...new Set(rows.map((r) => r && r.t).filter((t) => typeof t === "string" && isTicker(t)))].slice(0, PAYOFFS.namesMax);
}

export function payoffsBody(ideas, cards) {
  const rows = [], left = {};
  const listed = ideas && Array.isArray(ideas.rows) ? ideas.rows : [];
  for (const r of listed) {
    if (!r || typeof r.t !== "string" || !cards.has(r.t)) continue;
    const card = cards.get(r.t);
    if (!card) { left[r.t] = "no_card"; continue; }
    if (card.sessionDate !== ideas.sessionDate) { left[r.t] = "other_session"; continue; }
    const row = payoffRow(r.t, card);
    if (row) rows.push(row); else left[r.t] = "no_structure";
  }
  return { v: PAYOFFS.v, status: "ok", sessionDate: ideas && typeof ideas.sessionDate === "string" ? ideas.sessionDate : null, generatedAt: ideas && typeof ideas.generatedAt === "string" ? ideas.generatedAt : null, rule: PAYOFFS_RULE, n: rows.length, rows: rows.sort(byRule), left };
}
