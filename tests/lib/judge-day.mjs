import { pathsOf, pricesOf, withLines } from "../../shared/flows-judge-lines.js";
import { emptyView, nameBody, nameView, newsWindow, shortKey, viewBody, withJudged } from "../../shared/flows-judge-view.js";
import { newsKey } from "../../shared/flows-news.js";

const MIN = 60000;
const LEVEL = Object.freeze({ minor: 1, real: 2, major: 3 });
export const T = (iso) => Date.parse(iso);

export const newsRow = (x) => ({ headline: x.text, source: x.source || "room", createdAt: new Date(x.at).toISOString(), createdAtMs: x.at, major: x.level === "major", sentiment: null, tickers: x.names || [], tags: [] });

export function judgedDay({ now, names = {}, market = () => 0, headlines = [], reads = null, step = 5, late = () => 0, knows = [], asOf = now, left = 0, wait = null, session = null }) {
  const w = newsWindow(session === null ? now : T(session + "T20:00:00Z")), at = [];
  for (let t = w.bell + step * MIN; t <= Math.min(reads === null ? now : reads, w.close); t += step * MIN) at.push(t + 1000 * late(at.length));
  const minute = (t) => (t - w.bell) / MIN, all = { SPY: { prev: 600, beta: 0, own: (m) => market(m) }, ...names }, series = { session: w.session, t: at.map((t) => new Date(t).toISOString()), base: {}, scale: { px: 0.01 }, cols: { px: {} } }, strips = { session: w.session, fields: ["prev"], rows: {} };
  for (const [t, x] of Object.entries(all)) {
    const px = at.map((q) => { const m = minute(q), own = x.own(m); return own === null ? null : Math.round(x.prev * Math.exp((t === "SPY" ? 0 : x.beta * market(m)) + own) * 100); }), base = px.find((v) => v !== null);
    if (base === undefined) continue;
    series.base[t] = base / 100;
    series.cols.px[t] = px.map((v) => (v === null ? null : v - base));
    strips.rows[t] = [x.prev];
  }
  const own = Object.keys(names), relations = { t: own, bm: own.map((t) => Math.round(names[t].beta * 100)), r2: own.map((t) => Math.round((names[t].r2 || 0) * 100)) };
  const prices = at.length ? pricesOf({ series, strips, relations, usual: new Map(own.map((t) => [t, names[t].usual])) }) : null;
  const told = headlines.map((x) => ({ id: shortKey(newsKey(newsRow(x))), h: x.text, s: x.source || "room", at: x.at, f: x.from || x.at, k: x.kind || "other", c: x.level ? LEVEL[x.level] : null, n: x.names || [], u: x.unsure || [], m: x.told || 1, how: "model" }));
  const stories = prices ? withLines(told, prices, w.bell) : told;
  const view = { ...emptyView(w), at: asOf, prices: prices ? prices.asOf : null, heard: asOf, wait, since: w.from - MIN, upto: now, left, rows: Object.fromEntries(told.map((s) => [s.id, s.id])), stories, knows: [...own, ...knows].join(" "), paths: prices ? pathsOf(stories, prices, w.bell) : null };
  return { view, prices, window: w, at, session: w.session };
}

export const cardJudge = (day, t, now) => nameView(day.view, t, now);
export const dayBody = (day, now) => viewBody(day.view, now);
export const newsBody = (day, rows, now) => withJudged({ status: "ok", generatedAt: new Date(now).toISOString(), rows }, day.view, newsKey, now);
export const nameHeads = (day, t, now, past = []) => nameBody(t, past, { now, view: day.view });

export const pastRow = ({ at, text, story = text, kind = "other", level = 2, day, line = null }) => ({ t: null, story, text, source: "room", at, day, kind, level, line: line ? JSON.stringify(line) : null });
