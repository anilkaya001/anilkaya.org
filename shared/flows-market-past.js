import { LIVE_BUDGET, stripNames } from "./flows-live.js";
import { focusStripNames } from "./flows-focus.js";
import { stocksOf } from "./flows-day-story.js";
import { MARKET_YEAR, marketYear, placeAt, rungsOf, volFit } from "./flows-market-year.js";
import { alongDays, buildMarketDossier, closesOf, gapsOf, indexSteps, stepsOf, usualOf } from "./flows-market-dossier.js";
import { heldCodes } from "./flows-market-themes.js";
import { OFTEN_LEAST, PAST_CODES, hexOf } from "./flows-market-often.js";

export const MARKET_PAST = Object.freeze({ liveNames: 60 });

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);

function netsOf(tide, session) {
  const t = obj(tide), cols = list(t.cols), d = cols.indexOf("d"), k = cols.indexOf("net");
  return d < 0 || k < 0 ? new Map() : new Map(list(t.days).filter((r) => Array.isArray(r) && r[d] <= session && finite(r[k])).map((r) => [r[d], r[k]]));
}

export function pastOf(year, { tide, spy, session }) {
  const T = year.days.length - 1, steps = indexSteps(tide, session), usual = usualOf(steps.map((s) => s.r)), move = alongDays(steps, year.days);
  const other = stepsOf(closesOf(spy, session)), wide = usualOf(other.map((s) => s.r)), spyMove = alongDays(other, year.days), nets = netsOf(tide, session), all = [...nets.values()];
  if (usual === null || T < OFTEN_LEAST) return null;
  const fit = volFit(year.iv, move), extra = fit ? fit.extra : null, held = Object.fromEntries(PAST_CODES.map((c) => [c, new Uint8Array(T)])), seen = new Uint8Array(T), priced = new Uint8Array(T);
  for (let j = 0; j < T; j++) {
    const net = nets.has(year.days[j]) ? nets.get(year.days[j]) : NaN;
    if (![move[j], year.up[j], net].every(Number.isFinite)) continue;
    seen[j] = 1;
    priced[j] = Number.isFinite(year.iv[j]) && extra && Number.isFinite(extra[j]) ? 1 : 0;
    const facts = {
      "index.day": move[j] / 100, "index.times": Math.abs(Math.log(1 + move[j] / 100)) / usual, "index.spyDay": spyMove[j] / 100, "index.spyTimes": wide === null ? NaN : Math.abs(Math.log(1 + spyMove[j] / 100)) / wide,
      "breadth.up": year.up[j], "breadth.down": year.down[j], "vol.median": year.iv[j], "vol.up": year.ivUp[j], "vol.down": year.ivDown[j],
      "tide.net": net, "tide.year": all.filter((v) => v < net).length / Math.max(1, all.length - 1), "tide.size": all.filter((v) => Math.abs(v) < Math.abs(net)).length / Math.max(1, all.length - 1),
      "sectors.spread": year.spread[j], "sectors.bestDay": year.hi[j], "sectors.worstDay": year.lo[j],
    }, places = { "vol.extra": extra ? placeAt(extra, j) : null, "sectors.spread": placeAt(year.spread, j) };
    const reader = { settled: true, who: "stocks", v: (id) => (finite(facts[id]) ? facts[id] : null), said: () => null, any: () => null, has: () => false, place: (id) => (places[id] ? places[id].p : null) };
    for (const code of heldCodes(reader)) if (held[code]) held[code][j] = 1;
  }
  const count = (xs) => xs.reduce((a, v) => a + v, 0), n = count(seen), m = count(priced);
  return n < OFTEN_LEAST ? null : { from: year.days[0], n, seen: hexOf(seen), ...(m >= OFTEN_LEAST ? { m, priced: hexOf(priced) } : {}), held: Object.fromEntries(PAST_CODES.filter((c) => held[c].some(Boolean)).map((c) => [c, hexOf(held[c])])) };
}

export function yardOf(all, live, move) {
  const fit = live ? volFit(live.iv, move) : null, gaps = gapsOf(all, move);
  return {
    spread: rungsOf(all.spread), ahead: rungsOf(gaps.ahead), behind: rungsOf(gaps.behind),
    ...(live ? { up: rungsOf(live.up), iv: rungsOf(live.iv), ...(fit ? { fit: [Math.round(1e4 * fit.slope) / 1e4, Math.round(1e4 * fit.base) / 1e4, fit.n], extra: rungsOf(fit.extra) } : {}) } : {}),
  };
}

export function placeOn(rungs, v) {
  const q = list(rungs), n = q.length - 1;
  if (n < 1 || !finite(v)) return null;
  if (v <= q[0]) return 0;
  if (v >= q[n]) return 1;
  let i = 1;
  while (q[i] < v) i += 1;
  return Math.round((1000 * (i - 1 + (v - q[i - 1]) / (q[i] - q[i - 1]))) / n) / 1000;
}

const liveRoster = (inp) => new Set(stripNames({ long: names(inp.long), short: names(inp.short), watch: names(inp.watch), focus: focusStripNames(inp.focus || null, LIVE_BUDGET.stripFocusMax).names }));
const names = (board) => list(obj(board).rows).map((r) => obj(r).t).filter((t) => typeof t === "string");

export function nightDossier(inputs, { session, generatedAt = null, cardOf = () => null, histOf = () => null, least = MARKET_YEAR.names } = {}) {
  const inp = obj(inputs), stocks = stocksOf(inp.universe, session), roster = liveRoster(inp);
  const year = stocks ? marketYear({ stocks, session, cardOf, histOf }, { names: least }) : null, live = year ? marketYear({ stocks: stocks.filter((s) => roster.has(s.t)), session, cardOf }, { names: Math.min(least, MARKET_PAST.liveNames) }) : null;
  return buildMarketDossier({ ...inp, year }, { session, generatedAt, extend: (out, ctx) => {
    if (!year || !ctx.move) return null;
    const night = pastOf(year, { tide: inp.tide, spy: inp.spy, session }), close = live ? pastOf(live, { tide: inp.tide, spy: inp.spy, session }) : null;
    return { yard: yardOf(year, live, ctx.move), ...(night || close ? { past: { ...(night ? { night } : {}), ...(close ? { close } : {}) } } : {}) };
  } });
}
