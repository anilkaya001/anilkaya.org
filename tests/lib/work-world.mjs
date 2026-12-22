import * as W from "./ask-world.mjs";
import { fakeD1 } from "./d1-fake.mjs";

export const FUNDS = Object.freeze(["SPY", "QQQ", "IWM"]);

export function filled({ patch = {}, without = [] } = {}) {
  const f = fakeD1(), u = W.universe(), split = (t, card) => ({ ["card:" + t]: { ...card, engine: { status: "split" } }, ["card-x:" + t]: { ...W.cardX({ ticker: t }), engine: card.engine } }), rows = {
    universe: u, macro: W.macro(), events: W.events(), "board:long": W.board("long"), "board:short": W.board("short"), flowalerts: { ...W.alerts({ u }), session: W.DAY },
    ...split(W.A, W.card(W.A)), ["quotes:" + W.A]: W.quotes(W.card(W.A)), ...split(W.B, W.card(W.B, { S: 88.4, seed: 23 })),
    ...Object.fromEntries(FUNDS.map((t, i) => ["card:" + t, W.card(t, { S: 600 + 40 * i, seed: 31 + i, level: 0.4 })])), ...patch,
  };
  for (const [id, body] of Object.entries(rows)) if (!without.includes(id)) f.put(id, body, W.NOW - 6 * 36e5);
  const live = { strips: W.strips(u), alerts: W.alerts({ u }), market: W.market(), breadth: W.breadth() };
  for (const [k, body] of Object.entries(live)) if (!without.includes("live:" + k)) f.live("live:" + k, body, W.NOW - 60000, W.TODAY);
  return { f, u, rows, live };
}
