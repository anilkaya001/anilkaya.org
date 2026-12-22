import { HttpError, json, requireTicker, internalKey, edgeCache } from "../http.js";
import { projectionColumns, projectUniverse } from "../../shared/flows-cross.js";
import { relationsOf } from "../../shared/flows-relations.js";
import { quotesKey, quotesPrevKey } from "../../shared/flows-preclose.js";
import { quotesOf } from "../../shared/flows-quotes.js";
import { isRealDate } from "../../shared/flows-premium.js";
import { fixtureHost } from "../../shared/flows-fixture-names.js";
import { ownNow, splitNow } from "../../shared/flows-attrib.js";
import { sessionsBetween } from "../../shared/flows-calendar.js";
import { stripEr } from "../../shared/flows-er-strip.js";
import { TRAIL, trailBody, trailNames } from "../../shared/flows-political-trail.js";
import * as FLOWS_ASK from "../../shared/flows-ask.js";
import * as FLOWS_LIVE from "../../shared/flows-live-worker.js";

const PENDING = Object.freeze({ status: "pending" });
const PENDING_ROWS = Object.freeze({ status: "pending", rows: Object.freeze([]) });
const PENDING_SECTORS = Object.freeze({ status: "pending", sectors: Object.freeze([]) });
const PENDING_RECORD = Object.freeze({ status: "pending", horizons: Object.freeze([]), sessions: 0 });

const NIGHTLY = Object.freeze([
  ["market", "market", PENDING],
  ["events", "events", PENDING],
  ["scoretrack", "scoretrack", PENDING],
  ["meta", "meta", PENDING],
  ["political", "political", PENDING],
  ["unusual", "unusual", PENDING],
  ["movers", "movers", PENDING_ROWS],
  ["sectors", "sector:trix", PENDING_ROWS],
  ["sector-premium", "sector:premium", PENDING_SECTORS],
  ["universe", "universe", PENDING],
  ["universe-prev", "universe-prev", PENDING],
  ["universe-x", "universe-x", PENDING],
  ["regime", "regime", PENDING],
  ["ideas", "ideas", PENDING],
  ["focus", "focus", PENDING],
  ["roster", "roster", PENDING],
  ["record", "record", PENDING_RECORD],
  ["tide-daily", "tide-daily", PENDING],
]);

const OVERLAID = Object.freeze(["flowalerts", "pulse", "news"]);
const CARDS = Object.freeze(["card", "card-x", "hist"]);
const BOARD_SIDES = Object.freeze(["short", "watch"]);
const UNIVERSE_COLS_TTL_S = 300;
const RELATIONS_OF_TTL_S = 300;
export const SPLIT_LIVE_TTL_S = 60;
const QUOTES_OF_TTL_S = 300;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const TRAIL_TTL_S = 900;
export const TRAIL_ROW_CEILING = 1 + TRAIL.namesMax;
const parseObject = (text) => { try { const v = JSON.parse(text); return v && typeof v === "object" ? v : null; } catch { return null; } };

const row = (name, handler) => ({ id: "flows." + name, path: "/api/flows/" + name, methods: ["GET"], auth: "flows", handler });

export function flowsReadRows(deps) {
  const { readServed, readFlowsPayload, readWithOverlay, passthrough, recallLastGood, storeGone, absentKey, cardWithEngine,
    briefWithLive, briefFeedsAhead, nightlyFreshHeaders, splitEngineMark, positioningOpen = null, erClosed, pickCards = null, readLiveRows = null, judgedName = null } = deps;

  const strip = (stored, mark, keys) => {
    if (typeof stored.payload !== "string" || !stored.payload.includes(mark)) return stored;
    const body = parseObject(stored.payload);
    if (!body) return stored;
    for (const key of keys) delete body[key];
    return { ...stored, payload: JSON.stringify(body) };
  };

  const gated = (rc) => positioningOpen !== null && !positioningOpen(rc.env, rc.session);

  const trail = async (rc) => {
    const { env, ctx } = rc, shut = gated(rc), key = internalKey("political-trail", shut ? "v1-open" : "v1");
    const answer = (body, how, updatedAt) => new Response(body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Trail-Cache": how, "X-Payload-Updated": String(updatedAt || 0) } });
    const hit = await edgeCache.get(key);
    if (hit) return answer(hit.body, "hit", hit.headers.get("X-Payload-Updated"));
    const stored = await readServed(env, "political");
    if (stored === null) return json(PENDING);
    const payload = parseObject(stored.payload), names = trailNames(payload).rows.map((r) => r.t);
    const cards = names.length ? await pickCards(env, names.map((t) => "card:" + t), "congress") : new Map();
    if (cards === null) throw storeGone();
    const panels = new Map([...cards].map(([id, r]) => [id.slice(5), typeof r.part === "string" ? parseObject(r.part) : null]));
    const text = JSON.stringify(trailBody(payload, panels, { late: !shut }));
    const keep = edgeCache.put(key, new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + TRAIL_TTL_S, "X-Payload-Updated": String(stored.updatedAt || 0) } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
    else await keep;
    return answer(text, "miss", stored.updatedAt);
  };

  const political = async (rc) => {
    const part = rc.url.searchParams.get("part");
    if (part !== null) {
      if (part !== "trail" || pickCards === null) throw HttpError.of("invalid_part");
      return trail(rc);
    }
    const stored = await readServed(rc.env, "political");
    if (stored === null) return json(PENDING);
    return passthrough(gated(rc) ? strip(stored, '"late":', ["late", "unusual", "money", "held", "plan"]) : stored);
  };

  const nightly = (key, pending) => async ({ env }) => {
    const stored = await readServed(env, key);
    if (stored === null) return json(pending);
    return passthrough(stored);
  };

  const universeColumns = async ({ env, ctx, url }) => {
    const wanted = projectionColumns(url.searchParams.get("cols"));
    if (!wanted) throw HttpError.of("invalid_cols");
    const key = internalKey("universe-cols", wanted.join(","));
    const headersOf = (updatedAt, fresh) => ({
      "Content-Type": "application/json; charset=utf-8",
      "X-Payload-Updated": String(updatedAt || 0),
      ...nightlyFreshHeaders({ fresh }),
    });
    const hit = await edgeCache.get(key);
    if (hit) {
      const text = await hit.text().catch(() => "");
      const meta = parseObject(hit.headers.get("X-Nightly-Meta") || "");
      if (parseObject(text) && meta) return new Response(text, { status: 200, headers: headersOf(hit.headers.get("X-Payload-Updated"), meta) });
    }
    const stored = await readServed(env, "universe");
    if (stored === null) return json(PENDING);
    const universe = parseObject(stored.payload);
    if (!universe) return json({ status: "unreadable" });
    const text = JSON.stringify(projectUniverse(universe, wanted));
    const kept = new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "max-age=" + UNIVERSE_COLS_TTL_S, "X-Payload-Updated": String(stored.updatedAt || 0),
      "X-Nightly-Meta": JSON.stringify(stored.fresh || {}) } });
    const put = edgeCache.put(key, kept);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put);
    else await put;
    return new Response(text, { status: 200, headers: headersOf(stored.updatedAt, stored.fresh) });
  };

  const narrowed = async ({ env, ctx }, key, ttl, name, view, { instead = null, beside = null } = {}) => {
    const headersOf = (updatedAt, fresh) => ({
      "Content-Type": "application/json; charset=utf-8",
      "X-Payload-Updated": String(updatedAt || 0),
      ...nightlyFreshHeaders({ fresh }),
    });
    const hit = await edgeCache.get(key);
    if (hit) {
      const text = await hit.text().catch(() => "");
      const meta = parseObject(hit.headers.get("X-Nightly-Meta") || "");
      if (parseObject(text) && meta) return new Response(text, { status: 200, headers: headersOf(hit.headers.get("X-Payload-Updated"), meta) });
    }
    let [stored, live] = await Promise.all([readServed(env, name), beside === null ? null : beside(env)]);
    if (stored === null) return null;
    let payload = parseObject(stored.payload);
    if (!payload) return json(view(null, live));
    const earlier = instead === null ? null : instead(payload);
    if (earlier !== null) {
      const other = await readServed(env, earlier), body = other === null ? null : parseObject(other.payload);
      if (body && instead(body) === null) { stored = other; payload = body; }
    }
    const body = view(payload, live), text = JSON.stringify(body);
    const kept = new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "max-age=" + (typeof ttl === "function" ? ttl(body) : ttl), "X-Payload-Updated": String(stored.updatedAt || 0),
      "X-Nightly-Meta": JSON.stringify(stored.fresh || {}) } });
    const put = edgeCache.put(key, kept);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put);
    else await put;
    return new Response(text, { status: 200, headers: headersOf(stored.updatedAt, stored.fresh) });
  };

  const changesNow = async (env) => {
    if (typeof readLiveRows !== "function" || !env.DB) return null;
    const read = await readLiveRows(env.DB, ["live:changes"], Date.now()).catch(() => null), held = read && read.rows && read.rows[0];
    return held && typeof held.payload === "string" ? parseObject(held.payload) : null;
  };

  const daysOf = (payload, ticker) => {
    const d = payload.days;
    return d && d.named && typeof d.named === "object" ? { day: d.day, q: d.q, names: d.names, read: d.read, chance: d.chance, named: Object.keys(d.named).length, mine: Object.hasOwn(d.named, ticker) ? d.named[ticker] : null } : null;
  };

  const relations = async (rc) => {
    const { url } = rc, whole = url.searchParams.get("own") === "1";
    if (!whole && !url.searchParams.has("t")) return nightly("relations", PENDING)(rc);
    const ticker = whole ? null : requireTicker(url), said = whole ? {} : { ticker };
    const view = (p, live) => {
      if (!p) return { status: "unreadable", ...said };
      const elapsed = live && p.basis ? sessionsBetween(p.basis.to, live.session) : null;
      if (whole) return ownNow(p, live, elapsed) || { status: p.status === "ok" ? "unsplit" : p.status || "pending" };
      return { ...relationsOf(p, ticker), split: splitNow(p, ticker, live, elapsed), days: daysOf(p, ticker) };
    };
    const ttl = (body) => ((whole ? body.live : body.split && body.split.live) ? SPLIT_LIVE_TTL_S : RELATIONS_OF_TTL_S);
    return (await narrowed(rc, internalKey(whole ? "relations-own" : "relations-of", whole ? "all" : ticker), ttl, "relations", view, { beside: changesNow }))
      || json({ status: "pending", ...said });
  };

  const quotes = async (rc) => {
    const { url } = rc, ticker = requireTicker(url), expiry = url.searchParams.get("exp") || "", session = url.searchParams.get("session");
    if (!DAY.test(expiry) || !isRealDate(expiry)) throw HttpError.of("invalid_expiry");
    if (session !== null && (!DAY.test(session) || !isRealDate(session))) throw HttpError.of("invalid_session", "session must be YYYY-MM-DD");
    const view = (p) => (p ? quotesOf(p, { ticker, expiry, allowFixture: fixtureHost(url.hostname) }) : { status: "unreadable", ticker, expiry });
    const instead = (p) => (session === null || p.sessionDate === session ? null : quotesPrevKey(ticker));
    return (await narrowed(rc, internalKey("quotes-of", ticker + "/" + expiry + "/" + (session || "")), QUOTES_OF_TTL_S, quotesKey(ticker), view, { instead })) || json(quotesOf(null, { ticker, expiry }));
  };

  const overlaid = (name) => async ({ env, session }) => {
    const { stored, overlaid: live, failed } = await readWithOverlay(env, name, session);
    if (live) return live;
    if (failed) throw storeGone();
    if (stored === null) return json(name === "news" ? PENDING_ROWS : PENDING);
    return passthrough(stored);
  };

  const servedView = (key) => async ({ env }) => {
    const stored = await readServed(env, key);
    if (stored === null) return json(PENDING);
    let view;
    try {
      view = JSON.parse(stored.payload);
      delete view.state;
    } catch {
      throw storeGone();
    }
    return passthrough({ ...stored, payload: JSON.stringify(view) });
  };

  const board = async ({ request, env, url }) => {
    const raw = url.searchParams.get("side");
    const side = BOARD_SIDES.includes(raw) ? raw : "long";
    const trace = {};
    const stored = await readFlowsPayload(env, "board:" + side, trace);
    if (stored === null) {
      const kept = trace.failed ? await recallLastGood(request, url) : null;
      if (kept) return kept;
      return json(trace.failed
        ? { side, rows: [], generatedAt: null, status: "pending", reason: "read-failed" }
        : { side, rows: [], generatedAt: null, status: "pending" });
    }
    return passthrough(stored);
  };

  const withName = (stored, judge) => (judge === null || !stored.payload.startsWith('{"') ? stored : { ...stored, payload: '{"judge":' + JSON.stringify(judge) + "," + stored.payload.slice(1) });

  const beside = async (answer, judge) => {
    const body = judge === null || answer.status !== 200 ? null : await answer.clone().json();
    return body && body.status === "ok" ? new Response(JSON.stringify({ judge, ...body }), { status: 200, headers: answer.headers }) : answer;
  };

  const card = (kind) => async (rc) => {
    const { env, ctx, url, session } = rc;
    const ticker = requireTicker(url);
    const asked = kind === "card" && typeof judgedName === "function" ? judgedName(env, session, ticker) : null;
    let stored = await readServed(env, kind + ":" + ticker);
    const judge = asked === null ? null : await asked;
    if (stored === null) return beside(await absentKey(env, ctx, kind, ticker, session), judge);
    if (kind === "card-x" && gated(rc)) stored = strip(stored, '"ps":', ["ps"]);
    if (kind === "card-x" && typeof erClosed === "function" && erClosed(env, session)) stored = stripEr(stored);
    if (!stored.payload.includes(splitEngineMark)) return passthrough(withName(stored, judge));
    const trace = {};
    const merged = await cardWithEngine(env, ticker, stored, trace);
    if (trace.failed) throw storeGone();
    if (!merged.card) return passthrough(withName(stored, judge));
    return json(judge === null ? merged.card : { judge, ...merged.card }, 200, { "X-Payload-Updated": String(stored.updatedAt || 0) });
  };

  const brief = async ({ env }) => {
    const ahead = typeof briefFeedsAhead === "function" ? briefFeedsAhead(env) : null;
    const stored = await readServed(env, "brief");
    if (stored === null) {
      return json({ status: "pending", today: null, yesterday: null, next: null,
        facts: [], silences: { pending: [], unreadable: [], quiet: [], unavailable: [] } });
    }
    let index = null;
    try { index = JSON.parse(stored.payload); } catch { index = null; }
    if (!index || typeof index !== "object" || Array.isArray(index)) return passthrough(stored);
    const live = await briefWithLive(env, index, ahead);
    return json({ ...live.index, session: FLOWS_ASK.briefAge(live.index, new Date(), FLOWS_LIVE.memoizedClock()) }, 200,
      { "X-Payload-Updated": String(stored.updatedAt || 0), ...nightlyFreshHeaders(stored),
        ...(live.overlay ? { "X-Live-Overlay": live.overlay } : {}) });
  };

  return [
    row("board", board),
    row("calib", servedView("calib")),
    row("dispersion", servedView("dispersion")),
    row("relations", relations),
    row("quotes", quotes),
    ...NIGHTLY.map(([name, key, pending]) => {
      const plain = name === "political" ? political : nightly(key, pending);
      return row(name, name === "universe" ? (rc) => (rc.url.searchParams.has("cols") ? universeColumns(rc) : plain(rc)) : plain);
    }),
    ...OVERLAID.map((name) => row(name, overlaid(name))),
    ...CARDS.map((kind) => row(kind, card(kind))),
    row("brief", brief),
  ];
}
