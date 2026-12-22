import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GLASS_DROP, GLASS_RIMS, GLASS_RIM_TIERS, fieldCss, groundCss, lensCss, pixelsOf, poolCss, rimImage } from "./build-flows-glass.mjs";
import { LAMP, LAMPLIGHT, lamp, sceneOf } from "../shared/flows-optics.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LUX_OUT = "assets/css/flows-lux-glass.css";
export const LUX_PREFIX = '.flows-body[data-lux="1"]';
export const SPILL_STOPS = Object.freeze([0, 0.12, 0.25, 0.4, 0.6, 0.85, 1.2, 1.7, 2.4]);
export const SPILL_REACH = 2.4;

export function spillCss(peak, stops = SPILL_STOPS) {
  const at = stops.map((d) => `rgba(222, 232, 255, ${Number((peak * lamp(d * d)).toFixed(4))}) ${Number(((d / SPILL_REACH) * 100).toFixed(2))}%`);
  return `radial-gradient(var(--lx-spill, 420px 300px) at 0 0, ${at.join(", ")})`;
}

export function buildLux(field = LAMP, lighting = LAMPLIGHT) {
  const scene = sceneOf(field, lighting);
  const names = ["--gl-ground", "--gl-field", "--gl-lens", "--lx-face"];
  const rims = GLASS_RIMS.map((surface) => {
    const image = rimImage(surface, scene), slice = image.size * image.scale;
    const url = `url("data:image/png;base64,${image.png.toString("base64")}")`;
    return { name: `--gl-rim-${surface.id}`, value: surface.sides === "top" ? `${url} ${slice} 0 0 0 / ${image.size}px 0 0 0` : `${url} ${slice} / ${image.size}px` };
  });
  return [
    `${LUX_PREFIX} {`,
    `  --gl-ground: ${groundCss(field)};`,
    `  --gl-field: ${fieldCss(field)};`,
    `  --gl-lens: ${lensCss(field, lighting)};`,
    `  --lx-face: ${spillCss(0.05)};`,
    "}",
    `:root:has(> ${LUX_PREFIX}) { ${poolCss(field)} }`,
    `@supports ${GLASS_RIM_TIERS} {`,
    `  ${LUX_PREFIX} {`,
    ...rims.map((r) => `    ${r.name}: ${r.value};`),
    "  }",
    "}",
    `${GLASS_DROP} {`,
    `  ${LUX_PREFIX} { ${[...names, ...rims.map((r) => r.name)].map((n) => `${n}: initial;`).join(" ")} }`,
    `  :root:has(> ${LUX_PREFIX}) { ${[1, 2, 3].map((n) => `--aur-${n}: transparent;`).join(" ")} }`,
    "}",
    "",
  ].join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const css = buildLux(), file = path.join(ROOT, LUX_OUT);
  let kept = null;
  try { kept = readFileSync(file, "utf8"); } catch { kept = null; }
  const same = kept !== null && pixelsOf(kept) === pixelsOf(css);
  if (process.argv.includes("--check")) {
    if (!same) { console.error(`${LUX_OUT} is stale: run node scripts/build-flows-lux.mjs`); process.exit(1); }
  } else if (!same) writeFileSync(file, css);
  console.log(`${LUX_OUT}: ${(same ? kept : css).length} bytes${same ? ", unchanged" : ""}`);
}
