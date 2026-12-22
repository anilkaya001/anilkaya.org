import { applyMarketTruth, marketTruth } from "../shared/flows-market-ask.js";
import { MARKET_READING, marketFallback, storedMarket } from "../shared/flows-market-reading.js";
import { dayOnSaid, marketReady } from "../shared/flows-market-dossier.js";
import { heldThemes } from "../shared/flows-market-themes.js";
import { liveMarket } from "../shared/flows-market-live.js";
import { marketMode } from "../shared/flows-market-mount.js";
import { isSession, sessionsBetween } from "../shared/flows-calendar.js";
import { weekdaySaid } from "../shared/flows-day-story.js";
import { easternDay, expectedNightlySession, sessionClose, sessionOpen } from "../shared/flows-freshness.js";
import { MARKET_DOSSIER_SQL, MARKET_STAMP_SQL } from "./store.js";

export { marketMode };
export const MARKET_SHARE = 0.7;
const MARKET_SLOTS = Object.freeze({ midMinute: 17 * 60, midWidth: 30, afterClose: 10, closeWidth: 90, every: 30 });

const ORDER = Object.freeze({ mid: 1, close: 2, night: 3 });
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MINUTE = 60000;
const LIVE_IDS = Object.freeze({ strips: "live:strips", market: "live:market", vol: "live:vol", breadth: "live:breadth", alerts: "live:alerts", funds: "live:funds" });

const MARKET_ROW_SQL = "SELECT version, fingerprint, ideas, llm, model, guard, generated_at FROM flows_neuron WHERE scope = 'market'";
export const readMarketRow = (env) => env.DB.prepare(MARKET_ROW_SQL).first();

const MARKET_PLAN_SQL = Object.freeze([
  MARKET_STAMP_SQL,
  "SELECT fingerprint, version, generated_at FROM flows_neuron WHERE scope = 'market'",
]);

const MARKET_LIVE_SQL = "SELECT id, payload FROM flows_live WHERE id IN (" + Object.values(LIVE_IDS).map((id) => "'" + id + "'").join(", ") + ")";

const MARKET_WRITE_SQL =
  "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) " +
  "VALUES ('market', ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(scope) DO UPDATE SET " +
  "version = excluded.version, fingerprint = excluded.fingerprint, summary = excluded.summary, ideas = excluded.ideas, " +
  "llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at " +
  "WHERE flows_neuron.fingerprint = ?";

export const MARKET_FAILED_SQL =
  "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) " +
  "VALUES ('gen:market', ?, ?, '', '{}', 0, ?, ?, ?) ON CONFLICT(scope) DO UPDATE SET " +
  "version = excluded.version, fingerprint = excluded.fingerprint, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at";

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const rowsOf = (res) => (res && Array.isArray(res.results) ? res.results : []);
const realDay = (d) => typeof d === "string" && DAY.test(d);
const parse = (text) => { if (typeof text !== "string") return null; try { return JSON.parse(text); } catch { return null; } };

export function slotAt(at) {
  if (!finite(at)) return null;
  const day = easternDay(at);
  if (isSession(day) !== true) return null;
  const open = Number(sessionOpen(day)), close = Number(sessionClose(day)), mid = Date.parse(day + "T00:00:00.000Z") + MARKET_SLOTS.midMinute * MINUTE;
  if (at >= close + MARKET_SLOTS.afterClose * MINUTE && at < close + (MARKET_SLOTS.afterClose + MARKET_SLOTS.closeWidth) * MINUTE) return { session: day, slot: "close" };
  if (mid > open && mid < close && at >= mid && at < mid + MARKET_SLOTS.midWidth * MINUTE) return { session: day, slot: "mid" };
  return null;
}

const comesAgain = (at) => { const next = slotAt(at + MARKET_SLOTS.every * MINUTE); return next !== null && next.slot === "close"; };

export const rankOf = (session, slot) => session + "|" + ORDER[slot];

export function keyOf(fingerprint) {
  const [session, order, built = "", print = ""] = String(fingerprint || "").split("|");
  return realDay(session) && ["1", "2", "3"].includes(order) ? { rank: session + "|" + order, built, print } : null;
}

export function marketPlan(stamp, row, at) {
  const night = stamp && realDay(stamp.session) ? { session: stamp.session, slot: "night", built: String(stamp.built || ""), print: String(stamp.print || "") } : null, live = slotAt(at);
  if (!night) return { act: false, why: "no-dossier" };
  const next = live && night.session < live.session ? { ...live, built: "", print: "" } : night;
  const rank = rankOf(next.session, next.slot), held = keyOf(row && row.fingerprint), same = Number(row && row.version) === MARKET_READING.v;
  if (held && held.rank > rank) return { act: false, why: "newer-held" };
  if (held && held.rank === rank && same && (next.slot !== "night" || (held.built === next.built && held.print === next.print))) return { act: false, why: "done" };
  return { act: true, ...next, rank, expect: row && typeof row.fingerprint === "string" ? row.fingerprint : "" };
}

function marketRecord(reading, { model = null, guard = null, at }) {
  return { summary: reading.thesis.text, ideas: JSON.stringify(reading), llm: reading.by === "model" ? 1 : 0, model, guard, generatedAt: new Date(at).toISOString() };
}

export async function marketReadTick(env, at, { say = null, judge = null, now = Date.now } = {}) {
  const mode = marketMode(env);
  if (mode === "off") return { skipped: "off" };
  if (!env || !env.DB) return { skipped: "unconfigured" };
  const db = env.DB, [stampRes, rowRes] = await db.batch(MARKET_PLAN_SQL.map((sql) => db.prepare(sql)));
  const plan = marketPlan(rowsOf(stampRes)[0] || null, rowsOf(rowRes)[0] || null, at);
  if (!plan.act) return { skipped: plan.why };
  const wanted = [MARKET_DOSSIER_SQL, ...(plan.slot === "night" ? [] : [MARKET_LIVE_SQL])], [nightRes, liveRes] = await db.batch(wanted.map((sql) => db.prepare(sql)));
  const night = parse((rowsOf(nightRes)[0] || {}).payload);
  if (!marketReady(night)) return { skipped: "unreadable" };
  let dossier = night;
  if (plan.slot !== "night") {
    const by = new Map(rowsOf(liveRes).map((r) => [r.id, r.payload])), rows = Object.fromEntries(Object.entries(LIVE_IDS).map(([name, id]) => [name, parse(by.get(id))]));
    dossier = liveMarket(night, rows, { session: plan.session, slot: plan.slot, now: at, generatedAt: new Date(at).toISOString() });
    if (!dossier) return { skipped: "thin" };
    if (plan.slot === "close" && dossier.late && comesAgain(at)) return { skipped: "late", late: dossier.late };
  } else if (night.session !== plan.session) return { skipped: "moved" };
  const held = heldThemes(dossier), code = marketFallback(dossier, held), fingerprint = [plan.rank, plan.slot === "night" ? plan.built : dossier.generatedAt, dossier.print].join("|");
  const write = (reading, extra, expect) => {
    const w = marketRecord(reading, { ...extra, at: now() });
    return db.prepare(MARKET_WRITE_SQL).bind(MARKET_READING.v, fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt, expect).run();
  };
  const asks = mode === "model" && typeof say === "function" && typeof judge === "function";
  const first = await write(code, { guard: mode === "rule" ? "rule-mode" : !held.length ? "no-theme" : asks ? "code-first" : "no-judge" }, plan.expect);
  if (first && first.meta && first.meta.changes === 0) return { skipped: "raced" };
  const done = { wrote: true, slot: plan.slot, session: plan.session, theme: code.thesis.theme, model: false };
  if (!asks || !held.length) return done;
  let said = null;
  try { said = await say(dossier, held, judge); } catch { said = { ok: false, guard: "unreachable" }; }
  if (!said || !said.ok || !said.reading) {
    await db.prepare(MARKET_FAILED_SQL).bind(MARKET_READING.v, fingerprint, (said && said.model) || null, (said && said.guard) || "unreachable", new Date(now()).toISOString()).run();
    return { ...done, guard: (said && said.guard) || "unreachable" };
  }
  await write({ ...said.reading, ...(finite(said.neurons) ? { neurons: said.neurons } : {}), judged: said.judged === true }, { model: said.model || null, guard: said.guard || null }, fingerprint);
  return { ...done, model: true };
}

export async function judgeMarket(verdict, dossier, decide) {
  const mute = { ok: false, reading: null, refused: [{ section: "reply", why: "unjudged", detail: "" }], judged: false };
  if (typeof decide !== "function") return mute;
  const request = marketTruth(verdict.reading, dossier);
  if (!request) return mute;
  let said = null;
  try { said = await decide({ surface: "truth", state: request.state, questions: request.questions }); } catch { return mute; }
  if (!said || said.ok !== true || !said.answers) return mute;
  const out = applyMarketTruth(verdict, request, said.answers, dossier);
  return out.read === request.where.length ? { ok: out.ok, reading: out.reading, refused: out.refused, judged: true } : mute;
}

const figuresOf = (day, from) => { const far = sessionsBetween(day, from); return far !== null && far <= 4 ? weekdaySaid(day) + "'s figures" : "the figures of " + dayOnSaid(day); };

export function behindOf(reading, at) {
  const due = finite(at) ? expectedNightlySession(at) : null;
  if (!due || reading.session > due || (reading.session === due && reading.slot === "night")) return null;
  const night = "The night run of " + weekdaySaid(due) + " has not finished";
  return { session: due, text: reading.session === due ? night + "; this was read live." : night + ". These are " + figuresOf(reading.session, due) + "." };
}

export function marketBody(row, { mode, label = (m) => m, now = null } = {}) {
  if (mode === "off") return { v: MARKET_READING.v, status: "off", reading: null };
  const reading = row ? storedMarket(parse(row.ideas)) : null;
  if (!reading) return { v: MARKET_READING.v, status: "pending", reading: null };
  const model = reading.by === "model" && typeof row.model === "string" ? row.model : null, at = Date.parse(row.generated_at), behind = behindOf(reading, now);
  return { v: MARKET_READING.v, status: "ok", at: Number.isFinite(at) ? at : null, ...(behind ? { behind } : {}), reading: { ...reading, model, modelName: model ? label(model) : null } };
}
