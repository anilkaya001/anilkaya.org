import { EVENT_SAID } from "./flows-ask-read-words.js";
import { whenSaid } from "./flows-ask-read-when.js";

export const MEASURE_SAID = Object.freeze({
  iv30: "implied volatility", ivp: "IV percentile", vrp: "volatility premium", rv20: "realised volatility", dIv1d: "one-day IV change", ts: "term structure", si: "short interest", ins3m: "insider net buying", rvol: "relative volume", rsi: "RSI",
  mcap: "market value", sig: "typical day", tilt: "flow tilt", dDelta: "flow delta", erq: "report moves over implied", chg: "day change", gexAdv: "dealer gamma",
});
const TOPICS = Object.freeze({ vol: "implied volatility", smile: "smile", gamma: "dealer gamma", report: "next report", flow: "flagged flow", partners: "what moves together" });
const LARGE = new Set(["mcap", "chg"]);
const EVERY = "every name";

export const levelText = (v) => { const s = Number(v).toLocaleString("en-US", { maximumFractionDigits: 2, useGrouping: false }); return s; };
export const pctText = (v) => String(Number((Math.abs(v) * 100).toFixed(2))) + "%";

export const orderWord = (q) => (q.column === "gexAdv" ? (q.order === "low" ? "most negative" : "most positive") : q.value ? (q.order === "low" ? "cheapest" : "richest") : q.move || q.column === "mcap" ? (q.order === "low" ? "smallest" : "largest") : q.order === "low" ? "lowest" : q.column === "chg" ? "largest" : "highest");
export const measureWord = (q) => (q.move ? "implied move" : MEASURE_SAID[q.column] || q.column);
export const sessionsText = (h) => "over " + h + (h === 1 ? " session" : " sessions");

export function sideText(q) {
  if (q.range) {
    const r = q.range;
    if (r.unit === "price") return (r.out ? "outside " + levelText(r.lo) + " to " : "between " + levelText(r.lo) + " and ") + levelText(r.hi);
    if (r.lo === -r.hi) return r.out ? "more than " + pctText(r.hi) + " either way" : "within " + pctText(r.hi);
    return (r.lo >= 0 ? "up " : "down ") + pctText(r.lo >= 0 ? r.lo : r.hi) + " to " + pctText(r.lo >= 0 ? r.hi : r.lo);
  }
  if (q.add !== undefined) return (q.add > 0 ? "up $" : "down $") + levelText(Math.abs(q.add)) + " or more";
  if (q.move !== undefined) {
    if (q.move === 0) return q.dir === "below" ? "lower" : "higher";
    const rise = q.move > 0, less = rise !== (q.dir === "above");
    return (rise ? "up " : "down ") + pctText(q.move) + (less ? " or less" : " or more");
  }
  if (q.touch && !(q.stay && q.dir)) return levelText(q.price);
  return q.dir ? q.dir + " " + levelText(q.price) : "above or below " + levelText(q.price) + "?";
}

const nameChip = (n, i) => ({ k: "name", at: i, text: n.index && !n.t ? n.index : n.t, state: n.state, ...(n.index ? { index: n.index } : {}), ...(n.word ? { word: n.word } : {}), ...(n.rivals ? { rivals: n.rivals } : {}), ...(n.typo ? { typo: true } : {}) });
const names = (q) => q.names.map(nameChip);
const chip = (k, text, state = "read", o = {}) => ({ k, text, state, ...o });
const dated = (q, fallback = null, o = {}) => (q.when ? [chip("date", whenSaid(q.when, o))] : fallback ? [chip("date", fallback, "assumed")] : []);
const scope = (q) => chip("scope", q.sector ? "in " + q.sector : EVERY, q.sector ? "read" : "assumed");

export function chipsOf(q) {
  switch (q.kind) {
    case "odds": return [...(q.names.length ? names(q) : [chip("name", "which name?", "open")]), chip("verb", q.verb, q.verbSaid ? "read" : "assumed"), chip("side", sideText(q), q.guess === "level" ? "assumed" : q.price !== undefined && !q.dir && !q.touch ? "open" : "read"), ...dated(q, "its own date")];
    case "contract": return [...(q.names.length ? names(q) : [chip("name", "which name?", "open")]), chip("contract", levelText(q.strike) + (q.right === "C" ? " call" : " put")), ...dated(q, "its own date", { bare: true }), ...(q.end ? [chip("end", q.end === "worthless" ? "worthless?" : "in the money?")] : [])];
    case "move": return [...names(q), chip("topic", "expected move", q.guess === "topic" ? "assumed" : "read"), chip("horizon", q.report ? "through its report" : sessionsText(q.h), q.guess === "h" ? "assumed" : "read")];
    case "vol": return [...names(q), chip("topic", "implied volatility", q.guess === "topic" ? "assumed" : "read"), ...(q.judged ? [chip("judge", "rich or cheap?")] : [])];
    case "smile": return [...names(q), chip("topic", "smile"), ...dated(q, null, { bare: true })];
    case "gamma": return [...names(q), chip("topic", "dealer gamma")];
    case "partners": return [...names(q), chip("topic", "what moves with it")];
    case "figure": return [...names(q), chip("measure", MEASURE_SAID[q.column] || q.column)];
    case "report": return [...names(q), chip("topic", "next report")];
    case "name": return [...names(q), chip("topic", "price and levels"), ...dated(q, null, { bare: true })];
    case "compare": return [...names(q), chip("topic", q.topic ? TOPICS[q.topic] : "side by side"), ...(q.right ? [chip("right", q.right === "C" ? "calls" : "puts")] : []), ...dated(q, null, { bare: true })];
    case "flagged": return [...names(q), chip("topic", "flagged flow"), ...(q.names.length || q.right || q.sector || (q.lost || []).length ? [] : [scope(q)]), ...(q.right ? [chip("right", q.right)] : []), ...(q.sector ? [scope(q)] : []), ...dated(q, null, { bare: true })];
    case "rank": return [chip("order", orderWord(q)), chip("measure", measureWord(q), q.guess === "measure" ? "assumed" : "read"), ...(q.move ? [chip("horizon", sessionsText(q.move), q.guess === "h" ? "assumed" : "read")] : []), scope(q), ...dated(q, null, { bare: true })];
    case "moves": return [chip("side", q.side === "up" ? "rose" : q.side === "down" ? "fell" : "moved"), chip("k", "beyond " + q.k + (q.k === 1 ? " typical day" : " typical days"), q.guess === "k" ? "assumed" : "read"), ...dated(q, null, { bare: true })];
    case "reports": return [chip("topic", "reports"), ...dated(q, "next 5 sessions")];
    case "events": return [...names(q), chip("topic", q.event ? EVENT_SAID[q.event] : q.about === "drug" ? "drug dates" : "economic releases"), ...dated(q, q.event ? "next date" : "next 5 sessions")];
    case "ledger": return [chip("topic", "premium ledger"), ...dated(q, null, { bare: true })];
    case "board": return [chip("board", q.side === "down" ? "Bearish board" : "Bullish board")];
    case "tide": return [chip("topic", "market tide"), ...dated(q, null, { bare: true })];
    case "market": return [chip("topic", "the market"), ...dated(q, null, { bare: true })];
    case "sectors": return [chip("topic", "sectors"), ...(q.sector ? [scope(q)] : []), ...dated(q, null, { bare: true })];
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
  if (/^(?:odds|contract)$/.test(q.kind) && !q.names.length) return { code: "which" };
  return null;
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

const at = (q, lead = " ") => (q.when ? lead + whenSaid(q.when) : "");
const who = (q) => (q.names.length ? q.names.map((n) => (n.index && !n.t ? n.index : n.t)).join(" and ") : "");
const inSector = (q) => (q.sector ? " in " + q.sector : "");

export function sayAsk(q) {
  switch (q.kind) {
    case "odds": {
      const lead = "chance " + who(q), s = q.range || q.move !== undefined || q.add !== undefined ? sideText(q) : q.dir && !(q.touch && !q.stay) ? q.dir + " " + levelText(q.price) : levelText(q.price);
      return (lead + " " + (q.verb === "finishes" ? (q.verbSaid ? "finishes " : "") + s : q.verb + " " + (q.dir && q.stay && q.verb === "stays" ? q.dir + " " : "") + levelText(q.price)) + at(q)).replace(/ {2,}/g, " ");
    }
    case "contract": return (q.end === "worthless" ? "will " : "") + who(q) + " " + levelText(q.strike) + (q.right === "C" ? " call" : " put") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "") + (q.end === "worthless" ? " expire worthless" : q.end ? " in the money" : "");
    case "move": return "expected move for " + who(q) + (q.report ? " earnings" : q.guess ? "" : " " + sessionsText(q.h));
    case "vol": return q.judged ? "is " + who(q) + " implied volatility rich or cheap" : who(q) + " implied volatility";
    case "smile": return who(q) + " smile" + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "gamma": return who(q) + " dealer gamma";
    case "partners": return "what moves with " + who(q);
    case "figure": return who(q) + " " + MEASURE_SAID[q.column];
    case "report": return who(q) + " next report";
    case "name": return who(q) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "compare": return "compare " + who(q) + (q.topic ? " " + { vol: "implied volatility", smile: "smile", gamma: "dealer gamma", report: "next report", flow: "flagged flow", partners: "moves with" }[q.topic] : "") + (q.right ? (q.right === "C" ? " calls" : " puts") : "") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "flagged": return "flagged flow" + (q.right ? " " + q.right : "") + (q.names.length ? " in " + who(q) : inSector(q)) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "rank": return orderWord(q) + " " + measureWord(q) + (q.move && !q.guess ? " " + sessionsText(q.move) : "") + inSector(q) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "moves": return "what " + (q.side === "up" ? "rose" : q.side === "down" ? "fell" : "moved") + (q.guess ? "" : " beyond " + q.k + " typical days") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "reports": return "who reports" + at(q);
    case "events": return (q.names.length ? who(q) + " " : "") + (q.event ? EVENT_SAID[q.event] + " date" : q.about === "drug" ? "drug dates" : "economic releases") + at(q);
    case "ledger": return "premium ledger" + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "board": return q.side === "down" ? "Bearish board" : "Bullish board";
    case "tide": return "market tide" + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "market": return (q.when && q.when.past ? "how was the market" : "the market") + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "sectors": return "sectors" + inSector(q) + (q.when ? " " + whenSaid(q.when, { bare: true }) : "");
    case "define": return "what is " + (q.said || q.key) + (q.names.length ? " on " + q.names[0].t : "");
    case "notes": return "the Neuron's notes";
    default: return "";
  }
}
export function sayOf(asks) { return asks.map(sayAsk).filter(Boolean).join("; "); }
