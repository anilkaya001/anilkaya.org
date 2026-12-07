import { FLOOR_FUNDS } from "./flows-floor-funds.js";

export const SWEEP_VERSION = 1;
export const SWEEP_READ = Object.freeze({ limit: 500, maxPages: 16, order: "premium", totalRows: 5 });
export const SWEEP_TOP = 6;
export const SWEEP_SLACK = 0.005;
export const SWEEP_BYTES = 8 * 1024;
export const SWEEP_NO_SECTOR = "No sector";
export const SWEEP_ETFS = "Other ETFs";
export const SWEEP_INDICES = "Other indices";
export const SWEEP_FIELDS = Object.freeze({ cp: "call_premium", pp: "put_premium", cv: "call_volume", pv: "put_volume", bu: "bullish_premium", be: "bearish_premium" });

export const SWEEP_WHY = Object.freeze({
  not_read: "The market sweep was not read this session.",
  failed: "The market sweep could not be read.",
  truncated: "The sweep stopped at its page cap, so the smallest names were not read.",
  no_total: "The feed's own market total for this session was not read.",
  over: "The classes read add to more than the feed's own market total, so no remainder is drawn.",
});

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TABLE = new Set([...FLOOR_FUNDS.funds, ...FLOOR_FUNDS.etf, ...Object.values(FLOOR_FUNDS.other).flat()]);

export const inFundTable = (t) => TABLE.has(t);

export function sweepParams(page, date = null) {
  return { order: SWEEP_READ.order, order_direction: "desc", limit: SWEEP_READ.limit, offset: page, ...(typeof date === "string" && DAY_RE.test(date) ? { date } : {}) };
}

export function sweepAmount(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "number" && typeof v !== "string") return NaN;
  if (typeof v === "string" && !/^\s*\d+(\.\d+)?\s*$/.test(v)) return NaN;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n);
}

export function sweepClassOf(row) {
  const t = row && typeof row.ticker === "string" ? row.ticker.trim().toUpperCase() : "";
  if (!t || !/^[A-Z0-9.^/-]{1,12}$/.test(t)) return null;
  if (TABLE.has(t)) return { key: "table", t };
  const type = typeof row.issue_type === "string" ? row.issue_type.trim() : "";
  if (type === "ETF") return { key: "etfs", t };
  if (type === "Index" || row.is_index === true) return { key: "indices", t };
  const sector = typeof row.sector === "string" && row.sector.trim() ? row.sector.trim() : SWEEP_NO_SECTOR;
  return { key: "stock:" + sector, t };
}

const blank = () => ({ cp: 0, pp: 0, cv: 0, pv: 0, bu: 0, be: 0, n: 0, sided: 0, vols: 0, badSides: 0, top: [] });
const strip = (g) => ({ cp: g.cp, pp: g.pp, cv: g.cv, pv: g.pv, bu: g.bu, be: g.be, n: g.n, sided: g.sided, vols: g.vols, badSides: g.badSides });
const byPrem = (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

export function sweepTotal(rows, session) {
  const list = Array.isArray(rows) ? rows : [];
  const hit = list.find((r) => r && typeof r.date === "string" && r.date === session);
  if (!hit) return null;
  const cp = sweepAmount(hit.call_premium), pp = sweepAmount(hit.put_premium), cv = sweepAmount(hit.call_volume), pv = sweepAmount(hit.put_volume);
  if (![cp, pp].every((v) => Number.isInteger(v))) return null;
  return { date: session, cp, pp, cv: Number.isInteger(cv) ? cv : null, pv: Number.isInteger(pv) ? pv : null };
}

export function sweepAggregate(rows, { session = null, totals = null, pages = 0, truncated = false, errors = [] } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const seen = new Set(), groups = new Map(), table = blank();
  let bad = 0, dup = 0;
  for (const row of list) {
    const c = sweepClassOf(row);
    if (!c) { bad++; continue; }
    if (seen.has(c.t)) { dup++; continue; }
    seen.add(c.t);
    const cp = sweepAmount(row.call_premium), pp = sweepAmount(row.put_premium);
    if (!Number.isInteger(cp) || !Number.isInteger(pp)) { bad++; continue; }
    let g = table;
    if (c.key !== "table") { g = groups.get(c.key); if (!g) { g = blank(); groups.set(c.key, g); } }
    g.cp += cp; g.pp += pp; g.n++;
    const cv = sweepAmount(row.call_volume), pv = sweepAmount(row.put_volume);
    if (Number.isInteger(cv) && Number.isInteger(pv)) { g.cv += cv; g.pv += pv; g.vols++; }
    const bu = sweepAmount(row.bullish_premium), be = sweepAmount(row.bearish_premium);
    let net = null;
    if (Number.isInteger(bu) && Number.isInteger(be)) {
      if (bu + be <= cp + pp + 1) { g.bu += bu; g.be += be; g.sided++; net = bu - be; } else g.badSides++;
    }
    if (c.key !== "table") g.top.push([c.t, cp + pp, net, net === null ? null : bu + be]);
  }
  const classes = {};
  const total = blank();
  for (const g of [table, ...groups.values()]) for (const k of ["cp", "pp", "cv", "pv", "bu", "be", "n", "sided", "vols", "badSides"]) total[k] += g[k];
  for (const key of [...groups.keys()].sort()) {
    const g = groups.get(key);
    classes[key] = { ...strip(g), top: g.top.sort(byPrem).slice(0, SWEEP_TOP) };
  }
  const market = session ? sweepTotal(totals, session) : null;
  const read = total.cp + total.pp;
  let rest = null, why = null;
  if (!list.length) why = errors.length ? "failed" : "not_read";
  else if (!market) why = "no_total";
  else {
    const prem = market.cp + market.pp - read;
    const mv = market.cv !== null && market.pv !== null ? market.cv + market.pv : null;
    const vol = mv !== null && total.vols === total.n ? mv - (total.cv + total.pv) : null;
    if (prem < -SWEEP_SLACK * (market.cp + market.pp)) why = "over";
    else rest = { prem: Math.max(0, prem), vol: vol === null || vol < -SWEEP_SLACK * mv ? null : Math.max(0, vol) };
  }
  if (truncated && !why) why = "truncated";
  return {
    v: SWEEP_VERSION, session, status: !list.length ? "unavailable" : truncated ? "partial" : "ok", why,
    read: { pages, rows: list.length, used: total.n, bad, dup, truncated: Boolean(truncated), errors: errors.slice(0, 4) },
    table: strip(table), total: strip(total), classes, market, rest,
  };
}

export const slimRow = (r) => (r && typeof r === "object" ? { ticker: r.ticker, issue_type: r.issue_type, is_index: r.is_index, sector: r.sector, call_premium: r.call_premium, put_premium: r.put_premium, call_volume: r.call_volume, put_volume: r.put_volume, bullish_premium: r.bullish_premium, bearish_premium: r.bearish_premium } : null);

export async function sweepPages(fetchPage, maxPages = SWEEP_READ.maxPages) {
  const rows = [], errors = [], tickers = new Set();
  let pages = 0, truncated = false;
  for (let page = 0; page < maxPages; page++) {
    let got = null;
    try { got = await fetchPage(page); } catch (error) { got = { error: String(error && error.message ? error.message : error) }; }
    if (!got || got.error || !Array.isArray(got.rows)) { errors.push(got && got.error ? String(got.error).slice(0, 160) : "unshaped"); break; }
    pages++;
    let added = 0;
    for (const r of got.rows) {
      const s = slimRow(r);
      if (!s) continue;
      rows.push(s);
      const t = typeof s.ticker === "string" ? s.ticker : "";
      if (t && !tickers.has(t)) { tickers.add(t); added++; }
    }
    if (got.rows.length < SWEEP_READ.limit) break;
    if (!added) { errors.push("a page repeated"); break; }
    if (page === maxPages - 1) truncated = true;
  }
  return { rows, pages, truncated, errors };
}

const sizeOf = (o) => new TextEncoder().encode(JSON.stringify(o)).length;

export function fitSweep(sweep, maxBytes) {
  if (!sweep || !sweep.classes || sizeOf(sweep) <= maxBytes) return sweep;
  const out = { ...sweep, classes: { ...sweep.classes } };
  for (let keep = SWEEP_TOP - 1; keep >= 0; keep--) {
    for (const k of Object.keys(out.classes)) out.classes[k] = { ...out.classes[k], top: out.classes[k].top.slice(0, keep) };
    out.shed = SWEEP_TOP - keep;
    if (sizeOf(out) <= maxBytes) return out;
  }
  return out;
}
