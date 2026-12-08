import { guardText } from "./flows-ask.js";
import { CHAT, DIGIT, LEXICON, MARKUP, SLOT_RE, parseNote, spanText, splitSentences } from "./flows-fall-note.js";
import { compactDp, fixedHalfUp, formatScaled } from "./flows-display-round.js";
import { realDay } from "./flows-fall.js";

export const FALL_DEBRIEF = Object.freeze({
  v: 1,
  maxTokens: 320,
  temperature: 0.2,
  rawMax: 900,
  sentenceMax: 300,
  sentencesMax: 3,
  slotsMin: 3,
  textMax: 1400,
  recordMax: 320,
  leaders: 3,
  far: 2,
  rich: 5,
});

export const FALL_DEBRIEF_SLOTS = Object.freeze({
  day: "the session's date",
  clusters: "how many clusters scored strong, with the word cluster or clusters",
  split: "what was bought: calls, puts or both, with the counts",
  premium: "premium paid in all the strong clusters",
  names: "how many different names, with the word name or names",
  leaders: "the strong clusters with the most premium, each with its premium",
  followed: "how many strong clusters a headline on their name followed after their first print",
  followedLead: "the cluster a headline followed soonest, and how soon",
  quiet: "how many came with no headline in the two hours before their first print and none after",
  far: "how many had a best strike two typical moves or more from the price",
  rich: "how many had a best print priced five volatility points or more above the name's 30-day level",
  sweeps: "how many held a print that swept several exchanges",
});

export const FALL_DEBRIEF_ORDER = Object.freeze(["followed", "quiet", "far", "rich", "sweeps"]);

const DAYS = Object.freeze(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
const MON = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
const counted = (n, one, many) => grouped(n) + " " + (n === 1 ? one : many);
const money = (dollars) => (finite(dollars) && dollars > 0 ? formatScaled(dollars, compactDp, "$") : null);
const rightText = (r) => (r === "c" ? "calls" : r === "p" ? "puts" : null);
const nameOf = (c) => c.t + " " + rightText(c.r);

export function dayText(session) {
  if (!realDay(session)) return null;
  const d = new Date(session + "T00:00:00Z");
  return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MON[d.getUTCMonth()];
}

export function shareText(k, n) {
  if (!Number.isSafeInteger(k) || !Number.isSafeInteger(n) || k < 1 || n < 1 || k > n) return null;
  if (k === n) return n === 1 ? "it" : "all " + grouped(n) + " of them";
  return grouped(k) + " of them";
}

export function splitText(calls, puts) {
  if (!Number.isSafeInteger(calls) || !Number.isSafeInteger(puts) || calls < 0 || puts < 0 || calls + puts < 1) return null;
  if (calls && puts) return grouped(calls) + " on calls bought and " + grouped(puts) + " on puts bought";
  const all = calls + puts > 1 ? "all on " : "on ";
  return all + (calls ? "calls" : "puts") + " bought";
}

export function leadersText(rows) {
  const parts = rows.map((c) => nameOf(c) + " at " + money(c.pc / 100));
  if (!parts.length) return null;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] + ", then " + parts[1];
  return parts[0] + ", then " + parts.slice(1, -1).join(", ") + " and " + parts[parts.length - 1];
}

const soonText = (min) => (min === 0 ? "within a minute" : spanText(min * 60000));

export function debriefFacts(doc) {
  if (!doc || typeof doc !== "object" || !realDay(doc.session) || !Array.isArray(doc.clusters)) return null;
  const cs = doc.clusters.filter((c) => c && typeof c.t === "string" && c.t && (c.r === "c" || c.r === "p") && finite(c.pc) && c.pc > 0);
  const n = cs.length;
  const slots = {};
  const day = dayText(doc.session);
  if (day) slots.day = day;
  const counts = { n, calls: 0, puts: 0, followed: 0, quiet: 0, far: 0, rich: 0, sweeps: 0 };
  if (!n) return { session: doc.session, n, slots, counts, leaders: [] };
  let pc = 0;
  let soon = null;
  for (const c of cs) {
    if (c.r === "c") counts.calls++;
    else counts.puts++;
    pc += c.pc;
    const after = Number.isSafeInteger(c.na) && c.na >= 0 ? c.na : null;
    if (after !== null) {
      counts.followed++;
      if (soon === null || after < soon.na || (after === soon.na && c.pc > soon.pc)) soon = { ...c, na: after };
    }
    if (c.nb === 0 && after === null) counts.quiet++;
    if (finite(c.z) && c.z >= FALL_DEBRIEF.far) counts.far++;
    if (finite(c.ivg) && c.ivg >= FALL_DEBRIEF.rich) counts.rich++;
    if (Number.isSafeInteger(c.sw) && c.sw > 0) counts.sweeps++;
  }
  const leaders = cs.slice().sort((a, b) => (b.pc - a.pc) || (b.s - a.s) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, FALL_DEBRIEF.leaders);
  slots.clusters = counted(n, "cluster", "clusters");
  slots.split = splitText(counts.calls, counts.puts);
  slots.premium = money(pc / 100);
  slots.names = counted(new Set(cs.map((c) => c.t)).size, "name", "names");
  slots.leaders = leadersText(leaders);
  for (const k of FALL_DEBRIEF_ORDER) {
    const v = shareText(counts[k], n);
    if (v) slots[k] = v;
  }
  if (soon) {
    const when = soonText(soon.na);
    if (when) slots.followedLead = nameOf(soon) + ", " + when + " after its first print";
  }
  for (const k of Object.keys(slots)) if (slots[k] === null || slots[k] === undefined) delete slots[k];
  return { session: doc.session, n, slots, counts, leaders: leaders.map((c) => c.id) };
}

export const DEBRIEF_SYSTEM = [
  "You write the Neuron's debrief of one session of the Waterfall, a page that flags option prints by a stated rule.",
  "Write two sentences in plain English, three at most.",
  "Write a slot such as {{premium}} wherever a figure, a date or a name goes, using only the slots listed. Never type a digit, a number word or a ticker.",
  "First sentence: how many clusters scored strong on the day, what was bought and the premium, with the leaders.",
  "Then what stood out among them, using only the slots given: the ones a headline followed after their first print, the ones that came with no headline at all, the ones far from the price, the ones priced above their usual volatility, the ones that swept.",
  "Describe the prints only. Never say who traded, why they traded, or what the price will do.",
  "Never use the words insider, informed, smart money, whale, will, would, could, might, likely, expect, suggest, indicate, signal, imply, prove, confirm, buy, sell, you or we.",
  "No markup, no list, no quotation marks, no heading. Answer with the debrief alone.",
].join("\n");

export function debriefPrompt(facts) {
  const lines = ["Slots (slot, value, meaning):"];
  for (const [k, v] of Object.entries(facts.slots)) lines.push("{{" + k + "}}: " + v + ", " + FALL_DEBRIEF_SLOTS[k]);
  lines.push("");
  lines.push("Every strong cluster was bought above the midpoint, out of the money, with the day's volume past the contract's open interest.");
  if (!facts.slots.followed) lines.push("No headline on a strong cluster's name came after its first print.");
  if (!facts.slots.far && !facts.slots.rich) lines.push("None sat two typical moves from the price or was priced five points above its usual volatility.");
  return { system: DEBRIEF_SYSTEM, user: lines.join("\n") };
}

export function vetDebriefSentence(sentence, facts) {
  const used = [];
  for (const m of sentence.matchAll(SLOT_RE)) {
    const name = m[1];
    if (!Object.prototype.hasOwnProperty.call(FALL_DEBRIEF_SLOTS, name)) return { ok: false, why: "unknown-slot", culprit: name };
    if (!Object.prototype.hasOwnProperty.call(facts.slots, name)) return { ok: false, why: "empty-slot", culprit: name };
    used.push(name);
  }
  if (sentence.length > FALL_DEBRIEF.sentenceMax) return { ok: false, why: "long", culprit: sentence.slice(0, 40) };
  const bare = guardText(sentence.replace(SLOT_RE, " ")).replace(/\s+/g, " ").trim();
  if (DIGIT.test(bare)) return { ok: false, why: "digit", culprit: (/\S*[0-9]\S*/.exec(bare) || [""])[0] };
  if (MARKUP.test(bare)) return { ok: false, why: "markup", culprit: (MARKUP.exec(bare) || [""])[0] };
  for (const [why, re] of LEXICON) {
    const m = re.exec(bare);
    if (m) return { ok: false, why, culprit: m[0] };
  }
  const words = bare.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
  const startsBare = !/^\s*\{\{/.test(sentence);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === "Neuron" || w === "Waterfall") continue;
    if (/^[A-Z]{2,}$/.test(w)) return { ok: false, why: "entity", culprit: w };
    if (/^[A-Z]/.test(w) && !(i === 0 && startsBare)) return { ok: false, why: "entity", culprit: w };
  }
  if (!/[.!?]$/.test(sentence.trim())) return { ok: false, why: "unfinished", culprit: sentence.slice(-20) };
  return { ok: true, used };
}

export function fillDebrief(raw, facts) {
  const text = raw.replace(SLOT_RE, (_, name) => facts.slots[name]);
  return text.replace(/(^|[.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase());
}

export function vetDebrief(text, facts) {
  const raw = parseNote(text);
  if (raw === null) return { ok: false, why: "unparsable", culprit: "", dropped: [] };
  if (CHAT.test(raw)) return { ok: false, why: "chat", culprit: "", dropped: [] };
  if (raw.length > FALL_DEBRIEF.rawMax * 2) return { ok: false, why: "overlong", culprit: "", dropped: [] };
  const kept = [];
  const dropped = [];
  for (const s of splitSentences(raw)) {
    const v = vetDebriefSentence(s, facts);
    if (v.ok) kept.push({ s, used: v.used });
    else dropped.push({ why: v.why, culprit: v.culprit });
  }
  const chosen = kept.slice(0, FALL_DEBRIEF.sentencesMax);
  const first = dropped[0] || { why: "", culprit: "" };
  if (!chosen.length) return { ok: false, why: first.why || "empty", culprit: first.culprit, dropped };
  const slots = new Set(chosen.flatMap((k) => k.used));
  if (slots.size < Math.min(FALL_DEBRIEF.slotsMin, Object.keys(facts.slots).length)) return { ok: false, why: "ungrounded", culprit: [...slots].join(","), dropped };
  if (!slots.has("clusters") || !(slots.has("premium") || slots.has("leaders"))) return { ok: false, why: "incomplete", culprit: [...slots].join(","), dropped };
  const out = chosen.map((k) => k.s).join(" ");
  if (out.length > FALL_DEBRIEF.rawMax) return { ok: false, why: "overlong", culprit: "", dropped };
  const filled = fillDebrief(out, facts);
  if (filled.length > FALL_DEBRIEF.textMax) return { ok: false, why: "overlong", culprit: "", dropped };
  return { ok: true, raw: out, text: filled, dropped: dropped.concat(kept.slice(FALL_DEBRIEF.sentencesMax).map(() => ({ why: "extra", culprit: "" }))) };
}

const FEATURE_SAID = Object.freeze({
  followed: (s) => "a headline on the name followed {{followed}}" + (s.followedLead ? ", the soonest {{followedLead}}" : ""),
  quiet: () => "{{quiet}} came with no headline before or after",
  far: () => "{{far}} sat two typical moves or more from the price",
  rich: () => "{{rich}} paid a volatility five points or more above the name's 30-day level",
  sweeps: () => "{{sweeps}} swept several exchanges",
});

export function ruleDebrief(facts) {
  if (!facts || !facts.slots || !facts.slots.day) return null;
  const s = facts.slots;
  if (!facts.n) {
    const raw = "No cluster scored strong on {{day}}.";
    return { raw, text: fillDebrief(raw, facts) };
  }
  const parts = [];
  if (facts.n === 1) parts.push("{{clusters}} scored strong on {{day}}: {{leaders}}.");
  else {
    parts.push("{{clusters}} scored strong on {{day}}, {{split}}, {{premium}} in all across {{names}}.");
    parts.push("The most premium went to {{leaders}}.");
  }
  const said = FALL_DEBRIEF_ORDER.filter((k) => s[k]).slice(0, 2).map((k) => FEATURE_SAID[k](s));
  if (said.length) {
    const line = said.join(", and ") + ".";
    parts.push(line.charAt(0).toUpperCase() + line.slice(1));
  }
  const raw = parts.join(" ");
  return { raw, text: fillDebrief(raw, facts) };
}

const pctText = (v) => (finite(v) ? fixedHalfUp(v * 100, 0) + "%" : null);

export function recordLine(record) {
  if (!record || typeof record !== "object" || !Number.isSafeInteger(record.sessions)) return null;
  const waiting = "Their outcomes are measured from the nightly closes after the session.";
  if (!record.sessions || !Array.isArray(record.cells)) return waiting;
  const cell = record.cells.find((c) => c && c.h === 1 && c.band === "all") || null;
  const beyond = cell && cell.beyond && cell.beyond.n > 0 ? cell.beyond : null;
  const use = beyond || (cell && cell.n > 0 ? cell : null);
  if (!use || !finite(use.hit) || !Number.isSafeInteger(use.g) || use.g < 1) return waiting;
  const range = Array.isArray(use.hitCi) ? " (" + pctText(use.hitCi[0]) + " to " + pctText(use.hitCi[1]) + ")" : "";
  const how = beyond ? "beyond the market" : "before the market's own move is taken out";
  const sketch = use.status === "thin" ? ", a sketch, not a rate" : "";
  const text = "So far " + pctText(use.hit) + range + " of " + counted(use.n, "strong cluster", "strong clusters") + " over " + counted(use.g, "session", "sessions")
    + " moved the flagged way " + how + " by the next close" + sketch + ".";
  return text.length <= FALL_DEBRIEF.recordMax ? text : null;
}

export function debriefOf(facts, said, record, at) {
  if (!facts) return null;
  const model = said && said.by === "model" && typeof said.text === "string" && said.text && facts.n > 0;
  const rule = model ? null : ruleDebrief(facts);
  if (!model && !rule) return null;
  const guard = model ? (typeof said.guard === "string" && said.guard ? said.guard : null)
    : said && typeof said.guard === "string" && said.guard ? said.guard : facts.n ? "no-model" : "nothing-strong";
  return {
    v: FALL_DEBRIEF.v, by: model ? "model" : "rule", text: model ? said.text : rule.text, record: recordLine(record),
    at: finite(at) ? at : null, model: model && typeof said.model === "string" ? said.model : null, guard,
  };
}

export function validDebrief(d) {
  return !!d && typeof d === "object" && d.v === FALL_DEBRIEF.v && (d.by === "model" || d.by === "rule")
    && typeof d.text === "string" && d.text.length > 0 && d.text.length <= FALL_DEBRIEF.textMax
    && (d.record === null || (typeof d.record === "string" && d.record.length <= FALL_DEBRIEF.recordMax));
}
