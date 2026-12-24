import { FLOOR_FUNDS } from "./flows-floor-funds.js";
import { fixedHalfUp } from "./flows-display-round.js";
import { STAND_IN } from "./flows-ask-alias.js";
import { flipNote, largestMove, priceLive, shortDay, spanNote, typicalNote, typicalOf } from "./flows-ask-kit.js";

export const WORK = Object.freeze({ v: 1, panes: 9, asked: 12, code: 96, text: 512, saved: 8, savedText: 3600, name: 24, least: 0.4, most: 4 });
export const CHANNELS = Object.freeze(["A", "B", "C"]);

export const WORK_COLUMNS = Object.freeze(["chg", "mcap", "iv30", "ivp", "vrp", "rv20", "dIv1d", "dIv1w", "ts", "sig", "tilt", "gexAdv", "dDelta", "si", "ins3m", "rvol", "rsi", "erq"]);
export const WORK_SECTORS = Object.freeze({
  TECHNOLOGY: "Technology", COMMUNICATION: "Communication Services", CYCLICAL: "Consumer Cyclical", DEFENSIVE: "Consumer Defensive", FINANCIAL: "Financial Services", HEALTHCARE: "Healthcare",
  INDUSTRIALS: "Industrials", ENERGY: "Energy", MATERIALS: "Basic Materials", UTILITIES: "Utilities", REALESTATE: "Real Estate",
});
export const WORK_EVENTS = Object.freeze({ CPI: "cpi", PCE: "pce", PPI: "ppi", JOBS: "payrolls", FED: "fomc", GDP: "gdp" });

export const NEAREST = Object.freeze({
  name: Object.freeze({ SURF: "SMILE", MAP: "VOL", HEDGE: "GEX", HMAP: "GEX", RESP: "GEX", LADDR: "GEX", IDEAS: "ODDS", VIEW: "ODDS", DRAW: "ODDS", DESK: "ODDS", WHY: "PRICE", DAYS: "MOVE", SIGNAL: "PRICE", FIN: "PRICE", GRID: "PRICE", PRIV: "PEERS", PRINT: "FLOW", NET: "FLOW", LAB: "FLOW", GREEK: "FLOW", ROUTE: "FLOW", LEDG: "FLOW", FALL: "FLOW", FLAG: "FLOW", MOVES: "MOVE", POS: "PRICE" }),
  market: Object.freeze({ HOME: "TIDE", FALL: "FLAG", FLOOR: "FLAG", NET: "FLAG", HALT: "FLAG", LAB: "FLAG", GREEK: "FLAG", LADDR: "FLAG", ROUTE: "FLAG", LIT: "FLAG", WATCH: "MOVES", FIELD: "MOVES", GROUP: "SECT", SCRN: "RANK.RICH", DESK: "RANK.RICH", VIEW: "RANK.RICH", DRAW: "RANK.RICH", VOL: "RANK.RICH", RISK: "RANK.ERQ", REACT: "EARN", IPO: "EARN", POLI: "ECON", PRED: "ECON", CONG: "RANK.INS3M", POS: "RANK.INS3M", FUND: "RANK.INS3M", INSD: "RANK.INS3M", SHRT: "RANK.SI", MACRO: "CROSS", FX: "CROSS", CMDT: "CROSS", CRYP: "CROSS", FUT: "CROSS", SEAS: "CROSS", ROT: "VS.GLD.SLV.GDX.COPX" }),
});
export const PLACES_ONLY = Object.freeze(["BOOK", "PAGES", "FLOW2", "ABOUT", "STAT", "CAP", "LAT", "COVER"]);

export const SHAPE_OF = Object.freeze({
  name: "series", vol: "series", tide: "series", move: "series", rates: "series", reports: "series", events: "series",
  compare: "map", smile: "map", gamma: "map", odds: "map", contract: "map", flagged: "map", pair: "map", sectors: "map", ledger: "map",
  rank: "list", board: "list", moves: "list", relations: "text", cross: "table",
});

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const DAY = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;
const COLUMN_AT = new Map(WORK_COLUMNS.map((c) => [c.toUpperCase(), c]));
const SECTOR_AT = new Map(Object.entries(WORK_SECTORS).map(([k, v]) => [v, k]));
const EVENT_AT = new Map(Object.entries(WORK_EVENTS).map(([k, v]) => [v, k]));
const MONTHS = Object.freeze(["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]);
const two = (n) => String(n).padStart(2, "0");
const last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export const tickerOf = (v) => { const t = typeof v === "string" ? v.trim().replace(/^\$/, "").toUpperCase().replace(/_/g, ".") : ""; return TICKER.test(t) ? t : null; };

export function thirdFridayOf(y, m) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return y + "-" + two(m) + "-" + two(1 + ((5 - first + 7) % 7) + 14);
}

export function whenOfCode(text) {
  const m = DAY.exec(String(text || ""));
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]);
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12) return null;
  if (m[3] === undefined) return { kind: "month", from: m[0] + "-01", to: m[0] + "-" + two(last(y, mo)), aim: thirdFridayOf(y, mo), text: m[0] };
  const d = Number(m[3]);
  return d < 1 || d > last(y, mo) ? null : { kind: "day", from: m[0], to: m[0], aim: m[0], text: m[0] };
}

export function codeOfWhen(when) {
  if (!when || typeof when !== "object") return null;
  const from = DAY.test(when.from || "") ? when.from : null, to = DAY.test(when.to || "") ? when.to : null;
  if (!to) return null;
  if (from === to) return to;
  if (from && from.slice(0, 7) === to.slice(0, 7) && from.endsWith("-01") && Number(to.slice(8)) >= 28) return to.slice(0, 7);
  return DAY.test(when.aim || "") ? when.aim : to;
}

const priceOf = (t) => { const n = /^\d{1,6}(?:\.\d{1,4})?$/.test(t) ? Number(t) : NaN; return n > 0 && n < 1e6 ? n : null; };
const priceText = (v) => String(Number(fixedHalfUp(Number(v), 4)));
export const tenths = (w) => Number(fixedHalfUp(w, 1));
const PER = "_";
const seal = (t) => t.replace(/\./g, PER);
const plainPrice = (v) => priceText(v).replace(".", PER);
const openPrice = (t) => priceOf(String(t).replace(PER, "."));

const SIDES = Object.freeze({ ABOVE: { dir: "above" }, BELOW: { dir: "below" }, TOUCH: { touch: true } });

function oddsArgs(rest) {
  const out = {};
  for (const x of rest) {
    const p = openPrice(x), w = whenOfCode(x);
    if (w && !out.when) out.when = w;
    else if (p !== null && out.price === undefined) { out.price = p; out.dir = out.dir || null; }
    else if (Object.hasOwn(SIDES, x)) Object.assign(out, SIDES[x]);
    else return null;
  }
  if (out.price === undefined && (out.dir || out.touch)) return null;
  return out;
}

const none = (rest, call) => (rest.length ? null : call);
const NAMED = Object.freeze({
  PRICE: (t, r) => none(r, { name: "name", ticker: t }),
  VOL: (t, r) => none(r, { name: "vol", ticker: t }),
  GEX: (t, r) => none(r, { name: "gamma", ticker: t }),
  PEERS: (t, r) => none(r, { name: "relations", ticker: t }),
  EARN: (t, r) => none(r, { name: "move", ticker: t, report: true }),
  FDA: (t, r) => none(r, { name: "events", ticker: t, days: 5 }),
  SMILE: (t, r) => { const w = r.length === 1 ? whenOfCode(r[0]) : null; return r.length && !w ? null : { name: "smile", ticker: t, ...(w ? { when: w } : {}) }; },
  MOVE: (t, r) => { const n = r.length === 1 && /^\d{1,2}$/.test(r[0]) ? Number(r[0]) : null; return r.length && !(n >= 1 && n <= 63) ? null : { name: "move", ticker: t, sessions: n || 5 }; },
  ODDS: (t, r) => { const a = oddsArgs(r); return a && { name: "odds", ticker: t, ...a }; },
  FLOW: (t, r) => { const right = r.length ? { CALLS: "calls", PUTS: "puts" }[r[0]] : "both"; return r.length > 1 || !right ? null : { name: "flagged", ticker: t, right }; },
  CALL: (t, r) => contract(t, "C", r),
  PUT: (t, r) => contract(t, "P", r),
});

function contract(t, right, r) {
  const strike = openPrice(r[0]), when = r[1] === undefined ? null : whenOfCode(r[1]);
  return strike === null || r.length > 2 || (r[1] !== undefined && !when) ? null : { name: "contract", ticker: t, right, strike, ...(when ? { when } : {}) };
}

function flags(r) {
  const out = { name: "flagged", ticker: "", right: "both" };
  for (const x of r) {
    if (x === "CALLS" || x === "PUTS") out.right = x.toLowerCase();
    else if (Object.hasOwn(WORK_SECTORS, x) && !out.sector) out.sector = WORK_SECTORS[x];
    else return null;
  }
  return out;
}

function rank(r) {
  const out = { name: "rank", column: null, order: "high", sector: null };
  for (const x of r) {
    if (x === "RICH" || x === "CHEAP") Object.assign(out, { column: "ivp", order: x === "RICH" ? "high" : "low", value: true });
    else if (COLUMN_AT.has(x) && !out.column) out.column = COLUMN_AT.get(x);
    else if (x === "HIGH" || x === "LOW") out.order = x.toLowerCase();
    else if (Object.hasOwn(WORK_SECTORS, x) && !out.sector) out.sector = WORK_SECTORS[x];
    else return null;
  }
  return out.column ? out : null;
}

function moves(r) {
  const out = { name: "moves", k: 2, side: "both" };
  for (const x of r) {
    if (/^[234]$/.test(x)) out.k = Number(x);
    else if (x === "UP" || x === "DOWN") out.side = x.toLowerCase();
    else return null;
  }
  return out;
}

const several = (r, least, most) => { const t = r.map(tickerOf); return r.length >= least && r.length <= most && t.every(Boolean) && new Set(t).size === t.length ? t : null; };
const ofSector = (r) => (r.length ? (r.length === 1 && Object.hasOwn(WORK_SECTORS, r[0]) ? WORK_SECTORS[r[0]] : undefined) : null);

const MARKET = Object.freeze({
  TIDE: (r) => none(r, { name: "tide" }),
  LEDG: (r) => none(r, { name: "ledger" }),
  RATES: (r) => none(r, { name: "rates" }),
  CROSS: (r) => none(r, { name: "cross" }),
  BULL: (r) => none(r, { name: "board", side: "up" }),
  BEAR: (r) => none(r, { name: "board", side: "down" }),
  FLAG: flags,
  RANK: rank,
  MOVES: moves,
  EARN: (r) => { const sector = ofSector(r); return sector === undefined ? null : { name: "reports", days: 5, ...(sector ? { sector } : {}) }; },
  SECT: (r) => { const by = r[r.length - 1] === "PRICE", sector = ofSector(by ? r.slice(0, -1) : r); return sector === undefined ? null : { name: "sectors", sector, ...(by ? { by: "chg", order: "high" } : {}) }; },
  EVTS: (r) => none(r, { name: "events", ticker: "", days: 5 }),
  ECON: (r) => { const event = r.length === 1 && Object.hasOwn(WORK_EVENTS, r[0]) ? WORK_EVENTS[r[0]] : null; return r.length && !event ? null : { name: "events", ticker: "", days: 5, about: "macro", ...(event ? { event } : {}) }; },
  FDA: (r) => none(r, { name: "events", ticker: "", days: 5, about: "drug" }),
  VS: (r) => { const t = several(r, 2, 4); return t && { name: "compare", tickers: t }; },
  PAIR: (r) => { const t = several(r, 2, 2); return t && { name: "pair", tickers: t }; },
});

export const NAME_CODES = Object.freeze(Object.keys(NAMED));
export const MARKET_CODES = Object.freeze(Object.keys(MARKET));
const OF_NAMES = new Set(["VS", "PAIR"]);

const parts = (text) => String(text || "").toUpperCase().split(".").filter((x, i, a) => x !== "" || a.length === 1);

export function callOfCode(text, { subject = null } = {}) {
  const p = parts(text);
  if (!p.length || !p[0]) return null;
  if (Object.hasOwn(MARKET, p[0])) { const got = MARKET[p[0]](p.slice(1)); if (got || OF_NAMES.has(p[0]) || !(p.length > 1 && Object.hasOwn(NAMED, p[1]))) return got; }
  for (const n of [1, 2]) {
    const t = p.length > n && Object.hasOwn(NAMED, p[n]) ? tickerOf(p.slice(0, n).join(".")) : null;
    if (t) return NAMED[p[n]](t, p.slice(n + 1));
  }
  const own = tickerOf(subject);
  return own && Object.hasOwn(NAMED, p[0]) ? NAMED[p[0]](own, p.slice(1)) : null;
}

const sectorCode = (s) => (s && SECTOR_AT.has(s) ? [SECTOR_AT.get(s)] : []);
const whenCode = (c) => { const w = codeOfWhen(c.when); return w ? [w] : []; };

const WRITE = Object.freeze({
  name: (c) => [c.ticker, "PRICE"], vol: (c) => [c.ticker, "VOL"], gamma: (c) => [c.ticker, "GEX"], relations: (c) => [c.ticker, "PEERS"],
  smile: (c) => [c.ticker, "SMILE", ...whenCode(c)],
  move: (c) => (c.report ? [c.ticker, "EARN"] : [c.ticker, "MOVE", ...(c.sessions && c.sessions !== 5 ? [String(c.sessions)] : [])]),
  odds: (c) => [c.ticker, "ODDS", ...(c.price > 0 ? [plainPrice(c.price), ...(c.touch ? ["TOUCH"] : c.dir === "above" ? ["ABOVE"] : c.dir === "below" ? ["BELOW"] : [])] : []), ...whenCode(c)],
  contract: (c) => (c.strike > 0 ? [c.ticker, c.right === "P" ? "PUT" : "CALL", plainPrice(c.strike), ...whenCode(c)] : null),
  flagged: (c) => { const right = c.right === "calls" ? ["CALLS"] : c.right === "puts" ? ["PUTS"] : []; return c.ticker ? [c.ticker, "FLOW", ...right] : ["FLAG", ...right, ...sectorCode(c.sector)]; },
  rank: (c) => (c.value ? ["RANK", c.order === "low" ? "CHEAP" : "RICH", ...sectorCode(c.sector)] : WORK_COLUMNS.includes(c.column) ? ["RANK", c.column.toUpperCase(), ...(c.order === "low" ? ["LOW"] : []), ...sectorCode(c.sector)] : null),
  screen: (c) => WRITE.rank(c),
  moves: (c) => ["MOVES", ...(c.k > 2 ? [String(c.k)] : []), ...(c.side === "up" ? ["UP"] : c.side === "down" ? ["DOWN"] : [])],
  board: (c) => [c.side === "down" ? "BEAR" : "BULL"],
  tide: () => ["TIDE"], ledger: () => ["LEDG"], rates: () => ["RATES"], cross: () => ["CROSS"],
  sectors: (c) => ["SECT", ...sectorCode(c.sector), ...(c.by === "chg" ? ["PRICE"] : [])],
  reports: (c) => (c.ticker ? [c.ticker, "EARN"] : ["EARN", ...sectorCode(c.sector)]),
  events: (c) => (c.ticker ? [c.ticker, "FDA"] : c.about === "drug" ? ["FDA"] : c.about === "macro" ? ["ECON", ...(EVENT_AT.has(c.event) ? [EVENT_AT.get(c.event)] : [])] : ["EVTS"]),
  compare: (c) => (Array.isArray(c.tickers) && c.tickers.length > 1 ? ["VS", ...c.tickers.slice(0, 4)] : null),
  pair: (c) => (Array.isArray(c.tickers) && c.tickers.length === 2 ? ["PAIR", ...c.tickers] : null),
});

export function codeOfCall(call) {
  const p = call && Object.hasOwn(WRITE, call.name) ? WRITE[call.name](call) : null;
  if (!p || p.some((x) => typeof x !== "string" || !x)) return null;
  const text = p.map((x) => (TICKER.test(x) && x.includes(".") ? seal(x) : x)).join(".");
  return callOfCode(text) ? text : null;
}

export const nameIn = (call) => (call && (call.ticker || null)) || null;
export const withName = (call, t) => (call && call.ticker && tickerOf(t) ? { ...call, ticker: tickerOf(t), ...(call.price !== undefined ? { price: undefined, dir: undefined, touch: undefined } : {}) } : call);
const landing = (call, day) => { const when = whenOfCode(day); return when && String(day).length === 10 ? { ...call, when } : null; };
const HAS_DATE = new Set(["odds", "smile", "contract"]);

export function followed(call, kind, value) {
  const own = nameIn(call);
  if (!own) return null;
  if (kind === "ticker") {
    const t = tickerOf(value);
    if (!t || t === own) return null;
    return plainCall(call.name === "contract" ? { name: "odds", ticker: t, ...(call.when ? { when: call.when } : {}) } : withName(call, t));
  }
  if (kind === "strike" && value > 0) return call.name === "odds" ? plainCall({ ...call, price: value, dir: undefined, touch: undefined }) : call.name === "contract" ? { ...call, strike: value } : null;
  return kind === "expiry" && HAS_DATE.has(call.name) ? landing(call, value) : null;
}

const real = (v) => typeof v === "number" && Number.isFinite(v);
const rows = (v) => (Array.isArray(v) ? v.filter(Array.isArray) : []);
const step = (spot) => (spot >= 1000 ? 10 : spot >= 200 ? 5 : spot >= 50 ? 1 : 0.5);

export function pressed(view, i) {
  if (!view || !Number.isInteger(i) || i < 0) return null;
  const at = (list, k) => { const r = list[i]; return r && real(r[k]) && r[k] > 0 ? r[k] : null; };
  if (view.kind === "gamma") { const k = at(rows(view.rows).filter((r) => real(r[0])), 0); return k === null ? null : { kind: "strike", value: k }; }
  if (view.kind === "smile") {
    const k = at(rows(view.curve), 0), near = k === null ? null : rows(view.ticks).filter((r) => real(r[0])).reduce((b, r) => (b === null || Math.abs(r[0] - k) < Math.abs(b - k) ? r[0] : b), null);
    return k === null ? null : { kind: "strike", value: near === null ? Math.round(k / step(k)) * step(k) : near };
  }
  if (view.kind === "odds" || view.kind === "contract") {
    const k = at(rows(view.hill).filter((r) => r.length > 2 && r.every(real)), 0), s = step(real(view.spot) ? view.spot : k || 1);
    return k === null ? null : { kind: "strike", value: Math.max(s, Math.round(k / s) * s) };
  }
  if (view.kind === "flagged") {
    const r = rows(view.rows).filter((x) => real(x[5]) && x[4] > 0).sort((a, b) => a[5] - b[5])[i];
    return !r ? null : view.t ? (real(r[2]) ? { kind: "strike", value: r[2] } : null) : { kind: "ticker", value: r[0] };
  }
  return null;
}

export const plainCall = (call) => Object.fromEntries(Object.entries(call).filter(([, v]) => v !== undefined));
export const shapeOf = (call) => SHAPE_OF[call.name] || "map";

const weightOf = (text) => { const n = /^\d(?:\.\d)?$/.test(text) ? Number(text) : NaN; return n >= WORK.least && n <= WORK.most ? n : null; };

export function paneOfCode(text, o = {}) {
  const m = /^(?:([ABC]):)?([A-Z0-9._-]+)(?:\*(\d(?:\.\d)?))?$/.exec(String(text || "").trim().toUpperCase());
  if (!m) return null;
  const call = callOfCode(m[2], o), w = m[3] === undefined ? null : weightOf(m[3]);
  if (!call || (m[3] !== undefined && w === null)) return null;
  return { link: m[1] && nameIn(call) ? m[1] : null, call: plainCall(call), w };
}

export function codeOfPane(pane) {
  const code = pane ? codeOfCall(pane.call) : null;
  if (!code) return null;
  const w = pane.w === null || pane.w === undefined ? null : tenths(pane.w);
  return (pane.link && CHANNELS.includes(pane.link) && nameIn(pane.call) ? pane.link + ":" : "") + code + (w !== null && w >= WORK.least && w <= WORK.most ? "*" + w : "");
}

export function settledLinks(panes) {
  const held = {};
  return panes.map((p) => {
    const t = nameIn(p.call);
    if (!p.link || !t) return p.link ? { ...p, link: null } : p;
    if (!held[p.link]) { held[p.link] = t; return p; }
    return held[p.link] === t ? p : { ...p, link: null };
  });
}

export function readLayout(text, { most = WORK.panes } = {}) {
  let raw = String(text || "").replace(/^#/, "").replace(/^w=/, "");
  try { raw = decodeURIComponent(raw); } catch { return { panes: [], dropped: raw ? 1 : 0 }; }
  const panes = [], seen = new Set(), whole = raw.length <= WORK.text ? raw : raw.slice(0, WORK.text + 1).replace(/[+\s,][^+\s,]*$/, "").slice(0, WORK.text);
  let dropped = raw.slice(whole.length).split(/[+\s,]+/).filter(Boolean).length;
  raw = whole;
  for (const piece of raw.split(/[+\s,]+/).filter(Boolean)) {
    const p = paneOfCode(piece), code = p && codeOfPane({ ...p, w: null });
    if (!code || seen.has(code) || panes.length >= most) { dropped++; continue; }
    seen.add(code);
    panes.push(p);
  }
  return { panes: settledLinks(panes), dropped };
}

export function writeLayout(panes) {
  const out = [];
  let n = 0;
  for (const p of panes.slice(0, WORK.panes)) {
    const code = codeOfPane(p);
    if (!code || n + code.length + 1 > WORK.text) continue;
    out.push(code);
    n += code.length + 1;
  }
  return out.join("+");
}

export const workHref = (panes) => { const text = writeLayout(panes); return "/flows/work/" + (text ? "#w=" + text : ""); };
export const layoutOfCalls = (calls) => {
  const out = [], seen = new Set();
  for (const c of Array.isArray(calls) ? calls : []) {
    const code = codeOfCall(c), call = code && !seen.has(code) ? callOfCode(code) : null;
    if (!call || out.length >= WORK.panes) continue;
    seen.add(code);
    out.push({ link: null, call: plainCall(call), w: null });
  }
  return linked(out);
};

export function linked(panes) {
  const free = CHANNELS.slice(), at = new Map();
  return panes.map((p) => {
    const t = nameIn(p.call);
    if (!t) return p.link ? { ...p, link: null } : p;
    if (!at.has(t)) at.set(t, free.shift() || null);
    return { ...p, link: at.get(t) };
  });
}

const ready = (id, title, question, codes) => Object.freeze({ id, title, question, codes });
export const READY = Object.freeze([
  ready("open", "Open", "Which way is the money leaning, and who leads?", "TIDE*3+SECT+MOVES+FLAG*1.8+VS.SPY.QQQ.IWM+BULL+ECON"),
  ready("name", "One name", "What is priced for this name?", "A:NVDA.PRICE*3+A:NVDA.ODDS*1.8+A:NVDA.VOL+A:NVDA.GEX+A:NVDA.FLOW+A:NVDA.EARN+A:NVDA.PEERS"),
  ready("vol", "Volatility", "Where is volatility dear, and where is it cheap?", "RANK.RICH*2.4+RANK.CHEAP*1.6+A:SPY.VOL*1.8+A:SPY.SMILE+RANK.DIV1D+RANK.ERQ"),
  ready("dealers", "Dealers", "Where do dealers steady the price, and where do they push it?", "A:SPY.GEX*3+B:QQQ.GEX*1.8+A:SPY.PRICE+RANK.GEXADV+RANK.GEXADV.LOW+B:QQQ.PRICE"),
  ready("macro", "Macro day", "What is released, and what is priced for it?", "ECON*2+CROSS*1.7+RATES*1.5+A:SPY.MOVE.1+A:SPY.VOL+TIDE"),
  ready("week", "Week ahead", "Who reports this week, and what do options charge?", "EARN*2.4+EVTS*1.3+RANK.ERQ+A:SPY.MOVE+RANK.TS+FDA"),
]);
export const readyOf = (id) => READY.find((r) => r.id === id) || null;
const FUNDS = new Set([...FLOOR_FUNDS.funds, ...FLOOR_FUNDS.etf, ...Object.values(FLOOR_FUNDS.other).flat()]);
const OF_FUND = Object.freeze({ EARN: "SMILE", PEERS: "MOVE" });
export const isFund = (t) => FUNDS.has(t);
export const forName = (codes, t) => (isFund(t) ? codes.map((c) => c.replace(/\.(EARN|PEERS)(?=\*|$)/, (_, k) => "." + OF_FUND[k])) : codes);
export const readyLayout = (id, { name = null } = {}) => {
  const r = readyOf(id);
  if (!r) return null;
  const t = id === "name" ? tickerOf(name) : null, { panes } = readLayout(t ? forName(r.codes.split("+"), t).join("+") : r.codes);
  return t ? panes.map((p) => (p.link === "A" ? { ...p, call: plainCall(withName(p.call, t)) } : p)) : panes;
};
export const readyFor = (panes) => { const text = writeLayout(panes); return READY.find((r) => writeLayout(readLayout(r.codes).panes) === text) || null; };

const MONTH_DAY = new RegExp("^(?:(" + MONTHS.join("|") + ")(\\d{1,2})?|(\\d{1,2})(" + MONTHS.join("|") + ")|(\\d{1,2})/(\\d{1,2}))$");
export function dateOfWord(word, today, next = null) {
  if (DAY.test(word)) return whenOfCode(word) ? word : null;
  const m = MONTH_DAY.exec(word), base = DAY.exec(today || "");
  if (!m || !base || base[3] === undefined) return null;
  const mo = m[5] ? Number(m[5]) : MONTHS.indexOf(m[1] || m[4]) + 1, d = m[6] ? Number(m[6]) : m[2] ? Number(m[2]) : m[3] ? Number(m[3]) : next, y0 = Number(base[1]);
  const at = (y) => y + "-" + two(mo) + (d ? "-" + two(d) : ""), gone = (x) => (d ? x < today : x < today.slice(0, 7)), y = gone(at(y0)) ? y0 + 1 : y0;
  return whenOfCode(at(y)) ? at(y) : null;
}

const SPLIT = /\s*[+;\n]\s*|\s*,\s*(?=[A-Za-z$][\w.$-]*(?:\s|$|,|\*))/;
const TYPED_WEIGHT = /\s*\*\s*(\d(?:\.\d)?)$/;

export function typedPane(text, { subject = null, today = null } = {}) {
  const raw = String(text || "").trim().toUpperCase().replace(/^\$/, ""), weight = TYPED_WEIGHT.exec(raw), body = weight ? raw.slice(0, weight.index) : raw, head = /^([ABC])\s*:\s*/.exec(body);
  const words = (head ? body.slice(head[0].length) : body).split(/[\s.]+(?![\d]+(?:\s|$))|\s+/).filter(Boolean), out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], n = /^\d{1,2}$/.test(words[i + 1] || "") && MONTHS.includes(w) ? Number(words[i + 1]) : null, day = i > 0 ? dateOfWord(w, today, n) : null;
    if (day) { out.push(day); if (n) i++; continue; }
    if (w === "REAL" && words[i + 1] === "ESTATE") { out.push("REALESTATE"); i++; continue; }
    out.push(/^\d+\.\d+$/.test(w) ? w.replace(".", PER) : w);
  }
  const put = /^(\d{1,6}(?:_\d{1,4})?)([CP])$/, k = out.findIndex((x, i) => i > 0 && put.test(x));
  if (k > 0) { const m = put.exec(out[k]), rest = out.slice(1).filter((_, i) => i !== k - 1); return finish(out[0] + "." + (m[2] === "C" ? "CALL" : "PUT") + "." + m[1] + (rest.length ? "." + rest.join(".") : "")); }
  return finish(out.join("."));
  function finish(code) {
    const swap = nearest(code, subject), call = callOfCode(swap ? swap.code : code, { subject });
    return call ? { link: head ? head[1] : null, call: plainCall(call), w: weight ? weightOf(weight[1]) : null, ...(swap ? { from: swap.from } : {}) } : null;
  }
}

export function nearest(code, subject = null) {
  const p = parts(code);
  if (callOfCode(code, { subject })) return null;
  if (p.length === 1 && Object.hasOwn(NEAREST.market, p[0])) return { from: p[0], code: NEAREST.market[p[0]] };
  if (p.length === 1 && Object.hasOwn(NEAREST.name, p[0]) && tickerOf(subject)) return { from: p[0], code: seal(tickerOf(subject)) + "." + NEAREST.name[p[0]] };
  if (p.length === 2 && Object.hasOwn(NEAREST.name, p[1]) && tickerOf(p[0])) return { from: p[1], code: p[0] + "." + NEAREST.name[p[1]] };
  return null;
}

export function typedPanes(text, o = {}) {
  const said = String(text || "").trim();
  if (!said) return null;
  const got = said.split(SPLIT).filter(Boolean).map((x) => typedPane(x, o));
  return got.length && got.every(Boolean) && got.length <= WORK.panes ? got : null;
}

const FLAGGED_INDEXES = new Set([...Object.keys(STAND_IN), "VIX", "VIXW", "VXN"]);
export const isIndex = (t) => FLAGGED_INDEXES.has(t);
export const standIn = (t) => (Object.hasOwn(STAND_IN, t) ? STAND_IN[t] : null);
export const namesOf = (call) => (call ? [call.ticker, ...(call.tickers || [])].filter(Boolean) : []);
export const loud = (text, t) => { const own = t.replace(/[.-]/g, "[._-]?"), end = "(?![A-Za-z0-9])"; return new RegExp("(?:^|[^A-Za-z0-9$])" + own + end).test(text) || new RegExp("\\$" + own + end, "i").test(text); };
export const isHeld = (call, t, known) => known(t) || (call.name === "flagged" && FLAGGED_INDEXES.has(t));
export const surePanes = (text, panes, { known = () => true, subject = null, named = [] } = {}) => panes.every((p) => namesOf(p.call).every((t) => isHeld(p.call, t, known) && (t === subject || named.includes(t) || loud(String(text), t))));

const NAME_OF = /^[\p{L}\p{N}][\p{L}\p{N} '&.\-]{0,23}$/u;
export const savedName = (v) => { const t = String(v || "").replace(/\s+/g, " ").trim(); return NAME_OF.test(t) ? t : null; };

export function readSaved(text) {
  const out = [];
  for (const piece of String(text || "").split("|")) {
    const at = piece.indexOf("="), name = at > 0 ? savedName(decodeOr(piece.slice(0, at))) : null, { panes } = at > 0 ? readLayout(piece.slice(at + 1)) : { panes: [] };
    if (name && panes.length && !out.some((x) => x.name === name) && out.length < WORK.saved) out.push({ name, codes: writeLayout(panes) });
  }
  return out;
}
const decodeOr = (t) => { try { return decodeURIComponent(t); } catch { return ""; } };
export const writeSaved = (list) => { const text = list.slice(0, WORK.saved).map((x) => encodeURIComponent(x.name) + "=" + x.codes).join("|"); return text.length <= WORK.savedText ? text : null; };
export const keptWith = (list, name, codes) => [{ name, codes }, ...list.filter((x) => x.name !== name)];

const SPOKEN = Object.freeze([" is at ", " was at ", " ended ", " closed at "]);
const tailOf = (t, line) => { const at = typeof line === "string" && SPOKEN.some((w) => line.startsWith(t + w)) ? line.indexOf(";") : -1; return at < 0 ? "" : line.slice(at).replace(/\.$/, ""); };
const each = (list, f) => { let moved = false; const out = list.map((x) => { const y = f(x); if (y !== x) moved = true; return y; }); return moved ? out : list; };
const marked = (v, q) => (v.now === q.px ? v : { ...v, now: q.px });
const ET_BACK = 5 * 3600e3;
export const easternDay = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t - ET_BACK).toISOString().slice(0, 10) : null; };

const TURNS = Object.freeze({
  name(v, of) {
    const q = of(v.t);
    if (!q || (v.live && q.px === v.px && q.chg === v.chg)) return v;
    const z = typicalOf(q.chg, v.sig), by = v.px > 0 ? q.px / v.px : 1;
    return {
      ...v, px: q.px, chg: q.chg, live: true, running: false, at: q.at, session: easternDay(q.at) || v.session, band: v.band ? { ...v.band, lo: v.band.lo * by, hi: v.band.hi * by } : v.band, line: priceLive(v.t, q.px, q.chg, tailOf(v.t, v.line)),
      figures: v.figures.map((f) => (f.k === "px" ? { ...f, value: q.px } : f.k === "chg" ? { ...f, value: q.chg, note: typicalNote(z) } : f.k === "days" ? { ...f, value: z } : f.k === "gex" && !f.note && v.session && v.session !== easternDay(q.at) ? { ...f, note: "at " + shortDay(v.session) } : f)),
    };
  },
  odds(v, of) { const q = of(v.t); return q ? marked(v, q) : v; },
  gamma(v, of) {
    const q = of(v.t), on = q ? marked(v, q) : v;
    return on === v ? v : { ...on, figures: v.figures.map((f) => (f.k === "flip" && v.levels ? { ...f, note: flipNote(v.levels.flip, q.px) } : f)) };
  },
  move(v, of) {
    const q = v.rows.length && !v.report ? of(v.t) : null;
    if (!q || !(v.spot > 0) || (v.live && q.px === v.spot)) return v;
    const by = q.px / v.spot, rows = v.rows.map(([n, m, lo, hi]) => [n, m, lo * by, hi * by]), at = new Map(rows.map((r) => ["move" + r[0], r]));
    return { ...v, spot: q.px, live: true, running: false, at: q.at, rows, figures: v.figures.map((f) => (at.has(f.k) ? { ...f, note: spanNote(at.get(f.k)[2], at.get(f.k)[3]) } : f)) };
  },
  compare(v, of) {
    const q = v.names.map(of);
    if (!q.every((x) => x && x.chg !== null)) return v;
    const rows = each(v.rows, (r) => (r.key !== "chg" || r.v.every((x, i) => x === q[i].chg) ? r : { ...r, v: q.map((x) => x.chg) }));
    const at = q.reduce((a, x) => (x.at > a ? x.at : a), q[0].at), day = easternDay(at) || v.session;
    return rows === v.rows ? v : { ...v, rows, live: true, running: false, at, session: day, base: v.base || (day !== v.session ? v.session : null) };
  },
  cross(v, of) {
    const rows = each(v.rows, (r) => { const q = r.t ? of(r.t) : null; return !q || q.chg === null || (q.px === r.v && q.chg === r.chg) ? r : { ...r, v: q.px, chg: q.chg, d: easternDay(q.at) || r.d }; });
    return rows === v.rows ? v : { ...v, rows, day: rows.reduce((a, r) => (r.d > a ? r.d : a), v.day || ""), live: true, running: false, line: largestMove(rows, true) };
  },
});
export const TURNING = Object.freeze(Object.keys(TURNS));
export const turned = (view, of) => (view && Object.hasOwn(TURNS, view.kind) ? TURNS[view.kind](view, of) : view);
