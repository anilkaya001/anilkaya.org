import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { ROUTES, openShell } from "./lib/shell-world.mjs";
import { audit, decked, scrollsAt } from "./lib/design2-audit.mjs";

const ONLY = process.env.LAYOUT_SWEEP_ONLY ? new RegExp(process.env.LAYOUT_SWEEP_ONLY) : null;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const SPECS = ROUTES;
ok(SPECS.length >= 23 && new Set(SPECS.map((s) => s.id)).size === SPECS.length, `every page of the route table is swept (${SPECS.length})`);

const SIZES = (process.env.SIZES || "1920x1080,1440x820,1024x768,390x844").split(",").map((s) => s.split("x").map(Number));
const SMALL = process.env.SIZES ? null : [360, 780];
const LISTS = [".bd-body, #scMs, #scRows, .sc-pl, .fld-list-b", "#scRows"];

const SWEEP = ([lists, always]) => {
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.visibility === "hidden" || cs.display === "none" || n.inert || n.hasAttribute("hidden") || (cs.clipPath && cs.clipPath !== "none")) return false;
    }
    return !e.closest("dialog:not([open]), .visually-hidden, .fd-cut");
  };
  const name = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/)[0] : "");
  const out = { scroll: [], inner: [], clipped: [], outside: [], canvas: [] };
  const d = document.documentElement;
  if (d.scrollHeight > innerHeight + 1) out.scroll.push("page height " + d.scrollHeight + " over " + innerHeight);
  if (d.scrollWidth > innerWidth + 1) out.scroll.push("page width " + d.scrollWidth + " over " + innerWidth);
  for (const e of document.querySelectorAll(".ui-roll")) if (vis(e) && e.scrollWidth > e.clientWidth + 1) out.clipped.push(name(e) + " " + e.scrollWidth + ">" + e.clientWidth + ", a rolling figure");
  for (const e of document.querySelectorAll("body *")) {
    if (!vis(e) || e.closest("svg, dialog, #fxPop, .ui-roll")) continue;
    const cs = getComputedStyle(e);
    if (e.clientWidth <= 2 || e.clientHeight <= 2 || (e.parentElement && (e.parentElement.clientWidth <= 2 || e.parentElement.clientHeight <= 2))) continue;
    const clamped = (n) => { for (; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); if ((c.webkitLineClamp && c.webkitLineClamp !== "none") || (c.lineClamp !== undefined && c.lineClamp !== "none" && c.lineClamp !== "")) return true; } return false; };
    if (clamped(e)) continue;
    if (!e.closest(".fx-side") && !(innerWidth >= 900 && e.matches(lists)) && !e.matches(always) && /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0 && e !== d && e !== document.body) out.inner.push(name(e) + " " + e.scrollHeight + ">" + e.clientHeight);
    if (/(hidden|clip)/.test(cs.overflowX) && cs.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && e.children.length === 0 && (e.textContent || "").trim()) out.clipped.push(name(e) + " " + e.scrollWidth + ">" + e.clientWidth + " " + (e.textContent || "").trim().slice(0, 24));
    if (/(hidden|clip)/.test(cs.overflowY) && cs.textOverflow !== "ellipsis" && e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0 && e.children.length === 0 && (e.textContent || "").trim()) out.clipped.push(name(e) + " v" + e.scrollHeight + ">" + e.clientHeight + " " + (e.textContent || "").trim().slice(0, 24));
    const p = e.parentElement;
    if (p && p !== document.body) {
      const pc = getComputedStyle(p);
      if (/(hidden|clip)/.test(pc.overflow) && !/(auto|scroll)/.test(pc.overflow) && cs.position !== "absolute" && cs.position !== "fixed") {
        const r = e.getBoundingClientRect(), q = p.getBoundingClientRect(), left = pc.flexWrap === "wrap" && pc.display.includes("flex") && (r.top >= q.bottom - 0.5 || r.bottom <= q.top + 0.5);
        if (left) { if ([e, ...e.querySelectorAll("a[href], button, input, select, textarea, summary, [tabindex]")].some((n) => n.tabIndex >= 0 && !n.disabled)) out.outside.push(name(e) + " is left out of " + name(p) + " and Tab still reaches it"); }
        else if ((r.bottom > q.bottom + 1.5 || r.right > q.right + 1.5 || r.top < q.top - 1.5 || r.left < q.left - 1.5) && r.width > 2 && r.height > 2 && !p.closest(".fd-cut")) out.outside.push(name(e) + " in " + name(p) + " by " + Math.round(Math.max(r.bottom - q.bottom, r.right - q.right, q.top - r.top, q.left - r.left)));
      }
    }
    if (e.tagName === "CANVAS" && !e.matches(".fx-ground, .fx-eave, .fx-yard, .fx-snow") && e.clientWidth > 40 && e.clientHeight > 40) {
      const rx = e.width / e.clientWidth, ry = e.height / e.clientHeight;
      if (Math.abs(rx - ry) / Math.max(rx, ry) > 0.02) out.canvas.push(name(e) + " css " + e.clientWidth + "x" + e.clientHeight + " backing " + e.width + "x" + e.height);
    }
  }
  return out;
};

const STANDARD = ["1440x820", "1024x768", "390x844", "1920x1080", "360x780"];
const gate = (e) => e.fatal || (STANDARD.includes(e.size) && e.scroll.length) || (e.one && STANDARD.includes(e.size) && e.inner.length) || e.canvas.length || (STANDARD.includes(e.size) && (e.clipped.length || e.outside.length)) || (e.errors || []).length > 0;

const launchBrowser = async () => chromium.launch();
let browser = await launchBrowser();
async function sweepSpec(spec, width, height, patch = null, first = false) {
  const out = [];
  const coarse = width < 600;
  let ctx = null;
  try {
    const world = await openShell(browser, spec.url, { size: [width, height], user: "anilkaya", patch }), { page, errors } = world;
    ctx = world.ctx;
    const tabs = await page.$$eval("main [role=tablist] [role=tab], .flows-main [role=tablist] [role=tab]", (l) => l.filter((t) => t.getBoundingClientRect().width > 0).map((t) => t.id || t.dataset.tab || t.textContent.trim()));
    for (const v of [null, ...(first ? [] : tabs)]) {
      if (v) {
        const sel = await page.evaluate((name) => { const t = [...document.querySelectorAll("[role=tab]")].find((x) => (x.id || x.dataset.tab || x.textContent.trim()) === name); if (!t) return false; t.click(); return true; }, v);
        if (!sel) continue;
        await page.waitForTimeout(500);
      }
      const r = await page.evaluate(SWEEP, LISTS);
      if (coarse) r.clipped.push(...(await page.evaluate(audit)).clipped);
      if (coarse || scrollsAt(spec.id, width)) r.scroll = r.scroll.filter((x) => x.startsWith("page width"));
      r.inner = decked(spec.id, width, r.inner);
      if (process.env.SHOTS && !patch) await page.screenshot({ path: path.join(process.env.SHOTS, `${spec.id}-${width}x${height}${v ? "-" + v.replace(/\W+/g, "_") : ""}.png`) });
      out.push({ page: spec.id, size: width + "x" + height, view: v, one: !spec.open, ...r, errors });
    }
  } catch (error) {
    out.push({ page: spec.id, size: width + "x" + height, fatal: String(error).slice(0, 200) });
  }
  if (ctx) await ctx.close().catch(() => {});
  return out;
}

const PART = (process.argv.find((a) => a.startsWith("--part=")) || "").slice(7);
const inPart = (i) => !PART || (PART === "a") === (i % 2 === 0);
const report = [];
const mutantsFailed = [];
try {
  for (const [i, spec] of SPECS.entries()) {
    if (!inPart(i)) continue;
    for (const [width, height] of SMALL ? [...SIZES, SMALL] : SIZES) {
      if (ONLY && !ONLY.test(`${spec.id}@${width}`)) continue;
      const first = SMALL !== null && width === SMALL[0];
      let swept = await sweepSpec(spec, width, height, null, first).catch((error) => [{ page: spec.id, size: width + "x" + height, fatal: String(error).slice(0, 200) }]);
      if (swept.some((r) => r.fatal) && !browser.isConnected()) {
        await browser.close().catch(() => {});
        browser = await launchBrowser();
        swept = await sweepSpec(spec, width, height, null, first);
      }
      report.push(...swept);
    }
  }
  if (!ONLY && !process.env.NO_MUTANTS && PART !== "a") {
    const byId = (id) => SPECS.find((x) => x.id === id);
    const LUX = "/assets/css/flows-lux.css", TABLE = '.flows-body[data-lux="1"] .lx-tk { flex: none;';
    const MUTANTS = [
      ["the Market views leave the stage and push the page past the window", "market", 1440, 820, { "/assets/css/flows-lux-market.css": [["  .mk-panel { position: absolute; inset: 0; }", "  .mk-panel { min-height: 900px; }"], [".flows-main { height: 100dvh; padding-bottom: 12px; overflow: hidden; }", ".flows-main { height: auto; padding-bottom: 12px; overflow: visible; }"]] }],
      ["the Market glance strip is shorter than its cells", "market", 390, 844, { "/assets/css/flows-lux-market.css": [[".lx-st-v { flex: none;", ".lx-st-v { flex: none; width: 24px; overflow: hidden;"]] }],
      ["a table that scrolls inside itself on a phone", "long", 390, 844, { [LUX]: [[TABLE, '.flows-body[data-lux="1"] .lx-tb { max-height: 240px; overflow-y: auto; } ' + TABLE]] }],
      ["a name wider than its cell", "long", 1440, 820, { [LUX]: [[TABLE, TABLE + " width: 20px; overflow: hidden;"]] }],
      ["a call left out of the bar's line that Tab still reaches", "overview", 1440, 820, { "/assets/css/flows-lux-home.css": [['.orc-home-i[data-out] { visibility: hidden; }', ".orc-home-i[data-out] { visibility: visible; }"]] }],
      ["a reading cut at the end of its line", "overview", 1024, 768, { "/assets/css/flows-lux-home.css": [['.hx-f1 { display: flex; flex: 0 1 auto; flex-wrap: wrap;', ".hx-f1 { display: flex; flex: 0 1 auto; flex-wrap: nowrap;"]] }],
      ["a card whose last figures are cut", "moves", 1024, 768, { "/assets/css/flows-moves.css": [['.mv[data-view="sectors"] .mv-card .mv-year.lx-plot:not(.is-none) { min-height: 56px; }', ""]] }],
      ["a premium cut at the edge of a small phone", "now", 360, 780, { "/assets/js/flows-now.js": [["w < 326 ? 50 : 76, fr: w > 700 ? 1.6 : 0.7, firm: w > 700, mark: w >= 326 })", "70, fr: w > 700 ? 1.6 : 0.7, firm: w > 700 })"]] }],
      ["a price that gives way to the words beside it", "ticker", 360, 780, { "/assets/css/flows-lux-name.css": [['grid-template-columns: max-content minmax(0, 1fr); grid-template-areas: "px chg" "px last"; align-items: center; gap: 4px 12px;', 'grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "px chg" "px last"; align-items: center; gap: 4px 28px;']] }],
      ["a canvas drawn at another shape than it is shown", "moves", 1440, 820, { "/assets/js/flows-lux.js": [["height: Math.round(H * dpr)", "height: Math.round(H * dpr * 0.8)"]] }],
    ];
    for (const [name, id, w, h, patch] of MUTANTS) {
      const seen = await sweepSpec(byId(id), w, h, patch);
      if (!seen.some(gate)) mutantsFailed.push(name);
    }
  }
} finally {
  await browser.close();
}
const bad = report.filter(gate);
if (process.env.JSON) writeFileSync(process.env.JSON, JSON.stringify(report, null, 1));
const line = (e) => [e.page, e.size, e.view || "-", JSON.stringify({ fatal: e.fatal, scroll: e.scroll, inner: (e.inner || []).slice(0, 4), clipped: (e.clipped || []).slice(0, 4), outside: (e.outside || []).slice(0, 4), canvas: e.canvas })];
for (const e of bad) console.log(...line(e));
for (const e of report) if (!gate(e) && !STANDARD.includes(e.size) && (e.scroll.length || (e.clipped || []).length || (e.outside || []).length)) console.log("another size, not gated:", ...line(e));
for (const name of mutantsFailed) console.log("PLANTED WRONG BUILD NOT CAUGHT: " + name);
console.log(`flows-layout-sweep${PART ? " (part " + PART + ")" : ""}: ${report.length} views swept, ${bad.length} with findings, ${mutantsFailed.length} planted wrong builds uncaught`);
process.exit(process.env.REPORT_ONLY === "1" || (bad.length === 0 && mutantsFailed.length === 0) ? 0 : 1);
