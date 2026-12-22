import assert from "node:assert/strict";
import { loadScreen } from "./lib/screen-variant.mjs";
import { universeOf, relationsOf, extrasOf, nightBefore, drawer, SECTOR_NAMES, EXTRA_UNITS } from "./lib/screen-world.mjs";
import { truthOf, answer, passes, compareBy, placeIn, medianOf, joinedBy, changed, nearly } from "./lib/screen-oracle.mjs";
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
  const base = universeOf(seed, n, seed % 3 === 0 ? { drop: ["adx", "charm"], gaps: 0.08 } : {}), rel = seed % 4 === 1 ? null : relationsOf(seed, base), x = seed % 5 === 1 ? null : extrasOf(seed, base);
  const u = joinedBy(base, x), first = E.openScreen(base), S = x ? E.extendScreen(first, E.joinUniverse(base, x)) : first;
  return { u, base, x, rel, cells: truthOf(u), S, links: rel ? E.linkScreen(S, rel) : null };
}

function drawFilters(d, world, most) {
  const { cells, u, rel } = world, keys = Object.keys(cells), out = [], used = new Set(), count = d.int(most + 1);
  if (count && d.chance(0.25)) { used.add("ed"); out.push({ kind: "range", k: "ed", lo: 5 + d.int(40), hi: null, loOpen: true, hiOpen: false }); }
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
      must(look.every((i) => col[i] === null || Math.abs(c.rank[i] - placeIn(col, col[i])) < 1e-6), c.k + " percentile counts the names below and half of the equals");
      must(look.every((i) => col[i] === null || Math.abs((100 * (c.mid[i] - 0.5)) / c.n - 100 * placeIn(col, col[i])) < 1e-9), c.k + " place from its middle rank");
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
        must(E.aloneIn(S, run, j) === want.sets[j].size, "names that pass one filter alone " + JSON.stringify(f));
        if (f.k && cells[f.k]) must(E.valueless(S, run, j, f.k) === want.others[j].filter((i) => cells[f.k][i] === null && !want.sets[j].has(i)).length, "names with no value that pass the rest " + text);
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
      const tell = (list) => list.map((x) => [x.i, x.j, x.between].join());
      same(tell(E.nearlyIn(S, run, filters, order)), tell(nearly(world, filters, keys)), `names one filter short, nearest first ${text} ${JSON.stringify(keys)}`);
    }
    const all = Uint16Array.from({ length: n }, (_, i) => i), some = all.filter(() => d.chance(0.3)), mask = new Uint32Array(S.words), shape = (some.forEach((i) => { mask[i >> 5] |= 1 << (i & 31); }), E.profileOf(S, mask, some));
    for (const c of S.cols) {
      const col = cells[c.k], p = shape[c.at];
      if (!col || !c.open) { must(p === null, c.k + " profile of an absent measure"); continue; }
      const held = [...some].filter((i) => col[i] !== null);
      must(p.n === held.length, c.k + " profile count");
      if (!held.length) { must(p.median === null && p.z === null, c.k + " profile of nobody"); continue; }
      const usual = medianOf(held.map((i) => col[i]));
      must(p.value === usual, c.k + " the middle of an even set is the mean of its two middle values");
      must(Math.abs(p.median - 100 * placeIn(col, usual)) < 1e-6, c.k + " the middle stands where its value stands");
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
  const keys = UNIVERSE_COLUMNS.map((c) => c.key), used = new Set(TABLE.MEASURES.filter((m) => !m.late).flatMap((m) => m.from || [m.k]));
  eq(keys.filter((k) => !used.has(k)).sort(), ["charm", "gexRatio", "iv30p", "vrpPost"], "every stored column is offered, but the four without a unit, a definition or a use of their own");
  ok(TABLE.MEASURES.filter((m) => m.late).map((m) => m.k).join() === Object.keys(EXTRA_UNITS).join(), "the measures that arrive after the first paint are those of the second table");
  for (const m of TABLE.MEASURES.filter((x) => !x.from && !x.late)) {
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
    const mask = new Uint32Array(S.words);
    for (const i of rows) mask[i >> 5] |= 1 << (i & 31);
    for (const p of ENGINE.profileOf(S, mask, rows)) if (p) z.push(p.z);
  }
  const mean = z.reduce((a, b) => a + b, 0) / z.length, sd = Math.sqrt(z.reduce((a, b) => a + (b - mean) ** 2, 0) / z.length);
  ok(Math.abs(mean) < 0.05 && sd > 0.94 && sd < 1.06, `sets drawn at random are no distance from the rest: mean ${mean.toFixed(3)}, deviation ${sd.toFixed(3)}`);
}

const SET = (list) => [...list].sort();

function nights(E, seeds = [3, 8, 14, 21, 33]) {
  const bad = [], must = (c, m) => { if (!c) bad.push(m); };
  for (const seed of seeds) {
    const u = universeOf(seed, 180, { gaps: 0.06 }), w = nightBefore(seed, u, seed % 7 === 0 ? {} : { moved: 0.15 }), d = drawer(seed + 900);
    const now = { u, rel: null, cells: truthOf(u) }, was = { u: w, rel: null, cells: truthOf(w) }, A = E.openScreen(u), B = E.openScreen(w);
    let blind = 0, both = 0;
    for (let q = 0; q < 24; q++) {
      const filters = drawFilters(d, now, 4), want = changed(now, was, filters), got = E.compareScreens(A, B, filters), text = JSON.stringify(filters);
      must(got.why === want.why, "why two nights cannot be compared " + text);
      if (want.why) continue;
      for (const k of ["came", "left", "blind"]) must(JSON.stringify(SET(got[k])) === JSON.stringify(SET(want[k])), k + " " + text);
      blind += want.blind.length;
      both += want.came.length && want.left.length ? 1 : 0;
    }
    must(blind > 0 && both > 0, "the worlds hold names that came, names that left and names that cannot be told");
  }
  return bad;
}

function running(E, seeds = [5, 6, 12]) {
  const bad = [], must = (c, m) => { if (!c) bad.push(m); };
  for (const seed of seeds) {
    const u = universeOf(seed, 90, { gaps: 0.05 }), d = drawer(seed + 70), quotes = new Map(u.t.filter(() => d.chance(0.4)).map((t) => [t, { px: Math.round(1000 * (1 + 90 * d.u())) / 100, chg: d.chance(0.1) ? null : Math.round(1e4 * 0.05 * d.t3()) / 1e4 }]));
    quotes.set("SYZ999", { px: 9, chg: 0 });
    const gone = 1 + (seed % 2), live = E.liveUniverse(u, quotes, gone), S = E.openScreen(live);
    must(live.n === quotes.size - 1 && live.t.every((t) => quotes.has(t)) && live.t.length === live.n && live.sec.length === live.n, "only names with a live quote are asked");
    live.t.forEach((t, j) => {
      const i = u.t.indexOf(t), q = quotes.get(t), ed = u.cols.ed[i], rd = u.cols.rd[i], cell = (k) => E.columnOf(S, k).cells[j];
      if (!q) return;
      must(cell("px") === Math.round(q.px * 100), "the live price " + t);
      must(q.chg === null ? Number.isNaN(cell("chg")) && Number.isNaN(cell("zd")) : cell("chg") === Math.round(q.chg * 1e4) + 0, "the live change " + t);
      if (q.chg !== null && u.cols.sig[i] !== null) must(Math.abs(cell("zd") - (100 * Math.log(1 + q.chg)) / (u.cols.sig[i] / u.units.sig[1])) <= 0.51, "the live move in typical days " + t);
      must(live.cols.ed[j] === (ed === null || ed < gone ? null : ed - gone), "sessions to the next report shrink by the sessions passed " + t);
      must(live.cols.rd[j] === (ed !== null && ed < gone ? gone - ed : rd === null ? null : rd + gone), "sessions since the last report grow by them " + t);
      must(["ivp", "vrp", "mcap"].every((k) => live.cols[k][j] === u.cols[k][i]), "nightly measures stay the night's " + t);
    });
    must(E.liveUniverse(u, new Map(), 1) === null, "no quote, no live screen");
    const still = E.liveUniverse(u, quotes, 0);
    must(still.cols.ed.every((v, j) => v === u.cols.ed[u.t.indexOf(still.t[j])]), "no session passed, no report moved");
  }
  const u = universeOf(3, 20), x = extrasOf(3, u);
  must(E.joinUniverse(u, { ...x, sessionDate: "2026-08-21" }) === null && E.joinUniverse(u, null) === null && E.joinUniverse(u, { status: "pending" }) === null, "a second table of another night is not joined");
  return bad;
}

eq(nights(ENGINE), [], "who came and who left is told from both nights");
eq(running(ENGINE), [], "a live screen asks the live names alone");

const PLANTS = [
  ["a name with no value yesterday is said to have come", { "flows-screen.js": [["if (here && j !== undefined && silent(was, b, j)) blind.push(t);\n    else if (here)", "if (here)"]] }, "nights"],
  ["a name with no value tonight is said to have left", { "flows-screen.js": [["else if (silent(now, a, i)) blind.push(t);\n    else left.push(t);", "else left.push(t);"]] }, "nights"],
  ["names that left the universe are forgotten", { "flows-screen.js": [["  for (let j = 0; j < was.n; j++) if (!now.at.has(was.t[j]) && holds(b.pass, j)) left.push(was.t[j]);\n", ""]] }, "nights"],
  ["two nights are matched by row", { "flows-screen.js": [["const t = now.t[i], j = was.at.get(t),", "const t = now.t[i], j = i < was.n ? i : undefined,"]] }, "nights"],
  ["the live screen asks every name", { "flows-screen.js": [["return Boolean(q) && q.px > 0; });", "return true || q; });"], ["const v = get(quotes.get(x));", "const v = get(quotes.get(x) || { px: NaN, chg: NaN });"]] }, "running"],
  ["the live screen keeps the close's change", { "flows-screen.js": [["  told(\"chg\", (q) => q.chg);\n", ""]] }, "running"],
  ["reports do not move with the sessions", { "flows-screen.js": [["if (elapsed > 0 && cols.ed && cols.rd)", "if (false)"]] }, "running"],
  ["a second table of another night is joined", { "flows-screen.js": [["x.sessionDate !== u.sessionDate || ", ""]] }, "running"],
  ["a strict lower limit lets the limit in", { "flows-screen.js": [["f.loOpen ? Math.floor(lo + EPS) + 1 : Math.ceil(lo - EPS)", "Math.ceil(lo - EPS)"]] }],
  ["a strict upper limit lets the limit in", { "flows-screen.js": [["f.hiOpen ? Math.ceil(hi - EPS) - 1 : Math.floor(hi + EPS)", "Math.floor(hi + EPS)"]] }],
  ["a name with no value counts as zero", { "flows-screen.js": [["  const n = u.t.length, out = new Float32Array(n).fill(NaN);", "  const n = u.t.length, out = new Float32Array(n);"]] }],
  ["the percentile leaves the name's equals out", { "flows-screen.js": [["const at = (middle - 0.5) / count;", "const at = a / count;"]] }],
  ["the percentile counts every equal as below", { "flows-screen.js": [["const at = (middle - 0.5) / count;", "const at = b / count;"]] }],
  ["names with no next date fail no report within", { "flows-screen.js": [["    if (unreported(f)) fillUndated(S, out, base);\n", ""]] }],
  ["a report of a year ago counts as a report behind", { "flows-screen.js": [["last[i] <= UNDATED_SESSIONS", "last[i] >= 0"]] }],
  ["every partner is close", { "flows-screen.js": [["links.near[i].slice(0, CLOSEST)", "links.near[i]"]] }],
  ["the second table is read by position", { "flows-screen.js": [["at = u.t.map((t) => (row.has(t) ? row.get(t) : -1));", "at = u.t.map((t, i) => (i < x.t.length ? i : -1));"]] }],
  ["names with no value are counted among those that pass elsewhere", { "flows-screen.js": [["bits(run.others[j * W + w] & ~run.masks[j * W + w] & ~has[w])", "bits(~run.masks[j * W + w] & ~has[w] & S.full[w])"]] }],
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
  ["the median of an even set is the lower of its two middles", { "flows-screen.js": [["return { n, value: (first + c.sorted[j]) / 2 };", "return { n, value: first };"]] }],
  ["the median of an even set is the upper of its two middles", { "flows-screen.js": [["return { n, value: (first + c.sorted[j]) / 2 };", "return { n, value: c.sorted[j] };"]] }],
  ["the middle stands one name too high", { "flows-screen.js": [["(100 * (below(c.sorted, v) + upTo(c.sorted, v))) / (2 * c.n)", "(100 * upTo(c.sorted, v)) / c.n"]] }],
  ["a run forgets that a filter was not applied", { "flows-screen.js": [["  for (let w = 0; w < words; w++) out[base + w] = full[w];\n  return false;\n}", "  for (let w = 0; w < words; w++) out[base + w] = full[w];\n  return true;\n}"]] }],
  ["a name with no value is one filter short", { "flows-screen.js": [["if (v !== v || (v >= b.lo && v <= b.hi)) continue;", "if (v >= b.lo && v <= b.hi) continue;"]] }],
  ["a name that fails two filters is one filter short", { "flows-screen.js": [["k = rowsIn(run.others, j * W, W, run.spare);", "k = rowsIn(S.full, 0, W, run.spare);"]] }],
  ["the distance to a limit is in the measure's own units", { "flows-screen.js": [["far = (between + (last - first) / 2) / c.n;", "far = (v < b.lo ? b.lo - v : v - b.hi) / 1e4;"]] }],
  ["names of the same value stand between it and the limit", { "flows-screen.js": [["low - last : first - high", "low - first : first - high"]] }],
  ["names of the same value stand between it and an upper limit", { "flows-screen.js": [["low - last : first - high", "low - last : last - high"]] }],
  ["a crowd at one value is nearly in", { "flows-screen.js": [["(between + (last - first) / 2) / c.n", "between / c.n"]] }],
  ["a name far from the limit is nearly in", { "flows-screen.js": [["run.n ? NEAR_SHARE : 1", "run.n ? 2 * NEAR_SHARE : 1"]] }],
  ["when no name passes only the close ones are told", { "flows-screen.js": [["run.n ? NEAR_SHARE : 1", "NEAR_SHARE"]] }],
  ["names equally near lose the list's order", { "flows-screen.js": [["a.far - b.far || stands[a.i] - stands[b.i]", "a.far - b.far || a.i - b.i"]] }],
  ["the last word of names is cut", { "flows-screen.js": [["for (let w = 0, i = 0; i < n; w++) {", "for (let w = 0, i = 0; i + 1 < n; w++) {"]] }],
];

for (const [name, plants, only] of PLANTS) {
  let bad;
  try {
    const E = await loadScreen("flows-screen.js", plants), B = plants["flows-screen-bins.js"] ? await loadScreen("flows-screen-bins.js", { "flows-screen-bins.js": plants["flows-screen-bins.js"] }) : BINS;
    if (only === "unit") {
      const u = universeOf(3, 40), S = E.openScreen({ ...u, units: { ...u.units, vrp: ["points", 10] } });
      bad = E.columnOf(S, "vrp").open ? ["read"] : [];
    } else if (only === "nights") bad = nights(E, [3, 8]);
    else if (only === "running") bad = running(E, [5, 6]);
    else bad = battery(E, B, { rounds: 10, sample: SHORT });
  } catch (e) { bad = ["threw: " + String(e.message).slice(0, 90)]; if (/did not apply|does not reach/.test(e.message)) throw e; }
  if (process.env.SHOW_PLANTS) console.log(name.padEnd(58), bad.length, "|", (bad[0] || "SURVIVED").slice(0, 110));
  ok(bad.length > 0 && !/^threw/.test(bad[0]), `a planted wrong build ${bad.length ? "crashed" : "survived"}: ${name} ${bad[0] || ""}`);
}

const wide = universeOf(99, 850), u = joinedBy(wide, extrasOf(99, wide)), S = ENGINE.openScreen(u), links = ENGINE.linkScreen(S, relationsOf(99, u)), run = ENGINE.makeRun(S);
const drag = (i) => [{ kind: "range", k: "ivp", lo: i % 60, hi: (i % 60) + 30, loOpen: false, hiOpen: false }, { kind: "range", k: "ed", lo: 21, hi: null, loOpen: true, hiOpen: false },
  { kind: "sector", in: ["Technology", "Energy", "Healthcare", "Industrials"] }, { kind: "top", k: "vrp", side: "top", p: 60 }];
let tick = 0;
const step = () => { ENGINE.runScreen(S, drag(tick++), run, links); ENGINE.profileOf(S, run.pass, run.rows, run.n); };
const took = compare(step, { windows: 24, perWindow: 40, warmup: 300 });
assertBudget(took, { median: 0.1, worst: 0.3 }, "a brush step");
checks++;
const t0 = cpuNow();
for (let i = 0; i < 20; i++) ENGINE.openScreen(u);
const open = (cpuNow() - t0) / 20;

console.log(`✓ flows-screen: ${checks} assertions, ${PLANTS.length} planted wrong builds each failed; a brush step over ${u.n} names and ${S.cols.length} measures, every histogram, the set's profile and its medians included, took ${took.subject.median.toFixed(3)} ms of ${CPU_CLOCK} at the median (${took.subject.p95.toFixed(3)} at the 95th percentile), ${took.ratio.median.toFixed(4)} of the reference; opening the universe took ${open.toFixed(1)} ms`);
