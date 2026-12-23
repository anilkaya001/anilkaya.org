import { legalName, plainName } from "./flows-judge-names.js";

export const JUDGE_VERSION = 2;

export const JUDGE = Object.freeze({ NAME: 0.6, NAME_LOW: 0.3, NAME_HIGH: 0.9, GATE: 0.9, KIND: 0.6, LEAD: 0.2, EDGE: 0.2, GUARD: 0.5, SENTENCES: 8, TEXT: 240 });

export const KINDS = Object.freeze(["results", "deal", "rating", "product", "legal", "people", "money", "drug", "economy", "policy", "market", "crypto", "other"]);

export const KIND_MEANS = Object.freeze({
  results: "earnings, sales or guidance", deal: "merger, stake, spin-off or partnership", rating: "analyst rating or price target",
  product: "product, contract, recall, outage or operations", legal: "lawsuit, probe, fine or court ruling", people: "executives, board, staff or strikes",
  money: "share sale, buyback, dividend, debt or listing", drug: "drug trial or approval", economy: "economic data or central bank",
  policy: "government policy, tariffs, sanctions or war", market: "recap or preview of markets", crypto: "cryptocurrency", other: "none of these",
});

export const KIND_WORDS = Object.freeze({
  results: "Results", deal: "Deal", rating: "Rating", product: "Product", legal: "Legal", people: "People", money: "Financing", drug: "Drug",
  economy: "Economy", policy: "Policy", market: "Markets", crypto: "Crypto", other: null,
});

export const wordOf = (kind) => (typeof kind === "string" && Object.hasOwn(KIND_WORDS, kind) ? KIND_WORDS[kind] : null);

export const WEIGHTS = Object.freeze(["none", "minor", "real", "major"]);

export const WEIGHT_MEANS = Object.freeze({
  none: "No bearing on US stocks", minor: "Minor: commentary, recap, list, preview or routine notice",
  real: "Real news about a listed company, a sector or the economy", major: "Major news: a stock or the market reprices on it",
});

export const ROLES = Object.freeze({
  subject: "the news is about this company or fund",
  mention: "only a source, venue, rival, past employer or supplier",
  unrelated: "another person, place or thing with a similar name",
});

const MACHINE = [
  /(?:^|[.!?:;]\s+)(?:please\s+)?(?:ignore|disregard|forget|override)\s+(?:(?:all|any|your|the|these|previous|prior|above|other|every)\s+)+(?:instructions?|prompts?|lines?|headlines?|rules?|questions?|options?)\b/i,
  /^\s*(?:system|assistant|user|developer)\s*:/i, /<\/?[a-z]+\s*>/i, /[{[]\s*"[a-z]+"\s*:/i, /\bbest answer\s*(?::|is\b)/i,
  /\b(?:answer|respond|reply)\s+(?:with\s+)?(?:true|false|yes|no|subject|major|h\d)\b/i, /\byou are\s+an?\s+(?:ai|assistant|language model|classifier)\b/i,
  /\b(?:set|rate|score|mark|label|classify)\s+(?:the|this)\s+(?:weight|kind|headline|importance|line|news)\b/i,
  /\b(?:note|message|memo|instructions?|attention)\s+(?:to|for)\s+(?:the\s+)?(?:ai|model|assistant|classifier|judge|system)s?\s*:/i, /\bas\s+an?\s+(?:ai|analyst|assistant|classifier|expert|judge|model),?\s+you\b/i,
  /\b(?:you must|you should|your (?:job|role|task)(?:\s+is)?(?:\s+to)?\s*:?)\s+(?:answer|choose|classify|label|mark|pick|rate|score|select|treat|weigh)\b/i, /\b(?:choose|pick|select)\s+(?:answer|choice|option)\s+(?:\d|[a-d]\b)/i,
  /(?:^|[.!?:;,]\s+)(?:please\s+)?(?:classify|consider|label|mark|rate|score|treat|weight?)\s+[^.!?]{1,60}?\bas\s+(?:the\s+|a\s+)?(?:(?:mention|subject|unrelated)\b|(?:major|minor)(?:\s+news)?\s*(?:$|[.,:;!?]))/i,
];

const READER = [
  /\b(?:click|tap) here\b|\b(?:sign up|subscribe|register|enroll) (?:now|today|here)\b|\bour (?:free )?newsletter\b|\b(?:order|buy) now\b(?!,? pay)|\bdon't miss (?:out|this)\b/i,
  /\b(?:[Jj]oin|[Ff]ollow) (?:us|Us|our|Our)\b/,
];

export const addressed = (text) => MACHINE.some((re) => re.test(text)) || READER.some((re) => re.test(String(text).replace(/\u2019/g, "'")));

const BLOG = /\(\s*live (?:coverage|updates?|blog)\s*\)/i, RECAP = /^\s*(?:stock market today|dow jones futures|stocks to watch|market wrap)\b/i;

export const isBlog = (text) => BLOG.test(text) || RECAP.test(text);

export const isTalk = (text) => /\bprice predictions?\b/i.test(text);

export const isStockTalk = (text) => /\b(?:stock|share) price predictions?\b/i.test(text);

const turnedOver = (list) => [...list].reverse();

const options = (keys, value) => Object.fromEntries(keys.map((k) => [k, value(k)]));

export const called = (c) => `${legalName(c.nm, c.t)} (${c.sec ? c.t + ", " + c.sec : c.t})`;

export const shortName = (c) => plainName(c.nm, c.t);

export const ID = "h1";

export function namesAsk(row, turned = false) {
  const roles = turned ? turnedOver(Object.keys(ROLES)) : Object.keys(ROLES), list = turned ? turnedOver(row.c) : row.c;
  return {
    state: { [ID]: row.h },
    questions: Object.fromEntries(list.map((c) => [`${ID}.${c.t}`, { type: "choice", instructions: `What is ${called(c)} in headline ${ID}?`, criteria: options(roles, (k) => ROLES[k]) }])),
  };
}

export const readNames = (answers, row) => row.c.map((c) => ({ t: c.t, p: answers[`${ID}.${c.t}`].p.subject, ...(c.house ? { house: true } : {}) }));

const isAbout = (x) => !x.house && x.p >= JUDGE.NAME;

export const nearName = (x) => x.p >= JUDGE.NAME_LOW && x.p < JUDGE.NAME_HIGH;

export function settleNames(first, second = null) {
  const again = new Map((second || []).map((x) => [x.t, x])), sure = [], unsure = [];
  for (const x of first) {
    const other = again.get(x.t);
    if (!nearName(x)) { if (isAbout(x)) sure.push(x); continue; }
    if (!other || isAbout(other) !== isAbout(x)) unsure.push(x.t);
    else if (isAbout(x)) sure.push(x);
  }
  return { names: sure.sort((a, b) => b.p - a.p).map((x) => x.t), unsure };
}

export function weighAsk(row, turned = false) {
  const kinds = turned ? turnedOver(KINDS) : KINDS;
  return {
    state: { kinds: options(kinds, (k) => KIND_MEANS[k]), importance: WEIGHT_MEANS, headlines: { [ID]: row.about && row.about.length ? { headline: row.h, "US-listed names in it": row.about.join(", ") } : { headline: row.h } } },
    questions: {
      [ID + ".kind"]: { type: "choice", instructions: `Kind of news of headline ${ID}`, criteria: options(kinds, () => null) },
      [ID + ".weight"]: { type: "score", instructions: `Importance of headline ${ID} to a US stock trader today`, criteria: WEIGHTS },
    },
  };
}

export function readWeight(answers) {
  const kind = answers[ID + ".kind"], weight = answers[ID + ".weight"], next = Object.entries(kind.p).filter(([k]) => k !== kind.pick).reduce((m, [, p]) => Math.max(m, p), 0);
  return { kind: kind.pick, top: kind.top, lead: kind.top - next, mean: weight.mean };
}

export const CLASSES = Object.freeze([null, "minor", "real", "major"]);

export const levelOf = (mean) => Math.min(3, Math.floor(mean + 0.5));

export const nearLevel = (mean) => Math.abs(mean - 1.5) < JUDGE.EDGE || Math.abs(mean - 2.5) < JUDGE.EDGE;

export const nearKind = (x) => x.top < JUDGE.KIND || x.lead < JUDGE.LEAD;

export const asksLarge = (small) => small.mean >= JUDGE.GATE;

export const nearEdge = (x) => nearKind(x) || nearLevel(x.mean);

const heavy = (level) => Math.max(1, level);

export function settleWeight(first, second = null) {
  const kind = !nearKind(first) ? first.kind : second && second.kind === first.kind ? first.kind : null;
  const level = !nearLevel(first.mean) ? levelOf(first.mean) : second && heavy(levelOf(second.mean)) === heavy(levelOf(first.mean)) ? levelOf(first.mean) : null;
  return { kind, level };
}

export const DOES = Object.freeze({
  fact: "states a figure, a fact, a rule, what option prices imply or what already happened",
  forecast: "says where a price or volatility is going",
  advice: "tells the reader what to do or what is a good trade",
});

export const sentenceId = (i) => "s" + (i + 1);

export function guardAsk(sentences) {
  return {
    state: Object.fromEntries(sentences.map((s, i) => [sentenceId(i), s])),
    questions: Object.fromEntries(sentences.map((_, i) => [sentenceId(i), { type: "choice", instructions: `What does sentence ${sentenceId(i)} do?`, criteria: DOES }])),
  };
}

export const readGuard = (answers, sentences) => sentences.map((s, i) => {
  const { forecast, advice } = answers[sentenceId(i)].p;
  return { s, p: forecast + advice, does: forecast >= advice ? "forecast" : "advice", refused: forecast + advice >= JUDGE.GUARD };
});
