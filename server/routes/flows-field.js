import { HttpError, internalKey, edgeCache, keepAlive } from "../http.js";
import { FIELD_SIGN, FIELD_VERSION, buildField } from "../../shared/flows-field-layout.js";

export const FIELD_PATH = "/api/flows/field";
export const FIELD_MAP_ROW = "field-map";
export const FIELD_ROWS = Object.freeze(["relations", "universe"]);
export const FIELD_ROW_CEILING = FIELD_ROWS.length + 1;
export const FIELD_CHECK_S = 300;
export const FIELD_KEEP_S = 86400;

const JSON_TYPE = "application/json; charset=utf-8";
const PENDING = Object.freeze({ v: FIELD_VERSION, status: "pending", reason: "No name has been stored yet.", n: 0 });

const parse = (row) => {
  if (!row || typeof row.payload !== "string") return null;
  try {
    const value = JSON.parse(row.payload);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

export const fieldMode = (env) => {
  const raw = String((env && env.FLOWS_FIELD) ?? "owner").trim().toLowerCase();
  return raw === "on" || raw === "off" ? raw : "owner";
};

export const fieldOpen = (env, owner) => {
  const mode = fieldMode(env);
  return mode === "on" || (mode === "owner" && owner === true);
};

export function flowsFieldRows(deps) {
  const { store, isOwner = () => false, now = () => Date.now() } = deps;
  const memo = { stamp: null, text: null };
  const key = () => internalKey("field", "plane/" + FIELD_SIGN);

  const answer = (text, stamp, how) => new Response(text, { status: 200, headers: { "Content-Type": JSON_TYPE, "X-Payload-Updated": String(stamp).split(".")[0], "X-Field-Cache": how } });

  const keep = (ctx, text, stamp) => keepAlive(ctx, edgeCache.put(key(), new Response(text, {
    headers: { "Content-Type": JSON_TYPE, "Cache-Control": "max-age=" + FIELD_KEEP_S, "X-Field-Stamp": stamp, "X-Field-At": String(now()) },
  })));

  const field = async ({ env, ctx, session }) => {
    if (!fieldOpen(env, isOwner(env, session && session.username))) throw HttpError.of("field_off");
    const copy = await edgeCache.get(key());
    const stampOf = copy ? copy.headers.get("X-Field-Stamp") : null;
    if (copy && stampOf && now() - Number(copy.headers.get("X-Field-At")) < FIELD_CHECK_S * 1000) return answer(copy.body, stampOf, "hit");
    const down = () => {
      if (copy && stampOf) return answer(copy.body, stampOf, "last");
      throw HttpError.of("store_unreadable");
    };
    const first = await store.readMany(env, [FIELD_MAP_ROW]);
    if (first === null) return down();
    const row = first.get(FIELD_MAP_ROW) || null, map = parse(row), drawn = map !== null && map.v === FIELD_VERSION && map.status === "ok";
    const stored = drawn ? null : await store.readMany(env, FIELD_ROWS);
    if (!drawn && stored === null) return down();
    const [relations, universe] = drawn ? [null, null] : FIELD_ROWS.map((id) => stored.get(id) || null);
    const stamp = drawn ? (Number(row.updatedAt) || 0) + ".map" : [relations, universe].map((r) => (r ? Number(r.updatedAt) || 0 : 0)).join(".");
    if (stamp === "0.0") return answer(JSON.stringify(PENDING), stamp, "none");
    if (memo.stamp !== stamp) {
      const kept = !drawn && copy && stampOf === stamp ? await copy.text().catch(() => null) : null;
      const built = drawn || kept !== null ? null : buildField({ relations: parse(relations), universe: parse(universe) });
      if (built !== null && built.status !== "ok") return answer(JSON.stringify(built), stamp, "none");
      memo.text = drawn ? row.payload : kept === null ? JSON.stringify(built) : kept;
      memo.stamp = stamp;
      keep(ctx, memo.text, stamp);
      return answer(memo.text, stamp, drawn ? "row" : kept === null ? "miss" : "kept");
    }
    keep(ctx, memo.text, stamp);
    return answer(memo.text, stamp, "kept");
  };

  return [{ id: "flows.field", path: FIELD_PATH, methods: ["GET"], auth: "flows", handler: field }];
}
