import assert from "node:assert/strict";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { killAll, loadJudge } from "./lib/judge-variant.mjs";
import { answerOf, digest, recorded, REPLIES } from "./lib/judge-recorded.mjs";
import { checkModelCalls, guardAi, modelCallFiles, modelCallReport } from "./lib/ai-guard.mjs";
import { moduleSource } from "./lib/source-scan.mjs";

let checks = 0;
const ok = (value, why) => { checks++; assert.ok(value, why); };
const eq = (a, b, why) => { checks++; assert.deepEqual(a, b, why); };

const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clone = (x) => JSON.parse(JSON.stringify(x));

const SECOND = "@cf/cloudflare/clef-2", FIRST = "@cf/cloudflare/clef-flash", TALK = "@cf/zai-org/glm-4.7-flash";
const JUDGE_ENV = Object.freeze({ FLOWS_JUDGE_MODEL: SECOND, FLOWS_JUDGE_NEURONS: "21818,0", FLOWS_JUDGE_FIRST_MODEL: FIRST, FLOWS_JUDGE_FIRST_NEURONS: "3455,0", FLOWS_ASK_MODEL: TALK, FLOWS_ASK_NEURONS: "5500,36400" });
const NOON = Date.UTC(2026, 11, 22, 15, 0, 0);

const SLACK = 0.02;
const isShare = (x) => typeof x === "number" && x >= 0 && x <= 1;

function plainlyRight(reply, questions) {
  const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  if (!obj(reply) || !obj(reply.answers)) return false;
  const ids = Object.keys(questions);
  if (Object.keys(reply.answers).sort().join("\n") !== [...ids].sort().join("\n")) return false;
  return ids.every((id) => {
    const q = questions[id], a = reply.answers[id];
    if (!obj(a) || a.type !== q.type || "confidence" in a && !isShare(a.confidence)) return false;
    if (q.type === "noul") return isShare(a.noul);
    const options = q.type === "choice" ? Object.keys(q.criteria) : q.criteria.map((_, i) => String(i));
    if (!obj(a.probabilities) || Object.keys(a.probabilities).sort().join("\n") !== [...options].sort().join("\n")) return false;
    const p = options.map((o) => a.probabilities[o]);
    if (!p.every(isShare) || Math.abs(p.reduce((s, x) => s + x, 0) - 1) > SLACK) return false;
    if (q.type === "choice") return typeof a.choice === "string" && options.includes(a.choice) && a.probabilities[a.choice] >= Math.max(...p) - SLACK;
    return typeof a.score === "number" && Math.abs(a.score - p.reduce((s, x, i) => s + i * x, 0)) <= SLACK * (p.length - 1);
  });
}

const yesNo = { state: { h1: "Fenwright raises its dividend" }, questions: { "h1.a": { type: "noul", instructions: "Is headline h1 about a dividend?" }, "h1.b": { type: "noul", instructions: "Is headline h1 about a merger?" } } };
const yesNoReply = { model: "clef-flash", answers: { "h1.a": { type: "noul", noul: 0.97, confidence: 0.97 }, "h1.b": { type: "noul", noul: 0.02, confidence: 0.98 } }, usage: { input_tokens: 220, output_tokens: 0 } };

const WRONG_NUMBERS = [NaN, Infinity, -Infinity, -0.001, 1.001, 2, "0.5", null, undefined, true, {}, [0.5]];

const MUTATIONS = {
  "an answer is missing": (r, _, pick) => { delete r.answers[pick.id]; },
  "an answer nobody asked for": (r) => { r.answers["h9.extra"] = { type: "noul", noul: 0.5 }; },
  "an answer under another name": (r, _, pick) => { r.answers[pick.id + "x"] = r.answers[pick.id]; delete r.answers[pick.id]; },
  "an answer that is only inherited": (r, _, pick) => { const a = r.answers[pick.id]; delete r.answers[pick.id]; r.answers.other = a; Object.setPrototypeOf(r.answers, { [pick.id]: a }); },
  "an answer of another kind": (r, _, pick) => { pick.a.type = { noul: "choice", choice: "score", score: "noul" }[pick.a.type]; },
  "an answer with no kind": (r, _, pick) => { delete pick.a.type; },
  "an answer that is no object": (r, _, pick, any) => { r.answers[pick.id] = [null, "yes", 0.9, [], true][Math.floor(any() * 5)]; },
  "a probability that is no share": (r, _, pick, any) => {
    const bad = WRONG_NUMBERS[Math.floor(any() * WRONG_NUMBERS.length)];
    if (pick.a.type === "noul") pick.a.noul = bad;
    else { const keys = Object.keys(pick.a.probabilities); pick.a.probabilities[keys[Math.floor(any() * keys.length)]] = bad; }
  },
  "a confidence that is no share": (r, _, pick, any) => { pick.a.confidence = [-0.1, 1.2, "high", NaN, null][Math.floor(any() * 5)]; },
  "an option is missing": (r, _, pick, any) => { const keys = Object.keys(pick.a.probabilities); delete pick.a.probabilities[keys[Math.floor(any() * keys.length)]]; },
  "an option nobody offered": (r, _, pick) => { pick.a.probabilities["SYZ999"] = 0; },
  "an option under another name": (r, _, pick, any) => { const keys = Object.keys(pick.a.probabilities), k = keys[Math.floor(any() * keys.length)]; pick.a.probabilities[k + " "] = pick.a.probabilities[k]; delete pick.a.probabilities[k]; },
  "an option that is only inherited": (r, _, pick) => { const p = pick.a.probabilities, k = Object.keys(p)[0], v = p[k]; delete p[k]; p.other = 0; Object.setPrototypeOf(p, { [k]: v }); },
  "options as a list": (r, _, pick) => { pick.a.probabilities = Object.values(pick.a.probabilities); },
  "a distribution that is short": (r, _, pick, any) => { const by = 0.5 + 0.47 * any(); for (const k of Object.keys(pick.a.probabilities)) pick.a.probabilities[k] *= by; if (pick.a.type === "score") pick.a.score *= by; },
  "a distribution that is over": (r, _, pick) => { const p = pick.a.probabilities, low = Object.keys(p).sort((a, b) => p[a] - p[b])[0]; p[low] = Math.min(1, p[low] + 0.05 + (1 - Object.values(p).reduce((s, x) => s + x, 0))); if (pick.a.type === "score") pick.a.score = Object.keys(p).reduce((s, k) => s + Number(k) * p[k], 0); },
  "a choice nobody offered": (r, _, pick, any) => { pick.a.choice = ["SYZ999", "", null, 3, "SUBJECT"][Math.floor(any() * 5)]; },
  "a choice that is not the likeliest": (r, _, pick) => { const p = pick.a.probabilities; pick.a.choice = Object.keys(p).sort((a, b) => p[a] - p[b])[0]; },
  "a score that is not its distribution's": (r, _, pick, any) => { const span = SLACK * (Object.keys(pick.a.probabilities).length - 1); pick.a.score += (any() < 0.5 ? -1 : 1) * span * (1.05 + 10 * any()); },
  "a score that is no number": (r, _, pick, any) => { pick.a.score = [NaN, Infinity, "2", null, undefined][Math.floor(any() * 5)]; },
  "answers that are no object": (r, _, pick, any) => { r.answers = [null, [], "none", 7, undefined][Math.floor(any() * 5)]; },
};

const NEEDS = {
  "an option is missing": ["choice", "score"], "an option nobody offered": ["choice", "score"], "an option under another name": ["choice", "score"],
  "an option that is only inherited": ["choice", "score"], "options as a list": ["choice", "score"], "a distribution that is short": ["choice", "score"],
  "a distribution that is over": ["choice", "score"], "a choice nobody offered": ["choice"], "a choice that is not the likeliest": ["choice"],
  "a score that is not its distribution's": ["score"], "a score that is no number": ["score"],
};

const clearly = (a) => { const p = Object.values(a.probabilities).sort((x, y) => y - x); return p[0] - p[p.length - 1] > SLACK * 1.5; };

function validator(M) {
  const { readDecision, readAnswer, decisionTokens } = M.decide;
  const real = recorded(M).list, any = seeded(20261222);
  ok(real.length === REPLIES.requests.filter((r) => r.step !== "alone").length && real.every((r) => digest(r.body) === r.digest), "the recorded answers are answers to the very questions the leaf asks today");
  ok(real.every((r) => r.said.ok && plainlyRight(r.reply, r.body.questions)), "every recorded reply of both models is read, and is right by the definition as well");
  const pool = [...real.map((r) => [r.body.questions, r.reply]), ...Array.from({ length: 60 }, () => [yesNo.questions, yesNoReply])];
  const names = Object.keys(MUTATIONS), tally = Object.fromEntries(names.map((n) => [n, 0]));
  const spots = pool.flatMap(([questions, reply]) => Object.keys(questions).map((id) => ({ questions, reply, id, type: questions[id].type })));
  const fits = Object.fromEntries(names.map((n) => [n, spots.filter((s) => (!NEEDS[n] || NEEDS[n].includes(s.type)) && (n !== "a choice that is not the likeliest" || clearly(s.reply.answers[s.id])))]));
  let made = 0;
  while (made < 2000) {
    const name = names[made % names.length], spot = fits[name][Math.floor(any() * fits[name].length)], questions = spot.questions, reply = clone(spot.reply), id = spot.id, a = reply.answers[id];
    MUTATIONS[name](reply, questions, { id, a }, any);
    let said = null;
    assert.doesNotThrow(() => { said = readDecision(reply, questions); }, name + ": a hostile reply never throws");
    checks++;
    assert.ok(said && said.ok === false && said.answers === undefined && ["shape", "questions", "answer"].includes(said.why), name + " is no answer: " + String(JSON.stringify(reply.answers && reply.answers[id])).slice(0, 200));
    tally[name]++;
    made++;
  }
  eq(made, 2000, "two thousand mutated replies");
  ok(names.every((n) => tally[n] >= 40), "each of the " + names.length + " ways to be wrong is tried at least forty times: " + JSON.stringify(tally));
  for (const junk of [null, undefined, "", "ok", 5, true, [], [{ answers: {} }], {}, { answers: null }, { error: "busy" }, { result: yesNoReply, success: true }]) eq(readDecision(junk, yesNo.questions).ok, false, "a reply that is " + JSON.stringify(junk) + " is no answer");

  let both = 0, one = 0;
  for (let i = 0; i < 3000; i++) {
    const [questions, whole] = pool[Math.floor(any() * pool.length)], reply = clone(whole), ids = Object.keys(questions), id = ids[Math.floor(any() * ids.length)], a = reply.answers[id];
    if (a.type === "noul") a.noul += (any() - 0.5) * 0.1;
    else {
      const p = a.probabilities, keys = Object.keys(p), k = keys[Math.floor(any() * keys.length)];
      p[k] = p[k] + (any() - 0.5) * 0.09;
      if (any() < 0.3) delete a.confidence;
      if (a.type === "choice" && any() < 0.3) a.choice = keys[Math.floor(any() * keys.length)];
      if (a.type === "score" && any() < 0.5) a.score += (any() - 0.5) * 0.16;
    }
    const want = plainlyRight(reply, questions);
    checks++;
    assert.equal(readDecision(reply, questions).ok, want, "near the line the reader agrees with the definition: " + JSON.stringify(a));
    if (want) both++; else one++;
  }
  ok(both > 400 && one > 400, "with both verdicts well represented: " + both + " right, " + one + " wrong");

  const q = { type: "choice", instructions: "Which?", criteria: { a: null, b: null, none: "neither" } };
  const read = readAnswer(q, { type: "choice", choice: "b", probabilities: { none: 0.1, b: 0.7, a: 0.2 } });
  eq(read, { type: "choice", pick: "b", top: 0.7, p: { a: 0.2, b: 0.7, none: 0.1 } }, "an answer is read by its options' names, whatever their order, and a confidence is not required");
  const score = readAnswer({ type: "score", instructions: "How much?", criteria: ["none", "some", "a lot"] }, { type: "score", score: 1.2, probabilities: { 0: 0.1, 1: 0.6, 2: 0.3 }, confidence: 0.6 });
  ok(score.type === "score" && Math.abs(score.mean - 1.2) < 1e-12 && score.p.join() === "0.1,0.6,0.3", "a score is its own distribution's mean, never the number the model wrote");
  eq([decisionTokens(yesNoReply), decisionTokens({}), decisionTokens({ usage: { input_tokens: 0 } }), decisionTokens({ usage: { input_tokens: 12.5 } }), decisionTokens({ usage: { input_tokens: "220" } }), decisionTokens(null)], [220, null, null, null, null, null], "tokens are a whole positive number or not known");
}

function requests(M) {
  const { requestFault, DECIDE } = M.decide, choice = (n) => ({ type: "choice", instructions: "Which?", criteria: Object.fromEntries(Array.from({ length: n }, (_, i) => ["o" + i, null])) });
  const many = (n) => ({ state: "x", questions: Object.fromEntries(Array.from({ length: n }, (_, i) => ["q" + i, { type: "noul", instructions: "Is it so?" }])) });
  eq(requestFault(yesNo), null, "a plain request is sent");
  eq([requestFault(many(64)), requestFault(many(65)), requestFault(many(0))], [null, "questions", "questions"], "one to sixty-four questions a request");
  const one = (q) => requestFault({ state: { a: 1 }, questions: { q } });
  eq([one(choice(2)), one(choice(DECIDE.options)), one(choice(1)), one(choice(DECIDE.options + 1))], [null, null, "criteria:q", "criteria:q"], "two options at least, and no more than the model takes");
  eq([one({ type: "score", instructions: "How?", criteria: ["a", "b"] }), one({ type: "score", instructions: "How?", criteria: ["a"] }), one({ type: "score", instructions: "How?", criteria: Array(11).fill("x") }), one({ type: "score", instructions: "How?", criteria: { a: 1 } })], [null, "criteria:q", "criteria:q", "criteria:q"], "a score has two to ten levels in a list");
  eq([one({ type: "noul", instructions: "" }), one({ type: "noul" }), one({ type: "pick", instructions: "Which?" }), one(null), one({ type: "choice", instructions: "Which?", criteria: { a: null, " ": null } })], ["instructions:q", "instructions:q", "type:q", "instructions:q", "criteria:q"], "a question with no words, of no kind or with a nameless option is never sent");
  eq([requestFault(null), requestFault({ questions: yesNo.questions }), requestFault({ state: "", questions: yesNo.questions }), requestFault({ state: "x" }), requestFault({ state: "x", questions: { "a b": { type: "noul", instructions: "Is it?" } } })], ["request", "state", "state", "questions", "id:a b"], "nor one with nothing to read or an id the model would not echo");
}

const metered = (M, env, f, at = () => NOON, part = undefined) => {
  let n = 0;
  return M.meter.createMeter(env, { part, now: at, id: () => "h" + String(++n).padStart(5, "0"), ensureFlowsTables: async () => {}, broken: () => false, fail: () => {} });
};

function brokerWorld(M, run, extra = {}, at = () => NOON) {
  const f = fakeD1({ latencyMs: 0 }), calls = [];
  const env = { ...JUDGE_ENV, DB: f.D1, ...extra };
  env.AI = { run: (model, input) => { calls.push({ model, input: clone(input) }); return run(model, input, calls.length); } };
  const meter = metered(M, env, f, at), failed = [];
  const deps = { ai: () => M.ai.cappedAi(env, meter), now: at, ensureFlowsTables: async () => {}, failed: (e, x) => failed.push([String(e.message), x]) };
  const rows = (sql) => f.db.prepare(sql).all().map((r) => ({ ...r }));
  return { f, env, calls, deps, failed, spend: () => rows("SELECT model, calls, exact, guessed, tokens_in, milli FROM flows_ai_meter ORDER BY model"), holds: () => rows("SELECT model, milli FROM flows_ai_hold"),
    outcomes: () => rows("SELECT surface, model, outcome, reason, n FROM flows_ai_outcome ORDER BY surface, outcome"), ring: () => rows("SELECT surface, model, reason, culprit FROM flows_ai_reject ORDER BY slot") };
}

const deciding = (M, w, request = yesNo, more = {}) => M.calls.aiDecide(w.env, w.deps, { surface: "judge", model: FIRST, request, ...more });

async function broker(M) {
  {
    const w = brokerWorld(M, async () => yesNoReply), said = await deciding(M, w);
    ok(said.ok && said.answers["h1.a"].p === 0.97 && said.model === FIRST && said.tokens === 220, "an answer comes back read");
    eq(w.calls, [{ model: FIRST, input: { model: "clef-flash", state: yesNo.state, questions: yesNo.questions } }], "one call, with the state and the questions and nothing else");
    eq(w.spend(), [{ model: FIRST, calls: 1, exact: 0, guessed: 0, tokens_in: 220, milli: Math.ceil(220 * 3455 / 1000) }], "charged for its tokens at the model's own rate");
    eq([w.holds(), w.outcomes(), w.ring()], [[], [{ surface: "judge", model: FIRST, outcome: "clean", reason: "", n: 1 }], []], "the hold is gone and one outcome is counted under its surface");
    await M.calls.aiDecide(w.env, w.deps, { surface: "why", model: SECOND, request: yesNo });
    eq(w.spend().find((r) => r.model === SECOND).milli, Math.ceil(220 * 21818 / 1000), "the larger model at its own");
  }
  {
    const w = brokerWorld(M, async () => ({ ...yesNoReply, answers: { "h1.a": yesNoReply.answers["h1.a"] } })), said = await deciding(M, w);
    eq([said.ok, said.why, said.answers, w.calls.length], [false, "unshaped", null, 1], "a reply that is not an answer is no answer, and is not asked again");
    eq([w.spend()[0].tokens_in, w.outcomes(), w.ring()], [220, [{ surface: "judge", model: FIRST, outcome: "unparsable", reason: "questions", n: 1 }], [{ surface: "judge", model: FIRST, reason: "unparsable:questions", culprit: "questions" }]], "its tokens were spent, so they are charged, and what was wrong is kept");
  }
  for (const [message, why, outcome] of [["3040: Capacity temporarily exceeded", "capacity", "capacity"], ["3036: daily free allocation", "allowance", "allowance"], ["socket hang up", "unreachable", "unreachable"]]) {
    const w = brokerWorld(M, async () => { throw new Error(message); }), said = await deciding(M, w);
    eq([said.ok, said.why, w.calls.length, w.spend(), w.holds(), w.outcomes()[0].outcome], [false, why, 1, [], [], outcome], "a model that is down (" + why + ") is asked once, charged nothing and holds nothing");
  }
  {
    const w = brokerWorld(M, async () => yesNoReply), said = await deciding(M, w, { state: "x", questions: {} });
    eq([said.ok, said.why, w.calls.length, w.f.trips.length, w.outcomes()[0].outcome], [false, "request", 0, 1, "refused"], "a request that is not one is never sent and never held for");
  }
  {
    let answer = null, keptWork = [], timers = [];
    const w = brokerWorld(M, () => new Promise((yes) => { answer = () => yes(yesNoReply); }));
    const pending = M.ai.decide(w.deps.ai(), FIRST, yesNo, { deadlineMs: 4000, keep: (p) => keptWork.push(p), setTimer: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearTimer: () => { timers.cleared = true; } });
    while (answer === null) await new Promise((r) => setTimeout(r, 1));
    eq(timers.map((t) => t[1]), [4000], "the deadline is the one asked for");
    timers[0][0]();
    const said = await pending;
    eq([said.ok, said.why, w.spend().length, w.holds().length, keptWork.length], [false, "late", 0, 1, 1], "a model that is late is no answer; its hold stands and the call is kept alive");
    answer();
    await keptWork[0];
    eq([w.spend(), w.holds()], [[{ model: FIRST, calls: 1, exact: 0, guessed: 0, tokens_in: 220, milli: Math.ceil(220 * 3455 / 1000) }], []], "and when it does answer, what it cost is charged");
    const quick = brokerWorld(M, async () => yesNoReply), stopped = [];
    await M.ai.decide(quick.deps.ai(), FIRST, yesNo, { setTimer: () => 7, clearTimer: (t) => stopped.push(t) });
    eq(stopped, [7], "an answer in time stops the clock");
  }
  {
    const silent = brokerWorld(M, async () => ({ answers: yesNoReply.answers }));
    await deciding(M, silent);
    const row = silent.spend()[0];
    ok(row.guessed === 1 && row.tokens_in >= 220, "a reply with no usage is charged a guess that is not low, and marked as one: " + row.tokens_in);
    const stranger = brokerWorld(M, async () => yesNoReply, { FLOWS_JUDGE_FIRST_NEURONS: "" });
    await deciding(M, stranger);
    eq(stranger.spend()[0].milli, Math.ceil(220 * M.ai.AI_WORST_RATES.inPerM / 1000), "a model with no stated rate is charged at the dearest on the plan");
  }
}

function prices(M) {
  const list = recorded(M).list.filter((r) => !r.cut), env = { ...JUDGE_ENV };
  let least = Infinity, most = 0, low = Infinity;
  for (const r of list) {
    const model = r.m === "clef-2" ? SECOND : FIRST, body = M.ai.decisionInput(model, r.body), actual = r.tokens * (r.m === "clef-2" ? 21818 : 3455) / 1000;
    const times = M.ai.holdMilli(env, model, body) / actual, guess = M.ai.usageOf({ answers: r.reply.answers }, body).prompt_tokens / r.tokens;
    least = Math.min(least, times);
    most = Math.max(most, times);
    low = Math.min(low, guess);
    checks++;
    assert.ok(times >= 1, "what is held covers what a recorded request cost: " + times.toFixed(2) + " on " + r.step);
    assert.ok(guess >= 1, "and a charge guessed for want of a usage is never low: " + guess.toFixed(2) + " on " + r.step);
  }
  eq(list.length, 124, "the requests that still hold every headline they were asked with are the ones a cost is read from");
  ok(most < 6, "a hold is " + least.toFixed(2) + " to " + most.toFixed(2) + " times the charge, so it does not eat the share; the guess is " + low.toFixed(2) + " times at the least");
  eq(M.ai.usageOf(yesNoReply, M.ai.decisionInput(FIRST, yesNo)), { prompt_tokens: 220, completion_tokens: 0 }, "a usage that is told is used as told");
}

async function shares(M) {
  const cap = 1000, w = brokerWorld(M, async () => yesNoReply, { FLOWS_AI_DAILY_CAP_NEURONS: String(cap) });
  const share = M.ai.decisionShare(w.env, FIRST);
  eq([share, M.ai.decisionShare(w.env, TALK), M.ai.decisionShare({}, FIRST)], [{ models: [FIRST, SECOND], capMilli: 250000, capCalls: 1000 }, null, null], "the two decision models share a quarter of the day's neurons and forty in a hundred of its calls; no other model has a share");
  const put = (model, milli, calls = 1) => w.f.db.prepare("INSERT INTO flows_ai_meter (day, model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli) VALUES ('2026-12-22', ?, ?, 0, 0, 0, 0, 0, ?)").run(model, calls, milli);
  put(SECOND, 249999);
  const spent = await deciding(M, w);
  eq([spent.ok, spent.why, w.calls.length], [false, "budget", 0], "one model's spend uses up the other's share");
  const talk = M.ai.cappedAi(w.env, metered(M, w.env, w.f));
  await talk.run(TALK, { messages: [{ role: "user", content: "x" }], max_tokens: 20 });
  eq(w.calls.map((c) => c.model), [TALK], "and leaves the rest of the day to every other model");
  const told = await metered(M, w.env, w.f).reserve({ model: FIRST, milli: 5000, capMilli: cap * 1000, capCalls: 2500, share });
  eq(told, { ok: false, reason: M.meter.AI_SHARE_SPENT }, "the refusal says whose share is spent");
  const line = async (milli, part) => { const x = brokerWorld(M, async () => yesNoReply); x.f.db.prepare("INSERT INTO flows_ai_meter (day, model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli) VALUES ('2026-12-22', ?, 1, 0, 0, 0, 0, 0, ?)").run(SECOND, milli); return (await metered(M, x.env, x.f, () => NOON, part).reserve({ model: FIRST, milli: 1000, capMilli: cap * 1000, capCalls: 2500, share })).ok; };
  eq([await line(149000, M.ai.AI_JUDGE_SHARE), await line(149001, M.ai.AI_JUDGE_SHARE), await line(149001), await line(249000), await line(249001), await line(249001, 0.9)], [true, false, true, true, false, false], "the judge's own firings stop at fifteen in a hundred, to the thousandth of a neuron; the readers of the Neuron's prose have the rest, and no part of it is wider than the share");

  const other = brokerWorld(M, async () => yesNoReply, { FLOWS_AI_DAILY_CAP_NEURONS: String(cap) });
  other.f.db.prepare("INSERT INTO flows_ai_meter (day, model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli) VALUES ('2026-12-22', ?, 1, 0, 0, 0, 0, 0, ?)").run(TALK, cap * 1000);
  eq([(await deciding(M, other)).why, other.calls.length], ["budget", 0], "a day that is spent is spent for the judge too");

  const calls = brokerWorld(M, async () => yesNoReply, { FLOWS_AI_DAILY_CAP_CALLS: "10" });
  for (let i = 0; i < 6; i++) await deciding(M, calls);
  eq([calls.calls.length, calls.spend()[0].calls], [4, 4], "four of ten calls are the judge's");

  for (const seedRoom of [3, 7]) {
    const need = M.ai.holdMilli(JUDGE_ENV, FIRST, M.ai.decisionInput(FIRST, yesNo));
    const race = brokerWorld(M, () => new Promise(() => {}), { FLOWS_AI_DAILY_CAP_NEURONS: "100000" });
    const room = Math.floor(100000 * M.ai.AI_DECISION_SHARE) * 1000;
    race.f.db.prepare("INSERT INTO flows_ai_meter (day, model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli) VALUES ('2026-12-22', ?, 1, 0, 0, 0, 0, 0, ?)").run(SECOND, room - need * seedRoom);
    const ai = race.deps.ai(), all = Array.from({ length: 40 }, () => ai.run(FIRST, M.ai.decisionInput(FIRST, yesNo)).then(() => "ran", (e) => (String(e.message).startsWith(M.ai.AI_BUDGET_MARK) ? "refused" : "broke")));
    const first = await Promise.race([Promise.all(all.map((p) => Promise.race([p, new Promise((r) => setTimeout(() => r("in flight"), 400))])))]);
    eq([first.filter((x) => x === "in flight").length, first.filter((x) => x === "refused").length, race.calls.length], [seedRoom, 40 - seedRoom, seedRoom], "forty calls at once with room for " + seedRoom + " take " + seedRoom + " and no more");
  }
}

const GUARDED = [
  ["a page of the Worker runs a decision past the broker", "server/flows-mutant.js", 'import { decide, cappedAi } from "../shared/flows-ai.js";\nexport const g = (env, meter, m, r) => decide(cappedAi(env, meter), m, r);\n'],
  ["a decision is handed the raw binding", "server/ai.js", (s) => s.replace("decide(deps.ai(), model", "decide(env.AI, model")],
  ["a decision is asked with dependencies of its own", "worker.js", (s) => s.replace("aiDecide(env, aiDeps(env, deps.ai), { surface, model, request, keep })", "aiDecide(env, { ai: () => env.AI }, { surface, model, request, keep })")],
  ["the judge's capped binding has no meter", "worker.js", (s) => s.replace("cappedAi(env, aiMeter(env, AI_JUDGE_SHARE))", "cappedAi(env, null)")],
  ["the binding is run by a new function of the model module", "shared/flows-ai.js", (s) => s + "\nexport async function quick(ai, model, input) {\n  return ai.run(model, input);\n}\n"],
  ["the decision's model is called straight from the tick", "server/judge.js", (s) => s + "\nexport const direct = (env, m, x) => env.AI.run(m, x);\n"],
  ["the whole model module is taken and its decide called", "server/flows-mutant.js", 'import * as models from "../shared/flows-ai.js";\nexport const g = (env, m, r) => models.decide(models.cappedAi(env), m, r);\n'],
];

function guard() {
  const files = modelCallFiles(), read = (f) => moduleSource(f);
  eq(checkModelCalls(modelCallReport()), [], "every model call of the tree, a decision included, goes through the meter and the broker");
  ok(["server/judge.js", "server/second-read.js", "shared/flows-decide.js"].every((f) => files.includes(f)), "and the judge's modules are among the files read");
  for (const [why, file, change] of GUARDED) {
    const text = typeof change === "string" ? change : change(read(file));
    ok(text !== (files.includes(file) ? read(file) : ""), why + ": the planted source differs");
    const said = checkModelCalls(modelCallReport(files.includes(file) ? files : [...files, file], (f) => (f === file ? text : read(f))));
    ok(said.length > 0 && said.some((p) => p.includes(file.split("/").pop())), "GUARD: " + why + " is found: " + said.slice(0, 1).join(""));
  }
}

async function guardedRun(M) {
  const real = await import("../shared/flows-ai.js"), f = fakeD1({ latencyMs: 0 }), env = { ...JUDGE_ENV, DB: f.D1, AI: guardAi({ run: async () => yesNoReply }) };
  const said = await real.decide(real.cappedAi(env, metered(M, env, f)), FIRST, yesNo);
  ok(said.ok, "at run time the binding is reached from inside the meter");
  assert.throws(() => env.AI.run(FIRST, {}), /was run from outside cappedAi/, "and refuses anyone else");
  checks++;
}

const BATTERIES = { validator, requests, broker, prices, shares };

const PLANTS = [
  { name: "a distribution's sum is not checked", by: "validator", files: [["decide", ["return Math.abs(sum - 1) <= DECIDE.sumSlack ? out : null;", "return out;"]]] },
  { name: "the slack is ten times wider", by: "validator", files: [["decide", ["sumSlack: 0.02", "sumSlack: 0.2"]]] },
  { name: "a probability above one is taken", by: "validator", files: [["decide", ["p >= 0 && p <= 1", "p >= 0"]]] },
  { name: "a negative probability is taken", by: "validator", files: [["decide", ["p >= 0 && p <= 1", "p <= 1"]]] },
  { name: "an option nobody offered is let through", by: "validator", files: [["decide", ["if (keys.length !== options.length) return null;", ""]]] },
  { name: "an answer nobody asked for is let through", by: "validator", files: [["decide", ['if (given.length !== asked.length) return { ok: false, why: "questions", at: "" };', ""]]] },
  { name: "an inherited option counts as an answer", by: "validator", files: [["decide", ["!Object.hasOwn(given, o) || ", ""]]] },
  { name: "the choice need not be the likeliest", by: "validator", files: [["decide", ["if (at < 0 || p[at] < top - DECIDE.sumSlack) return null;", "if (at < 0) return null;"]]] },
  { name: "a choice outside the options is let through", by: "validator", files: [["decide", ["if (at < 0 || p[at] < top", "if (p[at] < top"]]] },
  { name: "the score is taken as the model wrote it", by: "validator", files: [["decide", ["return Math.abs(mean - a.score) <= DECIDE.sumSlack * (p.length - 1) ? { type: \"score\", mean, p } : null;", 'return { type: "score", mean: a.score, p };']]] },
  { name: "the kind of an answer is not checked", by: "validator", files: [["decide", ["if (!plain(a) || a.type !== q.type) return null;", "if (!plain(a)) return null;"]]] },
  { name: "a confidence is not checked", by: "validator", files: [["decide", ["if (a.confidence !== undefined && !share(a.confidence)) return null;", ""]]] },
  { name: "sixty-five questions are sent", by: "requests", files: [["decide", ["ids.length > DECIDE.questions", "ids.length > DECIDE.questions + 1"]]] },
  { name: "a choice of one is sent", by: "requests", files: [["decide", ["ids.length >= 2 && ids.length <= DECIDE.options", "ids.length >= 1 && ids.length <= DECIDE.options"]]] },
  { name: "an empty state is sent", by: "requests", files: [["decide", [' || request.state === "") return "state"', ') return "state"']]] },
  { name: "a failed call is asked again", by: "broker", files: [["ai", ["run = Promise.resolve(ai.run(model, decisionInput(model, request)));", "run = Promise.resolve(ai.run(model, decisionInput(model, request))).catch(() => ai.run(model, decisionInput(model, request)));"]]] },
  { name: "a late call is dropped", by: "broker", files: [["ai", ['if (typeof keep === "function") keep(settled);', ""]]] },
  { name: "the clock is never stopped", by: "broker", files: [["ai", ["if (timer !== null) clearTimer(timer);", ""]]] },
  { name: "a request is sent unchecked", by: "broker", files: [["ai", ["if (wrong !== null) return", "if (wrong === 0) return"]]] },
  { name: "a reply that is no answer passes as one", by: "broker", files: [["ai", ["return read.ok ? { ok: true, model, answers: read.answers", "return out ? { ok: true, model, answers: read.answers || {}"]]] },
  { name: "the judge is priced as a stranger", by: "broker", files: [["ai", ["if (judge !== undefined) return judge;", ""]]] },
  { name: "the two models' rates are swapped", by: "broker", files: [["ai", ["parseRates(env.FLOWS_JUDGE_NEURONS)", "parseRates(env.FLOWS_JUDGE_FIRST_NEURONS)"]]] },
  { name: "every decision is counted as clean", by: "broker", files: [["calls", ["const out = decisionOutcome(said);", 'const out = { outcome: "clean", reason: "" };']]] },
  { name: "what was wrong with a reply is not kept", by: "broker", files: [["calls", ['out.outcome === "unparsable" ? tokenOf(said.at) : ""', '""']]] },
  { name: "a guess for want of a usage is passed as exact", by: "broker", files: [["ai", ["completion_tokens: 0, estimated: true }", "completion_tokens: 0 }"]]] },
  { name: "what is held forgets the questions", by: "prices", files: [["ai", ["const tokens = decisionBytes(body) + AI_DECISION.holdTokens * n + AI_HOLD.overheadTokens;", "const tokens = decisionBytes(body) / 6;"]]] },
  { name: "the guess forgets the questions", by: "prices", files: [["ai", [" + AI_DECISION.guessTokens * (Object.keys(body.questions).length + 1)", ""]]] },
  { name: "the judge has no share", by: "shares", files: [["ai", ["share: decisionShare(env, model)", "share: null"]]] },
  { name: "the judge's own line is not held", by: "shares", files: [["meter", ["deps.part === undefined ? share.capMilli : ", ""], ["Math.min(share.capMilli, Math.floor(capMilli * deps.part))", "share.capMilli"]]] },
  { name: "each model has a share of its own", by: "shares", files: [["ai", ["models: [models.first, models.second]", "models: [model, model]"]]] },
  { name: "calls in flight do not count against the share", by: "shares", files: [["meter", ['"coalesce((SELECT sum(milli) FROM flows_ai_hold WHERE " + LIVE + " AND " + OWN + "), 0) <= ?13 AND " +', '"0 <= ?13 AND " +']]] },
  { name: "the share is not held to a count of calls", by: "shares", files: [["meter", ['" AND " + OWN + ") <= ?14"', '" AND " + OWN + ") <= ?14 + 100000"']]] },
];

const M = await loadJudge();
validator(M);
requests(M);
await broker(M);
prices(M);
await shares(M);
guard();
await guardedRun(M);
const right = checks;
eq(await killAll(PLANTS, BATTERIES), [], "every planted wrong build fails the check meant for it");
checks = right + PLANTS.length;

console.log(`✓ flows-decide: ${checks} checks — the decision broker: ${REPLIES.requests.filter((r) => r.step !== "alone").length} recorded replies of both models read and 2,000 mutated ones refused in ${Object.keys(MUTATIONS).length} ways without a throw, 3,000 near the line judged as the definition judges them, a request that is not one never sent, one call and no second, a late answer charged when it lands, tokens at each model's own rate, holds and guesses that cover every recorded request that is whole, the judge's share held with forty calls in flight, the binding guard over ${GUARDED.length} planted sources, and ${PLANTS.length} planted wrong builds`);
process.exit(0);
