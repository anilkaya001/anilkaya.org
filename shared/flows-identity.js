export const IDENTITY_VERSION = 1;

export const NAME_MAX_CHARS = 64;

export const LOGO_EDGE_PX = 128;

export const LOGO_STORED_MAX_BYTES = 20 * 1024;

export const LOGO_SOURCE_MAX_BYTES = 2 * 1024 * 1024;

export const LOGO_URL_MAX_CHARS = 500;

export const NAMES_BUDGET_BYTES = 96 * 1024;

export const IDENTITY_REFRESH_DAYS = 30;

export const LOGO_RETRY_DAYS = 7;

export const LOGO_KIND = "logo";

export const NAMES_KEY = "names";

export const LOGO_TYPES = Object.freeze(["image/webp", "image/png", "image/jpeg"]);

export const SOURCE_TYPES = Object.freeze(["image/webp", "image/png", "image/jpeg", "image/gif", "image/svg+xml", "image/avif"]);

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;

const DAY_MS = 86400000;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const isInt = (v) => Number.isInteger(v);

export const logoKey = (ticker) => LOGO_KIND + ":" + ticker;

export const epochDay = (ms) => Math.floor(ms / DAY_MS);

const ascii = (bytes, from, text) => {
  if (bytes.length < from + text.length) return false;
  for (let i = 0; i < text.length; i++) if (bytes[from + i] !== text.charCodeAt(i)) return false;
  return true;
};

export function sniffImage(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return null;
  if (bytes[0] === 0x89 && ascii(bytes, 1, "PNG") && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) return "image/webp";
  if (ascii(bytes, 0, "GIF87a") || ascii(bytes, 0, "GIF89a")) return "image/gif";
  if (ascii(bytes, 4, "ftyp")) {
    const size = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
    const end = Math.min(bytes.length, size >= 16 ? size : 16);
    for (let at = 8; at + 4 <= end; at += 4) if (at !== 12 && (ascii(bytes, at, "avif") || ascii(bytes, at, "avis"))) return "image/avif";
    return null;
  }
  let head = "";
  const n = Math.min(bytes.length, 1024);
  for (let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0; i < n; i++) head += String.fromCharCode(bytes[i]);
  const text = head.replace(/^\s+/, "");
  if (/^<svg[\s>]/i.test(text)) return "image/svg+xml";
  if (/^<\?xml[\s\S]*?\?>\s*(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(text)) return "image/svg+xml";
  return null;
}

const UNSEEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

export function cleanName(raw) {
  if (typeof raw !== "string") return null;
  let text = raw.normalize("NFC").replace(UNSEEN, " ").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  if (text.length > NAME_MAX_CHARS) {
    const cut = text.slice(0, NAME_MAX_CHARS + 1);
    const at = cut.lastIndexOf(" ");
    text = (at >= NAME_MAX_CHARS / 2 ? cut.slice(0, at) : text.slice(0, NAME_MAX_CHARS)).replace(/[\s,.&-]+$/, "");
  }
  return text || null;
}

export const KEEP_UPPER = Object.freeze(new Set([
  "ETF", "ETN", "ETFS", "REIT", "ADR", "ADS", "USA", "US", "UK", "EU", "AI", "IT", "LP", "LLC", "PLC", "NV", "SA", "AG", "SE", "AB", "ASA",
  "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII", "SPDR", "QQQ", "VIX", "NYSE", "NASDAQ", "MSCI", "FTSE", "ESG", "USD", "TIPS", "BDC", "IPO",
]));

export const SMALL_WORDS = Object.freeze(new Set(["OF", "AND", "THE", "FOR", "IN", "ON", "AT", "BY", "TO", "DE", "LA", "DEL", "DU", "VAN", "VON", "Y"]));

export const PLAIN_SHORT = Object.freeze(new Set([
  "INC", "CO", "LTD", "CORP", "THE", "AND", "FOR", "NEW", "ONE", "TWO", "AIR", "OIL", "GAS", "BIG", "RED", "SUN", "NET", "CAR", "KEY", "ALL", "SEA",
  "SKY", "TOP", "BOX", "WAY", "DAY", "PAY", "VIA", "PET", "ZOO", "ART", "BAY", "BAR", "CAN", "EAT", "FUN", "HUB", "ICE", "JET", "LAB", "MAP", "OLD",
  "OUR", "OWN", "SIX", "TEN", "TOY", "WEB", "YOU", "GO", "MY", "WE", "BE", "UP", "NO", "SO", "DO",
]));

export const HOUSE_CASING = Object.freeze({
  ISHARES: "iShares", VANECK: "VanEck", PROSHARES: "ProShares", WISDOMTREE: "WisdomTree", POWERSHARES: "PowerShares", GRANITESHARES: "GraniteShares",
  ETRACS: "ETRACS", IPATH: "iPath", MICROSECTORS: "MicroSectors", YIELDMAX: "YieldMax", NEOS: "NEOS", JPMORGAN: "JPMorgan",
});

const capWord = (w) => {
  if (!w) return w;
  if (/^MC[A-Z]{3,}$/.test(w)) return "Mc" + w[2] + w.slice(3).toLowerCase();
  return w[0] + w.slice(1).toLowerCase();
};

function titleToken(token, first) {
  const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(token);
  const lead = m[1], core = m[2], tail = m[3];
  if (!core) return token;
  const bare = core.replace(/'S$/, "");
  const poss = core.length > bare.length ? "'s" : "";
  if (Object.hasOwn(HOUSE_CASING, bare)) return lead + HOUSE_CASING[bare] + poss + tail;
  if (/[\d&.]/.test(bare) || KEEP_UPPER.has(bare)) return lead + bare + poss + tail;
  if (SMALL_WORDS.has(bare) && !first) return lead + bare.toLowerCase() + poss + tail;
  if (bare.length <= 3 && !PLAIN_SHORT.has(bare) && !SMALL_WORDS.has(bare) && !bare.includes("-")) return lead + bare + poss + tail;
  return lead + bare.split("-").map(capWord).join("-") + poss + tail;
}

export function titleName(raw) {
  const name = cleanName(raw);
  if (name === null) return null;
  if (/\p{Ll}/u.test(name)) return name;
  return name.split(" ").map((token, i) => titleToken(token, i === 0)).join(" ");
}

export function displayName({ profile = null, info = null } = {}) {
  const fromProfile = cleanName(profile);
  if (fromProfile !== null && /\p{Ll}/u.test(fromProfile)) return { name: fromProfile, src: "profile" };
  const fromInfo = titleName(info);
  if (fromProfile !== null) return { name: titleName(fromProfile), src: "profile" };
  if (fromInfo !== null) return { name: fromInfo, src: "info" };
  return { name: null, src: null };
}

const OWN = Object.freeze({
  AAOI: ["Applied Optoelectronics, Inc."], ACMR: ["ACM Research, Inc."], AGIO: ["Agios Pharmaceuticals, Inc."], AME: ["AMETEK, Inc."], AOS: ["A. O. Smith Corporation"], APP: ["AppLovin Corporation"],
  ASTS: ["AST SpaceMobile, Inc."], ATEN: ["A10 Networks, Inc."], BCO: ["The Brink's Company"], BL: ["BlackLine, Inc."], BMRN: ["BioMarin Pharmaceutical Inc."], BX: ["Blackstone Inc."],
  CASY: ["Casey's General Stores, Inc."], CRSP: ["CRISPR Therapeutics AG"], CRWD: ["CrowdStrike Holdings, Inc."], DLO: ["dLocal Limited"], DOC: ["Healthpeak Properties, Inc."],
  FLG: ["Flagstar Bank, N.A."], FROG: ["JFrog Ltd."], FWONK: ["Liberty Media Corporation, Formula One Group", "Formula One Group"], GFL: ["GFL Environmental Inc."], GFS: ["GlobalFoundries Inc."],
  GTLB: ["GitLab Inc."], HIMS: ["Hims & Hers Health, Inc."], IONQ: ["IonQ, Inc."], LLYVK: ["Liberty Live Holdings, Inc."], LYFT: ["Lyft, Inc."], MNDY: ["monday.com Ltd."], MPLX: ["MPLX LP"],
  MRVL: ["Marvell Technology, Inc."], NEE: ["NextEra Energy, Inc."], NEM: ["Newmont Corporation"], NEXT: ["NextDecade Corporation"], OLLI: ["Ollie's Bargain Outlet Holdings, Inc."],
  PATH: ["UiPath Inc."], PFSI: ["PennyMac Financial Services, Inc."], PSKY: ["Paramount Skydance Corporation"], RKLB: ["Rocket Lab Corporation"], SGHC: ["Super Group (SGHC) Limited", "Super Group"],
  SILJ: ["Amplify Junior Silver Miners ETF"], SITM: ["SiTime Corporation"], STRC: ["Strategy Series A Perpetual Stretch Preferred", "Strategy Stretch Preferred"], WIX: ["Wix.com Ltd."],
  SPCX: ["Space Exploration Technologies Corp.", "SpaceX"], WULF: ["TeraWulf Inc."], XP: ["XP Inc."],
});

const SECURITY = "(?:(?:common|ordinary|(?:american\\s+)?depositary|subordinate voting)\\s+(?:stocks?|shares?|units?)|common|adrs?|ads)";
const SHARES = new RegExp("[,\\s]+" + SECURITY + "$", "i");
const CLASS = /[,\s]+(?:class|series)\s+[a-z]$/i;
const LEGAL = /[,\s]+(?:&\s*|and\s+)?(?:incorporated|inc|corporation|corp|company|co|limited|ltd|llc|plc|pbc|oyj|asa|s\.?a|n\.?[va]|a\.?g|l\.?p)\.?$/i;
const HOLDING = /[,\s]+holdings?$/i;

export function companyName(raw, { keepClass = false } = {}) {
  const name = cleanName(raw);
  if (name === null) return null;
  const issue = name.replace(SHARES, "");
  const bare = (keepClass ? issue : issue.replace(CLASS, "")).replace(/[\s,]+$/, "");
  return /[\p{L}\p{N}]/u.test(bare) ? bare : name;
}

export function shortName(raw) {
  const full = companyName(raw);
  if (full === null) return null;
  let name = full;
  for (let i = 0; i < 3; i++) {
    const next = name.replace(LEGAL, "");
    if (next === name || !/[\p{L}\p{N}]/u.test(next)) break;
    name = next;
  }
  const held = name.replace(HOLDING, "");
  if (held !== name && (/\s/.test(held) || held.length >= 5)) name = held;
  name = name.replace(/[\s,&]+$/, "");
  const bare = name.replace(/^the\s+/i, "");
  return bare.length >= 3 ? bare : name;
}

export function namesOf(tickers, raws) {
  const own = tickers.map((t) => (Object.hasOwn(OWN, t) ? OWN[t] : null));
  const full = raws.map((raw, i) => (own[i] ? own[i][0] : companyName(raw)));
  const seen = new Map();
  for (const n of full) seen.set(n, (seen.get(n) || 0) + 1);
  return {
    nm: full.map((n, i) => (n !== null && seen.get(n) > 1 ? companyName(raws[i], { keepClass: true }) : n)),
    sn: full.map((n, i) => (own[i] && own[i][1]) || shortName(n)),
  };
}

export function namesServed(text) {
  let body = null;
  try { body = JSON.parse(text); } catch { return text; }
  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.t) || !Array.isArray(body.nm) || body.t.length !== body.nm.length) return text;
  return JSON.stringify({ ...body, ...namesOf(body.t, body.nm) });
}

export function logoUrlOk(raw) {
  if (typeof raw !== "string" || raw.length > LOGO_URL_MAX_CHARS) return null;
  let url;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".test")) return null;
  if (/^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) return null;
  return url.href;
}

export function logoVersion(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % 2147483646) + 1;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function toBase64(bytes) {
  let out = "";
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0;
    out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < n ? B64[((b & 15) << 2) | (c >> 6)] : "=") + (i + 2 < n ? B64[c & 63] : "=");
  }
  return out;
}

const B64_AT = (() => {
  const at = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64.length; i++) at[B64.charCodeAt(i)] = i;
  return at;
})();

export function fromBase64(text) {
  if (typeof text !== "string" || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  const pad = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const a = B64_AT[text.charCodeAt(i)], b = B64_AT[text.charCodeAt(i + 1)];
    const c = text[i + 2] === "=" ? 0 : B64_AT[text.charCodeAt(i + 2)], d = text[i + 3] === "=" ? 0 : B64_AT[text.charCodeAt(i + 3)];
    const v = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (v >> 16) & 255;
    if (o < out.length) out[o++] = (v >> 8) & 255;
    if (o < out.length) out[o++] = v & 255;
  }
  return out;
}

export function logoRow({ ticker, at, session, type, w = null, h = null, bytes, fixture = false }) {
  if (typeof ticker !== "string" || !TICKER.test(ticker)) return { ok: false, why: "ticker" };
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return { ok: false, why: "empty" };
  if (bytes.length > LOGO_STORED_MAX_BYTES) return { ok: false, why: "large" };
  if (!LOGO_TYPES.includes(type) || sniffImage(bytes) !== type) return { ok: false, why: "type" };
  const edge = (v) => (isInt(v) && v > 0 && v <= 4096 ? v : null);
  if (typeof session !== "string" || !DAY.test(session)) return { ok: false, why: "session" };
  const row = {
    v: IDENTITY_VERSION, ticker, sessionDate: session, generatedAt: new Date(at).toISOString(), type, w: edge(w), h: edge(h),
    n: bytes.length, ver: logoVersion(bytes), b64: toBase64(bytes),
  };
  if (fixture) row.fixture = true;
  return { ok: true, row };
}

export function logoOf(row, ticker) {
  if (!isObj(row) || row.v !== IDENTITY_VERSION || row.ticker !== ticker || !LOGO_TYPES.includes(row.type)) return null;
  if (typeof row.b64 !== "string" || row.b64.length > Math.ceil(LOGO_STORED_MAX_BYTES / 3) * 4) return null;
  const bytes = fromBase64(row.b64);
  if (bytes === null || bytes.length === 0 || bytes.length !== row.n || sniffImage(bytes) !== row.type) return null;
  if (!isInt(row.ver) || row.ver !== logoVersion(bytes)) return null;
  return { bytes, type: row.type, ver: row.ver };
}

export function namesIndex(payload) {
  const out = new Map();
  if (!isObj(payload) || payload.v !== IDENTITY_VERSION || !Array.isArray(payload.t)) return out;
  const { t, nm, lg, d } = payload;
  if (!Array.isArray(nm) || !Array.isArray(lg) || !Array.isArray(d) || nm.length !== t.length || lg.length !== t.length || d.length !== t.length) return out;
  const fr = Array.isArray(payload.fr) && payload.fr.length === t.length ? payload.fr : null;
  for (let i = 0; i < t.length; i++) {
    if (typeof t[i] !== "string" || !TICKER.test(t[i])) continue;
    const lgi = isInt(lg[i]) && lg[i] > 0 ? lg[i] : 0;
    out.set(t[i], {
      nm: typeof nm[i] === "string" && nm[i] ? nm[i] : null,
      lg: lgi,
      d: isInt(d[i]) && d[i] > 0 ? d[i] : 0,
      fr: lgi > 0 && fr !== null && fr[i] === 1 ? 1 : 0,
    });
  }
  return out;
}

export function tickersOf(...lists) {
  const seen = new Set();
  for (const list of lists) for (const t of Array.isArray(list) ? list : []) if (typeof t === "string" && TICKER.test(t)) seen.add(t);
  return [...seen].sort();
}

export function dueNames({ names, index, today, refreshDays = IDENTITY_REFRESH_DAYS, retryDays = LOGO_RETRY_DAYS, cap = Infinity }) {
  const fresh = [], retry = [], old = [];
  for (const t of names) {
    const e = index.get(t);
    if (!e || e.d === 0) fresh.push([t, 0]);
    else if (e.lg === 0 && today - e.d >= retryDays) retry.push([t, e.d]);
    else if (today - e.d >= refreshDays) old.push([t, e.d]);
  }
  const byAge = (a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1);
  const order = [...fresh.sort(byAge), ...retry.sort(byAge), ...old.sort(byAge)].map((e) => e[0]);
  return { due: order.slice(0, Math.max(0, cap)), waiting: Math.max(0, order.length - Math.max(0, cap)), never: fresh.length };
}

export function buildNames({ at, session, names, prior = new Map(), updates = new Map(), fixture = false, budgetBytes = NAMES_BUDGET_BYTES }) {
  if (typeof session !== "string" || !DAY.test(session)) return { ok: false, why: "session", bytes: 0 };
  const list = tickersOf(names);
  const nm = [], lg = [], d = [], fr = [];
  let named = 0, logos = 0, framed = 0;
  for (const t of list) {
    const e = updates.get(t) || prior.get(t) || null;
    const name = e && typeof e.nm === "string" && e.nm ? e.nm : null;
    const ver = e && isInt(e.lg) && e.lg > 0 ? e.lg : 0;
    nm.push(name);
    lg.push(ver);
    d.push(e && isInt(e.d) && e.d > 0 ? e.d : 0);
    fr.push(ver && e.fr === 1 ? 1 : 0);
    if (name !== null) named++;
    if (ver) logos++;
    if (ver && e.fr === 1) framed++;
  }
  const payload = {
    v: IDENTITY_VERSION, status: "ok", generatedAt: new Date(at).toISOString(), sessionDate: session, n: list.length, t: list, nm, lg, d, fr,
    counts: { named, logos, framed, unnamed: list.length - named, unread: d.filter((x) => x === 0).length },
  };
  if (fixture) payload.fixture = true;
  const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (bytes > budgetBytes) return { ok: false, why: "budget", bytes };
  return { ok: true, payload, bytes };
}

export function monogram(ticker) {
  const letters = String(ticker || "").replace(/[^A-Z0-9]/g, "");
  return letters.slice(0, 2) || "?";
}

export function tintOf(ticker) {
  let h = 0x811c9dc5;
  const text = String(ticker || "");
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 12;
}
