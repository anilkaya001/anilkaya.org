import { relationsOf } from "../shared/flows-relations.js";
import { readLive } from "../shared/flows-live-worker.js";
import { readNowBody } from "./neuron-now.js";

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

export async function askToolData(env, keys, { read, label } = {}) {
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
  const vals = await Promise.all(jobs.map(([, p]) => p));
  return Object.fromEntries(jobs.map(([k], i) => [k, vals[i]]));
}
