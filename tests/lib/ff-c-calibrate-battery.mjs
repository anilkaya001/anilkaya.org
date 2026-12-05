import { LIMITS, PAYLOADS, REGISTRY_VERSION, metricById } from "../../shared/ff-contract.js";
import { HOUSE_WIRES, compileHouse } from "../../shared/ff-house.js";
import { compileWire } from "../../shared/ff-grammar.js";
import { expectedHitsPerNight } from "../../shared/ff-stats.js";
import { makeHist, median, priorDays, quant, withPremium, zOracle } from "./ff-c-kit.mjs";
import { skewOracle } from "./ff-c-legs-battery.mjs";

const SESSION = "2026-08-24";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

function fnv(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(n, next) {
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

export function upperTail5(t) {
  if (t < 0) return 1 - upperTail5(-t);
  const theta = Math.atan(t / Math.sqrt(5));
  const c = Math.cos(theta);
  const area = (2 / Math.PI) * (theta + Math.sin(theta) * c * (1 + (2 / 3) * c * c));
  return (1 - area) / 2;
}

export function bhRejected(keys, q) {
  const m = keys.length;
  const ps = keys.map((k) => upperTail5(k / 100));
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  let last = -1;
  for (let r = 1; r <= m; r++) if (order[r - 1][0] <= (r * q) / m) last = r;
  const out = new Set();
  for (let r = 1; r <= last; r++) out.add(order[r - 1][1]);
  if (last > 0) {
    const bar = order[last - 1][0];
    ps.forEach((p, i) => {
      if (p <= bar) out.add(i);
    });
  }
  return out;
}

function poissonTail(k, mu) {
  if (k <= 0) return 1;
  let term = Math.exp(-mu);
  let below = 0;
  for (let i = 0; i < k; i++) {
    below += term;
    term = (term * mu) / (i + 1);
  }
  return Math.max(0, 1 - below);
}

function gauss(next) {
  const u = Math.max(next(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
}

function world({ seed = 7, names = 40, heavy = false, gaps = false } = {}) {
  const next = generator(seed);
  const days = [...priorDays(SESSION, 79), SESSION];
  const skewDays = days.slice(-60);
  const t = Array.from({ length: names }, (_, i) => "SYC" + String(100 + i));
  const hist = {};
  const cardX = {};
  const raw = {};
  t.forEach((name, j) => {
    const scale = 200000 * (1 + (j % 7));
    const np = days.map(() => {
      const v = scale * gauss(next) + scale * 0.3;
      return heavy && next() < 0.06 ? v * 400 : Math.round(v);
    });
    const cp = days.map(() => Math.round(Math.exp(14 + 0.4 * gauss(next))));
    const pp = days.map(() => {
      const v = Math.exp(13.6 + 0.4 * gauss(next));
      return Math.round(heavy && next() < 0.06 ? v * 80 : v);
    });
    if (gaps && j % 9 === 0) for (let i = 3; i < days.length; i += 11) np[i] = null;
    hist[name] = withPremium(makeHist(SESSION, days, np, days.map(() => 40000), days.map(() => 1)), cp, pp);
    hist[name].volume.np = { s: 0, x: np };
    const shift = j < 3;
    const callMinusPut = skewDays.map((_, i) => (shift ? (i < 54 ? -3 : 3) : -2) + 0.2 * gauss(next));
    cardX[name] = { sessionDate: SESSION, skew: { status: "ok", series: { d: skewDays, rr25: callMinusPut.map((v) => -v / 100) } } };
    raw[name] = { np, cp, pp, skew: callMinusPut };
  });
  const universe = { status: "ok", sessionDate: SESSION, t, sec: t.map((_, j) => j % 4), sectors: ["Alpha", "Beta", "Gamma", "Delta"] };
  return { universe, days, skewDays, t, raw, histOf: (name) => hist[name] || null, cardXOf: (name) => cardX[name] || null };
}

function decodeLog(v) {
  if (!isNum(v) || v < 0) return null;
  if (v === 0) return 0;
  return Math.pow(10, Math.max(1, Math.round(1000 * Math.log10(v))) / 1000);
}

function oracleRun(W, wireId, orders) {
  const wire = compileHouse(HOUSE_WIRES.find((w) => w.id === wireId));
  const spec = (id) => metricById(id).baseline;
  const maps = W.t.map((name) => {
    const r = W.raw[name];
    const m = (list, f = (v) => v) => new Map(W.days.map((d, i) => [d, f(list[i])]).filter(([, v]) => isNum(v)));
    const pp = m(r.pp, decodeLog);
    const cp = m(r.cp, decodeLog);
    const ratio = new Map();
    for (const [d, v] of pp) if (cp.get(d) >= 25000 && v >= 25000) ratio.set(d, v / cp.get(d));
    return { np: m(r.np), pp, cp, ratio };
  });
  const tallies = { placebo: { nights: 0, hits: 0, nightsHit: 0, maxNight: 0, expected: 0 }, replay: { nights: 0, hits: 0, nightsHit: 0, maxNight: 0, expected: 0 } };
  for (const { order, into } of orders) {
    const dates = order.map((i) => W.days[i]);
    for (let i = 20; i < dates.length; i++) {
      const today = dates[i];
      const base = dates.slice(i - 20, i);
      const keys = [];
      const entered = [];
      const zOf = (id, x, series) => {
        if (!isNum(x)) return null;
        const o = zOracle(x, series, today, spec(id), base);
        return o.reason ? null : quant(o.z, id);
      };
      if (wireId === "h-t01") {
        maps.forEach((s) => {
          const z = zOf("flow.net_premium.z20", s.np.get(today), s.np);
          if (z === null) return;
          keys.push(z);
          entered.push(z >= 300);
        });
      } else if (wireId === "h-t04") {
        maps.forEach((s) => {
          const pp = s.pp.get(today);
          const z1 = zOf("flow.put_premium.z20", pp, s.pp);
          const z2 = s.ratio.has(today) ? zOf("flow.pc_premium.z20", s.ratio.get(today), s.ratio) : null;
          if (z1 === null || z2 === null) return;
          keys.push(Math.min(z1, z2));
          entered.push(z1 >= 250 && z2 >= 250 && isNum(pp) && quant(pp, "flow.put_premium") >= quant(2000000, "flow.put_premium"));
        });
      } else if (wireId === "h-t08") {
        for (let k = 0; k < W.universe.sectors.length; k++) {
          const members = maps.filter((s, j) => W.universe.sec[j] === k && isNum(s.np.get(today)) && base.filter((d) => isNum(s.np.get(d))).length >= 18);
          if (members.length < LIMITS.minConstituents) continue;
          const total = (d) => {
            let sum = 0;
            for (const s of members) {
              if (!isNum(s.np.get(d))) return null;
              sum += s.np.get(d);
            }
            return sum;
          };
          const series = new Map(base.map((d) => [d, total(d)]).filter(([, v]) => v !== null));
          const z = zOf("sector.net_premium.z20", total(today), series);
          if (z === null) continue;
          const breadth = quant(members.filter((s) => s.np.get(today) > 0).length / members.length, "sector.breadth_pos");
          keys.push(z);
          entered.push(z >= 200 && breadth >= quant(0.6, "sector.breadth_pos"));
        }
      }
      if (!keys.length) continue;
      const rejected = bhRejected(keys, wire.q);
      let hits = 0;
      keys.forEach((_, j) => {
        if (rejected.has(j) && entered[j]) hits++;
      });
      const T = tallies[into];
      T.nights++;
      T.hits += hits;
      if (hits) T.nightsHit++;
      T.maxNight = Math.max(T.maxNight, hits);
      T.expected += expectedHitsPerNight(keys.length, wire.pThr, wire.q);
    }
  }
  return tallies;
}

function ordersLike(session, salt) {
  const next = generator(fnv(salt + "|" + session));
  const hist = [{ order: Array.from({ length: 80 }, (_, i) => i), into: "replay" }];
  for (let r = 0; r < 8; r++) hist.push({ order: shuffled(80, next), into: "placebo" });
  const skew = [{ order: Array.from({ length: 60 }, (_, i) => i), into: "replay" }];
  for (let r = 0; r < 14; r++) skew.push({ order: shuffled(60, next), into: "placebo" });
  return { hist, skew };
}

const customWire = (id, clauses, control) => compileWire({
  id, layer: "house", version: 1, title: id, sentence: id,
  body: { v: 1, cadence: "nightly", scope: { kind: "universe" }, all: clauses, persist: 1, cooldown: { unit: "session", n: 5 } },
  control,
});

export function calibrateBattery(M, R) {
  const C = M.calibrate;

  R.eq(C.seedOf("ff-calibration/1|2026-08-24"), fnv("ff-calibration/1|2026-08-24"), "seed: FNV-1a over the salt and the session");
  R.ok(C.seedOf("a|2026-08-24") !== C.seedOf("a|2026-08-25"), "seed: another session, another seed");
  const g1 = generator(99);
  const g2 = generator(99);
  const p1 = C.permutation(30, g1);
  R.eq(p1, shuffled(30, g2), "permutation: Fisher and Yates from the high index down, on the seeded generator");
  R.eq([...p1].sort((a, b) => a - b), Array.from({ length: 30 }, (_, i) => i), "permutation: every index once");
  R.eq(C.timelineOf(SESSION, 81), [...priorDays(SESSION, 80), SESSION], "timeline: the sessions that end at the session, oldest first");
  const ord = C.ordersOf(5, 3, generator(1));
  R.eq([ord.length, ord[0].into, ord[0].order, ord.slice(1).map((o) => o.into)], [4, "replay", [0, 1, 2, 3, 4], ["placebo", "placebo", "placebo"]], "orders: the real order once for the replay, then the shuffles for the placebo");
  R.ok(ord.slice(1).some((o) => o.order.join() !== "0,1,2,3,4"), "orders: a placebo order is shuffled");

  const plan = (id) => C.planOf(compileHouse(HOUSE_WIRES.find((w) => w.id === id)));
  R.eq([plan("h-t01").status, plan("h-t01").group, plan("h-t01").skipped.map((c) => c.m)], ["ok", "hist", ["earn.confirmed", "earn.sessions", "earn.sessions"]], "plan: the run-up wire replays its anomaly and skips the report clauses");
  R.eq([plan("h-t04").status, plan("h-t04").group, plan("h-t04").skipped.length], ["ok", "hist", 0], "plan: the hedge wire replays whole");
  R.eq([plan("h-t06").status, plan("h-t06").group], ["ok", "skew"], "plan: the skew wire replays on the stored skew series");
  R.eq([plan("h-t08").status, plan("h-t08").group], ["ok", "hist"], "plan: the sector wire replays on the summed history");
  for (const id of ["h-t02", "h-t03", "h-t05", "h-t07a", "h-t07b"]) R.eq([plan(id).status, plan(id).why], ["no_history", "no_stored_history"], "plan: no stored history for " + id);
  const half = C.planOf(customWire("x-half", [{ m: "vol.iv.30d.zvov", op: ">=", x: 2 }, { m: "flow.put_premium", op: ">=", x: 1000000 }]));
  R.eq([half.status, half.why], ["no_history", "anomaly_without_history"], "plan: a wire whose anomaly has no stored history is not calibrated on its facts alone");
  const mixed = C.planOf(customWire("x-mixed", [{ m: "flow.net_premium.z20", op: ">=", x: 3 }, { m: "vol.rr25_med5.30d", op: ">=", x: 1 }]));
  R.eq([mixed.status, mixed.why], ["no_history", "mixed_sources"], "plan: a wire across two histories is not replayed on one shuffle");

  const rnd = generator(4242);
  const t01 = compileHouse(HOUSE_WIRES.find((w) => w.id === "h-t01"));
  const t04 = compileHouse(HOUSE_WIRES.find((w) => w.id === "h-t04"));
  const t06 = compileHouse(HOUSE_WIRES.find((w) => w.id === "h-t06"));
  for (let trial = 0; trial < 160; trial++) {
    const n = 1 + Math.floor(rnd() * 60);
    const zCol = () => Array.from({ length: n }, () => (rnd() < 0.12 ? null : Math.round((rnd() < 0.1 ? 600 + rnd() * 900 : (rnd() - 0.5) * 500))));
    const cols = {
      "flow.net_premium.z20": { vals: zCol() }, "flow.put_premium.z20": { vals: zCol() }, "flow.pc_premium.z20": { vals: zCol() },
      "flow.put_premium": { vals: Array.from({ length: n }, () => (rnd() < 0.1 ? null : quant(rnd() * 5000000, "flow.put_premium"))) },
      "vol.rr25_med5.30d.x0": { vals: Array.from({ length: n }, () => (rnd() < 0.2 ? null : rnd() < 0.3 ? 1 : 0)) },
      "vol.rr25_med5.30d": { vals: Array.from({ length: n }, () => (rnd() < 0.1 ? null : Math.round((rnd() - 0.3) * 40))) },
    };
    const columnOf = (id) => cols[id];
    const a = C.nightHits(t01, C.planOf(t01).use, columnOf, n);
    const keysA = [];
    const entA = [];
    cols["flow.net_premium.z20"].vals.forEach((z) => {
      if (z === null) return;
      keysA.push(z);
      entA.push(z >= 300);
    });
    const rejA = bhRejected(keysA, t01.q);
    R.eq([a.m, a.hits], [keysA.length, keysA.filter((_, j) => rejA.has(j) && entA[j]).length], "night: one anomaly clause, the family test then the threshold, trial " + trial);
    const b = C.nightHits(t04, C.planOf(t04).use, columnOf, n);
    const keysB = [];
    const entB = [];
    let knownB = 0;
    for (let j = 0; j < n; j++) {
      const z1 = cols["flow.put_premium.z20"].vals[j];
      const z2 = cols["flow.pc_premium.z20"].vals[j];
      const lv = cols["flow.put_premium"].vals[j];
      if (z1 !== null && z2 !== null && lv !== null) knownB++;
      if (z1 === null || z2 === null) continue;
      keysB.push(Math.min(z1, z2));
      entB.push(z1 >= 250 && z2 >= 250 && lv !== null && lv >= quant(2000000, "flow.put_premium"));
    }
    const rejB = bhRejected(keysB, t04.q);
    R.eq([b.m, b.known, b.hits], [keysB.length, knownB, keysB.filter((_, j) => rejB.has(j) && entB[j]).length], "night: two anomaly clauses take the smaller z into the family, the fact filters after, trial " + trial);
    const c = C.nightHits(t06, C.planOf(t06).use, columnOf, n);
    let hitsC = 0;
    let knownC = 0;
    for (let j = 0; j < n; j++) {
      const f = cols["vol.rr25_med5.30d.x0"].vals[j];
      const l = cols["vol.rr25_med5.30d"].vals[j];
      if (f !== null && l !== null) knownC++;
      if (f === 1 && l !== null && l >= 5) hitsC++;
    }
    R.eq([c.m, c.known, c.hits], [null, knownC, hitsC], "night: a fact wire counts the names where every clause is known and true, trial " + trial);
  }

  R.eq(C.verdictOf({ control: "bh", nights: 119, hits: 0, expected: 6 }), { status: "warming", verdict: null, p: null }, "verdict: under 120 placebo nights is warming");
  R.eq(C.verdictOf({ control: "fact", nights: 500, hits: 40, expected: 0 }), { status: "ok", verdict: null, p: null }, "verdict: a fact wire has no verdict");
  for (const [hits, expected] of [[26, 26.5], [44, 26.5], [45, 26.5], [46, 26.5], [60, 26.5], [0, 26.5], [3, 0.5], [5, 0.5], [6, 0.5]]) {
    const v = C.verdictOf({ control: "bh", nights: 480, hits, expected });
    const p = poissonTail(hits, expected);
    R.ok(Math.abs(v.p - p) < 1e-9, "verdict: the Poisson upper tail at " + hits + " against " + expected);
    R.eq(v.verdict, p < 0.001 ? "outside" : "inside", "verdict: outside under one in a thousand, " + hits + " against " + expected);
  }

  const W = world();
  const input = (w, over = {}) => ({ sessionDate: SESSION, generatedAt: "2026-08-24T22:30:00.000Z", universe: w.universe, histOf: w.histOf, cardXOf: w.cardXOf, ...over });
  const built = C.buildCalibration(input(W));
  const P = built.payload;
  R.ok(P && built.reason === null, "build: a payload");
  R.eq(Object.keys(P), PAYLOADS.calibration.top, "build: the contract's top-level keys, in its order");
  R.eq([P.v, P.sessionDate, P.registryVersion], [1, SESSION, REGISTRY_VERSION], "build: version, session and registry version");
  R.ok(JSON.stringify(P).length <= PAYLOADS.calibration.maxBytes, "build: under the byte cap");
  R.eq(Object.keys(P.wires), HOUSE_WIRES.map((w) => w.id + "@" + w.version), "build: every house wire, by id and version");
  R.eq(P.method, { sessions: 60, window: 20, skewSessions: 60, skewLookback: 25, shuffles: { hist: 8, skew: 14 }, minNights: 120, alpha: 0.001, seed: fnv("ff-calibration/1|" + SESSION) }, "build: the method is stated in the payload");
  R.eq(JSON.stringify(C.buildCalibration(input(W)).payload), JSON.stringify(P), "build: the same inputs give the same payload, byte for byte");

  const orders = ordersLike(SESSION, "ff-calibration/1");
  for (const id of ["h-t01", "h-t04", "h-t08"]) {
    const want = oracleRun(W, id, orders.hist);
    const got = P.wires[id + "@2"];
    R.eq([got.status, got.nights, got.placebo, got.nightsHit, got.maxNight], ["ok", want.placebo.nights, want.placebo.hits, want.placebo.nightsHit, want.placebo.maxNight], "build: placebo nights and firings recomputed independently for " + id);
    R.eq(got.replay, { nights: want.replay.nights, hits: want.replay.hits, nightsHit: want.replay.nightsHit }, "build: the real-order replay recomputed independently for " + id);
    R.eq(got.expected, Number(want.placebo.expected.toFixed(4)), "build: the firings the registered null expects for " + id);
    R.eq(got.budget, Number(((5 * want.placebo.expected) / want.placebo.nights).toFixed(4)), "build: the budget is the expectation as a weekly rate for " + id);
    R.eq(got.rate, Number(((5 * want.placebo.hits) / want.placebo.nights).toFixed(4)), "build: the placebo rate is firings a week for " + id);
    R.eq(got.verdict, poissonTail(want.placebo.hits, want.placebo.expected) < 0.001 ? "outside" : "inside", "build: the verdict for " + id);
    R.eq(got.nights, 480, "build: eight shuffles of sixty nights for " + id);
  }
  R.eq(P.wires["h-t01@2"].verdict, "inside", "build: on a world with ordinary tails the run-up wire is inside its budget");
  R.eq(P.wires["h-t01@2"].size, 40, "build: the family is every name with a value");
  R.eq(P.wires["h-t08@2"].size, 4, "build: the sector family is the sectors");
  R.eq(P.wires["h-t01@2"].skipped, ["earn.confirmed", "earn.sessions", "earn.sessions"], "build: the clauses that could not be replayed are named");

  const skewWant = { placebo: { nights: 0, hits: 0 }, replay: { nights: 0, hits: 0, nightsHit: 0 } };
  for (const { order, into } of orders.skew) {
    const dates = order.map((i) => W.skewDays[i]);
    if (into !== "replay") continue;
    for (let i = 24; i < dates.length; i++) {
      let hits = 0;
      let known = 0;
      for (const name of W.t) {
        const o = skewOracle({ d: W.skewDays, rr25: W.raw[name].skew.map((v) => -v / 100) }, dates[i]);
        if (o.level !== null && o.flip !== null) known++;
        if (o.flip === 1 && quant(o.level, "vol.rr25_med5.30d") >= 5) hits++;
      }
      if (!known) continue;
      skewWant.replay.nights++;
      skewWant.replay.hits += hits;
      if (hits) skewWant.replay.nightsHit++;
    }
  }
  const t6 = P.wires["h-t06@2"];
  R.eq(t6.replay, skewWant.replay, "build: the skew wire's real-order replay recomputed independently");
  R.ok(t6.replay.hits >= 3 * 3, "build: three names that change level six sessions ago fire on the nights after the change");
  R.eq([t6.status, t6.control, t6.budget, t6.expected, t6.verdict, t6.nights], ["ok", "fact", null, null, null, 14 * 36], "build: a fact wire has placebo nights and no budget or verdict");
  R.ok(t6.placebo / t6.nights < 0.2 * (t6.replay.hits / t6.replay.nights), "build: shuffled, the level change is scattered, so the placebo rate a night is far under the real one");

  const H = world({ heavy: true });
  const heavy = C.buildCalibration(input(H)).payload;
  R.eq(heavy.wires["h-t01@2"].verdict, "outside", "build: tails far heavier than the registered null put the run-up wire outside its budget");
  R.ok(heavy.wires["h-t01@2"].rate > 5 * heavy.wires["h-t01@2"].budget, "build: and by a wide margin");
  R.eq(heavy.wires["h-t04@2"].verdict, "outside", "build: and the hedge wire");
  R.eq(C.buildCalibration(input(H)).stats.outside.includes("h-t01@2"), true, "build: the wires outside are named in the summary");

  const G = world({ gaps: true });
  const gappy = C.buildCalibration(input(G)).payload;
  const wantG = oracleRun(G, "h-t01", orders.hist);
  R.eq([gappy.wires["h-t01@2"].placebo, gappy.wires["h-t01@2"].expected], [wantG.placebo.hits, Number(wantG.placebo.expected.toFixed(4))], "build: names with missing sessions leave the family on the nights they cannot be read");
  const wantG8 = oracleRun(G, "h-t08", orders.hist);
  R.eq([gappy.wires["h-t08@2"].nights, gappy.wires["h-t08@2"].placebo], [wantG8.placebo.nights, wantG8.placebo.hits], "build: a sector whose constituents have gaps is summed over the names with a full baseline only");

  const other = C.buildCalibration(input(W, { sessionDate: "2026-08-21" })).payload;
  R.ok(other.method.seed !== P.method.seed, "build: another session draws other shuffles");

  const empty = C.buildCalibration(input(W, { histOf: () => null, cardXOf: () => null })).payload;
  R.eq([empty.wires["h-t01@2"].status, empty.wires["h-t01@2"].why, empty.wires["h-t01@2"].nights], ["warming", "few_nights", 0], "build: with no stored history a replayable wire is warming, not inside");
  R.eq([empty.wires["h-t06@2"].status, empty.wires["h-t06@2"].nights], ["warming", 0], "build: and so is the skew wire");
  R.eq(empty.wires["h-t01@2"].verdict, null, "build: a warming wire has no verdict");

  const old = C.buildCalibration(input(W, { histOf: (name) => {
    const h = W.histOf(name);
    const { lcp, lpp, ...volume } = h.volume;
    void lcp;
    void lpp;
    return { ...h, volume };
  } })).payload;
  R.eq([old.wires["h-t04@2"].status, old.wires["h-t04@2"].nights], ["warming", 0], "build: a history written before the premium columns leaves the hedge wire warming");
  R.eq(old.wires["h-t01@2"].placebo, P.wires["h-t01@2"].placebo, "build: and the run-up wire unchanged");

  const none = C.buildCalibration(input(W, { universe: { status: "unavailable", t: [] } }));
  R.eq([none.payload, none.reason], [null, "universe_unavailable"], "build: no universe, no payload");
  let threw = false;
  try {
    C.buildCalibration(input(W, { sessionDate: "x" }));
  } catch {
    threw = true;
  }
  R.ok(threw, "build: a bad session throws");
  const many = Array.from({ length: 900 }, (_, i) => ({ ...HOUSE_WIRES.find((w) => w.id === "h-t02"), id: "h-many-" + String(i).padStart(4, "0") }));
  let over = null;
  try {
    C.buildCalibration(input(W, { wires: many }));
  } catch (error) {
    over = error;
  }
  R.ok(over instanceof RangeError, "build: a payload over the cap is refused, never written long");
  void median;
}
