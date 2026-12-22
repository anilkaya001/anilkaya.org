import { HttpError, json, readJSON } from "../http.js";
import { secretUsable } from "../../shared/flows-member-crypto.js";
import { STAND, STAND_WHY, isDay, lookedAsk, normalizeAsks, strangerIn, viewAsk } from "../../shared/flows-standing.js";

export const askTag = (version) => '"q' + version + '"';

const TAG_RE = /^"q(0|[1-9][0-9]{0,14})"$/;

export function askMatch(header) {
  if (header === null || header === undefined) return { state: "missing" };
  const match = TAG_RE.exec(String(header).trim());
  return match ? { state: "ok", version: Number(match[1]) } : { state: "invalid" };
}

const LOOK_TRIES = 3;

export function rowSession(asks, floor = null) {
  if (asks.some((x) => x.s === null)) return floor;
  const least = asks.reduce((a, x) => (a === null || x.s < a ? x.s : a), null);
  return least === null || (floor !== null && floor > least) ? floor : least;
}

export function flowsAskRows({ gate, book, store, flowsStore, pushReady = () => false, now = Date.now }) {
  const { openAsks, sealAsks, answersFor, settleAll } = book;
  const FLAG = "FLOWS_ASKS";

  const read = async (env, id) => {
    const held = await store.readAsks(env, id);
    if (held === undefined) throw HttpError.of("store_unreadable");
    return held;
  };

  const deviceOnly = (env, held) => (!secretUsable(env.MEMBER_STATE_KEY) ? "key_absent" : held.deviceOnly ? "member_choice" : null);

  const view = (env, id, { version, reason = null, settled = null, unreadable = false }) => json({
    member: id, mode: reason === null ? "server" : "device-only", reason, version, unreadable,
    max: STAND.asks, names: STAND.names, notify: reason === null && pushReady(env, id),
    asks: settled === null ? null : settled.map((x) => ({ ...viewAsk(x.ask, x.why), said: x.why === null ? null : STAND_WHY[x.why] })),
  }, 200, { ETag: askTag(version) });

  const stale = (row) => {
    const version = row ? row.version : 0;
    return HttpError.of("stale_version", undefined, { ETag: askTag(version) }, { version });
  };

  const settledFor = async (env, asks) => (asks.length ? settleAll(asks, await answersFor(env, flowsStore, asks)) : []);

  const list = async (ctx) => {
    const { env } = ctx;
    const id = await gate(ctx, { limiter: "MEMBER_STATE_READ", flag: FLAG, write: false });
    const held = await read(env, id), version = held.row ? held.row.version : 0, reason = deviceOnly(env, held);
    if (reason === "key_absent" || (reason !== null && held.row === null)) return view(env, id, { version, reason });
    const opened = await openAsks(env, held.row);
    return view(env, id, { version, reason, settled: await settledFor(env, opened.asks), unreadable: opened.unreadable });
  };

  const drop = async (ctx) => {
    const { env } = ctx;
    const id = await gate(ctx, { limiter: "MEMBER_STATE_WRITE", flag: FLAG, write: true });
    const removed = await store.removeAsks(env, id);
    if (removed === undefined) throw HttpError.of("store_unreadable");
    return json({ deleted: removed });
  };

  const put = async (ctx) => {
    const { request, env } = ctx;
    const id = await gate(ctx, { limiter: "MEMBER_STATE_WRITE", flag: FLAG, write: true });
    const precondition = askMatch(request.headers.get("If-Match"));
    if (precondition.state === "missing") throw HttpError.of("precondition_required");
    if (precondition.state === "invalid") throw HttpError.of("invalid_precondition");
    const { replaceUnreadable, ...body } = await readJSON(request);
    if ((replaceUnreadable !== undefined && typeof replaceUnreadable !== "boolean") || Object.keys(body).join(",") !== "asks") throw HttpError.of("invalid_asks");
    const held = await read(env, id);
    if (deviceOnly(env, held) !== null) throw HttpError.of("member_state_unavailable", "The server does not store your questions; they stay on this device");
    if ((held.row ? held.row.version : 0) !== precondition.version) throw stale(held.row);
    const opened = await openAsks(env, held.row);
    if (opened.unreadable && replaceUnreadable !== true) throw HttpError.of("unreadable_row");
    const checked = normalizeAsks(body.asks, opened.asks);
    if (!checked.ok) throw HttpError.of("invalid_asks", undefined, undefined, { why: checked.code, said: STAND_WHY[checked.code], at: checked.at, left: checked.left || [] });
    const world = checked.asks.length ? await answersFor(env, flowsStore, checked.asks) : null;
    const strange = world ? checked.asks.map((x) => (x.s === null ? strangerIn(x, world) : null)) : [], at = strange.findIndex((t) => t !== null);
    if (at >= 0) throw HttpError.of("invalid_asks", undefined, undefined, { why: "stranger", said: STAND_WHY.stranger, at, left: [strange[at]] });
    const settled = settleAll(checked.asks, world), asks = settled.map((x) => x.ask);
    const sealed = await sealAsks(env, id, precondition.version + 1, asks);
    const wrote = await store.putAsks(env, id, { expected: precondition.version, ...sealed, session: rowSession(asks), now: now() });
    if (wrote === undefined) throw HttpError.of("store_unreadable");
    if (!wrote.ok) throw stale(wrote.row);
    return view(env, id, { version: wrote.row.version, settled });
  };

  const looked = async (ctx) => {
    const { request, env } = ctx;
    const id = await gate(ctx, { limiter: "MEMBER_STATE_WRITE", flag: FLAG, write: true });
    const body = await readJSON(request);
    const one = Object.hasOwn(body, "q");
    if (Object.keys(body).sort().join(",") !== (one ? "q,session" : "session") || !isDay(body.session) || (one && (typeof body.q !== "string" || !body.q || body.q.length > STAND.rule))) throw HttpError.of("invalid_asks");
    let last = null;
    for (let left = LOOK_TRIES; left > 0; left--) {
      const held = await read(env, id), version = held.row ? held.row.version : 0, reason = deviceOnly(env, held);
      if (reason !== null || held.row === null) return view(env, id, { version, reason, settled: reason === null ? [] : null });
      const opened = await openAsks(env, held.row);
      if (opened.unreadable) return view(env, id, { version, settled: [], unreadable: true });
      const settled = (await settledFor(env, opened.asks)).map((x) => (one && x.ask.q !== body.q ? x : { ...x, ask: lookedAsk(x.ask, body.session) }));
      if (settled.every((x, i) => x.ask === opened.asks[i])) return view(env, id, { version, settled });
      const asks = settled.map((x) => x.ask);
      const wrote = await store.putAsks(env, id, { expected: version, ...(await sealAsks(env, id, version + 1, asks)), session: rowSession(asks, held.row.session), now: now() });
      if (wrote === undefined) throw HttpError.of("store_unreadable");
      if (wrote.ok) return view(env, id, { version: wrote.row.version, settled });
      last = wrote.row;
    }
    throw stale(last);
  };

  return [
    { id: "me.asks", path: "/api/me/asks", methods: ["GET", "PUT", "DELETE"], auth: "flows", handler: (ctx) => ({ GET: list, PUT: put, DELETE: drop })[ctx.request.method](ctx) },
    { id: "me.asks-looked", path: "/api/me/asks/looked", methods: ["POST"], auth: "flows", handler: looked },
  ];
}
