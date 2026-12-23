import { MARKET_CODES, NAME_CODES, WORK, WORK_COLUMNS, WORK_SECTORS, codeOfCall, codeOfPane, forName, isFund, isHeld, isIndex, linked, loud, nameIn, namesOf, paneOfCode, plainCall, readLayout, readyOf, surePanes, tickerOf, typedPane, typedPanes } from "./flows-work.js";
import { planOfRead } from "./flows-ask-plan.js";
import { unheld } from "./flows-ask-say.js";

const MOVE_SAID = 5, MOVE_MOST = 63, over = (h) => (Number.isInteger(h) && h > 0 && h <= MOVE_MOST && h !== MOVE_SAID ? "." + h : "");

export const LAYOUT = Object.freeze({ panes: 8, text: 400, maxTokens: 220, temperature: 0 });

const SECTOR_CODE = Object.freeze(Object.fromEntries(Object.entries(WORK_SECTORS).map(([k, v]) => [v, k])));
const seal = (t) => String(t).replace(/\./g, "_");
const inside = (sector) => (sector && SECTOR_CODE[sector] ? "." + SECTOR_CODE[sector] : "");
const LOWER = ".LOW", BASE = "SPY";

const of = Object.freeze({
  name: (t) => forName([t + ".PRICE*3", t + ".ODDS*1.8", t + ".VOL", t + ".GEX", t + ".FLOW", t + ".EARN", t + ".PEERS"], t),
  report: (t) => [t + ".EARN*2.6", t + ".ODDS*1.6", t + ".PRICE*1.6", t + ".VOL", t + ".SMILE", t + ".FLOW", t + ".GEX"],
  vol: (t) => [t + ".VOL*2.6", t + ".SMILE*1.6", t + ".PRICE", t + ".MOVE", t + ".ODDS", "RANK.RICH"],
  smile: (t, d) => [t + ".SMILE" + d + "*2.6", t + ".VOL*1.4", t + ".ODDS" + d, t + ".PRICE", t + ".MOVE"],
  gamma: (t) => [t + ".GEX*3", t + ".PRICE*1.8", t + ".FLOW", t + ".SMILE", t + ".MOVE"],
  move: (t, n) => forName([t + ".MOVE" + n + "*2.4", t + ".VOL*1.4", t + ".ODDS", t + ".PRICE", t + ".EARN"], t),
  flow: (t, r) => [t + ".FLOW" + r + "*2.6", t + ".PRICE*1.4", t + ".GEX", t + ".VOL", t + ".ODDS"],
  peers: (t) => [t + ".PEERS*2.2", t + ".PRICE*1.6", t + ".VOL", t + ".FLOW", t + ".MOVE"],
  shield: (t) => [t + ".SMILE*2.4", t + ".ODDS*1.6", t + ".VOL*1.4", t + ".PRICE", t + ".GEX", t + ".MOVE"],
});

const VOLS = new Set(["iv30", "ivp", "vrp", "rv20", "dIv1d", "dIv1w", "ts", "erq"]);
const day = (s) => ["RANK.CHG" + s, "RANK.CHG" + LOWER + s];
const both = (code, order, s) => (order === "low" ? [code + LOWER + s + "*2.4", code + s + "*1.4"] : [code + s + "*2.4", code + LOWER + s + "*1.4"]);

function ranked(q) {
  const s = inside(q.sector), low = q.order === "low", own = "RANK." + String(q.column).toUpperCase();
  if (q.value || q.column === "ivp") {
    const pair = low ? ["RANK.CHEAP" + s + "*2.4", "RANK.RICH" + s + "*1.4"] : ["RANK.RICH" + s + "*2.4", "RANK.CHEAP" + s + "*1.4"];
    return s ? [...pair, "RANK.VRP" + s, "SECT" + s + "*1.4", "EARN" + s] : [...pair, "SPY.VOL*1.8", "SPY.SMILE", "RANK.DIV1D", "RANK.ERQ"];
  }
  if (VOLS.has(q.column)) return [...both(own, q.order, s), ...(q.column === "vrp" ? [] : ["RANK.VRP" + s]), "SPY.VOL*1.4", "SPY.SMILE"];
  if (q.column === "chg") return [...both(own, q.order, s), "MOVES*1.6", "RANK.RVOL" + s, "SECT" + s, "FLAG" + s + "*1.4"];
  if (q.column === "gexAdv") return [...both(own, q.order, s), "SPY.GEX*1.8", "QQQ.GEX*1.4", "RANK.SIG" + s];
  if (q.column === "si") return [own + (low ? LOWER : "") + s + "*2.4", "RANK.RVOL" + s, "RANK.CHG" + s, "RANK.TILT" + s, "FLAG" + s + "*1.4"];
  return [...both(own, q.order, s), ...(q.column === "rvol" ? [] : ["RANK.RVOL" + s]), "RANK.CHG" + s, "MOVES*1.4", "FLAG" + s + "*1.4"];
}

function several(q) {
  const t = q.names.map((n) => n.t).filter(Boolean).slice(0, 4).map(seal), side = "VS." + t.join("."), two = t.length === 2;
  const each = (code, w = "") => t.slice(0, 3).map((x) => x + code + w);
  if (q.topic === "gamma") return [...each(".GEX", "*2.2"), ...each(".PRICE"), side];
  if (q.topic === "vol") return [side + "*2", ...each(".VOL", "*1.6"), ...each(".SMILE")];
  if (q.topic === "report") return [...each(".EARN", "*2"), ...each(".ODDS"), ...each(".VOL")];
  if (q.topic === "smile") return [...each(".SMILE", "*2"), ...each(".VOL"), side];
  if (q.topic === "flow") return [...each(".FLOW" + (q.right === "C" ? ".CALLS" : q.right === "P" ? ".PUTS" : ""), "*2"), ...each(".PRICE"), side];
  if (two && (q.topic === "partners" || q.topic === "beta")) return ["PAIR." + t.join(".") + "*2.6", side + "*1.4", ...each(".PRICE"), ...each(".PEERS")];
  return two ? [side + "*2.6", "PAIR." + t.join("."), ...each(".PRICE", "*1.4"), ...each(".VOL"), ...each(".FLOW")] : [side + "*2.6", ...each(".PRICE", "*1.2"), ...each(".VOL")];
}

const READY_OF = (id) => readyOf(id).codes.split("+").map((c) => c.replace(/^[ABC]:/, ""));
const MARKET = Object.freeze({
  tide: () => ["TIDE*3", "SECT*1.4", "LEDG", "FLAG*1.6", "VS.SPY.QQQ.IWM", "RANK.TILT"],
  ledger: () => ["LEDG*2.4", "FLAG*1.8", "TIDE*1.4", "SECT", "RANK.TILT", "RANK.TILT.LOW"],
  sectors: () => ["SECT*2.6", "TIDE*1.6", "RANK.CHG", "RANK.CHG.LOW", "RANK.TILT", "FLAG*1.4"],
  sector: (s) => ["SECT" + s + "*2.2", "RANK.IVP" + s, "RANK.TILT" + s, "FLAG" + s + "*1.4", "RANK.CHG" + s, "EARN" + s],
  flow: (r, s) => (s ? ["FLAG" + r + s + "*2.6", "SECT" + s + "*1.4", "RANK.TILT" + s, "RANK.CHG" + s, "RANK.DIV1D" + s] : ["FLAG" + r + "*3", "LEDG*1.2", "TIDE*1.4", "RANK.TILT", "RANK.TILT.LOW", "SECT"]),
  moves: (r) => ["MOVES" + r + "*2.8", ...day(""), "RANK.RVOL", "FLAG*1.6", "SECT"],
  reports: (s) => (s ? ["EARN" + s + "*2.6", "RANK.ERQ" + s, "RANK.RICH" + s, "SECT" + s, "FLAG" + s + "*1.4"] : READY_OF("week")),
  macro: (e) => ["ECON" + e + "*2", "CROSS*1.7", "RATES*1.5", "SPY.MOVE.1", "SPY.VOL", "TIDE"],
  drugs: () => ["FDA*2.4", "RANK.RICH.HEALTHCARE", "RANK.CHG.HEALTHCARE", "FLAG.HEALTHCARE*1.6", "SECT.HEALTHCARE"],
  up: () => ["BULL*2.4", "RANK.TILT", "FLAG.CALLS*1.6", "RANK.CHG", "SECT*1.2", "TIDE"],
  down: () => ["BEAR*2.4", "RANK.TILT.LOW", "FLAG.PUTS*1.6", "RANK.CHG.LOW", "SECT*1.2", "TIDE"],
  rates: () => ["RATES*2.6", "CROSS*2", "ECON*1.4", "SPY.PRICE", "TIDE"],
  cross: () => ["CROSS*2.6", "RATES*1.6", "VS.SPY.QQQ.IWM*1.6", "ECON", "SECT"],
  energy: () => ["SECT.ENERGY*2", "CROSS*1.6", "RANK.IVP.ENERGY", "RANK.TILT.ENERGY", "FLAG.ENERGY*1.4", "RANK.CHG.ENERGY"],
  shield: () => ["SPY.SMILE*2.4", "SPY.ODDS*1.6", "SPY.VOL*1.4", "SPY.GEX", "RANK.CHEAP", "RANK.TS"],
  vix: () => ["SPY.VOL*2.6", "SPY.SMILE*1.4", "SPY.MOVE*1.4", "SPY.ODDS", "RANK.RICH", "RANK.CHEAP"],
});

const EVENT_CODE = Object.freeze({ cpi: ".CPI", pce: ".PCE", ppi: ".PPI", payrolls: ".JOBS", fomc: ".FED", gdp: ".GDP" });

const TOPICS = Object.freeze([
  ["metals", /\b(?:precious metals|metals and (?:the )?miners|metals)\b/, ["GLD", "SLV", "CPER", "GDX"], "Metals and miners"],
  ["gold", /\b(?:gold|bullion)\b/, ["GLD", "GDX", "GDXJ", "SLV"], "Gold and its miners"],
  ["silver", /\bsilver\b/, ["SLV", "SIL", "SILJ", "GLD"], "Silver and its miners"],
  ["copper", /\bcopper\b/, ["CPER", "COPX", "GLD", "SLV"], "Copper and its miners"],
  ["chips", /\b(?:semis?|semiconductors?|chips?|chip ?makers?)\b/, ["NVDA", "AMD", "AVGO", "MU"], "Chip makers"],
  ["ai", /\b(?:ai|artificial intelligence)\b/, ["NVDA", "AVGO", "PLTR", "MSFT"], "Artificial intelligence"],
  ["quantum", /\bquantum(?: computing)?\b/, ["IONQ", "RGTI", "QBTS", "QUBT"], "Quantum names"],
  ["nuclear", /\b(?:uranium|nuclear)\b/, ["CCJ", "OKLO", "LEU", "UEC"], "Uranium and reactors"],
  ["space", /\b(?:space|satellites?|rockets?)\b/, ["RKLB", "ASTS", "LUNR"], "Space names"],
  ["crypto", /\b(?:crypto|bitcoin|btc|ether(?:eum)?|coins)\b/, ["COIN", "MSTR", "MARA", "HOOD"], "Crypto names"],
  ["megas", /\b(?:mag(?:nificent)? ?(?:7|seven)|mega ?caps?|big ?tech)\b/, ["NVDA", "AAPL", "MSFT", "AMZN"], "The largest names"],
  ["small", /\b(?:small ?caps?|russell)\b/, ["IWM", "SPY"], "Small caps"],
  ["index", /\b(?:ind(?:ex|exes|ices)|benchmarks?)\b/, ["SPY", "QQQ", "IWM"], "The index funds"],
  ["shield", /\b(?:(?:tail|crash|downside)(?: risk)?|hedg\w*|protect\w*|insurance|black swan)\b/, null, "What protection costs"],
  ["vix", /\bvix\b/, null, "What SPY's options imply"],
  ["energy", /\b(?:oil|crude|energy|refiners?|drillers?)\b/, null, "Oil and energy"],
  ["rates", /\b(?:rates?|yields?|treasur(?:y|ies)|bonds?|curve|2s10s|duration)\b/, null, "Rates and the curve"],
  ["cross", /\b(?:dollar|euro|yen|fx|currenc(?:y|ies)|commodit(?:y|ies)|natural gas|cross[ -]?assets?|across markets|macro)\b/, null, "Across markets"],
  ["week", /\b(?:week ahead|next week|coming week|(?:the|this) week|weekly)\b/, null, "The week ahead"],
  ["open", /\b(?:the open|opening|good morning|morning|start (?:of )?(?:the |my )?day|before the bell|everything|overview|dashboard|home screen|default)\b/, null, "The open"],
  ["dealers", /\bdealers?\b/, null, "Dealers"],
]);

export function topicsOf(text, known = () => true) {
  const said = String(text || "").toLowerCase(), out = [];
  for (const [id, re, names, title] of TOPICS) {
    const m = re.exec(said), held = names ? names.filter(known) : null;
    if (m && !(names && held.length < 2) && !out.some((x) => x.at < m.index + m[0].length && m.index < x.at + x.word.length)) out.push({ id, title, word: m[0], names: held, at: m.index });
  }
  return out;
}
export const topicOf = (text, known) => topicsOf(text, known)[0] || null;

function ofTopic(t, own = null) {
  if (own && t.id === "shield") return of.shield(seal(own));
  if (t.names) {
    const all = (own ? [own, ...t.names.filter((x) => x !== own)] : t.names).slice(0, 4).map(seal), [a, b] = all, side = "VS." + all.join(".");
    return [side + "*2.6", a + ".PRICE*1.6", b + ".PRICE*1.6", a + ".VOL", b + ".VOL", "PAIR." + a + "." + b, a + ".FLOW", b + ".GEX"];
  }
  return Object.hasOwn(MARKET, t.id) ? MARKET[t.id]() : READY_OF(t.id);
}

const THIS = /\b(?:this|the|that|same) (?:name|stock|ticker|company|one)\b/gi, OWN = /\b(?:its|it's|it)\b/i;
export const spokenName = (text, subject) => (subject ? String(text).replace(THIS, subject) : String(text));
const saidIn = (text, q) => q.names.some((n) => n.t && (n.state === "read" || OWN.test(text)));
const T = (q) => (q.names.find((n) => n.t) || {}).t || null;

function codesOf(q, text, read) {
  const t = T(q) ? seal(T(q)) : null, s = inside(q.sector), own = planOfRead({ ...read, asks: [q] }).lead[0], first = own ? codeOfCall(own) : null, right = q.right === "calls" ? ".CALLS" : q.right === "puts" ? ".PUTS" : "";
  const dated = first && /\.(\d{4}-\d{2}(?:-\d{2})?)$/.exec(first), d = dated ? "." + dated[1] : "";
  switch (q.kind) {
    case "odds": return t && first ? [first + "*2.6", t + ".PRICE*1.4", t + ".SMILE" + d, t + ".VOL", t + ".MOVE", t + ".GEX"] : null;
    case "contract": return t && first ? [first + "*2.6", t + ".ODDS." + first.split(".")[2] + d, t + ".SMILE" + d, t + ".PRICE*1.4", t + ".VOL"] : null;
    case "figure": if (t && !saidIn(text, q) && !SHOWN_BY[q.column] && WORK_COLUMNS.includes(q.column)) return ranked({ column: q.column, order: "high", sector: null });
    case "name": { const ahead = t && q.when && q.when.to > read.today ? codeOfCall({ name: "odds", ticker: T(q), when: q.when }) : null, on = ahead && /\.\d{4}-\d{2}(?:-\d{2})?$/.exec(ahead); return !t ? null : on ? [ahead + "*2.6", t + ".SMILE" + on[0] + "*1.6", t + ".PRICE*1.4", t + ".VOL", t + ".MOVE", t + ".GEX"] : of.name(t); }
    case "report": return t ? of.report(t) : null;
    case "move": return !t ? null : q.report ? of.report(t) : of.move(t, over(q.h));
    case "vol": return !t || !saidIn(text, q) ? READY_OF("vol") : of.vol(t);
    case "smile": return t ? of.smile(t, d) : null;
    case "gamma": return !t || !saidIn(text, q) ? READY_OF("dealers") : of.gamma(t);
    case "beta": case "partners": return t ? of.peers(t) : null;
    case "compare": return q.names.filter((n) => n.t).length > 1 ? several(q) : null;
    case "flagged": { const ix = (q.names.find((n) => n.t) || {}).index; return t ? of.flow(t, right).map((c, i) => (i || !ix || !isIndex(ix) ? c : c.replace(t, ix))) : MARKET.flow(right, s); }
    case "rank": return ranked(q);
    case "moves": return MARKET.moves((q.k > 2 ? "." + q.k : "") + (q.side === "up" ? ".UP" : q.side === "down" ? ".DOWN" : ""));
    case "reports": return MARKET.reports(s);
    case "events": return t ? [t + ".FDA*2", ...of.name(t).slice(0, 5)] : q.about === "drug" ? MARKET.drugs() : q.about === "macro" || q.event ? MARKET.macro(EVENT_CODE[q.event] || "") : READY_OF("week");
    case "ledger": return MARKET.ledger();
    case "board": return q.side === "down" ? MARKET.down() : MARKET.up();
    case "tide": return MARKET.tide();
    case "market": return READY_OF("open");
    case "sectors": return s ? MARKET.sector(s) : q.by === "chg" ? ["SECT.PRICE*2.6", ...MARKET.sectors().slice(1)] : MARKET.sectors();
    default: return null;
  }
}

export function panesOfCodes(codes, most = LAYOUT.panes) {
  const { panes } = readLayout(codes.join("+"), { most });
  return linked(panes.map((p) => ({ ...p, link: null })));
}

const BROAD = new Set(["name", "none", "sectors", "events"]);
const LOUD = new Set(["gold", "silver", "copper", "metals", "chips", "crypto", "megas", "small", "shield", "dealers", "vix", "ai", "quantum", "nuclear", "space"]), PAIRED = new Set([...LOUD, "energy", "rates", "cross"]);
const once = (list) => [...new Set(list.filter(Boolean))];
const UNNAMED = new Set(["vol", "move", "smile"]), GUARDED = new Set(["name", "smile", "move", "vol"]);

function woven(lists) {
  const share = lists.length === 1 ? LAYOUT.panes : lists.length === 2 ? 4 : 2, seen = new Set(), out = [], rest = [], put = (code, to) => { const bare = code.replace(/\*[\d.]+$/, ""); if (!seen.has(bare)) { seen.add(bare); to.push(code); } };
  for (const l of lists) l.slice(0, share).forEach((c) => put(c, out));
  for (let i = share; i < LAYOUT.panes; i++) for (const l of lists) if (l[i]) put(l[i], rest);
  const codes = [...out, ...rest].slice(0, LAYOUT.panes), weight = (c) => Number((/\*([\d.]+)$/.exec(c) || [])[1] || 1), most = Math.max(...codes.map(weight));
  return codes.map((c, i) => (i || weight(c) === most ? c : c.replace(/\*[\d.]+$/, "") + "*" + most));
}

export function typedBy(text, read, { subject = null, today = null, known = () => true } = {}) {
  const said = (read ? read.asks : []).flatMap((q) => q.names).filter((n) => n.t && n.state === "read"), named = said.flatMap((n) => [n.t, n.index]).filter(Boolean), o = { subject, today };
  const held = (panes) => panes && panes.map((p) => (p.call.ticker && !known(p.call.ticker) && known(p.call.ticker.replace(/[.-]/g, "")) ? { ...p, call: plainCall({ ...p.call, ticker: p.call.ticker.replace(/[.-]/g, "") }) } : p));
  const own = held(typedPanes(text, o));
  if (own && surePanes(text, own, { known, subject, named })) return own;
  const worded = said.filter((n) => n.word && !n.index).reduce((s, n) => s.replace(new RegExp("(^|[^A-Za-z0-9])" + n.word.replace(/[^a-z0-9 ]/gi, "\\$&") + "(?:['\u2019]s)?(?![A-Za-z0-9])", "i"), "$1" + n.t), String(text)), next = worded === String(text) ? null : held(typedPanes(worded, o));
  return next && next.every((p) => namesOf(p.call).every((t) => named.includes(t) && known(t))) ? next : null;
}

export function strangersIn(text, read, { subject = null, today = null, known = () => true } = {}) {
  if (!read || read.whole || read.asks.some((q) => q.names.some((n) => n.t && n.state === "read"))) return [];
  return once((typedPanes(text, { subject, today }) || []).flatMap((p) => namesOf(p.call).filter((t) => t !== subject && !isHeld(p.call, t, known) && loud(String(text), t))));
}

const NEAR_DAYS = 7, sameEnd = (a, b) => a.to === b.to || String(a.to).slice(0, 7) === String(b.to).slice(0, 7), later = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const NOW_KINDS = new Set(["name", "flagged", "tide", "ledger", "sectors", "moves", "market", "board"]), SHOWN_BY = Object.freeze({ iv30: "vol", ivp: "vol", vrp: "vol", rv20: "vol", chg: "name", sig: "name", erq: "move", gexAdv: "gamma", tilt: "flagged", dDelta: "flagged" });
const CARRIED = Object.freeze({
  name: (c, q, calls) => calls.some((x) => namesOf(x).includes((q.names[c.at] || {}).t)),
  date: (c, q, calls, today) => { const w = q.when; if (!w) return true; if (calls.some((x) => x.when && sameEnd(x.when, w))) return true; if (q.kind === "reports" || q.kind === "events") return w.from >= today && w.to <= later(today, NEAR_DAYS); return w.kind === "today" && !w.dte && (NOW_KINDS.has(q.kind) || (q.kind === "rank" && q.column === "chg")); },
  side: (c, q, calls) => q.kind === "moves" || calls.some((x) => x.price !== undefined && x.price === q.price && Boolean(x.touch) === Boolean(q.touch) && (x.dir || null) === (q.touch ? null : q.dir || null)),
  verb: (c, q) => !q.stay,
  horizon: (c, q, calls) => calls.some((x) => x.name === "move" && (q.report ? x.report === true : x.sessions === (q.h || 5)) && !q.move),
  k: (c, q, calls) => calls.some((x) => x.name === "moves" && x.k === q.k),
  time: () => false,
  right: (c, q, calls) => calls.some((x) => x.right === q.right || x.right === { C: "calls", P: "puts" }[q.right]),
  measure: (c, q, calls) => (q.kind === "rank" ? !q.move && calls.some((x) => x.column === q.column || (x.value && q.value)) : q.kind !== "figure" || calls.some((x) => x.column === q.column || x.name === SHOWN_BY[q.column] || (x.name === "compare" && ["si", "mcap"].includes(q.column)))),
});
const THEMED_CHIPS = new Set(["name", "date", "side", "horizon", "time", "right", "unread", "lost"]);

export function shownRow(row, panes, { topic = null } = {}) {
  if (!row || !Array.isArray(row.clauses)) return row;
  const calls = panes.map((p) => p.call), clauses = row.clauses.map((c, i) => {
    const q = (row.asks || [])[i];
    return { ...c, chips: (c.chips || []).flatMap((x) => { const test = x.state !== "unread" && q && Object.hasOwn(CARRIED, x.k) ? CARRIED[x.k] : null; return !test || test(x, q, calls, row.today) ? [x] : x.state === "assumed" ? [] : [{ ...x, state: "unread" }]; }) };
  });
  if (!topic) return { ...row, clauses };
  const words = topic.themes.map((x) => x.word), own = new Set(topic.themes.flatMap((x) => (x.word + " " + x.title).toLowerCase().match(/[a-z0-9]+/g) || [])), told = (text) => text.split(" ").every((w) => own.has(w.replace(/[^a-z0-9]/g, "")) || idleWords(w));
  const left = clauses.flatMap((c) => c.chips).filter((x) => (THEMED_CHIPS.has(x.k) && x.state !== "assumed") || topic.beside).flatMap((x) => { const text = x.k === "unread" ? words.reduce((t, w) => t.replace(w, " "), String(x.text).toLowerCase()).replace(/\s+/g, " ").trim() : x.text; return text && !(x.k === "unread" && told(text)) ? [{ ...x, text }] : []; });
  return { ...row, clauses: [{ chips: [...topic.themes.map((x) => ({ k: "topic", text: x.title, state: "read" })), ...left.filter((x) => x.state !== "unread"), ...left.filter((x) => x.state === "unread")] }] };
}

export const TOPIC_IDS = Object.freeze(TOPICS.map(([id]) => id));

const textOf = (x) => (typeof x === "string" ? x : x.t || x.text);

function firstOf(read, known) {
  const gone = (q) => q.names.map((n) => n.t).filter((t) => t && !known(t)), fewer = (q) => { const names = q.names.filter((n) => !n.t || known(n.t)); return q.kind === "compare" && names.length > 1 && names.length < q.names.length ? { ...q, names } : q; };
  const lost = once(read.asks.flatMap((q) => gone(q).concat(q.names.some((n) => n.state === "read") ? [] : (q.lost || []).map(textOf)))), missing = once(lost.concat(read.asks.flatMap((q) => (q.lost || []).map(textOf))));
  const asks = read.asks.map(fewer).filter((q) => q.kind !== "none" && !gone(q).length && !(lost.length && (q.lost || []).length));
  return { asks, lost, missing };
}

const MOST_NAMES = 4;
export function overOf(read, text, known = () => true) {
  const held = new Set(read.asks.flatMap((q) => q.names.map((n) => n.t))), full = read.asks.some((q) => q.kind === "compare" && q.names.length >= MOST_NAMES);
  return full ? once((String(text).match(/(?:\$|\b)[A-Z][A-Z0-9]{1,5}\b/g) || []).map(tickerOf).filter((t) => t && !held.has(t) && known(t))) : [];
}

const NEXT_NAME = /^(?:\s*,\s*|\s+)(?:(?:and|AND|or|OR|vs\.?|VS\.?|&)\s+)?\$?([A-Z][A-Z0-9.]{1,5})(?![A-Za-z0-9])/, NO_NAME = new Set([...NAME_CODES, ...MARKET_CODES, "CALL", "CALLS", "PUT", "PUTS", "IV"]);
function strayOf(read, text, known) {
  const q = read.asks.find((a) => a.kind === "compare" && a.names.length >= MOST_NAMES), said = String(text), out = [];
  if (!q) return out;
  let rest = said.slice(Math.max(...q.names.map((n) => (n.t ? said.toUpperCase().lastIndexOf(n.t) + n.t.length : 0))));
  for (let m = NEXT_NAME.exec(rest); m && !NO_NAME.has(m[1]); m = NEXT_NAME.exec(rest)) { const t = tickerOf(m[1]); if (t && !known(t)) out.push(t); rest = rest.slice(m[0].length); }
  return out;
}

export function layoutOfRead(read, text, { known = () => true } = {}) {
  if (!read) return null;
  const { asks, lost, missing: unread } = firstOf(read, known), missing = once(unread.concat(strayOf(read, text, known))), themes = topicsOf(text, known), topic = themes[0] || null, first = asks[0] || null, over = overOf(read, text, known), dated = Boolean(first && first.kind === "events" && (first.event || first.about === "macro"));
  const only = first && first.names.length === 1 ? first.names[0] : null, own = only && only.t && only.state === "read" && !only.alias && !(only.word && topic && (topic.word.includes(only.word) || only.word.includes(topic.word))) ? only.t : null;
  const themed = topic && (!first || (topic.id === "shield" && own && GUARDED.has(first.kind)) || (LOUD.has(topic.id) && ((BROAD.has(first.kind) && !(first.kind === "name" && first.names.length > 1)) || (UNNAMED.has(first.kind) && !saidIn(text, first)))) || (topic.id === "dealers" && first.kind === "gamma" && !saidIn(text, first)));
  if (themed) {
    const next = themes.slice(1).find((x) => PAIRED.has(topic.id) && PAIRED.has(x.id)), both = (next ? [topic, next] : [topic]).sort((x, y) => x.at - y.at), lists = both.map((x) => ofTopic(x, own));
    if (dated) lists.splice(both[0].at > 3 ? 0 : 1, 0, codesOf(first, text, read));
    return { panes: panesOfCodes(woven(lists)), by: "rule", topic: { id: topic.id, title: topic.title, word: topic.word, beside: dated, themes: both.map(({ id, title, word }) => ({ id, title, word })) }, lost: missing, over };
  }
  const lists = asks.map((q) => codesOf(q, text, read)).filter(Boolean);
  if (!lists.length) return lost.length ? { panes: [], by: "reader", topic: null, lost: missing, over } : null;
  const panes = panesOfCodes(woven(lists));
  return panes.length ? { panes, by: "reader", topic: null, lost: missing, over } : null;
}

const joined = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]), verb = (a, one, many) => (a.length > 1 ? many : one);
export function saidOf({ lost = [], over = [], topic = null, panes = [] }) {
  if (topic && topic.id === "vix") return "The VIX is not stored here; SPY's implied volatility is.";
  const gone = lost.slice(0, 3), left = over.slice(0, 3);
  if (gone.length && left.length && panes.length) { const [a, b] = [gone.slice(0, 2), left.slice(0, 2)]; return joined(a) + verb(a, " is", " are") + " not read each night; " + joined(b) + verb(b, " is", " are") + " left out."; }
  if (gone.length) return joined(gone) + verb(gone, " is", " are") + " not read each night.";
  return left.length && panes.length ? "Four names at most stand side by side; " + joined(left) + verb(left, " is", " are") + " left out." : null;
}

const UNSTORED = Object.freeze({ odds: "option curve", smile: "option curve", gamma: "dealer gamma", move: "report history", relations: "partner", vol: "volatility" }), MUTE_MOST = 2;
const either = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " or " + a[a.length - 1]);
export function mutedOf(codes, answers) {
  const calls = codes.map((c) => (paneOfCode(c) || {}).call || {}), mute = answers.map((p, i) => i > 0 && !p.view && !p.read && calls[i].name !== calls[0].name);
  if (!mute.includes(true)) return null;
  const keep = codes.map((_, i) => i).filter((i) => !mute[i]), gone = calls.filter((_, i) => mute[i]), t = gone[0].ticker || null, own = gone.every((c) => c.ticker === t) ? t : null, words = once(gone.map((c) => UNSTORED[c.name]));
  const add = own && own !== BASE && gone.length > MUTE_MOST && !calls.some((c) => c.name === "compare") ? "VS." + seal(own) + "." + BASE + "*2" : null;
  return { keep, add, said: own && words.length ? "No " + either(words) + " of " + own + " is stored." : null };
}

const CODE_LINES = Object.freeze([
  "One name (put the ticker first): PRICE, VOL, SMILE, GEX (dealer gamma by strike), ODDS (where the price finishes), MOVE (expected move), EARN (its report), FLOW (flagged option trades), PEERS (names that move with it), FDA.",
  "The market: TIDE (net option premium today), SECT (sectors), FLAG (flagged option trades), LEDG (premium bought and sold), MOVES (large moves), BULL, BEAR (the boards), EVTS (the week ahead), EARN (who reports), ECON (economic releases), FDA (drug dates), RATES (Treasury yields), CROSS (stocks, yields, currencies, oil, gold, bitcoin).",
  "Rankings: RANK RICH, RANK CHEAP (volatility against its own year), RANK CHG, RANK CHG LOW, RANK SI (short interest), RANK RVOL (relative volume), RANK TILT (flow), RANK INS3M (insiders), RANK RSI.",
  "Several names: VS NVDA AMD, PAIR NVDA AMD. A sector may follow SECT, FLAG, EARN or RANK: " + Object.keys(WORK_SECTORS).join(", ") + ".",
]);

export const LAYOUT_SYSTEM = [
  "You lay out a screen of option-market panes for a trader. You choose panes; you never write figures, titles or advice.",
  "Answer with one JSON object: {\"panes\":[\"NVDA PRICE\",\"SPY GEX\"]}. Use four to eight panes, the one that answers the request first.",
  "Use only these codes.", ...CODE_LINES,
  "If the request is not about markets, answer {\"panes\":[]}.",
].join("\n");

export const layoutPrompt = (text, subject = null) => ({ system: LAYOUT_SYSTEM, user: (subject ? "The name on the screen is " + subject + ".\n" : "") + "Request: " + unheld(text).slice(0, LAYOUT.text) });
export const layoutSchema = () => ({ type: "object", additionalProperties: false, required: ["panes"], properties: { panes: { type: "array", maxItems: LAYOUT.panes, items: { type: "string", maxLength: 48 } } } });

export function parseLayout(reply, { known = () => true, today = null, subject = null } = {}) {
  const raw = String(reply || ""), a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  let body = null;
  try { body = a >= 0 && b > a ? JSON.parse(raw.slice(a, b + 1)) : null; } catch { return null; }
  if (!body || !Array.isArray(body.panes)) return null;
  const seen = new Set(), out = [];
  let dropped = 0;
  for (const x of body.panes) {
    const p = typeof x === "string" && x.length <= 48 ? typedPane(x, { subject, today }) : null, code = p ? codeOfPane({ link: null, call: p.call, w: null }) : null, names = p ? [nameIn(p.call), ...(p.call.tickers || [])].filter(Boolean) : [];
    if (!code || seen.has(code) || out.length >= LAYOUT.panes || !names.every((t) => tickerOf(t) && known(t))) { dropped++; continue; }
    seen.add(code);
    out.push({ link: null, call: p.call, w: out.length === 0 ? 2.6 : null });
  }
  return { panes: linked(out), dropped };
}

const ASKING = new Set("a about all an and bring build can could create draw everything for from get give help how i i'd i'll in into lay layout let let's lets like look looks make me my need of on open out page pane panes please prep prepare pull put ready screen see set setup show some that the this to up us view views want we what whats what's with workspace would you trade trades position positions portfolio holdings stock stocks names".split(" "));
const idleWords = (text) => String(text).toLowerCase().trim().split(/\s+/).every((w) => ASKING.has(w.replace(/[^a-z']/g, "")));
const MEANT = Object.freeze({ "dealer gamma": /^(?:the )?dealers?$/ });
export function heardRow(row) {
  if (!row || !Array.isArray(row.clauses)) return row;
  const read = row.clauses.flatMap((c) => c.chips || []).filter((x) => x.state !== "unread").map((x) => x.text);
  const idle = (text) => { const said = String(text).toLowerCase().trim(); return idleWords(said) || read.some((t) => Object.hasOwn(MEANT, t) && MEANT[t].test(said)); };
  return { ...row, clauses: row.clauses.map((c) => ({ ...c, chips: (c.chips || []).filter((x) => x.state !== "unread" || !idle(x.text)) })) };
}

export const isQuestion = (read) => Boolean(read) && read.asks.length > 0 && read.asks.every((q) => q.kind === "define" || q.kind === "notes");

export const layoutCodes = (panes) => panes.slice(0, WORK.panes).map(codeOfPane).filter(Boolean);
