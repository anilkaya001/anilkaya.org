import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import { measureText, low } from "./lib/glass-world.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { snowOn } from "../server/routes/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const started = Date.now();
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };

const PAD_TOP = 14, SILL_TOP = 28;
const Z = Object.freeze({ page: "20", bar: "101", side: "121", sill: "99", flakes: "99" });
const SEL = ".ui-card, .ui-mod, .ftg-card, .ft-strip, .ft-rail, .ft-gchart, .fv2-destination, .fx-doc > section, .fx-doc:not(:has(> section, > .fx-doc-list)), .fx-doc-term, .flows-auth__card, .fx-bar .fx-search, .fx-bar .ak-dock-tab, .fx-bar .ui-fresh, .fx-side, .fx-tabs";

const dress = (html, snow = true) => PAGES.railShell(PAGES.snowShell(PAGES.designShell(String(html), true), snow), "fn_rail=pin");
const HOME = () => PAGES.overviewPage({ username: "anilkaya", net: true, design: true });
const MARKET = () => PAGES.marketPage({ username: "anilkaya", owner: true, scenes: true });
const ABOUT = () => PAGES.aboutPage();

async function open(browser, html, url, { viewport = { width: 1440, height: 820 }, reduced = false, forced = false, contrast = false, opaque = false, patch = null, cookie = null, seed = true, wait = true } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference", forcedColors: forced ? "active" : "none" });
  if (cookie) await ctx.addCookies([{ name: cookie[0], value: cookie[1], url: ORIGIN + "/flows/" }]);
  const page = await ctx.newPage();
  const asked = [], errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  if (contrast) await page.emulateMedia({ contrast: "more" });
  if (opaque) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  }
  const body = seed ? html.replace('id="fxSnow"', 'id="fxSnow" data-govern="off" data-seed="7"') : html;
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      asked.push(u.pathname);
      const f = path.join(ROOT, u.pathname);
      if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) {
          assert.equal(src.split(from).length, 2, "a planted build's anchor must occur exactly once in " + u.pathname + ": " + from.slice(0, 70));
          src = src.replace(from, () => to);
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
  if (wait) await page.waitForFunction(() => document.body.dataset.snow === "on", null, { timeout: 15000 });
  return { ctx, page, asked, errors };
}

const send = (page, msg) => page.evaluate((m) => document.getElementById("fxSnow").dispatchEvent(new CustomEvent("snow:ask", { detail: m })), msg);
const stats = (page) => page.evaluate(() => new Promise((res) => {
  const c = document.getElementById("fxSnow"), t = setTimeout(() => res(null), 3000);
  c.addEventListener("snow:stats", (e) => { clearTimeout(t); res(e.detail); }, { once: true });
  c.dispatchEvent(new CustomEvent("snow:ask"));
}));

const census = (page) => page.evaluate(({ SEL, PAD_TOP, SILL_TOP }) => {
  const vw = document.documentElement.clientWidth;
  const shown = (el) => {
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0 || p.hidden) return false;
    }
    return el.getClientRects().length > 0;
  };
  const held = (el, r) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const b = p.getBoundingClientRect(), scrolls = (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1) && /auto|scroll/.test(s.overflowX + s.overflowY);
      if (scrolls || r.top < b.top - 1 || r.left < b.left - 1 || r.right > b.right + 1) return true;
    }
    return false;
  };
  const panes = [];
  for (const el of document.querySelectorAll(SEL)) {
    let nested = false;
    for (let p = el.parentElement; p; p = p.parentElement) if (p.matches(SEL)) { nested = true; break; }
    if (nested || el.closest("dialog") || !shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 56 || r.height < 28 || r.right <= 0 || r.left >= vw) continue;
    const chrome = el.closest(".fx-side, .fx-bar, .fx-tabs");
    if (!chrome && held(el, r)) continue;
    panes.push({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), chrome: chrome ? (chrome.matches(".fx-side") ? "side" : "bar") : "", name: el.className.split(" ")[0] });
  }
  const caps = [...document.querySelectorAll("canvas.fx-cap")].map((c) => {
    const r = c.getBoundingClientRect(), s = getComputedStyle(c);
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), z: s.zIndex, pos: s.position, pe: s.pointerEvents, op: s.opacity, display: s.display };
  });
  const flakes = document.getElementById("fxSnow"), fs = flakes ? getComputedStyle(flakes) : null;
  return {
    panes, caps, PAD_TOP, SILL_TOP,
    flakes: fs ? { z: fs.zIndex, pos: fs.position, pe: fs.pointerEvents, op: fs.opacity, display: fs.display } : null,
    scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight, document.documentElement.clientWidth, document.documentElement.clientHeight],
    snow: document.body.dataset.snow || "", pressed: document.getElementById("fxSnowB")?.getAttribute("aria-pressed") ?? null, buttonHidden: document.getElementById("fxSnowB")?.hidden ?? null, cookie: document.cookie,
    tabs: document.querySelector(".fx-tabs")?.getClientRects().length > 0,
  };
}, { SEL, PAD_TOP, SILL_TOP });

function judge(c, label) {
  const bad = [];
  const left = c.caps.slice();
  for (const p of c.panes) {
    const at = left.findIndex((k) => Math.abs(k.x - p.x) <= 1 && Math.abs(k.y - (p.y - PAD_TOP)) <= 1 && Math.abs(k.w - p.w) <= 1);
    if (at < 0) { bad.push(`${label}: no cap on ${p.name} at ${p.x},${p.y} ${p.w}x${p.h}`); continue; }
    const k = left.splice(at, 1)[0], z = p.chrome === "side" ? Z.side : p.chrome === "bar" ? Z.bar : Z.page;
    if (k.z !== z) bad.push(`${label}: the cap on ${p.name} is at z-index ${k.z}, not ${z}`);
    if (k.pos !== (p.chrome ? "fixed" : "absolute")) bad.push(`${label}: the cap on ${p.name} is ${k.pos}`);
  }
  const sill = c.scroll[2] >= 900 && !c.tabs ? 1 : 0;
  const sills = left.filter((k) => k.pos === "fixed" && k.z === Z.sill && k.x === 0 && k.w === c.scroll[2] && Math.abs(k.y + SILL_TOP - (c.scroll[3] - 2)) <= 1);
  if (sills.length !== sill) bad.push(`${label}: ${sills.length} sills, expected ${sill}`);
  if (left.length !== sills.length) bad.push(`${label}: ${left.length - sills.length} caps sit on no pane (${left.filter((k) => !sills.includes(k)).slice(0, 3).map((k) => k.x + "," + k.y + " " + k.w + "x" + k.h).join("; ")})`);
  if (c.caps.some((k) => k.pe !== "none")) bad.push(`${label}: a cap takes pointer events`);
  if (!c.flakes || c.flakes.pe !== "none" || c.flakes.pos !== "fixed" || c.flakes.z !== Z.flakes) bad.push(`${label}: the flake layer is ${JSON.stringify(c.flakes)}`);
  if (c.scroll[0] > c.scroll[2]) bad.push(`${label}: the page scrolls sideways by ${c.scroll[0] - c.scroll[2]} px`);
  return bad;
}

async function lit(page, c) {
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  return page.evaluate(async ({ png, panes, vw, vh }) => {
    const img = new Image();
    img.src = "data:image/png;base64," + png;
    await img.decode();
    const cv = document.createElement("canvas");
    cv.width = img.width; cv.height = img.height;
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const out = [];
    for (const p of panes) {
      if (p.chrome || p.y < 24 || p.y > vh - 4 || p.w < 120) continue;
      const x0 = Math.max(0, Math.round(p.x + p.w / 2 - 30)), d = g.getImageData(x0, p.y - 9, 60, 9).data;
      let best = 0;
      for (let i = 0; i < d.length; i += 4) best = Math.max(best, 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
      out.push(Math.round(best));
    }
    return out;
  }, { png, panes: c.panes, vw: c.scroll[2], vh: c.scroll[3] });
}

const browser = await launch();
try {
  {
    for (const [name, make] of [["home", HOME], ["market", MARKET], ["about", ABOUT]]) {
      const plain = String(make()), designed = PAGES.designShell(plain, true), snowy = PAGES.snowShell(designed, true);
      eq(PAGES.snowShell(designed, false), designed, `${name}: with the switch off the designed page is returned as it was`);
      eq(PAGES.snowShell(plain, true), plain, `${name}: a page outside design 2 gets no snow`);
      eq(PAGES.snowShell(snowy, true), snowy, `${name}: the shell is applied once`);
      eq((snowy.match(/<canvas class="fx-snow" id="fxSnow" aria-hidden="true" data-src="\/assets\/js\/flows-snow-worker\.js\?v=\d+"><\/canvas>/g) || []).length, 1, `${name}: one flake canvas, hidden from assistive technology, naming the versioned worker`);
      ok(/<body class="flows-body[^>]*>\n<canvas class="fx-snow"/.test(snowy), `${name}: the canvas is the first thing in the body`);
      eq((snowy.match(/<script src="\/assets\/js\/flows-snow\.js\?v=\d+" defer><\/script>\n<\/body>/g) || []).length, 1, `${name}: one deferred boot script, last in the body`);
      const side = snowy.includes('id="fxSide"');
      eq((snowy.match(/<div class="fx-brand-r">[^]*?<button type="button" class="fx-snow-b" id="fxSnowB" aria-pressed="true" aria-label="Snow" title="Snow" hidden>/g) || []).length, side ? 1 : 0, `${name}: ${side ? "one switch beside the brand, hidden until the script shows it" : "no switch on a page without a sidebar"}`);
    }
    for (const [value, want] of [["on", true], [" ON ", true], ["owner", false], ["1", false], ["true", false], ["off", false], ["", false], [undefined, false]]) eq(snowOn({ FLOWS_SNOW: value }), want, `FLOWS_SNOW ${JSON.stringify(value)} is ${want ? "on" : "off"}`);
    eq(snowOn(null), false, "no environment is off");
    const routes = readFileSync(path.join(ROOT, "server/routes/flows-pages.js"), "utf8");
    eq((routes.match(/designShell\(/g) || []).length, 1, "the route file calls the design shell in one place");
    ok(/const dressed = \(page, env, owner\) => snowShell\(designShell\(page, designOn\(env, owner\)\), snowOn\(env\)\);/.test(routes), "and that place applies the snow shell under its own switch");
    ok(/^FLOWS_SNOW = "on"$/m.test(readFileSync(path.join(ROOT, "wrangler.toml"), "utf8")), "wrangler.toml ships the snow on");
    ok(!/FLOWS_SNOW/.test(readFileSync(path.join(ROOT, "wrangler.staging.toml"), "utf8")), "staging leaves it off");
  }

  const VIEWS = [[1440, 820], [1024, 768], [390, 844]];
  let switched = 0;
  for (const [w, h] of VIEWS) {
    const label = `home ${w}x${h}`;
    const off = await open(browser, dress(HOME(), false), "/flows/", { viewport: { width: w, height: h }, wait: false });
    await off.page.waitForTimeout(800);
    const bare = await census(off.page);
    eq([bare.caps.length, bare.flakes], [0, null], `${label}: with the switch off there is no canvas at all`);
    eq(off.asked.filter((a) => /flows-snow/.test(a)), [], `${label}: and no snow script is asked for`);
    await off.ctx.close();

    const on = await open(browser, dress(HOME()), "/flows/", { viewport: { width: w, height: h } });
    await on.page.waitForTimeout(900);
    const c = await census(on.page);
    ok(c.panes.length >= (w < 600 ? 3 : 8), `${label}: PRECONDITION the page holds panes (${c.panes.length})`);
    eq(judge(c, label), [], `${label}: one cap on the top edge of every top-level visible pane, fourteen pixels above it and as wide, fixed on the chrome and absolute on the page, a sill only on a wide screen without a tab bar, nothing takes a pointer event and nothing scrolls sideways`);
    eq([c.scroll[0], c.scroll[1]], [bare.scroll[0], bare.scroll[1]], `${label}: the document is exactly as large as it is without snow`);
    eq(on.errors, [], `${label}: no page error`);
    const glow = await lit(on.page, c);
    ok(glow.length >= 2 && glow.every((v) => v >= 190), `${label}: snow stands on the top edge of every page pane (brightest pixel over each: ${glow.join(", ")})`);
    const blocked = await on.page.evaluate((panes) => panes.filter((p) => p.y > 0 && p.y < innerHeight).map((p) => document.elementFromPoint(p.x + p.w / 2, Math.min(innerHeight - 1, p.y + 2))?.tagName).filter((t) => t === "CANVAS").length, c.panes);
    eq(blocked, 0, `${label}: a pointer at the snow reaches the pane beneath`);
    const a = await stats(on.page);
    await on.page.waitForTimeout(700);
    const b = await stats(on.page);
    ok(a && b && b.running && b.frames > a.frames, `${label}: the scene runs (${a && a.frames} then ${b && b.frames} frames)`);
    ok(b.n <= 340 && b.near === Math.round(b.n * 0.4) && b.caps.every((k) => k.over === 0), `${label}: ${b.n} flakes inside the bound and no cap above its limit`);
    eq(b.px, [w, h], `${label}: the flake layer is drawn at one canvas pixel per CSS pixel`);

    await on.page.click("#fxSnowB", { force: true }).catch(() => {});
    if (c.buttonHidden === false && (await on.page.locator("#fxSnowB").isVisible())) {
      switched++;
      const offNow = await census(on.page);
      eq([offNow.snow, offNow.pressed, /fx_snow=off/.test(offNow.cookie)], ["off", "false", true], `${label}: the switch stops the scene, says so and remembers it in a cookie`);
      const s = await stats(on.page);
      eq(s.running, false, `${label}: and the worker stops drawing`);
      const dim = await lit(on.page, offNow);
      ok(dim.every((v) => v < 150), `${label}: the snow is gone from the pane tops (${dim.join(", ")})`);
      await on.page.click("#fxSnowB");
      await on.page.waitForFunction(() => document.body.dataset.snow === "on");
      const back = await census(on.page);
      eq([back.pressed, /fx_snow=off/.test(back.cookie)], ["true", false], `${label}: pressing it again brings the scene back and clears the cookie`);
    }
    await on.ctx.close();
  }

  ok(switched >= 1, `the switch was pressed at a width that shows the sidebar (${switched})`);

  {
    const kept = await open(browser, dress(HOME()), "/flows/", { cookie: ["fx_snow", "off"], wait: false });
    await kept.page.waitForTimeout(900);
    const c = await census(kept.page);
    eq([c.snow, c.pressed, c.caps.length, kept.asked.filter((a) => /flows-snow-worker/.test(a)).length], ["off", "false", 0, 0], "A STORED CHOICE: with the cookie set the page loads without snow, the switch reads off and the worker is never asked for");
    await kept.ctx.close();
  }

  {
    const still = await open(browser, dress(HOME()), "/flows/", { reduced: true });
    await still.page.waitForTimeout(700);
    const c = await census(still.page), s = await stats(still.page);
    eq(judge(c, "reduced motion"), [], "REDUCED MOTION: the settled snow is still drawn on every pane");
    eq([s.running, s.frames, s.still], [false, 0, true], "and nothing falls: the worker draws no frame");
    const glow = await lit(still.page, c);
    ok(glow.every((v) => v >= 190), `the caps are there (${glow.join(", ")})`);
    eq(c.buttonHidden, false, "and the switch is still offered");
    await still.ctx.close();
  }

  for (const [name, opts] of [["forced colours", { forced: true }], ["more contrast", { contrast: true }], ["reduced transparency", { opaque: true }]]) {
    const q = await open(browser, dress(HOME()), "/flows/", { ...opts, wait: false });
    await q.page.waitForTimeout(900);
    const c = await census(q.page);
    eq([c.caps.length, c.flakes.display, c.buttonHidden, q.asked.filter((a) => /flows-snow-worker/.test(a)).length], [0, "none", true, 0], `${name.toUpperCase()}: no canvas is shown, the switch is hidden and the worker is never asked for`);
    await q.ctx.close();
  }

  {
    const h = await open(browser, dress(HOME()), "/flows/");
    await h.page.waitForTimeout(500);
    await h.page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await h.page.waitForTimeout(300);
    const a = await stats(h.page);
    await h.page.waitForTimeout(600);
    const b = await stats(h.page);
    eq([a.running, b.frames - a.frames], [false, 0], "A HIDDEN TAB: the worker stops and draws no frame");
    await h.page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
    await h.page.waitForTimeout(500);
    ok((await stats(h.page)).running, "and it starts again when the tab returns");
    await h.ctx.close();
  }

  {
    const m = await open(browser, dress(MARKET()), "/flows/market/");
    await m.page.waitForTimeout(900);
    const c = await census(m.page);
    eq(judge(c, "market"), [], "STACKED PANELS: on Market only the panes of the tab that shows carry snow");
    const tabs = m.page.locator('[role="tablist"] [role="tab"]');
    if ((await tabs.count()) > 2) {
      await tabs.nth(2).click();
      await m.page.waitForTimeout(1200);
      const d = await census(m.page);
      eq(judge(d, "market, third tab"), [], "and after a tab is pressed the caps follow the panes that now show");
    }
    await m.ctx.close();
  }

  {
    const a = await open(browser, dress(ABOUT()), "/flows/about/", { viewport: { width: 390, height: 844 } });
    await a.page.waitForTimeout(900);
    const c = await census(a.page);
    ok(c.scroll[1] > c.scroll[3] + 400, `SCROLL: PRECONDITION the About page scrolls on a phone (${c.scroll[1]} px tall)`);
    eq(judge(c, "about"), [], "every section of a document page carries a cap");
    const s0 = await stats(a.page);
    await a.page.evaluate(() => window.scrollTo(0, 700));
    await a.page.waitForTimeout(500);
    const d = await census(a.page), s1 = await stats(a.page);
    eq(judge(d, "about, scrolled"), [], "after a scroll every cap is still on its pane, moved by the page and not by a script");
    ok(JSON.stringify(s0.caps.map((k) => k.on)) !== JSON.stringify(s1.caps.map((k) => k.on)), "and the worker was told, so flakes land on the ledges that are now on screen");
    eq([d.scroll[0], d.scroll[1]], [c.scroll[0], c.scroll[1]], "the document did not grow");
    await a.ctx.close();
  }

  for (const [w, h] of [[1440, 820], [390, 844]]) {
    const f = await open(browser, dress(HOME()), "/flows/", { viewport: { width: w, height: h } });
    await f.page.waitForTimeout(600);
    await send(f.page, { t: "freeze", on: true, fill: 1 });
    await f.page.waitForTimeout(500);
    const s = await stats(f.page);
    ok(s.frozen && !s.running && s.caps.every((k) => Math.abs(k.hi - k.top) < 0.01), `FULL CAPS ${w}x${h}: PRECONDITION every cap stands at its limit and nothing falls`);
    const faint = low(await measureText(f.page));
    eq(faint, [], `FULL CAPS ${w}x${h}: with every cap at its limit all text still stands at 4.5:1 over its own pixels`);
    await f.ctx.close();
  }

  {
    const BOOT = "/assets/js/flows-snow.js", SHEET = "/assets/css/flows-d2.css";
    const plants = [
      ["a flake layer that takes the pointer", HOME, "/flows/", { [SHEET]: [["  z-index: 99;\n  width: 100%;\n  height: 100%;\n  pointer-events: none;", "  z-index: 99;\n  width: 100%;\n  height: 100%;\n  pointer-events: auto;"]] }, async (p) => judge(await census(p), "plant")],
      ["caps drawn level with the pane's top", HOME, "/flows/", { [BOOT]: [['k.el.style.top = y - (kind === "sill" ? SILL_TOP : PAD_TOP) + "px";', 'k.el.style.top = y + "px";']] }, async (p) => judge(await census(p), "plant")],
      ["caps a pixel row too narrow", HOME, "/flows/", { [BOOT]: [['k.el.style.width = wd + "px";', 'k.el.style.width = wd - 24 + "px";']] }, async (p) => judge(await census(p), "plant")],
      ["hidden panes keep their caps", MARKET, "/flows/market/", { [BOOT]: [['if (el.parentElement.closest(SEL) || el.closest("dialog") || !seen(el)) continue;', 'if (el.parentElement.closest(SEL) || el.closest("dialog")) continue;']] }, async (p) => judge(await census(p), "plant")],
      ["page caps above the top bar", HOME, "/flows/", { [BOOT]: [["Z_PAGE = 20,", "Z_PAGE = 200,"]] }, async (p) => judge(await census(p), "plant")],
      ["a sill on a phone", HOME, "/flows/", { [BOOT]: [["SILL_MIN_W = 900,", "SILL_MIN_W = 100,"], ['!document.querySelector(".fx-tabs")?.getClientRects().length', "true"]] }, async (p) => judge(await census(p), "plant"), { width: 390, height: 844 }],
      ["motion under reduced motion", HOME, "/flows/", { [BOOT]: [["still: STILL.matches, govern:", "still: false, govern:"], ['w.postMessage({ t: "run", on: on && !document.hidden, still: STILL.matches, fresh: fresh === true });', 'w.postMessage({ t: "run", on: on && !document.hidden, still: false, fresh: fresh === true });']] }, async (p) => { await p.waitForTimeout(500); const s = await stats(p); return s.running || s.frames ? ["the scene runs under reduced motion"] : []; }, null, { reduced: true }],
      ["a hidden tab keeps drawing", HOME, "/flows/", { [BOOT]: [['w.postMessage({ t: "run", on: on && !document.hidden,', 'w.postMessage({ t: "run", on: on,']] }, async (p) => { await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); }); await p.waitForTimeout(300); return (await stats(p)).running ? ["the worker still runs in a hidden tab"] : []; }],
      ["a choice that is not remembered", HOME, "/flows/", { [BOOT]: [['document.cookie = "fx_snow="', 'window.__none = "fx_snow="']] }, async (p) => { await p.click("#fxSnowB"); return /fx_snow=off/.test((await census(p)).cookie) ? [] : ["no cookie was written"]; }],
    ];
    for (const [name, make, url, patch, probe, viewport, extra] of plants) {
      const w = await open(browser, dress(make()), url, { patch, viewport: viewport || { width: 1440, height: 820 }, ...(extra || {}) });
      await w.page.waitForTimeout(900);
      const out = await probe(w.page);
      if (process.env.SNOW_SHOW) console.log(`  ${name} -> ${out.slice(0, 2).join(" | ")}`);
      ok(out.length > 0, `PLANTED: ${name} is caught`);
      await w.ctx.close();
    }
    for (const [name, opts, patch] of [
      ["forced colours ignored", { forced: true }, { [BOOT]: [['"(prefers-contrast: more)", "(forced-colors: active)"]', '"(prefers-contrast: more)"]']], [SHEET]: [["@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {\n  .flows-body[data-design=\"2\"] { --ground: var(--ground-base); }\n  .flows-body[data-design=\"2\"] > :is(.fx-snow, .fx-cap) { display: none; }", "@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {\n  .flows-body[data-design=\"2\"] { --ground: var(--ground-base); }\n  .flows-body[data-design=\"2\"] > :is(.fx-none) { display: none; }"]] }],
    ]) {
      const q = await open(browser, dress(HOME()), "/flows/", { ...opts, patch, wait: false });
      await q.page.waitForTimeout(1200);
      const c = await census(q.page);
      ok(c.caps.length > 0 || c.flakes.display !== "none" || q.asked.some((a) => /flows-snow-worker/.test(a)), `PLANTED: ${name} is caught`);
      await q.ctx.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`✓ flows-snow-render: ${checks} assertions — the snow shell and its switch, then the scene on Home at 1440, 1024 and 390 px, on Market's stacked panels and on a scrolling document page: one cap per top-level visible pane placed to the pixel, the document no larger, the pointer never taken, the scene running inside its bounds, the switch and its cookie, a stored choice, reduced motion drawn still, three preferences that remove it, a hidden tab, text at 4.5:1 with every cap full, and ten planted wrong builds that each fail (${Math.round((Date.now() - started) / 1000)} s)`);
