import { makeRng } from "../truth/rng.mjs";
import { businessDays, hansen, w1Garch } from "../truth/worlds.mjs";

export const SESSIONS = 251;
export const TYPICAL = 0.018;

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
  const rng = makeRng(`analogue:${kind}:${seed}`), r = returnsOf[drift ? "ordinary" : kind](rng, n);
  const gamma = smooth(rng, 0.95, n), way = smooth(rng, 0.1, n), size = smooth(rng, 0.5, n);
  const premium = way.map((v, t) => v * Math.exp(0.8 * size[t]) + 25 * r[t]);
  const ratio = smooth(rng, 0.45, n).map((v) => Math.exp(0.3 * v)), grow = smooth(rng, 0.2, n).map((v) => 0.01 * v);
  if (drift) {
    let left = 0;
    for (let t = 0; t < n; t++) {
      const fear = t === n - 1 || (left <= 0 && t < n - 12 && rng.uniform() < share);
      if (left > 0) { r[t] += drift * TYPICAL; left--; }
      if (!fear) continue;
      r[t] = TYPICAL * (-2.6 + 0.4 * rng.normal());
      premium[t] = -4.5 + 0.8 * rng.normal();
      ratio[t] = Math.exp(0.9 + 0.12 * rng.normal());
      grow[t] = 0.028 + 0.004 * rng.normal();
      left = 5;
    }
  }
  const days = businessDays(n, "2025-12-19"), closes = [], oi = [];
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
  const out = { read: 0, flagged: 0, apart: 0, cases: 0, worth: 0, up: 0 };
  for (let k = 0; k < names; k++) {
    const q = run(sessionsWorld(kind, k, options));
    if (q.status !== "ok") { out.apart++; continue; }
    out.read++;
    out.cases += q.cases.length;
    out.worth += q.worth[1];
    if (q.finding) { out.flagged++; if (q.finding.up) out.up++; }
  }
  return { ...out, rate: out.flagged / out.read, cases: out.cases / out.read, worth: out.worth / out.read };
}
