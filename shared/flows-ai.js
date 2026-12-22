import { emitFailure } from "./flows-log.js";
import { formatFixed } from "./flows-display-round.js";
import { decisionTokens, readDecision, requestFault } from "./flows-decide.js";

export const RESET_SAID = "03:00 TRT (00:00 UTC)";

export const AI_CALL_EPOCH = 2;

export const AI_LENGTH_RETRY_MS = 60 * 60 * 1000;

const CHAT_COMPLETIONS_SCHEMA = /^@cf\/zai-org\//;
const REASONING_EFFORT = /^@cf\/deepseek-ai\/deepseek-v4/;

export const SCHEMA_MODELS = /^@cf\/deepseek-ai\/deepseek-v4/;

export function keepsSchema(model) {
  return typeof model === "string" && SCHEMA_MODELS.test(model);
}

function schemaFormat(model, schema) {
  if (!keepsSchema(model) || !schema || typeof schema !== "object" || typeof schema.name !== "string" || !schema.schema) return null;
  return { type: "json_schema", json_schema: { name: schema.name, schema: schema.schema, strict: true } };
}

export function modelInput(model, messages, { maxTokens, temperature, schema } = {}) {
  if (typeof model === "string" && CHAT_COMPLETIONS_SCHEMA.test(model)) {
    return {
      messages,
      max_completion_tokens: maxTokens,
      temperature,
      chat_template_kwargs: { enable_thinking: false },
    };
  }
  if (typeof model === "string" && REASONING_EFFORT.test(model)) {
    const format = schemaFormat(model, schema);
    return {
      messages,
      max_completion_tokens: maxTokens,
      temperature,
      reasoning_effort: "none",
      ...(format ? { response_format: format } : {}),
    };
  }
  return { messages, max_tokens: maxTokens, temperature };
}

const take = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

function unthink(text) {
  if (text === null) return { text: null, thought: false };
  const open = /^<think>/i.exec(text);
  if (!open) return { text, thought: false };
  const close = text.search(/<\/think>/i);
  if (close === -1) return { text: null, thought: true };
  return { text: take(text.slice(close + "</think>".length)), thought: true };
}

export function aiText(out) {
  if (!out || typeof out !== "object") return { text: null, finish: null, reasoned: false };
  const choice = Array.isArray(out.choices) && out.choices.length &&
    out.choices[0] && typeof out.choices[0] === "object" ? out.choices[0] : null;
  const message = choice && choice.message && typeof choice.message === "object" ? choice.message : null;
  const finish = choice && typeof choice.finish_reason === "string" ? choice.finish_reason
    : typeof out.finish_reason === "string" ? out.finish_reason : null;
  const raw = take(out.response) || (message && take(message.content)) || (choice && take(choice.text));
  const cut = unthink(raw);
  const reasoned = cut.thought ||
    Boolean(message && (take(message.reasoning_content) || take(message.reasoning))) ||
    Boolean(take(out.reasoning_content) || take(out.reasoning));
  return { text: cut.text, finish, reasoned };
}

export function askFailure(error) {
  const text = error && error.message ? String(error.message) : "";
  if (text.startsWith(AI_BUDGET_MARK)) {
    return { why: "budget", unread: text.endsWith(AI_SPEND_UNREAD) || text.endsWith(AI_SPEND_UNRECORDED),
      say: "The model budget this site allows itself for one day is spent. It resets at " +
        RESET_SAID + ". The readings below were measured by the pipeline and are unaffected." };
  }
  const code = /\b(3036|3040|5035|5006)\b/.exec(text);
  switch (code && code[1]) {
    case "3036": return { why: "allowance",
      say: "The free daily allowance for the model is spent for today. It resets at " +
        RESET_SAID + ". The readings below were measured by the pipeline and are unaffected." };
    case "3040": return { why: "capacity",
      say: "The model had no capacity for this question just now — nothing was spent, " +
        "and asking again shortly may work. The readings below are unaffected." };
    case "5035": return { why: "plan",
      say: "The model this site uses is no longer available on its plan, which is a " +
        "configuration fault here rather than a limit you reached. The readings below " +
        "were measured by the pipeline and are unaffected." };
    default: return { why: "unreachable",
      say: "The model could not be reached, and it did not say why. The readings below " +
        "were measured by the pipeline and are unaffected." };
  }
}

const envModel = (env, key) => {
  const m = env && typeof env[key] === "string" ? env[key].trim() : "";
  return m === "" ? null : m;
};

export function aiChain(env) {
  const primary = envModel(env, "FLOWS_ASK_MODEL");
  if (primary === null) return [];
  const fallback = envModel(env, "FLOWS_ASK_FALLBACK_MODEL");
  return fallback === null || fallback === primary ? [primary] : [primary, fallback];
}

export function readChain(env) {
  const read = envModel(env, "FLOWS_READ_MODEL");
  const ask = aiChain(env);
  if (read === null || !ask.length) return ask;
  return [read, ...ask.filter((m) => m !== read)].slice(0, 2);
}

export function judgeModels(env) {
  const second = envModel(env, "FLOWS_JUDGE_MODEL");
  const first = envModel(env, "FLOWS_JUDGE_FIRST_MODEL");
  return second === null || first === null ? null : { first, second };
}

const judgeRates = (env, model) => {
  if (model === envModel(env, "FLOWS_JUDGE_MODEL")) return parseRates(env.FLOWS_JUDGE_NEURONS);
  if (model === envModel(env, "FLOWS_JUDGE_FIRST_MODEL")) return parseRates(env.FLOWS_JUDGE_FIRST_NEURONS);
  return undefined;
};

const signatureOf = (chain) => {
  const joined = chain.join("|");
  let h = 5381;
  for (let i = 0; i < joined.length; i++) h = (((h << 5) + h) ^ joined.charCodeAt(i)) >>> 0;
  return "ai" + AI_CALL_EPOCH + "." + h.toString(36);
};

export function aiCallSignature(env) {
  return signatureOf(aiChain(env));
}

export function readCallSignature(env) {
  return signatureOf(readChain(env));
}

function parseRates(raw) {
  const parts = (typeof raw === "string" ? raw : "").split(",").map((x) => Number(x.trim()));
  if ((parts.length !== 2 && parts.length !== 3) || !parts.every((x) => Number.isFinite(x) && x >= 0)) return null;
  return parts.length === 3 ? { inPerM: parts[0], outPerM: parts[1], cachedPerM: parts[2] } : { inPerM: parts[0], outPerM: parts[1] };
}

export function modelRates(env, model) {
  const judge = typeof model === "string" && model ? judgeRates(env, model) : undefined;
  if (judge !== undefined) return judge;
  const [primary, fallback] = aiChain(env);
  if (model === primary) return parseRates(env && env.FLOWS_ASK_NEURONS);
  if (fallback && model === fallback) return parseRates(env && env.FLOWS_ASK_FALLBACK_NEURONS);
  const read = envModel(env, "FLOWS_READ_MODEL");
  if (read !== null && primary !== undefined && model === read) return parseRates(env && env.FLOWS_READ_NEURONS);
  return null;
}

export function primaryRates(env) {
  return parseRates(env && env.FLOWS_ASK_NEURONS);
}

export const AI_DAILY_NEURONS = 10000;

export const AI_BUDGET_MARK = "FLOWS_AI_BUDGET_SPENT";
export const AI_SPEND_UNREAD = "the day's spend could not be read";
export const AI_SPEND_UNRECORDED = "a model's spend could not be recorded on this instance";
export const AI_CAP_DEFAULT_NEURONS = 30000;
export const AI_CAP_DEFAULT_CALLS = 2500;
export const AI_WORST_RATES = Object.freeze({ inPerM: 27273, outPerM: 204805 });

const wholeOr = (raw, fallback) => {
  if (raw === undefined || raw === null || String(raw).trim() === "") return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
};

export const aiCapNeurons = (env) => wholeOr(env && env.FLOWS_AI_DAILY_CAP_NEURONS, AI_CAP_DEFAULT_NEURONS);
export const aiCapCalls = (env) => wholeOr(env && env.FLOWS_AI_DAILY_CAP_CALLS, AI_CAP_DEFAULT_CALLS);

export function neuronsSpent(spend) {
  if (!spend || typeof spend !== "object") return 0;
  if (Number.isFinite(spend.neurons)) return spend.neurons;
  const tin = Math.max(0, Number(spend.tokensIn) || 0);
  const tout = Math.max(0, Number(spend.tokensOut) || 0);
  return Math.ceil((tin * AI_WORST_RATES.inPerM + tout * AI_WORST_RATES.outPerM) / 1e6);
}

export function budgetVerdict(env, spend) {
  const neuronCap = aiCapNeurons(env);
  const callCap = aiCapCalls(env);
  if (neuronCap === 0 || callCap === 0) {
    return { spent: true, reason: "the daily budget is set to zero", neurons: null, calls: null, neuronCap, callCap };
  }
  if (spend === undefined) {
    return { spent: true, reason: AI_SPEND_UNREAD, neurons: null, calls: null, neuronCap, callCap };
  }
  if (spend === null) return { spent: false, reason: null, neurons: null, calls: null, neuronCap, callCap };
  const neurons = neuronsSpent(spend);
  const calls = Math.max(0, Number(spend.calls) || 0);
  if (neurons >= neuronCap) {
    return { spent: true, reason: neurons + " of " + neuronCap + " neurons", neurons, calls, neuronCap, callCap };
  }
  if (calls >= callCap) {
    return { spent: true, reason: calls + " of " + callCap + " calls", neurons, calls, neuronCap, callCap };
  }
  return { spent: false, reason: null, neurons, calls, neuronCap, callCap };
}

export const AI_HOLD = Object.freeze({ ttlMs: 10 * 60 * 1000, overheadTokens: 256, outDefault: 8192 });

export const AI_JUDGE_SHARE = 0.15;
export const AI_DECISION_SHARE = 0.25;
export const AI_DECISION_CALLS = 0.4;

export function decisionShare(env, model) {
  const models = judgeModels(env);
  if (models === null || model !== models.first && model !== models.second) return null;
  return { models: [models.first, models.second], capMilli: Math.floor(aiCapNeurons(env) * AI_DECISION_SHARE) * 1000, capCalls: Math.floor(aiCapCalls(env) * AI_DECISION_CALLS) };
}

export const AI_DECISION = Object.freeze({ holdTokens: 128, guessTokens: 90, guessBytes: 3, answerTokens: 16, deadlineMs: 8000 });

const utf8 = (text) => new TextEncoder().encode(text).length;

const isDecision = (body) => Boolean(body && typeof body === "object" && body.questions && typeof body.questions === "object" && !Array.isArray(body.messages));

const decisionBytes = (body) => utf8(JSON.stringify({ state: body.state, questions: body.questions }));

function decisionHold(env, model, body) {
  const n = Object.keys(body.questions).length, own = modelRates(env, model);
  const tokens = decisionBytes(body) + AI_DECISION.holdTokens * n + AI_HOLD.overheadTokens;
  const rates = own || AI_WORST_RATES;
  return Math.ceil((tokens * rates.inPerM + AI_DECISION.answerTokens * n * rates.outPerM) / 1e3);
}

function decisionUsage(out, body) {
  const tokens = decisionTokens(out);
  if (tokens !== null) return { prompt_tokens: tokens, completion_tokens: whole(out.usage.output_tokens), ...(Number.isFinite(out.usage.neurons) ? { neurons: out.usage.neurons } : {}) };
  return { prompt_tokens: Math.ceil(decisionBytes(body) / AI_DECISION.guessBytes) + AI_DECISION.guessTokens * (Object.keys(body.questions).length + 1), completion_tokens: 0, estimated: true };
}

const whole = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
};

const outBound = (input) => {
  const raw = input && typeof input === "object" ? (input.max_completion_tokens ?? input.max_tokens) : undefined;
  return Number.isInteger(raw) && raw > 0 ? raw : null;
};

export function holdMilli(env, model, input) {
  const body = input && typeof input === "object" ? input : {};
  if (isDecision(body)) return decisionHold(env, model, body);
  const prompt = utf8(JSON.stringify(Array.isArray(body.messages) ? body.messages : [])) +
    (typeof body.prompt === "string" ? utf8(body.prompt) : 0) +
    (body.response_format ? utf8(JSON.stringify(body.response_format)) : 0) + AI_HOLD.overheadTokens;
  const own = modelRates(env, model);
  const inPerM = Math.max(AI_WORST_RATES.inPerM, own ? own.inPerM : 0);
  const outPerM = Math.max(AI_WORST_RATES.outPerM, own ? own.outPerM : 0);
  return Math.ceil((prompt * inPerM + (outBound(body) ?? AI_HOLD.outDefault) * outPerM) / 1e3);
}

export function usageOf(out, input) {
  if (isDecision(input)) return decisionUsage(out, input);
  if (out && reportedUsage(out.usage)) return out.usage;
  const body = input && typeof input === "object" ? input : {};
  return estimateUsage(Array.isArray(body.messages) ? body.messages : [], out, { maxTokens: outBound(body) ?? undefined });
}

export function chargeOf(env, model, usage) {
  const u = usage && typeof usage === "object" ? usage : {};
  const tokensIn = whole(u.prompt_tokens);
  const tokensOut = whole(u.completion_tokens);
  const details = u.prompt_tokens_details && typeof u.prompt_tokens_details === "object" ? u.prompt_tokens_details : null;
  const tokensCached = Math.min(details ? whole(details.cached_tokens) : 0, tokensIn);
  const guessed = u.estimated === true;
  if (!guessed && Number.isFinite(u.neurons) && u.neurons >= 0) {
    return { source: "reported", milli: Math.round(u.neurons * 1000), tokensIn, tokensCached, tokensOut };
  }
  const rates = modelRates(env, model) || AI_WORST_RATES;
  const cachedPerM = Number.isFinite(rates.cachedPerM) ? rates.cachedPerM : rates.inPerM;
  const raw = (tokensIn - tokensCached) * rates.inPerM + tokensCached * cachedPerM + tokensOut * rates.outPerM;
  return { source: guessed ? "estimated" : "rated", milli: Math.ceil(raw / 1e3), tokensIn, tokensCached, tokensOut };
}

const said = (n) => formatFixed(n, { dp: 0, group: true });

export function holdVerdict({ spentMilli, heldMilli, calls, holds, ask, capMilli, capCalls }) {
  const spent = whole(spentMilli) + whole(heldMilli);
  const taken = whole(calls) + whole(holds);
  if (taken + 1 > capCalls) {
    return { ok: false, reason: said(taken) + " of " + said(capCalls) + " calls spent or in flight" };
  }
  if (spent + whole(ask) > capMilli) {
    return { ok: false, reason: said(Math.ceil(spent / 1000)) + " of " + said(Math.ceil(capMilli / 1000)) +
      " neurons spent or in flight, and this call may cost up to " + said(Math.ceil(whole(ask) / 1000)) };
  }
  return { ok: true, reason: null };
}

export function cappedAi(env, meter) {
  const ai = env && env.AI;
  if (!ai || typeof ai.run !== "function") return ai;
  return {
    async run(model, input, options) {
      if (!meter) return ai.run(model, input, options);
      const neuronCap = aiCapNeurons(env);
      const callCap = aiCapCalls(env);
      if (neuronCap === 0 || callCap === 0) throw new Error(AI_BUDGET_MARK + ": the daily budget is set to zero");
      let hold = null;
      try {
        hold = await meter.reserve({ model, milli: holdMilli(env, model, input), capMilli: neuronCap * 1000, capCalls: callCap, share: decisionShare(env, model) });
      } catch {
        hold = null;
      }
      if (!hold || hold.ok !== true) {
        throw new Error(AI_BUDGET_MARK + ": " + (hold && typeof hold.reason === "string" && hold.reason ? hold.reason : AI_SPEND_UNREAD));
      }
      let out;
      try {
        out = await ai.run(model, input, options);
      } catch (error) {
        try { await meter.release(hold); } catch { }
        throw error;
      }
      try { await meter.settle(hold, model, chargeOf(env, model, usageOf(out, input))); } catch { }
      return out;
    },
  };
}

export function spendShape(env, day, calls, tokensIn, tokensOut, byModel, meter = [], holds = null) {
  const base = primaryRates(env);
  const rows = Array.isArray(byModel) ? byModel : [];
  const metered = Array.isArray(meter) ? meter : null;
  let raw = 0;
  let known = Array.isArray(byModel) && metered !== null;
  let restIn = tokensIn;
  let restOut = tokensOut;
  const parts = new Map();
  const models = rows.map((r) => {
    const rates = modelRates(env, r.model);
    restIn -= r.tokensIn;
    restOut -= r.tokensOut;
    if (rates === null) { known = false; parts.set(r.model, null); return { ...r, neurons: null }; }
    const part = r.tokensIn * rates.inPerM + r.tokensOut * rates.outPerM;
    raw += part;
    parts.set(r.model, part);
    return { ...r, neurons: Math.ceil(part / 1e6) };
  });
  if (known && (restIn > 0 || restOut > 0)) {
    if (base === null) known = false;
    else raw += Math.max(0, restIn) * base.inPerM + Math.max(0, restOut) * base.outPerM;
  }
  if (known && base === null && rows.length === 0 && metered.length === 0) known = false;

  const own = metered || [];
  const sum = (key) => own.reduce((n, r) => n + whole(r[key]), 0);
  const milli = sum("milli");
  for (const r of own) {
    const model = String(r.model);
    const at = models.findIndex((m) => m.model === model);
    const row = { calls: whole(r.calls), tokensIn: whole(r.tokens_in), tokensCached: whole(r.tokens_cached), tokensOut: whole(r.tokens_out),
      metered: whole(r.calls), exact: whole(r.exact), guessed: whole(r.guessed) };
    if (at < 0) {
      models.push({ model, ...row, neurons: Math.ceil(whole(r.milli) / 1e3) });
      continue;
    }
    const was = models[at];
    const part = parts.get(model);
    models[at] = { ...was, calls: was.calls + row.calls, tokensIn: was.tokensIn + row.tokensIn, tokensOut: was.tokensOut + row.tokensOut,
      tokensCached: row.tokensCached, metered: row.metered, exact: row.exact, guessed: row.guessed,
      neurons: part === null || part === undefined ? null : Math.ceil((part + whole(r.milli) * 1e3) / 1e6) };
  }

  const neurons = known ? Math.ceil((raw + milli * 1e3) / 1e6) : null;
  return {
    day, calls: calls + sum("calls"), tokensIn: tokensIn + sum("tokens_in"), tokensOut: tokensOut + sum("tokens_out"),
    tokensCached: sum("tokens_cached"),
    allowanceNeurons: AI_DAILY_NEURONS,
    neurons,

    remaining: neurons === null ? null : Math.max(0, AI_DAILY_NEURONS - neurons),
    assumesSoleSpender: true,
    metered: metered === null ? null : { calls: sum("calls"), exact: sum("exact"), guessed: sum("guessed"), neurons: Math.ceil(milli / 1e3) },
    held: holds && typeof holds === "object" ? { calls: whole(holds.n), neurons: Math.ceil(whole(holds.milli) / 1e3), lapsed: whole(holds.lapsed) } : null,
    byModel: models,
  };
}

export function retryableGuard(guard, ageMs) {
  if (typeof guard !== "string" || !guard.startsWith("unreachable")) return false;
  if (guard === "unreachable:empty") return false;
  if (guard === "unreachable:length") return Number.isFinite(ageMs) && ageMs >= AI_LENGTH_RETRY_MS;
  return true;
}

export const AI_INTRADAY_REFRESH_MS = 45 * 60 * 1000;

export function intradayFloorMs(llm, guard) {
  return !llm && (guard === "unreachable:length" || guard === "unreachable:empty")
    ? AI_LENGTH_RETRY_MS : AI_INTRADAY_REFRESH_MS;
}

const REPLIED_GUARDS = new Set(["invented", "forecast", "unreachable:length", "unreachable:empty"]);

export function repliedGuard(guard) {
  return typeof guard === "string" && REPLIED_GUARDS.has(guard);
}

const stopGuard = (replied) =>
  (replied.some((a) => a.finish === "length") ? "unreachable:length" : "unreachable:empty");

export const AI_CHARS_PER_TOKEN = 3.7;

const reportedUsage = (usage) => Boolean(usage) && typeof usage === "object" &&
  (Number.isFinite(usage.prompt_tokens) || Number.isFinite(usage.completion_tokens));

export function estimateUsage(messages, out, opts) {
  const prompt = (Array.isArray(messages) ? messages : []).reduce((n, m) => n + (m && typeof m.content === "string" ? m.content.length : 0), 0);
  const read = aiText(out);
  const bound = opts && Number.isFinite(opts.maxTokens) && opts.maxTokens > 0 ? Math.floor(opts.maxTokens) : null;
  const written = Math.ceil((read.text ? read.text.length : 0) / AI_CHARS_PER_TOKEN);
  const completion = bound === null ? written : (read.finish === "length" || read.reasoned ? bound : Math.min(bound, written));
  return { prompt_tokens: Math.ceil(prompt / AI_CHARS_PER_TOKEN), completion_tokens: completion, estimated: true };
}

export async function askModels(ai, chain, messages, opts, onUsage, log = console) {
  const models = [];
  for (const m of Array.isArray(chain) ? chain : []) {
    if (typeof m === "string" && m && !models.includes(m)) models.push(m);
  }
  const attempts = [];
  let failure = null;
  let failedModel = null;
  for (const model of models) {
    let out;
    try {
      out = await ai.run(model, modelInput(model, messages, opts));
    } catch (error) {
      failure = askFailure(error);
      failedModel = model;
      attempts.push({ model, text: null, finish: null, reasoned: false, failed: failure.why });
      if (failure.why === "allowance" || failure.why === "budget") break;
      const next = models[models.indexOf(model) + 1];
      if (next && log && typeof log.error === "function") {
        emitFailure(log, "error", "ai failover", { from: model, to: next, why: failure.why },
          error && error.message ? String(error.message).slice(0, 200) : null);
      }
      continue;
    }
    if (typeof onUsage === "function") {
      try { await onUsage(model, out && reportedUsage(out.usage) ? out.usage : estimateUsage(messages, out, opts)); } catch {  }
    }
    const read = aiText(out);
    attempts.push({ model, text: read.text, finish: read.finish, reasoned: read.reasoned, failed: null });
    if (read.text) {
      return { text: read.text, model, attempts, failure: null, guard: null, failedOver: failedOver(attempts) };
    }
  }
  const replied = attempts.filter((a) => a.failed === null);
  if (failure) {
    if (replied.length && failure.why !== "allowance" && failure.why !== "budget") {
      return { text: null, model: replied[0].model, attempts, failure, guard: stopGuard(replied), failedOver: failedOver(attempts) };
    }
    return { text: null, model: failedModel, attempts, failure, guard: "unreachable:" + failure.why, failedOver: failedOver(attempts) };
  }
  return {
    text: null,
    model: models.length ? models[0] : null,
    attempts,
    failure: null,
    guard: attempts.length ? stopGuard(attempts) : null,
    failedOver: false,
  };
}

export const decisionInput = (model, request) => ({ model: String(model).split("/").pop(), state: request.state, questions: request.questions });

const LATE = "FLOWS_AI_LATE";

export async function decide(ai, model, request, { deadlineMs = AI_DECISION.deadlineMs, keep = null, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const wrong = requestFault(request);
  if (wrong !== null) return { ok: false, model, answers: null, why: "request", at: wrong, tokens: null };
  let timer = null;
  let run = null;
  let out;
  try {
    run = Promise.resolve(ai.run(model, decisionInput(model, request)));
    out = await Promise.race([run, new Promise((_, no) => { timer = setTimer(() => no(new Error(LATE)), deadlineMs); })]);
  } catch (error) {
    const late = error && error.message === LATE;
    if (late && run) {
      const settled = run.then(() => null, () => null);
      if (typeof keep === "function") keep(settled);
    }
    return { ok: false, model, answers: null, why: late ? "late" : askFailure(error).why, at: "", tokens: null };
  } finally {
    if (timer !== null) clearTimer(timer);
  }
  const read = readDecision(out, request.questions);
  const tokens = decisionTokens(out);
  return read.ok ? { ok: true, model, answers: read.answers, why: null, at: "", tokens } : { ok: false, model, answers: null, why: "unshaped", at: read.why + (read.at ? ":" + read.at : ""), tokens };
}

const failedOver = (attempts) => attempts.slice(0, -1).some((a) => a.failed !== null);

const stopSaid = (a) => (a && a.finish === "length"
  ? "spent its whole answer budget before writing any text"
  : "answered with no text");

export function emptyNote(attempts) {
  const [first, second] = (Array.isArray(attempts) ? attempts : []).filter((a) => a && a.failed === null);
  const head = "The model " + stopSaid(first);
  if (!second) return head;
  return head + (stopSaid(second) === stopSaid(first)
    ? ", and so did the fallback model asked after it"
    : ", and the fallback model asked after it " + stopSaid(second));
}

export function thrownThenEmptyNote(attempts, said) {
  const list = Array.isArray(attempts) ? attempts : [];
  const first = list[0];
  const replied = list.find((a) => a && a.failed === null);
  if (!first || first.failed === null || !replied || typeof said !== "string" || !said) return null;
  return "The model asked first " + said + ", and the fallback model asked after it " + stopSaid(replied);
}

export function fallbackNote(result) {
  const a = result && Array.isArray(result.attempts) ? result.attempts : [];
  if (a.length < 2 || !result.text) return null;
  const first = a[0];
  const stop = first.failed ? "failed:" + first.failed : first.finish === "length" ? "length" : "empty";
  return { from: first.model, stop, reasoned: first.reasoned === true };
}
