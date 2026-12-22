import { benjaminiHochberg, quantileSorted } from "./flows-stats.js";

export const ANALOGUE = Object.freeze({
  CASES: 12,
  BAR: 0.75,
  NEAR: 3,
  GAP: 6,
  HORIZONS: Object.freeze([1, 5, 10]),
  BLOCK: 30,
  LEVEL: 0.05,
  FDR: 0.1,
  YEAR: 252,
  WARM: 63,
  WARM_FLOW: 42,
  WEEK: 5,
  MONTH: 21,
  HIGH: 63,
  CLIP: 4,
  MIN_WORTH: 5,
  MIN_SESSIONS: 100,
  MIN_SHARE: 0.8,
  MAD: 1.4826,
});

export const MEASURES = Object.freeze(["r1", "r5", "r21", "vol", "high", "gamma", "premium", "putcall"]);

export const PRICE_MEASURES = 5;

export const BANDS = Object.freeze([0.1, 0.25, 0.5, 0.75, 0.9]);

const fin = (v) => typeof v === "number" && Number.isFinite(v);

const HMAX = ANALOGUE.HORIZONS[ANALOGUE.HORIZONS.length - 1];

function below(s, n, v) {
  let a = 0, b = n;
  while (a < b) { const m = (a + b) >> 1; if (s[m] < v) a = m + 1; else b = m; }
  return a;
}

function atMost(s, n, v) {
  let a = 0, b = n;
  while (a < b) { const m = (a + b) >> 1; if (s[m] <= v) a = m + 1; else b = m; }
  return a;
}

export const medianSorted = (s, n) => (n % 2 ? s[n >> 1] : (s[(n >> 1) - 1] + s[n >> 1]) / 2);

export function madSorted(s, n, m) {
  let b = below(s, n, m), a = b - 1, prev = 0, here = 0;
  for (let i = 0; i <= n >> 1; i++) {
    prev = here;
    const l = a >= 0 ? m - s[a] : Infinity, r = b < n ? s[b] - m : Infinity;
    if (l < r) { here = l; a--; } else { here = r; b++; }
  }
  return n % 2 ? here : (prev + here) / 2;
}

export function trailing(values, keep, min, read) {
  const n = values.length, out = new Array(n).fill(null), s = new Float64Array(keep + 1);
  let m = 0;
  for (let t = 0; t < n; t++) {
    const gone = t >= keep ? values[t - keep] : null;
    if (fin(gone)) { const i = below(s, m, gone); s.copyWithin(i, i + 1, m); m--; }
    const v = values[t];
    if (!fin(v)) continue;
    const i = atMost(s, m, v);
    s.copyWithin(i + 1, i, m);
    s[i] = v;
    m++;
    if (m >= min) out[t] = read(s, m, v);
  }
  return out;
}

const typicalOf = (s, m) => { const d = ANALOGUE.MAD * madSorted(s, m, medianSorted(s, m)); return d > 0 ? d : null; };

const placeOf = (s, m, v) => (below(s, m, v) + atMost(s, m, v)) / (2 * m);

const unusualOf = (s, m, v) => { const c = medianSorted(s, m), d = ANALOGUE.MAD * madSorted(s, m, c); return d > 0 ? (v - c) / d : null; };

const typicalSizeOf = (s, m) => { const c = medianSorted(s, m); return c > 0 ? c : null; };

export function seriesOf({ days, closes, breaks = [], hist = null }) {
  const n = days.length, cut = new Set(breaks), r = new Array(n).fill(null), run = new Int32Array(n), L = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const a = closes[i - 1], b = closes[i];
    if (fin(a) && fin(b) && a > 0 && b > 0 && !cut.has(days[i - 1]) && !cut.has(days[i])) r[i] = Math.log(b / a);
    L[i] = L[i - 1] + (r[i] === null ? 0 : r[i]);
    run[i] = r[i] === null ? 0 : run[i - 1] + 1;
  }
  const at = new Map((hist && Array.isArray(hist.days) ? hist.days : []).map((d, i) => [d, i]));
  const col = (key) => days.map((d) => { const j = at.get(d), x = j === undefined || !hist[key] ? null : hist[key][j]; return fin(x) ? x : null; });
  const pc = col("pc");
  return {
    n, days, r, run, L,
    g: col("g"), np: col("np"),
    pc: pc.map((v) => (v > 0 ? Math.log(v) : null)),
  };
}

export function statesOf(S) {
  const { WEEK, MONTH, HIGH, YEAR, WARM, WARM_FLOW } = ANALOGUE, { n, r, run, L } = S;
  const day = trailing(r, YEAR, WARM, typicalOf);
  const X = MEASURES.map(() => new Array(n).fill(null));
  for (let i = 0; i < n; i++) {
    const s = day[i];
    if (s === null || run[i] < HIGH - 1) continue;
    let q = 0, top = L[i];
    const m = (L[i] - L[i - MONTH]) / MONTH;
    for (let k = i - MONTH + 1; k <= i; k++) q += (r[k] - m) * (r[k] - m);
    for (let k = i - HIGH + 1; k < i; k++) if (L[k] > top) top = L[k];
    X[0][i] = r[i] / s;
    X[1][i] = (L[i] - L[i - WEEK]) / s;
    X[2][i] = (L[i] - L[i - MONTH]) / s;
    X[3][i] = q > 0 ? Math.log(Math.sqrt(q / (MONTH - 1)) / s) : null;
    X[4][i] = (L[i] - top) / s;
  }
  const size = trailing(S.np.map((v) => (v === null ? null : Math.abs(v))), YEAR, WARM_FLOW, typicalSizeOf);
  X[5] = trailing(S.g, YEAR, WARM_FLOW, placeOf);
  X[6] = S.np.map((v, i) => (v === null || size[i] === null ? null : v / size[i]));
  X[7] = trailing(S.pc, YEAR, WARM_FLOW, unusualOf);
  return { day, X };
}

export function ledoitWolf(Z, rows) {
  const p = Z.length, n = rows.length, mu = new Float64Array(p), S = new Float64Array(p * p), x = new Float64Array(p);
  for (const t of rows) for (let j = 0; j < p; j++) mu[j] += Z[j][t] / n;
  let four = 0;
  for (const t of rows) {
    let q = 0;
    for (let j = 0; j < p; j++) { x[j] = Z[j][t] - mu[j]; q += x[j] * x[j]; }
    four += q * q / n;
    for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) S[i * p + j] += x[i] * x[j] / n;
  }
  let tr = 0, all = 0;
  for (let i = 0; i < p; i++) tr += S[i * p + i];
  for (const v of S) all += v * v;
  const m = tr / p, d2 = all - p * m * m, b2 = Math.min(Math.max((four - all) / n, 0), d2), shrink = d2 > 0 ? b2 / d2 : 0;
  for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) S[i * p + j] = (1 - shrink) * S[i * p + j] + (i === j ? shrink * m : 0);
  return { cov: S, shrink };
}

export function cholesky(A, p) {
  const G = new Float64Array(p * p);
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      let v = A[i * p + j];
      for (let k = 0; k < j; k++) v -= G[i * p + k] * G[j * p + k];
      if (i === j) { if (!(v > 0)) return null; G[i * p + i] = Math.sqrt(v); } else G[i * p + j] = v / G[j * p + j];
    }
  }
  return G;
}

export function squaredDistance(G, p, a, b) {
  const y = new Float64Array(p);
  let q = 0;
  for (let i = 0; i < p; i++) {
    let v = a[i] - b[i];
    for (let k = 0; k < i; k++) v -= G[i * p + k] * y[k];
    y[i] = v / G[i * p + i];
    q += y[i] * y[i];
  }
  return q;
}

export function pickCases(at, d2, { cases = ANALOGUE.CASES, gap = ANALOGUE.GAP, bar = Infinity } = {}) {
  const thin = (radius, keep) => {
    let c = 0, last = -Infinity;
    for (let e = 0; e < at.length; e++) if (d2[e] <= radius && d2[e] < bar && at[e] - last >= gap) { c++; last = at[e]; if (keep) keep.push(e); }
    return c;
  };
  const radii = Array.from(d2).filter((v) => v < bar).sort((a, b) => a - b), out = [];
  if (!radii.length) return out;
  let a = 0, b = radii.length - 1;
  while (a < b) { const m = (a + b) >> 1; if (thin(radii[m]) >= cases) b = m; else a = m + 1; }
  thin(radii[a], out);
  return out;
}

export function centredRanks(y) {
  const n = y.length, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => y[a] - y[b] || a - b), R = new Float64Array(n);
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && y[order[j + 1]] === y[order[i]]) j++;
    for (let k = i; k <= j; k++) R[order[k]] = ((i + j) / 2 + 0.5) / n - 0.5;
    i = j + 1;
  }
  return R;
}

export function worthOf(at, w, h) {
  let s = 0, q = 0;
  for (let i = 0; i < at.length; i++) {
    s += w[i];
    for (let j = 0; j < at.length; j++) q += w[i] * w[j] * Math.max(0, 1 - Math.abs(at[i] - at[j]) / h);
  }
  return q > 0 ? (s * s) / q : 0;
}

export function weightedMedian(v, w) {
  const order = v.map((_, i) => i).sort((a, b) => v[a] - v[b] || a - b), half = w.reduce((a, b) => a + b, 0) / 2;
  let c = 0;
  for (let k = 0; k < order.length; k++) {
    c += w[order[k]];
    if (c > half) return v[order[k]];
    if (c === half) return k + 1 < order.length ? (v[order[k]] + v[order[k + 1]]) / 2 : v[order[k]];
  }
  return null;
}

export function orders(n) {
  if (n < 2) return [[0]];
  const out = [];
  for (const rest of orders(n - 1)) for (let at = rest.length; at >= 0; at--) out.push([...rest.slice(0, at), n - 1, ...rest.slice(at)]);
  return out;
}

export function nth(values, k) {
  const v = values.slice();
  let a = 0, b = v.length - 1;
  while (a < b) {
    const x = v[(a + b) >> 1];
    let i = a, j = b;
    while (i <= j) {
      while (v[i] < x) i++;
      while (v[j] > x) j--;
      if (i <= j) { const t = v[i]; v[i] = v[j]; v[j] = t; i++; j--; }
    }
    if (k <= j) b = j; else if (k >= i) a = i; else break;
  }
  return v[k];
}

export function blockTest(R, picks, w, { block = ANALOGUE.BLOCK } = {}) {
  const m = R[0].length, J = R.length, nb = Math.max(2, Math.round(m / block)), all = orders(nb), N = all.length * m, total = w.reduce((a, b) => a + b, 0);
  const cut = Array.from({ length: nb + 1 }, (_, i) => Math.round((i * m) / nb)), of = new Int32Array(m), held = Array.from({ length: nb }, () => new Map()), D = R.map(() => new Float64Array(N));
  for (let b = 0; b < nb; b++) of.fill(b, cut[b], cut[b + 1]);
  const laid = (b, start) => {
    const out = R.map(() => new Float64Array(m));
    for (let shift = 0; shift < m; shift++) for (let i = 0; i < picks.length; i++) {
      const x = (picks[i] + shift) % m;
      if (of[x] === b) for (let j = 0; j < J; j++) out[j][shift] += (w[i] * R[j][start + x - cut[b]]) / total;
    }
    return out;
  };
  all.forEach((order, k) => {
    let start = 0;
    for (const b of order) {
      if (!held[b].has(start)) held[b].set(start, laid(b, start));
      const add = held[b].get(start);
      for (let j = 0; j < J; j++) { const to = D[j], from = add[j]; for (let shift = 0, q = k * m; shift < m; shift++, q++) to[q] += from[shift]; }
      start += cut[b + 1] - cut[b];
    }
  });
  const mean = new Float64Array(J), sd = new Float64Array(J), top = new Float64Array(N);
  for (let j = 0; j < J; j++) {
    const v = D[j];
    let c = 0, s = 0;
    for (let q = 0; q < N; q++) c += v[q];
    c /= N;
    for (let q = 0; q < N; q++) s += (v[q] - c) * (v[q] - c);
    s = Math.sqrt(s / N);
    mean[j] = c;
    sd[j] = s;
    if (s > 0) for (let q = 0; q < N; q++) { const z = Math.abs(v[q] - c) / s; if (z > top[q]) top[q] = z; }
  }
  const share = (z) => { let c = 0; for (let q = 0; q < N; q++) if (top[q] >= z - 1e-12) c++; return c / N; };
  const stat = D.map((v) => v[0]), z = stat.map((v, j) => (sd[j] > 0 ? (v - mean[j]) / sd[j] : 0));
  const p = share(top[0]), edge = nth(top, N - 1 - Math.floor(ANALOGUE.LEVEL * N));
  return { stat, z, arrangements: N, each: z.map((v) => share(Math.abs(v))), p, band: stat.map((_, j) => [mean[j] - edge * sd[j], mean[j] + edge * sd[j]]) };
}

export function analogue(input, { at = input.days.length - 1 } = {}) {
  const A = ANALOGUE, S = seriesOf({ ...input, days: input.days.slice(0, at + 1), closes: input.closes.slice(0, at + 1) });
  const T = S.n - 1, { day, X } = statesOf(S), base = { day: S.days[T] || null, sessions: S.n };
  const priced = [];
  for (let i = 0; i < S.n; i++) if (X.slice(0, PRICE_MEASURES).every((c) => c[i] !== null)) priced.push(i);
  if (!priced.length) return { ...base, status: "thin", eligible: 0 };
  if (priced[priced.length - 1] !== T) return { ...base, status: "unread", eligible: 0 };

  const cols = [], used = [], left = [], scale = [];
  X.forEach((c, j) => {
    const have = priced.filter((i) => c[i] !== null), v = Float64Array.from(have, (i) => c[i]).sort(), m = v.length ? medianSorted(v, v.length) : null;
    const s = v.length ? A.MAD * madSorted(v, v.length, m) : 0;
    const ok = j < PRICE_MEASURES || (c[T] !== null && have.length >= A.MIN_SHARE * priced.length);
    if (!ok || !(s > 0)) { left.push(MEASURES[j]); return; }
    used.push(j);
    scale.push([m, s]);
    cols.push(c.map((x) => (x === null ? null : Math.max(-A.CLIP, Math.min(A.CLIP, (x - m) / s)))));
  });
  const rows = priced.filter((i) => cols.every((c) => c[i] !== null)), p = cols.length;
  const el = rows.filter((i) => i + HMAX <= T && S.run[i + HMAX] >= HMAX);
  const some = { ...base, measures: used.map((j) => MEASURES[j]), left, eligible: el.length, typical: day[T] };
  if (el.length < A.MIN_SESSIONS || !p) return { ...some, status: "thin" };

  const { cov, shrink } = ledoitWolf(cols, rows), G = cholesky(cov, p);
  if (!G) return { ...some, status: "unread" };
  const vec = (i) => cols.map((c) => c[i]), now = vec(T), d2 = el.map((i) => squaredDistance(G, p, vec(i), now));
  const bar = A.BAR * 2 * p, picks = pickCases(el, d2, { bar }), w = picks.map((e) => 1 - d2[e] / bar), when = picks.map((e) => el[e]);
  const path = (i, from, to) => { const out = []; for (let k = from; k <= to; k++) out.push((S.L[i + k] - S.L[i]) / day[i]); return out; };
  const state = (i) => X.map((c) => c[i]), scaled = (i) => MEASURES.map((_, j) => (used.includes(j) ? cols[used.indexOf(j)][i] : null));
  const Y = A.HORIZONS.map((h) => Float64Array.from(el, (i) => (S.L[i + h] - S.L[i]) / day[i])), worth = A.HORIZONS.map((h) => worthOf(when, w, h));
  const beside = (e) => when.some((i) => Math.abs(i - el[e]) < A.GAP);
  const told = (e) => ({
    i: el[e], day: S.days[el[e]], far: Math.sqrt(d2[e] / (2 * p)), state: state(el[e]), scaled: scaled(el[e]), typical: day[el[e]],
    path: path(el[e], -A.MONTH, HMAX), ahead: A.HORIZONS.map((h, j) => Y[j][e]),
    change: A.HORIZONS.map((h) => Math.exp(S.L[el[e] + h] - S.L[el[e]]) - 1),
  });
  const all = el.map((i) => path(i, -A.MONTH, HMAX)), step = all[0].map((_, k) => Float64Array.from(all, (v) => v[k]).sort());
  const out = {
    ...some, shrink, from: S.days[el[0]], to: S.days[el[el.length - 1]],
    today: { day: S.days[T], state: state(T), scaled: scaled(T), off: MEASURES.map((_, j) => { const k = used.indexOf(j); return k < 0 ? null : (X[j][T] - scale[k][0]) / scale[k][1]; }), path: path(T, -A.MONTH, 0) },
    fan: BANDS.map((q) => step.map((s) => quantileSorted(s, q))),
    cases: picks.map((e, k) => ({ ...told(e), weight: w[k] })),
    near: Array.from(d2, (_, e) => e).sort((a, b) => d2[a] - d2[b] || el[b] - el[a]).slice(0, A.NEAR).map((e) => { const counted = picks.includes(e); return { ...told(e), counted, why: counted ? null : d2[e] < bar && beside(e) ? "beside" : "far" }; }),
    year: Y.map((v) => Array.from(v)),
    worth,
    usual: A.HORIZONS.map((h) => quantileSorted(step[A.MONTH + h], 0.5)),
  };
  if (!(worthOf(when, w, 1) >= A.MIN_WORTH)) return { ...out, status: "none" };
  const test = blockTest(Y.map(centredRanks), picks, w);
  const best = test.z.reduce((b, v, j) => (Math.abs(v) > Math.abs(test.z[b]) ? j : b), 0);
  return {
    ...out, status: "ok", p: test.p, arrangements: test.arrangements, each: test.each, z: test.z, beat: test.stat.map((v) => 0.5 + v), band: test.band.map((b) => b.map((v) => 0.5 + v)),
    middle: step.slice(A.MONTH).map((_, k) => weightedMedian(out.cases.map((c) => c.path[A.MONTH + k]), w)),
    finding: test.p <= A.LEVEL ? { horizon: A.HORIZONS[best], up: test.z[best] > 0 } : null,
  };
}

export function tonight(reads, { q = ANALOGUE.FDR } = {}) {
  const read = reads.filter((r) => r && typeof r.t === "string" && fin(r.p) && r.p > 0 && r.p <= 1).sort((a, b) => (a.t < b.t ? -1 : 1));
  const bh = benjaminiHochberg(read.map((r) => r.p), q), named = read.filter((_, i) => bh.reject[i] === true);
  return { q, names: reads.length, read: read.length, chance: read.filter((r) => r.p <= ANALOGUE.LEVEL).length, named: Object.fromEntries(named.map((r) => [r.t, [r.h, r.up ? 1 : 0, r.p]])) };
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (v) => typeof v === "string" && DAY_RE.test(v);

function unpacked(series, n) {
  if (!series || !Array.isArray(series.x) || series.x.length !== n) return null;
  const k = fin(series.s) ? series.s : 0, f = k >= 0 ? 10 ** k : 1 / 10 ** -k;
  return series.x.map((v) => (fin(v) ? v * f : null));
}

export function sessionsOf(card, hist = null) {
  const context = card && card.panels && card.panels.context, rows = context && Array.isArray(context.candles) ? context.candles.filter((k) => Array.isArray(k) && isDay(k[0])) : [];
  const out = { days: rows.map((k) => k[0]), closes: rows.map((k) => (fin(k[4]) && k[4] > 0 ? k[4] : null)), breaks: (context && Array.isArray(context.breaks) ? context.breaks : []).map((b) => b && b.date).filter(isDay), hist: null };
  if (!hist || !isDay(hist.d0) || !Array.isArray(hist.dd)) return out;
  const t0 = Date.parse(hist.d0 + "T00:00:00Z"), n = hist.dd.length, V = hist.volume || {}, G = hist.gex || {};
  out.hist = { days: hist.dd.map((d) => new Date(t0 + d * 864e5).toISOString().slice(0, 10)), g: unpacked(G.g, n), np: unpacked(V.np, n), pc: unpacked(V.pc, n) };
  return out;
}

export function reactionsOf(days, events) {
  const out = new Map(), first = (d) => { const i = days.findIndex((x) => x >= d); return i < 0 ? null : i; };
  for (const e of Array.isArray(events) ? events : []) {
    if (!Array.isArray(e) || !isDay(e[0]) || !days.length || e[0] < days[0]) continue;
    const i = first(e[0]), late = /^(postmarket|amc)$/i.test(String(e[1])), early = /^(premarket|bmo)$/i.test(String(e[1]));
    if (i === null) continue;
    const next = days[i] === e[0] ? i + 1 : i;
    if (!late) out.set(days[i], e[0]);
    if (!early && next < days.length) out.set(days[next], e[0]);
  }
  return [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([on, said]) => ({ on, said }));
}

export const reactionDays = (days, events) => reactionsOf(days, events).map((r) => r.on);

export function reportAhead(days, i, reactions, most = HMAX) {
  const at = new Map((Array.isArray(reactions) ? reactions : []).map((r) => [r.on, r.said]));
  for (let k = 1; k <= most && i + k < days.length; k++) if (at.has(days[i + k])) return { after: k, on: days[i + k], said: at.get(days[i + k]) };
  return null;
}

export function windowsOf({ days, closes, breaks = [], reports = [] }, sessions) {
  const cut = new Set(breaks), told = new Set(reports), out = [];
  if (!Number.isInteger(sessions) || sessions < 1) return out;
  for (let i = 0; i + sessions < days.length; i++) {
    let whole = !cut.has(days[i]), report = false;
    for (let k = i; k <= i + sessions; k++) {
      if (!fin(closes[k]) || !(closes[k] > 0) || cut.has(days[k])) whole = false;
      if (k > i && told.has(days[k])) report = true;
    }
    if (whole) out.push({ at: i + sessions, from: days[i], to: days[i + sessions], move: closes[i + sessions] / closes[i] - 1, report });
  }
  return out;
}

export function windowsInside(input, { sessions, move }) {
  if (!Number.isInteger(sessions) || sessions < 1 || !fin(move) || !(move > 0)) return null;
  const all = windowsOf(input, sessions), out = { sessions, windows: all.length, separate: 0, inside: 0, share: null, held: 0, heldInside: 0 };
  if (!all.length) return out;
  let free = -1;
  for (const w of all) {
    const within = Math.abs(w.move) <= move;
    if (w.at - sessions >= free) { out.separate++; free = w.at; }
    if (within) out.inside++;
    if (w.report) { out.held++; if (within) out.heldInside++; }
  }
  out.share = out.inside / out.windows;
  return out;
}
