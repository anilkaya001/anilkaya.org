import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SIZES = Object.freeze({ wide: [2560, 1440], desk: [1440, 900], phone: [390, 844] });
export function fileFor(pathname, has = (f) => existsSync(path.join(ROOT, f))) {
  const clean = decodeURIComponent(pathname).replace(/^\/+/, "");
  if (clean.split("/").includes("..")) return null;
  if (path.extname(clean)) return has(clean) ? clean : null;
  const folder = clean.replace(/\/$/, ""), page = path.posix.join(folder, "index.html");
  if (has(page)) return page;
  return /^lab\/[a-z0-9-]+$/.test(folder) ? "lab/course.html" : null;
}

export const nameOf = (address) => address.replace(/^\/+|\/+$/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "") || "front";

export function parseArgs(argv) {
  const out = { pages: [], sizes: Object.keys(SIZES), dir: path.join(os.tmpdir(), "look"), wait: 900 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--sizes") out.sizes = argv[++i].split(",");
    else if (argv[i] === "--out") out.dir = argv[++i];
    else if (argv[i] === "--wait") out.wait = Number(argv[++i]);
    else if (argv[i].startsWith("--")) throw new Error(`unknown argument ${argv[i]}`);
    else out.pages.push(argv[i].startsWith("/") ? argv[i] : `/${argv[i]}`);
  }
  const strange = out.sizes.filter((s) => !SIZES[s]);
  if (strange.length) throw new Error(`no size is called ${strange.join(", ")}; there are ${Object.keys(SIZES).join(", ")}`);
  if (!out.pages.length) throw new Error("usage: node tests/look.mjs <address> [more addresses] [--sizes wide,desk,phone] [--out folder]");
  return out;
}
