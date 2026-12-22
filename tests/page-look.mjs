import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as pw from "playwright";

const part = Number((process.argv[2] || "--part=1").split("=")[1]), ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const all = JSON.parse(readFileSync(process.env.LOOK || new URL("page-look.json", import.meta.url), "utf8")), runs = process.env.LOOK ? all.flat() : all[part - 1] || [];
const SIZES = { d: [1440, 900, 1], w: [2560, 1440, 1], x: [1920, 1080, 1], m: [390, 844, 2], t: [1024, 768, 1], v: [768, 1024, 1], s: [320, 640, 2], l: [844, 390, 2] };
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json", ".csv": "text/csv" };
const { COURSE_TOPICS } = await import("../shared/course-seo.js");
const worker = (await import("../worker.js")).default;
const vars = Object.fromEntries(readFileSync(path.join(ROOT, "wrangler.toml"), "utf8").split("[vars]")[1].split(/\n\[/)[0].split("\n").map((l) => /^([A-Z0-9_]+) = "(.*)"$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]));
const slugs = new Map(COURSE_TOPICS.map((t) => [`/lab/${t.slug}/`, "lab/course.html"]));
if (process.env.OUT) mkdirSync(process.env.OUT, { recursive: true });
const say = (name, data) => { if (process.env.OUT) { writeFileSync(path.join(process.env.OUT, name + ".jpg"), data); return console.log("took", name, Math.round((Date.now() - t0) / 1000) + " s"); } const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
const file = (p) => { let key = slugs.get(p) || decodeURIComponent(p).slice(1); if (existsSync(path.join(ROOT, key)) && statSync(path.join(ROOT, key)).isDirectory()) key = path.join(key, "index.html"); return key && existsSync(path.join(ROOT, key)) ? key : null; };
const EPS = /--eps:\s*url\("[^"]*"\)/.exec(readFileSync(path.join(ROOT, "assets/css/site.css"), "utf8"))[0];
const ORIGIN = "https://example.test", t0 = Date.now(), browsers = {};
const one = async (run) => {
  const { name, url, size = "d", motion = false, wait = 1500, full = false, engine = "chromium", at = null, eval: code = null, after = 900, clip = null } = run, [w, h, dpr] = SIZES[size] || size;
  try {
    browsers[engine] = browsers[engine] || pw[engine].launch(engine === "chromium" ? { executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } : {});
    const touch = size === "m" || size === "s";
    const ctx = await (await browsers[engine]).newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, ...(engine === "firefox" ? {} : { isMobile: touch }), reducedMotion: motion ? "no-preference" : "reduce" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log("ERROR", name, String(e.message).slice(0, 300)));
    page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) console.log("ERROR", name, m.text().slice(0, 300)); });
    await page.route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== ORIGIN) return r.fulfill({ status: 404, body: "" });
      if (u.pathname.startsWith("/flows")) {
        const res = await worker.fetch(new Request("https://anilkaya.org" + u.pathname + u.search, { redirect: "manual" }), { ...vars, ASSETS: { fetch: async () => new Response("asset", { status: 200 }) } }, { waitUntil() {}, passThroughOnException() {} });
        const kind = res.headers.get("content-type") || "text/html", raw = Buffer.from(await res.arrayBuffer());
        return r.fulfill({ status: res.status, contentType: kind, body: /html/.test(kind) ? raw.toString("utf8").replace("</head>", `<style>.flows-body[data-lux="1"]{${EPS}}</style></head>`) : raw });
      }
      if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 200, contentType: "application/json", body: u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}' });
      const f = file(u.pathname);
      if (!f && path.extname(u.pathname)) return r.fulfill({ status: 404, body: "" });
      return r.fulfill({ status: f ? 200 : 404, contentType: MIME[path.extname(f || "404.html")] || "application/octet-stream", path: path.join(ROOT, f || "404.html") });
    });
    await page.goto(ORIGIN + url, { waitUntil: at ? "commit" : "load" });
    if (at) {
      await page.waitForLoadState("domcontentloaded");
      const t = Date.now();
      for (const ms of at) { await page.waitForTimeout(Math.max(0, ms - (Date.now() - t))); say(`${name}-${String(ms).padStart(5, "0")}`, await page.screenshot({ type: "jpeg", quality: 82 })); }
      await ctx.close(); return;
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(wait);
    if (code) { const r = await page.evaluate(code); if (r !== undefined) console.log("SAID", name, JSON.stringify(r).slice(0, 2000)); await page.waitForTimeout(after); }
    if (run.cost) {
      const cdp = await ctx.newCDPSession(page); await cdp.send("Performance.enable");
      const read = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value])), b = await page.locator(run.cost.sel).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, N = 120;
      await page.mouse.move(x, y); await page.mouse.down();
      const was = await read(), gaps = page.evaluate((n) => new Promise((done) => { const at = []; const step = (t) => { at.push(t); if (at.length <= n) requestAnimationFrame(step); else done(at.slice(1).map((v, i) => v - at[i])); }; requestAnimationFrame(step); }), N);
      for (let i = 1; i <= N; i++) { const u = Math.sin(i / 14); await page.mouse.move(x + run.cost.dx * u, y + run.cost.dy * u); }
      const g = (await gaps).sort((p, q) => p - q), now = await read(), per = (k) => +((now[k] - was[k]) * 1000 / N).toFixed(3);
      await page.mouse.up();
      console.log("FRAMES", name, JSON.stringify({ frames: now.Frames, script: per("ScriptDuration"), style: per("RecalcStyleDuration"), layout: per("LayoutDuration"), task: per("TaskDuration"), gapMedian: +g[g.length >> 1].toFixed(1), gap95: +g[Math.floor(g.length * 0.95)].toFixed(1) }));
    }
    say(name, await page.screenshot({ type: "jpeg", quality: 86, fullPage: full, ...(clip ? { clip } : {}) }));
    await ctx.close();
  } catch (e) { console.log("ERROR", name, String(e && e.message).slice(0, 400)); }
};
const left = [...runs];
await Promise.all(Array.from({ length: Number(process.env.LANES || 1) }, async () => { while (left.length) await one(left.shift()); }));
for (const b of Object.values(browsers)) await (await b).close();
console.log("TOOK", Math.round((Date.now() - t0) / 1000), "s");
process.exit(process.env.OUT ? 0 : 1);
