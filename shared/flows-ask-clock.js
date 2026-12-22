import { PHASE_MINUTES, freshnessState, phaseAt } from "./flows-freshness.js";
import { LIVE_KEYS } from "./flows-live.js";
import { clock, instantOf } from "./flows-time.js";
import { previousSession } from "./flows-calendar.js";
import { dayOf, shortDay, str } from "./flows-ask-kit.js";

export const readOf = (doc) => str(doc && doc.fresh && doc.fresh.readAt) || str(doc && doc.readAt);

export function standing(key, { session = null, at = null } = {}, now = null) {
  const day = dayOf(session), phase = instantOf(now) === null ? null : phaseAt(now), spec = LIVE_KEYS["live:" + key];
  if (!day || !phase || !spec || phase.phase !== "rth" || phase.day !== day) return { live: false, running: false, late: false };
  const live = freshnessState({ klass: spec.klass, readAt: at, session: day }, now).state === "live";
  return { live, running: true, late: !live };
}

export const ofPrices = (universe, now) => (universe && universe.live ? standing("strips", { session: universe.sessionDate, at: str(universe.generatedAt) }, now) : { live: false, running: false, late: false });

export function opened(now) {
  const at = instantOf(now), p = at === null ? null : phaseAt(at);
  return !p ? null : p.trading && p.minutes >= PHASE_MINUTES.open ? p.day : previousSession(p.day);
}

export const past = (session, now) => { const day = dayOf(session), last = opened(now); return day && last && day < last ? shortDay(day) : null; };

export const clocked = (s) => (s && s.running && !s.live ? { live: false, running: true } : { live: Boolean(s && s.live) });

export const whenSaid = (s, { session, at }) => (s.running ? "at " + clock(at) : "on " + shortDay(session));

export function otherDay(when, day) {
  const from = dayOf(when && when.from), to = dayOf(when && when.to);
  if (!from || !to || !day || (day >= from && day <= to)) return null;
  return from === to ? shortDay(to) : shortDay(from) + " to " + shortDay(to);
}

export function notKept(what, when, day) {
  const asked = otherDay(when, day), from = dayOf(when && when.from), before = !asked && from && day && from < day ? previousSession(day) : null;
  return asked ? what + " of " + asked + " is not stored; this is " + shortDay(day) + "'s." : before && before >= from ? "Of those days only " + shortDay(day) + " is stored." : null;
}

export function expiring(when, day) {
  const from = dayOf(when && when.from), to = dayOf(when && when.to);
  return from && to && day && (from > day || when.due === true && to >= day) ? { from, to, said: " expiring " + (from === to ? shortDay(to) : shortDay(from) + "\u2013" + shortDay(to)), holds: (d) => Boolean(dayOf(d)) && d >= from && d <= to } : null;
}
