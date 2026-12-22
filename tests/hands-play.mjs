import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";

const part = Number((process.argv[2] || "--part=1").split("=")[1]), ROOT = new URL("../", import.meta.url), HOST = "https://lab.test";
const jobs = JSON.parse(readFileSync(new URL("hands-play.json", import.meta.url), "utf8"))[part - 1] || [];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const SIZES = { d: [1440, 900, 1], w: [2560, 1440, 1], x: [1920, 1080, 1], m: [390, 844, 2], t: [1024, 768, 1], s: [320, 640, 2], l: [844, 390, 2] };
const say = (name, data) => { const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
const browser = await chromium.launch({ ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const t0 = Date.now();
for (const job of jobs) {
  const { course, stage, size = "d", tag = "", path = [], whole = false, calm = false, hold = [], wait = 6500, tap = false } = job, [w, h, dpr] = SIZES[size], touch = size === "m" || size === "s" || size === "l";
  const list = JSON.parse(readFileSync(new URL(`assets/data/courses/${course}/manifest.json`, ROOT), "utf8")).modules.flatMap((m) => m.stages), at = list.findIndex((s) => s.id === stage);
  if (at < 0) { console.log("NOSTAGE", stage); continue; }
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, reducedMotion: calm ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  await page.addInitScript(() => { let own; Object.defineProperty(window, "Light", { configurable: true, get: () => own, set: (v) => { own = v && v.touch ? Object.freeze({ ...v, touch: (...a) => (window.__hand = v.touch(...a)) }) : v; } }); });
  page.on("pageerror", (e) => console.log("ERROR", stage, size, String(e.message).slice(0, 300)));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== HOST) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    const file = decodeURIComponent(url.pathname).replace(/^\//, "").replace(/\/$/, "/index.html");
    if (!existsSync(new URL(file, ROOT))) return route.fulfill({ status: 404, contentType: "text/plain", body: "none" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] || "application/octet-stream", body: readFileSync(new URL(file, ROOT)) });
  });
  await page.goto(`${HOST}/lab/course.html?m=${course}#s${at}`, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector(".stage__touch"), null, { timeout: 20000 }).catch(() => console.log("NOHOST", stage, size));
  await page.evaluate(() => { if (window.Light && Light.accept) Light.accept(true); const host = document.querySelector(".stage__touch"); host && host.scrollIntoView({ block: "center" }); });
  await page.waitForFunction(() => document.querySelector(".stage__touch")?.dataset.film === "on" && document.querySelector(".fm-figline span")?.textContent, null, { timeout: 30000 }).catch(() => console.log("NOTON", stage, size));
  await page.waitForFunction(() => document.querySelector(".stage__touch .fm-grip")?.classList.contains("is-on"), null, { timeout: 60000 }).catch(() => console.log("NOGRIP", stage, size));
  await page.evaluate(() => { const host = document.querySelector(".stage__touch"); host && host.scrollIntoView({ block: "center" }); });
  await page.waitForTimeout(job.rest || 1200);
  const read = () => page.evaluate(() => { const host = document.querySelector(".stage__touch"), room = host.querySelector(".fm-room") || host, g = host.querySelector(".fm-grip"), b = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10); }; return { host: b(host), room: b(room), grip: g ? b(g) : null, line: host.querySelector(".fm-figline")?.textContent, tags: [...host.querySelectorAll(".fm-tag.is-on")].filter((e) => +getComputedStyle(e).opacity > 0.12).map((e) => e.textContent), spoken: g && g.getAttribute("aria-valuetext") }; });
  const shot = async (name) => { const r = await read(), [x, y, W, H] = r.host, m = 14, clip = whole ? undefined : { x: Math.max(0, x - m), y: Math.max(0, y - m), width: Math.min(w, x + W + m) - Math.max(0, x - m), height: Math.min(h, y + H + m) - Math.max(0, y - m) }; say(`${job.name}-${size}${tag}-${name}`, await page.screenshot({ type: "jpeg", quality: 82, clip })); console.log("SAID", `${job.name}-${size}${tag}-${name}`, JSON.stringify(r)); return r; };
  let r = await shot("00");
  if (job.page) say(`${job.name}-${size}${tag}-page`, await page.screenshot({ type: "jpeg", quality: 80 }));
  if (path.length && r.grip) {
    const cdp = await ctx.newCDPSession(page);
    let x = r.grip[0] + r.grip[2] / 2, y = r.grip[1] + r.grip[3] / 2;
    const send = (type, px, py) => touch ? cdp.send("Input.dispatchTouchEvent", { type: { down: "touchStart", move: "touchMove", up: "touchEnd" }[type], touchPoints: type === "up" ? [] : [{ x: px, y: py }] }) : type === "down" ? page.mouse.move(px, py).then(() => page.mouse.down()) : type === "move" ? page.mouse.move(px, py) : page.mouse.up();
    await send("down", x, y); await page.waitForTimeout(80);
    let k = 1;
    for (const [fx, fy = null, pause = 900] of path) {
      const tx = r.room[0] + fx * r.room[2], ty = fy === null ? y : r.room[1] + fy * r.room[3], n = 10;
      for (let i = 1; i <= n; i++) { await send("move", x + (tx - x) * i / n, y + (ty - y) * i / n); await page.waitForTimeout(24); }
      x = tx; y = ty; await page.waitForTimeout(pause);
      await shot(String(k++).padStart(2, "0"));
    }
    await send("up", x, y); await page.waitForTimeout(1500);
    await shot("up");
  }
  for (const [name, own] of hold) {
    await page.evaluate(async (own) => { const h = window.__hand; h.run().hold(own); h.paint(); let calm = 0; for (let i = 0; i < 80 && calm < 3; i++) { await new Promise((r) => setTimeout(r, 150)); const r = h.run(), there = r.s && Object.keys(own).every((k) => Math.abs(r.s[k] - own[k]) < 1e-6) && r.air.tail.length < 2; calm = there ? calm + 1 : 0; } }, own);
    await page.waitForTimeout(450);
    await shot(name);
  }
  await ctx.close();
}
await browser.close();
process.stdout.write(`TOOK ${Math.round((Date.now() - t0) / 1000)} s\n`, () => process.exit(1));
