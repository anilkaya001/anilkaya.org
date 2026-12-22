import { MEASURES } from "./flows-ask-kit.js";
import { expiryWindow } from "./flows-ask-read-when.js";

export const PLAN = Object.freeze({ calls: 4, more: 2, market: "SPY" });
const INDEX_FUNDS = Object.freeze(["SPY", "QQQ"]);

export const PAIRED = Object.freeze({ vrp: "ivp", iv30: "ivp", ivp: "iv30", rv20: "vrp", dIv1d: "dIv1w", dIv1w: "dIv1d", ts: "iv30", sig: "iv30", erq: "iv30", chg: "rvol", rvol: "chg", si: "rvol", ins3m: "si", rsi: "chg", mcap: "chg", tilt: "dDelta", dDelta: "tilt", gexAdv: "gexAdv" });
const flip = (order) => (order === "low" ? "high" : "low");

const key = (c) => JSON.stringify([c.name, c.ticker || "", c.tickers || "", c.column || "", c.order || "", c.name === "sectors" ? "" : c.sector || "", c.right || "", c.name === "board" ? c.side : "", c.strike || "", c.name === "odds" ? [c.central, c.price, c.at, c.move, c.range, c.add, c.dir, c.touch, c.stay] : "", c.key || ""]);

export function unionCalls(lists, most = PLAN.calls) {
  const out = [], seen = new Set();
  for (const c of lists.flat()) if (c && !seen.has(key(c)) && out.length < most) { seen.add(key(c)); out.push(c); }
  return out;
}

const window = (q) => (!q.when ? q : /^(?:odds|contract|smile)$/.test(q.kind) ? { ...q, when: expiryWindow(q.when, q.today) } : /^(?:report|reports|events)$/.test(q.kind) && q.when.how === "by" && q.today ? { ...q, when: { ...q.when, from: q.today } } : q);
const whenOf = (q) => (q.when ? { when: { kind: q.when.kind, from: q.when.from, to: q.when.to, aim: q.when.aim, text: q.when.text, ...(q.when.how ? { how: q.when.how } : {}), ...(q.when.due ? { due: true } : {}) } } : {});
const levelOf = (q) => ({ ...(q.central !== undefined ? { central: q.central } : q.range ? { range: q.range } : q.add !== undefined ? { add: q.add, dir: q.add > 0 ? "above" : "below" } : q.move !== undefined ? { move: q.move, dir: q.dir } : q.at ? { at: q.at, dir: q.dir === undefined ? null : q.dir } : { price: q.price, dir: q.dir === undefined ? null : q.dir }), ...(q.move === 0 && q.when && q.when.kind === "today" ? { base: "close" } : {}), ...(q.touch ? { touch: true } : {}), ...(q.stay ? { stay: true } : {}) });
const tickerOf = (q) => (q.names.length ? q.names[0].t : null);
const flaggedOf = (t = "", right = null, sector = null) => ({ name: "flagged", ticker: t || "", right: right || "both", ...(!t && sector ? { sector } : {}) });

const VOL_LEAD = (q) => ({ ts: "term", rv20: "rv", vrp: "vrp" }[q.about] || (q.judged || q.about || q.guess === "topic" ? null : "iv"));
const PAIR = (q) => q.names.length === 2 && /^(?:partners|beta)$/.test(q.topic || "");
const sideBySide = (q) => ({ name: "compare", tickers: q.names.map((n) => n.t), ...(q.by ? { by: q.by } : q.about || q.judged ? { by: q.about || "ivp", ...(q.about ? {} : { judge: true }) } : q.topic === "partners" && q.names.length > 2 ? { by: "partners" } : q.topic ? {} : { by: "chg", wide: true }) });
const each = (q) => (q.topic === "report" ? q.names.map((n) => ({ name: "reports", ticker: n.t, ...whenOf(q) })) : q.topic === "smile" ? q.names.map((n) => ({ name: "smile", ticker: n.t, ...whenOf(q) })) : q.topic === "gamma" ? q.names.map((n) => ({ name: "gamma", ticker: n.t })) : q.topic === "flow" ? q.names.map((n) => flaggedOf(n.t, q.right === "C" ? "calls" : q.right === "P" ? "puts" : null)) : null);

const LEAD = {
  odds: (q) => [{ name: "odds", ticker: tickerOf(q), ...levelOf(q), ...whenOf(q) }],
  contract: (q) => [{ name: "contract", ticker: tickerOf(q), right: q.right, strike: q.strike, ...(q.greek ? { greek: q.greek } : {}), ...(q.judged ? { judge: true } : {}), ...(q.end ? { end: q.end } : {}), ...whenOf(q) }],
  move: (q) => [{ name: "move", ticker: tickerOf(q), ...(q.report ? { report: true, ...(q.past ? { past: q.past } : {}) } : { sessions: q.h }) }],
  vol: (q) => [{ name: "vol", ticker: tickerOf(q), ...(VOL_LEAD(q) ? { lead: VOL_LEAD(q) } : {}) }],
  smile: (q) => [{ name: "smile", ticker: tickerOf(q), ...(q.iv ? { level: true } : {}), ...whenOf(q) }],
  gamma: (q) => [{ name: "gamma", ticker: tickerOf(q), ...(q.level ? { level: q.level } : {}) }],
  beta: (q) => [{ name: "relations", ticker: tickerOf(q), beta: true }],
  partners: (q) => [{ name: "relations", ticker: tickerOf(q) }],
  figure: (q) => [{ name: "rank", column: q.column, order: "high", sector: null, ticker: tickerOf(q) }],
  report: (q) => [{ name: "reports", ticker: tickerOf(q), ...whenOf(q) }],
  name: (q) => [{ name: "name", ticker: tickerOf(q), ...(q.when && q.when.kind !== "today" ? whenOf(q) : {}) }],
  compare: (q) => (PAIR(q) ? [{ name: "pair", tickers: q.names.map((n) => n.t), beta: q.topic === "beta" }] : each(q) || [sideBySide(q)]),
  flagged: (q) => [{ ...flaggedOf(tickerOf(q), q.right, q.sector), ...whenOf(q) }],
  rank: (q) => [{ name: "rank", column: q.column, order: q.order, sector: q.sector || null, ...(q.value ? { value: true } : {}), ...(q.move ? { move: q.move } : {}), ...(q.when && q.when.past ? whenOf(q) : {}) }],
  moves: (q) => [{ name: "moves", k: q.k, side: q.side, ...(q.count ? { count: true } : {}), ...whenOf(q) }],
  reports: (q) => [{ name: "reports", days: 5, ...(q.sector ? { sector: q.sector } : {}), ...(q.time ? { time: q.time } : {}), ...whenOf(q) }],
  events: (q) => [{ name: "events", ticker: tickerOf(q) || "", days: 5, ...(q.about ? { about: q.about } : {}), ...(q.event ? { event: q.event } : {}), ...whenOf(q) }],
  ledger: () => [{ name: "ledger" }],
  board: (q) => (q.names.length ? (q.side ? [q.side] : ["up", "down"]).map((side) => ({ name: "board", side, ticker: tickerOf(q) })) : [{ name: "board", side: q.side }]),
  tide: (q) => [{ name: "tide", ...whenOf(q) }],
  market: (q) => (q.when && q.when.past ? [{ name: "name", ticker: PLAN.market, ...whenOf(q) }] : [{ name: "compare", tickers: INDEX_FUNDS.slice(), by: "chg", market: true }, { name: "tide", ...whenOf(q) }]),
  sectors: (q) => [{ name: "sectors", sector: q.sector || null, ...(q.by ? { by: q.by, order: q.order } : {}), ...whenOf(q) }],
  define: (q) => [{ name: "define", key: q.key, ticker: tickerOf(q) || "" }],
  notes: () => [{ name: "neuron" }],
};

const day = (order, sector = null) => ({ name: "rank", column: "chg", order, sector });
const BESIDE = {
  odds: (q) => [{ name: "name", ticker: tickerOf(q), beside: true, ...whenOf(q) }, { name: "smile", ticker: tickerOf(q), ...whenOf(q) }],
  contract: (q) => [{ name: "smile", ticker: tickerOf(q), ...whenOf(q) }, { name: "name", ticker: tickerOf(q), beside: true, ...whenOf(q) }],
  move: (q) => [{ name: "vol", ticker: tickerOf(q) }, { name: "name", ticker: tickerOf(q), beside: true }],
  vol: (q) => [{ name: "smile", ticker: tickerOf(q) }, { name: "name", ticker: tickerOf(q) }],
  smile: (q) => [{ name: "vol", ticker: tickerOf(q) }],
  gamma: (q) => [{ name: "name", ticker: tickerOf(q) }],
  beta: (q) => [{ name: "name", ticker: tickerOf(q) }],
  partners: (q) => [{ name: "name", ticker: tickerOf(q) }],
  figure: (q) => [{ name: "name", ticker: tickerOf(q) }],
  report: (q) => [{ name: "name", ticker: tickerOf(q) }, { name: "vol", ticker: tickerOf(q) }],
  name: (q) => [{ name: "vol", ticker: tickerOf(q) }, flaggedOf(tickerOf(q))],
  compare: (q) => (PAIR(q) ? [sideBySide(q), { name: "relations", ticker: tickerOf(q), beside: q.names[1].t }] : each(q) ? [sideBySide(q)] : q.names.length > 2 ? [] : q.names.map((n) => (q.topic === "vol" ? { name: "vol", ticker: n.t } : q.topic === "gamma" ? { name: "gamma", ticker: n.t } : q.topic === "flow" ? flaggedOf(n.t, q.right === "C" ? "calls" : q.right === "P" ? "puts" : null) : { name: "name", ticker: n.t }))),
  flagged: (q) => (tickerOf(q) ? [{ name: "name", ticker: tickerOf(q) }, { name: "vol", ticker: tickerOf(q) }] : q.sector ? [{ name: "rank", column: "tilt", order: q.right === "puts" ? "low" : "high", sector: q.sector }] : [{ name: "moves", k: 2, side: "both" }, { name: "rank", column: "dIv1d", order: "high", sector: null }, { name: "neuron" }]),
  rank: (q) => { const other = PAIRED[q.column]; return Object.hasOwn(MEASURES, other || "") ? [{ name: "rank", column: other, order: other === q.column ? flip(q.order) : q.column === "rvol" || q.column === "mcap" || other === "rvol" ? "high" : q.order, sector: q.sector || null }] : []; },
  moves: () => [{ name: "rank", column: "rvol", order: "high", sector: null }],
  reports: () => [{ name: "events", ticker: "", days: 5 }],
  events: (q) => (q.about === "drug" || q.event || q.names.length ? [] : [{ name: "reports", days: 5 }]),
  ledger: () => [flaggedOf()],
  board: (q) => q.names.length ? [{ name: "name", ticker: tickerOf(q) }] : [{ name: "rank", column: "tilt", order: q.side === "up" ? "high" : "low", sector: null }],
  tide: () => [{ name: "sectors", sector: null }, flaggedOf()],
  market: (q) => (q.when && q.when.past ? [{ name: "vol", ticker: PLAN.market }, { name: "tide" }] : [{ name: "sectors", sector: null }]),
  sectors: (q) => (q.sector ? [day("high", q.sector), day("low", q.sector)] : [{ name: "tide" }]),
  define: () => [],
  notes: () => [flaggedOf()],
};

const EACH = Object.freeze({ odds: 2, rank: 1, board: 1 });

export function planOfRead(read, names = null) {
  if (!read || read.stop) return { lead: [], beside: [], calls: [] };
  const asks = read.asks.filter((q) => Object.hasOwn(LEAD, q.kind)).map((q) => window({ ...q, today: read.today })), allowed = (list) => list.filter((c) => c && (!names || names.includes(c.name)));
  const lead = unionCalls(allowed(asks.flatMap((q) => LEAD[q.kind](q)))), one = asks.length === 1, beside = allowed(asks.flatMap((q) => { const list = BESIDE[q.kind](q); return one ? list : list.slice(0, EACH[q.kind] && asks.length > 2 ? 0 : 1); }));
  return { lead, beside, calls: unionCalls([lead, beside]) };
}

const TICKED = new Set(["name", "vol", "smile", "gamma", "relations", "move"]);

export function fitted(calls, read, { subject = null, taken = [] } = {}) {
  const said = [...new Set(read.asks.flatMap((q) => q.names).map((n) => n.t).filter(Boolean))], own = said.length ? said : subject ? [subject] : [], when = (read.asks.find((q) => q.when) || {}).when || null, sector = (read.asks.find((q) => q.sector) || {}).sector || null, out = [];
  for (const c of Array.isArray(calls) ? calls : []) {
    if (!c || c.name === "odds" || c.name === "contract" || c.name === "define") continue;
    const t = own.includes(c.ticker) ? c.ticker : own.length === 1 ? own[0] : "";
    if (c.name === "compare") { if (said.length >= 2) out.push({ name: "compare", tickers: said.slice(0, 4) }); continue; }
    if (c.name === "pair") { if (said.length >= 2) out.push({ name: "pair", tickers: said.slice(0, 2), beta: c.beta === true }); continue; }
    if (TICKED.has(c.name)) { if (t) out.push({ ...c, ticker: t, ...(c.name === "smile" && when ? whenOf({ when }) : {}) }); continue; }
    if (c.name === "flagged" || c.name === "events" || c.name === "waterfall") { out.push({ ...c, ticker: t && (c.ticker || said.length) ? t : "" }); continue; }
    if (c.name === "rank" || c.name === "sectors" || c.name === "screen") { out.push({ ...c, sector: sector || null }); continue; }
    out.push(c);
  }
  const have = new Set(taken.map(key));
  return unionCalls([out.filter((c) => !have.has(key(c)))], PLAN.more);
}

const ASKED = {
  name: (c) => ({ kind: "name" }), vol: () => ({ kind: "vol" }), smile: () => ({ kind: "smile" }), gamma: () => ({ kind: "gamma" }), relations: () => ({ kind: "partners" }), move: (c) => ({ kind: "move", report: c.report === true, h: c.sessions || 10 }),
  flagged: (c) => ({ kind: "flagged", right: c.right === "both" ? null : c.right, sector: c.sector || null }), rank: (c) => ({ kind: "rank", column: c.column, order: c.order, sector: c.sector || null, value: false }), screen: (c) => ({ kind: "rank", column: c.column, order: c.order, sector: null, value: false }),
  moves: (c) => ({ kind: "moves", k: c.k, side: c.side }), reports: () => ({ kind: "reports" }), events: (c) => ({ kind: "events", about: c.about || "macro", event: null }), ledger: () => ({ kind: "ledger" }), board: (c) => ({ kind: "board", side: c.side === "down" ? "down" : "up" }), tide: () => ({ kind: "tide" }), sectors: (c) => ({ kind: "sectors", sector: c.sector || null }), neuron: () => ({ kind: "notes" }),
  pair: (c) => ({ kind: "compare", topic: c.beta === true ? "beta" : "partners", names: c.tickers.map((t) => ({ t, state: "read" })) }),
  compare: (c) => ({ kind: "compare", topic: null, names: c.tickers.map((t) => ({ t, state: "read" })) }),
};

export const askedBy = (calls) => calls.filter((c) => Object.hasOwn(ASKED, c.name)).map((c) => ({ names: c.ticker ? [{ t: c.ticker, state: "read" }] : [], when: null, unread: [], lost: [], ...ASKED[c.name](c) }));
