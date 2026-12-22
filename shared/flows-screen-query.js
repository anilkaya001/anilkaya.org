import { MEASURES, SECTORS, MONTH, measureOf } from "./flows-screen-measures.js";
import { lex, phraseBook } from "./flows-screen-lex.js";
import { HORIZON_SESSIONS } from "./flows-horizon.js";

export const WEEK = 5;

const book = (table) => phraseBook(Object.entries(table).flatMap(([value, words]) => words.map((w) => [w, value])));
const whole = (x) => {
  const [m, e = "0"] = String(x).split("e"), [a, b = ""] = m.split(".");
  return [Number(a + b), Number(e) - b.length];
};
const times = (x, y) => {
  const [a, p] = whole(x), [b, q] = whole(y);
  return Number.isSafeInteger(a * b) ? Number(`${a * b}e${p + q}`) : x * y;
};
const less = (v) => 0 - v;

const DAY_NOTE = "Days are counted as trading sessions.";
const WEEK_NOTE = "A week is counted as 5 sessions.";
const MONTH_NOTE = `A month is counted as ${MONTH} sessions.`;

export const TWO_MEANINGS = Object.freeze(["Move", "Size", "Delta"]);

export const MEASURE_BOOK = phraseBook([
  ...MEASURES.flatMap((m) => [m.label, ...m.words].map((w) => [w, { k: m.k }])),
  ...MEASURES.filter((m) => !TWO_MEANINGS.includes(m.head)).map((m) => [m.head, { k: m.k }]),
]);

const SECTOR_BOOK = phraseBook(SECTORS.flatMap(([name, , words]) => words.map((w) => [w, name])));

const OP_BOOK = book({
  gt: [">", "over", "above", "more than", "greater than", "higher than", "bigger than", "larger than", "exceeding", "exceeds", "beyond"],
  ge: [">=", "at least", "no less than", "not less than", "no lower than", "not under", "not below", "minimum", "min"],
  lt: ["<", "under", "below", "less than", "fewer than", "lower than", "smaller than", "beneath"],
  le: ["<=", "at most", "up to", "no more than", "not more than", "no higher than", "not over", "not above", "maximum", "max", "within"],
  eq: ["=", "exactly", "equals", "equal to"],
});

const POST_BOOK = book({
  ge: ["+", "or more", "or higher", "or above", "or greater", "or over", "or better", "and above", "and over", "and up", "and higher"],
  le: ["or less", "or lower", "or below", "or fewer", "or under", "and below", "and under", "and lower"],
});

const RANK_BOOK = book({
  top: ["top", "highest", "largest", "biggest", "greatest", "upper"],
  bottom: ["bottom", "lowest", "smallest", "least", "lower"],
});

const SHARE_BOOK = book({ 1: ["percentile"], 5: ["twentieth"], 10: ["decile", "tenth"], 20: ["quintile", "fifth"], 25: ["quartile", "quarter"], 50: ["half"] });
const PERCENT = new Set(["%", "percent", "pct"]);

const FILL = new Set(("a an the of in is are was were be been being its their it that which who whose where when has have having had show me find list get give see want " +
  "names name stocks stock companies company tickers ticker any all only just also with whichever those these there still").split(" "));
const JOIN = new Set([",", "and", "but", "plus", "then", "while"]);
const COUNTS = Object.freeze({ zero: 0, half: 0.5, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50 });

const PCT_WORDS = ["%", "percent", "pct", "per cent"];
const POINT_WORDS = ["pts", "pt", "points", "point", "vol points", "vol point", "vol pts", "vols", "volatility points", "percentage points"];
const BP_WORDS = ["bp", "bps", "basis points", "basis point"];
const TIMES_WORDS = ["x", "times"];
const TYPICAL_WORDS = ["typical days", "typical day", "ordinary days", "ordinary day", "sigma", "sigmas", "sd", "sds", "standard deviations", "standard deviation"];
const USUAL_WORDS = ["usual days", "usual day"];
const SESSION_WORDS = ["sessions", "session", "trading days", "trading day"];
const SIZE_WORDS = {
  1e6: ["m", "mm", "mn", "mln", "million", "millions"], 1e9: ["b", "bn", "bln", "billion", "billions"], 1e12: ["t", "tn", "tln", "trillion", "trillions"],
};
const unit = (rows) => phraseBook(rows.flatMap(([mul, words, note]) => words.map((w) => [w, { mul, note: note || null }])));
const DOLLARS = [1, ["dollars", "dollar", "usd"]];
const PERCENTS = [1, PCT_WORDS];

export const UNITS = Object.freeze({
  usd: unit([DOLLARS, [1e3, ["k", "thousand"]]]),
  cash: unit([...Object.entries(SIZE_WORDS).map(([mul, words]) => [Number(mul), words]), [1e3, ["k", "thousand"]], DOLLARS]),
  count: unit([[1e3, ["k", "thousand", "k contracts", "thousand contracts"]], [1e6, [...SIZE_WORDS[1e6], "m contracts", "million contracts"]], [1, ["contracts", "contract"]]]),
  cap: unit([...Object.entries(SIZE_WORDS).map(([mul, words]) => [Number(mul), words]), DOLLARS]),
  pct: unit([PERCENTS, [0.01, BP_WORDS]]),
  vol: unit([PERCENTS, [1, POINT_WORDS]]),
  pts: unit([[1, POINT_WORDS], PERCENTS]),
  tpts: unit([[1, POINT_WORDS], PERCENTS]),
  bp: unit([[1, BP_WORDS], [100, PCT_WORDS]]),
  adv: unit([PERCENTS]),
  advx: unit([[1, TIMES_WORDS], [0.01, PCT_WORDS]]),
  x: unit([[1, TIMES_WORDS], [0.01, PCT_WORDS]]),
  rx: unit([[1, TIMES_WORDS], [0.01, PCT_WORDS]]),
  pctl: unit([[1, ["th percentile", "st percentile", "nd percentile", "rd percentile", "th", "st", "nd", "rd", "percentile"]], PERCENTS]),
  idx: unit([]),
  sess: unit([[1, SESSION_WORDS], [1, ["days", "day"], DAY_NOTE], [WEEK, ["weeks", "week"], WEEK_NOTE], [MONTH, ["months", "month"], MONTH_NOTE]]),
  days: unit([[1, ["days", "day", ...SESSION_WORDS]]]),
  tday: unit([[1, [...TYPICAL_WORDS, ...TIMES_WORDS]]]),
  uday: unit([[1, [...USUAL_WORDS, ...TIMES_WORDS]]]),
});

const ANY_UNIT = phraseBook([PCT_WORDS, POINT_WORDS, BP_WORDS, TIMES_WORDS, TYPICAL_WORDS, USUAL_WORDS, SESSION_WORDS, ["days", "day", "weeks", "week", "months", "month", "k", "thousand"], ...Object.values(SIZE_WORDS)]
  .flatMap((words) => words.map((w) => [w, w])));

const EXAMPLE = Object.freeze({
  usd: "over 100", cap: "over 50b", cash: "over $1m", count: "over 100k", pct: "over 10%", vol: "over 50%", pts: "over 5 pts", tpts: "over 20 pts", bp: "over 1 bp", adv: "over 2%", advx: "over 1x",
  x: "over 2x", rx: "under 1x", pctl: "under 20", idx: "under 30", sess: "within 5 sessions", days: "over 25", tday: "over 2", uday: "over 2",
});

const STATE_BOOK = phraseBook([
  ...["dealers short gamma", "dealer short gamma", "dealers are short gamma", "dealers being short gamma", "short gamma"].map((w) => [w, { k: "gexAdv", side: -1 }]),
  ...["dealers long gamma", "dealer long gamma", "dealers are long gamma", "long gamma"].map((w) => [w, { k: "gexAdv", side: 1 }]),
  ...["insiders buying", "insiders net buying", "insiders are buying", "insiders are net buyers", "insiders net buyers", "insider buying", "insiders bought", "insiders have been buying"].map((w) => [w, { k: "ins3m", side: 1 }]),
  ...["insiders selling", "insiders net selling", "insiders are selling", "insiders are net sellers", "insiders net sellers", "insider selling", "insider net selling", "insiders sold", "insiders have been selling"].map((w) => [w, { k: "ins3m", side: -1 }]),
  ...["bullish tilt", "bullish premium tilt", "tilted bullish", "flow tilted bullish"].map((w) => [w, { k: "tilt", side: 1 }]),
  ...["bearish tilt", "bearish premium tilt", "tilted bearish", "flow tilted bearish"].map((w) => [w, { k: "tilt", side: -1 }]),
  ...["inverted term structure", "inverted term slope", "term structure inverted", "term slope inverted", "term structure in backwardation", "backwardation"].map((w) => [w, { k: "ts", side: 1 }]),
  ...["term structure in contango", "contango"].map((w) => [w, { k: "ts", side: -1 }]),
  ...["risers", "gainers", "advancers"].map((w) => [w, { k: "chg", side: 1 }]),
  ...["fallers", "losers", "decliners"].map((w) => [w, { k: "chg", side: -1 }]),
]);

const DIRECTION_BOOK = book({ 1: ["up", "gained", "rose", "up by"], "-1": ["down", "lost", "fell", "dropped", "down by"], 0: ["moved", "moved by", "moving", "moves"] });
const DAY_TAIL = phraseBook(["on the day", "today", "in the session", "that day", "either way"].map((w) => [w, true]));
const EVENT_BOOK = phraseBook(["earnings report", "earnings", "report", "reports", "reporting", "results", "earnings date"].map((w) => [w, true]));
const LAST = ["within", "in", "over", "during", "inside"].flatMap((w) => ["the last", "the past", "the previous", "last", "past"].map((x) => [`${w} ${x}`, -1]));
const AHEAD_BOOK = phraseBook([["within the next", 1], ["within", 1], ["in the next", 1], ["inside the next", 1], ["inside", 1], ["over the next", 1], ["during the next", 1], ["for the next", 1], ["for at least", 1], ["for", 1], ["in", 0], ...LAST]);
const PAST_BOOK = phraseBook(["reported within the last", "reported within the past", "reported within", "reported in the last", "reported in the past", "reported over the last", "reported over the past", "reported inside"].map((w) => [w, true]));
const NEAR_BOOK = phraseBook(["moves with", "move with", "moving with", "moved with", "related to", "linked to", "peers of"].map((w) => [w, true]));
const GAIN_BOOK = book({ 1: ["gainers", "risers", "advancers", "winners"], "-1": ["losers", "fallers", "decliners"] });
const BUT = ["but", "but for", "but not", "except", "except for", "other than", "excluding", "apart from", "aside from", "besides", "outside", "outside of", "save", "minus"];
const WHOLE = ["all", "any", "every", "everything", "anything", "everyone", ...["all", "any", "every", "all the", "all other"].flatMap((w) => ["name", "names", "stock", "stocks", "company", "companies", "ticker", "tickers", "sector", "sectors"].map((x) => `${w} ${x}`))];
const NOT_BOOK = phraseBook(["not in", "not", "non", "no", "ex", "exclude", "excluding", "except for", "except", "without", "outside", "outside of", "other than", "apart from", "aside from", "besides", "neither", "avoid", "avoiding", "skip", "omit", "minus", "leave out", "but not", ...WHOLE.flatMap((w) => BUT.flatMap((x) => [`${w} ${x}`, `${w}, ${x}`]))].map((w) => [w, true]));
const ONLY_BOOK = phraseBook(["nothing but", "none but", "nothing except", "nothing other than"].map((w) => [w, true]));
const SIGN_BOOK = book({ 1: ["positive"], "-1": ["negative"] });
const SORT_BOOK = phraseBook(["sort by", "sorted by", "order by", "ordered by", "ranked by", "rank by"].map((w) => [w, true]));
const FIELD_BOOK = phraseBook([["ticker", "t"], ["symbol", "t"], ["company", "nm"], ["company name", "nm"], ["name", "nm"], ["sector", "sec"]]);
const WAY_BOOK = book({
  "-1": ["high to low", "highest first", "largest first", "descending", "desc", "down"],
  1: ["low to high", "lowest first", "smallest first", "nearest first", "ascending", "asc", "up"],
});

const SIGN = "Puts sold count as much as calls bought. Say bullish tilt or bearish tilt.";
const CHANGES = "Say 1-day IV change or 1-week IV change.";
const TURNS = new Set(["up", "down", "rising", "falling", "rose", "fell", "higher", "lower", "crush", "spike", "jumped"]);
const UNSURE = phraseBook([
  ...["volatility", "vol"].map((w) => [w, "Say 30-day IV or realised volatility."]),
  ["delta", "Say flow delta or dealer delta."], ["vega", "Say flow vega."], ["slope", "Say term slope or front slope."],
  ["volume", "Say relative volume or option volume."], ["move", "Say up, down or moved, with a size."], ["premium", "Say IV less realised or net premium tilt."],
  ["implied move", "Say 5-day priced move or 30-day priced move."], ["expected move", "Say 5-day priced move or 30-day priced move."],
  ["priced move", "Say 5-day priced move or 30-day priced move."], ["iv change", CHANGES], ["size", "Say cap over 50b, or moved more than 2 typical days."],
  ...["banks", "bank", "semis", "semiconductors", "software", "biotech", "biotechs", "oil", "retail", "airlines", "miners", "insurers"].map((w) => [w, "The nightly universe holds sectors, not industries. Say tech or energy."]),
  ...["bullish flow", "bearish flow", "call buying", "put buying", "call selling", "put selling"].map((w) => [w, "Say bullish tilt or bearish tilt, such as bullish tilt over 25%."]),
  ...["short squeeze", "most shorted", "heavily shorted"].map((w) => [w, "Say short interest over 20%."]),
  ...["large cap", "mega cap", "mid cap", "small cap", "large caps", "mega caps", "mid caps", "small caps"].map((w) => [w, "Say a size, such as cap over 50b."]),
  ["quiet", "Say how quiet, such as moved less than 1 typical day."],
  ...["tight", "wide"].map((w) => [w, "Say how wide, such as option spread under 10%."]),
  ...["oversold", "overbought"].map((w) => [w, "Say a level, such as RSI under 30."]),
  ...["cheap", "rich", "expensive", "high", "low", "heavy", "big", "small", "large", "volatile", "liquid"].map((w) => [w, "Say a measure and a number, such as IV percentile under 20."]),
  ...["call tilt", "put tilt", "tilted to calls", "tilted to puts", "tilt to calls", "tilt to puts"].map((w) => [w, SIGN]),
  ...["week", "month", "quarter", "year", "ytd", "yesterday", "since", "this week", "this month", "this year", "last week", "last month", "last year", "past week", "past month", "past year"].map((w) => [w, "The nightly read holds one day's change."]),
  ...["beta", "dividend", "dividends", "dividend yield", "52 week high", "52 week low", "all time high", "revenue", "eps", "p/e", "pe ratio", "sharpe"].map((w) => [w, "The nightly universe does not hold this measure."]),
]);

const SAY = Object.freeze({
  or: "Or joins sectors only.",
  one: "One filter a measure: a rank and a range cannot be joined.",
  far: `Say how far, such as no report within ${HORIZON_SESSIONS} sessions.`,
  near: "Say within, such as report within 5 sessions.",
  size: "Say % or typical days, such as up more than 2 typical days.",
  way: "Say up or down, or a count of typical days.",
  share: "Say a share, such as top 10%.",
  which: "Say which measure to rank.",
  name: "Say a ticker, such as moves with NVDA.",
  not: "Not works with sectors only, such as not tech.",
  many: "Say how many, such as top 10 gainers.",
  past: "Say a count, such as reported within 5 sessions.",
  first: "Say which measure first, such as IV percentile under 20.",
  price: "Say price first, such as price under $20.",
  spread: "Say IV less realised, such as IV less realised over 5 pts.",
  two: "A measure is held against a figure, not another measure.",
});

const soft = (label) => (/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label);
const range = (k, lo, hi, loOpen = false, hiOpen = false) => ({ kind: "range", k, lo, hi, loOpen: lo !== null && loOpen, hiOpen: hi !== null && hiOpen });
const fail = (say, at) => ({ say, at });

export const filterId = (f) => (f.kind === "sector" ? "sector" : f.kind === "near" ? "near:" + f.t : f.k);

const byOp = (op, v) => (op === "gt" ? [v, null, true, false] : op === "ge" ? [v, null, false, false] : op === "lt" ? [null, v, false, true] : op === "le" ? [null, v, false, false] : [v, v, false, false]);

function sided(k, side, op, v) {
  if (op === "gt" || op === "ge") return side > 0 ? range(k, v, null, op === "gt") : range(k, null, less(v), false, op === "gt");
  if (op === "eq") return range(k, side > 0 ? v : less(v), side > 0 ? v : less(v));
  return side > 0 ? range(k, 0, v, true, op === "lt") : range(k, less(v), 0, op === "lt", true);
}

function reader(T, text, tickers) {
  const w = (i) => (i < T.length ? T[i].s : "");
  const fill = (i) => { while (i < T.length && FILL.has(T[i].s)) i++; return i; };

  function figure(i) {
    const t = T[i];
    if (!t) return null;
    if (t.t === "$") { const inner = figure(i + 1); return inner && T[i + 1].t === "n" ? { ...inner, usd: true } : null; }
    if (t.t === "n") return { v: t.v, next: i + 1, word: false };
    if (t.t !== "w" || !Object.hasOwn(COUNTS, t.s)) return null;
    if (t.s === "half" && (w(i + 1) === "a" || w(i + 1) === "an")) return { v: 0.5, next: i + 2, word: true };
    return { v: COUNTS[t.s], next: i + 1, word: true };
  }

  function amount(i, kind, label) {
    const n = figure(i);
    if (!n) return null;
    const u = UNITS[kind].at(T, n.next), other = u ? null : ANY_UNIT.at(T, n.next);
    if (n.usd && kind !== "usd" && kind !== "cap" && kind !== "cash") return { bad: fail(`${label} is not in dollars, say ${EXAMPLE[kind]}.`, i) };
    if (other) return { bad: fail(`${label} takes another unit, say ${EXAMPLE[kind]}.`, i) };
    const v = times(n.v, u ? u.value.mul : 1), bare = (kind === "cap" || (kind === "cash" && !n.usd)) && (!u || u.value.mul === 1) && Math.abs(n.v) < 1e6 && n.v !== 0;
    return { v, raw: n.v, next: u ? u.next : n.next, unit: Boolean(u), mul: u ? u.value.mul : 1, note: u ? u.value.note : null, bare, word: n.word };
  }

  const inherit = (a, b, kind) => ((kind === "cap" || kind === "cash") && a.bare && b.unit ? { ...a, v: times(a.raw, b.mul), bare: false } : a);
  const loose = (v, m) => (v.bare ? fail(`${m.label} needs a size, say ${EXAMPLE[m.kind]}.`, null) : null);

  const post = (i) => { const p = POST_BOOK.at(T, i); return p && !figure(p.next) ? p : null; };

  function span(i, m, join) {
    const a = amount(i, m.kind, m.label);
    if (!a) return null;
    if (a.bad) return a;
    if (!join.includes(w(a.next))) return null;
    const b = amount(a.next + 1, m.kind, m.label);
    if (!b) return null;
    if (b.bad) return b;
    const first = inherit(a, b, m.kind), bad = loose(first, m) || loose(b, m);
    if (bad) return { bad: { ...bad, at: i } };
    return { lo: Math.min(first.v, b.v), hi: Math.max(first.v, b.v), next: b.next, notes: [a.note, b.note], unit: a.unit || b.unit };
  }

  function comparison(i, m) {
    let j = fill(i);
    if (w(j) === "between" || w(j) === "from") {
      const s = span(j + 1, m, ["and", "to", "-", "through"]);
      if (s && s.bad) return s;
      if (s) return { f: range(m.k, s.lo, s.hi), next: s.next, notes: s.notes };
      if (w(j) === "from") {
        const a = amount(j + 1, m.kind, m.label);
        if (a && a.bad) return a;
        if (a && !a.bare) return { f: range(m.k, a.v, null), next: a.next, notes: [a.note] };
      }
      return { bad: fail(`After ${m.label}, say two figures, such as 10 to 20.`, j) };
    }
    const op = OP_BOOK.at(T, j);
    if (op) {
      const a = amount(figure(op.next) ? op.next : fill(op.next), m.kind, m.label);
      if (!a) { const other = MEASURE_BOOK.at(T, fill(op.next)); return { bad: fail(!other ? `${m.label} needs a figure, say ${EXAMPLE[m.kind]}.` : [m.k, other.value.k].sort().join() === "iv30,rv20" ? SAY.spread : SAY.two, j), open: op.next >= T.length }; }
      if (a.bad) return a;
      const bad = loose(a, m);
      if (bad) return { bad: { ...bad, at: j }, open: a.next >= T.length };
      return { f: range(m.k, ...byOp(op.value, a.v)), next: a.next, notes: [a.note] };
    }
    const s = span(j, m, ["to", "-", "through"]);
    if (s && s.bad) return s;
    if (s) return { f: range(m.k, s.lo, s.hi), next: s.next, notes: s.notes };
    if (T[j] && (T[j].t === "n" || T[j].t === "$")) {
      const a = amount(j, m.kind, m.label);
      if (a && a.bad) return a;
      const way = a ? post(a.next) : null, bad = a && way ? loose(a, m) : null;
      if (bad) return { bad: { ...bad, at: j } };
      if (way) return { f: range(m.k, ...byOp(way.value, a.v)), next: way.next, notes: [a.note] };
      return { bad: fail(`After ${m.label}, say over, under or a range.`, j), open: Boolean(a) && a.next >= T.length };
    }
    const sign = SIGN_BOOK.at(T, j);
    if (sign && m.signed) return { f: sided(m.k, Number(sign.value), "gt", 0), next: sign.next, notes: [] };
    if (w(j) === "inverted" && m.k === "ts") return { f: sided("ts", 1, "gt", 0), next: j + 1, notes: [] };
    const rank = share(j);
    if (rank && !rank.bad) return { f: { kind: "top", k: m.k, side: rank.side, ...rank.size }, next: rank.next, notes: [] };
    return null;
  }

  function share(i) {
    const j = fill(i), side = RANK_BOOK.at(T, j);
    if (!side) return null;
    const part = SHARE_BOOK.at(T, side.next);
    if (part && w(side.next) !== "percentile") return { side: side.value, size: { p: Number(part.value) }, next: part.next };
    const n = T[side.next];
    if (!n || n.t !== "n") return { bad: fail(SAY.share, i), open: side.next >= T.length };
    if (PERCENT.has(w(side.next + 1))) return n.v > 0 && n.v <= 100 ? { side: side.value, size: { p: n.v }, next: side.next + 2 } : { bad: fail(SAY.share, i) };
    if (Number.isInteger(n.v) && n.v > 0) return { side: side.value, size: { n: n.v }, next: side.next + 1 };
    return { bad: fail(SAY.share, i) };
  }

  function ranked(i) {
    const s = share(i);
    if (!s) return null;
    const lead = RANK_BOOK.at(T, fill(i)), who = s.bad ? GAIN_BOOK.at(T, fill(lead.next)) : GAIN_BOOK.at(T, fill(s.next));
    if (who && s.bad) return { bad: fail(SAY.many, i), whole: true };
    if (s.bad) return s;
    if (who) return s.side === "top" ? { items: [{ kind: "top", k: "chg", side: who.value === "1" ? "top" : "bottom", ...s.size }], next: who.next, notes: [] } : { bad: fail(SAY.many, i), whole: true };
    let j = fill(s.next);
    if (["by", "for", "on"].includes(w(j))) j = fill(j + 1);
    const m = MEASURE_BOOK.at(T, j);
    if (!m) return { bad: fail(SAY.which, i), open: j >= T.length };
    return { items: [{ kind: "top", k: m.value.k, side: s.side, ...s.size }], next: m.next, notes: [m.value.note] };
  }

  function magnitude(i, k, side, kinds) {
    const op = OP_BOOK.at(T, i), from = op ? op.next : i;
    if (w(i) === "between" || (!op && figure(i))) {
      const at = w(i) === "between" ? i + 1 : i;
      for (const [key, kind] of kinds) {
        const s = span(at, { ...measureOf(key), kind }, ["and", "to", "-", "through"]);
        if (s && !s.bad && s.lo >= 0 && (s.unit || kinds.length === 1)) return { f: side < 0 ? range(key, less(s.hi), less(s.lo)) : range(key, s.lo, s.hi), next: s.next, notes: s.notes };
      }
    }
    if (!op && !(T[from] && figure(from))) return null;
    for (const [key, kind] of kinds) {
      const a = amount(from, kind, measureOf(key).label);
      if (a && !a.bad && a.v >= 0 && (a.unit || kinds.length === 1 || (kind === "cash" && !a.bare && a.v > 0))) { const way = op ? null : post(a.next); return { f: sided(key, side, op ? op.value : way ? way.value : "ge", a.v), next: way ? way.next : a.next, notes: [a.note], op: Boolean(op) }; }
    }
    return { bad: fail(kinds.length > 1 ? (kinds[0][0] === "insd" ? "Say a size, such as insiders buying over $1m." : SAY.size) : `Say a figure, such as ${EXAMPLE[kinds[0][1]]}.`, i), open: from >= T.length || (figure(from) || { next: 0 }).next >= T.length };
  }

  function state(i) {
    const s = STATE_BOOK.at(T, i);
    if (!s) return null;
    const { k, side } = s.value, big = OP_BOOK.at(T, s.next) ? magnitude(s.next, k, side, k === "ins3m" ? [["insd", "cash"], [k, "bp"]] : [[k, measureOf(k).kind]]) : null;
    if (big && big.bad) return big;
    if (big) return { items: [big.f], next: big.next, notes: big.notes };
    return { items: [sided(k, side, "gt", 0)], next: s.next, notes: [] };
  }

  function direction(i) {
    const d = DIRECTION_BOOK.at(T, i);
    if (!d || (w(i) === "up" && w(i + 1) === "to")) return null;
    const side = Number(d.value), tail = (j) => { const t = DAY_TAIL.at(T, j); return t ? t.next : j; };
    let j = tail(d.next);
    if (side === 0) {
      const big = magnitude(j, "mv", 1, [["mv", "tday"]]);
      if (big && big.bad) return { bad: fail(SAY.way, i), open: big.open };
      if (!big) return { bad: fail(SAY.way, i), open: j >= T.length };
      const f = big.f.lo === 0 && big.f.loOpen ? { ...big.f, lo: null, loOpen: false } : big.f;
      return { items: [f], next: tail(big.next), notes: big.notes };
    }
    const big = magnitude(j, "chg", side, [["zd", "tday"], ["chg", "pct"]]);
    if (big && big.bad) return { ...big, bad: { ...big.bad, at: i } };
    if (big) return { items: [big.f], next: tail(big.next), notes: big.notes };
    return { items: [sided("chg", side, "gt", 0)], next: j, notes: [] };
  }

  const AWAY = { ed: new Set(["away", "out", "ahead", "off", "from", "now"]), rd: new Set(["ago", "back", "earlier"]) }, NOW = new Set(["now"]);
  const beyond = (j, k) => { while ((AWAY[k] || NOW).has(w(j))) j++; return j; };
  function dated(f, j, notes) {
    const past = f.k === "ed" && AWAY.rd.has(w(j)), k = past ? "rd" : f.k;
    return { items: [{ ...f, k }], next: beyond(j, k), notes };
  }
  const sessions = (j, m) => amount(j, "sess", m.label) || (["week", "month"].includes(w(j)) ? { ...(({ value, next }) => ({ v: value.mul, next, note: value.note }))(UNITS.sess.at(T, j)) } : null);

  function report(i) {
    const past = PAST_BOOK.at(T, i);
    if (past) {
      const a = sessions(past.next, measureOf("rd"));
      if (!a || a.bad) return { bad: fail(SAY.past, i), open: past.next >= T.length };
      return dated(range("rd", null, a.v), a.next, [a.note]);
    }
    if (w(i) === "reported") {
      const c = i + 1 < T.length ? comparison(i + 1, measureOf("rd")) : null;
      return c && !c.bad ? dated(c.f, c.next, c.notes) : { bad: fail(SAY.past, i), open: i + 1 >= T.length || Boolean(c && c.open) };
    }
    let j = i;
    const no = w(j) === "no" || w(j) === "without" || w(j) === "not";
    if (no) j++;
    while (["a", "an", "any", "next", "upcoming", "the"].includes(w(j))) j++;
    const noun = EVENT_BOOK.at(T, j);
    if (!noun) return null;
    j = noun.next;
    while (["due", "coming", "is", "are", "up", "scheduled"].includes(w(j))) j++;
    const ahead = AHEAD_BOOK.at(T, j), m = measureOf("ed");
    if (ahead) {
      const s = !no ? span(ahead.next, m, ["to", "-", "and"]) : null;
      if (s && !s.bad) return dated(range(ahead.value < 0 ? "rd" : "ed", s.lo, s.hi), s.next, s.notes);
      const a = sessions(ahead.next, m);
      if (!a || a.bad) return { bad: a && a.bad ? { ...a.bad, at: i } : fail(no ? SAY.far : SAY.near, i), open: ahead.next >= T.length };
      if (ahead.value < 0) return dated(no ? range("rd", a.v, null, true) : range("rd", null, a.v), a.next, [a.note]);
      if (no) return dated(range("ed", a.v, null, true), a.next, [a.note]);
      if (!ahead.value) return { bad: fail(SAY.near, i) };
      return dated(range("ed", null, a.v), a.next, [a.note]);
    }
    if (no) return { bad: fail(SAY.far, i), open: j >= T.length };
    const c = comparison(j, m);
    if (c && c.bad) return { ...c, bad: { ...c.bad, at: i } };
    if (c) return dated(c.f, c.next, c.notes);
    return { bad: fail(SAY.near, i), open: j >= T.length };
  }

  function near(i) {
    const n = NEAR_BOOK.at(T, i);
    if (!n) return null;
    const plain = T[n.next], j = tickers && plain && tickers.has(text.slice(plain.at, plain.end).toUpperCase()) ? n.next : fill(n.next);
    if (!T[j]) return { bad: fail(SAY.name, i), open: true };
    const raw = /^[A-Za-z][A-Za-z0-9]*(?:[.\-/][A-Za-z]{1,2})?(?![A-Za-z0-9])/.exec(text.slice(T[j].at));
    if (!raw) return { bad: fail(SAY.name, i) };
    const t = raw[0].toUpperCase().replace(/[-/]/, "."), end = T[j].at + raw[0].length;
    let next = j;
    while (next < T.length && T[next].at < end) next++;
    if (tickers && !tickers.has(t)) return { bad: fail(`${t.slice(0, 12)} is not in the nightly universe.`, i), open: next >= T.length };
    return { items: [{ kind: "near", t }], next, notes: [] };
  }

  function sector(i) {
    const not = NOT_BOOK.at(T, i);
    let j = not ? fill(not.next) : i;
    const one = SECTOR_BOOK.at(T, j);
    if (!one) return null;
    const names = [one.value];
    j = one.next;
    for (;;) {
      let q = j;
      while (["names", "stocks", "sector", "sectors", "companies", "shares"].includes(w(q))) q++;
      if (!["or", "and", ",", "/", "+", ...(not ? ["nor"] : [])].includes(w(q))) { j = q; break; }
      while (["or", "and", ",", "in"].includes(w(q + 1))) q++;
      const more = SECTOR_BOOK.at(T, q + 1);
      if (!more) { while (["names", "stocks", "sector", "sectors", "companies", "shares"].includes(w(j))) j++; break; }
      if (!names.includes(more.value)) names.push(more.value);
      j = more.next;
    }
    return { items: [not ? { kind: "sector", out: names } : { kind: "sector", in: names }], next: j, notes: [] };
  }

  function measured(i) {
    const hit = MEASURE_BOOK.at(T, i);
    if (!hit) return null;
    const event = EVENT_BOOK.at(T, i);
    if (event && event.next >= hit.next) return null;
    const m = measureOf(hit.value.k), c = comparison(hit.next, m);
    if (!c || c.bad) {
      for (let less = MEASURE_BOOK.shorter(T, i, hit.next); less; less = MEASURE_BOOK.shorter(T, i, less.next)) {
        const again = comparison(less.next, measureOf(less.value.k));
        if (again && !again.bad) return { items: [again.f], next: beyond(again.next, less.value.k), notes: again.notes };
      }
    }
    if (c && c.bad) return { ...c, bad: { ...c.bad, at: i } };
    if (c) return { items: [c.f], next: beyond(c.next, m.k), notes: [hit.value.note, ...c.notes] };
    if (m.k === "ins3m" && T.slice(i, hit.next).some((t) => t.s.startsWith("buy"))) return { items: [sided("ins3m", 1, "gt", 0)], next: hit.next, notes: [] };
    if (m.k === "iv30" && TURNS.has(w(hit.next))) return { bad: fail(CHANGES, i), whole: true, open: false };
    return { bad: fail(`After ${m.label}, say ${EXAMPLE[m.kind]}.`, i), open: fill(hit.next) >= T.length, k: m.k };
  }

  const MIRROR = Object.freeze({ gt: "lt", ge: "le", lt: "gt", le: "ge", eq: "eq" });

  function chained(i) {
    const v = figure(i);
    if (!v) return null;
    for (let j = v.next; j <= Math.min(T.length - 1, v.next + 2); j++) {
      const op = T[j].t === "o" ? OP_BOOK.at(T, j) : null, m = op ? MEASURE_BOOK.at(T, op.next) : null;
      if (!m) continue;
      const at = measureOf(m.value.k), a = amount(i, at.kind, at.label);
      if (!a || a.bad || a.next !== j) return null;
      const bad = loose(a, at);
      if (bad) return { bad: { ...bad, at: i } };
      const f = range(at.k, ...byOp(MIRROR[op.value], a.v)), then = T[m.next] && T[m.next].t === "o" ? comparison(m.next, at) : null;
      if (then && then.bad) return { ...then, bad: { ...then.bad, at: i } };
      const both = then ? join(f, then.f) : f;
      if (!both) return { bad: fail(`No ${soft(at.label)} meets both limits.`, i), next: then.next };
      return { items: [both], next: then ? then.next : m.next, notes: [m.value.note, a.note, ...(then ? then.notes : [])] };
    }
    return null;
  }

  function flipped(i) {
    const chain = chained(i);
    if (chain) return chain;
    const op = OP_BOOK.at(T, i), from = op ? op.next : i, n = T[from];
    if (!n || (n.t !== "n" && n.t !== "$" && !(op && figure(from)))) return null;
    const v = figure(from);
    if (!v) return null;
    for (let j = v.next; j <= Math.min(T.length - 1, v.next + 4); j++) {
      const m = MEASURE_BOOK.at(T, fill(j));
      if (!m) continue;
      const at = measureOf(m.value.k), a = amount(from, at.kind, at.label);
      if (!a || a.bad) return a ? { bad: { ...a.bad, at: i } } : null;
      const more = op ? null : post(a.next), way = op ? op.value : more ? more.value : null, end = more ? more.next : a.next;
      if (!way || fill(end) !== fill(j)) continue;
      const bad = loose(a, at);
      if (bad) return { bad: { ...bad, at: i } };
      return { items: [range(at.k, ...byOp(way, a.v))], next: m.next, notes: [m.value.note, a.note] };
    }
    return null;
  }

  function signed(i) {
    const s = SIGN_BOOK.at(T, i), m = s ? MEASURE_BOOK.at(T, s.next) : null;
    if (!m || !measureOf(m.value.k).signed) return null;
    return { items: [sided(m.value.k, Number(s.value), "gt", 0)], next: m.next, notes: [m.value.note] };
  }

  function order(i) {
    const s = SORT_BOOK.at(T, i);
    if (!s) return null;
    const sort = [];
    let j = s.next;
    for (;;) {
      j = fill(j) > j && FIELD_BOOK.at(T, j) ? j : fill(j);
      const field = FIELD_BOOK.at(T, j), m = field ? null : MEASURE_BOOK.at(T, j);
      if (!field && !m) return sort.length ? { items: [], sort, next: j, notes: [] } : { bad: fail("Say a measure to sort by.", i), open: j >= T.length };
      j = (field || m).next;
      const way = WAY_BOOK.at(T, j), k = field ? field.value : m.value.k;
      if (way) j = way.next;
      if (!sort.some((x) => x.k === k)) sort.push({ k, d: way ? Number(way.value) : field ? 1 : measureOf(k).first });
      if (w(j) !== "then") return { items: [], sort, next: j, notes: m ? [m.value.note] : [] };
      j += w(j + 1) === "by" ? 2 : 1;
    }
  }

  const RULES = [order, ranked, report, near, state, measured, sector, direction, flipped, signed];

  function clause(i) {
    let worst = null;
    for (const rule of RULES) {
      const r = rule(i);
      if (r && !r.bad) return r;
      if (r && !worst) worst = r;
    }
    if (worst) return worst;
    const vague = UNSURE.at(T, i), not = vague ? null : NOT_BOOK.at(T, i);
    if (not) return { bad: fail(SAY.not, i), whole: true, hold: true, next: Math.max(not.next, i + 1), open: false };
    if (vague) return { bad: fail(vague.value, i), whole: vague.value === SIGN, open: false };
    const op = OP_BOOK.at(T, i), bare = figure(op ? op.next : i);
    return { bad: fail(bare ? (bare.usd ? SAY.price : SAY.first) : null, i), open: false };
  }

  return { w, fill, clause, comparison };
}

function join(a, b) {
  if (a.kind === "sector") {
    const inn = [...new Set([...(a.in || []), ...(b.in || [])])], out = [...new Set([...(a.out || []), ...(b.out || [])])];
    if (!inn.length) return { kind: "sector", out };
    const kept = inn.filter((s) => !out.includes(s));
    return kept.length ? { kind: "sector", in: kept } : null;
  }
  if (a.kind === "near") return a;
  if (a.kind === "top" || b.kind === "top") return JSON.stringify(a) === JSON.stringify(b) ? a : undefined;
  const low = b.lo === null || (a.lo !== null && (a.lo > b.lo || (a.lo === b.lo && a.loOpen))) ? a : b;
  const high = b.hi === null || (a.hi !== null && (a.hi < b.hi || (a.hi === b.hi && a.hiOpen))) ? a : b;
  const f = range(a.k, low.lo, high.hi, low.loOpen, high.hiOpen);
  return f.lo !== null && f.hi !== null && (f.lo > f.hi || (f.lo === f.hi && (f.loOpen || f.hiOpen))) ? null : f;
}

export function parseQuery(text, { tickers = null, strict = false } = {}) {
  const source = String(text || "").slice(0, 2000), T = lex(source), read = reader(T, source, tickers);
  const filters = [], left = [], notes = new Set();
  let sort = null, i = 0, or = -1, any = false, from = 0, was = [[], null], last = null;
  const drop = (from, to, say, open) => left.push({ at: T[from].at, end: T[to - 1].end, text: source.slice(T[from].at, T[to - 1].end), say, open: Boolean(open) });
  while (i < T.length) {
    const only = ONLY_BOOK.at(T, i);
    if (only) { i = only.next; continue; }
    if (JOIN.has(read.w(i))) { if (read.w(i) === ",") last = null; i++; or = -1; from = i; was = [filters.slice(), sort]; continue; }
    if (read.w(i) === "or") { or = i; i++; continue; }
    let r = read.clause(i);
    const more = r.bad && last && or < 0 ? read.comparison(i, measureOf(last)) : null;
    if (more && !more.bad && more.f.kind === "range") r = { items: [more.f], next: more.next, notes: more.notes };
    if (r.bad && !r.hold && FILL.has(read.w(i))) { i++; continue; }
    if (strict && (r.bad || (or >= 0 && any))) {
      let end = r.next || i + 1;
      while (end < T.length && !JOIN.has(read.w(end))) end++;
      filters.splice(0, filters.length, ...was[0]);
      sort = was[1];
      drop(from, end, r.bad && r.bad.say && r.bad.say !== SAY.first ? r.bad.say : or >= 0 ? SAY.or : r.bad.say, r.open && end >= T.length);
      let stop = r.next || i + 1;
      while (r.bad && stop < end && (r.whole || read.clause(stop).bad)) stop++;
      left[left.length - 1].word = source.slice(T[i].at, T[stop - 1].end);
      i = end;
      or = -1;
      continue;
    }
    if (r.bad) {
      let end = r.next || i + 1;
      while (end < T.length && !JOIN.has(read.w(end)) && read.w(end) !== "or" && (r.whole || read.clause(end).bad)) end++;
      drop(or >= 0 ? or : i, end, r.bad.say, r.open && end >= T.length);
      i = end;
      or = -1;
      continue;
    }
    if (or >= 0 && any) { drop(or, r.next, SAY.or, false); i = r.next; or = -1; continue; }
    or = -1;
    for (const f of r.items) {
      const at = filters.findIndex((x) => filterId(x) === filterId(f));
      if (at < 0) { filters.push(f); continue; }
      const both = join(filters[at], f);
      if (both) filters[at] = both;
      else drop(i, r.next, both === undefined ? SAY.one : `This contradicts ${printFilter(filters[at])}.`, false);
    }
    if (r.sort) sort = r.sort;
    last = r.items.length && r.items[r.items.length - 1].kind === "range" ? r.items[r.items.length - 1].k : null;
    for (const n of r.notes || []) if (n) notes.add(n);
    any = true;
    i = r.next;
  }
  return { filters, sort, left, notes: [...notes] };
}

const MINUS = "−";
const trimmed = (v) => {
  const s = String(Math.round(Math.abs(v) * 1e6) / 1e6);
  return (v < 0 && s !== "0" ? MINUS : "") + s;
};

function printed(v, kind) {
  const s = trimmed(v), one = Math.abs(v) === 1;
  if (kind === "usd") return v < 0 ? MINUS + "$" + s.slice(1) : "$" + s;
  if (kind === "cap" || kind === "cash" || kind === "count") {
    const a = Math.abs(v), [mul, tag] = a >= 1e12 ? [1e12, "T"] : a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 && kind !== "cap" ? [1e3, "K"] : [1, ""];
    return (v < 0 ? MINUS : "") + (kind === "count" ? "" : "$") + trimmed(a / mul) + tag;
  }
  if (kind === "pct" || kind === "vol" || kind === "adv") return s + "%";
  if (kind === "pts" || kind === "tpts") return s + " pts";
  if (kind === "bp") return s + " bp";
  if (kind === "x" || kind === "rx" || kind === "advx") return s + "×";
  if (kind === "sess") return s + (one ? " session" : " sessions");
  if (kind === "days") return s + (one ? " day" : " days");
  if (kind === "tday") return s + (one ? " typical day" : " typical days");
  if (kind === "uday") return s + (one ? " usual day" : " usual days");
  return s;
}

const TAIL = Object.freeze({ pct: "%", vol: "%", adv: "%", pts: " pts", tpts: " pts", bp: " bp", x: "×", rx: "×", advx: "×", sess: " sessions", days: " days", tday: " typical days", uday: " usual days" });
export const printValue = (v, k) => printed(v, measureOf(k).kind);

export function printRange(k, lo, hi) {
  const { kind } = measureOf(k), a = printed(lo, kind), tail = TAIL[kind];
  return (tail && a.endsWith(tail) ? a.slice(0, -tail.length) : tail && lo === 1 ? trimmed(lo) : a) + " to " + printed(hi, kind);
}

const OVER = (open) => (open ? "over" : "at least");
const UNDER = (open) => (open ? "under" : "at most");
const MORE = (open) => (open ? "more than" : "at least");
const LESS = (open) => (open ? "less than" : "at most");

function phrase(f) {
  const { k, lo, hi, loOpen, hiOpen } = f, { kind } = measureOf(k);
  const over = lo !== null && hi === null, under = hi !== null && lo === null;
  if (k === "ed") {
    if (under && !hiOpen) return `Report within ${printed(hi, kind)}`;
    if (over && loOpen) return `No report within ${printed(lo, kind)}`;
  }
  if (k === "rd" && under && !hiOpen) return `Reported within ${printed(hi, kind)}`;
  if ((over && lo === 0 && loOpen) || (under && hi === 0 && hiOpen)) {
    if (k === "gexAdv") return over ? "Dealers long gamma" : "Dealers short gamma";
    if (k === "ins3m") return over ? "Insiders net buying" : "Insiders net selling";
    if (k === "tilt") return over ? "Bullish tilt" : "Bearish tilt";
    if (k === "chg") return over ? "Up on the day" : "Down on the day";
  }
  if (k === "chg" || k === "zd") {
    if (over && lo > 0) return `Up ${MORE(loOpen)} ${printed(lo, kind)}`;
    if (under && hi < 0) return `Down ${MORE(hiOpen)} ${printed(-hi, kind)}`;
  }
  if (k === "insd" && ((over && lo > 0) || (under && hi < 0))) return `Insiders net ${over ? "buying" : "selling"} ${over ? OVER(loOpen) : OVER(hiOpen)} ${printed(over ? lo : -hi, kind)}`;
  if (k === "mv" && over) return `Moved ${MORE(loOpen)} ${printed(lo, kind)}`;
  if (k === "mv" && under) return `Moved ${LESS(hiOpen)} ${printed(hi, kind)}`;
  return null;
}

export function printFilter(f) {
  if (f.kind === "sector") return (f.in ? "" : "Not ") + (f.in || f.out).join(" or ");
  if (f.kind === "near") return `Moves with ${f.t}`;
  const m = measureOf(f.k);
  if (f.kind === "top") return `${f.side === "bottom" ? "Bottom" : "Top"} ${f.n ? f.n + " by" : trimmed(f.p) + "%"} ${soft(m.label)}`;
  const said = phrase(f);
  if (said) return said;
  if (f.lo !== null && f.hi !== null) {
    if (!f.loOpen && !f.hiOpen) return f.lo === f.hi ? `${m.label} exactly ${printed(f.lo, m.kind)}` : `${m.label} ${printRange(f.k, f.lo, f.hi)}`;
    return `${m.label} ${OVER(f.loOpen)} ${printed(f.lo, m.kind)}, ${soft(m.label)} ${UNDER(f.hiOpen)} ${printed(f.hi, m.kind)}`;
  }
  return f.lo !== null ? `${m.label} ${OVER(f.loOpen)} ${printed(f.lo, m.kind)}` : `${m.label} ${UNDER(f.hiOpen)} ${printed(f.hi, m.kind)}`;
}

export const printQuery = (filters) => filters.map(printFilter).join(", ");

export function mergeFilters(held, fresh) {
  const out = held.slice();
  for (const f of fresh) {
    const at = out.findIndex((x) => filterId(x) === filterId(f));
    if (at < 0) { out.push(f); continue; }
    const old = out[at];
    if (f.kind !== "range" || old.kind !== "range" || (f.lo !== null && f.hi !== null)) { out[at] = f; continue; }
    out[at] = join(f.lo !== null ? { ...old, lo: null, loOpen: false } : { ...old, hi: null, hiOpen: false }, f) || f;
  }
  return out;
}

const fits = (typed, words) => {
  if (typed.length > words.length) return -1;
  for (let from = 0; from + typed.length <= words.length; from++) {
    let same = true;
    for (let j = 0; same && j < typed.length; j++) same = j === typed.length - 1 ? words[from + j].startsWith(typed[j]) : words[from + j] === typed[j];
    if (same) return from === 0 ? (typed.length === words.length && words[words.length - 1] === typed[typed.length - 1] ? 0 : 1) : 2;
  }
  return -1;
};

const TABLE = Object.freeze([
  ...MEASURES.map((m) => ({ kind: "measure", k: m.k, text: m.label, words: [m.label, ...m.words] })),
  ...SECTORS.map(([name, , words]) => ({ kind: "sector", text: name, words })),
  ...[["Dealers short gamma"], ["Dealers long gamma"], ["Insiders net buying over $1M", "insiders buying over $1m", "insiders buying"], ["Insiders net selling over $1M", "insiders selling over $1m", "insiders selling"], ["Top 10 gainers", "biggest gainers"], ["Top 10 losers", "biggest losers"], ["Bullish tilt over 25%"], ["Bearish tilt over 25%"], ["Report within 5 sessions", "earnings within 5 sessions"],
    [`No report within ${HORIZON_SESSIONS} sessions`, `no earnings within ${HORIZON_SESSIONS} sessions`], ["Reported within 5 sessions"], ["Up more than 2 typical days"], ["Down more than 2 typical days"], ["Moved less than 1 typical day"], ["Top 10% IV less realised"], ["Top 10% net premium tilt"], ["Bottom 10% IV percentile"], ["Top 50 by market cap"]]
    .map(([text, ...words]) => ({ kind: "clause", text, words: [text, ...words] })),
].map((row) => Object.freeze({ ...row, read: row.words.map((x) => lex(x).map((t) => t.s)) })));

export function suggest(tail, limit = 7) {
  const typed = lex(tail).map((t) => t.s), best = new Map();
  if (!typed.length) return [];
  TABLE.forEach((row, at) => {
    const score = Math.min(...row.read.map((x) => fits(typed, x)).map((x) => (x < 0 ? 9 : x)));
    if (score === 9) return;
    const id = row.k || row.text, had = best.get(id);
    if (!had || score < had.score) best.set(id, { score, at, kind: row.kind, k: row.k || null, text: row.text });
  });
  return [...best.values()].sort((a, b) => a.score - b.score || a.at - b.at).slice(0, limit).map(({ kind, k, text }) => ({ kind, k, text }));
}

export function tailOf(text, read = parseQuery(text)) {
  const last = read.left[read.left.length - 1], end = String(text).trimEnd().length;
  return last && last.end >= end ? { at: last.at, text: last.text } : { at: String(text).length, text: "" };
}
