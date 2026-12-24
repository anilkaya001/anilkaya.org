import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as REAL from "../shared/flows-quant-hedge.js";
import { gammaAt, gammaProfile } from "../shared/flows-quant-dealer.js";
import * as TIME from "../shared/flows-quant-time.js";
import { bsmGreeks } from "../shared/flows-quant-bs.js";
import { attachEngine } from "../scripts/flows-quant-pipeline.mjs";

let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const DAY = "2026-08-24", SPOT = 100, R = 0.04, Q = 0.01, VOL = 0.3;
const years = (a, b) => (TIME.closeUtcMs(b) - TIME.closeUtcMs(a)) / (365 * 86400000);
const EXP = ["2026-08-28", "2026-09-04", "2026-09-18", "2026-12-18"];
const BOOK = EXP.flatMap((expiry, i) => [90, 95, 100, 105, 110].flatMap((K, j) => [
  { K, T: years(DAY, expiry), sigma: VOL + (100 - K) * 0.002, type: "C", oi: 400 + 90 * i + 70 * j, expiry },
  { K, T: years(DAY, expiry), sigma: VOL + (100 - K) * 0.002, type: "P", oi: 900 - 120 * j + 60 * i, expiry }]));
const input = (over = {}) => ({ spot: SPOT, asOfDay: DAY, contracts: BOOK, r: R, q: Q, vol: VOL, ...over });

const alone = (S, day, list = BOOK) => list.reduce((a, c) => {
  const T = c.T - years(DAY, day);
  return T <= 1e-9 ? a : a + (c.type === "C" ? 1 : -1) * c.oi * bsmGreeks({ S, K: c.K, r: R, q: Q, sigma: c.sigma, T, type: c.type }).gamma * S * S;
}, 0);

function battery(H) {
  const bad = [], rule = (name, pass) => { let on = false; try { on = pass() === true; } catch (e) { on = false; } if (!on) bad.push(name); };
  const f = H.hedgeField(input()), side = H.HEDGE_LINES.SIDE, px = (j) => SPOT * Math.exp(f.span * (j - side) / side);
  rule("sixteen closes, today and the next fifteen sessions, over the holiday", () => f.days.length === 16 && f.days[0] === DAY && f.days[1] === "2026-08-25" && f.days.includes("2026-09-04") && !f.days.includes("2026-09-07") && f.days[10] === "2026-09-08");
  rule("41 prices a close, spot in the middle, to 2.4 standard deviations", () => f.g.length === 16 && f.g.every((r) => r.length === 41) && Math.abs(px(20) - SPOT) < 1e-12 && Math.abs(f.span - 2.4 * VOL * Math.sqrt(15 / 252)) < 1e-4);
  rule("every cell is the book's gamma in dollars per 1%, contracts priced one by one with the time each has left", () => { let worst = 0; f.days.forEach((d, i) => { for (let j = 0; j < 41; j++) worst = Math.max(worst, Math.abs(f.g[i][j] * f.unit - alone(px(j), d))); }); return worst <= f.unit * 0.51; });
  rule("an expiry is gone after its own close", () => { const only = BOOK.filter((c) => c.expiry === EXP[0]), g = H.hedgeField(input({ contracts: only.concat({ K: 100, T: years(DAY, EXP[3]), sigma: VOL, type: "C", oi: 1, expiry: EXP[3] }) })), i = g.days.indexOf(EXP[0]); return Math.max(...g.g[i - 1].map(Math.abs)) > 300 && Math.max(...g.g[i].map(Math.abs)) <= 2; });
  rule("tonight's row is the profile the page already draws", () => { const p = gammaProfile({ spot: SPOT, contracts: BOOK, r: R, q: Q }); return f.g[0].every((v, j) => Math.abs(v * f.unit - p.at(px(j))) <= f.unit * 0.51); });
  rule("the largest cell fills the scale", () => Math.max(...f.g.flat().map(Math.abs)) === 999 && f.g.flat().every(Number.isInteger));
  rule("what leaves is a share of the gross gamma at spot, by date, inside the map only", () => { const abs = (e) => BOOK.filter((c) => !e || c.expiry === e).reduce((a, c) => a + c.oi * bsmGreeks({ S: SPOT, K: c.K, r: R, q: Q, sigma: c.sigma, T: c.T, type: c.type }).gamma, 0); return f.off.map((o) => o[0]).join() === EXP.slice(0, 2).join() && f.off.every(([e, s]) => Math.abs(s - abs(e) / abs()) < 1e-3); });
  rule("no book, no volatility or no price gives no map", () => [{ contracts: [] }, { vol: null }, { spot: 0 }, { vol: NaN }].every((o) => H.hedgeField(input(o)) === null));
  rule("a very calm and a very wild name keep a readable width", () => H.hedgeField(input({ vol: 0.02 })).span === 0.05 && H.hedgeField(input({ vol: 3 })).span === 0.45);
  rule("the map stays under four kilobytes", () => JSON.stringify(f).length < 4096);
  return bad;
}
const bad = battery(REAL);
assert.deepEqual(bad, [], "the leaf fails: " + bad.join("; "));
checks += 10;

{
  const f = REAL.hedgeField(input()), at = gammaAt(BOOK, R, Q), side = 20, to = 28;
  let shares = 0;
  for (let j = side; j < to; j++) { const a = SPOT * Math.exp(f.span * (j - side) / side), b = SPOT * Math.exp(f.span * (j + 1 - side) / side); shares += 100 * (f.g[0][j] * f.unit / a + f.g[0][j + 1] * f.unit / b) / 2 * f.span / side; }
  const delta = (S) => BOOK.reduce((a, c) => a + (c.type === "C" ? 1 : -1) * 100 * c.oi * bsmGreeks({ S, K: c.K, r: R, q: Q, sigma: c.sigma, T: c.T, type: c.type }).delta, 0);
  const S1 = SPOT * Math.exp(f.span * (to - side) / side), want = delta(S1) - delta(SPOT);
  ok(Math.abs(shares - want) < 0.02 * Math.abs(want), "summing the map gives the change of the book's delta, the shares dealers trade: " + shares.toFixed(0) + " against " + want.toFixed(0));
  ok(Number.isFinite(at(SPOT)), "the book is priced at spot");
}

{
  const card = { ticker: "SYA101", sessionDate: DAY }, engine = { hedge: { g: "x".repeat(900) }, expiries: [{ bands: "y".repeat(400) }] };
  ok(attachEngine(card, engine, { cap: 5000 }).card.engine.hedge, "a card with room keeps its map");
  const tight = attachEngine(card, engine, { cap: 800 });
  ok(!tight.split && !tight.card.engine.hedge && tight.card.engine.expiries[0].bands, "a full card gives up the map first and keeps everything it had");
}

const src = readFileSync(new URL("../shared/flows-quant-hedge.js", import.meta.url), "utf8");
const build = async (from, to) => {
  assert.equal(src.split(from).length, 2, "a planted build did not apply: " + from);
  const url = (p) => new URL("../shared/" + p, import.meta.url).href;
  const code = src.replace(from, () => to).replace("./flows-quant-dealer.js", url("flows-quant-dealer.js")).replace("./flows-display-round.js", url("flows-display-round.js")).replace("./flows-quant-time.js", url("flows-quant-time.js"));
  return import("data:text/javascript," + encodeURIComponent(code));
};
for (const [name, from, to] of [
  ["time stands still", "T: c.T - years", "T: c.T"],
  ["weekends counted as sessions", "if (isSession(d)) ", ""],
  ["expired options priced on", "(c) => c.T > 1e-9", "(c) => (c.T = Math.max(c.T, 1e-3)) > 0"],
  ["price steps even in dollars", "spot * Math.exp(span * (j - L.SIDE) / L.SIDE)", "spot * (1 + span * (j - L.SIDE) / L.SIDE)"],
  ["puts taken off the gross", '{ ...c, type: "C" }', "c"],
  ["scaled by its highest cell, not its largest", "rows.flat().map(Math.abs)", "rows.flat()"],
  ["later expiries listed as leaving", "day <= last && ", ""],
  ["no floor on the width", "Math.max(L.SPAN_MIN, ", "Math.max(0, "],
]) { const caught = battery(await build(from, to)); assert.ok(caught.length, "a wrong build passed: " + name); planted++; }
console.log(`flows-quant-hedge: ${checks} checks, ${planted} wrong builds caught`);
