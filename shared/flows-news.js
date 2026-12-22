import { rowsOf as unwrapVendorRows } from "./flows-rows.js";
import { VENDOR_BASE_DEFAULT } from "./flows-vendor-core.js";
import { headlineOf } from "./flows-headline.js";

const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

export const newsSourceKey = (source) => (typeof source === "string" ? source.toLowerCase().replace(/[^a-z0-9]+/g, "") : "");

export const NEWS_OWN_SOURCE = "The feed";

const OWN_KEY = newsSourceKey(new URL(VENDOR_BASE_DEFAULT).hostname.split(".").slice(-2)[0]);

export function newsSource(value) {
  const source = text(value);
  return source !== null && newsSourceKey(source).includes(OWN_KEY) ? NEWS_OWN_SOURCE : source;
}

const uniq = (list, f) =>
  (Array.isArray(list) ? [...new Set(list.filter((t) => typeof t === "string" && t.trim()).map(f))] : []);

export function newsFields(row) {
  if (!row || typeof row !== "object") return null;
  const said = headlineOf(row.headline);
  const headline = said.text;
  if (headline === null) return null;
  const createdAt = text(row.created_at);
  const parsed = createdAt === null ? NaN : Date.parse(createdAt);
  const createdAtMs = Number.isFinite(parsed) ? parsed : null;
  return {
    headline,
    source: newsFromWire(row) ? newsSource(row.source) : said.outlet || newsSource(row.source),
    createdAt, createdAtMs,
    major: row.is_major === null || row.is_major === undefined ? null : Boolean(row.is_major),
    sentiment: text(row.sentiment),
    tickers: uniq(row.tickers, (t) => t.trim().toUpperCase()),
    tags: uniq(row.tags, (t) => t.trim()),
  };
}

export function newsRow(row, at) {
  const fields = newsFields(row);
  if (fields === null) return null;
  return {
    id: `${fields.createdAtMs === null ? "u" : fields.createdAtMs}|${fields.headline.slice(0, 80)}`,
    ts: fields.createdAtMs === null ? at : fields.createdAtMs,
    ...fields,
  };
}

export const NEWS_ROWS = 60;
export const NEWS_VENDOR_LIMIT = 100;

export const newsKey = (row) => (row.createdAtMs === null ? "u" : row.createdAtMs) + "|" + row.headline.slice(0, 80);

export const NEWS_RELEASE_WIRES = Object.freeze([
  "prnewswire", "businesswire", "globenewswire", "accesswire", "accessnewswire", "newsfile", "newsfilecorp", "einpresswire", "prweb", "cision",
]);

export const NEWS_NOTICE_RE = /\b(class action|shareholder alert|investor alert|lead plaintiff|securities fraud|securities litigation|investigation notice|law firm|law offices?|llp|on behalf of (investors|shareholders)|(reminds|encourages|urges|notifies|alerts) (investors|shareholders))\b/i;

export const NEWS_TIERS = Object.freeze([
  "newsroom, major or naming a screened name",
  "newsroom",
  "release wire, major or naming a screened name",
  "release wire",
  "law-firm notice on a release wire",
]);

export const NEWS_SOURCES_KEPT = 12;

export function newsFromWire(row) {
  return Boolean(row && typeof row === "object") && NEWS_RELEASE_WIRES.includes(newsSourceKey(row.source));
}

export function newsAbout(row, names = null) {
  if (!row || typeof row !== "object") return false;
  if (row.major === true) return true;
  return Boolean(names && typeof names.has === "function" && Array.isArray(row.tickers) && row.tickers.some((t) => names.has(t)));
}

export function newsTier(row, names = null) {
  if (!row || typeof row !== "object") return NEWS_TIERS.length - 1;
  const about = newsAbout(row, names);
  if (!newsFromWire(row)) return about ? 0 : 1;
  if (typeof row.headline === "string" && NEWS_NOTICE_RE.test(row.headline)) return 4;
  return about ? 2 : 3;
}

export const NEWS_MAJOR_PARAMS = Object.freeze({ major_only: "true" });

export async function readNewsPair(read) {
  const raw = await read({});
  let majorRaw = null, majorWhy = null;
  try {
    majorRaw = await read(NEWS_MAJOR_PARAMS);
  } catch (error) {
    majorWhy = String(error && error.message ? error.message : error);
  }
  return { raw, majorRaw, majorWhy };
}

const newestFirst = (a, b) => {
  if (a.createdAtMs === null && b.createdAtMs === null) return 0;
  if (a.createdAtMs === null) return 1;
  if (b.createdAtMs === null) return -1;
  return b.createdAtMs - a.createdAtMs;
};

export const NEWS_REST_CHARS = 320;

export const newsRest = (shaped, rows) => {
  const held = new Set(rows);
  return shaped.filter((r) => !held.has(r) && r.createdAtMs !== null).map((r) => [r.createdAtMs, r.headline.slice(0, NEWS_REST_CHARS)]);
};

export function shapeNews(raw, { cap = NEWS_ROWS, requested = NEWS_VENDOR_LIMIT, majorRaw = undefined, names = null, rest = false } = {}) {
  const wire = unwrapVendorRows(raw);
  const ranked = majorRaw !== undefined || names !== null;
  const majorWire = majorRaw === undefined || majorRaw === null ? [] : unwrapVendorRows(majorRaw);
  const arrived = wire.length + majorWire.length;

  let unusable = 0, undatedSeen = 0, duplicates = 0;
  const shaped = [];
  const seen = new Set();
  for (const row of ranked ? wire.concat(majorWire) : wire) {
    const fields = newsFields(row);
    if (fields === null) { unusable++; continue; }
    if (ranked) {
      const key = newsKey(fields);
      if (seen.has(key)) { duplicates++; continue; }
      seen.add(key);
    }
    if (fields.createdAtMs === null) undatedSeen++;
    shaped.push(fields);
  }

  shaped.sort(newestFirst);

  let rows = shaped.slice(0, cap);
  let tiers = null, sources = null;
  if (ranked) {
    const tierOf = new Map(shaped.map((r) => [r, newsTier(r, names)]));
    rows = shaped.slice().sort((a, b) => tierOf.get(a) - tierOf.get(b)).slice(0, cap).sort(newestFirst);
    tiers = NEWS_TIERS.map((_, t) => rows.filter((r) => tierOf.get(r) === t).length);
    const tally = new Map();
    for (const r of shaped) tally.set(r.source, (tally.get(r.source) || 0) + 1);
    sources = [...tally].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, NEWS_SOURCES_KEPT);
  }
  const dated = rows.map((r) => r.createdAtMs).filter((ms) => ms !== null);

  return {
    rows,

    requested, returned: wire.length, kept: rows.length,
    cap, capped: shaped.length > cap, shed: Math.max(0, shaped.length - cap),
    atVendorLimit: wire.length >= requested,
    unusable,

    undatedKept: rows.filter((r) => r.createdAtMs === null).length,
    undatedSeen,

    newest: dated.length ? new Date(Math.max(...dated)).toISOString() : null,
    oldest: dated.length ? new Date(Math.min(...dated)).toISOString() : null,
    ordered: true, orderedBy: "createdAt", orderedDesc: true,

    ...(ranked ? { keep: "tier-first", tiers, duplicates, sources } : {}),
    ...(rest ? { rest: newsRest(shaped, rows) } : {}),
    ...(majorRaw !== undefined ? { majorRead: { returned: majorRaw === null ? null : majorWire.length } } : {}),

    status: rows.length ? "ok" : (arrived ? "unreadable" : "quiet"),
    reason: rows.length
      ? null
      : (arrived
        ? `the headlines feed returned ${arrived} row(s) and none carried a headline`
        : "the headlines feed was read and returned no rows"),
  };
}
