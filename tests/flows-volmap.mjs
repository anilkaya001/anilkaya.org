import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as LEAF from "../shared/flows-volmap.js";
import { sliceVolK, skewMetrics } from "../shared/flows-quant-smile.js";
import { sliceFromSummary } from "../shared/flows-quant-card.js";
import { smileGate } from "../shared/flows-gate.js";
import { readBands } from "../shared/flows-quant-bands.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { applyTransforms, loadMutated } from "./truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEAF_PATH = "shared/flows-volmap.js";
const PAGE_PATH = "assets/js/flows-ticker-volmap.js";
const READERS = Object.freeze({ sliceVolK, skewMetrics, sliceFromSummary, smileGate, readBands });
let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const same = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const near = (a, b, tol = 1e-12) => a !== null && b !== null && typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const freeze = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); for (const k of Object.keys(v)) freeze(v[k]); } return v; };
const clone = (v) => JSON.parse(JSON.stringify(v));
const sviVol = (p, k, T) => Math.sqrt((p.a + p.b * (p.rho * (k - p.m) + Math.sqrt((k - p.m) ** 2 + p.sigma ** 2))) / T);
const Z = Array.from({ length: 21 }, (_, j) => (j - 10) * 0.25);

const P1 = { a: 0.0006, b: 0.012, rho: -0.35, m: 0.01, sigma: 0.08 };
const P2 = { a: 0.002, b: 0.03, rho: -0.4, m: 0.02, sigma: 0.12 };
const P8 = { a: 0.004, b: 0.05, rho: -0.3, m: 0.0, sigma: 0.2 };
const fit = (method, params, over = {}) => ({ method, n: 24, fitInSpread: 0.8, rmseIvPts: 0.6, atmIv: 0.3, params, rr25: 0.031, bf25: 0.012, checks: { ok: true }, kq: [-0.2, 0.15], dk: 0.02, cal: null, ...over });
const expiry = (day, dte, T, F, smile) => ({ expiry: day, dte, sessions: dte, T, forward: { F, D: 0.999 }, smile });

function world() {
  return {
    card: {
      ticker: "SYX101",
      engine: {
        asOf: "2026-08-24", spot: 100,
        expiries: [
          expiry("2026-09-23", 30, 0.0815, 100.3, fit("svi", P2, { kq: [-0.05, 0.04], atmIv: 0.31, rr25: null, bf25: null })),
          expiry("2026-08-31", 7, 0.0185, 100.1, fit("svi", P1, { atmIv: 0.26 })),
          expiry("2026-10-23", 60, 0.163, 100.6, { method: "flat", n: 8, fitInSpread: null, rmseIvPts: null, atmIv: 0.3018, params: { sigma: 0.3018 }, rr25: 0, bf25: 0, checks: null, kq: null, dk: 0.03, cal: null }),
          expiry("2026-11-22", 90, 0.245, 100.9, fit("svi", P2, { n: 5, atmIv: 0.305 })),
          expiry("2026-12-22", 120, 0.327, 101.2, fit("svi", P2, { rmseIvPts: 4.2, atmIv: 0.299 })),
          expiry("2027-01-21", 150, 0.41, 101.5, fit("svi", { ...P2, sigma: 0.004 }, { atmIv: 0.297 })),
          expiry("2027-02-20", 180, 0.492, 101.8, null),
          expiry("2027-03-22", 210, 0.574, 102.1, fit("svi", P8, { kq: [-0.6, 0.5], atmIv: 0.33 })),
          expiry("2026-08-24", 0, 0.0001, 100, fit("svi", P1)),
          { expiry: "2026-09-04", dte: 11, T: 0.03, forward: null, smile: fit("svi", P1) },
          { expiry: "not a day", dte: 12, T: 0.03, forward: { F: 100 }, smile: fit("svi", P1) },
        ],
        levels: { callWall: 112, putWall: 90, magnet: 105, flip: 101, maxPain: 0, atr: 2 },
        event: { date: "2026-10-01", confirmed: true },
        liquidity: { tier: "B", medianRelSpread: 0.041 },
        surface: { ok: true, checked: 28, worstGap: 0, minG: 0.1, repaired: ["2026-09-23"], violations: [], flat: ["2026-10-23"] },
      },
      panels: {
        surface: {
          status: "ok", expiries: ["2026-08-31", "2026-09-23", "2027-06-18"], strikes: [90, 95, 99, 100, 101, 105, 110],
          grid: [[-50, 800, 1], [400, null, 2], [-300, 0, 3], [900, -120, 4], [-900, 60, 5], [250, -700, 6], [10, 2000, 7]],
        },
      },
    },
    cardX: {
      sessionDate: "2026-08-24",
      term: { status: "ok", eventExpiry: null, expiries: [
        { expiry: "2026-08-31", iv: 0.26, min: 0.18, q1: 0.22, median: 0.25, q3: 0.29, max: 0.41, pct: 0.62, samples: 251 },
        { expiry: "2026-09-23", iv: 0.31, min: 0.2, q1: 0.24, median: 0.27, q3: 0.3, max: 0.39, pct: 0.9, samples: 19 },
        { expiry: "2026-10-23", iv: 0.3, min: 0.21, q1: 0.25, median: 0.28, q3: 0.31, max: 0.4, pct: 0.7, samples: 20 },
        { expiry: "2026-11-22", iv: 0.3, min: 0.21, q1: null, median: 0.28, q3: 0.31, max: 0.4, pct: 0.7, samples: 200 },
      ] },
      cone: { status: "ok", iv30: 0.305, pct30: 0.71 },
      rv: { status: "ok", cc21: 0.24, pk21: 0.19 },
      vrp: { status: "ok", hitRate: 0.58, latest: { rp: 0.011 }, exAnte: { vrp: 0.065, xPct: 0.83 } },
      ivDyn: { status: "ok", volOfVolRel: 0.92, halfLife: 14.5, longRun: 0.27, spotVolCorr: -0.61 },
    },
  };
}

const QUOTED = [[80, 3300, 60], [93, 3010, 90], [95, 2900, 70], [98, 2700, 4], [100, 2590, 40], [102.5, 2500, 60], [106, 2400, 300], [112, 2100, 500]];
const bandsOf = (rows) => ({ k: rows.map((r, i) => (i ? r[0] - rows[i - 1][0] : r[0])), b: rows.map((r) => r[1]), w: rows.map((r) => r[2]) });
function quoted() {
  const W = world(), at = (day) => W.card.engine.expiries.find((e) => e.expiry === day);
  Object.assign(at("2026-08-31"), { bands: bandsOf(QUOTED) });
  Object.assign(at("2026-08-31").smile, { fitInTwoSided: 0.9412, twoSided: 17, kq: [-0.05, 0.06] });
  Object.assign(at("2026-10-23"), { bands: bandsOf(QUOTED.slice(2, 5)) });
  Object.assign(at("2026-10-23").smile, { fitInTwoSided: 1, twoSided: 3 });
  at("2027-02-20").bands = bandsOf(QUOTED);
  at("2027-03-22").bands = { k: [90], b: [3000], w: [10, 20] };
  return W;
}

const BY = (m) => Object.fromEntries(m.rows.map((r) => [r.expiry, r]));

function battery(M) {
  const bad = [];
  const rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const W = world();
  const before = JSON.stringify(W);
  const build = (card, cardX) => M.buildVolMap(card, cardX, READERS);
  let m = null;
  try { m = build(W.card, W.cardX); } catch { m = null; }
  if (!m || !Array.isArray(m.rows)) return ["the model could not be built on the worked card"];
  const by = BY(m);
  const E = Object.fromEntries(W.card.engine.expiries.filter((e) => e.forward && /^\d{4}-/.test(e.expiry)).map((e) => [e.expiry, e]));
  const r7 = by["2026-08-31"], r30 = by["2026-09-23"], r60 = by["2026-10-23"], r90 = by["2026-11-22"], r120 = by["2026-12-22"], r150 = by["2027-01-21"], r180 = by["2027-02-20"], r210 = by["2027-03-22"];

  rule("the strike grid is 21 columns from -2.5 to 2.5 standard deviations, a quarter apart", () => JSON.stringify(m.z) === JSON.stringify(Z) && JSON.stringify(M.zGrid()) === JSON.stringify(Z));
  rule("rows are the expiries with a day, days ahead, time and forward, nearest first", () => m.rows.map((r) => r.expiry).join() === "2026-08-31,2026-09-23,2026-10-23,2026-11-22,2026-12-22,2027-01-21,2027-02-20,2027-03-22" && m.more === 0);
  rule("each row carries the gate's own verdict", () => m.rows.every((r) => r.state === smileGate(E[r.expiry].smile).state && r.why === smileGate(E[r.expiry].smile).why)
    && [r7, r30, r60, r90, r120, r150, r180, r210].map((r) => r.state).join() === "sound,sound,flat,thin,loose,bound,none,sound" && m.sound === 3);
  rule("a fitted row's at-the-money volatility is the fit's own at the forward", () => near(r7.atm, sviVol(P1, 0, 0.0185)) && near(r30.atm, sviVol(P2, 0, 0.0815)) && near(r210.atm, sviVol(P8, 0, 0.574)));
  rule("a row with no curve keeps the one volatility the card stored", () => r60.atm === 0.3018 && r90.atm === 0.305 && r120.atm === 0.299 && r150.atm === 0.297);
  rule("a row with no smile has no level, no scale and no cell", () => r180.atm === null && r180.sd === null && r180.lo === null && r180.strike.every((v) => v === null) && r180.iv.every((v) => v === null));
  rule("one standard deviation is the at-the-money volatility times the root of the row's own time", () => near(r7.sd, r7.atm * Math.sqrt(0.0185)) && near(r90.sd, 0.305 * Math.sqrt(0.245)));
  rule("a column's strike is the forward moved by that many standard deviations in log price", () => m.rows.filter((r) => r.sd !== null).every((r) => r.strike.every((K, j) => near(K, E[r.expiry].forward.F * Math.exp(Z[j] * r.sd))))
    && near(r7.lo, 100.1 * Math.exp(-r7.sd)) && near(r7.hi, 100.1 * Math.exp(r7.sd)));
  rule("a fitted row's cells are the fit's volatility at each column", () => r7.iv.every((v, j) => { const k = Z[j] * r7.sd; return k < -0.2 || k > 0.15 ? v === null : near(v, sviVol(P1, k, 0.0185)); }) && r7.iv.filter((v) => v !== null).length === 21);
  rule("a cell beyond the quoted strikes is empty, never extrapolated", () => {
    let inside = 0, outside = 0;
    for (let j = 0; j < 21; j++) { const k = Z[j] * r30.sd, want = k >= -0.05 && k <= 0.04; if (want) inside++; else outside++; if (r30.inside[j] !== want || (want ? !near(r30.iv[j], sviVol(P2, k, 0.0815)) : r30.iv[j] !== null)) return false; }
    return inside > 3 && outside > 6;
  });
  rule("the quoted range is carried in standard deviations", () => near(r30.zq[0], -0.05 / r30.sd) && near(r30.zq[1], 0.04 / r30.sd) && r60.zq === null);
  rule("one published volatility colours the at-the-money cell alone", () => r60.iv.every((v, j) => (j === 10 ? v === 0.3018 : v === null)) && r60.inside.filter(Boolean).length === 1);
  rule("a fit that failed its checks draws no cell and no 25 delta figure", () => [r90, r120, r150].every((r) => r.iv.every((v) => v === null) && r.put25 === null && r.call25 === null && r.rr25 === null && r.bf25 === null && r.sd !== null));
  rule("the risk reversal and butterfly are the card's stored figures", () => r7.rr25 === 0.031 && r7.bf25 === 0.012);
  rule("with none stored, the risk reversal is the put's volatility less the call's", () => { const s = skewMetrics(sliceFromSummary(E["2026-09-23"])); return near(r30.rr25, s.vols.put25 - s.vols.call25) && r30.rr25 > 0 && near(r30.bf25, (s.vols.put25 + s.vols.call25) / 2 - s.vols.atm); });
  rule("the 25 delta strikes stand at their own standard deviations", () => { const s = skewMetrics(sliceFromSummary(E["2026-08-31"])); return near(r7.put25.strike, s.strikes.put25) && near(r7.put25.z, Math.log(s.strikes.put25 / 100.1) / r7.sd) && near(r7.call25.iv, s.vols.call25) && r7.put25.z < 0 && r7.call25.z > 0; });
  rule("the event expiry is the first expiry on or after the report", () => m.event.expiry === "2026-10-23" && m.event.date === "2026-10-01" && m.event.shown === true && m.rows.filter((r) => r.event).map((r) => r.expiry).join() === "2026-10-23");
  rule("the companion's own event expiry wins", () => { const x = clone(W.cardX); x.term.eventExpiry = "2026-11-22"; const v = build(W.card, x); return v.event.expiry === "2026-11-22" && v.rows.filter((r) => r.event).map((r) => r.expiry).join() === "2026-11-22"; });
  rule("a report dated on an expiry marks that expiry", () => { const c = clone(W.card); c.engine.event.date = "2026-09-23"; return build(c, W.cardX).event.expiry === "2026-09-23"; });
  rule("a report already behind the card marks nothing", () => { const c = clone(W.card); c.engine.event.date = "2026-08-20"; const v = build(c, W.cardX); return v.event.expiry === null && v.rows.every((r) => !r.event) && v.event.shown === false; });
  rule("a report past the last expiry is named and marks no row", () => { const c = clone(W.card); c.engine.event.date = "2027-06-01"; const v = build(c, W.cardX); return v.event.expiry === null && v.event.date === "2027-06-01" && v.event.shown === false; });
  rule("an event expiry outside the map is carried and not shown", () => { const x = clone(W.cardX); x.term.eventExpiry = "2027-09-17"; const v = build(W.card, x); return v.event.expiry === "2027-09-17" && v.event.shown === false; });
  rule("a row's history is its own expiry's band from the companion", () => r7.history && r7.history.min === 0.18 && r7.history.q1 === 0.22 && r7.history.median === 0.25 && r7.history.q3 === 0.29 && r7.history.max === 0.41 && r7.history.pct === 0.62 && r7.history.why === null);
  rule("a percentile needs twenty days of history", () => r30.history && r30.history.pct === null && r30.history.why === M.VOLMAP_WHY.history && r60.history.pct === 0.7 && r60.history.why === null);
  rule("a band with a missing quartile is no band, and an expiry the companion lacks has none", () => r90.history === null && r120.history === null);
  rule("a level stands at its strike's standard deviations from each row's forward", () => {
    const call = m.levels.find((l) => l.id === "callWall"), put = m.levels.find((l) => l.id === "putWall"), flip = m.levels.find((l) => l.id === "flip");
    return call && put && flip && m.rows.every((r, i) => (r.sd === null ? call.z[i] === null && call.shown[i] === false : near(call.z[i], Math.log(112 / E[r.expiry].forward.F) / r.sd) && near(put.z[i], Math.log(90 / E[r.expiry].forward.F) / r.sd) && call.shown[i] === (Math.abs(call.z[i]) <= 2.5)))
      && call.shown[0] === false && call.shown[7] === true && flip.shown[0] === true;
  });
  rule("the levels are the walls, the flip and max pain, and one with no strike is left out", () => m.levels.map((l) => l.id).join() === "callWall,putWall,flip" && m.levels.map((l) => l.label).join() === "Call wall,Put wall,Gamma flip");
  rule("dealer gamma is summed into the cell its strike falls in", () => {
    const want = new Map();
    const grid = W.card.panels.surface.grid, strikes = W.card.panels.surface.strikes;
    [[r7, 0, 0], [r30, 1, 1]].forEach(([r, col, row]) => strikes.forEach((K, s) => {
      const v = grid[s][col], z = Math.log(K / E[r.expiry].forward.F) / r.sd;
      if (v === null || v === 0 || Math.abs(z) >= 2.625) return;
      const j = Math.round((z + 2.5) / 0.25), key = row + ":" + j;
      want.set(key, (want.get(key) || 0) + v);
    }));
    const kept = [...want].filter(([, v]) => v !== 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const got = m.gamma.dots.map((d) => [d.row + ":" + d.col, d.v]);
    return m.gamma.status === "ok" && got.length === kept.length && m.gamma.total === kept.length && kept.every(([k, v], i) => got[i][0] === k && near(got[i][1], v)) && m.gamma.peak === Math.abs(kept[0][1])
      && m.gamma.dots.every((d) => near(d.z, Z[d.col]) && d.n >= 1) && kept.length >= 6;
  });
  rule("an expiry the grid holds and the map does not adds no dot, and a row with no scale takes none", () => m.gamma.dots.every((d) => d.row === 0 || d.row === 1));
  rule("the dots are the largest cells, at most 36", () => {
    const c = clone(W.card);
    c.panels.surface.strikes = Array.from({ length: 181 }, (_, i) => 80 + i * 0.25);
    c.panels.surface.grid = c.panels.surface.strikes.map((_, i) => [i + 1, -(i + 1) / 2, 0]);
    const v = build(c, W.cardX);
    return v.gamma.total === 42 && v.gamma.dots.length === 36 && v.gamma.dots.every((d, i) => i === 0 || Math.abs(v.gamma.dots[i - 1].v) >= Math.abs(d.v)) && v.gamma.peak === Math.abs(v.gamma.dots[0].v);
  });
  rule("a card with no gamma grid says so and draws none", () => { const c = clone(W.card); c.panels.surface = { status: "unavailable" }; const v = build(c, W.cardX); return v.gamma.status === "unavailable" && v.gamma.why === M.VOLMAP_WHY.gamma && v.gamma.dots.length === 0 && v.gamma.peak === null; });
  rule("the colour scale runs from the lowest to the highest drawn cell, and the skew scale to the widest gap", () => {
    const drawn = m.rows.flatMap((r) => r.iv.filter((v) => v !== null)), gaps = m.rows.flatMap((r) => r.iv.filter((v) => v !== null).map((v) => Math.abs(v - r.atm)));
    return drawn.length > 40 && m.scale.lo === Math.min(...drawn) && m.scale.hi === Math.max(...drawn) && m.scale.gap === Math.max(...gaps) && m.scale.gap > 0 && m.scale.hi > m.scale.lo;
  });
  rule("the skew scale is the widest gap on either side of at the money", () => {
    const c = clone(W.card);
    c.engine.expiries = [expiry("2026-11-22", 90, 0.25, 100, fit("svi", { a: 0.01, b: 0.02, rho: -0.9, m: 0, sigma: 0.05 }, { kq: [0, 0.3] }))];
    const v = build(c, W.cardX), r = v.rows[0], gaps = r.iv.filter((x) => x !== null).map((x) => x - r.atm);
    return r.state === "sound" && gaps.length > 5 && gaps.every((g) => g <= 0) && Math.min(...gaps) < -0.003 && near(v.scale.gap, -Math.min(...gaps));
  });
  rule("the tiles read the fields they name", () => {
    const t = Object.fromEntries(m.tiles.map((x) => [x.id, x]));
    return m.tiles.map((x) => x.id).join() === "iv30,rv21,premium,volOfVol,halfLife,spotVol,spread" && t.iv30.value === 0.305 && t.iv30.extra === 0.71 && t.rv21.value === 0.24 && t.premium.value === 0.065 && t.premium.extra === 0.83
      && t.volOfVol.value === 0.92 && t.halfLife.value === 14.5 && t.halfLife.extra === 0.27 && t.spotVol.value === -0.61 && t.spread.value === 0.041 && t.spread.tier === "B" && m.tiles.every((x) => x.why === null) && m.companion === true;
  });
  rule("with no companion the tiles are empty with the reason, and the spread still reads the card", () => {
    const v = build(W.card, null), t = Object.fromEntries(v.tiles.map((x) => [x.id, x]));
    return v.companion === false && ["iv30", "rv21", "premium", "volOfVol", "halfLife", "spotVol"].every((id) => t[id].value === null && t[id].extra === null && t[id].why === M.VOLMAP_WHY.companion) && t.spread.value === 0.041 && v.rows.every((r) => r.history === null) && v.status === "ok";
  });
  rule("a companion block that is not ok gives no figure", () => { const x = clone(W.cardX); x.cone.status = "unavailable"; x.vrp.status = "quiet"; const t = Object.fromEntries(build(W.card, x).tiles.map((k) => [k.id, k])); return t.iv30.value === null && t.premium.value === null && t.rv21.value === 0.24; });
  rule("the arbitrage checks are counted as the engine left them", () => JSON.stringify(m.checks) === JSON.stringify({ ok: true, checked: 28, repaired: 1, violations: 0, flat: 1 }));
  rule("the head carries the ticker, the day and the spot", () => m.v === 1 && m.ticker === "SYX101" && m.asOf === "2026-08-24" && m.spot === 100 && m.status === "ok" && m.why === null);
  rule("a card with no engine or no expiries has no map and says why", () => {
    const a = build({ ticker: "SYX101" }, W.cardX), c = clone(W.card); c.engine.expiries = [];
    const b = build(c, W.cardX);
    return a.status === "unavailable" && a.why === M.VOLMAP_WHY.engine && a.rows.length === 0 && b.status === "unavailable" && b.why === M.VOLMAP_WHY.engine;
  });
  rule("a card whose expiries carry no volatility has no map and says why", () => { const c = clone(W.card); c.engine.expiries = c.engine.expiries.map((e) => ({ ...e, smile: null })); const v = build(c, W.cardX); return v.status === "unavailable" && v.why === M.VOLMAP_WHY.rows; });
  rule("at most twelve expiries are mapped and the rest are counted", () => {
    const c = clone(W.card);
    c.engine.expiries = Array.from({ length: 15 }, (_, i) => expiry("2026-09-" + String(i + 1).padStart(2, "0"), 8 + i, 0.02 + i * 0.003, 100 + i * 0.01, fit("svi", P1)));
    const v = build(c, W.cardX);
    return v.rows.length === 12 && v.more === 3 && v.rows[0].dte === 8 && v.rows[11].dte === 19;
  });
  rule("a cell is said with its strike, its volatility and its gap to at the money", () => {
    const a = M.cellSaid(r7, 14, m.z), b = M.cellSaid(r30, 0, m.z), c = M.cellSaid(r90, 10, m.z), d = M.cellSaid(r180, 10, m.z);
    return a.expiry === "2026-08-31" && a.dte === 7 && a.z === 1 && near(a.strike, r7.strike[14]) && near(a.iv, r7.iv[14]) && near(a.over, r7.iv[14] - r7.atm) && a.why === null
      && b.iv === null && b.over === null && b.why === M.VOLMAP_WHY.quoted && c.iv === null && c.why === r90.why && d === null;
  });
  {
    const Q = quoted(), v = build(Q.card, Q.cardX), rows = BY(v), a = rows["2026-08-31"], flat = rows["2026-10-23"], kept = QUOTED.filter(([K]) => Math.abs(Math.log(K / 100.1) / a.sd) <= 2.625);
    rule("each stored quote stands at its strike's standard deviations, with the volatility of its bid and of its ask", () => kept.length >= 5 && kept.length < QUOTED.length && a.smile.quotes.length === kept.length
      && kept.every(([K, b, w], i) => { const q = a.smile.quotes[i]; return q.strike === K && near(q.z, Math.log(K / 100.1) / a.sd) && near(q.lo, b / 1e4) && near(q.hi, (b + w) / 1e4); }));
    rule("the curve through them is the fit's own, from the lowest quoted strike to the highest and never past the map", () => {
      const from = -0.05 / a.sd, to = 0.06 / a.sd, c = a.smile.curve;
      return from > -2 && to < 2 && c.length === 61 && near(c[0][0], from) && near(c[60][0], to) && c.every(([z, iv], i) => near(z, from + (to - from) * i / 60) && near(iv, sviVol(P1, z * a.sd, 0.0185)));
    });
    rule("the share inside and the count are the card's, of the quotes with a bid and an ask", () => a.smile.share === 0.9412 && a.smile.two === 17 && a.smile.kept === QUOTED.length);
    rule("an expiry with no curve keeps its quotes, and says no share", () => flat.state === "flat" && flat.smile.quotes.length === 3 && flat.smile.curve.length === 0 && flat.smile.share === null && flat.smile.two === 3);
    rule("the picture's scale holds every quote's middle and the whole curve, over four points at least", () => {
      const seen = a.smile.quotes.map((q) => (q.lo + q.hi) / 2).concat(a.smile.curve.map((p) => p[1])), lo = Math.min(...seen), hi = Math.max(...seen), pad = Math.max(0.08 * (hi - lo), (0.04 - hi + lo) / 2);
      return near(a.smile.lo, lo - pad) && near(a.smile.hi, hi + pad) && flat.smile.hi - flat.smile.lo >= 0.04 - 1e-12;
    });
    rule("no scale, no quotes, a code that cannot be read or a reader that cannot read it is no picture", () => rows["2027-02-20"].smile === null && rows["2027-03-22"].smile === null && rows["2026-09-23"].smile === null && m.rows.every((r) => r.smile === null)
      && M.buildVolMap(Q.card, Q.cardX, { sliceVolK, skewMetrics, sliceFromSummary, smileGate }).rows.every((r) => r.smile === null));
    rule("a curve quoted past the map is drawn to the map's edge", () => { const c = quoted(), e = c.card.engine.expiries.find((x) => x.expiry === "2026-08-31"); e.smile.kq = [-0.2, 0.15]; const w = BY(build(c.card, c.cardX))["2026-08-31"].smile.curve; return near(w[0][0], -2.625) && near(w[60][0], 2.625); });
    rule("and the rest of the map is what it is without them", () => { const c = quoted(); for (const e of c.card.engine.expiries) delete e.bands; const w = build(c.card, c.cardX); return JSON.stringify(v.rows.map((r) => ({ ...r, smile: null }))) === JSON.stringify(w.rows) && JSON.stringify(v.scale) === JSON.stringify(w.scale) && w.rows.every((r) => r.smile === null); });
  }
  rule("the inputs are left as they were", () => JSON.stringify(W) === before && before === JSON.stringify(world()) && (build(freeze(world()).card, freeze(world()).cardX), true));
  return bad;
}

same(battery(LEAF), [], "THE MODEL: every rule holds on the worked card");

const EMIT = nightlyEmit();
const cards = readdirSync(EMIT).filter((f) => /^-card-[A-Z][A-Z0-9.]*\.json$/.test(f)).map((f) => f.slice(6, -5));
const read = (f) => JSON.parse(readFileSync(path.join(EMIT, f), "utf8"));
const WORLDS = [];
for (const t of cards) {
  const card = read(`-card-${t}.json`);
  if (!card.engine || !Array.isArray(card.engine.expiries) || !card.engine.expiries.length) continue;
  let cardX = null;
  try { cardX = read(`-card-x-${t}.json`); } catch { cardX = null; }
  WORLDS.push({ t, card, cardX });
}
ok(WORLDS.length >= 60, `THE DRY RUN carries a map for at least sixty names (${WORLDS.length})`);

{
  let rows = 0, cells = 0, sound = 0, flat = 0, withheld = 0, dots = 0, levels = 0, marks = 0, stored = 0, history = 0;
  const methods = new Set();
  for (const { t, card, cardX } of WORLDS) {
    const m = LEAF.buildVolMap(card, cardX, READERS);
    assert.equal(m.status, "ok", t + " maps");
    const E = Object.fromEntries(card.engine.expiries.map((e) => [e.expiry, e]));
    let last = -1;
    for (const r of m.rows) {
      rows++;
      const e = E[r.expiry], gate = smileGate(e.smile);
      assert.ok(r.dte > last || r.dte === last, t + " rows ascend");
      last = r.dte;
      assert.equal(r.state, gate.state, t + " " + r.expiry + " state");
      if (e.smile) methods.add(e.smile.method);
      if (gate.sound) {
        sound++;
        const slice = sliceFromSummary(e);
        assert.ok(near(r.atm, sliceVolK(slice, 0)), t + " " + r.expiry + " at the money");
        r.iv.forEach((v, j) => {
          const k = m.z[j] * r.sd, inside = Array.isArray(e.smile.kq) && k >= e.smile.kq[0] - 1e-12 && k <= e.smile.kq[1] + 1e-12;
          assert.equal(r.inside[j], inside, t + " " + r.expiry + " inside " + j);
          if (inside) { cells++; assert.ok(v > 0 && near(v, sliceVolK(slice, k)), t + " " + r.expiry + " cell " + j); } else assert.equal(v, null, t + " " + r.expiry + " no cell beyond the quotes " + j);
        });
        if (r.put25 && r.call25) { marks++; assert.ok(r.put25.z < r.call25.z, t + " " + r.expiry + " the put stands left of the call"); }
        if (typeof e.smile.rr25 === "number") { stored++; assert.equal(r.rr25, e.smile.rr25, t + " " + r.expiry + " stored risk reversal"); if (r.put25 && r.call25) assert.ok(Math.abs(r.put25.iv - r.call25.iv - e.smile.rr25) < 6e-4, t + " " + r.expiry + " the 25 delta marks agree with the stored risk reversal"); }
      } else if (gate.state === "flat") { flat++; assert.equal(r.iv.filter((v) => v !== null).length, 1, t + " " + r.expiry + " one cell"); } else { withheld++; assert.ok(r.iv.every((v) => v === null), t + " " + r.expiry + " no cell"); }
      if (r.history) history++;
    }
    assert.equal(m.sound, m.rows.filter((r) => r.state === "sound").length, t + " sound count");
    dots += m.gamma.dots.length;
    levels += m.levels.length;
    assert.ok(m.gamma.dots.length <= 36 && m.gamma.dots.every((d) => m.rows[d.row] && m.rows[d.row].sd !== null && d.col >= 0 && d.col <= 20 && d.v !== 0), t + " dots");
    assert.ok(JSON.stringify(m).length < 40000, t + " the model stays small");
  }
  checks += rows + cells;
  ok(rows > 300 && sound > 250 && cells > 4000 && dots > 100 && levels > 150 && marks > 250 && stored > 250 && history > 100, `THE DRY RUN'S CARDS: ${rows} rows (${sound} fitted, ${flat} one level, ${withheld} withheld), ${cells} cells each equal to the reader's volatility, ${dots} gamma dots, ${levels} levels, ${history} history bands`);
  ok(methods.has("essvi") && methods.has("svi"), "across the methods the engine stores, eSSVI slices and own SVI fits among them: " + [...methods].sort().join(", "));
}

function pageHook(transforms = []) {
  const source = applyTransforms(readFileSync(path.join(ROOT, PAGE_PATH), "utf8"), transforms, PAGE_PATH);
  const ctx = vm.createContext({});
  vm.runInContext(source, ctx, { filename: PAGE_PATH });
  if (!ctx.__VolMapTest) throw new Error("the page file bound no test hook where there is no document");
  return ctx.__VolMapTest;
}
const PAGE = pageHook();

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shaken(seed) {
  const r = rng(seed), W = world(), pickOf = (list) => list[Math.floor(r() * list.length)];
  for (const e of W.card.engine.expiries) {
    if (r() < 0.15) e.smile = null;
    if (r() < 0.6) { let K = 60 + r() * 20; e.bands = bandsOf(Array.from({ length: 1 + Math.floor(r() * 12) }, () => [Math.round((K += 0.5 + r() * 8) * 2) / 2, Math.floor(1500 + r() * 3000), Math.floor(r() * 400)])); }
    if (e.smile && r() < 0.5) Object.assign(e.smile, { fitInTwoSided: r() < 0.2 ? null : r(), twoSided: Math.floor(r() * 40) });
    if (e.smile && r() < 0.5) Object.assign(e.smile, { n: Math.floor(3 + r() * 40), rmseIvPts: r() * 4, kq: r() < 0.2 ? null : [-0.02 - r() * 0.5, 0.02 + r() * 0.5], atmIv: 0.15 + r() * 0.4, rr25: r() < 0.3 ? null : r() * 0.1 - 0.02 });
    if (r() < 0.1) e.dte = Math.floor(r() * 200);
    if (r() < 0.1 && e.forward) e.forward.F = 60 + r() * 80;
  }
  W.card.engine.levels = { callWall: 80 + r() * 60, putWall: r() < 0.2 ? null : 60 + r() * 50, flip: 90 + r() * 20, maxPain: r() < 0.5 ? 0 : 95 + r() * 10 };
  W.card.engine.event.date = pickOf(["2026-08-01", "2026-09-10", "2026-10-23", "2027-05-01", "bad"]);
  W.card.panels.surface.grid = W.card.panels.surface.grid.map((row) => row.map(() => (r() < 0.2 ? null : r() < 0.1 ? 0 : (r() - 0.5) * 4000)));
  if (r() < 0.2) W.cardX = null;
  else { if (r() < 0.3) W.cardX.term.eventExpiry = pickOf(["2026-08-31", "2026-11-22", "2028-01-21"]); if (r() < 0.2) W.cardX.cone.status = "quiet"; if (r() < 0.2) delete W.cardX.vrp.exAnte; }
  return W;
}

function pageBattery(T) {
  const bad = [];
  const rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  rule("the page's own copy of the model is the leaf's, on every card of the dry run", () => WORLDS.every(({ card, cardX }) => JSON.stringify(T.model(card, cardX, READERS)) === JSON.stringify(LEAF.buildVolMap(card, cardX, READERS))));
  rule("and on four hundred shaken worlds", () => { for (let i = 1; i <= 400; i++) { const W = shaken(i); if (JSON.stringify(T.model(W.card, W.cardX, READERS)) !== JSON.stringify(LEAF.buildVolMap(W.card, W.cardX, READERS))) return false; } return true; });
  rule("the page's constants and reasons are the leaf's", () => JSON.stringify(T.VOLMAP) === JSON.stringify(LEAF.VOLMAP) && JSON.stringify(T.VOLMAP_WHY) === JSON.stringify(LEAF.VOLMAP_WHY) && JSON.stringify(T.zGrid()) === JSON.stringify(LEAF.zGrid()));
  const W = world(), m = LEAF.buildVolMap(W.card, W.cardX, READERS), G = T.GEO;
  const wide = T.layout(m, { width: 1200, view: "grid" }), cone = T.layout(m, { width: 1200, view: "cone" }), mid = T.layout(m, { width: 700, view: "cone" }), phone = T.layout(m, { width: 358, view: "grid" });
  const usable = m.rows.map((r, i) => [r, i]).filter(([r]) => r.sd !== null);
  rule("in standard deviations every row is the same 21 equal cells across the plot", () => {
    const w = (wide.x1 - wide.x0) / 21;
    return usable.every(([, i]) => wide.rows[i].cells.length === 21 && wide.rows[i].cells.every(([a, b], j) => near(a, wide.x0 + j * w, 1e-9) && near(b, wide.x0 + (j + 1) * w, 1e-9)) && near(wide.rows[i].atm, wide.x0 + 10.5 * w, 1e-9)
      && near(wide.rows[i].sigma[0], wide.x0 + 6.5 * w, 1e-9) && near(wide.rows[i].sigma[1], wide.x0 + 14.5 * w, 1e-9));
  });
  rule("on the price axis a cell stands at its own log price, so a row is as wide as its own standard deviation", () => {
    const lo = Math.min(...usable.map(([r]) => Math.log(r.F) - 2.625 * r.sd)), hi = Math.max(...usable.map(([r]) => Math.log(r.F) + 2.625 * r.sd));
    const x = (L) => cone.x0 + ((L - lo) / (hi - lo)) * (cone.x1 - cone.x0);
    return cone.view === "cone" && near(cone.domain[0], lo) && near(cone.domain[1], hi) && usable.every(([r, i]) => cone.rows[i].cells.every(([a, b], j) => near(a, x(Math.log(r.F) + (Z[j] - 0.125) * r.sd), 1e-9) && near(b, x(Math.log(r.F) + (Z[j] + 0.125) * r.sd), 1e-9))
      && near(cone.rows[i].atm, x(Math.log(r.F)), 1e-9) && cone.rows[i].x0 >= cone.x0 - 1e-9 && cone.rows[i].x1 <= cone.x1 + 1e-9)
      && cone.rows[0].x1 - cone.rows[0].x0 < cone.rows[7].x1 - cone.rows[7].x0 && near((cone.rows[0].x1 - cone.rows[0].x0) / (cone.rows[1].x1 - cone.rows[1].x0), m.rows[0].sd / m.rows[1].sd, 1e-9) && near(cone.spot, x(Math.log(100)), 1e-9);
  });
  rule("rows are stacked at one height and the drawing is as tall as its rows", () => [wide, cone, phone].every((L) => L.rowH === 29 && L.rows.every((R, i) => R.y === G.TOP + i * (L.rowH + G.GAP) && R.h === L.rowH && R.mid === R.y + L.rowH / 2) && L.height === G.TOP + m.rows.length * (L.rowH + G.GAP) - G.GAP + G.FOOT));
  rule("a row is as tall as 250 px of rows allow, between 23 and 36 px, and taller on a wide drawing", () => {
    const rows = (n) => ({ ...m, rows: Array.from({ length: n }, (_, i) => m.rows[i % m.rows.length]) });
    const h = (n, width) => T.layout(rows(n), { width, view: "grid" }).rowH;
    return h(10, 1200) === 23 && h(12, 1200) === 23 && h(8, 1200) === 29 && h(6, 1200) === 36 && h(2, 1200) === 36 && h(10, 1499) === 23 && h(10, 1500) === 28 && h(10, 2000) === 32 && h(4, 2000) === 50 && h(8, 1600) === 35;
  });
  rule("a box with more room gets taller rows, never past their limit", () => {
    const many = (n) => ({ ...m, rows: Array.from({ length: n }, () => m.rows[0]) }), h = (n, tall) => T.layout(many(n), { width: 1200, view: "grid", tall }).rowH;
    return h(12, 520) === Math.floor(520 / 12) - G.GAP && h(3, 900) === G.ROW_TALL && h(12, 200) === h(12, null) && h(12, undefined) === h(12, null) && h(12, 520) > h(12, null);
  });
  rule("a row with no scale has no cell and spans the plot", () => wide.rows[6].cells.length === 0 && wide.rows[6].atm === null && wide.rows[6].x0 === wide.x0 && wide.rows[6].x1 === wide.x1);
  rule("the side columns stand beside the map from 900 px, and a narrow drawing keeps a short label margin", () => wide.rail === true && wide.railX.length === 3 && wide.railX[0] > wide.x1 && wide.railX[2] + G.RAIL[2] <= wide.width + 1e-9 && mid.rail === false && mid.railX === null && mid.x1 === mid.width - G.PAD
    && phone.narrow === true && phone.left === G.LEFT_NARROW && wide.left === G.LEFT && T.layout(m, { width: 899, view: "grid" }).rail === false && T.layout(m, { width: 900, view: "grid" }).rail === true);
  rule("a level is one vertical line on the price axis and a broken curve in standard deviations", () => {
    const lo = cone.domain[0], hi = cone.domain[1], x = (L) => cone.x0 + ((L - lo) / (hi - lo)) * (cone.x1 - cone.x0);
    const c = cone.levels.find((l) => l.id === "callWall"), g = wide.levels.find((l) => l.id === "callWall"), shown = m.levels.find((l) => l.id === "callWall").shown;
    const runs = []; let open = false;
    shown.forEach((s, i) => { if (s && m.rows[i].sd !== null) { if (!open) { runs.push(0); open = true; } runs[runs.length - 1]++; } else open = false; });
    return c.side === 0 && c.runs.length === 1 && near(c.runs[0][0][0], x(Math.log(112)), 1e-9) && c.runs[0][0][1] === cone.rows[0].y && c.runs[0][1][1] === cone.rows[7].y + cone.rowH
      && g.runs.length === runs.length && g.runs.every((run, k) => run.length === 2 * runs[k]) && runs.length >= 2;
  });
  rule("a level's curve breaks at a row in the middle that does not show it", () => {
    const c = clone(W.card);
    c.engine.expiries[3].smile.atmIv = 0.02;
    const v = LEAF.buildVolMap(c, W.cardX, READERS), shown = v.levels.find((l) => l.id === "callWall").shown, g = T.layout(v, { width: 1200, view: "grid" }).levels.find((l) => l.id === "callWall");
    return shown.join() === "false,true,true,false,true,true,false,true" && g.runs.map((run) => run.length).join() === "4,4,2";
  });
  rule("a level beyond the price axis is named with its side and not drawn", () => { const c = clone(W.card); c.engine.levels.callWall = 400; c.engine.levels.putWall = 20; const v = LEAF.buildVolMap(c, W.cardX, READERS), L = T.layout(v, { width: 1200, view: "cone" }); return L.levels.find((l) => l.id === "callWall").side === 1 && L.levels.find((l) => l.id === "callWall").runs.length === 0 && L.levels.find((l) => l.id === "putWall").side === -1; });
  rule("a dot stands at its cell with an area that follows its gamma", () => cone.dots.length === m.gamma.dots.length && m.gamma.dots.every((d, i) => { const R = cone.rows[d.row], c = R.cells[d.col]; return near(cone.dots[i].x, (c[0] + c[1]) / 2, 1e-6) && cone.dots[i].y === R.mid && near(cone.dots[i].r, G.DOT_MIN + (G.DOT_MAX - G.DOT_MIN) * Math.sqrt(Math.abs(d.v) / m.gamma.peak)) && cone.dots[i].long === d.v > 0; })
    && cone.dots[0].r === G.DOT_MAX && cone.dots.some((d) => d.long) && cone.dots.some((d) => !d.long));
  rule("the standard deviation axis is ticked at whole deviations and the price axis at round prices inside it", () => wide.ticks.map((t) => t.value).join() === "-2,-1,0,1,2" && wide.ticks.every((t) => t.kind === "sigma") && near(wide.ticks[2].x, wide.rows[0].atm, 1e-9)
    && cone.ticks.length >= 4 && cone.ticks.length <= 14 && T.layout(m, { width: 2400, view: "cone" }).ticks.length > cone.ticks.length && T.layout(m, { width: 500, view: "cone" }).ticks.length <= cone.ticks.length && cone.ticks.every((t, i) => t.kind === "price" && t.x >= cone.x0 - 1e-6 && t.x <= cone.x1 + 1e-6 && (i === 0 || (t.value > cone.ticks[i - 1].value && near(t.value - cone.ticks[i - 1].value, cone.ticks[1].value - cone.ticks[0].value, 1e-9))))
    && [1, 2, 2.5, 5, 10].some((f) => { const s = cone.ticks[1].value - cone.ticks[0].value, e = Math.pow(10, Math.floor(Math.log10(s) + 1e-9)); return near(s / e, f, 1e-9) || near(s / e, f / 10, 1e-9); }));
  rule("with no usable row the price axis falls back to standard deviations", () => { const none = { rows: [{ sd: null, F: 100 }], z: Z, levels: [], gamma: { dots: [], peak: null }, spot: 100 }; const L = T.layout(none, { width: 800, view: "cone" }); return L.view === "grid" && L.rows[0].cells.length === 0 && L.spot === null; });
  rule("a cell's level tone runs from 0 at the lowest volatility to 1 at the highest, and its skew tone to 1 at the widest gap", () => {
    let lo = null, hi = null, gap = null;
    m.rows.forEach((r) => r.iv.forEach((v, j) => { const t = T.tone(m, r, j); if (v === null) { if (t !== null) throw new Error("tone on an empty cell"); return; } if (!near(t.level, (v - m.scale.lo) / (m.scale.hi - m.scale.lo)) || !near(t.skew, Math.abs(v - r.atm) / m.scale.gap) || t.sign !== Math.sign(v - r.atm)) throw new Error("tone");
      if (v === m.scale.lo) lo = t.level; if (v === m.scale.hi) hi = t.level; if (Math.abs(v - r.atm) === m.scale.gap) gap = t.skew; }));
    return lo === 0 && hi === 1 && gap === 1;
  });
  {
    const say = (dots, more = {}) => ({ rows: [{ sd: 0.3, F: 100, state: "sound", put25: null, call25: null }, { sd: 0.05, F: 100, state: "flat", put25: null, call25: null }, { sd: 0.3, F: 100, state: "thin", put25: null, call25: null }, { sd: null, F: 100, state: "none" }],
      z: Z, levels: more.levels || [], gamma: { dots, peak: dots.length ? Math.max(...dots.map((d) => Math.abs(d.v))) : null }, spot: more.spot === undefined ? null : more.spot });
    const at = (dots, more, view = "cone", width = 1200) => T.layout(say(dots, more), { width, view });
    const span = (R) => (R.word.anchor === "start" ? [R.word.x, R.word.x + G.WORD_W] : R.word.anchor === "end" ? [R.word.x - G.WORD_W, R.word.x] : [R.word.x - G.WORD_W / 2, R.word.x + G.WORD_W / 2]);
    const off = (L, i) => { const R = L.rows[i], [a, b] = span(R); return L.dots.filter((d) => d.y === R.mid).every((d) => d.x + d.r < a || d.x - d.r > b); };
    rule("a fitted row prints no word, and a row with no scale prints its word in the middle of the plot", () => { const L = at([]); return L.rows[0].word === null && L.rows[3].word.anchor === "middle" && near(L.rows[3].word.x, (L.x0 + L.x1) / 2, 1e-9); });
    rule("a wide row with nothing in the way prints its word inside its band, left of its lower standard deviation line", () => { const L = at([]), R = L.rows[2]; return R.word.anchor === "start" && near(R.word.x, R.x0 + G.WORD_GAP, 1e-9) && R.word.x + G.WORD_W < R.sigma[0]; });
    rule("a narrow row prints its word outside its band, to the left", () => { const L = at([]), R = L.rows[1]; return R.atm - R.x0 < G.WORD && R.word.anchor === "end" && near(R.word.x, R.x0 - G.WORD_GAP, 1e-9) && R.word.x - G.WORD_W >= L.x0; });
    rule("a gamma dot in the way moves the word to the other side of its band", () => { const L = at([{ row: 2, z: -2.5, v: 5 }]), R = L.rows[2]; return R.word.anchor === "end" && near(R.word.x, R.x1 - G.WORD_GAP, 1e-9) && off(L, 2); });
    rule("with a dot on both sides and no room outside, the word keeps its first place", () => { const L = at([{ row: 2, z: -2.5, v: 5 }, { row: 2, z: 2.5, v: -4 }]), R = L.rows[2]; return R.word.anchor === "start" && near(R.word.x, R.x0 + G.WORD_GAP, 1e-9); });
    rule("a dot on another row moves nothing", () => { const L = at([{ row: 0, z: -2.5, v: 5 }]), R = L.rows[2]; return R.word.anchor === "start" && near(R.word.x, R.x0 + G.WORD_GAP, 1e-9); });
    rule("a level line in the way moves the word, on the price axis and in standard deviations", () => {
      const lo = Math.log(100) - 2.625 * 0.3, hi = Math.log(100) + 2.625 * 0.3, plain = at([]), strike = Math.exp(lo + (40 / (plain.x1 - plain.x0)) * (hi - lo));
      const level = { id: "putWall", label: "Put wall", strike, shown: [true, false, true, false], z: [Math.log(strike / 100) / 0.3, null, Math.log(strike / 100) / 0.3, null] };
      const c = at([], { levels: [level] }).rows[2], g = at([], { levels: [level] }, "grid").rows[2];
      return c.word.anchor === "end" && near(c.word.x, c.x1 - G.WORD_GAP, 1e-9) && g.word.anchor === "end" && near(g.word.x, g.x1 - G.WORD_GAP, 1e-9);
    });
    rule("the spot line in the way moves the word", () => { const lo = Math.log(100) - 2.625 * 0.3, hi = Math.log(100) + 2.625 * 0.3, plain = at([]), spot = Math.exp(lo + (40 / (plain.x1 - plain.x0)) * (hi - lo)); const R = at([], { spot }).rows[2]; return R.word.anchor === "end"; });
    rule("a word stands inside the plot at every width", () => [300, 358, 560, 700, 900, 1200, 2000, 2400].every((width) => ["cone", "grid"].every((view) => { const L = at([{ row: 2, z: -2.5, v: 5 }, { row: 1, z: 0, v: 3 }], {}, view, width); return L.rows.every((R) => { if (!R.word) return true; const [a, b] = span(R); return a >= L.x0 - 1e-9 && b <= L.x1 + 1e-9; }); })));
  }
  {
    const Q = LEAF.buildVolMap(quoted().card, W.cardX, READERS), g = T.layout(Q, { width: 1200, view: "grid" }), c = T.layout(Q, { width: 1200, view: "cone" }), last = (L) => L.rows[L.rows.length - 1].y + L.rowH, both = [[g, wide], [c, cone]];
    rule("with no quotes stored nothing opens under the map", () => [wide, cone, phone].every((L) => L.strip === null && L.base === last(L) && L.height === L.base + G.FOOT && L.rows.every((R) => R.smile === undefined)));
    rule("with quotes a picture opens under the last row and the axis moves below it", () => both.every(([L, was]) => L.strip.y0 === last(L) + G.STRIP_HEAD && L.strip.y1 - L.strip.y0 === G.STRIP[0] && L.strip.head > last(L) && L.strip.head < L.strip.y0 && L.base === L.strip.y1 + G.STRIP_GAP && L.height === L.base + G.FOOT
      && JSON.stringify(L.rows.map((R) => ({ ...R, smile: 0 }))) === JSON.stringify(was.rows.map((R) => ({ ...R, smile: 0 }))) && JSON.stringify(L.ticks) === JSON.stringify(was.ticks)));
    rule("a quote stands under its own strike and runs from its bid to its ask, never shorter than a mark", () => both.every(([L, , ], k) => { const r = Q.rows[0], q = r.smile, at = L.rows[0].smile.marks, Y = (v) => L.strip.y1 - Math.max(0, Math.min(1, (v - q.lo) / (q.hi - q.lo))) * (L.strip.y1 - L.strip.y0);
      const x = (z) => (k ? L.x0 + ((Math.log(r.F) + z * r.sd - L.domain[0]) / (L.domain[1] - L.domain[0])) * (L.x1 - L.x0) : L.x0 + ((z + 2.625) / 5.25) * (L.x1 - L.x0)), seen = q.quotes.filter((b) => b.hi >= q.lo && b.lo <= q.hi);
      let short = 0;
      return at.length === seen.length && at.length >= 4 && at.every(([mx, a, b, ring], i) => { const lo = Y(seen[i].lo), hi = Y(seen[i].hi), tiny = lo - hi < G.WHISKER; if (tiny) short++; return ring === (lo - hi < G.RING_UNDER) && near(mx, x(seen[i].z), 1e-9) && (tiny ? near(a - b, G.WHISKER, 1e-9) && near((a + b) / 2, (lo + hi) / 2, 1e-9) : near(a, lo, 1e-9) && near(b, hi, 1e-9)); }) && short >= 1; }));
    rule("the curve runs through them on the same axes, with round volatilities ticked inside", () => both.every(([L]) => { const r = Q.rows[0], q = r.smile, R = L.rows[0].smile, Y = (v) => L.strip.y1 - (v - q.lo) / (q.hi - q.lo) * (L.strip.y1 - L.strip.y0);
      return R.line.length === 61 && R.line.every(([x, y], i) => near(y, Y(q.curve[i][1]), 1e-9) && (i === 0 || x > R.line[i - 1][0])) && R.ticks.length >= 1 && R.ticks.length <= 4 && R.ticks.every(([y, v]) => near(y, Y(v), 1e-9) && y >= L.strip.y0 - 1e-9 && y <= L.strip.y1 + 1e-9 && near(v * 200, Math.round(v * 200), 1e-9)); }));
    rule("an expiry with no curve has its quotes and no line, and one with no quotes has nothing", () => g.rows[2].smile.marks.length === 3 && g.rows[2].smile.line.length === 0 && g.rows[1].smile === null && g.rows[6].smile === null);
    rule("a box with more room shares it: the picture takes a quarter, the rows the rest", () => { const L = T.layout(Q, { width: 1200, view: "grid", tall: 520 }), h = L.strip.y1 - L.strip.y0; return h === Math.round(520 * G.STRIP_OF) && L.rowH === Math.floor((520 - G.STRIP_HEAD - h - G.STRIP_GAP) / 8) - G.GAP && L.height <= 520 + G.TOP + G.FOOT
      && T.layout(Q, { width: 1200, view: "grid", tall: 900 }).strip.y1 - T.layout(Q, { width: 1200, view: "grid", tall: 900 }).strip.y0 === G.STRIP[1] && T.layout(Q, { width: 1200, view: "grid", tall: 330 }).rowH === g.rowH; });
  }
  rule("a tone stays inside 0 to 1 when a cell lies outside the scale", () => { const t = T.tone({ scale: { lo: 0.3, hi: 0.4, gap: 0.02 } }, { iv: [0.9, 0.1], atm: 0.35 }, 0), u = T.tone({ scale: { lo: 0.3, hi: 0.4, gap: 0.02 } }, { iv: [0.9, 0.1], atm: 0.35 }, 1); return t.level === 1 && t.skew === 1 && t.sign === 1 && u.level === 0 && u.sign === -1; });
  return bad;
}

same(pageBattery(PAGE), [], "THE PAGE: its copy of the model is the leaf's and its geometry holds");
{
  const src = readFileSync(path.join(ROOT, PAGE_PATH), "utf8");
  ok(!/\.toFixed\(|Math\.random\(|innerHTML|localStorage|sessionStorage/.test(src), "THE PAGE FILE rounds through the kernel, draws no markup from data and keeps nothing in the browser");
  ok(/if \(typeof document === "undefined"\) \{\n\s+globalThis\.__VolMapTest = /.test(src), "and binds its test hook only where there is no document");
}

const LEAF_PLANTS = [
  ["cells drawn beyond the quoted strikes", [["row.iv[j] = inside ? fin(readers.sliceVolK(slice, k)) : null;", "row.iv[j] = fin(readers.sliceVolK(slice, k));"]]],
  ["the quoted range's upper end ignored", [["const inside = kq !== null && k >= kq[0] - 1e-12 && k <= kq[1] + 1e-12;", "const inside = kq !== null && k >= kq[0] - 1e-12;"]]],
  ["a card with no quoted range drawn in full", [["const inside = kq !== null && k >= kq[0] - 1e-12 && k <= kq[1] + 1e-12;", "const inside = kq === null || (k >= kq[0] - 1e-12 && k <= kq[1] + 1e-12);"], ["&& smile.kq[1] > smile.kq[0] ? [smile.kq[0], smile.kq[1]] : null;", "&& smile.kq[1] > smile.kq[0] && smile.kq[0] < -0.1 ? [smile.kq[0], smile.kq[1]] : null;"]]],
  ["a standard deviation taken with time, not its root", [["const sd = atm === null ? null : atm * Math.sqrt(T);", "const sd = atm === null ? null : atm * T;"]]],
  ["a standard deviation from calendar days", [["const sd = atm === null ? null : atm * Math.sqrt(T);", "const sd = atm === null ? null : atm * Math.sqrt(dte / 365);"]]],
  ["the stored level used for a fitted row", [["const atm = pos(fitted !== null ? fitted : smile ? smile.atmIv : null);", "const atm = pos(smile ? smile.atmIv : null);"]]],
  ["a row with no curve loses its level", [["const atm = pos(fitted !== null ? fitted : smile ? smile.atmIv : null);", "const atm = pos(fitted);"]]],
  ["a curve drawn whatever the gate says", [["const slice = gate.sound ? readers.sliceFromSummary(e) : null;", "const slice = smile && smile.method !== \"flat\" ? readers.sliceFromSummary(e) : null;"]]],
  ["one published volatility painted across the row", [["    row.inside[mid] = true;\n    row.iv[mid] = atm;", "    row.inside.fill(true);\n    row.iv.fill(atm);"]]],
  ["one published volatility left blank", [["} else if (gate.state === \"flat\") {", "} else if (gate.state === \"flat-no\") {"]]],
  ["rows left in the card's order", [[".sort((a, b) => a.dte - b.dte || (a.expiry < b.expiry ? -1 : 1));", ";"]]],
  ["an expiry of today kept", [["if (!isDay(e.expiry) || dte === null || !(dte > 0) || T === null || F === null) return null;", "if (!isDay(e.expiry) || dte === null || T === null || F === null) return null;"]]],
  ["every expiry mapped", [["const rows = every.slice(0, VOLMAP.ROWS_MAX);", "const rows = every;"]]],
  ["the count of unmapped expiries lost", [["z, rows, more: every.length - rows.length,", "z, rows, more: 0,"]]],
  ["strikes that ignore the row's scale", [["strike: z.map((v) => (sd === null ? null : F * Math.exp(v * sd))),", "strike: z.map((v) => (sd === null ? null : F * Math.exp(v))),"]]],
  ["the band drawn at two standard deviations", [["lo: sd === null ? null : F * Math.exp(-sd), hi: sd === null ? null : F * Math.exp(sd),", "lo: sd === null ? null : F * Math.exp(-2 * sd), hi: sd === null ? null : F * Math.exp(2 * sd),"]]],
  ["the quoted range left in log price", [["kq, zq: kq !== null && sd !== null ? [kq[0] / sd, kq[1] / sd] : null,", "kq, zq: kq !== null && sd !== null ? [kq[0], kq[1]] : null,"]]],
  ["the computed risk reversal turned round", [["row.rr25 = stored(smile.rr25, m.rr25);", "row.rr25 = stored(smile.rr25, -m.rr25);"]]],
  ["the stored risk reversal ignored", [["row.rr25 = stored(smile.rr25, m.rr25);", "row.rr25 = fin(m.rr25);"]]],
  ["a 25 delta strike placed in plain log price", [["{ strike: K, z: Math.log(K / F) / sd, iv: vol }", "{ strike: K, z: Math.log(K / F), iv: vol }"]]],
  ["the event set on the first expiry after the report", [["const hit = expiries.filter((e) => e >= date).sort()[0];", "const hit = expiries.filter((e) => e > date).sort()[0];"]]],
  ["the event set on the last expiry", [["const hit = expiries.filter((e) => e >= date).sort()[0];", "const hit = expiries.filter((e) => e >= date).sort().pop();"]]],
  ["the companion's event expiry ignored", [["if (term && isDay(term.eventExpiry)) return term.eventExpiry;", ""]]],
  ["a report behind the card still marked", [["if (date === null || (asOf !== null && date < asOf)) return null;", "if (date === null) return null;"]]],
  ["a percentile on too little history", [["if (samples === null || samples < VOLMAP.HISTORY_MIN) band.why = VOLMAP_WHY.history;\n  else band.pct = fin(hit.pct);", "band.pct = fin(hit.pct);"]]],
  ["twenty days counted as too few", [["samples < VOLMAP.HISTORY_MIN) band.why", "samples <= VOLMAP.HISTORY_MIN) band.why"]]],
  ["a band drawn with a quartile missing", [["if (band.min === null || band.max === null || band.q1 === null || band.q3 === null || band.median === null) return null;", "if (band.min === null || band.max === null) return null;"]]],
  ["a level measured from the spot, not the forward", [["const z = rows.map((r) => zOf(strike, r.F, r.sd));", "const z = rows.map((r) => zOf(strike, card.engine.spot, r.sd));"]]],
  ["a level shown however far it lies", [["shown: z.map((v) => v !== null && Math.abs(v) <= VOLMAP.Z_MAX) });", "shown: z.map((v) => v !== null) });"]]],
  ["a level with no strike kept", [["const strike = pos(levels[def.id]);\n    if (strike === null) continue;", "const strike = levels[def.id];\n    if (strike === null || strike === undefined) continue;"]]],
  ["gamma summed as sizes, not signed", [["cell.v += v;", "cell.v += Math.abs(v);"]]],
  ["gamma put in the cell to the left", [["const j = Math.round((z + VOLMAP.Z_MAX) / VOLMAP.Z_STEP);", "const j = Math.floor((z + VOLMAP.Z_MAX) / VOLMAP.Z_STEP);"]]],
  ["gamma in the outer half cells dropped", [["Math.abs(z) >= VOLMAP.Z_MAX + VOLMAP.Z_STEP / 2) return;", "Math.abs(z) >= VOLMAP.Z_MAX - VOLMAP.Z_STEP) return;"]]],
  ["gamma beyond the map kept", [["if (v === null || v === 0 || z === null || Math.abs(z) >= VOLMAP.Z_MAX + VOLMAP.Z_STEP / 2) return;", "if (v === null || v === 0 || z === null) return;"]]],
  ["an expiry the map does not hold read from the first column", [["if (col < 0 || r.sd === null) return;", "if (r.sd === null) return;"], ["const v = cells ? fin(cells[col]) : null;", "const v = cells ? fin(cells[Math.max(0, col)]) : null;"]]],
  ["the dots left unranked", [["all.sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.row - b.row || a.col - b.col);", ""]]],
  ["the dots ranked by signed value", [["all.sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.row - b.row || a.col - b.col);", "all.sort((a, b) => b.v - a.v || a.row - b.row || a.col - b.col);"]]],
  ["every dot drawn", [["const dots = all.slice(0, VOLMAP.DOTS_MAX);", "const dots = all;"]]],
  ["the skew scale signed", [["r.iv.filter((v) => v !== null).map((v) => Math.abs(v - r.atm))));", "r.iv.filter((v) => v !== null).map((v) => v - r.atm)));"]]],
  ["the colour scale turned round", [["scale: { lo: drawn.length ? Math.min(...drawn) : null, hi: drawn.length ? Math.max(...drawn) : null,", "scale: { lo: drawn.length ? Math.max(...drawn) : null, hi: drawn.length ? Math.min(...drawn) : null,"]]],
  ["the premium read from the last finished window", [["value: ahead ? fin(ahead.vrp) : null, unit: \"points\", extra: ahead ? fin(ahead.xPct) : null,", "value: vrp && vrp.latest ? fin(vrp.latest.rp) : null, unit: \"points\", extra: vrp ? fin(vrp.hitRate) : null,"]]],
  ["realised volatility read from the range estimator", [["value: rv ? fin(rv.cc21) : null,", "value: rv ? fin(rv.pk21) : null,"]]],
  ["a companion block that is not ok still read", [["const okPanel = (p) => (isObj(p) && p.status === \"ok\" ? p : null);", "const okPanel = (p) => (isObj(p) ? p : null);"]]],
  ["missing tiles given no reason", [["const absent = cardX ? null : VOLMAP_WHY.companion;", "const absent = null;"]]],
  ["repairs counted as violations", [["violations: count(checks.violations),", "violations: count(checks.repaired),"]]],
  ["a card with no volatility mapped as ok", [["if (!rows.some((r) => r.atm !== null)) return { ...base, status: \"unavailable\", why: VOLMAP_WHY.rows, z, rows };", ""]]],
  ["one level rows counted as fitted", [["sound: rows.filter((r) => r.state === \"sound\").length,", "sound: rows.filter((r) => r.state === \"sound\" || r.state === \"flat\").length,"]]],
  ["a cell's gap to at the money turned round", [["over: iv === null || row.atm === null ? null : iv - row.atm,", "over: iv === null || row.atm === null ? null : row.atm - iv,"]]],
  ["an empty cell given no reason", [["why: iv === null ? (row.state === \"sound\" ? VOLMAP_WHY.quoted : row.why) : null };", "why: null };"]]],
  ["the companion called present when it is not", [["companion: x !== null,", "companion: true,"]]],
  ["a quote placed by its log price, not its standard deviations", [["z: zOf(b.K, row.F, row.sd), lo: b.lo", "z: Math.log(b.K / row.F), lo: b.lo"]]],
  ["the quotes a card carries counted as all it had", [["kept: bands.length", "kept: fin(e.smile.twoSided)"]]],
  ["a quote drawn from its bid to its bid", [["lo: b.lo, hi: b.hi }))", "lo: b.lo, hi: b.lo }))"]]],
  ["quotes past the map kept", [[".filter((q) => Math.abs(q.z) <= reach);", ";"]]],
  ["the curve drawn past its quotes", [["const from = Math.max(-reach, row.zq[0]), to = Math.min(reach, row.zq[1]);", "const from = -reach, to = reach;"]]],
  ["the curve through the quotes at the wrong strikes", [["fin(readers.sliceVolK(slice, z * row.sd));", "fin(readers.sliceVolK(slice, z));"]]],
  ["the share read from every quote, one-sided ones among them", [["share: slice ? fin(e.smile.fitInTwoSided) : null", "share: slice ? fin(e.smile.fitInSpread) : null"]]],
  ["a share said where no curve is drawn", [["share: slice ? fin(e.smile.fitInTwoSided) : null", "share: fin(e.smile.fitInTwoSided)"]]],
  ["the picture's scale without its quotes", [["const seen = quotes.map((q) => (q.lo + q.hi) / 2).concat(curve.map((p) => p[1]));", "const seen = curve.length ? curve.map((p) => p[1]) : quotes.map((q) => (q.lo + q.hi) / 2);"]]],
  ["the card's expiries sorted in place", [["const every = list.map((e) => rowOf(e, readers, z, term, eventDay))", "const every = (engine.expiries.sort((a, b) => (a.dte || 0) - (b.dte || 0)), list).map((e) => rowOf(e, readers, z, term, eventDay))"]]],
];
{
  const missed = [];
  for (const [title, transforms] of LEAF_PLANTS) {
    const mod = await loadMutated(LEAF_PATH, transforms, { salt: ++planted });
    const bad = battery(mod);
    if (!(bad.length > 0 && bad[0] !== "the model could not be built on the worked card")) missed.push(title + " (" + (bad[0] || "no rule failed") + ")");
    else checks++;
    if (process.env.VOLMAP_SHOW) console.log("  " + title + " -> " + bad.join(" | "));
  }
  same(missed, [], "EVERY PLANTED WRONG MODEL fails a rule");
}

const PAGE_PLANTS = [
  ["the page's model draws beyond the quotes", [["row.iv[j] = inside ? fin(readers.sliceVolK(slice, k)) : null;", "row.iv[j] = fin(readers.sliceVolK(slice, k));"]]],
  ["the page keeps its own history floor", [["HISTORY_MIN: 20,", "HISTORY_MIN: 10,"]]],
  ["the page words a reason its own way", [["quoted: \"Beyond the strikes that were quoted, so nothing is drawn.\",", "quoted: \"Not quoted.\","]]],
  ["the page sums gamma into another cell", [["const j = Math.round((z + VOLMAP.Z_MAX) / VOLMAP.Z_STEP);", "const j = Math.ceil((z + VOLMAP.Z_MAX) / VOLMAP.Z_STEP);"]]],
  ["a price axis in plain price, not its logarithm", [["const xLog = (L) => x0 + ((L - lo) / (hi - lo)) * pw;", "const xLog = (L) => x0 + ((Math.exp(L) - Math.exp(lo)) / (Math.exp(hi) - Math.exp(lo))) * pw;"]]],
  ["every row drawn as wide as the plot on the price axis", [["const xOf = (r, z) => (cone ? xLog(Math.log(r.F) + z * r.sd) : x0 + ((z + SPAN) / (2 * SPAN)) * pw);", "const xOf = (r, z) => x0 + ((z + SPAN) / (2 * SPAN)) * pw;"]]],
  ["cells drawn a whole step wide either side", [["cells: m.z.map((z) => [xOf(r, z - HALF), xOf(r, z + HALF)]),", "cells: m.z.map((z) => [xOf(r, z - 2 * HALF), xOf(r, z + 2 * HALF)]),"]]],
  ["the one standard deviation lines drawn at two", [["atm: xOf(r, 0), sigma: [xOf(r, -1), xOf(r, 1)],", "atm: xOf(r, 0), sigma: [xOf(r, -2), xOf(r, 2)],"]]],
  ["a dot's radius, not its area, follows gamma", [["Math.sqrt(Math.abs(d.v) / peak), long: d.v > 0 }));", "(Math.abs(d.v) / peak), long: d.v > 0 }));"]]],
  ["short gamma drawn as long", [["Math.sqrt(Math.abs(d.v) / peak), long: d.v > 0 }));", "Math.sqrt(Math.abs(d.v) / peak), long: true }));"]]],
  ["a level in standard deviations joined across rows that do not show it", [["        if (r.sd === null || !l.shown[i]) { run = null; return; }", "        if (r.sd === null) { run = null; return; }\n        if (!l.shown[i]) return;"]]],
  ["a level beyond the price axis drawn at its edge", [["const inDomain = L >= lo && L <= hi;", "const inDomain = true;"]]],
  ["the side columns kept on a narrow drawing", [["const rail = width >= GEO.RAIL_FROM;", "const rail = width >= 600;"]]],
  ["rows of unequal height", [["const yOf = (i) => GEO.TOP + i * (rowH + GEO.GAP);", "const yOf = (i) => GEO.TOP + i * (rowH + GEO.GAP) + (i % 2);"]]],
  ["rows that never grow with the room", [["Math.floor((tall ? room : GEO.ROWS_PX) / count) - GEO.GAP))", "Math.floor((tall ? room : GEO.ROWS_PX) / 12) - GEO.GAP))"]]],
  ["a taller box that changes nothing", [["const tall = room !== null && room > GEO.ROWS_PX;", "const tall = false;"]]],
  ["rows no taller on a wide drawing", [["const wide = GEO.WIDE.find(([from]) => width >= from);", "const wide = null;"]]],
  ["a fixed count of price ticks", [["Math.max(GEO.TICKS_MIN, Math.min(GEO.TICKS_MAX, Math.floor(pw / GEO.TICK_PX)))", "6"]]],
  ["price ticks at uneven prices", [["for (let p = Math.ceil(pLo / step) * step; p <= pHi + 1e-9; p += step) ticks.push", "for (let p = Math.ceil(pLo / step) * step; p <= pHi + 1e-9; p += step * (ticks.length ? 1.5 : 1)) ticks.push"]]],
  ["the page counts the share its own way", [["share: slice ? fin(e.smile.fitInTwoSided) : null", "share: slice ? fin(e.smile.fitInSpread) : null"]]],
  ["the quotes drawn on their own axis", [["        return [xOf(r, b.z), a, c, tight];", "        return [x0 + ((b.z + SPAN) / (2 * SPAN)) * pw, a, c];"]]],
  ["a quote too tight to see not told apart", [["const tight = a - c < GEO.RING_UNDER;", "const tight = false;"]]],
  ["every quote told too tight to see", [["const tight = a - c < GEO.RING_UNDER;", "const tight = true;"]]],
  ["a tight quote drawn too short to see", [["        if (a - c < GEO.WHISKER) {", "        if (a - c < 0) {"]]],
  ["the quotes drawn upside down", [["const Y = (v) => strip.y1 - clamp01((v - q.lo) / (q.hi - q.lo)) * plot;", "const Y = (v) => strip.y0 + clamp01((v - q.lo) / (q.hi - q.lo)) * plot;"]]],
  ["the picture drawn over the last row", [["const strip = open ? { head: foot + GEO.STRIP_HEAD - 6, y0: foot + GEO.STRIP_HEAD, y1: foot + GEO.STRIP_HEAD + plot } : null;", "const strip = open ? { head: foot - 6, y0: foot - rowH, y1: foot - rowH + plot } : null;"]]],
  ["the axis left under the rows", [["base = foot + below;", "base = foot;"]]],
  ["a picture's room taken from nobody", [["const room = Number.isFinite(o.tall) ? o.tall - below : null;", "const room = Number.isFinite(o.tall) ? o.tall : null;"]]],
  ["an empty picture kept open", [["const open = m.rows.some((r) => r.smile);", "const open = true;"]]],
  ["the level tone turned round", [["const level = hi > lo ? clamp01((iv - lo) / (hi - lo)) : 0.5;", "const level = hi > lo ? clamp01((hi - iv) / (hi - lo)) : 0.5;"]]],
  ["the skew tone left signed", [["return { level, skew: gap > 0 ? clamp01(Math.abs(over) / gap) : 0, sign: over > 0 ? 1 : over < 0 ? -1 : 0 };", "return { level, skew: gap > 0 ? clamp01(over / gap) : 0, sign: over > 0 ? 1 : over < 0 ? -1 : 0 };"]]],
  ["a tone allowed past the scale", [["const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);", "const clamp01 = (v) => v;"]]],
  ["a row's word always inside the left of its band", [["const at = places.find((p) => free(p.a, p.b)) || places[0] || null;", "const at = places[0] || null;"]]],
  ["a row's word placed without regard to its dots", [["      for (const d of dots) if (d.y === R.mid) taken.push([d.x - d.r, d.x + d.r]);\n", ""]]],
  ["a row's word placed without regard to the levels", [["      for (const l of levels) for (const run of l.runs) for (let k = 0; k + 1 < run.length; k += 2) if (run[k][1] <= R.mid && run[k + 1][1] >= R.mid) taken.push([run[k][0], run[k][0]]);\n", ""]]],
  ["a row's word placed without regard to the spot line", [["      if (spotX !== null) taken.push([spotX, spotX]);\n", ""]]],
  ["a row's word pushed outside the plot", [["{ fits: R.x0 - g - w >= x0, x: R.x0 - g, anchor: \"end\"", "{ fits: true, x: R.x0 - g, anchor: \"end\""]]],
  ["a fitted row given a word", [["      if (r.state === \"sound\") { R.word = null; return; }\n", ""]]],
  ["a dot on any row counted against every word", [["for (const d of dots) if (d.y === R.mid) taken.push", "for (const d of dots) taken.push"]]],
];
{
  const missed = [];
  for (const [title, transforms] of PAGE_PLANTS) {
    planted++;
    const bad = pageBattery(pageHook(transforms));
    if (!bad.length) missed.push(title);
    else checks++;
    if (process.env.VOLMAP_SHOW) console.log("  " + title + " -> " + bad.join(" | "));
  }
  same(missed, [], "EVERY PLANTED WRONG PAGE fails a rule");
}

console.log(`✓ flows-volmap: ${checks} assertions, ${planted} planted wrong builds each failed — the volatility map's model on a worked card (rows by expiry under the gate's verdict, cells only inside the quoted strikes and equal to an independent smile formula, one level and withheld rows, the event expiry, history bands, levels in each row's own standard deviations, dealer gamma summed per cell, the scales, the tiles and the checks), on every card of the dry run across every fit method, the page's copy held equal to the leaf on those cards and on 400 shaken worlds, and the geometry of both axes`);
