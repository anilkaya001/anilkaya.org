import { NOW_READ, nowDue, nowFacts, nowMode, nowNote, ringOf, ruleNow, validNow } from "../shared/flows-neuron-now.js";
import { sessionOpen } from "../shared/flows-freshness.js";
import { validDebrief } from "../shared/flows-fall-debrief.js";
import { fallOpen } from "../shared/flows-fall.js";
import { nightMode } from "../shared/flows-neuron-night.js";
import { NIGHT_ROW_SQL, nightBody } from "./neuron-night.js";

export const NOW_SCOPE = "now";

export const NOW_READ_SQL = Object.freeze([
  "SELECT payload, read_at, session FROM flows_live WHERE id = 'live:alerts'",
  "SELECT fingerprint, ideas, generated_at FROM flows_neuron WHERE scope = 'now'",
  "SELECT payload, read_at, session FROM flows_live WHERE id = 'live:market'",
  "SELECT payload, read_at, session FROM flows_live WHERE id = 'live:strips'",
]);

export const NOW_BESIDE_MS = 15 * 60000;

export const NOW_ROW_SQL = "SELECT fingerprint, ideas, generated_at FROM flows_neuron WHERE scope = 'now'";

export const DEBRIEF_ROW_SQL = "SELECT fingerprint, ideas, generated_at FROM flows_neuron WHERE scope = 'debrief'";

export const NOW_WRITE_SQL =
  "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) " +
  "VALUES ('now', ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(scope) DO UPDATE SET " +
  "version = excluded.version, fingerprint = excluded.fingerprint, summary = excluded.summary, ideas = excluded.ideas, " +
  "llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at " +
  "WHERE flows_neuron.fingerprint = ?";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const firstRow = (res) => (res && Array.isArray(res.results) && res.results.length ? res.results[0] : null);

export function nowState(row) {
  const blank = { fingerprint: row && typeof row.fingerprint === "string" ? row.fingerprint : null, session: null, lastTo: null, sent: 0, ring: [] };
  if (!row || typeof row.ideas !== "string") return blank;
  let doc = null;
  try { doc = JSON.parse(row.ideas); } catch { doc = null; }
  if (!doc || typeof doc !== "object" || doc.v !== NOW_READ.v || doc.kind !== "now" || typeof doc.session !== "string" || !DAY.test(doc.session)) return blank;
  return {
    fingerprint: blank.fingerprint,
    session: doc.session,
    lastTo: finite(doc.lastTo) ? doc.lastTo : null,
    sent: Number.isSafeInteger(doc.sent) && doc.sent >= 0 ? doc.sent : 0,
    ring: (Array.isArray(doc.ring) ? doc.ring : []).filter((n) => validNow(n) && n.session === doc.session),
  };
}

function alertsOf(row) {
  if (!row || typeof row.payload !== "string") return { record: null, why: "no-alerts" };
  let record = null;
  try { record = JSON.parse(row.payload); } catch { record = null; }
  if (!record || typeof record !== "object" || !Array.isArray(record.rows)) return { record: null, why: "unreadable" };
  const session = typeof record.session === "string" && DAY.test(record.session) ? record.session : typeof row.session === "string" && DAY.test(row.session) ? row.session : null;
  const toMs = Number(row.read_at);
  if (session === null) return { record: null, why: "no-session" };
  if (!finite(toMs) || toMs <= 0) return { record: null, why: "no-read" };
  return { record, session, toMs };
}

function besideOf(row, live) {
  if (!row || typeof row.payload !== "string" || !(Math.abs(Number(row.read_at) - live.toMs) <= NOW_BESIDE_MS)) return null;
  try {
    const body = JSON.parse(row.payload);
    return body && typeof body === "object" && body.session === live.session ? body : null;
  } catch { return null; }
}

export function movesOf(body) {
  const at = body && Array.isArray(body.fields) ? body.fields.indexOf("chg") : -1;
  if (at < 0 || !body.rows || typeof body.rows !== "object") return null;
  const out = new Map();
  for (const [t, v] of Object.entries(body.rows)) if (Array.isArray(v) && finite(v[at])) out.set(t, v[at]);
  return out;
}

export function nowPlan(alertsRow, nowRow, { at, marketRow = null, stripsRow = null }) {
  const live = alertsOf(alertsRow);
  if (!live.record) return { act: false, why: live.why };
  const state = nowState(nowRow);
  const same = state.session === live.session;
  const open = sessionOpen(live.session);
  const fromMs = same && state.lastTo !== null ? state.lastTo : open;
  if (!finite(fromMs)) return { act: false, why: "no-open" };
  if (!(live.toMs > fromMs)) return { act: false, why: "no-new-read" };
  const last = same && state.ring.length ? state.ring[state.ring.length - 1] : null;
  const market = besideOf(marketRow, live), strips = besideOf(stripsRow, live);
  const facts = nowFacts(live.record, { fromMs, toMs: live.toMs, session: live.session, prev: last, tide: market && market.tide, moves: movesOf(strips) });
  const sent = same ? state.sent : 0;
  const due = nowDue(facts, last, { at: finite(at) ? Math.max(at, live.toMs) : live.toMs, sent });
  return { act: due.due, why: due.why, facts, state, same, sent };
}

export function noteFrom(facts, said, at, mode) {
  if (said && said.by === "model" && typeof said.text === "string" && said.text) {
    return nowNote(facts, { text: said.text, llm: true, model: said.model || null, guard: said.guard || null }, at);
  }
  const rule = ruleNow(facts);
  if (!rule) return null;
  const guard = said && typeof said.guard === "string" && said.guard ? said.guard : mode === "rule" ? "rule-mode" : "no-model";
  return nowNote(facts, { text: rule.text, llm: false, guard }, at);
}

export function nowWrite(plan, note) {
  const ring = ringOf(plan.same ? plan.state.ring : [], note, plan.facts.session);
  const doc = { v: NOW_READ.v, kind: "now", session: plan.facts.session, lastTo: plan.facts.toMs, sent: plan.sent + 1, ring };
  return {
    fingerprint: plan.facts.session + "|" + plan.facts.toMs,
    summary: note.text,
    ideas: JSON.stringify(doc),
    llm: note.llm ? 1 : 0,
    model: note.model,
    guard: note.guard,
    generatedAt: new Date(note.at).toISOString(),
    expect: plan.state.fingerprint ?? "",
  };
}

export async function nowReadTick(env, at, { say = null, now = Date.now } = {}) {
  const mode = nowMode(env);
  if (mode === "off") return { skipped: "off" };
  if (!env || !env.DB) return { skipped: "unconfigured" };
  const db = env.DB;
  const [alertsRes, nowRes, marketRes, stripsRes] = await db.batch(NOW_READ_SQL.map((sql) => db.prepare(sql)));
  const plan = nowPlan(firstRow(alertsRes), firstRow(nowRes), { at, marketRow: firstRow(marketRes), stripsRow: firstRow(stripsRes) });
  if (!plan.act) return { skipped: plan.why };
  let said = null;
  if (mode === "model" && typeof say === "function") {
    try { said = await say(plan.facts); } catch { said = { by: "rule", guard: "unreachable" }; }
  }
  const note = noteFrom(plan.facts, said, now(), mode);
  if (!note) return { skipped: "no-rule" };
  const w = nowWrite(plan, note);
  const res = await db.prepare(NOW_WRITE_SQL)
    .bind(NOW_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt, w.expect).run();
  const changed = !(res && res.meta && typeof res.meta.changes === "number") || res.meta.changes > 0;
  return { wrote: changed, by: note.llm ? "model" : "rule", n: plan.facts.n, why: plan.why, guard: note.guard };
}

export function debriefOfRow(row, label = (m) => m) {
  if (!row || typeof row.ideas !== "string") return null;
  let d = null;
  try { d = JSON.parse(row.ideas); } catch { return null; }
  if (!validDebrief(d) || typeof d.session !== "string" || !DAY.test(d.session)) return null;
  const model = d.by === "model" && typeof d.model === "string" && d.model ? d.model : null;
  return { session: d.session, by: d.by, text: d.text, record: d.record, at: finite(d.at) ? d.at : null, modelName: model ? label(model) : null };
}

export function nowBody(row, { mode, at, label = (m) => m, debrief = null }) {
  const base = { v: NOW_READ.v, mode, debrief: mode === "off" ? null : debriefOfRow(debrief, label) };
  if (mode === "off") return { ...base, status: "off", session: null, notes: [], sent: 0 };
  const state = nowState(row);
  const notes = state.ring.slice().reverse().map((n) => ({
    from: n.from, to: n.to, at: n.at, n: n.n, tickers: n.tickers, text: n.text, llm: n.llm,
    model: n.llm ? n.model : null, modelName: n.llm && n.model ? label(n.model) : null,
  }));
  if (!notes.length) return { ...base, status: "pending", session: state.session, notes: [], sent: state.sent, asOf: at };
  return { ...base, status: "ok", session: state.session, notes, sent: state.sent, asOf: at };
}

const nightUnread = (mode) => ({ v: 1, mode, status: "unavailable", why: "store", session: null, picks: [], show: false });

export async function readNowBody(env, { at = Date.now(), label, owner = false } = {}) {
  const mode = nowMode(env);
  const nm = nightMode(env);
  const night = nm !== "off";
  if (mode === "off" && !night) return { ...nowBody(null, { mode, at, label }), night: nightBody(null, { mode: nm, at, label }) };
  if (!env || !env.DB) {
    return { ...(mode === "off" ? nowBody(null, { mode, at, label }) : { v: NOW_READ.v, mode, status: "unavailable", why: "store", session: null, notes: [], sent: 0 }),
      night: night ? nightUnread(nm) : nightBody(null, { mode: nm, at, label }) };
  }
  const debriefOn = mode !== "off" && fallOpen(env, owner === true);
  const asked = [mode !== "off" ? "now" : null, debriefOn ? "debrief" : null, night ? "night" : null].filter(Boolean);
  const sql = { now: NOW_ROW_SQL, debrief: DEBRIEF_ROW_SQL, night: NIGHT_ROW_SQL };
  let got = null;
  try {
    const res = await env.DB.batch(asked.map((k) => env.DB.prepare(sql[k])));
    got = Object.fromEntries(asked.map((k, i) => [k, firstRow(res[i])]));
  } catch {
    return { ...(mode === "off" ? nowBody(null, { mode, at, label }) : { v: NOW_READ.v, mode, status: "unavailable", why: "store", session: null, notes: [], sent: 0, debrief: null }),
      night: night ? nightUnread(nm) : nightBody(null, { mode: nm, at, label }) };
  }
  const body = mode === "off" ? nowBody(null, { mode, at, label }) : nowBody(got.now || null, { mode, at, label, debrief: got.debrief || null });
  return { ...body, night: nightBody(night ? got.night || null : null, { mode: nm, at, label }) };
}
