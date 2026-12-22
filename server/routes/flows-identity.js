import { json, requireTicker, internalKey, edgeCache, keepAlive } from "../http.js";
import { NAMES_KEY, logoKey, logoOf, namesServed } from "../../shared/flows-identity.js";

export const LOGO_PATH = "/flows/logo";
export const NAMES_PATH = "/api/flows/names";
export const NAMES_TTL_S = 300;
export const LOGO_EDGE_TTL_S = 86400;
export const LOGO_EXACT_CACHE = "private, max-age=31536000, immutable";
export const LOGO_LOOSE_CACHE = "private, max-age=3600";

const PENDING = Object.freeze({
  v: 1, status: "pending", generatedAt: null, sessionDate: null, n: 0, t: Object.freeze([]), nm: Object.freeze([]), sn: Object.freeze([]), lg: Object.freeze([]), d: Object.freeze([]),
});
const JSON_TYPE = "application/json; charset=utf-8";
const parseObject = (text) => { try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; } };

export const versionParam = (url) => {
  const raw = url.searchParams.get("v");
  return raw !== null && /^[1-9]\d{0,9}$/.test(raw) && Number(raw) <= 2147483647 ? Number(raw) : null;
};

export function flowsIdentityRows(deps) {
  const { readFlowsPayload, storeGone } = deps;

  const stored = async (env, key) => {
    const trace = {};
    const row = await readFlowsPayload(env, key, trace);
    if (trace.failed) throw storeGone();
    return row;
  };

  const names = async ({ env, ctx }) => {
    const key = internalKey("identity", NAMES_KEY);
    const hit = await edgeCache.get(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { "Content-Type": JSON_TYPE, "X-Payload-Updated": hit.headers.get("X-Payload-Updated") || "0", "X-Names-Cache": "hit" } });
    const row = await stored(env, NAMES_KEY);
    if (row === null || typeof row.payload !== "string") return json(PENDING);
    const updated = String(row.updatedAt || 0);
    const body = namesServed(row.payload);
    keepAlive(ctx, edgeCache.put(key, new Response(body, { headers: { "Content-Type": JSON_TYPE, "Cache-Control": `max-age=${NAMES_TTL_S}`, "X-Payload-Updated": updated } })));
    return new Response(body, { status: 200, headers: { "Content-Type": JSON_TYPE, "X-Payload-Updated": updated, "X-Names-Cache": "miss" } });
  };

  const logo = async ({ env, ctx, url }) => {
    const ticker = requireTicker(url);
    const asked = versionParam(url);
    const key = internalKey("logo", ticker + (asked === null ? "" : "." + asked));
    const answer = (body, type, ver, cache) => new Response(body, {
      status: 200,
      headers: {
        "Content-Type": type, "Cache-Control": asked !== null && asked === ver ? LOGO_EXACT_CACHE : LOGO_LOOSE_CACHE,
        "X-Logo-Version": String(ver), "X-Logo-Cache": cache,
      },
    });
    const hit = await edgeCache.get(key);
    if (hit) return answer(hit.body, hit.headers.get("Content-Type"), Number(hit.headers.get("X-Logo-Version")) || 0, "hit");
    const row = await stored(env, logoKey(ticker));
    const held = row !== null && typeof row.payload === "string" ? logoOf(parseObject(row.payload), ticker) : null;
    if (held === null) return json({ error: { code: "not_found", message: "No logo is stored for this name" } }, 404);
    keepAlive(ctx, edgeCache.put(key, new Response(held.bytes, {
      headers: { "Content-Type": held.type, "Cache-Control": `max-age=${asked !== null && asked === held.ver ? LOGO_EDGE_TTL_S : NAMES_TTL_S}`, "X-Logo-Version": String(held.ver) },
    })));
    return answer(held.bytes, held.type, held.ver, "miss");
  };

  return [
    { id: "flows.names", path: NAMES_PATH, methods: ["GET"], auth: "flows", handler: names },
    { id: "flows.logo", path: LOGO_PATH, methods: ["GET", "HEAD"], auth: "flows", handler: logo },
  ];
}

export const keepsOwnCache = (url, response, method) =>
  url.pathname === LOGO_PATH && (method === "GET" || method === "HEAD") && response.status === 200 &&
  String(response.headers.get("Content-Type") || "").startsWith("image/");
