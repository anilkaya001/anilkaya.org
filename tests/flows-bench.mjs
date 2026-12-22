import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { macroPage } from "../shared/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = fs.readFileSync(path.join(ROOT, "assets/js/flows-lux-macro.js"), "utf8");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function load(patch = []) {
  let text = SOURCE;
  for (const [from, to] of patch) { assert.equal(text.split(from).length, 2, "a planted build must apply once: " + from.slice(0, 80)); text = text.replace(from, () => to); }
  const ctx = {};
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(text, ctx);
  return ctx.__BenchTest;
}

function nearest(x) {
  let best = null;
  for (let k = -9; k <= 12; k++) for (const m of [1, 2, 5]) { const v = Number(m + "e" + k); if (best === null || Math.abs(v - x) < Math.abs(best - x) || (Math.abs(v - x) === Math.abs(best - x) && v > best)) best = v; }
  return best;
}

function pyramid(p, u) {
  const knot = [0];
  for (let i = 1; i < 4; i++) knot[i] = knot[i - 1] + Math.sqrt(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const t = knot[1] + u * (knot[2] - knot[1]), mix = (a, b, ta, tb) => [0, 1].map((k) => ((tb - t) * a[k] + (t - ta) * b[k]) / (tb - ta));
  const a1 = mix(p[0], p[1], knot[0], knot[1]), a2 = mix(p[1], p[2], knot[1], knot[2]), a3 = mix(p[2], p[3], knot[2], knot[3]);
  return mix(mix(a1, a2, knot[0], knot[2]), mix(a2, a3, knot[1], knot[3]), knot[1], knot[2]);
}
const pieces = (d) => { const v = d.match(/-?\d+(?:\.\d+)?/g).map(Number), out = []; let from = v.slice(0, 2); for (let i = 2; i < v.length; i += 6) { out.push([from, v.slice(i, i + 2), v.slice(i + 2, i + 4), v.slice(i + 4, i + 6)]); from = v.slice(i + 4, i + 6); } return out; };
const bezier = (c, u) => [0, 1].map((k) => (1 - u) ** 3 * c[0][k] + 3 * (1 - u) ** 2 * u * c[1][k] + 3 * (1 - u) * u * u * c[2][k] + u ** 3 * c[3][k]);

function faults(patch) {
  const B = load(patch), bad = [], r = rng(5), t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); };
  for (let i = 0; i < 2000; i++) { const x = 10 ** (-5 + 11 * r()); t(Math.abs(B.step(x) / nearest(x) - 1) < 1e-9, "a step is the round number nearest to the one asked for"); }
  t(B.step(0) === 1 && B.step(-4) === 1 && B.step(NaN) === 1, "a range of nothing has a step of one");
  for (let i = 0; i < 1500; i++) {
    const lo = -80 + 160 * r(), hi = lo + 10 ** (-2 + 4 * r()), { by, at } = B.ticks(lo, hi, 2 + Math.floor(5 * r()));
    const first = Math.ceil(lo / by - 1e-9), last = Math.floor(hi / by + 1e-9);
    t(at.length === last - first + 1, "every multiple of the step inside the range is a tick and no other");
    t(at.every((v, j) => Math.abs(v - (first + j) * by) < 1e-9 * Math.max(1, Math.abs(v))), "ticks stand on multiples of the step");
    if (lo < 0 && hi > 0) t(at.some((v) => v === 0 && !Object.is(v, -0)), "a range that crosses zero has zero among its ticks");
  }
  for (let i = 0; i < 1500; i++) {
    const n = Math.floor(9 * r()), gap = 13, top = 8, floor = top + gap * Math.max(0, n - 1) + 120 * r();
    const tags = Array.from({ length: n }, (_, o) => ({ o, y: top - 20 + (floor - top + 40) * r() })), was = tags.map((q) => ({ ...q })), out = B.spread(tags.map((q) => ({ ...q })), gap, top, floor);
    t(out.length === n, "every label keeps a place");
    t(out.every((q, j) => q.y >= top - 1e-9 && q.y <= floor + 1e-9 && (!j || q.y - out[j - 1].y >= gap - 1e-9)), "labels stand apart and inside their box");
    const order = was.slice().sort((a, b) => a.y - b.y || a.o - b.o).map((q) => q.o);
    t(JSON.stringify(out.map((q) => q.o)) === JSON.stringify(order), "labels keep the order of their lines");
    const easy = was.every((q) => q.y >= top && q.y <= floor) && was.slice().sort((a, b) => a.y - b.y).every((q, j, all) => !j || q.y - all[j - 1].y >= gap);
    if (easy) t(out.every((q) => q.y === was.find((w) => w.o === q.o).y), "labels that do not touch are not moved");
    const cost = (ys) => ys.reduce((a, y, j) => a + (y - was.find((w) => w.o === out[j].o).y) ** 2, 0), least = cost(out.map((q) => q.y));
    for (let k = 0; k < 12 && n; k++) {
      const from = Math.floor(n * r()), to = from + Math.floor((n - from) * r()), by = (r() - 0.5) * 4, ys = out.map((q, j) => (j >= from && j <= to ? q.y + by : q.y));
      if (ys.every((y, j) => y >= top && y <= floor && (!j || y - ys[j - 1] >= gap))) t(cost(ys) >= least - 1e-6, "no other placing stands nearer to the lines");
    }
  }
  for (let i = 0; i < 400; i++) {
    const v = Array.from({ length: 3 + Math.floor(20 * r()) }, () => (r() < 0.2 ? null : 5 + 100 * r())), base = v.find((x) => x !== null), out = B.rebase(v);
    t(out.every((x, j) => (v[j] === null ? x === null : Math.abs(x - (v[j] - base) / base) < 1e-12)), "a rebased line starts at zero on its first close and keeps its gaps");
  }
  for (let i = 0; i < 300; i++) {
    const pts = Array.from({ length: 3 + Math.floor(8 * r()) }, () => [Math.round(1e4 * r()) / 10, Math.round(1e4 * r()) / 10]), c = pieces(B.curved(pts)), n = pts.length;
    t(c.length === n - 1 && c.every((q, j) => Math.hypot(q[0][0] - pts[j][0], q[0][1] - pts[j][1]) < 0.1 && Math.hypot(q[3][0] - pts[j + 1][0], q[3][1] - pts[j + 1][1]) < 0.1), "a tail passes through every stored point");
    for (let j = 1; j < n - 2; j++) for (const u of [0.2, 0.5, 0.85]) { const a = bezier(c[j], u), b = pyramid(pts.slice(j - 1, j + 3), u); t(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.12, "each piece is the centripetal curve through its four neighbours"); }
    t(Math.hypot(c[0][1][0] - pts[0][0], c[0][1][1] - pts[0][1]) < 0.1 && Math.hypot(c[n - 2][2][0] - pts[n - 1][0], c[n - 2][2][1] - pts[n - 1][1]) < 0.1, "the ends of a tail do not lean beyond their points");
  }
  t(B.curved([]) === "" && B.curved([[1, 2]]) === "" && B.curved([[0, 0], [10, 5]]) === "M0 0L10 5", "two points are a straight line and one is nothing");
  return bad;
}
eq(faults([]), [], "the helper's arithmetic holds");
const PLANTS = [
  ["a step rounded up", [["m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10", "m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10"]]],
  ["the last tick lost", [["i * by <= hi + by * 1e-9", "i * by < hi - by * 0.5"]]],
  ["a tick at minus zero", [["at.push(i === 0 ? 0 : i * by)", "at.push(-0 + -(-i * by) * 1.0000001)"]]],
  ["labels that overlap", [["clampTo(z, top, last) + gap * i;", "clampTo(z, top, last) + gap / 2 * i;"]]],
  ["labels that leave the box", [["clampTo(z, top, last) + gap * i;", "z + gap * i;"]]],
  ["labels in the order they were given", [["const t = tags.slice().sort((a, b) => a.y - b.y || (a.o || 0) - (b.o || 0)),", "const t = tags.slice(),"]]],
  ["labels pushed down from the first", [["[(a * m + b * n) / (m + n), m + n]", "[a, m + n]"]]],
  ["a gap rebased to minus one hundred per cent", [["(known(x) && b ? x / b - 1 : null)", "((x || 0) / b - 1)"]]],
  ["a line rebased on its last close", [["const b = v.find(known);", "const b = v.filter(known).pop();"]]],
  ["a uniform curve in place of the centripetal one", [["Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3", "1"]]],
  ["a tail that leans past its end", [["i === 0 ? p1[k] :", "i === 0 ? 2 * p1[k] - p2[k] :"]]],
];
for (const [name, patch] of PLANTS) ok(faults(patch).length > 0, "PLANTED WRONG BUILD caught: " + name);

export function markupFaults(name, html, main = "#flowsMain") {
  const bad = [], ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) bad.push(`${name}: the id ${id} stands twice`);
  for (const [, id] of html.matchAll(/ aria-(?:controls|labelledby)="([^"]+)"/g)) for (const one of id.split(" ")) if (!ids.includes(one)) bad.push(`${name}: nothing carries the id ${one}`);
  const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map((m) => m[0]), panels = [...html.matchAll(/<div[^>]*role="tabpanel"[^>]*>/g)].map((m) => m[0]), v = (x) => (/data-v="([^"]+)"/.exec(x) || [])[1];
  if (tabs.length) {
    if (JSON.stringify(tabs.map(v)) !== JSON.stringify(panels.map(v))) bad.push(`${name}: the tabs and the views are not the same`);
    if (tabs.filter((x) => x.includes('aria-selected="true"')).length !== 1 || !tabs[0].includes('aria-selected="true"')) bad.push(`${name}: one tab, the first, is chosen before the script runs`);
    if (tabs.some((x, i) => x.includes('tabindex="-1"') !== (i > 0))) bad.push(`${name}: one tab is a stop for the keyboard`);
    if (panels.some((x, i) => / hidden\b/.test(x) !== (i > 0))) bad.push(`${name}: one view is shown before the script runs`);
    if (tabs.length > 5) bad.push(`${name}: a page has at most five views`);
  }
  if ((html.match(/<h1\b/g) || []).length !== 1) bad.push(`${name}: one first heading`);
  if (!html.includes(`id="${main.slice(1)}"`)) bad.push(`${name}: the page has its main region`);
  return bad;
}
const PAGES = { macro: macroPage({ username: "t", live: true }) };
for (const [name, html] of Object.entries(PAGES)) eq(markupFaults(name, html), [], `${name}: the served markup names its parts once and shows one view`);
for (const [what, edit] of [["an id twice", (h) => h.replace(' id="mcCrv"', ' id="mcMon"')], ["two views shown", (h) => h.replace(/(<div[^>]*id="mcV-rates"[^>]*) hidden/, "$1")], ["a tab with no view", (h) => h.replace('data-v="odds"', 'data-v="odd"')], ["a control of nothing", (h) => h.replace('aria-controls="mcV-rates"', 'aria-controls="mcV-rate"')]]) {
  const wrong = edit(PAGES.macro);
  ok(wrong !== PAGES.macro && markupFaults("macro", wrong).length > 0, "PLANTED WRONG BUILD caught: " + what);
}
console.log(`\u2713 flows-bench: ${checks} assertions: the shared arithmetic of the group's pages against independent references and their served markup, ${PLANTS.length + 4} planted wrong builds caught`);
