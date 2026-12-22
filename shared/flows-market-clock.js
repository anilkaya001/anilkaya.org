import { calendarDays, closeUtcMs, etDayOf, isSession, sessionFractionLeft, shiftDay } from "./flows-quant-time.js";

const DAY_MS = 86400000;

export const CLOSED_DAY = 0.3;
export const MEAN_SESSION = 1.1345238095238095;

export function marketClock(day) {
  if (closeUtcMs(day) === null) return null;
  const ahead = [0], behind = [0], weight = (i) => (isSession(shiftDay(day, i)) ? 1 : CLOSED_DAY);
  const of = (d) => {
    const i = calendarDays(day, d);
    while (ahead.length <= i) ahead.push(ahead[ahead.length - 1] + weight(ahead.length));
    while (behind.length <= -i) behind.push(behind[behind.length - 1] - weight(1 - behind.length));
    return i >= 0 ? ahead[i] : behind[-i];
  };
  const at = (ms) => {
    const d = etDayOf(ms), end = of(d);
    if (isSession(d)) return end - sessionFractionLeft(ms, d);
    return end - CLOSED_DAY * Math.min(1, Math.max(0, 1 - (ms - closeUtcMs(d) + 16 * 3600000) / DAY_MS));
  };
  return Object.freeze({ of, at });
}

export const stepWeight = (prior, day) => (1 + CLOSED_DAY * Math.max(0, calendarDays(prior, day) - 1)) / MEAN_SESSION;
