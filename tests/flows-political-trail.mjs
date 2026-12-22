import assert from "node:assert/strict";
import * as TRAIL from "../shared/flows-political-trail.js";
import { mulberry32 } from "../shared/flows-stats.js";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const FROM = "2026-09-19", TO = "2026-12-18", DAY = 864e5;
const plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY);
const BANDS = [[1001, 15000], [15001, 50000], [50001, 100000], [100001, 250000], [500001, 1000000]];
const PEOPLE = [["Alma Quillfeather", "AQ", "house", "H"], ["Hon. Boris Tanglewood", "BT", "senate", "S"], ["Celia van Moorhen Jr.", "CM", "house", "H"], ["Dorian \u00c5strand", "DA", "executive", "X"], ["Edda", "E", null, null]];
const FUNDS = ["SPY", "GLD"];

function world(seed) {
  const rnd = mulberry32(seed), pick = (list) => list[Math.floor(rnd() * list.length)], int = (n) => Math.floor(rnd() * n);
  const names = Array.from({ length: 6 + int(60) }, (_, i) => "SYP" + String(101 + i)), panels = new Map(), recent = [], late = [], truth = new Map();
  const make = () => {
    const side = rnd() < 0.55 ? "buy" : rnd() < 0.95 ? "sell" : "exchange", [lo, hi] = rnd() < 0.08 ? [1000001, null] : pick(BANDS), p = pick(PEOPLE), filed = plus(FROM, int(97) - 3), txn = plus(filed, rnd() < 0.05 ? 2 : -int(60));
    return { side, lo, hi, txn, filed, p };
  };
  const assets = [], clusters = [];
  for (const t of names) {
    const all = Array.from({ length: int(9) + (rnd() < 0.1 ? 14 : 0) }, make), at = [[], [], []];
    if (all.length && rnd() < 0.3) all.push({ ...all[0] });
    all.forEach((x) => { const in0 = rnd() < 0.7; if (in0) at[0].push(x); if (rnd() < 0.5) at[1].push(x); if (rnd() < 0.3 || !in0) at[2].push(x); });
    truth.set(t, at);
    const card = rnd();
    if (card < 0.75) panels.set(t, { trades: at[0].map((x) => ({ side: x.side, amountLow: x.lo, amountHigh: x.hi, txnDate: x.txn, filedDate: x.filed, member: x.p[0], chamber: x.p[2] })) });
    else { if (card < 0.85) panels.set(t, {}); at[0] = []; }
    for (const x of at[1]) recent.push({ t, side: x.side, lo: x.lo, hi: x.hi, txnDate: x.txn, filedDate: x.filed, who: x.p[0], memberType: x.p[2] });
    for (const x of at[2]) late.push({ t, side: x.side, lo: x.lo, hi: x.hi, txn: x.txn, filed: x.filed, who: x.p[1], ch: x.p[3] });
    const buys = int(12), sells = int(9), row = { t, buys, sells, filers: 1 + int(9), medianLagDays: rnd() < 0.9 ? 5 + int(50) : null, openBands: int(2), bought: buys * 2e4, boughtLo: buys * 1e4, boughtHi: rnd() < 0.9 ? buys * 3e4 : null, sold: sells * 2e4 };
    (rnd() < 0.8 ? assets : clusters).push(row);
    if (rnd() < 0.2) clusters.push({ ...row, buys: buys + 5 });
  }
  for (const t of FUNDS) assets.splice(int(assets.length + 1), 0, { t, buys: 40, sells: 30, filers: 20, medianLagDays: 9, bought: 1, boughtLo: 1, boughtHi: 1, sold: 0 });
  for (let i = 0; i < 3 + int(5); i++) recent.splice(int(recent.length + 1), 0, { t: null, side: "buy", lo: 1, hi: 2, txnDate: FROM, filedDate: TO, who: PEOPLE[0][0], memberType: "house" });
  const payload = { sessionDate: TO, window: { from: FROM, to: TO }, filings: 1126, latestFiled: plus(TO, -1), assets: { status: "ok", seen: 340, rows: assets }, clusters: { rows: clusters }, recent: { rows: recent }, late: { rows: late } };
  return { payload, panels, truth, names };
}

const real = (x) => (x.side === "buy" || x.side === "sell") && gap(x.txn, x.filed) >= 0 && x.filed >= FROM && x.filed <= TO;
const CODE = { buy: 1, sell: -1 };
function expected(W, late) {
  const { payload, truth } = W, seen = new Set(), rows = [];
  for (const r of [...payload.assets.rows, ...payload.clusters.rows]) if (!seen.has(r.t)) { seen.add(r.t); rows.push(r); }
  const own = rows.filter((r) => !FUNDS.includes(r.t)).sort((a, b) => (b.buys + b.sells) - (a.buys + a.sells) || b.filers - a.filers || (a.t < b.t ? -1 : 1)).slice(0, 50);
  return {
    own, funds: FUNDS.length,
    trades: new Map(own.map((r) => {
      const most = new Map();
      for (const list of truth.get(r.t).slice(0, late ? 3 : 2)) {
        const n = new Map();
        for (const x of list.filter(real)) { const k = JSON.stringify([CODE[x.side], x.lo, x.hi, x.txn, x.filed, x.p[1]]); n.set(k, (n.get(k) || 0) + 1); }
        for (const [k, v] of n) most.set(k, Math.max(most.get(k) || 0, v));
      }
      return [r.t, [...most].flatMap(([k, n]) => Array.from({ length: n }, () => k)).sort((a, b) => { const [p, q] = [JSON.parse(a), JSON.parse(b)]; return q[4].localeCompare(p[4]) || q[3].localeCompare(p[3]); })];
    })),
    delay: (() => { const all = own.filter((r) => r.medianLagDays !== null).flatMap((r) => Array.from({ length: r.buys + r.sells }, () => r.medianLagDays)).sort((a, b) => a - b); return all.length ? all[Math.ceil(all.length / 2) - 1] : null; })(),
  };
}

function judge(M, W, late = true) {
  const bad = [], got = M.trailBody(W.payload, W.panels, { late }), want = expected(W, late), is = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${what}: ${JSON.stringify(a)} for ${JSON.stringify(b)}`.slice(0, 300)); };
  is([got.v, got.status, got.session, got.window, got.filings, got.latest, got.seen, got.funds], [1, "ok", TO, { from: FROM, to: TO }, 1126, plus(TO, -1), 340, want.funds], "the head states the window and what was counted");
  is(got.rows.map((r) => r.t), want.own.map((r) => r.t), "stocks by filings, then by filers, then by letter; funds left out; fifty at most");
  is(got.delay, want.delay, "the usual delay is the median over filings");
  got.rows.forEach((r, i) => {
    const q = want.own[i];
    if (!q || q.t !== r.t) return;
    const all = want.trades.get(r.t), keys = r.x.map((x) => JSON.stringify(x.slice(0, 6)));
    is([r.b, r.s, r.f, r.g], [q.buys, q.sells, q.filers, q.medianLagDays], r.t + " carries its counts");
    is(r.x.map((x) => [x[4], x[3]]), all.slice(0, 16).map((k) => { const x = JSON.parse(k); return [x[4], x[3]]; }), r.t + "'s trades stand newest filed first, sixteen at most");
    const left = new Map();
    for (const k of all) left.set(k, (left.get(k) || 0) + 1);
    for (const k of keys) { if (!(left.get(k) > 0)) bad.push(r.t + " shows a trade nobody filed, or one filing twice: " + k); left.set(k, (left.get(k) || 0) - 1); }
    is(r.cut, Math.max(0, q.buys + q.sells - r.x.length), r.t + " counts what it does not show");
    const card = W.panels.get(r.t);
    is(r.read, !!(card && card.trades), r.t + " says whether its own record was read");
    const net = q.boughtHi === null ? [null, null, null] : [q.boughtLo - 2 * q.sold, q.boughtHi - q.sold / 8, q.bought - q.sold];
    is([r.lo, r.hi, r.mid], net, r.t + "'s net is a range, from the ranges stated");
  });
  const named = W.payload.recent.rows.filter((q) => q.t);
  is(got.unlisted, W.payload.recent.rows.length - named.length, "filings that name no stock are counted");
  is(got.newest.map((q) => [q.t, q.side, q.lo, q.hi, q.txn, q.filed, q.lag, q.who, q.ch]), named.slice(0, 24).map((q) => { const p = PEOPLE.find((x) => x[0] === q.who); return [q.t, CODE[q.side] ?? null, q.lo, q.hi, q.txnDate, q.filedDate, gap(q.txnDate, q.filedDate), p[1], p[3]]; }), "the newest filings name a stock, a side, a range, both dates and initials");
  const text = JSON.stringify(got);
  for (const [full] of PEOPLE) if (full.length > 5 && text.includes(full.split(" ").filter((w) => !/^(Hon\.|Jr\.|van)$/.test(w)).pop())) bad.push("a full name is served: " + full);
  return bad;
}

const SEEDS = Array.from({ length: 160 }, (_, i) => 9100 + i);
const worlds = SEEDS.map(world);
for (const [i, W] of worlds.entries()) { eq(judge(TRAIL, W), [], "world " + SEEDS[i]); eq(judge(TRAIL, W, false), [], "world " + SEEDS[i] + " with the late filings held back"); }
ok(worlds.some((W) => W.names.length > 50) && worlds.some((W) => [...expected(W, true).trades.values()].some((l) => l.length > 16)), "the worlds reach the cap on stocks and the cap on trades");

const W0 = worlds[0];
for (const [payload, status] of [[null, "pending"], [{}, "pending"], [{ assets: { status: "unavailable" } }, "unavailable"], [{ assets: { status: "ok", rows: [] }, window: { from: "soon", to: TO } }, "unavailable"], [{ assets: { status: "quiet" }, window: { from: FROM, to: TO } }, "quiet"]]) {
  const got = TRAIL.trailBody(payload, new Map());
  eq([got.v, got.status, got.rows, got.newest, got.window, got.delay], [1, status, [], [], null, null], "a night that holds nothing says so: " + status);
}
eq(TRAIL.trailBody({ ...W0.payload, assets: { status: "ok", rows: [] }, clusters: null, recent: null, late: null }, new Map()).rows, [], "a window with no stock is an empty list, and no error");
const frozen = JSON.stringify(W0.payload);
TRAIL.trailBody(W0.payload, W0.panels);
eq(JSON.stringify(W0.payload), frozen, "the stored row is not written to");
eq([TRAIL.daysApart("2026-10-30", "2026-11-02"), TRAIL.daysApart("2026-03-01", "2026-02-27"), TRAIL.daysApart("2026-02-30", TO), TRAIL.daysApart(null, TO)], [3, -2, null, null], "days are counted by the calendar, across the change of clocks, and a date that is not one is no count");

const FILE = "shared/flows-political-trail.js";
const PLANTS = [
  ["one filing read twice shown twice", [["if (n <= (have.get(k) || 0)) continue;", "if (n < 0) continue;"]]],
  ["two filings of one size shown as one", [["if (n <= (have.get(k) || 0)) continue;", "if (n > 1 || have.has(k)) continue;"]]],
  ["a filing dated before its trade", [["|| filed < txn ", ""]]],
  ["a filing from before the window", [["|| filed < window.from ", ""]]],
  ["a filing from after the window", [["|| filed > window.to)", ")"]]],
  ["funds among the stocks", [["filter((r) => !isFund(r.t))", "filter(() => true)"]]],
  ["stocks by filers first", [["b.n - a.n || count(b.r.filers) - count(a.r.filers)", "count(b.r.filers) - count(a.r.filers) || b.n - a.n"]]],
  ["fifty-one stocks", [["namesMax: 50", "namesMax: 51"]]],
  ["the oldest trades kept", [["(a[4] < b[4] ? 1 : a[4] > b[4] ? -1", "(a[4] < b[4] ? -1 : a[4] > b[4] ? 1"]]],
  ["a delay that ignores how many filed", [["run += n; if (run * 2 >= all)", "run += all / at.length; if (run * 2 >= all)"]]],
  ["what is not shown left uncounted", [["cut: Math.max(0, n - x.length)", "cut: 0"]]],
  ["late filings served while they are held back", [["const { rows, funds } = trailNames(P), recent = (P.recent && P.recent.rows) || [], lateRows = late && P.late", "const { rows, funds } = trailNames(P), recent = (P.recent && P.recent.rows) || [], lateRows = P.late"]], false],
  ["a member's name served whole", [["lag: daysApart(q.txnDate, q.filedDate), who: initialsOf(q.who)", "lag: daysApart(q.txnDate, q.filedDate), who: q.who"]]],
  ["the newest cut before the unnamed are left out", [["const named = recent.filter((q) => q && typeof q.t === \"string\" && q.t);", "const named = recent.slice(0, 24).filter((q) => q && typeof q.t === \"string\" && q.t);"]]],
  ["a card with no record called read", [["read: trades !== null", "read: panel !== null"]]],
  ["a sale read as a purchase", [["side === \"sell\" ? -1", "side === \"sell\" ? 1"]]],
];
for (const [name, transforms, late] of PLANTS) {
  const M = await loadMutated(FILE, transforms);
  ok(worlds.slice(0, 80).some((W) => judge(M, W, late !== false).length > 0), "PLANTED WRONG BUILD caught: " + name);
}

console.log(`\u2713 flows-political-trail: ${checks} assertions: ${SEEDS.length} worlds of filings against an independent count, what a quiet or unpublished night answers, and ${PLANTS.length} planted wrong builds caught`);
