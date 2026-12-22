import assert from "node:assert/strict";
import * as L from "../shared/flows-payoffs.js";
import { flowsPayoffsRows, PAYOFFS_ROW_CEILING, PAYOFFS_TTL_S } from "../server/routes/flows-payoffs.js";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const SESSION = "2026-12-18";
const leg = (type, k, side, qty = 1, over = {}) => ({ type, k: type === "S" ? null : k, side, qty, expiry: type === "S" ? null : "2027-01-15", bid: 2, ask: 2.2, mid: 2.1, iv: 0.31, delta: 0.4, oi: 900, ...over });
const structure = (id, over = {}) => ({
  id, family: "put-debit-spread", dir: "bear", risk: "defined", grade: 2, score: 0.2, expiry: "2027-01-15", dte: 28,
  legs: [leg("P", 100, 1), leg("P", 90, -1)], price: { mid: 3, natural: 3.4, fill: 3.1, model: 3.05 },
  maxProfit: 690, maxLoss: -310, profitUnbounded: false, lossUnbounded: false, breakevens: [96.9], prob: { popQ: 0.41, popP: 0.47 },
  ev: { q: -10, p: 62, edge: 72, pNatural: 40, pBand: [80, 62, 31] }, capital: { kind: "defined", value: 310 }, grid: null, ...over,
});
const card = (over = {}, engine = {}) => ({ sessionDate: SESSION, engine: { spot: 101.5, ideas: ["b"], structures: [structure("a", { score: 9, grade: 3 }), structure("b", over)], ...engine } });
const ideas = (...names) => ({ sessionDate: SESSION, generatedAt: SESSION + "T22:32:24.000Z", rows: names.map((t) => ({ t })) });

{
  const r = L.payoffRow("SYX101", card());
  eq([r.t, r.id, r.g, r.score, r.x, r.dte, r.px], ["SYX101", "put-debit-spread", 2, 0.2, "2027-01-15", 28, 101.5], "THE LEAD IS THE ENGINE'S FIRST IDEA, not its first structure");
  eq(r.legs, [[1, "P", 100, "2027-01-15", 2, 2.2, 0.31, 0.4], [-1, "P", 90, "2027-01-15", 2, 2.2, 0.31, 0.4]], "a leg carries its signed count, type, strike, expiry, quote, volatility and delta");
  eq([r.cost, r.mp, r.ml, r.pu, r.lu, r.be], [3.1, 690, -310, false, false, [96.9]], "the cost is the fill, beside the bounds and the breakevens");
  eq([r.q, r.p, r.ev, r.lo, r.hi, r.cap, r.end], [0.41, 0.47, 62, 31, 80, 310, null], "the two chances, the average, the lowest and highest of its models and the capital");
  const open = L.payoffRow("SYX101", card({ profitUnbounded: true, maxProfit: 1e9, lossUnbounded: true, maxLoss: -1e9 }));
  eq([open.mp, open.ml, open.pu, open.lu], [null, null, true, true], "a side with no bound has a flag and no number");
  const short = L.payoffRow("SYX101", card({ legs: [leg("C", 110, -1, 2), leg("S", null, 1)] }));
  eq([short.legs[0][0], short.legs[1].slice(0, 4)], [-2, [1, "S", null, null]], "two sold contracts are minus two, and shares have no strike and no expiry");
  const bare = L.payoffRow("SYX101", card({ prob: { popQ: 0.4, popP: null }, ev: { p: null, pBand: null }, score: null, capital: null, legs: [leg("P", 100, 1, 1, { bid: null, iv: null })] }));
  eq([bare.p, bare.ev, bare.lo, bare.hi, bare.score, bare.cap, bare.legs[0].slice(4)], [null, null, null, null, null, null, [null, 2.2, null, 0.4]], "AN ABSENT FIGURE IS NULL, never a zero");
  for (const [why, over] of [["no legs", { legs: [] }], ["five legs", { legs: Array.from({ length: 5 }, (_, i) => leg("C", 100 + i, 1)) }], ["a leg with no strike", { legs: [leg("C", null, 1)] }], ["no fill", { price: { mid: 3 } }], ["no expiry", { expiry: null }]]) eq(L.payoffRow("SYX101", card(over)), null, "a structure with " + why + " is refused whole");
  eq(L.payoffRow("SYX101", card({}, { ideas: [] })), null, "a card whose engine kept nothing has no row");
  eq(L.payoffRow("SYX101", card({}, { ideas: ["zz"] })), null, "nor one whose idea is not among its structures");
  eq(L.payoffRow("SYX101", null), null, "nor no card");
}

{
  const two = { legs: [leg("P", 100, -1), leg("P", 105, 1, 1, { expiry: "2027-02-19" })], grid: { spot: [80, 90, 100, 110, 100], vol: [-0.05, 0, 0.05], days: [0, 14, 28], pnl: [[[1, 2, 3], [4, 5, 60], [7, 8, 9]], [[1, 2, 3], [4, 5, 70], [7, 8, 9]], [[1, 2, 3], [4, 5, 90], [7, 8, 9]], [[1, 2, 3], [4, 5, -40], [7, 8, 9]], [[1, 2, 3], [4, 5, 90], [7, 8, 9]]] } };
  eq(L.payoffRow("SYX101", card(two)).end, [[80, 60], [90, 70], [100, 90], [110, -40]], "TWO EXPIRIES: the value at the first is the grid's last day at unchanged volatility, by price, each price once");
  eq(L.payoffRow("SYX101", card({ ...two, legs: structure("b").legs })).end, null, "one expiry needs no stored curve: its strikes give it");
  eq(L.payoffRow("SYX101", card({ ...two, grid: { ...two.grid, vol: [-0.05, 0.05] } })).end, null, "and a grid without unchanged volatility gives none");
}

{
  const rows = [["C1", 1, 0.9], ["B1", 2, 0.1], ["A1", 2, 0.4], ["D1", null, 0.8], ["E1", 2, null], ["B0", 2, 0.1]].map(([t, g, score]) => ({ t, g, score }));
  eq(rows.sort(L.byRule).map((r) => r.t), ["A1", "B0", "B1", "E1", "C1", "D1"], "THE ORDER IS THE STATED ONE: best grade, then the average for a dollar at risk, then the ticker, an absent figure last");
  ok(/grade first/i.test(L.PAYOFFS_RULE) && /per dollar at risk/.test(L.PAYOFFS_RULE) && L.PAYOFFS_RULE.split(/\s+/).length <= 14, "and is said in one short sentence");
  const isT = (t) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(t);
  eq(L.ideaTickers(ideas("B", "A", "B", "<b>", null), isT), ["B", "A"], "the names asked for are the listed ones, once each, and valid");
  eq(L.ideaTickers(ideas(...Array.from({ length: 60 }, (_, i) => "A" + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)))), isT).length, 40, "and at most forty");
  eq([L.ideaTickers(null, isT), L.ideaTickers({ rows: "x" }, isT)], [[], []], "no list, no names");
  const cards = new Map([["AAA", card({ grade: 1 })], ["BBB", card()], ["CCC", null], ["DDD", { ...card(), sessionDate: "2026-12-17" }], ["EEE", card({ legs: [] })]]);
  const body = L.payoffsBody(ideas("AAA", "BBB", "CCC", "DDD", "EEE", "FFF"), cards);
  eq([body.rows.map((r) => r.t), body.n, body.left], [["BBB", "AAA"], 2, { CCC: "no_card", DDD: "other_session", EEE: "no_structure" }], "A NAME IS LEFT OUT WITH ITS REASON: no card, a card of another session, or no whole structure");
  eq([body.v, body.status, body.sessionDate, body.generatedAt, body.rule], [1, "ok", SESSION, SESSION + "T22:32:24.000Z", L.PAYOFFS_RULE], "the body states its session, its time and its rule");
}

{
  const url = new URL("https://example.org/api/flows/payoffs");
  const world = (stored, over = {}) => { const asked = []; return { asked, store: { readMany: async (env, keys) => { asked.push(keys); return new Map(keys.filter((k) => stored[k] !== undefined).map((k) => [k, { payload: typeof stored[k] === "string" ? stored[k] : JSON.stringify(stored[k]) }])); }, ...over } }; };
  const w = world({ ideas: ideas("SAA", "SBB", "SYX101"), "card:SAA": card(), "card:SBB": "{broken" }), [row] = flowsPayoffsRows({ store: w.store });
  eq([row.path, row.methods, row.auth, row.id], ["/api/flows/payoffs", ["GET"], "flows", "flows.payoffs"], "ROUTE: one GET row behind the Flows session");
  const res = await row.handler({ env: {}, ctx: null, url }), body = await res.json();
  eq(w.asked, [["ideas"], ["card:SAA", "card:SBB"]], "two trips, the ideas and then their cards by primary key, and never a fixture name off a test host");
  eq([res.status, res.headers.get("X-Payoffs-Cache"), body.rows.map((r) => r.t), body.left], [200, "miss", ["SAA"], { SBB: "no_card" }], "a card that cannot be read is left out, never guessed");
  const none = world({}), early = await flowsPayoffsRows({ store: none.store })[0].handler({ env: {}, ctx: null, url });
  eq([await early.json(), none.asked.length, early.headers.get("X-Payoffs-Cache")], [{ v: 1, status: "pending", rows: [] }, 1, "none"], "before the first night it is pending, read once and not kept");
  const empty = world({ ideas: ideas() });
  eq([(await (await flowsPayoffsRows({ store: empty.store })[0].handler({ env: {}, ctx: null, url })).json()).rows, empty.asked.length], [[], 1], "a night with no idea asks for no card");
  for (const gone of [{ readMany: async () => null }, { readMany: async (env, keys) => (keys[0] === "ideas" ? new Map([["ideas", { payload: JSON.stringify(ideas("SAA")) }]]) : null) }]) {
    let e = null;
    try { await flowsPayoffsRows({ store: gone })[0].handler({ env: {}, ctx: null, url }); } catch (x) { e = x; }
    ok(e && e.status === 503, "an unreadable store is a 503, on either trip");
  }
  eq([PAYOFFS_ROW_CEILING, PAYOFFS_TTL_S], [41, 300], "at most forty-one rows, kept five minutes");
}

const PLANTS = [
  ["the first structure instead of the engine's idea", [["s && s.id === e.ideas[0]", "s"]]],
  ["the sign of a leg lost", [["[l.side * l.qty, l.type", "[l.qty, l.type"]]],
  ["the mid for the fill", [["cost: price.fill", "cost: price.mid"]]],
  ["the model's chance for the options'", [["q: numOr(prob.popQ)", "q: numOr(prob.popP)"]]],
  ["an absent figure read as zero", [["const numOr = (v) => (finite(v) ? v : null);", "const numOr = (v) => (finite(v) ? v : 0);"]]],
  ["a bound printed where there is none", [["mp: s.profitUnbounded ? null : numOr(s.maxProfit)", "mp: numOr(s.maxProfit)"]]],
  ["the band's last value for its lowest", [["lo: band.length ? Math.min(...band)", "lo: band.length ? band[0]"]]],
  ["the return before the grade", [["(b.g === null ? -1 : b.g) - (a.g === null ? -1 : a.g) || (b.score", "(b.score"]]],
  ["the worst return first", [["(b.score === null ? -Infinity : b.score) - (a.score === null ? -Infinity : a.score)", "(a.score === null ? -Infinity : a.score) - (b.score === null ? -Infinity : b.score)"]]],
  ["a card of another session kept", [["if (card.sessionDate !== ideas.sessionDate)", "if (false)"]]],
  ["the first day of the grid for the expiry", [["last = g.days.length - 1;", "last = 0;"]]],
  ["the lowest volatility for the unchanged one", [["const flat = g.vol.indexOf(0)", "const flat = 0 * g.vol.indexOf(0)"]]],
  ["a structure with a broken leg kept", [["if (legs.some((l) => l === null) || ", "if ("]]],
  ["five legs kept", [["legsMax: 4", "legsMax: 9"]]],
  ["a missing card not counted", [['{ left[r.t] = "no_card"; continue; }', "continue;"]]],
];
const probe = (M) => {
  const bad = [], T = (name, f) => { try { if (!f()) bad.push(name); } catch { bad.push(name + " threw"); } }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const r = M.payoffRow("SYX101", card());
  T("lead", () => r.score === 0.2 && r.legs[1][0] === -1 && r.cost === 3.1 && r.q === 0.41 && r.p === 0.47 && r.lo === 31 && r.hi === 80);
  T("bounds", () => M.payoffRow("SYX101", card({ profitUnbounded: true })).mp === null);
  T("absent", () => M.payoffRow("SYX101", card({ ev: { p: null } })).ev === null);
  T("refused", () => M.payoffRow("SYX101", card({ legs: [leg("C", null, 1)] })) === null && M.payoffRow("SYX101", card({ legs: Array.from({ length: 5 }, (_, i) => leg("C", 100 + i, 1)) })) === null);
  T("order", () => same([["C1", 1, 0.9], ["B1", 2, 0.1], ["A1", 2, 0.4]].map(([t, g, score]) => ({ t, g, score })).sort(M.byRule).map((x) => x.t), ["A1", "B1", "C1"]));
  T("left", () => same(M.payoffsBody(ideas("AAA", "CCC", "DDD"), new Map([["AAA", card()], ["CCC", null], ["DDD", { ...card(), sessionDate: "2026-12-17" }]])).left, { CCC: "no_card", DDD: "other_session" }));
  T("grid", () => same(M.payoffRow("SYX101", card({ legs: [leg("P", 100, -1), leg("P", 105, 1, 1, { expiry: "2027-02-19" })], grid: { spot: [80, 90, 100], vol: [-0.05, 0, 0.05], days: [0, 28], pnl: [[[1, 2], [4, 60], [7, 8]], [[1, 2], [4, 70], [7, 8]], [[1, 2], [4, 90], [7, 8]]] } })).end, [[80, 60], [90, 70], [100, 90]]));
  return bad;
};
eq(probe(L), [], "the shipped leaf passes every probe");
for (const [title, transforms] of PLANTS) ok(probe(await loadMutated("shared/flows-payoffs.js", transforms)).length > 0, "PLANTED: " + title + " must fail a probe");

console.log("flows-payoffs: " + checks + " checks, " + PLANTS.length + " planted wrong builds fail");
