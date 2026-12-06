import { HttpError, internalKey, requireTicker } from "../http.js";
import { barsMode, barsPayload, barsQuery, parseTf } from "../../shared/flows-bars.js";
import { opById, pathFor } from "../../shared/flows-vendor-ops.js";
import { failTtlFor, readClock, ttlFor } from "./flows-flowlab.js";

export const BARS_DEADLINE_MS = 8000;

export const BARS_MAX_BYTES = 524288;

export const capOf = (op) => Math.max(BARS_MAX_BYTES, opById(op).maxBytes || 0);

export function flowsBarsRows(deps) {
  const { vendorGate, serveCachedVendorRead, isOwner, now = () => Date.now(), flights = null } = deps;

  const bars = async ({ env, ctx, url, session }) => {
    if (barsMode(env, isOwner(env, session.username)) !== "on") throw HttpError.of("bars_off");
    const ticker = requireTicker(url);
    const tf = parseTf(url.searchParams.get("tf"));
    if (tf === null) throw HttpError.of("invalid_tf");
    const ms = now(env);
    const clock = readClock(ms);
    if (!clock) throw HttpError.of("internal_error");
    const q = barsQuery(tf);
    const key = `${ticker}?tf=${tf}`;
    const path = pathFor(q.op, q.op === "ohlc" ? { ticker, candle_size: q.candle } : { ticker });
    return serveCachedVendorRead({
      env,
      ctx,
      cacheKey: internalKey("bars", key),
      wantsRefresh: false,
      gate: vendorGate(env, session),
      ttlSeconds: ttlFor(clock, clock.day, "stock"),
      failKey: internalKey("bars-fail", key),
      failTtlSeconds: failTtlFor(clock),
      flights,
      build: async (vf) => barsPayload({ ticker, tf, body: await vf(path, q.params, { deadlineMs: BARS_DEADLINE_MS, maxBytes: capOf(q.op) }), readAt: ms, session: clock.day }),
    });
  };

  return [{ id: "flows.bars", path: "/api/flows/bars", methods: ["GET"], auth: "flows", handler: bars }];
}
