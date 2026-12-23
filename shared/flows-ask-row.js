import { EVENT_SAID, HORIZONS, SECTOR_NAMES } from "./flows-ask-read-words.js";
import { dayWhen, whenSaid } from "./flows-ask-read-when.js";
import { formatFixed } from "./flows-display-round.js";

export const MEASURE_SAID = Object.freeze({
  iv30: "implied volatility", ivp: "IV percentile", vrp: "volatility premium", rv20: "realised volatility", dIv1d: "one-day IV change", dIv1w: "one-week IV change", ts: "term structure", si: "short interest", ins3m: "insider net buying", rvol: "relative volume", rsi: "RSI",
  mcap: "market value", sig: "typical day", tilt: "flow tilt", dDelta: "flow delta", erq: "report moves over implied", chg: "day change", gexAdv: "dealer gamma",
});
const PAST_SAID = Object.freeze({ last: "on its last report", most: "its largest", usual: "on its past reports" }), PAST_ASKED = Object.freeze({ last: "last earnings move", most: "biggest earnings move", usual: "usual earnings move" });
const TOPICS = Object.freeze({ vol: "implied volatility", smile: "smile", gamma: "dealer gamma", report: "next report", flow: "flagged flow", partners: "correlation", beta: "beta" });
const LARGE = new Set(["mcap", "chg"]);
const EVERY = "every name";

const plain = (text) => (text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text);
export const levelText = (v) => plain(formatFixed(Number(v), { dp: 2 }));
const percents = (v) => plain(formatFixed(Math.abs(v), { dp: 2, shift: 2 }));
export const pctText = (v) => percents(v) + "%";

export const orderWord = (q) => (q.column === "gexAdv" ? (q.order === "low" ? "most negative" : "most positive") : q.value ? (q.order === "low" ? "cheapest" : "richest") : q.move || q.column === "mcap" ? (q.order === "low" ? "smallest" : "largest") : q.order === "low" ? "lowest" : q.column === "chg" ? "largest" : "highest");
export const measureWord = (q) => (q.move ? "implied move" : MEASURE_SAID[q.column] || q.column);
export const sessionsText = (h) => "over " + h + (h === 1 ? " session" : " sessions");

export const WALL_SAID = Object.freeze({ call: "the call wall", put: "the put wall", flip: "the gamma flip", pain: "max pain", peak: "the largest strike", all: "its levels" });
const TOUCHED = Object.freeze(["call", "put", "flip", "pain"]), GREEK_SAID = Object.freeze({ even: "breakeven", iv: "implied volatility" }), greekText = (g) => GREEK_SAID[g] || g;
const priceText = (q) => (q.at ? WALL_SAID[q.at] : levelText(q.price));

export function sideText(q) {
  if (q.central !== undefined) return "middle " + pctText(q.central);
  if (q.range) {
    const r = q.range;
    if (r.unit === "price") return (r.out ? "outside " + levelText(r.lo) + " to " : "between " + levelText(r.lo) + " and ") + levelText(r.hi);
    if (r.lo === -r.hi) return r.out ? "more than " + pctText(r.hi) + " either way" : "within " + pctText(r.hi);
    if (r.lo < 0 && r.hi > 0) return (r.out ? "outside " : "between ") + "\u2212" + pctText(-r.lo) + (r.out ? " to +" : " and +") + pctText(r.hi);
    const rise = r.hi > 0, [near, far] = rise ? [r.lo, r.hi] : [r.hi, r.lo];
    return (rise ? "up " : "down ") + pctText(near) + " to " + pctText(far);
  }
  if (q.add !== undefined) return (q.add > 0 ? "up $" : "down $") + levelText(Math.abs(q.add)) + " or more";
  if (q.move !== undefined) {
    if (q.move === 0) return q.dir === null ? "higher or lower?" : q.dir === "below" ? "lower" : "higher";
    const rise = q.move > 0, less = rise !== (q.dir === "above");
    return (rise ? "up " : "down ") + pctText(q.move) + (less ? " or less" : " or more");
  }
  if (q.touch && !(q.stay && q.dir)) return priceText(q);
  return q.dir ? q.dir + " " + priceText(q) : "above or below " + priceText(q) + "?";
}

const nameChip = (n, i) => ({ k: "name", at: i, text: n.index && !n.t ? n.index : n.t, state: n.state, ...(n.index ? { index: n.index } : {}), ...(n.word ? { word: n.word } : {}), ...(n.rivals ? { rivals: n.rivals } : {}), ...(n.typo ? { typo: true } : {}) });
const TIMES = Object.freeze({ bmo: "before the open", amc: "after the close" });
const BOARD_SAID = (q) => (q.names.length && !q.side ? "on either board" : (q.names.length ? "on the " : "") + (q.side === "down" ? "Bearish board" : "Bullish board"));
const ALL_SECTORS = "all sectors";
const names = (q) => (q.names.length ? q.names.map(nameChip) : [{ k: "name", text: "which name?", state: "open" }]);
const chip = (k, text, state = "read", o = {}) => ({ k, text, state, ...o });
const dated = (q, fallback = null, o = {}) => (q.when ? [chip("date", whenSaid(q.when, o), q.when.guess ? "assumed" : "read")] : fallback ? [chip("date", fallback, "assumed")] : []);
const ONE_DAY = Object.freeze({ day: "on" });
const scope = (q) => chip("scope", q.sector ? "in " + q.sector : EVERY, q.sector && !q.part ? "read" : "assumed", q.sector && q.part ? { note: "for " + q.part } : {});

export function chipsOf(q) {
  switch (q.kind) {
    case "odds": return [...names(q), chip("verb", q.verb, q.verbSaid ? "read" : "assumed"), chip("side", sideText(q), q.guess === "level" ? "assumed" : q.central !== undefined ? "read" : (q.price !== undefined || q.move === 0) && !q.dir && !q.touch ? "open" : "read"), ...dated(q, "its own date")];
    case "contract": return [...names(q), chip("contract", levelText(q.strike) + (q.right === "C" ? " call" : " put")), ...dated(q, "its own date", { bare: true }), ...(q.greek ? [chip("greek", greekText(q.greek))] : []), ...(q.judged ? [chip("judge", "rich or cheap?")] : []), ...(q.end ? [chip("end", q.end === "worthless" ? "worthless?" : "in the money?")] : [])];
    case "move": return [...names(q), chip("topic", q.past ? "report moves" : "expected move", q.guess === "topic" ? "assumed" : "read"), chip("horizon", q.past ? PAST_SAID[q.past] : q.report ? "through its report" : sessionsText(q.h), q.guess === "h" ? "assumed" : "read")];
    case "vol": return [...names(q), chip("topic", q.about ? MEASURE_SAID[q.about] : "implied volatility", q.guess === "topic" ? "assumed" : "read"), ...(q.judged ? [chip("judge", "rich or cheap?")] : [])];
    case "smile": return [...names(q), chip("topic", q.iv ? "implied volatility" : "smile", q.guess === "topic" ? "assumed" : "read"), ...dated(q, null, { bare: true })];
    case "gamma": return [...names(q), chip("topic", "dealer gamma"), ...(q.level ? [chip("wall", WALL_SAID[q.level])] : [])];
    case "beta": return [...names(q), chip("topic", "beta")];
    case "partners": return [...names(q), chip("topic", "what moves with it")];
    case "figure": return [...names(q), chip("measure", MEASURE_SAID[q.column] || q.column)];
    case "report": return [...names(q), chip("topic", "next report"), ...dated(q, null, ONE_DAY)];
    case "name": return [...names(q), chip("topic", "price and levels"), ...dated(q, null, { bare: true })];
    case "compare": return [...names(q), chip("topic", q.about ? MEASURE_SAID[q.about] : q.topic ? TOPICS[q.topic] : q.by ? MEASURE_SAID[q.by] : "side by side"), ...(q.judged ? [chip("judge", "rich or cheap?")] : []), ...(q.right ? [chip("right", q.right === "C" ? "calls" : "puts")] : []), ...dated(q, null, { bare: true })];
    case "flagged": return [...q.names.map(nameChip), chip("topic", "flagged flow"), ...(q.right ? [chip("right", q.right)] : []), ...(q.names.length || (q.lost || []).length ? [] : [scope(q)]), ...dated(q, null, { bare: true })];
    case "rank": return [chip("order", orderWord(q)), chip("measure", measureWord(q), q.guess === "measure" ? "assumed" : "read"), ...(q.move ? [chip("horizon", sessionsText(q.move), q.guess === "h" ? "assumed" : "read")] : []), scope(q), ...dated(q, null, { bare: true })];
    case "moves": return [...(q.count ? [chip("count", "how many")] : []), chip("side", q.side === "up" ? "rose" : q.side === "down" ? "fell" : "moved"), ...(q.count ? [] : [chip("k", "beyond " + q.k + (q.k === 1 ? " typical day" : " typical days"), q.guess === "k" ? "assumed" : "read")]), ...dated(q, null, { bare: true })];
    case "reports": return [chip("topic", "reports"), scope(q), ...(q.time ? [chip("time", TIMES[q.time])] : []), ...dated(q, "next 5 sessions", ONE_DAY)];
    case "events": return [...q.names.map(nameChip), chip("topic", q.event ? EVENT_SAID[q.event] : q.about === "drug" ? "drug dates" : "economic releases"), ...dated(q, q.event ? "next date" : "next 5 sessions", ONE_DAY)];
    case "ledger": return [chip("topic", "premium ledger"), ...dated(q, null, { bare: true })];
    case "board": return [...q.names.map(nameChip), chip("board", BOARD_SAID(q))];
    case "tide": return [chip("topic", "market tide"), ...dated(q, null, { bare: true })];
    case "market": return [chip("topic", "the market"), chip("by", q.when && q.when.past ? "SPY" : "SPY and QQQ", "assumed"), ...dated(q, null, { bare: true })];
    case "sectors": return [chip("topic", q.sector ? "sectors" : ALL_SECTORS), ...(q.by ? [chip("measure", MEASURE_SAID[q.by])] : []), ...(q.sector ? [scope(q)] : []), ...dated(q, null, { bare: true })];
    case "define": return [chip("term", q.said || q.key), chip("topic", "what it is"), ...(q.names.length ? [chip("name", "on " + q.names[0].t, q.names[0].state, { at: 0 })] : [])];
    case "notes": return [chip("topic", "the Neuron's notes")];
    default: return [];
  }
}

const pricedIndex = (q) => (q.kind === "contract" || q.kind === "odds" && (q.price !== undefined || q.add !== undefined || q.range && q.range.unit === "price")) && q.names.find((n) => n.index) || q.names.find((n) => n.index && !n.t) || null;

export function stopOf(q) {
  const ix = pricedIndex(q);
  if (ix) return { code: "index", index: ix.word || ix.index, fund: ix.t || null, i: q.names.indexOf(ix) };
  if (q.lost && q.lost.length && !(q.names.length && q.names.some((n) => n.state === "read"))) return { code: "lost", t: q.lost[0].t };
  if (/^(?:odds|contract|vol|smile|gamma|move)$/.test(q.kind) && !q.names.length) return { code: "which" };
  return null;
}

export function stopSaid(stop) {
  if (!stop) return "";
  if (stop.code === "index") return stop.fund ? stop.index + " levels are not stored here. Ask in " + stop.fund + " dollars." : "The " + stop.index + " is not stored here, and no fund stands in for it.";
  if (stop.code === "lost") return stop.t + " is not a name the site holds.";
  if (stop.code === "which") return "Which name? Put a ticker in the question.";
  return "";
}

export function clauseOf(q) {
  const stop = stopOf(q), chips = chipsOf(q);
  if (stop && stop.code === "index") { const c = chips.filter((x) => x.k === "name")[stop.i]; if (c) { c.text = stop.index; c.state = "unread"; } }
  if (stop && stop.code === "index" && !stop.fund && !/^(?:odds|contract)$/.test(q.kind)) chips.length = 0, chips.push(chip("name", stop.index, "unread", { at: 0 }));
  if (q.kind === "none" && !(q.lost && q.lost.length)) chips.length = 0;
  const lost = (q.lost || []).map((x) => chip("lost", x.t, "unread"));
  return { chips: [...lost, ...chips, ...(q.unread || []).map((u) => chip("unread", u.text, "unread"))], stop };
}

export const lineOf = (row) => row.map((c) => c.chips.map((x) => (x.state === "assumed" ? "(" + x.text + ")" : x.state === "unread" ? "~" + x.text + "~" : x.text)).join(" \u00b7 ")).join(" \u2016 ");

export function rowOf(asks) {
  const row = asks.map(clauseOf), stop = row.map((c) => c.stop).find(Boolean) || null;
  const open = asks.some((q) => q.kind === "none" || (q.unread || []).length > 0 || (q.lost || []).length > 0 && !stop);
  return { asks, row, stop, whole: !open && !stop, unread: row.flatMap((c) => c.chips.filter((x) => x.k === "unread").map((x) => x.text)), line: lineOf(row), say: sayOf(asks) };
}

const at = (q, o = {}) => (q.when ? " " + whenSaid(q.when, o) : "");
const tick = (t) => (t.length === 1 ? "$" + t : t);
const who = (q) => (q.names.length ? q.names.map((n) => (n.index && !n.t ? n.index : tick(n.t))).join(" and ") : "");
const inSector = (q) => (q.sector ? " in " + q.sector : "");

export function sayAsk(q) {
  switch (q.kind) {
    case "odds": {
      if (q.central !== undefined) return "middle " + pctText(q.central) + " for " + who(q) + at(q);
      const lead = "chance " + who(q), s = q.range || q.move !== undefined || q.add !== undefined ? sideText(q).replace("?", "") : q.dir && !(q.touch && !q.stay) ? q.dir + " " + priceText(q) : priceText(q);
      return (lead + " " + (q.verb === "finishes" ? (q.verbSaid ? "finishes " : "") + s : q.verb + " " + (q.dir && q.stay && q.verb === "stays" ? q.dir + " " : "") + priceText(q)) + at(q)).replace(/ {2,}/g, " ");
    }
    case "contract": return (q.end === "worthless" ? "will " : "") + who(q) + " " + levelText(q.strike) + (q.right === "C" ? " call" : " put") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "") + (q.greek ? " " + greekText(q.greek) : "") + (q.judged ? " rich or cheap" : "") + (q.end === "worthless" ? " expire worthless" : q.end ? " in the money" : "");
    case "move": return q.past ? who(q) + " " + PAST_ASKED[q.past] : "expected move for " + who(q) + (q.report ? " earnings" : q.guess === "h" && q.h === 5 ? "" : " " + sessionsText(q.h));
    case "vol": return q.judged && !q.about ? "is " + who(q) + " implied volatility rich or cheap" : who(q) + " " + (q.about ? MEASURE_SAID[q.about] : "implied volatility") + (q.judged ? " rich or cheap" : "");
    case "smile": return who(q) + (q.iv ? " implied volatility" : " smile") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "gamma": return who(q) + (q.level ? " " + WALL_SAID[q.level] : " dealer gamma");
    case "beta": return who(q) + " beta";
    case "partners": return "what moves with " + who(q);
    case "figure": return who(q) + " " + MEASURE_SAID[q.column];
    case "report": return who(q) + " next report" + at(q, ONE_DAY);
    case "name": return (q.when && q.when.kind !== "today" ? "how did " + who(q) + " do" : who(q)) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "compare": return q.topic === "partners" ? "correlation of " + who(q) : q.topic === "beta" ? "beta of " + q.names.map((n) => (n.index && !n.t ? n.index : tick(n.t))).join(" to ") : "compare " + who(q) + (q.about ? " " + MEASURE_SAID[q.about] : q.topic ? " " + { vol: "implied volatility" + (q.judged ? " rich or cheap" : ""), smile: "smile", gamma: "dealer gamma", report: "next report", flow: "flagged flow", partners: "moves with" }[q.topic] : q.by ? " " + MEASURE_SAID[q.by] : "") + (q.right ? (q.right === "C" ? " calls" : " puts") : "") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "flagged": return "flagged flow" + (q.right ? " " + q.right : "") + (q.names.length ? " in " + who(q) : inSector(q)) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "rank": return orderWord(q) + " " + measureWord(q) + (q.move && !q.guess ? " " + sessionsText(q.move) : "") + inSector(q) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "moves": return (q.count ? "how many names " : "what ") + (q.side === "up" ? "rose" : q.side === "down" ? "fell" : "moved") + (q.guess ? "" : " beyond " + q.k + " typical days") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "reports": return "who reports" + inSector(q) + (q.time ? " " + TIMES[q.time] : "") + at(q, ONE_DAY);
    case "events": return (q.names.length ? who(q) + " " : "") + (q.event ? EVENT_SAID[q.event] + " date" : q.about === "drug" ? "drug dates" : "economic releases") + at(q, ONE_DAY);
    case "ledger": return "premium ledger" + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "board": return (q.names.length ? "is " + who(q) + " on the " : "") + (q.names.length && !q.side ? "boards" : q.side === "down" ? "Bearish board" : "Bullish board");
    case "tide": return "market tide" + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "market": return (q.when && q.when.past ? "how was the market" : "the market") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "sectors": return (q.by ? (q.order === "low" ? "worst" : "best") + " performing sectors" : "sectors" + inSector(q)) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "define": return "what is " + (q.said || q.key) + (q.names.length ? " on " + tick(q.names[0].t) : "");
    case "notes": return "the Neuron's notes";
    default: return "";
  }
}
export function sayOf(asks) { return asks.map(sayAsk).filter(Boolean).join("; "); }

const slim = (n) => ({ t: n.t, state: n.state, ...(n.index ? { index: n.index } : {}), ...(n.word ? { word: n.word } : {}), ...(n.rivals ? { rivals: n.rivals } : {}) });
const kept = (q) => { const { unread, lost, names: list, ...rest } = q; return { ...rest, names: list.map(slim), unread: (unread || []).map((u) => ({ text: u.text })), lost: (lost || []).map((x) => ({ t: x.t })) }; };

export const rowOut = (read) => ({ v: 1, today: read.today, asks: read.asks.map(kept), clauses: read.row.map((c) => ({ chips: c.chips.map((x) => ({ ...x })) })), stop: read.stop, whole: read.whole, line: read.line, say: read.say });

const DATED = new Set(["odds", "contract", "smile"]);

export function settle(row, views, more = []) {
  const pool = (Array.isArray(views) ? views : []).filter((v) => v && v.read && typeof v.read === "object"), clauses = row.asks.map((q, i) => {
    const chips = row.clauses[i].chips.map((x) => ({ ...x }));
    if (!DATED.has(q.kind) || !q.names.length) return { ...row.clauses[i], chips };
    const at = pool.findIndex((v) => v.kind === q.kind && v.read.t === q.names[0].t);
    if (at < 0) return { ...row.clauses[i], chips };
    const got = pool.splice(at, 1)[0].read, near = q.at && typeof got.at === "number" ? chips.find((x) => x.k === "side") : null;
    if (near) near.note = "at " + levelText(got.at);
    const exp = typeof got.exp === "string" ? got.exp : null, dates = (Array.isArray(got.dates) ? got.dates : []).filter((d) => d && typeof d.e === "string").map((d) => ({ e: d.e, n: d.n })), text = exp ? (got.today || exp === row.today ? "today" : (q.kind === "odds" ? "by " : "") + dayWhen(exp, row.today).text) : null;
    let c = chips.find((x) => x.k === "date");
    if (!c && text) { c = { k: "date", text, state: "assumed" }; const cut = chips.findIndex((x) => x.k === "unread"); chips.splice(cut < 0 ? chips.length : cut, 0, c); }
    if (!c) return { ...row.clauses[i], chips };
    if (c.state === "assumed" && text) c.text = text;
    else if (exp && q.when && !(q.when.kind === "day" && q.when.from === exp) && q.when.kind !== "today") c.note = "the " + dayWhen(exp, row.today).text + " expiry";
    if (exp) c.exp = exp;
    else if (typeof got.near === "string") c.near = got.near;
    if (dates.length) c.dates = dates;
    return { ...row.clauses[i], chips };
  });
  const extra = more.map((q) => ({ chips: chipsOf(q), by: "model" })).filter((c) => c.chips.length);
  return { ...row, clauses: clauses.concat(extra) };
}

const opt = (text, set, on = false) => ({ text, set, on });
const NAMED = [["price and levels", { kind: "name" }], ["implied volatility", { kind: "vol", judged: false, about: undefined }], ["expected move", { kind: "move", report: false, past: null, h: 10 }], ["smile", { kind: "smile", iv: undefined }], ["dealer gamma", { kind: "gamma" }], ["flagged flow", { kind: "flagged", right: null, sector: null }], ["next report", { kind: "report" }], ["what moves with it", { kind: "partners" }]];
const ahead = (today) => [["tomorrow", { text: "tomorrow" }], ["this week", { text: "this week" }], ["next week", { text: "next week" }], ["next month", { text: "next month" }]].map(([text, w]) => [text, { kind: "said", how: null, ...w }]);

export function optionsOf(q, c, { today = null } = {}) {
  const now = c.text, mark = (list) => list.map((o) => ({ ...o, on: o.text === now }));
  switch (c.k) {
    case "name": return (c.rivals || []).filter((t) => !q.names.some((n) => n.t === t)).map((t) => opt(t, { names: q.names.map((n, i) => (i === c.at ? { t, state: "read" } : n)) }));
    case "verb": return mark(q.price === undefined && !q.at ? [] : [opt("finishes", { verb: "finishes", verbSaid: true, touch: undefined, stay: undefined, dir: q.dir || (q.touch ? "above" : q.dir) }), opt("touches", { verb: "touches", verbSaid: true, touch: true, stay: undefined, dir: undefined }), opt("stays", { verb: "stays", verbSaid: true, touch: true, stay: true, dir: q.dir || "above" })]);
    case "side": {
      if (q.kind === "moves") return mark([opt("moved", { side: "both" }), opt("rose", { side: "up" }), opt("fell", { side: "down" })]);
      const say = (set) => { const x = { ...q, ...set }; return opt(sideText(x), { ...set, guess: null }); }, none = { range: undefined, move: undefined, dir: undefined, price: undefined, add: undefined };
      if (q.central !== undefined) return mark([0.5, 0.68, 0.8, 0.9, 0.95].map((central) => say({ central })));
      if (q.at) return mark(q.touch && !q.stay ? TOUCHED.map((at) => say({ at })) : ["above", "below"].map((dir) => say({ dir, ...(q.stay ? { verb: "stays", verbSaid: true } : {}) })));
      if (q.touch && !q.stay) return [];
      if (q.range && q.range.unit === "price") return mark([say({ range: { ...q.range, out: false } }), say({ range: { ...q.range, out: true } }), say({ ...none, price: q.range.hi, dir: "above" }), say({ ...none, price: q.range.lo, dir: "below" })]);
      if (q.price !== undefined) return mark(["above", "below"].map((dir) => say({ dir, ...(q.stay ? { verb: "stays", verbSaid: true } : {}) })));
      if (q.move === 0) return mark([say({ dir: "above" }), say({ dir: "below" })]);
      if (q.add !== undefined) return mark([say({ add: Math.abs(q.add) }), say({ add: -Math.abs(q.add) })]);
      const p = q.range ? q.range.hi : Math.abs(q.move || 0);
      if (!(p > 0) || q.range && q.range.lo !== -q.range.hi) return [];
      return mark([say({ ...none, move: p, dir: "above" }), ...(p < 1 ? [say({ ...none, move: -p, dir: "below" })] : []), say({ ...none, range: { lo: -p, hi: p, unit: "pct", out: true } }), say({ ...none, range: { lo: -p, hi: p, unit: "pct", out: false } })]);
    }
    case "date": {
      if (c.dates && today) return c.dates.map((d) => { const w = dayWhen(d.e, today, q.kind === "odds" ? "by" : null); return opt(w.text, { when: w }, d.e === c.exp); });
      if (/^(?:report|reports|events)$/.test(q.kind)) return mark(ahead(today).map(([text, when]) => opt(text, { when })));
      return [];
    }
    case "contract": return mark([opt(levelText(q.strike) + " call", { right: "C" }), opt(levelText(q.strike) + " put", { right: "P" })]);
    case "horizon": return mark(q.kind === "move" ? HORIZONS.map((h) => opt(sessionsText(h), { h, report: false, past: null, guess: null })).concat([opt("through its report", { report: true, past: null, guess: null }), ...Object.keys(PAST_SAID).map((past) => opt(PAST_SAID[past], { report: true, past, guess: null }))]) : HORIZONS.map((h) => opt(sessionsText(h), { move: h, guess: null })));
    case "topic": {
      if (q.kind === "events") return mark([["economic releases", null, "macro"], ["drug dates", null, "drug"], ["CPI", "cpi", "macro"], ["Fed meeting", "fomc", "macro"], ["payrolls", "payrolls", "macro"], ["PCE", "pce", "macro"], ["GDP", "gdp", "macro"]].map(([text, event, about]) => opt(text, { event, about, names: [] })));
      if (q.kind === "compare") return mark([["side by side", null], ["implied volatility", "vol"], ["dealer gamma", "gamma"], ["smile", "smile"], ["flagged flow", "flow"], ["correlation", "partners"]].map(([text, topic]) => opt(text, { topic, by: undefined, about: undefined, judged: undefined, right: null, when: null })).concat(["ivp", "vrp"].map((about) => opt(MEASURE_SAID[about], { topic: "vol", by: undefined, about, judged: undefined, right: null, when: null })), ["si", "mcap", "chg", "sig"].map((by) => opt(MEASURE_SAID[by], { topic: null, by, about: undefined, judged: undefined, right: null, when: null }))));
      return q.names.length === 1 && NAMED.some(([, set]) => set.kind === q.kind) ? mark(NAMED.map(([text, set]) => opt(text, { ...set, when: null, guess: null }))) : [];
    }
    case "order": return mark(["high", "low"].map((order) => opt(orderWord({ ...q, order }), { order })));
    case "measure": return q.kind === "rank" && !q.move ? mark(Object.keys(MEASURE_SAID).filter((k) => k !== "sig" && k !== "erq").map((column) => opt(MEASURE_SAID[column], { column, value: false, guess: null }))) : [];
    case "scope": return mark([opt(q.kind === "sectors" ? ALL_SECTORS : EVERY, { sector: null, part: null }), ...SECTOR_NAMES.map((s) => opt("in " + s, { sector: s, part: null }))]);
    case "time": return mark(["bmo", "amc"].map((time) => opt(TIMES[time], { time })));
    case "right": return mark(q.kind === "flagged" ? [opt("calls", { right: "calls" }), opt("puts", { right: "puts" })] : [opt("calls", { right: "C" }), opt("puts", { right: "P" })]);
    case "k": return mark([2, 3, 4].map((k) => opt("beyond " + k + " typical days", { k, guess: null })));
    case "board": return mark((q.names.length ? [null, "up", "down"] : ["up", "down"]).map((side) => opt(BOARD_SAID({ ...q, side }), { side })));
    case "greek": return mark(["delta", "gamma", "vega", "theta", "even", "iv"].map((greek) => opt(greekText(greek), { greek })));
    case "wall": return mark(Object.keys(WALL_SAID).map((level) => opt(WALL_SAID[level], { level })));
    default: return [];
  }
}

export const edited = (asks, i, set) => asks.map((q, k) => (k === i ? { ...q, ...set } : q)).filter((q) => q.kind !== "none");
export const without = (asks, i) => asks.filter((q, k) => k !== i || q.kind !== "none");
export const levelled = (q, v) => (q.kind === "contract" ? { strike: v } : q.range && q.range.lo === -q.range.hi ? { range: { ...q.range, lo: -v / 100, hi: v / 100 } } : q.move ? { move: Math.sign(q.move) * v / 100 } : q.price !== undefined ? { price: v } : null);
export const levelNow = (q) => (q.kind === "contract" ? { v: q.strike, unit: "$" } : q.range && q.range.lo === -q.range.hi ? { v: Number(percents(q.range.hi)), unit: "%" } : q.move ? { v: Number(percents(q.move)), unit: "%" } : q.price !== undefined ? { v: q.price, unit: "$" } : null);
