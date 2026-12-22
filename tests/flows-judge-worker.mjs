import assert from "node:assert/strict";
import { FLOWS_COOKIE, sessionEpoch, signFlowsSession } from "../shared/flows-auth.js";
import { FIXTURE_ROSTER } from "./lib/fixture-roster.mjs";
import { loadJudge } from "./lib/judge-variant.mjs";
import { SECOND, T, headline as h, judgeWorld } from "./lib/judge-world.mjs";
import { aiGuardStats, assertAiGuarded, guardAi } from "./lib/ai-guard.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, absolutise, applyTransforms, loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (value, why) => { checks++; assert.ok(value, why); };
const eq = (a, b, why) => { checks++; assert.deepEqual(a, b, why); };

globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };
const Real = Date, DAY = "2026-12-22", NOW = T("2026-12-22T15:01:00Z");
let clock = NOW;
globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(clock); } static now() { return clock; } };
const unread = globalThis.fetch;
globalThis.fetch = async () => { throw new Error("no request leaves this suite"); };

const RTH = "1-59/5 13-21 * * MON-FRI", HALF = "*/30 * * * *", [MEMBER, OWNER] = FIXTURE_ROSTER;
const SESSION_SECRET = "judge-session-secret-abcdefghijklmnopqrstuvwxyz";
const KEPT = "SYC130", CONTRACT = "Corvane wins $900 million Pentagon cloud security contract", FED = "Fed holds rates steady for a second meeting", WAITS = "A headline that came after the last firing";
const M = await loadJudge();
let instance = 0;

const memory = () => {
  const held = new Map();
  return { held, match: async (key) => { const hit = held.get(String(key.url || key)); return hit ? new Response(hit.text, { headers: hit.headers }) : undefined; }, put: async (key, res) => { held.set(String(key.url || key), { text: await res.text(), headers: Object.fromEntries(res.headers) }); }, delete: async () => true };
};

const real = async () => (await import("../worker.js?judge=" + (++instance))).default;

async function site(load, extra = {}) {
  const w = judgeWorld(M);
  w.names();
  w.universe("2026-12-21", { SYA101: { usual: 0.026 }, SYA107: { usual: 0.023 } });
  w.relations({ SYA101: 1.1, SYA107: 0.9 });
  for (const [iso, x] of [["14:41", 104], ["14:56", 108.8]]) w.strips(DAY, T(DAY + "T" + iso + ":00Z"), { SPY: [600, 600], SYA101: [100, x], SYA107: [40, 37.76] });
  w.told.kind.set(CONTRACT, { kind: "deal", weight: 2.1 }).set(FED, { kind: "economy", weight: 2.9 });
  w.nightlyNews([h("2026-12-21T20:00:00Z", "An older item from the night before")], NOW - 16 * 3600000);
  w.news([h("2026-12-22T14:00:00Z", FED), h("2026-12-22T12:00:00Z", CONTRACT, { tickers: ["SYA101"], major: true }), h("2026-12-21T20:30:00Z", "An item from before the last close")], NOW - 60000, DAY, { shed: 1, rest: [[T("2026-12-22T11:00:00Z"), "Copperwick Mining opens a mine"]] });
  w.f.put("card:SYA101", { v: 5, ticker: "SYA101", sessionDate: "2026-12-21", generatedAt: "2026-12-21T22:30:00.000Z", panels: {} }, NOW - 16 * 3600000);
  const worker = await load();
  const env = { ...w.env, AI: guardAi(w.env.AI), SESSION_SECRET, FLOWS_LIVE_MODE: "off", FLOWS_READ_MODE: "off", FLOWS_CREDENTIALS: JSON.stringify({ [MEMBER]: "x".repeat(43), [OWNER]: "y".repeat(43) }), FLOWS_RT_USERS: OWNER, ...extra };
  const fire = async (cron, at) => {
    clock = at;
    const work = [], t0 = w.f.trips.length;
    await worker.scheduled({ cron, scheduledTime: at }, env, { waitUntil: (p) => work.push(Promise.resolve(p)) });
    for (let i = 0; i < work.length; i++) await work[i];
    return w.f.trips.slice(t0).flatMap((t) => t.sqls).filter((sql) => !/^\s*(?:CREATE|PRAGMA|ALTER)/i.test(sql));
  };
  const get = async (path, { who = MEMBER, method = "GET", over = {} } = {}) => {
    const now = { ...env, ...over }, token = who ? await signFlowsSession(who, SESSION_SECRET, 3600, sessionEpoch(now, who)) : "", work = [], t0 = w.f.trips.length;
    const res = await worker.fetch(new Request("https://judge.test" + path, { method, headers: { cookie: who ? FLOWS_COOKIE + "=" + token : "", "Sec-Fetch-Site": "same-origin" } }), now, { waitUntil: (p) => work.push(Promise.resolve(p).catch(() => {})) });
    const text = await res.text();
    await Promise.all(work);
    return { status: res.status, headers: res.headers, text, body: (() => { try { return JSON.parse(text); } catch { return null; } })(), trips: w.f.trips.length - t0, rows: w.f.rowsRead(t0) };
  };
  return { w, env, worker, fire, get };
}

const warned = [], loose = [];
process.on("unhandledRejection", (error) => loose.push(String(error && error.message)));

async function firings(load) {
  const s = await site(load), before = aiGuardStats().allowed;
  await s.fire(RTH, NOW);
  const v = s.w.view();
  ok(v !== null, "THE SESSION FIRING leaves the day's list");
  eq([v.session, v.stories.map((x) => x.h), v.stories[1].l.SYA101.state], [DAY, [FED, CONTRACT], "gap"], "which holds the news it has just read and what the price did after it");
  eq(s.w.all("SELECT surface, outcome, sum(n) AS n FROM flows_ai_outcome GROUP BY surface, outcome ORDER BY surface"), [{ surface: "judge", outcome: "clean", n: 5 }], "each question counted under the judge's own surface");
  ok(aiGuardStats().allowed - before === 5 && assertAiGuarded({ minAllowed: 5 }) >= 5 && s.w.spent() > 0, "and every call made from inside the meter, " + s.w.spent().toFixed(1) + " neurons charged");
  const idle = await s.fire(RTH, NOW + 300000);
  ok(idle.filter((sql) => /flows_live WHERE id IN \('live:news'/.test(sql)).length === 1 && !idle.some((sql) => /flows_headline|flows_ai_hold/.test(sql)), "the next firing finds nothing new in one read");
  const late = "Orrin Semiconductor cuts its outlook for the quarter", evening = T("2026-12-22T23:30:00Z");
  s.w.told.kind.set(late, { kind: "results", weight: 2.8 });
  s.w.news([h("2026-12-22T22:10:00Z", late), h("2026-12-22T14:00:00Z", FED), h("2026-12-22T12:00:00Z", CONTRACT, { tickers: ["SYA101"], major: true })], evening - 60000);
  await s.fire(HALF, evening);
  ok(s.w.heads().some((r) => r.text === late), "THE HALF-HOURLY PASS judges what came in outside the session");
  for (const at of [evening - 200 * 86400000]) s.w.f.db.prepare("INSERT INTO flows_headline (id, at, day, source, text, kind, level, names, unsure, story, how, model, v) VALUES (?, ?, '2026-06-05', 'room', 'x', 'deal', 2, '[]', '[]', 's', 'model', 'm', 2)").run(at + "|x", at);
  const four = s.w.heads().length;
  await s.fire(HALF, T("2026-12-23T07:00:00Z"));
  eq(s.w.heads().length, four, "at two in the morning in New York nothing is pruned");
  await s.fire(HALF, T("2026-12-23T08:00:00Z"));
  eq(s.w.heads().length, four - 1, "THE PRUNE runs with the others at three");
  warned.length = 0;
  s.w.news([h("2026-12-22T22:40:00Z", WAITS)], T("2026-12-23T08:29:00Z"));
  s.w.f.fail(/flows_headline/);
  await s.fire(HALF, T("2026-12-23T08:30:00Z"));
  s.w.f.fail(null);
  const line = warned.map((x) => { try { return JSON.parse(x); } catch { return {}; } }).find((x) => x.event === "flows judge failed");
  ok(line && /refused/.test(line.error), "A STORE THAT REFUSES is one logged failure, and the other jobs of the firing go on");
  await s.fire(HALF, T("2026-12-23T08:30:00Z"));
  ok(s.w.heads().some((r) => r.text === WAITS), "and the headline is judged at the next firing");

  const quiet = await site(load, { FLOWS_JUDGE: "off" }), unset = await site(load, { FLOWS_JUDGE: undefined });
  eq([(await quiet.fire(RTH, NOW)).filter((sql) => /live:news|flows_headline|scope = 'headlines'/.test(sql)).length, quiet.w.calls.length, (await unset.fire(RTH, NOW)).filter((sql) => /flows_headline|scope = 'headlines'/.test(sql)).length], [0, 0, 0], "OFF, or not set, the firing touches nothing of the judge's");
}

async function reads(load) {
  const s = await site(load);
  await s.fire(RTH, NOW);
  s.w.news([h("2026-12-22T15:02:00Z", WAITS), h("2026-12-22T14:00:00Z", FED), h("2026-12-22T12:00:00Z", CONTRACT, { tickers: ["SYA101"], major: true })], NOW + 60000);
  clock = NOW + 120000;
  await s.get("/api/flows/news", { over: { FLOWS_JUDGE: "off" } });
  const off = await s.get("/api/flows/news", { over: { FLOWS_JUDGE: "off" } }), on = await s.get("/api/flows/news");
  const { judge, ...rest } = on.body;
  eq([on.status, rest, JSON.stringify(rest) === off.text], [200, off.body, true], "THE NEWS READ keeps every byte it had and gains one block");
  ok(!off.text.includes("Copperwick") && !on.text.includes("Copperwick"), "the words the judge keeps of a dropped headline reach no reader");
  eq([judge.status, judge.session, judge.asOf, judge.prices], ["ok", DAY, new Date(NOW).toISOString(), "2026-12-22T14:56:00.000Z"], "beside it the day's judge, with the session, its own time and the last price it read");
  eq(judge.stories.map((x) => [x.h, x.word, x.class, x.names.join(), x.line && x.line.said]), [[FED, "Economy", "major", "", null], [CONTRACT, "Deal", "real", "SYA101", "+4.0% on its own by 17:41 TRT."], [WAITS, null, null, "", null]], "each headline says what it is, whom it is about and what the price did; one not yet read stands plain");
  eq([on.trips, on.rows - off.rows, on.headers.get("cache-control")], [off.trips, 1, "no-store"], "in the same trip and one row more");
  ok(on.text.length - off.text.length < 2000, "for " + (on.text.length - off.text.length) + " bytes here");

  const plain = await s.get("/api/flows/card?t=SYA101", { over: { FLOWS_JUDGE: "off" } }), card = await s.get("/api/flows/card?t=SYA101");
  const { judge: mine, ...body } = card.body;
  eq([card.status, body, card.headers.get("x-payload-updated")], [200, plain.body, plain.headers.get("x-payload-updated")], "A NAME'S CARD keeps every field it had");
  eq([mine.status, mine.session, mine.moved.h, mine.moved.line.said, mine.none, mine.heads.map((x) => x.h)], ["ok", DAY, CONTRACT, "+4.0% on its own by 17:41 TRT.", null, [CONTRACT]], "and gains the headline its move followed and its headlines of the session");
  s.w.f.put("card:SYA110", { v: 5, ticker: "SYA110", sessionDate: "2026-12-21", generatedAt: "2026-12-21T22:30:00.000Z", panels: {} }, NOW - 16 * 3600000);
  s.w.f.put("card:" + KEPT, { v: 5, ticker: KEPT, sessionDate: "2026-12-21", generatedAt: "2026-12-21T22:30:00.000Z", panels: {} }, NOW - 16 * 3600000);
  const none = (await s.get("/api/flows/card?t=SYA110")).body.judge, dropped = (await s.get("/api/flows/card?t=" + KEPT)).body.judge;
  eq([none.moved, none.none.said, dropped.none], [null, "No headline from Dec 21\u2019s close to 17:00 TRT names it.", null], "A NAME WITHOUT A HEADLINE is told so, and one that stands in a dropped headline is not");
  eq([card.trips - plain.trips, card.rows - plain.rows], [1, 1], "for one row, read beside the card");
  const small = await s.get("/api/flows/card?t=SYA107"), before = await s.get("/api/flows/card?t=SYA107", { over: { FLOWS_JUDGE: "off" } }), beyond = await s.get("/api/flows/card?t=SYZ999");
  const { judge: its, ...rest107 } = small.body;
  ok(its, "a name with no card of its own carries the judge as well");
  eq([rest107, rest107.lite, its.status, its.none.said, its.heads, small.headers.get("x-fresh-session")], [before.body, true, "ok", "No headline from Dec 21\u2019s close to 17:00 TRT names it.", [], before.headers.get("x-fresh-session")], "A NAME WITH NO CARD OF ITS OWN, read from the universe alone, carries the judge as well, with every field it had");
  ok(!("judge" in beyond.body), "and a name the site does not cover is told nothing");
  s.w.f.fail(/scope = 'headlines'/);
  const alone = await s.get("/api/flows/card?t=SYA101"), rows = await s.get("/api/flows/news");
  s.w.f.fail(null);
  eq([alone.status, alone.body, rows.status, rows.body.rows.length > 0], [200, plain.body, 200, true], "when the judge's row cannot be read the card and the news are served without it");
  clock = NOW + 62 * 60000;
  const silent = await s.get("/api/flows/news"), later = await s.get("/api/flows/card?t=SYA101");
  eq([silent.body.judge.status, silent.body.judge.stories, later.body.judge.status, later.body.judge.moved, later.body.judge.heads], ["stale", [], "stale", null, []], "A JUDGE THAT HAS NOT FIRED FOR AN HOUR says so and its marks leave both");
  clock = NOW + 120000;

  const mineToo = await s.get("/api/flows/headlines"), one = await s.get("/api/flows/headlines?t=SYA101");
  eq([mineToo.status, mineToo.body.stories.length, mineToo.headers.get("cache-control"), mineToo.headers.get("x-fresh-state"), mineToo.headers.get("x-fresh-session"), one.body.heads.length, one.body.judge.moved.h], [200, 2, "no-store", "live", DAY, 1, CONTRACT], "THE ROUTE answers a member, for the day and for one name, with the site's own freshness");
  eq([(await s.get("/api/flows/headlines", { who: null })).status, (await s.get("/api/flows/headlines", { method: "POST" })).status, (await s.get("/api/flows/headlines", { over: { FLOWS_JUDGE: "off" } })).status], [401, 405, 404], "nobody without a session, no write, and nothing when it is off");
}

async function preview(load) {
  const s = await site(load, { FLOWS_JUDGE: "owner" }), held = () => [...globalThis.caches.default.held].filter(([k]) => /lastgood/.test(k)).map(([k, v]) => [k.replace(/^.*lastgood[^/]*\//, ""), v.text]);
  await s.fire(RTH, NOW);
  clock = NOW + 60000;
  const owner = await s.get("/api/flows/news", { who: OWNER }), cardO = await s.get("/api/flows/card?t=SYA101", { who: OWNER });
  const away = async (who) => { s.w.f.fail(/flows_payload/); const r = await s.get("/api/flows/card?t=SYA101", { who }); s.w.f.fail(null); return r; };
  eq([owner.body.judge.status, cardO.body.judge.status, held()], ["ok", "ok", [["api/flows/news?judge=owner", owner.text], ["api/flows/card?t=SYA101&judge=owner", cardO.text]]], "WHILE IT IS THE OWNER'S the owner sees it, and the owner's answers are kept apart for the hour the store is away");
  const mine = await away(OWNER), theirs = await away(MEMBER);
  eq([mine.status, mine.text === cardO.text, mine.headers.get("x-fresh-state"), mine.headers.get("x-fresh-reason")], [200, true, "stale", "store"], "in that hour the owner has the last good copy, byte for byte");
  eq([theirs.status, theirs.text.includes("judge")], [503, false], "and a member for whom nothing was kept is told so, and never handed the owner's");
  const member = await s.get("/api/flows/news"), cardM = await s.get("/api/flows/card?t=SYA101");
  const plain = await s.get("/api/flows/news", { over: { FLOWS_JUDGE: "off" } }), plainCard = await s.get("/api/flows/card?t=SYA101", { over: { FLOWS_JUDGE: "off" } });
  eq([member.text === plain.text, cardM.text === plainCard.text, member.text.length > 200], [true, true, true], "a member's news and cards are byte for byte what they always were");
  eq([(await s.get("/api/flows/headlines")).status, (await s.get("/api/flows/headlines", { who: OWNER })).status], [404, 200], "and the route is closed to a member");
}

const memberCopies = async (load) => {
  const s = await site(load, { FLOWS_JUDGE: "owner" }), work = async (who) => (await s.get("/api/flows/card?t=SYA101", { who })).status;
  await s.fire(RTH, NOW);
  clock = NOW + 60000;
  await work(OWNER);
  await work(MEMBER);
  s.w.f.fail(/flows_payload/);
  const away = await s.get("/api/flows/card?t=SYA101");
  s.w.f.fail(null);
  eq([away.status, away.headers.get("x-fresh-last-good") !== null, away.body && "judge" in away.body], [200, true, false], "A MEMBER'S OWN ANSWER is still kept for the hour the store is away, as before the judge");
};

async function room(load) {
  const s = await site(load), spent = (neurons) => s.w.f.db.prepare("INSERT OR REPLACE INTO flows_ai_meter (day, model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli) VALUES (?, ?, 1, 0, 0, 0, 0, 0, ?)").run(DAY, SECOND, neurons * 1000);
  spent(4600);
  await s.fire(RTH, NOW);
  eq([s.w.calls.length, s.w.view().left, s.w.view().stories.length, s.w.all("SELECT DISTINCT surface, outcome FROM flows_ai_outcome")], [0, 2, 0, [{ surface: "judge", outcome: "budget" }]], "THE JUDGE STOPS at its own fifteen in a hundred, 4,500 neurons a day, and what is left of the decisions' quarter is the second readers'");
  spent(4300);
  await s.fire(RTH, NOW + 300000);
  eq([s.w.calls.length > 0, s.w.view().left], [true, 0], "under that it reads what waited");
}

const BATTERIES = { firings, reads, preview, copies: memberCopies, room };

const PLANTS = [
  { name: "the session firing forgets the judge", by: "firings", with: [['guard("flows judge failed", pass.catch(() => null).then(() => judgeFiring(env, ctx, at)));', ""]] },
  { name: "the half-hourly pass forgets the judge", by: "firings", with: [['guard("flows judge failed", early.catch(() => null).then(() => judgeFiring(env, ctx, at)));', ""]] },
  { name: "nothing is pruned", by: "firings", with: [["await pruneJudge(env, at);", ""]] },
  { name: "off still makes the firing", by: "firings", with: [['if (judgeMode(env) === "off") return { skipped: "off" };\n  await ensureFlowsTables(env);', "env = { ...env, FLOWS_JUDGE: \"on\" };\n  await ensureFlowsTables(env);"]] },
  { name: "a card fails with the judge's row", by: "reads", with: [["nameView(view, ticker, Date.now(), FLOWS_LIVE.memoizedClock(Date.now()))).catch(() => null) : null);", "nameView(view, ticker, Date.now(), FLOWS_LIVE.memoizedClock(Date.now()))) : null);"]] },
  { name: "a name with no card of its own loses the judge", by: "reads", in: "server/routes/flows-read.js", with: [["return beside(await absentKey(env, ctx, kind, ticker, session), judge);", "return absentKey(env, ctx, kind, ticker, session);"]] },
  { name: "the news read asks the store twice", by: "reads", with: [['judged ? env.DB.prepare(VIEW_SQL) : null).catch(() => null);', 'judged ? env.DB.prepare(VIEW_SQL) : null).catch(() => null);\n  if (judged) await viewRow(env.DB).catch(() => null);']] },
  { name: "the judge may spend the second readers' part", by: "room", with: [["aiMeter(env, AI_JUDGE_SHARE)", "aiMeter(env)"]] },
  { name: "a member sees the owner's preview", by: "preview", with: [['const judged = key === "news" && judgeOpen(env, isFlowsOwner(env, session));', 'const judged = key === "news" && judgeOpen(env, true);']] },
  { name: "the owner's answer becomes everyone's last good copy", by: "preview", with: [["await notePreview(request, env, url);", ""]] },
  { name: "the owner has no copy in the hour the store is away", by: "preview", with: [["      rememberLastGood(request, url, response, ctx);\n", "      if (!state.previews.has(request)) rememberLastGood(request, url, response, ctx);\n"]] },
  { name: "a member loses the last good copy while the judge is the owner's", by: "copies", with: [["      rememberLastGood(request, url, response, ctx);\n", "      if (state.previews.has(request) || !JUDGED_PATHS.has(url.pathname)) rememberLastGood(request, url, response, ctx);\n"]] },
  { name: "a member is taken for the owner and handed the preview's copy", by: "preview", with: [["&& judgeMode(env) === \"owner\" && isFlowsOwner(env, await currentFlowsUser(request, env))) state.previews", "&& judgeMode(env) === \"owner\") state.previews"]] },
];

const realError = console.error, realWarn = console.warn, realCaches = globalThis.caches, alive = [];
const run = async (name, load) => {
  globalThis.caches = { default: memory() };
  console.error = (line) => warned.push(String(line));
  console.warn = (line) => warned.push(String(line));
  try { await BATTERIES[name](load); } finally { console.error = realError; console.warn = realWarn; globalThis.caches = realCaches; }
};
for (const name of Object.keys(BATTERIES)) await run(name, real);
eq(loose, [], "no promise was left to fail alone");
const right = checks;
const planted = (p) => {
  if (!p.in) return p.with;
  const file = path.join(ROOT, p.in), body = absolutise(applyTransforms(readFileSync(file, "utf8"), p.with, p.in), path.dirname(file));
  return [['"./' + p.in + '"', '"data:text/javascript;base64,' + Buffer.from(body).toString("base64") + '"']];
};
for (const p of PLANTS) {
  let caught = null;
  try { await run(p.by, async () => (await loadMutated("worker.js", planted(p), { salt: ++instance })).default); } catch (error) { caught = error; }
  if (process.env.SHOW_KILLS) console.log("  " + p.name + " <- " + String(caught && caught.message).split("\n")[0].slice(0, 170));
  if (caught === null || caught.code !== "ERR_ASSERTION") alive.push(p.name + ": " + (caught ? "stopped by a crash: " + String(caught.message).slice(0, 160) : "no check failed"));
}
eq(alive, [], "every planted wrong Worker fails the check meant for it");
checks = right + PLANTS.length;
globalThis.fetch = unread;
globalThis.Date = Real;
console.log(`✓ flows-judge-worker: ${checks} checks — the judge in the Worker: the session firing and the half-hourly pass, the prune, a refused store logged once, the switch off, the news read and a name's card with every field they had and the judge's beside them, one row more and no request more, the route, the owner's preview kept from members and from the last good copy, and ${PLANTS.length} planted wrong Workers`);
