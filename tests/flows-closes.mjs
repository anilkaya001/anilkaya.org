import assert from "node:assert/strict";
import * as L from "../shared/flows-closes.js";
import { flowsClosesRows, CLOSES_ROW_CEILING, CLOSES_TTL_S } from "../server/routes/flows-closes.js";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const day = (i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const candles = (n, base = 100) => Array.from({ length: n }, (_, i) => [day(i), base + i, base + i + 1, base + i - 1, base + i + 0.123456, 1000 + i]);
const card = (n, extra = {}) => ({ sessionDate: day(n - 1), panels: { context: { candles: candles(n), ...extra } } });

{
  const r = L.closesOfCard(card(251));
  eq(r.c.length, 50, "THE LAST FIFTY CLOSES of a card of 251 sessions");
  eq([r.d, r.first, r.cut], [day(250), day(201), 0], "from the 201st session to the last, with no cut");
  eq(r.c[49], 350.1235, "each close is the fifth field of its candle, rounded to four places");
  eq(r.c[0], 301.1235, "and the series starts at the right session");
  eq(L.closesOfCard(card(30)).c.length, 30, "a card with fewer than fifty sessions gives what it holds");
  eq(L.closesOfCard(card(19)), { why: "short" }, "under twenty closes is withheld with its reason");
  eq(L.closesOfCard(null), { why: "no_card" }, "no card is no card");
  eq(L.closesOfCard({ panels: {} }), { why: "no_closes" }, "a card with no candles holds no closes");
  const shuffled = { panels: { context: { candles: candles(60).reverse() } } };
  eq(L.closesOfCard(shuffled).c, L.closesOfCard({ panels: { context: { candles: candles(60) } } }).c, "candles out of order are sorted by date");
  const bad = candles(60);
  bad[58][4] = null;
  bad[57][4] = -1;
  bad[56][0] = "2026-13-45";
  eq(L.closesOfCard({ panels: { context: { candles: bad } } }).c.length, 50, "a missing, non-positive or undated close is skipped, never read as zero");
  const brk = L.closesOfCard(card(120, { breaks: [{ date: day(100) }] }));
  eq([brk.first, brk.cut, brk.c.length], [day(100), 1, 20], "a split inside the window cuts the series at the break so no line crosses it");
  eq(L.closesOfCard(card(110, { breaks: [{ date: day(100) }] })), { why: "short" }, "and a break that leaves under twenty closes withholds the name");
  eq(L.closesOfCard(card(120, { breaks: [{ date: day(10) }] })).cut, 0, "a break before the window changes nothing");
}

{
  const isT = (t) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(t);
  eq(L.closesTickers("nvda, AAPL,nvda,msft", isT), ["AAPL", "MSFT", "NVDA"], "tickers are upper-cased, unique and sorted, so one cache key serves any order");
  eq(L.closesTickers("AAPL,<b>", isT), null, "one bad name refuses the whole ask");
  eq(L.closesTickers("", isT), null, "an empty ask is refused");
  eq(L.closesTickers(null, isT), null, "and so is a missing one");
  eq(L.closesTickers(Array.from({ length: 31 }, (_, i) => "A" + String.fromCharCode(65 + (i % 26)) + (i > 25 ? "1" : "")).join(","), isT), null, "more than thirty names is refused");
  const cards = new Map([["AAA", card(60)], ["BBB", card(10)]]);
  const body = L.closesBody(cards, ["AAA", "BBB", "CCC"], "2026-03-01");
  eq([Object.keys(body.names), body.absent, body.session, body.bars, body.v], [["AAA"], { BBB: "short", CCC: "no_card" }, "2026-03-01", 50, 1], "the body names what it has and says why it lacks the rest");
  const line = L.closesLine([100, 110, 99, 120]);
  ok(Math.abs(line.change - 0.2) < 1e-12, "the line's change is last over first less one");
  eq([line.first, line.last, line.high, line.low, line.n], [100, 120, 120, 99, 4], "and its ends, range and count");
  eq(L.closesLine([100]), null, "one close draws no line");
}

{
  let trips = 0, asked = null;
  const cards = { "card:AAA": { payload: JSON.stringify(card(251)) }, "card:BBB": { payload: "{broken" } };
  const store = { readMany: async (env, keys) => { trips++; asked = keys; return new Map(keys.filter((k) => cards[k]).map((k) => [k, cards[k]])); } };
  const [row] = flowsClosesRows({ store });
  eq([row.path, row.methods, row.auth, row.id], ["/api/flows/closes", ["GET"], "flows", "flows.closes"], "ROUTE: one GET row behind the Flows session");
  const url = (q) => new URL("https://example.org/api/flows/closes?t=" + q);
  const res = await row.handler({ env: {}, ctx: null, url: url("bbb,aaa") });
  const body = await res.json();
  eq([trips, asked], [1, ["card:AAA", "card:BBB"]], "one trip of primary keys in sorted order");
  eq([Object.keys(body.names), body.absent.BBB, body.names.AAA.c.length], [["AAA"], "no_card", 50], "a card that cannot be read is absent, never a flat line");
  eq(res.headers.get("X-Closes-Cache"), "miss", "the first read is a miss");
  for (const bad of ["", "AAPL,%3Cb%3E", "SYN101", "A".repeat(11)]) {
    let refused = null;
    try { await row.handler({ env: {}, ctx: null, url: url(bad) }); } catch (e) { refused = e; }
    ok(refused && refused.status === 400, "a bad or fixture ticker " + JSON.stringify(bad) + " is a 400 before any read");
  }
  eq(trips, 1, "and none of them touched the store");
  let gone = null;
  try { await flowsClosesRows({ store: { readMany: async () => null } })[0].handler({ env: {}, ctx: null, url: url("AAA") }); } catch (e) { gone = e; }
  ok(gone && gone.status === 503, "an unreadable store is a 503, never an empty answer");
  eq([CLOSES_ROW_CEILING, CLOSES_TTL_S], [30, 300], "at most thirty rows a read, kept five minutes");
}

const PLANTS = [
  ["the last fifty are the first fifty", "shared/flows-closes.js", [["slice(from).slice(-bars)", "slice(from).slice(0, bars)"]]],
  ["the open is read for the close", "shared/flows-closes.js", [["rows.push([k[0], k[4]])", "rows.push([k[0], k[1]])"]]],
  ["a break is drawn through", "shared/flows-closes.js", [["if (breaks.has(rows[i][0])) from = i;", "if (false) from = i;"]]],
  ["a missing close is read as zero", "shared/flows-closes.js", [["!finite(k[4]) || !(k[4] > 0)", "false"]]],
  ["a short history is drawn", "shared/flows-closes.js", [["if (kept.length < minBars) return", "if (kept.length < 1) return"]]],
  ["a bad name is skipped, not refused", "shared/flows-closes.js", [["if (!isTicker(t)) return null;", "if (!isTicker(t)) continue;"]]],
  ["the ask is not sorted", "shared/flows-closes.js", [["  out.sort();\n", ""]]],
];
const probe = (M) => {
  const bad = [];
  const r = M.closesOfCard(card(251));
  if (r.c.length !== 50 || r.c[0] !== 301.1235 || r.c[49] !== 350.1235) bad.push("fifty");
  if (M.closesOfCard(card(19)).why !== "short") bad.push("short");
  const brk = M.closesOfCard(card(120, { breaks: [{ date: day(100) }] }));
  if (brk.first !== day(100) || brk.c.length !== 20) bad.push("break");
  const gap = candles(60); gap[58][4] = null;
  const g = M.closesOfCard({ panels: { context: { candles: gap } } });
  if (g.c.length !== 50 || g.c.some((v) => !(v > 0))) bad.push("gap");
  const isT = (t) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(t);
  if (M.closesTickers("AAPL,<b>", isT) !== null) bad.push("refuse");
  if (M.closesTickers("msft,aapl", isT).join() !== "AAPL,MSFT") bad.push("sorted");
  return bad;
};
eq(probe(L), [], "the shipped leaf passes every probe");
for (const [title, file, transforms] of PLANTS) {
  const M = await loadMutated(file, transforms);
  ok(probe(M).length > 0, "PLANTED: " + title + " must fail a probe");
}

console.log("flows-closes: " + checks + " checks, " + PLANTS.length + " planted wrong builds fail");
