import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRouter } from "../server/router.js";
import { parseOsi } from "../shared/flows-flowlab.js";
import { quotesKey } from "../shared/flows-preclose.js";
import { loadMutated } from "./truth/mutants.mjs";
import worker from "../worker.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEAF = "shared/flows-odds-bound.js", ROUTE = "server/routes/flows-odds.js";
const HOST = "https://flows.test", AT = "2026-12-21T20:38:00.000Z", NAME = "SYA101";
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const osi = (e, cp, K, root = "SYA") => `${root}${e.slice(2, 4)}${e.slice(5, 7)}${e.slice(8, 10)}${cp}${String(Math.round(K * 1000)).padStart(8, "0")}`;

function world(seed) {
  const r = rng(seed), px = 20 + 200 * r(), D = 0.95 + 0.049 * r(), step = [0.5, 1, 2.5, 5][Math.floor(4 * r())] * (px > 100 ? 2 : 1), n = 40000;
  const F = px * (0.99 + 0.03 * r()), sd = 0.05 + 0.2 * r(), mix = r() < 0.5, ends = [];
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, z = ppf(u); ends.push(Math.exp(z * sd * (mix && i % 3 === 0 ? 2.2 : 1))); }
  const mean = ends.reduce((a, b) => a + b, 0) / n, S = ends.map((v) => (v * F) / mean).sort((a, b) => a - b), cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + S[i];
  const below = (K) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (S[m] < K) lo = m + 1; else hi = m; } return lo; };
  const chance = (K) => (n - below(K)) / n, call = (K) => { const i = below(K); return (D * (cum[n] - cum[i] - K * (n - i))) / n; }, put = (K) => { const i = below(K); return (D * (K * i - cum[i])) / n; };
  const rows = [], tick = 0.01;
  for (let K = Math.ceil((px * 0.6) / step) * step; K <= px * 1.5; K += step) {
    const spread = (v) => { const h = Math.max(tick, v * (0.01 + 0.04 * r())); return [Math.max(0, Math.floor((v - h) / tick) * tick), Math.ceil((v + h) / tick) * tick]; };
    const c = r() < 0.94 ? spread(call(K)) : null, p = r() < 0.94 ? spread(put(K)) : null;
    if (c || p) rows.push({ K, cb: c && c[0], ca: c && c[1], pb: p && p[0], pa: p && p[1] });
  }
  return { px, D, F, chance, rows };
}

function ppf(p) {
  let lo = -9, hi = 9; const cdf = (z) => 0.5 * erfc(-z / Math.SQRT2);
  for (let i = 0; i < 46; i++) { const m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
function erfc(x) { const z = Math.abs(x), t = 1 / (1 + 0.5 * z), r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; }

function pairs(rows, px, B, D) {
  const at = rows.findIndex((r) => r.K >= px), i0 = Math.max(0, (at < 0 ? rows.length : at) - 3), i1 = at < 0 ? rows.length - 1 : Math.min(rows.length - 1, at + 2);
  let least = -Infinity, most = Infinity;
  if (B >= px) {
    const c = rows.slice(i0).filter((r) => r.cb !== null);
    for (const a of c) for (const b of c) { if (!(b.K > a.K)) continue; if (b.K <= B) most = Math.min(most, (a.ca - b.cb) / (b.K - a.K)); if (a.K >= B) least = Math.max(least, (a.cb - b.ca) / (b.K - a.K)); }
    if (!Number.isFinite(least) || !Number.isFinite(most)) return null;
    return { lo: Math.min(1, Math.max(0, least) / D), hi: Math.min(1, most / D) };
  }
  const p = rows.slice(0, i1 + 1).filter((r) => r.pb !== null);
  for (const a of p) for (const b of p) { if (!(b.K > a.K)) continue; if (b.K <= B) least = Math.max(least, (b.pb - a.pa) / (b.K - a.K)); if (a.K >= B) most = Math.min(most, (b.pa - a.pb) / (b.K - a.K)); }
  if (!Number.isFinite(least) || !Number.isFinite(most)) return null;
  return { lo: 1 - Math.min(1, most / D), hi: 1 - Math.min(1, Math.max(0, least) / D) };
}

const EXP = "2027-01-29";
const legsOf = (rows, e = EXP, root = "SYA") => rows.flatMap((r) => [r.cb === null ? null : [osi(e, "C", r.K, root), r.cb, r.ca], r.pb === null ? null : [osi(e, "P", r.K, root), r.pb, r.pa]].filter(Boolean));
const bodyOf = (w, more = {}) => ({ v: 1, ticker: "SYA", sessionDate: "2026-12-21", generatedAt: AT, px: w.px, n: 0, twoSided: 0, q: legsOf(w.rows), ...more });
const WORLDS = Array.from({ length: 40 }, (_, i) => world(7000 + i));
const near = (a, b, tol) => (a === null || b === null ? a === b : Math.abs(a.lo - b.lo) <= tol && Math.abs(a.hi - b.hi) <= tol);

function leafBattery(L) {
  const bad = [], rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const out = WORLDS.map((w) => ({ w, b: L.boundsOf(bodyOf(w), { ticker: "SYA", parse: parseOsi }) }));
  const probes = (w) => { const at = []; for (const r of w.rows) at.push(r.K, r.K * 1.0007, r.K * 0.9993); at.push(w.px, w.px * 1.0001, w.px * 0.9999); return at; };
  rule("the range at any price is the best pair of spreads around it, by an independent search", () => out.every(({ w, b }) => probes(w).every((B) => near(L.rangeAt(b, EXP, B, w.D), ((g) => (g && g.lo > g.hi ? null : g))(pairs(w.rows, w.px, B, w.D)), 2.2e-4))));
  rule("the chance that priced the quotes is always inside the range", () => out.every(({ w, b }) => probes(w).every((B) => { const g = L.rangeAt(b, EXP, B, w.D); return g === null || (w.chance(B) >= g.lo - 1e-9 && w.chance(B) <= g.hi + 1e-9); })));
  rule("the range is rounded outward, never inward", () => out.every(({ w, b }) => probes(w).every((B) => { const g = L.rangeAt(b, EXP, B, w.D), t = pairs(w.rows, w.px, B, w.D); return !g || !t || t.lo > t.hi || (g.lo <= t.lo + 1e-12 && g.hi >= t.hi - 1e-12); })));
  rule("the prices beside the money are bracketed too", () => { let n = 0, held = 0; for (const { w, b } of out) for (const B of [w.px * 1.0002, w.px * 0.9998]) { n++; if (L.rangeAt(b, EXP, B, w.D)) held++; } return held >= 0.9 * n; });
  rule("no pair past the outermost quotes, so nothing is printed there", () => out.every(({ w, b }) => { const c = w.rows.filter((r) => r.cb !== null).at(-1).K, p = w.rows.find((r) => r.pb !== null).K; return L.rangeAt(b, EXP, c * 1.001, w.D) === null && L.rangeAt(b, EXP, p * 0.999, w.D) === null; }));
  const w = WORLDS[0], B = w.px * 1.05, plain = L.boundsOf(bodyOf(w), { ticker: "SYA", parse: parseOsi }), same = L.rangeAt(plain, EXP, B, w.D);
  rule("a contract of an adjusted root is left out", () => { const more = legsOf(w.rows.map((r) => ({ ...r, cb: 0, ca: 0.01, pb: 0, pa: 0.01 })), EXP, "SYA1"), g = L.boundsOf(bodyOf(w, { q: more.concat(legsOf(w.rows)) }), { ticker: "SYA", parse: parseOsi }); return JSON.stringify(g) === JSON.stringify(plain); });
  rule("a name with a dot finds its own root", () => { const g = L.boundsOf(bodyOf(w, { ticker: "SY.A" }), { ticker: "SY.A", parse: parseOsi }); return near(L.rangeAt(g, EXP, B, w.D), same, 0); });
  rule("another name's row, a row with no price and no row at all give no range", () => [L.boundsOf(bodyOf(w), { ticker: "SYB", parse: parseOsi }), L.boundsOf(bodyOf(w, { px: null }), { ticker: "SYA", parse: parseOsi }), L.boundsOf(null, { ticker: "SYA", parse: parseOsi })].every((b) => b.x.length === 0 && b.at === null && L.rangeAt(b, EXP, B, w.D) === null));
  rule("each date reads its own chain and a date with no quotes reads none", () => { const o = WORLDS[1], g = L.boundsOf(bodyOf(w, { q: legsOf(w.rows).concat(legsOf(o.rows.map((r) => ({ ...r, K: Math.round((r.K * w.px) / o.px) })), "2027-02-19")) }), { ticker: "SYA", parse: parseOsi }); return g.x.map((x) => x.e).join() === EXP + ",2027-02-19" && near(L.rangeAt(g, EXP, B, w.D), same, 0) && !near(L.rangeAt(g, "2027-02-19", B, w.D), same, 1e-3) && L.rangeAt(g, "2027-01-22", B, w.D) === null; });
  rule("dates beyond what the chart can reach are not sent", () => L.boundsOf(bodyOf(w, { q: legsOf(w.rows, "2027-04-30").concat(legsOf(w.rows, "2027-05-21")) }), { ticker: "SYA", parse: parseOsi }).x.map((x) => x.e).join() === "2027-04-30");
  rule("quotes that contradict each other print nothing", () => { const g = { at: AT, px: 100, x: [{ e: EXP, c: [[110, 115], [4000, null], [null, 3000]], p: [[], [], []] }] }; return L.rangeAt(g, EXP, 112, 1) === null && L.rangeAt({ ...g, x: [{ e: EXP, c: [[110, 115], [2000, 4000], [3000, 3000]], p: [[], [], []] }] }, EXP, 112, 1) === null; });
  rule("a missing discount or price is no range, never a zero", () => [L.rangeAt(plain, EXP, B, null), L.rangeAt(plain, EXP, B, 0), L.rangeAt(plain, EXP, null, w.D), L.rangeAt(plain, EXP, -4, w.D), L.rangeAt(null, EXP, B, w.D)].every((g) => g === null));
  rule("the discount is taken out", () => { const a = L.rangeAt(plain, EXP, B, 1), b = L.rangeAt(plain, EXP, B, 0.9); return Math.abs(b.lo - a.lo / 0.9) < 1e-12 && Math.abs(b.hi - a.hi / 0.9) < 1e-12; });
  rule("whole per cents round outward and stay between 0 and 100", () => JSON.stringify([L.wholeRange({ lo: 0.336, hi: 0.364 }), L.wholeRange({ lo: 0.33, hi: 0.37 }), L.wholeRange({ lo: 0.004, hi: 0.9991 }), L.wholeRange(null)]) === JSON.stringify([{ lo: 33, hi: 37 }, { lo: 33, hi: 37 }, { lo: 0, hi: 100 }, null]));
  return bad;
}

const nameOf = (key) => (typeof key === "string" ? key : key.url);
function cacheFake() {
  const held = new Map();
  return { held, async match(key) { const hit = held.get(nameOf(key)); return hit ? new Response(hit.body, { headers: hit.headers }) : undefined; }, async put(key, response) { held.set(nameOf(key), { body: await response.text(), headers: Object.fromEntries(response.headers) }); } };
}
async function routeWorld(rowsOf, { row, first = null, gone = false }, run) {
  const prior = globalThis.caches, cache = cacheFake(), reads = [], waits = [];
  globalThis.caches = { default: cache };
  const deps = { readWithFirst: async (env, key, family) => { reads.push([key, family]); return gone ? null : { row, first }; }, storeGone: () => Object.assign(new Error("store"), { status: 503, code: "store_unreadable" }) };
  const table = createRouter(rowsOf(deps)), gates = { flows: async (request) => (request.headers.get("X-Test-User") ? { username: "member" } : null) };
  const call = async (q, { user = "member", method = "GET" } = {}) => { const url = new URL(HOST + q), res = await table.handle({ request: new Request(url, { method, headers: user ? { "X-Test-User": user } : {} }), env: {}, url, ctx: { waitUntil: (p) => waits.push(p) } }, gates); await Promise.all(waits.splice(0)); return res; };
  try { return await run({ call, reads, cache }); } finally { if (prior === undefined) delete globalThis.caches; else globalThis.caches = prior; }
}
const W = WORLDS[2], STORED = { payload: JSON.stringify(bodyOf(W, { ticker: "SYA101", q: legsOf(W.rows, EXP, "SYA") })), updatedAt: 1797885480000 };
const caught = async (fn) => { try { await fn(); } catch (e) { return e; } return null; };

async function routeBattery(rowsOf) {
  const bad = [], rule = async (name, fn) => { let pass = false; try { pass = (await fn()) === true; } catch { pass = false; } if (!pass) bad.push(name); };
  await routeWorld(rowsOf, { row: STORED, first: "odds-log:2026-12-22" }, async (w) => {
    const res = await w.call(`/api/flows/odds?t=${NAME.toLowerCase()}`), b = await res.json();
    await rule("the answer is the name's own row, reduced", () => res.status === 200 && b.ticker === NAME && b.at === AT && b.px === W.px && b.x.length === 1 && b.x[0].e === EXP);
    await rule("no bid and no ask leaves the site", () => Object.keys(b).join() === "v,ticker,at,px,x,since" && b.x.every((x) => Object.keys(x).join() === "e,c,p" && [x.c, x.p].every((side) => side.length === 3 && side[1].length === side[0].length && side[2].length === side[0].length && side[1].concat(side[2]).every((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 10000)))));
    await rule("it says since when the field's own record is kept", () => b.since === "2026-12-22");
    await rule("one read, of the pre-close quotes and of the record's first day", () => JSON.stringify(w.reads) === JSON.stringify([[quotesKey(NAME), "odds-log"]]));
    const again = await w.call(`/api/flows/odds?t=${NAME}`);
    await rule("a second reader inside five minutes reads nothing", async () => w.reads.length === 1 && again.headers.get("X-Odds-Cache") === "hit" && JSON.stringify(await again.json()) === JSON.stringify(b) && again.headers.get("X-Payload-Updated") === "1797885480000" && /max-age=300$/.test([...w.cache.held.values()][0].headers["cache-control"]));
    await rule("a stranger is asked to sign in", async () => { const e = await caught(() => w.call(`/api/flows/odds?t=${NAME}`, { user: null })); return !!e && e.status === 401; });
    await rule("a word that is not a name is refused before any read", async () => { const n = w.reads.length, e = await caught(() => w.call("/api/flows/odds?t=not%20ok")); return !!e && e.status === 400 && w.reads.length === n; });
  });
  await routeWorld(rowsOf, { row: null, first: null }, async (w) => {
    const b = await (await w.call(`/api/flows/odds?t=${NAME}`)).json();
    await rule("a name with no stored quotes has no range and no invented date", () => b.at === null && b.x.length === 0 && b.since === null);
  });
  await routeWorld(rowsOf, { row: { payload: "{", updatedAt: 5 }, first: "odds-log:latest" }, async (w) => {
    const b = await (await w.call(`/api/flows/odds?t=${NAME}`)).json();
    await rule("a broken row and a key that is not a day say nothing", () => b.at === null && b.x.length === 0 && b.since === null);
  });
  await routeWorld(rowsOf, { gone: true }, async (w) => { const e = await caught(() => w.call(`/api/flows/odds?t=${NAME}`)); await rule("an unreadable store is a failure and is not kept", () => !!e && e.status === 503 && w.cache.held.size === 0); });
  return bad;
}

const leaf = await loadMutated(LEAF), route = await loadMutated(ROUTE);
eq(leafBattery(leaf), [], "the market's own range passes every rule");
eq(await routeBattery(route.flowsOddsRows), [], "the route passes every rule");
const PLANTS = [
  [LEAF, "the ask sold and the bid bought", [['bracketBook(calls, first.K)', 'bracketBook(calls.map((r) => ({ ...r, cb: r.ca })), first.K)']]],
  [LEAF, "the lower bound rounded up", [["const down = (v) => (fin(v) ? Math.max(0, Math.min(BOUND.UNIT, Math.floor(v * BOUND.UNIT + EPS))) : null);", "const down = (v) => (fin(v) ? Math.max(0, Math.min(BOUND.UNIT, Math.ceil(v * BOUND.UNIT + 1))) : null);"]]],
  [LEAF, "the upper bound rounded down", [["Math.ceil(v * BOUND.UNIT - EPS)", "Math.floor(v * BOUND.UNIT - 1)"]]],
  [LEAF, "the money left open", [["ACROSS: 3,", "ACROSS: 0,"]]],
  [LEAF, "the puts read as calls", [["return above ? { lo: l, hi: h } : { lo: 1 - h, hi: 1 - l };", "return { lo: l, hi: h };"]]],
  [LEAF, "the discount forgotten", [["least / BOUND.UNIT / D", "least / BOUND.UNIT"]]],
  [LEAF, "the wrong strike for the lower bound", [["(over < k.length ? lo[over] : null) : under", "(under >= 0 ? lo[under] : null) : under"]]],
  [LEAF, "the wrong strike for the upper bound", [["(under >= 0 ? hi[under] : null) : over", "(over < k.length ? hi[over] : null) : over"]]],
  [LEAF, "an adjusted root counted in", [["osi.root !== letters(row.ticker)", "!osi.root.startsWith(letters(row.ticker))"]]],
  [LEAF, "a dot in the name loses its contracts", [["osi.root !== letters(row.ticker)", "osi.root !== row.ticker"]]],
  [LEAF, "another name's row accepted", [["row.ticker !== ticker || ", ""]]],
  [LEAF, "the first date's chain for every date", [["bounds.x.find((x) => x.e === expiry)", "bounds.x[0]"]]],
  [LEAF, "every listed date sent", [["DAYS: 130", "DAYS: 1300"]]],
  [LEAF, "an open side taken as nothing or as certain", [["if (!fin(least) || !fin(most)) return null;", "if (!fin(least) && !fin(most)) return null;"]]],
  [LEAF, "crossed quotes printed", [["if (l > h) return null;", ""]]],
  [LEAF, "whole per cents rounded to the nearest", [["Math.floor(100 * range.lo + EPS)", "Math.round(100 * range.lo)"]]],
  [ROUTE, "the first key printed as it is", [["since: dayOf(held.first)", "since: held.first"]]],
  [ROUTE, "a lost store read as a name with no quotes", [["if (held === null) throw storeGone();", "if (held === null) return answer(\"{}\", \"0\", \"miss\");"]]],
  [ROUTE, "a second read inside five minutes", [["const hit = await edgeCache.get(key);", "const hit = null;"]]],
  [ROUTE, "the quotes themselves sent on", [["JSON.stringify({ ...boundsOf(", "JSON.stringify({ ...parseObject(held.row && held.row.payload), ...boundsOf("]]],
  [ROUTE, "open to a stranger", [['auth: "flows"', 'auth: "none"']]],
];
for (const [file, name, transforms] of PLANTS) {
  const build = await loadMutated(file, transforms, { salt: ++planted });
  const bad = file === LEAF ? leafBattery(build) : await routeBattery(build.flowsOddsRows);
  ok(bad.length > 0, `PLANTED WRONG BUILD, ${name}: no rule failed`);
  if (process.env.SHOW) console.log(name, "->", bad.join(" | "));
}
{
  const env = { ASSETS: { fetch: async () => new Response("x", { status: 404 }) } }, res = await worker.fetch(new Request("https://anilkaya.org/api/flows/odds?t=NVDA"), env, { waitUntil() {} });
  eq([res.status, res.headers.get("Cache-Control")], [401, "no-store"], "THROUGH THE WORKER a stranger's request is a 401 that no cache keeps");
  ok(/flowsOddsRows\(\{ readWithFirst: \(env, key, family\) => FLOWS_STORE\.readWithFirst\(env, key, family\), storeGone \}\)/.test(fs.readFileSync(path.join(ROOT, "worker.js"), "utf8")), "the family is mounted with the store's own reader");
}
console.log(`✓ server-odds: ${checks} assertions, ${PLANTS.length} planted wrong builds each failed`);
