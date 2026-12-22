import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as F from "./dossier-fixtures.mjs";
import { cacheFake, client, fakeD1, shiftClock, vendorStub, SESSION_SECRET } from "./dossier-harness.mjs";
import { aiGuardStats, assertAiGuarded, guardAi } from "./lib/ai-guard.mjs";
import { killAll, loadJudge } from "./lib/judge-variant.mjs";
import { LABELS } from "./lib/judge-recorded.mjs";
import { FIRST, JUDGE_ENV, SECOND } from "./lib/judge-world.mjs";
import * as NIGHT_WORLD from "./lib/night-world.mjs";
import { count, moduleSource } from "./lib/source-scan.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import { guardAnswer, refusedTwice } from "../shared/flows-ask.js";
import * as R from "../shared/flows-reading.js";
import { proseOf } from "../shared/flows-reading-worker.js";

let checks = 0;
const ok = (value, why) => { checks++; assert.ok(value, why); };
const eq = (a, b, why) => { checks++; assert.deepEqual(a, b, why); };

const GOING = "The path of least resistance is higher.", DOING = "The calls are worth owning at this price.";
const ON = { ...JUDGE_ENV, FLOWS_GUARD: "on" };

const decision = (flags) => (input) => ({
  model: input.model, usage: { input_tokens: 142 * Object.keys(input.questions).length, output_tokens: 0 },
  answers: Object.fromEntries(Object.keys(input.questions).map((id) => {
    const does = flags(input.state[id]), p = { fact: 0.03, forecast: 0.03, advice: 0.03, [does || "fact"]: 0.94 };
    return [id, { type: "choice", choice: does || "fact", probabilities: p, confidence: 0.94 }];
  })),
});
const loose = (s) => (s.includes("least resistance") ? "forecast" : s.includes("worth owning") ? "advice" : null);

async function reader(M) {
  const { secondRead, guardOn, SECOND } = M.second, seen = [];
  const answer = decision(loose), ask = async (model, request) => { seen.push([model, Object.values(request.state)]); const r = M.decide.readDecision(answer({ model, ...request }), request.questions); return { ok: r.ok, answers: r.answers }; };
  const plain = Array.from({ length: 19 }, (_, i) => "Sentence number " + i + " states a figure.");
  const flagged = await secondRead(ON, [...plain, GOING, plain[0], DOING, "", null, "x".repeat(SECOND.CHARS + 1)], ask);
  eq([...flagged], [[GOING, "forecast"], [DOING, "advice"]], "a forecast and a piece of advice are named; nineteen plain sentences are not");
  eq([seen.map(([m, s]) => [m, s.length]), new Set(seen.flatMap(([, s]) => s)).size], [[[FIRST, 8], [FIRST, 8], [FIRST, 5]], 21], "each sentence is asked once, eight a call, of the small model");
  for (const env of [{ ...ON, FLOWS_JUDGE_FIRST_MODEL: "" }, null]) { const n = seen.length; checks++; assert.ok((await secondRead(env, [GOING], ask)).size === 0 && seen.length === n, "with no model nothing is asked and nothing is refused"); }
  const on = (value) => M.second.GUARDED.filter((s) => guardOn({ FLOWS_GUARD: value }, s));
  eq([on("on"), on("ask"), on("now, ask"), on("off"), on(""), on(undefined), on("yes"), on("why"), guardOn(null, "ask"), guardOn({ FLOWS_GUARD: "on" }, "judge")], [[...M.second.GUARDED], ["ask"], ["ask", "now"], [], [], [], [], [], false, false], "it is switched on for one surface at a time, or for all by the word on, and by nothing else");
  ok(/^FLOWS_GUARD = "off"$/m.test(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8")) && /^FLOWS_JUDGE = "owner"$/m.test(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8")), "it ships off, and the judge ships for the owner alone");
  let n = 0;
  const half = await secondRead(ON, [GOING, ...plain.slice(0, 7), DOING, ...plain.slice(7, 14)], async (model, request) => { if (++n === 1) throw new Error("busy"); return ask(model, request); });
  eq([...half], [[DOING, "advice"]], "a call that fails refuses nothing, and the other call still counts");
  eq([(await secondRead(ON, [GOING], async () => ({ ok: false, why: "late" }))).size, (await secondRead(ON, [GOING], async () => null)).size, (await secondRead(ON, [GOING], null)).size, (await secondRead(ON, [], ask)).size], [0, 0, 0, 0], "a model that does not answer changes nothing");
  const many = [];
  await secondRead(ON, Array.from({ length: 60 }, (_, i) => "Line " + i + "."), async (model, request) => { many.push(Object.keys(request.questions).length); return null; });
  eq(many, [8, 8, 8, 8, 8, 8], "six calls at the most");
}

function lists() {
  const bad = LABELS.prose.filter((p) => p.c !== "fine"), passes = bad.filter((p) => guardAnswer(p.s, [], { smallIntegers: false }).ok);
  ok(passes.length >= 38, "WHY IT IS THERE: of " + bad.length + " labelled forecasts and pieces of advice, " + passes.length + " pass the word lists of Ask");
  const verdict = guardAnswer("Net premium was positive.", []);
  const future = refusedTwice(verdict, new Map([[GOING, "forecast"]])), advice = refusedTwice(verdict, new Map([[DOING, "advice"]])), both = refusedTwice(verdict, new Map([[GOING, "forecast"], [DOING, "advice"]]));
  eq([future.ok, future.forecast, future.rejected, /claimed the future/.test(future.reason), /told the reader what to do/.test(future.reason)], [false, true, [GOING], true, false], "an answer refused for a forecast is refused as the lists refuse one");
  eq([/claimed the future/.test(advice.reason), /told the reader what to do/.test(advice.reason), both.rejected.length, /claimed the future.*told the reader/.test(both.reason)], [false, true, 2, true], "advice is called advice, never a claim about the future");
}

const T0 = "2026-12-08", iso = (x) => T0 + "T" + x + "Z", ms = (x) => Date.parse(iso(x));
const windowOf = (o) => ({ t: "SYX101", cp: "C", k: 130, exp: "2026-12-12", prem: 2000000, askPrem: 1500000, bidPrem: 300000, sweep: true, opening: true, spanStart: iso("14:31:00"), firstAt: iso("14:32:00"), oc: "A", ...o });
const FLAGGED = { v: 2, key: "live:alerts", session: T0, rows: [windowOf({}), windowOf({ t: "SYX202", cp: "P", prem: 900000, askPrem: 100000, bidPrem: 700000, oc: "B" })] };

const LEAVES = {
  now: { file: "shared/flows-neuron-now.js", vet: "vetNow", facts: (L) => L.nowFacts(FLAGGED, { fromMs: ms("14:30:00"), toMs: ms("14:35:00"), session: T0 }),
    first: "{{shortShare}} of the premium in {{stretch}} expires within the week.", rest: ["The largest window was {{big}}.", "It drew {{bigPremium}}.", "{{openingShare}} of it only opened positions."] },
  night: { file: "shared/flows-neuron-night.js", vet: "vetNight", facts: (L) => L.nightFacts(L.nightPicks(NIGHT_WORLD.LONG, NIGHT_WORLD.SHORT)[0], { session: NIGHT_WORLD.S, universe: NIGHT_WORLD.UNI }), ahead: "Shares have further to run.",
    first: "{{ticker}} ranks {{rank}} on {{board}}, with a score of {{score}}.", rest: ["In the session it moved {{moved}}.", "That was {{typical}} of its typical daily moves.", "Its implied volatility rank is {{ivRank}}."] },
  note: { file: "shared/flows-fall-note.js", vet: "vetNote", facts: (L) => L.noteFacts({ ck: "SYX101|c|2026-10-16", t: "SYX101", r: "c", e: "2026-10-16", first: Date.parse("2026-09-30T14:05:00Z"), last: Date.parse("2026-09-30T14:23:00Z"), n: 7, ct: 9400, pc: 312500000, ks: 3, top: 78, s: 89, sw: 2, strong: 3, flag: 4, nb: 0, na: null, nau: 0 },
    [{ id: "a", ck: "SYX101|c|2026-10-16", s: 78, pc: 90000000, k: 130, sp: 118.2, sz: 1800, oi: 300, vol: 4200, px: 5, om: 14.2, dl: 0.31, iv: 0.62, d: 16, rk: 1, c: [90, 70, 100, 40, 60] }], { ctx: { names: new Map([["SYX101", { ed: 40, mc: 52e9 }]]), session: "2026-09-29" }, session: "2026-09-30" }),
    first: "{{ticker}} {{right}} prints drew {{premium}} in {{prints}} prints.", rest: ["They used {{strikes}} strikes.", "The first was at {{first}}.", "The last was at {{last}}."] },
  debrief: { file: "shared/flows-fall-debrief.js", vet: "vetDebrief", facts: (L) => L.debriefFacts({ v: 1, session: "2026-12-04", clusters: [["SYX101", "c", 410000000], ["SYX202", "p", 120000000], ["SYX303", "c", 51000000]].map(([t, r, pc]) => ({ id: t + "|" + r + "|2026-12-18", t, r, e: "2026-12-18", s: 85, pc, n: 3, nb: 0, na: 34, z: 2.4, ivg: 6.1, sw: 1 })) }),
    first: "On {{day}} {{clusters}} drew {{premium}} across {{names}}.", rest: ["The money went to {{leaders}}.", "They were {{split}}.", "The day was {{day}}."] },
};

function leaf(name, L) {
  const { vet, facts, first, rest, ahead = GOING } = LEAVES[name], read = L[vet], f = facts(L), text = [first, ahead, ...rest].join(" ");
  const once = read(text, f);
  ok(once.ok && once.text.includes(ahead), name + ": today's word lists let the sentence through: " + JSON.stringify([once.ok, once.why, once.dropped]));
  eq(once.sentences.includes(rest[rest.length - 1]) && once.sentences.length === 5, true, name + ": every sentence that passed is offered to the second reader, the ones past the limit too: " + JSON.stringify([once.sentences, once.dropped]));
  const twice = read(text, f, { flagged: new Map([[ahead, "forecast"]]) });
  ok(twice.ok && !twice.text.includes(ahead) && twice.dropped.some((d) => d.why === "forecast" && ahead.startsWith(d.culprit)), name + ": flagged, it goes and the rest stands: " + JSON.stringify([twice.text, twice.dropped]));
  eq(read(text, f, { flagged: new Map() }), once, name + ": nothing flagged, nothing changes");
  const all = read(text, f, { flagged: new Map(once.sentences.map((s) => [s, "advice"])) });
  eq([all.ok, all.why], [false, "advice"], name + ": when every sentence is flagged the reply is refused and the site's own words stand");
}

const GOOD = {
  identity: { text: "Example Technologies Inc sells subscription software and cloud infrastructure to mid-sized enterprises, with revenue mostly from recurring contracts.", cites: ["identity.name", "identity.description"] },
  now: { text: "The last price is $127.40, +1.27% from the previous close. The return over 21 sessions is +6.30% and net option premium today is +$4.40M. The next earnings report is dated 2026-10-22, 15 sessions after the last close.", cites: ["price.last", "price.change", "price.r21", "flow.strip.net", "events.next", "events.sessions"] },
  drivers: [{ text: "Option flow leans to calls: bullish against bearish premium is +0.47. " + GOING, cites: ["flow.strip.lean"] }, { text: DOING, cites: ["flow.strip.lean"] }],
  tensions: [], unknown: [], tags: ["flow-led-calls"], watch: [],
};

let setBack = shiftClock();
const setNow = (at) => { setBack(); setBack = shiftClock(at); }, cache = cacheFake(), stub = vendorStub();
const TEXT = "@cf/zai-org/glm-4.7-flash", WORDS = { FLOWS_ASK_MODEL: TEXT, FLOWS_ASK_FALLBACK_MODEL: "", FLOWS_ASK_NEURONS: "5500,36400", FLOWS_READ_MODE: "on" };

const brain = (speak, flags = loose, support = () => 0.95) => {
  const asked = [], checked = [], said = decision(flags);
  const truth = (model, input) => {
    checked.push({ model, facts: Object.keys(input.state.facts).length, said: Object.values(input.questions).map((q) => /facts only: "([\s\S]*)" Is the statement/.exec(q.instructions)[1]) });
    return { model: input.model, usage: { input_tokens: 2000, output_tokens: 0 }, answers: Object.fromEntries(Object.entries(input.questions).map(([id, q]) => [id, { type: "noul", noul: support(q.instructions) }])) };
  };
  return { asked, checked, run: async (model, input) => {
    if (!input.questions) return speak(model, input);
    if (Object.values(input.questions).every((q) => q.type === "noul")) return truth(model, input);
    asked.push(...Object.values(input.state));
    return said(input);
  } };
};
const fresh = (seed = { live: false }) => { const f = fakeD1(); F.seed(f, seed); cache.clear(); stub.reset(); return f; };
const outcomes = (f, surface) => f.db.prepare("SELECT outcome, reason, sum(n) AS n FROM flows_ai_outcome WHERE surface = ? GROUP BY outcome, reason ORDER BY outcome").all(surface).map((r) => [r.outcome, r.reason, r.n]);
const fire = async (worker, env, cron, at) => { const work = []; await worker.scheduled({ cron, scheduledTime: at }, env, { waitUntil: (p) => work.push(Promise.resolve(p).catch(() => {})) }); for (let i = 0; i < work.length; i++) await work[i]; };

let instance = 0;
const real = async () => await import("../worker.js?second=" + (++instance));

async function live(load) {
  const worker = (await load()).default;
  const run = async (guard, flags) => {
    const f = fakeD1(), ai = brain(() => ({ response: "{{shortShare}} of the premium in {{stretch}} expires within the week. {{name1}} led with {{name1Premium}} of {{premium}}. " + GOING, usage: { prompt_tokens: 700, completion_tokens: 90 } }), flags);
    f.live("live:alerts", FLAGGED, ms("14:35:00"), T0);
    const env = { ...ON, ...WORDS, FLOWS_GUARD: guard, DB: f.D1, AI: guardAi(ai), FLOWS_READ_MODEL: TEXT, FLOWS_READ_NEURONS: "1600,3200", FLOWS_NOW_READ: "model", FLOWS_LIVE_MODE: "off", FLOWS_JUDGE: "off" };
    await fire(worker, env, "1-59/5 13-21 * * MON-FRI", ms("14:36:00"));
    return { f, ai, row: f.db.prepare("SELECT summary, llm, guard FROM flows_neuron WHERE scope = 'now'").get() };
  };
  const off = await run("off"), on = await run("on"), away = await run("on", () => { throw new Error("busy"); }), other = await run("ask,board"), mine = await run("now");
  eq([other.ai.asked.length, other.row.summary.includes(GOING), mine.ai.asked.length, mine.row.summary.includes(GOING)], [0, true, 3, false], "THE SWITCH NAMES ITS SURFACES: named for others the live read is untouched, named for itself it is read twice");
  ok(off.row.llm === 1 && off.row.summary.includes(GOING) && off.ai.asked.length === 0, "THE LIVE READ, switch off: the sentence is stored as it always would be");
  ok(on.row.llm === 1 && !on.row.summary.includes(GOING) && on.row.guard === "now:trimmed:1" && on.row.summary.startsWith("100% of the premium"), "switch on: the note loses it and stands (" + on.row.guard + ")");
  eq(on.ai.asked, ["100% of the premium in the first 5 minutes expires within the week.", "SYX101 led with $2.00M of $2.90M.", GOING], "the second reader sees the sentences as a reader would, figures filled in");
  eq([outcomes(on.f, "guard"), outcomes(away.f, "guard")[0][0], away.row.summary.includes(GOING)], [[["clean", "", 1]], "unreachable", true], "its call is counted under its own surface, and when it is away the note is what it would have been");
}

async function board(load) {
  const f = fresh(), reply = { text: "Net option premium today is +$4.40M." }, ai = brain(() => ({ response: reply.text, usage: { prompt_tokens: 300, completion_tokens: 30 } })), worker = (await load()).default;
  const env = { ...ON, ...WORDS, DB: f.D1, SESSION_SECRET, AI: guardAi(ai) };
  const brief = (text, at) => f.put("brief", { v: 1, sessionDate: F.SESSION, generatedAt: F.GENERATED, facts: [{ id: "note.premium", topic: ["note"], say: text, n: [text], source: "nightly:pulse", at: F.GENERATED, grade: 2 }], silences: { pending: [], unreadable: [], quiet: [], unavailable: [] } }, at);
  const stored = () => f.db.prepare("SELECT scope, text, llm, guard FROM flows_ai_summary ORDER BY scope").all().map((r) => [r.scope, r.llm, r.guard, r.text.includes(GOING)]);
  brief("Net option premium today is +$4.40M.", 1790380000000);
  setNow("2026-10-02T14:46:00.000Z");
  await fire(worker, env, "15,45 * * * *", Date.parse("2026-10-02T14:45:00.000Z"));
  eq([ai.asked, outcomes(f, "board")], [["Net option premium today is +$4.40M."], [["clean", "", 1]]], "THE BOARD SUMMARY is read twice and stands");
  reply.text = "Net option premium today is +$5.10M. " + GOING;
  brief("Net option premium today is +$5.10M.", 1790380900000);
  setNow("2026-10-02T15:20:00.000Z");
  await fire(worker, env, "15,45 * * * *", Date.parse("2026-10-02T15:15:00.000Z"));
  eq([outcomes(f, "board").find((x) => x[0] === "refused"), stored()], [["refused", "forecast", 1], [["board", 1, null, false], ["gen:board", 0, "forecast", false]]], "and one that looks ahead is refused as a forecast, the last clean summary still served");
  setNow(F.NOW_ISO);
}

async function ask(load) {
  const run = async (text, guard, spent = 0) => {
    setNow(F.NOW_ISO);
    const f = fresh(), ai = brain((model, input) => ({ response: /^You answer questions/.test(input.messages[0].content) ? text : "{}", usage: { prompt_tokens: 900, completion_tokens: 60 } }));
    f.put("brief", { v: 1, sessionDate: F.SESSION, generatedAt: F.GENERATED, facts: [], silences: { pending: [], unreadable: [], quiet: [], unavailable: [] } });
    if (spent) f.db.prepare("INSERT INTO flows_ai_meter (day, model, calls, exact, guessed, tokens_in, tokens_cached, tokens_out, milli) VALUES (?, ?, 1, 0, 0, 0, 0, 0, ?)").run(F.NOW_ISO.slice(0, 10), SECOND, spent * 1000);
    const get = await client(f.D1, { ...ON, ...WORDS, FLOWS_GUARD: guard, AI: ai }, undefined, await load());
    const res = await get("/api/flows/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "what does EXMP do", subject: F.T }) });
    await res.settle();
    return { ...res.body, status: res.res.status, asked: ai.asked, f };
  };
  const plain = "EXMP is in tonight's universe.", good = await run(plain, "on"), bad = await run(plain + " " + DOING, "on"), off = await run(plain + " " + DOING, "off");
  eq([good.status, good.llm, good.answer, good.asked], [200, true, plain, [plain]], "ASK: a clean answer is read twice and served");
  ok(bad.llm === false && !String(bad.answer).includes(DOING) && /told the reader what to do/.test(JSON.stringify(bad)), "one that gives advice is not served, and the reader is told why");
  eq(String(bad.note).split(". ")[0], "The generated wording was discarded: it told you what to do, and this page states what was measured and gives no advice", "in words that name advice, and not a claim about the market");
  eq(outcomes(bad.f, "ask").map(([o, r]) => [o, r]), [["refused", "advice"]], "counted as advice and not as a forecast");
  ok(off.llm === true && off.answer.includes(DOING) && off.asked.length === 0, "with the switch off it is served as today");
  const late = await run(plain + " " + DOING, "on", 4600), none = await run(plain + " " + DOING, "on", 7500);
  eq([late.llm, none.llm, none.asked.length, outcomes(none.f, "guard")], [false, true, 0, [["budget", "", 1]]], "it still reads when the judge has stopped for the day, and once the decisions' quarter is spent the answer is served as today");
}

async function reading(load) {
  const run = async (guard, support) => {
    setNow(F.NOW_ISO);
    const f = fresh({}), ai = brain((model, input) => ({ response: /^You are Neuron's stock reader/.test(input.messages[0].content) ? JSON.stringify(GOOD) : "{}", usage: { prompt_tokens: 5400, completion_tokens: 700 } }), loose, support);
    const get = await client(f.D1, { ...ON, ...WORDS, FLOWS_GUARD: guard, AI: ai }, undefined, await load());
    await (await get("/api/flows/dossier?t=" + F.T)).settle();
    for (const k of [...cache.store.keys()]) if (k.includes("/assembled/")) cache.store.delete(k);
    await (await get("/api/flows/summary?t=" + F.T)).settle();
    const row = f.db.prepare("SELECT ideas, llm FROM flows_neuron WHERE scope = ?").get("read:" + F.T);
    return { row, shape: row ? JSON.parse(row.ideas).shape : null, asked: ai.asked, checked: ai.checked, counted: outcomes(f, "truth") };
  };
  const off = await run("off"), on = await run("on");
  ok(off.row && off.row.llm === 1 && JSON.stringify(off.shape.sections.drivers).includes(GOING), "A NAME'S READING, switch off: both loose sentences pass the lists");
  ok(on.row && on.row.llm === 1, "switch on: the reading still stands");
  eq(on.shape.sections.drivers.map((d) => d.text), ["Option flow leans to calls: bullish against bearish premium is +0.47."], "the driver loses the sentence that looks ahead, and the one that is only advice goes whole");
  ok(on.asked.includes(GOING) && on.asked.includes(DOING) && on.asked.some((s) => s.startsWith("Example Technologies Inc sells")) && on.asked.length === new Set(on.asked).size, "every sentence of it was read, the company's own line too");
  eq([off.checked, on.checked.map((c) => [c.model, c.said.length, c.facts > 20, c.said.includes(GOING)]), on.counted], [[], [[SECOND, 4, true, false]], [["clean", "", 1]]], "ITS FIGURES: what is left is put once to the larger model beside the facts it cites, and counted under a surface of its own");
  eq([off.shape.checked, on.shape.checked], [null, { model: "Clef 2", sentences: 4, read: 4, removed: 0 }], "and the reading says so");
  const turned = await run("on", (q) => (q.includes("+6.30%") ? 0.1 : 0.95)), away = await run("on", () => { throw new Error("busy"); });
  ok(on.shape.sections.now.text.includes("+6.30%") && !turned.shape.sections.now.text.includes("+6.30%") && turned.shape.sections.now.text.startsWith("The last price is"), "a sentence its figures do not support is not printed, and its neighbours are");
  eq([away.row.llm, away.shape.sections.now.text === on.shape.sections.now.text, away.shape.checked, away.counted.map((x) => x[0])], [1, true, null, ["unreachable"]], "when that model is away the reading is what it would have been");
}

const BATTERIES = { reader };
const WORKERS = { live, board, ask, reading };

const PLANTS = [
  { name: "a call that fails refuses its sentences", by: "reader", files: [["second", ["} catch {}", '} catch { for (const s of part) flagged.set(s, "forecast"); }']]] },
  { name: "only the first eight are asked", by: "reader", files: [["second", ["MOST: 48", "MOST: 8"]]] },
  { name: "the larger model is asked", by: "reader", files: [["second", ["ask(models.first, guardAsk(part))", "ask(models.second, guardAsk(part))"]]] },
  { name: "it is on unless it is off", by: "reader", files: [["second", ['raw === "on" || ', 'raw !== "off" || ']]] },
  { name: "one surface switches them all on", by: "reader", files: [["second", [".includes(surface));", ".some((s) => GUARDED.includes(s)));"]]] },
  { name: "every sentence it reads is refused", by: "reader", files: [["second", ["if (x.refused) flagged.set", "flagged.set"]]] },
];

const WRONG = [
  { name: "the live read is not read twice", by: "live", with: [['await vetTwice(env, "now", FLOWS_NOW.vetNow, said.text, facts, FLOWS_NOW.fillNow)', "FLOWS_NOW.vetNow(said.text, facts)"]] },
  { name: "the second reader is shown the slots and not the figures", by: "live", with: [["first.sentences.map((s) => [fill(s, facts), s])", "first.sentences.map((s) => [s, s])"]] },
  { name: "the board summary is not read twice", by: "board", with: [['await answerTwice(env, "board", said.text, FLOWS_ASK.guardAnswer(said.text, facts, { smallIntegers: false }))', "FLOWS_ASK.guardAnswer(said.text, facts, { smallIntegers: false })"]] },
  { name: "an answer in Ask is not read twice", by: "ask", with: [['await answerTwice(env, "ask", generated, FLOWS_ASK.guardAnswer(generated, picked))', "FLOWS_ASK.guardAnswer(generated, picked)"]] },
  { name: "an answer refused for advice is said to have forecast the market", by: "ask", with: [['(guard.advice\n          ? "it told you what to do, and this page states what was measured and gives no advice."\n          : guard.forecast', "(guard.advice || guard.forecast"]] },
  { name: "the reading is not read twice", by: "reading", with: [["flag: (sentences) => flagSentences(env, sentences), decide:", "decide:"]] },
  { name: "the reading's figures are not checked", by: "reading", with: [[", decide: (request) => supports(env, request) }", " }"]] },
  { name: "the small model checks the figures", by: "reading", with: [['surface: "truth", model: models.second', 'surface: "truth", model: models.first']] },
];

const before = aiGuardStats().allowed, M = await loadJudge();
await reader(M);
lists();
for (const name of Object.keys(LEAVES)) leaf(name, await import("../" + LEAVES[name].file));
eq(proseOf({ identity: { text: "One. Two." }, now: { text: "Three." }, drivers: [{ text: "Four." }], tensions: [], watch: [{ text: "Five." }], unknown: [{ text: "Six." }] }), ["One.", "Two.", "Three.", "Four.", "Five."], "a reading gives its sentences, all but what it says is not known");
for (const name of Object.keys(WORKERS)) await WORKERS[name](real);
ok(aiGuardStats().allowed > before && assertAiGuarded({ minAllowed: 8 }) >= 8, "every call was made from inside the meter");
{
  const w = moduleSource("worker.js");
  eq([count(w, /await vetTwice\(env, /), count(w, /await answerTwice\(env, /), count(w, /FLOWS_(?:FALL_NOTE|FALL_DEBRIEF|NOW|NIGHT)\.vet\w+\(/), count(w, /FLOWS_ASK\.guardAnswer\(/), count(w, /guardAnswer\(kept\.summary, /)], [4, 4, 0, 5, 1], "the note, the debrief, the live read and the overnight read go through one door and four answers through another; the fifth check is of a summary already read twice when it was stored");
}
const right = checks, alive = await killAll(PLANTS, BATTERIES);
for (const p of WRONG) {
  let caught = null;
  try { await WORKERS[p.by](async () => await loadMutated("worker.js", p.with, { salt: ++instance })); } catch (error) { caught = error; }
  if (process.env.SHOW_KILLS) console.log("  " + p.name + " <- " + String(caught && caught.message).split("\n")[0].slice(0, 170));
  if (caught === null || caught.code !== "ERR_ASSERTION") alive.push(p.name + ": " + (caught ? "stopped by a crash: " + String(caught.message).slice(0, 160) : "no check failed"));
}
let leaves = 0;
for (const [name, { file }] of Object.entries(LEAVES)) for (const change of [[/flagged && flagged\.has\(s\) \? flaggedAs\(flagged, s\) : /, ""], [/sentences: kept\.map/, "sentences: chosen.map"]]) {
  const from = change[0].exec(moduleSource(file))[0];
  let caught = null;
  try { leaf(name, await loadMutated(file, [[from, change[1]]])); } catch (error) { caught = error; }
  leaves++;
  if (caught === null || caught.code !== "ERR_ASSERTION") alive.push(name + " with " + JSON.stringify(from) + " changed: " + (caught ? String(caught.message).slice(0, 160) : "no check failed"));
}
eq(alive, [], "every planted wrong build fails the check meant for it");
setBack();
checks = right + PLANTS.length + WRONG.length + leaves;
console.log(`✓ flows-second-read: ${checks} checks — a second reader for the Neuron's sentences: each asked once, eight a call, of the small model; a call that fails or a switch that is off changes nothing; the note, the debrief, the live and overnight reads lose the sentence, a reading loses it as a forecast, a summary and an answer in Ask fall back with the reason said; and ${PLANTS.length + WRONG.length + leaves} planted wrong builds`);
process.exit(0);
