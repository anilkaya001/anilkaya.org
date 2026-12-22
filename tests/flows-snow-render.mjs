import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { snowOn } from "../server/routes/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };
const dress = (html, snow = true) => PAGES.railShell(PAGES.snowShell(PAGES.designShell(String(html), true), snow), "fn_rail=pin");
const HOME = PAGES.overviewPage({ username: "anilkaya", net: true, design: true }), ABOUT = PAGES.aboutPage();

{
  const plain = PAGES.designShell(HOME, true), out = PAGES.snowShell(plain, true), count = (s, q) => s.split(q).length - 1;
  eq([count(out, 'id="fxSnow"'), count(out, 'id="fxSnowB"'), count(out, "/assets/js/flows-snow.js?v=")], [1, 1, 1], "one canvas, one switch and one script");
  ok(/<body class="flows-body[^>]*>\n<canvas class="fx-snow" id="fxSnow" aria-hidden="true" data-src="\/assets\/js\/flows-snow-worker\.js\?v=\d+"><\/canvas>/.test(out), "the canvas is the first thing in the body, hidden from assistive technology, and names its versioned worker");
  eq(PAGES.snowShell(plain, false), plain, "switched off, the page is the designed page byte for byte");
  eq(PAGES.snowShell(HOME, true), HOME, "and a page without the design is left alone");
  eq(PAGES.snowShell(out, true), out, "applied twice it adds nothing");
  eq([snowOn({ FLOWS_SNOW: "on" }), snowOn({ FLOWS_SNOW: "On" }), snowOn({}), snowOn({ FLOWS_SNOW: "1" })], [true, true, false, false], "only the word on turns it on");
}

const browser = await launch();
async function open(html, { viewport = { width: 1440, height: 820 }, reduced = false, forced = false, contrast = false, opaque = false, patch = null, cookie = null, apple = false, wait = true } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: reduced ? "reduce" : "no-preference", forcedColors: forced ? "active" : "none" });
  if (cookie) await ctx.addCookies([{ name: cookie[0], value: cookie[1], url: ORIGIN + "/flows/" }]);
  const page = await ctx.newPage(), asked = [], errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (apple) await page.addInitScript(() => {
    Object.defineProperty(navigator, "vendor", { get: () => "Apple Computer, Inc." });
    const made = window.snowMade = { workers: 0, moved: 0 }, Old = window.Worker, give = HTMLCanvasElement.prototype.transferControlToOffscreen;
    window.Worker = function (...a) { if (/snow/.test(String(a[0]))) made.workers++; return new Old(...a); };
    HTMLCanvasElement.prototype.transferControlToOffscreen = function () { if (this.id === "fxSnow") made.moved++; return give.call(this); };
  });
  if (contrast) await page.emulateMedia({ contrast: "more" });
  if (opaque) await (await ctx.newCDPSession(page)).send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, u.pathname);
    if (u.pathname.startsWith("/assets/")) {
      asked.push(u.pathname.split("/").pop());
      if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
      let src = null;
      if (patch && patch[u.pathname]) { src = readFileSync(f, "utf8"); for (const [a, b] of patch[u.pathname]) { assert.equal(src.split(a).length, 2, "anchor once: " + a.slice(0, 60)); src = src.replace(a, () => b); } }
      return route.fulfill(src === null ? { path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" } : { body: src, contentType: MIME[path.extname(f)] });
    }
    if (u.pathname.startsWith("/api/")) return route.fulfill({ status: u.pathname.startsWith("/api/rt/") ? 404 : 200, contentType: "application/json", body: '{"status":"pending"}' });
    return route.fulfill({ contentType: "text/html; charset=utf-8", body: html.replace('id="fxSnow"', 'id="fxSnow" data-govern="off" data-seed="7"') });
  });
  await page.goto(ORIGIN + "/flows/", { waitUntil: "load" });
  if (wait) await page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 20000 });
  return { ctx, page, asked, errors };
}
const stats = (page) => page.evaluate(() => new Promise((res) => { const c = document.getElementById("fxSnow"), t = setTimeout(() => res(null), 4000); c.addEventListener("snow:stats", (e) => { clearTimeout(t); res(e.detail); }, { once: true }); c.dispatchEvent(new CustomEvent("snow:ask")); }));

const STEPS = {
  async ground(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const [html, viewport] of [[dress(HOME), { width: 1440, height: 820 }], [dress(HOME), { width: 390, height: 844 }], [dress(ABOUT), { width: 1440, height: 820 }]]) {
      const { ctx, page, errors } = await open(html, { ...o, viewport });
      const got = await page.evaluate(() => {
        const c = document.getElementById("fxSnow"), s = getComputedStyle(c), r = c.getBoundingClientRect(), root = document.documentElement;
        const mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        return { z: Number(s.zIndex), pos: s.position, pe: s.pointerEvents, box: [r.left, r.top, r.width, r.height], win: [0, 0, root.clientWidth, innerHeight], over: mid === c, wide: root.scrollWidth > root.clientWidth, caps: document.querySelectorAll("canvas.fx-cap").length };
      });
      t(got.z < 0 && got.pos === "fixed" && got.pe === "none" && !got.over, "the snow lies behind the page and takes no pointer");
      t(Math.abs(got.box[2] - got.win[2]) < 16 && got.box[3] === got.win[3] && !got.wide, "it covers the window and makes the page no larger");
      t(got.caps === 0, "and settles on nothing");
      const s = await stats(page);
      t(s && s.w === got.win[2] && s.h === got.win[3] && s.running && s.n === Math.max(32, Math.min(340, Math.round(s.w * s.h / 9000))), "the flakes are the window's");
      t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
      await ctx.close();
    }
    return bad;
  },
  async choice(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { ctx, page } = await open(dress(HOME), o);
    const look = () => page.evaluate(() => { const b = document.getElementById("fxSnowB"); return { on: document.body.dataset.snow, pressed: b.getAttribute("aria-pressed"), hidden: b.hidden, name: b.getAttribute("aria-label"), cookie: document.cookie }; });
    const first = await look();
    t(first.pressed === "true" && !first.hidden && first.name === "Snow", "the switch is there, named and pressed");
    await page.evaluate(() => document.getElementById("fxSnowB").click());
    const off = await look();
    t(off.on === "off" && off.pressed === "false" && /fx_snow=off/.test(off.cookie), "off is kept in a cookie");
    t((await stats(page)).running === false, "and stops the drawing");
    await page.evaluate(() => document.getElementById("fxSnowB").click());
    await page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 8000 }).catch(() => null);
    const on = await look();
    t(on.on === "on" && !/fx_snow=off/.test(on.cookie), "on again forgets it");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    t((await stats(page)).running === false, "a hidden tab draws nothing");
    await ctx.close();
    const kept = await open(dress(HOME), { ...o, cookie: ["fx_snow", "off"], wait: false });
    await kept.page.waitForTimeout(900);
    t(!kept.asked.includes("flows-snow-worker.js") && (await kept.page.evaluate(() => document.getElementById("fxSnowB").getAttribute("aria-pressed"))) === "false", "a reader who turned it off never loads it");
    await kept.ctx.close();
    return bad;
  },
  async apple(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { ctx, page, errors, asked } = await open(dress(HOME), { ...o, apple: true });
    const lit = () => page.evaluate(() => { const c = document.getElementById("fxSnow"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return { n, made: window.snowMade, w: c.width, h: c.height }; });
    const a = await stats(page), first = await lit();
    t(first.made.workers === 0 && first.made.moved === 0 && asked.filter((q) => q === "flows-snow-worker.js").length === 1, "in Safari the page draws the scene itself, from the same file, asked for once");
    t(a && a.running && a.w === 1440 && a.h === 820 && first.w === 1440 && first.n > 60, "the flakes are the window's and stand on the page's own canvas");
    await page.setViewportSize({ width: 900, height: 700 });
    await page.waitForFunction(() => document.getElementById("fxSnow").width === 900, null, { timeout: 4000 }).catch(() => null);
    t((await stats(page)).w === 900, "a new window size reaches it");
    await page.evaluate(() => document.getElementById("fxSnowB").click());
    const off = await stats(page), blank = await lit();
    t(!off.running && blank.n === 0 && (await page.evaluate(() => document.body.dataset.snow)) === "off", "the switch stops it and clears the canvas");
    await page.evaluate(() => document.getElementById("fxSnowB").click());
    await page.waitForTimeout(200);
    t((await stats(page)).running && (await page.evaluate(() => document.body.dataset.snow)) === "on", "and starts it again");
    t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
    await ctx.close();
    return bad;
  },
  async quiet(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const [name, how] of [["less motion", { reduced: true }], ["more contrast", { contrast: true }], ["forced colours", { forced: true }], ["less transparency", { opaque: true }]]) {
      const { ctx, page, asked } = await open(dress(HOME), { ...o, ...how, wait: false });
      await page.waitForFunction(() => document.body.dataset.snow === "off", null, { timeout: 8000 }).catch(() => null);
      await page.waitForTimeout(300);
      t(!asked.includes("flows-snow-worker.js") && (await page.evaluate(() => document.getElementById("fxSnowB").hidden && document.body.dataset.snow === "off")), "a reader who asked for " + name + " has no snow and no switch");
      await ctx.close();
    }
    return bad;
  },
};
const P = "/assets/js/flows-snow.js", C = "/assets/css/flows-d2.css";
const PLANTS = [
  ["snow over the page", "ground", { [C]: [["  z-index: -1;\n  width: 100%;\n  height: 100%;\n  pointer-events: none;", "  z-index: 99;\n  width: 100%;\n  height: 100%;\n  pointer-events: none;"]] }],
  ["snow that takes the pointer", "ground", { [C]: [["  z-index: -1;\n  width: 100%;\n  height: 100%;\n  pointer-events: none;", "  z-index: -1;\n  width: 100%;\n  height: 100%;"]] }],
  ["a size never told", "ground", { [P]: [["...size() }, near ? [] : [off]);", "w: 300, h: 150, dpr: 1 }, near ? [] : [off]);"]] }],
  ["a second drawing worker in Safari", "apple", { [P]: [["/^Apple/.test(navigator.vendor || \"\")", "false"]] }],
  ["what the page said before the scene had loaded, lost", "apple", { "/assets/js/flows-snow-worker.js": [[" page.kept.forEach(told);", ""]] }],
  ["a scene that never answers the page", "apple", { "/assets/js/flows-snow-worker.js": [["page ? page.hear : ", ""]] }],
  ["a choice forgotten", "choice", { [P]: [["    keep(wanted);\n", ""]] }],
  ["a switch that only looks off", "choice", { [P]: [["on: on && !document.hidden", "on: !document.hidden"]] }],
  ["a hidden tab that draws", "choice", { [P]: [["on: on && !document.hidden", "on"]] }],
  ["snow for a reader who asked for stillness", "quiet", { [P]: [['"(prefers-reduced-motion: reduce)", ', ""]] }],
  ["snow under forced colours", "quiet", { [P]: [[', "(forced-colors: active)"', ""]] }],
];
try {
  for (const name of Object.keys(STEPS)) eq(await STEPS[name]({}), [], name);
  const alive = [];
  for (const [name, step, patch] of PLANTS) if (!(await STEPS[step]({ patch }).catch((e) => [String(e.message)])).length) alive.push(name);
  eq(alive, [], "planted wrong builds that passed");
  console.log(`\u2713 flows-snow-render: ${checks} assertions \u2014 the snow lies behind every page, asks nothing of a reader who wants stillness, contrast or no transparency, keeps the reader's choice, rests in a hidden tab, is drawn by the page itself in Safari, ${PLANTS.length} planted wrong builds caught`);
} finally {
  await browser.close();
}
