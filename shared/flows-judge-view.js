import { CLASSES, JUDGE_VERSION, KINDS, wordOf } from "./flows-judge.js";
import { storyOf, tellingOf } from "./flows-judge-story.js";
import { bestOf, movedOf } from "./flows-judge-lines.js";
import { beyondUsual, clockOf, reactionSaid } from "./flows-reaction.js";
import { closeMinutes, easternDay, easternInstant, isTradingDay, nextTradingDay, prevTradingDay, sessionClose, sessionOpen } from "./flows-freshness.js";

export const VIEW = Object.freeze({ V: 2, ROWS: 600, STORIES: 80, TOP: 24, HEADS: 6, OPENS: 4 * 60, DAYS: 30, TRIES: 3, HALF_H: 6, STALE_MIN: 60, UNSURE: 1.5, MEASURED: 1.1 });

export function judgeMode(env) {
  const raw = env && typeof env.FLOWS_JUDGE === "string" ? env.FLOWS_JUDGE.trim() : "";
  return raw === "on" || raw === "owner" ? raw : "off";
}

export const judgeOpen = (env, owner) => judgeMode(env) === "on" || judgeMode(env) === "owner" && owner === true;

const num = (x) => typeof x === "number" && Number.isFinite(x);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const iso = (ms) => (num(ms) ? new Date(ms).toISOString() : null);

export function shortKey(id) {
  const text = String(id), bar = text.indexOf("|");
  let h = 2166136261;
  for (let i = bar + 1; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return text.slice(0, bar < 0 ? 0 : bar) + "." + h.toString(36);
}

export function newsWindow(at, clock = null) {
  const day = easternDay(at);
  const session = isTradingDay(day, clock) && at >= easternInstant(day, VIEW.OPENS) ? day : prevTradingDay(day, clock);
  return { session, from: sessionClose(prevTradingDay(session, clock), clock), opens: easternInstant(session, VIEW.OPENS), bell: sessionOpen(session), close: sessionClose(session, clock) };
}

export function sessionOfNews(at, clock = null) {
  const day = easternDay(at);
  return isTradingDay(day, clock) && at < easternInstant(day, closeMinutes(day, clock)) ? day : nextTradingDay(day, clock);
}

export function sessionHours(from, to, clock = null) {
  if (!num(from) || !num(to) || to <= from) return 0;
  let sum = 0, day = easternDay(from);
  if (!isTradingDay(day, clock)) day = nextTradingDay(day, clock);
  for (let i = 0; i < 40 && day; i++) {
    const open = sessionOpen(day), close = sessionClose(day, clock);
    if (open >= to) break;
    sum += Math.max(0, Math.min(close, to) - Math.max(open, from));
    day = nextTradingDay(day, clock);
  }
  return sum / HOUR;
}

export const toldOf = (view) => new Set(Object.values(view.rows)).size;

export const heatOf = (s, now, clock = null) => (s.c === null ? VIEW.UNSURE : s.c) * 2 ** (-sessionHours(s.at, now, clock) / VIEW.HALF_H);

export const homeHeat = (s, now, clock = null) => heatOf(s, now, clock) * (beyondUsual((bestOf(s) || {}).line) ? VIEW.MEASURED : 1);

export const byHeat = (stories, now, clock = null, heat = heatOf) => stories.map((s) => [heat(s, now, clock), s]).sort((a, b) => b[0] - a[0] || b[1].at - a[1].at).map(([, s]) => s);

export const emptyView = (w) => ({
  v: VIEW.V, by: JUDGE_VERSION, kind: "headlines", session: w.session, from: w.from, opens: w.opens, at: null, seen: { live: 0, nightly: 0, series: 0 },
  heard: null, wait: null, since: null, upto: null, left: 0, tries: {}, rows: {}, stories: [], maybe: {}, knows: "", prices: null, paths: null, kept: null,
});

export function readView(text) {
  let doc = null;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!doc || typeof doc !== "object" || doc.v !== VIEW.V || doc.by !== JUDGE_VERSION || doc.kind !== "headlines" || !DAY.test(String(doc.session))) return null;
  if (!num(doc.from) || !num(doc.opens) || !doc.rows || typeof doc.rows !== "object" || !Array.isArray(doc.stories) || !doc.maybe || typeof doc.maybe !== "object" || Array.isArray(doc.maybe) || typeof doc.knows !== "string") return null;
  if (!doc.stories.every((s) => s && typeof s.id === "string" && typeof s.h === "string" && num(s.at) && num(s.f) && Array.isArray(s.n) && Array.isArray(s.u))) return null;
  if (!doc.seen || !["live", "nightly", "series"].every((k) => num(doc.seen[k])) || !doc.tries || typeof doc.tries !== "object") return null;
  return num(doc.since) && num(doc.upto) || doc.since === null && doc.upto === null ? doc : null;
}

export function spanOf(body, until) {
  const rows = body && Array.isArray(body.rows) ? body.rows : [], rest = body && Array.isArray(body.rest) ? body.rest : [];
  if (!rows.length || body.majorRead || num(body.shed) && body.shed > rest.length) return null;
  const times = [...rows.map((r) => (r ? r.createdAtMs : null)), ...rest.map((r) => (Array.isArray(r) ? r[0] : null))].filter((t) => num(t) && t <= until);
  return times.length ? [Math.min(...times), Math.max(...times)] : null;
}

export function watched({ since, upto }, spans) {
  const all = [since === null ? null : [since, upto], ...spans].filter(Boolean).sort((a, b) => b[1] - a[1]);
  if (!all.length) return { since: null, upto: null };
  let [from, to] = all[0];
  for (const [lo, hi] of all) if (hi >= from) from = Math.min(from, lo);
  return { since: from, upto: to };
}

const fresh = (r, key) => ({ id: r.story || key, h: r.text, s: r.source, at: r.at, f: r.at, k: r.kind, c: r.level, n: r.names, u: r.unsure, m: 1, how: r.how === "rule" ? "rule" : "model" });

const telling = (s, said) => ({ ...tellingOf({ text: s.h, at: s.at, kind: s.k, names: s.n }, s.n.map((t) => said(t)).filter(Boolean)), story: s.id });

export function foldRows(view, judged, said = () => null, now = null, clock = null) {
  const stories = view.stories.map((s) => ({ ...s })), at = new Map(stories.map((s) => [s.id, s])), rows = { ...view.rows }, placed = [];
  const others = stories.map((s) => telling(s, said));
  for (const r of [...judged].sort((a, b) => Number(Boolean(a.like)) - Number(Boolean(b.like)) || a.at - b.at)) {
    const key = shortKey(r.id), me = tellingOf({ text: r.text, at: r.at, kind: r.kind, names: r.names }, r.names.map((t) => said(t)).filter(Boolean));
    const like = r.like ? rows[shortKey(r.like)] : null, told = r.story && at.has(r.story) ? r.story : like && at.has(like) ? like : null;
    const found = told !== null ? told : r.how === "rule" ? null : (storyOf(me, others) || { id: null }).id;
    let s = found === null ? null : at.get(found);
    if (s && !(key in rows)) {
      const edited = r.at === s.at && r.source === s.s;
      if (!edited) s.m++;
      s.f = Math.min(s.f, r.at);
      if (r.at >= s.at && (edited || r.how !== "repeat")) Object.assign(s, { h: r.text, s: r.source, at: r.at, c: r.level });
    } else if (!s) {
      s = fresh(r, key);
      stories.push(s);
      at.set(s.id, s);
    }
    others.push({ ...me, story: s.id });
    rows[key] = s.id;
    placed.push({ ...r, story: s.id });
  }
  const kept = Object.keys(rows).sort().reverse().slice(0, VIEW.ROWS), seen = now ?? stories.reduce((m, s) => Math.max(m, s.at), 0);
  return { placed, view: { ...view, rows: Object.fromEntries(kept.map((k) => [k, rows[k]])), stories: byHeat(stories, seen, clock).slice(0, VIEW.STORIES) } };
}

export const wholeOf = (view) => view.left === 0 && view.wait === null && num(view.since) && view.since <= view.opens && !Object.values(view.tries).some((n) => n >= VIEW.TRIES);

export function maybeOf(held, told, from) {
  const out = new Map(Object.entries(held).filter(([, at]) => num(at) && at >= from));
  for (const [at, names] of told) if (at >= from) for (const t of names) out.set(t, Math.max(at, out.get(t) ?? at));
  return Object.fromEntries([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

export function namedAnywhere(view, t) {
  return Object.hasOwn(view.maybe, t) || view.stories.some((s) => s.n.includes(t) || s.u.includes(t));
}

export const knownTo = (view, t) => (" " + view.knows + " ").includes(" " + t + " ");

const dayWord = (day) => MONTHS[Number(day.slice(5, 7)) - 1] + " " + Number(day.slice(8, 10));

const turkishDay = (ms) => new Date(ms + 3 * HOUR).toISOString().slice(0, 10);

export function noneOf(view, t) {
  if (!wholeOf(view) || !knownTo(view, t) || namedAnywhere(view, t)) return null;
  const all = view.since <= view.from, since = all ? view.from : view.opens, last = turkishDay(view.upto);
  if (view.upto <= since) return null;
  const start = all ? dayWord(easternDay(view.from)) + "\u2019s close" : clockOf(since).replace(" TRT", "");
  return { since: iso(since), upto: iso(view.upto), said: `No headline from ${start} to ${clockOf(view.upto)}${last > view.session ? " on " + dayWord(last) : ""} names it.` };
}

export function statusOf(view, now, clock = null) {
  if (!view) return "pending";
  const late = VIEW.STALE_MIN * MINUTE, w = newsWindow(now, clock);
  if (num(view.wait) && now - view.wait >= late) return "stale";
  if (now >= sessionOpen(view.session) + late && Math.min(now, sessionClose(view.session, clock)) - (view.at ?? 0) >= late) return "stale";
  return view.session !== w.session && now - w.opens >= late ? "stale" : "ok";
}

const spanOfDay = (view, clock) => Math.round((sessionClose(view.session, clock) - sessionOpen(view.session)) / MINUTE);

const shownLine = (l) => (l && l.state !== "wait" ? { state: l.state, said: reactionSaid(l), share: l.share, before: l.before, after: l.after, near: l.near, day: l.day, by: iso(l.by), asOf: iso(l.asOf), step: l.step, basis: l.basis } : null);

export const early = (view) => view.prices === null || Boolean(view.paths) && Array.isArray(view.paths.m) && view.paths.m.length < 2;

export function storyShown(s, t = null, soon = false) {
  const best = t === null ? bestOf(s) : { of: t, line: s.l ? s.l[t] ?? null : null };
  const line = best ? shownLine(best.line) : null, wait = !line && s.n.some((k) => (t === null || k === t) && (soon || Boolean(s.l && s.l[k] && s.l[k].state === "wait")));
  return {
    id: s.id, h: s.h, s: s.s, at: iso(s.at), from: iso(s.f), kind: KINDS.includes(s.k) ? s.k : null, word: wordOf(s.k), class: s.c === null ? null : CLASSES[Math.max(1, s.c)], n: s.m, names: s.n,
    ...(line ? { of: best.of } : {}), ...(wait ? { wait } : {}), line,
  };
}

const of = (held, t) => (held && num(held[t]) ? held[t] : null);

export function pathShown(view, t, clock = null) {
  const p = view && view.prices !== null && view.paths && typeof view.paths === "object" ? view.paths : null, bp = p && p.of && Object.hasOwn(p.of, t) ? p.of[t] : null;
  return Array.isArray(bp) && Array.isArray(p.m) && bp.length === p.m.length && bp.some(num) && num(p.from) ? { from: iso(p.from), close: easternDay(view.from), span: spanOfDay(view, clock), m: p.m, bp, usual: of(p.usual, t), whole: of(p.whole, t) } : null;
}

function pathsShown(view, stories, clock) {
  const names = [...new Set(stories.map((s) => s.of).filter(Boolean))].map((t) => [t, pathShown(view, t, clock)]).filter(([, p]) => p);
  return names.length ? { from: names[0][1].from, span: names[0][1].span, m: names[0][1].m, of: Object.fromEntries(names.map(([t, p]) => [t, p.bp])) } : null;
}

const plainRow = (r, id) => ({ id, unread: true, h: r.headline, s: typeof r.source === "string" ? r.source : null, at: iso(r.createdAtMs), from: iso(r.createdAtMs), kind: null, word: null, class: null, n: 1, names: [], line: null });

export function viewBody(view, now, clock = null, count = VIEW.STORIES) {
  const status = statusOf(view, now, clock);
  if (status !== "ok") return { v: VIEW.V, status, session: view ? view.session : null, asOf: view ? iso(view.at) : null, prices: null, left: null, stories: [], paths: null };
  const stories = byHeat(view.stories, now, clock).slice(0, count).map((s) => storyShown(s, null, early(view)));
  return { v: VIEW.V, status, session: view.session, asOf: iso(view.at), prices: iso(view.prices), left: view.left, count: Math.max(toldOf(view), view.stories.length), stories, paths: pathsShown(view, stories, clock) };
}

export function withJudged(body, view, keyOf, now, clock = null) {
  if (!body || typeof body !== "object" || !Array.isArray(body.rows)) return body;
  const status = statusOf(view, now, clock), head = { status, session: view ? view.session : null, asOf: view ? iso(view.at) : null };
  if (status !== "ok") return { ...body, judge: { ...head, prices: null, stories: [], paths: null } };
  const unread = body.rows.filter((r) => r && typeof r.headline === "string" && num(r.createdAtMs) && r.createdAtMs >= view.from).map((r) => [shortKey(keyOf(r)), r]).filter(([k]) => !(k in view.rows));
  const plain = unread.map(([k, r]) => ({ at: r.createdAtMs, c: null, shown: plainRow(r, k) })), all = view.stories.map((s) => ({ at: s.at, c: s.c, l: s.l, shown: null, s }));
  const stories = byHeat([...all, ...plain], now, clock, homeHeat).slice(0, VIEW.TOP).map((x) => x.shown || storyShown(x.s, null, early(view)));
  return { ...body, judge: { ...head, prices: iso(view.prices), count: Math.max(toldOf(view), view.stories.length) + plain.length, stories, paths: pathsShown(view, stories, clock) } };
}

const newest = (stories) => [...stories].sort((a, b) => b.at - a.at);

export function nameView(view, ticker, now, clock = null, most = VIEW.HEADS) {
  const status = statusOf(view, now, clock);
  if (status !== "ok") return { status, session: view ? view.session : null, asOf: view ? iso(view.at) : null, moved: null, none: null, count: 0, heads: [], path: null };
  const mine = newest(view.stories.filter((s) => s.n.includes(ticker))), i = movedOf(mine, ticker), heads = i < most ? mine.slice(0, most) : mine.slice(0, most - 1).concat(mine[i]);
  return {
    status, session: view.session, asOf: iso(view.at), moved: i < 0 ? null : storyShown(mine[i], ticker, early(view)), none: mine.length ? null : noneOf(view, ticker),
    count: mine.length, heads: heads.map((s) => storyShown(s, ticker, early(view))), path: pathShown(view, ticker, clock),
  };
}

const parseLine = (text) => { try { const x = typeof text === "string" ? JSON.parse(text) : null; return x && typeof x === "object" && typeof x.state === "string" ? x : null; } catch { return null; } };

export function storiesOf(rows) {
  const stories = new Map();
  for (const r of rows) {
    const at = Number(r.at), held = stories.get(r.story), line = parseLine(r.line);
    if (!held) { stories.set(r.story, { id: r.story, h: r.text, s: r.source, at, f: at, day: r.day, k: r.kind, c: num(r.level) ? r.level : null, n: [r.t], u: [], m: 1, l: line ? { [r.t]: line } : {} }); continue; }
    held.m += 1;
    if (at < held.f) { held.f = at; if (line) held.l = { [r.t]: line }; }
    if (at > held.at) Object.assign(held, { h: r.text, s: r.source, at, day: r.day, c: num(r.level) ? r.level : null });
  }
  return newest([...stories.values()]);
}

export function nameBody(ticker, rows, { now, view = null, clock = null }) {
  const live = new Map((view && statusOf(view, now, clock) === "ok" ? view.stories : []).filter((s) => s.n.includes(ticker)).map((s) => [s.id, s]));
  const heads = storiesOf(rows.map((r) => ({ ...r, t: ticker }))).map((s) => ({ ...storyShown(live.get(s.id) || s, ticker, live.has(s.id) && early(view)), day: s.day }));
  return { v: VIEW.V, status: heads.length ? "ok" : "quiet", ticker, days: VIEW.DAYS, asOf: iso(now), judge: nameView(view, ticker, now, clock, Infinity), heads };
}
