import { ODDS, oddsModel, horizonOf, rungs, readsOf } from "../../shared/flows-quant-odds.js";
import { smileGate } from "../../shared/flows-gate.js";
import { stampNow } from "./stamp.mjs";

export const ODDS_LOG = Object.freeze({ V: 1, KEY: "odds-log", CAP_BYTES: 60 * 1024, STEP: 20, BASIS: "chance of finishing at or above" });

export const oddsLogKey = (sessionDate) => ODDS_LOG.KEY + ":" + sessionDate;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function saidOf(card, cardX, at) {
  const context = isObj(card) && isObj(card.panels) ? card.panels.context : null, candles = isObj(context) && Array.isArray(context.candles) ? context.candles : [];
  const last = candles[candles.length - 1];
  if (!Array.isArray(last) || typeof last[0] !== "string" || !(last[4] > 0)) return null;
  const model = oddsModel(card, { smileGate, ...readsOf(cardX), now: { day: last[0], px: last[4], at } });
  const h = model.ok ? horizonOf(model, null) : null;
  if (!h) return null;
  const said = rungs(model, h.s);
  return { e: h.expiry, p: ODDS.LINES.map((line) => { const r = said.find((q) => !q.last && q.line === line); return r ? Math.round(r.px * 100) : null; }) };
}

export const ODDS_LOG_JOB = Object.freeze({
  id: ODDS_LOG.KEY,
  run(ticker, ctx) {
    if (!ctx || typeof ctx.stored !== "function") return undefined;
    return saidOf(ctx.stored("card:" + ticker), ctx.stored("card-x:" + ticker), Date.parse(stampNow())) || undefined;
  },
});

export function buildOddsLog({ said, sessionDate, generatedAt, cap = ODDS_LOG.CAP_BYTES }) {
  let names = [...said].filter(([, r]) => isObj(r) && r.p.some((v) => v !== null)), cut = 0;
  for (;;) {
    const ex = [...new Set(names.map(([, r]) => r.e))].sort();
    const body = {
      v: ODDS_LOG.V, sessionDate, generatedAt, basis: ODDS_LOG.BASIS, unit: "cents", lines: ODDS.LINES.map((q) => Math.round(q * 100)), n: names.length, cut, ex,
      t: names.map(([t]) => t), e: names.map(([, r]) => ex.indexOf(r.e)), p: ODDS.LINES.map((_, i) => names.map(([, r]) => r.p[i])),
    };
    if (JSON.stringify(body).length <= cap || names.length === 0) return body;
    cut += Math.min(ODDS_LOG.STEP, names.length);
    names = names.slice(0, Math.max(0, names.length - ODDS_LOG.STEP));
  }
}
