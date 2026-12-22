import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as LEAF_MODULE from "../shared/flows-relations.js";
import { mulberry32, spearman } from "../shared/flows-stats.js";
import { makeWorld, PAD, SESSION } from "./lib/relations-world.mjs";
import { normCdf as otherCdf } from "../shared/flows-variation.js";
import { loadMutated, ROOT } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const LEAF = "shared/flows-relations.js";
const SRC = readFileSync(path.join(ROOT, LEAF), "utf8");
const FIX = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures-relations-returns.json"), "utf8"));
const GEN = readFileSync(path.join(ROOT, "tests/gen-relations-returns-fixtures.py"));
ok(FIX.provenance.sha256 === crypto.createHash("sha256").update(GEN).digest("hex"), "THE FIXTURE WAS WRITTEN BY THE COMMITTED GENERATOR: regenerate it with tests/gen-relations-returns-fixtures.py after changing the script");
ok(!/Date\.now|new Date\(\)|Math\.random/.test(SRC), "the leaf reads no clock and draws no number");
ok([...SRC.matchAll(/^import .* from "(.+)";$/gm)].map((m) => m[1]).sort().join() === "./flows-display-round.js,./flows-quant-bs.js,./flows-stats.js", "it imports the rounding rule, the normal distribution and one constant, nothing else");
const C = FIX.constants;
for (const k of Object.keys(C)) ok(LEAF_MODULE.RELATIONS[k] === C[k], "the leaf's " + k + " is the fixture's " + C[k]);

const close = (a, b, tol) => a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)));
const pct = (v) => (v < 0 ? -1 : 1) * Math.floor(Number((Math.abs(v) * 100).toPrecision(12)) + 0.5);
const key = (a, b) => (a < b ? a + "/" + b : b + "/" + a);

function fixtureWorld(w, session) {
  const bars = (t) => w.days.map((d, i) => ({ d, c: w.closes[t][i] })).filter((b) => b.c !== null);
  return {
    sessionDate: session, generatedAt: "2026-11-28T02:00:00Z",
    market: { t: "SPY", bars: bars("SPY"), breaks: w.breaks.SPY || [] },
    names: w.names.map((n) => ({ t: n.t, sector: n.sector, bars: bars(n.t), breaks: w.breaks[n.t] || [] })),
  };
}

function reference(input) {
  const has = (v) => v === v;
  const spy = new Map(input.market.bars.filter((b) => b.d <= input.sessionDate).map((b) => [b.d, b.c]));
  const dates = [...spy.keys()].sort().slice(-(C.WINDOW + 1));
  const ret = (bars, breaks) => {
    const at = new Map(bars.map((b) => [b.d, b.c])), cut = new Set(breaks);
    return dates.slice(1).map((d, i) => (at.has(d) && at.has(dates[i]) && !cut.has(d) && !cut.has(dates[i]) ? Math.log(at.get(d) / at.get(dates[i])) : NaN));
  };
  const m = ret(input.market.bars, input.market.breaks);
  const W = m.length, H = Math.floor(W / 2);
  const rows = [];
  for (const x of [...input.names].sort((a, b) => (a.t < b.t ? -1 : 1))) {
    const y = ret(x.bars, x.breaks);
    const idx = y.map((v, i) => i).filter((i) => has(y[i]) && has(m[i]));
    if (idx.length < C.MIN_DAYS) continue;
    const n = idx.length, sy = idx.reduce((a, i) => a + y[i], 0), sm = idx.reduce((a, i) => a + m[i], 0);
    const smm = idx.reduce((a, i) => a + m[i] * m[i], 0), smy = idx.reduce((a, i) => a + m[i] * y[i], 0);
    const beta = (n * smy - sm * sy) / (n * smm - sm * sm), alpha = (sy - beta * sm) / n;
    rows.push({ t: x.t, n, beta, e: y.map((v, i) => (has(v) && has(m[i]) ? v - alpha - beta * m[i] : NaN)) });
  }
  const common = (a, b, lo, hi) => { let n = 0; for (let i = lo; i < hi; i++) if (has(a[i]) && has(b[i])) n++; return n; };
  const pairs = [];
  let untested = 0;
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const n = common(rows[i].e, rows[j].e, 0, W);
    const r = n >= C.MIN_DAYS ? spearman(rows[i].e, rows[j].e) : null;
    if (r === null) { untested++; continue; }
    const rr = Math.max(-0.999999, Math.min(0.999999, r));
    pairs.push({ i, j, r, n, p: 2 * otherCdf(-Math.abs(Math.atanh(rr)) * Math.sqrt((n - 3) / C.RANK_VAR)) });
  }
  const sorted = [...pairs].sort((a, b) => a.p - b.p || a.i - b.i || a.j - b.j);
  let hm = 0;
  for (let k = 1; k <= pairs.length; k++) hm += 1 / k;
  let k = 0;
  sorted.forEach((x, q) => { if (x.p <= ((q + 1) * C.Q) / (pairs.length * hm)) k = q + 1; });
  const out = { names: rows, tested: pairs.length, untested, rejected: k, floored: 0, unstable: 0, against: 0, apart: [], held: [] };
  for (const x of sorted.slice(0, k)) {
    if (Math.abs(x.r) < C.FLOOR) { out.floored++; continue; }
    const a = rows[x.i].e, b = rows[x.j].e;
    const r1 = common(a, b, 0, H) >= C.MIN_HALF ? spearman(a.slice(0, H), b.slice(0, H)) : null;
    const r2 = common(a, b, H, W) >= C.MIN_HALF ? spearman(a.slice(H), b.slice(H)) : null;
    if (r1 === null || r2 === null || Math.sign(r1) !== Math.sign(x.r) || Math.sign(r2) !== Math.sign(x.r)) { out.unstable++; continue; }
    if (x.r < 0) { out.against++; out.apart.push({ a: rows[x.i].t, b: rows[x.j].t, r: x.r }); continue; }
    out.held.push({ a: rows[x.i].t, b: rows[x.j].t, r: x.r, r1, r2, n: x.n });
  }
  out.held.sort((p, q) => q.r - p.r || (p.a < q.a ? -1 : p.a > q.a ? 1 : p.b < q.b ? -1 : 1));
  return out;
}

function naiveLinkage(S, n, at) {
  let groups = Array.from({ length: n }, (_, i) => [i]);
  const avg = (a, b) => { let s = 0; for (const i of a) for (const j of b) s += S[i * n + j]; return s / (a.length * b.length); };
  for (;;) {
    let best = -Infinity, pick = null;
    for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
      const v = avg(groups[a], groups[b]);
      if (v > best) { best = v; pick = [a, b]; }
    }
    if (!pick || !(best >= at)) break;
    const merged = groups[pick[0]].concat(groups[pick[1]]).sort((x, y) => x - y);
    groups = groups.filter((_, i) => i !== pick[0] && i !== pick[1]).concat([merged]).sort((x, y) => x[0] - y[0]);
  }
  return groups;
}

const partition = (groups) => groups.map((g) => [...g].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(",")).sort().join(" | ");

const NULL_WORLDS = [11, 12, 13].map((seed) => makeWorld({ seed, singles: 70, marketVol: 0.02 }));
const PLANTED = makeWorld({
  seed: 5, groups: [{ size: 8, load: 0.72 }, { size: 6, load: 0.72 }], singles: 56,
  extra: ({ R, steps, market, add, at }) => {
    const f = Array.from({ length: steps }, () => R.t5()), half = Math.floor(C.WINDOW / 2);
    add("SYF001", "Sector 0", market.map((mv, i) => 0.9 * mv + 0.02 * f[i]));
    add("SYF002", "Sector 1", market.map((mv, i) => 1.1 * mv + 0.02 * (at(i) < half ? 0.97 * f[i] + 0.24 * R.t5() : -0.24 * f[i] + 0.97 * R.t5())));
    const a = Array.from({ length: steps }, () => R.t5());
    add("SYA001", "Sector 2", market.map((mv, i) => 0.7 * mv + 0.02 * a[i]));
    add("SYA002", "Sector 2", market.map((mv, i) => 1.3 * mv + 0.02 * (-0.85 * a[i] + 0.53 * R.t5())));
  },
});
const DENSE = makeWorld({ seed: 21, groups: [{ size: 44, load: 0.33 }] });
const BROKEN = (() => {
  const w = makeWorld({ seed: 31, groups: [{ size: 5, load: 0.7 }], singles: 40 });
  const x = w.input.names.find((n) => n.t === "SYN007");
  const day = w.days[PAD + 60];
  x.bars = x.bars.map((b) => (b.d >= day ? { d: b.d, c: b.c / 10 } : b));
  x.breaks = [day];
  return w;
})();
const REF = new Map([PLANTED, DENSE, BROKEN, ...NULL_WORLDS].map((w) => [w, reference(w.input)]));

function battery(L) {
  const out = [];
  out.count = 0;
  const say = (c, m) => { out.count++; if (!c) out.push(m); };
  const build = (input) => L.buildRelations(input);

  {
    const w = FIX.worlds.numeric, e = w.expect, input = fixtureWorld(w, FIX.session);
    const dates = L.windowDates(input.market.bars, FIX.session);
    say(dates && dates.length === C.WINDOW + 1 && dates[0] === e.from && dates[dates.length - 1] === e.to, "the window is the market fund's last " + (C.WINDOW + 1) + " closes on or before the session");
    const m = L.returnsOn(dates, input.market.bars, input.market.breaks);
    const fits = new Map();
    let fitsOk = true;
    for (const x of e.names) {
      const src = input.names.find((n) => n.t === x.t);
      const fit = L.marketResidual(L.returnsOn(dates, src.bars, src.breaks), m);
      fits.set(x.t, fit);
      if (!fit || fit.n !== x.n || !close(fit.beta, x.beta, 1e-9) || !close(fit.alpha, x.alpha, 1e-9) || !close(fit.r2, x.r2, 1e-9)) fitsOk = false;
    }
    say(fitsOk, "beta, intercept, R squared and day count of every name equal numpy's least squares to 1e-9");
    let corrOk = true, pOk = true, ciOk = true;
    const ps = [];
    for (const [i, j, r, n, p] of e.pairs) {
      const got = L.rankCorr(fits.get(e.names[i].t).e, fits.get(e.names[j].t).e);
      if (got.n !== n || got.r === null || !close(got.r, r, 1e-12)) corrOk = false;
      const gp = L.rankP(r, n);
      if (!(gp === p || Math.abs(gp - p) <= 1e-9 * p)) pOk = false;
      ps.push(gp);
    }
    for (const h of e.held) {
      const ci = L.rankInterval(h.r, h.n);
      if (!ci || !close(ci[0], h.lo, 1e-10) || !close(ci[1], h.hi, 1e-10)) ciOk = false;
    }
    say(corrOk, "the rank correlation of every pair, on the days both names have, equals scipy's spearmanr to 1e-12");
    say(pOk, "the two-sided p of every pair equals scipy's normal tail with variance 1.06 / (n - 3)");
    say(ciOk, "the 95% interval of every held pair equals the reference");
    const by = L.yekutieli(Float64Array.from(ps));
    say(by.m === e.tested && by.k === e.rejected && close(by.hm, e.hm, 1e-12) && by.cut === ps[by.order[by.k - 1]] && close(by.cut, e.cut, 1e-9), "Benjamini-Yekutieli rejects the reference's " + e.rejected + " pairs at the reference's cut");
    const got = build(input), b = got.basis;
    say(got.status === "ok" && got.v === 1 && got.sessionDate === FIX.session, "the numeric world builds");
    say(b.from === e.from && b.to === e.to && b.names === e.names.length && b.short === e.short.length && b.tested === e.tested && b.untested === e.untested && b.rejected === e.rejected &&
      b.held === e.held.length && b.against === e.against && b.unstable === e.unstable, "its counts are the reference's: names, short, tested, untested, rejected, held, against, unstable");
    say(got.t.join() === e.names.map((x) => x.t).join(), "names are listed in ticker order, the short one left out");
    say(got.bm.join() === e.names.map((x) => pct(x.beta)).join() && got.r2.join() === e.names.map((x) => pct(x.r2)).join() && got.n.join() === e.names.map((x) => x.n).join(), "beta, R squared and days are stored as rounded hundredths");
    const at = new Map(got.t.map((t, i) => [t, i]));
    const want = e.held.map((h) => [at.get(h.a), at.get(h.b), pct(h.r), pct(h.lo), pct(h.hi), pct(h.r1), pct(h.r2), h.n].join());
    say(got.pairs.map((p) => p.join()).join(";") === want.slice(0, C.PAIRS || 40).join(";"), "the strongest pairs carry r, its interval, both halves and the day count of the reference");
    const partners = new Map(got.t.map((t) => [t, []]));
    for (const h of e.held) { partners.get(h.a).push([h.b, pct(h.r)]); partners.get(h.b).push([h.a, pct(h.r)]); }
    let partnersOk = true;
    got.t.forEach((t, i) => {
      const flat = got.p[i], exp = partners.get(t).slice(0, L.RELATIONS.PARTNERS);
      if (flat.length !== exp.length * 2) partnersOk = false;
      exp.forEach(([name, r], k) => { if (got.t[flat[2 * k]] !== name || flat[2 * k + 1] !== r) partnersOk = false; });
    });
    say(partnersOk, "each name lists its strongest held partners, strongest first, five at most");
    say(partition(got.groups.map((g) => g.m.map((i) => got.t[i]))) === partition(e.groups), "the groups are scipy's average-linkage clusters cut at 0.5, three names or more");
  }

  {
    const w = FIX.worlds.groups, e = w.expect, got = build(fixtureWorld(w, FIX.session));
    say(got.basis.rejected === e.rejected && got.basis.held === e.held.length, "the group world rejects and holds what the reference does");
    say(partition(got.groups.map((g) => g.m.map((i) => got.t[i]))) === partition(e.groups), "and finds scipy's five groups");
    say(got.groups.every((g, k) => k === 0 || got.groups[k - 1].m.length >= g.m.length), "groups are listed largest first");
    say(got.g.every((gi, i) => (gi < 0 ? got.groups.every((g) => !g.m.includes(i)) : got.groups[gi].m.includes(i))), "every name points at its own group or at none");
    say(got.groups.every((g) => g.sec === -1 || got.sectors[g.sec] !== undefined), "a group's sector is one of the listed sectors or none");
    const one = got.groups[0];
    say(one.r >= 50 && one.r <= 100, "a group's average correlation is at or above the line it was merged at");
  }

  {
    const u = mulberry32(99);
    let same = true, counted = true;
    for (let k = 0; k < 250; k++) {
      const n = 12 + Math.floor(u() * 60), levels = 3 + Math.floor(u() * 9);
      const a = Float64Array.from({ length: n }, () => (u() < 0.08 ? NaN : Math.floor(u() * levels)));
      const b = Float64Array.from({ length: n }, (_, i) => (u() < 0.08 ? NaN : Math.floor(u() * levels) + (a[i] === a[i] ? a[i] * (k % 3) : 0)));
      const got = L.rankCorr(a, b), ref = spearman([...a], [...b]);
      let c = 0;
      for (let i = 0; i < n; i++) if (a[i] === a[i] && b[i] === b[i]) c++;
      if (got.n !== c) counted = false;
      if (!(got.r === ref || (got.r !== null && ref !== null && Math.abs(got.r - ref) < 1e-12))) same = false;
    }
    say(same, "with ties and gaps, the rank correlation equals the statistics leaf's mid-rank Spearman on 250 random pairs");
    say(counted, "and it counts the days both series have");
  }

  {
    const u = mulberry32(7);
    let same = true;
    for (let k = 0; k < 40; k++) {
      const n = 10 + Math.floor(u() * 14), block = Array.from({ length: n }, () => Math.floor(u() * 4));
      const S = new Float64Array(n * n);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const v = (block[i] === block[j] ? 0.45 + 0.5 * u() : -0.2 + 0.75 * u());
        S[i * n + j] = v;
        S[j * n + i] = v;
      }
      if (partition(L.averageLinkage(Float64Array.from(S), n, 0.5)) !== partition(naiveLinkage(S, n, 0.5))) same = false;
    }
    say(same, "average linkage equals a from-the-definition reference on 40 random matrices");
    const n = 6, S = new Float64Array(36);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) S[i * n + j] = (i < 3) === (j < 3) ? 0.9 : 0.4;
    say(partition(L.averageLinkage(Float64Array.from(S), n)) === "0,1,2 | 3,4,5", "two blocks that average 0.4 with each other stay two groups at the default line");
    const chain = new Float64Array(16);
    const link = (i, j, v) => { chain[i * 4 + j] = v; chain[j * 4 + i] = v; };
    link(0, 1, 0.9); link(1, 2, 0.6); link(2, 3, 0.9); link(0, 2, 0.1); link(0, 3, 0.1); link(1, 3, 0.1);
    say(partition(L.averageLinkage(Float64Array.from(chain), 4, 0.5)) === "0,1 | 2,3", "a chain is not a group: one strong link between two pairs does not merge them");
  }

  {
    const u = mulberry32(3);
    let same = true;
    for (let k = 0; k < 60; k++) {
      const n = 5 + Math.floor(u() * 200);
      const ps = Float64Array.from({ length: n }, () => (u() < 0.05 ? NaN : u() < 0.3 ? u() * 1e-3 : u()));
      const live = [...ps].filter((p) => p === p).sort((a, b) => a - b);
      let hm = 0;
      for (let i = 1; i <= live.length; i++) hm += 1 / i;
      let want = 0;
      live.forEach((p, i) => { if (p <= ((i + 1) * 0.05) / (live.length * hm)) want = i + 1; });
      const got = L.yekutieli(ps, 0.05);
      if (got.k !== want || got.m !== live.length || got.order.length !== want) same = false;
    }
    say(same, "Benjamini-Yekutieli equals a from-the-definition reference on 60 random families, untested pairs left out of the count");
    say(L.yekutieli(new Float64Array(0)).k === 0 && L.yekutieli(Float64Array.from([NaN, NaN])).m === 0, "an empty family rejects nothing");
  }

  {
    let held = 0, grouped = 0;
    for (const w of NULL_WORLDS) { const got = build(w.input); held += got.basis.held + got.basis.against; grouped += got.basis.grouped; }
    say(held === 0 && grouped === 0, "names that share only the market hold no pair and form no group, in three worlds where the market is two thirds of every move");
  }

  {
    const got = build(PLANTED.input), ref = REF.get(PLANTED), b = got.basis;
    say(b.tested === ref.tested && b.rejected === ref.rejected && b.held === ref.held.length && b.against === ref.against && b.unstable === ref.unstable, "the planted world's counts equal an independent pipeline's");
    const pairs = new Set();
    got.t.forEach((t, i) => { for (let k = 0; k < got.p[i].length; k += 2) pairs.add(key(t, got.t[got.p[i][k]])); });
    const truth = PLANTED.truth;
    let within = 0, missed = 0;
    for (const a of got.t) for (const c of got.t) if (a < c && truth.get(a) !== null && truth.get(a) === truth.get(c)) { within++; if (!ref.held.some((h) => key(h.a, h.b) === key(a, c))) missed++; }
    say(within === 43 && missed === 0, "every pair inside a planted group is held");
    say(ref.held.every((h) => truth.get(h.a) !== null && truth.get(h.a) === truth.get(h.b)), "and nothing else is");
    say(partition(got.groups.map((g) => g.m.map((i) => got.t[i]))) === partition([0, 1].map((gi) => got.t.filter((t) => truth.get(t) === gi))), "the two planted groups are found whole, with no other group");
    say(ref.unstable >= 1 && !pairs.has(key("SYF001", "SYF002")), "a pair that turns against itself in the second half is not held");
    say(ref.against >= 1 && !pairs.has(key("SYA001", "SYA002")) && got.p.every((flat) => flat.every((v, k) => k % 2 === 0 || v > 0)), "a pair that moves in opposite directions is counted and is nobody's partner");
    const apart = new Map(got.t.map((t) => [t, []]));
    for (const h of ref.apart.slice().sort((p, q) => p.r - q.r || (p.a < q.a ? -1 : p.a > q.a ? 1 : p.b < q.b ? -1 : 1))) { apart.get(h.a).push([h.b, pct(h.r)]); apart.get(h.b).push([h.a, pct(h.r)]); }
    say(got.basis.opposites === 3 && got.a.length === got.t.length && got.t.every((t, i) => { const want = apart.get(t).slice(0, 3); return got.a[i].length === want.length * 2 && want.every(([name, r], k) => got.t[got.a[i][2 * k]] === name && got.a[i][2 * k + 1] === r && r < 0); }) && got.a.some((flat) => flat.length > 0), "but each name lists the three it moves against most, the strongest first: " + ref.apart.length + " such pairs");
    say(got.pairs.every((p) => p[2] > 0 && p[5] > 0 && p[6] > 0 && p[3] <= p[2] && p[2] <= p[4]), "every listed pair is positive in the window and in each half, inside its interval");
    let lists = true;
    got.t.forEach((t, i) => {
      const mine = ref.held.filter((h) => h.a === t || h.b === t).slice(0, L.RELATIONS.PARTNERS).map((h) => (h.a === t ? h.b : h.a) + ":" + pct(h.r));
      const flat = got.p[i], seen = [];
      for (let k = 0; k < flat.length; k += 2) seen.push(got.t[flat[k]] + ":" + flat[k + 1]);
      if (seen.join() !== mine.join()) lists = false;
    });
    say(lists, "partner lists equal the independent pipeline's, name by name");
    const shuffled = { ...PLANTED.input, names: [...PLANTED.input.names].reverse() };
    say(JSON.stringify(build(shuffled)) === JSON.stringify(got), "the order the names arrive in changes nothing");
    const withMarket = { ...PLANTED.input, names: [...PLANTED.input.names, { t: "SPY", sector: null, bars: PLANTED.input.market.bars, breaks: [] }] };
    say(JSON.stringify(build(withMarket).t) === JSON.stringify(got.t), "the market fund is never one of the names");
    const late = (bars) => bars.concat([{ d: "2026-11-30", c: bars[bars.length - 1].c * 1.5 }, { d: "2026-12-01", c: bars[bars.length - 1].c * 0.5 }]);
    const future = { ...PLANTED.input, market: { ...PLANTED.input.market, bars: late(PLANTED.input.market.bars) }, names: PLANTED.input.names.map((n) => ({ ...n, bars: late(n.bars) })) };
    say(JSON.stringify(build(future)) === JSON.stringify(got), "closes dated after the session are not read");
  }

  {
    const got = build(DENSE.input), ref = REF.get(DENSE);
    say(ref.floored > 0 && got.basis.held === ref.held.length && got.basis.rejected - got.basis.held - got.basis.against - got.basis.unstable === ref.floored, "a rejected pair under 0.3 is not held: " + ref.floored + " such pairs in the dense world");
    say(got.pairs.every((p) => p[2] >= 30), "no listed pair is under the floor");
  }

  {
    const got = build(BROKEN.input), i = got.t.indexOf("SYN007");
    say(i >= 0 && got.n[i] === C.WINDOW - 2, "a break date drops the return into it and the return out of it, and the name stays");
    const ref = REF.get(BROKEN).names.find((x) => x.t === "SYN007");
    say(i >= 0 && got.bm[i] === pct(ref.beta), "and its beta is the reference's, untouched by the tenfold jump");
  }

  {
    const base = PLANTED.input;
    const thinA = build({ ...base, market: null });
    const thinB = build({ ...base, market: { ...base.market, bars: base.market.bars.slice(-100) } });
    const thinC = build({ ...base, names: base.names.slice(0, 29) });
    for (const [x, why] of [[thinA, "no market fund"], [thinB, "a market fund with 100 closes"], [thinC, "29 names"]]) {
      say(x.status === "thin" && typeof x.reason === "string" && x.reason.length > 20 && x.t.length === 0 && x.groups.length === 0 && x.pairs.length === 0 && x.v === 1, why + " is a thin payload with its reason and no row");
    }
    say(build({ ...base, names: base.names.map((n) => ({ ...n, bars: [] })) }).basis.noBars === base.names.length, "a name with no bars is counted as having none");
  }

  {
    const got = build(PLANTED.input);
    const a = L.relationsOf(got, "syg000");
    say(a.status === "ok" && a.ticker === "SYG000" && a.n === C.WINDOW && a.beta === got.bm[got.t.indexOf("SYG000")] / 100 && a.partners.length === 5 && a.partners.every((p, k) => typeof p.t === "string" && (k === 0 || a.partners[k - 1].r >= p.r)), "a name's view carries beta, R squared, days and its partners, strongest first");
    say(a.group && a.group.size === 8 && a.group.members.length === 8 && a.group.members.includes("SYG000") && a.group.r >= 0.5, "and its group with every member");
    say(a.basis.window === C.WINDOW && a.basis.market === "SPY" && a.basis.to === SESSION && a.basis.q === C.Q && a.basis.floor === C.FLOOR, "and what the figures rest on");
    const single = L.relationsOf(got, "SYN003");
    say(single.status === "ok" && single.partners.length === 0 && single.group === null, "a name nothing moves with has an empty list, not an absent view");
    say(L.relationsOf(got, "ZZZZ").status === "absent" && L.relationsOf(got, "SPY").status === "market", "a name outside the set is absent, and the market fund is named as the market");
    say(L.relationsOf(null, "SYG000").status === "pending" && L.relationsOf({ v: 0, t: [] }, "SYG000").status === "pending", "no payload, or one of another version, is pending");
    const thin = L.relationsOf(L.buildRelations({ ...PLANTED.input, market: null }), "SYG000");
    say(thin.status === "thin" && typeof thin.reason === "string", "a thin payload answers thin with its reason");
  }

  {
    let a = 77;
    const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, g = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
    const days = Array.from({ length: 127 }, (_, k) => new Date(Date.UTC(2026, 0, 5) + k * 864e5).toISOString().slice(0, 10)), factor = days.map(g), walk = (load, noise) => { let c = 100; return days.map((d, k) => ({ d, c: (c *= Math.exp(0.01 * (load * factor[k] + noise * g()))) })); };
    const input = { sessionDate: days[126], market: { t: "SPY", bars: walk(0, 1) }, names: [...Array.from({ length: 6 }, (_, k) => ({ t: "SYU10" + k, bars: walk(1, 0.4 + 0.25 * k) })), ...Array.from({ length: 6 }, (_, k) => ({ t: "SYV10" + k, bars: walk(-1, 0.4 + 0.25 * k) })), ...Array.from({ length: 24 }, (_, k) => ({ t: "SYW1" + String(k).padStart(2, "0"), bars: walk(0, 1) }))] }, got = build(input), ref = reference(input);
    const own = (t) => ref.apart.filter((h) => h.a === t || h.b === t).sort((p, q) => p.r - q.r).slice(0, 3).map((h) => [h.a === t ? h.b : h.a, pct(h.r)].join(":")).join(" ");
    say(ref.apart.length >= 20 && got.t.every((t, i) => { const mine = []; for (let k = 0; k < got.a[i].length; k += 2) mine.push(got.t[got.a[i][k]] + ":" + got.a[i][k + 1]); return mine.join(" ") === own(t); }) && got.a.filter((flat) => flat.length === 6).length >= 8, "a name with more than three opposites lists its three strongest: " + ref.apart.length + " pairs");
  }

  {
    const got = build(PLANTED.input);
    const big = JSON.parse(JSON.stringify(got));
    const size = L.relationsBytes(big);
    big.a = big.t.map((_, i) => [(i + 1) % big.t.length, -55, (i + 2) % big.t.length, -44, (i + 3) % big.t.length, -33]);
    const less = L.fitRelations(JSON.parse(JSON.stringify(big)), L.relationsBytes(big) - 40);
    say(less.basis.opposites === 2 && less.a.every((flat) => flat.length === 4 && flat[1] === -55) && JSON.stringify(less.p) === JSON.stringify(got.p), "over its byte budget a payload sheds the weakest opposite of every name before any partner");
    const cut = L.fitRelations(JSON.parse(JSON.stringify({ ...got, a: got.a.map(() => []), basis: { ...got.basis, opposites: 0 } })), size - 200);
    say(L.relationsBytes(cut) <= size - 200 && cut.basis.partners < got.basis.partners && cut.p.every((flat) => flat.length <= cut.basis.partners * 2) && cut.basis.shed >= 1, "over its byte budget a payload sheds the weakest partner of every name and says how many it kept");
    say(JSON.stringify(L.fitRelations(JSON.parse(JSON.stringify(got)), size)) === JSON.stringify(got), "inside the budget nothing is shed");
    const floor = L.fitRelations(JSON.parse(JSON.stringify(got)), 10);
    say(floor.basis.partners === 1 && floor.p.every((flat) => flat.length <= 2), "and it never sheds the last partner");
    say(L.relationsBytes(got) < L.RELATIONS.BYTES, "the planted world is inside the budget");
  }
  return out;
}

const base = battery(LEAF_MODULE);
assert.deepEqual([...base], [], "the leaf passes its own battery");
checks += base.count;

const PLANTS = [
  ["the market is not removed", [["const beta = sxy / sxx;", "const beta = 0;"]]],
  ["the residual has no intercept", [["const v = y[i] - my - beta * (m[i] - mm);", "const v = y[i] - beta * m[i];"]]],
  ["every p under the first line is taken", [["if (ps[order[i]] <= (i + 1) * step) k = i + 1;", "k = i + 1;"]]],
  ["Benjamini-Hochberg, not Yekutieli", [["  for (let i = 1; i <= m; i++) hm += 1 / i;\n  const bound", "  hm = 1;\n  const bound"]]],
  ["the halves are not checked", [["    if (r1 === null || r2 === null || Math.sign(r1) !== s || Math.sign(r2) !== s) { basis.unstable++; continue; }\n", ""]]],
  ["the second half is the whole window", [["rankCodes(series[i], masks[id], H, W)", "rankCodes(series[i], masks[id], 0, W)"]]],
  ["a break date keeps its returns", [[" || cut.has(dates[i]) || cut.has(dates[i - 1])", ""]]],
  ["tied values take the lowest rank", [["const v = i + j + 1 - n;", "const v = 2 * i + 1 - n;"]]],
  ["a pair is counted on one name's days", [["const id = book.meet(book.own[i], book.own[j]), n = book.counts[id];", "const id = book.meet(book.own[i], book.own[j]), n = book.counts[book.own[i]];"]]],
  ["the rank test's variance is 1", [["RANK_VAR: 1.06,", "RANK_VAR: 1,"]]],
  ["a pair that moves against is a partner", [["    if (r < 0) { basis.against++; apart.push({ i, j, r }); continue; }\n", ""]]],
  ["the weakest opposites listed", [["apart.sort((a, b) => a.r - b.r || a.i - b.i || a.j - b.j);", "apart.sort((a, b) => b.r - a.r || a.i - b.i || a.j - b.j);"]]],
  ["an opposite listed as a partner is", [["if (opposites[h.i].length < L.OPPOSITES * 2) opposites[h.i].push(h.j, pct(h.r));", "if (opposites[h.i].length < L.OPPOSITES * 2) opposites[h.i].push(h.j, -pct(h.r));"]]],
  ["partners shed before opposites", [["  while (apart > 0 && relationsBytes(payload) > budget) {", "  while (false) {"]]],
  ["groups by the nearest member", [["const v = (na * S[a * n + k] + nb * S[b * n + k]) / w;", "const v = Math.max(S[a * n + k], S[b * n + k]);"]]],
  ["one side of a pair is not listed", [["if (partners[h.j].length < L.PARTNERS * 2) partners[h.j].push(h.i, pct(h.r));", ""]]],
  ["a partner list holds half its names", [["if (partners[h.i].length < L.PARTNERS * 2)", "if (partners[h.i].length < L.PARTNERS)"]]],
  ["the floor is not applied", [["    if (Math.abs(r) < L.FLOOR) continue;\n", ""]]],
  ["the window reads past the session", [["(cap === null || b.d <= cap)", "(cap === null || b.d >= \"\")"]]],
  ["a short history is tested", [["if (!fit || fit.n < L.MIN_DAYS) { basis.short++; continue; }", "if (!fit) { basis.short++; continue; }"]]],
  ["a pair on too few common days is tested", [["const r = n >= L.MIN_DAYS ? codeCorr(", "const r = n >= 3 ? codeCorr("]]],
  ["hundredths are cut, not rounded", [["Number(fixedHalfUp(Math.abs(v), 0, 2))", "Math.trunc(Math.abs(v) * 100)"]]],
  ["a group needs two names", [["GROUP_MIN: 3,", "GROUP_MIN: 2,"]]],
  ["the group line is 0.3", [["GROUP_AT: 0.5,", "GROUP_AT: 0.3,"]]],
  ["the last partner is shed", [["while (keep > 1 && relationsBytes(payload) > budget) {", "while (keep > 0 && relationsBytes(payload) > budget) {"]]],
  ["the market fund is one of the names", [["const seen = new Set([basis.market]);", "const seen = new Set();"]]],
];
for (const [name, transforms] of PLANTS) {
  const L = await loadMutated(LEAF, transforms);
  let failed;
  try { failed = battery(L); } catch (error) { failed = ["threw: " + error.message]; }
  ok(failed.length > 0, `planted wrong build "${name}" is caught (${failed[0] || "NOT CAUGHT"})`);
}

{
  const w = makeWorld({ seed: 404, groups: Array.from({ length: 9 }, (_, i) => ({ size: 6 + 3 * i, load: 0.7 })), singles: 720 });
  const t0 = process.cpuUsage();
  const got = LEAF_MODULE.buildRelations(w.input);
  const cpu = process.cpuUsage(t0);
  const ms = Math.round((cpu.user + cpu.system) / 1000);
  ok(got.status === "ok" && got.basis.names === w.input.names.length && got.basis.groups === 9, "a universe of " + w.input.names.length + " names builds with its nine groups");
  ok(LEAF_MODULE.relationsBytes(got) < LEAF_MODULE.RELATIONS.BYTES, "inside the byte budget");
  ok(ms < 20000, "in bounded time");
  console.log(`  ${w.input.names.length} names, ${got.basis.tested} pairs: ${ms} ms of CPU, ${LEAF_MODULE.relationsBytes(got)} bytes, ${got.basis.held} held, ${got.basis.groups} groups`);
}

console.log(`flows-relations: ${checks} checks passed - residuals, rank correlations, the false discovery line and the groups held to numpy and scipy, to an independent pipeline on planted worlds, and ${PLANTS.length} planted wrong builds`);
