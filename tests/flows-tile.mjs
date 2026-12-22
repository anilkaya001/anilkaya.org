import assert from "node:assert/strict";
import * as T from "../shared/flows-tile.js";
import { loadMutated } from "./truth/mutants.mjs";
import { mulberry32 } from "../shared/flows-stats.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

const KINDS = ["list", "series", "map", "text", "figure"];
const SCHROEDER = [1, 1, 2, 6, 22, 90, 394, 1806, 8558, 41586];

function trees(i, j, way) {
  if (j - i === 1) return [i];
  const out = [];
  const grow = (from, parts) => {
    if (from === j) { if (parts.length > 1) out.push({ way, parts }); return; }
    for (let to = from + 1; to <= j; to++) {
      if (from === i && to === j) continue;
      for (const sub of trees(from, to, 1 - way)) grow(to, [...parts, { from, to, sub }]);
    }
  };
  grow(i, []);
  return out;
}

function split(length, gap, weights, least) {
  const n = weights.length, room = length - gap * (n - 1), need = least.reduce((a, v) => a + v, 0);
  if (room < n) return null;
  let share = new Array(n).fill(null);
  if (need >= room) share = least.map((v) => (v / need) * room);
  else {
    let open = weights.map((_, k) => k);
    let left = room;
    while (open.length) {
      const sum = open.reduce((a, k) => a + weights[k], 0);
      const tight = open.filter((k) => (left * weights[k]) / sum < least[k]);
      if (!tight.length) { for (const k of open) share[k] = (left * weights[k]) / sum; break; }
      for (const k of tight) share[k] = least[k];
      left -= tight.reduce((a, k) => a + least[k], 0);
      open = open.filter((k) => !tight.includes(k));
    }
  }
  const edges = share.map((_, k) => (k === n - 1 ? room : Math.round(share.slice(0, k + 1).reduce((a, v) => a + v, 0))));
  const sizes = edges.map((e, k) => e - (k ? edges[k - 1] : 0));
  return sizes.every((v) => v > 0) ? sizes : null;
}

function draw(tree, panes, weights, rect, gap, out) {
  if (typeof tree === "number") { out[tree] = rect; return true; }
  const w = tree.parts.map((p) => weights.slice(p.from, p.to).reduce((a, v) => a + v, 0));
  const dim = tree.way === 0 ? "w" : "h", least = tree.parts.map((p) => Math.max(...panes.slice(p.from, p.to).map((q) => T.TILE_SHAPES[q.shape][dim])));
  const sizes = split(rect[dim], gap, w, least);
  if (!sizes) return false;
  let at = 0;
  for (let k = 0; k < sizes.length; k++) {
    const child = tree.way === 0 ? { x: rect.x + at, y: rect.y, w: sizes[k], h: rect.h } : { x: rect.x, y: rect.y + at, w: rect.w, h: sizes[k] };
    if (!draw(tree.parts[k].sub, panes, weights, child, gap, out)) return false;
    at += sizes[k] + gap;
  }
  return true;
}

function price(panes, weights, rects, box, was) {
  const total = weights.reduce((a, v) => a + v, 0);
  let sum = 0;
  panes.forEach((p, i) => {
    const s = T.TILE_SHAPES[p.shape], r = rects[i], aspect = r.w / r.h;
    if (aspect < s.lo) sum += Math.log(s.lo / aspect) ** 2;
    if (aspect > s.hi) sum += Math.log(aspect / s.hi) ** 2;
    if (r.w < s.w) sum += T.TILE.short * (s.w - r.w) / s.w;
    if (r.h < s.h) sum += T.TILE.short * (s.h - r.h) / s.h;
    const given = (r.w * r.h * total) / (box.w * box.h * weights[i]), least = Math.exp(-T.TILE.thin);
    sum += T.TILE.size * Math.log(given) ** 2;
    if (given < least) sum += T.TILE.starve * Math.log(given / least) ** 2;
    const o = was && was.get(p.id);
    if (o) sum += T.TILE.move * ((r.x - o.x) ** 2 + (r.y - o.y) ** 2 + (r.w - o.w) ** 2 + (r.h - o.h) ** 2) / (box.w * box.w + box.h * box.h);
  });
  return sum;
}

const grown = new Map();
const every = (n) => { if (!grown.has(n)) grown.set(n, n === 1 ? trees(0, 1, 0) : [...trees(0, n, 0), ...trees(0, n, 1)]); return grown.get(n); };

function brute(panes, box, gap, was) {
  const weights = panes.map((p) => Math.min(T.TILE.weightMax, Math.max(T.TILE.weightMin, p.weight || T.TILE_SHAPES[p.shape].weight)));
  let least = Infinity;
  for (const t of every(panes.length)) {
    const out = new Array(panes.length);
    if (draw(t, panes, weights, { x: 0, y: 0, w: box.w, h: box.h }, gap, out)) least = Math.min(least, price(panes, weights, out, box, was));
  }
  return least;
}

const some = (rand, n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, shape: KINDS[Math.floor(rand() * KINDS.length)], ...(rand() < 0.4 ? { weight: 0.5 + 3 * rand() } : {}) }));
const boxOf = (rand) => ({ w: 700 + Math.floor(rand() * 1900), h: 420 + Math.floor(rand() * 980) });
const overlap = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

function whyNotATiling(rects, box, gap) {
  for (const r of rects) if (![r.x, r.y, r.w, r.h].every(Number.isInteger) || r.w < 1 || r.h < 1 || r.x < 0 || r.y < 0 || r.x + r.w > box.w || r.y + r.h > box.h) return "BOX: a pane leaves the box or is not whole pixels";
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    if (overlap(rects[i], rects[j], gap)) return "GAP: two panes stand closer than the gap";
    if (!(rects[i].x + rects[i].w + gap <= rects[j].x || rects[i].y + rects[i].h + gap <= rects[j].y)) return "ORDER: a later pane stands before an earlier one";
  }
  const filled = rects.reduce((a, r) => a + (r.w + gap) * (r.h + gap), 0);
  return filled === (box.w + gap) * (box.h + gap) ? null : "HOLE: the panes and their gaps do not fill the box";
}

function detect(m, { small = 60, large = 2 } = {}) {
  const rand = mulberry32(20261222);
  for (let round = 0; round < small; round++) {
    const n = 1 + (round % 6), panes = some(rand, n), box = boxOf(rand), gap = [0, 8, 12][round % 3];
    let was = null;
    if (round % 4 === 3) was = new Map(m.tile(panes.slice().reverse(), box, { gap }).rects.map((r) => [r.id, r]));
    const got = m.tile(panes, box, { gap, was });
    const bad = whyNotATiling(got.rects, box, gap);
    if (bad) return bad;
    const want = brute(panes, box, gap, was), weights = panes.map(m.weightOf);
    if (Math.abs(price(panes, weights, got.rects, box, was) - got.cost) > 1e-9 * Math.max(1, got.cost)) return "PRICE: the stated cost is not the cost of the drawn panes";
    if (got.cost > want + 1e-7) return `EXACT: ${n} panes cost ${got.cost}, the best is ${want}`;
    if (got.cost < want - 1e-7) return `EXACT: ${n} panes cost less than the best layout there is`;
  }
  for (let round = 0; round < large; round++) {
    const n = 7 + (round % 2), panes = some(rand, n), box = { w: 1880, h: 900 }, got = m.tile(panes, box);
    if (Math.abs(got.cost - brute(panes, box, m.TILE.gap, null)) > 1e-7) return `EXACT: ${n} panes are not laid out at the least cost`;
  }
  const three = [{ id: "a", shape: "list" }, { id: "b", shape: "series" }, { id: "c", shape: "map" }], box = { w: 1880, h: 900 };
  const first = m.tile(three, box), was = new Map(first.rects.map((r) => [r.id, r])), four = [...three, { id: "d", shape: "figure" }];
  const calm = m.tile(four, box, { was }), free = m.tile(four, box);
  const moved = (r) => r.rects.slice(0, 3).reduce((a, q) => a + Math.hypot(q.x - was.get(q.id).x, q.y - was.get(q.id).y, q.w - was.get(q.id).w, q.h - was.get(q.id).h), 0);
  if (moved(calm) > moved(free) + 1e-9) return "CALM: a new pane moves the others more when their places are known";
  const heavy = m.tile(three.map((p) => (p.id === "b" ? { ...p, weight: m.enlarged(m.weightOf(p), 2) } : p)), box);
  const areaOf = (r, id) => { const q = r.rects.find((v) => v.id === id); return q.w * q.h; };
  if (!(areaOf(heavy, "b") > areaOf(first, "b") * 1.15)) return "WEIGHT: an enlarged pane did not grow";
  if (m.beside(first.rects, "a", "right") === null && m.beside(first.rects, "a", "down") === null) return "BESIDE: the first pane has no neighbour";
  return null;
}

for (let n = 1; n <= 7; n++) eq(every(n).length, SCHROEDER[n], `${n} panes have ${SCHROEDER[n]} layouts in the reader's order`);
eq(detect(T, { small: 240, large: 4 }), null, "every layout is the best there is");
{
  const rand = mulberry32(7), box = { w: 1900, h: 940 }, nine = some(rand, 9);
  const got = T.tile(nine, box);
  ok(Math.abs(got.cost - brute(nine, box, T.TILE.gap, null)) < 1e-7, "nine panes: the best of the 41,586 layouts");
  eq(every(9).length, SCHROEDER[9], "nine panes have 41,586 layouts in the reader's order");
  assert.deepEqual(T.tile(nine, box), got); checks++;
  assert.throws(() => T.tile(some(rand, 10), box), /at most 9/); checks++;
  assert.throws(() => T.tile(nine, { w: 1900.5, h: 900 }), /whole pixels/); checks++;
  eq(T.tile([], box).rects.length, 0, "no panes, no rectangles");
  eq(T.tile(some(rand, 9), { w: 40, h: 12 }), null, "a box that cannot hold nine panes and their gaps has no layout");
}
{
  const rand = mulberry32(99);
  let worst = null, short = 0;
  const from = process.threadCpuUsage ? process.threadCpuUsage() : null;
  for (let round = 0; round < 5000; round++) {
    const n = 1 + Math.floor(rand() * 6), panes = some(rand, n), box = { w: 320 + Math.floor(rand() * 2300), h: 260 + Math.floor(rand() * 1200) }, got = T.tile(panes, box);
    if (got === null) { worst = "null"; break; }
    const bad = whyNotATiling(got.rects, box, T.TILE.gap);
    if (bad) { worst = bad; break; }
    if (got.short.length) short++;
  }
  eq(worst, null, "5,000 random boxes and sets are filled without a hole, an overlap or a pane out of order");
  ok(short < 5000, "most of them hold every pane at its least size");
  const cpu = from ? process.threadCpuUsage(from) : null;
  console.log(`  5,000 layouts, ${short} with a pane under its least size${cpu ? `, ${((cpu.user + cpu.system) / 5e6).toFixed(2)} ms of CPU each` : ""}`);
}
{
  const roomy = [{ id: "a", shape: "list" }, { id: "b", shape: "series" }, { id: "c", shape: "series" }, { id: "d", shape: "figure" }, { id: "e", shape: "figure" }, { id: "f", shape: "text" }];
  for (const box of [{ w: 1384, h: 760 }, { w: 1880, h: 940 }, { w: 2500, h: 1300 }]) eq(T.tile(roomy, box).short.length, 0, `six panes stand at their least size or more in ${box.w} by ${box.h}`);
}
{
  const r = [{ id: "a", x: 0, y: 0, w: 100, h: 100 }, { id: "b", x: 112, y: 0, w: 100, h: 60 }, { id: "c", x: 112, y: 72, w: 100, h: 140 }, { id: "d", x: 0, y: 112, w: 100, h: 100 }];
  eq(T.beside(r, "a", "right"), "b", "the neighbour with the longer shared edge");
  eq(T.beside(r, "d", "right"), "c", "the pane beside");
  eq(T.beside(r, "d", "up"), "a", "the pane above");
  eq(T.beside(r, "a", "left"), null, "nothing stands left of the first pane");
  eq(T.beside(r, "z", "left"), null, "an unknown pane has no neighbour");
  assert.deepEqual(T.reordered(["a", "b", "c"], "c", 0), ["c", "a", "b"]); checks++;
  assert.deepEqual(T.reordered(["a", "b", "c"], "a", 9), ["b", "c", "a"]); checks++;
  assert.deepEqual(T.reordered(["a", "b"], "z", 0), ["a", "b"]); checks++;
}
{
  const panes = [{ id: "a", shape: "figure" }, { id: "b", shape: "figure" }, { id: "c", shape: "series" }, { id: "d", shape: "figure" }, { id: "e", shape: "list" }];
  for (const width of [288, 358, 398, 736]) {
    const d = T.deck(panes, width);
    let y = -1;
    for (const r of d.rects) { ok(r.x >= 0 && r.x + r.w <= width && r.y >= y, `a deck of ${width} px keeps its order and its width`); y = r.y; }
    const last = d.rects[d.rects.length - 1];
    eq(last.y + last.h, d.height, "the deck ends with its last pane");
    eq(d.rects[0].y === d.rects[1].y, Math.floor((width - T.TILE.gap) / 2) >= 150, "two figures stand abreast where both fit");
  }
}

const PLANTS = [
  ["cuts-in-two-only", [["    for (let mask = 1; mask < 1 << inner; mask++) {\n", "    for (let mask = 1; mask < 1 << inner; mask++) {\n      if (mask & (mask - 1)) continue;\n"]], /EXACT/],
  ["one-direction", [["down.cost < across.cost - EVEN ? DOWN : ACROSS, cost = Math.min(across.cost, down.cost)", "false ? DOWN : ACROSS, cost = across.cost"]], /EXACT/],
  ["greedy", [["      if (cost < found.cost - EVEN) found = { cost, cuts, sizes };\n", "      if (cost < found.cost - EVEN) { found = { cost, cuts, sizes }; if (tried % 3 === 0) break; }\n"]], /EXACT/],
  ["minimum-ignored", [["if (!held[i] && share[i] < least[i])", "if (false)"]], /EXACT/],
  ["gap-forgotten-in-the-place", [["      at += sizes[k] + gap;\n    }\n  };", "      at += sizes[k];\n    }\n  };"]], /GAP|HOLE|BOX/],
  ["last-pane-rounded", [["const to = i === n - 1 ? room : Math.round(run);", "const to = Math.floor(run);"]], /HOLE|EXACT|PRICE/],
  ["a-starved-pane-costs-nothing", [["Math.max(0, -size - TILE.thin)", "0"]], /EXACT|PRICE/],
  ["old-places-ignored", [["  if (was) move =", "  if (false) move ="]], /EXACT|PRICE|CALM/],
  ["weight-ignored", [["const weights = panes.map(weightOf), total", "const weights = panes.map(() => 1), total"]], /EXACT|PRICE|WEIGHT/],
  ["shape-one-sided", [["miss = Math.max(0, under, over)", "miss = Math.max(0, over)"]], /EXACT|PRICE/],
  ["key-without-height", [["((x * 8192 + y) * 8192 + w) * 8192 + h", "((x * 8192 + y) * 8192 + w) * 8192"]], /EXACT|PRICE|HOLE|GAP|BOX/],
];
for (const [name, transforms, expect] of PLANTS) {
  const m = await loadMutated("shared/flows-tile.js", transforms);
  let why;
  try { why = detect(m); } catch (e) { why = "THREW " + e.message; }
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null && expect.test(why), `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

console.log(`flows-tile: ${checks} checks passed`);
