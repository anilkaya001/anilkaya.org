import { freshnessState, phaseAt } from "./flows-freshness.js";
import { LIVE_KEYS } from "./flows-live.js";
import { clock, instantOf } from "./flows-time.js";
import { dayOf, shortDay, str } from "./flows-ask-kit.js";

export const readOf = (doc) => str(doc && doc.fresh && doc.fresh.readAt) || str(doc && doc.readAt);

export function standing(key, { session = null, at = null } = {}, now = null) {
  const day = dayOf(session), phase = instantOf(now) === null ? null : phaseAt(now), spec = LIVE_KEYS["live:" + key];
  if (!day || !phase || !spec || phase.phase !== "rth" || phase.day !== day) return { live: false, running: false, late: false };
  const live = freshnessState({ klass: spec.klass, readAt: at, session: day }, now).state === "live";
  return { live, running: true, late: !live };
}

export const ofPrices = (universe, now) => (universe && universe.live ? standing("strips", { session: universe.sessionDate, at: str(universe.generatedAt) }, now) : { live: false, running: false, late: false });

export const clocked = (s) => (s && s.running && !s.live ? { live: false, running: true } : { live: Boolean(s && s.live) });

export const whenSaid = (s, { session, at }) => (s.running ? "at " + clock(at) : "on " + shortDay(session));

export function otherDay(when, day) {
  const from = dayOf(when && when.from), to = dayOf(when && when.to);
  if (!from || !to || !day || (day >= from && day <= to)) return null;
  return from === to ? shortDay(to) : shortDay(from) + " to " + shortDay(to);
}

export const notKept = (what, when, day) => { const asked = otherDay(when, day); return asked ? what + " of " + asked + " is not stored; this is " + shortDay(day) + "'s." : null; };
