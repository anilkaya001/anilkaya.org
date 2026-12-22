import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHEET = "assets/css/site.css";

export const SITE_ICON_SIZES = Object.freeze([180, 192, 512]);
export const siteIcon = (size) => `assets/img/icon-${size}.png`;

export function markOf(root = ROOT) {
  const css = readFileSync(path.join(root, SHEET), "utf8"), uri = /--eps:\s*url\("([^"]*)"\)/.exec(css);
  if (!uri) throw new Error(`${SHEET} carries no mark`);
  const svg = decodeURIComponent(uri[1].replace(/^data:image\/svg\+xml,/, "")), at = (re) => (re.exec(svg) || [])[1];
  return { d: at(/ d='([^']+)'/), box: at(/viewBox='([^']+)'/), stroke: Number(at(/stroke-width='([^']+)'/)) };
}

export function iconMarkup(size, root = ROOT) {
  const css = readFileSync(path.join(root, SHEET), "utf8"), token = (name) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)[1], { d, box, stroke } = markOf(root), px = size * 0.6;
  return `<!doctype html><html><head><style>html{background:${token("--lx-void")}}body{margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${token("--lamp")}}svg{width:${px}px;height:${px}px;overflow:visible;filter:drop-shadow(0 0 ${size * 0.008}px rgba(255,255,255,.5)) drop-shadow(0 0 ${size * 0.05}px rgba(223,230,245,.42))}</style></head><body><svg viewBox="${box}"><defs><linearGradient id="l" gradientUnits="userSpaceOnUse" x1="14.6" y1="2.6" x2="11.6" y2="18"><stop offset="0" stop-color="#fff" stop-opacity=".46"/><stop offset=".55" stop-color="#fff" stop-opacity=".86"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><path d="${d}" fill="none" stroke="url(#l)" stroke-width="${stroke}" stroke-linecap="round"/></svg></body></html>`;
}

export async function renderIcons(browser, root = ROOT) {
  for (const size of SITE_ICON_SIZES) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(iconMarkup(size, root));
    writeFileSync(path.join(root, siteIcon(size)), await page.screenshot({ type: "png" }));
    await page.close();
  }
}

const MIME = Object.freeze({ ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json" });
const ORIGIN = "https://site.test";

export const SHARE = "assets/img/og.png";
export const SHARE_QUIET = ".pill, .topbar__social, .hero__act, .truth, .day, .you__me, .you__grip { visibility: hidden !important; }";

async function served(page, root) {
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== ORIGIN) return route.fulfill({ status: 404, body: "" });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "application/json", body: u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}' });
    const file = path.join(root, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname);
    return existsSync(file) ? route.fulfill({ contentType: MIME[path.extname(file)] || "application/octet-stream", path: file }) : route.fulfill({ status: 404, body: "" });
  });
}

export async function renderShare(browser, { root = ROOT, out = path.join(root, SHARE), scale = 1.5 } = {}) {
  const context = await browser.newContext({ viewport: { width: 1200 / scale, height: 630 / scale }, deviceScaleFactor: scale, reducedMotion: "reduce", bypassCSP: true }), page = await context.newPage();
  await served(page, root);
  await page.goto(ORIGIN + "/", { waitUntil: "load" });
  await page.addStyleTag({ content: SHARE_QUIET });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500);
  writeFileSync(out, await page.screenshot({ type: "png" }));
  await context.close();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = createRequire(path.join(ROOT, "tests/package.json"))("playwright"), only = process.argv[2];
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), wrote = [];
  try {
    if (only !== "share") { await renderIcons(browser); wrote.push(...SITE_ICON_SIZES.map(siteIcon)); }
    if (only !== "icons") { await renderShare(browser); wrote.push(SHARE + " (python3 scripts/optimize-og-images.py makes it a palette image)"); }
  } finally { await browser.close(); }
  console.log("render-site-images: wrote " + wrote.join(", "));
}
