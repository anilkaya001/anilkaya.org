import { joinUniverse, linkScreen, makeRun, openScreen, runScreen, unreported } from "./flows-screen.js";
import { parseQuery, printQuery } from "./flows-screen-query.js";
import { measureOf } from "./flows-screen-measures.js";

export const STAND = Object.freeze({
  v: 1,
  asks: 8,
  rule: 160,
  name: 32,
  names: 60,
  gone: 30,
  bridge: 7,
  age: 999,
  shown: 4,
  label: 60,
  bytes: 15344,
});

export const STAND_WHY = Object.freeze({
  empty: "Say a measure and a number first.",
  unread: "Part of this could not be read.",
  long: "Keep the rule under " + STAND.rule + " characters.",
  many: "Eight questions can stand at once.",
  twice: "This question already stands.",
  name: "Keep the name under " + STAND.name + " characters.",
  shape: "Send the questions as a list.",
  wide: "More than " + STAND.names + " names match. Narrow it to compare.",
  stranger: "Flows does not cover that name.",
  broken: "This rule no longer reads. Write it again.",
  absent: "The last record lacks a figure this rule needs.",
});

const DAY_MS = 86400000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;
const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
const ANY = Object.freeze({ has: () => true });
const enc = new TextEncoder();

export const isDay = (v) => typeof v === "string" && DAY_RE.test(v) && Number.isFinite(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
export const daysFrom = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY_MS);
const saidDay = (d) => MONTHS[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10));

function reads(source) {
  const own = parseQuery(source, { tickers: ANY });
  if (own.left.length || (own.filters.length && printQuery(own.filters) === source)) return own.left.length ? parseQuery(source) : own;
  const plain = parseQuery(source);
  return plain.left.length ? own : plain;
}

export function readRule(text) {
  const source = typeof text === "string" ? text.trim() : "";
  if (!source) return { ok: false, code: "empty", left: [] };
  const read = reads(source), left = read.left.map((x) => x.text);
  if (left.length) return { ok: false, code: "unread", left };
  if (!read.filters.length) return { ok: false, code: "empty", left };
  const q = printQuery(read.filters);
  if (q.length > STAND.rule) return { ok: false, code: "long", left };
  const again = reads(q);
  if (again.left.length || printQuery(again.filters) !== q) return { ok: false, code: "unread", left };
  return { ok: true, q, filters: again.filters };
}

export const cleanName = (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, " ").replace(/\s+/g, " ").trim() : "");

const blank = (q, n, p) => ({ q, n, p, a: null, s: null, c: null, m: null });

export function normalizeAsks(raw, held = []) {
  const bad = (code, at, left) => ({ ok: false, code, at, ...(left && left.length ? { left } : {}) });
  if (!Array.isArray(raw)) return bad("shape", null);
  if (raw.length > STAND.asks) return bad("many", STAND.asks);
  const had = new Map(held.map((x) => [x.q, x])), asks = [];
  for (let i = 0; i < raw.length; i++) {
    const x = raw[i];
    if (!x || typeof x !== "object" || Array.isArray(x) || Object.keys(x).some((k) => k !== "q" && k !== "name" && k !== "notify")) return bad("shape", i);
    if ((x.notify !== undefined && typeof x.notify !== "boolean") || (x.name !== undefined && typeof x.name !== "string")) return bad("shape", i);
    const kept = typeof x.q === "string" && had.has(x.q) ? had.get(x.q) : null, rule = kept ? { ok: true, q: kept.q } : readRule(x.q);
    if (!rule.ok) return bad(rule.code, i, rule.left);
    const name = cleanName(x.name);
    if (name.length > STAND.name) return bad("name", i);
    if (asks.some((a) => a.q === rule.q)) return bad("twice", i);
    asks.push({ ...(had.get(rule.q) || blank(rule.q, "", 0)), n: name, p: x.notify === true ? 1 : 0 });
  }
  return { ok: true, asks };
}

const entry = (x) => Array.isArray(x) && x.length === 3 && typeof x[0] === "string" && TICKER_RE.test(x[0]) &&
  Number.isInteger(x[1]) && x[1] >= 0 && x[1] <= STAND.age && Number.isInteger(x[2]) && x[2] >= 0 && x[2] <= STAND.bridge && x[2] <= x[1];

export function readDoc(value) {
  if (!value || typeof value !== "object" || value.v !== STAND.v || !Array.isArray(value.asks) || value.asks.length > STAND.asks) return null;
  const out = [];
  for (const x of value.asks) {
    if (!x || typeof x.q !== "string" || !x.q || x.q.length > STAND.rule || typeof x.n !== "string" || (x.p !== 0 && x.p !== 1)) return null;
    if (x.s === null) { out.push(blank(x.q, x.n, x.p)); continue; }
    if (!isDay(x.s) || !isDay(x.a) || x.a > x.s || !Number.isInteger(x.c) || x.c < 0) return null;
    if (x.m !== null && (!Array.isArray(x.m) || !x.m.every(entry) || new Set(x.m.map((e) => e[0])).size !== x.m.length)) return null;
    out.push({ q: x.q, n: x.n, p: x.p, a: x.a, s: x.s, c: x.c, m: x.m === null ? null : x.m.map((e) => e.slice()) });
  }
  return new Set(out.map((x) => x.q)).size === out.length ? out : null;
}

export function writeDoc(asks) {
  const doc = { v: STAND.v, asks };
  let text = JSON.stringify(doc);
  for (let most = STAND.gone; enc.encode(text).length > STAND.bytes && most > 0;) {
    most = Math.floor(most / 2);
    text = JSON.stringify({ v: STAND.v, asks: asks.map((x) => (x.m === null ? x : { ...x, m: trim(x.m, most) })) });
  }
  if (enc.encode(text).length > STAND.bytes) throw new TypeError("standing_doc_size");
  return text;
}

const byAge = (a, b) => a[2] - b[2] || a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
const trim = (m, most) => [...m.filter((e) => e[2] === 0), ...m.filter((e) => e[2] > 0).sort(byAge).slice(0, most)];

export function openAnswers({ universe, extras = null, relations = null } = {}) {
  if (!universe || !isDay(universe.sessionDate)) return null;
  const S = openScreen((extras && Array.isArray(universe.t) && joinUniverse(universe, extras)) || universe);
  return S ? { session: universe.sessionDate, S, run: makeRun(S), links: relations ? linkScreen(S, relations) : null } : null;
}

export function columnsFor(asks) {
  const out = new Set();
  for (const x of asks) {
    const rule = readRule(x.q);
    if (!rule.ok) continue;
    for (const f of rule.filters) {
      if (f.kind === "sector") out.add("sec");
      else if (f.k && !measureOf(f.k).late) for (const k of measureOf(f.k).from || [f.k]) out.add(k);
      if (unreported(f)) out.add("rd");
    }
  }
  return [...out].sort();
}

export const needsLate = (asks) => asks.some((x) => { const r = readRule(x.q); return r.ok && r.filters.some((f) => f.k && measureOf(f.k).late); });

export const needsLinks = (asks) => asks.some((x) => { const r = readRule(x.q); return r.ok && r.filters.some((f) => f.kind === "near"); });

export function strangerIn(ask, world) {
  const rule = readRule(ask.q), near = rule.ok ? rule.filters.find((f) => f.kind === "near" && !world.S.at.has(f.t)) : null;
  return near ? near.t : null;
}

export function matchRule(filters, world) {
  const run = runScreen(world.S, filters, world.run, world.links);
  if (run.applied.slice(0, filters.length).some((x) => x !== true)) return null;
  const names = [];
  for (let i = 0; i < run.n; i++) names.push(world.S.t[run.rows[i]]);
  return names;
}

export function settleAsk(ask, world) {
  if (!world || (ask.s !== null && ask.s >= world.session)) return { ask, moved: false, why: null };
  const rule = readRule(ask.q);
  if (!rule.ok) return { ask, moved: false, why: "broken" };
  const names = matchRule(rule.filters, world);
  if (names === null) return { ask, moved: false, why: "absent" };
  const first = ask.s === null, next = { ...ask, a: first ? world.session : ask.a, s: world.session, c: names.length };
  if (names.length > STAND.names) return { ask: { ...next, m: null }, moved: true, why: null };
  if (first || ask.m === null) return { ask: { ...next, m: names.map((t) => [t, first ? 0 : STAND.age, 0]) }, moved: true, why: null };
  const gap = Math.max(1, daysFrom(ask.s, world.session)), held = new Map(ask.m.map((e) => [e[0], e])), now = new Set(names);
  const age = (v) => Math.min(STAND.age, v + gap);
  const m = names.map((t) => { const e = held.get(t); return e && e[2] + gap <= STAND.bridge + (e[2] === 0 ? gap : 0) ? [t, age(e[1]), 0] : [t, 0, 0]; });
  const gone = ask.m.filter((e) => !now.has(e[0]) && e[2] + gap <= STAND.bridge).map((e) => [e[0], age(e[1]), e[2] + gap]);
  return { ask: { ...next, m: trim([...m, ...gone], STAND.gone) }, moved: true, why: null };
}

export const labelOf = (ask) => {
  if (ask.n) return ask.n;
  if (ask.q.length <= STAND.label) return ask.q;
  const cut = ask.q.slice(0, STAND.label - 1), at = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(" "));
  return cut.slice(0, at > STAND.label / 2 ? at : cut.length).replace(/[\s,]+$/, "") + "\u2026";
};

export function viewAsk(ask, why = null) {
  const base = { q: ask.q, name: ask.n, label: labelOf(ask), notify: ask.p === 1, session: ask.s, looked: ask.a, n: ask.c, wide: ask.s !== null && ask.m === null, names: [], fresh: [], gone: [], why };
  if (ask.m === null) return base;
  const since = daysFrom(ask.a, ask.s);
  for (const [t, e, d] of ask.m) {
    if (d === 0) { base.names.push(t); if (e < since) base.fresh.push(t); }
    else if (d <= since && e >= since) base.gone.push(t);
  }
  return base;
}

export const lookedAsk = (ask, session) => (ask.s !== null && session === ask.s && ask.a !== ask.s ? { ...ask, a: ask.s } : ask);

export const arrivedAsk = (before, after) => (before.s === null || after.s === before.s || before.m === null || after.m === null ? [] : after.m.filter((e) => e[1] === 0 && e[2] === 0).map((e) => e[0]));

const count = (n, one, many) => n + " " + (n === 1 ? one : many);
const listed = (names) => names.slice(0, STAND.shown).join(", ") + (names.length > STAND.shown ? " and " + (names.length - STAND.shown) + " more" : "");

export function askMessage(items, session) {
  const list = items.filter((x) => x.names.length);
  if (!list.length || !isDay(session)) return null;
  const at = "At the " + saidDay(session) + " close", tag = "asks:" + session, v = STAND.v;
  if (list.length === 1) {
    const { ask, names } = list[0];
    return { v, title: labelOf(ask) + ": " + names.length + " new", body: listed(names) + ". " + count(ask.c, "name matches", "names match") + ". " + at + ".", tag, url: "/flows/screen/#q=" + encodeURIComponent(ask.q) };
  }
  const total = list.reduce((a, x) => a + x.names.length, 0);
  return {
    v, title: count(total, "new name", "new names") + " in " + count(list.length, "question", "questions"),
    body: list.map((x) => labelOf(x.ask) + ": " + listed(x.names)).join(". ") + ". " + at + ".", tag, url: "/flows/screen/",
  };
}
