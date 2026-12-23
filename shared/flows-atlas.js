import { ALONE } from "./flows-alone.js";
import { fixedHalfUp } from "./flows-display-round.js";

const W = 160, H = 90;
const n1 = (v) => (v < 0 ? "-" : "") + fixedHalfUp(Math.abs(v), 1).replace(/\.0$/, "");
const at = (p) => n1(p[0]) + " " + n1(p[1]);
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const path = (d, c) => `<path class="${c}" d="${d}"/>`;
const line = (points, c) => path("M" + points.map(at).join("L"), c);
const lines = (list, c) => path(list.map(([a, b]) => "M" + at(a) + "L" + at(b)).join(""), c);
const dots = (points, c) => path(points.map((p) => "M" + at(p) + "h0").join(""), c);
const level = (y, c = "e", a = 4, b = W - 4) => line([[a, y], [b, y]], c);

function dice(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function curve(points, c) {
  let d = "M" + at(points[0]);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], e = points[i + 1], f = points[Math.min(points.length - 1, i + 2)];
    d += "C" + at([b[0] + (e[0] - a[0]) / 6, b[1] + (e[1] - a[1]) / 6]) + " " + at([e[0] - (f[0] - b[0]) / 6, e[1] - (f[1] - b[1]) / 6]) + " " + at(e);
  }
  return path(d, c);
}

function walk(seed, n, x0, x1, y0, step, pull = 0) {
  const next = dice(seed), out = [];
  let y = y0;
  for (let i = 0; i < n; i++) { out.push([x0 + (x1 - x0) * i / (n - 1), y]); y += (next() - 0.5) * step + pull; }
  return out;
}

function market() {
  const tide = [40, 38, 45, 52, 49, 58, 66, 61, 69, 72, 65, 60, 63, 54, 57, 50, 53].map((y, i) => [4 + i * 9, y]);
  const between = range(49, (i) => { const x = 4 + i * 3, k = Math.min(15, Math.floor(i / 3)), t = i / 3 - k; return [[x, 40], [x, tide[k][1] + (tide[k + 1][1] - tide[k][1]) * t]]; });
  return lines(between, "r") + level(40) + curve(tide.map(([x, y], i) => [x, 34 - (y - 40) * 0.3 - i * 0.7]), "b") + curve(tide, "c") + dots([tide[16]], "d3");
}

function flagged() {
  const next = dice(11), pins = range(44, (i) => [8 + 122 * ((i + next()) / 44), next() < 0.46 ? 1 : -1, 3 + 15 * next() ** 3]).concat([[52, 1, 32], [38, -1, 20], [112, -1, 17]]).sort((a, b) => a[0] - b[0]);
  let at = 68;
  const run = pins.map(([x, side, h]) => [x, (at = Math.max(60, Math.min(84, at - side * h * 0.3)))]), tall = pins.filter((p) => p[2] > 16), rest = pins.filter((p) => p[2] <= 16);
  return level(36) + lines(rest.map(([x, side, h]) => [[x, 36], [x, 36 - side * h]]), "b") + lines(tall.map(([x, side, h]) => [[x, 36], [x, 36 - side * h]]), "k") + dots(rest.map(([x, side, h]) => [x, 36 - side * h]), "d1") + dots(tall.map(([x, side, h]) => [x, 36 - side * h]), "d3") + line(run.flatMap(([x, y], i) => (i ? [[x, run[i - 1][1]], [x, y]] : [[x, y]])), "c") + line([[134, 4], [134, 86]], "h");
}

function network() {
  const bars = [[[8, 30], [38, 50], [58, 84]], [[14, 34], [44, 58], [68, 80]], [[6, 18], [24, 34], [40, 48], [54, 60], [66, 84]], [[16, 46], [54, 78]]], x = [8, 56, 104, 152], next = dice(5);
  let rays = "", hot = "";
  for (let i = 0; i < 26; i++) {
    const y = bars.map((l) => { const b = l[Math.floor(next() * l.length)]; return b[0] + (b[1] - b[0]) * next(); });
    const d = "M" + at([x[0], y[0]]) + range(3, (k) => "C" + at([x[k] + 24, y[k]]) + " " + at([x[k + 1] - 24, y[k + 1]]) + " " + at([x[k + 1], y[k + 1]])).join("");
    if (i % 6 === 2) hot += d; else rays += d;
  }
  return path(rays, "r") + path(hot, "b") + lines(bars.flatMap((l, i) => l.map(([a, b]) => [[x[i], a], [x[i], b]])), "c");
}

function waterfall() {
  const next = dice(23), faint = [], mid = [], bright = [];
  for (let row = 0; row < 15; row++) for (let i = 0; i < 9; i++) {
    const v = next(), x = 8 + 142 * next(), y = 8 + row * 5.2, w = 2 + 11 * v * v, to = v > 0.93 ? bright : v > 0.62 ? mid : faint;
    to.push([[x, y], [Math.min(154, x + w), y]]);
  }
  return line([[80, 4], [80, 84]], "e") + lines(faint, "r") + lines(mid, "b") + lines(bright, "c") + level(86, "b", 8, 154);
}

function ledger() {
  const net = [21, 12, -8, 16, -24, 9, -15, 5, -11, 14, -19];
  return level(42) + lines(net.map((v, i) => [[10 + i * 14, 42], [10 + i * 14, 42 - v]]), "k") + dots(net.map((v, i) => [10 + i * 14, 42 - v]), "d2") + level(76, "b") + level(80, "b") + dots([[80, 78]], "d3");
}

function flowlab() {
  const left = [5, 9, 16, 12, 28, 22, 41, 34, 18, 12, 7], right = [4, 7, 11, 20, 15, 33, 27, 44, 25, 13, 6];
  const bar = (list, s, keep) => lines(list.flatMap((v, i) => (keep(v) ? [[[80 + 6 * s, 9 + i * 7.2], [80 + (6 + v * 1.35) * s, 9 + i * 7.2]]] : [])), keep(99) ? "c" : "k");
  return line([[80, 3], [80, 87]], "e") + bar(left, -1, (v) => v <= 30) + bar(right, 1, (v) => v <= 30) + bar(left, -1, (v) => v > 30) + bar(right, 1, (v) => v > 30);
}

function rotation() {
  const trail = (cx, cy, r, a, turn, n = 9) => range(n, (i) => { const t = a + turn * i / (n - 1), q = r * (0.55 + 0.45 * i / (n - 1)); return [cx + q * 1.5 * Math.cos(t), cy + q * Math.sin(t)]; });
  const own = [trail(82, 44, 34, 2.7, 2.6), trail(74, 50, 26, 0.2, 1.9), trail(92, 40, 22, 4.3, 2.1), trail(70, 42, 14, 1.8, 2.4)];
  return level(45) + line([[80, 5], [80, 85]], "e") + own.slice(1).map((t) => curve(t, "b")).join("") + curve(own[0], "c") + dots(own.slice(1).map((t) => t[8]), "d2") + dots([own[0][8]], "d3");
}

function board(side) {
  const x = (v) => (side > 0 ? v : W - v);
  return range(8, (i) => { const y = 9 + i * 10.3, w = 118 * Math.exp(-i * 0.2); return dots([[x(8), y]], i < 3 ? "d3" : "d2") + line([[x(20), y], [x(20 + w), y]], i < 3 ? "c" : "k"); }).join("") + line([[x(15), 4], [x(15), 86]], "e");
}

function watch() {
  return range(5, (i) => { const y = 13 + i * 16; return dots([[8, y]], i ? "d2" : "d3") + curve(walk(41 + i * 7, 15, 24, 122, y, 9).map(([x, v]) => [x, y + 6 * Math.tanh((v - y) / 7)]), i ? "b" : "c") + line([[136, y], [152, y]], i ? "k" : "c"); }).join("") + lines(range(4, (i) => [[4, 21 + i * 16], [156, 21 + i * 16]]), "e");
}

function moves() {
  const next = dice(77), all = range(110, () => { const u = next() + next() + next() - 1.5, x = 80 + u * 58, y = 80 - Math.abs(u) * 38 * (0.6 + 0.9 * next()); return [x, Math.max(8, y)]; });
  return level(82) + line([[80, 5], [80, 82]], "e") + line([[40, 5], [40, 82]], "h") + line([[120, 5], [120, 82]], "h") + dots(all.filter((p) => Math.abs(p[0] - 80) < 24), "d1") + dots(all.filter((p) => { const a = Math.abs(p[0] - 80); return a >= 24 && a < 40; }), "d2") + dots(all.filter((p) => Math.abs(p[0] - 80) >= 40), "d3");
}

function screen() {
  const next = dice(19), bars = (y, h, peak, wide) => range(18, (i) => { const u = (i - peak) / wide; return [6 + i * 2.6, y, h * Math.exp(-u * u / 2) * (0.75 + 0.35 * next())]; });
  const own = [bars(24, 17, 5, 4), bars(49, 17, 11, 4.4), bars(74, 17, 8, 3.2)], held = [[2, 8], [11, 17], [0, 9]];
  const all = range(96, () => { const u = next(), v = next() + next() + next() - 1.5; return [66 + 88 * u, 44 - (u - 0.45) * 26 + v * 26]; });
  const inside = (p) => p[0] < 104 && p[1] < 40;
  return own.map((list, k) => lines(list.filter((_, i) => i < held[k][0] || i > held[k][1]).map(([x, y, h]) => [[x, y], [x, y - h]]), "r") + lines(list.filter((_, i) => i >= held[k][0] && i <= held[k][1]).map(([x, y, h]) => [[x, y], [x, y - h]]), "c") + level(list[0][1] + 1.5, "e", 4, 53)).join("")
    + line([[60, 6], [60, 84]], "e") + dots(all.filter((p) => !inside(p)), "d1") + dots(all.filter(inside), "d3") + lines([[[64, 6], [104, 6]], [[104, 6], [104, 40]], [[104, 40], [64, 40]]], "h");
}

function field() {
  const next = dice(29), near = () => (next() + next() + next() - 1.5) / 1.5, seat = range(11, (i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 11; return [80 + 56 * Math.cos(a), 45 + 31 * Math.sin(a)]; });
  const all = seat.flatMap(([x, y]) => range(15, () => [x + 17 * near(), Math.min(86, Math.max(4, y + 12 * near()))])), hub = [118, 27], own = range(5, (i) => { const a = 0.5 + i * 1.26; return [hub[0] + 15 * Math.cos(a), hub[1] + 10 * Math.sin(a)]; });
  return lines(own.map((p) => [hub, p]), "b") + dots(all.filter((_, i) => i % 5), "d1") + dots(all.filter((_, i) => i % 5 === 0), "d2") + dots([...own, [34, 62], [78, 78], [48, 20]], "d2") + dots([hub, [36, 60], [80, 80]], "d3");
}

function name() {
  const close = [70, 66, 69, 61, 55, 58, 50, 53, 46, 39, 43, 35, 38, 30, 34, 41, 37, 44, 40, 34, 37].map((y, i) => [6 + i * 4.1, y]), next = dice(14), last = close[20];
  const body = [], wick = [];
  for (let i = 1; i < 21; i++) { const x = close[i][0], a = close[i - 1][1], b = close[i][1]; body.push([[x, a], [x, b]]); wick.push([[x, Math.min(a, b) - 1 - 5 * next()], [x, Math.max(a, b) + 1 + 5 * next()]]); }
  const fan = [-1.5, -0.9, -0.4, 0, 0.4, 0.9, 1.5].map((z) => range(9, (i) => [last[0] + 66 * i / 8, last[1] + z * 24 * Math.sqrt(i / 8) - i * 0.6]));
  return level(37, "h", last[0], 156) + lines(wick, "b") + lines(body, "k") + fan.filter((_, i) => i !== 3).map((f) => curve(f, "r")).join("") + curve(fan[3], "c") + dots([last], "d3");
}

function events() {
  const tall = [14, 0, 22, 9, 0, 34, 18, 52, 11, 0, 26, 7, 0, 19, 40, 0, 12, 24, 0, 8], x = (i) => 8 + i * 7.6;
  const up = tall.map((v, i) => [[x(i), 76], [x(i), 76 - v]]).filter((l) => l[0][1] !== l[1][1]);
  return level(76) + lines(range(5, (i) => [[x(i * 4 + 1.5), 76], [x(i * 4 + 1.5), 82]]), "e") + lines(up, "k") + line([[x(7), 76], [x(7), 24]], "c") + dots(up.map((l) => l[1]), "d2") + dots([[x(7), 24]], "d3") + line([[4, 8], [4, 82]], "h");
}

function macro() {
  const now = [58, 47, 41, 37, 33, 29, 22, 20], old = [44, 40, 39, 39, 38, 37, 34, 33], x = [6, 14, 24, 38, 56, 80, 122, 154];
  return range(3, (i) => level(22 + i * 22)).join("") + curve(old.map((y, i) => [x[i], y + 6]), "h") + lines(now.map((y, i) => [[x[i], y + 2], [x[i], old[i] + 6]]), "r") + curve(now.map((y, i) => [x[i], y + 2]), "c") + dots(now.map((y, i) => [x[i], y + 2]), "d2");
}

function positioning() {
  const v = range(27, (i) => 66 * Math.exp(-i * 0.115) + 3);
  return level(80) + lines(v.map((q, i) => [[8 + i * 5.5, 80], [8 + i * 5.5, 80 - q]]).slice(4), "k") + lines(v.slice(0, 4).map((q, i) => [[8 + i * 5.5, 80], [8 + i * 5.5, 80 - q]]), "c") + curve(range(14, (i) => [8 + i * 11, 74 - 62 * (1 - Math.exp(-i * 0.32))]), "b");
}

function political() {
  const rows = [[22, 74], [58, 131], [14, 49], [84, 118], [36, 146], [66, 97]];
  return lines(range(6, (i) => [[4, 10 + i * 14], [156, 10 + i * 14]]), "e") + lines(rows.map(([a, b], i) => [[a, 10 + i * 14], [b, 10 + i * 14]]), "b") + dots(rows.map(([a], i) => [a, 10 + i * 14]), "d2") + dots(rows.map(([, b], i) => [b, 10 + i * 14]), "d3");
}

function draw() {
  const hill = (m, l, r, h) => (x) => 80 - h * Math.exp(-(((x - m) / (x < m ? l : r)) ** 2) / 2), own = hill(88, 22, 30, 58), theirs = hill(64, 19, 19, 68), on = (f) => range(38, (i) => [6 + i * 4, f(6 + i * 4)]);
  return level(80) + lines(on(own).slice(3).map(([x, y]) => [[x, 80], [x, y]]), "r") + curve(on(theirs), "b") + curve(on(own), "c") + dots([[62, own(62)], [124, own(124)]], "d2") + dots([[90, own(90)]], "d3");
}

function strategy() {
  const bell = range(17, (i) => { const u = (i - 8) / 3.1; return [6 + i * 9.25, 82 - 46 * Math.exp(-u * u / 2)]; });
  return level(50) + lines(bell.map(([x, y]) => [[x, 82], [x, y]]), "r") + curve(bell, "b") + line([[4, 66], [46, 66], [74, 20], [98, 20], [126, 66], [156, 66]], "c") + dots([[55.7, 50], [116.3, 50]], "d2") + line([[86, 6], [86, 82]], "h");
}

function desk() {
  const next = dice(31), front = (x) => 78 - 62 * Math.pow((x - 8) / 146, 0.52), all = range(60, () => { const x = 14 + 138 * next(); return [x, front(x) + 4 + (80 - front(x)) * next() * 0.9]; }), edge = [10, 22, 36, 54, 76, 100, 126, 152].map((x) => [x, front(x)]);
  return level(84) + line([[6, 4], [6, 84]], "e") + dots(all, "d1") + curve(edge, "b") + dots(edge, "d2") + dots([edge[4]], "d3");
}

function home(w) {
  const tide = walk(3, 24, 6, w * 0.56, 40, 13, 0.55).map(([x, y]) => [x, Math.min(62, Math.max(14, y))]), end = tide[23], next = dice(6);
  return level(38, "e", 6, w * 0.6) + lines(range(47, (i) => { const k = Math.min(22, Math.floor(i / 2)), t = i / 2 - k, x = tide[k][0] + (tide[k + 1][0] - tide[k][0]) * t; return [[x, 38], [x, tide[k][1] + (tide[k + 1][1] - tide[k][1]) * t]]; }), "r") + curve(tide, "c") + dots([end], "d3") + line([[w * 0.64, 6], [w * 0.64, 84]], "e")
    + range(7, (i) => dots([[w * 0.68, 11 + i * 11.4]], "d2") + line([[w * 0.68 + 8, 11 + i * 11.4], [w * 0.68 + 8 + (w * 0.32 - 16) * (0.92 - i * 0.1), 11 + i * 11.4]], i < 2 ? "c" : "k")).join("") + lines(range(9, (i) => [[6 + i * w * 0.064, 82], [6 + i * w * 0.064, 82 - 4 - 9 * next()]]), "k");
}

function status() {
  const share = [0.97, 0.74, 0.52, 0.41, 0.3, 0.18, 0.09];
  return line([[138, 4], [138, 86]], "h") + lines(share.map((_, i) => [[6, 10 + i * 11.6], [154, 10 + i * 11.6]]), "e") + share.map((v, i) => line([[6, 10 + i * 11.6], [6 + 136 * v, 10 + i * 11.6]], i ? "k" : "c")).join("") + dots(share.slice(1).map((v, i) => [6 + 136 * v, 21.6 + i * 11.6]), "d2") + dots([[6 + 136 * share[0], 10]], "d3");
}

function book() {
  const next = dice(19), paths = range(9, () => { let v = 0; return range(9, (i) => { if (i) v += (next() + next() + next() - 1.5) * 13 + 0.5; return [40 + i * 10.4, 42 - v]; }); });
  const past = walk(8, 6, 6, 40, 47, 8, -1).map(([x, y], i) => [x, i === 5 ? 42 : y]), bell = (y) => 26 * Math.exp(-(((y - 37) / 15) ** 2) / 2);
  return level(42) + line([[40, 6], [40, 84]], "e") + line([[126, 6], [126, 84]], "h") + paths.map((p) => curve(p, "r")).join("") + curve(range(9, (i) => [40 + i * 10.4, 42 - 1.7 * Math.sqrt(i) * 1.2]), "c") + curve(range(9, (i) => [40 + i * 10.4, 42 + 11.4 * Math.sqrt(i)]), "b") + curve(past, "b")
    + lines(range(20, (i) => { const y = 8 + i * 3.8; return [[127, y], [127 + bell(y), y]]; }).filter((l) => l[1][0] - l[0][0] > 1), "k") + curve(range(17, (i) => { const y = 6 + i * 4.8; return [127 + bell(y), y]; }), "b") + dots([[40, 42]], "d3");
}

function work(w) {
  const x = Math.round(w * 0.56), r = w - 4, m = Math.round((x + r) / 2), next = dice(17), tide = walk(9, 20, 12, x - 16, 30, 9, 0.5).map(([a, b]) => [a, Math.min(60, Math.max(14, b))]);
  return line([[4, 4], [r, 4], [r, 86], [4, 86], [4, 4]], "e") + lines([[[x, 4], [x, 86]], [[x, 42], [r, 42]], [[m, 42], [m, 86]], [[4, 68], [x, 68]]], "e") + curve(tide, "c") + dots([tide[tide.length - 1]], "d3")
    + lines(range(7, (i) => { const at = x + 8 + (i * (r - x - 16)) / 6; return [[at, 36], [at, 36 - 5 - 20 * next()]]; }), "b") + lines(range(4, (i) => [[x + 6, 52 + i * 9], [x + 6 + (m - x - 14) * (0.95 - i * 0.2), 52 + i * 9]]), "k") + dots(range(5, () => [m + 8 + (r - m - 16) * next(), 50 + 28 * next()]), "d2") + lines(range(5, (i) => [[12 + (i * (x - 24)) / 4.4, 77], [12 + ((i + 0.6) * (x - 24)) / 4.4, 77]]), "k");
}

const OWN = Object.freeze({ field, screen, draw, work, book });

const ASKED = Object.freeze([
  ["Where is the money going?", [
    ["Market", "/flows/market/", "The tide, sectors and the floor", market],
    ["Flagged now", "/flows/now/", "Every window as it arrives", flagged],
    ["Flow network", "/flows/network/", "Premium from sector to lean", network],
    ["Waterfall", "/flows/waterfall/", "Large prints, falling with time", waterfall, "hasWaterfall"],
    ["Premium ledger", "/flows/ledger/", "Who paid and who received", ledger, "hasLedger"],
    ["Flow Lab", "/flows/flowlab/", "One contract or strike up close", flowlab, "hasFlowLab"],
    ["Rotation", "/flows/rotation/", "Which funds lead and fade", rotation, "hasRotation"],
  ]],
  ["Which names stand out?", [
    ["Bullish", "/flows/long/", "Names that lean up, ranked", () => board(1)],
    ["Bearish", "/flows/short/", "Names that lean down, ranked", () => board(-1)],
    ["Watchlist", "/flows/watch/", "Names close to a side", watch],
    ["Moves", "/flows/moves/", "Against each name's own day", moves, "hasMoves"],
    ["A name", "/flows/ticker/", "Everything about one stock", name],
  ]],
  ["What is coming?", [
    ["Events", "/flows/events/", "Reports, releases and halts", events],
    ["Macro", "/flows/macro/", "Rates, dollar and odds", macro, "hasMacro"],
  ]],
  ["Who else is in it?", [
    ["Positioning", "/flows/positioning/", "Funds, insiders and shorts", positioning, "hasPositioning"],
    ["Political", "/flows/political/", "What Congress disclosed", political],
  ]],
  ["How would I trade it?", [
    ["Strategy", "/flows/strategy/", "Structures for your view", strategy],
    ["Premium desk", "/flows/desk/", "What selling premium pays", desk],
  ]],
  ["What do I hold?", []],
  ["What does it add up to?", [
    ["Home", "/flows/", "The session on one screen, with the Neuron's brief", home],
  ], "rest"],
  ["Is it working?", [
    ["Status", "/flows/status/", "Freshness and limits", status, "owner"],
  ]],
]);

const GROUPS = Object.freeze(ASKED.map(([ask, tools, rest]) => {
  const own = ALONE.filter((p) => p.ask === ask).map((p) => [p.label, p.path, p.line, OWN[p.key], p.key]);
  return [ask, rest ? [...tools, ...own] : [...own, ...tools], rest];
}));

const COLUMNS = 8;

function rowsOf(groups) {
  const best = [[0, 0, 0]];
  for (let end = 1; end <= groups.length; end++) {
    let used = 0;
    for (let from = end - 1; from >= 0; from--) {
      used += groups[from].tools.length;
      if (used > COLUMNS) break;
      const [rows, loose] = best[from], next = [rows + 1, loose + (COLUMNS - used) ** 2, from], held = best[end];
      if (!held || next[0] < held[0] || (next[0] === held[0] && next[1] < held[1])) best[end] = next;
    }
  }
  const rows = [];
  for (let end = groups.length; end > 0; end = best[end][2]) rows.unshift(groups.slice(best[end][2], end));
  return rows;
}

export function atlasGroups(access = {}) {
  const open = GROUPS.map(([ask, tools, rest]) => ({ ask, rest: rest === "rest", tools: tools.filter((t) => !t[4] || access[t[4]] === true) })).filter((g) => g.tools.length);
  return rowsOf(open).flatMap((row) => {
    const held = row.reduce((n, g) => n + g.tools.length, 0), each = Math.floor(COLUMNS / held), left = COLUMNS - each * held, wide = row.find((g) => g.rest) || row.reduce((a, b) => (b.tools.length > a.tools.length ? b : a));
    return row.map((g) => ({ ...g, span: g.tools.length * each + (g === wide ? left : 0) }));
  });
}

function tool([label, href, line2, draw], span) {
  const w = Math.round(W * span + (span - 1) * 12);
  return `
        <li><a class="am-t" href="${href}"><svg viewBox="0 0 ${w} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${draw(w)}</svg><b>${label}</b><span>${line2}</span></a></li>`;
}

export function atlasBody(access = {}) {
  const groups = atlasGroups(access), count = groups.reduce((n, g) => n + g.tools.length, 0);
  return `
  <div class="pn ow am" id="atlas">
    <header class="flows-head pn-head am-head" data-fx-hero>
      <h1 id="fxTitle" data-fx-title>All pages</h1><span class="lx-meta">${count} tools, by the question each one answers</span>
    </header>
    <nav class="am-map" aria-label="Every page, by question">${groups.map((g, i) => `
      <section class="ui-card ui-mod am-q" data-n="${g.tools.length}" data-span="${g.span}" aria-labelledby="am-q${i}">
        <h2 id="am-q${i}">${g.ask}</h2>
        <ul>${g.tools.map((t, k) => tool(t, g.rest && !k ? g.span - g.tools.length + 1 : 1)).join("")}
        </ul>
      </section>`).join("")}
    </nav>
  </div>`;
}
