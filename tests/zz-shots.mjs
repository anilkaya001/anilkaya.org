import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { COURSE_TOPICS } from "../shared/course-seo.js";
import * as PAGES from "../shared/flows-pages.js";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json", ".csv": "text/csv" };
const slugs = new Map(COURSE_TOPICS.map((t) => [`/lab/${t.slug}/`, "lab/course.html"]));
const door = { "/flows/about/": PAGES.designShell(PAGES.aboutPage(), true), "/flows/": PAGES.designShell(PAGES.loginPage(), true), "/flows/x/": PAGES.designShell(PAGES.notFoundPage(), true) };
const server = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  if (door[u.pathname]) { r.writeHead(200, { "content-type": MIME[".html"] }); return r.end(door[u.pathname]); }
  if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "content-type": "application/json" }); return r.end(u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}'); }
  let f = path.join(ROOT, slugs.get(u.pathname) || decodeURIComponent(u.pathname));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  r.end(fs.readFileSync(f));
});
await new Promise((go) => server.listen(0, "127.0.0.1", go));
const at = "http://127.0.0.1:" + server.address().port, browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const LONG = "(() => { const el = document.getElementById('roomLabPlay'); el.textContent = [...window.Light.ideas].map((q) => q.title).sort((a, b) => b.length - a.length)[0]; })()", lab = (size) => ["/", size, { go: "roomLab", until: "document.getElementById('roomSky').dataset.ready==='1' && document.getElementById('roomLabPlay').dataset.ready==='1'", then: LONG }];
const JOBS = {
  "h-lab": lab([844, 390]), "r-lab": lab([780, 360]), "p-lab": lab([932, 430]), "q-lab": lab([667, 375]),
  "q-rest": ["/", [667, 375]], "v-rest": ["/", [640, 360]], "n-rest": ["/", [375, 667]], "o-rest": ["/", [360, 740]],
  "c-14": ["/lab/ordinary-least-squares/", [390, 844], { motion: true, wait: 2500, scroll: 14 }], "c-30": ["/lab/ordinary-least-squares/", [390, 844], { motion: true, wait: 2500, scroll: 30 }],
  "a-m": ["/flows/about/", [390, 844]], "a-end": ["/flows/about/", [1440, 900], { scroll: 99999 }], "x-m": ["/flows/x/", [390, 844]], "t-m": ["/articles/", [390, 844], { scroll: 260 }],
};
for (const [name, [url, size, o = {}]] of Object.entries(JOBS)) {
  const small = Math.min(...size) < 500, c = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: small ? 1.6 : 1, hasTouch: small, isMobile: small, reducedMotion: o.motion ? "no-preference" : "reduce" }), p = await c.newPage();
  try {
    await p.goto(at + url, { waitUntil: "load", timeout: 60000 });
    await p.waitForTimeout(o.wait || 1500);
    if (o.go) { await p.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: "instant" }), o.go); await p.waitForFunction(o.until, null, { timeout: 60000 }); if (o.then) await p.evaluate(o.then); await p.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: "instant" }), o.go); await p.waitForTimeout(1800); }
    if (o.scroll) { await p.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), o.scroll); await p.waitForTimeout(700); }
    const s = (await p.screenshot({ type: "jpeg", quality: 62 })).toString("base64");
    for (let i = 0; i < s.length; i += 3000) console.log(`@@${name}|${String(i / 3000).padStart(4, "0")}|${s.slice(i, i + 3000)}`);
    console.log(`@@${name}|done|${s.length}`);
  } catch (e) { console.log("@@fail " + name + " " + String(e.message).slice(0, 200)); }
  await c.close();
}
await browser.close();
server.close();
