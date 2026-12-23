import { compactDp, formatFixed, formatScaled } from "./flows-display-round.js";
import { addEntry, emptyTotals, leanRead, windowEntry } from "./flows-sides.js";
import { laterCandidate } from "./flows-horizon.js";
import { clock } from "./flows-time.js";
import { ivGapText, ivPctText, stretchText } from "./flows-fall-note.js";
import { FALL_RULE, fdaWindowOk } from "./flows-fall.js";
import { validDebrief } from "./flows-fall-debrief.js";
import { addSessions } from "./flows-calendar.js";
import { cleanLabel } from "./flows-dossier.js";
import { MEASURES, columnOf, overlayLive, pct, put, shortDay, signOf } from "./flows-ask-kit.js";
import { nameLook, oddsLook, smileLook, volLook } from "./flows-ask-names.js";
import { gammaLook } from "./flows-ask-gamma.js";
import { compareLook, pairLook } from "./flows-ask-beside.js";
import { contractLook, moveLook } from "./flows-ask-contract.js";
import { MARKET_OWN, defineLook } from "./flows-ask-define.js";
import { SECTOR_FUND, sectorsLook, tideLook } from "./flows-ask-day.js";
import { crossLook, ratesLook } from "./flows-ask-macro.js";
import { boardLook, flaggedView, heldOf, ledgerView, movesView, partnersView, rankLook } from "./flows-ask-market.js";
import { RELEASE_SAID, drugsAhead, eventsView, macroEnd, macroRows, reachOf, reportsView, spanSaid, timedRows } from "./flows-ask-calendar.js";
import { expiring, notKept, ofPrices, otherDay, standing } from "./flows-ask-clock.js";

export const ASK_TOOLS_SWITCH = "FLOWS_ASK_TOOLS";

export const pointsAtPage = (question) => DEICTIC.test(String(question || ""));

export const askToolsMode = (env) => {
  const v = String((env && env[ASK_TOOLS_SWITCH]) ?? "").trim().toLowerCase();
  return v === "model" ? "model" : v === "rule" ? "rule" : "off";
};

export const ASK_TOOL = Object.freeze({
  v: 1,
  max: 3,
  maxTokens: 220,
  temperature: 0,
  flagged: 8,
  moves: 10,
  screen: 8,
  reports: 10,
  partners: 5,
  reads: 3,
  nights: 10,
  clusters: 6,
  macro: 8,
  fda: 6,
});

export const ASK_TOOLS = Object.freeze({
  flagged: "the largest option windows the feed flagged in the session so far, for one ticker or for the whole market, with their premium, side and sweep",
  moves: "the names whose move in the last session was at least k of their own typical daily moves, up, down or both",
  screen: "the names ranked by one measured column of the last session: the move, 30-day implied volatility, its one-day change, or market value",
  reports: "the names whose next earnings report falls within the next few sessions",
  relations: "the names whose daily moves track one ticker's beyond the market",
  neuron: "the Neuron's latest live reads of the session's flagged flow",
  waterfall: "the Waterfall's clusters of option prints that scored strong in the session, for one ticker or for the whole market: premium, prints, strikes, sweeps, when each turned strong and the Neuron's note on it",
  events: "the macro releases and the drug catalysts on the FDA calendar dated in the next few sessions, for the whole market or one ticker",
  ledger: "the session's Premium ledger: the premium in the held flagged windows, the share takers bought with its bounds, net call and net put premium, and the sectors above or below their share",
  name: "one name's price, walls, priced move and next report",
  vol: "one name's implied volatility against its year, realised and the site's model",
  smile: "one name's implied volatility by strike, with its skew",
  gamma: "one name's dealer gamma by strike",
  odds: "the market-implied probability that one name finishes past a price by a date; the site reads both from the question",
  compare: "two to four names side by side; every ticker in the ticker field",
  pair: "two names' daily moves against each other: their correlation, what is left beyond the market, and one's beta to the other",
  rank: "every name ranked by any column, in one sector or in all",
  tide: "the market tide: net call and net put option premium through the session, its high, its low and its last hour",
  sectors: "the eleven sectors by the net option premium of every name in them, with each sector fund's own options and its move on the day",
  board: "the site's Bullish or Bearish board: the names on it, their scores, which are new and which moved in rank; side up is Bullish, down is Bearish",
  contract: "one listed option: its quote against the site's curve, its greeks, its breakeven, the chance it finishes in the money and the chance its strike is touched",
  move: "the size of an ordinary move options imply for one name over 1, 5, 10 or 21 sessions, or for its next report alone",
  define: "what one word or figure of the site means, with the name's own figure beside it",
});

export const OPEN_TOOLS = Object.freeze(Object.keys(ASK_TOOLS).filter((n) => n !== "waterfall"));

const allowedOf = (names) => (Array.isArray(names) ? Object.keys(ASK_TOOLS).filter((n) => names.includes(n)) : OPEN_TOOLS.slice());

export const SCREEN_COLUMNS = Object.freeze({
  chg: "the move in the last session",
  iv30: "30-day implied volatility",
  dIv1d: "the one-day change in 30-day implied volatility",
  mcap: "market value",
});

export const SECTORS = Object.freeze(["Technology", "Communication Services", "Consumer Cyclical", "Consumer Defensive", "Financial Services", "Healthcare", "Industrials", "Energy", "Basic Materials", "Utilities", "Real Estate"]);

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const ARGS = Object.freeze({
  ticker: (v) => (typeof v === "string" && TICKER.test(v.trim().toUpperCase()) ? v.trim().toUpperCase() : ""),
  right: (v) => (v === "calls" || v === "puts" ? v : "both"),
  k: (v) => (v === 2 || v === 3 || v === 4 ? v : 2),
  side: (v) => (v === "up" || v === "down" ? v : "both"),
  column: (v) => (Object.prototype.hasOwnProperty.call(SCREEN_COLUMNS, v) ? v : "chg"),
  order: (v) => (v === "low" ? "low" : "high"),
  days: (v) => (Number.isInteger(v) && v >= 1 && v <= 5 ? v : 5),
  sector: (v) => (SECTORS.includes(v) ? v : null),
});
const NEEDS = Object.freeze({
  flagged: ["ticker", "right"], moves: ["k", "side"], screen: ["column", "order"], reports: ["days"], relations: ["ticker"], neuron: [], waterfall: ["ticker"],
  events: ["ticker", "days"], ledger: [], name: ["ticker"], vol: ["ticker"], smile: ["ticker"], gamma: ["ticker"], odds: ["ticker"], compare: ["ticker"], rank: ["column", "order", "sector"], board: ["side"], tide: [], sectors: ["sector"], move: ["ticker"],
});
const OF_ONE = Object.freeze(["relations", "name", "vol", "smile", "gamma", "odds", "move"]);
const plannable = (names) => allowedOf(names).filter((n) => Object.hasOwn(NEEDS, n));

export const ASK_PAGES = Object.freeze({
  overview: "Home, the day at a glance",
  watch: "the reader's watchlist",
  waterfall: "the Waterfall, the session's option prints scored by the site's rule",
  long: "the Bullish board",
  short: "the Bearish board",
  ticker: "one name's page",
  market: "the Market page",
  moves: "Moves, every name's last move in its own typical days",
  rotation: "Rotation, twelve funds placed by price",
  flowlab: "the Flow Lab",
  ledger: "the Premium ledger, the session's option premium by sector",
  macro: "Macro, rates, currencies and commodities",
  events: "Events, the reports, macro releases and drug catalysts ahead",
  political: "Political, the stock trades members of Congress disclosed",
  positioning: "Positioning, holdings, insider trades and short interest",
  strategy: "Strategy",
  desk: "the Premium desk",
});

export const PAGE_TOOLS = Object.freeze({
  overview: Object.freeze(["neuron", "flagged"]),
  long: Object.freeze(["board"]),
  short: Object.freeze(["board"]),
  waterfall: Object.freeze(["waterfall"]),
  ticker: Object.freeze(["flagged", "relations"]),
  market: Object.freeze(["tide", "sectors", "flagged"]),
  moves: Object.freeze(["moves"]),
  ledger: Object.freeze(["ledger"]),
  events: Object.freeze(["events", "reports"]),
});

const VIEW = /^[a-z0-9-]{1,24}$/;

export const ASK_SELECTIONS = Object.freeze({ waterfall: "cluster" });

const CLUSTER_SEL = /^([A-Z][A-Z0-9.-]{0,9})\|([cp])\|(\d{4})-(\d{2})-(\d{2})$/;

const SEL_POINT = /\b(?:this|that) (?:cluster|print|trade|order|one|name|ticker|stock|option|contract|position|flag|alert|row)s?\b|\bselect(?:ed|ion)\b|\bwhat (?:is|was|are) (?:this|that)\b|\bexplain (?:this|that|it)\b|\bwhy (?:is|was|did|does|has) (?:this|that)\b|\bwhy (?:is|was|did|does|has) it (?:flagged|strong|scored|scoring|rated|marked|unusual)\b|\btell me (?:more )?about (?:this|that|it)\b/i;

export const pointsAtSelection = (question) => SEL_POINT.test(String(question || ""));

export function selectionOf(page, raw) {
  if (ASK_SELECTIONS[page] !== "cluster" || typeof raw !== "string") return null;
  const m = CLUSTER_SEL.exec(raw.trim());
  if (!m) return null;
  const y = Number(m[3]), mo = Number(m[4]), d = Number(m[5]);
  const at = new Date(Date.UTC(y, mo - 1, d));
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== mo - 1 || at.getUTCDate() !== d) return null;
  return { kind: "cluster", id: m[0], ticker: m[1], right: m[2], expiry: m[3] + "-" + m[4] + "-" + m[5] };
}

export const selectionName = (sel) => sel.ticker + " " + (sel.right === "c" ? "calls" : "puts") + " expiring " + sel.expiry;

export function askPage(page, view, sel = null, question = "") {
  const p = typeof page === "string" ? page.trim().toLowerCase() : "";
  if (!Object.prototype.hasOwnProperty.call(ASK_PAGES, p)) return null;
  const v = typeof view === "string" ? view.trim().toLowerCase() : "";
  const pointed = pointsAtSelection(question) ? selectionOf(p, sel) : null;
  return pointed ? { page: p, view: VIEW.test(v) ? v : null, sel: pointed } : { page: p, view: VIEW.test(v) ? v : null };
}

const pageLine = (page, allowed) => {
  if (!page || !Object.prototype.hasOwnProperty.call(ASK_PAGES, page.page)) return "Page: none";
  const tools = (PAGE_TOOLS[page.page] || []).filter((n) => allowed.includes(n));
  return "Page: " + ASK_PAGES[page.page] + (page.view ? " (view " + page.view + ")" : "") + (tools.length ? "; what it shows is read by: " + tools.join(", ") : "")
    + (page.sel ? "; the question points at the page's selection, the cluster of " + selectionName(page.sel) : "");
};

export function planSchema(names) {
  const allowed = plannable(names);
  const item = {
    type: "object",
    additionalProperties: false,
    properties: {
      name: { type: "string", enum: allowed },
      ticker: { type: "string" },
      right: { type: "string", enum: ["calls", "puts", "both"] },
      k: { type: "integer", enum: [2, 3, 4] },
      side: { type: "string", enum: ["up", "down", "both"] },
      column: { type: "string", enum: Object.keys(MEASURES) },
      order: { type: "string", enum: ["high", "low"] },
      days: { type: "integer", enum: [1, 2, 3, 4, 5] },
      sector: { type: "string", enum: ["all", ...SECTORS] },
    },
    required: ["name", "ticker", "right", "k", "side", "column", "order", "days", "sector"],
  };
  return { name: "lookups", schema: { type: "object", additionalProperties: false, properties: { tools: { type: "array", items: item, maxItems: ASK_TOOL.max } }, required: ["tools"] } };
}

export const PLAN_SYSTEM = [
  "You choose which stored readings of an options-flow site to look up before a question about the market is answered.",
  "Choose at most three lookups that bear on the question, and none when the question is about something else.",
  "When a lookup takes a ticker, use the ticker the question names, else the page's ticker, else leave it empty for the whole market.",
  "When the question is about what the page shows, choose the lookups that read it.",
  "When the question points at the page's selection, use the selection's ticker.",
  "Fill every field of a lookup; fields a lookup does not use take any allowed value.",
  "Answer with JSON alone, in the form {\"tools\": [...]}.",
].join("\n");

export function planPrompt(question, subject, names, page = null) {
  const allowed = plannable(names);
  const lines = ["Lookups:"];
  for (const [name, about] of Object.entries(ASK_TOOLS).filter(([n]) => allowed.includes(n))) lines.push("- " + name + ": " + about + (NEEDS[name].length ? " (fields used: " + NEEDS[name].join(", ") + ")" : ""));
  lines.push("Columns for screen: " + Object.entries(SCREEN_COLUMNS).map(([k, v]) => k + " (" + v + ")").join(", ") + ".");
  lines.push("More columns for rank: " + Object.keys(MEASURES).filter((k) => !Object.hasOwn(SCREEN_COLUMNS, k)).map((k) => k + " (" + MEASURES[k].label + ")").join(", ") + ".");
  lines.push("");
  lines.push("Page ticker: " + (typeof subject === "string" && subject ? subject : "none"));
  lines.push(pageLine(page, allowed));
  lines.push("Question: " + String(question || "").slice(0, 400));
  return { system: PLAN_SYSTEM, user: lines.join("\n") };
}

const tickersIn = (text) => [...new Set(String(text || "").split(/[\s,;/&]+/).map((t) => ARGS.ticker(t)).filter(Boolean))].slice(0, 4);

export function normalizeCall(raw, names) {
  if (!raw || typeof raw !== "object" || !Object.prototype.hasOwnProperty.call(ASK_TOOLS, raw.name) || !plannable(names).includes(raw.name)) return null;
  if (raw.name === "compare") {
    const tickers = tickersIn(Array.isArray(raw.tickers) ? raw.tickers.join(",") : raw.ticker);
    return tickers.length >= 2 ? { name: "compare", tickers } : null;
  }
  const call = { name: raw.name === "screen" && !Object.hasOwn(SCREEN_COLUMNS, raw.column) && Object.hasOwn(MEASURES, raw.column) ? "rank" : raw.name };
  for (const key of NEEDS[call.name]) call[key] = key === "column" && call.name === "rank" ? (Object.hasOwn(MEASURES, raw.column) ? raw.column : "chg") : ARGS[key](raw[key]);
  if (OF_ONE.includes(call.name) && !call.ticker) return null;
  if (call.name === "events" && !call.ticker && ABOUT.includes(raw.about)) call.about = raw.about;
  return call;
}

const ABOUT = Object.freeze(["macro", "drug"]);
const callKey = (c) => JSON.stringify(c);

export function planOf(calls, names) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(calls) ? calls : []) {
    const c = normalizeCall(raw, names);
    if (!c || seen.has(callKey(c))) continue;
    seen.add(callKey(c));
    out.push(c);
    if (out.length >= ASK_TOOL.max) break;
  }
  return out;
}

export function parsePlan(text, names) {
  if (typeof text !== "string") return null;
  const body = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let doc = null;
  try { doc = JSON.parse(body); } catch { doc = null; }
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.tools)) return null;
  return planOf(doc.tools, names);
}

const DEICTIC = /\b(this page|this view|this tab|this chart|this screen|on here|here|what am i looking at|what (?:does|do) (?:this|these|it) show|explain (?:this|these|it)|what is this|what are these)\b/i;

export function pagePlan(question, subject, names, page = null) {
  const own = page && PAGE_TOOLS[page.page] ? PAGE_TOOLS[page.page] : [], ticker = ARGS.ticker(subject), calls = own.map((name) => ({ name, ticker, right: "both", k: 2, side: page.page === "long" ? "up" : page.page === "short" ? "down" : "both", days: 5 }));
  if (!calls.length) return [];
  if (page.sel) return planOf(calls.concat([{ name: "flagged", ticker, right: "both" }]), names);
  return DEICTIC.test(String(question || "")) ? planOf(calls, names) : [];
}

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const money = (v) => formatScaled(v, compactDp, "$");
const pctOf = (num, den) => (finite(num) && finite(den) && den > 0 ? formatFixed((100 * num) / den, { dp: 0, suffix: "%" }) : null);
const signedPct = (f, dp = 2) => (finite(f) ? formatFixed(100 * f, { dp, plus: true, suffix: "%" }) : null);
const rightOf = (cp) => (cp === "C" ? "call" : cp === "P" ? "put" : null);
const strike = (k) => (finite(k) && k > 0 ? formatFixed(k, { dp: Number.isInteger(k) ? 0 : 2, prefix: "$", group: true }) : null);
const sessionOf = (doc) => (doc && typeof doc.sessionDate === "string" ? doc.sessionDate : doc && typeof doc.session === "string" ? doc.session : null);
const fact = (id, say, source, at, tickers = [], places = []) => ({ id: "tool:" + id, topic: ["tool", ...new Set(tickers.filter((t) => typeof t === "string" && t))], say, source, at: typeof at === "string" ? at : null, grade: 2, put: places.filter(Boolean) });

export function flaggedFacts(record, { ticker = "", right = "both", sector = null, when = null } = {}, { now = null } = {}) {
  const due = expiring(when, sessionOf(record)), rows = (record && Array.isArray(record.rows) ? record.rows : [])
    .filter((r) => r && typeof r.t === "string" && finite(r.prem) && r.prem > 0)
    .filter((r) => !ticker || r.t === ticker)
    .filter((r) => right === "both" || (right === "calls" ? r.cp === "C" : r.cp === "P"))
    .filter((r) => !due || due.holds(r.exp));
  const session = sessionOf(record), day = session ? shortDay(session) : null, held = heldOf(record);
  const at = record && typeof record.readAt === "string" ? record.readAt : null, st = standing("alerts", { session, at }, now), sofar = st.running ? " so far" : "";
  const scope = ticker ? ticker : sector ? sector + " names" : "the market", from = held.capped ? "the " + formatFixed(held.n, { dp: 0, group: true }) + " largest flagged windows held" : null, other = due ? null : notKept("Flagged flow", when, session), dated = due ? due.said : "", more = other ? [fact("flagged/day", other, "flowalerts", at)] : [];
  if (!rows.length) {
    return { facts: [fact("flagged/none/" + (ticker || sector || "all"), (from ? "None of " + from : "No flagged window") + (ticker || sector ? (from ? " is on " : " on ") + scope : from && (dated || right !== "both") ? " is" : "") + (right !== "both" ? " in " + right : "") + dated + (from && (ticker || sector || dated || right !== "both") ? "" : " is held") + " for the session" + (day ? " of " + day : "") + sofar + ".", "flowalerts", at, [ticker]), ...more], used: 0 };
  }
  const total = rows.reduce((n, r) => n + r.prem, 0);
  const calls = rows.reduce((n, r) => n + (r.cp === "C" ? r.prem : 0), 0), part = right === "both" ? pctOf(calls, total) : null, own = ticker || null;
  const facts = [fact("flagged/sum/" + (ticker || sector || "all") + "/" + right,
    (from && rows.length === held.n ? "T" + from.slice(1) + " for the session" + (day ? " of " + day : "") + sofar + " come"
      : from ? "Of " + from + " for the session" + (day ? " of " + day : "") + sofar + ", " + rows.length + (rows.length === 1 ? " is" : " are") + (ticker || sector ? " on " + scope : "") + (right !== "both" ? " in " + right : "") + dated
      : rows.length + (rows.length === 1 ? " flagged window" : " flagged windows") + " on " + scope + (right !== "both" ? " in " + right : "") + dated + (rows.length === 1 ? " is" : " are") + " held for the session" + (day ? " of " + day : "") + sofar) + (from && rows.length === held.n ? " to " : ", with ") + money(total) + " of premium" + (part ? ", " + part + " of it in calls" : "") + ".", "flowalerts", at, [ticker],
    [put(own, "flagged", money(total), "premium in the held flagged windows", { v: total }), put(own, "flagged.n", String(rows.length), "held flagged windows", { v: rows.length }), part ? put(own, "flagged.calls", part, "share of that premium in calls", { v: calls / total }) : null]), ...more];
  const top = rows.slice().sort((a, b) => (b.prem - a.prem) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0)).slice(0, ASK_TOOL.flagged), seenOf = new Map();
  for (const r of top) {
    const e = windowEntry(r);
    const sides = e.ok && e.stated && e.A + e.B > 0 ? ", " + pctOf(e.A, e.T) + " of it on the ask side and " + pctOf(e.B, e.T) + " on the bid side" : ", no side stated";
    const seen = typeof r.firstAt === "string" ? Date.parse(r.firstAt) : NaN;
    const began = typeof r.spanStart === "string" ? Date.parse(r.spanStart) : NaN;
    const when = Number.isFinite(seen) ? ", first seen at " + clock(seen) : Number.isFinite(began) ? ", its window opening at " + clock(began) : "";
    const parts = [r.t + " " + (rightOf(r.cp) || "contract") + (strike(r.k) ? " at the " + strike(r.k) + " strike" : "") + (typeof r.exp === "string" ? " expiring " + r.exp : "") + ": a flagged window of " + money(r.prem) + " premium" + when + sides];
    if (r.sweep === true) parts.push("a sweep");
    if (r.opening === true) parts.push("opening positions only");
    const nth = (seenOf.get(r.t) || 0) + 1;
    seenOf.set(r.t, nth);
    facts.push(fact("flagged/" + (r.oc || r.t + "/" + r.k + "/" + r.exp + "/" + r.cp), parts.join(", ") + ".", "flowalerts", at, [r.t], [put(r.t, "window" + (nth > 1 ? nth : ""), money(r.prem), "premium of its " + (nth > 1 ? "number " + nth + " " : "largest ") + "flagged window, in " + (r.cp === "C" ? "calls" : "puts"), { v: r.prem })]));
  }
  return { facts, used: top.length };
}

function column(universe, key) {
  const col = universe && universe.cols && universe.cols[key];
  const unit = universe && universe.units && universe.units[key];
  if (!Array.isArray(col) || !Array.isArray(unit) || !finite(unit[1]) || unit[1] === 0) return null;
  return col.map((v) => (finite(v) ? v / unit[1] : null));
}

const universeReady = (u) => Boolean(u) && u.status === "ok" && Array.isArray(u.t);

const soFar = (universe, now) => (ofPrices(universe, now).running ? " by " + clock(universe.generatedAt) : "");

export function movesFacts(universe, { k = 2, side = "both", when = null } = {}, { now = null } = {}) {
  if (!universeReady(universe)) return { facts: [], used: 0, silence: "The nightly universe is not published, so no move was measured." };
  const chg = column(universe, "chg"), sig = column(universe, "sig");
  if (!chg || !sig) return { facts: [], used: 0, silence: "The universe carries no move or typical move." };
  const session = sessionOf(universe), day = (session ? " of " + shortDay(session) : "") + soFar(universe, now), all = [];
  for (let i = 0; i < universe.t.length; i++) {
    const c = chg[i], s = sig[i];
    if (!finite(c) || !finite(s) || s <= 0 || c <= -1) continue;
    const z = Math.log(1 + c) / s;
    if ((side === "up" && z <= 0) || (side === "down" && z >= 0)) continue;
    all.push({ t: universe.t[i], c, z });
  }
  all.sort((a, b) => (Math.abs(b.z) - Math.abs(a.z)) || (a.t < b.t ? -1 : 1));
  const hits = all.filter((h) => Math.abs(h.z) >= k), shown = hits.length ? hits.slice(0, ASK_TOOL.moves) : all.slice(0, 3);
  const at = typeof universe.generatedAt === "string" ? universe.generatedAt : null, other = notKept("The move", when, session), n = universe.live ? " of the " + universe.live + " names with a live price" : "";
  const facts = [fact("moves/sum/" + k + "/" + side, (hits.length ? hits.length : "None") + (n || (hits.length === 1 ? " name" : hits.length ? " names" : " of the names")) + " moved " + (side === "up" ? "up " : side === "down" ? "down " : "") + "at least " + k + " of " + (hits.length === 1 ? "its" : "their") + " own typical daily moves in the session" + day + ".", "universe", at, [], [put(null, "moves.n", String(hits.length), "names beyond " + k + " typical days", { v: hits.length })]), ...(other ? [fact("moves/day", other, "universe", at)] : [])];
  for (const h of shown) {
    facts.push(fact("moves/" + h.t, h.t + " moved " + signedPct(h.c) + " in the session" + day + ", " + formatFixed(Math.abs(h.z), { dp: 1 }) + " of its typical daily moves.", "universe", at, [h.t], [put(h.t, "day", signedPct(h.c), "its change on the day", { v: h.c, side: signOf(h.c) }), put(h.t, "days", formatFixed(Math.abs(h.z), { dp: 1 }), "the day's move in its typical days", { v: Math.abs(h.z) })]));
  }
  return { facts, used: shown.length };
}

const COLUMN_SAY = Object.freeze({
  chg: (v) => "moved " + signedPct(v),
  iv30: (v) => "had a 30-day implied volatility of " + formatFixed(100 * v, { dp: 1, suffix: "%" }),
  dIv1d: (v) => "saw its 30-day implied volatility change by " + formatFixed(100 * v, { dp: 1, plus: true }) + " points in a day",
  mcap: (v) => "has a market value of " + money(v),
});

const COLUMN_SAID = Object.freeze({ chg: (v) => signedPct(v), iv30: (v) => formatFixed(100 * v, { dp: 1, suffix: "%" }), dIv1d: (v) => formatFixed(100 * v, { dp: 1, plus: true }) + " points", mcap: (v) => money(v) });

export function screenFacts(universe, { column: key = "chg", order = "high" } = {}, { now = null } = {}) {
  if (!universeReady(universe)) return { facts: [], used: 0, silence: "The nightly universe is not published, so nothing was ranked." };
  const vals = column(universe, key);
  if (!vals) return { facts: [], used: 0, silence: "The universe does not carry " + SCREEN_COLUMNS[key] + "." };
  const session = sessionOf(universe);
  const rows = [];
  for (let i = 0; i < universe.t.length; i++) if (finite(vals[i])) rows.push({ t: universe.t[i], v: vals[i] });
  rows.sort((a, b) => (order === "low" ? a.v - b.v : b.v - a.v) || (a.t < b.t ? -1 : 1));
  const at = typeof universe.generatedAt === "string" ? universe.generatedAt : null;
  const facts = rows.slice(0, ASK_TOOL.screen).map((r, i) => fact("screen/" + key + "/" + r.t,
    r.t + " " + COLUMN_SAY[key](r.v) + " in the session" + (session ? " of " + shortDay(session) : "") + soFar(universe, now) + ", " + (order === "low" ? "lowest" : "highest") + " number " + (i + 1) + " of " + rows.length + " names by " + SCREEN_COLUMNS[key] + ".", "universe", at, [r.t], [put(r.t, key === "chg" ? "day" : key, COLUMN_SAID[key](r.v), SCREEN_COLUMNS[key], { v: r.v, side: key === "chg" || key === "dIv1d" ? signOf(r.v) : null }), put(r.t, key + ".rank", String(i + 1), "its place by " + SCREEN_COLUMNS[key], { v: i + 1 })]));
  return { facts, used: facts.length };
}

export function reportsFacts(universe, { days = 5, when = null, sector = null, time = null } = {}, { events = null } = {}) {
  if (!universeReady(universe)) return { facts: [], used: 0, silence: "The nightly universe is not published, so no report date was read." };
  const got = timedRows(universe, { days, when, sector, time }, events);
  if (!got) return { facts: [], used: 0, silence: "The universe carries no report dates." };
  const { base, span, rows } = got, at = typeof universe.generatedAt === "string" ? universe.generatedAt : null, window = span ? spanSaid(span) : "within " + days + " sessions of the session of " + shortDay(base);
  const facts = [fact("reports/sum/" + (span ? span.from + "/" + span.to : days), rows.length + (rows.length === 1 ? " screened name" : " screened names") + (sector ? " in " + sector : "") + (rows.length && rows.every((r) => r.gone) ? " traded " + (rows.length === 1 ? "its last report " : "their last reports ") : rows.some((r) => r.time === "amc") ? (rows.length === 1 ? " has its next report " : " have their next reports ") : rows.length === 1 ? " trades its next report " : " trade their next reports ") + window + (got.timeless ? "" : time === "bmo" ? ", before the open" : time === "amc" ? ", after a close" : "") + ".", "universe", at, [], [put(null, "reports.n", String(rows.length), "names with a report in that window", { v: rows.length })])];
  for (const r of rows.slice(0, ASK_TOOL.reports)) {
    if (r.gone) { facts.push(fact("reports/" + r.t, r.t + "'s last report traded on " + shortDay(r.d) + (r.late ? " or the session before, its time not stated" : "") + (r.c === null ? "" : ", and the stock moved " + pct(r.c, 2, true) + " that session") + ".", "universe", at, [r.t], [put(r.t, "report", shortDay(r.d), "the session that traded its last report"), r.c === null ? null : put(r.t, "day", pct(r.c, 2, true), "its move in the session that traded the report", { v: r.c, side: signOf(r.c) })])); continue; }
    if (r.time === "amc") { facts.push(fact("reports/" + r.t, r.t + "'s next report comes after the close of " + shortDay(r.d) + ", " + r.n + (r.n === 1 ? " session" : " sessions") + " after " + shortDay(base) + "; the session after trades it.", "universe", at, [r.t], [put(r.t, "report", shortDay(r.d), "the day of its next report, after the close")])); continue; }
    const later = laterCandidate(universe.edUnstated, universe.edUnstatedThrough, r.t, r.ed), next = later === null ? null : addSessions(base, later);
    facts.push(fact("reports/" + r.t, r.t + "'s next report trades on " + shortDay(r.d) + (next ? " or " + shortDay(next) + ", its time not stated" : "") + ", " + r.n + (r.n === 1 ? " session" : " sessions") + " after " + shortDay(base) + ".", "universe", at, [r.t], [put(r.t, "report", shortDay(r.d), "the session that trades its next report")]));
  }
  return { facts, used: Math.min(rows.length, ASK_TOOL.reports) };
}

export function relationsFacts(view) {
  const v = view && typeof view === "object" ? view : {};
  const t = typeof v.ticker === "string" ? v.ticker : "";
  const at = typeof v.generatedAt === "string" ? v.generatedAt : null;
  if (v.status === "market") return { facts: [fact("relations/" + t, t + " is the market fund the relations are measured against, so it has no partners of its own.", "relations", at, [t])], used: 1 };
  if (v.status !== "ok") return { facts: [], used: 0, silence: t ? "No relation is published for " + t + "." : "No relation is published." };
  const partners = (Array.isArray(v.partners) ? v.partners : []).slice(0, ASK_TOOL.partners).filter((p) => p && typeof p.t === "string" && finite(p.r));
  const facts = [];
  if (partners.length) {
    facts.push(fact("relations/" + t, t + "'s daily moves beyond the market track " + partners.map((p) => p.t + " (rank correlation " + formatFixed(p.r, { dp: 2 }) + ")").join(", ") + (finite(v.n) ? ", over " + v.n + " sessions" : "") + ".", "relations", at, [t, ...partners.map((p) => p.t)], partners.map((p) => put(p.t, "r", formatFixed(p.r, { dp: 2 }), "its rank correlation with " + t + " beyond the market", { v: p.r }))));
  } else {
    facts.push(fact("relations/" + t, "No name's daily moves track " + t + "'s beyond the market at the site's false discovery line.", "relations", at, [t]));
  }
  if (v.group && Array.isArray(v.group.members) && v.group.members.length) {
    facts.push(fact("relations/group/" + t, t + " belongs to a group of " + v.group.members.length + " names whose moves track each other beyond the market" + (v.group.sector ? ", mostly " + v.group.sector : "") + (finite(v.group.r) ? ", mean rank correlation " + formatFixed(v.group.r, { dp: 2 }) : "") + ".", "relations", at, [t]));
  }
  if (finite(v.beta)) facts.push(fact("relations/beta/" + t, t + "'s beta to the market is " + formatFixed(v.beta, { dp: 2 }) + (finite(v.n) ? " over " + v.n + " sessions" : "") + (finite(v.r2) ? ", and the market explains " + formatFixed(100 * v.r2, { dp: 0 }) + "% of its moves" : "") + ".", "relations", at, [t], [put(t, "beta", formatFixed(v.beta, { dp: 2 }), "its beta to the market", { v: v.beta })]));
  return { facts, used: facts.length };
}

const NIGHT_BOARD = Object.freeze({ long: "Bullish", short: "Bearish" });

function nightFacts(night) {
  const picks = night && night.status === "ok" && Array.isArray(night.picks) ? night.picks : [];
  const at = night && finite(night.at) ? new Date(night.at).toISOString() : null;
  return picks.slice(0, ASK_TOOL.nights).filter((p) => p && typeof p.t === "string" && typeof p.text === "string" && NIGHT_BOARD[p.side] && Number.isSafeInteger(p.r))
    .map((p) => fact("night/" + p.side + "/" + p.t, "The Neuron's overnight note on " + p.t + ", rank " + p.r + " on the " + NIGHT_BOARD[p.side] + " board built from the session of " + night.session + ": " + p.text, "board:" + p.side, at, [p.t]));
}

export function neuronFacts(body) {
  const notes = body && body.status === "ok" && Array.isArray(body.notes) ? body.notes : [];
  const night = nightFacts(body && body.night);
  if (!notes.length && !night.length) return { facts: [], used: 0, silence: body && body.status === "off" ? "The Neuron's live read is switched off." : "The Neuron has written no live read this session yet." };
  const facts = notes.slice(0, ASK_TOOL.reads).filter((n) => n && typeof n.text === "string" && finite(n.from) && finite(n.to)).map((n) =>
    fact("neuron/" + n.to, "The Neuron's live read of the windows flagged from " + clock(n.from) + " to " + clock(n.to) + ": " + n.text, "flowalerts", finite(n.at) ? new Date(n.at).toISOString() : null, Array.isArray(n.tickers) ? n.tickers : []));
  return { facts: facts.concat(night), used: facts.length + night.length };
}

const CENTS = 100;
const clusterRow = (r) => Boolean(r) && typeof r === "object" && typeof r.id === "string" && typeof r.t === "string" && (r.r === "c" || r.r === "p")
  && typeof r.e === "string" && finite(r.s) && finite(r.pc) && r.pc > 0 && Number.isSafeInteger(r.n) && r.n >= 1 && finite(r.ts);

const MOVED = Object.freeze([[0, "by that session's close"], [1, "by the next close"], [5, "by the fifth close"]]);
const signedMoves = (v) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + formatFixed(Math.abs(v), { dp: 2 });

export function movedText(out, outB = null) {
  if (!out || typeof out !== "object") return null;
  const beyond = (k) => (outB && typeof outB === "object" && finite(outB[k]) ? " (" + signedMoves(outB[k]) + " beyond the market)" : "");
  const said = MOVED.filter(([k]) => finite(out[k])).map(([k, label], i) => signedMoves(out[k]) + (i === 0 ? " typical moves the flagged way " : " ") + label + beyond(k));
  return said.length ? "after it turned strong its stock moved " + said.join(", then ") : null;
}

function newsFact(r, kept) {
  const na = r.na && Number.isSafeInteger(r.na.min) && r.na.min >= 0 ? r.na : null;
  if (na) {
    const late = finite(na.ts) && finite(r.ts) && na.ts > r.ts ? Math.round((na.ts - r.ts) / 60000) : null;
    return "the first headline on " + r.t + " came " + na.min + (na.min === 1 ? " minute" : " minutes") + " after the cluster's first print" + (late !== null ? " and " + late + (late === 1 ? " minute" : " minutes") + " after it turned strong" : "");
  }
  if (r.nau === 0) return "no headline on " + r.t + (kept ? " came after its first print in that session" : " has come since its first print");
  return null;
}

function fdaFact(r) {
  const w = fdaWindowOk(r.fdw) ? r.fdw.split("/") : null;
  if (r.fd === 1) return "the FDA calendar dates a drug catalyst for " + r.t + " within its expiry's life" + (w ? (w.length === 1 ? ", dated " + w[0] : ", dated within " + w[0] + " to " + w[1]) : "");
  if (r.fd === 2) return "the FDA calendar's window for a drug catalyst for " + r.t + (w && w.length === 2 ? ", " + w[0] + " to " + w[1] + "," : "") + " overlaps its expiry's life, and the calendar does not say whether it falls before the expiry or after";
  return null;
}

export function othersFact(r, kept = false) {
  if (!r || !Number.isSafeInteger(r.ox) || r.ox < 0 || !Number.isSafeInteger(r.oxp) || r.oxp < 0) return null;
  const side = r.r === "c" ? "calls" : "puts";
  const when = kept ? " in the session" : " so far";
  if (r.ox === 0) return r.oxf === 1 ? null : "no other expiry of " + r.t + " " + side + " scored " + FALL_RULE.flagAt + " or more" + when;
  return r.t + " " + side + " in " + (r.oxf === 1 ? "at least " : "") + r.ox + (r.ox === 1 ? " other expiry" : " other expiries") + " also scored " + FALL_RULE.flagAt + " or more" + when + ", " + (r.oxf === 1 ? "at least " : "") + money(r.oxp / CENTS) + " of premium in them";
}

export function peersFact(r, kept = false) {
  const list = r && Array.isArray(r.pn) ? r.pn : null;
  if (!r || !Number.isSafeInteger(r.pk) || r.pk < 1 || !Number.isSafeInteger(r.pf) || r.pf < 0 || r.pf > r.pk || !list || list.length !== r.pf) return null;
  const side = r.r === "c" ? "calls" : "puts";
  const when = kept ? " in the session" : " so far";
  const floor = r.oxf === 1;
  const who = r.pk === 1 ? "the name that moves most with " + r.t + " beyond the market" : "the " + r.pk + " names that move most with " + r.t + " beyond the market";
  if (r.pf === 0) return floor ? null : (r.pk === 1 ? who + " has no " + side + " scored " : "none of " + who + " has " + side + " scored ") + FALL_RULE.flagAt + " or more" + when;
  if (r.pk === 1) return who + ", " + list[0] + ", also has " + side + " scored " + FALL_RULE.flagAt + " or more" + when;
  return (floor ? "at least " : "") + r.pf + " of " + who + " also " + (r.pf === 1 ? "has " : "have ") + side + " scored " + FALL_RULE.flagAt + " or more" + when + ": " + list.join(", ");
}

export function waterfallFacts(body, { ticker = "" } = {}, sel = null) {
  const b = body && typeof body === "object" ? body : {};
  if (b.status === "closed") return { facts: [], used: 0, silence: "The Waterfall is open to the owner only." };
  if (b.status === "absent" && typeof b.session === "string") return { facts: [], used: 0, silence: "The Waterfall kept no record of the session of " + b.session + "." };
  if (b.status !== "ok") return { facts: [], used: 0, silence: "The Waterfall could not be read." };
  const session = typeof b.session === "string" ? b.session : null;
  const sofar = b.kept === true ? "" : " so far";
  const rows = (Array.isArray(b.rows) ? b.rows : []).filter(clusterRow).filter((r) => !ticker || r.t === ticker)
    .sort((a, c) => (c.s - a.s) || (c.pc - a.pc) || (a.id < c.id ? -1 : a.id > c.id ? 1 : 0));
  const mine = sel && sel.kind === "cluster" && typeof sel.id === "string" && (!ticker || ticker === sel.ticker) ? sel : null;
  const held = mine ? rows.findIndex((r) => r.id === mine.id) : -1;
  if (held > 0) rows.unshift(rows.splice(held, 1)[0]);
  const where = (ticker ? " on " + ticker : "") + (session ? " in the session of " + session : " in the session");
  const d = b.kept === true && !ticker && validDebrief(b.debrief) ? b.debrief : null;
  const debriefFact = d ? [fact("waterfall/debrief/" + (session || "kept"), "The Neuron's debrief of the session" + (session ? " of " + session : "") + (d.by === "model" ? "" : ", written by the site's rule") + ": " + d.text + (d.record ? " " + d.record : ""), "waterfall", finite(d.at) ? new Date(d.at).toISOString() : null, [])] : [];
  const selFact = mine ? [fact("waterfall/sel/" + mine.id, held >= 0
    ? "The cluster selected on the Waterfall is " + selectionName(mine) + "."
    : "The cluster selected on the Waterfall, " + selectionName(mine) + ", " + (b.kept === true ? "did not score" : "has not scored") + " strong" + (session ? " in the session of " + session : " in the session") + sofar + ".", "waterfall", null, [mine.ticker])] : [];
  if (!rows.length) return { facts: [...debriefFact, ...selFact, fact("waterfall/none/" + (ticker || "all"), "No cluster of prints " + (b.kept === true ? "scored" : "has scored") + " strong" + where + sofar + ".", "waterfall", null, [ticker])], used: 0 };
  const total = rows.reduce((n, r) => n + r.pc, 0) / CENTS;
  const verb = b.kept === true ? (rows.length === 1 ? " cluster of prints" : " clusters of prints") : (rows.length === 1 ? " cluster of prints has" : " clusters of prints have");
  const facts = [...debriefFact, ...selFact, fact("waterfall/sum/" + (ticker || "all"), rows.length + verb + " scored strong" + where + sofar + ", " + money(total) + " of premium in them.", "waterfall", null, [ticker])];
  for (const r of rows.slice(0, ASK_TOOL.clusters)) {
    const name = r.t + " " + (r.r === "c" ? "calls" : "puts") + " expiring " + r.e;
    const parts = [name + ": a strong cluster of " + r.n + (r.n === 1 ? " print" : " prints") + (Number.isSafeInteger(r.ks) && r.ks > 0 ? " on " + r.ks + (r.ks === 1 ? " strike" : " strikes") : "")
      + (finite(r.ct) ? ", " + formatFixed(r.ct, { dp: 0, group: true }) + " contracts" : "") + " and " + money(r.pc / CENTS) + " of premium"];
    if (Number.isSafeInteger(r.sw) && r.sw > 0) parts.push(r.sw + (r.sw === 1 ? " of them a sweep" : " of them sweeps"));
    if (finite(r.first)) parts.push("first print at " + clock(r.first));
    parts.push("strong from " + clock(r.ts));
    parts.push("scored " + formatFixed(r.s, { dp: 0 }) + " of 100 by the Waterfall's rule");
    const reach = stretchText(r.z), paid = ivGapText(r.ivg), rank = paid ? ivPctText(r.ivp) : null;
    if (reach) parts.push("the best print's strike " + reach + " from the price over the sessions left");
    if (paid) parts.push("the best print priced at " + paid + (rank ? ", which stood at " + rank : ""));
    const fda = fdaFact(r);
    if (fda) parts.push(fda);
    const more = othersFact(r, b.kept === true);
    if (more) parts.push(more);
    const peers = peersFact(r, b.kept === true);
    if (peers) parts.push(peers);
    const news = newsFact(r, b.kept === true);
    if (news) parts.push(news);
    const moved = movedText(r.out, r.outB);
    if (moved) parts.push(moved);
    const at = new Date(r.ts).toISOString();
    facts.push(fact("waterfall/" + r.id, parts.join(", ") + ".", "waterfall", at, [r.t, ...(peers && Array.isArray(r.pn) ? r.pn : [])]));
    if (r.note && typeof r.note.text === "string" && r.note.text) {
      facts.push(fact("waterfall/note/" + r.id, "The Neuron's note on " + name + (r.note.by === "model" ? "" : ", written by the site's rule") + ": " + r.note.text, "waterfall", finite(r.note.at) ? new Date(r.note.at).toISOString() : at, [r.t]));
    }
  }
  return { facts, used: Math.min(rows.length, ASK_TOOL.clusters) };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const PRECISION = Object.freeze({ month: "the month", quarter: "the quarter", half: "the half-year", early: "the early part of the year", mid: "the middle of the year", late: "the late part of the year", year: "the year" });

export function eventsFacts(payload, { ticker = "", days = 5, about = null, when = null, event = null } = {}, { today = null, now = null } = {}) {
  const doc = payload && typeof payload === "object" ? payload : null;
  if (!doc) return { facts: [], used: 0, silence: "The events calendar is not published." };
  if (typeof today !== "string" || !ISO_DAY.test(today) || !finite(now)) return { facts: [], used: 0, silence: "The session's date could not be read, so no event was placed." };
  const reach = reachOf(today, days, when);
  if (reach === null) return { facts: [], used: 0, silence: "The exchange calendar does not reach the next " + days + " sessions." };
  const at = typeof doc.generatedAt === "string" ? doc.generatedAt : null, window = spanSaid({ from: reach.from, to: reach.to });
  const facts = [];
  const silences = [];
  if (!ticker && about !== "drug") {
    const macro = doc.macro && typeof doc.macro === "object" ? doc.macro : null;
    if (!macro || macro.status !== "ok" || !Array.isArray(macro.rows)) silences.push("The macro calendar was not read for the session.");
    else {
      const rows = macroRows(doc, reach, { now, event }), end = macroEnd(doc);
      if (!rows.length && (event || when)) silences.push(end && end < reach.to ? "The stored calendar ends on " + shortDay(end) + " and holds no " + (event ? RELEASE_SAID[event] + " release" : "macro release") + (when ? " " + window : "") + "." : "No " + (event ? RELEASE_SAID[event] + " release" : "macro release") + " is dated " + window + ".");
      else facts.push(fact("events/macro/" + reach.from + "/" + reach.to, rows.length + (rows.length === 1 ? " macro release is" : " macro releases are") + " dated " + window + ".", "events", at, [], [put(null, "releases.n", String(rows.length), "macro releases in that window", { v: rows.length })]));
      for (const r of rows.slice(0, ASK_TOOL.macro)) {
        facts.push(fact("events/macro/" + r.at + "/" + r.name, r.name + (r.period ? " for " + r.period : "") + " is due on " + shortDay(r.day) + " at " + clock(r.ms) + (r.prev && /[%KMB]$/.test(r.prev) ? ", the reading before it " + r.prev : "") + ".", "events", at));
      }
    }
  }
  if (event) return { facts, used: facts.length, silence: silences.length ? silences.join(" ") : undefined };
  const fda = doc.fda && typeof doc.fda === "object" ? doc.fda : null;
  if (about === "macro") return { facts, used: facts.length, silence: silences.length ? silences.join(" ") : undefined };
  if (!fda || fda.status !== "ok" || !Array.isArray(fda.rows)) silences.push("The FDA calendar was not read for the session.");
  else {
    const rows = fda.rows.filter((r) => r && typeof r.t === "string" && r.tgt && typeof r.tgt.from === "string" && ISO_DAY.test(r.tgt.from))
      .filter((r) => (ticker ? r.t === ticker : r.tgt.p === "day" && r.tgt.from >= reach.from && r.tgt.from <= reach.to));
    const where = ticker ? (rows.length === 1 ? " names " : " name ") + ticker : (rows.length === 1 ? " is" : " are") + " dated " + window;
    if (rows.length || ticker) facts.push(fact("events/fda/" + (ticker || reach.from + "/" + reach.to), (rows.length || "No") + (rows.length === 1 || !rows.length ? " drug catalyst on the FDA calendar" : " drug catalysts on the FDA calendar") + (rows.length ? where : " names " + ticker) + (ticker && finite(fda.horizonDays) ? " in its next " + fda.horizonDays + " days" : "") + ".", "events", at, [ticker], [put(ticker || null, "drugs.n", String(rows.length), "drug catalysts in that window", { v: rows.length })]));
    else facts.push(fact("events/fda/" + reach.from + "/" + reach.to, "No drug catalyst on the FDA calendar is dated to a day " + window + ".", "events", at));
    const next = about === "drug" ? drugsAhead(fda.rows, reach.from).filter((r) => typeof r.t === "string" && !rows.includes(r) && (!reach.span || r.tgt.from <= reach.to)) : [];
    for (const r of rows.concat(next).slice(0, ASK_TOOL.fda)) {
      const what = cleanLabel(r.cat, 40), drug = cleanLabel(r.drug, 60), ind = cleanLabel(r.ind, 60), stage = cleanLabel(r.st, 24);
      const when = r.tgt.p === "day" ? "dated " + r.tgt.from : PRECISION[r.tgt.p] && typeof r.tgt.to === "string" ? "dated within " + PRECISION[r.tgt.p] + " from " + r.tgt.from + " to " + r.tgt.to : null;
      if (!when) continue;
      const parts = [r.t + ": " + (what || "a catalyst") + (drug ? " for " + drug : "") + (ind ? " in " + ind : "")];
      if (stage && !/^unknown$/i.test(stage)) parts.push(stage);
      parts.push(when);
      facts.push(fact("events/fda/" + r.t + "/" + r.tgt.from + "/" + (drug || what || "x"), parts.join(", ") + ".", "events", at, [r.t]));
    }
  }
  return { facts, used: facts.length, silence: silences.length ? silences.join(" ") : undefined };
}

export function ledgerFacts(view) {
  const v = view && typeof view === "object" ? view : null;
  if (!v) return { facts: [], used: 0, silence: "The Premium ledger could not be read." };
  if (v.status !== "ok") return { facts: [], used: 0, silence: "The Premium ledger has no reading" + (typeof v.why === "string" && v.why ? ": " + v.why.replace(/\.?$/, ".") : ".") };
  const label = v.period && typeof v.period.label === "string" ? v.period.label : null;
  const asOf = v.period && typeof v.period.asOfText === "string" ? v.period.asOfText : null;
  const at = v.period && typeof v.period.asOf === "string" ? v.period.asOf : null;
  const head = "In the Premium ledger" + (label ? " for " + label : "") + (asOf ? ", as of " + asOf : "") + ": ";
  const lines = [];
  if (v.scope && typeof v.scope.line === "string") lines.push(["scope", v.scope.line]);
  if (v.lean && v.lean.line && typeof v.lean.line.text === "string") lines.push(["lean", v.lean.line.text]);
  (Array.isArray(v.reading) ? v.reading : []).forEach((t, i) => { if (typeof t === "string" && t) lines.push(["reading/" + i, t]); });
  if (!lines.length) return { facts: [], used: 0, silence: "The Premium ledger has no reading." };
  const facts = lines.map(([id, text]) => fact("ledger/" + id, head + text, "ledger", at));
  return { facts, used: facts.length };
}

const CARDS = (t) => ["card:" + t, "card-x:" + t];
const PRICED = (t) => [...CARDS(t), "strips", "universe"];

const KEYS = Object.freeze({
  flagged: (c) => (c.sector ? ["alerts", "universe"] : ["alerts"]), moves: () => ["universe", "strips"], screen: (c) => (c.column === "chg" ? ["universe", "strips"] : ["universe"]), rank: (c) => (c.column === "chg" ? ["universe", "strips"] : ["universe"]), board: (c) => ["board:" + (c.side === "down" ? "short" : "long")], tide: () => ["market"], sectors: () => ["breadth", "market"], reports: (c) => (c.ticker ? PRICED(c.ticker) : ["events", "universe"]), relations: () => ["relations", "strips", "universe"], neuron: () => ["neuron"], waterfall: () => ["waterfall"], events: () => ["events"], ledger: () => ["ledger"],
  name: (c) => (Object.hasOwn(SECTOR_FUND, c.ticker) ? [...PRICED(c.ticker), ...KEYS.sectors()] : PRICED(c.ticker)), vol: (c) => PRICED(c.ticker), move: (c) => PRICED(c.ticker), gamma: (c) => ["card:" + c.ticker, "strips"],
  smile: (c) => [...CARDS(c.ticker), "quotes:" + c.ticker, "strips"], odds: (c) => [...CARDS(c.ticker), "quotes:" + c.ticker, "strips"], contract: (c) => [...CARDS(c.ticker), "quotes:" + c.ticker, "strips", "alerts"],
  rates: () => ["macro"], cross: () => ["macro", "strips", "card:SPY", "card:QQQ", "card:IWM"],
  define: (c) => (c.ticker ? PRICED(c.ticker) : Object.hasOwn(MARKET_OWN, c.key || "") ? ["night"] : ["universe"]), compare: (c) => [...new Set([...c.tickers, ...(c.by === "partners" ? ["SPY"] : [])])].map((t) => "card:" + t).concat("relations", "strips", "universe"), pair: (c) => [...new Set([...c.tickers.slice(0, 2), "SPY"])].map((t) => "card:" + t),
});

export function toolKeys(plan) {
  return [...new Set((Array.isArray(plan) ? plan : []).flatMap((c) => (c && Object.hasOwn(KEYS, c.name) ? KEYS[c.name](c) : [])))].sort();
}

const newest = (d) => overlayLive(d.universe, d.strips);

function movesLook(d, c) {
  const u = newest(d), live = u && u !== d.universe && !otherDay(c.when, sessionOf(u)) ? u : d.universe;
  return { ...movesFacts(live, c, d), view: movesView(live, c, d) };
}

const THEME = Object.freeze({ GDX: "gold", GDXJ: "gold", GLD: "gold", IAU: "gold", SLV: "silver", SIL: "silver", SILJ: "silver", COPX: "copper", CPER: "copper" });

export function standIn(ticker, { relations, universe, names = null }) {
  const word = Object.hasOwn(THEME, ticker) ? THEME[ticker] : null, sector = Object.hasOwn(SECTOR_FUND, ticker) ? SECTOR_FUND[ticker] : null;
  if (typeof relations !== "function" || !universe || !Array.isArray(universe.t) || (!word && !sector)) return null;
  const mcap = columnOf(universe, "mcap") || [], size = new Map(universe.t.map((t, i) => [t, finite(mcap[i]) ? mcap[i] : 0])), largest = (list) => list.reduce((b, t) => (b === null || (size.get(t) || 0) > (size.get(b) || 0) ? t : b), null);
  const read = (t) => { const r = relations(t); return r && r.status === "ok" ? r : null; };
  if (sector) {
    const si = Array.isArray(universe.sectors) ? universe.sectors.indexOf(sector) : -1, t = largest(universe.t.filter((x, i) => si >= 0 && Array.isArray(universe.sec) && universe.sec[i] === si && read(x)));
    return t ? { ticker: t, asked: { t: ticker, word: sector } } : null;
  }
  const said = names && names.said instanceof Map ? names.said : new Map(), re = new RegExp(word, "i"), groups = new Map();
  for (const t of universe.t) {
    const r = re.test(said.get(t) || "") ? read(t) : null, id = r && r.group && r.group.members[0];
    if (id) groups.set(id, (groups.get(id) || []).concat(t));
  }
  const best = [...groups.values()].reduce((b, g) => (!b || g.length > b.length ? g : b), null);
  return best ? { ticker: largest(best), asked: { t: ticker, word } } : null;
}

function relationsLook(d, c) {
  if (!d.relations) return { ...relationsFacts(null) };
  const own = d.relations(c.ticker), sub = own && own.status === "absent" ? standIn(c.ticker, d) : null, rel = sub ? d.relations(sub.ticker) : own, out = relationsFacts(rel);
  if (!sub) return { ...out, view: partnersView(rel, { ...d, beta: c.beta === true, beside: ARGS.ticker(c.beside) || null }) };
  const say = c.ticker + " has no stored relations of its own, so " + sub.ticker + ", the largest " + sub.asked.word + " name that has them, was read.";
  return { ...out, silence: undefined, facts: [fact("relations/for/" + c.ticker, say, "relations", rel.generatedAt, [c.ticker, sub.ticker]), ...out.facts], view: partnersView(rel, { ...d, asked: sub.asked, beta: c.beta === true }) };
}

const cardOf = (d, t) => (d.cards && d.cards.get(t)) || {};
const ofCard = (look) => (d, c) => { const { card = null, cardX = null } = cardOf(d, c.ticker); return look(card, c, { universe: d.universe || null, strips: d.strips || null, quotes: d.quotes || null, alerts: d.alerts || null, night: d.night || null, now: finite(d.now) ? d.now : null, today: d.today || null, cardX }); };

const orNone = (out) => (out.view || out.silence || !/^No(?:ne of| flagged window) /.test((out.facts[0] || {}).say || "") ? out : { ...out, silence: out.facts[0].say.replace(/ (?:for|in) the session of .*$/, ".") });

function flaggedLook(d, c) {
  if (!d.alerts) return { facts: [], used: 0, silence: "The session's flagged windows could not be read." };
  if (!c.sector) return orNone({ ...flaggedFacts(d.alerts, c, d), view: flaggedView(d.alerts, c, d) });
  const u = universeReady(d.universe) ? d.universe : null, si = u && Array.isArray(u.sectors) ? u.sectors.indexOf(c.sector) : -1;
  if (si < 0) return { facts: [], used: 0, silence: "The nightly universe is not published, so no sector was read." };
  const inside = new Set(u.t.filter((_, i) => u.sec[i] === si)), all = Array.isArray(d.alerts.rows) ? d.alerts.rows : [], record = { ...d.alerts, held: all.length, rows: all.filter((r) => r && inside.has(r.t)) };
  return orNone({ ...flaggedFacts(record, c, d), view: flaggedView(record, c, d) });
}

const ranked = (d, c) => { const u = c.column === "chg" ? newest(d) : d.universe; return u && u !== d.universe && otherDay(c.when, sessionOf(u)) ? d.universe : u; };

const RUN = Object.freeze({
  flagged: flaggedLook,
  moves: movesLook,
  screen: (d, c) => ({ ...screenFacts(ranked(d, c), c, d), view: rankLook(ranked(d, c), c, d).view }),
  rank: (d, c) => rankLook(ranked(d, c), c, { mark: c.ticker || null, now: d.now }),
  tide: (d, c) => tideLook(d.market, c, d),
  sectors: (d, c) => sectorsLook(d.breadth, d.market, c, d),
  board: (d, c) => boardLook((d.boards && d.boards.get(c.side === "down" ? "short" : "long")) || null, c, d),
  reports: (d, c) => (c.ticker ? ofCard(moveLook)(d, { ...c, report: true, dated: true }) : { ...reportsFacts(d.universe, c, { events: d.events || null }), view: reportsView(d.universe, c, { events: d.events || null, later: d.later }) }),
  relations: relationsLook,
  neuron: (d) => neuronFacts(d.neuron),
  waterfall: (d, c) => waterfallFacts(d.waterfall, c, d.sel || null),
  events: (d, c) => ({ ...eventsFacts(d.events, c, { today: d.today, now: d.now }), view: eventsView(d.events, c, { today: d.today, now: d.now }) }),
  ledger: (d, c) => ({ ...ledgerFacts(d.ledger), view: ledgerView(d.ledger, c, d) }),
  name: (d, c) => { const own = ofCard(nameLook)(d, c), sector = own.view || !Object.hasOwn(SECTOR_FUND, c.ticker) ? null : SECTOR_FUND[c.ticker], of = sector && sectorsLook(d.breadth, d.market, { sector, when: c.when || null }, d); return of && of.view ? of : own; }, vol: ofCard(volLook), smile: ofCard(smileLook), gamma: ofCard(gammaLook), odds: ofCard(oddsLook), contract: ofCard(contractLook), move: ofCard(moveLook), define: ofCard(defineLook),
  rates: (d) => ratesLook(d.macro || null), cross: (d) => crossLook(d.macro || null, { cards: d.cards || null, strips: d.strips || null, now: finite(d.now) ? d.now : null }),
  pair: (d, c) => pairLook(new Map([...c.tickers.slice(0, 2), "SPY"].map((t) => [t, cardOf(d, t).card || null])), c, d),
  compare: (d, c) => compareLook(new Map([...c.tickers, ...(c.by === "partners" ? ["SPY"] : [])].map((t) => [t, cardOf(d, t).card || null])), c, d),
});

export function runTools(plan, data) {
  const d = data && typeof data === "object" ? data : {};
  const facts = [], silences = [], ran = [], views = [], seen = new Set(), ids = new Map();
  const own = (id) => { const n = (ids.get(id) || 0) + 1; ids.set(id, n); return n < 2 ? id : id + "~" + n; };
  for (const c of Array.isArray(plan) ? plan : []) {
    if (!c || !Object.hasOwn(RUN, c.name)) continue;
    let out;
    try { out = RUN[c.name](d, c); } catch { out = { facts: [], silence: "A stored row was broken, so that part was not read.", broken: true }; }
    for (const f of out.facts) if (!seen.has(f.id)) { seen.add(f.id); facts.push(f); }
    if (out.silence && !silences.some((s) => s.say === out.silence)) silences.push({ tool: c.name, say: out.silence, ...(out.read ? { read: out.read } : {}) });
    if (out.view) views.push({ ...out.view, id: own(c.name + (c.ticker || c.tickers ? ":" + (c.ticker || c.tickers.join("-")) : c.column ? ":" + c.column + ":" + c.order : c.sector ? ":" + c.sector : c.name === "board" ? ":" + c.side : "")) });
    ran.push({ ...c, facts: out.facts.length, ...(out.broken ? { broken: true } : {}) });
  }
  return { facts, silences, ran, views };
}

const SESSION_RE = /\b(20\d{2})-(\d{2})-(\d{2})\b/;

export function askedSession(question) {
  const m = SESSION_RE.exec(typeof question === "string" ? question : "");
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? m[0] : null;
}
