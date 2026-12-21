import { HttpError, json, internalKey, edgeCache } from "../http.js";
import { WEATHER_IDS, weatherOf } from "../../shared/flows-weather.js";

export const WEATHER_TTL_S = 60;
export const WEATHER_ROW_CEILING = WEATHER_IDS.nightly.length + WEATHER_IDS.live.length + 1;

const parse = (text) => {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

export function flowsWeatherRows(deps) {
  const { store, readLiveRows, now = Date.now } = deps;

  const weather = async ({ env, ctx }) => {
    const key = internalKey("weather", "now");
    const hit = await edgeCache.get(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Weather-Cache": "hit" } });
    const [stored, live] = await Promise.all([store.readMany(env, WEATHER_IDS.nightly), readLiveRows(env.DB, WEATHER_IDS.live, now()).catch(() => null)]);
    if (stored === null) throw HttpError.of("store_unreadable");
    const rows = {};
    for (const id of WEATHER_IDS.nightly) { const r = stored.get(id); rows[id] = r && typeof r.payload === "string" ? parse(r.payload) : null; }
    for (const r of (live && live.rows) || []) if (r && WEATHER_IDS.live.includes(r.id) && typeof r.payload === "string") rows[r.id] = parse(r.payload);
    const body = weatherOf(rows);
    if (body.status !== "ok") return json(body);
    const text = JSON.stringify(body);
    const keep = edgeCache.put(key, new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + WEATHER_TTL_S } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
    return new Response(text, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Weather-Cache": "miss" } });
  };

  return Object.freeze([
    Object.freeze({ id: "flows.weather", path: "/api/flows/weather", methods: Object.freeze(["GET"]), auth: "flows", handler: weather }),
  ]);
}
