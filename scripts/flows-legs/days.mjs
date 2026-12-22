import { analogue, sessionsOf, tonight } from "../../shared/flows-quant-analogue.js";

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function daysRead(ticker, card, hist) {
  const q = analogue(sessionsOf(card, isObj(hist) ? hist : null));
  if (q.status !== "ok") return { t: ticker, status: q.status };
  const best = q.z.reduce((b, v, j) => (Math.abs(v) > Math.abs(q.z[b]) ? j : b), 0);
  return { t: ticker, status: "ok", p: q.p, h: [1, 5, 10][best], up: q.z[best] > 0 };
}

export const DAYS_JOB = Object.freeze({
  id: "days",
  async run(ticker, ctx) {
    if (!ctx || typeof ctx.stored !== "function") return undefined;
    const card = ctx.stored("card:" + ticker);
    return isObj(card) && card.sessionDate === ctx.sessionDate && isObj(card.panels) ? daysRead(ticker, card, ctx.stored("hist:" + ticker)) : undefined;
  },
});

export function daysTonight(computed, sessionDate) {
  const held = computed && computed.results && computed.results.get(DAYS_JOB.id);
  return held && held.size ? { day: sessionDate, ...tonight([...held.values()]) } : null;
}
