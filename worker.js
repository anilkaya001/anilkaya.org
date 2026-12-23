import { signSession, verifySession, getCookie, cookie } from "./shared/session.js";
import {
  FLOWS_COOKIE, FLOWS_SESSION_TTL_SECONDS, LEARN_AUDIENCE, THROTTLE_SHARED_BUCKET,
  parseCredentials, readMembers, memberOf, throttleBucket, throttleAddress, loginNameKey, staleFailureCutoff, verifyCredential,
  signFlowsSession, verifyFlowsSession, isLearnAudience, isLocked, nextFailureState, sessionEpoch, timingSafeEqual,
} from "./shared/flows-auth.js";
import { ASSET_VERSION, FLOWS_PAGES, modelName, neuronProvenance, notFoundPage } from "./shared/flows-pages.js";
import { siteAhead, speculateOn, speculationHeader } from "./shared/flows-speculate.js";
import * as FLOWS_ASK from "./shared/flows-ask.js";
import { unheld } from "./shared/flows-ask-say.js";
import * as FLOWS_NEURON from "./shared/flows-neuron.js";
import * as FLOWS_SCREEN from "./shared/flows-neuron-screen.js";
import { sessionsBetween } from "./shared/flows-cross.js";
import { bookRows, runCardEngine, rankModeOf, engineState, engineStale, QUANT_CARD_VERSION } from "./shared/flows-quant-card.js";
import { cardCarry } from "./shared/flows-quant-engine.js";
import { AI_JUDGE_SHARE, RESET_SAID, aiCapNeurons, aiChain, aiCallSignature, cappedAi, readCallSignature, emptyNote, fallbackNote, intradayFloorMs, judgeModels, readChain, repliedGuard, retryableGuard, spendShape, thrownThenEmptyNote } from "./shared/flows-ai.js";
import { COURSE_STAGE_POINTS } from "./shared/course-points.js";
import { COURSE_BY_ID, COURSE_BY_SLUG, COURSE_TOPICS, SITE_ORIGIN } from "./shared/course-seo.js";
import { REVIEW_ITEM_BY_ID } from "./shared/review-manifest.js";
import { COURSE_STAGE_BY_ID, COURSE_STAGE_BY_VARIANT } from "./shared/stage-manifest.js";
import { SKILL_BY_ID } from "./shared/skill-manifest.js";
import { PROJECT_BY_ID } from "./shared/project-manifest.js";
import { MARKET_INDICES, MARKET_STALE_MS, marketRefreshDue, parseIndexQuote, buildSnapshot } from "./shared/markets.js";

import {
  rankChain, crossesEarnings, numOrNull, parseOptionSymbol, ivConvention, ivSurface, deskSmiles,
  hasNoEarnings, optionRoot, PRICING_RATE, DEFAULT_GATES, deskCarry, reportPrecedesSale,
} from "./shared/flows-premium.js";
import { stateOf, printOf, coherence } from "./shared/flows-basis.js";
import { etDayOf } from "./shared/flows-quant-time.js";
import { FRESH_CLASSES, isRefreshWindow, freshHeaders, pendingHeaders, phaseAt, easternDay, sessionOpen, shiftDay } from "./shared/flows-freshness.js";
import * as FLOWS_LIVE from "./shared/flows-live-worker.js";
import { tier2Tick } from "./server/flows-live-tier2.js";
import * as FLOWS_DOSSIER from "./shared/flows-dossier-worker.js";
import { TICKER_RE } from "./shared/flows-live.js";
import {
  HttpError, json, apiError, redirect, requireMethod, requireSameOrigin, requireMutationOwner, requireReadOwnerIfPresent,
  readBounded, readJSON, requireTicker, tickerParam, keepAlive, errorText, internalKey, edgeCache,
} from "./server/http.js";
import { logFailure } from "./server/log.js";
import { createRouter } from "./server/router.js";
import { flowsReadRows } from "./server/routes/flows-read.js";
import { flowsDeskRows } from "./server/routes/flows-desk.js";
import { flowsFlowlabRows, readClock as sessionClock, ttlFor as copyTtl, failTtlFor as failTtl } from "./server/routes/flows-flowlab.js";
import { flowsBarsRows } from "./server/routes/flows-bars.js";
import { createFlowlab } from "./server/flowlab.js";
import { flowsAiRows } from "./server/routes/flows-ai.js";
import { flowsReadyRows } from "./server/routes/flows-ready.js";
import { flowsPositioningRows } from "./server/routes/flows-positioning.js";
import { positioningMode } from "./shared/flows-pos-switch.js";
import { flowsEventRiskRows } from "./server/routes/flows-eventrisk.js";
import { eventRiskOpen } from "./shared/flows-er-switch.js";
import { flowsOracleRows } from "./server/routes/flows-oracle.js";
import { flowsIdentityRows, keepsOwnCache } from "./server/routes/flows-identity.js";
import { flowsOddsRows } from "./server/routes/flows-odds.js";
import { flowsLedgerRows, ledgerReader } from "./server/routes/flows-ledger.js";
import { flowsWorkRows } from "./server/routes/flows-work.js";
import { workViews } from "./server/work-views.js";
import * as WORK from "./shared/flows-work.js";
import * as WORK_RULE from "./shared/flows-work-rule.js";
import { flowsRotationRows } from "./server/routes/flows-rotation.js";
import { flowsFieldRows } from "./server/routes/flows-field.js";
import { flowsAheadRows } from "./server/routes/flows-ahead.js";
import { flowsClosesRows } from "./server/routes/flows-closes.js";
import { flowsPayoffsRows } from "./server/routes/flows-payoffs.js";
import { flowsSkyRows } from "./server/routes/flows-sky.js";
import { flowsFallRows } from "./server/routes/flows-fall.js";
import { flowsHeadlinesRows } from "./server/routes/flows-headlines.js";
import { flowsPushRows, pushAsks, pushReady } from "./server/routes/flows-push.js";
import { fallDayTick, readFallDayDoc, readFallDays, readFallRepeat } from "./server/fall-day.js";
import { fallOutTick, readFallRecord, withOutcomes } from "./server/fall-out.js";
import { fallDayDue } from "./shared/flows-fall-day.js";
import { flowsMacroRows } from "./server/routes/flows-macro.js";
import { buildLive, BOARD_FUTURES, BOARD_CRYPTO } from "./shared/flows-macro-live.js";
import { FX_PAIRS } from "./shared/flows-macro.js";
import { flowsMeRows, memberGate } from "./server/routes/flows-me.js";
import { flowsBookRows } from "./server/routes/flows-book.js";
import { BOOK_VAULT } from "./server/books.js";
import { flowsAskRows } from "./server/routes/flows-asks.js";
import { ASK_BOOK, askTick } from "./server/asks.js";
import { createMemberStore } from "./server/member-store.js";
import { flowsDispatchRows } from "./server/routes/flows-dispatch.js";
import { flowsPipelineRows } from "./server/routes/flows-pipeline.js";
import { createCallMeter, summarize as summarizeCalls } from "./shared/flows-call-meter.js";
import { flowsOpsRows } from "./server/routes/flows-ops.js";
import { flowsVoldeskRows } from "./server/routes/flows-voldesk.js";
import { flowsIngestRows } from "./server/routes/flows-ingest.js";
import { barOpen, dressed, flowsPageRows } from "./server/routes/flows-pages.js";
import { flowsFilmRows } from "./server/routes/flows-film.js";
import { flowsRtRows } from "./server/routes/flows-rt.js";
import { aiCall, aiDecide, pruneAiOutcomes } from "./server/ai.js";
import { createMeter, pruneAiHolds, spendFrom, spendStatements } from "./server/ai-meter.js";
import { nowReadTick, readNowBody } from "./server/neuron-now.js";
import { NIGHT_ROW_SQL, nightBody, nightReadTick } from "./server/neuron-night.js";
import { MARKET_SHARE, marketBody, marketMode, marketReadTick, readMarketRow } from "./server/market-read.js";
import { flowsMarketReadRows } from "./server/routes/flows-market-read.js";
import * as FLOWS_MARKET_ASK from "./shared/flows-market-ask.js";
import { VIEW_SQL, judgeTick, pruneJudge, readName, viewRow } from "./server/judge.js";
import { judgeMode, judgeOpen, nameView, readView, withJudged } from "./shared/flows-judge-view.js";
import { SECOND, guardOn, secondRead } from "./server/second-read.js";
import { splitSentences } from "./shared/flows-fall-note.js";
import { newsKey } from "./shared/flows-news.js";
import { askToolData, lookUp } from "./server/ask-tools.js";
import { applySchema } from "./server/schema.js";
import { chainFor } from "./shared/flows-ai-broker.js";
import { createFlowsStore, storedFrom } from "./server/store.js";
import * as FLOWS_READING from "./shared/flows-reading-worker.js";
import { LAB_SESSION_MS, recordSignIn } from "./shared/lab-sign-in.js";
import { nightlyFreshMeta, STRIP_FIELDS, stripValues, LIVE_BUDGET } from "./shared/flows-live.js";
import { readExpiryBreakdown } from "./shared/flows-positioning.js";
import { serveRt, railReadiness, keepFall, keepOfJob } from "./shared/flows-rt-routes.js";
import { RT_LIMITS, rtSwitches, rtIsOwner } from "./shared/flows-rt.js";
import { floorFundsMode } from "./shared/flows-floor-funds.js";
import { FUNDS_FILL } from "./shared/flows-floor-funds-live.js";
import { memberAllowed, memberId } from "./shared/flows-access.js";
import { partState } from "./shared/flows-vendor-extras.js";
import { vendorBase, vendorRedirected, vendorUrl, vendorMeter, newerMeter } from "./shared/flows-vendor-core.js";
import { pathFor } from "./shared/flows-vendor-ops.js";
import { rankShortCalls } from "./shared/flows-premium-rank.js";
import { gatherPages, chainCacheGet, chainCachePut, singleFlight, SC_PAGE_SIZE, SC_MAX_PAGES, SC_PAGES_DEFAULT } from "./server/desk-sc.js";

import { Pulse as RtPulse } from "./shared/flows-rt-hub.js";
import * as FLOWS_FALL_NOTE from "./shared/flows-fall-note.js";
import * as FLOWS_FALL_DEBRIEF from "./shared/flows-fall-debrief.js";
import * as FLOWS_FALL from "./shared/flows-fall.js";
import * as FLOWS_NOW from "./shared/flows-neuron-now.js";
import * as FLOWS_NIGHT from "./shared/flows-neuron-night.js";
import * as FLOWS_DAY from "./shared/flows-day-story.js";
import * as FLOWS_TOOLS from "./shared/flows-ask-tools.js";
import { readQuestion as readAsked } from "./shared/flows-ask-read.js";
import { EMPTY_TABLE as NO_NAMES, nameTable } from "./shared/flows-ask-read-names.js";
import { defOf, keyOfWords } from "./shared/flows-define.js";
import { askBar, stopSaid } from "./server/ask-bar.js";

export class Pulse extends RtPulse {
  noteFall(facts) {
    return fallNoteFor(this.env, facts);
  }

  loadFallRepeat() {
    return readFallRepeat(this.env);
  }
}

function createState() {
  return {
    marketRevalidation: null,
    refreshedMarketFlights: new WeakSet(),
    lastGoodStamped: new Map(),
    previews: new WeakSet(),
    flowsSchemaReady: false,
    flowsSchemaFlight: null,
    aiSettleFailed: false,
    aiRecorderFailed: false,
    dispatchCheckAt: 0,
    vendorMeter: createCallMeter(),
    keyCounter: null,
    scChains: new Map(),
    scFlights: new Map(),
    scRefreshes: new Map(),
    fundsFill: null,
    flowlabFlights: new Map(),
    barsFlights: new Map(),
    flowlabLogged: new Map(),
    askNames: null,
  };
}
const state = createState();

const COURSE_ASSET_PATH = "/lab/course";

const COURSE_EDGE_TTL_S = 60;
const LEGACY_COURSE_PATHS = new Set([
  "/lab/course", "/lab/course.html", "/lab/course/",
  "/lab/lesson", "/lab/lesson.html", "/lab/lesson/",
]);
const GENERATION_HEADER = "X-IEWT-Generation";
const MAX_SYNC_GENERATION = Number.MAX_SAFE_INTEGER;
const LEARNING_SYNC_SCHEMA_SQL =
  "CREATE TABLE IF NOT EXISTS learning_sync (" +
    "user_id TEXT PRIMARY KEY, " +
    "generation INTEGER NOT NULL DEFAULT 0 " +
      "CHECK (generation BETWEEN 0 AND 9007199254740991)" +
  ")";
const MASTERY_SCHEMA_SQL =
  "CREATE TABLE IF NOT EXISTS mastery (" +
    "user_id TEXT NOT NULL, item_id TEXT NOT NULL, " +
    "level INTEGER NOT NULL DEFAULT 0 CHECK (level BETWEEN 0 AND 5), " +
    "due_day TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 1000000), " +
    "correct INTEGER NOT NULL DEFAULT 0 CHECK (correct BETWEEN 0 AND 1000000), " +
    "last_result INTEGER CHECK (last_result IN (0, 1)), last_attempt_id TEXT, " +
    "last_day TEXT, " +
    "updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, item_id)" +
  ")";
const MASTERY_ATTEMPTS_SCHEMA_SQL =
  "CREATE TABLE IF NOT EXISTS mastery_attempts (" +
    "user_id TEXT NOT NULL, attempt_id TEXT NOT NULL, item_id TEXT NOT NULL, " +
    "correct INTEGER NOT NULL CHECK (correct IN (0, 1)), " +
    "hinted INTEGER NOT NULL CHECK (hinted IN (0, 1)), attempt_day TEXT NOT NULL, " +
    "applied INTEGER NOT NULL DEFAULT 0 CHECK (applied IN (0, 1)), " +
    "received_at INTEGER NOT NULL, PRIMARY KEY (user_id, attempt_id)" +
  ")";
const MASTERY_INDEX_SQL =
  "CREATE INDEX IF NOT EXISTS mastery_due_by_user ON mastery (user_id, due_day, item_id)";
const MASTERY_ATTEMPTS_RECEIVED_INDEX_SQL =
  "CREATE INDEX IF NOT EXISTS mastery_attempts_by_received ON mastery_attempts (received_at)";
const PLACEMENT_SCHEMA_SQL =
  "CREATE TABLE IF NOT EXISTS placement (" +
    "user_id TEXT PRIMARY KEY, " +
    "band TEXT NOT NULL CHECK (band IN ('foundation', 'applied', 'advanced')), " +
    "score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 15), " +
    "total INTEGER NOT NULL CHECK (total = 15), " +
    "completed_day TEXT NOT NULL, " +
    "recommended_topic TEXT NOT NULL CHECK (recommended_topic IN ('ols', 'iv2sls', 'did', 'var', 'panel', 'logit', 'gmm')), " +
    "updated_at INTEGER NOT NULL, " +
    "CHECK ((band='foundation' AND score BETWEEN 0 AND 6) OR " +
      "(band='applied' AND score BETWEEN 7 AND 11) OR " +
      "(band='advanced' AND score BETWEEN 12 AND 15))" +
  ")";
const ACADEMY_SCHEMA_SQL = Object.freeze([
  "CREATE TABLE IF NOT EXISTS progress_v3 (user_id TEXT NOT NULL, course_id TEXT NOT NULL, stage_id TEXT NOT NULL, completed_at INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','migration')), PRIMARY KEY (user_id, course_id, stage_id))",
  "CREATE INDEX IF NOT EXISTS progress_v3_by_user ON progress_v3 (user_id, course_id, completed_at)",
  "CREATE TABLE IF NOT EXISTS skill_mastery (user_id TEXT NOT NULL, skill_id TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 0 CHECK (level BETWEEN 0 AND 5), due_day TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 1000000), correct INTEGER NOT NULL DEFAULT 0 CHECK (correct BETWEEN 0 AND 1000000), last_result INTEGER CHECK (last_result IN (0,1)), last_attempt_id TEXT, last_day TEXT, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, skill_id))",
  "CREATE INDEX IF NOT EXISTS skill_mastery_due_by_user ON skill_mastery (user_id, due_day, skill_id)",
  "CREATE TABLE IF NOT EXISTS skill_attempts (user_id TEXT NOT NULL, attempt_id TEXT NOT NULL, skill_id TEXT NOT NULL, item_id TEXT NOT NULL, correct INTEGER NOT NULL CHECK (correct IN (0,1)), hinted INTEGER NOT NULL CHECK (hinted IN (0,1)), attempt_day TEXT NOT NULL, applied INTEGER NOT NULL DEFAULT 0 CHECK (applied IN (0,1)), received_at INTEGER NOT NULL, PRIMARY KEY (user_id, attempt_id))",
  "CREATE INDEX IF NOT EXISTS skill_attempts_by_received ON skill_attempts (received_at)",
  "CREATE TABLE IF NOT EXISTS learning_preferences (user_id TEXT PRIMARY KEY, active_path_id TEXT NOT NULL DEFAULT 'complete-core', session_minutes INTEGER NOT NULL DEFAULT 20 CHECK (session_minutes IN (10,20,45)), weekly_goal_minutes INTEGER NOT NULL DEFAULT 120 CHECK (weekly_goal_minutes BETWEEN 30 AND 1200), updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS project_progress (user_id TEXT NOT NULL, project_id TEXT NOT NULL, mode TEXT NOT NULL CHECK (mode IN ('guided','unguided')), done_json TEXT NOT NULL DEFAULT '[]', updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, project_id))",
]);
const SKILL_ATTEMPTS_RECEIVED_INDEX_SQL = ACADEMY_SCHEMA_SQL.find((sql) => sql.includes("skill_attempts_by_received"));
const PATH_IDS = new Set(["complete-core", "causal", "applied-micro", "time-series", "markets-risk"]);
const SESSION_MINUTES = new Set([10, 20, 45]);
const STAGE_KEY_BY_COURSE = Object.freeze(Object.fromEntries(Object.entries(COURSE_STAGE_BY_ID).map(([key, stage]) => [key, stage])));

const CSP_DIRECTIVES = Object.freeze([
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' https://cdn.jsdelivr.net https://static.cloudflareinsights.com",
  "connect-src 'self' wss://anilkaya.org https://cdn.jsdelivr.net https://cloudflareinsights.com",
  "worker-src 'self' blob:",
  "form-action 'self'",
  "upgrade-insecure-requests",
]);

function htmlCsp() {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  return CSP_DIRECTIVES.map((directive) => directive.startsWith("script-src ") ? directive + " 'nonce-" + nonce + "'" : directive).join("; ");
}

const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "geolocation=(), microphone=(), camera=(), payment=()",
  "X-Permitted-Cross-Domain-Policies": "none",
};

const ATTEMPT_LEDGER_TTL_MS = 48 * 60 * 60 * 1000;
const LAB_WRITE_PERIOD_S = 60;
const LOGIN_PERIOD_S = 60;

async function requireLabWrite(env, user) {
  if (await memberAllowed(env.LAB_WRITE, { username: user.id })) return;
  throw new HttpError(429, "rate_limited", "Too many saves in the last minute; they will retry shortly.",
    { "Retry-After": String(LAB_WRITE_PERIOD_S) });
}

async function pruneLoginFailures(env, now) {
  if (!env || !env.DB) return 0;
  try {
    const results = await env.DB.batch([
      env.DB.prepare(LOGIN_FAILURES_FIRST_INDEX_SQL),
      env.DB.prepare("DELETE FROM flows_login_failures WHERE first_at < ?").bind(staleFailureCutoff(now)),
    ]);
    return Number(results[1] && results[1].meta && results[1].meta.changes) || 0;
  } catch (error) {
    if (!/no such table/i.test(errorText(error))) logFailure("error", "login failure prune failed", {}, error);
    return 0;
  }
}

async function pruneAttemptLedgers(env, now) {
  if (!env || !env.DB) return 0;
  const cutoff = now - ATTEMPT_LEDGER_TTL_MS;
  let removed = 0;
  for (const [index, table] of [[MASTERY_ATTEMPTS_RECEIVED_INDEX_SQL, "mastery_attempts"], [SKILL_ATTEMPTS_RECEIVED_INDEX_SQL, "skill_attempts"]]) {
    try {
      const results = await env.DB.batch([
        env.DB.prepare(index),
        env.DB.prepare("DELETE FROM " + table + " WHERE received_at < ?").bind(cutoff),
      ]);
      removed += Number(results[1] && results[1].meta && results[1].meta.changes) || 0;
    } catch (error) {
      if (!/no such table/i.test(errorText(error))) logFailure("error", "attempt ledger prune failed", { table }, error);
    }
  }
  return removed;
}

const MEMBER_STATE_SCHEMA_SQL = Object.freeze([
  "CREATE TABLE IF NOT EXISTS member_state ( " +
    "member_id TEXT PRIMARY KEY NOT NULL CHECK (length(member_id) BETWEEN 3 AND 32 AND member_id NOT GLOB '*[^a-z0-9_.-]*'), " +
    "wl_kid INTEGER, " +
    "wl_iv TEXT, " +
    "wl_ct TEXT, " +
    "wl_ver INTEGER NOT NULL DEFAULT 0 CHECK (typeof(wl_ver) = 'integer' AND wl_ver >= 0), " +
    "device_only INTEGER NOT NULL DEFAULT 0 CHECK (device_only IN (0, 1)), " +
    "seen_ms INTEGER, " +
    "visit_ms INTEGER, " +
    "prev_seen_ms INTEGER, " +
    "updated_ms INTEGER NOT NULL, " +
    "CHECK ((wl_kid IS NULL) = (wl_iv IS NULL) AND (wl_iv IS NULL) = (wl_ct IS NULL)), " +
    "CHECK (wl_kid IS NULL OR (typeof(wl_kid) = 'integer' AND wl_kid BETWEEN 0 AND 4294967295)), " +
    "CHECK (wl_iv IS NULL OR (typeof(wl_iv) = 'text' AND length(wl_iv) = 16 AND wl_iv NOT GLOB '*[^A-Za-z0-9_-]*')), " +
    "CHECK (wl_ct IS NULL OR (typeof(wl_ct) = 'text' AND length(wl_ct) = 3520 AND wl_ct NOT GLOB '*[^A-Za-z0-9_-]*')), " +
    "CHECK (wl_ct IS NULL OR wl_ver >= 1), " +
    "CHECK (device_only = 0 OR wl_ct IS NULL), " +
    "CHECK ((seen_ms IS NULL) = (visit_ms IS NULL)), " +
    "CHECK (visit_ms IS NULL OR visit_ms <= seen_ms), " +
    "CHECK (prev_seen_ms IS NULL OR (visit_ms IS NOT NULL AND prev_seen_ms < visit_ms)) " +
    ")",
  "CREATE TABLE IF NOT EXISTS member_export ( " +
    "id INTEGER PRIMARY KEY, " +
    "member_id TEXT NOT NULL CHECK (length(member_id) BETWEEN 3 AND 32 AND member_id NOT GLOB '*[^a-z0-9_.-]*'), " +
    "page TEXT NOT NULL CHECK (length(page) BETWEEN 1 AND 32 AND page NOT GLOB '*[^a-z0-9-]*'), " +
    "n_rows INTEGER NOT NULL CHECK (typeof(n_rows) = 'integer' AND n_rows >= 0), " +
    "cols TEXT NOT NULL CHECK (length(cols) BETWEEN 1 AND 512 AND cols NOT GLOB '*[^a-z0-9_,]*'), " +
    "at_ms INTEGER NOT NULL CHECK (typeof(at_ms) = 'integer') " +
    ")",
  "CREATE INDEX IF NOT EXISTS member_export_by_member ON member_export (member_id, at_ms)",
  "CREATE INDEX IF NOT EXISTS member_export_by_at ON member_export (at_ms)",
  "CREATE TABLE IF NOT EXISTS member_books ( " +
    "member_id TEXT PRIMARY KEY NOT NULL CHECK (length(member_id) BETWEEN 3 AND 32 AND member_id NOT GLOB '*[^a-z0-9_.-]*'), " +
    "kid INTEGER NOT NULL CHECK (typeof(kid) = 'integer' AND kid BETWEEN 0 AND 4294967295), " +
    "iv TEXT NOT NULL CHECK (typeof(iv) = 'text' AND length(iv) = 16 AND iv NOT GLOB '*[^A-Za-z0-9_-]*'), " +
    "ct TEXT NOT NULL CHECK (typeof(ct) = 'text' AND length(ct) = 65536 AND ct NOT GLOB '*[^A-Za-z0-9_-]*'), " +
    "ver INTEGER NOT NULL CHECK (typeof(ver) = 'integer' AND ver >= 1), " +
    "updated_ms INTEGER NOT NULL " +
    ")",
  "CREATE TABLE IF NOT EXISTS member_asks ( " +
    "member_id TEXT PRIMARY KEY NOT NULL CHECK (length(member_id) BETWEEN 3 AND 32 AND member_id NOT GLOB '*[^a-z0-9_.-]*'), " +
    "kid INTEGER NOT NULL CHECK (typeof(kid) = 'integer' AND kid BETWEEN 0 AND 4294967295), " +
    "iv TEXT NOT NULL CHECK (typeof(iv) = 'text' AND length(iv) = 16 AND iv NOT GLOB '*[^A-Za-z0-9_-]*'), " +
    "ct TEXT NOT NULL CHECK (typeof(ct) = 'text' AND length(ct) = 20480 AND ct NOT GLOB '*[^A-Za-z0-9_-]*'), " +
    "ver INTEGER NOT NULL CHECK (typeof(ver) = 'integer' AND ver >= 1), " +
    "session TEXT CHECK (session IS NULL OR (length(session) = 10 AND session NOT GLOB '*[^0-9-]*')), " +
    "updated_ms INTEGER NOT NULL " +
    ")",
]);

const MARKET_SNAPSHOT_SCHEMA_SQL =
  "CREATE TABLE IF NOT EXISTS market_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, updated_at INTEGER NOT NULL)";

const LOGIN_FAILURES_FIRST_INDEX_SQL =
  "CREATE INDEX IF NOT EXISTS flows_login_failures_by_first ON flows_login_failures (first_at)";

const MARKET_FETCH_TIMEOUT_MS = 5000;
const YAHOO_ORIGINS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];

const setAttr = (name, value) => ({ element: (el) => el.setAttribute(name, value) });

const grouped = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

function requireSessionSecret(env) {
  if (typeof env.SESSION_SECRET !== "string" || !env.SESSION_SECRET) {
    throw new HttpError(503, "service_unavailable", "Account sync is temporarily unavailable");
  }
}

function requireGoogleConfig(env) {
  requireSessionSecret(env);
  if (typeof env.GOOGLE_CLIENT_ID !== "string" || !env.GOOGLE_CLIENT_ID ||
      typeof env.GOOGLE_CLIENT_SECRET !== "string" || !env.GOOGLE_CLIENT_SECRET) {
    throw new HttpError(503, "service_unavailable", "Google sign-in is temporarily unavailable");
  }
}

function normalizeDone(model, value) {
  if (!Object.hasOwn(COURSE_STAGE_POINTS, model)) return null;
  const weights = COURSE_STAGE_POINTS[model];
  if (!weights || !Array.isArray(value) || value.length > weights.length) return null;
  const done = [];
  const seen = new Set();
  for (const index of value) {
    if (!Number.isInteger(index) || index < 0 || index >= weights.length) return null;
    if (!seen.has(index)) { seen.add(index); done.push(index); }
  }
  return done.sort((a, b) => a - b);
}

function normalizeDay(value) {
  if (value == null || value === "") return null;
  const match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return undefined;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeActivityDay(value, now = Date.now()) {
  const day = normalizeDay(value);
  if (!day) return day;

  const latest = new Date(now + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return day <= latest ? day : undefined;
}

const PLACEMENT_BANDS = new Set(["foundation", "applied", "advanced"]);
const PLACEMENT_TOPICS = new Set(["ols", "iv2sls", "did", "var", "panel", "logit", "gmm"]);

function normalizePlacement(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !PLACEMENT_BANDS.has(value.band) || !PLACEMENT_TOPICS.has(value.recommendedTopic)) return null;
  const score = value.score;
  const total = value.total;
  const completedDay = normalizeActivityDay(value.completedDay);
  const expectedBand = score <= 6 ? "foundation" : score <= 11 ? "applied" : "advanced";
  if (!Number.isSafeInteger(score) || total !== 15 || score < 0 || score > total ||
      value.band !== expectedBand || !completedDay) return null;
  return { band: value.band, score, total, completedDay, recommendedTopic: value.recommendedTopic };
}

function progressFromRows(rows) {
  const progress = Object.create(null);
  for (const row of rows || []) {
    if (!Object.hasOwn(COURSE_STAGE_POINTS, row.model_id)) continue;
    try {
      const done = normalizeDone(row.model_id, JSON.parse(row.done_json || "[]"));
      if (done) progress[row.model_id] = { done };
    } catch {   }
  }
  return progress;
}

function normalizeGeneration(value) {
  const generation = Number(value);
  if (!Number.isSafeInteger(generation) || generation < 0) {
    throw new Error("Invalid learning sync generation");
  }
  return generation;
}

function generationHeaders(generation) {
  return { [GENERATION_HEADER]: String(generation) };
}

function throwResetRequired(generation) {
  throw new HttpError(
    409,
    "reset_required",
    "Learning progress was reset; refresh synchronized state and try again",
    generationHeaders(generation),
    { generation },
  );
}

async function learningBatch(env, userId, buildStatements) {
  const execute = () => env.DB.batch([
    env.DB.prepare(
      "INSERT INTO learning_sync (user_id, generation) VALUES (?, 0) " +
      "ON CONFLICT(user_id) DO NOTHING"
    ).bind(userId),
    ...buildStatements(),
  ]);

  try {
    return await execute();
  } catch (error) {

    const message = errorText(error);
    if (!/no such table:\s*(?:main\.)?learning_sync\b/i.test(message)) throw error;
    await env.DB.prepare(LEARNING_SYNC_SCHEMA_SQL).run();
    return execute();
  }
}

async function ensureMasterySchema(env) {
  await env.DB.batch([
    env.DB.prepare(MASTERY_SCHEMA_SQL),
    env.DB.prepare(MASTERY_ATTEMPTS_SCHEMA_SQL),
    env.DB.prepare(MASTERY_INDEX_SQL),
    env.DB.prepare(MASTERY_ATTEMPTS_RECEIVED_INDEX_SQL),
  ]);
}

async function addDayColumn(env, table) {
  try {
    await env.DB.prepare("ALTER TABLE " + table + " ADD COLUMN last_day TEXT").run();
  } catch (error) {
    const message = errorText(error);
    if (!/duplicate column name|no such table/i.test(message)) throw error;
  }
}
async function ensureDayColumns(env) {
  await addDayColumn(env, "mastery");
  await addDayColumn(env, "skill_mastery");
}

async function masteryBatch(env, userId, buildStatements) {
  try {
    return await learningBatch(env, userId, buildStatements);
  } catch (error) {
    const message = errorText(error);

    if (/(?:no such column|has no column named)[^\n]*\blast_day\b/i.test(message)) {
      await ensureDayColumns(env);
      return learningBatch(env, userId, buildStatements);
    }
    if (!/no such table:\s*(?:main\.)?mastery(?:_attempts)?\b/i.test(message)) throw error;
    await ensureMasterySchema(env);
    return learningBatch(env, userId, buildStatements);
  }
}

async function placementBatch(env, userId, buildStatements) {
  try {
    return await masteryBatch(env, userId, buildStatements);
  } catch (error) {
    const message = errorText(error);
    if (!/no such table:\s*(?:main\.)?placement\b/i.test(message)) throw error;
    await env.DB.prepare(PLACEMENT_SCHEMA_SQL).run();
    return masteryBatch(env, userId, buildStatements);
  }
}

async function ensureAcademySchema(env) {
  await env.DB.batch(ACADEMY_SCHEMA_SQL.map((statement) => env.DB.prepare(statement)));
}

async function academyBatch(env, userId, buildStatements) {
  try {
    return await placementBatch(env, userId, buildStatements);
  } catch (error) {
    const message = errorText(error);
    if (!/no such table:\s*(?:main\.)?(?:progress_v3|skill_mastery|skill_attempts|learning_preferences|project_progress)\b/i.test(message)) throw error;
    await ensureAcademySchema(env);
    return placementBatch(env, userId, buildStatements);
  }
}

async function marketOp(env, op) {
  try {
    return await op();
  } catch (error) {
    const message = errorText(error);
    if (!/no such table:\s*(?:main\.)?market_snapshot\b/i.test(message)) throw error;
    await env.DB.prepare(MARKET_SNAPSHOT_SCHEMA_SQL).run();
    return op();
  }
}

function marketQuoteOrigins(env) {
  const raw = env && typeof env.MARKET_QUOTE_ORIGIN === "string" ? env.MARKET_QUOTE_ORIGIN.trim().replace(/\/+$/, "") : "";
  return /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(raw) ? [raw] : YAHOO_ORIGINS;
}

async function fetchIndexQuote(index, origins) {
  for (const origin of origins) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), MARKET_FETCH_TIMEOUT_MS);
      let response;
      try {
        response = await fetch(
          origin + "/v8/finance/chart/" + encodeURIComponent(index.yahoo) + "?range=5d&interval=1d",
          { signal: controller.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; anilkaya.org market board)", "Accept": "application/json" } },
        );
      } finally {
        clearTimeout(timer);
      }
      if (!response.ok) continue;
      const quote = parseIndexQuote(index, await response.json());
      if (quote) return quote;
    } catch {   }
  }
  return null;
}

async function refreshMarketSnapshot(env) {
  const origins = marketQuoteOrigins(env);
  const settled = await Promise.allSettled(MARKET_INDICES.map((index) => fetchIndexQuote(index, origins)));
  const quotes = settled.map((r) => (r.status === "fulfilled" ? r.value : null)).filter(Boolean);
  if (!quotes.length) return null;
  const now = Date.now();
  const payload = JSON.stringify(buildSnapshot(quotes, now));
  await marketOp(env, () =>
    env.DB.prepare(
      "INSERT INTO market_snapshot (id, payload, updated_at) VALUES (1, ?, ?) " +
      "ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
    ).bind(payload, now).run(),
  );
  return payload;
}

const MARKET_FLIGHT_WAIT_MS = 2 * MARKET_FETCH_TIMEOUT_MS + 2000;

function startMarketFlight(env) {
  const flight = refreshMarketSnapshot(env).catch(() => null).then(async (refreshed) => {
    if (refreshed) { state.refreshedMarketFlights.add(flight); return refreshed; }
    const now = Date.now();
    const payload = JSON.stringify({ quotes: [], updatedAt: now });
    await marketOp(env, () => env.DB.prepare(
      "INSERT INTO market_snapshot (id, payload, updated_at) VALUES (1, ?, ?) " +
      "ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at",
    ).bind(payload, now).run()).catch(() => {});
    return payload;
  }).finally(() => { if (state.marketRevalidation === flight) state.marketRevalidation = null; });
  state.marketRevalidation = flight;
  return flight;
}

async function revalidateMarketSnapshot(env) {
  const since = Date.now();
  let abandoned = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const flight = state.marketRevalidation || startMarketFlight(env);
    const how = await FLOWS_LIVE.settledWithin(flight, MARKET_FLIGHT_WAIT_MS, () => state.marketRevalidation !== null && state.marketRevalidation !== flight);
    if (how === "settled") {
      if (abandoned) FLOWS_LIVE.flightAbandoned("market", since, abandoned, state.refreshedMarketFlights.has(flight));
      return flight;
    }
    if (how === "moved") continue;
    if (state.marketRevalidation === flight) { state.marketRevalidation = null; abandoned++; }
  }
  if (abandoned) FLOWS_LIVE.flightAbandoned("market", since, abandoned, false);
  return JSON.stringify({ quotes: [], updatedAt: Date.now() });
}

async function readMarketSnapshot(env) {
  try {
    return await marketOp(env, () => env.DB.prepare("SELECT payload, updated_at FROM market_snapshot WHERE id=1").first());
  } catch { return null; }
}

async function refreshMarketSnapshotIfDue(env, at = Date.now()) {
  const inWindow = isRefreshWindow(new Date(at));
  const row = inWindow ? null : await readMarketSnapshot(env);
  const age = row ? at - Number(row.updated_at) : Infinity;
  if (!marketRefreshDue(age, inWindow)) return null;
  return revalidateMarketSnapshot(env);
}

async function loadMarketSnapshot(env, ctx) {
  const row = await readMarketSnapshot(env);
  if (!row) return keepAlive(ctx, revalidateMarketSnapshot(env));
  if (Date.now() - Number(row.updated_at) > MARKET_STALE_MS) keepAlive(ctx, revalidateMarketSnapshot(env));
  return row.payload;
}

function masteryRecord(row) {
  if (!row || !Object.hasOwn(REVIEW_ITEM_BY_ID, row.item_id)) return null;
  const level = Number(row.level);
  const attempts = Number(row.attempts);
  const correct = Number(row.correct);
  const updatedAt = Number(row.updated_at);
  const dueDay = normalizeDay(row.due_day);
  if (!Number.isSafeInteger(level) || level < 0 || level > 5 || !dueDay ||
      !Number.isSafeInteger(attempts) || attempts < 0 || attempts > 1000000 ||
      !Number.isSafeInteger(correct) || correct < 0 || correct > attempts ||
      !Number.isSafeInteger(updatedAt) || updatedAt < 0) return null;
  return {
    level,
    dueDay,
    attempts,
    correct,
    lastResult: row.last_result == null ? null : Number(row.last_result) === 1,
    lastAttemptId: typeof row.last_attempt_id === "string" ? row.last_attempt_id : null,
    updatedAt,
  };
}

function skillMasteryRecord(row) {
  if (!row || !Object.hasOwn(SKILL_BY_ID, row.skill_id)) return null;
  const level = Number(row.level), attempts = Number(row.attempts), correct = Number(row.correct), updatedAt = Number(row.updated_at);
  const dueDay = normalizeDay(row.due_day);
  if (!Number.isSafeInteger(level) || level < 0 || level > 5 || !dueDay || !Number.isSafeInteger(attempts) || attempts < 0 || attempts > 1000000 || !Number.isSafeInteger(correct) || correct < 0 || correct > attempts || !Number.isSafeInteger(updatedAt) || updatedAt < 0) return null;
  return { level, dueDay, attempts, correct, lastResult: row.last_result == null ? null : Number(row.last_result) === 1, lastAttemptId: typeof row.last_attempt_id === "string" ? row.last_attempt_id : null, updatedAt };
}

function stableProgressFromRows(rows) {
  const progress = Object.create(null);
  for (const row of rows || []) {
    const key = `${row.course_id}:${row.stage_id}`;
    if (!Object.hasOwn(STAGE_KEY_BY_COURSE, key)) continue;
    if (!progress[row.course_id]) progress[row.course_id] = { done: [] };
    progress[row.course_id].done.push(row.stage_id);
  }
  for (const [courseId, value] of Object.entries(progress)) {
    value.done.sort((a, b) => STAGE_KEY_BY_COURSE[`${courseId}:${a}`].index - STAGE_KEY_BY_COURSE[`${courseId}:${b}`].index);
  }
  return progress;
}

function projectLegacyProgress(progress) {
  const stable = Object.create(null);
  for (const [courseId, value] of Object.entries(progress || {})) {
    if (!Array.isArray(value && value.done)) continue;
    for (const index of value.done) {
      const match = Object.values(COURSE_STAGE_BY_ID).find((stage) => stage.courseId === courseId && stage.index === index);
      if (!match) continue;
      if (!stable[courseId]) stable[courseId] = { done: [] };
      if (!stable[courseId].done.includes(match.id)) stable[courseId].done.push(match.id);
    }
  }
  return stable;
}

function unionStableProgress(primary, secondary) {
  const merged = Object.create(null);
  for (const source of [primary, secondary]) {
    for (const [courseId, value] of Object.entries(source || {})) {
      const set = new Set((merged[courseId] && merged[courseId].done) || []);
      for (const stageId of value.done || []) if (Object.hasOwn(STAGE_KEY_BY_COURSE, `${courseId}:${stageId}`)) set.add(stageId);
      merged[courseId] = { done: [...set].sort((a, b) => STAGE_KEY_BY_COURSE[`${courseId}:${a}`].index - STAGE_KEY_BY_COURSE[`${courseId}:${b}`].index) };
    }
  }
  return merged;
}

function mergeProjectedSkillMastery(stored, legacy) {
  const merged = { ...stored };
  for (const [itemId, record] of Object.entries(legacy || {})) {
    const item = REVIEW_ITEM_BY_ID[itemId];
    for (const skillId of (item && item.skillIds) || []) {
      if (!Object.hasOwn(SKILL_BY_ID, skillId)) continue;
      const previous = merged[skillId];
      if (!previous) { merged[skillId] = { ...record }; continue; }
      merged[skillId] = {
        level: Math.max(previous.level, record.level),
        dueDay: [previous.dueDay, record.dueDay].filter(Boolean).sort()[0] || null,
        attempts: Math.min(1000000, previous.attempts + record.attempts),
        correct: Math.min(1000000, previous.correct + record.correct),
        lastResult: previous.updatedAt >= record.updatedAt ? previous.lastResult : record.lastResult,
        lastAttemptId: previous.updatedAt >= record.updatedAt ? previous.lastAttemptId : record.lastAttemptId,
        updatedAt: Math.max(previous.updatedAt, record.updatedAt),
      };
    }
  }
  return merged;
}

function preferencesRecord(row) {
  return {
    activePathId: row && PATH_IDS.has(row.active_path_id) ? row.active_path_id : "complete-core",
    sessionMinutes: row && SESSION_MINUTES.has(Number(row.session_minutes)) ? Number(row.session_minutes) : 20,
    weeklyGoalMinutes: row && Number.isSafeInteger(Number(row.weekly_goal_minutes)) && Number(row.weekly_goal_minutes) >= 30 && Number(row.weekly_goal_minutes) <= 1200 ? Number(row.weekly_goal_minutes) : 120,
  };
}

function projectsFromRows(rows) {
  const projects = Object.create(null);
  for (const row of rows || []) {
    const project = PROJECT_BY_ID[row.project_id];
    if (!project || !["guided", "unguided"].includes(row.mode)) continue;
    try {
      const done = JSON.parse(row.done_json || "[]");
      if (!Array.isArray(done)) continue;
      projects[row.project_id] = { mode: row.mode, done: [...new Set(done.filter((taskId) => project.taskIds.includes(taskId)))] };
    } catch {   }
  }
  return projects;
}

function canonicalSkillItem(itemId) {
  return typeof itemId === "string" && Object.hasOwn(COURSE_STAGE_BY_VARIANT, itemId) ? COURSE_STAGE_BY_VARIANT[itemId] : itemId;
}

function validSkillItem(skillId, itemId) {
  if (itemId === `${skillId}:v1` || itemId === `${skillId}:v2` || itemId === `${skillId}:v3`) return true;
  const review = REVIEW_ITEM_BY_ID[itemId];
  if (review && Array.isArray(review.skillIds) && review.skillIds.includes(skillId)) return true;
  const stage = COURSE_STAGE_BY_ID[itemId];
  return !!(stage && Array.isArray(stage.skillIds) && stage.skillIds.includes(skillId));
}

async function loadMasterySnapshot(env, userId) {
  const results = await masteryBatch(env, userId, () => [
    env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id = ?").bind(userId),
    env.DB.prepare(
      "SELECT item_id, level, due_day, attempts, correct, last_result, last_attempt_id, updated_at " +
      "FROM mastery WHERE user_id = ? ORDER BY item_id"
    ).bind(userId),
  ]);
  const sync = results[1].results[0];
  if (!sync) throw new Error("Learning sync state is missing");
  const mastery = Object.create(null);
  for (const row of results[2].results || []) {
    const record = masteryRecord(row);
    if (record) mastery[row.item_id] = record;
  }
  return { mastery, generation: normalizeGeneration(sync.generation) };
}

function placementRecord(row) {
  if (!row) return null;
  return normalizePlacement({
    band: row.band,
    score: Number(row.score),
    total: Number(row.total),
    completedDay: row.completed_day,
    recommendedTopic: row.recommended_topic,
  });
}

async function loadPlacementSnapshot(env, userId) {
  const results = await placementBatch(env, userId, () => [
    env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id = ?").bind(userId),
    env.DB.prepare(
      "SELECT band, score, total, completed_day, recommended_topic FROM placement WHERE user_id = ?"
    ).bind(userId),
  ]);
  const sync = results[1].results[0];
  if (!sync) throw new Error("Learning sync state is missing");
  return {
    placement: placementRecord(results[2].results[0]),
    generation: normalizeGeneration(sync.generation),
  };
}

async function loadGeneration(env, userId) {
  const results = await learningBatch(env, userId, () => [
    env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id = ?").bind(userId),
  ]);
  const row = results[1].results[0];
  if (!row) throw new Error("Learning sync state is missing");
  return normalizeGeneration(row.generation);
}

async function mutationGeneration(request, env, userId) {
  const raw = request.headers.get(GENERATION_HEADER);
  if (raw === null || !/^(0|[1-9]\d*)$/.test(raw)) {
    throwResetRequired(await loadGeneration(env, userId));
  }
  const generation = Number(raw);
  if (!Number.isSafeInteger(generation) || generation < 0) {
    throwResetRequired(await loadGeneration(env, userId));
  }
  return generation;
}

async function loadProgressSnapshot(env, userId) {
  const results = await learningBatch(env, userId, () => [
    env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id = ?").bind(userId),
    env.DB.prepare(
      "SELECT model_id, done_json FROM progress WHERE user_id = ? ORDER BY model_id"
    ).bind(userId),
  ]);
  const syncResult = results[1];
  const progressResult = results[2];
  const sync = syncResult.results[0];
  if (!sync) throw new Error("Learning sync state is missing");
  return {
    generation: normalizeGeneration(sync.generation),
    progress: progressFromRows(progressResult.results),
  };
}

function derivedPointsSelectStatement(env, userId) {
  return env.DB.prepare(
    "WITH weights(model_id, stage_index, points) AS (" +
      "SELECT courses.key, CAST(stages.key AS INTEGER), CAST(stages.value AS INTEGER) " +
      "FROM json_each(?) AS courses, json_each(courses.value) AS stages" +
    "), completed(model_id, stage_index) AS (" +
      "SELECT DISTINCT p.model_id, CAST(done.value AS INTEGER) " +
      "FROM progress AS p, json_each(CASE WHEN json_valid(p.done_json) THEN p.done_json ELSE '[]' END) AS done " +
      "WHERE p.user_id=? AND done.type='integer'" +
    ") SELECT COALESCE(SUM(weights.points), 0) AS points FROM completed JOIN weights USING (model_id, stage_index)"
  ).bind(JSON.stringify(COURSE_STAGE_POINTS), userId);
}

async function loadStatsSnapshot(env, userId) {
  const read = async () => {

    const results = await learningBatch(env, userId, () => [
      env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id = ?").bind(userId),
      env.DB.prepare("SELECT streak, last FROM stats WHERE user_id = ?").bind(userId),
      derivedPointsSelectStatement(env, userId),
    ]);
    const sync = results[1].results[0];
    if (!sync) throw new Error("Learning sync state is missing");
    return {
      generation: normalizeGeneration(sync.generation),
      row: results[2].results[0] || null,
      points: Number(results[3].results[0]?.points) || 0,
    };
  };

  let snapshot = await read();
  let storedLast = normalizeActivityDay(snapshot.row && snapshot.row.last);
  if (snapshot.row && snapshot.row.last != null && !storedLast) {
    const poisonedLast = String(snapshot.row.last);
    const now = Date.now();
    await env.DB.prepare(
      "UPDATE stats SET streak=0, last=NULL, updated_at=MAX(COALESCE(updated_at, 0), ?) " +
      "WHERE user_id=? AND last=?"
    ).bind(now, userId, poisonedLast).run();
    snapshot = await read();
    storedLast = normalizeActivityDay(snapshot.row && snapshot.row.last);
  }

  const storedStreak = Number(snapshot.row && snapshot.row.streak);
  return {
    generation: snapshot.generation,
    stats: {
      points: snapshot.points,
      streak: Number.isSafeInteger(storedStreak) && storedStreak >= 0 ? Math.min(100000, storedStreak) : 0,
      last: storedLast || null,
    },
  };
}

function bootstrapLegacyStatements(env, userId) {
  return [
    derivedPointsSelectStatement(env, userId),
    env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id = ?").bind(userId),
    env.DB.prepare("SELECT model_id, done_json FROM progress WHERE user_id = ? ORDER BY model_id").bind(userId),
    env.DB.prepare("SELECT streak, last FROM stats WHERE user_id = ?").bind(userId),
    env.DB.prepare(
      "SELECT item_id, level, due_day, attempts, correct, last_result, last_attempt_id, updated_at " +
      "FROM mastery WHERE user_id = ? ORDER BY item_id"
    ).bind(userId),
    env.DB.prepare("SELECT band, score, total, completed_day, recommended_topic FROM placement WHERE user_id = ?").bind(userId),
  ];
}

function bootstrapAcademyStatements(env, userId) {
  return [
    env.DB.prepare("SELECT course_id, stage_id FROM progress_v3 WHERE user_id=? ORDER BY course_id, completed_at, stage_id").bind(userId),
    env.DB.prepare("SELECT skill_id, level, due_day, attempts, correct, last_result, last_attempt_id, updated_at FROM skill_mastery WHERE user_id=? ORDER BY skill_id").bind(userId),
    env.DB.prepare("SELECT active_path_id, session_minutes, weekly_goal_minutes FROM learning_preferences WHERE user_id=?").bind(userId),
    env.DB.prepare("SELECT project_id, mode, done_json FROM project_progress WHERE user_id=? ORDER BY project_id").bind(userId),
  ];
}

async function runBootstrapBatch(env, user, academy) {
  const build = () => academy
    ? [...bootstrapLegacyStatements(env, user.id), ...bootstrapAcademyStatements(env, user.id)]
    : bootstrapLegacyStatements(env, user.id);
  const batch = academy ? academyBatch : placementBatch;
  const parse = (results) => {
    const sync = results[2].results[0];
    if (!sync) throw new Error("Learning sync state is missing");
    return {
      generation: normalizeGeneration(sync.generation),
      points: Number(results[1].results[0]?.points) || 0,
      progress: progressFromRows(results[3].results),
      statsRow: results[4].results[0] || null,
      masteryRows: results[5].results || [],
      placementRow: results[6].results[0] || null,
      results,
    };
  };
  let snapshot = parse(await batch(env, user.id, build));
  let storedLast = normalizeActivityDay(snapshot.statsRow && snapshot.statsRow.last);
  if (snapshot.statsRow && snapshot.statsRow.last != null && !storedLast) {
    await env.DB.prepare(
      "UPDATE stats SET streak=0, last=NULL, updated_at=MAX(COALESCE(updated_at, 0), ?) " +
      "WHERE user_id=? AND last=?"
    ).bind(Date.now(), user.id, String(snapshot.statsRow.last)).run();
    snapshot = parse(await batch(env, user.id, build));
    storedLast = normalizeActivityDay(snapshot.statsRow && snapshot.statsRow.last);
  }
  snapshot.storedLast = storedLast;
  return snapshot;
}

function assembleLegacySnapshot(user, snapshot) {
  const storedStreak = Number(snapshot.statsRow && snapshot.statsRow.streak);
  const mastery = Object.create(null);
  for (const row of snapshot.masteryRows) {
    const record = masteryRecord(row);
    if (record) mastery[row.item_id] = record;
  }
  return {
    user,
    progress: snapshot.progress,
    stats: {
      points: snapshot.points,
      streak: Number.isSafeInteger(storedStreak) && storedStreak >= 0 ? Math.min(100000, storedStreak) : 0,
      last: snapshot.storedLast || null,
    },
    mastery,
    placement: placementRecord(snapshot.placementRow),
    generation: snapshot.generation,
  };
}

async function loadBootstrapSnapshot(env, user) {
  return assembleLegacySnapshot(user, await runBootstrapBatch(env, user, false));
}

async function loadAcademyBootstrapSnapshot(env, user) {
  const snapshot = await runBootstrapBatch(env, user, true);
  const legacy = assembleLegacySnapshot(user, snapshot);
  const results = snapshot.results;
  const storedSkills = Object.create(null);
  for (const row of results[8].results || []) {
    const record = skillMasteryRecord(row);
    if (record) storedSkills[row.skill_id] = record;
  }
  return {
    ...legacy,
    stableProgress: unionStableProgress(stableProgressFromRows(results[7].results), projectLegacyProgress(legacy.progress)),
    skillMastery: mergeProjectedSkillMastery(storedSkills, legacy.mastery),
    preferences: preferencesRecord(results[9].results[0]),
    preferencesStored: results[9].results.length > 0,
    projects: projectsFromRows(results[10].results),
  };
}

async function currentFlowsUser(request, env) {
  const token = getCookie(request, FLOWS_COOKIE);
  if (!token || !env.SESSION_SECRET) return null;
  return verifyFlowsSession(token, env.SESSION_SECRET, sessionEpoch(env), readMembers(env.FLOWS_CREDENTIALS));
}

async function readFlowsForm(request) {
  const bytes = await readBounded(request, 4096, "Request body too large");
  return new URLSearchParams(new TextDecoder().decode(bytes));
}

function flowsLoginResponse(env, message, status = 401, headers, name = "") {
  const out = new Headers(headers);
  out.set("Content-Type", "text/html; charset=utf-8");
  return new Response(dressed(FLOWS_PAGES.loginPage({ error: message, name }), env, false), { status, headers: out });
}

const FLOWS_LOGIN_LIMITED = "Too many attempts. Try again shortly.";

function flowsLoginLimited(env) {
  return flowsLoginResponse(env, FLOWS_LOGIN_LIMITED, 429, { "Retry-After": String(LOGIN_PERIOD_S) });
}

const FLOWS_STORE = createFlowsStore({ ensureFlowsTables: (env) => ensureFlowsTables(env) });
const readLedgerView = ledgerReader({ store: FLOWS_STORE, ensureFlowsTables: (env) => ensureFlowsTables(env), readLiveRows: (db, ids, at) => FLOWS_LIVE.readLiveRows(db, ids, at) });
const MEMBER_STORE = createMemberStore({ schemaSql: MEMBER_STATE_SCHEMA_SQL });
const memberSecrets = (env) => [env.MEMBER_STATE_KEY, env.MEMBER_STATE_KEY_PREV];
const readFlowsPayload = (env, key, trace) => FLOWS_STORE.read(env, key, trace);

function nightlyFreshHeaders(stored) {
  if (!stored || !stored.fresh) return {};
  return freshHeaders(stored.fresh, Date.now(), FLOWS_LIVE.memoizedClock()).headers;
}

const SPLIT_ENGINE_MARK = '"engine":{"status":"split"';

async function readCardWithEngine(env, ticker, trace = {}) {
  return cardWithEngine(env, ticker, await readFlowsPayload(env, "card:" + ticker, trace), trace);
}

async function cardWithEngine(env, ticker, stored, trace = {}) {
  if (stored === null) return { stored: null, card: null, unreadable: false };
  let card;
  try { card = JSON.parse(stored.payload); } catch { return { stored, card: null, unreadable: true }; }
  if (card && card.engine && card.engine.status === "split" && typeof card.engine.key === "string" &&
      card.engine.key === "card-x:" + ticker) {
    const extra = await readFlowsPayload(env, card.engine.key, trace);
    let block = null;
    if (extra) {
      try {
        const x = JSON.parse(extra.payload);
        block = x && x.sessionDate === card.sessionDate && x.engine && typeof x.engine === "object" ? x.engine : null;
      } catch { block = null; }
    }
    card.engine = block || (trace.failed ? { ...STORE_GONE, key: card.engine.key } : { status: "unreadable", key: card.engine.key });
  }
  return { stored, card, unreadable: false };
}

const STORE_QUOTA_RE = /exceeded D1's|free tier daily row|D1_ERROR[\s\S]*\b7500\b/i;
const isStoreQuota = (error) => STORE_QUOTA_RE.test(errorText(error));
const secondsToUtcMidnight = (now) => Math.max(60, Math.ceil((Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(),
  new Date(now).getUTCDate() + 1) - now) / 1000));

const STORE_GONE = Object.freeze({ status: "unavailable", reason: "store" });
const storeGone = () => new HttpError(503, "store_unreadable", "The store could not be read", { "Retry-After": "30" }, STORE_GONE);

const LAST_GOOD_TTL_MS = 24 * 3600 * 1000;
const LAST_GOOD_REFRESH_MS = 10 * 60 * 1000;
const LAST_GOOD_MAX_KEYS = 256;
const LAST_GOOD_PATHS = new Set(["board", "market", "events", "scoretrack", "calib", "dispersion", "relations", "meta", "flowalerts", "pulse", "political", "unusual",
  "movers", "sectors", "sector-premium", "universe", "regime", "ideas", "focus", "roster", "news", "record", "card", "card-x",
  "macro", "hist", "voldesk", "eventrisk"].map((name) => "/api/flows/" + name));

function lastGoodKey(request, url) {
  if (request.method !== "GET" || !LAST_GOOD_PATHS.has(url.pathname)) return null;
  let tail = "";
  if (url.pathname === "/api/flows/board") {
    const side = url.searchParams.get("side");
    tail = "?side=" + (side === "short" || side === "watch" ? side : "long");
  } else if (url.pathname === "/api/flows/card" || url.pathname === "/api/flows/card-x" || url.pathname === "/api/flows/hist") {
    const ticker = tickerParam(url);
    if (!TICKER_RE.test(ticker)) return null;
    tail = "?t=" + ticker;
  } else if (url.pathname === "/api/flows/relations") {
    if (url.searchParams.has("t")) {
      const ticker = tickerParam(url);
      if (!TICKER_RE.test(ticker)) return null;
      tail = "?t=" + ticker;
    }
  } else if (url.pathname === "/api/flows/eventrisk") {
    const part = url.searchParams.get("part");
    if (part === "sectors") tail = "?part=sectors";
    else if (part !== null) return null;
    else if (url.searchParams.has("t")) {
      const ticker = tickerParam(url);
      if (!TICKER_RE.test(ticker)) return null;
      tail = "?t=" + ticker;
    } else return null;
  } else if (url.pathname === "/api/flows/macro") {
    const part = url.searchParams.get("part") || "all";
    const sector = url.searchParams.get("sector") || "";
    if (!/^[a-z]{1,16}$/.test(part) || sector.length > 60) return null;
    tail = "?part=" + part + (sector ? "&sector=" + encodeURIComponent(sector) : "");
  }
  if (state.previews.has(request)) tail += (tail ? "&" : "?") + "judge=owner";
  return internalKey("lastgood", url.pathname.slice(1) + tail);
}

const JUDGED_PATHS = new Set(["/api/flows/news", "/api/flows/card"]);
async function notePreview(request, env, url) {
  if (JUDGED_PATHS.has(url.pathname) && judgeMode(env) === "owner" && isFlowsOwner(env, await currentFlowsUser(request, env))) state.previews.add(request);
}

function rememberLastGood(request, url, response, ctx, now = Date.now()) {
  const cache = edgeCache.handle();
  if (!cache || response.status !== 200 || !Number(response.headers.get("X-Payload-Updated")) || response.headers.has("X-Fresh-Last-Good")) return;
  const key = url.searchParams.has("cols") ? null : lastGoodKey(request, url);
  if (!key || !ctx || typeof ctx.waitUntil !== "function") return;
  const seen = state.lastGoodStamped.get(key.url);
  if (seen !== undefined && now - seen < LAST_GOOD_REFRESH_MS) return;
  if (seen === undefined && state.lastGoodStamped.size >= LAST_GOOD_MAX_KEYS) state.lastGoodStamped.delete(state.lastGoodStamped.keys().next().value);
  state.lastGoodStamped.set(key.url, now);
  try {
    const kept = new Response(response.clone().body, { status: 200, headers: response.headers });
    kept.headers.set("Cache-Control", "public, max-age=" + LAST_GOOD_TTL_MS / 1000);
    kept.headers.set("X-Last-Good-At", String(now));
    ctx.waitUntil(cache.put(key, kept).catch(() => state.lastGoodStamped.delete(key.url)));
  } catch {
    state.lastGoodStamped.delete(key.url);
  }
}

async function recallLastGood(request, url, now = Date.now()) {
  const cache = edgeCache.handle();
  const key = cache ? lastGoodKey(request, url) : null;
  if (!key) return null;
  const hit = await edgeCache.get(key);
  const storedAt = hit ? Number(hit.headers.get("X-Last-Good-At")) : NaN;
  if (!hit || !Number.isFinite(storedAt) || now - storedAt > LAST_GOOD_TTL_MS) return null;
  const out = new Response(hit.body, { status: 200, headers: hit.headers });
  out.headers.delete("X-Last-Good-At");
  out.headers.delete("X-Server-Now");
  out.headers.set("X-Fresh-State", "stale");
  out.headers.set("X-Fresh-Reason", "store");
  out.headers.set("X-Fresh-Last-Good", new Date(storedAt).toISOString());
  return out;
}

async function readServed(env, key) {
  const trace = {};
  const stored = await readFlowsPayload(env, key, trace);
  if (trace.failed) throw storeGone();
  return stored;
}

const LITE_SQL =
  "SELECT j.key AS i, p.updated_at, json_extract(p.payload, '$.sessionDate') AS session, " +
  "COALESCE(json_extract(p.payload, '$.readAt'), json_extract(p.payload, '$.generatedAt')) AS read_iso, " +
  "json_extract(p.payload, '$.generatedAt') AS generated, json_extract(p.payload, '$.n') AS n, " +
  "json_extract(p.payload, '$.units') AS units, " +
  "(SELECT json_group_object(c.key, json_extract(c.value, '$[' || j.key || ']')) FROM json_each(p.payload, '$.cols') c) AS cols, " +
  "(SELECT json_group_object(c.key, json_extract(c.value, '$[' || j.key || ']')) FROM json_each(p.payload, '$.pct') c) AS pct, " +
  "json_extract(p.payload, '$.sectors[' || json_extract(p.payload, '$.sec[' || j.key || ']') || ']') AS sector " +
  "FROM flows_payload p, json_each(p.payload, '$.t') j WHERE p.id = 'universe' AND j.value = ? LIMIT 1";
const GATE_SQL =
  "SELECT json_extract(r.value, '$.d') AS d, json_extract(r.value, '$.dte') AS dte FROM flows_payload p, " +
  "json_each(p.payload, '$.rows') r WHERE p.id = 'events' AND json_extract(r.value, '$.t') = ? " +
  "AND json_extract(r.value, '$.st') = 'gated' LIMIT 1";
const ROSTER_SQL =
  "SELECT json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.depth.\"' || ? || '\"') AS depth " +
  "FROM flows_payload WHERE id = 'roster'";
const KNOWN_SQL =
  "SELECT 1 AS k FROM flows_payload WHERE id = ?1 UNION ALL SELECT 1 FROM flows_payload p, json_each(p.payload, '$.t') j " +
  "WHERE p.id = 'universe' AND j.value = ?2 LIMIT 1";
const CLASS_TTL_S = 12 * 3600;
const parseOr = (text, fallback) => { try { const v = JSON.parse(text); return v && typeof v === "object" ? v : fallback; } catch { return fallback; } };

const firstRow = (res) => (res && res.results && res.results[0] ? res.results[0] : null);

function scheduledTonight(kind, row, now, clock) {
  if (!row || typeof row.depth !== "string" || typeof row.session !== "string") return false;
  if (kind === "hist" && (row.depth === "index" || row.depth === "fund")) return false;
  const phase = phaseAt(now, clock);
  if (!phase || (phase.phase !== "post" && phase.phase !== "closed") || phase.day !== phase.lastClosed) return false;
  const before = phaseAt(sessionOpen(phase.lastClosed), clock);
  return !!before && row.session === before.lastClosed;
}

function liteOf(ticker, r, g) {
  if (!r) return null;
  const units = parseOr(r.units, {}), cols = parseOr(r.cols, {});
  const u = {};
  for (const [k, v] of Object.entries(cols)) {
    const scale = Array.isArray(units[k]) ? Number(units[k][1]) : NaN;
    u[k] = Number.isFinite(v) && Number.isFinite(scale) && scale !== 0 ? v / scale : null;
  }
  return {
    v: 1, ticker, status: "ok", lite: true, depth: "universe", sessionDate: r.session, generatedAt: r.generated,
    sector: typeof r.sector === "string" ? r.sector : null, n: Number(r.n) || null, rank: Number(r.i) + 1,
    u, pct: parseOr(r.pct, {}), why: g ? "gated" : "not-covered",
    gate: g ? { earnings: typeof g.d === "string" ? g.d : null, dte: Number.isFinite(g.dte) ? g.dte : null } : null,
  };
}

function liteCard(ticker, r, g) {
  const card = liteOf(ticker, r, g);
  return card ? json(card, 200, nightlyFreshHeaders({ fresh: nightlyFreshMeta(r) })) : null;
}

const CLASS_RTH_MS = 15 * 60 * 1000;
const rowMeta = (at) => ({ readAt: at, session: easternDay(at), klass: "breadth", source: "ondemand" });

function rowCurrent(verdict, now, clock) {
  const at = Number(verdict.readAt);
  if (!(at > 0)) return false;
  const phase = phaseAt(now, clock);
  if (phase && phase.phase === "rth") return now - at <= CLASS_RTH_MS;
  return freshHeaders(rowMeta(at), now, clock).fresh.state !== "stale";
}

async function classifyTicker(env, ctx, ticker, allowed) {
  const cache = edgeCache.handle();
  const key = internalKey("class", ticker);
  const hit = await edgeCache.get(key);
  const now = Date.now();
  let held = null;
  if (hit) {
    const body = await hit.json().catch(() => null);
    if (body && typeof body.known === "boolean") {
      if (!body.known || rowCurrent(body, now, FLOWS_LIVE.memoizedClock(now))) return body;
      held = body.row && Number(body.readAt) > 0 ? body : null;
    }
  }
  if (!env.UW_API_KEY || !(await allowed())) return held;
  const raw = await uwFetch(env, pathFor("screener-stocks"), { ticker }).catch(() => null);
  const rows = raw && Array.isArray(raw.data) ? raw.data : Array.isArray(raw) ? raw : null;
  if (!rows) return held;
  const row = rows.find((x) => x && typeof x.ticker === "string" && x.ticker.trim().toUpperCase() === ticker) || null;
  const verdict = row ? { known: true, row, readAt: now } : { known: false };
  if (cache) {
    const store = new Response(JSON.stringify(verdict), { headers: {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${CLASS_TTL_S}` } });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(edgeCache.put(key, store));
    else await edgeCache.put(key, store);
  }
  return verdict;
}

function quoteCard(ticker, row, now) {
  const vals = stripValues(row, { at: now });
  const u = {};
  STRIP_FIELDS.forEach(([name], i) => { u[name] = vals[i]; });
  const text = (v, n) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
  const day = typeof row.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.date) ? row.date : easternDay(now);
  return { v: 1, ticker, status: "ok", lite: true, depth: "quote", sessionDate: day, generatedAt: new Date(now).toISOString(),
    nm: text(row.full_name, 40), type: text(row.issue_type, 24), sector: text(row.sector, 40), u, why: "not-covered" };
}

async function absentKey(env, ctx, kind, ticker, session) {
  const keyed = [env.DB.prepare(ROSTER_SQL).bind(ticker)];
  if (kind === "card") keyed.push(env.DB.prepare(LITE_SQL).bind(ticker), env.DB.prepare(GATE_SQL).bind(ticker));
  const now = Date.now();
  const { results, clock } = await FLOWS_LIVE.batchWithClock(env.DB, keyed, now);
  if (!results) throw storeGone();
  const [roster, uni, gate] = results;
  if (scheduledTonight(kind, firstRow(roster), now, clock)) return json({ ticker, status: "pending" });
  if (kind !== "card") return json({ ticker, status: "absent", why: "not-covered" });
  const lite = liteCard(ticker, firstRow(uni), firstRow(gate));
  if (lite) return lite;
  const { verdict, refused } = await classifyWatched(env, ctx, ticker, vendorGate(env, session));
  if (verdict && verdict.known) {
    return json(quoteCard(ticker, verdict.row, verdict.readAt), 200, freshHeaders(rowMeta(verdict.readAt), now, clock).headers);
  }
  if (!verdict && refused) {
    return json({ ticker, status: "unavailable", why: "throttled" }, 200,
      { ...pendingHeaders("nightly", now, clock), "X-Fresh-Reason": "throttled", "Cache-Control": "no-store",
        "Retry-After": String(MEMBER_VENDOR_PERIOD_S) });
  }
  return json({ ticker, status: "absent", why: verdict ? "unknown" : "not-covered" });
}

async function classifyWatched(env, ctx, ticker, allowed) {
  let refused = false;
  const watched = async () => {
    const yes = await allowed();
    if (!yes) refused = true;
    return yes;
  };
  const verdict = await classifyTicker(env, ctx, ticker, watched);
  return { verdict, refused };
}

async function vendorAdmission(env, ctx, ticker, allowed) {
  const { verdict, refused } = await classifyWatched(env, ctx, ticker, allowed);
  if (verdict) return verdict.known ? "known" : "unknown";
  return refused ? "refused" : "open";
}

async function vendorAdmits(env, ctx, ticker, allowed) {
  return (await vendorAdmission(env, ctx, ticker, allowed)) !== "unknown";
}

async function tapeAdmission(env, ctx, ticker, allowed) {
  const cache = edgeCache.handle();
  const key = internalKey("tape-admit", ticker);
  const hit = await edgeCache.get(key);
  if (hit && (await hit.text().catch(() => "")) === "1") return null;
  const remember = () => {
    if (!cache) return;
    const put = cache.put(key, new Response("1", { headers: { "Cache-Control": `max-age=${CLASS_TTL_S}` } })).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put);
  };
  return { known: env.DB.prepare(KNOWN_SQL).bind("card:" + ticker, ticker), vendor: (t) => vendorAdmission(env, ctx, t, allowed), remember };
}

function passthrough(stored) {
  return new Response(stored.payload, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Payload-Updated": String(stored.updatedAt || 0),
      ...nightlyFreshHeaders(stored),
    },
  });
}

const askModel = (env) => aiChain(env)[0] || null;

const neuronChain = (env, context) => (context && context.engine ? readChain(env) : chainFor(env, "neuron"));

const neuronSignature = (env, context) => (context && context.engine ? readCallSignature(env) : aiCallSignature(env));

const ASK_QUESTION_MAX = 400;
const ASK_BODY_MAX_BYTES = 4096;
const ASK_FLOOD_PERIOD_S = 60;

const MEMBER_VENDOR_PERIOD_S = 60;

class VendorRefused extends Error {}

const keepRefusal = (fallback) => (error) => {
  if (error instanceof VendorRefused) throw error;
  return fallback;
};

function vendorGate(env, session) {
  let member = null;
  const check = () => (member ||= memberAllowed(env.MEMBER_VENDOR, session));
  const gate = async () => {
    if (!(await check())) return false;
    return FLOWS_LIVE.ondemandAllowed(env);
  };
  gate.member = check;
  gate.call = () => FLOWS_LIVE.ondemandAllowed(env);
  return gate;
}

function chargedFetch(env, gate) {
  return async (path, params, opts) => {
    if (!(await gate.call())) throw new VendorRefused();
    return uwFetch(env, path, params, opts);
  };
}

const FUNDS_FILL_MARK = internalKey("funds", "fill");

function fundsFiller(env, ctx, session) {
  const mode = floorFundsMode(env);
  if (mode === "off" || (mode === "owner" && !rtIsOwner(rtSwitches(env), session && session.username))) return null;
  return (clock, marketRow) => fundsFill(env, ctx, session, clock, marketRow);
}

async function fundsFill(env, ctx, session, clock, marketRow) {
  const held = await edgeCache.get(FUNDS_FILL_MARK);
  if (held) {
    const kept = await held.json().catch(() => null);
    if (kept && kept.row && typeof kept.row.payload === "string") return { written: false, why: "kept", calls: 0, row: kept.row };
    if (kept && typeof kept.why === "string") return { written: false, why: "recent:" + kept.why, calls: 0 };
  }
  if (!state.fundsFill) {
    const gate = vendorGate(env, session);
    state.fundsFill = (async () => {
      if (!(await gate.member())) return { written: false, why: "throttled", calls: 0 };
      const charged = chargedFetch(env, gate);
      const out = await FLOWS_LIVE.fillFunds(env, Date.now(), {
        clock, marketRow, isRefusal: (error) => error instanceof VendorRefused,
        fetchVendor: (p, params) => charged(p, params, { deadlineMs: LIVE_BUDGET.tier1TimeoutMs }),
      });
      if (!out.written && out.why !== "throttled" && out.why !== "no-key") {
        const body = JSON.stringify(out.row && !out.written ? { why: out.why, row: out.row } : { why: out.why });
        const mark = edgeCache.put(FUNDS_FILL_MARK, new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${FUNDS_FILL.markerS}` } }));
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(mark);
        else await mark;
      }
      return out;
    })().finally(() => { state.fundsFill = null; });
  }
  return state.fundsFill;
}

const FALLBACK_FAILED = Object.freeze({
  allowance: "found the day's free model allowance spent, which resets at " + RESET_SAID,
  budget: "found the day's model budget for this site spent, which resets at " + RESET_SAID,
  capacity: "had no capacity just now, and asking again shortly may work",
  plan: "is not available on this site's plan, which is a configuration fault here",
  unreachable: "could not be reached and did not say why",
});

function aiDay() {
  return new Date().toISOString().slice(0, 10);
}

async function askSpend(env) {
  if (!env.DB) return null;
  await ensureFlowsTables(env);
  const now = Date.now();
  const day = aiDay();
  const results = await Promise.resolve().then(() => env.DB.batch(spendStatements(env, day, now))).catch(() => null);
  return spendFrom(env, day, results);
}

async function askSpendStrict(env) {
  if (!env.DB) return null;
  await ensureFlowsTables(env);
  const now = Date.now();
  const day = aiDay();
  return spendFrom(env, day, await env.DB.batch(spendStatements(env, day, now)), { strict: true });
}

const aiMeter = (env, part) => (env.DB ? createMeter(env, {
  part,
  now: () => Date.now(),
  id: () => crypto.randomUUID(),
  ensureFlowsTables,
  broken: () => state.aiSettleFailed === true,
  fail: (error, at) => {
    if (state.aiSettleFailed) return;
    state.aiSettleFailed = true;
    logFailure("warn", "ai spend not recorded", at, error);
  },
}) : null);

const meteredAi = (env) => cappedAi(env, aiMeter(env));

const aiDeps = (env, ai) => ({
  ai: ai || (() => meteredAi(env)),
  now: () => Date.now(),
  ensureFlowsTables,
  failed: (error, at) => {
    if (state.aiRecorderFailed) return;
    state.aiRecorderFailed = true;
    logFailure("warn", "ai outcome not recorded", at, error);
  },
});

const flagSentences = (env, sentences) => secondRead(env, sentences, (model, request) => aiDecide(env, aiDeps(env), { surface: "guard", model, request, deadlineMs: SECOND.DEADLINE_MS }));

const supports = (env, { state, questions }) => {
  const models = judgeModels(env);
  return models === null ? null : aiDecide(env, aiDeps(env), { surface: "truth", model: models.second, request: { state, questions }, deadlineMs: SECOND.DEADLINE_MS });
};

async function vetTwice(env, surface, vet, text, facts, fill) {
  const first = vet(text, facts);
  if (!first.ok || !guardOn(env, surface)) return first;
  const raw = new Map(first.sentences.map((s) => [fill(s, facts), s]));
  const flagged = await flagSentences(env, [...raw.keys()]);
  return flagged.size ? vet(text, facts, { flagged: new Map([...flagged].map(([s, does]) => [raw.get(s), does])) }) : first;
}

async function answerTwice(env, surface, text, verdict) {
  if (!verdict.ok || !guardOn(env, surface)) return verdict;
  const flagged = await flagSentences(env, splitSentences(text));
  return flagged.size ? FLOWS_ASK.refusedTwice(verdict, flagged) : verdict;
}

function briefFeedsAhead(env) {
  return env.DB ? FLOWS_LIVE.liveBriefFeeds(env.DB).catch(() => ({})) : null;
}

async function briefWithLive(env, index, ahead) {
  if (!env.DB || !index || typeof index !== "object") return { index, overlay: null };
  try {
    const feeds = await (ahead || FLOWS_LIVE.liveBriefFeeds(env.DB));
    const keys = Object.keys(feeds);
    if (!keys.length) return { index, overlay: null };
    return { index: FLOWS_ASK.refreshIntradayFacts(index, feeds),
      overlay: keys.map((k) => (k === "pulse" ? "live:market" : "live:alerts")).join(",") };
  } catch {
    return { index, overlay: null };
  }
}

function writeBoardSummary(env, scope, row) {
  return env.DB.prepare(
    "INSERT INTO flows_ai_summary (scope, text, llm, model, fingerprint, guard, generated_at) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(scope) DO UPDATE SET " +
    "text=excluded.text, llm=excluded.llm, model=excluded.model, " +
    "fingerprint=excluded.fingerprint, guard=excluded.guard, generated_at=excluded.generated_at",
  ).bind(scope, row.text, row.llm, row.model, row.fingerprint, row.guard, new Date().toISOString()).run();
}

async function refreshFlowsSummary(env, at = Date.now()) {
  if (!env.DB) return;
  await ensureFlowsTables(env);

  const [briefRes, liveRes, priorRes, clockRes] = await env.DB.batch([
    env.DB.prepare("SELECT updated_at FROM flows_payload WHERE id = 'brief'"),
    env.DB.prepare(FLOWS_LIVE.LIVE_BRIEF_STAMP_SQL),
    env.DB.prepare("SELECT scope, fingerprint, llm, guard, generated_at FROM flows_ai_summary WHERE scope IN (?, ?)").bind("board", "gen:board"),
    env.DB.prepare("SELECT * FROM flows_clock WHERE id = 1"),
  ]).catch(() => []);
  const rowOf = (res) => (res && Array.isArray(res.results) && res.results.length ? res.results[0] : null);
  const brief = rowOf(briefRes);

  if (!brief) return;

  const signature = aiCallSignature(env);
  const stamp = String(brief.updated_at || 0) + "|" + FLOWS_LIVE.liveBriefStampOf(liveRes && liveRes.results) + "|" + signature;
  const summaryRows = priorRes && Array.isArray(priorRes.results) ? priorRes.results : [];
  const served = summaryRows.find((r) => r.scope === "board") || null;
  const prior = summaryRows.reduce((a, r) => (a === null || String(r.generated_at) > String(a.generated_at) ? r : a), null);
  const clock = FLOWS_LIVE.normalizeClock(rowOf(clockRes));
  if (prior && clock && clock.summaryStamp === stamp) {
    const priorAge = typeof prior.generated_at === "string" ? at - Date.parse(prior.generated_at) : Infinity;
    if (!retryableGuard(prior.guard, priorAge)) return;
  }
  const markStamp = () => FLOWS_LIVE.clockPatchStatement(env.DB, { summaryStamp: stamp }, at).run().catch(() => {});

  const stored = await readFlowsPayload(env, "brief");
  if (stored === null) return;
  let index;
  try { index = JSON.parse(stored.payload); } catch { return; }
  const day = FLOWS_DAY.dayOn(env) ? FLOWS_DAY.storedDay(index && index.story) : null;
  if (day) {
    const key = "day|" + day.session + "|" + FLOWS_ASK.summaryFingerprint([{ id: "day", say: day.text }]);
    if (!served || served.fingerprint !== key) await writeBoardSummary(env, "board", { text: day.text, llm: 0, model: null, fingerprint: key, guard: null }).catch(() => {});
    await markStamp();
    return;
  }
  index = (await briefWithLive(env, index)).index;
  const facts = Array.isArray(index && index.facts) ? index.facts : [];
  if (!facts.length) return;

  const fingerprint = FLOWS_ASK.summaryFingerprint(facts) + "|" + signature;

  if (prior && prior.fingerprint === fingerprint) {
    const priorAge = typeof prior.generated_at === "string"
      ? Date.now() - Date.parse(prior.generated_at) : Infinity;
    if (!retryableGuard(prior.guard, priorAge)) { await markStamp(); return; }
  }

  const intradayOnly = typeof index.refreshedAt === "string" && index.refreshedAt !== "";
  const sameCall = prior && typeof prior.fingerprint === "string" && prior.fingerprint.endsWith("|" + signature);
  if (sameCall && (prior.llm || repliedGuard(prior.guard)) && intradayOnly && typeof prior.generated_at === "string") {
    const ageMs = Date.now() - Date.parse(prior.generated_at);
    if (Number.isFinite(ageMs) && ageMs < intradayFloorMs(prior.llm, prior.guard)) return;
  }
  const age = FLOWS_ASK.briefAge(index, new Date(), FLOWS_LIVE.memoizedClock());

  const plain = FLOWS_ASK.renderSummaryPlain(facts);
  const sessionModel = served !== null && Number(served.llm) === 1 && typeof served.generated_at === "string" &&
    Date.parse(served.generated_at) >= Number(brief.updated_at);
  const write = async (text, llm, model, guard) => {
    await writeBoardSummary(env, !llm && sessionModel ? "gen:board" : "board", { text, llm: llm ? 1 : 0, model, fingerprint, guard });
    await markStamp();
  };

  const chain = chainFor(env, "board").slice(0, 1);

  if (!env.AI || !chain.length) {
    await write(plain, false, null, null).catch(() => {});
    return;
  }

  const { system, user } = FLOWS_ASK.promptForSummary(facts, age);
  const said = await aiCall(env, aiDeps(env), { surface: "board", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: 1024, temperature: 0.2 } });

  if (!said.text) {
    await write(plain, false, said.model, said.guard).catch(() => {});
    return;
  }

  const verdict = await answerTwice(env, "board", said.text, FLOWS_ASK.guardAnswer(said.text, facts, { smallIntegers: false }));
  if (!verdict.ok) {
    const guard = verdict.invented ? "invented" : "forecast";
    await said.call.settle({ llm: false, guard }, verdict.rejected[0]);
    await write(plain, false, said.model, guard).catch(() => {});
    return;
  }
  await said.call.settle({ llm: true, guard: null });
  await write(said.text, true, said.model, null).catch(() => {});
}

async function summaryFiring(env, at) {
  await refreshFlowsSummary(env, at);
  if (env.DB) await FLOWS_LIVE.clockPatchStatement(env.DB, { summaryAt: at }, at).run();
}

async function readFlowsSummary(env, scope) {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT text, llm, model, guard, fingerprint, generated_at FROM flows_ai_summary WHERE scope = ?",
    ).bind(scope || "board").first();
    if (!row) return null;
    return {
      text: typeof row.text === "string" ? row.text : "",

      llm: row.llm === 1,
      model: typeof row.model === "string" ? row.model : null,
      guard: typeof row.guard === "string" ? row.guard : null,
      fingerprint: typeof row.fingerprint === "string" ? row.fingerprint : null,
      generatedAt: typeof row.generated_at === "string" ? row.generated_at : null,
    };
  } catch { return null; }
}

const HOME_SUMMARY_TTL_S = 60;

async function readHomeNight(env) {
  const mode = FLOWS_NIGHT.nightMode(env);
  if (mode === "off" || !env.DB) return null;
  try {
    const body = nightBody(await env.DB.prepare(NIGHT_ROW_SQL).first(), { mode, at: Date.now(), label: modelName });
    return body.status === "ok" ? body : null;
  } catch { return null; }
}

async function readHomeSummary(env, scope) {
  const key = internalKey("home-summary", scope || "board");
  const hit = await edgeCache.get(key);
  if (hit) {
    const cached = await hit.json().catch(() => null);
    if (cached && typeof cached === "object" && typeof cached.text === "string") return cached;
  }
  const [read, night] = await Promise.all([readFlowsSummary(env, scope), (scope || "board") === "board" ? readHomeNight(env) : null]);
  const row = read && night ? { ...read, night } : read;
  if (row && edgeCache.handle()) {
    await edgeCache.put(key, new Response(JSON.stringify(row), { headers: {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${HOME_SUMMARY_TTL_S}` } }));
  }
  return row;
}

const NEURON_GENERATING_MS = 90 * 1000;
const NEURON_RETRY_MS = 5 * 60 * 1000;
const NEURON_STALL_NOTE = "The Neuron's last request for model wording did not finish, so the next one waits a short while rather than ask again at once.";
const NEURON_GEN = "gen:";
const NEURON_HELD_NOTE = "This reading was written for an earlier version of this card and is kept until a reading of the current card is written and passes the checks.";
const NEURON_HELD_MODEL_NOTE = "This reading of the current card was written by another model configuration and is kept until a reading by the current one is written and passes the checks.";

const NEURON_ROW_SQL = "SELECT version, fingerprint, summary, ideas, llm, model, guard, generated_at FROM flows_neuron WHERE scope = ?";

function neuronFrom(row) {
  if (!row) return null;
  let ideas = [];
  try { ideas = JSON.parse(typeof row.ideas === "string" ? row.ideas : "[]"); } catch { ideas = []; }
  const engine = ideas && typeof ideas === "object" && !Array.isArray(ideas) && ideas.v === 3 ? ideas : null;
  return {
    version: Number(row.version) || 0,
    fingerprint: typeof row.fingerprint === "string" ? row.fingerprint : null,
    summary: typeof row.summary === "string" ? row.summary : "",
    ideas: engine ? (Array.isArray(engine.ideas) ? engine.ideas : []) : Array.isArray(ideas) ? ideas : [],
    engine: engine !== null,
    verdict: engine && typeof engine.verdict === "string" ? engine.verdict : null,
    claims: engine && Array.isArray(engine.claims) ? engine.claims : [],
    refused: engine && Array.isArray(engine.refused) ? engine.refused : [],
    llm: row.llm === 1,
    model: typeof row.model === "string" ? row.model : null,
    guard: typeof row.guard === "string" ? row.guard : null,
    generatedAt: typeof row.generated_at === "string" ? row.generated_at : null,
  };
}

async function markNeuronGenerating(env, scope, fingerprint, model) {
  const now = new Date();
  const startedAt = now.toISOString();
  const cutoff = new Date(now.getTime() - NEURON_GENERATING_MS).toISOString();
  try {
    const res = await env.DB.prepare(
      "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) " +
      "VALUES (?, ?, ?, '', '[]', 0, ?, 'generating', ?) ON CONFLICT(scope) DO UPDATE SET " +
      "version=excluded.version, fingerprint=excluded.fingerprint, summary='', ideas='[]', llm=0, " +
      "model=excluded.model, guard='generating', generated_at=excluded.generated_at " +
      "WHERE flows_neuron.guard IS NOT 'generating' OR flows_neuron.generated_at < ?",
    ).bind(scope, FLOWS_NEURON.NEURON_CONTEXT_VERSION, fingerprint, model, startedAt, cutoff).run();
    const mine = !(res && res.meta && typeof res.meta.changes === "number") || res.meta.changes > 0;
    return { startedAt: mine ? startedAt : null, failed: false };
  } catch {
    return { startedAt: null, failed: true };
  }
}

async function writeNeuron(env, scope, fingerprint, summary, ideas, llm, model, guard, startedAt) {
  const at = startedAt || new Date().toISOString();
  const upsert = env.DB.prepare(
    "INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(scope) DO UPDATE SET " +
    "version=excluded.version, fingerprint=excluded.fingerprint, summary=excluded.summary, " +
    "ideas=excluded.ideas, llm=excluded.llm, model=excluded.model, guard=excluded.guard, " +
    "generated_at=excluded.generated_at " +
    "WHERE flows_neuron.fingerprint = excluded.fingerprint OR flows_neuron.generated_at < excluded.generated_at",
  ).bind(scope, FLOWS_NEURON.NEURON_CONTEXT_VERSION, fingerprint, summary, JSON.stringify(ideas || []),
    llm ? 1 : 0, model, guard, at);
  if (scope.startsWith(NEURON_GEN)) return upsert.run();
  return env.DB.batch([upsert, env.DB.prepare(
    "UPDATE flows_neuron SET guard = NULL WHERE scope = ? AND guard = 'generating' AND generated_at <= ?",
  ).bind(NEURON_GEN + scope, at)]);
}

function ideaProvenance(r) {
  const ideas = Array.isArray(r.ideas) ? r.ideas : [];
  const own = ideas.filter((i) => i && i.fromState === true).length;
  const model = ideas.length - own;
  if (!ideas.length) return "";
  if (model === 0) return " The idea is the implied state\u2019s own, computed from the card; no model wrote it.";
  return (own ? " The first idea is the implied state\u2019s own, computed from the card." : "") +
    (r.llm !== true && r.model ? (own ? " The other ideas" : " The ideas") + " were written by " + modelName(r.model) + " and vetted one by one." : "");
}

function engineProvenance(r) {
  const ideas = Array.isArray(r.ideas) ? r.ideas : [];
  const refused = Array.isArray(r.refused) ? r.refused : [];
  const codes = [...new Set(refused.map((x) => x && x.code).filter((x) => typeof x === "string"))];
  const refusedSaid = refused.length
    ? refused.length + " of its answer" + (refused.length === 1 ? " was" : "s were") + " refused (" + codes.join(", ") + ")"
    : "";
  const head = "Figures, facts and structures computed by the engine; the summary is deterministic.";
  if (!ideas.length) {
    if (r.verdict !== "stand-aside") return head + " The engine ranked no structure worth showing.";
    return head + (r.llm === true && r.model
      ? " " + modelName(r.model) + " was asked and agreed: the engine\u2019s own verdict is that no structure it priced clears its bar."
      : " The engine stands aside: no structure it priced clears its bar.");
  }
  if (ideas.some((i) => i && i.from === "model")) {
    return head + " " + modelName(r.model) + " chose the ideas as structure ids and verdict codes, each checked against " +
      "the facts" + (refusedSaid ? "; " + refusedSaid : "") + ".";
  }
  const guard = typeof r.guard === "string" ? r.guard : "";
  const why = guard === "engine:refused" ? "every answer the model gave was refused" + (codes.length ? " (" + codes.join(", ") + ")" : "")
    : guard === "ideas:unparsable" ? "the model\u2019s reply could not be parsed"
      : guard.startsWith("unreachable") ? neuronProvenance({ llm: false, guard }).replace(/^Deterministic reading: /, "").replace(/\.$/, "")
        : "no model was asked";
  return head + " The ideas are the engine\u2019s own ranking: " + why + ".";
}

function engineIdeaShape(idea) {
  if (!idea || typeof idea !== "object") return idea;
  return { ...idea, word: idea.verdict && FLOWS_NEURON.VERDICT_WORD[idea.verdict] ? FLOWS_NEURON.VERDICT_WORD[idea.verdict] : null };
}

function neuronShape(status, ticker, ctx, row, extra) {
  const r = row && typeof row === "object" ? row : null;
  const text = r !== null && r.summary ? r.summary : null;
  const engine = r !== null && r.engine === true;
  return {
    status, scope: ticker, tier: null, code: null, why: null,
    summary: text,
    ideas: r !== null && Array.isArray(r.ideas) ? (engine ? r.ideas.map(engineIdeaShape) : r.ideas) : [],
    engine,
    verdict: engine ? r.verdict : null,
    verdictWord: engine && r.verdict && FLOWS_NEURON.VERDICT_WORD[r.verdict] ? FLOWS_NEURON.VERDICT_WORD[r.verdict] : null,
    claims: engine ? r.claims : [],
    refused: engine ? r.refused : [],
    context: ctx ? FLOWS_NEURON.publicContext(ctx) : null,
    llm: r !== null ? r.llm === true : false,
    model: r !== null ? r.model : null,
    guard: r !== null ? r.guard : null,
    generatedAt: r !== null ? r.generatedAt : null,
    provenance: text ? (engine ? engineProvenance(r) : neuronProvenance({ text, llm: r.llm === true, model: r.model,
      guard: r.guard && /^ideas:\d+ refused$/.test(r.guard) ? null : r.guard }) + ideaProvenance(r)) : null,
    ...(extra || {}),
  };
}

function neuronContextFor(card) {
  const age = FLOWS_ASK.briefAge({ sessionDate: card.sessionDate }, new Date(), FLOWS_LIVE.memoizedClock());
  return FLOWS_NEURON.buildContext(card, { expectedSession: age.expected });
}

function heldNeuron(kept, context, tag) {
  let row;
  if (kept.engine) {
    if (!context.engine) return null;
    const ideas = kept.ideas.map((i) => (i && typeof i === "object" ? { structure: i.structure, verdict: i.verdict, because: i.because } : i));
    const vet = FLOWS_NEURON.vetEngineReply({ verdict: kept.verdict, claims: kept.claims, ideas }, context);
    if (!vet.ok || vet.refused.length || (vet.verdict === "stand-aside") !== (tag.tier === "stand-aside")) return null;
    row = { ...kept, summary: FLOWS_NEURON.deterministicSummary(context), verdict: vet.verdict, claims: vet.claims, ideas: vet.ideas };
  } else {
    if (context.engine) return null;
    if (FLOWS_NEURON.proseIssue(kept.summary, "summary") !== null) return null;
    if (!FLOWS_ASK.guardAnswer(kept.summary, FLOWS_NEURON.guardFacts(context), FLOWS_NEURON.guardOptions(context)).ok) return null;
    const vet = FLOWS_NEURON.vetIdeas(kept.ideas.map((i) => (i && typeof i === "object" ? { ...i, rests_on: i.restsOn } : i)), context);
    if (vet.refused.length || vet.ideas.length !== kept.ideas.length) return null;
    row = { ...kept, ideas: vet.ideas };
  }
  const earlier = typeof kept.fingerprint !== "string" || !kept.fingerprint.startsWith(FLOWS_NEURON.contextFingerprint(context) + "|");
  const note = earlier ? NEURON_HELD_NOTE : NEURON_HELD_MODEL_NOTE;
  if (!earlier || context.stale === true) return { row: FLOWS_NEURON.applyStaleCap(row, context), note };
  return { row: { ...FLOWS_NEURON.applyStaleCap(row, { ...context, stale: true }), summary: row.summary }, note };
}

async function generateEngineNeuron(env, scope, ctx, fingerprint, plain, chain, startedAt) {
  const fallback = FLOWS_NEURON.engineFallback(ctx);
  const store = (res, llm, model, guard) => writeNeuron(env, llm ? scope : NEURON_GEN + scope, fingerprint, plain,
    { v: 3, verdict: res.verdict, claims: res.claims, ideas: res.ideas, refused: res.refused }, llm, model, guard, startedAt).catch(() => {});
  if (!env.AI || !chain.length) { await store(fallback, false, null, null); return; }
  const { system, user } = FLOWS_NEURON.promptForEngine(ctx);
  const said = await aiCall(env, aiDeps(env), { surface: "neuron", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: 500, temperature: 0.1 } });
  if (!said.text) { await store(fallback, false, said.model, said.guard); return; }
  const parsed = FLOWS_NEURON.parseEngineOutput(said.text);
  if (parsed === null) {
    await said.call.settle({ llm: false, guard: "ideas:unparsable" });
    await store(fallback, false, said.model, "ideas:unparsable");
    return;
  }
  const vet = FLOWS_NEURON.vetEngineReply(parsed, ctx);
  if (!vet.ok) {
    await said.call.settle({ llm: false, guard: "engine:refused" }, vet.refused[0] && vet.refused[0].code);
    await store({ ...fallback, refused: vet.refused }, false, said.model, "engine:refused");
    return;
  }
  const trimmed = vet.refused.length ? "ideas:" + vet.refused.length + " refused" : null;
  await said.call.settle({ llm: true, guard: trimmed });
  await store(vet, true, said.model, trimmed);
}

async function generateNeuron(env, ticker, ctx, fingerprint, startedAt) {
  const scope = "ticker:" + ticker;
  const chain = neuronChain(env, ctx);
  const plain = FLOWS_NEURON.deterministicSummary(ctx);
  if (ctx.engine) return generateEngineNeuron(env, scope, ctx, fingerprint, plain, chain, startedAt);
  const stateIdea = FLOWS_NEURON.stateIdea(ctx);
  const abstain = (ideas) => (ideas.length ? ideas : FLOWS_NEURON.vetIdeas([FLOWS_NEURON.abstentionIdea(ctx)].filter(Boolean), ctx).ideas);
  const own = abstain(FLOWS_NEURON.vetIdeas(stateIdea ? [stateIdea] : [], ctx).ideas);
  const put = (summary, ideas, llm, model, guard) =>
    writeNeuron(env, llm ? scope : NEURON_GEN + scope, fingerprint, summary, ideas, llm, model, guard, startedAt).catch(() => {});
  if (!env.AI || !chain.length) {
    await put(plain, own, false, null, null);
    return;
  }
  const { system, user } = FLOWS_NEURON.promptForNeuron(ctx);
  const facts = FLOWS_NEURON.guardFacts(ctx);
  const guardOpts = FLOWS_NEURON.guardOptions(ctx);
  const messages = [{ role: "system", content: system }, { role: "user", content: user }];
  let parsed = null;
  let lastText = null;
  let model = chain[0];
  let refused = null;
  let lastCall = null;
  for (let attempt = 0; attempt < 2 && (parsed === null || parsed.summary === null); attempt++) {
    const said = await aiCall(env, aiDeps(env), { surface: "neuron", chain: attempt === 0 ? chain : chainFor(env, "neuron", model), messages,
      opts: { maxTokens: 1400, temperature: attempt === 0 ? 0.2 : 0.05 } });
    if (!said.text) {
      if (attempt > 0) {
        if (said.failure) refused = "unreachable:reparse:" + said.failure.why;
        break;
      }
      await put(plain, own, false, said.model, said.guard);
      return;
    }
    model = said.model;
    lastText = said.text;
    lastCall = said.call;
    parsed = FLOWS_NEURON.parseNeuronOutput(said.text);
    if (attempt === 0 && (parsed === null || parsed.summary === null)) await said.call.settle({ llm: false, guard: "ideas:unparsable" });
  }
  if (parsed === null) {
    const prose = typeof lastText === "string" && !/[{}[\]]|"summary"|"ideas"/.test(lastText);
    const verdict = prose && FLOWS_NEURON.proseIssue(lastText, "summary") === null ? await answerTwice(env, "neuron", lastText, FLOWS_ASK.guardAnswer(lastText, facts, guardOpts)) : { ok: false };
    const guard = verdict.ok ? "ideas:unparsable" : refused || "ideas:unparsable";
    await lastCall.settle({ llm: verdict.ok, guard });
    await put(verdict.ok ? lastText : plain, own, verdict.ok, model, guard);
    return;
  }
  let summary = plain;
  let llm = false;
  let guard = null;
  let offending = "";
  if (parsed.summary) {
    const unsafe = FLOWS_NEURON.proseIssue(parsed.summary, "summary") !== null;
    const verdict = unsafe ? { ok: false } : await answerTwice(env, "neuron", parsed.summary, FLOWS_ASK.guardAnswer(parsed.summary, facts, guardOpts));
    if (verdict.ok) { summary = parsed.summary; llm = true; }
    else {
      guard = unsafe ? "unsafe" : verdict.invented ? "invented" : verdict.mislabeled ? "mislabeled" : "forecast";
      offending = verdict.rejected ? verdict.rejected[0] : "";
    }
  } else {
    guard = refused || "summary:empty";
  }
  const vetted = FLOWS_NEURON.vetIdeas((stateIdea ? [stateIdea] : []).concat(parsed.ideas), ctx);
  if (guard === null && vetted.refused.length) guard = "ideas:" + vetted.refused.length + " refused";
  await lastCall.settle({ llm, guard }, offending);
  await put(summary, abstain(vetted.ideas), llm, model, guard);
}

const SCREEN_TTL_S = 300;
const SCREEN_PROVENANCE = "Read from the screener row alone by fixed rules: no model was asked and no feed call was made for it.";
const EXPIRED_PROVENANCE = "Deterministic: no model was asked about a card this old.";
const NONE_WHY = "This name is not in the nightly universe, so no dealer positioning or option chain is held for it; the ticker page can read a quote for it on demand and nothing more.";

function screenShape(ticker, lite, clock) {
  const age = FLOWS_ASK.briefAge({ sessionDate: lite.sessionDate }, new Date(), clock);
  const gap = age.expected && typeof lite.sessionDate === "string" ? sessionsBetween(lite.sessionDate, age.expected) : 0;
  const reading = FLOWS_SCREEN.screenReading({ ticker, u: lite.u, pct: lite.pct, sector: lite.sector,
    sessionDate: lite.sessionDate, expectedSession: age.expected, behind: gap === null ? 0 : gap });
  const readable = reading.status === "ok";
  return neuronShape(readable ? "ok" : "unavailable", ticker, null, null, {
    tier: readable ? reading.tier : "unpriceable",
    code: readable ? reading.noIdeaCode : "screen.no-inputs",
    why: readable ? reading.why : "The screener row carries none of the inputs a reading is built on.",
    summary: reading.summary, screen: reading, provenance: SCREEN_PROVENANCE, generatedAt: lite.generatedAt,
    verdictWord: reading.tier === "expired" ? "Expired screen read" : "Screen read",
  });
}

async function absentNeuron(env, ctx, ticker) {
  const cache = edgeCache.handle();
  const key = internalKey("screen", ticker);
  const hit = await edgeCache.get(key);
  if (hit) {
    const kept = await hit.json().catch(() => null);
    if (kept && kept.scope === ticker && typeof kept.tier === "string") return json(kept);
  }
  const now = Date.now();
  const { results, clock } = await FLOWS_LIVE.batchWithClock(env.DB,
    [env.DB.prepare(ROSTER_SQL).bind(ticker), env.DB.prepare(LITE_SQL).bind(ticker)], now);
  if (!results) return json(neuronShape("unavailable", ticker, null, null, { ...STORE_GONE, note: "The store could not be read." }));
  const [roster, uni] = results;
  if (scheduledTonight("card", firstRow(roster), now, clock)) {
    return json(neuronShape("pending", ticker, null, null, { code: "scheduled",
      note: "A card for " + ticker + " is built by tonight's run, so there is nothing to read yet." }));
  }
  const lite = liteOf(ticker, firstRow(uni), null);
  const body = lite ? screenShape(ticker, lite, clock)
    : neuronShape("absent", ticker, null, null, { tier: "none", code: "not-covered", why: NONE_WHY, note: NONE_WHY });
  if (cache && ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), { headers: {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${SCREEN_TTL_S}` } })).catch(() => {}));
  }
  return json(body);
}

function dossierDeps(env, ctx, session) {
  const gate = vendorGate(env, session);
  return {
    fetchVendor: (p, params, opts) => uwFetch(env, p, params, { ...opts, deadlineMs: UW_DOSSIER_DEADLINE_MS }),
    allowed: () => gate(),
    quote: async (t) => (await quoteResponse(env, ctx, t, gate)).json(),
    admit: (t) => vendorAdmits(env, ctx, t, gate),
    macro: macroOn(env, rtIsOwner(rtSwitches(env), session && session.username)),
  };
}

function fallNoteDeps(env) {
  return {
    ai: () => cappedAi({ ...env, FLOWS_AI_DAILY_CAP_NEURONS: String(Math.floor(aiCapNeurons(env) * FLOWS_FALL_NOTE.FALL_NOTE.share)) }, aiMeter(env)),
  };
}

async function fallNoteFor(env, facts) {
  if (FLOWS_FALL_NOTE.noteMode(env) !== "model") return { by: "rule", guard: "rule-mode" };
  const chain = readChain(env);
  if (!env.AI || !chain.length) return { by: "rule", guard: "no-model" };
  const { system, user } = FLOWS_FALL_NOTE.notePrompt(facts);
  const deps = fallNoteDeps(env);
  const said = await aiCall(env, aiDeps(env, deps.ai), { surface: "fall", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: FLOWS_FALL_NOTE.FALL_NOTE.maxTokens, temperature: FLOWS_FALL_NOTE.FALL_NOTE.temperature } });
  if (!said.text) return { by: "rule", guard: typeof said.guard === "string" ? said.guard : "unreachable", model: said.model || null };
  const vet = await vetTwice(env, "fall", FLOWS_FALL_NOTE.vetNote, said.text, facts, FLOWS_FALL_NOTE.fillNote);
  if (!vet.ok) {
    const guard = vet.why === "unparsable" ? "fall:unparsable" : "fall:refused";
    await said.call.settle({ llm: false, guard }, vet.culprit);
    return { by: "rule", guard, model: said.model || null };
  }
  const trimmed = trimmedGuard("fall", vet.dropped);
  await said.call.settle({ llm: true, guard: trimmed });
  return { by: "model", raw: vet.raw, text: vet.text, model: said.model || null, modelName: said.model ? modelName(said.model) : null, guard: trimmed };
}

function trimmedGuard(surface, dropped) {
  if (!dropped.length) return null;
  const why = (dropped.find((d) => d.why !== "extra") || dropped[0]).why;
  return surface + ":trimmed:" + dropped.length + ":" + why;
}

async function fallDebriefSay(env, facts) {
  if (FLOWS_FALL_NOTE.noteMode(env) !== "model") return { by: "rule", guard: "rule-mode" };
  const chain = readChain(env);
  if (!env.AI || !chain.length) return { by: "rule", guard: "no-model" };
  const { system, user } = FLOWS_FALL_DEBRIEF.debriefPrompt(facts);
  const deps = fallNoteDeps(env);
  const said = await aiCall(env, aiDeps(env, deps.ai), { surface: "fall", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: FLOWS_FALL_DEBRIEF.FALL_DEBRIEF.maxTokens, temperature: FLOWS_FALL_DEBRIEF.FALL_DEBRIEF.temperature } });
  if (!said.text) return { by: "rule", guard: typeof said.guard === "string" ? said.guard : "unreachable", model: said.model || null };
  const vet = await vetTwice(env, "fall", FLOWS_FALL_DEBRIEF.vetDebrief, said.text, facts, FLOWS_FALL_DEBRIEF.fillDebrief);
  if (!vet.ok) {
    const guard = vet.why === "unparsable" ? "debrief:unparsable" : "debrief:refused";
    await said.call.settle({ llm: false, guard }, vet.culprit);
    return { by: "rule", guard, model: said.model || null };
  }
  const trimmed = trimmedGuard("debrief", vet.dropped);
  await said.call.settle({ llm: true, guard: trimmed });
  return { by: "model", text: vet.text, model: said.model || null, guard: trimmed };
}

async function fallDebriefOf(env, doc) {
  const facts = FLOWS_FALL_DEBRIEF.debriefFacts(doc);
  if (!facts) return null;
  let record = null;
  try { record = await readFallRecord(env); } catch { record = null; }
  let said = null;
  if (facts.n > 0) {
    try { said = await fallDebriefSay(env, facts); } catch { said = { by: "rule", guard: "unreachable" }; }
  }
  return FLOWS_FALL_DEBRIEF.debriefOf(facts, said, record, Date.now());
}

function nowSayDeps(env) {
  return {
    ai: () => cappedAi({ ...env, FLOWS_AI_DAILY_CAP_NEURONS: String(Math.floor(aiCapNeurons(env) * FLOWS_NOW.NOW_READ.share)) }, aiMeter(env)),
  };
}

async function nowSayFor(env, facts) {
  const chain = readChain(env);
  if (!env.AI || !chain.length) return { by: "rule", guard: "no-model" };
  const { system, user } = FLOWS_NOW.nowPrompt(facts);
  const deps = nowSayDeps(env);
  const said = await aiCall(env, aiDeps(env, deps.ai), { surface: "now", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: FLOWS_NOW.NOW_READ.maxTokens, temperature: FLOWS_NOW.NOW_READ.temperature } });
  if (!said.text) return { by: "rule", guard: typeof said.guard === "string" ? said.guard : "unreachable", model: said.model || null };
  const vet = await vetTwice(env, "now", FLOWS_NOW.vetNow, said.text, facts, FLOWS_NOW.fillNow);
  if (!vet.ok) {
    const guard = vet.why === "unparsable" ? "now:unparsable" : "now:refused";
    await said.call.settle({ llm: false, guard }, vet.culprit);
    return { by: "rule", guard, model: said.model || null };
  }
  const trimmed = vet.dropped.length ? "now:trimmed:" + vet.dropped.length : null;
  await said.call.settle({ llm: true, guard: trimmed });
  return { by: "model", raw: vet.raw, text: vet.text, model: said.model || null, guard: trimmed };
}

function nightSayDeps(env) {
  return {
    ai: () => cappedAi({ ...env, FLOWS_AI_DAILY_CAP_NEURONS: String(Math.floor(aiCapNeurons(env) * FLOWS_NIGHT.NIGHT_READ.share)) }, aiMeter(env)),
  };
}

async function nightSayFor(env, facts) {
  const chain = readChain(env);
  if (!env.AI || !chain.length) return { by: "rule", guard: "no-model" };
  const { system, user } = FLOWS_NIGHT.nightPrompt(facts);
  const deps = nightSayDeps(env);
  const said = await aiCall(env, aiDeps(env, deps.ai), { surface: "night", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: FLOWS_NIGHT.NIGHT_READ.maxTokens, temperature: FLOWS_NIGHT.NIGHT_READ.temperature } });
  if (!said.text) return { by: "rule", guard: typeof said.guard === "string" ? said.guard : "unreachable", model: said.model || null };
  const vet = await vetTwice(env, "night", FLOWS_NIGHT.vetNight, said.text, facts, FLOWS_NIGHT.fillNight);
  if (!vet.ok) {
    const guard = vet.why === "unparsable" ? "night:unparsable" : "night:refused";
    await said.call.settle({ llm: false, guard }, vet.culprit);
    return { by: "rule", guard, model: said.model || null };
  }
  const trimmed = trimmedGuard("night", vet.dropped);
  await said.call.settle({ llm: true, guard: trimmed });
  return { by: "model", raw: vet.raw, text: vet.text, model: said.model || null, guard: trimmed };
}

function marketSayDeps(env) {
  return {
    ai: () => cappedAi({ ...env, FLOWS_AI_DAILY_CAP_NEURONS: String(Math.floor(aiCapNeurons(env) * MARKET_SHARE)) }, aiMeter(env)),
  };
}

async function marketSayFor(env, dossier, held) {
  const chain = readChain(env);
  if (!env.AI || !chain.length) return { ok: false, guard: "no-model" };
  const deps = marketSayDeps(env), prompt = FLOWS_MARKET_ASK.marketPrompt(dossier, held);
  let used = null, billed = null;
  const said = await aiCall(env, aiDeps(env, deps.ai), { surface: "market", chain, messages: prompt.messages, opts: { ...prompt.opts, schema: prompt.schema }, onUsage: (model, usage) => { billed = model; used = usage; } });
  const model = said.model || null, cost = FLOWS_READING.neuronCost(env, billed || model, used), neurons = cost ? cost.neurons : null;
  if (!said.text) return { ok: false, guard: typeof said.guard === "string" ? said.guard : "unreachable", model, neurons };
  const vet = FLOWS_MARKET_ASK.vetMarket(said.text, dossier, { themes: held });
  if (!vet.ok) {
    const guard = vet.why === "json" ? "market:unparsable" : "market:refused";
    await said.call.settle({ llm: false, guard }, vet.why + " " + vet.detail);
    return { ok: false, guard, model, neurons };
  }
  await said.call.settle({ llm: true, guard: null });
  return { ok: true, reading: vet.reading, model, neurons };
}

function readingDeps(env, ctx, ticker, session) {
  const deps = {
    assemble: (opts) => FLOWS_DOSSIER.assembleDossier(env, ctx, ticker, dossierDeps(env, ctx, session), opts),
    readRow: (scope) => env.DB.prepare(NEURON_ROW_SQL).bind(scope).first(),
    mark: (scope, fingerprint, model) => markNeuronGenerating(env, scope, fingerprint, model),
    write: (scope, fingerprint, summary, ideas, llm, model, guard, startedAt) => writeNeuron(env, scope, fingerprint, summary, ideas, llm, model, guard, startedAt),
    ai: () => cappedAi({ ...env, FLOWS_AI_DAILY_CAP_NEURONS: String(Math.floor(aiCapNeurons(env) * FLOWS_READING.READ_BUDGET_SHARE)) }, aiMeter(env)),
    modelLabel: modelName,
    describeGuard: (guard) => neuronProvenance({ llm: false, guard }),
    ...(guardOn(env, "read") ? { flag: (sentences) => flagSentences(env, sentences), decide: (request) => supports(env, request) } : {}),
  };
  deps.call = (request) => aiCall(env, aiDeps(env, deps.ai), request);
  return deps;
}

async function summaryResponse(env, ctx, ticker, session) {
  if (env.DB) await ensureFlowsTables(env);
  const [res, read] = await Promise.all([
    tickerNeuron(env, ctx, ticker),
    FLOWS_READING.readingSafe(env, ctx, ticker, readingDeps(env, ctx, ticker, session), { boxMs: FLOWS_READING.READ_BOX_MS }),
  ]);
  let body = null;
  try { body = await res.clone().json(); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return res;
  return json({ ...body, read }, res.status);
}

async function dossierResponse(env, ctx, ticker, url, session) {
  const now = Date.now();
  const asked = Number(url.searchParams.get("budget"));
  const budgetTokens = Number.isFinite(asked) && asked >= 400 && asked <= 12000 ? Math.round(asked) : FLOWS_DOSSIER.DEFAULT_BUDGET_TOKENS;
  const result = await FLOWS_DOSSIER.assembleDossier(env, ctx, ticker, dossierDeps(env, ctx, session), { own: true, now });
  const { dossier, trace, neuron } = result;
  const prompt = result.prompt && budgetTokens === FLOWS_DOSSIER.DEFAULT_BUDGET_TOKENS ? result.prompt : FLOWS_DOSSIER.renderDossierForModel(dossier, { budgetTokens });
  const fresh = FLOWS_DOSSIER.dossierFresh(result, now) || pendingHeaders("nightly", now, result.clock);
  const headers = {
    ...fresh,
    "X-Dossier-Fingerprint": dossier.fingerprint,
    "X-Dossier-Tokens": String(prompt.tokensEst),
    "X-Dossier-Vendor-Calls": String(trace.vendorCalls),
    "X-Dossier-Pending": trace.pending.join(","),
  };
  if (trace.failed) {
    headers["X-Fresh-State"] = "stale";
    headers["X-Fresh-Reason"] = "store";
  }
  if (url.searchParams.get("render") === "1") {
    return new Response(prompt.text, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", ...headers } });
  }
  return json({
    ticker, tier: neuron.tier, code: neuron.code, why: neuron.why || neuron.note || null,
    dossier,
    prompt: { tokensEst: prompt.tokensEst, budgetTokens: prompt.budgetTokens, shed: prompt.shed, dropped: prompt.dropped },
    trace: { vendorCalls: trace.vendorCalls, calls: trace.calls, pending: trace.pending, queued: trace.queued, stale: trace.stale, wrote: trace.wrote },
  }, 200, headers);
}

async function tickerNeuron(env, ctx, ticker) {
  const scope = "ticker:" + ticker;
  if (!env.DB) {
    return json(neuronShape("unavailable", ticker, null, null,
      { note: "No store is bound to this route, so no reading can be read or written." }));
  }
  await ensureFlowsTables(env);
  const trace = {};
  const [c, n, g] = await env.DB.batch([
    env.DB.prepare(FLOWS_LIVE.NIGHTLY_ROW_SQL).bind("card:" + ticker),
    env.DB.prepare(NEURON_ROW_SQL).bind(scope),
    env.DB.prepare(NEURON_ROW_SQL).bind(NEURON_GEN + scope),
  ]).catch(() => { trace.failed = true; return [null, null, null]; });
  const read = await cardWithEngine(env, ticker, storedFrom(firstRow(c)), trace);
  if (trace.failed) return json(neuronShape("unavailable", ticker, null, null, { ...STORE_GONE, note: "The store could not be read." }));
  if (read.stored === null) return absentNeuron(env, ctx, ticker);
  const card = read.card;
  if (read.unreadable) {
    return json(neuronShape("unreadable", ticker, null, null,
      { note: "The card for " + ticker + " was published and could not be read, which is " +
        "a fault on this side rather than a fact about the name." }));
  }
  if (!card || typeof card !== "object" || card.status === "pending" || !card.panels) {
    return json(neuronShape("pending", ticker, null, null,
      { note: "The card for " + ticker + " has not landed yet." }));
  }
  const context = neuronContextFor(card);
  const tag = FLOWS_NEURON.neuronTier(card, context);
  const age = FLOWS_ASK.briefAge({ sessionDate: card.sessionDate }, new Date(), FLOWS_LIVE.memoizedClock());
  const gap = age.expected && typeof card.sessionDate === "string" ? sessionsBetween(card.sessionDate.slice(0, 10), age.expected) : 0;
  if (gap !== null && gap >= FLOWS_SCREEN.SCREEN_LINES.EXPIRED_SESSIONS) {
    const stem = "Expired: this card describes " + card.sessionDate + ", " + gap + " sessions before the last close (" + age.expected +
      "), so no idea is offered from it.";
    return json(neuronShape("ok", ticker, context, null, { tier: "expired", code: "expired.sessions", why: stem,
      summary: stem + " What it recorded then: " + FLOWS_NEURON.deterministicSummary(context),
      provenance: EXPIRED_PROVENANCE, generatedAt: typeof card.generatedAt === "string" ? card.generatedAt : null }));
  }
  const shape = (status, row, extra) => neuronShape(status, ticker, context, row, { ...tag, ...(extra || {}) });
  if (!context.coverage.read) {
    return json(shape("quiet", null,
      { note: "The card for " + ticker + " publishes no feature with a reading this session, " +
        "which is a fact about the card and not about the name." }));
  }
  const fingerprint = FLOWS_NEURON.contextFingerprint(context) + "|" + neuronSignature(env, context);
  const prior = neuronFrom(firstRow(n));
  const attempt = neuronFrom(firstRow(g));
  const now = Date.now();
  const ageOf = (r) => (r && r.generatedAt ? now - Date.parse(r.generatedAt) : Infinity);
  const current = (r) => r !== null && r.fingerprint === fingerprint && r.version === FLOWS_NEURON.NEURON_CONTEXT_VERSION;
  const kept = prior !== null && prior.llm && prior.summary && prior.guard !== "generating" &&
    prior.version === FLOWS_NEURON.NEURON_CONTEXT_VERSION ? prior : null;
  let holdable;
  const stillHolds = () => {
    if (holdable === undefined) holdable = kept ? heldNeuron(kept, context, tag) : null;
    return holdable;
  };
  const held = (refreshing) => json(shape("ok", stillHolds().row, { held: "previous", refreshing, note: stillHolds().note }));
  const reading = () => (stillHolds() ? held(true) : json(shape("pending", null, { note: "Neuron is reading this card now." })));
  const stalled = (retryAfterS) => {
    if (stillHolds()) return json(shape("ok", stillHolds().row, { held: "previous", refreshing: false, note: stillHolds().note, retryAfterS }));
    return json(shape("pending", null, { note: NEURON_STALL_NOTE, refreshing: false, retryAfterS }));
  };

  for (const row of [prior, attempt]) {
    if (!current(row)) continue;
    const age = ageOf(row);
    if (row.guard === "generating") {
      const claim = FLOWS_READING.claimState(age);
      if (claim.state === "live") return reading();
      if (claim.state === "stalled") return stalled(claim.retryAfterS);
    } else if (row.summary) {
      const retryable = retryableGuard(row.guard, age) && age > NEURON_RETRY_MS;
      if (!retryable) return row !== prior && row.guard !== null && stillHolds() ? held(false) : json(shape("ok", FLOWS_NEURON.applyStaleCap(row, context)));
    }
  }

  const { startedAt, failed } = await markNeuronGenerating(env, NEURON_GEN + scope, fingerprint, neuronChain(env, context)[0] || null);
  if (failed) {
    return stillHolds() ? held(false) : json(shape("unavailable", null,
      { ...STORE_GONE, note: "The store could not record that a reading was started, so none was started." }));
  }
  if (!startedAt) return reading();
  const work = generateNeuron(env, ticker, context, fingerprint, startedAt).catch((error) => {
    logFailure("error", "neuron failed", { ticker }, error);
  });
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(work); else await work;
  return reading();
}

const ASK_NAMES_TTL_MS = 300000;

async function askNames(env) {
  const held = state.askNames;
  if (held && Date.now() - held.at < ASK_NAMES_TTL_MS) return held.table;
  const stored = env.DB ? await readFlowsPayload(env, "names").catch(() => null) : null;
  let body = null;
  try { body = stored ? JSON.parse(stored.payload) : null; } catch { body = null; }
  if (!body) return NO_NAMES;
  const table = nameTable(body);
  state.askNames = { at: Date.now(), table };
  return table;
}

async function askRead(env, question, subject) {
  const table = await askNames(env), read = readAsked(question, { table, subject, today: easternDay(Date.now()), keyOf: keyOfWords, titleOf: (k) => (defOf(k) || {}).title || null });
  const named = read.asks.flatMap((q) => q.names).find((n) => n.t);
  return { table, read, ticker: named ? named.t : read.stop ? null : subject };
}

async function askDossier(env, ctx, ticker, question, session) {
  const none = { facts: [], promptFacts: [], about: null, rule: "" };
  if (ticker === null || !env.DB) return none;
  try {
    await ensureFlowsTables(env);
    const got = await FLOWS_READING.askDossierFor(ticker, question, {
      assemble: (opts) => FLOWS_DOSSIER.assembleDossier(env, ctx, ticker, dossierDeps(env, ctx, session), opts),
    });
    return got.facts.length ? got : none;
  } catch {
    return none;
  }
}

function askSubject(body) {
  const raw = body && typeof body.subject === "string" ? body.subject.trim().toUpperCase() : "";
  return /^[A-Z][A-Z0-9.\-]{0,9}$/.test(raw) ? raw : null;
}

async function askQuestion(request) {
  const mediaType = (request.headers.get("Content-Type") || "").split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    throw new HttpError(415, "unsupported_media_type", "Content-Type must be application/json");
  }
  const bytes = await readBounded(request, ASK_BODY_MAX_BYTES, "The question is too large to read.");
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, "bad_json", "Send a JSON object with a `question` field.");
  }
  const raw = body && typeof body.question === "string" ? body.question.trim() : "";
  if (raw === "") {
    throw new HttpError(400, "no_question", "Ask a question in the `question` field.");
  }
  const question = raw.slice(0, ASK_QUESTION_MAX);
  const page = FLOWS_TOOLS.askPage(body && body.page, body && body.view, body && body.sel, question);
  const subject = askSubject(body);
  return { question, subject: subject === null && page && page.sel ? page.sel.ticker : subject, page, site: Boolean(body && body.site === true) };
}

async function askPlan(env, question, subject, names, page = null) {
  const chain = readChain(env);
  if (!env.AI || !chain.length) return { plan: null, guard: "no-model" };
  const { system, user } = FLOWS_TOOLS.planPrompt(unheld(question), subject, names, page);
  const said = await aiCall(env, aiDeps(env), { surface: "plan", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: FLOWS_TOOLS.ASK_TOOL.maxTokens, temperature: FLOWS_TOOLS.ASK_TOOL.temperature, schema: FLOWS_TOOLS.planSchema(names) } });
  if (!said.text) return { plan: null, guard: typeof said.guard === "string" ? said.guard : "unreachable" };
  const plan = FLOWS_TOOLS.parsePlan(said.text, names);
  await said.call.settle(plan ? { llm: true, guard: null } : { llm: false, guard: "plan:unparsable" }, plan ? null : said.text.slice(0, 40));
  return { plan, guard: plan ? null : "plan:unparsable", model: said.model || null };
}

async function askLayout(env, text, subject, { known, today }) {
  const chain = readChain(env);
  if (!env.AI || !chain.length || FLOWS_TOOLS.askToolsMode(env) !== "model") return { panes: null, guard: "no-model" };
  const { system, user } = WORK_RULE.layoutPrompt(text, subject);
  const said = await aiCall(env, aiDeps(env), { surface: "plan", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: WORK_RULE.LAYOUT.maxTokens, temperature: WORK_RULE.LAYOUT.temperature, schema: WORK_RULE.layoutSchema() } });
  if (!said.text) return { panes: null, guard: typeof said.guard === "string" ? said.guard : "unreachable" };
  const got = WORK_RULE.parseLayout(said.text, { known, today, subject });
  await said.call.settle(got ? { llm: true, guard: null } : { llm: false, guard: "plan:unparsable" }, got ? null : said.text.slice(0, 40));
  return { panes: got ? got.panes : null, guard: got ? null : "plan:unparsable", model: said.model || null };
}

async function askTools(env, question, subject, session, page, asked, step, { site = false, signal = null } = {}) {
  const mode = FLOWS_TOOLS.askToolsMode(env);
  if (mode === "off" || !env.DB) return { by: "off", ran: [], facts: [], silences: [], views: [] };
  const fallOpen = FLOWS_FALL.fallOpen(env, rtIsOwner(rtSwitches(env), session && session.username));
  const names = fallOpen ? Object.keys(FLOWS_TOOLS.ASK_TOOLS) : FLOWS_TOOLS.OPEN_TOOLS;
  const source = { read: readFlowsPayload, readMany: FLOWS_STORE.readMany, label: modelName, fallOpen, fallDay: FLOWS_TOOLS.askedSession(question), ledger: readLedgerView, names: asked.table };
  return lookUp({
    question, read: asked.read, subject: asked.ticker, page, names, step, signal,
    plan: mode === "model" && !site ? () => askPlan(env, question, subject, names, page) : null,
    gather: (keys) => askToolData(env, keys, source),
  });
}

const ASK_BRIEF_RULE = "The site draws these figures beside your answer, so write at most two sentences.";

const askAnswer = async (...args) => json(await askBody(...args));

const keptWork = (ran) => WORK.writeLayout(WORK.layoutOfCalls(ran)) || null;
const openWords = (env, username, owner) => barOpen(env, username, owner, { scenesOn, voldeskOn, macroOn });
const workKept = (env, session) => { const name = session && session.username; return Boolean(name) && openWords(env, name, rtIsOwner(rtSwitches(env), name)).includes("work"); };
const askSteps = (question, env, subject, ctx, session, page, site = false) =>
  askBar({
    question, site, ctx, keep: workKept(env, session) ? keptWork : null,
    read: () => askRead(env, question, subject),
    look: (asked, o) => askTools(env, question, subject, session, page, asked, o.step, o),
    onError: (error) => {
      if (!(error instanceof HttpError)) logFailure("error", "ask failed", { surface: "ask" }, error);
      return error instanceof HttpError ? { code: error.code, message: error.message } : { code: "internal", message: "The answer could not be finished." };
    },
  });

async function askBody(question, env, index, updatedAt, subject, ctx, session, page = null, ready = null) {
  const asked = ready ? ready.asked : await askRead(env, question, subject);
  const looking = ready ? ready.looking : askTools(env, question, subject, session, page, asked, null);
  looking.catch(() => {});
  const digging = askDossier(env, ctx, asked.ticker, question, session);

  let pool = index;
  let neuronFacts = 0;
  if (subject !== null) {
    const stored = await readFlowsPayload(env, "card:" + subject);
    if (stored !== null) {
      let card = null;
      try { card = JSON.parse(stored.payload); } catch { card = null; }
      if (card && typeof card === "object" && card.panels) {
        const extra = FLOWS_NEURON.contextFacts(neuronContextFor(card));
        if (extra.length) {
          pool = { ...index, facts: (Array.isArray(index.facts) ? index.facts : []).concat(extra) };
          neuronFacts = extra.length;
        }
      }
    }
  }
  const sel = FLOWS_ASK.selectFacts(pool, question,
    subject === null ? undefined : { subject: { tickers: [subject] } });
  const [dossier, tools] = await Promise.all([digging, looking]);
  const { picked: selected, withheld, capped } = sel;
  const picked = (dossier.facts.length ? selected.concat(dossier.facts) : selected).concat(tools.facts);
  const why = (dossier.facts.length ? sel.why + " Plus " + dossier.facts.length + (dossier.facts.length === 1 ? " fact" : " facts") + " from the company dossier." : sel.why) +
    (tools.facts.length ? " Plus " + tools.facts.length + (tools.facts.length === 1 ? " fact" : " facts") + " the Neuron looked up." : "");

  const framed = sel.subjectApplied && subject ? question + " " + subject : question;

  const plain = FLOWS_ASK.renderFactsPlain(picked, framed);

  const age = FLOWS_ASK.briefAge(index, new Date(), FLOWS_LIVE.memoizedClock());

  const spend = await askSpend(env);
  const base = {
    answer: plain, llm: false, guard: null, why, capped,

    withheld: withheld || null,
    lead: stopSaid(asked.read.stop),
    matched: (sel.matched || 0) + dossier.facts.length + tools.facts.length,

    subject: sel.subjectApplied && subject ? subject : null,
    subjectApplied: sel.subjectApplied === true,
    selected: page && page.sel ? FLOWS_TOOLS.selectionName(page.sel) : null,
    neuronFacts,
    dossierFacts: dossier.facts.length,
    tools: { by: tools.by, guard: tools.guard || null, ran: tools.ran, facts: tools.facts.length, silences: tools.silences },
    views: tools.views,
    facts: picked, silences: index.silences || null,
    briefUpdatedAt: updatedAt || null, model: null, note: null, spend,
    session: age,
  };

  if (tools.stop) return { ...base, answer: base.lead, facts: [], matched: 0 };

  const chain = chainFor(env, "ask");
  if (!env.AI || !chain.length) {
    return ({ ...base,
      note: "No model is configured for this site, so this reading is the " +
        "pipeline's own wording. Every figure in it was measured." });
  }

  const built = FLOWS_ASK.promptFor((dossier.facts.length ? selected.concat(dossier.promptFacts) : selected).concat(tools.facts), unheld(framed), age);
  const system = [built.system, dossier.facts.length ? dossier.rule : null, tools.views.length ? ASK_BRIEF_RULE : null].filter(Boolean).join("\n\n");
  const user = dossier.about ? built.user + "\n\n" + dossier.about : built.user;
  let afterCall = null;
  let answered = false;
  const said = await aiCall(env, aiDeps(env), { surface: "ask", chain,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    opts: { maxTokens: 1024, temperature: 0.2 },
    onUsage: () => { answered = true; } });
  if (answered) afterCall = await askSpendStrict(env).catch(() => null);
  const model = said.model;
  const fallback = fallbackNote(said);

  if (said.failure) {
    const failed = said.failure;
    const first = said.attempts[0];
    const afterEmpty = said.attempts.length > 1 && first && first.failed === null;
    const thrown = afterEmpty ? null
      : thrownThenEmptyNote(said.attempts, first && (FALLBACK_FAILED[first.failed] || FALLBACK_FAILED.unreachable));
    const told = afterEmpty
      ? emptyNote(said.attempts) +
        ", and the fallback model asked after it " + FALLBACK_FAILED[failed.why] +
        ", so this reading is the pipeline's own wording. Every figure in it was measured."
      : thrown
        ? thrown + ", so this reading is the pipeline's own wording. Every figure in it was measured."
        : failed.say;

    const meter = afterCall || base.spend;
    const disagrees = failed.why === "allowance"
      && meter !== null && typeof meter.remaining === "number" && meter.remaining > 0;
    const say = disagrees
      ? told + " The meter on this page still showed " + grouped(meter.remaining) +
        " of " + grouped(meter.allowanceNeurons) + " model credits unspent, which means something " +
        "other than this site drew on the same account today. Cloudflare is the " +
        "authority and the meter is not: it can only ever see this site's own calls."
      : told;
    return ({ ...base, spend: meter, note: say, model, llmFailure: failed.why,
      spendDisagrees: disagrees });
  }

  const generated = said.text;
  if (!generated) {
    return ({ ...base, spend: afterCall || base.spend, model,
      note: emptyNote(said.attempts) +
        ", so this reading is the pipeline's own wording. Every figure in it was measured." });
  }

  const guard = await answerTwice(env, "ask", generated, FLOWS_ASK.guardAnswer(generated, picked));
  await said.call.settle(guard.ok ? { llm: true, guard: null } : { llm: false, guard: guard.advice ? "advice" : guard.forecast ? "forecast" : "invented" }, guard.ok ? "" : guard.rejected[0]);
  if (!guard.ok) {

    return ({ ...base, spend: afterCall || base.spend, model, fallback, guard,

      note: "The generated wording was discarded: " +
        (guard.advice
          ? "it told you what to do, and this page states what was measured and gives no advice."
          : guard.forecast
          ? "it claimed what the market is going to do, and this page states what was " +
            "measured and what is already on the calendar."
          : "it stated a figure that appears in none of the measurements it was given, " +
            "which means it was computed rather than quoted.") +
        " What follows is the pipeline's own wording, and every figure in it was measured." });
  }
  return ({ ...base, spend: afterCall || base.spend,
    answer: generated, llm: true, model, fallback, guard });
}

const CHAIN_TTL_SECONDS = 120;

const CHAIN_PAGE_SIZE = 500;

const INFO_TTL_SECONDS = 6 * 3600;

const CHAIN_REFRESH_FLOOR_SECONDS = 15;
const VENDOR_COPY_KEEP_SECONDS = 6 * 3600;

const UW_DEADLINE_MS = RT_LIMITS.callTimeoutMs;

const UW_OHLC_DEADLINE_MS = 6000;

const UW_CHAIN_DEADLINE_MS = 8000;

const UW_DOSSIER_DEADLINE_MS = 20000;

const meterOn = (env) => typeof (env && env.FLOWS_METER) === "string" && env.FLOWS_METER.trim().toLowerCase() === "on";
function tickVendor(env) {
  let seen = null;
  return {
    fetchVendor: (p, params) => uwFetch(env, p, params, {
      deadlineMs: LIVE_BUDGET.tier1TimeoutMs, onMeter: (m) => { seen = newerMeter(seen, m); },
    }),
    meter: () => seen,
  };
}

const METER_KIND = Object.freeze({ timeout: "timeout", network: "network", too_large: "size", unparsable: "parse" });

function meterOf(error) {
  const upstream = Number.isInteger(error && error.upstream) ? error.upstream : 0;
  const kind = error && error.cause && typeof error.cause === "object" ? METER_KIND[error.cause.kind] : undefined;
  if (kind === "size" || kind === "parse") return { status: 200, kind };
  if (upstream) return { status: upstream };
  return { status: 0, kind: kind || (error && error.code === "chain_timeout" ? "timeout" : "network") };
}

async function uwFetch(env, path, params, opts) {
  if (!meterOn(env)) return uwFetchUnmetered(env, path, params, opts);
  const started = Date.now();
  try {
    const body = await uwFetchUnmetered(env, path, params, opts);
    state.vendorMeter.record({ path, ms: Date.now() - started, status: 200 });
    return body;
  } catch (error) {
    if (!(error instanceof HttpError && error.code === "chain_unconfigured")) {
      state.vendorMeter.record({ path, ms: Date.now() - started, ...meterOf(error) });
    }
    throw error;
  }
}

async function readCapped(response, maxBytes) {
  if (!response.body) return { text: "", bytes: 0 };
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      reader.cancel().catch(() => {});
      return { over: total };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength; }
  return { text: new TextDecoder().decode(bytes), bytes: total };
}

async function uwFetchUnmetered(env, path, params, opts) {
  const began = Date.now();
  const maxBytes = opts && Number.isFinite(opts.maxBytes) && opts.maxBytes > 0 ? opts.maxBytes : null;
  const tag = (error, kind, extra) => Object.assign(error, { cause: { kind, status: null, bytes: null, cap: maxBytes, ms: Date.now() - began, ...extra } });
  if (!env.UW_API_KEY) throw tag(new HttpError(503, "chain_unconfigured", "Live chain lookup is not configured"), "unconfigured");
  const url = vendorUrl(vendorBase(env), path, params);
  const deadlineMs = opts && Number.isFinite(opts.deadlineMs) && opts.deadlineMs > 0 ? opts.deadlineMs : UW_DEADLINE_MS;
  const signal = AbortSignal.timeout(deadlineMs);
  const failed = (message, kind, extra) => signal.aborted
    ? tag(new HttpError(504, "chain_timeout", "Market data provider did not answer within " + deadlineMs + " ms"), "timeout", extra)
    : tag(new HttpError(502, "chain_upstream", message), kind, extra);
  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: "Bearer " + env.UW_API_KEY, Accept: "application/json" },
      signal,
    });
  } catch {
    throw failed("Market data provider unreachable", "network");
  }
  const seen = vendorMeter(response.headers, Date.now());
  if (seen) {
    state.keyCounter = newerMeter(state.keyCounter, seen);
    if (opts && typeof opts.onMeter === "function") opts.onMeter(seen);
  }
  if (response.status === 429) {
    if (response.body) response.body.cancel().catch(() => {});
    throw tag(Object.assign(new HttpError(429, "chain_rate_limited", "Market data provider is rate limiting"), { upstream: 429 }), "limited", { status: 429 });
  }
  if (!response.ok) {
    if (response.body) response.body.cancel().catch(() => {});
    throw tag(Object.assign(new HttpError(502, "chain_upstream", "Market data provider returned an error"), { upstream: response.status }), "status", { status: response.status });
  }

  const tooLarge = (bytes) => tag(new HttpError(502, "chain_too_large", "Market data provider body is over the parse ceiling"), "too_large", { status: response.status, bytes });
  if (maxBytes !== null) {
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
      if (response.body) response.body.cancel().catch(() => {});
      throw tooLarge(declared);
    }
    let read;
    try {
      read = await readCapped(response, maxBytes);
    } catch {
      throw failed("Market data provider returned malformed data", "network", { status: response.status });
    }
    if (typeof read.text !== "string") throw tooLarge(read.over);
    try {
      return JSON.parse(read.text);
    } catch {
      throw tag(new HttpError(502, "chain_upstream", "Market data provider returned malformed data"), "unparsable", { status: response.status, bytes: read.bytes });
    }
  }
  try {
    return await response.json();
  } catch {
    throw failed("Market data provider returned malformed data", "unparsable", { status: response.status });
  }
}

async function cachedTickerInfo(env, ctx, ticker, vf) {
  const key = internalKey("info", ticker);
  const cache = edgeCache.handle();
  if (cache) {
    const hit = await edgeCache.get(key);
    if (hit) return hit.json().catch(() => null);
  }
  const raw = await vf(pathFor("info", { ticker }), {})
    .catch(keepRefusal(null));
  if (raw === null) return null;

  const d = raw && !Array.isArray(raw) && raw.data ? raw.data : raw;
  if (!d || typeof d !== "object") return null;
  const out = {
    nextEarningsDate: typeof d.next_earnings_date === "string" ? d.next_earnings_date : null,
    announceTime: typeof d.announce_time === "string" ? d.announce_time : null,

    issueType: typeof d.issue_type === "string" ? d.issue_type : null,

    beta: numOrNull(d.beta),
  };
  if (cache) {
    const store = new Response(JSON.stringify(out), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `max-age=${INFO_TTL_SECONDS}`,
      },
    });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(edgeCache.put(key, store));
    else await edgeCache.put(key, store);
  }
  return out;
}

async function quoteResponse(env, ctx, ticker, allowed) {
  try {
    return await FLOWS_LIVE.serveQuote(env, ctx, ticker, Date.now(), {
      json, build: () => buildLivePayload(env, ticker), allowed });
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    return json({ ticker, status: "unavailable", why: error.code,
      readAt: new Date().toISOString(), price: null, prevClose: null, changePct: null,
      open: null, high: null, low: null, volume: null, marketTime: null, tapeTime: null },
    200, { "Cache-Control": "no-store", "X-Server-Now": String(Date.now()) });
  }
}

const OVERLAID = Object.freeze({ pulse: "live:market", flowalerts: "live:alerts", news: "live:news" });

const isFlowsOwner = (env, session) => rtIsOwner(rtSwitches(env), session && session.username);

const judgedName = (env, session, ticker) => (env.DB && judgeOpen(env, isFlowsOwner(env, session))
  ? ensureFlowsTables(env).then(() => viewRow(env.DB)).then((view) => nameView(view, ticker, Date.now(), FLOWS_LIVE.memoizedClock(Date.now()))).catch(() => null) : null);

async function judgeFiring(env, ctx, at) {
  if (judgeMode(env) === "off") return { skipped: "off" };
  await ensureFlowsTables(env);
  const keep = (promise) => ctx.waitUntil(promise);
  const deps = { ai: () => cappedAi(env, aiMeter(env, AI_JUDGE_SHARE)) };
  const ask = Boolean(env && env.AI) ? (surface, model, request) => aiDecide(env, aiDeps(env, deps.ai), { surface, model, request, keep }) : null;
  return judgeTick(env, at, { ask, clock: FLOWS_LIVE.memoizedClock(at) });
}

const judgedNews = (row, now, clock) => {
  const view = row ? readView(row.ideas) : null;
  return (body) => withJudged(body, view, newsKey, now, clock);
};

const withShape = (stored, shape) => {
  if (!stored || typeof stored.payload !== "string") return stored;
  try { return { ...stored, payload: JSON.stringify(shape(JSON.parse(stored.payload))) }; } catch { return stored; }
};

async function readWithOverlay(env, key, session = null) {
  if (!env.DB) return { stored: null, overlaid: null, failed: true };
  await ensureFlowsTables(env);
  const now = Date.now();
  const judged = key === "news" && judgeOpen(env, isFlowsOwner(env, session));
  const rows = await FLOWS_LIVE.readOverlayRows(env.DB, key, OVERLAID[key], now, judged ? env.DB.prepare(VIEW_SQL) : null).catch(() => null);
  if (!rows) {
    const trace = {};
    const stored = await readFlowsPayload(env, key, trace);
    return { stored, overlaid: null, failed: !!trace.failed };
  }
  const { nightly, live, clock } = rows;
  const shape = judged ? judgedNews(rows.beside, now, clock) : undefined;
  const stored = judged ? withShape(nightly, shape) : nightly;
  if (!live) return { stored, overlaid: null, failed: false };
  try {
    const overlaid = key === "flowalerts"
      ? FLOWS_LIVE.overlayFlowalerts(stored ? { session: stored.fresh && stored.fresh.session } : null, live, now, clock)
      : key === "news" ? FLOWS_LIVE.overlayNews(stored, live, now, clock, { json, shape })
        : stored ? FLOWS_LIVE.overlayPulse(stored, live, now, clock, { json }) : null;
    return { stored, overlaid, failed: false };
  } catch {
    return { stored, overlaid: null, failed: false };
  }
}

async function buildLivePayload(env, ticker) {
  const raw = await uwFetch(env, pathFor("stock-state", { ticker }), {});
  const d = raw && !Array.isArray(raw) && raw.data ? raw.data : raw;
  const live = d && typeof d === "object" && !Array.isArray(d) ? d : null;
  const readAt = new Date().toISOString();
  if (live === null) {
    return { ticker, status: "unreadable", readAt, price: null, prevClose: null,
      changePct: null, open: null, high: null, low: null, volume: null,
      marketTime: null, tapeTime: null };
  }
  const price = numOrNull(live.close);
  const prevClose = numOrNull(live.prev_close);
  const changePct = price !== null && prevClose !== null && prevClose > 0
    ? price / prevClose - 1 : null;
  return {
    ticker,
    status: price !== null && price > 0 ? "ok" : "quiet",
    readAt,
    price, prevClose, changePct,
    open: numOrNull(live.open), high: numOrNull(live.high), low: numOrNull(live.low),
    volume: numOrNull(live.volume ?? live.total_volume),
    marketTime: live.market_time ? String(live.market_time) : null,
    tapeTime: live.tape_time ? String(live.tape_time) : null,
  };
}

const FLIGHT_JOIN_MS = 18000;

const readClassOf = (error) => (error && error.details && error.details.read && typeof error.details.read.class === "string" ? error.details.read.class : null);

async function serveCachedVendorRead({ env, ctx, cacheKey, wantsRefresh, build, ttlSeconds, gate, ttlOf = null, failKey = null, failTtlSeconds = 0, flights = null }) {
  const ttl = Number.isFinite(ttlSeconds) && ttlSeconds > 0 ? ttlSeconds : CHAIN_TTL_SECONDS;
  const keep = Math.max(ttl, VENDOR_COPY_KEEP_SECONDS);
  const cache = edgeCache.handle();

  const match = cache ? await cache.match(cacheKey) : null;
  const storedAt = match ? Number(match.headers.get("X-Chain-Stored")) : NaN;
  const ageSeconds = Number.isFinite(storedAt) ? (Date.now() / 1000) - storedAt : Infinity;
  const hit = match && ageSeconds < keep ? match : null;
  const ownTtl = hit ? Number(hit.headers.get("X-Chain-Ttl")) : NaN;
  const fresh = Number.isFinite(ownTtl) && ownTtl > 0 ? Math.min(ttl, ownTtl) : ttl;

  const serveCached = hit && ageSeconds < (wantsRefresh ? CHAIN_REFRESH_FLOOR_SECONDS : fresh);
  if (serveCached) {
    const out = new Response(hit.body, hit);
    out.headers.set("X-Chain-Cache", wantsRefresh ? "throttled" : "hit");
    out.headers.set("X-Chain-Age", String(Math.max(0, Math.round(ageSeconds))));

    out.headers.set("Cache-Control", "no-store");
    return out;
  }

  const kept = (reason) => {
    const out = new Response(hit.body, hit);
    out.headers.set("X-Chain-Cache", "throttled");
    out.headers.set("X-Chain-Age", String(Math.max(0, Math.round(ageSeconds))));
    out.headers.set("Cache-Control", "no-store");
    out.headers.set("X-Fresh-State", "stale");
    out.headers.set("X-Fresh-Reason", reason);
    return out;
  };

  const refuse = () => {
    if (!hit) {
      throw new HttpError(429, "rate_limited", "Too many market data reads in the last minute; try again shortly.",
        { "Retry-After": String(MEMBER_VENDOR_PERIOD_S) });
    }
    const out = kept("throttled");
    out.headers.set("X-Fresh-Throttled", "1");
    return out;
  };

  const failure = (error) => {
    if (failKey && hit) return kept(readClassOf(error) || error.code);
    throw error;
  };

  if (failKey && cache) {
    const mark = await cache.match(failKey).catch(() => null);
    const held = mark ? await mark.json().catch(() => null) : null;
    if (held && held.error && typeof held.error.code === "string" && Number.isInteger(held.status)) {
      return failure(new HttpError(held.status, held.error.code, held.error.message, undefined, held.read ? { read: held.read } : undefined));
    }
  }

  const key = cacheKey.url;
  if (flights && flights.has(key)) {
    const joined = flights.get(key);
    const since = Date.now();
    if (await FLOWS_LIVE.settledWithin(joined, FLIGHT_JOIN_MS) !== "settled") {
      FLOWS_LIVE.flightAbandoned("vendor-read", since, 1, false);
      return failure(HttpError.of("chain_timeout"));
    }
    const out = await joined;
    if (out.payload !== undefined) return json(out.payload, 200, { "Cache-Control": "no-store", "X-Chain-Cache": "joined", "X-Chain-Age": "0" });
    if (out.error instanceof HttpError) return failure(out.error);
    if (!out.refused) throw out.error;
  }

  const flight = (async () => {
    if (gate && !(await gate.member())) return { refused: true };
    try {
      return { payload: await build(gate ? chargedFetch(env, gate) : (path, params, opts) => uwFetch(env, path, params, opts)) };
    } catch (error) {
      return error instanceof VendorRefused ? { refused: true } : { error };
    }
  })();
  if (flights) {
    flights.set(key, flight);
    flight.then(() => { if (flights.get(key) === flight) flights.delete(key); });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(flight);
  }
  const done = await flight;
  if (done.refused) return refuse();
  if (done.error) {
    const error = done.error;
    if (!(error instanceof HttpError)) throw error;
    if (failKey && cache && failTtlSeconds > 0) {
      const read = error.details && error.details.read ? error.details.read : null;
      const body = JSON.stringify({ status: error.status, error: { code: error.code, message: error.message }, ...(read ? { read } : {}) });
      const put = edgeCache.put(failKey, new Response(body, {
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${Math.round(failTtlSeconds)}` },
      }));
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put);
      else await put;
    }
    return failure(error);
  }
  const payload = done.payload;
  const body = JSON.stringify(payload);
  const own = typeof ttlOf === "function" ? Number(ttlOf(payload)) : NaN;

  if (cache) {
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `max-age=${keep}`,
      "X-Chain-Stored": String(Math.floor(Date.now() / 1000)),
    };
    if (Number.isFinite(own) && own > 0) headers["X-Chain-Ttl"] = String(Math.round(own));
    const store = new Response(body, { headers });

    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(edgeCache.put(cacheKey, store));
    else await edgeCache.put(cacheKey, store);
  }

  return json(payload, 200, { "Cache-Control": "no-store", "X-Chain-Cache": "miss", "X-Chain-Age": "0" });
}

const positiveOrNull = (value) => {
  const n = numOrNull(value);
  return n !== null && n > 0 ? n : null;
};

function chainReadMs(env) {
  if (vendorRedirected(env) && env.UW_NOW) {
    const pinned = Date.parse(env.UW_NOW);
    if (Number.isFinite(pinned)) return pinned;
  }
  return Date.now();
}

function offMarketChain(list, ivBasis, rankBy) {
  return {
    rows: [],
    gated: {
      unpriceable: 0, nonStandard: 0, offMarket: list.length, spread: 0, openInterest: 0,
      premium: 0, expiry: 0, strategy: 0,
    },
    screened: list.length,
    priced: 0,
    ivBasis,
    rankedBy: rankBy,
    gates: DEFAULT_GATES,
    forwards: [],
    fwd: [],
    ivSurface: {
      ...ivSurface([], { ivBasis }),
      reason: "the chain and the underlying's price do not belong to the same moment, so no smile is drawn",
    },
  };
}

async function buildChainPayload(env, ctx, vf, { ticker, strategy, rankBy, limit, terms, refresh }) {
  if (strategy === "sc" && scServerRankOff(env)) return { ...(await buildChainPayload(env, ctx, vf, { ticker, strategy: "cc", rankBy, limit, terms, refresh })), scOff: true };
  if (strategy === "sc") return buildShortCallPayload(env, ctx, vf, { ticker, terms, refresh });
  const chainPage = (page) => vf(pathFor("option-contracts", { ticker }), {

    maybe_otm_only: "true",
    exclude_zero_oi_chains: "true",
    limit: CHAIN_PAGE_SIZE,
    ...(page > 1 ? { page } : {}),
  }, { deadlineMs: UW_CHAIN_DEADLINE_MS });

  const cardPending = keepAlive(ctx, readCardWithEngine(env, ticker).catch(() => null));
  const [firstPage, candles, state, info, cardRead] = await Promise.all([
    chainPage(1),
    vf(pathFor("ohlc-1d", { ticker }), { timeframe: "5D" }, { deadlineMs: UW_OHLC_DEADLINE_MS }),

    vf(pathFor("stock-state", { ticker }), {}).catch(keepRefusal(null)),

    cachedTickerInfo(env, ctx, ticker, vf),
    cardPending,
  ]);
  const readMs = chainReadMs(env);

  const unwrap = (r) => (Array.isArray(r) ? r : (r && r.data) || []);
  const rows = unwrap(firstPage);
  const bars = unwrap(candles);
  if (!rows.length) throw new HttpError(404, "chain_empty", "No listed options found for that symbol");

  let truncated = false;
  if (rows.length >= CHAIN_PAGE_SIZE) {
    const second = unwrap(await chainPage(2).catch(keepRefusal([])));
    for (const r of second) rows.push(r);

    truncated = second.length >= CHAIN_PAGE_SIZE;
  }

  const print = printOf({ state, bars, readMs });
  if (print === null) throw new HttpError(502, "chain_no_spot", "No regular-session price for that symbol");

  const asOf = etDayOf(readMs);
  const live = stateOf(state);

  const engineRate = cardRead && cardRead.card && cardRead.card.engine && cardRead.card.engine.rate &&
    Number.isFinite(cardRead.card.engine.rate.r) ? cardRead.card.engine.rate.r : PRICING_RATE;
  let found;
  try {
    found = coherence({
      rows, spot: print.spot, asOf, printSource: print.source, readMs, rate: engineRate, ticker,
    });
  } catch (error) {
    logFailure("warn", "chain coherence check failed", { ticker }, error);
    found = { status: "unchecked", spot: print.spot, printSpot: print.spot, impliedSpot: null, offMarket: [] };
  }
  const spot = found.spot;

  const cardEngine = deskEngine(cardRead && cardRead.card, Date.now());
  const ranked = found.status === "mismatch"
    ? offMarketChain(rows, "not read: the quotes and the price disagree", rankBy)
    : rankChain(rows, {
      spot, asOf, strategy, rankBy, limit, ticker, readMs, rate: engineRate,
      carry: deskCarry(cardRead && cardRead.card && cardRead.card.engine && cardRead.card.engine.facts, found.status),
      fwdCarry: cardEngine.status === "ok" ? cardCarry(cardEngine.facts) : null,
    });

  return chainEnvelope({ ticker, strategy, spot, asOf, print, found, live, info, cardRead, readMs, ranked, truncated });
}

function chainEnvelope({ ticker, strategy, spot, asOf, print, found, live, info, cardRead, readMs, ranked, truncated, extra = null }) {
  const earnDate = info ? info.nextEarningsDate : null;
  const noEarnings = info ? earnDate === null && hasNoEarnings(info.issueType) : false;
  for (const row of ranked.rows) {
    row.crossesEarnings = !info ? null
      : noEarnings ? false
        : crossesEarnings(row.expiry, earnDate, info.announceTime, { asOf, readMs });
  }
  return {
    ticker, spot, asOf,
    sessionDate: print.sessionDate,
    spotSource: print.source === "stock-state" ? "stock-state" : "daily-close",

    basis: {
      status: found.status,
      spot,
      printSpot: found.printSpot,
      printSource: print.source,
      printNote: print.note,
      impliedSpot: found.impliedSpot,
      offMarket: found.offMarket.length,
    },

    marketTime: print.marketTime,
    tapeTime: print.tapeTime,
    prevClose: positiveOrNull(live && live.prev_close),
    strategy, ...ranked,

    truncated,
    pageSize: CHAIN_PAGE_SIZE,

    earnings: info
      ? { date: earnDate, announceTime: info.announceTime, issueType: info.issueType,
        past: earnDate !== null && earnDate < asOf,
        precedesSale: earnDate === null ? null : reportPrecedesSale(earnDate, info.announceTime, { readMs }) }
      : null,
    engine: deskEngine(cardRead && cardRead.card, Date.now()),
    generatedAt: new Date(readMs).toISOString(),
    ...(extra || {}),
  };
}

const scServerRankOff = (env) => String(env && env.FLOWS_DESK_SC_PAGES).trim() === "0";

const SC_REFRESH_LIMIT = 3;
const SC_REFRESH_WINDOW_MS = 60000;

function scRefreshAllowed(session, now = Date.now()) {
  const id = memberId(session);
  if (id === null) return true;
  const stamps = (state.scRefreshes.get(id) || []).filter((t) => now - t < SC_REFRESH_WINDOW_MS);
  if (stamps.length >= SC_REFRESH_LIMIT) { state.scRefreshes.set(id, stamps); return false; }
  stamps.push(now);
  state.scRefreshes.set(id, stamps);
  if (state.scRefreshes.size > 500) for (const [k, v] of state.scRefreshes) if (!v.some((t) => now - t < SC_REFRESH_WINDOW_MS)) state.scRefreshes.delete(k);
  return true;
}

function exDatesOf(extra) {
  let x;
  try { x = JSON.parse(extra.payload); } catch { return null; }
  const part = x && x.vx && x.vx.dividends;
  if (!["fresh", "stale"].includes(partState(part, "dividends", Date.now()))) return null;
  const d = part.x;
  if (!d || d.ok !== true) return null;
  const out = new Set();
  if (typeof d.nextEx === "string") out.add(d.nextEx);
  if (Array.isArray(d.declared)) for (const e of d.declared) if (e && typeof e.ex === "string") out.add(e.ex);
  return out.size ? Array.from(out).sort() : null;
}

const scPageCeiling = (env) => {
  const v = Number.parseInt(env && env.FLOWS_DESK_SC_PAGES, 10);
  return Number.isInteger(v) && v >= 1 && v <= SC_MAX_PAGES ? v : SC_PAGES_DEFAULT;
};

async function readShortCallSnapshot(env, ctx, vf, ticker) {
  const maxPages = scPageCeiling(env);
  const chainPage = (page) => vf(pathFor("option-contracts", { ticker }), {
    exclude_zero_oi_chains: "true",
    min_dte: 0,
    max_dte: 401,
    limit: SC_PAGE_SIZE,
    ...(page > 1 ? { page } : {}),
  }, { deadlineMs: UW_CHAIN_DEADLINE_MS });

  const exPending = keepAlive(ctx, readFlowsPayload(env, "card-x:" + ticker).then((r) => (r ? exDatesOf(r) : null)).catch(() => null));
  const cardPending = keepAlive(ctx, readCardWithEngine(env, ticker).catch(() => null));
  const [firstPage, candles, state, info, cardRead, exDates] = await Promise.all([
    chainPage(1),
    vf(pathFor("ohlc-1d", { ticker }), { timeframe: "5D" }, { deadlineMs: UW_OHLC_DEADLINE_MS }),
    vf(pathFor("stock-state", { ticker }), {}).catch(keepRefusal(null)),
    cachedTickerInfo(env, ctx, ticker, vf),
    cardPending,
    exPending,
  ]);
  const readMs = chainReadMs(env);
  const unwrap = (r) => (Array.isArray(r) ? r : (r && r.data) || []);
  if (!unwrap(firstPage).length) throw new HttpError(404, "chain_empty", "No listed options found for that symbol");
  const got = await gatherPages({ first: firstPage, page: chainPage, unwrap, refused: (error) => error instanceof VendorRefused, maxPages });
  const print = printOf({ state, bars: unwrap(candles), readMs });
  if (print === null) throw new HttpError(502, "chain_no_spot", "No regular-session price for that symbol");
  const asOf = etDayOf(readMs);
  const engineRate = cardRead && cardRead.card && cardRead.card.engine && cardRead.card.engine.rate &&
    Number.isFinite(cardRead.card.engine.rate.r) ? cardRead.card.engine.rate.r : PRICING_RATE;
  let found;
  try {
    found = coherence({ rows: got.rows, spot: print.spot, asOf, printSource: print.source, readMs, rate: engineRate, ticker });
  } catch (error) {
    logFailure("warn", "chain coherence check failed", { ticker }, error);
    found = { status: "unchecked", spot: print.spot, printSpot: print.spot, impliedSpot: null, offMarket: [] };
  }
  return { exDates, rows: got.rows, pages: got.pages, failed: got.failed, budget: got.budget, truncated: got.truncated, maxPages, readMs, print, found, asOf, live: stateOf(state), info, cardRead, engineRate };
}

async function buildShortCallPayload(env, ctx, vf, { ticker, terms, refresh = false }) {
  if (refresh) state.scChains.delete(ticker);
  let snap = chainCacheGet(state.scChains, ticker, Date.now());
  if (snap === null) {
    snap = await singleFlight(state.scFlights, ticker, () => readShortCallSnapshot(env, ctx, vf, ticker));
    if (!snap.budget && snap.failed === 0) chainCachePut(state.scChains, ticker, snap, Date.now());
  }
  const { rows, print, found, asOf, readMs, cardRead, engineRate, exDates } = snap;
  const spot = found.spot;
  const engine = deskEngine(cardRead && cardRead.card, Date.now());
  const shed = [];
  if (snap.truncated) shed.push({ why: "input-ceiling", n: snap.pages });
  if (snap.budget) shed.push({ why: "budget", n: 1 });
  const ranked = found.status === "mismatch"
    ? { ...offMarketChain(rows, "not read: the quotes and the price disagree", "annualized"), cut: null }
    : rankShortCalls(rows, {
      ticker, spot, readMs, asOfDay: asOf, rate: engineRate, rateMethod: engine.status === "ok" && engine.rate ? engine.rate.method : null,
      facts: engine.status === "ok" ? engine.facts : [], terms: { h: terms.haircut, f: terms.floor }, pages: snap.pages, truncated: snap.truncated, shed, exDates,
    });
  return chainEnvelope({ ticker, strategy: "sc", spot, asOf, print, found, live: snap.live, info: snap.info, cardRead, readMs, ranked, truncated: snap.truncated });
}

function deskEngine(card, nowMs) {
  const block = card && card.engine && typeof card.engine === "object" && Array.isArray(card.engine.facts) ? card.engine : null;
  if (!block) return { status: "unavailable", reason: card ? "this name's card carries no engine block" : "no card is published for this name" };
  return {
    status: "ok", v: QUANT_CARD_VERSION, cardSession: card.sessionDate || null, asOf: block.asOf || null,
    rate: block.rate || null, pLaw: block.pLaw || null, event: block.event || null, facts: block.facts,
    levels: block.levels || null, state: block.state || null, expiries: deskSmiles(block.expiries),
    stale: engineStale({
      cardSession: card.sessionDate, blockAsOf: block.asOf,
      expectedSession: card.sessionDate ? FLOWS_ASK.briefAge({ sessionDate: card.sessionDate }, new Date(nowMs), FLOWS_LIVE.memoizedClock(nowMs)).expected : null,
    }),
  };
}

const STRATEGY_INDEX = "SPY";


const STRATEGY_PAGES_PER_TYPE = 2;

async function cachedIndexSpot(env, ctx, vf) {
  const key = internalKey("index", STRATEGY_INDEX);
  const cache = edgeCache.handle();
  if (cache) {
    const hit = await edgeCache.get(key);
    if (hit) return hit.json().catch(() => null);
  }
  const raw = await vf(pathFor("stock-state", { ticker: STRATEGY_INDEX }), {}).catch(keepRefusal(null));
  if (raw === null) return null;
  const d = raw && !Array.isArray(raw) && raw.data ? raw.data : raw;
  const close = numOrNull(d && d.close);
  if (close === null || close <= 0) return null;
  const out = {
    symbol: STRATEGY_INDEX,
    spot: close,
    tapeTime: d && d.tape_time ? String(d.tape_time) : null,
  };
  if (cache) {
    const store = new Response(JSON.stringify(out), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `max-age=${CHAIN_TTL_SECONDS}`,
      },
    });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(edgeCache.put(key, store));
    else await edgeCache.put(key, store);
  }
  return out;
}

const unwrapRows = (r) => (Array.isArray(r) ? r : (r && r.data) || []);

async function buildStrategyContext(env, ctx, vf, ticker) {
  const [breakdown, candles, state, info] = await Promise.all([
    vf(pathFor("expiry-breakdown", { ticker }), {}, { deadlineMs: UW_OHLC_DEADLINE_MS }).catch(keepRefusal(null)),
    vf(pathFor("ohlc-1d", { ticker }), { timeframe: "5D" }, { deadlineMs: UW_OHLC_DEADLINE_MS }),
    vf(pathFor("stock-state", { ticker }), {}).catch(keepRefusal(null)),
    cachedTickerInfo(env, ctx, ticker, vf),
  ]);
  const readMs = chainReadMs(env);

  const print = printOf({ state, bars: unwrapRows(candles), readMs });
  if (print === null) throw new HttpError(502, "chain_no_spot", "No regular-session price for that symbol");
  const spot = print.spot;
  const live = stateOf(state);
  const asOf = print.sessionDate;
  if (!asOf) throw new HttpError(502, "chain_no_spot", "No usable session date for that symbol");

  const readExpiries = (raw) => readExpiryBreakdown(unwrapRows(raw));

  let expiries = readExpiries(breakdown);

  let expiryDate = null;
  if (breakdown !== null && !expiries.length && asOf) {
    const retry = await vf(pathFor("expiry-breakdown", { ticker }), { date: asOf }, { deadlineMs: UW_OHLC_DEADLINE_MS })
      .catch(keepRefusal(null));
    if (retry !== null) {
      const dated = readExpiries(retry);
      if (dated.length) { expiries = dated; expiryDate = asOf; }
    }
  }

  let expirySource = "breakdown";
  if (breakdown !== null && !expiries.length && asOf) {
    const exposure = await vf(pathFor("greek-exposure-expiry", { ticker }), {}, { deadlineMs: UW_OHLC_DEADLINE_MS })
      .catch(keepRefusal(null));
    if (exposure !== null) {
      const listed = readExpiries(exposure)
        .filter((e) => e.expiry >= asOf)
        .map((e) => ({ expiry: e.expiry, chains: null, oi: null, volume: null }));
      if (listed.length) { expiries = listed; expirySource = "exposure"; }
    }
  }

  const index = await cachedIndexSpot(env, ctx, vf);

  return {
    mode: "context",
    ticker, spot, asOf,
    spotSource: print.source === "stock-state" ? "stock-state" : "daily-close",
    basis: {
      status: "unchecked", spot, printSpot: spot, printSource: print.source, printNote: print.note,
      impliedSpot: null, offMarket: 0,
    },
    marketTime: print.marketTime,
    tapeTime: print.tapeTime,
    prevClose: positiveOrNull(live && live.prev_close),

    expiries,
    expiryStatus: breakdown === null ? "unreadable" : (expiries.length ? "ok" : "quiet"),

    expiryDate,

    expirySource,

    beta: info && Number.isFinite(info.beta) ? info.beta : null,

    index,
    earnings: info
      ? { date: info.nextEarningsDate, announceTime: info.announceTime, issueType: info.issueType }
      : null,
    generatedAt: new Date().toISOString(),
  };
}

function strategyEngine({ ticker, expiry, calls, puts, spot, card, nowMs, rank }) {
  const block = card && card.engine && typeof card.engine === "object" && Array.isArray(card.engine.facts) ? card.engine : null;
  const book = bookRows(calls, puts, optionRoot(ticker));
  const rows = book.length ? [{ expiry, rows: book }] : [];
  if (!rows.length) return { status: "unavailable", reason: "no contract on this expiry parsed as the ticker's own" };
  if (!(spot > 0)) return { status: "unavailable", reason: "no regular-session price to price against" };
  const state = block && block.state ? block.state
    : card && card.panels ? engineState(FLOWS_NEURON.regimeState(card, {})) : engineState(null);
  const out = runCardEngine({
    ticker, asOfMs: nowMs, spot, expiries: rows,
    rate: block && block.rate ? block.rate : null,
    facts: block ? block.facts : [], state, pLaw: block ? block.pLaw : null,
    levels: block ? block.levels : null, event: block ? block.event : null,
    atr: block ? block.atr : null, fits: true, rank,
    stale: engineStale({
      cardSession: card ? card.sessionDate : null, blockAsOf: block ? block.asOf : null,
      expectedSession: card && card.sessionDate ? FLOWS_ASK.briefAge({ sessionDate: card.sessionDate }, new Date(nowMs), FLOWS_LIVE.memoizedClock(nowMs)).expected : null,
    }),
  });
  return {
    status: "ok", v: QUANT_CARD_VERSION, cardSession: card ? card.sessionDate || null : null,
    lawFrom: block && block.pLaw ? "card" : null, ...out,
  };
}

async function buildStrategyExpiry(env, ctx, vf, ticker, expiry, { engine = false } = {}) {
  const page = (optionType, n) => vf(pathFor("option-contracts", { ticker }), {

    expiry,
    option_type: optionType,
    limit: CHAIN_PAGE_SIZE,
    ...(n > 1 ? { page: n } : {}),
  }, { deadlineMs: UW_CHAIN_DEADLINE_MS });

  const cardPending = engine ? keepAlive(ctx, readCardWithEngine(env, ticker).catch(() => null)) : Promise.resolve(null);
  const [callsFirst, putsFirst, liveState, cardRead] = await Promise.all([
    page("call", 1), page("put", 1),
    engine ? vf(pathFor("stock-state", { ticker }), {}).catch(keepRefusal(null)) : Promise.resolve(null),
    cardPending,
  ]);

  const gather = async (optionType, first) => {
    const rows = unwrapRows(first);
    let truncated = false;
    if (rows.length >= CHAIN_PAGE_SIZE) {
      for (let n = 2; n <= STRATEGY_PAGES_PER_TYPE; n++) {
        const next = unwrapRows(await page(optionType, n).catch(keepRefusal([])));
        for (const r of next) rows.push(r);

        truncated = next.length >= CHAIN_PAGE_SIZE;
        if (!truncated) break;
      }
    }
    return { rows, truncated };
  };

  const [calls, puts] = await Promise.all([gather("call", callsFirst), gather("put", putsFirst)]);

  const ivRaw = [];
  for (const r of calls.rows) ivRaw.push(r && r.implied_volatility);
  for (const r of puts.rows) ivRaw.push(r && r.implied_volatility);
  const iv = ivConvention(ivRaw);

  let missingGreeks = 0;
  let offExpiry = 0;
  const shape = (raw, wantType) => {
    const out = [];
    for (const r of raw) {
      if (!r || typeof r !== "object") continue;
      const sym = typeof r.option_symbol === "string" ? r.option_symbol : null;
      const parsed = sym ? parseOptionSymbol(sym) : null;

      if (!parsed) continue;

      if (parsed.expiry !== expiry || (parsed.type === "C" ? "call" : "put") !== wantType) {
        offExpiry++;
        continue;
      }
      const rawIv = numOrNull(r.implied_volatility);
      const dl = numOrNull(r.delta), gm = numOrNull(r.gamma);
      const th = numOrNull(r.theta), vg = numOrNull(r.vega), rh = numOrNull(r.rho);
      if (dl === null || gm === null || th === null || vg === null) missingGreeks++;
      out.push({
        sym, k: parsed.strike,
        bid: numOrNull(r.nbbo_bid), ask: numOrNull(r.nbbo_ask),
        iv: rawIv === null ? null : rawIv / iv.divisor,
        dl, gm, th, vg, rh,
        vol: numOrNull(r.volume), oi: numOrNull(r.open_interest),
      });
    }
    out.sort((a, b) => a.k - b.k);
    return out;
  };

  const callRows = shape(calls.rows, "call");
  const putRows = shape(puts.rows, "put");

  let engineBlock = null;
  if (engine) {
    const card = cardRead && cardRead.card ? cardRead.card : null;
    const readMs = chainReadMs(env);
    let print = printOf({ state: liveState, bars: [], readMs });
    if (print === null || print.source !== "stock-state") {
      const candles = await vf(pathFor("ohlc-1d", { ticker }), { timeframe: "5D" }, { deadlineMs: UW_OHLC_DEADLINE_MS }).catch(keepRefusal(null));
      print = printOf({ state: liveState, bars: unwrapRows(candles), readMs });
    }
    const spot = print === null ? null : print.spot;
    try {
      engineBlock = strategyEngine({ ticker, expiry, calls: callRows, puts: putRows, spot, card, nowMs: Date.now(), rank: rankModeOf(env && env.FLOWS_RANK) });
      engineBlock.spotSource = print === null ? null : print.source;
    } catch (error) {
      engineBlock = { status: "unavailable", reason: "the engine failed on this expiry: " + (errorText(error)) };
    }
  }

  return {
    mode: "expiry",
    ticker, expiry,
    calls: callRows, puts: putRows,

    callsTruncated: calls.truncated,
    putsTruncated: puts.truncated,
    pageSize: CHAIN_PAGE_SIZE,
    pagesPerType: STRATEGY_PAGES_PER_TYPE,
    ivBasis: iv.basis,

    missingGreeks,

    offExpiry,
    ...(engine ? { engine: engineBlock } : {}),
    generatedAt: new Date().toISOString(),
  };
}

function startFlowsSchemaFlight(env) {
  const flight = (async () => {
    try {
      await applySchema(env.DB);
      state.flowsSchemaReady = true;
    } catch (error) {
      logFailure("warn", "flows schema bootstrap failed", {}, error);
    }
  })().finally(() => { if (state.flowsSchemaFlight === flight) state.flowsSchemaFlight = null; });
  state.flowsSchemaFlight = flight;
  return flight;
}
async function ensureFlowsTables(env) {
  if (state.flowsSchemaReady || !env.DB) return;
  const since = Date.now();
  let abandoned = 0;
  for (let attempt = 0; attempt < 2 && !state.flowsSchemaReady; attempt++) {
    const flight = state.flowsSchemaFlight || startFlowsSchemaFlight(env);
    if (await FLOWS_LIVE.settledWithin(flight, FLOWS_LIVE.FLIGHT_WAIT_MS, () => state.flowsSchemaReady)) break;
    if (state.flowsSchemaFlight === flight) { state.flowsSchemaFlight = null; abandoned++; }
  }
  if (abandoned) FLOWS_LIVE.flightAbandoned("schema", since, abandoned, state.flowsSchemaReady);
}

function flowsThrottleKey(request, username, members) {
  return throttleBucket(username, members) + "|" + throttleAddress(request.headers.get("CF-Connecting-IP"));
}

async function flowsLockRecord(env, username) {
  if (!username || !env.DB) return null;
  await ensureFlowsTables(env);
  try {
    return await env.DB.prepare(
      "SELECT failures, first_at FROM flows_login_failures WHERE username = ?"
    ).bind(username).first();
  } catch { return null; }
}

async function recordFlowsFailure(env, username, previous) {

  if (!username || !env.DB) return;
  await ensureFlowsTables(env);
  const now = Date.now();
  const next = nextFailureState(previous, now);
  try {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM flows_login_failures WHERE username = ? AND first_at < ?").bind(username, staleFailureCutoff(now)),
      env.DB.prepare(
        "INSERT INTO flows_login_failures (username, failures, first_at) VALUES (?, ?, ?) " +
        "ON CONFLICT(username) DO UPDATE SET failures = excluded.failures, first_at = excluded.first_at"
      ).bind(username, next.failures, next.first_at),
    ]);
  } catch {   }
}

async function clearFlowsFailures(env, username) {
  if (!username || !env.DB) return;
  try {
    await env.DB.prepare("DELETE FROM flows_login_failures WHERE username = ?").bind(username).run();
  } catch {   }
}

async function currentUser(request, env) {
  const token = getCookie(request, "session");
  if (!token || !env.SESSION_SECRET) return null;
  const payload = await verifySession(token, env.SESSION_SECRET);

  if (!payload || !isLearnAudience(payload)) return null;
  return { id: payload.sub, email: payload.email || "", name: payload.name || "" };
}

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

function courseStructuredData(pageUrl, meta) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Course", "@id": pageUrl, url: pageUrl,
        name: meta.name, description: meta.description,
        provider: { "@type": "Person", "@id": SITE_ORIGIN + "/#person", name: "Anıl Kaya", url: SITE_ORIGIN + "/" },
        isAccessibleForFree: true, inLanguage: "en", educationalLevel: meta.level,
        hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online" },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_ORIGIN + "/" },
          { "@type": "ListItem", position: 2, name: "Econometrics Lab", item: SITE_ORIGIN + "/lab/" },
          { "@type": "ListItem", position: 3, name: meta.name, item: pageUrl },
        ],
      },
    ],
  }).replace(/</g, "\\u003c");
}

function courseFallback(meta) {
  return '<div class="course-fallback">' +
    '<nav class="course-breadcrumb" aria-label="Breadcrumb"><a href="/lab/">Econometrics Lab</a><span aria-hidden="true">/</span><span>' + escapeHTML(meta.name) + "</span></nav>" +
    "<h1>" + escapeHTML(meta.name) + "</h1>" +
    "<p>" + escapeHTML(meta.description) + "</p>" +
    '<p class="course-fallback__meta">' + escapeHTML(meta.level) + " · " + meta.modules.length + " modules · Free and browser-based</p>" +
    '<p><a class="btn btn--gold" href="#courseModules">View the course outline</a></p>' +
    "</div>";
}

const outlineFigure = (figure) => (figure ? '<noscript><img src="' + figure.src + '" width="' + figure.w + '" height="' + figure.h + '" alt="' + escapeHTML(figure.says) + '"><p aria-hidden="true">' + escapeHTML(figure.says) + "</p></noscript>" : "");

function courseOverview(meta) {
  const modules = meta.modules.map((module) =>
    '<article class="course-outline__module"><h3>' + escapeHTML(module.title) + "</h3><p>" + escapeHTML(module.summary) + "</p>" + outlineFigure(module.figure) + "</article>"
  ).join("");
  const related = COURSE_TOPICS.filter((topic) => topic.id !== meta.id).map((topic) =>
    '<li><a href="' + topic.path + '">' + escapeHTML(topic.name) + "</a></li>"
  ).join("");
  return '<section class="course-overview" aria-labelledby="courseOverviewTitle">' +
    '<p class="course-overview__kicker">Course overview</p>' +
    '<h2 id="courseOverviewTitle">Learn ' + escapeHTML(meta.name) + " interactively</h2>" +
    "<p>This free course uses real Python and statsmodels in your browser. Work through the modules below with explanations, executable examples, interactive controls, and questions.</p>" +
    '<div class="course-outline" id="courseModules">' + modules + "</div>" +
    '<p class="course-overview__byline">Course by <a href="/">Anıl Kaya</a> · ' + escapeHTML(meta.level) + " level</p>" +
    '<h2 class="course-overview__related-title">Explore other econometrics courses</h2>' +
    '<ul class="course-related">' + related + "</ul>" +
    "</section>";
}

async function renderCourse(request, env, url, meta, ctx) {

  const cache = request.method === "GET" ? edgeCache.handle() : null;
  const cacheKey = cache ? new Request(url.origin + meta.path) : null;
  if (cacheKey) {
    const hit = await edgeCache.get(cacheKey);
    if (hit) return hit;
  }

  const headers = new Headers(request.headers);
  headers.set("Accept-Encoding", "identity");
  for (const name of ["If-None-Match", "If-Modified-Since", "If-Match", "If-Unmodified-Since", "Range", "If-Range"]) {
    headers.delete(name);
  }
  const asset = await env.ASSETS.fetch(new Request(url.origin + COURSE_ASSET_PATH, { method: "GET", headers }));
  if (!(asset.headers.get("Content-Type") || "").includes("text/html")) return asset;

  const pageUrl = SITE_ORIGIN + meta.path;
  const imageUrl = SITE_ORIGIN + meta.image;
  const structured = courseStructuredData(pageUrl, meta);

  let assetVersion = "";
  const transformed = new HTMLRewriter()
    .on("html", { element: (el) => { assetVersion = el.getAttribute("data-asset-version") || ""; } })
    .on("head", { element: (el) => {
      const query = assetVersion ? "?v=" + encodeURIComponent(assetVersion) : "";
      const base = "/assets/data/courses/" + encodeURIComponent(meta.id) + "/";
      el.prepend('<link rel="preload" as="fetch" crossorigin="anonymous" href="' + base + "manifest.json" + query + '">' +
        '<link rel="preload" as="fetch" crossorigin="anonymous" href="' + base + encodeURIComponent(meta.modules[0].id) + ".json" + query + '">', { html: true });
    } })
    .on("title", { element: (el) => el.setInnerContent(meta.pageTitle) })
    .on('meta[name="description"]', setAttr("content", meta.description))
    .on('link[rel="canonical"]', setAttr("href", pageUrl))
    .on('meta[property="og:title"]', setAttr("content", meta.pageTitle))
    .on('meta[property="og:description"]', setAttr("content", meta.description))
    .on('meta[property="og:url"]', setAttr("content", pageUrl))
    .on('meta[property="og:site_name"]', setAttr("content", "Anıl Kaya"))
    .on('meta[property="og:image"]', setAttr("content", imageUrl))
    .on('meta[name="twitter:title"]', setAttr("content", meta.pageTitle))
    .on('meta[name="twitter:description"]', setAttr("content", meta.description))
    .on('meta[name="twitter:image"]', setAttr("content", imageUrl))
    .on("#courseStructuredData", { element: (el) => el.setInnerContent(structured, { html: true }) })
    .on("#course", { element: (el) => el.setInnerContent(courseFallback(meta), { html: true }) })
    .on("#courseOverview", { element: (el) => el.setInnerContent(courseOverview(meta), { html: true }) })
    .transform(asset);
  const rewritten = new Response(transformed.body, transformed);
  for (const name of ["ETag", "Last-Modified", "Content-Length", "Content-Encoding", "Accept-Ranges"]) {
    rewritten.headers.delete(name);
  }

  if (cacheKey && rewritten.status === 200) {

    const copy = new Response(rewritten.clone().body, rewritten);
    copy.headers.set("Cache-Control", "max-age=" + COURSE_EDGE_TTL_S);
    const put = cache.put(cacheKey, copy).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put); else await put;
  }
  return rewritten;
}

const rtServe = (request, env, url) => serveRt(request, env, url, { json, HttpError, requireSameOrigin, getSession: () => currentFlowsUser(request, env) });

const FLOWLAB_LOG_EVERY_MS = 600000;

function reportFlowlabRead(read) {
  const key = read.op + "/" + read.class;
  const at = Date.now();
  if (at - (state.flowlabLogged.get(key) || 0) < FLOWLAB_LOG_EVERY_MS) return;
  state.flowlabLogged.set(key, at);
  logFailure("warn", "flowlab read failed", { route: "/api/flows/flowlab", code: read.class, op: read.op, status: read.status, bytes: read.bytes, cap: read.cap });
}

const FLOWLAB_BUILDERS = createFlowlab({ isRefusal: (error) => error instanceof VendorRefused, report: reportFlowlabRead });

const UW_MACRO_DEADLINE_MS = 6000;

const macroMode = (env, name) => String((env && env[name]) || "").trim().toLowerCase();

const macroOn = (env, owner) => {
  const mode = macroMode(env, "FLOWS_MACRO");
  return mode === "on" || (mode === "owner" && owner === true);
};

const macroLiveOn = (env, owner) => {
  const mode = macroMode(env, "FLOWS_MACRO_LIVE");
  return mode === "on" || (mode === "owner" && owner === true);
};

const scenesOn = (env, username) => {
  const mode = String((env && env.FLOWS_SCENES) || "").trim().toLowerCase();
  return mode === "on" || (mode === "owner" && rtIsOwner(rtSwitches(env), username));
};

const voldeskOn = (env, username) => {
  const mode = env && typeof env.FLOWS_VOLDESK === "string" ? env.FLOWS_VOLDESK : "";
  return mode === "on" || (mode === "owner" && rtIsOwner(rtSwitches(env), username));
};

async function buildMacroNow(env, vf, { part, pair, symbols }) {
  const call = (pathOf, params) => async () => {
    try {
      return { status: "ok", body: await vf(pathOf(), params, { deadlineMs: UW_MACRO_DEADLINE_MS }) };
    } catch (error) {
      if (error instanceof VendorRefused) throw error;
      const upstream = error && Number.isInteger(error.upstream) ? error.upstream : 0;
      return { status: upstream === 429 ? "limited" : "failed", why: String(upstream || (error && error.code) || "failed") };
    }
  };
  const run = async (jobs, width = 3) => {
    const out = new Array(jobs.length);
    for (let i = 0; i < jobs.length; i += width) {
      const slice = jobs.slice(i, i + width);
      const got = await Promise.all(slice.map((j) => j.run()));
      got.forEach((r, k) => { out[i + k] = r; });
    }
    return out;
  };
  const raws = {};
  if (part === "board") {
    const jobs = [];
    raws.fx = {};
    raws.crypto = {};
    raws.futures = {};
    for (const p of FX_PAIRS) jobs.push({ run: call(() => pathFor("fx-rate", {}), { from: p.slice(0, 3), to: p.slice(3) }), set: (r) => { raws.fx[p] = r; } });
    for (const p of BOARD_CRYPTO) jobs.push({ run: call(() => pathFor("crypto-state", { pair: p }), {}), set: (r) => { raws.crypto[p] = r; } });
    for (const p of BOARD_FUTURES) if (symbols && symbols[p]) jobs.push({ run: call(() => pathFor("futures-stats", { contract: symbols[p] }), {}), set: (r) => { raws.futures[p] = r; } });
    const got = await run(jobs);
    got.forEach((r, i) => jobs[i].set(r));
  } else if (part === "futures") {
    const jobs = [{ run: call(() => pathFor("futures-flow", {}), { limit: 500, include_spreads: "false", products: "ES,NQ,RTY,YM", min_size: 50 }), set: (r) => { raws.flow = r; } }];
    if (symbols && symbols.ES) {
      jobs.push({ run: call(() => pathFor("futures-trades", { contract: symbols.ES }), { limit: 500 }), set: (r) => { raws.trades = r; } });
      jobs.push({ run: call(() => pathFor("futures-candles", { contract: symbols.ES }), { interval: "5m", range: "1d" }), set: (r) => { raws.candles = r; } });
    }
    const got = await run(jobs);
    got.forEach((r, i) => jobs[i].set(r));
  } else if (part === "crypto") {
    const jobs = [
      { run: call(() => pathFor("crypto-ohlc", { pair: "BTC-USD", candle_size: "5m" }), { limit: 288 }), set: (r) => { raws.ohlc = r; } },
      { run: call(() => pathFor("digital-intraday", {}), { symbol: "BTC", market: "USD", interval: "5min" }), set: (r) => { raws.digital = r; } },
      { run: call(() => pathFor("crypto-whales", {}), { limit: 100 }), set: (r) => { raws.whales = r; } },
      { run: call(() => pathFor("crypto-whale-tx", {}), { limit: 100 }), set: (r) => { raws.transfers = r; } },
    ];
    const got = await run(jobs);
    got.forEach((r, i) => jobs[i].set(r));
  } else {
    const [r] = await run([{ run: call(() => pathFor("fx-intraday", {}), { from: pair.slice(0, 3), to: pair.slice(3), interval: "60min" }) }]);
    raws.intraday = r;
  }
  return buildLive(part, raws, { now: Date.now(), symbols, pair, test: vendorRedirected(env) });
}

const ROUTER = createRouter(flowsReadRows({ readServed, readFlowsPayload, readWithOverlay, passthrough, recallLastGood, storeGone,
  absentKey, cardWithEngine, briefWithLive, briefFeedsAhead, nightlyFreshHeaders, splitEngineMark: SPLIT_ENGINE_MARK,
  positioningOpen: (env, session) => positioningMode(env, Boolean(session) && rtIsOwner(rtSwitches(env), session.username)),
  erClosed: (env, session) => !eventRiskOpen(env, rtIsOwner(rtSwitches(env), session.username)),
  pickCards: (env, keys, part) => FLOWS_STORE.pick(env, keys, part), readLiveRows: FLOWS_LIVE.readLiveRows, judgedName }),
flowsHeadlinesRows({ ensureFlowsTables, readDay: viewRow, readName, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username), clockOf: (at) => FLOWS_LIVE.memoizedClock(at) }),
flowsDeskRows({ scRefreshAllowed, vendorGate, serveCachedVendorRead, buildChainPayload, buildStrategyContext, buildStrategyExpiry, quoteResponse }),
flowsBarsRows({ vendorGate, serveCachedVendorRead, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username), readClock: sessionClock, ttlFor: copyTtl, failTtlFor: failTtl, now: chainReadMs, flights: state.barsFlights }),
flowsFlowlabRows({ vendorGate, serveCachedVendorRead, readServed, passthrough, builders: FLOWLAB_BUILDERS, now: chainReadMs, flights: state.flowlabFlights,
  isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsAiRows({ askSpend, summaryResponse, readFlowsSummary, neuronProvenance, ensureFlowsTables, dossierResponse, askQuestion, askAnswer, askSteps,
  readFlowsPayload, briefWithLive, askFloodPeriodS: ASK_FLOOD_PERIOD_S, aiCap: FLOWS_READING.aiCapOf,
  neuronLive: (env, session) => readNowBody(env, { label: modelName, owner: rtIsOwner(rtSwitches(env), session && session.username) }) }),
flowsMarketReadRows({ ensureFlowsTables, modelName, marketMode, marketBody, readMarketRow }),
flowsIngestRows({ store: FLOWS_STORE, ensureFlowsTables, storeGone, passthrough, sealsLeft: (env) => MEMBER_STORE.sealsLeft(env, memberSecrets(env)) }),
flowsReadyRows({ store: FLOWS_STORE, ensureFlowsTables, readClock: FLOWS_LIVE.readClock, railReadiness,
  isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsPositioningRows({ readServed, passthrough, storeGone, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsEventRiskRows({ readFlowsPayload, recallLastGood, passthrough, storeGone, vendorGate, serveCachedVendorRead, quotePath: (ticker) => pathFor("stock-quote", { ticker }),
  isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsDispatchRows({ ensureFlowsTables, check: FLOWS_LIVE.checkDispatchCredential, record: FLOWS_LIVE.recordDispatchWhy,
  isOwner: (env, username) => rtIsOwner(rtSwitches(env), username),
  claim: (at) => {
    if (at - state.dispatchCheckAt < 60000) return false;
    state.dispatchCheckAt = at;
    return true;
  } }),
flowsPipelineRows({ store: FLOWS_STORE, ensureFlowsTables, readClock: FLOWS_LIVE.readClock,
  isOwner: (env, username) => rtIsOwner(rtSwitches(env), username),
  vendorCalls: (env) => (meterOn(env) ? summarizeCalls(state.vendorMeter.snapshot()) : null) }),
flowsOpsRows({ ensureFlowsTables, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username), meter: () => state.keyCounter }),
flowsOracleRows({ store: FLOWS_STORE, ensureFlowsTables, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username), nightlyFreshHeaders, recallLastGood }),
flowsVoldeskRows({ store: FLOWS_STORE, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username), passthrough, recallLastGood, storeGone }),
flowsLedgerRows({ store: FLOWS_STORE, ensureFlowsTables, readLiveRows: FLOWS_LIVE.readLiveRows, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsWorkRows({ views: (env, codes, o) => workViews(env, codes, { ledgerReader, ...o }), store: FLOWS_STORE, askNames, macroOn, readAsked: askRead, askLayout, floodPeriodS: ASK_FLOOD_PERIOD_S, openWords, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsRotationRows({ store: FLOWS_STORE, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsFieldRows({ store: FLOWS_STORE, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsClosesRows({ store: FLOWS_STORE }),
flowsAheadRows({ store: FLOWS_STORE }),
flowsPayoffsRows({ store: FLOWS_STORE }),
flowsSkyRows({ store: FLOWS_STORE, readLiveRows: FLOWS_LIVE.readLiveRows }),
flowsFallRows({ ensureFlowsTables, readRepeat: readFallRepeat, readDays: readFallDays, readDay: async (env, d) => withOutcomes(env, await readFallDayDoc(env, d)), readRecord: readFallRecord, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsPushRows({ isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsMeRows({ store: MEMBER_STORE, flowsStore: FLOWS_STORE, readLiveRows: FLOWS_LIVE.readLiveRows, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsBookRows({ gate: memberGate((env, username) => rtIsOwner(rtSwitches(env), username)), vault: BOOK_VAULT, store: MEMBER_STORE, flowsStore: FLOWS_STORE }),
flowsAskRows({ gate: memberGate((env, username) => rtIsOwner(rtSwitches(env), username)), book: ASK_BOOK, store: MEMBER_STORE, flowsStore: FLOWS_STORE, pushReady: (env, username) => pushReady(env, username, rtIsOwner(rtSwitches(env), username)) }),
flowsMacroRows({ readServed, passthrough, macroOn, macroLiveOn, serveCachedVendorRead, vendorGate, buildNow: buildMacroNow, nightlyFreshHeaders, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username) }),
flowsIdentityRows({ readFlowsPayload, storeGone }),
flowsOddsRows({ readWithFirst: (env, key, family) => FLOWS_STORE.readWithFirst(env, key, family), storeGone }),
flowsFilmRows(),
flowsPageRows({ currentFlowsUser, readFlowsSummary: readHomeSummary, isOwner: (env, username) => rtIsOwner(rtSwitches(env), username), macroOn, macroLiveOn,
  scenesOn, voldeskOn }),
flowsRtRows({ serveRt: rtServe }));

const flowsNotFound = (env) => new Response(dressed(notFoundPage(), env, false), { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });

async function route(request, env, url, ctx) {
  const path = url.pathname;
  const origin = url.origin;

  const routed = await ROUTER.handle({ request, env, url, ctx }, { flows: currentFlowsUser });
  if (routed !== null) return routed;

  if (path === "/auth/google") {
    requireMethod(request, ["GET"]);
    requireGoogleConfig(env);
    const state = crypto.randomUUID();
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: origin + "/auth/callback",
      response_type: "code",
      scope: "openid email profile",
      state,
      access_type: "online",
      prompt: "select_account",
    });
    return redirect("https://accounts.google.com/o/oauth2/v2/auth?" + params, 302, [
      cookie("oauth_state", state, { maxAge: 600 }),
    ]);
  }

  if (path === "/auth/callback") {
    requireMethod(request, ["GET"]);
    try {
      requireGoogleConfig(env);
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const saved = getCookie(request, "oauth_state");
      if (!code || !state || !saved || state !== saved) throw new Error("invalid OAuth state");

      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: origin + "/auth/callback",
          grant_type: "authorization_code",
        }),
      });
      if (!tokenResponse.ok) throw new Error("OAuth token exchange failed");
      const token = await tokenResponse.json();
      if (!token.access_token) throw new Error("OAuth access token missing");

      const userResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: "Bearer " + token.access_token },
      });
      if (!userResponse.ok) throw new Error("Google user lookup failed");
      const info = await userResponse.json();
      if (!info.sub) throw new Error("Google user id missing");

      const user = { sub: "g_" + info.sub, email: info.email || "", name: info.name || info.email || "Learner" };
      await recordSignIn(env.DB, user, Date.now());

      const session = await signSession(
        { sub: user.sub, email: user.email, name: user.name, aud: LEARN_AUDIENCE,
          exp: Date.now() + LAB_SESSION_MS },
        env.SESSION_SECRET
      );
      return redirect(origin + "/lab/?auth=ok", 302, [
        cookie("session", session, { maxAge: LAB_SESSION_MS / 1000 }),
        cookie("oauth_state", "", { maxAge: 0 }),
      ]);
    } catch (error) {
      logFailure("error", "oauth callback failed", {}, error);
      return redirect(origin + "/lab/?auth=error", 302, [cookie("oauth_state", "", { maxAge: 0 })]);
    }
  }

  if (path === "/auth/logout") {
    requireMethod(request, ["POST"]);
    requireSessionSecret(env);
    requireSameOrigin(request);
    const user = await currentUser(request, env);

    if (user) requireMutationOwner(request, user.id);
    return json({ ok: true }, 200, {
      "Set-Cookie": cookie("session", "", { maxAge: 0 }),
    });
  }

  if (path.startsWith("/auth/")) {
    throw new HttpError(404, "not_found", "Auth route not found");
  }

  if (path === "/api/me") {
    requireMethod(request, ["GET"]);
    requireSessionSecret(env);
    return json({ user: await currentUser(request, env) });
  }

  if (path === "/api/markets") {
    requireMethod(request, ["GET", "HEAD"]);

    return new Response(await loadMarketSnapshot(env, ctx), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
  }

  if (path === "/api/v2/bootstrap") {
    requireMethod(request, ["GET"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) return json({ user: null });
    requireReadOwnerIfPresent(request, user.id);
    const snapshot = await loadAcademyBootstrapSnapshot(env, user);
    return json(snapshot, 200, generationHeaders(snapshot.generation));
  }

  if (path === "/api/v2/progress") {
    requireMethod(request, ["PUT"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");
    requireSameOrigin(request);
    requireMutationOwner(request, user.id);
    await requireLabWrite(env, user);
    const generation = await mutationGeneration(request, env, user.id);
    const body = await readJSON(request);
    const key = `${body.courseId}:${body.stageId}`;
    const stage = typeof body.courseId === "string" && typeof body.stageId === "string" ? STAGE_KEY_BY_COURSE[key] : null;
    if (!stage || stage.courseId !== body.courseId || body.complete !== true) throw new HttpError(400, "invalid_progress", "Course and stable stage id must be valid");
    const now = Date.now();
    const results = await academyBatch(env, user.id, () => [
      env.DB.prepare(
        "INSERT INTO progress_v3 (user_id, course_id, stage_id, completed_at, source) " +
        "SELECT ?, ?, ?, ?, 'web' WHERE EXISTS (SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?) " +
        "ON CONFLICT(user_id, course_id, stage_id) DO UPDATE SET completed_at=MIN(progress_v3.completed_at, excluded.completed_at) RETURNING stage_id"
      ).bind(user.id, body.courseId, body.stageId, now, user.id, generation),
      env.DB.prepare(
        "INSERT INTO progress (user_id, model_id, done_json, updated_at) " +
        "SELECT ?, ?, json(?), ? WHERE EXISTS (SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?) " +
        "ON CONFLICT(user_id, model_id) DO UPDATE SET done_json=(SELECT json_group_array(value) FROM (" +
          "SELECT DISTINCT CAST(value AS INTEGER) AS value FROM (" +
            "SELECT value, type FROM json_each(CASE WHEN json_valid(progress.done_json) THEN progress.done_json ELSE '[]' END) " +
            "UNION ALL SELECT value, type FROM json_each(excluded.done_json)" +
          ") WHERE type='integer' AND value>=0 AND value<? ORDER BY value" +
        ")), updated_at=MAX(COALESCE(progress.updated_at,0), excluded.updated_at) RETURNING done_json"
      ).bind(user.id, body.courseId, JSON.stringify([stage.index]), now, user.id, generation, COURSE_STAGE_POINTS[body.courseId].length),
      env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id=?").bind(user.id),
      env.DB.prepare("SELECT course_id, stage_id FROM progress_v3 WHERE user_id=? AND course_id=? ORDER BY completed_at, stage_id").bind(user.id, body.courseId),
    ]);

    const currentGeneration = normalizeGeneration(results[3].results[0]?.generation);
    if (currentGeneration !== generation || !results[1].results[0] || !results[2].results[0]) throwResetRequired(currentGeneration);
    return json({ ok: true, courseId: body.courseId, done: stableProgressFromRows(results[4].results)[body.courseId]?.done || [], generation }, 200, generationHeaders(generation));
  }

  if (path === "/api/v2/attempt") {
    requireMethod(request, ["PUT"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");
    requireSameOrigin(request);
    requireMutationOwner(request, user.id);
    await requireLabWrite(env, user);
    const generation = await mutationGeneration(request, env, user.id);
    const body = await readJSON(request);
    const day = normalizeActivityDay(body.day);
    const itemId = canonicalSkillItem(body.itemId);
    if (typeof body.skillId !== "string" || !Object.hasOwn(SKILL_BY_ID, body.skillId) || typeof body.itemId !== "string" || !validSkillItem(body.skillId, itemId) || typeof body.attemptId !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(body.attemptId) || typeof body.correct !== "boolean" || typeof body.hinted !== "boolean" || !day) {
      throw new HttpError(400, "invalid_skill_attempt", "Skill, item, and attempt data must be valid");
    }
    const correct = body.correct ? 1 : 0, hinted = body.hinted ? 1 : 0, now = Date.now();
    const results = await academyBatch(env, user.id, () => [
      env.DB.prepare(
        "INSERT INTO skill_attempts (user_id, attempt_id, skill_id, item_id, correct, hinted, attempt_day, applied, received_at) " +
        "SELECT ?, ?, ?, ?, ?, ?, ?, 0, ? WHERE EXISTS (SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?) " +
        "ON CONFLICT(user_id, attempt_id) DO NOTHING RETURNING attempt_id"
      ).bind(user.id, body.attemptId, body.skillId, itemId, correct, hinted, day, now, user.id, generation),
      env.DB.prepare(
        "INSERT INTO skill_mastery (user_id, skill_id, level, due_day, last_day, attempts, correct, last_result, last_attempt_id, updated_at) " +
        "SELECT ?, ?, CASE WHEN ?=1 AND ?=0 THEN 1 ELSE 0 END, date(?, '+1 day'), ?, 1, ?, ?, ?, ? " +
        "WHERE EXISTS (SELECT 1 FROM skill_attempts WHERE user_id=? AND attempt_id=? AND skill_id=? AND applied=0) " +
        "ON CONFLICT(user_id, skill_id) DO UPDATE SET " +

          "level=CASE WHEN excluded.last_day >= COALESCE(skill_mastery.last_day, '') THEN " +
            "(CASE WHEN ?=1 AND ?=0 THEN MIN(5,skill_mastery.level+1) WHEN ?=1 THEN skill_mastery.level ELSE MAX(0,skill_mastery.level-1) END) " +
            "ELSE skill_mastery.level END, " +
          "due_day=CASE WHEN excluded.last_day >= COALESCE(skill_mastery.last_day, '') THEN " +
            "date(?, '+' || CASE WHEN ?=1 AND ?=0 THEN CASE WHEN skill_mastery.level<=0 THEN 1 WHEN skill_mastery.level=1 THEN 3 WHEN skill_mastery.level=2 THEN 7 WHEN skill_mastery.level=3 THEN 21 ELSE 60 END ELSE 1 END || ' days') " +
            "ELSE skill_mastery.due_day END, " +
          "last_day=CASE WHEN excluded.last_day >= COALESCE(skill_mastery.last_day, '') THEN excluded.last_day ELSE skill_mastery.last_day END, " +
          "attempts=MIN(1000000,skill_mastery.attempts+1), correct=MIN(1000000,skill_mastery.correct+?), last_result=?, last_attempt_id=?, updated_at=MAX(skill_mastery.updated_at,excluded.updated_at) " +
        "RETURNING skill_id, level, due_day, attempts, correct, last_result, last_attempt_id, updated_at"
      ).bind(
        user.id, body.skillId, correct, hinted, day, day, correct, correct, body.attemptId, now,
        user.id, body.attemptId, body.skillId,
        correct, hinted, correct, day, correct, hinted, correct, correct, body.attemptId,
      ),
      env.DB.prepare("UPDATE skill_attempts SET applied=1 WHERE user_id=? AND attempt_id=? AND skill_id=? AND applied=0 RETURNING attempt_id").bind(user.id, body.attemptId, body.skillId),
      env.DB.prepare("SELECT skill_id, level, due_day, attempts, correct, last_result, last_attempt_id, updated_at FROM skill_mastery WHERE user_id=? AND skill_id=?").bind(user.id, body.skillId),
      env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id=?").bind(user.id),
      env.DB.prepare("SELECT skill_id, item_id, correct, hinted, attempt_day FROM skill_attempts WHERE user_id=? AND attempt_id=?").bind(user.id, body.attemptId),
    ]);
    const currentGeneration = normalizeGeneration(results[5].results[0]?.generation);
    if (currentGeneration !== generation) throwResetRequired(currentGeneration);
    const attempt = results[6].results[0];
    if (!attempt) throw new Error("Skill attempt was not recorded");
    if (attempt.skill_id !== body.skillId || attempt.item_id !== itemId || Number(attempt.correct) !== correct || Number(attempt.hinted) !== hinted || attempt.attempt_day !== day) throw new HttpError(409, "attempt_conflict", "Attempt id was already used for different data");
    const record = skillMasteryRecord(results[4].results[0]);
    if (!record) throw new Error("Stored skill mastery is invalid");
    return json({ ok: true, record, duplicate: !results[1].results[0], generation }, 200, generationHeaders(generation));
  }

  if (path === "/api/v2/preferences") {
    requireMethod(request, ["PUT"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");
    requireSameOrigin(request);
    requireMutationOwner(request, user.id);
    await requireLabWrite(env, user);
    const generation = await mutationGeneration(request, env, user.id);
    const body = await readJSON(request);
    if (!PATH_IDS.has(body.activePathId) || !SESSION_MINUTES.has(body.sessionMinutes) || !Number.isSafeInteger(body.weeklyGoalMinutes) || body.weeklyGoalMinutes < 30 || body.weeklyGoalMinutes > 1200) throw new HttpError(400, "invalid_preferences", "Learning preferences must be valid");
    const results = await academyBatch(env, user.id, () => [
      env.DB.prepare(
        "INSERT INTO learning_preferences (user_id, active_path_id, session_minutes, weekly_goal_minutes, updated_at) " +
        "SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?) " +
        "ON CONFLICT(user_id) DO UPDATE SET active_path_id=excluded.active_path_id, session_minutes=excluded.session_minutes, weekly_goal_minutes=excluded.weekly_goal_minutes, updated_at=MAX(learning_preferences.updated_at,excluded.updated_at) " +
        "RETURNING active_path_id, session_minutes, weekly_goal_minutes"
      ).bind(user.id, body.activePathId, body.sessionMinutes, body.weeklyGoalMinutes, Date.now(), user.id, generation),
      env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id=?").bind(user.id),
    ]);
    const currentGeneration = normalizeGeneration(results[2].results[0]?.generation);
    if (currentGeneration !== generation || !results[1].results[0]) throwResetRequired(currentGeneration);
    return json({ ok: true, preferences: preferencesRecord(results[1].results[0]), generation }, 200, generationHeaders(generation));
  }

  if (path === "/api/v2/project") {
    requireMethod(request, ["PUT"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");
    requireSameOrigin(request);
    requireMutationOwner(request, user.id);
    await requireLabWrite(env, user);
    const generation = await mutationGeneration(request, env, user.id);
    const body = await readJSON(request);
    const project = typeof body.projectId === "string" ? PROJECT_BY_ID[body.projectId] : null;
    const done = Array.isArray(body.completedTaskIds) ? [...new Set(body.completedTaskIds)] : null;
    if (!project || !["guided", "unguided"].includes(body.mode) || !done || done.some((taskId) => typeof taskId !== "string" || !project.taskIds.includes(taskId))) throw new HttpError(400, "invalid_project", "Project mode and task completion must be valid");
    const results = await academyBatch(env, user.id, () => [
      env.DB.prepare(
        "INSERT INTO project_progress (user_id, project_id, mode, done_json, updated_at) " +
        "SELECT ?, ?, ?, json(?), ? WHERE EXISTS (SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?) " +
        "ON CONFLICT(user_id, project_id) DO UPDATE SET mode=excluded.mode, done_json=(SELECT json_group_array(value) FROM (" +
          "SELECT DISTINCT value FROM (SELECT value FROM json_each(CASE WHEN json_valid(project_progress.done_json) THEN project_progress.done_json ELSE '[]' END) UNION ALL SELECT value FROM json_each(excluded.done_json)) ORDER BY value" +
        ")), updated_at=MAX(project_progress.updated_at,excluded.updated_at) RETURNING project_id, mode, done_json"
      ).bind(user.id, body.projectId, body.mode, JSON.stringify(done), Date.now(), user.id, generation),
      env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id=?").bind(user.id),
    ]);
    const currentGeneration = normalizeGeneration(results[2].results[0]?.generation);
    if (currentGeneration !== generation || !results[1].results[0]) throwResetRequired(currentGeneration);
    const saved = projectsFromRows(results[1].results);
    return json({ ok: true, project: saved[body.projectId], generation }, 200, generationHeaders(generation));
  }

  if (path === "/api/bootstrap") {
    requireMethod(request, ["GET"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) return json({ user: null });
    requireReadOwnerIfPresent(request, user.id);
    const snapshot = await loadBootstrapSnapshot(env, user);
    return json(snapshot, 200, generationHeaders(snapshot.generation));
  }

  if (path === "/api/progress") {
    requireMethod(request, ["GET", "PUT", "DELETE"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");

    if (request.method === "GET") {
      requireReadOwnerIfPresent(request, user.id);
      const snapshot = await loadProgressSnapshot(env, user.id);
      return json(snapshot, 200, generationHeaders(snapshot.generation));
    }

    requireSameOrigin(request);
    requireMutationOwner(request, user.id);
    await requireLabWrite(env, user);

    if (request.method === "DELETE") {
      const now = Date.now();
      const results = await academyBatch(env, user.id, () => [
        env.DB.prepare(
          "INSERT INTO learning_sync (user_id, generation) VALUES (?, 1) " +
          "ON CONFLICT(user_id) DO UPDATE SET generation=" +
            "CASE WHEN learning_sync.generation < ? THEN learning_sync.generation+1 ELSE NULL END " +
          "RETURNING generation"
        ).bind(user.id, MAX_SYNC_GENERATION),
        env.DB.prepare("DELETE FROM progress WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM mastery WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM mastery_attempts WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM placement WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM progress_v3 WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM skill_mastery WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM skill_attempts WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM project_progress WHERE user_id = ?").bind(user.id),
        env.DB.prepare(
          "INSERT INTO stats (user_id, points, streak, last, updated_at) VALUES (?, 0, 0, NULL, ?) " +
          "ON CONFLICT(user_id) DO UPDATE SET points=0, streak=0, last=NULL, updated_at=excluded.updated_at"
        ).bind(user.id, now),
      ]);
      const generation = normalizeGeneration(results[1].results[0]?.generation);
      return json({
        ok: true,
        progress: {},
        stats: { points: 0, streak: 0, last: null },
        mastery: {},
        stableProgress: {},
        skillMastery: {},
        projects: {},
        placement: null,
        generation,
      }, 200, generationHeaders(generation));
    }

    const generation = await mutationGeneration(request, env, user.id);
    const body = await readJSON(request);
    const done = normalizeDone(body.model, body.done);
    if (!done) throw new HttpError(400, "invalid_progress", "Model and completed stages must be valid");
    const now = Date.now();
    const results = await learningBatch(env, user.id, () => [
      env.DB.prepare(
        "INSERT INTO progress (user_id, model_id, done_json, updated_at) " +
        "SELECT ?, ?, json(?), ? WHERE EXISTS (" +
          "SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?" +
        ") " +
        "ON CONFLICT(user_id, model_id) DO UPDATE SET done_json=(" +
          "SELECT json_group_array(value) FROM (" +
            "SELECT DISTINCT CAST(value AS INTEGER) AS value FROM (" +
              "SELECT value, type FROM json_each(CASE WHEN json_valid(progress.done_json) THEN progress.done_json ELSE '[]' END) " +
              "UNION ALL SELECT value, type FROM json_each(excluded.done_json)" +
            ") WHERE type='integer' AND value>=0 AND value<? ORDER BY value" +
          ")" +
        "), updated_at=MAX(COALESCE(progress.updated_at, 0), excluded.updated_at) " +
        "RETURNING done_json"
      ).bind(
        user.id, body.model, JSON.stringify(done), now,
        user.id, generation, COURSE_STAGE_POINTS[body.model].length,
      ),
      env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id=?").bind(user.id),
    ]);

    const written = results[1].results[0];
    const currentGeneration = normalizeGeneration(results[2].results[0]?.generation);
    if (!written || currentGeneration !== generation) throwResetRequired(currentGeneration);
    const mergedDone = normalizeDone(body.model, JSON.parse(written.done_json || "[]"));
    if (!mergedDone) throw new Error("Stored progress is invalid");
    return json({ ok: true, done: mergedDone, generation }, 200, generationHeaders(generation));
  }

  if (path === "/api/stats") {
    requireMethod(request, ["GET", "PUT"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");

    if (request.method === "PUT") {
      requireSameOrigin(request);
      requireMutationOwner(request, user.id);
      await requireLabWrite(env, user);
      const generation = await mutationGeneration(request, env, user.id);
      const body = await readJSON(request);
      const streak = body.streak;
      const last = normalizeActivityDay(body.last);
      if (!Number.isSafeInteger(streak) || streak < 0 || streak > 100000 || last === undefined) {
        throw new HttpError(400, "invalid_stats", "Streak and activity date must be valid");
      }
      const now = Date.now();
      const latestDay = new Date(now + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const results = await learningBatch(env, user.id, () => [
        env.DB.prepare(
          "INSERT INTO stats (user_id, points, streak, last, updated_at) " +
          "SELECT ?, 0, ?, ?, ? WHERE EXISTS (" +
            "SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?" +
          ") " +
          "ON CONFLICT(user_id) DO UPDATE SET " +
            "streak=CASE " +
              "WHEN stats.last IS NOT NULL AND stats.last > ? AND excluded.last IS NULL THEN 0 " +
              "WHEN excluded.last IS NULL THEN stats.streak " +
              "WHEN stats.last IS NULL OR stats.last > ? THEN excluded.streak " +
              "WHEN excluded.last > stats.last AND julianday(excluded.last)=julianday(stats.last)+1 " +
                "THEN MIN(100000, MAX(excluded.streak, stats.streak+1)) " +
              "WHEN excluded.last > stats.last THEN excluded.streak " +
              "WHEN excluded.last = stats.last THEN MIN(100000, MAX(stats.streak, excluded.streak)) " +
              "ELSE stats.streak END, " +
            "last=CASE " +
              "WHEN excluded.last IS NULL THEN CASE WHEN stats.last IS NOT NULL AND stats.last > ? THEN NULL ELSE stats.last END " +
              "WHEN stats.last IS NULL OR stats.last > ? OR excluded.last > stats.last THEN excluded.last " +
              "ELSE stats.last END, " +
            "updated_at=MAX(COALESCE(stats.updated_at, 0), excluded.updated_at) " +
          "RETURNING user_id"
        ).bind(
          user.id, streak, last, now, user.id, generation,
          latestDay, latestDay, latestDay, latestDay,
        ),
      ]);
      if (!results[1].results[0]) throwResetRequired(await loadGeneration(env, user.id));

      const snapshot = await loadStatsSnapshot(env, user.id);
      if (snapshot.generation !== generation) throwResetRequired(snapshot.generation);
      return json(
        { ok: true, stats: snapshot.stats, generation },
        200,
        generationHeaders(generation),
      );
    } else {
      requireReadOwnerIfPresent(request, user.id);
    }

    const snapshot = await loadStatsSnapshot(env, user.id);
    return json(snapshot, 200, generationHeaders(snapshot.generation));
  }

  if (path === "/api/placement") {
    requireMethod(request, ["GET", "PUT", "DELETE"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");

    if (request.method === "GET") {
      requireReadOwnerIfPresent(request, user.id);
      const snapshot = await loadPlacementSnapshot(env, user.id);
      return json(snapshot, 200, generationHeaders(snapshot.generation));
    }

    requireSameOrigin(request);
    requireMutationOwner(request, user.id);
    await requireLabWrite(env, user);
    const generation = await mutationGeneration(request, env, user.id);

    if (request.method === "DELETE") {
      const results = await placementBatch(env, user.id, () => [
        env.DB.prepare(
          "DELETE FROM placement WHERE user_id=? AND EXISTS (" +
            "SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?" +
          ") RETURNING user_id"
        ).bind(user.id, user.id, generation),
        env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id=?").bind(user.id),
      ]);
      const currentGeneration = normalizeGeneration(results[2].results[0]?.generation);
      if (currentGeneration !== generation) throwResetRequired(currentGeneration);
      return json({ ok: true, placement: null, generation }, 200, generationHeaders(generation));
    }

    const placement = normalizePlacement(await readJSON(request));
    if (!placement) {
      throw new HttpError(400, "invalid_placement", "Placement result must be valid");
    }
    const now = Date.now();
    const results = await placementBatch(env, user.id, () => [
      env.DB.prepare(
        "INSERT INTO placement (user_id, band, score, total, completed_day, recommended_topic, updated_at) " +
        "SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (" +
          "SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?" +
        ") ON CONFLICT(user_id) DO UPDATE SET " +
          "band=CASE WHEN excluded.completed_day>=placement.completed_day THEN excluded.band ELSE placement.band END, " +
          "score=CASE WHEN excluded.completed_day>=placement.completed_day THEN excluded.score ELSE placement.score END, " +
          "total=CASE WHEN excluded.completed_day>=placement.completed_day THEN excluded.total ELSE placement.total END, " +
          "completed_day=MAX(placement.completed_day, excluded.completed_day), " +
          "recommended_topic=CASE WHEN excluded.completed_day>=placement.completed_day THEN excluded.recommended_topic ELSE placement.recommended_topic END, " +
          "updated_at=MAX(placement.updated_at, excluded.updated_at) " +
        "RETURNING user_id"
      ).bind(
        user.id, placement.band, placement.score, placement.total, placement.completedDay,
        placement.recommendedTopic, now, user.id, generation,
      ),
    ]);
    if (!results[1].results[0]) throwResetRequired(await loadGeneration(env, user.id));
    const snapshot = await loadPlacementSnapshot(env, user.id);
    if (snapshot.generation !== generation) throwResetRequired(snapshot.generation);
    return json(
      { ok: true, placement: snapshot.placement, generation },
      200,
      generationHeaders(generation),
    );
  }

  if (path === "/api/mastery") {
    requireMethod(request, ["GET", "PUT"]);
    requireSessionSecret(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "unauthorized", "Authentication required");

    if (request.method === "GET") {
      requireReadOwnerIfPresent(request, user.id);
      const snapshot = await loadMasterySnapshot(env, user.id);
      return json(snapshot, 200, generationHeaders(snapshot.generation));
    }

    requireSameOrigin(request);
    requireMutationOwner(request, user.id);
    await requireLabWrite(env, user);
    const generation = await mutationGeneration(request, env, user.id);
    const body = await readJSON(request);
    const itemId = body.itemId;
    const attemptId = body.attemptId;
    const day = normalizeActivityDay(body.day);
    if (typeof itemId !== "string" || !Object.hasOwn(REVIEW_ITEM_BY_ID, itemId) ||
        typeof attemptId !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(attemptId) ||
        typeof body.correct !== "boolean" || typeof body.hinted !== "boolean" || !day) {
      throw new HttpError(400, "invalid_mastery_attempt", "Review item and attempt data must be valid");
    }

    const correct = body.correct ? 1 : 0;
    const hinted = body.hinted ? 1 : 0;
    const now = Date.now();
    const results = await masteryBatch(env, user.id, () => [
      env.DB.prepare(
        "INSERT INTO mastery_attempts " +
          "(user_id, attempt_id, item_id, correct, hinted, attempt_day, applied, received_at) " +
        "SELECT ?, ?, ?, ?, ?, ?, 0, ? WHERE EXISTS (" +
          "SELECT 1 FROM learning_sync WHERE user_id=? AND generation=?" +
        ") ON CONFLICT(user_id, attempt_id) DO NOTHING RETURNING attempt_id"
      ).bind(user.id, attemptId, itemId, correct, hinted, day, now, user.id, generation),
      env.DB.prepare(
        "INSERT INTO mastery " +
          "(user_id, item_id, level, due_day, last_day, attempts, correct, last_result, last_attempt_id, updated_at) " +
        "SELECT ?, ?, CASE WHEN ?=1 AND ?=0 THEN 1 ELSE 0 END, date(?, '+1 day'), ?, 1, ?, ?, ?, ? " +
        "WHERE EXISTS (" +
          "SELECT 1 FROM mastery_attempts WHERE user_id=? AND attempt_id=? AND item_id=? AND applied=0" +
        ") ON CONFLICT(user_id, item_id) DO UPDATE SET " +

          "level=CASE WHEN excluded.last_day >= COALESCE(mastery.last_day, '') THEN " +
            "(CASE WHEN ?=0 THEN 0 WHEN ?=1 THEN MIN(mastery.level, 1) ELSE MIN(5, mastery.level+1) END) " +
            "ELSE mastery.level END, " +
          "due_day=CASE WHEN excluded.last_day >= COALESCE(mastery.last_day, '') THEN " +
            "date(?, '+' || CASE " +
              "WHEN ?=0 OR ?=1 THEN 1 WHEN mastery.level<=0 THEN 1 WHEN mastery.level=1 THEN 3 " +
              "WHEN mastery.level=2 THEN 7 WHEN mastery.level=3 THEN 21 ELSE 60 END || ' days') " +
            "ELSE mastery.due_day END, " +
          "last_day=CASE WHEN excluded.last_day >= COALESCE(mastery.last_day, '') THEN excluded.last_day ELSE mastery.last_day END, " +
          "attempts=MIN(1000000, mastery.attempts+1), " +
          "correct=MIN(1000000, mastery.correct+?), last_result=?, last_attempt_id=?, " +
          "updated_at=MAX(mastery.updated_at, excluded.updated_at) " +
        "RETURNING item_id, level, due_day, attempts, correct, last_result, last_attempt_id, updated_at"
      ).bind(
        user.id, itemId, correct, hinted, day, day, correct, correct, attemptId, now,
        user.id, attemptId, itemId,
        correct, hinted, day, correct, hinted, correct, correct, attemptId,
      ),
      env.DB.prepare(
        "UPDATE mastery_attempts SET applied=1 WHERE user_id=? AND attempt_id=? AND item_id=? AND applied=0 RETURNING attempt_id"
      ).bind(user.id, attemptId, itemId),
      env.DB.prepare(
        "SELECT item_id, level, due_day, attempts, correct, last_result, last_attempt_id, updated_at " +
        "FROM mastery WHERE user_id=? AND item_id=?"
      ).bind(user.id, itemId),
      env.DB.prepare("SELECT generation FROM learning_sync WHERE user_id=?").bind(user.id),
      env.DB.prepare(
        "SELECT item_id, correct, hinted, attempt_day FROM mastery_attempts WHERE user_id=? AND attempt_id=?"
      ).bind(user.id, attemptId),
    ]);

    const currentGeneration = normalizeGeneration(results[5].results[0]?.generation);
    if (currentGeneration !== generation) throwResetRequired(currentGeneration);
    const attempt = results[6].results[0];
    if (!attempt) throw new Error("Mastery attempt was not recorded");
    if (attempt.item_id !== itemId || Number(attempt.correct) !== correct || Number(attempt.hinted) !== hinted || attempt.attempt_day !== day) {
      throw new HttpError(409, "attempt_conflict", "Review attempt id was already used for different data");
    }
    const record = masteryRecord(results[4].results[0]);
    if (!record) throw new Error("Stored mastery state is invalid");
    const duplicate = !results[1].results[0];
    return json({ ok: true, record, duplicate, generation }, 200, generationHeaders(generation));
  }

  if (path === "/flows/login") {
    requireMethod(request, ["POST"]);
    requireSameOrigin(request);
    const clientIp = request.headers.get("CF-Connecting-IP");
    if (!(await memberAllowed(env.LOGIN_IP, { username: throttleAddress(clientIp) }))) return flowsLoginLimited(env);
    if (!env.SESSION_SECRET) throw new HttpError(503, "unavailable", "Sign-in is not configured");

    const credentials = parseCredentials(env.FLOWS_CREDENTIALS);

    if (!credentials || !env.FLOWS_PEPPER) {
      throw new HttpError(503, "unavailable", "Sign-in is not configured");
    }
    const form = await readFlowsForm(request);
    const typed = String(form.get("username") || "");
    const username = typed.trim().toLowerCase();
    const password = String(form.get("password") || "");

    if (!(await memberAllowed(env.LOGIN_NAME, { username: loginNameKey(username, clientIp) }))) return flowsLoginLimited(env);

    const throttleKey = flowsThrottleKey(request, username, credentials);
    const locked = await flowsLockRecord(env, throttleKey);
    if (isLocked(locked)) {
      return flowsLoginResponse(env, FLOWS_LOGIN_LIMITED);
    }

    const verified = await verifyCredential(username, password, credentials, env.FLOWS_PEPPER);
    if (!verified) {

      await recordFlowsFailure(env, throttleKey, locked);
      return flowsLoginResponse(env, "Those credentials were not recognised.", 401, undefined, typed);
    }

    if (!throttleKey.startsWith(THROTTLE_SHARED_BUCKET + "|")) await clearFlowsFailures(env, throttleKey);
    const session = await signFlowsSession(
      verified, env.SESSION_SECRET, FLOWS_SESSION_TTL_SECONDS, sessionEpoch(env),
      memberOf(credentials, verified).epoch,
    );
    return redirect(origin + "/flows/", 303, [
      cookie(FLOWS_COOKIE, session, { maxAge: FLOWS_SESSION_TTL_SECONDS }),
    ]);
  }

  if (path === "/flows/logout") {
    requireMethod(request, ["POST"]);
    requireSameOrigin(request);
    return redirect(origin + "/flows/", 303, [cookie(FLOWS_COOKIE, "", { maxAge: 0 })]);
  }

  if (path.startsWith("/api/flows/")) {

    requireMethod(request, ["GET"]);
    const session = await currentFlowsUser(request, env);
    if (!session) throw new HttpError(401, "unauthorized", "Authentication required");

    if (path === "/api/flows/lk") {
      await ensureFlowsTables(env);
      return FLOWS_LIVE.serveLiveKey(env, url, Date.now(), { json, HttpError, fill: fundsFiller(env, ctx, session) });
    }

    if (path === "/api/flows/now") {
      await ensureFlowsTables(env);
      return FLOWS_LIVE.serveNow(env, url, Date.now(), { json, HttpError,
        quote: async (t) => (await quoteResponse(env, ctx, t, vendorGate(env, session))).json() });
    }

    if (path === "/api/flows/tape") {
      const ticker = requireTicker(url);
      await ensureFlowsTables(env);
      const gate = vendorGate(env, session);
      return FLOWS_LIVE.serveTape(env, ctx, ticker, Date.now(), {
        json, allowed: gate, member: gate.member, fetchVendor: (p, params) => uwFetch(env, p, params, { deadlineMs: LIVE_BUDGET.tier1TimeoutMs }),
        admit: await tapeAdmission(env, ctx, ticker, gate) });
    }

    throw new HttpError(404, "not_found", "API route not found");
  }

  if (path.startsWith("/flows/")) {
    return flowsNotFound(env);
  }

  if (path.startsWith("/api/rt/")) {
    return rtServe(request, env, url);
  }

  if (path.startsWith("/api/")) {
    throw new HttpError(404, "not_found", "API route not found");
  }

  if (LEGACY_COURSE_PATHS.has(path)) {
    requireMethod(request, ["GET", "HEAD"]);
    const topicId = url.searchParams.get("m");
    const target = topicId && Object.hasOwn(COURSE_BY_ID, topicId) ? COURSE_BY_ID[topicId].path : "/lab/";
    return redirect(new URL(target, url).toString(), 308);
  }

  const courseMatch = path.match(/^\/lab\/([a-z0-9-]+)\/?$/);
  if (courseMatch && Object.hasOwn(COURSE_BY_SLUG, courseMatch[1])) {
    requireMethod(request, ["GET", "HEAD"]);
    const meta = COURSE_BY_SLUG[courseMatch[1]];
    if (path !== meta.path) {
      return redirect(new URL(meta.path, url).toString(), 308);
    }

    return renderCourse(request, env, url, meta, ctx);
  }

  return env.ASSETS.fetch(request);
}

function finalize(response, request, url, env) {
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value);

  const contentType = out.headers.get("Content-Type") || "";
  const cacheableMethod = request.method === "GET" || request.method === "HEAD";
  const cacheableStatus = out.status === 200 || out.status === 304;
  if (contentType.includes("text/html")) out.headers.set("Content-Security-Policy", htmlCsp());
  else out.headers.delete("Content-Security-Policy");

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") ||
      url.pathname === "/flows" || url.pathname.startsWith("/flows/")) {

    const publicMarkets = url.pathname === "/api/markets" && cacheableMethod && out.status === 200;
    if (!publicMarkets && !keepsOwnCache(url, out, request.method)) out.headers.set("Cache-Control", "no-store");
    if (url.pathname.startsWith("/api/flows/") && !out.headers.has("X-Server-Now")) {
      out.headers.set("X-Server-Now", String(Date.now()));
    }
  } else if (contentType.includes("text/html")) {

    out.headers.set("Cache-Control", "no-cache");
    if (cacheableStatus && cacheableMethod && speculateOn(env) && siteAhead(url.pathname)) out.headers.set("Speculation-Rules", speculationHeader(ASSET_VERSION));
  } else if (cacheableStatus && cacheableMethod && url.searchParams.has("v") && url.pathname.startsWith("/assets/")) {

    out.headers.set("Cache-Control", "public, max-age=31536000, immutable");
  } else if (cacheableStatus && cacheableMethod && contentType && !contentType.includes("application/json")) {
    out.headers.set("Cache-Control", "public, max-age=3600");
  }
  return out;
}

export default {

  async scheduled(event, env, ctx) {
    const at = event && Number.isFinite(event.scheduledTime) ? event.scheduledTime : Date.now();
    const guard = (message, promise) => ctx.waitUntil(Promise.resolve(promise).catch((error) => {
      logFailure("error", message, {}, error);
    }));

    const job = FLOWS_LIVE.cronJob(event && event.cron, at);
    const keeps = keepOfJob(job);
    if (keeps) guard("flows waterfall keep failed", keepFall(env, at, keeps));
    if (job === "rth") {
      const pass = (async () => {
        await ensureFlowsTables(env);
        await FLOWS_LIVE.rthTick(env, at, tickVendor(env));
        if (FLOWS_LIVE.liveMode(env) === "worker") {
          await tier2Tick(env, at, {
            store: FLOWS_STORE, fetchVendor: (path, params, opts) => uwFetch(env, path, params, opts),
          });
        }
      })();
      guard("flows rth tick failed", pass);
      guard("flows neuron live read failed", pass.catch(() => null).then(() => nowReadTick(env, at, { say: (facts) => nowSayFor(env, facts) })));
      guard("flows judge failed", pass.catch(() => null).then(() => judgeFiring(env, ctx, at)));
      return;
    }
    if (job === "focus") {
      guard("flows focus tick failed", (async () => {
        await ensureFlowsTables(env);
        return FLOWS_LIVE.focusTick(env, at, tickVendor(env));
      })());
      return;
    }
    if (job === "summary") {
      guard("flows summary refresh failed", summaryFiring(env, at));
      return;
    }
    if (job === "funds") {
      guard("flows funds tick failed", FLOWS_LIVE.fundsTick(env, at, tickVendor(env)));
      return;
    }

    guard("market refresh failed", refreshMarketSnapshotIfDue(env, at));

    const early = (async () => {
      if (!FLOWS_LIVE.premarketNewsOn(env) || !FLOWS_LIVE.premarketNewsDue(at, FLOWS_LIVE.memoizedClock(at))) return;
      await ensureFlowsTables(env);
      return FLOWS_LIVE.premarketNewsTick(env, at, { fetchVendor: (p, params) => uwFetch(env, p, params, { deadlineMs: LIVE_BUDGET.tier1TimeoutMs }) });
    })();
    guard("flows premarket news failed", early);
    guard("flows judge failed", early.catch(() => null).then(() => judgeFiring(env, ctx, at)));

    guard("flows neuron overnight read failed", (async () => {
      if (FLOWS_NIGHT.nightMode(env) === "off") return;
      await ensureFlowsTables(env);
      return nightReadTick(env, at, { say: (facts) => nightSayFor(env, facts) });
    })());

    guard("flows market reading failed", (async () => {
      if (marketMode(env) === "off") return;
      await ensureFlowsTables(env);
      return marketReadTick(env, at, { say: (dossier, held) => marketSayFor(env, dossier, held) });
    })());

    guard("flows waterfall archive failed", (async () => {
      const clock = FLOWS_LIVE.memoizedClock(at);
      if (!fallDayDue(at, clock)) return;
      await ensureFlowsTables(env);
      await fallDayTick(env, at, { clock, debrief: (doc) => fallDebriefOf(env, doc) });
      return fallOutTick(env, at, { clock });
    })());

    guard("flows preclose dispatch failed", (async () => {
      if (!FLOWS_LIVE.precloseDispatchOn(env)) return;
      await ensureFlowsTables(env);
      return FLOWS_LIVE.precloseTick(env, at);
    })());

    guard("flows standing questions failed", askTick(env, at, {
      store: MEMBER_STORE, flowsStore: FLOWS_STORE,
      send: (member, message) => (pushReady(env, member, rtIsOwner(rtSwitches(env), member)) ? pushAsks(env, member, message) : false),
    }));

    guard("flows nightly dispatch failed", (async () => {
      await ensureFlowsTables(env);
      await FLOWS_LIVE.nightlyTick(env, at);
      if (FLOWS_LIVE.pruneDue(at)) {
        await FLOWS_LIVE.pruneTape(env, at);
        await FLOWS_LIVE.pruneLedger(env, at);
        await pruneAiOutcomes(env, at);
        await pruneAiHolds(env, at);
        await pruneJudge(env, at);
        await pruneAttemptLedgers(env, at);
        await pruneLoginFailures(env, at);
        const swept = await MEMBER_STORE.housekeeping(env, at, memberSecrets(env));
        if (swept.remaining > 0) logFailure("warn", "member rows left under the old key", { route: "scheduled", code: "reseal_left", ...swept.left });
      }
    })());
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const started = Date.now();
    const done = (response) => {
      const out = finalize(response, request, url, env);
      if (meterOn(env) && url.pathname.startsWith("/api/")) out.headers.set("Server-Timing", "total;dur=" + Math.max(0, Date.now() - started));
      return out;
    };
    try {
      await notePreview(request, env, url);
      const response = await route(request, env, url, ctx);
      rememberLastGood(request, url, response, ctx);
      return done(response);
    } catch (error) {
      if (error instanceof HttpError) {
        if (error.status === 404 && url.pathname.startsWith("/flows/")) return done(flowsNotFound(env));
        const kept = error.code === "store_unreadable" ? await recallLastGood(request, url) : null;
        if (kept) return done(kept);
        return done(apiError(error.status, error.code, error.message, error.headers, error.details));
      }
      logFailure("error", "request failed", { method: request.method, path: url.pathname }, error);
      if (isStoreQuota(error)) {
        return done(apiError(503, "store_quota", "The store's daily quota is spent; it resets at " + RESET_SAID,
          { "Retry-After": String(secondsToUtcMidnight(Date.now())) }));
      }
      return done(apiError(500, "internal_error", "Internal server error"));
    }
  },
};
