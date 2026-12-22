import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const STATIC = /(?:^|[;}])\s*(?:import|export)\b[^;"'=(]*?\bfrom\s*(["'])([^"'\n]+)\1|(?:^|[;}])\s*import\s*(["'])([^"'\n]+)\3/gm;
const DYNAMIC = /\bimport\s*\(\s*(?:"([^"\n]+)"|'([^'\n]+)')\s*\)/g;

const posix = (p) => p.split(path.sep).join("/");

const specsOf = (text) => {
  const out = [];
  for (const m of text.matchAll(STATIC)) out.push(m[2] || m[4]);
  for (const m of text.matchAll(DYNAMIC)) out.push(m[1] || m[2]);
  return out;
};

export function walk(root, entries, stop = null) {
  const seen = new Set();
  const bare = new Set();
  const queue = [];
  const add = (rel) => { if (!seen.has(rel)) { seen.add(rel); queue.push(rel); } };
  for (const e of entries) add(e);
  while (queue.length) {
    const rel = queue.shift();
    const abs = path.join(root, rel);
    if (rel === stop || !existsSync(abs) || !/\.(?:m?js)$/.test(rel)) continue;
    const text = readFileSync(abs, "utf8");
    for (const spec of specsOf(text)) {
      if (!spec.startsWith(".")) { bare.add(spec); continue; }
      const target = posix(path.relative(root, path.resolve(path.dirname(abs), spec.replace(/[?#].*$/, ""))));
      if (existsSync(path.join(root, target))) add(target);
    }
  }
  return { files: seen, bare };
}
