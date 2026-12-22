import { exercisePays, multOf } from "./flows-book-value.js";

const FLAT = 1e-9;
const ENDED = Object.freeze({ least: 0, most: 0 });

const unitsOf = (p) => p.legs.map((l) => ({ y: l.y, k: l.k, x: l.x, w: p.n * l.q * multOf(l) }));
const daysOf = (legs) => new Set(legs.filter((l) => l.y !== "S").map((l) => l.x)).size;
const plus = (a, b) => (a === null || b === null ? null : a + b);

function extremes(legs) {
  if (!legs.length) return ENDED;
  const pays = (S) => legs.reduce((s, l) => s + l.w * exercisePays(l, S), 0), steep = legs.reduce((s, l) => s + (l.y === "P" ? 0 : l.w), 0);
  const corners = [0, ...legs.filter((l) => l.y !== "S").map((l) => l.k)].map(pays);
  return { least: steep < -FLAT ? null : Math.min(...corners), most: steep > FLAT ? null : Math.max(...corners) };
}

export function bookEnds(list) {
  const names = new Map();
  let settled = 0;
  for (const p of list) {
    if (p.cost === null || p.part) return null;
    settled += p.cash - p.cost;
    names.set(p.t, [...(names.get(p.t) || []), ...unitsOf(p)]);
  }
  const each = [...names.values()];
  if (!each.some((legs) => legs.length) || each.some((legs) => daysOf(legs) > 1)) return null;
  return each.map(extremes).reduce((s, e) => ({ least: plus(s.least, e.least), most: plus(s.most, e.most) }), { least: settled, most: settled });
}

export const positionEnds = (p) => bookEnds([p]);
