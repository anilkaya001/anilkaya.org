import assert from "node:assert/strict";
import { loadMutated } from "./truth/mutants.mjs";
import { rng } from "./lib/bench-world.mjs";

const LEAF = "shared/flows-market.js";
let checks = 0;
const near = (a, b, e = 1e-9) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= e * Math.max(1, Math.abs(b)));
const row = (t, over) => ({ ticker: t, net_call_premium: "1000", net_put_premium: "400", call_volume: "100", put_volume: "50", call_premium: "900", put_premium: "300", call_volume_ask_side: "60", call_volume_bid_side: "40", put_volume_ask_side: "20", put_volume_bid_side: "30", iv30d: "0.30", ...over });
const known = (v) => v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v));
const middle = (list) => { const v = list.slice().sort((a, b) => a - b); return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null; };
const dp4 = (v) => (v === null ? null : Number(v.toFixed(4)));

function judge({ marketAggregate, sessionPremium, MARKET_NOTES }) {
  const bad = [], t = (ok, why) => { checks++; if (!ok && !bad.includes(why)) bad.push(why); };
  const m = marketAggregate([row("A"), row("B", { net_call_premium: "100", net_put_premium: "900" }), row("C", { net_call_premium: "0", net_put_premium: undefined }), row("D", { net_call_premium: undefined, net_put_premium: undefined }), row("E", { net_call_premium: "500", net_put_premium: "500" })], new Map([["A", { ivRank: 0.2 }], ["B", { ivRank: 0.8 }]]), { screened: 9 });
  t(m.n === 5 && m.screened === 9, "the population and the screened count travel together");
  t(m.premium.priced === 3 && m.premium.oneLegged === 1 && m.breadth.unpriced === 2, "a name quoting one leg is counted apart and leaves every total");
  t(m.breadth.flat === 1 && m.breadth.bull === 1 && m.breadth.bear === 1, "level means two equal legs, never a leg nobody quoted");
  t(m.premium.net === -200 && m.premium.netPositive === 600 && m.premium.netNegative === 800, "net premium sums the priced names, and both directions stand apart");
  t(near(m.premium.tilt, dp4(-200 / 1400)) && m.breadth.tilt === 0, "dollars and names are two weightings of one question, and may disagree");
  t(near(m.vol.ivRankMedian, 0.5) && m.vol.ivRankQuoted === 2, "the rank's middle is a fraction over the names that carry one");

  const j = marketAggregate([{ ticker: "X", call_volume: "100", put_volume: "50" }, { ticker: "Y", call_volume: "900" }, { ticker: "Z", put_volume: "700" }]);
  t(near(j.pcr.volume, 0.5) && j.pcr.quotedVolume === 1, "put to call divides two sums over one population");
  t(near(marketAggregate([row("P", { iv30d: "0.20" }), row("Q", { iv30d: "0.30" }), row("R", { iv30d: "9.00" })]).vol.iv30dMedian, 0.3), "the volatility level is the middle name's, whatever the largest one is");
  t(marketAggregate([row("W", { net_call_premium: "1000000", net_put_premium: "0" }), ...["a", "b", "c", "d", "e", "f"].map((x) => row(x))]).premium.topShare > 0.9, "one name that is most of the premium shows as such");
  const none = marketAggregate([{ ticker: "N" }]);
  t([none.premium.net, none.premium.tilt, none.breadth.tilt, none.pcr.volume, none.aggressor.callLift, none.vol.iv30dMedian].every((v) => v === null) && none.n === 1, "what nobody quoted is null and never zero");
  t(marketAggregate(null).n === 0 && sessionPremium([], null) === null, "no rows is no population");
  t(MARKET_NOTES.population.includes("SCREENED UNIVERSE") && /not over the market/.test(MARKET_NOTES.population) && MARKET_NOTES.presence.includes("BOTH"), "the note names the population and the rule of both legs");

  for (let seed = 1; seed <= 40; seed++) {
    const r = rng(seed), some = (v, p = 0.12) => (r() < p ? [undefined, null, "", "x"][Math.floor(4 * r())] : String(v)), rows = Array.from({ length: 30 + Math.floor(60 * r()) }, (_, i) => ({
      ticker: "SYA" + (101 + i), net_call_premium: some(Math.round(4e6 * (r() - 0.5))), net_put_premium: some(Math.round(4e6 * (r() - 0.5))), call_volume: some(Math.floor(1e4 * r())), put_volume: some(Math.floor(1e4 * r())), call_premium: some(Math.floor(1e7 * r())), put_premium: some(Math.floor(1e7 * r())),
      call_volume_ask_side: some(Math.floor(5e3 * r())), call_volume_bid_side: some(Math.floor(5e3 * r())), put_volume_ask_side: some(Math.floor(5e3 * r())), put_volume_bid_side: some(Math.floor(5e3 * r())), iv30d: some((r() < 0.1 ? 0 : 0.1 + r()).toFixed(4)),
    })), got = marketAggregate(rows), both = rows.filter((q) => known(q.net_call_premium) && known(q.net_put_premium)), nets = both.map((q) => Number(q.net_call_premium) - Number(q.net_put_premium)), sum = (list) => list.reduce((a, b) => a + b, 0), gross = sum(nets.map(Math.abs));
    t(got.premium.priced === both.length && near(got.premium.net, Math.round(sum(nets))) && got.breadth.bull === nets.filter((v) => v > 0).length && got.breadth.bear === nets.filter((v) => v < 0).length && got.breadth.bull + got.breadth.bear + got.breadth.flat + got.breadth.unpriced === rows.length, "every name falls in one class and the classes add to the universe");
    t(near(got.premium.netPositive - got.premium.netNegative, got.premium.net, 1e-6) && near(got.premium.tilt, dp4(sum(nets) / gross)), "the two directions net to the total");
    const pair = (a, b) => rows.filter((q) => known(q[a]) && known(q[b])), ratio = (a, b) => { const p = pair(a, b), d = sum(p.map((q) => Number(q[b]))); return d > 0 ? sum(p.map((q) => Number(q[a]))) / d : null; };
    t(near(got.pcr.volume, dp4(ratio("put_volume", "call_volume"))) && near(got.pcr.premium, dp4(ratio("put_premium", "call_premium"))) && got.pcr.quotedVolume === pair("put_volume", "call_volume").length, "both ratios keep to the names that quote both sides");
    const sides = ["call_volume_ask_side", "call_volume_bid_side", "put_volume_ask_side", "put_volume_bid_side"], full = rows.filter((q) => sides.every((k) => known(q[k]))), at = (k) => sum(full.map((q) => Number(q[k])));
    t(got.aggressor.quoted === full.length && near(got.aggressor.callLift, dp4(at(sides[0]) / (at(sides[0]) + at(sides[1])))) && near(got.aggressor.putLift, dp4(at(sides[2]) / (at(sides[2]) + at(sides[3])))), "the ask share of volume counts the names that state all four sides");
    t(near(got.vol.iv30dMedian, dp4(middle(rows.filter((q) => known(q.iv30d) && Number(q.iv30d) > 0).map((q) => Number(q.iv30d))))), "a volatility of zero is not a volatility");
    const funds = { status: "ok", rows: { SPY: { cp: 5e6, pp: 3e6 }, QQQ: { cp: 1e6, pp: null }, SYA101: { cp: 9e9, pp: 9e9 } } }, whole = sessionPremium(rows, funds), own = rows.filter((q) => known(q.call_premium) && known(q.put_premium));
    const twice = own.some((q) => q.ticker === "SYA101");
    t(whole.stocks.n === own.length && whole.stocks.calls === sum(own.map((q) => Number(q.call_premium))) && (!twice || whole.funds.calls === 5e6) && whole.total === whole.stocks.calls + whole.stocks.puts + whole.funds.calls + whole.funds.puts, "the session's total adds each name once, and a fund with a missing side not at all");
  }
  return bad;
}

const bad = judge(await loadMutated(LEAF));
assert.deepEqual(bad, [], "the market level");

const PLANTED = [
  ["a missing leg read as zero", "if (call === null || put === null) { oneLegged++; continue; }", "if (call === null || put === null) oneLegged++;"],
  ["calls and puts added", "nu.push(call - put);", "nu.push(call + put);"],
  ["a level name counted as bought", "else if (v < 0) { netNegative += -v; bear++; } else flat++;", "else if (v < 0) { netNegative += -v; bear++; } else bull++;"],
  ["put to call over two populations", "if (a === null || b === null) continue;\n    num += a; den += b; n++;", "num += a || 0; den += b || 0; if (a !== null && b !== null) n++;"],
  ["the tilt over names and not dollars", "tilt: gross > 0 ? round(net / gross, 4) : null,", "tilt: gross > 0 ? round((bull - bear) / nu.length, 4) : null,"],
  ["a zero volatility in the median", ".filter((v) => v !== null && v > 0)", ".filter((v) => v !== null)"],
  ["the ask share over the bid", "ask / (ask + bid)", "ask / bid"],
  ["no premium published as zero", "net: nu.length ? Math.round(net) : null,", "net: Math.round(net),"],
  ["a stock counted again among the funds", "if (seen.has(ticker)) continue;\n      other.of++;", "other.of++;"],
];
for (const [name, from, to] of PLANTED) {
  let found;
  try { found = judge(await loadMutated(LEAF, [[from, to]])); } catch (error) { found = ["threw " + error.message]; if (/did not apply/.test(error.message)) throw error; }
  assert.ok(found.length, "PLANTED WRONG BUILD NOT CAUGHT: " + name);
}
console.log(`flows-market: ${checks} checks, ${PLANTED.length} planted wrong builds caught.`);
