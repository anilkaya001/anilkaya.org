import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const MOST = Object.freeze({ files: 8, role: 320, names: 14, suites: 10 });

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const escape = (s) => s.replace(/[.+^${}()|[\]\\]/g, "\\$&");
const glob = (p) => new RegExp(`^${p.split("**").map((half) => half.split("*").map(escape).join("[^/]*")).join(".*")}$`);

export function rowOf(modules, file) {
  let best = null;
  for (const row of modules) {
    for (const p of row.paths) {
      const exact = p === file;
      if (!exact && !(p.includes("*") && glob(p).test(file))) continue;
      if (!best || exact || p.length > best.pattern.length) best = { row, pattern: exact ? file + file : p };
    }
  }
  return best ? best.row : null;
}

export function suitesOf(index, file) {
  const line = index.split("\n").find((l) => l.startsWith(`| \`${file}\` |`));
  if (!line) return { names: [], suites: [] };
  const cells = line.split(" | ");
  return { names: [...(cells[1] || "").matchAll(/#([\w$]+)`/g)].map((m) => m[1]), suites: (cells[cells.length - 1] || "").replace(/ \|$/, "").split(/, | and /).map((s) => s.trim()).filter(Boolean) };
}

export function rank(modules, words) {
  const needles = words.map((w) => w.toLowerCase());
  return modules.map((row) => {
    const paths = row.paths.join(" ").toLowerCase(), role = row.role.toLowerCase();
    const found = needles.filter((w) => paths.includes(w) || role.includes(w)).length;
    const score = needles.reduce((sum, w) => sum + (paths.includes(w) ? 4 : 0) + Math.min(3, role.split(w).length - 1), 0);
    return { row, found, score };
  }).filter((r) => r.found === needles.length && r.score > 0).sort((a, b) => b.score - a.score).slice(0, MOST.files);
}

export function answer({ modules, index, tracked, query }) {
  const out = [], wanted = query.join(" ");
  const files = tracked.filter((f) => f === wanted || (query.length === 1 && path.basename(f) === wanted));
  for (const file of files.slice(0, 3)) {
    const row = rowOf(modules, file), { names, suites } = suitesOf(index, file);
    out.push(file, row ? `  ${cut(row.role, MOST.role)}` : "  no row in docs/modules.json");
    if (names.length) out.push(`  exports ${cut(names.slice(0, MOST.names).join(", "), 300)}${names.length > MOST.names ? `, ${names.length - MOST.names} more` : ""}`);
    if (suites.length) out.push(`  suites ${suites.slice(0, MOST.suites).join(", ")}${suites.length > MOST.suites ? `, ${suites.length - MOST.suites} more` : ""}`);
  }
  if (files.length) return out;
  for (const { row } of rank(modules, query)) out.push(cut(`${row.paths.slice(0, 3).join(", ")}${row.paths.length > 3 ? `, ${row.paths.length - 3} more` : ""}: ${row.role}`, 260));
  return out.length ? out : [`nothing in docs/modules.json holds all of: ${wanted}`];
}

function main() {
  const query = process.argv.slice(2);
  if (!query.length) { console.error("usage: node scripts/dev/where.mjs <file or words>"); process.exitCode = 2; return; }
  const read = (f) => readFileSync(path.join(ROOT, f), "utf8");
  const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).trim().split("\n");
  console.log(answer({ modules: JSON.parse(read("docs/modules.json")), index: read("docs/index.md"), tracked, query }).join("\n"));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
