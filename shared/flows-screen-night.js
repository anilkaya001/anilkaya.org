import { ownColumns } from "./flows-attrib.js";

export const EXTRAS_KEY = "universe-x";
export const PREVIOUS_KEY = "universe-prev";
export const EXTRAS_BYTES = 90 * 1024;
export const EXTRAS_LEAST = 30;
export const VOLUME_DAYS = 20;
export const SKEW_DTE = Object.freeze([15, 45]);

export const EXTRA_COLUMNS = Object.freeze([
  ["own", "usual days", 100], ["ivr", "index100", 1], ["skew", "vol", 1000], ["vov", "vol", 100], ["spr", "fraction", 1000], ["ovr", "ratio", 100], ["oi", "contracts", 1],
].map(([k, unit, scale]) => Object.freeze({ k, unit, scale })));

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const fin = (v) => typeof v === "number" && Number.isFinite(v);
const whole = (x) => (x < 0 ? -Math.round(-x) : Math.round(x)) + 0;
const TIE = 1 + 1e-12;
const said = (part, session) => (part && part.status === "ok" && part.asOf === session ? part : null);

function volumeRatio(today, volume, session) {
  const list = volume && volume.asOf === session && volume.vol && Array.isArray(volume.vol.x) ? volume.vol.x : null;
  if (!list || !fin(today) || !fin(volume.vol.s) || list.length <= VOLUME_DAYS) return null;
  const before = list.slice(-1 - VOLUME_DAYS, -1);
  if (!before.every((v) => fin(v) && v >= 0)) return null;
  const mean = (before.reduce((a, v) => a + v, 0) * 10 ** volume.vol.s) / VOLUME_DAYS;
  return mean > 0 ? today / mean : null;
}

export function ownMoves(relations, session) {
  const day = relations && relations.basis ? relations.basis.to : null, q = day === session ? ownColumns(relations) : null;
  return new Map(q ? q.t.map((t, i) => [t, q.z[i]]).filter(([, z]) => fin(z)).map(([t, z]) => [t, z / 100]) : []);
}

export function extrasOf({ card = null, cardX = null, hist = null, own = null } = {}, session) {
  const out = { ivr: null, skew: null, vov: null, spr: null, ovr: null, oi: null, own: fin(own) ? own : null };
  if (card && card.sessionDate === session) {
    const rows = card.panels && card.panels.volContext && card.panels.volContext.ivRank && card.panels.volContext.ivRank.rows, top = Array.isArray(rows) ? rows[0] : null;
    if (top && top.date === session && fin(top.rank1y) && top.rank1y >= 0 && top.rank1y <= 100) out.ivr = top.rank1y;
    const spread = card.engine && card.engine.liquidity ? card.engine.liquidity.medianRelSpread : null;
    if (fin(spread) && spread > 0) out.spr = spread;
  }
  if (cardX && cardX.sessionDate === session) {
    const skew = said(cardX.skew, session), dyn = said(cardX.ivDyn, session), volume = said(cardX.volume, session);
    if (skew && fin(skew.rr25) && fin(skew.dte) && skew.dte >= SKEW_DTE[0] && skew.dte <= SKEW_DTE[1]) out.skew = skew.rr25;
    if (dyn && fin(dyn.volOfVolRel) && dyn.volOfVolRel > 0) out.vov = dyn.volOfVolRel;
    if (volume && fin(volume.oi) && volume.oi >= 0) out.oi = volume.oi;
    if (volume) out.ovr = volumeRatio(volume.volume, hist && hist.sessionDate === session ? hist.volume : null, session);
  }
  return out;
}

export function buildExtras({ sessionDate, generatedAt, names, stored }) {
  const t = [], cols = Object.fromEntries(EXTRA_COLUMNS.map((c) => [c.k, []])), list = [...new Set(names)], own = ownMoves(stored("relations"), sessionDate);
  for (const name of list) {
    const v = extrasOf({ card: stored("card:" + name), cardX: stored("card-x:" + name), hist: stored("hist:" + name), own: own.get(name) }, sessionDate);
    if (EXTRA_COLUMNS.every((c) => v[c.k] === null)) continue;
    t.push(name);
    for (const { k, scale } of EXTRA_COLUMNS) cols[k].push(v[k] === null ? null : whole(v[k] * scale * TIE));
  }
  return {
    v: 1, status: t.length >= EXTRAS_LEAST ? "ok" : "thin", generatedAt, sessionDate, n: t.length, of: list.length, t,
    units: Object.fromEntries(EXTRA_COLUMNS.map((c) => [c.k, [c.unit, c.scale]])), cols,
    counts: Object.fromEntries(EXTRA_COLUMNS.map((c) => [c.k, cols[c.k].filter((x) => x !== null).length])),
  };
}

export function previousOf(held, sessionDate) {
  if (!DAY.test(String(sessionDate || ""))) return { keep: null, why: "tonight has no session date" };
  if (!held || held.status !== "ok" || !Array.isArray(held.t) || !held.cols) return { keep: null, why: "no universe is stored" };
  if (!DAY.test(String(held.sessionDate || ""))) return { keep: null, why: "the stored universe has no session date" };
  if (!(held.sessionDate < sessionDate)) return { keep: null, why: `the stored universe is of ${held.sessionDate}, not of an earlier session` };
  return { keep: held, why: null };
}
