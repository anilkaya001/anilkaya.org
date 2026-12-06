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
const HOME = () => PAGES.overviewPage({ username: "anilkaya", net: true });
const BOARD = () => PAGES.sidePage({ username: "anilkaya", side: "long" });
const TICKER = () => PAGES.tickerPage({ username: "anilkaya" });
const dress = (html, snow = false) => PAGES.snowShell(PAGES.designShell(String(html), true), snow);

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
const freeze = (page, at, gain) => answer(page, { t: "freeze", at, gain }, "ground:drawn");
const lone = (page) => page.addStyleTag({ content: "body > :not(#fxGround) { visibility: hidden !important; } body > .fx-cap, body > .fx-snow { display: none !important; }" });
const paint = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function shot(page) {
  await paint(page);
  return B.decodePng(await page.screenshot({ type: "png" }));
}

function leafFrame(w, h, t, gain, field = FIELD) {
  const { cols, rows } = O.gridOf(w, h, field), scene = O.layout(cols, rows, w, h, field), px = new Uint8ClampedArray(cols * rows * 4);
  O.painter(scene, field).frame(px, t, gain, true);
  return { scene, px, cols, rows };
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

function scan(image, frame, t, gain, lines) {
  const { scene } = frame, w = frame.cols;
  const starred = new Set();
  for (const s of scene.stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) starred.add((s.y + dy) * w + s.x + dx);
  let away = 0, steps = 0, mean = 0, seen = 0;
  for (const j of lines) {
    for (let i = 0; i < w; i++) {
      const lin = O.radiance(scene, i, j, t, gain, FIELD);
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
        want += 255 * O.encode(O.radiance(scene, i, j, t, gain, FIELD)[c]);
        n++;
      }
      if (n) mean = Math.max(mean, Math.abs(got - want) / n);
    }
  }
  return { away, steps, mean, seen };
}

const LINES = (h) => [Math.round(h * 0.06), Math.round(h * 0.5), Math.round(h * 0.94)];
const SRGB = [["            r += f * e.c[0];\n            gr += f * e.c[1];\n            b += f * e.c[2];", "            r = decode(encode(r) + encode(f * e.c[0]));\n            gr = decode(encode(gr) + encode(f * e.c[1]));\n            b = decode(encode(b) + encode(f * e.c[2]));"]];

async function judgeBare(world, { t = 0, gain = 0 } = {}) {
  const { page, viewport } = world, faults = [];
  await freeze(page, t, gain);
  await lone(page);
  const image = await shot(page), frame = leafFrame(viewport.width, viewport.height, t, gain);
  if (image.width !== frame.cols || image.height !== frame.rows) return [`the screenshot is ${image.width}x${image.height}, the leaf's canvas ${frame.cols}x${frame.rows}`];
  const s = scan(image, frame, t, gain, LINES(viewport.height));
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
    eq([html.split('<canvas class="fx-ground" id="fxGround" aria-hidden="true" data-src="').length, html.split(`<script src="${CLIENT}?v=`).length], [2, 2], "the design shell adds one ground canvas and one deferred client");
    ok(/<body class="flows-body[^>]*>\n<canvas class="fx-ground" id="fxGround"/.test(html), "the canvas is the first child of the body");
    ok(/<script src="\/assets\/js\/flows-glass\.js\?v=\d+" defer><\/script>\n<\/body>/.test(html), "and the client is the last, deferred");
    const snowy = dress(bare, true);
    ok(/<body class="flows-body[^>]*>\n<canvas class="fx-snow" id="fxSnow"[^>]*><\/canvas>\n<canvas class="fx-ground" id="fxGround"/.test(snowy) && /flows-glass\.js\?v=\d+" defer><\/script>\n<script src="\/assets\/js\/flows-snow\.js\?v=\d+" defer><\/script>\n<\/body>/.test(snowy), "the winter scene's canvas and boot still come first and last");
    const w = await open(browser, html, "/flows/login/");
    const c = await w.page.evaluate(() => {
      const el = document.getElementById("fxGround"), s = getComputedStyle(el), r = el.getBoundingClientRect();
      return { position: s.position, z: s.zIndex, events: s.pointerEvents, opacity: s.opacity, box: [r.left, r.top, r.width, r.height], hit: document.elementFromPoint(5, 400) === el, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, src: el.dataset.src, script: document.querySelector('script[src*="flows-glass.js"]').getAttribute("src"), before: getComputedStyle(document.body, "::before").zIndex };
    });
    eq([c.position, c.z, c.events, c.opacity, c.box, c.hit, c.before], ["fixed", "-2", "none", "1", [0, 0, 1440, 820], false, "-3"], "the canvas is fixed behind the page, over the first paint, takes no pointer and covers the viewport");
    eq([c.sw, c.sh], [1440, 820], "and the document is no larger with it");
    eq(c.src, c.script, "the worker is started from the same versioned file the page loaded");
    eq(w.asked.filter((a) => a === CLIENT).length, 2, "the client is asked for twice: once as the page's script and once as its worker");
    const s = await stats(w.page);
    eq([s.cols, s.rows, s.lit, s.running, s.gain], [1440, 820, false, false, 0], "one canvas pixel a CSS pixel; without the winter scene no bulb is lit and nothing ticks");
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
    for (const viewport of [DESK, PHONE]) {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { viewport });
      await w.page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
      let s = null;
      for (let i = 0; i < 60 && !(s && s.gain === 1); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
      eq([s.lit, s.gain, s.running], [true, 1, true], `${viewport.width}: WITH THE WINTER SCENE ON THE LIGHTS COME UP and the worker ticks`);
      const before = s.ticks;
      await w.page.waitForTimeout(1200);
      s = await stats(w.page);
      ok(s.ticks > before + 3 && s.ticks < before + 24, `it ticks at most twelve times a second (${s.ticks - before} in 1.2 s)`);
      console.log(`  ${viewport.width}x${viewport.height} lit: ${s.bulbs} bulbs over ${s.strip} rows, a tick costs ${s.tickMs.toFixed(2)} ms in the worker on average`);
      await w.page.evaluate(() => document.getElementById("fxSnow").dispatchEvent(new CustomEvent("snow:ask", { detail: { t: "freeze", fill: 0.5 } })));
      await freeze(w.page, 3.3, 1);
      await lone(w.page);
      const image = await shot(w.page), frame = leafFrame(viewport.width, viewport.height, 3.3, 1);
      const all = compare(image, frame);
      ok(all.worst <= 1 && all.differ <= all.of * 1e-4, `${viewport.width}: A FROZEN INSTANT OF THE LIT GROUND IS THE LEAF'S FRAME: sky, stars and both strings of the garland (${all.differ} of ${all.of} values differ, by ${all.worst})`);
      const core = frame.scene.bulbs.filter((b) => b.y > 2 && b.x > 12 && b.x < viewport.width - 12);
      const lit = core.filter((b) => { const at = (Math.floor(b.y) * frame.cols + Math.floor(b.x)) * 4, far = (Math.min(frame.rows - 1, Math.floor(b.y) + 40) * frame.cols + Math.floor(b.x)) * 4; return image.rgba[at] > image.rgba[far] + 8; });
      eq(lit.length, core.length, `every one of the ${core.length} bulbs that hang inside the viewport is brighter at its centre than the sky under it`);
      await w.ctx.close();
    }
    const w = await open(browser, dress(HOME(), true), "/flows/");
    await w.page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
    let s = null;
    for (let i = 0; i < 60 && !(s && s.gain === 1); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
    await w.page.click("#fxSnowB");
    for (let i = 0; i < 60 && !(s && s.gain === 0 && !s.running); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
    eq([s.lit, s.gain, s.running], [false, 0, false], "THE SNOW SWITCH TURNS THE LIGHTS OFF WITH THE SNOW, and the worker sleeps");
    await w.page.click("#fxSnowB");
    for (let i = 0; i < 80 && !(s && s.gain === 1); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
    eq([s.lit, s.gain], [true, 1], "and on again");
    await w.page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await w.page.waitForTimeout(300);
    s = await stats(w.page);
    eq([s.running, s.paused], [false, true], "a hidden tab stops the ticks");
    await w.page.setViewportSize({ width: 1100, height: 700 });
    for (let i = 0; i < 40 && !(s && s.cols === 1100); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
    eq([s.cols, s.rows], [1100, 700], "a resized window is drawn again at its new size");
    await w.ctx.close();
  }

  if (on("still")) {
    const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { reduced: true });
    await w.page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
    let s = null;
    for (let i = 0; i < 40 && !(s && s.gain === 1); i++) { await w.page.waitForTimeout(100); s = await stats(w.page); }
    eq([s.lit, s.gain, s.running, s.still, s.ticks], [true, 1, false, true, 0], "UNDER REDUCED MOTION THE LIGHTS ARE ON AND STILL: no tick has ever run");
    await lone(w.page);
    const a = await shot(w.page);
    await w.page.waitForTimeout(900);
    const b = await shot(w.page);
    eq(Buffer.compare(a.rgba, b.rgba), 0, "two frames 0.9 s apart are the same picture");
    const all = compare(a, leafFrame(1440, 820, 0, 1));
    ok(all.worst <= 1 && all.differ <= all.of * 1e-4, `and it is the leaf's frame at rest (${all.differ} of ${all.of} values differ)`);
    await w.ctx.close();
  }

  if (on("modes")) {
    for (const [name, opts] of [["reduced transparency", { opaque: true }], ["increased contrast", { contrast: true }], ["forced colours", { forced: true }]]) {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { ...opts, wait: false });
      await w.page.waitForTimeout(1500);
      const c = await w.page.evaluate(() => ({ display: getComputedStyle(document.getElementById("fxGround")).display, ground: document.body.dataset.ground || "", back: getComputedStyle(document.body, "::before").backgroundImage, aur: getComputedStyle(document.documentElement).getPropertyValue("--aur-1").trim(), field: getComputedStyle(document.body).getPropertyValue("--gl-field").trim() }));
      eq([c.display, c.ground === "on", c.back, c.field], ["none", false, "none", ""], `${name}: the canvas is gone, the ground is the flat base and the field's table is not even handed out`);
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

  if (on("contrast")) {
    for (const [name, make, url] of [["Home", HOME, "/flows/"], ["the bullish board", BOARD, "/flows/long/"], ["the ticker", TICKER, "/flows/ticker/?t=SYX101"], ["the sign-in page", LOGIN, "/flows/login/"]]) for (const viewport of [DESK, PHONE]) {
      const w = await open(browser, dress(make(), true), url, { viewport });
      await w.page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
      await w.page.evaluate(() => document.getElementById("fxSnow").dispatchEvent(new CustomEvent("snow:ask", { detail: { t: "freeze", fill: 0.5 } })));
      let bad = [];
      for (const at of [0, 3.1, 7.7]) {
        await freeze(w.page, at, 1);
        await w.page.waitForTimeout(200);
        bad = bad.concat(low(await measureText(w.page, { scrollSteps: 0 })));
      }
      eq(bad.slice(0, 4), [], `${name} at ${viewport.width}x${viewport.height} with every light at full: all text keeps 4.5:1 over its own pixels, the top bar's controls among them`);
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
      const early = s.lit || s.gain > 0 || s.running ? ["a bulb is lit although the page has no winter scene"] : [];
      const r = await judgeBare(w);
      await w.ctx.close();
      return early.concat(Array.isArray(r) ? r : r.faults);
    };
    const plants = [
      ["THE SAME FIELD COMPOSITED IN sRGB", () => bare({ [CLIENT]: SRGB })],
      ["a frame with no dither", () => bare({ [CLIENT]: [["(dither ? threshold(i + 5 * c, j + 3 * c) : 0.5)", "0.5"]] })],
      ["a field drawn at half size and stretched", () => bare({ [CLIENT]: [["return { cols: Math.max(1, Math.round(w * k)), rows: Math.max(1, Math.round(h * k)) };", "return { cols: Math.max(1, Math.round(w * k / 2)), rows: Math.max(1, Math.round(h * k / 2)) };"]] })],
      ["a pool that falls off as a plain inverse square", () => bare({ [CLIENT]: [["const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));", "const lamp = (q) => 1 / (1 + q);"]] })],
      ["lights without the winter scene", () => bare({ [CLIENT]: [['lit: body.dataset.snow === "on"', "lit: true", 2]] })],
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
      await w.page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
      await w.page.waitForTimeout(2500);
      const s = await stats(w.page);
      ok(s.running || s.ticks > 0, "PLANTED WRONG BUILD FAILS: a twinkle under reduced motion is seen ticking");
      await w.ctx.close();
    }
    {
      const w = await open(browser, dress(LOGIN(), true), "/flows/login/", { patch: { [CLIENT]: [["hidden: document.hidden || none()", "hidden: false"]] } });
      await w.page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
      await w.page.waitForTimeout(2500);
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
      const w = await open(browser, dress(HOME(), true), "/flows/", { patch: { [GLASS]: [[`${B.GLASS_FIELD}: ${B.fieldCss()};`, `${B.GLASS_FIELD}: ${B.fieldCss({ ...O.FIELD, garland: { ...O.FIELD.garland, strings: O.FIELD.garland.strings.map((r) => ({ ...r, top: r.top + 24 })) } })};`]] } });
      await w.page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
      await w.page.evaluate(() => document.getElementById("fxSnow").dispatchEvent(new CustomEvent("snow:ask", { detail: { t: "freeze", fill: 0.5 } })));
      await freeze(w.page, 0, 1);
      await w.page.waitForTimeout(200);
      ok(low(await measureText(w.page, { scrollSteps: 0 })).length > 0, "PLANTED WRONG BUILD FAILS: a garland hung 24 px lower, behind the top bar's controls, costs their text its contrast");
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
      await freeze(w.page, 0, 0);
      await lone(w.page);
      const image = await shot(w.page), frame = leafFrame(1440, 820, 0, 0), all = compare(image, frame);
      ok(all.worst <= 1 && all.differ < all.of * 0.01, `${name}: THE GROUND IS DRAWN IN A WORKER THERE TOO, and is the leaf's frame within one code value (${all.differ} of ${all.of} values differ: another engine's own exponentials and powers)`);
      await w.ctx.close();
    } finally {
      await other.close();
    }
  }
}

console.log(`flows-ground-render: ${checks} assertions passed in ${((Date.now() - started) / 1000).toFixed(1)} s`);
