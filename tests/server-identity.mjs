import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRouter } from "../server/router.js";
import {
  LOGO_EDGE_TTL_S, LOGO_EXACT_CACHE, LOGO_LOOSE_CACHE, LOGO_PATH, NAMES_PATH, NAMES_TTL_S, flowsIdentityRows, keepsOwnCache, versionParam,
} from "../server/routes/flows-identity.js";
import { assetsOn } from "../server/routes/flows-pages.js";
import { buildNames, epochDay, fromBase64, logoRow, logoVersion, namesIndex } from "../shared/flows-identity.js";
import { FLOWS_PAGES, assetShell } from "../shared/flows-pages.js";
import { ingestKeyParts, INGEST_LIST_KINDS } from "../server/store.js";
import { productOf, productById, tickerOfKey, GLOBAL_KEYS, NIGHTLY_GLOBAL_KEYS, NAME_KINDS } from "../shared/flows-products.js";
import * as DOOR from "../shared/flows-door.js";
import { validate } from "../shared/flows-contracts.js";
import { FAKE_PIXEL_PNG } from "../scripts/flows-legs/identity-fake.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import worker from "../worker.js";

let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const thrown = async (fn) => { try { await fn(); } catch (e) { return e; } return null; };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOW = Date.parse("2026-12-04T22:00:00Z");
const SESSION = "2026-12-04";
const PIXEL = fromBase64(FAKE_PIXEL_PNG);
const VER = logoVersion(PIXEL);
const HOST = "https://flows.test";

const NAMES = buildNames({ at: NOW, session: SESSION, names: ["SYX101", "SYX102"], updates: new Map([["SYX101", { nm: "Larkspur Tooling Inc Class A Common Stock", lg: VER, d: epochDay(NOW) }]]) }).payload;
const SERVED = { ...NAMES, nm: ["Larkspur Tooling Inc", null], sn: ["Larkspur Tooling", null] };
const LOGO = logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/png", w: 1, h: 1, bytes: PIXEL }).row;
const stored = (body) => ({ payload: typeof body === "string" ? body : JSON.stringify(body), updatedAt: NOW });

const nameOf = (key) => (typeof key === "string" ? key : key.url);

function cacheFake() {
  const held = new Map();
  const log = [];
  return {
    held, log,
    async match(key) { log.push(["match", nameOf(key)]); const hit = held.get(nameOf(key)); return hit ? new Response(hit.body.slice(), { headers: hit.headers }) : undefined; },
    async put(key, response) { log.push(["put", nameOf(key)]); held.set(nameOf(key), { body: new Uint8Array(await response.arrayBuffer()), headers: Object.fromEntries(response.headers) }); },
  };
}

async function world(rows, behaviour, run, rowsOf = flowsIdentityRows) {
  const prior = globalThis.caches;
  const cache = behaviour && behaviour.noCache ? null : cacheFake();
  if (cache) globalThis.caches = { default: cache }; else delete globalThis.caches;
  const reads = [];
  const waits = [];
  const deps = {
    readFlowsPayload: async (env, key, trace) => {
      reads.push(key);
      if (behaviour && behaviour.fail) { if (trace) trace.failed = true; return null; }
      return rows[key] || null;
    },
    storeGone: () => Object.assign(new Error("store"), { status: 503, code: "store_quota" }),
  };
  const table = createRouter(rowsOf(deps));
  const gates = { flows: async (request) => (request.headers.get("X-Test-User") ? { username: request.headers.get("X-Test-User") } : null) };
  const call = async (pathAndQuery, { user = "member", method = "GET" } = {}) => {
    const url = new URL(HOST + pathAndQuery);
    const request = new Request(url, { method, headers: user ? { "X-Test-User": user } : {} });
    const res = await table.handle({ request, env: {}, url, ctx: { waitUntil: (p) => waits.push(p) } }, gates);
    await Promise.all(waits.splice(0));
    return res;
  };
  try { return await run({ call, reads, cache, table }); } finally { if (prior === undefined) delete globalThis.caches; else globalThis.caches = prior; }
}

async function battery(rowsOf) {
  const bad = [];
  const rule = async (name, fn) => { let pass = false; try { pass = (await fn()) === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const same = (a, b) => { try { assert.deepEqual(a, b); return true; } catch { return false; } };

  await world({ names: stored(NAMES), "logo:SYX101": stored(LOGO) }, null, async (w) => {
    await rule("table: two rows, the list for GET and the image for GET and HEAD, both behind the session", async () =>
      same(w.table.rows.map((r) => [r.path, r.methods, r.auth]), [[NAMES_PATH, ["GET"], "flows"], [LOGO_PATH, ["GET", "HEAD"], "flows"]]));
    await rule("gates: a POST is the 405 before the 401, an anonymous read the 401", async () => {
      const e405 = await thrown(() => w.call(NAMES_PATH, { method: "POST", user: null }));
      const e401 = await thrown(() => w.call(NAMES_PATH, { user: null }));
      const l401 = await thrown(() => w.call(LOGO_PATH + "?t=SYX101", { user: null }));
      return e405 && e405.status === 405 && e401 && e401.status === 401 && l401 && l401.status === 401 && w.reads.length === 0;
    });
    const first = await w.call(NAMES_PATH);
    const body = await first.json();
    await rule("names: the stored list with each company's plain name and short name, and one row read", async () => first.status === 200 && same(body, SERVED) && same(w.reads, ["names"]) && first.headers.get("X-Names-Cache") === "miss" && first.headers.get("X-Payload-Updated") === String(NOW));
    await rule("names: it states no freshness of its own (a weekly list is not a nightly payload)", async () => first.headers.get("X-Fresh-State") === null);
    const second = await w.call(NAMES_PATH);
    await rule("names: a repeat inside five minutes costs no row", async () => second.status === 200 && same(await second.json(), SERVED) && same(w.reads, ["names"]) && second.headers.get("X-Names-Cache") === "hit" && second.headers.get("X-Payload-Updated") === String(NOW));
    await rule("names: the copy is kept for the stated time", async () => [...w.cache.held.values()].some((h) => h.headers["cache-control"] === `max-age=${NAMES_TTL_S}`));

    w.reads.length = 0;
    const img = await w.call(`${LOGO_PATH}?t=SYX101&v=${VER}`);
    const bytes = new Uint8Array(await img.arrayBuffer());
    await rule("logo: the stored bytes under their own type, with one row read", async () => img.status === 200 && img.headers.get("Content-Type") === "image/png" && Buffer.compare(Buffer.from(bytes), Buffer.from(PIXEL)) === 0 && same(w.reads, ["logo:SYX101"]));
    await rule("logo: asked by its version it may be kept for a year by the reader alone", async () => img.headers.get("Cache-Control") === LOGO_EXACT_CACHE && /^private, /.test(LOGO_EXACT_CACHE) && /immutable/.test(LOGO_EXACT_CACHE) && img.headers.get("X-Logo-Version") === String(VER));
    const again = await w.call(`${LOGO_PATH}?t=SYX101&v=${VER}`);
    await rule("logo: a repeat costs no row and is the same answer", async () => again.status === 200 && same(w.reads, ["logo:SYX101"]) && again.headers.get("X-Logo-Cache") === "hit" && again.headers.get("Cache-Control") === LOGO_EXACT_CACHE &&
      Buffer.compare(Buffer.from(new Uint8Array(await again.arrayBuffer())), Buffer.from(PIXEL)) === 0 && again.headers.get("Content-Type") === "image/png");
    await rule("logo: the kept copy is for a day", async () => [...w.cache.held.values()].some((h) => h.headers["cache-control"] === `max-age=${LOGO_EDGE_TTL_S}`));
    const stale = await w.call(`${LOGO_PATH}?t=SYX101&v=${VER === 5 ? 6 : 5}`);
    await rule("logo: asked by another version it is served for an hour, never as immutable", async () => stale.status === 200 && stale.headers.get("Cache-Control") === LOGO_LOOSE_CACHE && stale.headers.get("X-Logo-Version") === String(VER));
    await rule("logo: a copy kept under a wrong version is kept five minutes, not a day", async () => {
      const kept = [...w.cache.held.entries()].find(([k]) => k.endsWith("SYX101." + (VER === 5 ? 6 : 5)));
      return Boolean(kept) && kept[1].headers["cache-control"] === `max-age=${NAMES_TTL_S}`;
    });
    const bare = await w.call(`${LOGO_PATH}?t=SYX101`);
    await rule("logo: asked with no version, the same", async () => bare.status === 200 && bare.headers.get("Cache-Control") === LOGO_LOOSE_CACHE);
    const staleAgain = await w.call(`${LOGO_PATH}?t=SYX101&v=${VER === 5 ? 6 : 5}`);
    await rule("logo: a kept copy under a wrong version is still not immutable", async () => staleAgain.headers.get("X-Logo-Cache") === "hit" && staleAgain.headers.get("Cache-Control") === LOGO_LOOSE_CACHE);
    const head = await w.call(`${LOGO_PATH}?t=SYX101&v=${VER}`, { method: "HEAD" });
    await rule("logo: a HEAD is answered", async () => head.status === 200 && head.headers.get("Content-Type") === "image/png");
    const none = await w.call(`${LOGO_PATH}?t=SYX102&v=3`);
    const noneBody = await none.json();
    await rule("logo: a name with none is a small JSON 404, not an empty image and not a page", async () => none.status === 404 && noneBody.error.code === "not_found" && /application\/json/.test(none.headers.get("Content-Type")) && none.headers.get("Cache-Control") === null);
    const badT = await thrown(() => w.call(`${LOGO_PATH}?t=not%20ok`));
    const noT = await thrown(() => w.call(LOGO_PATH));
    await rule("logo: a ticker that is not one is a 400 before any read", async () => { const before = w.reads.length; const e = await thrown(() => w.call(`${LOGO_PATH}?t=1ABC`)); return badT && badT.status === 400 && noT && noT.status === 400 && e && e.status === 400 && w.reads.length === before; });
  }, rowsOf);

  await world({}, null, async (w) => {
    const res = await w.call(NAMES_PATH);
    const body = await res.json();
    await rule("names: before the first run the answer is pending and empty, and is not kept", async () => res.status === 200 && body.status === "pending" && body.n === 0 && same(body.t, []) && same(body.nm, []) && same(body.lg, []) && w.cache.held.size === 0);
  }, rowsOf);

  await world({ names: stored(NAMES), "logo:SYX101": stored(LOGO) }, { fail: true }, async (w) => {
    const a = await thrown(() => w.call(NAMES_PATH));
    const b = await thrown(() => w.call(`${LOGO_PATH}?t=SYX101&v=${VER}`));
    await rule("store: an unreadable store is its own 503, never a pending list or a 404", async () => a && a.status === 503 && b && b.status === 503);
  }, rowsOf);

  await world({ names: stored(NAMES), "logo:SYX101": stored(LOGO) }, { noCache: true }, async (w) => {
    const a = await w.call(NAMES_PATH);
    const b = await w.call(`${LOGO_PATH}?t=SYX101&v=${VER}`);
    await rule("cache: where there is no cache the routes still answer", async () => a.status === 200 && b.status === 200 && w.reads.length === 2);
  }, rowsOf);

  const tampered = [
    ["another name's row", { ...LOGO, ticker: "SYX102" }],
    ["a row whose bytes are text", { ...LOGO, b64: Buffer.from("<script>alert(1)</script> and more text here").toString("base64"), n: 44 }],
    ["a row that says svg", { ...LOGO, type: "image/svg+xml" }],
    ["a row with a wrong version", { ...LOGO, ver: VER + 1 }],
    ["text that is not JSON", "{not json"],
    ["an array", []],
  ];
  for (const [what, row] of tampered) {
    await world({ "logo:SYX101": stored(row) }, null, async (w) => {
      const e = await w.call(`${LOGO_PATH}?t=SYX101&v=${VER}`);
      await rule("logo: " + what + " is a 404 and is not kept", async () => e.status === 404 && (await e.json()).error.code === "not_found" && w.cache.held.size === 0);
    }, rowsOf);
  }
  return bad;
}

eq(await battery(flowsIdentityRows), [], "the routes pass every rule");

{
  eq([versionParam(new URL(HOST + "/x?v=12")), versionParam(new URL(HOST + "/x?v=0")), versionParam(new URL(HOST + "/x?v=-3")), versionParam(new URL(HOST + "/x?v=1e3")), versionParam(new URL(HOST + "/x?v=99999999999")), versionParam(new URL(HOST + "/x"))],
    [12, null, null, null, null, null], "a version is a positive integer of at most 31 bits, or it is not one");
  const res = (status, type) => new Response("x", { status, headers: { "Content-Type": type } });
  eq([keepsOwnCache(new URL(HOST + LOGO_PATH), res(200, "image/png"), "GET"), keepsOwnCache(new URL(HOST + LOGO_PATH), res(200, "image/webp"), "HEAD")], [true, true], "A LOGO KEEPS ITS OWN CACHE POLICY: a 200 image from the logo path");
  eq([keepsOwnCache(new URL(HOST + LOGO_PATH), res(404, "image/png"), "GET"), keepsOwnCache(new URL(HOST + LOGO_PATH), res(200, "application/json"), "GET"),
    keepsOwnCache(new URL(HOST + LOGO_PATH), res(200, "image/png"), "POST"), keepsOwnCache(new URL(HOST + "/flows/"), res(200, "image/png"), "GET"),
    keepsOwnCache(new URL(HOST + NAMES_PATH), res(200, "image/png"), "GET")], [false, false, false, false, false], "and nothing else does: not its errors, not another path, not another method");
}

{
  const env = { ASSETS: { fetch: async () => new Response("x", { status: 404 }) } };
  const ctx = { waitUntil() {} };
  const anon = await worker.fetch(new Request("https://anilkaya.org/flows/logo?t=NVDA&v=3"), env, ctx);
  eq([anon.status, anon.headers.get("Cache-Control"), anon.headers.get("Content-Type")], [401, "no-store", "application/json; charset=utf-8"], "THROUGH THE WORKER an anonymous logo request is a JSON 401 that no cache keeps");
  ok(anon.headers.get("X-Content-Type-Options") === "nosniff", "with the security headers, nosniff among them");
  const names = await worker.fetch(new Request("https://anilkaya.org/api/flows/names"), env, ctx);
  eq([names.status, names.headers.get("Cache-Control")], [401, "no-store"], "and so is the list");
  const post = await worker.fetch(new Request("https://anilkaya.org/flows/logo?t=NVDA", { method: "POST" }), env, ctx);
  eq([post.status, post.headers.get("Allow")], [405, "GET, HEAD"], "a POST to the logo path is a 405 that names GET and HEAD");
  const src = fs.readFileSync(path.join(ROOT, "worker.js"), "utf8");
  ok(/if \(!publicMarkets && !keepsOwnCache\(url, out, request\.method\)\) out\.headers\.set\("Cache-Control", "no-store"\);/.test(src), "the finalizer makes one exception to no-store under /flows, and it is the logo's");
  ok(/flowsIdentityRows\(\{ readFlowsPayload, storeGone \}\)/.test(src), "the family is mounted with the Worker's own reader");
}

{
  eq([ingestKeyParts("names").valid, ingestKeyParts("logo:NVDA").valid, ingestKeyParts("logo:nvda").valid, ingestKeyParts("logo:").valid, ingestKeyParts("logos").valid], [true, true, false, false, false], "THE DOOR admits the list and a logo keyed by a real ticker, and nothing near them");
  ok(INGEST_LIST_KINDS.includes("logo"), "the door lists stored logos, so the leg can retire one whose name left");
  ok(productOf("names") === productById("names") && GLOBAL_KEYS.includes("names") && !NIGHTLY_GLOBAL_KEYS.includes("names"), "the list is a registered weekly product, so no nightly check waits for it");
  ok(productOf("logo:NVDA") === productById("logo") && tickerOfKey("logo:NVDA") === "NVDA" && !NAME_KINDS.includes("logo") && productById("logo").population === "universe", "a logo is a registered product keyed by name and outside the coverage contract");
  ok(productById("logo").capBytes === 32 * 1024 && productById("names").capBytes === 96 * 1024, "each with a stated size");
  eq([DOOR.productOf("logo:NVDA"), DOOR.productOf("names"), DOOR.tickerOfKey("logo:NVDA")], ["logo", "names", "NVDA"], "the door's inspector knows both");
  const realLogo = logoRow({ ticker: "NVDA", at: NOW, session: SESSION, type: "image/png", w: 1, h: 1, bytes: PIXEL }).row;
  const realNames = buildNames({ at: NOW, session: SESSION, names: ["NVDA", "AAPL"], updates: new Map([["NVDA", { nm: "Example Name", lg: VER, d: epochDay(NOW) }]]) }).payload;
  const li = DOOR.inspect("logo:NVDA", JSON.stringify(realLogo), { now: NOW });
  const ni = DOOR.inspect("names", JSON.stringify(realNames), { now: NOW });
  eq([li.structural, ni.structural], [[], []], "the inspector finds nothing wrong with what the leg writes");
  const codes = (key, body) => DOOR.inspect(key, JSON.stringify(body), { now: NOW }).structural.map((s) => s.code + ":" + s.path).sort();
  eq(codes("logo:NVDA", { ...realLogo, ticker: "AAPL" }), ["ticker_mismatch:ticker"], "a logo filed under another name is found");
  eq(codes("logo:NVDA", { ...realLogo, type: "image/svg+xml", ver: 0 }), ["invalid_shape:type", "invalid_shape:ver"], "a drawing or a missing version is found");
  eq(codes("names", { ...realNames, nm: ["one"] }), ["column_length:nm"], "a ragged list is found");
  eq(codes("names", { ...realNames, t: ["NVDA", "not ok"], n: 2 }), ["ticker_grammar:t[1]"], "and a row that is not a ticker");
  const { b64, ...noBytes } = realLogo;
  eq(codes("logo:NVDA", noBytes), ["missing_key:b64"], "and a logo with no bytes");
  eq([validate("logo:NVDA", realLogo, {}).structural, validate("names", realNames, {}).structural], [[], []], "the payload contracts accept both");
  ok(validate("logo:NVDA", { ...realLogo, b64: "not base64!" }, {}).structural.length > 0 && validate("names", { ...realNames, lg: [] }, {}).structural.length > 0, "and refuse a broken one of each");
  ok(validate("logo:SYN101", { ...LOGO, ticker: "SYN101" }, {}).structural.length > 0 && validate("logo:SYN101", { ...LOGO, ticker: "SYN101" }, { allowSynthetic: true }).structural.length === 0, "a synthetic name's logo is refused outside a test and accepted inside one");
  ok(validate("logo:NVDA", { ...realLogo, fixture: true }, {}).structural.length > 0, "and so is a row stamped as invented");
}

{
  eq([assetsOn({ FLOWS_ASSETS: "on" }), assetsOn({ FLOWS_ASSETS: " On " }), assetsOn({ FLOWS_ASSETS: "owner" }), assetsOn({ FLOWS_ASSETS: "" }), assetsOn({}), assetsOn(null)], [true, true, false, false, false, false], "THE SWITCH is the exact word on; anything else is off");
  const toml = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
  ok(/^FLOWS_ASSETS = "on"$/m.test(toml), "and production says on");
  const page = String(FLOWS_PAGES.tickerPage({ username: "tester" }));
  const shelled = assetShell(page, true);
  eq(assetShell(page, false), page, "with the switch off a page is byte for byte what it was");
  eq(assetShell(page, "on"), page, "and only the boolean true turns it on");
  const scripts = [...shelled.matchAll(/<script src="\/assets\/js\/([a-z0-9.-]+)\?v=\d+" defer><\/script>/g)].map((m) => m[1]);
  eq(scripts.indexOf("flows-asset.js"), scripts.indexOf("flows-ui.js") + 1, "with it on the helper is the script right after the kernel, before anything that captures the kernel");
  eq(shelled.length - page.length, shelled.split("flows-asset.js")[0].length >= 0 ? `\n<script src="/assets/js/flows-asset.js?v=0" defer></script>`.length + String(fs.readFileSync(path.join(ROOT, "assets/version.txt"), "utf8").trim()).length - 1 : 0, "and one script tag is all it adds");
  eq(assetShell(shelled, true), shelled, "shelling twice adds nothing");
  const about = String(FLOWS_PAGES.aboutPage());
  eq(assetShell(about, true), about, "a page with no kernel gets no helper");
}

const PLANTS = [
  ["a logo with a wrong version is immutable", [["\"Cache-Control\": asked !== null && asked === ver ? LOGO_EXACT_CACHE : LOGO_LOOSE_CACHE,", "\"Cache-Control\": LOGO_EXACT_CACHE,"]]],
  ["a logo is public", [["export const LOGO_EXACT_CACHE = \"private, max-age=31536000, immutable\";", "export const LOGO_EXACT_CACHE = \"public, max-age=31536000, immutable\";"]]],
  ["the list is read on every call", [["    const hit = await edgeCache.get(key);\n    if (hit) return new Response(hit.body, { status: 200, headers: { \"Content-Type\": JSON_TYPE", "    const hit = null;\n    if (hit) return new Response(hit.body, { status: 200, headers: { \"Content-Type\": JSON_TYPE"]]],
  ["a logo is read on every call", [["    const hit = await edgeCache.get(key);\n    if (hit) return answer(", "    const hit = null;\n    if (hit) return answer("]]],
  ["an unreadable store reads as nothing stored", [["    if (trace.failed) throw storeGone();\n", ""]]],
  ["a row is served without being checked", [["logoOf(parseObject(row.payload), ticker)", "((r) => (r && typeof r.b64 === \"string\" ? { bytes: Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0)), type: r.type, ver: r.ver } : null))(parseObject(row.payload))"]]],
  ["the stored name printed as it came", [["    const body = namesServed(row.payload);", "    const body = row.payload;"]]],
  ["the kept copy left as stored", [["keepAlive(ctx, edgeCache.put(key, new Response(body, {", "keepAlive(ctx, edgeCache.put(key, new Response(row.payload, {"]]],
  ["a pending list is kept", [["    if (row === null || typeof row.payload !== \"string\") return json(PENDING);\n", "    if (row === null || typeof row.payload !== \"string\") { keepAlive(ctx, edgeCache.put(key, new Response(JSON.stringify(PENDING), { headers: { \"Cache-Control\": \"max-age=300\" } }))); return json(PENDING); }\n"]]],
  ["the list needs no session", [["{ id: \"flows.names\", path: NAMES_PATH, methods: [\"GET\"], auth: \"flows\", handler: names }", "{ id: \"flows.names\", path: NAMES_PATH, methods: [\"GET\"], auth: \"none\", handler: names }"]]],
  ["a logo needs no session", [["{ id: \"flows.logo\", path: LOGO_PATH, methods: [\"GET\", \"HEAD\"], auth: \"flows\", handler: logo }", "{ id: \"flows.logo\", path: LOGO_PATH, methods: [\"GET\", \"HEAD\"], auth: \"none\", handler: logo }"]]],
  ["a wrong version's copy is kept for a day", [["`max-age=${asked !== null && asked === held.ver ? LOGO_EDGE_TTL_S : NAMES_TTL_S}`", "`max-age=${LOGO_EDGE_TTL_S}`"]]],
  ["a missing logo is an empty image", [["    if (held === null) return json({ error: { code: \"not_found\", message: \"No logo is stored for this name\" } }, 404);\n", "    if (held === null) return new Response(new Uint8Array(0), { status: 200, headers: { \"Content-Type\": \"image/png\" } });\n"]]],
  ["the list states a nightly's freshness", [["\"X-Payload-Updated\": updated, \"X-Names-Cache\": \"miss\" } });", "\"X-Payload-Updated\": updated, \"X-Names-Cache\": \"miss\", \"X-Fresh-State\": \"stale\" } });"]]],
];
for (const [title, transforms] of PLANTS) {
  const mod = await loadMutated("server/routes/flows-identity.js", transforms, { salt: ++planted });
  let failed;
  try { failed = (await battery(mod.flowsIdentityRows)).length > 0; } catch { failed = true; }
  if (!failed && title === "a logo is public") failed = !/^private, /.test(mod.LOGO_EXACT_CACHE);
  ok(failed, "PLANTED WRONG BUILD, " + title + ": a rule fails");
}

console.log(`✓ server-identity: ${checks} assertions, ${planted} planted wrong builds each failed — the names list and the logo image behind the Flows session: one row read on a miss and none on a repeat, a logo asked by its version kept for a year by the reader alone and by any other version for an hour, a row checked before it is served, an unreadable store its own 503, and the one exception the finalizer makes to no-store`);
