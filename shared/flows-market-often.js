import { SESSION_DAYS, sessionIndex } from "./flows-calendar.js";

export const OFTEN_LEAST = 40;
export const PAST_CODES = Object.freeze(["broad-rise", "broad-fall", "narrow-rise", "narrow-fall", "half-rise", "half-fall", "plain-rise", "plain-fall", "rise-unpaid", "fall-bought", "premium-alone", "premium-with", "vol-with-rise", "calm-fall", "vol-alone", "relief", "stress", "rotation", "quiet"]);
const VOL_CODES = Object.freeze(["vol-with-rise", "calm-fall", "vol-alone", "relief", "stress", "quiet"]);

const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});

export function hexOf(flags) {
  let out = "";
  for (let i = 0; i < flags.length; i += 4) out += ((flags[i] ? 8 : 0) | (flags[i + 1] ? 4 : 0) | (flags[i + 2] ? 2 : 0) | (flags[i + 3] ? 1 : 0)).toString(16);
  return out;
}

const bit = (hex, i) => (parseInt(hex[i >> 2] || "0", 16) >> (3 - (i & 3))) & 1;

export const pastOn = (dossier) => obj(obj(obj(dossier).past)[obj(dossier).slot === "night" ? "night" : "close"]);

export function oftenOf(past, codes) {
  const p = obj(past), known = (Array.isArray(codes) ? codes : []).filter(Boolean);
  if (!known.length || !known.every((c) => PAST_CODES.includes(c))) return null;
  const vol = known.some((c) => VOL_CODES.includes(c)), n = vol ? p.m : p.n, over = vol ? p.priced : p.seen, from = sessionIndex(p.from);
  if (!(n >= OFTEN_LEAST) || typeof over !== "string" || from === null) return null;
  let k = 0, last = null;
  const on = new Uint8Array(4 * over.length);
  for (let i = 0; i < on.length; i++) if (bit(over, i) && known.every((c) => bit(obj(p.held)[c] || "", i))) { on[i] = 1; k += 1; last = SESSION_DAYS[from + i]; }
  return { k, n, last, on: hexOf(on), over };
}
