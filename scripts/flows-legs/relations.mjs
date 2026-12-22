import { num } from "../../shared/flows-features.js";
import { RELATIONS, buildRelations, fitRelations, relationsBytes } from "../../shared/flows-relations.js";
import { ATTRIB, buildSplit, industryLabel } from "../../shared/flows-attrib.js";
import { HORIZON_SESSIONS, earningsState, laterCandidate } from "../../shared/flows-horizon.js";

export const RELATIONS_READS = 60;

const fundSet = (set, holds, tickers) => tickers.map((t) => Object.freeze({ t, set, holds }));

export const SPLIT_FUNDS = Object.freeze([
  ...fundSet("Gold", true, ["GLD", "IAU"]), ...fundSet("Silver", true, ["SLV"]), ...fundSet("Copper", true, ["CPER"]),
  ...fundSet("Miners", false, ["GDX", "GDXJ", "SIL", "SILJ", "COPX"]), ...fundSet(null, false, ["QQQ", "IWM"]),
]);

const usable = (got) => Boolean(got && Array.isArray(got.bars) && got.bars.length);

export function cardBars(card) {
  const context = card && card.panels && card.panels.context;
  const list = context && Array.isArray(context.candles) ? context.candles : null;
  if (!list) return null;
  const bars = [];
  for (const k of list) if (Array.isArray(k) && k[0]) bars.push({ d: String(k[0]), c: num(k[4], null) });
  return { bars, breaks: (Array.isArray(context.breaks) ? context.breaks : []).map((b) => b && b.date).filter(Boolean) };
}

export function cardIndustry(cardX) {
  const parts = cardX && cardX.dx && cardX.dx.parts, profile = parts && parts.profile;
  return industryLabel(profile && profile.x && profile.x.industry);
}

export function universeNames(universe) {
  const t = universe && Array.isArray(universe.t) ? universe.t : [];
  const sectors = universe && Array.isArray(universe.sectors) ? universe.sectors : [];
  const sec = universe && Array.isArray(universe.sec) ? universe.sec : [];
  const out = [];
  for (let i = 0; i < t.length; i++) {
    if (typeof t[i] !== "string" || !t[i]) continue;
    const s = Number.isInteger(sec[i]) && sec[i] >= 0 ? sectors[sec[i]] : null;
    out.push({ t: t[i], sector: typeof s === "string" && s ? s : null });
  }
  return out;
}

export function reactsOf(universe) {
  const u = universe && typeof universe === "object" ? universe : {}, cols = u.cols && typeof u.cols === "object" ? u.cols : {};
  if (!Array.isArray(u.t) || !Array.isArray(cols.ed) || !Array.isArray(cols.rd)) return null;
  const old = (u.rdBasis && u.rdBasis.unstated) || {}, at = new Map(u.t.map((t, i) => [t, i])), whole = (v) => (Number.isInteger(v) ? v : null);
  return (ticker, j) => {
    const i = at.get(ticker);
    if (i === undefined || !Number.isInteger(j) || j < 0 || j > ATTRIB.AHEAD) return false;
    const ed = whole(cols.ed[i]);
    return earningsState({ ed, rd: whole(cols.rd[i]), rdMax: whole(old[ticker]), edMax: laterCandidate(u.edUnstated, u.edUnstatedThrough, ticker, ed) }, HORIZON_SESSIONS, j) === "reaction";
  };
}

export async function runRelations({
  sessionDate, generatedAt, universe = [], barsFor = null, fetchBars = null, publish, pool = null, width = 1,
  cap = RELATIONS_READS, stop = () => false, always = false, industryOf = null, funds = SPLIT_FUNDS, reacts = null, days = null,
} = {}) {
  const market = RELATIONS.MARKET;
  const seen = new Set([market]);
  const wanted = [];
  for (const u of Array.isArray(universe) ? universe : []) {
    if (!u || typeof u.t !== "string" || !u.t || seen.has(u.t)) continue;
    seen.add(u.t);
    wanted.push({ t: u.t, sector: typeof u.sector === "string" && u.sector ? u.sector : null });
  }
  const bars = new Map();
  const missing = [];
  for (const t of [market, ...wanted.map((u) => u.t)]) {
    const held = barsFor ? await barsFor(t) : null;
    if (usable(held)) bars.set(t, held);
    else missing.push(t);
  }
  const reads = { inHand: bars.size, read: 0, failed: 0, left: 0 };
  const ask = fetchBars ? missing.slice(0, Math.max(0, cap)) : [];
  const one = async (t) => {
    let got = null;
    try { got = await fetchBars(t); } catch { got = null; }
    if (usable(got)) { bars.set(t, got); reads.read++; } else reads.failed++;
  };
  if (ask.length) {
    if (pool) await pool(ask, one, { width, stopEarly: stop });
    else for (const t of ask) { if (stop()) break; await one(t); }
  }
  reads.left = missing.length - reads.read - reads.failed;
  const of = (t) => bars.get(t) || { bars: [], breaks: [] };
  const payload = buildRelations({
    sessionDate, generatedAt, universe: wanted.length + 1,
    market: bars.has(market) ? { t: market, bars: of(market).bars, breaks: of(market).breaks } : null,
    names: wanted.map((u) => ({ t: u.t, sector: u.sector, bars: of(u.t).bars, breaks: of(u.t).breaks })),
  });
  payload.basis = { ...payload.basis, reads };
  const b = payload.basis;
  const read = `${reads.inHand} in hand, ${reads.read} read` + (reads.failed ? `, ${reads.failed} failed` : "") + (reads.left ? `, ${reads.left} not read` : "");
  if (payload.status !== "ok") {
    if (always) await publish("relations", payload);
    return { state: "thin", payload, line: `  relations: nothing published, the stored row stands — ${payload.reason} (${read})` };
  }
  const extra = [];
  for (const f of funds) {
    const held = bars.get(f.t) || (barsFor ? await barsFor(f.t) : null);
    if (usable(held)) extra.push({ ...f, bars: held.bars, breaks: held.breaks });
  }
  const names = [];
  for (const t of payload.t) names.push({ t, industry: industryOf ? await industryOf(t) : null, bars: of(t).bars, breaks: of(t).breaks });
  const split = buildSplit({ payload, market: { t: market, bars: of(market).bars, breaks: of(market).breaks }, names, funds: extra, reacts });
  if (split) payload.split = split;
  if (days) payload.days = days;
  if (split || days) fitRelations(payload);
  await publish("relations", payload);
  return {
    state: "published", payload,
    line: `  relations: ${b.names} of ${b.universe} name(s) over ${b.window} sessions to ${b.to}; ${b.held} pair(s) held of ${b.tested} tested, ` +
      `${b.groups} group(s) of ${b.grouped} name(s); ${split ? split.by.filter(Boolean).length + " with a group part" : "no split"}; ${read}; ${relationsBytes(payload)} bytes`,
  };
}
