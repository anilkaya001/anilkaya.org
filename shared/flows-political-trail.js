import { isFund, netBounds, stateOf } from "./flows-political.js";
import { chamberCode, initialsOf } from "./flows-pol-layers.js";

export const TRAIL = Object.freeze({ namesMax: 50, rowsMax: 16, newestMax: 24 });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const known = (v) => typeof v === "number" && Number.isFinite(v);
const isDay = (d) => { const at = typeof d === "string" && DAY.test(d) ? Date.parse(d + "T00:00:00Z") : NaN; return !Number.isNaN(at) && new Date(at).toISOString().startsWith(d); };
const sign = (side) => (side === "buy" ? 1 : side === "sell" ? -1 : null);
const count = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);

export const daysApart = (from, to) => (isDay(from) && isDay(to) ? Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 864e5) : null);

function trade(side, lo, hi, txn, filed, who, ch, window) {
  const way = sign(side);
  if (way === null || !isDay(txn) || !isDay(filed) || filed < txn || filed < window.from || filed > window.to) return null;
  return [way, known(lo) ? lo : null, known(hi) ? hi : null, txn, filed, who || "?", ch || null];
}

const same = (r) => r.slice(0, 6).join("|");

export function union(lists) {
  const kept = [], have = new Map();
  for (const list of lists) {
    const own = new Map();
    for (const r of list) {
      const k = same(r), n = (own.get(k) || 0) + 1;
      own.set(k, n);
      if (n <= (have.get(k) || 0)) continue;
      have.set(k, n);
      kept.push(r);
    }
  }
  return kept.sort((a, b) => (a[4] < b[4] ? 1 : a[4] > b[4] ? -1 : a[3] < b[3] ? 1 : a[3] > b[3] ? -1 : 0));
}

export function trailNames(payload) {
  const by = new Map();
  let funds = 0;
  for (const part of ["assets", "clusters"]) {
    for (const r of (payload && payload[part] && payload[part].rows) || []) {
      if (!r || typeof r.t !== "string" || by.has(r.t)) continue;
      by.set(r.t, r);
      if (isFund(r.t)) funds++;
    }
  }
  const rows = [...by.values()].filter((r) => !isFund(r.t)).map((r) => ({ r, n: count(r.buys) + count(r.sells) }));
  rows.sort((a, b) => b.n - a.n || count(b.r.filers) - count(a.r.filers) || (a.r.t < b.r.t ? -1 : 1));
  return { rows: rows.slice(0, TRAIL.namesMax).map((x) => x.r), funds };
}

export function usualDelay(rows) {
  const at = rows.filter((r) => known(r.medianLagDays)).map((r) => [r.medianLagDays, count(r.buys) + count(r.sells)]).filter((q) => q[1] > 0).sort((a, b) => a[0] - b[0]), all = at.reduce((a, q) => a + q[1], 0);
  let run = 0;
  for (const [days, n] of at) { run += n; if (run * 2 >= all) return days; }
  return null;
}

export function trailBody(payload, panels, { late = true } = {}) {
  const P = payload && typeof payload === "object" ? payload : {}, window = P.window || {};
  const status = P.assets && P.assets.status ? P.assets.status : "pending";
  if (status !== "ok" || !isDay(window.from) || !isDay(window.to)) {
    return { v: 1, status: status === "ok" ? "unavailable" : status, window: null, session: P.sessionDate || null, rows: [], newest: [], delay: null };
  }
  const { rows, funds } = trailNames(P), recent = (P.recent && P.recent.rows) || [], lateRows = late && P.late && Array.isArray(P.late.rows) ? P.late.rows : [];
  const out = rows.map((r) => {
    const panel = panels.get(r.t) || null, trades = panel && Array.isArray(panel.trades) ? panel.trades : null;
    const own = (trades || []).map((x) => trade(x.side, x.amountLow, x.amountHigh, x.txnDate, x.filedDate, initialsOf(x.member), chamberCode(x.chamber), window)).filter(Boolean);
    const x = union([own, recent.filter((q) => q && q.t === r.t).map((q) => trade(q.side, q.lo, q.hi, q.txnDate, q.filedDate, initialsOf(q.who), chamberCode(q.memberType), window)).filter(Boolean),
      lateRows.filter((q) => q && q.t === r.t).map((q) => trade(q.side, q.lo, q.hi, q.txn, q.filed, q.who, q.ch, window)).filter(Boolean)]).slice(0, TRAIL.rowsMax);
    const net = netBounds(r), n = count(r.buys) + count(r.sells);
    return { t: r.t, b: count(r.buys), s: count(r.sells), f: count(r.filers), g: known(r.medianLagDays) ? r.medianLagDays : null, mid: net ? net.mid : null, lo: net ? net.lo : null, hi: net ? net.hi : null, st: stateOf(r), open: count(r.openBands), read: trades !== null, cut: Math.max(0, n - x.length), x };
  });
  const named = recent.filter((q) => q && typeof q.t === "string" && q.t);
  return {
    v: 1, status: "ok", session: P.sessionDate || null, window: { from: window.from, to: window.to }, filings: count(P.filings), latest: isDay(P.latestFiled) ? P.latestFiled : null,
    seen: P.assets.seen ?? null, funds, delay: usualDelay(rows), rows: out,
    newest: named.slice(0, TRAIL.newestMax).map((q) => ({ t: q.t, side: sign(q.side), lo: known(q.lo) ? q.lo : null, hi: known(q.hi) ? q.hi : null, txn: isDay(q.txnDate) ? q.txnDate : null, filed: isDay(q.filedDate) ? q.filedDate : null, lag: daysApart(q.txnDate, q.filedDate), who: initialsOf(q.who), ch: chamberCode(q.memberType) })),
    unlisted: recent.length - named.length,
  };
}
