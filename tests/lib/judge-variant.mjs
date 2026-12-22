import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyTransforms } from "../truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const GROUP = Object.freeze({
  decide: "shared/flows-decide.js", ai: "shared/flows-ai.js", broker: "shared/flows-ai-broker.js", meter: "server/ai-meter.js", calls: "server/ai.js",
  names: "shared/flows-judge-names.js", judge: "shared/flows-judge.js", story: "shared/flows-judge-story.js", reaction: "shared/flows-reaction.js", lines: "shared/flows-judge-lines.js",
  view: "shared/flows-judge-view.js", tick: "server/judge.js", second: "server/second-read.js", route: "server/routes/flows-headlines.js",
});

const FILES = Object.values(GROUP);
const SPECIFIER = /(\bfrom\s*)(["'])(\.{1,2}\/[^"'\n]+)\2/g;
const target = (file, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));

export async function loadJudge(plant = null) {
  const changed = new Map(plant ? plant.files.map(([key, ...transforms]) => [GROUP[key], transforms]) : []);
  const source = new Map(FILES.map((f) => [f, readFileSync(path.join(ROOT, f), "utf8")]));
  const uses = new Map(FILES.map((f) => [f, [...source.get(f).matchAll(SPECIFIER)].map((m) => target(f, m[3])).filter((x) => FILES.includes(x))]));
  const varied = new Set(changed.keys());
  for (let grew = true; grew;) {
    grew = false;
    for (const f of FILES) if (!varied.has(f) && uses.get(f).some((d) => varied.has(d))) { varied.add(f); grew = true; }
  }
  const urls = new Map();
  const build = (file) => {
    if (urls.has(file)) return urls.get(file);
    const text = changed.has(file) ? applyTransforms(source.get(file), changed.get(file), file) : source.get(file);
    const linked = text.replace(SPECIFIER, (all, head, quote, spec) => {
      const to = target(file, spec);
      return head + quote + (varied.has(to) ? build(to) : pathToFileURL(path.join(ROOT, to)).href) + quote;
    });
    const url = "data:text/javascript;base64," + Buffer.from(linked).toString("base64");
    urls.set(file, url);
    return url;
  };
  const out = {};
  for (const [key, file] of Object.entries(GROUP)) out[key] = await import(varied.has(file) ? build(file) : pathToFileURL(path.join(ROOT, file)).href);
  return out;
}

export async function killAll(plants, batteries) {
  const alive = [];
  for (const p of plants) {
    const M = await loadJudge(p);
    let caught = null;
    try { await batteries[p.by](M); } catch (error) { caught = error; }
    if (process.env.SHOW_KILLS) console.log("  " + p.name + " <- " + String(caught && caught.message).split("\n")[0].slice(0, 170));
    if (caught === null) alive.push(p.name + ": no check failed");
    else if (caught.code !== "ERR_ASSERTION") alive.push(p.name + ": stopped by a crash and not by a check: " + String(caught.message).slice(0, 160));
  }
  return alive;
}
