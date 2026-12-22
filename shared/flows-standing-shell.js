import { ASSET_VERSION } from "./flows-pages.js";

export const STANDING_SCRIPT = "/assets/js/flows-standing.js";
export const STANDING_SHEET = "/assets/css/flows-standing.css";
export const STANDING_GROUPS = Object.freeze([["standing-store", "/assets/js/storage.js"], ["standing-kit", "/assets/js/flows-screen.bundle.js"]]);

const v = (path) => `${path}?v=${ASSET_VERSION}`;

export function standingShell(html, on) {
  if (typeof html !== "string" || on !== true || html.includes(STANDING_SCRIPT) || !html.includes('data-defer="bar"') || html.split("</body>").length !== 2) return html;
  const lines = [`<i hidden data-defer="standing" data-src="${v(STANDING_SCRIPT)}" data-css="${v(STANDING_SHEET)}"></i>`, ...STANDING_GROUPS.filter(([, src]) => !html.includes(`<script src="${v(src)}"`)).map(([name, src]) => `<i hidden data-defer="${name}" data-src="${v(src)}"></i>`)];
  return html.replace("</body>", () => lines.join("\n") + "\n</body>");
}
