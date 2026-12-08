import { FALL_MARKET, realDay } from "./flows-fall.js";
import { sessionsBetween } from "./flows-calendar.js";
import { sessionClose, sessionOpen } from "./flows-freshness.js";
import { fixedHalfUp } from "./flows-display-round.js";
import { tCritical975, wilson } from "./flows-stats.js";

export const FALL_OUT = Object.freeze({
  v: 1,
  horizons: Object.freeze([0, 1, 2, 3, 4, 5]),
  shown: Object.freeze([0, 1, 5]),
  restFloor: 1 / 26,
  bands: Object.freeze([
    Object.freeze({ id: "all", lo: 70, hi: 100 }),
    Object.freeze({ id: "70", lo: 70, hi: 79 }),
    Object.freeze({ id: "80", lo: 80, hi: 89 }),
    Object.freeze({ id: "90", lo: 90, hi: 100 }),
  ]),
  minSessions: 10,
  market: FALL_MARKET.t,
  r2Cap: 0.9,
  lookBack: 8,
  capBytes: 64 * 1024,
  statsBytes: 4096,
  recordRows: 720,
});

export const FALL_OUT_MISS = Object.freeze(["side", "price", "close", "scale", "time"]);

export const FALL_OUT_BEYOND_MISS = Object.freeze(["outcome", "market", "beta"]);

export const FALL_OUT_UNIVERSE_SQL = Object.freeze({
  session: "SELECT json_extract(payload, '$.sessionDate') AS session FROM flows_payload WHERE id = 'universe' AND json_valid(payload)",
  cols: "SELECT json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.t') AS t, json_extract(payload, '$.cols.px') AS px, " +
    "json_extract(payload, '$.cols.sig') AS sig, json_extract(payload, '$.units') AS units FROM flows_payload WHERE id = 'universe' AND json_valid(payload)",
  rel: "SELECT json_extract(payload, '$.status') AS status, json_extract(payload, '$.basis.market') AS market, json_extract(payload, '$.t') AS t, " +
    "json_extract(payload, '$.bm') AS bm, json_extract(payload, '$.r2') AS r2 FROM flows_payload WHERE id = 'relations' AND json_valid(payload)",
});

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const round = (v, dp) => {
  if (!finite(v)) return null;
  const r = Number(fixedHalfUp(Math.abs(v), dp));
  return r === 0 ? 0 : v < 0 ? -r : r;
};

export const sideOf = (r) => (r === "c" ? 1 : r === "p" ? -1 : null);

export function restOf(session, ss, clock = null) {
  if (!realDay(session) || !finite(ss)) return null;
  const open = sessionOpen(session);
  const close = sessionClose(session, clock);
  if (!finite(open) || !finite(close) || !(close > open)) return null;
  return Math.min(1, Math.max(FALL_OUT.restFloor, (close - ss) / (close - open)));
}

export function outcomeOf(c, { session, h, close, sig, clock = null } = {}) {
  if (!c || typeof c !== "object" || !Number.isSafeInteger(h) || h < 0) return { why: "time" };
  const side = sideOf(c.r);
  if (side === null) return { why: "side" };
  if (!finite(c.ssp) || !(c.ssp > 0)) return { why: "price" };
  if (!finite(close) || !(close > 0)) return { why: "close" };
  if (!finite(sig) || !(sig > 0)) return { why: "scale" };
  const rest = restOf(session, c.ss, clock);
  if (rest === null) return { why: "time" };
  const ret = Math.log(close / c.ssp);
  const z = ret / (sig * Math.sqrt(rest + h));
  return { side, rest, ret, z, signed: side * z };
}

export function universeCloses({ session = null, t = null, px = null, sig = null, units = null } = {}) {
  if (!realDay(session) || !Array.isArray(t)) return null;
  const scaleOf = (key) => {
    const u = units && Array.isArray(units[key]) ? units[key] : null;
    return u && finite(u[1]) && u[1] > 0 ? u[1] : null;
  };
  const pxScale = scaleOf("px");
  const sigScale = scaleOf("sig");
  const read = (col, scale, i) => (Array.isArray(col) && scale !== null && finite(col[i]) && col[i] > 0 ? col[i] / scale : null);
  const names = new Map();
  for (let i = 0; i < t.length; i++) {
    if (typeof t[i] !== "string" || !t[i] || names.has(t[i])) continue;
    names.set(t[i], { px: read(px, pxScale, i), sig: read(sig, sigScale, i) });
  }
  return { session, names };
}

export function relationsFits({ status = null, market = null, t = null, bm = null, r2 = null } = {}) {
  if (status !== "ok" || market !== FALL_OUT.market || !Array.isArray(t) || !Array.isArray(bm) || !Array.isArray(r2)) return null;
  const names = new Map();
  for (let i = 0; i < t.length; i++) {
    if (typeof t[i] !== "string" || !t[i] || names.has(t[i]) || !finite(bm[i]) || !finite(r2[i]) || r2[i] < 0 || r2[i] > 100) continue;
    names.set(t[i], { beta: bm[i] / 100, r2: r2[i] / 100 });
  }
  return { names };
}

export function beyondOf(c, o, { h, sig, mclose = null, fit = null } = {}) {
  if (!c || !o || o.why || !finite(o.ret) || !finite(o.rest) || !Number.isSafeInteger(h) || h < 0 || !finite(sig) || !(sig > 0)) return { why: "outcome" };
  if (!finite(c.ssm) || !(c.ssm > 0) || !finite(mclose) || !(mclose > 0)) return { why: "market" };
  if (!fit || !finite(fit.beta) || !finite(fit.r2) || fit.r2 < 0 || fit.r2 > 1) return { why: "beta" };
  const mret = Math.log(mclose / c.ssm);
  const aret = o.ret - fit.beta * mret;
  const scale = sig * Math.sqrt(1 - Math.min(FALL_OUT.r2Cap, fit.r2));
  const z = aret / (scale * Math.sqrt(o.rest + h));
  return { mret, aret, z, signed: o.side * z };
}

function band(s) {
  return FALL_OUT.bands.filter((b) => finite(s) && s >= b.lo && s <= b.hi).map((b) => b.id);
}

export function statsOf(rows) {
  const stats = {};
  for (const b of FALL_OUT.bands) stats[b.id] = { n: 0, sum: 0, hits: 0, bn: 0, bsum: 0, bhits: 0 };
  for (const r of rows) {
    const signed = r[2] * r[4];
    const beyond = finite(r[6]) ? r[2] * r[6] : null;
    for (const id of band(r[1])) {
      const s = stats[id];
      s.n++;
      s.sum = round(s.sum + signed, 3);
      if (signed > 0) s.hits++;
      if (beyond === null) continue;
      s.bn++;
      s.bsum = round(s.bsum + beyond, 3);
      if (beyond > 0) s.bhits++;
    }
  }
  return stats;
}

export function fallOutDoc(day, uni, { h, at, writtenAt, clock = null, fits = null } = {}) {
  if (!day || typeof day !== "object" || !realDay(day.session) || !Array.isArray(day.clusters)) return null;
  if (!uni || !(uni.names instanceof Map) || !realDay(uni.session) || uni.session !== at) return null;
  if (!Number.isSafeInteger(h) || !FALL_OUT.horizons.includes(h) || sessionsBetween(day.session, at) !== h) return null;
  const rows = [];
  const miss = Object.fromEntries(FALL_OUT_MISS.map((k) => [k, 0]));
  const missB = Object.fromEntries(FALL_OUT_BEYOND_MISS.map((k) => [k, 0]));
  const m = uni.names.get(FALL_OUT.market) || null;
  let nb = 0;
  for (const c of day.clusters) {
    if (!c || typeof c.id !== "string" || !c.id) continue;
    const u = uni.names.get(c.t) || null;
    const o = outcomeOf(c, { session: day.session, h, close: u ? u.px : null, sig: u ? u.sig : null, clock });
    if (o.why) { miss[o.why]++; missB.outcome++; continue; }
    const fit = fits && fits.names instanceof Map ? fits.names.get(c.t) || null : null;
    const b = beyondOf(c, o, { h, sig: u.sig, mclose: m ? m.px : null, fit });
    if (b.why) missB[b.why]++;
    else nb++;
    rows.push([c.id, finite(c.s) ? c.s : null, o.side, round(o.ret, 5), round(o.z, 3), b.why ? null : round(b.aret, 5), b.why ? null : round(b.z, 3)]);
  }
  return {
    v: FALL_OUT.v, session: day.session, h, at, writtenAt: finite(writtenAt) ? new Date(writtenAt).toISOString() : null,
    n: rows.length, miss, nb, missB, rows, stats: statsOf(rows),
  };
}

const bytesOf = (text) => new TextEncoder().encode(text).length;

export function fallOutText(doc) {
  if (!doc) return null;
  const text = JSON.stringify(doc);
  return bytesOf(text) <= FALL_OUT.capBytes && bytesOf(JSON.stringify(doc.stats)) <= FALL_OUT.statsBytes ? text : null;
}

export function readFallOut(text, session) {
  let doc = null;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!doc || typeof doc !== "object" || doc.v !== FALL_OUT.v || doc.session !== session || !Number.isSafeInteger(doc.h) || !Array.isArray(doc.rows)) return null;
  return doc;
}

export function fallOutDue(dayHeld, universeSession) {
  if (!realDay(universeSession)) return [];
  const out = [];
  for (const d of dayHeld) {
    if (!realDay(d)) continue;
    const h = sessionsBetween(d, universeSession);
    if (Number.isSafeInteger(h) && FALL_OUT.horizons.includes(h)) out.push([d, h]);
  }
  return out;
}

function clusteredVar(G, N, per, centre) {
  let ss = 0;
  for (const [n, v] of per) ss += (v - n * centre) * (v - n * centre);
  return ((G / (G - 1)) * ss) / (N * N);
}

export function meanInterval(G, N, per, centre) {
  if (G < 2 || N < 1) return null;
  const se = Math.sqrt(clusteredVar(G, N, per, centre));
  const t = tCritical975(G - 1);
  return t === null || !finite(se) ? null : [centre - t * se, centre + t * se];
}

export function shareInterval(G, N, per, p) {
  if (G < 2 || N < 1 || !finite(p) || p < 0 || p > 1) return null;
  const iid = (p * (1 - p)) / N;
  const vc = clusteredVar(G, N, per, p);
  const nEff = iid > 0 && vc > 0 ? Math.min(N, Math.max(G, iid * N / vc)) : iid > 0 ? N : G;
  return wilson(p, nEff);
}

function cellOf(per) {
  const G = per.length;
  const N = per.reduce((a, s) => a + s.n, 0);
  if (!N) return { n: 0, g: 0, status: "none", mean: null, meanCi: null, hit: null, hitCi: null };
  const mean = per.reduce((a, s) => a + s.sum, 0) / N;
  const hit = per.reduce((a, s) => a + s.hits, 0) / N;
  const meanCi = meanInterval(G, N, per.map((s) => [s.n, s.sum]), mean);
  const hitCi = shareInterval(G, N, per.map((s) => [s.n, s.hits]), hit);
  return {
    n: N, g: G, status: G < FALL_OUT.minSessions ? "thin" : "ok",
    mean: round(mean, 3), meanCi: meanCi ? [round(meanCi[0], 3), round(meanCi[1], 3)] : null,
    hit: round(hit, 4), hitCi: hitCi ? [round(hitCi[0], 4), round(hitCi[1], 4)] : null,
  };
}

export function fallRecord(rows) {
  const by = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || !realDay(row.session) || !Number.isSafeInteger(row.h) || !row.stats || typeof row.stats !== "object") continue;
    const key = row.h;
    if (!by.has(key)) by.set(key, new Map());
    const sessions = by.get(key);
    if (!sessions.has(row.session)) sessions.set(row.session, row.stats);
  }
  const cells = [];
  let through = null;
  const allSessions = new Set();
  for (const h of FALL_OUT.horizons) {
    const sessions = by.get(h) || new Map();
    for (const [d] of sessions) { allSessions.add(d); if (through === null || d > through) through = d; }
    for (const b of FALL_OUT.bands) {
      const raw = [];
      const beyond = [];
      for (const [, st] of sessions) {
        const s = st[b.id];
        if (!s || typeof s !== "object") continue;
        if (Number.isSafeInteger(s.n) && s.n > 0 && finite(s.sum) && Number.isSafeInteger(s.hits)) raw.push({ n: s.n, sum: s.sum, hits: s.hits });
        if (Number.isSafeInteger(s.bn) && s.bn > 0 && finite(s.bsum) && Number.isSafeInteger(s.bhits)) beyond.push({ n: s.bn, sum: s.bsum, hits: s.bhits });
      }
      cells.push({ h, band: b.id, ...cellOf(raw), beyond: cellOf(beyond) });
    }
  }
  return { v: FALL_OUT.v, sessions: allSessions.size, through, minSessions: FALL_OUT.minSessions, cells };
}

export function attachOutcomes(day, outs) {
  if (!day || typeof day !== "object" || !Array.isArray(day.clusters)) return day;
  const by = new Map();
  const byB = new Map();
  for (const o of Array.isArray(outs) ? outs : []) {
    if (!o || o.session !== day.session || !Array.isArray(o.rows)) continue;
    for (const r of o.rows) {
      if (!Array.isArray(r) || typeof r[0] !== "string" || !finite(r[4]) || (r[2] !== 1 && r[2] !== -1)) continue;
      if (!by.has(r[0])) by.set(r[0], {});
      by.get(r[0])[o.h] = round(r[2] * r[4], 3);
      if (!finite(r[6])) continue;
      if (!byB.has(r[0])) byB.set(r[0], {});
      byB.get(r[0])[o.h] = round(r[2] * r[6], 3);
    }
  }
  const through = (Array.isArray(outs) ? outs : []).filter((o) => o && o.session === day.session).map((o) => o.h);
  return {
    ...day, outH: [...new Set(through)].sort((a, b) => a - b),
    clusters: day.clusters.map((c) => ({ ...c, out: by.get(c.id) || null, outB: byB.get(c.id) || null })),
  };
}
