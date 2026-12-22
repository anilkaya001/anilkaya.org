import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mathsKey } from "./compose.mjs";
import { makersIn, rowsIn, torn } from "./heal.mjs";
import { spoken } from "./spoken.mjs";

export const VERSION = 1, BY = "MathJax 4.1.3 with Fira Math, 1000 units an em, spoken labels 3, frames 2";
const CROSSED = "MathJax 4.1.3 with Fira Math, 1000 units an em, spoken labels 3";
export function nested(svg) {
  const open = [];
  for (const m of svg.matchAll(/<(\/?)([a-z]+)[^<>]*?(\/?)>/g)) { if (m[1]) { if (open.pop() !== m[2]) return false; } else if (!m[3]) open.push(m[2]); }
  return !open.length;
}
const uncrossed = (maths) => {
  if (maths.by !== CROSSED) return maths;
  for (const f of Object.values(maths.formulas)) if (!nested(f.svg)) f.svg = f.svg.replaceAll("</g></svg>", "</svg></g>");
  maths.by = BY;
  return maths;
};
const lettered = (maths) => {
  const lost = Object.keys(maths.formulas).filter((key) => glyphsIn(maths.formulas[key].svg).some((id) => !Object.hasOwn(maths.glyphs, id)));
  for (const key of lost) delete maths.formulas[key];
  if (lost.length) maths.lost = lost.length;
  return maths;
};
const voiced = (maths) => { for (const [key, f] of Object.entries(maths.formulas)) f.said = spoken(key.slice(2), f.said); return maths; };
export const readMaths = (text) => voiced(lettered(uncrossed(read(text))));
function read(text) {
  if (torn(text)) {
    const rows = rowsIn(text), by = makersIn(text);
    return { v: VERSION, torn: true, by: by.every((name) => name === BY || name === CROSSED) ? CROSSED : by.length === 1 ? by[0] : "", glyphs: Object.fromEntries(rows.filter(([, value]) => typeof value === "string")), formulas: Object.fromEntries(rows.filter(([, value]) => typeof value === "object")) };
  }
  const got = JSON.parse(text);
  if (got.v !== VERSION || !got.glyphs || !got.formulas) throw new Error("maths.json is not of this version");
  return got;
}
export const loadMaths = (file) => (existsSync(file) ? readMaths(readFileSync(file, "utf8")) : { v: VERSION, by: "", glyphs: {}, formulas: {} });
export const glyphsIn = (svg) => [...new Set([...svg.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]))];

const sorted = (object) => Object.fromEntries(Object.keys(object).sort().map((key) => [key, object[key]]));
export function writeMaths(maths) {
  const used = new Set(Object.values(maths.formulas).flatMap((f) => glyphsIn(f.svg)));
  const rows = (object) => Object.entries(object).map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`).join(",\n");
  const glyphs = sorted(Object.fromEntries(Object.entries(maths.glyphs).filter(([id]) => used.has(id))));
  return `{"v":${VERSION},"by":${JSON.stringify(maths.by)},"glyphs":{\n${rows(glyphs)}\n},"formulas":{\n${rows(sorted(maths.formulas))}\n}}\n`;
}
export const saveMaths = (file, maths) => {
  const text = writeMaths(maths);
  if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
  writeFileSync(file, text);
  return true;
};
export function lookup(maths) {
  const cache = new Map();
  return { get(key) {
    if (!cache.has(key)) { const f = maths.formulas[key]; cache.set(key, f ? { ...f, glyphs: glyphsIn(f.svg) } : undefined); }
    return cache.get(key);
  } };
}
export async function setMissing(maths, wanted, say) {
  const old = maths.by !== BY && wanted.length > 0;
  const missing = old ? wanted : wanted.filter((f) => !Object.hasOwn(maths.formulas, mathsKey(f.tex, f.display)));
  if (!missing.length) return { made: 0, waiting: 0 };
  let tool;
  try { tool = await import("./typeset/set.mjs"); }
  catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
    return { made: 0, waiting: new Set(missing.map((f) => mathsKey(f.tex, f.display))).size };
  }
  if (old) { maths.formulas = {}; maths.glyphs = {}; }
  let made = 0;
  maths.by = BY;
  for (const f of missing) {
    const key = mathsKey(f.tex, f.display);
    if (Object.hasOwn(maths.formulas, key)) continue;
    try {
      const { outlines, ...formula } = await tool.set(f.tex, f.display);
      if (!nested(formula.svg)) throw new Error("its drawing is not well nested");
      maths.formulas[key] = formula;
      for (const [id, d] of outlines) maths.glyphs[id] = d;
      made++;
    } catch (error) { say(f, `the formula does not set: ${error.message}  (${f.tex.slice(0, 60)})`); }
  }
  return { made, waiting: 0 };
}
