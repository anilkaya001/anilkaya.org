import { walk } from "./markdown.mjs";

export const LONGEST = 26, SHORT = 14;
const BANNED = Object.freeze([
  "simply", "obviously", "clearly we", "note that", "notice that we", "dive in", "dive into", "deep dive", "powerful", "crucial", "crucially", "delve", "delves", "landscape", "leverage the power", "in this lesson", "in this module", "it is worth noting", "it's worth noting", "needless to say", "game changer", "game-changer", "cutting-edge", "state-of-the-art", "seamless", "seamlessly", "unlock", "unleash", "in today's world",
]);
const FORMS = BANNED.map((phrase) => [phrase, new RegExp(`(^|[^\\p{L}-])${phrase}(?=$|[^\\p{L}-])`, "u")]);
const PAIRS = Object.freeze({
  behavior: "behaviour", behaviors: "behaviours", behavioral: "behavioural", color: "colour", colors: "colours", colored: "coloured", favor: "favour", favors: "favours", favorable: "favourable", favorite: "favourite", neighbor: "neighbour", neighbors: "neighbours", neighboring: "neighbouring", neighborhood: "neighbourhood", labor: "labour", honor: "honour", rumor: "rumour", harbor: "harbour", endeavor: "endeavour",
  center: "centre", centers: "centres", centered: "centred", centering: "centring", meter: "metre", meters: "metres", liter: "litre", fiber: "fibre", theater: "theatre",
  modeling: "modelling", modeled: "modelled", modeler: "modeller", labeled: "labelled", labeling: "labelling", traveled: "travelled", traveling: "travelling", traveler: "traveller", canceled: "cancelled", canceling: "cancelling", signaled: "signalled", signaling: "signalling", leveled: "levelled", fueled: "fuelled", channeled: "channelled",
  defense: "defence", offense: "offence", pretense: "pretence", gray: "grey", skeptical: "sceptical", skeptic: "sceptic", skepticism: "scepticism", catalog: "catalogue", dialog: "dialogue", analog: "analogue", artifact: "artefact", artifacts: "artefacts", fulfill: "fulfil", fulfills: "fulfils", enroll: "enrol", enrollment: "enrolment", installment: "instalment", skillful: "skilful", aging: "ageing", judgment: "judgement", program: "programme", programs: "programmes", aluminum: "aluminium", mold: "mould", plow: "plough", percent: "per cent",
});
const KEEP = new Set("size sizes sized sizing resize resizes resized downsize oversize oversized undersized prize prizes prized seize seizes seized seizing capsize assize maize".split(" "));
const IZE = /\b([a-z]{3,}?)(iz(?:e|es|ed|er|ers|ing|ation|ations|able))\b/gi;
const YZE = /\b(analy|paraly|cataly)z(e|es|ed|ing|er|ers)\b/gi;
const PROGRAMS = /\b(?:linear|quadratic|computer|python|integer|dynamic)\s+programs?\b/i;
const PROVIDER = new RegExp(["\\b(?:data|market|price|option|options)\\s+vend", "ors?\\b|\\bunusual\\s*wh", "ales\\b"].join(""), "i");
const ABBREVIATIONS = /\b(e\.g|i\.e|et al|cf|vs|Fig|Eq|Sec|Ch|No|approx|Dr|Mr|Mrs|Ms|Prof|St|Jr|p|pp|U\.S|U\.K)\.$/;

export function sentences(text) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(/[.!?…]+["”’')\]]*(?=\s|$)/g)) {
    const head = text.slice(from, m.index + 1);
    if (m[0][0] === "." && ABBREVIATIONS.test(head) && /^\s+\S/.test(text.slice(m.index + m[0].length)) && !/\b(?:et al)\.$/.test(head)) continue;
    if (m[0][0] === "." && /\bet al\.$/.test(head) && /^\s+[a-z(\d]/.test(text.slice(m.index + m[0].length))) continue;
    out.push(text.slice(from, m.index + m[0].length).trim());
    from = m.index + m[0].length;
  }
  if (text.slice(from).trim()) out.push(text.slice(from).trim());
  return out;
}
export const countWords = (text) => (text.match(/[\p{L}\p{N}⁂](?:[\p{L}\p{N}\p{M}⁂'’.,/−–-]*[\p{L}\p{N}\p{M}⁂])?/gu) || []).length;

const MATHS = "⁂";
export function proseOf(list) {
  return (list || []).map((node) => {
    if (node.t === "text") return node.v;
    if (node.t === "code" || node.t === "m") return MATHS;
    if (node.t === "cite" || node.t === "eq") return node.t === "eq" ? MATHS : "";
    return proseOf(node.c || []);
  }).join("");
}

function* rowsOf(stage) {
  const blocks = function* (list, where) {
    for (const node of list || []) {
      if (node.t === "p") yield { text: proseOf(node.c), n: node.n, kind: "text", where };
      else if (node.t === "h") yield { text: proseOf(node.c), n: node.n, kind: "title", where };
      else if (node.t === "ul" || node.t === "ol") for (const item of node.items) yield { text: proseOf(item), n: node.n, kind: "text", where };
      else if (node.t === "table") { for (const row of [node.head, ...node.rows]) for (const cell of row) yield { text: proseOf(cell), n: node.n, kind: "cell", where }; }
      else if (node.t === "box") { yield { text: proseOf(node.title), n: node.n, kind: "title", where }; yield* blocks(node.body, where); }
    }
  };
  if (stage.title) yield { text: proseOf(stage.titleInline) || stage.title, n: stage.n, kind: "title" };
  yield* blocks(stage.body); yield* blocks(stage.note); yield* blocks(stage.after); yield* blocks(stage.prompt);
  if (stage.lead) yield { text: proseOf(stage.lead), n: stage.n, kind: "text" };
  for (const p of stage.params || []) yield { text: p.label, n: p.n, kind: "label" };
  for (const c of stage.choices || []) { yield { text: proseOf(c.c), n: c.n, kind: "choice" }; if (c.why) yield { text: proseOf(c.why), n: c.n, kind: "text" }; }
  for (const h of stage.hints || []) yield { text: proseOf(h.c), n: h.n, kind: "hint" };
  if (stage.explain) yield { text: proseOf(stage.explain), n: stage.n, kind: "text" };
  if (stage.success) yield { text: proseOf(stage.success), n: stage.n, kind: "text" };
  for (const p of stage.pairs || []) { yield { text: proseOf(p.left), n: p.n, kind: "choice" }; yield { text: proseOf(p.right), n: p.n, kind: "choice" }; }
  for (const s of stage.steps || []) {
    yield { text: proseOf(s.prompt), n: s.n, kind: "text" };
    for (const c of s.choices) { yield { text: proseOf(c.c), n: c.n, kind: "choice" }; if (c.why) yield { text: proseOf(c.why), n: c.n, kind: "text" }; }
    if (s.explain) yield { text: proseOf(s.explain), n: s.n, kind: "text" };
  }
}

export function judge(text, kind = "text") {
  const wrong = [], advice = [];
  const bare = text.replace(/[“"][^“”"]*[”"]/g, (q) => q.replace(/\b(we|our|us|ours)\b/gi, "they"));
  for (const sentence of sentences(text)) {
    const words = countWords(sentence);
    if (words > LONGEST) wrong.push(`a sentence of ${words} words, ${LONGEST} is the most: "${sentence.slice(0, 70)}…"`);
    else if (words > SHORT && ["title", "label", "hint", "choice"].includes(kind)) advice.push(`a ${kind} of ${words} words, ${SHORT} is enough where it can be: "${sentence.slice(0, 60)}…"`);
  }
  const low = text.toLowerCase().replace(/’/g, "'");
  for (const [phrase, form] of FORMS) if (form.test(low)) wrong.push(`"${phrase}" is not used here`);
  if (/\btapes?\b/i.test(text)) wrong.push("the word the house never uses: say prints, quotes or the record");
  if (PROVIDER.test(text)) wrong.push("a data provider is never named: say the feed, or name the public dataset");
  for (const m of bare.matchAll(/(^|[^\p{L}])(we|our|ours|us|let's|let us)(?=$|[^\p{L}])/giu)) if (m[2] !== "US") { wrong.push(`"${m[2]}": the reader is you, the author is nobody`); break; }
  if (/!/.test(text.replace(/⁂/g, ""))) wrong.push("no exclamation marks");
  const named = (m) => /^[A-Z]/.test(m[0]) && m.index > 0 && /\p{L}[\s,]*\s$/u.test(text.slice(0, m.index));
  for (const m of text.matchAll(/[\p{L}]+/gu)) {
    const word = m[0].toLowerCase(), british = Object.hasOwn(PAIRS, word) ? PAIRS[word] : null;
    if (british && !(word.startsWith("program") && PROGRAMS.test(text.slice(Math.max(0, m.index - 20), m.index + word.length))) && !named(m)) wrong.push(`"${m[0]}" is written ${british}`);
  }
  for (const m of text.matchAll(IZE)) if (!KEEP.has(m[0].toLowerCase()) && !named(m)) wrong.push(`"${m[0]}" is written ${m[1]}${m[2].replace("z", "s")}`);
  for (const m of text.matchAll(YZE)) if (!named(m)) wrong.push(`"${m[0]}" is written ${m[1]}s${m[2]}`);
  const minus = /(^|[\s(=[,/])-(?=[\d.∞])/.exec(text);
  if (minus) wrong.push(`a hyphen stands for a minus in "${text.slice(Math.max(0, minus.index - 8), minus.index + 12).trim()}": write −`);
  if (/\s--?\s/.test(text)) wrong.push("a hyphen stands for a dash: use a full stop, a colon or a comma");
  if (/\s—\s|—/.test(text)) wrong.push("an em dash: use a full stop, a colon or a comma");
  const bareDot = /(^|[\s(=])[−+]?\.\d/.exec(text);
  if (bareDot) wrong.push(`a number without its leading zero in "${text.slice(Math.max(0, bareDot.index - 6), bareDot.index + 10).trim()}"`);
  const long = /(?<![\d.,/])\d{5,}(?![\d/])/.exec(text);
  if (long) wrong.push(`${long[0]} needs a comma between its thousands: ${Number(long[0]).toLocaleString("en-US")}`);
  if (/\?\s+[^?.!]{0,160}\?/.test(text) && kind === "text") advice.push("two questions in a row");
  return { wrong, advice };
}

export function wordsOf(stage) {
  const problems = [], advice = [];
  for (const row of rowsOf(stage)) {
    if (!row.text || !row.text.trim()) continue;
    const got = judge(row.text, row.kind);
    for (const text of got.wrong) problems.push({ file: stage.file, line: row.n, text });
    for (const text of got.advice) advice.push({ file: stage.file, line: row.n, text });
  }
  return { problems, advice };
}

export function lengthOf(stage) {
  let words = 0;
  for (const row of rowsOf(stage)) if (row.kind !== "title") words += countWords(row.text);
  return words;
}
export function hasBox(stage, kinds) {
  let found = false;
  walk(stage.body || [], (node) => { if (node.t === "box" && kinds.includes(node.kind)) found = true; });
  return found;
}
