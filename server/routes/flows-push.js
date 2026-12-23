import { ERRORS } from "../errors.js";
import { HttpError, json, readJSON, requireSameOrigin } from "../http.js";
import { pushMode, pushOpen } from "../../shared/flows-push.js";
import { RT_OBJECT_NAME, rtSwitches } from "../../shared/flows-rt.js";

export const PUSH_SW_PATH = "/flows/push-sw.js";

export const PUSH_SW_ASSET = "/assets/js/flows-push-sw.js";

export const PUSH_INTERNAL = "https://pulse.internal";

export function pushStub(env) {
  const sw = rtSwitches(env);
  const ns = env && env.PULSE;
  if (sw.mode !== "on" || !ns || typeof ns.idFromName !== "function" || typeof ns.get !== "function") return null;
  return ns.get(ns.idFromName(RT_OBJECT_NAME), sw.hint ? { locationHint: sw.hint } : undefined);
}

export const pushReady = (env, u, owner) => typeof u === "string" && u.length > 0 && pushOpen(env, owner === true) && pushStub(env) !== null;

export async function pushAsks(env, u, message) {
  const stub = pushStub(env);
  if (!stub) return false;
  const res = await stub.fetch(new Request(PUSH_INTERNAL + "/push/asks", { method: "POST", headers: { "X-RT-User": u, "Content-Type": "application/json" }, body: JSON.stringify(message) }));
  if (!res.ok) return false;
  const body = await res.json();
  return Boolean(body && body.tally && body.tally.sent > 0);
}

export function flowsPushRows(deps = {}) {
  const { isOwner = () => false } = deps;

  const gate = (env, session) => {
    const u = session && typeof session.username === "string" ? session.username : "";
    if (!u || !pushOpen(env, isOwner(env, u) === true)) throw HttpError.of("push_off");
    const stub = pushStub(env);
    if (!stub) throw HttpError.of("push_off");
    return { u, stub };
  };

  const forward = async (stub, u, method, path, body) => {
    const headers = { "X-RT-User": u };
    const init = { method, headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    let res;
    let value = null;
    try {
      res = await stub.fetch(new Request(PUSH_INTERNAL + path, init));
      value = await res.json();
    } catch {
      throw HttpError.of("push_unavailable");
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) throw HttpError.of("push_unavailable");
    if (res.ok) return json(value);
    const code = value.error && typeof value.error.code === "string" ? value.error.code : "";
    const retry = res.headers.get("Retry-After");
    if (Object.hasOwn(ERRORS, code)) throw HttpError.of(code, undefined, retry ? { "Retry-After": retry } : undefined);
    throw HttpError.of("push_unavailable");
  };

  const handler = async ({ request, env, session }) => {
    const { u, stub } = gate(env, session);
    if (request.method === "GET") return forward(stub, u, "GET", "/push");
    requireSameOrigin(request);
    return forward(stub, u, request.method, "/push", await readJSON(request));
  };

  const test = async ({ request, env, session }) => {
    const { u, stub } = gate(env, session);
    requireSameOrigin(request);
    return forward(stub, u, "POST", "/push/test");
  };

  const worker = async ({ request, env, url }) => {
    if (pushMode(env) === "off" || !env || !env.ASSETS || typeof env.ASSETS.fetch !== "function") throw HttpError.of("not_found");
    let res;
    try {
      res = await env.ASSETS.fetch(new Request(new URL(PUSH_SW_ASSET, url).href, { method: "GET" }));
    } catch {
      throw HttpError.of("not_found");
    }
    if (!res || !res.ok) throw HttpError.of("not_found");
    const body = request.method === "HEAD" ? null : await res.text();
    return new Response(body, { status: 200, headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "Service-Worker-Allowed": "/flows/" } });
  };

  return [
    { id: "flows.push", path: "/api/flows/push", methods: ["GET", "POST", "DELETE"], auth: "flows", handler },
    { id: "flows.push-test", path: "/api/flows/push/test", methods: ["POST"], auth: "flows", handler: test },
    { id: "flows.push-sw", path: PUSH_SW_PATH, methods: ["GET", "HEAD"], auth: "none", handler: worker },
  ];
}
