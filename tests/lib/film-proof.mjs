import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { bootFilm, SIZES } from "./film-boot.mjs";

const MAKER = "../gen-films-c-fixtures.py";
const ONE = /(?<![\d.,])1 (days|steps|samples|readings|sources|years)\b/;

export function answer(flags) {
  for (const [flag, make] of Object.entries(flags)) if (process.argv.includes(flag)) { writeFileSync(1, JSON.stringify(make())); process.exit(0); }
}

export function reference(film) {
  const want = JSON.parse(readFileSync(new URL(`../fixtures-film-${film}.json`, import.meta.url), "utf8"));
  const maker = createHash("sha256").update(readFileSync(new URL(MAKER, import.meta.url))).digest("hex");
  assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
  return want;
}

export function census(film, stats, fits = () => true, many = 1000) {
  const own = bootFilm(film), out = [];
  for (let i = 1; i <= many; i++) { const w = own.film.make(own.light.KIT, `${film}-${i}`); out.push({ stats: stats(w, own.film.pure), fits: Boolean(fits(w, own.film.pure)) }); }
  return out;
}

export function ordinary(t, own, film, want, stats, fits = () => true) {
  const mine = stats(own.film.data, own.film.pure);
  t(own.film.pure.SEED === `${film}-${want.typical.first}`, "the sample is the first ordinary one, by the rule the generator applied to a thousand");
  t(fits(own.film.data, own.film.pure), "and the sentence it is shown with is true of it");
  for (const [name, [lo, hi]] of Object.entries(want.typical.bands)) t(mine[name] >= lo - 1e-9 && mine[name] <= hi + 1e-9, `its ${name}, ${mine[name]}, lies in the middle half of a thousand samples, ${lo} to ${hi}`);
}

export function reach(own, visit) {
  for (const p of own.film.pictures) {
    const h = p.touch;
    if (!h) continue;
    const n = Math.min(240, Math.round((h.max - h.min) / h.step));
    for (let i = 0; i <= n; i++) { const v = h.min + (h.max - h.min) * i / n; visit(p, h, v, own.text(p.id, undefined, { [h.key]: v })); }
  }
}

export function speaks(t, own) {
  const line = (where, text) => {
    t(!/undefined|NaN|null|Infinity|\[object|-\d|\u22120(\.0+)?(?![\d.])/.test(text), `${where}: a broken line: ${text}`);
    t(!ONE.test(text), `${where}: one of something in the plural: ${text}`);
    for (const part of text.split(/(?<=[.!?])\s+/)) t(part.split(/\s+/).filter(Boolean).length <= 14, `${where}: more than fourteen words: ${part}`);
  };
  reach(own, (p, h, v, l) => { const where = `${p.id} at ${h.key} ${v}`; for (const text of [l.figure, l.kind, l.say, l.note, h.text(l.s)]) line(where, text); });
  for (const p of own.film.pictures) for (let k = 0; k <= 40; k++) { const l = own.text(p.id, p.hold * k / 40); for (const text of [l.figure, l.kind, l.say, l.note]) line(`${p.id} at ${Math.round(p.hold * k / 40)} ms`, text); }
}

export function grips(t, own, name, values, { sizes = Object.keys(SIZES), error = 1e-6 } = {}) {
  const h = own.pic(name).touch;
  for (const size of sizes) for (const v of values) {
    const b = SIZES[size], s = own.at(name, undefined, { [h.key]: v }), [x, y] = h.at(s, b), back = h.of(x, y, s, b);
    if (b.bare) continue;
    t(Math.abs(back - v) <= error, `${size}, ${name}: the finger at ${v} gives back ${back}`);
    t(x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 14 && y <= b.H - 12, `${size}, ${name}: the handle at ${v} stays inside the picture (${Math.round(x)}, ${Math.round(y)})`);
  }
}

const WIDE = { i: 0.25, l: 0.25, j: 0.26, t: 0.34, f: 0.33, r: 0.37, m: 0.85, w: 0.78, " ": 0.25, ".": 0.27, ",": 0.27, "%": 0.82 };
export function boxesOf(tags, box) {
  const big = box.W > 2000, base = big ? 17 : box.W < 700 && !box.bare && box.H > 500 ? 12 : 13, high = big ? 22 : 16;
  return tags.filter((q) => q.o.k === undefined || q.o.k > 0.15).map((q) => {
    const size = q.o.fig ? base * 1.2 : base, pad = box.small ? 8 : 16, w = [...q.text].reduce((a, c) => a + (WIDE[c] || (/[a-z\u03c7]/.test(c) ? 0.56 : /[A-Z]/.test(c) ? 0.68 : 0.6)), 0) * size, raw = q.x - (q.o.align === "c" ? w / 2 : q.o.align === "r" ? w : 0), x = Math.min(Math.max(raw, pad), Math.max(pad, box.W - pad - w)), y = q.y - (q.o.mid ? high / 2 : q.o.up ? high : 0);
    return { id: q.id, text: q.text, x0: x, x1: x + w, y0: y, y1: y + high };
  });
}
export function labels(t, own, { sizes = Object.keys(SIZES).filter((q) => q !== "poster"), steps = 12 } = {}) {
  for (const p of own.film.pictures) {
    const h = p.touch, states = [null, ...(h ? Array.from({ length: steps + 1 }, (_, i) => ({ [h.key]: h.min + (h.max - h.min) * i / steps })) : [])];
    for (const size of sizes) for (const held of states) {
      const b = SIZES[size], all = boxesOf(own.draw(p.id, b, undefined, held).tags, b), where = `${size}, ${p.id}${held ? " at " + Object.values(held)[0].toFixed(3) : ""}`;
      for (const q of all) t(q.y0 >= b.y - 0.5, `${where}: "${q.text}" stands ${(b.y - q.y0).toFixed(0)} px above its picture`);
      all.forEach((a, i) => { for (const c of all.slice(i + 1)) t(a.y1 <= c.y0 + 1 || c.y1 <= a.y0 + 1 || a.x1 + 6 <= c.x0 || c.x1 + 6 <= a.x0, `${where}: "${a.text}" and "${c.text}" meet`); });
    }
  }
}

export function kin(t, own, sizes = ["phone", "desk"]) {
  for (const size of sizes) {
    let was = null;
    for (const p of own.film.pictures) {
      const pen = own.draw(p.id, SIZES[size]);
      if (was) for (const [name, g] of pen.groups) if (g.from !== null && g.at.length) t(was.has(typeof g.from === "string" ? g.from : name), `${size}, ${p.id}: the group ${name} comes from marks of the picture before it, not from whatever was left over`);
      was = pen.groups;
    }
  }
}

export function prove(film, judge, plants, gist) {
  let checks = 0;
  const run = (own, first) => { const bad = []; judge(own, (ok, note) => { checks++; if (!ok) { bad.push(note); if (first) throw new Error(note); } }); return bad; };
  assert.deepEqual(run(bootFilm(film), false).slice(0, 12), [], `the ${film} film`);
  const alive = [];
  for (const [name, from, to] of plants) {
    let bad;
    const own = bootFilm(film, [[from, to]]);
    try { bad = run(own, true); } catch (e) { bad = [String(e.message)]; }
    if (!bad.length) alive.push(name);
  }
  assert.deepEqual(alive, [], "planted wrong builds that passed");
  console.log(`\u2713 film-${film}: ${checks} assertions \u2014 ${gist}, ${plants.length} planted wrong builds caught`);
}
