import { CHAT, DIGIT, LEXICON, MARKUP, SLOT_RE, flaggedAs, parseNote, slotTyped, splitSentences } from "./flows-fall-note.js";
import { guardText } from "./flows-ask.js";
import { compactDp, formatFixed, formatScaled } from "./flows-display-round.js";
import { laterCandidate } from "./flows-horizon.js";

export const NIGHT_READ = Object.freeze({
  v: 1,
  leaders: 4,
  climbRank: 15,
  climbMin: 10,
  reportSessions: 5,
  share: 0.5,
  maxTokens: 200,
  temperature: 0.2,
  rawMax: 480,
  sentenceMax: 260,
  sentencesMax: 2,
  slotsMin: 3,
  textMax: 520,
});

export const NIGHT_SWITCH = "FLOWS_NIGHT_READ";

export const nightMode = (env) => {
  const v = String((env && env[NIGHT_SWITCH]) ?? "").trim().toLowerCase();
  return v === "model" ? "model" : v === "rule" ? "rule" : "off";
};

export const NIGHT_BOARDS = Object.freeze({ long: "the Bullish board", short: "the Bearish board" });

export const NIGHT_SLOTS = Object.freeze({
  ticker: "the name",
  board: "the board it is on, as the site names it",
  rank: "its rank on that board, where the top of the board is the first",
  changed: "a whole phrase for how its rank changed since the board's previous build; write it right after a comma that follows the rank",
  score: "its Flows score with the scale it is out of",
  moved: "its price move in the session the boards were built from, with its sign",
  typical: "the size of that move in its own typical daily moves",
  premium: "the session's net premium on it, net call premium less net put premium, with its sign",
  ivRank: "its implied volatility rank over its own year, as the feed reports it",
  report: "a whole phrase for when its next earnings reaction session falls, counted from the session the boards were built from",
  sector: "its sector",
  session: "the session the boards were built from",
});

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SECTOR = /^[A-Za-z][A-Za-z &,.'-]{0,39}$/;
const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const whole = (v) => Number.isSafeInteger(v);

export const realDay = (d) => {
  if (typeof d !== "string" || !DAY.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z");
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
};

export const daySaid = (d) => (realDay(d) ? MONTHS[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10)) : null);

function boardRows(board, side) {
  if (!board || typeof board !== "object" || !Array.isArray(board.rows)) return null;
  if (board.side !== undefined && board.side !== side) return null;
  const seen = new Set();
  const out = [];
  for (const row of board.rows) {
    if (!row || typeof row !== "object" || typeof row.t !== "string" || !TICKER.test(row.t) || !whole(row.r) || row.r < 1) continue;
    if (seen.has(row.t)) continue;
    seen.add(row.t);
    out.push(row);
  }
  return out.sort((a, b) => (a.r - b.r) || (a.t < b.t ? -1 : 1));
}

const tie = (a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0);

export function nightPicks(long, short) {
  if (!long || !short || !realDay(long.sessionDate) || long.sessionDate !== short.sessionDate) return null;
  const picks = [];
  for (const [side, board] of [["long", long], ["short", short]]) {
    const rows = boardRows(board, side);
    if (rows === null) return null;
    const taken = new Set();
    for (const row of rows) {
      if (row.r > NIGHT_READ.leaders) break;
      taken.add(row.t);
      picks.push({ side, why: "leader", row });
    }
    const climber = rows
      .filter((row) => !taken.has(row.t) && row.r <= NIGHT_READ.climbRank && whole(row.dr) && row.dr >= NIGHT_READ.climbMin)
      .sort((a, b) => (b.dr - a.dr) || (a.r - b.r) || tie(a, b))[0];
    if (climber) picks.push({ side, why: "climber", row: climber });
  }
  return picks;
}

const places = (n) => n + (n === 1 ? " place" : " places");

export function changedSaid(row) {
  if (!row) return null;
  if (row.nw === true) return "new to the board since its previous build";
  if (!whole(row.dr) || !whole(row.r0) || row.r0 < 1) return null;
  if (row.dr > 0) return "up " + places(row.dr) + " from rank " + row.r0;
  if (row.dr < 0) return "down " + places(-row.dr) + " from rank " + row.r0;
  return "unchanged since its previous build";
}

function universeAt(universe, session) {
  if (!universe || typeof universe !== "object" || universe.status !== "ok" || !Array.isArray(universe.t)) return null;
  if (universe.sessionDate !== session) return null;
  const index = new Map();
  universe.t.forEach((t, i) => { if (typeof t === "string") index.set(t, i); });
  const at = (key, i) => {
    const col = universe.cols && universe.cols[key];
    const unit = universe.units && universe.units[key];
    if (!Array.isArray(col) || !Array.isArray(unit) || !finite(unit[1]) || unit[1] === 0) return null;
    const v = col[i];
    return finite(v) ? v / unit[1] : null;
  };
  return { index, at, edUnstated: universe.edUnstated, through: universe.edUnstatedThrough };
}

export function reportSaid(ed, later) {
  if (!whole(ed) || ed < 0 || ed > NIGHT_READ.reportSessions) return null;
  const count = (n) => (n === 1 ? "the next session" : n + " sessions after the boards' session");
  if (later === null || later === undefined) return ed === 0 ? null : count(ed);
  if (!whole(later) || later <= ed) return null;
  if (ed === 0) return "the boards' session or the next one, its report time not stated";
  if (ed === 1) return "the next session or " + (later === 2 ? "the one after" : later + " sessions after the boards' session") + ", its report time not stated";
  return ed + " or " + later + " sessions after the boards' session, its report time not stated";
}

const signedPct = (v) => formatFixed(100 * v, { dp: 2, plus: true, suffix: "%" });
const signedMoney = (v) => formatScaled(v, compactDp, "$", true);

export function nightFacts(pick, { session, universe = null } = {}) {
  const row = pick.row;
  const slots = {};
  const put = (k, v) => { if (typeof v === "string" && v !== "") slots[k] = v; };
  put("ticker", row.t);
  put("board", NIGHT_BOARDS[pick.side]);
  put("rank", String(row.r));
  put("changed", changedSaid(row));
  put("score", finite(row.s) ? formatFixed(row.s, { dp: 0 }) + " of 100" : null);
  const u = universeAt(universe, session);
  const i = u && u.index.has(row.t) ? u.index.get(row.t) : null;
  const chg = i !== null && finite(u.at("chg", i)) ? u.at("chg", i) : finite(row.chg) ? row.chg : null;
  put("moved", chg !== null && chg > -1 ? signedPct(chg) : null);
  const sig = i !== null ? u.at("sig", i) : null;
  if (chg !== null && chg > -1 && finite(sig) && sig > 0) put("typical", formatFixed(Math.abs(Math.log(1 + chg) / sig), { dp: 1 }));
  put("premium", finite(row.netPrem) && row.netPrem !== 0 ? signedMoney(row.netPrem) : null);
  put("ivRank", finite(row.ivr) && row.ivr >= 0 && row.ivr <= 1 ? formatFixed(100 * row.ivr, { dp: 0, suffix: "%" }) : null);
  if (i !== null) {
    const ed = u.at("ed", i);
    const edWhole = finite(ed) && Number.isInteger(ed) ? ed : null;
    put("report", edWhole === null ? null : reportSaid(edWhole, laterCandidate(u.edUnstated, u.through, row.t, edWhole)));
  }
  put("sector", typeof row.sector === "string" && SECTOR.test(row.sector.trim()) ? row.sector.trim() : null);
  put("session", daySaid(session));
  return {
    v: NIGHT_READ.v, session, t: row.t, side: pick.side, why: pick.why,
    r: row.r, r0: whole(row.r0) ? row.r0 : null, dr: whole(row.dr) ? row.dr : null, nw: row.nw === true,
    s: finite(row.s) ? Math.round(row.s) : null, slots,
  };
}

export const NIGHT_SYSTEM = [
  "You write the Neuron's overnight note on one name on the site's boards, for a page read before the next session opens.",
  "Write one or two sentences in plain English.",
  "Write a slot such as {{rank}} wherever a figure, a name, a board, a phrase or a date goes, using only the slots listed. Never type a digit, a ticker or a number word, and that includes words such as single, one, seven, dozen and half.",
  "Keep each sentence under forty words and use at most six slots in a sentence.",
  "First sentence: the name, its board and rank, how its rank changed, and its score.",
  "The board slot already begins with the word the, so never write the before it.",
  "Second sentence: one or two measured facts of the session, such as its move and the size of that move in its typical daily moves, its net premium, its implied volatility rank, or when its next earnings reaction session falls.",
  "Describe only. Never say who traded, why they traded, or what any price will do. Never type the words bullish or bearish: the board slot carries the board's name.",
  "Never type a direction such as up, down, rose, fell, climbed, gained or dropped: the slots carry every sign and every change of rank.",
  "Never use the words insider, informed, smart money, whale, will, would, could, might, likely, expect, suggest, indicate, signal, imply, prove, confirm, buy, sell, you or we.",
  "No markup, no list, no quotation marks, no heading. Answer with the note alone.",
].join("\n");

export function nightPrompt(facts) {
  const lines = ["Slots (slot, value, meaning):"];
  for (const [k, v] of Object.entries(facts.slots)) lines.push("{{" + k + "}}: " + v + ", " + NIGHT_SLOTS[k]);
  lines.push("");
  lines.push("The boards rank the site's names by its Flows score after the nightly build; a rank of the first is the top of a board.");
  lines.push("The score is the site's own measure, and its slot carries the scale.");
  if (!facts.slots.changed) lines.push("The board's previous build is not known, so say nothing about a change of rank.");
  return { system: NIGHT_SYSTEM, user: lines.join("\n") };
}

const LEAN_TYPED = /\b(?:bullish|bearish|bulls?|bears?)\b/i;
const DIRECTION = /\b(?:up|down|higher|lower|ris(?:e|es|en|ing)|rose|climb\w*|jump\w*|surg\w*|soar\w*|rall(?:y|ied|ies|ying)|gain\w*|fell|fall(?:s|en|ing)?|drop\w*|slip\w*|slid\w*|sank|sink\w*|plung\w*|tumbl\w*|declin\w*|lost|los(?:e|es|ing)|advanc\w*|retreat\w*)\b/i;
const SHARE_TYPED = /\b(?:most of|majority|bulk|mostly|nearly all|almost all|predominantly|largely|chiefly|mainly|minority)\b/i;
const NAMED = new Set(["TRT", "Neuron", "Flows"]);

export function fillNight(raw, facts) {
  const text = raw.replace(SLOT_RE, (_, name) => facts.slots[name]).replace(/\b(the)\s+the\b/gi, "$1");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function vetNightSentence(sentence, facts) {
  const used = [];
  for (const m of sentence.matchAll(SLOT_RE)) {
    const name = m[1];
    if (!Object.prototype.hasOwnProperty.call(NIGHT_SLOTS, name)) return { ok: false, why: "unknown-slot", culprit: name };
    if (!Object.prototype.hasOwnProperty.call(facts.slots, name)) return { ok: false, why: "empty-slot", culprit: name };
    used.push(name);
  }
  if (fillNight(sentence, facts).length > NIGHT_READ.sentenceMax) return { ok: false, why: "long", culprit: sentence.slice(0, 40) };
  const bare = guardText(sentence.replace(SLOT_RE, " ")).replace(/\s+/g, " ").trim();
  if (DIGIT.test(bare)) return { ok: false, why: "digit", culprit: (/\S*[0-9]\S*/.exec(bare) || [""])[0] };
  if (MARKUP.test(bare)) return { ok: false, why: "markup", culprit: (MARKUP.exec(bare) || [""])[0] };
  for (const [why, re] of LEXICON) {
    const m = re.exec(bare);
    if (m) return { ok: false, why, culprit: m[0] };
  }
  const lean = LEAN_TYPED.exec(bare);
  if (lean) return { ok: false, why: "lean-typed", culprit: lean[0] };
  const dir = DIRECTION.exec(bare);
  if (dir) return { ok: false, why: "direction-typed", culprit: dir[0] };
  const share = SHARE_TYPED.exec(bare);
  if (share) return { ok: false, why: "share-typed", culprit: share[0] };
  const words = bare.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
  const startsBare = !/^\s*\{\{/.test(sentence);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (NAMED.has(w)) continue;
    if (/^[A-Z]{2,}$/.test(w)) return { ok: false, why: "entity", culprit: w };
    if (/^[A-Z]/.test(w) && !(i === 0 && startsBare)) return { ok: false, why: "entity", culprit: w };
  }
  if (!/[.!?]$/.test(sentence.trim())) return { ok: false, why: "unfinished", culprit: sentence.slice(-20) };
  return { ok: true, used };
}

export function ownTickerSlotted(raw, facts) {
  const own = facts && facts.slots && facts.slots.ticker;
  return typeof own === "string" && TICKER.test(own) ? slotTyped(raw, own, "ticker", { min: 2 }) : raw;
}

export function vetNight(text, facts, { flagged = null } = {}) {
  const parsed = parseNote(text);
  const raw = ownTickerSlotted(parsed, facts);
  if (raw === null) return { ok: false, why: "unparsable", culprit: "", dropped: [] };
  if (CHAT.test(raw)) return { ok: false, why: "chat", culprit: "", dropped: [] };
  if (raw.length > NIGHT_READ.rawMax * 2) return { ok: false, why: "overlong", culprit: "", dropped: [] };
  const kept = [];
  const dropped = [];
  for (const s of splitSentences(raw)) {
    const v = flagged && flagged.has(s) ? flaggedAs(flagged, s) : vetNightSentence(s, facts);
    if (v.ok) kept.push({ s, used: v.used });
    else dropped.push({ why: v.why, culprit: v.culprit });
  }
  const chosen = kept.slice(0, NIGHT_READ.sentencesMax);
  const used = new Set(chosen.flatMap((k) => k.used));
  const first = dropped[0] || { why: "", culprit: "" };
  if (!chosen.length) return { ok: false, why: first.why || "empty", culprit: first.culprit, dropped };
  if (!used.has("ticker") || !used.has("board") || !used.has("rank")) return { ok: false, why: "unanchored", culprit: [...used].join(","), dropped };
  if (used.size < NIGHT_READ.slotsMin) return { ok: false, why: "ungrounded", culprit: [...used].join(","), dropped };
  const out = chosen.map((k) => k.s).join(" ");
  const filled = fillNight(out, facts);
  if (filled.length > NIGHT_READ.textMax) return { ok: false, why: "overlong", culprit: "", dropped };
  return { ok: true, raw: out, text: filled, sentences: kept.map((k) => k.s), dropped: dropped.concat(kept.slice(NIGHT_READ.sentencesMax).map(() => ({ why: "extra", culprit: "" }))) };
}

export function ruleNight(facts) {
  const s = facts.slots;
  if (!s.ticker || !s.board || !s.rank) return null;
  const parts = ["{{ticker}} ranks {{rank}} on {{board}}" + (s.changed ? ", {{changed}}" : "") +
    (s.score ? ", with a score of {{score}}" : "") + "."];
  const said = [];
  if (s.moved) said.push("it moved {{moved}}" + (s.typical ? ", {{typical}} of its typical daily moves" : ""));
  if (s.premium) said.push("its net premium was {{premium}}");
  if (said.length) parts.push("In the session" + (s.session ? " of {{session}}" : "") + " " + said.join(", and ") + ".");
  if (s.report) parts.push("Its next earnings reaction session is {{report}}.");
  const raw = parts.join(" ");
  return { raw, text: fillNight(raw, facts) };
}

export function nightNote(facts, said, at) {
  return {
    v: NIGHT_READ.v, t: facts.t, side: facts.side, why: facts.why, r: facts.r, r0: facts.r0, dr: facts.dr, nw: facts.nw, s: facts.s,
    text: said.text, llm: said.llm === true, model: said.llm ? said.model || null : null, guard: said.guard || null, at,
  };
}

export function validNight(note) {
  return Boolean(note) && typeof note === "object" && note.v === NIGHT_READ.v && typeof note.t === "string" && TICKER.test(note.t) &&
    (note.side === "long" || note.side === "short") && whole(note.r) && note.r >= 1 && typeof note.text === "string" && note.text !== "" &&
    note.text.length <= NIGHT_READ.textMax && typeof note.llm === "boolean" && finite(note.at);
}

export function leadOf(notes) {
  const moved = notes.findIndex((n) => n.nw === true || (whole(n.dr) && n.dr > 0));
  return moved >= 0 ? moved : 0;
}

export const NIGHT_GROUPS = Object.freeze([["long", "Bullish board"], ["short", "Bearish board"]]);

export function changeTag(pick) {
  if (!pick) return null;
  if (pick.nw === true) return { tone: "new", text: "New" };
  if (!whole(pick.dr)) return null;
  if (pick.dr > 0) return { tone: "up", text: "+" + pick.dr };
  if (pick.dr < 0) return { tone: "down", text: "−" + -pick.dr };
  return { tone: "held", text: "Held" };
}

export function nightSaid(view, clockOf) {
  const picks = view && Array.isArray(view.picks) ? view.picks : [];
  const by = picks.filter((p) => p.llm).length;
  const day = daySaid(view && view.session);
  const at = view && finite(view.at) && typeof clockOf === "function" ? clockOf(view.at) : null;
  const head = "Overnight read of the boards built from " + (day ? "the session of " + day : "the last session") + (at ? ", written " + at : "") + ".";
  if (!picks.length) return head;
  if (!by) return head + " Written from the boards' figures; no model.";
  const name = (picks.find((p) => p.llm && p.modelName) || {}).modelName;
  const model = "Model wording" + (name ? " (" + name + ")" : "");
  const words = by === picks.length ? model + " for all " + picks.length + " names" : model + " for " + by + " of " + picks.length + " names, the rule's own for the rest";
  return head + " " + words + "; every figure printed by the site.";
}

export const nightChip = (view) => "Overnight · " + view.picks.length + (view.picks.length === 1 ? " name" : " names");
