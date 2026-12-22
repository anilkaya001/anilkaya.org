import * as Q from "../../shared/flows-quant-browser.js";
import { bookRows, runCardEngine } from "../../shared/flows-quant-card.js";
import { payoffsBody } from "../../shared/flows-payoffs.js";
import { engineBlock } from "../desk-fixtures.mjs";
import { strategyBook, strategyWorld, STRATEGY_TICKER, STRATEGY_EXPIRIES } from "./design2-world.mjs";

export { strategyWorld, STRATEGY_TICKER, STRATEGY_EXPIRIES };
export const NOW = Date.parse("2026-08-24T17:00:00Z");
export const SESSION = "2026-08-24";
const FRONT = "2026-09-18", BACK = "2026-10-16";
export const IDEAS = Object.freeze([
  { t: "SYX201", family: "long-call", spot: 100.4, grade: 3 },
  { t: "SYX202", family: "put-debit-spread", spot: 251.3, grade: 2 },
  { t: "SYX203", family: "iron-condor", spot: 100.4, grade: 2 },
  { t: "SYX204", family: "long-calendar", spot: 100.4, grade: 1, back: BACK },
  { t: "SYX205", family: "short-put", spot: 100.4, grade: 1, lawless: true },
  { t: "SYX206", family: "covered-call", spot: 100.4, grade: 1 },
]);

function cardOf({ t, family, spot, grade, back, lawless }) {
  const block = engineBlock(t, SESSION, 100), expiries = [FRONT, ...(back ? [back] : [])].map((expiry) => { const b = strategyBook({ ticker: t, spot, asOf: SESSION, expiry }); return { expiry, rows: bookRows(b.C, b.P, t) }; });
  const input = { ticker: t, asOfMs: NOW, spot, expiries, rate: block.rate, facts: block.facts, state: block.state, pLaw: lawless ? null : block.pLaw, levels: null, event: null, atr: null, stale: false };
  const engine = runCardEngine({ ...input, fits: false }), fits = runCardEngine({ ...input, fits: true }).fits;
  const setup = Q.labSetup({ asOfMs: NOW, spot, facts: block.facts, state: block.state, pLaw: input.pLaw, levels: null, event: null, stale: false, books: fits.map((fit) => ({ fit, rows: expiries.find((e) => e.expiry === fit.expiry).rows })) });
  const built = Q.structureLegs(setup, family, (Q.DELTA_TARGETS[family] || [{}])[0], FRONT, back);
  const s = Q.priceStructure(setup, { family, expiry: FRONT, legs: built.legs.map((l) => ({ ...l, expiry: l.expiry || FRONT })), dir: Q.familyDirection(Q.STRUCTURES.find((f) => f.id === family), block.state) }, { detail: true });
  if (!s) throw new Error("the synthetic " + family + " did not price");
  return { ticker: t, sessionDate: SESSION, generatedAt: new Date(NOW).toISOString(), engine: { ...engine, asOf: new Date(NOW).toISOString(), spot, pLaw: input.pLaw, facts: block.facts, state: block.state, levels: null, event: null, structures: [{ ...s, id: "x0", score: 99 }, { ...s, id: "x1", grade }], ideas: ["x1"] } };
}

export function nightWorld() {
  const cards = new Map(IDEAS.map((q) => [q.t, cardOf(q)]));
  return { cards, body: payoffsBody({ sessionDate: SESSION, generatedAt: new Date(NOW + 5 * 3600e3).toISOString(), rows: IDEAS.map((q) => ({ t: q.t })) }, cards) };
}
