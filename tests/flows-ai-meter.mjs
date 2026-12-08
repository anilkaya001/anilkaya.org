import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { loadMutated } from "./truth/mutants.mjs";
import { FLOWS_SCHEMA_SQL } from "../server/schema.js";

const MODEL = "@cf/deepseek-ai/deepseek-v4.1-flash-1017";
const CHEAP = "@cf/zai-org/glm-4.7-flash";
const ENV = { FLOWS_ASK_MODEL: CHEAP, FLOWS_ASK_NEURONS: "5500,36400", FLOWS_READ_MODEL: MODEL, FLOWS_READ_NEURONS: "27273,109091,545" };
const DAY_MS = 86400000;
const NOON = Date.UTC(2026, 11, 8, 12, 0, 0);

function d1({ latency = false } = {}) {
  const db = new DatabaseSync(":memory:");
  for (const sql of FLOWS_SCHEMA_SQL) db.exec(sql);
  const state = { trips: 0, failing: null, db };
  const tick = () => (latency ? new Promise((r) => setImmediate(r)) : Promise.resolve());
  const exec = (sql, args) => {
    if (state.failing && state.failing.test(sql)) throw new Error("store refused " + sql.slice(0, 30));
    const st = db.prepare(sql);
    if (/^\s*SELECT/i.test(sql)) return { results: st.all(...args).map((r) => ({ ...r })), meta: { changes: 0 } };
    const info = st.run(...args);
    return { results: [], meta: { changes: Number(info.changes) } };
  };
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    run: async () => { await tick(); state.trips++; return exec(sql, args); },
    first: async () => { await tick(); state.trips++; const r = exec(sql, args).results; return r.length ? r[0] : null; },
    all: async () => { await tick(); state.trips++; return exec(sql, args); },
  });
  state.D1 = {
    prepare: (sql) => stmt(sql),
    batch: async (list) => {
      await tick();
      state.trips++;
      db.exec("BEGIN");
      try {
        const out = list.map((s) => exec(s.sql, s.args));
        db.exec("COMMIT");
        return out;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return state;
}

function world(M, { latency = false, clock = () => NOON } = {}) {
  const store = d1({ latency });
  const latch = { broken: false, fails: [] };
  let n = 0;
  const env = { ...ENV, DB: store.D1 };
  const meter = M.createMeter(env, {
    now: clock,
    id: () => "h" + String(++n).padStart(4, "0"),
    ensureFlowsTables: async () => {},
    broken: () => latch.broken === true,
    fail: (error, at) => { if (latch.broken) return; latch.broken = true; latch.fails.push([String(error && error.message), at]); },
  });
  const holds = () => store.db.prepare("SELECT day, at, id, model, milli FROM flows_ai_hold ORDER BY at, id").all().map((r) => ({ ...r }));
  const meterRows = () => store.db.prepare("SELECT * FROM flows_ai_meter ORDER BY day, model").all().map((r) => ({ ...r }));
  return { store, env, meter, latch, holds, meterRows };
}

const bytes = (s) => new TextEncoder().encode(s).length;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALPHABET = ["a", "Z", " ", "7", ".", "\n", "é", "ş", "İ", "—", "€", "中", "🙂", "\u0000", "\""];

function text(r, n) {
  let out = "";
  for (let i = 0; i < n; i++) out += ALPHABET[Math.floor(r() * ALPHABET.length)];
  return out;
}

async function battery({ A, M }) {
  const failures = [];
  const check = (id, cond, why) => { if (!cond) failures.push(id + ": " + why); };
  let count = 0;
  const seen = () => count++;

  {
    seen();
    const reported = A.chargeOf(ENV, MODEL, { prompt_tokens: 6072, completion_tokens: 1063, prompt_tokens_details: { cached_tokens: 1024 }, neurons: 254.19491577148438 });
    check("charge", reported.source === "reported" && reported.milli === 254195 && reported.tokensCached === 1024,
      "a reply that reports its neurons is charged that figure to the milli-neuron " + JSON.stringify(reported));
    const rated = A.chargeOf(ENV, MODEL, { prompt_tokens: 6072, completion_tokens: 1063, prompt_tokens_details: { cached_tokens: 1024 } });
    const want = Math.ceil(((6072 - 1024) * 27273 + 1024 * 545 + 1063 * 109091) / 1e3);
    check("charge", rated.source === "rated" && rated.milli === want, "tokens alone are priced at the model's rates, cached input at its own rate: " + rated.milli + " against " + want);
    const unknown = A.chargeOf(ENV, "@cf/x/unpriced", { prompt_tokens: 1000, completion_tokens: 100 });
    check("charge", unknown.milli === Math.ceil((1000 * 27273 + 100 * 204805) / 1e3), "a model with no configured rate is priced at the dearest model on the plan");
    const guess = A.chargeOf(ENV, CHEAP, { prompt_tokens: 400, completion_tokens: 50, estimated: true, neurons: 1 });
    check("charge", guess.source === "estimated" && guess.milli === Math.ceil((400 * 5500 + 50 * 36400) / 1e3), "an estimate is priced at the rates and never takes a figure it carries");
    const junk = A.chargeOf(ENV, CHEAP, { prompt_tokens: -5, completion_tokens: "x", prompt_tokens_details: { cached_tokens: 9e9 } });
    check("charge", junk.milli === 0 && junk.tokensIn === 0 && junk.tokensCached === 0, "a negative, missing or oversized count is no tokens, never a negative charge");
  }

  {
    seen();
    const r = rng(7);
    let worst = Infinity;
    for (let i = 0; i < 400; i++) {
      const model = i % 3 === 0 ? MODEL : i % 3 === 1 ? CHEAP : "@cf/x/unpriced";
      const messages = [{ role: "system", content: text(r, Math.floor(r() * 3000)) }, { role: "user", content: text(r, Math.floor(r() * 9000)) }];
      const maxTokens = 1 + Math.floor(r() * 3000);
      const input = A.modelInput(model, messages, { maxTokens, temperature: 0.2, schema: i % 5 === 0 ? { name: "s", schema: { type: "object" } } : null });
      const hold = A.holdMilli(ENV, model, input);
      const promptTokens = messages.reduce((n, m) => n + bytes(m.content), 0) + 16 * messages.length;
      const own = A.modelRates(ENV, model) || A.AI_WORST_RATES;
      const inPerM = Math.max(own.inPerM, A.AI_WORST_RATES.inPerM);
      const outPerM = Math.max(own.outPerM, A.AI_WORST_RATES.outPerM);
      const most = Math.ceil((promptTokens * inPerM + maxTokens * outPerM) / 1e3);
      worst = Math.min(worst, hold - most);
    }
    check("bound", worst >= 0, "every hold covers the dearest the call can cost, a token for every byte it sends and every token it may write (least margin " + worst + " milli-neurons)");
  }

  {
    seen();
    const w = world(M);
    const ask = { model: MODEL, milli: 400000, capMilli: 1000000, capCalls: 100 };
    const a = await w.meter.reserve(ask);
    const b = await w.meter.reserve(ask);
    const c = await w.meter.reserve(ask);
    check("reserve", a.ok && b.ok && !c.ok, "two holds of 400 fit a cap of 1,000 and a third does not");
    check("reserve", typeof c.reason === "string" && /800 of 1,000 neurons spent or in flight/.test(c.reason) && /400/.test(c.reason),
      "and the refusal says what is spent or held and what the call might cost: " + c.reason);
    check("reserve", w.holds().length === 2, "a refused hold writes nothing");
    const calls = world(M);
    const one = { model: MODEL, milli: 1, capMilli: 1e9, capCalls: 3 };
    const got = [];
    for (let i = 0; i < 5; i++) got.push((await calls.meter.reserve(one)).ok);
    check("reserve", got.join() === "true,true,true,false,false", "the call cap counts the calls in flight: " + got.join());
  }

  {
    seen();
    const w = world(M, { latency: true });
    const H = 100000;
    const K = 7;
    const results = await Promise.all(Array.from({ length: 40 }, () => w.meter.reserve({ model: MODEL, milli: H, capMilli: K * H + H / 2, capCalls: 1000 })));
    const granted = results.filter((x) => x.ok).length;
    check("race", granted === K, "forty calls that start together are granted exactly the " + K + " that fit, not every one that read the same total (" + granted + ")");
    check("race", w.holds().reduce((n, h) => n + h.milli, 0) <= K * H + H / 2, "and the holds never pass the cap");
  }

  {
    seen();
    const w = world(M);
    const runs = [];
    const ai = { run: async (model, input) => { runs.push(model); return { response: "ok", usage: { prompt_tokens: 1000, completion_tokens: 200, prompt_tokens_details: { cached_tokens: 400 }, neurons: 38.25 } }; } };
    const capped = A.cappedAi({ ...w.env, AI: ai }, w.meter);
    const out = await capped.run(MODEL, A.modelInput(MODEL, [{ role: "user", content: "x" }], { maxTokens: 100 }));
    check("settle", out.response === "ok" && runs.length === 1, "the call runs once and its reply comes back as it was");
    const rows = w.meterRows();
    check("settle", rows.length === 1 && rows[0].day === "2026-12-08" && rows[0].model === MODEL && rows[0].calls === 1 && rows[0].exact === 1 &&
      rows[0].guessed === 0 && rows[0].tokens_in === 1000 && rows[0].tokens_cached === 400 && rows[0].tokens_out === 200 && rows[0].milli === 38250,
      "the meter holds the call at the figure it reported " + JSON.stringify(rows));
    check("settle", w.holds().length === 0, "and its hold is gone");
    const spend = M.spendFrom(w.env, "2026-12-08", await w.store.D1.batch(M.spendStatements(w.env, "2026-12-08", NOON)));
    check("settle", spend.neurons === 39 && spend.metered.calls === 1 && spend.metered.exact === 1 && spend.held.calls === 0 && spend.tokensCached === 400,
      "and the day's view reads 39 neurons, metered exactly " + JSON.stringify({ n: spend.neurons, m: spend.metered, h: spend.held }));
    const second = await capped.run(MODEL, A.modelInput(MODEL, [{ role: "user", content: "y" }], { maxTokens: 100 }));
    check("settle", second.response === "ok" && w.meterRows()[0].calls === 2 && w.meterRows()[0].milli === 76500, "a second call adds to the same row");
  }

  {
    seen();
    const w = world(M);
    const order = [];
    const meter = {
      reserve: async (x) => { order.push("reserve"); return w.meter.reserve(x); },
      settle: async (...x) => { order.push("settle"); return w.meter.settle(...x); },
      release: async (...x) => { order.push("release"); return w.meter.release(...x); },
    };
    const ai = { run: async () => { order.push("run"); return { response: "ok" }; } };
    await A.cappedAi({ ...w.env, AI: ai }, meter).run(CHEAP, A.modelInput(CHEAP, [{ role: "user", content: "x" }], { maxTokens: 10 }));
    check("order", order.join() === "reserve,run,settle", "a call is reserved, then run, then settled: " + order.join());
    const full = world(M);
    full.store.db.prepare("INSERT INTO flows_ai_meter (day, model, calls, milli) VALUES ('2026-12-08', 'x', 1, 30000000)").run();
    const ran = [];
    const refused = await A.cappedAi({ ...full.env, AI: { run: async () => { ran.push(1); return { response: "no" }; } } }, full.meter)
      .run(CHEAP, A.modelInput(CHEAP, [{ role: "user", content: "x" }], { maxTokens: 10 })).then(() => null, (e) => e);
    check("order", refused && refused.message.startsWith(A.AI_BUDGET_MARK) && ran.length === 0 && A.askFailure(refused).why === "budget",
      "a call the cap refuses never reaches the model and fails as the budget");
    const zero = world(M);
    const before = zero.store.trips;
    const off = await A.cappedAi({ ...zero.env, FLOWS_AI_DAILY_CAP_NEURONS: "0", AI: { run: async () => ({ response: "no" }) } }, zero.meter)
      .run(CHEAP, {}).then(() => null, (e) => e);
    check("order", off && /set to zero/.test(off.message) && zero.store.trips === before, "a cap of zero refuses before the store is asked");
  }

  {
    seen();
    const w = world(M);
    const ai = { run: async () => { throw new Error("AiError: 3040: capacity"); } };
    const thrown = await A.cappedAi({ ...w.env, AI: ai }, w.meter).run(CHEAP, A.modelInput(CHEAP, [{ role: "user", content: "x" }], { maxTokens: 10 })).then(() => null, (e) => e);
    check("release", thrown && /3040/.test(thrown.message), "the model's own error reaches the caller");
    check("release", w.holds().length === 0 && w.meterRows().length === 0, "and the hold of a call that was never billed is released, with nothing charged");
  }

  {
    seen();
    const w = world(M);
    w.store.failing = /^INSERT INTO flows_ai_meter /;
    const ai = { run: async () => ({ response: "ok", usage: { prompt_tokens: 10, completion_tokens: 10 } }) };
    const capped = A.cappedAi({ ...w.env, AI: ai }, w.meter);
    const first = await capped.run(CHEAP, A.modelInput(CHEAP, [{ role: "user", content: "x" }], { maxTokens: 10 }));
    check("latch", first.response === "ok", "a settlement that cannot be written does not take back the reply that was paid for");
    check("latch", w.latch.fails.length === 1 && w.latch.broken === true, "the failure is reported once and the instance stops asking");
    check("latch", w.holds().length === 1, "the call's hold stays, so its bound is still counted");
    w.store.failing = null;
    const trips = w.store.trips;
    const again = await capped.run(CHEAP, A.modelInput(CHEAP, [{ role: "user", content: "x" }], { maxTokens: 10 })).then(() => null, (e) => e);
    check("latch", again && again.message.endsWith(A.AI_SPEND_UNRECORDED) && A.askFailure(again).unread === true && w.store.trips === trips,
      "and the next call is refused as unrecorded without a trip to the store");
  }

  {
    seen();
    const w = world(M);
    const cap = 1000000;
    w.store.db.prepare("INSERT INTO flows_ai_hold (day, at, id, model, milli) VALUES ('2026-12-08', ?, 'old', 'x', ?)").run(NOON - A.AI_HOLD.ttlMs - 1, cap);
    const lapsed = await w.meter.reserve({ model: MODEL, milli: 1000, capMilli: cap, capCalls: 10 });
    check("lapse", lapsed.ok === true, "a hold older than its lapse is no longer counted");
    w.store.db.prepare("INSERT INTO flows_ai_hold (day, at, id, model, milli) VALUES ('2026-12-08', ?, 'young', 'x', ?)").run(NOON - A.AI_HOLD.ttlMs + 1, cap);
    const counted = await w.meter.reserve({ model: MODEL, milli: 1000, capMilli: cap, capCalls: 10 });
    check("lapse", counted.ok === false, "while one inside it is");
    const view = M.spendFrom(w.env, "2026-12-08", await w.store.D1.batch(M.spendStatements(w.env, "2026-12-08", NOON)));
    check("lapse", view.held && view.held.calls === 3 && view.held.lapsed === 1, "and the day's view names the lapsed hold apart " + JSON.stringify(view.held));
  }

  {
    seen();
    const w = world(M);
    w.store.db.prepare("INSERT INTO flows_ai_usage (day, calls, tokens_in, tokens_out) VALUES ('2026-12-08', 9, 10000, 1000)").run();
    const legacy = Math.ceil((10000 * 27273 + 1000 * 204805) / 1e3);
    const fits = await w.meter.reserve({ model: MODEL, milli: 1000, capMilli: legacy + 1000, capCalls: 100 });
    const over = await w.meter.reserve({ model: MODEL, milli: 1, capMilli: legacy + 1000, capCalls: 100 });
    check("legacy", fits.ok === true && over.ok === false, "spend recorded before the meter counts at the dearest rates, to the milli-neuron");
    const calls = world(M);
    calls.store.db.prepare("INSERT INTO flows_ai_usage (day, calls, tokens_in, tokens_out) VALUES ('2026-12-08', 9, 0, 0)").run();
    const tenth = await calls.meter.reserve({ model: MODEL, milli: 1, capMilli: 1e9, capCalls: 10 });
    const eleventh = await calls.meter.reserve({ model: MODEL, milli: 1, capMilli: 1e9, capCalls: 10 });
    check("legacy", tenth.ok === true && eleventh.ok === false, "and so do its calls");
    const view = A.spendShape(ENV, "d", 9, 10000, 1000, [{ model: CHEAP, calls: 9, tokensIn: 10000, tokensOut: 1000 }],
      [{ model: MODEL, calls: 2, exact: 1, guessed: 0, tokens_in: 50, tokens_cached: 0, tokens_out: 5, milli: 12345 }], null);
    check("legacy", view.neurons === Math.ceil((10000 * 5500 + 1000 * 36400 + 12345 * 1e3) / 1e6) && view.calls === 11 && view.byModel.length === 2,
      "the day's view adds the old spend at each model's rate to the metered milli-neurons " + view.neurons);
  }

  {
    seen();
    let now = Date.UTC(2026, 11, 8, 23, 59, 59, 900);
    const w = world(M, { clock: () => now });
    const ai = { run: async () => { now += 500; return { response: "ok", usage: { prompt_tokens: 5, completion_tokens: 5, neurons: 1 } }; } };
    await A.cappedAi({ ...w.env, AI: ai }, w.meter).run(MODEL, A.modelInput(MODEL, [{ role: "user", content: "x" }], { maxTokens: 10 }));
    const rows = w.meterRows();
    check("day", rows.length === 1 && rows[0].day === "2026-12-08" && w.holds().length === 0, "a call reserved before midnight settles into its own day " + JSON.stringify(rows.map((r) => r.day)));
  }

  {
    seen();
    const w = world(M);
    for (const [day, id] of [["2026-12-06", "a"], ["2026-12-07", "b"], ["2026-12-08", "c"]]) {
      w.store.db.prepare("INSERT INTO flows_ai_hold (day, at, id, model, milli) VALUES (?, ?, ?, 'x', 1)").run(day, Date.parse(day + "T12:00:00Z"), id);
    }
    const gone = await M.pruneAiHolds(w.env, NOON);
    check("prune", gone === 1 && w.holds().map((h) => h.id).join() === "b,c", "the 03:00 ET firing removes holds older than yesterday and keeps today's and yesterday's");
  }

  {
    seen();
    const unread = A.askFailure(new Error(A.AI_BUDGET_MARK + ": " + A.AI_SPEND_UNREAD));
    const unrecorded = A.askFailure(new Error(A.AI_BUDGET_MARK + ": " + A.AI_SPEND_UNRECORDED));
    const spent = A.askFailure(new Error(A.AI_BUDGET_MARK + ": 30,000 of 30,000 neurons spent or in flight"));
    check("unread", unread.unread === true && unrecorded.unread === true && spent.unread === false, "a store fault is named apart from a spent budget");
    const w = world(M);
    w.store.failing = /^INSERT INTO flows_ai_hold /;
    const ran = [];
    const failed = await A.cappedAi({ ...w.env, AI: { run: async () => { ran.push(1); return { response: "no" }; } } }, w.meter)
      .run(CHEAP, A.modelInput(CHEAP, [{ role: "user", content: "x" }], { maxTokens: 10 })).then(() => null, (e) => e);
    check("unread", failed && failed.message.endsWith(A.AI_SPEND_UNREAD) && ran.length === 0, "a reservation the store cannot take refuses the call");
  }

  return { failures, count };
}

const REAL = { A: await import("../shared/flows-ai.js"), M: await import("../server/ai-meter.js") };

const PLANTS = [
  { id: "hold-ignores-holds", file: "server/ai-meter.js", check: "race",
    transforms: [['"coalesce((SELECT sum(milli) FROM flows_ai_hold WHERE " + LIVE + "), 0) + " +', '"0 + " +']] },
  { id: "hold-ignores-legacy", file: "server/ai-meter.js", check: "legacy",
    transforms: [['"coalesce((SELECT CAST((tokens_in * ?7 + tokens_out * ?8 + 999) / 1000 AS INTEGER) FROM flows_ai_usage WHERE day = ?2), 0) <= ?9 AND " +', '"0 <= ?9 AND ?7 = ?7 AND ?8 = ?8 AND " +']] },
  { id: "lapse-ignored", file: "server/ai-meter.js", check: "lapse",
    transforms: [['const LIVE = "day = ?2 AND at > ?6";', 'const LIVE = "day = ?2 AND at > 0 AND ?6 = ?6";']] },
  { id: "calls-cap-ignored", file: "server/ai-meter.js", check: "reserve",
    transforms: [['"coalesce((SELECT calls FROM flows_ai_usage WHERE day = ?2), 0) <= ?10";', '"coalesce((SELECT calls FROM flows_ai_usage WHERE day = ?2), 0) <= ?10 + 1000000";']] },
  { id: "settle-keeps-hold", file: "server/ai-meter.js", check: "settle",
    transforms: [["          env.DB.prepare(DROP_HOLD_SQL).bind(hold.day, hold.at, hold.id),\n        ]);", "        ]);"]] },
  { id: "settle-wrong-day", file: "server/ai-meter.js", check: "day",
    transforms: [["env.DB.prepare(SETTLE_SQL).bind(hold.day,", "env.DB.prepare(SETTLE_SQL).bind(meterDay(deps.now()),"]] },
  { id: "no-latch", file: "server/ai-meter.js", check: "latch",
    transforms: [["      if (deps.broken()) return { ok: false, reason: AI_SPEND_UNRECORDED };\n", ""]] },
  { id: "release-keeps-hold", file: "server/ai-meter.js", check: "release",
    transforms: [["        await env.DB.prepare(DROP_HOLD_SQL).bind(hold.day, hold.at, hold.id).run();\n        return true;", "        return true;"]] },
  { id: "prune-today", file: "server/ai-meter.js", check: "prune",
    transforms: [['export const PRUNE_HOLDS_SQL = "DELETE FROM flows_ai_hold WHERE day < ?1";', 'export const PRUNE_HOLDS_SQL = "DELETE FROM flows_ai_hold WHERE day <= ?1";']] },
  { id: "run-before-reserve", file: "shared/flows-ai.js", check: "order",
    transforms: [["      let hold = null;\n      try {\n        hold = await meter.reserve(", "      await ai.run(model, input, options);\n      let hold = null;\n      try {\n        hold = await meter.reserve("]] },
  { id: "no-release", file: "shared/flows-ai.js", check: "release",
    transforms: [["        try { await meter.release(hold); } catch { }\n", ""]] },
  { id: "reported-ignored", file: "shared/flows-ai.js", check: "charge",
    transforms: [["  if (!guessed && Number.isFinite(u.neurons) && u.neurons >= 0) {", "  if (false) {"]] },
  { id: "cached-at-input", file: "shared/flows-ai.js", check: "charge",
    transforms: [["const cachedPerM = Number.isFinite(rates.cachedPerM) ? rates.cachedPerM : rates.inPerM;", "const cachedPerM = rates.inPerM;"]] },
  { id: "hold-by-characters", file: "shared/flows-ai.js", check: "bound",
    transforms: [["const utf8 = (text) => new TextEncoder().encode(text).length;", "const utf8 = (text) => Math.ceil(text.length / 3.7);"]] },
  { id: "hold-own-rates", file: "shared/flows-ai.js", check: "bound",
    transforms: [["  const outPerM = Math.max(AI_WORST_RATES.outPerM, own ? own.outPerM : 0);", "  const outPerM = own ? own.outPerM : AI_WORST_RATES.outPerM;"]] },
  { id: "unrecorded-is-spent", file: "shared/flows-ai.js", check: "unread",
    transforms: [["unread: text.endsWith(AI_SPEND_UNREAD) || text.endsWith(AI_SPEND_UNRECORDED),", "unread: text.endsWith(AI_SPEND_UNREAD),"]] },
];

const base = await battery(REAL);
assert.deepEqual(base.failures, [], "THE CORRECT BUILD PASSES EVERY CHECK:\n" + base.failures.join("\n"));
let killed = 0;
for (const p of PLANTS) {
  const mod = await loadMutated(p.file, p.transforms, { salt: killed + 1 });
  const set = p.file === "server/ai-meter.js" ? { A: REAL.A, M: mod } : { A: mod, M: REAL.M };
  const run = await battery(set);
  const caught = run.failures.filter((f) => f.startsWith(p.check + ":"));
  assert.ok(caught.length > 0, "PLANTED WRONG BUILD " + p.id + " must fail its check " + p.check + ", and failed: " + (run.failures.join(" | ") || "nothing"));
  killed++;
}
console.log("✓ flows-ai-meter: " + base.count + " batteries on the correct build — charges from reported neurons, rates with cached input and estimates; " +
  "holds that cover the dearest cost of 400 random prompts; reservations against the neuron and call caps; forty calls that start together granted exactly what fits; " +
  "settlement into the meter with the hold dropped; release on a model error; one failed settlement that stops the instance; lapsed holds; spend recorded before the meter; " +
  "midnight; the hold prune; store faults — and " + killed + " planted wrong builds that each fail their own check");
