import { UNIVERSE_COLUMNS } from "../../shared/flows-cross.js";

export const mulberry = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const SECTOR_NAMES = ["Technology", "Consumer Cyclical", "Communication Services", "Industrials", "Healthcare", "Consumer Defensive", "Financial Services", "Energy", "Basic Materials", "Utilities", "Real Estate"];

export const tickerAt = (i) => "SY" + String.fromCharCode(65 + (Math.floor(i / 800) % 26)) + String(100 + (i % 800));

const UNIT = Object.fromEntries(UNIVERSE_COLUMNS.map((c) => [c.key, [c.unit, c.scale]]));

export function drawer(seed) {
  const u = mulberry(seed);
  const z = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  const t3 = () => z() / Math.sqrt((z() ** 2 + z() ** 2 + z() ** 2) / 3);
  const int = (n) => Math.floor(u() * n);
  return { u, z, t3, int, pick: (list) => list[int(list.length)], chance: (p) => u() < p };
}

const clip = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function drawName(d, market) {
  const cap = Math.exp(23.6 + 1.6 * d.z()), sig = clip(0.0245 * Math.exp(0.42 * d.z() - 0.12 * (Math.log(cap) - 23.6)), 0.004, 0.09);
  const iv = clip(sig * Math.sqrt(252) * Math.exp(0.18 * d.z()) * 1.02, 0.05, 2), rv = clip(sig * Math.sqrt(252) * Math.exp(0.32 * d.z()), 0.03, 2.4);
  const chg = Math.expm1(sig * (market + 0.9 * d.t3())), tilt = clip(0.02 + 0.24 * d.t3() * 0.7, -1, 1), ivp = clip(Math.round(100 * d.u() ** 2), 0, 100);
  return {
    px: clip(Math.exp(4.2 + 1.1 * d.z()), 5, 3000), chg: clip(chg, -0.6, 0.9), mcap: cap, iv30: iv, iv30p: iv * Math.exp(0.05 * d.z()), ivp,
    ts: clip(-0.1 + 0.07 * d.t3(), -0.6, 0.8), fs: clip(-0.04 + 0.05 * d.t3(), -0.4, 0.4), dIv1d: clip(-0.018 + 0.025 * d.t3(), -0.5, 0.5), dIv1w: clip(-0.03 + 0.045 * d.t3(), -1.1, 0.6),
    dIv1m: clip(0.05 * d.t3(), -1, 1), rv20: rv, vrp: iv - rv, vrpPost: 0.1 * d.z(), erq: clip(0.92 * Math.exp(0.35 * d.z()), 0.01, 5), gexAdv: clip(0.008 + 0.02 * d.t3(), -0.5, 0.9), gexRatio: 1,
    dDelta: clip(0.018 * d.t3(), -0.7, 0.7), dGamma: clip(0.0002 * d.t3(), -0.01, 0.01), dVega: clip(0.00004 * d.t3(), -0.002, 0.005), si: clip(0.05 * Math.exp(0.85 * d.z()), 0.004, 0.7),
    ins3m: d.chance(0.45) ? 0 : clip(-0.0004 * Math.exp(1.6 * d.z()) + (d.chance(0.25) ? 0.001 * Math.exp(d.z()) : 0), -0.3, 0.05), sig,
    f2: clip(Math.round(20 + 6 * d.z()), 3, 80), f3: clip(Math.round(5 + 3 * d.z()), 0, 40), ed: clip(Math.round(36 + 11 * d.z()), 1, 140), rd: clip(Math.round(30 + 9 * d.z()), 0, 90),
    rsi: clip(Math.round(50 + 11 * d.z()), 8, 95), adx: clip(Math.round(22 + 8 * d.z()), 5, 80), bb: clip(0.55 + 0.29 * d.z(), -0.4, 1.5), atr: clip(sig * 1.75 * Math.exp(0.15 * d.z()), 0.004, 0.2),
    sma50: clip(0.02 + 0.08 * d.z(), -0.6, 1.2), rvol: clip(1.6 * Math.exp(0.42 * d.z()), 0.3, 25), tilt, secDiv: clip(tilt - 0.02, -1.5, 1.5), dex: clip(0.4 * d.t3(), -15, 25),
    vanna: clip(0.002 * Math.exp(0.7 * d.z()) * (d.chance(0.04) ? -1 : 1), -0.01, 0.03), charm: -5000 * d.z(), im5: iv * Math.sqrt(5 / 252) * 0.8, im30: iv * Math.sqrt(30 / 365) * 0.8,
  };
}

export function universeOf(seed, n, { drop = ["adx", "sma50", "dIv1m", "gexRatio", "dGamma"], gaps = 0.02, sessionDate = "2026-08-24", ahead = ["2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28", "2026-08-31"] } = {}) {
  const d = drawer(seed), market = 0.4 * d.z(), names = Array.from({ length: n }, () => ({ ...drawName(d, market), sec: d.chance(0.01) ? null : d.int(SECTOR_NAMES.length) })).sort((a, b) => b.mcap - a.mcap);
  const cols = {}, units = {}, counts = {};
  for (const [k, [unit, scale]] of Object.entries(UNIT)) {
    if (drop.includes(k)) continue;
    const share = k === "px" || k === "chg" || k === "mcap" ? 0 : k === "rd" ? Math.max(gaps, 0.2) : k === "ed" && gaps > 0 ? Math.max(gaps, 0.09) : gaps;
    cols[k] = names.map((r) => (d.chance(share) ? null : Math.round(r[k] * scale) + 0));
    units[k] = [unit, scale];
    counts[k] = cols[k].filter((v) => v !== null).length;
  }
  return {
    v: 1, generatedAt: sessionDate + "T21:45:00.000Z", sessionDate, status: n ? "ok" : "unavailable", n, order: "marketcap desc, then ticker",
    t: names.map((r, i) => tickerAt(i)), sectors: SECTOR_NAMES.slice(), sec: names.map((r) => r.sec), units, cols, counts, hz: 21, ahead, edUnstated: {}, edUnstatedThrough: 21,
  };
}

export function relationsOf(seed, u, { groups = Math.max(1, Math.floor(u.n / 14)) } = {}) {
  const d = drawer(seed ^ 0x5a5a), t = u.t.filter(() => !d.chance(0.03)), g = t.map(() => (d.chance(0.55) ? d.int(groups) : -1));
  const p = t.map((x, i) => {
    const near = new Set();
    for (let j = 0; j < d.int(6); j++) { const q = d.int(t.length); if (q !== i) near.add(q); }
    return [...near].flatMap((q) => [q, 30 + ((Math.min(i, q) * 31 + Math.max(i, q) * 17 + seed) % 60)]);
  });
  return { v: 1, status: "ok", sessionDate: u.sessionDate, t, g, p, groups: { m: Array.from({ length: groups }, () => 0), r: Array.from({ length: groups }, () => 60), sec: Array.from({ length: groups }, () => null) } };
}

export const EXTRA_UNITS = Object.freeze({ own: ["usual days", 100], ivr: ["index100", 1], skew: ["vol", 1000], vov: ["vol", 100], spr: ["fraction", 1000], ovr: ["ratio", 100], oi: ["contracts", 1] });

export function extrasOf(seed, u, { gaps = 0.05, without = 0.1 } = {}) {
  const d = drawer(seed ^ 0x33cc), t = u.t.filter(() => !d.chance(without)).sort(), cols = {}, counts = {};
  const draw = { ivr: () => d.int(101), skew: () => Math.round(30 + 25 * d.t3()), vov: () => Math.round(90 * Math.exp(0.5 * d.z())), spr: () => Math.max(1, Math.round(80 * Math.exp(0.8 * d.z()))), ovr: () => Math.round(100 * Math.exp(0.6 * d.z())), oi: () => Math.round(60000 * Math.exp(1.6 * d.z())), own: () => Math.round(75 * d.t3()) };
  for (const k of Object.keys(EXTRA_UNITS)) { cols[k] = t.map(() => (d.chance(gaps) ? null : draw[k]() + 0)); counts[k] = cols[k].filter((v) => v !== null).length; }
  return { v: 1, status: "ok", generatedAt: u.generatedAt, sessionDate: u.sessionDate, n: t.length, t, units: EXTRA_UNITS, cols, counts };
}

export function nightBefore(seed, u, { sessionDate = "2026-08-21", moved = 0.3, gone = 0.03 } = {}) {
  const d = drawer(seed ^ 0x7171), keep = u.t.map((_, i) => i).filter(() => !d.chance(gone)), pick = (list) => keep.map((i) => list[i]);
  const cols = Object.fromEntries(Object.entries(u.cols).map(([k, list]) => [k, pick(list).map((v) => (v === null ? (d.chance(0.5) ? null : d.pick(list)) : d.chance(0.06) ? null : d.chance(moved) ? d.pick(list) : v))]));
  return { ...u, sessionDate, generatedAt: sessionDate + "T21:45:00.000Z", n: keep.length, t: pick(u.t).map((t, i) => (d.chance(0.04) ? "SYY" + (100 + i) : t)), sec: pick(u.sec), cols };
}
