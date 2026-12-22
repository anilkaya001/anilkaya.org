import { readFileSync, writeFileSync } from "node:fs";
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = createRequire(path.join(ROOT, "tests/package.json"))("playwright"), browser = await chromium.launch();
  try { await renderIcons(browser); } finally { await browser.close(); }
  console.log("render-site-images: wrote " + SITE_ICON_SIZES.map(siteIcon).join(", "));
}
