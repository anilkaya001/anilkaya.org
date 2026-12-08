import { HttpError, internalKey, edgeCache, fixtureRefused } from "../http.js";
import { TICKER_RE } from "../../shared/flows-live.js";
import { CLOSES, closesBody, closesTickers } from "../../shared/flows-closes.js";

export const CLOSES_TTL_S = 300;

export const CLOSES_ROW_CEILING = CLOSES.namesMax;

const parse = (text) => {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

export function flowsClosesRows(deps) {
  const { store } = deps;

  const closes = async ({ env, ctx, url }) => {
    const names = closesTickers(url.searchParams.get("t"), (t) => TICKER_RE.test(t) && !fixtureRefused(url, t));
    if (names === null) throw HttpError.of("invalid_ticker");
    const key = internalKey("closes", names.join(","));
    const hit = await edgeCache.get(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Closes-Cache": "hit" } });
    const stored = await store.readMany(env, names.map((t) => "card:" + t));
    if (stored === null) throw HttpError.of("store_unreadable");
    const cards = new Map();
    let session = null;
    for (const t of names) {
      const row = stored.get("card:" + t);
      const card = row && typeof row.payload === "string" ? parse(row.payload) : null;
      if (!card) continue;
      cards.set(t, card);
      if (typeof card.sessionDate === "string" && (session === null || card.sessionDate > session)) session = card.sessionDate;
    }
    const text = JSON.stringify(closesBody(cards, names, session));
    const keep = edgeCache.put(key, new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + CLOSES_TTL_S } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
    return new Response(text, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Closes-Cache": "miss" } });
  };

  return [{ id: "flows.closes", path: "/api/flows/closes", methods: ["GET"], auth: "flows", handler: closes }];
}
