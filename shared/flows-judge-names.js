const set = (text) => new Set(text.split(/\s+/).filter(Boolean));

export const CANDIDATES_MAX = 6;
export const TEXT_MAX = 600;
export const SHARED_MAX = 3;

export const HOW = Object.freeze(["cash", "name", "feed", "alias", "ticker", "word"]);

const SUFFIX = set("inc incorporated corp corporation co company companies ltd limited llc llp lp plc nv sa se ag ab asa spa oyj pbc group holdings holding hldg class series common ordinary stock share shares adr ads american depositary trust etf new and of association");

const PLAIN = set("a about above academy ace acre action active add advance advanced after again air all alliance ally alpha alto america american an anchor and any apart apex apollo applied are arch arm arrow as ascent assured at atlas atomic aurora automatic avenue back balance ball banc bank bar basic bath be beacon best beta better beyond big birch black block bloom blue bold bolt booking boot boston bow box brand brave bridge bright brighthouse british broad brown build builders bullish burlington butterfly by calm canadian canopy canyon cap capital cardinal carbon care carnival carrier cascade case cash catalyst cedar centre center century chart charter chase check chime choice church cipher circle citizens city class clean clear cliff cloud coast coherent colony columbia comfort common compass conduit consolidated constellation consumer continental copper core corner corporate cosmos cover crane credit crescent crest cross crown crystal cypress dana dark data dawn day deep delta denali design designer devon diamond digital direct discover diversified dollar dominion dorian dot dragon dream driven drop duke dutch dynamic eagle earth east eastern easy echo eclipse edge edison edwards electric element elevate emerald empire employers energy engine enterprise enviro equity essential ever evergreen everest exact excel exchange expand express extra extreme fair falcon family farmers fast federal fidelity fifth figure fire first five flagship flex floor flow fluent flutter focus force ford forest fortune forward four foundation fox franklin freedom fresh frontier full fusion future galaxy gap gas gate gaming general genesis genius genuine german global globe gold golden good graham grand granite graphic great green grid ground growth guardian gulf happen harbor hard harmony harvest health heart hello heritage hidden high hilton hinge home honest horizon host hot house hub huntington icon ideal impact independence independent index indian industrial infinity ingersoll innovative inspire instant insight integral interactive interface international internet into invitation iron island it jack journey just key keystone kind king kingdom knight lake land landmark lattice launch legacy lemonade level liberty life lifeway light limestone lincoln lion liquid live local logic long low loyal lumen macro madison magic magna magnolia main manhattan marathon marine market markets marriott martin match matador maxim maximum mercury meridian merit meta metro metropolitan micro mid middle midland midwest mirror mission mister mobile model modern momentum monday monster moon mosaic mountain mr my nation national natural navigator net new news next nice noble nordic north northern northwest norwegian nova now o oak ocean of old olympic omega omni on one online open optical optimum option options oracle orange orbit orchid orient origin orion oscar outfront over owl pacific packaging palm palo pan paramount park partners path patriot pay peak pearl penguin peoples perpetua phoenix physicians pilot pinnacle pioneer pivot plains planet plug plus point polaris pool popular porch portland post power praxis precision preferred premier prime principal prism private pro proof progress progressive propel prosperity protective proto provident prudential public pulse pure quad quality quanta quantum quest rally range rapid rare raven raw ready real realty red reform regal regional regions relay reliance rent repay republic research reserve resolute resource resources response restaurant revolution rich ridge right rise rising river roads robert robin rock rocket roots rose ross royal rush safe safety sage saint salt santa sapphire savers scholar science scientific seaboard seal select self sensor sentinel service shake sharp shell shift shoe shore show signal signature silver simon simply simmons single site six sky smart smith snap snow social solar solid solstice sonic source south southern southwest space spectrum spire spirit sprint sprouts square standard star starwood state steel stellar sterling steven stock stone strategic strategy stream strive strong structure summit sun sunrise super superior supply surgery sutro sweet swift sylvan sync systems target teacher team tech technology temple tempus texas the third thunder tidal tide titan toast today together toll top total touchstone tower town tractor trade trading trans travel treasure tree trident trinity triple triumph true trust turning twin twist two uber ultra under unified union unique unit united unity universal up upbeat uranium urban us usa value vector venture verde veritas vertical vertex vestis viking village virtual virtus visa vision vista vital voyager wabash walker warrior washington waste water wave wayfair wealth weather welcome well wells west western wheel white whole wide wild williams wind window wing winter wireless wolf wonder wood woodward work workday world worthy x yellow york young your zero zone zoom");

const PLACES = set("africa alabama alaska alberta arizona arkansas asia atlanta australia austin beijing berlin bermuda boston brazil britain british california canada carolina chicago china cleveland colorado columbus connecticut dakota dallas delaware denver detroit dublin europe florida france frankfurt georgia germany hawaii houston idaho illinois india indiana iowa israel italy japan kansas kentucky korea london louisiana maine maryland massachusetts mexico miami michigan minnesota mississippi missouri montana nebraska nevada jersey hampshire ohio oklahoma ontario oregon paris pennsylvania philadelphia phoenix pittsburgh portland quebec rhode russia scotland seattle singapore spain sweden switzerland taiwan tennessee texas tokyo toronto turkey utah vermont virginia wales washington wisconsin wyoming zurich");

export const COMPANY_ALIASES = Object.freeze({
  google: "GOOGL", youtube: "GOOGL", waymo: "GOOGL", deepmind: "GOOGL", meta: "META", facebook: "META", instagram: "META", whatsapp: "META",
  linkedin: "MSFT", github: "MSFT", aws: "AMZN", spacex: "SPCX", starlink: "SPCX", lilly: "LLY", bofa: "BAC", citi: "C", citibank: "C",
  "jp morgan": "JPM", "j p morgan": "JPM", "p and g": "PG", "j and j": "JNJ", coke: "KO", "coca cola": "KO", pepsi: "PEP", exxon: "XOM", microstrategy: "MSTR",
  hp: "HPQ", "bny mellon": "BNY", "bank of new york": "BNY", raytheon: "RTX", "hewlett packard": "HPE", "ge aerospace": "GE", "ge vernova": "GEV", vernova: "GEV",
  "ge healthcare": "GEHC", "berkshire hathaway": "BRKB", berkshire: "BRKB", square: "XYZ", "cash app": "XYZ", tiktok: null, ulta: "ULTA", smucker: "SJM", "norwegian cruise": "NCLH", "t rowe": "TROW",
  "ralph lauren": null, robinhood: "HOOD", zions: "ZION", "formula one": "FWONK", "live nation": "LYV", ticketmaster: "LYV", "u s bank": "USB", "us bank": "USB", cvs: "CVS", aetna: "CVS", optum: "UNH", "s and p global": null,
  uber: "UBER", ford: "F", disney: "DIS", hulu: "DIS", espn: "DIS", "at and t": "T", "t mobile": "TMUS", "3m": "MMM", delta: "DAL", "united airlines": "UAL", "southwest airlines": "LUV", "american airlines": "AAL", "alaska air": "ALK",
  schwab: "SCHW", amex: "AXP", "american express": "AXP", "palo alto": "PANW", vertex: "VRTX", "super micro": "SMCI", supermicro: "SMCI", zoom: "ZM", "constellation energy": "CEG", "constellation brands": "STZ",
  apollo: "APO", marriott: "MAR", hilton: "HLT", "royal caribbean": "RCL", carnival: "CCL", "boston scientific": "BSX", "texas instruments": "TXN", "applied materials": "AMAT", "western digital": "WDC", "wells fargo": "WFC",
  "union pacific": "UNP", "general dynamics": "GD", "duke energy": "DUK", "capital one": "COF", "waste management": "WM", monster: "MNST", "energy transfer": "ET", "bloom energy": "BE", "ross stores": "ROST", tjx: "TJX", "t j maxx": "TJX", "tj maxx": "TJX",
  "first solar": "FSLR", "kraft heinz": "KHC", "dollar general": "DG", "dollar tree": "DLTR", "burger king": "QSR", "tim hortons": "QSR", "pg and e": "PCG", unity: "U", "best buy": "BBY", chase: "JPM", "dr horton": "DHI", "d r horton": "DHI",
  "lockheed": "LMT", "northrop": "NOC", "morgan stanley": "MS", "goldman": "GS", "wall street journal": null, "conocophillips": "COP", "conoco": "COP", "novo nordisk": "NVO", "novo": "NVO", "ollie s": "OLLI", "bitmine": "BMNR", "ast spacemobile": "ASTS",
});

export const NOT_TICKERS = set("A I A\u0049 US UK EU UN IT ON ALL NOW CEO CFO COO CTO IPO SEC FDA FCC FTC DOJ DOE EPA IRS GDP CPI PPI PCE PMI ISM ECB BOE BOJ FOMC FED PM AM ET EST GMT UTC USD EUR GBP JPY CNY ETF ETFS EPS EV EVS LNG LLP LLC INC CORP LTD PLC AG SA NV TV PC HR PR QA Q1 Q2 Q3 Q4 H1 H2 FY YTD YOY QOQ EST PREV BLN MLN WSJ NYT FT BBG RTRS CNBC CNN BBC NBC CBS ABC AP AFP IFX OFAC OPEC NATO WHO WTO IMF AND THE FOR ARE SO GO DO OR AN BE AS BY NEXT NEW RUN");

export const SERIES = Object.freeze({
  DOW: (text) => !/\bDow (?:Inc|Chemical)\b/i.test(text),
  BKR: (text) => /\brig count\b/i.test(text),
  ADP: (text) => /\bADP\b.{0,40}\b(?:employment|payrolls?|jobs|hiring)\b/i.test(text),
  SPGI: (text) => /\bPMI\b/i.test(text),
  MSCI: (text) => /\bMSCI\b.{0,40}\b(?:index|indexes|indices)\b/i.test(text),
  NDAQ: (text) => /\bNasdaq(?:[- ]?100|\s+(?:composite|futures?|index))\b/i.test(text),
  CBOE: (text) => /\bCboe volatility index\b/i.test(text),
  BLSH: (text) => /\bbullish\s+(?:moves?|bets?|calls?|puts?|options?|outlook|trend|signals?|run|case|view|tone|momentum|reversal|breakout|on)\b|\b(?:turns?|turned|more|most|very|stays?|is|are)\s+bullish\b/i.test(text),
});

export const nameFold = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")
  .replace(/['\u2019\u02bc`]s(?![a-z])/gi, "").replace(/['\u2019\u02bc`]/g, "");

export function wordsOf(text) {
  const out = [];
  for (const m of nameFold(text).matchAll(/[\p{L}\p{N}]+|&/gu)) {
    const raw = m[0];
    out.push({ w: raw === "&" ? "and" : raw.toLowerCase(), cap: raw === "&" || /[\p{Lu}\p{N}]/u.test(raw), at: m.index });
  }
  return out;
}

export function nameWords(nm) {
  const w = wordsOf(nm).map((x) => x.w);
  if (w[0] === "the" && w.length > 1) w.shift();
  while (w.length > 1 && (SUFFIX.has(w[w.length - 1]) || w[w.length - 1].length === 1) && w[w.length - 2] !== "and") w.pop();
  if (w.length > 1 && w[w.length - 1] === "com") w.pop();
  return w;
}

const laterClass = (a, b) => (a.length !== b.length ? (a.length > b.length ? a : b) : a > b ? a : b);

export function nameTable(body, sectors = null) {
  const t = body && Array.isArray(body.t) ? body.t : [], nm = body && Array.isArray(body.nm) ? body.nm : [];
  const at = new Set(), first = new Map(), said = new Map(), twin = new Map(), whole = new Map();
  t.forEach((ticker, i) => {
    if (typeof ticker !== "string" || !ticker) return;
    at.add(ticker);
    said.set(ticker, typeof nm[i] === "string" && nm[i].trim() ? nm[i].trim() : null);
    const words = said.get(ticker) ? nameWords(said.get(ticker)) : [];
    if (!words.length) return;
    const key = words.join(" "), held = whole.get(key);
    if (held !== undefined) {
      const keep = laterClass(held, ticker), drop = keep === held ? ticker : held;
      twin.set(drop, keep);
      whole.set(key, keep);
      if (keep === held) return;
      first.get(words[0]).find((c) => c.t === held).t = ticker;
      return;
    }
    whole.set(key, ticker);
    if (!first.has(words[0])) first.set(words[0], []);
    first.get(words[0]).push({ t: ticker, words });
  });
  for (const [from, to] of twin) if (twin.has(to)) twin.set(from, twin.get(to));
  return { at, first, said, twin, sec: sectors instanceof Map ? sectors : new Map(), size: at.size };
}

export const foundBy = (table) => [...table.first.values()].flat().map((c) => c.t).sort();

export const EMPTY_NAMES = Object.freeze({ at: new Set(), first: new Map(), said: new Map(), twin: new Map(), sec: new Map(), size: 0 });

const isPlain = (w) => PLAIN.has(w) || PLACES.has(w) || w.length < 3 || /^\d+$/.test(w);

export const shouted = (text) => {
  const letters = String(text).match(/\p{L}/gu) || [];
  return letters.length > 8 && letters.filter((c) => c !== c.toLowerCase()).length / letters.length > 0.85;
};

function aliasAt(table, seq, p) {
  for (let n = Math.min(3, seq.length - p); n >= 1; n--) {
    const key = seq.slice(p, p + n).map((x) => x.w).join(" ");
    if (!Object.hasOwn(COMPANY_ALIASES, key)) continue;
    const t = COMPANY_ALIASES[key];
    return t !== null && table.at.has(t) && seq.slice(p, p + n).some((x) => x.cap) ? { t, n } : null;
  }
  return null;
}

function companiesAt(table, seq, p) {
  const list = table.first.get(seq[p].w);
  if (!list) return null;
  let best = 0;
  const hits = [];
  for (const c of list) {
    let n = 0;
    while (n < c.words.length && p + n < seq.length && c.words[n] === seq[p + n].w && (seq[p + n].cap || n > 0 && SUFFIX.has(c.words[n]))) n++;
    if (n === 0) continue;
    hits.push({ t: c.t, n, whole: n === c.words.length, words: c.words });
    best = Math.max(best, n);
  }
  let kept = hits.filter((h) => h.n === best);
  const oneWord = best === 1 && kept.some((h) => h.whole && h.words[0].length > 2);
  if (best > 1 && kept.some((h) => h.whole)) kept = kept.filter((h) => h.whole);
  if (!oneWord) kept = kept.filter((h) => h.whole ? !(h.n === 1 && h.words[0].length < 3) : h.words.slice(0, h.n).some((w) => !isPlain(w)));
  if (!kept.length || kept.length > SHARED_MAX) return null;
  const sure = best > 1 ? kept.some((h) => h.words.slice(0, h.n).some((w) => !isPlain(w))) || kept[0].whole : !isPlain(seq[p].w);
  const told = kept.length > 1 ? kept.filter((h) => saysMore(h.words.slice(h.n), seq, p, best)) : kept;
  if (kept.length > 1 && told.length === 1) return { list: [told[0].t], n: best, how: "name" };
  return { list: kept.map((h) => h.t), n: best, how: sure && kept.length === 1 ? "name" : "word" };
}

function saysMore(rest, seq, p, n) {
  const words = rest.filter((w) => !SUFFIX.has(w) && w.length > 2);
  return words.some((w) => seq.some((x, i) => (i < p || i >= p + n) && x.w === w));
}

const TICKER_TOKEN = /(?<![\p{L}\p{N}$.&'\u2019@#/-])(\$?)([A-Z][A-Z0-9]{0,5}(?:[.][A-Z])?)(?![\p{L}\p{N}&'\u2019/]|-[\p{L}\p{N}]|\.[\p{L}\p{N}])/gu;

const RATES = set("cuts cut lifts lift raises raise trims trim lowers lower boosts boost hikes hike upgrades upgrade downgrades downgrade initiates initiate starts start resumes resume reiterates reiterate keeps keep maintains maintain affirms affirm sees see ups");
const RATING = /\b(?:price (?:targets?|objectives?)|targets? (?:to|on|for)|buy|sell|hold|neutral|overweight|underweight|outperform|underperform|equal[- ]weight|ratings?|coverage|upgrades?|downgrades?)\b|\btarget to \$/i;

function isHouse(text, seq, p, n, sector) {
  if (sector !== "Financial Services" || !RATING.test(text)) return false;
  const after = seq[p + n], before = seq[p - 1];
  return Boolean(after && RATES.has(after.w)) || Boolean(before && !after && (before.w === "at" || before.w === "by" || before.w === "from"));
}

export function candidates(headline, given, table = EMPTY_NAMES, max = CANDIDATES_MAX) {
  const text = typeof headline === "string" ? headline.slice(0, TEXT_MAX) : "";
  const found = new Map(), houses = new Set();
  const put = (ticker, how, at, one = null) => {
    if (!table.at.has(ticker) || how !== "cash" && Object.hasOwn(SERIES, ticker) && SERIES[ticker](text)) return;
    const t = table.twin.get(ticker) || ticker;
    const rank = HOW.indexOf(how), held = found.get(t);
    if (!held || rank < held.rank) found.set(t, { t, how, rank, at: held ? Math.min(held.at, at) : at, one: held && held.one === null ? null : one });
    else if (one === null) held.one = null;
  };
  const loud = shouted(text);
  const seq = wordsOf(text);
  for (let p = 0; p < seq.length; p++) {
    if (!seq[p].cap) continue;
    const alias = aliasAt(table, seq, p);
    const hit = companiesAt(table, seq, p);
    if (hit && (!alias || hit.n >= alias.n)) {
      for (const t of hit.list) {
        put(t, hit.how, seq[p].at, hit.list.length > 1 ? seq[p].at : null);
        if (isHouse(text, seq, p, hit.n, table.sec.get(t))) houses.add(t);
      }
      if (hit.how === "name" || hit.n > 1) p += hit.n - 1;
    } else if (alias) {
      put(alias.t, "alias", seq[p].at);
      if (isHouse(text, seq, p, alias.n, table.sec.get(alias.t))) houses.add(alias.t);
      p += alias.n - 1;
    }
  }
  for (const m of text.matchAll(TICKER_TOKEN)) {
    const ticker = m[2].replace(".", "");
    const wrapped = text[m.index - 1] === "(" && text[m.index + m[0].length] === ")";
    if (m[1] || wrapped && ticker.length > 1) { put(ticker, "cash", m.index); continue; }
    if (loud || ticker.length < 2 || NOT_TICKERS.has(ticker)) continue;
    put(ticker, "ticker", m.index);
  }
  (Array.isArray(given) ? given : []).forEach((t, i) => {
    if (typeof t === "string") put(t.trim().toUpperCase(), "feed", TEXT_MAX + i);
  });
  return [...found.values()].sort((a, b) => a.rank - b.rank || a.at - b.at).slice(0, max)
    .map(({ t, how, one }) => ({ t, nm: table.said.get(t) || null, sec: table.sec.get(t) || null, how, ...(one === null ? {} : { one }), ...(houses.has(t) ? { house: true } : {}) }));
}

export function mayName(headline, given, table = EMPTY_NAMES) {
  const out = new Set(candidates(headline, given, table, Infinity).map((c) => c.t));
  for (const x of wordsOf(String(headline ?? "").slice(0, TEXT_MAX))) if (x.cap && x.w.length > 1) for (const c of table.first.get(x.w) || []) out.add(c.t);
  return [...out];
}

const SHARE_WORDS = /[,.]?\s+(?:class\s+[a-c]\b.*|common\s+(?:stock|shares?).*|ordinary\s+shares?.*|american\s+depositary.*|series\s+[a-z]\b.*)$/i;

export function legalName(nm, ticker) {
  if (typeof nm !== "string" || !nm.trim()) return ticker;
  return nm.trim().replace(SHARE_WORDS, "").trim() || nm.trim();
}

export function plainName(nm, ticker) {
  if (typeof nm !== "string" || !nm.trim()) return ticker;
  const cut = nm.replace(SHARE_WORDS, "")
    .replace(/[,]?\s+(?:inc|incorporated|corp|corporation|co|company|ltd|limited|llc|plc|n\.?v|s\.?a|ag|pbc|oyj|lp)\.?$/i, "").replace(/^the\s+/i, "").replace(/[\s,.]+$/, "");
  return cut || nm.trim();
}
