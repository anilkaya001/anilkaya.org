import { BRANDS } from "./flows-ask-read-names.js";
import { ALIASES, fold, nearEdit } from "./flows-ask-alias.js";
import { COMMON, GLUE, SECTOR_WORDS, TAG_TEXT, wordSet } from "./flows-ask-read-words.js";

export const READ = Object.freeze({ v: 1, text: 400, tokens: 60 });

const MONTH_DIGITS = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(\d{1,2})$/i;
const KEEP_S = wordSet("what how who where when why it that there here let she he");
const DATED = wordSet("january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday today tomorrow yesterday tonight session sessions weeks month months quarter christmas expiry expiration opex monthlies weeklies witching summer spring");
const MENDS = wordSet("volatility volatile implied expected probability chance chances likely likelihood finish finishes close closes closing above below between under over touch touches reach reaches earnings report reports reporting premium premiums option options calls puts call contract contracts strike strikes expiry expiries expiration gamma skew smile cheap cheapest rich richest expensive overpriced highest lowest largest biggest smallest higher lower dealer dealers sector sectors energy technology healthcare financials utilities industrials market markets flow flows flagged unusual insider insiders buying selling bullish bearish oversold overbought interest short squeeze support resistance moves moved move movers moving gainers losers rally percent today tomorrow yesterday tonight week weeks weekly month months monthly january february march april august september october november december monday tuesday wednesday thursday friday inflation payrolls compare against versus correlated history straddle strangle spread condor butterfly breakeven delta theta names stocks stock price prices before after within outside double");
const SLIPS = Object.freeze({ adn: "and", teh: "the", undr: "under", abv: "above", blw: "below", btwn: "between", wk: "week", mth: "month", mnth: "month", yr: "year" });
const OTHER = wordSet("contrast intercept isolation closest corrected contradict contradicts squeezed recording marker markers marked selector selectors shocks spelling spellings reached touched doubled supported supports beta alpha theta rho vanna charm delta vega gamma veta color speed yolo hodl weather poem story joke recipe music movie football basketball bitcoin crypto dollar rates bonds yields dividend dividends buyback split splits ceo cfo cuts beats misses guidance revenue margin sales lawsuit merger deal tariffs election war president congress senate");

export const PHRASES = (() => {
  const by = new Map();
  const put = (words, tag, val) => { if (!by.has(words[0])) by.set(words[0], new Map()); const m = by.get(words[0]), k = words.join(" "); if (!m.has(k)) m.set(k, { words, tags: [] }); m.get(k).tags.push([tag, val]); };
  for (const p of TAG_TEXT) put(p.words, p.tag, p.val);
  for (const s of SECTOR_WORDS) for (const p of s.list) put(p.split(" "), "sector", s.name);
  const out = new Map();
  for (const [w, m] of by) out.set(w, [...m.values()].sort((a, b) => b.words.length - a.words.length));
  return out;
})();

const LEX = (() => { const s = new Set(DATED); for (const list of PHRASES.values()) for (const p of list) for (const w of p.words) if (w.length >= 4 && /^[a-z]+$/.test(w)) s.add(w); return s; })();
const BRAND_WORDS = new Set([...Object.keys(BRANDS), ...Object.keys(ALIASES)].flatMap((k) => k.split(" ")));

function pieces(chunk, at) {
  const out = [], push = (raw, a, o = {}) => { if (raw !== "") out.push({ raw, a, b: a + raw.length, ...o }); };
  let s = chunk, a = at, stop = "";
  const lead = /^[("\u201c\u2018[{*#]+/.exec(s) || (/^['\u2019](?!\d\d$)/.exec(s));
  if (lead) { s = s.slice(lead[0].length); a += lead[0].length; }
  const tail = /[)"'\u201d\u2019\]}?!;:,.\u2026*]+$/.exec(s);
  if (tail) { s = s.slice(0, -tail[0].length); stop = tail[0]; }
  if (!s) return stop && out.length === 0 ? [{ raw: "", a, b: a, stop }] : out;
  const prob = /^(p|pr|prob)\((?=[$A-Za-z])/i.exec(s);
  if (prob) { out.push({ raw: prob[1], a, b: a + prob[1].length, as: "chance" }); s = s.slice(prob[0].length); a += prob[0].length; }
  const op = /^(\+\/?-|\u00b1|<=|>=|<|>|\u2264|\u2265|=|@|~)(.*)$/.exec(s);
  if (op) { push(op[1], a); s = op[2]; a += op[1].length; }
  const split = (re, f) => { const m = re.exec(s); if (!m) return false; let x = a; for (const part of f(m)) { const k = s.indexOf(part, x - a); push(part, a + k); x = a + k + part.length; } return true; };
  if (s && !(split(/^([A-Za-z]+)(&)([A-Za-z]+)$/, (m) => [m[1], m[2], m[3]]) || split(/^([A-Za-z.]{2,})\/([A-Za-z.]{3,})$/, (m) => [m[1], m[2]]) || split(MONTH_DIGITS, (m) => [s.slice(0, s.length - m[2].length), m[2]]) ||
    split(/^([A-Za-z]{1,5})(\d{2,5}(?:\.\d+)?[cp])$/i, (m) => [m[1], m[2]]) || split(/^([A-Za-z]{1,6})(\d{6}[CP]\d{8})$/, (m) => [m[1], m[2]]) || split(/^(\d+(?:\.\d+)?)-([A-Za-z]+)$/, (m) => [m[1], m[2]]) || split(/^([A-Za-z]+)-([A-Za-z]+)(?:-([A-Za-z]+))?$/, (m) => [m[1], m[2], m[3]].filter(Boolean)))) push(s, a);
  if (out.length && stop) out[out.length - 1].stop = stop;
  return out;
}

const wordOf = (raw) => {
  if (raw === "&") return "and";
  if (/^(?:<=|<|\u2264)$/.test(raw)) return "below";
  if (/^(?:>=|>|\u2265)$/.test(raw)) return "above";
  if (/^(?:\+\/?-|\u00b1)$/.test(raw)) return "\u00b1";
  if (/^[@=~]$/.test(raw)) return raw === "@" ? "@" : "";
  if (/\d/.test(raw)) return raw.toLowerCase().replace(/^['\u2019]/, "");
  const s = /^(.*)['\u2019]s$/i.exec(raw), base = s && !KEEP_S.has(s[1].toLowerCase()) ? s[1] : raw;
  return fold(base).replace(/[.$]/g, "").replace(/ /g, "");
};

const swapped = (a, b) => { if (a.length !== b.length) return false; const i = [...a].findIndex((c, k) => c !== b[k]); return i >= 0 && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); };
const single = (w) => w.replace(/(.)\1+/g, "$1");
export function mend(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 2) return 0;
  if (swapped(a, b)) return 0.5;
  if (single(a) === single(b) || a.length >= 4 && b.length === a.length + 1 && b.startsWith(a)) return 0.6;
  if (a[0] !== b[0] || a.length < 6 && b.length < 7) return 0;
  const d = nearEdit(a, b);
  return d === 2 && a.length < 9 ? 0 : d;
}

export function tokenize(input, table = null) {
  const text = String(input ?? "").replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, " ").slice(0, READ.text), toks = [];
  for (const m of text.matchAll(/\S+/g)) {
    for (const p of pieces(m[0], m.index)) {
      if (p.raw === "") { if (toks.length) toks[toks.length - 1].stop = (toks[toks.length - 1].stop || "") + (p.stop || ""); continue; }
      const own = p.as || wordOf(p.raw), w = /^ta[p]e$/.test(own) ? "market" : own;
      if (w !== "" || /[^\s\p{P}]/u.test(p.raw)) toks.push({ ...p, w: w || p.raw.toLowerCase(), cap: /^[$]?[A-Z]/.test(p.raw), stop: p.stop || "" });
    }
    if (toks.length >= READ.tokens) break;
  }
  toks.length = Math.min(toks.length, READ.tokens);
  toks.forEach((t, i) => { const to = Object.hasOwn(SLIPS, t.w) && !t.cap ? SLIPS[t.w] : t.w === "nxt" && !t.cap && i + 1 < toks.length && /^(?:week|wk|month|mth|year|yr|expiry|session|quarter|friday|fri)$/.test(toks[i + 1].w) ? "next" : null; if (to) { t.was = t.w; t.w = to; } });
  const listed = (w) => table !== null && (table.at.has(w.toUpperCase()) || table.first.has(w) || table.inside.has(w));
  for (const t of toks) {
    if (!/^[a-z]{4,}$/.test(t.w) || COMMON.has(t.w) || GLUE.has(t.w) || LEX.has(t.w) || OTHER.has(t.w) || BRAND_WORDS.has(t.w) || listed(t.w) || (t.raw === t.raw.toUpperCase() && t.raw.length <= 5)) continue;
    let best = null;
    for (const w of MENDS) {
      const d = mend(t.w, w), s = d === 0 ? 9 : d + (w.length === t.w.length ? 0 : 0.1);
      if (s < 3 && (best === null || s < best[0])) best = [s, w];
    }
    if (best) { t.was = t.w; t.w = best[1]; }
  }
  return { text, toks };
}

const fits = (toks, i, taken) => (PHRASES.get(toks[i].w) || []).filter((p) => p.words.every((x, k) => i + k < toks.length && !taken(i + k) && toks[i + k].w === x && (k === 0 || !/[?;.!]/.test(toks[i + k - 1].stop))));

export function marksIn(toks, taken = () => false) {
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    if (taken(i)) continue;
    const all = fits(toks, i, taken);
    if (!all.length) continue;
    const n = all[0].words.length, over = n > 1 && all[1] && all[1].words.length === n - 1 && fits(toks, i + n - 1, taken).some((p) => p.words.length > 1), hit = over ? all[1] : all[0];
    out.push({ i, j: i + hit.words.length, tags: hit.tags, text: hit.words.join(" ") });
    i += hit.words.length - 1;
  }
  return out;
}

const PRICE = /^\$?(\d{1,3}(?:,\d{3})+|\d{1,6})(\.\d{1,4})?\$?$/;
const plainNum = (s) => Number(String(s).replace(/[$,]/g, ""));
const UNIT = /^(?:day|days|session|sessions|week|weeks|month|months|year|years|name|names|stock|stocks|x|times|minutes|hours|shares|contracts|contract|delta|deltas|dte|typical|standard|sigma|sigmas|sd|ticker|tickers|things|bps|bp|basis)$/;
const SPELLED = Object.freeze({ two: 2, three: 3, four: 4, five: 5 });

const UNITS = /^(?:shares?|shs|contracts?|lots?)$/, OWNING = /^(?:my|own|have|holding|bought|buying|sold|selling|short|long|about|around)$/, COSTS = /^(?:bought|sold|paid|cost|basis|average|avg|entry|entered|own|holding|long|short|got)$/, ASIDE = /^(?:chance|chances|odds|probability|finish|finishes|close|closes|end|ends|above|below|over|under|gamma|hits|touches|call|calls|put|puts)$/;

function owned(toks, i, taken) {
  const w = (k) => (k >= 0 && k < toks.length ? toks[k].w : ""), sided = (k) => /^(?:c|p|calls?|puts?|strike)$/.test(w(k));
  if (UNITS.test(w(i + 1)) || UNITS.test(w(i + 2)) && taken(i + 1)) return true;
  if (OWNING.test(w(i - 1)) && taken(i + 1) && !sided(i + 2) && !/^(?:%|percent|pct)$/.test(w(i + 1))) return true;
  if (/^(?:avg|average|basis|paid|entry)$/.test(w(i - 1)) && !sided(i + 1)) return true;
  if (!/^(?:at|of|is|for|was|@)$/.test(w(i - 1)) || sided(i + 1)) return false;
  for (let k = i - 2; k >= Math.max(0, i - 8) && !/[,;?!]/.test(toks[k].stop || ""); k--) { if (ASIDE.test(w(k))) return false; if (COSTS.test(w(k))) return w(k) !== "got" || w(k + 1) === "in"; }
  return false;
}

const CENTRAL = /^(?:range|interval|band|confidence|ci|cone|probability)$/;

export const raresIn = (toks, taken = () => false) => toks.flatMap((t, i) => (t.raw === "1" && i + 2 < toks.length && toks[i + 1].w === "in" && /^\d[\d,]*$/.test(toks[i + 2].raw) && plainNum(toks[i + 2].raw) > 1 && ![i, i + 1, i + 2].some(taken) ? [{ i, j: i + 3 }] : []));

export function numbersIn(toks, taken = () => false) {
  const out = [], n = toks.length;
  for (let i = 0; i < n; i++) {
    if (taken(i)) continue;
    if (/^\$?\d[\d,]*(?:\.\d+)?(?:k|m)?$/.test(toks[i].raw.toLowerCase()) && owned(toks, i, taken)) { out.push({ i, j: i + 1, kind: "held" }); continue; }
    const raw = toks[i].raw.toLowerCase(), next = i + 1 < n && !taken(i + 1) ? toks[i + 1].w : "", prev = i > 0 ? toks[i - 1].w : "", put = (o, j = i + 1) => { out.push({ i, j, ...o }); i = j - 1; };
    let m = /^(\d{1,3}(?:\.\d{1,2})?)%?$/.exec(raw);
    const end = m && /^(?:to|and)$/.test(next) && i + 2 < n && !taken(i + 2) ? /^(\d{1,3}(?:\.\d{1,2})?)(%?)$/.exec(toks[i + 2].raw) : null, spelt = end && !end[2] && i + 3 < n && /^(?:%|percent|pct|percents)$/.test(toks[i + 3].w);
    if (end && (end[2] || spelt) && Number(end[1]) > Number(m[1])) { put({ kind: "pcts", lo: Number(m[1]) / 100, hi: Number(end[1]) / 100 }, i + (spelt ? 4 : 3)); continue; }
    m = /^([+\-\u2212])?(\d{1,3}(?:\.\d{1,2})?)%$/.exec(raw);
    if (m && !m[1] && Number(m[2]) >= 50 && CENTRAL.test(next)) { put({ kind: "central", v: Number(m[2]) / 100 }, i + (i + 2 < n && /^(?:confidence|probability)$/.test(next) && CENTRAL.test(toks[i + 2].w) ? 3 : 2)); continue; }
    if (m && !m[1] && /^(?:middle|central|inner)$/.test(prev)) { put({ kind: "central", v: Number(m[2]) / 100, lead: i - 1 }, i + (/^(?:of|range|band)$/.test(next) ? 2 : 1)); continue; }
    if (raw === "50/50" && CENTRAL.test(next)) { put({ kind: "central", v: 0.5 }, i + 2); continue; }
    if (m) { put({ kind: "pct", v: Number(m[2]) / 100, sign: m[1] === "+" ? 1 : m[1] ? -1 : 0 }); continue; }
    m = /^([+\-\u2212])?(\d{1,3}(?:\.\d{1,2})?)$/.exec(raw);
    if (m && /^(?:%|percent|pct|percents)$/.test(next)) { put({ kind: "pct", v: Number(m[2]) / 100, sign: m[1] === "+" ? 1 : m[1] ? -1 : 0 }, i + 2); continue; }
    m = /^(\d{1,3}(?:\.\d+)?)%?[-\u2013\u2014](\d{1,3}(?:\.\d+)?)%$/.exec(raw);
    if (m) { put({ kind: "pcts", lo: Number(m[1]) / 100, hi: Number(m[2]) / 100 }); continue; }
    m = /^\$?(\d[\d,]*(?:\.\d+)?)[-\u2013\u2014]\$?(\d[\d,]*(?:\.\d+)?)$/.exec(raw);
    if (m && plainNum(m[1]) > 0 && plainNum(m[2]) > plainNum(m[1])) { put({ kind: "span", lo: plainNum(m[1]), hi: plainNum(m[2]) }); continue; }
    m = /^\$?(\d[\d,]*(?:\.\d+)?)\/\$?(\d[\d,]*(?:\.\d+)?)([cp])?$/.exec(raw);
    if (m) { put({ kind: "pair", lo: plainNum(m[1]), hi: plainNum(m[2]) }); continue; }
    m = /^\$?(\d[\d,]*(?:\.\d+)?)([cp])$/.exec(raw);
    if (m && plainNum(m[1]) > 0) { put({ kind: "strike", v: plainNum(m[1]), right: m[2].toUpperCase() }); continue; }
    if (/^\$?\d+(?:\.\d+)?(?:k|m|mm|bn|b|t|mn|million|billion)$/.test(raw)) { put({ kind: "amount" }); continue; }
    if (Object.hasOwn(SPELLED, raw) && /^(?:typical|sigma|standard|sd)$/.test(next)) { put({ kind: "count", v: SPELLED[raw] }); continue; }
    m = /^\$?(\d[\d,]*(?:\.\d+)?)\+$/.exec(raw) || (/^(?:sub|sub-)$/.test(prev) ? /^\$?(\d[\d,]*(?:\.\d+)?)$/.exec(raw) : null);
    if (m && plainNum(m[1]) > 0) { const below = !raw.endsWith("+"); put({ kind: "price", v: plainNum(m[1]), cash: raw.includes("$"), side: below ? "below" : "above", ...(below ? { lead: i - 1 } : {}) }); continue; }
    if (!PRICE.test(raw)) continue;
    const v = plainNum(raw), cash = raw.includes("$") || /^(?:dollars|dollar|bucks)$/.test(next);
    if (!(v > 0)) { put({ kind: "count", v }); continue; }
    if (UNIT.test(next) && !raw.includes("$") || !cash && /^(?:top|bottom|first|last|largest|biggest|smallest|next|rank|number|no)$/.test(prev)) { put({ kind: "count", v }); continue; }
    put({ kind: "price", v, cash, points: /^(?:points|point|pts|dollars|bucks)$/.test(next) }, i + (/^(?:dollars|dollar|bucks|points|point|pts)$/.test(next) ? 2 : 1));
  }
  return out;
}
