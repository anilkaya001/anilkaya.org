import assert from "node:assert/strict";
import { FLOWS_COOKIE, sessionEpoch, signFlowsSession } from "../shared/flows-auth.js";
import { OPEN_TOOLS, PLAN_SYSTEM } from "../shared/flows-ask-tools.js";
import { readQuestion } from "../shared/flows-ask-parse.js";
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

async function world({ plan = [], say = () => "Noted.", hold = null, fail = null, empty = false, extra = {}, roster = true } = {}) {
  const f = H.fakeD1(), log = { plans: 0, asks: 0, prompts: [] }, at = W.NOW - 6e4;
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
    if (sys.startsWith(PLANNER)) { log.plans++; return { response: JSON.stringify({ tools: plan.map((o) => ({ ticker: "", right: "both", k: 2, side: "both", column: "chg", order: "high", sector: "all", days: 5, ...o })) }), usage }; }
    if (sys.startsWith("You answer questions")) { log.asks++; log.prompts.push(input.messages[1].content); if (hold) await hold; if (fail) throw fail; return { response: say(input.messages[1].content), usage }; }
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

{
  let release;
  const held = new Promise((r) => { release = r; }), w = await world({ hold: held, say: () => "The implied stood 11.7 points over what it realised." });
  const res = await w.steps({ question: "Is " + A + " vol rich?", page: "overview" });
  eq(res.status, 200, "THE TWO STEPS: the answer opens at once");
  ok(/^application\/x-ndjson/.test(res.headers.get("Content-Type")) && res.headers.get("Cache-Control") === "no-store", "as lines, never stored");
  ok(res.headers.get("X-Content-Type-Options") === "nosniff" || res.headers.get("x-content-type-options") === "nosniff", "with the site's own headers");
  const r = reader(res), first = await r.next();
  deep([first.step, first.views.map((v) => v.kind)], ["views", ["vol", "smile", "name"]], "THE INSTRUMENTS COME FIRST, before the model has written a word");
  eq(w.log.plans, 0, "and with no plan asked for: the site read the question whole");
  eq(await r.next(120), "late", "nothing follows while the model is thinking");
  release();
  const second = await r.next();
  deep([second.step, second.llm, second.answer], ["answer", true, "The implied stood 11.7 points over what it realised."], "THEN THE SENTENCE, once it has passed the guard");
  deep(second.views.map((v) => v.id), first.views.map((v) => v.id), "with the same instruments under the same names, so nothing is drawn twice");
  eq(await r.next(), null, "and the line closes");
  await w.settle();
  deep([w.log.plans, w.log.asks, feed.calls.length], [0, 1, 0], "one model call in all, and none to the feed");
  ok(w.log.prompts[0].includes("11.7 points over"), "the model was given the site's own figures");
  ok(first.views.every((v) => typeof v.title === "string" && v.at && v.session && Array.isArray(v.open)), "every instrument carries its title, its time and its way on");
}

{
  const w = await world({ say: () => "The implied stood 42 points over what it realised." });
  const [views, answer] = await all(await w.steps({ question: "Is " + A + " vol rich?" }));
  eq(views.views.length, 3, "THE GUARD STANDS: the instruments are drawn whatever the model says");
  deep([answer.llm, answer.guard && answer.guard.ok], [false, false], "a figure no fact states refuses the sentence");
  ok(!String(answer.answer).includes("42 points"), "and it is never printed");
}

{
  const w = await world({ say: () => "Noted." });
  const q = { question: "What is unusual today?" };
  const steps = await all(await w.steps(q)), plain = await (await w.post(q)).json(), last = steps[steps.length - 1];
  deep(last.views.map((v) => [v.id, v.title, v.line]), plain.views.map((v) => [v.id, v.title, v.line]), "ONE ANSWER, TWO WAYS TO READ IT: a reader that takes only one body gets the same instruments");
  deep([last.answer, last.facts.length, last.tools.ran.length], [plain.answer, plain.facts.length, plain.tools.ran.length], "the same words, facts and lookups");
  ok(plain.step === undefined, "in the body it always had");
}

{
  const w = await world({ plan: [{ name: "odds", ticker: "EVIL", column: "price; drop", order: "sideways" }, { name: "rank", column: "si", order: "high", sector: "Energy" }], say: () => "Noted." });
  const steps = await all(await w.steps({ question: "should i hedge " + A + " because of the war" })), kinds = steps.flatMap((s) => (s.step === "views" ? s.views.map((v) => v.id) : []));
  eq(w.log.plans, 1, "A QUESTION THE SITE CANNOT READ WHOLE asks the planner once");
  ok(kinds.length >= 1 && !JSON.stringify(steps).includes("EVIL"), "a name the model made up is never looked up nor printed (" + kinds.join(" ") + ")");
}

for (const question of ["How is the market today?", "What happened today, and what stood out?"]) {
  const w = await world({ plan: [{ name: "reports" }], say: () => "Noted." });
  const [first, last] = await all(await w.steps({ question, page: "overview" })), tide = first.views[0], T = W.market().tide, end = T.net[T.net.length - 1];
  await w.settle();
  deep([first.step, first.views.map((v) => v.kind)], ["views", ["tide", "sectors", "flagged", "moves"]], "THE MARKET ITSELF: " + question + " is answered with the tide, the sectors, the flagged windows and the moves");
  deep([w.log.plans, last.tools.ran.map((r) => r.name)], [0, ["tide", "sectors", "flagged", "moves"]], "with four lookups chosen the planner has nothing to add, so it is not asked");
  ok(tide.figures[0].value === end && tide.session === W.TODAY && w.log.prompts[0].includes("The market tide, net call premium less net put premium, stood at "), "the live row is the one read, and the model is told its figures");
}

{
  const w = await world({ say: () => "Never asked." });
  const steps = await all(await w.steps({ question: "What is unusual in ZZQX?" })), answer = steps[steps.length - 1];
  await w.settle();
  deep([w.log.plans, w.log.asks], [0, 0], "A NAME THE SITE DOES NOT COVER asks no model at all");
  deep([answer.lead, answer.views.length, answer.llm], ["ZZQX is not among the names the site covers.", 0, false], "it is said, and nothing is drawn in its place");
}

{
  const w = await world({ fail: new Error("secret-internal-host 10.0.0.7 refused") });
  const steps = await all(await w.steps({ question: "Is " + A + " vol rich?" })), answer = steps[steps.length - 1];
  await w.settle();
  deep([steps[0].step, steps[0].views.length, answer.step, answer.llm], ["views", 3, "answer", false], "A MODEL THAT FAILS costs the sentence and never the instruments");
  ok(!JSON.stringify(steps).includes("secret-internal"), "and nothing of the failure's inside is sent");
}

{
  const w = await world({ empty: true });
  const steps = await all(await w.steps({ question: "What is unusual today?" })), answer = steps[steps.length - 1];
  eq(answer.step, "answer", "WITH NOTHING STORED the answer still closes");
  ok(answer.views.length === 0 && answer.tools.silences.length >= 1, "and says what could not be read");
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
  const left = await Promise.race([Promise.resolve(waits[waits.length - 1]).then(() => "ended", (x) => "threw " + x.message), tick(1500).then(() => "hung")]);
  check(left === "ended", "a reader who leaves stops nothing and breaks nothing (" + left + ")");
  return fails;
}
async function lookBattery(S) {
  const fails = [], same = (a, b, m) => { try { assert.deepEqual(a, b); } catch { fails.push(m + " (got " + JSON.stringify(a) + ")"); } };
  const ask = async (question, plan) => { let n = 0; const got = await S.lookUp({ question, parsed: readQuestion(question, { today: W.TODAY }), names: OPEN_TOOLS, plan: async () => { n++; return { plan }; }, gather: async () => ({ market: W.market(), universe: U, alerts: W.alerts({ u: U }) }) }); return [n, got.by, got.ran.map((r) => r.name)]; };
  same(await ask("what happened today, and why", [{ name: "reports", days: 5 }]), [0, "site", ["tide", "sectors", "flagged", "moves"]], "four lookups leave the planner nothing to add");
  same(await ask("why did the tide turn", [{ name: "reports", days: 5 }]), [1, "model", ["tide", "sectors", "flagged", "reports"]], "three leave it one, so it is asked");
  same(await ask("why did the tide turn", [{ name: "sectors", sector: "Energy" }]), [1, "model", ["tide", "sectors", "flagged"]], "and the sectors are drawn once, whoever asks for them");
  return fails;
}
deep(await lookBattery(LOOK), [], "THE PLANNER is asked only when it can add something");
checks += 2;
ok((await lookBattery(await loadMutated("server/ask-tools.js", [["(parsed.whole === true || first.length >= PLAN.calls)", "(parsed.whole === true)"]]))).length > 0, "PLANTED (the lookups): a planner paid for a plan that is full must fail");

deep(await streamBattery(STREAM), [], "THE STREAM: one line a step as it is made, a plain line for a failure, and a reader may leave");
checks += 8;
for (const [title, transforms] of [
  ["the steps kept until the end", [["const body = await run((o) => { line({ step: \"views\", ...o }); });", "const held = []; const body = await run((o) => { held.push(o); }); for (const o of held) line({ step: \"views\", ...o });"]]],
  ["the failure's own words sent", [["line({ step: \"error\", error: onError(error) });", "line({ step: \"error\", error: { message: error.message } });"]]],
  ["a stream that never ends", [["await writer.close().catch(() => {});", ""]]],
  ["the work dropped with the response", [["if (ctx && typeof ctx.waitUntil === \"function\") ctx.waitUntil(work);", ""]]],
]) ok((await streamBattery(await loadMutated("server/stream.js", transforms))).length > 0, "PLANTED (the stream): " + title + " must fail");

deep(feed.calls.length, 0, "IN ALL OF THIS THE FEED WAS NEVER CALLED");
feed.restore();
cache.restore();
restoreClock();
console.log(`\u2713 flows-ask-steps: ${checks} checks; the instruments leave before the sentence, the guard and the refusals stand, a name that is not covered asks no model, and 5 planted wrong builds fail`);
process.exit(0);
