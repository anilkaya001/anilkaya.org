import { forReading, readIndex, sentencesOf } from "./flows-reading.js";
import { citesUsed } from "./flows-ai-salvage.js";

export const TRUTH = Object.freeze({ SUPPORT_MIN: 0.4, FACTS_MAX: 64, SENTENCES_MAX: 24, SAY_MAX: 220, NOTE_MAX: 90 });

export const TRUTH_BASE = Object.freeze([
  "price.live", "price.last", "price.change", "price.r5", "price.r21", "price.sma50", "price.offHigh", "price.week52Pos", "price.rsi",
  "options.state", "options.flow", "options.premium", "options.invalidation", "options.engine.level.callWall", "options.engine.level.putWall",
  "options.engine.level.flip", "options.engine.gex.book", "options.engine.iv.pctile.30.1y", "options.engine.vrp.rel.21",
  "flow.strip.net", "flow.strip.lean", "analysts.ratings.buy", "analysts.ratings.hold", "analysts.ratings.sell", "analysts.target.upside",
]);

export const TRUTH_GUIDE = "Pinned: dealer hedging leans against price moves and the book is long gamma. Amplifying or squeeze: hedging adds to price moves and the book is short gamma. " +
  "Cheap options: implied volatility below realised volatility, or low in its own year. Net call premium above zero: calls are bought, which leans bullish. Net put premium above zero: puts are bought, which leans bearish.";

const PARTS = Object.freeze(["drivers", "tensions", "watch"]);
const arr = (v) => (Array.isArray(v) ? v : []);

export function sentenceQuestion(sentence) {
  return "Statement about the company, checked against the facts only: \"" + String(sentence).replace(/"/g, "'") +
    "\" Is the statement consistent with the facts, with every direction (up or down, above or below, cheap or dear, bullish or bearish, long or short) the right way round?";
}

function places(sections) {
  const out = [];
  const add = (part, at, item) => sentencesOf(item.text).forEach((sentence, i) => out.push({ part, at, i, sentence }));
  if (sections.now) add("now", null, sections.now);
  for (const part of PARTS) arr(sections[part]).forEach((item, at) => add(part, at, item));
  return out.slice(0, TRUTH.SENTENCES_MAX);
}

export function truthRequest(sections, dossier) {
  const index = readIndex(forReading(dossier));
  const where = places(sections);
  if (!where.length) return null;
  const cited = [sections.now, ...PARTS.flatMap((part) => arr(sections[part]))].filter(Boolean).flatMap((item) => arr(item.cites));
  const facts = {};
  for (const id of [...new Set([...cited, ...TRUTH_BASE])]) {
    const f = index.get(id);
    if (!f || !f.usable || f.withheld || Object.keys(facts).length >= TRUTH.FACTS_MAX) continue;
    const said = String(f.text === null || f.text === undefined ? f.display : f.text).slice(0, TRUTH.SAY_MAX);
    facts[f.label] = said + (f.note && f.note.length < TRUTH.NOTE_MAX ? " (" + f.note + ")" : "");
  }
  const questions = Object.fromEntries(where.map((w, i) => ["s" + i, { type: "noul", instructions: sentenceQuestion(w.sentence) }]));
  return { where, state: { facts, how_to_read: TRUTH_GUIDE }, questions };
}

export const supportOf = (answer) => {
  const p = answer && typeof answer === "object" ? answer.p : null;
  return typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 1 ? p : null;
};

export function applyTruth(sections, request, answers, dossier, { min = TRUTH.SUPPORT_MIN } = {}) {
  const index = readIndex(forReading(dossier));
  const support = request.where.map((w, i) => ({ ...w, p: supportOf(answers && answers["s" + i]) }));
  const read = support.filter((w) => w.p !== null).length;
  const doubted = support.filter((w) => w.p !== null && w.p < min);
  const bad = (part, at) => new Set(doubted.filter((w) => w.part === part && w.at === at).map((w) => w.i));
  const keep = (item, part, at) => {
    const out = bad(part, at);
    if (!out.size) return item;
    const left = sentencesOf(item.text).filter((_, i) => !out.has(i));
    if (!left.length) return null;
    const cites = citesUsed(left, arr(item.cites), index);
    return { ...item, text: left.join(" "), cites: cites.length ? cites : item.cites };
  };
  const next = { ...sections, now: sections.now ? keep(sections.now, "now", null) : null };
  for (const part of PARTS) next[part] = arr(sections[part]).map((item, at) => keep(item, part, at)).filter(Boolean);
  const refused = doubted.map((w) => ({ section: w.at === null ? w.part : w.part + "." + w.at, why: "unsupported", detail: w.sentence.slice(0, 160), support: Math.round(w.p * 100) / 100 }));
  return { ok: next.now !== null, sections: next, refused, sentences: request.where.length, read, removed: doubted.length };
}
