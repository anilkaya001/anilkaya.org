import { LIMITS, PAYLOADS, REGISTRY_VERSION, metricById } from "../../shared/ff-contract.js";
import { SESSIONS_PER_WEEK, bhCutoff, calibrationVerdict, expectedHitsPerNight, holdsEntry } from "../../shared/ff-stats.js";
import { HOUSE_WIRES, compileHouse } from "../../shared/ff-house.js";
import { priorSessions } from "../../shared/ff-session.js";
import { mulberry32 } from "../../shared/flows-stats.js";
import { Column, SKEW_SHIFT, SKIP_COLUMN, histColumns, parseHist, sectorBlock, skewSeries, skewShiftAt } from "./ff-metrics.mjs";

export const FF_CALIBRATION_VERSION = 1;

export const FF_CALIBRATION_KEY = PAYLOADS.calibration.key;

export const FF_CALIBRATION_CAP = PAYLOADS.calibration.maxBytes;

export const CALIBRATION = Object.freeze({
  sessions: 60,
  window: LIMITS.baselineWindow,
  skewSessions: 60,
  skewLookback: SKEW_SHIFT.recent + SKEW_SHIFT.base,
  placeboNights: 480,
  minNights: 120,
  alpha: 0.001,
  salt: "ff-calibration/1",
});

export const HIST_METRICS = Object.freeze([
  "flow.net_premium", "flow.net_premium.z20", "flow.volume.z20", "flow.pc_volume.z20", "flow.put_premium", "flow.put_premium.z20", "flow.pc_premium.z20",
]);

export const SECTOR_METRICS = Object.freeze(["sector.net_premium.z20", "sector.breadth_pos"]);

export const SKEW_METRICS = Object.freeze(["vol.rr25_med5.30d", "vol.rr25_med5.30d.x0"]);

const GROUP_OF = new Map([...HIST_METRICS.map((id) => [id, "hist"]), ...SECTOR_METRICS.map((id) => [id, "hist"]), ...SKEW_METRICS.map((id) => [id, "skew"])]);

const finite = (x) => typeof x === "number" && Number.isFinite(x);

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function permutation(n, next) {
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  return p;
}

export function timelineOf(session, length) {
  return [...priorSessions(session, length - 1)].reverse().concat(session);
}

export function planOf(wire) {
  const use = [];
  const skipped = [];
  const groups = new Set();
  for (const c of wire.clauses) {
    const g = GROUP_OF.get(c.m);
    if (g) {
      use.push(c);
      groups.add(g);
    } else skipped.push(c);
  }
  if (!use.length) return { status: "no_history", why: "no_stored_history", use, skipped };
  if (skipped.some((c) => c.kind === "anomaly")) return { status: "no_history", why: "anomaly_without_history", use, skipped };
  if (groups.size > 1) return { status: "no_history", why: "mixed_sources", use, skipped };
  return { status: "ok", why: null, group: [...groups][0], use, skipped };
}

export function nightHits(wire, use, columnOf, count) {
  const cols = use.map((c) => columnOf(c.m));
  const anomaly = use.some((c) => c.kind === "anomaly");
  const keys = [];
  const entered = [];
  let hits = 0;
  let known = 0;
  for (let j = 0; j < count; j++) {
    let entry = true;
    let allKnown = true;
    let familyKnown = true;
    let key = Infinity;
    for (let k = 0; k < use.length; k++) {
      const c = use[k];
      const v = cols[k].vals[j];
      if (v === null || v === undefined) {
        entry = false;
        allKnown = false;
        if (c.kind === "anomaly") familyKnown = false;
        continue;
      }
      if (!holdsEntry(c.op, v, c.xi)) entry = false;
      if (c.kind === "anomaly") {
        const e = c.op === ">=" ? v : -v;
        if (e < key) key = e;
      }
    }
    if (allKnown) known++;
    if (anomaly) {
      if (!familyKnown) continue;
      keys.push(key);
      if (entry) entered.push(key);
    } else if (entry) hits++;
  }
  if (!anomaly) return { m: null, known, hits };
  const fam = bhCutoff(keys, wire.q);
  if (fam.cutoff !== null) for (const key of entered) if (key >= fam.cutoff) hits++;
  return { m: keys.length, known, hits };
}

function tally() {
  return { nights: 0, hits: 0, nightsHit: 0, maxNight: 0, expected: 0, sizes: [] };
}

function median(list) {
  if (!list.length) return null;
  const v = list.slice().sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

const expectedMemo = new Map();

function expectedFor(m, pThr, q) {
  const key = m + "|" + pThr + "|" + q;
  if (!expectedMemo.has(key)) {
    if (expectedMemo.size > 4096) expectedMemo.clear();
    expectedMemo.set(key, expectedHitsPerNight(m, pThr, q));
  }
  return expectedMemo.get(key);
}

function add(t, wire, r) {
  const size = r.m === null ? r.known : r.m;
  if (!(size > 0)) return;
  t.nights++;
  t.hits += r.hits;
  if (r.hits > 0) t.nightsHit++;
  if (r.hits > t.maxNight) t.maxNight = r.hits;
  t.sizes.push(size);
  if (r.m !== null && wire.pThr !== null) t.expected += expectedFor(r.m, wire.pThr, wire.q);
}

function histWorld({ universe, histOf }) {
  const order = [];
  const hists = [];
  const sectorOf = [];
  universe.t.forEach((t, u) => {
    const h = parseHist(histOf(t));
    if (!h) return;
    order.push(t);
    hists.push(h);
    const k = universe.sec && Number.isInteger(universe.sec[u]) ? universe.sec[u] : null;
    sectorOf.push(k !== null && universe.sectors && typeof universe.sectors[k] === "string" ? universe.sectors[k] : null);
  });
  return { order, hists, sectorOf };
}

function histNight(world, today, days, wantName, wantSector) {
  const n = world.order.length;
  const cols = {};
  for (const id of HIST_METRICS) cols[id] = wantName.has(id) ? new Column(id, n) : SKIP_COLUMN;
  const views = new Array(n);
  for (let j = 0; j < n; j++) {
    const h = world.hists[j];
    const view = { asOf: today, np: h.np, vol: h.vol, pc: h.pc, cp: h.cp, pp: h.pp };
    views[j] = view;
    if (wantName.size) histColumns(today, days, view, cols, j);
  }
  const sect = wantSector ? sectorBlock(today, days, world.order, world.sectorOf, views) : null;
  const sectCols = sect ? Object.fromEntries(sect.columns.map((c) => [c.id, c])) : {};
  return { cols, count: n, sectCols, sectCount: sect ? sect.names.length : 0 };
}

function skewWorld({ universe, cardXOf }) {
  const series = [];
  for (const t of universe.t) {
    const s = skewSeries(cardXOf(t));
    if (s) series.push(s.at);
  }
  return { series };
}

function skewNight(world, today, before) {
  const n = world.series.length;
  const level = new Column("vol.rr25_med5.30d", n);
  const flip = new Column("vol.rr25_med5.30d.x0", n);
  const sessionsBefore = () => before;
  for (let j = 0; j < n; j++) {
    const r = skewShiftAt(world.series[j], today, sessionsBefore);
    if (finite(r.level)) level.put(j, r.level);
    else level.miss(j, r.reason || "missing");
    if (r.flip === 0 || r.flip === 1) flip.put(j, r.flip);
    else flip.miss(j, r.reason || "missing");
  }
  return { cols: { [level.id]: level, [flip.id]: flip }, count: n };
}

function subjectOf(plan) {
  return plan.use.every((c) => metricById(c.m).subject === "sector") ? "sector" : "ticker";
}

function run(plans, group, timeline, lookback, orders, nightOf) {
  for (const { order, into } of orders) {
    const dates = order.map((i) => timeline[i]);
    for (let i = lookback; i < dates.length; i++) {
      const before = [];
      for (let k = 1; k <= lookback; k++) before.push(dates[i - k]);
      const night = nightOf(dates[i], before);
      for (const p of plans) {
        if (p.plan.group !== group) continue;
        const sector = subjectOf(p.plan) === "sector";
        const columnOf = (id) => (sector ? night.sectCols[id] : night.cols[id]);
        if (p.plan.use.some((c) => !columnOf(c.m))) continue;
        add(p[into], p.wire, nightHits(p.wire, p.plan.use, columnOf, sector ? night.sectCount : night.count));
      }
    }
  }
}

export function ordersOf(length, shuffles, next) {
  const out = [{ order: Array.from({ length }, (_, i) => i), into: "replay" }];
  for (let r = 0; r < shuffles; r++) out.push({ order: permutation(length, next), into: "placebo" });
  return out;
}

export function verdictOf({ control, nights, hits, expected }, alpha = CALIBRATION.alpha, minNights = CALIBRATION.minNights) {
  if (nights < minNights) return { status: "warming", verdict: null, p: null };
  if (control !== "bh") return { status: "ok", verdict: null, p: null };
  const v = calibrationVerdict({ mu0: expected, placebo: hits }, alpha);
  return { status: "ok", verdict: v.suspended ? "outside" : "inside", p: v.p };
}

const round = (x, digits) => (finite(x) ? Number(x.toFixed(digits)) : null);

function entryOf(p, limits) {
  const { wire, plan } = p;
  const base = { control: wire.control, template: p.template, skipped: plan.skipped.map((c) => c.m) };
  if (plan.status !== "ok") return { ...base, status: plan.status, why: plan.why };
  const t = p.placebo;
  const v = verdictOf({ control: wire.control, nights: t.nights, hits: t.hits, expected: t.expected }, limits.alpha, limits.minNights);
  const perWeek = (count) => (t.nights ? round((SESSIONS_PER_WEEK * count) / t.nights, 4) : null);
  return {
    ...base,
    status: v.status,
    why: v.status === "warming" ? "few_nights" : null,
    nights: t.nights,
    size: median(t.sizes),
    placebo: t.hits,
    nightsHit: t.nightsHit,
    maxNight: t.maxNight,
    rate: perWeek(t.hits),
    expected: wire.control === "bh" ? round(t.expected, 4) : null,
    budget: wire.control === "bh" ? perWeek(t.expected) : null,
    p: v.p === null ? null : Number(v.p.toPrecision(4)),
    verdict: v.verdict,
    replay: { nights: p.replay.nights, hits: p.replay.hits, nightsHit: p.replay.nightsHit },
  };
}

export function buildCalibration({ sessionDate, generatedAt, universe, histOf, cardXOf, wires = HOUSE_WIRES, limits = CALIBRATION }) {
  if (typeof sessionDate !== "string" || !DAY_RE.test(sessionDate)) throw new TypeError("ff-calibrate: the session is a date");
  if (!universe || universe.status !== "ok" || !Array.isArray(universe.t) || !universe.t.length) {
    return { payload: null, reason: "universe_unavailable", stats: null };
  }
  const plans = wires.map((entry) => {
    const wire = compileHouse(entry);
    return { wire, template: entry.template, plan: planOf(wire), placebo: tally(), replay: tally() };
  });
  const live = plans.filter((p) => p.plan.status === "ok");
  const seed = seedOf(limits.salt + "|" + sessionDate);
  const next = mulberry32(seed);
  const shuffles = {};

  const histPlans = live.filter((p) => p.plan.group === "hist");
  if (histPlans.length) {
    const world = histWorld({ universe, histOf });
    const timeline = timelineOf(sessionDate, limits.sessions + limits.window);
    const perShuffle = timeline.length - limits.window;
    const count = Math.ceil(limits.placeboNights / perShuffle);
    shuffles.hist = count;
    const wantName = new Set();
    let wantSector = false;
    for (const p of histPlans) {
      for (const c of p.plan.use) {
        if (HIST_METRICS.includes(c.m)) wantName.add(c.m);
        else wantSector = true;
      }
    }
    const orders = ordersOf(timeline.length, count, next);
    if (world.order.length) run(histPlans, "hist", timeline, limits.window, orders, (today, before) => histNight(world, today, before, wantName, wantSector));
  }

  const skewPlans = live.filter((p) => p.plan.group === "skew");
  if (skewPlans.length) {
    const world = skewWorld({ universe, cardXOf });
    const timeline = timelineOf(sessionDate, limits.skewSessions);
    const lookback = limits.skewLookback - 1;
    const perShuffle = timeline.length - lookback;
    const count = Math.ceil(limits.placeboNights / perShuffle);
    shuffles.skew = count;
    const orders = ordersOf(timeline.length, count, next);
    if (world.series.length) run(skewPlans, "skew", timeline, lookback, orders, (today, before) => skewNight(world, today, before));
  }

  const out = {};
  for (const p of plans) out[p.wire.id + "@" + p.wire.version] = entryOf(p, limits);
  const payload = {
    v: FF_CALIBRATION_VERSION,
    sessionDate,
    generatedAt,
    registryVersion: REGISTRY_VERSION,
    method: {
      sessions: limits.sessions, window: limits.window, skewSessions: limits.skewSessions, skewLookback: limits.skewLookback,
      shuffles, minNights: limits.minNights, alpha: limits.alpha, seed,
    },
    wires: out,
  };
  const bytes = JSON.stringify(payload).length;
  if (bytes > FF_CALIBRATION_CAP) throw new RangeError("ff-calibration is " + bytes + " bytes, over its " + FF_CALIBRATION_CAP + " byte cap");
  const stats = {
    bytes, wires: plans.length,
    measured: Object.values(out).filter((w) => w.status === "ok").length,
    outside: Object.entries(out).filter(([, w]) => w.verdict === "outside").map(([k]) => k),
  };
  return { payload, reason: null, stats };
}
