import { realDay } from "./flows-fall.js";

export const FALL_REPEAT = Object.freeze({ v: 1, sessions: 20, daysSaid: 5 });

export const REPEAT_TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;

const MON = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);

export const repeatDay = (d) => MON[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10));

export function repeatIndex(days) {
  const usable = (Array.isArray(days) ? days : []).filter((d) => d && typeof d === "object" && realDay(d.session) && Array.isArray(d.clusters));
  const sessions = [...new Set(usable.map((d) => d.session))].sort().reverse().slice(0, FALL_REPEAT.sessions);
  const pos = new Map(sessions.map((s, i) => [s, i]));
  const cut = sessions.map(() => 0);
  const bits = new Map();
  for (const d of usable) {
    const i = pos.get(d.session);
    if (i === undefined) continue;
    if (Number.isSafeInteger(d.cut) && d.cut > 0) cut[i] = 1;
    for (const c of d.clusters) {
      if (!c || typeof c.t !== "string" || !REPEAT_TICKER.test(c.t) || (c.r !== "c" && c.r !== "p")) continue;
      const by = bits.get(c.t) || new Map();
      by.set(i, (by.get(i) || 0) | (c.r === "c" ? 1 : 2));
      bits.set(c.t, by);
    }
  }
  const names = {};
  for (const t of [...bits.keys()].sort()) names[t] = [...bits.get(t).entries()].sort((a, b) => a[0] - b[0]);
  return { v: FALL_REPEAT.v, sessions, cut, names };
}

export function readRepeat(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== FALL_REPEAT.v || !Array.isArray(raw.sessions) || !Array.isArray(raw.cut)) return null;
  const { sessions, cut } = raw;
  if (sessions.length > FALL_REPEAT.sessions || cut.length !== sessions.length) return null;
  for (let i = 0; i < sessions.length; i++) {
    if (!realDay(sessions[i]) || (i > 0 && !(sessions[i] < sessions[i - 1])) || (cut[i] !== 0 && cut[i] !== 1)) return null;
  }
  if (!raw.names || typeof raw.names !== "object" || Array.isArray(raw.names)) return null;
  const names = {};
  for (const [t, list] of Object.entries(raw.names)) {
    if (!REPEAT_TICKER.test(t) || !Array.isArray(list)) return null;
    let last = -1;
    for (const e of list) {
      if (!Array.isArray(e) || e.length !== 2 || !Number.isSafeInteger(e[0]) || e[0] <= last || e[0] >= sessions.length || ![1, 2, 3].includes(e[1])) return null;
      last = e[0];
    }
    names[t] = list.map((e) => [e[0], e[1]]);
  }
  return { v: raw.v, sessions: [...sessions], cut: [...cut], names };
}

export function repeatOf(index, ticker, right, session) {
  if (!index || !Array.isArray(index.sessions) || typeof ticker !== "string" || (right !== "c" && right !== "p") || !realDay(session)) return null;
  const before = [];
  index.sessions.forEach((s, i) => { if (s < session) before.push(i); });
  if (!before.length) return null;
  const bit = right === "c" ? 1 : 2;
  const at = new Map(Array.isArray(index.names[ticker]) ? index.names[ticker] : []);
  const days = [];
  let other = 0;
  for (const i of before) {
    const b = at.get(i) || 0;
    if (b & bit) days.push(index.sessions[i]);
    else if (b & (3 ^ bit)) other++;
  }
  const cut = before.reduce((n, i) => n + (index.cut[i] === 1 ? 1 : 0), 0);
  return { n: days.length, of: before.length, days, other, cut };
}

export function repeatKept(rep) {
  if (!rep || !Number.isSafeInteger(rep.n) || rep.n < 1 || !Number.isSafeInteger(rep.of) || rep.of < 1) return null;
  if (rep.of === 1) return "the kept session before this one";
  return (rep.cut > 0 ? "at least " : "") + rep.n + " of the " + rep.of + " kept sessions before this one";
}

export function repeatDays(rep) {
  if (!rep || !Array.isArray(rep.days) || !rep.days.length) return null;
  const shown = rep.days.slice(0, FALL_REPEAT.daysSaid).map(repeatDay).join(", ");
  return shown + (rep.days.length > FALL_REPEAT.daysSaid ? " and " + (rep.days.length - FALL_REPEAT.daysSaid) + " more" : "");
}

export const repeatJoin = (rep) => (rep && rep.of === 1 ? ", " : ": ");

export function repeatSaid(rep, ticker, right) {
  if (!rep || !Number.isSafeInteger(rep.n) || !Number.isSafeInteger(rep.of) || rep.of < 1 || typeof ticker !== "string") return null;
  const side = right === "c" ? "calls" : "puts";
  const otherSide = right === "c" ? "puts" : "calls";
  if (rep.n === 0) {
    if (rep.cut > 0) return null;
    const kept = rep.of === 1 ? "the kept session before this one" : "the " + rep.of + " kept sessions before this one";
    const also = rep.other > 0 ? (rep.of === 1 ? "; its " + otherSide + " were" : "; its " + otherSide + " were, in " + rep.other + " of them") : "";
    return ticker + " " + side + " were not strong in " + kept + also + ".";
  }
  return ticker + " " + side + " were also strong in " + repeatKept(rep) + repeatJoin(rep) + repeatDays(rep) + ".";
}

export function repeatChip(rep) {
  if (!rep || !Number.isSafeInteger(rep.n) || rep.n < 1 || !Number.isSafeInteger(rep.of) || rep.of < 1) return null;
  return "Again " + (rep.cut > 0 ? "≥" : "") + rep.n + "/" + rep.of;
}
