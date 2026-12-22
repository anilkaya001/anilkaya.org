import { HttpError, requireTicker, internalKey, edgeCache } from "../http.js";
import { VIEW, judgeOpen, nameBody, viewBody } from "../../shared/flows-judge-view.js";
import { freshHeaders, pendingHeaders } from "../../shared/flows-freshness.js";

export const HEADLINES_TTL_S = 60;
export const NAME_TTL_S = 60;
export const NAME_LIMIT = 60;

export const HEADLINES_ROW_CEILING = 1;

export const HEADLINES_NAME_ROW_CEILING = 2 * NAME_LIMIT + 1;

const DAY_MS = 86400000;
const JSON_TYPE = "application/json; charset=utf-8";

export function judgeHeaders({ status, session, asOf }, now, clock = null) {
  if (status === "pending" || !asOf) return pendingHeaders("breadth", now, clock);
  const { headers } = freshHeaders({ klass: "breadth", readAt: Date.parse(asOf), session, source: "judge" }, now, clock);
  return status === "stale" ? { ...headers, "X-Fresh-State": "stale", "X-Fresh-Reason": "judge-late", "X-Fresh-Live-Until": "" } : headers;
}

export function flowsHeadlinesRows(deps) {
  const { ensureFlowsTables, readDay, readName, isOwner = () => false, now = Date.now, clockOf = () => null } = deps;

  const answer = (body, meta, cache) => new Response(body, { status: 200, headers: { "Content-Type": JSON_TYPE, ...judgeHeaders(meta, now(), clockOf(now())), "X-Headlines-Cache": cache } });

  const cached = async (ctx, key, ttl, build) => {
    const hit = await edgeCache.get(key);
    if (hit) return answer(hit.body, { status: hit.headers.get("X-Judge-Status") || "pending", session: hit.headers.get("X-Judge-Session") || null, asOf: hit.headers.get("X-Judge-At") || null }, "hit");
    const body = await build(), head = body.judge || body, meta = { status: head.status, session: head.session, asOf: head.asOf }, text = JSON.stringify(body);
    const keep = edgeCache.put(key, new Response(text, { headers: { "Content-Type": JSON_TYPE, "Cache-Control": "max-age=" + ttl, "X-Judge-Status": meta.status, "X-Judge-Session": meta.session || "", "X-Judge-At": meta.asOf || "" } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
    else await keep;
    return answer(text, meta, "miss");
  };

  const read = async (env, work) => {
    if (!env.DB) throw HttpError.of("store_unreadable");
    try {
      await ensureFlowsTables(env);
      return await work(env.DB);
    } catch {
      throw HttpError.of("store_unreadable");
    }
  };

  const headlines = async ({ env, ctx, url, session }) => {
    if (!judgeOpen(env, isOwner(env, session && session.username))) throw HttpError.of("headlines_off");
    const at = now(), clock = clockOf(at);
    if (!url.searchParams.has("t")) return cached(ctx, internalKey("headlines", "session"), HEADLINES_TTL_S, () => read(env, async (db) => viewBody(await readDay(db), at, clock)));
    const ticker = requireTicker(url);
    return cached(ctx, internalKey("headlines-of", ticker), NAME_TTL_S, () => read(env, async (db) => {
      const { heads, view } = await readName(db, ticker, { from: at - VIEW.DAYS * DAY_MS, limit: NAME_LIMIT });
      return nameBody(ticker, heads, { now: at, view, clock });
    }));
  };

  return [{ id: "flows.headlines", path: "/api/flows/headlines", methods: ["GET"], auth: "flows", handler: headlines }];
}
