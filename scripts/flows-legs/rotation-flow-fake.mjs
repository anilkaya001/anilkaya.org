import { SESSION_DAYS, sessionIndex } from "../../shared/flows-calendar.js";
import { pathFor } from "../../shared/flows-vendor-ops.js";
import { ROTATION_FUNDS } from "../../shared/flows-rotation.js";
import { touch } from "./taint.mjs";

export const FAKE_FLOW_GROSS = Object.freeze({
  SPY: 9e9, QQQ: 4e9, IWM: 9e8, GLD: 4e8, IAU: 2e7, GDX: 1.2e8, GDXJ: 3e7, SLV: 2.5e8, SIL: 6e6, SILJ: 3e6, CPER: 1.5e6, COPX: 8e6,
});

function unit(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

export function fakeFlowRow(ticker, day) {
  const at = sessionIndex(day);
  const base = FAKE_FLOW_GROSS[ticker];
  if (at === null || !base) return null;
  const phase = unit("ph" + ticker) * 6.283;
  const lean = 0.18 * Math.sin(at / 23 + phase) + 0.06 * Math.sin(at / 7 + 2 * phase) + 0.08 * (unit("l" + ticker + day) - 0.5);
  const gross = base * (0.7 + 0.6 * unit("g" + ticker + day));
  const callShare = 0.45 + 0.2 * unit("c" + ticker + day);
  const cp = gross * callShare, pp = gross - cp;
  const net = lean * gross;
  const ncp = Math.max(-cp, Math.min(cp, net * 0.6));
  const npp = Math.max(-pp, Math.min(pp, ncp - net));
  return {
    date: day,
    call_premium: cp.toFixed(2), put_premium: pp.toFixed(2),
    net_call_premium: ncp.toFixed(2), net_put_premium: npp.toFixed(2),
    bullish_premium: ((cp + ncp) / 2 + (pp - npp) / 2).toFixed(2), bearish_premium: ((cp - ncp) / 2 + (pp + npp) / 2).toFixed(2),
    call_volume: Math.round(cp / 300), put_volume: Math.round(pp / 300),
  };
}

export function fakeFlowRows(ticker, sessionDate, limit) {
  const at = sessionIndex(sessionDate);
  if (at === null || !FAKE_FLOW_GROSS[ticker]) return [];
  const n = Math.max(1, Math.min(500, Number(limit) || 1));
  return SESSION_DAYS.slice(Math.max(0, at - n + 1), at + 1).map((day) => fakeFlowRow(ticker, day)).reverse();
}

export function fakeRotationFlowFeed({ sessionDate, without = [] } = {}) {
  touch("fakeRotationFlowFeed");
  const paths = new Map(ROTATION_FUNDS.map((f) => [pathFor("options-volume", { ticker: f.t }), f.t]));
  return async (path, params = {}) => {
    const t = paths.get(path);
    if (t && !without.includes(t)) return fakeFlowRows(t, sessionDate, params.limit);
    const error = new Error("HTTP 404");
    error.status = 404;
    throw error;
  };
}
