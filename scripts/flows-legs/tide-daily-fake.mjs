import { SESSION_DAYS, sessionIndex } from "../../shared/flows-calendar.js";
import { sessionClose, sessionOpen } from "../../shared/flows-freshness.js";
import { pathFor } from "../../shared/flows-vendor-ops.js";
import { TIDE_INDEXES } from "../../shared/flows-tide-daily.js";
import { touch } from "./taint.mjs";

export const FAKE_INDEX_BARS = 320;

export const FAKE_INDEX_SCALE = Object.freeze({ NDX: 1, QQQ: 1 / 41 });

function unit(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

export function fakeIndexBar(day) {
  const at = sessionIndex(day);
  if (at === null) return null;
  const level = (i, d) => 18000 * Math.exp(0.0006 * (i - 1500) + 0.03 * Math.sin(i / 9) + 0.012 * (unit("c" + d) - 0.5));
  const close = level(at, day);
  const before = at > 0 ? level(at - 1, SESSION_DAYS[at - 1]) : close;
  const open = before * (1 + 0.005 * (unit("o" + day) - 0.5));
  return { open, close };
}

export function fakeTideRows(day) {
  const bar = fakeIndexBar(day);
  if (!bar) return [];
  const move = Math.log(bar.close / bar.open);
  const netCall = 9e10 * move + 5e8 * (unit("nc" + day) - 0.5);
  const netPut = -6e10 * move + 4e8 * (unit("np" + day) - 0.5);
  const open = sessionOpen(day), close = sessionClose(day);
  return [[open + 30 * 60000, 0.3], [open + 210 * 60000, 0.7], [close + 5 * 60000, 1]].map(([at, share]) => ({
    timestamp: new Date(at).toISOString(),
    net_call_premium: (netCall * share).toFixed(4),
    net_put_premium: (netPut * share).toFixed(4),
    net_volume: Math.round(2e6 * move * share * 100),
  }));
}

export function fakeIndexRows(symbol, sessionDate, n = FAKE_INDEX_BARS) {
  const scale = FAKE_INDEX_SCALE[symbol];
  const at = sessionIndex(sessionDate);
  if (!scale || at === null) return [];
  const rows = [];
  for (const day of SESSION_DAYS.slice(Math.max(0, at - n + 1), at + 1)) {
    const bar = fakeIndexBar(day);
    const open = bar.open * scale, close = bar.close * scale;
    rows.push({
      date: day, market_time: "r", open: open.toFixed(2), close: close.toFixed(2),
      high: (Math.max(open, close) * 1.002).toFixed(2), low: (Math.min(open, close) * 0.998).toFixed(2), volume: 1000000 + Math.round(unit("v" + day) * 500000),
    });
  }
  return rows;
}

export function fakeTideFeed({ without = [] } = {}) {
  touch("fakeTideFeed");
  const tide = pathFor("market-tide");
  const bars = new Map(TIDE_INDEXES.map((i) => [pathFor("ohlc-1d", { ticker: i.symbol }), i.symbol]));
  return async (path, params = {}) => {
    if (path === tide) return fakeTideRows(String(params.date || ""));
    const symbol = bars.get(path);
    if (symbol && !without.includes(symbol)) return fakeIndexRows(symbol, String(params.end_date || ""));
    const error = new Error("HTTP 404");
    error.status = 404;
    throw error;
  };
}
