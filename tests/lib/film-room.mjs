import { SIZES } from "./film-boot.mjs";
import { boxesOf } from "./film-proof.mjs";

const SHAPES = { phone: [36, 26, 54, 18, 47], small: [31, 23, 43, 18, 38], desk: [50, 32, 102, 20, 200] };

const wrap = (text, most) => {
  let n = 1, w = 0;
  for (const word of text.split(" ")) {
    if (w && w + 1 + word.length > most) { n++; w = word.length; } else w += (w ? 1 : 0) + word.length;
  }
  return n;
};

export function roomy(t, own, slack = 8) {
  for (const p of own.film.pictures) {
    const h = p.touch, states = [], seen = new Set();
    for (let k = 0; k <= 60; k++) states.push([p.hold * k / 60, null]);
    if (h) {
      const lim = h.limits ? h.limits[h.key] : [h.min, h.max];
      for (let k = 0; k <= 80; k++) for (const u of h.key2 ? [0, 0.35, 0.7, 1] : [0]) states.push([undefined, { [h.key]: lim[0] + (lim[1] - lim[0]) * k / 80, ...(h.key2 ? { [h.key2]: h.limits[h.key2][0] + u * (h.limits[h.key2][1] - h.limits[h.key2][0]) } : {}) }]);
    }
    const said = states.map(([ms, held]) => [ms, held, own.text(p.id, ms, held)]), rest = own.text(p.id);
    for (const [size, [say, sayH, note, noteH, kind]] of Object.entries(SHAPES)) {
      const tall = (l) => wrap(l.say, say) * sayH + wrap(l.note, note) * noteH + wrap(l.kind, kind) * 22, room = tall(rest) + slack;
      for (const [ms, held, l] of said) {
        const key = l.kind + l.say.replace(/[\d.,]+/g, "#") + l.note.replace(/[\d.,]+/g, "#");
        if (seen.has(size + key)) continue;
        seen.add(size + key);
        t(tall(l) <= room, `${size}, ${p.id} ${held ? "at " + JSON.stringify(held) : "after " + Math.round(ms) + " ms"}: its words need more room than those of the finished picture: ${l.say} ${l.note}`);
      }
    }
  }
}

const RING = 24, lesson = (W, H) => { const x = Math.round(W * 0.05) + 4, small = W < 520; return { x, y: 18, w: W - 2 * x, h: H - 60, foot: H - 32, W, H, top: 18, phone: W < 1.3 * H, small, split: false, unit: small ? 3.4 : 4.6, words: 0, bare: false }; };
const ROOMS = [...Object.entries(SIZES).filter(([, b]) => !b.bare), ...[320, 460].map((W) => ["a column of " + W, lesson(W, Math.round(W * 1.06))]), ...[520, 760, 1040].map((W) => ["a page of " + W, lesson(W, Math.round(W / 1.6))]), ...[[288, 280], [358, 280], [608, 220], [640, 250], [643, 544]].map(([W, H]) => [`a lesson of ${W} by ${H}`, lesson(W, H)])];

function crosses(q, x0, y0, x1, y1) {
  let lo = 0, hi = 1;
  for (const [p, d, a, b] of [[x0, x1 - x0, q.x0, q.x1], [y0, y1 - y0, q.y0 + 3, q.y1 - 3]]) {
    if (Math.abs(d) < 1e-9) { if (p < a || p > b) return false; continue; }
    const u = (a - p) / d, v = (b - p) / d;
    lo = Math.max(lo, Math.min(u, v));
    hi = Math.min(hi, Math.max(u, v));
  }
  return lo <= hi;
}

export function clean(t, own, dim = 0.25) {
  const F = own.light.F;
  for (const p of own.film.pictures) for (const [room, box] of ROOMS) {
    const pen = own.draw(p.id, box), words = boxesOf(pen.tags, box);
    for (const [name, g] of pen.groups) for (const at of g.at) {
      const [x0, y0, x1, y1, , core] = pen.f.subarray(at * F, at * F + F);
      if (core >= dim) for (const q of words) t(!crosses(q, x0, y0, x1, y1), `${p.id} in ${room}: a light of "${name}" runs through "${q.text}"`);
    }
  }
}

export function ringed(t, own, steps = 40) {
  const F = own.light.F;
  for (const p of own.film.pictures) {
    const h = p.touch, [lo, hi] = h.limits ? h.limits[h.key] : [h.min, h.max], also = h.key2 ? [0, 0.25, 0.5, 0.75, 1].map((u) => ({ [h.key2]: h.limits[h.key2][0] + u * (h.limits[h.key2][1] - h.limits[h.key2][0]) })) : [{}];
    for (const [room, box] of ROOMS) for (let i = -1; i <= steps; i++) for (const more of i < 0 ? [null] : also) {
      const held = more ? { [h.key]: lo + (hi - lo) * i / steps, ...more } : undefined, pen = own.draw(p.id, box, undefined, held), me = pen.f.subarray(pen.groups.get("me").at[0] * F);
      const words = boxesOf(pen.tags, box), met = words.flatMap((a, k) => words.slice(k + 1).filter((c) => a.y1 > c.y0 + 1 && c.y1 > a.y0 + 1 && a.x1 + 6 > c.x0 && c.x1 + 6 > a.x0).map((c) => `"${a.text}" and "${c.text}"`));
      t(!met.length, `${p.id} in ${room}${held ? " at " + JSON.stringify(held) : ""}: ${met[0]} meet`);
      for (const q of words) {
        const gap = Math.hypot(Math.max(q.x0 - me[0], 0, me[0] - q.x1), Math.max(q.y0 - me[1], 0, me[1] - q.y1));
        t(gap >= RING, `${p.id} in ${room}${held ? " at " + JSON.stringify(held) : ""}: "${q.text}" stands ${gap.toFixed(1)} px from the light, under its ring`);
      }
    }
  }
}

const LESSONS = [[288, 280], [358, 280], [640, 250], [643, 544]].map(([W, H]) => [`a lesson of ${W} by ${H}`, lesson(W, H)]);

export function wide(t, own, name, says, least = 6) {
  const h = own.pic(name).touch, lim = (k) => (h.limits ? h.limits[k] : [h.min, h.max]);
  for (const [room, box] of [...LESSONS, ["a phone", SIZES.phone], ["a desk", SIZES.desk]]) {
    const s = own.at(name), [x, y] = h.at(s, box), [a, b] = lim(h.key).map((v) => h.at(own.at(name, undefined, { [h.key]: v }), box)), level = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), base = level ? x : y;
    const from = Math.ceil(Math.min(level ? a[0] : a[1], level ? b[0] : b[1]) - 12 - base), to = Math.floor(Math.max(level ? a[0] : a[1], level ? b[0] : b[1]) + 12 - base);
    let run = 0, best = 0;
    for (let d = from; d <= to; d++) {
      const v = level ? h.of(x + d, y, s, box) : h.of(x, y + d, s, box), held = typeof v === "object" ? { ...v } : { [h.key]: v };
      for (const k of Object.keys(held)) held[k] = Math.min(lim(k)[1], Math.max(lim(k)[0], held[k]));
      run = says.test(own.text(name, undefined, held).say) ? run + 1 : 0;
      best = Math.max(best, run);
    }
    t(best >= least, `${name} in ${room}: a finger that moves in whole pixels finds "${says.source}" on ${best} of them, and needs ${least}`);
  }
}
