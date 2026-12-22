import {
  SECTION_CAPS, SECTION_COUNTS, DEALER_WORDS, REMOVED, sentencesOf, isDealerFact, forReading, readIndex,
  parseReading, vetReading, unknownEntries, normaliseId, atomicDisplay, levelsFor,
} from "./flows-reading.js";
import { agreeSign, dropEcho, echoesBefore } from "./flows-reading-brief.js";

export const SLOT_RE = /\{\{\s*([A-Za-z][A-Za-z0-9_.\-]*)\s*\}\}/g;
export const SLOT_ANY = /\{\{|\}\}/;
const SLOT_ONE = new RegExp(SLOT_RE.source);
export const ITEM_KEYS = Object.freeze(["identity", "now"]);
export const LIST_KEYS = Object.freeze(["drivers", "tensions", "watch"]);

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const bad = (why, detail) => ({ why, ...(detail ? { detail: String(detail).slice(0, 160) } : {}) });
const unbrace = (raw) => (typeof raw === "string" ? normaliseId(raw.replace(/^\s*\{\{\s*|\s*\}\}\s*$/g, "")) : "");

const LEVEL_TAIL = /(?:^|[^A-Za-z])(call[- ]wall|put[- ]wall|max(?:imum)?[- ]pain|zero[- ]gamma(?: level)?|strike[- ]sum crossing|(?:gamma )?flip|spot)$/i;
const LINKERS = /(?:\s+(?:at|is|was|sits|near|of|around)|\s*[=:,])*\s*$/i;
const PRICE_DISPLAY = /^[\u2212-]?\$\s?\d/;

export function levelKind(said) {
  const t = String(said).toLowerCase().replace(/-/g, " ");
  if (t.startsWith("call wall")) return "call_wall";
  if (t.startsWith("put wall")) return "put_wall";
  if (t.startsWith("max")) return "max_pain";
  if (t.startsWith("zero gamma")) return "zero_gamma";
  if (t.startsWith("strike sum")) return "strike_sum_crossing";
  if (t.endsWith("flip")) return "flip";
  return "spot";
}

const RELATION = /\b(?:above|below|under|over|beneath|from|than|to|near|of)\s+(?:the\s+)?$/i;

export function labelBefore(before) {
  const head = String(before).replace(LINKERS, "");
  const m = LEVEL_TAIL.exec(head);
  if (!m) return null;
  const kind = levelKind(m[1]);
  if (kind === "spot" && RELATION.test(head.slice(0, head.length - m[1].length))) return null;
  return { said: m[1], kind };
}

export function slotMislabel(fact, before, levels) {
  if (!fact || typeof fact.value !== "number" || !Number.isFinite(fact.value) || !PRICE_DISPLAY.test(String(fact.display).trim())) return null;
  const mark = labelBefore(before);
  if (!mark) return null;
  const pxOf = (kind) => levels.filter((l) => l.kind === kind).map((l) => l.px);
  const allowed = mark.kind === "flip" ? [...pxOf("zero_gamma"), ...pxOf("strike_sum_crossing")] : pxOf(mark.kind);
  return allowed.some((x) => Math.abs(x - fact.value) <= 0.005 + 1e-9) ? null : mark.said + " " + fact.id;
}

export function slotFact(index, shown, id) {
  const f = index.get(id);
  if (!f || f.withheld || !f.usable || f.text !== null) return null;
  if (shown && !shown.has(id)) return null;
  if (!atomicDisplay(f.display)) return null;
  return f;
}

function filledText(raw, index, shown) {
  const inserts = [];
  let out = "";
  let rest = raw;
  for (let m = SLOT_ONE.exec(rest); m; m = SLOT_ONE.exec(rest)) {
    out += rest.slice(0, m.index);
    const id = m[1];
    const f = slotFact(index, shown, id);
    const after = rest.slice(m.index + m[0].length);
    if (!f) {
      inserts.push({ start: out.length, end: out.length + 1, id, ok: false, dealer: false, fact: null, clash: null });
      out += "\uE000";
      rest = after;
      continue;
    }
    const echo = echoesBefore(f.display, out);
    if (echo !== null) out = echo;
    const signed = agreeSign(f.display.trim(), out, after, id, f.value);
    const said = echo !== null ? { display: "", after } : dropEcho(signed.display, signed.after);
    inserts.push({ start: out.length, end: out.length + said.display.length, id, ok: true, dealer: isDealerFact(id), fact: f, clash: signed.clash });
    out += said.display;
    rest = said.after;
  }
  return { text: out + rest, inserts };
}

export const MASK = "\u00a7";

function maskSpan(span, inserts) {
  let out = "";
  let at = span.start;
  for (const x of [...inserts].sort((a, b) => a.start - b.start)) {
    const from = Math.max(x.start, span.start);
    const to = Math.min(x.end, span.end);
    if (from < at) continue;
    out += span.text.slice(at - span.start, from - span.start) + MASK;
    at = to;
  }
  return out + span.text.slice(at - span.start);
}

function spansOf(text) {
  const spans = [];
  let cursor = 0;
  for (const piece of sentencesOf(text)) {
    const at = text.indexOf(piece, cursor);
    const start = at < 0 ? cursor : at;
    spans.push({ text: piece, start, end: start + piece.length });
    cursor = start + piece.length;
  }
  return spans;
}

export function fillItem(item, where, index, shown, levels = levelsFor(index)) {
  const refused = [];
  if (!isObj(item) || typeof item.text !== "string") return { item, room: 0, refused, used: [], twins: new Map() };
  const { text, inserts } = filledText(item.text, index, shown);
  const kept = [];
  const ids = [];
  const twins = new Map();
  let room = 0;
  let dealerUsed = false;
  for (const span of spansOf(text)) {
    const mine = inserts.filter((x) => x.start < span.end && x.end > span.start);
    const wrong = mine.filter((x) => !x.ok).map((x) => x.id);
    if (wrong.length) { refused.push({ section: where, ...bad("slot", [...new Set(wrong)].join(", ")) }); continue; }
    if (SLOT_ANY.test(span.text)) { refused.push({ section: where, ...bad("slot", "a slot that is not an id") }); continue; }
    const label = mine.map((x) => slotMislabel(x.fact, text.slice(span.start, x.start), levels)).find(Boolean);
    if (label) { refused.push({ section: where, ...bad("mislabeled", label) }); continue; }
    const clash = mine.map((x) => x.clash).find(Boolean);
    if (clash) { refused.push({ section: where, ...bad("sign", clash) }); continue; }
    if (mine.length > SECTION_COUNTS.slots) { refused.push({ section: where, ...bad("dense", mine.length + " figures in one sentence") }); continue; }
    const fresh = [...new Set(mine.map((x) => x.id))].filter((id) => !ids.includes(id));
    if (ids.length + fresh.length > SECTION_COUNTS.cites) { refused.push({ section: where, ...bad("cites", "more than " + SECTION_COUNTS.cites + " figures in one item") }); continue; }
    if (mine.some((x) => x.dealer)) dealerUsed = true;
    ids.push(...fresh);
    twins.set(span.text, maskSpan(span, mine));
    room += mine.reduce((n, x) => n + (x.end - x.start), 0);
    kept.push(span.text);
  }
  if (!kept.length) {
    if (!refused.length) refused.push({ section: where, ...bad("slot", "no sentence kept") });
    return { item: null, room: 0, refused, used: [], twins: new Map() };
  }
  const joined = kept.join(" ");
  const own = arr(item.cites).map(unbrace).filter(Boolean);
  const talksDealer = dealerUsed || DEALER_WORDS.test(joined);
  const cites = [...new Set([...ids, ...own.filter((id) => talksDealer || !isDealerFact(id))])].slice(0, SECTION_COUNTS.cites);
  return { item: { text: joined, cites }, room, refused, used: ids, twins };
}

export function fillSlots(value, index, shown) {
  const rooms = new Map();
  const masks = new Map();
  const refused = [];
  const used = new Set();
  const levels = levelsFor(index);
  const out = { ...value };
  delete out.unknown;
  const take = (item, where) => {
    const r = fillItem(item, where, index, shown, levels);
    refused.push(...r.refused);
    for (const id of r.used) used.add(id);
    if (!r.item) return REMOVED;
    if (r.room > 0) rooms.set(r.item, r.room);
    if (r.twins.size) masks.set(r.item, r.twins);
    return r.item;
  };
  for (const key of ITEM_KEYS) {
    if (value[key] === undefined || value[key] === null) continue;
    out[key] = take(value[key], key);
  }
  for (const key of LIST_KEYS) {
    if (!Array.isArray(value[key])) continue;
    out[key] = value[key].map((item, i) => take(item, key + "." + i));
  }
  return { value: out, rooms, masks, refused, used: used.size };
}

export function vetSlotted(reply, dossier, tags, opts = {}) {
  let value = reply;
  if (typeof reply === "string") {
    if (reply.length > SECTION_CAPS.reply) return vetReading(reply, dossier, tags, opts);
    value = parseReading(reply);
    if (value === null) return vetReading(reply, dossier, tags, opts);
  }
  if (!isObj(value)) return vetReading(value, dossier, tags, opts);
  const index = readIndex(forReading(dossier));
  const shown = opts.shown instanceof Set ? opts.shown : null;
  const filled = fillSlots(value, index, shown);
  const verdict = vetReading(filled.value, dossier, tags, { ...opts, rooms: filled.rooms, masks: filled.masks });
  const refused = [...filled.refused, ...verdict.refused];
  if (!verdict.ok) return { ...verdict, refused, slots: filled.used };
  return { ...verdict, refused, slots: filled.used, sections: { ...verdict.sections, unknown: unknownEntries(dossier) } };
}

export function citableIds(index, shown) {
  return [...index.values()].filter((f) => f.usable && !f.withheld && (!shown || shown.has(f.id))).map((f) => f.id).sort();
}

export function readingSchema(index, shown, tags) {
  const ids = citableIds(index, shown);
  const held = [...new Set(arr(tags).map((t) => (typeof t === "string" ? t : t && t.code)).filter((c) => typeof c === "string" && c))];
  const cites = ids.length
    ? { type: "array", items: { type: "string", enum: ids }, maxItems: SECTION_COUNTS.cites }
    : { type: "array", items: { type: "string" }, maxItems: SECTION_COUNTS.cites };
  const item = { type: "object", properties: { text: { type: "string" }, cites }, required: ["text", "cites"], additionalProperties: false };
  const tagList = held.length
    ? { type: "array", items: { type: "string", enum: held }, maxItems: SECTION_COUNTS.tags }
    : { type: "array", items: { type: "string" }, maxItems: 0 };
  return {
    name: "reading",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        identity: item,
        now: item,
        drivers: { type: "array", items: item, maxItems: SECTION_COUNTS.drivers },
        tensions: { type: "array", items: item, maxItems: SECTION_COUNTS.tensions },
        tags: tagList,
        watch: { type: "array", items: item, maxItems: SECTION_COUNTS.watch },
      },
      required: ["identity", "now", "drivers", "tensions", "tags", "watch"],
    },
  };
}
