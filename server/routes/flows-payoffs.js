import { HttpError, internalKey, edgeCache, fixtureRefused } from "../http.js";
import { TICKER_RE } from "../../shared/flows-live.js";
import { PAYOFFS, ideaTickers, payoffsBody } from "../../shared/flows-payoffs.js";

export const PAYOFFS_TTL_S = 300;

export const PAYOFFS_ROW_CEILING = PAYOFFS.namesMax + 1;

const parse = (row) => {
  if (!row || typeof row.payload !== "string") return null;
  try {
    const value = JSON.parse(row.payload);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

const KIND = { "Content-Type": "application/json; charset=utf-8" };

export function flowsPayoffsRows(deps) {
  const { store } = deps;

  const payoffs = async ({ env, ctx, url }) => {
    const key = internalKey("payoffs", "lead");
    const hit = await edgeCache.get(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { ...KIND, "X-Payoffs-Cache": "hit" } });
    const first = await store.readMany(env, ["ideas"]);
    if (first === null) throw HttpError.of("store_unreadable");
    const ideas = parse(first.get("ideas"));
    if (!ideas || !Array.isArray(ideas.rows)) return new Response(JSON.stringify({ v: PAYOFFS.v, status: "pending", rows: [] }), { status: 200, headers: { ...KIND, "X-Payoffs-Cache": "none" } });
    const names = ideaTickers(ideas, (t) => TICKER_RE.test(t) && !fixtureRefused(url, t));
    const stored = names.length ? await store.readMany(env, names.map((t) => "card:" + t)) : new Map();
    if (stored === null) throw HttpError.of("store_unreadable");
    const text = JSON.stringify(payoffsBody(ideas, new Map(names.map((t) => [t, parse(stored.get("card:" + t))]))));
    const keep = edgeCache.put(key, new Response(text, { headers: { ...KIND, "Cache-Control": "max-age=" + PAYOFFS_TTL_S } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
    return new Response(text, { status: 200, headers: { ...KIND, "X-Payoffs-Cache": "miss" } });
  };

  return [{ id: "flows.payoffs", path: "/api/flows/payoffs", methods: ["GET"], auth: "flows", handler: payoffs }];
}
