import { median, mulberry32, quantileSorted } from "../shared/flows-stats.js";
import { SESSION_DAYS, addSessions, previousSession, sessionIndex } from "../shared/flows-calendar.js";
import { stocksOf } from "../shared/flows-day-story.js";
import { buildMarketDossier } from "../shared/flows-market-dossier.js";
import { heldThemes } from "../shared/flows-market-themes.js";
import { PAST_CODES, oftenOf, pastOn } from "../shared/flows-market-often.js";
import * as Y from "../shared/flows-market-year.js";
import * as X from "../shared/flows-market-deal.js";
import * as P from "../shared/flows-market-past.js";
import { SECTORS, WORLD_SESSION, marketWorld } from "./lib/market-worlds.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const S = WORLD_SESSION, END = sessionIndex(S), DAYS = SESSION_DAYS.slice(END - 260, END + 1);
const near = (a, b, tol = 1e-9) => (Number.isNaN(a) && Number.isNaN(b)) || (typeof a === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)));
const seen = (...runs) => runs.some((run) => { try { return run().length > 0; } catch { return true; } });

function namesOf(rand, n) {
  return Array.from({ length: n }, (_, i) => {
    const px = [50 + rand() * 200], iv = [0.2 + rand() * 0.5], sig = 0.008 + rand() * 0.02;
    for (let k = 1; k < DAYS.length; k++) { px.push(px[k - 1] * (1 + (rand() - 0.49) * 2.4 * sig)); iv.push(Math.max(0.05, iv[k - 1] + (rand() - 0.5) * 0.03)); }
    return { t: "SYY" + (101 + i), sector: SECTORS[i % 4], cap: 1e9 * (1 + rand() * 80), sig, px, iv, call: DAYS.map(() => 1e5 * (1 + rand() * 400)), put: DAYS.map(() => 1e5 * (1 + rand() * 300)), net: DAYS.map(() => Math.round((rand() - 0.5) * 4e6)) };
  });
}
const priced = 70;
function cardOf(s, over = {}) {
  const gap = new Set(over.gaps || []);
  return { sessionDate: over.session || S, panels: { context: { candles: DAYS.map((d, k) => [d, 1, 1, 1, s.px[k], 1e6]).filter((_, k) => !gap.has(k) && k >= (over.from || 0)), breaks: (over.breaks || []).map((k) => ({ date: DAYS[k] })) }, volContext: { ivRank: { rows: DAYS.map((d, k) => ({ date: d, vol: s.iv[k] })).slice(-priced) } } } };
}
function histOf(s) {
  const base = Date.parse(DAYS[0] + "T00:00:00Z"), scale = 3;
  return { d0: DAYS[0], dd: DAYS.map((d) => (Date.parse(d + "T00:00:00Z") - base) / 86400000), volume: { bb: { s: scale, x: s.net.map((v) => Math.round(v / 1000)) }, lcp: { x: s.call.map((v) => Math.round(1000 * Math.log10(v))) }, lpp: { x: s.put.map((v) => Math.round(1000 * Math.log10(v))) } } };
}

const rand0 = mulberry32(5), NAMES = namesOf(rand0, 90), SPLIT = { 7: { breaks: [200] }, 8: { breaks: [120, 121] } }, GAPS = { 11: { gaps: [150] }, 12: { gaps: [DAYS.length - 3] } }, SHORT = { 13: { from: 90 } }, OLD = { 14: { session: previousSession(S) } };
const over = (i) => ({ ...SPLIT, ...GAPS, ...SHORT, ...OLD })[i] || {};
const stocks = NAMES.map((s) => ({ t: s.t, sector: s.sector, cap: s.cap, sig: s.sig, chg: s.px[DAYS.length - 1] / s.px[DAYS.length - 2] - 1 }));
const byName = new Map(NAMES.map((s, i) => [s.t, [s, i]]));
const reader = { cardOf: (t) => { const [s, i] = byName.get(t); return i === 15 ? null : cardOf(s, over(i)); }, histOf: (t) => histOf(byName.get(t)[0]) };

function dayByDay() {
  const use = NAMES.map((s, i) => ({ s, i, o: over(i) })).filter(({ i }) => ![13, 14, 15].includes(i)), last = DAYS.length - 1;
  const close = ({ s, o }, k) => ((o.gaps || []).includes(k) ? null : s.px[k]), broken = ({ o }, k) => (o.breaks || []).includes(k) || (o.breaks || []).includes(k - 1);
  return DAYS.slice(-250).map((d) => {
    const k = DAYS.indexOf(d), moved = use.filter((x) => close(x, k) !== null && close(x, k - 1) !== null && !broken(x, k)).map((x) => ({ ...x, r: x.s.px[k] / x.s.px[k - 1] - 1, w: (x.s.cap / x.s.px[last]) * x.s.px[k - 1] }));
    const dv = k > last - priced + 1 ? use.map((x) => 100 * (x.s.iv[k] - x.s.iv[k - 1])).sort((a, b) => a - b) : [];
    const sectors = SECTORS.slice(0, 4).sort().map((sector) => {
      const own = moved.filter((x) => x.s.sector === sector), prem = use.filter((x) => x.s.sector === sector), gross = prem.reduce((a, x) => a + 10 ** (Math.round(1000 * Math.log10(x.s.call[k])) / 1000) + 10 ** (Math.round(1000 * Math.log10(x.s.put[k])) / 1000), 0);
      return { sector, move: own.reduce((a, x) => a + x.w * x.r, 0) / own.reduce((a, x) => a + x.w, 0), lean: prem.reduce((a, x) => a + 1000 * Math.round(x.s.net[k] / 1000), 0) / gross };
    });
    return { d, up: moved.filter((x) => x.r > 0).length / moved.length, down: moved.filter((x) => x.r < 0).length / moved.length, equal: moved.reduce((a, x) => a + x.r, 0) / moved.length, iv: dv.length ? median(dv) : NaN, ivUp: dv.length ? dv.filter((v) => v > 0).length / dv.length : NaN, sectors, hi: Math.max(...sectors.map((x) => x.move)), lo: Math.min(...sectors.map((x) => x.move)) };
  });
}
const TRUE = dayByDay();
function yearBattery(M) {
  const bad = [], need = (c, m) => { if (!c && bad.length < 8) bad.push(m); }, y = M.marketYear({ stocks, session: S, ...reader }, { names: 50 });
  if (!y) return ["no year"];
  need(y.names === 87 && y.days.length === 250 && y.days[249] === S && y.sectors.join() === SECTORS.slice(0, 4).sort().join(), "250 sessions of the names whose cards are tonight's and hold two hundred closes: " + y.names);
  TRUE.forEach((t, j) => {
    need(y.days[j] === t.d && near(y.up[j], t.up) && near(y.down[j], t.down) && near(y.equal[j], t.equal), "how many rose on " + t.d + ": " + y.up[j] + " and not " + t.up);
    need(near(y.iv[j], t.iv, 1e-7) && near(y.ivUp[j], t.ivUp), "the change in implied volatility on " + t.d);
    t.sectors.forEach((x, k) => need(near(y.moves[k][j], x.move) && near(y.lean[k][j], x.lean, 1e-9), x.sector + " on " + t.d + ", by the value of each name the evening before, and its premium"));
    need(near(y.hi[j], t.hi) && near(y.lo[j], t.lo) && near(y.spread[j], 100 * (t.hi - t.lo)), "the gap between sectors on " + t.d);
  });
  need(M.marketYear({ stocks, session: S, ...reader }, { names: 88 }) === null && M.marketYear({ stocks, session: "2026-12-19", ...reader }, { names: 5 }) === null && M.marketYear({}, {}) === null && M.marketYear({ stocks, session: S, cardOf: () => null }, { names: 1 }) === null, "with too few names, on no session or with no cards there is no year");
  need(M.marketYear({ stocks, session: S, cardOf: reader.cardOf }, { names: 50 }).lean.every((c) => c.every(Number.isNaN)), "without the volume rows no sector has a lean");
  return bad;
}

const col = (...xs) => Float64Array.from(xs), long = Float64Array.from({ length: 101 }, (_, i) => (i === 100 ? 49.5 : i));
function placeBattery(M) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); }, days = SESSION_DAYS.slice(END - 5, END + 1);
  need(JSON.stringify(M.placeAt(long)) === JSON.stringify({ p: 0.5, n: 100 }), "a place is the share of the other days below it: " + JSON.stringify(M.placeAt(long)));
  need(M.placeAt(long, 0).p === 0 && M.placeAt(long, 99).p === 0.99 + 0.01 * 1 - 0 || M.placeAt(long, 99).p === 1, "and never counts the day itself");
  need(M.placeAt(Float64Array.from({ length: 81 }, () => 3)).p === 0.5, "a tie is half below");
  need(M.placeAt(long.slice(0, 40)) === null && M.placeAt(long.slice(0, 41)) !== null && M.placeAt(col(1, NaN)) === null, "forty other days, or none is given");
  need(JSON.stringify(M.sinceAt(col(1, 5, 2, 3, 4, 5), days, 1)) === JSON.stringify({ day: days[1], sessions: 4 }) && JSON.stringify(M.sinceAt(col(1, 5, 2, 3, 4, 1), days, -1)) === JSON.stringify({ day: days[0], sessions: 5 }) && M.sinceAt(col(1, 2, 3), days, 1).day === null && M.sinceAt(col(1, NaN), days, 1) === null, "when it was last as far out, on either side, or never");
  const rand = mulberry32(3), x = Float64Array.from({ length: 90 }, () => (rand() - 0.5) * 4), y = Float64Array.from(x, (v, i) => (i < 20 ? NaN : i === 89 ? 9 : 0.3 - 0.8 * v + (rand() - 0.5) * 0.4)), f = M.volFit(y, x), on = [...x].map((v, i) => [v, y[i]]).slice(20, 89), n = on.length;
  const sx = on.reduce((a, q) => a + q[0], 0), sy = on.reduce((a, q) => a + q[1], 0), sxx = on.reduce((a, q) => a + q[0] ** 2, 0), sxy = on.reduce((a, q) => a + q[0] * q[1], 0), slope = (n * sxy - sx * sy) / (n * sxx - sx * sx), base = (sy - slope * sx) / n;
  need(f && f.n === 69 && near(f.slope, slope, 1e-9) && near(f.base, base, 1e-9) && near(f.extra[89], 9 - base - slope * x[89], 1e-9) && Number.isNaN(f.extra[0]), "the usual change by least squares, TODAY NOT IN ITS OWN LINE");
  const steps = Float64Array.from({ length: 62 }, (_, i) => (i === 61 ? 99 : i > 58 ? NaN : ((37 * i) % 59) / 10)), rungs = M.rungsOf(steps);
  need(rungs.length === 21 && rungs[0] === 0 && rungs[10] === 2900 && rungs[20] === 5800 && M.rungsOf(steps, 10)[20] === 58 && M.rungsOf(steps.slice(0, 40)) === null, "TWENTY-ONE RUNGS OF A YEAR, today not on them: " + rungs.join());
  need(M.volFit(y.slice(0, 59), x.slice(0, 59)) === null && M.volFit(y, new Float64Array(90)) === null, "and none under forty sessions or where the index never moved");
  return bad;
}
for (const [run, M, what] of [[yearBattery, Y, "A YEAR FROM TONIGHT'S CARDS, day by day against its own recomputation"], [placeBattery, Y, "PLACES, SINCE WHEN AND THE USUAL CHANGE"]]) { const bad = run(M); ok(!bad.length, what + ": " + bad.join("; ")); }
checks += 250 * 7 + 10;

const YEAR_PLANTS = [
  ["a split is a fall", "|| broken[i] || broken[i - 1]) continue;", ") continue;"],
  ["a missing close is carried over", "if (!(px[i] > 0) || !(px[i - 1] > 0) ||", "if (px[i] === 0 && i > 0) px[i] = px[i - 1]; if (!(px[i - 1] > 0) ||"],
  ["a sector weighs its names by tonight's value", "cap = perShare * px[i - 1];", "cap = s.cap;"],
  ["a card of another session is tonight's", "card.sessionDate !== session || ", ""],
  ["a name of a few months has a year", "< MARKET_YEAR.closes ||", "< 20 ||"],
  ["a sector's lean is a mean of leans", "snet[own + i] += net[i]; sgross[own + i] += gross[i];", "snet[own + i] += net[i] / gross[i]; sgross[own + i] += 1;"],
  ["premium is its calls", "gross[i] = 10 ** (calls[k] / 1000) + 10 ** (puts[k] / 1000);", "gross[i] = 10 ** (calls[k] / 1000);"],
  ["a flat name rose", "if (r > 0) rose[i] += 1; else if", "if (r > -0.001) rose[i] += 1; else if"],
  ["the median change is a mean", "out.iv[j] = 100 * median(dv[i]);", "out.iv[j] = 100 * dv[i].reduce((a, v) => a + v, 0) / dv[i].length;"],
  ["a day is placed among itself", "if (i === j || !finite(col[i])) continue;", "if (!finite(col[i])) continue;"],
  ["the ladder holds today", "Array.from(col.slice(0, -1)).filter(finite)", "Array.from(col).filter(finite)"],
  ["the ladder stops short of the top", "i / (MARKET_YEAR.rungs - 1)", "i / MARKET_YEAR.rungs"],
  ["a tie is below", "else if (col[i] === now) below += 0.5;", "else if (col[i] === now) below += 1;"],
  ["the last time is the last time further out", "col[i] >= now : col[i] <= now", "col[i] > now : col[i] < now"],
  ["today is in its own line", "for (let i = 0; i < iv.length - 1; i++) if", "for (let i = 0; i < iv.length; i++) if"],
];
for (const [name, a, b] of YEAR_PLANTS) { const M = await loadMutated("shared/flows-market-year.js", [[a, b]]); ok(seen(() => placeBattery(M), () => yearBattery(M)), "a planted wrong year passes: " + name); }

function handOut(rows, deals, seed) {
  const rand = mulberry32(seed), z = rows.map((r) => r.chg / r.sig), five = [], lead = [];
  for (let d = 0; d < deals; d++) {
    const order = rows.map((_, i) => i).map((i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), parts = rows.map((r, i) => r.cap * r.sig * z[order[i]]), way = Math.sign(parts.reduce((a, v) => a + v, 0)), side = parts.map((v) => v * way).filter((v) => v > 0).sort((a, b) => b - a), gross = side.reduce((a, v) => a + v, 0);
    five.push(side.slice(0, 5).reduce((a, v) => a + v, 0) / gross);
    lead.push(side[0] / gross);
  }
  return { five: five.sort((a, b) => a - b), lead: lead.sort((a, b) => a - b) };
}
const HANDS = [21, 22, 23].map((seed) => { const rand = mulberry32(seed), drift = seed === 22 ? 0.2 : 0.62; return Array.from({ length: 160 }, (_, i) => { const sig = (i === 3 && seed === 23 ? 0.03 : 0.008) + rand() * 0.03; return { t: "SYD" + (101 + i), cap: i === 3 && seed === 23 ? 1.45e11 : 1e9 * Math.exp(rand() * 5), sig, chg: i === 3 && seed === 23 ? 6 * sig : (rand() < drift ? 1 : -1) * rand() * 2 * sig }; }); }).map((rows) => [rows, handOut(rows, 3000, 77)]);
const EVEN = Array.from({ length: 100 }, (_, i) => ({ t: "SYE" + (101 + i), cap: 1e9, sig: 0.01, chg: i < 60 ? 0.01 : -0.01 }));
const TWO = [{ t: "GOOGL", cap: 3e12, sig: 0.01, chg: 0.02 }, { t: "GOOG", cap: 1e12, sig: 0.01, chg: 0.04 }];
function dealBattery(M) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  HANDS.forEach(([rows, hand], i) => {
    const c = M.carriedBy(rows, "market|" + i), day = rows.reduce((a, r) => a + r.cap * r.chg, 0), side = rows.filter((r) => r.chg * day > 0).map((r) => ({ t: r.t, part: Math.abs(r.cap * r.chg), cap: r.cap })).sort((a, b) => b.part - a.part), gross = side.reduce((a, r) => a + r.part, 0), five = side.slice(0, 5).reduce((a, r) => a + r.part, 0) / gross, below = (xs, v) => xs.filter((x) => x < v).length / xs.length;
    need(near(c.five, five) && c.lead.t === side[0].t && near(c.lead.share, side[0].part / gross) && c.way === Math.sign(day) && near(c.day, day / rows.reduce((a, r) => a + r.cap, 0)), "what five names made of the side the day took " + i);
    need(c.chance.five.n === 500 && Math.abs(c.chance.five.mid - median(hand.five)) <= 0.02 && Math.abs(c.chance.lead.mid - median(hand.lead)) <= 0.02, "THE MIDDLE OF THE DEALS, against another shuffle and another generator " + i + ": " + c.chance.five.mid + " and " + median(hand.five));
    need(Math.abs(c.chance.five.p - below(hand.five, five)) <= 0.06 && Math.abs(c.chance.lead.p - below(hand.lead, side[0].part / gross)) <= 0.06, "and the day's place among them " + i + ": " + c.chance.five.p + " and " + below(hand.five, five));
    need(JSON.stringify(M.carriedBy(rows, "market|" + i)) === JSON.stringify(c), "one night, one answer");
  });
  const even = M.carriedBy(EVEN, "x");
  need(near(even.five, 5 / 60) && near(even.chance.five.mid, 5 / 60) && near(even.chance.lead.mid, 1 / 60), "names of one size that moved alike share the day evenly");
  need(HANDS[2] && M.carriedBy(HANDS[2][0], "z").chance.lead.p > 0.9, "a name that moved six times its usual day stands out");
  const merged = M.oneClass([...TWO, EVEN[0]]);
  need(merged.length === 2 && merged[0].t === "GOOGL" && merged[0].cap === 4e12 && near(merged[0].chg, 0.025), "TWO CLASSES OF ONE COMPANY ARE ONE NAME, their values added and their moves weighed");
  need(M.oneClass([TWO[1]])[0].t === "GOOG", "a class alone stands for itself");
  need(M.carriedBy(EVEN.slice(0, 40), "x").chance === null && M.carriedBy([], "x") === null, "under fifty names chance is not asked");
  return bad;
}
{ const bad = dealBattery(X); ok(!bad.length, "WHAT CHANCE GIVES FIVE NAMES: " + bad.join("; ")); checks += 17; }
const DEAL_PLANTS = [
  ["nothing is dealt", "const j = Math.floor(rng.uniform() * (i + 1)), t = z[i]; z[i] = z[j]; z[j] = t;", "rng.uniform();"],
  ["percents are dealt, not usual days", "z = Float64Array.from(rows, (r, i) => r.chg / sig[i]);", "z = Float64Array.from(rows, (r, i) => r.chg / 0.02), one = sig.fill(0.02);"],
  ["a deal keeps the day's side", "const way = wayOf(day);\n  let gross", "const way = 1;\n  let gross"],
  ["the share is of both sides", "    if (!(part > 0)) continue;\n    gross += part;", "    gross += Math.abs(part);\n    if (!(part > 0)) continue;"],
  ["ties count as below", "sorted.filter((x) => x < v).length", "sorted.filter((x) => x <= v + 0.05).length"],
  ["a second class is a second name", "return stocks.filter((s) => !at.has(TWINS[s.t]))", "return stocks"],
  ["a class's value is lost", "cap: s.cap + twin.cap,", "cap: s.cap,"],
];
for (const [name, a, b] of DEAL_PLANTS) { const M = await loadMutated("shared/flows-market-deal.js", [[a, b]]); ok(seen(() => dealBattery(M)), "a planted wrong deal passes: " + name); }

const w = marketWorld({ index: 1.3, up: 0.7, iv: -0.6, ivUp: 0.3 }).input, UNI = stocksOf(w.universe, S);
const rand1 = mulberry32(17), own = new Map(UNI.map((s) => {
  const px = [100], iv = [0.3 + rand1() * 0.2], n = 256;
  for (let k = 1; k < n; k++) { px.push(px[k - 1] * (1 + (k === n - 1 ? s.chg : (rand1() - 0.48) * 0.04))); iv.push(Math.max(0.05, iv[k - 1] + (k === n - 1 ? s.iv - s.ivBefore : (rand1() - 0.5) * 0.02))); }
  const days = SESSION_DAYS.slice(END - n + 1, END + 1);
  return [s.t, { sessionDate: S, panels: { context: { candles: days.map((d, k) => [d, 1, 1, 1, px[k], 1]), breaks: [] }, volContext: { ivRank: { rows: days.map((d, k) => ({ date: d, vol: iv[k] })).slice(-120) } } } }];
}));
const NIGHT = { ...w, year: undefined, watch: { rows: UNI.slice(60, 100).map((s) => ({ t: s.t })) } };
function pastBattery(M) {
  const bad = [], need = (c, m) => { if (!c && bad.length < 8) bad.push(m); }, d = M.nightDossier(NIGHT, { session: S, generatedAt: null, cardOf: (t) => own.get(t) });
  if (!d || !d.past || !d.yard) return ["no year beside the dossier"];
  const year = Y.marketYear({ stocks: UNI, session: S, cardOf: (t) => own.get(t) }), roster = new Set([...w.long.rows, ...w.short.rows, ...NIGHT.watch.rows].map((r) => r.t)), some = Y.marketYear({ stocks: UNI.filter((s) => roster.has(s.t)), session: S, cardOf: (t) => own.get(t) }, { names: 60 });
  const closes = new Map(w.tide.days.map((r) => [r[0], r])), rows = w.tide.days, rets = rows.slice(1).map((r, i) => Math.log(r[4] / rows[i][4])), mid = median(rets), usual = 1.4826 * median(rets.map((r) => Math.abs(r - mid))), nets = rows.map((r) => r[3]);
  for (const [name, panel, p] of [["tonight's names", year, d.past.night], ["the names read live", some, d.past.close]]) {
    let n = 0;
    const flags = { "broad-rise": [], "broad-fall": [], "narrow-rise": [], "premium-with": [], "fall-bought": [] }, bits = (hex) => [...hex].flatMap((c) => [8, 4, 2, 1].map((b) => (parseInt(c, 16) & b ? 1 : 0)));
    for (let j = 0; j < 249; j++) {
      const k = rows.findIndex((r) => r[0] === panel.days[j]), move = k > 0 ? rows[k][4] / rows[k - 1][4] - 1 : NaN, times = Math.abs(Math.log(1 + move)) / usual, up = panel.up[j], down = panel.down[j], net = nets[k], at = nets.filter((x) => x < net).length / (nets.length - 1), size = nets.filter((x) => Math.abs(x) < Math.abs(net)).length / (nets.length - 1);
      const known = Number.isFinite(move) && Number.isFinite(up), real = Math.abs(move) >= 0.0025;
      n += known ? 1 : 0;
      flags["broad-rise"].push(known && real && move > 0 && times >= 0.35 && up >= 0.65 ? 1 : 0);
      flags["broad-fall"].push(known && real && move < 0 && times >= 0.35 && down >= 0.65 ? 1 : 0);
      flags["narrow-rise"].push(known && real && move > 0 && times >= 0.35 && up <= 0.48 ? 1 : 0);
      flags["premium-with"].push(known && real && times >= 0.7 && size >= 0.2 && net * move > 0 && (move > 0 ? at >= 0.9 : at <= 0.1) ? 1 : 0);
      flags["fall-bought"].push(known && real && move < 0 && times >= 0.7 && net > 0 && size >= 0.2 && at >= 0.5 ? 1 : 0);
    }
    need(p.n === n && p.from === panel.days[0], name + ": the sessions counted: " + p.n + " and " + n);
    for (const code of Object.keys(flags)) {
      const got = bits(p.held[code] || "").slice(0, 249), want = flags[code];
      need(want.every((v, j) => v === (got[j] || 0)), name + ": " + code + " held on " + want.reduce((a, v) => a + v, 0) + " and not on " + got.reduce((a, v) => a + v, 0) + " sessions");
    }
    need(p.m === 118 && Object.keys(p.held).every((c) => PAST_CODES.includes(c)), name + ": the sessions with implied volatility: " + p.m);
  }
  const steps = rows.slice(1).map((r, i) => [r[0], 100 * (r[4] / rows[i][4] - 1)]), moveOn = new Map(steps), ladder = (xs, q) => quantileSorted([...xs].slice(0, -1).filter(Number.isFinite).sort((a, b) => a - b), q);
  need([0, 0.25, 0.5, 1].every((q) => Math.abs(d.yard.spread[20 * q] - 1000 * ladder(year.spread, q)) <= 1 && Math.abs(d.yard.up[20 * q] - 1000 * ladder(some.up, q)) <= 1), "the ladders the live reading is placed on, the gap between all sectors and the breadth of the names read live");
  need([0, 0.5, 1].every((q) => Math.abs(d.yard.ahead[20 * q] - 1000 * ladder(year.hi.map((v, j) => 100 * v - moveOn.get(year.days[j])), q)) <= 1 && Math.abs(d.yard.behind[20 * q] - 1000 * ladder(year.lo.map((v, j) => moveOn.get(year.days[j]) - 100 * v), q)) <= 1), "and each end of the gap against the index");
  const line = Y.volFit(some.iv, Float64Array.from(some.days, (x) => moveOn.get(x)));
  need(near(d.yard.fit[0], line.slope, 1e-3) && near(d.yard.fit[1], line.base, 1e-3) && d.yard.fit[2] === line.n, "with the usual change of the names read live");
  for (const v of [0.31, 0.48, 0.55, 0.72]) { const past = [...some.up].slice(0, -1).sort((a, b) => a - b), p = past.filter((x) => x < v).length / past.length; need(Math.abs(M.placeOn(d.yard.up, 1000 * v) - p) <= 0.06, "a ladder gives the place it stands for, to a rung: " + v); }
  need(M.placeOn(d.yard.up, -1) === 0 && M.placeOn(d.yard.up, 9e9) === 1 && M.placeOn(null, 1) === null && M.placeOn([1], 1) === null, "and its ends");
  const plain = buildMarketDossier({ ...NIGHT, year }, { session: S });
  need(JSON.stringify(d.packets) === JSON.stringify(plain.packets) && d.print === plain.print, "the year changes the yardsticks and not the record's print");
  need(!M.nightDossier(NIGHT, { session: S, cardOf: () => null }).past && M.nightDossier(NIGHT, { session: S, cardOf: () => null }).packets.breadth.status === "ok", "without cards the figures stand with no place");
  return bad;
}
{ const bad = pastBattery(P); ok(!bad.length, "THE PAST THE NIGHT COUNTS ITS PATTERNS IN: " + bad.join("; ")); checks += 22; }
const PAST_PLANTS = [
  ["the live reading is counted on every name", "marketYear({ stocks: stocks.filter((s) => roster.has(s.t)), session, cardOf }", "marketYear({ stocks, session, cardOf }"],
  ["today is in its own past", "for (let j = 0; j < T; j++) {", "for (let j = 0; j < T - 1; j++) {"],
  ["premium of any size is a lean", "\"tide.size\": all.filter((v) => Math.abs(v) < Math.abs(net)).length / Math.max(1, all.length - 1),", "\"tide.size\": 1,"],
  ["a day's place is its share above", "\"tide.year\": all.filter((v) => v < net).length", "\"tide.year\": all.filter((v) => v > net).length"],
  ["a ladder is read by its nearest rung", "(i - 1 + (v - q[i - 1]) / (q[i] - q[i - 1]))", "(i + 1)"],
];
for (const [name, a, b] of PAST_PLANTS) { const M = await loadMutated("shared/flows-market-past.js", [[a, b]]); ok(seen(() => pastBattery(M)), "a planted wrong past passes: " + name); }

{
  let told = 0;
  for (const spec of [{ index: 1.6, up: 0.78 }, { index: -1.7, up: 0.3, tide: 0.05 }, { index: 1.1, up: 0.5 }, { index: 0.1, spy: 0.1, up: 0.5 }]) {
    const base = marketWorld(spec).input, d = P.nightDossier({ ...base, year: undefined, watch: NIGHT.watch }, { session: S, cardOf: (t) => own.get(t) });
    for (const t of heldThemes(d)) { const o = oftenOf(pastOn(d), [t.code]); if (o) { told += 1; ok(o.k <= 0.2 * o.n, "NO PATTERN THAT HELD ON MORE THAN A FIFTH OF ITS YEAR IS TOLD: " + t.code + " " + o.k + " of " + o.n); } }
  }
  ok(told >= 3, "and the patterns told have a rate: " + told);
  const t0 = process.cpuUsage(), many = Array.from({ length: 930 }, (_, i) => ({ ...UNI[i % UNI.length], t: "SYM" + i })), cards = (t) => own.get(UNI[Number(t.slice(3)) % UNI.length].t);
  const y = Y.marketYear({ stocks: many, session: S, cardOf: cards }), used = process.cpuUsage(t0);
  ok(y.names === 930 && used.user + used.system < 8e6, "nine hundred names in seconds: " + Math.round((used.user + used.system) / 1000) + " ms");
}
ok(addSessions(S, 0) === S, "the fixtures' own footing");
if (fails.length) { console.error("✗ flows-market-year: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 12).join("\n  ")); process.exit(1); }
console.log(`✓ flows-market-year: ${checks} checks, ${YEAR_PLANTS.length + DEAL_PLANTS.length + PAST_PLANTS.length} planted wrong builds each failed: a year of the market from tonight's cards against its own recomputation, a place that never counts its own day, the change such a day usually brings, what chance gives five names against another shuffle, two classes as one name, and the past in which a pattern's sessions are counted`);
