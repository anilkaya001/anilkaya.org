import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const FILE = "assets/js/flows-lux-lab.js", TEXT = fs.readFileSync(new URL("../" + FILE, import.meta.url), "utf8");
let checks = 0;

function load(edits = [], name = "") {
  let text = TEXT;
  for (const [from, to] of edits) {
    assert.equal(text.split(from).length - 1, 1, `the planted build "${name}" applies exactly once`);
    text = text.replace(from, () => to);
  }
  const box = {};
  vm.createContext(box);
  vm.runInContext(text, box, { filename: FILE });
  return box.__LabSceneTest;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

function faults(L) {
  const bad = [];
  const want = (cond, msg) => { checks++; if (!cond) bad.push(msg); };
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const lin = L.scaleOf({ lo: 10, hi: 20 }, 100, 300), log = L.scaleOf({ lo: 0.1, hi: 1000, log: true }, 0, 400);
  want(lin(10) === 100 && lin(20) === 300 && lin(15) === 200, "a linear scale puts the middle in the middle");
  want(near(log(0.1), 0) && near(log(1), 100) && near(log(10), 200) && near(log(1000), 400), `a decade is a quarter of four decades: ${[0.1, 1, 10, 1000].map(log)}`);
  want(lin(5) === 100 && lin(25) === 300 && log(1e-9) === 0 && log(1e9) === 400, "a value past an end stands at that end");

  want(L.logEnds([]) === null && L.logEnds([0, -3, null, NaN]) === null, "no positive value has no axis");
  for (let k = 0; k < 200; k++) {
    const v = Array.from({ length: 1 + Math.floor(rnd() * 20) }, () => 10 ** (rnd() * 8 - 3)), e = plain(L.logEnds(v, 0.1)), a = Math.min(...v), b = Math.max(...v);
    want(e.log === true && e.lo <= a / 10 ** 0.0999 && e.hi >= b * 10 ** 0.0999, `the axis ${e.lo} to ${e.hi} leaves less than the stated air around ${a} to ${b}`);
    const ticks = plain(L.logTicks(e, [1, 2, 5]));
    want(ticks.every((t, i) => t >= e.lo && t <= e.hi && (i === 0 || t > ticks[i - 1])), "ticks rise and stay on the axis");
    want(ticks.every((t) => [1, 2, 5].some((m) => near((t / m) / 10 ** Math.round(Math.log10(t / m)), 1, 1e-9))), "a tick is one, two or five times a power of ten");
    const count = [1, 2, 5].reduce((n, m) => { for (let p = -6; p <= 8; p++) if (m * 10 ** p >= e.lo && m * 10 ** p <= e.hi) n++; return n; }, 0);
    want(ticks.length === count, `${ticks.length} ticks where ${count} stand on the axis`);
  }

  const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  for (let k = 0; k < 300; k++) {
    const W = 300 + rnd() * 900, H = 160 + rnd() * 300, n = 2 + Math.floor(rnd() * 60), items = Array.from({ length: n }, (_, i) => ({ id: "c" + i, x: 10 + rnd() * (W - 20), y: 20 + rnd() * (H - 40), r: 2 + rnd() * 5, w: 40 + rnd() * 90 }));
    const gx = W * (0.2 + rnd() * 0.6), keep = [{ x0: gx - 1, x1: gx + 1, y0: 0, y1: H }], most = 1 + Math.floor(rnd() * 20);
    const tags = plain(L.placeTags(items, { keep, most, x0: 0, x1: W, y0: 6, y1: H - 2, over: 0 }));
    want(tags.length <= most, `${tags.length} labels where ${most} were allowed`);
    want(tags.every((t) => t.x0 >= 0 && t.x1 <= W && t.y0 >= 6 && t.y1 <= H - 2), "a label leaves the picture");
    want(tags.every((t, i) => tags.every((u, j) => i === j || !meet(t, u))), "two labels meet");
    want(tags.every((t) => !meet(t, keep[0])), "a label crosses the line it must leave free");
    want(tags.every((t) => items.every((q) => q.id === t.id || !meet(t, { x0: q.x - q.r, x1: q.x + q.r, y0: q.y - q.r, y1: q.y + q.r }))), "a label covers another mark");
    want(tags.every((t) => items.every((q) => q.id === t.id || q.y + q.r <= t.y0 || q.y - q.r >= t.y1 || ((t.anchor === "start" || q.x + q.r > t.x0 || t.x0 - q.x - q.r >= 12) && (t.anchor === "end" || q.x - q.r < t.x1 || q.x - q.r - t.x1 >= 12)))), "a label's free end touches a mark that is not its own");
    want(tags.every((t) => { const q = items.find((p) => p.id === t.id); return near(t.x1 - t.x0, q.w, 1e-6) && (near(t.x0, q.x + q.r + 5, 1e-6) || near(t.x1, q.x - q.r - 5, 1e-6) || near((t.x0 + t.x1) / 2, q.x, 1e-6)); }), "a label stands away from its own mark");
    const ticks = [0.2, 0.5, 0.8].map((v, i) => ({ v, text: "$" + 10 ** i + "M" })), figures = plain(L.figuresOf(ticks, (v) => H * v, (t) => t.length * 7)), clear = plain(L.placeTags(items, { keep: figures, most, x0: 0, x1: W, y0: 6, y1: H - 2, over: 0 }));
    want(figures.length === 3 && ticks.every((t, i) => clear.every((q) => !meet(q, { x0: 0, x1: t.text.length * 7, y0: Math.round(H * t.v) - 12, y1: Math.round(H * t.v) - 2 })) && figures[i].x0 === 0), "a label covers a figure of the axis");
    const at = tags.map((t) => Number(t.id.slice(1)));
    want(at.every((v, i) => i === 0 || v > at[i - 1]), "labels are given out of order");
    const alone = [{ id: "a", x: W / 2, y: H / 2, r: 4, w: 60 }], one = plain(L.placeTags(alone, { most: 3, x0: 0, x1: W, y0: 0, y1: H, over: 0 }));
    want(one.length === 1 && one[0].anchor === "start" && near(one[0].x, W / 2 + 9), "a mark with room on every side is named on its right");
  }

  want(JSON.stringify(plain(L.rowsOf({ strikes: [100, 95, 105] }, { strikes: [{ k: 105 }, { k: 110 }, { k: 90 }] }))) === "[110,105,100,95,90]", "the rows are every strike once, the highest first");
  want(JSON.stringify(plain(L.rowsOf(null, { strikes: [{ k: 1 }] }))) === "[1]" && plain(L.rowsOf(null, null)).length === 0, "either half alone gives its own strikes");

  want(L.inkOf(0, 10) === 0 && L.inkOf(null, 10) === 0 && L.inkOf(NaN, 10) === 0 && L.inkOf(5, 0) === 0, "nothing traded has no ink");
  let last = 0;
  for (let v = 1; v <= 100; v++) { const a = L.inkOf(v, 100), b = L.inkOf(-v, 100); want(a === b && a > last && a <= 1, `ink at ${v} is ${a}, after ${last}`); last = a; }
  want(L.inkOf(100, 100) === 1 && L.inkOf(500, 100) === 1 && L.inkOf(1, 1e6) >= 0.1, "the largest cell is full and the smallest is still seen");

  const points = (d) => { const m = /^M(\S+) (\S+)L(\S+) (\S+)H(\S+)Z$/.exec(d); return m ? { x: Number(m[1]), y: Number(m[2]), bx: Number(m[3]), by: Number(m[4]), cx: Number(m[5]) } : null; };
  const up = points(L.triangle(50, 40, 6, 1)), down = points(L.triangle(50, 40, 6, -1));
  want(up && up.y < 40 && up.by > 40 && up.x === 50 && near(up.bx - 50, 50 - up.cx, 1e-9), `a rise points up: ${JSON.stringify(up)}`);
  want(down && down.y > 40 && down.by < 40, `a fall points down: ${JSON.stringify(down)}`);

  const open = Date.parse("2026-12-18T14:30:00Z"), HOUR = 3600000;
  for (const [span, W] of [[6.5, 900], [6.5, 300], [6.5, 160], [2, 900], [1, 60]]) {
    const t1 = open + span * HOUR, ticks = plain(L.timeTicks(open, t1, W)), px = (t) => ((t - open) / (t1 - open)) * W;
    want(ticks.every((t) => t % HOUR === 0 && t >= open && t <= t1), "a time tick stands on a whole hour of the session");
    want(ticks.every((t, i) => i === 0 || px(t) - px(ticks[i - 1]) >= 61.9 || ticks[i] - ticks[i - 1] === 6 * HOUR), `time ticks are ${ticks.map((t) => Math.round(px(t)))} pixels along ${W}`);
  }
  want(plain(L.timeTicks(open, open + 6.5 * HOUR, 900)).length === 7, "a wide session names every whole hour");
  return bad;
}

const found = faults(load());
assert.deepEqual([...new Set(found)], [], "the scene's arithmetic");
const real = checks;

const PLANTS = [
  ["an axis whose decades are not equal", [["Math.log10(Math.max(1e-12, v))", "Math.sqrt(Math.max(1e-12, v))"]]],
  ["a value past the end drawn past the end", [["(hold((t(v) - x0) / span, 0, 1))", "((t(v) - x0) / span)"]]],
  ["an axis with no air", [["pad = Math.max(floor, (hi - lo) * 0.06)", "pad = 0"]]],
  ["a zero taken as the axis's low end", [["known(x) && x > 0", "known(x)"]]],
  ["ticks past the axis", [["if (v >= o.lo && v <= o.hi) out.push(v);", "out.push(v);"]]],
  ["labels that meet", [["&& !taken.some((t) => meets(t, b)))", ")"]]],
  ["labels over other marks", [["if (!spots.length || spots[0].over > (o.over === undefined ? 1 : o.over)) continue;", "if (!spots.length) continue;"]]],
  ["labels that lean on another mark", [["(meets(m, b) || hugs(m, b))", "meets(m, b)"]]],
  ["labels out of the picture", [["b.x0 >= o.x0 && b.x1 <= o.x1 && ", ""]]],
  ["more labels than allowed", [["if (out.length >= o.most) break;", ""]]],
  ["the line's own room not kept", [["taken = (o.keep || []).slice()", "taken = []"]]],
  ["a figure of the axis not kept clear", [["x1: wide(t.text), y0: y - 14, y1: y", "x1: 0, y0: y, y1: y"]]],
  ["a label far from its mark", [["const g = q.r + 5, spots", "const g = q.r + 25, spots"]]],
  ["strikes lowest first", [["].sort((a, b) => b - a);", "].sort((a, b) => a - b);"]]],
  ["a strike listed twice", [["[...new Set([...(map ? map.strikes : []), ...(rail ? rail.strikes.map((q) => q.k) : [])])]", "[...(map ? map.strikes : []), ...(rail ? rail.strikes.map((q) => q.k) : [])]"]]],
  ["a cell with no trade inked", [["known(v) && v !== 0 && cap > 0", "known(v) && cap > 0"]]],
  ["ink that does not follow size", [["Math.sqrt(hold(Math.abs(v) / cap, 0, 1))", "1"]]],
  ["ink that forgets sales", [["hold(Math.abs(v) / cap, 0, 1)", "hold(v / cap, 0, 1)"]]],
  ["triangles upside down", [["d = dir > 0 ? -1 : 1", "d = dir > 0 ? 1 : -1"]]],
  ["ticks on the half hour", [["let t = Math.ceil(t0 / HOUR) * HOUR", "let t = Math.ceil(t0 / HOUR) * HOUR - HOUR / 2"]]],
  ["time labels with no room", [["(n * HOUR / Math.max(1, t1 - t0)) * W >= room", "n > 0"]]],
];
for (const [name, edits] of PLANTS) {
  const bad = faults(load(edits, name));
  assert.ok(bad.length > 0, `PLANTED WRONG BUILD IS CAUGHT: ${name}`);
}
console.log(`✓ flows-lab-scene: ${real} assertions on the Flow Lab's scales, labels, ink and marks; ${PLANTS.length} planted wrong builds`);
