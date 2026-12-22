import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as B from "../scripts/build-flows-glass.mjs";
import * as O from "../shared/flows-optics.js";
import { G2_ROLES } from "../shared/flows-g2.js";
import { measureText, low } from "./lib/glass-world.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain", ".html": "text/html; charset=utf-8", ".webp": "image/webp", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".vtt": "text/vtt" };
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };

const SHEET = "/assets/css/ground.css", CLIENT = "/assets/js/flows-glass.js";
const FIELD = O.fieldOf(O.fieldList());
const OPTICS = B.buildOptics();
const VERSION = readFileSync(path.join(ROOT, "assets/version.txt"), "utf8").trim();
const CANVAS = `<canvas class="fx-ground" id="fxGround" aria-hidden="true" data-src="${CLIENT}?v=${VERSION}"></canvas>`;
const SCRIPT = `<script src="${CLIENT}?v=${VERSION}" defer></script>`;
const DESK = { width: 1440, height: 820 }, PHONE = { width: 390, height: 844 };

const tracked = execFileSync("git", ["ls-files", "*.html"], { cwd: ROOT }).toString().split("\n").filter((f) => f && !f.startsWith("tests/") && !f.startsWith("docs/"));
const SITE = tracked.filter((f) => readFileSync(path.join(ROOT, f), "utf8").includes("/assets/css/base.css"));

function markupProblems(html) {
  const out = [];
  const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
  if (links[links.length - 1] !== `${SHEET}?v=${VERSION}`) out.push("the ground sheet is not the last stylesheet: " + links[links.length - 1]);
  if (html.split(`${SHEET}?v=`).length !== 2) out.push("the ground sheet is not linked exactly once");
  if (!new RegExp("<body[^>]*>\\s*" + CANVAS.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(html)) out.push("the ground canvas is not the first child of the body");
  if (!new RegExp(SCRIPT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*</body>").test(html)) out.push("the client is not the last element of the body, deferred");
  if (html.split("fxGround").length !== 2 || html.split(`<script src="${CLIENT}`).length !== 2) out.push("the canvas or the client appears more than once");
  return out;
}

{
  eq(SITE.length, 12, "THE SITE'S OWN PAGES: every tracked page that links the base sheet (the landing page, Articles and its template, the not-found page and the eight Lab pages) is held below");
  eq(tracked.filter((f) => !SITE.includes(f)), ["lab/lesson.html"], "and the one tracked page outside Flows that does not is the legacy lesson redirect, which draws nothing");
  for (const f of SITE) eq(markupProblems(readFileSync(path.join(ROOT, f), "utf8")), [], `${f}: THE SAME GROUND AS FLOWS: the generated ground sheet is its last stylesheet, the ground's canvas the first child of its body with the client as its worker, and the client the last element of the body, deferred`);
  const sheet = readFileSync(path.join(ROOT, SHEET.slice(1)), "utf8");
  eq(sheet, OPTICS.site, "the ground sheet is the build's, written by node scripts/build-flows-glass.mjs from the one field table and the one glass");
  ok(sheet.includes(`--ground: ${B.groundCss(FIELD)};`) && sheet.includes(`--gl-field: ${B.fieldCss(FIELD)};`), "it sets the site's ground to the field's first paint, the same gradient Flows paints under its canvas, and hands the client the field's table");
  const glass = readFileSync(path.join(ROOT, "assets/css/flows-glass.css"), "utf8");
  ok(glass.includes(`--gl-ground: ${B.groundCss(FIELD)};`) && glass.includes(`--gl-field: ${B.fieldCss(FIELD)};`), "and Flows' own glass sheet carries the same first paint and the same table, so there is one ground");
  const wrong = [
    ["a page without the sheet", (h) => h.replace(new RegExp(`\\s*<link rel="stylesheet" href="${SHEET}\\?v=\\d+">`), "")],
    ["the sheet before the page's own sheet", (h) => h.replace(/(<link rel="stylesheet" href="\/assets\/css\/base\.css\?v=\d+">)/, `$1<link rel="stylesheet" href="${SHEET}?v=${VERSION}">`)],
    ["a canvas with no worker source", (h) => h.replace(` data-src="${CLIENT}?v=${VERSION}"`, "")],
    ["a client that is not deferred", (h) => h.replace(SCRIPT, `<script src="${CLIENT}?v=${VERSION}"></script>`)],
  ];
  const sample = readFileSync(path.join(ROOT, "articles/index.html"), "utf8");
  for (const [title, plant] of wrong) {
    const planted = plant(sample);
    ok(planted !== sample && markupProblems(planted).length > 0, "PLANTED WRONG BUILD FAILS: " + title);
  }
}

function leafFrame(w, h, field = FIELD) {
  const { cols, rows } = O.gridOf(w, h, field), scene = O.layout(cols, rows, w, h, field), px = new Uint8ClampedArray(cols * rows * 4);
  O.painter(scene, field).frame(px, true);
  return { px, cols, rows };
}

function compare(image, frame) {
  let differ = 0, worst = 0;
  if (image.width !== frame.cols || image.height !== frame.rows) return { differ: -1, worst: 255, of: frame.cols * frame.rows * 3 };
  for (let i = 0; i < frame.cols * frame.rows; i++) for (let c = 0; c < 3; c++) {
    const d = Math.abs(image.rgba[i * 4 + c] - frame.px[i * 4 + c]);
    if (d) differ++;
    if (d > worst) worst = d;
  }
  return { differ, worst, of: frame.cols * frame.rows * 3 };
}

async function open(browser, url, { viewport = DESK, opaque = false, contrast = false, forced = false, patch = null, wait = true, caveat = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: "reduce", forcedColors: forced ? "active" : "none" });
  const page = await ctx.newPage();
  const asked = [], errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  if (contrast) await page.emulateMedia({ contrast: "more" });
  if (opaque) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  }
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== ORIGIN) return route.fulfill({ status: 404, body: "" });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}' });
    asked.push(u.pathname);
    let f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, "index.html");
    if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
    const key = path.relative(ROOT, f);
    if (caveat && key.endsWith(".html")) return route.fulfill({ body: readFileSync(f, "utf8").replace('id="fxGround"', 'id="fxGround" data-caveat="ok"'), contentType: MIME[".html"] });
    if (patch && patch[key]) {
      let src = readFileSync(f, "utf8");
      for (const [from, to] of patch[key]) {
        assert.equal(src.split(from).length - 1, 1, `a planted build's anchor must occur once in ${key}: ${String(from).slice(0, 70)}`);
        src = src.replace(from, to);
      }
      return route.fulfill({ body: src, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
  });
  await page.goto(ORIGIN + url, { waitUntil: "load" });
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
  let drawn = false;
  if (wait) drawn = await page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 15000 }).then(() => true, () => false);
  return { ctx, page, asked, errors, viewport, drawn };
}

const freeze = (page) => page.evaluate(() => new Promise((res) => {
  const c = document.getElementById("fxGround"), t = setTimeout(() => res(null), 5000);
  c.addEventListener("ground:drawn", (e) => { clearTimeout(t); res(e.detail); }, { once: true });
  c.dispatchEvent(new CustomEvent("ground:ask", { detail: { t: "freeze", at: 0, lit: false, full: false } }));
}));
const lone = (page) => page.addStyleTag({ content: "body > :not(#fxGround) { visibility: hidden !important; }" });
const shot = async (page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return B.decodePng(await page.screenshot({ type: "png" }));
};

async function judge(world) {
  await freeze(world.page);
  await lone(world.page);
  return compare(await shot(world.page), leafFrame(world.viewport.width, world.viewport.height));
}

const PAGES = [["the landing page", "/"], ["the Lab", "/lab/"], ["Articles", "/articles/"], ["the not-found page", "/404.html"], ["the Daily Mastery Review", "/lab/review/"], ["the placement diagnostic", "/lab/placement/"], ["the skill challenge", "/lab/challenge/"], ["a Lab project", "/lab/projects/factor-pricing-lab/"]];


const SHELL = readFileSync(path.join(ROOT, "assets/css/flows.css"), "utf8");
const tokenIn = (css, name) => new RegExp(`(?:^|[\\s;{])${name}:\\s*([^;]+);`).exec(css)[1].trim();
const TINT = { pane: tokenIn(SHELL, "--mat-regular"), control: tokenIn(SHELL, "--glass-ctl") };
const FROST = { pane: OPTICS.report.frost.pane, control: OPTICS.report.frost.control };
const CORNER = G2_ROLES.pane;
const GLASS_PAGES = [["the Lab", "/lab/", [DESK, PHONE]], ["the Daily Mastery Review", "/lab/review/", [DESK]], ["the placement diagnostic", "/lab/placement/", [DESK]], ["the skill challenge", "/lab/challenge/", [DESK]], ["a Lab project", "/lab/projects/factor-pricing-lab/", [DESK]], ["Articles", "/articles/", [DESK]], ["a course's reading", "/lab/course.html?m=ols#s0", [DESK, PHONE], ".stage__solo .stage__guide .callout"], ["a course's editor", "/lab/course.html?m=ols#s1", [DESK, PHONE], ".stage__work .cell"], ["a course's question", "/lab/course.html?m=ols#s3", [DESK], ".stage__work .quiz"]];
const ALL_GLASS = B.SITE_GLASS.flatMap((g) => g.selectors);
const SHADED = B.SITE_GLASS.filter((g) => g.shade).flatMap((g) => g.selectors);
const n4 = (n) => String(Number(n.toFixed(4)));

const glassOf = (page) => page.evaluate(({ table, tint, frost }) => {
  const probe = document.createElement("div");
  probe.style.position = "absolute";
  document.body.append(probe);
  const want = {};
  for (const slab of Object.keys(tint)) {
    probe.style.background = tint[slab];
    probe.style.backdropFilter = frost[slab];
    const cs = getComputedStyle(probe);
    want[slab] = { bg: cs.backgroundColor, frost: cs.backdropFilter };
  }
  probe.remove();
  const body = getComputedStyle(document.body);
  const urlOf = (v) => { const m = /url\("?([^")]+)"?\)/.exec(v || ""); return m ? m[1] : ""; };
  const out = [];
  table.forEach((g, gi) => {
    for (const sel of g.selectors) for (const el of document.querySelectorAll(sel)) {
      if (table.findIndex((h) => h.selectors.some((q) => el.matches(q))) !== gi) continue;
      const cs = getComputedStyle(el), rim = urlOf(body.getPropertyValue("--gl-rim-" + g.rim));
      out.push({
        sel, slab: g.slab, rim: g.rim, radius: g.radius,
        bg: cs.backgroundColor, wantBg: want[g.slab].bg, frost: cs.backdropFilter, wantFrost: want[g.slab].frost,
        shape: cs.cornerTopLeftShape, radii: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius],
        rim: urlOf(cs.borderImageSource) === rim && rim.startsWith("data:image/png;base64,"), source: cs.borderImageSource.slice(0, 40), edge: cs.boxShadow,
      });
    }
  });
  return out;
}, { table: B.SITE_GLASS, tint: TINT, frost: FROST });

const browser = await chromium.launch();
try {
  for (const [name, url] of PAGES) for (const viewport of url === "/" || url === "/lab/" ? [DESK, PHONE] : [DESK]) {
    const w = await open(browser, url, { viewport });
    ok(w.drawn, `${name} at ${viewport.width}x${viewport.height}: the client draws the field there, as it does under Flows`);
    const c = await w.page.evaluate(() => {
      const el = document.getElementById("fxGround"), s = getComputedStyle(el), r = el.getBoundingClientRect(), b = getComputedStyle(document.body, "::before");
      return { position: s.position, z: s.zIndex, events: s.pointerEvents, opacity: s.opacity, box: [r.left, r.top, r.width, r.height], hit: document.elementFromPoint(5, 400) === el, ground: getComputedStyle(document.documentElement).getPropertyValue("--ground").trim().slice(0, 40), before: b.content === "none" ? "" : b.zIndex, sw: document.documentElement.scrollWidth };
    });
    eq([c.position, c.z, c.events, c.opacity, c.box, c.hit], ["fixed", "-2", "none", "1", [0, 0, viewport.width, viewport.height], false], `${name}: the canvas is fixed behind the page, takes no pointer and covers the viewport`);
    eq(c.ground, B.groundCss(FIELD).slice(0, 40), `${name}: its first paint is the field's own gradient`);
    ok(c.before === "" || Number(c.before) < -2, `${name}: a fixed ground layer of the page's own sits under the canvas (${c.before})`);
    ok(c.sw <= viewport.width, `${name}: the document is no wider with it`);
    const r = await judge(w);
    ok(r.differ >= 0 && r.worst <= 1 && r.differ <= r.of * 1e-4, `${name} at ${viewport.width}x${viewport.height}: THE GROUND IS THE LEAF'S FRAME, the field Flows draws, value for value (${r.differ} of ${r.of} values differ, by up to ${r.worst})`);
    eq(w.asked.filter((a) => a === CLIENT).length, 2, `${name}: the client is asked for twice, as the page's script and as its worker`);
    eq(w.errors, [], `${name}: no page error`);
    await w.ctx.close();
  }

  for (const [mode, how] of [["reduced transparency", { opaque: true }], ["more contrast", { contrast: true }], ["forced colours", { forced: true }]]) {
    const w = await open(browser, "/articles/", { ...how, wait: false });
    await w.page.waitForTimeout(900);
    const got = await w.page.evaluate(() => ({ ground: document.body.dataset.ground || "", display: getComputedStyle(document.getElementById("fxGround")).display, base: getComputedStyle(document.body).backgroundImage }));
    eq([got.ground === "on", got.display], [false, "none"], `UNDER ${mode.toUpperCase()} the field is not drawn and its canvas has no box`);
    if (mode !== "forced colours") eq(got.base, "none", `and the page stands on the flat base colour, with no gradient`);
    await w.ctx.close();
  }


  const met = new Set();
  for (const [name, url, sizes, ready] of GLASS_PAGES) for (const viewport of sizes) {
    const w = await open(browser, url, { viewport });
    if (ready) await w.page.waitForSelector(ready, { timeout: 15000 });
    const got = await glassOf(w.page);
    ok(got.length > 0, `${name} at ${viewport.width}: the page carries glass surfaces`);
    for (const g of got) {
      met.add(g.sel);
      const r = `${n4(g.radius * CORNER.scale)}px`;
      eq([g.bg, g.frost], [g.wantBg, g.wantFrost], `${name} at ${viewport.width}: ${g.sel} IS THE ${g.slab.toUpperCase()} SLAB OF FLOWS, its tint (${TINT[g.slab]}) absorbed through the stated thickness and its frost scattered by it`);
      eq([g.shape, g.radii], [`superellipse(${CORNER.k})`, [r, r, r, r]], `${name} at ${viewport.width}: ${g.sel} has the house G2 corner of a ${g.radius} px design radius, a superellipse on a corner box ${CORNER.scale} times it`);
      ok(g.rim, `${name} at ${viewport.width}: ${g.sel} carries the ${g.rim} rim the build cut from the optics leaf for that slab and radius (${g.source})`);
      ok(/inset/.test(g.edge), `${name} at ${viewport.width}: ${g.sel} keeps an inside edge (${g.edge.slice(0, 60)})`);
    }
    const lifted = await w.page.evaluate((seek) => {
      let n = 0;
      for (const el of document.body.querySelectorAll("*")) {
        const p = getComputedStyle(el).position;
        if ((p === "fixed" || p === "sticky") && el.id !== "fxGround" && !el.querySelector(seek) && !el.closest(seek)) { el.style.setProperty("visibility", "hidden", "important"); n++; }
      }
      return n;
    }, ALL_GLASS.join(", "));
    ok(lifted >= 1, `${name} at ${viewport.width}: the fixed bar that scrolls over the cards is set aside while the text under it is measured (${lifted})`);
    const runs = await measureText(w.page, { within: ALL_GLASS.join(", "), scrollSteps: 6 });
    ok(runs.length > 0, `${name} at ${viewport.width}: text on the glass is measured (${runs.length} runs)`);
    eq(low(runs), [], `${name} at ${viewport.width}: EVERY TEXT RUN ON THE GLASS READS AT 4.5:1 (3:1 when large) over the pixels under it`);
    eq(w.errors, [], `${name}: no page error`);
    await w.ctx.close();
  }
  eq(ALL_GLASS.filter((sel) => !met.has(sel)), [], "every surface the build lists for the site is met on one of its pages, so no row of the table is dead");

  for (const [mode, how] of [["reduced transparency", { opaque: true }], ["more contrast", { contrast: true }], ["forced colours", { forced: true }]]) {
    const w = await open(browser, "/lab/", { ...how, wait: false });
    await w.page.waitForTimeout(600);
    const got = await glassOf(w.page);
    ok(got.length > 0 && got.every((g) => g.frost === "none" && !g.rim && /^none/.test(g.source)), `UNDER ${mode.toUpperCase()} no site surface is frosted or carries a rim`);
    if (mode !== "forced colours") ok(got.every((g) => !/, 0\.\d+\)$/.test(g.bg)), `and every one stands on an opaque colour (${[...new Set(got.map((g) => g.bg))].join(", ")})`);
    await w.ctx.close();
  }

  const gl = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    for (const [name, url] of [["the Lab", "/lab/"], ["the Daily Mastery Review", "/lab/review/"], ["Articles", "/articles/"]]) {
      const w = await open(gl, url, { caveat: true });
      const on = await w.page.waitForFunction(() => document.documentElement.dataset.glass === "gl", null, { timeout: 30000 }).then(() => true, () => false);
      ok(on, `${name}: THE SHADER TAKES THE SITE'S GLASS, the same WebGL2 rim Flows draws, once the page accepts the software rasteriser`);
      await w.page.waitForTimeout(400);
      const lit = await w.page.evaluate((seek) => {
        const vh = innerHeight, vw = innerWidth, out = { want: 0, lit: 0, zero: 0, tiles: 0, other: 0 };
        for (const el of document.querySelectorAll(seek)) {
          const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
          if (cs.display === "none" || r.width < 12 || r.height < 12 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
          out.want++;
          if (el.hasAttribute("data-gl")) { out.lit++; if (cs.borderImageWidth.split(" ").every((v) => parseFloat(v) === 0)) out.zero++; out.tiles += (el.shadowRoot || el).querySelectorAll("canvas.fx-rim").length; }
        }
        out.other = [...document.querySelectorAll("[data-gl]")].filter((el) => !el.matches(seek)).length;
        return out;
      }, SHADED.join(", "));
      ok(lit.want > 0 && lit.lit === lit.want && lit.zero === lit.lit && lit.tiles >= lit.lit, `${name}: every sought surface in view is drawn by the shader, its stylesheet rim handed over and its strips in place (${JSON.stringify(lit)})`);
      eq(lit.other, 0, `${name}: and the shader draws nothing the build did not list`);
      await w.ctx.close();
    }
    const broken = { "assets/css/ground.css": [[/    --gl-rim-chrome-22: url\("data:image\/png;base64,[^"]+"\) \d+ \/ \d+px;\n/.exec(readFileSync(path.join(ROOT, "assets/css/ground.css"), "utf8"))[0], ""]] };
    const w = await open(gl, "/lab/", { caveat: true, patch: broken });
    const on = await w.page.waitForFunction(() => document.documentElement.dataset.glass === "gl", null, { timeout: 8000 }).then(() => true, () => false);
    ok(!on, "PLANTED WRONG BUILD FAILS: a site sheet that hands the shader its kinds without one of their rims leaves the stylesheet rim in place");
    await w.ctx.close();
  } finally {
    await gl.close();
  }

  const glassPlants = [
    ["a card left out of the glass", { "assets/css/ground.css": [[":is(.today, .path-card, .model-card, .project-card, .review-app, .review-brief, .placement-app, .project-workbench, .course-head, .course-nav, .method-grid, .review-explainer ol, .stage__guide, .account,", ":is(.path-card, .model-card, .project-card, .review-app, .review-brief, .placement-app, .project-workbench, .course-head, .course-nav, .method-grid, .review-explainer ol, .stage__guide, .account,"]] }],
    ["the pane-14 rim on a 22 px card", { "assets/css/ground.css": [["{ border-image: var(--gl-rim-pane-22, none);", "{ border-image: var(--gl-rim-pane-14, none);"]] }],
    ["the frost of a thinner slab", { "assets/css/ground.css": [["--site-frost-pane: blur(24px)", "--site-frost-pane: blur(12px)"]] }],
    ["a circular corner", { "assets/css/ground.css": [["corner-shape: superellipse(1.6); border-radius: 28.6px;", "border-radius: 22px;"]] }],
  ];
  for (const [title, patch] of glassPlants) {
    const w = await open(browser, "/lab/", { patch });
    const got = await glassOf(w.page);
    const r = (g) => `${n4(g.radius * CORNER.scale)}px`;
    const fine = got.every((g) => g.bg === g.wantBg && g.frost === g.wantFrost && g.shape === `superellipse(${CORNER.k})` && g.radii.every((v) => v === r(g)) && g.rim);
    ok(!fine, "PLANTED WRONG BUILD FAILS: " + title);
    await w.ctx.close();
  }
  {
    const w = await open(browser, "/lab/", { opaque: true, wait: false, patch: { "assets/css/ground.css": [[/\n@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\), \(forced-colors: active\) \{\n  body:not\(\.flows-body\) \{[^\n]+\n\}/.exec(readFileSync(path.join(ROOT, "assets/css/ground.css"), "utf8"))[0], ""]] } });
    await w.page.waitForTimeout(600);
    const got = await glassOf(w.page);
    ok(!got.every((g) => g.frost === "none" && !g.rim), "PLANTED WRONG BUILD FAILS: the glass's drop block deleted, so reduced transparency keeps the frost");
    await w.ctx.close();
  }

  const plants = [
    ["the landing page's own ground layer over the canvas", "/", { "assets/css/home.css": [["  z-index: -3;\n  pointer-events: none;\n  background: var(--ground);", "  z-index: -1;\n  pointer-events: none;\n  background: var(--ground);"]] }],
    ["a page without the ground sheet", "/articles/", { "articles/index.html": [[`<link rel="stylesheet" href="${SHEET}?v=${VERSION}">`, ""]] }],
    ["a canvas with no worker source", "/articles/", { "articles/index.html": [[` data-src="${CLIENT}?v=${VERSION}"`, ""]] }],
    ["a client whose lamp falls off as the square root, not the cube of the cosine", "/articles/", { "assets/js/flows-glass.js": [["const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));", "const lamp = (q) => 1 / Math.sqrt(1 + q);"]] }],
  ];
  for (const [title, url, patch] of plants) {
    const w = await open(browser, url, { patch });
    let caught = !w.drawn;
    if (!caught) { const r = await judge(w); caught = !(r.differ >= 0 && r.worst <= 1 && r.differ <= r.of * 1e-4); }
    ok(caught, "PLANTED WRONG BUILD FAILS: " + title);
    await w.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`✓ site-ground-render: ${checks} checks — every page of the site outside Flows links the generated ground sheet last, carries the ground's canvas first and the client last; the landing page, the Lab, Articles, the not-found page, the review, the placement, the challenge and a project draw the same field Flows draws, value for value against the leaf; the site's cards are the same glass as Flows' panes and controls (the slab's tint and frost, the rim the build cut for each slab and radius, the house G2 corner), every text run on them reads at 4.5:1, the WebGL2 rim shader takes the cards the build lists and nothing else, and the three reader preferences keep the flat base and opaque cards; and the planted wrong builds each fail`);
