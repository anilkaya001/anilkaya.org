import { HttpError, internalKey, edgeCache } from "../http.js";
import { AHEAD_FUNDS, AHEAD_NAMES_MAX, aheadBody, reportNames } from "../../shared/flows-ahead.js";

export const AHEAD_TTL_S = 900;

export const AHEAD_ROW_CEILING = 1 + AHEAD_FUNDS.length + AHEAD_NAMES_MAX;

const parse = (text) => {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

const answer = (text, how) => new Response(text, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Ahead-Cache": how } });

const byName = (rows) => new Map([...rows].map(([id, r]) => [id.slice(5), { session: r.session, part: typeof r.part === "string" ? parse(r.part) : null }]));

export function flowsAheadRows(deps) {
  const { store } = deps;

  const ahead = async ({ env, ctx }) => {
    const key = internalKey("ahead", "v1");
    const hit = await edgeCache.get(key);
    if (hit) return answer(hit.body, "hit");
    const [stored, surfaces] = await Promise.all([store.readMany(env, ["events"]), store.pick(env, AHEAD_FUNDS.map((t) => "card:" + t), "expiries")]);
    if (stored === null || surfaces === null) throw HttpError.of("store_unreadable");
    const row = stored.get("events"), names = reportNames(row && typeof row.payload === "string" ? parse(row.payload) : null);
    const cards = names.size ? await store.pick(env, [...names.keys()].map((t) => "card:" + t), "event") : new Map();
    if (cards === null) throw HttpError.of("store_unreadable");
    const text = JSON.stringify(aheadBody(names, byName(surfaces), byName(cards)));
    const keep = edgeCache.put(key, new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + AHEAD_TTL_S } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
    return answer(text, "miss");
  };

  return [{ id: "flows.ahead", path: "/api/flows/ahead", methods: ["GET"], auth: "flows", handler: ahead }];
}
