import { fixedHalfUp, formatFixed, wholePercent } from "./flows-display-round.js";

export const REACTION = Object.freeze({ USUAL: 1, SESSION_MIN: 390, HALF: 0.5, OFFSET_MIN: 180 });

export const LINE_STATES = Object.freeze(["within", "after", "most", "still", "with", "late", "turn", "gap", "wait"]);

export const beyondUsual = (line) => Boolean(line) && line.state !== "within" && line.state !== "wait";

export const HEAVY = Object.freeze(["major", "real"]);

const num = (x) => typeof x === "number" && Number.isFinite(x);
const priced = (x) => num(x) && x > 0;
const MINUTE = 60000;
const CLOSE = Object.freeze([null, 0]);

export const ownTypical = (typical, marketShare) => (priced(typical) ? typical * Math.sqrt(1 - Math.min(1, Math.max(0, num(marketShare) ? marketShare : 0))) : null);

export const usualMove = (ownDay, minutes = REACTION.SESSION_MIN) => (priced(ownDay) && num(minutes) && minutes >= 0 ? REACTION.USUAL * ownDay * Math.sqrt(minutes / REACTION.SESSION_MIN) : null);

export function ownPath({ px, prev, market = null, beta = null, group = null }) {
  if (!Array.isArray(px) || !priced(prev) || !market || !Array.isArray(market.px) || !priced(market.prev)) return [];
  const b = num(beta) ? beta : 1;
  return px.map((p, i) => {
    const m = market.px[i], g = group === null ? 0 : group[i];
    return priced(p) && priced(m) && num(g) ? Math.log(p / prev) - b * Math.log(m / market.prev) - g : null;
  });
}

export function stepOf(at) {
  const gaps = at.slice(1).map((t, i) => t - at[i]).filter((x) => x > 0).sort((a, b) => a - b);
  return gaps.length ? gaps[gaps.length >> 1] : null;
}

const simple = (x) => Math.expm1(x);

export function reactionOf({ at, own, from, opens, ownDay }) {
  const reads = [];
  if (!Array.isArray(at) || !Array.isArray(own) || !num(from) || !num(opens) || usualMove(ownDay) === null) return null;
  at.forEach((t, i) => { if (num(t) && t >= opens && num(own[i])) reads.push([t, own[i]]); });
  const step = stepOf(reads.map(([t]) => t));
  if (!reads.length || step === null) return null;
  const first = reads[0], last = reads[reads.length - 1], day = last[1], moved = (a, b) => Math.abs(b[1] - a[1]) >= usualMove(ownDay, a === CLOSE ? REACTION.SESSION_MIN : (b[0] - a[0]) / MINUTE);
  const line = (state, x = {}) => ({ state, share: null, before: null, after: null, near: null, by: null, from, asOf: last[0], step: Math.round(step / MINUTE), day: simple(day), ...x });
  if (from > last[0]) return line("wait");
  if (from < opens) {
    if (first[0] - opens > step) return null;
    const held = moved(CLOSE, first), parts = { before: 0, after: simple(day), near: simple(first[1]), by: first[0] };
    return moved(CLOSE, last) ? line("gap", { ...parts, held, back: held && first[1] * day < 0 }) : line("within", parts);
  }
  if (from < first[0]) return null;
  let p = 0;
  while (p + 1 < reads.length && reads[p + 1][0] <= from) p++;
  if (p + 1 >= reads.length) return line("wait");
  let m = p + 1;
  while (m + 1 < reads.length && reads[m][0] < from + step) m++;
  const before = reads[p][1], around = reads[p + 1][1] - before, rest = day - reads[p + 1][1], after = around + rest, had = moved(CLOSE, reads[p]);
  const parts = { before: simple(before), after: simple(after), near: simple(reads[m][1] - before), by: reads[p + 1][0] };
  if (!moved(reads[p], last)) return line("within", parts);
  if (had && before * after < 0) return line("turn", parts);
  if (!moved(reads[p], reads[p + 1])) return had ? line("after", { ...parts, share: after / day }) : line("still", parts);
  const move = had ? day : after, held = around / move, least = rest / move, most = after / move;
  if (held >= REACTION.HALF) return line("with", { ...parts, share: held <= 1 ? held : null });
  if (least >= REACTION.HALF && most >= REACTION.HALF) return line("most", parts);
  if (least <= REACTION.HALF && most <= REACTION.HALF) return line("late", parts);
  return null;
}

const signed = (x, digits = 1) => formatFixed(x, { dp: digits, shift: 2, suffix: "%", plus: true });
const sized = (x, digits = 1) => signed(Math.abs(x), digits).replace("+", "");
const way = (x) => (x < 0 ? "down" : "up");

export function clockOf(ms) {
  const minutes = Math.floor(ms / MINUTE) + REACTION.OFFSET_MIN, m = ((minutes % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0") + " TRT";
}

export function reactionSaid(r) {
  if (!r) return null;
  if (r.state === "within") return `${signed(r.after)} since, within its usual move.`;
  if (r.state === "after") return `${wholePercent(r.share)}% of the move came after it.`;
  if (r.state === "most") return "Most of the move came after it.";
  if (r.state === "still") return "Beyond the market it had not moved.";
  if (r.state === "late") return "Most of the move came before it.";
  if (r.state === "with") return `${r.share === null ? "The" : wholePercent(r.share) + "% of the"} move came around it.`;
  if (r.state === "turn") return `${way(r.before) === "up" ? "Up" : "Down"} ${sized(r.before)} before it, ${way(r.after)} ${sized(r.after)} after.`;
  if (r.state === "gap") return r.held ? `${signed(r.near)} on its own by ${clockOf(r.by)}${r.back ? `, ${signed(r.day)} by ${clockOf(r.asOf)}` : ""}.` : `${signed(r.day)} on its own by ${clockOf(r.asOf)}.`;
  return null;
}

export function standing(list) {
  const able = list.map((x, i) => ({ i, r: x.line, c: x.class })).filter(({ r, c }) => r && HEAVY.includes(c) && r.near * r.after > 0 && r.after * r.day > 0);
  able.sort((a, b) => Math.abs(b.r.near) - Math.abs(a.r.near) || HEAVY.indexOf(a.c) - HEAVY.indexOf(b.c) || b.r.from - a.r.from);
  return able.length ? able[0].i : -1;
}

export const roundTo = (x, digits) => (num(x) ? Number((x < 0 ? "-" : "") + fixedHalfUp(Math.abs(x), digits)) : null);
