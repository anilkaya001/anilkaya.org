import {
  ROTATION_FIRST, ROTATION_FUNDS, ROTATION_MIN_FUNDS, ROTATION_NORMS, ROTATION_WARMUP, conventions, gapSeries, lambdaOf, pointAt, quadOf, sinceFirst, weekEnds,
} from "./flows-rotation.js";
import { centsOf } from "./flows-sides.js";
import { apportion } from "./flows-sfc.js";

export const ROTATION_FLOW_KEY = "rotation-flow";

export const ROTATION_FLOW_VERSION = 1;

export const ROTATION_FLOW_RULE = "rotation-flow-v1";

export const ROTATION_FLOW_DAYS = 252;

export const ROTATION_FLOW_MIN_DAYS = 200;

export const ROTATION_FLOW_SCALE_HALF_LIFE = 63;

export const ROTATION_FLOW_STOCK_SESSIONS = 21;

export const ROTATION_FLOW_CAP_BYTES = 96 * 1024;

export const ROTATION_FLOW_READS = Object.freeze(["ok", "empty", "unshaped", "failed"]);

export const ROTATION_FLOW_WHY = Object.freeze({
  no_flow: "No stored option flow for this fund.",
  failed: "The feed's read of this fund failed on the night the flow was stored.",
  empty: "The feed returned no daily rows for this fund.",
  unshaped: "The feed's daily rows for this fund could not be read.",
  short: "Fewer than 200 stored sessions of flow.",
  gaps: "Its stored flow misses sessions the other funds have.",
  no_premium: "It traded no option premium over the stored sessions.",
});

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const realDay = (d) => {
  const m = typeof d === "string" ? DAY_RE.exec(d) : null;
  if (!m) return false;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return new Date(t).toISOString().slice(0, 10) === d;
};

const dollarsOf = (cents) => (cents < 0 ? -Math.round(-cents / 100) : Math.round(cents / 100));

const rowsOfBody = (body) => (body && typeof body === "object" && Array.isArray(body.data) ? body.data : Array.isArray(body) ? body : null);

export function flowDays(body, sessionDate) {
  const rows = rowsOfBody(body);
  if (!rows) return { read: "unshaped", days: new Map(), refused: 0 };
  const days = new Map();
  let refused = 0;
  for (const r of rows) {
    if (!r || typeof r !== "object" || !realDay(r.date)) { refused++; continue; }
    if (realDay(sessionDate) && r.date > sessionDate) continue;
    const cp = centsOf(r.call_premium), pp = centsOf(r.put_premium);
    const ncp = centsOf(r.net_call_premium, { signed: true }), npp = centsOf(r.net_put_premium, { signed: true });
    if (!cp || !pp || !ncp || !npp || Math.abs(ncp.cents) > cp.cents || Math.abs(npp.cents) > pp.cents) { refused++; continue; }
    const g = dollarsOf(cp.cents + pp.cents);
    const n = dollarsOf(ncp.cents - npp.cents);
    if (!Number.isSafeInteger(g) || !Number.isSafeInteger(n) || Math.abs(n) > g) { refused++; continue; }
    days.set(r.date, { g, n });
  }
  if (!days.size) return { read: rows.length ? "unshaped" : "empty", days, refused };
  return { read: "ok", days, refused };
}

export function buildRotationFlow({ sessionDate, generatedAt = null, reads }) {
  const read = {}, refused = {}, held = new Map();
  for (const f of ROTATION_FUNDS) {
    const got = reads && reads.get ? reads.get(f.t) : null;
    if (!got || got.ok !== true) { read[f.t] = "failed"; continue; }
    const r = flowDays(got.body, sessionDate);
    read[f.t] = r.read;
    if (r.refused) refused[f.t] = r.refused;
    if (r.read === "ok") held.set(f.t, r.days);
  }
  const all = new Set();
  for (const days of held.values()) for (const d of days.keys()) all.add(d);
  const d = [...all].sort().slice(-ROTATION_FLOW_DAYS);
  const g = {}, n = {};
  for (const [t, days] of held) {
    g[t] = d.map((day) => (days.has(day) ? days.get(day).g : null));
    n[t] = d.map((day) => (days.has(day) ? days.get(day).n : null));
  }
  const full = [...held.keys()].filter((t) => g[t].filter((v) => v !== null).length >= ROTATION_FLOW_MIN_DAYS);
  const status = full.length >= ROTATION_MIN_FUNDS ? "ok" : "thin";
  return { v: ROTATION_FLOW_VERSION, rule: ROTATION_FLOW_RULE, status, sessionDate, generatedAt, d, g, n, read, refused };
}

export function flowProblems(p) {
  const out = [];
  if (!p || typeof p !== "object" || Array.isArray(p)) return ["not an object"];
  if (p.v !== ROTATION_FLOW_VERSION) out.push("v");
  if (!Array.isArray(p.d)) return out.concat("d");
  let before = "";
  for (const day of p.d) {
    if (!realDay(day) || day <= before) { out.push("d"); break; }
    before = day;
  }
  if (p.d.length > ROTATION_FLOW_DAYS) out.push("d.length");
  for (const col of ["g", "n"]) {
    const m = p[col];
    if (!m || typeof m !== "object" || Array.isArray(m)) { out.push(col); continue; }
    for (const [t, arr] of Object.entries(m)) {
      if (!ROTATION_FUNDS.some((f) => f.t === t) || !Array.isArray(arr) || arr.length !== p.d.length) { out.push(col + "." + t); continue; }
      if (arr.some((v) => v !== null && !(Number.isSafeInteger(v) && (col === "n" || v >= 0)))) out.push(col + "." + t);
    }
  }
  if (!out.length) {
    for (const t of Object.keys(p.g)) {
      const gs = p.g[t], ns = p.n[t];
      if (!Array.isArray(ns) || gs.some((v, i) => (v === null) !== (ns[i] === null) || (v !== null && Math.abs(ns[i]) > v))) out.push("n." + t);
    }
    for (const t of Object.keys(p.n)) if (!(t in p.g)) out.push("g." + t);
  }
  return out;
}

export function alignFlow(p) {
  const absent = {};
  const ok = [];
  const read = (p && p.read) || {};
  for (const f of ROTATION_FUNDS) {
    const gs = p && p.g ? p.g[f.t] : null;
    if (!gs) { absent[f.t] = ROTATION_FLOW_WHY[read[f.t]] && read[f.t] !== "ok" ? read[f.t] : "no_flow"; continue; }
    if (gs.filter((v) => v !== null).length < ROTATION_FLOW_MIN_DAYS) { absent[f.t] = "short"; continue; }
    ok.push(f.t);
  }
  if (ok.length < ROTATION_MIN_FUNDS) return { tickers: [], dates: [], g: {}, n: {}, absent };
  const count = new Array(p.d.length).fill(0);
  for (const t of ok) p.g[t].forEach((v, i) => { if (v !== null) count[i]++; });
  const keep = [];
  for (let i = 0; i < p.d.length; i++) if (count[i] * 2 > ok.length) keep.push(i);
  const tickers = [];
  for (const t of ok) {
    if (keep.every((i) => p.g[t][i] !== null)) tickers.push(t);
    else absent[t] = "gaps";
  }
  const lively = tickers.filter((t) => keep.some((i) => p.g[t][i] > 0));
  for (const t of tickers) if (!lively.includes(t)) absent[t] = "no_premium";
  if (lively.length < ROTATION_MIN_FUNDS) return { tickers: [], dates: [], g: {}, n: {}, absent };
  const g = {}, n = {};
  for (const t of lively) {
    g[t] = keep.map((i) => p.g[t][i]);
    n[t] = keep.map((i) => p.n[t][i]);
  }
  return { tickers: lively, dates: keep.map((i) => p.d[i]), g, n, absent };
}

export function excessFlows(aligned) {
  const { tickers, dates, g, n } = aligned;
  const x = {};
  for (const t of tickers) x[t] = new Array(dates.length);
  const gross = new Array(dates.length), net = new Array(dates.length);
  for (let k = 0; k < dates.length; k++) {
    let G = 0, N = 0;
    for (const t of tickers) { G += g[t][k]; N += n[t][k]; }
    gross[k] = G;
    net[k] = N;
    const share = apportion(N, tickers.map((t) => g[t][k]));
    tickers.forEach((t, i) => { x[t][k] = n[t][k] - (share ? Number(share[i]) : 0); });
  }
  return { x, gross, net };
}

export function stockSeries(xs, gs, halfLife = ROTATION_FLOW_SCALE_HALF_LIFE) {
  const lam = lambdaOf(halfLife);
  const s = new Array(xs.length).fill(0);
  let num = 0, den = 0;
  for (let k = 1; k < xs.length; k++) {
    num = (1 - lam) * num + lam * gs[k - 1];
    den = (1 - lam) * den + lam;
    const typical = num / den;
    s[k] = s[k - 1] + (typical > 0 ? xs[k] / typical : 0);
  }
  return s;
}

export function flowPlane(p) {
  const aligned = alignFlow(p);
  const { tickers, dates, absent } = aligned;
  if (!tickers.length) return { v: ROTATION_FLOW_VERSION, status: "unavailable", why: "too_few", absent, funds: [], dates: [], weeks: [] };
  if (dates.length <= ROTATION_WARMUP) return { v: ROTATION_FLOW_VERSION, status: "unavailable", why: "short_history", absent, funds: [], dates, weeks: [] };
  const { x, gross, net } = excessFlows(aligned);
  const convs = conventions();
  const weeks = weekEnds(dates.length);
  const last = dates.length - 1;
  const from = Math.max(0, dates.length - ROTATION_FLOW_STOCK_SESSIONS);
  const funds = tickers.map((t) => {
    const s = stockSeries(x[t], aligned.g[t]);
    const by = {};
    const lastQuads = [];
    const gaps = Object.fromEntries(ROTATION_NORMS.map((norm) => [norm, gapSeries(s, norm).map((v) => (v === null ? null : v / 100))]));
    for (const c of convs) {
      const gap = gaps[c.norm];
      by[c.norm + "|" + c.vel] = weeks.map((k) => pointAt(gap, k, c.vel));
      const pt = pointAt(gap, last, c.vel);
      lastQuads.push(pt ? quadOf(pt) : null);
    }
    const held = lastQuads.filter((q) => q !== null && q === lastQuads[0]).length;
    const robust = lastQuads[0] !== null && held === convs.length;
    let stock = 0;
    for (let k = from; k <= last; k++) stock += x[t][k];
    return {
      t, group: ROTATION_FUNDS.find((f) => f.t === t).group, gap: sinceFirst(gaps), tails: by, quads: lastQuads, held, robust,
      last: { g: aligned.g[t][last], n: aligned.n[t][last], x: x[t][last], stock },
    };
  });
  return {
    v: ROTATION_FLOW_VERSION, status: "ok", asOf: dates[last], sessions: dates.length, from: dates[0],
    conventions: convs, weeks: weeks.map((k) => dates[k]), days: dates.slice(ROTATION_FIRST), warm: ROTATION_WARMUP - ROTATION_FIRST, funds, absent,
    group: { g: gross[last], n: net[last], stockFrom: dates[from], stockSessions: last - from + 1 },
  };
}
