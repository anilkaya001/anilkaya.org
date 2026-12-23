import { relationsOf } from "../shared/flows-relations.js";
import { readLive } from "../shared/flows-live-worker.js";
import { readNowBody } from "./neuron-now.js";
import { RT_OBJECT_NAME, rtSwitches } from "../shared/flows-rt.js";
import { fallDayRows } from "../shared/flows-fall-day.js";
import { readFallDayDoc, readFallDayLast } from "./fall-day.js";
import { withOutcomes } from "./fall-out.js";
import { easternDay } from "../shared/flows-freshness.js";
import { pagePlan, pointsAtPage, runTools, toolKeys } from "../shared/flows-ask-tools.js";
import { fitted, planOfRead, unionCalls } from "../shared/flows-ask-plan.js";
import { levelsOf } from "../shared/flows-ask-names.js";
import { WALL_SAID } from "../shared/flows-ask-row.js";

export const FALL_READ_MS = 1500;

const parse = (text) => {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
};

async function alertsRecord(env, read, live) {
  const row = env && env.DB ? await live("live:alerts").catch(() => null) : null;
  const doc = row ? parse(row.payload) : null;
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

const splitEngine = (card) => Boolean(card) && Boolean(card.engine) && card.engine.status === "split";

async function readCards(env, ids, readMany) {
  const got = typeof readMany === "function" ? await readMany(env, ids).catch(() => null) : null;
  if (!got) return new Map();
  const doc = (id) => { const row = got.get(id); return row ? parse(row.payload) : null; }, asked = new Set(ids), cards = new Map();
  for (const id of ids) {
    const t = id.slice(id.indexOf(":") + 1);
    if (!cards.has(t)) cards.set(t, { ...(asked.has("card:" + t) ? { card: doc("card:" + t) } : {}), ...(asked.has("card-x:" + t) ? { cardX: doc("card-x:" + t) } : {}) });
  }
  const owed = [...cards].filter(([, c]) => splitEngine(c.card) && !c.cardX).map(([t]) => "card-x:" + t);
  const more = owed.length ? await readMany(env, owed).catch(() => null) : null;
  for (const [t, c] of cards) {
    if (!splitEngine(c.card)) continue;
    const x = c.cardX || (more && more.get("card-x:" + t) ? parse(more.get("card-x:" + t).payload) : null);
    c.card.engine = x && x.sessionDate === c.card.sessionDate && x.engine && typeof x.engine === "object" ? x.engine : null;
  }
  return cards;
}

const QUOTES = "quotes:";

async function readQuotes(env, ids, readMany) {
  const got = typeof readMany === "function" ? await readMany(env, ids).catch(() => null) : null, out = new Map();
  for (const id of ids) { const row = got ? got.get(id) : null, doc = row ? parse(row.payload) : null; if (doc) out.set(id.slice(QUOTES.length), doc); }
  return out;
}

export async function askToolData(env, keys, { read, readMany = null, label, fallOpen = false, fallDay = null, ledger = null, names = null, now = Date.now(), live = (id) => readLive(env.DB, id) } = {}) {
  const want = new Set(Array.isArray(keys) ? keys : []);
  const jobs = [];
  const ids = [...want].filter((k) => k.startsWith("card:") || k.startsWith("card-x:"));
  if (ids.length) jobs.push(["cards", readCards(env, ids, readMany)]);
  const quoted = [...want].filter((k) => k.startsWith(QUOTES));
  if (quoted.length) jobs.push(["quotes", readQuotes(env, quoted, readMany)]);
  const boards = ["long", "short"].filter((side) => want.has("board:" + side));
  if (boards.length) jobs.push(["boards", Promise.all(boards.map((side) => read(env, "board:" + side).then((s) => [side, s ? parse(s.payload) : null], () => [side, null]))).then((all) => new Map(all))]);
  for (const k of ["strips", "market", "breadth"]) if (want.has(k)) jobs.push([k, env && env.DB ? live("live:" + k).then((s) => (s ? parse(s.payload) : null), () => null) : Promise.resolve(null)]);
  if (want.has("alerts")) jobs.push(["alerts", alertsRecord(env, read, live)]);
  if (want.has("universe")) jobs.push(["universe", read(env, "universe").then((s) => (s ? parse(s.payload) : null), () => null)]);
  if (want.has("relations")) {
    jobs.push(["relations", read(env, "relations").then((s) => {
      const p = s ? parse(s.payload) : null;
      return p ? (t) => relationsOf(p, t) : null;
    }, () => null)]);
  }
  if (want.has("neuron")) jobs.push(["neuron", readNowBody(env, { label }).catch(() => null)]);
  if (want.has("waterfall")) jobs.push(["waterfall", fallRows(env, { open: fallOpen, day: fallDay })]);
  if (want.has("night")) jobs.push(["night", read(env, "market").then((s) => (s ? parse(s.payload) : null), () => null)]);
  if (want.has("macro")) jobs.push(["macro", read(env, "macro").then((s) => (s ? parse(s.payload) : null), () => null)]);
  if (want.has("events")) jobs.push(["events", read(env, "events").then((s) => (s ? parse(s.payload) : null), () => null)]);
  if (want.has("ledger")) jobs.push(["ledger", typeof ledger === "function" ? Promise.resolve().then(() => ledger(env, now)).catch(() => null) : Promise.resolve(null)]);
  const vals = await Promise.all(jobs.map(([, p]) => p));
  const out = { now, today: easternDay(now), ...Object.fromEntries(jobs.map(([k], i) => [k, vals[i]])) };
  if (names) out.names = names;
  return out;
}

const joined = (a, b, k) => (a[k] || b[k] ? { [k]: new Map([...(a[k] || []), ...(b[k] || [])]) } : {});
const byField = (a, b, k) => {
  if (!a[k] || !b[k]) return a[k] || b[k] ? { [k]: a[k] || b[k] } : {};
  const out = new Map(a[k]);
  for (const [t, doc] of b[k]) out.set(t, { ...out.get(t), ...doc });
  return { [k]: out };
};
export const merged = (a, b) => ({ ...a, ...b, ...byField(a, b, "cards"), ...joined(a, b, "boards"), ...joined(a, b, "quotes") });

function placed(c, data) {
  if (!c.at) return c;
  const held = data.cards && data.cards.get(c.ticker), card = held && held.card, v = card && card.panels ? levelsOf(card)[c.at] : undefined;
  return typeof v === "number" ? { ...c, price: v } : { ...c, lost: c.ticker + " has no stored level for " + WALL_SAID[c.at] + "." };
}

function held(calls, data) {
  const two = calls.filter((c) => c.name === "board" && c.ticker && !c.lost);
  if (two.length < 2) return calls;
  const off = (c) => { const v = runTools([c], data).views[0]; return v && v.t === c.ticker ? 0 : 1; }, order = two.map((c) => [off(c), c]).sort((a, b) => a[0] - b[0]);
  return calls.map((c) => (two.includes(c) ? order.shift()[1] : c));
}

export async function lookUp({ question, read, subject = null, page = null, names, plan = null, gather, step = null, signal = null }) {
  const pointed = Boolean(page && page.sel), gone = () => Boolean(signal && signal.aborted), done = new Set(), out = { ran: [], facts: [], silences: [], views: [], lead: [] }, seen = new Set();
  const own = pointed ? { lead: [], beside: [], calls: [] } : planOfRead(read, names), here = pointed || pointsAtPage(question) || !own.calls.length ? pagePlan(question, subject, names, page) : [];
  let data = {};
  const answers = (calls) => [...new Set(calls.map((c) => placed(c, data)).map((c) => { if (c.lost) return c.lost; const got = runTools([c], data); return got.views.length ? got.views[0].line : got.silences.length ? got.silences[0].say : null; }).filter(Boolean))];
  const run = async (calls, first = false) => {
    if (!calls.length || gone()) return;
    const keys = toolKeys(calls).filter((k) => !done.has(k));
    keys.forEach((k) => done.add(k));
    if (keys.length) data = merged(data, await gather(keys));
    if (gone()) return;
    const sure = held(calls.map((c) => placed(c, data)), data), got = runTools(sure.filter((c) => !c.lost), pointed ? { ...data, sel: page.sel } : data);
    got.silences.unshift(...sure.filter((c) => c.lost).map((c) => c.lost));
    for (const c of sure) if (c.at && !c.lost) for (const v of got.views) if (v.kind === "odds" && v.read && v.read.t === c.ticker) v.read.at = c.price;
    for (const f of got.facts) if (!seen.has(f.id)) { seen.add(f.id); out.facts.push(f); }
    out.ran.push(...got.ran);
    out.silences.push(...got.silences);
    out.views.push(...got.views);
    if (first && own.lead.length) out.lead = answers(held(own.lead, data)).slice(0, 3);
    if (step && (got.views.length || got.silences.length) && !gone()) step({ views: got.views, facts: got.facts, ran: got.ran, silences: got.silences, ...(first ? { lead: out.lead } : {}) });
  };
  if (read.stop && !pointed) { if (read.stop.fund) await run([{ name: "name", ticker: read.stop.fund }]); return { by: "site", guard: null, stop: read.stop, also: [], ...out }; }
  const whole = read.whole && own.calls.length > 0, first = whole ? own.calls : own.calls.length ? unionCalls([own.lead, own.beside.slice(0, 1)]) : here;
  if (whole || !plan || (here.length && !own.calls.length)) { await run(first, true); return { by: "site", guard: null, also: [], ...out }; }
  const planning = plan().catch(() => ({ plan: null, guard: "unreachable" }));
  await run(first, true);
  const chosen = gone() ? { plan: null, guard: "closed" } : await planning, more = chosen.plan ? fitted(chosen.plan.filter((c) => names.includes(c.name)), read, { subject, taken: first }) : [];
  await run(more);
  return { by: more.length ? "model" : "site", guard: chosen.guard || null, also: more, ...out };
}
