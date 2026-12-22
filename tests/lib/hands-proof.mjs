import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { meetings } from "./film-apart.mjs";
import { lint, SIZES } from "./film-boot.mjs";
import { boxesOf } from "./film-proof.mjs";

const room = (W, H) => { const x = Math.round(W * 0.05) + 4, small = W < 520; return Object.freeze({ x, y: 18, w: W - 2 * x, h: H - 60, foot: H - 32, W, H, top: 18, phone: W < 1.3 * H, small, split: false, unit: small ? 3.4 : 4.6, words: 0, bare: false }); };
export const ROOMS = Object.freeze({ page: room(643, 544), screen: room(1656, 1080), middle: room(1085, 724), tablet: room(468, 372), pocket: room(358, 280), narrow: room(288, 280), lying: room(640, 250), low: room(608, 220), figure: room(342, 363) });
assert.deepEqual({ ...ROOMS.figure }, { ...SIZES.figure }, "a lesson's room is measured here as the engine measures it");
export const BOXES = Object.freeze({ ...Object.fromEntries(Object.entries(SIZES).filter(([name]) => name !== "poster")), ...ROOMS });

const RING = 24;

export function fixture(film, generator) {
  const at = (name) => new URL("../" + name, import.meta.url), want = JSON.parse(readFileSync(at(`fixtures-film-${film}.json`), "utf8"));
  assert.equal(want.provenance.generator_sha256, createHash("sha256").update(readFileSync(at(generator))).digest("hex"), "the fixture was written by the generator as it stands: run it again");
  return want;
}

export const rules = (own) => [...lint(own).filter((line) => !/^\d pictures, not four to seven$/.test(line)), ...meetings(own).bad];

export function marks(own, name, box, state, ms) {
  const pen = own.draw(name, box, ms, state), F = own.light.F, tones = own.light.TONE;
  const of = (group) => (pen.groups.has(group) ? pen.groups.get(group).at : []).map((i) => { const [x0, y0, x1, y1, w, core, glow, heat, tone] = pen.f.subarray(i * F, i * F + 9); return { x0, y0, x1, y1, w, core, glow, heat, tone: Object.keys(tones).find((k) => tones[k] === tone) }; });
  return { pen, of, one: (group) => of(group)[0], me: of("me")[0], tag: (id) => pen.tags.find((q) => q.id === id), box };
}

export function held(t, own, name, places, error = 1e-6) {
  const h = own.pic(name).touch;
  for (const [size, box] of Object.entries(BOXES)) for (const v of places) {
    const s = own.at(name, undefined, { [h.key]: v }), [x, y] = h.at(s, box), back = h.of(x, y, s, box), me = marks(own, name, box, { [h.key]: v }).me;
    t(Math.abs(back - v) <= error, `${size}, ${name}: the finger at ${v} gives back ${back}`);
    t(Math.abs(me.x0 - x) < 0.02 && Math.abs(me.y0 - y) < 0.02, `${size}, ${name}: at ${v} the light stands where the finger takes it`);
    t(x >= box.x - 1 && x <= box.x + box.w + 1 && y >= box.y - 14 && y <= box.H - 12, `${size}, ${name}: the light at ${v} stays inside the picture (${Math.round(x)}, ${Math.round(y)})`);
    t(h.near(x, y, s, box), `${size}, ${name}: a finger on the light at ${v} takes it`);
  }
}

export function apart(t, own, name, places) {
  const h = own.pic(name).touch;
  for (const [size, box] of Object.entries(BOXES)) for (const v of [null, ...places]) {
    const m = marks(own, name, box, v === null ? null : { [h.key]: v }), all = boxesOf(m.pen.tags, box), where = `${size}, ${name}${v === null ? "" : " at " + v}`;
    for (const q of all) { const gap = Math.hypot(Math.max(q.x0 - m.me.x0, 0, m.me.x0 - q.x1), Math.max(q.y0 - m.me.y0, 0, m.me.y0 - q.y1)); t(gap >= RING, `${where}: "${q.text}" stands under the ring of the light, ${gap.toFixed(1)} px from it`); }
    for (const q of all) { t(q.y0 >= box.y - 0.5 - (box.y > 40 ? 0 : 14) && q.y1 <= box.H + 1, `${where}: "${q.text}" stands outside its picture`); t(q.x1 <= box.W + 0.5 && q.x0 >= -0.5, `${where}: "${q.text}" is cut at the side`); }
    all.forEach((a, i) => { for (const c of all.slice(i + 1)) t(a.y1 <= c.y0 + 1 || c.y1 <= a.y0 + 1 || a.x1 + 6 <= c.x0 || c.x1 + 6 <= a.x0, `${where}: "${a.text}" and "${c.text}" meet`); });
  }
}

export function clear(t, own, name, places, ids, groups, dim = 0.25) {
  const h = own.pic(name).touch, cross = (q, m) => {
    let lo = 0, hi = 1;
    for (const [p, d, a, b] of [[m.x0, m.x1 - m.x0, q.x0, q.x1], [m.y0, m.y1 - m.y0, q.y0 + 3, q.y1 - 3]]) {
      if (Math.abs(d) < 1e-9) { if (p < a || p > b) return false; continue; }
      const u = (a - p) / d, v = (b - p) / d;
      lo = Math.max(lo, Math.min(u, v));
      hi = Math.min(hi, Math.max(u, v));
    }
    return lo < hi;
  };
  for (const [size, box] of Object.entries(BOXES)) for (const v of [null, ...places]) {
    const m = marks(own, name, box, v === null ? null : { [h.key]: v }), all = boxesOf(m.pen.tags, box).filter((q) => ids.includes(q.id)), lines = groups.flatMap((g) => m.of(g)).filter((q) => q.core > dim);
    for (const q of all) t(!lines.some((l) => cross(q, l)), `${size}, ${name}${v === null ? "" : " at " + v}: a line runs through "${q.text}"`);
  }
}

export function steady(t, own, name, places) {
  const h = own.pic(name).touch, column = ROOMS.pocket.W, long = (text) => { const [q] = boxesOf([{ id: "say", text, x: 9, y: 0, o: {} }], { W: 5000, H: 280, small: true }); return (q.x1 - q.x0) / 17 * 15; };
  for (const v of [null, ...places]) {
    const { say } = own.text(name, undefined, v === null ? null : { [h.key]: v }), px = long(say);
    t(px > 1.1 * column && px < 1.9 * column, `${name}${v === null ? "" : " at " + v}: the sentence takes two lines of a phone, no more and no less, so the lesson under it stays where it is: ${px.toFixed(0)} px of ${column}, ${say}`);
  }
}
