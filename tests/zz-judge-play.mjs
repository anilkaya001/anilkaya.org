import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
const part = Number((process.argv[2] || "--part=1").split("=")[1]), ROOT = new URL("../", import.meta.url), HOST = "https://light.test";
const jobs = JSON.parse(readFileSync(new URL("zz-judge-play.json", import.meta.url), "utf8"))[part - 1];
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const SIZES = { m: [390, 844, 2, 358, 280, true], d: [1440, 900, 1, 643, 544, false], w: [2560, 1440, 1, 1641, 1080, false], l: [844, 390, 2, 640, 250, true], s: [320, 640, 2, 288, 280, true] };
const say = (name, data) => { const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const { film, picture, size, places = 11, own, story = true, tag = "", cols: want, quality = 82 } of jobs) {
  const [W, H, dpr, w, h, touch] = SIZES[size];
  const page0 = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>A lesson</title><link rel="stylesheet" href="/assets/css/base.css?v=9"><link rel="stylesheet" href="/assets/css/site.css?v=9"><link rel="stylesheet" href="/assets/css/site-course.css?v=9"><script defer src="/assets/js/light.js?v=9"></script><style>body{margin:0!important;padding:${touch ? 16 : 40}px!important;background:#07080b;color:#f3f5f9}#fig{width:${w}px;position:relative!important;top:0!important}#fig .fm-room{height:${h}px!important;aspect-ratio:auto!important}#fig .fm-figline{min-height:${touch ? 80 : 34}px}</style></head><body class="bench"><div id="fig" class="stage__touch"></div><div style="height:900px"></div></body></html>`;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, reducedMotion: "no-preference" }), page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("ERROR", film, picture, size, String(e.message).slice(0, 300)));
  await page.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.origin !== HOST) return route.abort(); if (!u.pathname.startsWith("/assets/")) return route.fulfill({ contentType: "text/html", body: page0 }); try { return route.fulfill({ contentType: TYPES[path.extname(u.pathname)] || "application/octet-stream", body: readFileSync(new URL("." + u.pathname, ROOT)) }); } catch { return route.fulfill({ status: 404, body: "" }); } });
  await page.goto(HOST + "/a/lesson", { waitUntil: "load" });
  await page.evaluate(([f, p]) => { Light.accept(true); window.hand = Light.touch(document.getElementById("fig"), f, p); }, [film, picture]);
  await page.waitForFunction(() => document.getElementById("fig").dataset.film === "on", null, { timeout: 60000 });
  const files = [], grab = async (name) => { const b = await page.evaluate(() => { const r = document.getElementById("fig").getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: r.width + 16, height: r.height + 16 }; }); const data = await page.screenshot({ type: "jpeg", quality, clip: b }); files.push([name, data, b]); };
  const read = () => page.evaluate(() => { const g = document.querySelector(".fm-grip").getBoundingClientRect(); const run = window.hand.run(), t = run.pic.touch; const room = document.querySelector(".fm-room").getBoundingClientRect(); const box = (e) => { const r = e.getBoundingClientRect(); return [r.x - room.x, r.y - room.y, r.width, r.height].map((v) => Math.round(v)); }; return { grip: [g.x + g.width / 2, g.y + g.height / 2], figure: document.querySelector(".fm-figline b").textContent, say: document.querySelector(".fm-figline span").textContent, v: t.key2 ? [run.s[t.key], run.s[t.key2]] : run.s[t.key], aria: document.querySelector(".fm-grip").getAttribute("aria-valuetext"), label: document.querySelector(".fm-grip").getAttribute("aria-label"), min: t.min, max: t.max, key: t.key, back: !!t.back, tags: [...document.querySelectorAll(".fm-tag:not([data-gone])")].map((e) => [e.textContent, ...box(e)]) }; });
  if (story) for (const ms of [900, 2200, 3600, 5200, 7000]) { const t = await page.evaluate(() => window.hand.run() ? 1 : 0); await page.waitForTimeout(ms === 900 ? 900 : ms - [900, 2200, 3600, 5200, 7000][[900, 2200, 3600, 5200, 7000].indexOf(ms) - 1]); await grab(`story ${ms}`); const r = await read(); console.log("SAID", film, picture, size, `story ${ms}`, "|", r.figure, "|", r.say); }
  await page.waitForTimeout(story ? 6000 : 13000);
  const rest = await read(); await grab("rest"); console.log("SAID", film, picture, size, "rest", JSON.stringify(rest.v), "|", rest.figure, "|", rest.say, "|", rest.aria, "|", rest.label, "| back", rest.back);
  console.log("SAID TAGS", film, picture, size, "rest", JSON.stringify(rest.tags));
  const list = own || Array.from({ length: places }, (_, i) => rest.min + (rest.max - rest.min) * i / (places - 1));
  const where = await page.evaluate((list) => { const run = window.hand.run(), t = run.pic.touch, was = run.s[t.key], out = []; for (const v of list) { run.hold(v); run.frame(1e5, performance.now(), 1e5); const [x, y] = t.at(run.s, run.box); out.push([x, y]); } run.hold(was); run.frame(1e5, performance.now(), 1e5); window.hand.paint(); return out; }, list);
  await page.waitForTimeout(400);
  const room = await page.evaluate(() => { const r = document.querySelector(".fm-room").getBoundingClientRect(); return [r.x, r.y]; });
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const start = (await read()).grip;
  const press = async (x, y) => touch ? cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }) : (await page.mouse.move(x, y), page.mouse.down());
  const go = async (x, y) => touch ? cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }) : page.mouse.move(x, y);
  const leave = async () => touch ? cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) : page.mouse.up();
  await press(...start);
  let at = start;
  const order = list.map((_, i) => i).sort((a, b) => a - b);
  for (const i of order) {
    const to = [room[0] + where[i][0], room[1] + where[i][1]];
    for (let q = 1; q <= 5; q++) { await go(at[0] + (to[0] - at[0]) * q / 5, at[1] + (to[1] - at[1]) * q / 5); await page.waitForTimeout(24); }
    at = to; await page.waitForTimeout(420);
    const r = await read(); await grab(`at ${typeof list[i] === "number" ? list[i].toFixed(3) : list[i]}`);
    console.log("SAID", film, picture, size, `asked ${typeof list[i] === "number" ? list[i].toFixed(4) : list[i]} got ${JSON.stringify(r.v)}`, "|", r.figure, "|", r.say, "|", r.aria);
    console.log("SAID TAGS", film, picture, size, `${typeof list[i] === "number" ? list[i].toFixed(3) : list[i]}`, JSON.stringify(r.tags));
  }
  await leave(); await page.waitForTimeout(2600);
  const after = await read(); await grab("let go"); console.log("SAID", film, picture, size, "after", JSON.stringify(after.v), "|", after.figure, "|", after.say);
  await ctx.close();
  const cols = want || (size === "m" || size === "s" ? 6 : size === "d" ? 4 : size === "l" ? 2 : 2), cell = size === "m" || size === "s" ? 374 : size === "d" ? 659 : size === "l" ? 804 : 1000;
  const sheet = await browser.newContext({ viewport: { width: cols * (cell + 8) + 8, height: 400 } }), p = await sheet.newPage();
  await p.setContent(`<body style="margin:8px;background:#333;display:grid;grid-template-columns:repeat(${cols},${cell}px);gap:8px;font:12px sans-serif;color:#fff">` + files.map(([n, d]) => `<div>${n}<img style="width:${cell}px;display:block" src="data:image/jpeg;base64,${d.toString("base64")}"></div>`).join("") + "</body>");
  await p.waitForTimeout(300);
  say(`play-${size}-${film}-${picture}${tag}`, await p.screenshot({ type: "jpeg", quality: 80, fullPage: true }));
  await sheet.close();
}
await browser.close();
process.stdout.write("TOOK done\n", () => process.exit(1));
