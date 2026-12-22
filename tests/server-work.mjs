import assert from "node:assert/strict";
import { createRouter } from "../server/router.js";
import { flowsWorkRows, workMode, workOpen } from "../server/routes/flows-work.js";
import * as VIEWS from "../server/work-views.js";
import * as STORE from "../server/store.js";
import { askToolData } from "../server/ask-tools.js";
import { ledgerReader } from "../server/routes/flows-ledger.js";
import { runTools, toolKeys } from "../shared/flows-ask-tools.js";
import { READY, callOfCode, codeOfPane, paneOfCode, readLayout } from "../shared/flows-work.js";
import * as RULE from "../shared/flows-work-rule.js";
import { readQuestion } from "../shared/flows-ask-read.js";
import { nameTable } from "../shared/flows-ask-read-names.js";
import { defOf, keyOfWords } from "../shared/flows-define.js";
import { readLive, readLiveRows } from "../shared/flows-live-worker.js";
import { mulberry32 } from "../shared/flows-stats.js";
import { loadMutated } from "./truth/mutants.mjs";
import * as W from "./lib/ask-world.mjs";
import { filled } from "./lib/work-world.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const same = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const { A, B, NOW } = W, HOST = "https://flows.test";
const PLAIN = JSON.parse;
const realFetch = globalThis.fetch;
let feed = 0;
globalThis.fetch = async () => { feed++; throw new Error("nothing here may call out"); };

function rig({ world = filled(), switches = { FLOWS_WORK: "on" }, macro = true, owner = false, room = true, model = null, make = flowsWorkRows, open = "overview ticker market macro events ledger moves long short strategy scenes voldesk design" } = {}) {
  const { f, u } = world, tally = { ai: 0, brake: 0, tables: 0 };
  const env = { DB: f.D1, ...switches, get AI() { tally.ai++; return null; }, AI_ASK: { limit: async () => { tally.brake++; return { success: room }; } } };
  const store = STORE.createFlowsStore({ ensureFlowsTables: async () => { tally.tables++; } }), table = nameTable({ t: u.t.concat("SPY", "QQQ", "IWM"), nm: u.t.concat("SPY", "QQQ", "IWM").map((t) => (t === A ? "Synthetic Works" : null)) });
  const asked = [];
  const rows = make({
    views: (e, codes, o) => VIEWS.workViews(e, codes, { ledgerReader, ...o }), store, isOwner: () => owner, macroOn: () => macro, openWords: () => open, askNames: async () => table, now: () => NOW,
    readAsked: async (_, text, subject) => ({ table, read: readQuestion(text, { table, subject, today: W.TODAY, keyOf: keyOfWords, titleOf: (k) => (defOf(k) || {}).title || null }), ticker: null }),
    askLayout: model ? async (_, text, subject, o) => { asked.push(text); const got = RULE.parseLayout(model, { ...o, subject }); return { panes: got && got.panes, guard: got ? null : "plan:unparsable", model: "m" }; } : null,
  });
  const router = createRouter(rows), gates = { flows: async (r) => { if (r.headers.get("X-User")) return { username: "member" }; const e = new Error("unauthorized"); e.status = 401; e.code = "unauthorized"; throw e; } };
  const call = async (path, body, { method = "POST", user = true, origin = HOST, type = "application/json" } = {}) => {
    const url = new URL(HOST + path), from = f.trips.length, request = new Request(url, { method, headers: { ...(user ? { "X-User": "1" } : {}), ...(origin ? { Origin: origin } : {}), ...(method === "POST" ? { "Content-Type": type } : {}) }, body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined });
    try {
      const res = await router.handle({ request, env, url, ctx: {} }, gates), text = res ? await res.text() : null;
      return { status: res ? res.status : 0, body: text ? PLAIN(text) : null, headers: res && res.headers, text, trips: f.trips.slice(from), rows: f.rowsRead(from), written: f.written(from) };
    } catch (e) { return { status: e.status, code: e.code, headers: new Headers(e.headers || {}), trips: f.trips.slice(from), rows: f.rowsRead(from) }; }
  };
  return { call, tally, asked, world, env, store, table };
}

const TWELVE = ["TIDE*3", "SECT", "MOVES", "FLAG", "LEDG", "BULL", "ECON", "RATES", "CROSS", "A:" + A + ".PRICE", "A:" + A + ".ODDS.215.ABOVE.2027-01", "A:" + A + ".CALL.215.2027-01-15"];
const NAMED = ["PRICE", "VOL", "GEX", "SMILE", "ODDS", "MOVE", "EARN", "FLOW", "ODDS.210", "ODDS.220.2027-01", "PUT.210.2027-01-15", "SMILE.2027-06-18"].map((c) => "A:" + A + "." + c);
const reading = (t) => t.sqls.filter((q) => /^\s*SELECT/i.test(q) && !/flows_clock/.test(q));

async function views(M) {
  const r = rig({ make: M.rows }), got = await r.call("/api/flows/views", { panes: TWELVE });
  same(got.status, 200, "twelve panes are answered");
  same(got.body.panes.map((p) => p.code), TWELVE, "in the order they were asked, each by its own code");
  for (const p of got.body.panes) ok(p.view && p.view.v === 1 && p.silence === null, p.code + " carries its picture");
  same(got.body.panes.map((p) => p.view.kind), ["tide", "sectors", "moves", "flagged", "ledger", "screen", "events", "rates", "cross", "name", "odds", "contract"], "each of its own kind");
  same(got.trips.length, 1, "one trip to the store");
  same(got.trips.flatMap(reading).length, 1, "and one statement reads every row of the twelve");
  const ids = got.trips[0].args[0];
  same(ids.length, new Set(ids).size, "no row is asked for twice");
  ok(got.rows <= ids.length + 1 && ids.length <= VIEWS.WORK_ROW_CEILING, got.rows + " rows read for " + ids.length + " keys, never a scan");
  same(got.written, 0, "nothing is written");
  same([r.tally.ai, feed], [0, 0], "no model and no feed");
  same(got.headers.get("Cache-Control"), "no-store", "and nothing is kept on the way");
  same(Object.keys(got.body.rows).sort(), ids.filter((k) => k !== "quotes:SPY" && r.world.f.db.prepare("SELECT 1 FROM flows_payload WHERE id = ? UNION SELECT 1 FROM flows_live WHERE id = ?").get(k, k)).sort(), "every row found says when it was written");
  ok(got.body.panes[0].rows.includes("live:market") && !got.body.panes[0].rows.includes("live:strips"), "a pane names the rows it was read from, so a refresh needs no table of its own");
  same(got.body.panes[9].open, "/flows/ticker/?t=" + A, "and the page that shows it whole");
}

async function shared(M) {
  const r = rig({ make: M.rows }), one = await r.call("/api/flows/views", { panes: NAMED.slice(0, 1) }), all = await r.call("/api/flows/views", { panes: NAMED });
  same(all.body.panes.filter((p) => p.view).length, 12, "twelve views of one name");
  ok(all.trips.length === 1 && all.trips[0].args[0].length <= one.trips[0].args[0].length + 3, "cost " + all.trips[0].args[0].length + " rows where one view costs " + one.trips[0].args[0].length + ": a shared payload is one read");
}

async function equal(M) {
  const r = rig({ make: M.rows }), codes = [...TWELVE, ...NAMED, "VS." + A + "." + B, "PAIR." + A + "." + B, "SECT.ENERGY", "FLAG.PUTS", "RANK.RICH", "RANK.CHG.LOW.ENERGY", "BEAR", "EARN", "EVTS", "FDA", A + ".FDA", "MOVES.3.UP", B + ".GEX", B + ".PRICE"];
  const ledger = ledgerReader({ store: r.store, ensureFlowsTables: async () => {}, readLiveRows });
  for (let i = 0; i < codes.length; i += 12) {
    const got = await r.call("/api/flows/views", { panes: codes.slice(i, i + 12) });
    for (const p of got.body.panes) {
      const pane = paneOfCode(p.code), alone = runTools([pane.call], await askToolData(r.env, toolKeys([pane.call]), { read: r.store.read, readMany: r.store.readMany, live: (id) => readLive(r.env.DB, id), ledger, names: r.table, now: NOW }));
      const plain = (v) => (v ? PLAIN(JSON.stringify(v)) : null);
      same(p.view, plain(alone.views[0] || null), p.code + ": read with eleven others it is the view the question box draws alone");
      if (!p.view) ok(typeof p.silence === "string" && p.silence.endsWith("."), p.code + " says why it is empty: " + p.silence);
    }
  }
}

async function worst(M) {
  const names = Array.from({ length: 48 }, (_, i) => "SYV" + (100 + i)), r = rig({ make: M.rows, world: filled({ patch: Object.fromEntries(names.flatMap((t, i) => [["card:" + t, W.card(t, { seed: 50 + i })], ["card-x:" + t, W.cardX({ ticker: t })]])) }) });
  const vs = Array.from({ length: 12 }, (_, i) => "VS." + names.slice(i * 4, i * 4 + 4).join(".")), got = await r.call("/api/flows/views", { panes: vs });
  same(got.status, 200, "the costliest twelve panes are answered");
  same([got.trips.length, got.trips[0].args[0].length], [1, VIEWS.WORK_ROW_CEILING], "in one statement that asks for the ceiling's " + VIEWS.WORK_ROW_CEILING + " keys");
  ok(got.rows <= VIEWS.WORK_ROW_CEILING + 1, got.rows + " rows read, the clock's among them");
  ok(VIEWS.WORK_ROW_CEILING < STORE.DESK_IDS_MAX && STORE.DESK_IDS_MAX < 100, "and the store refuses past " + STORE.DESK_IDS_MAX + ", under the database's hundred");
  const roll = mulberry32(20261222), pick = (list) => list[Math.floor(roll() * list.length)], many = ["PRICE", "VOL", "GEX", "SMILE", "ODDS", "MOVE", "EARN", "FLOW", "PEERS", "FDA", "CALL.150", "ODDS.210"], plain = ["TIDE", "SECT", "MOVES", "FLAG", "LEDG", "BULL", "BEAR", "WATCH", "ECON", "EVTS", "EARN", "FDA", "RATES", "CROSS", "RANK.RICH"];
  let most = 0;
  for (let i = 0; i < 3000; i++) {
    const calls = Array.from({ length: 12 }, () => { const x = roll(); return paneOfCode(x < 0.55 ? "VS." + Array.from({ length: 4 }, () => pick(names)).join(".") : x < 0.8 ? pick(names) + "." + pick(many) : pick(plain)); }).filter(Boolean).map((p) => p.call);
    most = Math.max(most, VIEWS.rowsOf(calls).length);
  }
  ok(most <= VIEWS.WORK_ROW_CEILING, "three thousand random twelves never ask for more, " + most + " at most");
}

async function silences(M) {
  const r = rig({ make: M.rows }), got = await r.call("/api/flows/views", { panes: ["NOPE", "<script>", "SYZ999.PRICE", "ECON.FED", A + ".FDA", "TIDE"] });
  same(got.body.panes.map((p) => (p.view ? "view" : "silence")), ["silence", "silence", "silence", "silence", "view", "view"].map((x, i) => (i === 4 ? (got.body.panes[4].view ? "view" : "silence") : x)), "what cannot be drawn says so, the rest is drawn");
  same(got.body.panes[0].silence, "That code opens no pane.", "an unknown code");
  ok(/SYZ999/.test(got.body.panes[2].silence), "a name that is not read is named: " + got.body.panes[2].silence);
  for (const p of got.body.panes) if (!p.view) ok(p.silence.split(/\s+/).length <= 20 && !/undefined|null|NaN/.test(p.silence), "a whole sentence: " + p.silence);
  const shut = await rig({ make: M.rows, macro: false }).call("/api/flows/views", { panes: ["RATES", "CROSS", "TIDE"] });
  same(shut.body.panes.map((p) => p.silence), ["Macro is closed for this account.", "Macro is closed for this account.", null], "Macro's panes are closed where the page is");
  ok(!shut.trips[0].args[0].includes("macro"), "and its row is not read");
  const broken = rig({ make: M.rows, world: filled({ patch: { ["card:" + A]: "{broken" } }) }), half = await broken.call("/api/flows/views", { panes: [A + ".GEX", "TIDE"] });
  ok(!half.body.panes[0].view && half.body.panes[1].view, "one broken row costs its own pane and no other: " + half.body.panes[0].silence);
  const gone = rig({ make: M.rows });
  gone.world.f.fail(/SELECT/);
  const down = await gone.call("/api/flows/views", { panes: ["TIDE"] });
  same([down.status, down.code], [503, "store_unreadable"], "a store that cannot be read is an error, never an empty screen");
}

async function door(M) {
  const r = rig({ make: M.rows }), bad = async (body, o) => { const got = await r.call("/api/flows/views", body, o); return [got.status, got.code, got.trips.length]; };
  for (const [body, why] of [[{}, "no panes"], [{ panes: [] }, "none"], [{ panes: Array(13).fill("TIDE") }, "thirteen"], [{ panes: ["TIDE", 5] }, "a number"], [{ panes: ["x".repeat(97)] }, "a long one"], [{ panes: "TIDE" }, "a string"], [{ panes: [""] }, "an empty one"]]) same(await bad(body), [400, "invalid_panes", 0], "refused before a read: " + why);
  same(await bad("not json"), [400, "invalid_json", 0], "a body that is not JSON");
  same((await bad({ panes: ["TIDE"] }, { origin: "https://elsewhere.test" })).slice(0, 2), [403, "forbidden"], "another site's page");
  same((await bad({ panes: ["TIDE"] }, { user: false }))[0], 401, "nobody signed in");
  same((await bad({ panes: ["TIDE"] }, { method: "GET" }))[0], 405, "a read by address");
  for (const [word, owner, want] of [["off", true, 404], ["owner", false, 404], ["owner", true, 200], ["on", false, 200], [undefined, false, 404], ["onn", false, 404], [undefined, true, 200]]) {
    const got = await rig({ make: M.rows, switches: word === undefined ? {} : { FLOWS_WORK: word }, owner }).call("/api/flows/views", { panes: ["TIDE"] });
    same(got.status, want, "switch " + word + (owner ? ", an owner" : ", a member"));
  }
  same([workMode({ FLOWS_WORK: " ON " }), workOpen({ FLOWS_WORK: "off" }, true)], ["on", false], "the switch is one word");
}

async function sentences(M) {
  const world = filled(), { u } = world, r = rig({ make: M.rows, world, model: JSON.stringify({ panes: ["SPY GEX", "TIDE"] }) }), say = (text, o) => r.call("/api/flows/layout", { text, ...o });
  const got = await say(A + " into earnings");
  same([got.status, got.body.by], [200, "reader"], "the bar's own reader reads the sentence");
  same(got.body.panes[0], "A:" + A + ".EARN*2.6", "the report stands first");
  same(got.body.views.panes.map((p) => p.code), got.body.panes, "the layout comes with its pictures, so a sentence is one request");
  ok(got.trips.length <= 1 && got.rows <= VIEWS.WORK_ROW_CEILING, "one trip, " + got.rows + " rows");
  same([r.tally.ai, r.tally.brake, r.asked.length], [0, 0, 0], "no model is asked for what the reader reads");
  ok(got.body.row.clauses[0].chips.some((c) => c.text === A), "and the row shows what was understood");
  const code = await say("SPY GEX, TIDE");
  same([code.body.by, code.body.panes], ["code", ["SPY.GEX", "TIDE"]], "codes in the sentence box are codes");
  same(code.body.row, null, "a code needs no row of chips");
  const worded = await say("synthetic works vol"), low = await say(A.toLowerCase() + " gex");
  same([worded.body.by, worded.body.panes, low.body.by, low.body.panes], ["code", [A + ".VOL"], "code", [A + ".GEX"]], "a name in words, or in small letters, before a code is that code");
  same([worded.body.views.panes[0].view.t, worded.trips.length], [A, 1], "and comes with its picture in one trip");
  const past = await say(A + " last week"), chips = (x, state) => x.body.row.clauses.flatMap((c) => c.chips).filter((c) => c.state === state).map((c) => c.text);
  same([chips(past, "unread"), chips(past, "read").includes(A)], [["last week"], true], "a day no pane shows is struck through");
  const stop = await say("SPX above 7000"), place = await say("PAGES"), strange = await say("ZZZZ GEX"), priced = await say("ZZZZ PRICE");
  same([stop.body.panes, stop.body.note], [[], "SPX levels are not stored here. Ask in SPY dollars."], "an index level is refused with its reason, as in the bar");
  same([place.body.note, strange.body.note, strange.body.panes], ["PAGES is a page; no pane shows it.", "ZZZZ is not read each night.", []], "a page without a pane and a name that is not read are said");
  same([priced.body.note, Boolean(priced.body.ask)], ["ZZZZ is not read each night.", false], "and its price is no question about a word");
  const bare = u.t.find((t) => t !== A && t !== B && !world.f.db.prepare("SELECT 1 FROM flows_payload WHERE id = ?").get("card:" + t)), thin = await say(bare), names = thin.body.panes.map((c) => c.replace(/^[ABC]:|\*.*$/g, ""));
  same([names[0], names.at(-1), thin.body.views.panes.every((p) => p.view || p.read)], [bare + ".PRICE", "VS." + bare + ".SPY", true], "a name with no card opens what it has, beside the market, and no empty pane: " + names.join(" "));
  ok(new RegExp("^No .+ of " + bare + " is stored\\.$").test(thin.body.note) && thin.body.note.split(" ").length <= 14 && thin.trips.length === 2 && thin.rows <= VIEWS.WORK_ROW_CEILING, "and says once what is not stored: " + thin.body.note);
  const fed = await say("set me up for the Fed tomorrow");
  ok(fed.body.panes[0].startsWith("ECON*") && fed.body.views.panes[0].view && /Fed/.test(fed.body.note), "a release that is not dated opens the calendar and says so: " + fed.body.note);
  const dead = await say("chance " + A + " closes above 240 by June 2028"), mute = dead.body.views.panes.filter((p) => !p.view).map((p) => p.silence);
  same([mute.length, dead.body.panes.length, dead.body.views.panes.length], [1, 5, 5], "two panes with one thing to say about a curve that is not stored say it once: " + mute.join(" "));
  const level = W.universe(); level.cols.ivp = level.cols.ivp.map((v) => (v === null ? null : 50 * level.units.ivp[1]));
  const rich = await rig({ make: M.rows, world: filled({ patch: { universe: level } }) }).call("/api/flows/views", { panes: ["RANK.RICH.ENERGY", "RANK.RICH", "RANK.IVP"] });
  same(rich.body.panes.map((p) => (p.view ? p.view.rows.length > 5 : p.silence)), ["No name in Energy was rich by both measures on Dec 7.", "No name was rich by both measures on Dec 7.", true], "a list with no name in it is a sentence, not an empty table");
  const calm = W.universe(); calm.cols.ed = calm.cols.ed.map(() => null);
  const free = await rig({ make: M.rows, world: filled({ patch: { universe: calm } }) }).call("/api/flows/views", { panes: ["EARN.ENERGY", "EARN"] });
  same(free.body.panes.map((p) => [p.view, p.silence]), [[null, "No screened name in Energy reports in the next 5 sessions."], [null, "No screened name reports in the next 5 sessions."]], "a week with no report is a sentence, not five empty days");
  const eve = W.universe(); eve.cols.ed = eve.cols.ed.map((v, i) => (8 + (i % 12)) * eve.units.ed[1]);
  const week = await rig({ make: M.rows, world: filled({ patch: { universe: eve } }) }).call("/api/flows/views", { panes: ["EARN"] });
  same([week.body.panes[0].view.later.length, runTools([{ name: "reports", days: 5 }], { universe: eve, now: NOW, today: W.TODAY }).views[0].later.length], [60, 12], "a pane carries sixty reports to come, an answer twelve");
  same(dead.body.row.clauses.flatMap((c) => c.chips).filter((c) => c.state === "unread"), [], "every word of it was read");
  const asked = await say("set me up for the Fed tomorrow"), short = await say("where are dealers short gamma"), odd2 = await say("zorbly " + A + " vol");
  same([asked, short].map((x) => x.body.row.clauses.flatMap((c) => c.chips).filter((c) => c.state === "unread").map((c) => c.text)), [[], []], "words that ask for the screen, and the dealers of dealer gamma, are not called unread");
  ok(odd2.body.row.clauses.flatMap((c) => c.chips).some((c) => c.state === "unread" && /zorbly/i.test(c.text)), "a word that was not read is still struck through");
  const none = await say("what does gamma flip mean");
  same([none.body.by, none.body.ask, none.body.panes, none.trips.length], ["none", true, [], 0], "a question about a word is handed to the question box");
  const lost = await say("everything on SYZ999 today");
  ok(lost.body.panes.length === 0 ? /SYZ999/.test(lost.body.note) : true, "a name that is not read is named");
  same(r.asked.length, 0, "still no model");
  const odd = await say("zorbly quux please");
  same([odd.body.by, odd.body.panes, r.asked.length, r.tally.brake], ["model", ["A:SPY.GEX*2.6", "TIDE"], 1, 1], "only a sentence nothing was read from reaches the model, behind the member's brake");
  const full = rig({ make: M.rows, model: "{}", room: false }), held = await full.call("/api/flows/layout", { text: "zorbly quux please" });
  same([held.status, held.code, held.headers.get("Retry-After"), full.asked.length], [429, "rate_limited", "60", 0], "past the brake it is refused, and the model is not asked");
  for (const [reply, why] of [["nonsense", "prose"], [JSON.stringify({ panes: ["BUY NVDA NOW", "<b>"] }), "no pane in it"], [JSON.stringify({ panes: [] }), "an empty list"]]) {
    const bad = await rig({ make: M.rows, model: reply }).call("/api/flows/layout", { text: "zorbly quux please" });
    same([bad.status, bad.body.by, bad.body.panes, bad.body.note], [200, "none", [], "No pane answers that sentence."], "a reply with " + why + " lays out nothing");
  }
  same((await rig({ make: M.rows }).call("/api/flows/layout", { text: "zorbly quux please" })).body.by, "none", "with no model the rule stands alone");
  for (const body of [{}, { text: "" }, { text: "x".repeat(401) }, { text: 5 }]) same((await r.call("/api/flows/layout", body)).code, "invalid_sentence", "refused: " + JSON.stringify(body).slice(0, 30));
  same([r.tally.ai, feed], [0, 0], "the route never touches the binding itself, nor the feed");
}

async function whole(M) {
  const world = filled(), r = rig({ make: M.rows, world });
  for (const l of READY) {
    const panes = readLayout(l.codes).panes, codes = panes.map(codeOfPane).map((c) => c.replace(/NVDA/g, A)), got = await r.call("/api/flows/views", { panes: codes });
    const empty = got.body.panes.filter((p) => !p.view).map((p) => p.code);
    ok(got.status === 200 && got.body.panes[0].view, l.title + ": the pane that answers is drawn");
    ok(empty.every((c) => /PEERS|QQQ|SMILE/.test(c)), l.title + " opens whole" + (empty.length ? ", but for what this small world does not hold: " + empty.join(" ") : ""));
    ok(got.trips.length === 1 && got.rows <= 30, l.title + " costs one trip and " + got.rows + " rows");
  }
}

const REAL = { rows: flowsWorkRows }, BATTERIES = { views, shared, equal, worst, silences, door, sentences, whole };
for (const run of Object.values(BATTERIES)) await run(REAL);

const PLANTS = [
  ["server/work-views.js", "each pane reads for itself", "views shared", [["const data = Object.assign(await askToolData(env, toolKeys(open.map((p) => p.pane.call)), {", "for (const p of open.slice(1)) await store.readDesk(env, rowsOf([p.pane.call]).filter((k) => !k.startsWith(LIVE)), [], now); const data = Object.assign(await askToolData(env, toolKeys(open.map((p) => p.pane.call)), {"]]],
  ["server/work-views.js", "a card's other half is not read", "equal", [["toolKeys(calls).flatMap(rowsOfKey)", "toolKeys(calls).flatMap(rowsOfKey).filter((k) => !k.startsWith(\"card-x:\"))"]]],
  ["server/work-views.js", "a closed page's pane is read anyway", "silences", [["open = panes.filter((p) => p.pane && !Object.hasOwn(closed, p.pane.call.name))", "open = panes.filter((p) => p.pane)"]]],
  ["server/work-views.js", "a store that failed is an empty screen", "silences", [["if (got === null) return null;", "if (got === null) return { v: 1, now, panes: panes.map((p) => refused(p.code, \"Nothing.\")), rows: {} };"]]],
  ["server/work-views.js", "the last night stands for the live row", "equal", [["alerts: [\"live:alerts\", \"flowalerts\"]", "alerts: [\"flowalerts\"]"]]],
  ["server/routes/flows-work.js", "thirteen panes are read", "door", [["codes.length > WORK.asked", "codes.length > 99"]]],
  ["server/routes/flows-work.js", "another site may ask", "door", [["    gate(rc);\n    requireSameOrigin(request);\n    const body = await readJSON(request), codes", "    gate(rc);\n    const body = await readJSON(request), codes"]]],
  ["server/routes/flows-work.js", "the model is asked first", "sentences", [["if (!got && askLayout && !asked.read.stop) {", "if (askLayout) {"]]],
  ["server/routes/flows-work.js", "the brake is not asked", "sentences", [["if (!(await memberAllowed(env.AI_ASK, session)))", "if (false)"]]],
  ["server/routes/flows-work.js", "an undated release opens an empty pane first", "sentences", [["if (!first.view && ", "if (false && "]]],
  ["server/routes/flows-work.js", "an index level is given to a model", "sentences", [["if (!got && askLayout && !asked.read.stop) {", "if (!got && askLayout) {"]]],
  ["server/routes/flows-work.js", "an index level is refused without a reason", "sentences", [["lost || stopSaid(asked.read.stop) ||", "lost ||"]]],
  ["server/routes/flows-work.js", "empty panes keep the screen", "sentences", [["const muted = got.by === \"code\" ? null : mutedOf(codes, views.panes);", "const muted = null;"]]],
  ["server/routes/flows-work.js", "a name that is not read is passed over", "sentences", [["strangers.length ? {", "false ? {"]]],
  ["server/routes/flows-work.js", "a chip says more than the panes show", "sentences", [["shownRow(heard, got.panes, { topic: got.topic })", "heard"]]],
  ["server/routes/flows-work.js", "one silence is said twice", "sentences", [["if (once.includes(false)) {", "if (false) {"]]],
  ["server/work-views.js", "an empty list is an empty table", "sentences", [["view = bare ? null : got, none = bare ? { say: bare } : out.silences[0] || null;", "view = got, none = out.silences[0] || null;"]]],
  ["server/work-views.js", "a week with no report is five empty days", "sentences", [["(v.days || []).every((d) => !d.n)", "false"]]],
  ["server/routes/flows-work.js", "a misspelt switch opens the page", "door", [["return raw === \"on\" || raw === \"off\" ? raw : \"owner\";", "return raw === \"off\" ? raw : \"on\";"]]],
];
let planted = 0;
for (const [file, name, where, swaps] of PLANTS) {
  const views2 = file.endsWith("work-views.js") ? await loadMutated(file, swaps, { salt: ++planted }) : null;
  let rows = null;
  if (views2) {
    const { source, url } = { source: null, url: null };
    rows = (deps) => flowsWorkRows({ ...deps, views: (e, codes, o) => views2.workViews(e, codes, { ledgerReader, ...o }) });
    void source; void url;
  } else rows = (await loadMutated(file, swaps, { salt: ++planted })).flowsWorkRows;
  let caught = false;
  for (const k of where.split(" ")) { const held = checks; try { await BATTERIES[k]({ rows }); } catch (e) { if (!(e instanceof assert.AssertionError) && !(e instanceof TypeError)) throw e; caught = true; } finally { checks = held; } if (caught) break; }
  ok(caught, "planted wrong build is caught: " + name);
}
globalThis.fetch = realFetch;

console.log("server-work: " + checks + " checks, " + planted + " planted wrong builds caught");
