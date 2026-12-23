import { logFailure } from "./log.js";
import { VAULTS, openText, pickSecret, sealText, secretUsable } from "../shared/flows-member-crypto.js";
import { modeOf } from "../shared/flows-member-state.js";
import { arrivedAsk, askMessage, isDay, needsLate, needsLinks, openAnswers, readDoc, settleAsk, writeDoc } from "../shared/flows-standing.js";

export const ASKS_SWITCH = "FLOWS_ASKS";
export const ASKS_BATCH = 50;
export const ASKS_PATIENCE_MS = 6 * 36e5;
const BESIDE = Object.freeze(["universe-x", "relations"]);

export const askSecrets = (env) => [env.MEMBER_STATE_KEY, env.MEMBER_STATE_KEY_PREV];

const parsed = (row) => {
  if (!row || typeof row.payload !== "string") return null;
  try {
    const value = JSON.parse(row.payload);
    return value !== null && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

export async function openAsks(env, row) {
  if (row === null) return { asks: [], unreadable: false };
  try {
    const secret = await pickSecret(askSecrets(env), row.kid);
    if (secret === null) throw new Error("kid");
    const asks = readDoc(JSON.parse(await openText(VAULTS.asks, secret, row.memberId, row.version, row.iv, row.ct)));
    if (asks === null) throw new Error("doc");
    return { asks, unreadable: false };
  } catch {
    logFailure("error", "standing questions unreadable", { route: "/api/me/asks", code: "unreadable" });
    return { asks: [], unreadable: true };
  }
}

export const sealAsks = (env, memberId, version, asks) => sealText(VAULTS.asks, env.MEMBER_STATE_KEY, memberId, version, writeDoc(asks));

export async function answersFor(env, flowsStore, asks) {
  const [universe, extras, relations] = await Promise.all([
    flowsStore.read(env, "universe").catch(() => null),
    needsLate(asks) ? flowsStore.read(env, "universe-x").catch(() => null) : null,
    needsLinks(asks) ? flowsStore.read(env, "relations").catch(() => null) : null,
  ]);
  return openAnswers({ universe: parsed(universe), extras: parsed(extras), relations: parsed(relations) });
}

export const settleAll = (asks, world) => asks.map((ask) => settleAsk(ask, world));

export const ASK_BOOK = Object.freeze({ openAsks, sealAsks, answersFor, settleAll });

export function askSession(meta, now) {
  const own = meta && meta.universe && meta.universe.present ? meta.universe : null;
  if (!own || !isDay(own.sessionDate)) return null;
  const written = Date.parse(own.generatedAt || ""), waited = !Number.isFinite(written) || now - written > ASKS_PATIENCE_MS;
  return waited || BESIDE.every((k) => meta[k] && meta[k].present && isDay(meta[k].sessionDate) && meta[k].sessionDate >= own.sessionDate) ? own.sessionDate : null;
}

export async function askTick(env, now, { store, flowsStore, send = null }) {
  const out = { session: null, due: 0, answered: 0, raced: 0, unreadable: 0, messages: 0 };
  if (modeOf(env[ASKS_SWITCH]) === "off" || !env.DB || !secretUsable(env.MEMBER_STATE_KEY)) return out;
  const session = askSession(await flowsStore.metadata(env, ["universe", ...BESIDE]), now);
  if (session === null) return out;
  out.session = session;
  const rows = await store.dueAsks(env, session, ASKS_BATCH);
  out.due = rows.length;
  if (!rows.length) return out;
  const held = [];
  for (const row of rows) {
    const read = await openAsks(env, row);
    if (read.unreadable) { out.unreadable++; continue; }
    held.push({ row, asks: read.asks });
  }
  if (!held.length) return out;
  const world = await answersFor(env, flowsStore, held.flatMap((x) => x.asks));
  if (!world || world.session !== session) return out;
  for (const { row, asks } of held) {
    const settled = settleAll(asks, world), next = settled.map((x) => x.ask);
    const sealed = await sealAsks(env, row.memberId, row.version + 1, next);
    const wrote = await store.putAsks(env, row.memberId, { expected: row.version, ...sealed, session, now });
    if (!wrote || !wrote.ok) { out.raced++; continue; }
    out.answered++;
    const message = send ? askMessage(next.map((ask, i) => ({ ask, names: ask.p === 1 && settled[i].moved ? arrivedAsk(asks[i], ask) : [] })), session) : null;
    if (message && (await send(row.memberId, message))) out.messages++;
  }
  return out;
}
