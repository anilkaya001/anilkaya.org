import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const COURSES = path.join(ROOT, "courses");
export const readText = (file) => readFileSync(file, "utf8");
export const courseIds = (root = COURSES) => (existsSync(root) ? readdirSync(root).filter((name) => statSync(path.join(root, name)).isDirectory()).sort() : []);
export function courseDir(name) {
  const own = path.join(COURSES, name);
  if (/^[a-z][a-z0-9-]*$/.test(name) && existsSync(own)) return own;
  const given = path.resolve(name);
  return existsSync(given) && statSync(given).isDirectory() ? given : null;
}
export function filesOf(dir) {
  return Object.fromEntries(readdirSync(dir).filter((name) => /\.md$/.test(name)).sort().map((name) => [path.join(dir, name), readText(path.join(dir, name))]));
}
