import { ASSET_VERSION } from "./flows-pages.js";
import { skyLight, skySaid, skyStyle } from "./flows-sky.js";

const v = (path) => path + "?v=" + ASSET_VERSION;
const OPEN = /<body class="flows-body[^>]*>/;
const FRESH = '<button type="button" class="ui-fresh" id="fxFresh"';

const band = (own) => `<i class="fx-sky" id="fxSky" aria-hidden="true"${own}></i>`;
const button = (own) => `<button type="button" class="fx-sky-b" id="fxSkyB" aria-haspopup="dialog" aria-expanded="false" aria-controls="fxPop" aria-label="What the light says"${own}><span class="fx-sky-g" aria-hidden="true"><i></i><i></i><i></i></span><span class="fx-sky-l"></span></button>
  `;
const LEAD = /<div class="[^"]*\bhm-head\b[^"]*" id="hmHead">[\s\S]*?<p class="hm-meta">[\s\S]*?<\/p>/;
const RULES = ["in its year", "with the tide", "median IV rank"].map((k) => `<span class="lx-line-i"><i class="lx-line-r" aria-hidden="true"></i><b></b><span>${k}</span></span>`).join("");
const line = (own, light) => `
    <div class="lx-line" id="fxSkyL"${own || " hidden"}><button type="button" class="lx-line-w" id="fxSkyW" aria-haspopup="dialog" aria-expanded="false" aria-controls="fxPop">${skySaid(light)}</button>${RULES}</div>`;
const SLOT = `<i hidden data-defer="sky" data-src="${v("/assets/js/flows-sky.js")}"></i>`;

export function skyShell(html, cookie, now) {
  if (typeof html !== "string" || !html.includes(' data-lux="1"') || html.includes('id="fxSky"')) return html;
  if (html.split(FRESH).length !== 2 || html.split("</body>").length !== 2 || !OPEN.test(html)) return html;
  const light = skyLight(cookie, now), own = light ? ` data-sky="${light.session}" style="${skyStyle(light)}"` : "";
  return html
    .replace(OPEN, (m) => m + "\n" + band(own))
    .replace(FRESH, () => button(own) + FRESH)
    .replace(LEAD, (m) => m + line(own, light))
    .replace("</body>", () => SLOT + "\n</body>");
}
