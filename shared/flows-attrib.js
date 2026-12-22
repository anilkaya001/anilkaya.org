import { fixedHalfUp } from "./flows-display-round.js";
import { RELATIONS, marketResidual, returnsOn, windowDates } from "./flows-relations.js";
import { median } from "./flows-stats.js";

export const ATTRIB = Object.freeze({
  OTHERS: 3,
  LOADING_T: 2,
  LEAST_SHARE: 0.05,
  SPAN: 1.96,
  AHEAD: 2,
  MAD: 1.4826,
  LABEL_SHARE: 0.6,
  LABEL_CHARS: 40,
  YEAR_STEP: 0.25,
  YEAR_EDGE: 4.25,
});

export const BASES = Object.freeze([null, "group", "industry", "sector", "funds"]);

const has = (v) => v === v;
const fin = (v) => typeof v === "number" && Number.isFinite(v);
const at = (v, shift) => (fin(v) ? (v < 0 ? -1 : 1) * Number(fixedHalfUp(Math.abs(v), 0, shift)) || 0 : null);

const at100 = (v) => at(v, 2);

export const bpOf = (v) => at(v, 4);
export const timesHundredths = (h, bp) => at(h * bp, -2);

export function industryLabel(raw) {
  if (typeof raw !== "string") return null;
  const head = raw.replace(/\s+/g, " ").trim().split(" - ")[0];
  if (head.length < 2 || head.length > ATTRIB.LABEL_CHARS || !/^[A-Za-z][A-Za-z0-9 &/,.'()-]*$/.test(head)) return null;
  if (/^reits?$/i.test(head)) return "REITs";
  return head[0].toUpperCase() + head.slice(1).toLowerCase();
}

export function othersMean(E, set, i, least = ATTRIB.OTHERS) {
  const W = E[i].length, out = new Float64Array(W).fill(NaN);
  for (let t = 0; t < W; t++) {
    let s = 0, n = 0;
    for (const j of set) if (j !== i && has(E[j][t])) { s += E[j][t]; n++; }
    if (n >= least) out[t] = s / n;
  }
  return out;
}

const YEAR_BINS = 2 * (ATTRIB.YEAR_EDGE / ATTRIB.YEAR_STEP) + 2;

export const yearBin = (z) => Math.min(YEAR_BINS - 1, Math.max(0, Math.floor(z / ATTRIB.YEAR_STEP) + YEAR_BINS / 2));

export function sharedPart(E, set) {
  const W = E[set[0]].length;
  let own = 0, both = 0;
  for (let t = 0; t < W; t++) {
    let s = 0, q = 0, n = 0;
    for (const j of set) if (has(E[j][t])) { s += E[j][t]; q += E[j][t] * E[j][t]; n++; }
    if (n < 2) continue;
    own += q / n;
    both += (s * s - q) / (n * (n - 1));
  }
  return own > 0 ? Math.min(1, Math.max(0, both / own)) : 0;
}

export function typicalOf(e) {
  const v = Array.from(e).filter(has), m = median(v);
  return v.length ? ATTRIB.MAD * median(v.map((x) => Math.abs(x - m))) : null;
}

export const loadingT = (fit) => Math.sign(fit.beta) * (fit.r2 >= 1 ? Infinity : Math.sqrt((fit.r2 * (fit.n - 2)) / (1 - fit.r2)));

export function slopeError(x, e) {
  let n = 0, s = 0, xx = 0, q = 0;
  for (let t = 0; t < e.length; t++) if (has(e[t])) { n++; s += x[t]; }
  const mean = s / n;
  for (let t = 0; t < e.length; t++) if (has(e[t])) xx += (x[t] - mean) * (x[t] - mean);
  if (!(xx > 0)) return null;
  for (let t = 0; t < e.length; t++) if (has(e[t])) {
    const d = x[t] - mean, v = (d * e[t]) / Math.max(1e-9, 1 - 1 / n - (d * d) / xx);
    q += v * v;
  }
  return Math.sqrt(q) / xx;
}

function membersBy(keys) {
  const out = new Map();
  keys.forEach((k, i) => { if (k) { if (!out.has(k)) out.set(k, []); out.get(k).push(i); } });
  return out;
}

const enough = (set, least = ATTRIB.OTHERS) => (set && set.length > least ? set : null);

export function buildSplit({ payload, market, names = [], funds = [], reacts = null, minDays = RELATIONS.MIN_DAYS } = {}) {
  if (!payload || payload.status !== "ok" || !market) return null;
  const dates = windowDates(market.bars, payload.basis.to, payload.basis.window);
  if (!dates || dates[dates.length - 1] !== payload.basis.to) return null;
  const m = returnsOn(dates, market.bars, market.breaks), last = m.length - 1;
  if (!has(m[last])) return null;
  const known = new Map();
  for (const x of names) if (x && x.t && !known.has(x.t)) known.set(x.t, x);
  const read = (x) => { const r = returnsOn(dates, x.bars, x.breaks), fit = marketResidual(r, m); return fit && fit.n >= minDays ? { t: x.t, r, fit } : null; };
  const rows = payload.t.map((t) => (known.has(t) ? read(known.get(t)) : null)), N = rows.length;
  if (rows.some((x) => !x)) return null;
  const more = [];
  for (const x of funds) if (x && x.t !== payload.basis.market && !payload.t.includes(x.t)) { const row = read(x); if (row) more.push({ ...row, set: x.set || null, holds: Boolean(x.holds) }); }
  const all = rows.concat(more), E = all.map((x) => x.fit.e);

  const lines = payload.t.map((t) => known.get(t).industry || null), inds = [...new Set(lines.filter(Boolean))].sort();
  const industry = membersBy(lines), sector = membersBy(payload.sec.map((s) => (s >= 0 ? payload.sectors[s] : null)));
  const sets = [...new Set(more.map((x) => x.set).filter(Boolean))].sort(), fund = sets.map((v) => more.map((x, k) => (x.set === v ? N + k : -1)).filter((k) => k >= 0));
  const holds = sets.map((v) => (more.find((x) => x.set === v).holds ? 1 : 0));
  const setsOf = (i) => {
    if (i >= N) { const k = sets.indexOf(more[i - N].set); return k < 0 ? [] : [[4, fund[k], holds[k] ? 1 : ATTRIB.OTHERS]]; }
    const g = payload.g[i], stand = [[2, industry.get(lines[i]), ATTRIB.OTHERS], [3, sector.get(payload.sectors[payload.sec[i]]), ATTRIB.OTHERS]];
    return g >= 0 ? [[1, payload.groups[g].m, ATTRIB.OTHERS], ...stand] : stand;
  };
  const out = { m: bpOf(Math.expm1(m[last])), inds, ind: lines.map((v) => (v ? inds.indexOf(v) : -1)), by: [], gl: [], ls: [], gs: [], os: [], o2: [], o3: [], bs: [], lr: [], yr: new Array(YEAR_BINS).fill(0) };
  all.forEach((x, i) => {
    let by = 0, fit = null, side = null;
    for (const [code, set, least] of setsOf(i)) {
      const mean = enough(set, least) ? othersMean(E, set, i, least) : null, f = mean ? marketResidual(E[i], mean) : null;
      if (f && f.n >= minDays && loadingT(f) >= ATTRIB.LOADING_T && (1 - x.fit.r2) * f.r2 >= ATTRIB.LEAST_SHARE) { by = code; fit = f; side = mean; break; }
    }
    out.by.push(by);
    out.gl.push(fit ? at(fit.beta, 2) : 0);
    out.ls.push(fit ? at(slopeError(side, fit.e), 3) : 0);
    out.gs.push(fit ? at((1 - x.fit.r2) * fit.r2, 2) : 0);
    const e = fit ? fit.e : E[i], usual = at(typicalOf(e), 5), past = (n) => { let c = 0; for (const v of e) if (has(v) && Math.abs(v) >= (n * usual) / 1e5) c++; return c; };
    if (i < N && usual > 0) for (const v of e) if (has(v)) out.yr[yearBin((v * 1e5) / usual)]++;
    out.os.push(usual);
    out.o2.push(usual > 0 ? past(2) : null);
    out.o3.push(usual > 0 ? past(3) : null);
    out.bs.push(at(slopeError(m, x.fit.e), 3));
    out.lr.push(has(x.r[last]) ? bpOf(Math.expm1(x.r[last])) : null);
  });
  const common = (set, least) => (enough(set, least) ? at(sharedPart(E, set), 3) : 0);
  const lead = (set) => {
    const top = [...membersBy(set.map((i) => lines[i]))].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))[0];
    return top && top[1].length / set.length >= ATTRIB.LABEL_SHARE ? inds.indexOf(top[0]) : -1;
  };
  return {
    ...out,
    gi: payload.groups.map((g) => lead(g.m)),
    cg: payload.groups.map((g) => common(g.m)), ci: inds.map((v) => common(industry.get(v))), cs: payload.sectors.map((v) => common(sector.get(v))), cf: fund.map((v, k) => common(v, holds[k] ? 1 : ATTRIB.OTHERS)),
    rx: Array.from({ length: ATTRIB.AHEAD + 1 }, (_, j) => (typeof reacts === "function" ? all.map((x, i) => (reacts(x.t, j) ? i : -1)).filter((i) => i >= 0) : [])),
    more: { t: more.map((x) => x.t), in: more.map((x) => sets.indexOf(x.set)), sets, holds, bm: more.map((x) => at(x.fit.beta, 2)), r2: more.map((x) => at(x.fit.r2, 2)) },
  };
}

export function industriesOf(payload) {
  const s = payload && payload.split, out = new Map();
  if (s && Array.isArray(s.ind) && Array.isArray(s.inds) && Array.isArray(payload.t)) payload.t.forEach((t, i) => { if (s.ind[i] >= 0) out.set(t, s.inds[s.ind[i]]); });
  return out;
}

const blockOf = (payload) => {
  const s = payload && payload.status === "ok" ? payload.split : null;
  return s && Array.isArray(s.by) && Array.isArray(s.bs) && Array.isArray(s.rx) && s.more && Array.isArray(s.more.sets) ? s : null;
};

function setOf(payload, s, i) {
  const N = payload.t.length, code = s.by[i], g = i < N ? payload.g[i] : -1, sec = i < N ? payload.sec[i] : -1, k = i >= N ? s.more.in[i - N] : -1;
  const like = (v) => v.map((x, j) => (x === v[i] ? j : -1)).filter((j) => j >= 0);
  if (code === 1) return { set: payload.groups[g].m, label: s.gi[g] >= 0 ? s.inds[s.gi[g]] : payload.sectors[payload.groups[g].sec] || null, shared: s.cg[g], least: ATTRIB.OTHERS };
  if (code === 2) return { set: like(s.ind), label: s.inds[s.ind[i]], shared: s.ci[s.ind[i]], least: ATTRIB.OTHERS };
  if (code === 3) return { set: like(payload.sec), label: payload.sectors[sec], shared: s.cs[sec], least: ATTRIB.OTHERS };
  if (code === 4) return { set: s.more.in.map((v, j) => (v === k ? N + j : -1)).filter((j) => j >= 0), label: s.more.sets[k], shared: s.cf[k], least: s.more.holds[k] ? 1 : ATTRIB.OTHERS };
  return { set: [], label: null, shared: null, least: ATTRIB.OTHERS };
}

export function splitOf(payload, ticker, { elapsed = 0 } = {}) {
  const s = blockOf(payload), t = typeof ticker === "string" ? ticker.toUpperCase() : "";
  if (!s) return null;
  const N = payload.t.length, names = payload.t.concat(s.more.t), i = names.indexOf(t);
  if (i < 0) return null;
  const beta = (k) => (k < N ? payload.bm[k] : s.more.bm[k - N]) / 100, last = (k) => (s.lr[k] === null ? null : s.lr[k] / 1e4), out = new Set(s.rx[elapsed] || []);
  const { set, label, shared, least } = setOf(payload, s, i), by = BASES[s.by[i]] || null, sec = i < N ? payload.sec[i] : -1, kind = i >= N ? s.more.in[i - N] : -1;
  const r2 = i < N ? payload.r2[i] : s.more.r2[i - N], gs = s.gs[i];
  return {
    day: payload.basis.to, from: payload.basis.from, market: { t: payload.basis.market, last: s.m / 1e4 },
    beta: beta(i), betaSe: s.bs[i] / 1000, by, label, least, sector: sec >= 0 ? payload.sectors[sec] : null,
    loading: by ? s.gl[i] / 100 : null, loadingSe: by ? s.ls[i] / 1000 : null, shared: by ? shared / 1000 : null,
    named: !by && kind >= 0 && s.more.holds[kind] ? s.more.sets[kind] : null,
    share: { market: r2 / 100, group: gs / 100, own: (100 - r2 - gs) / 100 },
    typical: s.os[i] === null ? null : s.os[i] / 1e5, last: last(i), reacted: out.has(i),
    others: set.filter((k) => k !== i).map((k) => [names[k], beta(k), last(k), out.has(k)]),
  };
}

export function reliability(shared, K, k) {
  const c = fin(shared) ? shared : 0, now = c + (1 - c) / k;
  return k >= K || !(now > 0) ? 1 : (c + (1 - c) / K) / now;
}

const heldOf = (view) => { const left = view.share ? 1 - view.share.market : 0; return left > 0 ? Math.min(0.99, view.share.group / left) : 0; };
const typicalAt = (typical, held, q) => (fin(typical) && typical > 0 ? typical * Math.sqrt((1 - held * q) / (1 - held)) : null);

export function splitMove(view, { move, market, others = null } = {}) {
  if (!view || !fin(view.beta) || !fin(move) || !fin(market)) return null;
  const R = bpOf(move), M = bpOf(market), wide = timesHundredths(at(view.beta, 2), M), fitted = view.by !== undefined, alone = fitted && !view.by;
  const members = [], left = [], blind = [];
  for (const [t, b, last, reacted] of Array.isArray(view.others) ? view.others : []) {
    const v = others ? others(t) : last;
    if (!fin(v)) { if (!reacted) blind.push(t); continue; }
    const row = { t, move: bpOf(v), beyond: bpOf(v) - timesHundredths(at(b, 2), M) };
    if (reacted) left.push(row); else members.push(row);
  }
  const k = members.length, K = k + blind.length, grouped = Boolean(view.by) && fin(view.loading) && k >= (view.least || ATTRIB.OTHERS);
  const q = grouped ? reliability(view.shared, K, k) : 1, mean = grouped ? at(members.reduce((a, x) => a + x.beyond, 0) / k, 0) : null, load = grouped ? at(view.loading * q, 2) : null;
  const held = grouped ? heldOf(view) : 0, group = grouped ? timesHundredths(load, mean) : 0, own = R - wide - group, typical = grouped || alone ? typicalAt(view.typical, held, q) : null;
  const spanM = fin(view.betaSe) ? ATTRIB.SPAN * view.betaSe * Math.abs(M) : null, spanL = grouped && fin(view.loadingSe) ? ATTRIB.SPAN * view.loadingSe * Math.abs(mean) : 0;
  const part = (id, v, span) => ({ id, v, span: span === null ? null : at(span, 0), sure: span === null ? null : Math.abs(v) > span });
  return {
    move: R, market: M, beta: view.beta, loading: load === null ? null : load / 100, mean, priced: k, of: K, members, left,
    parts: [part("market", wide, spanM)].concat(grouped ? [part("group", group, spanM === null ? null : Math.hypot(spanL, spanM * Math.sqrt(held * q)))] : [], [part(grouped || alone ? "own" : "rest", own, spanM === null ? null : Math.hypot(spanL, spanM * Math.sqrt(1 - held * q)))]),
    missing: grouped || alone ? null : fitted ? "few" : "unfitted",
    typical, times: typical ? own / 1e4 / typical : null,
  };
}

export function ownColumns(payload, { market = null, change = null, elapsed = 0 } = {}) {
  const s = blockOf(payload);
  if (!s) return null;
  const N = payload.t.length, names = payload.t.concat(s.more.t), T = names.length, M = change ? bpOf(market) : s.m;
  if (!fin(M)) return null;
  const bm = payload.bm.concat(s.more.bm), r2 = payload.r2.concat(s.more.r2), chg = names.map((t, i) => (change ? bpOf(change(t)) : s.lr[i])), wide = bm.map((b) => timesHundredths(b, M));
  const reacted = new Uint8Array(T), sums = new Map();
  for (const i of s.rx[elapsed] || []) reacted[i] = 1;
  const keyOf = (i) => (s.by[i] === 1 ? "g" + payload.g[i] : s.by[i] === 2 ? "i" + s.ind[i] : s.by[i] === 3 ? "s" + payload.sec[i] : s.by[i] === 4 ? "f" + s.more.in[i - N] : null);
  const total = (i) => {
    const key = keyOf(i);
    if (!sums.has(key)) {
      const q = { sum: 0, n: 0, of: 0, ...setOf(payload, s, i) };
      for (const j of q.set) if (!reacted[j]) { q.of++; if (chg[j] !== null) { q.n++; q.sum += chg[j] - wide[j]; } }
      sums.set(key, q);
    }
    return sums.get(key);
  };
  const own = new Array(T).fill(null), z = new Array(T).fill(null), span = new Array(T).fill(null);
  for (let i = 0; i < T; i++) {
    if (chg[i] === null) continue;
    const held = heldOf({ share: { market: r2[i] / 100, group: s.gs[i] / 100 } });
    let group = 0, side = 0, q = 1;
    if (s.by[i]) {
      const g = total(i), counted = !reacted[i], k = g.n - (counted ? 1 : 0), K = g.of - (counted ? 1 : 0);
      if (k < g.least) continue;
      const mean = at((g.sum - (counted ? chg[i] - wide[i] : 0)) / k, 0);
      q = reliability(g.shared / 1000, K, k);
      group = timesHundredths(at((s.gl[i] / 100) * q, 2), mean);
      side = (ATTRIB.SPAN * s.ls[i] * Math.abs(mean)) / 1000;
    }
    own[i] = chg[i] - wide[i] - group;
    span[i] = at(Math.hypot(((ATTRIB.SPAN * s.bs[i] * Math.abs(M)) / 1000) * Math.sqrt(1 - held * q), side), 0);
    const typical = typicalAt(s.os[i] === null ? null : s.os[i] / 1e5, held, q);
    z[i] = typical ? at(own[i] / 1e4 / typical, 2) : null;
  }
  return { market: { t: payload.basis.market, chg: M }, t: payload.t.slice(), chg: chg.slice(0, N), own: own.slice(0, N), z: z.slice(0, N), span: span.slice(0, N), o2: s.o2.slice(0, N), o3: s.o3.slice(0, N), n: payload.n.slice(), year: Array.isArray(s.yr) ? s.yr.slice() : null, reacted: Array.from(reacted.subarray(0, N), (v, i) => (v ? i : -1)).filter((i) => i >= 0) };
}

function namesMark(names) {
  let v = 0x811c9dc5;
  for (const c of names.join(",")) v = Math.imul(v ^ c.charCodeAt(0), 0x01000193);
  return (v >>> 0).toString(36);
}

export function changesIndex(payload) {
  const s = blockOf(payload);
  if (!s) return null;
  const names = payload.t.concat(s.more.t);
  return { of: payload.basis.to + ":" + names.length + ":" + namesMark(names), market: payload.basis.market, names };
}

export function dayOf(payload, live = null, elapsed = null) {
  const night = { day: payload.basis.to, live: false, readAt: null, elapsed: 0, market: null, change: null }, ix = live ? changesIndex(payload) : null;
  if (!ix || live.of !== ix.of || !Array.isArray(live.c) || live.c.length !== ix.names.length || !fin(live.m)) return night;
  if (!Number.isInteger(elapsed) || elapsed < 1 || elapsed > ATTRIB.AHEAD) return night;
  const at = new Map(ix.names.map((t, i) => [t, live.c[i]])), of = (v) => (fin(v) ? v / 1e4 : null);
  return { day: live.session, live: true, readAt: (live.fresh && live.fresh.readAt) || null, elapsed, market: of(live.m), change: (t) => of(at.get(t)) };
}

export function splitNow(payload, ticker, live = null, elapsed = null) {
  const t = typeof ticker === "string" ? ticker.toUpperCase() : "", today = blockOf(payload) ? dayOf(payload, live, elapsed) : null;
  if (!today) return null;
  const at = today.live && today.change(t) === null ? { ...dayOf(payload), unpriced: today.day } : today, view = splitOf(payload, t, { elapsed: at.elapsed });
  if (!view) return null;
  const q = splitMove(view, at.live ? { move: at.change(t), market: at.market, others: at.change } : { move: view.last, market: view.market.last });
  const { market, others, last, day, share, beta, betaSe, loading, loadingSe, shared, least, ...told } = view;
  const head = { status: q ? "ok" : "unpriced", day: at.day, live: at.live, readAt: at.readAt, unpriced: at.unpriced || null, fitted: day, fund: market.t, ...told, share: { market: at100(share.market), group: at100(share.group), own: at100(share.own) } };
  return q ? { ...head, ...q, betaSe, loadingSe } : head;
}

export function ownNow(payload, live = null, elapsed = null) {
  const at = blockOf(payload) ? dayOf(payload, live, elapsed) : null, q = at ? ownColumns(payload, at.live ? { market: at.market, change: at.change, elapsed: at.elapsed } : {}) : null;
  return q ? { status: "ok", day: at.day, live: at.live, readAt: at.readAt, fitted: payload.basis.to, ...q } : null;
}
