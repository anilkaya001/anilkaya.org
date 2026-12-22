import { BOOK_RISK, chanceOf, chanceRange, lossRange, quantile, shareBelow } from "./flows-book-risk.js";

export const PICTURE = Object.freeze({ PAST_EACH: 3, PAST_LEAST: 2, SMALL: 560, BANDS: 256, LINES: Object.freeze([0.05, 0.25, 0.5, 0.75, 0.95]), EDGE: 0.02, KEY: 0.62, SOFT: 0.035, SOFT_FIRST: 0.08, NEAR: 5, EACH: 16, SUB: 6, LABEL: 15, STEPS: 48, NOTE: Object.freeze([8, 16, 24, 32, 40, 48, -6, -14, -22, -30]) });

export const bandsOf = (sorted, n = PICTURE.BANDS) => {
  const out = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) out[i] = i === 0 ? sorted[0] : i === n ? sorted[sorted.length - 1] : quantile(sorted, i / n);
  return out;
};

export function evenBands(q, near = PICTURE.NEAR, each = PICTURE.EACH) {
  const n = q.length - 1, tiny = (q[n] - q[0]) * 1e-6, out = Float64Array.from(q);
  for (let from = 0; from < n;) {
    if (!(q[from + 1] - q[from] > tiny)) { from++; continue; }
    let to = from;
    while (to < n && q[to + 1] - q[to] > tiny) to++;
    const sums = new Float64Array(to - from + 1);
    for (let i = from; i < to; i++) sums[i - from + 1] = sums[i - from] + Math.log(q[i + 1] - q[i]);
    const even = (i) => { const k = Math.min(near, i - from, to - 1 - i); return Math.exp((sums[i + k + 1 - from] - sums[i - k - from]) / (2 * k + 1)); };
    for (let start = from; start < to;) {
      const end = to - start < 1.5 * each ? to : start + each;
      let sum = 0;
      for (let i = start; i < end; i++) sum += even(i);
      const scale = (q[end] - q[start]) / sum;
      for (let i = start, y = q[start]; i < end - 1; i++) { y += even(i) * scale; out[i + 1] = y; }
      start = end;
    }
    from = to;
  }
  return out;
}

export function framesOf(field, last) {
  const zero = new Float64Array(PICTURE.BANDS + 1), out = [{ at: 0, q: zero, s: zero, node: -1 }];
  field.nodes.forEach((n, i) => { if (n.at <= last + 1e-9) { const q = bandsOf(field.sorted[i]); out.push({ at: n.at, q, s: evenBands(q), node: i }); } });
  return out;
}

export function between(frames, at) {
  const top = frames[frames.length - 1];
  if (at >= top.at) return { a: top, b: top, f: 0 };
  let i = 1;
  while (frames[i].at < at) i++;
  const a = frames[i - 1], b = frames[i], root = Math.sqrt;
  return { a, b, f: a.at === b.at ? 1 : (root(Math.max(0, at)) - root(a.at)) / (root(b.at) - root(a.at)) };
}

export function quantileAt(frames, at, p) {
  const { a, b, f } = between(frames, at), u = p * PICTURE.BANDS, i = Math.min(PICTURE.BANDS - 1, Math.floor(u)), g = u - i, read = (q) => q[i] + g * (q[i + 1] - q[i]);
  return (1 - f) * read(a.q) + f * read(b.q);
}

const nodeAt = (frames, at) => frames.find((x) => x.node >= 0 && Math.abs(x.at - at) < 1e-9) || null;

export const pastCount = (last, have) => Math.min(have, Math.max(PICTURE.PAST_LEAST, Math.round(last / PICTURE.PAST_EACH)));

export function rangeAt(field, frames, range, at, y) {
  const hit = range ? nodeAt(frames, at) : null;
  return hit ? chanceRange(range, hit.node, y, chanceOf(field.sorted[hit.node], y).below) : null;
}
export function someClose(frames, reach, at, y, down) {
  const hit = reach ? nodeAt(frames, at) : null;
  return hit ? (down ? shareBelow(reach[hit.node].low, y) : 1 - shareBelow(reach[hit.node].high, y)) : null;
}
export function tailRange(frames, range, at, tail) {
  const hit = range ? nodeAt(frames, at) : null;
  return hit ? lossRange(range, hit.node, tail.es, true) : null;
}

export function chanceAt(field, frames, at, y) {
  const hit = nodeAt(frames, at);
  if (hit) return chanceOf(field.sorted[hit.node], y);
  const { a, b, f } = between(frames, at), n = PICTURE.BANDS, read = (i) => (1 - f) * a.q[i] + f * b.q[i];
  let lo = 0, hi = n;
  if (y <= read(0)) return { below: 0, above: 1 };
  if (y >= read(n)) return { below: 1, above: 0 };
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (read(m) <= y) lo = m; else hi = m; }
  const below = (lo + (y - read(lo)) / Math.max(1e-12, read(lo + 1) - read(lo))) / n;
  return { below, above: 1 - below };
}

function tailOfSorted(s) {
  const k = Math.max(1, Math.round(BOOK_RISK.TAIL * s.length));
  let sum = 0;
  for (let i = 0; i < k; i++) sum += s[i];
  return { es: -sum / k, var: -quantile(s, BOOK_RISK.TAIL) };
}
export function tailAt(field, frames, at) {
  const read = (f) => (f.node < 0 ? { es: 0, var: 0 } : tailOfSorted(field.sorted[f.node])), hit = frames.find((x) => Math.abs(x.at - at) < 1e-9);
  if (hit) return read(hit);
  const { a, b, f } = between(frames, at), A = read(a), B = read(b), mix = (k) => (1 - f) * A[k] + f * B[k];
  return { es: mix("es"), var: mix("var") };
}

export function slicesOf(all, at, { lo, hi, bins }) {
  const mass = all.map(({ frames, done }) => Float64Array.from(columnMass(frames, at, lo, hi, bins, done >= 10000 ? PICTURE.SOFT : PICTURE.SOFT_FIRST)).reverse());
  let peak = 0;
  for (const row of mass) for (const v of row) if (v > peak) peak = v;
  return peak > 0 ? mass.map((row) => row.map((v) => v / peak)) : mass;
}
export const sliceOf = (frames, at, { lo, hi, bins, done }) => slicesOf([{ frames, done }], at, { lo, hi, bins })[0];

export function rangeOf(frames, past, extra = []) {
  let lo = 0, hi = 0;
  const see = (v) => { if (v < lo) lo = v; if (v > hi) hi = v; };
  for (const f of frames) { if (f.node >= 0) { see(f.q[Math.round(PICTURE.EDGE * PICTURE.BANDS)]); see(f.q[Math.round((1 - PICTURE.EDGE) * PICTURE.BANDS)]); } }
  for (const v of past) see(v);
  const span = hi - lo || 1;
  for (const v of extra) if (v !== null && v > lo - span * 0.6 && v < hi + span * 0.6) see(v);
  const pad = (hi - lo || 2) * 0.06;
  return [lo - pad, hi + pad];
}

export function ticksOf(lo, hi, most) {
  const raw = (hi - lo) / Math.max(1, most), mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999), out = [];
  for (let k = Math.ceil(lo / step); k * step <= hi; k++) out.push(k === 0 ? 0 : k * step);
  return { step, at: out };
}

function blur(row, tmp, n, r) {
  if (r < 1) return;
  const w = 2 * r + 1;
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += i >= 0 && i < n ? row[i] : 0;
  for (let i = 0; i < n; i++) { tmp[i] = sum / w; const add = i + r + 1, sub = i - r; sum += (add < n ? row[add] : 0) - (sub >= 0 ? row[sub] : 0); }
  for (let i = 0; i < n; i++) row[i] = tmp[i];
}

function fold(row, n, edge, way) {
  const last = way > 0 ? Math.ceil(edge - 1e-9) - 1 : Math.floor(edge + 1e-9);
  for (let j = 1; ; j++) {
    const past = last + way * j, back = last - way * (j - 1);
    if (past < 0 || past >= n) return;
    if (back >= 0 && back < n) row[back] += row[past];
    row[past] = 0;
  }
}

export function columnMass(frames, at, lo, hi, rows, soft, out = new Float64Array(rows), tmp = new Float64Array(rows), wider = new Float64Array(rows)) {
  const { a, b, f } = between(frames, at), n = PICTURE.BANDS, per = rows / (hi - lo), read = (i) => (1 - f) * a.s[i] + f * b.s[i];
  out.fill(0);
  let y0 = (hi - read(1)) * per;
  for (let i = 2; i < n; i++) {
    const y1 = (hi - read(i)) * per, top = Math.min(y0, y1), bottom = Math.max(y0, y1), mass = 1 / n;
    y0 = y1;
    if (bottom <= 0 || top >= rows) continue;
    const tall = bottom - top;
    if (tall < 1e-6) { const k = Math.min(rows - 1, Math.max(0, Math.floor(top))); out[k] += mass; continue; }
    for (let k = Math.max(0, Math.floor(top)); k < Math.min(rows, Math.ceil(bottom)); k++) out[k] += mass * (Math.min(bottom, k + 1) - Math.max(top, k)) / tall;
  }
  const half = Math.round(n / 4), reach = (read(n - half) - read(half)) * per * soft, r = Math.floor(reach), more = reach - r;
  const even = (row, by) => { if (by < 1) return; for (let k = 0; k < 3; k++) blur(row, tmp, rows, by); fold(row, rows, (hi - read(1)) * per, 1); fold(row, rows, (hi - read(n - 1)) * per, -1); };
  wider.set(out); even(out, r); even(wider, r + 1);
  for (let k = 0; k < rows; k++) out[k] = Math.max(0, out[k] + more * (wider[k] - out[k]));
  return out;
}

function likelyBand(q, span) {
  const wide = [];
  for (let i = 1; i < q.length; i++) if (q[i] - q[i - 1] > span * 1e-6) wide.push(q[i] - q[i - 1]);
  return wide.sort((a, b) => a - b)[wide.length >> 2] || 0;
}

export function exposureOf(frames, last, rows, span) {
  const n = PICTURE.BANDS, end = likelyBand(between(frames, last).b.s, span);
  if (!end) return PICTURE.KEY * n;
  const all = frames.filter((f) => f.node >= 0).map((f) => likelyBand(f.s, span) * Math.sqrt(last / f.at)).filter((v) => v > 0).sort((a, b) => a - b), usual = all[all.length >> 1];
  return PICTURE.KEY * n * Math.min(end, Math.sqrt(end * usual)) * rows / span;
}

export function lightOf(frames, { lo, hi, last, cols, rows, done }) {
  const out = new Float32Array(cols * rows), col = new Float64Array(rows), tmp = new Float64Array(rows), soft = done >= 10000 ? PICTURE.SOFT : PICTURE.SOFT_FIRST;
  const per = exposureOf(frames, last, rows, hi - lo), sum = new Float64Array(rows), wider = new Float64Array(rows), tall = rows / (hi - lo);
  for (let c = 0; c < cols; c++) {
    const from = c / cols * last, to = (c + 1) / cols * last, run = Math.abs(quantileAt(frames, to, 0.99) - quantileAt(frames, from, 0.99)) + Math.abs(quantileAt(frames, to, 0.01) - quantileAt(frames, from, 0.01)), many = Math.max(1, Math.min(PICTURE.SUB, Math.ceil(run * tall / 2)));
    sum.fill(0);
    for (let m = 0; m < many; m++) { columnMass(frames, from + (m + 0.5) / many * (to - from), lo, hi, rows, soft, col, tmp, wider); for (let k = 0; k < rows; k++) sum[k] += col[k]; }
    for (let k = 0; k < rows; k++) out[k * cols + c] = 1 - Math.exp(-per * sum[k] / many);
  }
  return out;
}

export function spreadLabels(list, gap, lo, hi) {
  const groups = list.map((l) => ({ ...l, at: l.y })).sort((a, b) => a.y - b.y).map((l) => ({ items: [l], mid: l.y }));
  const top = (g) => g.mid - gap * (g.items.length - 1) / 2, settle = (g) => { const h = gap * (g.items.length - 1) / 2; g.mid = Math.max(lo + h, Math.min(hi - h, g.mid)); };
  groups.forEach(settle);
  for (let i = 1; i < groups.length;) {
    const a = groups[i - 1], b = groups[i];
    if (top(b) - (top(a) + gap * (a.items.length - 1)) >= gap - 1e-9) { i++; continue; }
    const items = [...a.items, ...b.items];
    groups.splice(i - 1, 2, { items, mid: items.reduce((s, x) => s + x.y, 0) / items.length });
    settle(groups[i - 1]);
    if (i > 1) i--;
  }
  return groups.flatMap((g) => g.items.map((l, k) => ({ ...l, at: top(g) + k * gap })));
}

export function placeWords(list, { from, to, lanes, gap = 8 }) {
  const ends = Array.from({ length: lanes }, () => []), out = [];
  for (const w of list) {
    const tries = [[w.x + 5, w.x + 5 + w.width, "start"], [w.x - 5 - w.width, w.x - 5, "end"]];
    let put = null;
    for (let lane = 0; lane < lanes && !put; lane++) for (const [a, b, anchor] of tries) if (a >= from && b <= to && ends[lane].every(([p, q]) => b + gap <= p || a >= q + gap)) { put = { ...w, lane, anchor, at: anchor === "start" ? a : b }; ends[lane].push([a, b]); break; }
    out.push(put || { ...w, lane: null });
  }
  return out;
}
