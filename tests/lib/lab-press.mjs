import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const FIXTURES = path.join(ROOT, "tests/fixtures-lab");
const PARTS = ["source", "markdown", "compose", "plain-maths", "payload", "build", "pages", "load", "files", "maths-file", "moved", "rules", "words", "places", "prove", "refs"];
const made = [];
process.on("exit", () => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });
export const scratch = (name = "lab") => { const dir = mkdtempSync(path.join(tmpdir(), `${name}-`)); made.push(dir); return dir; };

export async function press(root = ROOT) {
  const out = { root };
  for (const name of PARTS) Object.assign(out, await import(pathToFileURL(path.join(root, "scripts/lab", `${name}.mjs`)).href));
  return out;
}

export async function planted(file, edits) {
  const root = scratch("planted");
  mkdirSync(path.join(root, "scripts"));
  cpSync(path.join(ROOT, "scripts/lab"), path.join(root, "scripts/lab"), { recursive: true, filter: (from) => !/[\\/]typeset$/.test(from) });
  for (const name of ["courses", "assets", "lab", "sitemap.xml"]) symlinkSync(path.join(ROOT, name), path.join(root, name));
  const target = path.join(root, "scripts/lab", file);
  let text = readFileSync(target, "utf8");
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) throw new Error(`the planted build does not apply once to ${file}, but ${n} times: ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(target, text);
  return press(root);
}

export const folder = (dir) => Object.fromEntries(readdirSync(dir).map((name) => [path.join(dir, name), readFileSync(path.join(dir, name), "utf8")]));
export const madeUp = () => ({ dir: path.join(FIXTURES, "madeup"), files: folder(path.join(FIXTURES, "madeup")) });
export const lineOf = (text, part) => text.slice(0, text.indexOf(part)).split("\n").length;
