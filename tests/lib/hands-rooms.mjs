import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { meetings } from "./film-apart.mjs";
import { bootFilm, lint, SIZES } from "./film-boot.mjs";
import { boxesOf } from "./film-proof.mjs";

const room = (W, H) => { const x = Math.round(W * 0.05) + 4; return Object.freeze({ x, y: 18, w: W - 2 * x, h: H - 60, foot: H - 32, W, H, top: 18, phone: W < 1.3 * H, small: W < 520, split: false, unit: W < 520 ? 3.4 : 4.6, words: 0, bare: false }); };
export const ROOMS = Object.freeze({ lesson: room(342, 280), narrow: room(288, 280), lying: room(640, 250), flat: room(608, 220), page: room(643, 544), column: room(580, 544), broad: room(900, 640), screen: room(1600, 1080), small: SIZES.small, phone: SIZES.phone, low: SIZES.low, desk: SIZES.desk, wide: SIZES.wide });

export function reference(film, maker) {
  const want = JSON.parse(readFileSync(new URL(`../fixtures-film-${film}.json`, import.meta.url), "utf8"));
  assert.equal(want.provenance.generator_sha256, createHash("sha256").update(readFileSync(new URL("../" + maker, import.meta.url))).digest("hex"), "the fixture was written by the generator as it stands: run it again");
  return want;
}

export const number = (text) => Number(String(text).replace("\u2212", "-").replace(/[^\d.eE+-]/g, ""));
export const prints = (text, value, digits) => Math.abs(number(text) - value) <= 0.5 * 10 ** -digits + 1e-9 && (String(text).split(".")[1] || "").replace(/\D/g, "").length === digits;

export function marks(own, pen, group) {
  const F = own.light.F, g = pen.groups.get(group);
  assert.ok(g, `the picture has no group named ${group}`);
  return g.at.map((i) => { const f = pen.f; return { x0: f[i * F], y0: f[i * F + 1], x1: f[i * F + 2], y1: f[i * F + 3], half: f[i * F + 4], core: f[i * F + 5], glow: f[i * F + 6], heat: f[i * F + 7], tone: f[i * F + 8] }; });
}

export function grips(t, own, name, values, error = 1e-6) {
  const h = own.pic(name).touch;
  for (const [size, b] of Object.entries(ROOMS)) for (const v of values) {
    const s = own.at(name, undefined, { [h.key]: v }), [x, y] = h.at(s, b), back = h.of(x, y, s, b);
    t(Math.abs(back - v) <= error, `${size}, ${name}: the finger at ${v} gives back ${back}`);
    t(x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 14 && y <= b.H - 12, `${size}, ${name}: the handle at ${v} stays inside the picture (${Math.round(x)}, ${Math.round(y)})`);
  }
}

export function story(t, own, name, holds, end = 6000) {
  const seen = new Set();
  for (let ms = own.pic(name).after; ms <= end; ms += 25) {
    const l = own.text(name, ms), rule = holds.find(([say]) => say.test(l.say));
    seen.add(l.say);
    t(rule && rule[1](l.s), `${name} after ${Math.round(ms)} ms of its story: "${l.say}" is not true there`);
  }
  t(seen.size <= 4, `${name}: ${seen.size} sentences while it tells its story, nobody can read them`);
}

export function struck(own, pen, words) {
  const { F } = own.light, f = pen.f, hits = [];
  for (const [name, g] of pen.groups) for (const i of g.at) {
    const [x0, y0, x1, y1, , core] = f.subarray(i * F, i * F + 6), dx = x1 - x0, dy = y1 - y0;
    if (core < 0.12) continue;
    for (const q of words) {
      let from = 0, to = 1;
      for (const [p, r] of [[-dx, x0 - q.x0 - 1], [dx, q.x1 - 1 - x0], [-dy, y0 - q.y0 - 3], [dy, q.y1 - 3 - y0]]) {
        if (Math.abs(p) < 1e-6) { if (r < 0) to = -1; } else if (p < 0) from = Math.max(from, r / p); else to = Math.min(to, r / p);
      }
      if (from <= to) hits.push([q.text, name]);
    }
  }
  return hits;
}

export function clear(t, own, name, values, sizes = ["lesson", "column"]) {
  for (const size of sizes) for (const v of values) {
    const pen = own.draw(name, ROOMS[size], undefined, { [own.pic(name).touch.key]: v }), [hit] = struck(own, pen, boxesOf(pen.tags, ROOMS[size]));
    t(!hit, `${size}, ${name} at ${v}: light of "${hit && hit[1]}" runs through the words "${hit && hit[0]}"`);
  }
}

export function labels(t, own, steps = 30) {
  for (const p of own.film.pictures) {
    const h = p.touch, states = [null, ...Array.from({ length: steps + 1 }, (_, i) => ({ [h.key]: h.min + (h.max - h.min) * i / steps }))];
    for (const [size, b] of Object.entries(ROOMS)) for (const held of states) {
      const pen = own.draw(p.id, b, undefined, held), all = boxesOf(pen.tags, b), [x, y] = h.at(own.at(p.id, undefined, held), b), where = `${size}, ${p.id}${held ? " at " + Object.values(held)[0].toFixed(3) : ""}`;
      for (const q of all) t(Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.y0 - y, 0, y - q.y1)) >= 24, `${where}: the ring around the finger lies on "${q.text}"`);
      const [hit] = struck(own, pen, all);
      t(!hit, `${where}: light of "${hit && hit[1]}" runs through the words "${hit && hit[0]}"`);
      for (const q of all) t(q.y0 >= b.y - 16 && q.y1 <= b.H + 1, `${where}: "${q.text}" stands outside its picture (${q.y0.toFixed(0)} to ${q.y1.toFixed(0)} of ${b.H})`);
      all.forEach((a, i) => { for (const c of all.slice(i + 1)) t(a.y1 <= c.y0 + 1 || c.y1 <= a.y0 + 1 || a.x1 + 5 <= c.x0 || c.x1 + 5 <= a.x0, `${where}: "${a.text}" and "${c.text}" meet`); });
    }
  }
}

export function prove(film, judge, plants, gist) {
  let checks = 2;
  const source = readFileSync(new URL(`../../assets/js/films/${film}.js`, import.meta.url)), weight = gzipSync(source, { level: 9 }).length;
  assert.ok(weight < 9216, `${film}.js weighs ${weight} bytes compressed, more than nine kilobytes`);
  assert.ok(!/localStorage|sessionStorage|fetch\(|XMLHttp|innerHTML|Math\.random|Date\.now|new Date|https?:/.test(source), `${film}.js is drawn from what is written in it alone`);
  const run = (own, first) => { const bad = []; judge(own, (ok, note) => { checks++; if (!ok) { bad.push(note); if (first) throw new Error(note); } }, !first); return bad; };
  const own = bootFilm(film), poor = lint(own).filter((q) => !/pictures, not four to seven$/.test(q));
  checks++;
  assert.deepEqual([...run(own, false), ...poor, ...meetings(own).bad].slice(0, 14), [], `the ${film} pictures`);
  const alive = [];
  for (const [name, from, to] of plants) {
    let bad;
    const wrong = bootFilm(film, [[from, to]]);
    try { bad = run(wrong, true); } catch (e) { bad = [String(e.message)]; }
    if (!bad.length) alive.push(name);
    if (process.argv.includes("--plants")) console.log(name, "|", bad[0]);
  }
  assert.deepEqual(alive, [], "planted wrong builds that passed");
  console.log(`\u2713 film-${film}: ${checks} assertions \u2014 ${gist}, ${plants.length} planted wrong builds caught`);
}
