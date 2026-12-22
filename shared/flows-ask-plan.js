import { MEASURES, VOL_MEASURES } from "./flows-ask-kit.js";

export const PLAN = Object.freeze({ calls: 4, views: 4, market: "SPY" });

export const PAIRED = Object.freeze({ vrp: "ivp", iv30: "ivp", ivp: "iv30", rv20: "vrp", dIv1d: "dIv1w", dIv1w: "dIv1d", ts: "im5", im5: "sig", im30: "im5", chg: "rvol", rvol: "chg", si: "rvol", ins3m: "si", rsi: "chg", mcap: "chg", tilt: "dDelta", dDelta: "tilt", gexAdv: "gexAdv", sig: "im5", erq: "im5" });
const LEVELS = Object.freeze(["iv30", "ivp", "vrp", "rv20", "ts"]);
const METALS = /\b(?:gold|silver|copper|miners)\b/;
const flip = (order) => (order === "low" ? "high" : "low");

const key = (c) => JSON.stringify([c.name, c.ticker || "", c.tickers || "", c.column || "", c.order || "", c.sector || "", c.right || "", c.name === "board" ? c.side : ""].map((x, i) => (i === 5 && c.name === "sectors" ? "" : x)));

export function unionCalls(...lists) {
  const out = [], seen = new Set();
  for (const c of lists.flat()) if (c && !seen.has(key(c)) && out.length < PLAN.calls) { seen.add(key(c)); out.push(c); }
  return out;
}

const aboutOf = (p) => (p.has.drug && !p.has.macro ? { about: "drug" } : p.has.macro && !p.has.drug ? { about: "macro" } : {});
const asked = (p) => ({ ...(p.price ? { price: p.price.price, dir: p.price.dir } : {}), ...(p.move ? { move: p.move.move, dir: p.move.dir } : {}), ...(p.when ? { when: { from: p.when.from, to: p.when.to, aim: p.when.aim } } : {}) });

const boardsOf = (q) => { const up = /\b(?:bullish|longs?)\b/i.test(q), down = /\b(?:bearish|shorts?)\b/i.test(q); return up === down ? ["up", "down"] : [up ? "up" : "down"]; };
const across = (p) => p.alias.length > 0 && p.alias.length === p.named.length && p.has.wide && (p.has.moves || p.measure !== null);

export function questionPlan(p, { waterfall = false } = {}) {
  const has = p.has, one = across(p) ? null : p.one, when = p.when ? { when: asked(p).when } : {}, m = p.measure, wide = has.wide || p.sector !== null, name = (t, o = {}) => ({ name: "name", ticker: t, ...o });
  const plan = (sure, ...calls) => ({ sure, calls: unionCalls(calls.filter(Boolean)) });
  const flagged = (t = "") => ({ name: "flagged", ticker: t, right: p.right, ...(t || !p.sector ? {} : { sector: p.sector }) });
  if (p.lost.length && !p.named.length && !p.one && !wide) return { sure: true, stop: true, calls: [] };
  if (across(p) && m === null) {
    const day = (order) => ({ name: "rank", column: "chg", order, sector: p.sector });
    return plan(true, METALS.test(p.alias.join(" ")) ? { name: "relations", ticker: p.named[0] } : null, ...(p.sector ? [day("high"), day("low")] : [{ name: "moves", k: p.k, side: p.side }]));
  }
  const broad = !p.named.length && !has.each, tide = { name: "tide" }, sectors = { name: "sectors", sector: p.sector }, moves = { name: "moves", k: 2, side: "both" };
  if (!p.named.length && has.tide && !(m && m.column !== "tilt")) return plan(true, tide, sectors, flagged());
  if (!p.named.length && has.sectors && !p.sector && !(m && m.column !== "tilt")) return plan(true, sectors, tide);
  if (broad && has.market && (!m || m.column === "tilt") && !(has.gamma || has.events || has.reports || has.ledger || has.moves || has.smile)) return plan(true, tide, sectors, flagged(), moves);
  if (waterfall && has.informed && !(m && m.column === "ins3m" && wide)) return plan(false, { name: "waterfall", ticker: one || "" }, flagged(one || ""));
  if (p.named.length >= 2 || (has.compare && p.tickers.length >= 2)) {
    const pair = p.tickers.slice(0, 4), each = (f) => (pair.length === 2 ? pair.map(f) : []);
    return plan(true, { name: "compare", tickers: pair }, ...(has.gamma ? each((t) => ({ name: "gamma", ticker: t })) : has.smile ? each((t) => ({ name: "smile", ticker: t, ...when })) : has.vol ? each((t) => ({ name: "vol", ticker: t })) : has.unusual ? each(flagged) : has.partners ? [{ name: "relations", ticker: pair[0] }] : each((t) => name(t))));
  }
  if (one && (p.price || p.move || has.odds)) {
    const o = asked(p);
    return plan(Boolean(p.price || p.move) || has.odds, { name: "odds", ticker: one, ...o }, name(one, o.price ? { price: o.price } : {}), { name: "smile", ticker: one, ...when });
  }
  if (has.board && !one && !(m && m.column !== "tilt")) return plan(true, ...boardsOf(p.text).map((side) => ({ name: "board", side })), boardsOf(p.text).length === 1 ? { name: "rank", column: "tilt", order: boardsOf(p.text)[0] === "up" ? "high" : "low", sector: p.sector } : null);
  if (m && (!p.named.length || one === null) && (wide || !one) && !(m.column === "gexAdv" && !has.top)) {
    const base = { name: "rank", column: m.column, order: m.order, sector: p.sector };
    if ((!wide || (broad && has.market)) && !has.top && !p.sector && LEVELS.includes(m.column) && !/\bwhere\b/i.test(p.text)) return plan(true, { name: "vol", ticker: PLAN.market }, base);
    return plan(true, base, { ...base, column: PAIRED[m.column] || "chg", order: PAIRED[m.column] === m.column ? flip(m.order) : m.column === "rvol" || m.column === "mcap" ? "high" : m.order }, m.column === "dIv1d" ? flagged() : null);
  }
  if (has.gamma) { const t = one || PLAN.market; return plan(true, { name: "gamma", ticker: t }, name(t)); }
  if (one && has.smile) return plan(true, { name: "smile", ticker: one, ...when }, { name: "vol", ticker: one });
  if (one && has.partners) return plan(true, { name: "relations", ticker: one }, name(one));
  if (one && m && !VOL_MEASURES.includes(m.column) && MEASURES[m.column]) return plan(true, { name: "rank", column: m.column, order: "high", sector: null, ticker: one }, name(one));
  if (one && has.vol) return plan(true, { name: "vol", ticker: one }, { name: "smile", ticker: one, ...when }, name(one));
  const about = aboutOf(p);
  if (one && has.events) return plan(false, { name: "events", ticker: one, days: 5 }, name(one));
  if (one && has.reports) return plan(true, name(one), { name: "vol", ticker: one });
  if (one && has.unusual) return plan(p.named.length > 0, flagged(one), name(one), { name: "vol", ticker: one });
  if (one && (p.named.length || (has.this && has.name))) return plan(p.words <= 8, name(one), p.alias.length && has.moves ? { name: "relations", ticker: one } : { name: "vol", ticker: one }, flagged(one));
  if (has.ledger) return plan(true, { name: "ledger" }, flagged());
  if (has.reports) return plan(true, { name: "reports", days: 5 }, { name: "events", ticker: "", days: 5 });
  if (has.moves) return p.sector ? plan(true, { name: "rank", column: "chg", order: p.side === "down" ? "low" : "high", sector: p.sector }, { name: "rank", column: "chg", order: p.side === "down" ? "high" : "low", sector: p.sector }) : plan(true, { name: "moves", k: p.k, side: p.side }, { name: "rank", column: "rvol", order: "high", sector: null });
  if (has.events) return plan(true, { name: "events", ticker: "", days: 5, ...about }, about.about === "drug" ? null : { name: "reports", days: 5 });
  if (has.unusual) return plan(true, flagged(), p.sector ? { name: "rank", column: "tilt", order: p.right === "puts" ? "low" : "high", sector: p.sector } : { name: "moves", k: 2, side: "both" }, { name: "rank", column: "dIv1d", order: "high", sector: p.sector }, p.sector ? null : { name: "neuron" });
  if (one && has.day) return plan(true, name(one), flagged(one), { name: "vol", ticker: one });
  if (has.market || has.day) return plan(true, tide, sectors, flagged(), moves);
  if (p.sector) return plan(true, sectors, { name: "rank", column: "chg", order: "high", sector: p.sector }, { name: "rank", column: "chg", order: "low", sector: p.sector });
  return { sure: false, calls: [] };
}

export function fillCalls(calls, p, known = null) {
  const listed = (t) => typeof t === "string" && t !== "" && (!known || known.size === 0 || known.has(t)), one = p.one, args = asked(p), out = [];
  for (const c of calls) {
    if (c.name === "compare") {
      const tickers = [...new Set((p.named.length >= 2 ? p.named : (c.tickers || []).concat(p.tickers)).filter(listed))].slice(0, 4);
      if (tickers.length >= 2) out.push({ name: "compare", tickers });
    } else if (c.name === "name" || c.name === "vol" || c.name === "smile" || c.name === "gamma" || c.name === "odds") {
      const t = listed(c.ticker) ? c.ticker : one || (c.name === "gamma" ? PLAN.market : null);
      if (!t) continue;
      out.push({ name: c.name, ticker: t, ...(c.name === "odds" ? args : c.name === "smile" && args.when ? { when: args.when } : c.name === "name" && args.price && calls.some((x) => x.name === "odds") ? { price: args.price } : {}) });
    } else if (c.name === "board") out.push(...(c.side === "up" || c.side === "down" ? [c.side] : ["up", "down"]).map((side) => ({ name: "board", side })));
    else if (c.name === "events" && !c.ticker) out.push({ ...c, ...aboutOf(p) });
    else if (c.name === "rank") out.push({ ...c, sector: c.sector || p.sector || null });
    else out.push(c);
  }
  return unionCalls(out);
}
