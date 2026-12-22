import { PUSH, PUSH_STORE, PUSH_TOPICS, askPush, makeVapid, newsMessage, newsPick, pushMessage, pushMode, pushOpen, pushPick, pushRequest, pushTestMessage, pushVerdict, storedSub, subscriptionCheck, subscriptionOf, topicsOf, vapidOf } from "./flows-push.js";
import { fallMode, fallRegular } from "./flows-fall.js";
import { rtIsOwner, rtSwitches } from "./flows-rt.js";

const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
});

const bounded = (promise, ms) => {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), ms); }),
  ]);
};

const byNetwork = (url, init) => fetch(url, init);

export function createPushPost({ env = {}, store = () => null, clock = () => null, send = null, log = () => {} } = {}) {
  const deliver = typeof send === "function" ? send : byNetwork;
  const state = {
    vapid: null, subs: null, loading: null, sent: new Map(), queue: [], busy: false, tokens: new Map(), testAt: new Map(), last: null,
    stats: { messages: 0, sent: 0, gone: 0, limited: 0, retry: 0, refused: 0, failed: 0, capped: 0, lost: 0 },
  };
  const isOwner = (u) => typeof u === "string" && u.length > 0 && rtIsOwner(rtSwitches(env), u);
  const admitted = (u) => pushOpen(env, isOwner(u));
  const on = () => pushMode(env) !== "off" && fallMode(env) !== "off" && !!store();

  function load() {
    if (state.vapid && Array.isArray(state.subs)) return Promise.resolve(true);
    const db = store();
    if (!db) return Promise.resolve(false);
    if (!state.loading) {
      state.loading = (async () => {
        let vapid = await vapidOf(await db.get(PUSH_STORE.key));
        if (!vapid) {
          const made = await makeVapid();
          await db.put(PUSH_STORE.key, made);
          vapid = await vapidOf(made);
        }
        const subs = await db.get(PUSH_STORE.subs);
        state.subs = (Array.isArray(subs) ? subs : []).map(storedSub).filter(Boolean);
        state.vapid = vapid;
        return !!vapid;
      })()
        .catch(() => { log("push-load", { message: "rt push state unreadable" }); return false; })
        .finally(() => { state.loading = null; });
    }
    return state.loading;
  }

  async function sentFor(session) {
    if (state.sent.has(session)) return state.sent.get(session);
    let list;
    try { list = await store().get(PUSH_STORE.sent + session); } catch { return null; }
    const set = new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string") : []);
    state.sent = new Map([[session, set]]);
    return set;
  }

  function queue(rows, session) {
    if (!on()) return;
    for (const row of rows) if (row && typeof row.id === "string") state.queue.push({ session, row });
    const cap = PUSH.perSession * 4;
    if (state.queue.length > cap) state.queue.splice(0, state.queue.length - cap);
  }

  async function deliverAll(message, allowed, now, topic = 0) {
    const subs = (state.subs || []).filter((x) => allowed(x.u) && (topic === 0 || (x.k & topic) !== 0));
    const verdicts = await Promise.all(subs.map(async (x) => {
      let status = null;
      try {
        const req = await pushRequest(x, message, state.vapid, { now, cache: state.tokens });
        const res = await bounded(Promise.resolve().then(() => deliver(req.url, { ...req.init, signal: AbortSignal.timeout(PUSH.timeoutMs) })), PUSH.timeoutMs + 500);
        status = res && Number.isInteger(res.status) ? res.status : null;
      } catch {
        status = null;
      }
      return { endpoint: x.endpoint, verdict: pushVerdict(status), status };
    }));
    for (const v of verdicts) state.stats[v.verdict]++;
    const gone = new Set(verdicts.filter((v) => v.verdict === "gone").map((v) => v.endpoint));
    if (gone.size) {
      state.subs = state.subs.filter((x) => !gone.has(x.endpoint));
      try { await store().put(PUSH_STORE.subs, state.subs); } catch { log("push-subs", { message: "rt push subscriptions not saved" }); }
    }
    const tally = {};
    const codes = {};
    for (const v of verdicts) {
      tally[v.verdict] = (tally[v.verdict] || 0) + 1;
      const k = v.status === null ? "none" : String(v.status);
      codes[k] = (codes[k] || 0) + 1;
    }
    state.last = { at: now, n: verdicts.length, tally, codes };
    return tally;
  }

  async function sendRows(session, rows, now) {
    if (!(await load())) {
      state.stats.lost += rows.length;
      return;
    }
    if (!state.subs.some((x) => admitted(x.u) && (x.k & PUSH_TOPICS.fall) !== 0)) return;
    const kept = await sentFor(session);
    if (!kept) {
      state.stats.lost += rows.length;
      log("push-sent", { message: "rt push sent list unreadable" });
      return;
    }
    const { pick, capped } = pushPick(rows, { sent: kept, now });
    const news = newsPick(rows, { sent: kept, now });
    state.stats.capped += capped + news.capped;
    if (!pick.length && !news.pick.length) return;
    for (const r of pick) kept.add(r.id);
    for (const r of news.pick) kept.add(r.id + PUSH.newsKey);
    try {
      await store().put(PUSH_STORE.sent + session, [...kept].slice(-PUSH.sentMax));
    } catch {
      state.stats.lost += pick.length + news.pick.length;
      log("push-sent", { message: "rt push sent list not saved" });
      return;
    }
    for (const message of [pushMessage(pick), newsMessage(news.pick)]) {
      if (!message) continue;
      state.stats.messages++;
      await deliverAll(message, admitted, now, PUSH_TOPICS.fall);
    }
  }

  function pump(now) {
    if (state.busy || !state.queue.length) return false;
    if (!on() || !fallRegular(now, clock())) {
      state.queue = [];
      return false;
    }
    const items = state.queue.splice(0);
    const session = items[items.length - 1].session;
    const rows = items.filter((x) => x.session === session).map((x) => x.row);
    state.busy = true;
    sendRows(session, rows, now)
      .catch(() => log("push-send", { message: "rt push failed" }))
      .finally(() => { state.busy = false; });
    return true;
  }

  async function route(request, target, u, now) {
    const fail = (status, code, message, headers = {}) => reply({ error: { code, message } }, status, headers);
    const db = store();
    if (!u || !admitted(u) || !db) return fail(404, "push_off", "Not found");
    if (!(await load())) return fail(503, "push_unavailable", "Notifications cannot be read right now");
    const mine = () => state.subs.filter((x) => x.u === u).length;
    const asked = () => state.subs.filter((x) => x.u === u && (x.k & PUSH_TOPICS.asks) !== 0).length;
    const save = async (next) => {
      await db.put(PUSH_STORE.subs, next);
      state.subs = next;
    };
    const body = async () => {
      try { return await request.json(); } catch { return null; }
    };
    if (target === "/push" && request.method === "GET") return reply({ v: PUSH.v, mode: pushMode(env), key: state.vapid.pub, n: mine(), asks: asked() });
    if (target === "/push" && request.method === "POST") {
      const sent = await body(), sub = subscriptionOf(sent);
      if (sub.error || !(await subscriptionCheck(sub))) return fail(400, "invalid_subscription", "Send the browser's push subscription");
      const others = state.subs.filter((x) => x.endpoint !== sub.endpoint);
      const before = state.subs.find((x) => x.u === u && x.endpoint === sub.endpoint), topics = topicsOf(sent, before ? before.k : 0);
      if (topics === null) return fail(400, "invalid_subscription", "Send the browser's push subscription");
      const own = [...others.filter((x) => x.u === u), ...(topics ? [{ u, ...sub, at: now, k: topics }] : [])].slice(-PUSH.subsPerMember);
      try { await save([...others.filter((x) => x.u !== u), ...own].slice(-PUSH.subsMax)); } catch { return fail(503, "push_unavailable", "Notifications cannot be saved right now"); }
      return reply({ ok: true, n: mine() });
    }
    if (target === "/push" && request.method === "DELETE") {
      const b = await body();
      const endpoint = b && typeof b.endpoint === "string" ? b.endpoint : "";
      try { await save(state.subs.filter((x) => !(x.u === u && x.endpoint === endpoint))); } catch { return fail(503, "push_unavailable", "Notifications cannot be saved right now"); }
      return reply({ ok: true, n: mine() });
    }
    if (target === "/push/test" && request.method === "POST") {
      const last = state.testAt.get(u);
      if (Number.isFinite(last) && now - last < PUSH.testEveryMs) {
        return fail(429, "rate_limited", "Too many requests; try again shortly.", { "Retry-After": String(Math.ceil((last + PUSH.testEveryMs - now) / 1000)) });
      }
      state.testAt.set(u, now);
      const tally = await deliverAll(pushTestMessage(now), (x) => x === u, now);
      return reply({ ok: true, tally });
    }
    if (target === "/push/asks" && request.method === "POST") {
      const message = askPush(await body());
      if (!message) return fail(400, "invalid_asks", "Not a message about standing questions");
      state.stats.messages++;
      return reply({ ok: true, tally: await deliverAll({ ...message, ts: now }, (x) => x === u, now, PUSH_TOPICS.asks) });
    }
    return fail(405, "method_not_allowed", "Method not allowed", { Allow: target === "/push" ? "GET, POST, DELETE" : "POST" });
  }

  const status = () => ({ mode: pushMode(env), subs: Array.isArray(state.subs) ? state.subs.length : null, queued: state.queue.length, last: state.last, ...state.stats });

  return { state, on, load, queue, pump, route, status };
}
