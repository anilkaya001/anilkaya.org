import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import * as pw from "playwright";
const part = Number((process.argv[2] || "--part=1").split("=")[1]), ROOT = new URL("../", import.meta.url), HOST = "https://lab.test";
const { parts, mocks } = JSON.parse(readFileSync(new URL("course-look.json", import.meta.url), "utf8")), jobs = parts[part - 1] || [];
const SIZES = { d: [1440, 900], w: [2560, 1440], m: [390, 844], t: [1024, 768], s: [320, 640] };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
const say = (name, data) => { const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
const browser = await pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const t0 = Date.now();
const measure = () => {
  const out = [], stage = document.querySelector("#cStage"), wide = Math.round(document.body.getBoundingClientRect().width), seen = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== "hidden" && !n.closest(".visually-hidden,[hidden]");
  const said = (n) => (n.tagName.toLowerCase() + (n.className && typeof n.className === "string" ? "." + n.className.split(" ")[0] : "") + " " + (n.textContent || "").trim().slice(0, 50));
  const over = document.documentElement.scrollWidth - wide; if (over > 0) out.push("page wider by " + over); if (Math.abs(wide - W0) > (matchMedia("(pointer: coarse)").matches ? 0 : 16)) out.push("body is " + wide + " in a window of " + W0);
  const scroller = (n) => { for (let p = n; p && p !== stage; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return p; return null; };
  let bad = 0;
  for (const n of stage.querySelectorAll("p,li,h2,h3,h4,table,pre,.mx,.quiz__choice,button,select,input,summary,figcaption,.plot,svg.plot__svg")) {
    if (!seen(n) || bad > 5) continue; const r = n.getBoundingClientRect(); if (!r.width) continue;
    if ((r.right > wide + 1 || r.left < -1) && !scroller(n)) { out.push("leaves the window " + Math.round(r.left) + " to " + Math.round(r.right) + ": " + said(n)); bad++; continue; }
    const host = n.closest(".stage__guide,.stage__work,.stage__ask,.stage__solo"); if (host && host.getBoundingClientRect().width && !n.closest(".cell") && !scroller(n)) { const h = host.getBoundingClientRect(); if (r.right > h.right + 3) { out.push("leaves its column by " + Math.round(r.right - h.right) + ": " + said(n)); bad++; } }
  }
  for (const n of stage.querySelectorAll(".mx use")) { const id = (n.getAttribute("href") || n.getAttribute("xlink:href") || "").slice(1); if (id && !document.getElementById(id)) { out.push("glyph missing " + id); break; } }
  const walk = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  for (let t; (t = walk.nextNode());) { const p = t.parentElement; if (!p || p.closest("code,pre,textarea,script,style,.cell,.challenge-answer")) continue; const x = t.nodeValue; const m = /\\[a-zA-Z]+|\$[^\s\d]|undefined|\bNaN\b|\[object|&[a-z]+;|\]\(|\*\*/.exec(x); if (m && seen(p)) out.push("raw text " + JSON.stringify(x.slice(Math.max(0, m.index - 20), m.index + 30))); }
  const levels = [...document.querySelectorAll("h1,h2,h3,h4,h5")].filter(seen).map((n) => Number(n.tagName[1])); levels.forEach((n, i) => { if (i && n > levels[i - 1] + 1) out.push("heading skips from " + levels[i - 1] + " to " + n); });
  const ids = {}; for (const n of document.querySelectorAll("[id]")) ids[n.id] = (ids[n.id] || 0) + 1; const twice = Object.keys(ids).filter((k) => ids[k] > 1); if (twice.length) out.push("id twice " + twice.slice(0, 3));
  const touch = stage.querySelector(".stage__touch"), guide = stage.querySelector(".stage__guide,.stage__text"); if (touch && guide && seen(touch) && !guide.contains(touch)) { const a = touch.getBoundingClientRect(), b = guide.getBoundingClientRect(); if (a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2) out.push("the figure lies on the words"); }
  for (const n of stage.querySelectorAll(".quiz__choice,.stage__kicker,.control__label,h2,.match-lab__rows *,.bk__t")) if (seen(n) && n.scrollWidth > n.clientWidth + 1 && /hidden|clip/.test(getComputedStyle(n).overflowX)) out.push("cut " + said(n));
  if (matchMedia("(pointer: coarse)").matches) for (const n of stage.querySelectorAll("button,select,summary,input:not([type=range]):not([type=radio]):not([type=checkbox])")) if (seen(n)) { const r = n.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5)) { out.push("small " + Math.round(r.width) + "x" + Math.round(r.height) + " " + said(n)); break; } }
  const words = (stage.querySelector(".stage__text") || stage).textContent.trim().split(/\s+/).length;
  return { out: [...new Set(out)].slice(0, 7), tall: Math.round(document.documentElement.scrollHeight), words, title: (stage.querySelector("h2") || {}).textContent, kind: (stage.querySelector(".stage__kicker") || {}).textContent };
};
for (const { course, size, n } of jobs) {
  const [w, h] = SIZES[size], touch = size === "m" || size === "s", ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, reducedMotion: "reduce" });
  const page = await ctx.newPage(), errs = [];
  page.on("pageerror", (e) => errs.push("E " + String(e.message).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errs.push("C " + m.text().slice(0, 160)); });
  await page.route("**/*", (route) => {
    const at = new URL(route.request().url());
    if (at.origin !== HOST) return route.abort();
    if (at.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    const file = decodeURIComponent(at.pathname).replace(/^\//, "").replace(/\/$/, "/index.html");
    if (mocks[file]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mocks[file]) });
    const to = new URL(file, ROOT);
    return existsSync(to) ? route.fulfill({ status: 200, contentType: TYPES[extname(file)] || "application/octet-stream", body: readFileSync(to) }) : route.fulfill({ status: 404, contentType: "text/plain", body: "none" });
  });
  await page.goto(HOST + "/lab/course.html?m=" + course + "#s0", { waitUntil: "load", timeout: 40000 });
  await page.waitForFunction(() => /\d/.test((document.querySelector("#cPos") || {}).textContent || ""), null, { timeout: 20000 }); await page.evaluate(() => document.fonts.ready);
  let shots = 0, longest = null; const took = [];
  for (let i = 0; i < n; i++) {
    if (i) {
      const ms = await page.evaluate(() => new Promise((done) => { const was = document.querySelector("#cPos").textContent, a = performance.now(); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true })); const look = () => { if (document.querySelector("#cPos").textContent !== was) requestAnimationFrame(() => done(performance.now() - a)); else if (performance.now() - a > 4000) done(-1); else requestAnimationFrame(look); }; look(); }));
      took.push(ms); if (ms < 0) { console.log("SCAN", course, size, i, "THE KEY DID NOT TURN THE PAGE", JSON.stringify(errs.slice(-2))); break; }
    }
    await page.waitForTimeout(260); const errsAt = errs.length;
    const got = await page.evaluate("(" + measure.toString().replaceAll("W0", String(w)) + ")()");
    if (/read/i.test(got.kind || "") && (!longest || got.tall > longest.tall)) longest = { i, tall: got.tall, words: got.words, title: got.title };
    if (got.out.length || errsAt) { console.log("SCAN", course, size, i, JSON.stringify(got.title), JSON.stringify(got.kind), JSON.stringify(got.out), errs.splice(0).slice(0, 3).join(" | ")); if (got.out.length && shots < 5) { shots++; say(`${course}${i}-${size}`, await page.screenshot({ type: "jpeg", quality: 72, fullPage: true })); } }
  }
  took.sort((a, b) => a - b); console.log("SCAN", course, size, "read", n, "next lesson ms median", Math.round(took[took.length >> 1]), "p95", Math.round(took[Math.floor(took.length * 0.95)]), "most", Math.round(took[took.length - 1]), "longest", JSON.stringify(longest));
  await ctx.close();
}
await browser.close();
console.log("TOOK", Math.round((Date.now() - t0) / 1000), "s");
process.exit(1);
