import { makeRng } from "../truth/rng.mjs";
import { businessDays, hansen, w1Garch } from "../truth/worlds.mjs";

export const SESSIONS = 251;
export const TYPICAL = 0.018;
export const AMONG = 0.1 / 800;

const t5 = hansen(5, 0);

const returnsOf = {
  ordinary: (rng, n) => Float64Array.from({ length: n }, () => 0.02 * t5.draw(rng)),
  clustered: (rng, n) => w1Garch({ n, rng, burn: 200 }).r.map((v) => v / 100),
  regimes: (rng, n) => {
    let wild = rng.uniform() < 0.5;
    return Float64Array.from({ length: n }, () => { if (rng.uniform() < 1 / 60) wild = !wild; return (wild ? 0.03 : 0.012) * t5.draw(rng); });
  },
};

export const NULL_WORLDS = Object.freeze(Object.keys(returnsOf));

function smooth(rng, rho, n) {
  const x = new Float64Array(n), s = Math.sqrt(1 - rho * rho);
  let p = rng.normal();
  for (let t = 0; t < n; t++) { p = rho * p + s * rng.normal(); x[t] = p; }
  return x;
}

export function sessionsWorld(kind, seed, { n = SESSIONS, drift = 0, share = 0.09, flows = true } = {}) {
  const planted = kind === "planted", rng = makeRng(`analogue:${kind}:${seed}`), r = returnsOf[planted ? "ordinary" : kind](rng, n);
  const gamma = smooth(rng, 0.95, n), way = smooth(rng, 0.1, n), size = smooth(rng, 0.5, n);
  const premium = way.map((v, t) => v * Math.exp(0.8 * size[t]) + 25 * r[t]);
  const ratio = smooth(rng, 0.45, n).map((v) => Math.exp(0.3 * v)), days = businessDays(n, "2025-12-19"), grow = smooth(rng, 0.2, n).map((v, t) => 0.006 * v + (new Date(days[t] + "T00:00:00Z").getUTCDay() === 1 ? -0.05 : 0.0125));
  if (planted) {
    let left = 0;
    for (let t = 0; t < n; t++) {
      const fear = t === n - 1 || rng.uniform() < share, after = left > 0 ? drift * TYPICAL : 0;
      left--;
      r[t] += after;
      if (!fear) continue;
      r[t] = TYPICAL * (-2.6 + 0.4 * rng.normal()) + after;
      premium[t] = -4.5 + 0.8 * rng.normal();
      ratio[t] = Math.exp(0.9 + 0.12 * rng.normal());
      left = 5;
    }
  }
  const closes = [], oi = [];
  let level = 0, open = 0;
  for (let t = 0; t < n; t++) {
    level += t ? r[t] : 0;
    open += grow[t];
    closes.push(100 * Math.exp(level));
    oi.push(1e6 * Math.exp(open));
  }
  return { days, closes, breaks: [], hist: flows ? { days, g: Array.from(gamma, (v) => 1e6 * v), np: Array.from(premium, (v) => 1e6 * v), pc: Array.from(ratio), oi } : null };
}

export function flagRate(run, kind, names, options = {}) {
  const out = { read: 0, flagged: 0, among: 0, apart: 0, cases: 0, worth: 0, up: 0 };
  for (let k = 0; k < names; k++) {
    const q = run(sessionsWorld(kind, k, options));
    if (q.status !== "ok") { out.apart++; continue; }
    out.read++;
    out.cases += q.cases.length;
    out.worth += q.worth[1];
    if (q.finding) { out.flagged++; if (q.finding.up) out.up++; }
    if (q.p <= AMONG) out.among++;
  }
  return { ...out, rate: out.flagged / out.read, cases: out.cases / out.read, worth: out.worth / out.read };
}

export function leanOf(run, names, { look = 63 } = {}) {
  const out = { high: { read: 0, weaker: 0, stronger: 0, ten: 0 }, low: { read: 0, weaker: 0, stronger: 0, ten: 0 } };
  for (const kind of NULL_WORLDS) {
    const left = { high: names, low: names };
    for (let k = 0; (left.high || left.low) && k < 80 * names; k++) {
      const w = sessionsWorld(kind, k), last = w.closes[w.closes.length - 1], past = w.closes.slice(-look, -1);
      const side = past.every((v) => v <= last) ? "high" : past.every((v) => v >= last) ? "low" : null;
      if (!side || !left[side]) continue;
      const q = run(w);
      if (q.status !== "ok") continue;
      left[side]--;
      out[side].read++;
      out[side].ten += q.beat[2];
      if (q.finding) out[side][q.finding.up ? "stronger" : "weaker"]++;
    }
  }
  for (const s of Object.values(out)) s.ten /= s.read;
  return out;
}

export function weekdayShare(run, names, n = 252) {
  const day = (d) => new Date(d + "T00:00:00Z").getUTCDay(), out = { today: null, cases: 0, same: 0 };
  for (let k = 0; k < names; k++) {
    const q = run(sessionsWorld("ordinary", k, { n }));
    if (!q.cases) continue;
    out.today = day(q.today.day);
    for (const c of q.cases) { out.cases++; if (day(c.day) === out.today) out.same++; }
  }
  return { ...out, share: out.same / out.cases };
}
