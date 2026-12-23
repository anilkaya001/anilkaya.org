import assert from "node:assert/strict";
import * as LIVE from "../shared/flows-about-art.js";
import { aboutPage } from "../shared/flows-pages.js";
import { loadMutated } from "./truth/mutants.mjs";
import { ALL_OPEN, ALONE } from "./lib/alone-pages.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const near = (a, b, e) => Math.abs(a - b) <= e;
const sum = (list) => list.reduce((a, b) => a + b, 0);

function extent(d) {
  let x = 0, y = 0, x0 = 0, y0 = 0, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  const mark = () => { lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)]; };
  for (const [, c, rest] of d.matchAll(/([MLHVhvCaz])([^MLHVhvCaz]*)/g)) {
    const v = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    if (c === "M" || c === "L") for (let i = 0; i < v.length; i += 2) { [x, y] = [v[i], v[i + 1]]; if (c === "M" && i === 0) [x0, y0] = [x, y]; mark(); }
    else if (c === "H") { x = v[v.length - 1]; mark(); }
    else if (c === "V") { y = v[v.length - 1]; mark(); }
    else if (c === "h") { x += sum(v); mark(); }
    else if (c === "v") { y += sum(v); mark(); }
    else if (c === "C") for (let i = 0; i < v.length; i += 6) { [x, y] = [v[i + 4], v[i + 5]]; mark(); }
    else if (c === "a") for (let i = 0; i < v.length; i += 7) { x += v[i + 5]; y += v[i + 6]; mark(); }
    else [x, y] = [x0, y0];
  }
  return { lo, hi };
}

function judge(A) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); }, { W, H } = A.ART;

  need(new Set(A.TOOLS.map(([id]) => id)).size === A.TOOLS.length, "a tool is listed twice");
  for (const [id, name, said] of A.TOOLS) {
    const art = A.drawing(id);
    need(art.startsWith(`<svg class="ab-art" viewBox="0 0 ${W} ${H}"`) && /aria-hidden="true"/.test(art), id + " has no picture hidden from a screen reader");
    need(!/NaN|undefined|Infinity|null/.test(art), id + " draws a value that is not a number");
    need(!/style=|#[0-9a-f]{3,8}\b|rgba?\(|<text|<script|\son\w+=/i.test(art), id + " carries a colour, a text or a script of its own");
    need(art === A.drawing(id), id + " is not the same picture twice");
    const flat = art.replace(/<g transform[\s\S]*?<\/g>/g, "");
    for (const [, d] of flat.matchAll(/ d="([^"]+)"/g)) {
      const { lo, hi } = extent(d);
      need(lo[0] >= -4 && lo[1] >= -4 && hi[0] <= W + 4 && hi[1] <= H + 4, `${id} draws outside its frame: ${lo.map(Math.round)} to ${hi.map(Math.round)}`);
    }
    need(said.split(/(?<=[.])\s+/).every((s) => s.split(/\s+/).length <= 14), `${name}: a sentence is longer than fourteen words`);
  }
  need(A.drawing("nowhere") === "" && A.drawing("toString") === "", "a name with no drawing answers with something");

  const book = A.ledgerBook();
  need(book.cells.every((row, i) => sum(row) === book.rows[i]), "THE LEDGER'S ROWS DO NOT FOOT");
  need(book.cols.every((c, j) => sum(book.cells.map((r) => r[j])) === c) && sum(book.rows) === sum(book.cols), "the ledger's columns do not foot");
  need(book.cells.flat().every((v) => v >= 0), "a flow in the ledger is negative");

  const tiles = A.squares(A.FILINGS, 10, 20, 300, 150), whole = sum(A.FILINGS);
  need(tiles.length === A.FILINGS.length, "a filing has no tile");
  tiles.forEach(([x, y, w, h], i) => need(near(w * h, A.FILINGS[i] / whole * 45000, 1e-6), `tile ${i} is not its share of the area`));
  need(tiles.every(([x, y, w, h]) => x >= 10 - 1e-9 && y >= 20 - 1e-9 && x + w <= 310 + 1e-9 && y + h <= 170 + 1e-9), "a tile leaves the map");
  for (let i = 0; i < tiles.length; i++) for (let j = 0; j < i; j++) {
    const [a, b, c, d] = tiles[i], [e, f, g, h] = tiles[j];
    need(Math.min(a + c, e + g) - Math.max(a, e) <= 1e-9 || Math.min(b + d, f + h) - Math.max(b, f) <= 1e-9, `tiles ${i} and ${j} overlap`);
  }

  for (const [s, want] of [[62, -6], [80, -6], [85, -1], [86, 0], [90, 4], [100, 4], [111, 4], [115, 0], [121, -6], [139, -6]]) need(near(A.condor(s), want, 1e-12), `the condor pays ${A.condor(s)} at ${s}, not ${want}`);
  let mass = 0, mean = 0;
  for (let s = 20; s < 400; s += 0.05) { mass += A.density(s) * 0.05; mean += s * A.density(s) * 0.05; }
  need(near(mass, 1, 1e-3), "the density under the condor holds " + mass.toFixed(3)); need(near(mean, 100, 0.1), "and its mean is " + mean.toFixed(2) + ", not the forward");

  const ns = (t, b0, b1, b2, l) => b0 + b1 * ((1 - Math.exp(-t / l)) / (t / l)) + b2 * ((1 - Math.exp(-t / l)) / (t / l) - Math.exp(-t / l));
  for (const c of Object.values(A.CURVES)) for (const t of A.TENORS) need(near(A.nelsonSiegel(t, c), ns(t, ...c), 1e-12), "the yield curve is not Nelson and Siegel's");
  need(near(A.nelsonSiegel(1e6, A.CURVES.now), A.CURVES.now[0], 1e-3) && near(A.nelsonSiegel(1e-6, A.CURVES.now), A.CURVES.now[0] + A.CURVES.now[1], 1e-3), "and its ends are not the level and the level plus the slope");

  need(near(A.fan(4, 2, 1), 4, 1e-12) && near(A.fan(9, 1, 1.64), 4.92, 1e-12) && A.fan(0, 3, 1) === 0, "the forward fan does not widen with the root of time");
  need(A.deskDots().every(([a, b]) => b > 0 && b < A.frontier(a)), "a sale stands on the wrong side of the frontier");
  need(A.moveDots().every((d) => Math.abs(d.t) < 4.4 && d.m > 0 && d.m <= 2.9), "a move leaves its axis");
  need(A.boardRows().every((r) => r.walk.length === 26 && r.walk.every(Number.isFinite)), "a board row has no walk");
  need(A.candleRun().every((b) => b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c)), "a bar's range does not hold its open and close");
  need(A.fallStreaks().every((s) => s.score > 0 && s.score <= 1), "a print's score leaves its scale");
  const asked = A.screenCloud().filter((d) => d.a < A.SCREEN_ASK.a && d.b > A.SCREEN_ASK.b).length;
  for (const key of ["a", "b"]) { const bins = A.screenBins(key); need(bins.reduce((s, b) => s + b.all, 0) === 90 && bins.reduce((s, b) => s + b.held, 0) === asked && asked > 12 && bins.every((b) => b.held <= b.all), "the Screener's histogram does not count its own cloud"); }
  const own = A.viewLights(), V = A.VIEW, tall = V.lights * V.pitch * V.pitch, half = (x) => { let s = 0; for (let i = 0; i <= 320; i++) if (i < x) s += A.ownView(i); return s; };
  need(own.length > V.lights * 0.9 && own.length <= V.lights, "Draw's lights are not one outcome each");
  need(own.every((d) => V.base - d.y - V.pitch / 2 <= A.ownView(d.x) * tall + V.pitch), "a light of Draw's stands over its curve");
  need(Math.abs(own.filter((d) => d.x < 178).length / V.lights - half(178)) < 0.03, "Draw's lights do not split as its curve does");
  const panes = A.workPanes(), area = panes.reduce((a, q) => a + q.w * q.h, 0);
  need(near(area, 300 * 160, 1e-6) && panes.every((q) => q.x >= 10 - 1e-9 && q.y >= 10 - 1e-9 && q.x + q.w <= 310 + 1e-9 && q.y + q.h <= 170 + 1e-9), "the workspace's panes do not fill their frame");
  need(panes.every((q) => near((q.w * q.h) / area, q.share, 1e-9)), "a pane of the workspace is not its share of the frame");
  need(panes.every((q, i) => panes.slice(i + 1).every((o) => Math.min(q.x + q.w, o.x + o.w) - Math.max(q.x, o.x) <= 1e-9 || Math.min(q.y + q.h, o.y + o.h) - Math.max(q.y, o.y) <= 1e-9)), "two panes of the workspace overlap");
  need([...A.SECTORS].every((v, i, all) => !i || v < all[i - 1]), "the sectors are not in order");

  const all = A.toolPlates(() => true), none = A.toolPlates(() => false), one = A.toolPlates((id) => id === "macro");
  need((all.match(/<li>/g) || []).length === A.TOOLS.length && none === "" && (one.match(/<li>/g) || []).length === 1 && one.includes("<strong>Macro</strong>"), "the plates shown are not the tools asked for");
  need((all.match(/<svg/g) || []).length === A.TOOLS.length, "a plate has no picture");
  return bad;
}

assert.deepEqual(judge(LIVE), []);
ok(true, "every drawing");

{
  const html = aboutPage({ positioning: true, waterfall: true, ...ALL_OPEN });
  ok((html.match(/class="ab-art"/g) || []).length === LIVE.TOOLS.length, "ABOUT SHOWS EVERY TOOL AS A PICTURE");
  ok(/Drawings from stated formulas, not market data\./.test(html), "and says that the pictures are not market data");
  ok((aboutPage({}).match(/class="ab-art"/g) || []).length === LIVE.TOOLS.length - 2 - ALONE.length, "a page that is not open to members has no picture");
  const most = 10000 + 3400 * LIVE.TOOLS.length;
  ok(html.length < most, `About weighs ${html.length} bytes before compression, under ${most}: 10 KB of words and 3.4 KB a picture`);
}

const PLANTS = [
  ["the workspace's panes are of equal height", [["const tall = (h * sum) / heavy", "const tall = (h * 1) / 2 + 0 * sum / heavy"]]],
  ["a ledger row that does not foot", [["row[2] = rows[i] - row[0] - row[1];", "row[2] = rows[i] - row[0];"]]],
  ["a column total that is not the sum of its flows", [["cells.reduce((s, row) => s + row[j], 0)", "cells.reduce((s, row) => s + row[j], 1)"]]],
  ["tiles of equal area", [["let left = weights.map((v) => v / total * w * h);", "let left = weights.map(() => w * h / weights.length);"]]],
  ["tiles laid over one another", [["if (wide) { x += deep; w -= deep; } else { y += deep; h -= deep; }", "if (wide) { w -= deep; } else { h -= deep; }"]]],
  ["a condor with no credit", [["credit = 4)", "credit = 0)"]]],
  ["a condor whose long put is missing", [["+ Math.max(0, a - s)", ""]]],
  ["a density whose mean is not the forward", [["Math.log(s / f) + v * v / 2", "Math.log(s / f)"]]],
  ["a fan that widens with time and not its root", [["q * sd * Math.sqrt(days)", "q * sd * days"]]],
  ["a yield curve with no hump", [["b2 * (f - Math.exp(-q))", "b2 * f"]]],
  ["a sale above the frontier", [["(0.28 + 0.66 * Math.sqrt(r()))", "(0.28 + 0.9 * Math.sqrt(r()))"]]],
  ["a bar whose high is under its close", [["h: Math.max(o, c) + Math.abs(z()) * 0.8", "h: Math.min(o, c) + Math.abs(z()) * 0.8"]]],
  ["a picture that changes on every request", [["let a = seed >>> 0;", "let a = (seed + performance.now() * 1000) >>> 0;"]]],
  ["a drawing with a hole in its data", [["const run = candleRun(), last", "const run = [...candleRun(), {}], last"]]],
  ["a fan cut by its frame", [["reach = fan(20, 1.15, 1.64) + 1.5", "reach = 0"]]],
  ["a histogram that lights names it did not ask for", [["if (asked(d)) bin.held++;", "bin.held++;"]]],
  ["a light of Draw's in the wrong column", [["Math.round(sum * lights)", "Math.round(Math.sqrt(sum) * lights)"]]],
  ["a hidden page's plate shown", [["TOOLS.filter(([id]) => shown(id))", "TOOLS.filter(([id]) => shown(id) || true)"]]],
  ["a picture read aloud", [[' aria-hidden="true" focusable="false">${body}', ' focusable="false">${body}']]],
  ["a colour written into a drawing", [['`<path class="${cls}" d="${d}"/>`', '`<path class="${cls}" fill="#fff" d="${d}"/>`']]],
];
let salt = 1;
for (const [title, transforms] of PLANTS) {
  const mod = await loadMutated("shared/flows-about-art.js", transforms, { salt: salt++ });
  let faults;
  try { faults = judge(mod); } catch (error) { faults = [String(error)]; }
  ok(faults.length > 0, "PLANTED WRONG BUILD FAILS: " + title);
}

console.log(`\u2713 flows-about-art: ${checks} assertions \u2014 About's ${LIVE.TOOLS.length} drawings follow their stated formulas inside their frames, carry no colour, text or figure of their own, and are the same on every request; ${PLANTS.length} planted wrong builds each fail`);
