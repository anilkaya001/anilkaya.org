import {
  RT_LIMITS, RT_CLOSE, RT_TOPICS, RT_TOPIC_KEYS, RT_DEFAULT_TOPICS, RT_SOCKET_ONLY, RT_PER_NAME, rowsForName, RT_UPSTREAM, RT_REST_SHAPE, RT_ROW_FIELDS,
  frame, ctlFrame, pendingStream, socketOnlyStream, streamEntry, worstEntry, entryHeaders, inSession, closedInfo, parseClientMessage,
  createCounter, createBudget, createLagStats, createTopicState, mergeTopic, snapshotRows, setPxNames, keepNames, flowQuery,
  rosterPlan, pickFocus, rtSwitches, rtIsOwner, rtCadenceMs, createRedactor, rtSecretsOf,
} from "./flows-rt.js";
import { phaseAt, FRESH_CLASSES } from "./flows-freshness.js";
import { priorCloseBase, nightlySources, TICKER_RE } from "./flows-live.js";
import { normalizeClock, FOCUS_NIGHTLY_SQL } from "./flows-live-worker.js";
import { MEMBER_NAME, readMembers, memberOf, memberActive } from "./flows-auth.js";
import { vendorBaseInfo, vendorUrl, classifyStatus, retryAfterMs, vendorMeter, newerMeter } from "./flows-vendor-core.js";
import { failureEntry } from "./flows-log.js";
import { eventRiskHalts } from "./flows-er-switch.js";
import {
  SOCKET_LIMITS, socketUrl, socketWindowOk, wantChannels, parseMessage, backoffMs, shapePxTicks, shapeSocketFrame, mergePxRow, tickerOfPayload,
} from "./flows-rt-socket.js";
import { PRINTS_LIMITS, createPrintBook } from "./flows-rt-prints.js";
import { NETFLOW_LIMITS } from "./flows-rt-netflow.js";
import { GAMMA_LIMITS, keepGammaNames } from "./flows-rt-gamma.js";
import { FALL_KEEP, FALL_LIMITS, FALL_STORE, createFallBook, flagged, fallContextOf, fallEarly, fallMode, fallRegular, fallWatch, realDay } from "./flows-fall.js";
import { FALL_NOTE, alertsOf, noteDue, noteFacts, noteMode, noteOf, notesSent, validNote } from "./flows-fall-note.js";
import { timeMs } from "./flows-live.js";
import { PUSH, PUSH_STORE, makeVapid, pushMessage, pushMode, pushOpen, pushPick, pushRequest, pushTestMessage, pushVerdict, subscriptionCheck, subscriptionOf, vapidOf } from "./flows-push.js";

const T0 = Date.now();

const GX_NAMES = 3;

const clampInt = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
};

export function hubConfig(env) {
  const e = env || {};
  const vendor = vendorBaseInfo(e.UW_BASE);
  const redirected = vendor.status === "redirect";
  const pinned = redirected && e.UW_NOW ? Date.parse(e.UW_NOW) : NaN;
  const scale = redirected ? Math.min(1, Math.max(0.05, Number(e.FLOWS_RT_SCALE) || 1)) : 1;
  const sw = rtSwitches(e);
  return {
    mode: sw.mode,
    audience: sw.audience,
    base: vendor.base,
    key: typeof e.UW_API_KEY === "string" ? e.UW_API_KEY : "",
    secrets: rtSecretsOf(e),
    pinned: Number.isFinite(pinned) ? pinned : NaN,
    scale,
    callsPerMinute: clampInt(e.FLOWS_RT_CALLS_PER_MIN, 10, 1200, RT_LIMITS.callsPerMinute),
    userCap: clampInt(e.FLOWS_RT_USER_CAP, 1, 10, RT_LIMITS.userSockets),
    upstream: sw.upstream === "socket" ? "socket" : "rest",
    upstreamAsked: sw.upstream,
    socketHours: sw.socketHours,
    redirected,
    baseStatus: vendor.status,
  };
}

export function rtClock(env) {
  const cfg = hubConfig(env);
  return Number.isFinite(cfg.pinned) ? () => cfg.pinned + (Date.now() - T0) : () => Date.now();
}

const closedKeyOf = (info) => info.reason + ":" + info.day;

const hostOf = (base) => {
  try { return new URL(base).host; } catch { return null; }
};

const jitter = (ms, random) => Math.round(ms * (0.8 + 0.4 * random()));

export function createRestUpstream({
  cfg, fetchImpl = (...a) => fetch(...a), now = () => Date.now(), random = Math.random,
  budget, timeoutMs = RT_LIMITS.callTimeoutMs,
}) {
  const ORDER = ["px", "mk", "gx", "fl", "nw"];
  const redact = createRedactor(cfg.secrets);
  const gxNames = () => (plan ? plan.gex().names.slice(0, GX_NAMES) : []);
  const cadence = (k) => (k === "gx" ? RT_TOPICS.gx.cadenceMs / Math.max(1, gxNames().length) : rtCadenceMs(k, plan && typeof plan.phase === "function" ? plan.phase() : null)) * cfg.scale;
  const topics = {};
  for (const k of ORDER) topics[k] = { due: 0, inflight: false, fails: 0 };
  const aborters = new Set();
  let running = false;
  let gen = 0;
  let plan = null;
  let handlers = null;
  let pausedUntil = 0;
  let n429 = 0;
  let meter = null;
  let own = { fl: { cursor: null }, gx: { i: 0 } };

  async function call(c) {
    const url = vendorUrl(cfg.base, c.path, c.params);
    const ac = new AbortController();
    aborters.add(ac);
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        headers: { Authorization: "Bearer " + cfg.key, Accept: "application/json" }, signal: ac.signal,
      });
      meter = newerMeter(meter, vendorMeter(res.headers, now()));
      const bad = classifyStatus(res.status);
      if (bad === "http_429") {
        return { ok: false, error: { code: bad, status: 429, retryAfterMs: retryAfterMs(res.headers.get("Retry-After"), now()) } };
      }
      if (bad || !res.ok) return { ok: false, error: { code: bad || "http_4xx", status: res.status } };
      try {
        return { ok: true, body: await res.json() };
      } catch {
        return { ok: false, error: { code: "parse", status: res.status } };
      }
    } catch (e) {
      return { ok: false, error: { code: ac.signal.aborted ? "timeout" : "network", name: e && e.name ? String(e.name).slice(0, 40) : "Error" } };
    } finally {
      clearTimeout(timer);
      aborters.delete(ac);
    }
  }

  function failed(k, t, at, error) {
    t.fails++;
    const c = cadence(k);
    if (error.code === "http_429") {
      if (at >= pausedUntil) n429++;
      const wait = Math.min(RT_LIMITS.pause429MaxMs, Math.max(error.retryAfterMs ?? 0, RT_LIMITS.pause429BaseMs * 2 ** Math.min(n429 - 1, 5)));
      pausedUntil = Math.max(pausedUntil, at + jitter(wait * cfg.scale, random));
      t.due = pausedUntil;
    } else {
      const cap = RT_LIMITS.failCapMs * cfg.scale;
      t.due = at + jitter(Math.min(cap, c * 2 ** Math.min(t.fails, 5)), random);
    }
    handlers.onError({ k, at, ...error, throttled: error.code === "http_429", retryAt: t.due });
  }

  function prepare(k) {
    const session = plan.session();
    if (k === "px") {
      const names = plan.names();
      return { args: { names }, shape: { session, names, base: plan.base() } };
    }
    if (k === "fl") return { args: { newerThan: flowQuery(own.fl, session, now()) }, shape: { session, stageOf: plan.stage, cursor: own.fl.cursor } };
    if (k === "gx") {
      const names = gxNames();
      if (!names.length) return null;
      const name = names[own.gx.i++ % names.length];
      return { args: { name }, shape: { session, name } };
    }
    return { args: {}, shape: { session } };
  }

  async function poll(k, at) {
    const t = topics[k];
    const mine = gen;
    const c = cadence(k);
    const ready = plan.ready() ? prepare(k) : null;
    if (ready === null) { t.due = at + c; return; }
    if (!cfg.key) { failed(k, t, at, { code: "no-key", status: null }); return; }
    const calls = RT_UPSTREAM[k].rest(ready.args);
    if (!budget.take(k, at, calls.length)) {
      t.due = at + Math.max(1000 * cfg.scale, c);
      t.fails++;
      handlers.onError({ k, at, code: "budget", status: null, retryAt: t.due });
      return;
    }
    t.inflight = true;
    t.due = (t.due || at) + c;
    if (t.due <= at) t.due = at + c;
    const started = at;
    try {
      const results = await Promise.all(calls.map(call));
      if (!running || mine !== gen) return;
      const readAt = now();
      if (!results.some((r) => r.ok)) {
        const bad = results.find((r) => r.error.code === "http_429") || results[0];
        failed(k, t, readAt, bad.error);
        return;
      }
      let body = results[0].body;
      if (calls.length > 1) {
        body = {};
        calls.forEach((cl, i) => { body[cl.feed] = results[i].ok ? results[i].body : { __failed: results[i].error.code }; });
      }
      const out = RT_REST_SHAPE[k](body, { ...ready.shape, at: readAt });
      if (!out.answered) { failed(k, t, readAt, { code: "unanswered", status: null }); return; }
      if (k === "fl") own.fl.cursor = out.meta.cursor;
      t.fails = 0;
      n429 = 0;
      handlers.onFrame({ k, readAt, ms: readAt - started, ...out });
    } finally {
      if (mine === gen) t.inflight = false;
    }
  }

  return {
    kind: "rest",
    start(p, h) {
      gen++;
      plan = p;
      handlers = h;
      running = true;
      pausedUntil = 0;
      n429 = 0;
      own = { fl: { cursor: null }, gx: { i: 0 } };
      const at = now();
      const offsets = { px: 0, gx: 250, mk: 500, fl: 750, nw: 1000 };
      for (const k of ORDER) Object.assign(topics[k], { due: at + offsets[k] * cfg.scale, inflight: false, fails: 0 });
    },
    stop() {
      gen++;
      running = false;
      for (const ac of aborters) ac.abort();
      aborters.clear();
    },
    async tick(at) {
      if (!running || at < pausedUntil) return;
      const slack = RT_LIMITS.coalesceMs * cfg.scale;
      const jobs = [];
      for (const k of ORDER) {
        const t = topics[k];
        if (!plan.topics.has(k)) { t.fails = 0; continue; }
        if (t.inflight || at + slack < t.due) continue;
        jobs.push(poll(k, at).catch((error) => {
          t.inflight = false;
          handlers.onError({ k, at, code: "internal", status: null, message: redact(String(error && error.message ? error.message : error)).slice(0, 120) });
          t.due = at + Math.max(1000, cadence(k));
        }));
      }
      await Promise.all(jobs);
    },
    paused: (at) => at < pausedUntil,
    state: () => ({
      running, pausedUntil: pausedUntil || null, n429, vendor: meter, key: !!cfg.key, base: cfg.redirected ? "redirected" : cfg.baseStatus === "invalid" ? "invalid" : "production", host: hostOf(cfg.base),
      topics: Object.fromEntries(ORDER.map((k) => [k, { due: topics[k].due, inflight: topics[k].inflight, fails: topics[k].fails }])),
    }),
  };
}

const defaultTimers = Object.freeze({ set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) });

const defaultConnect = (url) => new WebSocket(url);

const SOCKET_REFUSED_RETRY_MS = 5 * 60 * 1000;

export function createSocketUpstream({
  cfg, connect = defaultConnect, now = () => Date.now(), random = Math.random, timers = defaultTimers, held = new Map(),
}) {
  const redact = createRedactor(cfg.secrets);
  const L = SOCKET_LIMITS;
  const fresh = () => ({ px: new Map(), fl: [], gx: new Map(), nw: [], ht: [], tr: [], trTouch: false, nf: new Map(), gs: new Map(), wf: [], wfTouch: false });
  const zero = () => ({
    messages: 0, bytes: 0, flushes: 0, frames: 0, joins: 0, connects: 0, reconnects: 0, malformed: 0, oversize: 0, unsolicited: 0,
    mismatch: 0, noBase: 0, recycles: 0, shed: { px: 0, fl: 0, gx: 0, nw: 0, ht: 0, tr: 0, nf: 0, gs: 0, wf: 0 },
  });
  let plan = null;
  let handlers = null;
  let running = false;
  let ws = null;
  let gen = 0;
  let open = false;
  let openedAt = null;
  let connectedAt = 0;
  let attempt = 0;
  let retryAt = 0;
  let lastMsgAt = null;
  let lastError = null;
  let errorMessage = null;
  let flushTimer = null;
  let eligible = false;
  let wanted = new Map();
  let joined = new Set();
  let acked = new Map();
  let pending = fresh();
  let lastData = { fl: null, nw: null, px: null, ht: null, wf: null };
  let lastGx = new Map();
  let counters = zero();
  let book = createPrintBook();
  let fall = createFallBook();
  let fallMetaAt = 0;
  let staleSince = new Map();
  const tradeNames = () => (plan && typeof plan.trades === "function" ? plan.trades().names.slice(0, L.trMax) : []);
  const flowNames = () => (plan && typeof plan.flows === "function" ? plan.flows().names.slice(0, L.nfMax) : []);
  const priceNames = () => (!plan ? [] : (typeof plan.prices === "function" ? plan.prices() : plan.focus()).slice(0, L.pxMax));
  const strikeNames = () => (plan && typeof plan.strikes === "function" ? plan.strikes().names.slice(0, L.gsMax) : []);

  const fail = (at, code, extra = {}) => {
    lastError = { at, code, ...extra };
  };

  function release() {
    gen++;
    book.pause(now());
    staleSince = new Map();
    const sock = ws;
    ws = null;
    open = false;
    openedAt = null;
    joined = new Set();
    acked = new Map();
    wanted = new Map();
    if (sock) {
      try { sock.close(L.closeNormal, "closing"); } catch { return; }
    }
  }

  function drop(at, code, extra = {}) {
    release();
    retryAt = at + backoffMs(attempt, random);
    attempt++;
    fail(at, code, extra);
  }

  function arm() {
    if (flushTimer !== null) return;
    flushTimer = timers.set(() => {
      flushTimer = null;
      flush(now());
    }, L.flushMs);
  }

  function flush(at) {
    const batch = pending;
    pending = fresh();
    if (!running || !handlers || !plan) return;
    const session = plan.session();
    if (!session) return;
    counters.flushes++;
    const frames = [];
    if (batch.px.size) {
      const f = shapePxTicks(batch.px, held, { at });
      counters.noBase += batch.px.size - f.items.length;
      if (f.items.length) frames.push(f);
    }
    if (batch.gx.size) {
      const f = shapeSocketFrame("gx", batch.gx, { at, session });
      if (f.items.length) frames.push(f);
    }
    if (batch.fl.length) {
      const f = shapeSocketFrame("fl", batch.fl, { at, session, stageOf: plan.stage });
      if (f.items.length) frames.push(f);
    }
    if (batch.nw.length) {
      const f = shapeSocketFrame("nw", batch.nw, { at, session });
      if (f.items.length) frames.push(f);
    }
    if (batch.ht.length) {
      const f = shapeSocketFrame("ht", batch.ht, { at, session });
      if (f.items.length || f.meta.dropped) frames.push(f);
    }
    if (batch.tr.length || batch.trTouch) {
      const f = shapeSocketFrame("tr", batch.tr, { at, session, prints: book, every: batch.trTouch });
      if (f && f.items.length) frames.push(f);
    }
    if (batch.nf.size) {
      const f = shapeSocketFrame("nf", [...batch.nf.values()], { at, session });
      if (f.items.length) frames.push(f);
    }
    if (batch.gs.size) {
      const f = shapeSocketFrame("gs", [...batch.gs.values()], { at, session });
      if (f.items.length) frames.push(f);
    }
    if (batch.wf.length || batch.wfTouch) {
      if (typeof plan.fallContext === "function") fall.setContext(plan.fallContext());
      let vendorAt = null;
      for (const r of batch.wf) if (vendorAt === null || r.ts > vendorAt) vendorAt = r.ts;
      frames.push({ k: "wf", readAt: at, items: batch.wf, vendorAt, meta: { ...fall.meta(), via: "socket" }, full: {}, answered: true });
      fallMetaAt = at;
    }
    for (const f of frames) {
      if (!plan.topics.has(f.k)) continue;
      counters.frames++;
      try {
        handlers.onFrame(f);
      } catch (error) {
        handlers.onError({ k: f.k, at, code: "internal", status: null, message: redact(String(error && error.message ? error.message : error)).slice(0, 120) });
      }
    }
  }

  function ingest(k, name, payload, at) {
    if (k === "wf") {
      lastData.wf = at;
      const session = plan.session();
      if (!session || !fall.open(session, at)) return;
      if (typeof plan.fallContext === "function") {
        const cx = plan.fallContext();
        if (cx && cx !== fall.context()) fall.setContext(cx);
      }
      const r = fall.add(payload);
      if (!r.row || !flagged(r.row)) return;
      if (pending.wf.length >= L.pendingMax.wf) { counters.shed.wf++; return; }
      pending.wf.push(r.row);
      arm();
      return;
    }
    if (k === "nw") {
      const ts = timeMs(payload && payload.timestamp);
      if (Number.isFinite(ts)) fall.headline({ ts, tickers: payload.tickers, headline: payload.headline });
    }
    if (k === "gs") {
      if (tickerOfPayload(payload) !== name) { counters.mismatch++; return; }
      const key = name + "|" + String(payload.expiry) + "|" + String(payload.strike);
      if (pending.gs.size >= L.pendingMax.gs && !pending.gs.has(key)) { counters.shed.gs++; return; }
      pending.gs.set(key, payload);
      arm();
      return;
    }
    if (k === "nf") {
      if (tickerOfPayload(payload) !== name) { counters.mismatch++; return; }
      if (pending.nf.size >= L.pendingMax.nf && !pending.nf.has(name)) { counters.shed.nf++; return; }
      pending.nf.set(name, payload);
      arm();
      return;
    }
    if (k === "tr") {
      if (tickerOfPayload(payload) !== name) { counters.mismatch++; return; }
      if (pending.tr.length >= L.pendingMax.tr) { counters.shed.tr++; return; }
      pending.tr.push(payload);
      arm();
      return;
    }
    if (k === "fl" || k === "nw" || k === "ht") {
      lastData[k] = at;
      if (pending[k].length >= L.pendingMax[k]) { counters.shed[k]++; return; }
      pending[k].push(payload);
      arm();
      return;
    }
    if (tickerOfPayload(payload) !== name) { counters.mismatch++; return; }
    if (k === "gx") lastGx.set(name, at);
    else lastData.px = at;
    if (pending[k].size >= L.pendingMax[k] && !pending[k].has(name)) { counters.shed[k]++; return; }
    pending[k].set(name, payload);
    arm();
  }

  function onMessage(g, event) {
    if (g !== gen) return;
    const data = event && typeof event.data === "string" ? event.data : null;
    const at = now();
    lastMsgAt = at;
    counters.messages++;
    if (data === null) { counters.malformed++; return; }
    counters.bytes += data.length;
    if (data.length > L.messageBytesMax) { counters.oversize++; return; }
    const m = parseMessage(data);
    if (m.kind === "ack") {
      if (m.status === "ok") {
        acked.set(m.channel, "ok");
        attempt = 0;
        const w = wanted.get(m.channel);
        if (w && w.k === "tr") openPrints(w.name, at);
      } else acked.set(m.channel, m.detail ? redact(m.detail) : "refused");
      return;
    }
    if (m.kind !== "data") { counters.malformed++; return; }
    const w = wanted.get(m.channel);
    if (!w) { counters.unsolicited++; return; }
    ingest(w.k, w.name, m.payload, at);
  }

  function onClose(g, event) {
    if (g !== gen) return;
    const at = now();
    const message = errorMessage;
    errorMessage = null;
    drop(at, "closed", { closeCode: event && Number.isFinite(event.code) ? event.code : null, ...(message ? { message } : {}) });
  }

  function onError(g, event) {
    if (g !== gen) return;
    const message = event && event.message ? redact(String(event.message)).slice(0, 120) : null;
    errorMessage = message;
    fail(now(), "socket-error", { message });
  }

  function dial(at) {
    const url = socketUrl(cfg.base, cfg.key);
    if (!url) { fail(at, "no-key"); retryAt = at + L.backoffMs[L.backoffMs.length - 1]; return; }
    const g = ++gen;
    let sock;
    try {
      sock = connect(url);
    } catch (error) {
      drop(at, "connect", { message: redact(String(error && error.message ? error.message : error)).slice(0, 120) });
      return;
    }
    ws = sock;
    open = false;
    errorMessage = null;
    connectedAt = at;
    joined = new Set();
    acked = new Map();
    wanted = new Map();
    if (counters.connects > 0) counters.reconnects++;
    counters.connects++;
    sock.addEventListener("open", () => {
      if (g !== gen) return;
      open = true;
      openedAt = now();
    });
    sock.addEventListener("message", (event) => onMessage(g, event));
    sock.addEventListener("close", (event) => onClose(g, event));
    sock.addEventListener("error", (event) => onError(g, event));
  }

  function openPrints(name, at) {
    const session = plan ? plan.session() : null;
    if (!session) return;
    const had = book.has(name);
    if (book.open(name, at, session) && !had) { pending.trTouch = true; arm(); }
  }

  function settlePrints(want, at) {
    const keep = new Set();
    for (const w of want) if (w.k === "tr") keep.add(w.name);
    for (const t of book.names()) if (!keep.has(t)) book.forget(t);
    for (const w of want) if (w.k === "tr" && acked.get(w.channel) === "ok") openPrints(w.name, at);
    for (const channel of joined) {
      if (!channel.startsWith("option_trades:") && !channel.startsWith("net_flow:") && !channel.startsWith("gex_strike_expiry:")) continue;
      if (wanted.has(channel)) { staleSince.delete(channel); continue; }
      const since = staleSince.get(channel);
      if (since === undefined) { staleSince.set(channel, at); continue; }
      if (at - since >= PRINTS_LIMITS.staleMs) return false;
    }
    return true;
  }

  function reconcile(at) {
    const want = wantChannels({ topics: plan.topics, focus: priceNames(), gex: plan.gex().names, trades: tradeNames(), flows: flowNames(), strikes: strikeNames() });
    wanted = new Map(want.map((w) => [w.channel, w]));
    if (!settlePrints(want, at)) {
      counters.recycles++;
      release();
      retryAt = at;
      return false;
    }
    for (const w of want) {
      if (joined.has(w.channel)) continue;
      if (joined.size >= L.joinMax) { release(); retryAt = at; return false; }
      try {
        ws.send(JSON.stringify({ channel: w.channel, msg_type: "join" }));
      } catch (error) {
        drop(at, "send", { message: redact(String(error && error.message ? error.message : error)).slice(0, 120) });
        return false;
      }
      joined.add(w.channel);
      counters.joins++;
    }
    return true;
  }

  function covered(k, at) {
    if (!running || !open || !plan) return false;
    if (k === "fl" || k === "nw") {
      const channel = k === "fl" ? "flow-alerts" : "news";
      return acked.get(channel) === "ok" && lastData[k] !== null && at - lastData[k] <= L.silentMs[k];
    }
    if (k === "gx") {
      const names = plan.gex().names.slice(0, L.gxMax);
      return names.length > 0 && names.every((n) => acked.get("gex:" + n) === "ok" && lastGx.has(n) && at - lastGx.get(n) <= L.silentMs.gx);
    }
    if (k === "ht") return acked.get("trading_halts") === "ok" && lastMsgAt !== null && at - lastMsgAt <= L.silentMs.ht;
    if (k === "wf") return acked.get("option_trades") === "ok" && lastData.wf !== null && at - lastData.wf <= L.silentMs.wf;
    if (k === "tr") {
      const names = tradeNames();
      return names.length > 0 && names.every((n) => acked.get("option_trades:" + n) === "ok") && lastMsgAt !== null && at - lastMsgAt <= L.silentMs.tr;
    }
    if (k === "nf") {
      const names = flowNames();
      return names.length > 0 && names.every((n) => acked.get("net_flow:" + n) === "ok") && lastMsgAt !== null && at - lastMsgAt <= L.silentMs.nf;
    }
    if (k === "gs") {
      const names = strikeNames();
      return names.length > 0 && names.every((n) => acked.get("gex_strike_expiry:" + n) === "ok") && lastMsgAt !== null && at - lastMsgAt <= L.silentMs.gs;
    }
    return false;
  }

  function silenceAt(k) {
    if (k === "fl" || k === "nw") return lastData[k] === null ? Infinity : lastData[k] + L.silentMs[k] + 1;
    if (k === "gx") {
      const names = plan ? plan.gex().names.slice(0, L.gxMax) : [];
      let at = Infinity;
      for (const n of names) if (lastGx.has(n)) at = Math.min(at, lastGx.get(n) + L.silentMs.gx + 1);
      return at;
    }
    if (k === "tr") return lastMsgAt === null ? Infinity : lastMsgAt + L.silentMs.tr + 1;
    if (k === "wf") return lastData.wf === null ? Infinity : lastData.wf + L.silentMs.wf + 1;
    if (k === "nf") return lastMsgAt === null ? Infinity : lastMsgAt + L.silentMs.nf + 1;
    if (k === "gs") return lastMsgAt === null ? Infinity : lastMsgAt + L.silentMs.gs + 1;
    return Infinity;
  }

  function refusedAll() {
    if (!joined.size) return false;
    for (const channel of joined) if (!acked.has(channel) || acked.get(channel) === "ok") return false;
    return true;
  }

  return {
    kind: "socket",
    start(p, h) {
      release();
      plan = p;
      handlers = h;
      running = true;
      attempt = 0;
      retryAt = 0;
      lastError = null;
      lastMsgAt = null;
      eligible = false;
      pending = fresh();
      lastData = { fl: null, nw: null, px: null, ht: null, wf: null };
      lastGx = new Map();
      counters = zero();
      book = createPrintBook();
      fall = createFallBook();
      fallMetaAt = 0;
      staleSince = new Map();
    },
    stop() {
      running = false;
      release();
      if (flushTimer !== null) { timers.clear(flushTimer); flushTimer = null; }
      pending = fresh();
      book = createPrintBook();
      fall = createFallBook();
      plan = null;
      handlers = null;
    },
    park() {
      eligible = false;
      release();
      attempt = 0;
      retryAt = 0;
      pending = fresh();
      if (flushTimer !== null) { timers.clear(flushTimer); flushTimer = null; }
    },
    async tick(at) {
      if (!running || !plan) return;
      if (plan.topics.has("wf") && fall.session() !== null && at - fallMetaAt >= L.fallMetaMs) pending.wfTouch = true;
      if (flushTimer === null && (pending.px.size || pending.fl.length || pending.gx.size || pending.nw.length || pending.ht.length || pending.tr.length || pending.trTouch || pending.wf.length || pending.wfTouch)) flush(at);
      const phase = typeof plan.phase === "function" ? plan.phase() : null;
      eligible = !!cfg.key && plan.ready() && socketWindowOk(cfg.socketHours, phase);
      if (!eligible) {
        if (ws) { release(); retryAt = 0; }
        return;
      }
      if (ws && !open && at - connectedAt > L.ackMs) drop(at, "connect-timeout");
      if (!ws && at >= retryAt) dial(at);
      if (ws && open && !reconcile(at) && !ws && at >= retryAt) dial(at);
      if (ws && open && refusedAll()) {
        release();
        retryAt = at + SOCKET_REFUSED_RETRY_MS;
        fail(at, "refused");
      }
      if (ws && open && acked.get("news") === "ok") fall.hear(at, gen);
    },
    paused: () => false,
    covered,
    silenceAt,
    wakeAt(at) {
      if (!running || !plan || !eligible) return Infinity;
      if (ws) return open ? Infinity : connectedAt + L.ackMs + 1;
      return Math.max(retryAt, at);
    },
    state: () => ({
      running, connected: open, connecting: !!ws && !open, host: hostOf(cfg.base), hours: cfg.socketHours, since: openedAt,
      channels: wanted.size, joined: joined.size, acked: Array.from(acked.values()).filter((v) => v === "ok").length,
      refused: Object.fromEntries(Array.from(acked.entries()).filter(([, v]) => v !== "ok").slice(0, 16)),
      lastMsgAt, retryAt: retryAt || null, failures: attempt, lastError: lastError ? redact.deep(lastError) : null,
      messages: counters.messages, bytes: counters.bytes, flushes: counters.flushes, frames: counters.frames, joins: counters.joins,
      connects: counters.connects, reconnects: counters.reconnects, malformed: counters.malformed, oversize: counters.oversize,
      unsolicited: counters.unsolicited, mismatch: counters.mismatch, noBase: counters.noBase, shed: { ...counters.shed },
      prints: { names: book.names(), recycles: counters.recycles },
      prices: { names: plan && plan.topics.has("px") ? priceNames() : [] },
      netflow: { names: flowNames() },
      strikes: { names: strikeNames() },
      fall: { session: fall.session(), read: fall.read(), clusters: fall.size(), funnel: fall.funnel() },
    }),
    fallMeta: () => fall.meta(),
    fallDump: () => fall.dump(),
    fallRestore: (saved) => fall.restore(saved),
    fallNewsDump: () => fall.newsDump(),
    fallNewsRestore: (saved) => fall.newsRestore(saved),
    fallAlerts: (max) => ({ session: fall.session(), rows: fall.alertRows(max) }),
  };
}

const FALL_TOPICS = Object.freeze(["wf", "nw"]);

const FALL_EARLY_TOPICS = Object.freeze(["nw"]);

export function createSplitSocket(main, fall) {
  let plan = null;
  let mainOn = false;
  let fallOn = false;
  const derive = (p, pick) => Object.create(p, { topics: { get: () => pick(p.topics), enumerable: true } });
  const early = () => !!plan && typeof plan.fallEarly === "function" && plan.fallEarly() === true;
  const mainPick = (topics) => new Set([...topics].filter((k) => k !== "wf" && k !== "wn"));
  const fallPick = (topics) => new Set(topics.has("wf") ? FALL_TOPICS : early() ? FALL_EARLY_TOPICS : []);
  const wants = () => !!plan && (plan.topics.has("wf") || early());
  const fallHandlers = (h) => ({
    onFrame: (f) => { if (f.k === "wf") h.onFrame(f); },
    onError: (e) => { if (e.k === "wf") h.onError(e); },
  });
  return {
    kind: "socket",
    start(p, h) {
      plan = p;
      mainOn = false;
      fallOn = false;
      main.start(derive(p, mainPick), h);
      fall.start(derive(p, fallPick), fallHandlers(h));
    },
    stop() {
      main.stop();
      fall.stop();
      plan = null;
      mainOn = false;
      fallOn = false;
    },
    park() {
      main.park();
      fall.park();
      mainOn = false;
      fallOn = false;
    },
    covered: (k, at) => (k === "wf" ? fall.covered(k, at) : main.covered(k, at)),
    silenceAt: (k) => (k === "wf" ? fall.silenceAt(k) : main.silenceAt(k)),
    wakeAt: (at) => (fallOn ? Math.min(main.wakeAt(at), fall.wakeAt(at)) : main.wakeAt(at)),
    paused: () => false,
    async tick(at) {
      if (plan && mainPick(plan.topics).size) {
        mainOn = true;
        await main.tick(at);
      } else if (mainOn) {
        mainOn = false;
        main.park();
      }
      if (wants()) {
        fallOn = true;
        await fall.tick(at);
      } else if (fallOn) {
        fallOn = false;
        fall.park();
      }
    },
    state() {
      const m = main.state();
      const f = fall.state();
      return {
        ...m,
        fall: f.fall,
        firehose: {
          connected: f.connected, connecting: f.connecting, since: f.since, joined: f.joined, acked: f.acked, refused: f.refused,
          lastMsgAt: f.lastMsgAt, retryAt: f.retryAt, failures: f.failures, lastError: f.lastError,
          messages: f.messages, bytes: f.bytes, frames: f.frames, connects: f.connects, reconnects: f.reconnects, shed: f.shed.wf,
        },
      };
    },
    fallMeta: () => fall.fallMeta(),
    fallDump: () => fall.fallDump(),
    fallRestore: (saved) => fall.fallRestore(saved),
    fallNewsDump: () => (typeof fall.fallNewsDump === "function" ? fall.fallNewsDump() : null),
    fallNewsRestore: (saved) => (typeof fall.fallNewsRestore === "function" ? fall.fallNewsRestore(saved) : false),
    fallAlerts: (max) => (typeof fall.fallAlerts === "function" ? fall.fallAlerts(max) : null),
  };
}

export function createCompositeUpstream({ rest, socket, held, now = () => Date.now() }) {
  const ORDER = ["px", "mk", "gx", "fl", "nw"];
  let plan = null;
  let handlers = null;
  const memo = { pxMeta: null, pxFull: null, cursor: null };

  const restPlan = {
    get topics() {
      const at = now();
      const out = new Set();
      for (const k of plan.topics) if (!socket.covered(k, at)) out.add(k);
      return out;
    },
    ready: () => plan.ready(),
    session: () => plan.session(),
    phase: () => plan.phase(),
    names: () => plan.names(),
    focus: () => plan.focus(),
    gex: () => plan.gex(),
    base: () => plan.base(),
    stage: (t) => plan.stage(t),
  };

  const absorbPx = (f) => {
    const items = Array.isArray(f.items) ? f.items.map((it) => {
      if (!Array.isArray(it) || typeof it[0] !== "string") return it;
      const row = mergePxRow(it, held.get(it[0]));
      held.set(it[0], row);
      return row;
    }) : f.items;
    memo.pxMeta = f.meta;
    memo.pxFull = f.full;
    return { ...f, items };
  };

  const restHandlers = {
    onFrame: (f) => {
      let out = f;
      if (f.k === "px") out = absorbPx(f);
      else if (f.k === "fl" && f.meta && typeof f.meta.cursor === "string") memo.cursor = f.meta.cursor;
      handlers.onFrame(out);
    },
    onError: (e) => handlers.onError(e),
  };

  const socketHandlers = {
    onFrame: (f) => {
      let out = f;
      if (f.k === "px") out = { ...f, meta: { ...(memo.pxMeta || {}), ...f.meta }, full: memo.pxFull || f.full };
      else if (f.k === "fl" && memo.cursor) out = { ...f, meta: { ...f.meta, cursor: memo.cursor } };
      handlers.onFrame(out);
    },
    onError: (e) => handlers.onError(e),
  };

  return {
    kind: "socket",
    start(p, h) {
      plan = p;
      handlers = h;
      held.clear();
      memo.pxMeta = null;
      memo.pxFull = null;
      memo.cursor = null;
      rest.start(restPlan, restHandlers);
      socket.start(p, socketHandlers);
    },
    stop() {
      socket.stop();
      rest.stop();
      held.clear();
      plan = null;
      handlers = null;
    },
    park() {
      socket.park();
    },
    covered: (k, at) => socket.covered(k, at),
    fallDump: () => (typeof socket.fallDump === "function" ? socket.fallDump() : null),
    fallRestore: (saved) => (typeof socket.fallRestore === "function" ? socket.fallRestore(saved) : false),
    fallNewsDump: () => (typeof socket.fallNewsDump === "function" ? socket.fallNewsDump() : null),
    fallNewsRestore: (saved) => (typeof socket.fallNewsRestore === "function" ? socket.fallNewsRestore(saved) : false),
    fallAlerts: (max) => (typeof socket.fallAlerts === "function" ? socket.fallAlerts(max) : null),
    async tick(at) {
      await socket.tick(at);
      await rest.tick(at);
    },
    paused: (at) => rest.paused(at),
    state() {
      const r = rest.state();
      const s = socket.state();
      const at = now();
      const wake = socket.wakeAt(at);
      const topics = {};
      for (const k of ORDER) {
        const t = r.topics[k];
        const covers = socket.covered(k, at);
        const due = covers ? socket.silenceAt(k) : t.due;
        topics[k] = { due: Math.min(due, wake), inflight: t.inflight, fails: t.fails, via: covers ? "socket" : "rest" };
      }
      return { ...r, topics, socket: s };
    },
  };
}

const CLOCK_SQL = "SELECT * FROM flows_clock WHERE id = 1";

export const RT_BOARDS_SQL =
  "SELECT id, json_extract(payload, '$.sessionDate') AS session, " +
  "(SELECT json_group_array(json_array(json_extract(r.value, '$.t'), json_extract(r.value, '$.s'), json_extract(r.value, '$.px'))) " +
  "FROM json_each(payload, '$.rows') AS r) AS rows " +
  "FROM flows_payload WHERE id IN ('board:long', 'board:short', 'board:watch') AND json_valid(payload)";

const parseJson = (text, fallback) => {
  if (typeof text !== "string") return fallback;
  try { const v = JSON.parse(text); return v === null || v === undefined ? fallback : v; } catch { return fallback; }
};

export async function loadRosterFromD1(env) {
  if (!env || !env.DB) return null;
  const res = await env.DB.batch([env.DB.prepare(CLOCK_SQL), env.DB.prepare(RT_BOARDS_SQL), env.DB.prepare(FOCUS_NIGHTLY_SQL)]);
  const first = (r) => (r && Array.isArray(r.results) && r.results[0] ? r.results[0] : null);
  const boards = { long: null, short: null, watch: null };
  for (const row of res[1] && Array.isArray(res[1].results) ? res[1].results : []) {
    const side = typeof row.id === "string" ? row.id.slice("board:".length) : "";
    if (!Object.hasOwn(boards, side)) continue;
    const list = parseJson(row.rows, []);
    boards[side] = {
      sessionDate: typeof row.session === "string" ? row.session : null,
      rows: Array.isArray(list) ? list.map((x) => (Array.isArray(x) ? { t: x[0], s: x[1], px: x[2] } : null)).filter(Boolean) : [],
    };
  }
  const f = first(res[2]);
  const focus = f ? { groups: parseJson(f.groups, null), sessionDate: typeof f.session === "string" ? f.session : null, closes: parseJson(f.closes, {}) } : null;
  return { clock: normalizeClock(first(res[0])), boards, focus };
}

export const RT_FALL_SQL =
  "SELECT json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.t') AS t, " +
  "json_extract(payload, '$.cols.ed') AS ed, json_extract(payload, '$.cols.mcap') AS mcap, json_extract(payload, '$.units') AS units, " +
  "json_extract(payload, '$.cols.sig') AS sig, json_extract(payload, '$.cols.iv30') AS iv30, json_extract(payload, '$.cols.ivp') AS ivp " +
  "FROM flows_payload WHERE id = 'universe' AND json_valid(payload)";

export const FALL_CONTEXT_MS = 30 * 60 * 1000;

export async function loadFallContextFromD1(env) {
  if (!env || !env.DB) return null;
  const row = await env.DB.prepare(RT_FALL_SQL).first();
  if (!row) return null;
  return fallContextOf({ session: row.session, t: parseJson(row.t, null), ed: parseJson(row.ed, null), mcap: parseJson(row.mcap, null), units: parseJson(row.units, null), sig: parseJson(row.sig, null), iv30: parseJson(row.iv30, null), ivp: parseJson(row.ivp, null) });
}

const within = (promise, ms) => {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), ms); }),
  ]);
};

function newTopic(k) {
  return {
    k, state: createTopicState(k), hasData: false, readAt: null, vendorAt: null, meta: {}, full: {},
    frames: 0, bytes: 0, lastFrameAt: null, lastOkAt: null, lastError: null, fails: 0, polls: 0, demandAt: null,
    lag: createLagStats(), rowLag: createLagStats(), rowsHeld: 0,
    rtt: createLagStats(), itemLag: createLagStats(), emptyFrames: 0,
    time: { demandedMs: 0, liveMs: 0, vendorLagMs: 0, oursMs: 0 },
  };
}

const VENDOR_REASONS = new Set(["vendor-lag", "vendor-skew", "vendor-unstamped"]);

const heldCount = (k, s) => (Array.isArray(s.ring) ? s.ring.length : s.rows.size);

const blankNoteStats = () => ({ asked: 0, model: 0, rule: 0, failed: 0 });

export class RtHub {
  constructor({ env, now, host, loadRoster = loadRosterFromD1, loadFallContext = loadFallContextFromD1, noteFall = null, pushFetch = null, random = Math.random, log = null, upstreamFactory } = {}) {
    if (typeof upstreamFactory !== "function") throw new Error("an upstream factory is required");
    this.env = env || {};
    this.pushFetch = typeof pushFetch === "function" ? pushFetch : (url, init) => fetch(url, init);
    this.push = {
      vapid: null, subs: null, loading: null, sent: new Map(), queue: [], busy: false, tokens: new Map(), testAt: new Map(), last: null,
      stats: { messages: 0, sent: 0, gone: 0, limited: 0, retry: 0, refused: 0, failed: 0, capped: 0, lost: 0 },
    };
    this.cfg = hubConfig(this.env);
    this.now = typeof now === "function" ? now : rtClock(this.env);
    this.host = host;
    this.loadRoster = loadRoster;
    this.loadFallContext = loadFallContext;
    this.store = host && host.store && typeof host.store.get === "function" && typeof host.store.put === "function" ? host.store : null;
    this.keepUntil = -Infinity;
    this.keepTopics = new Set();
    this.fallCtx = null;
    this.fallCtxAt = -Infinity;
    this.fallCtxLoading = null;
    this.noteFall = typeof noteFall === "function" ? noteFall : null;
    this.fallNotes = new Map();
    this.fallNoteSession = null;
    this.fallNoteBusy = false;
    this.fallNoteStats = blankNoteStats();
    this.redact = createRedactor(this.cfg.secrets);
    this.log = typeof log === "function" ? log : (entry) => console.error(JSON.stringify(entry));
    this.budget = createBudget({ perMinute: Math.max(1, Math.round(this.cfg.callsPerMinute / this.cfg.scale)) });
    this.upstream = upstreamFactory({ cfg: this.cfg, now: this.now, random, budget: this.budget });
    const hub = this;
    this.plan = {
      get topics() { return hub.demanded; },
      ready: () => !!this.roster && !!this.session,
      session: () => this.session,
      phase: () => (this.phase ? this.phase.phase : null),
      names: () => this.pxNames(),
      focus: () => this.focus.slice(0, SOCKET_LIMITS.pxMax),
      prices: () => this.priceNames(),
      gex: () => ({ names: this.gxNames.slice() }),
      trades: () => ({ names: this.trNames.slice() }),
      flows: () => ({ names: this.nfNames.slice() }),
      strikes: () => ({ names: this.gsNames.slice() }),
      fallContext: () => this.fallCtx,
      fallEarly: () => this.fallEarlyOn === true,
      base: () => this.base,
      stage: (t) => (this.roster ? this.roster.stage.get(t) || null : null),
    };
    this.socks = new WeakMap();
    this.closing = new WeakSet();
    this.counter = createCounter();
    this.logged = new Map();
    this.running = false;
    this.ep = 0;
    this.lastSnapAt = -Infinity;
    this.snapAt = Object.create(null);
    this.snapFocus = Object.create(null);
    this.roster = null;
    this.rosterAt = 0;
    this.rosterDueAt = 0;
    this.rosterError = null;
    this.clock = null;
    this.waiters = [];
    this.resetRun();
  }

  resetRun() {
    this.topics = Object.fromEntries(RT_TOPIC_KEYS.map((k) => [k, newTopic(k)]));
    this.counter.reset();
    this.session = null;
    this.base = null;
    this.gxNames = [];
    this.trNames = [];
    this.nfNames = [];
    this.gsNames = [];
    this.demanded = new Set();
    this.namesKey = null;
    this.degraded = null;
    this.forceThrottle = false;
    this.closedKey = null;
    this.lastBroadcastAt = 0;
    this.startedAt = 0;
    this.focus = [];
    this.socketCount = 0;
    this.phase = null;
    this.acctAt = null;
    this.unobservedMs = 0;
    this.haltsSince = null;
    this.fallSavedAt = -Infinity;
    this.fallNewsRev = null;
    this.fallRestoredFor = null;
    this.fallEarlyOn = false;
  }

  logOnce(key, raw) {
    const t = Date.now();
    if (t - (this.logged.get(key) || 0) < 60000) return;
    this.logged.set(key, t);
    if (this.logged.size > 32) this.logged.delete(this.logged.keys().next().value);
    const { message, error, ...fields } = raw;
    const entry = failureEntry("error", message, fields, error);
    this.log(this.redact.deep(entry));
  }

  attachment(ws) {
    try {
      const a = ws.deserializeAttachment();
      return a && typeof a === "object" ? a : {};
    } catch {
      return {};
    }
  }

  sockState(ws) {
    let st = this.socks.get(ws);
    if (!st) {
      const a = this.attachment(ws);
      st = {
        u: typeof a.u === "string" ? a.u : "", exp: Number(a.exp) || 0,
        topics: new Set(Array.isArray(a.k) ? a.k.filter((k) => RT_TOPIC_KEYS.includes(k)) : RT_DEFAULT_TOPICS),
        f: typeof a.f === "string" ? a.f : null, uep: Number.isSafeInteger(a.uep) ? a.uep : null,
        have: new Set(), lastRs: Object.create(null), burst: [],
      };
      this.socks.set(ws, st);
    }
    return st;
  }

  liveSockets() {
    let list = [];
    try { list = this.host.sockets(); } catch { list = []; }
    return list.filter((ws) => !this.closing.has(ws) && (ws.readyState === undefined || ws.readyState === 1));
  }

  demand(now) {
    return this.liveSockets().length > 0 || now - this.lastSnapAt < RT_LIMITS.snapLingerMs * this.cfg.scale || now < this.keepUntil;
  }

  keep(ks, ms, now = this.now()) {
    const topics = (Array.isArray(ks) ? ks : []).filter((k) => FALL_KEEP.topics.includes(k));
    if (!topics.length || fallMode(this.env) === "off" || fallWatch(this.env) !== "always") return { kept: false, until: null };
    const span = Number.isFinite(ms) ? Math.min(Math.max(0, ms), FALL_KEEP.maxMs) : FALL_KEEP.ms;
    this.keepTopics = new Set(topics);
    this.keepUntil = now + span * this.cfg.scale;
    return { kept: true, until: this.keepUntil };
  }

  fallLive(now) {
    return fallMode(this.env) !== "off" && fallRegular(now, this.clock);
  }

  ensureFallContext(now) {
    if (this.fallCtxLoading || now - this.fallCtxAt < FALL_CONTEXT_MS * this.cfg.scale) return;
    this.fallCtxAt = now;
    this.fallCtxLoading = within(this.loadFallContext(this.env), 3000)
      .then((ctx) => { if (ctx && ctx.names instanceof Map) this.fallCtx = ctx; })
      .catch(() => { this.fallCtxAt = now - FALL_CONTEXT_MS * this.cfg.scale + 60000 * this.cfg.scale; this.logOnce("fall-context", { message: "rt fall context failed" }); })
      .finally(() => { this.fallCtxLoading = null; });
  }

  async restoreFall(session) {
    if (!this.store || typeof session !== "string" || this.fallRestoredFor === session) return false;
    this.fallRestoredFor = session;
    let saved = null;
    let heard = null;
    try {
      [saved, heard] = await within(Promise.all([this.store.get(FALL_STORE.prefix + session), this.store.get(FALL_STORE.news + session)]), 1500);
    } catch { this.logOnce("fall-restore", { message: "rt fall restore failed" }); return false; }
    if (heard && heard.session === session && typeof this.upstream.fallNewsRestore === "function") this.upstream.fallNewsRestore(heard.news);
    if (!saved || saved.session !== session || !Array.isArray(saved.rows)) return false;
    const t = this.topics.wf;
    const out = mergeTopic("wf", t.state, { items: saved.rows, meta: {}, vendorAt: null });
    if (typeof this.upstream.fallRestore === "function") this.upstream.fallRestore(saved.book);
    t.hasData = true;
    this.takeFallNotes(session, saved.notes, saved.noteStats);
    t.meta = this.withFallNotes(saved.meta && typeof saved.meta === "object" ? { ...saved.meta, restored: true } : { restored: true });
    t.readAt = Number.isFinite(saved.at) ? saved.at : null;
    t.rowsHeld = heldCount("wf", t.state);
    if (out.rows.length > 0) this.resync(["wf"], "restored");
    this.deriveAlerts();
    return out.rows.length > 0;
  }

  deriveAlerts() {
    const src = this.topics.wf;
    const t = this.topics.wn;
    if (!t || !src.meta || !realDay(src.meta.session)) return false;
    const session = src.meta.session;
    const meta = { session, rule: typeof src.meta.rule === "string" ? src.meta.rule : null, restored: src.meta.restored === true };
    if (this.alertSession !== session) {
      const had = t.hasData;
      this.alertSession = session;
      t.state = createTopicState("wn");
      if (had) {
        t.meta = meta;
        t.rowsHeld = 0;
        this.resync(["wn"], "session");
      }
    }
    const out = mergeTopic("wn", t.state, { items: alertsOf(src.meta, this.fallNoteSession === session ? this.fallNotes : null), meta: {}, vendorAt: null });
    if (out.rows.length > 0 && !meta.restored) this.pushQueue(out.rows, session);
    const first = !t.hasData;
    t.hasData = true;
    t.readAt = this.now();
    t.meta = meta;
    t.rowsHeld = heldCount("wn", t.state);
    if (out.rows.length > 0 || first) this.emit("wn", out.rows);
    return out.rows.length > 0;
  }

  noteSession(session) {
    if (this.fallNoteSession === session) return;
    this.fallNoteSession = session;
    this.fallNotes = new Map();
    this.fallNoteStats = blankNoteStats();
  }

  takeFallNotes(session, notes, stats) {
    if (!realDay(session)) return;
    this.noteSession(session);
    for (const n of Array.isArray(notes) ? notes : []) {
      if (!validNote(n)) continue;
      const held = this.fallNotes.get(n.ck);
      if (!held || n.at > held.at) this.fallNotes.set(n.ck, n);
    }
    if (stats && typeof stats === "object") {
      for (const k of Object.keys(this.fallNoteStats)) {
        const v = stats[k];
        if (Number.isSafeInteger(v) && v > this.fallNoteStats[k]) this.fallNoteStats[k] = v;
      }
    }
    if (this.fallNoteStats.asked < this.fallNotes.size) this.fallNoteStats.asked = this.fallNotes.size;
  }

  withFallNotes(meta) {
    if (!meta || typeof meta !== "object") return meta;
    if (this.fallNoteSession === null || meta.session !== this.fallNoteSession || this.fallNotes.size === 0) {
      if (!("notes" in meta)) return meta;
      const { notes, ...rest } = meta;
      return rest;
    }
    return { ...meta, notes: notesSent(this.fallNotes.values()) };
  }

  async fallDay() {
    const phase = phaseAt(this.now(), this.clock);
    const t = this.topics.wf;
    if (!t.hasData && phase) await this.restoreFall(phase.session || phase.lastClosed || null);
    const meta = t.meta;
    if (!t.hasData || !meta || !realDay(meta.session)) return { v: 1, session: null };
    const got = typeof this.upstream.fallAlerts === "function" ? this.upstream.fallAlerts(FALL_LIMITS.clustersMax) : null;
    const whole = !!(got && got.session === meta.session && Array.isArray(got.rows));
    const notes = this.fallNoteSession === meta.session && this.fallNotes instanceof Map ? [...this.fallNotes.values()] : [];
    return {
      v: 1, session: meta.session, rule: typeof meta.rule === "string" ? meta.rule : null, funnel: meta.funnel || null, levels: meta.levels || null,
      alerts: whole ? got.rows : Array.isArray(meta.alerts) ? meta.alerts : [], whole, notes,
    };
  }

  pumpFallNotes(now) {
    const t = this.topics.wf;
    if (this.fallNoteBusy || !this.running || !t.hasData || !t.meta || !Array.isArray(t.meta.clusters)) return false;
    const session = t.meta.session;
    if (!realDay(session) || fallMode(this.env) === "off" || noteMode(this.env) === "off" || !fallRegular(now, this.clock)) return false;
    this.noteSession(session);
    const left = FALL_NOTE.dayMax - this.fallNoteStats.asked;
    let pick = null;
    for (const c of t.meta.clusters) {
      if (!c || typeof c.ck !== "string" || !noteDue(c, this.fallNotes.get(c.ck), { dayLeft: left })) continue;
      if (!pick || c.s > pick.s || (c.s === pick.s && c.pc > pick.pc)) pick = c;
    }
    if (!pick) return false;
    const prev = this.fallNotes.get(pick.ck) || null;
    const facts = noteFacts(pick, t.state.ring, { ctx: this.fallCtx, session, again: prev !== null });
    if (!facts) return false;
    this.fallNoteBusy = true;
    this.fallNoteStats.asked++;
    const ask = this.noteFall ? Promise.resolve().then(() => this.noteFall(facts)) : Promise.resolve(null);
    within(ask, FALL_NOTE.timeoutMs * this.cfg.scale)
      .then((said) => said, () => { this.fallNoteStats.failed++; this.logOnce("fall-note", { message: "rt fall note failed" }); return null; })
      .then((said) => {
        if (this.fallNoteSession !== session) return;
        const note = noteOf(facts, said, this.now(), prev);
        this.fallNoteStats[note.by]++;
        this.fallNotes.set(note.ck, note);
        if (!this.running || !t.meta || t.meta.session !== session) return;
        t.meta = this.withFallNotes(t.meta);
        this.emit("wf", []);
        this.deriveAlerts();
      })
      .catch(() => this.logOnce("fall-note", { message: "rt fall note failed" }))
      .finally(() => { this.fallNoteBusy = false; });
    return true;
  }

  pushOn() {
    return pushMode(this.env) !== "off" && fallMode(this.env) !== "off" && !!this.store;
  }

  isOwner(u) {
    return typeof u === "string" && u.length > 0 && rtIsOwner(rtSwitches(this.env), u);
  }

  pushLoad() {
    if (this.push.vapid && Array.isArray(this.push.subs)) return Promise.resolve(true);
    if (!this.store) return Promise.resolve(false);
    if (!this.push.loading) {
      this.push.loading = (async () => {
        let vapid = await vapidOf(await this.store.get(PUSH_STORE.key));
        if (!vapid) {
          const made = await makeVapid();
          await this.store.put(PUSH_STORE.key, made);
          vapid = await vapidOf(made);
        }
        const subs = await this.store.get(PUSH_STORE.subs);
        this.push.subs = (Array.isArray(subs) ? subs : []).filter((x) => x && typeof x.u === "string" && !subscriptionOf(x).error);
        this.push.vapid = vapid;
        return !!vapid;
      })()
        .catch(() => { this.logOnce("push-load", { message: "rt push state unreadable" }); return false; })
        .finally(() => { this.push.loading = null; });
    }
    return this.push.loading;
  }

  async pushSentFor(session) {
    if (this.push.sent.has(session)) return this.push.sent.get(session);
    let list;
    try { list = await this.store.get(PUSH_STORE.sent + session); } catch { return null; }
    const set = new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string") : []);
    this.push.sent = new Map([[session, set]]);
    return set;
  }

  pushQueue(rows, session) {
    if (!this.pushOn()) return;
    for (const row of rows) if (row && typeof row.id === "string") this.push.queue.push({ session, row });
    const cap = PUSH.perSession * 4;
    if (this.push.queue.length > cap) this.push.queue.splice(0, this.push.queue.length - cap);
  }

  pumpPush(now) {
    if (this.push.busy || !this.push.queue.length) return false;
    if (!this.pushOn() || !fallRegular(now, this.clock)) {
      this.push.queue = [];
      return false;
    }
    const items = this.push.queue.splice(0);
    const session = items[items.length - 1].session;
    const rows = items.filter((x) => x.session === session).map((x) => x.row);
    this.push.busy = true;
    this.pushSend(session, rows, now)
      .catch(() => this.logOnce("push-send", { message: "rt push failed" }))
      .finally(() => { this.push.busy = false; });
    return true;
  }

  async pushSend(session, rows, now) {
    if (!(await this.pushLoad())) {
      this.push.stats.lost += rows.length;
      return;
    }
    const sent = await this.pushSentFor(session);
    if (!sent) {
      this.push.stats.lost += rows.length;
      this.logOnce("push-sent", { message: "rt push sent list unreadable" });
      return;
    }
    const { pick, capped } = pushPick(rows, { sent, now });
    this.push.stats.capped += capped;
    if (!pick.length) return;
    for (const r of pick) sent.add(r.id);
    try {
      await this.store.put(PUSH_STORE.sent + session, [...sent].slice(-PUSH.sentMax));
    } catch {
      this.push.stats.lost += pick.length;
      this.logOnce("push-sent", { message: "rt push sent list not saved" });
      return;
    }
    const message = pushMessage(pick);
    if (!message) return;
    this.push.stats.messages++;
    await this.pushDeliver(message, (u) => pushOpen(this.env, this.isOwner(u)), now);
  }

  async pushDeliver(message, allowed, now) {
    const subs = (this.push.subs || []).filter((x) => allowed(x.u));
    const verdicts = await Promise.all(subs.map(async (x) => {
      let status = null;
      try {
        const req = await pushRequest(x, message, this.push.vapid, { now, cache: this.push.tokens });
        const res = await within(Promise.resolve().then(() => this.pushFetch(req.url, { ...req.init, signal: AbortSignal.timeout(PUSH.timeoutMs) })), PUSH.timeoutMs + 500);
        status = res && Number.isInteger(res.status) ? res.status : null;
      } catch {
        status = null;
      }
      return { endpoint: x.endpoint, verdict: pushVerdict(status) };
    }));
    for (const v of verdicts) this.push.stats[v.verdict]++;
    const gone = new Set(verdicts.filter((v) => v.verdict === "gone").map((v) => v.endpoint));
    if (gone.size) {
      this.push.subs = this.push.subs.filter((x) => !gone.has(x.endpoint));
      try { await this.store.put(PUSH_STORE.subs, this.push.subs); } catch { this.logOnce("push-subs", { message: "rt push subscriptions not saved" }); }
    }
    const tally = {};
    for (const v of verdicts) tally[v.verdict] = (tally[v.verdict] || 0) + 1;
    this.push.last = { at: now, n: verdicts.length, tally };
    return tally;
  }

  async pushRoute(request, path, u, now = this.now()) {
    const fail = (status, code, message, headers = {}) => jsonResponse({ error: { code, message } }, status, headers);
    if (!u || !pushOpen(this.env, this.isOwner(u)) || !this.store) return fail(404, "push_off", "Not found");
    if (!(await this.pushLoad())) return fail(503, "push_unavailable", "Notifications cannot be read right now");
    const mine = () => this.push.subs.filter((x) => x.u === u).length;
    const save = async (next) => {
      await this.store.put(PUSH_STORE.subs, next);
      this.push.subs = next;
    };
    const body = async () => {
      try { return await request.json(); } catch { return null; }
    };
    if (path === "/push" && request.method === "GET") return jsonResponse({ v: PUSH.v, mode: pushMode(this.env), key: this.push.vapid.pub, n: mine() });
    if (path === "/push" && request.method === "POST") {
      const sub = subscriptionOf(await body());
      if (sub.error || !(await subscriptionCheck(sub))) return fail(400, "invalid_subscription", "Send the browser's push subscription");
      const others = this.push.subs.filter((x) => x.endpoint !== sub.endpoint);
      const own = [...others.filter((x) => x.u === u), { u, ...sub, at: now }].slice(-PUSH.subsPerMember);
      try { await save([...others.filter((x) => x.u !== u), ...own].slice(-PUSH.subsMax)); } catch { return fail(503, "push_unavailable", "Notifications cannot be saved right now"); }
      return jsonResponse({ ok: true, n: mine() });
    }
    if (path === "/push" && request.method === "DELETE") {
      const b = await body();
      const endpoint = b && typeof b.endpoint === "string" ? b.endpoint : "";
      try { await save(this.push.subs.filter((x) => !(x.u === u && x.endpoint === endpoint))); } catch { return fail(503, "push_unavailable", "Notifications cannot be saved right now"); }
      return jsonResponse({ ok: true, n: mine() });
    }
    if (path === "/push/test" && request.method === "POST") {
      const last = this.push.testAt.get(u);
      if (Number.isFinite(last) && now - last < PUSH.testEveryMs) {
        return fail(429, "rate_limited", "Too many requests; try again shortly.", { "Retry-After": String(Math.ceil((last + PUSH.testEveryMs - now) / 1000)) });
      }
      this.push.testAt.set(u, now);
      const tally = await this.pushDeliver(pushTestMessage(now), (x) => x === u, now);
      return jsonResponse({ ok: true, tally });
    }
    return fail(405, "method_not_allowed", "Method not allowed", { Allow: path === "/push" ? "GET, POST, DELETE" : "POST" });
  }

  fallFor(now) {
    if (this.topics.wf.hasData) return;
    const phase = phaseAt(now, this.clock);
    const day = phase ? phase.session || phase.lastClosed || null : null;
    this.restoreFall(day).catch(() => this.logOnce("fall-restore", { message: "rt fall restore failed" }));
  }

  saveFall(now) {
    if (!this.store || !this.topics.wf.hasData || now - this.fallSavedAt < FALL_STORE.saveMs * this.cfg.scale) return;
    const book = typeof this.upstream.fallDump === "function" ? this.upstream.fallDump() : null;
    if (!book || typeof book.session !== "string") return;
    this.fallSavedAt = now;
    const t = this.topics.wf;
    const mine = this.fallNoteSession === book.session;
    const value = { v: 1, session: book.session, at: now, meta: t.meta, book, rows: t.state.ring.slice(-FALL_LIMITS.rowsMax),
      notes: mine ? [...this.fallNotes.values()] : [], noteStats: mine ? { ...this.fallNoteStats } : blankNoteStats() };
    const news = typeof this.upstream.fallNewsDump === "function" ? this.upstream.fallNewsDump() : null;
    const newsDue = !!news && news.rev !== this.fallNewsRev;
    Promise.resolve()
      .then(() => this.store.put(FALL_STORE.prefix + book.session, value))
      .then(() => (newsDue ? this.store.put(FALL_STORE.news + book.session, { v: 1, session: book.session, at: now, news }).then(() => { this.fallNewsRev = news.rev; }) : null))
      .then(() => this.store.get(FALL_STORE.index))
      .then((list) => {
        const days = (Array.isArray(list) ? list : []).filter((d) => typeof d === "string" && d !== book.session);
        days.push(book.session);
        days.sort();
        const gone = days.splice(0, Math.max(0, days.length - FALL_STORE.keep));
        const drops = typeof this.store.delete === "function" ? gone.flatMap((d) => [this.store.delete(FALL_STORE.prefix + d), this.store.delete(FALL_STORE.news + d), this.store.delete(PUSH_STORE.sent + d)]) : [];
        return Promise.all([this.store.put(FALL_STORE.index, days), ...drops]);
      })
      .catch(() => this.logOnce("fall-save", { message: "rt fall save failed" }));
  }

  send(ws, text) {
    try {
      ws.send(text);
      return true;
    } catch {
      this.closing.add(ws);
      return false;
    }
  }

  closeSocket(ws, code, reason) {
    this.closing.add(ws);
    try { ws.close(code, reason); } catch { return; }
  }

  bye(ws, code, reason) {
    const now = this.now();
    this.send(ws, JSON.stringify(ctlFrame("bye", { ep: this.ep || now, at: now, meta: { reason, code } })));
    this.closeSocket(ws, code, reason);
  }

  start(now, { notify = null } = {}) {
    this.upstream.stop();
    this.resetRun();
    this.ep = Math.max(now, this.ep + 1);
    this.running = true;
    this.startedAt = now;
    this.lastBroadcastAt = now;
    this.haltsSince = now;
    this.topics.ht.hasData = true;
    this.topics.ht.meta = { since: new Date(now).toISOString(), dropped: 0 };
    for (const ws of this.liveSockets()) this.sockState(ws).have.clear();
    this.upstream.start(this.plan, { onFrame: (up) => this.onUpstream(up), onError: (err) => this.onError(err) });
    if (notify) this.broadcastCtl("resync", { reason: notify, k: RT_TOPIC_KEYS.slice() });
  }

  stop() {
    this.upstream.stop();
    this.running = false;
    this.resetRun();
    const waiting = this.waiters.splice(0);
    for (const w of waiting) w.done();
  }

  shutdown(code, reason) {
    for (const ws of this.liveSockets()) this.bye(ws, code, reason);
    this.stop();
  }

  pxNames() {
    const names = this.roster ? this.roster.names.slice() : [];
    for (const f of this.focus) if (!names.includes(f)) names.push(f);
    return names;
  }

  rosterOrder() {
    if (!this.roster) return [];
    return [...((this.roster.focus && this.roster.focus.names) || []), ...(this.roster.ranked || []), ...(this.roster.names || [])];
  }

  namesFirst(first, max) {
    const out = [];
    const seen = new Set();
    for (const t of [...first, ...this.rosterOrder()]) {
      if (out.length >= max) break;
      if (typeof t !== "string" || seen.has(t) || !TICKER_RE.test(t)) continue;
      seen.add(t);
      out.push(t);
    }
    return out;
  }

  priceNames() {
    return this.namesFirst(this.focus, SOCKET_LIMITS.pxMax);
  }

  onError(err) {
    const t = this.topics[err.k];
    if (!t) return;
    t.fails++;
    t.lastError = { at: err.at, code: err.code, status: err.status ?? null, throttled: err.throttled === true };
    if (err.throttled === true) this.forceThrottle = true;
    if (err.code === "internal") this.logOnce("poll:" + err.k, { message: "rt poll failed", k: err.k, error: err.message || null });
  }

  onUpstream(up) {
    const t = this.topics[up.k];
    if (!t || !this.running) return;
    const at = up.readAt;
    if (up.answered === false) {
      this.onError({ k: up.k, at, code: "unanswered", status: null });
      return;
    }
    const out = mergeTopic(up.k, t.state, up);
    t.polls++;
    t.hasData = true;
    t.readAt = at;
    t.vendorAt = out.vendorAt;
    t.meta = up.k === "ht" ? { ...out.meta, since: new Date(this.haltsSince ?? at).toISOString() } : up.k === "wf" ? this.withFallNotes(out.meta) : out.meta;
    t.full = out.full;
    t.lastOkAt = at;
    t.fails = 0;
    t.rowsHeld = heldCount(up.k, t.state);
    if (out.vendorAt !== null && RT_TOPICS[up.k].stamp === "rows") t.lag.add(at - out.vendorAt);
    if (Number.isFinite(up.ms)) t.rtt.add(up.ms);
    if ((up.k === "fl" || up.k === "nw") && t.polls > 1) {
      let newest = NaN;
      for (const r of out.rows) {
        const stamp = up.k === "nw" ? r.createdAtMs : r.ts;
        if (Number.isFinite(stamp) && !(stamp <= newest)) newest = stamp;
      }
      if (Number.isFinite(newest)) t.itemLag.add(at - newest);
    }
    if (up.k === "px") for (const r of out.rows) if (r[1] !== null) t.rowLag.add(at - r[1]);
    this.emit(up.k, out.rows);
    if (up.k === "wf") this.deriveAlerts();
    if (this.waiters.length) for (const w of this.waiters.slice()) w.check();
  }

  haltsOn() {
    return eventRiskHalts(this.env);
  }

  haltsFresh(now) {
    const phase = this.phase || phaseAt(now, this.clock);
    if (!inSession(phase)) return socketOnlyStream("ht", this.session, "closed", "market-closed");
    const covered = typeof this.upstream.covered === "function" && this.upstream.covered("ht", now);
    if (!covered) return socketOnlyStream("ht", this.session);
    return streamEntry({ k: "ht", readAt: now, session: this.session, now, clock: this.clock, updatedAt: this.topics.ht.readAt });
  }

  printsFresh(now, k = "tr") {
    const phase = this.phase || phaseAt(now, this.clock);
    if (!inSession(phase)) return socketOnlyStream(k, this.session, "closed", "market-closed");
    const covered = typeof this.upstream.covered === "function" && this.upstream.covered(k, now);
    if (!covered) return socketOnlyStream(k, this.session);
    return streamEntry({ k, readAt: now, session: this.session, now, clock: this.clock, updatedAt: this.topics[k].readAt });
  }

  freshOf(k, now) {
    const t = this.topics[k];
    if (k === "wn") return { ...this.freshOf("wf", now), klass: RT_TOPICS.wn.klass };
    if (k === "ht") return this.haltsFresh(now);
    if (k === "wf" && !fallRegular(now, this.clock)) return socketOnlyStream("wf", this.session, "closed", "market-closed");
    if (k === "tr" || k === "nf" || k === "gs" || k === "wf") return this.printsFresh(now, k);
    if (!t.hasData) return pendingStream(k);
    return streamEntry({ k, readAt: t.readAt, vendorAt: t.vendorAt, session: this.session, now, clock: this.clock, updatedAt: t.readAt });
  }

  snapshotFrame(k, now, f = null) {
    const t = this.topics[k];
    const sq = this.counter.peek(k);
    if (!t.hasData) {
      const shut = (k === "wf" || k === "wn") && !fallRegular(now, this.clock);
      return frame(k, { ep: this.ep, sq, at: now, snap: true, fresh: shut ? socketOnlyStream(k, this.session, "closed", "market-closed") : pendingStream(k), meta: { cold: true }, rows: [] });
    }
    const meta = { ...t.meta, ...t.full };
    if (RT_ROW_FIELDS[k]) meta.cols = RT_ROW_FIELDS[k];
    return frame(k, { ep: this.ep, sq, at: now, snap: true, fresh: this.freshOf(k, now), meta, rows: rowsForName(k, snapshotRows(k, t.state, t.readAt), f) });
  }

  emit(k, rows) {
    const t = this.topics[k];
    const now = this.now();
    const sq = this.counter.next(k);
    if (rows.length === 0) t.emptyFrames++;
    const base = { ep: this.ep, sq, at: now, fresh: this.freshOf(k, now), meta: t.meta };
    const named = RT_PER_NAME.includes(k);
    const deltas = new Map();
    const snaps = new Map();
    const deltaOf = (f) => {
      const key = named ? f : "*";
      let text = deltas.get(key);
      if (text === undefined) {
        text = JSON.stringify(frame(k, { ...base, rows: rowsForName(k, rows, f) }));
        deltas.set(key, text);
      }
      return text;
    };
    if (!named) deltaOf(null);
    let sent = 0;
    for (const ws of this.liveSockets()) {
      const st = this.sockState(ws);
      if (!st.topics.has(k)) continue;
      if (st.have.has(k)) this.send(ws, deltaOf(st.f));
      else {
        const key = named ? st.f : "*";
        let snap = snaps.get(key);
        if (snap === undefined) {
          snap = JSON.stringify(this.snapshotFrame(k, now, st.f));
          snaps.set(key, snap);
        }
        this.send(ws, snap);
        st.have.add(k);
      }
      sent++;
    }
    t.frames++;
    for (const text of deltas.values()) t.bytes += text.length;
    t.lastFrameAt = now;
    if (sent) this.lastBroadcastAt = now;
  }

  broadcastCtl(t, meta, only = null) {
    const now = this.now();
    const text = JSON.stringify(ctlFrame(t, { ep: this.ep || now, at: now, meta }));
    let sent = 0;
    for (const ws of this.liveSockets()) {
      if (only && !only(this.sockState(ws))) continue;
      if (this.send(ws, text)) sent++;
    }
    if (sent) this.lastBroadcastAt = now;
    return sent;
  }

  resync(ks, reason) {
    const now = this.now();
    this.broadcastCtl("resync", { reason, k: ks });
    const texts = new Map();
    for (const k of ks) {
      if (!this.topics[k].hasData) continue;
      this.counter.next(k);
      texts.set(k, new Map());
    }
    const textOf = (k, f) => {
      const byName = texts.get(k);
      const key = RT_PER_NAME.includes(k) ? f : "*";
      let text = byName.get(key);
      if (text === undefined) {
        text = JSON.stringify(this.snapshotFrame(k, now, f));
        byName.set(key, text);
      }
      return text;
    };
    for (const ws of this.liveSockets()) {
      const st = this.sockState(ws);
      for (const k of texts.keys()) {
        if (!st.topics.has(k)) continue;
        this.send(ws, textOf(k, st.f));
        st.have.add(k);
      }
    }
  }

  helloFor(ws, st, now) {
    const frames = [];
    for (const k of st.topics) {
      frames.push(this.snapshotFrame(k, now, st.f));
      if (this.topics[k].hasData) st.have.add(k);
    }
    const phase = this.phase || phaseAt(now, this.clock);
    return ctlFrame("hello", {
      ep: this.ep, at: now,
      meta: {
        transport: "ws", upstream: this.upstream.kind, mode: this.cfg.mode, audience: this.cfg.audience,
        topics: Array.from(st.topics), hbS: RT_LIMITS.hbMs / 1000, cold: Array.from(st.topics).some((k) => !this.topics[k].hasData),
        phase: phase ? phase.phase : null, session: this.session || (phase && phase.session) || null, f: st.f,
      },
      rows: frames,
    });
  }

  admit(ws, { u, exp, uep = null, topics = RT_DEFAULT_TOPICS, f = null }) {
    const now = this.now();
    if (this.cfg.mode !== "on") { this.bye(ws, RT_CLOSE.off, "rt-off"); return false; }
    const others = this.liveSockets().filter((x) => x !== ws);
    const mine = others.filter((x) => this.sockState(x).u === u).length;
    if (mine >= this.cfg.userCap) { this.bye(ws, RT_CLOSE.cap, "connection-cap"); return false; }
    if (others.length >= RT_LIMITS.sockets) { this.bye(ws, RT_CLOSE.full, "hub-full"); return false; }
    const st = {
      u, exp, uep: Number.isSafeInteger(uep) ? uep : null,
      topics: new Set(topics.filter((k) => RT_TOPIC_KEYS.includes(k))), f: f && TICKER_RE.test(f) ? f : null,
      have: new Set(), lastRs: Object.create(null), burst: [],
    };
    this.socks.set(ws, st);
    this.persist(ws, st);
    if (!this.running) this.start(now);
    this.send(ws, JSON.stringify(this.helloFor(ws, st, now)));
    if (st.topics.has("wf") || st.topics.has("wn")) this.fallFor(now);
    const phase = phaseAt(now, this.clock);
    if (!inSession(phase)) {
      this.closedKey = closedKeyOf(closedInfo(phase));
      this.send(ws, JSON.stringify(this.closedFrame(phase, now)));
    }
    return true;
  }

  closedFrame(phase, now) {
    return ctlFrame("closed", { ep: this.ep || now, at: now, meta: closedInfo(phase) });
  }

  persist(ws, st) {
    try { ws.serializeAttachment({ u: st.u, exp: st.exp, uep: st.uep, k: Array.from(st.topics), f: st.f }); } catch { return; }
  }

  onMessage(ws, data) {
    const st = this.sockState(ws);
    const now = this.now();
    st.burst = st.burst.filter((x) => now - x < RT_LIMITS.messageWindowMs * this.cfg.scale);
    st.burst.push(now);
    if (st.burst.length > RT_LIMITS.messageBurst) { this.closeSocket(ws, RT_CLOSE.policy, "rate"); return; }
    const p = parseClientMessage(data);
    if (!p.ok) { this.closeSocket(ws, RT_CLOSE.tooBig, p.why); return; }
    const m = p.msg;
    if (m.t === "sub") {
      const before = st.topics;
      const was = st.f;
      st.topics = new Set(m.k);
      if (m.f !== undefined) st.f = m.f;
      for (const k of Array.from(st.have)) if (!st.topics.has(k)) st.have.delete(k);
      this.persist(ws, st);
      if ((st.topics.has("wf") && !before.has("wf")) || (st.topics.has("wn") && !before.has("wn"))) this.fallFor(now);
      for (const k of st.topics) {
        if (before.has(k) && st.have.has(k) && !(RT_PER_NAME.includes(k) && st.f !== was)) continue;
        this.send(ws, JSON.stringify(this.snapshotFrame(k, now, st.f)));
        if (this.topics[k].hasData) st.have.add(k);
      }
      return;
    }
    if (m.t === "p") {
      for (const [k, n] of Object.entries(m.sq)) {
        if (st.topics.has(k) && this.topics[k].hasData && this.counter.peek(k) - n > RT_LIMITS.laggardFrames) {
          this.bye(ws, RT_CLOSE.laggard, "laggard");
          return;
        }
      }
      return;
    }
    if (!st.topics.has(m.k)) return;
    if (now - (st.lastRs[m.k] || 0) < RT_LIMITS.rsMinGapMs * this.cfg.scale) return;
    st.lastRs[m.k] = now;
    this.send(ws, JSON.stringify(this.snapshotFrame(m.k, now, st.f)));
    if (this.topics[m.k].hasData) st.have.add(m.k);
  }

  onClose(ws) {
    this.closing.add(ws);
    this.socks.delete(ws);
  }

  sweep(now) {
    const real = Date.now();
    const list = this.liveSockets();
    const focus = [];
    const gx = [];
    const tr = [];
    const nf = [];
    const gs = [];
    const want = new Set();
    let n = 0;
    for (const ws of list) {
      const st = this.sockState(ws);
      if (st.exp && st.exp <= real) { this.bye(ws, RT_CLOSE.expired, "session-expired"); continue; }
      n++;
      for (const k of st.topics) want.add(k);
      if (st.f) {
        focus.push(st.f);
        if (st.topics.has("gx")) gx.push(st.f);
        if (st.topics.has("tr")) tr.push(st.f);
        if (st.topics.has("nf")) nf.push(st.f);
        if (st.topics.has("gs")) gs.push(st.f);
      }
    }
    const linger = RT_LIMITS.snapLingerMs * this.cfg.scale;
    for (const k of RT_TOPIC_KEYS) if (now - (this.snapAt[k] ?? -Infinity) < linger) want.add(k);
    if (now < this.keepUntil) for (const k of this.keepTopics) want.add(k);
    for (const t of Object.keys(this.snapFocus)) {
      if (now - this.snapFocus[t] < linger) focus.push(t);
      else delete this.snapFocus[t];
    }
    this.socketCount = n;
    this.focus = pickFocus(focus);
    this.gxNames = pickFocus(gx).slice(0, GX_NAMES);
    if (!this.gxNames.length) want.delete("gx");
    this.trNames = pickFocus(tr).slice(0, PRINTS_LIMITS.namesMax);
    if (!this.trNames.length) want.delete("tr");
    this.nfNames = want.has("nf") ? this.namesFirst(pickFocus(nf), NETFLOW_LIMITS.namesMax) : [];
    if (!this.nfNames.length) want.delete("nf");
    keepNames(this.topics.tr.state, this.trNames);
    keepNames(this.topics.nf.state, this.nfNames);
    this.gsNames = pickFocus(gs).slice(0, GAMMA_LIMITS.namesMax);
    if (!this.gsNames.length) want.delete("gs");
    keepGammaNames(this.topics.gs.state, this.gsNames);
    if (!this.haltsOn()) want.delete("ht");
    if (want.has("wn")) want.add("wf");
    this.fallEarlyOn = want.has("wf") && fallMode(this.env) !== "off" && fallEarly(now, this.clock);
    if (!this.fallLive(now)) want.delete("wf");
    this.setDemand(want, now);
    return n;
  }

  setDemand(want, now) {
    const prev = this.demanded;
    this.demanded = new Set(RT_TOPIC_KEYS.filter((k) => want.has(k)));
    for (const k of RT_TOPIC_KEYS) {
      const t = this.topics[k];
      if (this.demanded.has(k) === prev.has(k)) continue;
      t.fails = 0;
      t.lastError = null;
      if (this.demanded.has(k)) { t.demandAt = now; continue; }
      if (this.degraded) {
        this.degraded.k = this.degraded.k.filter((x) => x !== k);
        this.degraded.all = this.degraded.all.filter((x) => x !== k);
      }
    }
  }

  memberEpochOf(u) {
    const member = memberOf(readMembers(this.env && this.env.FLOWS_CREDENTIALS), u);
    return member ? member.epoch : 0;
  }

  revalidateMembers() {
    const members = readMembers(this.env && this.env.FLOWS_CREDENTIALS);
    const real = Date.now();
    let closed = 0;
    for (const ws of this.liveSockets()) {
      const st = this.sockState(ws);
      if (st.uep === null) continue;
      const member = memberOf(members, st.u);
      if (member && memberActive(member, real) && member.epoch === st.uep) continue;
      this.bye(ws, RT_CLOSE.expired, "member-revoked");
      closed++;
    }
    return closed;
  }

  async ensureRoster(now) {
    if (this.roster && now < this.rosterDueAt) return;
    this.rosterAt = now;
    try { this.revalidateMembers(); } catch { this.logOnce("members", { message: "rt member check failed" }); }
    let timer = null;
    try {
      const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("roster timeout")), 3000); });
      const r = await Promise.race([this.loadRoster(this.env, now), timeout]);
      this.applyRoster(r || { clock: null, boards: {}, focus: null });
      this.rosterError = null;
      this.rosterDueAt = now + RT_LIMITS.rosterMs;
    } catch (error) {
      this.rosterError = { at: now, message: this.redact(String(error && error.message ? error.message : error)).slice(0, 120) };
      if (!this.roster) this.applyRoster({ clock: null, boards: {}, focus: null });
      this.rosterDueAt = this.now() + RT_LIMITS.rosterRetryMs * this.cfg.scale;
      this.logOnce("roster", { message: "rt roster read failed", error: this.rosterError.message });
    } finally {
      clearTimeout(timer);
    }
  }

  applyRoster(r) {
    const rows = (b) => (b && Array.isArray(b.rows) ? b.rows : []);
    const b = r.boards || {};
    this.roster = rosterPlan({
      long: rows(b.long), short: rows(b.short), watch: rows(b.watch),
      focusPayload: r.focus && Array.isArray(r.focus.groups) ? { groups: r.focus.groups } : null,
    });
    this.sources = nightlySources({ boards: b, focus: r.focus || null });
    this.clock = r.clock || null;
    this.base = null;
  }

  refreshNames() {
    const names = this.pxNames();
    const key = names.join(",");
    if (key === this.namesKey) return;
    this.namesKey = key;
    setPxNames(this.topics.px.state, names);
  }

  refreshSession(session) {
    if (!this.roster) return;
    if (!this.base) this.base = priorCloseBase(this.sources || [], session, this.clock);
  }

  reasonFor(t, now) {
    if (this.forceThrottle || this.upstream.paused(now) || (t.fails > 0 && t.lastError && t.lastError.throttled)) return "vendor-throttled";
    return t.fails > 0 && t.lastError ? t.lastError.code : "vendor-error";
  }

  evaluate(now) {
    const down = [];
    let reason = null;
    for (const k of this.demanded) {
      if (RT_SOCKET_ONLY.includes(k)) continue;
      const t = this.topics[k];
      const limit = Math.max(3 * rtCadenceMs(k, this.phase ? this.phase.phase : null), RT_LIMITS.degradeAfterMs) * this.cfg.scale;
      const since = Math.max(t.lastOkAt ?? this.startedAt, t.demandAt ?? -Infinity);
      const held = now - since > limit || this.degraded !== null;
      const bad = this.forceThrottle || (t.fails > 0 && held) || (this.upstream.paused(now) && held);
      if (bad) {
        down.push(k);
        reason = reason || this.reasonFor(t, now);
      }
    }
    this.forceThrottle = false;
    const cur = this.degraded;
    if (down.length) {
      this.degraded = {
        since: cur ? cur.since : now, reason: cur ? cur.reason : reason, k: down,
        all: Array.from(new Set([...(cur ? cur.all : []), ...down])),
      };
      if (!cur || cur.reason !== reason) {
        this.degraded.reason = reason;
        const retry = this.upstream.state().pausedUntil;
        this.broadcastCtl("degraded", {
          reason, k: RT_TOPIC_KEYS.filter((k) => this.demanded.has(k) && (down.includes(k) || this.topics[k].fails > 0)), since: new Date(this.degraded.since).toISOString(),
          retryAt: retry && retry > now ? new Date(retry).toISOString() : null,
        });
      }
    } else if (cur) {
      this.degraded = null;
      this.resync(RT_TOPIC_KEYS.filter((k) => cur.all.includes(k)), "recovered");
    }
  }

  beat(now, closed) {
    const gap = (closed ? RT_LIMITS.closedHbMs : RT_LIMITS.hbMs) * this.cfg.scale;
    if (now - this.lastBroadcastAt < gap) return;
    const topics = {};
    for (const k of this.demanded) {
      const t = this.topics[k];
      topics[k] = {
        sq: this.counter.peek(k), readAt: t.readAt, lagMs: t.vendorAt !== null && t.readAt !== null ? t.readAt - t.vendorAt : null,
        fresh: t.hasData ? this.freshOf(k, now) : pendingStream(k),
      };
    }
    const sent = this.broadcastCtl("hb", {
      upstream: closed ? "closed" : this.degraded ? "down" : "up", phase: this.phase ? this.phase.phase : null,
      sockets: this.socketCount, degraded: this.degraded ? { reason: this.degraded.reason, k: this.degraded.k } : null, topics,
    });
    if (!sent) this.lastBroadcastAt = now;
  }

  async tick() {
    const cfg = this.cfg;
    const scale = cfg.scale;
    const t0 = this.now();
    if (cfg.mode !== "on") { this.shutdown(RT_CLOSE.off, "rt-off"); return null; }
    this.sweep(t0);
    if (!this.demand(t0)) { this.stop(); return null; }
    if (!this.running) {
      this.start(t0, { notify: this.socketCount > 0 ? "restart" : null });
      this.sweep(t0);
    }
    await this.ensureRoster(t0);
    const now = this.now();
    const phase = phaseAt(now, this.clock);
    this.phase = phase;
    if (!inSession(phase)) {
      this.acctAt = null;
      if (typeof this.upstream.park === "function") this.upstream.park();
      const info = closedInfo(phase);
      const key = closedKeyOf(info);
      if (this.closedKey !== key) {
        this.closedKey = key;
        this.broadcastCtl("closed", info);
      }
      this.beat(now, true);
      const toOpen = phase && Number.isFinite(phase.endsAt) ? Math.max(1000, phase.endsAt - now) : RT_LIMITS.closedTickMs;
      return Math.min(RT_LIMITS.closedTickMs * scale, toOpen);
    }
    this.closedKey = null;
    const session = phase.session;
    if (this.session && this.session !== session) this.start(now, { notify: this.socketCount > 0 ? "session" : null });
    this.session = session;
    this.refreshSession(session);
    this.refreshNames();
    if (this.demanded.has("wf")) {
      this.ensureFallContext(now);
      await this.restoreFall(session);
    }
    await this.upstream.tick(now);
    const end = this.now();
    this.pumpFallNotes(end);
    this.pumpPush(end);
    this.saveFall(end);
    if (!this.demand(end)) { this.stop(); return null; }
    this.evaluate(end);
    this.account(end);
    this.beat(end, false);
    return this.untilNext(end);
  }

  account(now) {
    const last = this.acctAt;
    this.acctAt = now;
    if (last === null) return;
    const dt = now - last;
    if (dt <= 0) return;
    if (dt > 3 * RT_LIMITS.alarmMaxMs * this.cfg.scale) { this.unobservedMs += dt; return; }
    for (const k of this.demanded) {
      if (RT_SOCKET_ONLY.includes(k)) continue;
      const t = this.topics[k];
      const span = Math.min(dt, now - Math.max(last, t.demandAt ?? last));
      if (!(span > 0)) continue;
      const e = t.hasData ? this.freshOf(k, now) : pendingStream(k);
      t.time.demandedMs += span;
      if (e.state === "live") t.time.liveMs += span;
      else if (VENDOR_REASONS.has(e.reason)) t.time.vendorLagMs += span;
      else t.time.oursMs += span;
    }
  }

  untilNext(now) {
    const scale = this.cfg.scale;
    const floor = RT_LIMITS.alarmMinMs * scale;
    const ceiling = RT_LIMITS.alarmMaxMs * scale;
    let wait = ceiling;
    const beatIn = this.lastBroadcastAt + RT_LIMITS.hbMs * scale - now;
    if (beatIn < wait) wait = beatIn;
    const up = this.upstream.state();
    if (up && up.topics) {
      const barrier = up.pausedUntil && up.pausedUntil > now ? up.pausedUntil : 0;
      for (const k of this.demanded) {
        const t = up.topics[k];
        if (!t || t.inflight || !Number.isFinite(t.due)) continue;
        const dueIn = Math.max(t.due, barrier) - now;
        if (dueIn < wait) wait = dueIn;
      }
    } else if (RT_LIMITS.tickMs * scale < wait) wait = RT_LIMITS.tickMs * scale;
    return Math.min(ceiling, Math.max(floor, wait));
  }

  waitData(ks, ms) {
    const need = () => ks.every((k) => this.topics[k].hasData);
    if (need()) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(), ms);
      const w = { check: () => { if (need()) finish(); }, done: () => finish() };
      const finish = () => {
        clearTimeout(timer);
        const i = this.waiters.indexOf(w);
        if (i >= 0) this.waiters.splice(i, 1);
        resolve();
      };
      this.waiters.push(w);
    });
  }

  async snap(ks, f = null) {
    const now = this.now();
    this.lastSnapAt = now;
    for (const k of ks) this.snapAt[k] = now;
    if (typeof f === "string" && TICKER_RE.test(f) && (f in this.snapFocus || Object.keys(this.snapFocus).length < RT_LIMITS.focusMax)) this.snapFocus[f] = now;
    if (!this.running) this.start(now);
    const phase = phaseAt(now, this.clock);
    const polled = ks.filter((k) => !RT_SOCKET_ONLY.includes(k) && (k !== "gx" || this.gxNames.length > 0));
    if ((ks.includes("wf") || ks.includes("wn")) && !this.topics.wf.hasData && phase) await this.restoreFall(phase.session || phase.lastClosed || null);
    if (inSession(phase) && polled.some((k) => !this.topics[k].hasData)) {
      this.host.wake(10);
      await this.waitData(polled, RT_LIMITS.snapWaitMs);
    } else this.host.wake(this.cfg.scale * RT_LIMITS.alarmMaxMs);
    const at = this.now();
    const frames = ks.map((k) => this.snapshotFrame(k, at, f));
    const current = phaseAt(at, this.clock);
    if (!inSession(current)) frames.push(this.closedFrame(current, at));
    if (this.degraded) {
      frames.push(ctlFrame("degraded", { ep: this.ep, at, meta: { reason: this.degraded.reason, k: this.degraded.k, since: new Date(this.degraded.since).toISOString() } }));
    }
    const worst = worstEntry(frames.filter((f) => f.fresh).map((f) => f.fresh));
    return { frames, headers: entryHeaders(worst, at, current), at };
  }

  userCounts() {
    const counts = {};
    for (const ws of this.liveSockets()) {
      const u = this.sockState(ws).u || "unknown";
      counts[u] = (counts[u] || 0) + 1;
    }
    return counts;
  }

  status() {
    const now = this.now();
    const up = this.upstream.state();
    const topics = {};
    const minute = this.budget.minute(now);
    const hour = this.budget.hour(now);
    for (const k of RT_TOPIC_KEYS) {
      const t = this.topics[k];
      topics[k] = {
        sq: this.counter.peek(k), demanded: this.demanded.has(k), hasData: t.hasData, held: t.rowsHeld, frames: t.frames, bytes: t.bytes,
        polls: t.polls, lastFrameAt: t.lastFrameAt, lastFrameAgeMs: t.lastFrameAt === null ? null : now - t.lastFrameAt,
        lastOkAt: t.lastOkAt, fails: t.fails, lastError: t.lastError,
        lagMs: t.lag.summary(), rowLagMs: k === "px" ? t.rowLag.summary() : null,
        rttMs: t.rtt.summary(), itemLagMs: k === "fl" || k === "nw" ? t.itemLag.summary() : null,
        emptyFrames: t.emptyFrames, time: { ...t.time },
        window: { klass: RT_TOPICS[k].klass, liveMs: (FRESH_CLASSES[RT_TOPICS[k].klass].liveS + RT_TOPICS[k].barS) * 1000,
          staleMs: (FRESH_CLASSES[RT_TOPICS[k].klass].staleS + RT_TOPICS[k].barS) * 1000 },
        calls: { minute: minute[k] ?? 0, hour: hour[k] ?? 0 },
        fresh: t.hasData ? this.freshOf(k, now) : pendingStream(k),
      };
    }
    const phase = phaseAt(now, this.clock);
    return this.redact.deep({
      running: this.running, ep: this.ep || null, startedAt: this.running ? this.startedAt : null, session: this.session, now,
      unobservedMs: this.unobservedMs,
      phase: phase ? { phase: phase.phase, trading: phase.trading, day: phase.day } : null,
      upstream: { kind: this.upstream.kind, asked: this.cfg.upstreamAsked, ...up },
      sockets: { n: this.liveSockets().length, byUser: this.userCounts(), userCap: this.cfg.userCap, max: RT_LIMITS.sockets },
      lastSnapAt: Number.isFinite(this.lastSnapAt) ? this.lastSnapAt : null,
      roster: {
        n: this.roster ? this.roster.names.length : 0, focus: this.focus, source: this.roster ? this.roster.focus.source : null,
        at: this.rosterAt || null, error: this.rosterError, gex: this.gxNames, trades: this.trNames, flows: this.nfNames, strikes: this.gsNames,
      },
      calls: { minuteTotal: this.budget.used(now), perMinute: this.budget.perMinute },
      degraded: this.degraded,
      fall: { early: this.fallEarlyOn, push: { mode: pushMode(this.env), subs: Array.isArray(this.push.subs) ? this.push.subs.length : null, queued: this.push.queue.length, last: this.push.last, ...this.push.stats }, notes: { ...this.fallNoteStats, held: this.fallNotes.size, busy: this.fallNoteBusy, session: this.fallNoteSession, by: this.noteFall ? "hook" : "rule", dayMax: FALL_NOTE.dayMax } },
      killSwitches: { FLOWS_RT_MODE: this.cfg.mode, FLOWS_RT_AUDIENCE: this.cfg.audience, FLOWS_RT_UPSTREAM: this.cfg.upstream },
      topics,
    });
  }
}

export function createHub({ fetchImpl, connect, timers, ...rest }) {
  return new RtHub({
    ...rest,
    upstreamFactory: (o) => {
      const restUp = createRestUpstream({ ...o, fetchImpl });
      if (o.cfg.upstream !== "socket") return restUp;
      const held = new Map();
      const main = createSocketUpstream({ cfg: o.cfg, connect, now: o.now, random: o.random, timers, held });
      const fall = createSocketUpstream({ cfg: o.cfg, connect, now: o.now, random: o.random, timers, held: new Map() });
      return createCompositeUpstream({ rest: restUp, socket: createSplitSocket(main, fall), held, now: o.now });
    },
  });
}

const jsonResponse = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
});

export class Pulse {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.armed = undefined;
    if (typeof WebSocketRequestResponsePair === "function") ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    this.hub = createHub({
      env,
      noteFall: typeof this.noteFall === "function" ? (facts) => this.noteFall(facts) : null,
      host: {
        sockets: () => ctx.getWebSockets(),
        wake: (ms) => this.arm(ms),
        store: {
          get: (key) => ctx.storage.get(key),
          put: (key, value) => ctx.storage.put(key, value),
          delete: (key) => ctx.storage.delete(key),
        },
      },
    });
    if (this.hub.liveSockets().length) this.arm(50);
  }

  async setAt(at) {
    for (let attempt = 0; ; attempt++) {
      try {
        await this.ctx.storage.setAlarm(at);
        this.armed = at;
        return true;
      } catch (error) {
        this.armed = undefined;
        this.hub.logOnce("alarm", { message: "rt alarm failed", error: this.hub.redact(String(error && error.message ? error.message : error)).slice(0, 120) });
        if (attempt) return false;
      }
    }
  }

  async arm(ms) {
    const at = Date.now() + Math.max(1, Math.round(ms));
    if (this.armed === undefined) {
      try {
        this.armed = await this.ctx.storage.getAlarm();
      } catch (error) {
        this.hub.logOnce("alarm", { message: "rt alarm failed", error: this.hub.redact(String(error && error.message ? error.message : error)).slice(0, 120) });
        return this.setAt(at);
      }
    }
    if (this.armed === null || this.armed > at) return this.setAt(at);
    return true;
  }

  async alarm() {
    this.armed = null;
    let delay = null;
    try {
      delay = await this.hub.tick();
    } catch (error) {
      this.hub.logOnce("tick", { message: "rt tick failed", error: this.hub.redact(String(error && error.message ? error.message : error)).slice(0, 160) });
      delay = this.hub.demand(this.hub.now()) ? 2000 : null;
    }
    if (delay === null) return;
    if (!(await this.arm(Math.max(25, delay)))) throw new Error("rt alarm not re-armed");
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (this.hub.cfg.mode !== "on") return jsonResponse({ error: { code: "rt_off", message: "Real-time rail is off" } }, 404);
    if (url.pathname === "/ws") return this.upgrade(request, url);
    if (url.pathname === "/snap") {
      const ks = (url.searchParams.get("k") || "").split(",").filter((k) => RT_TOPIC_KEYS.includes(k));
      const f = (url.searchParams.get("f") || "").trim().toUpperCase();
      const out = await this.hub.snap(ks.length ? Array.from(new Set(ks)) : RT_DEFAULT_TOPICS.slice(), TICKER_RE.test(f) ? f : null);
      return jsonResponse(out.frames, 200, out.headers);
    }
    if (url.pathname === "/status") return jsonResponse(this.hub.status());
    if (url.pathname === "/fallday") return jsonResponse(await this.hub.fallDay());
    if (url.pathname === "/push" || url.pathname === "/push/test") return this.hub.pushRoute(request, url.pathname, request.headers.get("X-RT-User") || "");
    if (url.pathname === "/keep") {
      if (request.method !== "POST") return jsonResponse({ error: { code: "method_not_allowed", message: "Method not allowed" } }, 405);
      const ks = (url.searchParams.get("k") || "").split(",").filter((k) => RT_TOPIC_KEYS.includes(k));
      const ms = Number(url.searchParams.get("ms"));
      const out = this.hub.keep(ks, Number.isFinite(ms) ? ms : null, this.hub.now());
      if (out.kept) this.arm(10);
      return jsonResponse(out);
    }
    return jsonResponse({ error: { code: "not_found", message: "Not found" } }, 404);
  }

  upgrade(request, url) {
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return jsonResponse({ error: { code: "upgrade_required", message: "Expected a WebSocket upgrade" } }, 426);
    }
    const u = request.headers.get("X-RT-User") || "";
    const exp = Number(request.headers.get("X-RT-Exp"));
    const sentUep = request.headers.get("X-RT-Uep");
    const uep = sentUep !== null && /^\d{1,9}$/.test(sentUep) ? Number(sentUep) : this.hub.memberEpochOf(u);
    if (!MEMBER_NAME.test(u) || !Number.isFinite(exp)) {
      return jsonResponse({ error: { code: "unauthorized", message: "Authentication required" } }, 401);
    }
    const asked = (url.searchParams.get("k") || "").split(",").filter((k) => RT_TOPIC_KEYS.includes(k));
    const f = (url.searchParams.get("f") || "").trim().toUpperCase();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, ["u:" + u]);
    const ok = this.hub.admit(server, {
      u, exp, uep, topics: asked.length ? Array.from(new Set(asked)) : RT_DEFAULT_TOPICS.slice(), f: TICKER_RE.test(f) ? f : null,
    });
    if (ok) this.arm(10);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    try {
      this.hub.onMessage(ws, message);
    } catch (error) {
      this.hub.logOnce("message", { message: "rt message failed", error: this.hub.redact(String(error && error.message ? error.message : error)).slice(0, 120) });
      try { ws.close(RT_CLOSE.policy, "error"); } catch { return; }
    }
  }

  webSocketClose(ws, code) {
    this.hub.onClose(ws);
    try { ws.close(code && code >= 1000 && code < 5000 && code !== 1005 && code !== 1006 ? code : 1000); } catch { this.hub.closing.add(ws); }
    this.release();
  }

  webSocketError(ws) {
    this.hub.onClose(ws);
    this.release();
  }

  release() {
    if (this.hub.demand(this.hub.now())) return;
    this.hub.stop();
    this.armed = undefined;
    this.ctx.storage.deleteAlarm().then(() => { this.armed = null; }, () => {});
  }
}
