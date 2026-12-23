import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { roomFor } from "../scripts/dev/brief.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SIZES = Object.freeze({ wide: [2560, 1440], desk: [1440, 900], phone: [390, 844] });
export const ORIGIN = "https://example.test";
const TYPES = { ".css": "text/css", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };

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

async function openSite(browser, address, [width, height]) {
  const phone = width < 600;
  const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: "reduce" });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: null }) });
    const file = fileFor(url.pathname);
    if (!file || !statSync(path.join(ROOT, file)).isFile()) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: readFileSync(path.join(ROOT, file)) });
  });
  await page.goto(ORIGIN + address, { waitUntil: "load" });
  return { page, errors, close: () => context.close() };
}

const measure = () => {
  const root = document.documentElement;
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 4 && r.height > 4 && s.visibility !== "hidden" && s.opacity !== "0"; };
  const cut = [...document.querySelectorAll("body *")].filter((e) => !e.children.length && e.textContent.trim() && shown(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible" && !e.closest("[title]"));
  return { sideways: root.scrollWidth - innerWidth, screens: Number((root.scrollHeight / innerHeight).toFixed(1)), cut: cut.slice(0, 5).map((e) => e.textContent.trim().slice(0, 40)), words: (document.querySelector("main") || document.body).innerText.split(/\s+/).length };
};

async function main() {
  const o = parseArgs(process.argv.slice(2));
  mkdirSync(o.dir, { recursive: true });
  Object.assign(process.env, roomFor());
  const { launch } = await import("./lib/browser.mjs");
  const flows = o.pages.some((p) => p.startsWith("/flows/")) ? await import("./lib/shell-world.mjs") : null;
  const browser = await launch();
  try {
    for (const address of o.pages) {
      const shots = [];
      for (const size of o.sizes) {
        const got = address.startsWith("/flows/") ? await flows.openShell(browser, address, { size: SIZES[size] }) : await openSite(browser, address, SIZES[size]);
        await got.page.waitForTimeout(o.wait);
        const file = path.join(o.dir, `${nameOf(address)}-${size}.png`);
        await got.page.screenshot({ path: file });
        const m = await got.page.evaluate(measure);
        console.log(`${address} ${size}: ${got.errors.length ? `ERRORS ${got.errors.slice(0, 2).join(" | ").slice(0, 200)}` : "no page error"}, ${m.sideways > 0 ? `MOVES SIDEWAYS by ${m.sideways}px` : "keeps its width"}, ${m.screens} screens, ${m.words} words${m.cut.length ? `, cut without a title: ${m.cut.join(" / ")}` : ""}`);
        shots.push({ file, size });
        if (got.close) await got.close(); else await got.page.context().close();
      }
      const sheet = await browser.newPage({ viewport: { width: 1560, height: 600 } });
      const cells = shots.map((s) => `<img style="height:560px;width:auto;border-radius:6px" src="data:image/png;base64,${readFileSync(s.file).toString("base64")}">`).join("");
      await sheet.setContent(`<body style="margin:0;background:#555"><div id="s" style="display:inline-flex;gap:12px;padding:12px;zoom:${shots.length > 1 ? 0.72 : 1}">${cells}</div>`);
      const file = path.join(o.dir, `${nameOf(address)}-sheet.png`);
      await sheet.locator("#s").screenshot({ path: file });
      await sheet.close();
      console.log(`  sheet ${file}`);
    }
  } finally { await browser.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
