import { FALL_DAY, fallDayDoc, fallDayDue, fallDayFit, fallDayText, readFallDay } from "../shared/flows-fall-day.js";
import { fallMode, realDay } from "../shared/flows-fall.js";
import { RT_OBJECT_NAME, rtSwitches } from "../shared/flows-rt.js";

export const FALL_DAY_SQL = Object.freeze({
  held: "SELECT session FROM flows_fall_day WHERE session = ?",
  write: "INSERT OR IGNORE INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)",
  list: "SELECT session, written_at, n FROM flows_fall_day ORDER BY session DESC LIMIT ?",
  day: "SELECT session, written_at, n, payload FROM flows_fall_day WHERE session = ?",
  last: "SELECT session, written_at, n, payload FROM flows_fall_day ORDER BY session DESC LIMIT 1",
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

export async function fallDayTick(env, at, { clock = null, hub = hubFallDay } = {}) {
  if (fallMode(env) === "off") return { skipped: "off" };
  if (!env || !env.DB) return { skipped: "unconfigured" };
  const session = fallDayDue(at, clock);
  if (!session) return { skipped: "not-due" };
  const held = await env.DB.prepare(FALL_DAY_SQL.held).bind(session).first();
  if (held) return { skipped: "held", session };
  const got = await hub(env);
  if (!got) return { skipped: "no-hub", session };
  const doc = fallDayFit(fallDayDoc(got, session, at));
  if (!doc) return { skipped: "no-book", session };
  const text = fallDayText(doc);
  if (text === null) return { skipped: "too-large", session };
  const res = await env.DB.prepare(FALL_DAY_SQL.write).bind(session, at, doc.n, text).run();
  const wrote = !(res && res.meta && typeof res.meta.changes === "number") || res.meta.changes > 0;
  return { wrote, session, n: doc.n };
}

export async function readFallDays(env, { limit = FALL_DAY.listMax } = {}) {
  const res = await env.DB.prepare(FALL_DAY_SQL.list).bind(Math.max(1, Math.min(FALL_DAY.listMax, limit))).all();
  const rows = res && Array.isArray(res.results) ? res.results : [];
  return rows.filter((r) => r && realDay(r.session)).map((r) => ({ session: r.session, n: Number(r.n) || 0, writtenAt: new Date(Number(r.written_at)).toISOString() }));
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
