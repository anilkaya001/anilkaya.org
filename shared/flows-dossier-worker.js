import { buildDossier, renderDossierForModel, DEFAULT_BUDGET_TOKENS, cleanLabel, tms, isoOf, VENDOR_ROUTES, EXTRACT_VERSIONS } from "./flows-dossier.js";
import { REDUCERS, quoteExtract, unwrap } from "./flows-dossier-vendor.js";
import { buildContext, neuronTier } from "./flows-neuron.js";
import { screenReading, SCREEN_LINES } from "./flows-neuron-screen.js";
import { earningsHistory } from "./flows-catalysts.js";
import { UNIVERSE_COLUMNS, UNIVERSE_PERCENTILES, sessionsBetween } from "./flows-cross.js";
import { SECTOR_TIDES } from "./flows-live.js";
import { newsSource } from "./flows-news.js";
import { headlineOf } from "./flows-headline.js";
import { batchWithClock, ondemandAllowed, memoizedClock } from "./flows-live-worker.js";
import { expectedNightlySession, freshHeaders } from "./flows-freshness.js";
import { opById, pathFor } from "./flows-vendor-ops.js";
import { PARTS, usableX } from "./flows-vendor-extras.js";

export const DOSSIER_SCHEMA_SQL =
  "CREATE TABLE IF NOT EXISTS flows_dossier_cache (ticker TEXT NOT NULL CHECK (length(ticker) BETWEEN 1 AND 10), " +
  "kind TEXT NOT NULL, fetched_at INTEGER NOT NULL CHECK (fetched_at > 0), " +
  "payload TEXT NOT NULL CHECK (length(payload) <= 8192), PRIMARY KEY (ticker, kind)) WITHOUT ROWID";

export const CACHE_KINDS = Object.freeze(["identity", "fundamentals", "analysts", "earnings", "positioning"]);

export const CACHE_TTL_S = Object.freeze({
  identity: 24 * 3600, fundamentals: 24 * 3600, analysts: 6 * 3600, earnings: 12 * 3600, positioning: 24 * 3600,
});

export const FAST_TTL_S = Object.freeze({ news: 300, levels: 60, quote: 5 });

export const ASSEMBLED_TTL_S = 30;

export const BUDGET = Object.freeze({ maxCalls: 9, sourceMs: 2500, deadlineMs: 3000, payloadBytes: 8192 });

export const NONE_WHY = "This name is not in the nightly universe, so no dealer positioning or option chain is held for it; the ticker page can read a quote for it on demand and nothing more.";

const sourceOf = (id, op, rest) => {
  const entry = opById(op);
  return { id, op, ...rest, maxBytes: entry.maxBytes, path: entry.path.includes("{ticker}") ? (t) => pathFor(op, { ticker: t }) : () => pathFor(op) };
};

export const SOURCES = Object.freeze([
  sourceOf("info", "info", { kind: "identity", prio: 1, params: () => ({}) }),
  { id: "quote", op: "stock-state", kind: null, fast: true, prio: 2 },
  sourceOf("news", "news", { kind: null, fast: true, prio: 3, params: (t) => ({ ticker: t, limit: 12 }) }),
  sourceOf("analysts", "analysts", { kind: "analysts", prio: 4, params: (t) => ({ ticker: t, limit: 30 }) }),
  sourceOf("financials", "financials", { kind: "fundamentals", prio: 5, params: () => ({}) }),
  sourceOf("ownership", "ownership", { kind: "positioning", prio: 6, params: () => ({ limit: 25, order: "value", order_direction: "desc" }) }),
  sourceOf("earnings", "earnings", { kind: "earnings", prio: 7, params: () => ({}) }),
  sourceOf("profile", "profile", { kind: "identity", prio: 8, params: () => ({}) }),
  sourceOf("estimates", "earnings-estimates", { kind: "earnings", prio: 9, params: () => ({}) }),
  sourceOf("breakdown", "fundamental-breakdown", { kind: "fundamentals", prio: 10, params: () => ({}) }),
  sourceOf("levels", "darkpool-levels", { kind: null, fast: true, prio: 11, params: () => ({}) }),
  sourceOf("short", "short-interest", { kind: "positioning", prio: 12, params: () => ({}) }),
  sourceOf("insiders", "insider-flow", { kind: "positioning", prio: 13, params: () => ({ limit: 60 }) }),
]);

const SOURCE_BY_ID = Object.freeze(Object.fromEntries(SOURCES.map((s) => [s.id, s])));

export const MARK_TTL_S = 60;

export const markUrl = (id, ticker) => {
  const src = SOURCE_BY_ID[id];
  return "https://flows-dossier.internal/failed/" + ((src && src.kind) || "fast") + "/" + id + "/" + ticker;
};

const REDUCE_PLAIN = new Set(["info", "profile", "financials", "breakdown", "estimates", "ownership", "short", "insiders", "levels"]);

export const REDUCE_TICKER = new Set(["analysts", "news"]);

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const tryParse = (text, fallback = null) => {
  if (text === null || text === undefined) return fallback;
  if (typeof text !== "string") return text;
  try { return JSON.parse(text); } catch { return fallback; }
};

const UNIVERSE_KEYS = Object.freeze(UNIVERSE_COLUMNS.map((c) => c.key));

export const DOSSIER_SQL = Object.freeze({
  card: "SELECT payload, updated_at, json_extract(payload, '$.sessionDate') AS session, " +
    "COALESCE(json_extract(payload, '$.readAt'), json_extract(payload, '$.generatedAt')) AS read_iso FROM flows_payload WHERE id = ?",
  cardX: "SELECT updated_at, json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.generatedAt') AS generated, " +
    "json_extract(payload, '$.engine') AS engine, json_extract(payload, '$.short') AS short, json_extract(payload, '$.insiders') AS insiders, " +
    "json_extract(payload, '$.earnings') AS earnings, json_extract(payload, '$.dx') AS dx, json_extract(payload, '$.vx') AS vx, json_extract(payload, '$.pm') AS pm FROM flows_payload WHERE id = ?",
  universe: "SELECT p.updated_at AS updated_at, json_extract(p.payload, '$.sessionDate') AS session, json_extract(p.payload, '$.generatedAt') AS generated, " +
    "json_extract(p.payload, '$.n') AS n, json_extract(p.payload, '$.units') AS units, x.i AS i, " +
    UNIVERSE_KEYS.map((k) => "json_extract(p.payload, '$.cols." + k + "[' || x.i || ']') AS c_" + k).join(", ") + ", " +
    UNIVERSE_PERCENTILES.map((k) => "json_extract(p.payload, '$.pct." + k + "[' || x.i || ']') AS p_" + k).join(", ") + ", " +
    "json_extract(p.payload, '$.sectors[' || json_extract(p.payload, '$.sec[' || x.i || ']') || ']') AS sector, " +
    "json_extract(p.payload, '$.sectorTilt[' || json_extract(p.payload, '$.sec[' || x.i || ']') || ']') AS sector_tilt " +
    "FROM flows_payload p, (SELECT length(pre) - length(replace(pre, ',', '')) AS i FROM " +
    "(SELECT substr(t, 1, instr(t, '\"' || ?1 || '\"')) AS pre FROM (SELECT json_extract(payload, '$.t') AS t FROM flows_payload WHERE id = 'universe') " +
    "WHERE instr(t, '\"' || ?1 || '\"') > 0)) x WHERE p.id = 'universe'",
  regime: "SELECT updated_at, json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.generatedAt') AS generated, " +
    ["SPY", "QQQ", "IWM"].map((t) => "json_object('status', json_extract(payload, '$.etfTide.byEtf." + t + ".status'), 'net', json_extract(payload, '$.etfTide.byEtf." + t +
      ".net'), 'date', json_extract(payload, '$.etfTide.byEtf." + t + ".date')) AS " + t.toLowerCase()).join(", ") + ", " +
    "json_object('status', json_extract(payload, '$.zeroDte.status'), 'share', json_extract(payload, '$.zeroDte.share')) AS zero, " +
    "json_object('status', json_extract(payload, '$.volCurve.byIndex.SPY.status'), 'ts', json_extract(payload, '$.volCurve.byIndex.SPY.ts'), " +
    "'fs', json_extract(payload, '$.volCurve.byIndex.SPY.fs'), 'shape', json_extract(payload, '$.volCurve.byIndex.SPY.shape')) AS curve, " +
    "json_object('status', json_extract(payload, '$.impliedCorrelation.byIndex.SPY.status'), 'rho', json_extract(payload, '$.impliedCorrelation.byIndex.SPY.rho')) AS corr " +
    "FROM flows_payload WHERE id = 'regime'",
  events: "SELECT updated_at, json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.generatedAt') AS generated, " +
    "json_extract(payload, '$.macro') AS macro, json_extract(payload, '$.rows[' || (SELECT (length(pre) - length(replace(pre, '{\"t\":\"', ''))) / 6 FROM " +
    "(SELECT substr(r, 1, instr(r, '{\"t\":\"' || ?1 || '\"')) AS pre FROM (SELECT json_extract(payload, '$.rows') AS r FROM flows_payload WHERE id = 'events') " +
    "WHERE instr(r, '{\"t\":\"' || ?1 || '\"') > 0)) || ']') AS row FROM flows_payload WHERE id = 'events'",
  roster: "SELECT json_extract(payload, '$.depth.\"' || ? || '\"') AS depth FROM flows_payload WHERE id = 'roster'",
  macro: "SELECT updated_at, json_extract(payload, '$.session') AS session, json_extract(payload, '$.generatedAt') AS generated, " +
    "json_extract(payload, '$.rates.spreads.s2s10') AS s2s10, " +
    "COALESCE(" + [0, 1, 2, 3, 4, 5].map((i) => "CASE WHEN json_extract(payload, '$.rates.curve[" + i + "][0]') = '10year' THEN json_extract(payload, '$.rates.curve[" + i + "][1]') END").join(", ") + ") AS ten, " +
    " json_extract(payload, '$.fx.breadth') AS breadth, " +
    "json_extract(payload, '$.futures.products.ES.chg1') AS es, json_extract(payload, '$.crypto.BTC.chg1') AS btc, " +
    [0, 1, 2, 3].map((i) => "json_object('at', json_extract(payload, '$.odds.events[" + i + "].at'), 'event', json_extract(payload, '$.odds.events[" + i + "].event'), " +
      "'price', json_extract(payload, '$.odds.events[" + i + "].markets[0].price'), 'resolved', json_extract(payload, '$.odds.events[" + i + "].markets[0].resolved'), 'thin', json_extract(payload, '$.odds.events[" + i + "].markets[0].thin')) AS e" + i).join(", ") + " " +
    "FROM flows_payload WHERE id = 'macro'",
  strips: "SELECT read_at, session, json_extract(payload, '$.rows.\"' || ?1 || '\"') AS row, json_extract(payload, '$.fields') AS fields FROM flows_live WHERE id = 'live:strips'",
  market: "SELECT read_at, session, json_extract(payload, '$.tide.status') AS tide_status, json_extract(payload, '$.last.tideNet') AS tide_net, " +
    "json_extract(payload, '$.tide.lastAt') AS tide_last, json_extract(payload, '$.sectors.rows') AS sectors FROM flows_live WHERE id = 'live:market'",
  alerts: "SELECT read_at, session, CASE WHEN instr(payload, '\"t\":\"' || ?1 || '\"') > 0 THEN json_extract(payload, '$.rows') END AS rows FROM flows_live WHERE id = 'live:alerts'",
  liveNews: "SELECT read_at, session, CASE WHEN instr(payload, '\"' || ?1 || '\"') > 0 THEN json_extract(payload, '$.rows') END AS rows FROM flows_live WHERE id = 'live:news'",
  news: "SELECT updated_at, json_extract(payload, '$.sessionDate') AS session, CASE WHEN instr(payload, '\"' || ?1 || '\"') > 0 THEN json_extract(payload, '$.rows') END AS rows FROM flows_payload WHERE id = 'news'",
  tape: "SELECT payload, read_at, session FROM flows_tape WHERE ticker = ?",
  cache: "SELECT kind, fetched_at, payload FROM flows_dossier_cache WHERE ticker = ?1 AND kind IN ('identity', 'fundamentals', 'analysts', 'earnings', 'positioning')",
});

export const DOSSIER_WRITE_SQL =
  "INSERT INTO flows_dossier_cache (ticker, kind, fetched_at, payload) VALUES (?, ?, ?, ?) " +
  "ON CONFLICT(ticker, kind) DO UPDATE SET fetched_at = excluded.fetched_at, payload = excluded.payload";

export function dossierStatements(db, ticker, withMacro = false) {
  const q = (name, ...binds) => db.prepare(DOSSIER_SQL[name]).bind(...binds);
  const list = [
    q("card", "card:" + ticker), q("cardX", "card-x:" + ticker), q("universe", ticker), q("regime"), q("events", ticker), q("roster", ticker),
    q("strips", ticker), q("market"), q("alerts", ticker), q("liveNews", ticker), q("news", ticker), q("tape", ticker), q("cache", ticker),
  ];
  if (withMacro) list.push(q("macro"));
  return list;
}

const STATEMENT_NAMES = Object.freeze(["card", "cardX", "universe", "regime", "events", "roster", "strips", "market", "alerts", "liveNews", "news", "tape", "cache", "macro"]);

function decodeMacro(row) {
  if (!row) return null;
  const events = [0, 1, 2, 3].map((i) => tryParse(row["e" + i], null)).filter((e) => isObj(e) && typeof e.at === "string" && typeof e.event === "string");
  return {
    sessionDate: typeof row.session === "string" ? row.session.slice(0, 10) : null,
    generatedAt: typeof row.generated === "string" ? row.generated : null,
    s2s10: isNum(row.s2s10) ? row.s2s10 : null,
    ten: isNum(row.ten) ? row.ten : null,
    breadth: tryParse(row.breadth, null),
    es: isNum(row.es) ? row.es : null,
    btc: isNum(row.btc) ? row.btc : null,
    events,
  };
}

const first = (res) => (res && res.results && res.results[0] ? res.results[0] : null);

export function decodeUniverse(row) {
  if (!row || row.i === null || row.i === undefined) return null;
  const units = tryParse(row.units, {}) || {};
  const u = {};
  for (const k of UNIVERSE_KEYS) {
    const raw = row["c_" + k];
    const scale = Array.isArray(units[k]) ? Number(units[k][1]) : NaN;
    u[k] = isNum(raw) && Number.isFinite(scale) && scale !== 0 ? raw / scale : null;
  }
  const pct = {};
  for (const k of UNIVERSE_PERCENTILES) pct[k] = isNum(row["p_" + k]) ? row["p_" + k] : null;
  return {
    sessionDate: typeof row.session === "string" ? row.session.slice(0, 10) : null,
    generatedAt: typeof row.generated === "string" ? row.generated : null,
    rank: Number(row.i) + 1, n: Number(row.n) || null,
    sector: typeof row.sector === "string" ? row.sector : null,
    sectorTilt: isNum(row.sector_tilt) ? row.sector_tilt / 100 : null,
    u, pct,
  };
}

function decodeStrip(row, readAt, session, fields) {
  const list = tryParse(row, null);
  const names = tryParse(fields, null);
  if (!Array.isArray(list) || !Array.isArray(names)) return null;
  const values = {};
  names.forEach((name, i) => { values[name] = isNum(list[i]) ? list[i] : null; });
  return { readAt: Number(readAt), session, values };
}

function decodeMarket(row, ticker, sector) {
  if (!row) return { market: null, sectorEtf: null };
  const tideNet = isNum(row.tide_net) ? row.tide_net : null;
  const market = { readAt: Number(row.read_at), session: row.session, tideStatus: row.tide_status || null, tideNet, tideLastAt: typeof row.tide_last === "string" ? row.tide_last : null };
  const rows = arr(tryParse(row.sectors, []));
  const entry = SECTOR_TIDES.find((s) => s.sector === sector);
  const hit = entry ? rows.find((r) => r && r.etf === entry.etf) : null;
  const sectorEtf = hit ? { etf: hit.etf, name: typeof hit.name === "string" ? hit.name : null, chg: isNum(hit.chg) ? hit.chg : null,
    lean: isNum(hit.lean) ? hit.lean : null, net: isNum(hit.net) ? hit.net : null, asOf: null } : null;
  return { market, sectorEtf };
}

function decodeRegime(row) {
  if (!row) return null;
  const etf = {};
  for (const [key, name] of [["spy", "SPY"], ["qqq", "QQQ"], ["iwm", "IWM"]]) etf[name] = tryParse(row[key], null);
  return {
    sessionDate: typeof row.session === "string" ? row.session.slice(0, 10) : null,
    generatedAt: typeof row.generated === "string" ? row.generated : null,
    etf, zeroDte: tryParse(row.zero, null), curve: tryParse(row.curve, null), corr: { SPY: tryParse(row.corr, null) },
  };
}

function decodeEvents(row) {
  if (!row) return null;
  return {
    sessionDate: typeof row.session === "string" ? row.session.slice(0, 10) : null,
    generatedAt: typeof row.generated === "string" ? row.generated : null,
    macro: tryParse(row.macro, null), row: tryParse(row.row, null),
  };
}

function newsRowsFrom(rows, ticker) {
  const out = [];
  for (const r of arr(tryParse(rows, []))) {
    if (!isObj(r) || !arr(r.tickers).includes(ticker)) continue;
    const at = typeof r.createdAt === "string" ? isoOf(tms(r.createdAt)) : null;
    const said = headlineOf(r.headline);
    const headline = said.text === null ? null : said.text.slice(0, 260);
    if (!at || !headline) continue;
    out.push({ at, h: headline, src: cleanLabel(said.outlet || newsSource(r.source), 28), sent: ["positive", "negative", "neutral"].includes(r.sentiment) ? r.sentiment : null, major: typeof r.major === "boolean" ? r.major : null });
  }
  return out;
}

export function neuronView({ ticker, card, universe, roster, expected }) {
  if (card && (card.status === "pending" || !isObj(card.panels))) {
    return { status: "pending", tier: null, code: null, why: null, note: "The card for " + ticker + " has not landed yet.", sessionDate: null, generatedAt: null };
  }
  if (card) {
    const context = buildContext(card, { expectedSession: expected });
    const tag = neuronTier(card, context);
    const sessionDate = typeof card.sessionDate === "string" ? card.sessionDate.slice(0, 10) : null;
    const gap = expected && sessionDate ? sessionsBetween(sessionDate, expected) : 0;
    const generatedAt = typeof card.generatedAt === "string" ? card.generatedAt : null;
    if (gap !== null && gap >= SCREEN_LINES.EXPIRED_SESSIONS) {
      return { status: "ok", tier: "expired", code: "expired.sessions", why: "Expired: this card describes " + sessionDate + ", " + gap + " sessions before the last close.",
        context: null, sessionDate, generatedAt, behind: gap };
    }
    return { status: "ok", tier: tag.tier, code: tag.code, why: tag.why, context, sessionDate, generatedAt, behind: gap === null ? 0 : gap };
  }
  if (universe) {
    const age = universe.sessionDate && expected ? sessionsBetween(universe.sessionDate, expected) : 0;
    const screen = screenReading({ ticker, u: universe.u, pct: universe.pct, sector: universe.sector, sessionDate: universe.sessionDate,
      expectedSession: expected, behind: age === null ? 0 : age });
    const readable = screen.status === "ok";
    return {
      status: "ok", tier: readable ? screen.tier : "unpriceable", code: readable ? screen.noIdeaCode : "screen.no-inputs",
      why: readable ? screen.why : "The screener row carries none of the inputs a reading is built on.",
      screen: readable ? screen : null, sessionDate: universe.sessionDate, generatedAt: universe.generatedAt, behind: age === null ? 0 : age,
    };
  }
  if (roster) {
    return { status: "pending", tier: null, code: "scheduled", why: null, note: "A card for " + ticker + " is built by tonight's run, so there is nothing to read yet.", sessionDate: null, generatedAt: null };
  }
  return { status: "absent", tier: "none", code: "not-covered", why: NONE_WHY, sessionDate: null, generatedAt: null };
}

function mergeEngine(card, x) {
  if (!card || !isObj(card.engine) || card.engine.status !== "split") return card;
  const block = x && isObj(x.engine) && x.sessionDate === card.sessionDate ? x.engine : null;
  card.engine = block || { status: "unreadable", key: card.engine.key };
  return card;
}

const ttlOf = (src, part) => (part && isNum(part.ttlS) ? part.ttlS : CACHE_TTL_S[src.kind]);

export function nightlyView(cache, cardX, now) {
  const view = {};
  for (const [kind, v] of Object.entries(cache || {})) view[kind] = { fetchedAt: v.fetchedAt, parts: { ...v.parts } };
  const dx = cardX && isObj(cardX.dx) ? cardX.dx : null;
  const used = [];
  if (!dx) return { view, used };
  for (const src of SOURCES) {
    if (src.fast || !PARTS[src.id] || PARTS[src.id].group !== "dx") continue;
    const got = usableX(dx, src.id, now);
    if (!got) continue;
    const have = view[src.kind] && view[src.kind].parts[src.id];
    if (have && isNum(have.at) && have.at >= got.at) continue;
    if (!view[src.kind]) view[src.kind] = { fetchedAt: got.at, parts: {} };
    view[src.kind].parts[src.id] = { at: got.at, x: got.x, ttlS: PARTS[src.id].refreshS, nightly: true };
    used.push(src.id);
  }
  return { view, used };
}

function decodeCache(rows) {
  const out = {};
  for (const r of arr(rows)) {
    if (!r || !CACHE_KINDS.includes(r.kind)) continue;
    const body = tryParse(r.payload, null);
    if (isObj(body) && isObj(body.parts)) out[r.kind] = { fetchedAt: Number(r.fetched_at), parts: body.parts };
  }
  return out;
}

export function planFetches({ ticker, known, own, cache, fast, held, now, marks = {}, maxCalls = BUDGET.maxCalls }) {
  const need = [];
  const resting = [];
  const skip = (id, why) => ({ id, why });
  const skipped = [];
  const cardX = held.cardX;
  const cardXOk = cardX && cardX.sessionDate && held.expected && sessionsBetween(cardX.sessionDate, held.expected) !== null && sessionsBetween(cardX.sessionDate, held.expected) < 2;
  const cardGap = held.card && held.expected ? sessionsBetween(String(held.card.sessionDate).slice(0, 10), held.expected) : null;
  const strip = held.strip;
  const stripFresh = strip && isNum(strip.values.px) && isNum(strip.values.qa) && strip.values.qa <= 120 && Number.isFinite(strip.readAt) && now - strip.readAt <= 20 * 60 * 1000;
  const darkHeld = held.card && held.card.panels && isObj(held.card.panels.darkpool) && held.card.panels.darkpool.status === "ok" && cardGap !== null && cardGap < 2;
  const reduced = !known;
  for (const src of SOURCES) {
    if (reduced && !["info", "quote", "news"].includes(src.id)) { skipped.push(skip(src.id, "outside-universe")); continue; }
    if (src.id === "quote" && stripFresh) { skipped.push(skip(src.id, "strip-fresh")); continue; }
    if (src.id === "earnings" && cardXOk && isObj(cardX.earnings) && ["ok", "thin"].includes(cardX.earnings.status)) { skipped.push(skip(src.id, "held-card-x")); continue; }
    if (src.id === "levels" && darkHeld) { skipped.push(skip(src.id, "held-card")); continue; }
    if (src.id === "short" && cardXOk && isObj(cardX.short) && isObj(cardX.short.interest) && cardX.short.interest.shares !== undefined) { skipped.push(skip(src.id, "held-card-x")); continue; }
    if (src.id === "insiders" && cardXOk && isObj(cardX.insiders) && cardX.insiders.status && cardX.insiders.status !== "unavailable") { skipped.push(skip(src.id, "held-card-x")); continue; }
    const part = src.fast ? fast[src.id] : cache[src.kind] && cache[src.kind].parts[src.id];
    const ttl = src.fast ? FAST_TTL_S[src.id] : ttlOf(src, part);
    const at = part && isNum(part.at) ? part.at : null;
    if (src.id === "quote") { need.push({ src, state: "missing", ttl }); continue; }
    const rv = EXTRACT_VERSIONS[src.id];
    const outdated = rv !== undefined && part && isObj(part.x) && part.x.ok === true && part.x.rv !== rv;
    if (!outdated && at !== null && now - at < ttl * 1000) continue;
    const state = outdated ? "outdated" : at === null ? "missing" : "stale";
    const markedAt = marks && isNum(marks[src.id]) ? marks[src.id] : null;
    if (markedAt !== null && now - markedAt < MARK_TTL_S * 1000) {
      skipped.push(skip(src.id, "failed-recently"));
      if (state === "missing") resting.push(src.id);
      continue;
    }
    need.push({ src, state, ttl });
  }
  need.sort((a, b) => a.src.prio - b.src.prio);
  const picked = need.slice(0, maxCalls);
  const queued = need.slice(maxCalls).map((n) => n.src.id);
  return { picked, queued, skipped, resting };
}

function reduceBody(src, body, ticker, expected) {
  if (src.id === "earnings") {
    const rows = unwrap(body);
    const list = Array.isArray(rows) ? rows.filter(isObj) : isObj(rows) ? [rows] : null;
    if (list === null) return { ok: false, reason: "unshaped" };
    if (!list.length) return { ok: false, reason: "empty" };
    const hist = earningsHistory(list, { sessionDate: expected });
    if (hist.status === "quiet" && !arr(hist.events).length) return { ok: false, reason: "empty" };
    return { ok: true, hist };
  }
  const fn = REDUCERS[src.id];
  return REDUCE_TICKER.has(src.id) ? fn(body, ticker) : fn(body);
}

function failureOf(error) {
  const code = error && error.code;
  const up = error && error.upstream;
  if (code === "chain_rate_limited" || up === 429) return { ok: false, reason: "limited", transient: true };
  if (code === "chain_unconfigured") return { ok: false, reason: "unconfigured", transient: true };
  if (code === "chain_too_large") return { ok: false, reason: "large", transient: false };
  if (up === 401 || up === 402 || up === 403 || up === 404 || up === 422) return { ok: false, reason: "plan", transient: false };
  return { ok: false, reason: "failed", transient: true };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readFast(id, ticker, now) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return null;
  const hit = await cache.match(new Request("https://flows-dossier.internal/" + id + "/" + ticker, { method: "GET" })).catch(() => null);
  if (!hit) return null;
  const body = await hit.json().catch(() => null);
  return body && isNum(body.at) && isObj(body.x) ? body : null;
}

function writeFast(id, ticker, at, x) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return Promise.resolve();
  const response = new Response(JSON.stringify({ at, x }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + FAST_TTL_S[id] } });
  return cache.put(new Request("https://flows-dossier.internal/" + id + "/" + ticker, { method: "GET" }), response).catch(() => {});
}

async function readMarks(ids, ticker) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const marks = {};
  if (!cache || !ids.length) return marks;
  const hits = await Promise.all(ids.map(async (id) => {
    const hit = await cache.match(new Request(markUrl(id, ticker), { method: "GET" })).catch(() => null);
    const body = hit ? await hit.json().catch(() => null) : null;
    return body && isNum(body.at) ? body.at : null;
  }));
  ids.forEach((id, i) => { if (hits[i] !== null) marks[id] = hits[i]; });
  return marks;
}

function writeMark(id, ticker, at) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return Promise.resolve();
  const response = new Response(JSON.stringify({ at, reason: "failed" }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + MARK_TTL_S } });
  return cache.put(new Request(markUrl(id, ticker), { method: "GET" }), response).catch(() => {});
}

function clearMark(id, ticker) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache || typeof cache.delete !== "function") return Promise.resolve();
  return Promise.resolve().then(() => cache.delete(new Request(markUrl(id, ticker), { method: "GET" }))).catch(() => {});
}

const flights = new Map();

export function assembleDossier(env, ctx, ticker, deps, opts = {}) {
  const key = opts.cacheOnly === true ? ticker + "|cache-only" : ticker;
  const existing = flights.get(key);
  if (existing) return existing;
  const flight = (async () => {
    const now = isNum(opts.now) ? opts.now : Date.now();
    const hot = opts.fresh === true ? null : await readAssembled(ticker, now);
    return hot || runAssembly(env, ctx, ticker, deps, opts);
  })().finally(() => { if (flights.get(key) === flight) flights.delete(key); });
  flights.set(key, flight);
  return flight;
}

async function readAssembled(ticker, now) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return null;
  const hit = await cache.match(new Request("https://flows-dossier.internal/assembled/" + ticker, { method: "GET" })).catch(() => null);
  const body = hit ? await hit.json().catch(() => null) : null;
  if (!body || !isNum(body.at) || now - body.at > ASSEMBLED_TTL_S * 1000 || !isObj(body.dossier) || !isObj(body.neuron)) return null;
  return {
    dossier: body.dossier, neuron: body.neuron, known: body.known, admitted: body.admitted, metas: arr(body.metas), clock: memoizedClock(now),
    prompt: isObj(body.prompt) && typeof body.prompt.text === "string" ? body.prompt : null,
    trace: { trips: 0, vendorCalls: 0, calls: [], pending: [], queued: [], skipped: [], stale: [], wrote: [], limited: [], failed: false, hot: true, assembledAt: body.at },
  };
}

function writeAssembled(ticker, at, result) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return Promise.resolve();
  const { neuron } = result;
  const lean = { status: neuron.status, tier: neuron.tier, code: neuron.code, why: neuron.why || null, note: neuron.note || null, sessionDate: neuron.sessionDate, generatedAt: neuron.generatedAt };
  const response = new Response(JSON.stringify({ at, dossier: result.dossier, neuron: lean, known: result.known, admitted: result.admitted, metas: result.metas, prompt: result.prompt || null }),
    { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + ASSEMBLED_TTL_S } });
  return cache.put(new Request("https://flows-dossier.internal/assembled/" + ticker, { method: "GET" }), response).catch(() => {});
}

async function runAssembly(env, ctx, ticker, deps, opts) {
  const now = isNum(opts.now) ? opts.now : Date.now();
  const budget = { ...BUDGET, ...(opts.budget || {}) };
  const cacheOnly = opts.cacheOnly === true;
  const trace = { trips: 0, vendorCalls: 0, calls: [], pending: [], queued: [], skipped: [], stale: [], wrote: [], limited: [], failed: false, own: opts.own === true, cacheOnly };
  const statements = env.DB ? dossierStatements(env.DB, ticker, deps.macro === true) : [];
  const read = env.DB ? await batchWithClock(env.DB, statements, now) : { results: null, clock: memoizedClock(now) };
  trace.trips = 1;
  const clock = read.clock;
  const expected = expectedNightlySession(now, clock);
  const rows = {};
  if (read.results) STATEMENT_NAMES.forEach((name, i) => { rows[name] = read.results[i]; });
  else trace.failed = true;

  let card = null;
  const cardRow = first(rows.card);
  if (cardRow && cardRow.payload) card = tryParse(cardRow.payload, null);
  const xRow = first(rows.cardX);
  const cardX = xRow ? {
    sessionDate: typeof xRow.session === "string" ? xRow.session.slice(0, 10) : null,
    generatedAt: typeof xRow.generated === "string" ? xRow.generated : null,
    engine: tryParse(xRow.engine, null), short: tryParse(xRow.short, null), insiders: tryParse(xRow.insiders, null), earnings: tryParse(xRow.earnings, null),
    dx: tryParse(xRow.dx, null), vx: tryParse(xRow.vx, null), pm: deps.macro === true ? tryParse(xRow.pm, null) : null,
  } : null;
  if (card) card = mergeEngine(card, cardX);
  const universe = decodeUniverse(first(rows.universe));
  const rosterRow = first(rows.roster);
  const rosterDepth = rosterRow && typeof rosterRow.depth === "string" ? rosterRow.depth : null;
  const known = Boolean(card || universe || rosterDepth);
  const sector = (card && card.sector) || (universe && universe.sector) || null;

  const neuron = neuronView({ ticker, card, universe, roster: rosterDepth, expected });
  const stripRow = first(rows.strips);
  let strip = stripRow ? decodeStrip(stripRow.row, stripRow.read_at, stripRow.session, stripRow.fields) : null;
  const liveBehind = {};
  if (strip && expected && strip.session < expected) { liveBehind.strip = "live:strips describes " + strip.session + ", the last close is " + expected; strip = null; }
  const { market, sectorEtf } = decodeMarket(first(rows.market), ticker, sector);
  const alertsRow = first(rows.alerts);
  let alerts = null;
  if (alertsRow) {
    const list = arr(tryParse(alertsRow.rows, [])).filter((r) => isObj(r) && r.t === ticker);
    if (!expected || alertsRow.session >= expected) alerts = { readAt: Number(alertsRow.read_at), session: alertsRow.session, rows: list, age: Math.max(0, Math.round((now - Number(alertsRow.read_at)) / 1000)) };
  }
  const tapeRow = first(rows.tape);
  let tape = null;
  if (tapeRow && tapeRow.payload) {
    const parsed = tryParse(tapeRow.payload, null);
    if (isObj(parsed) && (!expected || (parsed.session || tapeRow.session) >= expected)) tape = parsed;
  }
  const newsRows = [
    ...newsRowsFrom(first(rows.liveNews) && first(rows.liveNews).rows, ticker),
    ...newsRowsFrom(first(rows.news) && first(rows.news).rows, ticker),
  ];
  const cache = decodeCache(rows.cache && rows.cache.results);
  const nightly = nightlyView(cache, cardX, now);
  trace.nightly = nightly.used;
  const held = {
    expected, card, cardX, universe, regime: decodeRegime(first(rows.regime)), events: decodeEvents(first(rows.events)), macro: deps.macro === true ? decodeMacro(first(rows.macro)) : null,
    strip, market, sectorEtf, alerts, tape, newsRows, neuron, liveBehind,
  };
  const events = held.events;
  if (events && events.row && events.row.t !== ticker) events.row = null;

  const fast = {};
  const extracts = {};
  const fastIds = SOURCES.filter((src) => src.fast && src.id !== "quote").map((src) => src.id);
  const fastHits = await Promise.all(fastIds.map((id) => readFast(id, ticker, now)));
  fastIds.forEach((id, i) => { fast[id] = fastHits[i]; });

  let admitted = known || opts.own === true;
  if (!known && opts.own === true && !cacheOnly && typeof deps.admit === "function") {
    const verdict = await Promise.resolve(deps.admit(ticker)).catch(() => null);
    if (verdict === false) admitted = false;
  }
  const planArgs = { ticker, known, own: opts.own === true, cache: nightly.view, fast, held, now, maxCalls: budget.maxCalls };
  const planning = admitted && !cacheOnly;
  let plan = planning
    ? planFetches(planArgs)
    : { picked: [], queued: [], skipped: SOURCES.map((s) => ({ id: s.id, why: cacheOnly ? "cache-only" : "not-admitted" })), resting: [] };
  const marks = planning ? await readMarks([...plan.picked.map((n) => n.src.id), ...plan.queued].filter((id) => id !== "quote"), ticker) : {};
  if (Object.keys(marks).length) plan = planFetches({ ...planArgs, marks });
  trace.skipped = plan.skipped;
  trace.queued = plan.queued;

  for (const src of SOURCES) {
    const part = src.fast ? fast[src.id] : nightly.view[src.kind] && nightly.view[src.kind].parts[src.id];
    if (part && isObj(part.x)) {
      extracts[src.id] = part.x;
      if (!src.fast && now - part.at >= ttlOf(src, part) * 1000) trace.stale.push(src.id);
    }
  }
  for (const id of plan.queued) if (!extracts[id]) extracts[id] = { pending: true, reason: "budget" };
  for (const id of plan.resting) if (!extracts[id]) extracts[id] = { pending: true, reason: "failed" };

  const results = {};
  const tasks = [];
  const settled = [];
  for (const { src, state } of plan.picked) {
    const run = (async () => {
      if (src.id === "quote") {
        const body = await deps.quote(ticker);
        return quoteExtract(body);
      }
      if (!(await deps.allowed(env))) return { ok: false, reason: "limited", transient: true };
      trace.vendorCalls++;
      trace.calls.push(src.path(ticker));
      try {
        const body = await deps.fetchVendor(src.path(ticker), src.params(ticker), { maxBytes: src.maxBytes });
        return reduceBody(src, body, ticker, expected);
      } catch (error) {
        return failureOf(error);
      }
    })().then((x) => { results[src.id] = { x, at: Date.now() }; return x; }, () => { results[src.id] = { x: { ok: false, reason: "failed", transient: true }, at: Date.now() }; });
    settled.push(run);
    if (state === "missing" || state === "outdated") tasks.push({ src, run });
  }
  const timers = [];
  const guard = (src, run) => Promise.race([run, new Promise((resolve) => { timers.push(setTimeout(resolve, budget.sourceMs)); })]);
  const awaited = tasks.map(({ src, run }) => guard(src, run));
  const overall = new Promise((resolve) => { timers.push(setTimeout(resolve, budget.deadlineMs)); });
  if (awaited.length) await Promise.race([Promise.all(awaited), overall]);
  for (const t of timers) clearTimeout(t);

  for (const { src, state } of plan.picked) {
    const done = results[src.id];
    if (done) {
      if (done.x.ok === true || (done.x.ok === false && done.x.transient !== true)) extracts[src.id] = done.x;
      else if (state === "missing") extracts[src.id] = { pending: done.x.reason === "limited", reason: done.x.reason === "limited" ? "limited" : done.x.reason, ok: false };
    } else if (state === "missing") {
      extracts[src.id] = { pending: true, reason: "timeout" };
      trace.pending.push(src.id);
    }
  }
  trace.limited = Object.keys(extracts).filter((id) => extracts[id] && extracts[id].ok !== true && extracts[id].reason === "limited");
  const persist = Promise.all(settled).then(() => persistParts({ env, ticker, plan, results, cache, trace, now: Date.now(), deps, marks }));
  if (settled.length) {
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(persist.catch(() => {}));
    else await persist.catch(() => {});
  }

  const dossier = buildDossier({
    ticker, now, expectedSession: expected, held, vendor: extracts,
  });
  const metas = freshMetas(held, neuron);
  const result = { dossier, trace, neuron, known, admitted, clock, metas };
  const complete = !trace.failed && dossier.coverage.pending === 0 && trace.pending.length === 0 && !Object.values(extracts).some((x) => x && x.pending);
  if (complete && opts.noHotWrite !== true && !cacheOnly) {
    result.prompt = renderDossierForModel(dossier, { budgetTokens: DEFAULT_BUDGET_TOKENS });
    const write = writeAssembled(ticker, Date.now(), result);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(write); else await write;
  }
  return result;
}

function freshMetas(held, neuron) {
  const metas = [];
  if (held.card && neuron && neuron.generatedAt) metas.push({ readAt: neuron.generatedAt, session: neuron.sessionDate, klass: "nightly", source: "nightly", cadenceS: 0 });
  else if (held.universe && held.universe.generatedAt) metas.push({ readAt: held.universe.generatedAt, session: held.universe.sessionDate, klass: "nightly", source: "nightly", cadenceS: 0 });
  if (held.strip && Number.isFinite(held.strip.readAt)) metas.push({ readAt: held.strip.readAt, session: held.strip.session, klass: "breadth", source: "actions", cadenceS: 900 });
  return metas;
}

async function persistParts({ env, ticker, plan, results, cache, trace, now, marks }) {
  const byKind = new Map();
  const flags = [];
  for (const { src } of plan.picked) {
    const done = results[src.id];
    if (!done) continue;
    const storable = done.x.ok === true || (done.x.ok === false && done.x.transient !== true);
    if (src.id !== "quote" && done.x.ok === false && done.x.transient === true && done.x.reason === "failed") {
      flags.push(writeMark(src.id, ticker, done.at));
      trace.wrote.push("mark:" + src.id);
      continue;
    }
    if (!storable || src.id === "quote") continue;
    if (marks && Object.hasOwn(marks, src.id)) {
      flags.push(clearMark(src.id, ticker));
      trace.wrote.push("unmark:" + src.id);
    }
    if (src.fast) {
      await writeFast(src.id, ticker, done.at, done.x);
      trace.wrote.push("cache:" + src.id);
      continue;
    }
    if (!byKind.has(src.kind)) byKind.set(src.kind, {});
    const { transient, ...x } = done.x;
    byKind.get(src.kind)[src.id] = { at: done.at, x };
  }
  await Promise.all(flags);
  if (!byKind.size || !env.DB) return;

  const statements = [];
  for (const [kind, fresh] of byKind) {
    const parts = { ...((cache[kind] && cache[kind].parts) || {}), ...fresh };
    let payload = JSON.stringify({ v: 1, parts });
    if (payload.length > BUDGET.payloadBytes) {
      const bySize = Object.entries(parts).sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length);
      for (const [id] of bySize) {
        if (payload.length <= BUDGET.payloadBytes) break;
        delete parts[id];
        payload = JSON.stringify({ v: 1, parts });
      }
    }
    if (payload.length > BUDGET.payloadBytes) continue;
    statements.push(env.DB.prepare(DOSSIER_WRITE_SQL).bind(ticker, kind, now, payload));
    trace.wrote.push("d1:" + kind);
  }
  if (statements.length) await env.DB.batch(statements).catch(() => { trace.wrote.push("d1:failed"); });
}

export function dossierFresh(result, now) {
  const rank = { live: 0, fresh: 1, closed: 2, stale: 3, pending: 4 };
  let worst = null;
  for (const meta of arr(result.metas)) {
    const f = freshHeaders(meta, now, result.clock);
    if (!worst || rank[f.headers["X-Fresh-State"]] > rank[worst.headers["X-Fresh-State"]]) worst = f;
  }
  return worst ? worst.headers : null;
}

export { renderDossierForModel, DEFAULT_BUDGET_TOKENS, VENDOR_ROUTES };
