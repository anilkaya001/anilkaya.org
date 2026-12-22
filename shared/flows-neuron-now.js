import { CHAT, DIGIT, LEXICON, MARKUP, SLOT_RE, flaggedAs, parseNote, splitSentences } from "./flows-fall-note.js";
import { guardText } from "./flows-ask.js";
import { compactDp, formatFixed, formatScaled } from "./flows-display-round.js";
import { addEntry, emptyTotals, leanRead, windowEntry } from "./flows-sides.js";
import { clock } from "./flows-time.js";
import { sessionOpen } from "./flows-freshness.js";
import { STORY, findingsOf, tideRead } from "./flows-now-story.js";

export const NOW_READ = Object.freeze({
  v: 2,
  minWindows: 3,
  minPremium: 1000000,
  quietMs: 30 * 60 * 1000,
  dayMax: 96,
  ring: 8,
  share: 0.9,
  maxTokens: 220,
  temperature: 0.3,
  rawMax: 520,
  sentenceMax: 200,
  sentencesMax: 3,
  slotsMin: 2,
  figuresEach: 3,
  textMax: 380,
  shortDays: 7,
  names: 3,
  leanMargin: 0.05,
  paceMin: 20 * 60000,
});

export const NOW_SWITCH = "FLOWS_NOW_READ";

export const nowMode = (env) => {
  const v = String((env && env[NOW_SWITCH]) ?? "").trim().toLowerCase();
  return v === "model" ? "model" : v === "rule" ? "rule" : "off";
};

export const NOW_SLOTS = Object.freeze({
  stretch: "the stretch this note covers, a whole phrase",
  premium: "premium in the windows the feed flagged in that stretch",
  leanWord: "the way that premium leaned, bullish or bearish",
  leanShare: "how much of the premium with a stated side leaned that way",
  dayLeanWord: "the way the whole day's flagged premium leans so far",
  dayLeanShare: "how much of it leans that way",
  tideNet: "the market's net option premium so far today, calls less puts",
  tideEdge: "where that stands in the day, a whole phrase",
  tideWay: "which way it moved over the stretch, rose or fell",
  tideMove: "how far it moved over the stretch",
  tideRatio: "that move against its usual move over as long a stretch",
  name1: "the name with the most premium in the stretch",
  name1Premium: "its premium",
  big: "the name of the largest window",
  bigRights: "that window's side, calls or puts",
  bigPremium: "that window's premium",
  bigShare: "the share of the stretch's premium that one window carried",
  pace: "premium a minute in the stretch against the day before it",
  priceName: "a leading name whose premium and price point opposite ways",
  priceLean: "the way its premium leaned",
  priceMove: "its price today, a whole phrase",
  shortShare: "the share of the premium that expires within the week",
  openingShare: "the share of the premium in windows that only opened positions",
  sweepShare: "the share of the premium swept across several exchanges",
});

export const NOW_SAYS = Object.freeze({
  turn: ["Premium in {{stretch}} leaned {{leanWord}}, against a {{dayLeanWord}} day.", "The stretch leaned {{leanWord}}, against a {{dayLeanWord}} day."],
  harder: ["Premium in {{stretch}} leaned {{leanWord}} harder than the day, {{leanShare}} against {{dayLeanShare}}.", "The stretch leaned {{leanWord}} harder than the day, {{leanShare}} against {{dayLeanShare}}."],
  lean: ["Premium in {{stretch}} leaned {{leanWord}}, {{leanShare}} of what was sided.", "The stretch leaned {{leanWord}}, {{leanShare}} of what was sided."],
  even: ["Premium in {{stretch}} was split evenly between the leans.", "The stretch was split evenly between the leans."],
  edge: ["The market's net tide is at {{tideEdge}}, {{tideNet}}.", "The market's net tide is at {{tideEdge}}, {{tideNet}}."],
  tide: ["The market's net tide {{tideWay}} {{tideMove}} in {{stretch}}, {{tideRatio}} its usual step.", "The market's net tide {{tideWay}} {{tideMove}}, {{tideRatio}} its usual step."],
  one: ["One window of {{big}} {{bigRights}} carried {{bigShare}} of the premium in {{stretch}}.", "One window of {{big}} {{bigRights}} carried {{bigShare}} of it."],
  only: ["One window of {{big}} {{bigRights}}, {{bigPremium}}, was all the flow in {{stretch}}.", "One window of {{big}} {{bigRights}} was all of it."],
  busy: ["Flow was heavy in {{stretch}}: {{premium}}, {{pace}} the day's pace.", "That was {{premium}}, {{pace}} the day's pace."],
  quiet: ["Flow was thin in {{stretch}}: {{premium}}, {{pace}} the day's pace.", "That was a thin {{premium}}, {{pace}} the day's pace."],
  price: ["{{priceName}} drew {{priceLean}} premium while the stock is {{priceMove}}.", "{{priceName}} drew {{priceLean}} premium while the stock is {{priceMove}}."],
  short: ["{{shortShare}} of the premium in {{stretch}} expires within the week.", "{{shortShare}} of it expires within the week."],
  opening: ["{{openingShare}} of the premium in {{stretch}} only opened positions.", "{{openingShare}} of it only opened positions."],
  sweep: ["{{sweepShare}} of the premium in {{stretch}} was swept across exchanges.", "{{sweepShare}} of it was swept across exchanges."],
  led: ["{{name1}} led {{stretch}} with {{name1Premium}} of {{premium}}.", "{{name1}} led with {{name1Premium}} of {{premium}}."],
  stayed: ["{{name1}} led again in {{stretch}}, with {{name1Premium}} of {{premium}}.", "{{name1}} led again, with {{name1Premium}} of {{premium}}."],
});

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const money = (v) => formatScaled(v, compactDp, "$");
const count = (n) => formatFixed(n, { dp: 0, group: true });
const msOf = (v) => (typeof v === "string" ? Date.parse(v) : NaN);

export function arrivalOf(row) {
  const t = msOf(row && row.firstAt);
  if (Number.isFinite(t)) return t;
  const s = msOf(row && row.spanStart);
  return Number.isFinite(s) ? s : null;
}

export const windowKey = (row) => String((row && row.oc) || "") + "|" + String((row && row.spanStart) || "") + "|" + String((row && row.t) || "");

export function sliceWindows(rows, fromMs, toMs) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== "object" || typeof row.t !== "string" || !row.t || !finite(row.prem) || row.prem <= 0) continue;
    const at = arrivalOf(row);
    if (at === null || at <= fromMs || at > toMs) continue;
    out.push(row);
  }
  return out;
}

const rightOf = (row) => (row.cp === "C" ? "call" : row.cp === "P" ? "put" : null);

function leanOf(rows) {
  const bull = emptyTotals();
  for (const row of rows) {
    const e = windowEntry(row);
    if (!e.ok) continue;
    const right = rightOf(row);
    if (right === null) continue;
    addEntry(bull, right === "call" ? e : { ...e, A: e.B, B: e.A });
  }
  return leanRead(bull);
}

function leanWord(read) {
  if (!read || read.share === null) return null;
  if (read.share >= 0.5 + NOW_READ.leanMargin) return "bullish";
  if (read.share <= 0.5 - NOW_READ.leanMargin) return "bearish";
  return "balanced";
}

const ownShare = (read, word) => (word === "bullish" ? read.share : word === "bearish" ? 1 - read.share : null);

const rightWord = (rows) => {
  let calls = 0, puts = 0;
  for (const row of rows) {
    if (row.cp === "C") calls += row.prem;
    else if (row.cp === "P") puts += row.prem;
  }
  return calls + puts > 0 ? (calls >= puts ? "calls" : "puts") : null;
};

const dayMs = (day) => Date.parse(day + "T00:00:00Z");

function shortOf(session) {
  const base = dayMs(session);
  return (row) => {
    const exp = dayMs(String(row.exp || ""));
    return Number.isFinite(base) && Number.isFinite(exp) && exp >= base && (exp - base) / 86400000 <= NOW_READ.shortDays;
  };
}

function byName(rows) {
  const names = new Map();
  for (const row of rows) {
    const n = names.get(row.t) || { t: row.t, premium: 0, windows: 0, rows: [] };
    n.premium += row.prem;
    n.windows += 1;
    n.rows.push(row);
    names.set(row.t, n);
  }
  return [...names.values()].sort((a, b) => (b.premium - a.premium) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
}

const DAY_SAID = Object.freeze({ low: "its low of the day", high: "its high of the day" });

const premiumOf = (rows) => rows.reduce((n, r) => n + r.prem, 0);
const shareOf = (rows, test) => {
  const total = premiumOf(rows);
  return total > 0 ? premiumOf(rows.filter(test)) / total : null;
};
const percent = (v) => (finite(v) ? formatFixed(100 * v, { dp: 0, suffix: "%" }) : null);
const partSaid = (rows, test) => {
  const total = premiumOf(rows);
  return total > 0 ? formatFixed((100 * premiumOf(rows.filter(test))) / total, { dp: 0, suffix: "%" }) : null;
};

function priceTurn(names, premium, moves) {
  if (!(moves instanceof Map)) return null;
  for (const n of names) {
    if (n.premium < STORY.priceShare * premium) break;
    const move = moves.get(n.t), word = leanWord(leanOf(n.rows));
    if (!finite(move) || Math.abs(move) < STORY.price || (word !== "bullish" && word !== "bearish")) continue;
    if ((word === "bullish") !== move > 0) return { t: n.t, word, move };
  }
  return null;
}

export function nowFacts(record, { fromMs, toMs, session, prev = null, tide = null, moves = null }) {
  const all = record && Array.isArray(record.rows) ? record.rows : [];
  const rows = sliceWindows(all, fromMs, toMs);
  const held = all.filter((r) => r && typeof r.t === "string" && finite(r.prem) && r.prem > 0 && arrivalOf(r) !== null && arrivalOf(r) <= toMs);
  const slots = {};
  const put = (k, v) => { if (typeof v === "string" && v !== "") slots[k] = v; };
  const premium = premiumOf(rows), names = byName(rows);
  const open = typeof session === "string" ? sessionOpen(session) : null;
  const minutes = count(Math.max(1, Math.round((toMs - fromMs) / 60000)));
  const lean = leanOf(rows), dayLean = held.length > rows.length ? leanOf(held) : null;
  const word = leanWord(lean), dayWord = dayLean ? leanWord(dayLean) : null;
  const big = rows.slice().sort((a, b) => (b.prem - a.prem) || (windowKey(a) < windowKey(b) ? -1 : 1))[0] || null;
  const early = held.filter((r) => arrivalOf(r) <= fromMs);
  const pace = rows.length && finite(open) && fromMs - open >= NOW_READ.paceMin && early.length ? (premium / (toMs - fromMs)) / (premiumOf(early) / (fromMs - open)) : null;
  const stayed = Boolean(names.length && prev && prev.session === session && Array.isArray(prev.tickers) && prev.tickers[0] === names[0].t);
  const market = tideRead(tide, fromMs, toMs);
  const turned = priceTurn(names, premium, moves);
  const inWeek = typeof session === "string" ? shortOf(session) : () => false;
  const opens = (r) => r.opening === true, swept = (r) => r.sweep === true;
  const read = {
    windows: rows.length, lean: lean.share, dayLean: dayLean ? dayLean.share : null, tide: market, pace, price: turned,
    bigShare: big ? big.prem / premium : null, short: shareOf(rows, inWeek), opening: shareOf(rows, opens), sweep: shareOf(rows, swept),
  };
  if (rows.length) {
    put("stretch", (finite(open) && fromMs === open ? "the first " : "the last ") + (minutes === "1" ? "minute" : minutes + " minutes"));
    put("premium", money(premium));
    if (word === "bullish" || word === "bearish") { put("leanWord", word); put("leanShare", percent(ownShare(lean, word))); }
    if (dayWord === "bullish" || dayWord === "bearish") { put("dayLeanWord", dayWord); put("dayLeanShare", percent(ownShare(dayLean, dayWord))); }
    put("name1", names[0].t);
    put("name1Premium", money(names[0].premium));
    put("big", big.t);
    put("bigRights", rightWord([big]));
    put("bigPremium", money(big.prem));
    put("bigShare", rows.length > 1 ? partSaid(rows, (r) => r === big) : null);
    put("pace", finite(pace) ? formatFixed(pace, { dp: 1, suffix: "x" }) : null);
    put("shortShare", partSaid(rows, inWeek));
    put("openingShare", partSaid(rows, opens));
    put("sweepShare", partSaid(rows, swept));
    if (turned) { put("priceName", turned.t); put("priceLean", turned.word); put("priceMove", (turned.move > 0 ? "up " : "down ") + formatFixed(100 * Math.abs(turned.move), { dp: 1, suffix: "%" }) + " today"); }
    if (market) {
      put("tideNet", money(market.net));
      put("tideEdge", market.edge ? DAY_SAID[market.edge] : null);
      put("tideWay", market.move > 0 ? "rose" : market.move < 0 ? "fell" : null);
      put("tideMove", money(Math.abs(market.move)));
      put("tideRatio", finite(market.ratio) ? formatFixed(market.ratio, { dp: 1, suffix: "x" }) : null);
    }
  }
  return {
    v: NOW_READ.v, session: typeof session === "string" ? session : null, fromMs, toMs,
    n: rows.length, premium, keys: rows.map(windowKey).sort(),
    tickers: names.map((n) => n.t), slots, stayed, findings: rows.length ? findingsOf(read) : [],
  };
}

export function nowDue(facts, prev, { at, sent = 0 }) {
  if (!facts || facts.n === 0) return { due: false, why: "quiet" };
  if (sent >= NOW_READ.dayMax) return { due: false, why: "day-max" };
  if (facts.n >= NOW_READ.minWindows && facts.premium >= NOW_READ.minPremium) return { due: true, why: "flow" };
  const since = prev && finite(prev.to) ? at - prev.to : Infinity;
  if (since >= NOW_READ.quietMs) return { due: true, why: "interval" };
  return { due: false, why: "thin" };
}

const SHOWS = Object.freeze({ one: true, only: true, price: true, led: true, stayed: true });
const NAMES_STRETCH = /\{\{stretch\}\}/;

export const NOW_SYSTEM = [
  "You write the Neuron's live note: what has just changed in option flow, for a professional who glances at one small tile.",
  "You are given the points that stand out, the weightiest first, each as a plain sentence. Join them into two short sentences, three at most, under forty words in all, so that they read as one thought: the first point is the finding, the others are its evidence or its limit. Use words such as on, though, but, so, with and while to show how one bears on the next.",
  "Keep every slot such as {{premium}} exactly as it is written, use only the slots in the points, use each once, and put at most three figures in a sentence. Never type a digit, a ticker, a number word, a share in words such as most or majority, or the words bullish and bearish.",
  "Add no fact and no cause. Leave a point out rather than crowd a sentence. Do not start every note the same way.",
  "Never say who traded, why they traded, or what any price will do. Never use the words insider, informed, smart money, whale, will, would, could, might, likely, expect, suggest, indicate, signal, imply, prove, confirm, buy, sell, you or we.",
  "Example. Points: 1. Premium in {{stretch}} leaned {{leanWord}}, against a {{dayLeanWord}} day. 2. One window of {{big}} {{bigRights}} carried {{bigShare}} of it. Note: Premium turned {{leanWord}} in {{stretch}}, against a {{dayLeanWord}} day. It rests on one window of {{big}} {{bigRights}}, {{bigShare}} of the total.",
  "Example. Points: 1. The market's net tide is at {{tideEdge}}, {{tideNet}}. 2. The stretch leaned {{leanWord}}, against a {{dayLeanWord}} day. Note: The market's net tide sits at {{tideEdge}}, {{tideNet}}, though premium in {{stretch}} leaned {{leanWord}}.",
  "No markup, no list, no quotation marks, no heading. Answer with the note alone.",
].join("\n");

export function pointsOf(facts) {
  const s = facts.slots;
  if (!s.premium) return [];
  const has = (id) => [...NOW_SAYS[id][0].matchAll(SLOT_RE)].every((m) => Object.hasOwn(s, m[1]));
  const ids = facts.findings.map((x) => x.id).filter(has);
  const show = facts.n === 1 ? "only" : facts.stayed ? "stayed" : "led";
  const picked = ids.length ? [ids[0]] : [show];
  if (!SHOWS[picked[0]]) picked.push(ids.slice(1).find((id) => SHOWS[id]) || show);
  const rest = ids.find((id) => !picked.includes(id) && !(id === "quiet" && picked.includes("only")));
  if (rest) picked.push(rest);
  const out = [];
  for (const id of picked.slice(0, NOW_READ.sentencesMax)) out.push({ id, raw: NOW_SAYS[id][out.some((p) => NAMES_STRETCH.test(p.raw)) ? 1 : 0] });
  return out;
}

export function nowPrompt(facts) {
  const points = pointsOf(facts);
  const lines = ["Points:", ...points.map((p, i) => i + 1 + ". " + p.raw), "", "What the slots will print:"];
  const shown = [...new Set(points.flatMap((p) => [...p.raw.matchAll(SLOT_RE)].map((m) => m[1])))];
  for (const k of shown) lines.push("{{" + k + "}}: " + facts.slots[k] + ", " + NOW_SLOTS[k]);
  return { system: NOW_SYSTEM, user: lines.join("\n"), shown };
}

const LEAN_TYPED = /\b(?:bullish|bearish|bulls?|bears?)\b/i;
const IDIOM = /\b(largest|biggest)\s+single\b/gi;
const ONE_WINDOW = /\b(?:one|a single)\s+(window)\b/gi;
const SHARE_TYPED = /\b(?:most of|majority|bulk|mostly|nearly all|almost all|predominantly|largely|chiefly|mainly|minority)\b/i;

export function vetNowSentence(sentence, facts) {
  const used = [];
  for (const m of sentence.matchAll(SLOT_RE)) {
    const name = m[1];
    if (!Object.prototype.hasOwnProperty.call(NOW_SLOTS, name)) return { ok: false, why: "unknown-slot", culprit: name };
    if (!Object.prototype.hasOwnProperty.call(facts.slots, name)) return { ok: false, why: "empty-slot", culprit: name };
    used.push(name);
  }
  const figures = [...new Set(used)].filter((k) => k !== "stretch" && /\d/.test(facts.slots[k]));
  if (figures.length > NOW_READ.figuresEach) return { ok: false, why: "dense", culprit: figures.join(",") };
  if (fillNow(sentence, facts).length > NOW_READ.sentenceMax) return { ok: false, why: "long", culprit: sentence.slice(0, 40) };
  const bare = guardText(sentence.replace(SLOT_RE, " ")).replace(/\s+/g, " ").replace(IDIOM, "$1").replace(ONE_WINDOW, "$1").trim();
  if (DIGIT.test(bare)) return { ok: false, why: "digit", culprit: (/\S*[0-9]\S*/.exec(bare) || [""])[0] };
  if (MARKUP.test(bare)) return { ok: false, why: "markup", culprit: (MARKUP.exec(bare) || [""])[0] };
  for (const [why, re] of LEXICON) {
    const m = re.exec(bare);
    if (m) return { ok: false, why, culprit: m[0] };
  }
  const lean = LEAN_TYPED.exec(bare);
  if (lean) return { ok: false, why: "lean-typed", culprit: lean[0] };
  const share = SHARE_TYPED.exec(bare);
  if (share) return { ok: false, why: "share-typed", culprit: share[0] };
  const words = bare.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
  const startsBare = !/^\s*\{\{/.test(sentence);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === "TRT" || w === "Neuron") continue;
    if (/^[A-Z]{2,}$/.test(w)) return { ok: false, why: "entity", culprit: w };
    if (/^[A-Z]/.test(w) && !(i === 0 && startsBare)) return { ok: false, why: "entity", culprit: w };
  }
  if (!/[.!?]$/.test(sentence.trim())) return { ok: false, why: "unfinished", culprit: sentence.slice(-20) };
  return { ok: true, used };
}

export function fillNow(raw, facts) {
  const text = raw.replace(SLOT_RE, (_, name) => facts.slots[name]);
  return text.replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase());
}

export function vetNow(text, facts, { flagged = null } = {}) {
  const raw = parseNote(text);
  if (raw === null) return { ok: false, why: "unparsable", culprit: "", dropped: [] };
  if (CHAT.test(raw)) return { ok: false, why: "chat", culprit: "", dropped: [] };
  if (raw.length > NOW_READ.rawMax * 2) return { ok: false, why: "overlong", culprit: "", dropped: [] };
  const kept = [];
  const dropped = [];
  for (const s of splitSentences(raw)) {
    const v = flagged && flagged.has(s) ? flaggedAs(flagged, s) : vetNowSentence(s, facts);
    if (v.ok) kept.push({ s, used: v.used });
    else dropped.push({ why: v.why, culprit: v.culprit });
  }
  const chosen = kept.slice(0, NOW_READ.sentencesMax);
  const out = chosen.map((k) => k.s).join(" ");
  const used = new Set(chosen.flatMap((k) => k.used));
  const first = dropped[0] || { why: "", culprit: "" };
  if (!chosen.length) return { ok: false, why: first.why || "empty", culprit: first.culprit, dropped };
  if (used.size < NOW_READ.slotsMin) return { ok: false, why: "ungrounded", culprit: [...used].join(","), dropped };
  const filled = fillNow(out, facts);
  if (filled.length > NOW_READ.textMax) return { ok: false, why: "overlong", culprit: "", dropped };
  return { ok: true, raw: out, text: filled, sentences: kept.map((k) => k.s), dropped: dropped.concat(kept.slice(NOW_READ.sentencesMax).map(() => ({ why: "extra", culprit: "" }))) };
}

export function ruleNow(facts) {
  const raw = pointsOf(facts).map((p) => p.raw).join(" ");
  return raw ? { raw, text: fillNow(raw, facts) } : null;
}

export function nowNote(facts, said, at) {
  return {
    v: NOW_READ.v, session: facts.session, from: facts.fromMs, to: facts.toMs, at,
    n: facts.n, premium: finite(facts.premium) ? facts.premium : null, tickers: facts.tickers.slice(0, NOW_READ.names),
    text: said.text, llm: said.llm === true, model: said.llm ? said.model || null : null, guard: said.guard || null,
  };
}

export function validNow(note) {
  return Boolean(note) && typeof note === "object" && note.v === NOW_READ.v && typeof note.text === "string" && note.text !== "" &&
    finite(note.from) && finite(note.to) && note.from < note.to && finite(note.at) && typeof note.llm === "boolean";
}

export function ringOf(prev, note, session) {
  const kept = (Array.isArray(prev) ? prev : []).filter((n) => validNow(n) && n.session === session);
  return kept.concat(note).slice(-NOW_READ.ring);
}
