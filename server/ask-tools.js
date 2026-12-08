import { relationsOf } from "../shared/flows-relations.js";
import { readLive } from "../shared/flows-live-worker.js";
import { readNowBody } from "./neuron-now.js";
import { RT_OBJECT_NAME, rtSwitches } from "../shared/flows-rt.js";
import { fallDayRows } from "../shared/flows-fall-day.js";
import { readFallDayDoc, readFallDayLast } from "./fall-day.js";
import { withOutcomes } from "./fall-out.js";
import { easternDay } from "../shared/flows-freshness.js";

export const FALL_READ_MS = 1500;

const parse = (text) => {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
};

async function alertsRecord(env, read) {
  const live = env && env.DB ? await readLive(env.DB, "live:alerts").catch(() => null) : null;
  const doc = live ? parse(live.payload) : null;
  if (doc && Array.isArray(doc.rows)) return doc;
  const stored = await read(env, "flowalerts").catch(() => null);
  const night = stored ? parse(stored.payload) : null;
  return night && Array.isArray(night.rows) ? night : null;
}

async function fallKept(env, day) {
  if (!env || !env.DB) return null;
  try {
    const raw = day ? await readFallDayDoc(env, day) : await readFallDayLast(env);
    if (!raw || raw.status === "absent" || raw.status === "unavailable") return null;
    const doc = await withOutcomes(env, { ...raw, status: "ok" });
    return { status: "ok", session: doc.session, rows: fallDayRows(doc), kept: true, debrief: doc.debrief && typeof doc.debrief === "object" ? doc.debrief : null };
  } catch {
    return null;
  }
}

export async function fallRows(env, { open = false, timeoutMs = FALL_READ_MS, day = null } = {}) {
  if (!open) return { status: "closed" };
  if (day) {
    const kept = await fallKept(env, day);
    if (kept) return kept;
    const now = await fallLive(env, timeoutMs);
    return now.status === "ok" && now.session === day ? now : { status: "absent", session: day };
  }
  const now = await fallLive(env, timeoutMs);
  if (now.status === "ok") return now;
  return (await fallKept(env, null)) || now;
}

async function fallLive(env, timeoutMs) {
  const ns = env && env.PULSE;
  const sw = rtSwitches(env);
  if (!ns || typeof ns.get !== "function" || sw.mode !== "on") return { status: "unavailable" };
  let timer = null;
  try {
    const stub = ns.get(ns.idFromName(RT_OBJECT_NAME), sw.hint ? { locationHint: sw.hint } : undefined);
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("late")), timeoutMs); });
    late.catch(() => {});
    const res = await Promise.race([stub.fetch(new Request("https://pulse.internal/snap?k=wn", { method: "GET" })), late]);
    if (!res || !res.ok) return { status: "unavailable" };
    const frames = await Promise.race([res.json(), late]);
    const f = Array.isArray(frames) ? frames.find((x) => x && x.k === "wn") : null;
    if (!f || !Array.isArray(f.rows)) return { status: "unavailable" };
    const session = f.meta && typeof f.meta.session === "string" ? f.meta.session : (f.rows.find((r) => r && typeof r.session === "string") || {}).session || null;
    return { status: "ok", session, rows: f.rows };
  } catch {
    return { status: "unavailable" };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export async function askToolData(env, keys, { read, label, fallOpen = false, fallDay = null, ledger = null, now = Date.now() } = {}) {
  const want = new Set(Array.isArray(keys) ? keys : []);
  const jobs = [];
  if (want.has("alerts")) jobs.push(["alerts", alertsRecord(env, read)]);
  if (want.has("universe")) jobs.push(["universe", read(env, "universe").then((s) => (s ? parse(s.payload) : null), () => null)]);
  if (want.has("relations")) {
    jobs.push(["relations", read(env, "relations").then((s) => {
      const p = s ? parse(s.payload) : null;
      return p ? (t) => relationsOf(p, t) : null;
    }, () => null)]);
  }
  if (want.has("neuron")) jobs.push(["neuron", readNowBody(env, { label }).catch(() => null)]);
  if (want.has("waterfall")) jobs.push(["waterfall", fallRows(env, { open: fallOpen, day: fallDay })]);
  if (want.has("events")) jobs.push(["events", read(env, "events").then((s) => (s ? parse(s.payload) : null), () => null)]);
  if (want.has("ledger")) jobs.push(["ledger", typeof ledger === "function" ? Promise.resolve().then(() => ledger(env, now)).catch(() => null) : Promise.resolve(null)]);
  const vals = await Promise.all(jobs.map(([, p]) => p));
  const out = Object.fromEntries(jobs.map(([k], i) => [k, vals[i]]));
  if (want.has("events")) Object.assign(out, { now, today: easternDay(now) });
  return out;
}
