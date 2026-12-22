import { requireTicker, internalKey, edgeCache, keepAlive } from "../http.js";
import { quotesKey } from "../../shared/flows-preclose.js";
import { boundsOf } from "../../shared/flows-odds-bound.js";
import { parseOsi } from "../../shared/flows-flowlab.js";

export const ODDS_PATH = "/api/flows/odds";
export const ODDS_LOG = "odds-log";
export const ODDS_TTL_S = 300;

const JSON_TYPE = "application/json; charset=utf-8";
const parseObject = (text) => { try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; } };
const dayOf = (id) => { const m = new RegExp("^" + ODDS_LOG + ":(\\d{4}-\\d{2}-\\d{2})$").exec(id || ""); return m ? m[1] : null; };

export function flowsOddsRows({ readWithFirst, storeGone }) {
  const odds = async ({ env, ctx, url }) => {
    const ticker = requireTicker(url), key = internalKey("odds", ticker);
    const answer = (body, updated, cache) => new Response(body, { status: 200, headers: { "Content-Type": JSON_TYPE, "X-Payload-Updated": updated, "X-Odds-Cache": cache } });
    const hit = await edgeCache.get(key);
    if (hit) return answer(hit.body, hit.headers.get("X-Payload-Updated") || "0", "hit");
    const held = await readWithFirst(env, quotesKey(ticker), ODDS_LOG);
    if (held === null) throw storeGone();
    const updated = String((held.row && held.row.updatedAt) || 0);
    const body = JSON.stringify({ ...boundsOf(held.row ? parseObject(held.row.payload) : null, { ticker, parse: parseOsi }), since: dayOf(held.first) });
    keepAlive(ctx, edgeCache.put(key, new Response(body, { headers: { "Content-Type": JSON_TYPE, "Cache-Control": `max-age=${ODDS_TTL_S}`, "X-Payload-Updated": updated } })));
    return answer(body, updated, "miss");
  };
  return [{ id: "flows.odds", path: ODDS_PATH, methods: ["GET"], auth: "flows", handler: odds }];
}
