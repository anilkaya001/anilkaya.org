import { HttpError, json } from "../http.js";
import { fallOpen, realDay } from "../../shared/flows-fall.js";
import { FALL_DAY } from "../../shared/flows-fall-day.js";
import { FALL_OUT } from "../../shared/flows-fall-out.js";

export const FALL_DAYS_ROW_CEILING = FALL_DAY.listMax;

export const FALL_DAY_ROW_CEILING = 1 + FALL_OUT.horizons.length;

export const FALL_RECORD_ROW_CEILING = FALL_OUT.recordRows;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function flowsFallRows(deps) {
  const { ensureFlowsTables, readDays, readDay, readRecord, isOwner = () => false } = deps;

  const gate = (env, session) => {
    if (!fallOpen(env, isOwner(env, session && session.username))) throw HttpError.of("fall_off");
    if (!env || !env.DB) throw HttpError.of("store_unreadable");
  };

  const read = async (env, work) => {
    try {
      await ensureFlowsTables(env);
      return await work();
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw HttpError.of("store_unreadable");
    }
  };

  const days = async ({ env, session }) => {
    gate(env, session);
    const rows = await read(env, () => readDays(env, { limit: FALL_DAY.listMax }));
    return json({ v: FALL_DAY.v, days: rows });
  };

  const day = async ({ env, url, session }) => {
    gate(env, session);
    const d = url.searchParams.get("d") || "";
    if (!DAY_RE.test(d) || !realDay(d)) throw HttpError.of("invalid_session");
    return json(await read(env, () => readDay(env, d)));
  };

  const record = async ({ env, session }) => {
    gate(env, session);
    return json(await read(env, () => readRecord(env, { rows: FALL_OUT.recordRows })));
  };

  return [
    { id: "flows.fall-record", path: "/api/flows/fall-record", methods: ["GET"], auth: "flows", handler: record },
    { id: "flows.fall-days", path: "/api/flows/fall-days", methods: ["GET"], auth: "flows", handler: days },
    { id: "flows.fall-day", path: "/api/flows/fall-day", methods: ["GET"], auth: "flows", handler: day },
  ];
}
