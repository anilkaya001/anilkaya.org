import { HttpError, edgeCache, internalKey, json, keepAlive } from "../http.js";

export const MARKET_READ_PATH = "/api/flows/reading";
export const MARKET_READ_TTL_S = 60;

export function flowsMarketReadRows(deps) {
  const { modelName = (m) => m, ensureFlowsTables, marketMode, marketBody, readMarketRow } = deps;

  const reading = async ({ env, ctx, url }) => {
    if (url.searchParams.get("market") !== "1") throw HttpError.of("invalid_reading");
    const mode = marketMode(env);
    if (mode === "off") return json(marketBody(null, { mode }));
    const key = internalKey("market-read", "v1"), hit = await edgeCache.get(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Reading-Cache": "hit" } });
    let row = null;
    try {
      await ensureFlowsTables(env);
      row = await readMarketRow(env);
    } catch { throw HttpError.of("store_unreadable"); }
    const text = JSON.stringify(marketBody(row, { mode, label: modelName, now: Date.now() }));
    keepAlive(ctx, edgeCache.put(key, new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + MARKET_READ_TTL_S } })));
    return new Response(text, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Reading-Cache": "miss" } });
  };

  return [{ id: "flows.reading", path: MARKET_READ_PATH, methods: ["GET"], auth: "flows", handler: reading }];
}
