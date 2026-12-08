import { NIGHT_READ, leadOf, nightFacts, nightMode, nightNote, nightPicks, realDay, ruleNight, validNight } from "../shared/flows-neuron-night.js";
import { nextSession } from "../shared/flows-calendar.js";
import { nextTradingDay, sessionOpen } from "../shared/flows-freshness.js";

export const NIGHT_SCOPE = "night";

export const NIGHT_PLAN_SQL = Object.freeze([
  "SELECT id, json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.generatedAt') AS built " +
    "FROM flows_payload WHERE id IN ('meta', 'board:long', 'board:short') AND json_valid(payload)",
  "SELECT fingerprint, ideas, generated_at FROM flows_neuron WHERE scope = 'night'",
]);

export const NIGHT_LOAD_SQL = Object.freeze([
  "SELECT payload FROM flows_payload WHERE id = 'board:long'",
  "SELECT payload FROM flows_payload WHERE id = 'board:short'",
  "SELECT payload FROM flows_payload WHERE id = 'universe'",
]);

export const NIGHT_ROW_SQL = "SELECT fingerprint, ideas, generated_at FROM flows_neuron WHERE scope = 'night'";

export const NIGHT_WRITE_SQL =
  "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) " +
  "VALUES ('night', ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(scope) DO UPDATE SET " +
  "version = excluded.version, fingerprint = excluded.fingerprint, summary = excluded.summary, ideas = excluded.ideas, " +
  "llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at " +
  "WHERE flows_neuron.fingerprint = ?";

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const rowsOf = (res) => (res && Array.isArray(res.results) ? res.results : []);
const firstRow = (res) => rowsOf(res)[0] || null;
const isoOk = (v) => typeof v === "string" && Number.isFinite(Date.parse(v));

export function untilOf(session) {
  if (!realDay(session)) return null;
  const next = nextSession(session) || nextTradingDay(session);
  const open = next ? sessionOpen(next) : NaN;
  return finite(open) ? open : null;
}

export function nightState(row) {
  const blank = { fingerprint: row && typeof row.fingerprint === "string" ? row.fingerprint : null, session: null, built: null, doc: null };
  if (!row || typeof row.ideas !== "string") return blank;
  let doc = null;
  try { doc = JSON.parse(row.ideas); } catch { doc = null; }
  if (!doc || typeof doc !== "object" || doc.v !== NIGHT_READ.v || doc.kind !== "night" || !realDay(doc.session)) return blank;
  const picks = (Array.isArray(doc.picks) ? doc.picks : []).filter(validNight);
  return { fingerprint: blank.fingerprint, session: doc.session, built: isoOk(doc.built) ? doc.built : null, doc: { ...doc, picks } };
}

export function nightPlan(planRows, nightRow, { at }) {
  const byId = new Map(planRows.filter((r) => r && typeof r.id === "string").map((r) => [r.id, r]));
  const meta = byId.get("meta"), long = byId.get("board:long"), short = byId.get("board:short");
  const session = meta && realDay(meta.session) ? meta.session : null;
  if (session === null) return { act: false, why: "no-nightly" };
  if (!long || !short || long.session !== session || short.session !== session) return { act: false, why: "boards-behind" };
  const built = [long.built, short.built].filter(isoOk).sort().pop() || null;
  if (built === null) return { act: false, why: "no-build" };
  const state = nightState(nightRow);
  if (state.session === session && state.built === built) return { act: false, why: "done" };
  const until = untilOf(session);
  if (until === null) return { act: false, why: "no-calendar" };
  if (!(finite(at) && at < until)) return { act: false, why: "late" };
  return { act: true, why: state.session === session ? "rebuilt" : "new", session, built, until, state };
}

const parsed = (row) => {
  if (!row || typeof row.payload !== "string") return null;
  try { return JSON.parse(row.payload); } catch { return null; }
};

export function noteFrom(facts, said, at, mode) {
  if (said && said.by === "model" && typeof said.text === "string" && said.text) {
    return nightNote(facts, { text: said.text, llm: true, model: said.model || null, guard: said.guard || null }, at);
  }
  const rule = ruleNight(facts);
  if (!rule) return null;
  const guard = said && typeof said.guard === "string" && said.guard ? said.guard : mode === "rule" ? "rule-mode" : "no-model";
  return nightNote(facts, { text: rule.text, llm: false, guard }, at);
}

export function nightWrite(plan, notes, at) {
  const lead = notes.length ? leadOf(notes) : null;
  const doc = { v: NIGHT_READ.v, kind: "night", session: plan.session, built: plan.built, until: plan.until, at, lead, picks: notes };
  const head = lead === null ? null : notes[lead];
  return {
    fingerprint: plan.session + "|" + plan.built,
    summary: head ? head.text : "",
    ideas: JSON.stringify(doc),
    llm: notes.some((n) => n.llm) ? 1 : 0,
    model: (notes.find((n) => n.llm) || {}).model || null,
    guard: notes.length ? notes.filter((n) => !n.llm).length + " of " + notes.length + " by rule" : "quiet",
    generatedAt: new Date(at).toISOString(),
    expect: plan.state.fingerprint ?? "",
  };
}

export async function nightReadTick(env, at, { say = null, now = Date.now } = {}) {
  const mode = nightMode(env);
  if (mode === "off") return { skipped: "off" };
  if (!env || !env.DB) return { skipped: "unconfigured" };
  const db = env.DB;
  const [planRes, nightRes] = await db.batch(NIGHT_PLAN_SQL.map((sql) => db.prepare(sql)));
  const plan = nightPlan(rowsOf(planRes), firstRow(nightRes), { at });
  if (!plan.act) return { skipped: plan.why };
  const [longRes, shortRes, uniRes] = await db.batch(NIGHT_LOAD_SQL.map((sql) => db.prepare(sql)));
  const long = parsed(firstRow(longRes)), short = parsed(firstRow(shortRes)), universe = parsed(firstRow(uniRes));
  const picks = nightPicks(long, short);
  if (picks === null) return { skipped: "unreadable" };
  if (!long || long.sessionDate !== plan.session) return { skipped: "boards-behind" };
  const facts = picks.map((p) => nightFacts(p, { session: plan.session, universe }));
  const said = mode === "model" && typeof say === "function"
    ? await Promise.all(facts.map((f) => Promise.resolve().then(() => say(f)).catch(() => ({ by: "rule", guard: "unreachable" }))))
    : facts.map(() => null);
  const stamp = now();
  const notes = facts.map((f, i) => noteFrom(f, said[i], stamp, mode)).filter(Boolean);
  const w = nightWrite(plan, notes, stamp);
  const res = await db.prepare(NIGHT_WRITE_SQL)
    .bind(NIGHT_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt, w.expect).run();
  const changed = !(res && res.meta && typeof res.meta.changes === "number") || res.meta.changes > 0;
  return { wrote: changed, why: plan.why, n: notes.length, model: notes.filter((n) => n.llm).length };
}

export function nightBody(row, { mode, at, label = (m) => m }) {
  if (mode === "off") return { v: NIGHT_READ.v, mode, status: "off", session: null, picks: [], show: false };
  const state = nightState(row);
  if (!state.doc) return { v: NIGHT_READ.v, mode, status: "pending", session: null, picks: [], show: false };
  const d = state.doc;
  const until = finite(d.until) ? d.until : untilOf(d.session);
  const picks = d.picks.map((n) => ({
    t: n.t, side: n.side, why: n.why === "climber" ? "climber" : "leader", r: n.r,
    r0: Number.isSafeInteger(n.r0) ? n.r0 : null, dr: Number.isSafeInteger(n.dr) ? n.dr : null, nw: n.nw === true,
    s: finite(n.s) ? n.s : null, text: n.text, llm: n.llm, model: n.llm ? n.model || null : null,
    modelName: n.llm && n.model ? label(n.model) : null,
  }));
  const lead = Number.isSafeInteger(d.lead) && d.lead >= 0 && d.lead < picks.length ? d.lead : picks.length ? 0 : null;
  const show = picks.length > 0 && finite(until) && finite(at) && at < until;
  return {
    v: NIGHT_READ.v, mode, status: picks.length ? "ok" : "quiet", session: d.session, built: d.built,
    at: finite(d.at) ? d.at : null, until: finite(until) ? until : null, show, lead, picks,
  };
}
