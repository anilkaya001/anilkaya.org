import { median, mulberry32 } from "../shared/flows-stats.js";
import { SESSION_DAYS, addSessions, nextSession, previousSession, sessionIndex } from "../shared/flows-calendar.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { aheadRead, breadthRead, indexRead, sectorRead, stocksOf, tideRead, volRead } from "../shared/flows-day-story.js";
import * as D from "../shared/flows-market-dossier.js";
import * as L from "../shared/flows-market-live.js";
import * as C from "../shared/flows-contracts.js";
import { SECTORS, WORLDS, WORLD_SESSION, marketWorld } from "./lib/market-worlds.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " is not " + JSON.stringify(b));
const S = WORLD_SESSION;
const near = (a, b, tol = 1e-6) => typeof a === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const f = (d, id) => { const [kind, k] = id.split("."); return d.packets[kind].facts.find((x) => x.k === k) || null; };
const v = (d, id) => { const x = f(d, id); return x ? x.v : null; };
const SPECS = [...Object.values(WORLDS).slice(0, 7).map((w) => w.spec), ...Array.from({ length: 14 }, (_, i) => ({ seed: 100 + i, index: (i % 7) * 0.6 - 1.7, small: (i % 5) * 0.7 - 1.3, up: 0.3 + (i % 9) * 0.05, tide: 0.05 + (i % 10) * 0.1, iv: (i % 6) * 0.7 - 1.6, ivUp: 0.2 + (i % 7) * 0.1, realised: 0.1 + (i % 4) * 0.07 })),
  { seed: 31, index: 1.4, up: 0.66, tide: 0.7, sectors: { Technology: { move: 0.024, net: -1.4e8 }, Energy: { move: -0.012, net: 3e7 } } }, { seed: 32, index: -0.9, up: 0.4, tide: 0.35, sectors: { Healthcare: { move: -0.018, net: 9e7 } } },
  { seed: 33, funds: { SPY: { sum: -2.11e10, z: -2.64, last: -1.92e9, late: 0 }, QQQ: { sum: 4.3e9, z: 1.21, n: 120, late: 2 }, IWM: { sum: 7e8, z: 0.9, n: 119 } } }, { seed: 34, funds: { SPY: { late: 3 }, QQQ: { late: 4 }, IWM: { late: 3 } } }];

const usualDay = (xs) => { const m = median(xs); return 1.4826 * median(xs.map((x) => Math.abs(x - m))); };
const returnsOf = (rows) => rows.slice(1).map((r, i) => Math.log(r / rows[i]));

function battery(M) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  for (const spec of SPECS) {
    const w = marketWorld(spec), i = w.input, d = M.buildMarketDossier(i, { session: S, generatedAt: "2026-12-18T22:30:00.000Z" }), at = "seed " + w.spec.seed + " index " + w.spec.index + ": ";
    if (!d) { need(false, at + "no dossier"); continue; }
    const closes = i.tide.days.map((r) => r[4]), rets = returnsOf(closes), usual = usualDay(rets.slice(0, -1)), last = rets[rets.length - 1];
    need(near(v(d, "index.day"), Math.exp(last) - 1), at + "the index's day");
    need(near(v(d, "index.times"), Math.abs(last) / usual, 1e-5), at + "over its usual day");
    const spy = returnsOf(i.spy.panels.context.candles.map((r) => r[4])), iwm = returnsOf(i.iwm.panels.context.candles.map((r) => r[4])), gaps = iwm.map((r, k) => r - spy[k]);
    need(near(v(d, "index.spyDay"), Math.exp(spy[spy.length - 1]) - 1) && near(v(d, "index.spyTimes"), Math.abs(spy[spy.length - 1]) / usualDay(spy.slice(0, -1)), 1e-5), at + "SPY's day");
    need(near(v(d, "index.sizeTimes"), Math.abs(gaps[gaps.length - 1]) / usualDay(gaps.slice(0, -1)), 1e-5), at + "small against large");
    need(near(v(d, "index.sizeGap"), 100 * (Math.exp(iwm[iwm.length - 1]) - Math.exp(spy[spy.length - 1])), 1e-5), at + "the size gap in points");
    const u = i.universe, stocks = u.t.map((t, k) => ({ t, chg: u.cols.chg[k] / 1e4, cap: u.cols.mcap[k] * 1e8, dv: (u.cols.iv30[k] - u.cols.iv30p[k]) / 1000, sec: SECTORS[u.sec[k]] }));
    need(near(v(d, "breadth.up"), stocks.filter((s) => s.chg > 0).length / stocks.length), at + "breadth");
    const cap = stocks.reduce((a, s) => a + s.cap, 0), day = stocks.reduce((a, s) => a + s.cap * s.chg, 0) / cap;
    need(near(v(d, "breadth.cap"), day, 1e-5) && near(v(d, "breadth.equal"), stocks.reduce((a, s) => a + s.chg, 0) / stocks.length, 1e-5), at + "the two weighted days");
    const side = stocks.filter((s) => s.chg * day > 0).map((s) => ({ ...s, part: Math.abs(s.cap * s.chg) })).sort((a, b) => b.part - a.part), gross = side.reduce((a, s) => a + s.part, 0);
    need(near(v(d, "breadth.five"), side.slice(0, 5).reduce((a, s) => a + s.part, 0) / gross, 1e-5), at + "what five names carried");
    need(v(d, "breadth.lead") === side[0].t && near(v(d, "breadth.leadShare"), side[0].part / gross, 1e-5), at + "the name that led it");
    need(near(f(d, "breadth.leadShare").ref, side[0].cap / cap, 1e-5), at + "against its weight");
    const nets = i.tide.days.map((r) => r[3]), net = nets[nets.length - 1];
    need(v(d, "tide.net") === net && near(v(d, "tide.year"), nets.slice(0, -1).filter((x) => x < net).length / (nets.length - 1), 1e-5), at + "the tide in its year");
    const path = i.pulse.tide.points.filter((p) => p.t.slice(11, 16) >= "09:30").map((p) => ({ t: p.t, n: p.callPrem - p.putPrem })), lo = path.reduce((a, b) => (b.n < a.n ? b : a)), hi = path.reduce((a, b) => (b.n > a.n ? b : a));
    need(near(v(d, "tide.low"), lo.n) && near(v(d, "tide.high"), hi.n), at + "the session's low and high");
    need(i.pulse.tide.points.length > path.length + 20 && d.art.tide.t0 === new Date(path[0].t).toISOString(), at + "A SESSION STARTS AT ITS OPEN, whatever the feed's series holds before it");
    const trt = (iso) => new Date(Date.parse(iso) + 3 * 3600000).toISOString().slice(11, 16) + " TRT";
    need(v(d, "tide.lowAt") === trt(lo.t) && v(d, "tide.highAt") === trt(hi.t), at + "their times in TRT");
    need(near(v(d, "tide.range"), Math.min(1, Math.max(0, (net - lo.n) / (hi.n - lo.n))), 1e-5), at + "where it closed in its range");
    const mid = median(nets.slice(0, -1).map(Math.abs)), run = v(d, "tide.range") < 0.5 ? net - hi.n : net - lo.n;
    need(near(v(d, "tide.run"), run) && near(v(d, "tide.runTimes"), Math.abs(run) / mid, 1e-5), at + "the run into the close");
    need(near(v(d, "vol.median"), 100 * median(stocks.map((s) => s.dv)), 1e-5), at + "the median volatility change in points");
    need(near(v(d, "vol.up"), stocks.filter((s) => s.dv > 1e-9).length / stocks.length), at + "the share it rose at");
    const c = i.regime.volCurve.byIndex.SPY, iv = (n) => c.iv[c.tenors.indexOf(n)];
    need(near(v(d, "vol.slope"), 100 * (iv(90) - iv(30)), 1e-5), at + "the term slope, far less near");
    need(near(v(d, "vol.premium"), 100 * (iv(30) - c.rv20), 1e-5), at + "implied less realised");
    need(near(v(d, "vol.year"), c.ivp / 100), at + "SPY's volatility year");
    const rows = SECTORS.map((sector) => { const own = stocks.filter((s) => s.sec === sector), r = i.regime.sectors.rows.find((x) => x.sector === sector); return { sector, move: own.reduce((a, s) => a + s.cap * s.chg, 0) / own.reduce((a, s) => a + s.cap, 0), net: r.ncp - r.npp }; });
    const total = rows.reduce((a, r) => a + Math.abs(r.net), 0), best = rows.reduce((a, b) => (b.move > a.move ? b : a)), worst = rows.reduce((a, b) => (b.move < a.move ? b : a));
    need(v(d, "sectors.best") === best.sector && v(d, "sectors.worst") === worst.sector && near(v(d, "sectors.spread"), 100 * (best.move - worst.move), 1e-5), at + "the sectors' order");
    const turned = rows.filter((r) => Math.abs(r.net) / total >= 0.05 && Math.abs(r.move) >= 0.0025 && r.net * r.move < 0).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    need(v(d, "sectors.against") === turned.length && v(d, "sectors.turn") === (turned[0] ? turned[0].sector : null) && v(d, "sectors.turnNet") === (turned[0] ? turned[0].net : null), at + "sectors whose premium went the other way");
    const a = i.alerts.rows, sums = new Map();
    a.forEach((r) => sums.set(r.t, (sums.get(r.t) || 0) + r.prem));
    const all = a.reduce((n, r) => n + r.prem, 0), top = [...sums.values()].sort((x, y) => y - x);
    need(near(v(d, "flagged.five"), top.slice(0, 5).reduce((n, x) => n + x, 0) / all, 1e-5) && near(v(d, "flagged.sameDay"), a.filter((r) => r.exp === S).reduce((n, r) => n + r.prem, 0) / all, 1e-5), at + "the flagged windows");
    const byFund = i.regime.fundFlows.byEtf, late = (r) => sessionIndex(S) - sessionIndex(r.date), when = Object.values(byFund).filter((r) => late(r) <= 3).map((r) => r.date).sort().pop();
    need(d.packets.funds.session === when && d.packets.funds.usable, at + "fund money carries its own date");
    for (const [t, r] of Object.entries(byFund)) {
      const own = (k) => f(d, "funds." + t.toLowerCase() + k), sum = own("Sum"), place = own("Place"), day = own("Day"), on = late(r) <= 3, best = late(r) ? 2 : 3;
      need(on ? Boolean(sum && day) && sum.v === r.cum20Usd && day.v === r.changeUsd && day.grade === 1 && (sum.day || when) === r.date : !sum && !day, at + t + "'s shares created or redeemed, on their own date");
      need(on && r.n >= 120 ? Boolean(place) && near(place.v, r.z20) && place.grade === best && sum.grade === best : !place && (!sum || sum.grade === 1), at + t + "'s money in its own year");
    }
    const names = i.track.names, k = names.filter((n) => Math.abs(n.s[40]) > 1 && Math.abs(n.s[41]) > 1);
    need(near(v(d, "boards.turned"), k.filter((n) => n.s[40] * n.s[41] < 0).length / k.length, 1e-5), at + "names that changed side");
    const g = w.spec.gamma === null ? null : i.spy.panels.levels.zeroGamma;
    if (g) need(near(v(d, "dealers.spyGap"), Math.log(i.spy.panels.context.candles[251][4] / g.px) / usualDay(spy.slice(0, -1)), 1e-4), at + "the flip in usual days");
    const due = aheadRead(i.events, S);
    need(due ? v(d, "calendar.release") === due.release : v(d, "calendar.release") === null, at + "the next release is the brief's own");
  }
  return bad;
}

{
  const bad = battery(D);
  ok(!bad.length, "EVERY MEASURE AGAINST ITS OWN RECOMPUTATION: " + bad.slice(0, 6).join("; "));
  checks += SPECS.length * 30;
}

for (const spec of SPECS) {
  const w = marketWorld(spec), i = w.input, d = D.buildMarketDossier(i, { session: S }), stocks = stocksOf(i.universe, S), nd = indexRead(i.tide, S), t = tideRead(i.tide, S, nd), b = breadthRead(stocks), vol = volRead(stocks), sec = sectorRead(i.regime, stocks, S);
  ok(near(v(d, "index.day"), nd.move) && near(v(d, "index.times"), nd.ratio) && v(d, "index.since") === nd.since, "the brief's index, to the figure");
  ok(v(d, "tide.net") === t.net && near(v(d, "tide.year"), t.below) && v(d, "tide.since") === t.since, "the brief's tide");
  ok(near(v(d, "breadth.up"), b.up) && near(v(d, "breadth.down"), b.down), "the brief's breadth");
  if (vol) ok(near(v(d, "vol.median"), vol.points), "the brief's volatility");
  if (sec) ok(D.sectorRows(i.regime, stocks, S).some((r) => r.sector === sec.sector && near(r.move, sec.move) && r.net === sec.net), "the brief's sector is one of the rows");
}

{
  const w = marketWorld({ index: 1.2 }), base = D.buildMarketDossier(w.input, { session: S });
  ok(D.marketReady(base) && base.order.length === 12 && Object.keys(base.packets).length === 12, "twelve packets, one of each kind");
  for (const [k, p] of Object.entries(base.packets)) {
    ok(["ok", "partial", "withheld"].includes(p.status) && p.kind === k && p.id === k && p.session === (k === "funds" ? previousSession(S) : S) && Array.isArray(p.facts), k + " carries the packet model's fields");
    for (const x of p.facts) ok(typeof x.k === "string" && typeof x.label === "string" && x.label.length > 0 && typeof x.display === "string" && x.display.length > 0 && Number.isInteger(x.grade) && x.grade >= 1 && x.grade <= 3 && "note" in x && "unit" in x, k + "." + x.k + " is a whole fact");
  }
  const claims = [...D.marketIndex(base).values()].filter((x) => x.grade >= 2 && typeof x.v === "number");
  ok(claims.every((x) => x.note || x.ref || ["move", "points", "usd", "count", "sessions", "priced", "usual", "level", "price"].includes(x.unit)), "a fact graded two or more carries its yardstick");
  const kindOf = { tide: ["index", "tide"], pulse: ["tide"], universe: ["breadth", "vol", "sectors", "groups"], regime: ["sectors", "vol", "funds"], alerts: ["flagged"], events: ["calendar"], relations: ["groups"], track: ["boards"], macro: ["rates"], spy: ["index", "dealers"], dispersion: ["vol"] };
  for (const [key, kinds] of Object.entries(kindOf)) {
    const less = D.buildMarketDossier({ ...w.input, [key]: undefined }, { session: S });
    for (const k of D.MARKET_KINDS) if (!kinds.includes(k) && !(key === "spy" && k === "dealers")) eq(less.packets[k].facts, base.packets[k].facts, "without " + key + ", " + k + " is untouched");
    ok(kinds.some((k) => less.packets[k].status !== "ok"), "without " + key + " a packet says so");
    const old = { ...w.input[key], sessionDate: previousSession(S) };
    if (["pulse"].includes(key)) old.tide = { ...old.tide, date: previousSession(S) };
    const late = D.buildMarketDossier({ ...w.input, [key]: old }, { session: S });
    if (!["tide", "spy", "dispersion", "pulse", "macro"].includes(key)) for (const k of kinds.slice(0, 1)) ok(late.packets[k].status === "withheld" || late.packets[k].facts.length < base.packets[k].facts.length, "a row of an earlier session is not read as today's: " + key);
  }
  const none = D.buildMarketDossier({}, { session: S });
  ok(D.MARKET_KINDS.every((k) => none.packets[k].status === "withheld" && none.packets[k].reason) && D.marketUnknown(none).length === 12, "with nothing stored every packet is withheld, with its reason");
  ok(D.buildMarketDossier(w.input, { session: "2026-13-40" }) === null && D.buildMarketDossier(w.input, {}) === null, "no session, no dossier");
  const broken = D.buildMarketDossier({ ...w.input, relations: { sessionDate: S, get t() { throw new Error("torn"); } }, log: () => {} }, { session: S });
  ok(broken.packets.groups.status === "withheld" && broken.packets.tide.status === "ok", "one packet that throws costs that packet alone");
}

const CONTRACT = "shared/flows-contracts.js", PACKETS = "const MARKET_PACKETS = Object.freeze([";
function contractBattery(M) {
  const w = marketWorld({ index: 1.2 }), whole = D.buildMarketDossier(w.input, { session: S, generatedAt: "2026-12-18T22:30:00.000Z" }), at = (d) => M.validate("market-dossier", d, { allowSynthetic: true }), bad = [];
  if (!at(whole).ok) bad.push("a whole dossier is refused: " + JSON.stringify(at(whole).structural));
  for (const k of D.MARKET_KINDS) {
    const { [k]: gone, ...rest } = whole.packets, torn = { ...gone, facts: gone.facts.length ? [{ ...gone.facts[0], display: "" }] : [{ k: "x" }] };
    if (at({ ...whole, packets: rest }).ok) bad.push("a dossier without " + k + " passes");
    if (at({ ...whole, packets: { ...whole.packets, [k]: torn } }).ok) bad.push("a torn " + k + " passes");
  }
  return bad;
}
{
  const bad = contractBattery(C);
  ok(!bad.length, "THE PAYLOAD CONTRACT HOLDS EVERY PACKET THE READER NEEDS: " + bad.join("; "));
  checks += 2 * D.MARKET_KINDS.length;
  const eleven = await loadMutated(CONTRACT, [[PACKETS + "\"index\", \"breadth\", \"funds\",", PACKETS + "\"index\", \"breadth\","]]);
  ok(contractBattery(eleven).length > 0, "a planted wrong contract passes: eleven packets of twelve");
}

{
  const w = marketWorld({ index: -1.1 }), cut = D.buildMarketDossier(w.input, { session: S }), later = nextSession(S);
  const tide = { ...w.input.tide, days: [...w.input.tide.days, [later, 9e8, -9e8, 1.8e9, 9999, 600]] }, spy = structuredClone(w.input.spy);
  spy.panels.context.candles.push([later, 900, 900, 900, 900, 1]);
  const seen = D.buildMarketDossier({ ...w.input, tide, spy }, { session: S });
  eq(seen.packets.tide.facts, cut.packets.tide.facts, "NO DAY AFTER THE SESSION IS READ: the tide");
  eq(seen.packets.index.facts, cut.packets.index.facts, "nor the closes");
}

{
  const at = (gamma) => D.buildMarketDossier(marketWorld({ gamma }).input, { session: S });
  ok(f(at({ at: 2e9 }), "dealers.spyGamma").display === "$2.00B" && /long gamma/.test(f(at({ at: 2e9 }), "dealers.spyGamma").label), "long gamma, said without a sign");
  ok(/short gamma/.test(f(at({ at: -2e9, flip: 1.02 }), "dealers.spyGamma").label) && v(at({ at: -2e9, flip: 1.02 }), "dealers.spyGamma") === -2e9, "short gamma keeps its sign in the figure");
  const clash = at({ at: 2e9, book: -5e8 });
  ok(v(clash, "dealers.spyGamma") === null && v(clash, "dealers.spyFlip") === null && clash.packets.dealers.withheld.some((x) => x.k === "spyGamma" && /disagree/.test(x.reason)), "TWO SIGNS FOR ONE BOOK: neither is printed, and the packet says why");
  ok(!clash.art.gamma || clash.art.gamma.every((g) => g.t !== "SPY"), "nor drawn");
  const two = marketWorld({}).input;
  two.spy.panels.levels.zeroGamma.count = 3;
  ok(v(D.buildMarketDossier(two, { session: S }), "dealers.spyFlip") === null, "a book that crosses zero three times has no one flip");
  const x = D.buildMarketDossier(marketWorld({ expiries: [0.05, 0.31, 0.2, 0.1] }).input, { session: S });
  ok(v(x, "dealers.expiry") === D.dayOnSaid(addSessions(S, 6)) && v(x, "dealers.roll") === 0.31, "the next expiry that takes a tenth of the book");
  const y = D.buildMarketDossier(marketWorld({ expiries: [0.03, 0.06, 0.04, 0.09] }).input, { session: S });
  ok(v(y, "dealers.roll") === 0.06, "with none that large, the largest of the next ten sessions");
  const press = { v: 1, sessionDate: S, spot: 500, scale: 1e6, x: [480, 490, 500, 510], days: [S, nextSession(S)], gamma: [[1, 2, 3, 4], [5, 6, -700, 8]] };
  ok(v(D.buildMarketDossier({ ...marketWorld({}).input, press }, { session: S }), "dealers.trade") === -7e8, "the trade at the next close, read at the spot");
  ok(D.pressTrade({ ...press, sessionDate: previousSession(S) }, S) === null && D.pressTrade(undefined, S) === null, "and none without tonight's field");
}

{
  const w = marketWorld({}), stale = structuredClone(w.input.macro), old = previousSession(S);
  stale.rates.curve.forEach((r) => { r[2] = old; });
  Object.values(stale.fx.pairs).forEach((p) => { p.last[0] = old; });
  stale.commodities.wti.last[0] = previousSession(old);
  const d = D.buildMarketDossier({ ...w.input, macro: stale }, { session: S });
  eq([d.packets.rates.status, d.packets.rates.reason, d.packets.rates.session], ["withheld", "the feed's series stop at " + D.dayOnSaid(old), old], "RATES A DAY OLD ARE WITHHELD, with the day they stop at");
  const good = D.buildMarketDossier(w.input, { session: S });
  ok(f(good, "rates.ten").display === "4.4%" && f(good, "rates.tenMonth").display === "+0.2 points" && f(good, "rates.dollar").display === "83%" && f(good, "rates.crude").display === "\u22121.2%", "dated the session, they are read");
}

{
  const of = (funds) => D.buildMarketDossier(marketWorld({ funds }).input, { session: S }), all = (o) => ({ SPY: o, QQQ: o, IWM: o }), d = of({ SPY: { sum: -2.11e10, z: -2.64, late: 0 }, QQQ: { sum: 4.3e9, late: 2 } });
  eq([f(d, "funds.spySum").display, f(d, "funds.spyPlace").display, f(d, "funds.iwmPlace").display], ["\u2212$21.1B", "\u22122.6 sd", "\u22120.3 sd"], "fund money and its place, as they print");
  eq([D.marketIndex(d).get("funds.spySum").here, D.marketIndex(d).get("funds.qqqSum").session, d.art.funds[0]], [true, addSessions(S, -2), ["SPY", -264, -21100]], "each fund stands on its own date, and is drawn at its own place");
  const old = of(all({ late: 4 })), none = of(null), next = of(all({ day: nextSession(S) }));
  eq([old.packets.funds.status, old.packets.funds.reason], ["withheld", "the feed's fund shares stop at " + D.dayOnSaid(addSessions(S, -4))], "FUND SHARES FOUR SESSIONS OLD ARE WITHHELD, with the day they stop at");
  ok(none.packets.funds.status === "withheld" && next.packets.funds.status === "withheld" && none.packets.funds.reason === "the feed gave no fund shares" && !none.art.funds, "with none, or with a day that has not come, the packet says so");
  const short = of({ QQQ: { n: 119 } });
  ok(short.packets.funds.withheld.some((x) => x.k === "qqqPlace" && /fewer than 120/.test(x.reason)) && short.art.funds.find((r) => r[0] === "QQQ")[1] === null, "UNDER 120 EARLIER SUMS NO PLACE IS GIVEN, and none is drawn");
}

{
  let prior = null, day = addSessions(S, -30), last = null;
  const seen = [];
  while (day && day <= S) {
    const w = marketWorld({ session: day, seed: 500 + sessionIndex(day), up: 0.35 + ((sessionIndex(day) * 7) % 30) / 100, iv: ((sessionIndex(day) * 5) % 11) / 5 - 1 });
    last = D.buildMarketDossier({ ...w.input, prior }, { session: day });
    const p = f(last, "breadth.up");
    seen.push([p.v, p.place || null, p.grade]);
    if (day === S) {
      const again = D.buildMarketDossier({ ...w.input, prior: last }, { session: day });
      eq(again.hist, last.hist, "a second run of one night replaces its own row in the ledger");
      eq(f(again, "breadth.up").place, p.place, "and is not placed against itself");
    }
    prior = JSON.parse(JSON.stringify(last));
    day = nextSession(day);
  }
  ok(seen.slice(0, 20).every((x) => x[1] === null && x[2] === 2), "UNDER TWENTY SESSIONS NO PLACE IS GIVEN");
  ok(seen.slice(20).every((x) => x[1] !== null && x[2] === 3), "from twenty on a figure stands in its own history, graded three");
  const i = seen.length - 1, past = seen.slice(0, i).map((x) => Math.round(1000 * x[0])), now = Math.round(1000 * seen[i][0]);
  ok(near(seen[i][1].p, Math.round(1000 * (past.filter((x) => x < now).length + past.filter((x) => x === now).length / 2) / past.length) / 1000) && seen[i][1].n === past.length, "the place is the share of past sessions below it");
  ok(/of the past 30 sessions$/.test(f(last, "breadth.up").note), "and the note says so: " + f(last, "breadth.up").note);
}

const bytesOf = (d) => new TextEncoder().encode(JSON.stringify(d)).length;
const WIDE = { up: [260, 740], down: [260, 740], five: [420, 540], lead: [120, 240], iv: [-180, 180], ivUp: [200, 800], slope: [50, 350], premium: [-1200, 600], corr: [200, 360], spread: [140, 360], against: [0, 3], flag5: [800, 900], flag1: [70, 150], flagDay: [15, 65], spyGap: [-260, 260], qqqGap: [-260, 260] };
const wideWorld = (seed) => marketWorld({ seed, names: 796, index: -1.6, up: 0.38, tide: 0.12, gamma: { at: -4.31e9, flip: 1.012 } });
function pastLedger(hist, n, rand) {
  const d = [];
  for (let day = previousSession(S); d.length < n; day = previousSession(day)) d.unshift(day);
  return { hist: { d, ...Object.fromEntries(Object.keys(hist).filter((k) => k !== "d").map((k) => { const [lo, hi] = WIDE[k] || [-9999, 9999]; return [k, d.map(() => Math.round(lo + rand() * (hi - lo)))]; })) } };
}
function sizeBattery(M) {
  const bad = [], rand = mulberry32(91), need = (c, m) => { if (!c && bad.length < 8) bad.push(m); };
  for (let i = 0; i < 6; i++) {
    const w = wideWorld(400 + i), one = M.buildMarketDossier(w.input, { session: S }), full = M.buildMarketDossier({ ...w.input, prior: pastLedger(one.hist, 59, rand) }, { session: S, generatedAt: "2026-12-18T22:30:00.000Z" });
    need(Object.values(full.packets).every((p) => p.status !== "withheld"), "all twelve packets are read");
    need(full.hist.d.length === 60 && !full.cut && bytesOf(full) <= 30000, "A FULL LEDGER AND TWELVE PACKETS OF 796 STOCKS FIT WITHOUT A CUT: " + full.hist.d.length + " sessions, " + bytesOf(full) + " bytes");
    for (const cap of [26000, 22000, 19500, 18000, 16500, 9000]) {
      const cut = M.fitMarket(full, cap), size = bytesOf(cut), n = cut.hist.d.length, lengths = new Set(Object.values(cut.hist).map((xs) => xs.length));
      need(JSON.stringify(cut.packets) === JSON.stringify(full.packets), "no fact is cut");
      need(n >= 20 && lengths.size === 1 && cut.hist.d[n - 1] === S && JSON.stringify(cut.hist.d) === JSON.stringify(full.hist.d.slice(-n)), "THE LEDGER KEEPS ITS NEWEST TWENTY SESSIONS AT LEAST: " + n + " at " + cap);
      need(size <= cap || (n === 20 && !cut.art.groups && !cut.art.index && !cut.art.tide.path), "it is cut until it fits: " + size + " of " + cap);
      need(n === 60 || (!cut.art.index && !cut.art.tide.path), "the pictures go before the memory");
      need(size > 30000 || (Array.isArray(cut.cut) && cut.cut.length > 0 && (n === 60 || cut.cut.some((x) => x === "the ledger's oldest " + (60 - n) + " sessions"))), "and says what was cut: " + JSON.stringify(cut.cut));
    }
  }
  return bad;
}
{
  const bad = sizeBattery(D);
  ok(!bad.length, "THE SIZE OF A REAL NIGHT: " + bad.join("; "));
  checks += 6 * 32;
}

{
  const w = marketWorld({}), d = D.buildMarketDossier(w.input, { session: S }), same = D.buildMarketDossier(w.input, { session: S, generatedAt: "2030-01-01T00:00:00Z" });
  ok(d.print === same.print && /^[0-9a-f]{8}$/.test(d.print), "the fingerprint is the facts', not the clock's");
  const other = structuredClone(d);
  other.packets.tide.facts[0].display = "+$1";
  ok(D.marketPrint(other) !== d.print, "and moves with a printed figure");
  const context = structuredClone(d);
  context.packets.flagged.facts.forEach((x) => { x.display = "x"; });
  eq(D.marketPrint(context), d.print, "a context figure does not move it");
}

const liveRows = (session, o = {}) => {
  const fields = ["px", "prev", "chg", "iv30", "iv30p"], rows = { SPY: [505, 500, o.spy ?? 0.01, 0.14, 0.15], QQQ: [606, 600, o.qqq ?? 0.012, 0.2, 0.21], IWM: [201, 200, o.iwm ?? 0.005, 0.22, 0.23], GLD: [300, 300, 0.09, 0.2, 0.4] };
  for (let i = 0; i < 90; i++) rows["SYL" + (101 + i)] = [100, 100, (i < (o.up ?? 60) ? 1 : -1) * (0.002 + i / 9000), 0.3 + (i < 30 ? 0.01 : -0.006), 0.3];
  const t = Array.from({ length: 36 }, (_, i) => new Date(Date.parse(session + "T14:00:00Z") + i * 300000).toISOString()), net = t.map((_, i) => (i < 6 ? 9e9 : (o.net ?? 2e8) * ((i - 6) / 29) - 1e7));
  const breadth = { session, sectors: { rows: Object.fromEntries(SECTORS.map((s, i) => [s, { status: "ok", net: [0, i === 4 ? -9e7 : 1e7] }])) } };
  return {
    strips: { session, fields, rows }, breadth, vol: { session, index: { SPY: { status: "ok", date: session, v1: 0.12, v7: 0.13, v30: 0.14, v90: 0.16, v365: 0.18, rv: 0.2 } } },
    market: { session, tide: { status: "ok", date: session, t, net }, sectors: { status: "ok", rows: [["SPY", 0.01], ["XLB", 0.004], ["XLC", 0.012], ["XLY", 0.002], ["XLP", -0.011], ["XLE", 0.021], ["XLF", 0.003], ["XLV", -0.004], ["XLI", 0.006], ["XLRE", -0.002], ["XLK", 0.015], ["XLU", -0.006]].map(([etf, chg]) => ({ etf, name: etf, chg, net: 5 })) } },
    alerts: { session, sessionDate: session, readAt: session + "T20:00:00Z", rows: Array.from({ length: 80 }, (_, i) => ({ t: "SYL" + (101 + (i % 20)), prem: 1e6 + i, exp: i % 4 ? "2027-01-15" : session })) },
  };
};

function liveBattery(X) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  const night = JSON.parse(JSON.stringify(D.buildMarketDossier(marketWorld({ index: 0.9 }).input, { session: S }))), T = nextSession(S), rows = liveRows(T), now = Date.parse(T + "T17:00:00Z"), late = Date.parse(T + "T21:30:00Z");
  const mid = X.liveMarket(night, rows, { session: T, slot: "mid", now }), close = X.liveMarket(night, rows, { session: T, slot: "close", now: late });
  if (!mid || !close) return ["no live dossier"];
  need(close.session === T && close.slot === "close" && close.label === "QQQ" && D.marketReady(close), "a dossier of the live session");
  need(v(close, "index.day") === 0.012 && /^QQQ/.test(f(close, "index.day").label), "the live index is QQQ by name");
  need(near(v(close, "index.times"), Math.log(1.012) / night.base.QQQ.u, 1e-5), "over the usual day the night stored");
  need(near(v(close, "index.sizeGap"), -0.5, 1e-6) && near(v(close, "index.sizeTimes"), Math.abs(Math.log(1.005 / 1.01)) / night.base.size, 1e-4), "small against large");
  need(near(v(close, "breadth.up"), 60 / 90) && f(close, "breadth.up").label.includes("90 names read live"), "breadth over the stocks read live, no fund among them");
  need(near(v(close, "vol.median"), -0.6, 1e-6) && near(v(close, "vol.up"), 30 / 90), "their volatility");
  need(near(v(close, "vol.slope"), 2, 1e-6) && near(v(close, "vol.premium"), -6, 1e-6), "SPY's live curve");
  const net = rows.market.tide.net[35], year = night.art.tide.year;
  need(v(close, "tide.net") === net && near(v(close, "tide.year"), year.filter((x) => x < net / 1e6).length / year.length, 1e-5), "the live tide in the stored year");
  need(near(v(close, "tide.high"), net) && near(v(close, "tide.low"), -1e7) && close.art.tide.t0 === T + "T14:30:00.000Z", "a live session starts at its open too");
  need(f(mid, "tide.year").grade === 1 && f(close, "tide.year").grade === 3 && / so far/.test(f(mid, "tide.net").label), "HALF A DAY IS NOT PLACED AGAINST WHOLE ONES");
  need(v(close, "sectors.best") === "Energy" && v(close, "sectors.worst") === "Consumer Defensive", "the live sectors by their funds");
  need(v(close, "sectors.turn") === "Energy" && v(close, "sectors.turnNet") === -9e7, "with the whole sector's premium, not the fund's own");
  need(close.packets.groups.session === S && close.packets.groups.facts.every((x) => x.grade <= 1) && close.packets.boards.facts.every((x) => x.grade <= 1), "last night's packets stay last night's, as context");
  need(close.packets.dealers.session === S && near(v(close, "dealers.spyGap"), Math.log(505 / v(night, "dealers.spyFlip")) / night.base.SPY.u, 1e-4) && f(close, "dealers.spyGamma").grade === 1, "the flip is last night's, the distance today's");
  const late3 = { late: 3 }, older = JSON.parse(JSON.stringify(D.buildMarketDossier(marketWorld({ index: 0.9, funds: { SPY: late3, QQQ: late3, IWM: late3 } }).input, { session: S }))), aged = X.liveMarket(older, rows, { session: T, slot: "close", now: late });
  need(close.packets.funds.session === previousSession(S) && f(close, "funds.spySum").grade === 2 && close.packets.funds.usable && close.art.funds.length === 3, "fund money two sessions old is still read, under its own date");
  need(f(older, "funds.spySum").grade === 2 && f(aged, "funds.spySum").grade === 1 && f(aged, "funds.spyPlace").grade === 1 && !aged.packets.funds.usable, "a session later it is context");
  need(v(mid, "calendar.releaseIn") === v(night, "calendar.releaseIn") - 1, "a session nearer the release");
  need(X.liveMarket(night, rows, { session: S, slot: "close", now }) === null && X.liveMarket(night, liveRows(nextSession(T)), { session: nextSession(T), slot: "close", now }) === null, "only the session right after the night's");
  need(X.liveMarket(night, { ...rows, market: { ...rows.market, session: S }, strips: { ...rows.strips, session: S } }, { session: T, slot: "close", now }) === null, "live rows of another day make nothing");
  need(X.liveMarket(night, rows, { session: T, slot: "night", now }) === null && X.liveMarket(null, rows, { session: T, slot: "mid", now }) === null, "nor an unknown slot or a missing night");
  const today = structuredClone(night);
  today.art.calendar[0].r = ["the Fed decision", T + "T19:00:00.000Z"];
  const before = X.liveMarket(today, rows, { session: T, slot: "mid", now }), after = X.liveMarket(today, rows, { session: T, slot: "close", now: late });
  need(v(before, "calendar.release") === "the Fed decision" && v(before, "calendar.releaseIn") === 0 && v(before, "calendar.releaseAt").endsWith("at 22:00 TRT"), "a release due later the same day is still ahead at eight in the evening");
  need(v(after, "calendar.release") !== "the Fed decision", "and behind after the close");
  return bad;
}
{
  const bad = liveBattery(L);
  ok(!bad.length, "THE LIVE OVERLAY: " + bad.join("; "));
  checks += 24;
}

const PLANTS = [
  ["the usual day is a standard deviation's cousin without its constant", "u = 1.4826 * median(", "u = 1 * median("],
  ["today is in its own usual day", "usualOf(steps.slice(0, -1).map((s) => s.r))", "usualOf(steps.map((s) => s.r * 1.02))"],
  ["the size gap is large less small", "100 * (days.IWM.move - days.SPY.move)", "100 * (days.SPY.move - days.IWM.move)"],
  ["five names over every name's value", "const gross = sum(side, (s) => s.part)", "const gross = sum(rows, (s) => Math.abs(s.cap * s.chg))"],
  ["the leader is the largest company", ".sort((a, b) => b.part - a.part || byName(a.t, b.t));\n  const gross", ".sort((a, b) => b.cap - a.cap || byName(a.t, b.t));\n  const gross"],
  ["the average stock is weighted", "const equal = sum(stocks, (s) => s.chg) / stocks.length", "const equal = sum(stocks, (s) => s.chg * s.cap) / sum(stocks, (s) => s.cap)"],
  ["the session starts before its open", ".filter((x) => x.at >= open)", ""],
  ["the range is read from the top", "(net - low.net) / (high.net - low.net)", "(high.net - net) / (high.net - low.net)"],
  ["times are not moved to TRT", "clock(low.at)", "new Date(low.at).toISOString().slice(11, 16) + \" TRT\""],
  ["the run is measured from the wrong end", "run = place < 0.5 ? net - high.net : net - low.net", "run = place < 0.5 ? net - low.net : net - high.net"],
  ["a middling close is the average", "median(year.map(Math.abs))", "(year.reduce((a, x) => a + Math.abs(x), 0) / year.length)"],
  ["volatility change is a fraction", "100 * median(d), \"points\", { led: \"iv\"", "median(d), \"points\", { led: \"iv\""],
  ["the slope is near less far", "100 * (far - near)", "100 * (near - far)"],
  ["the premium is realised less implied", "100 * (near - rv)", "100 * (rv - near)"],
  ["sector premium adds puts", "[x.sector, x.ncp - x.npp]", "[x.sector, x.ncp + x.npp]"],
  ["a sector's day is unweighted", "m.n += 1; m.cap += s.cap; m.part += s.cap * s.chg;", "m.n += 1; m.cap += 1; m.part += s.chg;"],
  ["a sector that agrees counts as against", "wayOf(r.net) !== wayOf(r.move);", "wayOf(r.net) === wayOf(r.move);"],
  ["same-day windows are the ones that do not expire", "today.filter((r) => r.exp === session)", "today.filter((r) => r.exp !== session)"],
  ["names that kept their side are counted", "if (wayOf(a) !== wayOf(b)) k += 1;", "if (wayOf(a) === wayOf(b)) k += 1;"],
  ["the flip distance is in percent", "Math.log(d.close / g.flip) / d.usual", "100 * Math.log(d.close / g.flip)"],
  ["fund shares a fortnight old are still news", "rows = all.filter((r) => r.lag <= MARKET.fundLag)", "rows = all.filter((r) => r.lag <= 10)"],
  ["a short history placed as a year", "&& r.n >= MARKET.fundSums ? r.z20 : null", "&& r.n >= 1 ? r.z20 : null"],
  ["one day's money called four weeks'", "over, r.sum, \"usd\"", "over, r.last, \"usd\""],
  ["a late fund graded as the session's", "{ grade: r.z === null ? 1 : r.lag ? 2 : 3, day: own", "{ grade: r.z === null ? 1 : 3, day: own"],
  ["one fund's date for all three", "own = r.day === day ? null : r.day, over", "own = null, over"],
  ["the leader's yardstick is an even share", "ref: carried.lead.cap, led: \"lead\"", "ref: 0.2, led: \"lead\""],
];
for (const [name, a, b] of PLANTS) {
  const bad = battery(await loadMutated("shared/flows-market-dossier.js", [[a, b]]));
  ok(bad.length > 0, "a planted wrong build passes: " + name);
}
const SIZE_PLANTS = [
  ["the ledger goes whole", "xs.slice(from)]));", "[]]));"],
  ["the newest sessions go first", "xs.slice(from)]));", "xs.slice(0, xs.length - from)]));"],
  ["it stops at ten", "while (hist.d.length > MARKET.place) {\n    const from = Math.min(MARKET.shed, hist.d.length - MARKET.place);", "while (hist.d.length > 10) {\n    const from = Math.min(MARKET.shed, hist.d.length - 10);"],
  ["nothing says what was cut", "    cut.push(name);\n", ""],
  ["a cap a real night outgrows", "capBytes: 30000", "capBytes: 24576"],
];
for (const [name, a, b] of SIZE_PLANTS) ok(sizeBattery(await loadMutated("shared/flows-market-dossier.js", [[a, b]])).length > 0, "a planted wrong build passes: " + name);
const LIVE_PLANTS = [
  ["funds are among the names", "filter((s) => !classOf(s.t)), n = names.length", "filter((s) => s.t !== \"SPY\"), n = names.length"],
  ["half a day is placed as a whole one", "{ grade: slot === \"close\" ? 3 : 1, ref: 0.5, note: \"over \"", "{ grade: 3, ref: 0.5, note: \"over \""],
  ["the live session starts before its open", "(p) => p.at >= open && finite(p.net)", "(p) => finite(p.net)"],
  ["last night's groups are today's", "facts: p.facts.map((f) => ({ ...f, grade: Math.min(1, f.grade) }))", "facts: p.facts"],
  ["the fund's own options stand for its sector", "net: lastOf(nets[x.sector])", "net: list(s.rows).find((r) => r.etf === x.etf).net"],
  ["fund money that never ages", "> MARKET.fundLag ? 1 : 2", "> 99 ? 1 : 2"],
  ["the day's own releases are dropped at eight", "slot === \"mid\" ? d.d >= session : d.d > session", "d.d > session"],
  ["any earlier night will do", "|| night.session !== previousSession(session)", "|| night.session >= session"],
  ["the usual day is a plain ratio", "Math.abs(Math.log(1 + s.chg)) / b.u", "Math.abs(s.chg) * 100"],
];
for (const [name, a, b] of LIVE_PLANTS) {
  const bad = liveBattery(await loadMutated("shared/flows-market-live.js", [[a, b]]));
  ok(bad.length > 0, "a planted wrong live build passes: " + name);
}

ok(formatFixed(1, { dp: 0 }) === "1" && SESSION_DAYS.includes(S), "the fixtures' own footing");
if (fails.length) { console.error("✗ flows-market-dossier: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 12).join("\n  ")); process.exit(1); }
console.log(`✓ flows-market-dossier: ${checks} checks, ${PLANTS.length + SIZE_PLANTS.length + LIVE_PLANTS.length + 1} planted wrong builds each failed: twelve packets of the whole market, every measure against its own recomputation and the brief's readers, its place in its own history from twenty sessions on, a packet withheld with its reason, no day after the session, and the live overlay that keeps last night's packets last night's`);
