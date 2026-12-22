import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyTransforms } from "../truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SPECIFIER = /(\bfrom\s*)(["'])(\.\/[^"'\n]+)\2/g;

export const BOOK_FILES = Object.freeze([
  "flows-book-lex.js", "flows-book-parse.js", "flows-book-dates.js", "flows-book-table.js", "flows-book-doc.js", "flows-book-pack.js",
  "flows-book-value.js", "flows-book-ends.js", "flows-book-sim.js", "flows-book-risk.js", "flows-book-say.js", "flows-book-engine.js", "flows-book-picture.js", "flows-book-world.js",
]);

const sources = new Map();
const sourceOf = (file) => {
  if (!sources.has(file)) { let text = null; try { text = readFileSync(path.join(ROOT, "shared", file), "utf8"); } catch (e) { if (e.code !== "ENOENT") throw e; } sources.set(file, text); }
  return sources.get(file);
};
const depsOf = (file) => (sourceOf(file) === null ? [] : [...sourceOf(file).matchAll(SPECIFIER)].map((m) => m[3].slice(2)).filter((f) => BOOK_FILES.includes(f)));

let salt = 0;

export async function loadBook(entries, plants = {}) {
  salt++;
  const urls = new Map(), touched = new Set(Object.keys(plants));
  for (let grew = true; grew;) {
    grew = false;
    for (const f of BOOK_FILES) if (!touched.has(f) && depsOf(f).some((d) => touched.has(d))) { touched.add(f); grew = true; }
  }
  const real = (file) => pathToFileURL(path.join(ROOT, "shared", file)).href;
  const build = (file) => {
    if (!touched.has(file)) return real(file);
    if (urls.has(file)) return urls.get(file);
    const text = applyTransforms(sourceOf(file), plants[file] || [], file)
      .replace(SPECIFIER, (all, head, quote, spec) => head + quote + (BOOK_FILES.includes(spec.slice(2)) ? build(spec.slice(2)) : real(spec.slice(2))) + quote);
    const url = "data:text/javascript;base64," + Buffer.from(text + "\n".repeat(salt)).toString("base64");
    urls.set(file, url);
    return url;
  };
  if (Object.keys(plants).length && !entries.some((e) => touched.has(e))) throw new Error(`the plant does not reach ${entries.join(", ")}`);
  return Object.assign({}, ...(await Promise.all(entries.map((e) => import(build(e))))));
}
