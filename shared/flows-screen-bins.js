export const BIN_TARGET = 40;
export const BIN_MAX = 63;
export const LEAST_CORE = 3;
export const ZERO_SHARE = 0.05;

const NICE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80];

export function niceWidth(v) {
  let scale = 1;
  while (v / scale > 80) scale *= 10;
  for (const n of NICE) if (n * scale >= v - 1e-9) return n * scale;
  return 100 * scale;
}

export const quantileAt = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];

export function linearStarts(sorted, zero, dom, per) {
  const lo = dom ? dom[0] * per : zero ? 0 : quantileAt(sorted, 0.005), hi = dom ? dom[1] * per : quantileAt(sorted, 0.985);
  const w = niceWidth((hi - lo + 1) / BIN_TARGET), s0 = Math.floor(lo / w) * w;
  const count = Math.max(1, Math.min(BIN_MAX, Math.ceil((hi + 1 - s0) / w)));
  return Array.from({ length: count + 1 }, (_, i) => s0 + i * w);
}

export function logStarts(sorted) {
  let at = 0;
  while (at < sorted.length && sorted[at] < 1) at++;
  if (at === sorted.length) return [0, 1];
  const a = Math.max(1, Math.round(sorted[Math.max(at, Math.round(0.005 * (sorted.length - 1)))])), b = Math.round(quantileAt(sorted, 0.995)) + 1;
  if (b - a < 2) return [a, a + 1];
  const r = Math.max(Math.pow(b / a, 1 / BIN_TARGET), 1 + 2 / a), out = [a];
  let w = 1, e = a;
  while (e < b && out.length <= BIN_MAX) { w = Math.max(w, Math.round(e * (r - 1))); e += w; out.push(e); }
  return out;
}

function sideWidths(scale, step, reach) {
  const out = [];
  let w = 1, e = 0;
  for (let i = 0; e < reach && out.length < BIN_MAX; i++) {
    w = Math.max(w, Math.round(scale * (Math.sinh((i + 1) * step) - Math.sinh(i * step))));
    e += w;
    out.push(e);
  }
  return out;
}

export function signedStarts(sorted) {
  const size = Float64Array.from(sorted, Math.abs).sort();
  let zeros = 0;
  while (zeros < size.length && size[zeros] === 0) zeros++;
  if (zeros === size.length) return [0, 1];
  const scale = Math.max(1, size[zeros + ((size.length - 1 - zeros) >> 1)]);
  const lo = Math.max(0, -quantileAt(sorted, 0.005)), hi = Math.max(0, quantileAt(sorted, 0.995));
  const step = Math.max((Math.asinh(lo / scale) + Math.asinh(hi / scale)) / BIN_TARGET, Math.asinh(LEAST_CORE / scale));
  const own = zeros / sorted.length >= ZERO_SHARE;
  const below = sideWidths(scale, step, lo), above = sideWidths(scale, step, hi + (own ? 0 : 1));
  const out = below.map((e) => -e).reverse();
  out.push(0);
  if (own) out.push(1);
  for (const e of above) out.push(own ? e + 1 : e);
  if (out.length < 2) out.push(1);
  return out;
}

export function startsOf(sorted, m) {
  if (!sorted.length) return [0, 1];
  if (m.shape === "log") return logStarts(sorted);
  if (m.shape === "sym") return signedStarts(sorted);
  return linearStarts(sorted, m.zero, m.dom, m.per);
}

export function makeAxis(starts, least, most) {
  const count = starts.length - 1, edge = new Float64Array(count + 1);
  for (let i = 1; i < count; i++) edge[i] = starts[i] - 0.5;
  edge[0] = Math.min(starts[0], least) - 0.5;
  edge[count] = Math.max(starts[count], most + 1) - 0.5;
  return Object.freeze({ count, starts: Int32Array.from(starts), edge });
}

export function binAt(axis, c) {
  const { count, starts } = axis;
  if (c < starts[1]) return 0;
  if (c >= starts[count - 1]) return count - 1;
  let lo = 1, hi = count - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c >= starts[mid]) lo = mid; else hi = mid; }
  return lo;
}

export function placeOf(axis, c) {
  const { count, edge } = axis;
  if (!(c > edge[0])) return 0;
  if (c >= edge[count]) return 1;
  let lo = 0, hi = count;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c >= edge[mid]) lo = mid; else hi = mid; }
  return (lo + (c - edge[lo]) / (edge[hi] - edge[lo])) / count;
}

export function cellAt(axis, p) {
  const { count, edge } = axis, x = Math.min(1, Math.max(0, p)) * count, b = Math.min(count - 1, Math.floor(x));
  return edge[b] + (x - b) * (edge[b + 1] - edge[b]);
}

export function stepAt(axis, p, px) {
  const { count, edge } = axis, b = Math.min(count - 1, Math.max(0, Math.floor(Math.min(1, Math.max(0, p)) * count)));
  const perPx = ((edge[b + 1] - edge[b]) * count) / Math.max(1, px);
  if (!(perPx > 1)) return 1;
  const k = Math.pow(10, Math.floor(Math.log10(perPx)));
  return Math.round(perPx >= 5 * k ? 5 * k : perPx >= 2 * k ? 2 * k : k);
}

export function snapAt(axis, p, px, side) {
  const step = stepAt(axis, p, px), c = cellAt(axis, p) + (side === "lo" ? 0.5 : -0.5);
  return Math.round(c / step) * step + 0;
}

export const inside = (col, c, side) => (side === "lo" ? Math.min(c, col.sorted[col.n - 1]) : Math.max(c, col.sorted[0]));

const TICK_STEPS = [1, 2, 2.5, 5, 10];

export function tickStep(v) {
  const k = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1e-9))));
  for (const s of TICK_STEPS) if (s * k >= v - 1e-9 * k) return s * k;
  return 10 * k;
}

export function ticksOf(axis, m, gap = 0.25) {
  const { count, edge, starts } = axis, out = [];
  const wide = m.shape === "lin";
  const put = (c, least = gap) => {
    const p = placeOf(axis, c);
    if (c > edge[0] && c < edge[count] && p >= (wide ? 0 : 0.03) && p <= (wide ? 0.985 : 0.96) && out.every((t) => Math.abs(t.p - p) >= least)) out.push({ c, p });
  };
  if (m.ticks) for (const v of m.ticks) put(v * m.per, 0);
  else if (wide) {
    const step = Math.max(1, tickStep((starts[count] - starts[0]) * gap));
    for (let c = Math.ceil(starts[0] / step) * step; c <= starts[count]; c += step) put(c);
  } else {
    if (m.shape === "sym") put(0);
    for (const lead of [1, 5, 2, 3]) {
      for (let k = 1; lead * k <= Math.max(-edge[0], edge[count]); k *= 10) {
        put(lead * k);
        if (m.shape === "sym") put(-lead * k);
      }
    }
  }
  return out.sort((a, b) => a.c - b.c);
}
