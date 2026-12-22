import assert from "node:assert/strict";
import { bootFilm, SIZES } from "./film-boot.mjs";
import { boxesOf } from "./film-proof.mjs";

const lesson = (W, H) => {
  const x = Math.round(W * 0.05) + 4, small = W < 520;
  return { x, y: 18, w: W - 2 * x, h: H - 60, foot: H - 32, W, H, top: 18, phone: W < 1.3 * H, small, split: false, unit: small ? 3.4 : 4.6, words: 0, bare: false, above: 14 };
};
const ROOMS = [
  ...Object.entries(SIZES).filter(([, box]) => !box.bare),
  ...[320, 382, 460].map((W) => ["a column of " + W, lesson(W, Math.round(W * 1.06))]),
  ...[520, 600, 680, 760, 900, 1040].map((W) => ["a page of " + W, lesson(W, Math.round(W / 1.6))]),
];

function states(touch, steps) {
  if (!touch) return [null];
  const [lo, hi] = touch.limits ? touch.limits[touch.key] : [touch.min, touch.max], also = touch.key2 ? { [touch.key2]: (touch.limits[touch.key2][0] + touch.limits[touch.key2][1]) / 2 } : {};
  return [null, ...Array.from({ length: steps + 1 }, (_, i) => { const v = lo + (hi - lo) * i / steps; return { [touch.key]: touch.step >= 1 ? Math.round(v) : v, ...also }; })];
}

export function meetings(own, steps = 6) {
  const bad = [];
  let rooms = 0;
  for (const p of own.film.pictures) for (const [room, box] of ROOMS) for (const held of states(p.touch, steps)) {
    const words = boxesOf(own.draw(p.id, box, undefined, held).tags, box), where = `${p.id} in ${room}${held ? ", held at " + JSON.stringify(held) : ""}`;
    rooms += 1;
    words.forEach((a, i) => {
      if (a.y0 < box.y - (box.above || 0) - 0.5) bad.push(`${where}: "${a.text}" stands above its picture`);
      for (const b of words.slice(i + 1)) if (a.y1 > b.y0 + 1 && b.y1 > a.y0 + 1 && a.x1 + 6 > b.x0 && b.x1 + 6 > a.x0) bad.push(`${where}: "${a.text}" and "${b.text}" meet`);
    });
  }
  return { bad, rooms };
}

export function apart(film, crowded) {
  const { bad, rooms } = meetings(bootFilm(film));
  assert.deepEqual(bad.slice(0, 12), [], `the words of ${film} keep six pixels between them in every room a film or a lesson gives them`);
  const alive = crowded.filter(([, from, to]) => !meetings(bootFilm(film, [[from, to]])).bad.length).map(([name]) => name);
  assert.deepEqual(alive, [], "planted wrong builds whose words meet, and nobody noticed");
  return rooms;
}
