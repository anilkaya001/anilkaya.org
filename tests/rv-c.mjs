import { readFileSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright";
import { startWorker } from "./worker-server.mjs";
import { launch, walking } from "./lib/browser.mjs";

const part = (process.argv[2] || "--part=x").split("=")[1];
const T0 = Date.now();
const say = (...a) => { const t = a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "); console.log("SAID " + t); };
const pic = (name, data) => { const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FILMS = ["foundations", "ols", "mle", "logit", "did", "iv2sls", "panel", "forecast", "var", "coint", "gmm", "financial", "site"];
const COURSE = { ols: "/lab/ordinary-least-squares/", panel: "/lab/panel-fixed-random-effects/", foundations: "/lab/statistical-foundations-simulation-asymptotics/" };
const PAGES = ["/", "/lab/", COURSE.ols, "/lab/placement/", "/lab/review/", "/lab/challenge/", "/lab/projects/factor-pricing-lab/", "/articles/", "/nothing-here"];
const nameOf = (u) => (u === "/" ? "home" : u.replace(/^\/|\/$/g, "").replace(/\//g, "_").slice(0, 28));

const now = Date.parse("2026-12-22T14:20:00Z");
const day = "2026-12-22";
const QUOTE = (id, price, base, asOf, end) => ({ id, price, change: price - base, changePct: ((price - base) / base) * 100, asOf, asOfDay: day, prevClose: base, prevDay: "2026-12-21", sessionEnd: end });
let marketBody = JSON.stringify({ quotes: [], updatedAt: now });
try {
  const src = readFileSync(new URL("./market-ticker-render.mjs", import.meta.url), "utf8");
  const ids = [...new Set([...readFileSync(new URL("../assets/js/market-ticker.js", import.meta.url), "utf8").matchAll(/["'](\^[A-Z0-9.]+|XU100\.IS|000001\.SS)["']/g)].map((m) => m[1]))];
  say("market ids", ids, "fixture", src.length);
} catch (e) { say("market ids", String(e.message)); }

const HOOK = () => {
  const was = HTMLCanvasElement.prototype.getContext;
  window.__gl = 0; window.__lostGl = 0;
  HTMLCanvasElement.prototype.getContext = function (kind, o) {
    if (/^webgl/.test(kind) && o) { o = { ...o, failIfMajorPerformanceCaveat: false }; }
    const had = this.__asked; this.__asked = true;
    const g = was.call(this, kind, o);
    if (/^webgl/.test(kind) && g && !had) { window.__gl++; }
    return g;
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.__raf = {};
  window.requestAnimationFrame = (f) => {
    const line = (new Error().stack || "").split("\n").slice(2).map((l) => (/assets\/js\/([\w./-]+?\.js)/.exec(l) || [])[1]).find(Boolean) || "other";
    window.__raf[line] = (window.__raf[line] || 0) + 1;
    return raf(f);
  };
  const si = window.setInterval.bind(window);
  window.__int = [];
  window.setInterval = (f, ms, ...a) => { window.__int.push([ms, ((new Error().stack || "").split("\n").slice(2).map((l) => (/assets\/js\/([\w./-]+?\.js)/.exec(l) || [])[1]).find(Boolean)) || "other"]); return si(f, ms, ...a); };
};

const engineName = /^webkit/.test(part) ? "webkit" : /^firefox/.test(part) ? "firefox" : "chromium";
if (process.env.RV_GATE) await (await import(process.env.RV_GATE)).slot({ wait: 900, name: "rv-c " + part });
const engineName0 = /^webkit/.test(part) ? "webkit" : "";
const server = /^perf|^webkit/.test(part) || process.env.RV_BASE ? null : await startWorker();
const DISK = engineName0 === "webkit";
const BASE = DISK ? "https://example.test" : process.env.RV_BASE || (server ? server.baseURL : "");
const browser = /^perf/.test(part) ? null : engineName === "webkit" ? await webkit.launch() : engineName === "firefox" ? await firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disabled": false } }) : await launch({ ...walking({ args: GL }), ignoreDefaultArgs: ["--disable-back-forward-cache"] });

async function open({ w = 1440, h = 900, dpr = 1, touch = false, motion = true, forced = false, scheme = "dark", contrast = false, transparency = false, hook = true, script = true, zoomed = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, ...(engineName === "firefox" ? {} : { isMobile: touch }), hasTouch: touch, reducedMotion: motion ? "no-preference" : "reduce", forcedColors: forced ? "active" : "none", colorScheme: scheme, timezoneId: "Europe/Istanbul", locale: "en-US", javaScriptEnabled: script });
  const page = await ctx.newPage(), errs = [];
  page.on("pageerror", (e) => errs.push("error " + String(e.message).slice(0, 220)));
  page.on("console", (m) => { if (m.type() === "error") errs.push("console " + m.text().slice(0, 220)); });
  if (DISK) {
    const { existsSync, statSync } = await import("node:fs"), path = (await import("node:path")).default, root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
    const { COURSE_TOPICS } = await import("../shared/course-seo.js"), home = new Map(COURSE_TOPICS.map((t) => [t.path, "lab/course.html"]));
    const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json", ".csv": "text/csv" };
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== BASE) return r.abort();
      if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 200, contentType: "application/json", body: u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}' });
      let key = home.get(u.pathname) || decodeURIComponent(u.pathname).slice(1);
      if (existsSync(path.join(root, key)) && statSync(path.join(root, key)).isDirectory()) key = path.join(key, "index.html");
      if (!key || !existsSync(path.join(root, key))) return r.fulfill({ status: 404, contentType: MIME[".html"], body: readFileSync(path.join(root, "404.html")) });
      return r.fulfill({ status: 200, contentType: MIME[path.extname(key)] || "application/octet-stream", body: readFileSync(path.join(root, key)) });
    });
  }
  if (hook && script) await page.addInitScript(HOOK);
  if (contrast) await page.emulateMedia({ contrast: "more" });
  let cdp = null;
  if (engineName === "chromium") {
    cdp = await ctx.newCDPSession(page);
    if (transparency) await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  }
  const go = async (u, after = 1200) => { const r = await page.goto(BASE + u, { waitUntil: "load" }); await page.evaluate(() => document.fonts.ready.then(() => 0)).catch(() => 0); await page.waitForTimeout(after); return r; };
  const shot = async (name, o = {}) => { try { pic(name, await page.screenshot({ type: "jpeg", quality: 80, ...o })); } catch (e) { say("no picture", name, String(e.message).slice(0, 120)); } };
  return { ctx, page, errs, cdp, go, shot };
}
const film = async (page, id, at, o = {}) => {
  await page.evaluate(async ([id, at]) => { if (!window.Light) await new Promise((ok) => { const s = document.createElement("script"); const other = [...document.scripts].map((x) => x.src).find((x) => /assets\/js\/site\.js/.test(x)); s.src = other.replace("site.js", "light.js"); s.onload = ok; s.onerror = ok; document.head.append(s); }); window.Light.play(id, { at }); }, [id, at]);
  await page.waitForFunction(() => { const d = document.querySelector("dialog.fm"); return d && d.dataset.state === "on"; }, null, { timeout: o.timeout || 20000 });
};
const state = (page) => page.evaluate(() => { const s = window.Light && window.Light.state(), d = document.querySelector("dialog.fm"); const q = (c) => d && d.querySelector(c); return s ? { on: s.on, film: s.film, i: s.i, pic: s.picture, paused: s.paused, grab: s.grab, ms: Math.round(s.ms), flying: s.flying, said: q(".fm-say") && q(".fm-say").dataset.said, line: q(".fm-line") && Number(getComputedStyle(q(".fm-line")).opacity).toFixed(2), hint: q(".fm-hint") && q(".fm-hint").textContent, btn: q(".is-pause") && q(".is-pause").getAttribute("aria-label"), grip: !!(q(".fm-grip") && !q(".fm-grip").hidden && q(".fm-grip").classList.contains("is-on")) } : null; });
const drag = async (cdp, a, b, steps = 6, gap = 16) => {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a[0], y: a[1] }] });
  for (let i = 1; i <= steps; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a[0] + ((b[0] - a[0]) * i) / steps, y: a[1] + ((b[1] - a[1]) * i) / steps }] }); if (gap) await wait(gap); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const tap = async (page, x, y) => page.touchscreen.tap(x, y);
const gripAt = (page) => page.evaluate(() => { const g = document.querySelector("dialog.fm .fm-grip"); if (!g || g.hidden) return null; const r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
const toTouch = async (page, id) => {
  const ids = await page.evaluate(() => window.Light.state().ids);
  const out = [];
  for (let i = 0; i < ids.length; i++) { await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), i); await page.waitForTimeout(60); if (await page.evaluate(() => { const g = document.querySelector("dialog.fm .fm-grip"); return g && !g.hidden; })) out.push(i); }
  return out;
};

const PARTS = {
  async hint() {
    for (const touch of [true, false]) {
      const o = await open(touch ? { w: 390, h: 844, dpr: 2, touch: true } : {}), { page, cdp, errs } = o;
      await o.go("/lab/");
      for (const id of ["ols", "panel"]) {
        await film(page, id, 1);
        const list = await toTouch(page, id);
        const k = list[0];
        await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), k);
        await page.waitForFunction(() => { const g = document.querySelector("dialog.fm .fm-grip"); return g && g.classList.contains("is-on"); }, null, { timeout: 12000 }).catch(() => say("grip never on"));
        await page.waitForTimeout(300);
        const g = await gripAt(page);
        if (touch) await drag(cdp, g, [g[0] + 40, g[1] - 30], 8); else { await page.mouse.move(...g); await page.mouse.down(); await page.mouse.move(g[0] + 40, g[1] - 30, { steps: 8 }); await page.mouse.up(); }
        await page.waitForTimeout(500);
        const a = await state(page);
        const h = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector("dialog.fm .fm-hint")); const b = r.getBoundingClientRect(); return [b.left, b.top, b.width, b.height, innerWidth * 0.33]; });
        await o.shot(`hint-${touch ? "m" : "d"}-${id}`);
        const x = h[0] + h[2] / 2, y = h[1] + h[3] / 2;
        if (touch) await tap(page, x, y); else await page.mouse.click(x, y);
        await page.waitForTimeout(250);
        const b = await state(page);
        say("hint", touch ? "phone" : "desk", id, "touch pictures", list, "before", { i: a.i, hint: a.hint }, "hint box", h.map(Math.round), "tapped", [Math.round(x), Math.round(y)], "after", { i: b.i, pic: b.pic }, b.i < a.i ? "WENT BACK" : b.i > a.i ? "went on" : "STAYED");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);
      }
      say("errors", errs);
      await o.ctx.close();
    }
  },
  async pause() {
    const o = await open(), { page } = o;
    await o.go("/lab/");
    await film(page, "ols", 1);
    await page.waitForTimeout(1500);
    await page.click("dialog.fm .is-pause");
    await page.waitForTimeout(300);
    say("paused at", await state(page));
    await o.shot("pause-0");
    for (const [how, act] of [["ArrowRight", () => page.keyboard.press("ArrowRight")], ["bar 4", () => page.click("dialog.fm .fm-bar:nth-child(4)")], ["tap right", () => page.mouse.click(1200, 500)]]) {
      await page.evaluate(() => document.querySelector("dialog.fm").focus());
      await act();
      await page.waitForTimeout(1800);
      say("paused, then", how, await state(page));
      await o.shot("pause-" + how.replace(/\W/g, ""));
    }
    await page.evaluate(() => { const b = [...document.querySelectorAll("dialog.fm .fm-bar")]; b[b.length - 1].click(); });
    await page.waitForTimeout(1500);
    say("paused, the end", await state(page));
    await o.shot("pause-end");
    await page.keyboard.press("Escape");
    say("errors", o.errs);
    await o.ctx.close();
  },
  async near() {
    for (const touch of [true, false]) {
      const o = await open(touch ? { w: 390, h: 844, dpr: 1, touch: true } : {}), { page } = o;
      await o.go("/lab/");
      for (const id of FILMS) {
        await film(page, id, 1);
        const list = await toTouch(page, id);
        for (const k of list) {
          await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), k);
          const ok = await page.waitForFunction(() => { const g = document.querySelector("dialog.fm .fm-grip"); return g && g.classList.contains("is-on"); }, null, { timeout: 12000 }).then(() => true, () => false);
          if (!ok) { say("near", touch ? "phone" : "desk", id, k, "handle never shows in 12 s"); continue; }
          await page.waitForTimeout(200);
          const r = await page.evaluate(() => {
            const d = document.querySelector("dialog.fm"), W = innerWidth, H = innerHeight, step = 13;
            const top = d.querySelector(".fm-top").getBoundingClientRect().bottom;
            let all = 0, eaten = 0, right = 0, rightEaten = 0;
            for (let y = top + step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
              const at = document.elementFromPoint(x, y);
              if (!at || at.closest("button, a, .fm-text")) continue;
              all++; const far = x >= W * 0.33; if (far) right++;
              const opt = { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 7, button: 0, isPrimary: true };
              (at.closest("dialog") ? at : d).dispatchEvent(new PointerEvent("pointerdown", opt));
              const took = d.dataset.grab === "1";
              if (took) { eaten++; if (far) rightEaten++; d.querySelector(".fm-grip").dispatchEvent(new PointerEvent("pointerup", { ...opt })); } else d.dispatchEvent(new PointerEvent("pointercancel", opt));
            }
            return { all, eaten, share: Math.round((eaten / all) * 100), right: Math.round((rightEaten / right) * 100) };
          });
          say("near", touch ? "phone" : "desk", id, "picture", k + 1, r);
        }
        await page.keyboard.press("Escape");
        await page.waitForTimeout(80);
      }
      say("errors", o.errs.slice(0, 5));
      await o.ctx.close();
    }
  },
  async key() {
    const o = await open(), { page } = o;
    await o.go("/lab/");
    await page.focus("#skyPlay");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("dialog.fm")?.dataset.state === "on");
    const order = [];
    for (let i = 0; i < 14; i++) { await page.keyboard.press("Tab"); order.push(await page.evaluate(() => { const a = document.activeElement; return (a.getAttribute("aria-label") || a.textContent || a.tagName).trim().slice(0, 40) + (a.closest("dialog.fm") ? "" : " (outside)"); })); }
    say("tab order in a film", order);
    await page.keyboard.press("Escape");
    await film(page, "ols", 1);
    const list = await toTouch(page, "ols");
    await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), list[0]);
    await page.waitForTimeout(3500);
    await page.focus("dialog.fm .fm-grip");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(400);
    say("after an arrow on the handle", await state(page), await page.evaluate(() => document.activeElement.getAttribute("aria-valuetext")));
    await o.shot("key-after-arrow");
    await page.keyboard.press("ArrowRight"); await page.waitForTimeout(100);
    say("arrow again", await state(page));
    for (const k of ["Enter", "Space", "Space"]) { await page.keyboard.press(k); await page.waitForTimeout(500); say("then", k, await state(page)); }
    await page.waitForTimeout(9000);
    say("nine seconds later", await state(page), await page.evaluate(() => document.activeElement.className));
    await page.keyboard.press("Escape");
    say("errors", o.errs);
    await o.ctx.close();
  },
  async slow() {
    for (const kind of ["blocked", "late"]) for (const touch of [true, false]) {
      const o = await open(touch ? { w: 390, h: 844, dpr: 2, touch: true } : {}), { page, errs } = o;
      await o.go("/lab/");
      await page.route("**/assets/js/films/did.js*", async (r) => { if (kind === "blocked") return r.abort(); await wait(6000); return r.continue(); });
      await page.evaluate(() => window.__saidNow = []);
      await page.evaluate(() => new MutationObserver((l) => { for (const m of l) { const t = m.target.nodeType === 3 ? m.target.parentElement : m.target; const live = t && t.closest && t.closest("[role=status],[aria-live]"); if (live) window.__saidNow.push(live.textContent.slice(0, 120)); } }).observe(document, { subtree: true, childList: true, characterData: true }));
      await page.evaluate(() => { document.querySelector('.lb-play[data-play="did"]').scrollIntoView({ block: "center" }); });
      await page.waitForTimeout(400);
      const at = await page.evaluate(() => { const r = document.querySelector('.lb-play[data-play="did"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      if (touch) await tap(page, ...at); else await page.mouse.click(...at);
      await page.waitForTimeout(1500);
      const look = () => page.evaluate(() => { const d = document.querySelector("dialog.fm"); return d ? { state: d.dataset.state, label: d.getAttribute("aria-label"), words: d.innerText.replace(/\s+/g, " ").trim().slice(0, 160), buttons: [...d.querySelectorAll("button")].filter((b) => b.checkVisibility()).map((b) => b.getAttribute("aria-label") || b.textContent) } : "no dialog"; });
      say("film", kind, touch ? "phone" : "desk", "1.5 s after the press", await look(), "said", await page.evaluate(() => window.__saidNow));
      await o.shot(`slow-${kind}-${touch ? "m" : "d"}`);
      const n0 = errs.length;
      if (touch) await tap(page, 300, 500); else await page.mouse.click(900, 500);
      await page.waitForTimeout(200); say("tap:", errs.slice(n0));
      const n1 = errs.length; await page.keyboard.press("ArrowRight"); await page.waitForTimeout(150); say("ArrowRight:", errs.slice(n1));
      const n2 = errs.length; await page.keyboard.press("Space"); await page.waitForTimeout(150); say("Space:", errs.slice(n2), await look());
      const n3 = errs.length; await page.evaluate(() => document.querySelector("dialog.fm .is-text").click()); await page.waitForTimeout(200); say("Read as text:", errs.slice(n3), await look());
      await o.shot(`slow-${kind}-${touch ? "m" : "d"}-text`);
      if (kind === "late") { await page.waitForTimeout(5500); say("when it has come", await look(), await state(page)); await o.shot(`slow-${kind}-${touch ? "m" : "d"}-came`); }
      if (touch) { await drag(o.cdp, [200, 300], [205, 520], 6); await page.waitForTimeout(300); say("a swipe down closes:", await look()); }
      if (await page.evaluate(() => !!document.querySelector("dialog.fm"))) { await page.click("dialog.fm .is-close"); await page.waitForTimeout(200); say("the close button closes:", await look()); }
      say("all errors", [...new Set(errs)]);
      await o.ctx.close();
    }
    const o = await open(), { page, errs } = o;
    await o.go("/lab/");
    await page.route("**/assets/js/films/did.js*", async (r) => { await wait(3000); return r.continue(); });
    await page.evaluate(() => document.querySelector('.lb-play[data-play="did"]').click());
    await page.waitForTimeout(500);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await page.evaluate(() => document.querySelector('.lb-play[data-play="ols"]').click());
    await page.waitForTimeout(1500);
    say("opened did (slow), closed, opened ols:", await state(page), "dialogs", await page.evaluate(() => document.querySelectorAll("dialog.fm").length));
    await page.waitForTimeout(3500);
    say("five seconds on:", await state(page), await page.evaluate(() => [document.querySelector(".fm-name").textContent, document.querySelector("dialog.fm").getAttribute("aria-label")]));
    await o.shot("slow-two-films");
    say("errors", errs);
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    await page.evaluate(() => document.querySelector('.lb-play[data-play="mle"]').click());
    await page.keyboard.press("Escape");
    await page.waitForTimeout(50);
    await page.evaluate(() => document.querySelector('.lb-play[data-play="mle"]').click());
    await page.waitForTimeout(2500);
    say("same film opened twice while it came:", await state(page), "gl", await page.evaluate(() => window.__gl), "errors", errs);
    await o.ctx.close();
  },
  async rest() {
    for (const touch of [false, true]) {
      for (const u of PAGES) {
        const o = await open(touch ? { w: 390, h: 844, dpr: 2, touch: true } : {}), { page } = o;
        await o.go(u, 5000);
        const read = async (ms) => { await page.evaluate(() => { window.__raf = {}; }); await page.waitForTimeout(ms); return page.evaluate(() => ({ raf: window.__raf, anim: document.getAnimations().filter((a) => a.playState === "running").map((a) => (a.animationName || a.transitionProperty || "x") + ":" + ((a.effect && a.effect.target && (a.effect.target.id || a.effect.target.className)) || "").toString().slice(0, 30)).slice(0, 6), int: window.__int })); };
        say("rest", touch ? "phone" : "desk", u, await read(3000));
        await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
        await page.waitForTimeout(400);
        say("hidden", touch ? "phone" : "desk", u, (await read(1500)).raf);
        await page.evaluate(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); });
        if (o.errs.length) say("errors", u, o.errs.slice(0, 4));
        await o.ctx.close();
      }
    }
    for (const u of ["/", "/lab/"]) {
      const o = await open(), { page } = o;
      await o.go(u, 3000);
      await film(page, "ols", 1);
      await page.waitForTimeout(1500);
      const read = async (ms) => { await page.evaluate(() => { window.__raf = {}; }); await page.waitForTimeout(ms); return page.evaluate(() => window.__raf); };
      say("film plays over", u, await read(2000));
      await page.click("dialog.fm .is-pause"); await page.waitForTimeout(600);
      say("film paused over", u, await read(2000));
      await page.click("dialog.fm .is-pause"); await page.waitForTimeout(100);
      await page.mouse.move(1000, 450); await page.mouse.down(); await page.waitForTimeout(700);
      say("film held over", u, await read(1500));
      await page.mouse.up();
      await page.evaluate(() => { const b = [...document.querySelectorAll("dialog.fm .fm-bar")]; b[b.length - 1].click(); });
      await page.waitForTimeout(4500);
      say("the end over", u, await read(2000), await state(page));
      const list = await toTouch(page, "ols");
      await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), list[0]);
      await page.waitForTimeout(4000);
      await page.focus("dialog.fm .fm-grip"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(2500);
      say("after the hand let go over", u, await read(2000), await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").map((a) => a.animationName || a.transitionProperty)));
      await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
      await page.waitForTimeout(300);
      say("hidden tab with a film over", u, await read(1500));
      await o.ctx.close();
    }
  },
  async keys() {
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true], [320, 256, true]]) for (const u of PAGES) {
      const o = await open({ w, h, touch }), { page } = o;
      await o.go(u, 1500);
      const list = [];
      let first = null;
      for (let i = 0; i < 90; i++) {
        await page.keyboard.press("Tab");
        await page.waitForTimeout(w === 1440 ? 25 : 40);
        const r = await page.evaluate(() => {
          const a = document.activeElement; if (!a || a === document.body || a === document.documentElement) return null;
          if (!a.dataset.rvId) a.dataset.rvId = String((window.__rv = (window.__rv || 0) + 1));
          const b = a.getBoundingClientRect(), cs = getComputedStyle(a);
          const x = Math.min(innerWidth - 1, Math.max(0, b.left + b.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, b.top + b.height / 2));
          const inside = b.top < innerHeight && b.bottom > 0 && b.left < innerWidth && b.right > 0;
          const pts = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.8], [0.5, 0.1], [0.5, 0.9]].map(([p, q]) => [b.left + b.width * p, b.top + b.height * q]);
          let seen = 0, over = "";
          for (const [px, py] of pts) { if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) continue; const e = document.elementFromPoint(px, py); if (e && (a.contains(e) || e.contains(a) || (a.labels && [...a.labels].some((l) => l.contains(e))))) seen++; else if (e) over = (e.className && e.className.toString().slice(0, 30)) || e.tagName; }
          const ring = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
          return { id: a.dataset.rvId, n: (a.getAttribute("aria-label") || a.innerText || a.value || a.placeholder || a.id || a.tagName).replace(/\s+/g, " ").trim().slice(0, 44), role: a.getAttribute("role") || a.tagName.toLowerCase(), ring: ring ? cs.outlineWidth + " " + cs.outlineColor : cs.boxShadow !== "none" ? "shadow" : "NONE", inside, seen, over, box: [b.left, b.top, b.width, b.height].map(Math.round) };
        });
        if (!r) { list.push(null); if (list.filter((x) => !x).length > 1) break; continue; }
        if (first === null) first = r.id; else if (r.id === first) break;
        list.push(r);
      }
      const bad = list.filter((r) => r && (!r.inside || r.seen === 0 || r.ring === "NONE"));
      say("keys", `${w}x${h}`, u, list.filter(Boolean).length, "stops; problems", bad.length, bad.slice(0, 14));
      if (w === 1440) say("order", u, list.filter(Boolean).map((r) => r.n + " [" + r.role + "]").join(" > ").slice(0, 2600));
      if (o.errs.length) say("errors", u, o.errs.slice(0, 4));
      await o.ctx.close();
    }
  },
  async live() {
    const spy = () => { window.__heard = []; const see = (l) => { const done = new Set(); for (const m of l) { const t = m.target.nodeType === 3 ? m.target.parentElement : m.target; const live = t && t.closest && t.closest("[role=status],[role=alert],[aria-live],output"); if (live && !done.has(live)) { done.add(live); window.__heard.push([Math.round(performance.now()), live.id || live.className, live.innerText.replace(/\s+/g, " ").trim().slice(0, 400), live.innerText.length]); } } }; new MutationObserver(see).observe(document, { subtree: true, childList: true, characterData: true }); };
    const o = await open(), { page } = o;
    await page.addInitScript(spy);
    await o.go("/", 1500);
    await page.mouse.move(400, 400); for (let i = 0; i < 40; i++) await page.mouse.move(400 + i * 12, 400 + Math.sin(i / 4) * 80, { steps: 2 });
    await page.waitForTimeout(800);
    say("front page, pointer moves: heard", await page.evaluate(() => window.__heard));
    await page.focus("#youGrip"); for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
    say("grip value", await page.evaluate(() => { const g = document.querySelector("#youGrip"); return [g.getAttribute("aria-valuenow"), g.getAttribute("aria-valuetext"), g.getAttribute("aria-orientation")]; }));
    await o.go("/lab/", 1500);
    await page.evaluate(() => { window.__heard = []; });
    await film(page, "ols", 1);
    await page.waitForTimeout(20000);
    say("a film left alone for 20 s: heard", await page.evaluate(() => window.__heard), await state(page));
    await page.evaluate(() => { window.__heard = []; });
    const list = await toTouch(page, "ols");
    await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), list[0]);
    await page.waitForTimeout(3500);
    await page.evaluate(() => { window.__heard = []; });
    await page.focus("dialog.fm .fm-grip"); for (let i = 0; i < 5; i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(80); }
    say("handle by keys: heard", await page.evaluate(() => window.__heard), await page.evaluate(() => { const g = document.querySelector("dialog.fm .fm-grip"); return [...g.attributes].map((a) => a.name + "=" + a.value).join("; "); }));
    await page.evaluate(() => { window.__heard = []; const b = [...document.querySelectorAll("dialog.fm .fm-bar")]; b[b.length - 1].click(); });
    await page.waitForTimeout(1500);
    say("the last picture: heard", await page.evaluate(() => window.__heard), await page.evaluate(() => document.querySelector("dialog.fm .fm-sr").textContent));
    await page.keyboard.press("Escape");
    await page.evaluate(() => { window.__heard = []; });
    const sky = await page.evaluate(() => { const s = document.querySelector("#sky [tabindex='0'], #sky button, #sky [role]"); if (s) s.focus(); return document.activeElement.outerHTML.slice(0, 300); });
    say("sky focus", sky);
    for (let i = 0; i < 6; i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(120); }
    say("arrows over the sky: heard", await page.evaluate(() => window.__heard));
    await page.evaluate(() => { window.__heard = []; });
    await page.fill("#courseSearch", "panel"); await page.waitForTimeout(500);
    say("search: heard", await page.evaluate(() => window.__heard));
    await o.go("/lab/placement/", 1500);
    await page.evaluate(() => { window.__heard = []; });
    await page.click("#placementStartFallback, .placement-primary"); await page.waitForTimeout(900);
    say("placement begins: heard", await page.evaluate(() => window.__heard), "focus", await page.evaluate(() => document.activeElement.outerHTML.slice(0, 160)));
    await page.evaluate(() => { window.__heard = []; });
    await page.keyboard.press("1"); await page.waitForTimeout(700);
    say("answer 1: heard", await page.evaluate(() => window.__heard), "focus", await page.evaluate(() => document.activeElement.outerHTML.slice(0, 160)));
    await o.shot("live-place-1");
    await page.evaluate(() => { window.__heard = []; });
    await page.keyboard.press("Enter"); await page.waitForTimeout(900);
    say("Enter: heard", await page.evaluate(() => window.__heard), "focus", await page.evaluate(() => document.activeElement.outerHTML.slice(0, 160)));
    await o.shot("live-place-2");
    say("errors", o.errs);
    await o.ctx.close();
  },
};
Object.assign(PARTS, (await import("./rv-c2.mjs")).parts({ open, film, state, say, pic, tap, drag, gripAt, toTouch, wait, PAGES, FILMS, COURSE, nameOf, engineName, BASE, browser, GL, HOOK }));

const run = PARTS[part.replace(/^(webkit|firefox).*$/, "engine")];
if (!run) { say("no part", part); process.exit(1); }
try { await run(); } catch (e) { say("BROKE", String((e && e.stack) || e).slice(0, 1200)); }
if (browser) await browser.close().catch(() => 0);
if (server) await server.stop().catch(() => 0);
console.log("TOOK", Math.round((Date.now() - T0) / 1000), "s");
process.exit(1);
