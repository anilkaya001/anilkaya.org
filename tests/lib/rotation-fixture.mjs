import { ROTATION_FUNDS } from "../../shared/flows-rotation.js";

export function rotationDays(n = 251, from = "2025-11-21") {
  const days = [];
  let d = Date.parse(from + "T00:00:00Z");
  while (days.length < n) {
    const x = new Date(d);
    if (x.getUTCDay() % 6) days.push(x.toISOString().slice(0, 10));
    d += 86400000;
  }
  return days;
}

export function rotationSeries({ n = 251, seed = 7, drift = {} } = {}) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; };
  const days = rotationDays(n);
  const out = {};
  ROTATION_FUNDS.forEach((f, i) => {
    let p = 40 + i * 17;
    out[f.t] = { d: days.slice(), c: days.map(() => Number((p *= Math.exp(rnd() * 0.02 + (drift[f.t] || 0))).toFixed(4))) };
  });
  return out;
}

export function rotationCard(series) {
  return { panels: { context: { candleKeys: ["date", "open", "high", "low", "close", "volume"], candles: series.d.map((d, i) => [d, series.c[i], series.c[i], series.c[i], series.c[i], 1000]) } } };
}

export const FLOW_BASE = Object.freeze({ SPY: 9e9, QQQ: 4e9, IWM: 9e8, GLD: 4e8, IAU: 2e7, GDX: 1.2e8, GDXJ: 3e7, SLV: 2.5e8, SIL: 6e6, SILJ: 3e6, CPER: 1.5e6, COPX: 8e6 });

export function rotationFlow({ n = 251, seed = 11, tilt = {}, sessionDate = null } = {}) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const d = rotationDays(n);
  const g = {}, net = {}, read = {};
  ROTATION_FUNDS.forEach((f, i) => {
    g[f.t] = [];
    net[f.t] = [];
    read[f.t] = "ok";
    d.forEach((_, k) => {
      const gross = Math.round(FLOW_BASE[f.t] * (0.7 + 0.6 * rnd()));
      const lean = 0.15 * Math.sin(k / 19 + i) + 0.08 * (rnd() - 0.5) + (tilt[f.t] || 0);
      g[f.t].push(gross);
      net[f.t].push(Math.max(-gross, Math.min(gross, Math.round(lean * gross))));
    });
  });
  return { v: 1, rule: "rotation-flow-v1", status: "ok", sessionDate: sessionDate || d[d.length - 1], generatedAt: d[d.length - 1] + "T21:45:00.000Z", d, g, n: net, read, refused: {} };
}
