export const SMILE_GATE = Object.freeze({
  KINK_OVER_SPACING: 0.45,
  SIGMA_EDGE: 0.00505,
  MIN_QUOTES: Object.freeze({ svi: 7, "svi-repaired": 7, ssvi: 4, mixture: 6, essvi: 3, "essvi-interp": 0, "svi-af": 7, curve: 6 }),
  RMSE_PTS: 3,
  RMSE_OF_LEVEL: 0.08,
  WIDE_RMSE_PTS: 8,
  WIDE_IN_SPREAD: 0.8,
  WIDE_MIN_TWO_SIDED: 3,
});

export const GATE_STATES = Object.freeze(["sound", "flat", "bound", "thin", "loose", "none"]);

const SMILE_WHY = Object.freeze({
  none: "No curve was fitted at this expiry.",
  flat: "One volatility was published for this expiry, not a curve.",
  bound: "The fit bends more sharply than its quotes can show.",
  thin: "Too few quotes for a curve.",
  loose: "The fit misses its quotes, so no curve is drawn.",
});

const verdicts = Object.freeze(Object.fromEntries(GATE_STATES.map((state) => [state, Object.freeze({ state, sound: state === "sound", why: state === "sound" ? null : SMILE_WHY[state] })])));

const fin = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export const judgedAs = (smile) => (smile && smile.method === "curve" && smile.bent === true ? smile.base : smile ? smile.method : null);

export function kinkWidth(method, params) {
  const p = params && typeof params === "object" ? params : {};
  if (method === "svi" || method === "svi-repaired" || method === "essvi" || method === "essvi-interp" || method === "svi-af") return fin(p.sigma);
  if (method !== "ssvi") return null;
  const rho = fin(p.rho), theta = fin(p.theta), eta = fin(p.eta), gamma = fin(p.gamma);
  if (rho === null || theta === null || eta === null || gamma === null || !(theta > 0)) return null;
  const phi = eta * Math.pow(theta, -gamma) * Math.pow(1 + theta, gamma - 1);
  return phi > 0 ? Math.sqrt(Math.max(0, 1 - rho * rho)) / phi : null;
}

export function quoteGap(smile) {
  const dk = fin(smile && smile.dk);
  if (dk !== null && dk > 0) return dk;
  const kq = smile && Array.isArray(smile.kq) ? smile.kq : null, n = fin(smile && smile.n);
  const lo = kq ? fin(kq[0]) : null, hi = kq ? fin(kq[1]) : null;
  return lo !== null && hi !== null && hi > lo && n !== null && n > 1 ? (hi - lo) / (n - 1) : null;
}

function kinked(smile) {
  const method = judgedAs(smile), width = kinkWidth(method, smile.params);
  if (width === null) return false;
  const gap = quoteGap(smile);
  return gap === null ? method !== "ssvi" && width <= SMILE_GATE.SIGMA_EDGE : width < SMILE_GATE.KINK_OVER_SPACING * gap;
}

export const OWN_CURVE_QUOTES = 8;

export function ownFit(smile) {
  const method = judgedAs(smile);
  if (method !== "curve") return method === "svi";
  return smile.base === "svi" || (fin(smile.twoSided) >= OWN_CURVE_QUOTES && fin(smile.fitInTwoSided) >= SMILE_GATE.WIDE_IN_SPREAD);
}

export function missLine(smile) {
  const level = judgedAs(smile) === "curve" ? fin(smile.atmIv) : null;
  return level !== null && level > 0 ? Math.min(SMILE_GATE.RMSE_PTS, 100 * SMILE_GATE.RMSE_OF_LEVEL * level) : SMILE_GATE.RMSE_PTS;
}

export function insideWideQuotes(smile) {
  const rmse = fin(smile && smile.rmseIvPts), share = fin(smile && smile.fitInTwoSided), two = fin(smile && smile.twoSided);
  return rmse !== null && rmse <= SMILE_GATE.WIDE_RMSE_PTS && two !== null && two >= SMILE_GATE.WIDE_MIN_TWO_SIDED &&
    share !== null && share >= SMILE_GATE.WIDE_IN_SPREAD;
}

export function smileGate(smile) {
  if (!smile || typeof smile !== "object" || typeof smile.method !== "string") return verdicts.none;
  const m = judgedAs(smile);
  if (m === "flat") return verdicts.flat;
  const min = SMILE_GATE.MIN_QUOTES[m];
  if (min === undefined) return verdicts.none;
  const n = fin(smile.n), rmse = fin(smile.rmseIvPts);
  if (kinked(smile)) return verdicts.bound;
  if (n !== null && n < min) return verdicts.thin;
  if (rmse !== null && rmse > missLine(smile) && !insideWideQuotes(smile)) return verdicts.loose;
  return verdicts.sound;
}

export const OPEN_WINDOW = Object.freeze({ FROM: 7, TO: 60 });

const gammaOf = (r) => Array.isArray(r.gamma) && r.gamma.some((g) => Number.isFinite(g) && g !== 0);

export function openingExpiry(rows) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && Number.isFinite(r.dte) && r.dte > 0) : [];
  if (!list.length) return null;
  const inWindow = (r) => r.sound === true && r.dte >= OPEN_WINDOW.FROM && r.dte <= OPEN_WINDOW.TO;
  return list.find((r) => inWindow(r) && gammaOf(r)) || list.find(inWindow) || list.find((r) => r.dte >= OPEN_WINDOW.FROM) || list[list.length - 1];
}

export function pathClock(path) {
  const a = Date.parse(path && path.startedAt), b = Date.parse(path && path.endedAt);
  const start = Number.isFinite(a) ? a : null, end = start !== null && Number.isFinite(b) && b > start ? b : null;
  return { start, end, exact: end !== null, at: (i, n) => (end === null || !(n > 0) || !(i >= 0) || i >= n ? null : start + (i + 1) * (end - start) / n) };
}
