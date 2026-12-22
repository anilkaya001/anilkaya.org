import { FORECAST_ALT, MODAL_ALT, guardText } from "./flows-ask.js";
import { parseReading, sentencesOf } from "./flows-reading.js";
import { MARKET_KINDS, MARKET_TITLES, marketIndex } from "./flows-market-dossier.js";
import { LINES, heldTensions, heldThemes, marketReader } from "./flows-market-themes.js";
import { MARKET_READING, NO_TENSION, chooseArt, codeParts, fillRaw, finishReading, marketFallback, slotsOf, watchList } from "./flows-market-reading.js";

export const MARKET_ASK = Object.freeze({
  maxTokens: 1100, temperature: 0.2, reply: 6000, item: 360, cites: 8, slots: 3, itemSlots: 6, thesisSlots: 1,
  sentences: 2, overlap: 0.75, factsEach: 14, supportMin: 0.4,
});

const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const alts = (...xs) => new RegExp("\\b(?:" + xs.join("|") + ")\\b", "i");
const bad = (why, detail = "") => ({ why, detail: String(detail).slice(0, 160) });

const MARKUP = /[<>[\]*_#`|~^\\@"\u201c\u201d]|https?:|www\./i;
const CHAT = /<\|[^|]*\|>|\[\/?(?:INST|SYS)\]|^(?:assistant|system|user)\s*:/im;
const NAMED = /\bNasdaq 100\b|\bS&P 500\b/g;
const COUNTED = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozens?|half|halves|thirds?|quarters?|fifths?|tenths?|double[ds]?|triple[ds]?|twice|thrice|hundreds?|thousands?|millions?|billions?)\b/gi;
const COUNT_OK = Object.freeze([
  [/\bfive names\b/gi, (ids) => ids.some((id) => id === "breadth.five" || id === "flagged.five")],
  [/\bone (?:name|company|stock)\b/gi, (ids) => ids.some((id) => /^(?:breadth|flagged)\.lead/.test(id))],
  [/\bone (?:side|way|direction)\b/gi, () => true],
  [/\bfour weeks\b/gi, (ids) => ids.some((id) => id.startsWith("funds."))],
  [/\babout half\b/gi, (ids, g) => ["breadth.up", "breadth.down"].some((id) => ids.includes(id) && g.v(id, 1) >= LINES.evenLow && g.v(id, 1) <= LINES.even)],
  [/\bfewer than half\b|\bless than half\b/gi, (ids, g) => ids.includes("breadth.up") && g.v("breadth.up", 1) < 0.5],
  [/\bmore than half\b|\bover half\b/gi, (ids, g) => (ids.includes("breadth.up") && g.v("breadth.up", 1) > 0.5) || (ids.includes("breadth.down") && g.v("breadth.down", 1) > 0.5)],
]);

export const LEXICON = Object.freeze([
  ["forecast", alts(FORECAST_ALT)],
  ["forecast", alts("tomorrow", "next (?:move|leg|step)", "ahead of (?:a|another|more)", "sets? (?:up|the stage)", "points? to", "heading (?:for|to|into)", "headed", "remains? to be seen", "for now", "in the coming", "room to run", "upside", "downside", "risk(?:s|y)? (?:of|to|a)")],
  ["modal", alts(MODAL_ALT, "may", "can", "must")],
  ["cause", alts("because", "due to", "driven by", "drove", "drives?", "caused?", "causing", "thanks to", "owing to", "led to", "as a result", "result of", "therefore", "hence", "on (?:the )?(?:news|hopes?|fears?|worries|optimism)", "helped by", "hurt by", "fuell?ed", "spark(?:s|ed)?", "trigger(?:s|ed)?", "explains?", "explained by", "reflects?", "reflecting", "k(?:ept|eeps|eeping) (?:it|the|prices?)", "h(?:eld|olding) (?:it|the index|prices?)", "came fro[m]", "so (?:options|money|dealers|hedging)")],
  ["inference", alts("suggests?", "suggesting", "signals?", "signall?ing", "indicat\\w*", "impl(?:y|ies|ying)", "means? that", "confirms?", "proves?", "tells? us", "shows? that (?:buyers|sellers|money)", "hints?", "conviction", "sentiment", "confidence", "appetite", "nervous\\w*", "caution\\w*", "cautious", "complacen\\w*")],
  ["who", alts("traders?", "investors?", "institutions?", "institutional", "whales?", "retail", "smart money", "hedge funds?", "speculators?", "bulls?", "bears?", "buyers?", "sellers?", "someone", "somebody", "players?", "participants?", "crowd", "desks?", "money managers?")],
  ["advice", alts("buy", "sell", "hold off", "consider", "avoid", "favou?rs?", "opportunit\\w*", "attractive", "worth (?:watching|a look)", "should", "position(?:ing)? for", "stay (?:long|short|away)", "take profits?", "hedge against")],
  ["hype", alts("surg\\w*", "soar\\w*", "plung\\w*", "plummet\\w*", "crash\\w*", "explod\\w*", "explosive", "skyrocket\\w*", "massive\\w*", "huge", "enormous", "stunning", "dramatic\\w*", "extreme\\w*", "fear\\w*", "greed\\w*", "panic\\w*", "euphori\\w*", "frenzy", "roar\\w*", "bloodbath", "carnage", "wild\\w*", "monster", "epic", "remarkabl\\w*", "strikingly", "tumbl\\w*", "rocket\\w*")],
  ["path", alts("all (?:session|day)(?: long)?", "throughout", "from (?:the )?open to (?:the )?close", "steadily", "the whole (?:session|day)")],
  ["idiom", alts("headlines?", "real action", "surface", "hid(?:es|ing|den)?", "beneath", "under(?:neath)? the hood", "votes?", "tales?", "pictures?", "engines?", "mechanism", "quiet top", "heavy lifting", "face value")],
  ["compare", /\b(?:exceed\w*|outpac\w*|outweigh\w*|outr[au]n\w*|dwarf\w*|(?:more|less|larger|smaller|bigger|greater|higher|lower|faster|slower) than(?! (?:half|usual)\b))\b/i],
  ["motion", /\bmoney\b[^.]{0,28}\b(?:left|leav\w*|fled|flee\w*|follow\w*|rotat\w*|pour\w*|came|com(?:e|es|ing)|mov(?:e|es|ed|ing)|flow(?:s|ed|ing)?|out of|into|behind|thin)\b/i],
  ["record", /\b(?:most|least|largest|smallest|biggest|highest|lowest|best|worst|widest|narrowest)\b[^.]{0,24}\b(?:of|in|for|over) (?:its|the|a|this) (?:past |last )?(?:year|quarter|month|week)\b|\brecords?\b/i],
  ["person", alts("you", "your", "we", "our", "us", "i", "me", "my", "let's")],
  ["site", alts("facts?", "packets?", "slots?", "ids?", "json", "dossier", "pattern", "thesis", "reading", "the feed", "data provider", "withheld", "tape")],
]);

const COMPARES = /^(?:vol\.(?:slope|premium)|index\.size\w+)$/;
const KIND_WORDS = Object.freeze({
  breadth: /\b(?:stocks?|names?|companies|breadth|broad(?:ly)?|narrow(?:ly)?|share of)\b/i, funds: /\b(?:redemptions?|redeemed|new shares|fund money)\b/i, tide: /\b(?:premium|flow|option money)\b/i, vol: /\b(?:volatility|movement)\b/i, dealers: /\b(?:dealers?|gamma|hedging)\b/i,
  sectors: /\bsectors?\b/i, calendar: /\b(?:release|report|ahead|before|front)\b/i, index: /\b(?:index|nasdaq|s&p|spy|qqq|market|day)\b/i,
});

const SLOT = /\{\{\s*([A-Za-z][A-Za-z0-9_.]*)\s*\}\}/g;
const plain = (raw) => String(raw).replace(SLOT, " ");
const unnamed = (raw) => plain(raw).replace(NAMED, " ");

export function wordsOf(text) { return String(text).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length; }

const UP = "(?:rose|rises|rising|risen|gained|gains|gaining|climbed|climbs|advanced|advances|higher|up|went up|picked up|firmed)";
const DOWN = "(?:fell|falls|falling|fallen|lost|loses|losing|declined|declines|dropped|drops|slid|slides|slipped|slips|eased|eases|lower|down|went down|sank|weakened)";
const DIR = new RegExp("\\b(" + UP + ")\\b|\\b(" + DOWN + ")\\b", "gi");
const RUNS = new Set("rose rises rising risen climbed climbs advanced advances fell falls falling fallen declined declines dropped drops slid slides slipped slips eased eases sank weakened".split(" "));
const FINISHED = /\b(?:closed|finished|ended|the close)\b/i;
const STILL = /\b(?:stood still|held(?: steady)?|barely moved|hardly moved|little changed|flat|unchanged|went nowhere|did not move|stayed put)\b/i;
const EVERY = /\b(?:everywhere|nearly all|almost all|virtually all)\b/i;
const VOL_WIDE = /\b(?:broad(?:ly)?|wide(?:ly)?|widespread)\b/i;
const WIDE = /\b(?:broad(?:ly)?|widespread|across the board)\b/i;
const FEW = /\b(?:few|fewer|only|less than half|fewer than half|minority|hardly any)\b/i;
const SHARE = /(?:\d%|\babout half)\s+of\s+(?:the\s+)?(?:live\s+)?(?:stocks|names|companies)\b/i;
const AVERAGE = /\baverage (?:stock|live name|name|company)\b/i;
const NOT = /\b(?:not|n't|never|without|instead of|rather than|failed to|did not|didn't)\b/i;

const SUBJECTS = Object.freeze([
  ["small", /\b(?:small(?:er)?(?:-company| companies| caps?| stocks?)|IWM)\b/gi],
  ["vol", /\b(?:implied volatility|volatility|movement)\b/gi],
  ["premium", /\b(?:option premium|net premium|premium|option money|option flow|flow)\b/gi],
  ["index", /\b(?:the index|index|nasdaq(?: 100)?|the market|QQQ)\b/gi],
  ["spy", /\b(?:SPY|S&P 500)\b/gi],
  ["stocks", /\b(?:most stocks|stocks|most names|names|most companies|companies|the average stock)\b/gi],
]);

const FUND_OUT = /\b(?:redemptions?|redeemed)\b/i;
const FUND_IN = /\bnew shares\b/i;

export function fundClash(clause, g, cites) {
  const own = ["spy", "qqq", "iwm"].filter((k) => cites.some((id) => id.startsWith("funds." + k))), sums = own.map((k) => g.any("funds." + k + "Sum")).filter(Boolean).map((f) => signOf(f.v));
  if (!sums.length) return "fund shares nobody measured";
  if (FUND_OUT.test(clause) && !sums.includes(-1)) return "redemptions where shares were created";
  if (FUND_IN.test(clause) && !sums.includes(1)) return "new shares where they were redeemed";
  return null;
}

const signOf = (v, ref = 0) => (v === null || v === undefined ? null : v > ref ? 1 : v < ref ? -1 : 0);

function subjectSigns(g, cites = []) {
  const turn = cites.some((id) => id.startsWith("sectors.turn")), sector = turn ? { stocks: signOf(g.v("sectors.turnDay", 1)), premium: signOf(g.v("sectors.turnNet", 1)) } : {};
  return {
    index: signOf(g.v("index.day", 1)), spy: signOf(g.v("index.spyDay", 1)), small: signOf(g.v("index.smallDay", 1)), stocks: sector.stocks ?? signOf(g.v("breadth.up", 1), 0.5), vol: signOf(g.v("vol.median", 1)), premium: sector.premium ?? signOf(g.v("tide.net", 1)), run: turn ? null : signOf(g.v("tide.run", 1)),
  };
}

const BREAK = /\s*(?:[,;:]|\b(?:while|but|though|although|yet|whereas|when|as|with|even as|despite|after|before|and)\b)\s*/i;

function clausesOf(text) { return String(text).split(new RegExp(BREAK.source, "gi")).map((x) => x.trim()).filter(Boolean); }

const larger = (g, kind) => Math.max(g.v(kind + ".up", 1) ?? 1, g.v(kind + ".down", 1) ?? 1);

export function senseClash(text, g, cites = []) {
  const signs = subjectSigns(g, cites), still = { index: g.v("index.times", 1), spy: g.v("index.spyTimes", 1) };
  let carried = null;
  for (const clause of sentencesOf(text).flatMap(clausesOf)) {
    if (FUND_OUT.test(clause) || FUND_IN.test(clause)) {
      const bad = fundClash(clause, g, cites);
      if (bad) return bad;
      carried = null;
      continue;
    }
    const at = [];
    for (const [who, re] of SUBJECTS) for (const m of clause.matchAll(new RegExp(re.source, re.flags))) at.push({ who, i: m.index, end: m.index + m[0].length });
    at.sort((a, b) => a.i - b.i || b.end - a.end);
    const subject = at[0] ? at[0].who : carried;
    if (at[0]) carried = at[0].who;
    if (/\b(?:bullish)\b/i.test(clause) && signs.premium !== null && !NOT.test(clause) && signs.premium < 0) return "bullish premium that closed negative";
    if (/\b(?:bearish)\b/i.test(clause) && signs.premium !== null && !NOT.test(clause) && signs.premium > 0) return "bearish premium that closed positive";
    if (/\blong gamma\b/i.test(clause) && signOf(g.v("dealers.spyGamma", 1)) === -1) return "long gamma on a short book";
    if (/\bshort gamma\b/i.test(clause) && signOf(g.v("dealers.spyGamma", 1)) === 1) return "short gamma on a long book";
    if (subject === "vol" && /\bmore movement\b/i.test(clause) && signs.vol === -1) return "more movement priced where volatility fell";
    if (subject === "vol" && /\bless movement\b/i.test(clause) && signs.vol === 1) return "less movement priced where volatility rose";
    if (STILL.test(clause) && !NOT.test(clause) && (still[subject] ?? 0) >= LINES.still) return "a still index that moved";
    const own = at.length > 1 ? clause.slice(0, at.find((x) => x.i >= at[0].end)?.i ?? clause.length) : clause;
    if (subject === "vol" && STILL.test(own) && !NOT.test(clause) && Math.abs(g.v("vol.median", 1) ?? 0) >= LINES.iv) return "still volatility that moved";
    if (subject === "stocks" && /\baverage stock\b/i.test(own) && STILL.test(own) && !NOT.test(clause) && Math.abs(g.v("breadth.equal", 1) ?? 0) >= 0.0025) return "a still average stock that moved";
    const reach = subject === "vol" ? larger(g, "vol") : subject === "premium" ? 1 : larger(g, "breadth");
    if (EVERY.test(clause) && !NOT.test(clause) && reach < LINES.ivAll) return "almost everywhere, at fewer than nine in ten";
    if (subject === "vol" && VOL_WIDE.test(clause) && !NOT.test(clause) && reach < LINES.ivWide) return "a broad change in volatility that was not";
    if (WIDE.test(clause) && !NOT.test(clause) && subject !== "vol" && subject !== "premium" && reach < LINES.broad) return "a broad move that was not";
    if (!subject || NOT.test(clause) || (subject === "stocks" && SHARE.test(clause)) || (subject !== "premium" && (signs[subject] === null || signs[subject] === undefined))) continue;
    const dirs = [...own.matchAll(DIR)].filter((m) => m.index >= (at[0] ? at[0].i : 0));
    if (!dirs.length) continue;
    const said = dirs[0][1] ? 1 : -1;
    if (subject === "premium") {
      if (!RUNS.has(dirs[0][0].toLowerCase())) continue;
      if (signs.run === null) return "a direction for premium that nobody measured";
      if (signs.run !== said) return "premium said " + (said > 0 ? "up" : "down");
      continue;
    }
    const mean = subject === "stocks" && AVERAGE.test(own) ? signOf(g.v("breadth.equal", 1)) : null, sign = mean ?? signs[subject], few = mean === null && subject === "stocks" && FEW.test(clause);
    if (sign !== 0 && said !== (few ? -sign : sign)) return subject + " said " + (said > 0 ? "up" : "down");
  }
  return null;
}

const VOCABULARY = Object.freeze(["Nasdaq", "SPY", "QQQ", "IWM", "TRT", "Fed", "CPI", "PCE", "GDP", "PPI", "FOMC", "Treasury", "WTI", "P", "S&P", "ETF", "ETFs", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);

function strangers(text, index, shown) {
  const known = new Set(VOCABULARY);
  for (const id of shown) { const f = index.get(id); if (f) for (const w of (f.display + " " + f.label).match(/[A-Z][A-Za-z&.-]*/g) || []) known.add(w); }
  const out = [];
  for (const s of sentencesOf(text)) {
    [...s.matchAll(/[A-Z][A-Za-z&.-]*/g)].forEach((m) => {
      const w = m[0].replace(/[.-]+$/, ""), first = m.index === 0;
      if (known.has(w) || known.has(m[0]) || (first && !/^[A-Z]{2,}$/.test(w))) return;
      out.push(w);
    });
  }
  return out;
}

export function vetText(raw, where, ctx) {
  const { index, shown, g } = ctx, thesis = where === "thesis";
  if (typeof raw !== "string" || !raw.trim()) return { ok: false, ...bad("empty") };
  if (raw.length > MARKET_ASK.item) return { ok: false, ...bad("long", raw.length + " characters") };
  if (MARKUP.test(plain(raw)) || CHAT.test(raw)) return { ok: false, ...bad("markup") };
  const ids = slotsOf(raw), twice = plain(raw).length && [...String(raw).matchAll(SLOT)].map((m) => m[1]).find((id, i, all) => all.indexOf(id) !== i);
  if (twice) return { ok: false, ...bad("twice", twice) };
  const bare = guardText(unnamed(raw)), figures = ids.filter((id) => { const f = index.get(id); return f && typeof f.v === "number"; });
  const digit = /[0-9]|[%$]/.exec(bare);
  if (digit) return { ok: false, ...bad("digit", bare.slice(Math.max(0, digit.index - 20), digit.index + 20).trim()) };
  let rest = bare;
  const cites = [...new Set([...ids, ...list(ctx.cites)])];
  for (const [re, when] of COUNT_OK) rest = rest.replace(re, (m) => (when(cites, g) ? " " : m));
  const count = rest.match(COUNTED);
  if (count) return { ok: false, ...bad("number", count[0]) };
  for (const [why, re] of LEXICON) { const m = re.exec(bare); if (m && !(why === "compare" && cites.some((id) => COMPARES.test(id)))) return { ok: false, ...bad(why, m[0]) }; }
  if (figures.length > (thesis ? MARKET_ASK.thesisSlots : MARKET_ASK.itemSlots)) return { ok: false, ...bad("dense", figures.length + " figures") };
  const f = fillRaw(raw, index, shown);
  if (!f.ok) return { ok: false, ...bad(f.why, f.detail) };
  const sentences = sentencesOf(f.text), raws = sentencesOf(raw.trim());
  if (sentences.length > (thesis ? 1 : MARKET_ASK.sentences)) return { ok: false, ...bad("sentences", sentences.length) };
  if (raws.some((s) => slotsOf(s).filter((id) => figures.includes(id)).length > MARKET_ASK.slots)) return { ok: false, ...bad("dense", "too many figures in one sentence") };
  const longest = Math.max(...sentences.map(wordsOf));
  if (longest > (thesis ? MARKET_READING.thesisWords : MARKET_READING.sentenceWords)) return { ok: false, ...bad("words", longest) };
  const odd = strangers(f.text, index, new Set([...shown]));
  if (odd.length) return { ok: false, ...bad("name", odd.join(", ")) };
  if (!g.settled && FINISHED.test(bare) && !(f.marks.length && f.marks.every((m) => m[2].startsWith("dealers.")))) return { ok: false, ...bad("open", FINISHED.exec(bare)[0]) };
  const clash = senseClash(f.text, g, cites);
  if (clash) return { ok: false, ...bad("sense", clash) };
  if (/\bonly\s*\{\{\s*breadth\.up\b/.test(raw) && (g.v("breadth.up", 1) ?? 0) > LINES.half) return { ok: false, ...bad("sense", "only said of more than half") };
  const side = sideClash(raw);
  if (side) return { ok: false, ...bad("sense", side + " on the wrong side") };
  const owner = ownerClash(raw, index);
  if (owner) return { ok: false, ...bad("owner", owner) };
  return { ok: true, text: f.text, marks: f.marks, ids };
}

const SIDES = Object.freeze({ "breadth.up": 1, "breadth.down": -1, "vol.up": 1, "vol.down": -1 });

export function sideClash(raw) {
  for (const clause of sentencesOf(String(raw)).flatMap(clausesOf)) {
    for (const id of slotsOf(clause)) {
      if (!Object.hasOwn(SIDES, id)) continue;
      const said = [...plain(clause).matchAll(DIR)].map((m) => (m[1] ? 1 : -1)), last = /\b(?:rise|rising)\b/i.test(clause) ? 1 : /\b(?:fall|falling)\b/i.test(clause) ? -1 : 0;
      if (said.some((x) => x !== SIDES[id]) || (!said.length && last && last !== SIDES[id])) return id;
    }
  }
  return null;
}

const OWNERS = Object.freeze([
  [/^(?:index\.spy|dealers\.spy|vol\.(?:spy|slope|premium|past|year)|dealers\.(?:roll|expiry|trade))/, /\bSPY\b|\bS&P\b/, /\bQQQ\b|\bNasdaq\b|\bIWM\b/],
  [/^(?:dealers\.qqq)/, /\bQQQ\b|\bNasdaq\b/, /\bSPY\b|\bS&P\b|\bIWM\b/],
  [/^funds\.spy/, /\bSPY\b|\bS&P\b/, /\bQQQ\b|\bNasdaq\b|\bIWM\b/], [/^funds\.qqq/, /\bQQQ\b|\bNasdaq\b/, /\bSPY\b|\bS&P\b|\bIWM\b/], [/^funds\.iwm/, /\bIWM\b/, /\bSPY\b|\bS&P\b|\bQQQ\b|\bNasdaq\b/],
  [/^index\.(?:day|times|since)$/, /\bindex\b|\bNasdaq\b|\bQQQ\b/i, /\bSPY\b|\bS&P\b|\bIWM\b/],
]);

export function ownerClash(raw, index) {
  for (const s of sentencesOf(String(raw))) {
    let from = 0;
    for (const m of s.matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9_.]*)\s*\}\}/g)) {
      const before = s.slice(from, m.index), id = m[1], rule = OWNERS.find(([re]) => re.test(id));
      if (rule && rule[2].test(before) && !rule[1].test(before)) return id;
      const sector = /^sectors\.(best|worst|turn)(?:Day|Net|Share)$/.exec(id);
      if (sector) {
        const near = [...before.matchAll(/\{\{\s*sectors\.(best|worst|turn)\s*\}\}/g)].pop();
        if (near && near[1] !== sector[1] && obj(index.get("sectors." + near[1])).v !== obj(index.get("sectors." + sector[1])).v) return id;
      }
    }
  }
  return null;
}

const STOP = new Set("the a an and or of to in on at by for with from its it is was were be as that this those these than then while but though into over under more most less their they both each day".split(" "));
const content = (text) => new Set((String(text).toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !STOP.has(w)));

export function echoes(text, thesis) {
  const own = content(thesis), said = content(text);
  if (own.size < 3) return false;
  let same = 0;
  for (const w of own) if (said.has(w)) same += 1;
  return same / own.size >= MARKET_ASK.overlap && said.size <= own.size + 3;
}

const citesOf = (item, index) => [...new Set(list(obj(item).cites).map((c) => String(c).replace(/^\s*\{\{\s*|\s*\}\}\s*$/g, "").trim()).filter((c) => index.has(c)))].slice(0, MARKET_ASK.cites);

export function vetMarket(reply, dossier, { themes = null, shown = null } = {}) {
  const g = marketReader(dossier), held = themes || heldThemes(dossier, g), index = g.index, may = shown || shownIds(dossier, held), refused = [], none = { ok: false, reading: null, refused };
  const value = typeof reply === "string" ? (reply.length > MARKET_ASK.reply ? null : parseReading(reply)) : reply;
  if (!value || typeof value !== "object" || Array.isArray(value)) { refused.push({ section: "reply", ...bad(typeof reply === "string" && reply.length > MARKET_ASK.reply ? "long" : "json") }); return none; }
  const code = marketFallback(dossier, held), ctx = { index, shown: may, g };
  if (!code || !held.length) { refused.push({ section: "reply", ...bad("theme", "nothing is held") }); return none; }
  const t = obj(value.thesis), theme = held.find((x) => x.code === t.theme) || null;
  let thesis = null, lead = theme;
  if (!theme) refused.push({ section: "thesis", ...bad("theme", t.theme || "none") });
  else {
    const said = vetText(t.text, "thesis", { ...ctx, cites: [...citesOf(t, index), ...theme.ids] }), kinds = theme.kinds.filter((k) => k !== "index");
    if (!said.ok) refused.push({ section: "thesis", ...bad(said.why, said.detail) });
    else if (!kinds.some((k) => KIND_WORDS[k].test(said.text) || said.ids.some((id) => id.startsWith(k + ".")) || (k === "sectors" && ["best", "worst", "turn"].some((x) => obj(index.get("sectors." + x)).v && said.text.includes(index.get("sectors." + x).v))))) refused.push({ section: "thesis", ...bad("theme", "the sentence is not about " + kinds.join(" or ")) });
    else { const cites = [...new Set([...theme.ids, ...said.ids])]; thesis = { text: said.text, marks: said.marks, cites, pic: chooseArt(cites, dossier.art), theme: theme.code }; }
  }
  if (!thesis) { thesis = code.thesis; lead = held[0]; }
  const points = [], seen = [];
  const add = (item, from) => {
    if (points.length >= MARKET_READING.points) return;
    if (seen.some((s) => item.cites.every((id) => s.has(id)))) { if (from) refused.push({ section: from, ...bad("repeat", "the same figures as an earlier point") }); return; }
    points.push(item);
    seen.push(new Set(item.cites));
  };
  list(value.points).slice(0, 5).forEach((p, i) => {
    const where = "points." + i, own = citesOf(p, index), said = vetText(obj(p).text, "point", { ...ctx, cites: own });
    if (!said.ok) { refused.push({ section: where, ...bad(said.why, said.detail) }); return; }
    const idle = sentencesOf(String(obj(p).text).trim()).find((s) => !slotsOf(s).length);
    if (idle) { refused.push({ section: where, ...bad("cites", "no figure in: " + idle) }); return; }
    if (echoes(said.text, thesis.text)) { refused.push({ section: where, ...bad("repeat", "the thesis again") }); return; }
    add({ text: said.text, marks: said.marks, cites: said.ids, pic: chooseArt(said.ids, dossier.art) }, where);
  });
  const kept = points.length;
  if (thesis === code.thesis && kept < 2) return none;
  const proof = new Set(lead.ids.filter((id) => !id.startsWith("index.")));
  if (!points.some((p) => p.cites.some((id) => proof.has(id)))) {
    refused.push({ section: "points", ...bad("proof", "no point carries the thesis's own figures") });
    const mine = marketFallback(dossier, [lead, ...held.filter((x) => x !== lead)]);
    points.unshift(mine.points[0]);
    points.length = Math.min(points.length, MARKET_READING.points);
  }
  for (const p of marketFallback(dossier, [lead, ...held.filter((x) => x !== lead)]).points) if (points.length < MARKET_READING.points && !points.some((q) => q.cites.some((id) => p.cites.includes(id) && !id.startsWith("index.")))) points.push(p);
  const against = heldTensions(dossier, lead.code, g), codeTension = marketFallback(dossier, [lead, ...held.filter((x) => x !== lead)]).tension;
  let tension = codeTension;
  if (value.tension && typeof value.tension === "object") {
    const own = citesOf(value.tension, index), said = vetText(value.tension.text, "tension", { ...ctx, cites: own }), hit = against.find((x) => x.ids.some((id) => said.ok && said.ids.includes(id)));
    if (!said.ok) refused.push({ section: "tension", ...bad(said.why, said.detail) });
    else if (!hit) refused.push({ section: "tension", ...bad("tension", "nothing held disagrees in those figures") });
    else if (points.some((p) => said.ids.every((id) => p.cites.includes(id)))) refused.push({ section: "tension", ...bad("repeat", "a point already says it") });
    else tension = { text: said.text, marks: said.marks, cites: said.ids, pic: chooseArt(said.ids, dossier.art), code: hit.code };
  }
  if (tension && tension.code && points.some((p) => tension.cites.length && tension.cites.every((id) => p.cites.includes(id)))) tension = { text: NO_TENSION, marks: [], cites: [], pic: null, none: true };
  const watch = [];
  list(value.watch).slice(0, 4).forEach((w, i) => {
    const where = "watch." + i, said = vetText(obj(w).text, "watch", { ...ctx, cites: citesOf(w, index) });
    if (!said.ok) { refused.push({ section: where, ...bad(said.why, said.detail) }); return; }
    if (!said.ids.length || !said.ids.every((id) => WATCHABLE.test(id))) { refused.push({ section: where, ...bad("watch", "not a date or a level") }); return; }
    if (watch.length < MARKET_READING.watch && !watch.some((x) => x.cites.some((id) => said.ids.includes(id)))) watch.push({ text: said.text, marks: said.marks, cites: said.ids, pic: chooseArt(said.ids, dossier.art) });
  });
  for (const w of code.watch) if (watch.length < MARKET_READING.watch && !watch.some((x) => x.cites.some((id) => w.cites.includes(id)))) watch.push(w);
  const own = Number(thesis !== code.thesis) + kept;
  return { ok: true, refused, reading: finishReading(dossier, { thesis, points, tension, watch }, { by: "model", mended: 1 + MARKET_READING.points - Math.min(own, 1 + MARKET_READING.points), held: held.map((x) => x.code) }) };
}

export const WATCHABLE = /^(?:calendar\.|dealers\.(?:spyFlip|spyGap|qqqFlip|qqqGap|expiry|roll)$)/;

const LABEL_SWAPS = Object.freeze([[/over \d+ sessions/g, "over four weeks"], [/ the \d+ sums before it/g, " its earlier sums"], [/30-day/g, "one-month"], [/90-day/g, "three-month"], [/\b1% (?:it moves|move)\b/g, "percent it moves"], [/ of \d+ stocks/g, " of stocks"], [/ the \d+ (windows kept|names read live|flagged windows kept)/g, " the $1"], [/Premium in the \d+ /g, "Premium in the "], [/, of \d+$/g, ""]]);
export const askLabel = (label) => LABEL_SWAPS.reduce((s, [re, to]) => s.replace(re, to), String(label));

const DULL = /^(?:index\.(?:sizeTimes|smallTimes)|breadth\.gap|tide\.(?:range|run|runTimes)|dealers\.qqq\w+|sectors\.(?:spread|fell|against)|groups\.(?:leadTimes|farGroup)|calendar\.releaseIn|rates\.curve)$/;

export function shownIds(dossier, held = heldThemes(dossier)) {
  const index = marketIndex(dossier), out = new Set(), g = marketReader(dossier);
  for (const kind of MARKET_KINDS) {
    const own = [...index.values()].filter((f) => f.kind === kind && f.here && f.grade >= 2 && !DULL.test(f.id));
    own.slice(0, MARKET_ASK.factsEach).forEach((f) => out.add(f.id));
  }
  for (const t of held) t.ids.forEach((id) => out.add(id));
  for (const t of held.slice(0, 3)) for (const x of heldTensions(dossier, t.code, g)) x.ids.forEach((id) => out.add(id));
  for (const w of watchList(g)) slotsOf(w.raw).forEach((id) => out.add(id));
  const draft = codeParts(dossier, held);
  for (const x of [draft.thesis, ...draft.points, draft.tension]) if (x) slotsOf(x.raw).forEach((id) => out.add(id));
  if (out.has("breadth.five") && index.has("breadth.fiveCap")) out.add("breadth.fiveCap");
  return out;
}

const RULES = [
  "You write the market reading of an options terminal. It is one argument about the whole market, with its evidence, for a reader who knows markets.",
  "You get facts the site measured. Each has an id. You also get the patterns those facts already hold, what disagrees, and a DRAFT the site wrote by rule.",
  "The draft is true but plain. Make the argument better: a thesis that says how the pieces fit, and points that serve it. Keep any draft line you cannot better, word for word.",
  "Reply with one JSON object: {\"thesis\":{\"text\",\"theme\",\"cites\"},\"points\":[{\"text\",\"cites\"}],\"tension\":{\"text\",\"cites\"} or null,\"watch\":[{\"text\",\"cites\"}]}.",
  "THESIS: one sentence of at most eighteen words that says how two pieces fit together. Take the theme code from HELD and argue that pattern only. It is a claim, not a list of figures. In this manner: Stocks rose, and option money did not come with them. The index went nowhere while the sectors under it pulled apart. A few large names carried a rise that most stocks missed.",
  "POINTS: exactly three. The first proves the thesis with the pattern's own figures. The other two each add a different piece of the market that the first does not mention, and that matters to this thesis. Every sentence carries a figure: no comment on its own.",
  "SENTENCES: at most twelve words each, at most two figures in one, at most two sentences to a point. Write what a person would say aloud. No list of figures.",
  "TENSION: one sentence on what disagrees with the thesis, from DISAGREES. Null when DISAGREES is empty.",
  "WATCH: at most two sentences, only about the dates and levels under WATCH.",
  "FIGURES: never type a digit, a number word, a percent, a price, a date or a time. Write {{id}} where the figure belongs, and the site prints it. Write rose {{index.day}}, never rose by some percent.",
  "Every id you write must be in FACTS. Put each id you use in cites as well.",
  "Say what the figures show and stop. No cause, no forecast, no advice, no feelings, nobody named as buying or selling. Do not say will, could, suggests, signals, because or traders.",
  "Plain short words. No figures of speech: nothing hides, votes, or tells a story. Do not repeat the thesis in a point. Never use an id twice. Never compare two figures yourself: no more than, no exceeds.",
].join("\n");

const lineOf = (f) => "  " + f.id + " | " + askLabel(f.label) + " | " + f.display + (f.note ? " | " + askLabel(f.note) : "");

export function marketPrompt(dossier, held = heldThemes(dossier)) {
  const g = marketReader(dossier), shown = shownIds(dossier, held), index = g.index, lines = [];
  lines.push("SESSION: " + ({ night: "the finished session", close: "the finished session, read live at the close", mid: "the session so far, still open" })[dossier.slot] || "the finished session");
  lines.push("THE INDEX is " + (g.label === "QQQ" ? "QQQ, the Nasdaq 100 fund. Call it QQQ." : "the " + g.label + ". Call it the index or the " + g.label + "."));
  lines.push("", "FACTS (id | what it is | value | its yardstick)");
  for (const kind of MARKET_KINDS) {
    const own = [...index.values()].filter((f) => f.kind === kind && shown.has(f.id));
    if (own.length) lines.push(MARKET_TITLES[kind].toUpperCase(), ...own.map(lineOf));
  }
  lines.push("", "HELD (theme code | what holds | the ids that hold it), strongest first");
  for (const t of held) lines.push("  " + t.code + " | " + t.said.replace(/\bstocks\b/g, g.who) + " | " + t.ids.join(" "));
  const against = held.length ? heldTensions(dossier, held[0].code, g) : [];
  lines.push("", "DISAGREES (ids that disagree with the strongest pattern)");
  if (against.length) for (const x of against.slice(0, 4)) lines.push("  " + x.code + " | " + x.raw + " | " + x.ids.join(" "));
  else lines.push("  none");
  const draft = codeParts(dossier, held);
  lines.push("", "DRAFT (the site's own reading, plain and true)", "  thesis | " + draft.thesis.raw, ...draft.points.map((x) => "  point | " + x.raw), ...(draft.tension ? ["  tension | " + draft.tension.raw] : []));
  lines.push("", "WATCH (dates and levels)");
  const watch = watchList(g);
  if (watch.length) for (const w of watch) lines.push("  " + w.raw);
  else lines.push("  none");
  return { messages: [{ role: "system", content: RULES }, { role: "user", content: lines.join("\n") }], shown, held, schema: marketSchema(shown, held), opts: { maxTokens: MARKET_ASK.maxTokens, temperature: MARKET_ASK.temperature } };
}

function marketSchema(shown, held) {
  const cites = { type: "array", items: { type: "string", enum: [...shown].sort() }, maxItems: MARKET_ASK.cites }, item = { type: "object", properties: { text: { type: "string" }, cites }, required: ["text", "cites"], additionalProperties: false };
  return { name: "market_reading", schema: {
    type: "object", additionalProperties: false,
    properties: {
      thesis: { type: "object", properties: { text: { type: "string" }, theme: { type: "string", enum: held.map((t) => t.code) }, cites }, required: ["text", "theme", "cites"], additionalProperties: false },
      points: { type: "array", items: item, minItems: 3, maxItems: 3 },
      tension: { anyOf: [item, { type: "null" }] },
      watch: { type: "array", items: item, maxItems: 2 },
    },
    required: ["thesis", "points", "tension", "watch"],
  } };
}

const TRUTH_GUIDE = "Net option premium above zero leans bullish, below zero leans bearish. Implied volatility up means options price more movement. Long gamma: hedging leans against moves. Short gamma: hedging adds to moves. Breadth is the share of stocks that rose.";

export function marketTruth(reading, dossier) {
  const index = marketIndex(dossier), where = [];
  const add = (section, item) => { if (item && item.cites && item.cites.length) sentencesOf(item.text).forEach((sentence, i) => where.push({ section, i, sentence })); };
  add("thesis", reading.thesis);
  reading.points.forEach((p, i) => add("points." + i, p));
  add("tension", reading.tension);
  if (!where.length) return null;
  const facts = {}, ids = new Set([reading.thesis, ...reading.points, reading.tension].filter(Boolean).flatMap((x) => list(x.cites)));
  for (const id of ["index.day", "index.times", "breadth.up", "breadth.down", "tide.net", "tide.year", "vol.median", "vol.up", "sectors.best", "sectors.worst"]) ids.add(id);
  for (const id of ids) { const f = index.get(id); if (f) facts[id + ": " + f.label] = f.display + (f.note ? " (" + f.note + ")" : ""); }
  const questions = Object.fromEntries(where.map((w, i) => ["s" + i, { type: "noul", instructions: "Statement about the market, checked against the facts only: \"" + w.sentence.replace(/"/g, "'") + "\" Is the statement consistent with the facts, with every direction (up or down, above or below, bullish or bearish, long or short, most or few) the right way round?" }]));
  return { where, state: { facts, how_to_read: TRUTH_GUIDE }, questions };
}

export function applyMarketTruth(verdict, request, answers, dossier, { min = MARKET_ASK.supportMin } = {}) {
  const p = (i) => { const a = obj(obj(answers)["s" + i]); return typeof a.p === "number" && a.p >= 0 && a.p <= 1 ? a.p : null; };
  const doubted = request.where.map((w, i) => ({ ...w, p: p(i) })).filter((w) => w.p !== null && w.p < min), read = request.where.filter((_, i) => p(i) !== null).length;
  const refused = doubted.map((w) => ({ section: w.section, why: "unsupported", detail: w.sentence.slice(0, 160), support: w.p }));
  if (!doubted.length) return { ok: true, reading: verdict.reading, refused, read, sentences: request.where.length };
  if (doubted.some((w) => w.section === "thesis")) return { ok: false, reading: null, refused, read, sentences: request.where.length };
  const r = verdict.reading, out = new Set(doubted.map((w) => w.section)), theme = heldThemes(dossier).find((t) => t.code === r.thesis.theme), code = marketFallback(dossier, theme ? [theme, ...heldThemes(dossier).filter((t) => t !== theme)] : null);
  const points = r.points.filter((_, i) => !out.has("points." + i));
  for (const x of code.points) if (points.length < MARKET_READING.points && !points.some((q) => q.cites.some((id) => x.cites.includes(id) && !id.startsWith("index.")))) points.push(x);
  return { ok: points.length >= 2, refused, read, sentences: request.where.length, reading: finishReading(dossier, { thesis: r.thesis, points, tension: out.has("tension") ? code.tension : r.tension, watch: r.watch }, { by: "model", mended: r.mended + out.size, held: r.held }) };
}
