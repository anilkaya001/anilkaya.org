import { AI_HOLD, AI_SPEND_UNRECORDED, AI_WORST_RATES, holdVerdict, spendShape } from "../shared/flows-ai.js";

const LIVE = "day = ?2 AND at > ?6";

export const HOLD_SQL =
  "INSERT INTO flows_ai_hold (id, day, model, milli, at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE " +
  "?4 + coalesce((SELECT sum(milli) FROM flows_ai_meter WHERE day = ?2), 0) + " +
  "coalesce((SELECT sum(milli) FROM flows_ai_hold WHERE " + LIVE + "), 0) + " +
  "coalesce((SELECT CAST((tokens_in * ?7 + tokens_out * ?8 + 999) / 1000 AS INTEGER) FROM flows_ai_usage WHERE day = ?2), 0) <= ?9 AND " +
  "1 + coalesce((SELECT sum(calls) FROM flows_ai_meter WHERE day = ?2), 0) + " +
  "(SELECT count(*) FROM flows_ai_hold WHERE " + LIVE + ") + " +
  "coalesce((SELECT calls FROM flows_ai_usage WHERE day = ?2), 0) <= ?10";

const OWN = "model IN (?11, ?12)";

export const SHARE_SQL = HOLD_SQL + " AND " +
  "?4 + coalesce((SELECT sum(milli) FROM flows_ai_meter WHERE day = ?2 AND " + OWN + "), 0) + " +
  "coalesce((SELECT sum(milli) FROM flows_ai_hold WHERE " + LIVE + " AND " + OWN + "), 0) <= ?13 AND " +
  "1 + coalesce((SELECT sum(calls) FROM flows_ai_meter WHERE day = ?2 AND " + OWN + "), 0) + " +
  "(SELECT count(*) FROM flows_ai_hold WHERE " + LIVE + " AND " + OWN + ") <= ?14";

export const AI_SHARE_SPENT = "the part of the day kept for decisions is spent or in flight";

export const TOTALS_SQL =
  "SELECT coalesce((SELECT sum(milli) FROM flows_ai_meter WHERE day = ?1), 0) + " +
  "coalesce((SELECT CAST((tokens_in * ?3 + tokens_out * ?4 + 999) / 1000 AS INTEGER) FROM flows_ai_usage WHERE day = ?1), 0) AS spent, " +
  "coalesce((SELECT sum(calls) FROM flows_ai_meter WHERE day = ?1), 0) + coalesce((SELECT calls FROM flows_ai_usage WHERE day = ?1), 0) AS calls, " +
  "coalesce((SELECT sum(milli) FROM flows_ai_hold WHERE day = ?1 AND at > ?2), 0) AS held, " +
  "(SELECT count(*) FROM flows_ai_hold WHERE day = ?1 AND at > ?2) AS holds";

export const SETTLE_SQL =
  "INSERT INTO flows_ai_meter (day, model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli) " +
  "VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT(day, model) DO UPDATE SET calls = calls + 1, " +
  "exact = exact + excluded.exact, guessed = guessed + excluded.guessed, tokens_in = tokens_in + excluded.tokens_in, " +
  "tokens_cached = tokens_cached + excluded.tokens_cached, tokens_out = tokens_out + excluded.tokens_out, milli = milli + excluded.milli";

export const DROP_HOLD_SQL = "DELETE FROM flows_ai_hold WHERE day = ?1 AND at = ?2 AND id = ?3";

export const PRUNE_HOLDS_SQL = "DELETE FROM flows_ai_hold WHERE day < ?1";

export const LEGACY_SQL = "SELECT calls, tokens_in, tokens_out FROM flows_ai_usage WHERE day = ?1";
export const LEGACY_MODEL_SQL = "SELECT model, calls, tokens_in, tokens_out FROM flows_ai_usage_model WHERE day = ?1 ORDER BY model";
export const METER_SQL =
  "SELECT model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli FROM flows_ai_meter WHERE day = ?1 ORDER BY model";
export const HOLDS_SQL =
  "SELECT count(*) AS n, coalesce(sum(milli), 0) AS milli, coalesce(sum(at <= ?2), 0) AS lapsed FROM flows_ai_hold WHERE day = ?1";

export const meterDay = (ms) => new Date(ms).toISOString().slice(0, 10);

const rowsOf = (res) => (res && Array.isArray(res.results) ? res.results : null);
const firstOf = (res) => {
  const rows = rowsOf(res);
  return rows && rows.length ? rows[0] : null;
};
const count = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
};

export function spendStatements(env, day, now) {
  return [
    env.DB.prepare(LEGACY_SQL).bind(day),
    env.DB.prepare(LEGACY_MODEL_SQL).bind(day),
    env.DB.prepare(METER_SQL).bind(day),
    env.DB.prepare(HOLDS_SQL).bind(day, now - AI_HOLD.ttlMs),
  ];
}

export function spendFrom(env, day, results, { strict = false } = {}) {
  const [legacy, split, meter, holds] = Array.isArray(results) ? results : [];
  const one = firstOf(legacy);
  const byModel = rowsOf(split);
  const models = byModel === null ? (strict ? [] : null) : byModel.map((r) => ({ model: String(r.model), calls: count(r.calls),
    tokensIn: count(r.tokens_in), tokensOut: count(r.tokens_out) }));
  const metered = rowsOf(meter);
  return spendShape(env, day, one ? count(one.calls) : 0, one ? count(one.tokens_in) : 0, one ? count(one.tokens_out) : 0,
    models, metered === null ? (strict ? [] : null) : metered, firstOf(holds));
}

export function createMeter(env, deps) {
  return {
    async reserve({ model, milli, capMilli, capCalls, share = null }) {
      if (deps.broken()) return { ok: false, reason: AI_SPEND_UNRECORDED };
      await deps.ensureFlowsTables(env);
      const at = deps.now();
      const day = meterDay(at);
      const id = deps.id();
      const since = at - AI_HOLD.ttlMs;
      const bound = [id, day, String(model), milli, at, since, AI_WORST_RATES.inPerM, AI_WORST_RATES.outPerM, capMilli, capCalls];
      const most = share === null ? 0 : deps.part === undefined ? share.capMilli : Math.min(share.capMilli, Math.floor(capMilli * deps.part));
      const res = share === null ? await env.DB.prepare(HOLD_SQL).bind(...bound).run()
        : await env.DB.prepare(SHARE_SQL).bind(...bound, share.models[0], share.models[1], most, share.capCalls).run();
      if (res && res.meta && Number(res.meta.changes) === 1) return { ok: true, id, day, model: String(model), milli, at };
      const totals = await env.DB.prepare(TOTALS_SQL).bind(day, since, AI_WORST_RATES.inPerM, AI_WORST_RATES.outPerM).first().catch(() => null);
      const told = totals ? holdVerdict({ spentMilli: totals.spent, heldMilli: totals.held, calls: totals.calls, holds: totals.holds,
        ask: milli, capMilli, capCalls }) : null;
      return { ok: false, reason: told && told.reason ? told.reason : share !== null && told && told.ok ? AI_SHARE_SPENT : "the calls already spent or in flight left no room for this one" };
    },
    async settle(hold, model, charge) {
      try {
        await env.DB.batch([
          env.DB.prepare(SETTLE_SQL).bind(hold.day, String(model), charge.source === "reported" ? 1 : 0, charge.source === "estimated" ? 1 : 0,
            count(charge.tokensIn), count(charge.tokensCached), count(charge.tokensOut), count(charge.milli)),
          env.DB.prepare(DROP_HOLD_SQL).bind(hold.day, hold.at, hold.id),
        ]);
        return true;
      } catch (error) {
        deps.fail(error, { model: String(model) });
        return false;
      }
    },
    async release(hold) {
      try {
        await env.DB.prepare(DROP_HOLD_SQL).bind(hold.day, hold.at, hold.id).run();
        return true;
      } catch {
        return false;
      }
    },
  };
}

export async function pruneAiHolds(env, now) {
  if (!env || !env.DB) return 0;
  const res = await env.DB.prepare(PRUNE_HOLDS_SQL).bind(meterDay(now - 86400000)).run().catch(() => null);
  return res && res.meta ? Number(res.meta.changes) || 0 : 0;
}
