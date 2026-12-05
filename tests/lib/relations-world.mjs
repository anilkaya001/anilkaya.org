import { mulberry32 } from "../../shared/flows-stats.js";

export const SESSION = "2026-11-27";
export const PAD = 3;

export function weekdays(end, count) {
  const out = [];
  for (let ms = Date.parse(end + "T00:00:00Z"); out.length < count; ms -= 86400000) {
    const day = new Date(ms).getUTCDay();
    if (day !== 0 && day !== 6) out.push(new Date(ms).toISOString().slice(0, 10));
  }
  return out.reverse();
}

export function draws(seed) {
  const u = mulberry32(seed);
  let spare = null;
  const gauss = () => {
    if (spare !== null) { const v = spare; spare = null; return v; }
    let a, b, s;
    do { a = 2 * u() - 1; b = 2 * u() - 1; s = a * a + b * b; } while (s >= 1 || s === 0);
    const f = Math.sqrt((-2 * Math.log(s)) / s);
    spare = b * f;
    return a * f;
  };
  const t5 = () => {
    let c = 0;
    for (let i = 0; i < 5; i++) { const g = gauss(); c += g * g; }
    return (gauss() / Math.sqrt(c / 5)) * Math.sqrt(3 / 5);
  };
  return { u, gauss, t5 };
}

export function makeWorld({ seed, groups = [], singles = 0, marketVol = 0.009, extra = null, window = 126 }) {
  const R = draws(seed);
  const days = weekdays(SESSION, window + 1 + PAD), steps = days.length - 1;
  const market = Array.from({ length: steps }, () => marketVol * R.t5());
  const names = [], series = new Map(), truth = new Map();
  const add = (t, sector, returns, group = null) => { names.push({ t, sector }); series.set(t, returns); truth.set(t, group); };
  groups.forEach(({ size, load }, gi) => {
    const f = Array.from({ length: steps }, () => R.t5());
    for (let k = 0; k < size; k++) {
      const beta = 0.4 + 1.4 * R.u();
      add("SYG" + gi + String(k).padStart(2, "0"), "Sector " + (gi % 3), market.map((mv, i) => beta * mv + 0.015 * (Math.sqrt(load) * f[i] + Math.sqrt(1 - load) * R.t5())), gi);
    }
  });
  for (let k = 0; k < singles; k++) {
    const beta = 0.2 + 1.4 * R.u();
    add("SYN" + String(k).padStart(3, "0"), k % 4 === 0 ? null : "Sector " + (k % 3), market.map((mv) => beta * mv + 0.02 * R.t5()));
  }
  if (extra) extra({ R, steps, market, add, at: (i) => i - PAD });
  const bars = (returns, start) => {
    let level = start;
    const out = [{ d: days[0], c: level }];
    for (let i = 0; i < steps; i++) { level *= Math.exp(returns[i]); out.push({ d: days[i + 1], c: level }); }
    return out;
  };
  return {
    days, truth,
    input: {
      sessionDate: SESSION, generatedAt: "2026-11-28T02:00:00Z",
      market: { t: "SPY", bars: bars(market, 400), breaks: [] },
      names: names.map((n, i) => ({ ...n, bars: bars(series.get(n.t), 20 + 3 * i), breaks: [] })),
    },
  };
}
