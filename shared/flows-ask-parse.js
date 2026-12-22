import { ALIASES, fold } from "./flows-bar-rank.js";
import { addSessions, covered, nextSession } from "./flows-calendar.js";
import { FLOOR_FUNDS } from "./flows-floor-funds.js";

export const PARSE = Object.freeze({ tickers: 4, words: 60, text: 400, lost: 3 });
export const STAND_IN = Object.freeze({ SPX: "SPY", SPXW: "SPY", XSP: "SPY", NDX: "QQQ", NDXP: "QQQ", RUT: "IWM", RUTW: "IWM", MRUT: "IWM", DJX: "DIA", VIX: "SPY" });

const set = (text) => new Set(text.split(/\s+/).filter(Boolean));

export const NOT_TICKERS = new Set(["IV", "OI", "ETF", "ETFS", "RSI", "ATR", "ADX", "GEX", "VRP", "DTE", "ITM", "OTM", "ATM", "CPI", "GDP", "FOMC", "EPS", "PE", "YTD", "IPO", "AI", "USD", "US", "VS", "PM", "AM", "ET", "UTC", "TRT", "CEO", "CFO", "SEC", "FED", "FAQ", "OK", "TA", "IV30", "PCE", "PPI", "FDA", "RV", "FX", "UK", "EU"]);

const COMMON = set("a about above abs ace act add after again age ago ahead ai air all almost also am american amp an and angle ant any anyone app apps are arm around art as ask at atm atr away back bad ball band bank banks be bear bearish beat been before being below best bet better beyond big bigger biggest bill bit block blue book both box brown bull bullish but buy buying by cake call calls can cap car care case cash cat cede change cheap check chip chips close closed code cost could cut cuts data date day days deal dealer dealers dec deck delta did do doc does down drop dte due each earn early eat economy edge end energy enough etf etfs eu even ever every ex expect expiry eye face fact fall fast fda fed feel few fig find fine first five flat flex flow flows fly fomc for form four free fresh friday from fun fund funds future fx gain gains gamma gap gas gdp get give global go going gold good got grab great group grow had has have he head hear her here high higher him his hit hold home hood hot hour how i if in inch index into iot ipo is it item its iv iv30 jan job jobs june just keep key know land large last late lead lean least less let level levels life light like line link list lite live long look love low lower lunar lunch lung mad made main make man many mar march mark market may me mean might mind mod model moment monday money month months moon more most move moved moves much must my name names near need net never new news next night nine no none nor not note now of off office oi oil ok old on one only open option options or order otm our out over own pace pair part past path pattern pay pe peer peers pen people per pick pin place plan play plug pm point pool poor pop post power ppi pre price prices prime print pull pure put puts quick quiet race rally range rank rate rates ratio read real red rent rest rich right rise risk road rock roll room rose row rsi rule run rv safe sales same saw say says scale sea sec see sell selling sent set seven shake shares she shop short should show side sign silver since six size skew sky slow small smile snap snow so soft some son soon spend spot spread star start stay step still stock stocks stop strong such sun super swing ta take talk tap target team tech tell ten term test than that the their them then there these they thing think this three ticker tide tile time times to today too top touch trade trades trading tree trend true trust try turn tuesday two uk under unity until up us usd use used using utc value vega very via view vol volume vrp vs wait wall walls want war was watch wave way we week weeks well went were wet what when where which while who whose why wide will win wing wise with wolf wood word work world worth would x year years yes yet you young your ytd");

const SPOKEN = set("gold silver oil");

const SUFFIX = set("inc corp corporation co company companies ltd limited plc nv sa se ag ab asa spa group holdings holding class adr ads lp llc trust etf fund shares common stock new");

const nameWords = (nm) => {
  const w = fold(nm).replace(/\./g, " ").split(" ").filter(Boolean);
  if (w[0] === "the" && w.length > 1) w.shift();
  while (w.length > 1 && (SUFFIX.has(w[w.length - 1]) || w[w.length - 1].length === 1)) w.pop();
  return w;
};

export function nameTable(body) {
  const t = body && Array.isArray(body.t) ? body.t : [], nm = body && Array.isArray(body.nm) ? body.nm : [];
  const at = new Set(), first = new Map(), said = new Map();
  t.forEach((ticker, i) => {
    if (typeof ticker !== "string") return;
    at.add(ticker);
    const words = typeof nm[i] === "string" ? nameWords(nm[i]) : [];
    said.set(ticker, typeof nm[i] === "string" ? nm[i] : null);
    if (!words.length) return;
    if (!first.has(words[0])) first.set(words[0], []);
    first.get(words[0]).push({ t: ticker, words });
  });
  return { at, first, said, size: at.size };
}

export const EMPTY_TABLE = Object.freeze({ at: new Set(), first: new Map(), said: new Map(), size: 0 });

const FUNDS = new Set([...FLOOR_FUNDS.funds, ...FLOOR_FUNDS.etf, ...Object.entries(FLOOR_FUNDS.other).filter(([k]) => k !== "Index options").flatMap(([, v]) => v)]);
const listed = (table, up, subject = null) => [up, up.replace(/[.\-/]/g, "")].find((t) => table.at.has(t) || FUNDS.has(t) || t === subject) || (table.size === 0 ? up : null);

function companyAt(table, words, p) {
  for (let n = Math.min(3, words.length - p); n >= 1; n--) {
    const key = words.slice(p, p + n).join(" ");
    if (Object.hasOwn(ALIASES, key) && (n > 1 || !COMMON.has(key) || SPOKEN.has(key)) && (table.at.has(ALIASES[key]) || (table.size > 0 && FUNDS.has(ALIASES[key])))) return { t: ALIASES[key], n, alias: key };
  }
  const list = table.first.get(words[p]);
  if (!list) return null;
  let best = null;
  for (const c of list) {
    let n = 0;
    while (n < c.words.length && p + n < words.length && c.words[n] === words[p + n]) n++;
    const whole = n === c.words.length;
    if (!best || n > best.n || (n === best.n && whole && !best.whole)) best = { t: c.t, n, whole };
  }
  if (best.n >= 2) return best;
  return list.length === 1 && words[p].length >= 4 && !COMMON.has(words[p]) ? best : null;
}

export function tickersOf(question, table = EMPTY_TABLE, subject = null) {
  const text = String(question || "").slice(0, PARSE.text), shouted = !/[a-z]/.test(text);
  const raw = text.split(/\s+/).filter(Boolean).slice(0, PARSE.words), out = [], alias = [];
  const plain = raw.map((x) => x.replace(/^[^\w$]+|[^\w]+$/g, "").replace(/['\u2019]s$/i, "")), words = plain.map((x) => fold(x).replace(/\./g, " ").trim());
  const flat = words.flatMap((w, i) => w.split(" ").filter(Boolean).map((x) => [x, i])), seq = flat.map((x) => x[0]);
  const take = (t, i) => { if (t && !out.some((x) => x.t === t)) out.push({ t, i }); };
  const lost = [];
  const named = (up, i, sure) => {
    const t = listed(table, up, subject), by = t || !Object.hasOwn(STAND_IN, up) ? null : listed(table, STAND_IN[up]);
    take(t || by, i);
    if (!t && (sure || by) && lost.length < PARSE.lost && !lost.some((x) => x.t === up)) lost.push({ t: up, by, i });
  };
  const used = new Set();
  for (let p = 0; p < seq.length; p++) {
    const hit = companyAt(table, seq, p);
    if (!hit) continue;
    for (let k = 0; k < hit.n; k++) used.add(flat[p + k][1]);
    take(hit.t, flat[p][1]);
    if (hit.alias) alias.push(hit.alias);
    p += hit.n - 1;
  }
  plain.forEach((x, i) => {
    if (used.has(i) || !x) return;
    const cash = x.startsWith("$"), body = x.replace(/^\$/, ""), up = body.toUpperCase();
    if (!/^[A-Z][A-Z0-9]{0,5}(?:[.\-/][A-Z]{1,2})?$/.test(up)) return;
    if (cash) { named(up, i, true); return; }
    if (up.length < 2 || NOT_TICKERS.has(up)) return;
    if (body === up && !shouted) { named(up, i, up.length >= 3 && !COMMON.has(body.toLowerCase())); return; }
    if (table.size && !COMMON.has(body.toLowerCase())) named(up, i, false);
  });
  const read = new Set(out.concat(lost).map((x) => x.i));
  return { tickers: out.sort((a, b) => a.i - b.i).slice(0, PARSE.tickers).map((x) => x.t), alias, lost: lost.map((x) => ({ t: x.t, by: x.by })), left: words.filter((w, i) => w && !used.has(i) && !read.has(i)) };
}

export function lostSaid(lost) {
  const gone = (Array.isArray(lost) ? lost : []).filter((x) => x && typeof x.t === "string"), by = gone.filter((x) => x.by), names = gone.map((x) => x.t);
  if (!gone.length) return null;
  const list = names.length < 2 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  return list + (names.length < 2 ? " is" : " are") + " not among the names the site covers." + by.map((x) => " " + x.by + " stands in" + (names.length < 2 ? "." : " for " + x.t + ".")).join("");
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH_RE = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const DAY = 864e5;
const real = (y, m, d) => { const t = Date.UTC(y, m - 1, d), x = new Date(t); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? iso(t) : null; };
const monthEnd = (y, m) => iso(Date.UTC(y, m, 0));
const monthOf = (word) => MONTHS.findIndex((x) => x.startsWith(word.slice(0, 3).toLowerCase())) + 1;

export function thirdFriday(y, m) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return iso(Date.UTC(y, m - 1, 1 + ((5 - first + 7) % 7) + 14));
}

const monthWindow = (y, m, today) => ({ kind: "month", from: real(y, m, 1) < today ? today : real(y, m, 1), to: monthEnd(y, m), aim: thirdFriday(y, m) });
const dayWindow = (d) => ({ kind: "day", from: d, to: d, aim: d });
const span = (from, to, kind) => ({ kind, from, to, aim: to });

export function dateOf(question, today) {
  if (typeof today !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const q = String(question || "").toLowerCase().slice(0, PARSE.text), Y = Number(today.slice(0, 4)), M = Number(today.slice(5, 7)), now = Date.parse(today + "T00:00:00Z");
  let m = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(q);
  if (m) { const d = real(Number(m[1]), Number(m[2]), Number(m[3])); return d ? { ...dayWindow(d), text: m[0] } : null; }
  const dated = new RegExp("\\b(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(" + MONTH_RE + ")|(" + MONTH_RE + ")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d))(?:,?\\s+(20\\d{2}))?\\b").exec(q);
  if (dated) {
    const mo = monthOf(dated[2] || dated[3]), d = Number(dated[1] || dated[4]);
    let y = dated[5] ? Number(dated[5]) : Y;
    if (!dated[5] && real(y, mo, d) !== null && real(y, mo, d) < today) y += 1;
    const day = real(y, mo, d);
    if (day) return { ...dayWindow(day), text: dated[0] };
  }
  const month = new RegExp("\\b(" + MONTH_RE + ")(?:,?\\s+(20\\d{2}))?\\b", "g");
  for (const hit of q.matchAll(month)) {
    if (hit[1] === "may" && !/\b(?:in|by|before|after|until|of|end|next|this|late|early|mid)\s*$/.test(q.slice(0, hit.index)) && !hit[2]) continue;
    if (hit[1] === "mar" || hit[1] === "march" && !/\b(?:in|by|before|after|until|of|end|next|this|late|early|mid)\s*$/.test(q.slice(0, hit.index)) && !hit[2]) continue;
    const mo = monthOf(hit[1]);
    let y = hit[2] ? Number(hit[2]) : Y;
    if (!hit[2] && monthEnd(y, mo) < today) y += 1;
    return { ...monthWindow(y, mo, today), text: hit[0] };
  }
  m = /\b(?:in|within|over|next|coming)\s+(?:the\s+next\s+)?(\d{1,3}|a|one|two|three|four|five|six)\s+(day|week|month|session)s?\b/.exec(q);
  if (m) {
    const n = Number(m[1]) || { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }[m[1]] || 0;
    if (n > 0) {
      const to = m[2] === "session" ? (covered(today) ? addSessions(today, n) : null) : iso(now + n * { day: 1, week: 7, month: 30 }[m[2]] * DAY);
      if (to) return { ...span(today, to, "span"), text: m[0] };
    }
  }
  if (/\btomorrow\b/.test(q)) { const d = covered(today) ? nextSession(today) : null; if (d) return { ...dayWindow(d), text: "tomorrow" }; }
  const wd = new Date(now).getUTCDay();
  if (/\bnext week\b/.test(q)) return { ...span(iso(now + ((8 - wd) % 7 || 7) * DAY), iso(now + ((8 - wd) % 7 || 7) * DAY + 4 * DAY), "week"), text: "next week" };
  if (/\b(?:this week|end of (?:the )?week)\b/.test(q)) return { ...span(today, iso(now + Math.max(0, 5 - wd) * DAY), "week"), text: "this week" };
  if (/\bnext month\b/.test(q)) return { ...monthWindow(M === 12 ? Y + 1 : Y, M === 12 ? 1 : M + 1, today), text: "next month" };
  if (/\b(?:this month|end of (?:the )?month|month[- ]end)\b/.test(q)) return { ...monthWindow(Y, M, today), text: "this month" };
  if (/\b(?:this year|year[- ]end|end of (?:the )?year)\b/.test(q)) return { ...span(today, Y + "-12-31", "span"), text: "year end" };
  const day = WEEKDAYS.findIndex((x) => new RegExp("\\b" + x + "\\b").test(q));
  if (day >= 0) return { ...dayWindow(iso(now + (((day - wd + 7) % 7) || 7) * DAY)), text: WEEKDAYS[day] };
  return null;
}

const UP = set("above over beyond past exceed exceeds exceeding cross crosses crossing top tops topping reach reaches reaching hit hits hitting higher least");
const DOWN = set("below under beneath lower fall falls falling drop drops dropping sink sinks");
const NEAR = set("at to near than than. is be close closes closing finish finishes finishing end ends ending touch touches touching strike level price target of");
const COUNTED = /^(?:top|bottom|first|last|largest|biggest|smallest|best|worst|number|no|rank)$/;
const UNIT = /^(?:%|percent|pct|points?|pts|bps?|d|days?|sessions?|weeks?|months?|years?|yrs?|names?|stocks?|x|times|minutes?|mins?|hours?|shares?|contracts?|delta|dte|largest|biggest|highest|lowest|most|top|typical|standard|sigma|sd|tickers?|things?|bn|billion|m|million|b|t|trillion|k)$/;
const MONTH_WORD = new RegExp("^(?:" + MONTH_RE + ")$");

export function priceOf(question, { chance = false } = {}) {
  const raw = String(question || "").toLowerCase().slice(0, PARSE.text).split(/\s+/).filter(Boolean);
  const bare = raw.map((w) => w.replace(/^[("'\u201c]+|[)"'\u201d?!;:,]+$/g, "").replace(/\.$/, ""));
  let price = null, dir = null;
  for (let i = 0; i < bare.length && price === null; i++) {
    const m = /^(\$?)(\d{1,3}(?:,\d{3})+|\d{1,6})(\.\d{1,4})?(\$?)$/.exec(bare[i]);
    if (!m) continue;
    const v = Number(m[2].replace(/,/g, "") + (m[3] || "")), cash = Boolean(m[1] || m[4]), next = bare[i + 1] || "", prev = bare[i - 1] || "", prev2 = bare[i - 2] || "";
    if (!(v > 0) || UNIT.test(next) || (!cash && COUNTED.test(prev))) continue;
    const dated = MONTH_WORD.test(prev.replace(/\.$/, "")) || MONTH_WORD.test(next) || next === "of" && MONTH_WORD.test(bare[i + 2] || "");
    if (!cash && dated && Number.isInteger(v) && v <= 31) continue;
    if (!cash && !m[3] && v >= 2020 && v <= 2040 && (dated || /^(?:in|by|of|before|until|year)$/.test(prev))) continue;
    const near = [prev, prev2].some((w) => UP.has(w) || DOWN.has(w) || NEAR.has(w));
    if (!cash && next !== "dollars" && !near && !chance) continue;
    price = v;
  }
  if (price !== null) for (const w of bare) { if (DOWN.has(w)) { dir = "below"; break; } if (UP.has(w)) { dir = "above"; break; } }
  return price === null ? null : { price, dir: dir || "above" };
}

const FALLING = /\b(?:drop\w*|fall\w*|fell|down|lower|los\w*|slid\w*|sink\w*|declin\w*|crash\w*|below|under|decreas\w*|minus)\b/;
const RISING = /\b(?:gain\w*|rise\w*|rising|rose|up|higher|rall\w*|jump\w*|climb\w*|above|increas\w*|plus)\b/;

export function moveOf(question) {
  const q = String(question || "").toLowerCase().slice(0, PARSE.text), m = /([+\u2212-]?)\s?(\d{1,3}(?:\.\d{1,2})?)\s?(?:%|percent\b|pct\b)/.exec(q);
  if (!m) return null;
  const v = Number(m[2]) / 100, down = m[1] === "-" || m[1] === "\u2212" || (FALLING.test(q) && !RISING.test(q)), up = m[1] === "+" || RISING.test(q);
  if (!(v > 0) || v >= 1 || (!down && !up)) return null;
  return { move: down ? -v : v, dir: down ? "below" : "above" };
}

export const SECTOR_NAMES = Object.freeze(["Technology", "Communication Services", "Consumer Cyclical", "Consumer Defensive", "Financial Services", "Healthcare", "Industrials", "Energy", "Basic Materials", "Utilities", "Real Estate"]);
const SECTOR_WORDS = [
  ["Technology", /\b(?:tech|technology|software|semis?|semiconductors?|chip ?makers?|chips)\b/], ["Communication Services", /\b(?:communications?|telecoms?|media)\b/],
  ["Consumer Cyclical", /\b(?:cyclicals?|discretionary|retail(?:ers)?|autos?|automakers)\b/], ["Consumer Defensive", /\b(?:defensives?|staples)\b/],
  ["Financial Services", /\b(?:financials?|banks?|insurers?|brokers?)\b/], ["Healthcare", /\b(?:health ?care|biotechs?|pharmas?|pharmaceuticals?|drug ?makers?)\b/],
  ["Industrials", /\b(?:industrials?|airlines?|defen[cs]e stocks|railroads?)\b/], ["Energy", /\b(?:energy|oil|oils|gas producers?|drillers?)\b/],
  ["Basic Materials", /\b(?:materials|miners?|mining|chemicals?|metals?)\b/], ["Utilities", /\butilit(?:y|ies)\b/], ["Real Estate", /\b(?:real estate|reits?)\b/],
];

export const sectorOf = (question) => { const q = String(question || "").toLowerCase(); const hit = SECTOR_WORDS.find(([, re]) => re.test(q)); return hit ? hit[0] : null; };

const VOL = "(?:iv|ivs|implied|vols?|volatilit(?:y|ies)|options?|premiums?)";
const CHANGED = "(?:chang\\w*|jump\\w*|spik\\w*|rose|rising|rise|crush\\w*|collaps\\w*|fell|fall\\w*|drop\\w*)";
const SWING = "\\b" + VOL + "\\b.{0,20}\\b" + CHANGED + "\\b|\\b" + CHANGED + "\\b.{0,16}\\b(?:iv|implied|vol|volatility)\\b";
const MEASURE_WORDS = [
  ["si", /\b(?:short interest|short float|most shorted|heavily shorted|shorted|shorting|(?:is|are) short(?! gamma))\b/],
  ["ins3m", /\binsiders?\b/],
  ["gexAdv", /\b(?:dealers?'? gamma|gex|gamma exposure|(?:long|short) gamma)\b/],
  ["ivp", new RegExp("\\b" + VOL + " (?:percentiles?|rank)\\b|\\biv ?rank\\b")],
  ["vrp", /\b(?:implied|iv)\b.{0,24}\b(?:over|above|less|minus|against|versus|vs\.?)\b.{0,16}\brealis(?:ed)|\b(?:implied|iv)\b.{0,24}\b(?:over|above|less|minus|against|versus|vs\.?)\b.{0,16}\brealiz(?:ed)|\b(?:variance|volatility|vol) (?:risk )?premium\b/],
  ["rv20", /\breali[sz]ed\b/],
  ["ts", /\b(?:term (?:slope|structure)|inverted|backwardat\w+)\b/],
  ["dIv1w", new RegExp("(?:" + SWING + ").{0,24}\\bweek(?:ly)?\\b|\\b(?:one[- ]week|weekly) (?:" + VOL + ") chang")],
  ["dIv1d", new RegExp(SWING)],
  ["dDelta", /\b(?:flow|directional) delta\b/],
  ["sig", /\b(?:largest|biggest|widest|highest|smallest|lowest) (?:typical|ordinary) (?:day|daily move|move)s?\b/],
  ["im30", /\b(?:implied|expected|priced) (?:30[- ]day|one[- ]month|monthly) moves?\b/],
  ["im5", /\b(?:implied|expected|priced)(?: (?:\d{1,2}[- ]day|one[- ]week|weekly))? moves?\b/],
  ["tilt", /\b(?:flow tilt|tilt|call[- ]heavy|put[- ]heavy|bullish|bearish)\b/],
  ["rvol", /\b(?:relative volume|unusual volume|volume)\b/],
  ["rsi", /\b(?:rsi|overbought|oversold)\b/],
  ["mcap", /\b(?:market (?:cap|value)|(?:biggest|largest) (?:compan\w+|names|stocks))\b/],
  ["erq", /\b(?:beat|exceed\w*) (?:their|its) (?:implied|priced)\b/],
];
const LOW = /\b(?:low(?:est)?|cheap(?:est)?|least|smallest|bottom|quiet(?:est)?|oversold|put[- ]heavy|bearish|sell(?:ing|ers)?|sold|crush\w*|collaps\w*|fell|fall\w*|drop\w*|short gamma)\b/;
const RICH = /\b(?:expensive|rich(?:est)?|dear(?:est)?|overpriced|cheap(?:est)?|underpriced|inexpensive)\b/;

export function measureOf(question) {
  const q = String(question || "").toLowerCase(), low = LOW.test(q);
  for (const [key, re] of MEASURE_WORDS) if (re.test(q)) return { column: key, order: low ? "low" : "high", value: false };
  if (RICH.test(q) && new RegExp("\\b" + VOL + "\\b").test(q)) return { column: "vrp", order: low ? "low" : "high", value: true };
  if (/\b(?:iv|ivs|implied vol\w*|vols?|volatilit(?:y|ies)|volatile)\b/.test(q)) return { column: "iv30", order: low ? "low" : "high", value: false };
  return null;
}

const HAS = {
  compare: /\b(?:compare\w*|comparison|versus|vs\.?|against each other|side by side|or)\b/,
  chance: /\b(?:chances?|probabilit(?:y|ies)|odds|likel(?:y|ihood)|how likely|finish\w*|settle\w*|expir\w*|close[sd]?|end up)\b/,
  gamma: /\b(?:gamma|gex|dealers?|walls?|flip|max pain|pinn?(?:ed|ing)?|magnet)\b/,
  smile: /\b(?:smiles?|skew\w*|surface|wings?|risk reversals?|butterfl(?:y|ies))\b/,
  vol: /\b(?:iv|vix|implied|vols?|volatilit(?:y|ies)|options? (?:rich|cheap|expensive)|premium (?:rich|cheap|expensive)|rich|cheap|expensive|realis\w+|realiz\w+|cone|term structure)\b/,
  partners: /\b(?:moves? with|move together|moves together|correlat\w*|related|relations?|peers?|similar|track\w*|follows?|partners?|sympathy)\b/,
  reports: /\b(?:reports?|reporting|earnings|results)\b/,
  moves: /\b(?:moved?|movers?|moves|moving|jump\w*|fell|fall\w*|falling|dropp?\w*|rose|rall\w*|gain\w*|los(?:t|ers?|ing)|outliers?|typical day|biggest moves?)\b/,
  unusual: /\b(?:unusual|flag\w*|sweeps?|blocks?|whales?|flow|flows|premium|orders?|bought|buying|sold|selling|calls?|puts?|bets?|trades?)\b/,
  events: /\b(?:macro|cpi|pce|ppi|inflation|payrolls?|jobs report|jobless|fomc|fed|economic|releases?|fda|pdufa|drug\w*|catalysts?|trials?|calendar)\b/,
  drug: /\b(?:fda|pdufa|drug\w*|catalysts?|trials?)\b/,
  macro: /\b(?:macro|cpi|pce|ppi|inflation|payrolls?|jobs report|jobless|fomc|fed|economic|economy)\b/,
  ledger: /\b(?:ledger|takers?|lean\w*|bought or sold|buyers or sellers|which way|sector share\w*)\b/,
  board: /\b(?:boards?|bullish|bearish|longs?|shorts)\b|\b(?:the|on|our) (?:long|short) (?:side|list)\b/,
  top: /\b(?:most|least|highest|lowest|largest|smallest|biggest|top|bottom|rank\w*|cheapest|richest|expensive|cheap|rich|heaviest|which (?:names|stocks|tickers))\b/,
  name: /\b(?:price|chart|doing|about|look(?:s|ing)?|levels?|support|resistance|happening|summary|overview|worth|trading|details?)\b/,
  down: /\b(?:down|fell|fall\w*|dropp?\w*|los(?:t|ers?|ing)|lower|worst)\b/,
  up: /\b(?:up|rose|rall\w*|jump\w*|gain\w*|higher|best)\b/,
  odds: /\b(?:chances?|probabilit(?:y|ies)|odds|likel(?:y|ihood))\b/,
  wide: /\b(?:market|names|stocks|tickers|companies|everything|anything|across|sectors?|who|which|most|least|highest|lowest|biggest|largest|smallest|cheapest|richest|top|bottom|anyone|movers|screen|rank)\b|\bwhat (?:reports?|moved|fell|rose|jumped|dropped|rallied)\b/,
  this: /\b(?:it|its|it's|this(?! (?:week|month|quarter|year|session|morning|afternoon)\b)|here|the (?:name|stock|company|ticker))\b/,
  neuron: /\b(?:neuron|live reads?)\b/,
  market: /\b(?:the market|markets|stock market|market)\b/,
  tide: /\b(?:tides?|net (?:option )?premium|risk[- ]?(?:on|off)|sentiment|mood)\b/,
  sectors: /\b(?:sectors|sector (?:tides?|flows?|rotation|lean\w*|performance|funds?|leaders?|etfs?|strength)|(?:which|what|best|worst|strongest|weakest|leading|lagging|top) sectors?)\b/,
  day: /\bwhat(?:'s|s| is| was)? (?:happening|going on|driving things)\b|\bwhat happened\b|\bhow(?:'s| is| are| was| did)? (?:the )?(?:day|session|today|things)\b|\b(?:recap|wrap|roundup|summar\w*|overview|brief)\b.{0,12}\b(?:day|session|market|today|close)\b|\bwhat (?:matters|should i (?:know|watch|look at))\b/,
  each: /\b(?:names?|stocks|tickers|companies|who|which|everything|anything|anyone|boards?|screen|rank\w*)\b/,
  informed: /\b(?:insider\w*|informed|waterfall|suspicious|strong cluster\w*|before (?:the )?news|ahead of (?:the )?news)\b/,
};

const OPEN = /\b(?:why|would|stops?|reasons?|explain\w*|caus\w*|because|means?|meaning|happen\w*|should|ideas?|think\w*|news|headlines?|strateg\w*|hedg\w*|recommend\w*|versus last|since|between|both|also|then|while|given|assuming|if)\b/;
const PLAIN = /^(?:[$+\u2212-]?[\d.,]+(?:%|x|k|m|bn?|st|nd|rd|th|d|dte)?|percent|pct|percentiles?|structure|typical|expected|expensive|calls?|puts?|please|show|tickers?|versus|its|biggest|movers?|highest|lowest|insiders?|dealers?|takers?|sessions?|moves?|report(?:s|ing)?|earnings|flagged|usual|unusually|heavily|shorted|value|chart|details?|summary|overview|happens?|finish(?:es|ed|ing)?|closes?|ends?|settles?|expires?|expiration|expiries|trading|stands?|sits?|right|currently|latest|recent(?:ly)?|names?|stocks?|companies|company|sector|sectors|group|groups|miners?|makers?|release[sd]?|dates?|catalysts?|ones?|interest|coming|ahead|upcoming|against|summari[sz]e|tomorrow|bullish|bearish|chances?|odds|chang(?:e|es|ed|ing)|relative|lead(?:s|ers?|ing)|steep(?:er|est)?|strong(?:er|est)?|strength|weak(?:er|est)?|lag(?:s|gards?|ging)|performance|rotation|rotating|funds?|etfs?|recap|wrap|roundup|driving|things|tone|volatile)$/;
const MONTH_OR_DAY = new RegExp("^(?:" + MONTH_RE + "|" + WEEKDAYS.join("|") + ")$");

const unreadOf = (left) => left.flatMap((w) => w.split(" ")).filter((w) => !COMMON.has(w) && !PLAIN.test(w) && !MONTH_OR_DAY.test(w) && !Object.values(HAS).some((re) => re.test(w)) && !MEASURE_WORDS.some(([, re]) => re.test(w)) && !SECTOR_WORDS.some(([, re]) => re.test(w)));

export function readQuestion(question, { table = EMPTY_TABLE, subject = null, today = null } = {}) {
  const text = String(question || "").slice(0, PARSE.text), q = text.toLowerCase(), { tickers: named, alias, lost, left } = tickersOf(text, table, subject), has = {}, unread = unreadOf(left);
  for (const k in HAS) has[k] = HAS[k].test(q);
  const tickers = named.length ? named.slice() : subject ? [subject] : [];
  if (has.compare && named.length === 1 && subject && subject !== named[0]) tickers.unshift(subject);
  const sector = sectorOf(text), one = named[0] || (subject && (has.this || !(has.wide || sector)) ? subject : null), move = moveOf(text), price = move ? null : priceOf(text, { chance: has.chance && one !== null });
  return {
    text, tickers, named, alias, lost, one, has, price, move, when: dateOf(text, today), sector, measure: measureOf(text), k: /\b(?:three|3)\b/.test(q) ? 3 : /\b(?:four|4)\b/.test(q) ? 4 : 2,
    side: has.down && !has.up ? "down" : has.up && !has.down ? "up" : "both", right: /\bputs?\b/.test(q) && !/\bcalls?\b/.test(q) ? "puts" : /\bcalls?\b/.test(q) && !/\bputs?\b/.test(q) ? "calls" : "both",
    words: text.trim().split(/\s+/).filter(Boolean).length, unread, whole: unread.length === 0 && !OPEN.test(q),
  };
}
