import { GARCH_PRIOR, GARCH_WINSOR_K } from "./flows-garch.js";
import { normCdf, normInv, normPdf } from "./flows-quant-bs.js";
import { MEAN_SESSION, marketClock, stepWeight } from "./flows-market-clock.js";
import { closeUtcMs, openUtcMs, sessionsBetween } from "./flows-quant-time.js";
import { fnv1a32, xoshiro128ss } from "./flows-rng.js";
import { BOOK_VALUE, bounded, costOf, daysAhead, exercisePays, legAt, multOf, onFloor, openName, positionValue, priceAt, skewAt, timeOf, varianceBetween, varianceLeft } from "./flows-book-value.js";

export const BOOK_SIM = Object.freeze({
  SESSIONS: 21, FIRST: 2000, PATHS: 20000, CHUNK: 2000, BLOCK: 5, MIN_RETURNS: 120, MIN_OWN: 30, FAR_PATHS: 4000, FAR_SESSIONS: 760,
  WIDE: 9, NODES: Object.freeze([1, 2, 3, 5, 7, 10, 15, 21]), EDGES: 1024, LAW_POINTS: 181, LAW_WIDE: 9, SEED: "flows-book", MEASURES: Object.freeze(["history", "options"]),
  TOGETHER: 0.35, NARROW: 0.4, LEAN: Object.freeze([0.25, 4]),
  PRIOR_ALPHA: GARCH_PRIOR.persistence * GARCH_PRIOR.share, PRIOR_BETA: GARCH_PRIOR.persistence * (1 - GARCH_PRIOR.share), CALM: 40,
});

export const PRIOR_HALF_LIFE = Math.log(0.5) / Math.log(GARCH_PRIOR.persistence);

const YEAR_SESSIONS = 252;
const fin = (v) => typeof v === "number" && Number.isFinite(v);
const middle = (sorted) => (sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2);

export function returnsOf(closes) {
  const r = new Float64Array(Math.max(0, closes.length - 1)).fill(NaN);
  for (let i = 1; i < closes.length; i++) if (closes[i] > 0 && closes[i - 1] > 0) r[i - 1] = Math.log(closes[i] / closes[i - 1]);
  return r;
}

export const calendarOf = (dates) => Float64Array.from(dates.slice(1), (d, i) => stepWeight(dates[i], d));

export function filterReturns(raw, masked, law, weights = null) {
  const own = [], r = weights ? raw.map((v, i) => v / Math.sqrt(weights[i])) : raw;
  for (let i = 0; i < r.length; i++) if (fin(r[i])) own.push(r[i]);
  if (own.length < BOOK_SIM.MIN_OWN) return null;
  const med = middle(own.slice().sort((a, b) => a - b)), dev = own.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
  const robust = Math.max(dev[Math.floor(dev.length / 2)] * 1.4826, dev[Math.min(dev.length - 1, Math.floor(dev.length * 0.9))] / 1.645 / 2);
  if (!(robust > 0)) return null;
  const cap = GARCH_WINSOR_K * robust, clip = (v) => Math.min(cap, Math.max(-cap, v - med));
  const shift = own.reduce((s, v) => s + clip(v), 0) / own.length, mean = med + shift;
  let kept = 0, sum = 0;
  for (let i = 0; i < r.length; i++) if (fin(r[i]) && !masked[i]) { const e = clip(r[i]) - shift; sum += e * e; kept++; }
  const alpha = law ? law.alpha : BOOK_SIM.PRIOR_ALPHA, beta = law ? law.beta : BOOK_SIM.PRIOR_BETA;
  const long = law ? law.omega / (1 - alpha - beta) : sum / kept, omega = long * (1 - alpha - beta);
  const z = new Float64Array(r.length).fill(NaN), level = new Float64Array(r.length);
  let s2 = long, zs = 0, zz = 0, nz = 0;
  for (let i = 0; i < r.length; i++) {
    level[i] = s2;
    const seen = fin(r[i]), hid = !seen || masked[i] === 1, e = seen ? clip(r[i]) - shift : 0;
    if (!hid) { z[i] = (r[i] - mean) / Math.sqrt(s2); zs += z[i]; zz += z[i] * z[i]; nz++; }
    s2 = omega + alpha * (hid ? s2 : e * e) + beta * s2;
  }
  const zm = zs / nz, sd = Math.sqrt(zz / nz - zm * zm);
  for (let i = 0; i < z.length; i++) if (fin(z[i])) z[i] = (z[i] - zm) / sd;
  return { z, level, next: s2, long, omega, alpha, beta, mean, cap, n: own.length, kept: nz };
}

const scramble = (i, seed) => { let h = Math.imul(i + 1, 0x9e3779b1) ^ seed; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0; };

export function fillDates(z, market, rho, seed) {
  const n = market.length, keep = Math.sqrt(Math.max(0, 1 - rho * rho)), out = new Float64Array(n), donors = [];
  if (z) for (let i = 0; i < n; i++) if (fin(z[i])) donors.push((z[i] - rho * market[i]) / keep);
  const own = donors.length >= BOOK_SIM.MIN_OWN;
  for (let i = 0; i < n; i++) {
    if (z && fin(z[i])) { out[i] = z[i]; continue; }
    const pick = scramble(i, seed);
    out[i] = rho * market[i] + keep * (own ? donors[pick % donors.length] : market[pick % n]);
  }
  let s = 0, q = 0;
  for (let i = 0; i < n; i++) { s += out[i]; q += out[i] * out[i]; }
  const mean = s / n, sd = Math.sqrt(q / n - mean * mean);
  for (let i = 0; i < n; i++) out[i] = (out[i] - mean) / sd;
  return out;
}

const correlation = (a, b) => {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < a.length; i++) if (fin(a[i]) && fin(b[i])) { n++; sa += a[i]; sb += b[i]; saa += a[i] * a[i]; sbb += b[i] * b[i]; sab += a[i] * b[i]; }
  const va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
  return n > 2 && va > 0 && vb > 0 ? { n, r: Math.max(-0.99, Math.min(0.99, (sab / n - sa * sb / n / n) / Math.sqrt(va * vb))), slope: (sab / n - sa * sb / n / n) / vb } : { n, r: 0, slope: 0 };
};

export function betaOf(r, m, window = 126) {
  const from = Math.max(0, r.length - window), c = correlation(r.subarray(from), m.subarray(from));
  return c.n >= 60 ? c.slope : null;
}

export function reportSizes(ev, long) {
  const sizes = ev.m.map((m) => Math.abs(Math.log(1 + m))).filter((m) => m > 0);
  if (!sizes.length) return ev.j ? { sizes: [ev.j], from: "implied" } : { sizes: [], from: "none" };
  const rms = Math.sqrt(sizes.reduce((s, m) => s + m * m, 0) / sizes.length), want = ev.j || Math.sqrt(Math.max(rms * rms - long, rms * rms / 4));
  return { sizes: sizes.map((m) => m * want / rms), from: ev.j ? "implied" : "past" };
}

function reportOf(model, days, long, now) {
  const ev = model.rec.ev;
  if (!ev || !ev.r || openUtcMs(ev.r) <= now) return null;
  const at = days.indexOf(ev.r);
  return at < 0 ? null : { at, ...reportSizes(ev, long) };
}

const EPS = 1e-12;

export function sinceClose(fit, { start, late, open, left, prior, elapsed, move }) {
  const { omega, alpha, beta } = fit, q = move === null || !(elapsed > EPS) ? null : move * move / elapsed;
  let s = start;
  for (let i = open ? 1 : 0; i < late; i++) s = omega + alpha * (q === null ? s : q) + beta * s;
  if (!open) return { s2: s, base: s, had: 0, blind: 0, whole: 1 };
  const whole = stepWeight(prior, open), gone = whole - left / MEAN_SESSION, seen = q === null ? s * gone : q * gone;
  return { s2: s + alpha * (seen - s * gone) / whole, base: s, had: q === null ? 0 : Math.sign(move) * Math.sqrt(seen), blind: q === null ? seen : 0, whole };
}

export const nextVariance = (a, first) => (a.whole === 1 && !a.today ? a.s2 : a.omega + a.alpha * (a.had * a.had + a.blind + a.s2 * first) / a.whole + a.beta * a.base);

export function openBook({ pack, positions, clock, prices = {}, measure = "history", horizon = BOOK_SIM.SESSIONS, seed = BOOK_SIM.SEED, sessions = BOOK_SIM.SESSIONS, nodes = null }) {
  const byName = new Map(pack.names.map((n) => [n.t, n])), marketRec = byName.get(pack.market) || null;
  const lone = marketRec && marketRec.ex.length ? marketRec.ex[marketRec.ex.length - 1] : null;
  const rate = lone ? -Math.log(lone[3]) / lone[1] : undefined;
  const held = [...new Set(positions.map((p) => p.t))].filter((t) => byName.has(t));
  const list = marketRec ? [pack.market, ...held.filter((t) => t !== pack.market)] : held;
  const open = clock.left > 0, next = open ? 1 : 0, days = [...(open ? [clock.day] : []), ...daysAhead(clock.day, sessions)], span = days.length;
  const time = marketClock(clock.day), ends = days.map((d) => time.of(d)), weights = ends.map((v, j) => (v - (j ? ends[j - 1] : time.at(clock.ms))) / MEAN_SESSION);
  const along = days.map((_, j) => (open ? Math.max(BOOK_SIM.NARROW, clock.left) + j : j + 1));
  const marketR = marketRec ? returnsOf(marketRec.c) : null, past = calendarOf(pack.dates);
  const n = Math.max(0, pack.dates.length - 1), notes = [];
  const quiet = new Uint8Array(n), base = marketR ? filterReturns(marketR, quiet, lawOf(marketRec), past) : null;
  const flat = new Float64Array(n), optioned = new Set(positions.filter((p) => p.legs.some((l) => l.y !== "S")).map((p) => p.t));
  const marketZ = base ? fillDates(base.z, flat, 0, 1) : flat.map((_, i) => normInv(((scramble(i, 7) >>> 0) + 0.5) / 4294967296));
  const names = list.map((t, i) => {
    const rec = byName.get(t), model = openName(rec, rate === undefined ? { now: clock.ms } : { rate, now: clock.ms }), r = returnsOf(rec.c), masked = new Uint8Array(n);
    if (rec.ev) for (const d of rec.ev.p) { const at = pack.dates.indexOf(d); if (at > 0) masked[at - 1] = 1; }
    const law = lawOf(rec), own = i === 0 && marketRec ? base : filterReturns(r, masked, law, past), at30 = model.nodes.length ? varianceLeft(model, rec.px, 0, 30 / 365) / (30 / 365) : null;
    const fit = own || { z: null, level: null, long: (at30 || 0.09) / YEAR_SESSIONS, alpha: BOOK_SIM.PRIOR_ALPHA, beta: BOOK_SIM.PRIOR_BETA, next: (at30 || 0.09) / YEAR_SESSIONS, n: 0 };
    const persist = fit.alpha + fit.beta, omega = fit.long * (1 - persist), start = law ? law.next : fit.next, late = sessionsBetween(rec.at, clock.day);
    const fromCloses = marketR && t !== pack.market ? betaOf(r, marketR) : null, stored = t === pack.market ? 1 : fin(rec.b) ? rec.b : fromCloses === null ? 1 : fromCloses;
    const tie = fit.z && base ? correlation(fit.z, marketZ) : null;
    const rho = t === pack.market ? 0 : tie && tie.n >= BOOK_SIM.MIN_OWN ? tie.r : base ? Math.max(-0.95, Math.min(0.95, stored * Math.sqrt(base.long / fit.long))) : 0;
    const z = i === 0 && marketRec ? marketZ : fillDates(fit.z, marketZ, rho, fnv1a32(t));
    const own_n = fit.z ? fit.n : 0, told = positions.some((p) => p.t === t);
    if (own_n < BOOK_SIM.MIN_RETURNS) notes.push({ t, code: "short", n: own_n });
    if (!law) notes.push({ t, code: "prior" });
    if (told && rec.s && pack.session && rec.s < pack.session) notes.push({ t, code: "old", day: rec.s });
    if (told && measure === "options" && !model.nodes.length) notes.push({ t, code: "law" });
    const report = reportOf(model, days, fit.long, clock.ms);
    if (report && !report.sizes.length) notes.push({ t, code: "report" });
    const dyn = rec.v ? { rho: rec.v[0], xi: rec.v[1] / Math.sqrt(YEAR_SESSIONS), phi: rec.v[2], psi: model.nodes.length ? skewAt(model, 30 / 365) : 0 } : null;
    if (!dyn && optioned.has(t)) notes.push({ t, code: "still" });
    const S0 = prices[t] > 0 ? prices[t] : rec.px, then = timeOf(model, clock.ms), jumped = !!rec.ev && !!rec.ev.r && rec.ev.r > rec.at && openUtcMs(rec.ev.r) <= clock.ms;
    const move = prices[t] > 0 && then > 0 && !jumped ? Math.log(S0 / rec.px) - model.carry(then) : null;
    const state = sinceClose({ omega, alpha: fit.alpha, beta: fit.beta }, { start, late, open: open ? clock.day : null, left: clock.left, prior: priorSession(clock.day), elapsed: model.units(then) / MEAN_SESSION, move });
    if (dyn && move !== null) model.lift = bounded((dyn.rho * dyn.xi / Math.sqrt(start) - dyn.psi) * move);
    return { t, model, rec, S0, z, level: fit.level, raw: r, tie: Math.max(0, Math.min(0.95, rho)), omega, alpha: fit.alpha, beta: fit.beta, long: fit.long, ...state, today: open, report, dyn };
  });
  for (const a of names) a.sd = sdAhead(a, measure, { open, weights, next, days, clock });
  names.forEach((a) => { a.b = betaOn(a, names[0], marketRec !== null); });
  const index = new Map(names.map((m, i) => [m.t, i])), idle = [], live = [];
  positions.forEach((p, i) => {
    const m = index.has(p.t) ? names[index.get(p.t)] : null, gone = p.legs.filter((l) => l.y !== "S" && closeUtcMs(l.x) <= clock.ms), legs = p.legs.filter((l) => !gone.includes(l));
    const at = m ? gone.map((l) => settledAt(pack, m, l)) : [], whole = at.every((S) => S !== null);
    if (!m) idle.push({ i, code: "card" });
    else if (!legs.length && !whole) idle.push({ i, code: "expired" });
    else if (!m.model.nodes.length && legs.some((l) => l.y !== "S")) idle.push({ i, code: "vol" });
    else live.push({ i, name: index.get(p.t), n: p.n, legs, pos: p, whole, ended: gone.map((l, k) => ({ ...l, S: at[k] })), cash: gone.reduce((s, l, k) => s + (at[k] === null ? 0 : p.n * l.q * multOf(l) * exercisePays(l, at[k])), 0) });
  });
  const wanted = new Set(nodes || (list.length > BOOK_SIM.WIDE ? BOOK_SIM.NODES.filter((j) => j <= sessions).map((j) => j - 1 + next) : days.map((_, j) => j)));
  for (const p of live) for (const l of p.legs) if (l.y !== "S") { const j = days.indexOf(l.x); if (j >= 0) wanted.add(j); }
  for (const m of names) if (m.report) wanted.add(m.report.at);
  const until = live.every((p) => p.legs.every((l) => l.y !== "S")) ? days.indexOf(live.flatMap((p) => p.legs.map((l) => l.x)).sort().pop()) : -1, H = Math.min(Math.min(horizon, sessions) - 1 + next, until >= 0 ? until : Infinity);
  for (const j of [0, next, H, span - 1]) wanted.add(j);
  const at = [...wanted].filter((j) => j >= 0 && j < span).sort((a, b) => a - b);
  const value0 = live.map((p) => { const m = names[p.name]; return p.cash + positionValue(m.model, { n: p.n, legs: p.legs }, m.S0, timeOf(m.model, clock.ms)); });
  return { pack, names, positions, live, idle, notes, days, along, weights, past, next, clock, measure, seed, rows: n, at, horizon: H, market: marketRec ? 0 : -1, value0, total0: value0.reduce((s, v) => s + v, 0), laws: new Map() };
}

const priorSession = (day) => { let d = day; do d = shiftBack(d); while (sessionsBetween(shiftBack(d), d) === 0); return d; };
const shiftBack = (day) => new Date(Date.parse(day + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);

function settledAt(pack, m, leg) {
  const i = pack.dates.indexOf(leg.x), close = i < 0 ? null : m.rec.c[i];
  return close > 0 ? close : leg.x > m.rec.at ? m.S0 : null;
}

function sdAhead(a, measure, { open, weights, next, days, clock }) {
  const own = Math.sqrt(nextVariance(a, weights[0]) * weights[next]);
  if (measure !== "options" || !a.model.nodes.length) return own;
  const { ev } = a.model, from = timeOf(a.model, open ? closeUtcMs(clock.day) : clock.ms), to = timeOf(a.model, closeUtcMs(days[next])), K = a.S0 * Math.exp(a.model.carry(to) - a.model.carry(Math.max(0, from)));
  a.model.ev = null;
  const w = varianceBetween(a.model, K, from, to);
  a.model.ev = ev;
  return Math.sqrt(w);
}

const betaOn = (a, m, hasMarket) => (!hasMarket ? 1 : a === m ? 1 : correlation(a.z, m.z).r * a.sd / m.sd);
export const slopeOn = (a, d) => (a === d ? 1 : correlation(a.z, d.z).r * a.sd / d.sd);

const lawOf = (rec) => (rec.g ? { omega: rec.g[0], alpha: rec.g[1], beta: rec.g[2], next: rec.g[3] } : null);

const REACH = 9, FINE = 1024, SPAN = 12;
const tables = { normal: null, power: null };
function normalTable() {
  if (tables.normal) return tables.normal;
  const out = new Float64Array(2 * REACH * FINE + 3);
  for (let i = 0; i < out.length; i++) out[i] = normCdf(i / FINE - REACH);
  return (tables.normal = out);
}
function powerTable() {
  if (tables.power) return tables.power;
  const out = new Float64Array(2 * SPAN * FINE + 1);
  for (let i = 0; i < out.length; i++) out[i] = Math.exp(i / FINE - SPAN);
  return (tables.power = out);
}

export function expInto(out, x, m, by) {
  const T = powerTable();
  let sum = 0;
  for (let p = 0; p < m; p++) {
    const v = x[p] * by, u = v > SPAN - 1 ? SPAN - 1 : v < 1 - SPAN ? 1 - SPAN : v, i = Math.round((u + SPAN) * FINE), r = u - (i / FINE - SPAN);
    const e = T[i] * (1 + r * (1 + r * (0.5 + r / 6)));
    out[p] = e; sum += e;
  }
  return sum;
}

export const streamOf = (...parts) => xoshiro128ss(parts.join("|"));

export function advance(s, z, date, m, a, weight, today) {
  const { x, s2, r } = s, { omega, alpha, beta } = a, calm = BOOK_SIM.CALM * a.long, root = Math.sqrt(weight);
  if (today) {
    const { had, blind, whole } = a, rest = omega + beta * a.base;
    for (let p = 0; p < m; p++) {
      const by = Math.sqrt(s2[p]) * root * z[date[p]], day = had + by, w = rest + alpha * (day * day + blind) / whole;
      r[p] = by; x[p] += by; s2[p] = w < calm ? w : calm;
    }
    return;
  }
  for (let p = 0; p < m; p++) {
    const h = s2[p], e = z[date[p]], by = Math.sqrt(h) * root * e, w = omega + alpha * h * e * e + beta * h;
    r[p] = by; x[p] += by; s2[p] = w < calm ? w : calm;
  }
}

function bend(s, z, date, m, a, weight, own, both, normals) {
  const { v, r, kick } = s, { rho, xi, phi, psi } = a.dyn, root = Math.sqrt(weight), lean = rho * xi * root, rest = xi * Math.sqrt(1 - rho * rho) * root;
  const common = rest * Math.sqrt(BOOK_SIM.TOGETHER), lone = rest * Math.sqrt(1 - BOOK_SIM.TOGETHER), keep = Math.max(0, phi) ** weight, lo = BOOK_VALUE.SHOCK_MIN, hi = BOOK_VALUE.SHOCK_MAX;
  for (let p = 0; p < m; p++) {
    const i = p + own.shift < m ? p + own.shift : p + own.shift - m, j = p + both.shift < m ? p + both.shift : p + both.shift - m;
    const k = lean * z[date[p]] + common * normals[both.order[j]] + lone * normals[own.order[i]], u = keep * v[p] + k - psi * r[p];
    kick[p] = k; v[p] = u < lo ? lo : u > hi ? hi : u;
  }
}

export function addOption(out, m, eS, lx, ev, back, k, bare = null, extra = null) {
  const T = normalTable(), { A, B, w, D, g, nu0, put } = k, top = 2 * REACH * FINE, per = 1 / nu0, split = bare !== null;
  let plain = 0, over = 0;
  for (let p = 0; p < m; p++) {
    const nu = nu0 * ev[p], em = eS[p] * B, u = ((lx[p] + A) * per * back[p] + 0.5 * nu + REACH) * FINE, q = u - nu * FINE;
    let n1, n2;
    if (u <= 0) n1 = 0; else if (u >= top) n1 = 1; else { const i = u | 0; n1 = T[i] + (u - i) * (T[i + 1] - T[i]); }
    if (q <= 0) n2 = 0; else if (q >= top) n2 = 1; else { const i = q | 0; n2 = T[i] + (q - i) * (T[i + 1] - T[i]); }
    const c = em * n1 - n2, x = em * g - 1, v = D * (put ? c - em + 1 : c), pays = put ? (x < 0 ? -x : 0) : x > 0 ? x : 0;
    if (split) { const more = v > pays ? v - pays : 0; bare[p] = pays; extra[p] = more; plain += pays; over += more; } else out[p] += w * (v > pays ? v : pays);
  }
  if (!split) return null;
  const [lo, hi] = BOOK_SIM.LEAN, by = over > 0 ? Math.min(hi, Math.max(lo, (k.goal * m - plain) / over)) : 1;
  for (let p = 0; p < m; p++) out[p] += w * (bare[p] + by * extra[p]);
  return (plain + over) / m;
}

function addPayoff(out, m, eS, S0, K, w, put) {
  for (let p = 0; p < m; p++) { const x = eS[p] * S0 - K; out[p] += w * (put ? (x < 0 ? -x : 0) : x > 0 ? x : 0); }
}

function addShares(out, m, eS, w) { for (let p = 0; p < m; p++) out[p] += w * eS[p]; }

const lawPoint = (model, F, x, from, to, h) => {
  const w = varianceLeft(model, F * Math.exp(x), from, to), root = Math.sqrt(w), d = -x / root - root / 2;
  const slope = (varianceLeft(model, F * Math.exp(x + h), from, to) - varianceLeft(model, F * Math.exp(x - h), from, to)) / (2 * h);
  return Math.min(1, Math.max(0, normCdf(-d) + normPdf(d) * slope / (2 * root)));
};
const stepOf = (s) => 1e-4 * Math.max(s, 0.01);
const forwardFrom = (model, S, from, to) => S * Math.exp(model.carry(to) - model.carry(Math.max(0, from)));

export function impliedBelow(model, S, from, to, K) {
  if (!(K > 0)) return 0;
  if (K === Infinity) return 1;
  const F = forwardFrom(model, S, from, to);
  return lawPoint(model, F, Math.log(K / F), from, to, stepOf(Math.sqrt(varianceLeft(model, F, from, to))));
}

export function impliedLaw(model, S, from, to) {
  const F = forwardFrom(model, S, from, to), s = Math.sqrt(Math.max(varianceLeft(model, F, from, to), 1e-10)), n = BOOK_SIM.LAW_POINTS, h = stepOf(s);
  const y = new Float64Array(n), k = new Float64Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) {
    const x = (2 * i / (n - 1) - 1) * BOOK_SIM.LAW_WIDE * s;
    top = Math.max(top, lawPoint(model, F, x, from, to, h));
    k[i] = x; y[i] = top <= 0 ? -40 : top >= 1 ? 40 : normInv(top);
  }
  for (let i = 1; i < n; i++) if (!(y[i] > y[i - 1])) y[i] = y[i - 1] + 1e-9;
  return { y, k };
}

function mapToLaw(x, m, law, shift, scratch) {
  const { counts, edge, probit } = scratch, E = counts.length;
  let lo = Infinity, hi = -Infinity;
  for (let p = 0; p < m; p++) { const v = x[p]; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > lo)) { for (let p = 0; p < m; p++) x[p] = shift; return; }
  const per = E / (hi - lo) * (1 - 1e-12);
  counts.fill(0);
  for (let p = 0; p < m; p++) counts[(x[p] - lo) * per | 0]++;
  const { y, k } = law, last = y.length - 1;
  let c = 0, g = 0;
  for (let b = 0; b <= E; b++) {
    const want = probit[c];
    while (g < last - 1 && y[g + 1] < want) g++;
    const f = (want - y[g]) / (y[g + 1] - y[g]);
    edge[b] = k[g] + Math.min(1.5, Math.max(-0.5, f)) * (k[g + 1] - k[g]);
    if (b < E) c += counts[b];
  }
  for (let p = 0; p < m; p++) { const u = (x[p] - lo) * per, b = u | 0; x[p] = shift + edge[b] + (u - b) * (edge[b + 1] - edge[b]); }
}

const probits = (m) => { const out = new Float64Array(m + 1); for (let c = 1; c < m; c++) out[c] = normInv(c / m); out[0] = normInv(0.25 / m); out[m] = -out[0]; return out; };

function shuffles(rng, m, n) {
  return Array.from({ length: n }, () => {
    const a = new Uint16Array(m);
    for (let i = 0; i < m; i++) a[i] = i;
    for (let i = m - 1; i > 0; i--) { const j = Math.floor(rng.uniform() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  });
}

function legConstants(book) {
  const fair = book.measure === "options", read = fair ? varianceBetween : varianceLeft;
  return book.live.map((p) => {
    const m = book.names[p.name], now = Math.max(0, timeOf(m.model, book.clock.ms)), marks = p.legs.map((l) => legAt(m.model, l, now));
    return book.at.map((j) => {
      const t = timeOf(m.model, closeUtcMs(book.days[j])), grown = Math.exp(m.model.interest(t) - m.model.interest(now));
      return p.legs.map((l, i) => {
        const c = legAt(m.model, l, t, read), w = p.n * l.q * multOf(l);
        if (c.stock) return { kind: 0, w: w * c.grow * m.S0 };
        if (c.done) return { kind: book.days[j] === l.x ? 1 : 2, w, K: l.k, put: l.y === "P" };
        const G = m.S0 * c.G / l.k;
        return { kind: 3, A: Math.log(G), B: G, w: w * l.k, D: c.D, g: 1 / c.G, nu0: Math.max(c.sigma, 1e-6) * Math.sqrt(c.tau), put: l.y === "P", fade: c.fade, goal: fair ? priceAt(marks[i], l, m.S0) * grown / l.k : null, still: onFloor(marks[i], l, m.S0) };
      });
    });
  });
}

export function makeRun(book, { paths = BOOK_SIM.PATHS, chunk = BOOK_SIM.CHUNK, parts = true, rows = null } = {}) {
  const m = chunk, n = book.names.length, J = book.days.length, N = book.rows, K = book.at.length, fair = book.measure === "options";
  const chunks = Math.max(1, Math.ceil(paths / m)), size = chunks * m, perms = shuffles(streamOf(book.seed, "orders"), m, 48), normals = new Float64Array(m);
  for (let i = 0; i < m; i++) normals[i] = normInv((i + 0.5) / m);
  const past = streamOf(book.seed, "dates"), mood = streamOf(book.seed, "volatility"), own = book.names.map((a) => streamOf(book.seed, "name", a.t)), sameDay = new Map();
  for (const a of book.names) if (a.report && !sameDay.has(a.report.at)) sameDay.set(a.report.at, streamOf(book.seed, "reports", book.days[a.report.at]));
  const pick = (rng) => ({ order: perms[Math.floor(rng.uniform() * perms.length)], shift: Math.floor(rng.uniform() * m) });
  const zs = book.names.map((a) => (rows ? Float64Array.from(rows, (h) => a.z[h]) : a.z));
  const total = Array.from({ length: K }, () => new Float64Array(size)), H = book.at.indexOf(book.horizon), one = book.at.indexOf(book.next);
  const posH = parts ? book.live.map(() => new Float64Array(size)) : [], split = parts && book.market >= 0 ? { market: new Float64Array(size), vol: new Float64Array(size), report: new Float64Array(size), own: book.names.map(() => null) } : null;
  if (split) for (const p of book.live) if (!split.own[p.name]) split.own[p.name] = new Float64Array(size);
  const room = (k) => Object.fromEntries(k.map((name) => [name, new Float64Array(m)]));
  const state = book.names.map(() => room(["x", "s2", "v", "lx", "eS", "ev", "back", "r", "kick", "one", "turn", "jump"])), date = new Int32Array(m), tmp = new Float64Array(m), ones = new Float64Array(m).fill(1);
  const work = room(["a", "aS", "b", "bS", "v", "ev", "back", "was", "bare", "extra", "faded", "fadedBack"]);
  const ends = book.live.map((p) => { const first = p.legs.filter((l) => l.y !== "S").map((l) => l.x).sort()[0]; return first ? book.at.indexOf(book.days.indexOf(first)) : -1; });
  const wins = book.live.map(() => 0), basis = book.live.map((p, k) => { const c = costOf(p.pos); return c === null || !p.whole ? book.value0[k] : c; });
  const settled = book.live.map(() => null), consts = legConstants(book), { laws } = book, raw = book.live.map((p) => book.at.map(() => p.legs.map(() => 0)));
  const from = book.names.map((a) => Math.max(0, timeOf(a.model, book.clock.ms))), at = (a, j) => timeOf(a.model, closeUtcMs(book.days[j])), drift = book.names.map((a, i) => book.days.map((_, j) => a.model.carry(at(a, j)) - a.model.carry(from[i])));
  const scratch = { counts: new Int32Array(BOOK_SIM.EDGES), edge: new Float64Array(BOOK_SIM.EDGES + 1), probit: probits(m) };
  const byName = book.names.map((_, i) => book.live.map((p, k) => (p.name === i ? k : -1)).filter((k) => k >= 0)), optioned = byName.map((list) => list.some((k) => book.live[k].legs.some((l) => l.y !== "S")));
  const law = (i, j) => { const key = i * 1000 + j, a = book.names[i]; if (!laws.has(key)) laws.set(key, a.model.nodes.length ? impliedLaw(a.model, a.S0, from[i], at(a, j)) : null); return laws.get(key); };
  const flat = { v: null, even: 1, ev: ones, back: ones };
  let done = 0, last = { v: null, fade: -1 };

  function valuesInto(out, i, node, eS, lx, vol, k, tally) {
    consts[k][node].forEach((c, l) => {
      if (c.kind === 0) addShares(out, m, eS, c.w);
      else if (c.kind === 1) addPayoff(out, m, eS, book.names[i].S0, c.K, c.w, c.put);
      else if (c.kind === 3) {
        let { ev, back } = vol;
        if (c.fade < 1 && vol.v) {
          if (last.v !== vol.v || last.fade !== c.fade) { const by = vol.even ** c.fade; expInto(work.faded, vol.v, m, c.fade); for (let p = 0; p < m; p++) { const f = work.faded[p] * by; work.faded[p] = f; work.fadedBack[p] = 1 / f; } last = { v: vol.v, fade: c.fade }; }
          ev = work.faded; back = work.fadedBack;
        }
        const mean = addOption(out, m, eS, lx, ev, back, c, tally && c.goal !== null ? work.bare : null, work.extra);
        if (mean !== null) raw[k][node][l] += mean / chunks;
      }
    });
  }

  function evened(v, ev, back) {
    const even = m / expInto(ev, v, m, 1);
    for (let p = 0; p < m; p++) { ev[p] *= even; back[p] = 1 / ev[p]; }
    last = { v: null, fade: -1 };
    return { v, even, ev, back };
  }

  function lone(i, off) {
    const a = book.names[i], s = state[i], mk = state[book.market], d = drift[i][book.next] - (book.next ? drift[i][0] : 0), { a: x, aS: eS, was } = work;
    if (!byName[i].length) return;
    const value = (k, vol, to) => { to.fill(0); valuesInto(to, i, one, eS, x, vol, k, false); }, jumps = a.report && a.report.at === book.next && a.report.sizes.length;
    const lay = (f) => { for (let p = 0; p < m; p++) { x[p] = d + f(p); eS[p] = Math.exp(x[p]); } };
    for (const k of byName[i]) {
      lay(() => 0); value(k, flat, was);
      lay((p) => a.b * mk.one[p]); value(k, flat, tmp);
      for (let p = 0; p < m; p++) { split.market[off + p] += tmp[p] - was[p]; was[p] = tmp[p]; }
      lay((p) => s.one[p]); value(k, flat, tmp);
      for (let p = 0; p < m; p++) { split.own[i][off + p] += tmp[p] - was[p]; was[p] = tmp[p]; }
      if (jumps) { lay((p) => s.one[p] + s.jump[p]); value(k, flat, tmp); for (let p = 0; p < m; p++) { split.report[off + p] += tmp[p] - was[p]; was[p] = tmp[p]; } }
      if (!a.dyn || !optioned[i]) continue;
      value(k, evened(s.turn, work.ev, work.back), tmp);
      for (let p = 0; p < m; p++) split.vol[off + p] += tmp[p] - was[p];
    }
  }

  function reports(j) {
    const lead = sameDay.has(j) ? pick(sameDay.get(j)) : null;
    if (!lead) return;
    book.names.forEach((a, i) => {
      if (!a.report || a.report.at !== j || !a.report.sizes.length) return;
      const { sizes } = a.report, which = pick(own[i]), sign = pick(own[i]), rest = Math.sqrt(1 - a.tie * a.tie), { x, jump } = state[i];
      for (let p = 0; p < m; p++) {
        const lean = a.tie * normals[lead.order[(p + lead.shift) % m]] + rest * normals[sign.order[(p + sign.shift) % m]], by = sizes[Math.min(sizes.length - 1, Math.floor((which.order[(p + which.shift) % m] + 0.5) / m * sizes.length))];
        jump[p] = lean < 0 ? -by : by; x[p] += jump[p];
      }
    });
  }

  function step() {
    if (done >= size) return false;
    const off = done, first = perms[Math.floor(past.uniform() * perms.length)];
    for (let p = 0; p < m; p++) date[p] = Math.min(N - 1, Math.floor((first[p] + past.uniform()) / m * N));
    book.names.forEach((a, i) => { const s = state[i]; s.x.fill(0); s.s2.fill(a.s2); s.v.fill(0); s.jump.fill(0); });
    settled.forEach((s) => s && s.fill(0));
    for (let j = 0, node = 0; j < J; j++) {
      if (j > 0) for (let p = 0; p < m; p++) date[p] = past.uniform() * BOOK_SIM.BLOCK < 1 ? Math.min(N - 1, Math.floor(past.uniform() * N)) : (date[p] + 1) % N;
      const both = pick(mood), today = book.next === 1 && j === 0, w = book.weights[j];
      for (let i = 0; i < n; i++) {
        const a = book.names[i], s = state[i], mine = pick(own[i]);
        advance(s, zs[i], date, m, a, w, today);
        const bent = a.dyn && optioned[i];
        if (bent) bend(s, zs[i], date, m, a, w, mine, both, normals);
        if (split && j === book.next) for (let p = 0; p < m; p++) { const r = a.sd * zs[i][date[p]]; s.one[p] = r; s.turn[p] = bent ? bounded(s.kick[p] - a.dyn.psi * r) : 0; }
      }
      reports(j);
      if (book.at[node] !== j) continue;
      const sumTo = total[node];
      for (let p = 0; p < m; p++) sumTo[off + p] = -book.total0;
      for (let i = 0; i < n; i++) {
        if (!byName[i].length) continue;
        const { x, lx, eS, v, ev, back } = state[i], implied = fair ? law(i, j) : null;
        lx.set(x);
        if (implied) mapToLaw(lx, m, implied, 0, scratch);
        const lift = Math.exp(drift[i][j]) * m / expInto(eS, lx, m, 1), add = Math.log(lift);
        for (let p = 0; p < m; p++) { eS[p] *= lift; lx[p] += add; }
        const vol = book.names[i].dyn && optioned[i] ? evened(v, ev, back) : flat;
        if (vol === flat) { ev.fill(1); back.fill(1); }
        for (const k of byName[i]) {
          const { cash } = book.live[k];
          tmp.fill(cash); valuesInto(tmp, i, node, eS, lx, vol, k, true);
          if (settled[k]) for (let p = 0; p < m; p++) tmp[p] += settled[k][p];
          for (let p = 0; p < m; p++) sumTo[off + p] += tmp[p];
          if (ends[k] === node) { let c = 0; for (let p = 0; p < m; p++) if (tmp[p] > basis[k]) c++; wins[k] += c; }
          if (parts && node === H) { const v0 = book.value0[k], to = posH[k]; for (let p = 0; p < m; p++) to[off + p] = tmp[p] - v0; }
          for (const c of consts[k][node]) if (c.kind === 1) { if (!settled[k]) settled[k] = new Float64Array(m); addPayoff(settled[k], m, eS, book.names[i].S0, c.K, c.w, c.put); }
        }
      }
      if (split && node === one) for (let i = 0; i < n; i++) lone(i, off);
      node++;
    }
    done += m;
    return done < size;
  }

  return { step, size, chunks, get done() { return done; }, book, total, posH, split, horizonNode: H, ends, wins, basis, state, raw, consts };
}
