import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mathsKey } from "./compose.mjs";
import { makersIn, rowsIn, torn } from "./heal.mjs";

export const VERSION = 1, BY = "MathJax 4.1.3 with Fira Math, 1000 units an em, spoken labels 3";
export const readMaths = (text) => {
  if (torn(text)) {
    const rows = rowsIn(text), by = makersIn(text);
    return { v: VERSION, torn: true, by: by.length === 1 ? by[0] : "", glyphs: Object.fromEntries(rows.filter(([, value]) => typeof value === "string")), formulas: Object.fromEntries(rows.filter(([, value]) => typeof value === "object")) };
  }
  const got = JSON.parse(text);
  if (got.v !== VERSION || !got.glyphs || !got.formulas) throw new Error("maths.json is not of this version");
  return got;
};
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
  if (maths.by !== BY && wanted.length) { maths.formulas = {}; maths.glyphs = {}; }
  const missing = wanted.filter((f) => !Object.hasOwn(maths.formulas, mathsKey(f.tex, f.display)));
  if (!missing.length) return { made: 0, waiting: 0 };
  let tool;
  try { tool = await import("./typeset/set.mjs"); }
  catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
    return { made: 0, waiting: missing.length };
  }
  let made = 0;
  maths.by = BY;
  for (const f of missing) {
    const key = mathsKey(f.tex, f.display);
    if (Object.hasOwn(maths.formulas, key)) continue;
    try {
      const { outlines, ...formula } = await tool.set(f.tex, f.display);
      maths.formulas[key] = formula;
      for (const [id, d] of outlines) maths.glyphs[id] = d;
      made++;
    } catch (error) { say(f, `the formula does not set: ${error.message}  (${f.tex.slice(0, 60)})`); }
  }
  return { made, waiting: 0 };
}
