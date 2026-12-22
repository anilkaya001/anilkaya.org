import { FORECAST_ALT, MODAL_ALT, guardText } from "./flows-ask.js";
import { placesOf, shortDay } from "./flows-ask-kit.js";

export const SAY = Object.freeze({ sentences: 2, words: 14, asked: 12, chars: 420, shown: 14, maxTokens: 200, temperature: 0.2 });

const words = (text) => new Set(text.split("|"));
const PLACE = /\[\[\s*([^\[\]]*?)\s*\]\]/g;
const MARK = /\u27e6(\d+)\u27e7/g;
const FORECAST = new RegExp("\\b(?:" + FORECAST_ALT + "|" + MODAL_ALT + ")\\b", "i");
const ADVICE = /\b(?:buy|sell|avoid|consider|recommend\w*|advis\w*|suggest\w*|worth|opportunit\w*|attractive|appealing|bargain|good (?:time|entry|buy|sell)|time to|take profits?|load up|pile in\w*|hedge|trim|accumulate|stay (?:long|short|away)|go (?:long|short)|look(?:s|ing)? (?:to|for)|upside|downside|risky|safe|unsafe|caution|careful|beware|better|best|worst|ideal|favou?r\w*|overpriced|underpriced|overvalued|undervalued|mispriced)\b/i;
const CAUSE = /\b(?:because|due to|driven by|caused?|causes|thanks to|as a result|leads? to|led to|signals?|signalling|indicates?|implies that|implying|means|meaning|points? to|pointing to|hints?|shows? that|proves?|confirms?|therefore|thus|hence|so that|reflect\w*|on fears|on hopes|traders|investors|bulls|bears|smart money|insiders?|institutions?)\b/i;
const NEGATED = /\b(?:not|never|no|none|nor|neither|without|hardly|barely|unless|except|isn't|aren't|wasn't|doesn't|don't|didn't|cannot|can't|hasn't|haven't|less than|more than|at least|at most|up to|nearly|almost|about|around|roughly|approximately|over half|under half)\b/i;
const NUMBER_WORDS = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|trillions?|half|halves|thirds?|quarters?|fifths?|tenths?|doubled?|doubles|twice|thrice|tripled?|triples|dozens?|percent|percentage|couple)\b/i;
const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";
const DATE = new RegExp("\\b(?:" + MONTH + " \\d{1,2}(?:, \\d{4})?|\\d{1,2} " + MONTH + ")\\b", "g");
const CAPITAL = words("The|A|An|In|On|At|By|For|Of|Its|It|Their|This|That|These|Those|And|But|While|With|Both|Each|All|Options|Option|Implied|Dealer|Dealers|Net|Market|Call|Calls|Put|Puts|Among|From|Across|Against|One|Every|As|After|Before|Over|Since|Today|Premium|Volatility|Flow|Bullish|Bearish|Fed|Monday|Tuesday|Wednesday|Thursday|Friday|Session|Sector|Sectors|Technology|Communication|Services|Consumer|Cyclical|Defensive|Financial|Healthcare|Industrials|Energy|Basic|Materials|Utilities|Real|Estate|January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|IV|CPI|PCE|PPI|GDP|FOMC|ETF|RSI|TRT|FDA|PDUFA");

const OPENER = words("Realised|Realized|Relative|Open|Insider|Breadth|Tide|Skew|Compared|Meanwhile|Even|Still|Also|Yet|Here|There|Between|Within|Through|During|Under|Above|Below|Names|Stocks|Flagged|Report|Reports|Earnings|Trading|Shares|Price|Prices|Expiry|Expiries|Same|Other|Another|Half|Most|More|Higher|Lower|Short|Long|Last|Next|Only|Just|Beyond|Beside|Per|Up|Down|Rank|Ranked|Chance|Odds|Gamma|Delta|Vanna|Charm|Smile|Term|Wall|Walls|Interest|Volume|Value|Move|Moves|Year|Yearly|Daily|Weekly|Company|Companies|Fund|Funds|Index|Macro|Releases|Release");

const LOOK = Object.freeze([
  ["place", { above: "above|over|past|exceeding", below: "below|under|beneath", between: "between|inside|within", outside: "outside" }],
  ["sign", { up: "up|rose|risen|rises|rising|gained|gains|gaining|climbed|advanced|green|positive|bullish|bought|buying|inflow|inflows", down: "down|fell|fallen|falls|falling|lost|loses|losing|dropped|slid|slipped|declined|red|negative|bearish|sold|selling|outflow|outflows" }],
  ["value", { rich: "rich|richer|richest|dear|dearer|dearest|expensive|pricey|pricier|elevated|steep|steeper", cheap: "cheap|cheaper|cheapest|inexpensive|depressed" }],
  ["book", { long: "long", short: "short" }],
  ["rank", { high: "highest|largest|biggest|greatest|most|top|strongest|heaviest", low: "lowest|smallest|least|fewest|weakest|bottom|lightest" }],
  ["than", { more: "higher|greater|larger|bigger|stronger|heavier|more|wider|farther", less: "lower|smaller|weaker|lighter|fewer|less|narrower" }],
]);
const SIDE_OF = new Map(LOOK.flatMap(([group, sides]) => Object.entries(sides).flatMap(([side, list]) => list.split("|").map((w) => [w, { group, side }]))));
const GROUP_OF = new Map(LOOK.flatMap(([group, sides]) => Object.keys(sides).map((side) => [side, group])));
const RISING = words("above|up|rich|long|high|more");
const unitOf = (said) => (/%$/.test(said) ? "%" : /^[\u2212+-]?\$/.test(said) ? "$" : /\u00d7$/.test(said) ? "x" : /points$/.test(said) ? "pts" : /^[\u2212+-]?[\d,.]+$/.test(said) ? "n" : "t");

const FREE = words("the|a|an|of|in|on|at|for|from|to|by|its|it|their|this|that|these|those|is|are|was|were|has|have|had|stand|stands|stood|per|own|where|which|here|there|given|listed|shows|reads");
const OWN = Object.freeze([
  [/^(?:iv\d+(?:\.now)?|atm)$/, "imply|implies|implied|volatility|vol|option|options|year|measures"], [/^(?:rv|rv20)$/, "realised|realized|volatility|vol|last|session|sessions"], [/^(?:ivp|ivrank)$/, "percentile|place|year|volatility|vol|implied|option|options|measures"],
  [/^odds/, "option|options|market|imply|implies|implied|put|puts|give|gives|chance|odds|finish|finishes|finishing|price|level"], [/^touch$/, "option|options|market|imply|implies|implied|put|puts|give|gives|chance|odds|touch|touches|touching|price|level|way"],
  [/^px$/, "price|trades|trade"], [/^(?:call|put|pain|flip)$/, "level|levels"], [/^(?:day|span|report\.day)$/, "change|changed|move|moved|day|session"], [/^gex/, "dealer|dealers|gamma|hold|book|move|feed|convention"],
  [/^tide(?:\.now)?$/, "tide|market|premium|net|call|put"], [/^tide/, "tide|market"], [/^sector/, "sector|sectors|premium|net|option|options"], [/^(?:flagged|window|flow)/, "premium|flagged|window|windows|hold|holds"], [/^move/, "option|options|imply|implies|implied|price|move|moves|deviation|report|reports|session|sessions"],
  [/^report$/, "report|reports|next|date|dated|earnings"], [/^beta/, "beta|market"], [/^si$/, "short|interest|float"], [/^(?:asked|even)/, "strike|level|price|breakeven"], [/^word$/, "volatility|vol|option|options"],
]);
const HEADS = Object.freeze([
  [/^(?:iv\d+(?:\.now)?|atm)$/, /^(?:impl\w+|volatility|vol|rich\w*|dear\w*|cheap\w*|expensive)$/], [/^rv/, /^reali[sz]ed$/], [/^(?:ivp|ivrank)$/, /^(?:year|percentile)$/], [/^odds/, /^(?:chance|odds|finish\w*)$/], [/^touch$/, /^touch\w*$/], [/^px$/, null], [/^asked/, null],
  [/^tide/, /^(?:tide|net)$/], [/^gex/, /^(?:gamma|dealers?)$/], [/^(?:day|span)$/, /^(?:day|change\w*|move\w*|up|down|rose|risen|fell|fallen|gain\w*|lost|loses?|losing|climbed|advanced|dropped|slid|slipped|declined|ris\w+|fall\w*)$/], [/^sector/, /^(?:premium|net|positive|negative|bullish|bearish|inflows?|outflows?|bought|sold|up|down)$/], [/^si$/, /^short$/], [/^(?:call|put|flip|pain)$/, /^(?:walls?|flip|pain|levels?|between)$/],
]);
const WALLS = Object.freeze([[/call/, "call"], [/put/, "put"], [/flip/, "flip"], [/pain/, "pain"]]);
const TOKENS = new RegExp(DATE.source + "|\\u27e6\\d+\\u27e7(?:['\\u2019]s)?|[A-Za-z&][A-Za-z0-9&.'\\u2019-]*[A-Za-z0-9]|[A-Za-z]|\\d+-[a-z]+|[,;:()]", "g");
const JOIN = /^(?:and|but|while|whereas|than|against|versus|vs|with|though|although|or|as|beside|compared)$/;
const lettered = (text) => String(text || "").toLowerCase().match(/\d+-[a-z]+|[a-z]+(?:-[a-z]+)*/g) || [];
function vocabulary(place) {
  const key = place.p.slice(place.p.indexOf(".") + 1), whole = place.p.includes(".") && !place.t ? place.p : key, out = new Set((OWN.find(([re]) => re.test(whole)) || [null, ""])[1].split("|").filter(Boolean));
  for (const w of lettered(place.say).flatMap((x) => (/^[a-z]+-/.test(x) ? [x, ...x.split("-")] : [x]))) { out.add(w); if (w.endsWith("ing")) { const b = w.slice(0, -3); [b, b + "s", b + "es"].forEach((x) => out.add(x)); } else if (!/^(?:shares?|calls?|puts?)$/.test(w)) out.add(w.endsWith("s") ? w.slice(0, -1) : w + "s"); }
  return out;
}

const EXPIRES = /(?:^|\.)(?:odds|touch|asked|atm|skew|fly|half|quotes|fit|bid|ask|even|delta|vega|theta|edge)(?:\.|$)/;
function daysOf(fact, x) {
  const iso = /\/(\d{4}-\d{2}-\d{2})(?:\/|$)/.exec(fact.id || ""), own = iso ? shortDay(iso[1]) : null, told = [...new Set((fact.say + " " + x.say).match(DATE) || [])];
  return EXPIRES.test(x.p) ? (own ? [own] : []) : told.filter((d) => d !== own);
}

export function sayPlaces(facts) {
  const days = new Map((Array.isArray(facts) ? facts : []).flatMap((f) => (f && Array.isArray(f.put) ? f.put.filter(Boolean).map((x) => [x.p, daysOf(f, x)]) : [])));
  const all = [...placesOf(facts).values()].filter((x) => typeof x.said === "string" && x.said !== "" && x.said !== "\u2014");
  return new Map(all.slice(0, SAY.shown).map((x) => [x.p, { ...x, dates: days.get(x.p) || [] }]));
}

const SYSTEM = [
  "You write one or two short sentences beside instruments that already print every figure.",
  "The first line of the answer is already printed; add one thing that another listed place shows, and repeat nothing.",
  "Write a figure only as its place, copied exactly, such as [[ABC.iv30]]. Use at least one place.",
  "Never write a digit, a number word, or a ticker or company that is not in the list.",
  "Say above, below, up, down, rich, cheap, long or short only when that place's side says so, or when two places of one kind show it.",
  "Beside a place use only the words of its own description, with is, stands, trades or implies between them.",
  "Never say what comes next, why something happened, what it means, or what to do.",
  "Each sentence has at most " + SAY.asked + " words. No not, no never, no about.",
  "Answer with JSON alone: {\"say\": \"...\"}.",
].join("\n");

export const SAY_SCHEMA = Object.freeze({ name: "sentence", schema: { type: "object", additionalProperties: false, properties: { say: { type: "string" } }, required: ["say"] } });

const DIGITS = "\\$?\\d(?:[\\d,.]*\\d)?", COUNT = DIGITS + "\\s?(?:k|m|mm|bn|thousand|million|billion)?";
const HELD = [
  [new RegExp("(?:" + COUNT + ")\\s*(shares?|shs|contracts?|lots?|dollars|bucks|usd)\\b", "gi"), "$1"],
  [new RegExp(DIGITS + "\\s?(?:k|m|mm|bn|thousand|million|billion)\\b", "gi"), "an amount"],
  [new RegExp("\\b(my|have|own|hold|holding|bought|buying|sold|selling|short|long)\\s+(?:about |around |over |some )?" + COUNT + "(?=\\s)", "gi"), "$1"],
  [new RegExp("\\b((?:bought|sold|paid|cost|basis|average|avg|entry|entered|own|hold|holding|in|out)\\b[^.?!,;]{0,28}?\\b(?:at|of|is|for|was)|@|basis|average|avg|entry|paid)\\s+" + DIGITS, "gi"), "$1 a price"],
];
export const unheld = (text) => HELD.reduce((s, [re, to]) => s.replace(re, to), String(text || "")).replace(/\s+/g, " ").trim();

export function sayPrompt({ question, line, places, told = "", refused = null }) {
  const lines = ["Question: " + unheld(question).slice(0, 400), "Read as: " + line, "Already printed: " + (told || "nothing"), "", "Places (place | figure | what it is | side):"];
  for (const x of places.values()) lines.push("[[" + x.p + "]] | " + x.said + " | " + (x.t ? x.t + ", " : "") + x.say + " | " + (x.side || "none"));
  if (refused) lines.push("", "Your last answer was refused: " + refused + ". Write another that keeps every rule.");
  return { system: SYSTEM, user: lines.join("\n") };
}

export function parseSay(text) {
  const body = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { const doc = JSON.parse(body); return doc && typeof doc === "object" && !Array.isArray(doc) && typeof doc.say === "string" ? doc.say.trim() : null; } catch { return null; }
}

const no = (code, why) => ({ ok: false, code, why, text: null });
const known = (names, raw) => (/^[A-Z]/.test(raw) ? names.get(raw.toLowerCase()) || null : null);

export function checkSay(raw, { places, names = new Map(), dates = "", told = "" } = {}) {
  const say = typeof raw === "string" ? raw.trim() : "";
  if (!say) return no("empty", "it held no sentence");
  if (say.length > SAY.chars) return no("long", "it was too long");
  if (/[<>{}`*_#|\\]|https?:|www\./i.test(say.replace(PLACE, ""))) return no("markup", "it held markup");
  const used = [], bare = say.replace(PLACE, (_, p) => { used.push(p); return "\u27e6" + (used.length - 1) + "\u27e7"; });
  if (/\[|\]/.test(bare)) return no("place", "a place was not closed");
  if (!used.length) return no("place", "it used no place");
  const missing = used.find((p) => !places.has(p));
  if (missing !== undefined) return no("place", "[[" + missing + "]] is not in the list");
  if (told && used.every((p) => told.includes(places.get(p).said))) return no("repeat", "it repeats what is already printed");
  const at = used.map((p) => places.get(p)), labels = new Set(at.flatMap((x) => x.say.match(/\b\d+-[a-z]+\b/gi) || []).map((x) => x.toLowerCase()));
  const plain = guardText(bare.replace(MARK, " ")), numbers = bare.replace(MARK, " ").replace(DATE, (d) => (dates.includes(d) ? " " : d)).replace(/\b\d+-[a-z]+\b/gi, (w) => (labels.has(w.toLowerCase()) ? " " : w)).replace(/[A-Za-z&]+ ?\d+\b/g, (w) => (names.has(w.toLowerCase()) ? " " : w));
  if (/\d/.test(numbers)) return no("number", "a digit was written outside a place");
  if (NUMBER_WORDS.test(plain)) return no("number", "\"" + NUMBER_WORDS.exec(plain)[0] + "\" is a number in words");
  if (FORECAST.test(plain)) return no("forecast", "\"" + FORECAST.exec(plain)[0] + "\" says what comes next");
  if (ADVICE.test(plain)) return no("advice", "\"" + ADVICE.exec(plain)[0] + "\" is advice or a verdict");
  if (CAUSE.test(plain)) return no("cause", "\"" + CAUSE.exec(plain)[0] + "\" gives a reason the list does not hold");
  if (NEGATED.test(plain)) return no("negated", "\"" + NEGATED.exec(plain)[0] + "\" cannot be checked against a figure");
  if (/\?|!|\btapes?\b|\b(?:i|we|you|your|our|my|me|us)\b/i.test(plain)) return no("voice", "it spoke to the reader");
  const parts = bare.split(/(?<=[.])\s+(?=\S)/).map((x) => x.trim()).filter(Boolean);
  if (parts.length > SAY.sentences) return no("long", "it held more than two sentences");
  const out = [];
  for (const part of parts) {
    const got = sentence(part, at, names, places);
    if (!got.ok) return got;
    out.push(got.text);
  }
  return { ok: true, code: null, why: null, text: out.join(" ") };
}

function sentence(part, at, names, places) {
  const toks = part.replace(/[.]$/, "").match(TOKENS) || [], list = [];
  let clause = 0;
  for (const raw of toks) {
    const w = raw.toLowerCase().replace(/['\u2019]s$/, "");
    if (/^[,;:()]$/.test(raw) || JOIN.test(w)) { clause++; if (/^[,;:()]$/.test(raw)) continue; list.push({ w, raw, clause: clause - (w === "than" ? 0 : 0), join: true }); continue; }
    const m = /^\u27e6(\d+)\u27e7/.exec(raw);
    if (m) { list.push({ w: "", raw, clause, place: at[Number(m[1])], k: Number(m[1]) }); continue; }
    if (/ \d|^\d+ /.test(raw)) { list.push({ w: "", raw, clause, date: raw }); continue; }
    const t = known(names, raw.replace(/['\u2019]s$/, ""));
    list.push({ w, raw, clause, ...(t ? { t } : {}) });
  }
  const count = list.length;
  if (count > SAY.words) return no("long", "a sentence held " + count + " words");
  const seats = list.filter((x) => x.place), said2 = (w) => seats.some((s) => vocabulary(s.place).has(w));
  for (const [i, x] of list.entries()) {
    if (x.place || x.join || x.t || x.date || i === 0 && said2(x.w)) continue;
    if (i > 0 && /^[A-Z]/.test(x.raw) && !CAPITAL.has(x.raw.replace(/['\u2019]s$/, "")) || i === 0 && /^[A-Z]/.test(x.raw) && !CAPITAL.has(x.raw.replace(/['\u2019]s$/, "")) && !OPENER.has(x.raw)) return no("name", "\"" + x.raw + "\" is not in the list");
  }
  for (const s of seats) {
    const near = list.filter((x) => x.t && x.clause === s.clause).sort((p, q) => Math.abs(list.indexOf(p) - list.indexOf(s)) - Math.abs(list.indexOf(q) - list.indexOf(s)))[0];
    if (near && near.t !== s.place.t) return no("name", near.raw + " stands beside " + (s.place.t ? s.place.t + "'s figure" : "a figure of the market"));
  }
  for (const [i, x] of list.entries()) {
    const look = x.place || x.join || x.date ? null : SIDE_OF.get(x.w);
    if (!look || x.w === "less" && !list.slice(i + 1).some((y) => y.w === "than")) continue;
    const next = list[i + 1] || {}, after = seats.find((s) => s.clause === x.clause && list.indexOf(s) > i) || seats.filter((s) => s.clause === x.clause).pop();
    if (x.w === "above" && next.place && /\.(?:ivp|ivrank)$/.test(next.place.p) || after && lettered(after.place.say).includes(x.w) && !list.some((y) => y.w === "than")) continue;
    if (look.group === "book" && !seats.some((s) => s.place.side === "long" || s.place.side === "short") && !/^gamma$/.test((list[i + 1] || {}).w || "")) { if (x.w === "short" && /^(?:interest|volume|sales?)$/.test((list[i + 1] || {}).w || "")) continue; }
    if (/^(?:over|past|top|most|up|down|under)$/.test(x.w) && /^(?:its|the|a|last|year|session|sessions|month|days?)$/.test((list[i + 1] || {}).w || "") && x.w !== "up" && x.w !== "down" && !((list[i + 2] || {}).place || (list[i + 1] || {}).place)) continue;
    const same = seats.filter((s) => s.clause === x.clause), left = seats.filter((s) => list.indexOf(s) < i).pop() || null, right = seats.find((s) => list.indexOf(s) > i) || null;
    const near = (same.length ? same : seats).slice().sort((p, q) => Math.abs(list.indexOf(p) - i) - Math.abs(list.indexOf(q) - i));
    const own = near.find((s) => s.place.side && GROUP_OF.get(s.place.side) === look.group), than = list.findIndex((y, k) => k > i && y.w === "than"), nameOf = (y) => y.t || (y.place && y.place.t) || null, year = list.slice(i).some((y) => y.w === "year"), rising = RISING.has(look.side);
    if (than > 0) {
      const A = nameOf(list.slice(0, i).reverse().find(nameOf) || {}), B = nameOf(list.slice(than + 1).find(nameOf) || {});
      if (A && B && A !== B) {
        const keys = year ? ["ivp", "ivrank"] : [...new Set(seats.map((s) => s.place.p.slice(s.place.p.indexOf(".") + 1)))], two = keys.map((k) => [places.get(A + "." + k), places.get(B + "." + k)]).find(([p, q]) => p && q && p.v !== null && q.v !== null && p.v !== q.v);
        if (!two) return no("side", "nothing in the list compares " + A + " with " + B + (year ? " over a year" : ""));
        if (two[0].v > two[1].v !== rising) return no("side", "[[" + two[0].p + "]] is " + (two[0].v > two[1].v ? "above" : "below") + " [[" + two[1].p + "]]");
        continue;
      }
    }
    const price = (t) => { const x = t ? places.get(t + ".px") : null; return x && x.v !== null ? x : null; };
    if (x.w === "between") { const two = seats.filter((s) => list.indexOf(s) > i).slice(0, 2), q = two.length === 2 && two[0].place.t === two[1].place.t ? price(two[0].place.t) : null; if (q && two[0].place.v !== null && two[1].place.v !== null && q.v > Math.min(two[0].place.v, two[1].place.v) && q.v < Math.max(two[0].place.v, two[1].place.v)) continue; }
    if (own && look.group !== "than") {
      if (own.place.side !== look.side) return no("side", "\"" + x.w + "\" goes against [[" + own.place.p + "]], which is " + own.place.side);
      continue;
    }
    const L = left ? left.place : look.group === "place" && right && right.place.t && unitOf(right.place.said) === "n" ? price(right.place.t) : null, R = right ? right.place : null;
    if (!L || !R || L.v === null || R.v === null || unitOf(L.said) !== unitOf(R.said) || L.v === R.v) return no("side", "nothing in the list shows \"" + x.w + "\"");
    if (L.v > R.v !== rising) return no("side", "[[" + L.p + "]] is " + (L.v > R.v ? "above" : "below") + " [[" + R.p + "]]");
  }
  const than = list.findIndex((y) => y.w === "than"), stray = list.find((x, i) => x.t && !seats.some((s) => s.place.t === x.t) && !(than >= 0 && i > than));
  if (stray) return no("name", stray.raw + " has no figure of its own in that sentence");
  for (const [i, x] of list.entries()) {
    if (x.place || x.join || x.t || FREE.has(x.w) || SIDE_OF.has(x.w)) continue;
    const at2 = (s) => list.indexOf(s), here = seats.filter((s) => s.clause === x.clause), seat = here.find((s) => at2(s) > i) || here.filter((s) => at2(s) < i).pop() || seats.filter((s) => at2(s) < i).pop() || seats[0], own = seat.place;
    if (x.date ? (own.dates || []).includes(x.date) : vocabulary(own).has(x.w)) continue;
    const wall = /^odds|^touch/.test(own.p.slice(own.p.indexOf(".") + 1)) && /^(?:wall|call|put|flip|gamma|pain|max)$/.test(x.w) ? WALLS.find(([re]) => list.some((y) => y.clause === x.clause && re.test(y.w))) : null, level = wall && places.get(own.t + "." + wall[1]), asked = places.get(own.t + ".asked");
    if (level && (asked && asked.v === level.v || lettered(own.say).length && new RegExp("(?:^|[^\\d.])" + level.said.replace(/[.,]/g, "\\$&") + "(?![\\d.]*\\d)").test(own.say))) continue;
    return no("word", "\"" + x.raw + "\" is not in the description of [[" + own.p + "]]");
  }
  for (const [n, s] of seats.entries()) {
    const key = s.place.p.slice(s.place.p.indexOf(".") + 1), whole = s.place.t ? key : s.place.p, head = HEADS.find(([re]) => re.test(whole)), own = vocabulary(s.place), told = (x) => (head ? head[1].test(x.w) : own.has(x.w) && !FREE.has(x.w));
    if (head && head[1] === null) continue;
    const between = (k) => list.slice(k > 0 ? list.indexOf(seats[k - 1]) + 1 : 0, k + 1 < seats.length ? list.indexOf(seats[k + 1]) : list.length).filter((x) => x.w && !x.t && !x.join);
    let k = n; while (k > 0 && !between(k).some((x) => !FREE.has(x.w) && !SIDE_OF.has(x.w))) k--;
    if (!between(k).some(told)) return no("word", "nothing says what [[" + s.place.p + "]] is");
    if (key === "skew") { const [put, call] = ["put", "call"].map((w) => list.findIndex((x) => x.w === w || x.w.endsWith("-" + w))); if (put < 0 || call < put) return no("side", "the skew is the put against the call, in that order"); }
  }
  let text = part;
  const said = [];
  for (const s of seats) {
    const before = list.slice(0, list.indexOf(s)).flatMap((x) => (x.t ? [x.t] : x.place && x.place.t && x.named ? [x.place.t] : [])), alone = before.length > 0 && before.every((t) => t === s.place.t), here = list.some((x) => x.t === s.place.t && x.clause === s.clause);
    s.named = Boolean(s.place.t) && !here && !alone;
    said.push(s);
  }
  for (const s of said) text = text.replace("\u27e6" + s.k + "\u27e7", (s.named ? s.place.t + "\u2019s " : "") + s.place.said);
  text = text[0].toUpperCase() + text.slice(1);
  return { ok: true, text: /[.]$/.test(text) ? text : text + "." };
}

export function namesFor(tickers, said = new Map()) {
  const out = new Map();
  for (const t of tickers) {
    if (!t) continue;
    out.set(t.toLowerCase(), t);
    const nm = typeof said.get(t) === "string" ? said.get(t) : "", first = nm.split(/[\s,.]+/)[0].toLowerCase();
    if (first.length >= 3 && !/^(?:the|first|general|american|united|international|national|global)$/.test(first)) out.set(first, t);
  }
  return out;
}
