import { CHAT, DIGIT, LEXICON, MARKUP, SLOT_RE, parseNote, splitSentences } from "./flows-fall-note.js";
import { guardText } from "./flows-ask.js";
import { compactDp, formatFixed, formatScaled } from "./flows-display-round.js";
import { addEntry, emptyTotals, leanRead, windowEntry } from "./flows-sides.js";
import { clock } from "./flows-time.js";

export const NOW_READ = Object.freeze({
  v: 1,
  minWindows: 3,
  minPremium: 1000000,
  quietMs: 30 * 60 * 1000,
  dayMax: 96,
  ring: 8,
  share: 0.9,
  maxTokens: 340,
  temperature: 0.2,
  rawMax: 700,
  sentenceMax: 260,
  sentencesMax: 4,
  slotsMin: 3,
  textMax: 960,
  shortDays: 7,
  names: 3,
  leanMargin: 0.05,
});

export const NOW_SWITCH = "FLOWS_NOW_READ";

export const nowMode = (env) => {
  const v = String((env && env[NOW_SWITCH]) ?? "").trim().toLowerCase();
  return v === "model" ? "model" : v === "rule" ? "rule" : "off";
};

export const NOW_SLOTS = Object.freeze({
  from: "the time the stretch opened",
  to: "the time the stretch closed",
  windows: "flagged windows that arrived in the stretch",
  premium: "premium in those windows",
  rightSaid: "the larger of calls and puts in that premium, with its share",
  leanSaid: "a whole phrase for how the premium with a stated side leaned (calls on the ask side and puts on the bid side are bullish by convention); write it right after the words the premium with a stated side leaned",
  sided: "the share of the premium with a stated ask or bid side",
  sweepShare: "the share of the premium in sweeps across several exchanges",
  openingShare: "the share of the premium in windows that only opened positions",
  shortShare: "the share of the premium expiring within the week",
  name1: "the name with the most premium in the stretch",
  name1Premium: "its premium",
  name1Windows: "its flagged windows",
  name1Right: "its larger side, calls or puts",
  name1Lean: "its lean by the same convention",
  name2: "the name with the second most premium",
  name2Premium: "its premium",
  name2Windows: "its flagged windows",
  name2Right: "its larger side, calls or puts",
  name2Lean: "its lean by the same convention",
  name3: "the name with the third most premium",
  name3Premium: "its premium",
  name3Windows: "its flagged windows",
  name3Right: "its larger side, calls or puts",
  name3Lean: "its lean by the same convention",
  big: "the name of the largest window",
  bigRight: "that window's right, call or put",
  bigStrike: "that window's strike",
  bigExpiry: "that window's expiry date",
  bigPremium: "that window's premium",
  dayWindows: "flagged windows the site holds for the session so far",
  dayPremium: "their premium",
  dayShare: "the share of the session's flagged premium so far that this stretch carried",
  dayLeanSaid: "a whole phrase for how the premium with a stated side leaned over the whole session so far, by the same convention; write it right after the words over the session so far it was",
  vsPrev: "a whole phrase for how this stretch's premium compared with the stretch before; write it after a comma that follows the premium",
  carry: "a whole clause naming the names that also led the stretch before; write it as a sentence of its own",
  topShare: "the share of the stretch's premium that the leading names listed above carried together",
  bigShare: "the share of the stretch's premium that the largest window carried",
});

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const money = (v) => formatScaled(v, compactDp, "$");
const pct = (num, den) => (finite(num) && finite(den) && den > 0 ? formatFixed((100 * num) / den, { dp: 0, suffix: "%" }) : null);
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

function leanPhrase(read) {
  const word = leanWord(read);
  if (word === null) return null;
  if (word === "balanced") return "evenly by convention";
  const side = word === "bullish" ? read.share : 1 - read.share;
  return formatFixed(100 * side, { dp: 0, suffix: "%" }) + " " + word + " by convention";
}

function rightPhrase(rows) {
  let calls = 0;
  let puts = 0;
  for (const row of rows) {
    if (row.cp === "C") calls += row.prem;
    else if (row.cp === "P") puts += row.prem;
  }
  const total = calls + puts;
  if (total <= 0) return null;
  return calls >= puts ? pct(calls, total) + " calls" : pct(puts, total) + " puts";
}

function shareWhere(rows, test) {
  const total = rows.reduce((n, r) => n + r.prem, 0);
  const part = rows.reduce((n, r) => n + (test(r) ? r.prem : 0), 0);
  return total > 0 ? pct(part, total) : null;
}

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

const strikeSaid = (k) => (finite(k) && k > 0 ? formatFixed(k, { dp: Number.isInteger(k) ? 0 : 2, prefix: "$", group: true }) : null);

const joinNames = (list) => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]);

function versus(premium, prev) {
  if (!prev || !finite(prev.premium) || prev.premium <= 0 || !(premium > 0)) return null;
  const r = premium / prev.premium;
  if (r >= 1.25 || r <= 0.8) return formatFixed(r, { dp: 1, suffix: "x" }) + " the premium of the stretch before";
  return "level with the stretch before in premium";
}

export function nowFacts(record, { fromMs, toMs, session, prev = null }) {
  const all = record && Array.isArray(record.rows) ? record.rows : [];
  const rows = sliceWindows(all, fromMs, toMs);
  const slots = {};
  const put = (k, v) => { if (typeof v === "string" && v !== "") slots[k] = v; };
  const premium = rows.reduce((n, r) => n + r.prem, 0);
  put("from", clock(fromMs));
  put("to", clock(toMs));
  put("windows", rows.length ? count(rows.length) : null);
  put("premium", rows.length ? money(premium) : null);
  put("rightSaid", rightPhrase(rows));
  const lean = leanOf(rows);
  put("leanSaid", leanPhrase(lean));
  put("sided", rows.length && lean.coverage !== null ? formatFixed(100 * lean.coverage, { dp: 0, suffix: "%" }) : null);
  put("sweepShare", rows.length ? shareWhere(rows, (r) => r.sweep === true) : null);
  put("openingShare", rows.length ? shareWhere(rows, (r) => r.opening === true) : null);
  put("shortShare", rows.length && typeof session === "string" ? shareWhere(rows, shortOf(session)) : null);
  const names = byName(rows);
  names.slice(0, NOW_READ.names).forEach((n, i) => {
    const k = "name" + (i + 1);
    put(k, n.t);
    put(k + "Premium", money(n.premium));
    put(k + "Windows", count(n.windows));
    const calls = n.rows.reduce((s, r) => s + (r.cp === "C" ? r.prem : 0), 0);
    const puts = n.rows.reduce((s, r) => s + (r.cp === "P" ? r.prem : 0), 0);
    put(k + "Right", calls + puts > 0 ? (calls >= puts ? "calls" : "puts") : null);
    put(k + "Lean", leanWord(leanOf(n.rows)));
  });
  const big = rows.slice().sort((a, b) => (b.prem - a.prem) || (windowKey(a) < windowKey(b) ? -1 : 1))[0] || null;
  if (big) {
    put("big", big.t);
    put("bigRight", rightOf(big));
    put("bigStrike", strikeSaid(big.k));
    put("bigExpiry", typeof big.exp === "string" && /^\d{4}-\d{2}-\d{2}$/.test(big.exp) ? big.exp : null);
    put("bigPremium", money(big.prem));
  }
  const held = all.filter((r) => r && typeof r.t === "string" && finite(r.prem) && r.prem > 0 && arrivalOf(r) !== null && arrivalOf(r) <= toMs);
  put("dayWindows", held.length ? count(held.length) : null);
  const dayTotal = held.reduce((n, r) => n + r.prem, 0);
  put("dayPremium", held.length ? money(dayTotal) : null);
  const earlier = held.length > rows.length;
  put("dayShare", rows.length && earlier ? pct(premium, dayTotal) : null);
  put("dayLeanSaid", earlier ? leanPhrase(leanOf(held)) : null);
  put("topShare", rows.length > 3 ? pct(names.slice(0, NOW_READ.names).reduce((n, x) => n + x.premium, 0), premium) : null);
  put("bigShare", rows.length > 1 && big ? pct(big.prem, premium) : null);
  const before = prev && prev.session === session && Array.isArray(prev.tickers) ? prev.tickers.slice(0, NOW_READ.names) : [];
  put("vsPrev", prev && prev.session === session ? versus(premium, prev) : null);
  const again = names.slice(0, NOW_READ.names).map((n) => n.t).filter((t) => before.includes(t));
  put("carry", again.length ? joinNames(again) + " also led the stretch before" : null);
  return {
    v: NOW_READ.v, session: typeof session === "string" ? session : null, fromMs, toMs,
    n: rows.length, premium, keys: rows.map(windowKey).sort(),
    tickers: names.map((n) => n.t), slots,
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

export const NOW_SYSTEM = [
  "You write the Neuron's live note on the option flow that a feed flagged in one stretch of the session, for a live page.",
  "Write three or four sentences in plain English, one after another with no blank line, and never more than four. The first sentence may be read alone on a small card, so it carries the most important facts.",
  "Write a slot such as {{premium}} wherever a figure, a name, a side or a lean goes, using only the slots listed. Never type a digit, a ticker or a number word, and that includes words such as single, one, seven, dozen and half.",
  "Keep each sentence under forty words and use at most six slots in a sentence.",
  "First sentence: how much was flagged and when, how it compared with the stretch before when the slot vsPrev is listed, and the name with the most premium, for example: From {{from}} to {{to}}, {{windows}} flagged windows carried {{premium}}, {{vsPrev}}, led by {{name1}} at {{name1Premium}}. Leave the comparison out when vsPrev is not listed.",
  "Second sentence: how it split and where else it gathered, using the larger side, the next names with the most premium and the largest single window.",
  "Third sentence: the lean of the premium with a stated side, for example: The premium with a stated side leaned {{leanSaid}}, with {{sided}} of it on a stated side. When the slot dayLeanSaid is listed, end that sentence with: and over the session so far it was {{dayLeanSaid}}. When the lean is not listed, give one more measured share instead, such as sweeps, opening positions or short expiries.",
  "Fourth sentence, only when a context slot is listed: the stretch's place in the session so far, for example: This was {{dayShare}} of the session's flagged premium so far. When the slot carry is listed, end that sentence with a semicolon and the slot, as in: ...so far; {{carry}}. Put the full stop right after the last slot of a sentence.",
  "Say what is new, not only what is large: prefer a name or a share that differs from the stretch before.",
  "Describe the flow only. Never say who traded, why they traded, or what any price will do. Never type the words bullish or bearish: the lean slots carry them.",
  "Never type a share in words, such as most of, the majority or mostly: the share slots carry every share.",
  "Never use the words insider, informed, smart money, whale, will, would, could, might, likely, expect, suggest, indicate, signal, imply, prove, confirm, buy, sell, you or we.",
  "No markup, no list, no quotation marks, no heading. Answer with the note alone.",
].join("\n");

export function nowPrompt(facts) {
  const lines = ["Slots (slot, value, meaning):"];
  for (const [k, v] of Object.entries(facts.slots)) lines.push("{{" + k + "}}: " + v + ", " + NOW_SLOTS[k]);
  lines.push("");
  lines.push("The windows are the feed's flagged windows that the site holds for the session, the largest by premium.");
  if (facts.slots.dayShare || facts.slots.vsPrev || facts.slots.carry || facts.slots.dayLeanSaid) lines.push("The context slots compare this stretch with the session so far and with the stretch before.");
  lines.push("A side is the trade's side against the quote: the ask side or the bid side. The lean is a convention, not a measure of intent.");
  if (!facts.slots.leanSaid) lines.push("Too little of the premium had a stated side to give a lean.");
  return { system: NOW_SYSTEM, user: lines.join("\n") };
}

const LEAN_TYPED = /\b(?:bullish|bearish|bulls?|bears?)\b/i;
const IDIOM = /\b(largest|biggest)\s+single\b/gi;
const SHARE_TYPED = /\b(?:most of|majority|bulk|mostly|nearly all|almost all|predominantly|largely|chiefly|mainly|minority)\b/i;

export function vetNowSentence(sentence, facts) {
  const used = [];
  for (const m of sentence.matchAll(SLOT_RE)) {
    const name = m[1];
    if (!Object.prototype.hasOwnProperty.call(NOW_SLOTS, name)) return { ok: false, why: "unknown-slot", culprit: name };
    if (!Object.prototype.hasOwnProperty.call(facts.slots, name)) return { ok: false, why: "empty-slot", culprit: name };
    used.push(name);
  }
  if (fillNow(sentence, facts).length > NOW_READ.sentenceMax) return { ok: false, why: "long", culprit: sentence.slice(0, 40) };
  const bare = guardText(sentence.replace(SLOT_RE, " ")).replace(/\s+/g, " ").replace(IDIOM, "$1").trim();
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
  const text = raw.replace(SLOT_RE, (_, name) => facts.slots[name]).replace(/\b1 (flagged )?windows\b/g, "1 $1window");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function vetNow(text, facts) {
  const raw = parseNote(text);
  if (raw === null) return { ok: false, why: "unparsable", culprit: "", dropped: [] };
  if (CHAT.test(raw)) return { ok: false, why: "chat", culprit: "", dropped: [] };
  if (raw.length > NOW_READ.rawMax * 2) return { ok: false, why: "overlong", culprit: "", dropped: [] };
  const kept = [];
  const dropped = [];
  for (const part of splitSentences(raw)) {
    const s = /^\{\{\s*carry\s*\}\}$/.test(part) ? part + "." : part;
    const v = vetNowSentence(s, facts);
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
  return { ok: true, raw: out, text: filled, dropped: dropped.concat(kept.slice(NOW_READ.sentencesMax).map(() => ({ why: "extra", culprit: "" }))) };
}

export function ruleNow(facts) {
  const s = facts.slots;
  const parts = [];
  if (s.windows && s.premium) {
    parts.push("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}" + (s.vsPrev ? ", {{vsPrev}}" : "") + (s.name1 && s.name1Premium ? ", led by {{name1}} at {{name1Premium}}" : "") + ".");
  }
  const side = s.rightSaid ? "The larger side was {{rightSaid}}" : "";
  const big = s.big && s.bigPremium
    ? "the largest window was {{big}}" + (s.bigRight ? " {{bigRight}}" : "") + (s.bigStrike ? " at the {{bigStrike}} strike" : "") + " for {{bigPremium}}"
    : "";
  if (side && big) parts.push(side + ", and " + big + ".");
  else if (side) parts.push(side + ".");
  else if (big) parts.push(big.charAt(0).toUpperCase() + big.slice(1) + ".");
  if (s.leanSaid) parts.push("The premium with a stated side was {{leanSaid}}" + (s.dayLeanSaid ? ", and over the session so far it was {{dayLeanSaid}}" : "") + ".");
  if (s.dayShare) parts.push("This was {{dayShare}} of the session's flagged premium so far" + (s.carry ? "; {{carry}}" : "") + ".");
  else if (s.carry) parts.push("{{carry}}.");
  const raw = parts.join(" ");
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
