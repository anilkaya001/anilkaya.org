import { compactDp, formatFixed, formatScaled } from "./flows-display-round.js";
import { addEntry, emptyTotals, leanRead, windowEntry } from "./flows-sides.js";
import { laterCandidate } from "./flows-horizon.js";
import { clock } from "./flows-time.js";
import { ivGapText, ivPctText, stretchText } from "./flows-fall-note.js";
import { validDebrief } from "./flows-fall-debrief.js";

export const ASK_TOOLS_SWITCH = "FLOWS_ASK_TOOLS";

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
  clusters: 6,
});

export const ASK_TOOLS = Object.freeze({
  flagged: "the largest option windows the feed flagged in the session so far, for one ticker or for the whole market, with their premium, side and sweep",
  moves: "the names whose move in the last session was at least k of their own typical daily moves, up, down or both",
  screen: "the names ranked by one measured column of the last session: the move, 30-day implied volatility, its one-day change, or market value",
  reports: "the names whose next earnings report falls within the next few sessions",
  relations: "the names whose daily moves track one ticker's beyond the market",
  neuron: "the Neuron's latest live reads of the session's flagged flow",
  waterfall: "the Waterfall's clusters of option prints that scored strong in the session, for one ticker or for the whole market: premium, prints, strikes, sweeps, when each turned strong and the Neuron's note on it",
});

export const OPEN_TOOLS = Object.freeze(Object.keys(ASK_TOOLS).filter((n) => n !== "waterfall"));

const allowedOf = (names) => (Array.isArray(names) ? Object.keys(ASK_TOOLS).filter((n) => names.includes(n)) : OPEN_TOOLS.slice());

export const SCREEN_COLUMNS = Object.freeze({
  chg: "the move in the last session",
  iv30: "30-day implied volatility",
  dIv1d: "the one-day change in 30-day implied volatility",
  mcap: "market value",
});

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const ARGS = Object.freeze({
  ticker: (v) => (typeof v === "string" && TICKER.test(v.trim().toUpperCase()) ? v.trim().toUpperCase() : ""),
  right: (v) => (v === "calls" || v === "puts" ? v : "both"),
  k: (v) => (v === 2 || v === 3 || v === 4 ? v : 2),
  side: (v) => (v === "up" || v === "down" ? v : "both"),
  column: (v) => (Object.prototype.hasOwnProperty.call(SCREEN_COLUMNS, v) ? v : "chg"),
  order: (v) => (v === "low" ? "low" : "high"),
  days: (v) => (Number.isInteger(v) && v >= 1 && v <= 5 ? v : 5),
});
const NEEDS = Object.freeze({
  flagged: ["ticker", "right"], moves: ["k", "side"], screen: ["column", "order"], reports: ["days"], relations: ["ticker"], neuron: [], waterfall: ["ticker"],
});

export function planSchema(names) {
  const allowed = allowedOf(names);
  const item = {
    type: "object",
    additionalProperties: false,
    properties: {
      name: { type: "string", enum: allowed },
      ticker: { type: "string" },
      right: { type: "string", enum: ["calls", "puts", "both"] },
      k: { type: "integer", enum: [2, 3, 4] },
      side: { type: "string", enum: ["up", "down", "both"] },
      column: { type: "string", enum: Object.keys(SCREEN_COLUMNS) },
      order: { type: "string", enum: ["high", "low"] },
      days: { type: "integer", enum: [1, 2, 3, 4, 5] },
    },
    required: ["name", "ticker", "right", "k", "side", "column", "order", "days"],
  };
  return { name: "lookups", schema: { type: "object", additionalProperties: false, properties: { tools: { type: "array", items: item, maxItems: ASK_TOOL.max } }, required: ["tools"] } };
}

export const PLAN_SYSTEM = [
  "You choose which stored readings of an options-flow site to look up before a question about the market is answered.",
  "Choose at most three lookups that bear on the question, and none when the question is about something else.",
  "When a lookup takes a ticker, use the ticker the question names, else the page's ticker, else leave it empty for the whole market.",
  "Fill every field of a lookup; fields a lookup does not use take any allowed value.",
  "Answer with JSON alone, in the form {\"tools\": [...]}.",
].join("\n");

export function planPrompt(question, subject, names) {
  const allowed = allowedOf(names);
  const lines = ["Lookups:"];
  for (const [name, about] of Object.entries(ASK_TOOLS).filter(([n]) => allowed.includes(n))) lines.push("- " + name + ": " + about + (NEEDS[name].length ? " (fields used: " + NEEDS[name].join(", ") + ")" : ""));
  lines.push("Columns for screen: " + Object.entries(SCREEN_COLUMNS).map(([k, v]) => k + " (" + v + ")").join(", ") + ".");
  lines.push("");
  lines.push("Page ticker: " + (typeof subject === "string" && subject ? subject : "none"));
  lines.push("Question: " + String(question || "").slice(0, 400));
  return { system: PLAN_SYSTEM, user: lines.join("\n") };
}

export function normalizeCall(raw, names) {
  if (!raw || typeof raw !== "object" || !Object.prototype.hasOwnProperty.call(ASK_TOOLS, raw.name) || !allowedOf(names).includes(raw.name)) return null;
  const call = { name: raw.name };
  for (const key of NEEDS[raw.name]) call[key] = ARGS[key](raw[key]);
  if (raw.name === "relations" && !call.ticker) return null;
  return call;
}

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

export function rulePlan(question, subject, names) {
  const q = String(question || "");
  const ticker = ARGS.ticker(subject);
  const calls = [];
  if (allowedOf(names).includes("waterfall") && /\b(insider\w*|informed|waterfall|suspicious|strong cluster\w*|before (?:the )?news|ahead of (?:the )?news)\b/i.test(q)) calls.push({ name: "waterfall", ticker });
  if (/\b(flag\w*|unusual|sweep\w*|block\w*|whale\w*|insider\w*|premium|flow\w*|order\w*|bought|buying|sold|selling|calls?|puts?)\b/i.test(q)) {
    calls.push({ name: "flagged", ticker, right: /\bputs?\b/i.test(q) && !/\bcalls?\b/i.test(q) ? "puts" : /\bcalls?\b/i.test(q) && !/\bputs?\b/i.test(q) ? "calls" : "both" });
  }
  if (/\b(mov\w*|jump\w*|drop\w*|fell|fall\w*|rose|rall\w*|gain\w*|los\w*|biggest|outlier\w*)\b/i.test(q)) {
    calls.push({ name: "moves", k: /\bthree|3\b/i.test(q) ? 3 : 2, side: /\b(drop\w*|fell|fall\w*|los\w*|down)\b/i.test(q) ? "down" : /\b(jump\w*|rose|rall\w*|gain\w*|up)\b/i.test(q) ? "up" : "both" });
  }
  if (/\b(earning\w*|report\w*)\b/i.test(q)) calls.push({ name: "reports", days: 5 });
  if (ticker && /\b(relat\w*|correl\w*|together|peer\w*|similar|track\w*)\b/i.test(q)) calls.push({ name: "relations", ticker });
  if (/\b(implied vol\w*|\biv\b|volatil\w*)\b/i.test(q)) calls.push({ name: "screen", column: "iv30", order: /\b(low\w*|cheap\w*|least)\b/i.test(q) ? "low" : "high" });
  if (/\b(neuron|live read|right now|so far|this session|today)\b/i.test(q)) calls.push({ name: "neuron" });
  return planOf(calls, names);
}

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const money = (v) => formatScaled(v, compactDp, "$");
const pctOf = (num, den) => (finite(num) && finite(den) && den > 0 ? formatFixed((100 * num) / den, { dp: 0, suffix: "%" }) : null);
const signedPct = (f, dp = 2) => (finite(f) ? formatFixed(100 * f, { dp, plus: true, suffix: "%" }) : null);
const rightOf = (cp) => (cp === "C" ? "call" : cp === "P" ? "put" : null);
const strike = (k) => (finite(k) && k > 0 ? formatFixed(k, { dp: Number.isInteger(k) ? 0 : 2, prefix: "$", group: true }) : null);
const sessionOf = (doc) => (doc && typeof doc.sessionDate === "string" ? doc.sessionDate : doc && typeof doc.session === "string" ? doc.session : null);
const fact = (id, say, source, at, tickers = []) => ({ id: "tool:" + id, topic: ["tool", ...new Set(tickers.filter((t) => typeof t === "string" && t))], say, source, at: typeof at === "string" ? at : null, grade: 2 });

export function flaggedFacts(record, { ticker = "", right = "both" } = {}) {
  const rows = (record && Array.isArray(record.rows) ? record.rows : [])
    .filter((r) => r && typeof r.t === "string" && finite(r.prem) && r.prem > 0)
    .filter((r) => !ticker || r.t === ticker)
    .filter((r) => right === "both" || (right === "calls" ? r.cp === "C" : r.cp === "P"));
  const session = sessionOf(record);
  const at = record && typeof record.readAt === "string" ? record.readAt : null;
  const scope = ticker ? ticker : "the market";
  if (!rows.length) {
    return { facts: [fact("flagged/none/" + (ticker || "all"), "No flagged window" + (ticker ? " on " + ticker : "") + (right !== "both" ? " in " + right : "") + " is held for the session" + (session ? " of " + session : "") + " so far.", "flowalerts", at, [ticker])], used: 0 };
  }
  const total = rows.reduce((n, r) => n + r.prem, 0);
  const calls = rows.reduce((n, r) => n + (r.cp === "C" ? r.prem : 0), 0);
  const facts = [fact("flagged/sum/" + (ticker || "all") + "/" + right,
    rows.length + " flagged windows on " + scope + (right !== "both" ? " in " + right : "") + " are held for the session" + (session ? " of " + session : "") + " so far, " + money(total) + " of premium" +
      (right === "both" && pctOf(calls, total) ? ", " + pctOf(calls, total) + " of it in calls" : "") + ".", "flowalerts", at, [ticker])];
  const top = rows.slice().sort((a, b) => (b.prem - a.prem) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0)).slice(0, ASK_TOOL.flagged);
  for (const r of top) {
    const e = windowEntry(r);
    const sides = e.ok && e.stated && e.A + e.B > 0 ? ", " + pctOf(e.A, e.T) + " of it on the ask side and " + pctOf(e.B, e.T) + " on the bid side" : ", no side stated";
    const seen = typeof r.firstAt === "string" ? Date.parse(r.firstAt) : NaN;
    const began = typeof r.spanStart === "string" ? Date.parse(r.spanStart) : NaN;
    const when = Number.isFinite(seen) ? ", first seen at " + clock(seen) : Number.isFinite(began) ? ", its window opening at " + clock(began) : "";
    const parts = [r.t + " " + (rightOf(r.cp) || "contract") + (strike(r.k) ? " at the " + strike(r.k) + " strike" : "") + (typeof r.exp === "string" ? " expiring " + r.exp : "") + ": a flagged window of " + money(r.prem) + " premium" + when + sides];
    if (r.sweep === true) parts.push("a sweep");
    if (r.opening === true) parts.push("opening positions only");
    facts.push(fact("flagged/" + (r.oc || r.t + "/" + r.k + "/" + r.exp + "/" + r.cp), parts.join(", ") + ".", "flowalerts", at, [r.t]));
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

export function movesFacts(universe, { k = 2, side = "both" } = {}) {
  if (!universeReady(universe)) return { facts: [], used: 0, silence: "The nightly universe is not published, so no move was measured." };
  const chg = column(universe, "chg"), sig = column(universe, "sig");
  if (!chg || !sig) return { facts: [], used: 0, silence: "The universe carries no move or typical move." };
  const session = sessionOf(universe);
  const hits = [];
  for (let i = 0; i < universe.t.length; i++) {
    const c = chg[i], s = sig[i];
    if (!finite(c) || !finite(s) || s <= 0 || c <= -1) continue;
    const z = Math.log(1 + c) / s;
    if (Math.abs(z) < k || (side === "up" && z <= 0) || (side === "down" && z >= 0)) continue;
    hits.push({ t: universe.t[i], c, z });
  }
  hits.sort((a, b) => (Math.abs(b.z) - Math.abs(a.z)) || (a.t < b.t ? -1 : 1));
  const at = typeof universe.generatedAt === "string" ? universe.generatedAt : null;
  const facts = [fact("moves/sum/" + k + "/" + side, hits.length + " names moved " + (side === "up" ? "up " : side === "down" ? "down " : "") + "at least " + k + " of their own typical daily moves in the session" + (session ? " of " + session : "") + ".", "universe", at)];
  for (const h of hits.slice(0, ASK_TOOL.moves)) {
    facts.push(fact("moves/" + h.t, h.t + " moved " + signedPct(h.c) + " in the session" + (session ? " of " + session : "") + ", " + formatFixed(Math.abs(h.z), { dp: 1 }) + " of its typical daily moves.", "universe", at, [h.t]));
  }
  return { facts, used: Math.min(hits.length, ASK_TOOL.moves) };
}

const COLUMN_SAY = Object.freeze({
  chg: (v) => "moved " + signedPct(v),
  iv30: (v) => "had a 30-day implied volatility of " + formatFixed(100 * v, { dp: 1, suffix: "%" }),
  dIv1d: (v) => "saw its 30-day implied volatility change by " + formatFixed(100 * v, { dp: 1, plus: true }) + " points in a day",
  mcap: (v) => "has a market value of " + money(v),
});

export function screenFacts(universe, { column: key = "chg", order = "high" } = {}) {
  if (!universeReady(universe)) return { facts: [], used: 0, silence: "The nightly universe is not published, so nothing was ranked." };
  const vals = column(universe, key);
  if (!vals) return { facts: [], used: 0, silence: "The universe does not carry " + SCREEN_COLUMNS[key] + "." };
  const session = sessionOf(universe);
  const rows = [];
  for (let i = 0; i < universe.t.length; i++) if (finite(vals[i])) rows.push({ t: universe.t[i], v: vals[i] });
  rows.sort((a, b) => (order === "low" ? a.v - b.v : b.v - a.v) || (a.t < b.t ? -1 : 1));
  const at = typeof universe.generatedAt === "string" ? universe.generatedAt : null;
  const facts = rows.slice(0, ASK_TOOL.screen).map((r, i) => fact("screen/" + key + "/" + r.t,
    r.t + " " + COLUMN_SAY[key](r.v) + " in the session" + (session ? " of " + session : "") + ", " + (order === "low" ? "lowest" : "highest") + " number " + (i + 1) + " of " + rows.length + " names by " + SCREEN_COLUMNS[key] + ".", "universe", at, [r.t]));
  return { facts, used: facts.length };
}

export function reportsFacts(universe, { days = 5 } = {}) {
  if (!universeReady(universe)) return { facts: [], used: 0, silence: "The nightly universe is not published, so no report date was read." };
  const ed = column(universe, "ed");
  if (!ed) return { facts: [], used: 0, silence: "The universe carries no report dates." };
  const mcap = column(universe, "mcap");
  const session = sessionOf(universe);
  const rows = [];
  for (let i = 0; i < universe.t.length; i++) if (finite(ed[i]) && ed[i] >= 0 && ed[i] <= days) rows.push({ t: universe.t[i], ed: ed[i], m: mcap && finite(mcap[i]) ? mcap[i] : -1 });
  rows.sort((a, b) => (a.ed - b.ed) || (b.m - a.m) || (a.t < b.t ? -1 : 1));
  const at = typeof universe.generatedAt === "string" ? universe.generatedAt : null;
  const facts = [fact("reports/sum/" + days, rows.length + " names have a next earnings reaction session within " + days + " sessions of the session" + (session ? " of " + session : "") + ".", "universe", at)];
  for (const r of rows.slice(0, ASK_TOOL.reports)) {
    const later = laterCandidate(universe.edUnstated, universe.edUnstatedThrough, r.t, r.ed);
    const listed = Boolean(universe.edUnstated && typeof universe.edUnstated === "object" && Number.isInteger(universe.edUnstated[r.t]));
    const base = session ? "the session of " + session : "the universe's session";
    const count = (n) => n + (n === 1 ? " session" : " sessions") + " after it";
    const first = r.ed === 0 ? base + " itself" : r.ed + (r.ed === 1 ? " session" : " sessions") + " after " + base;
    const said = later === null ? first
      : listed ? first + " or " + count(later) + ", its report time not stated"
      : first + ", or " + count(later) + " if its report time is not stated";
    facts.push(fact("reports/" + r.t, r.t + "'s next earnings reaction session is " + said + ".", "universe", at, [r.t]));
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
    facts.push(fact("relations/" + t, t + "'s daily moves beyond the market track " + partners.map((p) => p.t + " (rank correlation " + formatFixed(p.r, { dp: 2 }) + ")").join(", ") + (finite(v.n) ? ", over " + v.n + " sessions" : "") + ".", "relations", at, [t, ...partners.map((p) => p.t)]));
  } else {
    facts.push(fact("relations/" + t, "No name's daily moves track " + t + "'s beyond the market at the site's false discovery line.", "relations", at, [t]));
  }
  if (v.group && Array.isArray(v.group.members) && v.group.members.length) {
    facts.push(fact("relations/group/" + t, t + " belongs to a group of " + v.group.members.length + " names whose moves track each other beyond the market" + (v.group.sector ? ", mostly " + v.group.sector : "") + (finite(v.group.r) ? ", mean rank correlation " + formatFixed(v.group.r, { dp: 2 }) : "") + ".", "relations", at, [t]));
  }
  return { facts, used: facts.length };
}

export function neuronFacts(body) {
  const notes = body && body.status === "ok" && Array.isArray(body.notes) ? body.notes : [];
  if (!notes.length) return { facts: [], used: 0, silence: body && body.status === "off" ? "The Neuron's live read is switched off." : "The Neuron has written no live read this session yet." };
  const facts = notes.slice(0, ASK_TOOL.reads).filter((n) => n && typeof n.text === "string" && finite(n.from) && finite(n.to)).map((n) =>
    fact("neuron/" + n.to, "The Neuron's live read of the windows flagged from " + clock(n.from) + " to " + clock(n.to) + ": " + n.text, "flowalerts", finite(n.at) ? new Date(n.at).toISOString() : null, Array.isArray(n.tickers) ? n.tickers : []));
  return { facts, used: facts.length };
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

export function waterfallFacts(body, { ticker = "" } = {}) {
  const b = body && typeof body === "object" ? body : {};
  if (b.status === "closed") return { facts: [], used: 0, silence: "The Waterfall is open to the owner only." };
  if (b.status === "absent" && typeof b.session === "string") return { facts: [], used: 0, silence: "The Waterfall kept no record of the session of " + b.session + "." };
  if (b.status !== "ok") return { facts: [], used: 0, silence: "The Waterfall could not be read." };
  const session = typeof b.session === "string" ? b.session : null;
  const sofar = b.kept === true ? "" : " so far";
  const rows = (Array.isArray(b.rows) ? b.rows : []).filter(clusterRow).filter((r) => !ticker || r.t === ticker)
    .sort((a, c) => (c.s - a.s) || (c.pc - a.pc) || (a.id < c.id ? -1 : a.id > c.id ? 1 : 0));
  const where = (ticker ? " on " + ticker : "") + (session ? " in the session of " + session : " in the session");
  const d = b.kept === true && !ticker && validDebrief(b.debrief) ? b.debrief : null;
  const debriefFact = d ? [fact("waterfall/debrief/" + (session || "kept"), "The Neuron's debrief of the session" + (session ? " of " + session : "") + (d.by === "model" ? "" : ", written by the site's rule") + ": " + d.text + (d.record ? " " + d.record : ""), "waterfall", finite(d.at) ? new Date(d.at).toISOString() : null, [])] : [];
  if (!rows.length) return { facts: [...debriefFact, fact("waterfall/none/" + (ticker || "all"), "No cluster of prints " + (b.kept === true ? "scored" : "has scored") + " strong" + where + sofar + ".", "waterfall", null, [ticker])], used: 0 };
  const total = rows.reduce((n, r) => n + r.pc, 0) / CENTS;
  const verb = b.kept === true ? (rows.length === 1 ? " cluster of prints" : " clusters of prints") : (rows.length === 1 ? " cluster of prints has" : " clusters of prints have");
  const facts = [...debriefFact, fact("waterfall/sum/" + (ticker || "all"), rows.length + verb + " scored strong" + where + sofar + ", " + money(total) + " of premium in them.", "waterfall", null, [ticker])];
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
    const moved = movedText(r.out, r.outB);
    if (moved) parts.push(moved);
    const at = new Date(r.ts).toISOString();
    facts.push(fact("waterfall/" + r.id, parts.join(", ") + ".", "waterfall", at, [r.t]));
    if (r.note && typeof r.note.text === "string" && r.note.text) {
      facts.push(fact("waterfall/note/" + r.id, "The Neuron's note on " + name + (r.note.by === "model" ? "" : ", written by the site's rule") + ": " + r.note.text, "waterfall", finite(r.note.at) ? new Date(r.note.at).toISOString() : at, [r.t]));
    }
  }
  return { facts, used: Math.min(rows.length, ASK_TOOL.clusters) };
}

export function toolKeys(plan) {
  const keys = new Set();
  for (const c of Array.isArray(plan) ? plan : []) {
    if (c.name === "flagged") keys.add("alerts");
    else if (c.name === "moves" || c.name === "screen" || c.name === "reports") keys.add("universe");
    else if (c.name === "relations") keys.add("relations");
    else if (c.name === "neuron") keys.add("neuron");
    else if (c.name === "waterfall") keys.add("waterfall");
  }
  return [...keys].sort();
}

export function runTools(plan, data) {
  const d = data && typeof data === "object" ? data : {};
  const facts = [];
  const silences = [];
  const ran = [];
  for (const c of Array.isArray(plan) ? plan : []) {
    let out;
    if (c.name === "flagged") out = d.alerts ? flaggedFacts(d.alerts, c) : { facts: [], used: 0, silence: "The session's flagged windows could not be read." };
    else if (c.name === "moves") out = movesFacts(d.universe, c);
    else if (c.name === "screen") out = screenFacts(d.universe, c);
    else if (c.name === "reports") out = reportsFacts(d.universe, c);
    else if (c.name === "relations") out = relationsFacts(d.relations ? d.relations(c.ticker) : null);
    else if (c.name === "neuron") out = neuronFacts(d.neuron);
    else if (c.name === "waterfall") out = waterfallFacts(d.waterfall, c);
    else continue;
    const seen = new Set(facts.map((f) => f.id));
    for (const f of out.facts) if (!seen.has(f.id)) facts.push(f);
    if (out.silence) silences.push({ tool: c.name, say: out.silence });
    ran.push({ ...c, facts: out.facts.length });
  }
  return { facts, silences, ran };
}

const SESSION_RE = /\b(20\d{2})-(\d{2})-(\d{2})\b/;

export function askedSession(question) {
  const m = SESSION_RE.exec(typeof question === "string" ? question : "");
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? m[0] : null;
}
