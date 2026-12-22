import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bootModules } from "./lib/ui-boot.mjs";
import { bootLux } from "./lib/lux-boot.mjs";

const HERE = new URL("./", import.meta.url);
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const FX = JSON.parse(readFileSync(new URL("fixtures-math-browser.json", HERE), "utf8"));
eq(FX.provenance.generatorSha256, createHash("sha256").update(readFileSync(new URL("gen-math-browser-fixtures.py", HERE))).digest("hex"),
  "the fixture was written by this version of the generator");

function judge() {
  const bad = [];
  const say = (m) => { if (bad.length < 6) bad.push(m); };
  const near = (got, want, what, tol = 1e-9) => {
    if (want === null || want === undefined) { if (got !== null && got !== undefined) say(`${what}: ${got} where there is none`); return; }
    if (got === null || got === undefined || !Number.isFinite(got) || !(Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)))) say(`${what}: ${got} against ${want}`);
  };
  const same = (got, want, what) => { if ((got ?? null) !== (want ?? null)) say(`${what}: ${got} against ${want}`); };
  return { bad, near, same, say };
}

const A = FX.alerts;
const alertsIn = () => ({ rows: JSON.parse(JSON.stringify(A.rows)), sessionDate: A.session });
const universeIn = () => JSON.parse(JSON.stringify(A.universe));

function floor(patches) {
  const j = judge();
  const UI = bootModules(["flows-ui.js", "flows-market-floor.js"], patches).window.FlowsUI;
  const m = UI.floor.model(alertsIn(), { universe: universeIn() });
  j.same(m.total, A.floor.total, "floor total");
  const seen = new Set();
  for (const t of m.tiles) {
    const e = A.floor.tiles[t.id];
    if (!e) { if (t.n) j.say(`floor: an unexpected class ${t.id} holds windows`); if (t.share !== null) j.say(`floor: the empty class ${t.id} has a share`); continue; }
    seen.add(t.id);
    j.same(t.n, e.n, `floor ${t.id} windows`);
    j.same(t.prem, e.prem, `floor ${t.id} premium`);
    for (const k of ["up", "down", "nx", "net", "share"]) j.near(t[k], e[k], `floor ${t.id} ${k}`);
    j.same(t.vol, e.vol, `floor ${t.id} contracts`);
    j.same(t.volN, e.volN, `floor ${t.id} windows with a count`);
    if (e.ratio === null) j.same(t.lean, null, `floor ${t.id} lean withheld with no sided premium`);
    else { j.near(t.lean.ratio, e.ratio, `floor ${t.id} lean over the sided premium`); j.same(t.lean.cat, e.cat, `floor ${t.id} lean word`); }
    j.near(UI.floor.valueOf(t, "lean"), e.net, `floor ${t.id} lean height`);
    j.same(UI.floor.valueOf(t, "volume"), e.volN ? e.vol : null, `floor ${t.id} volume height`);
  }
  for (const id of Object.keys(A.floor.tiles)) if (!seen.has(id)) j.say(`floor: the class ${id} is missing`);
  const shares = m.tiles.reduce((s, t) => s + (t.share || 0), 0);
  j.near(shares, 1, "floor shares sum to one");
  return j.bad;
}

const KIT = (win) => { win.FlowsUI = Object.freeze({ ...win.FlowsUI, marketKit: Object.freeze({ view() {}, pair: () => null, trace() {}, open: (t) => t, phone: () => false }) }); };
function flow(patches) {
  const j = judge(), { UI } = bootLux([], { files: ["flows-lux-table.js", "flows-market-model.js", KIT, "flows-market-flow.js"], more: patches }), own = UI.marketFlow.windowsOf({ alerts: { ...alertsIn(), status: "ok" } });
  const secOf = new Map(A.universe.t.map((t, i) => [t, A.universe.sec[i] === null ? null : A.universe.sectors[A.universe.sec[i]]])), lanes = new Map();
  j.same(own.total, A.river.total, "flow total");
  j.same(own.rows[0].prem, A.river.pMax, "flow largest window");
  for (const w of own.rows) {
    const name = ["SPY", "QQQ", "IWM", "DIA"].includes(w.t) ? "Index funds" : secOf.get(w.t) || "No sector", l = lanes.get(name) || { n: 0, prem: 0, up: 0, down: 0, nx: 0 };
    l.n += 1; l.prem += w.prem; l.up += w.up; l.down += w.down; l.nx += w.none;
    lanes.set(name, l);
  }
  j.same(lanes.size, Object.keys(A.river.lanes).length, "flow sectors");
  for (const [name, e] of Object.entries(A.river.lanes)) for (const k of ["n", "prem", "up", "down", "nx"]) j.near(lanes.has(name) ? lanes.get(name)[k] : null, e[k], `flow ${name} ${k}`);
  const M = FX.moves, days = UI.marketFlow.daysOf({ universe: universeOf(M.rows) }), at = new Map(days.rows.map((r) => [r.t, r.z]));
  j.same(days.rows.length, M.expect.filter((e) => e.m !== null).length, "flow priced names");
  M.rows.forEach((r, i) => j.near(at.has(r.t) ? at.get(r.t) : null, M.expect[i].m, `flow ${r.t} implied days`));
  return j.bad;
}

function net(patches) {
  const j = judge();
  const UI = bootModules(["flows-ui.js", "flows-net.js"], patches).window.FlowsUI;
  const secOf = new Map(A.universe.t.map((t, i) => [t, A.universe.sec[i] === null ? null : A.universe.sectors[A.universe.sec[i]]]));
  for (const out of ["lean", "dte"]) {
    const m = UI.net.model(JSON.parse(JSON.stringify(A.rows)), { out, session: A.session, sectorOf: (t) => (secOf.has(t) ? secOf.get(t) : null) });
    const e = A.net;
    j.same(m.windows, e.windows, `network ${out} windows`);
    j.same(m.flagged, e.flagged, `network ${out} flagged premium`);
    j.near(m.total, e.total, `network ${out} sided premium`);
    j.near(m.lean.bull, e.bull, `network ${out} bullish`);
    j.near(m.lean.bear, e.bear, `network ${out} bearish`);
    j.near(m.lean.nx, e.nx, `network ${out} no side`);
    for (const k of ["share", "bullLo", "bullHi", "bearLo", "bearHi"]) j.near(m.cover[k], e[k], `network ${out} ${k}`);
    j.near(m.lean.bull + m.lean.bear + m.lean.nx, e.flagged, `network ${out}: bullish, bearish and no side add to the flagged premium`);
    m.layers.forEach((l, i) => j.near(l.reduce((s, n) => s + n.v, 0), e.total, `network ${out} layer ${i} sum`));
    m.edges.forEach((h, i) => j.near(h.reduce((s, x) => s + x.v, 0), e.total, `network ${out} hop ${i} sum`));
    j.near(m.paths.reduce((s, p) => s + p.v, 0), e.total, `network ${out} path sum`);
    for (const l of m.layers.slice(0, 3)) for (const n of l) {
      const outv = m.edges[n.layer].filter((x) => x.a === n.id).reduce((s, x) => s + x.v, 0);
      j.near(outv, n.v, `network ${out} node ${n.id} outgoing`);
    }
    j.same(m.top.length, Object.keys(e.top).length, `network ${out} name and side rows`);
    for (const r of m.top) j.near(r.v, e.top[r.t + "|" + r.k], `network ${out} ${r.t} ${r.k}`);
    j.near(m.layers.flat().filter((n) => n.layer === 3).reduce((s, n) => s + n.share, 0), 1, `network ${out} last layer shares`);
  }
  return j.bad;
}

function universeOf(rows) {
  const col = (k) => rows.map((r) => r[k]);
  return { status: "ok", t: rows.map((r) => r.t), hz: 21, sessionDate: "2026-11-02", sec: rows.map(() => 0), sectors: ["Technology"],
    cols: { chg: col("chg"), iv30p: col("iv"), sig: col("sig"), f2: col("f2"), f3: col("f3") },
    units: { chg: ["fraction", 1e4], iv30p: ["vol", 1e3], sig: ["fraction", 1e5], f2: ["days per 252", 1], f3: ["days per 252", 1] } };
}

function moves(patches) {
  const j = judge();
  const T = bootModules(["flows-moves.js"], patches, { noDocument: true }).__MovesTest;
  const M = FX.moves;
  const rows = M.rows.map((r) => ({ t: r.t, chg: r.chg / 1e4, sig: r.sig === null ? null : r.sig / 1e5, f2: r.f2, f3: r.f3, event: false }));
  const run = T.sigRun(rows, 0.1);
  j.same(run.m, M.m, "moves names counted in the correction");
  let flagged = 0, edges = 0;
  run.items.forEach((it, i) => {
    const e = M.expect[i], r = M.rows[i];
    j.near(T.ivDays(r.chg / 1e4, r.iv === null ? null : r.iv / 1e3), e.m, `moves ${r.t} IV-days`);
    j.near(it.z, e.z, `moves ${r.t} typical days`);
    if (e.edge) { edges++; return; }
    j.same(it.state, e.state, `moves ${r.t} state`);
    j.near(it.p, e.p, `moves ${r.t} p`);
    if (e.state !== "tested") return;
    j.same(it.level, e.level, `moves ${r.t} level`);
    j.near(it.adj, e.adj, `moves ${r.t} adjusted p`);
    if (e.flag !== null) j.same(it.flag, e.flag, `moves ${r.t} flag`);
    if (it.flag) flagged++;
    const rp = T.rarityParts(rows[i]);
    if (!rp || !rp.text.endsWith("; " + e.text)) j.say(`moves ${r.t}: sentence "${rp && rp.text}" against "${e.text}"`);
  });
  if (!edges) j.same(flagged, M.flagged, "moves flagged names");
  return j.bad;
}

function movelab(patches) {
  const j = judge();
  const UI = bootModules(["flows-ui.js", "flows-ticker-movelab.js"], patches).window.FlowsUI;
  FX.moves.frequency.forEach((text, hits) => j.same(UI.moveLab.frequency(hits), text, `move lab sentence for ${hits} hits`));
  FX.movelab.forEach((c, i) => {
    [1, 2, 3, 4].forEach((k, q) => {
      const g = UI.moveLab.counted(c.returns, c.sig, k);
      if (c.hits[q] === null) { if (!g.why) j.say(`move lab ${i}: a count on ${c.n} returns`); return; }
      j.same(g.hits, c.hits[q], `move lab ${i} count at ${k} typical days`);
      j.same(g.n, c.n, `move lab ${i} returns`);
    });
  });
  return j.bad;
}

function glance(patches) {
  const j = judge();
  const UI = bootModules(["flows-ui.js", "flows-ticker-glance.js"], patches).window.FlowsUI;
  FX.glance.forEach((c, i) => {
    const m = UI.tickerGlance.model(c.card, "1M", { cardX: c.cardX });
    for (const [name, got, want] of [["implied", m.q, c.q], ["realised", m.p, c.p]]) {
      if (!got) { j.say(`glance ${i}: no ${name} range`); continue; }
      j.same(got.length, want.length, `glance ${i} ${name} steps`);
      got.forEach((s, k) => {
        if (!want[k]) return;
        j.near(s.h, want[k][0], `glance ${i} ${name} step ${k} session`);
        j.near(s.up, want[k][1], `glance ${i} ${name} step ${k} upper`, 1e-10);
        j.near(s.lo, want[k][2], `glance ${i} ${name} step ${k} lower`, 1e-10);
      });
    }
    j.near(m.event ? m.event.h : null, c.eventH, `glance ${i} report session`);
    j.near(m.event ? m.event.q : null, c.eventQ, `glance ${i} implied report step`, 1e-12);
    j.near(m.event ? m.event.p : null, c.eventP, `glance ${i} realised report step`, 1e-10);
  });
  return j.bad;
}

const BLOCKS = [
  ["the Floor's class sums, shares, lean and heights", floor],
  ["the Flow view's windows by sector and its implied days", flow],
  ["the flow network's totals, lean range and conservation through every layer, hop, path and node", net],
  ["the Moves field's typical days, IV-days, p, Benjamini-Hochberg and sentence", moves],
  ["the Move lab's sentence for all 253 counts and its counts on card closes", movelab],
  ["the glance chart's implied and realised ranges and the report step", glance],
];
for (const [name, run] of BLOCKS) eq(run({}).join("; "), "", `the page model equals the exact oracle: ${name}`);

ok(Object.values(A.floor.tiles).some((t) => t.ratio !== null && Math.abs(t.ratio) < 0.1 && (t.cat === "up" || t.cat === "down")) && Object.values(A.floor.tiles).some((t) => t.volN < t.n),
  "the floor cases hold a class that leans by under a tenth and is still named by its side, never Mixed, and windows with no contract count");
ok(FX.moves.expect.some((e) => e.flag === true) && FX.moves.expect.some((e) => e.flag === false) && FX.moves.expect.some((e) => e.state === "below"),
  "the Moves cases hold a flagged name, a tested one that is not, and one below two typical days");
ok(FX.glance.some((c) => c.eventP !== null) && FX.glance.some((c) => c.eventH !== null && c.eventP === null) && FX.glance.some((c) => c.eventH === null),
  "the glance cases hold a realised step, a report with none and no report");

const PLANTS = [
  ["the Floor nets puts like calls", floor, { "flows-market-floor.js": [["down = r.cp === \"C\" ? sp.bid : r.cp === \"P\" ? sp.ask : 0, nx", "down = sp.bid, nx"]] }],
  ["the Floor's share is of the largest class", floor, { "flows-market-floor.js": [["t.share = total > 0 && t.n ? t.prem / total : null;", "t.share = total > 0 && t.n ? t.prem / Math.max(...list.map((x) => x.prem)) : null;"]] }],
  ["the Flow view gives a window's whole premium to its larger side", flow, { "flows-market-flow.js": [["up = sp ? (r.cp === \"C\" ? sp.ask : sp.bid) : 0", "up = sp && (sp.ask >= sp.bid) === (r.cp === \"C\") ? r.prem : 0"]] }],
  ["the Flow view divides a move by a year of 365 days", flow, { "flows-market-flow.js": [["YEAR = Math.sqrt(252)", "YEAR = Math.sqrt(365)"]] }],
  ["the network counts unsided premium as bullish", net, { "flows-net.js": [["push(cp === \"C\" ? \"ca\" : \"pa\", a);", "push(cp === \"C\" ? \"ca\" : \"pa\", a + Math.max(0, prem - a - b));"]] }],
  ["the network's bullish high bound forgets the unsided premium", net, { "flows-net.js": [["bullHi: (flagged - lean.bear) / flagged", "bullHi: lean.bull / flagged"]] }],
  ["Moves forgets the add-one in p", moves, { "flows-moves.js": [["p: (hits + 1) / (SESSIONS + 1) };", "p: hits / SESSIONS };"]] }],
  ["Moves corrects over the tested names only", moves, { "flows-moves.js": [["items.forEach((it, i) => { if (it.p !== null) idx.push(i); });", "items.forEach((it, i) => { if (it.state === \"tested\") idx.push(i); });"]] }],
  ["the Move lab drops the floor", movelab, { "flows-ticker-movelab.js": [["if (hits === 0 || SESSIONS / hits > FLOOR_N) {", "if (hits === 0) {"]] }],
  ["the Move lab does not scale a short history", movelab, { "flows-ticker-movelab.js": [["returns.length === SESSIONS ? hits : Math.round((hits * SESSIONS) / returns.length)", "hits"]] }],
  ["the glance ranges widen with time, not its square root", glance, { "flows-ticker-glance.js": [["const sUp = Math.sqrt(hh * b.dUp + (ev ? J * J : 0))", "const sUp = hh * Math.sqrt(b.dUp) + (ev ? J : 0)"]] }],
  ["the glance realised step keeps the ordinary session in", glance, { "flows-ticker-glance.js": [["const extra = Math.max(0, second - (pb.dUp + pb.dDn) / 2);", "const extra = Math.max(0, second);"]] }],
  ["the glance turns an expected move into a deviation with no factor", glance, { "flows-ticker-glance.js": [["return em === null ? null : em * SD_OVER_MEAN_ABS;", "return em;"]] }],
];
for (const [name, run, patches] of PLANTS) ok(run(patches).length > 0, `PLANTED WRONG BUILD FAILS: ${name}`);

console.log(`math-browser: ${checks} ✓`);
