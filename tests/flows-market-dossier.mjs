import { median, mulberry32 } from "../shared/flows-stats.js";
import { SESSION_DAYS, addSessions, nextSession, previousSession, sessionIndex } from "../shared/flows-calendar.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { aheadRead, breadthRead, indexRead, sectorRead, stocksOf, tideRead, volRead, weekdaySaid } from "../shared/flows-day-story.js";
import { carriedBy } from "../shared/flows-market-deal.js";
import { sessionClose } from "../shared/flows-freshness.js";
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
  { seed: 35, index: 1.2, up: 0.62, sectors: { Technology: { move: 0.021, net: -1.4e7, gross: 5.1e8 }, Energy: { move: 0.016, net: -9e7, tide: 4e7, gross: 9e8 }, Utilities: { move: 0.004, net: -3e7, gross: 9e7 } } }, { seed: 36, index: -1.3, up: 0.33, rates: { ZN: 2.4, CL: -1.9 }, gamma: { at: -2.4e9, flip: 1.004, grade: 1 } },
  { seed: 33, funds: { SPY: { sum: -2.11e10, below: 0.03, last: -1.92e9, late: 0 }, QQQ: { sum: 4.3e9, below: 0.86, n: 120, late: 2 }, IWM: { sum: 7e8, below: 0.8, n: 119 } } }, { seed: 34, funds: { SPY: { late: 3 }, QQQ: { late: 4 }, IWM: { late: 3 } } }];

const placeIn = (xs, v, least = 40) => { const past = [...xs].slice(0, -1).filter(Number.isFinite); return past.length < least ? null : Math.round((1000 * past.reduce((n, x) => n + (x < v ? 1 : x === v ? 0.5 : 0), 0)) / past.length) / 1000; };
const lineOf = (ys, xs) => { const on = [...ys].map((y, i) => [xs[i], y]).slice(0, -1).filter((p) => p.every(Number.isFinite)), n = on.length, sx = on.reduce((a, p) => a + p[0], 0), sy = on.reduce((a, p) => a + p[1], 0), sxx = on.reduce((a, p) => a + p[0] * p[0], 0), sxy = on.reduce((a, p) => a + p[0] * p[1], 0), slope = (n * sxy - sx * sy) / (n * sxx - sx * sx); return { n, slope, base: (sy - slope * sx) / n }; };
const rung = (xs, q) => { const past = [...xs].slice(0, -1).filter(Number.isFinite).sort((a, b) => a - b), k = q * (past.length - 1), i = Math.floor(k); return 1000 * (past[i] + (k - i) * ((past[i + 1] ?? past[i]) - past[i])); };
const usualDay = (xs) => { const m = median(xs); return 1.4826 * median(xs.map((x) => Math.abs(x - m))); };
const returnsOf = (rows) => rows.slice(1).map((r, i) => Math.log(r / rows[i]));

function battery(M, once = false) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  for (const spec of SPECS) {
    if (once && bad.length) break;
    const w = marketWorld(spec), i = w.input, d = M.buildMarketDossier(i, { session: S, generatedAt: "2026-12-18T22:30:00.000Z" }), at = "seed " + w.spec.seed + " index " + w.spec.index + ": ";
    if (!d) { need(false, at + "no dossier"); continue; }
    const closes = i.tide.days.map((r) => r[4]), rets = returnsOf(closes), usual = usualDay(rets.slice(0, -1)), last = rets[rets.length - 1];
    need(near(v(d, "index.day"), Math.exp(last) - 1), at + "the index's day");
    need(near(v(d, "index.times"), Math.abs(last) / usual, 1e-5), at + "over its usual day");
    need(near(v(d, "index.month"), Math.abs(last) / usualDay(rets.slice(-22, -1)), 1e-5), at + "and over the usual day of the 21 sessions before it");
    const spy = returnsOf(i.spy.panels.context.candles.map((r) => r[4])), iwm = returnsOf(i.iwm.panels.context.candles.map((r) => r[4])), gaps = iwm.map((r, k) => r - spy[k]);
    need(near(v(d, "index.spyDay"), Math.exp(spy[spy.length - 1]) - 1) && near(v(d, "index.spyTimes"), Math.abs(spy[spy.length - 1]) / usualDay(spy.slice(0, -1)), 1e-5), at + "SPY's day");
    need(near(v(d, "index.spyMonth"), Math.abs(spy[spy.length - 1]) / usualDay(spy.slice(-22, -1)), 1e-5), at + "SPY's day over its month");
    need(near(v(d, "index.sizeTimes"), Math.abs(gaps[gaps.length - 1]) / usualDay(gaps.slice(0, -1)), 1e-5), at + "small against large");
    need(near(v(d, "index.sizeGap"), 100 * (Math.exp(iwm[iwm.length - 1]) - Math.exp(spy[spy.length - 1])), 1e-5), at + "the size gap in points");
    const u = i.universe, stocks = u.t.map((t, k) => ({ t, chg: u.cols.chg[k] / 1e4, cap: u.cols.mcap[k] * 1e8, dv: (u.cols.iv30[k] - u.cols.iv30p[k]) / 1000, sec: SECTORS[u.sec[k]] }));
    need(near(v(d, "breadth.up"), stocks.filter((s) => s.chg > 0).length / stocks.length), at + "breadth");
    const cap = stocks.reduce((a, s) => a + s.cap, 0), day = stocks.reduce((a, s) => a + s.cap * s.chg, 0) / cap;
    need(near(v(d, "breadth.cap"), day, 1e-5) && near(v(d, "breadth.equal"), stocks.reduce((a, s) => a + s.chg, 0) / stocks.length, 1e-5), at + "the two weighted days");
    const side = stocks.filter((s) => s.chg * day > 0).map((s) => ({ ...s, part: Math.abs(s.cap * s.chg) })).sort((a, b) => b.part - a.part), gross = side.reduce((a, s) => a + s.part, 0);
    need(near(v(d, "breadth.five"), side.slice(0, 5).reduce((a, s) => a + s.part, 0) / gross, 1e-5), at + "what five names carried");
    need(v(d, "breadth.lead") === side[0].t && near(v(d, "breadth.leadShare"), side[0].part / gross, 1e-5), at + "the name that led it");
    const deal = carriedBy(stocksOf(u, S), "market|" + S).chance;
    need(v(d, "breadth.fiveChance") === Math.round(1e6 * deal.five.mid) / 1e6 && v(d, "breadth.fivePlace") === deal.five.p && v(d, "breadth.leadChance") === Math.round(1e6 * deal.lead.mid) / 1e6 && v(d, "breadth.leadPlace") === deal.lead.p, at + "against what chance gives them");
    need(near(f(d, "breadth.leadShare").ref, deal.lead.mid, 1e-5) && near(f(d, "breadth.five").ref, deal.five.mid, 1e-5), at + "which is their yardstick");
    const y = i.year, day0 = [...y.days].map((x) => { const k = i.tide.days.findIndex((r) => r[0] === x); return k > 0 ? 100 * (closes[k] / closes[k - 1] - 1) : NaN; }), upPlace = placeIn(y.up, y.up[249]);
    need(near(f(d, "breadth.up").place.p, upPlace) && f(d, "breadth.up").grade === 3, at + "breadth in its own year");
    const most = v(d, "breadth.up") >= v(d, "breadth.down"), sided = most ? upPlace : Math.round(1000 * (1 - upPlace)) / 1000;
    need(sided < 0.5 ? v(d, "breadth.wider") === null : near(v(d, "breadth.wider"), sided, 1e-3), at + "the sessions with fewer on that side");
    need(d.art.breadth.year.length === 21 && d.art.breadth.year.every((x, j) => Math.abs(x - rung(y.up, j / 20)) <= 0.5001), at + "ITS PICTURE CARRIES THAT YEAR, twenty-one rungs of it and today not among them");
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
    const line = lineOf(y.iv, day0), left = [...y.iv].map((x, k) => x - line.base - line.slope * day0[k]), told = 100 * v(d, "index.day");
    need(near(v(d, "vol.usual"), line.base + line.slope * told, 1e-4) && near(v(d, "vol.extra"), v(d, "vol.median") - line.base - line.slope * told, 1e-4), at + "WHAT SUCH A DAY USUALLY BRINGS, by least squares over the year");
    need(near(f(d, "vol.extra").place.p, placeIn(left, left[249])), at + "and how far beyond it the change went");
    const c = i.regime.volCurve.byIndex.SPY, iv = (n) => c.iv[c.tenors.indexOf(n)];
    need(near(v(d, "vol.slope"), 100 * (iv(90) - iv(30)), 1e-5), at + "the term slope, far less near");
    need(near(v(d, "vol.premium"), 100 * (iv(30) - c.rv20), 1e-5), at + "implied less realised");
    need(near(v(d, "vol.year"), c.ivp / 100), at + "SPY's volatility year");
    const rows = SECTORS.map((sector) => { const own = stocks.filter((s) => s.sec === sector), r = i.regime.sectors.rows.find((x) => x.sector === sector); return { sector, move: own.reduce((a, s) => a + s.cap * s.chg, 0) / own.reduce((a, s) => a + s.cap, 0), tide: r.ncp - r.npp, c: i.market.funds.sweep.classes["stock:" + sector] }; }).map((r) => ({ ...r, net: r.c.bu - r.c.be, gross: r.c.cp + r.c.pp }));
    const total = rows.reduce((a, r) => a + r.gross, 0), best = rows.reduce((a, b) => (b.move > a.move ? b : a)), worst = rows.reduce((a, b) => (b.move < a.move ? b : a));
    need(v(d, "sectors.best") === best.sector && v(d, "sectors.worst") === worst.sector && near(v(d, "sectors.spread"), 100 * (best.move - worst.move), 1e-5), at + "the sectors' order");
    const turned = rows.filter((r) => r.net * r.tide > 0 && Math.abs(r.net) >= 0.03 * r.gross && (r.gross >= 0.1 * total || r === best || r === worst) && Math.abs(r.move) >= 0.0025 && r.net * r.move < 0).sort((a, b) => b.gross - a.gross), t0 = turned[0] || null;
    need(v(d, "sectors.against") === turned.length && v(d, "sectors.turn") === (t0 ? t0.sector : null) && v(d, "sectors.turnNet") === (t0 ? t0.net : null) && (!t0 || near(v(d, "sectors.turnLean"), t0.net / t0.gross, 1e-5)), at + "SECTORS WHOSE PREMIUM WENT THE OTHER WAY: every print of the sector and its tide agree, and the lean is three parts in a hundred of its own premium");
    if (t0) {
      const k = SECTORS.indexOf(t0.sector), pairs = [...y.lean[k]].map((x, j) => [x, y.moves[k][j]]).slice(0, -1).filter(([x, m]) => Math.abs(m) >= 0.0025 && x !== 0);
      need(near(f(d, "sectors.turnLean").place.p, placeIn(y.lean[k], t0.net / t0.gross)) && near(v(d, "sectors.turnSame"), pairs.filter(([x, m]) => x * m > 0).length / pairs.length, 1e-5), at + "in the sector's own year");
    }
    need(near(f(d, "sectors.spread").place.p, placeIn(y.spread, y.spread[249])) && near(v(d, "sectors.wider"), placeIn(y.spread, y.spread[249]), 1e-3), at + "the gap between sectors in its year");
    need(d.art.gap.length === 21 && d.art.gap.every((x, j) => Math.abs(x - rung(y.spread, j / 20)) <= 0.5001), at + "and so does the sectors' picture");
    need(near(f(d, "sectors.ahead").place.p, placeIn([...y.hi].map((x, j) => 100 * x - day0[j]), 100 * y.hi[249] - day0[249])) && near(f(d, "sectors.behind").place.p, placeIn([...y.lo].map((x, j) => day0[j] - 100 * x), day0[249] - 100 * y.lo[249])), at + "each end of it against the index");
    for (const [k, sym] of [["note", "ZN"], ["bond", "ZB"], ["crude", "CL"], ["gold", "GC"], ["euro", "6E"], ["yen", "6J"]]) {
      const p = i.macro && i.macro.futures.products[sym];
      if (!p) { need(v(d, "rates." + k) === null, at + k + " without its rows"); continue; }
      const px = p.spark.map((r) => r[1]), own = returnsOf(px);
      need(near(v(d, "rates." + k), px[px.length - 1] / px[px.length - 2] - 1, 1e-5) && near(v(d, "rates." + k + "Times"), Math.abs(own[own.length - 1]) / usualDay(own.slice(0, -1)), 1e-4), at + "RATES, CURRENCIES, CRUDE AND GOLD BY THE SESSION'S FUTURES: " + k);
    }
    const a = i.alerts.rows, sums = new Map();
    a.forEach((r) => sums.set(r.t, (sums.get(r.t) || 0) + r.prem));
    const all = a.reduce((n, r) => n + r.prem, 0), top = [...sums.values()].sort((x, y) => y - x);
    need(near(v(d, "flagged.five"), top.slice(0, 5).reduce((n, x) => n + x, 0) / all, 1e-5) && near(v(d, "flagged.sameDay"), a.filter((r) => r.exp === S).reduce((n, r) => n + r.prem, 0) / all, 1e-5), at + "the flagged windows");
    const byFund = i.regime.fundFlows.byEtf, late = (r) => sessionIndex(S) - sessionIndex(r.date), when = Object.values(byFund).filter((r) => late(r) <= 3).map((r) => r.date).sort().pop();
    need(d.packets.funds.session === when && d.packets.funds.usable, at + "fund money carries its own date");
    for (const [t, r] of Object.entries(byFund)) {
      const own = (k) => f(d, "funds." + t.toLowerCase() + k), sum = own("Sum"), place = own("Place"), day = own("Day"), on = late(r) <= 3, best = late(r) ? 2 : 3;
      need(on ? Boolean(sum && day) && sum.v === r.cum20Usd && day.v === r.changeUsd && day.grade === 1 && (sum.day || when) === r.date : !sum && !day, at + t + "'s shares created or redeemed, on their own date");
      need(on && r.n >= 120 ? Boolean(place) && place.v === r.below20 && place.unit === "pctile" && place.grade === best && sum.grade === best && own("To").v === weekdaySaid(r.date) : !place && (!sum || sum.grade === 1), at + t + "'s money in its own year, and the day it ends on");
    }
    const names = i.track.names, k = names.filter((n) => Math.abs(n.s[40]) > 1 && Math.abs(n.s[41]) > 1);
    need(near(v(d, "boards.turned"), k.filter((n) => n.s[40] * n.s[41] < 0).length / k.length, 1e-5), at + "names that changed side");
    const g = w.spec.gamma === null ? null : i.spy.panels.levels.zeroGamma;
    if (g) {
      need(near(v(d, "dealers.spyGap"), Math.log(i.spy.panels.context.candles[251][4] / g.px) / usualDay(spy.slice(0, -1)), 1e-4), at + "the flip in usual days");
      const px = i.spy.panels.context.candles[250][4], x = g.profile.x, k = x.findIndex((q) => q >= px), was = k > 0 ? g.profile.g[k - 1] + ((px - x[k - 1]) / (x[k] - x[k - 1])) * (g.profile.g[k] - g.profile.g[k - 1]) : null;
      need(was !== null && near(v(d, "dealers.spyBefore"), was, 1e-5) && ["spyGamma", "spyBefore", "spyFlip", "spyGap"].every((id) => f(d, "dealers." + id).grade <= (g.g ?? 1)), at + "THE BOOK AT THE CLOSE BEFORE, no figure of it graded above the card's own grade");
    }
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
  if (sec) ok(D.sectorRows(stocks, D.sweepSectors(i.market.funds, S), D.tidesOf(i.regime, S)).some((r) => r.sector === sec.sector && near(r.move, sec.move)) && D.tidesOf(i.regime, S).get(sec.sector) === sec.net, "the brief's sector is one of the rows");
}

{
  const w = marketWorld({ index: 1.2 }), base = D.buildMarketDossier(w.input, { session: S });
  ok(D.marketReady(base) && base.order.length === 12 && Object.keys(base.packets).length === 12, "twelve packets, one of each kind");
  for (const [k, p] of Object.entries(base.packets)) {
    ok(["ok", "partial", "withheld"].includes(p.status) && p.kind === k && p.id === k && p.session === (k === "funds" ? previousSession(S) : S) && Array.isArray(p.facts), k + " carries the packet model's fields");
    for (const x of p.facts) ok(typeof x.k === "string" && typeof x.label === "string" && x.label.length > 0 && typeof x.display === "string" && x.display.length > 0 && Number.isInteger(x.grade) && x.grade >= 1 && x.grade <= 3 && "note" in x && "unit" in x, k + "." + x.k + " is a whole fact");
  }
  const claims = [...D.marketIndex(base).values()].filter((x) => x.grade >= 2 && typeof x.v === "number");
  ok(claims.every((x) => x.note || x.ref || ["move", "points", "gap", "yield", "bp", "usd", "count", "sessions", "priced", "usual", "level", "price"].includes(x.unit)), "a fact graded two or more carries its yardstick");
  const kindOf = { tide: ["index", "tide", "vol", "sectors"], pulse: ["tide"], market: ["sectors"], year: ["breadth", "vol", "sectors"], universe: ["breadth", "vol", "sectors", "groups"], regime: ["vol", "sectors", "funds"], alerts: ["flagged"], events: ["calendar"], relations: ["groups"], track: ["boards"], macro: ["rates"], spy: ["index", "dealers"], dispersion: ["vol"] };
  for (const [key, kinds] of Object.entries(kindOf)) {
    const less = D.buildMarketDossier({ ...w.input, [key]: undefined }, { session: S });
    for (const k of D.MARKET_KINDS) if (!kinds.includes(k) && !(key === "spy" && k === "dealers")) eq(less.packets[k].facts, base.packets[k].facts, "without " + key + ", " + k + " is untouched");
    ok(kinds.some((k) => less.packets[k].status !== "ok" || (key === "year" && less.packets[k].facts.every((x) => !x.place))), "without " + key + " a packet says so");
    const old = { ...w.input[key], sessionDate: previousSession(S), session: previousSession(S) };
    if (key === "market") old.funds = { sweep: { ...old.funds.sweep, session: previousSession(S) } };
    if (["pulse"].includes(key)) old.tide = { ...old.tide, date: previousSession(S) };
    const late = D.buildMarketDossier({ ...w.input, [key]: old }, { session: S });
    if (!["tide", "spy", "dispersion", "pulse", "macro", "regime", "year", "market"].includes(key)) for (const k of kinds.slice(0, 1)) ok(late.packets[k].status === "withheld" || late.packets[k].facts.length < base.packets[k].facts.length, "a row of an earlier session is not read as today's: " + key);
  }
  const told = marketWorld(SPECS.find((x) => x.seed === 31)).input, turnOf = (over) => v(D.buildMarketDossier({ ...told, ...over }, { session: S }), "sectors.turn"), funds = (o) => ({ market: { ...told.market, funds: { sweep: { ...told.market.funds.sweep, ...o } } } });
  eq([turnOf({}), turnOf({ regime: { ...told.regime, sessionDate: previousSession(S) } }), turnOf(funds({ session: previousSession(S) })), turnOf(funds({ status: "failed" })), turnOf(funds({ read: { pages: 12, truncated: true } })), turnOf({ market: undefined })], ["Technology", null, null, null, null, null], "A SECTOR'S PREMIUM NEEDS BOTH COUNTS OF THE SESSION, whole");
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

function ratesBattery(M) {
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); }, eq = (x, y, m) => ok(JSON.stringify(x) === JSON.stringify(y), m + ": " + JSON.stringify(x) + " is not " + JSON.stringify(y));
  const w = marketWorld({}), old = previousSession(S), older = previousSession(old), late = structuredClone(w.input.macro), of = (macro) => M.buildMarketDossier({ ...w.input, macro }, { session: S });
  late.rates.curve.forEach((r) => { r[2] = old; });
  Object.values(late.fx.pairs).forEach((p) => { p.last[0] = old; });
  late.commodities.wti.last[0] = older;
  const d = of(late), good = M.buildMarketDossier(w.input, { session: S });
  eq([d.packets.rates.status, d.packets.rates.late, M.lateSaid(d.packets.rates.late)], ["ok", [["Treasury yields", old], ["spot currencies", old], ["spot crude", older]], "Treasury yields and spot currencies since " + weekdaySaid(old) + "; spot crude since " + weekdaySaid(older)], "EACH LATE SERIES IS NAMED WITH ITS OWN LAST DAY, and none speaks for another");
  ok(v(d, "rates.crude") === v(good, "rates.crude") && v(d, "rates.gold") !== null, "while the session's futures are read");
  eq([f(good, "rates.ten").display, f(good, "rates.tenMonth").display, f(good, "rates.curve").display, f(good, "rates.ten").day || null, good.packets.rates.late || null], ["4.40%", "+15 bp", "+30 bp", null, null], "yields of the session, as they print");
  eq([f(d, "rates.ten").day, f(d, "rates.ten").label, M.marketIndex(d).get("rates.ten").session], [old, "The ten-year Treasury yield on " + weekdaySaid(old), old], "YIELDS A SESSION LATE ARE READ, under their own day");
  const two = structuredClone(late);
  two.rates.curve.forEach((r) => { r[2] = older; });
  ok(v(of(two), "rates.ten") === null, "and two sessions late they are not");
  const stopped = structuredClone(late), one = structuredClone(w.input.macro);
  Object.values(stopped.futures.products).forEach((p) => { p.last[0] = old; });
  stopped.rates.curve.forEach((r) => { r[2] = older; });
  eq([of(stopped).packets.rates.status, of(stopped).packets.rates.reason], ["withheld", "spot currencies since " + weekdaySaid(old) + "; Treasury yields and spot crude since " + weekdaySaid(older)], "with nothing of the session the packet is withheld, each series with its day");
  one.futures.products.GC.last[0] = old;
  one.futures.products.CL.spark = one.futures.products.CL.spark.slice(-30);
  const part = of(one);
  ok(v(part, "rates.gold") === null && part.packets.rates.withheld.some((x) => x.k === "gold") && f(part, "rates.crude").grade === 1 && v(part, "rates.crudeTimes") === null, "A FUTURE OF ANOTHER DAY IS NOT READ, and one with a short history has no usual day");
  return bad;
}
{
  const bad = ratesBattery(D);
  ok(!bad.length, "RATES, CURRENCIES, CRUDE AND GOLD: " + bad.join("; "));
  checks += 8;
}

{
  const of = (funds) => D.buildMarketDossier(marketWorld({ funds }).input, { session: S }), all = (o) => ({ SPY: o, QQQ: o, IWM: o }), d = of({ SPY: { sum: -2.11e10, below: 0.03, late: 0 }, QQQ: { sum: 4.3e9, late: 2 } });
  eq([f(d, "funds.spySum").display, f(d, "funds.spyPlace").display, f(d, "funds.iwmPlace").display], ["\u2212$21.1B", "3rd percentile", "38th percentile"], "fund money and its place among its year's own sums, as they print");
  eq([D.marketIndex(d).get("funds.spySum").here, D.marketIndex(d).get("funds.qqqSum").session, d.art.funds[0]], [true, addSessions(S, -2), ["SPY", 30, -21100]], "each fund stands on its own date, and is drawn at its own place");
  ok(of({ SPY: { below: null } }).packets.funds.withheld.some((x) => x.k === "spyPlace") && of({ SPY: { below: 1.2 } }).packets.funds.withheld.some((x) => x.k === "spyPlace"), "a place that is not a share is no place");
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
    const w = marketWorld({ session: day, seed: 500 + sessionIndex(day), realised: 0.08 + ((sessionIndex(day) * 7) % 30) / 100 });
    last = D.buildMarketDossier({ ...w.input, prior }, { session: day });
    const p = f(last, "vol.premium");
    seen.push([p.v, p.place || null, p.grade]);
    if (day === S) {
      const again = D.buildMarketDossier({ ...w.input, prior: last }, { session: day });
      eq(again.hist, last.hist, "a second run of one night replaces its own row in the ledger");
      eq(f(again, "vol.premium").place, p.place, "and is not placed against itself");
      ok(last.hist.spyGamma.length === 31 && last.hist.spyGamma[30] === Math.round(v(last, "dealers.spyGamma") * 1e-7) && last.hist.qqqGamma.every(Number.isInteger), "THE LEDGER KEEPS EACH NIGHT'S DEALER GAMMA, which nothing else stores");
    }
    prior = JSON.parse(JSON.stringify(last));
    day = nextSession(day);
  }
  ok(seen.slice(0, 20).every((x) => x[1] === null && x[2] === 2), "UNDER TWENTY SESSIONS NO PLACE IS GIVEN");
  ok(seen.slice(20).every((x) => x[1] !== null && x[2] === 3), "from twenty on a figure stands in its own history, graded three");
  const i = seen.length - 1, past = seen.slice(0, i).map((x) => Math.round(100 * x[0])), now = Math.round(100 * seen[i][0]);
  ok(near(seen[i][1].p, Math.round(1000 * (past.filter((x) => x < now).length + past.filter((x) => x === now).length / 2) / past.length) / 1000) && seen[i][1].n === past.length, "the place is the share of past sessions below it");
  ok(/of the past 30 sessions$/.test(f(last, "vol.premium").note), "and the note says so: " + f(last, "vol.premium").note);
}

const bytesOf = (d) => new TextEncoder().encode(JSON.stringify(d)).length;
const WIDE = { slope: [50, 350], premium: [-1200, 600], corr: [200, 360], flag5: [800, 900], flag1: [70, 150], flagDay: [15, 65], spyGap: [-260, 260], qqqGap: [-260, 260], spyGamma: [-900, 900], qqqGamma: [-400, 400] };
const wideWorld = (seed) => marketWorld({ seed, names: 796, index: -1.6, up: 0.38, tide: 0.12, gamma: { at: -4.31e9, flip: 1.012 } });
function pastLedger(hist, n, rand) {
  const d = [];
  for (let day = previousSession(S); d.length < n; day = previousSession(day)) d.unshift(day);
  return { hist: { d, ...Object.fromEntries(Object.keys(hist).filter((k) => k !== "d").map((k) => { const [lo, hi] = WIDE[k] || [-9999, 9999]; return [k, d.map(() => Math.round(lo + rand() * (hi - lo)))]; })) } };
}
function yearBeside(rand) {
  const hex = () => Array.from({ length: 63 }, () => Math.floor(rand() * 16).toString(16)).join(""), rungs = (lo, hi) => Array.from({ length: 21 }, (_, i) => Math.round(lo + (i * (hi - lo)) / 20)), past = () => ({ from: SESSION_DAYS[sessionIndex(S) - 249], n: 241, seen: hex(), m: 218, priced: hex(), held: Object.fromEntries(Array.from({ length: 17 }, (_, i) => ["pattern-" + (10 + i), hex()])) });
  return () => ({ yard: { spread: rungs(900, 5200), ahead: rungs(-300, 3900), behind: rungs(-200, 4100), up: rungs(60, 960), iv: rungs(-4200, 6100), fit: [-0.8123, 0.0412, 218], extra: rungs(-2900, 3300) }, past: { night: past(), close: past() } });
}
function sizeBattery(M) {
  const bad = [], rand = mulberry32(91), need = (c, m) => { if (!c && bad.length < 8) bad.push(m); };
  for (let i = 0; i < 6; i++) {
    const w = wideWorld(400 + i), one = M.buildMarketDossier(w.input, { session: S }), full = M.buildMarketDossier({ ...w.input, prior: pastLedger(one.hist, 59, rand) }, { session: S, generatedAt: "2026-12-18T22:30:00.000Z", extend: yearBeside(rand) });
    need(Object.values(full.packets).every((p) => p.status !== "withheld"), "all twelve packets are read");
    need(full.hist.d.length === 60 && full.past.night.n === 241 && !full.cut && bytesOf(full) <= 36000, "A FULL LEDGER, A YEAR OF PATTERNS AND TWELVE PACKETS OF 796 STOCKS FIT WITHOUT A CUT: " + full.hist.d.length + " sessions, " + bytesOf(full) + " bytes");
    for (const cap of [33000, 30000, 28500, 27500, 26500, 9000]) {
      const cut = M.fitMarket(full, cap), size = bytesOf(cut), n = cut.hist.d.length, lengths = new Set(Object.values(cut.hist).map((xs) => xs.length));
      need(JSON.stringify(cut.packets) === JSON.stringify(full.packets), "no fact is cut");
      need(n >= 20 && lengths.size === 1 && cut.hist.d[n - 1] === S && JSON.stringify(cut.hist.d) === JSON.stringify(full.hist.d.slice(-n)), "THE LEDGER KEEPS ITS NEWEST TWENTY SESSIONS AT LEAST: " + n + " at " + cap);
      need(size <= cap || (n === 20 && !cut.art.groups && !cut.art.index && !cut.art.tide.path), "it is cut until it fits: " + size + " of " + cap);
      need(n === 60 || (!cut.art.index && !cut.art.tide.path), "the pictures go before the memory");
      need(size > 36000 || (Array.isArray(cut.cut) && cut.cut.length > 0 && (n === 60 || cut.cut.some((x) => x === "the ledger's oldest " + (60 - n) + " sessions"))), "and says what was cut: " + JSON.stringify(cut.cut));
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
  const read = (iso) => ({ readAt: iso }), end = o.end || session + "T20:55:00.000Z", fields = ["px", "prev", "chg", "iv30", "iv30p"], rows = { SPY: [505, 500, o.spy ?? 0.01, 0.14, 0.15], QQQ: [606, 600, o.qqq ?? 0.012, 0.2, 0.21], IWM: [201, 200, o.iwm ?? 0.005, 0.22, 0.23], GLD: [300, 300, 0.09, 0.2, 0.4] };
  for (let i = 0; i < 90; i++) rows["SYL" + (101 + i)] = [100, 100, (i < (o.up ?? 60) ? 1 : -1) * (0.002 + i / 9000), 0.3 + (i < 30 ? 0.01 : -0.006), 0.3];
  const bars = Math.round((Date.parse(end) - Date.parse(session + "T14:00:00Z")) / 300000) + 1, t = Array.from({ length: bars }, (_, i) => new Date(Date.parse(session + "T14:00:00Z") + i * 300000).toISOString()), net = t.map((_, i) => (i < 6 ? 9e9 : (o.net ?? 2e8) * ((i - 6) / (bars - 7)) - 1e7));
  const breadth = { session, fresh: read(end), sectors: { rows: Object.fromEntries(SECTORS.map((s, i) => [s, { status: "ok", net: [0, i === 4 ? -9e7 : 1e7] }])) } }, cls = (net_, gross) => ({ cp: gross * 0.6, pp: gross * 0.4, bu: gross * 0.4 + net_, be: gross * 0.4 });
  return {
    strips: { session, fresh: read(end), fields, rows }, breadth, vol: { session, fresh: read(end), index: { SPY: { status: "ok", date: session, v1: 0.12, v7: 0.13, v30: 0.14, v90: 0.16, v365: 0.18, rv: 0.2 } } },
    market: { session, fresh: read(end), tide: { status: "ok", date: session, t, net }, sectors: { status: "ok", rows: [["SPY", 0.01], ["XLB", 0.004], ["XLC", 0.012], ["XLY", 0.002], ["XLP", -0.011], ["XLE", 0.021], ["XLF", 0.003], ["XLV", -0.004], ["XLI", 0.006], ["XLRE", -0.002], ["XLK", 0.015], ["XLU", -0.006]].map(([etf, chg]) => ({ etf, name: etf, chg, net: 5 })) } },
    funds: { session, fresh: read(end), sweep: { v: 1, session, status: "ok", read: { truncated: false }, classes: Object.fromEntries(SECTORS.map((s, i) => ["stock:" + s, i === 4 ? cls(o.energy ?? -7.2e7, 9e8) : cls(6e6, 5e8)])) } },
    alerts: { session, sessionDate: session, readAt: end, rows: Array.from({ length: 80 }, (_, i) => ({ t: "SYL" + (101 + (i % 20)), prem: 1e6 + i, exp: i % 4 ? "2027-01-15" : session })) },
  };
};

const YARD = { spread: [200, 900, 1600, 2300, 3700], ahead: [0, 500, 1000, 1500, 2000], behind: [0, 1000, 2000, 3000, 4000], up: [100, 300, 500, 700, 900], iv: [-2000, -1000, 0, 1000, 2000], fit: [-0.9, 0.1, 210], extra: [-800, -400, 0, 400, 800] };
function liveBattery(X) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); }, nightOf = (spec) => JSON.parse(JSON.stringify(D.buildMarketDossier(marketWorld({ index: 0.9, ...spec }).input, { session: S, extend: () => ({ yard: YARD, past: { night: { n: 249 }, close: { n: 249 } } }) })));
  const night = nightOf({}), T = nextSession(S), rows = liveRows(T), now = Date.parse(T + "T17:00:00Z"), end = Date.parse(T + "T21:30:00Z"), at8 = liveRows(T, { end: T + "T16:55:00.000Z" });
  const mid = X.liveMarket(night, at8, { session: T, slot: "mid", now }), close = X.liveMarket(night, rows, { session: T, slot: "close", now: end });
  if (!mid || !close) return ["no live dossier"];
  need(close.session === T && close.slot === "close" && close.label === "Nasdaq 100" && mid.label === "Nasdaq 100" && D.marketReady(close) && close.past === night.past && !close.late && !close.night, "a dossier of the live session, with the night's record of the past");
  need(v(close, "index.day") === 0.012 && f(close, "index.day").label === "Nasdaq 100, read from its fund QQQ", "ONE NAME FOR THE INDEX IN EVERY SLOT, and the fund it is read from");
  need(near(v(close, "index.times"), Math.log(1.012) / night.base.QQQ.u, 1e-5) && near(v(close, "index.month"), Math.log(1.012) / night.base.QQQ.m, 1e-5) && near(v(close, "index.spyMonth"), Math.log(1.01) / night.base.SPY.m, 1e-5), "over the usual days the night stored, a year's and a month's");
  need(near(v(close, "index.sizeGap"), -0.5, 1e-6) && near(v(close, "index.sizeTimes"), Math.abs(Math.log(1.005 / 1.01)) / night.base.size, 1e-4), "small against large");
  need(near(v(close, "breadth.up"), 60 / 90) && v(close, "breadth.n") === 90 && f(close, "breadth.up").label.includes("90 names read live"), "breadth over the names read live, no fund among them, and how many they are");
  need(near(f(close, "breadth.up").place.p, (2 + (666.667 - 500) / 200) / 4, 2e-3) && f(mid, "breadth.up").place === undefined, "ITS PLACE IS AMONG THE SAME NAMES' CLOSES, and none while the session runs");
  need(near(v(close, "vol.median"), -0.6, 1e-6) && near(v(close, "vol.up"), 30 / 90) && near(v(close, "vol.usual"), 0.1 - 0.9 * 1.2, 1e-6) && near(v(close, "vol.extra"), -0.6 + 0.98, 1e-6) && near(f(close, "vol.extra").place.p, (2 + 380 / 400) / 4, 2e-3) && v(mid, "vol.usual") === null, "their volatility, beside what such a day usually brings them");
  need(near(v(close, "vol.slope"), 2, 1e-6) && near(v(close, "vol.premium"), -6, 1e-6), "SPY's live curve");
  const net = rows.market.tide.net[rows.market.tide.net.length - 1], year = night.art.tide.year;
  need(v(close, "tide.net") === net && near(v(close, "tide.year"), year.filter((x) => x < net / 1e6).length / year.length, 1e-5) && near(v(close, "tide.size"), year.filter((x) => Math.abs(x) < net / 1e6).length / year.length, 1e-5), "the live tide in the stored year");
  need(near(v(close, "tide.high"), net) && near(v(close, "tide.low"), -1e7) && close.art.tide.t0 === T + "T14:30:00.000Z", "a live session starts at its open too");
  need(f(mid, "tide.year").grade === 1 && f(close, "tide.year").grade === 3 && / so far/.test(f(mid, "tide.net").label), "HALF A DAY IS NOT PLACED AGAINST WHOLE ONES");
  need(v(close, "sectors.best") === "Energy" && v(close, "sectors.worst") === "Consumer Defensive" && near(f(close, "sectors.spread").place.p, (3 + 900 / 1400) / 4, 2e-3) && f(mid, "sectors.spread").place === undefined, "the live sectors by their funds, their gap in its year at the close");
  need(JSON.stringify([close.art.breadth.year, close.art.gap]) === JSON.stringify([night.yard.up, night.yard.spread]) && mid.art.breadth.year === undefined && mid.art.gap === undefined, "THE LIVE PICTURES CARRY THE NIGHT'S YEAR AT THE CLOSE, and none while the session runs");
  need(v(close, "sectors.turn") === "Energy" && v(close, "sectors.turnNet") === -7.2e7 && near(v(close, "sectors.turnLean"), -0.08, 1e-6), "with every print of the sector, not the fund's own");
  need(v(X.liveMarket(night, { ...rows, funds: liveRows(T, { energy: 7.2e7 }).funds }, { session: T, slot: "close", now: end }), "sectors.turn") === null && v(X.liveMarket(night, { ...rows, funds: undefined }, { session: T, slot: "close", now: end }), "sectors.turn") === null, "and none where the two counts disagree or one is missing");
  need(close.packets.groups.session === S && close.packets.groups.facts.every((x) => x.grade <= 1) && close.packets.boards.facts.every((x) => x.grade <= 1), "last night's packets stay last night's, as context");
  need(close.packets.dealers.session === S && near(v(close, "dealers.spyGap"), Math.log(505 / v(night, "dealers.spyFlip")) / night.base.SPY.u, 1e-4) && f(close, "dealers.spyGamma").grade === 1, "the flip is last night's, the distance today's");
  need(f(X.liveMarket(nightOf({ gamma: { grade: 1 } }), rows, { session: T, slot: "close", now: end }), "dealers.spyFlip").grade === 1, "at no better grade than the night gave it");
  const late3 = { late: 3 }, older = nightOf({ funds: { SPY: late3, QQQ: late3, IWM: late3 } }), aged = X.liveMarket(older, rows, { session: T, slot: "close", now: end });
  need(close.packets.funds.session === previousSession(S) && f(close, "funds.spySum").grade === 2 && close.packets.funds.usable && close.art.funds.length === 3, "fund money two sessions old is still read, under its own date");
  need(f(older, "funds.spySum").grade === 2 && f(aged, "funds.spySum").grade === 1 && f(aged, "funds.spyPlace").grade === 1 && !aged.packets.funds.usable, "a session later it is context");
  need(v(mid, "calendar.releaseIn") === v(night, "calendar.releaseIn") - 1, "a session nearer the release");

  const cut = (iso, only = null) => { const old = liveRows(T, { end: iso }), out = { ...rows }; for (const k of only || Object.keys(rows)) out[k] = old[k]; return out; }, read = (r, slot = "close", at = end) => X.liveMarket(night, r, { session: T, slot, now: at });
  need(read(cut(T + "T15:30:00.000Z")) === null && read(cut(T + "T20:16:00.000Z")) === null, "ROWS THAT STOPPED BEFORE THE CLOSE MAKE NO CLOSE");
  const half = read(cut(T + "T15:30:00.000Z", ["market"]));
  need(half && half.packets.tide.status === "withheld" && half.packets.tide.reason === "the premium path was last read at 18:30 TRT" && half.late.join() === "tide" && v(half, "tide.net") === null && half.packets.sectors.session === S && v(half, "index.day") === 0.012, "a premium path that stopped is withheld with its last hour, and nothing of it is printed: " + JSON.stringify(half && half.packets.tide.reason));
  const bar = { ...rows, market: { ...rows.market, tide: { ...rows.market.tide, t: rows.market.tide.t.slice(0, 20), net: rows.market.tide.net.slice(0, 20) } } };
  need(read(bar).late.join() === "tide" && v(read(bar), "sectors.best") === "Energy", "NOR IS A PATH WHOSE LAST BAR IS OLD in a row that was read in time");
  need(read(cut(T + "T20:50:00.000Z")) !== null && read(cut(T + "T20:49:00.000Z", ["strips"])) === null, "ten minutes before the close is the line");
  need(read(cut(T + "T20:16:00.000Z", ["breadth", "vol", "alerts"])).packets.flagged.session === S && v(read(cut(T + "T20:16:00.000Z", ["breadth", "vol", "alerts"])), "vol.slope") === null && v(read(cut(T + "T20:16:00.000Z", ["breadth"])), "sectors.turn") === null, "each row by its own age");
  need(read(at8, "mid", now) !== null && read(at8, "mid", now + 3600000) === null && read({ ...at8, strips: { ...at8.strips, fresh: undefined } }, "mid", now) === null, "at eight in the evening a row is read for a quarter of an hour or so, and an undated one not at all");

  const T2 = nextSession(T), T3 = nextSession(T2), T4 = nextSession(T3), on = (d, n = night) => X.liveMarket(n, liveRows(d), { session: d, slot: "close", now: Date.parse(d + "T21:30:00Z") });
  need(on(T2) && on(T2).night === S && on(T3).night === S && v(on(T3), "index.day") === 0.012, "A NIGHT THAT FAILED COSTS THE NIGHT'S PACKETS AND NOT THE LIVE ONES, up to three sessions, and the reading says whose night it holds");
  need(f(on(T2), "dealers.spyGap").grade === 1 && f(on(T2), "dealers.spyFlip").grade === 1 && on(T2).packets.groups.session === S, "with nothing of that night called yesterday's");
  need(on(T4) === null && X.liveMarket(night, liveRows(S), { session: S, slot: "close", now: Number(sessionClose(S)) + 1800000 }) === null, "and no older night, nor the night's own session");
  need(X.liveMarket(night, { ...rows, market: { ...rows.market, session: S }, strips: { ...rows.strips, session: S } }, { session: T, slot: "close", now: end }) === null, "live rows of another day make nothing");
  need(X.liveMarket(night, rows, { session: T, slot: "night", now }) === null && X.liveMarket(null, rows, { session: T, slot: "mid", now }) === null, "nor an unknown slot or a missing night");
  const today = structuredClone(night);
  today.art.calendar[0].r = ["the Fed decision", T + "T19:00:00.000Z"];
  const before = X.liveMarket(today, at8, { session: T, slot: "mid", now }), after = X.liveMarket(today, rows, { session: T, slot: "close", now: end });
  need(v(before, "calendar.release") === "the Fed decision" && v(before, "calendar.releaseIn") === 0 && v(before, "calendar.releaseAt").endsWith("at 22:00 TRT"), "a release due later the same day is still ahead at eight in the evening");
  need(v(after, "calendar.release") !== "the Fed decision", "and behind after the close");
  return bad;
}
{
  const bad = liveBattery(L);
  ok(!bad.length, "THE LIVE OVERLAY: " + bad.join("; "));
  checks += 34;
}

const PLANTS = [
  ["the breadth picture's year is the falls'", "year: rungsOf(year.up)", "year: rungsOf(year.down)"],
  ["the gap's year is its better end's", "gap = year ? rungsOf(year.spread) : null", "gap = year ? rungsOf(year.hi, 1e5) : null"],
  ["the usual day is a standard deviation's cousin without its constant", "u = 1.4826 * median(", "u = 1 * median("],
  ["today is in its own usual day", "usual = usualOf(before);", "usual = usualOf(steps.map((s) => s.r * 1.02));"],
  ["a month is its year", "const late = returns.slice(-MARKET.month);", "const late = returns;"],
  ["the size gap is large less small", "100 * (days.IWM.move - days.SPY.move)", "100 * (days.SPY.move - days.IWM.move)"],
  ["five names are held to their weight", "ref: chance ? chance.five.mid : carried.fiveCap", "ref: carried.fiveCap"],
  ["the average stock is weighted", "const equal = sum(stocks, (s) => s.chg) / stocks.length", "const equal = sum(stocks, (s) => s.chg * s.cap) / sum(stocks, (s) => s.cap)"],
  ["a wide fall is placed by the names that rose", "side = most ? up.p : 1 - up.p, since", "side = up.p, since"],
  ["the session starts before its open", ".filter((x) => x.at >= open)", ""],
  ["the range is read from the top", "(net - low.net) / (high.net - low.net)", "(high.net - net) / (high.net - low.net)"],
  ["times are not moved to TRT", "clock(low.at)", "new Date(low.at).toISOString().slice(11, 16) + \" TRT\""],
  ["the run is measured from the wrong end", "run = place < 0.5 ? net - high.net : net - low.net", "run = place < 0.5 ? net - low.net : net - high.net"],
  ["a middling close is the average", "median(year.map(Math.abs))", "(year.reduce((a, x) => a + Math.abs(x), 0) / year.length)"],
  ["volatility change is a fraction", "mid = 100 * median(d), fit", "mid = median(d), fit"],
  ["every day usually brings the same change", "const usual = fit.base + fit.slope * 100 * ctx.day;", "const usual = fit.base;"],
  ["the slope is near less far", "100 * (far - near)", "100 * (near - far)"],
  ["the premium is realised less implied", "100 * (near - rv)", "100 * (rv - near)"],
  ["a sector's premium adds its two sides", "{ net: c.bu - c.be, gross,", "{ net: c.bu + c.be, gross,"],
  ["a sector's two counts need not agree", "r.net !== null && r.sure && Math.abs", "r.net !== null && Math.abs"],
  ["a sliver of a sector's premium is a lean", "Math.abs(r.lean) >= MARKET.sectorLean && ", ""],
  ["a small sector's premium is the market's news", "(r.part >= MARKET.sectorPart || edge) && ", ""],
  ["a sector's day is unweighted", "m.n += 1; m.cap += s.cap; m.part += s.cap * s.chg;", "m.n += 1; m.cap += 1; m.part += s.chg;"],
  ["a sector that agrees counts as against", "wayOf(r.net) === -wayOf(r.move);", "wayOf(r.net) === wayOf(r.move);"],
  ["a sector is placed among the sectors", "place: placeIn(year.lean[k], p.lean)", "place: placeIn(year.lean.map((xs) => xs[200]), p.lean)"],
  ["a flat day counts in a sector's record", "Math.abs(moves[i]) < MARKET.sectorMove || lean[i] === 0", "lean[i] === 0"],
  ["same-day windows are the ones that do not expire", "today.filter((r) => r.exp === session)", "today.filter((r) => r.exp !== session)"],
  ["names that kept their side are counted", "if (wayOf(a) !== wayOf(b)) k += 1;", "if (wayOf(a) === wayOf(b)) k += 1;"],
  ["the flip distance is in percent", "Math.log(d.close / g.flip) / d.usual", "100 * Math.log(d.close / g.flip)"],
  ["the book before the move is the book after it", "gammaAt(g.field, d.before)", "gammaAt(g.field, d.close)"],
  ["the card's own grade is not read", "grade: whole(z.g) ? Math.max(0, Math.min(2, z.g)) : 1", "grade: 2"],
  ["fund shares a fortnight old are still news", "rows = all.filter((r) => r.lag <= MARKET.fundLag)", "rows = all.filter((r) => r.lag <= 10)"],
  ["a short history placed as a year", "&& n >= MARKET.fundSums ? r.below20 : null", "&& n >= 1 ? r.below20 : null"],
  ["one day's money called four weeks'", "over, r.sum, \"usd\"", "over, r.last, \"usd\""],
  ["a late fund graded as the session's", "grade = r.lag ? 2 : 3;", "grade = 3;"],
  ["one fund's date for all three", "own = r.day === day ? null : r.day, over", "own = null, over"],
  ["a future of another day is the session's", "|| last[0] !== session ||", "||"],
  ["a future's usual day holds today", ".filter((s) => s.d < session).map((s) => s.r)", ".map((s) => s.r * 1.02)"],
  ["the late series share one day", "[\"spot crude\", isDay(oil) ? oil : null]", "[\"spot crude\", mode(pairs)]"],
  ["yields of any age", "near <= MARKET.yieldLag", "near <= 30"],
  ["yesterday's yield without its day", "const day = ten[2] === session ? null : ten[2], on", "const day = null, on"],
];
const seen = (...runs) => runs.some((run) => { try { return run().length > 0; } catch { return true; } });
for (const [name, a, b] of PLANTS) {
  const M = await loadMutated("shared/flows-market-dossier.js", [[a, b]]);
  ok(seen(() => ratesBattery(M), () => battery(M, true)), "a planted wrong build passes: " + name);
}
const SIZE_PLANTS = [
  ["the ledger goes whole", "xs.slice(from)]));", "[]]));"],
  ["the newest sessions go first", "xs.slice(from)]));", "xs.slice(0, xs.length - from)]));"],
  ["it stops at ten", "while (hist.d.length > MARKET.place) {\n    const from = Math.min(MARKET.shed, hist.d.length - MARKET.place);", "while (hist.d.length > 10) {\n    const from = Math.min(MARKET.shed, hist.d.length - 10);"],
  ["nothing says what was cut", "    cut.push(name);\n", ""],
  ["a cap a real night outgrows", "capBytes: 36000", "capBytes: 30000"],
];
for (const [name, a, b] of SIZE_PLANTS) ok(sizeBattery(await loadMutated("shared/flows-market-dossier.js", [[a, b]])).length > 0, "a planted wrong build passes: " + name);
const LIVE_PLANTS = [
  ["funds are among the names", "const names = [...strips.values()].filter((s) => !classOf(s.t)), n = names.length", "const names = [...strips.values()].filter((s) => s.t !== \"SPY\"), n = names.length"],
  ["half a day is placed as a whole one", "g = slot === \"close\" ? 3 : 1;", "g = 3;"],
  ["the live session starts before its open", "(p) => p.at >= open && finite(p.net)", "(p) => finite(p.net)"],
  ["last night's groups are today's", "facts: p.facts.map((f) => ({ ...f, grade: Math.min(1, f.grade) })), usable: false", "facts: p.facts"],
  ["one count of a sector's premium is enough", "why.funds ? new Map() : sweepSectors(funds, session), tides", "why.funds ? new Map() : sweepSectors(funds, session), new Map([...sweepSectors(funds, session)].map(([k, v]) => [k, v.net]))"],
  ["fund money that never ages", "> MARKET.fundLag ? 1 : 2", "> 99 ? 1 : 2"],
  ["the day's own releases are dropped at eight", "slot === \"mid\" ? d.d >= session : d.d > session", "d.d > session"],
  ["any earlier night will do", "n >= 1 && n <= LIVE_AGE.nights", "n >= 1"],
  ["only last night will do", "nights: 3 });", "nights: 1 });"],
  ["an older night's flip is yesterday's", "fresh = night.session === previousSession(session);", "fresh = true;"],
  ["the night's grade is not read", "{ grade: Math.min(fresh ? grade : 1, f.grade),", "{ grade: fresh ? grade : 1,"],
  ["the usual day is a plain ratio", "size / b.u, \"times\"", "Math.abs(s.chg) * 100, \"times\""],
  ["no row has an age", "return finite(at) && at >= least ? null : finite(at)", "return true ? null : finite(at)"],
  ["an hour before the close is the close", "closeMin: TIDE_CLOSE_SLACK_MIN,", "closeMin: 60,"],
  ["a path is as old as its row", "const late = why.market || lateAt(path[path.length - 1].at, LIVE_AGE.barMin, ctx);", "const late = why.market;"],
  ["an undated row is a new one", ": \"not dated\";", ": null;"],
  ["the close is written without its premium in silence", "const late = [\"tide\"].filter((k) => !live(k));", "const late = [];"],
  ["a running session is drawn in its year", "...(at ? { year: list(night.yard.up) } : {})", "year: list(obj(night.yard).up)"],
  ["a running gap is drawn in its year", "if (rec.facts.some((f) => f.k === \"wider\")) art.gap", "art.gap"],
  ["a place while the session runs", "const p = slot === \"close\" ? placeOn(rungs, 1000 * v) : null;", "const p = placeOn(rungs, 1000 * v);"],
  ["nobody is told whose night it is", "...(back > 1 ? { night: night.session } : {})", ""],
];
for (const [name, a, b] of LIVE_PLANTS) {
  const M = await loadMutated("shared/flows-market-live.js", [[a, b]]);
  ok(seen(() => liveBattery(M)), "a planted wrong live build passes: " + name);
}

ok(formatFixed(1, { dp: 0 }) === "1" && SESSION_DAYS.includes(S), "the fixtures' own footing");
if (fails.length) { console.error("✗ flows-market-dossier: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 12).join("\n  ")); process.exit(1); }
console.log(`✓ flows-market-dossier: ${checks} checks, ${PLANTS.length + SIZE_PLANTS.length + LIVE_PLANTS.length + 1} planted wrong builds each failed: twelve packets of the whole market, every measure against its own recomputation and the brief's readers, its place in its own year, a sector's premium only where two counts agree, each late series with its own last day, a packet withheld with its reason, no day after the session, and the live overlay that reads no row past its age and keeps last night's packets last night's`);
