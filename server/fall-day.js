import { FALL_DAY, fallDayDoc, fallDayDue, fallDayFit, fallDayGates, fallDayText, readFallDay } from "../shared/flows-fall-day.js";
import { FALL_DEBRIEF, validDebrief } from "../shared/flows-fall-debrief.js";
import { FALL_REPEAT, repeatIndex } from "../shared/flows-fall-repeat.js";
import { fallMode, realDay } from "../shared/flows-fall.js";
import { RT_OBJECT_NAME, rtSwitches } from "../shared/flows-rt.js";

export const FALL_DAY_SQL = Object.freeze({
  held: "SELECT session FROM flows_fall_day WHERE session = ?",
  write: "INSERT OR IGNORE INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)",
  list: "SELECT session, written_at, n, CASE WHEN json_valid(payload) THEN json_extract(payload, '$.funnel') END AS funnel, " +
    "CASE WHEN json_valid(payload) THEN json_extract(payload, '$.levels') END AS levels FROM flows_fall_day ORDER BY session DESC LIMIT ?",
  day: "SELECT session, written_at, n, payload FROM flows_fall_day WHERE session = ?",
  last: "SELECT session, written_at, n, payload FROM flows_fall_day ORDER BY session DESC LIMIT 1",
  repeat: "SELECT session, payload FROM flows_fall_day ORDER BY session DESC LIMIT ?",
  debrief: "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) VALUES ('debrief', ?, ?, ?, ?, ?, ?, ?, ?) " +
    "ON CONFLICT(scope) DO UPDATE SET version = excluded.version, fingerprint = excluded.fingerprint, summary = excluded.summary, ideas = excluded.ideas, " +
    "llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at WHERE excluded.fingerprint >= flows_neuron.fingerprint",
});

export const FALL_HUB_MS = 4000;

export async function hubFallDay(env, { timeoutMs = FALL_HUB_MS } = {}) {
  const ns = env && env.PULSE;
  const sw = rtSwitches(env);
  if (!ns || typeof ns.get !== "function" || typeof ns.idFromName !== "function" || sw.mode !== "on") return null;
  let timer = null;
  try {
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("late")), timeoutMs); });
    late.catch(() => {});
    const stub = ns.get(ns.idFromName(RT_OBJECT_NAME), sw.hint ? { locationHint: sw.hint } : undefined);
    const res = await Promise.race([stub.fetch(new Request("https://pulse.internal/fallday", { method: "GET" })), late]);
    if (!res || !res.ok) return null;
    const body = await Promise.race([res.json(), late]);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export function debriefRow(session, d) {
  if (!validDebrief(d)) return null;
  const at = Number.isFinite(d.at) ? d.at : null;
  return [FALL_DEBRIEF.v, session, d.text, JSON.stringify({ v: FALL_DEBRIEF.v, session, by: d.by, text: d.text, record: d.record, at, model: d.model }),
    d.by === "model" ? 1 : 0, d.model, d.guard, new Date(at === null ? 0 : at).toISOString()];
}

export async function fallDayTick(env, at, { clock = null, hub = hubFallDay, debrief = null } = {}) {
  if (fallMode(env) === "off") return { skipped: "off" };
  if (!env || !env.DB) return { skipped: "unconfigured" };
  const session = fallDayDue(at, clock);
  if (!session) return { skipped: "not-due" };
  const held = await env.DB.prepare(FALL_DAY_SQL.held).bind(session).first();
  if (held) return { skipped: "held", session };
  const got = await hub(env);
  if (!got) return { skipped: "no-hub", session };
  const built = fallDayDoc(got, session, at);
  if (!built) return { skipped: "no-book", session };
  let brief = null;
  if (typeof debrief === "function") {
    try { brief = await debrief(built); } catch { brief = null; }
  }
  const doc = fallDayFit(validDebrief(brief) ? { ...built, debrief: brief } : built);
  if (!doc) return { skipped: "no-book", session };
  const text = fallDayText(doc);
  if (text === null) return { skipped: "too-large", session };
  const row = debriefRow(session, doc.debrief);
  const writes = [env.DB.prepare(FALL_DAY_SQL.write).bind(session, at, doc.n, text)];
  if (row) writes.push(env.DB.prepare(FALL_DAY_SQL.debrief).bind(...row));
  const [res] = await env.DB.batch(writes);
  const wrote = !(res && res.meta && typeof res.meta.changes === "number") || res.meta.changes > 0;
  return { wrote, session, n: doc.n, debrief: row ? doc.debrief.by : null };
}

export async function readFallDays(env, { limit = FALL_DAY.listMax } = {}) {
  const res = await env.DB.prepare(FALL_DAY_SQL.list).bind(Math.max(1, Math.min(FALL_DAY.listMax, limit))).all();
  const rows = res && Array.isArray(res.results) ? res.results : [];
  return rows.filter((r) => r && realDay(r.session)).map((r) => ({ session: r.session, n: Number(r.n) || 0, writtenAt: new Date(Number(r.written_at)).toISOString(), ...fallDayGates(r.funnel, r.levels) }));
}

export async function readFallDayDoc(env, session) {
  if (!realDay(session)) return null;
  const row = await env.DB.prepare(FALL_DAY_SQL.day).bind(session).first();
  if (!row) return { v: FALL_DAY.v, session, status: "absent", why: "not-kept" };
  const doc = typeof row.payload === "string" ? readFallDay(row.payload, session) : null;
  return doc ? { ...doc, status: "ok" } : { v: FALL_DAY.v, session, status: "unavailable", why: "unreadable" };
}

export async function readFallDayLast(env) {
  const row = await env.DB.prepare(FALL_DAY_SQL.last).first();
  return row && typeof row.payload === "string" && realDay(row.session) ? readFallDay(row.payload, row.session) : null;
}

export async function readFallRepeat(env) {
  const res = await env.DB.prepare(FALL_DAY_SQL.repeat).bind(FALL_REPEAT.sessions).all();
  const rows = res && Array.isArray(res.results) ? res.results : [];
  const days = [];
  for (const r of rows) {
    if (!r || !realDay(r.session) || typeof r.payload !== "string") continue;
    const doc = readFallDay(r.payload, r.session);
    if (doc) days.push({ session: doc.session, cut: doc.cut, clusters: doc.clusters.map((c) => ({ t: c && c.t, r: c && c.r })) });
  }
  return repeatIndex(days);
}
