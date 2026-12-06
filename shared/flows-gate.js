export const SMILE_GATE = Object.freeze({
  KINK_OVER_SPACING: 0.45,
  SIGMA_EDGE: 0.00505,
  MIN_QUOTES: Object.freeze({ svi: 7, "svi-repaired": 7, ssvi: 4, mixture: 6 }),
  RMSE_PTS: 3,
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

export function kinkOf(method, params) {
  const p = params && typeof params === "object" ? params : {};
  if (method === "svi" || method === "svi-repaired") {
    const at = fin(p.m), width = fin(p.sigma);
    return at === null || width === null ? null : { at, width };
  }
  if (method !== "ssvi") return null;
  const rho = fin(p.rho), theta = fin(p.theta), eta = fin(p.eta), gamma = fin(p.gamma);
  if (rho === null || theta === null || eta === null || gamma === null || !(theta > 0)) return null;
  const phi = eta * Math.pow(theta, -gamma) * Math.pow(1 + theta, gamma - 1);
  return phi > 0 ? { at: -rho / phi, width: Math.sqrt(Math.max(0, 1 - rho * rho)) / phi } : null;
}

export function quoteGap(smile) {
  const dk = fin(smile && smile.dk);
  if (dk !== null && dk > 0) return dk;
  const kq = smile && Array.isArray(smile.kq) ? smile.kq : null, n = fin(smile && smile.n);
  const lo = kq ? fin(kq[0]) : null, hi = kq ? fin(kq[1]) : null;
  return lo !== null && hi !== null && hi > lo && n !== null && n > 1 ? (hi - lo) / (n - 1) : null;
}

function kinked(smile) {
  const kink = kinkOf(smile.method, smile.params);
  if (!kink) return false;
  const gap = quoteGap(smile), kq = Array.isArray(smile.kq) ? smile.kq : null;
  const lo = kq ? fin(kq[0]) : null, hi = kq ? fin(kq[1]) : null;
  if (gap === null || lo === null || hi === null) return smile.method !== "ssvi" && kink.width <= SMILE_GATE.SIGMA_EDGE;
  return kink.at > lo && kink.at < hi && kink.width < SMILE_GATE.KINK_OVER_SPACING * gap;
}

export function smileGate(smile) {
  if (!smile || typeof smile !== "object" || typeof smile.method !== "string") return verdicts.none;
  const m = smile.method;
  if (m === "flat") return verdicts.flat;
  const min = SMILE_GATE.MIN_QUOTES[m];
  if (min === undefined) return verdicts.none;
  const n = fin(smile.n), rmse = fin(smile.rmseIvPts);
  if (kinked(smile)) return verdicts.bound;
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
