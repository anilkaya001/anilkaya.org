import { fakeD1 } from "./lib/d1-fake.mjs";
import * as SECTION from "../scripts/flows-nightly/sections/market-dossier.mjs";
import * as SERVER from "../server/market-read.js";
import { flowsMarketReadRows } from "../server/routes/flows-market-read.js";
import { buildMarketDossier } from "../shared/flows-market-dossier.js";
import { heldThemes } from "../shared/flows-market-themes.js";
import { stocksOf } from "../shared/flows-day-story.js";
import { marketFallback, marketMenu } from "../shared/flows-market-reading.js";
import { vetMarket } from "../shared/flows-market-ask.js";
import { SESSION_DAYS, addSessions, nextSession, sessionIndex } from "../shared/flows-calendar.js";
import { WORLDS, WORLD_SESSION, SECTORS, marketWorld } from "./lib/market-worlds.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const S = WORLD_SESSION, T = nextSession(S), BUILT = S + "T22:40:00.000Z", NIGHT = Date.parse(S + "T23:00:00Z"), MID = Date.parse(T + "T17:00:00Z"), CLOSE = Date.parse(T + "T21:30:00Z");
const world = marketWorld(WORLDS["a broad rally"].spec), dossier = buildMarketDossier(world.input, { session: S, generatedAt: BUILT }), undated = buildMarketDossier(marketWorld({ ...WORLDS["a broad rally"].spec, drop: ["events"] }).input, { session: S, generatedAt: BUILT }), blank = buildMarketDossier(marketWorld({ index: 0.6, spy: 0.5, up: 0.55, iv: 0.1 }).input, { session: S, generatedAt: BUILT });
const at = (iso) => Date.parse(iso);

function liveRows(session, end, bars = end) {
  const fresh = { readAt: new Date(end).toISOString() };
  const rows = { SPY: [505, 0.012, 0.14, 0.15], QQQ: [606, 0.016, 0.2, 0.21], IWM: [201, 0.009, 0.22, 0.23] };
  for (let i = 0; i < 90; i++) rows["SYL" + (101 + i)] = [100, (i < 66 ? 1 : -1) * (0.003 + i / 8000), 0.3 + (i < 40 ? 0.01 : -0.006), 0.3];
  const from = Date.parse(session + "T14:30:00Z"), t = Array.from({ length: Math.floor((bars - from) / 300000) + 1 }, (_, i) => new Date(from + i * 300000).toISOString());
  return {
    "live:strips": { session, fresh, fields: ["px", "chg", "iv30", "iv30p"], rows }, "live:vol": { session, fresh, index: { SPY: { status: "ok", date: session, v1: 0.12, v7: 0.13, v30: 0.14, v90: 0.16, v365: 0.18, rv: 0.13 } } },
    "live:market": { session, fresh, tide: { status: "ok", date: session, t, net: t.map((_, i) => i * 1e7) }, sectors: { status: "ok", rows: [["XLB", 0.004], ["XLC", 0.012], ["XLY", 0.012], ["XLP", 0.001], ["XLE", 0.021], ["XLF", 0.013], ["XLK", 0.015]].map(([etf, chg]) => ({ etf, chg })) } },
    "live:breadth": { session, fresh, sectors: { rows: Object.fromEntries(SECTORS.map((s) => [s, { status: "ok", net: [0, 1e7] }])) } },
    "live:funds": { session, fresh, sweep: { v: 1, session, status: "ok", read: { truncated: false }, classes: Object.fromEntries(SECTORS.map((s) => ["stock:" + s, { cp: 3e8, pp: 2e8, bu: 2.5e8, be: 2.4e8 }])) } },
    "live:alerts": { session, sessionDate: session, readAt: fresh.readAt, rows: Array.from({ length: 60 }, (_, i) => ({ t: "SYL" + (101 + (i % 20)), prem: 1e6 + i, exp: session })) },
  };
}
function store(payload = dossier, live = null) {
  const f = fakeD1({ latencyMs: 0 });
  if (payload) f.put("market-dossier", payload);
  for (const [id, body] of Object.entries(live || {})) f.db.prepare("INSERT INTO flows_live (id, payload, read_at, session, cadence_s, source, writer, updated_at) VALUES (?, ?, ?, ?, 300, 'worker', 'test', ?)").run(id, JSON.stringify(body), "x", body.session, 1);
  return f;
}
const rowOf = (f, scope = "market") => f.db.prepare("SELECT fingerprint, summary, ideas, llm, model, guard, version FROM flows_neuron WHERE scope = ?").get(scope) || null;
const readingOf = (f) => { const r = rowOf(f); return r ? JSON.parse(r.ideas) : null; };

const modesHold = (M) => M.marketMode({ FLOWS_MARKET_READ: " Model " }) === "model" && M.marketMode({ FLOWS_MARKET_READ: "rule" }) === "rule" && M.marketMode({ FLOWS_MARKET_READ: "on" }) === "off" && M.marketMode({}) === "off";
async function battery(X) {
  let run = 0;
  const bad = [], want = (c, m) => { run++; if (!c) bad.push(m); };
  want(modesHold(X), "two words turn it on and nothing else does");
  const slot = (iso) => JSON.stringify(X.slotAt(at(iso)));
  want(slot("2026-12-21T17:00:00Z") === JSON.stringify({ session: "2026-12-21", slot: "mid" }) && slot("2026-12-21T17:29:59Z") !== "null" && slot("2026-12-21T17:30:00Z") === "null" && slot("2026-12-21T16:59:59Z") === "null", "eight in the evening, for half an hour");
  want(slot("2026-12-21T21:09:59Z") === "null" && slot("2026-12-21T21:10:00Z") === JSON.stringify({ session: "2026-12-21", slot: "close" }) && slot("2026-12-21T22:39:59Z") !== "null" && slot("2026-12-21T22:40:00Z") === "null", "ten minutes after the winter close");
  want(slot("2026-07-10T20:09:00Z") === "null" && slot("2026-07-10T20:30:00Z") === JSON.stringify({ session: "2026-07-10", slot: "close" }) && slot("2026-07-10T17:00:00Z") === JSON.stringify({ session: "2026-07-10", slot: "mid" }), "and the summer one");
  want(slot("2026-12-24T17:00:00Z") === JSON.stringify({ session: "2026-12-24", slot: "mid" }) && slot("2026-12-24T18:30:00Z") === JSON.stringify({ session: "2026-12-24", slot: "close" }) && slot("2026-12-24T21:30:00Z") === "null", "an early close is read at the early close");
  want(slot("2025-07-03T17:00:00Z") === "null" && slot("2025-07-03T17:30:00Z") === JSON.stringify({ session: "2025-07-03", slot: "close" }), "a summer early close falls on eight in the evening, and is read once, as a close");
  want(slot("2027-11-26T17:00:00Z").includes("mid") && slot("2026-12-25T17:00:00Z") === "null" && slot("2026-12-20T17:00:00Z") === "null" && X.slotAt(NaN) === null, "no slot on a holiday or a Sunday");

  const stamp = { session: S, built: BUILT, print: "aaaa" }, row = (fingerprint, version = 1) => ({ fingerprint, version });
  want(X.marketPlan(null, null, NIGHT).why === "no-dossier", "no dossier, nothing to read");
  want(X.marketPlan(stamp, null, NIGHT).act && X.marketPlan(stamp, null, NIGHT).slot === "night" && X.marketPlan(stamp, null, NIGHT).expect === "", "a landed dossier is read");
  want(X.marketPlan(stamp, row(S + "|3|" + BUILT + "|aaaa"), NIGHT).why === "done" && X.marketPlan(stamp, row(S + "|3|" + BUILT + "|aaaa", 0), NIGHT).act, "once, unless the reading's own version moved");
  want(X.marketPlan(stamp, row(S + "|3|" + BUILT + "|bbbb"), NIGHT).act && X.marketPlan(stamp, row(S + "|3|older|aaaa"), NIGHT).act, "a rebuilt dossier is read again");
  want(X.marketPlan(stamp, row(S + "|3|" + BUILT + "|aaaa"), MID).slot === "mid" && X.marketPlan(stamp, row(T + "|1|x|y"), MID).why === "done" && X.marketPlan(stamp, row(T + "|1|x|y"), CLOSE).slot === "close", "then eight in the evening, then the close");
  want(X.marketPlan({ ...stamp, session: T }, row(T + "|2|x|y"), CLOSE).slot === "night", "the night's reading replaces the close's");
  want(X.marketPlan(stamp, row(T + "|2|x|y"), at(T + "T23:00:00Z")).why === "newer-held", "AN OLDER READING NEVER REPLACES A NEWER ONE");
  want(X.marketPlan({ ...stamp, session: T }, row(T + "|3|" + BUILT + "|aaaa"), CLOSE).why === "done", "a nightly that lands before the close slot leaves nothing to do");

  const f = store(), asked = [], menu = marketMenu(dossier, heldThemes(dossier)), pick = { points: menu.points.slice(-2).map((x) => x.code), against: null }, chosen = marketFallback(dossier, heldThemes(dossier), pick);
  const say = async (d, held) => { asked.push(held.map((x) => x.code).join()); return { ok: true, reading: marketFallback(d, held, pick), model: "@cf/x/model", neurons: 41 }; };
  let t0 = f.trips.length;
  const r1 = await X.marketReadTick({ DB: f.D1, FLOWS_MARKET_READ: "rule" }, NIGHT, { say, now: () => NIGHT });
  want(r1.wrote && r1.slot === "night" && r1.theme === "broad-rise" && f.trips.length - t0 === 3 && !asked.length, "RULE MODE: the plan, the load and the write, and no model asked: " + JSON.stringify(r1) + " in " + (f.trips.length - t0));
  want(rowOf(f) && rowOf(f).llm === 0 && rowOf(f).guard === "rule-mode" && rowOf(f).summary === marketFallback(dossier).thesis.text && readingOf(f).by === "code", "the site's own reading is stored, its claim in the summary");
  t0 = f.trips.length;
  const r2 = await X.marketReadTick({ DB: f.D1, FLOWS_MARKET_READ: "rule" }, NIGHT + 1800000, { say, now: () => NIGHT });
  want(r2.skipped === "done" && f.trips.length - t0 === 1, "the next firing reads the plan and stops");

  const g = store();
  const m1 = await X.marketReadTick({ DB: g.D1, FLOWS_MARKET_READ: "model" }, NIGHT, { say: async (d, held) => { const first = readingOf(g); want(first && first.by === "code" && rowOf(g).guard === "code-first", "the site's reading stands while the model is asked"); return say(d, held); }, now: () => NIGHT });
  want(m1.model === true && rowOf(g).llm === 1 && rowOf(g).model === "@cf/x/model" && readingOf(g).by === "model" && readingOf(g).neurons === 41 && JSON.stringify(readingOf(g).points) === JSON.stringify(chosen.points), "MODEL MODE: the reading it chose replaces it, with its cost");
  want(JSON.stringify(chosen.points) !== JSON.stringify(marketFallback(dossier).points), "and the choice moved the evidence, so this block would see it ignored");
  await X.marketReadTick({ DB: g.D1, FLOWS_MARKET_READ: "model" }, NIGHT + 1800000, { say, now: () => NIGHT });
  want(asked.length === 1 && asked[0].startsWith("broad-rise"), "one call a slot, with the patterns that hold (" + asked.join(" / ") + ")");
  const mute = store(), m0 = await X.marketReadTick({ DB: mute.D1, FLOWS_MARKET_READ: "model" }, NIGHT, { now: () => NIGHT });
  want(m0.wrote && m0.model === false && readingOf(mute).by === "code" && !rowOf(mute, "gen:market"), "with no model wired the site's reading stands and nothing is called a failure");

  const h = store();
  const m2 = await X.marketReadTick({ DB: h.D1, FLOWS_MARKET_READ: "model" }, NIGHT, { say: async () => ({ ok: false, guard: "market:refused", model: "@cf/x/model" }), now: () => NIGHT });
  want(m2.model === false && rowOf(h).llm === 0 && readingOf(h).by === "code" && rowOf(h, "gen:market").guard === "market:refused" && rowOf(h, "gen:market").model === "@cf/x/model", "a refused reply leaves the site's reading and its reason beside it");
  const b = store();
  const m3 = await X.marketReadTick({ DB: b.D1, FLOWS_MARKET_READ: "model" }, NIGHT, { say: async () => { throw new Error("boom"); }, now: () => NIGHT });
  want(m3.guard === "unreachable" && readingOf(b).by === "code", "a model that throws costs nothing");
  const n = store(blank);
  let called = 0;
  const m4 = await X.marketReadTick({ DB: n.D1, FLOWS_MARKET_READ: "model" }, NIGHT, { say: async () => { called++; return { ok: false }; }, now: () => NIGHT });
  want(heldThemes(blank).length === 0 && m4.wrote && called === 0 && rowOf(n).guard === "no-theme", "NOTHING HELD, NO MODEL ASKED");
  const raced = store();
  await X.marketReadTick({ DB: raced.D1, FLOWS_MARKET_READ: "model" }, NIGHT, { say: async (d, held) => { raced.db.prepare("UPDATE flows_neuron SET fingerprint = ?, summary = 'theirs' WHERE scope = 'market'").run(T + "|1|x|y"); return say(d, held); }, now: () => NIGHT });
  want(rowOf(raced).summary === "theirs", "a newer row written while the model was asked is not overwritten");

  const l = store(dossier, liveRows(T, MID - 300000));
  t0 = l.trips.length;
  const mid = await X.marketReadTick({ DB: l.D1, FLOWS_MARKET_READ: "rule" }, MID, { now: () => MID });
  want(mid.wrote && mid.slot === "mid" && mid.session === T && readingOf(l).slot === "mid" && readingOf(l).label === "Nasdaq 100" && l.trips.length - t0 === 3, "eight in the evening is read from the live rows: " + JSON.stringify(mid));
  const liveSql = l.trips.slice(t0).flatMap((x) => x.sqls || [x.sql]).find((sql) => /flows_live/.test(sql)) || "";
  want(["strips", "market", "vol", "breadth", "alerts", "funds"].every((name) => liveSql.includes("'live:" + name + "'")) && (liveSql.match(/'live:/g) || []).length === 6, "SIX LIVE ROWS, the sectors' own prints among them: " + liveSql);
  const dated = store(undated, liveRows(T, MID - 300000));
  await X.marketReadTick({ DB: dated.D1, FLOWS_MARKET_READ: "rule" }, MID, { now: () => MID });
  const own = readingOf(dated), last = [...new Set(Object.entries(own.facts).filter(([, x]) => x.session === S).map(([id]) => id.split(".")[0]))].sort(), named = own.older ? [...own.older.kinds].sort() : [];
  want(own.points.length >= 2 && JSON.stringify(last) === JSON.stringify(named) && (!last.length || own.older.session === S), "a figure of last night's is named as last night's, and a reading that uses none names none: " + JSON.stringify([last, own.older]));
  const old = store(dossier, liveRows(T, CLOSE - 1500000, CLOSE - 3600000)), again = CLOSE + 3600000;
  const wait = await X.marketReadTick({ DB: old.D1, FLOWS_MARKET_READ: "rule" }, CLOSE, { now: () => CLOSE });
  want(wait.skipped === "late" && wait.late.join() === "tide" && !rowOf(old), "A CLOSE WHOSE LAST BARS ARE NOT IN WAITS FOR THE NEXT FIRING: " + JSON.stringify(wait));
  const gave = await X.marketReadTick({ DB: old.D1, FLOWS_MARKET_READ: "rule" }, again, { now: () => again });
  want(gave.wrote && gave.slot === "close" && readingOf(old).unknown.some((u) => u.kinds.includes("tide") && /last read at 23:30 TRT/.test(u.text)), "at the slot's last firing it is written, and says what it lacks: " + JSON.stringify([gave, rowOf(old) && readingOf(old).unknown]));
  const came = store(dossier, liveRows(T, CLOSE - 1500000, CLOSE - 3600000));
  await X.marketReadTick({ DB: came.D1, FLOWS_MARKET_READ: "rule" }, CLOSE, { now: () => CLOSE });
  for (const [id, body2] of Object.entries(liveRows(T, CLOSE - 1500000))) came.db.prepare("UPDATE flows_live SET payload = ? WHERE id = ?").run(JSON.stringify(body2), id);
  const whole = await X.marketReadTick({ DB: came.D1, FLOWS_MARKET_READ: "rule" }, CLOSE + 1800000, { now: () => CLOSE + 1800000 });
  want(whole.wrote && whole.slot === "close" && !readingOf(came).unknown.some((u) => u.kinds.includes("tide")), "and written whole as soon as they are in");
  for (const [id, body3] of Object.entries(liveRows(T, CLOSE - 1500000))) l.db.prepare("UPDATE flows_live SET payload = ? WHERE id = ?").run(JSON.stringify(body3), id);
  const close = await X.marketReadTick({ DB: l.D1, FLOWS_MARKET_READ: "rule" }, CLOSE, { now: () => CLOSE });
  want(close.wrote && close.slot === "close" && rowOf(l).fingerprint.startsWith(T + "|2|"), "and the close replaces eight in the evening: " + JSON.stringify(close));
  const stale = store(dossier, liveRows(S, Date.parse(S + "T20:55:00Z")));
  const none = await X.marketReadTick({ DB: stale.D1, FLOWS_MARKET_READ: "rule" }, MID, {});
  want(none.skipped === "thin" && !rowOf(stale), "live rows of an earlier day write nothing");
  const aged = store(dossier, liveRows(T, MID - 3600000));
  want((await X.marketReadTick({ DB: aged.D1, FLOWS_MARKET_READ: "rule" }, MID, {})).skipped === "thin" && !rowOf(aged), "nor rows an hour old");
  const junk = store({ v: 9, session: S, generatedAt: BUILT, print: "x" });
  want((await X.marketReadTick({ DB: junk.D1, FLOWS_MARKET_READ: "rule" }, NIGHT, {})).skipped === "unreadable", "a dossier of another version is not read");
  const torn = store();
  torn.db.prepare("UPDATE flows_payload SET payload = '{' WHERE id = 'market-dossier'").run();
  let threw = null;
  const cut = await X.marketReadTick({ DB: torn.D1, FLOWS_MARKET_READ: "rule" }, NIGHT, {}).catch((e) => { threw = e.message; });
  want(threw === null && cut.skipped === "no-dossier" && !rowOf(torn), "a torn dossier row is no dossier and not a fault: " + threw);
  const off = store();
  t0 = off.trips.length;
  want((await X.marketReadTick({ DB: off.D1 }, NIGHT, {})).skipped === "off" && off.trips.length === t0, "switched off, nothing is read");

  const body = X.marketBody({ ...rowOf(g), generated_at: new Date(NIGHT).toISOString() }, { mode: "model", label: (m) => "Label " + m });
  want(body.status === "ok" && body.at === NIGHT && body.reading.modelName === "Label @cf/x/model", "the body names the model by its label");
  want(X.marketBody({ ...rowOf(f), generated_at: "x" }, { mode: "rule" }).reading.modelName === null, "and no model where none wrote it");
  const said = (o, iso) => (X.behindOf(o, at(iso)) || { text: "-" }).text, W = nextSession(T);
  want(said({ slot: "night", session: S }, T + "T12:00:00Z") === "-" && said({ slot: "close", session: T }, W + "T01:00:00Z") === "-" && said({ slot: "mid", session: T }, T + "T18:00:00Z") === "-", "nothing is behind before the night run is due");
  want(said({ slot: "night", session: S }, W + "T08:00:00Z") === "The night run of Monday has not finished. These are Friday's figures." && said({ slot: "close", session: T }, W + "T08:00:00Z") === "The night run of Monday has not finished; this was read live." && said({ slot: "night", session: T }, W + "T08:00:00Z") === "-", "A NIGHT RUN THAT DID NOT FINISH IS SAID, with whose figures these are: " + said({ slot: "night", session: S }, W + "T08:00:00Z"));
  want(said({ slot: "night", session: addSessions(S, -9) }, W + "T08:00:00Z") === "The night run of Monday has not finished. These are the figures of Monday, Dec 7.", "an old reading is dated by its day: " + said({ slot: "night", session: addSessions(S, -9) }, W + "T08:00:00Z"));
  const row0 = { ...rowOf(f), generated_at: new Date(NIGHT).toISOString() }, late = X.marketBody(row0, { mode: "rule", now: at(W + "T08:00:00Z") });
  want(late.behind && late.behind.session === T && late.reading.session === S && !("behind" in X.marketBody(row0, { mode: "rule", now: at(T + "T12:00:00Z") })) && !("behind" in X.marketBody(row0, { mode: "rule" })), "the body carries it beside the reading");
  want(X.marketBody(null, { mode: "rule" }).status === "pending" && X.marketBody(rowOf(f), { mode: "off" }).status === "off" && X.marketBody({ ideas: "{" }, { mode: "rule" }).status === "pending", "pending before the first, off with the switch off");
  return Object.assign(bad, { run });
}
{
  const bad = await battery(SERVER);
  ok(!bad.length, "THE TICK: " + bad.join("; "));
  checks += bad.run;
}

{
  const f = store(), env = { DB: f.D1, FLOWS_MARKET_READ: "rule" }, kept = new Map();
  await SERVER.marketReadTick(env, NIGHT, { now: () => NIGHT });
  const rows = flowsMarketReadRows({ ensureFlowsTables: async () => {}, modelName: (m) => m, marketMode: SERVER.marketMode, marketBody: SERVER.marketBody, readMarketRow: SERVER.readMarketRow }), [row] = rows;
  ok(rows.length === 1 && row.path === "/api/flows/reading" && row.methods.join() === "GET" && row.auth === "flows", "one route, GET, behind the session");
  const old = globalThis.caches;
  globalThis.caches = { default: { match: async (k) => (kept.has(k.url) ? new Response(kept.get(k.url)) : undefined), put: async (k, v) => { kept.set(k.url, await v.text()); } } };
  const ask = async (q, e = env) => row.handler({ env: e, ctx: { waitUntil() {} }, url: new URL("https://x.test/api/flows/reading" + q) });
  const t0 = f.trips.length, first = await ask("?market=1"), said = await first.json();
  await new Promise((r) => setTimeout(r, 0));
  const second = await ask("?market=1");
  ok(said.status === "ok" && said.reading.thesis.text.length > 10 && f.trips.length - t0 === 1 && second.headers.get("X-Reading-Cache") === "hit", "ONE ROW READ, then a minute from the edge");
  ok(f.trips.slice(t0).every((t) => (t.read ?? t.rowsRead ?? 1) <= 1), "one row at most");
  let refused = null;
  try { await ask(""); } catch (e) { refused = e; }
  ok(refused && refused.status === 400 && refused.code === "invalid_reading", "without market=1 it is refused by name");
  kept.clear();
  f.fail(/flows_neuron/);
  let gone = null;
  try { await ask("?market=1"); } catch (e) { gone = e; }
  ok(gone && gone.status === 503, "a store that cannot be read is a 503, not an empty reading");
  const off = await (await ask("?market=1", { DB: f.D1 })).json();
  ok(off.status === "off" && off.reading === null, "switched off it says off");
  globalThis.caches = old;
}

{
  const H = await import("./dossier-harness.mjs"), held = heldThemes(dossier), menu = marketMenu(dossier, held), lead = menu.leads[menu.leads.length - 1], choice = { lead: lead.code, points: menu.points.slice(-2).map((x) => x.code).reverse(), against: lead.against.length ? lead.against[lead.against.length - 1].code : null };
  const words = { thesis: { text: "The rise was broad: most stocks rose with the Nasdaq 100.", theme: "broad-rise", cites: ["index.day", "breadth.up"] }, points: [{ text: "Traders bought {{breadth.up}} of stocks.", cites: ["breadth.up"] }], tension: null, watch: [] };
  const firing = async (worker, reply) => {
    const f = store(), ai = { calls: 0, sent: null }, restore = H.shiftClock(new Date(NIGHT).toISOString()), bg = [], text = typeof reply === "string" ? reply : JSON.stringify(reply);
    const binding = { run: async (model, input) => { ai.calls++; ai.sent = { model, input }; return { choices: [{ message: { content: text }, finish_reason: "stop" }], response: text, usage: { prompt_tokens: 900, completion_tokens: 40 } }; } };
    const env = { DB: f.D1, AI: binding, FLOWS_MARKET_READ: "model", FLOWS_READ_MODEL: "@cf/zai-org/glm-4.7-flash", FLOWS_ASK_MODEL: "@cf/zai-org/glm-4.7-flash", FLOWS_ASK_FALLBACK_MODEL: "", FLOWS_ASK_NEURONS: "5500,36400" };
    const fire = async () => { await worker.scheduled({ cron: "*/30 * * * *", scheduledTime: NIGHT }, env, { waitUntil: (p) => bg.push(Promise.resolve(p).catch(() => {})) }); await Promise.all(bg); };
    try { await fire(); const once = ai.calls; await fire(); return { f, ai, once, twice: ai.calls }; } finally { restore(); }
  };
  const own = marketFallback(dossier, held), said = vetMarket(JSON.stringify(choice), dossier, { themes: held }), texts = (r) => [r.thesis, ...r.points, r.tension, ...r.watch].filter(Boolean).map((x) => x.text), offered = (r) => [...menu.leads.flatMap((x) => [x.text, ...x.against.map((a) => a.text)]), ...menu.points.map((x) => x.text), ...texts(own), ...texts(r)];
  const fired = async (worker) => {
    const bad = [], want = (c, m) => { if (!c) bad.push(m); }, chosen = await firing(worker, choice), r = readingOf(chosen.f), row = rowOf(chosen.f);
    want(said.ok && JSON.stringify(texts(said.reading)) !== JSON.stringify(texts(own)), "the choice is a real one: " + JSON.stringify([choice, said.why]));
    want(row && row.llm === 1 && r.by === "model" && r.thesis.theme === lead.code && JSON.stringify(texts(r)) === JSON.stringify(texts(said.reading)), "THE MODEL'S CHOICE IS STORED IN THE SITE'S OWN SENTENCES: " + JSON.stringify([row && row.llm, row && row.guard, rowOf(chosen.f, "gen:market")]));
    want(chosen.once === 1 && chosen.twice === 1 && JSON.stringify(chosen.ai.sent.input).includes("broad-rise") && typeof r.neurons === "number" && r.neurons > 0, "one call a slot through the site's own broker, with its cost: " + JSON.stringify([chosen.once, chosen.twice, r && r.neurons]));
    const outcome = chosen.f.db.prepare("SELECT surface, outcome, n FROM flows_ai_outcome WHERE surface = 'market'").get();
    want(outcome && outcome.n === 1 && outcome.outcome === "clean", "and its outcome counted on its own surface: " + JSON.stringify(outcome));
    const wrote = await firing(worker, words), kept = readingOf(wrote.f);
    want(rowOf(wrote.f).llm === 0 && kept.by === "code" && JSON.stringify(texts(kept)) === JSON.stringify(texts(own)) && rowOf(wrote.f, "gen:market").guard === "market:refused" && wrote.twice === 1, "A MODEL THAT WRITES SENTENCES OF ITS OWN PRINTS NONE OF THEM: " + JSON.stringify(rowOf(wrote.f, "gen:market")));
    const torn = await firing(worker, "Here is my reading of the market.");
    want(rowOf(torn.f).llm === 0 && rowOf(torn.f, "gen:market").guard === "market:unparsable", "and a reply that is no choice at all is named: " + JSON.stringify(rowOf(torn.f, "gen:market")));
    want(texts(r).every((x) => offered(said.reading).includes(x)), "no sentence on the page is anybody else's");
    return bad;
  };
  const real = await fired((await import("../worker.js?market=" + Date.now())).default);
  ok(!real.length, "THE WORKER'S FIRING: " + real.join("; "));
  checks += 7;
  for (const [name, a, b] of [["a refused choice is kept as a success", "  if (!vet.ok) {\n    const guard = vet.why === \"json\"", "  if (false) {\n    const guard = vet.why === \"json\""], ["the Worker asks nobody", "{ say: (dossier, held) => marketSayFor(env, dossier, held) }", "{}"]]) {
    const got = await fired((await loadMutated("worker.js", [[a, b]])).default).catch((e) => [e.message]);
    ok(got.length > 0, "a planted wrong Worker passes: " + name);
  }
}

async function nightBattery(M) {
  const bad = [], want = (c, m) => { if (!c) bad.push(m); }, kept = new Map(), KEY = M.MARKET_DOSSIER_KEY, say = console.warn;
  const names = { tide: "tide-daily", alerts: "flowalerts", track: "scoretrack", long: "board:long", short: "board:short", watch: "board:watch", spy: "card:SPY", qqq: "card:QQQ", iwm: "card:IWM", press: "press:SPY" }, wrote = (session) => Object.fromEntries(Object.entries(marketWorld({ ...WORLDS["a broad rally"].spec, session }).input).filter(([k]) => k !== "year").map(([k, v]) => [names[k] || k, v]));
  const cardsOf = (rows, session) => { const end = sessionIndex(session), days = SESSION_DAYS.slice(end - 255, end + 1), out = {}; stocksOf(rows.universe, session).forEach(({ t }, i) => { let px = 100, seed = i + 1; out["card:" + t] = out["card:" + t] || { sessionDate: session, panels: { context: { breaks: [], candles: days.map((d) => { seed = (seed * 16807) % 2147483647; px *= 1 + (seed / 2147483647 - 0.49) * 0.03; return [d, 1, 1, 1, px, 1]; }) } } }; }); return out; };
  const read = async (key) => (kept.has(key) ? { payload: JSON.parse(kept.get(key)), status: 200 } : { payload: null, absent: true, status: 200 }), put = async (key, body) => { kept.set(key, JSON.stringify(body)); };
  const night = (session, o = {}) => M.marketNight({ sessionDate: session, generatedAt: session + "T22:30:00.000Z" }, { store: wrote(session), read, put, ...o }).then((out) => out, (e) => ({ threw: e.message }));
  console.warn = () => {};
  try {
    const seen = [];
    for (const d of [addSessions(S, -2), addSessions(S, -1), S]) seen.push((await night(d)).ledger);
    want(seen.join() === "1,2,3" && JSON.parse(kept.get(KEY)).hist.d.length === 3, "EACH NIGHT JOINS THE LEDGER THE STORED DOSSIER CARRIES: " + seen);
    const before = kept.get(KEY), same = () => kept.get(KEY) === before, torn = await night(S, { read: async () => ({ payload: null, failed: true, status: 503 }) }), thin = await night(S, { store: {} }), back = await night(addSessions(S, -1));
    want(/could not be read \(503\)/.test(torn.threw || "") && same(), "a ledger that cannot be read is never written over");
    want(!thin.built && /fewer than two/.test(thin.why || "") && same(), "a night with nothing in it writes nothing");
    want(!back.built && /later session/.test(back.why || "") && same(), "and a night run again after a later one replaces nothing");
    const rows = wrote(S), asked = new Set(), whole = new Proxy({ ...cardsOf(rows, S), ...rows, focus: {}, "board:watch": { rows: [] } }, { get: (o, k) => { asked.add(k); return o[k]; } }), full = await night(S, { store: whole }), kept2 = JSON.parse(kept.get(KEY));
    want(full.years && full.years[0] === 249 && kept2.yard && kept2.yard.spread.length === 21 && kept2.past.night.n === 249 && kept2.art.breadth.year.length === 21, "TONIGHT'S CARDS GIVE THE DOSSIER ITS YEAR: " + JSON.stringify([full.threw, full.years]));
    want(["market", "tide-daily", "universe", "regime", "macro", "focus", "board:long", "board:watch", "press:SPY"].every((k) => asked.has(k)) && [...asked].filter((k) => typeof k === "string" && k.startsWith("hist:")).length >= 200, "from the keys the nightly writes, a name's premium with its card: " + [...asked].filter((k) => typeof k === "string" && k.startsWith("hist:")).length);
  } finally { console.warn = say; }
  return bad;
}
{
  const bad = await nightBattery(SECTION);
  ok(!bad.length, "THE NIGHTLY'S STEP: " + bad.join("; "));
  checks += 5;
}
const NIGHT_PLANTS = [
  ["no card is read", "cardOf: (t) => store[\"card:\" + t]", "cardOf: () => null"],
  ["a name's premium is not read", "histOf: (t) => store[\"hist:\" + t]", "histOf: () => null"],
  ["the sectors' own prints are not read", "  market: \"market\", relations:", "  relations:"],
  ["the store's answer taken for the dossier", "prior: held.payload,", "prior: held,"],
  ["a failed read starts a new ledger", "if (!held || held.failed) throw", "if (!held) throw"],
  ["an older night over a newer one", "if (held.payload && held.payload.session > sessionDate)", "if (false)"],
];
for (const [name, a, b] of NIGHT_PLANTS) {
  const bad = await nightBattery(await loadMutated("scripts/flows-nightly/sections/market-dossier.mjs", [[a, b]]));
  ok(bad.length > 0, "a planted wrong night passes: " + name);
}

const PLANTS = [
  ["a torn dossier row stops every firing", "  MARKET_STAMP_SQL,", "  \"SELECT json_extract(payload, '$.session') AS session, json_extract(payload, '$.generatedAt') AS built, json_extract(payload, '$.print') AS print FROM flows_payload WHERE id = 'market-dossier'\","],
  ["the close is read at the bell", "afterClose: 10,", "afterClose: 0,"],
  ["eight in the evening whatever the open", "if (mid > open && mid < close && at >= mid", "if (at >= mid"],
  ["an older reading replaces a newer one", "if (held && held.rank > rank) return { act: false, why: \"newer-held\" };", ""],
  ["the night does not outrank the close", "const ORDER = Object.freeze({ mid: 1, close: 2, night: 3 });", "const ORDER = Object.freeze({ mid: 2, close: 3, night: 1 });"],
  ["a rebuilt dossier is never read", "(held.built === next.built && held.print === next.print)", "true"],
  ["the model is asked with nothing held", "if (mode !== \"model\" || !held.length || typeof say", "if (mode !== \"model\" || typeof say"],
  ["rule mode asks", "if (mode !== \"model\" || !held.length || typeof say", "if (!held.length || typeof say"],
  ["the model's choice is not kept", "await write({ ...said.reading, ", "await write({ ...code, by: \"model\", "],
  ["the write does not compare", "\"WHERE flows_neuron.fingerprint = ?\"", "\"WHERE ? IS NOT NULL\""],
  ["a failed attempt leaves no reason", "await db.prepare(MARKET_FAILED_SQL).bind(", "if (false) await db.prepare(MARKET_FAILED_SQL).bind("],
  ["the site's reading waits for the model", "const first = await write(code, {", "const first = mode === \"model\" ? { meta: { changes: 1 } } : await write(code, {"],
  ["a close is written before its last bars", "if (plan.slot === \"close\" && dossier.late && comesAgain(at)) return { skipped: \"late\", late: dossier.late };", ""],
  ["a close waits for bars that never come", "dossier.late && comesAgain(at)", "dossier.late"],
  ["the sectors' own prints are not read live", ", funds: \"live:funds\" });", " });"],
  ["nobody is told the night run did not finish", "...(behind ? { behind } : {}), ", ""],
  ["last night's own reading is behind", "|| (reading.session === due && reading.slot === \"night\")) return null;", ") return null;"],
  ["an old reading is a weekday's", "return far !== null && far <= 4 ? weekdaySaid(day)", "return true ? weekdaySaid(day)"],
];
for (const [name, a, b] of PLANTS) {
  const M = await loadMutated("server/market-read.js", [[a, b]]);
  let bad = [];
  try { bad = await battery(M); } catch (e) { bad = ["threw " + e.message]; }
  ok(bad.length > 0, "a planted wrong tick passes: " + name);
}

ok(!modesHold(await loadMutated("shared/flows-market-mount.js", [["return MODES.includes(raw) ? raw : \"off\";", "return raw ? (MODES.includes(raw) ? raw : \"rule\") : \"off\";"]])), "a planted switch that any word turns on passes");

if (fails.length) { console.error("✗ server-market-read: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 10).join("\n  ")); process.exit(1); }
console.log(`✓ server-market-read: ${checks} checks, ${PLANTS.length + NIGHT_PLANTS.length + 3} planted wrong builds each failed: the nightly's step that keeps its ledger, the reading's three slots by the exchange's own clock, one row that only a newer slot replaces, the site's words written before the model is asked, a choice stored in the site's own sentences, one call a slot, the reason a refused reply leaves, the route's one row and its minute at the edge, and the Worker's own firing`);
