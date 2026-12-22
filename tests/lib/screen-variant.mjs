import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyTransforms } from "../truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SPECIFIER = /(\bfrom\s*)(["'])(\.\/[^"'\n]+)\2/g;

export const SCREEN_FILES = Object.freeze([
  "flows-screen-measures.js", "flows-screen-bins.js", "flows-screen.js", "flows-screen-lex.js", "flows-screen-query.js", "flows-screen-named.js", "flows-screen-browser.js",
]);

const sources = new Map();
const sourceOf = (file) => {
  if (!sources.has(file)) sources.set(file, readFileSync(path.join(ROOT, "shared", file), "utf8"));
  return sources.get(file);
};

const depsOf = (file) => [...sourceOf(file).matchAll(SPECIFIER)].map((m) => m[3].slice(2)).filter((f) => SCREEN_FILES.includes(f));

let salt = 0;

export async function loadScreen(entry, plants = {}) {
  salt++;
  const urls = new Map(), touched = new Set(Object.keys(plants));
  for (let grew = true; grew;) {
    grew = false;
    for (const f of SCREEN_FILES) {
      try { if (!touched.has(f) && depsOf(f).some((d) => touched.has(d))) { touched.add(f); grew = true; } } catch (e) { if (e.code !== "ENOENT") throw e; }
    }
  }
  const build = (file) => {
    if (!touched.has(file)) return pathToFileURL(path.join(ROOT, "shared", file)).href;
    if (urls.has(file)) return urls.get(file);
    const text = applyTransforms(sourceOf(file), plants[file] || [], file)
      .replace(SPECIFIER, (all, head, quote, spec) => head + quote + (SCREEN_FILES.includes(spec.slice(2)) ? build(spec.slice(2)) : pathToFileURL(path.join(ROOT, "shared", spec)).href) + quote);
    const url = "data:text/javascript;base64," + Buffer.from(text + "\n".repeat(salt)).toString("base64");
    urls.set(file, url);
    return url;
  };
  if (!touched.has(entry)) throw new Error(`the plant does not reach ${entry}`);
  return import(build(entry));
}
