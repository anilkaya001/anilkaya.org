import { ASSET_VERSION } from "./flows-pages.js";

export const BOOK_ENTRY_PAGES = Object.freeze(["ticker", "strategy"]);
export const BOOK_PUT_SCRIPT = "/assets/js/flows-book-put.js";
export const BOOK_STORE_GROUP = Object.freeze(["/assets/js/storage.js", "/assets/js/flows-book-put.bundle.js", "/assets/js/flows-book-store.js"]);

const v = (path) => `${path}?v=${ASSET_VERSION}`;
const tag = (path) => `<script src="${v(path)}" defer></script>`;
const KERNEL = tag("/assets/js/flows-ui.js"), CHART = tag("/assets/js/flows-chart.js");

export function bookShell(html, slug, on) {
  if (typeof html !== "string" || on !== true || !BOOK_ENTRY_PAGES.includes(slug) || html.includes(BOOK_PUT_SCRIPT) || html.split(KERNEL).length !== 2 || html.split("</body>").length !== 2) return html;
  const group = BOOK_STORE_GROUP.map((src) => `<i hidden data-defer="book-store" data-src="${v(src)}"></i>`).join("\n");
  const after = html.split(CHART).length === 2 ? CHART : KERNEL;
  return html.replace(after, () => `${after}\n${tag(BOOK_PUT_SCRIPT)}`).replace("</body>", () => `${group}\n</body>`);
}
