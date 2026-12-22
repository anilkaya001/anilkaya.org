import {
  easternDay, easternClock, easternInstant, closeMinutes, nextWeekdayDay, prevTradingDay, PHASE_MINUTES, LIVE_CLOCK,
} from "../../shared/flows-freshness.js";
import { timeMs } from "../../shared/flows-live.js";
import { LEDGER_LIMITS } from "../../shared/flows-ledger.js";
import { ledgerSum, LEDGER_TIERS } from "../../shared/flows-neuron-coverage.js";
import { LIVE_LOOP } from "./live.mjs";
import { fixtureNameIn } from "../../shared/flows-fixture-names.js";
import { HEALTH_LINES as EXTRAS_LINES, reasonsSaid } from "../../shared/flows-vendor-extras.js";

export const HEALTH = Object.freeze({
  focusCron: "3-58/5 13-21 * * MON-FRI",
  summaryCron: "15,45 * * * *",
  summaryStaleMin: 75,
  finalReadMin: 10,
  lastPassMin: 30,
  settleMin: 10,
  edge403: 24,
  retrySpentMs: 60_000,
  burst5xx: 5,
  coverage: 0.7,
});

export function republishRepair(sessionDate) {
  const next = DAY_RE.test(String(sessionDate || "")) ? nextWeekdayDay(sessionDate) : null;
  const when = next
    ? `before 09:30 ET on ${next}; from that open the pipeline refuses an in-progress session, and after that ` +
      `close it ranks ${next} instead, so ${sessionDate} can no longer be republished`
    : "before the next session's 09:30 ET open";
  return `REPAIR (${when}): GitHub → Actions → flows-pipeline → Run workflow → tick republish_session → ` +
    "Run workflow (from a shell: gh workflow run flows-pipeline.yml -f republish_session=true). Nothing else is needed.";
}

export const DISPATCH_ADVICE = Object.freeze({
  401: "renew GITHUB_DISPATCH_TOKEN",
  403: "give GITHUB_DISPATCH_TOKEN Actions read and write on this repository, or renew it",
  404: "GITHUB_DISPATCH_TOKEN cannot see this repository or its workflow: scope it to this repository (DEPLOY.md 10.0)",
  422: "GitHub rejected the ref or the inputs: check FLOWS_LIVE_REF and the workflow's inputs on main",
  other: "check GITHUB_DISPATCH_TOKEN and the workflow (DEPLOY.md 10.0)",
});

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, "0");

const CHALLENGE_RE = /_cf_chl_opt|\/cdn-cgi\/challenge-platform\/|<title>\s*Just a moment/i;
const BLOCK_RE = /Sorry, you have been blocked|Attention Required! \| Cloudflare|cf-error-details/i;
const CF_CODE_RES = [
  /error[\s_-]?code["']?\s*[:=]?\s*["']?(1\d{3})\b/i,
  /cf-error-code[^>]*>\s*(1\d{3})\b/i,
  /\bError\s+(1\d{3})\b/,
];
const RAYS_KEPT = 3;

const headerOf = (headers, name) => {
  try { return headers && typeof headers.get === "function" ? headers.get(name) : null; } catch { return null; }
};
const cleaned = (value, allowed, max) => {
  if (typeof value !== "string") return null;
  const out = value.replace(allowed, "").trim().slice(0, max);
  return out || null;
};

function cloudflareCode(text) {
  for (const re of CF_CODE_RES) {
    const m = re.exec(text);
    if (m) return m[1];
  }
  return null;
}

function workerErrorCode(text) {
  const body = text.trim();
  if (!body.startsWith("{") || body.length > 16384) return null;
  let parsed;
  try { parsed = JSON.parse(body); } catch { return null; }
  const error = parsed && typeof parsed === "object" ? parsed.error : null;
  if (!error || typeof error !== "object" || typeof error.code !== "string" || typeof error.message !== "string") return null;
  return /^[a-z][a-z0-9_]{0,39}$/.test(error.code) ? error.code : "unnamed";
}

export function refusalOf({ headers = null, text = "" } = {}) {
  const body = typeof text === "string" ? text : "";
  const mitigated = cleaned(String(headerOf(headers, "cf-mitigated") || "").toLowerCase(), /[^a-z_-]/g, 24);
  const seen = {
    mitigated,
    ray: cleaned(headerOf(headers, "cf-ray"), /[^A-Za-z0-9-]/g, 40),
    server: cleaned(headerOf(headers, "server"), /[^A-Za-z0-9 ._/-]/g, 40),
    type: cleaned(String(headerOf(headers, "content-type") || "").split(";")[0].toLowerCase(), /[^a-z0-9.+/-]/g, 60),
  };
  const code = cloudflareCode(body);
  if (!mitigated && !code) {
    const own = workerErrorCode(body);
    if (own) return { kind: "worker", code: own, ...seen };
  }
  if (mitigated === "challenge" || CHALLENGE_RE.test(body)) return { kind: "challenge", code: null, ...seen };
  if (mitigated || code || BLOCK_RE.test(body)) return { kind: "block", code, ...seen };
  return { kind: "unmarked", code: null, ...seen };
}

export const refusalLabel = (seen) => (seen.kind === "block" && seen.code ? `block ${seen.code}` : seen.kind);

export function refusalBrief(seen) {
  if (!seen) return "";
  if (seen.kind === "worker") return `the Worker's own ${seen.code}`;
  return refusalLabel(seen) + (seen.ray ? `, cf-ray ${seen.ray}` : ", no cf-ray");
}

export function refusalTally() {
  return { count: 0, kinds: {}, worker: {}, statuses: {} };
}

export const retriedStatus = (status) => status === 0 || status === 408 || status === 429 || status >= 500;

export function tallyAnswer(tally, response, text = "") {
  const status = response && Number.isInteger(response.status) ? response.status : 0;
  if (!tally || !retriedStatus(status)) return tally;
  const headers = response ? response.headers : null;
  const ray = cleaned(headerOf(headers, "cf-ray"), /[^A-Za-z0-9-]/g, 40);
  const code = cloudflareCode(typeof text === "string" ? text : "");
  const own = status >= 500 ? workerErrorCode(typeof text === "string" ? text : "") : null;
  const statuses = tally.statuses || (tally.statuses = {});
  const slot = statuses[status] || (statuses[status] = { n: 0, unrayed: 0, rays: [], codes: {}, codeRays: {},
    server: cleaned(headerOf(headers, "server"), /[^A-Za-z0-9 ._/-]/g, 40) });
  slot.n++;
  if (own) {
    slot.worker = slot.worker || {};
    slot.worker[own] = (slot.worker[own] || 0) + 1;
  }
  if (!ray) slot.unrayed++;
  const keep = (list) => { if (ray && list.length < RAYS_KEPT && !list.includes(ray)) list.push(ray); };
  if (code) {
    slot.codes[code] = (slot.codes[code] || 0) + 1;
    keep(slot.codeRays[code] || (slot.codeRays[code] = []));
  } else keep(slot.rays);
  return tally;
}

export function tallyRefusal(tally, seen) {
  if (!tally || !seen) return tally;
  if (seen.kind === "worker") {
    tally.worker[seen.code] = (tally.worker[seen.code] || 0) + 1;
    return tally;
  }
  tally.count++;
  const label = refusalLabel(seen);
  const slot = tally.kinds[label] || (tally.kinds[label] = { kind: seen.kind, code: seen.code, n: 0, rays: [],
    server: seen.server, mitigated: seen.mitigated });
  slot.n++;
  if (!slot.mitigated && seen.mitigated) slot.mitigated = seen.mitigated;
  if (!slot.server && seen.server) slot.server = seen.server;
  if (seen.ray && slot.rays.length < RAYS_KEPT && !slot.rays.includes(seen.ray)) slot.rays.push(seen.ray);
  return tally;
}

const SKIP_RULE = "the Skip rule for /api/flows/ingest in DEPLOY.md 10.0 item 3";
const DAILY_LIMIT = "the Workers Free plan's 100,000 requests a day ran out, and every request to the site counts: " +
  "it resets at 00:00 UTC, and Workers Paid removes the cap (DEPLOY.md 10.0 item 5)";
export const D1_QUOTA = "Cloudflare D1's Free-plan daily cap is spent (100,000 rows written or 5,000,000 rows read a day): " +
  "every read and write of the store fails until it resets at 00:00 UTC, and Workers Paid removes it (DEPLOY.md 10.0 item 5); " +
  "the row-read ceilings in tests/flows-reads-contract.mjs are what keeps the Worker itself under the read cap";
const WORKER_CODES = Object.freeze({ 1101: "the Worker threw", 1102: "the Worker ran over its CPU or memory limit" });
const rayNote = (slot) => (slot.rays.length ? `; Ray ID ${slot.rays.join(", ")}` : "; no cf-ray");

function blockRemedy(code) {
  if (code === "1027") return DAILY_LIMIT;
  if (code === "1020") return `a WAF custom rule blocks the route: ${SKIP_RULE}, placed above that rule, lets it through`;
  if (code === "1010") {
    return `Browser Integrity Check blocks the route: tick Browser Integrity Check in ${SKIP_RULE}, or turn it off ` +
      "(Security → Settings)";
  }
  if (["1005", "1006", "1007", "1008", "1009"].includes(code)) {
    return "an IP Access rule bans the runner's address, network or country: remove it (Security → WAF → Tools); " +
      "GitHub runners change address from run to run";
  }
  return `find the Ray ID in Security → Events; ${SKIP_RULE} covers custom rules, rate limiting, managed rules, ` +
    "Security Level and Browser Integrity Check, and Bot Fight Mode can only be turned off";
}

const were = (n, one, many) => (n === 1 ? `1 was ${one}` : `${n} were ${many}`);

export function edgeRemedy(label, slot) {
  const n = slot.n;
  if (slot.kind === "challenge") {
    return `HEALTH: ${were(n, "a Cloudflare challenge", "Cloudflare challenges")}, from Bot Fight Mode, a WAF rule or ` +
      "Security Level: turn Bot Fight Mode off (Security → Settings → Bot traffic), which the Free plan cannot skip, and keep " +
      `${SKIP_RULE} with Security Level and Browser Integrity Check ticked ` +
      `(${slot.mitigated ? "cf-mitigated: " + slot.mitigated : "a challenge page, no cf-mitigated"}${rayNote(slot)})`;
  }
  if (slot.kind === "block") {
    return `HEALTH: ${were(n, "a Cloudflare block", "Cloudflare blocks")} (${slot.code ? "error " + slot.code : "no error code"}` +
      `${slot.mitigated ? ", cf-mitigated: " + slot.mitigated : ""}${rayNote(slot)}): ${blockRemedy(slot.code)}`;
  }
  if (slot.kind === "unmarked" && slot.rays.length) {
    return `HEALTH: ${were(n, "a 403", "403s")} with neither a Cloudflare mitigation marker nor the Worker's JSON error ` +
      `(server ${slot.server || "unnamed"}${rayNote(slot)}): find the Ray ID in Security → Events`;
  }
  if (slot.kind === "unmarked") {
    return `HEALTH: ${were(n, "a 403", "403s")} with no cf-ray (server ${slot.server || "unnamed"}), so never through ` +
      "Cloudflare: something between the runner and the edge refused them";
  }
  return `HEALTH: ${were(n, "a 403", "403s")} of an unknown kind (${label}): ${SKIP_RULE}`;
}

const statusSlots = (statuses) => Object.entries(statuses || {}).map(([status, slot]) => [Number(status), slot])
  .filter(([status, slot]) => Number.isInteger(status) && slot && slot.n > 0).sort((a, b) => a[0] - b[0]);
const statusName = (status) => (status ? `HTTP ${status}` : "no answer");
const slotRays = (slot, codes = null) => (codes || [null, ...Object.keys(slot.codeRays || {})])
  .flatMap((c) => (c === null ? slot.rays : (slot.codeRays && slot.codeRays[c]) || []));
const rayList = (slots, pick = null) => [...new Set(slots.flatMap(([, s]) => slotRays(s, pick ? pick(s) : null)))]
  .slice(0, RAYS_KEPT);

function edgeNote(edge403, kinds, worker403, retrySpentMs, statuses) {
  const slots = Object.entries(kinds || {}).filter(([, s]) => s && s.n > 0).sort((a, b) => b[1].n - a[1].n);
  const named = slots.reduce((sum, [, s]) => sum + s.n, 0);
  const parts = slots.map(([label, s]) => `${label} ${s.n}${s.rays.length ? " (cf-ray " + s.rays.join(", ") + ")" : ""}`);
  if (edge403 > named) parts.push(`unclassified ${edge403 - named}`);
  const own = Object.entries(worker403 || {}).filter(([, n]) => n > 0);
  const ownN = own.reduce((sum, [, n]) => sum + n, 0);
  const others = statusSlots(statuses).map(([status, s]) => {
    const bits = Object.entries(s.codes || {}).map(([code, n]) => `error ${code} ${n}`);
    const rays = slotRays(s).slice(0, RAYS_KEPT);
    if (rays.length) bits.push("cf-ray " + rays.join(", "));
    if (status && s.unrayed) bits.push(s.unrayed === s.n ? "no cf-ray" : `${s.unrayed} with no cf-ray`);
    return `${statusName(status)} ${s.n}${bits.length ? " (" + bits.join("; ") + ")" : ""}`;
  });
  return `edge: ${edge403} ingest answer(s) of HTTP 403${parts.length ? " [" + parts.join("; ") + "]" : ""}, ` +
    `${(retrySpentMs / 1000).toFixed(1)} s of retry budget spent` +
    (ownN ? `; not counted: ${ownN} JSON 403(s) from the Worker itself (${own.map(([c, n]) => `${c} ${n}`).join(", ")}), ` +
      "refused by the Worker's own rules, not by the edge" : "") +
    (others.length ? `; other retried answers: ${others.join(", ")}` : "");
}

function statusRemedies(statuses) {
  const slots = statusSlots(statuses);
  const lines = [];
  const codeN = (slot, code) => Math.min((slot.codes && slot.codes[code]) || 0, slot.n - slot.unrayed);
  const through = (test, less = () => 0) => slots.filter(([s]) => s !== 0 && test(s))
    .map(([s, slot]) => [s, { ...slot, n: slot.n - slot.unrayed - less(slot) }]).filter(([, slot]) => slot.n > 0);
  const total = (list) => list.reduce((sum, [, slot]) => sum + slot.n, 0);
  const uncapped = (slot) => [null, ...Object.keys(slot.codeRays || {}).filter((c) => c !== "1027")];
  const rays = (list, pick = uncapped) => (rayList(list, pick).length ? `Ray ID ${rayList(list, pick).join(", ")}` : "no Ray ID kept");
  const capped = through(() => true).map(([s, slot]) => [s, { ...slot, n: codeN(slot, "1027") }]).filter(([, slot]) => slot.n > 0);
  if (capped.length) {
    lines.push(`HEALTH: ${were(total(capped), "an answer with Cloudflare error 1027", "answers with Cloudflare error 1027")} ` +
      `(${capped.map(([s, slot]) => `HTTP ${s} ${slot.n}`).join(", ")}; ${rays(capped, () => ["1027"])}): ${DAILY_LIMIT}`);
  }
  const rate = through((s) => s === 429, (slot) => codeN(slot, "1027"));
  if (rate.length) {
    lines.push(`HEALTH: ${were(total(rate), "an HTTP 429", "HTTP 429s")} through Cloudflare (${rays(rate)}): the ` +
      "Worker never answers the ingest route with 429, so a Cloudflare rate limiting rule refused the runner: " +
      `${SKIP_RULE} skips rate limiting rules`);
  }
  const slow = through((s) => s === 408, (slot) => codeN(slot, "1027"));
  if (slow.length) {
    lines.push(`HEALTH: ${were(total(slow), "an HTTP 408", "HTTP 408s")} through Cloudflare (${rays(slow)}): the ` +
      "Worker never answers the ingest route with 408, so the edge timed out waiting for the runner's request, or a " +
      `Cloudflare rule answers 408: ${SKIP_RULE} covers a rate limiting or custom rule, and a timeout is the network ` +
      "between GitHub and Cloudflare, which the retries absorb");
  }
  const quota = slots.filter(([s]) => s >= 500).reduce((sum, [, slot]) => sum + ((slot.worker && slot.worker.store_quota) || 0), 0);
  if (quota) {
    lines.push(`HEALTH: ${were(quota, "an ingest answer", "ingest answers")} carried the Worker's own store_quota: ${D1_QUOTA}`);
  }
  const failing = through((s) => s >= 500, (slot) => codeN(slot, "1027"));
  if (failing.length) {
    const glosses = Object.entries(WORKER_CODES).map(([code, gloss]) => [code, gloss,
      failing.reduce((sum, [, slot]) => sum + ((slot.codes && slot.codes[code]) || 0), 0)]).filter(([, , n]) => n > 0);
    lines.push(`HEALTH: ${were(total(failing), "an HTTP 5xx answer", "HTTP 5xx answers")} ` +
      `(${failing.map(([s, slot]) => `${s} ${slot.n}`).join(", ")}; ${rays(failing)}): the ingest route itself ` +
      "failed, so the Worker or D1 was failing, not a Cloudflare rule" +
      glosses.map(([code, gloss, n]) => `; ${n} carried error ${code}: ${gloss}`).join("") +
      "; the ingest lines above name each answer");
  }
  const silent = slots.filter(([s]) => s === 0);
  if (silent.length) {
    lines.push(`HEALTH: ${were(silent[0][1].n, "a request with no usable answer", "requests with no usable answer")} ` +
      "(the connection failed or timed out, or the body was not JSON): the network between the runner and the edge, " +
      "or a Worker that never answered; the ingest lines above name each error");
  }
  const unrayed = slots.filter(([s, slot]) => s !== 0 && slot.unrayed > 0);
  if (unrayed.length) {
    const n = unrayed.reduce((sum, [, slot]) => sum + slot.unrayed, 0);
    const servers = [...new Set(unrayed.map(([, slot]) => slot.server).filter(Boolean))];
    lines.push(`HEALTH: ${n} answer(s) (${unrayed.map(([s, slot]) => `${statusName(s)} ${slot.unrayed}`).join(", ")}) ` +
      `carried no cf-ray (server ${servers.length ? servers.join(", ") : "unnamed"}), so they never passed through ` +
      "Cloudflare: something between the runner and the edge answered them");
  }
  return lines;
}

export const QUOTA_WAIT = { maxMs: 20 * 60 * 1000, marginMs: 30 * 1000, lagWindowMs: 10 * 60 * 1000, lagStepMs: 60 * 1000, now: () => Date.now() };

export function storeQuotaWait(response, text, { now = QUOTA_WAIT.now(), firstAt = 0 } = {}) {
  if (!response || response.status !== 503) return null;
  if (workerErrorCode(typeof text === "string" ? text : "") !== "store_quota") return null;
  const seconds = Number(headerOf(response.headers, "retry-after"));
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const started = firstAt > 0 ? firstAt : now;
  const wait = Math.ceil(seconds * 1000) + QUOTA_WAIT.marginMs;
  if (now + wait - started <= QUOTA_WAIT.maxMs) return wait;
  const lagging = firstAt > 0 && now % DAY_MS < QUOTA_WAIT.lagWindowMs;
  return lagging && now + QUOTA_WAIT.lagStepMs - started <= QUOTA_WAIT.maxMs ? QUOTA_WAIT.lagStepMs : null;
}

export const burst5xx = (statuses) => statusSlots(statuses).filter(([status]) => status >= 500).reduce((sum, [, slot]) => sum + slot.n, 0);

function edgeFailures(edge403, kinds, retrySpentMs, statuses) {
  const burst = burst5xx(statuses);
  if (!(edge403 >= HEALTH.edge403 || retrySpentMs >= HEALTH.retrySpentMs || burst >= HEALTH.burst5xx)) return [];
  const spent = `${Math.round(retrySpentMs / 1000)} s of the 90 s budget`;
  const others = statusRemedies(statuses);
  if (!(edge403 > 0)) {
    const head = burst >= HEALTH.burst5xx && retrySpentMs < HEALTH.retrySpentMs
      ? `HEALTH: ${burst} ingest answers were HTTP 5xx (a burst of ${HEALTH.burst5xx} or more; retries spent ${spent})`
      : `HEALTH: ingest retries spent ${spent} with no edge 403`;
    if (others.length) return [head, ...others];
    return [`${head}: the ingest lines above name each answer; a 429 or 408 with a cf-ray is a Cloudflare rate ` +
      `limiting rule or an edge timeout (${SKIP_RULE}), and a 5xx or no answer is the Worker or D1 failing`];
  }
  const slots = Object.entries(kinds || {}).filter(([, s]) => s && s.n > 0).sort((a, b) => b[1].n - a[1].n);
  if (!slots.length) {
    return [`HEALTH: the edge answered ${edge403} ingest request(s) with HTTP 403 and retries spent ${spent}: ` +
      "add the WAF skip rule for /api/flows/ingest (DEPLOY.md 10.0 item 3)", ...others];
  }
  return [`HEALTH: the edge answered ${edge403} ingest request(s) with HTTP 403 and retries spent ${spent}`,
    ...slots.map(([label, slot]) => edgeRemedy(label, slot)), ...others];
}

export const LAB_SIGN_IN = Object.freeze({ warnDays: 120, failDays: 150, goneDays: 180 });
export const LAB_URL = "https://anilkaya.org/lab/";
export const OAUTH_CALLBACK = "https://anilkaya.org/auth/callback";
export const SIGN_IN_ADVICE = `Sign in to the Lab at ${LAB_URL} — Google deletes an OAuth client unused for about ` +
  `six months; keep the callback ${OAUTH_CALLBACK} registered.`;
const DAY_MS = 86400000;
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);

export function labCheck(clockRead, now) {
  const body = clockRead && !clockRead.failed && !clockRead.absent && clockRead.payload && typeof clockRead.payload === "object"
    ? clockRead.payload : null;
  if (!body) return { note: "lab: the clock could not be read, so the age of the Lab's last Google sign-in is unknown this run" };
  if (!Object.hasOwn(body, "labActiveAt")) {
    return { note: "lab: the Worker does not report the Lab's last Google sign-in (a Worker older than this check)" };
  }
  if (body.labActiveAt === null) {
    return { note: "lab: no Google sign-in to the Lab is on record (no Lab user, or no Lab tables), so the OAuth " +
      `client's idle time cannot be told; one sign-in at ${LAB_URL} starts the count` };
  }
  const at = timeMs(body.labActiveAt);
  if (!Number.isFinite(at)) return { note: "lab: the Worker's labActiveAt is unreadable, so the sign-in age is unknown" };
  const days = Math.max(0, Math.floor((now - at) / DAY_MS));
  const on = (d) => utcDay(at + d * DAY_MS);
  const last = `the latest Google sign-in to the Lab on record is ${utcDay(at)}, ${days} day${days === 1 ? "" : "s"} ago`;
  if (days >= LAB_SIGN_IN.failDays) {
    return { failure: `HEALTH: ${last}. ${SIGN_IN_ADVICE} ` + (days >= LAB_SIGN_IN.goneDays
      ? "Google may already have deleted it: if sign-in fails with deleted_client or invalid_client, create a Web " +
        `application OAuth client (Google Cloud console → APIs & Services → Credentials) with the callback ${OAUTH_CALLBACK}, ` +
        "then wrangler secret put GOOGLE_CLIENT_ID and wrangler secret put GOOGLE_CLIENT_SECRET."
      : `Google deletes it about ${on(LAB_SIGN_IN.goneDays)}.`) };
  }
  if (days >= LAB_SIGN_IN.warnDays) {
    return { warning: `WARNING: ${last}. ${SIGN_IN_ADVICE} This gate turns the nightly red from ${on(LAB_SIGN_IN.failDays)}.` };
  }
  return { note: `lab: the Lab's Google OAuth client was used within the last ${LAB_SIGN_IN.warnDays} days; nothing to do` };
}

const SEALED = Object.freeze([["lists", "list", "lists"], ["books", "book", "books"], ["asks", "set of questions", "sets of questions"]]);

export function sealCheck(clockRead) {
  const left = clockRead && !clockRead.failed && clockRead.payload && clockRead.payload.sealsLeft;
  if (!left || !SEALED.every(([k]) => Number.isInteger(left[k]))) return {};
  if (SEALED.every(([k]) => left[k] === 0)) return { note: "member key: every list, book and set of questions is under the new key; MEMBER_STATE_KEY_PREV can be deleted" };
  const [lists, books, asks] = SEALED.map(([k, one, many]) => left[k] + " " + (left[k] === 1 ? one : many));
  return { warning: `WARNING: ${lists}, ${books} and ${asks} are still sealed under the old member key; keep MEMBER_STATE_KEY_PREV until all read 0.` };
}

export function etTime(ms, day = null) {
  if (!Number.isFinite(ms)) return "never";
  const c = easternClock(ms);
  const d = easternDay(ms);
  return `${day && d !== day ? d + " " : ""}${pad(Math.floor(c.minutes / 60))}:${pad(c.minutes % 60)} ET`;
}

const readFailed = (read) => !read || read.failed;
const said = (read) => (read && read.status ? `HTTP ${read.status}` : "no answer");
const payloadOf = (read) => (read && !read.failed && !read.absent && read.payload && typeof read.payload === "object"
  ? read.payload : null);

const spread = (values, pick) => {
  const xs = (Array.isArray(values) ? values : []).filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  return xs.length ? pick(xs) : null;
};

const minutesOf = (ms) => Math.round(ms / 60000);
const isoMs = (iso) => timeMs(iso);
const spanOf = (endIso, gapMs, day) => {
  const end = isoMs(endIso);
  return Number.isFinite(end) ? `${etTime(end - gapMs, day)} to ${etTime(end, day)}` : "an unrecorded interval";
};

export function ledgerOf(clockRead) {
  const body = payloadOf(clockRead);
  const ledger = body && body.ledger && typeof body.ledger === "object" ? body.ledger : null;
  return ledger && Array.isArray(ledger.days) ? ledger : null;
}

export function runChecks(run) {
  if (!run || typeof run !== "object") return [];
  const n = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  const out = [];
  if (n(run.cardsFailed) > 0) {
    out.push(`HEALTH: ${n(run.cardsFailed)} card(s) failed to build or publish tonight; the run's "cards:" and ` +
      "\"cross-section cards:\" lines name each, and those tickers keep the previous dossier under a Stale chip until the next nightly");
  }
  if (n(run.deadlineSkipped) > 0) {
    out.push(`HEALTH: ${n(run.deadlineSkipped)} card(s) were skipped past the run's deadline: the nightly ran out of time before ` +
      "building them, so those names keep the previous dossier (a slow feed, or a nightly slower than the deadline was sized for)");
  }
  if (run.rosterWritten === false) {
    out.push("HEALTH: the roster was not written, so the next run cannot age or retire cards and probes the store to rebuild " +
      "its ledger; the stored roster stays at its older session");
  } else if (Number.isFinite(Number(run.planned)) && Number.isFinite(Number(run.rostered)) && Number(run.rostered) < Number(run.planned)) {
    const enriched = Number.isFinite(Number(run.enriched)) ? ` (${Number(run.enriched)} enriched)` : "";
    out.push(`HEALTH: the roster lists ${Number(run.rostered)} of the ${Number(run.planned)} names planned a card tonight${enriched}: ` +
      `${Number(run.planned) - Number(run.rostered)} card(s) never landed, and the ticker page serves those names an older dossier or a quote card`);
  }
  return out;
}

export function neuronChecks(ledger) {
  const failures = [], warnings = [], notes = [];
  if (!ledger || typeof ledger !== "object" || !Number.isFinite(Number(ledger.universe))) {
    notes.push("the run carries no Neuron coverage ledger (a pipeline older than this check)");
    return { failures, warnings, notes };
  }
  const n = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  const universe = n(ledger.universe);
  const parts = LEDGER_TIERS.filter((k) => n(ledger[k]) > 0).map((k) => `${k} ${n(ledger[k])}`).join(", ");
  notes.push(`neuron coverage ${ledger.sessionDate || ""}: ${universe} universe name(s) — ${parts || "none placed"}` +
    (ledger.screenIdeas ? `; the screen tier offers a family for ${n(ledger.screenIdeas.family)} and No position for ${n(ledger.screenIdeas.none)}` : ""));
  if (ledgerSum(ledger) !== universe) {
    failures.push(`HEALTH: the Neuron coverage ledger does not add up: its tiers place ${ledgerSum(ledger)} of ${universe} universe name(s), so some name ` +
      "has no reading and no reason (the ledger and the universe payload disagree about who is in the universe)");
  }
  if (n(ledger.missing) > 0) {
    failures.push(`HEALTH: ${n(ledger.missing)} of ${universe} universe name(s) have no Neuron reading tonight: the published universe payload carries ` +
      `${universe - n(ledger.missing)} of them (a payload refused over its byte budget or unreadable carries none), so the ticker page can say nothing about the rest; ` +
      "the run's \"universe:\" line and shed list say why");
  }
  const absent = Array.isArray(ledger.absentInputs) ? ledger.absentInputs : [];
  if (absent.length) {
    warnings.push(`WARNING: Neuron's screen tier read ${universe} name(s) without ${absent.join(", ")}: the universe payload carries no such column tonight` +
      (Array.isArray(ledger.shed) && ledger.shed.length ? ` (it shed ${ledger.shed.join(", ")} to fit its byte budget)` : "") + ", so those facts are withheld with that reason");
  }
  const readable = universe - n(ledger.unpriceable) - n(ledger.missing);
  if (universe > 0 && readable / universe < HEALTH.coverage) {
    warnings.push(`WARNING: Neuron could read ${readable} of ${universe} universe name(s) (${Math.round(readable / universe * 100)}%), under the ` +
      `${Math.round(HEALTH.coverage * 100)}% line: ${n(ledger.unpriceable)} carry no screener input at all`);
  }
  const eng = ledger.engine && typeof ledger.engine === "object" ? ledger.engine : null;
  if (eng && n(eng.expected) > 0 && n(eng.built) / n(eng.expected) < HEALTH.coverage) {
    warnings.push(`WARNING: Neuron: only ${n(eng.built)} of ${n(eng.expected)} board and focus card(s) carry an engine block ` +
      `(${Math.round(n(eng.built) / n(eng.expected) * 100)}%, under the ${Math.round(HEALTH.coverage * 100)}% line), so the rest read as unpriceable or family`);
  }
  return { failures, warnings, notes };
}

export function extrasChecks(extras) {
  const failures = [], warnings = [], notes = [];
  if (!extras || typeof extras !== "object" || !extras.health || typeof extras.health !== "object") return { failures, warnings, notes };
  const rows = Object.entries(extras.health);
  const pct = (e) => `${Math.round(Number(e.rate) * 1000) / 10}%`;
  const line = (id, e) => {
    const why = reasonsSaid(extras.reasons, id);
    return `${id} ${Number(e.bad)} of ${Number(e.attempted)} (${pct(e)})` + (why ? ` [${why}]` : "");
  };
  const failing = rows.filter(([, e]) => e && e.state === "fail");
  const eligible = new Set(Array.isArray(extras.eligible) ? extras.eligible : []);
  const bad = failing.filter(([id]) => eligible.has(id));
  const probation = failing.filter(([id]) => !eligible.has(id));
  const soft = rows.filter(([, e]) => e && e.state === "warn");
  const quiet = rows.filter(([, e]) => e && e.state === "report" && Number(e.bad) > 0);
  if (bad.length) {
    failures.push(`HEALTH: the feed extras came back in a shape the reducers do not read for ${bad.map(([id, e]) => line(id, e)).join(", ")}: ` +
      "the feed changed a field these parts rely on, so the stored extract is withheld for those names until a reducer is fixed");
  }
  if (probation.length) {
    warnings.push(`WARNING: feed extras shape: ${probation.map(([id, e]) => line(id, e)).join(", ")} is past the failing line but is not failed tonight: ` +
      `it has not yet had ${EXTRAS_LINES.matureNights} clean nights of ${EXTRAS_LINES.minAttempted} or more reads, or it already failed the night before`);
  }
  if (soft.length) {
    warnings.push(`WARNING: feed extras shape: ${soft.map(([id, e]) => line(id, e)).join(", ")} answered in a shape the reducers do not read`);
  }
  if (quiet.length) {
    notes.push(`feed extras under ${EXTRAS_LINES.minAttempted} attempts, reported not judged: ${quiet.map(([id, e]) => line(id, e)).join(", ")}`);
  }
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  notes.push(`feed extras: ${n(extras.calls)} call(s), ${n(extras.due)} due, ${n(extras.deferred)} deferred to a later night` +
    (n(extras.priorFailed) ? `, ${n(extras.priorFailed)} prior card-x unread` : ""));
  return { failures, warnings, notes };
}

export const MACRO_LINES = Object.freeze({ minAttempted: 10, badShare: 0.2, matureNights: 7 });

export function macroChecks(macro) {
  const failures = [], warnings = [], notes = [];
  if (!macro || typeof macro !== "object" || macro.build !== true) return { failures, warnings, notes };
  if (macro.address === true) {
    failures.push("HEALTH: the macro payload holds an address-shaped string (a wallet address or a transaction hash), which the site never stores");
  }
  if (macro.written !== true) {
    const text = "HEALTH: the macro payload was not written tonight while the macro build is on";
    if (Number(macro.priorClean) >= MACRO_LINES.matureNights) failures.push(text);
    else warnings.push("WARNING: macro: the payload was not written tonight, and it has not yet had " + MACRO_LINES.matureNights + " clean nights behind it");
  }
  const rows = Object.entries(macro.ops && typeof macro.ops === "object" ? macro.ops : {});
  const bad = rows.filter(([, o]) => o && Number(o.n) >= MACRO_LINES.minAttempted && Number(o.bad) / Number(o.n) > MACRO_LINES.badShare);
  if (bad.length) {
    warnings.push("WARNING: macro feed came back in a shape the reducers do not read for " + bad.map(([id, o]) => `${id} ${Number(o.bad)} of ${Number(o.n)}`).join(", "));
  }
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  notes.push(`macro: ${n(macro.calls)} call(s)`);
  return { failures, warnings, notes };
}

export const VOLAUDIT_LINES = Object.freeze({ warn: 0.10, fail: 0.25, minCompared: 50, shapeRate: 0.20, shapeMin: 20, matureNights: 7 });

export function volAuditGap(v) {
  const compared = Number(v && v.agree) + Number(v && v.differs);
  return compared > 0 ? Number(v.differs) / compared : null;
}

export function volAuditState(v) {
  const gap = volAuditGap(v);
  if (gap === null || Number(v.agree) + Number(v.differs) < VOLAUDIT_LINES.minCompared) return "report";
  if (gap > VOLAUDIT_LINES.fail) return "fail";
  if (gap > VOLAUDIT_LINES.warn) return "warn";
  return "ok";
}

export function volAuditStanding(state, prior, lines = VOLAUDIT_LINES) {
  const before = prior && Number.isInteger(prior.clean) && prior.clean > 0 ? prior.clean : 0;
  const wasFailing = Boolean(prior && prior.state === "fail");
  const clean = state === "ok" ? Math.min(before + 1, 99) : state === "report" ? Math.min(before, 99) : 0;
  return { state, clean, eligible: state === "fail" && before >= lines.matureNights && !wasFailing };
}

export function volAuditChecks(volaudit) {
  const failures = [], warnings = [], notes = [];
  if (!volaudit || typeof volaudit !== "object") return { failures, warnings, notes };
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const compared = n(volaudit.agree) + n(volaudit.differs);
  const gap = volAuditGap(volaudit);
  const state = volAuditState(volaudit);
  const pct = gap === null ? "n/a" : `${Math.round(gap * 1000) / 10}%`;
  if (state === "report") {
    notes.push(`engine cross-check under ${VOLAUDIT_LINES.minCompared} compared checks (${compared}), reported not judged`);
  } else if (state === "fail" && volaudit.eligible) {
    failures.push(`HEALTH: the engine cross-check differs on ${pct} of ${compared} compared checks (${n(volaudit.differs)}), past the ${Math.round(VOLAUDIT_LINES.fail * 100)}% line: ` +
      "the feed's own figures and the site's engine disagree, so one of them has moved");
  } else if (state === "fail" || state === "warn") {
    warnings.push(`WARNING: engine cross-check differs on ${pct} of ${compared} compared checks (${n(volaudit.differs)})` +
      (state === "fail" ? `: past the ${Math.round(VOLAUDIT_LINES.fail * 100)}% line but not failed tonight, because it has not had ${VOLAUDIT_LINES.matureNights} clean nights or it failed the night before` : ""));
  }
  const shape = volaudit.shape && typeof volaudit.shape === "object" ? volaudit.shape : {};
  const bad = Object.entries(shape).filter(([, o]) => o && n(o.n) >= VOLAUDIT_LINES.shapeMin && n(o.bad) / n(o.n) > VOLAUDIT_LINES.shapeRate);
  if (bad.length) {
    warnings.push(`WARNING: engine cross-check shape: ${bad.map(([id, o]) => `${id} ${n(o.bad)} of ${n(o.n)}`).join(", ")} answered in a shape the reducer does not read`);
  }
  notes.push(`engine cross-check: ${n(volaudit.names)} name(s), ${n(volaudit.agree)} agree, ${n(volaudit.differs)} differ, ${n(volaudit.nc)} not compared, ${n(volaudit.calls)} call(s)`);
  return { failures, warnings, notes };
}

export function ledgerChecks({ ledger, sessionDate, clock = null } = {}) {
  const failures = [], warnings = [], notes = [];
  const days = ledger && Array.isArray(ledger.days) ? ledger.days : null;
  if (!days) {
    notes.push("the Worker's clock carries no session ledger (a Worker older than this check)");
    return { failures, warnings, notes };
  }
  if (!days.length) {
    notes.push("the session ledger is empty: it starts with the first Tier 1 tick after the Worker that keeps it was deployed");
    return { failures, warnings, notes };
  }
  const row = days.find((d) => d && d.day === sessionDate);
  if (!row) {
    failures.push(`HEALTH: the session ledger holds ${days.length} day(s) but none for ${sessionDate}: not one Worker tick was ` +
      "recorded that day (is 1-59/5 13-21 * * MON-FRI registered? wrangler triggers deploy)");
    return { failures, warnings, notes };
  }
  const lenient = days.length === 1;
  const flag = (line) => (lenient ? warnings.push(`WARNING: ${line.replace(/^HEALTH: /, "")} (the ledger began this session, so its first interval may predate it)`)
    : failures.push(line));
  const t1 = row.tier1 || {}, focus = row.focus || {}, t2 = row.tier2 || {}, stale = row.stale || {};
  const limits = { t1: LEDGER_LIMITS.tier1Ms, focus: LEDGER_LIMITS.focusMs, t2: LEDGER_LIMITS.tier2Ms };
  const closeMin = closeMinutes(sessionDate, clock);
  if (t1.gapMs > limits.t1) {
    flag(`HEALTH: the Worker's rth cron did not tick for ${minutesOf(t1.gapMs)} min inside ${sessionDate}'s session ` +
      `(${spanOf(t1.gapEndAt, t1.gapMs, sessionDate)}), so live:market and every pill on it crossed the ${minutesOf(limits.t1)} min ` +
      "stale line (is 1-59/5 13-21 * * MON-FRI registered? Cloudflare's own status says whether its scheduler dropped firings)");
  } else if (t1.okGapMs > limits.t1) {
    flag(`HEALTH: Tier 1 went ${minutesOf(t1.okGapMs)} min without writing live:market (${spanOf(t1.okGapEndAt, t1.okGapMs, sessionDate)}) ` +
      `although the cron kept ticking (${t1.fail} tick(s) failed), past the ${minutesOf(limits.t1)} min stale line; the Worker's ` +
      "\"tier 1 read failed\" and \"live:market not written\" log lines say why");
  }
  if (focus.gapMs > limits.focus) {
    flag(`HEALTH: the focus cron went ${minutesOf(focus.gapMs)} min without writing live:focus (${spanOf(focus.gapEndAt, focus.gapMs, sessionDate)}), ` +
      `past its ${minutesOf(limits.focus)} min stale line (${focus.partial} tick(s) were partial, ${focus.fail} failed; its ` +
      "\"live:focus not written\" log lines say why a read was kept)");
  }
  if (t2.passes === 0) {
    flag(`HEALTH: no Tier 2 pass was recorded for ${sessionDate}: the live loop never ran, so every Actions-written key was ` +
      "stale from the open (DEPLOY.md 10.0 item 1 sets the token that lets the Worker start it)");
  } else if (t2.gapMs > limits.t2) {
    const opening = isoMs(t2.gapEndAt) - t2.gapMs <= easternInstant(sessionDate, PHASE_MINUTES.open) + 1000;
    flag(`HEALTH: Tier 2 went ${minutesOf(t2.gapMs)} min without a pass ${opening ? "from the open " : ""}(${spanOf(t2.gapEndAt, t2.gapMs, sessionDate)}), ` +
      `past the ${minutesOf(limits.t2)} min stale line: every Actions-written key read stale for ${minutesOf(t2.gapMs - limits.t2)}+ min of it ` +
      "(GitHub's scheduler starts the loop unless GITHUB_DISPATCH_TOKEN lets the Worker do it)");
  }
  const slot = LIVE_LOOP.slotMs / 60000;
  const expected = Math.floor((closeMin + LIVE_CLOCK.runAfterCloseMin - PHASE_MINUTES.open) / slot);
  if (t2.passes > 0 && t2.passes < HEALTH.coverage * expected) {
    warnings.push(`WARNING: Tier 2 made ${t2.passes} pass(es) in ${sessionDate}'s session against about ${expected} at one every ` +
      `${slot} min; the first came at ${etTime(isoMs(t2.firstAt), sessionDate)}`);
  }
  if (Number.isFinite(stale.overS) && stale.overS > 0) {
    warnings.push(`WARNING: ${stale.key || "a live key"} was ${minutesOf(stale.overS * 1000)} min past its stale line at the Worker's worst ` +
      `check (${stale.ticks} check(s) saw a lapse); the pill and the ticker said stale for that time`);
  }
  const at = (iso) => (iso ? etTime(isoMs(iso), sessionDate) : "never");
  notes.push(`ledger ${sessionDate}: ${row.ticks} tick(s); Tier 1 ${t1.ok} ok / ${t1.fail} failed, longest silence ` +
    `${minutesOf(t1.okGapMs)} min; focus ${focus.ok} ok / ${focus.partial} partial / ${focus.fail} failed, longest silence ` +
    `${minutesOf(focus.gapMs)} min; Tier 2 ${t2.passes} pass(es) from ${at(t2.firstAt)}, longest gap ${minutesOf(t2.gapMs)} min, ` +
    `${t2.failedCalls} of ${t2.calls} feed call(s) failed; worst lapse ${stale.overS > 0 ? stale.key + " " + minutesOf(stale.overS * 1000) + " min" : "none"}`);
  const previous = prevTradingDay(sessionDate, clock);
  const before = previous ? days.find((d) => d && d.day === previous) : null;
  const born = previous ? days.some((d) => d && d.day < previous) : false;
  if (before && born && before.ticks > 0 && !(before.nightly && before.nightly.at)) {
    failures.push(`HEALTH: no nightly landed for ${previous}: the ledger saw the Worker tick ${before.ticks} time(s) that day and no ` +
      `meta write followed, so scores:${previous}, the dated boards, the record and the score track hold no ${previous} session and ` +
      "cannot be republished now that a later session has opened; every nightly-class key read behind until this run");
  }
  return { failures, warnings, notes, row };
}

export function healthChecks({ sessionDate, now = Date.now(), clockRead = null, marketRead = null,
  focusRead = null, heartbeatRead = null, seriesRead = null, edge403 = 0, edgeKinds = null, worker403 = null, edgeStatuses = null, retrySpentMs = 0,
  night = null } = {}) {
  const failures = edgeFailures(edge403, edgeKinds, retrySpentMs, edgeStatuses);
  const notes = [edgeNote(edge403, edgeKinds, worker403, retrySpentMs, edgeStatuses)];
  const warnings = [];
  failures.push(...runChecks(night));
  const neuron = neuronChecks(night && night.neuron);
  failures.push(...neuron.failures);
  warnings.push(...neuron.warnings);
  notes.push(...neuron.notes);
  const extras = extrasChecks(night && night.extras);
  failures.push(...extras.failures);
  warnings.push(...extras.warnings);
  notes.push(...extras.notes);
  const macro = macroChecks(night && night.macro);
  failures.push(...macro.failures);
  warnings.push(...macro.warnings);
  notes.push(...macro.notes);
  const volaudit = volAuditChecks(night && night.volaudit);
  failures.push(...volaudit.failures);
  warnings.push(...volaudit.warnings);
  notes.push(...volaudit.notes);
  const lab = labCheck(clockRead, now);
  if (lab.failure) failures.push(lab.failure);
  if (lab.warning) warnings.push(lab.warning);
  if (lab.note) notes.push(lab.note);
  const seals = sealCheck(clockRead);
  if (seals.warning) warnings.push(seals.warning);
  if (seals.note) notes.push(seals.note);
  for (const [key, read] of [["clock", clockRead], ["live:market", marketRead], ["live:focus", focusRead], ["live:heartbeat", heartbeatRead],
    ["live:strips:series", seriesRead]]) {
    const held = payloadOf(read);
    const name = held ? fixtureNameIn(JSON.stringify(held)) : null;
    if (name) failures.push(`HEALTH: a stored payload names the fixture ticker ${name} (${key}); fixture data must never be stored in production`);
  }
  if (typeof sessionDate !== "string" || !DAY_RE.test(sessionDate)) {
    return { applies: false, why: "no session date", failures, warnings, notes };
  }
  const today = easternDay(now);
  const body = payloadOf(clockRead);
  const clock = body && body.clock && typeof body.clock === "object" ? body.clock : null;
  if (today !== sessionDate) {
    const held = ledgerOf(clockRead);
    if (held && !(clock && clock.tier1 && clock.tier1.why === "off")) {
      const late = ledgerChecks({ ledger: held, sessionDate });
      failures.push(...late.failures);
      warnings.push(...late.warnings);
      notes.push(...late.notes);
    }
    return { applies: false, why: `this run is for ${sessionDate} and today is ${today}; the live checks describe today`,
      failures, warnings, notes };
  }
  const sameDay = !!clock && clock.day === sessionDate;
  const closeMin = closeMinutes(sessionDate, sameDay ? clock : null);
  if (easternClock(now).minutes < closeMin + HEALTH.settleMin) {
    return { applies: false, why: `the ${sessionDate} session has not closed`, failures, warnings, notes };
  }
  const close = easternInstant(sessionDate, closeMin);
  const finalBy = close - HEALTH.finalReadMin * 60000;

  if (readFailed(clockRead) || !clock) {
    failures.push(`HEALTH: the Worker's clock could not be read (${readFailed(clockRead) ? said(clockRead) : "no clock"})`);
  } else {
    const tier1 = clock.tier1 && typeof clock.tier1 === "object" ? clock.tier1 : null;
    if (!Object.hasOwn(clock, "summaryAt")) {
      notes.push("the Worker's clock carries no summary telemetry (a Worker older than this check)");
    } else {
      const summaryAt = timeMs(clock.summaryAt);
      if (!Number.isFinite(summaryAt)) {
        failures.push(`HEALTH: the summary cron has never completed a firing (is ${HEALTH.summaryCron} registered? ` +
          "wrangler triggers deploy)");
      } else if (now - summaryAt > HEALTH.summaryStaleMin * 60000) {
        failures.push(`HEALTH: the summary cron last completed a firing at ${etTime(summaryAt, sessionDate)}, more than ` +
          `${HEALTH.summaryStaleMin} minutes before this check (is ${HEALTH.summaryCron} registered? if it is, its firings ` +
          "are dying: the Worker's logs say)");
      }
    }
    if (tier1 && tier1.why === "off") {
      notes.push("FLOWS_LIVE_MODE is off, so the live layer is not checked");
      return { applies: true, why: "live-off", failures, warnings, notes };
    }
    const kept = ledgerChecks({ ledger: ledgerOf(clockRead), sessionDate, clock: sameDay ? clock : null });
    failures.push(...kept.failures);
    warnings.push(...kept.warnings);
    notes.push(...kept.notes);
    const at = tier1 ? timeMs(tier1.at) : NaN;
    if (!sameDay) {
      failures.push(at >= close
        ? `HEALTH: Tier 1 ticked through ${etTime(at, sessionDate)} but never read the ${sessionDate} session: ` +
          `the Worker's clock still holds ${clock.day}`
        : `HEALTH: Tier 1 never ticked on ${sessionDate}: the Worker's clock still holds ${clock.day}`);
    } else if (clock.trading === 0) {
      failures.push(`HEALTH: Tier 1 closed ${sessionDate} as a holiday, but the feed printed a ${sessionDate} session`);
    }
    if (!tier1) notes.push("the Worker's clock carries no Tier 1 telemetry (a Worker older than this check)");
    else {
      if (typeof tier1.why === "string" && tier1.why.startsWith("error:")) {
        failures.push(`HEALTH: Tier 1's last tick failed with ${tier1.why}` + (tier1.why === "error:no-key"
          ? ": the Worker has no UW_API_KEY secret (wrangler secret put UW_API_KEY)" : ""));
      }
      if (sameDay && !(at >= close)) {
        failures.push(`HEALTH: Tier 1 last ticked at ${etTime(at, sessionDate)}, before the ${etTime(close)} close`);
      }
    }
    const refused = typeof clock.dispatchWhy === "string" ? /^refused:(4\d\d)$/.exec(clock.dispatchWhy) : null;
    if (refused) {
      failures.push(`HEALTH: GitHub refused the Worker's dispatch (${clock.dispatchWhy}): ` +
        (DISPATCH_ADVICE[refused[1]] || DISPATCH_ADVICE.other));
    } else if (clock.dispatchWhy === "no-token") {
      notes.push("dispatch: the Worker has no GITHUB_DISPATCH_TOKEN, so the Tier 2 loop chains itself and dispatches " +
        "the nightly with its own job token, GitHub's schedules being the backup; a supported mode, not a failure " +
        "(DEPLOY.md 10.0 item 1 and 10.5k)");
    }
  }

  const market = payloadOf(marketRead);
  if (readFailed(marketRead)) failures.push(`HEALTH: live:market could not be read (${said(marketRead)})`);
  else if (!market) failures.push("HEALTH: live:market has never been written");
  else {
    const readAt = timeMs(market.fresh && market.fresh.readAt);
    if (!(readAt >= finalBy)) {
      failures.push(`HEALTH: Tier 1 last wrote live:market at ${etTime(readAt, sessionDate)}, not by ${etTime(finalBy)}`);
    }
  }

  const focus = payloadOf(focusRead);
  if (readFailed(focusRead)) failures.push(`HEALTH: live:focus could not be read (${said(focusRead)})`);
  else if (!focus) {
    failures.push(`HEALTH: live:focus has never been written (is ${HEALTH.focusCron} registered? wrangler triggers deploy)`);
  } else {
    const readAt = timeMs(focus.fresh && focus.fresh.readAt);
    if (!(readAt >= finalBy)) {
      failures.push(`HEALTH: the focus cron last wrote live:focus at ${etTime(readAt, sessionDate)}, not by ` +
        `${etTime(finalBy)} (is ${HEALTH.focusCron} registered? its "live:focus not written" log lines say why a read was kept)`);
    }
  }

  const beat = payloadOf(heartbeatRead);
  const run = beat && beat.run && typeof beat.run === "object" ? beat.run : null;
  if (readFailed(heartbeatRead)) failures.push(`HEALTH: live:heartbeat could not be read (${said(heartbeatRead)})`);
  else if (!beat) failures.push(`HEALTH: no live pass for ${sessionDate}: live:heartbeat is absent`);
  else if (beat.session !== sessionDate) {
    failures.push(`HEALTH: no live pass for ${sessionDate}: the last Tier 2 pass was for ${beat.session || "no session"}`);
  } else if (run) {
    const calls = Number(run.calls) || 0;
    const failedCalls = Number(run.failedCalls) || 0;
    if (!(calls - failedCalls > 0)) {
      failures.push(`HEALTH: the last live pass for ${sessionDate} answered no feed call (${failedCalls} of ${calls} failed)`);
    }
    const finished = timeMs(run.finishedAt);
    if (!(finished >= close - HEALTH.lastPassMin * 60000)) {
      failures.push(`HEALTH: the last live pass for ${sessionDate} finished at ${etTime(finished, sessionDate)}, ` +
        "so Tier 2 stopped before the close");
    }
    const fill = run.prevFill && typeof run.prevFill === "object" ? run.prevFill : null;
    if (fill) {
      notes.push(fill.declined ? `day change: the last pass declined the ${fill.date} close (${fill.declined}), so rows without a feed prev_close have no change`
        : `day change: the last pass filled ${fill.n} null prev_close row(s) from the ${fill.date} close`);
    }
  }
  const series = payloadOf(seriesRead);
  const lag = series && series.session === sessionDate && series.lag && typeof series.lag === "object" ? series.lag : null;
  const columns = lag ? Math.max(0, ...["p50", "p90", "max"].map((k) => (Array.isArray(lag[k]) ? lag[k].filter((x) => typeof x === "number").length : 0))) : 0;
  if (columns) {
    const middle = (xs) => xs[Math.floor((xs.length - 1) / 2)];
    const top = (xs) => xs[xs.length - 1];
    notes.push(`live quote lag on ${sessionDate} over ${columns} fifteen-minute column(s): median of the medians ` +
      `${spread(lag.p50, middle)} s, worst 90th percentile ${spread(lag.p90, top)} s, worst ${spread(lag.max, top)} s` +
      (Array.isArray(lag.ahead) && lag.ahead.some((x) => typeof x === "number")
        ? lag.ahead.some((x) => x > 0)
          ? `, rows stamped ahead of the read in ${lag.ahead.filter((x) => x > 0).length} column(s), most ${Math.max(...lag.ahead.filter((x) => typeof x === "number"))} in one`
          : ", no row stamped ahead of the read"
        : "") +
      " (the distribution a frozen-feed rule is set against; none is enforced)");
  }
  return { applies: true, why: null, failures, warnings, notes };
}

export async function runHealthGate({ sessionDate, read, now = () => Date.now(), edge = null, dry = false,
  annotate = false, night = null, log = console.log, warn = console.warn } = {}) {
  if (dry) {
    log("health gate: skipped in a dry run, which reads no store");
    const neuron = neuronChecks(night && night.neuron);
    const extras = extrasChecks(night && night.extras);
    const macro = macroChecks(night && night.macro);
    const volaudit = volAuditChecks(night && night.volaudit);
    const failures = [...runChecks(night), ...neuron.failures, ...extras.failures, ...macro.failures, ...volaudit.failures];
    if (night) log(`  run facts: ${night.planned} planned, ${night.rostered} rostered, ${night.cardsFailed} failed, ${night.deadlineSkipped} skipped; ${failures.length} failure(s)`);
    if (night && night.neuron) for (const line of neuron.notes) log("  " + line);
    for (const line of neuron.warnings) warn(line);
    for (const line of extras.warnings) warn(line);
    for (const line of macro.warnings) warn(line);
    for (const line of volaudit.warnings) warn(line);
    for (const line of failures) warn(line);
    return { applies: false, failures, warnings: [...neuron.warnings, ...extras.warnings, ...macro.warnings, ...volaudit.warnings], notes: [...neuron.notes, ...extras.notes, ...volaudit.notes] };
  }
  const safe = async (key) => {
    try { return await read(key); } catch (error) {
      return { payload: null, failed: true, status: 0, detail: error && error.message ? error.message : String(error) };
    }
  };
  const [clockRead, marketRead, focusRead, heartbeatRead, seriesRead] = [await safe("clock"), await safe("live:market"),
    await safe("live:focus"), await safe("live:heartbeat"), await safe("live:strips:series")];
  const seen = { ...refusalTally(), retrySpentMs: 0, ...(typeof edge === "function" ? edge() : edge) };
  const verdict = healthChecks({ sessionDate, now: now(), clockRead, marketRead, focusRead, heartbeatRead, seriesRead, edge403: seen.count,
    edgeKinds: seen.kinds, worker403: seen.worker, edgeStatuses: seen.statuses, retrySpentMs: seen.retrySpentMs, night });
  log(`health gate: ${verdict.applies ? "checked" : "live checks skipped — " + verdict.why}; ` +
    `${verdict.failures.length} failure(s)` + (verdict.warnings.length ? `, ${verdict.warnings.length} warning(s)` : ""));
  for (const n of verdict.notes) log("  " + n);
  for (const line of verdict.warnings) warn(annotate ? `::warning title=${/^WARNING: Neuron/.test(line) ? "Neuron coverage" : /^WARNING: feed extras/.test(line) ? "Feed extras" : /^WARNING: engine cross-check/.test(line) ? "Engine cross-check" : "Lab sign-in"}::${line}` : line);
  for (const line of verdict.failures) warn(line);
  return verdict;
}

export const HEALTH_CODES = Object.freeze([
  ["edge-challenge", /Cloudflare challenge/, "the edge challenged the runner's ingest requests"],
  ["edge-block", /Cloudflare blocks?\b/, "the edge blocked the runner's ingest requests"],
  ["edge-403-unmarked", /neither a Cloudflare mitigation marker/, "ingest requests were refused with a 403 that carries no Cloudflare marker"],
  ["edge-403-no-ray", /403s? with no cf-ray/, "ingest requests were refused with a 403 that never passed through Cloudflare"],
  ["edge-403-unknown", /403s? of an unknown kind/, "ingest requests were refused with a 403 of an unknown kind"],
  ["edge-403", /with HTTP 403 and retries spent/, "the edge refused ingest requests with HTTP 403"],
  ["edge-1027", /error 1027/, "the edge answered with its daily request limit"],
  ["edge-429", /HTTP 429/, "the edge answered ingest requests with HTTP 429"],
  ["edge-408", /HTTP 408/, "the edge answered ingest requests with HTTP 408"],
  ["store-quota", /store_quota/, "the Worker's store refused ingest answers on its daily quota"],
  ["ingest-5xx", /HTTP 5xx/, "the ingest route answered with HTTP 5xx"],
  ["ingest-silent", /no usable answer/, "ingest requests got no usable answer"],
  ["ingest-unrayed", /carried no cf-ray/, "ingest answers never passed through Cloudflare"],
  ["ingest-retries", /ingest retries spent/, "ingest retries used most of their budget"],
  ["lab-sign-in", /Google sign-in to the Lab/, "the Lab's Google OAuth client has been idle past the failure line"],
  ["fixture-name", /names the fixture ticker/, "a stored payload names a fixture ticker"],
  ["cards-failed", /card\(s\) failed to build/, "cards failed to build or publish"],
  ["cards-skipped", /skipped past the run's deadline/, "cards were skipped past the run's deadline"],
  ["roster-unwritten", /roster was not written/, "the roster was not written"],
  ["roster-short", /the roster lists/, "the roster lists fewer names than were planned"],
  ["neuron-ledger", /coverage ledger does not add up/, "the Neuron coverage ledger does not add up"],
  ["neuron-missing", /have no Neuron reading tonight/, "universe names have no Neuron reading"],
  ["extras-shape", /feed extras came back in a shape/, "a feed extras part came back in a shape the reducers do not read"],
  ["macro-shape", /macro feed came back in a shape/, "a macro operation came back in a shape the reducers do not read"],
  ["macro-missing", /macro payload was not written/, "the macro payload was not written while the build is on"],
  ["macro-address", /address-shaped string/, "the macro payload holds an address-shaped string"],
  ["volaudit-gap", /engine cross-check differs on/, "the engine cross-check differs from the feed on too many checks"],
  ["volaudit-shape", /engine cross-check shape/, "a cross-check feed answered in a shape the reducer does not read"],
  ["ledger-empty", /session ledger holds/, "the session ledger has no row for the session"],
  ["ledger-rth", /rth cron did not tick/, "the Worker's rth cron missed ticks inside the session"],
  ["ledger-tier1", /without writing live:market/, "Tier 1 went too long without writing live:market"],
  ["ledger-focus", /focus cron went/, "the focus cron went too long without writing live:focus"],
  ["ledger-tier2-none", /no Tier 2 pass was recorded/, "no Tier 2 pass was recorded for the session"],
  ["ledger-tier2-gap", /Tier 2 went/, "Tier 2 went too long without a pass"],
  ["nightly-missing", /no nightly landed/, "the previous session's nightly never landed"],
  ["clock-unreadable", /clock could not be read/, "the Worker's clock could not be read"],
  ["summary-cron", /summary cron/, "the summary cron has not completed a recent firing"],
  ["tier1-session", /Tier 1 (?:ticked through|never ticked)/, "Tier 1 never read the session"],
  ["tier1-holiday", /as a holiday/, "Tier 1 closed the session as a holiday that the feed printed"],
  ["tier1-failed", /Tier 1's last tick failed/, "Tier 1's last tick failed"],
  ["tier1-early", /Tier 1 last ticked at/, "Tier 1 stopped before the close"],
  ["dispatch-refused", /refused the Worker's dispatch/, "GitHub refused the Worker's dispatch"],
  ["market-unread", /live:market (?:could not be read|has never been written)/, "live:market could not be read or was never written"],
  ["market-late", /last wrote live:market/, "live:market was not written near the close"],
  ["focus-unread", /live:focus (?:could not be read|has never been written)/, "live:focus could not be read or was never written"],
  ["focus-late", /focus cron last wrote/, "live:focus was not written near the close"],
  ["heartbeat-unread", /live:heartbeat could not be read/, "live:heartbeat could not be read"],
  ["pass-missing", /no live pass for/, "no Tier 2 pass was recorded for the session"],
  ["pass-failed", /answered no feed call/, "the last Tier 2 pass answered no feed call"],
  ["pass-early", /pass for [^ ]+ finished at/, "Tier 2 stopped before the close"],
]);

export function healthCodes(failures) {
  const counts = new Map();
  for (const line of Array.isArray(failures) ? failures : []) {
    const text = String(line);
    const hit = HEALTH_CODES.find(([, re]) => re.test(text));
    const code = hit ? hit[0] : "other";
    counts.set(code, (counts.get(code) || 0) + 1);
  }
  const said = new Map(HEALTH_CODES.map(([code, , text]) => [code, text]));
  said.set("other", "a gate failure that has no code of its own");
  return [...counts.entries()].map(([code, n]) => ({ code, n, text: said.get(code) }));
}
