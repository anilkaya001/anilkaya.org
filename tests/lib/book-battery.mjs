import { fitGarch } from "../../shared/flows-garch.js";
import { black76, normCdf, normInv } from "../../shared/flows-quant-bs.js";
import { riskNeutralCdf } from "../../shared/flows-quant-density.js";
import { closeUtcMs } from "../../shared/flows-quant-time.js";
import { xoshiro128ss } from "../../shared/flows-rng.js";
import { AT, MEAN, against, flatLaw, garchPath, gaussPool, onCalendar, option, packOf, recordOf, sessionsTo, shares, shuffled, standard, surface, tied, weightsAfter } from "./book-world.mjs";

const near = (a, b, rel, abs = 0) => Math.abs(a - b) <= Math.max(abs, rel * Math.abs(b));
const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const total = (v) => v.reduce((s, x) => s + x, 0);
const corrOf = (a, b) => { const ma = mean(a), mb = mean(b); return mean(a.map((v, i) => (v - ma) * (b[i] - mb))) / Math.sqrt(variance(a) * variance(b)); };
const variance = (v) => { const m = mean(v); return v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length; };

class Ledger {
  constructor() { this.bad = []; this.n = 0; }
  hold(ok, what) { this.n++; if (!ok) this.bad.push(what); }
}

const runAll = (M, args, paths = 20000) => { const book = M.openBook({ clock: M.clockOfClose(AT), ...args }), run = M.makeRun(book, { paths }); while (run.step()); return { book, run }; };

export function kernels(M) {
  const L = new Ledger(), rng = xoshiro128ss("kernel"), n = 4000, out = new Float64Array(n), eS = new Float64Array(n), lx = new Float64Array(n), ev = new Float64Array(n), back = new Float64Array(n);
  let worst = 0;
  for (let round = 0; round < 40; round++) {
    const S = 5 + 1400 * rng.uniform(), K = S * Math.exp(0.6 * (rng.uniform() - 0.5)), sigma = 0.08 + 1.4 * rng.uniform(), tau = 0.0005 + 1.2 * rng.uniform(), G = Math.exp(0.05 * (rng.uniform() - 0.5)), D = Math.exp(-0.05 * tau), put = round % 2 === 1;
    for (let p = 0; p < n; p++) { lx[p] = 0.9 * (rng.uniform() - 0.5); eS[p] = Math.exp(lx[p]); ev[p] = 0.5 + 1.5 * rng.uniform(); back[p] = 1 / ev[p]; out[p] = 0; }
    M.addOption(out, n, eS, lx, ev, back, { A: Math.log(S * G / K), B: S * G / K, w: K, D, g: 1 / G, nu0: sigma * Math.sqrt(tau), put });
    for (let p = 0; p < n; p += 37) worst = Math.max(worst, Math.abs(out[p] - Math.max(put ? K - S * eS[p] : S * eS[p] - K, black76(S * eS[p] * G, D, K, sigma * ev[p], tau, put ? "P" : "C"))) / S);
  }
  L.hold(worst < 1e-6, `the path kernel is the site's own Black-76 over what exercising pays, to ${worst}`);
  const x = Float64Array.from({ length: n }, () => 6 * (rng.uniform() - 0.5)), e = new Float64Array(n);
  M.expInto(e, x, n, 1);
  L.hold(x.every((v, i) => near(e[i], Math.exp(v), 1e-13)), "the exponential table is exact");
  return L;
}

export function filters(M) {
  const L = new Ledger(), rng = xoshiro128ss("filter"), dates = sessionsTo(AT, 252);
  for (let round = 0; round < 3; round++) {
    const { r } = garchPath(rng, 251, { long: 0.0004 * (1 + round), alpha: 0.09, beta: 0.86, z: () => normInv(rng.uniform()) });
    const c = [100];
    for (const v of r) c.push(c[c.length - 1] * Math.exp(v));
    const mask = [dates[40], dates[103], dates[251]], fit = fitGarch(c, dates, { mask }), masked = new Uint8Array(251);
    for (const d of mask) masked[dates.indexOf(d) - 1] = 1;
    const own = M.filterReturns(M.returnsOf(c), masked, { omega: fit.omega / 1e4, alpha: fit.alpha, beta: fit.beta });
    L.hold(near(own.next, fit.sigma2Next, 3e-3), `the filter ends where the site's fit ends: ${own.next} and ${fit.sigma2Next}`);
    const z = Array.from(own.z).filter(Number.isFinite);
    L.hold(z.length === 248 && Number.isNaN(own.z[39]) && near(mean(z), 0, 0, 1e-12) && near(variance(z), 1, 1e-12), "a report day is left out and the rest are standard");
  }
  const plain = garchPath(rng, 251, { long: 0.0005, alpha: 0.08, beta: 0.88, z: () => normInv(rng.uniform()) }).r, none = new Uint8Array(251), law = { omega: 0.00002, alpha: 0.08, beta: 0.88 };
  const bare = M.filterReturns(Float64Array.from(plain), none, law), dated = M.filterReturns(Float64Array.from(onCalendar(plain)), none, law, M.calendarOf(dates));
  L.hold(near(dated.next, bare.next, 1e-9) && dated.z.every((v, i) => near(v, bare.z[i], 1e-9, 1e-9)), "a return over a weekend is read by its own share of time");
  const pool = gaussPool(250, 5), gappy = Float64Array.from(tied(pool, 0.6, 6)), hole = gappy.slice();
  for (let i = 0; i < 160; i++) hole[i] = NaN;
  const full = M.fillDates(hole, Float64Array.from(pool), 0.6, 3), late = Array.from(full).slice(0, 160), tie = late.reduce((s, v, i) => s + v * pool[i], 0) / 160;
  L.hold(tie > 0.42 && tie < 0.78 && near(variance(Array.from(full)), 1, 1e-9), `a day a name did not trade follows the market by its own tie: ${tie}`);
  L.hold(M.filterReturns(new Float64Array(20).fill(0.01), new Uint8Array(20), null) === null, "twenty days are no history");
  return L;
}

const mirrored = (z) => [...z, ...z.map((v) => -v)];
const interestTo = (M, book, sessions) => Math.exp(M.BOOK_VALUE.RATE * M.timeOf(book.names[0].model, closeUtcMs(book.days[sessions - 1])));

export function closedForms(M) {
  const L = new Ledger(), H = 10, Z = 4.2;
  const pool = mirrored(gaussPool(3000, 1)), sigma = 0.018, one = packOf([recordOf({ t: "SYB100", px: 412.3, r: pool.map((v) => sigma * v), g: flatLaw(sigma) })]);
  const { run, book } = runAll(M, { pack: one, positions: [shares("SYB100", 100)], horizon: H }, 40000), sorted = run.total[run.horizonNode].slice().sort(), days = total(weightsAfter(AT, H)), s = sigma * Math.sqrt(days), grown = interestTo(M, book, H);
  for (const q of [0.05, 0.25, 0.5, 0.75, 0.95]) {
    const want = 41230 * (grown * Math.exp(s * normInv(q) - s * s / 2) - 1), slope = 41230 * s / Math.exp(-(normInv(q) ** 2) / 2) * Math.sqrt(2 * Math.PI), se = slope * Math.sqrt(q * (1 - q) / sorted.length);
    L.hold(Math.abs(M.quantile(sorted, q) - want) < Z * se + 0.01 * 41230 * s, `one Gaussian stock, quantile ${q}: ${M.quantile(sorted, q)} not ${want}`);
  }
  L.hold(near(variance(Array.from(sorted)), 41230 ** 2 * (Math.exp(s * s) - 1), 0.04), "and its variance");
  L.hold(near(mean(Array.from(sorted)), 41230 * (grown - 1), 1e-9), `a price alone has no drift beyond the forward: ${mean(Array.from(sorted))}`);
  L.hold(near(M.chanceOf(sorted, 0).below, normCdf(s / 2 - Math.log(grown) / s), 0, 0.012), "the chance of a loss");
  const rho = 0.7, half = pool.slice(0, 3000), zb = mirrored(tied(half, rho, 2)), sb = 0.024, two = packOf([recordOf({ t: "SYB100", px: 412.3, r: pool.map((v) => sigma * v), g: flatLaw(sigma) }), recordOf({ t: "SYB200", px: 61.35, r: zb.map((v) => sb * v), g: flatLaw(sb), b: rho * sb / sigma })]);
  for (const [a, b] of [[100, 600], [100, -600]]) {
    const pair = runAll(M, { pack: two, positions: [shares("SYB100", a), shares("SYB200", b)], horizon: H }, 40000).run, A = a * 412.3, B = b * 61.35;
    const want = A * A * (Math.exp(sigma * sigma * days) - 1) + B * B * (Math.exp(sb * sb * days) - 1) + 2 * A * B * (Math.exp(rho * sigma * sb * days) - 1), got = variance(Array.from(pair.total[pair.horizonNode]));
    L.hold(near(got, want, 0.05), `two names moving together, ${a} and ${b}: variance ${got} not ${want}`);
  }
  L.hold(book.notes.length === 0, `nothing to note: ${JSON.stringify(book.notes)}`);
  const again = runAll(M, { pack: one, positions: [shares("SYB100", 100)], horizon: H }, 4000).run, first = M.makeRun(M.openBook({ clock: M.clockOfClose(AT), pack: one, positions: [shares("SYB100", 100)], horizon: H }), { paths: 2000 });
  first.step();
  L.hold(again.total[3].slice(0, 2000).every((v, i) => v === first.total[3][i]), "the same seed gives the same paths, and more paths keep the first");
  L.hold(!again.total[3].slice(2000).every((v, i) => v === first.total[3][i]), "and the later ones are new");
  const flip = Array.from({ length: 1000 }, (_, i) => (i % 2 ? -1 : 1)), turn = runAll(M, { pack: packOf([recordOf({ t: "SYB100", px: 412.3, r: flip.map((v) => 0.001 * v), g: flatLaw(0.001) })]), positions: [shares("SYB100", 100)], horizon: H }, 40000).run;
  const step = weightsAfter(AT, H).map(Math.sqrt);
  let kept = 0;
  for (let i = 0; i < H; i++) for (let j = 0; j < H; j++) kept += step[i] * step[j] * (-0.8) ** Math.abs(i - j);
  L.hold(near(variance(Array.from(turn.total[turn.horizonNode])) / (41.23 ** 2), kept, 0.05), `days are drawn in runs of five: ${variance(Array.from(turn.total[turn.horizonNode])) / 41.23 ** 2} not ${kept}`);
  const dates = sessionsTo(AT, 501), hit = [dates[100], dates[300], dates[499]], wild = gaussPool(500, 31).map((v, i) => 0.01 * (hit.includes(dates[i + 1]) ? 14 : v)), told = M.openBook({ clock: M.clockOfClose(AT), positions: [shares("SYB200", 1)], pack: packOf([recordOf({ t: "SYB100", px: 100.5, r: gaussPool(500, 30).map((v) => 0.01 * v), g: flatLaw(0.01) }), recordOf({ t: "SYB200", px: 100.5, r: wild, g: flatLaw(0.01), b: 1, ev: { d: null, w: null, s: null, r: null, ok: false, j: null, m: [0.14], p: hit } })]) });
  L.hold(Math.max(...Array.from(told.names[1].z).map(Math.abs)) < 5, "a past report's own move is not drawn on an ordinary day");
  const gone = runAll(M, { pack: optionWorld(), positions: [option("SYB200", 3, "C", 138, "2026-12-24", 2)], horizon: 21 }, 2000), node = gone.book.at.indexOf(gone.book.days.indexOf("2026-12-24"));
  L.hold(gone.run.total[node].every((v, i) => v === gone.run.total[gone.book.at.length - 1][i]), "after its expiry a leg is cash");
  const noon = M.clockAt(Date.parse("2026-12-21T17:45:00Z")), live = runAll(M, { pack: one, positions: [shares("SYB100", 100)], horizon: H, clock: noon }, 20000), unit = (41230 * sigma) ** 2;
  L.hold(live.book.days[0] === "2026-12-21" && live.book.next === 1 && live.book.days[live.book.horizon] === "2027-01-06" && live.book.along[0] === 0.5, "the rest of today is a day of its own, and the horizon counts whole sessions after it");
  L.hold(near(variance(Array.from(live.run.total[0])) / unit, 0.5 / MEAN, 0.06) && near(variance(Array.from(live.run.total[1])) / unit, 1.5 / MEAN, 0.06), `half of today, then a session: ${variance(Array.from(live.run.total[0])) / unit} and ${variance(Array.from(live.run.total[1])) / unit}`);
  return L;
}

const optionWorld = (extra = {}) => {
  const pool = gaussPool(500, 3), zb = tied(pool, 0.6, 4);
  return packOf([
    recordOf({ t: "SYB100", px: 731.6, r: pool.map((v) => 0.009 * v), g: flatLaw(0.009), ex: surface(731.6, 0.16, { skew: -0.6 }), v: [-0.8, 1.4, 0.9, 0.16], ...extra.market }),
    recordOf({ t: "SYB200", px: 141.94, r: zb.map((v) => 0.03 * v), g: [0.0009 * 0.05, 0.1, 0.85, 0.0012, 3], b: 2, ex: surface(141.94, 0.52), v: [-0.6, 1.2, 0.92, 0.5], ...extra.name }),
  ]);
};

export function measures(M) {
  const L = new Ledger(), pack = optionWorld({ market: { ex: surface(731.6, 0.16, { skew: -0.6, slope: 0.3 }) }, name: { ev: { d: "2027-01-13", w: "premarket", s: "stated", r: "2027-01-13", ok: true, j: 0.06, m: [0.04, -0.05, 0.08, -0.03], p: [] } } });
  const list = [];
  for (const [t, px, wide] of [["SYB100", 731.6, 0.05], ["SYB200", 141.94, 0.14]]) for (const e of ["2026-12-24", "2027-01-08", "2027-01-15"]) for (const m of [-2, -1, 0, 1, 2]) list.push(option(t, 1, m < 0 ? "P" : "C", Math.round(px * Math.exp(m * wide) * 2) / 2, e));
  const { run, book } = runAll(M, { pack, positions: list, measure: "options", horizon: 21 }, 20000);
  let loose = 0, astray = 0;
  for (const when of ["2026-12-18T21:00:00Z", "2026-12-21T17:45:00Z"]) for (let k = 0; k < list.length; k++) {
    const solo = runAll(M, { pack, positions: [list[k]], measure: "options", horizon: 21, seed: "solo" + k, clock: M.clockAt(Date.parse(when)) }, 6000), a = solo.book.names.find((n) => n.t === list[k].t), now = Math.max(0, M.timeOf(a.model, solo.book.clock.ms)), [leg] = list[k].legs;
    const last = solo.book.days.indexOf(leg.x), mark = solo.book.total0 / 100, said = `${leg.k}${leg.y} ${leg.x} from ${when.slice(5, 16)}`;
    solo.book.at.forEach((j, node) => {
      if (j > last) return;
      const v = Array.from(solo.run.total[node]).map((x) => (x + solo.book.total0) / 100), D = Math.exp(a.model.interest(now) - a.model.interest(M.timeOf(a.model, closeUtcMs(solo.book.days[j])))), se = D * Math.sqrt(variance(v) / v.length), off = Math.abs(D * mean(v) - mark);
      if (off >= 3.5 * se + 1e-4 * a.S0) L.hold(false, `${said}: on ${solo.book.days[j]} the paths pay ${D * mean(v)} for ${mark} (${se})`); else L.hold(true, "");
      if (j < last) { loose = Math.max(loose, off / a.S0); if (k % 5 === 2) astray = Math.max(astray, Math.abs(solo.run.raw[0][node][0] * leg.k * D / mark - 1)); }
    });
  }
  L.hold(loose < 1e-5, `on every day before its expiry an option's discounted mean is its price: ${loose}`);
  L.hold(astray < 0.045, `and at the money it is nearly so before the last scaling: ${astray} of its own price`);
  L.astray = astray;
  const a = book.names[1], slice = a.model.nodes.find((n) => n.e === "2027-01-15").slice, node = book.at.indexOf(book.days.indexOf("2027-01-15"));
  const wins = M.winsOf(run);
  wins.forEach((w, k) => { if (w.seen) L.hold(Math.abs(w.seen.p - w.options) < 0.02, `the paths and the smile agree on ${k}: ${w.seen.p} and ${w.options}`); });
  const paid = M.winsOf(runAll(M, { pack, positions: [option("SYB200", 2, "C", 142.5, "2027-01-15", 2.5)], measure: "options", horizon: 21 }, 4000).run)[0];
  L.hold(near(paid.options, 1 - riskNeutralCdf(slice, 145), 0, 1e-4) && Math.abs(paid.seen.p - paid.options) < 0.02, `a profit is counted from what was paid: ${paid.options}`);
  L.hold(node >= 0 && near(M.impliedBelow(a.model, a.S0, 0, M.timeOf(a.model, closeUtcMs("2027-01-15")), 150), riskNeutralCdf(slice, 150), 1e-5), "the chance under the options is the site's own");
  const own = runAll(M, { pack, positions: [shares("SYB200", 100)], measure: "history", horizon: 21 }).run, implied = runAll(M, { pack, positions: [shares("SYB200", 100)], measure: "options", horizon: 21 }).run;
  L.hold(variance(Array.from(own.total[0])) !== variance(Array.from(implied.total[0])), "the two measures are not one");
  return L;
}

export function tails(M, FX) {
  const L = new Ledger(), n = 200000;
  for (const row of FX.student.filter((r) => r.level === 0.95)) {
    const total = Float64Array.from(shuffled(tQuantiles(row.nu, n), 9)), t = M.tailOf(total, [total]);
    L.hold(near(t.var, row.var, 2e-3) && near(t.es, row.es, 4e-3), `Student t with ${row.nu}: ${t.var} and ${t.es}, not ${row.var} and ${row.es}`);
  }
  const heavy = FX.student.find((r) => r.nu === 4.5 && r.level === 0.95), N = 4000, sigma = 0.0004, pool = standard(shuffled(tQuantiles(4.5, N), 12));
  const { run, book: single } = runAll(M, { pack: packOf([recordOf({ t: "SYB100", px: 200, r: pool.map((v) => sigma * v), g: flatLaw(sigma) })]), positions: [shares("SYB100", 1000)], horizon: 1, sessions: 2 }, 40000);
  const tail = M.tailOf(run.total[0], run.posH), want = heavy.es * sigma * Math.sqrt(weightsAfter(AT, 1)[0]) * 200000 - 200000 * (interestTo(M, single, 1) - 1);
  L.hold(Math.abs(tail.es - want) < 0.04 * tail.es, `through the simulator: ${tail.es} not ${want}`);
  const book = runAll(M, { pack: optionWorld(), positions: [option("SYB200", 10, "C", 140, "2027-01-15"), option("SYB100", -3, "P", 700, "2027-01-08"), shares("SYB200", -400), { t: "SYB100", f: "iron condor", n: 5, e: null, legs: [{ q: 1, y: "P", k: 690, x: "2027-01-15" }, { q: -1, y: "P", k: 700, x: "2027-01-15" }, { q: -1, y: "C", k: 750, x: "2027-01-15" }, { q: 1, y: "C", k: 760, x: "2027-01-15" }] }], horizon: 5 });
  const T = M.tailOf(book.run.total[book.run.horizonNode], book.run.posH), sum = T.parts.reduce((s, p) => s + p.es, 0);
  L.hold(Math.abs(sum - T.es) < 0.005, `the parts add to the whole: ${sum} and ${T.es}`);
  L.hold(T.parts.some((p) => p.es < 0) && T.es > T.var && T.var > 0, "one position offsets, and the shortfall lies beyond the loss");
  const flat = Float64Array.from({ length: 1000 }, (_, i) => (i < 200 ? -50 : i)), F = M.tailOf(flat, [flat]);
  L.hold(near(F.es, 50, 1e-9) && near(F.var, 50, 1e-9), "ties at the edge share the tail");
  return L;
}

const tMemo = new Map();
function tQuantiles(nu, n) {
  const key = nu + ":" + n;
  if (tMemo.has(key)) return tMemo.get(key);
  const c = Math.exp(lnGamma((nu + 1) / 2) - lnGamma(nu / 2)) / Math.sqrt(nu * Math.PI), scale = Math.sqrt(nu / (nu - 2));
  let area = 0.5, x = 0;
  const pdf = (v) => c * (1 + v * v / nu) ** (-(nu + 1) / 2);
  const xs = [0], cdf = [0.5];
  while (x < 4000) { const h = Math.max(0.0005, x * 0.0008); area += h / 6 * (pdf(x) + 4 * pdf(x + h / 2) + pdf(x + h)); x += h; xs.push(x); cdf.push(area); }
  const at = (u) => { let lo = 0, hi = cdf.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cdf[m] < u) lo = m; else hi = m; } return xs[lo] + (u - cdf[lo]) / (cdf[hi] - cdf[lo]) * (xs[hi] - xs[lo]); };
  const out = Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n; return (u < 0.5 ? -at(1 - u) : at(u)) / scale; });
  tMemo.set(key, out);
  return out;
}
function lnGamma(z) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953]; let x = z, y = z, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const v of g) s += v / ++y; return -t + Math.log(2.5066282746310005 * s / x); }

export function coverage(M, seeds = 400) {
  const L = new Ledger(), levels = [0.05, 0.25, 0.5, 0.75, 0.95], hits = levels.map(() => 0), calm = [0, 0], loud = [0, 0], short = [], reports = [0, 0], shortReports = [];
  const world = (seed) => {
    const rng = xoshiro128ss("world" + seed), days = 250, H = 5, common = [], mine = [], lone = [];
    const draw = () => { const g = normInv(rng.uniform()), chi = [0, 0, 0, 0, 0, 0].reduce((s) => s + normInv(rng.uniform()) ** 2, 0) / 6; return g / Math.sqrt(chi) * Math.sqrt(4 / 6); };
    for (let i = 0; i < days + H; i++) { const m = draw(), u = draw(); common.push(m); mine.push(0.9 * m + Math.sqrt(1 - 0.81) * u); lone.push(draw()); }
    const step = weightsAfter(AT, H).map(Math.sqrt), make = (z, long, alpha, beta) => { const past = garchPath(rng, days, { long, alpha, beta, z: (_, i) => z[i] }), next = garchPath(rng, H, { long, alpha, beta, z: (_, i) => z[days + i], s2: past.next }); return { r: past.r, s2: past.next, move: next.r.reduce((s, v, i) => s + v * step[i], 0), law: [long * (1 - alpha - beta), alpha, beta, past.next, 3] }; };
    return { rng, a: make(common, 0.0004, 0.16, 0.82), b: make(mine, 0.0005, 0.16, 0.82), c: make(lone, 0.0003, 0.05, 0.9) };
  };
  const both = (list, total, real) => { for (const side of [1, -1]) { const t = M.tailOf(side === 1 ? total : total.map((v) => -v), []), loss = -side * real; list.push(loss > t.var ? loss / t.es / 0.05 : 0); } };
  for (let seed = 0; seed < seeds; seed++) {
    const { rng, a, b, c } = world(seed), up = rng.uniform() < 0.5 ? 1 : -1, size = [0.05, 0.08, 0.11, 0.14][Math.floor(rng.uniform() * 4)];
    const ev = { d: "2026-12-22", w: "premarket", s: "stated", r: "2026-12-22", ok: true, j: Math.sqrt((0.05 ** 2 + 0.08 ** 2 + 0.11 ** 2 + 0.14 ** 2) / 4), m: [0.05, 0.08, 0.11, 0.14].map((v) => Math.exp(v) - 1), p: [] };
    const pack = packOf([recordOf({ t: "SYB100", px: 300, r: a.r, g: a.law }), recordOf({ t: "SYB200", px: 80, r: b.r, g: b.law, b: 1 }), recordOf({ t: "SYB300", px: 50, r: c.r, g: c.law, b: 0, ev })]);
    const S = (px, move) => px * Math.exp(move);
    const pair = runAll(M, { pack, positions: [shares("SYB100", 100), shares("SYB200", -375)], horizon: 5, sessions: 5, seed: "s" + seed }, 2000).run, real = 100 * (S(300, a.move) - 300) - 375 * (S(80, b.move) - 80);
    const sorted = pair.total[pair.horizonNode].slice().sort(), u = M.chanceOf(sorted, real).below;
    levels.forEach((q, i) => { if (u < q) hits[i]++; });
    both(short, pair.total[pair.horizonNode], real);
    const solo = runAll(M, { pack, positions: [shares("SYB100", 100)], horizon: 5, sessions: 5, seed: "t" + seed }, 2000).run, v = M.chanceOf(solo.total[solo.horizonNode].slice().sort(), 100 * (S(300, a.move) - 300)).below, bin = a.s2 > 0.0004 ? loud : calm;
    bin[1]++; if (v < 0.1 || v > 0.9) bin[0]++;
    const rep = runAll(M, { pack, positions: [shares("SYB300", 100)], horizon: 5, sessions: 5, seed: "r" + seed }, 2000).run, w = M.chanceOf(rep.total[rep.horizonNode].slice().sort(), 100 * (S(50, c.move + up * size) - 50)).below;
    reports[1]++; if (w < 0.05 || w > 0.95) reports[0]++;
    both(shortReports, rep.total[rep.horizonNode], 100 * (S(50, c.move + up * size) - 50));
    both(short, solo.total[solo.horizonNode], 100 * (S(300, a.move) - 300));
  }
  const within = (k, n, q, z = 3.3) => Math.abs(k / n - q) <= z * Math.sqrt(q * (1 - q) / n) + 0.004;
  levels.forEach((q, i) => L.hold(within(hits[i], seeds, q), `long one and short the other, ${q}: ${hits[i]} of ${seeds}`));
  L.hold(within(calm[0], calm[1], 0.2) && within(loud[0], loud[1], 0.2), `outside the middle eighty on calm and on loud days: ${calm.join(" of ")}, ${loud.join(" of ")}`);
  L.hold(within(reports[0], reports[1], 0.1), `with a report inside the week: ${reports.join(" of ")} outside the middle ninety`);
  const spread = (v) => 3.6 * Math.sqrt(variance(v) / v.length);
  L.hold(Math.abs(mean(short) - 1) <= spread(short), `the shortfall holds on average: ${mean(short)}`);
  L.hold(Math.abs(mean(shortReports) - 1) <= spread(shortReports), `and with a report: ${mean(shortReports)}`);
  L.said = { hits, calm, loud, reports, shortfall: mean(short), withReport: mean(shortReports) };
  return L;
}

export function shocks(M) {
  const L = new Ledger(), pack = optionWorld(), { run, book } = runAll(M, { pack, positions: [option("SYB200", 1, "C", 140, "2027-01-15"), option("SYB100", 1, "C", 730, "2027-01-15")], horizon: 1, sessions: 1 }, 2000);
  const first = Math.sqrt(weightsAfter(AT, 1)[0]);
  book.names.forEach((a, i) => {
    const s = run.state[i], x = Array.from(s.lx), v = Array.from(s.ev).map(Math.log), atm = v.map((q, p) => q + a.dyn.psi * x[p]), sd = Math.sqrt(variance(atm)), corr = (mean(atm.map((q, p) => q * x[p])) - mean(atm) * mean(x)) / sd / Math.sqrt(variance(x));
    L.hold(near(sd, a.dyn.xi * first, 0.05), `${a.t}: the volatility at the money moves ${sd} a day, the card says ${a.dyn.xi}`);
    L.hold(near(corr, a.dyn.rho, 0, 0.04), `${a.t}: and with the price ${corr}, the card says ${a.dyn.rho}`);
    L.hold(near(mean(Array.from(s.ev)), 1, 1e-9), "its mean stays where it is");
    L.hold(a.dyn.psi < 0, "the skew is read from the surface");
  });
  const long = runAll(M, { pack: optionWorld({ name: { v: [-0.6, 6, 0.99, 0.5] } }), positions: [option("SYB200", 1, "C", 140, "2027-01-15")], horizon: 21 }, 2000).run.state[1].v;
  L.hold(long.every((q) => q >= Math.log(0.5) && q <= Math.log(2)) && long.some((q) => q === Math.log(2)), "and no path takes it past half or double");
  const ev = (d, j) => ({ d, w: "premarket", s: "stated", r: d, ok: true, j, m: [0.05, -0.05], p: [] }), quiet = 1e-6, pool = gaussPool(300, 8), zb = tied(pool, 0.8, 9);
  const twins = packOf([recordOf({ t: "SYB100", px: 100.5, r: pool.map((v) => quiet * v), g: flatLaw(quiet) }), recordOf({ t: "SYB200", px: 50, r: pool.map((v) => quiet * v), g: flatLaw(quiet), b: 1, ev: ev("2026-12-22", 0.05) }), recordOf({ t: "SYB300", px: 50, r: zb.map((v) => quiet * v), g: flatLaw(quiet), b: 0.8, ev: ev("2026-12-22", 0.1) }), recordOf({ t: "SYB400", px: 50, r: against(pool, 10).map((v) => quiet * v), g: flatLaw(quiet), b: 0, ev: ev("2026-12-23", 0.05) })]);
  const T = runAll(M, { pack: twins, positions: ["SYB200", "SYB300", "SYB400"].map((t) => shares(t, 1)), horizon: 3, sessions: 3 }, 2000).run.state.slice(1).map((s) => Array.from(s.x));
  L.hold(near(Math.sqrt(variance(T[0])), 0.05, 0.02) && near(Math.sqrt(variance(T[1])), 0.1, 0.02), "a report moves as far as the options imply");
  L.hold(Math.abs(mean(T[0].map(Math.sign))) < 0.02, "and as often down as up");
  const agree = (a, b) => mean(a.map((v, p) => (Math.sign(v) === Math.sign(b[p]) ? 1 : 0))), load = 0.95 * 0.8;
  L.hold(near(agree(T[0], T[1]), 0.5 + Math.asin(load) / Math.PI, 0, 0.03), `two that report together agree ${agree(T[0], T[1])}`);
  L.hold(near(agree(T[0], T[2]), 0.5, 0, 0.035), "two that do not are on their own");
  const ten = Array.from({ length: 10 }, (_, i) => `SYB${i + 2}00`), side = [-0.5, 1.2, 0.92, 0.4], apart = gaussPool(500, 40), crowd = packOf([recordOf({ t: "SYB100", px: 700.5, r: apart.map((v) => 0.009 * v), g: flatLaw(0.009), ex: surface(700.5, 0.16), v: [-0.8, 1.4, 0.9, 0.16] }), ...ten.map((t, i) => recordOf({ t, px: 80.5 + 7 * i, r: against(apart, 50 + i).map((v) => 1e-5 * v), g: flatLaw(1e-5), ex: surface(80.5 + 7 * i, 0.4), v: side, b: 0 }))]);
  const straddle = (t, i) => ({ t, f: "straddle", n: -10, e: null, legs: ["C", "P"].map((y) => ({ q: 1, y, k: Math.round(80.5 + 7 * i), x: "2027-01-22" })) }), all = runAll(M, { pack: crowd, positions: ten.map(straddle), horizon: 1, sessions: 1 }, 20000), each = all.run.posH.map((x) => Array.from(x)), whole = Math.sqrt(variance(Array.from(all.run.total[0]))), sds = each.map((x) => Math.sqrt(variance(x)));
  const share = 0.35 * (1 - side[0] ** 2), pairs = [];
  for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) pairs.push(corrOf(Array.from(all.run.state[i + 1].v), Array.from(all.run.state[j + 1].v)));
  L.hold(near(mean(pairs), share, 0, 0.02), `two names' volatilities share a stated part of their risk: ${mean(pairs)} not ${share}`);
  const want = Math.sqrt(total(sds.map((v) => v * v)) * (1 - share) + total(sds) ** 2 * share);
  L.hold(near(whole, want, 0.04), `ten short straddles do not cancel: ${whole} not ${want}, and ${Math.sqrt(total(sds.map((v) => v * v)))} if they did`);
  return L;
}

export function splits(M) {
  const L = new Ledger(), N = 2000, zm = gaussPool(N, 21), za = against(zm, 22), zb = tied(za, 0.5, 23), clean = (z) => against2(z, zm), zc = clean(shuffled(gaussPool(N, 24), 3)), s = 0.002;
  const rm = zm.map((v) => s * v), make = (t, sec, b, own, vol) => recordOf({ t, px: 100.5, sec, r: rm.map((v, i) => b * v + vol * own[i]), g: flatLaw(Math.sqrt(b * b * s * s + vol * vol)), b });
  const pack = packOf([recordOf({ t: "SYB100", px: 500.5, sec: null, r: rm, g: flatLaw(s) }), make("SYB200", "Energy", 1.5, za, 0.002), make("SYB300", "Energy", 0.5, clean(zb), 0.003), make("SYB400", "Utilities", 0, zc, 0.001)]);
  const { run, book } = runAll(M, { pack, positions: [shares("SYB200", 100), shares("SYB300", 200), shares("SYB400", -300)], horizon: 1, sessions: 1 }, 40000), d = M.driversOf(run);
  const w = [100, 200, -300].map((n) => n * 100.5), own = [za, clean(zb), zc], vol = [0.002, 0.003, 0.001], cov = (i, j) => w[i] * w[j] * vol[i] * vol[j] * mean(own[i].map((v, k) => v * own[j][k]));
  const market = (w[0] * 1.5 + w[1] * 0.5) ** 2 * s * s, sector = 2 * cov(0, 1), names = cov(0, 0) + cov(1, 1) + cov(2, 2) + 2 * cov(0, 2) + 2 * cov(1, 2), all = market + sector + names, first = weightsAfter(AT, 1)[0];
  L.hold(near(d.sd, Math.sqrt(all * first), 0.03), `one standard deviation of the next session: ${d.sd} not ${Math.sqrt(all * first)}`);
  for (const [k, want] of [["market", market / all], ["sector", sector / all], ["names", names / all], ["vol", 0], ["report", 0]]) L.hold(near(d.shares[k], want, 0, 0.03), `${k}: ${d.shares[k]} not ${want}`);
  const mixed = runAll(M, { pack: optionWorld({ name: { ev: { d: "2026-12-21", w: "premarket", s: "stated", r: "2026-12-21", ok: true, j: 0.06, m: [0.05, -0.07], p: [] } } }), positions: [option("SYB200", 10, "C", 140, "2027-01-15"), option("SYB100", -3, "P", 700, "2027-01-08")], horizon: 5, sessions: 5 }), q = M.driversOf(mixed.run), total = Object.values(q.shares).reduce((x, y) => x + y, 0);
  L.hold(near(total, 1, 1e-9), `the drivers add to a hundred: ${total}`);
  const eve = runAll(M, { pack: packOf([recordOf({ t: "SYB100", px: 500.5, r: rm, g: flatLaw(s) }), recordOf({ t: "SYB200", px: 100.5, r: rm.map((v, i) => 1.5 * v + 0.002 * za[i]), g: flatLaw(Math.sqrt(2.25 * s * s + 4e-6)), ev: { d: "2026-12-21", w: "premarket", s: "stated", r: "2026-12-21", ok: true, j: 0.006, m: [0.006, -0.006], p: [] } })]), positions: [shares("SYB200", 100)], horizon: 1, sessions: 1 }, 40000), e = M.driversOf(eve.run).shares, sum = (2.25 * s * s + 4e-6) * first + 0.006 ** 2;
  L.hold(near(e.report, 0.006 ** 2 / sum, 0, 0.03) && near(e.names, 4e-6 * first / sum, 0, 0.03) && near(e.market, 2.25 * s * s * first / sum, 0, 0.03), `a report the next session is its own share: ${JSON.stringify(e)}`);
  const loud = packOf([recordOf({ t: "SYB100", px: 500.5, r: rm, g: [s * s * 0.05, 0.1, 0.85, 2.25 * s * s, 3] }), make("SYB200", "Energy", 1.5, za, 0.002)]), high = runAll(M, { pack: loud, positions: [shares("SYB200", 100)], horizon: 5, sessions: 5 }, 40000), beta = corrOf(rm, rm.map((v, i) => 1.5 * v + 0.002 * za[i])) * Math.sqrt(2.25 * s * s + 4e-6) / (1.5 * s), h = M.driversOf(high.run);
  const x = Array.from(high.run.total[0]), z = Array.from(high.run.state[0].x), paths = high.book.names[1];
  L.hold(near(paths.b, beta, 0.02) && near(M.greeksOf(high.book).market, 10050 * beta, 0.02) && near(M.moveOf(high.book, "SYB100", 1).moves[1] / M.moveOf(high.book, "SYB100", 1).moves[0], beta, 0.02), `one beta, at today's volatilities: ${paths.b}, not the ${1.5} of ordinary days but ${beta}`);
  L.hold(near(h.shares.market, (beta * 1.5 * s) ** 2 / (2.25 * s * s + 4e-6), 0, 0.03) && x.length > 0 && z.length > 0, `and the market's share is counted with it: ${h.shares.market}`);
  const quietNow = M.greeksOf(book), t = M.thetaTo(mixed.book);
  L.hold(near(quietNow.dollars, w[0] + w[1] + w[2], 1e-9) && near(quietNow.market, w[0] * 1.5 + w[1] * 0.5, 1e-9) && quietNow.bend === 0, "delta in dollars, and in dollars of the market");
  L.hold(t.day === "2026-12-21" && t.gap === 3 && t.sum < 0, "a Friday carries the weekend");
  return L;
}
const against2 = (z, base) => { const q = base.reduce((s, v) => s + v * v, 0), dot = z.reduce((s, v, i) => s + v * base[i], 0) / q; return standard(z.map((v, i) => v - dot * base[i])); };

export function sheets(M) {
  const L = new Ledger(), pack = optionWorld(), list = [option("SYB200", 10, "C", 140, "2027-01-15"), { ...option("SYB100", -3, "P", 700, "2027-01-08", 6) }, shares("SYB200", -400), option("SYB200", 2, "P", 130, "2027-03-19")], book = M.openBook({ pack, positions: list, clock: M.clockOfClose(AT), horizon: 5 });
  const value = (k, S, v, all) => { const p = list[k], a = book.names[book.live[k].name], l = p.legs[0]; if (l.y === "S") return p.n * S; const c = M.legAt(a.model, l, 0); return p.n * 100 * Math.max(M.exercisePays(l, S), black76(S * c.G, c.D, l.k, c.sigma * Math.exp(v * (all ? 1 : c.fade)), c.tau, l.y)); };
  const slope = corrOf(Array.from(book.names[1].z), Array.from(book.names[0].z)) * Math.sqrt(0.0012) / 0.009;
  const grid = M.gridOf(book, { driver: "SYB100", shock: "up" }), day = M.typicalDay(pack.names[0]);
  L.hold(near(grid.day, 1.4826 * medianOf(M.returnsOf(pack.names[0].c)), 1e-9), "a typical day is the site's own");
  let ok = true;
  grid.rows.forEach((row, k) => row.forEach((x, j) => { const m = [-3, -2, -1, 0, 1, 2, 3][j] * day, a = book.names[book.live[k].name], S = a.S0 * Math.exp((a.t === "SYB200" ? slope : 1) * m); if (!near(x, value(k, S, Math.log(1.2), true) - book.value0[k], 1e-9, 1e-6)) ok = false; }));
  L.hold(ok, "each cell is the position priced again, the market's move passed by beta");
  L.hold(grid.total.every((x, j) => near(x, grid.rows.reduce((s, r) => s + r[j], 0), 1e-12)), "the total is the sum");
  const none = M.gridOf(book, { driver: "SYB100", shock: "none" }), own = M.gridOf(book, { driver: "SYB200", shock: "none" }), tieUp = M.moveOf(book, "SYB200", 1);
  L.hold(Math.abs(none.total[3]) < 1e-9 && own.rows[2][6] < 0, "no move, no change");
  L.hold(tieUp.moves[1] === tieUp.day && near(tieUp.moves[0] / tieUp.moves[1], slope * 0.009 ** 2 / 0.0012, 1e-9), `the others follow by their own slope on the name that moves: ${tieUp.moves[0] / tieUp.moves[1]}`);
  const G = M.greeksOf(book);
  L.hold(G.each.every((g, k) => near(g.bendMarket, g.bend * (book.live[k].name === 1 ? slope * slope : 1), 1e-9)) && near(G.bendMarket, G.each.reduce((q, g) => q + g.bendMarket, 0), 1e-12), "gamma for a move of the market carries beta twice");
  L.hold(M.gridOf(book, { driver: "SYB999" }) === null, "a name not in the book drives nothing");
  const co = M.gridOf(book, { driver: "SYB100", shock: "moves" });
  L.hold(co.rows[0][0] > none.rows[0][0] && co.rows[0][6] < none.rows[0][6], "with the co-movement a fall lifts the volatility of a long call");
  const past = M.pastOf(book, 21), dates = pack.dates.slice(-22, -1);
  L.hold(past.length === 21 && past[0].day === dates[0] && past[20].day === dates[20], "twenty-one closes behind today");
  const d = past[4], i = pack.dates.indexOf(d.day), t = (closeUtcMs(d.day) - closeUtcMs(AT)) / (365 * 86400000), want = list.reduce((s, p, k) => { const a = book.names[book.live[k].name], S = a.rec.c[i], l = p.legs[0]; if (l.y === "S") return s + p.n * S; const c = M.legAt(a.model, l, t); return s + p.n * 100 * Math.max(M.exercisePays(l, S), black76(S * c.G, c.D, l.k, c.sigma, c.tau, l.y)); }, 0);
  L.hold(near(d.value, want, 1e-9), "each valued at its own close and today's volatilities");
  const far = M.farWins(M.openBook({ pack: optionWorld(), positions: [{ ...option("SYB200", 1, "C", 140, "2027-03-19", 9) }, shares("SYB200", 1)], clock: M.clockOfClose(AT) }));
  L.hold(far.size === 1 && far.get(0).p > 0.2 && far.get(0).p < 0.45, `a leg past the month has its own long run: ${JSON.stringify([...far])}`);
  const zones = M.winZones(book.names[1].model, { n: 1, legs: [{ q: 1, y: "C", k: 130, x: "2027-01-15" }, { q: -2, y: "C", k: 140, x: "2027-01-15" }, { q: 1, y: "C", k: 150, x: "2027-01-15" }] }, 141.94, M.timeOf(book.names[1].model, closeUtcMs("2027-01-15")), 250);
  L.hold(zones.length === 1 && near(zones[0][0], 132.5, 1e-6) && near(zones[0][1], 147.5, 1e-6), `a butterfly pays between its two edges: ${JSON.stringify(zones)}`);
  const old = option("SYB200", 2, "C", 100, "2026-12-11", 5), ended = M.openBook({ pack, positions: [option("SYB999", 1, "C", 10, "2027-01-15"), old, option("SYB200", 1, "C", 140, "2025-01-17"), option("SYB200", 1, "C", 140, "2027-01-15")], clock: M.clockOfClose(AT) }), paid = pack.names[1].c[pack.dates.indexOf("2026-12-11")] - 100;
  L.hold(ended.idle.length === 1 && ended.idle[0].code === "card" && ended.live[1].legs.length === 0, `what has no card is named and left out: ${JSON.stringify(ended.idle)}`);
  L.hold(near(ended.value0[0], 200 * paid, 1e-12) && paid > 0 && M.winsOf(M.makeRun(ended, { paths: 2000 }))[0].settled === true, "an option that has expired is the cash it paid at its own close");
  return L;
}
const medianOf = (r) => { const s = Array.from(r).sort((a, b) => a - b), h = s.length >> 1, m = s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2, d = s.map((v) => Math.abs(v - m)).sort((a, b) => a - b); return d.length % 2 ? d[h] : (d[h - 1] + d[h]) / 2; };

const clockOf = (M, text) => M.clockAt(Date.parse(text));

export function lastDay(M) {
  const L = new Ledger(), pack = optionWorld({ name: { ex: surface(141.94, 0.52, { days: [["2026-12-21", 3], ["2026-12-24", 6], ["2027-01-15", 28]] }) } }), leg = option("SYB200", 10, "C", 138, "2026-12-21", 2.5);
  for (const measure of ["options", "history"]) for (const when of ["2026-12-21T15:00:00Z", "2026-12-21T20:30:00Z"]) {
    const { book, run } = runAll(M, { pack, positions: [leg], measure, clock: clockOf(M, when), prices: { SYB200: 139.5 }, horizon: 5 }, 20000), v = Array.from(run.total[0]), se = Math.sqrt(variance(v) / v.length), said = `${measure} at ${when.slice(11, 16)}`;
    L.hold(book.live.length === 1 && book.live[0].legs.length === 1 && book.days[0] === "2026-12-21" && book.total0 > 1500, `${said}: a leg on its last day is alive until the close: ${book.total0}`);
    if (measure === "options") L.hold(Math.abs(mean(v)) < 3.5 * se + 2, `${said}: and is worth its price on average at the close: ${mean(v)} (${se})`);
    L.hold(near(Math.min(...v), -book.total0, 1e-9) && Math.max(...v) > 1000, `${said}: it can lose what it is worth and no more: ${Math.min(...v)} to ${Math.max(...v)}`);
    L.hold(run.total.every((x) => x.every((y, p) => y === run.total[0][p])), `${said}: after the close it is cash`);
    const w = M.winsOf(run)[0], e = M.sheetOf ? null : null;
    L.hold(w.end === "2026-12-21" && w.seen !== null && w.options > 0.05 && w.options < 0.7 && Math.abs(w.seen.p - w.options) < (measure === "options" ? 0.02 : 0.4) && e === null, `${said}: with a chance of its own: ${JSON.stringify(w)}`);
  }
  const after = M.openBook({ pack, positions: [leg], clock: clockOf(M, "2026-12-21T21:01:00Z"), prices: { SYB200: 139.5 } });
  L.hold(after.live[0].legs.length === 0 && near(after.total0, 1500, 1e-9), `a minute after the close it is what it paid: ${after.total0}`);
  const calendar = { t: "SYB200", f: "calendar", n: 5, e: null, legs: [{ q: -1, y: "C", k: 140, x: "2026-12-21" }, { q: 1, y: "C", k: 140, x: "2027-01-15" }] }, sold = runAll(M, { pack, positions: [calendar], measure: "options", clock: clockOf(M, "2026-12-21T17:45:00Z"), horizon: 5 }, 20000), c = Array.from(sold.run.total[0]), last = Array.from(sold.run.total[3]);
  L.hold(Math.abs(mean(c)) < 3.5 * Math.sqrt(variance(c) / c.length) + 2 && Math.abs(mean(last)) < 3.5 * Math.sqrt(variance(last) / last.length) + 3, `the sold leg of a calendar is paid, not forgotten: ${mean(c)} and ${mean(last)}`);
  L.hold(Math.max(...c) < sold.book.total0 * 2.5, `and nobody gains the whole of it: ${Math.max(...c)} on ${sold.book.total0}`);
  return L;
}

export function today(M) {
  const L = new Ledger(), law = [0.0004 * 0.05, 0.1, 0.85, 0.0005, 3], pool = gaussPool(400, 60), pack = packOf([recordOf({ t: "SYB100", px: 400, r: pool.map((v) => 0.02 * v), g: law, ex: surface(400, 0.3), v: [-0.7, 1.5, 0.9, 0.3] })]), one = [option("SYB100", 1, "C", 400, "2027-01-15")];
  const open = (when, px) => M.openBook({ pack, positions: one, clock: clockOf(M, when), prices: px ? { SYB100: px } : {} }), [omega, alpha, beta, next] = law, carry = 0.02 * (3 + 0.5 / 24) / 365;
  const shut = open("2026-12-21T21:30:00Z", 380), r = Math.log(380 / 400) - carry, step = omega + alpha * r * r / (1.6 / MEAN) + beta * next;
  L.hold(near(shut.names[0].s2, step, 1e-3), `a fall of five in a hundred is one step of the recursion: ${shut.names[0].s2} not ${step}`);
  L.hold(near(open("2026-12-21T21:30:00Z", null).names[0].s2, omega + (alpha + beta) * next, 1e-9), "with no price of today the recursion takes what it expected");
  L.hold(near(open("2026-12-18T21:00:00Z", null).names[0].s2, next, 1e-12), "on the evening of its own card it is the card's");
  const noon = open("2026-12-21T17:45:00Z", 380), whole = 1.6 / MEAN, gone = 1.1 / MEAN, rn = Math.log(380 / 400) - 0.02 * (3 - 3.25 / 24) / 365, mid = next + alpha * (rn * rn - next * gone) / whole;
  L.hold(near(noon.names[0].s2, mid, 2e-3), `half way through a session it has taken its part: ${noon.names[0].s2} not ${mid}`);
  const run = runAll(M, { pack, positions: one, clock: clockOf(M, "2026-12-21T17:45:00Z"), prices: { SYB100: 380 }, sessions: 2, horizon: 1 }, 20000), z2 = Array.from(run.run.state[0].x);
  const left = mid * 0.5 / MEAN, ahead = omega + alpha * (rn * rn + left) / whole + beta * next, tomorrow = 1 / MEAN, second = omega + (alpha + beta) * ahead, z = run.book.names[0].z, lag = (k) => mean(Array.from(z, (v, i) => v * z[(i + k) % z.length]));
  const steps = [left, ahead * tomorrow, second * tomorrow].map(Math.sqrt), want = steps.reduce((q, a, i) => q + steps.reduce((v, b, j) => v + a * b * (i === j ? 1 : 0.8 ** Math.abs(i - j) * lag(Math.abs(i - j))), 0), 0);
  L.hold(near(variance(z2), want, 0.04), `and the days after it hold the whole of today: ${variance(z2)} not ${want}`);
  const flat = open("2026-12-21T21:30:00Z", 400), dyn = shut.names[0].dyn, lift = dyn.rho * dyn.xi * r / Math.sqrt(next) - dyn.psi * r;
  L.hold(near(shut.names[0].model.lift, lift, 1e-3) && lift > 0 && M.legAt(shut.names[0].model, one[0].legs[0], 0.02).sigma > M.legAt(flat.names[0].model, one[0].legs[0], 0.02).sigma, `a fall lifts the volatility of a strike the way the grid does: ${shut.names[0].model.lift}`);
  return L;
}

export function together(M) {
  const L = new Ledger(), pack = optionWorld({ name: { ev: { d: "2027-01-13", w: "premarket", s: "stated", r: "2027-01-13", ok: true, j: 0.06, m: [0.04, -0.05, 0.08], p: [] } } }), more = packOf([...pack.names, recordOf({ t: "SYB300", px: 55.5, r: gaussPool(500, 77).map((v) => 0.02 * v), g: flatLaw(0.02), ex: surface(55.5, 0.35), v: [-0.4, 1, 0.9, 0.3], ev: { d: "2027-01-13", w: "premarket", s: "stated", r: "2027-01-13", ok: true, j: 0.07, m: [0.05, -0.06], p: [] } })]);
  const mine = [option("SYB200", 2, "C", 140, "2027-01-15"), shares("SYB100", -30)], extra = option("SYB300", 4, "P", 55, "2027-01-22");
  for (const measure of ["history", "options"]) {
    const alone = runAll(M, { pack, positions: mine, measure }, 4000).run, wide = runAll(M, { pack: more, positions: [...mine, extra], measure }, 4000).run, back = runAll(M, { pack: more, positions: [extra, ...mine], measure }, 4000).run;
    L.hold(mine.every((_, k) => alone.posH[k].every((v, p) => v === wide.posH[k][p] && v === back.posH[k + 1][p])), `${measure}: a line added leaves every other line's paths as they were`);
  }
  return L;
}

export function ranges(M) {
  const L = new Ledger(), book = (n, seed) => M.openBook({ clock: M.clockOfClose(AT), pack: packOf([recordOf({ t: "SYB100", px: 400, r: gaussPool(n, seed).map((v) => 0.02 * v), g: flatLaw(0.02) })]), positions: [shares("SYB100", 100)], horizon: 5, sessions: 5 });
  const wide = (n) => mean([1, 2, 3, 4, 5, 6].map((seed) => { const job = M.rangesOf(book(n, 80 + seed), { draws: 40, paths: 2000 }); while (job.step()); const [lo, hi] = M.lossRange(job.table(), 4, 1000); L.hold(job.done === 40 && lo < hi, "forty times"); return hi - lo; }));
  const short = wide(250), long = wide(1000), sd = 40000 * 0.02 * Math.sqrt(total(weightsAfter(AT, 5)));
  L.hold(short / long > 1.55 && short / long < 2.6, `four times the history halves the range: ${short} and ${long}`);
  const run = runAll(M, { clock: M.clockOfClose(AT), pack: book(250, 81).pack, positions: [shares("SYB100", 100)], horizon: 5, sessions: 5 }).run, tail = M.tailOf(run.total[run.horizonNode], []);
  const sorted = run.total[run.horizonNode].slice().sort(), h = 1.96 * Math.sqrt(0.05 * 0.95 / sorted.length), drawn = (M.quantile(sorted, 0.05 + h) - M.quantile(sorted, 0.05 - h)) / 2;
  L.hold(short / 2 > 2.5 * drawn && short / sd > 0.15 && short / sd < 0.7, `and it is far wider than the draw's own error: ${short / 2} against ${drawn}`);
  const rows = M.resampled(250, M.streamOf("rows")), runs = Array.from(rows).filter((v, i) => i > 0 && v === (rows[i - 1] + 1) % 250).length;
  L.hold(rows.length === 250 && runs > 205 && new Set(rows).size < 200, `whole weeks are drawn again, not single days: ${runs}`);
  const reach = M.reachOf(run), at = 4, y = -tail.var, low = Array.from({ length: run.done }, (_, p) => Math.min(...run.total.map((x) => x[p]))), some = low.filter((v) => v <= y).length / run.done;
  L.hold(Math.abs(M.shareBelow(reach[at].low, y) - some) < 0.004 && some > 0.055, `a loss is met on some close before more often than on the last: ${M.shareBelow(reach[at].low, y)} and ${some} against 0.05`);
  L.hold(M.shareBelow(Float32Array.from([1, 2, 3, 4]), 2.5) === 0.5 && M.shareBelow(Float32Array.from([1, 2, 3, 4]), 9) === 1, "a table reads its own shares");
  return L;
}

export function records(M) {
  const L = new Ledger(), hits = [], rng = xoshiro128ss("record");
  for (let i = 0; i < 24; i++) {
    const law = { long: 0.0004, alpha: 0.1, beta: 0.86 }, path = garchPath(rng, 259, { ...law, z: () => normInv(rng.uniform()) }), pack = packOf([recordOf({ t: "SYB100", px: 200, r: path.r, g: [0.0004 * 0.04, 0.1, 0.86, path.next, 3] })]), r = M.recordOf(M.openBook({ clock: M.clockOfClose(AT), pack, positions: [shares("SYB100", 100)] }));
    L.hold(r.days === 133 && r.list.length === 133 && r.out === r.list.filter((d) => d.got < d.cut).length, `every day after the first half year is tested once: ${r.days}`);
    hits.push(r.out / r.days);
  }
  L.hold(near(mean(hits), 0.05, 0, 0.012), `over worlds the light is true to, one day in twenty falls outside: ${mean(hits)}`);
  const calm = gaussPool(259, 90).map((v, i) => (i < 200 ? 0.01 : 0.03) * v), pack = packOf([recordOf({ t: "SYB100", px: 200, r: calm, g: flatLaw(0.01) })]), r = M.recordOf(M.openBook({ clock: M.clockOfClose(AT), pack, positions: [shares("SYB100", 100)] }));
  L.hold(r.out / r.days > 0.12, `and a law that misses a change says so: ${r.out} of ${r.days}`);
  const i = r.list.length - 1, last = r.list[i], S = pack.names[0].c;
  L.hold(last.day === AT && near(last.got, 20000 * (S[259] / S[258] - 1), 2e-3), `each day is the book's own change on that day's move: ${last.got}`);
  L.hold(M.recordOf(M.openBook({ clock: M.clockOfClose(AT), pack: packOf([recordOf({ t: "SYB100", px: 200, r: gaussPool(120, 1).map((v) => 0.01 * v), g: flatLaw(0.01) })]), positions: [shares("SYB100", 1)] })) === null, "with half a year or less there is no record");
  return L;
}

export function longRun(M) {
  const L = new Ledger(), quiet = 1e-5, pool = gaussPool(300, 70), pack = packOf([recordOf({ t: "SYB100", px: 100, r: pool.map((v) => quiet * v), g: flatLaw(quiet) }), recordOf({ t: "SYB200", px: 100, r: pool.map((v) => quiet * v), g: flatLaw(quiet), b: 0, ex: surface(100, 0.3, { carry: 0, rate: 0 }), ev: { d: "2026-12-22", w: "premarket", s: "stated", r: "2026-12-22", ok: true, j: 0.05, m: [0.05, -0.05], p: [] } })]);
  const far = M.farWins(M.openBook({ clock: M.clockOfClose(AT), pack, positions: [option("SYB200", 1, "C", 107, "2027-06-17", 0), option("SYB200", 1, "C", 103, "2027-02-19", 0), option("SYB200", 1, "C", 103, "2030-06-21", 0)] }));
  L.hold(near(far.get(0).p, 0.25, 0, 0.025), `half a year holds two reports: ${far.get(0).p}`);
  L.hold(near(far.get(1).p, 0.5, 0, 0.03), `two months hold one: ${far.get(1).p}`);
  L.hold(far.get(2).far === true && far.get(2).p === undefined, "past three years nothing is drawn");
  return L;
}
