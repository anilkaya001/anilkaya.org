import { CODE_GROUPS, addressOf } from "./flows-codes.js";

export const BAR = Object.freeze({
  NAMES: 7, CODES: 6, WITH: 6, FILL: 11, RECENT: 6, RECENT_KEEP: 12, TOKENS: 6, WEAK: 50, QUESTION_OVER: 20, MASS_FUND: 10.5, MASS_INDEX: 13.2, MASS_NONE: 6, TEXT: 400,
});

export const INDEX_FUNDS = Object.freeze(["SPY", "QQQ", "IWM", "DIA"]);

export const ALIASES = Object.freeze({
  google: "GOOGL", facebook: "META", instagram: "META", youtube: "GOOGL", square: "XYZ", "s and p": "SPY", "s and p 500": "SPY", "sp500": "SPY", "s p 500": "SPY",
  nasdaq: "QQQ", "nasdaq 100": "QQQ", "russell": "IWM", "russell 2000": "IWM", "dow": "DIA", "dow jones": "DIA", berkshire: "BRKB", "gold miners": "GDX", "junior gold miners": "GDXJ", "silver miners": "SIL", "copper miners": "COPX",
  "bitcoin miners": "MARA", bitcoin: "IBIT", ether: "ETHA", ethereum: "ETHA", oil: "USO", "natural gas": "UNG", "long bonds": "TLT", treasuries: "TLT", "emerging markets": "EEM", gold: "GLD", silver: "SLV",
});

const FILLER = new Set("a an the of for in on at to me my it its it's is show open go goto see find give take please with and by".split(" "));
const ASKING = new Set(("what whats what's who whos who's where wheres when why how which is are am was were do does did has have can compare versus vs chance probability tell explain describe rank list most least " +
  "highest lowest cheapest richest biggest largest any anything should will would could").split(" "));

export const TICKER_SHAPE = /^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z]{1,2})?$/;

export const fold = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").toLowerCase()
  .replace(/['\u2019\u02bc`]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9.$]+/g, " ").trim();

const squash = (s) => fold(String(s ?? "").replace(/&/g, "")).replace(/[^a-z0-9]+/g, "");
const bareTicker = (token) => String(token || "").replace(/^\$/, "").replace(/[?,;:!]+$/, "").toUpperCase();
const listed = (index, token) => {
  const up = bareTicker(token);
  if (index.at.has(up)) return up;
  const plain = up.replace(/[.\-/]/g, "");
  return plain !== up && index.at.has(plain) ? plain : null;
};

export function indexNames(list, size = null) {
  const t = Array.isArray(list && list.t) ? list.t : [], nm = Array.isArray(list && list.nm) ? list.nm : [];
  const n = t.length, at = new Map(), words = new Array(n), flat = new Array(n), mass = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const ticker = String(t[i]);
    at.set(ticker, i);
    words[i] = fold(nm[i]).split(" ").filter(Boolean);
    flat[i] = squash(nm[i]);
    const cap = size ? (size instanceof Map ? size.get(ticker) : size[ticker]) : null;
    mass[i] = typeof cap === "number" && cap > 0 ? Math.log10(cap) : INDEX_FUNDS.includes(ticker) ? BAR.MASS_INDEX - INDEX_FUNDS.indexOf(ticker) / 100 : size ? BAR.MASS_FUND : BAR.MASS_NONE;
  }
  return { n, t, nm, at, words, flat, mass };
}

const oneEdit = (a, b) => {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
};

const begins = (word, token) => (token.length === 1 ? word === token : word.startsWith(token));
const inOrder = (tokens, list) => {
  let k = 0;
  for (const w of list) if (k < tokens.length && begins(w, tokens[k])) k++;
  return k === tokens.length;
};
const allPrefix = (tokens, list) => tokens.every((x) => list.some((w) => begins(w, x)));

function nameTier(index, i, raw, folded, flat) {
  const t = index.t[i];
  if (raw.length === 1) {
    const up = bareTicker(raw[0]);
    if (up === t) return 0;
    if (up && t.startsWith(up)) return 20;
  }
  if (!folded.length) return null;
  const w = index.words[i];
  if (w.length) {
    if (folded[0] && w[0].startsWith(folded[0]) && inOrder(folded, w)) return 28;
    if (flat.length >= 3 && index.flat[i].startsWith(flat)) return 30;
    if (folded.join("").length >= 2 && inOrder(folded, w)) return 36;
    if (folded.join("").length >= 3 && allPrefix(folded, w)) return 40;
    if (flat.length >= 4 && index.flat[i].includes(flat)) return 46;
  }
  return null;
}

export function matchNames(index, said, limit = BAR.NAMES, recent = null) {
  const one = said.length === 1 ? listed(index, said[0]) : null, raw = one ? [one] : said;
  const folded = said.map(fold).join(" ").split(" ").filter(Boolean), flat = squash(said.join(""));
  const hits = [];
  for (let i = 0; i < index.n; i++) {
    const tier = nameTier(index, i, raw, folded, flat);
    if (tier !== null) hits.push([tier - (recent && tier >= 20 && recent.has(index.t[i]) ? 1.5 : 0), i]);
  }
  if (!hits.length && flat.length >= 5 && folded.length === 1) {
    for (let i = 0; i < index.n; i++) if (index.words[i].length && index.words[i][0].length >= 5 && oneEdit(flat, index.words[i][0])) hits.push([48, i]);
  }
  const alias = Object.hasOwn(ALIASES, folded.join(" ")) ? ALIASES[folded.join(" ")] : null;
  if (alias && index.at.has(alias) && !hits.some(([score, i]) => score < 1 || index.t[i] === alias && score < 21)) hits.push([19, index.at.get(alias)]);
  hits.sort((a, b) => a[0] - b[0] || index.mass[b[1]] - index.mass[a[1]] || (index.t[a[1]] < index.t[b[1]] ? -1 : 1));
  return hits.slice(0, limit).map(([score, i]) => ({ score, t: index.t[i], nm: index.nm[i] ?? null }));
}

const spoken = (s) => fold(s).split(" ").filter((x) => x && !FILLER.has(x));
const textOf = (c) => ({ plain: spoken(c.title), named: spoken(c.namedTitle || c.title), extra: spoken(c.words) });
const TEXT = new WeakMap();
const wordsOf = (c) => { let w = TEXT.get(c); if (!w) TEXT.set(c, w = textOf(c)); return w; };

export function codeTier(c, raw, named = false) {
  const said = raw.map((x) => fold(x)).join(" ").split(" ").filter(Boolean);
  if (raw.length === 1) {
    const up = bareTicker(raw[0]);
    if (up === c.code) return 0;
    if (up && c.code.startsWith(up)) return up.length >= 3 ? 17 : up.length === 2 ? 21 : 41;
  }
  const kept = said.filter((x) => !FILLER.has(x));
  if (!kept.length || kept.join("").length < 2) return null;
  const w = wordsOf(c), title = named ? w.named : w.plain, long = kept.some((x) => x.length >= 3), phrase = said.join(" ");
  if (said.length > 1 && (phrase + " " + fold(named ? c.namedTitle || c.title : c.title) + " " + c.words).includes(" " + phrase)) return 18;
  if (allPrefix(kept, title)) return (long ? 26 : 38) + (title[0].startsWith(kept[0]) ? 0 : 1);
  if (allPrefix(kept, title.concat(w.extra))) return long ? 37 : 43;
  return null;
}

export function matchCodes(codes, raw, named = null) {
  const hits = [];
  codes.forEach((c, i) => {
    if (named === true && c.named === null) return;
    const tier = codeTier(c, raw, named === true || c.href === null);
    if (tier !== null) hits.push([tier, i]);
  });
  return hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([score, i]) => ({ score, code: codes[i] }));
}

const nameHref = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);
export const keyOf = (t, code) => (code ? (t || "") + "." + code : t);
const nameRow = (t, nm, score, extra) => ({ kind: "name", key: t, t, nm: nm ?? null, score, href: nameHref(t), ...extra });
const codeRow = (c, t, nm, score, extra) => {
  const href = addressOf(c, t);
  return { kind: "code", key: keyOf(t, c.code), code: c.code, title: t ? c.namedTitle : c.title, says: c.says, glyph: c.glyph, t: t || null, nm: nm ?? null, score, href, needs: href === null, ...extra };
};

const STARTERS = Object.freeze({
  any: ["What is unusual today", "What moved beyond its typical day", "Who reports this week"],
  market: ["Which way did the money lean today", "Most expensive volatility in technology", "What is unusual today"],
  events: ["Who reports this week", "What macro releases are ahead", "What moved beyond its typical day"],
  long: ["What is unusual today", "Cheapest volatility in technology", "Who reports this week"],
  short: ["What fell beyond its typical day", "Highest short interest", "Who reports this week"],
  moves: ["What moved beyond its typical day", "What fell beyond its typical day", "Who reports this week"],
  macro: ["What macro releases are ahead", "Which way did the money lean today", "What is unusual today"],
});

export const PICKED = "Explain this cluster";

export const starters = (page, subject = null) => {
  if (subject) return ["Is " + subject + " vol rich", "Where is dealer gamma for " + subject, "What moves with " + subject];
  return [...(Object.hasOwn(STARTERS, page) ? STARTERS[page] : STARTERS.any)];
};

export const askRow = (q) => ({ kind: "ask", key: "?", q, score: 99, href: null });

const merge = (rows) => {
  const best = new Map();
  for (const r of rows) { const was = best.get(r.key); if (!was || r.score < was.score) best.set(r.key, r); }
  return [...best.values()].sort((a, b) => a.score - b.score || (a.kind === b.kind ? 0 : a.kind === "name" ? -1 : 1));
};

export const tickersIn = (raw, index) => {
  const out = [];
  for (const x of raw) {
    const up = bareTicker(x), plain = String(x).replace(/[?,;:!]+$/, "");
    const cash = plain.startsWith("$"), hit = (plain === up || cash) && up.length >= (cash ? 1 : 2) ? listed(index, up) : null;
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out;
};

export function readsAsQuestion(text, raw, index) {
  if (/\?\s*$/.test(text) || /^\s*\?/.test(text)) return true;
  if (!raw.length) return false;
  if (raw.length > 1 && ASKING.has(raw[0].toLowerCase().replace(/[^a-z']/g, ""))) return true;
  return raw.length > 1 && tickersIn(raw, index).length > 1;
}

function withName(raw, ctx, recent) {
  const { index, codes } = ctx, rows = [];
  const lead = raw.length > 1 && FILLER.has(raw[0].toLowerCase()) ? raw.filter((x, i) => i > 0 || !FILLER.has(x.toLowerCase())) : raw;
  const n = Math.min(lead.length, BAR.TOKENS);
  if (lead.length > BAR.TOKENS) return rows;
  for (let i = 1; i < n; i++) {
    for (const flip of [false, true]) {
      const who = flip ? lead.slice(i) : lead.slice(0, i), what = flip ? lead.slice(0, i) : lead.slice(i);
      const names = matchNames(index, who, 3, recent).filter((x) => x.score < 41 && (x.score < 1 || fold(who.join("")).length >= 3));
      if (!names.length) continue;
      const fns = matchCodes(codes, what, true).slice(0, BAR.WITH);
      for (const [k, x] of names.entries()) for (const f of fns) {
        rows.push(codeRow(f.code, x.t, x.nm, (x.score < 1 ? 1 : 9 + x.score / 10 + k) + f.score / 5));
      }
    }
  }
  return rows;
}

const namedAt = (index, t) => (index.at.has(t) ? index.nm[index.at.get(t)] ?? null : null);

export const splitKey = (key) => {
  const s = String(key || ""), i = s.lastIndexOf(".");
  return i < 0 ? { t: s, code: null } : { t: s.slice(0, i) || null, code: s.slice(i + 1) };
};

const recalled = (key, { index, codes }) => {
  const { t, code } = splitKey(key);
  if (code === null) return index.at.has(t) ? nameRow(t, namedAt(index, t), 0) : null;
  const hit = codes.find((c) => c.code === code);
  if (!hit || (t ? hit.named === null || !index.at.has(t) : hit.href === null)) return null;
  return codeRow(hit, t, t ? namedAt(index, t) : null, 0);
};

export function openingRows(ctx) {
  const { index, codes, subject = null, page = null } = ctx, rows = [];
  const push = (r, sec) => { if (r) rows.push({ ...r, sec }); };
  for (const key of (ctx.recent || []).slice(0, BAR.RECENT_KEEP)) {
    if (rows.length >= BAR.RECENT) break;
    if (key !== subject) push(recalled(key, ctx), "recent");
  }
  for (const q of ctx.picked ? [PICKED, ...starters(page, subject).slice(0, 2)] : starters(page, subject)) push({ ...askRow(q), key: "?" + q }, "ask");
  if (subject) for (const c of codes) if (c.named !== null) push(codeRow(c, subject, namedAt(index, subject), 0), "subject");
  for (const g of CODE_GROUPS) for (const c of codes) if (c.group === g.id && !(subject && c.href === null)) push(codeRow(c, null, null, 0), g.id);
  return rows;
}

export function splitColumns(heights, n) {
  const k = heights.length, cols = Math.max(1, Math.min(n, k));
  const cost = Array.from({ length: cols + 1 }, () => new Array(k + 1).fill(Infinity)), cut = Array.from({ length: cols + 1 }, () => new Array(k + 1).fill(0));
  cost[0][0] = 0;
  for (let c = 1; c <= cols; c++) {
    for (let i = c; i <= k; i++) {
      let sum = 0;
      for (let j = i - 1; j >= c - 1; j--) {
        sum += heights[j];
        const v = cost[c - 1][j] + sum * sum;
        if (v < cost[c][i]) { cost[c][i] = v; cut[c][i] = j; }
      }
    }
  }
  const out = [];
  for (let c = cols, i = k; c > 0; c--) { out.unshift([cut[c][i], i]); i = cut[c][i]; }
  return out;
}

const topNames = (index, recent, limit) => {
  const order = [...index.t.keys()].sort((a, b) => (recent.has(index.t[b]) ? 1 : 0) - (recent.has(index.t[a]) ? 1 : 0) || index.mass[b] - index.mass[a] || (index.t[a] < index.t[b] ? -1 : 1));
  return order.slice(0, limit).map((i) => ({ t: index.t[i], nm: index.nm[i] ?? null }));
};

export function rankBar(input, ctx) {
  const text = String(input ?? "").slice(0, BAR.TEXT), raw = text.trim().split(/\s+/).filter(Boolean);
  if (!raw.length) return { rows: openingRows(ctx), pick: 0, opening: true, question: false };
  const { index, codes, subject = null } = ctx;
  const recent = new Set((ctx.recent || []).map((k) => splitKey(k).t).filter(Boolean));
  const trailing = /\s$/.test(text), said = text.trim();
  let rows = [];
  if (raw.length === 1 && trailing) {
    const first = bareTicker(raw[0]), exact = listed(index, first), code = codes.find((c) => c.code === first && c.named !== null);
    if (exact) {
      rows.push(nameRow(exact, namedAt(index, exact), 0));
      codes.filter((c) => c.named !== null).forEach((c, i) => rows.push(codeRow(c, exact, namedAt(index, exact), 1 + i / 100)));
    } else if (code) topNames(index, recent, BAR.NAMES + 3).forEach((x, i) => rows.push(codeRow(code, x.t, x.nm, 1 + i / 100)));
  }
  if (!rows.length) {
    const lone = raw.length > 1 ? raw.filter((x) => !FILLER.has(x.toLowerCase())) : raw;
    const names = matchNames(index, lone.length === 1 && listed(index, lone[0]) ? lone : raw, BAR.NAMES, recent);
    for (const x of names) rows.push(nameRow(x.t, x.nm, x.score));
    const fns = matchCodes(codes, raw).slice(0, BAR.CODES);
    for (const f of fns) {
      const base = f.score < 1 ? 5 : f.score;
      if (f.code.href !== null) rows.push(codeRow(f.code, null, null, base));
      if (f.code.named !== null && subject) rows.push(codeRow(f.code, subject, namedAt(index, subject), base + (f.code.href === null ? 0 : 0.5)));
      else if (f.code.href === null) rows.push(codeRow(f.code, null, null, base + 0.2));
    }
    if (raw.length > 1) rows.push(...withName(raw, ctx, recent));
    const open = raw.length === 1 && !/\?$/.test(said) ? bareTicker(raw[0]) : "";
    if (!rows.length && open.length >= 2 && TICKER_SHAPE.test(open)) rows.push(nameRow(open, null, said === open || open.length <= 4 ? 44 : 55, { open: true }));
  }
  const question = readsAsQuestion(text, raw, index);
  if (raw.length > 1) for (const t of tickersIn(raw, index).slice(0, 3)) rows.push(nameRow(t, namedAt(index, t), 60));
  if (raw.length > 1) for (const c of codes) if (c.href !== null && raw.includes(c.code)) rows.push(codeRow(c, null, null, 62));
  rows = merge(rows).slice(0, trailing && raw.length === 1 ? codes.length + 1 : BAR.NAMES + BAR.CODES);
  const best = rows.length ? rows[0].score : Infinity;
  const ask = askRow(said.replace(/^\?\s*/, ""));
  const explicit = /\?\s*$/.test(text) || /^\s*\?/.test(text);
  if (rows.length && !question && best < BAR.WEAK && rows[0].t && !rows[0].open && !(rows[0].kind === "code" && trailing && raw.length === 1)) {
    const who = rows[0].t, seen = new Set(rows.map((r) => r.key));
    for (const c of codes) if (rows.length < BAR.FILL && c.named !== null && !seen.has(keyOf(who, c.code))) rows.push(codeRow(c, who, rows[0].nm, 70));
  }
  const wants = !rows.length || best >= BAR.WEAK || (explicit && raw.length > 0) || (question && best > BAR.QUESTION_OVER);
  if (ask.q) rows.push(ask);
  return { rows, pick: wants && ask.q ? rows.length - 1 : 0, opening: false, question };
}

export const RECENT_COOKIE = "fx_recent";
const RECENT_KEY = /^(?:[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z]{1,2})?|(?:[A-Z][A-Z0-9]{0,5}(?:-[A-Z]{1,2})?)?\.[A-Z][A-Z0-9]{1,6})$/;

export const readRecent = (cookie) => {
  const m = new RegExp("(?:^|;\\s*)" + RECENT_COOKIE + "=([^;]*)").exec(String(cookie || ""));
  if (!m) return [];
  return [...new Set(m[1].split("~").filter((k) => k.length <= 16 && RECENT_KEY.test(k)))].slice(0, BAR.RECENT_KEEP);
};

export const nextRecent = (list, key) => {
  const k = String(key || "");
  if (k.length > 16 || !RECENT_KEY.test(k)) return list.slice(0, BAR.RECENT_KEEP);
  return [k, ...list.filter((x) => x !== k)].slice(0, BAR.RECENT_KEEP);
};

export const recentCookie = (list) => RECENT_COOKIE + "=" + list.join("~") + "; Path=/flows; Max-Age=31536000; SameSite=Lax";
