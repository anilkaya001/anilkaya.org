import { rowsOrNull } from "./flows-rows.js";
import { candleDay } from "./flows-vol.js";

const tf = (candle, timeframe, limit, unit, seconds, label) => Object.freeze({ candle, timeframe, limit, unit, seconds, label });

export const BARS = Object.freeze({
  VERSION: 1,
  DEFAULT: "1d",
  ORDER: Object.freeze(["5m", "15m", "1h", "4h", "1d", "1w"]),
  TFS: Object.freeze({
    "5m": tf("5m", "5D", 1000, "bar", 300, "5 minutes"),
    "15m": tf("15m", "2W", 700, "bar", 900, "15 minutes"),
    "1h": tf("1h", "2M", 720, "bar", 3600, "1 hour"),
    "4h": tf("4h", "6M", 560, "bar", 14400, "4 hours"),
    "1d": tf("1d", "2Y", 520, "day", 86400, "1 day"),
    "1w": tf("1w", "5Y", 270, "day", 604800, "1 week"),
  }),
  PHASES: Object.freeze({ r: 0, pr: 1, po: 2 }),
  PHASE_UNKNOWN: 3,
  BAD: Object.freeze(["shape", "time", "range"]),
});

export const BARS_WHY = Object.freeze({
  empty: "The feed returned no bars for this name at this size.",
  unshaped: "The feed's answer was not a list of bars.",
  unusable: "The feed returned bars, and none could be read.",
});

export function barsMode(env, owner) {
  const mode = String((env && env.FLOWS_BARS) || "").trim().toLowerCase();
  if (mode === "on") return "on";
  return mode === "owner" && owner === true ? "on" : "off";
}

export function parseTf(raw) {
  if (raw === null || raw === undefined || raw === "") return BARS.DEFAULT;
  const key = String(raw).trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(BARS.TFS, key) ? key : null;
}

export function barsQuery(key) {
  const spec = BARS.TFS[key];
  if (!spec) return null;
  return { op: key === "1d" ? "ohlc-1d" : "ohlc", candle: spec.candle, params: { timeframe: spec.timeframe, limit: spec.limit } };
}

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const price = (v) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

const count = (v) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function barInstant(row) {
  const s = row && typeof row.start_time === "string" ? row.start_time : "";
  if (!INSTANT.test(s)) return null;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

export function barDay(row) {
  const d = candleDay(row);
  const m = typeof d === "string" ? DAY.exec(d) : null;
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const back = new Date(ms);
  if (back.getUTCFullYear() !== Number(m[1]) || back.getUTCMonth() !== Number(m[2]) - 1 || back.getUTCDate() !== Number(m[3])) return null;
  return ms / 1000;
}

export function phaseOf(row) {
  const m = row && typeof row.market_time === "string" ? row.market_time.trim().toLowerCase() : "";
  return Object.prototype.hasOwnProperty.call(BARS.PHASES, m) ? BARS.PHASES[m] : BARS.PHASE_UNKNOWN;
}

export function reduceBars(body, key) {
  const spec = BARS.TFS[key];
  if (!spec) throw new Error("bars: unknown size " + key);
  const rows = rowsOrNull(body);
  const bad = { shape: 0, time: 0, range: 0 };
  const out = { unit: spec.unit, n: 0, t: [], o: [], h: [], l: [], c: [], v: [], m: spec.unit === "bar" ? [] : null, got: rows ? rows.length : 0, bad, dups: 0, noVolume: 0, unknownPhase: 0, shaped: rows !== null };
  if (!rows) return out;
  const kept = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") { bad.shape += 1; continue; }
    const o = price(row.open), h = price(row.high), l = price(row.low), c = price(row.close);
    if (o === null || h === null || l === null || c === null) { bad.shape += 1; continue; }
    const t = spec.unit === "day" ? barDay(row) : barInstant(row);
    if (t === null) { bad.time += 1; continue; }
    if (h < o || h < c || l > o || l > c || h < l) { bad.range += 1; continue; }
    kept.push({ t, o, h, l, c, v: count(row.volume), m: spec.unit === "bar" ? phaseOf(row) : null });
  }
  kept.sort((a, b) => a.t - b.t);
  const bars = [];
  for (const bar of kept) {
    const last = bars[bars.length - 1];
    if (last && last.t === bar.t) {
      out.dups += 1;
      if ((bar.v === null ? -1 : bar.v) >= (last.v === null ? -1 : last.v)) bars[bars.length - 1] = bar;
      continue;
    }
    bars.push(bar);
  }
  const from = Math.max(0, bars.length - spec.limit);
  for (let i = from; i < bars.length; i++) {
    const bar = bars[i];
    out.t.push(bar.t); out.o.push(bar.o); out.h.push(bar.h); out.l.push(bar.l); out.c.push(bar.c); out.v.push(bar.v);
    if (out.m) { out.m.push(bar.m); if (bar.m === BARS.PHASE_UNKNOWN) out.unknownPhase += 1; }
    if (bar.v === null) out.noVolume += 1;
  }
  out.n = out.t.length;
  return out;
}

export function barsPayload({ ticker, tf: key, body, readAt, session }) {
  const spec = BARS.TFS[key];
  const r = reduceBars(body, key);
  const dropped = r.bad.shape + r.bad.time + r.bad.range;
  const status = r.n > 0 ? "ok" : "quiet";
  const why = r.n > 0 ? null : !r.shaped ? BARS_WHY.unshaped : r.got === 0 ? BARS_WHY.empty : BARS_WHY.unusable;
  return {
    v: BARS.VERSION, ticker, tf: key, label: spec.label, unit: r.unit, status, why,
    asOf: new Date(readAt).toISOString(), session: typeof session === "string" ? session : null,
    n: r.n, t: r.t, o: r.o, h: r.h, l: r.l, c: r.c, vol: r.v, m: r.m,
    counts: { asked: spec.limit, got: r.got, dropped, bad: r.bad, dups: r.dups, noVolume: r.noVolume, unknownPhase: r.unknownPhase },
    truncated: r.got >= spec.limit,
    basis: { window: spec.timeframe, adjusted: null },
  };
}
