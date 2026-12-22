import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLOWS_COOKIE, sessionEpoch, signFlowsSession } from "../shared/flows-auth.js";
import { FIELD_SIGN, buildField, readField } from "../shared/flows-field-layout.js";
import { ERRORS } from "../server/errors.js";
import * as ROUTE from "../server/routes/flows-field.js";
import { fieldBody, halfDays } from "../shared/flows-page-field.js";
import { FIXTURE_ROSTER } from "./lib/fixture-roster.mjs";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { fieldWorld } from "./lib/field-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };
const SESSION_SECRET = "field-session-secret-abcdefghijklmnopqrstuvwxyz", [OWNER, MEMBER] = FIXTURE_ROSTER;
const creds = JSON.stringify({ [OWNER]: "x".repeat(43), [MEMBER]: "y".repeat(43) });
const tokens = {};
for (const [who, name] of [["owner", OWNER], ["member", MEMBER]]) tokens[who] = await signFlowsSession(name, SESSION_SECRET, 3600, sessionEpoch({ SESSION_SECRET, FLOWS_CREDENTIALS: creds }));

class FakeCache {
  constructor() { this.entries = new Map(); this.puts = 0; }
  async match(key) { const hit = this.entries.get(String(key.url || key)); return hit ? hit.clone() : undefined; }
  async put(key, response) { this.puts++; this.entries.set(String(key.url || key), response.clone()); }
}

const WORLD = fieldWorld({ n: 300, seed: 8 }), NEXT = structuredClone(WORLD.universe);
NEXT.cols.mcap[5] = 900;
NEXT.generatedAt = "2026-12-21T22:32:24.372Z";
const WANT = JSON.stringify(buildField({ relations: WORLD.relations, universe: WORLD.universe }));
const MAP = buildField({ relations: WORLD.relations, universe: NEXT, prior: JSON.parse(WANT) });
const worker = (await import("../worker.js?field=1")).default;
const realFetch = globalThis.fetch;
const asked = [];
globalThis.fetch = async (input) => { asked.push(String(input && input.url ? input.url : input)); throw new Error("no outside read"); };

function through({ env = {}, rows = true } = {}) {
  const f = fakeD1(), cache = new FakeCache();
  if (rows) { f.put("relations", WORLD.relations, 1000); f.put("universe", WORLD.universe, 2000); }
  globalThis.caches = { default: cache };
  const e = { DB: f.D1, SESSION_SECRET, FLOWS_CREDENTIALS: creds, FLOWS_RT_USERS: OWNER, FLOWS_READ_MODE: "off", FLOWS_FIELD: "on", ...env };
  const call = async ({ who = "owner", method = "GET", anon = false, route = "/api/flows/field" } = {}) => {
    const before = f.trips.length, res = await worker.fetch(new Request("https://anilkaya.org" + route, { method, headers: anon ? {} : { cookie: FLOWS_COOKIE + "=" + tokens[who], "Sec-Fetch-Site": "same-origin" } }), e, { waitUntil() {} });
    return { res, text: await res.text(), rows: f.rowsRead(before), trips: f.trips.length - before, how: res.headers.get("X-Field-Cache") };
  };
  return { call, f, cache };
}

const store = (rows) => ({ rows, reads: 0, down: false, async readMany(env, keys) { this.reads++; if (this.down) return null; return new Map(keys.filter((k) => this.rows[k]).map((k) => [k, this.rows[k]])); } });
const row = (payload, updatedAt) => ({ payload: typeof payload === "string" ? payload : JSON.stringify(payload), updatedAt });

function direct(module, { rows = { relations: row(WORLD.relations, 1000), universe: row(WORLD.universe, 2000) }, cache = new FakeCache(), at = 1e12 } = {}) {
  const s = store(rows), clock = { at };
  const fresh = () => module.flowsFieldRows({ store: s, isOwner: (_, name) => name === OWNER, now: () => clock.at })[0].handler;
  let handler = fresh();
  const call = async (env = { FLOWS_FIELD: "on" }, username = MEMBER) => {
    globalThis.caches = { default: cache };
    const reads = s.reads, waits = [];
    try {
      const res = await handler({ env, ctx: { waitUntil: (p) => waits.push(p) }, session: { username } });
      await Promise.all(waits);
      return { status: res.status, how: res.headers.get("X-Field-Cache"), updated: res.headers.get("X-Payload-Updated"), text: await res.text(), reads: s.reads - reads };
    } catch (error) { return { status: error.status, code: error.code, reads: s.reads - reads }; }
  };
  return { call, clock, cache, store: s, isolate: () => { handler = fresh(); } };
}

async function battery(module) {
  const faults = [];
  let count = 0;
  const say = (c, m) => { count++; if (!c) faults.push(m); };
  {
    const r = direct(module), miss = await r.call();
    say(miss.status === 200 && miss.how === "miss" && miss.reads === 2 && miss.updated === "1000", "with no map stored the first read builds from the two rows: " + JSON.stringify([miss.status, miss.how, miss.reads, miss.updated]));
    say(miss.text === WANT, "and answers the leaf's own bytes");
    const hit = await r.call();
    say(hit.how === "hit" && hit.reads === 0 && hit.text === WANT, "inside five minutes the kept copy answers with no read");
    r.isolate();
    r.clock.at += 299e3;
    const other = await r.call();
    say(other.how === "hit" && other.reads === 0, "in every isolate, to the last second");
    r.clock.at += 2e3;
    const kept = await r.call();
    say(kept.how === "kept" && kept.reads === 2 && kept.text === WANT, "past five minutes the stamps are read and the same copy answers: " + kept.how);
    r.clock.at += 200e3;
    const again = await r.call();
    say(again.how === "hit" && again.reads === 0, "and is good for five minutes more");
    r.clock.at += 301e3;
    r.store.rows = { ...r.store.rows, universe: row(NEXT, 3000) };
    const fresh = await r.call();
    say(fresh.how === "miss" && fresh.text === JSON.stringify(buildField({ relations: WORLD.relations, universe: NEXT })) && fresh.text !== WANT, "a new universe is a new plane: " + fresh.how);
    r.clock.at += 301e3;
    r.store.down = true;
    const last = await r.call();
    say(last.status === 200 && last.how === "last" && last.text === fresh.text, "with the store down the last plane still answers: " + last.how);
  }
  {
    const text = JSON.stringify(MAP), r = direct(module, { rows: { "field-map": row(text, 4000), relations: row("{not json", 1000), universe: row("{not json", 2000) } }), first = await r.call();
    say(first.how === "row" && first.reads === 1 && first.updated === "4000" && first.text === text, "THE NIGHT'S MAP is answered as it is stored, from one row, with nothing computed: " + [first.how, first.reads, first.updated]);
    r.clock.at += 301e3;
    const again = await r.call();
    say(again.how === "kept" && again.reads === 1 && again.text === text, "and again after five minutes from its stamp: " + again.how);
    r.clock.at += 301e3;
    const next = JSON.stringify({ ...MAP, sessionDate: "2026-12-22" });
    r.store.rows["field-map"] = row(next, 5000);
    const newer = await r.call();
    say(newer.how === "row" && newer.text === next, "until a new night's is written: " + newer.how);
    say([...r.cache.entries.keys()].length === 1 && [...r.cache.entries.keys()][0].includes(FIELD_SIGN), "the copy is kept under the leaf's version and constants, so a deploy never answers with the old map: " + [...r.cache.entries.keys()]);
  }
  for (const [name, bad] of [["another version", JSON.stringify({ ...MAP, v: 1 })], ["a row that does not parse", "{not json"], ["a pending one", JSON.stringify({ ...MAP, status: "pending" })]]) {
    const r = direct(module, { rows: { "field-map": row(bad, 4000), relations: row(WORLD.relations, 1000), universe: row(WORLD.universe, 2000) } }), got = await r.call();
    say(got.how === "miss" && got.text === WANT, "a stored map that is " + name + " is drawn afresh from the rows: " + got.how);
  }
  {
    const r = direct(module);
    r.store.down = true;
    const down = await r.call();
    say(down.status === 503 && down.code === "store_unreadable", "with no copy and no store it is a 503, not an empty plane");
  }
  {
    const r = direct(module, { rows: {} }), none = await r.call(), body = JSON.parse(none.text || "{}");
    say(none.how === "none" && body.status === "pending" && body.n === 0 && typeof body.reason === "string" && r.cache.puts === 0, "with nothing stored it is pending with a reason, and not kept");
    r.store.rows = { relations: row("{not json", 5), universe: row("[]", 6) };
    const bad = await r.call();
    say(bad.status === 200 && JSON.parse(bad.text).status === "pending" && r.cache.puts === 0, "rows that do not parse are pending too");
    r.store.rows = { relations: row("{not json", 7), universe: row(WORLD.universe, 8) };
    const half = await r.call(), plane = JSON.parse(half.text);
    say(half.how === "miss" && plane.status === "ok" && plane.truth.pairs === 0, "one good row still gives the names by sector");
  }
  for (const [mode, member, owner] of [["on", 200, 200], [" On ", 200, 200], ["owner", 404, 200], ["", 404, 200], [undefined, 404, 200], ["yes", 404, 200], ["off", 404, 404]]) {
    const r = direct(module), a = await r.call({ FLOWS_FIELD: mode }, MEMBER);
    say(a.status === member && (member === 200 || (a.code === "field_off" && a.reads === 0)), "FLOWS_FIELD " + JSON.stringify(mode) + ": a member gets " + member + " and a closed switch reads nothing: " + a.status + " " + a.reads);
    const b = await r.call({ FLOWS_FIELD: mode }, OWNER);
    say(b.status === owner, "FLOWS_FIELD " + JSON.stringify(mode) + ": an owner gets " + owner);
  }
  {
    const r = direct(module);
    await r.call({ FLOWS_FIELD: "on" }, OWNER);
    const mine = await r.call({ FLOWS_FIELD: "on" }, MEMBER);
    say(mine.how === "hit" && r.cache.entries.size === 1, "ONE COPY for every member");
  }
  return { faults, count };
}

try {
  const right = await battery(ROUTE);
  eq(right.faults, [], "THE ROUTE passes every check of the battery");
  checks += right.count - 1;

  {
    const r = through(), first = await r.call(), body = JSON.parse(first.text);
    eq([first.res.status, first.how, body.status, first.rows <= ROUTE.FIELD_ROW_CEILING, ROUTE.FIELD_ROW_CEILING], [200, "miss", "ok", true, 3], "THROUGH THE WORKER a cold read with no map stored costs at most three rows");
    ok(readField(body) !== null && first.text === WANT, "and carries the leaf's plane");
    ok(/no-store/.test(first.res.headers.get("Cache-Control")) && /json/.test(first.res.headers.get("Content-Type")), "the answer itself is not stored by a browser");
    const second = await r.call({ who: "member" });
    eq([second.how, second.rows, second.trips, second.text === WANT], ["hit", 0, 0, true], "a member's read after it costs nothing");
    eq([(await r.call({ method: "POST" })).res.status, (await r.call({ method: "POST", anon: true })).res.status, (await r.call({ anon: true })).res.status], [405, 405, 401], "a POST is a 405 before the 401, and a reader who is not signed in gets a 401");
    const night = through();
    night.f.put("field-map", MAP, 3000);
    const stored = await night.call();
    eq([stored.how, stored.rows, stored.trips, stored.text === JSON.stringify(MAP)], ["row", 1, 1, true], "and with the night's map stored it costs one row in one trip");
    const off = through({ env: { FLOWS_FIELD: "off" } }), shut = await off.call(), own = through({ env: { FLOWS_FIELD: "owner" } }), hers = await own.call({ who: "member" });
    eq([shut.res.status, JSON.parse(shut.text).error.code, off.f.trips.length], [404, "field_off", 0], "a closed switch is a 404 before the store");
    eq([hers.res.status, hers.text], [404, shut.text], "and says the same to a member while it is owner only");
    eq((await own.call()).res.status, 200, "which an owner may read");
    const down = through();
    down.f.fail(/flows_payload/);
    eq((await down.call()).res.status, 503, "an unreadable store is a 503");
    eq(asked, [], "NO OUTSIDE READ: the route asks nothing of the feed or of a model");
  }

  eq(ROUTE.flowsFieldRows({ store: {} }).map((x) => [x.id, x.path, x.methods, x.auth]), [["flows.field", "/api/flows/field", ["GET"], "flows"]], "one GET row behind the Flows session");
  eq(ERRORS.field_off[0], 404, "field_off is a declared 404");
  {
    const at = (day) => Date.parse(day + "T18:00:00Z"), page = (day) => /data-half="([^"]*)"/.exec(fieldBody(() => "", at(day)));
    eq([halfDays(at("2026-12-21")), halfDays(at("2026-11-25")), halfDays(at("2026-08-03")), halfDays(at("2027-01-04"))], [["2026-12-24"], ["2026-11-27"], [], []], "HALF DAYS: the page knows the ones around it, from the exchange's own calendar");
    eq([page("2026-12-21") && page("2026-12-21")[1], page("2026-08-03")], ["2026-12-24", null], "and carries them in its first paint only when there is one");
  }
  {
    const text = fs.readFileSync(path.join(ROOT, "worker.js"), "utf8"), toml = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
    ok(text.includes("flowsFieldRows({ store: FLOWS_STORE, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) })") && /^FLOWS_FIELD = "on"$/m.test(toml), "the Worker wires the row to its own store and the switch ships on");
  }

  const FILE = "server/routes/flows-field.js";
  const wrong = [
    ["the switch is read after the store", [['    if (!fieldOpen(env, isOwner(env, session && session.username))) throw HttpError.of("field_off");\n', ""], ["    if (first === null) return down();", '    if (!fieldOpen(env, isOwner(env, session && session.username))) throw HttpError.of("field_off");\n    if (first === null) return down();']], /reads nothing/],
    ["a misspelt switch opens to members", [['raw === "on" || raw === "off" ? raw : "owner"', 'raw === "owner" || raw === "off" ? raw : "on"']], /a member gets 404/],
    ["the owner is refused", [["owner === true", "owner === false"]], /an owner gets 200|a member gets 404/],
    ["a kept copy is good for ever", [["now() - Number(copy.headers.get(\"X-Field-At\")) < FIELD_CHECK_S * 1000", "true"]], /past five minutes|new plane/],
    ["the stamp is not compared", [["if (memo.stamp !== stamp) {", "if (memo.stamp === null) {"]], /new plane/],
    ["only one row's stamp counts", [["[relations, universe].map((r) =>", "[relations, relations].map((r) =>"]], /new plane/],
    ["the map drawn again on every read", [["drawn = map !== null && map.v === FIELD_VERSION && map.status === \"ok\";", "drawn = false;"]], /NIGHT'S MAP/],
    ["an old version's map served", [["map.v === FIELD_VERSION && ", ""]], /another version/],
    ["a key without the version", [["internalKey(\"field\", \"plane/\" + FIELD_SIGN)", "internalKey(\"field\", \"plane\")"]], /version and constants/],
    ["the store's failure is an empty plane", [['throw HttpError.of("store_unreadable");', "return answer(JSON.stringify(PENDING), \"0.0\", \"none\");"]], /503/],
    ["the last plane is dropped when the store is down", [["if (copy && stampOf) return answer(copy.body, stampOf, \"last\");", ""]], /last plane/],
    ["a pending plane is kept for a day", [["if (built !== null && built.status !== \"ok\") return answer(JSON.stringify(built), stamp, \"none\");", ""]], /pending too/],
    ["one copy a member", [["const key = () => internalKey(\"field\", \"plane/\" + FIELD_SIGN);", "let who = 0;\n  const key = () => internalKey(\"field\", \"plane/\" + FIELD_SIGN + who++);"]], /kept copy|ONE COPY/],
    ["the copy is built again on every check", [["const kept = !drawn && copy && stampOf === stamp ? await copy.text().catch(() => null) : null;", "const kept = null;"]], /past five minutes/],
  ];
  for (const [name, change, expect] of wrong) {
    const { faults } = await battery(await loadMutated(FILE, change));
    ok(faults.length > 0 && faults.some((f) => expect.test(f)), "PLANTED: " + name + " is caught: " + (faults[0] || "nothing"));
  }
  console.log("  " + wrong.length + " planted wrong builds of the route, each caught");
} finally {
  globalThis.fetch = realFetch;
  globalThis.caches = undefined;
}

console.log("\u2713 server-field: " + checks + " assertions passed");
