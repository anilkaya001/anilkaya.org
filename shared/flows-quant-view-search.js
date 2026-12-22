import { CONTRACT_SHARES } from "./flows-quant-bs.js";
import { sliceCallU } from "./flows-quant-smile.js";
import { expiryProfile } from "./flows-quant-engine.js";
import { VIEW, VIEW_WHY, growthGrid, weigh, bestShare, growthAt, viewCdf } from "./flows-quant-view.js";

export const SHAPES = Object.freeze(["call", "put", "double", "bull", "bear", "body", "wings", "callBull", "callBear", "putBull", "putBear"]);
const CALL = 0, PUT = 1, DOUBLE = 2, BULL = 3, BEAR = 4, BODY = 5, WINGS = 6, CALL_BULL = 7, CALL_BEAR = 8, PUT_BULL = 9, PUT_BEAR = 10;

const priced = (q) => q !== null && q !== undefined && q.ask > 0 && q.bid >= 0 && q.ask >= q.bid;

export function bookOf(law, strikes) {
  const n = strikes.length, D = law.D, F = law.F;
  const K = Float64Array.from(strikes, (s) => s.K), f = Float64Array.from(strikes, (s) => sliceCallU(law.slice, s.K));
  const col = (type, k) => Float64Array.from(strikes, (s) => (priced(s[type]) ? s[type][k] / D : NaN));
  const cb = col("C", "bid"), ca = col("C", "ask"), pb = col("P", "bid"), pa = col("P", "ask");
  const sale = (type) => Uint8Array.from(strikes, (s) => (priced(s[type]) && s[type].bid >= VIEW.SELL_MIN ? 1 : 0)), cs = sale("C"), ps = sale("P");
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
    const okB = (put ? ps[j] : cs[j]) === 1 && long > 0;
    buyA[p] = okB ? (put ? W : 0) + long - short : Infinity;
    buyE[p] = okB ? fair : Infinity;
    const down = K[i] < F, sold = down ? pb[i] : cb[i], held = down ? pa[j] : ca[j];
    sellPut[p] = down ? 1 : 0;
    const okS = (down ? ps[i] : cs[i]) === 1 && held > 0;
    sellA[p] = okS ? (down ? W : 0) + sold - held : -Infinity;
    sellE[p] = okS ? fair : -Infinity;
  }
  const callA = ca, callE = f, putA = pa, putE = f.map((v, i) => v - F + K[i]);
  return { n, np, K, f, first, pi, pj, w, buyA, buyE, sellA, sellE, buyPut, sellPut, callA, callE, putA, putE, strikes };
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

export function createSearch(law, strikes) {
  const bk = bookOf(law, strikes), { n, np, K, first, pi, pj, w, buyA, buyE, sellA, sellE, buyPut, sellPut, callA, callE, putA, putE } = bk;
  const grid = growthGrid(law, K), N = grid.n, S = grid.S;
  const cell = new Uint8Array(N), quoted = new Float64Array(n + 1), tried = countShapes(bk);
  const halves = n <= VIEW.SPLIT ? 2 : 1, half = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    let j = 0;
    while (j < n && K[j] <= S[i]) j++;
    cell[i] = j; quoted[j] += grid.q[i];
    half[i] = halves * j + (halves > 1 && grid.x[i] > (j === 0 ? law.lo : j === n ? law.hi : Math.log(K[j - 1] * K[j]) / 2 - Math.log(law.F)) ? 1 : 0);
  }
  const prob = new Float64Array(N), T0 = new Float64Array(n + 1), T1 = new Float64Array(n + 1), mean = new Float64Array(np), callM = new Float64Array(n), putM = new Float64Array(n);
  const A0 = new Float64Array(halves * (n + 1)), A1 = new Float64Array(halves * (n + 1)), cs = new Float64Array(halves * (n + 1)), cp = new Float64Array(halves * (n + 1)), cr = new Float64Array(halves * (n + 1));
  const ls = new Float64Array(N), pc = new Float64Array(N), R = new Float64Array(N), Rx = new Float64Array(N);
  let atoms = 0, live = 0, exact = 0, rated = 0, picks = [], coarse = VIEW.COARSE, starts = VIEW.STARTS;
  const pair = (i, j) => first[i] + j - i - 1;

  function condense() {
    T0.fill(0); T1.fill(0); A0.fill(0); A1.fill(0);
    live = 0; atoms = 0;
    for (let i = 0; i < N; i++) {
      const p = prob[i], s = p * S[i];
      T0[cell[i]] += p; T1[cell[i]] += s; A0[half[i]] += p; A1[half[i]] += s;
      if (p > 1e-16) { ls[live] = S[i]; pc[live++] = p; }
    }
    for (let j = 0; j < A0.length; j++) if (A0[j] > 1e-13) { cs[atoms] = A1[j] / A0[j]; cp[atoms++] = A0[j]; }
    let all = 0, sum = 0, next = 0;
    const list = [], turns = Math.min(n, coarse);
    for (let j = 0; j <= n; j++) {
      all += T1[j]; sum += (T0[j] + quoted[j]) / 2;
      if (j < n && (sum >= (next + 0.5) / turns || j === 0 || j === n - 1 || n - j <= turns - list.length)) { list.push(j); while ((next + 0.5) / turns <= sum) next++; }
    }
    picks = list;
    for (let j = n - 1; j >= 1; j--) { T0[j] += T0[j + 1]; T1[j] += T1[j + 1]; }
    for (let k = 0; k < n; k++) { callM[k] = T1[k + 1] - K[k] * T0[k + 1]; putM[k] = callM[k] - all + K[k]; }
    for (let p = 0; p < np; p++) mean[p] = callM[pi[p]] - callM[pj[p]];
  }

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

  const now = { c: -1, x: -1, p: -1, u: 0, q: -1, v: 0, kc: Infinity, kx: -Infinity, k1: 0, w1: 0, k2: 0, w2: 0, A: 0, C: 0, low: 0, L: 0 };

  function payAt(s) {
    let v = 0;
    if (s > now.kc) v += s - now.kc;
    if (s < now.kx) v += now.kx - s;
    if (now.u !== 0) { const d = s - now.k1; if (d > 0) v += now.u * (d < now.w1 ? d : now.w1); }
    if (now.v !== 0) { const d = s - now.k2; if (d > 0) v += now.v * (d < now.w2 ? d : now.w2); }
    return v;
  }

  function hold(shape, a, b) {
    let c = -1, x = -1, p = -1, u = 0, q = -1, v = 0;
    if (shape === CALL) c = a;
    else if (shape === PUT) x = a;
    else if (shape === DOUBLE) { x = a; c = b; }
    else if (shape === BULL || shape === BEAR) { p = a; u = shape === BULL ? 1 : -1; }
    else if (shape === BODY || shape === WINGS) { p = a; q = b; u = shape === BODY ? 1 : -1; v = -u; }
    else { if (shape === CALL_BULL || shape === CALL_BEAR) c = a; else x = a; p = b; u = shape === CALL_BULL || shape === PUT_BULL ? 1 : -1; }
    let A = 0, E = 0;
    if (c >= 0) { A += callA[c]; E += callE[c]; }
    if (x >= 0) { A += putA[x]; E += putE[x]; }
    if (p >= 0) { A += u > 0 ? buyA[p] : -sellA[p]; E += u > 0 ? buyE[p] : -sellE[p]; }
    if (q >= 0) { A += v > 0 ? buyA[q] : -sellA[q]; E += v > 0 ? buyE[q] : -sellE[q]; }
    now.c = c; now.x = x; now.p = p; now.u = u; now.q = q; now.v = v;
    now.kc = c >= 0 ? K[c] : Infinity; now.kx = x >= 0 ? K[x] : -Infinity;
    now.k1 = p >= 0 ? K[pi[p]] : 0; now.w1 = p >= 0 ? w[p] : 0; now.k2 = q >= 0 ? K[pi[q]] : 0; now.w2 = q >= 0 ? w[q] : 0;
    now.A = A; now.C = A > E ? A : E;
    let low = payAt(0), t;
    if (c >= 0 && (t = payAt(now.kc)) < low) low = t;
    if (x >= 0 && (t = payAt(now.kx)) < low) low = t;
    if (p >= 0) { if ((t = payAt(now.k1)) < low) low = t; if ((t = payAt(now.k1 + now.w1)) < low) low = t; }
    if (q >= 0) { if ((t = payAt(now.k2)) < low) low = t; if ((t = payAt(now.k2 + now.w2)) < low) low = t; }
    now.low = low; now.L = now.C - low;
    return A - low > 1e-9;
  }

  function fill(xs, count, ps, out, C = now.C) {
    const { kc, kx, k1, w1, u, k2, w2, v } = now, inv = 1 / (C - now.low);
    let mu = 0;
    for (let i = 0; i < count; i++) {
      const s = xs[i];
      let y = -C;
      if (s > kc) y += s - kc;
      if (s < kx) y += kx - s;
      if (u !== 0) { const d = s - k1; if (d > 0) y += u * (d < w1 ? d : w1); }
      if (v !== 0) { const d = s - k2; if (d > 0) y += v * (d < w2 ? d : w2); }
      y *= inv;
      out[i] = y; mu += ps[i] * y;
    }
    return mu;
  }

  function rough(shape, a, b) {
    if (!hold(shape, a, b)) return 0;
    rated++;
    if (!(fill(cs, atoms, cp, cr) > 0)) return 0;
    let lo = 0, hi = VIEW.SHARE_CAP, u = VIEW.SHARE_CAP;
    for (let it = 0; it < 8; it++) {
      let d = 0, h = 0;
      for (let i = 0; i < atoms; i++) { const r = cr[i], t = r / (1 + u * r), y = cp[i] * t; d += y; h -= y * t; }
      if (d > 0) { if (!it) break; lo = u; } else hi = u;
      const next = u - d / h, step = next - u;
      u = next > lo && next < hi ? next : (lo + hi) / 2;
      if (step < 1e-3 && step > -1e-3) break;
    }
    return growthAt(cr, cp, atoms, u);
  }

  function measure(shape, a, b) {
    if (!hold(shape, a, b)) return null;
    exact++;
    const mu = fill(ls, live, pc, R);
    return { shape, a, b, C: now.C, L: now.L, mu, share: 0, growth: 0 };
  }

  function grow(m) {
    const g = bestShare(R, pc, live, VIEW.SHARE_CAP);
    m.share = g.share; m.growth = g.growth;
    return m;
  }

  function paid(m) {
    if (!hold(m.shape, m.a, m.b) || !(fill(ls, live, pc, R, now.A) > 0)) return null;
    fill(S, N, grid.q, Rx, now.A);
    const full = bestShare(R, pc, live), share = Math.min(full.share, VIEW.SHARE_CAP);
    return { full, share, growth: growthAt(R, pc, live, share), against: growthAt(Rx, grid.q, N, share), over: now.C - now.A, risk: now.A - now.low };
  }

  function stakes(m) {
    const d = m.share > 0 ? paid(m) : null;
    if (!d) return null;
    const at = [], growth = [], against = [];
    for (let j = 0; j <= VIEW.STAKE_TO; j++) {
      const u = d.full.share * j / VIEW.STAKE_AT;
      if (u > VIEW.SHARE_MAX) break;
      at.push(u); growth.push(growthAt(R, pc, live, u)); against.push(growthAt(Rx, grid.q, N, u));
    }
    return { at, growth, against };
  }

  function scan() {
    const tops = SHAPES.map(() => []);
    const offer = (shape, C, gain, low, a, b) => {
      const ex = gain - C;
      if (!(ex > 0)) return;
      const list = tops[shape], floor = list.length < starts ? 0 : list[starts - 1][0];
      if (floor > 0 && !(ex > floor * (gain - low - ex))) return;
      const g = rough(shape, a, b);
      if (!(g > floor)) return;
      let i = list.length < starts ? list.length : starts - 1;
      while (i > 0 && list[i - 1][0] < g) { list[i] = list[i - 1]; i--; }
      list[i] = [g, a, b];
    };
    const top = (x, y) => (x > y ? x : y);
    for (const k of picks) {
      const ck = callA[k] > 0, pk = putA[k] > 0;
      if (ck) offer(CALL, top(callA[k], callE[k]), callM[k], 0, k, -1);
      if (pk) offer(PUT, top(putA[k], putE[k]), putM[k], 0, k, -1);
      if (pk) for (const j of picks) if (j >= k && callA[j] > 0) offer(DOUBLE, top(putA[k] + callA[j], putE[k] + callE[j]), putM[k] + callM[j], 0, k, j);
    }
    for (const i of picks) for (const j of picks) {
      if (j <= i) continue;
      const p = pair(i, j), W = w[p], m = mean[p], buy = buyA[p] < Infinity, sell = sellA[p] > -Infinity;
      if (buy) offer(BULL, top(buyA[p], buyE[p]), m, 0, p, -1);
      if (sell) offer(BEAR, top(-sellA[p], -sellE[p]), -m, -W, p, -1);
      for (const k of picks) {
        if (k >= j) for (const l of picks) {
          if (l <= k) continue;
          const q = pair(k, l);
          if (buy && sellA[q] > -Infinity) offer(BODY, top(buyA[p] - sellA[q], buyE[p] - sellE[q]), m - mean[q], w[q] > W ? W - w[q] : 0, p, q);
          if (sell && buyA[q] < Infinity) offer(WINGS, top(buyA[q] - sellA[p], buyE[q] - sellE[p]), mean[q] - m, -W, p, q);
        }
        const inner = k > i ? K[k] - K[i] : 0;
        if (callA[k] > 0) {
          if (buy && (k !== j || buyPut[p])) offer(CALL_BULL, top(callA[k] + buyA[p], callE[k] + buyE[p]), callM[k] + m, 0, k, p);
          if (sell && (k !== i || sellPut[p])) offer(CALL_BEAR, top(callA[k] - sellA[p], callE[k] - sellE[p]), callM[k] - m, k >= j ? -W : -inner, k, p);
        }
        if (putA[k] > 0) {
          if (buy && (k !== j || !buyPut[p])) offer(PUT_BULL, top(putA[k] + buyA[p], putE[k] + buyE[p]), putM[k] + m, k >= j ? W : inner, k, p);
          if (sell && (k !== i || !sellPut[p])) offer(PUT_BEAR, top(putA[k] - sellA[p], putE[k] - sellE[p]), putM[k] - m, -W, k, p);
        }
      }
    }
    return tops;
  }

  const MOVES = [1, 2, 3, 4].map((len) => {
    const out = [];
    const both = (m) => out.push(m, m.map((v) => -v));
    for (let i = 0; i < len; i++) both(Array.from({ length: len }, (_, k) => (k === i ? 1 : 0)));
    if (len > 1) both(new Array(len).fill(1));
    if (len === 2) both([-1, 1]);
    if (len === 3) for (const m of [[0, 1, 1], [0, -1, 1], [1, 1, 0], [1, 0, 1], [1, -1, 0], [1, 0, -1]]) both(m);
    if (len === 4) for (const m of [[0, 1, 1, 0], [-1, 0, 0, 1], [0, -1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1], [-1, 1, 0, 0], [0, 0, -1, 1]]) both(m);
    return out;
  });

  function walk(shape, start) {
    let [own, a, b] = start;
    for (let step = VIEW.STRIDE; step >= 1; step >>= 1) for (let turn = 0; turn < VIEW.CLIMB; turn++) {
      const m = marks(shape, a, b);
      let won = null;
      for (const d of MOVES[m.length - 1]) {
        const id = fromMarks(shape, m.map((v, i) => v + step * d[i]));
        if (!id) continue;
        const g = rough(shape, id[0], id[1]);
        if (g > own) { own = g; won = id; }
      }
      if (!won) break;
      [a, b] = won;
    }
    return [own, a, b];
  }

  function climb(start) {
    let own = start;
    for (let turn = 0; turn < VIEW.CLIMB; turn++) {
      const m = marks(own.shape, own.a, own.b);
      let next = own;
      for (const d of MOVES[m.length - 1]) {
        const id = fromMarks(own.shape, m.map((v, i) => v + d[i]));
        if (!id || !(rough(own.shape, id[0], id[1]) > own.growth * VIEW.CHASE)) continue;
        const t = measure(own.shape, id[0], id[1]);
        if (!t || !(t.mu > 0)) continue;
        grow(t);
        if (t.growth > next.growth * (1 + 1e-12)) next = t;
      }
      if (next === own) break;
      own = next;
    }
    return own;
  }

  function legsOf(shape, a, b) {
    const by = new Map();
    for (const [type, k, side] of unitsOf(shape, a, b)) { const id = type + k, e = by.get(id) || { type, i: k, qty: 0 }; e.qty += side; by.set(id, e); }
    return [...by.values()].filter((e) => e.qty !== 0).sort((m, o) => m.i - o.i || (m.type < o.type ? 1 : -1))
      .map((e) => { const s = strikes[e.i], q = s[e.type]; return { type: e.type, K: s.K, qty: e.qty, bid: q.bid, ask: q.ask, sym: q.sym }; });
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

  const count = (list) => new Set(list.map((u) => u[0] + u[1] + u[2])).size, lines = (m) => count(unitsOf(m.shape, m.a, m.b));
  const repeats = (x, y) => lines(x) >= lines(y) && alike(x, y) >= VIEW.ALIKE;

  function trim(m, line) {
    const units = unitsOf(m.shape, m.a, m.b), n1 = units.length;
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

  function outward(m) {
    const units = unitsOf(m.shape, m.a, m.b), C = units.find((u) => u[0] === "C" && u[2] > 0), P = units.find((u) => u[0] === "P" && u[2] > 0);
    if (!C || !P || P[1] <= C[1]) return m;
    const left = [];
    for (const u of units.map((v) => (v === C ? ["P", C[1], 1] : v === P ? ["C", P[1], 1] : v))) { const i = left.findIndex((v) => v[0] === u[0] && v[1] === u[1] && v[2] === -u[2]); if (i < 0) left.push(u); else left.splice(i, 1); }
    const id = shapeOf(left), t = id && measure(id[0], id[1], id[2]);
    return t && t.mu > 0 && grow(t).growth >= m.growth * (1 - VIEW.TIE) ? t : m;
  }

  function read(view, depth = VIEW) {
    const { kl } = weigh(law, grid, view, prob);
    coarse = depth.coarse || VIEW.COARSE; starts = depth.starts || VIEW.STARTS;
    exact = 0; rated = 0;
    const base = { view, kl, tried, exact, rated, peak: null, best: null, others: [], all: [] };
    if (n < VIEW.STRIKES_MIN) return { ...base, why: VIEW_WHY.strikes };
    if (!(kl > VIEW.SAME_KL)) return { ...base, why: VIEW_WHY.same };
    condense();
    const found = [];
    scan().forEach((list, shape) => {
      let own = null;
      const seen = new Set();
      for (const start of list) {
        const [, a, b] = walk(shape, start), key = a + ":" + b;
        if (seen.has(key)) continue;
        seen.add(key);
        const m = measure(shape, a, b);
        if (!m || !(m.mu > 0)) continue;
        grow(m);
        if (!own || m.growth > own.growth) own = m;
      }
      if (own && own.growth > 0) found.push(own);
    });
    if (!found.length) return { ...base, exact, rated, why: VIEW_WHY.costs };
    found.sort((x, y) => y.growth - x.growth);
    const line = found[0].growth * VIEW.CHASE, all = found.map((m) => (m.growth >= line ? climb(m) : m)).sort((x, y) => y.growth - x.growth);
    const tidy = (m) => { const line = m.growth - VIEW.EARN * kl, own = trim(outward(trim(m, line)), line); own.whole = m.growth; return own; }, best = tidy(all[0]), shown = paid(best).growth, others = [];
    for (const m of all) {
      if (others.length >= VIEW.RUNNERS || m.growth < best.growth * VIEW.NEAR) break;
      const t = tidy(m);
      if (t.shape === best.shape || t.growth > best.growth || t.growth < best.growth * VIEW.NEAR || repeats(t, best) || others.some((o) => o.shape === t.shape || repeats(t, o))) continue;
      t.shown = paid(t).growth;
      if (t.shown <= shown) others.push(t);
    }
    return { ...base, exact, rated, why: null, peak: all[0], best, others: others.sort((x, y) => y.shown - x.shown), all };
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
    const at = paid(m), part = (g) => (kl > 0 ? g / kl : 0);
    const chance = (cdf) => prof.profitIntervals.reduce((t, [x, y]) => t + (y === null ? 1 : cdf(Math.log(y / law.F))) - (x > 0 ? cdf(Math.log(x / law.F)) : 0), 0);
    return {
      name: nameOf(m.shape, m.a, m.b), shape: SHAPES[m.shape], legs, cost: cost * CONTRACT_SHARES,
      worst: prof.maxLoss === null ? null : prof.maxLoss * CONTRACT_SHARES, best: prof.maxProfit === null ? null : prof.maxProfit * CONTRACT_SHARES,
      unlimited: prof.profitUnbounded, breakevens: prof.breakevens, gains: prof.profitIntervals,
      chance: { market: chance(law.cdf), view: chance((x) => viewCdf(law, view, x)) },
      fit: part(at.growth), growth: at.growth, share: at.share, full: at.full, against: at.against, risk: at.risk * CONTRACT_SHARES * law.D,
      used: (cost + at.over * law.D) * CONTRACT_SHARES, usedFit: part(m.growth),
    };
  }

  return { law, book: bk, grid, prob, tried, describe, read, measure, grow, paid, stakes, rough, legsOf, marks, fromMarks, means: () => ({ mean, callM, putM }), picks: () => picks.slice() };
}
