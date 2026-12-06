import { makePermitQueue } from "../../shared/flows-permits.js";
import {
  refusalOf, refusalTally, tallyRefusal, tallyAnswer, retriedStatus, refusalBrief, storeQuotaWait, QUOTA_WAIT,
} from "../flows-legs/health.mjs";
import { LIVE_OIDC, actionsIdToken, jwtExpiry } from "../../shared/flows-oidc.js";
import { fixtureHost, fixtureRefusal } from "../../shared/flows-fixture-names.js";
import { vendorBaseInfo } from "../../shared/flows-vendor-core.js";
import { tainted } from "../flows-legs/taint.mjs";
import { wireText } from "../../shared/flows-card-pack.js";
import { inspect, sha256Hex } from "../../shared/flows-door.js";
import { RECONCILE, chunksOf, reconcilable, reconcilePlan, reconcileVerdict } from "../../shared/flows-transport.js";
import { DRY_RUN, LIVE_MODE, EMIT } from "./flags.mjs";
import { sleep, wireProgress } from "./vendor.mjs";

export function ingestURL() {
  return process.env.FLOWS_INGEST_URL || "https://anilkaya.org/api/flows/ingest";
}

export function ingestHost(env = process.env) {
  try {
    return new URL(env.FLOWS_INGEST_URL || "https://anilkaya.org/api/flows/ingest").hostname;
  } catch {
    return "";
  }
}

export function fixtureLeakError(refusal, subject) {
  return Object.assign(new Error(
    `${subject} refused before the network: ${refusal.code}${refusal.name ? ` (${refusal.name})` : ""} — fixture data never leaves the runner`,
  ), { fixtureLeak: true, code: refusal.code });
}

export function publishRefusal(key, body, { env = process.env, taint = tainted() } = {}) {
  if (fixtureHost(ingestHost(env))) return null;
  return fixtureRefusal(key, body) || (taint ? { code: "fixture_code", name: taint } : null);
}

export function targetRefusal(env = process.env) {
  const vendor = vendorBaseInfo(env.FLOWS_UW_BASE_URL);
  if (vendor.status !== "redirect" && vendor.status !== "invalid") return null;
  const host = ingestHost(env);
  if (fixtureHost(host)) return null;
  return `a run against ${env.FLOWS_UW_BASE_URL} never publishes to ${host || "an unreadable ingest URL"}: the feed base is not the production origin`;
}

const INGEST_UA = "anilkaya-flows-pipeline/1 (+https://github.com/anilkaya001/anilkaya.org)";

export const LIVE_BEARER_MARGIN_MS = 60_000;

let liveBearer = { token: null, exp: 0, url: null };

let liveMinting = null;

export function liveCredentialSource(env = process.env) {
  if (env.FLOWS_LIVE_TOKEN) return "the live token";
  if (env.ACTIONS_ID_TOKEN_REQUEST_URL && env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) return "GitHub OIDC";
  return null;
}

export async function liveCredential({ env = process.env, now = Date.now(), fetchImpl = fetch } = {}) {
  if (env.FLOWS_LIVE_TOKEN) return env.FLOWS_LIVE_TOKEN;
  const url = env.ACTIONS_ID_TOKEN_REQUEST_URL || null;
  if (liveBearer.token && liveBearer.url === url && liveBearer.exp - now > LIVE_BEARER_MARGIN_MS) return liveBearer.token;
  if (!liveMinting || liveMinting.url !== url) {
    const minting = { url, promise: null };
    minting.promise = actionsIdToken(env, { audience: LIVE_OIDC.audience, fetchImpl })
      .then((token) => {
        liveBearer = { token, exp: jwtExpiry(token), url };
        return token;
      })
      .finally(() => {
        if (liveMinting === minting) liveMinting = null;
      });
    liveMinting = minting;
  }
  return liveMinting.promise;
}

async function ingestHeaders({ json = false } = {}) {
  const headers = {
    Authorization: "Bearer " + (LIVE_MODE ? await liveCredential() : process.env.FLOWS_INGEST_TOKEN),
    "User-Agent": INGEST_UA,
  };
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

export const PUBLISH_SPACING_MS = 400;

const ingestWrites = makePermitQueue({
  delayMs: () => PUBLISH_SPACING_MS,
  now: () => Date.now(),
  sleep,

  maxInFlight: 2,
});

export const READ_RETRIES = 2;

const READ_RETRYABLE = (status) => status === 0 || PUBLISH_RETRYABLE.has(status) || status >= 500;

export const edgeRefusals = refusalTally();

export function resetEdgeRefusals() {
  const seen = structuredClone(edgeRefusals);
  Object.assign(edgeRefusals, refusalTally());
  return seen;
}

export function edgeSnapshot() {
  return { ...structuredClone(edgeRefusals), retrySpentMs: publishRetrySpentMs };
}

async function noteAnswer(response) {
  if (response && !retriedStatus(response.status)) return null;
  const text = response ? await response.text().catch(() => "") : "";
  tallyAnswer(edgeRefusals, response, text);
  return { text };
}

export async function noteRefusal(response) {
  const text = await response.text().catch(() => "");
  const seen = refusalOf({ headers: response.headers, text });
  tallyRefusal(edgeRefusals, seen);
  return { ...seen, text };
}

export const readSaid = (read) => (read.status ? `HTTP ${read.status}` : read.detail || "no answer") +
  (read.refusal ? ` (${refusalBrief(read.refusal)})` : "");

export async function readStoredOnce(key) {
  try {
    const response = await fetch(
      ingestURL() + "?key=" + encodeURIComponent(key),
      {
        redirect: "error",
        headers: await ingestHeaders(),
      },
    ).finally(() => wireProgress.settled());
    const refusal = response.status === 403 ? await noteRefusal(response) : null;
    if (refusal) {
      return { payload: null, failed: true, status: 403, refusal, final: refusal.kind === "worker" };
    }
    if (!response.ok) {
      await noteAnswer(response);
      return { payload: null, failed: true, status: response.status };
    }
    const body = await response.json();

    if (body && body.status === "pending") {
      return { payload: null, absent: true, status: response.status };
    }
    return { payload: body, status: response.status };
  } catch (error) {
    await noteAnswer(null);
    return { payload: null, failed: true, status: 0, detail: error.message };
  }
}

async function keysAnswer(response) {
  const refusal = response.status === 403 ? await noteRefusal(response) : null;
  if (refusal) {
    return { keys: null, failed: true, status: 403, refusal, final: refusal.kind === "worker" };
  }
  if (!response.ok) {
    const noted = await noteAnswer(response);
    const seen = refusalOf({ headers: response.headers, text: noted ? noted.text : await response.text().catch(() => "") });
    return { keys: null, failed: true, status: response.status, code: seen.kind === "worker" ? seen.code : null };
  }
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!body || !body.keys || typeof body.keys !== "object") {
    return { keys: null, failed: true, status: response.status, detail: "the answer carried no keys" };
  }
  return { keys: body.keys, bytes: text.length, status: response.status, truncated: body.truncated === true };
}

async function probeStoredOnce(keys) {
  try {
    const response = await fetch(
      ingestURL() + "?keys=" + encodeURIComponent(keys.join(",")),
      {
        redirect: "error",
        headers: await ingestHeaders(),
      },
    );
    return await keysAnswer(response);
  } catch (error) {
    await noteAnswer(null);
    return { keys: null, failed: true, status: 0, detail: error.message };
  }
}

async function listStoredOnce(kinds) {
  try {
    const response = await fetch(
      ingestURL() + "?list=" + encodeURIComponent(kinds.join(",")),
      {
        redirect: "error",
        headers: await ingestHeaders(),
      },
    );
    return await keysAnswer(response);
  } catch (error) {
    await noteAnswer(null);
    return { keys: null, failed: true, status: 0, detail: error.message };
  }
}

async function readWithRetries(once, said, { retries = READ_RETRIES, pause = sleep, budget = null } = {}) {
  let read = await once();
  for (let attempt = 0; read.failed && !read.final && READ_RETRYABLE(read.status); attempt++) {
    const wait = budget
      ? publishRetryDelay(attempt, { retries, spentMs: budget.spentMs, budgetMs: budget.budgetMs })
      : publishRetryDelay(attempt, { retries, spentMs: publishRetrySpentMs });
    if (wait === null) break;
    if (budget) budget.spentMs += wait;
    else publishRetrySpentMs += wait;
    console.warn(`  read ${said}: ${readSaid(read)}` +
      ` — waiting ${wait}ms and reading again (retry ${attempt + 1} of ${retries})`);
    await pause(wait);
    const again = await once();
    read = again.failed ? again : { ...again, recovered: attempt + 1 };
  }
  return read;
}

export async function readStored(key, options = {}) {
  if (DRY_RUN) return { payload: null, absent: true, status: 0 };
  return readWithRetries(() => readStoredOnce(key), key, options);
}

export async function probeStored(keys, options = {}) {
  if (DRY_RUN) return { keys: null, failed: true, status: 0, detail: "dry run" };
  return readWithRetries(() => probeStoredOnce(keys), `${keys.length} key(s) at once`, options);
}

export const LEDGER_LIST_KINDS = Object.freeze(["card", "card-x", "hist"]);

export const ORACLE_LIST_KINDS = Object.freeze(["oracle"]);

export async function listStored(kinds = LEDGER_LIST_KINDS, options = {}) {
  if (DRY_RUN) return { keys: null, failed: true, status: 0, detail: "dry run" };
  return readWithRetries(() => listStoredOnce(kinds), `the ${kinds.join(", ")} listing`, options);
}

export function sessionArchiveKeys(sessionDate) {
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) return [];
  return [`scores:${sessionDate}`, `board:long:${sessionDate}`, `board:short:${sessionDate}`];
}

export async function retireSession(sessionDate, {
  remove = retire, retries = READ_RETRIES, pause = sleep,
} = {}) {
  const removed = [], absent = [], refused = [], kept = [];
  const keys = sessionArchiveKeys(sessionDate);
  const order = [...keys.filter((k) => !k.startsWith("scores:")),
    ...keys.filter((k) => k.startsWith("scores:"))];
  for (const key of order) {
    if (refused.length) { kept.push(key); continue; }
    let result = await remove(key);
    for (let attempt = 0; !(result && (result.ok || result.status === 404)) &&
        READ_RETRYABLE(result ? result.status : 0); attempt++) {
      const wait = publishRetryDelay(attempt, { retries, spentMs: publishRetrySpentMs });
      if (wait === null) break;
      publishRetrySpentMs += wait;
      console.warn(`  retire ${key}: HTTP ${result ? result.status : 0} — waiting ${wait}ms ` +
        `and asking again (retry ${attempt + 1} of ${retries})`);
      await pause(wait);
      result = await remove(key);
    }
    if (result && result.ok) removed.push(key);
    else if (result && result.status === 404) absent.push(key);
    else refused.push({ key, status: result ? result.status : 0 });
  }
  return { removed, absent, refused, kept };
}

export function summarize(payload) {
  if (Array.isArray(payload.rows)) return `${payload.rows.length} rows`;

  if (Array.isArray(payload.sectors)) return `${payload.sectors.length} sectors`;
  return "no rows";
}

export const ARCHIVE_RETENTION_DAYS = 126;

export const ARCHIVE_PRUNE_LOOKBACK_DAYS = 30;

export const ARCHIVE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function datedKey(side, sessionDate) {
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) return null;
  return `board:${side}:${sessionDate}`;
}

export function pruneKeys(sessionDate, {
  retentionDays = ARCHIVE_RETENTION_DAYS,
  lookbackDays = ARCHIVE_PRUNE_LOOKBACK_DAYS,
} = {}) {
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) return [];
  const t0 = Date.parse(sessionDate + "T00:00:00Z");
  if (!Number.isFinite(t0)) return [];
  const keys = [];
  for (let back = retentionDays + 1; back <= retentionDays + lookbackDays; back++) {
    const day = new Date(t0 - back * 86400000).toISOString().slice(0, 10);
    for (const side of ["long", "short"]) keys.push(`board:${side}:${day}`);
  }
  return keys;
}

export async function retire(key) {
  if (DRY_RUN) {
    console.log(`  [dry-run] retire ${key}`);
    return { ok: true, status: 0 };
  }
  try {

    await ingestWrites.acquire();
    const response = await fetch(
      ingestURL() + "?key=" + encodeURIComponent(key),
      {
        method: "DELETE",
        redirect: "error",
        headers: await ingestHeaders(),
      },
    );
    const refusal = response.status === 403 ? await noteRefusal(response) : null;
    if (!refusal) await noteAnswer(response);
    return { ok: response.ok, status: response.status, refusal };
  } catch (error) {
    await noteAnswer(null);
    return { ok: false, status: 0, message: error.message };
  }
}

export async function pruneArchive(sessionDate, options = {}) {
  const stale = pruneKeys(sessionDate, options);
  if (!stale.length) {
    console.log("prune: no session date, so no dated key is computable — skipped");
    return { removed: 0, refused: 0, abandoned: false };
  }
  let removed = 0, refused = 0, streak = 0, lastStatus = 0, abandoned = false;
  for (const key of stale) {
    const result = await retire(key);
    if (result.ok) { removed++; streak = 0; continue; }
    if (result.status === 404) { streak = 0; continue; }
    refused++; streak++; lastStatus = result.status;
    if (streak >= 3) { abandoned = true; break; }
  }
  console.log(
    `prune: ${stale.length} dated keys past ${ARCHIVE_RETENTION_DAYS} days named` +
    `, ${removed} removed` +
    (refused ? `, ${refused} refused (last HTTP ${lastStatus})` : "") +
    (abandoned
      ? " — ABANDONED after three consecutive refusals. The ingest route is" +
        " rejecting DELETE, so dated boards will accumulate until it accepts it."
      : ""),
  );
  return { removed, refused, abandoned };
}

const PUBLISH_RETRIES = 3;

const PUBLISH_RETRY_BUDGET_MS = 90_000;

let publishRetrySpentMs = 0;

let quotaFirstAt = 0;

export function resetPublishRetryBudget() {
  const spent = publishRetrySpentMs;
  publishRetrySpentMs = 0;
  quotaFirstAt = 0;
  return spent;
}

export const PUBLISH_RETRYABLE = new Set([403, 408, 429, 500, 502, 503, 504]);

export function publishRetryDelay(attempt, {
  retries = PUBLISH_RETRIES, budgetMs = PUBLISH_RETRY_BUDGET_MS, spentMs = 0,
} = {}) {
  if (!(attempt >= 0) || attempt >= retries) return null;
  const wait = 1000 * (attempt + 1) * (attempt + 1);
  return spentMs + wait > budgetMs ? null : wait;
}

export const publishedStore = Object.create(null);

let activeStages = null;

export function bindStages(stages) {
  activeStages = stages;
}

export const landedKeys = new Set();

const liveOnly = (key) => {
  if (LIVE_MODE && !/^live:[a-z]+(?::[a-z]+)?$/.test(key)) {
    throw new Error(`--live publishes live:* keys only, and ${key} is not one — the session archive is never ` +
      "written by the live layer");
  }
};

export const landedHashes = new Map();

function noteLanded(key, body) {
  landedKeys.add(key);
  if (LIVE_MODE || !reconcilable(key)) return;
  const seen = inspect(key, body);
  if (!seen.ok) { landedHashes.delete(key); return; }
  landedHashes.set(key, sha256Hex(seen.canonical).catch(() => null));
}

export const heldKeys = new Map();
const heldFirst = new Map();
const triedKeys = new Set();
const deferral = { cardX: false };

export function deferCardX(on) {
  deferral.cardX = Boolean(on);
}

const deferred = (key) => deferral.cardX && typeof key === "string" && key.startsWith("card-x:");

export function hold(key, payload) {
  liveOnly(key);
  publishedStore[key] = payload;
  if (activeStages) activeStages.note(key);
  if (!heldFirst.has(key)) heldFirst.set(key, payload);
  heldKeys.set(key, payload);
  console.log(EMIT || DRY_RUN ? `  [dry-run] held ${key}` : `  held ${key} for its one write`);
}

export async function flushHeld({ log = () => {} } = {}) {
  const out = { held: heldKeys.size, landed: 0, flushed: 0, failed: 0 };
  for (const [key, last] of [...heldKeys]) {
    heldKeys.delete(key);
    const first = heldFirst.get(key);
    heldFirst.delete(key);
    if (landedKeys.has(key)) { out.landed++; continue; }
    const bodies = [];
    for (const body of [publishedStore[key], last, first]) if (body !== undefined && !bodies.includes(body)) bodies.push(body);
    if (!triedKeys.has(key)) bodies.unshift(bodies[0]);
    let error = null;
    let sent = -1;
    for (let i = 0; i < bodies.length && sent < 0; i++) {
      try {
        publishedStore[key] = bodies[i];
        await send(key, bodies[i]);
        sent = i;
      } catch (refused) {
        error = refused;
      }
    }
    if (sent < 0) {
      out.failed++;
      log(`  ${key}: ${error.message}`);
      continue;
    }
    out.flushed++;
    if (activeStages) activeStages.note(key);
    if (bodies[sent] !== bodies[0]) log(`  ${key}: the later payload was refused (${error.message}), the one held before it landed instead`);
  }
  return out;
}

function refuseLeak(key, body) {
  const leak = publishRefusal(key, body);
  if (leak) {
    process.exitCode = 1;
    throw fixtureLeakError(leak, `publish ${key}`);
  }
}

export const WRITE_BATCH = Object.freeze({
  switchEnv: "FLOWS_WRITE_BATCH", items: 40, bytes: 1400 * 1024, keyRe: /^(?:card|card-x|hist|oracle|quotes):[A-Z][A-Z0-9.-]{0,9}$/,
});

export const writeBatchStats = { batches: 0, keys: 0, fellBack: 0, off: null };

const batchQueue = [];

let batchPumping = false;

let batchOff = null;

export function resetWriteBatch() {
  batchQueue.length = 0;
  batchOff = null;
  Object.assign(writeBatchStats, { batches: 0, keys: 0, fellBack: 0, off: null });
}

export function writeBatchOn(key, env = process.env) {
  if (EMIT || DRY_RUN || LIVE_MODE || batchOff) return false;
  if (String(env[WRITE_BATCH.switchEnv] ?? "").trim().toLowerCase() === "off") return false;
  return WRITE_BATCH.keyRe.test(key);
}

export function takeBatch(queue, { items = WRITE_BATCH.items, bytes = WRITE_BATCH.bytes } = {}) {
  const taken = [];
  const keys = new Set();
  let size = 0;
  for (let i = 0; i < queue.length && taken.length < items;) {
    const entry = queue[i];
    if (keys.has(entry.key)) break;
    if (taken.length && size + entry.wire.length > bytes) break;
    keys.add(entry.key);
    size += entry.wire.length;
    taken.push(entry);
    queue.splice(i, 1);
  }
  return taken;
}

async function sendBatch(entries) {
  const response = await fetch(ingestURL() + "?op=batch", {
    method: "POST", redirect: "error", headers: await ingestHeaders({ json: true }),
    body: JSON.stringify({ items: entries.map((e) => ({ key: e.key, payload: e.wire })) }),
  }).finally(() => wireProgress.settled());
  if (!response.ok) {
    await response.text().catch(() => "");
    return { status: response.status, results: null };
  }
  const answer = await response.json().catch(() => null);
  const results = answer && Array.isArray(answer.results) && answer.results.length === entries.length ? answer.results : null;
  return { status: response.status, results };
}

async function pumpBatches() {
  if (batchPumping) return;
  batchPumping = true;
  try {
    while (batchQueue.length) {
      await ingestWrites.acquire();
      const entries = takeBatch(batchQueue);
      if (!entries.length) continue;
      let out = { status: 0, results: null };
      try { out = await sendBatch(entries); } catch { out = { status: 0, results: null }; }
      if (!out.results) {
        batchOff = `the batch write answered HTTP ${out.status || "nothing"}`;
        writeBatchStats.off = batchOff;
        console.warn(`  ingest: ${batchOff}; this run writes one key a request from here`);
        for (const e of [...entries, ...batchQueue.splice(0)]) {
          writeBatchStats.fellBack++;
          send(e.key, e.payload).then(e.resolve, e.reject);
        }
        return;
      }
      writeBatchStats.batches++;
      entries.forEach((e, i) => {
        const r = out.results[i];
        if (r && r.ok === true && r.key === e.key) {
          writeBatchStats.keys++;
          noteLanded(e.key, e.body);
          console.log(`  published ${e.key}: ${summarize(e.payload)}, ${e.body.length} bytes (batched)`);
          e.resolve();
        } else {
          writeBatchStats.fellBack++;
          send(e.key, e.payload).then(e.resolve, e.reject);
        }
      });
    }
  } finally {
    batchPumping = false;
  }
}

function sendBatched(key, payload) {
  const body = JSON.stringify(payload);
  refuseLeak(key, body);
  const wire = wireText(key, body, process.env.FLOWS_CARDX_WIRE === "pack");
  return new Promise((resolve, reject) => {
    batchQueue.push({ key, payload, body, wire, resolve, reject });
    pumpBatches();
  });
}

export async function publish(key, payload) {
  if (deferred(key)) return hold(key, payload);
  liveOnly(key);
  triedKeys.add(key);
  publishedStore[key] = payload;
  if (activeStages) activeStages.note(key);
  return writeBatchOn(key) ? sendBatched(key, payload) : send(key, payload);
}

async function haveRequest(pairs) {
  let response;
  try {
    response = await fetch(ingestURL() + "?op=have", {
      method: "POST", redirect: "error", headers: await ingestHeaders({ json: true }),
      body: JSON.stringify({ items: pairs }),
    }).finally(() => wireProgress.settled());
  } catch {
    return { status: 0, need: null };
  }
  if (!response.ok) {
    await response.text().catch(() => "");
    return { status: response.status, need: null };
  }
  const answer = await response.json().catch(() => null);
  const have = answer && Array.isArray(answer.have) ? answer.have : null;
  const need = answer && Array.isArray(answer.need) ? answer.need : null;
  if (!have || !need || have.length + need.length !== pairs.length) return { status: response.status, need: null };
  const asked = new Set(pairs.map((p) => p.key));
  if (![...have, ...need].every((k) => asked.has(k))) return { status: response.status, need: null };
  return { status: response.status, need };
}

export function reconcileOff(env = process.env) {
  if (EMIT || DRY_RUN) return "a dry run writes nothing";
  if (LIVE_MODE) return "the live leg writes live keys only";
  if (String(env[RECONCILE.switchEnv] ?? "").trim().toLowerCase() === "off") return "the switch is off";
  return null;
}

export async function reconcile({ log = (line) => console.log(line) } = {}) {
  const out = { asked: 0, need: [], resent: 0, still: [], requests: 0, skipped: reconcileOff() };
  const done = () => ({ ...out, ...reconcileVerdict(out) });
  if (out.skipped) return done();
  const hashes = new Map();
  for (const key of reconcilePlan(landedKeys).keys) {
    const chash = landedHashes.has(key) ? await landedHashes.get(key) : null;
    if (typeof chash === "string") hashes.set(key, chash);
  }
  const ask = async (keys) => {
    const need = [];
    for (const chunk of chunksOf(keys, RECONCILE.items)) {
      await ingestWrites.acquire();
      const answer = await haveRequest(chunk.map((key) => ({ key, chash: hashes.get(key) })));
      out.requests++;
      if (!answer.need) return { failed: `the store answered HTTP ${answer.status || "nothing"} to the check` };
      need.push(...answer.need);
    }
    return { need };
  };
  const keys = [...hashes.keys()];
  if (!keys.length) return done();
  const first = await ask(keys);
  if (first.failed) { out.skipped = first.failed; return done(); }
  out.asked = keys.length;
  out.need = first.need;
  if (!first.need.length) return done();
  if (first.need.length > RECONCILE.resendMax) { out.still = first.need; return done(); }
  for (const key of first.need) {
    try {
      await send(key, publishedStore[key]);
      out.resent++;
    } catch (error) {
      log(`  reconcile ${key}: ${error.message}`);
    }
    const again = landedHashes.has(key) ? await landedHashes.get(key) : null;
    if (typeof again === "string") hashes.set(key, again);
  }
  const second = await ask(first.need);
  out.still = second.failed ? first.need : second.need;
  return done();
}

async function send(key, payload) {
  const plain = payload !== null && typeof payload === "object" && !Array.isArray(payload);
  const body = JSON.stringify(EMIT || DRY_RUN ? (plain ? { ...payload, fixture: true } : payload) : payload);
  if (EMIT || DRY_RUN) {
    if (EMIT) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(EMIT.replace(/\.json$/, "") + "-" + key.replace(":", "-") + ".json", body);
    }
    console.log(`  [dry-run] ${key}: ${summarize(payload)}, ${body.length} bytes`);
    landedKeys.add(key);
    return;
  }
  refuseLeak(key, body);
  const wire = wireText(key, body, process.env.FLOWS_CARDX_WIRE === "pack");
  let response, refusal = null, heard = null, lastDetail = "";
  for (let attempt = 0; ; attempt++) {

  await ingestWrites.acquire();
  response = await fetch(
    ingestURL() + "?key=" + encodeURIComponent(key),
    {
      method: "POST",

      redirect: "error",

      headers: await ingestHeaders({ json: true }),
      body: wire,
    },
  ).finally(() => wireProgress.settled());

  refusal = response.status === 403 ? await noteRefusal(response) : null;
  heard = refusal || await noteAnswer(response);
  const quotaWait = !response.ok && heard ? storeQuotaWait(response, heard.text, { firstAt: quotaFirstAt }) : null;
  if (quotaWait !== null) {
    quotaFirstAt = quotaFirstAt || QUOTA_WAIT.now();
    lastDetail = heard.text;
    console.warn(
      `  ingest ${key}: HTTP ${response.status} store_quota — the store's daily quota is spent and resets at 00:00 UTC; ` +
      `waiting ${Math.round(quotaWait / 1000)}s for it (a wait of at most ${Math.round(QUOTA_WAIT.maxMs / 60000)} min a run, ` +
      "not counted against the retry budget)");
    ingestWrites.defer(quotaWait);
    wireProgress.quiet(quotaWait);
    await sleep(quotaWait);
    attempt--;
    continue;
  }
  const wait = PUBLISH_RETRYABLE.has(response.status) && !(refusal && refusal.kind === "worker")
    ? publishRetryDelay(attempt, { spentMs: publishRetrySpentMs })
    : null;
  if (!response.ok && wait !== null) {
    lastDetail = heard ? heard.text : await response.text().catch(() => "");
    publishRetrySpentMs += wait;
    console.warn(
      `  ingest ${key}: HTTP ${response.status}${refusal ? ` (${refusalBrief(refusal)})` : ""} from ` +
      `${response.headers.get("server") || "unknown"} — waiting ${wait}ms and retrying ` +
      `(retry ${attempt + 1} of ${PUBLISH_RETRIES}; ` +
      `${Math.round(publishRetrySpentMs / 1000)}s of the run's ` +
      `${PUBLISH_RETRY_BUDGET_MS / 1000}s retry budget spent)`);

    ingestWrites.defer(wait);
    wireProgress.quiet(wait);
    await sleep(wait);
    continue;
  }
  break;
  }

  if (!response.ok) {

    const detail = (heard ? heard.text : await response.text().catch(() => "")) || lastDetail;
    const ray = response.headers.get("cf-ray") || "none";
    const server = response.headers.get("server") || "unknown";
    const failure = new Error(
      `ingest ${key} -> HTTP ${response.status}` +
      ` (server: ${server}, cf-ray: ${ray})` +
      (detail ? ` body: ${detail.slice(0, 300).replace(/\s+/g, " ")}` : " body: <empty>"),
    );

    failure.status = response.status;
    throw failure;
  }
  noteLanded(key, body);
  console.log(`  published ${key}: ${summarize(payload)}, ${body.length} bytes`);
}
