export const SMILE_GATE = Object.freeze({
  RHO_EDGE: 0.999,
  SIGMA_EDGE: 0.00505,
  MIN_QUOTES: Object.freeze({ svi: 7, "svi-repaired": 7, ssvi: 4, mixture: 6 }),
  RMSE_PTS: 3,
});

export const GATE_STATES = Object.freeze(["sound", "flat", "bound", "thin", "loose", "none"]);

const SMILE_WHY = Object.freeze({
  none: "No curve was fitted at this expiry.",
  flat: "One volatility was published for this expiry, not a curve.",
  bound: "The fit ran to the limit of its shape, so no curve is drawn.",
  thin: "Too few quotes for a curve.",
  loose: "The fit misses its quotes, so no curve is drawn.",
});

const verdicts = Object.freeze(Object.fromEntries(GATE_STATES.map((state) => [state, Object.freeze({ state, sound: state === "sound", why: state === "sound" ? null : SMILE_WHY[state] })])));

const fin = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function smileGate(smile) {
  if (!smile || typeof smile !== "object" || typeof smile.method !== "string") return verdicts.none;
  const m = smile.method;
  if (m === "flat") return verdicts.flat;
  const min = SMILE_GATE.MIN_QUOTES[m];
  if (min === undefined) return verdicts.none;
  const p = smile.params && typeof smile.params === "object" ? smile.params : {};
  const rho = fin(p.rho), sigma = fin(p.sigma), n = fin(smile.n), rmse = fin(smile.rmseIvPts);
  if (m !== "mixture" && rho !== null && Math.abs(rho) >= SMILE_GATE.RHO_EDGE) return verdicts.bound;
  if ((m === "svi" || m === "svi-repaired") && sigma !== null && sigma <= SMILE_GATE.SIGMA_EDGE) return verdicts.bound;
  if (n !== null && n < min) return verdicts.thin;
  if (rmse !== null && rmse > SMILE_GATE.RMSE_PTS) return verdicts.loose;
  return verdicts.sound;
}

export const OPEN_WINDOW = Object.freeze({ FROM: 7, TO: 60 });

export function openingExpiry(rows) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && Number.isFinite(r.dte) && r.dte > 0) : [];
  if (!list.length) return null;
  return list.find((r) => r.sound === true && r.dte >= OPEN_WINDOW.FROM && r.dte <= OPEN_WINDOW.TO) || list.find((r) => r.dte >= OPEN_WINDOW.FROM) || list[list.length - 1];
}

export function pathClock(path) {
  const a = Date.parse(path && path.startedAt), b = Date.parse(path && path.endedAt);
  const start = Number.isFinite(a) ? a : null, end = start !== null && Number.isFinite(b) && b > start ? b : null;
  return { start, end, exact: end !== null, at: (i, n) => (end === null || !(n > 0) || !(i >= 0) || i >= n ? null : start + (i + 1) * (end - start) / n) };
}
