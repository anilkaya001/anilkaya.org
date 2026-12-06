const rowsOf = (raw) => (Array.isArray(raw) ? raw : raw && Array.isArray(raw.data) ? raw.data : []);

export const WIRE_NAMES = ["prnewswire", "businesswire", "globenewswire", "accesswire", "accessnewswire", "newsfile", "newsfilecorp", "einpresswire", "prweb", "cision"];

export const NOTICE_PHRASES = [
  "class action", "shareholder alert", "investor alert", "lead plaintiff", "securities fraud", "securities litigation", "investigation notice",
  "law firm", "law office", "law offices", "llp", "on behalf of investors", "on behalf of shareholders",
  "reminds investors", "reminds shareholders", "encourages investors", "encourages shareholders", "urges investors", "urges shareholders",
  "notifies investors", "notifies shareholders", "alerts investors", "alerts shareholders",
];

const squash = (text) => String(text).toLowerCase().split("").filter((c) => (c >= "a" && c <= "z") || (c >= "0" && c <= "9")).join("");

const wordy = (c) => (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_";

export function hasNotice(headline) {
  const text = String(headline).toLowerCase();
  for (const phrase of NOTICE_PHRASES) {
    for (let at = text.indexOf(phrase); at !== -1; at = text.indexOf(phrase, at + 1)) {
      const before = at === 0 ? "" : text[at - 1], after = at + phrase.length >= text.length ? "" : text[at + phrase.length];
      if (!(before && wordy(before)) && !(after && wordy(after))) return true;
    }
  }
  return false;
}

export const isWire = (source) => typeof source === "string" && WIRE_NAMES.indexOf(squash(source)) !== -1;

export function oracleTier({ source, headline, major, tickers }, names) {
  const about = major === true || Boolean(names && (tickers || []).some((t) => names.has(t)));
  const group = !isWire(source) ? 0 : hasNotice(headline) ? 2 : 1;
  return [[0, 1], [2, 3], [4, 4]][group][about ? 0 : 1];
}

export function oracleNews(generalRaw, majorRaw, names, cap) {
  const general = rowsOf(generalRaw);
  const major = majorRaw === null || majorRaw === undefined ? [] : rowsOf(majorRaw);
  const unique = [];
  const byKey = new Map();
  let unusable = 0, duplicates = 0, seq = 0;
  for (const raw of [...general, ...major]) {
    const headline = raw && typeof raw === "object" && typeof raw.headline === "string" ? raw.headline.trim() : "";
    if (!headline) { unusable += 1; continue; }
    const stamp = typeof raw.created_at === "string" && raw.created_at.trim() ? Date.parse(raw.created_at.trim()) : NaN;
    const at = Number.isFinite(stamp) ? stamp : null;
    const key = JSON.stringify([at, headline.slice(0, 80)]);
    if (byKey.has(key)) { duplicates += 1; continue; }
    const tickers = Array.isArray(raw.tickers)
      ? raw.tickers.filter((t) => typeof t === "string" && t.trim()).map((t) => t.trim().toUpperCase()) : [];
    const flagged = raw.is_major !== null && raw.is_major !== undefined && Boolean(raw.is_major);
    const source = typeof raw.source === "string" && raw.source.trim() ? raw.source.trim() : null;
    const entry = { headline, at, source, tier: oracleTier({ source, headline, major: flagged, tickers }, names), seq: seq++ };
    byKey.set(key, entry);
    unique.push(entry);
  }
  const byTime = (a, b) => {
    if (a.at === null || b.at === null) return a.at === b.at ? 0 : a.at === null ? 1 : -1;
    return b.at - a.at;
  };
  const worth = unique.slice().sort((a, b) => a.tier - b.tier || byTime(a, b) || a.seq - b.seq);
  const kept = worth.slice(0, cap).sort((a, b) => byTime(a, b) || a.tier - b.tier || a.seq - b.seq);
  const tally = new Map();
  for (const e of unique) tally.set(e.source, (tally.get(e.source) || 0) + 1);
  return {
    headlines: kept.map((e) => e.headline),
    kept: kept.length,
    shed: Math.max(0, unique.length - cap),
    tiers: [0, 1, 2, 3, 4].map((t) => kept.filter((e) => e.tier === t).length),
    sources: [...tally].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, 12),
    undatedSeen: unique.filter((e) => e.at === null).length,
    undatedKept: kept.filter((e) => e.at === null).length,
    unusable, duplicates,
    returned: general.length,
    majorReturned: majorRaw === null || majorRaw === undefined ? null : major.length,
  };
}

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const T0 = Date.UTC(2026, 10, 30, 21, 0, 0);

export const SOURCE_POOL = ["Synthetic Desk", "Synthetic Journal", "PR NewsWire", "Business Wire", "GlobeNewswire", "ACCESS Newswire", null, "Synthetic Wire Review"];

export function randomWire(rnd, { n, pool, sharedWith = null, majorOnly = false, offset = 0 } = {}) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const roll = rnd();
    if (sharedWith && sharedWith.length && roll < 0.25) {
      const twin = sharedWith[Math.floor(rnd() * sharedWith.length)];
      if (twin && typeof twin === "object") { rows.push({ ...twin, sentiment: "second read" }); continue; }
    }
    if (roll > 0.97) { rows.push(null); continue; }
    if (roll > 0.94) { rows.push({ created_at: new Date(T0 - i * 60000).toISOString(), headline: "   " }); continue; }
    const minute = offset + Math.floor(rnd() * 400);
    const dated = rnd() > 0.06;
    const named = rnd() < 0.3;
    const notice = rnd() < 0.12;
    rows.push({
      created_at: dated ? new Date(T0 - minute * 60000).toISOString() : rnd() < 0.5 ? null : "not a timestamp",
      headline: (notice ? "INVESTOR ALERT: a class action reminder " : "Headline ") + offset + "-" + i + "-" + Math.floor(rnd() * 1e6),
      source: SOURCE_POOL[Math.floor(rnd() * SOURCE_POOL.length)],
      sentiment: null,
      is_major: majorOnly ? true : rnd() < 0.12 ? true : rnd() < 0.1 ? null : false,
      tags: [],
      tickers: named ? [pool[Math.floor(rnd() * pool.length)], rnd() < 0.3 ? " " + pool[Math.floor(rnd() * pool.length)].toLowerCase() + " " : null].filter(Boolean) : [],
    });
  }
  return rows;
}
