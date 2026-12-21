import { CONTRACT_SHARES } from "./flows-quant-bs.js";
import { sliceCallU } from "./flows-quant-smile.js";
import { expiryProfile } from "./flows-quant-engine.js";
import { VIEW, VIEW_WHY, growthGrid, weigh, bestShare, viewCdf } from "./flows-quant-view.js";

export const SHAPES = Object.freeze(["call", "put", "double", "bull", "bear", "body", "wings", "callBull", "callBear", "putBull", "putBear"]);
const CALL = 0, PUT = 1, DOUBLE = 2, BULL = 3, BEAR = 4, BODY = 5, WINGS = 6, CALL_BULL = 7, CALL_BEAR = 8, PUT_BULL = 9, PUT_BEAR = 10;

const priced = (q) => q !== null && q !== undefined && q.ask > 0 && q.bid >= 0 && q.ask >= q.bid;

export function bookOf(law, strikes) {
  const n = strikes.length, D = law.D, F = law.F;
  const K = Float64Array.from(strikes, (s) => s.K), f = Float64Array.from(strikes, (s) => sliceCallU(law.slice, s.K));
  const col = (type, k) => Float64Array.from(strikes, (s) => (priced(s[type]) ? s[type][k] / D : NaN));
  const cb = col("C", "bid"), ca = col("C", "ask"), pb = col("P", "bid"), pa = col("P", "ask");
  const half = (a, b) => a.map((v, i) => (v - b[i]) / 2);
  const ch = half(ca, cb), ph = half(pa, pb);
  const np = n * (n - 1) / 2, first = new Int32Array(n + 1);
  for (let i = 0, at = 0; i <= n; i++) { first[i] = Math.min(at, np); at += n - 1 - i; }
  const pi = new Uint8Array(np), pj = new Uint8Array(np), w = new Float64Array(np);
  const buyA = new Float64Array(np), buyE = new Float64Array(np), sellA = new Float64Array(np), sellE = new Float64Array(np);
  const buyPut = new Uint8Array(np), sellPut = new Uint8Array(np);
  for (let i = 0, p = 0; i < n; i++) for (let j = i + 1; j < n; j++, p++) {
    const W = K[j] - K[i], fair = f[i] - f[j];
    pi[p] = i; pj[p] = j; w[p] = W;
    const put = K[j] < F, short = put ? pb[j] : cb[j], long = put ? pa[i] : ca[i];
    buyPut[p] = put ? 1 : 0;
    const okB = short > 0 && long > 0;
    buyA[p] = okB ? (put ? W : 0) + long - short : Infinity;
    buyE[p] = okB ? fair + (put ? ph[i] + ph[j] : ch[i] + ch[j]) : Infinity;
    const down = K[i] < F, sold = down ? pb[i] : cb[i], held = down ? pa[j] : ca[j];
    sellPut[p] = down ? 1 : 0;
    const okS = sold > 0 && held > 0;
    sellA[p] = okS ? (down ? W : 0) + sold - held : -Infinity;
    sellE[p] = okS ? fair - (down ? ph[i] + ph[j] : ch[i] + ch[j]) : -Infinity;
  }
  const callA = ca, callE = f.map((v, i) => v + ch[i]), putA = pa, putE = f.map((v, i) => v - F + K[i] + ph[i]);
  return { n, np, K, f, first, pi, pj, w, buyA, buyE, sellA, sellE, buyPut, sellPut, callA, callE, putA, putE, strikes };
}

export function lowerGrowth(s, w) {
  return ((w > 0 ? -w * Math.log(1 + s / w) : 0) - Math.log(1 - s)) / (1 + w);
}

export function upperGrowth(mu, v, top) {
  const flat = Math.log(1 + mu);
  if (!(v > 0) || !(top > mu)) return flat;
  const gap = top - mu, r = mu - v / gap, pb = v / (v + gap * gap);
  if (r >= 0) return pb * Math.log(1 + top) + (1 - pb) * Math.log(1 + r);
  const u = mu / (-top * r);
  if (!(u < 1)) return r > -1 ? pb * Math.log(1 + top) + (1 - pb) * Math.log(1 + r) : flat;
  return 1 + u * r > 0 ? pb * Math.log(1 + u * top) + (1 - pb) * Math.log(1 + u * r) : flat;
}

const EDGE = 128;
export function fillEdge(t, out) {
  let hi = 1e-3;
  for (let i = 0; i <= EDGE; i++) {
    const s = Math.min(1 - 1e-9, i / EDGE);
    if (!(-Math.log(1 - s) > t)) { out[i] = 0; continue; }
    let lo = 0;
    while (lowerGrowth(s, hi) > t && hi < 1e6) { lo = hi; hi *= 2; }
    for (let it = 0; it < 9; it++) { const m = (lo + hi) / 2; if (lowerGrowth(s, m) > t) lo = m; else hi = m; }
    out[i] = hi;
  }
  return out;
}
const OPEN_EDGE = fillEdge(1e-12, new Float64Array(EDGE + 1));

function heapOf(size) {
  const score = new Float64Array(size), a = new Int32Array(size), b = new Int32Array(size);
  const heap = { n: 0, floor: 0, score, a, b };
  heap.clear = () => { heap.n = 0; heap.floor = 0; };
  heap.push = (g, x, y) => {
    let i;
    if (heap.n < size) {
      i = heap.n++;
      while (i > 0) { const up = (i - 1) >> 1; if (!(score[up] > g)) break; score[i] = score[up]; a[i] = a[up]; b[i] = b[up]; i = up; }
    } else {
      if (!(g > score[0])) return;
      i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= size) break;
        if (c + 1 < size && score[c + 1] < score[c]) c++;
        if (!(score[c] < g)) break;
        score[i] = score[c]; a[i] = a[c]; b[i] = b[c]; i = c;
      }
    }
    score[i] = g; a[i] = x; b[i] = y;
    if (heap.n === size) heap.floor = score[0];
  };
  heap.top = () => { let m = 0; for (let i = 0; i < heap.n; i++) if (score[i] > m) m = score[i]; return m; };
  return heap;
}

function countShapes(bk) {
  const { n, np, first, pj, pi, buyA, sellA, buyPut, sellPut, callA, putA } = bk;
  const okC = (k) => callA[k] > 0, okP = (k) => putA[k] > 0;
  const buys = new Uint32Array(np + 1), sells = new Uint32Array(np + 1);
  for (let p = np - 1; p >= 0; p--) { buys[p] = buys[p + 1] + (buyA[p] < Infinity ? 1 : 0); sells[p] = sells[p + 1] + (sellA[p] > -Infinity ? 1 : 0); }
  let total = 0;
  for (let k = 0; k < n; k++) { if (okC(k)) total++; if (okP(k)) total++; if (okP(k)) for (let j = k; j < n; j++) if (okC(j)) total++; }
  for (let p = 0; p < np; p++) {
    if (buyA[p] < Infinity) { total += 1 + sells[first[pj[p]]]; for (let k = 0; k < n; k++) { if (okC(k) && !(k === pj[p] && !buyPut[p])) total++; if (okP(k) && !(k === pj[p] && buyPut[p])) total++; } }
    if (sellA[p] > -Infinity) { total += 1 + buys[first[pj[p]]]; for (let k = 0; k < n; k++) { if (okC(k) && !(k === pi[p] && !sellPut[p])) total++; if (okP(k) && !(k === pi[p] && sellPut[p])) total++; } }
  }
  return total;
}

export function createSearch(law, strikes, options = {}) {
  const bk = bookOf(law, strikes), { n, np, K, first, pi, pj, w, buyA, buyE, sellA, sellE, buyPut, sellPut, callA, callE, putA, putE } = bk;
  const grid = growthGrid(law, K), N = grid.n, S = grid.S, keep = options.keep || VIEW.KEEP;
  const stride = Math.max(1, Math.ceil(n / VIEW.COARSE));
  const cell = new Uint8Array(N);
  for (let i = 0; i < N; i++) { let j = 0; while (j < n && K[j] <= S[i]) j++; cell[i] = j; }
  const prob = new Float64Array(N), T0 = new Float64Array(n + 1), T1 = new Float64Array(n + 1), T2 = new Float64Array(n + 1);
  const a1 = new Float64Array(np), a2 = new Float64Array(np), xA = new Float64Array(np), xE = new Float64Array(np), yA = new Float64Array(np), yE = new Float64Array(np);
  const heaps = SHAPES.map(() => heapOf(keep)), edges = SHAPES.map(() => new Float64Array(EDGE + 1)), least = new Float64Array(SHAPES.length);
  const at = new Int32Array(N), pc = new Float64Array(N), R = new Float64Array(N), Rx = new Float64Array(N);
  const tried = countShapes(bk);
  let live = 0, M1 = 0, M2 = 0, exact = 0;

  const kept = (shape, C, mean, square, low, a, b) => {
    const H = mean - low, ex = mean - C;
    if (!(ex > 0) || !(H - ex > 1e-9)) return;
    const inv = 1 / H, s = ex * inv, v = Math.max(0, square - mean * mean) * inv * inv;
    if (!(v < edges[shape][(s * EDGE | 0) + 1])) return;
    const g = lowerGrowth(s, v), h = heaps[shape];
    if (g > least[shape] && g > h.floor) h.push(g, a, b);
  };

  function moments() {
    T0.fill(0); T1.fill(0); T2.fill(0);
    for (let i = 0; i < N; i++) { const c = cell[i], p = prob[i], s = S[i]; T0[c] += p; T1[c] += p * s; T2[c] += p * s * s; }
    M1 = T1[0]; M2 = T2[0];
    for (let j = n - 1; j >= 1; j--) { T0[j] += T0[j + 1]; T1[j] += T1[j + 1]; T2[j] += T2[j + 1]; }
    M1 += T1[1]; M2 += T2[1];
    for (let p = 0; p < np; p++) {
      const i = pi[p] + 1, j = pj[p] + 1, k = K[i - 1], W = w[p], m0 = T0[i] - T0[j], m1 = T1[i] - T1[j], m2 = T2[i] - T2[j];
      const e = m1 - k * m0 + W * T0[j];
      a1[p] = e;
      a2[p] = m2 - 2 * k * m1 + k * k * m0 + W * W * T0[j];
      xA[p] = e - buyA[p]; xE[p] = e - buyE[p]; yA[p] = e - sellA[p]; yE[p] = e - sellE[p];
    }
  }

  const callMean = (k) => T1[k + 1] - K[k] * T0[k + 1];
  const callSquare = (k) => T2[k + 1] - 2 * K[k] * T1[k + 1] + K[k] * K[k] * T0[k + 1];
  const callSpread = (k, p) => {
    const i = pi[p], j = pj[p], a = k > i ? k : i, b = k > j ? k : j;
    const v = w[p] * (T1[b + 1] - K[k] * T0[b + 1]);
    if (a >= j) return v;
    return v + (T2[a + 1] - T2[j + 1]) - (K[k] + K[i]) * (T1[a + 1] - T1[j + 1]) + K[k] * K[i] * (T0[a + 1] - T0[j + 1]);
  };
  const stockSpread = (p) => {
    const i = pi[p] + 1, j = pj[p] + 1;
    return (T2[i] - T2[j]) - K[i - 1] * (T1[i] - T1[j]) + w[p] * T1[j];
  };
  const pair = (i, j) => first[i] + j - i - 1;

  function singles() {
    for (let k = 0; k < n; k++) {
      const cm = callMean(k), cs = callSquare(k), pm = cm - M1 + K[k], ps = Math.max(0, M2 - 2 * K[k] * M1 + K[k] * K[k] - cs);
      if (callA[k] > 0) kept(CALL, Math.max(callA[k], callE[k]), cm, cs, 0, k, -1);
      if (putA[k] > 0) {
        kept(PUT, Math.max(putA[k], putE[k]), pm, ps, 0, k, -1);
        for (let j = k; j < n; j++) if (callA[j] > 0) kept(DOUBLE, Math.max(putA[k] + callA[j], putE[k] + callE[j]), pm + callMean(j), ps + callSquare(j), 0, k, j);
      }
    }
    for (let p = 0; p < np; p++) {
      if (buyA[p] < Infinity) kept(BULL, Math.max(buyA[p], buyE[p]), a1[p], a2[p], 0, p, -1);
      if (sellA[p] > -Infinity) kept(BEAR, -Math.min(sellA[p], sellE[p]), -a1[p], a2[p], -w[p], p, -1);
    }
  }

  function paired(step) {
    const hb = heaps[BODY], hw = heaps[WINGS], eb = edges[BODY], ew = edges[WINGS], lb = least[BODY], lw = least[WINGS];
    for (let i = 0; i < n; i += step) for (let j = i + step; j < n; j += step) {
      const p = pair(i, j), xa = xA[p], xe = xE[p], ya = yA[p], ye = yE[p], W = w[p], mp = a1[p], sp = a2[p], buy = xa > -Infinity && !(lb === Infinity), sell = ya < Infinity && !(lw === Infinity);
      if (!buy && !sell) continue;
      for (let k = j; k < n; k += step) for (let q = first[k] + step - 1; q < first[k + 1]; q += step) {
        const mq = a1[q];
        if (buy) {
          const u = xa - yA[q], e = xe - yE[q], ex = u < e ? u : e;
          if (ex > 0) {
            const mean = mp - mq, wide = w[q] - W, H = wide > 0 ? mean + wide : mean, inv = 1 / H, s = ex * inv, v = (sp + a2[q] - 2 * W * mq - mean * mean) * inv * inv;
            if (v < eb[(s * EDGE | 0) + 1]) { const g = lowerGrowth(s, v); if (g > lb && g > hb.floor) hb.push(g, p, q); }
          }
        }
        if (sell) {
          const u = xA[q] - ya, e = xE[q] - ye, ex = u < e ? u : e;
          if (ex > 0) {
            const mean = mq - mp, inv = 1 / (mean + W), s = ex * inv, v = (sp + a2[q] - 2 * W * mq - mean * mean) * inv * inv;
            if (v < ew[(s * EDGE | 0) + 1]) { const g = lowerGrowth(s, v); if (g > lw && g > hw.floor) hw.push(g, p, q); }
          }
        }
      }
    }
  }

  function mixed(step) {
    const near = (shape, C, mean, low) => { const H = mean - low, ex = mean - C; return ex > 0 && edges[shape][(ex / H * EDGE | 0) + 1] > 0; };
    for (let k = 0; k < n; k += step) {
      const cm = callMean(k), cs = callSquare(k), pm = cm - M1 + K[k], ps = Math.max(0, M2 - 2 * K[k] * M1 + K[k] * K[k] - cs), hasC = callA[k] > 0, hasP = putA[k] > 0;
      const ca = callA[k], ce = callE[k], pa = putA[k], pe = putE[k];
      for (let i = 0; i < n; i += step) for (let j = i + step; j < n; j += step) {
        const p = pair(i, j), W = w[p], m = a1[p], A = buyA[p], E = buyE[p], sA = sellA[p], sE = sellE[p];
        if (hasC && A < Infinity && (k !== j || buyPut[p])) {
          const C = Math.max(ca + A, ce + E);
          if (near(CALL_BULL, C, cm + m, 0)) kept(CALL_BULL, C, cm + m, cs + a2[p] + 2 * callSpread(k, p), 0, k, p);
        }
        if (hasC && sA > -Infinity && (k !== i || sellPut[p])) {
          const C = Math.max(ca - sA, ce - sE), low = k >= j ? -W : k > i ? K[i] - K[k] : 0;
          if (near(CALL_BEAR, C, cm - m, low)) kept(CALL_BEAR, C, cm - m, cs + a2[p] - 2 * callSpread(k, p), low, k, p);
        }
        if (hasP && A < Infinity && (k !== j || !buyPut[p])) {
          const C = Math.max(pa + A, pe + E), low = k >= j ? W : k > i ? K[k] - K[i] : 0;
          if (near(PUT_BULL, C, pm + m, low)) kept(PUT_BULL, C, pm + m, ps + a2[p] + 2 * (callSpread(k, p) - stockSpread(p) + K[k] * m), low, k, p);
        }
        if (hasP && sA > -Infinity && (k !== i || !sellPut[p])) {
          const C = Math.max(pa - sA, pe - sE);
          if (near(PUT_BEAR, C, pm - m, -W)) kept(PUT_BEAR, C, pm - m, ps + a2[p] - 2 * (callSpread(k, p) - stockSpread(p) + K[k] * m), -W, k, p);
        }
      }
    }
  }

  const FORM = SHAPES.map((_, shape) => (a, b) => (shape === CALL ? [a, -1, -1, 0, -1, 0] : shape === PUT ? [-1, a, -1, 0, -1, 0] : shape === DOUBLE ? [b, a, -1, 0, -1, 0]
    : shape === BULL ? [-1, -1, a, 1, -1, 0] : shape === BEAR ? [-1, -1, a, -1, -1, 0]
      : shape === BODY ? [-1, -1, a, 1, b, -1] : shape === WINGS ? [-1, -1, a, -1, b, 1]
        : shape === CALL_BULL ? [a, -1, b, 1, -1, 0] : shape === CALL_BEAR ? [a, -1, b, -1, -1, 0]
          : shape === PUT_BULL ? [-1, a, b, 1, -1, 0] : [-1, a, b, -1, -1, 0]));

  const marks = (shape, a, b) => (shape === CALL || shape === PUT ? [a] : shape === DOUBLE ? [a, b] : shape === BULL || shape === BEAR ? [pi[a], pj[a]]
    : shape === BODY || shape === WINGS ? [pi[a], pj[a], pi[b], pj[b]] : [a, pi[b], pj[b]]);

  function fromMarks(shape, m) {
    for (const i of m) if (!(i >= 0 && i < n)) return null;
    if (shape === CALL) return callA[m[0]] > 0 ? [m[0], -1] : null;
    if (shape === PUT) return putA[m[0]] > 0 ? [m[0], -1] : null;
    if (shape === DOUBLE) return m[0] <= m[1] && putA[m[0]] > 0 && callA[m[1]] > 0 ? m : null;
    const four = shape === BODY || shape === WINGS, two = shape === BULL || shape === BEAR, i = four || two ? 0 : 1;
    if (!(m[i] < m[i + 1])) return null;
    const p = pair(m[i], m[i + 1]);
    if (two) return (shape === BULL ? buyA[p] < Infinity : sellA[p] > -Infinity) ? [p, -1] : null;
    if (four) {
      if (!(m[1] <= m[2]) || !(m[2] < m[3])) return null;
      const q = pair(m[2], m[3]);
      return (shape === BODY ? buyA[p] < Infinity && sellA[q] > -Infinity : sellA[p] > -Infinity && buyA[q] < Infinity) ? [p, q] : null;
    }
    const k = m[0], call = shape === CALL_BULL || shape === CALL_BEAR, up = shape === CALL_BULL || shape === PUT_BULL;
    if (!((call ? callA[k] : putA[k]) > 0) || !(up ? buyA[p] < Infinity : sellA[p] > -Infinity)) return null;
    if (k === (up ? m[2] : m[1]) && (up ? buyPut[p] : sellPut[p]) === (call ? 0 : 1)) return null;
    return [k, p];
  }

  function costOf(c, x, p, sp, q, sq) {
    let A = 0, E = 0;
    if (c >= 0) { A += callA[c]; E += callE[c]; }
    if (x >= 0) { A += putA[x]; E += putE[x]; }
    if (p >= 0) { A += sp > 0 ? buyA[p] : -sellA[p]; E += sp > 0 ? buyE[p] : -sellE[p]; }
    if (q >= 0) { A += sq > 0 ? buyA[q] : -sellA[q]; E += sq > 0 ? buyE[q] : -sellE[q]; }
    return A > E ? A : E;
  }

  function measure(shape, a, b) {
    const [c, x, p, sp, q, sq] = FORM[shape](a, b), C = costOf(c, x, p, sp, q, sq);
    const kc = c >= 0 ? K[c] : Infinity, kx = x >= 0 ? K[x] : -Infinity, k1 = p >= 0 ? K[pi[p]] : 0, w1 = p >= 0 ? w[p] : 0, k2 = q >= 0 ? K[pi[q]] : 0, w2 = q >= 0 ? w[q] : 0;
    const value = (s) => {
      let v = 0;
      if (s > kc) v += s - kc;
      if (s < kx) v += kx - s;
      if (sp !== 0) { const d = s - k1; if (d > 0) v += sp * (d < w1 ? d : w1); }
      if (sq !== 0) { const d = s - k2; if (d > 0) v += sq * (d < w2 ? d : w2); }
      return v;
    };
    let low = value(0);
    for (const i of marks(shape, a, b)) { const v = value(K[i]); if (v < low) low = v; }
    const L = C - low;
    if (!(L > 1e-9)) return null;
    let mu = 0, m2 = 0, top = -1;
    for (let i = 0; i < live; i++) { const r = (value(S[at[i]]) - C) / L; R[i] = r; mu += pc[i] * r; m2 += pc[i] * r * r; if (r > top) top = r; }
    exact++;
    return { shape, a, b, C, L, mu, v: m2 - mu * mu, top, share: 0, growth: 0 };
  }

  function grow(m) {
    const g = bestShare(R, pc, live);
    m.share = g.share; m.growth = g.growth;
    return m;
  }

  const MOVES = [1, 2, 3, 4].map((len) => {
    const out = [];
    for (const d of [-1, 1]) for (let i = 0; i < len; i++) out.push(Array.from({ length: len }, (_, k) => (k === i ? d : 0)));
    if (len > 1) for (const d of [-1, 1]) out.push(new Array(len).fill(d));
    if (len === 4) for (const m of [[0, 1, 1, 0], [0, -1, -1, 0], [1, 0, 0, -1], [-1, 0, 0, 1], [0, 1, -1, 0], [0, -1, 1, 0]]) out.push(m);
    return out;
  });

  function climb(start) {
    let own = start;
    for (let step = 0; step < VIEW.CLIMB; step++) {
      const m = marks(own.shape, own.a, own.b);
      let next = null;
      for (const d of MOVES[m.length - 1]) {
        const id = fromMarks(own.shape, m.map((v, i) => v + d[i]));
        if (!id) continue;
        const t = measure(own.shape, id[0], id[1]);
        if (!t || !(t.mu > 0) || !(upperGrowth(t.mu, t.v, t.top) > (next || own).growth)) continue;
        grow(t);
        if (t.growth > (next || own).growth * (1 + 1e-12)) next = t;
      }
      if (!next) break;
      own = next;
    }
    return own;
  }

  function legsOf(shape, a, b) {
    const [c, x, p, sp, q, sq] = FORM[shape](a, b), by = new Map();
    const add = (type, k, qty) => { const id = type + k, e = by.get(id) || { type, i: k, qty: 0 }; e.qty += qty; by.set(id, e); };
    if (x >= 0) add("P", x, 1);
    if (c >= 0) add("C", c, 1);
    for (const [i, s] of [[p, sp], [q, sq]]) if (i >= 0) {
      const type = (s > 0 ? buyPut[i] : sellPut[i]) ? "P" : "C";
      add(type, pi[i], s); add(type, pj[i], -s);
    }
    return [...by.values()].filter((e) => e.qty !== 0).sort((m, o) => m.i - o.i || (m.type < o.type ? 1 : -1))
      .map((e) => { const s = strikes[e.i], q = s[e.type]; return { type: e.type, K: s.K, qty: e.qty, bid: q.bid, ask: q.ask, sym: q.sym }; });
  }

  function sweep() {
    for (const h of heaps) h.clear();
    moments();
    least.fill(0);
    for (const e of edges) e.set(OPEN_EDGE);
    singles();
    if (stride > 1) { paired(stride); mixed(stride); }
    let lead = 0;
    const tops = heaps.map((h) => { const t = h.top(); if (t > lead) lead = t; return t; });
    if (stride > 1) {
      for (let c = BODY; c < SHAPES.length; c++) {
        const t = Math.max(tops[c] * VIEW.EASE, lead * VIEW.FAR);
        least[c] = t;
        fillEdge(t, edges[c]);
        heaps[c].clear();
      }
    }
    paired(1);
    mixed(1);
  }

  function alike(x, y) {
    if (!measure(x.shape, x.a, x.b)) return 0;
    Rx.set(R);
    if (!measure(y.shape, y.a, y.b)) return 0;
    let mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < live; i++) { const p = pc[i], a = Rx[i], b = R[i]; mx += p * a; my += p * b; xx += p * a * a; yy += p * b * b; xy += p * a * b; }
    const vx = xx - mx * mx, vy = yy - my * my;
    return vx > 0 && vy > 0 ? (xy - mx * my) / Math.sqrt(vx * vy) : 1;
  }

  function unitsOf(shape, a, b) {
    const m = marks(shape, a, b);
    if (shape === CALL) return [["C", m[0], 1]];
    if (shape === PUT) return [["P", m[0], 1]];
    if (shape === DOUBLE) return [["P", m[0], 1], ["C", m[1], 1]];
    const legs = (p, up) => { const t = (up ? buyPut[p] : sellPut[p]) ? "P" : "C", s = up ? 1 : -1; return [[t, pi[p], s], [t, pj[p], -s]]; };
    if (shape === BULL || shape === BEAR) return legs(a, shape === BULL);
    if (shape === BODY || shape === WINGS) return [...legs(a, shape === BODY), ...legs(b, shape === WINGS)];
    const call = shape === CALL_BULL || shape === CALL_BEAR;
    return [[call ? "C" : "P", a, 1], ...legs(b, shape === CALL_BULL || shape === PUT_BULL)];
  }

  function shapeOf(units) {
    const longs = units.filter((u) => u[2] > 0), shorts = units.filter((u) => u[2] < 0);
    const spread = (x, y) => (x[0] !== y[0] || x[1] === y[1] ? null : x[1] < y[1] ? [BULL, x[1], y[1]] : [BEAR, y[1], x[1]]);
    const give = (shape, m) => { const id = fromMarks(shape, m); return id ? [shape, id[0], id[1]] : null; };
    if (units.length === 1) return longs.length ? give(longs[0][0] === "C" ? CALL : PUT, [longs[0][1]]) : null;
    if (units.length === 2) {
      if (longs.length === 1) { const v = spread(longs[0], shorts[0]); return v ? give(v[0], [v[1], v[2]]) : null; }
      if (longs.length !== 2) return null;
      const P = longs.find((u) => u[0] === "P"), C = longs.find((u) => u[0] === "C");
      return P && C ? give(DOUBLE, [P[1], C[1]]) : null;
    }
    if (units.length !== 3 || longs.length !== 2) return null;
    for (const [one, two] of [[longs[0], longs[1]], [longs[1], longs[0]]]) {
      const v = spread(two, shorts[0]);
      if (!v) continue;
      const id = give(one[0] === "C" ? (v[0] === BULL ? CALL_BULL : CALL_BEAR) : v[0] === BULL ? PUT_BULL : PUT_BEAR, [one[1], v[1], v[2]]);
      if (id) return id;
    }
    return null;
  }

  function trim(m, kl) {
    const units = unitsOf(m.shape, m.a, m.b), n1 = units.length, line = m.growth - VIEW.EARN * kl;
    const count = (list) => new Set(list.map((u) => u[0] + u[1] + u[2])).size;
    let own = m, legs = count(units);
    for (let mask = 1; mask < (1 << n1) - 1; mask++) {
      const sub = units.filter((_, i) => mask & (1 << i)), id = shapeOf(sub);
      if (!id) continue;
      const k = count(sub);
      if (k > legs) continue;
      const t = measure(id[0], id[1], id[2]);
      if (!t || !(t.mu > 0)) continue;
      grow(t);
      if (t.growth >= line && (k < legs || t.growth > own.growth)) { own = t; legs = k; }
    }
    return own;
  }

  function read(view) {
    const w2 = weigh(law, grid, view, prob);
    exact = 0;
    const base = { view, kl: w2.kl, tried, exact: 0, peak: null, best: null, others: [], all: [] };
    if (n < VIEW.STRIKES_MIN) return { ...base, why: VIEW_WHY.strikes };
    if (!(w2.kl > VIEW.SAME_KL)) return { ...base, why: VIEW_WHY.same };
    live = 0;
    for (let i = 0; i < N; i++) if (prob[i] > 1e-16) { at[live] = i; pc[live++] = prob[i]; }
    sweep();
    const found = [];
    for (let s = 0; s < SHAPES.length; s++) {
      const h = heaps[s], order = Array.from({ length: h.n }, (_, i) => i).sort((x, y) => h.score[y] - h.score[x]);
      let own = null;
      for (const i of order) {
        const m = measure(s, h.a[i], h.b[i]);
        if (!m || !(m.mu > 0) || (own && !(upperGrowth(m.mu, m.v, m.top) > own.growth))) continue;
        grow(m);
        if (!own || m.growth > own.growth) own = m;
      }
      if (own && own.growth > 0) found.push(own);
    }
    if (!found.length) return { ...base, exact, why: VIEW_WHY.costs };
    found.sort((x, y) => y.growth - x.growth);
    const chase = found[0].growth * VIEW.CHASE;
    const all = found.map((m) => (m.growth >= chase ? climb(m) : m)).sort((x, y) => y.growth - x.growth);
    const best = trim(all[0], w2.kl), others = [];
    for (const m of all) {
      if (others.length >= VIEW.RUNNERS || m.growth < best.growth * VIEW.NEAR) break;
      const plain = trim(m, w2.kl), t = plain !== m && alike(plain, m) >= VIEW.ALIKE ? plain : m;
      if (t.shape === best.shape || t.growth < best.growth * VIEW.NEAR || alike(t, best) >= VIEW.ALIKE || others.some((o) => o.shape === t.shape || alike(t, o) >= VIEW.ALIKE)) continue;
      others.push(t);
    }
    return { ...base, exact, why: null, peak: all[0], best, others: others.sort((x, y) => y.growth - x.growth), all };
  }

  function nameOf(shape, a, b) {
    const up = (p) => (buyPut[p] ? "put credit spread" : "call debit spread"), down = (p) => (sellPut[p] ? "put debit spread" : "call credit spread");
    if (shape === CALL) return "Long call";
    if (shape === PUT) return "Long put";
    if (shape === DOUBLE) return a === b ? "Long straddle" : "Long strangle";
    if (shape === BULL) return buyPut[a] ? "Put credit spread" : "Call debit spread";
    if (shape === BEAR) return sellPut[a] ? "Put debit spread" : "Call credit spread";
    if (shape === BODY || shape === WINGS) {
      const low = shape === BODY ? buyPut[a] : sellPut[a], high = shape === BODY ? sellPut[b] : buyPut[b], shut = pj[a] === pi[b];
      const kind = low === high ? (low ? "put" : "call") : "iron", form = shut ? "butterfly" : "condor", even = Math.abs(w[a] - w[b]) < 1e-9;
      if (shape === WINGS) return "Reverse " + kind + " " + form;
      return (even ? kind[0].toUpperCase() + kind.slice(1) : "Broken-wing " + kind) + " " + form;
    }
    const call = shape === CALL_BULL || shape === CALL_BEAR, rise = shape === CALL_BULL || shape === PUT_BULL;
    const back = rise ? buyPut[b] === 1 && a === pi[b] && !call : sellPut[b] === 0 && a === pj[b] && call;
    return back ? (call ? "Call backspread" : "Put backspread") : (call ? "Long call, " : "Long put, ") + (rise ? up(b) : down(b));
  }

  function describe(m, view, kl) {
    const legs = legsOf(m.shape, m.a, m.b);
    const cost = legs.reduce((t, l) => t + l.qty * (l.qty > 0 ? l.ask : l.bid), 0);
    const prof = expiryProfile(legs.map((l) => ({ type: l.type, K: l.K, side: Math.sign(l.qty), qty: Math.abs(l.qty) })), cost);
    const chance = (cdf) => prof.profitIntervals.reduce((t, [x, y]) => t + (y === null ? 1 : cdf(Math.log(y / law.F))) - (x > 0 ? cdf(Math.log(x / law.F)) : 0), 0);
    return {
      name: nameOf(m.shape, m.a, m.b), shape: SHAPES[m.shape], legs, cost: cost * CONTRACT_SHARES,
      worst: prof.maxLoss === null ? null : prof.maxLoss * CONTRACT_SHARES, best: prof.maxProfit === null ? null : prof.maxProfit * CONTRACT_SHARES,
      unlimited: prof.profitUnbounded, breakevens: prof.breakevens, gains: prof.profitIntervals,
      chance: { market: chance(law.cdf), view: chance((x) => viewCdf(law, view, x)) },
      fit: kl > 0 ? Math.min(1, m.growth / kl) : 0, growth: m.growth, share: m.share, risk: m.L * CONTRACT_SHARES * law.D,
    };
  }

  return { law, book: bk, grid, prob, tried, describe, read, measure, grow, legsOf, marks, fromMarks, moments: () => ({ a1, a2, T0, T1, T2, M1, M2 }) };
}
