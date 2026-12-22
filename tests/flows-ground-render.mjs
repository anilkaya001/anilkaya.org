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

const CLIENT = "/assets/js/flows-glass.js", SHEET = "/assets/css/flows-d2.css", GLASS = "/assets/css/flows-lux-glass.css";
const FIELD = O.fieldOf(O.fieldList(O.LAMP));
const DESK = { width: 1440, height: 820 }, PHONE = { width: 390, height: 844 };
const LOGIN = () => PAGES.loginPage();
const HOME = () => PAGES.overviewPage({ username: "anilkaya", net: true, design: true });
const BOARD = () => PAGES.sidePage({ username: "anilkaya", side: "long" });
const TICKER = () => PAGES.tickerPage({ username: "anilkaya" });
const FIRST = /<body class="flows-body[^>]*>\n<canvas class="fx-ground" id="fxGround"[^>]*><\/canvas>/;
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
  if (wait) await page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 60000 });
  return { ctx, page, asked, errors, viewport, dsf };
}

const answer = (page, detail, reply) => page.evaluate(({ detail, reply }) => new Promise((res) => {
  const c = document.getElementById("fxGround"), t = setTimeout(() => res(null), 5000);
  c.addEventListener(reply, (e) => { clearTimeout(t); res(e.detail); }, { once: true });
  c.dispatchEvent(new CustomEvent("ground:ask", { detail }));
}), { detail, reply });
const stats = (page) => answer(page, { t: "stats" }, "ground:stats");
const freeze = (page, at) => answer(page, { t: "freeze", at, lit: false, full: false }, "ground:drawn");
const lone = (page) => page.addStyleTag({ content: "body > :not(#fxGround) { visibility: hidden !important; } body > .fx-cap, body > .fx-snow, body > .fx-door { display: none !important; }" });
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
    eq([html.split('<canvas class="fx-ground" id="fxGround" aria-hidden="true" data-src="').length, html.split(`<script src="${CLIENT}?v=`).length], [2, 2], "the design shell adds one ground canvas and one deferred client");
    ok(FIRST.test(html), "the canvas is the first child of the body");
    for (const [name, page] of [["the sign-in page", html], ["Home", dress(HOME(), true)], ["a board", dress(BOARD(), true)], ["the not-found page", dress(String(PAGES.notFoundPage()), true)]]) ok(!/fxEave|fxYard/.test(page), `${name} hangs no garland and plants no firs, the winter scene on or off: snow is a ground, and a working page has one ground`);
    ok(/<body class="flows-body[^>]*>\n<canvas class="fx-snow" id="fxSnow"[^>]*><\/canvas>\n<canvas class="fx-ground" id="fxGround"/.test(dress(bare, true)), "with the winter scene on the snow's canvas comes first and the ground's after it");
    const w = await open(browser, html, "/flows/login/");
    const c = await w.page.evaluate(() => {
      const el = document.getElementById("fxGround"), s = getComputedStyle(el), r = el.getBoundingClientRect();
      return { position: s.position, z: s.zIndex, events: s.pointerEvents, opacity: s.opacity, box: [r.left, r.top, r.width, r.height], hit: document.elementFromPoint(5, 400) === el, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, before: getComputedStyle(document.body, "::before").zIndex, src: el.dataset.src, script: [...document.scripts].map((x) => x.getAttribute("src")).find((x) => (x || "").includes("flows-glass.js")) };
    });
    eq([c.position, c.z, c.events, c.opacity, c.box, c.hit, c.before], ["fixed", "-2", "none", "1", [0, 0, 1440, 820], false, "-3"], "the canvas is fixed behind the page, over the first paint, takes no pointer and covers the viewport");
    eq([c.sw, c.sh], [1440, 820], "and the document is no larger with it");
    eq(c.src, c.script, "the worker is started from the same versioned file the page loaded");
    eq(w.asked.filter((a) => a === CLIENT).length, 2, "the client is asked for twice: once as the page's script and once as its worker");
    const s = await stats(w.page);
    eq([s.cols, s.rows, s.lit, s.running, s.eave, s.yard, s.hangs], [1440, 820, false, false, null, null, 0], "one canvas pixel a CSS pixel, drawn once: nothing hangs over it and nothing ticks");
    eq(w.errors, [], "no page error");
    const root = await w.page.evaluate(() => { const s = getComputedStyle(document.documentElement); return ["--aur-1", "--aur-2", "--aur-3"].map((n) => s.getPropertyValue(n).trim()); });
    eq(root, O.LAMP.emitters.map((e) => `rgba(${e.rgb.join(", ")}, ${e.power})`), "THE ORB'S ENVIRONMENT TOKENS ARE THE FIELD'S EMITTERS on a designed page");
    await w.page.setViewportSize({ width: 1100, height: 700 });
    let z = s;
    for (let i = 0; i < 40 && !(z && z.cols === 1100); i++) { await w.page.waitForTimeout(100); z = await stats(w.page); }
    eq([z.cols, z.rows], [1100, 700], "a resized window is drawn again at its new size");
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
      await w.page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 60000 });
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
      const w = await open(browser, dress(make()), url, { viewport });
      await freeze(w.page, 0);
      await w.page.waitForTimeout(600);
      const bad = low(await measureText(w.page, { scrollSteps: 0 }));
      eq(bad.slice(0, 4), [], `${name} at ${viewport.width}x${viewport.height}: all text keeps 4.5:1 over its own pixels, the top bar's controls among them`);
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
      const early = s.lit || s.running || s.eave ? ["something hangs over the ground"] : [];
      const r = await judgeBare(w);
      await w.ctx.close();
      return early.concat(Array.isArray(r) ? r : r.faults);
    };
    const plants = [
      ["THE SAME FIELD COMPOSITED IN sRGB", () => bare({ [CLIENT]: SRGB })],
      ["a frame with no dither", () => bare({ [CLIENT]: [["(dither ? threshold(i + 5 * c, j + 3 * c) : 0.5)", "0.5"]] })],
      ["a field drawn at half size and stretched", () => bare({ [CLIENT]: [["return { cols: Math.max(1, Math.round(w * k)), rows: Math.max(1, Math.round(h * k)) };", "return { cols: Math.max(1, Math.round(w * k / 2)), rows: Math.max(1, Math.round(h * k / 2)) };"]] })],
      ["a pool that falls off as a plain inverse square", () => bare({ [CLIENT]: [["const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));", "const lamp = (q) => 1 / (1 + q);"]] })],
      ["a client that reads no table", () => bare({ [CLIENT]: [['getPropertyValue("--gl-field")', 'getPropertyValue("--gl-none")']] })],
      ["a table with one emitter moved", () => bare({ [GLASS]: [[`${B.GLASS_FIELD}: ${B.fieldCss(O.LAMP)};`, `${B.GLASS_FIELD}: ${B.fieldCss({ ...O.LAMP, emitters: O.LAMP.emitters.map((e, i) => (i ? e : { ...e, x: 0.4 })) })};`]] })],
    ];
    for (const [name, run] of plants) {
      const faults = await run();
      if (process.env.GROUND_SHOW) console.log(`  ${name} -> ${faults.slice(0, 2).join(" | ")}`);
      ok(faults.length > 0, `PLANTED WRONG BUILD FAILS: ${name}`);
    }
    {
      const deaf = { [CLIENT]: [['["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"]', '["(prefers-contrast: more)", "(forced-colors: active)"]']] };
      const kept = { [GLASS]: [[`${B.GLASS_FIELD}: initial;`, "--gl-kept: initial;"]], "/assets/css/flows-glass.css": [[`${B.GLASS_FIELD}: initial;`, "--gl-kept: initial;"]] };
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
      const moved = B.groundCss({ ...O.LAMP, emitters: O.LAMP.emitters.map((e, i) => (i ? e : { ...e, power: 0.6 })) });
      const w = await open(browser, dress(LOGIN()), "/flows/login/", { patch: { [GLASS]: [[`${B.GLASS_GROUND}: ${B.groundCss(O.LAMP)};`, `${B.GLASS_GROUND}: ${moved};`]] } });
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
      if (name === "webkit") {
        await w.page.waitForTimeout(3000);
        eq(await w.page.evaluate(() => [navigator.vendor, document.body.dataset.ground || "sheet"]), ["Apple Computer, Inc.", "sheet"], "webkit: SAFARI'S ENGINE KEEPS THE GROUND ITS SHEET DRAWS: two background workers at once crashed its page in 3 of 48 visits, one never did in 48");
        await w.page.addStyleTag({ content: "body > * { visibility: hidden !important; } #fxGround { display: none !important; }" });
        const image = await shot(w.page);
        let worst = 0;
        for (let n = 0; n < 3000; n++) {
          const i = Math.floor(O.hash(n * 2 + 5) * 1440), j = Math.floor(O.hash(n * 2 + 6) * 820), lin = O.sky((i + 0.5) / 1440, (j + 0.5) / 820, FIELD);
          for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(image.rgba[(j * 1440 + i) * 4 + c] - 255 * O.encode(lin[c])));
        }
        ok(worst <= 4, `webkit: and that ground is the sky within ${worst.toFixed(1)} code values`);
        await w.ctx.close();
        continue;
      }
      await w.page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 60000 });
      await freeze(w.page, 0);
      await lone(w.page);
      const image = await shot(w.page), frame = leafFrame(1440, 820), all = compare(image, frame);
      ok(all.worst <= 1 && all.differ < all.of * 0.01, `${name}: THE GROUND IS DRAWN IN A WORKER THERE TOO, and is the leaf's frame within one code value (${all.differ} of ${all.of} values differ: another engine's own exponentials and powers)`);
      await w.ctx.close();
    } finally {
      await other.close();
    }
  }
}

console.log(`flows-ground-render: ${checks} assertions passed in ${((Date.now() - started) / 1000).toFixed(1)} s`);
