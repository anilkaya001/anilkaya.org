import { cleanText, isTickerShape, lex } from "./flows-book-lex.js";

export const LINE_MAX = 240;

const ARTICLE = { vertical: "A spread", strangle: "A strangle", butterfly: "A butterfly", condor: "A condor", "iron condor": "An iron condor", "iron butterfly": "An iron butterfly", diagonal: "A diagonal", "risk reversal": "A risk reversal", collar: "A collar", ratio: "A ratio spread" };
const COUNT = ["no", "one", "two", "three", "four"];

export const REFUSALS = Object.freeze({
  empty: () => "Nothing typed.",
  long: () => "That line is too long to be a position.",
  unread: (x) => `Cannot read “${x}”.`,
  name: () => "Which name? Start with its ticker.",
  cover: (x) => `${x} is not covered here.`,
  holds: () => "Say how many shares, or add a strike and a date.",
  strike: () => "Which strike?",
  strikes: (kind) => `${ARTICLE[kind] || "That"} takes ${COUNT[NEED[kind]]} strikes.`,
  shape: () => "Three or four strikes need a word: butterfly, condor or iron condor.",
  expiry: () => "Which expiry?",
  expiries: () => "Two dates make a calendar or a diagonal. Say which.",
  pair: (kind) => `A ${kind} takes two expiries.`,
  right: () => "Calls or puts?",
  zero: () => "Zero is not a position.",
  whole: () => "Contracts come whole.",
  shut: () => "That closes a position. Type what you hold.",
  sign: () => "The sign and the words disagree.",
  cash: () => "The sign and the credit or debit disagree.",
  two: () => "One position a line.",
  numbers: (x) => `One number too many: ${x}.`,
  adjusted: () => "Adjusted contracts are not valued here.",
  big: () => "That is too large to be a position.",
});

export const refuse = (code, what = null) => ({ ok: false, code, what, why: REFUSALS[code](what) });

const NEED = Object.freeze({
  single: 1, "cash put": 1, vertical: 2, ratio: 2, straddle: 1, strangle: 2, butterfly: 3, condor: 4, "iron condor": 4, "iron butterfly": 3,
  calendar: 1, diagonal: 2, "risk reversal": 2, collar: 2, synthetic: 1, "covered call": 1, "protective put": 1,
});
const CREDIT = new Set(["iron condor", "iron butterfly"]);
const FREE = new Set(["risk reversal", "collar", "synthetic", "ratio"]);
const FLIPS = new Set(["vertical", "butterfly", "condor", "calendar", "diagonal"]);
const UNTYPED = new Set(["straddle", "strangle", "iron condor", "iron butterfly", "risk reversal", "collar", "synthetic"]);

class Refused extends Error {
  constructor(code, what) { super(code); this.answer = refuse(code, what); }
}
const stop = (code, what) => { throw new Refused(code, what); };

function unitLegs(kind, strikes, type, dates, ratio) {
  const opt = (q, y, k, x = dates[0]) => ({ q, y, k, x });
  const ks = strikes.map((s) => s.k), up = ks.slice().sort((a, b) => a - b);
  if (new Set(ks).size !== ks.length) stop("strikes", kind);
  const [a, b, c, d] = up;
  switch (kind) {
    case "single": case "cash put": return [opt(1, type, a)];
    case "vertical": return type === "C" ? [opt(1, "C", a), opt(-1, "C", b)] : [opt(1, "P", b), opt(-1, "P", a)];
    case "ratio": return type === "C" ? [opt(ratio.a, "C", a), opt(-ratio.b, "C", b)] : [opt(ratio.a, "P", b), opt(-ratio.b, "P", a)];
    case "straddle": return [opt(1, "C", a), opt(1, "P", a)];
    case "strangle": return [opt(1, "P", a), opt(1, "C", b)];
    case "butterfly": return [opt(1, type, a), opt(-2, type, b), opt(1, type, c)];
    case "condor": return [opt(1, type, a), opt(-1, type, b), opt(-1, type, c), opt(1, type, d)];
    case "iron condor": return [opt(1, "P", a), opt(-1, "P", b), opt(-1, "C", c), opt(1, "C", d)];
    case "iron butterfly": return [opt(1, "P", a), opt(-1, "P", b), opt(-1, "C", b), opt(1, "C", c)];
    case "calendar": return [opt(-1, type, a, dates[0]), opt(1, type, a, dates[1])];
    case "diagonal": return [opt(-1, type, ks[0], dates[0]), opt(1, type, ks[1], dates[1])];
    case "risk reversal": return [opt(-1, "P", a), opt(1, "C", b)];
    case "collar": return [opt(1, "P", a), opt(-1, "C", b)];
    case "synthetic": return [opt(1, "C", a), opt(-1, "P", a)];
    case "covered call": return [{ q: 100, y: "S", k: null, x: null }, opt(-1, "C", a)];
    default: return [{ q: 100, y: "S", k: null, x: null }, opt(1, "P", a)];
  }
}

const TAGS = { strangle: ["P", "C"], "iron condor": ["P", "P", "C", "C"], "risk reversal": ["P", "C"], collar: ["P", "C"] };

const FLAGGED = { iron: ["iron condor", "iron butterfly"], covered: ["covered call"], protective: ["protective put"], ratio: ["ratio"] };

function kindOf(toks, has) {
  let kinds = [...new Set(toks.filter((t) => t.role === "kind").map((t) => t.value))];
  if (kinds.length > 1) kinds = kinds.filter((k) => k !== "vertical");
  if (kinds.length > 1) stop("two");
  let kind = kinds[0] || null;
  if (has("iron")) kind = kind === "butterfly" ? "iron butterfly" : kind === null || kind === "condor" || kind === "iron condor" ? "iron condor" : stop("unread", "iron");
  if (has("covered") && kind === null) kind = "covered call";
  if (has("protective") && kind === null) kind = "protective put";
  if (has("ratio") || toks.some((t) => t.t === "ratio")) kind = kind === null || kind === "vertical" ? "ratio" : stop("unread", "ratio");
  const idle = toks.find((t) => t.role === "flag" && !FLAGGED[t.value].includes(kind));
  if (idle) stop("unread", idle.raw);
  return kind;
}

function signOf(kind, said, cash, bias, type) {
  if (kind === "cash put") return said === 1 || cash === 1 ? stop("sign") : -1;
  if (bias && kind === "vertical") {
    const want = (bias === 1) === (type === "C") ? 1 : -1;
    return cash && cash !== want ? stop("cash") : want;
  }
  if (FREE.has(kind)) return said || 1;
  if (CREDIT.has(kind)) return cash === -1 ? 1 : cash === 1 ? (said === -1 ? stop("cash") : -1) : said === 1 ? -1 : 1;
  if (cash === 1 && said === -1) stop("cash");
  if (cash === -1 && said === 1) return FLIPS.has(kind) ? -1 : stop("cash");
  return said || cash || 1;
}

function entryOf(kind, sign, price, cash) {
  if (price === null) return null;
  if (CREDIT.has(kind)) return -price;
  if (!FREE.has(kind)) return price;
  return cash === 0 ? price : -price * cash * -sign;
}

function assemble(all, at, nameTok, osi) {
  const toks = all.map((t) => (t === nameTok ? { ...t, t: "word", role: "name", value: null } : t));
  const name = osi ? osi.root.toUpperCase() : nameTok.name;
  const idx = new Map(toks.map((t, i) => [t, i]));
  const next = (t) => toks[idx.get(t) + 1] || null, prev = (t) => toks[idx.get(t) - 1] || null;
  const is = (t, ...roles) => !!t && t.t === "word" && roles.includes(t.role);
  const has = (flag) => toks.some((t) => t.role === "flag" && t.value === flag);
  const used = new Set();
  const nums = toks.filter((t) => t.t === "num");
  const free = () => nums.filter((t) => !used.has(t));
  const nameAt = nameTok ? idx.get(toks.find((t) => t.role === "name")) : idx.get(osi);
  if (toks.some((t) => t.role === "shut")) stop("shut");
  for (const t of nums) if (t.glued && is(prev(t), "name")) stop("unread", prev(t).raw + t.raw);

  let kind = kindOf(toks, has);
  const types = toks.filter((t) => t.role === "type");
  const stock = toks.filter((t) => t.role === "stock");
  let qty = null, price = null, said = 0, cash = 0;
  const setQty = (v, sign, t) => { if (qty !== null) stop("numbers", t.raw); qty = v; if (sign) { if (said && said !== sign) stop("sign"); said = sign; } };
  for (const t of toks.filter((x) => x.role === "act")) { if (said && said !== t.value) stop("sign"); said = t.value; }
  for (const t of toks.filter((x) => x.t === "sign")) { if (said && said !== t.v) stop("sign"); said = t.v; }
  for (const t of toks.filter((x) => x.role === "cash")) { if (cash && cash !== t.value) stop("cash"); cash = t.value; }
  for (const t of toks.filter((x) => x.t === "times")) setQty(t.v, t.sign, t);
  const setPrice = (t) => { if (price !== null) stop("numbers", t.raw); price = t.v; used.add(t); if (t.sign === -1) { if (cash === 1) stop("cash"); cash = -1; } };
  for (const t of nums) if (is(next(t), "lots", "stock") && !is(prev(t), "mark")) { setQty(t.v, t.sign, t); used.add(t); }
  for (const t of stock) { const n = next(t); if (n && n.t === "num" && qty === null && !used.has(n)) { setQty(n.v, n.sign, n); used.add(n); } }
  for (const t of free()) {
    const after = next(t), before = prev(t);
    if (is(before, "mark") || (is(after, "cash") && !is(next(after), "type", "kind")) || (is(before, "cash") && prev(t) !== toks[0])) setPrice(t);
  }

  const dates = toks.filter((t) => t.t === "date"), lists = toks.filter((t) => t.t === "list");
  const pairKind = kind === "calendar" || kind === "diagonal", wants = pairKind ? 2 : 1;
  const plain = dates.filter((t) => t.spec.wd === undefined || t.spec.d !== undefined || dates.length === 1);
  const wd = dates.find((t) => !plain.includes(t));
  const when = plain.map((t) => ({ tok: t, spec: wd && plain.length === 1 ? { ...t.spec, wd: wd.spec.wd } : t.spec }));
  for (const l of lists) if (when.length < wants && l.date && !is(next(l), "type", "kind", "flag", "bias")) when.push({ tok: l, spec: l.date });
  if (!when.length && lists.length > 1) { const l = lists.find((x) => x.date); if (l) when.push({ tok: l, spec: l.date }); }
  const strikeLists = lists.filter((l) => !when.some((w) => w.tok === l));

  const optionish = !!osi || types.length > 0 || kind !== null || when.length > 0 || strikeLists.length > 0;
  const lead = free()[0];
  if (qty === null && lead && idx.get(lead) < nameAt && !(is(next(lead), "type") && (next(lead).glued || next(lead).raw.length === 1)) && !lead.money) {
    const other = nums.some((t) => t !== lead && !used.has(t)) || strikeLists.length > 0 || when.some((w) => w.tok.or);
    if (!is(next(lead), "type") || other) { setQty(lead.v, lead.sign, lead); used.add(lead); }
  }

  if (!optionish) {
    let rest = free();
    if (qty === null && rest.length && (rest.length > 1 || price !== null)) { setQty(rest[0].v, rest[0].sign, rest[0]); used.add(rest[0]); rest = free(); }
    if (qty === null) stop("holds");
    if (price === null && rest.length) { setPrice(rest[rest.length - 1]); rest = free(); }
    if (rest.length) stop("numbers", rest[0].raw);
    if (qty === 0) stop("zero");
    if (qty > 1e9) stop("big");
    const sign = said || 1;
    return { t: name, f: "shares", n: sign * qty, e: price, legs: [{ q: 1, y: "S", k: null, x: null }] };
  }
  if (stock.length) stop("unread", stock[0].raw);

  let strikes = osi ? [{ k: osi.k, type: osi.type.toUpperCase() }] : strikeLists.length ? strikeLists[0].parts.slice() : [];
  if (strikeLists.length > 1) stop("two");
  if (!strikes.length) {
    const typed = free().filter((t) => is(next(t), "type")).map((t) => ({ tok: t, k: t.v, type: next(t).value }));
    if (typed.length && (kind === null || typed.length === NEED[kind])) { strikes = typed.map(({ k, type }) => ({ k, type })); typed.forEach((s) => used.add(s.tok)); }
  }
  const anchor = toks.find((t) => is(t, "type", "kind")) || null;
  const need = kind ? NEED[kind] : 1;
  if (!strikes.length && need > 1) {
    let run = [], best = [];
    for (const t of toks) { run = t.t === "num" && !used.has(t) ? [...run, t] : []; if (run.length > best.length) best = run; }
    const hit = is(next(best[best.length - 1] || toks[0]), "type", "kind") ? best.slice(-need) : best.slice(0, need);
    if (hit.length === need) { strikes = hit.map((t) => ({ k: t.v, type: null })); hit.forEach((t) => used.add(t)); }
  }
  if (!strikes.length && need === 1) {
    const dateTok = when.length ? when[0].tok : null;
    const ahead = free().filter((t) => idx.get(t) > nameAt && (!anchor || idx.get(t) < idx.get(anchor)));
    const wide = ahead.filter((t) => !(when.length === 0 && t.whole && t.v <= 31 && ahead.length > 1 && t === ahead[0]));
    const close = anchor && prev(anchor) && prev(anchor).t === "num" && !used.has(prev(anchor)) ? prev(anchor) : null;
    const pick = close || (dateTok && dateTok.or && !wide.length ? null : wide[0]) || null;
    if (pick) { strikes = [{ k: pick.v, type: null }]; used.add(pick); }
    else if (dateTok && dateTok.or) { strikes = [{ k: dateTok.or.k, type: null }]; when[0].spec = dateTok.or.spec; }
    else {
      const after = anchor ? free().find((t) => idx.get(t) > idx.get(anchor)) : null;
      if (after && (types.length || kind)) { strikes = [{ k: after.v, type: null }]; used.add(after); }
    }
  }
  const loose = [...new Set(types.map((t) => t.value))], tagged = [...new Set(strikes.map((s) => s.type).filter(Boolean))];
  if (!strikes.length) stop("strike");
  if (kind === null) {
    if (strikes.length > 2) stop("shape");
    if (strikes.length === 2) kind = tagged.length === 2 ? "strangle" : tagged.length || loose.length ? "vertical" : stop("right");
    else kind = "single";
  }
  if (strikes.length !== NEED[kind]) stop(NEED[kind] === 1 ? "strike" : "strikes", kind);
  let type = tagged.length === 1 ? tagged[0] : loose.length === 1 ? loose[0] : null;
  if (TAGS[kind] && tagged.length) {
    const up = strikes.slice().sort((a, b) => a.k - b.k);
    if (up.some((s, i) => s.type && s.type !== TAGS[kind][i])) stop("right");
  } else if (tagged.length > 1 || loose.length > 1) stop("right");
  if (kind === "cash put" || kind === "protective put") type = type === "C" ? stop("right") : "P";
  if (kind === "covered call") type = type === "P" ? stop("right") : "C";
  if (!UNTYPED.has(kind) && type === null) { if (kind === "butterfly" || kind === "condor") type = "C"; else stop("right"); }
  if (UNTYPED.has(kind) && !TAGS[kind] && loose.length) stop("unread", types[0].raw);

  if (!when.length && !osi) {
    const ord = nums.find((t) => is(next(t), "ord") && next(t).glued);
    const bare = ord || free().find((t) => t.whole && t.v >= 1 && t.v <= 31 && idx.get(t) > nameAt && !t.sign && !t.money && free().length > (price === null ? 1 : 0));
    if (!bare) stop("expiry");
    used.add(bare); when.push({ tok: bare, spec: { d: bare.v } });
  }
  if (osi && when.length) stop("two");
  if (pairKind ? when.length !== 2 : when.length > 1) stop(pairKind ? "pair" : "expiries", kind);
  let rest = free();
  const leads = (t) => !osi && idx.get(t) === nameAt + 1;
  if (qty === null && rest.length && rest[0].whole && !rest[0].money && (rest.length > 1 || price !== null || leads(rest[0]))) { setQty(rest[0].v, rest[0].sign, rest[0]); used.add(rest[0]); rest = free(); }
  if (price === null && rest.length) { setPrice(rest[0]); rest = free(); }
  if (rest.length) stop("numbers", rest[0].raw);
  if (qty === null) qty = 1;
  if (qty === 0) stop("zero");
  if (!Number.isInteger(qty)) stop("whole");
  if (qty > 1e6 || strikes.some((s) => s.k > 1e5) || (price !== null && price > 1e6)) stop("big");
  if (strikes.some((s) => !(s.k > 0))) stop("strike");
  const ratio = toks.find((t) => t.t === "ratio") || { a: 1, b: 2 };
  if (kind === "ratio" && !(ratio.a > 0 && ratio.b > 0 && ratio.a !== ratio.b)) stop("unread", ratio.raw);
  const bias = toks.find((t) => t.role === "bias");
  if (bias && kind !== "vertical") stop("unread", bias.raw);
  const sign = signOf(kind, said, cash, bias ? bias.value : 0, type);
  const spec = osi ? [{ y: 2000 + Number(osi.ymd.slice(0, 2)), m: Number(osi.ymd.slice(2, 4)), d: Number(osi.ymd.slice(4)) }] : when.map((w) => w.spec);
  return { t: name, f: kind === "cash put" ? "single" : kind, n: sign * qty, e: entryOf(kind, sign, price, cash), legs: unitLegs(kind, strikes, type, spec, ratio) };
}

function attempt(tokens, at, nameTok, osi) {
  try { return { ok: true, pos: assemble(tokens, at, nameTok, osi) }; } catch (e) { if (e instanceof Refused) return e.answer; throw e; }
}

const BOOKISH = new Set(["type", "cash", "flag", "bias", "lots", "stock"]);
const wordName = (t) => (t.t === "word" ? t.name : t.t === "date" && t.bare ? t.bare.toUpperCase() : t.t === "times" && t.bare ? "X" : null);

function fallbackName(tokens, at, known) {
  for (const t of tokens) {
    const name = wordName(t);
    if (!name || t.role === "act" || t.role === "ord" || !isTickerShape(name)) continue;
    if (known ? !known.has(name) : (t.role === "small" && t.raw !== name) || (BOOKISH.has(t.role) && name.length > 2)) continue;
    const swap = { ...t, t: "word", role: null, name };
    const all = tokens.flatMap((x) => (x !== t ? [x] : t.t === "times" ? [{ ...t, t: "num", whole: true, raw: String(t.v) }, swap] : [swap]));
    const r = attempt(all, at, swap, null);
    if (r.ok) return r;
  }
  return refuse("name");
}

export function parseLine(input, { asOf = "2026-01-01", known = null } = {}) {
  const text = cleanText(input);
  if (!text) return refuse("empty");
  if (text.length > LINE_MAX) return refuse("long");
  const at = { yy: Number(asOf.slice(2, 4)), day: asOf };
  const { tokens, bad } = lex(text, at);
  if (bad !== null) return refuse("unread", bad);
  if (tokens.some((t) => t.t === "adjusted")) return refuse("adjusted");
  const broken = tokens.find((t) => t.t === "broken");
  if (broken) return refuse("unread", broken.raw);
  const osi = tokens.filter((t) => t.t === "osi"), words = tokens.filter((t) => t.t === "word" && t.role === null);
  if (osi.length > 1) return refuse("two");
  const own = (n) => known && !known.has(n) && known.has(n.replace(/([A-Z])$/, ".$1")) ? n.replace(/([A-Z])$/, ".$1") : n;
  if (osi.length) {
    const o = { ...osi[0], root: own(osi[0].root.toUpperCase()) }, other = words.find((w) => own(w.name) !== o.root);
    if (other) return refuse("unread", other.raw);
    if (known && !known.has(o.root)) return refuse("cover", o.root);
    return attempt(tokens.filter((t) => !words.includes(t)).map((t) => (t === osi[0] ? o : t)), at, null, o);
  }
  if (!words.length) return fallbackName(tokens, at, known);
  const pick = (known && words.find((w) => known.has(own(w.name)))) || words[0], other = words.find((w) => w !== pick);
  if (other) return refuse("unread", other.raw);
  if (!isTickerShape(pick.name)) return refuse("unread", pick.raw);
  const named = { ...pick, name: own(pick.name) };
  if (known && !known.has(named.name)) return refuse("cover", named.name);
  return attempt(tokens.map((t) => (t === pick ? named : t)), at, named, null);
}
