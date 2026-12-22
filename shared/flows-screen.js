import { MEASURES, MEASURE_AT, KINDS, SECTORS, YEAR } from "./flows-screen-measures.js";
import { startsOf, makeAxis, binAt } from "./flows-screen-bins.js";

export const STRIDE = 64;
export const ABSENT = STRIDE - 1;
export const NO_SECTOR = 255;
export const CLOSEST = 5;
export const UNDATED_SESSIONS = 40;
export const NEAR_SHARE = 0.1;

const EPS = 1e-6, TIE = 1 + 1e-12;
const whole = (x) => (x < 0 ? -Math.round(-x) : Math.round(x)) + 0;

const DERIVE = Object.freeze({
  zd: (chg, sig) => (sig > 0 && chg > -1 ? Math.log1p(chg) / sig : NaN),
  mv: (chg, sig) => (sig > 0 && chg > -1 ? Math.abs(Math.log1p(chg)) / sig : NaN),
  rvr: (rv, sig) => (sig > 0 ? rv / (sig * Math.sqrt(YEAR)) : NaN),
  insd: (share, cap) => (cap > 0 ? share * cap : NaN),
});

const stored = (u, k, unit) => {
  const cells = u.cols && u.cols[k], at = u.units && u.units[k];
  return Array.isArray(cells) && cells.length === u.t.length && Array.isArray(at) && at[1] > 0 && (unit === undefined || at[0] === unit) ? { cells, scale: at[1] } : null;
};

function cellsOf(m, u) {
  const n = u.t.length, out = new Float32Array(n).fill(NaN);
  if (m.from) {
    const src = m.from.map((k) => stored(u, k, KINDS[MEASURES[MEASURE_AT[k]].kind].stored)), fn = DERIVE[m.k];
    if (src.some((s) => !s)) return null;
    const [a, b] = src;
    for (let i = 0; i < n; i++) {
      const x = a.cells[i], y = b.cells[i];
      if (Number.isFinite(x) && Number.isFinite(y)) out[i] = whole(fn(x / a.scale, y / b.scale) * m.per * TIE);
    }
    return out;
  }
  const s = stored(u, m.k, KINDS[m.kind].stored);
  if (!s) return null;
  const f = m.per / (s.scale * KINDS[m.kind].base);
  for (let i = 0; i < n; i++) if (Number.isFinite(s.cells[i])) out[i] = whole(s.cells[i] * f);
  return out;
}

function openColumn(m, at, u) {
  const n = u.t.length, words = (n + 31) >> 5, cells = cellsOf(m, u) || new Float32Array(n).fill(NaN);
  const has = new Uint32Array(words), held = [];
  for (let i = 0; i < n; i++) if (cells[i] === cells[i]) { held.push(i); has[i >> 5] |= 1 << (i & 31); }
  const count = held.length, pack = 2 ** Math.ceil(Math.log2(n + 1)), keys = new Float64Array(count);
  for (let j = 0; j < count; j++) keys[j] = cells[held[j]] * pack + held[j];
  keys.sort();
  const order = new Uint16Array(count), sorted = new Float32Array(count);
  for (let j = 0; j < count; j++) { const c = Math.floor(keys[j] / pack); sorted[j] = c; order[j] = keys[j] - c * pack; }
  const rank = new Float32Array(n).fill(NaN), mid = new Float32Array(n);
  let spread = 0;
  for (let a = 0; a < count;) {
    let b = a;
    while (b < count && sorted[b] === sorted[a]) b++;
    const middle = (a + b + 1) / 2;
    spread += (b - a) * (middle - (count + 1) / 2) ** 2;
    const at = (middle - 0.5) / count;
    for (let j = a; j < b; j++) { const i = order[j]; rank[i] = at; mid[i] = middle; }
    a = b;
  }
  const axis = makeAxis(startsOf(sorted, m), count ? sorted[0] : 0, count ? sorted[count - 1] : 0);
  const bin = new Uint8Array(n).fill(ABSENT), all = new Uint16Array(axis.count);
  for (const i of held) all[bin[i] = binAt(axis, cells[i])]++;
  let peak = 0;
  for (const c of all) if (c > peak) peak = c;
  return Object.freeze({ m, k: m.k, at, cells, has, order, sorted, rank, mid, axis, bin, all, peak, n: count, missing: n - count, open: count > 0, var: count ? spread / count : 0 });
}

const rankText = (list) => {
  const keys = list.map((x) => (typeof x === "string" && x ? x.toLowerCase() : null)), seen = [...new Set(keys.filter((x) => x !== null))].sort();
  const at = new Map(seen.map((x, i) => [x, i]));
  return Float32Array.from(keys, (x) => (x === null ? NaN : at.get(x)));
};

export function openScreen(u) {
  if (!u || !Array.isArray(u.t) || !u.t.length || !u.cols) return null;
  const n = u.t.length, words = (n + 31) >> 5, full = new Uint32Array(words);
  for (let i = 0; i < n; i++) full[i >> 5] |= 1 << (i & 31);
  const raw = Array.isArray(u.sectors) ? u.sectors : [], known = SECTORS.map((s) => s[0]).filter((s) => raw.includes(s));
  const sectors = [...known, ...raw.filter((s) => !known.includes(s))], sec = new Uint8Array(n).fill(NO_SECTOR), all = new Uint16Array(sectors.length);
  for (let i = 0; i < n; i++) {
    const s = Array.isArray(u.sec) ? u.sec[i] : null, at = Number.isInteger(s) && raw[s] !== undefined ? sectors.indexOf(raw[s]) : -1;
    if (at >= 0) { sec[i] = at; all[at]++; }
  }
  const cols = MEASURES.map((m, at) => openColumn(m, at, u));
  return Object.freeze({
    n, words, full, t: u.t, at: new Map(u.t.map((t, i) => [t, i])), sectors, sec, sectorAll: all, cols,
    text: { t: rankText(u.t), sec: rankText(Array.from(sec, (s) => (s === NO_SECTOR ? null : sectors[s]))) },
  });
}

export function extendScreen(S, u) {
  return Object.freeze({ ...S, cols: S.cols.map((c) => (c.m.late ? openColumn(c.m, c.at, u) : c)) });
}

export function joinUniverse(u, x) {
  if (!x || x.status !== "ok" || x.sessionDate !== u.sessionDate || !Array.isArray(x.t) || !x.cols || !x.units) return null;
  const row = new Map(x.t.map((t, i) => [t, i])), at = u.t.map((t) => (row.has(t) ? row.get(t) : -1));
  const cols = { ...u.cols }, units = { ...u.units };
  for (const [k, cells] of Object.entries(x.cols)) {
    if (!Array.isArray(cells) || cells.length !== x.t.length || !Array.isArray(x.units[k])) continue;
    cols[k] = at.map((i) => (i < 0 || cells[i] === undefined ? null : cells[i]));
    units[k] = x.units[k];
  }
  return { ...u, cols, units };
}

export function liveUniverse(u, quotes, elapsed = 0) {
  const at = u.t.map((_, i) => i).filter((i) => { const q = quotes.get(u.t[i]); return Boolean(q) && q.px > 0; });
  if (!at.length) return null;
  const pick = (list) => at.map((i) => (list[i] === undefined ? null : list[i])), cols = Object.fromEntries(Object.entries(u.cols).map(([k, list]) => [k, Array.isArray(list) ? pick(list) : list]));
  const t = pick(u.t), told = (k, get) => { const unit = u.units && u.units[k]; if (unit) cols[k] = t.map((x) => { const v = get(quotes.get(x)); return Number.isFinite(v) ? Math.round(v * unit[1]) : null; }); };
  told("px", (q) => q.px);
  told("chg", (q) => q.chg);
  if (elapsed > 0 && cols.ed && cols.rd) {
    const ed = cols.ed, rd = cols.rd;
    cols.rd = rd.map((v, j) => (Number.isFinite(ed[j]) && ed[j] < elapsed ? elapsed - ed[j] : Number.isFinite(v) ? v + elapsed : null));
    cols.ed = ed.map((v) => (Number.isFinite(v) && v >= elapsed ? v - elapsed : null));
  }
  return { ...u, n: at.length, t, sec: Array.isArray(u.sec) ? pick(u.sec) : u.sec, cols };
}

export const columnOf = (S, k) => (Object.hasOwn(MEASURE_AT, k) ? S.cols[MEASURE_AT[k]] : null);

export const withNames = (S, list) => ({ ...S.text, nm: rankText(list) });

export function boundsOf(S, f) {
  const c = columnOf(S, f.k);
  if (!c || !c.open) return null;
  if (f.kind === "top") {
    const take = Math.min(c.n, Math.max(1, f.n ? f.n : Math.ceil((f.p / 100) * c.n - 1e-9)));
    return f.side === "bottom" ? { lo: -Infinity, hi: c.sorted[take - 1] } : { lo: c.sorted[c.n - take], hi: Infinity };
  }
  const lo = f.lo === null || f.lo === undefined ? null : f.lo * c.m.per, hi = f.hi === null || f.hi === undefined ? null : f.hi * c.m.per;
  return {
    lo: lo === null ? -Infinity : f.loOpen ? Math.floor(lo + EPS) + 1 : Math.ceil(lo - EPS),
    hi: hi === null ? Infinity : f.hiOpen ? Math.ceil(hi - EPS) - 1 : Math.floor(hi + EPS),
  };
}

function fillRange(cells, n, lo, hi, out, base) {
  for (let w = 0, i = 0; i < n; w++) {
    let bits = 0;
    for (const end = Math.min(n, i + 32); i < end; i++) if (cells[i] >= lo && cells[i] <= hi) bits |= 1 << (i & 31);
    out[base + w] = bits;
  }
}

export const unreported = (f) => f.k === "ed" && f.kind === "range" && f.loOpen === true && f.lo !== null && (f.hi === null || f.hi === undefined);

function fillUndated(S, out, base) {
  const next = S.cols[MEASURE_AT.ed].cells, last = S.cols[MEASURE_AT.rd].cells;
  for (let i = 0; i < S.n; i++) if (next[i] !== next[i] && last[i] <= UNDATED_SESSIONS) out[base + (i >> 5)] |= 1 << (i & 31);
}

function fillFilter(S, f, bound, links, out, base) {
  const { n, words, sec, full } = S;
  for (let w = 0; w < words; w++) out[base + w] = 0;
  if (bound) {
    fillRange(S.cols[MEASURE_AT[f.k]].cells, n, bound.lo, bound.hi, out, base);
    if (unreported(f)) fillUndated(S, out, base);
    return true;
  }
  if (f.kind === "sector") {
    const set = new Uint8Array(256);
    for (const s of f.in || f.out) { const at = S.sectors.indexOf(s); if (at >= 0) set[at] = 1; }
    for (let i = 0; i < n; i++) if ((set[sec[i]] === 1) === Boolean(f.in)) out[base + (i >> 5)] |= 1 << (i & 31);
    return true;
  }
  if (f.kind === "near" && links && S.at.has(f.t)) {
    for (const i of nearRows(S, links, S.at.get(f.t))) out[base + (i >> 5)] |= 1 << (i & 31);
    return true;
  }
  for (let w = 0; w < words; w++) out[base + w] = full[w];
  return false;
}

export function rowsIn(mask, base, words, out) {
  let k = 0;
  for (let w = 0; w < words; w++) {
    const at = w << 5;
    for (let b = mask[base + w] | 0; b !== 0; b &= b - 1) out[k++] = at + 31 - Math.clz32(b & -b);
  }
  return k;
}

function room(run, filters, words) {
  if (filters <= run.size) return run;
  run.size = Math.max(filters, 8);
  run.masks = new Uint32Array(run.size * words);
  run.others = new Uint32Array(run.size * words);
  run.below = new Uint32Array((run.size + 1) * words);
  run.without = new Uint16Array(run.size);
  return run;
}

export const makeRun = (S) => room({
  size: 0, live: 0, bounds: [], applied: [], n: 0,
  pass: new Uint32Array(S.words), counts: new Uint16Array(S.cols.length * STRIDE), sectors: new Uint16Array(S.sectors.length),
  own: new Int8Array(S.cols.length).fill(-1), rows: new Uint16Array(S.n), spare: new Uint16Array(S.n),
}, 8, S.words);

function countColumn(col, rows, k, counts) {
  const base = col.at * STRIDE, bin = col.bin;
  counts.fill(0, base, base + STRIDE);
  for (let i = 0; i < k; i++) counts[base + bin[rows[i]]]++;
}

export function runScreen(S, filters, run = makeRun(S), links = null) {
  const F = filters.length, W = S.words, { pass, rows, spare, own } = run;
  room(run, F, W);
  const { masks, others, below } = run;
  run.live = F;
  run.bounds.length = 0;
  run.applied.length = 0;
  own.fill(-1);
  let sectorAt = -1;
  for (let j = 0; j < F; j++) {
    const f = filters[j], numeric = f.kind === "range" || f.kind === "top", bound = numeric ? boundsOf(S, f) : null;
    run.bounds.push(bound);
    run.applied.push(fillFilter(S, f, bound, links, masks, j * W));
    if (numeric && Object.hasOwn(MEASURE_AT, f.k)) own[MEASURE_AT[f.k]] = j;
    if (f.kind === "sector") sectorAt = j;
  }
  for (let w = 0; w < W; w++) {
    let b = S.full[w];
    for (let j = F - 1; j >= 0; j--) { below[(j + 1) * W + w] = b; b &= masks[j * W + w]; }
    let a = S.full[w];
    for (let j = 0; j < F; j++) { others[j * W + w] = a & below[(j + 1) * W + w]; a &= masks[j * W + w]; }
    pass[w] = a;
  }
  run.n = rowsIn(pass, 0, W, rows);
  for (const col of S.cols) if (own[col.at] < 0) countColumn(col, rows, run.n, run.counts);
  for (let j = 0; j < F; j++) {
    const k = rowsIn(others, j * W, W, spare), f = filters[j];
    run.without[j] = k;
    if (j === sectorAt) countSectors(S, spare, k, run.sectors);
    else if ((f.kind === "range" || f.kind === "top") && Object.hasOwn(MEASURE_AT, f.k)) countColumn(S.cols[MEASURE_AT[f.k]], spare, k, run.counts);
  }
  if (sectorAt < 0) countSectors(S, rows, run.n, run.sectors);
  return run;
}

function countSectors(S, rows, k, out) {
  out.fill(0);
  for (let i = 0; i < k; i++) { const s = S.sec[rows[i]]; if (s !== NO_SECTOR) out[s]++; }
}

export const holds = (mask, i) => ((mask[i >> 5] >>> (i & 31)) & 1) === 1;

const bits = (x) => { let v = x - ((x >>> 1) & 0x55555555); v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

export function aloneIn(S, run, j) {
  let n = 0;
  for (let w = 0; w < S.words; w++) n += bits(run.masks[j * S.words + w]);
  return n;
}

export function valueless(S, run, j, k) {
  const has = columnOf(S, k).has, W = S.words;
  let n = 0;
  for (let w = 0; w < W; w++) n += bits(run.others[j * W + w] & ~run.masks[j * W + w] & ~has[w]);
  return n;
}

export const failing = (S, run, i) => {
  const out = [];
  for (let j = 0; j < run.live; j++) if (((run.masks[j * S.words + (i >> 5)] >>> (i & 31)) & 1) === 0) out.push(j);
  return out;
};

export function orderOf(S, sort, text = S.text) {
  const keys = [];
  for (const { k, d } of sort) {
    const c = columnOf(S, k), v = c ? c.cells : text[k];
    if (v) keys.push([v, d < 0 ? -1 : 1]);
  }
  const out = new Uint16Array(S.n);
  for (let i = 0; i < S.n; i++) out[i] = i;
  if (!keys.length) return out;
  return out.sort((a, b) => {
    for (const [v, d] of keys) {
      const x = v[a], y = v[b], gone = x !== x;
      if (gone !== (y !== y)) return gone ? 1 : -1;
      if (!gone && x !== y) return x < y ? -d : d;
    }
    return a - b;
  });
}

export function rowsOf(order, pass, out = new Uint16Array(order.length)) {
  let k = 0;
  for (let j = 0; j < order.length; j++) { const i = order[j]; if ((pass[i >> 5] >>> (i & 31)) & 1) out[k++] = i; }
  return out.subarray(0, k);
}

export function linkScreen(S, rel) {
  if (!rel || rel.status !== "ok" || !Array.isArray(rel.t) || !Array.isArray(rel.p)) return null;
  const row = rel.t.map((t) => (S.at.has(t) ? S.at.get(t) : -1)), pairs = Array.from({ length: S.n }, () => new Map());
  const group = new Int16Array(S.n).fill(-1);
  rel.t.forEach((t, r) => {
    const i = row[r], list = rel.p[r];
    if (i < 0) return;
    if (Array.isArray(rel.g) && rel.g[r] >= 0) group[i] = rel.g[r];
    if (!Array.isArray(list)) return;
    for (let q = 0; q + 1 < list.length; q += 2) {
      const j = row[list[q]];
      if (j === undefined || j < 0 || j === i) continue;
      pairs[i].set(j, list[q + 1] / 100);
      pairs[j].set(i, list[q + 1] / 100);
    }
  });
  return Object.freeze({
    group, groups: Array.isArray(rel.groups) ? rel.groups : [], sessionDate: rel.sessionDate || null,
    near: pairs.map((m) => [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])),
  });
}

export function nearRows(S, links, i) {
  const out = new Set([i]), g = links.group[i];
  for (const [j] of links.near[i].slice(0, CLOSEST)) out.add(j);
  if (g >= 0) for (let j = 0; j < S.n; j++) if (links.group[j] === g) out.add(j);
  return [...out].sort((a, b) => a - b);
}

const below = (sorted, v) => { let a = 0, b = sorted.length; while (a < b) { const m = (a + b) >> 1; if (sorted[m] < v) a = m + 1; else b = m; } return a; };
const upTo = (sorted, v) => { let a = 0, b = sorted.length; while (a < b) { const m = (a + b) >> 1; if (sorted[m] <= v) a = m + 1; else b = m; } return a; };

export function nearlyIn(S, run, filters, order) {
  const W = S.words, reach = run.n ? NEAR_SHARE : 1, stands = new Uint16Array(S.n), out = [];
  for (let at = 0; at < order.length; at++) stands[order[at]] = at;
  for (let j = 0; j < run.live; j++) {
    const b = run.bounds[j];
    if (!b) continue;
    const c = columnOf(S, filters[j].k), low = b.lo === -Infinity ? 0 : below(c.sorted, b.lo), high = b.hi === Infinity ? 0 : upTo(c.sorted, b.hi), k = rowsIn(run.others, j * W, W, run.spare);
    for (let q = 0; q < k; q++) {
      const i = run.spare[q], v = c.cells[i];
      if (v !== v || (v >= b.lo && v <= b.hi)) continue;
      const first = below(c.sorted, v), last = upTo(c.sorted, v), between = v < b.lo ? low - last : first - high, far = (between + (last - first) / 2) / c.n;
      if (far <= reach) out.push({ i, j, between, far });
    }
  }
  return out.sort((a, b) => a.far - b.far || stands[a.i] - stands[b.i]);
}

export const standing = (c, v) => (c.n ? (100 * (below(c.sorted, v) + upTo(c.sorted, v))) / (2 * c.n) : null);

export function middleOf(c, pass) {
  let n = 0;
  for (let w = 0; w < c.has.length; w++) n += bits(pass[w] & c.has[w]);
  if (!n) return { n, value: null };
  const lo = (n - 1) >> 1, hi = n >> 1;
  let seen = 0, first = 0;
  for (let j = 0; j < c.n; j++) {
    const i = c.order[j];
    if (((pass[i >> 5] >>> (i & 31)) & 1) === 0) continue;
    if (seen === lo) first = c.sorted[j];
    if (seen === hi) return { n, value: (first + c.sorted[j]) / 2 };
    seen++;
  }
  return { n, value: null };
}

export function profileOf(S, pass, rows, k = rows.length) {
  return S.cols.map((c) => {
    if (!c.open) return null;
    const { n, value } = middleOf(c, pass);
    if (!n) return { n: 0, value: null, median: null, z: null };
    let sum = 0;
    for (let j = 0; j < k; j++) sum += c.mid[rows[j]];
    const spread = c.n > 1 && n < c.n ? Math.sqrt((c.var / n) * ((c.n - n) / (c.n - 1))) : 0;
    return { n, value, median: standing(c, value), z: spread > 0 ? (sum / n - (c.n + 1) / 2) / spread : 0 };
  });
}

export function compareScreens(now, was, filters) {
  const measured = filters.filter((f) => f.k), linked = filters.find((f) => f.kind === "near");
  if (linked) return { why: "near", f: linked };
  const gone = measured.find((f) => !columnOf(was, f.k).open || !columnOf(now, f.k).open);
  if (gone) return { why: "measure", f: gone };
  const a = runScreen(now, filters), b = runScreen(was, filters), came = [], left = [], blind = [];
  const silent = (S, run, i) => { const lost = failing(S, run, i); return lost.length > 0 && lost.every((j) => { const f = filters[j]; return f.k && !Number.isFinite(columnOf(S, f.k).cells[i]); }); };
  for (let i = 0; i < now.n; i++) {
    const t = now.t[i], j = was.at.get(t), here = holds(a.pass, i), there = j !== undefined && holds(b.pass, j);
    if (here === there) continue;
    if (here && j !== undefined && silent(was, b, j)) blind.push(t);
    else if (here) came.push(t);
    else if (silent(now, a, i)) blind.push(t);
    else left.push(t);
  }
  for (let j = 0; j < was.n; j++) if (!now.at.has(was.t[j]) && holds(b.pass, j)) left.push(was.t[j]);
  return { why: null, came, left, blind };
}
