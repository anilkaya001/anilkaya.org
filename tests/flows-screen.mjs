import assert from "node:assert/strict";
import { loadScreen } from "./lib/screen-variant.mjs";
import { universeOf, relationsOf, drawer, SECTOR_NAMES } from "./lib/screen-world.mjs";
import { truthOf, answer, passes, compareBy, shareAtOrBelow } from "./lib/screen-oracle.mjs";
import { compare, assertBudget, cpuNow, CPU_CLOCK } from "./lib/cpu-budget.mjs";
import * as ENGINE from "../shared/flows-screen.js";
import * as BINS from "../shared/flows-screen-bins.js";
import * as TABLE from "../shared/flows-screen-measures.js";
import { UNIVERSE_COLUMNS } from "../shared/flows-cross.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const SAMPLE = [[7, 1], [11, 31], [13, 32], [17, 33], [19, 97], [23, 300], [29, 640], [31, 850]];
const SHORT = [[13, 32], [17, 33], [23, 210]];

function worldOf(E, seed, n) {
  const u = universeOf(seed, n, seed % 3 === 0 ? { drop: ["adx", "charm"], gaps: 0.08 } : {}), rel = seed % 4 === 1 ? null : relationsOf(seed, u);
  const S = E.openScreen(u);
  return { u, rel, cells: truthOf(u), S, links: rel ? E.linkScreen(S, rel) : null };
}

function drawFilters(d, world, most) {
  const { cells, u, rel } = world, keys = Object.keys(cells), out = [], used = new Set(), count = d.int(most + 1);
  while (out.length < count) {
    const r = d.u();
    if (r < 0.55) {
      const k = d.pick(keys);
      if (used.has(k)) continue;
      used.add(k);
      const col = (cells[k] || [1, 2, 3]).filter((v) => v !== null), per = TABLE.measureOf(k).per;
      const at = () => { const v = d.pick(col) / per; return d.chance(0.25) ? v + (d.u() - 0.5) / per : Number(v.toPrecision(12)); };
      let lo = d.chance(0.65) ? at() : null, hi = d.chance(0.65) || lo === null ? at() : null;
      if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
      out.push({ kind: "range", k, lo, hi, loOpen: lo !== null && d.chance(0.5), hiOpen: hi !== null && d.chance(0.5) });
    } else if (r < 0.75) {
      const k = d.pick(keys);
      if (used.has(k)) continue;
      used.add(k);
      out.push({ kind: "top", k, side: d.chance(0.5) ? "top" : "bottom", ...(d.chance(0.7) ? { p: d.pick([1, 5, 10, 20, 25, 33, 50, 90, 100]) } : { n: 1 + d.int(60) }) });
    } else if (r < 0.9) {
      if (used.has("sector")) continue;
      used.add("sector");
      const names = SECTOR_NAMES.filter(() => d.chance(0.35));
      out.push(d.chance(0.6) ? { kind: "sector", in: names.length ? names : ["Energy"] } : { kind: "sector", out: names.length ? names : ["Energy"] });
    } else {
      if (used.has("near")) continue;
      used.add("near");
      out.push({ kind: "near", t: rel && d.chance(0.8) ? d.pick(rel.t) : d.pick(u.t) });
    }
  }
  return out;
}

const listOf = (E, mask, base, words) => { const out = new Uint16Array(words * 32); return [...out.subarray(0, E.rowsIn(mask, base, words, out))]; };

function battery(E, B, { rounds = 14, sample = SAMPLE } = {}) {
  const bad = [], must = (c, m) => { if (!c) bad.push(m); };
  const same = (a, b, m) => must(a.length === b.length && a.every((x, i) => x === b[i]), m);
  sample.forEach(([seed, n]) => {
    const world = worldOf(E, seed, n), { S, cells, u } = world, d = drawer(seed * 977 + 5);
    must(S.n === n && S.words === Math.ceil(n / 32), "size");
    for (const c of S.cols) {
      const col = cells[c.k];
      if (!col) { must(!c.open && c.n === 0 && c.missing === n, c.k + " is absent and yet open"); continue; }
      const held = col.filter((v) => v !== null);
      must(c.n === held.length && c.missing === n - held.length && c.open === held.length > 0, c.k + " count of names with a value");
      must(col.every((v, i) => (v === null ? Number.isNaN(c.cells[i]) && c.bin[i] === E.ABSENT && Number.isNaN(c.rank[i]) : c.cells[i] === v)), c.k + " cells");
      if (!held.length) continue;
      const look = Array.from({ length: Math.min(12, n) }, () => d.int(n));
      must(look.every((i) => col[i] === null || Math.abs(c.rank[i] - shareAtOrBelow(col, col[i])) < 1e-6), c.k + " percentile is the share of names at or below");
      must(look.every((i) => col[i] === null || c.pc[i] === Math.round(100 * shareAtOrBelow(col, col[i]))), c.k + " whole percentile");
      const { axis } = c, starts = [...axis.starts];
      must(axis.count === starts.length - 1 && axis.count >= 1 && axis.count <= B.BIN_MAX && starts.every((s, i) => i === 0 || s > starts[i - 1]), c.k + " bins ascend");
      const home = (v) => { let b = 0; while (b < axis.count - 1 && v >= starts[b + 1]) b++; return b; };
      must(col.every((v, i) => v === null || c.bin[i] === home(v)), c.k + " bin of a value");
      must([...c.all].reduce((a, b) => a + b, 0) === held.length && [...c.all].every((v, b) => v === held.filter((x) => home(x) === b).length), c.k + " histogram of all names");
      must(c.peak === Math.max(...c.all), c.k + " peak");
      const sample = [...held].sort((a, b) => a - b);
      must(sample.every((v, i) => i === 0 || B.placeOf(axis, v) >= B.placeOf(axis, sample[i - 1])), c.k + " place rises with the value");
      must(sample.every((v) => { const p = B.placeOf(axis, v), b = home(v); return p >= b / axis.count - 1e-9 && p <= (b + 1) / axis.count + 1e-9; }), c.k + " place lies in its own bin");
      must(starts.slice(1, -1).every((s, i) => Math.abs(B.placeOf(axis, s - 0.5) - (i + 1) / axis.count) < 1e-9), c.k + " a limit stands between two whole cells");
      must(sample.every((v) => Math.abs(B.cellAt(axis, B.placeOf(axis, v)) - v) < 1e-3 * Math.max(1, Math.abs(v))), c.k + " place and value invert");
      if (c.m.shape === "sym") {
        const widths = starts.slice(1).map((s, i) => s - starts[i]), mid = starts.indexOf(0);
        must(mid >= 0, c.k + " zero is the start of a bin");
        const zeros = held.filter((v) => v === 0).length / held.length, own = widths[mid] === 1 && zeros >= B.ZERO_SHARE;
        must(zeros < B.ZERO_SHARE || held.every((v) => v === 0) || own, c.k + " zero has its own bin when it is common");
        const up = widths.slice(mid + (own ? 1 : 0)), down = widths.slice(0, mid).reverse();
        must([up, down].every((w) => w.every((x, i) => i === 0 || x >= w[i - 1])), c.k + " bins never narrow away from zero");
      }
      const ticks = B.ticksOf(axis, c.m);
      must(ticks.every((t, i) => Math.abs(t.p - B.placeOf(axis, t.c)) < 1e-9 && (i === 0 || t.c > ticks[i - 1].c)), c.k + " ticks stand where their value is");
      must(c.m.ticks || ticks.every((t, i) => i === 0 || t.p - ticks[i - 1].p > 0.249), c.k + " ticks keep their distance");
      for (const p of [0.1, 0.37, 0.5, 0.81]) {
        const step = B.stepAt(axis, p, 160), lo = B.snapAt(axis, p, 160, "lo"), hi = B.snapAt(axis, p, 160, "hi");
        must(/^[125]0*$/.test(String(step)) && lo % step === 0 && hi % step === 0, c.k + " a drag lands on a round figure");
        must(Math.abs(B.placeOf(axis, lo) - p) < 0.06 || step === 1, c.k + " a drag lands near the pointer");
      }
    }
    if (world.links) {
      for (let q = 0; q < Math.min(n, 24); q++) {
        const i = d.int(n), t = u.t[i];
        same(E.nearRows(S, world.links, i), [...passes(world, { kind: "near", t })].sort((a, b) => a - b), "names that move with " + t);
        must(world.links.near[i].every(([, r], j, list) => j === 0 || r <= list[j - 1][1]), "the strongest partner is first");
      }
    }
    const run = E.makeRun(S);
    for (let q = 0; q < rounds; q++) {
      const filters = drawFilters(d, world, 5), want = answer(world, filters), text = JSON.stringify(filters);
      E.runScreen(S, filters, run, world.links);
      must(run.n === want.pass.length, "count " + text);
      same(listOf(E, run.pass, 0, S.words), want.pass, "passing names " + text);
      filters.forEach((f, j) => {
        const mine = E.boundsOf ? listOf(E, run.masks, j * S.words, S.words) : [];
        same(mine, [...want.sets[j]].sort((a, b) => a - b), "one filter " + JSON.stringify(f));
        same(listOf(E, run.others, j * S.words, S.words), want.others[j], "every other filter " + text);
        must(run.without[j] === want.others[j].length, "names without this filter " + text);
        must(run.applied[j] === (f.kind === "near" ? Boolean(world.links) : f.kind === "sector" ? true : Boolean(cells[f.k]) && S.cols[TABLE.MEASURE_AT[f.k]].open), "a filter says whether it was applied " + JSON.stringify(f));
      });
      for (const c of S.cols) {
        const j = filters.findIndex((f) => f.k === c.k), rows = j < 0 ? want.pass : want.others[j], col = cells[c.k], base = c.at * E.STRIDE;
        const bins = new Array(E.STRIDE).fill(0);
        for (const i of rows) bins[!col || col[i] === null ? E.ABSENT : c.bin[i]]++;
        if (!bins.every((v, b) => run.counts[base + b] === v)) { bad.push(c.k + " histogram under every other filter " + text); break; }
      }
      const sj = filters.findIndex((f) => f.kind === "sector"), rows = sj < 0 ? want.pass : want.others[sj];
      must(SECTOR_NAMES.every((s) => { const at = S.sectors.indexOf(s), own = u.sectors.indexOf(s); return at < 0 || run.sectors[at] === rows.filter((i) => u.sec[i] === own).length; }), "sector counts " + text);
      if (n > 1) {
        const i = d.int(n);
        same(E.failing(S, run, i), filters.map((_, j) => j).filter((j) => !want.sets[j].has(i)), "the filters a name fails " + text);
        must(E.holds(run.pass, i) === want.pass.includes(i), "holds");
      }
      const keys = Array.from({ length: d.int(4) }, () => ({ k: d.pick([...Object.keys(cells), "t", "sec"]), d: d.chance(0.5) ? 1 : -1 }));
      const order = E.orderOf(S, keys), told = Array.from({ length: n }, (_, i) => i).sort((a, b) => compareBy(world, keys, a, b));
      same([...order], told, "order " + JSON.stringify(keys));
      same([...E.rowsOf(order, run.pass)], told.filter((i) => want.pass.includes(i)), "passing names in order " + JSON.stringify(keys));
    }
    const all = Uint16Array.from({ length: n }, (_, i) => i), some = all.filter(() => d.chance(0.3)), shape = E.profileOf(S, some);
    for (const c of S.cols) {
      const col = cells[c.k], p = shape[c.at];
      if (!col || !c.open) { must(p === null, c.k + " profile of an absent measure"); continue; }
      const held = [...some].filter((i) => col[i] !== null);
      must(p.n === held.length, c.k + " profile count");
      if (!held.length) { must(p.median === null && p.z === null, c.k + " profile of nobody"); continue; }
      const pcs = held.map((i) => Math.round(100 * shareAtOrBelow(col, col[i]))).sort((a, b) => a - b);
      must(p.median === pcs[Math.ceil(pcs.length / 2) - 1], c.k + " median percentile");
      must(E.middleOf(c, some, some.length, p) === held.map((i) => col[i]).sort((a, b) => a - b)[Math.ceil(held.length / 2) - 1], c.k + " median value");
      const values = col.filter((v) => v !== null), N = values.length;
      const mid = (v) => values.filter((x) => x < v).length + (values.filter((x) => x === v).length + 1) / 2, mean = (N + 1) / 2;
      const spread = values.reduce((a, v) => a + (mid(v) - mean) ** 2, 0) / N, k = held.length;
      const z = N > k && spread > 0 ? (held.reduce((a, i) => a + mid(col[i]), 0) / k - mean) / Math.sqrt((spread / k) * ((N - k) / (N - 1))) : 0;
      must(Math.abs(p.z - z) < 1e-3 * Math.max(1, Math.abs(z)), c.k + " distance of the set from all names");
    }
  });
  return bad;
}

eq(battery(ENGINE, BINS), [], "the engine agrees with the definitions on every seeded universe");

{
  const u = universeOf(3, 40, { drop: ["adx"] }), odd = { ...u, units: { ...u.units, vrp: ["points", 10] } };
  const S = ENGINE.openScreen(odd), c = ENGINE.columnOf(S, "vrp");
  ok(!c.open && c.missing === 40, "a column whose unit is not the one the measure states is not read");
  const run = ENGINE.runScreen(S, [{ kind: "range", k: "vrp", lo: 5, hi: null, loOpen: true, hiOpen: false }, { kind: "range", k: "ivp", lo: null, hi: 50, loOpen: false, hiOpen: true }]);
  eq([...run.applied], [false, true], "a filter on an absent measure is not applied, and says so");
  ok(run.n === passes({ u, cells: truthOf(u), rel: null }, { kind: "range", k: "ivp", lo: null, hi: 50, loOpen: false, hiOpen: true }).size, "the other filters still count");
  ok(ENGINE.columnOf(S, "nothing") === null && TABLE.measureOf("constructor") === null, "an unknown measure is null");
  ok(ENGINE.openScreen(null) === null && ENGINE.openScreen({ t: [] }) === null && ENGINE.openScreen({ status: "pending" }) === null, "no universe, no screen");
  ok(ENGINE.linkScreen(S, null) === null && ENGINE.linkScreen(S, { status: "pending" }) === null, "no relations, no links");
}

{
  const u = universeOf(5, 60, { gaps: 0 });
  u.cols.ivp = u.t.map((_, i) => i);
  const S = ENGINE.openScreen(u), at = (f) => ENGINE.runScreen(S, [{ kind: "range", k: "ivp", lo: null, hi: null, loOpen: false, hiOpen: false, ...f }]).n;
  eq([at({ hi: 20, hiOpen: true }), at({ hi: 20 }), at({ lo: 20, loOpen: true }), at({ lo: 20 }), at({ lo: 20, hi: 20 }), at({ lo: 20.5 }), at({ hi: 20.5, hiOpen: true })], [20, 21, 39, 40, 1, 39, 21], "strict and inclusive limits, on and off a whole value");
  const top = (o) => ENGINE.runScreen(S, [{ kind: "top", k: "ivp", side: "top", ...o }]).n;
  eq([top({ p: 10 }), top({ p: 1 }), top({ p: 100 }), top({ n: 7 }), top({ n: 900 })], [6, 1, 60, 7, 60], "a tenth of sixty names is six, a hundredth is one");
  u.cols.ivp = u.t.map((_, i) => (i < 9 ? 90 : i % 50));
  eq(ENGINE.runScreen(ENGINE.openScreen(u), [{ kind: "top", k: "ivp", side: "top", p: 10 }]).n, 9, "names tied with the last one in are in");
}

{
  const keys = UNIVERSE_COLUMNS.map((c) => c.key), used = new Set(TABLE.MEASURES.flatMap((m) => m.from || [m.k]));
  eq(keys.filter((k) => !used.has(k)).sort(), ["charm", "gexRatio", "iv30p", "vrpPost"], "every stored column is offered, but the four without a unit, a definition or a use of their own");
  for (const m of TABLE.MEASURES.filter((x) => !x.from)) {
    const c = UNIVERSE_COLUMNS.find((x) => x.key === m.k);
    ok(c && c.unit === TABLE.KINDS[m.kind].stored, m.k + " states the unit it is stored in");
    ok(m.k === "sig" || Math.abs(m.per / (c.scale * TABLE.KINDS[m.kind].base) - 1) < 1e-9, m.k + " prints every digit it compares");
  }
  ok(new Set(TABLE.MEASURES.map((m) => m.label)).size === TABLE.MEASURES.length && TABLE.MEASURES.every((m) => !/[,;]/.test(m.label)), "labels are distinct and hold no separator");
  ok(TABLE.SCREEN_GROUPS.every(([g]) => TABLE.MEASURES.some((m) => m.g === g)) && TABLE.MEASURES.every((m) => TABLE.SCREEN_GROUPS.some(([g]) => g === m.g)), "every measure has a group and every group a measure");
}

{
  const d = drawer(41), u = universeOf(43, 800, { gaps: 0 }), S = ENGINE.openScreen(u), z = [];
  for (let q = 0; q < 160; q++) {
    const rows = Uint16Array.from({ length: 800 }, (_, i) => i).filter(() => d.chance(0.12));
    for (const p of ENGINE.profileOf(S, rows)) if (p) z.push(p.z);
  }
  const mean = z.reduce((a, b) => a + b, 0) / z.length, sd = Math.sqrt(z.reduce((a, b) => a + (b - mean) ** 2, 0) / z.length);
  ok(Math.abs(mean) < 0.05 && sd > 0.94 && sd < 1.06, `sets drawn at random are no distance from the rest: mean ${mean.toFixed(3)}, deviation ${sd.toFixed(3)}`);
}

const PLANTS = [
  ["a strict lower limit lets the limit in", { "flows-screen.js": [["f.loOpen ? Math.floor(lo + EPS) + 1 : Math.ceil(lo - EPS)", "Math.ceil(lo - EPS)"]] }],
  ["a strict upper limit lets the limit in", { "flows-screen.js": [["f.hiOpen ? Math.ceil(hi - EPS) - 1 : Math.floor(hi + EPS)", "Math.floor(hi + EPS)"]] }],
  ["a name with no value counts as zero", { "flows-screen.js": [["  const n = u.t.length, out = new Float32Array(n).fill(NaN);", "  const n = u.t.length, out = new Float32Array(n);"]] }],
  ["the percentile leaves the name's equals out", { "flows-screen.js": [["rank[i] = b / count;", "rank[i] = a / count;"]] }],
  ["the top tenth is one name short", { "flows-screen.js": [["lo: c.sorted[c.n - take]", "lo: c.sorted[Math.min(c.n - 1, c.n - take + 1)]"]] }],
  ["the bottom tenth is one name long", { "flows-screen.js": [["hi: c.sorted[take - 1]", "hi: c.sorted[Math.min(c.n - 1, take)]"]] }],
  ["a tenth is rounded down", { "flows-screen.js": [["Math.ceil((f.p / 100) * c.n - 1e-9)", "Math.floor((f.p / 100) * c.n)"]] }],
  ["every other filter includes the filter itself", { "flows-screen.js": [["others[j * W + w] = a & below[(j + 1) * W + w];", "others[j * W + w] = a & below[(j + 1) * W + w] & masks[j * W + w];"]] }],
  ["a filtered measure shows the final set", { "flows-screen.js": [["countColumn(S.cols[MEASURE_AT[f.k]], spare, k, run.counts);", "countColumn(S.cols[MEASURE_AT[f.k]], rows, run.n, run.counts);"]] }],
  ["the sector counts obey the sector filter", { "flows-screen.js": [["if (j === sectorAt) countSectors(S, spare, k, run.sectors);", "if (j === sectorAt) countSectors(S, rows, run.n, run.sectors);"]] }],
  ["excluding a sector drops names with none", { "flows-screen.js": [["if ((set[sec[i]] === 1) === Boolean(f.in))", "if (sec[i] !== NO_SECTOR && (set[sec[i]] === 1) === Boolean(f.in))"]] }],
  ["names with no value lead a descending sort", { "flows-screen.js": [["if (gone !== (y !== y)) return gone ? 1 : -1;", "if (gone !== (y !== y)) return (gone ? 1 : -1) * d;"]] }],
  ["equal names lose their order", { "flows-screen.js": [["    return a - b;\n  });\n}\n\nexport function rowsOf", "    return b - a;\n  });\n}\n\nexport function rowsOf"]] }],
  ["the second sort key is ignored", { "flows-screen.js": [["for (const [v, d] of keys) {", "for (const [v, d] of keys.slice(0, 1)) {"]] }],
  ["a partner counts one way only", { "flows-screen.js": [["      pairs[j].set(i, list[q + 1] / 100);\n", ""]] }],
  ["names in no group are one group", { "flows-screen.js": [["if (g >= 0) for (let j = 0;", "for (let j = 0;"]] }],
  ["the move is a simple return", { "flows-screen.js": [["zd: (chg, sig) => (sig > 0 && chg > -1 ? Math.log1p(chg) / sig : NaN)", "zd: (chg, sig) => (sig > 0 && chg > -1 ? chg / sig : NaN)"]] }],
  ["the size of a move keeps its sign", { "flows-screen.js": [["Math.abs(Math.log1p(chg)) / sig", "Math.log1p(chg) / sig"]] }],
  ["a year has 365 sessions", { "flows-screen-measures.js": [["export const YEAR = 252;", "export const YEAR = 365;"]] }],
  ["an unknown unit is read anyway", { "flows-screen.js": [["(unit === undefined || at[0] === unit)", "true"]] }, "unit"],
  ["a bin owns the first value of the next", { "flows-screen-bins.js": [["  if (c < starts[1]) return 0;", "  if (c <= starts[1]) return 0;"]] }],
  ["a limit stands on a value", { "flows-screen-bins.js": [["edge[i] = starts[i] - 0.5;", "edge[i] = starts[i];"]] }],
  ["zero shares a bin with small gains when common", { "flows-screen-bins.js": [["const own = zeros / sorted.length >= ZERO_SHARE;", "const own = false;"]] }],
  ["bins narrow away from zero", { "flows-screen-bins.js": [["w = Math.max(w, Math.round(scale * (Math.sinh((i + 1) * step) - Math.sinh(i * step))));", "w = Math.max(1, Math.round((scale * step) / (1 + i * 0.1)));"]] }],
  ["a tick is drawn off its value", { "flows-screen-bins.js": [["out.push({ c, p });\n  };", "out.push({ c, p: Math.min(1, p + 0.01) });\n  };"]] }],
  ["a drag lands on ragged figures", { "flows-screen-bins.js": [["return Math.round(c / step) * step + 0;", "return Math.round(c + 0.37 * step) + 0;"]] }],
  ["the set's distance ignores that it is part of the whole", { "flows-screen.js": [["Math.sqrt((c.var / n) * ((c.n - n) / (c.n - 1)))", "Math.sqrt(c.var / n)"]] }],
  ["the median percentile is the upper middle", { "flows-screen.js": [["while (run * 2 < n) run += seen[++at];", "while (run * 2 <= n && at < 100) run += seen[++at];"]] }],
  ["the median value is the next one up", { "flows-screen.js": [["let nth = (n + 1) >> 1;", "let nth = (n >> 1) + 1;"]] }],
  ["the median value forgets the names below its percentile", { "flows-screen.js": [["if (p < median) nth--; else if", "if"]] }],
  ["a run forgets that a filter was not applied", { "flows-screen.js": [["  for (let w = 0; w < words; w++) out[base + w] = full[w];\n  return false;\n}", "  for (let w = 0; w < words; w++) out[base + w] = full[w];\n  return true;\n}"]] }],
  ["the last word of names is cut", { "flows-screen.js": [["for (let w = 0, i = 0; i < n; w++) {", "for (let w = 0, i = 0; i + 1 < n; w++) {"]] }],
];

for (const [name, plants, only] of PLANTS) {
  let bad;
  try {
    const E = await loadScreen("flows-screen.js", plants), B = plants["flows-screen-bins.js"] ? await loadScreen("flows-screen-bins.js", { "flows-screen-bins.js": plants["flows-screen-bins.js"] }) : BINS;
    if (only === "unit") {
      const u = universeOf(3, 40), S = E.openScreen({ ...u, units: { ...u.units, vrp: ["points", 10] } });
      bad = E.columnOf(S, "vrp").open ? ["read"] : [];
    } else bad = battery(E, B, { rounds: 10, sample: SHORT });
  } catch (e) { bad = ["threw: " + String(e.message).slice(0, 90)]; if (/did not apply|does not reach/.test(e.message)) throw e; }
  if (process.env.SHOW_PLANTS) console.log(name.padEnd(58), bad.length, "|", (bad[0] || "SURVIVED").slice(0, 110));
  ok(bad.length > 0 && !/^threw/.test(bad[0]), `a planted wrong build ${bad.length ? "crashed" : "survived"}: ${name} ${bad[0] || ""}`);
}

const u = universeOf(99, 850), S = ENGINE.openScreen(u), links = ENGINE.linkScreen(S, relationsOf(99, u)), run = ENGINE.makeRun(S);
const drag = (i) => [{ kind: "range", k: "ivp", lo: i % 60, hi: (i % 60) + 30, loOpen: false, hiOpen: false }, { kind: "range", k: "ed", lo: 21, hi: null, loOpen: true, hiOpen: false },
  { kind: "sector", in: ["Technology", "Energy", "Healthcare", "Industrials"] }, { kind: "top", k: "vrp", side: "top", p: 60 }];
let tick = 0;
const step = () => { ENGINE.runScreen(S, drag(tick++), run, links); const shape = ENGINE.profileOf(S, run.rows, run.n); for (const c of S.cols) if (shape[c.at] && shape[c.at].n) ENGINE.middleOf(c, run.rows, run.n, shape[c.at]); };
const took = compare(step, { windows: 24, perWindow: 40, warmup: 300 });
assertBudget(took, { median: 0.1, worst: 0.3 }, "a brush step");
checks++;
const t0 = cpuNow();
for (let i = 0; i < 20; i++) ENGINE.openScreen(u);
const open = (cpuNow() - t0) / 20;

console.log(`✓ flows-screen: ${checks} assertions, ${PLANTS.length} planted wrong builds each failed; a brush step over ${u.n} names and ${S.cols.length} measures, every histogram, the set's profile and its medians included, took ${took.subject.median.toFixed(3)} ms of ${CPU_CLOCK} at the median (${took.subject.p95.toFixed(3)} at the 95th percentile), ${took.ratio.median.toFixed(4)} of the reference; opening the universe took ${open.toFixed(1)} ms`);
