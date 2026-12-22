import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { repriceStructure, sliceFromSummary } from "../shared/flows-quant-card.js";
import { sliceTotalVariance } from "../shared/flows-quant-smile.js";
import { CLOSED_DAY, MEAN_SESSION, marketClock, stepWeight } from "../shared/flows-market-clock.js";
import { closeUtcMs, shiftDay } from "../shared/flows-quant-time.js";
import { xoshiro128ss } from "../shared/flows-rng.js";
import { exercisePressure } from "../shared/flows-vendor-extras.js";
import { loadBook } from "./lib/book-variant.mjs";
import { sessionsTo } from "./lib/book-world.mjs";

const FX = JSON.parse(readFileSync(new URL("./fixtures-book.json", import.meta.url), "utf8"));
const FILES = ["flows-book-value.js", "flows-book-ends.js", "flows-book-pack.js", "flows-book-sim.js", "flows-book-risk.js"];
const REAL = await loadBook(FILES);
const near = (a, b, rel, abs = 0) => Math.abs(a - b) <= Math.max(abs, rel * Math.abs(b));

assert.equal(FX.provenance.sha256, createHash("sha256").update(readFileSync(new URL("./gen-book-fixtures.py", import.meta.url))).digest("hex"), "the fixture was written by the script beside it");
assert.ok(FX.legs.length >= 200 && FX.names.every((n) => Math.abs(n.px - 100) > 20), "two hundred legs, away from a hundred");

function pricing(M) {
  const bad = [], models = new Map(FX.names.map((rec) => [rec.t, M.openName(rec)]));
  let worst = 0;
  FX.legs.forEach((l, i) => {
    const m = models.get(l.t), c = M.legAt(m, { y: l.y, k: l.k, x: l.x }, M.timeOf(m, l.ms)), leg = { y: l.y, k: l.k, x: l.x };
    const got = M.priceAt(c, leg, l.S, l.v), want = Number(l.price), floor = 1e-9 * l.S;
    worst = Math.max(worst, Math.abs(got - want) / l.S);
    if (!near(got, want, 1e-8, floor)) bad.push(`leg ${i} ${l.t} ${l.k}${l.y} ${l.x}: ${got} not ${want}`);
    const g = M.greeksAt({ ...c, sigma: c.sigma * Math.exp(l.v * c.fade) }, leg, l.S);
    for (const [k, unit] of [["delta", 1], ["gamma", 1 / l.S], ["vega", l.S]]) if (!near(g[k], Number(l[k]), 1e-7, 1e-8 * unit)) bad.push(`leg ${i} ${k}: ${g[k]} not ${l[k]}`);
  });
  return { bad, n: 4 * FX.legs.length, worst };
}

function fair(M) {
  const bad = [];
  FX.fair.forEach((l, i) => {
    const m = M.openName(FX.names.find((n) => n.t === l.t), { now: l.opened }), leg = { y: l.y, k: l.k, x: l.x }, got = M.priceAt(M.legAt(m, leg, M.timeOf(m, l.ms), M.varianceBetween), leg, l.S);
    if (!near(got, Number(l.price), 1e-7, 1e-8 * l.S)) bad.push(`what is left of leg ${i} ${l.t} ${l.k}${l.y} ${l.x}: ${got} not ${l.price}`);
  });
  return { bad, n: FX.fair.length };
}

function books(M) {
  const bad = [], hold = (got, want, what, unit) => { if (!near(got, Number(want), 1e-7, 1e-6 * unit)) bad.push(`${what}: ${got} not ${want}`); };
  let n = 0;
  FX.books.forEach((b, i) => {
    const rec = FX.names.find((r) => r.t === b.t), pack = { v: 1, status: "ok", market: b.t, session: rec.s, dates: sessionsTo(rec.at, rec.c.length), names: [rec], absent: [], logos: {} };
    const legs = [...(b.shares ? [{ q: b.shares, y: "S", k: null, x: null }] : []), ...b.legs.map(([q, y, k, x]) => ({ q, y, k, x }))], book = M.openBook({ pack, positions: [{ t: b.t, f: "custom", n: 1, e: null, legs }], clock: M.clockAt(b.ms), horizon: 5 });
    const g = M.greeksOf(book), t = M.thetaTo(book), unit = Math.max(100, Math.abs(Number(b.value))), said = `book ${i} ${b.t}`;
    hold(book.total0, b.value, `${said} value`, unit); hold(g.dollars, b.dollars, `${said} delta`, unit); hold(g.bend, b.bend, `${said} gamma`, unit); hold(g.vega, b.vega, `${said} vega`, unit);
    if (t.day !== b.day) bad.push(`${said}: theta runs to ${t.day}, not ${b.day}`);
    hold(t.sum, b.time, `${said} time`, unit); hold(t.report, b.report, `${said} report`, unit); n += 7;
    for (const shock of ["none", "down", "up"]) {
      const grid = M.gridOf(book, { driver: b.t, shock });
      hold(grid.day, b.typical, `${said} typical day`, 1e-4);
      grid.total.forEach((v, j) => { n++; hold(v, b.cells[shock][j], `${said} ${shock} ${j - 3}`, unit); });
    }
  });
  return { bad, n };
}

function clock() {
  const bad = [], hold = (ok, what) => { if (!ok) bad.push(what); }, c = marketClock("2026-12-18"), at = (text) => c.at(Date.parse(text));
  hold(CLOSED_DAY === 0.3 && near(MEAN_SESSION, 1 + 0.3 * 113 / 252, 1e-15), "a closed day counts three tenths of a session");
  for (const [d, want] of [["2026-12-18", 0], ["2026-12-21", 1.6], ["2026-12-24", 4.6], ["2026-12-28", 6.5], ["2026-12-17", -1], ["2026-12-14", -4], ["2026-12-11", -5.6]]) hold(near(c.of(d), want, 1e-12, 1e-12), `to ${d}: ${c.of(d)} not ${want}`);
  hold(near(at("2026-12-21T14:30:00Z"), 0.6, 1e-12) && near(at("2026-12-21T17:45:00Z"), 1.1, 1e-12) && near(at("2026-12-20T17:00:00Z"), 0.45, 1e-12) && near(at("2026-12-22T02:00:00Z"), 1.6, 1e-12), "a session passes from its open to its close, a closed day from midnight to midnight");
  hold(near(at("2026-12-24T16:15:00Z"), 4.1, 1e-12), "half a short session is half a session");
  hold(near(stepWeight("2026-12-18", "2026-12-21"), 1.6 / MEAN_SESSION, 1e-12) && near(stepWeight("2026-12-24", "2026-12-28"), 1.9 / MEAN_SESSION, 1e-12) && near(stepWeight("2026-12-21", "2026-12-22"), 1 / MEAN_SESSION, 1e-12), "a step over a weekend weighs its closed days");
  return { bad, n: 11 };
}

function exercise(M) {
  const bad = [], days = Array.from({ length: 24 }, (_, i) => shiftDay("2026-12-18", i));
  let n = 0;
  for (const today of days.slice(0, 8)) for (const d of days) for (const expiry of ["2026-12-24", "2026-12-31", "2027-01-08"]) {
    const told = exercisePressure({ exDates: [d], expiry, today }), got = M.exerciseBefore({ d, k: "declared" }, expiry, today), to = shiftDay(d, 4);
    const window = exercisePressure({ exDates: [], expected: { from: d, to }, expiry, today }), seen = M.exerciseBefore({ d, to, k: "expected" }, expiry, today);
    n += 2;
    if (JSON.stringify(got) !== JSON.stringify(told.state === "declared" ? { day: told.exDate, to: null, by: told.lastExerciseDay } : null)) bad.push(`ex ${d} before ${expiry} on ${today}: ${JSON.stringify(got)} not ${JSON.stringify(told)}`);
    if (JSON.stringify(seen) !== JSON.stringify(window.state === "expected" ? { day: d, to, by: null } : null)) bad.push(`expected ${d} before ${expiry} on ${today}: ${JSON.stringify(seen)}`);
  }
  return { bad, n };
}

function conventions(M) {
  const bad = [], hold = (ok, what) => { if (!ok) bad.push(what); };
  const m = M.openName(FX.names[0]), at = closeUtcMs(m.rec.at), end = "2027-01-15", K = 150, leg = { q: 1, y: "C", k: K, x: end };
  const T = M.timeOf(m, closeUtcMs(end)), ev = m.ev.T, before = ev - 1e-6, after = ev + 1e-6;
  const own = M.varianceLeft(m, K, 0, T), node = m.nodes.find((n) => n.e === end), slice = node.slice.params, k = Math.log(K / node.F);
  hold(near(own, slice.a + slice.b * (slice.rho * (k - slice.m) + Math.hypot(k - slice.m, slice.sigma)), 1e-12), "today a leg reads its own slice");
  const crush = M.varianceLeft(m, K, before, T) - M.varianceLeft(m, K, after, T);
  hold(near(crush, m.ev.J2, 0.01), `the report's variance leaves with the report: ${crush} of ${m.ev.J2}`);
  hold(M.varianceLeft(m, K, 0, M.timeOf(m, closeUtcMs("2027-01-08"))) < M.varianceLeft(m, K, 0, T) - m.ev.J2 * 0.8, "an expiry before the report holds none of it");
  const lone = M.openName(FX.names[1]), t = M.timeOf(lone, closeUtcMs("2026-12-28")), E = "2027-01-15", tau = M.timeOf(lone, closeUtcMs(E)) - t;
  const a = lone.nodes[0], b = lone.nodes[1], f = (21 - 6.5 - 9.5) / (21 - 9.5), w = (n) => { const p = n.slice.params, x = Math.log(1500 / n.F) - p.m; return p.a + p.b * (p.rho * x + Math.hypot(x, p.sigma)); };
  hold(near(M.varianceLeft(lone, 1500, t, tau + t), (1 - f) * w(a) + f * w(b), 1e-12), "a later day reads the volatility of the sessions that remain, at the same strike");
  const plain = w(a) * 6.5 / 9.5;
  hold(near(M.varianceBetween(lone, 1500, t, tau + t), w(b) - plain, 1e-12) && !near(M.varianceLeft(lone, 1500, t, tau + t), w(b) - plain, 0.05), "and what is left of today's own surface is the difference of two dates");
  const deep = { y: "P", k: 3000, x: "2027-12-17" }, dc = M.legAt(lone, deep, 0), dg = M.greeksAt(dc, deep, 1450.25);
  hold(M.priceAt(dc, deep, 1450.25) === 3000 - 1450.25 && M.onFloor(dc, deep, 1450.25) && dg.delta === -1 && dg.gamma === 0 && dg.vega === 0 && !M.onFloor(dc, { ...deep, y: "C" }, 1450.25), "a deep put is worth what exercising it pays, and moves with the stock");
  hold(M.exercisePays({ y: "C", k: 100 }, 110) === 10 && M.exercisePays({ y: "P", k: 100 }, 110) === 0, "exercise pays the difference or nothing");
  const lean = M.openName(FX.names[1]), before30 = M.legAt(lean, { y: "C", k: 1500, x: E }, 0).sigma, year = M.legAt(lean, { y: "C", k: 1500, x: "2027-12-17" }, 0).sigma;
  lean.lift = 0.1;
  hold(near(M.legAt(lean, { y: "C", k: 1500, x: E }, 0).sigma, before30 * Math.exp(0.1), 1e-12) && near(M.legAt(lean, { y: "C", k: 1500, x: "2027-12-17" }, 0).sigma, year * Math.exp(0.1 * Math.sqrt(30 / 364)), 1e-12), "today's move lifts the surface, less far out");
  const c0 = M.legAt(lone, { y: "C", k: 1500, x: E }, 0);
  hold(M.legAt(lone, { y: "C", k: 1500, x: E }, 0).sigma === c0.sigma && M.priceAt(c0, { y: "C", k: 1500 }, 1500) > M.priceAt(c0, { y: "C", k: 1500 }, 1400), "the volatility of a strike does not move with the price");
  const up = (M.priceAt(c0, { y: "C", k: 1500 }, 1450.35) - M.priceAt(c0, { y: "C", k: 1500 }, 1450.15)) / 0.2;
  hold(near(M.greeksAt(c0, { y: "C", k: 1500 }, 1450.25).delta, up, 1e-6), "delta is the slope of the same price");
  const done = M.legAt(lone, { y: "P", k: 1500, x: E }, M.timeOf(lone, closeUtcMs(E)));
  hold(done.done === true && M.priceAt(done, { y: "P", k: 1500 }, 1450) === 50 && M.priceAt(done, { y: "C", k: 1500 }, 1450) === 0, "at its expiry a leg is what it pays");
  const share = M.legAt(lone, { y: "S" }, M.timeOf(lone, closeUtcMs(E))), F = lone.px * Math.exp(lone.carry(tau + t));
  hold(near(share.grow * F, lone.px / node0(lone, E).D, 1e-9), "shares keep their dividends: the mean is money at the rate");
  const later = M.openName(FX.names[0], { now: closeUtcMs("2026-12-22") }), then = M.timeOf(later, closeUtcMs("2026-12-22"));
  hold(M.positionValue(later, { n: 200, legs: [{ q: 1, y: "S" }] }, 1450.25, then) === 290050 && M.positionValue(later, { n: 200, legs: [{ q: 1, y: "S" }] }, 1450.25, 0) === 290050 && M.legAt(later, { y: "S" }, then + 0.1).grow > 1.0001, "shares are worth their price today and before, and gather dividends after");
  const far = M.legAt(lone, { y: "C", k: 1500, x: "2027-12-17" }, 0), soon = M.legAt(lone, { y: "C", k: 1500, x: "2026-12-31" }, 0);
  hold(soon.fade === 1 && near(far.fade, Math.sqrt(30 / 365 / far.tau), 1e-12) && far.fade < 0.3, "a shock fades with the root of time past thirty days");
  hold(M.bounded(9) === Math.log(2) && M.bounded(-9) === Math.log(0.5), "a shock is bounded between half and double");
  hold(M.positionValue(lone, { n: -2, f: "vertical", legs: [{ q: 1, y: "C", k: 1500, x: E }, { q: -1, y: "C", k: 1550, x: E }] }, 1450.25, 0) < 0, "a short spread is worth less than nothing");
  hold(M.costOf({ n: -5, e: 1.2, f: "vertical" }) === -600 && M.costOf({ n: 100, e: 412.3, f: "shares" }) === 41230 && M.costOf({ n: 1, e: null, f: "single" }) === null, "cost is what was paid, a credit below zero");
  hold(M.openName({ ...FX.names[0], ev: null }).ev === null && M.legMarks(m, { y: "C", k: 400, x: end }).join() === "outside" && M.legMarks(m, { y: "C", k: 150, x: "2027-06-17" }).join() === "far" && M.legMarks(m, { y: "C", k: 150, x: "2027-05-21" }).join() === "between" && M.legMarks(M.openName(FX.names[2]), { y: "C", k: 8, x: "2027-01-15" }).join() === "one" && M.legMarks(m, { y: "C", k: 150, x: "2028-01-21" }).join() === "beyond" && M.legMarks(m, { y: "C", k: 150, x: end }).length === 0, "marks say where a volatility comes from");
  const fri = M.clockAt(Date.parse("2026-12-19T15:00:00Z")), mid = M.clockAt(Date.parse("2026-12-21T17:45:00Z")), pre = M.clockAt(Date.parse("2026-12-21T13:00:00Z"));
  hold(fri.day === "2026-12-18" && fri.left === 0 && mid.day === "2026-12-21" && near(mid.left, 0.5, 1e-9) && pre.day === "2026-12-18" && pre.left === 0, "the clock knows the session and what is left of it");
  hold(M.daysAhead("2026-12-23", 3).join() === "2026-12-24,2026-12-28,2026-12-29", "the days ahead are sessions");
  hold(M.skewAt(lone, 30 / 365) < -0.2, "the skew of a name that falls faster is below zero");
  return { bad, n: 23 };
}
const node0 = (m, e) => m.nodes.find((n) => n.e === e);

function engine(M) {
  const bad = [], rec = FX.names[1], m = M.openName(rec), e = rec.ex[1], p = e[7];
  const block = { spot: rec.px, pLaw: null, expiries: [{ expiry: e[0], T: e[1], sessions: 18, hSessions: 18, forward: { F: e[2], D: e[3] }, smile: { method: "svi", params: { a: p[0], b: p[1], rho: p[2], m: p[3], sigma: p[4] } } }] };
  const legs = [{ type: "P", K: 1380, side: 1, qty: 1 }, { type: "P", K: 1420, side: -1, qty: 2 }, { type: "C", K: 1500, side: 1, qty: 3 }];
  const site = repriceStructure({ engine: block, legs, expiry: e[0] });
  const mine = legs.reduce((s, l) => s + (l.side > 0 ? 1 : -1) * l.qty * M.priceAt(M.legAt(m, { y: l.type, k: l.K, x: e[0] }, 0), { y: l.type, k: l.K }, rec.px), 0);
  if (!near(mine, site.model, 0, 1e-4)) bad.push(`the engine prices the same structure at ${site.model}, the book at ${mine}`);
  return { bad, n: 1 };
}

function pack(M) {
  const bad = [], hold = (ok, what) => { if (!ok) bad.push(what); };
  const candle = (d, c) => [d, c, c, c, c, 1], day = (i) => new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10);
  const smile = { method: "essvi", n: 20, twoSided: 20, fitInTwoSided: 1, rmseIvPts: 0.4, atmIv: 0.41234567, params: { a: 0.0011, b: 0.031, rho: 0.05, m: -0.004, sigma: 0.061 }, kq: [-0.2, 0.3], dk: 0.02 };
  const fit = (expiry, more = {}) => ({ expiry, T: 0.0767, forward: { F: 142.37, D: 0.99665 }, smile: { ...smile, ...more } });
  const card = ["2026-12-18", "Technology", "2026-12-18", 141.94, [fit("2027-01-15"), fit("2027-01-22", { rmseIvPts: 9, twoSided: 2 }), fit("bad")], { date: "2027-01-13", jq: 0.061 }, { omega: 5e-5, alpha: 0.1, beta: 0.85, sigma2Next: 0.002 }, 3, Array.from({ length: 300 }, (_, i) => candle(day(i), 100 + i)), [{ date: day(60) }]];
  const extra = [{ status: "ok", spotVolCorr: -0.75, volOfVolRel: 1.5, phi: 0.93, iv: 0.51 }, [{ expiry: "2027-01-15", iv: 0.4 }, { expiry: "2027-02-19", iv: 0.45 }], 0.05, { d: "2027-01-13", when: "unknown", confirmed: false }, [["2026-10-14", "postmarket", 0.03, -0.04], ["2026-07-15", "postmarket", 0.03, 0.05], ["2026-04-15", "postmarket", 0.03, 0.02], ["2026-01-14", "postmarket", 0.03, null]], { none: false, nextEx: "2027-01-06" }];
  const rows = [["card:SYB101", card], ["card-x:SYB101", extra], ["card:SPY", [...card.slice(0, 1), null, ...card.slice(2, 9), null]], ["universe", [["SYB101", "SYB909"], "2026-12-18", [5000, 4100], [6000, 4100]]], ["roster", { SPY: "index" }], ["relations", [["SYB101"], [181], [52]]], ["logo:SYB101", ["image/webp", "UklGRg=="]], ["logo:SPY", ["image/svg+xml", "PHN2Zz4="]]].map(([id, part]) => ({ id, part: JSON.stringify(part) }));
  const p = M.buildPack(["SYB101", "SYB909", "SYB000"], rows), a = p.names.find((n) => n.t === "SYB101");
  hold(p.names.length === 2 && p.names[0].t === "SPY", "the market comes along");
  hold(JSON.stringify(p.absent) === JSON.stringify([["SYB909", "card"], ["SYB000", "cover"]]), `a name with no card and one not covered: ${JSON.stringify(p.absent)}`);
  hold(p.dates.length === 260 && a.c.length === 260 && a.c[259] === 399 && a.c.every((c, i) => (c !== null) === (p.dates[i] >= day(60))), "at most 260 closes on one axis, and none before a break");
  hold(a.ex.length === 2 && a.ex[0][4] === "sound" && Array.isArray(a.ex[0][7]) && a.ex[1][4] === "loose" && a.ex[1][7] === null && a.ex[1][5] === 0.4123, "a fit the gate withholds keeps one volatility and no curve");
  hold(JSON.stringify(a.xt) === JSON.stringify([["2027-02-19", 0.45]]), "a listed expiry without a fit keeps its volatility");
  hold(a.ev.w === "postmarket" && a.ev.s === "past" && a.ev.r === "2027-01-14" && a.ev.j === 0.061 && a.ev.m.length === 3 && a.ev.p.includes("2026-10-15"), "a report with no stated time takes the time of the past ones");
  hold(a.b === 1.81 && a.r2 === 0.52 && a.dv.d === "2027-01-06" && a.dv.k === "declared" && a.v[0] === -0.75 && a.g[4] === 3, "beta, ex-dividend, volatility and law");
  hold(p.logos.SYB101 === "data:image/webp;base64,UklGRg==" && !("SPY" in p.logos), "a mark travels with the pack, never as markup");
  hold(M.readNames(["nvda ", "NVDA", "BRK.B"]).join() === "NVDA,BRK.B" && M.readNames(["../x"]) === null && M.readNames([]) === null && M.readNames(Array.from({ length: 41 }, (_, i) => "A" + String.fromCharCode(65 + i % 26))) === null && M.readNames("NVDA") === null, "names are read strictly");
  hold(M.shapeReport({ d: "2027-01-27", when: "unknown" }, [], null, null).s === "unknown" && M.shapeReport({ d: "2027-01-27", when: "unknown" }, [], null, null).r === "2027-01-28", "a report time nobody states counts on the later session");
  hold(M.packIds(["SPY", "SYB101"]).length === 3 + 3 * 2, "one read a part");
  const earlier = (part) => M.buildPack(["SYB101"], rows.map((r) => (r.id === "universe" ? { ...r, part: JSON.stringify(part) } : r))).names.map((n) => n.u);
  hold(JSON.stringify(p.names.map((n) => n.u)) === "[null,1.2]", `the volatility of the session before against the card's own: ${JSON.stringify(p.names.map((n) => n.u))}`);
  hold([[["SYB101"], "2026-12-17", [5000], [6000]], [["SYB101"], "2026-12-18", [5000], [null]], [["SYB101"], "2026-12-18", [0], [6000]], [["SYB101"], "2026-12-18", null, null], [["SYB101"], "2026-12-18"]].every((part) => JSON.stringify(earlier(part)) === "[null,null]"), "none from a list of another session, and none where one of the two is missing");
  const bent = { method: "curve", base: "essvi", n: 30, atmIv: 0.41, knots: [-11, ...Array.from({ length: 23 }, (_, i) => Math.round(160 * Math.cos(i / 3)))] };
  const valued = (more) => { const m = M.openName({ ...M.buildPack(["SYB101"], rows.map((r) => (r.id === "card:SYB101" ? { id: r.id, part: JSON.stringify(card.map((v, i) => (i === 4 ? [fit("2027-01-15", more)] : v))) } : r))).names.find((x) => x.t === "SYB101"), ev: null }); return (k) => M.plainVariance(m, k, m.nodes[0].V); };
  const own = sliceFromSummary(fit("2027-01-15", bent)), under = sliceFromSummary(fit("2027-01-15")), at = (s, k) => sliceTotalVariance(s, Math.log(k / 142.37)), strikes = [105, 120, 134, 151, 170], seen = valued(bent), lost = valued({ ...bent, knots: ["x"] });
  hold(strikes.every((k) => near(seen(k), at(own, k), 1e-6)) && strikes.some((k) => Math.abs(at(own, k) / at(under, k) - 1) > 0.01), "an expiry with a curve of its own is valued on that curve, not on the slice under it");
  hold(strikes.every((k) => near(lost(k), at(under, k), 1e-6)), "and a code that cannot be read falls back to the slice");
  return { bad, n: 15 };
}

const STEP = 0.5, TOP = 400;

function brings(p, S) {
  let sum = 0;
  for (const l of p.legs) {
    if (l.y === "S") sum += l.q * S;
    if (l.y === "C" && S > l.k) sum += l.q * 100 * (S - l.k);
    if (l.y === "P" && S < l.k) sum += l.q * 100 * (l.k - S);
  }
  return p.n * sum;
}

function tried(list) {
  const names = [...new Set(list.map((p) => p.t))], known = list.reduce((s, p) => s + p.cash - p.cost, 0);
  let least = known, most = known;
  for (const t of names) {
    const mine = list.filter((p) => p.t === t), at = (S) => mine.reduce((s, p) => s + brings(p, S), 0), far = at(2e6) - at(1e6);
    let low = Infinity, high = -Infinity;
    for (let S = 0; S <= TOP; S += STEP) { const v = at(S); if (v < low) low = v; if (v > high) high = v; }
    least = least === null || far < -1 ? null : least + low;
    most = most === null || far > 1 ? null : most + high;
  }
  return { least, most };
}

const SHAPES = [
  (k) => [[1, "C", k]], (k) => [[1, "P", k]], (k, w) => [[1, "C", k], [-1, "C", k + w]], (k, w) => [[1, "P", k], [-1, "P", k - w]], (k) => [[1, "C", k], [1, "P", k]], (k, w) => [[1, "C", k + w], [1, "P", k - w]],
  (k, w) => [[1, "C", k - w], [-2, "C", k], [1, "C", k + w]], (k, w) => [[1, "P", k - 2 * w], [-1, "P", k - w], [-1, "C", k + w], [1, "C", k + 3 * w]], (k, w) => [[1, "C", k], [-2, "C", k + w]], (k, w) => [[100, "S", null], [-1, "C", k + w]],
  (k, w) => [[100, "S", null], [1, "P", k - w], [-1, "C", k + w]], () => [[1, "S", null]], (k, w) => [[1, "C", k], [-1, "P", k], [-1, "C", k + w], [1, "P", k + w]],
];

function ends(M) {
  const bad = [], hold = (ok, what) => { if (!ok) bad.push(what); }, rng = xoshiro128ss("ends"), pick = (n) => Math.floor(rng.uniform() * n), same = (a, b) => (a === null || b === null ? a === b : near(a, b, 1e-12, 1e-6));
  const drawOf = (t, x) => {
    const legs = SHAPES[pick(SHAPES.length)](60 + pick(200) / 2, (1 + pick(40)) / 2).map(([q, y, k]) => ({ q, y, k, x: y === "S" ? null : x })), lone = legs.length === 1 && legs[0].y === "S";
    return { t, n: (pick(2) ? 1 : -1) * (1 + pick(lone ? 300 : 12)), legs, cash: pick(6) ? 0 : pick(4000) - 2000, cost: Math.round((rng.uniform() - 0.4) * 900000) / 100, part: false };
  };
  let n = 0, open = 0, shut = 0;
  for (let i = 0; i < 700; i++) {
    const p = drawOf("SYB201", "2027-01-15"), got = M.positionEnds(p), want = tried([p]);
    hold(got !== null && same(got.least, want.least) && same(got.most, want.most), `${p.n} of ${JSON.stringify(p.legs.map((l) => [l.q, l.y, l.k]))} for ${p.cost}: ${JSON.stringify(got)} not ${JSON.stringify(want)}`);
    n++; if (want.least === null) open++; else shut++;
  }
  hold(open > 80 && shut > 400, `the drawn positions lose without a limit and with one: ${open}, ${shut}`);
  for (let i = 0; i < 300; i++) {
    const days = { SYB201: "2027-01-15", SYC302: "2027-01-22", SYD403: "2027-02-19" }, list = Array.from({ length: 1 + pick(6) }, () => { const t = Object.keys(days)[pick(3)]; return drawOf(t, days[t]); }), got = M.bookEnds(list), want = tried(list);
    hold(got !== null && same(got.least, want.least) && same(got.most, want.most), `a book of ${list.length}: ${JSON.stringify(got)} not ${JSON.stringify(want)}`); n++;
  }
  const leg = (q, y, k = null, x = "2027-01-15") => ({ q, y, k, x: y === "S" ? null : x }), of = (n1, cost, ...legs) => ({ t: "SYB201", n: n1, legs, cash: 0, cost, part: false }), say = (e) => e && [e.least, e.most];
  const fixed = [
    [[of(1, 345, leg(1, "C", 145))], [-345, null], "a bought call loses what was paid and gains without a limit"],
    [[of(-1, -345, leg(1, "C", 145))], [null, 345], "a sold call loses without a limit and gains what was taken in"],
    [[of(-1, -345, leg(1, "P", 145))], [-14155, 345], "a sold put loses its strike less what was taken in"],
    [[of(-5, -600, leg(1, "P", 60), leg(-1, "P", 55))], [-1900, 600], "a sold spread loses its width less the credit"],
    [[of(100, 14000, leg(1, "S"))], [-14000, null], "bought shares lose their price"],
    [[of(-100, -14000, leg(1, "S"))], [null, 14000], "sold shares lose without a limit"],
    [[of(100, 14000, leg(1, "S")), of(-1, -200, leg(1, "C", 150))], [-13800, 1200], "a call sold against the shares of another line is covered"],
    [[of(100, 14000, leg(1, "S")), of(-2, -400, leg(1, "C", 150))], [null, 1400], "and one more than the shares is not"],
    [[of(1, -50, leg(1, "C", 100), leg(-2, "C", 110), leg(1, "C", 120))], [50, 1050], "a structure that was paid to be held cannot lose"],
    [[{ ...of(1, 500, leg(1, "C", 145)), cash: 200 }], [-300, null], "what an ended leg paid is kept"],
    [[of(1, 200, leg(-1, "C", 100), leg(1, "C", 100, "2027-02-19"))], null, "legs that end on two days have no one expiry"],
    [[of(1, 200, leg(1, "C", 100)), of(1, 300, leg(1, "P", 100, "2027-02-19"))], null, "nor have two lines of a name that end on two"],
    [[of(1, 200, leg(1, "C", 100)), { ...of(1, 300, leg(1, "P", 100, "2027-02-19")), t: "SYC302" }], [-500, null], "two names may end on two"],
    [[of(1, null, leg(1, "C", 100))], null, "with no entry price nothing is said"],
    [[of(1, 200, leg(1, "C", 100)), of(1, null, leg(1, "P", 100))], null, "nor of a book that holds such a line"],
    [[{ ...of(1, 200, leg(1, "C", 100)), part: true }], null, "nor where an ended leg's close is not known"],
    [[of(1, 200)], null, "nor of a line whose every leg has ended"],
    [[], null, "nor of an empty book"],
  ];
  for (const [list, want, what] of fixed) { n++; hold(JSON.stringify(say(M.bookEnds(list))) === JSON.stringify(want), `${what}: ${JSON.stringify(M.bookEnds(list))}`); }
  return { bad, n: n + 1 };
}

const all = (M) => { const parts = [pricing(M), conventions(M), engine(M), pack(M), fair(M), books(M), exercise(M), clock(), ends(M)]; return { bad: parts.flatMap((p) => p.bad.slice(0, 5)), n: parts.reduce((s, p) => s + p.n, 0), worst: parts[0].worst }; };
const real = all(REAL);
assert.deepEqual(real.bad, [], "the book prices as the reference does");

const V = "flows-book-value.js", K = "flows-book-pack.js", R = "flows-book-risk.js", N = "flows-book-ends.js";
const PLANTS = [
  ["the smile moves with the price", V, [["read(model, leg.k, t, T));", "read(model, leg.k * Math.exp(0.01), t, T));"]]],
  ["the volatility of the own expiry kept on a later day", V, [["plainVariance(model, K, model.units(T) - model.units(t)) *", "plainVariance(model, K, model.units(T)) * (model.units(T) - model.units(t)) / model.units(T) *"]]],
  ["the difference of two slices on every day", V, [["plainVariance(model, K, model.units(T) - model.units(t)) *", "(plainVariance(model, K, model.units(T)) - plainVariance(model, K, model.units(t))) *"]]],
  ["the remaining tenor under option prices", V, [["Math.max(BOOK_VALUE.LEAST, varianceLeft(model, K, at, T) - varianceLeft(model, K, at, t))", "varianceLeft(model, K, t, T)"]]],
  ["variance on calendar days", V, [["v = clock.at(from + T * YEAR_MS);", "v = T * 365;"], ["V: clock.of(e), F, D, atm, kq", "V: T * 365, F, D, atm, kq"], ["return { e, T, V: clock.of(e), F, D, atm: iv", "return { e, T, V: T * 365, F, D, atm: iv"]]],
  ["a put worth less than exercising it", V, [["Math.max(exercisePays(leg, S), modelPrice(c, leg, S, v))", "modelPrice(c, leg, S, v)"]]],
  ["a floor without its delta", V, [["if (c.done || (paid && onFloor(c, leg, S)))", "if (c.done)"]]],
  ["one flat volatility past the fitted expiries", V, [["if (!n.sound && sound.length) n.like =", "if (false) n.like ="]]],
  ["the next curve's shape at its own strikes", V, [["sliceTotalVariance(n.like.slice, k * Math.sqrt(mid / w)) / mid", "sliceTotalVariance(n.like.slice, k) / mid"]]],
  ["the report counted at the close", V, [["T: (openUtcMs(rec.ev.r) - from) / YEAR_MS", "T: (closeUtcMs(rec.ev.r) - from) / YEAR_MS"]]],
  ["the report's variance never leaves", V, [["t >= ev.T - EPS || ev.T > T + EPS ? 0", "ev.T > T + EPS ? 0"]]],
  ["the report's variance in every expiry", V, [["|| ev.T > T + EPS ? 0", "? 0"]]],
  ["the report's variance left in the slices", V, [["w - Math.min(model.ev.J2, BOOK_VALUE.EVENT_SHARE * w) : w;", "w : w;"]]],
  ["theta that rolls down the term structure", V, [["plain = plainLeft(model, leg.k, t, now.T) * (units - model.units(to)) / (units - model.units(t))", "plain = plainLeft(model, leg.k, to, now.T)"]]],
  ["the report counted as time", V, [["return { time: held - from, report:", "return { time: priceAt(readLeg(model, leg, to, now.T, plain + after), leg, S) - from, report:"]]],
  ["today's move that never reaches the marks", V, [["(model.lift ? Math.exp(2 * model.lift * fadeOf(T - t)) : 1)", "1"]]],
  ["the forward stands still", V, [["G: Math.exp(model.carry(T) - model.carry(t))", "G: 1"]]],
  ["the carry of the whole life on every day", V, [["Math.exp(model.carry(T) - model.carry(t))", "Math.exp(model.carry(T))"]]],
  ["no discount", V, [["D: Math.exp(model.interest(t) - model.interest(T))", "D: 1"]]],
  ["a shock that never fades", V, [["Math.min(1, Math.sqrt(BOOK_VALUE.FADE_YEARS / Math.max(tau, EPS)))", "1"]]],
  ["a call priced as a put", V, [["c.tau, leg.y);", "c.tau, leg.y === \"C\" ? \"P\" : \"C\");"]]],
  ["shares lose their dividends", V, [["grow: model.paid(t)", "grow: 1"]]],
  ["shares worth more than their price today", V, [["(T > since ? Math.exp(extra(T) - extra(since)) : 1)", "Math.exp(extra(T))"]]],
  ["an expired leg keeps time value", V, [["return c.done ? exercisePays(leg, S)", "return c.done ? Math.max(0.5, exercisePays(leg, S))"]]],
  ["one contract is one share", V, [["RATE: 0.04,", "RATE: 0.04, ONE: 1,"], ["(leg.y === \"S\" ? 1 : BOOK_VALUE.LOT)", "1"], ["(pos.f === \"shares\" ? 1 : BOOK_VALUE.LOT)", "1"]]],
  ["a strike outside the quotes unmarked", V, [["if (k < node.kq[0] - 1e-3 || k > node.kq[1] + 1e-3) out.push(\"outside\");", ""]]],
  ["the clock runs through the weekend", V, [["  else day = sessionBefore(day);\n", ""]]],
  ["a call exercised on a closed day", V, [["let d = shiftDay(day, -1); while (!isSession(d)) d = shiftDay(d, -1); return d;", "return shiftDay(day, -1);"]]],
  ["an ex-date of today still to come", V, [["return dv.d > day && dv.d <= expiry ?", "return dv.d >= day && dv.d <= expiry ?"]]],
  ["an ex-date on the last day left out", V, [["return dv.d > day && dv.d <= expiry ?", "return dv.d > day && dv.d < expiry ?"]]],
  ["an expected window that has passed", V, [["return dv.to > day && dv.d <= expiry", "return dv.d <= expiry"]]],
  ["an expected window past the expiry", V, [["return dv.to > day && dv.d <= expiry", "return dv.to > day"]]],
  ["a curve of its own sent as a slice without its knots", K, [["b: s.base, k: s.knots, p }", "b: s.base, k: [], p }"]]],
  ["a curve of its own read as the slice under it", V, [["return curveSpline(own) ? own : curveBase(own)", "return curveBase(own)"]]],
  ["a curve that cannot be read priced on nothing", V, [["return curveSpline(own) ? own : curveBase(own) || curveOf(null, T, F, D, atm);", "return own;"]]],
  ["a withheld curve sent as a curve", K, [["const curve = gate.sound ? (", "const curve = true ? ("]]],
  ["closes from before a split", K, [["&& (cut === null || c[0] >= cut)", ""]]],
  ["a name not covered called one with no card", K, [["if (!card && !covered.has(t)) { absent.push([t, \"cover\"]); continue; }", ""]]],
  ["markup sent as a mark", K, [["/^image\\/(?:png|jpeg|webp|gif)$/", "/^image\\//"]]],
  ["the earlier session of an unknown report", K, [["r: hit ? hit.late : null", "r: hit ? hit.early : null"]]],
  ["vega ten times too large", R, [["vega: vega * 0.01", "vega: vega * 0.1"]]],
  ["gamma for ten percent", R, [["bend: gamma * S * S * 0.01,", "bend: gamma * S * S * 0.1,"]]],
  ["a delta of the whole contract count twice", R, [["return { dollars: delta * S,", "return { dollars: 2 * delta * S,"]]],
  ["theta to the same evening", R, [["const day = daysAhead(book.clock.day, 1)[0], ms = closeUtcMs(day);", "const day = daysAhead(book.clock.day, 1)[0], ms = book.clock.ms + 3600000;"]]],
  ["a shock of a fifth that fades in the grid", R, [["priceAt(shock === \"moves\" || k.fade === undefined ? k : { ...k, fade: 1 }, l,", "priceAt(k, l,"]]],
  ["a typical day by the mean square", R, [["return 1.4826 * mid(r.map((v) => Math.abs(v - m)));", "return Math.sqrt(r.reduce((q, v) => q + v * v, 0) / r.length);"]]],
  ["two nights' volatility the wrong way up", K, [["dp(uni[3][i] / uni[2][i], 4)", "dp(uni[2][i] / uni[3][i], 4)"]]],
  ["the volatility of another night's list", K, [["uni && uni[1] === shaped.rec.at ?", "uni ?"]]],
  ["a missing volatility read as one", K, [["uni[2][i] > 0 && uni[3][i] > 0 ? dp(uni[3][i] / uni[2][i], 4) : null", "true ? dp((uni[3][i] || 1) / (uni[2][i] || 1), 4) : null"]]],
  ["an uncovered call said to be limited", N, [["least: steep < -FLAT ? null : Math.min(...corners)", "least: Math.min(...corners)"]]],
  ["a gain without a limit said to have one", N, [["most: steep > FLAT ? null : Math.max(...corners)", "most: Math.max(...corners)"]]],
  ["a spread a strike too narrow", N, [["legs.filter((l) => l.y !== \"S\").map((l) => l.k)].map(pays)", "legs.filter((l) => l.y !== \"S\").map((l) => l.k).sort((a, b) => a - b).slice(0, -1)].map(pays)"]]],
  ["a spread's width counted for one share", N, [["w: p.n * l.q * multOf(l)", "w: p.n * l.q"]]],
  ["the shares forgotten under a sold call", N, [["(l.y === \"P\" ? 0 : l.w)", "(l.y === \"C\" ? l.w : 0)"]]],
  ["the shares forgotten altogether", N, [["p.legs.map((l) =>", "p.legs.filter((l) => l.y !== \"S\").map((l) =>"]]],
  ["a call not covered by the shares of another line", N, [["names.set(p.t, [...(names.get(p.t) || []), ...unitsOf(p)]);", "names.set(names.size, unitsOf(p));"]]],
  ["a price that never falls to nothing", N, [["const corners = [0, ...", "const corners = [..."]]],
  ["what was paid left out", N, [["settled += p.cash - p.cost;", "settled += p.cash;"]]],
  ["what an ended leg paid left out", N, [["settled += p.cash - p.cost;", "settled -= p.cost;"]]],
  ["two expiries read as one", N, [["each.some((legs) => daysOf(legs) > 1)", "false"]]],
  ["a line with no entry price counted as free", N, [["if (p.cost === null || p.part) return null;", "if (p.part) return null;"]]],
  ["an ended leg of unknown close counted as nothing", N, [["if (p.cost === null || p.part) return null;", "if (p.cost === null) return null;"]]],
  ["beta left as hundredths", K, [["[dp(rel[1][i] / 100, 2)", "[dp(rel[1][i], 2)"]]],
];
for (const [name, file, edits] of PLANTS) assert.ok(all(await loadBook(FILES, { [file]: edits })).bad.length > 0, `planted and not caught: ${name}`);
console.log(`flows-book-value: ok (${real.n} assertions, ${FX.legs.length + FX.fair.length} legs and ${FX.books.length} whole books against ${FX.provenance.digits} digits, worst gap ${real.worst.toExponential(1)} of the price of the stock, ${PLANTS.length} planted builds caught)`);
