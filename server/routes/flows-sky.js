import { HttpError, json, internalKey, edgeCache } from "../http.js";
import { SKY_IDS, skyOf } from "../../shared/flows-sky.js";

export const SKY_TTL_S = 60;
export const SKY_ROW_CEILING = SKY_IDS.nightly.length + SKY_IDS.live.length + 1;

const TYPE = "application/json; charset=utf-8";
const parse = (payload) => {
  if (typeof payload !== "string") return null;
  try {
    const value = JSON.parse(payload);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

export function flowsSkyRows(deps) {
  const { store, readLiveRows, now = Date.now } = deps;

  const sky = async ({ env, ctx }) => {
    const key = internalKey("sky", "now");
    const hit = await edgeCache.get(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { "Content-Type": TYPE, "X-Sky-Cache": "hit" } });
    const [stored, live] = await Promise.all([
      store.readMany(env, SKY_IDS.nightly),
      env.DB ? readLiveRows(env.DB, SKY_IDS.live, now()).catch(() => null) : null,
    ]);
    if (stored === null) throw HttpError.of("store_unreadable");
    const rows = {};
    for (const id of SKY_IDS.nightly) rows[id] = stored.has(id) && stored.get(id) ? parse(stored.get(id).payload) : null;
    for (const r of (live && live.rows) || []) if (r && SKY_IDS.live.includes(r.id)) rows[r.id] = parse(r.payload);
    const body = skyOf(rows);
    if (body.status !== "ok" || live === null) return json(body);
    const text = JSON.stringify(body);
    const kept = edgeCache.put(key, new Response(text, { headers: { "Content-Type": TYPE, "Cache-Control": "max-age=" + SKY_TTL_S } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(kept);
    return new Response(text, { status: 200, headers: { "Content-Type": TYPE, "X-Sky-Cache": "miss" } });
  };

  return Object.freeze([
    Object.freeze({ id: "flows.sky", path: "/api/flows/sky", methods: Object.freeze(["GET"]), auth: "flows", handler: sky }),
  ]);
}
