import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(path.join(ROOT, "tests/package.json"))("playwright");

export const FLOWS_ICON_SIZES = Object.freeze([180, 192, 512]);
export const FLOWS_ICON_SOURCE = "docs/design/neuron-icon.svg";
export const FLOWS_ICON_GROUND = Object.freeze(["#272a32", "#0a0b0f"]);
export const iconPath = (size) => `assets/img/flows-icon-${size}.png`;

export async function renderIcons({ root = ROOT, sizes = FLOWS_ICON_SIZES } = {}) {
  const svg = readFileSync(path.join(root, FLOWS_ICON_SOURCE), "utf8");
  const browser = await chromium.launch();
  try {
    for (const size of sizes) {
      const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
      const sized = svg.replace("<svg ", `<svg width="${size}" height="${size}" style="display:block" `);
      await page.setContent(`<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;background:linear-gradient(${FLOWS_ICON_GROUND.join(",")})">${sized}</body></html>`);
      writeFileSync(path.join(root, iconPath(size)), await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: size, height: size } }));
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await renderIcons();
  console.log("render-flows-icons: wrote " + FLOWS_ICON_SIZES.map(iconPath).join(", "));
}
