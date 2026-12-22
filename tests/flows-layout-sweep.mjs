import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import * as PAGES from "../shared/flows-pages.js";
import { SPECS, mount, dropEmit } from "./lib/page-world.mjs";

const ONLY = process.env.LAYOUT_SWEEP_ONLY ? new RegExp(process.env.LAYOUT_SWEEP_ONLY) : null;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const pageFunctions = Object.keys(PAGES.FLOWS_PAGES).filter((k) => typeof PAGES.FLOWS_PAGES[k] === "function").sort();
const covered = SPECS.map((s) => s.fn).filter((fn, i, all) => all.indexOf(fn) === i).sort();
assert.deepEqual(covered, pageFunctions, "every page function in FLOWS_PAGES is rendered by this suite");
checks++;



const SIZES = (process.env.SIZES || "1920x1080,1440x820,1024x768,390x844").split(",").map((s) => s.split("x").map(Number));
const DESIGNED = new Set(["marketPage", "sidePage", "watchPage"]);
const ONE_SCREEN = new Set(["overview", "market", "moves", "unusual", "events", "political", "status", "network", "now", "ledger", "flowlab", "waterfall"]);

const SWEEP = () => {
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
  for (const e of document.querySelectorAll("body *")) {
    if (!vis(e) || e.closest("svg, dialog, #askDock, #fxPop, .ui-roll")) continue;
    const cs = getComputedStyle(e);
    if (e.clientWidth <= 2 || e.clientHeight <= 2 || (e.parentElement && (e.parentElement.clientWidth <= 2 || e.parentElement.clientHeight <= 2))) continue;
    const clamped = (n) => { for (; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); if ((c.webkitLineClamp && c.webkitLineClamp !== "none") || (c.lineClamp !== undefined && c.lineClamp !== "none" && c.lineClamp !== "")) return true; } return false; };
    if (clamped(e)) continue;
    if (!e.matches(".fx-side > .flows-rail") && /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0 && e !== d && e !== document.body) out.inner.push(name(e) + " " + e.scrollHeight + ">" + e.clientHeight);
    if (/(hidden|clip)/.test(cs.overflowX) && cs.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && e.children.length === 0 && (e.textContent || "").trim()) out.clipped.push(name(e) + " " + e.scrollWidth + ">" + e.clientWidth + " " + (e.textContent || "").trim().slice(0, 24));
    if (/(hidden|clip)/.test(cs.overflowY) && cs.textOverflow !== "ellipsis" && e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0 && e.children.length === 0 && (e.textContent || "").trim()) out.clipped.push(name(e) + " v" + e.scrollHeight + ">" + e.clientHeight + " " + (e.textContent || "").trim().slice(0, 24));
    const p = e.parentElement;
    if (p && p !== document.body) {
      const pc = getComputedStyle(p);
      if (/(hidden|clip)/.test(pc.overflow) && !/(auto|scroll)/.test(pc.overflow) && cs.position !== "absolute" && cs.position !== "fixed") {
        const r = e.getBoundingClientRect(), q = p.getBoundingClientRect();
        if ((r.bottom > q.bottom + 1.5 || r.right > q.right + 1.5 || r.top < q.top - 1.5 || r.left < q.left - 1.5) && r.width > 2 && r.height > 2 && !p.closest(".fd-cut")) out.outside.push(name(e) + " in " + name(p) + " by " + Math.round(Math.max(r.bottom - q.bottom, r.right - q.right, q.top - r.top, q.left - r.left)));
      }
    }
    if (e.tagName === "CANVAS" && !e.matches(".fx-ground, .fx-eave, .fx-yard, .fx-snow") && e.clientWidth > 40 && e.clientHeight > 40) {
      const rx = e.width / e.clientWidth, ry = e.height / e.clientHeight;
      if (Math.abs(rx - ry) / Math.max(rx, ry) > 0.02) out.canvas.push(name(e) + " css " + e.clientWidth + "x" + e.clientHeight + " backing " + e.width + "x" + e.height);
    }
  }
  return out;
};

const STANDARD = ["1440x820", "1024x768", "390x844", "1920x1080"];
const gate = (e) => e.fatal || (e.one && STANDARD.includes(e.size) && (e.scroll.length || e.inner.length)) || e.canvas.length || (STANDARD.includes(e.size) && (e.clipped.length || e.outside.length)) || (e.errors || []).length > 0;

const launchBrowser = async () => chromium.launch();
let browser = await launchBrowser();
async function sweepSpec(spec, width, height, patch = null) {
  const out = [];
  const coarse = width < 600;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: coarse, isMobile: coarse, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  try {
    const raw = String(PAGES[spec.fn]({ username: "anilkaya", ...(spec.args || {}) })), html = DESIGNED.has(spec.fn) ? PAGES.designShell(raw, true) : raw;
    await mount(page, html, spec.url, patch);
    const tabs = await page.$$eval("main [role=tablist] [role=tab], .flows-main [role=tablist] [role=tab]", (l) => l.filter((t) => t.getBoundingClientRect().width > 0).map((t) => t.id || t.dataset.tab || t.textContent.trim()));
    for (const v of [null, ...tabs]) {
      if (v) {
        const sel = await page.evaluate((name) => { const t = [...document.querySelectorAll("[role=tab]")].find((x) => (x.id || x.dataset.tab || x.textContent.trim()) === name); if (!t) return false; t.click(); return true; }, v);
        if (!sel) continue;
        await page.waitForTimeout(500);
      }
      const r = await page.evaluate(SWEEP);
      if (coarse && DESIGNED.has(spec.fn)) r.scroll = r.scroll.filter((x) => x.startsWith("page width"));
      if (process.env.SHOTS && !patch) await page.screenshot({ path: path.join(process.env.SHOTS, `${spec.id}-${width}x${height}${v ? "-" + v.replace(/\W+/g, "_") : ""}.png`) });
      out.push({ page: spec.id, size: width + "x" + height, view: v, one: ONE_SCREEN.has(spec.id), ...r, errors });
    }
  } catch (error) {
    out.push({ page: spec.id, size: width + "x" + height, fatal: String(error).slice(0, 200) });
  }
  await ctx.close().catch(() => {});
  return out;
}

const PART = (process.argv.find((a) => a.startsWith("--part=")) || "").slice(7);
const inPart = (i) => !PART || (PART === "a") === (i % 2 === 0);
const report = [];
const mutantsFailed = [];
try {
  for (const [i, spec] of SPECS.entries()) {
    if (!inPart(i)) continue;
    for (const [width, height] of SIZES) {
      if (ONLY && !ONLY.test(`${spec.id}@${width}`)) continue;
      let swept = await sweepSpec(spec, width, height).catch((error) => [{ page: spec.id, size: width + "x" + height, fatal: String(error).slice(0, 200) }]);
      if (swept.some((r) => r.fatal) && !browser.isConnected()) {
        await browser.close().catch(() => {});
        browser = await launchBrowser();
        swept = await sweepSpec(spec, width, height);
      }
      report.push(...swept);
    }
  }
  if (!ONLY && !process.env.NO_MUTANTS && PART !== "a") {
    const byId = (id) => SPECS.find((x) => x.id === id);
    const MUTANTS = [
      ["the sidebar scrolls inside itself at a short height", "status", 1440, 820, { "/assets/css/flows.css": [["  overflow: hidden;\n  visibility: hidden;", "  overflow-y: auto;\n  visibility: hidden;"], [".fx-side > .flows-rail { flex: 1 1 auto; min-height: 0; overflow-y: auto;", ".fx-side > .flows-rail { flex: 0 0 auto; min-height: 0;"], ["grid-auto-rows: minmax(26px, 34px);", "grid-auto-rows: 44px;"]] }],
      ["the network module scrolls inside and keeps a fixed stage", "unusual", 1440, 820, { "/assets/css/flows-feeds.css": [[".fd-stage > .fd-mod[data-free] { overflow: hidden; }", ".fd-stage > .fd-mod[data-free] { overflow-y: auto; }"], [".fd-stage > .fd-mod[data-free] > .fn-host > .fn-stage { flex: 1; min-height: 0; height: auto; margin: 0; }", ".fd-stage > .fd-mod[data-free] > .fn-host > .fn-stage { flex: none; height: 560px; margin: 0; }"]] }],
      ["the Market views leave the stage and push the page past the window", "market", 1440, 820, { "/assets/css/flows-lux-market.css": [["  .mk-panel { position: absolute; inset: 0; }", "  .mk-panel { min-height: 900px; }"], [".flows-main { height: 100dvh; padding-bottom: 12px; overflow: hidden; }", ".flows-main { min-height: 100dvh; padding-bottom: 12px; }"]] }],
      ["the Market glance strip is shorter than its cells", "market", 390, 844, { "/assets/css/flows-lux-market.css": [[".lx-st-v { flex: none;", ".lx-st-v { flex: none; width: 24px; overflow: hidden;"]] }],
      ["the feed fitter trims only one stacked group", "unusual", 390, 844, { "/assets/js/flows-feed-os.js": [["for (const kids of groups) {", "for (const kids of groups.slice(0, 1)) {"]] }],
      ["the scene is laid out at a clamped height the canvas is not shown at", "unusual", 1440, 820, { "/assets/js/flows-net.js": [["H = FIT ? avail :", "H = FIT ? Math.max(avail, 700) :"]] }],
    ];
    for (const [name, id, w, h, patch] of MUTANTS) {
      const seen = await sweepSpec(byId(id), w, h, patch);
      if (!seen.some(gate)) mutantsFailed.push(name);
    }
  }
} finally {
  await browser.close();
  dropEmit();
}
const bad = report.filter(gate);
if (process.env.JSON) writeFileSync(process.env.JSON, JSON.stringify(report, null, 1));
for (const e of bad) console.log(e.page, e.size, e.view || "-", JSON.stringify({ fatal: e.fatal, scroll: e.scroll, inner: (e.inner || []).slice(0, 4), clipped: (e.clipped || []).slice(0, 4), outside: (e.outside || []).slice(0, 4), canvas: e.canvas }));
for (const name of mutantsFailed) console.log("PLANTED WRONG BUILD NOT CAUGHT: " + name);
console.log(`flows-layout-sweep${PART ? " (part " + PART + ")" : ""}: ${report.length} views swept, ${bad.length} with findings, ${mutantsFailed.length} planted wrong builds uncaught`);
process.exit(process.env.REPORT_ONLY === "1" || (bad.length === 0 && mutantsFailed.length === 0) ? 0 : 1);
