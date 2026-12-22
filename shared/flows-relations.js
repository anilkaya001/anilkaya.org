import { fixedHalfUp } from "./flows-display-round.js";
import { normCdf } from "./flows-quant-bs.js";
import { Z975 } from "./flows-stats.js";

export const RELATIONS_VERSION = 1;

export const RELATIONS = Object.freeze({
  MARKET: "SPY",
  WINDOW: 126,
  MIN_DAYS: 120,
  MIN_HALF: 30,
  MIN_NAMES: 30,
  Q: 0.05,
  FLOOR: 0.3,
  RANK_VAR: 1.06,
  GROUP_AT: 0.5,
  GROUP_MIN: 3,
  GROUP_SHOW: 24,
  SECTOR_SHARE: 0.6,
  PARTNERS: 5,
  OPPOSITES: 3,
  PAIRS: 40,
  BYTES: 100 * 1024,
});

export const RELATIONS_METHOD = Object.freeze({
  returns: "log close to close on the market fund's sessions",
  residual: "least squares on the market fund's return, with an intercept",
  corr: "spearman, on the days both names have a residual",
  test: "fisher z with variance " + RELATIONS.RANK_VAR + " / (n - 3), two-sided",
  fdr: "benjamini-yekutieli over every tested pair",
  stable: "the same sign in each half of the window",
  groups: "average linkage on the correlation, merged while the average is at or above the line",
});

const isDay = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const has = (v) => v === v;
const clip = (r) => (r > 1 ? 1 : r < -1 ? -1 : r);
const pct = (v) => (v < 0 ? -1 : 1) * Number(fixedHalfUp(Math.abs(v), 0, 2));

export function windowDates(bars, sessionDate = null, window = RELATIONS.WINDOW) {
  const seen = new Set();
  const cap = isDay(sessionDate) ? sessionDate : null;
  for (const b of Array.isArray(bars) ? bars : []) {
    if (b && isDay(b.d) && Number.isFinite(b.c) && b.c > 0 && (cap === null || b.d <= cap)) seen.add(b.d);
  }
  const all = [...seen].sort();
  return all.length >= window + 1 ? all.slice(-(window + 1)) : null;
}

export function returnsOn(dates, bars, breaks = []) {
  const close = new Map();
  for (const b of Array.isArray(bars) ? bars : []) if (b && isDay(b.d) && Number.isFinite(b.c) && b.c > 0) close.set(b.d, b.c);
  const cut = new Set(Array.isArray(breaks) ? breaks : []);
  const out = new Float64Array(dates.length - 1).fill(NaN);
  for (let i = 1; i < dates.length; i++) {
    const a = close.get(dates[i - 1]), b = close.get(dates[i]);
    if (a === undefined || b === undefined || cut.has(dates[i]) || cut.has(dates[i - 1])) continue;
    out[i - 1] = Math.log(b / a);
  }
  return out;
}

export function marketResidual(y, m) {
  const w = Math.min(y.length, m.length);
  let n = 0, sy = 0, sm = 0;
  for (let i = 0; i < w; i++) if (has(y[i]) && has(m[i])) { n++; sy += y[i]; sm += m[i]; }
  if (n < 3) return null;
  const my = sy / n, mm = sm / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < w; i++) if (has(y[i]) && has(m[i])) {
    const a = m[i] - mm, b = y[i] - my;
    sxy += a * b; sxx += a * a; syy += b * b;
  }
  if (!(sxx > 0) || !(syy > 0)) return null;
  const beta = sxy / sxx;
  const e = new Float64Array(w).fill(NaN);
  let sse = 0;
  for (let i = 0; i < w; i++) if (has(y[i]) && has(m[i])) {
    const v = y[i] - my - beta * (m[i] - mm);
    e[i] = v;
    sse += v * v;
  }
  return { e, beta, alpha: my - beta * mm, r2: Math.max(0, 1 - sse / syy), n };
}

export function rankCodes(e, mask = null, lo = 0, hi = e.length) {
  const idx = [];
  for (let i = lo; i < hi; i++) if (mask ? mask[i] : has(e[i])) idx.push(i);
  const n = idx.length;
  const c = new Int16Array(hi - lo);
  if (n < 3) return { c, n, ss: 0 };
  idx.sort((a, b) => e[a] - e[b] || a - b);
  let ss = 0;
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && e[idx[j + 1]] === e[idx[i]]) j++;
    const v = i + j + 1 - n;
    for (let q = i; q <= j; q++) c[idx[q] - lo] = v;
    ss += (j - i + 1) * v * v;
    i = j + 1;
  }
  return { c, n, ss };
}

export function codeCorr(a, b) {
  if (!a || !b || !(a.ss > 0) || !(b.ss > 0)) return null;
  const x = a.c, y = b.c;
  let s = 0;
  for (let k = 0; k < x.length; k++) s += x[k] * y[k];
  return clip(s / Math.sqrt(a.ss * b.ss));
}

export function rankCorr(a, b, lo = 0, hi = Math.min(a.length, b.length)) {
  const mask = new Uint8Array(hi);
  let n = 0;
  for (let i = lo; i < hi; i++) if (has(a[i]) && has(b[i])) { mask[i] = 1; n++; }
  if (n < 3) return { r: null, n };
  return { r: codeCorr(rankCodes(a, mask, lo, hi), rankCodes(b, mask, lo, hi)), n };
}

function rankBook(series, W, H) {
  const ids = new Map(), masks = [], counts = [];
  const intern = (mask) => {
    const k = String.fromCharCode.apply(null, mask);
    let id = ids.get(k);
    if (id === undefined) {
      id = masks.length;
      ids.set(k, id);
      masks.push(mask);
      let c = 0;
      for (let i = 0; i < W; i++) c += mask[i];
      counts.push(c);
    }
    return id;
  };
  const own = series.map((e) => {
    const mask = new Uint8Array(W);
    for (let i = 0; i < W; i++) mask[i] = has(e[i]) ? 1 : 0;
    return intern(mask);
  });
  const meets = new Map();
  const meet = (a, b) => {
    if (a === b) return a;
    const lo = a < b ? a : b, hi = a < b ? b : a, k = lo * 65536 + hi;
    let id = meets.get(k);
    if (id === undefined) {
      const A = masks[lo], B = masks[hi], both = new Uint8Array(W);
      for (let i = 0; i < W; i++) both[i] = A[i] & B[i];
      id = intern(both);
      meets.set(k, id);
    }
    return id;
  };
  const whole = series.map(() => new Map()), parts = series.map(() => new Map());
  const get = (i, id) => {
    let v = whole[i].get(id);
    if (!v) { v = rankCodes(series[i], masks[id], 0, W); whole[i].set(id, v); }
    return v;
  };
  const half = (i, id, first) => {
    const k = id * 2 + (first ? 0 : 1);
    let v = parts[i].get(k);
    if (!v) { v = first ? rankCodes(series[i], masks[id], 0, H) : rankCodes(series[i], masks[id], H, W); parts[i].set(k, v); }
    return v;
  };
  return { own, meet, counts, get, half, masks: () => masks.length };
}

const bounded = (r) => Math.max(-0.999999, Math.min(0.999999, r));

export function rankP(r, n, variance = RELATIONS.RANK_VAR) {
  if (r === null || !Number.isFinite(r) || !(n > 3)) return null;
  return 2 * normCdf(-Math.abs(Math.atanh(bounded(r))) * Math.sqrt((n - 3) / variance));
}

export function rankInterval(r, n, variance = RELATIONS.RANK_VAR) {
  if (r === null || !Number.isFinite(r) || !(n > 3)) return null;
  const z = Math.atanh(bounded(r)), se = Math.sqrt(variance / (n - 3));
  return [Math.tanh(z - Z975 * se), Math.tanh(z + Z975 * se)];
}

export function yekutieli(ps, q = RELATIONS.Q) {
  let m = 0;
  for (let i = 0; i < ps.length; i++) if (has(ps[i])) m++;
  if (!m) return { m: 0, hm: 0, k: 0, cut: null, order: new Uint32Array(0) };
  let hm = 0;
  for (let i = 1; i <= m; i++) hm += 1 / i;
  const bound = q / hm;
  let c = 0;
  for (let i = 0; i < ps.length; i++) if (ps[i] <= bound) c++;
  const order = new Uint32Array(c);
  c = 0;
  for (let i = 0; i < ps.length; i++) if (ps[i] <= bound) order[c++] = i;
  order.sort((a, b) => ps[a] - ps[b] || a - b);
  let k = 0;
  const step = q / (m * hm);
  for (let i = 0; i < order.length; i++) if (ps[order[i]] <= (i + 1) * step) k = i + 1;
  return { m, hm, k, cut: k ? ps[order[k - 1]] : null, order: order.subarray(0, k) };
}

export function averageLinkage(S, n, at = RELATIONS.GROUP_AT) {
  const size = new Int32Array(n).fill(1), alive = new Uint8Array(n).fill(1);
  const members = Array.from({ length: n }, (_, i) => [i]);
  const best = new Float64Array(n).fill(-Infinity), arg = new Int32Array(n).fill(-1);
  const rescan = (i) => {
    let b = -Infinity, a = -1;
    const row = i * n;
    for (let j = 0; j < n; j++) if (j !== i && alive[j] && S[row + j] > b) { b = S[row + j]; a = j; }
    best[i] = b;
    arg[i] = a;
  };
  for (let i = 0; i < n; i++) rescan(i);
  for (;;) {
    let p = -1, top = -Infinity;
    for (let i = 0; i < n; i++) if (alive[i] && arg[i] >= 0 && best[i] > top) { top = best[i]; p = i; }
    if (p < 0 || !(top >= at)) break;
    const a = Math.min(p, arg[p]), b = Math.max(p, arg[p]);
    const na = size[a], nb = size[b], w = na + nb;
    for (let k = 0; k < n; k++) if (alive[k] && k !== a && k !== b) {
      const v = (na * S[a * n + k] + nb * S[b * n + k]) / w;
      S[a * n + k] = v;
      S[k * n + a] = v;
    }
    alive[b] = 0;
    size[a] = w;
    members[a] = members[a].concat(members[b]);
    members[b] = null;
    rescan(a);
    for (let k = 0; k < n; k++) if (alive[k] && k !== a) {
      if (arg[k] === a || arg[k] === b) rescan(k);
      else {
        const v = S[k * n + a];
        if (v > best[k] || (v === best[k] && a < arg[k])) { best[k] = v; arg[k] = a; }
      }
    }
  }
  return members.filter(Boolean).map((g) => g.sort((x, y) => x - y));
}

function emptyPayload({ generatedAt, sessionDate, status, reason, basis }) {
  return {
    v: RELATIONS_VERSION, generatedAt, sessionDate, status, reason, basis,
    t: [], sectors: [], sec: [], bm: [], r2: [], n: [], g: [], p: [], a: [], groups: [], pairs: [], cross: [],
  };
}

export function buildRelations({ sessionDate = null, generatedAt = null, market = null, names = [], universe = null, limits = RELATIONS } = {}) {
  const L = limits;
  const basis = {
    market: market && typeof market.t === "string" ? market.t : L.MARKET,
    window: L.WINDOW, minDays: L.MIN_DAYS, from: null, to: null,
    universe: Number.isInteger(universe) ? universe : Array.isArray(names) ? names.length : 0,
    names: 0, short: 0, noBars: 0, tested: 0, untested: 0, q: L.Q, floor: L.FLOOR,
    rejected: 0, held: 0, against: 0, unstable: 0, withPartner: 0,
    groupAt: L.GROUP_AT, groups: 0, grouped: 0, partners: L.PARTNERS, opposites: L.OPPOSITES, method: RELATIONS_METHOD,
  };
  const thin = (reason) => emptyPayload({ generatedAt, sessionDate, status: "thin", reason, basis });
  const dates = market ? windowDates(market.bars, sessionDate, L.WINDOW) : null;
  if (!dates) return thin("The market fund has fewer than " + (L.WINDOW + 1) + " daily closes.");
  basis.from = dates[0];
  basis.to = dates[dates.length - 1];
  const m = returnsOn(dates, market.bars, market.breaks);
  const W = m.length;
  let marketDays = 0;
  for (let i = 0; i < W; i++) if (has(m[i])) marketDays++;
  if (marketDays < L.MIN_DAYS) return thin("The market fund has " + marketDays + " usable daily returns in the window; " + L.MIN_DAYS + " are needed.");

  const seen = new Set([basis.market]);
  const list = [];
  for (const x of Array.isArray(names) ? names : []) {
    if (!x || typeof x.t !== "string" || !x.t || seen.has(x.t)) continue;
    seen.add(x.t);
    list.push(x);
  }
  list.sort((a, b) => (a.t < b.t ? -1 : 1));
  const rows = [];
  for (const x of list) {
    if (!Array.isArray(x.bars) || !x.bars.length) { basis.noBars++; continue; }
    const fit = marketResidual(returnsOn(dates, x.bars, x.breaks), m);
    if (!fit || fit.n < L.MIN_DAYS) { basis.short++; continue; }
    rows.push({ t: x.t, sector: typeof x.sector === "string" && x.sector ? x.sector : null, fit });
  }
  const N = rows.length;
  basis.names = N;
  if (N < L.MIN_NAMES) return thin(N + " names have " + L.MIN_DAYS + " daily returns in the window; " + L.MIN_NAMES + " are needed.");

  const H = Math.floor(W / 2);
  const book = rankBook(rows.map((x) => x.fit.e), W, H);
  const M = (N * (N - 1)) / 2;
  const R = new Float64Array(N * N), ps = new Float64Array(M).fill(NaN);
  const pi = new Uint16Array(M), pj = new Uint16Array(M), pn = new Uint16Array(M);
  let at = 0;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++, at++) {
    pi[at] = i;
    pj[at] = j;
    const id = book.meet(book.own[i], book.own[j]), n = book.counts[id];
    const r = n >= L.MIN_DAYS ? codeCorr(book.get(i, id), book.get(j, id)) : null;
    if (r === null) { basis.untested++; continue; }
    pn[at] = n;
    R[i * N + j] = r;
    R[j * N + i] = r;
    ps[at] = rankP(r, n, L.RANK_VAR);
  }
  const by = yekutieli(ps, L.Q);
  basis.tested = by.m;
  basis.rejected = by.k;

  const half = (i, j, first) => {
    const id = book.meet(book.own[i], book.own[j]);
    const a = book.half(i, id, first), b = book.half(j, id, first);
    return a.n >= L.MIN_HALF ? codeCorr(a, b) : null;
  };
  const held = [], apart = [];
  for (let q = 0; q < by.order.length; q++) {
    const id = by.order[q], i = pi[id], j = pj[id], r = R[i * N + j];
    if (Math.abs(r) < L.FLOOR) continue;
    const r1 = half(i, j, true), r2 = half(i, j, false);
    const s = Math.sign(r);
    if (r1 === null || r2 === null || Math.sign(r1) !== s || Math.sign(r2) !== s) { basis.unstable++; continue; }
    if (r < 0) { basis.against++; apart.push({ i, j, r }); continue; }
    held.push({ i, j, r, r1, r2, n: pn[id] });
  }
  basis.held = held.length;
  const order = (a, b) => b.r - a.r || a.i - b.i || a.j - b.j;
  held.sort(order);

  const partners = Array.from({ length: N }, () => []);
  for (const h of held) {
    if (partners[h.i].length < L.PARTNERS * 2) partners[h.i].push(h.j, pct(h.r));
    if (partners[h.j].length < L.PARTNERS * 2) partners[h.j].push(h.i, pct(h.r));
  }
  for (let i = 0; i < N; i++) if (partners[i].length) basis.withPartner++;
  apart.sort((a, b) => a.r - b.r || a.i - b.i || a.j - b.j);
  const opposites = Array.from({ length: N }, () => []);
  for (const h of apart) {
    if (opposites[h.i].length < L.OPPOSITES * 2) opposites[h.i].push(h.j, pct(h.r));
    if (opposites[h.j].length < L.OPPOSITES * 2) opposites[h.j].push(h.i, pct(h.r));
  }

  const clusters = averageLinkage(Float64Array.from(R), N, L.GROUP_AT).filter((g) => g.length >= L.GROUP_MIN);
  const sectors = [...new Set(rows.map((x) => x.sector).filter(Boolean))].sort();
  const sectorAt = new Map(sectors.map((s, i) => [s, i]));
  const sec = rows.map((x) => (x.sector ? sectorAt.get(x.sector) : -1));
  const groups = clusters.map((g) => {
    const near = g.map((i) => {
      let s = 0;
      for (const j of g) if (j !== i) s += R[i * N + j];
      return { i, s: s / (g.length - 1) };
    }).sort((a, b) => b.s - a.s || a.i - b.i);
    const tally = new Map();
    for (const i of g) if (sec[i] >= 0) tally.set(sec[i], (tally.get(sec[i]) || 0) + 1);
    const lead = [...tally].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return {
      m: near.map((x) => x.i),
      r: pct(near.reduce((a, x) => a + x.s, 0) / near.length),
      sec: lead && lead[1] / g.length >= L.SECTOR_SHARE ? lead[0] : -1,
    };
  }).sort((a, b) => b.m.length - a.m.length || rows[a.m[0]].t.localeCompare(rows[b.m[0]].t));
  const g = new Array(N).fill(-1);
  groups.forEach((x, k) => { for (const i of x.m) g[i] = k; });
  basis.groups = groups.length;
  basis.grouped = groups.reduce((a, x) => a + x.m.length, 0);

  const wide = (h) => {
    const ci = rankInterval(h.r, h.n, L.RANK_VAR);
    return [h.i, h.j, pct(h.r), pct(ci[0]), pct(ci[1]), pct(h.r1), pct(h.r2), h.n];
  };
  const payload = {
    v: RELATIONS_VERSION, generatedAt, sessionDate, status: "ok", reason: null, basis,
    t: rows.map((x) => x.t), sectors, sec,
    bm: rows.map((x) => pct(x.fit.beta)), r2: rows.map((x) => pct(x.fit.r2)), n: rows.map((x) => x.fit.n),
    g, p: partners, a: opposites, groups,
    pairs: held.slice(0, L.PAIRS).map(wide),
    cross: held.filter((h) => sec[h.i] >= 0 && sec[h.j] >= 0 && sec[h.i] !== sec[h.j]).slice(0, L.PAIRS).map(wide),
  };
  return fitRelations(payload, L.BYTES);
}

export const relationsBytes = (payload) => new TextEncoder().encode(JSON.stringify(payload)).length;

export function fitRelations(payload, budget = RELATIONS.BYTES) {
  if (!payload || payload.status !== "ok") return payload;
  let keep = payload.basis.partners, apart = payload.basis.opposites || 0;
  while (apart > 0 && relationsBytes(payload) > budget) {
    apart--;
    payload.a = payload.a.map((flat) => flat.slice(0, apart * 2));
    payload.basis = { ...payload.basis, opposites: apart, shed: (payload.basis.shed || 0) + 1 };
  }
  while (keep > 1 && relationsBytes(payload) > budget) {
    keep--;
    payload.p = payload.p.map((flat) => flat.slice(0, keep * 2));
    payload.basis = { ...payload.basis, partners: keep, shed: (payload.basis.shed || 0) + 1 };
  }
  return payload;
}

export function relationsOf(payload, ticker) {
  const t = typeof ticker === "string" ? ticker.toUpperCase() : "";
  if (!payload || payload.v !== RELATIONS_VERSION || !Array.isArray(payload.t)) return { status: "pending", ticker: t, reason: null };
  const head = { ticker: t, sessionDate: payload.sessionDate || null, generatedAt: payload.generatedAt || null };
  if (payload.status !== "ok") return { status: payload.status || "pending", reason: payload.reason || null, ...head };
  const b = payload.basis || {};
  const basis = { market: b.market, window: b.window, from: b.from, to: b.to, q: b.q, floor: b.floor, groupAt: b.groupAt, names: b.names };
  const i = payload.t.indexOf(t);
  if (t === b.market) return { status: "market", reason: null, ...head, basis };
  if (i < 0) return { status: "absent", reason: null, ...head, basis };
  const flat = Array.isArray(payload.p[i]) ? payload.p[i] : [];
  const partners = [];
  for (let k = 0; k + 1 < flat.length; k += 2) partners.push({ t: payload.t[flat[k]], r: flat[k + 1] / 100 });
  const gi = payload.g[i];
  const grp = Number.isInteger(gi) && gi >= 0 ? payload.groups[gi] : null;
  return {
    status: "ok", reason: null, ...head, basis,
    sector: payload.sec[i] >= 0 ? payload.sectors[payload.sec[i]] : null,
    beta: payload.bm[i] / 100, r2: payload.r2[i] / 100, n: payload.n[i],
    partners,
    group: grp ? {
      size: grp.m.length, r: grp.r / 100,
      sector: grp.sec >= 0 ? payload.sectors[grp.sec] : null,
      members: grp.m.map((k) => payload.t[k]),
    } : null,
  };
}
