import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { loadMutated } from "./truth/mutants.mjs";
import * as LEAF from "../shared/flows-bars.js";
import * as ROUTE from "../server/routes/flows-bars.js";
import { readClock, ttlFor, failTtlFor } from "../server/routes/flows-flowlab.js";
import { HttpError, internalKey } from "../server/http.js";
import { ERRORS } from "../server/errors.js";
import { OPS, opById, pathFor } from "../shared/flows-vendor-ops.js";
import { opIdOf } from "../shared/flows-call-meter.js";
import { routes, memoryCache, tokenBucket } from "./lib/sc-world.mjs";
import { FIXTURE_ROSTER } from "./lib/fixture-roster.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures-bars.json"), "utf8"));
const SHOW = !!process.env.BARS_SHOW;

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (v) => JSON.parse(JSON.stringify(v));

const READ_AT = Date.parse("2026-08-24T21:00:00Z");
const viewOf = (p) => ({ n: p.n, t: p.t, o: p.o, h: p.h, l: p.l, c: p.c, vol: p.vol, m: p.m, counts: p.counts, truncated: p.truncated });
const wantOf = (w) => ({ n: w.n, t: w.t, o: w.o, h: w.h, l: w.l, c: w.c, vol: w.vol, m: w.m, counts: w.counts, truncated: w.truncated });

function dayRows(n) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10);
    rows.push({ date: d, open: "10.00", high: "11.00", low: "9.00", close: (10 + (i % 7) / 10).toFixed(2), volume: 100 + i, market_time: "r" });
  }
  return rows.reverse();
}

function leafBattery(M) {
  const bad = [];
  const rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const pay = (c) => M.barsPayload({ ticker: FX.ticker, tf: c.tf, body: clone(c.body), readAt: READ_AT, session: "2026-08-24" });
  for (const c of FX.cases) rule(`the case "${c.id}" reduces to the independent reduction`, () => same(viewOf(pay(c)), wantOf(c.want)));
  rule("times ascend strictly in every reduction", () => FX.cases.every((c) => pay(c).t.every((t, i, a) => i === 0 || t > a[i - 1])));
  rule("a bar's high and low bound its open and close in every reduction", () => FX.cases.every((c) => { const p = pay(c); return p.t.every((_, i) => p.h[i] >= p.o[i] && p.h[i] >= p.c[i] && p.l[i] <= p.o[i] && p.l[i] <= p.c[i]); }));
  rule("an intraday bar carries its phase and a day bar carries none", () => pay(FX.cases.find((c) => c.id === "daily")).m === null && pay(FX.cases.find((c) => c.id === "weekly")).m === null
    && (() => { const p = pay(FX.cases.find((c) => c.id === "intraday")); return p.m.length === p.n && p.m.includes(0) && p.m.includes(1) && p.m.includes(2) && !p.m.includes(3); })());
  rule("the default size is the day, a size is read whatever its case, and an unknown size is refused", () => M.parseTf(null) === "1d" && M.parseTf(undefined) === "1d" && M.parseTf("") === "1d" && M.parseTf("1D") === "1d"
    && M.parseTf(" 15M ") === "15m" && M.parseTf("1w") === "1w" && M.parseTf("2m") === null && M.parseTf("1mo") === null && M.parseTf("toString") === null && M.parseTf("__proto__") === null);
  rule("the day is asked from the day operation and every other size from the sized one, each with its window and limit", () => same(M.barsQuery("1d"), { op: "ohlc-1d", candle: "1d", params: { timeframe: "2Y", limit: 520 } })
    && same(M.barsQuery("15m"), { op: "ohlc", candle: "15m", params: { timeframe: "2W", limit: 700 } }) && same(M.barsQuery("5m"), { op: "ohlc", candle: "5m", params: { timeframe: "5D", limit: 1000 } })
    && same(M.barsQuery("1h"), { op: "ohlc", candle: "1h", params: { timeframe: "2M", limit: 720 } }) && same(M.barsQuery("4h"), { op: "ohlc", candle: "4h", params: { timeframe: "6M", limit: 560 } })
    && same(M.barsQuery("1w"), { op: "ohlc", candle: "1w", params: { timeframe: "5Y", limit: 270 } }) && M.barsQuery("2m") === null && same(Object.keys(M.BARS.TFS), M.BARS.ORDER) && same(Object.fromEntries(M.BARS.ORDER.map((k) => [k, M.BARS.TFS[k].limit])), FX.limits));
  rule("the switch is on for the word on, for an owner under owner, and off for anything else", () => M.barsMode({ FLOWS_BARS: "on" }, false) === "on" && M.barsMode({ FLOWS_BARS: " ON " }, false) === "on" && M.barsMode({ FLOWS_BARS: "owner" }, true) === "on"
    && M.barsMode({ FLOWS_BARS: "owner" }, false) === "off" && M.barsMode({ FLOWS_BARS: "owner" }, "yes") === "off" && M.barsMode({ FLOWS_BARS: "yes" }, true) === "off" && M.barsMode({ FLOWS_BARS: "" }, true) === "off" && M.barsMode({}, true) === "off" && M.barsMode(null, true) === "off");
  rule("more bars than the size's limit keeps the newest", () => { const p = M.barsPayload({ ticker: FX.ticker, tf: "1d", body: { data: dayRows(530) }, readAt: READ_AT, session: null }); return p.n === 520 && p.t[0] === Date.UTC(2020, 0, 11) / 1000 && p.t[519] === Date.UTC(2020, 0, 1) / 1000 + 529 * 86400 && p.truncated === true && p.counts.got === 530; });
  rule("a body of exactly the limit is marked as possibly cut and one under it is not", () => M.barsPayload({ ticker: FX.ticker, tf: "1d", body: { data: dayRows(520) }, readAt: READ_AT, session: null }).truncated === true && M.barsPayload({ ticker: FX.ticker, tf: "1d", body: { data: dayRows(519) }, readAt: READ_AT, session: null }).truncated === false);
  rule("the payload states its version, name, size, unit, read time, session, window and counts", () => { const p = pay(FX.cases.find((c) => c.id === "intraday")); return p.v === 1 && p.ticker === FX.ticker && p.tf === "15m" && p.label === "15 minutes" && p.unit === "bar" && p.status === "ok" && p.why === null && p.asOf === "2026-08-24T21:00:00.000Z" && p.session === "2026-08-24"
    && same(p.basis, { window: "2W", adjusted: null }) && same(Object.keys(p.counts), ["asked", "got", "dropped", "bad", "dups", "noVolume", "unknownPhase"]) && pay(FX.cases.find((c) => c.id === "daily")).unit === "day"; });
  rule("a payload with no bar is quiet and says which of three reasons applies", () => { const e = pay(FX.cases.find((c) => c.id === "empty")), u = pay(FX.cases.find((c) => c.id === "unshaped")), x = M.barsPayload({ ticker: FX.ticker, tf: "15m", body: { data: [{ open: "x" }, null] }, readAt: READ_AT, session: null });
    return e.status === "quiet" && e.why === M.BARS_WHY.empty && u.status === "quiet" && u.why === M.BARS_WHY.unshaped && x.status === "quiet" && x.why === M.BARS_WHY.unusable && x.n === 0 && new Set(Object.values(M.BARS_WHY)).size === 3; });
  rule("a session that is not a string is no session", () => M.barsPayload({ ticker: FX.ticker, tf: "1d", body: { data: [] }, readAt: READ_AT, session: undefined }).session === null);
  rule("the reduction leaves the body as it was, and reads a frozen one", () => { const c = FX.cases.find((x) => x.id === "hostile"); const body = clone(c.body), before = JSON.stringify(body); const deep = (v) => { if (v && typeof v === "object") { Object.values(v).forEach(deep); Object.freeze(v); } return v; };
    const p = M.barsPayload({ ticker: FX.ticker, tf: c.tf, body: deep(body), readAt: READ_AT, session: null }); return JSON.stringify(body) === before && same(viewOf(p), wantOf(c.want)); });
  rule("an unknown size is not reduced", () => { try { M.reduceBars({ data: [] }, "2m"); return false; } catch { return true; } });
  return bad;
}

eq(leafBattery(LEAF), [], "THE MODEL: the feed's candles reduced to columns, equal to an independent reduction on every case, with its sizes, switch, limits and reasons");

const LEAF_PLANTS = [
  ["bars kept in the feed's order", [["  kept.sort((a, b) => a.t - b.t);\n", ""]]],
  ["a bar whose high is under its open kept", [["    if (h < o || h < c || l > o || l > c || h < l) { bad.range += 1; continue; }\n", ""]]],
  ["a price of zero kept", [["  return Number.isFinite(n) && n > 0 ? n : null;", "  return Number.isFinite(n) && n >= 0 ? n : null;\n"]]],
  ["a missing volume read as zero", [["  return Number.isFinite(n) && n >= 0 ? n : null;", "  return Number.isFinite(n) && n >= 0 ? n : 0;"]]],
  ["the oldest bars kept at the limit", [["  const from = Math.max(0, bars.length - spec.limit);", "  const from = 0;\n  bars.length = Math.min(bars.length, spec.limit);"]]],
  ["every bar kept past the limit", [["  const from = Math.max(0, bars.length - spec.limit);", "  const from = 0;"]]],
  ["a duplicate bar kept twice", [["    if (last && last.t === bar.t) {", "    if (false) {"]]],
  ["the smaller volume wins a duplicate", [["(bar.v === null ? -1 : bar.v) >= (last.v === null ? -1 : last.v)", "(bar.v === null ? -1 : bar.v) < (last.v === null ? -1 : last.v)"]]],
  ["a duplicate never replaced", [["      if ((bar.v === null ? -1 : bar.v) >= (last.v === null ? -1 : last.v)) bars[bars.length - 1] = bar;\n", ""]]],
  ["an instant with no zone accepted", [["(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$/;", "(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})?$/;"]]],
  ["an impossible day rolled into the next month", [["  if (back.getUTCFullYear() !== Number(m[1]) || back.getUTCMonth() !== Number(m[2]) - 1 || back.getUTCDate() !== Number(m[3])) return null;\n", ""]]],
  ["a day bar dated by its stamp before its date", [["const t = spec.unit === \"day\" ? barDay(row) : barInstant(row);", "const t = barInstant(row) ?? (spec.unit === \"day\" ? barDay(row) : null);"]]],
  ["an unknown phase read as the regular session", [["BARS.PHASES[m] : BARS.PHASE_UNKNOWN;", "BARS.PHASES[m] : 0;"]]],
  ["a day bar given a phase", [["m: spec.unit === \"bar\" ? [] : null, got:", "m: [], got:"], ["m: spec.unit === \"bar\" ? phaseOf(row) : null });", "m: phaseOf(row) });"]]],
  ["the day asked from the sized operation", [["op: key === \"1d\" ? \"ohlc-1d\" : \"ohlc\",", "op: \"ohlc\","]]],
  ["a size asked with another size's window", [["params: { timeframe: spec.timeframe, limit: spec.limit } };", "params: { timeframe: \"1Y\", limit: spec.limit } };"]]],
  ["the switch on for any word", [["  return mode === \"owner\" && owner === true ? \"on\" : \"off\";", "  return mode ? \"on\" : \"off\";"]]],
  ["a member admitted under owner", [["  return mode === \"owner\" && owner === true ? \"on\" : \"off\";", "  return mode === \"owner\" ? \"on\" : \"off\";"]]],
  ["a misspelt size served as the day", [["  return Object.prototype.hasOwnProperty.call(BARS.TFS, key) ? key : null;", "  return Object.prototype.hasOwnProperty.call(BARS.TFS, key) ? key : BARS.DEFAULT;"]]],
  ["a size looked up on the prototype", [["  return Object.prototype.hasOwnProperty.call(BARS.TFS, key) ? key : null;", "  return key in BARS.TFS ? key : null;"]]],
  ["a cut read never marked", [["    truncated: r.got >= spec.limit,", "    truncated: false,"]]],
  ["the read time written as now", [["asOf: new Date(readAt).toISOString(),", "asOf: new Date().toISOString(),"]]],
  ["an unshaped answer called empty", [["!r.shaped ? BARS_WHY.unshaped : r.got === 0", "r.got === 0"]]],
  ["a payload with no usable bar called ok", [["  const status = r.n > 0 ? \"ok\" : \"quiet\";", "  const status = r.shaped ? \"ok\" : \"quiet\";"]]],
  ["the dropped rows left out of the counts", [["  const dropped = r.bad.shape + r.bad.time + r.bad.range;", "  const dropped = 0;"]]],
  ["a bare list of rows refused", [["  const rows = rowsOrNull(body);", "  const rows = body && Array.isArray(body.data) ? body.data : null;"]]],
];

let planted = 0;
for (const [name, transforms] of LEAF_PLANTS) {
  const M = await loadMutated("shared/flows-bars.js", transforms, { salt: ++planted });
  const failed = leafBattery(M);
  ok(failed.length > 0, `PLANTED, the model: ${name} must fail a rule`);
  if (SHOW) console.log(`  ${name} -> ${failed.slice(0, 3).join(" | ")}`);
}

const RTH = Date.parse("2026-08-24T15:00:00Z");
const POST = Date.parse("2026-08-24T21:30:00Z");
const NIGHT = Date.parse("2026-08-25T01:30:00Z");
const WEEKEND = Date.parse("2026-08-29T15:00:00Z");

async function routeBattery(R) {
  const bad = [];
  const rule = async (name, fn) => { let pass = false; try { pass = (await fn()) === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const world = ({ now = RTH, env = { FLOWS_BARS: "on" }, owner = false, body = FX.cases.find((c) => c.id === "intraday").body } = {}) => {
    const seen = { gates: [], serves: [], feeds: [] };
    const gate = { member: async () => true };
    const flights = new Map();
    const deps = {
      vendorGate: (e, session) => { seen.gates.push([e, session]); return gate; },
      isOwner: () => owner,
      readClock, ttlFor, failTtlFor,
      now: () => now,
      flights,
      serveCachedVendorRead: async (o) => { seen.serves.push(o); const payload = await o.build(async (p, q, opts) => { seen.feeds.push([p, q, opts]); return clone(body); }); return new Response(JSON.stringify(payload), { status: 200 }); },
    };
    const rows = R.flowsBarsRows(deps);
    const call = (query) => rows[0].handler({ env, ctx: { waitUntil() {} }, url: new URL("https://sc-world.test/api/flows/bars" + query), session: { username: "member" } });
    return { rows, call, seen, gate, flights, env };
  };
  const codeOf = async (p) => { try { await p; return null; } catch (e) { return e instanceof HttpError ? e.status + " " + e.code : "threw " + String(e && e.message); } };
  await rule("one row, GET, behind the Flows session", async () => { const w = world(); return w.rows.length === 1 && w.rows[0].id === "flows.bars" && w.rows[0].path === "/api/flows/bars" && same(w.rows[0].methods, ["GET"]) && w.rows[0].auth === "flows"; });
  await rule("a closed switch answers 404 before the name or the size is read", async () => { for (const env of [{}, { FLOWS_BARS: "off" }, { FLOWS_BARS: "owner" }, { FLOWS_BARS: "yes" }]) { const w = world({ env }); if ((await codeOf(w.call("?t=%20&tf=zz"))) !== "404 bars_off" || w.seen.gates.length || w.seen.serves.length) return false; } return true; });
  await rule("an owner is admitted under owner and a member is not", async () => { const a = world({ env: { FLOWS_BARS: "owner" }, owner: true }), b = world({ env: { FLOWS_BARS: "owner" }, owner: false }); return (await a.call("?t=SYX101&tf=15m")).status === 200 && (await codeOf(b.call("?t=SYX101&tf=15m"))) === "404 bars_off"; });
  await rule("a malformed name is 400 and an unknown size is 400, before the gate and the feed", async () => { const w = world(); return (await codeOf(w.call("?t=a/b&tf=15m"))) === "400 invalid_ticker" && (await codeOf(w.call("?tf=15m"))) === "400 invalid_ticker" && (await codeOf(w.call("?t=SYX101&tf=2m"))) === "400 invalid_tf" && w.seen.gates.length === 0 && w.seen.serves.length === 0 && w.seen.feeds.length === 0; });
  await rule("the copy and its failure mark are keyed by name and size", async () => { const w = world(); await w.call("?t=syx101&tf=15M"); await w.call("?t=SYX101"); const [a, b] = w.seen.serves; return a.cacheKey.url === internalKey("bars", "SYX101?tf=15m").url && a.failKey.url === internalKey("bars-fail", "SYX101?tf=15m").url && b.cacheKey.url === internalKey("bars", "SYX101?tf=1d").url && a.cacheKey.url !== b.cacheKey.url; });
  await rule("a copy lives 60 s in the session, 300 s until the after-hours session ends and six hours once the day is final", async () => { const ttl = async (now) => { const w = world({ now }); await w.call("?t=SYX101&tf=15m"); return [w.seen.serves[0].ttlSeconds, w.seen.serves[0].failTtlSeconds]; };
    return same(await ttl(RTH), [60, 60]) && same(await ttl(POST), [300, 300]) && same(await ttl(NIGHT), [21600, 300]) && same(await ttl(WEEKEND), [21600, 300]); });
  await rule("the member's gate and the shared flights are handed to the cached read, and no read is forced", async () => { const w = world(); await w.call("?t=SYX101&tf=15m"); const o = w.seen.serves[0]; return o.gate === w.gate && o.flights === w.flights && o.wantsRefresh === false && w.seen.gates.length === 1 && w.seen.gates[0][0] === w.env && w.seen.gates[0][1].username === "member" && o.env === w.env; });
  await rule("the feed is asked once for the size's own operation, window and limit, bounded by 8 s and 512 KiB", async () => { const w = world(); await w.call("?t=SYX101&tf=15m"); await w.call("?t=SYX101&tf=1d"); await w.call("?t=BRK.B&tf=1w"); const f = w.seen.feeds;
    return f.length === 3 && f[0][0] === "/api/stock/SYX101/ohlc/15m" && same(f[0][1], { timeframe: "2W", limit: 700 }) && same(f[0][2], { deadlineMs: 8000, maxBytes: 524288 }) && f[1][0] === "/api/stock/SYX101/ohlc/1d" && same(f[1][1], { timeframe: "2Y", limit: 520 }) && f[2][0] === "/api/stock/BRK.B/ohlc/1w" && same(f[2][1], { timeframe: "5Y", limit: 270 }); });
  await rule("the answer is the model's payload for the body the feed gave, stamped with the route's own clock and session", async () => { const w = world({ now: POST }); const res = await w.call("?t=SYX101&tf=15m"); const got = await res.json(); const want = LEAF.barsPayload({ ticker: "SYX101", tf: "15m", body: FX.cases.find((c) => c.id === "intraday").body, readAt: POST, session: "2026-08-24" }); return same(got, want) && got.asOf === new Date(POST).toISOString(); });
  return bad;
}

eq(await routeBattery(ROUTE), [], "THE ROUTE: one GET row behind the session; the switch, then the name and the size, then the member's gate; a copy keyed by name and size with a life that follows the session; the feed asked once, bounded");

const ROUTE_PLANTS = [
  ["the size left out of the copy's key", [["    const key = `${ticker}?tf=${tf}`;", "    const key = ticker;"]]],
  ["a read forced every time", [["      wantsRefresh: false,", "      wantsRefresh: true,"]]],
  ["the feed asked with no byte cap", [["{ deadlineMs: BARS_DEADLINE_MS, maxBytes: capOf(q.op) }", "{ deadlineMs: BARS_DEADLINE_MS }"]]],
  ["the feed asked with no deadline of its own", [["{ deadlineMs: BARS_DEADLINE_MS, maxBytes: capOf(q.op) }", "{ maxBytes: capOf(q.op) }"]]],
  ["the name read before the switch", [["    if (barsMode(env, isOwner(env, session.username)) !== \"on\") throw HttpError.of(\"bars_off\");\n    const ticker = requireTicker(url);\n", "    const ticker = requireTicker(url);\n    if (barsMode(env, isOwner(env, session.username)) !== \"on\") throw HttpError.of(\"bars_off\");\n"]]],
  ["every member treated as an owner", [["barsMode(env, isOwner(env, session.username))", "barsMode(env, true)"]]],
  ["the member's gate skipped", [["      gate: vendorGate(env, session),", "      gate: null,"]]],
  ["the gate built before the size is checked", [["    const tf = parseTf(url.searchParams.get(\"tf\"));\n", "    const early = vendorGate(env, session);\n    const tf = parseTf(url.searchParams.get(\"tf\"));\n"]]],
  ["one life for every copy", [["      ttlSeconds: ttlFor(clock, clock.day, \"stock\"),", "      ttlSeconds: 60,"]]],
  ["a copy that settles with the options and not the stock", [["      ttlSeconds: ttlFor(clock, clock.day, \"stock\"),", "      ttlSeconds: ttlFor(clock, clock.day, \"options\"),"]]],
  ["no failure mark", [["      failKey: internalKey(\"bars-fail\", key),", "      failKey: null,"]]],
  ["the failure mark kept under the copy's own key", [["      failKey: internalKey(\"bars-fail\", key),", "      failKey: internalKey(\"bars\", key),"]]],
  ["the payload stamped with the wall clock", [["readAt: ms, session: clock.day })", "readAt: Date.now(), session: clock.day })"]]],
  ["flights not shared", [["      flights,\n", "      flights: new Map(),\n"]]],
  ["an unknown size served as the day", [["    if (tf === null) throw HttpError.of(\"invalid_tf\");\n", ""], ["    const q = barsQuery(tf);", "    const q = barsQuery(tf || \"1d\");"]]],
];

for (const [name, transforms] of ROUTE_PLANTS) {
  const R = await loadMutated("server/routes/flows-bars.js", transforms, { salt: ++planted });
  const failed = await routeBattery(R);
  ok(failed.length > 0, `PLANTED, the route: ${name} must fail a rule`);
  if (SHOW) console.log(`  ${name} -> ${failed.slice(0, 3).join(" | ")}`);
}

{
  const op = opById("ohlc");
  eq([op.path, op.limiter, op.maxBytes, op.klass, op.licence], ["/api/stock/{ticker}/ohlc/{candle_size}", "ondemand", 524288, "market", "quote"], "THE OPERATION: the sized bars are a registered on-demand operation with a byte cap");
  eq(op.reads, ["open", "high", "low", "close", "volume", "start_time", "market_time", "date"], "and it names the fields the reducer reads");
  eq([opIdOf(pathFor("ohlc", { ticker: "SYX101", candle_size: "15m" })), opIdOf(pathFor("ohlc-1d", { ticker: "SYX101" }))], ["ohlc", "ohlc-1d"], "a sized path is metered as the sized operation and the day's as the day operation");
  ok(OPS.filter((o) => o.id === "ohlc").length === 1, "registered once");
  eq(ROUTE.capOf("ohlc"), 524288, "the route's cap for the sized operation is its registered cap");
  eq(ROUTE.capOf("ohlc-1d"), 524288, "and the day operation, which states none, takes the route's own");
  eq([ERRORS.bars_off[0], ERRORS.invalid_tf[0]], [404, 400], "the two error codes are in the table with their statuses");
  const reads = new Set(op.reads);
  const src = fs.readFileSync(path.join(ROOT, "shared/flows-bars.js"), "utf8");
  const rowReads = [...src.matchAll(/\brow\.([a-z_]+)\b/g)].map((m) => m[1]);
  ok(rowReads.length >= 7 && rowReads.every((k) => reads.has(k)), `every field the reducer reads off a row is one the operation lists (${[...new Set(rowReads)].join(", ")})`);
  const shapes = fs.readFileSync(path.join(ROOT, "scripts/flows-probe-shapes.json"));
  eq(FX.provenance.shapesSha256, createHash("sha256").update(shapes).digest("hex"), "the fixtures were built to the committed wire shapes: if they moved, run python3 tests/gen-bars-fixtures.py and read the diff");
  eq(FX.provenance.generatorSha256, createHash("sha256").update(fs.readFileSync(path.join(HERE, "gen-bars-fixtures.py"))).digest("hex"), "and by the generator as committed");
  ok(/synthetic/.test(FX.provenance.nature) && /not vendor data/.test(FX.provenance.nature) && /not vendor data/.test(FX.source), "the fixtures say they are synthetic and not feed data");
}

{
  const worker = (await import("../worker.js")).default;
  const intraday = FX.cases.find((c) => c.id === "intraday").body;
  const daily = FX.cases.find((c) => c.id === "daily").body;
  const calls = [];
  const world = (url) => {
    const m = /^\/api\/stock\/([^/]+)\/ohlc\/([^/]+)$/.exec(url.pathname);
    if (!m) return undefined;
    calls.push([decodeURIComponent(m[1]), m[2], Object.fromEntries(url.searchParams)]);
    if (m[1] === "SYX404") return undefined;
    return m[2] === "1d" ? daily : intraday;
  };
  const NOW = "2026-08-24T15:00:00Z";
  const cache = memoryCache();
  const base = { FLOWS_BARS: "on", UW_NOW: NOW };
  const [first, second, day] = await routes(worker, ["/api/flows/bars?t=SYX101&tf=15m", "/api/flows/bars?t=SYX101&tf=15m", "/api/flows/bars?t=SYX101"], world, base, { cache });
  eq([first.res.status, first.body.status, first.body.n, first.body.tf, first.body.unit], [200, "ok", 128, "15m", "bar"], "THROUGH THE WORKER: a member's read answers the reduced bars");
  eq(first.body.asOf, new Date(NOW).toISOString(), "stamped with the read clock");
  eq([first.res.headers.get("Cache-Control"), first.res.headers.get("X-Content-Type-Options")], ["no-store", "nosniff"], "through the finaliser: no-store and the security headers");
  ok(calls.filter((c) => c[1] === "15m").length <= 2 && same(calls.find((c) => c[1] === "15m"), ["SYX101", "15m", { timeframe: "2W", limit: "700" }]), "the feed was asked for the name's 15-minute bars with the size's window and limit");
  eq([day.res.status, day.body.tf, day.body.unit, day.body.n, day.body.m], [200, "1d", "day", 40, null], "with no size the day's bars are served, from the day operation");
  ok(same(calls.find((c) => c[1] === "1d"), ["SYX101", "1d", { timeframe: "2Y", limit: "520" }]), "asked with two years and its limit");
  const before = calls.length;
  const [again] = await routes(worker, ["/api/flows/bars?t=SYX101&tf=15m"], world, base, { cache });
  eq([again.res.status, again.res.headers.get("X-Chain-Cache"), calls.length], [200, "hit", before], "a second read inside the copy's life is served from the copy with no feed call");
  ok(same(viewOf(again.body), viewOf(first.body)), "and is the same bars");
  for (const env of [{ UW_NOW: NOW }, { UW_NOW: NOW, FLOWS_BARS: "off" }, { UW_NOW: NOW, FLOWS_BARS: "owner", FLOWS_RT_USERS: "someone-else" }]) {
    const [off] = await routes(worker, ["/api/flows/bars?t=SYX101&tf=15m"], world, env, { cache: memoryCache() });
    eq([off.res.status, off.body.error.code], [404, "bars_off"], `the switch ${JSON.stringify(env.FLOWS_BARS)} closes the route for a member`);
  }
  const [owner] = await routes(worker, ["/api/flows/bars?t=SYX101&tf=15m"], world, { UW_NOW: NOW, FLOWS_BARS: "owner", FLOWS_RT_USERS: FIXTURE_ROSTER[0] }, { cache: memoryCache() });
  eq(owner.res.status, 200, "and owner opens it to an owner");
  const [badT, badTf] = await routes(worker, ["/api/flows/bars?t=a%2Fb&tf=15m", "/api/flows/bars?t=SYX101&tf=2m"], world, base, { cache: memoryCache() });
  eq([badT.res.status, badT.body.error.code, badTf.res.status, badTf.body.error.code], [400, "invalid_ticker", 400, "invalid_tf"], "a malformed name and an unknown size are 400 with their codes");
  const failing = memoryCache();
  const n0 = calls.length;
  const [gone] = await routes(worker, ["/api/flows/bars?t=SYX404&tf=1h"], world, base, { cache: failing });
  const n1 = calls.length;
  const [goneAgain] = await routes(worker, ["/api/flows/bars?t=SYX404&tf=1h"], world, base, { cache: failing });
  eq([gone.res.status, gone.body.error.code, n1 - n0], [502, "chain_upstream", 1], "a feed that answers an error is a 502 after one call");
  eq([goneAgain.res.status, goneAgain.body.error.code, calls.length - n1], [502, "chain_upstream", 0], "and the failure is remembered: the next read makes no feed call");
  const n2 = calls.length;
  const [refused] = await routes(worker, ["/api/flows/bars?t=SYX101&tf=4h"], world, { ...base, MEMBER_VENDOR: tokenBucket(0) }, { cache: memoryCache() });
  eq([refused.res.status, refused.body.error.code, refused.res.headers.get("Retry-After"), calls.length - n2], [429, "rate_limited", "60", 0], "a member past the per-minute line is refused with Retry-After and no feed call");
  const n3 = calls.length;
  const [spent] = await routes(worker, ["/api/flows/bars?t=SYX101&tf=4h"], world, { ...base, UW_ONDEMAND: tokenBucket(0) }, { cache: memoryCache() });
  eq([spent.res.status, calls.length - n3], [429, 0], "and so is any read once the shared on-demand budget is spent");
  const realFetch = globalThis.fetch;
  const anon = await worker.fetch(new Request("https://sc-world.test/api/flows/bars?t=SYX101"), { ...base, DB: null, SESSION_SECRET: "x".repeat(40), FLOWS_CREDENTIALS: "{}" }, { waitUntil() {} });
  globalThis.fetch = realFetch;
  eq(anon.status, 401, "an anonymous reader is 401");
}

console.log(`✓ flows-bars: ${checks} assertions, ${planted} planted wrong builds each failed — the price chart's bars with no server: the feed's candles reduced to columns and held to an independent reduction on nine synthetic bodies (sorting, duplicates, impossible ranges, zone-less instants, impossible days, missing volumes, unknown phases, a bare list, an unshaped answer), the sizes with their windows and limits, the switch, the route's order of checks, its copy keyed by name and size with a life that follows the session, the feed asked once inside a byte cap and a deadline, the registered operation and its meter id, and the same route through the Worker with a stubbed feed: a hit with no second call, a remembered failure, the member's line and the shared budget`);
