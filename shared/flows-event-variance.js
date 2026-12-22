const fin = (v) => typeof v === "number" && Number.isFinite(v);

export const STRADDLE_SHARE = 0.85 * Math.sqrt(2 / Math.PI);
export const MOVE_SPAN = Object.freeze({ days: 30, from: 26, to: 34 });

export function moveSpan(move, vol) {
  if (!fin(move) || !fin(vol) || !(move > 0) || !(vol > 0)) return null;
  const days = 365 * (move / (STRADDLE_SHARE * vol)) ** 2;
  return days >= MOVE_SPAN.from && days <= MOVE_SPAN.to ? MOVE_SPAN.days : Math.max(1, Math.round(days));
}

export const spanSaid = (days) => (days === null ? null : days === MOVE_SPAN.days ? "the next 30 days" : "about " + days + (days === 1 ? " day" : " days"));

export function eventTerms(front, back) {
  const s1 = front ? front.vol : null, t1 = front ? front.T : null;
  const s2 = back ? back.vol : null, t2 = back ? back.T : null;
  const none = { diffusiveVol: null, eventSd: null, eventMeanAbs: null };
  if (!fin(s1) || !fin(s2) || !fin(t1) || !fin(t2) || !(t1 > 0) || !(t2 > t1)) return { ...none, code: "input-absent" };
  const sd2 = (s2 * s2 * t2 - s1 * s1 * t1) / (t2 - t1);
  if (!(sd2 > 0)) return { ...none, code: "calendar-arbitrage" };
  const j2 = t1 * t2 * (s1 - s2) * (s1 + s2) / (t2 - t1);
  if (!(j2 > 0)) return { ...none, diffusiveVol: Math.sqrt(sd2), code: "no-premium" };
  const j = Math.sqrt(j2);
  return { diffusiveVol: Math.sqrt(sd2), eventSd: j, eventMeanAbs: j * Math.sqrt(2 / Math.PI), code: null };
}

export const EVENT_BRACKET_DAYS = 14;
export const EVENT_IV_NOISE = 0.005;
export const EVENT_SE_MIN = 2;

export function eventLocal(pre, front, back, { noise = EVENT_IV_NOISE, seMin = EVENT_SE_MIN } = {}) {
  const s0 = pre ? pre.vol : 0, t0 = pre ? pre.T : 0;
  const s1 = front ? front.vol : null, t1 = front ? front.T : null;
  const s2 = back ? back.vol : null, t2 = back ? back.T : null;
  const none = { diffusiveVol: null, eventSd: null, eventMeanAbs: null, se: null };
  if (![s0, t0, s1, t1, s2, t2].every(fin) || (pre && !(t0 > 0)) || !(t0 < t1 && t1 < t2)) return { ...none, code: "input-absent" };
  const v0 = s0 * s0 * t0, v1 = s1 * s1 * t1, v2 = s2 * s2 * t2;
  const sd2 = (v2 - v1) / (t2 - t1);
  if (!(sd2 > 0) || !(v1 >= v0)) return { ...none, code: "calendar-arbitrage" };
  const a = (t1 - t0) / (t2 - t1);
  const j2 = (1 + a) * v1 - v0 - a * v2;
  const se = noise * Math.sqrt(((1 + a) * 2 * s1 * t1) ** 2 + (2 * s0 * t0) ** 2 + (a * 2 * s2 * t2) ** 2);
  const diffusiveVol = Math.sqrt(sd2);
  if (!(j2 > 0)) return { ...none, diffusiveVol, se, code: "no-premium" };
  if (j2 < seMin * se) return { ...none, diffusiveVol, se, code: "noisy" };
  const j = Math.sqrt(j2);
  return { diffusiveVol, eventSd: j, eventMeanAbs: j * Math.sqrt(2 / Math.PI), se, code: null };
}
