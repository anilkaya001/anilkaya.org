import { fixedHalfUp } from "./flows-display-round.js";
import { RELATIONS, marketResidual, returnsOn, windowDates } from "./flows-relations.js";
import { median } from "./flows-stats.js";

export const ATTRIB = Object.freeze({
  OTHERS: 3,
  LOADING_T: 2,
  MAD: 1.4826,
  LABEL_SHARE: 0.6,
  LABEL_CHARS: 40,
});

export const BASES = Object.freeze([null, "group", "industry", "sector", "funds"]);

const has = (v) => v === v;
const fin = (v) => typeof v === "number" && Number.isFinite(v);
const at = (v, shift) => (fin(v) ? (v < 0 ? -1 : 1) * Number(fixedHalfUp(Math.abs(v), 0, shift)) : null);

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

function membersBy(keys) {
  const out = new Map();
  keys.forEach((k, i) => { if (k) { if (!out.has(k)) out.set(k, []); out.get(k).push(i); } });
  return out;
}

const enough = (set) => (set && set.length > ATTRIB.OTHERS ? set : null);

export function buildSplit({ payload, market, names = [], funds = [], minDays = RELATIONS.MIN_DAYS } = {}) {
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
  for (const x of funds) if (x && x.t !== payload.basis.market && !payload.t.includes(x.t)) { const row = read(x); if (row) more.push({ ...row, set: x.set || null }); }
  const all = rows.concat(more), E = all.map((x) => x.fit.e);

  const lines = payload.t.map((t) => known.get(t).industry || null), inds = [...new Set(lines.filter(Boolean))].sort();
  const industry = membersBy(lines), sector = membersBy(payload.sec.map((s) => (s >= 0 ? payload.sectors[s] : null)));
  const fund = more.map((x, k) => (x.set ? N + k : -1)).filter((k) => k >= 0);
  const setsOf = (i) => {
    if (i >= N) return [[4, more[i - N].set ? fund : null]];
    const g = payload.g[i];
    return g >= 0 && enough(payload.groups[g].m) ? [[1, payload.groups[g].m]] : [[2, industry.get(lines[i])], [3, sector.get(payload.sectors[payload.sec[i]])]];
  };
  const out = { m: at(m[last], 5), inds, ind: lines.map((v) => (v ? inds.indexOf(v) : -1)), by: [], gl: [], gs: [], os: [], lr: [] };
  all.forEach((x, i) => {
    let by = 0, fit = null;
    for (const [code, set] of setsOf(i)) {
      const f = enough(set) ? marketResidual(E[i], othersMean(E, set, i)) : null;
      if (f && f.n >= minDays && loadingT(f) >= ATTRIB.LOADING_T) { by = code; fit = f; break; }
    }
    out.by.push(by);
    out.gl.push(fit ? at(fit.beta, 2) : 0);
    out.gs.push(fit ? at((1 - x.fit.r2) * fit.r2, 2) : 0);
    out.os.push(at(typicalOf(fit ? fit.e : E[i]), 5));
    out.lr.push(at(x.r[last], 4));
  });
  const common = (set) => (enough(set) ? at(sharedPart(E, set), 3) : 0);
  const lead = (set) => {
    const top = [...membersBy(set.map((i) => lines[i]))].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))[0];
    return top && top[1].length / set.length >= ATTRIB.LABEL_SHARE ? inds.indexOf(top[0]) : -1;
  };
  return {
    ...out,
    gi: payload.groups.map((g) => lead(g.m)),
    cg: payload.groups.map((g) => common(g.m)), ci: inds.map((v) => common(industry.get(v))), cs: payload.sectors.map((v) => common(sector.get(v))), cf: common(fund),
    more: { t: more.map((x) => x.t), in: more.map((x) => (x.set ? 1 : 0)), set: fund.length ? more[fund[0] - N].set : null, bm: more.map((x) => at(x.fit.beta, 2)), r2: more.map((x) => at(x.fit.r2, 2)) },
  };
}

export function industriesOf(payload) {
  const s = payload && payload.split, out = new Map();
  if (s && Array.isArray(s.ind) && Array.isArray(s.inds) && Array.isArray(payload.t)) payload.t.forEach((t, i) => { if (s.ind[i] >= 0) out.set(t, s.inds[s.ind[i]]); });
  return out;
}

export function splitOf(payload, ticker) {
  const s = payload && payload.status === "ok" ? payload.split : null, t = typeof ticker === "string" ? ticker.toUpperCase() : "";
  if (!s || !Array.isArray(s.by) || !s.more) return null;
  const N = payload.t.length, names = payload.t.concat(s.more.t), i = names.indexOf(t);
  if (i < 0) return null;
  const beta = (k) => (k < N ? payload.bm[k] : s.more.bm[k - N]) / 100, last = (k) => (s.lr[k] === null ? null : s.lr[k] / 1e4);
  const by = BASES[s.by[i]] || null, g = i < N ? payload.g[i] : -1, sec = i < N ? payload.sec[i] : -1;
  const like = (v) => v.map((x, k) => (x === v[i] ? k : -1)).filter((k) => k >= 0);
  const [set, label, shared] = by === "group" ? [payload.groups[g].m, s.gi[g] >= 0 ? s.inds[s.gi[g]] : payload.sectors[payload.groups[g].sec] || null, s.cg[g]]
    : by === "industry" ? [like(s.ind), s.inds[s.ind[i]], s.ci[s.ind[i]]]
      : by === "sector" ? [like(payload.sec), payload.sectors[sec], s.cs[sec]]
        : by === "funds" ? [s.more.in.map((v, k) => (v ? N + k : -1)).filter((k) => k >= 0), s.more.set, s.cf] : [[], null, null];
  const r2 = (i < N ? payload.r2[i] : s.more.r2[i - N]), gs = s.gs[i];
  return {
    day: payload.basis.to, from: payload.basis.from, market: { t: payload.basis.market, last: s.m / 1e5 },
    beta: beta(i), by, label, sector: sec >= 0 ? payload.sectors[sec] : null, loading: by ? s.gl[i] / 100 : null, shared: by ? shared / 1000 : null,
    share: { market: r2 / 100, group: gs / 100, own: (100 - r2 - gs) / 100 },
    typical: s.os[i] === null ? null : s.os[i] / 1e5, last: last(i),
    others: set.filter((k) => k !== i).map((k) => [names[k], beta(k), last(k)]),
  };
}

export function reliability(shared, K, k) {
  const c = fin(shared) ? shared : 0, now = c + (1 - c) / k;
  return k >= K || !(now > 0) ? 1 : (c + (1 - c) / K) / now;
}

export function splitMove(view, { move, market, others = null } = {}) {
  if (!view || !fin(view.beta) || !fin(move) || !fin(market) || move <= -1 || market <= -1) return null;
  const r = Math.log1p(move), m = view.beta * Math.log1p(market), listed = Array.isArray(view.others) ? view.others : [], members = [];
  for (const [t, b] of listed) {
    const v = others ? others(t) : null;
    if (fin(v) && v > -1 && fin(b)) members.push({ t, move: v, after: Math.log1p(v) - b * Math.log1p(market) });
  }
  const K = listed.length, k = members.length, fitted = view.by !== undefined, alone = fitted && !view.by;
  const grouped = Boolean(view.by) && fin(view.loading) && k >= ATTRIB.OTHERS;
  const q = grouped ? reliability(view.shared, K, k) : 1, mean = grouped ? members.reduce((a, x) => a + x.after, 0) / k : null;
  const g = grouped ? view.loading * q * mean : 0, own = r - m - g, print = Math.abs(r) > 1e-9 ? move / r : 1;
  const left = view.share ? 1 - view.share.market : 0, held = left > 0 ? Math.min(0.99, view.share.group / left) : 0;
  const typical = (grouped || alone) && fin(view.typical) && view.typical > 0 ? view.typical * Math.sqrt((1 - held * q) / (1 - held)) : null;
  return {
    move, market, beta: view.beta, loading: grouped ? view.loading * q : null, mean, priced: k, of: K, members,
    parts: [{ id: "market", v: m * print }].concat(grouped ? [{ id: "group", v: g * print }] : [], [{ id: grouped || alone ? "own" : "rest", v: own * print }]),
    missing: grouped || alone ? null : fitted ? "few" : "unfitted",
    typical, times: typical ? own / typical : null,
  };
}

export const unitsOf = (v, dp) => (v < 0 ? -1 : 1) * Number(fixedHalfUp(Math.abs(v), 0, dp + 2));

export function footed(values, total, dp) {
  const scale = 10 ** (dp + 2), out = values.map((v) => Math.floor(v * scale + 1e-9));
  const left = unitsOf(total, dp) - out.reduce((a, b) => a + b, 0);
  values.map((v, i) => [v * scale - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, Math.max(0, left)).forEach(([, i]) => { out[i]++; });
  return out.map((v) => (v === 0 ? 0 : v / scale));
}
