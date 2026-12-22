import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { chromium, firefox, webkit } from "playwright";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "..");
const part = Number((process.argv[2] || "--part=1").split("=")[1]);
const runs = JSON.parse(readFileSync(path.join(HERE, "lab-look.json"), "utf8"))[part - 1] || [];
const SIZES = { d: [1440, 900, 1], w: [2560, 1440, 1], x: [1920, 1080, 1], l: [1366, 768, 1], q: [1280, 720, 1], m: [390, 844, 2], n: [430, 932, 2], s: [320, 640, 2], t: [1024, 768, 1], v: [768, 1024, 1], h: [844, 390, 2] };
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".html": "text/html; charset=utf-8" };
const ORIGIN = "https://example.test";
const say = (name, data) => { const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
const lib = readFileSync(path.join(HERE, "lib/sky-grown.mjs"), "utf8").replace(/export /g, "");
const tail = `\n;(() => { ${lib}
  const { courses, skills } = grown(window.TOPIC_META, window.SKILL_CATALOG);
  window.TOPIC_META = courses; window.TOPIC_BY_ID = Object.fromEntries(courses.map((c) => [c.id, c])); window.SKILL_CATALOG = skills; window.SKILL_BY_ID = Object.fromEntries(skills.map((s) => [s.id, s]));
  window.COURSE_STAGE_POINTS = Object.fromEntries(courses.map((c) => [c.id, Array(c.stages).fill(10)]));
})();`;
const engine = (runs.find((r) => r[3] && r[3].engine) || [])[3]?.engine || "chromium";
if (engine !== "chromium") { try { execSync("npx playwright install --with-deps " + engine, { stdio: "pipe", timeout: 240000 }); } catch (e) { console.log("SAID install", String(e.message).slice(0, 300)); } }
const browser = engine === "webkit" ? await webkit.launch() : engine === "firefox" ? await firefox.launch() : await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const t0 = Date.now();
for (const [name, first, size, o = {}] of runs) {
  const [w, h, dpr] = SIZES[size] || size, phone = !o.desk && (w < 700 || h < 500);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: o.dpr || dpr, ...(engine === "firefox" ? {} : { isMobile: phone }), hasTouch: phone, reducedMotion: o.motion || o.desk ? "no-preference" : "reduce", forcedColors: o.forced ? "active" : "none", timezoneId: "Europe/Istanbul" });
  const page = await ctx.newPage(), errs = [];
  if (o.sheet) await page.addInitScript((css) => { const put = () => { const s = document.createElement("style"); s.textContent = css; document.head.append(s); }; if (document.head) put(); else new MutationObserver((_, m) => { if (document.head) { m.disconnect(); put(); } }).observe(document, { childList: true, subtree: true }); }, o.sheet);
  page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 200)));
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== ORIGIN) return r.fulfill({ status: 404, body: "" });
    if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    let key = decodeURIComponent(u.pathname).slice(1);
    if (existsSync(path.join(ROOT, key)) && statSync(path.join(ROOT, key)).isDirectory()) key = path.join(key, "index.html");
    if (o.block && key.endsWith(o.block)) return r.fulfill({ status: 200, contentType: "text/javascript", body: "" });
    if (!existsSync(path.join(ROOT, key))) return r.fulfill({ status: 404, body: "" });
    let body = readFileSync(path.join(ROOT, key));
    if (o.grown && key.endsWith("lab-suite.bundle.js")) body = body.toString("utf8") + tail;
    return r.fulfill({ status: 200, contentType: MIME[path.extname(key)] || "application/octet-stream", body });
  });
  await page.goto(ORIGIN + (o.url || "/lab/"), { waitUntil: "load" });
  if (first && o.reload) { await page.evaluate(first); await page.waitForTimeout(200); await page.evaluate(() => sessionStorage.clear()); if (o.unsee) await page.evaluate(o.unsee); await page.goto("about:blank"); await page.goto(ORIGIN + (o.url || "/lab/"), { waitUntil: "load" }); }
  else { await page.waitForTimeout(900); if (first) await page.evaluate(first); await page.waitForTimeout(500); }
  if (o.film) {
    if (first) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    if (o.before) await page.evaluate(o.before);
    await page.goto("about:blank");
    await page.clock.install({ time: new Date("2026-12-22T09:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-22T09:00:01Z"));
    await page.goto(ORIGIN + (o.url || "/lab/"), { waitUntil: "load" });
    let at = 0;
    for (const ms of o.film) { while (at < ms) { const step = Math.min(40, ms - at); await page.clock.runFor(step); at += step; } if (o.act && o.act[ms]) await page.evaluate(o.act[ms]); say(`${name}-${String(ms).padStart(5, "0")}`, await page.screenshot({ type: "jpeg", quality: 84 })); }
    console.log("SAID", name, errs.slice(0, 3).join(" | ") || "ok");
    await ctx.close();
    continue;
  }
  if (o.leave) {
    await page.locator(o.leave).first().click({ noWaitAfter: true });
    const at = Date.now();
    for (const ms of o.at) { const left = ms - (Date.now() - at); if (left > 0) await page.waitForTimeout(left); try { say(`${name}-${String(ms).padStart(5, "0")}`, await page.screenshot({ type: "jpeg", quality: 84, timeout: 9000 })); } catch (e) { console.log("SAID", name, ms, String(e.message).slice(0, 120)); } console.log("SAID", name, ms, "at", Date.now() - at, page.url()); }
    await ctx.close();
    continue;
  }
  if (o.eval) { await page.evaluate(o.eval); }
  if (o.hover) { const [x, y] = typeof o.hover === "string" ? await page.evaluate((id) => { const b = document.querySelector("#sky").getBoundingClientRect(), at = window.Lab.sky.of(document.querySelector("#sky")).at(id); return [b.left + at[0], b.top + at[1]]; }, o.hover) : o.hover; await page.mouse.move(x - 30, y - 30); await page.mouse.move(x, y, { steps: 4 }); }
  if (o.frames) { const at = Date.now(); for (const ms of o.frames) { const left = ms - (Date.now() - at); if (left > 0) await page.waitForTimeout(left); const real = Date.now() - at; say(`${name}-${String(ms).padStart(5, "0")}`, await page.screenshot({ type: "jpeg", quality: 82 })); console.log("SAID", name, ms, "at", real); } }
  else { await page.waitForTimeout(o.after || 900); say(name, await page.screenshot({ type: "jpeg", quality: o.q || 88, fullPage: !!o.full, ...(o.clip ? { clip: { x: o.clip[0], y: o.clip[1], width: o.clip[2], height: o.clip[3] } } : {}) })); }
  const told = o.ask ? await page.evaluate(o.ask) : "";
  console.log("SAID", name, errs.slice(0, 3).join(" | ") || "ok", typeof told === "string" ? told : JSON.stringify(told));
  await ctx.close();
}
await browser.close();
console.log("TOOK", Math.round((Date.now() - t0) / 1000), "s");
process.exit(1);
