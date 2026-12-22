import * as PAGES from "../../shared/flows-pages.js";
import { NOW, SPECS, mount } from "./page-world.mjs";
import { TABLISTS, pressTab, tabNames } from "./design2-audit.mjs";

const ARGS = { username: "anilkaya", owner: true, research: true, scenes: true, net: true, design: true };
const SHUT = new Set(["login", "about", "status", "unusual"]);
export const OPEN = SPECS.filter((s) => !SHUT.has(s.id) && s.id !== "political-layers").map((s) => s.id);

const Real = Date;
class Pinned extends Real { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }

export function render(s) {
  globalThis.Date = Pinned;
  try { return PAGES.designShell(String(PAGES[s.fn]({ ...ARGS, ...(s.args || {}) })), true); } finally { globalThis.Date = Real; }
}

export const lit = () => {
  const D = window.FlowsUI.define, out = [], shape = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const mask = (t) => shape(t).replace(/\b[A-Z][A-Z.]{1,5}\b(?=\d)/g, "").replace(/[+\-\u2212\u00b1<>~$]*\d[\d,.:]*\s?(?:%|[KMBT]\b|x\b|\u00d7|pts?\b|bp\b|s\b|d\b|h\b)?/g, "#").slice(0, 60);
  const place = (el) => { const own = []; for (let p = el, i = 0; p && i < 3 && p.id !== "flowsMain"; p = p.parentElement, i++) { if (p.id) { own.unshift("#" + p.id); break; } const c = [...p.classList].find((x) => !/^(?:is|has|lx-fig)/.test(x)); if (c) own.unshift("." + c); } return own.join(" "); };
  const column = (el) => { const c = el.closest("td, [role=cell], [role=gridcell]"), t = c && c.closest("table"); if (c && c.dataset.col) return "col " + c.dataset.col; if (!t || !t.tHead) return null; const r = t.tHead.rows[t.tHead.rows.length - 1], th = r && r.cells[c.cellIndex]; return th ? "column " + shape(th.textContent) : null; };
  const near = (el) => { const mine = D.printed(el); for (let p = el.parentElement, i = 0; p && i < 4 && p.id !== "flowsMain"; p = p.parentElement, i++) { const t = shape(p.innerText).replace(mine, " "), m = mask(t); if (/[A-Za-z\u0370-\u03ff]{2}/.test(m.replace(/#/g, ""))) return m; } return ""; };
  for (const root of document.querySelectorAll("#flowsMain, .flows-main")) {
    if (root.parentElement && root.parentElement.closest("#flowsMain, .flows-main")) continue;
    for (const el of D.figures(root, 5000)) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height || el.closest("[inert]") || getComputedStyle(el).visibility === "hidden") continue;
      const hit = D.resolve(el), r = D.read(el);
      out.push({ k: hit ? hit.k : null, by: r.by, label: r.label, text: D.printed(el), at: place(el), of: column(el) || near(el) });
    }
  }
  return out;
};

export async function census(browser, id, { width = 1440, height = 900, patch = null } = {}) {
  const s = SPECS.find((x) => x.id === id), ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: "reduce" }), page = await ctx.newPage(), errors = [], out = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  try {
    await page.clock.setFixedTime(new Date(NOW));
    await mount(page, render(s), s.url, patch, null);
    await page.evaluate(async () => { await window.FlowsUI.defer("bar"); await window.FlowsUI.defer("define"); });
    const read = async (tab) => {
      let rows = [], last = "";
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.evaluate(() => new Promise((ok) => requestIdleCallback(ok, { timeout: 3000 })));
      for (let i = 0, same = 0; i < 20 && same < 3; i++) {
        await page.waitForTimeout(250);
        rows = await page.evaluate(lit);
        const now = rows.map((x) => x.at + "|" + x.of + "|" + x.k).join();
        same = now === last ? same + 1 : 0;
        last = now;
      }
      for (const x of rows) out.push({ tab, ...x });
    };
    const names = await page.evaluate(tabNames, TABLISTS[id] || "");
    await read(names[0] || "");
    for (let i = 1; i < names.length; i++) if (await page.evaluate(pressTab, i)) await read(names[i]);
    if (!out.length) errors.push("no figure: " + JSON.stringify(await page.evaluate(() => { const m = document.querySelector("#flowsMain"), n = [...document.querySelectorAll("*")].filter((e) => !e.children.length && /\d/.test(e.textContent) && e.getClientRects().length); return { main: Boolean(m), box: m && m.getBoundingClientRect().height, define: Boolean(window.FlowsUI && window.FlowsUI.define), leaves: n.length, first: n.slice(0, 5).map((e) => e.className + ":" + e.textContent.slice(0, 20)), text: document.body.innerText.slice(0, 300) }; })));
  } finally { await ctx.close(); }
  return { rows: out, errors };
}
