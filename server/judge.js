import {
  JUDGE, JUDGE_VERSION, KINDS, addressed, asksLarge, isBlog, isStockTalk, isTalk, levelOf, namesAsk, nearEdge, nearName, readNames, readWeight, settleNames, settleWeight, shortName, weighAsk,
} from "../shared/flows-judge.js";
import { CANDIDATES_MAX, candidates, foundBy, mayName, nameTable } from "../shared/flows-judge-names.js";
import { repeatOf, tellingOf } from "../shared/flows-judge-story.js";
import { pathsOf, pricesOf, withLines } from "../shared/flows-judge-lines.js";
import { VIEW, emptyView, foldRows, judgeMode, maybeOf, newsWindow, readView, sessionOfNews, shortKey, spanOf, watched } from "../shared/flows-judge-view.js";
import { NEWS_NOTICE_RE, newsFromWire, newsKey } from "../shared/flows-news.js";
import { judgeModels } from "../shared/flows-ai.js";
import { JUDGE_SQL } from "./store.js";

export const TICK = Object.freeze({ HEADLINES: 60, LANES: 4, BROKEN: 2, TRIED: 40, LOOKUP: 90, AHEAD_MS: 5 * 60 * 1000, SPEND_MS: 45 * 1000, KEEP_DAYS: 180, LAST_MS: 20 * 60 * 1000 });

export const VIEW_SCOPE = "headlines";

export const VIEW_SQL = "SELECT fingerprint, ideas FROM flows_neuron WHERE scope = 'headlines'";

const LIVE_STAMPS_SQL = "SELECT id, updated_at FROM flows_live WHERE id IN ('live:news', 'live:strips:series')";
const LIVE_SQL = "SELECT payload FROM flows_live WHERE id = ?";

const HEAD_COLUMNS = "id, at, day, source, text, kind, level, names, unsure, story, how, model, v";
const SINCE_SQL = "SELECT " + HEAD_COLUMNS + " FROM flows_headline WHERE id >= ? ORDER BY id LIMIT 1200";

const marks = (n) => Array.from({ length: n }, () => "?").join(", ");
const many = (n, columns) => Array.from({ length: n }, () => "(" + marks(columns) + ")").join(", ");
const parts = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const rowsOf = (res) => (res && Array.isArray(res.results) ? res.results : []);
const firstOf = (res) => rowsOf(res)[0] ?? null;
const num = (x) => typeof x === "number" && Number.isFinite(x);
const parse = (text) => { try { return typeof text === "string" ? JSON.parse(text) : null; } catch { return null; } };
const list = (x) => (Array.isArray(x) ? x : []);
const tickers = (x) => list(x).filter((t) => typeof t === "string" && t);

export const VIEW_WRITE_SQL =
  "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) " +
  "VALUES ('headlines', ?, ?, '', ?, 1, ?, NULL, ?) ON CONFLICT(scope) DO UPDATE SET version = excluded.version, " +
  "fingerprint = excluded.fingerprint, ideas = excluded.ideas, model = excluded.model, generated_at = excluded.generated_at " +
  "WHERE flows_neuron.fingerprint = ?";

function newsRows(payload) {
  return list(payload && payload.rows).filter((r) => r && typeof r.headline === "string" && r.headline.trim() && num(r.createdAtMs)).map((r) => ({
    id: newsKey(r), at: r.createdAtMs, whole: r.headline, text: r.headline.slice(0, JUDGE.TEXT), source: typeof r.source === "string" ? r.source.slice(0, 60) : null,
    tickers: tickers(r.tickers), wire: newsFromWire(r), notice: newsFromWire(r) && NEWS_NOTICE_RE.test(r.headline),
  }));
}

const shedLines = (payload) => list(payload && payload.rest).filter((r) => Array.isArray(r) && num(r[0]) && typeof r[1] === "string");

export function recordOf(row) {
  return {
    id: row.id, at: Number(row.at), day: row.day, source: row.source, text: row.text, kind: KINDS.includes(row.kind) ? row.kind : null, level: num(row.level) ? row.level : null,
    names: tickers(parse(row.names)), unsure: tickers(parse(row.unsure)), story: row.story, how: row.how, model: row.model,
  };
}

export function byRule(r) {
  if (addressed(r.text)) return { kind: null, level: null, names: [], unsure: r.c.map((c) => c.t), how: "rule", model: null };
  if (r.notice) return { kind: "legal", level: 0, names: [], unsure: r.c.map((c) => c.t), how: "rule", model: null };
  if (isBlog(r.text) || (r.c.length && isStockTalk(r.text))) return { kind: "market", level: 1, names: [], unsure: r.c.map((c) => c.t), how: "rule", model: null };
  return null;
}

export async function judgeRow(r, { put, models, said }) {
  const twins = r.c.filter((c) => c.one !== undefined).map((c) => c.t), all = r.c.filter((x) => x.one === undefined), c = all.slice(0, CANDIDATES_MAX), row = { h: r.text, c };
  let held = { names: [], unsure: [] }, mentioned = [];
  if (c.length) {
    const first = await put(models.second, namesAsk(row));
    if (!first) return null;
    const read = readNames(first, row), second = read.some(nearName) ? await put(models.second, namesAsk(row, true)) : null;
    if (read.some(nearName) && !second) return null;
    held = settleNames(read, second ? readNames(second, row) : null);
    mentioned = read.filter((x) => !held.names.includes(x.t) && !(first["h1." + x.t].p.unrelated >= JUDGE.NAME)).map((x) => x.t);
  }
  const unsure = [...new Set([...twins, ...held.unsure, ...mentioned, ...all.slice(CANDIDATES_MAX).map((x) => x.t)])];
  if (r.wire && !held.names.length) return { ...r, kind: null, level: 1, names: [], unsure, how: "rule", model: null };
  const ask = { h: r.text, about: held.names.map((t) => shortName({ t, nm: said(t) })) }, small = await put(models.first, weighAsk(ask));
  if (!small) return null;
  if (isTalk(r.text)) { const read = readWeight(small); return { ...r, kind: settleWeight(read).kind, level: Math.min(1, levelOf(read.mean)), names: [], unsure: [...new Set([...unsure, ...held.names])], how: "model", model: models.first.split("/").pop() }; }
  const model = asksLarge(readWeight(small)) ? models.second : models.first, last = model === models.first ? small : await put(model, weighAsk(ask));
  if (!last) return null;
  const read = readWeight(last), again = nearEdge(read) ? await put(model, weighAsk(ask, true)) : null;
  if (nearEdge(read) && !again) return null;
  const { kind, level } = settleWeight(read, again ? readWeight(again) : null);
  return { ...r, kind, level, names: held.names, unsure, how: "model", model: model.split("/").pop() };
}

const copied = (r, was, like = null) => ({ ...r, kind: was.kind, level: was.level, names: was.names, unsure: was.unsure, ...(like === null ? { story: was.story } : { like }), how: "repeat", model: was.model });

export async function judgeRows(rows, { table, others = [], ask, models, more = () => true, tried = () => false, lanes = TICK.LANES }) {
  const done = [], odd = [], said = (t) => table.said.get(t) || null;
  let stop = null, asked = 0, heard = 0, broken = 0;
  const put = async (id, model, request) => {
    if (stop !== null) return null;
    if (!more()) { stop = "time"; return null; }
    asked++;
    const reply = await ask("judge", model, request);
    if (reply && reply.ok) { heard++; return reply.answers; }
    const why = reply ? reply.why || "unreachable" : "unreachable";
    if (why !== "unshaped" && why !== "request") { stop = why; return null; }
    odd.push([id, why]);
    if (why === "unshaped" && ++broken >= TICK.BROKEN && heard === 0) stop = "unshaped";
    return null;
  };
  const known = others.map((o) => ({ ...tellingOf(o), offered: candidates(o.text, [], table, Infinity).map((c) => c.t).sort() })), work = [], copies = [];
  for (const r of rows) {
    const c = candidates(r.whole ?? r.text, r.tickers, table, Infinity), me = { ...tellingOf(r), offered: candidates(r.text, [], table, Infinity).map((x) => x.t).sort(), c };
    const rule = byRule(me);
    if (rule) { done.push({ ...r, ...rule }); continue; }
    const same = repeatOf(me, known), twin = same ? null : repeatOf(me, work);
    if (same) done.push(copied(r, same));
    else if (twin) copies.push([r, twin.id]);
    else work.push(me);
  }
  const queue = [...work];
  const lane = async () => {
    for (let r = queue.shift(); r && stop === null; r = queue.shift()) {
      const x = await judgeRow(r, { put: (model, request) => put(r.id, model, request), models, said });
      if (x) done.push(x);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, lanes) }, lane));
  const byId = new Map(done.map((d) => [d.id, d]));
  for (const [r, id] of copies) if (byId.has(id)) done.push(copied(r, byId.get(id), id));
  return { done, odd: odd.filter(([id, why]) => heard > 0 || why === "request" || tried(id)).map(([id]) => id), stop, asked, heard };
}

const headValues = (r) => [r.id, r.at, r.day, r.source, r.text, r.kind, r.level, JSON.stringify(r.names), JSON.stringify(r.unsure), r.story, r.how, r.model, JUDGE_VERSION];

export const lineRows = (stories) => stories.flatMap((s) => Object.entries(s.l || {}).filter(([, l]) => l.state !== "wait").map(([t, l]) => ({ t, story: s.id, line: JSON.stringify(l) })));

const LINE_SQL = "UPDATE flows_headline_name SET line = ? WHERE t = ? AND at >= ? AND id = (SELECT n.id FROM flows_headline_name n JOIN flows_headline h ON h.id = n.id WHERE n.t = ? AND n.at >= ? AND h.story = ? ORDER BY n.at LIMIT 1)";

export function writesOf(db, { placed, view, lines = [], expect, at }) {
  const out = [];
  for (const part of parts(placed, 7)) out.push(db.prepare("INSERT INTO flows_headline (" + HEAD_COLUMNS + ") VALUES " + many(part.length, 13) + " ON CONFLICT(id) DO NOTHING").bind(...part.flatMap(headValues)));
  const named = placed.flatMap((r) => r.names.map((t) => [t, r.at, r.id]));
  for (const part of parts(named, 30)) out.push(db.prepare("INSERT INTO flows_headline_name (t, at, id) VALUES " + many(part.length, 3) + " ON CONFLICT(t, at, id) DO NOTHING").bind(...part.flat()));
  for (const x of lines) out.push(db.prepare(LINE_SQL).bind(x.line, x.t, view.from, x.t, view.from, x.story));
  out.push(db.prepare(VIEW_WRITE_SQL).bind(VIEW.V, view.session + "|" + at, JSON.stringify(view), "judge", new Date(at).toISOString(), expect));
  return out;
}

const usualOf = (row) => {
  const t = parse(row && row.t), sig = parse(row && row.sig), scale = row && num(row.scale) && row.scale > 0 ? row.scale : 1;
  return new Map(list(t).map((x, i) => [x, Array.isArray(sig) && num(sig[i]) ? sig[i] / scale : null]));
};

async function measure(db, view, w) {
  const [q, s, r, u] = await db.batch([db.prepare(LIVE_SQL).bind("live:strips:series"), db.prepare(LIVE_SQL).bind("live:strips"), db.prepare(JUDGE_SQL.stored).bind("relations"), db.prepare(JUDGE_SQL.usual)]);
  const payload = (res) => parse((firstOf(res) || {}).payload), prices = pricesOf({ series: payload(q), strips: payload(s), relations: payload(r), usual: usualOf(firstOf(u)) });
  if (!prices || prices.session !== view.session) return { ...view, stories: withLines(view.stories, null, w.bell), prices: null, paths: null };
  return { ...view, stories: withLines(view.stories, prices, w.bell), prices: prices.asOf, paths: pathsOf(view.stories, prices, w.bell) };
}

export async function judgeTick(env, at, { ask = null, clock = null, now = Date.now } = {}) {
  if (judgeMode(env) === "off") return { skipped: "off" };
  if (!env || !env.DB) return { skipped: "unconfigured" };
  const models = judgeModels(env);
  if (!models || typeof ask !== "function") return { skipped: "no-model" };
  const db = env.DB, started = now(), more = () => now() - started < TICK.SPEND_MS, w = newsWindow(at, clock);
  const [liveRes, nightRes, viewRes] = await db.batch([LIVE_STAMPS_SQL, JUDGE_SQL.stamps, VIEW_SQL].map((sql) => db.prepare(sql)));
  const stamp = (res, id) => { const r = rowsOf(res).find((x) => x.id === id); return r ? Number(r.updated_at) || 0 : 0; };
  const stamps = { live: stamp(liveRes, "live:news"), nightly: stamp(nightRes, "news"), series: stamp(liveRes, "live:strips:series") };
  const row = firstOf(viewRes), old = row ? readView(row.ideas) : null, rolled = !old || old.session !== w.session;
  const news = rolled || stamps.live !== old.seen.live || stamps.nightly !== old.seen.nightly || old.left > 0, moved = rolled || stamps.series !== old.seen.series;
  if (!news && !moved) return { skipped: "nothing-new" };

  let view = old, placed = [], judged = { done: [], odd: [], stop: null, asked: 0, heard: 0 };
  if (news) {
    const wanted = { live: [LIVE_SQL, "live:news"], nightly: [JUDGE_SQL.stored, "news"], names: [JUDGE_SQL.stored, "names"], sectors: [JUDGE_SQL.sectors], ...(rolled ? { since: [SINCE_SQL, String(w.from)] } : {}) };
    const got = Object.fromEntries((await db.batch(Object.values(wanted).map(([sql, ...bound]) => (bound.length ? db.prepare(sql).bind(...bound) : db.prepare(sql))))).map((res, i) => [Object.keys(wanted)[i], res]));
    const sect = firstOf(got.sectors), sectorNames = list(parse(sect && sect.sectors)), secs = list(parse(sect && sect.sec));
    const table = nameTable(parse((firstOf(got.names) || {}).payload), new Map(list(parse(sect && sect.t)).map((t, i) => [t, sectorNames[secs[i]] ?? null])));
    const said = (t) => table.said.get(t) || null, fold = (v, rows) => foldRows(v, rows, said, at, clock);
    const may = (r) => [r.at, [...mayName(r.whole ?? r.text, r.tickers || [], table), ...(r.names || []), ...(r.unsure || [])]];
    if (rolled) {
      const since = rowsOf(got.since).map(recordOf);
      view = fold({ ...emptyView(w), maybe: maybeOf(old ? old.maybe : {}, since.map(may), w.from), since: old ? old.since : null, upto: old ? old.upto : null, wait: old ? old.wait : null, heard: old ? old.heard : null }, since).view;
    }
    const lists = [got.live, got.nightly].map((res) => parse((firstOf(res) || {}).payload)), until = at + TICK.AHEAD_MS, seen = new Map();
    for (const r of lists.flatMap(newsRows)) if (!seen.has(r.id) && r.at <= until) seen.set(r.id, r);
    let open = [...seen.values()].filter((r) => r.at >= view.from && !(shortKey(r.id) in view.rows));
    const told = open.map(may).concat(lists.flatMap(shedLines).map(([ms, text]) => [ms, mayName(text, [], table)]));
    view = { ...view, ...watched(view, lists.map((body) => spanOf(body, until))), maybe: maybeOf(view.maybe, told, view.from), knows: foundBy(table).join(" ") };
    const known = [];
    for (const part of parts(open.map((r) => r.id), TICK.LOOKUP)) known.push(...rowsOf(await db.prepare("SELECT " + HEAD_COLUMNS + " FROM flows_headline WHERE id IN (" + marks(part.length) + ")").bind(...part).all()).map(recordOf));
    if (known.length) {
      view = fold(view, known).view;
      const have = new Set(known.map((r) => r.id));
      open = open.filter((r) => !have.has(r.id));
    }
    const waiting = open.filter((r) => !(view.tries[shortKey(r.id)] >= VIEW.TRIES)).sort((a, b) => Number(a.wire) - Number(b.wire) || b.at - a.at);
    const others = view.stories.map((s) => ({ text: s.h, at: s.at, kind: s.k, level: s.c, names: s.n, unsure: s.u, story: s.id, model: null }));
    judged = await judgeRows(waiting.slice(0, TICK.HEADLINES), { table, others, ask, models, more, tried: (id) => view.tries[shortKey(id)] > 0 });
    const folded = fold(view, judged.done.map((r) => ({ ...r, day: sessionOfNews(r.at, clock) })));
    placed = folded.placed;
    const tries = { ...folded.view.tries };
    for (const id of judged.odd) tries[shortKey(id)] = (tries[shortKey(id)] || 0) + 1;
    const left = waiting.length - placed.length;
    view = { ...folded.view, left, tries: Object.fromEntries(Object.keys(tries).sort().reverse().slice(0, TICK.TRIED).map((k) => [k, tries[k]])), heard: judged.heard ? at : view.heard, wait: left === 0 || judged.heard ? null : view.wait ?? at };
  }
  if (view.stories.some((s) => s.n.length) && (moved || placed.length)) view = await measure(db, view, w);
  const last = view.prices !== null && view.prices >= w.close - TICK.LAST_MS && view.prices !== view.kept, lines = last ? lineRows(view.stories) : [];
  view = { ...view, at, kept: last ? view.prices : view.kept, seen: { live: news ? stamps.live : view.seen.live, nightly: news ? stamps.nightly : view.seen.nightly, series: stamps.series } };
  const res = await db.batch(writesOf(db, { placed, view, lines, expect: row ? row.fingerprint : "", at })), wrote = res[res.length - 1];
  return { judged: placed.length, left: view.left, asked: judged.asked, heard: judged.heard, stop: judged.stop, lines: lines.length, wrote: !(wrote && wrote.meta && wrote.meta.changes === 0) };
}

const PRUNE_NAMES_SQL =
  "DELETE FROM flows_headline_name WHERE (t, at, id) IN (SELECT j.value, h.at, h.id " +
  "FROM flows_headline h, json_each(CASE WHEN json_valid(h.names) THEN h.names ELSE '[]' END) j WHERE h.id < ?)";

export async function pruneJudge(env, at) {
  if (!env || !env.DB || judgeMode(env) === "off") return 0;
  const cut = String(at - TICK.KEEP_DAYS * 86400000);
  const res = await env.DB.batch([env.DB.prepare(PRUNE_NAMES_SQL).bind(cut), env.DB.prepare("DELETE FROM flows_headline WHERE id < ?").bind(cut)]).catch(() => []);
  return res.reduce((n, r) => n + (r && r.meta ? Number(r.meta.changes) || 0 : 0), 0);
}

export async function viewRow(db) {
  const row = await db.prepare(VIEW_SQL).first();
  return row ? readView(row.ideas) : null;
}

const NAME_HEADS_SQL =
  "SELECT h.id AS id, h.at AS at, h.day AS day, h.source AS source, h.text AS text, h.kind AS kind, h.level AS level, h.story AS story, h.how AS how, n.line AS line " +
  "FROM flows_headline_name n JOIN flows_headline h ON h.id = n.id WHERE n.t = ? AND n.at >= ? ORDER BY n.at DESC LIMIT ?";

export async function readName(db, ticker, { from, limit }) {
  const [heads, view] = await db.batch([db.prepare(NAME_HEADS_SQL).bind(ticker, from, limit), db.prepare(VIEW_SQL)]);
  const row = firstOf(view);
  return { heads: rowsOf(heads), view: row ? readView(row.ideas) : null };
}
