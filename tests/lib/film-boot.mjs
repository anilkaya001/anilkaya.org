import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL("../../assets/js/" + path, import.meta.url), "utf8");

export function patched(source, edits, name) {
  let out = source;
  for (const [from, to] of edits) {
    assert.equal(out.split(from).length, 2, `the planted build no longer applies exactly once to ${name}: ${from}`);
    out = out.replace(from, () => to);
  }
  return out;
}

export function bootLight(edits = []) {
  const box = vm.createContext({ console, BigInt, performance });
  vm.runInContext(patched(read("light.js"), edits, "light.js"), box, { filename: "light.js" });
  return { box, light: vm.runInContext("globalThis.__LightTest", box) };
}

export function bootFilm(id, edits = [], engine = []) {
  const { box, light } = bootLight(engine);
  vm.runInContext(patched(read(`films/${id}.js`), edits, `films/${id}.js`), box, { filename: `films/${id}.js` });
  const film = vm.runInContext("globalThis.__FilmTest", box);
  assert.ok(film && Array.isArray(film.pictures), `films/${id}.js shows its film to Node as __FilmTest`);
  film.data = Object.freeze(film.make ? film.make(light.KIT) : {});
  const pic = (name) => film.pictures[typeof name === "number" ? name : film.pictures.findIndex((p) => p.id === name)];
  const at = (name, ms, own) => { const p = pic(name); return light.settle(film, p, film.data, ms === undefined ? (p.hold === undefined ? 8000 : p.hold) : ms, own || null); };
  const text = (name, ms, own) => { const p = pic(name), s = at(name, ms, own), f = p.figure ? p.figure(s) : "", v = (q) => (typeof q === "function" ? q(s) : q || ""); return { kind: v(p.kind), figure: f && typeof f === "object" ? f.text : String(f), say: v(p.say), note: v(p.note), s }; };
  const draw = (name, box2, ms, own) => { const p = pic(name), pen = new light.Pen(); pen.start(box2); p.draw(pen, at(name, ms, own), box2); return pen; };
  return { film, light, pic, at, text, draw };
}

const boxed = (W, H) => { const phone = W < 700, x = phone ? 24 : Math.round(Math.max(56, W * 0.055)), top = phone ? (H < 640 ? 68 : 78) : Math.round(Math.max(84, H * 0.1)), y = top + (phone ? 178 : Math.round(Math.min(330, Math.max(196, H * 0.24)))), foot = H - (phone ? 92 : 104); return { x, y, w: W - 2 * x, h: Math.max(80, foot - y - 22), foot, W, H, top, phone, small: phone, split: false, unit: phone ? 3.4 : W > 2000 ? 6 : 4.6, words: y - 18, bare: false }; };
export const SIZES = Object.freeze({ small: boxed(320, 568), phone: boxed(390, 844), desk: boxed(1440, 900), wide: boxed(2560, 1440), low: Object.freeze({ x: 372, y: 64, w: 459, h: 200, foot: 286, W: 844, H: 390, top: 64, phone: false, small: false, split: true, unit: 4.6, words: 0, bare: false }), poster: Object.freeze({ x: 38, y: 30, w: 404, h: 240, foot: 280, W: 480, H: 300, top: 30, phone: false, small: true, split: false, unit: 3.4, words: 0, bare: true }), figure: Object.freeze({ x: 21, y: 18, w: 300, h: 311, foot: 339, W: 342, H: 363, top: 18, phone: true, small: true, split: false, unit: 3.4, words: 0, bare: false }) });
export const MOST = 9200;

export function lint(own, { sizes = Object.keys(SIZES), most = MOST } = {}) {
  const { film, light } = own, bad = [], WORDS = /\b(tape|unusual|amazing|powerful|simply|obviously|guarantee[sd]?|always wins|proves?)\b/i;
  if (!film.title) bad.push("the film has no title");
  if (film.pictures.length < 4 || film.pictures.length > 7) bad.push(`${film.pictures.length} pictures, not four to seven`);
  if (new Set(film.pictures.map((p) => p.id)).size !== film.pictures.length) bad.push("two pictures share a name");
  if (film.pictures.filter((p) => p.touch).length * 2 < film.pictures.length) bad.push("fewer than half the pictures can be taken hold of");
  for (const p of film.pictures) {
    const T = p.hold === undefined ? 8000 : p.hold, t = p.touch, states = [];
    for (let k = 0; k <= 12; k++) states.push([T * k / 12, null]);
    if (t) {
      for (const f of ["label", "at", "of", "text"]) if (!t[f]) bad.push(`${p.id}: its touch has no ${f}`);
      const lim = t.limits ? t.limits[t.key] : [t.min, t.max];
      for (let k = 0; k <= 8; k++) states.push([T, { [t.key]: lim[0] + (lim[1] - lim[0]) * k / 8, ...(t.key2 ? { [t.key2]: t.limits[t.key2][k % 2] } : {}) }]);
    }
    for (const [ms, held] of states) {
      const where = `${p.id} at ${Math.round(ms)}${held ? " held at " + JSON.stringify(held) : ""}`, l = own.text(p.id, ms, held);
      for (const [name, line] of [["figure", l.figure], ["kind", l.kind], ["say", l.say], ["note", l.note], ["touch", t ? t.text(l.s) : ""]]) {
        if (/undefined|NaN|null|Infinity|\[object/.test(line)) bad.push(`${where}: a broken ${name}: ${line}`);
        if (/-\d/.test(line)) bad.push(`${where}: a hyphen for a minus in its ${name}: ${line}`);
        if (WORDS.test(line)) bad.push(`${where}: a word the house does not use in its ${name}: ${line}`);
        if (name !== "touch") for (const part of line.split(/(?<=[.!?])\s+/)) if (part.split(/\s+/).filter(Boolean).length > 14) bad.push(`${where}: more than fourteen words: ${part}`);
      }
      if (!l.figure || !l.say || !l.kind) bad.push(`${where}: a figure, its name and a sentence are needed`);
      for (const size of sizes) {
        const pen = own.draw(p.id, SIZES[size], ms, held);
        if (pen.n > most) bad.push(`${where}, ${size}: ${pen.n} marks, more than ${most}`);
        for (let i = 0; i < pen.n * light.F; i++) if (!Number.isFinite(pen.f[i])) { bad.push(`${where}, ${size}: a mark that is not a number`); break; }
        if (!pen.groups.has("me")) bad.push(`${where}, ${size}: the traveller is missing`);
        for (const q of pen.tags) if (!Number.isFinite(q.x) || !Number.isFinite(q.y) || /undefined|NaN|null|Infinity/.test(q.text)) bad.push(`${where}, ${size}: a broken label: ${q.id} ${q.text}`);
        if (t && held) { const at = t.at(l.s, SIZES[size]); if (!at.every(Number.isFinite)) bad.push(`${where}, ${size}: the handle has no place`); }
      }
    }
  }
  return [...new Set(bad)];
}

export const digest = (values, digits = 9) => createHash("sha256").update(Array.from(values, (v) => v.toFixed(digits)).join(",")).digest("hex");
export const near = (a, b, e = 1e-9) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
