import assert from "node:assert/strict";
import { FLOWS_COOKIE, sessionEpoch, signFlowsSession } from "../shared/flows-auth.js";
import { OPEN_TOOLS, PLAN_SYSTEM, runTools, toolKeys } from "../shared/flows-ask-tools.js";
import { readQuestion } from "../shared/flows-ask-read.js";
import { nameTable } from "../shared/flows-ask-read-names.js";
import * as BAR from "../server/ask-bar.js";
import * as LOOK from "../server/ask-tools.js";
import * as STREAM from "../server/stream.js";
import * as H from "./dossier-harness.mjs";
import * as W from "./lib/ask-world.mjs";
import { FIXTURE_ROSTER } from "./lib/fixture-roster.mjs";
import { checkModelCalls, guardAi, modelCallReport } from "./lib/ai-guard.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const { A, B } = W;

deep(checkModelCalls(modelCallReport()), [], "THE MODEL GUARD: with the bar and its lookups in the tree, one capped place still reads the model binding");

const restoreClock = H.shiftClock(new Date(W.NOW).toISOString()), cache = H.cacheFake(), feed = H.vendorStub();
const PLANNER = PLAN_SYSTEM.split("\n")[0], U = W.universe();
const READ = "@cf/deepseek-ai/deepseek-v4.1-flash-1017", ASK = "@cf/zai-org/glm-4.7-flash";
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let instance = 0;

async function world({ plan = [], hold = null, fail = null, empty = false, extra = {}, roster = true } = {}) {
  const f = H.fakeD1(), log = { plans: 0, asks: 0 }, at = W.NOW - 6e4;
  if (!empty) {
    f.put("universe", U, at);
    f.put("names", { v: 1, status: "ok", n: U.t.length, t: U.t, nm: U.t.map((t) => (t === A ? "Synthetic Works" : null)), lg: U.t.map(() => ""), d: U.t.map(() => W.DAY) }, at);
    f.put("card:" + A, W.card(), at);
    f.put("card-x:" + A, W.cardX(), at);
    f.put("card:" + B, W.card(B, { S: 88.2, seed: 23 }), at);
    f.put("board:long", W.board("long"), at);
    f.put("board:short", W.board("short"), at);
    f.put("events", W.events(), at);
    f.live("live:strips", W.strips(U), W.NOW - 3e4, W.TODAY);
    f.live("live:alerts", W.alerts({ u: U }), W.NOW - 3e4, W.TODAY);
    f.live("live:market", W.market(), W.NOW - 3e4, W.TODAY);
  }
  f.put("brief", { v: 1, sessionDate: W.DAY, generatedAt: W.BUILT, facts: [], silences: { pending: [], unreadable: [], quiet: [], unavailable: [] } }, at);
  const usage = { prompt_tokens: 700, completion_tokens: 40 };
  const ai = { run: async (model, input) => {
    const sys = input.messages[0].content;
    if (sys.startsWith(PLANNER)) { log.plans++; if (hold) await hold; if (fail) throw fail; return { response: JSON.stringify({ tools: plan.map((o) => ({ ticker: "", right: "both", k: 2, side: "both", column: "chg", order: "high", sector: "all", days: 5, ...o })) }), usage }; }
    log.asks++;
    return { response: "{}", usage };
  } };
  const who = FIXTURE_ROSTER[0];
  const env = { DB: f.D1, SESSION_SECRET: H.SESSION_SECRET, UW_API_KEY: "test-key", UW_BASE: "https://uw.test", FLOWS_CREDENTIALS: JSON.stringify(roster ? { [who]: "x".repeat(43) } : {}), AI: guardAi(ai), FLOWS_ASK_TOOLS: "model", FLOWS_ASK_MODEL: ASK, FLOWS_ASK_FALLBACK_MODEL: "", FLOWS_ASK_NEURONS: "5500,36400", FLOWS_READ_MODEL: READ, FLOWS_READ_NEURONS: "1600,3200", FLOWS_READ_MODE: "off", FLOWS_NOW_READ: "rule", ...extra };
  const token = await signFlowsSession(who, H.SESSION_SECRET, 3600, sessionEpoch(env)), worker = (await import("../worker.js?steps=" + ++instance)).default, background = [];
  const post = (body, headers = {}) => worker.fetch(new Request("https://anilkaya.org/api/flows/ask", { method: "POST", headers: { cookie: FLOWS_COOKIE + "=" + token, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }), env, { waitUntil: (p) => background.push(Promise.resolve(p).catch(() => {})) });
  return { f, log, env, post, steps: (body) => post(body, { Accept: "application/x-ndjson, application/json;q=0.9" }), settle: () => Promise.all(background) };
}

function reader(res) {
  const r = res.body.getReader(), dec = new TextDecoder();
  let rest = "", pending = null;
  const queue = [];
  return { async next(ms = 4000) {
    for (;;) {
      if (queue.length) return JSON.parse(queue.shift());
      pending = pending || r.read();
      const got = await Promise.race([pending, tick(ms).then(() => "late")]);
      if (got === "late") return "late";
      pending = null;
      if (got.done) return null;
      rest += dec.decode(got.value, { stream: true });
      const cut = rest.split("\n");
      rest = cut.pop();
      queue.push(...cut.filter((x) => x.trim()));
    }
  } };
}

const all = async (res) => { const r = reader(res), out = []; for (let o = await r.next(); o && o !== "late"; o = await r.next()) out.push(o); return out; };

const kinds = (o) => o.views.map((v) => v.kind);

{
  const w = await world();
  const res = await w.steps({ question: "Is " + A + " vol rich?", page: "overview" });
  eq(res.status, 200, "THE STEPS: the answer opens at once");
  ok(/^application\/x-ndjson/.test(res.headers.get("Content-Type")) && res.headers.get("Cache-Control") === "no-store", "as lines, never stored");
  ok(res.headers.get("X-Content-Type-Options") === "nosniff" || res.headers.get("x-content-type-options") === "nosniff", "with the site's own headers");
  const r = reader(res), read = await r.next(), first = await r.next();
  deep([read.step, read.row.line, read.row.whole], ["read", A + " \u00b7 implied volatility \u00b7 rich or cheap?", true], "THE ROW COMES FIRST, before a figure is read");
  deep([first.step, kinds(first), first.lead.length], ["views", ["vol", "smile", "name"], 1], "THEN THE INSTRUMENTS, with the line that answers the row");
  ok(/^[A-Z].*\.$/.test(first.second) && !first.lead[0].includes(first.second), "AND THE SECOND LINE WITH THE FIRST, in the same step (" + first.second + ")");
  const last = await r.next();
  deep([last.step, last.second, last.lead], ["answer", first.second, first.lead], "the body closes with the same two lines");
  ok(typeof last.views === "number" && last.views === first.views.length && !JSON.stringify(last).includes("\"figures\"") && !JSON.stringify([first, last]).includes("\"put\":["), "and neither the instruments a second time nor the places the lines were made from");
  eq(await r.next(), null, "and the line closes");
  await w.settle();
  deep([w.log.plans, w.log.asks, feed.calls.length], [0, 0, 0], "NO MODEL IS ASKED for a question the site reads whole, and the feed never");
  ok(first.views.every((v) => typeof v.title === "string" && v.at && v.session && Array.isArray(v.open)), "every instrument carries its title, its time and its way on");
}

for (const question of ["where is dealer gamma for " + A, "chance " + A + " finishes above 130 by jan 15", "compare " + A + " and " + B, A, "what is unusual today", "which sectors have the most bullish flow", "bullish board"]) {
  const w = await world(), steps = await all(await w.steps({ question })), answer = steps.pop(), first = steps[1];
  await w.settle();
  deep([w.log.plans, w.log.asks, answer.second], [0, 0, first.second], "\u201c" + question + "\u201d asks no model for its second line");
  ok(first.lead.length === 1 && first.second && first.second.split(" ").length <= 16, "and \u201c" + question + "\u201d has one: " + JSON.stringify([first.lead, first.second]));
}

{
  const w = await world({ extra: { AI_ASK: { limit: async () => { throw new Error("the limiter was asked"); } } } });
  const t0 = performance.now(), steps = await all(await w.steps({ question: "chance " + A + " finishes below 90 by jan 15", site: true })), ms = performance.now() - t0, answer = steps.pop();
  await w.settle();
  deep([w.log.plans, w.log.asks, answer.step, answer.site, typeof answer.second], [0, 0, "answer", true, "string"], "A PRESSED CHIP asks no model, spends no question and still has both lines (" + ms.toFixed(0) + " ms)");
  ok(steps[1].lead[0].includes("below 90"), "from the site's own rule: " + steps[1].lead[0]);
}

{
  const w = await world({ plan: [{ name: "odds", ticker: "EVIL", column: "price; drop", order: "sideways" }, { name: "rank", column: "si", order: "high", sector: "Energy" }] });
  const steps = await all(await w.steps({ question: "should i hedge " + A + " because of the war" })), drawn = steps.flatMap((s) => (s.step === "views" ? s.views.map((v) => v.id) : []));
  await w.settle();
  eq(w.log.plans, 1, "A QUESTION THE SITE CANNOT READ WHOLE asks the planner once");
  ok(drawn.length >= 1 && !JSON.stringify(steps).includes("EVIL"), "a name the model made up is never looked up nor printed (" + drawn.join(" ") + ")");
  ok(steps[0].row.clauses.some((c) => c.chips.some((x) => x.state === "unread")), "and the words not read are on the row");
}

for (const question of ["How is the market today?"]) {
  const w = await world({ plan: [{ name: "reports" }] });
  const steps = await all(await w.steps({ question, page: "overview" })), first = steps[1], tide = first.views[0], T = W.market().tide, end = T.net[T.net.length - 1];
  await w.settle();
  deep([first.step, kinds(first)[0], w.log.plans], ["views", "tide", 0], "THE MARKET ITSELF: " + question + " is answered with the tide first and no plan (" + kinds(first).join(" ") + ")");
  ok(tide.figures[0].value === end && tide.session === W.TODAY, "from the live row");
}

{
  const w = await world();
  const steps = await all(await w.steps({ question: "What is unusual in ZZQX?" })), answer = steps.pop();
  await w.settle();
  deep([w.log.plans, w.log.asks], [0, 0], "A NAME THE SITE DOES NOT COVER asks no model at all");
  deep([answer.stop.code, answer.stop.say, answer.views, answer.second], ["lost", "ZZQX is not a name the site holds.", 0, null], "it is said, and nothing is drawn in its place");
}

{
  const w = await world();
  const steps = await all(await w.steps({ question: "chance SPX finishes above 7000 by Friday" })), answer = steps.pop();
  await w.settle();
  deep([w.log.plans, w.log.asks, answer.stop.code, answer.second], [0, 0, "index", null], "AN INDEX LEVEL is refused before a model is asked, with no second line");
  ok(!JSON.stringify(steps).includes("\"kind\":\"odds\",\"title\""), "and no chance is drawn on the fund for it");
}

{
  const w = await world({ fail: new Error("secret-internal-host 10.0.0.7 refused") });
  const steps = await all(await w.steps({ question: "should i hedge " + A + " because of the war" })), answer = steps[steps.length - 1];
  await w.settle();
  deep([w.log.plans > 0, steps[1].step, steps[1].views.length > 0, answer.step, answer.second], [true, "views", true, "answer", steps[1].second], "A PLANNER THAT FAILS costs what it was to add, and neither the instruments nor the two lines");
  ok(!JSON.stringify(steps).includes("secret-internal"), "and nothing of the failure's inside is sent");
}

{
  let release;
  const held = new Promise((r) => { release = r; }), w = await world({ hold: held, plan: [{ name: "reports" }] });
  const res = await w.steps({ question: "should i hedge " + A + " because of the war" }), rd = reader(res), read = await rd.next(), first = await rd.next();
  deep([read.step, first.step, Boolean(first.second)], ["read", "views", true], "WHILE THE PLANNER THINKS both lines and the instruments are there");
  release();
  let last = null;
  for (let o = await rd.next(); o && o !== "late"; o = await rd.next()) last = o;
  await w.settle();
  deep([last.step, last.second], ["answer", first.second], "and what it adds changes neither");
}

{
  const w = await world({ empty: true });
  const steps = await all(await w.steps({ question: "What is unusual today?" })), answer = steps[steps.length - 1];
  eq(answer.step, "answer", "WITH NOTHING STORED the answer still closes");
  ok(answer.views === 0 && answer.tools.silences.length >= 1, "and says what could not be read");
}

{
  const w = await world({});
  const status = async (body, headers) => { const r = await w.post(body, headers); const t = await r.text(); return [r.status, JSON.parse(t).error.code]; };
  const nd = { Accept: "application/x-ndjson" };
  deep(await status("{", nd), [400, "bad_json"], "REFUSALS ARE PLAIN BODIES, not lines: a body that is no JSON");
  deep(await status({ question: "" }, nd), [400, "no_question"], "a question with nothing in it");
  deep(await status({ question: "x".repeat(9000) }, nd), [413, "payload_too_large"], "a question past the limit");
  deep((await status({ question: "x" }, { ...nd, "Content-Type": "text/plain" }))[0], 415, "a body that is not JSON by its type");
  deep((await status({ question: "x" }, { ...nd, "Sec-Fetch-Site": "cross-site", Origin: "https://example.com" }))[0], 403, "and a question sent from another site");
  eq(w.log.asks + w.log.plans, 0, "none of them reaches a model");
}

{
  const f = await world({ extra: { AI_ASK: { limit: async () => ({ success: false }) } } });
  const r = await f.steps({ question: "What is unusual today?" });
  deep([r.status, r.headers.get("Retry-After")], [429, "60"], "past ten questions a minute the limit is said, with when to ask again");
}

async function streamBattery(S) {
  const fails = [], check = (c, m) => { if (!c) fails.push(m); };
  const waits = [];
  let go;
  const gate = new Promise((r) => { go = r; });
  const res = S.stepStream(async (step) => { step({ views: [1] }); await gate; return { answer: "a" }; }, { ctx: { waitUntil: (p) => waits.push(p) } }), r = reader(res);
  const one = await r.next(500);
  check(one && one.step === "views" && one.views[0] === 1, "a step is sent when it is made");
  check((await r.next(60)) === "late", "and nothing is made up while waiting");
  go();
  const two = await r.next(500);
  check(two && two.step === "answer" && two.answer === "a", "the body closes it");
  check((await r.next(500)) === null, "and the stream ends");
  check(waits.length === 1, "the work is kept alive past the response");
  const bad = reader(S.stepStream(async () => { throw new Error("inside"); }, { onError: () => ({ code: "x", message: "Plain words." }) })), e = await bad.next(500);
  check(e && e.step === "error" && e.error.message === "Plain words." && !JSON.stringify(e).includes("inside"), "a failure is one plain line");
  check((await bad.next(500)) === null, "that ends the stream too");
  const gone = S.stepStream(async (step) => { for (let i = 0; i < 50; i++) { step({ i }); await tick(); } return {}; }, { ctx: { waitUntil: (p) => waits.push(p) } });
  await gone.body.cancel();
  const told = S.stepStream(async (step, signal) => { await new Promise((ok) => { if (signal.aborted) ok(); else signal.addEventListener("abort", ok, { once: true }); }); return {}; }, { ctx: { waitUntil: (p) => waits.push(p) } }), watch = waits[waits.length - 1];
  await told.body.cancel();
  check(await Promise.race([Promise.resolve(watch).then(() => true), tick(900).then(() => false)]), "a reader who leaves is told to the work, which stops");
  waits.pop();
  const left = await Promise.race([Promise.resolve(waits[waits.length - 1]).then(() => "ended", (x) => "threw " + x.message), tick(1500).then(() => "hung")]);
  check(left === "ended", "a reader who leaves stops nothing and breaks nothing (" + left + ")");
  return fails;
}
const CARDS = { cards: new Map([[A, { card: W.card(), cardX: W.cardX() }]]) };
async function lookBattery(S) {
  const fails = [], check = (c, m) => { if (!c) fails.push(m); };
  const ask = async (question, { plan = null, signal = null, page = null } = {}) => { const log = { n: 0, plans: 0, steps: 0 }, table = nameTable({ t: U.t, nm: U.t.map(() => null) }); const got = await S.lookUp({ question, page, read: readQuestion(question, { table, today: W.TODAY }), names: OPEN_TOOLS, signal, plan: plan ? async () => { log.plans++; return { plan }; } : null, step: () => { log.steps++; }, gather: async () => { log.n++; return { market: W.market(), universe: U, alerts: W.alerts({ u: U }), strips: W.strips(U), ...CARDS }; } }); return { ...log, by: got.by, ran: got.ran.map((r) => r.name), first: got.ran[0], lead: got.lead, views: got.views, silences: got.silences }; };
  const whole = await ask("is " + A + " vol rich", { plan: [{ name: "reports", days: 5 }] });
  check(whole.plans === 0 && whole.by === "site" && whole.ran[0] === "vol", "a question read whole asks no planner (" + JSON.stringify([whole.plans, whole.ran]) + ")");
  const part = await ask("is " + A + " vol rich after the zorbly", { plan: [{ name: "reports", days: 5 }] });
  check(part.plans === 1 && part.ran[0] === "vol", "one with a word not read asks it once, and leads with what was read");
  const wall = await ask("chance " + A + " touches its call wall"), lv = W.card().panels.levels.levels.find((x) => x.kind === "call_wall");
  check(wall.first.price === lv.px && wall.views[0].read.at === lv.px, "a wall is the level the card stores (" + JSON.stringify(wall.first) + ")");
  const short = W.board("short").rows[4].t, table = nameTable({ t: U.t.concat(short), nm: U.t.map(() => null).concat(null) }), onBoard = await S.lookUp({ question: "is " + short + " on the board", read: readQuestion("is " + short + " on the board", { table, today: W.TODAY }), names: OPEN_TOOLS, gather: async () => ({ universe: U, boards: new Map([["long", W.board("long")], ["short", W.board("short")]]) }) });
  check(onBoard.views[0] && onBoard.views[0].t === short && /number 5 of 26 on the Bearish board/.test(onBoard.lead[0] || "") && /not on the Bullish board/.test(onBoard.lead[1] || ""), "ON EITHER BOARD: the one that holds the name comes first, in the sentence and in the pictures (" + JSON.stringify([onBoard.views.map((v) => v.title + " " + v.t), onBoard.lead]) + ")");
  const two = await ask("is " + A + " vol rich and when does it report");
  check(two.lead.length === 2 && two.lead[0] !== two.lead[1], "two questions have two lines (" + JSON.stringify(two.lead) + ")");
  const docs = new Map([["card:" + A, W.card()], ["card-x:" + A, W.cardX()], ["card:" + B, W.card(B, { S: 88.2, seed: 23 })], ["universe", U]]), row = (id) => (docs.has(id) ? { payload: JSON.stringify(docs.get(id)) } : null), asked = [], store = { read: async (env, id) => row(id), readMany: async (env, ids) => new Map(ids.filter((id) => docs.has(id)).map((id) => [id, row(id)])), now: W.NOW };
  const load = (keys) => { asked.push(keys); return S.askToolData({}, keys, store); }, own = toolKeys([{ name: "vol", ticker: A }]), once = runTools([{ name: "vol", ticker: A }], await S.askToolData({}, own, store)).views[0];
  const late = await S.lookUp({ question: "compare " + B + " and " + A + " after the zorbly", read: readQuestion("compare " + B + " and " + A + " after the zorbly", { table: nameTable({ t: U.t, nm: U.t.map(() => null) }), today: W.TODAY }), names: OPEN_TOOLS, plan: async () => ({ plan: [{ name: "vol", ticker: A }] }), gather: load }), dear = late.views.find((v) => v.kind === "vol");
  check(asked.length === 2 && asked[1].every((k) => !asked[0].includes(k)), "a planned lookup reads only the rows the first did not (" + JSON.stringify(asked) + ")");
  check(once.tenors.length === W.cardX().cone.tenors.length && dear && JSON.stringify(dear.tenors) === JSON.stringify(once.tenors) && JSON.stringify(dear.figures) === JSON.stringify(once.figures), "and the name's card and its companion are one name again: every tenor and figure as when both are read at once (" + (dear ? dear.tenors.length : "none") + " of " + once.tenors.length + " tenors)");
  const shut = new AbortController();
  shut.abort();
  const gone = await ask("is " + A + " vol rich", { signal: shut.signal });
  check(gone.n === 0 && gone.steps === 0, "a reader who has left reads nothing (" + gone.n + ")");
  return fails;
}
deep(await lookBattery(LOOK), [], "THE LOOK-UP: the row leads, the planner only fills what was not read, walls are stored levels, two questions have two lines, and a reader who left is not read for");
checks += 7;
for (const [title, transforms] of [
  ["a planner asked for a question read whole", [["const whole = read.whole && own.calls.length > 0", "const whole = false && own.calls.length > 0"]]],
  ["a wall taken for another", [["levelsOf(card)[c.at]", "levelsOf(card).put"]]],
  ["a card that loses its companion on the second read", [["...byField(a, b, \"cards\")", "...joined(a, b, \"cards\")"]]],
  ["the second question's line dropped", [["answers(held(own.lead, data)).slice(0, 3)", "answers(held(own.lead, data)).slice(0, 1)"]]],
  ["the board that does not hold the name comes first", [["const two = calls.filter((c) => c.name === \"board\" && c.ticker && !c.lost);", "const two = [];"]]],
  ["work that goes on after the reader left", [["const pointed = Boolean(page && page.sel), gone = () => Boolean(signal && signal.aborted)", "const pointed = Boolean(page && page.sel), gone = () => false"]]],
]) ok((await lookBattery(await loadMutated("server/ask-tools.js", transforms))).length > 0, "PLANTED (the look-up): " + title + " must fail");

async function barBattery(S) {
  const fails = [], check = (c, m) => { if (!c) fails.push(m); }, table = nameTable({ t: [A], nm: [null] }), put = [{ p: A + ".px", v: 100, said: "100.00" }];
  const N = { kind: "name", t: A, session: W.DAY, line: "A line.", px: 100, chg: -0.03, sig: 0.02, closes: [110], levels: { call: 110, put: 95 }, report: null, span: null }, fact = { id: "tool:x", say: "x", put };
  const run = (question, o = {}) => all(S.askBar({ question, read: async () => ({ read: { ...readQuestion(question, { table, today: W.TODAY }), ...o } }), look: async (asked, { step }) => {
    step({ views: [N], facts: [fact], ran: [], silences: [], lead: ["A line."] });
    step({ views: [{ ...N, chg: 0.05, line: "Another line." }], facts: [], ran: [], silences: [] });
    return { lead: ["A line."], facts: [fact], ran: [], silences: [], by: "model", also: [] };
  }, onError: (e) => ({ message: e.message }) }));
  const steps = await run(A), [, one, two, last] = steps;
  if (steps.length !== 4) return ["the bar sends " + steps.length + " steps: " + JSON.stringify(steps[steps.length - 1]).slice(0, 200)];
  check(one.second === "That is 1.5 times its typical day of 2.00%.", "the first in the site's order stands under the first line (" + one.second + ")");
  check(two.second === one.second && last.second === one.second, "and what the planner adds later changes nothing of it (" + JSON.stringify([two.second, last.second]) + ")");
  check(!JSON.stringify(steps).includes("\"put\":[") && one.facts === undefined && last.facts.length === 1, "the places stay on the site");
  const stopped = await run(A, { stop: { code: "index", index: "SPX", fund: "SPY" } });
  check(stopped.every((o) => !o.second) && stopped[stopped.length - 1].stop.say.includes("SPY"), "a refusal has no second line");
  const heard = (await run(A + " and its walls")).pop();
  check(/walls/.test(heard.second), "and the question's own words are heard (" + heard.second + ")");
  return fails;
}
deep(await barBattery(BAR), [], "THE TWO LINES: the site's order, from what the first look-up brought, and none beside a refusal");
checks += 4;
for (const [title, transforms] of [
  ["a planned lookup changes a line already shown", [["if (o.lead && !asked.read.stop)", "if (!asked.read.stop)"], ["lead: o.lead, views", "lead: o.lead || [o.views[0].line], views"]]],
  ["the places sent to the reader", [["step: ({ facts, ...o }) => {", "step: (o) => { const { facts } = o;"]]],
  ["a second line beside a refusal", [["if (o.lead && !asked.read.stop)", "if (o.lead)"]]],
  ["the question unheard", [["followUps({ question, lead", "followUps({ lead"]]],
]) ok((await barBattery(await loadMutated("server/ask-bar.js", transforms))).length > 0, "PLANTED (the two lines): " + title + " must fail");

deep(await streamBattery(STREAM), [], "THE STREAM: one line a step as it is made, a plain line for a failure, and a reader may leave");
checks += 8;
for (const [title, transforms] of [
  ["the steps kept until the end", [["const body = await run((o) => { line({ step: \"views\", ...o }); }, gone.signal);", "const held = []; const body = await run((o) => { held.push(o); }, gone.signal); for (const o of held) line({ step: \"views\", ...o });"]]],
  ["the failure's own words sent", [["line({ step: \"error\", error: onError(error) });", "line({ step: \"error\", error: { message: error.message } });"]]],
  ["a reader's leaving kept from the work", [["gone.abort();", ""]]],
  ["a stream that never ends", [["await writer.close().catch(() => {});", ""]]],
  ["the work dropped with the response", [["if (ctx && typeof ctx.waitUntil === \"function\") ctx.waitUntil(work);", ""]]],
]) ok((await streamBattery(await loadMutated("server/stream.js", transforms))).length > 0, "PLANTED (the stream): " + title + " must fail");

deep(feed.calls.length, 0, "IN ALL OF THIS THE FEED WAS NEVER CALLED");
feed.restore();
cache.restore();
restoreClock();
console.log(`\u2713 flows-ask-steps: ${checks} checks; both lines leave with the instruments and ask no model, the refusals stand, and 15 planted wrong builds fail`);
process.exit(0);
