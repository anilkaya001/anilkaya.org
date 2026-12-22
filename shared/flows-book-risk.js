import { MEAN_SESSION, stepWeight } from "./flows-market-clock.js";
import { closeUtcMs, openUtcMs, sessionsBetween } from "./flows-quant-time.js";
import { BOOK_SIM, advance, impliedBelow, makeRun, reportSizes, slopeOn, streamOf } from "./flows-book-sim.js";
import { bounded, costOf, daysAhead, decayOf, exercisePays, greeksAt, legAt, multOf, priceAt, timeOf } from "./flows-book-value.js";

export const BOOK_RISK = Object.freeze({
  TAIL: 0.05, MOVES: Object.freeze([-3, -2, -1, 0, 1, 2, 3]), SHOCKS: Object.freeze({ down: Math.log(0.8), none: 0, up: Math.log(1.2) }), MIN_VARIANCE: 1e-9, REPORT_EVERY: 63, LEVELS: 400,
  RANGE: Object.freeze({ DRAWS: 40, WIDE_DRAWS: 20, PATHS: 2000, BLOCK: 10, LEVELS: 200, LOW: 0.05, HIGH: 0.95 }), OTHER_PATHS: 8000,
  RECORD: Object.freeze({ NEED: 126, MOST: 252, REACH: 0.7, STEPS: 700 }),
});

export function quantile(sorted, p) {
  const n = sorted.length, u = Math.min(n - 1, Math.max(0, p * n - 0.5)), i = Math.floor(u);
  return i + 1 < n ? sorted[i] + (u - i) * (sorted[i + 1] - sorted[i]) : sorted[n - 1];
}

export function countBelow(sorted, y) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < y) lo = mid + 1; else hi = mid; }
  return lo;
}

export function chanceOf(sorted, y) {
  const below = countBelow(sorted, y) / sorted.length;
  return { below, above: 1 - below };
}

export function tailOf(total, parts, count = total.length, level = BOOK_RISK.TAIL) {
  const n = count, values = Float64Array.from(total.subarray(0, n)), sorted = values.slice().sort(), k = Math.max(1, Math.round(level * n)), cut = sorted[k - 1];
  let under = 0;
  for (let p = 0; p < n; p++) if (values[p] < cut) under++;
  const ties = k - under, atCut = countBelow(sorted, cut + Math.abs(cut) * 1e-15 + Number.MIN_VALUE) - under, share = atCut > 0 ? ties / atCut : 0;
  const weight = (v) => (v < cut ? 1 : v === cut ? share : 0);
  let sum = 0;
  for (let p = 0; p < n; p++) { const w = weight(values[p]); if (w) sum += w * values[p]; }
  const split = parts.map((x) => { let s = 0; for (let p = 0; p < n; p++) { const w = weight(values[p]); if (w) s += w * x[p]; } return { es: -s / k }; });
  return { n, var: -quantile(sorted, level), es: -sum / k, parts: split, sorted };
}

const covariance = (a, b, n) => { let sa = 0, sb = 0, s = 0; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; s += a[i] * b[i]; } return s / n - (sa / n) * (sb / n); };

export function driversOf(run) {
  const { split, done: n, book } = run;
  if (!split || !n) return null;
  const own = split.own.map((x, i) => ({ x, sec: book.names[i].rec.sec, t: book.names[i].t })).filter((o) => o.x);
  const all = new Float64Array(n), names = new Float64Array(n);
  for (const o of own) for (let p = 0; p < n; p++) names[p] += o.x[p];
  for (let p = 0; p < n; p++) all[p] = split.market[p] + names[p] + split.vol[p] + split.report[p];
  const whole = covariance(all, all, n);
  if (!(whole > BOOK_RISK.MIN_VARIANCE)) return null;
  let together = 0;
  for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) if (own[i].sec && own[i].sec === own[j].sec) together += 2 * covariance(own[i].x, own[j].x, n);
  const share = (x) => covariance(x, all, n) / whole, lone = share(names) - together / whole;
  return { sd: Math.sqrt(whole), shares: { market: share(split.market), sector: together / whole, names: lone, vol: share(split.vol), report: share(split.report) }, byName: own.map((o) => ({ t: o.t, share: share(o.x) })) };
}

export function thetaTo(book) {
  const day = daysAhead(book.clock.day, 1)[0], ms = closeUtcMs(day);
  const each = book.live.map((p) => {
    const { model, S0 } = book.names[p.name], t = timeOf(model, book.clock.ms), to = timeOf(model, ms), out = { time: 0, report: 0 };
    for (const l of p.legs) { const d = decayOf(model, l, S0, t, to), w = p.n * l.q * multOf(l); out.time += w * d.time; out.report += w * d.report; }
    return out;
  });
  const sum = (k) => each.reduce((s, v) => s + v[k], 0);
  return { day, gap: Math.round((ms - book.clock.ms) / 86400000), each: each.map((v) => v.time), reports: each.map((v) => v.report), sum: sum("time"), report: sum("report") };
}

export function greeksOf(book) {
  const each = book.live.map((p) => {
    const a = book.names[p.name], t = timeOf(a.model, book.clock.ms), S = a.S0;
    let delta = 0, gamma = 0, vega = 0;
    for (const l of p.legs) { const g = greeksAt(legAt(a.model, l, t), l, S), w = p.n * l.q * multOf(l); delta += w * g.delta; gamma += w * g.gamma; vega += w * g.vega; }
    return { dollars: delta * S, market: delta * S * a.b, bend: gamma * S * S * 0.01, bendMarket: gamma * S * S * 0.01 * a.b * a.b, vega: vega * 0.01 };
  });
  const sum = (k) => each.reduce((s, g) => s + g[k], 0);
  return { each, dollars: sum("dollars"), market: sum("market"), bend: sum("bend"), bendMarket: sum("bendMarket"), vega: sum("vega") };
}

export const typicalDay = (rec) => {
  const r = [];
  for (let i = 1; i < rec.c.length; i++) if (rec.c[i] > 0 && rec.c[i - 1] > 0) r.push(Math.log(rec.c[i] / rec.c[i - 1]));
  if (r.length < 60) return null;
  const mid = (v) => { const s = v.slice().sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }, m = mid(r);
  return 1.4826 * mid(r.map((v) => Math.abs(v - m)));
};

export function moveOf(book, driver, k) {
  const d = book.names.findIndex((a) => a.t === driver);
  if (d < 0) return null;
  const from = book.names[d], day = typicalDay(from.rec) || Math.sqrt(from.long), move = k * day;
  return { day, moves: book.names.map((a) => slopeOn(a, from) * move) };
}

export function gridOf(book, { driver, shock = "none", moves = BOOK_RISK.MOVES }) {
  const cols = moves.map((k) => moveOf(book, driver, k)), now = book.live.map((p) => timeOf(book.names[p.name].model, book.clock.ms));
  if (cols.some((c) => c === null)) return null;
  const rows = book.live.map((p, r) => {
    const a = book.names[p.name], legs = p.legs.map((l) => [l, legAt(a.model, l, now[r])]);
    return cols.map((c) => {
      const x = c.moves[p.name], v = shock === "moves" ? (a.dyn ? bounded(a.dyn.rho * a.dyn.xi * x / Math.sqrt(a.s2) - a.dyn.psi * x) : 0) : BOOK_RISK.SHOCKS[shock];
      let sum = 0;
      for (const [l, k] of legs) sum += l.q * multOf(l) * priceAt(shock === "moves" || k.fade === undefined ? k : { ...k, fade: 1 }, l, a.S0 * Math.exp(x), v);
      return p.cash + p.n * sum - book.value0[r];
    });
  });
  return { day: cols[0].day, moves, rows, total: moves.map((_, j) => rows.reduce((s, r) => s + r[j], 0)) };
}

export function pastOf(book, back) {
  const { dates } = book.pack, at = new Map(dates.map((d, i) => [d, i])), before = dates.filter((d) => closeUtcMs(d) < book.clock.ms - 1000 && d !== book.clock.day), out = [];
  for (const d of before.slice(-back)) {
    let sum = 0, held = 0;
    book.live.forEach((p) => {
      const a = book.names[p.name], c = a.rec.c[at.get(d)], t = timeOf(a.model, closeUtcMs(d));
      if (!(c > 0)) return;
      held++;
      for (const l of p.pos.legs) {
        const done = p.ended.find((e) => e.y === l.y && e.k === l.k && e.x === l.x && e.q === l.q);
        sum += p.n * l.q * multOf(l) * (done && l.x <= d ? exercisePays(l, done.S) : priceAt(legAt(a.model, l, t), l, c));
      }
    });
    if (held === book.live.length) out.push({ day: d, value: sum });
  }
  return out;
}

const firstEnd = (p) => p.legs.filter((l) => l.y !== "S").map((l) => l.x).sort()[0] || null;

export function winZones(model, pos, S, t, basis) {
  const ks = pos.legs.filter((l) => l.k).map((l) => l.k), wide = 4, grid = new Set(ks);
  for (let i = 0; i <= 240; i++) grid.add(S * Math.exp((i / 120 - 1) * wide));
  const xs = [...grid].filter((x) => x > 0).sort((a, b) => a - b), legs = pos.legs.map((l) => [l, legAt(model, l, t)]);
  const gain = (x) => { let v = 0; for (const [l, c] of legs) v += l.q * multOf(l) * priceAt(c, l, x, 0); return pos.n * v - basis; };
  const cross = (a, b, up) => { for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if ((gain(m) > 0) === up) b = m; else a = m; } return (a + b) / 2; };
  const zones = [];
  let open = gain(xs[0]) > 0 ? 0 : null;
  for (let i = 1; i < xs.length; i++) {
    const was = gain(xs[i - 1]) > 0, is = gain(xs[i]) > 0;
    if (was === is) continue;
    const x = cross(xs[i - 1], xs[i], is);
    if (is) open = x; else { zones.push([open, x]); open = null; }
  }
  if (open !== null) zones.push([open, Infinity]);
  return zones;
}

const basisOf = (book, p, k) => { const cost = costOf(p.pos); return (cost === null || !p.whole ? book.value0[k] : cost) - p.cash; };
const sharePast = (w, n) => ({ p: w / n });

function reportsAhead(a, clock, days) {
  const { ev } = a.rec;
  if (!ev || !ev.r || openUtcMs(ev.r) <= clock.ms) return { on: new Set(), sizes: [] };
  const { sizes } = reportSizes(ev, a.long), first = days.indexOf(ev.r), on = new Set();
  if (sizes.length && first >= 0) for (let j = first; j < days.length; j += BOOK_RISK.REPORT_EVERY) on.add(j);
  return { on, sizes };
}

export function farWins(book, { paths = BOOK_SIM.FAR_PATHS, every = false } = {}) {
  const jobs = new Map(), out = new Map(), open = book.next === 1;
  book.live.forEach((p, k) => {
    const end = firstEnd(p);
    if (!end || (!every && book.days.includes(end))) return;
    const a = book.names[p.name], n = sessionsBetween(book.clock.day, end) + book.next;
    if (n < 1) return;
    if (n > BOOK_SIM.FAR_SESSIONS) { out.set(k, { far: true }); return; }
    const zones = winZones(a.model, { n: p.n, legs: p.legs }, a.S0, timeOf(a.model, closeUtcMs(end)), basisOf(book, p, k));
    if (!jobs.has(p.name)) jobs.set(p.name, []);
    jobs.get(p.name).push({ k, n, zones, end });
  });
  const N = book.rows, most = Math.max(0, ...[...jobs.values()].flat().map((j) => j.n)), days = [...(open ? [book.clock.day] : []), ...daysAhead(book.clock.day, most)].slice(0, most);
  for (const [i, list] of jobs) {
    const a = book.names[i], rng = streamOf(book.seed, "far", a.t), last = Math.max(...list.map((j) => j.n)), s = { x: new Float64Array(paths), s2: new Float64Array(paths).fill(a.s2), r: new Float64Array(paths) }, date = new Int32Array(paths), t0 = Math.max(0, timeOf(a.model, book.clock.ms));
    for (let p = 0; p < paths; p++) date[p] = Math.min(N - 1, Math.floor((p + rng.uniform()) / paths * N));
    const { on, sizes } = reportsAhead(a, book.clock, days);
    for (let j = 0; j < last; j++) {
      const today = open && j === 0, weight = today ? book.clock.left / MEAN_SESSION : stepWeight(j ? days[j - 1] : book.clock.day, days[j]);
      if (j > 0) for (let p = 0; p < paths; p++) date[p] = rng.uniform() * BOOK_SIM.BLOCK < 1 ? Math.min(N - 1, Math.floor(rng.uniform() * N)) : (date[p] + 1) % N;
      advance(s, a.z, date, paths, a, weight, today);
      if (on.has(j)) for (let p = 0; p < paths; p++) { const size = sizes[Math.floor(rng.uniform() * sizes.length)]; s.x[p] += rng.uniform() < 0.5 ? -size : size; }
      const due = list.filter((q) => q.n === j + 1);
      if (!due.length) continue;
      const lift = a.model.carry(timeOf(a.model, closeUtcMs(due[0].end))) - a.model.carry(t0);
      let sum = 0;
      for (let p = 0; p < paths; p++) sum += Math.exp(s.x[p]);
      const f = a.S0 * Math.exp(lift) * paths / sum;
      for (const q of due) { let w = 0; for (let p = 0; p < paths; p++) { const S = f * Math.exp(s.x[p]); for (const [lo, hi] of q.zones) if (S > lo && S < hi) { w++; break; } } out.set(q.k, sharePast(w, paths)); }
    }
  }
  return out;
}

export function winsOf(run, far = new Map()) {
  const { book, ends, wins, done } = run;
  return book.live.map((p, k) => {
    const end = firstEnd(p), paid = costOf(p.pos) !== null;
    if (!end) return { end: null, settled: p.ended.length > 0 && !p.legs.length, paid, history: null, options: null };
    const a = book.names[p.name], t = timeOf(a.model, closeUtcMs(end)), now = Math.max(0, timeOf(a.model, book.clock.ms)), near = ends[k] >= 0, long = far.get(k) || null, tooFar = !!long && long.far === true;
    const seen = near ? sharePast(wins[k], done) : tooFar ? null : long, history = near && book.measure === "history" ? seen : tooFar ? null : long;
    const zones = winZones(a.model, { n: p.n, legs: p.legs }, a.S0, t, basisOf(book, p, k));
    const options = a.model.nodes.length ? zones.reduce((s, [lo, hi]) => s + impliedBelow(a.model, a.S0, now, t, hi) - (lo > 0 ? impliedBelow(a.model, a.S0, now, t, lo) : 0), 0) : null;
    return { end, paid, far: tooFar, history, seen, options: options === null ? null : Math.min(1, Math.max(0, options)) };
  });
}

const levelsOf = (sorted, count) => Float32Array.from({ length: count }, (_, i) => quantile(sorted, (i + 0.5) / count));

export function shareBelow(table, y) {
  const n = table.length, i = countBelow(table, y);
  if (i === 0) return 0.25 / n * (y === table[0] ? 1 : 0);
  if (i === n) return 1;
  const lo = table[i - 1], hi = table[i];
  return (i - 0.5 + (hi > lo ? (y - lo) / (hi - lo) : 0)) / n;
}

export function reachOf(run) {
  const { total, done } = run, low = new Float64Array(done).fill(Infinity), high = new Float64Array(done).fill(-Infinity);
  return total.map((x) => {
    for (let p = 0; p < done; p++) { const v = x[p]; if (v < low[p]) low[p] = v; if (v > high[p]) high[p] = v; }
    return { low: levelsOf(low.slice().sort(), BOOK_RISK.LEVELS), high: levelsOf(high.slice().sort(), BOOK_RISK.LEVELS) };
  });
}

export function otherOf(book) {
  const run = makeRun(book, { paths: BOOK_RISK.OTHER_PATHS, parts: false });
  return { step: () => run.step(), table: () => ({ measure: book.measure, sorted: run.total.map((x) => levelsOf(x.slice().sort(), BOOK_RISK.LEVELS)) }) };
}

export function resampled(N, rng, block = BOOK_RISK.RANGE.BLOCK) {
  const out = new Int32Array(N);
  for (let i = 0; i < N;) { const from = Math.min(N - 1, Math.floor(rng.uniform() * N)); for (let k = 0; k < block && i < N; k++, i++) out[i] = (from + k) % N; }
  return out;
}

export function rangesOf(book, { draws = book.names.length > BOOK_SIM.WIDE ? BOOK_RISK.RANGE.WIDE_DRAWS : BOOK_RISK.RANGE.DRAWS, paths = BOOK_RISK.RANGE.PATHS } = {}) {
  const rng = streamOf(book.seed, "range"), tables = [], one = (rows) => {
    const run = makeRun(book, { paths, chunk: Math.min(paths, BOOK_SIM.CHUNK), parts: false, rows });
    while (run.step());
    return run.total.map((x) => levelsOf(x.slice().sort(), BOOK_RISK.RANGE.LEVELS));
  };
  return { get done() { return tables.length; }, draws, step() { if (tables.length < draws) tables.push(one(resampled(book.rows, rng))); return tables.length < draws; }, table: () => ({ tables }) };
}

const spread = (list, own) => { const v = Float64Array.from(list).sort(), middle = quantile(v, 0.5); return [BOOK_RISK.RANGE.LOW, BOOK_RISK.RANGE.HIGH].map((p) => own + quantile(v, p) - middle); };
const at05 = (table) => { const u = BOOK_RISK.TAIL * table.length - 0.5, i = Math.floor(u); return table[i] + (u - i) * (table[i + 1] - table[i]); };

export const chanceRange = ({ tables }, node, y, main) => spread(tables.map((t) => shareBelow(t[node], y)), main).map((v) => Math.min(1, Math.max(0, v)));

const meanTail = (table) => { const n = Math.round(BOOK_RISK.TAIL * table.length); let s = 0; for (let i = 0; i < n; i++) s += table[i]; return s / n; };

export const lossRange = ({ tables }, node, main, average = false) => spread(tables.map((t) => -(average ? meanTail : at05)(t[node])), main);

function moneyByMove(book) {
  const { REACH, STEPS } = BOOK_RISK.RECORD, by = new Map();
  book.live.forEach((p) => {
    const a = book.names[p.name], t = timeOf(a.model, book.clock.ms), had = by.get(p.name) || new Float64Array(2 * STEPS + 1), legs = p.legs.map((l) => [l, legAt(a.model, l, t), p.n * l.q * multOf(l)]);
    for (let i = 0; i < had.length; i++) { const S = a.S0 * Math.exp((i / STEPS - 1) * REACH); for (const [l, c, w] of legs) had[i] += w * priceAt(c, l, S); }
    by.set(p.name, had);
  });
  return [...by].map(([i, v]) => { const now = v[STEPS], per = STEPS / REACH, top = v.length - 1; return { a: book.names[i], gain: (x) => { const u = Math.min(top, Math.max(0, (x + REACH) * per)), j = Math.min(top - 1, Math.floor(u)); return v[j] + (u - j) * (v[j + 1] - v[j]) - now; } }; });
}

export function recordOf(book) {
  const { NEED, MOST } = BOOK_RISK.RECORD, N = book.rows, from = Math.max(NEED, N - MOST), out = [];
  if (!book.live.length || N <= NEED) return null;
  const names = moneyByMove(book).map(({ a, gain }) => {
    const masked = new Set((a.rec.ev ? a.rec.ev.p : []).map((d) => book.pack.dates.indexOf(d) - 1)), sizes = a.rec.ev ? reportSizes(a.rec.ev, a.long).sizes : [];
    return { a, gain, masked, sizes, level: a.level || new Float64Array(N).fill(a.long) };
  });
  const line = new Float64Array(N);
  for (let d = from; d < N; d++) {
    if (names.some(({ a }) => !Number.isFinite(a.raw[d]))) continue;
    const root = names.map((n) => Math.sqrt(n.level[d] * book.past[d]));
    for (let h = 0; h < d; h++) {
      let v = 0;
      names.forEach((n, i) => { const jump = n.masked.has(d) && n.sizes.length ? n.sizes[h % n.sizes.length] * (Math.floor(h / n.sizes.length) % 2 ? 1 : -1) : 0; v += n.gain(root[i] * n.a.z[h] + jump); });
      line[h] = v;
    }
    const cut = quantile(line.slice(0, d).sort(), BOOK_RISK.TAIL), got = names.reduce((s, n) => s + n.gain(n.a.raw[d]), 0);
    out.push({ day: book.pack.dates[d + 1], got, cut });
  }
  return out.length ? { days: out.length, out: out.filter((o) => o.got < o.cut).length, list: out } : null;
}
