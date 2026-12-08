export const CLOSES = Object.freeze({
  v: 1,
  bars: 50,
  minBars: 20,
  namesMax: 30,
  decimals: 4,
});

export const CLOSES_WHY = Object.freeze({
  no_card: "No stored card for this name.",
  no_closes: "The stored card holds no daily closes.",
  short: "Fewer than 20 daily closes since the last split or break.",
});

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const realDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"));
const round = (v) => {
  const k = 10 ** CLOSES.decimals;
  return Math.round(v * k) / k;
};

export function closesOfCard(card, { bars = CLOSES.bars, minBars = CLOSES.minBars } = {}) {
  if (!card || typeof card !== "object") return { why: "no_card" };
  const context = card.panels && card.panels.context;
  const list = context && Array.isArray(context.candles) ? context.candles : null;
  if (!list) return { why: "no_closes" };
  const breaks = new Set((Array.isArray(context.breaks) ? context.breaks : []).map((b) => b && b.date).filter(realDay));
  const rows = [];
  for (const k of list) {
    if (!Array.isArray(k) || !realDay(k[0]) || !finite(k[4]) || !(k[4] > 0)) continue;
    rows.push([k[0], k[4]]);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  let from = 0;
  for (let i = 0; i < rows.length; i++) if (breaks.has(rows[i][0])) from = i;
  const kept = rows.slice(from).slice(-bars);
  if (kept.length < minBars) return { why: rows.length ? "short" : "no_closes" };
  return { d: kept[kept.length - 1][0], first: kept[0][0], cut: from > 0 && from > rows.length - bars ? 1 : 0, c: kept.map((r) => round(r[1])) };
}

export function closesBody(cards, tickers, session = null) {
  const names = {};
  const absent = {};
  for (const t of tickers) {
    const got = closesOfCard(cards.get(t) || null);
    if (got.c) names[t] = got;
    else absent[t] = got.why === "no_card" || !cards.has(t) ? "no_card" : got.why;
  }
  return { v: CLOSES.v, bars: CLOSES.bars, session: realDay(session) ? session : null, names, absent };
}

export function closesTickers(text, isTicker) {
  const seen = new Set();
  const out = [];
  for (const raw of String(text || "").split(",")) {
    const t = raw.trim().toUpperCase();
    if (!t || seen.has(t)) continue;
    if (!isTicker(t)) return null;
    seen.add(t);
    out.push(t);
  }
  out.sort();
  return out.length && out.length <= CLOSES.namesMax ? out : null;
}

export function closesLine(values) {
  const list = Array.isArray(values) ? values.filter(finite) : [];
  if (list.length < 2) return null;
  const first = list[0];
  const last = list[list.length - 1];
  return { first, last, change: first > 0 ? last / first - 1 : null, high: Math.max(...list), low: Math.min(...list), n: list.length };
}
