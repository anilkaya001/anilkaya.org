import { ALONE, placeAfter } from "./flows-alone.js";

export const ART = Object.freeze({ W: 320, H: 180 });

const { W, H } = ART;
const n1 = (v) => String(Math.round(10 * v) / 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function normals(seed) {
  const r = rng(seed);
  return () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

const line = (pts) => pts.map((p, i) => (i ? "L" : "M") + n1(p[0]) + " " + n1(p[1])).join("");
const path = (cls, d) => (d ? `<path class="${cls}" d="${d}"/>` : "");
const lit = (d, tone = "w") => `<path class="ab-h ab-${tone}" d="${d}"/>` + `<path class="ab-c ab-${tone}" d="${d}"/>`;
const dot = (x, y, r, tone = "w") => `<circle class="ab-o ab-${tone}" cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * 2.6)}"/><circle class="ab-d ab-${tone}" cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}"/>`;
const box = (x, y, w, h) => `M${n1(x)} ${n1(y)}h${n1(w)}v${n1(h)}h${n1(-w)}z`;
const svg = (body) => `<svg class="ab-art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${body}</svg>`;

export function tideDays(count = 63, seed = 21) {
  const z = normals(seed), days = [];
  let net = 0, level = 0;
  for (let i = 0; i < count; i++) {
    net = 0.35 * net + z();
    level += 0.55 * net + 0.5 * z();
    days.push({ net, level });
  }
  return days;
}
function home() {
  const days = tideDays(), step = (W - 10) / days.length, top = Math.max(...days.map((d) => Math.abs(d.net)));
  const lo = Math.min(...days.map((d) => d.level)), hi = Math.max(...days.map((d) => d.level));
  const x = (i) => (i + 0.5) * step, y = (v) => 24 + (1 - (v - lo) / (hi - lo)) * 74;
  const bars = (sign) => days.map((d, i) => (Math.sign(d.net) === sign ? `M${n1(x(i))} 140v${n1(-d.net / top * 28)}` : "")).join("");
  const last = days[days.length - 1];
  return path("ab-r", `M0 140H${W}`) + path("ab-b ab-u", bars(1)) + path("ab-b ab-n", bars(-1)) + lit(line(days.map((d, i) => [x(i), y(d.level)]))) + dot(x(days.length - 1), y(last.level), 2.6);
}

export function boardRows(seed = 8) {
  const z = normals(seed);
  return [0.92, 0.81, 0.64, -0.58, -0.77, -0.9].map((score) => {
    let v = 0;
    return { score, walk: Array.from({ length: 26 }, () => (v += 0.32 * score + z() * 0.8)) };
  });
}
function boards() {
  return boardRows().map((r, i) => {
    const y = 28 + i * 25, lo = Math.min(...r.walk), hi = Math.max(...r.walk), tone = r.score > 0 ? "u" : "n";
    return path("ab-r", `M16 ${y + 12.5}H304`) + path("ab-t", line(r.walk.map((v, k) => [58 + k * 4.2, y + 8 - (v - lo) / (hi - lo) * 16]))) +
      path("ab-f", box(18, y - 6, 12, 12) + box(36, y - 2, 14, 4)) + lit(`M236 ${y}H${n1(236 + r.score * 62)}`, tone);
  }).join("") + path("ab-r", "M236 14V166");
}

export function floorHeights(seed = 5) {
  const r = rng(seed);
  return [[8, 30, 62], [6, 78, 58], [5, 130, 54]].map(([count, base, tall]) => ({ base, items: Array.from({ length: count }, (_, i) => ({ h: tall * Math.exp(-0.34 * i) * (0.8 + 0.3 * r()) + 8, lean: r() - 0.45 })) }));
}
function market() {
  return floorHeights().map((row, k) => {
    const inset = 44 - k * 18, wide = (W - 2 * inset) / row.items.length, foot = row.base + 34;
    return path("ab-r", `M${inset - 10} ${foot}H${W - inset + 10}`) + row.items.map((p, i) => {
      const w = wide * 0.52, x = inset + i * wide + (wide - w) / 2, tall = Math.min(p.h * 0.62, foot - 8), tone = Math.abs(p.lean) < 0.08 ? "w" : p.lean > 0 ? "u" : "n";
      return `<path class="ab-g ab-${tone}" d="${box(x, foot - tall, w, tall)}"/>` + lit(`M${n1(x)} ${n1(foot - tall)}h${n1(w)}`, tone);
    }).join("");
  }).join("");
}

export function screenCloud(seed = 29) {
  const z = normals(seed);
  return Array.from({ length: 90 }, () => { const a = z(), b = -0.45 * a + 0.9 * z(); return { a: clamp(a, -2.6, 2.6), b: clamp(b, -2.6, 2.6) }; });
}
export const SCREEN_ASK = Object.freeze({ a: -0.35, b: 0.2 });
const asked = (d) => d.a < SCREEN_ASK.a && d.b > SCREEN_ASK.b;
export function screenBins(key, count = 16) {
  const bins = Array.from({ length: count }, () => ({ all: 0, held: 0 }));
  for (const d of screenCloud()) { const bin = bins[Math.min(count - 1, Math.floor((d[key] + 2.6) / 5.2 * count))]; bin.all++; if (asked(d)) bin.held++; }
  return bins;
}
function screen() {
  const cloud = screenCloud(), x = (v) => 214 + v * 35, y = (v) => 90 - v * 28;
  const strip = (key, foot) => {
    const bins = screenBins(key), top = Math.max(...bins.map((b) => b.all)), tall = (n) => n / top * 50, up = (k) => bins.map((b, i) => (b[k] ? `M${20 + i * 6} ${foot}v${n1(-tall(b[k]))}` : "")).join("");
    return path("ab-r", `M16 ${foot}H114`) + path("ab-t", up("all")) + lit(up("held"));
  };
  const ring = (r) => (d) => `M${n1(x(d.a) - r)} ${n1(y(d.b))}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  return strip("a", 80) + strip("b", 158) + path("ab-k", `M${n1(x(SCREEN_ASK.a))} 14V166M124 ${n1(y(SCREEN_ASK.b))}H306`) + path("ab-p", cloud.filter((d) => !asked(d)).map(ring(1.4)).join("")) +
    path("ab-o ab-w", cloud.filter(asked).map(ring(5)).join("")) + path("ab-d ab-w", cloud.filter(asked).map(ring(1.9)).join(""));
}

export function moveDots(seed = 17) {
  const z = normals(seed);
  return Array.from({ length: 120 }, () => {
    const a = z(), raw = a / Math.sqrt((z() ** 2 + z() ** 2 + z() ** 2 + z() ** 2) / 4), t = 4.4 * Math.tanh(raw / 4.4);
    return { t, m: clamp(Math.abs(t) * 0.55 * Math.exp(0.28 * z()), 0.02, 2.9), s: Math.exp(0.6 * z()) };
  });
}
function moves() {
  const x = (t) => 160 + t * 34, y = (m) => 162 - m * 50;
  const dots = moveDots(), far = dots.filter((d) => Math.abs(d.t) >= 2.4).sort((a, b) => Math.abs(b.t) - Math.abs(a.t)).slice(0, 5);
  const plain = (sign) => dots.filter((d) => !far.includes(d) && Math.sign(d.t) === sign).map((d) => { const r = clamp(1.1 * Math.sqrt(d.s), 0.7, 2.6); return `M${n1(x(d.t) - r)} ${n1(y(d.m))}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0`; }).join("");
  return path("ab-r", `M0 162H${W}M160 18V162`) + path("ab-k", `M${x(-2)} 18V162M${x(2)} 18V162M0 ${y(1)}H${W}`) + path("ab-p ab-u", plain(1)) + path("ab-p ab-n", plain(-1)) +
    far.map((d) => dot(x(d.t), y(d.m), 2.8, d.t > 0 ? "u" : "n")).join("");
}

export function rotationTrails(seed = 3) {
  const r = rng(seed);
  return Array.from({ length: 6 }, (_, k) => {
    const phase = k * 1.05 + r() * 0.5, size = 0.55 + 0.45 * r();
    return Array.from({ length: 9 }, (_, i) => { const a = phase - 0.17 * i, s = size * Math.exp(-0.05 * (8 - i)); return [s * Math.cos(a), s * Math.sin(a)]; });
  });
}
function rotation() {
  const at = ([x, y]) => [160 + x * 118, 90 - y * 66];
  return path("ab-r", `M0 90H${W}M160 0V${H}`) + rotationTrails().map((t) => {
    const p = t.map(at), head = p[p.length - 1], tone = t[8][0] > 0 && t[8][1] > 0 ? "u" : t[8][0] < 0 && t[8][1] < 0 ? "n" : "w";
    return path("ab-t", line(p)) + lit(line(p.slice(5)), tone) + dot(head[0], head[1], 2.8, tone);
  }).join("");
}

export function flowCells(seed = 9) {
  const r = rng(seed), cells = [];
  for (let c = 0; c < 20; c++) {
    const middle = 4 + 1.8 * Math.sin(c / 4.4);
    for (let k = 0; k < 9; k++) {
      const size = Math.exp(-((k - middle) ** 2) / 2.6) * (0.35 + 0.65 * r());
      cells.push({ c, k, size, up: r() < 0.5 + 0.28 * Math.sin(c / 3) });
    }
  }
  return cells;
}
function flowlab() {
  const w = (W - 32) / 20, h = 15.4, by = new Map();
  for (const q of flowCells()) {
    const level = Math.min(5, Math.floor(q.size * 6));
    if (!level) continue;
    const key = (q.up ? "u" : "n") + " ab-l" + level;
    by.set(key, (by.get(key) || "") + box(16 + q.c * w, 20 + q.k * h, w - 1.6, h - 1.6));
  }
  return [...by].map(([key, d]) => path("ab-q ab-" + key, d)).join("") + path("ab-r", `M16 ${n1(20 + 9 * h + 4)}H${W - 16}`);
}

export function ledgerBook() {
  const rows = [34, 21, 17, 28], cols = [41, 32, 27];
  const cells = rows.map((r, i) => cols.map((c, j) => (j < cols.length - 1 ? Math.round(r * c / 100) : 0)));
  cells.forEach((row, i) => { row[2] = rows[i] - row[0] - row[1]; });
  return { rows, cols: cols.map((_, j) => cells.reduce((s, row) => s + row[j], 0)), cells };
}
function ledger() {
  const { rows, cols, cells } = ledgerBook(), k = 1.18, gap = 9, tone = ["u", "n", "n", "u"];
  const span = (list) => { let y = (H - list.reduce((a, b) => a + b, 0) * k - gap * (list.length - 1)) / 2; return list.map((v) => { const at = y; y += v * k + gap; return at; }); };
  const L = span(rows), R = span(cols), from = [...L], to = [...R];
  let out = "";
  cells.forEach((row, i) => row.forEach((v, j) => {
    const a = from[i], b = to[j], t = v * k;
    from[i] += t; to[j] += t;
    if (v) out += path(`ab-v ab-${tone[i]}`, `M36 ${n1(a)}C150 ${n1(a)} 170 ${n1(b)} 284 ${n1(b)}V${n1(b + t)}C170 ${n1(b + t)} 150 ${n1(a + t)} 36 ${n1(a + t)}z`);
  }));
  return out + rows.map((v, i) => lit(`M34 ${n1(L[i])}v${n1(v * k)}`, tone[i])).join("") + cols.map((v, j) => lit(`M286 ${n1(R[j])}v${n1(v * k)}`)).join("");
}

export const nelsonSiegel = (t, [b0, b1, b2, l]) => { const q = t / l, f = (1 - Math.exp(-q)) / q; return b0 + b1 * f + b2 * (f - Math.exp(-q)); };
export const TENORS = Object.freeze([0.25, 0.5, 1, 2, 3, 5, 7, 10, 20, 30]);
export const CURVES = Object.freeze({ now: Object.freeze([5.1, -0.9, -1.6, 1.8]), month: Object.freeze([4.85, -0.55, -1.7, 1.8]), year: Object.freeze([4.3, 0.9, -2.2, 2.2]) });
function macro() {
  const x = (t) => 22 + (Math.log(t) - Math.log(0.25)) / (Math.log(30) - Math.log(0.25)) * 276, y = (v) => 158 - (v - 3) / 2.3 * 128;
  const curve = (c) => line(Array.from({ length: 41 }, (_, i) => 0.25 * Math.exp(i / 40 * Math.log(120))).map((t) => [x(t), y(nelsonSiegel(t, c))]));
  return path("ab-r", `M0 158H${W}`) + path("ab-k", [2, 10].map((t) => `M${n1(x(t))} 18V158`).join("")) + path("ab-t ab-dim", curve(CURVES.year)) + path("ab-k", curve(CURVES.month)) + lit(curve(CURVES.now)) +
    TENORS.map((t) => dot(x(t), y(nelsonSiegel(t, CURVES.now)), 1.8)).join("");
}

export function reportRows(seed = 12) {
  const r = rng(seed), z = normals(seed + 1);
  return [0, 1, 1, 2, 4, 5, 5, 6, 8].map((day, i) => ({ x: day + (i ? 0.32 * (r() - 0.5) : 0), priced: 0.35 + 0.65 * r(), was: clamp(z() * 0.62, -1.35, 1.35) }));
}
function events() {
  const x = (d) => 34 + d * 31.5;
  return path("ab-r", `M0 92H${W}`) + reportRows().map((e) => {
    const h = e.priced * 58, past = Math.abs(e.was) > 1;
    return path("ab-t", `M${n1(x(e.x) - 5)} ${n1(92 - h)}h10M${n1(x(e.x) - 5)} ${n1(92 + h)}h10M${n1(x(e.x))} ${n1(92 - h)}V${n1(92 + h)}`) + dot(x(e.x), 92 - e.was * h, past ? 3 : 2.2, past ? (e.was > 0 ? "u" : "n") : "w");
  }).join("") + path("ab-k", "M18 18V166");
}

export function squares(weights, x, y, w, h) {
  const out = [];
  const total = weights.reduce((a, b) => a + b, 0);
  let left = weights.map((v) => v / total * w * h);
  while (left.length) {
    const wide = w >= h, side = wide ? h : w;
    let take = 1;
    const worst = (n) => { const s = left.slice(0, n), sum = s.reduce((a, b) => a + b, 0), deep = sum / side; return Math.max(...s.map((v) => { const len = v / deep; return Math.max(len / deep, deep / len); })); };
    while (take < left.length && worst(take + 1) <= worst(take)) take++;
    const row = left.slice(0, take), deep = row.reduce((a, b) => a + b, 0) / side;
    let at = 0;
    for (const v of row) { const len = v / deep; out.push(wide ? [x, y + at, deep, len] : [x + at, y, len, deep]); at += len; }
    if (wide) { x += deep; w -= deep; } else { y += deep; h -= deep; }
    left = left.slice(take);
  }
  return out;
}
export const FILINGS = Object.freeze([34, 26, 19, 16, 13, 11, 9, 8, 6, 5, 4, 4, 3, 2]);
function political() {
  const tone = ["u", "n", "u", "w", "n", "u", "w", "n", "u", "n", "w", "u", "n", "w"];
  return squares(FILINGS.map(Math.sqrt), 14, 14, W - 28, H - 28).map(([x, y, w, h], i) =>
    `<rect class="ab-m ab-${tone[i]}" x="${n1(x + 1.5)}" y="${n1(y + 1.5)}" width="${n1(w - 3)}" height="${n1(h - 3)}" rx="4"/>` + lit(`M${n1(x + 5)} ${n1(y + h - 4)}h${n1((w - 10) * [0.9, 0.55, 0.7, 0.4, 0.8, 0.3, 0.5][i % 7])}`, tone[i])).join("");
}

export const SECTORS = Object.freeze([0.92, 0.7, 0.46, 0.31, 0.12, -0.09, -0.24, -0.4, -0.61, -0.86]);
function positioning() {
  return path("ab-r", "M160 12V168") + SECTORS.map((v, i) => {
    const y = 20 + i * 15.6, tone = v > 0 ? "u" : "n", x = 160 + v * 126;
    return path(`ab-g ab-${tone}`, box(Math.min(160, x), y - 4, Math.abs(x - 160), 8)) + lit(`M${n1(x)} ${n1(y - 4)}v8`, tone);
  }).join("");
}

export function candleRun(seed = 31, count = 34) {
  const z = normals(seed), out = [];
  let c = 100;
  for (let i = 0; i < count; i++) { const o = c, drift = i < 20 ? 0.35 : -0.25; c = o + drift + 1.5 * z(); out.push({ o, c, h: Math.max(o, c) + Math.abs(z()) * 0.8, l: Math.min(o, c) - Math.abs(z()) * 0.8 }); }
  return out;
}
export const fan = (days, sd, q) => q * sd * Math.sqrt(days);
function ticker() {
  const run = candleRun(), last = run[run.length - 1].c, reach = fan(20, 1.15, 1.64) + 1.5, lo = Math.min(last - reach, ...run.map((b) => b.l - 1.5)), hi = Math.max(last + reach, ...run.map((b) => b.h + 1.5));
  const x = (i) => 12 + i * 5.7, y = (v) => 14 + (hi - v) / (hi - lo) * 150, x0 = x(run.length - 1) + 3, xf = (d) => x0 + d * (W - x0) / 20;
  const part = (up) => run.map((b, i) => ((b.c >= b.o) === up ? `M${n1(x(i))} ${n1(y(b.h))}V${n1(y(b.l))}` : "")).join("");
  const body = (up) => run.map((b, i) => ((b.c >= b.o) === up ? box(x(i) - 1.7, y(Math.max(b.o, b.c)), 3.4, Math.max(0.8, Math.abs(y(b.o) - y(b.c)))) : "")).join("");
  const band = (q) => { const days = Array.from({ length: 21 }, (_, d) => d); return line([...days.map((d) => [xf(d), y(last + fan(d, 1.15, q))]), ...days.reverse().map((d) => [xf(d), y(last - fan(d, 1.15, q))])]) + "z"; };
  return path("ab-e ab-u", part(true)) + path("ab-e ab-n", part(false)) + path("ab-y ab-u", body(true)) + path("ab-y ab-n", body(false)) +
    path("ab-a", band(1.64)) + path("ab-a", band(1)) + path("ab-a", band(0.5)) + path("ab-k", `M${n1(x0)} ${n1(y(last))}H${W}`) + dot(x0 - 3, y(last), 2.4);
}

export const density = (s, f = 100, v = 0.16) => Math.exp(-((Math.log(s / f) + v * v / 2) ** 2) / (2 * v * v)) / (s * v * Math.sqrt(2 * Math.PI));
export const condor = (s, [a, b, c, d] = [80, 90, 111, 121], credit = 4) => credit - Math.max(0, b - s) + Math.max(0, a - s) - Math.max(0, s - c) + Math.max(0, s - d);
function strategy() {
  const S = Array.from({ length: 97 }, (_, i) => 62 + i * 0.8), x = (s) => (s - 62) / 76.8 * W, top = Math.max(...S.map((s) => density(s)));
  const y = (p) => 98 - p * 8.4, hill = line([[0, 160], ...S.map((s) => [x(s), 160 - density(s) / top * 118]), [W, 160]]) + "z";
  const zero = [86, 115], piece = (a, b) => line([a, ...[80, 90, 111, 121].filter((k) => k > a && k < b), b].map((s) => [x(s), y(condor(s))]));
  return path("ab-a ab-hill", hill) + path("ab-r", `M0 160H${W}`) + path("ab-k", `M0 98H${W}`) + lit(piece(62, zero[0]), "n") + lit(piece(zero[0], zero[1])) + lit(piece(zero[1], 138.8), "n") + zero.map((s) => dot(x(s), 98, 2.2)).join("");
}

export const VIEW = Object.freeze({ lights: 88, pitch: 11, base: 160 });
const bent = (x, m, l, r) => 2 / ((l + r) * Math.sqrt(2 * Math.PI)) * Math.exp(-(((x - m) / (x < m ? l : r)) ** 2) / 2);
export const ownView = (x) => bent(x, 178, 42, 66), oldView = (x) => bent(x, 138, 38, 38);
export function viewLights() {
  const { lights, pitch, base } = VIEW, out = [];
  let sum = 0, put = 0;
  for (let x = pitch / 2; x < W; x += pitch) {
    for (let i = 0; i < pitch; i++) sum += ownView(x - pitch / 2 + i + 0.5);
    for (let row = 0; put < Math.round(sum * lights); put++, row++) out.push({ x, y: base - (row + 0.5) * pitch });
  }
  return out;
}
function draw() {
  const { lights, pitch, base } = VIEW, tall = lights * pitch * pitch, up = (f) => line(Array.from({ length: 41 }, (_, i) => [i * 8, f(i * 8) * tall]).filter(([x, high]) => x % W === 0 || high > 0.3).map(([x, high]) => [x, base - high]));
  const own = viewLights().map((d, i, all) => (i && all[i - 1].x === d.x ? `m0-${pitch}h0` : `M${n1(d.x)} ${n1(d.y)}h0`)).join("");
  return path("ab-r", `M0 ${base}H${W}`) + path("ab-t", up(oldView)) + path("ab-w", own) + lit(up(ownView)) + [124, 186, 264].map((x) => dot(x, base - ownView(x) * tall, 3)).join("");
}

export const frontier = (r) => 1 - Math.exp(-2.6 * r);
export function deskDots(seed = 23) {
  const r = rng(seed);
  return Array.from({ length: 74 }, () => { const a = 0.04 + 0.92 * r(); return [a, frontier(a) * (0.28 + 0.66 * Math.sqrt(r()))]; });
}
function desk() {
  const x = (r) => 20 + r * 280, y = (v) => 160 - v * 138, on = [0.08, 0.17, 0.27, 0.38, 0.52, 0.68, 0.86];
  const cloud = deskDots().map(([a, b]) => `M${n1(x(a) - 1.4)} ${n1(y(b))}a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0`).join("");
  return path("ab-r", `M0 160H${W}`) + path("ab-p", cloud) + lit(line(Array.from({ length: 40 }, (_, i) => [x(i / 39), y(frontier(i / 39))]))) + on.map((r) => dot(x(r), y(frontier(r)), r === 0.38 ? 3.4 : 1.8, r === 0.38 ? "u" : "w")).join("") + path("ab-k", `M${n1(x(0.38))} ${n1(y(frontier(0.38)))}V160`);
}

function ask() {
  const days = tideDays(40, 77).map((d) => d.level), lo = Math.min(...days), hi = Math.max(...days), p = days.map((v, i) => [38 + i * 6.25, 156 - (v - lo) / (hi - lo) * 66]);
  return `<rect class="ab-m" x="24" y="22" width="272" height="34" rx="9"/>` + `<g transform="translate(34 30) scale(.75)">${lit("M4 19.5V4.5c0-1.6 2-2.1 2.9-.8l10.2 16.6c.9 1.3 2.9.8 2.9-.8V4.5")}</g>` + path("ab-f", box(62, 36.5, 46, 5) + box(113, 36.5, 28, 5) + box(146, 36.5, 38, 5)) + lit("M190 32v14") +
    path("ab-r", "M24 164H296") + lit(line(p)) + dot(p[14][0], p[14][1], 3) + dot(p[39][0], p[39][1], 3);
}

export function fallStreaks(seed = 41) {
  const r = rng(seed);
  return Array.from({ length: 64 }, () => ({ x: 8 + 304 * r(), y: 10 + 150 * r() ** 0.9, score: Math.exp(-2.2 * r()) }));
}
function waterfall() {
  const parts = [["", 0, 0.35], ["ab-u", 0.35, 0.62]].map(([tone, a, b]) => path("ab-s " + tone, fallStreaks().filter((s) => s.score >= a && s.score < b).map((s) => `M${n1(s.x)} ${n1(s.y)}v${n1(6 + 20 * s.score)}`).join(""))).join("");
  const strong = fallStreaks().filter((s) => s.score >= 0.62);
  return parts + strong.map((s) => { const y = s.y + 6 + 20 * s.score; return lit(`M${n1(s.x)} ${n1(s.y)}V${n1(y)}`, "u") + dot(s.x, y, 2.2, "u"); }).join("");
}

export function fieldLights(seed = 26) {
  const z = normals(seed), r = rng(seed + 1);
  return Array.from({ length: 11 }, (_, k) => {
    const a = -Math.PI / 2 + k * 2 * Math.PI / 11, x = 160 + 112 * Math.cos(a), y = 90 + 58 * Math.sin(a);
    return Array.from({ length: 13 }, (_, i) => ({ x: clamp(x + 17 * z(), 5, W - 5), y: clamp(y + 12 * z(), 5, H - 5), s: r() ** 3, lead: i === 0 }));
  });
}
function field() {
  const sectors = fieldLights(), round = (q, s) => { const w = clamp(0.7 + 2.2 * s, 0.7, 2.6); return `M${n1(q.x - w)} ${n1(q.y)}a${n1(w)} ${n1(w)} 0 1 0 ${n1(2 * w)} 0a${n1(w)} ${n1(w)} 0 1 0 ${n1(-2 * w)} 0`; };
  const hub = sectors[2][0], own = [...sectors[2].slice(1)].sort((a, b) => Math.hypot(a.x - hub.x, a.y - hub.y) - Math.hypot(b.x - hub.x, b.y - hub.y)).slice(0, 5);
  return path("ab-k", own.map((q) => `M${n1(hub.x)} ${n1(hub.y)}L${n1(q.x)} ${n1(q.y)}`).join("")) + path("ab-p", sectors.flat().filter((q) => q !== hub).map((q) => round(q, q.s)).join("")) +
    [[0, "u"], [4, "n"], [6, "u"], [8, "n"]].map(([k, tone]) => dot(sectors[k][0].x, sectors[k][0].y, 2.6, tone)).join("") + dot(hub.x, hub.y, 3.4);
}
export const PANES = Object.freeze([[3, 0, 0], [1.3, 0, 1], [1, 0, 1], [1.5, 1, 0], [1.2, 1, 1]].map((p) => Object.freeze(p)));
export function workPanes(x0 = 10, y0 = 10, w = W - 20, h = H - 20) {
  const heavy = (f) => PANES.filter(f).reduce((a, p) => a + p[0], 0), all = heavy(() => true), out = [];
  let x = x0;
  for (const c of [0, 1]) {
    const wide = (w * heavy((p) => p[1] === c)) / all;
    let y = y0;
    for (const r of [0, 1]) {
      const row = PANES.filter((p) => p[1] === c && p[2] === r), sum = row.reduce((a, p) => a + p[0], 0);
      const tall = (h * sum) / heavy((p) => p[1] === c);
      let at = x;
      for (const p of row) { out.push({ x: at, y, w: (wide * p[0]) / sum, h: tall, share: p[0] / all }); at += (wide * p[0]) / sum; }
      y += tall;
    }
    x += wide;
  }
  return out;
}
function work() {
  const [a, b, c, d, e] = workPanes(), next = rng(29), days = tideDays(34, 23).map((q) => q.level), lo = Math.min(...days), hi = Math.max(...days);
  const tide = days.map((v, i) => [a.x + 10 + (i * (a.w - 20)) / 33, a.y + a.h - 12 - ((v - lo) / (hi - lo)) * (a.h - 28)]), hill = Array.from({ length: 25 }, (_, i) => { const u = (i - 12) / 4.4; return [d.x + 8 + (i * (d.w - 16)) / 24, d.y + d.h - 10 - (d.h - 26) * Math.exp((-u * u) / 2)]; });
  const bars = Array.from({ length: 8 }, (_, i) => `M${n1(b.x + 12 + (i * (b.w - 24)) / 7)} ${n1(b.y + b.h - 9)}v${n1(-(6 + (b.h - 24) * next()))}`).join(""), rows = Array.from({ length: 5 }, (_, i) => `M${n1(e.x + 10)} ${n1(e.y + 13 + (i * (e.h - 24)) / 4)}h${n1((e.w - 20) * (0.92 - i * 0.16))}`).join("");
  return path("ab-r", [a, b, c, d, e].map((q) => box(q.x, q.y, q.w, q.h)).join("")) + path("ab-b ab-u", bars) + path("ab-k", rows) + lit(line(tide)) + path("ab-a ab-hill", line([[hill[0][0], d.y + d.h - 10], ...hill, [hill[24][0], d.y + d.h - 10]]) + "z") + path("ab-c ab-w", line(hill))
    + dot(tide[33][0], tide[33][1], 2.6) + Array.from({ length: 5 }, () => dot(c.x + 12 + (c.w - 24) * next(), c.y + 12 + (c.h - 24) * next(), 1.8)).join("");
}

const BOOK_DAYS = 21;
export function bookPaths(seed = 29, count = 11, days = BOOK_DAYS) {
  const z = normals(seed);
  return Array.from({ length: count }, () => { let v = 0; return [0, ...Array.from({ length: days }, () => (v += 0.06 + z()))]; });
}
function book() {
  const paths = bookPaths(), x = (d) => 70 + d * 8.4, y = (v) => clamp(88 - v * 5.2, 8, 172), end = x(BOOK_DAYS), sd = Math.sqrt(BOOK_DAYS), mid = BOOK_DAYS * 0.06, bell = (v) => 52 * Math.exp(-(((v - mid) / sd) ** 2) / 2);
  const line95 = (q) => line([0, 0.5, 1, 2, 4, 7, 11, 16, BOOK_DAYS].map((d) => [x(d), y(0.06 * d + q * Math.sqrt(d))])), side = (from, to) => { const steps = Array.from({ length: 15 }, (_, i) => from + (to - from) * i / 14); return line([[end, y(from)], ...steps.map((v) => [end + bell(v), y(v)]), [end, y(to)]]) + "z"; }, cut = mid - 1.645 * sd;
  return path("ab-r", `M0 ${n1(y(0))}H${W}`) + path("ab-k", `M${n1(end)} 12V168M70 12V168`) + paths.map((p) => path("ab-t ab-dim", line(p.map((v, d) => [x(d), y(v)]).filter((_, d) => d % 3 === 0)))).join("") + path("ab-t", line(candleRun(7, 7).map((b, i, all) => [6 + i * 10.6, 88 - (b.c - all[6].c) * 5]))) +
    path("ab-g ab-n", side(cut - 1.6 * sd, cut)) + path("ab-g ab-w", side(cut, mid + 3 * sd)) + lit(line95(-1.645), "n") + lit(line95(0)) + dot(70, 88, 2.8) + dot(end, y(cut), 2.6, "n");
}

const DRAW = Object.freeze({ home, waterfall, boards, screen, market, moves, field, rotation, flowlab, ledger, macro, events, political, positioning, ticker, work, draw, strategy, desk, book, ask });

const PLATES = [
  ["ticker", "Ticker", "One name: price, dealer gamma, volatility, flow and a written reading."],
  ["home", "Home", "The session on one screen: the tide, its leaders and who reports next."],
  ["market", "Market", "Where the session's premium went, by class, sector and index."],
  ["waterfall", "Waterfall", "Option prints scored by a stated rule as they print. A flag is a shape in the prints, not a claim about who traded."],
  ["boards", "Boards", "Names whose flow leans bullish or bearish, and those that nearly qualified (the Watchlist)."],
  ["moves", "Moves", "Every move against the name's typical day and the day its options implied."],
  ["rotation", "Rotation", "Twelve funds by price: how far from their norm, and how fast."],
  ["flowlab", "Flow Lab", "The contracts behind a name's flow: strikes, minutes, prints and venues."],
  ["ledger", "Ledger", "Flagged premium as a closed ledger: every row and column sums to zero."],
  ["macro", "Macro", "Rates, currencies, commodities, crypto and futures, with odds beside each release."],
  ["events", "Events", "Who reports next, and the move each report is priced for."],
  ["political", "Political", "What members of Congress disclosed, in the ranges they file."],
  ["positioning", "Positioning", "How 13F filers moved between sectors, and where insiders and shorts stand."],
  ["strategy", "Strategy", "A structure priced on the name's own smile, over the density it implies."],
  ["desk", "Premium desk", "Every premium sale ranked by what it pays for its collateral."],
  ["ask", "Ask", "A question answered from the published figures, each one cited."],
];
export const TOOLS = Object.freeze(ALONE.reduce((list, p) => placeAfter(list, p.plate, [p.key, p.label, p.said], (row) => row[0]), PLATES).map((row) => Object.freeze(row)));

export const drawing = (id) => (Object.hasOwn(DRAW, id) ? svg(DRAW[id]()) : "");
let held = null;
export function toolPlates(shown) {
  if (!held) held = new Map(TOOLS.map(([id, name, said]) => [id, `<li><strong>${name}</strong> <span>${said.replaceAll("'", "&#39;")}</span>${drawing(id)}</li>`]));
  return TOOLS.filter(([id]) => shown(id)).map(([id]) => "\n      " + held.get(id)).join("");
}
