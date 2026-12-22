import { chromium, webkit } from "playwright";
import { existsSync, statSync, readFileSync } from "node:fs";
import path from "node:path";
const [what, ...given] = process.argv.slice(2);
const HERE = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const roots = given.length ? given : [HERE];
const say = (...a) => console.log("SAID", ...a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))));
const t0 = Date.now();
if (process.env.RV_GATE) await (await import(process.env.RV_GATE)).slot({ wait: 1500, name: "rv-c3 " + what });
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json" };
const BASE = "https://example.test";
const pics = (name, buf) => { const text = buf.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
async function open(browser, root, o) {
  const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.dpr || 1, isMobile: !!o.touch, hasTouch: !!o.touch, forcedColors: o.forced ? "active" : "none", colorScheme: "dark", timezoneId: "Europe/Istanbul", locale: "en-US" });
  const page = await ctx.newPage(), errs = [];
  page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 200)));
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (o.late && !u.pathname.endsWith("/")) await new Promise((ok) => setTimeout(ok, o.late));
    if (u.origin !== BASE) return r.abort();
    if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 200, contentType: "application/json", body: u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}' });
    let key = decodeURIComponent(u.pathname).slice(1);
    if (existsSync(path.join(root, key)) && statSync(path.join(root, key)).isDirectory()) key = path.join(key, "index.html");
    if (!key || !existsSync(path.join(root, key))) return r.fulfill({ status: 404, contentType: "text/html", body: "none" });
    return r.fulfill({ status: 200, contentType: MIME[path.extname(key)] || "application/octet-stream", body: readFileSync(path.join(root, key)) });
  });
  if (o.contrast) await page.emulateMedia({ contrast: "more" });
  if (o.shifts) await page.addInitScript(() => {
    window.__cls = [];
    const nameOf = (n) => { if (!n) return "gone"; const e = n.nodeType === 1 ? n : n.parentElement; return e ? e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.className && e.className.baseVal === undefined ? "." + String(e.className).trim().split(/\\s+/).slice(0, 2).join(".") : "") : "?"; }, box = (r) => [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(",");
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls.push({ v: Math.round(e.value * 1000) / 1000, t: Math.round(e.startTime), from: e.sources.slice(0, 4).map((q) => nameOf(q.node) + " " + box(q.previousRect) + " to " + box(q.currentRect)) }); }).observe({ type: "layout-shift", buffered: true });
  });
  if (o.count) await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__n = 0; window.requestAnimationFrame = (f) => { window.__n++; return raf(f); }; });
  await page.goto(BASE + (o.url || "/"), { waitUntil: "load" });
  return { ctx, page, errs };
}
const look = (page) => page.evaluate(() => {
  const cv = document.querySelector("#field"), t = document.querySelector("#truth"), g = document.querySelector("#youGrip"), r = g && g.getBoundingClientRect(), c = g && getComputedStyle(g);
  const last = [...document.querySelectorAll(".hero *")].map((e) => e.getBoundingClientRect().bottom).sort((a, b) => b - a)[0], day = document.querySelector(".day").getBoundingClientRect().top;
  return { picture: cv ? (cv.hidden ? "hidden" : cv.dataset.light || "no light") : null, words: t ? (t.hidden ? "hidden" : t.innerText.replace(/\s+/g, " ").trim()) : null, slider: g ? { hidden: g.hidden, display: c.display, tab: g.tabIndex, now: g.getAttribute("aria-valuenow"), text: g.getAttribute("aria-valuetext"), at: [Math.round(r.left), Math.round(r.top)] } : null, empty: Math.round(day - last), high: innerHeight };
});
if (what === "plain") {
  const browser = await chromium.launch({ ...(process.env.PW_CHROMIUM_PATH ? { executablePath: existsSync(process.env.PW_CHROMIUM_PATH) && statSync(process.env.PW_CHROMIUM_PATH).isFile() ? process.env.PW_CHROMIUM_PATH : undefined } : {}), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const root of roots) for (const size of [{ w: 390, h: 844, touch: true }, { w: 1440, h: 900 }]) for (const mode of [{}, { contrast: true }, { forced: true }]) {
    const { ctx, page, errs } = await open(browser, root, { ...size, ...mode }), name = [path.basename(root), size.w, mode.contrast ? "more contrast" : mode.forced ? "forced colours" : "as it is"].join(" ");
    await page.waitForTimeout(4500);
    say(name, await look(page));
    const names = [];
    let met = false;
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press("Tab");
      const n = await page.evaluate(() => { const a = document.activeElement; return a.id === "youGrip" ? "SLIDER " + a.getAttribute("aria-label") : (a.getAttribute("aria-label") || a.textContent || a.tagName).replace(/\s+/g, " ").trim().slice(0, 24); });
      names.push(n);
      if (n.startsWith("SLIDER")) { met = true; break; }
    }
    if (met) {
      const a = await look(page);
      for (let i = 0; i < 6; i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(80); }
      await page.waitForTimeout(1500);
      const b = await look(page);
      say("   Tab meets it as stop", names.length, "six arrows:", a.slider.now, "to", b.slider.now, "text", b.slider.text, "words", b.words);
      if (!mode.contrast && !mode.forced) {} else pics(["plain", path.basename(root) === "o-site-r" ? "r" : "n", size.w, mode.contrast ? "more" : "forced"].join("-"), await page.screenshot({ type: "jpeg", quality: 60 }));
    } else say("   Tab does not meet it:", names);
    if (errs.length) say("   errors", errs.slice(0, 3));
    await ctx.close();
  }
  await browser.close();
}
if (what === "wkhome") {
  const browser = await webkit.launch();
  for (const root of roots) for (const size of [{ w: 390, h: 844, touch: true, dpr: 2 }, { w: 390, h: 844, touch: true, dpr: 3 }, { w: 1440, h: 900, dpr: 1 }]) {
    const { ctx, page, errs } = await open(browser, root, size), t1 = Date.now();
    for (const at of [2500, 5000, 9000, 15000, 24000]) {
      await page.waitForTimeout(Math.max(0, at - (Date.now() - t1)));
      const s = await page.evaluate(() => { const f = document.querySelector("#field"); const st = f && f.field && f.field.state(); return st && { light: st.light, age: Math.round(st.age * 100) / 100, frames: st.frames, me: st.me }; });
      say("webkit front page", size.w, "x" + size.dpr, "after", ((Date.now() - t1) / 1000).toFixed(1), "s", s, (await look(page)).words);
      if (at === 5000 || at === 24000) pics(`wkhome-${size.w}-${size.dpr}-${at / 1000}`, await page.screenshot({ type: "jpeg", quality: 60 }));
    }
    if (errs.length) say("errors", errs.slice(0, 3));
    await ctx.close();
  }
  await browser.close();
}
if (what === "rest") {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}) });
  for (const root of roots) for (const size of [{ w: 390, h: 844, touch: true }, { w: 1440, h: 900 }]) for (const url of ["/lab/", "/articles/"]) {
    const { ctx, page, errs } = await open(browser, root, { ...size, url, count: true }), rows = [];
    for (let k = 0; k < 7; k++) { await page.evaluate(() => { window.__n = 0; }); await page.waitForTimeout(5000); rows.push(await page.evaluate(() => window.__n)); }
    say("frames asked in each five seconds", path.basename(root), size.w, url, rows.join(" "), errs.length ? errs.slice(0, 2) : "");
    if (size.w === 390) pics("rest-" + url.replace(/\W/g, ""), await page.screenshot({ type: "jpeg", quality: 70 }));
    await ctx.close();
  }
  await browser.close();
}
if (what === "shift") {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}) });
  for (const root of roots) for (const size of [{ w: 1440, h: 900 }, { w: 1280, h: 720 }, { w: 390, h: 844, touch: true }]) for (const url of ["/lab/projects/factor-pricing-lab/", "/lab/projects/fx-volatility-risk/", "/lab/projects/macro-forecasting-desk/", "/lab/review/"]) {
    const { ctx, page } = await open(browser, root, { ...size, url, shifts: true, late: 50 });
    await page.waitForTimeout(5000);
    const r = await page.evaluate(() => window.__cls);
    say("layout shift", path.basename(root), size.w, url, "sum", Math.round(r.reduce((a, b) => a + b.v, 0) * 1000) / 1000, r.filter((x) => x.v > 0.004).map((x) => [x.v, x.t, x.from]));
    await ctx.close();
  }
  await browser.close();
}
say("done in", Math.round((Date.now() - t0) / 1000), "s");
process.exit(1);
