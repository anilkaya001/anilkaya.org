import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, applyTransforms } from "../truth/mutants.mjs";

const SPECIFIER = /(\bfrom\s*)(["'])(\.{1,2}\/[^"'\n]+)\2/g;
const target = (file, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));

export async function loadLinked(roots, plants = {}, salt = 0) {
  const text = new Map(), imports = new Map();
  const read = (file) => {
    if (text.has(file)) return;
    const source = readFileSync(path.join(ROOT, file), "utf8");
    text.set(file, plants[file] ? applyTransforms(source, plants[file], file) : source);
    imports.set(file, [...text.get(file).matchAll(SPECIFIER)].map((m) => target(file, m[3])));
    for (const next of imports.get(file)) read(next);
  };
  for (const file of roots) read(file);
  for (const file of Object.keys(plants)) if (!text.has(file)) throw new Error(`${file} is not reached from ${roots.join(", ")}`);
  const varied = new Set(Object.keys(plants));
  for (let size = -1; size !== varied.size;) { size = varied.size; for (const [file, list] of imports) if (list.some((f) => varied.has(f))) varied.add(file); }
  const urls = new Map();
  const urlOf = (file) => {
    if (!varied.has(file)) return pathToFileURL(path.join(ROOT, file)).href;
    if (!urls.has(file)) {
      const body = text.get(file).replace(SPECIFIER, (all, head, quote, spec) => head + quote + urlOf(target(file, spec)) + quote);
      urls.set(file, "data:text/javascript;base64," + Buffer.from(body + "\n".repeat(salt)).toString("base64"));
    }
    return urls.get(file);
  };
  const out = {};
  for (const file of roots) Object.assign(out, await import(urlOf(file)));
  return out;
}
