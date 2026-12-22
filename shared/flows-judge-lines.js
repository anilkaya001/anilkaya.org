import { beyondUsual, ownPath, ownTypical, reactionOf, roundTo, standing, usualMove } from "./flows-reaction.js";
import { CLASSES } from "./flows-judge.js";

const num = (x) => typeof x === "number" && Number.isFinite(x);
const list = (x) => (Array.isArray(x) ? x : []);

export const MARKET = "SPY";
const MINUTE = 60000;

export function pricesOf({ series, strips, relations = null, usual = null }) {
  if (!series || !strips || series.session !== strips.session || !series.base || !series.cols || !series.cols.px || !strips.rows) return null;
  const at = list(series.t).map((x) => Date.parse(x)), prevAt = list(strips.fields).indexOf("prev"), pxAt = list(strips.fields).indexOf("px"), scale = series.scale && num(series.scale.px) ? series.scale.px : 0.01;
  const together = strips.fresh ? Math.abs(Date.parse(strips.fresh.readAt) - at[at.length - 1]) < MINUTE : false;
  const sheet = (t) => {
    const row = strips.rows[t], px = series.cols.px[t], base = series.base[t], prev = prevAt >= 0 && Array.isArray(row) ? row[prevAt] : null;
    return Array.isArray(px) && num(base) && num(prev) && prev > 0 ? { prev, now: together && pxAt >= 0 && num(row[pxAt]) && row[pxAt] > 0 ? row[pxAt] / prev - 1 : null, px: at.map((_, i) => (num(px[i]) ? base + px[i] * scale : null)) } : null;
  };
  const market = sheet(MARKET);
  if (!at.length || !at.every(num) || !market) return null;
  const known = relations && Array.isArray(relations.t) ? new Map(relations.t.map((t, i) => [t, i])) : new Map(), part = (key, t) => { const v = known.has(t) ? list(relations && relations[key])[known.get(t)] : null; return num(v) ? v / 100 : null; };
  const days = usual || new Map(), held = new Map();
  const of = (t) => {
    if (held.has(t)) return held.get(t);
    const own = t === MARKET ? null : sheet(t), ownDay = ownTypical(days.get(t), part("r2", t));
    held.set(t, own && usualMove(ownDay) !== null ? { ownDay, whole: own.now ?? own.px.map((p) => (num(p) && p > 0 ? p / own.prev - 1 : null)).findLast(num) ?? null, path: ownPath({ px: own.px, prev: own.prev, market, beta: part("bm", t) }) } : null);
    return held.get(t);
  };
  return { session: series.session, at, asOf: at[at.length - 1], of };
}

const KEPT = 7;
const kept = (r) => ({ ...r, share: roundTo(r.share, KEPT), before: roundTo(r.before, KEPT), after: roundTo(r.after, KEPT), near: roundTo(r.near, KEPT), day: roundTo(r.day, KEPT), basis: "market" });

export function lineOf(prices, t, from, opens) {
  const p = prices ? prices.of(t) : null, r = p ? reactionOf({ at: prices.at, own: p.path, from, opens, ownDay: p.ownDay }) : null;
  return r ? kept(r) : null;
}

export function withLines(stories, prices, opens) {
  return stories.map((s) => {
    const lines = s.n.map((t) => [t, lineOf(prices, t, s.f, opens)]).filter(([, l]) => l);
    const { l, ...rest } = s;
    return lines.length ? { ...rest, l: Object.fromEntries(lines) } : rest;
  });
}

export function pathsOf(stories, prices, opens) {
  const k = prices ? prices.at.findIndex((t) => t >= opens) : -1, names = k < 0 ? [] : [...new Set(stories.flatMap((s) => s.n))].filter((t) => prices.of(t)).sort();
  if (!names.length) return null;
  const at = prices.at.slice(k), bp = (x) => (num(x) ? Math.round(Math.expm1(x) * 10000) + 0 : null);
  return { from: at[0], usual: Object.fromEntries(names.map((t) => [t, bp(usualMove(prices.of(t).ownDay))])), whole: Object.fromEntries(names.map((t) => [t, num(prices.of(t).whole) ? Math.round(prices.of(t).whole * 10000) + 0 : null])), m: at.map((t) => Math.round(100 * (t - at[0]) / MINUTE) / 100), of: Object.fromEntries(names.map((t) => [t, prices.of(t).path.slice(k).map(bp)])) };
}

export function movedOf(stories, t) {
  return standing(stories.map((s) => ({ class: CLASSES[s.c] ?? null, line: s.l ? s.l[t] ?? null : null })));
}

export function bestOf(story) {
  const lines = Object.entries(story.l || {}).filter(([, l]) => l.state !== "wait");
  if (!lines.length) return null;
  const [of, line] = lines.sort((a, b) => beyondUsual(b[1]) - beyondUsual(a[1]) || Math.abs(b[1].near ?? 0) - Math.abs(a[1].near ?? 0) || (a[0] < b[0] ? -1 : 1))[0];
  return { of, line };
}
