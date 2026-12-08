import { FALL_OUT, attachOutcomes, fallOutDoc, fallOutDue, fallOutText, fallRecord, readFallOut, universeCloses } from "../shared/flows-fall-out.js";
import { readFallDay } from "../shared/flows-fall-day.js";
import { fallMode, realDay } from "../shared/flows-fall.js";

export const FALL_OUT_SQL = Object.freeze({
  universe: "SELECT json_extract(payload, '$.sessionDate') AS session FROM flows_payload WHERE id = 'universe' AND json_valid(payload)",
  cols: "SELECT json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.t') AS t, json_extract(payload, '$.cols.px') AS px, " +
    "json_extract(payload, '$.cols.sig') AS sig, json_extract(payload, '$.units') AS units FROM flows_payload WHERE id = 'universe' AND json_valid(payload)",
  kept: "SELECT session FROM flows_fall_day ORDER BY session DESC LIMIT ?",
  held: "SELECT session, h FROM flows_fall_out WHERE session >= ?",
  day: "SELECT session, payload FROM flows_fall_day WHERE session = ?",
  write: "INSERT OR IGNORE INTO flows_fall_out (session, h, at, written_at, n, stats, payload) VALUES (?, ?, ?, ?, ?, ?, ?)",
  record: "SELECT session, h, stats FROM flows_fall_out ORDER BY session DESC, h ASC LIMIT ?",
  outs: "SELECT h, payload FROM flows_fall_out WHERE session = ?",
});

const parse = (text, fallback) => {
  if (typeof text !== "string") return fallback;
  try { return JSON.parse(text); } catch { return fallback; }
};

const rowsOf = (res) => (res && Array.isArray(res.results) ? res.results : []);

export async function fallOutTick(env, at, { clock = null } = {}) {
  if (fallMode(env) === "off") return { skipped: "off" };
  if (!env || !env.DB) return { skipped: "unconfigured" };
  const db = env.DB;
  const [u, kept] = await db.batch([db.prepare(FALL_OUT_SQL.universe), db.prepare(FALL_OUT_SQL.kept).bind(FALL_OUT.lookBack)]);
  const U = rowsOf(u)[0] ? rowsOf(u)[0].session : null;
  if (!realDay(U)) return { skipped: "no-universe" };
  const due = fallOutDue(rowsOf(kept).map((r) => r.session), U);
  if (!due.length) return { skipped: "nothing-due", at: U };
  const oldest = due.map((d) => d[0]).sort()[0];
  const held = new Set(rowsOf(await db.prepare(FALL_OUT_SQL.held).bind(oldest).all()).map((r) => r.session + "|" + r.h));
  const todo = due.filter(([d, h]) => !held.has(d + "|" + h));
  if (!todo.length) return { skipped: "held", at: U };
  const [cols, ...days] = await db.batch([db.prepare(FALL_OUT_SQL.cols), ...todo.map(([d]) => db.prepare(FALL_OUT_SQL.day).bind(d))]);
  const c = rowsOf(cols)[0];
  const uni = c ? universeCloses({ session: c.session, t: parse(c.t, null), px: parse(c.px, null), sig: parse(c.sig, null), units: parse(c.units, null) }) : null;
  if (!uni || uni.session !== U) return { skipped: "universe-moved", at: U };
  const writes = [];
  const wrote = [];
  todo.forEach(([d, h], i) => {
    const row = rowsOf(days[i])[0];
    const day = row && typeof row.payload === "string" ? readFallDay(row.payload, d) : null;
    const doc = day ? fallOutDoc(day, uni, { h, at: U, writtenAt: at, clock }) : null;
    const text = fallOutText(doc);
    if (!text) return;
    writes.push(db.prepare(FALL_OUT_SQL.write).bind(d, h, U, at, doc.n, JSON.stringify(doc.stats), text));
    wrote.push(d + "+" + h);
  });
  if (writes.length) await db.batch(writes);
  return { wrote, at: U };
}

export async function readFallRecord(env, { rows = FALL_OUT.recordRows } = {}) {
  const res = await env.DB.prepare(FALL_OUT_SQL.record).bind(Math.max(1, Math.min(FALL_OUT.recordRows, rows))).all();
  return fallRecord(rowsOf(res).map((r) => ({ session: r.session, h: Number(r.h), stats: parse(r.stats, null) })));
}

export async function readFallOuts(env, session) {
  if (!realDay(session)) return [];
  const res = await env.DB.prepare(FALL_OUT_SQL.outs).bind(session).all();
  return rowsOf(res).map((r) => (typeof r.payload === "string" ? readFallOut(r.payload, session) : null)).filter(Boolean);
}

export async function withOutcomes(env, doc) {
  if (!doc || doc.status !== "ok" || !realDay(doc.session)) return doc;
  try {
    return attachOutcomes(doc, await readFallOuts(env, doc.session));
  } catch {
    return { ...doc, outH: null };
  }
}
