import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as K from "../server/http.js";
import { createRouter } from "../server/router.js";
import { flowsOpsRows } from "../server/routes/flows-ops.js";
import { opsBody, opsStatements, readOps, liveView, limitsOf, switchesOf, coverageView, rotationView, vendorWindow, vendorView, capBytesOf, COVERAGE_KEYS, OPS_SWITCHES, OPS_LEDGER_DAYS } from "../server/ops.js";
import { UNIVERSE_BUDGET_BYTES } from "../shared/flows-cross.js";
import { LIVE_KEYS } from "../shared/flows-live.js";
import { emptyView, newsWindow } from "../shared/flows-judge-view.js";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { workerSource, expect, moduleSource } from "./lib/source-scan.mjs";
import { ALONE } from "./lib/alone-pages.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const deep0 = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const thrown = async (fn) => { try { await fn(); } catch (e) { return e; } return null; };
const view = (e) => (e ? { status: e.status, code: e.code } : null);

const NOW = Date.parse("2026-10-12T15:00:00Z");
const DAY = "2026-10-12";
const T = (iso) => Date.parse(iso);
const req = (method, path) => new Request("https://anilkaya.org" + path, { method });

function seed(f) {
  const ledger = f.db.prepare("INSERT INTO flows_ledger (day, ticks, t1_last_at, t1_ok, t1_fail, t1_ok_at, t1_gap_ms, t1_ok_gap_ms, t2_passes, t2_calls, t2_failed, focus_ok, stale_ticks, stale_over_s, stale_key, nightly_at, nightly_runs, updated_at) " +
    "VALUES (?, 3, ?, 40, 2, ?, 420000, 600000, 30, 900, 4, 36, 1, 120, 'live:breadth', ?, 1, ?)");
  for (let i = 0; i < 30; i++) {
    const d = new Date(T(DAY + "T12:00:00Z") - i * 86400000).toISOString().slice(0, 10);
    ledger.run(d, T(d + "T14:50:00Z"), T(d + "T14:50:00Z"), T(d + "T21:30:00Z"), T(d + "T14:55:00Z"));
  }
  f.db.prepare("INSERT INTO flows_clock (id, day, trading, tier1_at, tier1_ok_at, tier1_why, dispatch_why, summary_at, updated_at) VALUES (1, ?, 1, ?, ?, 'written', 'refused:403', ?, ?)")
    .run(DAY, NOW - 60000, NOW - 60000, NOW - 120000, NOW);
  const ids = Object.keys(LIVE_KEYS);
  ids.forEach((id, i) => {
    const readAt = NOW - (i + 1) * 20000;
    const vendorAt = i === 3 ? null : new Date(readAt - 4000).toISOString();
    f.live(id, { v: 1, key: id, fresh: { v: 1, readAt: new Date(readAt).toISOString(), vendorAt, source: "worker", cadenceS: LIVE_KEYS[id].cadenceS } },
      readAt, DAY, { cadenceS: LIVE_KEYS[id].cadenceS, source: LIVE_KEYS[id].writer === "actions" ? "actions" : "worker", writer: LIVE_KEYS[id].writer === "actions" ? "actions@live" : "worker@tier1" });
  });
  f.db.prepare("INSERT INTO flows_ai_usage (day, calls, tokens_in, tokens_out) VALUES (?, 41, 52000, 9000)").run(DAY);
  f.db.prepare("INSERT INTO flows_ai_usage_model (day, model, calls, tokens_in, tokens_out) VALUES (?, 'm-one', 41, 52000, 9000)").run(DAY);
  const outcome = f.db.prepare("INSERT INTO flows_ai_outcome (day, surface, model, outcome, reason, n, ms_sum, ms_max) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  for (const s of ["board", "neuron", "ask", "read"]) {
    outcome.run(DAY, s, "m-one", "clean", "", 10, 12000, 2400);
    outcome.run(DAY, s, "m-one", "refused", "modal", 2, 3000, 2500);
  }
  const ring = f.db.prepare("INSERT INTO flows_ai_reject (surface, slot, at, model, reason, culprit) VALUES (?, ?, ?, 'm-one', 'refused:modal', 'will')");
  for (const s of ["board", "neuron", "ask", "read"]) for (let slot = 0; slot < 50; slot++) ring.run(s, slot, NOW - slot * 1000);
}

const OWNER_ENV = { FLOWS_OPS: "on", FLOWS_RT_USERS: "owner.one", FLOWS_AI_DAILY_CAP_NEURONS: "30000", FLOWS_AI_DAILY_CAP_CALLS: "2500" };
const isOwner = (env, username) => username === "owner.one";

function build(f, over = {}) {
  const log = [];
  const deps = {
    ensureFlowsTables: async () => { log.push("ensure"); },
    isOwner, now: () => NOW, meter: () => null, ...over,
  };
  const table = createRouter(flowsOpsRows(deps));
  const rc = (path, env, username, method = "GET") => ({ request: req(method, path), env: { DB: f.D1, ...OWNER_ENV, ...env }, url: new URL("https://anilkaya.org" + path), ctx: {}, session: username ? { username } : null });
  return { table, rc, log };
}

{
  const f = fakeD1();
  seed(f);
  const { table, rc, log } = build(f);
  eq(table.rows.map((r) => [r.id, r.path, r.methods, r.auth]), [["flows.ops", "/api/flows/ops", ["GET"], "flows"]], "the ops family is one GET row behind the Flows session");

  const trips0 = f.trips.length;
  const body = await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"))).json();
  eq(f.trips.length - trips0, 1, "ONE TRIP: the default read is a single batch");
  eq(log, ["ensure"], "after the schema is ensured");
  const rows = f.rowsRead(trips0);
  ok(rows <= 26, `THE DEFAULT READ COSTS ${rows} ROWS, at most 26: seven ledger days, the clock, the eleven live keys, the model day, its models, its meter rows and its holds`);
  eq(f.written(trips0), 0, "and writes nothing");
  eq(body.v, 1, "version 1");
  eq(body.owner, true, "owner");
  eq(body.now, NOW, "now is the instant of the read");
  eq(body.ledger.days.length, OPS_LEDGER_DAYS, "the ledger holds the last seven days of thirty seeded");
  eq(body.ledger.days[0].day, DAY, "newest day first");
  eq(body.ledger.days[6].day, "2026-10-06", "and the seventh day back last");
  eq(body.clock.tier1.why, "written", "the clock carries Tier 1's last verdict");
  eq(body.clock.dispatchWhy, "refused:403", "and the GitHub dispatch refusal the Status page never showed");
  eq(body.clock.vendor, null, "no feed reading is on the clock row, so it is null and not zero");
  eq(body.vendor.reading, null, "the feed reading is null");
  eq(body.live.length, Object.keys(LIVE_KEYS).length, "one entry for each live key");
  const market = body.live.find((l) => l.key === "live:market");
  ok(market.present && market.writer === "worker@tier1" && market.ageS === 20 && market.behindS === 4, "a live key carries its writer, its age and how far behind the feed's stamp it was read: " + JSON.stringify(market));
  const unstamped = body.live[3];
  eq(unstamped.vendorAt, null, "a key with no feed stamp has a null vendorAt");
  eq(unstamped.behindS, null, "and no distance behind it, not zero");
  ok(["live", "fresh", "stale", "closed"].includes(market.state) && market.liveS > 0 && market.staleS > market.liveS, "state and the live and stale lines come from the freshness table");
  eq(body.ai.spend.calls, 41, "the model day's calls");
  eq(body.ai.spend.tokensIn, 52000, "and tokens");
  eq(body.ai.cap, { neurons: 30000, calls: 2500, readShare: 0.75, readsStopAt: 22500, allowanceNeurons: 10000 }, "THE ENFORCED CAP, not the free allowance: 30,000 neurons, 2,500 calls, readings stop at 22,500");
  eq(body.ai.block, null, "the outcome block is not mounted without part=ai");
  ok(Object.keys(body.lines).length >= 10, "plan lines: " + Object.keys(body.lines).length);
  for (const id of ["uw.day", "uw.min", "d1.read", "d1.write", "do.req", "do.gbs", "ai.neurons", "ai.usd", "ai.calls", "cf.req"]) ok(body.lines[id], "line " + id);
  eq(body.plan.workers, "paid", "the Workers plan defaults to paid");
  ok(body.plan.renewal && typeof body.plan.renewal.through === "string", "the plan carries its renewal state");
  ok(Array.isArray(body.limits) && body.limits.some((l) => l.name === "UW_ONDEMAND" && l.limit === 120), "the enforced limits are listed");
  eq(Object.keys(body.switches), [...OPS_SWITCHES], "the switches are the allowlist, in order");
  eq(body.switches.FLOWS_OPS, "on", "a set switch carries its value");
  eq(body.switches.FLOWS_HOME_NET, null, "an unset switch is null");
  ok(!("why" in body), "a good read carries no why");

  const ai = await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops?part=ai", {}, "owner.one"))).json();
  const aiTrip = f.trips[f.trips.length - 1];
  eq(aiTrip.sqls.length, 9, "part=ai appends the two outcome statements to the same batch of seven");
  eq(f.trips.length - trips0, 2, "still one trip a read");
  const rowsAi = f.rowsRead(f.trips.length - 1);
  ok(rowsAi <= 280, `part=ai costs ${rowsAi} rows, at most 280 with the ring full`);
  eq(Object.keys(ai.ai.block.surfaces), ["ask", "board", "neuron", "read"], "four surfaces");
  eq(ai.ai.block.surfaces.ask.calls, 12, "counted per surface");
  eq(ai.ai.block.surfaces.ask.msAvg, 1250, "mean model time per reached call");
  eq(ai.ai.block.recent.length, 50, "the fifty latest refusals");
  eq(ai.ai.block.recent[0].culprit, "will", "with the culprit token as text");

  const other = await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops?part=everything", {}, "owner.one"))).json();
  eq(other.ai.block, null, "any part but ai mounts nothing");
}

{
  const f = fakeD1();
  seed(f);
  const { table, rc } = build(f);
  const ops = table.find("/api/flows/ops");
  for (const off of [undefined, "", "off", "yes", "1"]) {
    const e = await thrown(() => ops.handler(rc("/api/flows/ops", { FLOWS_OPS: off }, "owner.one")));
    eq(view(e), { status: 404, code: "ops_off" }, "FLOWS_OPS " + JSON.stringify(off) + " fails closed with ops_off");
  }
  eq((await ops.handler(rc("/api/flows/ops", { FLOWS_OPS: " ON " }, "owner.one"))).status, 200, "the switch tolerates case and spaces");
  const member = await thrown(() => ops.handler(rc("/api/flows/ops", {}, "member.alpha")));
  eq(view(member), { status: 403, code: "forbidden" }, "a member who is not an owner is 403");
  const memberOff = await thrown(() => ops.handler(rc("/api/flows/ops", { FLOWS_OPS: "off" }, "member.alpha")));
  eq(view(memberOff).code, "ops_off", "the switch is read before the owner check");
  const gates = { flows: async (r) => (r.headers.get("x-member") ? { username: r.headers.get("x-member") } : null) };
  const env = { DB: f.D1, ...OWNER_ENV };
  const at = (method, headers = {}) => table.handle({ request: new Request("https://anilkaya.org/api/flows/ops", { method, headers }), env, url: new URL("https://anilkaya.org/api/flows/ops"), ctx: {} }, gates);
  eq(view(await thrown(() => at("GET"))).code, "unauthorized", "an anonymous caller is 401");
  const post = await thrown(() => at("POST"));
  eq(view(post).code, "method_not_allowed", "a POST is the 405 before the session");
  eq(post.headers.Allow, "GET", "with Allow: GET");
  eq((await at("GET", { "x-member": "owner.one" })).status, 200, "an owner is 200 through the table");
  eq(view(await thrown(() => at("GET", { "x-member": "member.alpha" }))).code, "forbidden", "a member through the table is 403");
}

{
  const f = fakeD1();
  seed(f);
  f.fail(/FROM flows_live/);
  const { table, rc } = build(f);
  const res = await table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"));
  const body = await res.json();
  eq(res.status, 200, "A REFUSED BATCH is still a 200");
  eq([body.why, body.ledger, body.clock, body.live, body.vendor, body.ai.spend, body.ai.block], ["store", null, null, null, null, null, null], "every stored part is null with why store");
  eq(body.ai.cap.neurons, 30000, "the cap, a constant, is still told");
  ok(body.lines && body.limits && body.switches && body.plan, "and so are the plan lines, the limits, the switches and the plan");
  const none = await readOps({}, { ensureFlowsTables: async () => {}, now: () => NOW }, {});
  eq(none.why, "store", "no database is the same answer");
}

{
  const f = fakeD1();
  seed(f);
  f.db.prepare("UPDATE flows_clock SET uw_daily = 21000, uw_daily_at = ? WHERE id = 1").run(NOW - 120000);
  f.db.prepare("UPDATE flows_ledger SET t1_calls = 366, focus_calls = 125, uw_daily_max = 21400, uw_daily_at = ? WHERE day = ?").run(NOW - 60000, DAY);
  const { table, rc } = build(f);
  const body = await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"))).json();
  deep0(body.clock.vendor, { daily: 21000, at: NOW - 120000 }, "the clock row's reading is on the clock");
  const W12 = { day: "2026-10-12", start: T("2026-10-12T00:00:00Z"), end: T("2026-10-13T00:00:00Z") };
  deep0(body.vendor.reading, { daily: 21400, at: NOW - 60000, window: W12, current: true }, "THE VENDOR READING is the newest of the clock row's and the day's ledger maximum, with the feed window it was read in");
  eq(body.vendor.own.tier1, 366, "the engines' own counts come from the ledger: Tier 1");
  eq([body.vendor.own.focus, body.vendor.own.tier2, body.vendor.own.tier2Failed], [125, 900, 4], "focus and Tier 2");
  eq(body.vendor.own.current, true, "and the ledger's Eastern day is the feed window's, so the two can be set against each other");
  eq(body.vendor.dayBoundary, "stated", "THE VENDOR'S DAY BOUNDARY IS THE STATED ONE, no longer assumed");
  deep0(body.vendor.window, { ...W12, basis: "stated", resetMinuteEt: 1200, source: "uw.dashboard", via: "observed", readOn: "2026-10-19" },
    "the current window runs from 20:00 ET to 20:00 ET (00:00 to 00:00 UTC in daylight time) and cites the dashboard");
  const held = await (await build(f, { meter: () => ({ daily: 21500, at: NOW - 1000 }) }).table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"))).json();
  eq(held.vendor.reading.daily, 21500, "a reading this isolate made later than the stored ones wins");
  f.db.prepare("UPDATE flows_ledger SET t1_calls = 0, focus_calls = 0, uw_daily_max = NULL, uw_daily_at = NULL").run();
  f.db.prepare("UPDATE flows_clock SET uw_daily = NULL, uw_daily_at = NULL").run();
  const none = await (await build(f).table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"))).json();
  eq([none.vendor.reading, none.clock.vendor], [null, null], "with no reading anywhere the reading is null and not a zero count");
}

{
  const W = (iso, m = 1200) => vendorWindow(T(iso), m);
  const iso = (w) => [w.day, new Date(w.start).toISOString(), new Date(w.end).toISOString()];
  deep0(iso(W("2026-10-19T23:59:59Z")), ["2026-10-19", "2026-10-19T00:00:00.000Z", "2026-10-20T00:00:00.000Z"], "A READING BEFORE 20:00 ET BELONGS TO THE WINDOW THAT ENDS AT 20:00 ET THAT DAY");
  deep0(iso(W("2026-10-20T00:00:00Z")), ["2026-10-20", "2026-10-20T00:00:00.000Z", "2026-10-21T00:00:00.000Z"], "and one at 20:00 ET or after to the next");
  deep0(iso(W("2026-11-02T00:30:00Z")), ["2026-11-01", "2026-11-01T00:00:00.000Z", "2026-11-02T01:00:00.000Z"], "the window across the end of daylight time is 25 hours, so 19:30 EST is still the old window");
  deep0(iso(W("2026-11-02T01:00:00Z")), ["2026-11-02", "2026-11-02T01:00:00.000Z", "2026-11-03T01:00:00.000Z"], "and from then 20:00 ET is 01:00 UTC, 04:00 TRT");
  deep0(iso(W("2026-03-08T12:00:00Z")), ["2026-03-08", "2026-03-08T01:00:00.000Z", "2026-03-09T00:00:00.000Z"], "the window across the start of daylight time is 23 hours");
  deep0(iso(W("2026-10-19T15:00:00Z", null)), ["2026-10-19", "2026-10-19T00:00:00.000Z", "2026-10-20T00:00:00.000Z"], "with no stated reset the window is the UTC day, the old assumption");
  eq(vendorWindow(NaN, 1200), null, "no instant, no window");
  const at = (iso2) => ({ daily: 500, at: T(iso2) });
  const before = vendorView(null, null, at("2026-10-19T23:58:00Z"), { FLOWS_UW_PLAN: "advanced" }, T("2026-10-19T23:59:00Z"));
  eq([before.reading.current, before.dayBoundary], [true, "stated"], "a reading at 19:58 ET compared at 19:59 ET is the current window's");
  const after = vendorView(null, null, at("2026-10-19T23:58:00Z"), { FLOWS_UW_PLAN: "advanced" }, T("2026-10-20T00:01:00Z"));
  eq(after.reading.current, false, "THE SAME READING AFTER 20:00 ET IS THE LAST WINDOW'S, so it is never set against the new window's line");
  eq(after.reading.daily, 500, "though it is still reported, with its own window");
  eq(after.window.day, "2026-10-20", "and the current window is the next one");
  const utc = vendorView(null, null, at("2026-10-19T23:58:00Z"), { FLOWS_UW_PLAN: "startup" }, T("2026-10-20T00:01:00Z"));
  eq([utc.dayBoundary, utc.window.basis, utc.window.resetMinuteEt, utc.reading.current], ["assumed", "assumed", null, false], "a plan whose window is unread falls back to the UTC day and says it is assumed");
  const ledgerDay = { days: [{ day: "2026-10-19", tier1: { calls: 300 }, focus: { calls: 100 }, tier2: { calls: 800, failedCalls: 2 }, vendor: { dailyMax: 9000, at: "2026-10-19T21:55:00.000Z" } }] };
  eq(vendorView(ledgerDay, null, null, {}, T("2026-10-19T23:30:00Z")).own.current, true, "the engines' Eastern day is the current window's before 20:00 ET");
  const late = vendorView(ledgerDay, null, at("2026-10-20T00:40:00Z"), {}, T("2026-10-20T00:45:00Z"));
  eq([late.own.current, late.reading.current], [false, true], "AFTER 20:00 ET THE ENGINES' DAY IS THE LAST WINDOW'S while a reading taken after the reset is the new one's, so no remainder is worked across the two");
  const est = vendorView(null, null, at("2026-11-03T00:30:00Z"), {}, T("2026-11-03T00:50:00Z"));
  eq(est.reading.current, true, "in standard time 19:30 and 19:50 EST share a window that the UTC day would have split");
}

{
  const f = fakeD1();
  seed(f);
  f.db.prepare("UPDATE flows_live SET payload = 'not json' WHERE id = 'live:vol'").run();
  const { table, rc } = build(f);
  const body = await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"))).json();
  const vol = body.live.find((l) => l.key === "live:vol");
  ok(vol.present && vol.vendorAt === null, "A PAYLOAD THAT IS NOT JSON costs its key a feed stamp, not the whole read");
  f.db.prepare("DELETE FROM flows_live WHERE id = 'live:news'").run();
  const gone = (await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"))).json()).live.find((l) => l.key === "live:news");
  eq(gone, { key: "live:news", present: false }, "a key with no row is absent and says nothing else");
}

{
  const f = fakeD1();
  seed(f);
  const { table, rc } = build(f);
  const run = async (env) => (await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops", env, "owner.one"))).json());
  const base = await run({});
  const startup = await run({ FLOWS_UW_PLAN: "startup", FLOWS_PLAN_WORKERS: "free" });
  eq([base.plan.uw, base.plan.workers], ["unknown", "paid"], "the plan defaults");
  eq([startup.plan.uw, startup.plan.workers], ["startup", "free"], "THE LINES FOLLOW THE PLAN VARIABLES through lines(env)");
  ok(base.lines["uw.day"].cap !== startup.lines["uw.day"].cap || base.lines["d1.write"].cap !== startup.lines["d1.write"].cap, "and the caps move with them");
  const advanced = await run({ FLOWS_UW_PLAN: "advanced" });
  eq([advanced.plan.uw, advanced.lines["uw.day"].cap, advanced.lines["uw.day"].capFrom], ["advanced", 100000000, "plan"], "THE RECORDED ADVANCED PLAN serves its 100M day line");
  eq([advanced.lines["uw.min"].cap, advanced.lines["uw.min"].capFrom, advanced.lines["uw.min"].planCap], [500, "advisory", null], "and its unread minute line as the 500 working line, never as no line");
  eq(advanced.vendor.dayBoundary, "stated", "with the feed's stated day boundary");
  const capped = await run({ FLOWS_AI_DAILY_CAP_NEURONS: "12000", FLOWS_AI_DAILY_CAP_CALLS: "900" });
  eq([capped.ai.cap.neurons, capped.ai.cap.calls, capped.ai.cap.readsStopAt], [12000, 900, 9000], "the AI cap follows the Worker's variables");
  eq(limitsOf({ FLOWS_AI_DAILY_CAP_NEURONS: "12000" }).find((l) => l.name === "Model neurons").limit, 12000, "and so does the limits table");
}

{
  const secret = { UW_API_KEY: "k".repeat(32), SESSION_SECRET: "s".repeat(32), FLOWS_INGEST_TOKEN: "t".repeat(32), FLOWS_CREDENTIALS: "{}" };
  const out = switchesOf({ ...secret, FLOWS_RT_MODE: "on" });
  eq(Object.keys(out), [...OPS_SWITCHES], "only the allowlist is read");
  ok(!JSON.stringify(out).includes("kkkk") && !JSON.stringify(out).includes("ssss"), "and no secret value can reach it");
  ok(OPS_SWITCHES.every((n) => !/KEY|TOKEN|SECRET|CREDENTIAL/.test(n)), "NO SWITCH NAME IS SECRET-SHAPED");
  eq(switchesOf({ FLOWS_RT_MODE: "x".repeat(100) }).FLOWS_RT_MODE.length, 32, "a long value is cut");
}

{
  const pages = readFileSync(new URL("../server/routes/flows-pages.js", import.meta.url), "utf8");
  const gates = [...new Set([...[...pages.matchAll(/gateWord\(env, "([A-Z_]+)"\)|\bgate: "([A-Z_]+)"/g)].map((m) => m[1] || m[2]), ...ALONE.map((p) => p.gate)])];
  const unlisted = (list) => gates.filter((name) => !list.includes(name));
  ok(gates.length >= 6 && gates.includes("FLOWS_DRAW"), "the pages that open by a switch of their own are read from the route table (" + gates.join(", ") + ")");
  eq(unlisted(OPS_SWITCHES), [], "EVERY PAGE THAT OPENS BY A SWITCH OF ITS OWN shows that switch to the owner");
  eq(unlisted(OPS_SWITCHES.filter((name) => name !== "FLOWS_DRAW")), ["FLOWS_DRAW"], "PLANTED WRONG BUILD caught: a page whose switch the owner cannot see");
}

{
  const clock = { day: DAY, trading: 1, tier1At: NOW, tier1OkAt: NOW, tier1Why: "written" };
  const rows = [{ id: "live:market", read_at: NOW - 30000, session: DAY, cadence_s: 300, source: "worker", writer: "w", updated_at: NOW, vendor_at: new Date(NOW - 36000).toISOString() }];
  const v = liveView(rows, NOW, clock)[0];
  eq([v.ageS, v.behindS], [30, 6], "age and distance behind the feed are whole seconds");
  const stale = liveView([{ ...rows[0], read_at: NOW - 4000 * 1000 }], NOW, clock)[0];
  eq(stale.state, "stale", "an old read in the session is stale");
  const results = [{ results: [] }, { results: [] }, { results: [] }, { results: [] }, { results: [] }];
  const body = opsBody({ FLOWS_OPS: "on" }, NOW, results, {});
  eq([body.ledger.days, body.clock, body.ai.spend.calls], [[], null, 0], "an empty store is an empty ledger, no clock and a true 0 calls");
  eq(body.vendor.own, null, "with no ledger day there is no own count");
  const held = opsBody({}, NOW, results, { meter: { daily: 1234, at: NOW - 1000 } });
  eq(held.vendor.reading, { daily: 1234, at: NOW - 1000, window: { day: DAY, start: T("2026-10-12T00:00:00Z"), end: T("2026-10-13T00:00:00Z") }, current: true },
    "the Worker's own reading stands when the clock has none");
  const clockRow = { id: 1, day: DAY, trading: 1, uw_daily: 900, uw_daily_at: NOW - 5000 };
  const both = opsBody({}, NOW, [{ results: [] }, { results: [clockRow] }, { results: [] }, { results: [] }, { results: [] }], { meter: { daily: 950, at: NOW - 1000 } });
  eq(both.vendor.reading.daily, 950, "the newer of the clock's reading and the Worker's wins");
}

{
  const f = fakeD1();
  seed(f);
  const put = f.db.prepare("INSERT INTO flows_payload (id, payload, updated_at) VALUES (?, ?, ?)");
  put.run("universe", JSON.stringify({ sessionDate: DAY, pad: "x".repeat(51200) }), NOW - 3600000);
  put.run("meta", JSON.stringify({ sessionDate: DAY, generatedAt: "2026-10-12T01:00:00Z" }), NOW - 7200000);
  put.run("board:long", "not json", NOW - 1000);
  put.run("card:AAPL", JSON.stringify({ sessionDate: DAY }), NOW);
  put.run("deepen", JSON.stringify({ v: 1, sessionDate: DAY, at: { AAA: DAY }, summary: { carded: 612, universe: 856, tonight: 530, oldest: "2026-10-05", planned: 530, read: 528, calls: 24100, dailySeen: 31200, dayLine: 60000, minuteLine: 500, extra: "dropped" } }), NOW - 1000);
  const { table, rc } = build(f);
  const trips0 = f.trips.length;
  const body = await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops?part=coverage", {}, "owner.one"))).json();
  eq(f.trips.length - trips0, 1, "COVERAGE IS ONE TRIP, in the same batch as the rest");
  const rows = f.rowsRead(trips0);
  ok(rows <= 26 + COVERAGE_KEYS.length, `part=coverage costs ${rows} rows, the default 26 plus at most one per key (${COVERAGE_KEYS.length})`);
  ok(!("budgetBytes" in body.coverage), "no single budget is applied to every key");
  eq(body.coverage.keys.find((k) => k.key === "universe").capBytes, UNIVERSE_BUDGET_BYTES, "the universe is measured against its shedding budget");
  eq(body.coverage.keys.find((k) => k.key === "events").capBytes, 120 * 1024, "events against the size its fitter keeps under");
  eq(body.coverage.keys.find((k) => k.key === "brief").capBytes, 128 * 1024, "and a key with no budget of its own against the ingest door's cap");
  ok(body.coverage.keys.every((k) => k.capBytes === capBytesOf(k.key)), "every key, present or not, names the cap it is measured against");
  eq(body.coverage.keys.map((k) => k.key), [...COVERAGE_KEYS], "every expected key is listed, in the declared order");
  const uni = body.coverage.keys.find((k) => k.key === "universe");
  ok(uni.present && uni.bytes > 51200 && Math.abs(uni.share - uni.bytes / UNIVERSE_BUDGET_BYTES) < 1e-9, "a present key carries its bytes and its share of its own cap");
  eq([uni.session, uni.updatedAt], [DAY, NOW - 3600000], "with its session date and write time");
  const bad = body.coverage.keys.find((k) => k.key === "board:long");
  eq([bad.present, bad.session], [true, null], "a payload that is not JSON is present with no session and no throw");
  eq(body.coverage.keys.find((k) => k.key === "regime"), { key: "regime", present: false, capBytes: 128 * 1024 }, "a key never written is absent, not zero bytes");
  eq(body.coverage.rotation, { present: true, summary: true, session: DAY, carded: 612, universe: 856, tonight: 530, planned: 530, read: 528, oldest: "2026-10-05", calls: 24100, dailySeen: 31200, dayLine: 60000, minuteLine: 500, writtenAt: NOW - 1000 }, "the rotation view carries the ledger's summary and the time the nightly wrote it, so the key's count can be dated");
  ok(body.coverage.keys.some((k) => k.key === "deepen" && k.present), "and the ledger is one of the expected keys");
  eq(rotationView(undefined), { present: false, why: "the ledger has never been written" }, "no ledger row is a reason, not a zero");
  eq(rotationView({ session: DAY, summary: null }).summary, false, "a ledger from before the summary says so");
  eq(rotationView({ session: DAY, summary: "not json" }).summary, false, "a summary that is not JSON is the same");
  eq(rotationView({ session: DAY, summary: JSON.stringify({ carded: -3, universe: "856", oldest: "yesterday", calls: 1.5 }) }),
    { present: true, summary: true, session: DAY, carded: null, universe: null, tonight: null, planned: null, read: null, oldest: null, calls: null, dailySeen: null, dayLine: null, minuteLine: null, writtenAt: null }, "malformed figures are null, never coerced");
  ok(!body.coverage.keys.some((k) => k.key === "card:AAPL"), "a card key is never listed: no scan of the card rows");
  const none = await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops", {}, "owner.one"))).json();
  eq(none.coverage, null, "without the part there is no coverage");
  const sqls = opsStatements({ DB: { prepare: (sql) => ({ sql, bind() { return this; } }) } }, NOW, { part: "coverage" }).map((q) => q.sql);
  const cov = sqls[sqls.length - 1];
  ok(/FROM flows_payload WHERE id IN \(/.test(cov) && !/json_each|LIKE|LIMIT|ORDER/i.test(cov), "the coverage read is a primary-key lookup of a fixed list");
  eq(coverageView(null), null, "an unreadable result is null");
}

{
  const sqls = opsStatements({ DB: { prepare: (sql) => ({ sql, bind() { return this; } }) } }, NOW, { part: "ai" }).map((s) => s.sql);
  ok(!sqls.some((s) => /json_each/i.test(s)), "NO json_each ON A POLLED ROUTE");
  ok(sqls.every((s) => /^SELECT/.test(s)), "every statement is a read");
  ok(sqls.filter((s) => /flows_live/.test(s)).every((s) => /json_extract/.test(s) && /id IN/.test(s)), "the live read is a primary-key lookup with json_extract");
  ok(!sqls.some((s) => /FROM flows_payload/.test(s)), "and no payload table is read");
}

{
  const w = workerSource();
  expect(w, /flowsOpsRows\(\{/, { min: 1, max: 1, why: "the Worker mounts the ops family once" });
  expect(w, /meter: \(\) => state\.keyCounter/, { min: 1, max: 1, why: "the family is handed this isolate's own feed reading" });
  expect(w, /state\.keyCounter = newerMeter\(state\.keyCounter, seen\)/, { min: 1, max: 1, why: "and uwFetch, the one door every Worker feed call passes, is where it is taken, before the status is judged" });
  ok(/const seen = vendorMeter\(response\.headers, Date\.now\(\)\);[\s\S]{0,260}response\.status === 429/.test(w), "the counter header is read from a 429 as well as from a success");
  for (const f of ["server/ops.js", "server/routes/flows-ops.js"]) {
    const t = moduleSource(f);
    ok(!/FLOWS_UW_PLAN|FLOWS_PLAN_WORKERS|FLOWS_PLAN_PAID_THROUGH/.test(t), f + " reads no plan variable itself: only lines(env), planOf(env) and renewalState do");
    ok(!/^(let|var) /m.test(t) && !/^(const|export const) [A-Za-z_0-9]+ = new (Map|WeakMap|WeakSet|Set|Array)\(/m.test(t), f + " declares no top-level mutable state");
    ok(!/\/\/|\/\*/.test(t.replace(/https?:\/\/[^\s"'`]+/g, "")), f + " carries no comments");
    ok(!/\bAI\b\s*[.\[]|env\.AI\b/.test(t), f + " never touches the model binding");
  }
  ok(K.HttpError.of("ops_off").status === 404, "ops_off is registered");
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  for (const r of ["UW_ONDEMAND", "MEMBER_VENDOR", "AI_ASK", "LAB_WRITE"]) {
    const m = new RegExp('name = "' + r + '"\\s+namespace_id = "\\d+"\\s+simple = \\{ limit = (\\d+), period = (\\d+) \\}').exec(toml);
    const mine = limitsOf({}).find((l) => l.name === r);
    ok(m && mine && Number(m[1]) === mine.limit && Number(m[2]) === mine.periodS, r + " in the limits table equals wrangler.toml");
  }
  ok(/FLOWS_OPS = "on"/.test(toml), "wrangler.toml ships the switch on");
  ok(Object.keys(LIVE_KEYS).length === 13, "thirteen live keys, so the live read is at most thirteen rows");
}

{
  const f = fakeD1(), { table, rc } = build(f), w = newsWindow(NOW), ops = async (mode) => { const n = f.trips.length, body = (await (await table.find("/api/flows/ops").handler(rc("/api/flows/ops", { FLOWS_JUDGE: mode }, "owner.one"))).json()); return { ...body, sqls: f.trips[n].sqls.length, rows: f.rowsRead(n), trips: f.trips.length - n }; };
  const put = (more) => f.db.prepare("INSERT OR REPLACE INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) VALUES ('headlines', 2, 'x', '', ?, 1, 'judge', NULL, 'x')").run(JSON.stringify({ ...emptyView(w), rows: { "1.a": "s", "2.b": "s" }, ...more }));
  const none = await ops("owner");
  eq([none.judge.status, none.judge.heard, none.trips], ["pending", null, 1], "THE JUDGE OF HEADLINES has a line of its own; before it has read anything it is pending");
  put({ at: NOW - 60000, heard: NOW - 120000, left: 1 });
  const on = await ops("owner"), off = await ops("off");
  eq([on.judge, on.sqls - off.sqls, on.rows - off.rows, off.judge], [{ mode: "owner", status: "ok", session: DAY, at: NOW - 60000, heard: NOW - 120000, wait: null, left: 1, read: 2 }, 1, 1, { mode: "off" }], "with what it read, what waits and when it last answered, at one row in the same trip, and nothing when it is off");
  put({ at: NOW - 60000, heard: NOW - 7200000, wait: NOW - 3600000, left: 9 });
  eq((await ops("on")).judge.status, "stale", "a judge that has had no answer for an hour says so");
}

console.log(`server-ops: ${checks} checks`);
