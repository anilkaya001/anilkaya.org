import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ENTRY = "shared/flows-ask-tools.js";
export const GROUP = Object.freeze(readdirSync(path.join(ROOT, "shared")).filter((f) => /^flows-ask-[a-z-]+\.js$/.test(f)).map((f) => "shared/" + f).concat(["shared/flows-define.js", "shared/flows-quant-odds.js", "shared/flows-odds-bound.js"]));

const SPECIFIER = /(\bfrom\s*)(["'])(\.{1,2}\/[^"'\n]+)\2/g;
const sources = new Map(GROUP.map((f) => [f, readFileSync(path.join(ROOT, f), "utf8")]));
const targetOf = (file, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
const deps = new Map(GROUP.map((f) => [f, [...sources.get(f).matchAll(SPECIFIER)].map((m) => targetOf(f, m[3])).filter((t) => GROUP.includes(t))]));

export function plant(source, transforms, label) {
  let out = source;
  for (const [from, to] of transforms) {
    const n = out.split(from).length - 1;
    if (n !== 1) throw new Error("plant did not apply to " + label + ": " + JSON.stringify(from.slice(0, 80)) + " matched " + n + " times");
    out = out.replace(from, () => to);
  }
  return out;
}

export async function loadAsk(file = null, transforms = [], entry = ENTRY) {
  const varied = new Set(file ? [file] : []);
  for (let grew = true; grew;) { grew = false; for (const f of GROUP) if (!varied.has(f) && deps.get(f).some((d) => varied.has(d))) { varied.add(f); grew = true; } }
  const urls = new Map();
  const build = (f) => {
    if (urls.has(f)) return urls.get(f);
    if (!varied.has(f)) return pathToFileURL(path.join(ROOT, f)).href;
    const text = (f === file ? plant(sources.get(f), transforms, f) : sources.get(f)).replace(SPECIFIER, (all, head, q, spec) => { const t = targetOf(f, spec); return head + q + (GROUP.includes(t) ? build(t) : pathToFileURL(path.join(ROOT, t)).href) + q; });
    const url = "data:text/javascript;base64," + Buffer.from(text).toString("base64");
    urls.set(f, url);
    return url;
  };
  return import(build(entry));
}
