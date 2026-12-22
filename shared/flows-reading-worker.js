import {
  readChain, readCallSignature, modelRates, chargeOf, AI_INTRADAY_REFRESH_MS, AI_LENGTH_RETRY_MS, AI_DAILY_NEURONS, aiCapNeurons, aiCapCalls,
} from "./flows-ai.js";
import {
  READING_VERSION, READING_MAX_TOKENS, READING_TEMPERATURE, heldTags, readingFallback, readingShape, absentShape, hasSubstance, renderForReading, promptForReading,
  parseReading, askPick, ASK_QUOTE_RULE, SECTION_CAPS, readIndex, forReading, sentencesOf,
} from "./flows-reading.js";
import { vetSlotted, readingSchema } from "./flows-reading-slots.js";
import { truthRequest, applyTruth } from "./flows-reading-truth.js";
import { emitFailure } from "./flows-log.js";
import { KINDS } from "./flows-dossier.js";
import { sessionsBetween } from "./flows-cross.js";
import { expectedNightlySession } from "./flows-freshness.js";
import { SCREEN_LINES } from "./flows-neuron-screen.js";
import { salvageReading } from "./flows-ai-salvage.js";

export const READ_SCOPE = "read:";
export const READ_GEN_SCOPE = "gen:read:";
export const READ_GENERATING_MS = 90 * 1000;
export const READ_LIMITED_RETRY_S = 60;
export const READ_STORE_RETRY_S = 60;
export const READ_STALL_MS = 5 * 60 * 1000;
export const READ_DAY_MS = 24 * 60 * 60 * 1000;

export function claimState(ageMs) {
  if (!isNum(ageMs) || ageMs < READ_GENERATING_MS) return { state: "live", retryAfterS: null };
  if (ageMs < READ_GENERATING_MS + READ_STALL_MS) return { state: "stalled", retryAfterS: Math.max(1, Math.ceil((READ_GENERATING_MS + READ_STALL_MS - ageMs) / 1000)) };
  return { state: "dead", retryAfterS: null };
}
export const READ_BOX_MS = 1500;
export const READ_BUDGET_SHARE = 0.75;

export const aiCapOf = (env) => {
  const neurons = aiCapNeurons(env);
  return {
    neurons, calls: aiCapCalls(env), readShare: READ_BUDGET_SHARE, readsStopAt: Math.floor(neurons * READ_BUDGET_SHARE),
    allowanceNeurons: AI_DAILY_NEURONS,
  };
};

export const READ_COOLDOWN_MS = Object.freeze({
  "read:refused": 20 * 60 * 1000,
  "read:unsupported": 20 * 60 * 1000,
  "read:unparsable": 20 * 60 * 1000,
  "read:overlong": 20 * 60 * 1000,
  "unreachable:budget": 30 * 60 * 1000,
  "unreachable:allowance": 30 * 60 * 1000,
  "unreachable:spend": 5 * 60 * 1000,
  "unreachable:capacity": 5 * 60 * 1000,
  "unreachable:unreachable": 5 * 60 * 1000,
  "unreachable:plan": 60 * 60 * 1000,
  "unreachable:empty": AI_LENGTH_RETRY_MS,
  "unreachable:length": AI_LENGTH_RETRY_MS,
});

export const READ_COOLDOWN_DEFAULT_MS = 10 * 60 * 1000;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

export function readMode(env) {
  const raw = env && typeof env.FLOWS_READ_MODE === "string" ? env.FLOWS_READ_MODE.trim().toLowerCase() : "";
  return raw === "off" ? "off" : "on";
}

const DAILY_GUARDS = new Set(["unreachable:budget", "unreachable:allowance"]);

export const untilUtcDay = (at) => READ_DAY_MS - (((at % READ_DAY_MS) + READ_DAY_MS) % READ_DAY_MS);

export function cooldownMs(guard, at) {
  if (DAILY_GUARDS.has(guard) && isNum(at)) return Math.max(READ_LIMITED_RETRY_S * 1000, untilUtcDay(at));
  return Object.hasOwn(READ_COOLDOWN_MS, guard) ? READ_COOLDOWN_MS[guard] : READ_COOLDOWN_DEFAULT_MS;
}

export const READ_REASONS = Object.freeze({
  "read:refused": "The model's last wording for this dossier did not pass the checks against its facts.",
  "read:unsupported": "A second model did not find the last wording supported by its figures.",
  "read:unparsable": "The model's last reply could not be read as a reading.",
  "read:overlong": "The model's last reply was longer than the limit.",
  "unreachable:budget": "The site's daily model budget for readings is spent; it renews at 03:00 TRT.",
  "unreachable:allowance": "The day's model allowance is spent; it renews at 03:00 TRT.",
  "unreachable:spend": "The day's model spend could not be read, so no wording was asked for.",
  "unreachable:capacity": "The model was busy and did not take the request.",
  "unreachable:unreachable": "The model could not be reached.",
  "unreachable:plan": "The model is not available on this site's plan.",
  "unreachable:empty": "The model's last reply had no text.",
  "unreachable:length": "The model spent its whole answer budget before writing any text.",
  stalled: "The last request for model wording did not finish.",
  store: "The store could not record a request for model wording.",
});

export const READ_REASON_DEFAULT = "The last request for model wording failed.";

export const reasonFor = (key) => (Object.hasOwn(READ_REASONS, key) ? READ_REASONS[key] : READ_REASON_DEFAULT);

export function readSignature(env) {
  return readCallSignature(env) + "|r" + READING_VERSION;
}

const fingerprintOf = (dossier, env) => dossier.fingerprint + "|" + readSignature(env);
const LIMITED_RE = /^limited:/;
const heldBack = (result) => {
  const trace = result && isObj(result.trace) ? result.trace : null;
  if (trace && Array.isArray(trace.limited) && trace.limited.length) return true;
  const packets = result && isObj(result.dossier) && isObj(result.dossier.packets) ? Object.values(result.dossier.packets) : [];
  return packets.some((p) => isObj(p) && Array.isArray(p.withheld) && p.withheld.some((w) => isObj(w) && typeof w.reason === "string" && LIMITED_RE.test(w.reason)));
};

export function neuronCost(env, model, usage) {
  if (!isObj(usage) || usage.estimated === true) return null;
  const charge = chargeOf(env, model, usage);
  if (charge.source !== "reported" && modelRates(env, model) === null) return null;
  return { neurons: Math.ceil(charge.milli / 1e3), tokensIn: charge.tokensIn, tokensOut: charge.tokensOut, exact: charge.source === "reported" };
}

function storedFrom(row) {
  if (!row || typeof row !== "object") return null;
  let body = null;
  try { body = JSON.parse(typeof row.ideas === "string" ? row.ideas : "null"); } catch { body = null; }
  const at = typeof row.generated_at === "string" ? Date.parse(row.generated_at) : NaN;
  const kind = isObj(body) && body.kind === "reading" ? body : null;
  return {
    fingerprint: typeof row.fingerprint === "string" ? row.fingerprint : "",
    llm: row.llm === 1,
    guard: typeof row.guard === "string" ? row.guard : null,
    model: typeof row.model === "string" ? row.model : null,
    at: Number.isFinite(at) ? at : null,
    shape: kind && isObj(kind.shape) ? kind.shape : null,
    refused: kind && Array.isArray(kind.refused) ? kind.refused : [],
  };
}

const good = (s) => s !== null && s.llm === true && s.shape !== null && s.guard !== "generating";

function readyFrom(stored, extra) {
  return { ...stored.shape, status: "ready", generated: true, label: "Model wording", generatedAt: stored.shape.generatedAt || (stored.at ? new Date(stored.at).toISOString() : null), ...(extra || {}) };
}

function fallbackProvenance(why, describe, guard) {
  switch (why) {
    case "off": return "Deterministic reading: assembled from templates over the dossier's facts. Model wording is switched off on this site.";
    case "no-model": return "Deterministic reading: assembled from templates over the dossier's facts. No model is configured for this site.";
    case "generating": return "Deterministic reading: assembled from templates over the dossier's facts while a model writes its wording. The model's wording replaces this only if every sentence of it passes the checks against the facts it cites.";
    case "limited": return "Deterministic reading: assembled from templates over the dossier's facts. Some of the dossier's feed reads were held back by a rate limit, this site's own or the feed's, so no model wording was asked for from an incomplete dossier; a later read asks again.";
    case "store": return "Deterministic reading: assembled from templates over the dossier's facts. The store could not record a request for model wording, so none was made.";
    case "stalled": return "Deterministic reading: assembled from templates over the dossier's facts. The last request for model wording did not finish, so the next one waits a short while rather than ask again at once.";
    case "cooldown": {
      if (guard === "read:unsupported") return "Deterministic reading: a second model did not find a model's wording supported by its figures, and the next attempt waits a short while.";
      if (guard === "read:refused") return "Deterministic reading: a model's wording for this dossier was refused by the checks against its facts, and the next attempt waits a short while.";
      if (guard === "read:unparsable") return "Deterministic reading: a model's reply could not be read as the required shape, and the next attempt waits a short while.";
      if (guard === "unreachable:spend") return "Deterministic reading: the day's model spend could not be read, so no model wording was asked for, and the next attempt waits a short while.";
      if (guard === "read:overlong") return "Deterministic reading: a model's reply was longer than the limit, and the next attempt waits a short while.";
      return typeof describe === "function" ? describe(guard) : "Deterministic reading: no model wording is available.";
    }
    default: return "Deterministic reading: assembled from templates over the dossier's facts.";
  }
}

function readyProvenance(label, cost, refusedCount) {
  return "Model wording by " + label + ", checked sentence by sentence against the facts it cites; every figure was copied from them." +
    (cost && isNum(cost.neurons) ? " It cost " + cost.neurons + " neurons." : " Its cost was not reported.") +
    (refusedCount ? " " + refusedCount + " part" + (refusedCount === 1 ? "" : "s") + " of its answer " + (refusedCount === 1 ? "was" : "were") + " refused and left out." : "");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const BOXED = Symbol("boxed");

export const SALVAGED_SENTENCE = "The model's reply was cut off at its length limit, so only the parts that closed before the cut were kept and checked; the list of what is not known is the site's own.";

export function cutAtLength(said) {
  const list = said && Array.isArray(said.attempts) ? said.attempts : [];
  const own = list.filter((a) => a && a.failed === null && typeof a.text === "string" && a.text === said.text);
  return own.length > 0 && own[own.length - 1].finish === "length";
}

const flights = new Map();

export function proseOf(sections) {
  const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  return ["identity", "now", "drivers", "tensions", "watch"].flatMap((k) => list(sections[k])).filter((s) => s && typeof s.text === "string").flatMap((s) => sentencesOf(s.text));
}

async function secondLook(deps, sections) {
  if (typeof deps.flag !== "function") return null;
  const flagged = await deps.flag(proseOf(sections));
  return flagged && flagged.size ? flagged : null;
}

async function checkSentences(deps, sections, dossier) {
  const plain = { ok: true, sections, refused: [], checked: null };
  if (typeof deps.decide !== "function") return plain;
  const request = truthRequest(sections, dossier);
  if (!request) return plain;
  let said = null;
  try { said = await deps.decide({ surface: "truth", state: request.state, questions: request.questions }); } catch { said = null; }
  if (!said || said.ok !== true || !said.answers) return plain;
  const t = applyTruth(sections, request, said.answers, dossier);
  if (!t.read) return plain;
  const name = deps.modelLabel ? deps.modelLabel(said.model) : said.model;
  return { ok: t.ok, sections: t.sections, refused: t.refused, checked: { model: name || null, sentences: t.sentences, read: t.read, removed: t.removed } };
}

async function unsupported(said, store, truth) {
  await said.call.settle({ llm: false, guard: "read:unsupported" }, truth.refused[0] ? truth.refused[0].detail : "");
  await store("", null, false, said.model, "read:unsupported", truth.refused.slice(0, 16));
}

function checkedSaid(checked) {
  if (!checked) return "";
  const n = checked.read === checked.sentences ? "Every sentence was" : checked.read + " of " + checked.sentences + " sentences were";
  return " " + n + " checked against its figures by a second model" + (checked.removed ? ", and " + checked.removed + (checked.removed === 1 ? " was" : " were") + " removed" : "") + ".";
}

async function generate({ env, deps, ticker, dossier, tags, fingerprint, startedAt, chain }) {
  const store = (summary, shape, llm, model, guard, refused) => deps.write((llm ? READ_SCOPE : READ_GEN_SCOPE) + ticker, fingerprint, summary,
    { v: 1, kind: "reading", shape, refused: refused || [] }, llm, model, guard, startedAt).catch(() => {});
  const rendered = renderForReading(dossier);
  const prompt = promptForReading(dossier, tags, rendered);
  const schema = readingSchema(readIndex(forReading(dossier)), prompt.shown, tags);
  let used = null;
  let billed = null;
  const said = await deps.call({ surface: "read", chain,
    messages: [{ role: "system", content: prompt.system }, { role: "user", content: prompt.user }],
    opts: { maxTokens: READING_MAX_TOKENS, temperature: READING_TEMPERATURE, schema },
    onUsage: (model, usage) => {
      billed = model;
      used = usage;
    } });
  if (!said.text) {
    const guard = said.failure && said.failure.unread === true ? "unreachable:spend" : said.guard || "unreachable:empty";
    await store("", null, false, said.model, guard, []);
    return { stored: "failed", guard };
  }
  if (said.text.length > SECTION_CAPS.reply) {
    await said.call.settle({ llm: false, guard: "read:overlong" });
    await store("", null, false, said.model, "read:overlong", []);
    return { stored: "failed", guard: "read:overlong" };
  }
  const parsed = parseReading(said.text);
  if (parsed === null && cutAtLength(said)) {
    let kept = salvageReading(said.text, dossier, tags, { shown: prompt.shown, rendered: prompt.user, slots: true });
    const flagged = kept.ok && kept.salvaged ? await secondLook(deps, kept.sections) : null;
    if (flagged) kept = salvageReading(said.text, dossier, tags, { shown: prompt.shown, rendered: prompt.user, slots: true, flagged });
    if (kept.ok && kept.salvaged && kept.guard) {
      const truth = await checkSentences(deps, kept.sections, dossier);
      if (!truth.ok) {
        await unsupported(said, store, truth);
        return { stored: "failed", guard: "read:unsupported", refused: truth.refused };
      }
      const sections = { ...truth.sections };
      if (sections.identity === null) {
        const fb = readingFallback(dossier, tags);
        if (fb.identity) sections.identity = { ...fb.identity, template: true };
      }
      const model = billed || said.model;
      const cost = neuronCost(env, model, used);
      const label = deps.modelLabel ? deps.modelLabel(model) : model;
      const refusedAll = [...kept.refused, ...truth.refused];
      const refusedCount = refusedAll.filter((x) => x.section !== "tags").length;
      const shape = readingShape({
        dossier, tags, sections, chosen: kept.tags, status: "ready", generated: true, model, modelLabel: label,
        neurons: cost ? cost.neurons : null, tokens: cost ? { in: cost.tokensIn, out: cost.tokensOut } : null,
        provenance: readyProvenance(label, cost, refusedCount) + checkedSaid(truth.checked) + " " + SALVAGED_SENTENCE, generatedAt: startedAt, refused: refusedAll, checked: truth.checked,
      });
      await said.call.settle({ llm: true, guard: kept.guard });
      await store(sections.identity && !sections.identity.template ? sections.identity.text : sections.now.text, shape, true, model, kept.guard, refusedAll.slice(0, 16));
      return { stored: "ready", shape, salvaged: true };
    }
  }
  if (parsed === null) {
    await said.call.settle({ llm: false, guard: "read:unparsable" });
    await store("", null, false, said.model, "read:unparsable", []);
    return { stored: "failed", guard: "read:unparsable" };
  }
  let vet = vetSlotted(parsed, dossier, tags, { shown: prompt.shown, rendered: prompt.user });
  const flagged = vet.ok ? await secondLook(deps, vet.sections) : null;
  if (flagged) vet = vetSlotted(parsed, dossier, tags, { shown: prompt.shown, rendered: prompt.user, flagged });
  if (!vet.ok) {
    const first = vet.refused[0];
    await said.call.settle({ llm: false, guard: "read:refused" }, first ? first.detail || first.why : "");
    await store("", null, false, said.model, "read:refused", vet.refused.slice(0, 16));
    return { stored: "failed", guard: "read:refused", refused: vet.refused };
  }
  const truth = await checkSentences(deps, vet.sections, dossier);
  if (!truth.ok) {
    await unsupported(said, store, truth);
    return { stored: "failed", guard: "read:unsupported", refused: truth.refused };
  }
  const sections = { ...truth.sections };
  if (sections.identity === null) {
    const fb = readingFallback(dossier, tags);
    if (fb.identity) sections.identity = { ...fb.identity, template: true };
  }
  const cost = neuronCost(env, billed || said.model, used);
  const label = deps.modelLabel ? deps.modelLabel(billed || said.model) : billed || said.model;
  const refusedAll = [...vet.refused, ...truth.refused];
  const refusedCount = refusedAll.filter((x) => x.section !== "tags").length;
  const shape = readingShape({
    dossier, tags, sections, chosen: vet.tags, status: "ready", generated: true, model: billed || said.model, modelLabel: label,
    neurons: cost ? cost.neurons : null, tokens: cost ? { in: cost.tokensIn, out: cost.tokensOut } : null,
    provenance: readyProvenance(label, cost, refusedCount) + checkedSaid(truth.checked), generatedAt: startedAt, refused: refusedAll, checked: truth.checked,
  });
  const guard = refusedCount ? "read:trimmed:" + refusedCount : null;
  await said.call.settle({ llm: true, guard });
  await store(truth.sections.identity ? truth.sections.identity.text : truth.sections.now.text, shape, true, billed || said.model, guard, refusedAll.slice(0, 16));
  return { stored: "ready", shape };
}

function limitedNote(ticker) {
  return "This reading was written for an earlier dossier of " + ticker + ". Some of the current dossier's feed reads were held back by a rate limit, so no new reading was asked for; a later read asks again.";
}

function heldNote(ticker, sameDossier) {
  if (sameDossier) return "This reading of " + ticker + " was written by another model configuration and is kept until a reading by the current one is written and passes the checks.";
  return "This reading was written for an earlier dossier of " + ticker + " and is kept until a reading of the current one is written and passes the checks.";
}

function sessionsBehind(then, now) {
  if (then === now) return 0;
  if (!then || !now) return null;
  if (then > now) return 0;
  return sessionsBetween(then, now);
}

export function heldReading(kept, dossier, tier, ticker, tags) {
  if (!kept || !isObj(dossier) || tier === "expired") return null;
  const behind = sessionsBehind(kept.shape.session || null, dossier.expectedSession || null);
  if (behind === null || behind >= SCREEN_LINES.EXPIRED_SESSIONS) return null;
  const index = readIndex(dossier);
  const packets = isObj(dossier.packets) ? dossier.packets : {};
  const cap = (c) => {
    if (!isObj(c) || !isNum(c.grade)) return c;
    const f = index.get(c.id);
    const p = packets[c.kind];
    const readable = f && !f.withheld && isNum(f.grade) && (f.status === "ok" || f.status === "partial");
    const current = readable ? f.grade : Math.min(1, p && isNum(p.grade) ? p.grade : 1);
    const top = behind > 0 ? Math.min(1, current) : current;
    return c.grade > top ? { ...c, grade: top } : c;
  };
  const current = new Map((Array.isArray(tags) ? tags : []).map((t) => [t.code, t]));
  const item = (it) => {
    if (!isObj(it) || !Array.isArray(it.cites)) return it;
    const out = { ...it, cites: it.cites.map(cap) };
    if (typeof out.tag === "string" && !current.has(out.tag)) delete out.tag;
    return out;
  };
  const list = (v) => (Array.isArray(v) ? v.map(item) : []);
  const s = isObj(kept.shape.sections) ? kept.shape.sections : {};
  const sections = { ...s, identity: item(s.identity || null), now: item(s.now || null), drivers: list(s.drivers), tensions: list(s.tensions), watch: list(s.watch) };
  const cut = kept.fingerprint.indexOf("|");
  const sameDossier = cut > 0 && kept.fingerprint.slice(0, cut) === dossier.fingerprint;
  const keptTags = (Array.isArray(kept.shape.tags) ? kept.shape.tags : []).filter((t) => isObj(t) && current.has(t.code)).map((t) => {
    const now = current.get(t.code);
    return { code: now.code, label: now.label, sentence: now.sentence, evidence: now.evidence.slice() };
  });
  return { ...kept, shape: { ...kept.shape, sections, tags: keptTags }, note: heldNote(ticker, sameDossier) };
}

function boxedNote(ticker) {
  return "This reading was written for an earlier dossier of " + ticker + " and is shown while the current dossier is still being assembled; a reading of the current one follows it once it passes the checks.";
}

function boxedReading(stored, now, ticker) {
  if (!good(stored) || !stored.fingerprint.endsWith("|r" + READING_VERSION)) return null;
  const behind = sessionsBehind(stored.shape.session || null, expectedNightlySession(now));
  if (behind === null || behind >= SCREEN_LINES.EXPIRED_SESSIONS) return null;
  const cap = (c) => (isObj(c) && isNum(c.grade) && c.grade > 1 ? { ...c, grade: 1 } : c);
  const item = (it) => {
    if (!isObj(it) || !Array.isArray(it.cites)) return it;
    const { tag, ...rest } = it;
    return { ...rest, cites: it.cites.map(cap) };
  };
  const list = (v) => (Array.isArray(v) ? v.map(item) : []);
  const s = isObj(stored.shape.sections) ? stored.shape.sections : {};
  const sections = { ...s, identity: item(s.identity || null), now: item(s.now || null), drivers: list(s.drivers), tensions: list(s.tensions), watch: list(s.watch) };
  return readyFrom({ ...stored, shape: { ...stored.shape, sections, tags: [] } }, { held: "previous", refreshing: true, note: boxedNote(ticker) });
}

function fallbackShape({ dossier, tags, env, status, why, describe, guard, note, retryAfterS }) {
  const sections = readingFallback(dossier, tags);
  const shape = readingShape({ dossier, tags, sections, chosen: sections.tags, status, generated: false, provenance: fallbackProvenance(why, describe, guard), note: note || null, why });
  return retryAfterS ? { ...shape, retryAfterS } : shape;
}

function absentFrom(dossier, ticker) {
  const sections = readingFallback(dossier, []);
  return absentShape(ticker, {
    status: "absent", why: "nothing",
    note: "Nothing is held for " + ticker + " that a reading can be written from.",
    provenance: "Deterministic reading: no packet of the dossier holds anything to read, so every packet is named unknown.",
    fingerprint: dossier.fingerprint, asOf: dossier.asOf,
    coverage: { ok: 0, partial: 0, withheld: dossier.coverage ? (dossier.coverage.withheld || 0) + (dossier.coverage.unavailable || 0) : 0, pending: dossier.coverage ? dossier.coverage.pending || 0 : 0 },
    unknown: sections.unknown,
  });
}

export async function readingFor(env, ctx, ticker, deps, opts = {}) {
  const now = isNum(opts.now) ? opts.now : Date.now();
  const mode = readMode(env);
  const chain = readChain(env);
  const canModel = mode === "on" && Boolean(env && env.AI) && chain.length > 0 && Boolean(env && env.DB);
  const scope = READ_SCOPE + ticker;
  const signature = readSignature(env);

  let stored = null;
  let storeDown = false;
  if (canModel) {
    try { stored = storedFrom(await deps.readRow(scope)); } catch { storeDown = true; }
  }
  const ageMs = stored && stored.at !== null ? now - stored.at : Infinity;

  if (canModel && good(stored) && stored.fingerprint.endsWith("|" + signature) && ageMs < AI_INTRADAY_REFRESH_MS && !(sessionsBehind(stored.shape.session || null, expectedNightlySession(now)) > 0)) {
    return readyFrom(stored, { held: "floor" });
  }

  const genScope = READ_GEN_SCOPE + ticker;
  let attemptRead = null;
  if (canModel && !storeDown) {
    try {
      attemptRead = Promise.resolve(deps.readRow(genScope)).then((row) => ({ row: storedFrom(row) }), () => ({ failed: true }));
    } catch {
      attemptRead = Promise.resolve({ failed: true });
    }
  }
  const assembling = Promise.resolve(deps.assemble({ own: true, now }));
  let result;
  if (isNum(opts.boxMs) && opts.boxMs > 0) {
    const raced = await Promise.race([assembling, sleep(opts.boxMs).then(() => BOXED)]);
    if (raced === BOXED) {
      const keep = assembling.catch(() => {});
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
      const boxed = boxedReading(stored, now, ticker);
      if (boxed) return boxed;
      return absentShape(ticker, { status: "generating", why: "assembling", note: "The dossier for " + ticker + " is still being assembled.",
        provenance: "The dossier is being assembled from what the nightly, the live layer and the feed hold; the reading follows it." });
    }
    result = raced;
  } else {
    result = await assembling;
  }
  const dossier = result.dossier;
  if (!hasSubstance(dossier)) return absentFrom(dossier, ticker);
  const tags = heldTags(dossier);
  const fingerprint = fingerprintOf(dossier, env);
  const describe = deps.describeGuard;
  const fb = (status, why, extra) => fallbackShape({ dossier, tags, env, status, why, describe, ...(extra || {}) });

  if (mode === "off") return fb("fallback", "off");
  if (!canModel) return fb("fallback", "no-model");
  if (storeDown) return fb("fallback", "store", { note: reasonFor("store"), retryAfterS: READ_STORE_RETRY_S });

  if (good(stored) && stored.fingerprint === fingerprint) {
    const from = stored.shape.session || null;
    return sessionsBehind(from, expectedNightlySession(now)) > 0
      ? readyFrom(stored, { held: "previous", refreshing: false, note: "Written for the session of " + from + ". The dossier has not changed since, so no newer wording was asked for." })
      : readyFrom(stored, { held: "fingerprint" });
  }

  const kept = good(stored) && stored.fingerprint.endsWith("|r" + READING_VERSION)
    ? heldReading(stored, dossier, result.neuron ? result.neuron.tier : null, ticker, tags) : null;
  const previous = (refreshing, otherwise, extra) => (kept ? readyFrom(kept, { held: "previous", refreshing, note: kept.note, ...(extra || {}) }) : otherwise());
  const storeFault = () => previous(false, () => fb("fallback", "store", { note: reasonFor("store"), retryAfterS: READ_STORE_RETRY_S }), { retryAfterS: READ_STORE_RETRY_S });
  const read = await attemptRead;
  if (read.failed) return storeFault();
  const attempt = read.row || (stored && !good(stored) ? stored : null);
  const attemptAge = attempt && attempt.at !== null ? now - attempt.at : Infinity;

  const claim = attempt && attempt.guard === "generating" ? claimState(attemptAge) : null;
  if (claim && (claim.state === "live" || flights.has(ticker))) return previous(true, () => fb("generating", "generating"));

  if (claim && claim.state === "stalled") {
    const retryAfterS = claim.retryAfterS;
    return previous(false, () => fb("fallback", "stalled", { note: reasonFor("stalled"), retryAfterS }), { retryAfterS });
  }

  if (attempt && attempt.guard !== "generating" && attempt.guard) {
    const wait = cooldownMs(attempt.guard, attempt.at);
    if (attemptAge < wait) {
      const retryAfterS = Math.max(1, Math.ceil((wait - attemptAge) / 1000));
      return previous(false, () => fb("fallback", "cooldown", { guard: attempt.guard, note: reasonFor(attempt.guard), retryAfterS }), { retryAfterS });
    }
  }

  if (heldBack(result)) {
    if (kept && stored.fingerprint.endsWith("|" + signature)) return readyFrom(kept, { held: "limited", refreshing: false, note: limitedNote(ticker), retryAfterS: READ_LIMITED_RETRY_S });
    return fb("fallback", "limited", { note: "Some of the dossier's reads were held back by a rate limit, so no model wording was asked for.", retryAfterS: READ_LIMITED_RETRY_S });
  }

  if (flights.has(ticker)) return previous(true, () => fb("generating", "generating"));

  const marked = await deps.mark(genScope, fingerprint, chain[0]);
  if (marked.failed) return storeFault();
  if (!marked.startedAt) return previous(true, () => fb("generating", "generating"));

  const work = generate({ env, deps, ticker, dossier, tags, fingerprint, startedAt: marked.startedAt, chain })
    .catch((error) => {
      emitFailure(console, "error", "reading failed", { ticker }, error);
      return deps.write(genScope, fingerprint, "", { v: 1, kind: "reading", shape: null, refused: [] }, false, chain[0], "unreachable:unreachable", marked.startedAt).catch(() => {});
    })
    .finally(() => { if (flights.get(ticker) === work) flights.delete(ticker); });
  flights.set(ticker, work);
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(work); else await work;
  return previous(true, () => fb("generating", "generating"));
}

export async function readingSafe(env, ctx, ticker, deps, opts) {
  try {
    return await readingFor(env, ctx, ticker, deps, opts);
  } catch (error) {
    emitFailure(console, "error", "reading unavailable", { ticker }, error);
    return absentShape(ticker, { status: "unavailable", why: "error", note: "The reading for " + ticker + " could not be built.",
      provenance: "Deterministic reading: it could not be built, which is a fault on this side and not a fact about the name." });
  }
}

export async function askDossierFor(ticker, question, deps) {
  const result = await deps.assemble({ own: false, cacheOnly: true });
  const dossier = result.dossier;
  if (!hasSubstance(dossier)) return { facts: [], promptFacts: [], about: null, silent: KINDS.slice(), rule: ASK_QUOTE_RULE };
  const pick = askPick(dossier, question, {});
  return { facts: pick.facts, promptFacts: pick.promptFacts, about: pick.about, silent: pick.silent, rule: ASK_QUOTE_RULE, fingerprint: dossier.fingerprint };
}
