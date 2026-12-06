import { pathFor } from "../../shared/flows-vendor-ops.js";
import { rowsOf } from "../../shared/flows-rows.js";
import { regularSessionRows, toBars } from "../../shared/flows-vol.js";
import {
  TIDE_DAILY_KEY, TIDE_INDEXES, TIDE_INDEX_MIN_SHARE, TIDE_READS_MAX,
  buildTideDaily, chooseIndex, covered, dayReading, heldDays, indexMap, planReads, priorIndex, triesOf, windowDays,
} from "../../shared/flows-tide-daily.js";

export const TIDE_INTERVAL = Object.freeze({ interval_5m: "true" });

export const TIDE_INDEX_TIMEFRAME = "2Y";

export const TIDE_CALLS_MAX = TIDE_READS_MAX + TIDE_INDEXES.length;

export const tideParams = (date) => ({ date, ...TIDE_INTERVAL });

export const indexParams = (sessionDate) => ({ timeframe: TIDE_INDEX_TIMEFRAME, end_date: sessionDate });

const leak = (error) => !!(error && error.fixtureLeak);

export async function readIndexes({ uw, sessionDate, days, stop = () => false, budget }) {
  const series = [];
  for (const candidate of TIDE_INDEXES) {
    if (stop()) break;
    let bars = null;
    budget.calls++;
    try {
      bars = toBars(regularSessionRows(rowsOf(await uw(pathFor("ohlc-1d", { ticker: candidate.symbol }), indexParams(sessionDate)))), { sessionDate });
    } catch (error) {
      if (leak(error)) throw error;
      bars = null;
    }
    if (bars && bars.length) series.push({ symbol: candidate.symbol, label: candidate.label, said: candidate.said, map: indexMap(bars) });
    const pick = chooseIndex(series, days);
    if (pick && pick.share >= TIDE_INDEX_MIN_SHARE) return pick;
  }
  return chooseIndex(series, days);
}

export async function runTideDaily({
  sessionDate, now = () => Date.now(), uw, readPrior, publish, log = () => {}, cap = TIDE_READS_MAX, stop = () => false,
  all = false, fixture = false, generatedAt = null,
} = {}) {
  const window = windowDays(sessionDate);
  if (!window.length) return { state: "failed", line: `  tide-daily: ${sessionDate} is not a session the calendar knows — nothing read` };
  if (stop()) return { state: "late", line: "  tide-daily: the run's deadline had passed — nothing read, the stored row stands" };
  let prior = null;
  try { prior = await readPrior(); } catch (error) { if (leak(error)) throw error; prior = null; }
  if (!prior || prior.failed || prior.payload === undefined || (prior.payload === null && prior.absent !== true)) {
    return { state: "stood", line: "  tide-daily: the stored ledger could not be read — nothing read, the stored row stands" };
  }
  const held = all ? new Map() : heldDays(prior.payload, window);
  const tries = all ? {} : triesOf(prior.payload, window, held);
  const plan = planReads({ window, held, tries, cap });
  const out = { asked: 0, read: 0, failed: 0, late: 0, empty: 0, other: 0, unshaped: 0, partial: 0, waiting: plan.waiting, given: plan.given, calls: 0 };
  const budget = { calls: 0 };
  for (const date of plan.ask) {
    if (stop()) { out.late++; continue; }
    out.asked++;
    budget.calls++;
    let rows;
    try {
      rows = rowsOf(await uw(pathFor("market-tide"), tideParams(date)));
    } catch (error) {
      if (leak(error)) throw error;
      out.failed++;
      continue;
    }
    const got = dayReading(rows, date);
    if (got.ok) {
      held.set(date, { netCall: got.netCall, netPut: got.netPut });
      delete tries[date];
      out.read++;
    } else {
      out[got.why]++;
      tries[date] = (tries[date] || 0) + 1;
    }
  }
  const days = [...held.keys()];
  const fresh = days.length ? await readIndexes({ uw, sessionDate, days, stop, budget }) : null;
  const kept = priorIndex(prior.payload);
  const index = fresh && (fresh.share >= TIDE_INDEX_MIN_SHARE || covered(fresh, days) >= covered(kept, days)) ? fresh : (kept || fresh);
  out.calls = budget.calls;
  const stamped = typeof generatedAt === "string" ? Date.parse(generatedAt) : NaN;
  const built = buildTideDaily({ at: Number.isFinite(stamped) ? stamped : now(), session: sessionDate, window, held, index, tries, read: out.read, fixture });
  if (!built.ok) {
    return { state: built.why === "empty" ? "empty" : "failed", out,
      line: built.why === "empty"
        ? `  tide-daily: no day could be read (${out.asked} asked, ${out.failed} failed) — nothing written, the stored row stands`
        : `  tide-daily: the ledger could not be built (${built.why}) — nothing written, the stored row stands` };
  }
  await publish(TIDE_DAILY_KEY, built.payload);
  const said = built.payload.follow.said;
  const line = `  tide-daily: ${held.size} of ${window.length} sessions held (${out.read} read now, ${out.failed} failed, ` +
    `${out.empty + out.other + out.unshaped} without rows, ${out.partial} cut short, ${out.waiting} waiting, ${out.given} given up), ` +
    `index ${built.payload.index ? built.payload.index.symbol + " on " + built.payload.counts.closes + " days" : "not read"}, ` +
    `${out.calls} feed call(s), ${built.bytes} bytes` + (said ? ` — ${said}` : "");
  log(line);
  return { state: "published", out, payload: built.payload, bytes: built.bytes, line };
}
