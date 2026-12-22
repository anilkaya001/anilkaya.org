import { HttpError, json, internalKey, edgeCache } from "../http.js";
import { ROTATION_FUNDS, ROTATION_WHY, closesOf, plane } from "../../shared/flows-rotation.js";
import { ROTATION_FLOW_KEY, ROTATION_FLOW_WHY, flowPlane, flowProblems } from "../../shared/flows-rotation-flow.js";

export const ROTATION_TTL_S = 900;

export const ROTATION_ROW_CEILING = ROTATION_FUNDS.length + 1;

const parse = (text) => {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

export const ROTATION_BODY = 2;

export const GAP_PLACES = Object.freeze({ prices: 3, flows: 3 });

export const rotationMode = (env) => {
  const raw = String((env && env.FLOWS_ROTATION) ?? "owner").trim().toLowerCase();
  return raw === "on" || raw === "off" ? raw : "owner";
};

export const rotationOpen = (env, owner) => {
  const mode = rotationMode(env);
  return mode === "on" || (mode === "owner" && owner === true);
};

const groupOf = (t) => ROTATION_FUNDS.find((f) => f.t === t).group;

export function kept(v, places) {
  const by = 10 ** places, cut = Math.trunc(v * by);
  return (cut % 5 === 0 && Math.abs(v * by - cut) > 1e-7 ? cut + Math.sign(v) : cut) / by;
}

const rounded = (p, places) => p.funds.map(({ tails, ...f }) => ({
  ...f, gap: Object.fromEntries(Object.entries(f.gap).map(([norm, gap]) => [norm, gap.map((v) => (v === null ? null : kept(v, places)))])),
}));

export function flowBody(stored) {
  if (stored === null) return { status: "pending", why: "not_stored" };
  if (flowProblems(stored).length) return { status: "unavailable", why: "unreadable" };
  const p = flowPlane(stored);
  const absent = Object.entries(p.absent).map(([t, why]) => ({ t, group: groupOf(t), why, say: ROTATION_FLOW_WHY[why] }));
  if (p.status !== "ok") return { status: p.status, why: p.why, absent };
  return { ...p, funds: rounded(p, GAP_PLACES.flows), absent, stored: { session: stored.sessionDate, at: stored.generatedAt || null } };
}

export function rotationBody(cards, flow = null) {
  const series = {};
  for (const f of ROTATION_FUNDS) {
    const card = cards.get(f.t);
    if (card) series[f.t] = closesOf(card) || { d: [], c: [] };
  }
  const p = plane(series);
  const absent = Object.entries(p.absent).map(([t, why]) => ({ t, group: groupOf(t), why, say: ROTATION_WHY[why] }));
  return { ...p, v: ROTATION_BODY, funds: rounded(p, GAP_PLACES.prices), absent, flow: flowBody(flow) };
}

export function flowsRotationRows(deps) {
  const { store, isOwner = () => false } = deps;

  const rotation = async ({ env, ctx, session }) => {
    if (!rotationOpen(env, isOwner(env, session && session.username))) throw HttpError.of("rotation_off");
    const key = internalKey("rotation", "plane/" + ROTATION_BODY);
    const hit = await edgeCache.get(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Rotation-Cache": "hit" } });
    const stored = await store.readMany(env, [...ROTATION_FUNDS.map((f) => "card:" + f.t), ROTATION_FLOW_KEY]);
    if (stored === null) throw HttpError.of("store_unreadable");
    const cards = new Map();
    for (const f of ROTATION_FUNDS) {
      const row = stored.get("card:" + f.t);
      const card = row && typeof row.payload === "string" ? parse(row.payload) : null;
      if (card) cards.set(f.t, card);
    }
    const flowRow = stored.get(ROTATION_FLOW_KEY);
    const flow = flowRow && typeof flowRow.payload === "string" ? (parse(flowRow.payload) || {}) : null;
    const text = JSON.stringify(rotationBody(cards, flow));
    const keep = edgeCache.put(key, new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + ROTATION_TTL_S } }));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(keep);
    return new Response(text, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "X-Rotation-Cache": "miss" } });
  };

  return [{ id: "flows.rotation", path: "/api/flows/rotation", methods: ["GET"], auth: "flows", handler: rotation }];
}
