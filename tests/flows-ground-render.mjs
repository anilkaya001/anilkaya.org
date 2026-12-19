import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import { measureText, low } from "./lib/glass-world.mjs";
import * as B from "../scripts/build-flows-glass.mjs";
import * as O from "../shared/flows-optics.js";
import * as PAGES from "../shared/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const ONLY = process.env.GROUND_ONLY ? new RegExp(process.env.GROUND_ONLY) : null;
const WANT = (process.env.GROUND_ENGINES || "").split(",").map((s) => s.trim()).filter(Boolean);
const on = (name) => !ONLY || ONLY.test(name);
const started = Date.now();
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };

const CLIENT = "/assets/js/flows-glass.js", SHEET = "/assets/css/flows-d2.css", GLASS = "/assets/css/flows-glass.css";
const FIELD = O.fieldOf(O.fieldList());
const DESK = { width: 1440, height: 820 }, PHONE = { width: 390, height: 844 };
const LOGIN = () => PAGES.loginPage();
const HOME = () => PAGES.overviewPage({ username: "anilkaya", net: true, design: true });
const BOARD = () => PAGES.sidePage({ username: "anilkaya", side: "long" });
const TICKER = () => PAGES.tickerPage({ username: "anilkaya" });
const dress = (html, snow = false) => PAGES.railShell(PAGES.snowShell(PAGES.designShell(String(html), true), snow), "fn_rail=pin");

async function open(browser, html, url, { viewport = DESK, dsf = 1, reduced = false, forced = false, contrast = false, opaque = false, patch = null, wait = true } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, reducedMotion: reduced ? "reduce" : "no-preference", forcedColors: forced ? "active" : "none" });
  const page = await ctx.newPage();
  const asked = [], errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  if (contrast) await page.emulateMedia({ contrast: "more" });
  if (opaque) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  }
  const body = html.replace('id="fxSnow"', 'id="fxSnow" data-govern="off" data-seed="7"');
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" })).catch(() => null);
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      asked.push(u.pathname);
      const f = path.join(ROOT, u.pathname);
      if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = readFileSync(f, "utf8");
        for (const [from, to, times = 1] of patch[u.pathname]) {
          assert.equal(src.split(from).length - 1, times, `a planted build's anchor must occur ${times} time(s) in ${u.pathname}: ${String(from).slice(0, 70)}`);
          src = src.split(from).join(to);
        }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/")) return route.fulfill({ status: u.pathname.startsWith("/api/rt/") ? 404 : 200, contentType: "application/json", body: '{"status":"pending"}' });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto(ORIGIN + url, { waitUntil: "load" });
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }" });
  if (wait) await page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 15000 });
  return { ctx, page, asked, errors, viewport, dsf };
}

const answer = (page, detail, reply) => page.evaluate(({ detail, reply }) => new Promise((res) => {
  const c = document.getElementById("fxGround"), t = setTimeout(() => res(null), 5000);
  c.addEventListener(reply, (e) => { clearTimeout(t); res(e.detail); }, { once: true });
  c.dispatchEvent(new CustomEvent("ground:ask", { detail }));
}), { detail, reply });
const stats = (page) => answer(page, { t: "stats" }, "ground:stats");
const freeze = (page, at, { lit = false, full = false } = {}) => answer(page, { t: "freeze", at, lit, full }, lit ? "ground:hung" : "ground:drawn");
const lone = (page) => page.addStyleTag({ content: "body > :not(#fxGround):not(#fxEave):not(#fxYard) { visibility: hidden !important; } body > .fx-cap, body > .fx-snow { display: none !important; }" });
const hung = (page) => page.waitForFunction(() => document.body.dataset.snow === "on" && document.body.dataset.eave === "on", null, { timeout: 15000 });
const still = (page) => page.evaluate(() => document.getElementById("fxSnow").dispatchEvent(new CustomEvent("snow:ask", { detail: { t: "freeze", fill: 0.5 } })));
const paint = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function shot(page) {
  await paint(page);
  return B.decodePng(await page.screenshot({ type: "png" }));
}

function leafFrame(w, h, field = FIELD) {
  const { cols, rows } = O.gridOf(w, h, field), scene = O.layout(cols, rows, w, h, field), px = new Uint8ClampedArray(cols * rows * 4);
  O.painter(scene, field).frame(px, true);
  return { scene, px, cols, rows };
}

function leafEave(w, h, dpr, t, full, field = FIELD) {
  const { cols, rows } = O.eaveGrid(w, dpr, field), scene = O.eaveScene(w, h, cols, rows, field), px = new Uint8ClampedArray(cols * rows * 4);
  O.eavePainter(scene, field).frame(px, t, full, true);
  return { scene, px, cols, rows };
}

function leafYard(w, h, dpr, t, full, from = -1, field = FIELD) {
  const own = O.yardOf(field), { cols, rows } = O.eaveGrid(w, dpr, own), scene = O.yardScene(w, h, cols, rows, field, from), px = new Uint8ClampedArray(cols * rows * 4);
  O.eavePainter(scene, own).frame(px, t, full, true);
  return { scene, px, cols, rows };
}

function lidded(frame, eave, yard = null) {
  assert.equal(eave.cols, frame.cols, "the band is as wide as the frame at one canvas pixel a CSS pixel");
  const px = frame.px.slice();
  px.set(eave.px.subarray(0, Math.min(eave.rows, frame.rows) * frame.cols * 4));
  if (yard) px.set(yard.px, (frame.rows - yard.rows) * frame.cols * 4);
  return { ...frame, px, eave, yard };
}

function foot(image, yard) {
  let differ = 0, worst = 0;
  if (image.width !== yard.cols || image.height < yard.rows) return { differ: -1, worst: 255, of: yard.cols * yard.rows * 3 };
  const from = (image.height - yard.rows) * image.width;
  for (let i = 0; i < yard.cols * yard.rows; i++) for (let c = 0; c < 3; c++) {
    const d = Math.abs(image.rgba[(from + i) * 4 + c] - yard.px[i * 4 + c]);
    if (d) differ++;
    if (d > worst) worst = d;
  }
  return { differ, worst, of: yard.cols * yard.rows * 3 };
}

function top(image, eave) {
  let differ = 0, worst = 0;
  if (image.width !== eave.cols || image.height < eave.rows) return { differ: -1, worst: 255, of: eave.cols * eave.rows * 3 };
  for (let i = 0; i < eave.cols * eave.rows; i++) for (let c = 0; c < 3; c++) {
    const d = Math.abs(image.rgba[i * 4 + c] - eave.px[i * 4 + c]);
    if (d) differ++;
    if (d > worst) worst = d;
  }
  return { differ, worst, of: eave.cols * eave.rows * 3 };
}

function compare(image, frame) {
  let differ = 0, worst = 0, first = null;
  for (let i = 0; i < frame.cols * frame.rows; i++) for (let c = 0; c < 3; c++) {
    const d = Math.abs(image.rgba[i * 4 + c] - frame.px[i * 4 + c]);
    if (d) { differ++; if (!first) first = [i % frame.cols, Math.floor(i / frame.cols), c, image.rgba[i * 4 + c], frame.px[i * 4 + c]]; }
    if (d > worst) worst = d;
  }
  return { differ, worst, first, of: frame.cols * frame.rows * 3 };
}

function scan(image, frame, lines) {
  const { scene } = frame, w = frame.cols;
  const starred = new Set();
  for (const s of scene.stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) starred.add((s.y + dy) * w + s.x + dx);
  let away = 0, steps = 0, mean = 0, seen = 0;
  for (const j of lines) {
    for (let i = 0; i < w; i++) {
      const lin = O.radiance(scene, i, j, FIELD);
      for (let c = 0; c < 3; c++) {
        away = Math.max(away, Math.abs(image.rgba[(j * w + i) * 4 + c] - 255 * O.encode(lin[c])));
        if (i && !starred.has(j * w + i) && !starred.has(j * w + i - 1) && Math.abs(image.rgba[(j * w + i) * 4 + c] - image.rgba[(j * w + i - 1) * 4 + c]) >= 2) steps++;
        seen++;
      }
    }
    for (let from = 0; from + 32 <= w; from += 32) for (let c = 0; c < 3; c++) {
      let got = 0, want = 0, n = 0;
      for (let i = from; i < from + 32; i++) {
        if (starred.has(j * w + i)) continue;
        got += image.rgba[(j * w + i) * 4 + c];
        want += 255 * O.encode(O.radiance(scene, i, j, FIELD)[c]);
        n++;
      }
      if (n) mean = Math.max(mean, Math.abs(got - want) / n);
    }
  }
  return { away, steps, mean, seen };
}

const LINES = (h) => [Math.round(h * 0.06), Math.round(h * 0.5), Math.round(h * 0.94)];
const SRGB = [["            r += f * e.c[0];\n            gr += f * e.c[1];\n            b += f * e.c[2];", "            r = decode(encode(r) + encode(f * e.c[0]));\n            gr = decode(encode(gr) + encode(f * e.c[1]));\n            b = decode(encode(b) + encode(f * e.c[2]));"]];

async function judgeBare(world) {
  const { page, viewport } = world, faults = [];
  await freeze(page, 0);
  await lone(page);
  const image = await shot(page), frame = leafFrame(viewport.width, viewport.height);
  if (image.width !== frame.cols || image.height !== frame.rows) return [`the screenshot is ${image.width}x${image.height}, the leaf's canvas ${frame.cols}x${frame.rows}`];
  const s = scan(image, frame, LINES(viewport.height));
  if (s.away > 2) faults.push(`along three scan lines a pixel is ${s.away.toFixed(1)} code values from the field computed from the table`);
  if (s.steps) faults.push(`${s.steps} neighbouring pixels of the bare ground are two code values apart`);
  if (s.mean >= 0.25) faults.push(`the mean of a run of 32 pixels strays ${s.mean.toFixed(2)} of a code value from the field: a band`);
  const all = compare(image, frame);
  if (all.worst > 1 || all.differ > all.of * 0.001) faults.push(`${all.differ} of ${all.of} values of the frame are not the leaf's, by up to ${all.worst} (first at ${JSON.stringify(all.first)})`);
  return { faults, s, all };
}

const browser = await launch();
try {
  if (on("shell")) {
    const bare = String(LOGIN()), html = dress(bare);
    eq(PAGES.designShell(bare, false), bare, "with the switch off the page is the page");
    eq([html.split('<canvas class="fx-ground" id="fxGround" aria-hidden="true" data-src="').length, html.split('<canvas class="fx-eave" id="fxEave" aria-hidden="true"></canvas>').length, html.split(`<script src="${CLIENT}?v=`).length], [2, 2, 2], "the design shell adds one ground canvas, one eave canvas and one deferred client");
    ok(/<body class="flows-body[^>]*>\n<canvas class="fx-ground" id="fxGround"[^>]*><\/canvas>\n<canvas class="fx-eave" id="fxEave"/.test(html), "the two canvases are the first children of the body, the ground first");
    ok(/<script src="\/assets\/js\/flows-glass\.js\?v=\d+" defer><\/script>\n<\/body>/.test(html), "and the client is the last, deferred");
    eq([html.split('\n<canvas class="fx-yard" id="fxYard" aria-hidden="true" hidden></canvas>\n').length, /<canvas class="fx-eave" id="fxEave" aria-hidden="true"><\/canvas>\n<canvas class="fx-yard" id="fxYard"/.test(html)], [2, true], "AN OPEN PAGE, the sign-in page here, gets a third canvas after the eave's: the yard");
    eq([dress(HOME()).includes("fxYard"), dress(BOARD()).includes("fxYard"), dress(String(PAGES.aboutPage())).includes("fxYard"), dress(String(PAGES.notFoundPage())).split("fxYard").length, dress(String(PAGES.loginPage({ error: "No." }))).split("fxYard").length], [false, false, false, 2, 2], "a page whose panes cover the ground, or whose text scrolls over it, gets none; the not-found page and a refused sign-in do");
    const snowy = dress(bare, true);
    ok(/<body class="flows-body[^>]*>\n<canvas class="fx-snow" id="fxSnow"[^>]*><\/canvas>\n<canvas class="fx-ground" id="fxGround"/.test(snowy) && /flows-glass\.js\?v=\d+" defer><\/script>\n<script src="\/assets\/js\/flows-snow\.js\?v=\d+" defer><\/script>\n<\/body>/.test(snowy), "the winter scene's canvas and boot still come first and last");
    const w = await open(browser, html, "/flows/login/");
    const c = await w.page.evaluate(() => {
      const el = document.getElementById("fxGround"), s = getComputedStyle(el), r = el.getBoundingClientRect(), ev = document.getElementById("fxEave"), es = getComputedStyle(ev), er = ev.getBoundingClientRect();
      return { position: s.position, z: s.zIndex, events: s.pointerEvents, opacity: s.opacity, box: [r.left, r.top, r.width, r.height], hit: document.elementFromPoint(5, 400) === el, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, src: el.dataset.src, script: document.querySelector('script[src*="flows-glass.js"]').getAttribute("src"), before: getComputedStyle(document.body, "::before").zIndex, eave: [es.position, es.zIndex, es.pointerEvents, es.opacity, [er.left, er.top, er.width, er.height], document.elementFromPoint(5, 5) === ev, document.body.dataset.eave || ""] };
    });
    eq([c.position, c.z, c.events, c.opacity, c.box, c.hit, c.before], ["fixed", "-2", "none", "1", [0, 0, 1440, 820], false, "-3"], "the canvas is fixed behind the page, over the first paint, takes no pointer and covers the viewport");
    eq(c.eave, ["fixed", "-1", "none", "0", [0, 0, 1440, FIELD.garland.band], false, ""], `the eave's canvas is fixed over the top ${FIELD.garland.band} px of the ground, still behind the page, takes no pointer, and is not shown without the winter scene`);
    const yd = await w.page.evaluate(() => { const el = document.getElementById("fxYard"), s = getComputedStyle(el), r = el.getBoundingClientRect(); return [s.position, s.zIndex, s.pointerEvents, s.opacity, [r.left, r.top, r.width, r.height], document.elementFromPoint(700, 800) === el, el.hidden]; });
    eq(yd, ["fixed", "-1", "none", "0", [0, 820 - FIELD.yard.band, 1440, FIELD.yard.band], false, false], `and the yard's over the bottom ${FIELD.yard.band} px, the same way: the client has found room for it under the card and taken its hidden attribute away`);
    eq([c.sw, c.sh], [1440, 820], "and the document is no larger with it");
    eq(c.src, c.script, "the worker is started from the same versioned file the page loaded");
    eq(w.asked.filter((a) => a === CLIENT).length, 2, "the client is asked for twice: once as the page's script and once as its worker");
    const s = await stats(w.page);
    eq([s.cols, s.rows, s.lit, s.running, s.eave, s.yard, s.hangs], [1440, 820, false, false, null, null, 0], "one canvas pixel a CSS pixel; without the winter scene no garland and no yard are built, no bulb is lit and nothing ticks");
    eq(w.errors, [], "no page error");
    const root = await w.page.evaluate(() => { const s = getComputedStyle(document.documentElement); return ["--aur-1", "--aur-2", "--aur-3"].map((n) => s.getPropertyValue(n).trim()); });
    eq(root, O.FIELD.emitters.map((e) => `rgba(${e.rgb.join(", ")}, ${e.power})`), "THE ORB'S ENVIRONMENT TOKENS ARE THE FIELD'S EMITTERS on a designed page");
    console.log(`  the ground on the sign-in page: first frame ${s.drawMs.toFixed(0)} ms in the worker, ${s.stars} stars`);
    await w.ctx.close();
  }

  if (on("field")) {
    for (const viewport of [DESK, PHONE, { width: 1024, height: 768 }]) {
      const w = await open(browser, dress(LOGIN()), "/flows/login/", { viewport });
      const r = await judgeBare(w);
      eq(r.faults, [], `THE GROUND AT ${viewport.width}x${viewport.height}: along three scan lines every pixel is within two code values of the field computed from the table, no two neighbours are two code values apart, the mean of every run of 32 pixels follows the field within a quarter of a code value, and the whole frame is the leaf's frame`);
      ok(r.all.worst <= 1 && r.all.differ <= r.all.of * 1e-4, `the ${r.all.of} values of the frame are the leaf's own (${r.all.differ} differ; another build of the engine may round a power or an exponential one unit in the last place apart, which can move a pixel that sits on its dither threshold by one code)`);
      console.log(`  ${viewport.width}x${viewport.height}: farthest pixel of three scan lines ${r.s.away.toFixed(2)} code values from the exact field, run means within ${r.s.mean.toFixed(3)}`);
      await w.ctx.close();
    }
  }

  if (on("lights")) {
    for (const [viewport, dsf] of [[DESK, 1], [PHONE, 1], [DESK, 2], [PHONE, 3]]) {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { viewport, dsf });
      await hung(w.page);
      let s = await stats(w.page);
      eq([s.lit, s.running, [...s.eave], [...s.yard], s.hangs], [true, true, [viewport.width * dsf, FIELD.garland.band * dsf], [viewport.width * dsf, FIELD.yard.band * dsf, viewport.height - FIELD.yard.band], 1], `${viewport.width} px at ${dsf}: WITH THE WINTER SCENE ON THE GARLAND IS HUNG AND THE YARD PLANTED, each on the device's own grid, and the worker ticks`);
      eq(await w.page.evaluate(() => getComputedStyle(document.getElementById("fxYard")).opacity), "1", "the page shows the yard with the garland");
      eq(await w.page.evaluate(() => getComputedStyle(document.getElementById("fxEave")).opacity), "1", "and the page shows it");
      const before = s.ticks;
      await w.page.waitForTimeout(1200);
      s = await stats(w.page);
      ok(s.ticks > before + 3 && s.ticks < before + 24, `it ticks at most twelve times a second (${s.ticks - before} in 1.2 s)`);
      console.log(`  ${viewport.width}x${viewport.height} at ${dsf}: ${s.items} needles, mounds and bulbs, ${s.bulbs} of them bulbs; the garland took ${s.hangMs.toFixed(0)} ms to hang in the worker and a tick costs ${s.tickMs.toFixed(2)} ms on average`);
      await still(w.page);
      await freeze(w.page, 3.3, { lit: true });
      await lone(w.page);
      const image = await shot(w.page), eave = leafEave(viewport.width, viewport.height, dsf, 3.3, false), yard = leafYard(viewport.width, viewport.height, dsf, 3.3, false);
      if (dsf === 1) {
        const all = compare(image, lidded(leafFrame(viewport.width, viewport.height), eave, yard));
        ok(all.worst <= 1 && all.differ <= all.of * 1e-4, `${viewport.width}: A FROZEN INSTANT OF THE LIT PAGE IS THE LEAF'S: the sky and its stars, over the top band the fir, its snow and its bulbs, and over the bottom band the firs on their bank (${all.differ} of ${all.of} values differ, by ${all.worst})`);
      } else {
        const band = top(image, eave), base = foot(image, yard);
        ok(band.worst <= 1 && band.differ >= 0 && band.differ <= band.of * 1e-4, `${viewport.width} px at ${dsf} device pixels a pixel: THE BAND IS DRAWN ON THE DEVICE'S OWN GRID and is the leaf's band there, needle for needle (${band.differ} of ${band.of} values differ, by ${band.worst})`);
        ok(base.worst <= 1 && base.differ >= 0 && base.differ <= base.of * 1e-4, `and so is the yard (${base.differ} of ${base.of} values differ, by ${base.worst})`);
      }
      const lamps = yard.scene.bulbs.filter((b) => b.x > 8 && b.x < viewport.width - 8), ky = yard.cols / viewport.width, y0 = image.height - yard.rows;
      const glowing = lamps.filter((b) => {
        let most = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const at = ((y0 + Math.floor(b.y * ky) + dy) * image.width + Math.floor(b.x * ky) + dx) * 4; most = Math.max(most, image.rgba[at] + image.rgba[at + 1] + image.rgba[at + 2]); }
        return most > 200;
      });
      ok(lamps.length > 0 && glowing.length >= lamps.length * 0.8, `${glowing.length} of the ${lamps.length} bulbs on the lit fir show through its boughs`);
      const inside = eave.scene.bulbs.filter((b) => b.x > 12 && b.x < viewport.width - 12), k = eave.cols / viewport.width;
      const bright = inside.filter((b) => {
        let most = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const at = ((Math.floor(b.y * k) + dy) * image.width + Math.floor(b.x * k) + dx) * 4; most = Math.max(most, image.rgba[at] + image.rgba[at + 1] + image.rgba[at + 2]); }
        const far = (Math.floor((FIELD.garland.band + 4) * k) * image.width + Math.floor(b.x * k)) * 4;
        return most > image.rgba[far] + image.rgba[far + 1] + image.rgba[far + 2] + 150;
      });
      eq(bright.length, inside.length, `every one of the ${inside.length} bulbs that hang inside the viewport shows through the fir, far brighter than the sky under the band`);
      await w.ctx.close();
    }
    const w = await open(browser, dress(HOME(), true), "/flows/");
    await hung(w.page);
    let s = await stats(w.page);
    await w.page.click("#fxSnowB");
    for (let i = 0; i < 60 && !(s && !s.lit && !s.running); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
    eq([s.lit, s.running, await w.page.evaluate(() => [document.body.dataset.eave, getComputedStyle(document.getElementById("fxEave")).opacity])], [false, false, ["off", "0"]], "THE SNOW SWITCH TAKES THE GARLAND DOWN WITH THE SNOW, and the worker sleeps");
    await w.page.click("#fxSnowB");
    await hung(w.page);
    s = await stats(w.page);
    eq([s.lit, s.running, s.hangs, s.yard], [true, true, 1, null], "and puts it up again without building it a second time; Home, whose panes cover the ground, has no yard");
    await w.page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await w.page.waitForTimeout(300);
    s = await stats(w.page);
    eq([s.running, s.paused], [false, true], "a hidden tab stops the ticks");
    await w.page.setViewportSize({ width: 1100, height: 700 });
    for (let i = 0; i < 40 && !(s && s.cols === 1100 && s.eave && s.eave[0] === 1100); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
    eq([s.cols, s.rows, [...s.eave]], [1100, 700, [1100, FIELD.garland.band]], "a resized window is drawn again at its new size, ground and garland");
    await w.ctx.close();
    {
      const band = FIELD.yard.band, room = FIELD.yard.room;
      const y = await open(browser, dress(LOGIN(), true), "/flows/login/", { viewport: { width: 1280, height: 900 } });
      await hung(y.page);
      const at = await y.page.evaluate(() => { const r = document.querySelector(".flows-auth__card").getBoundingClientRect(); return [r.height, r.bottom]; }), card = at[0], least = Math.ceil(card + 2 * (band + room + at[1] - (900 + card) / 2));
      let st = await stats(y.page);
      eq([...st.yard], [1280, band, 900 - band], "a tall window has its yard");
      await y.page.setViewportSize({ width: 1280, height: least - 6 });
      for (let i = 0; i < 40 && !(st && st.rows === least - 6); i++) { await y.page.waitForTimeout(100); st = await stats(y.page); }
      eq([st.yard, await y.page.evaluate(() => [document.getElementById("fxYard").hidden, getComputedStyle(document.getElementById("fxYard")).display])], [null, [true, "none"]], `THE YARD NEEDS ROOM: in a window ${least - 6} px tall the sign-in card (${card} px, centred under the top bar) would come within ${room} px of the band, so the client hides the canvas and the worker plants nothing`);
      await y.page.setViewportSize({ width: 1280, height: least + 6 });
      for (let i = 0; i < 40 && !(st && st.yard); i++) { await y.page.waitForTimeout(100); st = await stats(y.page); }
      const box = await y.page.evaluate(() => { const c = document.querySelector(".flows-auth__card").getBoundingClientRect(), b = document.getElementById("fxYard").getBoundingClientRect(); return [c.bottom, b.top, document.getElementById("fxYard").hidden]; });
      ok(st.yard && st.yard[2] === least + 6 - band && box[2] === false && box[0] + room <= box[1], `twelve pixels taller it has room again (the card ends at ${box[0]}, the band begins at ${box[1]})`);
      await y.ctx.close();
      for (const viewport of [{ width: 390, height: 700 }, { width: 320, height: 700 }, { width: 390, height: 844 }, { width: 1280, height: 720 }]) {
        const r = await open(browser, dress(String(PAGES.loginPage({ error: "Those credentials were not recognised." })), true), "/flows/login/", { viewport });
        await hung(r.page);
        const g = await r.page.evaluate(() => { const c = document.querySelector(".flows-auth__card").getBoundingClientRect(), el = document.getElementById("fxYard"), was = el.hidden; el.hidden = false; const b = el.getBoundingClientRect(); el.hidden = was; return [c.bottom, b.top, was]; });
        const fits = g[0] + room <= g[1], sy = (await stats(r.page)).yard;
        eq([g[2], sy === null], [!fits, !fits], `a refused sign-in, whose card is taller, at ${viewport.width}x${viewport.height}: the card ends at ${g[0].toFixed(0)} and the band would begin at ${g[1]}, so the yard is ${fits ? "planted" : "left out"}`);
        await r.ctx.close();
      }
    }
  }

  if (on("still")) {
    const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { reduced: true });
    await hung(w.page);
    const s = await stats(w.page);
    eq([s.lit, s.running, s.still, s.ticks], [true, false, true, 0], "UNDER REDUCED MOTION THE LIGHTS ARE ON AND STILL: no tick has ever run");
    await lone(w.page);
    const a = await shot(w.page);
    await w.page.waitForTimeout(900);
    const b = await shot(w.page);
    eq(Buffer.compare(a.rgba, b.rgba), 0, "two frames 0.9 s apart are the same picture");
    const all = compare(a, lidded(leafFrame(1440, 820), leafEave(1440, 820, 1, 0, true), leafYard(1440, 820, 1, 0, true)));
    ok(all.worst <= 1 && all.differ <= all.of * 1e-4, `and it is the leaf's frame with every bulb at full (${all.differ} of ${all.of} values differ)`);
    await w.ctx.close();
  }

  if (on("modes")) {
    for (const [name, opts] of [["reduced transparency", { opaque: true }], ["increased contrast", { contrast: true }], ["forced colours", { forced: true }]]) {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { ...opts, wait: false });
      await w.page.waitForTimeout(1500);
      const c = await w.page.evaluate(() => ({ display: getComputedStyle(document.getElementById("fxGround")).display, eave: getComputedStyle(document.getElementById("fxEave")).display + "/" + getComputedStyle(document.getElementById("fxYard")).display, on: document.body.dataset.eave === "on", ground: document.body.dataset.ground || "", back: getComputedStyle(document.body, "::before").backgroundImage, aur: getComputedStyle(document.documentElement).getPropertyValue("--aur-1").trim(), field: getComputedStyle(document.body).getPropertyValue("--gl-field").trim() }));
      eq([c.display, c.eave, c.on, c.ground === "on", c.back, c.field], ["none", "none/none", false, false, "none", ""], `${name}: all three canvases are gone, the ground is the flat base and the field's table is not even handed out`);
      eq(w.asked.filter((a) => a === CLIENT).length, 1, `${name}: no worker is started`);
      if (name !== "forced colours") eq(c.aur, "transparent", `${name}: the orb's environment is transparent again`);
      await w.ctx.close();
    }
  }

  if (on("first")) {
    for (const viewport of [DESK, PHONE]) {
      const w = await open(browser, dress(LOGIN()), "/flows/login/", { viewport });
      await w.page.addStyleTag({ content: "body > * { visibility: hidden !important; } #fxGround { display: none !important; }" });
      const image = await shot(w.page);
      let worst = 0;
      for (let n = 0; n < 3000; n++) {
        const i = Math.floor(O.hash(n * 2 + 5) * viewport.width), j = Math.floor(O.hash(n * 2 + 6) * viewport.height), lin = O.sky((i + 0.5) / viewport.width, (j + 0.5) / viewport.height, FIELD);
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(image.rgba[(j * viewport.width + i) * 4 + c] - 255 * O.encode(lin[c])));
      }
      ok(worst <= 3.5, `${viewport.width}x${viewport.height}: THE FIRST PAINT, the stylesheet's own gradients with no script, is the sky of the field within ${worst.toFixed(2)} code values at 3,000 points (the fit is within 1.2; the rest is an engine rounding each layer to whole codes), so the drawn field takes its place without a visible step`);
      await w.ctx.close();
    }
  }

  if (on("stale-alert")) {
    const WRONG = "Those credentials were not recognised.";
    const NAMED = () => String(PAGES.loginPage({ error: WRONG, name: "Testy Mcfakerson" }));
    const probe = async (html) => {
      const w = await open(browser, dress(html), "/flows/login/");
      const out = { supported: await w.page.evaluate(() => CSS.supports("selector(:user-invalid)")) };
      const shown = () => w.page.evaluate(() => { const a = document.querySelector(".flows-alert"); return a ? a.offsetHeight > 0 && getComputedStyle(a).display !== "none" : null; });
      out.load = await shown();
      out.focus = await w.page.evaluate(() => document.activeElement && document.activeElement.id);
      out.name = await w.page.inputValue("#u");
      const before = w.page.url();
      await w.page.click(".flows-submit");
      await w.page.waitForTimeout(150);
      out.blocked = w.page.url() === before;
      out.afterSubmit = await shown();
      await w.page.reload({ waitUntil: "load" });
      await w.page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 15000 });
      await w.page.fill("#p", "x");
      await w.page.keyboard.press("Tab");
      await w.page.waitForTimeout(100);
      out.afterTab = await shown();
      await w.ctx.close();
      return out;
    };
    const faults = (o) => {
      const f = [];
      if (o.load !== true) f.push("the alert is not on screen at load");
      if (o.focus !== "p") f.push("focus is not on the password: " + o.focus);
      if (o.name !== "Testy Mcfakerson") f.push("the name is not kept: " + o.name);
      if (!o.blocked) f.push("a blocked submit navigated");
      if (o.supported && o.afterSubmit !== false) f.push("the stale alert stays after a blocked submit");
      if (o.supported && o.afterTab !== false) f.push("the stale alert stays after the reader edits a field");
      return f;
    };
    const good = await probe(NAMED());
    eq(faults(good), [], `A REFUSED SIGN-IN SHOWS ITS ALERT AT LOAD AND CLEARS IT ONCE THE READER ACTS${good.supported ? "" : " (this engine lacks :user-invalid, so the clearing checks are skipped)"}: ${JSON.stringify(good)}`);
    ok(good.supported, "the engine under test knows :user-invalid, so the clearing was really checked");
    const kept = await probe(String(PAGES.loginPage({ error: WRONG })));
    ok(kept.load === true && kept.afterSubmit === true && kept.afterTab === true, `the throttle refusal, which echoes no name, keeps its alert after a blocked submit and an edit: ${JSON.stringify(kept)}`);
    for (const [title, from, to] of [
      ["the rule matches every input, so the alert never shows", ":has(:user-invalid,:user-valid)", ":has(input)"],
      ["the rule names a class the alert does not have", ".flows-alert{display:none}", ".flows-error{display:none}"],
      ["the rule is never reached", "@supports selector(:user-invalid)", "@supports selector(:user-nonsense)"],
    ]) {
      const html = NAMED();
      assert.equal(html.split(from).length - 1, 1, "the planted anchor occurs once: " + from);
      ok(faults(await probe(html.replace(from, to))).length > 0, "PLANTED WRONG BUILD FAILS: " + title);
    }
  }

  if (on("contrast")) {
    const REFUSED = () => PAGES.loginPage({ error: "Those credentials were not recognised." }), LOST = () => PAGES.notFoundPage(), LAPTOP = { width: 1280, height: 720 }, LEAST = { width: 390, height: 740 };
    for (const [name, make, url, sizes] of [["Home", HOME, "/flows/", [DESK, PHONE]], ["the bullish board", BOARD, "/flows/long/", [DESK, PHONE]], ["the ticker", TICKER, "/flows/ticker/?t=SYX101", [DESK, PHONE]], ["the sign-in page", LOGIN, "/flows/login/", [DESK, PHONE, LAPTOP, LEAST]], ["a refused sign-in", REFUSED, "/flows/login/", [LAPTOP, LEAST]], ["the not-found page", LOST, "/flows/zzz/", [DESK, PHONE]]]) for (const viewport of sizes) {
      const w = await open(browser, dress(make(), true), url, { viewport });
      await hung(w.page);
      await still(w.page);
      await freeze(w.page, 0, { lit: true, full: true });
      await w.page.waitForTimeout(200);
      const bad = low(await measureText(w.page, { scrollSteps: 0 }));
      eq(bad.slice(0, 4), [], `${name} at ${viewport.width}x${viewport.height} under the garland${/sign-in|not-found/.test(name) ? " and over the yard" : ""} with every bulb at full: all text keeps 4.5:1 over its own pixels, the top bar's controls among them`);
      await w.ctx.close();
    }
  }

  if (on("planted")) {
    const bare = async (patch, opts = {}) => {
      const w = await open(browser, dress(LOGIN()), "/flows/login/", { patch, wait: false, ...opts });
      await w.page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 6000 }).catch(() => null);
      if (await w.page.evaluate(() => document.body.dataset.ground !== "on")) { await w.ctx.close(); return ["the ground never came on"]; }
      await w.page.waitForTimeout(400);
      const s = await stats(w.page);
      const early = s.lit || s.running || s.eave || (await w.page.evaluate(() => document.body.dataset.eave === "on")) ? ["a garland is hung although the page has no winter scene"] : [];
      const r = await judgeBare(w);
      await w.ctx.close();
      return early.concat(Array.isArray(r) ? r : r.faults);
    };
    const plants = [
      ["THE SAME FIELD COMPOSITED IN sRGB", () => bare({ [CLIENT]: SRGB })],
      ["a frame with no dither", () => bare({ [CLIENT]: [["(dither ? threshold(i + 5 * c, j + 3 * c) : 0.5)", "0.5"]] })],
      ["a field drawn at half size and stretched", () => bare({ [CLIENT]: [["return { cols: Math.max(1, Math.round(w * k)), rows: Math.max(1, Math.round(h * k)) };", "return { cols: Math.max(1, Math.round(w * k / 2)), rows: Math.max(1, Math.round(h * k / 2)) };"]] })],
      ["a pool that falls off as a plain inverse square", () => bare({ [CLIENT]: [["const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));", "const lamp = (q) => 1 / (1 + q);"]] })],
      ["lights without the winter scene", () => bare({ [CLIENT]: [['const snowy = () => body.dataset.snow === "on";', "const snowy = () => true;"]] })],
      ["a client that reads no table", () => bare({ [CLIENT]: [['getPropertyValue("--gl-field")', 'getPropertyValue("--gl-none")']] })],
      ["a table with one emitter moved", () => bare({ [GLASS]: [[`${B.GLASS_FIELD}: ${B.fieldCss()};`, `${B.GLASS_FIELD}: ${B.fieldCss({ ...O.FIELD, emitters: O.FIELD.emitters.map((e, i) => (i ? e : { ...e, x: 0.4 })) })};`]] })],
    ];
    for (const [name, run] of plants) {
      const faults = await run();
      if (process.env.GROUND_SHOW) console.log(`  ${name} -> ${faults.slice(0, 2).join(" | ")}`);
      ok(faults.length > 0, `PLANTED WRONG BUILD FAILS: ${name}`);
    }
    {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { reduced: true, patch: { [CLIENT]: [["still: STILL.matches", "still: false", 2]] } });
      await hung(w.page);
      await w.page.waitForTimeout(1500);
      const s = await stats(w.page);
      ok(s.running || s.ticks > 0, "PLANTED WRONG BUILD FAILS: a twinkle under reduced motion is seen ticking");
      await w.ctx.close();
    }
    {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { patch: { [CLIENT]: [["hidden: document.hidden || none()", "hidden: false"]] } });
      await hung(w.page);
      await w.page.waitForTimeout(500);
      await w.page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
      await w.page.waitForTimeout(300);
      ok((await stats(w.page)).running, "PLANTED WRONG BUILD FAILS: a hidden tab that keeps ticking is seen");
      await w.ctx.close();
    }
    {
      const deaf = { [CLIENT]: [['["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"]', '["(prefers-contrast: more)", "(forced-colors: active)"]']] };
      const kept = { [GLASS]: [[`${B.GLASS_FIELD}: initial;`, "--gl-kept: initial;"]] };
      const shown = { [SHEET]: [['  .flows-body[data-design="2"] > .fx-ground { display: none; }', '  .flows-body[data-design="2"] > .fx-none { display: none; }', 2]] };
      const workers = async (patch) => {
        const w = await open(browser, dress(LOGIN()), "/flows/login/", { opaque: true, wait: false, patch });
        await w.page.waitForTimeout(1500);
        const n = w.asked.filter((a) => a === CLIENT).length - 1;
        await w.ctx.close();
        return n;
      };
      eq([await workers({ ...deaf, ...kept }), await workers({ ...deaf, ...shown }), await workers({ ...kept, ...shown })], [0, 0, 0], "under reduced transparency three guards stand, and any one of them alone keeps the worker away: the canvas has no box, the sheet hands out no table, and the client asks the preference itself");
      eq(await workers({ ...deaf, ...kept, ...shown }), 1, "PLANTED WRONG BUILD FAILS: with all three removed a worker starts under reduced transparency");
    }
    {
      const w = await open(browser, dress(LOGIN()), "/flows/login/", { patch: { [SHEET]: [["  z-index: -2;\n  width: 100%;\n  height: 100%;\n  height: 100lvh;", "  z-index: 2;\n  width: 100%;\n  height: 100%;\n  height: 100lvh;"]] } });
      ok(await w.page.evaluate(() => getComputedStyle(document.getElementById("fxGround")).zIndex !== "-2"), "PLANTED WRONG BUILD FAILS: a ground canvas above the page is seen");
      await w.ctx.close();
    }
    {
      const moved = B.groundCss({ ...O.FIELD, emitters: O.FIELD.emitters.map((e, i) => (i ? e : { ...e, power: 0.6 })) });
      const w = await open(browser, dress(LOGIN()), "/flows/login/", { patch: { [GLASS]: [[`${B.GLASS_GROUND}: ${B.groundCss()};`, `${B.GLASS_GROUND}: ${moved};`]] } });
      await w.page.addStyleTag({ content: "body > * { visibility: hidden !important; } #fxGround { display: none !important; }" });
      const image = await shot(w.page);
      let worst = 0;
      for (let n = 0; n < 3000; n++) {
        const i = Math.floor(O.hash(n * 2 + 5) * 1440), j = Math.floor(O.hash(n * 2 + 6) * 820), lin = O.sky((i + 0.5) / 1440, (j + 0.5) / 820, FIELD);
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(image.rgba[(j * 1440 + i) * 4 + c] - 255 * O.encode(lin[c])));
      }
      ok(worst > 3.5, `PLANTED WRONG BUILD FAILS: a first paint cut from another table is ${worst.toFixed(1)} code values from the sky`);
      await w.ctx.close();
    }
    {
      const g = O.FIELD.garland, lower = { ...O.FIELD, garland: { ...g, top: g.top + 20, fir: { ...g.fir, low: g.fir.low + 20 }, bulb: { ...g.bulb, floor: g.bulb.floor + 20 } } };
      const w = await open(browser, dress(HOME(), true), "/flows/", { patch: { [GLASS]: [[`${B.GLASS_FIELD}: ${B.fieldCss()};`, `${B.GLASS_FIELD}: ${B.fieldCss(lower)};`]] } });
      await hung(w.page);
      await still(w.page);
      await freeze(w.page, 0, { lit: true, full: true });
      await w.page.waitForTimeout(200);
      ok(low(await measureText(w.page, { scrollSteps: 0 })).length > 0, "PLANTED WRONG BUILD FAILS: a garland hung 20 px lower, behind the top bar's controls, costs their text its contrast");
      await w.ctx.close();
    }
    {
      const lit = async (patch, dsf = 1) => {
        const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { patch, dsf });
        await hung(w.page);
        await still(w.page);
        await freeze(w.page, 3.3, { lit: true });
        await lone(w.page);
        const image = await shot(w.page), band = top(image, leafEave(1440, 820, dsf, 3.3, false));
        await w.ctx.close();
        return band.worst > 1 || band.differ < 0 || band.differ > band.of * 1e-4;
      };
      ok(!(await lit(null, 2)), "the page's own band passes the judge the planted bands are held to");
      ok(await lit({ [CLIENT]: [["const lf = lamp(d2 / near) * (1 - d2 / far) * (1 - d2 / far);", "const lf = 0;"]] }), "PLANTED WRONG BUILD FAILS: a fir that takes no light from its bulbs is not the leaf's band");
      ok(await lit({ [CLIENT]: [["to[((q.y0 + j) * cols + q.x0) * 3 + i] += by * q.k[j * q.across * 3 + i];", "{ const at = ((q.y0 + j) * cols + q.x0) * 3 + i; to[at] = decode(encode(to[at]) + encode(by * q.k[j * q.across * 3 + i])); }"]] }), "PLANTED WRONG BUILD FAILS: A BULB'S LIGHT ADDED TO THE BAND IN ENCODED VALUES is not the leaf's band");
      ok(await lit({ [CLIENT]: [["dpr: window.devicePixelRatio || 1, yard: plot() });", "dpr: 1, yard: plot() });"]] }, 2), "PLANTED WRONG BUILD FAILS: a band drawn at one canvas pixel a CSS pixel and stretched over a dense display is not the leaf's band on the device's grid");
    }
    {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { viewport: { width: 1280, height: 600 }, patch: { [CLIENT]: [["(!card || card.getBoundingClientRect().bottom + room <= at.top)", "true"]] } });
      await hung(w.page);
      const g = await w.page.evaluate(() => { const c = document.querySelector(".flows-auth__card").getBoundingClientRect(), el = document.getElementById("fxYard"), b = el.getBoundingClientRect(); return [c.bottom, b.top, el.hidden, getComputedStyle(el).opacity]; });
      ok((await stats(w.page)).yard !== null && g[2] === false && g[3] === "1" && g[1] < g[0], `PLANTED WRONG BUILD FAILS: a client that plants the yard without asking where the card ends puts firs and snow behind the sign-in card in a short window (the band begins at ${g[1]}, the card ends at ${g[0].toFixed(0)})`);
      await w.ctx.close();
    }
    {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { patch: { [SHEET]: [["  z-index: -1;\n  width: 100%;\n  height: var(--gl-eave);", "  z-index: 3;\n  width: 100%;\n  height: var(--gl-eave);"]] } });
      ok(await w.page.evaluate(() => getComputedStyle(document.getElementById("fxEave")).zIndex !== "-1"), "PLANTED WRONG BUILD FAILS: an eave above the page is seen");
      await w.ctx.close();
    }
    {
      const w = await open(browser, dress(HOME(), true), "/flows/", { patch: { [CLIENT]: [['    if (!snowy() || none()) body.dataset.eave = "off";\n', ""]] } });
      await hung(w.page);
      await w.page.click("#fxSnowB");
      await w.page.waitForFunction(() => document.body.dataset.snow === "off", null, { timeout: 8000 });
      await w.page.waitForTimeout(300);
      ok(await w.page.evaluate(() => getComputedStyle(document.getElementById("fxEave")).opacity !== "0"), "PLANTED WRONG BUILD FAILS: a garland left up after the snow is switched off is seen");
      await w.ctx.close();
    }
  }
} finally {
  await browser.close();
}

if (on("engines")) {
  let engines = {};
  try { engines = await import("playwright"); } catch { engines = {}; }
  for (const name of ["webkit", "firefox"]) {
    let other = null;
    try { other = engines[name] ? await engines[name].launch() : null; } catch { other = null; }
    if (!other) {
      ok(!WANT.includes(name), `${name} was asked for with GROUND_ENGINES and could not be launched`);
      console.log(`  ${name}: not installed here, so the ground was not drawn in it`);
      continue;
    }
    try {
      const w = await open(other, dress(LOGIN()), "/flows/login/", { wait: false });
      await w.page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 15000 });
      await freeze(w.page, 0);
      await lone(w.page);
      const image = await shot(w.page), frame = leafFrame(1440, 820), all = compare(image, frame);
      ok(all.worst <= 1 && all.differ < all.of * 0.01, `${name}: THE GROUND IS DRAWN IN A WORKER THERE TOO, and is the leaf's frame within one code value (${all.differ} of ${all.of} values differ: another engine's own exponentials and powers)`);
      await freeze(w.page, 2.2, { lit: true });
      await w.page.addStyleTag({ content: "#fxEave { opacity: 1 !important; }" });
      await w.page.addStyleTag({ content: "#fxYard { opacity: 1 !important; }" });
      const lit = compare(await shot(w.page), lidded(frame, leafEave(1440, 820, 1, 2.2, false), leafYard(1440, 820, 1, 2.2, false)));
      ok(lit.worst <= 1 && lit.differ < lit.of * 0.01, `${name}: and so are the garland and the yard, within one code value (${lit.differ} of ${lit.of} values differ)`);
      await w.ctx.close();
    } finally {
      await other.close();
    }
  }
}

console.log(`flows-ground-render: ${checks} assertions passed in ${((Date.now() - started) / 1000).toFixed(1)} s`);
