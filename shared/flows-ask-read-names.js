import { ALIASES, STAND_IN, fold, nearEdit } from "./flows-ask-alias.js";
import { FLOOR_FUNDS } from "./flows-floor-funds.js";
import { COMMON, SECTOR_WORDS, TAG_TEXT, wordSet } from "./flows-ask-read-words.js";

export const BRANDS = Object.freeze(Object.fromEntries(("apple AAPL|appl AAPL|amazon AMZN|microsoft MSFT|nvidia NVDA|tesla TSLA|google GOOGL|alphabet GOOGL|meta META|facebook META|netflix NFLX|disney DIS|exxon XOM|exxonmobil XOM|chevron CVX|jp morgan JPM|jpmorgan JPM|goldman GS|morgan stanley MS|citi C|citigroup C|bofa BAC|bank of america BAC|" +
  "alibaba BABA|intel INTC|broadcom AVGO|micron MU|qualcomm QCOM|oracle ORCL|palantir PLTR|coinbase COIN|microstrategy MSTR|robinhood HOOD|sofi SOFI|boeing BA|walmart WMT|costco COST|home depot HD|lowes LOW|nike NKE|starbucks SBUX|mcdonalds MCD|coca cola KO|pepsi PEP|pepsico PEP|" +
  "eli lilly LLY|lilly LLY|pfizer PFE|merck MRK|moderna MRNA|unitedhealth UNH|caterpillar CAT|deere DE|uber UBER|lyft LYFT|airbnb ABNB|supermicro SMCI|super micro SMCI|crowdstrike CRWD|salesforce CRM|adobe ADBE|paypal PYPL|mastercard MA|spotify SPOT|shopify SHOP|snowflake SNOW|" +
  "datadog DDOG|cloudflare NET|roblox RBLX|gamestop GME|rivian RIVN|fedex FDX|verizon VZ|comcast CMCSA|berkshire BRKB|visa V|ford F|general motors GM|wells fargo WFC|on semi ON|onsemi ON|on semiconductor ON|arm holdings ARM|johnson and johnson JNJ").split("|").map((x) => { const i = x.lastIndexOf(" "); return [x.slice(0, i), x.slice(i + 1)]; })));

const SAID_ONLY = wordSet("visa ford");
export const INDEXES = Object.freeze({ ...STAND_IN, VIX: null, VIXW: null, VXN: null });
const INDEX_WORDS = Object.freeze({ "s and p 500": "S&P 500", "s and p": "S&P 500", "s p 500": "S&P 500", sp500: "S&P 500", "sp 500": "S&P 500", "nasdaq 100": "Nasdaq 100", nasdaq: "Nasdaq", "russell 2000": "Russell 2000", russell: "Russell 2000", "dow jones": "Dow", dow: "Dow" });
export const NOT_TICKERS = wordSet("iv ivs oi etf etfs rsi atr adx gex vrp dte itm otm atm cpi gdp fomc eps pe ytd ipo ai usd us vs pm am et utc trt ceo cfo sec fed faq ok ta iv30 pce ppi fda rv hv fx uk eu eod eow eom eoy nfp ism er vix opex pdufa ivr wtf lol imo fyi tia yolo btw call put calls puts jan feb mar apr may jun jul aug sep oct nov dec mon tue wed thu fri sat sun q1 q2 q3 q4 h1 h2 and or the of in by at to if not buy sell".toUpperCase());
const SUFFIX = wordSet("inc corp corporation co company companies ltd limited plc nv sa se ag ab asa spa group holdings holding class adr ads lp llc trust etf fund shares common stock new");
const FUNDS = new Set([...FLOOR_FUNDS.funds, ...FLOOR_FUNDS.etf, ...Object.entries(FLOOR_FUNDS.other).filter(([k]) => k !== "Index options").flatMap(([, v]) => v)]);

export const CAP = Object.freeze({ tickers: 4, lost: 3, rivals: 4 });

const nameWords = (nm) => {
  const w = fold(nm).replace(/\./g, " ").split(" ").filter(Boolean);
  if (w[0] === "the" && w.length > 1) w.shift();
  while (w.length > 1 && (SUFFIX.has(w[w.length - 1]) || w[w.length - 1].length === 1)) w.pop();
  return w;
};

export function nameTable(body) {
  const t = body && Array.isArray(body.t) ? body.t : [], nm = body && Array.isArray(body.nm) ? body.nm : [];
  const at = new Set(), first = new Map(), inside = new Map(), said = new Map();
  const put = (map, k, v) => { if (!map.has(k)) map.set(k, []); if (!map.get(k).some((x) => x.t === v.t)) map.get(k).push(v); };
  t.forEach((ticker, i) => {
    if (typeof ticker !== "string") return;
    at.add(ticker);
    const words = typeof nm[i] === "string" ? nameWords(nm[i]) : [];
    said.set(ticker, typeof nm[i] === "string" ? nm[i] : null);
    if (!words.length) return;
    put(first, words[0], { t: ticker, words });
    words.slice(1).forEach((w) => { if (w.length >= 4) put(inside, w, { t: ticker, words }); });
  });
  return { at, first, inside, said, size: at.size };
}

export const EMPTY_TABLE = Object.freeze({ at: new Set(), first: new Map(), inside: new Map(), said: new Map(), size: 0 });

export const coveredBy = (table, subject = null) => (up) => [up, up.replace(/[.\-/]/g, "")].find((t) => table.at.has(t) || FUNDS.has(t) || t === subject) || (table.size === 0 ? up : null);

const phraseAt = (map, w, p, most = 4) => {
  for (let n = Math.min(most, w.length - p); n >= 1; n--) { const key = w.slice(p, p + n).join(" "); if (Object.hasOwn(map, key)) return { key, n, v: map[key] }; }
  return null;
};

const runOf = (list, w, p) => list.map((c) => { let n = 0; while (n < c.words.length && p + n < w.length && c.words[n] === w[p + n]) n++; return { t: c.t, n, whole: n === c.words.length, len: c.words.length }; }).sort((a, b) => b.n - a.n || (b.whole ? 1 : 0) - (a.whole ? 1 : 0) || a.len - b.len || (a.t < b.t ? -1 : 1));

const TOPIC_NEXT = wordSet("vol vols volatility iv ivs implied skew smile gamma gex options calls puts call put earnings report reports reporting results flow flows price chart walls levels premium surface short");
const VERB_NEXT = wordSet("is are was finish finishes close closes closing end ends hit hits reach reaches touch touches fall falls drop drops rise rises rally rallies gain gains move moves moved report reports doing trading looking up down above below over under cheap rich expensive dear overpriced stays holds beat beats go goes get gets pump rip crash");
const AFTER = wordSet("with about versus vs against");
const NOT_A_NAME = wordSet(SECTOR_WORDS.flatMap((s) => s.list).join(" ") + " " + "it them this that there here they everything something anything nothing market markets stock stocks tech gamma vol volatility tide flow flows breadth premium sentiment skew option options people things today tomorrow life work everyone someone anyone names name companies company sector sectors dealers dealer macro inflation rates yields bonds fomc cpi ppi pce nfp gdp fed jobs payrolls opex beta theta vega rsi peers expiry expiration holiday holidays");
const NEVER = wordSet("whose whom jan january feb february mar march apr april may jun june jul july aug august sep sept september oct october nov november dec december monday tuesday wednesday thursday friday saturday sunday mon tue wed thu fri sat sun who what which when where why how is are was were do does did will would can could should the a an and or but if in on at by for from of to with than then not no yes so as my your our their its his her me us we you please thanks hello");
const ORDERS = wordSet("low lowest high highest top best worst largest biggest smallest most least rich richest cheap cheapest expensive dearest big small short long call calls put puts net total average weekly monthly daily next last first new strong strongest weak weakest heavy light unusual bullish bearish negative positive");
const BEFORE_WORD = wordSet("i we you they he she it a an the my your our their his her this that these those some any much many too so very no dont didnt lets let really even");
const SURE = wordSet("amd spy avgo unh uso eem efa xle ibit etha iwm gdx");
const NOUN_NEXT = wordSet("print prints dip rally drop selloff news position trade stock shares share ticker strike strikes expiry expiries contract contracts setup squeeze move moves");
const WORDY = /^(?!aa|ii|uu)[^aeiouy]{0,2}(?:[aeiouy]{1,2}[^aeiouy]{0,2})+$/;
const SLIPS = new Set([...Object.values(BRANDS), "AMD", "SPY", "QQQ", "IWM", "GLD", "SLV"].filter((t) => t.length >= 3).map((t) => t.toLowerCase()));
const SURE_ENDS = /^(?:on|for|of|in|about|is|does|did|will|can|could|vs|versus|compare|and|or|with)$/;
const TAGGED = new Set(TAG_TEXT.flatMap((x) => x.words));
const LEVEL_NEXT = wordSet("above below over under at past hits touches reaches finishes closes");
const VERDICT = wordSet("rich cheap expensive dear overpriced underpriced volatile overvalued undervalued");
const SPOKEN = wordSet("hood snow shop app ant iot wolf wen cat"), SPOKEN_FIRST = wordSet("hood snow shop app ant iot wolf wen cat cost gap snap cake deck team box lite fig de se es el");
const SPOKEN_AFTER = /^(?:on|for|of|in|about|vs|versus|compare|and|or|with|to|buy|sell|own|is|does|did|has|will)$/, SPOKEN_BEFORE = /^(?:and|or|vs|versus|today|yesterday|tomorrow|this|last|now)$/;
const WEIGHED = /^(?:cheaper|richer|bigger|larger|smaller|higher|lower|more|less|first|sooner)$/;
const onlyLetters = (raw) => raw.replace(/[^\p{L}]/gu, "");

function slotted(w, p, n, sure) {
  const L = w[p - 1] || "", L2 = w[p - 2] || "", R = w[p + n] || "", end = p + n >= w.length, start = p === 0;
  if (start && end) return true;
  if (L === "compare" || L === "vs" || L === "versus" || R === "vs" || R === "versus") return true;
  if (/^(?:and|or|with|to|against)$/.test(L) && (sure(p - 2) || L2 === "compare") && (end || R === "and" || TOPIC_NEXT.has(R)) && w.some((x) => x === "compare" || x === "vs" || x === "versus" || x === "or")) return true;
  if (w[0] === "compare" && (R === "and" || R === "with" || R === "to")) return p === 1;
  if (/^(?:chance|chances|odds|probability|likelihood)$/.test(L) || (/^(?:chance|chances|odds|probability|likelihood)$/.test(L2) && /^(?:of|that|on|for)$/.test(L))) return VERB_NEXT.has(R);
  if (L2 === "how" && /^(?:is|are|was|did|does|has)$/.test(L) || L === "hows" || L === "how's") return end || /^(?:doing|trading|looking|moving|today|do|end|fare|now|so|this|holding|been)$/.test(R);
  if (L2 === "when" && /^(?:does|do|is|will|did)$/.test(L)) return /^(?:report|reports|reporting|next|earnings|announce)$/.test(R);
  if (start) return TOPIC_NEXT.has(R) && !ORDERS.has(w[p]);
  if (/^(?:is|are|was|will|does|did|has|can)$/.test(L) && p === 1) return VERDICT.has(R) || /^(?:vol|vols|volatility|iv|implied|options|premium|skew|gamma)$/.test(R) || (/^(?:up|down|above|below|over|under)$/.test(R));
  if (AFTER.has(L) && end) return true;
  return false;
}

export function namesIn(toks, table = EMPTY_TABLE, subject = null, taken = () => false) {
  const covered = coveredBy(table, subject), w = toks.map((t) => t.w), n = toks.length, hits = [], lost = [], used = new Set();
  const letters = toks.filter((t) => /[a-z]/i.test(t.raw)), shouted = letters.length > 1 && letters.every((t) => t.raw === t.raw.toUpperCase()), capped = letters.filter((t) => /^[A-Z]/.test(t.raw)).length, titled = !shouted && letters.length >= 4 && capped / letters.length > 0.7;
  const alien = toks.map((t) => /[^\x00-\x7f]/.test(onlyLetters(t.raw))), abroad = alien.some(Boolean);
  const free = (p, k) => { for (let i = p; i < p + k; i++) if (used.has(i) || taken(i) || alien[i]) return false; return true; };
  const claim = (t, p, k, o = {}) => { for (let i = p; i < p + k; i++) used.add(i); hits.push({ t, i: p, j: p + k, ...o }); };
  const named = (t) => table.said.get(t) || null;
  for (let p = 0; p < n; p++) {
    if (used.has(p)) continue;
    const ix = phraseAt(INDEX_WORDS, w, p);
    if (ix && free(p, ix.n)) { const by = ALIASES[ix.key] || { "sp 500": "SPY" }[ix.key] || null; claim(by && covered(by), p, ix.n, { index: ix.v, word: ix.v }); continue; }
    const b = phraseAt(BRANDS, w, p);
    if (b && free(p, b.n) && covered(b.v) && !(SAID_ONLY.has(b.key) && !(toks[p].cap && p > 0) && !slotted(w, p, b.n, () => false))) { claim(covered(b.v), p, b.n, { word: b.key, nm: named(b.v) }); continue; }
    const one = !b && w[p].length > 4 && w[p].endsWith("s") && Object.hasOwn(BRANDS, w[p].slice(0, -1)) && TOPIC_NEXT.has(w[p + 1] || "") ? w[p].slice(0, -1) : null;
    if (one && free(p, 1) && covered(BRANDS[one])) { claim(covered(BRANDS[one]), p, 1, { word: one, nm: named(BRANDS[one]) }); continue; }
    const a = phraseAt(ALIASES, w, p);
    if (a && free(p, a.n) && covered(a.v)) { claim(covered(a.v), p, a.n, { word: a.key, alias: a.key }); continue; }
    const runs = table.first.has(w[p]) ? runOf(table.first.get(w[p]), w, p) : [];
    if (runs.length && runs[0].n >= 2 && free(p, runs[0].n)) {
      const words = w.slice(p, p + runs[0].n), plain = words.every((x) => COMMON.has(x)), said = words.every((_, k) => toks[p + k].cap) && !titled && !shouted;
      if (!plain || said || slotted(w, p, runs[0].n, () => false)) { claim(runs[0].t, p, runs[0].n, { word: words.join(" "), nm: named(runs[0].t), rivals: runs.slice(1, 1 + CAP.rivals).filter((x) => x.n >= 1).map((x) => x.t) }); continue; }
    }
  }
  toks.forEach((tok, p) => {
    if (used.has(p) || taken(p)) return;
    const cash = tok.raw.startsWith("$"), body = tok.raw.replace(/^\$/, "").replace(/['\u2019]s$/i, ""), up = body.toUpperCase();
    if (!/^[A-Z][A-Z0-9]{0,5}(?:[.\-/][A-Z]{1,2})?$/.test(up)) return;
    const loud = body === up && !shouted && !titled, common = COMMON.has(tok.w), index = Object.hasOwn(INDEXES, up) && (loud || cash || !common);
    if (index) { claim(INDEXES[up] && covered(INDEXES[up]), p, 1, { index: up, word: up }); return; }
    const stem = tok.w.slice(0, -1), held = tok.w.length > 3 && tok.w.endsWith("s") && !COMMON.has(tok.w) && !COMMON.has(stem) && !TAGGED.has(tok.w) && SLIPS.has(stem) && (SURE.has(stem) || !WORDY.test(stem)) ? covered(stem.toUpperCase()) : null;
    if (held && !covered(up)) { claim(held, p, 1); return; }
    const t = covered(up);
    if (cash) { if (t) claim(t, p, 1); else if (lost.length < CAP.lost) { lost.push({ t: "$" + up, i: p, j: p + 1 }); used.add(p); } return; }
    if (NOT_TICKERS.has(up)) return;
    if (up.length === 1) { if (t && !loud && !/^[aciprsuvxy]$/.test(tok.w) && !shouted && slotted(w, p, 1, () => false)) claim(t, p, 1); else if (t && loud && up !== "I" && (n === 1 || (up !== "A" || p > 0) && slotted(w, p, 1, () => false))) claim(t, p, 1); return; }
    if (loud) {
      if (t) claim(t, p, 1);
      else if (up.length >= 3 && !common && table.size > 0 && lost.length < CAP.lost) { lost.push({ t: up, i: p, j: p + 1 }); used.add(p); }
      return;
    }
    const L = w[p - 1] || "", R = w[p + 1] || "";
    if (t && !common && !SURE.has(tok.w) && WORDY.test(tok.w) && BEFORE_WORD.has(L) && !/^\$?\d/.test(R) && !TOPIC_NEXT.has(R) && !VERB_NEXT.has(R) && !VERDICT.has(R) && !NOUN_NEXT.has(R)) return;
    if (abroad && tok.w.length <= 3 && !SURE.has(tok.w)) return;
    if (t && !common && (table.size > 0 || t === subject || FUNDS.has(t))) claim(t, p, 1);
    else if (t && shouted && n === 1) claim(t, p, 1);
  });
  const sure = (i) => hits.some((h) => i >= h.i && i < h.j), ticks = (i) => i >= 0 && /^[a-z]{2,5}$/.test(w[i] || "") && !NEVER.has(w[i]) && !ORDERS.has(w[i]) && !NOT_TICKERS.has(w[i].toUpperCase()) && table.at.has(w[i].toUpperCase()), over = (i) => i === n || WEIGHED.test(w[i]), either = (p) => ticks(p) && (w[p + 1] === "or" && over(p + 3) && ticks(p + 2) || w[p - 1] === "or" && p > 1 && over(p + 1) && (ticks(p - 2) || sure(p - 2)));
  for (let p = 0; p < n; p++) {
    if (used.has(p) || taken(p) || alien[p] || NEVER.has(w[p]) || NOT_A_NAME.has(w[p]) || w[p].length < 3 && !SPOKEN_FIRST.has(w[p]) || n === 1 && TAGGED.has(w[p])) continue;
    if (w[p] === "delta" && !VERB_NEXT.has(w[p + 1] || "") && (/^(?:whats|explain|define)$/.test(w[p - 1] || "") || w[p - 2] === "what" && /^(?:is|are|does)$/.test(w[p - 1]))) continue;
    const said = toks[p].cap && p > 0 && !titled && !shouted, own = table.first.get(w[p]) || [], more = said ? table.inside.get(w[p]) || [] : [], up = w[p].toUpperCase();
    const slot = slotted(w, p, 1, sure);
    const firm = p === 0 && LEVEL_NEXT.has(w[1] || "") && /^\$?\d/.test(w[2] || "") || p === 0 && /^(?:vs|versus)$/.test(w[1] || "") || p > 0 && p === n - 1 && /^(?:vs|versus)$/.test(w[p - 1]);
    const spoken = either(p) || table.at.has(up) && (SPOKEN.has(w[p]) && (slot || SPOKEN_AFTER.test(w[p - 1] || "") || p === 0 && (VERB_NEXT.has(w[1] || "") || SPOKEN_BEFORE.test(w[1] || "") || /^\$?\d/.test(w[1] || ""))) || SPOKEN_FIRST.has(w[p]) && (p === 0 && TOPIC_NEXT.has(w[1] || "") || /^(?:compare|vs|versus)$/.test(w[p - 1] || "") || /^(?:vs|versus)$/.test(w[p + 1] || "")));
    if (!said && !slot && !firm && !spoken) continue;
    const alone = p === 0 && n === 1 || p === 2 && w[0] === "how" && /^(?:is|are|was|did|does)$/.test(w[1]) || p === 1 && w[0] === "hows", t = (alone || firm || spoken) && COMMON.has(w[p]) && !NOT_TICKERS.has(up) ? covered(up) : null, list = own.length ? runOf(own, w, p) : more.length ? more.map((c) => ({ t: c.t })) : [];
    if (t && table.at.has(t)) claim(t, p, 1, { word: w[p], nm: named(t), rivals: list.map((x) => x.t).filter((x) => x !== t).slice(0, CAP.rivals) });
    else if (list.length) claim(list[0].t, p, 1, { word: w[p], nm: named(list[0].t), rivals: list.slice(1, 1 + CAP.rivals).map((x) => x.t) });
  }
  for (let p = 0; p < n; p++) {
    if (used.has(p) || taken(p) || alien[p] || w[p].length < 5 || COMMON.has(w[p]) || TAGGED.has(w[p]) || !/^[a-z]+$/.test(w[p])) continue;
    const near = Object.keys(BRANDS).filter((k) => !k.includes(" ") && k.length >= 5 && !COMMON.has(k)).map((k) => [nearEdit(w[p], k), k]).filter((x) => x[0] > 0).sort((x, y) => x[0] - y[0])[0];
    if (near && covered(BRANDS[near[1]])) claim(covered(BRANDS[near[1]]), p, 1, { word: near[1], typo: true, nm: named(BRANDS[near[1]]) });
  }
  if (table.size > 0) for (let p = 0; p < n; p++) {
    if (used.has(p) || taken(p) || !/^[a-z]{3,5}$/.test(w[p]) || COMMON.has(w[p]) || TAGGED.has(w[p]) || NEVER.has(w[p]) || NOT_A_NAME.has(w[p]) || !(SURE_ENDS.test(w[p - 1] || "") || slotted(w, p, 1, sure) || TOPIC_NEXT.has(w[p + 1] || "") || TOPIC_NEXT.has(w[p - 1] || ""))) continue;
    const turned = [...w[p]].slice(1).map((c, k) => w[p].slice(0, k) + c + w[p][k] + w[p].slice(k + 2)).find((x) => x !== w[p] && SLIPS.has(x) && covered(x.toUpperCase()));
    if (turned) claim(covered(turned.toUpperCase()), p, 1, { word: turned.toUpperCase(), typo: true, nm: named(turned.toUpperCase()) });
  }
  hits.sort((a, b) => a.i - b.i);
  return { hits, lost };
}
