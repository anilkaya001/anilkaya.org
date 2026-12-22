import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { smileGate } from "../shared/flows-gate.js";
import { above, oddsModel, quantile, readsOf } from "../shared/flows-quant-odds.js";
import { applyTransforms } from "./truth/mutants.mjs";
import { launch } from "./lib/browser.mjs";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { NAME, NOW, copy, world } from "./lib/odds-world.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), ONLY = process.env.ODDS_ONLY ? new RegExp(process.env.ODDS_ONLY) : null, SHOTS = process.env.ODDS_SHOTS || null;
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const HTML = PAGES.designShell(PAGES.tickerPage({ username: "test", scenes: true, design: true, bars: true, odds: true }), true);
const SIZE = { desk: [1440, 900], wide: [2560, 1440], tablet: [1024, 768], phone: [390, 844] }, PAGE = "flows-ticker-odds.js", AXE = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const pct = (p) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : Math.floor(100 * p + 0.5 + 1e-9) + "%");
let checks = 0, planted = 0;

const [BASE, BASE_X] = ["card", "card-x"].map((k) => JSON.parse(fs.readFileSync(path.join(nightlyEmit(), "-" + k + "-AAPL.json"), "utf8")));
function setting(name = "report", more = {}) {
  const w = world(name, more), card = copy(BASE);
  Object.assign(card, { ticker: NAME, sessionDate: "2026-12-18", generatedAt: "2026-12-18T21:40:00.000Z", engine: w.card.engine });
  card.panels = { ...card.panels, context: { ...(card.panels || {}).context, candles: w.card.panels.context.candles } };
  const cardX = { ...copy(BASE_X), ticker: NAME, vx: undefined, earnings: undefined, term: { ...copy(BASE_X).term, ...w.cardX.term } };
  return { ...w, card, cardX, model: oddsModel(card, { smileGate, ...readsOf(cardX), now: { day: "2026-12-18", px: w.last, at: NOW } }) };
}

const browser = await launch();
async function open(size, { use = setting(), patch = {}, hold = null, hash = "", cookie = null, motion = false, view = SIZE[size] } = {}) {
  const [width, height] = view, touch = size === "phone", ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: motion ? "no-preference" : "reduce" });
  if (cookie) await ctx.addCookies([{ name: "fx_bars", value: encodeURIComponent(cookie), url: "https://example.test/flows/" }]);
  const page = await ctx.newPage(), errors = [], asked = [], gate = {};
  gate.wait = new Promise((r) => { gate.go = r; });
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => errors.push(String(e.stack || e.message).split("\n").slice(0, 3).join(" < ")));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "X-Server-Now": String(NOW) }, body: JSON.stringify(body) });
    asked.push(u.pathname + u.search);
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname), own = patch[path.basename(f)];
      if (hold && hold.test(u.pathname)) await gate.wait;
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (!own) return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
      return route.fulfill({ contentType: MIME[path.extname(f)], body: applyTransforms(fs.readFileSync(f, "utf8"), own, path.basename(f)) });
    }
    if (u.pathname.startsWith("/api/rt/")) return json({ error: { code: "rt_off" } }, 404);
    if (!u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
    const r = u.pathname.replace("/api/flows/", "");
    if (r === "card") return json(use.card);
    if (r === "card-x") return json(use.cardX);
    if (r === "bars") return json(use.bars(u.searchParams.get("tf")));
    if (r === "odds") return json(use.bounds);
    return json({ status: "pending" });
  });
  await page.addInitScript(() => {
    window.__ink = [];
    window.__foot = (e) => { const s = getComputedStyle(e), cut = /inset\(([^)]+)\)/.exec(s.clipPath), v = cut && cut[1].split(" ").map(parseFloat), b = e.getBoundingClientRect().bottom; return v ? b - (v.length > 2 ? v[2] : v[0]) : s.overflowY === "visible" ? Infinity : b; };
    const P = CanvasRenderingContext2D.prototype, text = P.fillText, clear = P.clearRect, mine = (c) => c && c.classList && c.classList.contains("fb-canvas");
    P.fillText = function (t, x, y) { if (mine(this.canvas)) { const n = this.measureText(t).width, l = this.textAlign === "right" ? x - n : this.textAlign === "center" ? x - n / 2 : x; window.__ink.push({ t: String(t), l, r: l + n, y }); } return text.apply(this, arguments); };
    P.clearRect = function () { if (mine(this.canvas)) window.__ink = []; return clear.apply(this, arguments); };
  });
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/ticker/?t=" + NAME + hash, { waitUntil: "load" });
  await page.waitForFunction(() => { const c = document.querySelector(".fb-canvas"), a = c && window.FlowsUI.bars && window.FlowsUI.bars.of(c.closest(".fb").parentNode); return a && a.scene() && !c.hidden; });
  await beat(page, 12);
  return { page, errors, asked, gate, use, size, close: () => ctx.close() };
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], day = (iso) => MON[Number(iso.slice(5, 7)) - 1] + " " + Number(iso.slice(8));
const address = (page) => page.evaluate(() => [location.hash, Math.round(scrollY), document.querySelector(".fb-read").textContent]);
async function swipe(page, x, y, by) {
  const cdp = await page.context().newCDPSession(page), at = (v) => [{ x, y: v }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(y) });
  for (let i = 1; i <= 18; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(y - (i < 8 ? 2 * i : 14 + ((by - 14) * (i - 7)) / 11)) }); await page.waitForTimeout(16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(250);
  await cdp.detach();
}
const cross = (page) => page.evaluate(() => { const b = document.querySelector(".fb-unpin"), r = b.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; const reach = (dx, dy) => { let n = 0; for (let d = -34; d <= 34; d++) { const e = document.elementFromPoint(x + dx * d, y + dy * d); if (e && e.closest(".fb-unpin")) n++; } return n; }; return Math.min(reach(0, 1), reach(1, 0)); });
const finger = (page, x, y) => page.evaluate(([x, y]) => { const c = document.querySelector(".fb-canvas"); for (const [type, dx] of [["pointerdown", -12], ["pointermove", -6], ["pointermove", 0]]) c.dispatchEvent(new PointerEvent(type, { clientX: x + dx, clientY: y, pointerId: 5, pointerType: "touch", bubbles: true })); }, [x, y]);
const beat = async (page, n = 4) => { for (let i = 0; i < n; i++) { await page.clock.runFor(100); await page.waitForTimeout(30); } };

const facts = (page, points = []) => page.evaluate((pts) => {
  const c = document.querySelector(".fb-canvas"), a = window.FlowsUI.bars.of(c.closest(".fb").parentNode), st = a.state(), fr = a.scene(), L = st.layout, k = c.width / c.clientWidth, ctx = c.getContext("2d"), n = st.n || 260;
  const X = (s) => L.x0 + (260 + s - 0.5 - st.view.from) * fr.px, Y = (v) => L.price.y0 + ((fr.dom[1] - v) / (fr.dom[1] - fr.dom[0])) * (L.price.y1 - L.price.y0);
  const lit = (x, y) => { const d = ctx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data; return (d[0] + d[1] + d[2]) / 3 * (d[3] / 255); };
  const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }, shown = (e) => !!e && e.getClientRects().length > 0;
  const head = [...document.querySelectorAll("#ftGTabs button, #ftGBarsCtl button")].filter(shown), pick = document.querySelector('[data-layer="odds"]'), panel = document.querySelector(".ft-gchart");
  return {
    n, view: st.view, X0: X(0.5), plot: L.x1, at: pts.map(([s, v, wide]) => (wide ? Math.min(...[-1.6, -0.8, 0, 0.8, 1.6].map((d) => lit(X(s + d), Y(v)))) : lit(X(s), Y(v)))), pick: pick && { ...box(pick), on: pick.getAttribute("aria-pressed"), off: pick.getAttribute("aria-disabled"), title: pick.title, bg: getComputedStyle(pick).backgroundColor },
    head: head.map((b) => ({ ...box(b), t: b.textContent.trim() || b.getAttribute("aria-label"), cut: !b.classList.contains("ui-info") && b.scrollWidth > b.clientWidth + 1 })), panel: box(panel), canvas: box(c), chips: [...document.querySelectorAll(".ftg-xchip, .ftsf-chip")].filter(shown).map((b) => b.textContent.trim()),
    chipH: (() => { const b = [...document.querySelectorAll(".ftg-xchip, .ftsf-chip")].filter(shown)[0]; return b ? b.getBoundingClientRect().height : 0; })(), group: ([...document.querySelectorAll(".ftg-xchips, .ftsf-chips")].filter(shown)[0] || panel).getAttribute("aria-label"), texts: window.__ink.map((t) => ({ ...t })), read: document.querySelector(".fb-read").textContent, wide: document.documentElement.scrollWidth <= innerWidth, tall: document.scrollingElement.scrollHeight,
  };
}, points);

async function battery(patch = {}, only = null) {
  const bad = [], rule = (name, pass, more) => { if (!pass) bad.push(name + (more ? " (" + more + ")" : "")); };
  const run = async (name, f) => { if ((only && !only.includes(name)) || (ONLY && !ONLY.test(name))) return; try { await f(); } catch (e) { bad.push(name + " ran to its end: " + String(e.message).split("\n")[0].slice(0, 160)); } };
  const over = (a, b) => a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;

  for (const size of Object.keys(SIZE)) await run(size, async () => {
    const w = await open(size, { patch }), m = w.use.model, q = (s, p) => quantile(m, s, p), s0 = 12;
    const f = await facts(w.page, [[s0, q(s0, 0.4), true], [s0, q(s0, 0.15), true], [s0, q(s0, 0.03), true], ...Array.from({ length: 29 }, (_, i) => [4 + i / 4, q(4, 0.4) + ((q(11, 0.4) - q(4, 0.4)) * i) / 28])]);
    if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, size + ".png") });
    rule(size + ": THE LIGHT IS ON THE SCREEN, BRIGHTER WHERE A FINISH IS LIKELIER", f.at[0] > f.at[1] + 12 && f.at[1] > f.at[2] + 6 && f.at[0] > 70, f.at.slice(0, 3).map(Math.round).join());
    const row = f.at.slice(3);
    rule(size + ": AND IT HAS NO GAPS", row.every((v, i) => !i || i === row.length - 1 || v > 0.7 * Math.min(row[i - 1], row[i + 1])), row.map(Math.round).join());
    rule(size + ": IT TAKES A QUARTER OF THE PLOT OR MORE", (f.plot - f.X0) / f.plot >= (size === "desk" ? 0.33 : 0.25), ((f.plot - f.X0) / f.plot).toFixed(2));
    rule(size + ": THE SWITCH STANDS IN THE CHART'S HEADER, PRESSED, AND LOOKS IT", f.pick && f.pick.on === "true" && f.pick.off === null && f.pick.w > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(f.pick.bg), JSON.stringify(f.pick));
    const wrong = f.head.filter((a, i) => a.cut || a.x < f.panel.x - 0.5 || a.r > f.panel.r + 0.5 || f.head.some((b, j) => i !== j && over(a, b)));
    rule(size + ": NOTHING IN THE HEADER LIES ON ANYTHING ELSE OR IS CUT", f.head.length >= 10 && !wrong.length, f.head.length + ": " + wrong.map((a) => [a.t, a.cut, Math.round(a.x), Math.round(a.r), Math.round(a.y), Math.round(a.b)].join("/")).join(" "));
    const five = f.texts.filter((t, i, all) => t.r < f.plot && /^[\d,.]+$/.test(t.t) && all[i + 1] && /%$/.test(all[i + 1].t) && all[i + 1].y === t.y).map((t) => f.texts[f.texts.indexOf(t) + 1].l - t.r);
    rule(size + ": A PRICE AND ITS CHANCE NEVER RUN TOGETHER", five.every((gap) => gap >= 8) && (size === "phone" || size === "tablet" ? five.length === 0 : five.length >= 3), five.map((v) => v.toFixed(1)).join());
    rule(size + ": THE PAGE DOES NOT MOVE SIDEWAYS, AND A DESK PAGE STILL FITS ITS WINDOW", f.wide && (size === "phone" || size === "tablet" || f.tall <= SIZE[size][1] + 1), String(f.tall));
    rule(size + ": THE QUOTES ARE ASKED FOR ONLY WHEN SOMEONE READS", !w.asked.some((u) => u.startsWith("/api/flows/odds")) && w.asked.filter((u) => /odds/.test(u)).length === 2);
    if (size === "phone") {
      const hit = await w.page.evaluate(() => { const b = document.querySelector('[data-layer="odds"]').getBoundingClientRect(), x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2; let n = 0; for (let d = -34; d <= 34; d++) { const e = document.elementFromPoint(x, y + d); if (e && e.closest('[data-layer="odds"]')) n++; } return n; });
      rule("phone: THE SWITCH TAKES A THUMB", hit >= 43, hit + " px");
    }
    const before = f, c = f.canvas, y = c.y + 0.45 * c.h, x = c.x + f.X0 + (f.plot - f.X0) * 0.5;
    const [, top, rest] = await address(w.page);
    if (size === "phone") {
      await swipe(w.page, x, y, 170); await beat(w.page, 3);
      const [hash, now, said] = await address(w.page);
      rule("phone: A PAGE SCROLLED BY A FINGER THAT BEGAN ON THE LIGHT PINS NOTHING AND LEAVES NO CROSSHAIR BEHIND", hash === "" && now > top + 60 && said === rest, hash + " " + now + " " + said);
      await w.page.evaluate((v) => scrollTo(0, v), top); await beat(w.page, 3);
    }
    if (size === "phone") await w.page.touchscreen.tap(x, y); else await w.page.mouse.click(x, y);
    await beat(w.page, 6);
    if (size !== "phone") { await w.page.mouse.move(4, 4); await beat(w.page, 3); }
    const g = await facts(w.page), pin = Number(/pin=([\d.]+)/.exec(await w.page.evaluate(() => location.hash))?.[1]);
    if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, size + "-pin.png") });
    rule(size + ": A PINNED PRICE SAYS ITS CHANCE ON EVERY EXPIRY, AND NOTHING MOVES", pin > 0 && before.group === "Expiry" && /^Finish at or above [\d.,]+, by expiry$/.test(g.group) && g.chips.length === before.chips.length && g.chips.filter((t) => /%/.test(t)).length >= 3 && w.use.card.engine.expiries.filter((e) => m.knots.some((k) => k.expiry === e.expiry)).slice(0, 3).every((e) => { const k = m.knots.find((z) => z.expiry === e.expiry); return g.chips.some((t) => t.includes(pct(above(m, k.s, pin)))); }) && Math.abs(g.canvas.h - before.canvas.h) < 0.5 && Math.abs(g.canvas.y - before.canvas.y) < 0.5 && g.chipH === before.chipH, pin + " " + g.chips.join());
    const read = m.knots.find((k) => g.read.startsWith(day(k.expiry))), head = g.texts[g.texts.findIndex((t) => t.t === "Implied finish at or above") - 1];
    rule(size + ": AND THE READING SAYS THAT PRICE'S CHANCE ON THE DATE OVER THE COLUMN, WITH WHAT THE QUOTES ALLOW", !!read && !!head && head.t === day(read.expiry) && g.read.includes(pct(above(m, read.s, pin)) + " finish at or abovequotes ") && /quotes \d+( to \d+)?/.test(g.read), g.read + " | " + (head && head.t));
    if (size === "phone") {
      const tall = await cross(w.page);
      rule("phone: THE CROSS THAT LETS A PIN GO TAKES A FINGER", tall >= 44, tall + " px");
      const was = await address(w.page);
      await swipe(w.page, x, y, 170); await beat(w.page, 3);
      const now = await address(w.page);
      rule("phone: NOR DOES SUCH A SCROLL LET A PINNED PRICE GO", was[0].startsWith("#pin=") && now[0] === was[0] && now[2] === was[2] && now[1] > was[1] + 60, was.join(" ") + " " + now.join(" "));
    }
    if (size !== "phone") {
      await w.page.mouse.move(c.r + 90, c.y + 0.31 * c.h); await beat(w.page, 3);
      const r = await w.page.evaluate(() => { const e = document.querySelector(".ftg-readout"), t = e.textContent; for (const more of [" · gamma —, no strike near", " · gamma +$12.3M live at 1,250.00", " · +100.0% from spot"]) { const p = document.createElement("span"); p.textContent = more; e.append(p); } const b = e.getBoundingClientRect(); return { t, x: b.left, h: b.height, edge: document.querySelector(".fb-canvas").getBoundingClientRect().right }; });
      rule(size + ": THE RAIL'S OWN READING STAYS OVER THE RAIL, HOWEVER LONG, AND OPENS WITH ITS OWN DATE", /^[A-Z][a-z]{2} \d+ · Strike [\d.,]+ · IV /.test(r.t) && r.t.startsWith(head.t + " · ") && r.x >= r.edge - 1 && r.h <= 20, JSON.stringify(r));
      if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, size + "-hover.png") });
    }
    if (size === "desk") {
      await w.page.mouse.move(4, 4); await beat(w.page, 3);
      const [wide, high] = SIZE.desk, on = () => w.page.evaluate(() => [location.hash, document.activeElement ? String(document.activeElement.className) : ""]);
      await w.page.focus(".fb-unpin"); await w.page.setViewportSize({ width: wide - 24, height: high }); await beat(w.page, 8);
      const kept = await on(); await w.page.keyboard.press("Enter"); await beat(w.page, 3); const gone = await on();
      rule("desk: A REPAINT LEAVES THE KEYBOARD ON THE CROSS, AND ENTER ON IT LETS THE PIN GO", /^#pin=/.test(kept[0]) && /fb-unpin/.test(kept[1]) && gone[0] === "" && /fb-canvas/.test(gone[1]), kept.join(" ") + " | " + gone.join(" "));
    }
    rule(size + ": NOTHING FAILED", w.errors.length === 0, w.errors[0]);
    await w.close();
  });

  await run("info", async () => {
    const w = await open("desk", { patch });
    await w.page.click(".fb-about button"); await beat(w.page, 4);
    const d = await w.page.evaluate(() => { const e = [...document.querySelectorAll("dialog[open], [popover]:popover-open, .ui-pop:not([hidden])")].filter((x) => x.getClientRects().length && /Curves used/.test(x.textContent))[0]; if (!e) return null; const b = e.getBoundingClientRect(); return { text: e.textContent, in: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, cut: e.scrollWidth > e.clientWidth + 1 }; });
    if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, "info.png") });
    rule("info: WHAT IT IS, WHAT IT IS READ FROM AND SINCE WHEN IT IS KEPT STAND IN ONE PLACE, WHOLE, THE FIRST TIME IT IS OPENED", d && d.in && !d.cut && /Stored each night since Dec 17/.test(d.text) && ["Read", "Quotes", "Curves used", "Report"].every((t) => d.text.includes(t)) && /It is not a forecast/.test(d.text), d ? d.in + " " + d.cut + " " + d.text : "no popover");
    await w.page.keyboard.press("Escape"); await beat(w.page, 2);
    await w.page.focus('[data-layer="odds"]'); await w.page.keyboard.press("Shift+Tab"); await w.page.keyboard.press("Tab");
    const ring = await w.page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return e.dataset.layer === "odds" && ((s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1.5) || s.boxShadow !== "none"); });
    rule("info: THE SWITCH SHOWS ITS FOCUS", ring);
    await w.page.evaluate(AXE);
    const faults = await w.page.evaluate(async () => { const r = await window.axe.run(document.querySelector(".ft-gchart"), { resultTypes: ["violations"] }); return r.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")); });
    rule("info: AXE FINDS NOTHING IN THE CHART'S PANEL", faults.length === 0, faults.join(" | "));
    await w.close();
  });

  await run("live", async () => {
    const spot = "BARS.api = window.FlowsUI.bars.mount(host, {", shown = { ...patch, "flows-ticker.js": [...(patch["flows-ticker.js"] || []), [spot, "window.__glance = () => GLANCE.mount; " + spot]] };
    for (const [size, view] of [["desk", SIZE.desk], ["phone", SIZE.phone], ["phone", [320, 640]]]) {
      const w = await open(size, { patch: shown, view });
      await w.page.evaluate(async (t) => {
        const U = window.FlowsUI;
        window.FlowsUI = Object.freeze({ ...U, freshFrom: null, freshness: Object.freeze({ ...U.freshness, market: () => ({ open: true }) }), rt: Object.freeze({ ...U.rt, on: () => () => {}, fresh: () => ({ state: "live", session: null }), quote: () => ({ price: 142.5, prevClose: 140, tapeTime: new Date().toISOString() }), gex: () => ({ gOi: -97.5e6, at: Date.now(), lagS: 1 }), alerts: () => null, prints: () => null }) });
        await window.FlowsUI.defer("live");
        window.FlowsUI.tickerLive.start({ t, LIVE: {}, glance: window.__glance, take: () => {}, quote: () => null });
      }, NAME);
      await beat(w.page, 8);
      if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, "live-" + view[0] + ".png") });
      const r = await w.page.evaluate(() => {
        const box = (e) => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return { t: e.textContent, l: b.left, r: b.right, y0: b.top, y1: b.bottom }; }, seen = (e) => !!e && e.getClientRects().length > 0 && Number(getComputedStyle(e).opacity) > 0, panel = document.querySelector(".ft-gchart").getBoundingClientRect();
        const note = document.querySelector(".ftg-gx"), n = seen(note) ? box(note) : null, all = [...document.querySelectorAll(".ftg-rh, .ftg-railbox svg text, .fb-read > *, .fb-chip, .ftg-xchip")].filter(seen).map(box);
        return { n, last: seen(document.querySelector(".ftg-live")), hit: n ? all.filter((o) => o.l < n.r && o.r > n.l && o.y0 < n.y1 - 2 && o.y1 > n.y0 + 2).map((o) => o.t) : null, in: !!n && n.l >= panel.left && n.r <= panel.right, count: all.length };
      });
      rule("live " + view[0] + ": THE DEALERS' GAMMA NOW STANDS BY ITS OWN COLUMN AND ON NO OTHER WORD, AND THE LAST PRICE IS LEFT TO THE HEADER", !!r.n && /now \u2212\$97\.5M/.test(r.n.t) && !r.last && r.hit.length === 0 && r.in && r.count > 4, JSON.stringify(r));
      rule("live " + view[0] + ": NOTHING FAILED", w.errors.length === 0, w.errors[0]);
      await w.close();
    }
  });

  await run("legend", async () => {
    for (const size of ["phone", "tablet"]) {
      const w = await open(size, { patch, cookie: "1d|0|sma:20,sma:50,ema:12,ema:26" }), f = await facts(w.page), head = f.texts.find((t) => t.t === "Implied finish at or above");
      const chips = await w.page.evaluate(() => [...document.querySelectorAll(".fb-chip")].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return { r: b.right, t: b.top, b: b.bottom, text: e.textContent }; }));
      if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, size + "-legend.png") });
      rule(size + ": FOUR INDICATORS LEAVE THE COLUMN'S HEADING FREE", !!head && chips.length === 4 && chips.every((c) => c.r <= f.canvas.x + head.l - 3 || c.b <= f.canvas.y + head.y - 6 || c.t >= f.canvas.y + head.y + 6), JSON.stringify([head, f.canvas, chips]));
      await w.close();
    }
  });

  await run("dear", async () => {
    const w = await open("desk", { patch, use: setting("report", { times: 10, step: 50 }) });
    const line = () => w.page.evaluate(() => { const e = document.querySelector(".fb-read"), at = e.getBoundingClientRect(), c = document.querySelector(".fb-canvas").getBoundingClientRect(), head = window.__ink.find((t) => t.t === "Implied finish at or above"), all = [...e.children].map((n) => ({ t: n.textContent, b: n.getBoundingClientRect() })), own = all.filter((n) => n.b.width && n.b.top < at.top + 8); return { free: c.left + head.l, said: own.map((n) => n.t), right: Math.max(...own.map((n) => n.b.right)), lost: all.filter((n) => n.b.width && !own.includes(n)).length, out: all.filter((n) => n.b.width && !own.includes(n)).every((n) => n.b.top >= window.__foot(e) - 0.5) }; });
    const bar = await line();
    if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, "dear.png") });
    rule("dear: FOUR FIGURES BEFORE THE POINT DO NOT RUN THE LAST BAR'S READING INTO THE COLUMN'S HEADING", bar.right <= bar.free - 3 && bar.out && bar.said.length >= 6 && /^C\d{4}\.\d\d$/.test(bar.said[4]) && /%\)$/.test(bar.said[5]), JSON.stringify(bar));
    const f = await facts(w.page), c = f.canvas, X = (s) => c.x + f.X0 + (s - 0.5) * ((f.plot - f.X0) / (f.view.to - 260)), y = c.y + 0.3 * c.h;
    await w.page.mouse.move(X(w.use.model.report.session), y); await beat(w.page, 4);
    const over = await line();
    rule("dear: NOR DOES A READING IN THE LIGHT, AND THE REPORT'S DAY IS STILL NAMED", over.right <= over.free - 3 && over.out && over.said.some((t) => /% finish at or above$/.test(t)) && over.said.some((t) => /^(report day|after the report)/.test(t)), JSON.stringify(over));
    await w.page.mouse.click(X(6), y); await w.page.mouse.move(4, 4); await beat(w.page, 6);
    const held = await line();
    rule("dear: NOR A PINNED ONE, AND ITS CROSS STAYS IN REACH", held.right <= held.free - 3 && held.lost === 0 && held.said.at(-1) === "×" && (await cross(w.page)) >= 24, JSON.stringify(held));
    await w.page.setViewportSize({ width: 1376, height: 900 }); await beat(w.page, 8);
    const n2 = await facts(w.page), c2 = n2.canvas;
    await w.page.mouse.move(c2.x + n2.X0 + (w.use.model.report.session - 0.5) * ((n2.plot - n2.X0) / (n2.view.to - 260)), c2.y + 0.3 * c2.h); await beat(w.page, 4);
    const slim = await line();
    if (SHOTS) await w.page.screenshot({ path: path.join(SHOTS, "dear-slim.png") });
    rule("dear: ON A NARROWER CHART WHAT DOES NOT FIT IS OUT OF SIGHT, AND NOT ON THE CHIPS UNDER IT", slim.lost > 0 && slim.out && slim.right <= slim.free - 3 && slim.said.some((t) => /% finish at or above$/.test(t)), JSON.stringify(slim));
    rule("dear: NOTHING FAILED", w.errors.length === 0, w.errors[0]);
    await w.close();
    for (const view of [[390, 844], [320, 640]]) {
      const z = await open("phone", { patch, view, use: setting("report", { times: 10, step: 50 }) }), g = await facts(z.page), at = (n) => g.canvas.x + g.X0 + (n - 0.5) * ((g.plot - g.X0) / (g.view.to - 260)), read = () => z.page.evaluate(() => { const e = document.querySelector(".fb-read"), a = e.getBoundingClientRect(), all = [...e.children].map((n) => ({ t: n.textContent, b: n.getBoundingClientRect() })).filter((n) => n.b.width), own = all.filter((n) => n.b.top < a.top + 8); return { own: own.map((n) => n.t), right: Math.max(...own.map((n) => n.b.right)), edge: document.querySelector(".fb-canvas").getBoundingClientRect().right, all: all.map((n) => n.t), out: all.filter((n) => !own.includes(n)).every((n) => n.b.top >= window.__foot(e) - 0.5) }; });
      const days = [z.use.model.report.session, z.use.model.knots[1].s, 9], seen = [];
      for (const n of days) { await finger(z.page, at(n), g.canvas.y + 0.35 * g.canvas.h); await beat(z.page, 5); seen.push(await read()); }
      if (SHOTS) await z.page.screenshot({ path: path.join(SHOTS, "dear-" + view[0] + ".png") });
      rule("dear: UNDER A FINGER AT " + view[0] + " PIXELS THE DATE, THE PRICE AND ITS CHANCE STAY, WHATEVER ELSE HAS TO GO", seen.every((r, i) => r.own[0] === day(z.use.model.dates[days[i]]) && /^[\d,]{4,}\.\d\d$/.test(r.own[1]) && /% finish at or above$/.test(r.own[2]) && r.right <= r.edge + 0.5 && r.all.length > 3 && r.out), JSON.stringify(seen));
      await z.close();
    }
  });

  await run("lack", async () => {
    const use = setting("flat");
    for (const e of use.card.engine.expiries) e.smile.kq = [-0.004, 0.004];
    const w = await open("phone", { patch, use }), said = await w.page.evaluate(() => { const e = document.querySelector(".fb-lack"), b = e && e.getBoundingClientRect(); return e && { t: e.textContent, in: b.left >= 0 && b.right <= innerWidth && b.height < 40 }; });
    rule("lack: A NAME WITH NO FIELD SAYS SO ON THE CHART, WHOLE", said && said.in && /^Odds: [a-z].{15,90}\.$/.test(said.t), said && said.t);
    await w.page.tap('button[data-layer="odds"]', { force: true }); await beat(w.page, 5);
    const told = await w.page.evaluate(() => [...document.querySelectorAll("dialog[open], [popover]:popover-open, .ui-pop:not([hidden])")].some((e) => e.getClientRects().length && /curve/.test(e.textContent)));
    rule("lack: AND ITS SWITCH ANSWERS A FINGER WITH THE REASON", told);
    await w.close();
  });

  await run("late", async () => {
    const w = await open("desk", { patch, hold: /flows-ticker-odds\.js/ }), one = await facts(w.page), place = (f) => [f.canvas.x, f.canvas.y, f.canvas.w, f.canvas.h].map(Math.round).join();
    rule("late: THE CANDLES STAND WITHOUT IT, AND THE SWITCH SAYS IT IS ON ITS WAY", one.view.to - 260 <= 4 && one.pick.on === "false" && one.pick.title === "Loading the odds", one.pick.title);
    w.gate.go(); await beat(w.page, 14);
    const two = await facts(w.page);
    rule("late: AND THE FIELD JOINS THEM WITH NOTHING ELSE MOVING", two.view.to - 260 > 20 && two.pick.on === "true" && place(one) === place(two) && Math.abs(one.pick.x - two.pick.x) < 0.5, [place(one), place(two), one.pick.x, two.pick.x, two.view.to].join(" "));
    await w.close();
    const gone = await open("desk", { patch, hold: /flows-ticker-odds\.js/ });
    await beat(gone.page, 90);
    const f = await facts(gone.page);
    rule("late: A FILE THAT NEVER COMES LEAVES THE SWITCH OFF WITH ITS REASON", f.pick.off === "true" && /did not load\.$/.test(f.pick.title), f.pick.title);
    gone.gate.go(); await gone.close();
  });

  await run("grow", async () => {
    const w = await open("desk", { patch, motion: true }), quiet = await w.page.evaluate(async () => { const c = document.querySelector(".fb-canvas"), g = CanvasRenderingContext2D.prototype, was = g.clearRect; let n = 0; g.clearRect = function () { if (this.canvas === c) n++; return was.apply(this, arguments); }; await new Promise((r) => setTimeout(r, 1500)); g.clearRect = was; return n; });
    await beat(w.page, 10);
    rule("grow: AT REST THE CHART IS NOT PAINTED AGAIN", quiet <= 1, String(quiet));
    await w.close();
  });
  return bad;
}

const bad = await battery();
assert.deepEqual(bad, [], "the field passes on the real page");
checks++;
if (!ONLY) for (const [name, group, patch] of [
  ["the switch over Data on a phone", "phone", { "flows-lux-name.css": [["#ftGBarsCtl > .fb-picks { grid-row: 2; grid-column: 3 / -1; justify-self: end; }", "#ftGBarsCtl > .fb-picks { grid-row: 1; grid-column: 4; justify-self: end; }"]] }],
  ["a switch too small for a thumb", "phone", { "flows-lux-name.css": [["#ftGBarsCtl .fb-pick::after { inset: -4px 0 -8px; }", "#ftGBarsCtl .fb-pick::after { inset: 4px 0; }"]] }],
  ["labels measured with another pen", "desk", { [PAGE]: [["own = canvas.getContext(\"2d\");", "own = document.createElement(\"canvas\").getContext(\"2d\");"], ["Math.max(...names.map(wide)) + 10 + wing", "Math.max(...names.map(wide)) + wing"], ["edge - wing - 10", "edge - wing"]] }],
  ["a header that moves when the picture arrives", "late", { "flows-bars.css": [["justify-content: center; min-width: 22px; }", "justify-content: center; }"]] }],
  ["pressed and not pressed alike", "tablet", { "flows-lux-name.css": [[".ft-gbtn[aria-pressed=\"true\"] { background: var(--fill-2); color: var(--label-1); }", ".ft-gbtn[aria-pressed=\"true\"] { background: none; }"]] }],
  ["columns with dark between them", "desk", { [PAGE]: [["img.data[k + 3] = ", "img.data[k + 3] = c % 3 === 0 ? 0 : "]] }],
  ["light that does not know the density", "desk", { [PAGE]: [["(v > 0 ? Math.pow(1 - Math.exp(-LOOK.GAIN * v), LOOK.HARD) : 0)", "(v > 0 ? 0.5 : 0)"]] }],
  ["chips that grow when they take a chance", "wide", { "flows-lux-name.css": [[".flows-body[data-lux=\"1\"] .ftsf-odds {", ".flows-body[data-lux=\"1\"] .ftsf-chip:has(.ftsf-odds) { height: 40px; }\n.flows-body[data-lux=\"1\"] .ftsf-odds {"]] }],
  ["a rail that reads over the chart's heading", "tablet", { "flows-ticker-glance.js": [["W - c.L.cw - 8 + \"px\"", "\"\""]] }],
  ["a dim switch that says nothing to a finger", "lack", { "flows-bars.js": [["if (more) more.click(); else UI.announce(b.title);", "UI.announce(b.title);"]] }],
  ["a scroll taken for a tap", "phone", { "flows-bars.js": [["cut = e.type === \"pointercancel\"", "cut = false"]] }],
  ["a crosshair left where a finger pinned", "phone", { "flows-bars.js": [["S.cross = own ? null : {", "S.cross = {"]] }],
  ["indicators under the column's heading", "legend", { "flows-bars.css": [[".fb-legend { max-width: calc(100% - 180px); }", ".fb-legend { }"]] }],
  ["a long reading run into the column's heading", "dear", { "flows-bars.css": [["height: 1lh; row-gap: 14px; clip-path: inset(-6px -4px); max-width: calc(100% - 180px);", ""]] }],
  ["what does not fit left standing on the chips", "dear", { "flows-bars.css": [["height: 1lh; row-gap: 14px; clip-path: inset(-6px -4px); max-width", "height: 1lh; max-width"]] }],
  ["a cross cut to the height of its line", "phone", { "flows-lux-name.css": [["height: 1lh; clip-path: inset(-6px -4px); white-space: nowrap;", "height: 1lh; overflow: hidden; white-space: nowrap;"]] }],
  ["the last price of an open market printed over the headings", "live", { "flows-ticker-live.js": [["if (a.hidden !== (!lv || within)) a.hidden = !lv || within;", "if (a.hidden !== !lv) a.hidden = !lv;"]] }],
  ["the gamma of an open market left in the headings' row", "live", { "flows-lux-name.css": [[".is-cdl .ftg-gx { position: absolute; font: var(--lx-f-micro);", ".is-cdl .ftg-gx { font: var(--lx-f-micro);"]] }],
  ["a switch that offers to hide what has not come", "late", { "flows-bars.js": [[" : l.lay ? \"Hide the \" : \"Loading the \")", " : \"Hide the \")"]] }],
  ["a keyboard thrown off the cross by a repaint", "desk", { "flows-bars.js": [["if (had) (read.querySelector(\"button\") || canvas).focus({ preventScroll: true });", ""]] }],
  ["a cross a finger misses", "phone", { "flows-bars.css": [[".fb-read .fb-unpin::after { content: \"\"; position: absolute; inset: -5px -11px -17px; }", ""]] }],
  ["a chance that goes with its note", "dear", { [PAGE]: [["h(\"span\", { class: \"fb-soft\" }, \" finish at or above\")));", "h(\"span\", { class: \"fb-soft\" }, \" finish at or above\" + (beside(m) && \", \" + beside(m)))));"], ["if (m.p !== null && beside(m)) out.push(", "if (false) out.push("]] }],
  ["a record the first opening leaves out", "info", { [PAGE]: [["if (since && info.getAttribute(\"aria-expanded\") === \"true\") UI.openInfo(info);", ""]] }],
  ["a rail that reads without its date", "tablet", { "flows-ticker-glance.js": [["[F.day(st.chart.selRow().expiry)].concat(railParts(st.m, st.chart.selRow(), K))", "railParts(st.m, st.chart.selRow(), K)"]] }],
  ["the candles held back by a late file", "late", { "flows-bars.js": [["Promise.race([bring(first), new Promise((done) => setTimeout(done, GEO.WAIT))])", "bring(first)"]] }],
]) {
  const found = await battery(patch, [group]);
  planted++;
  if (process.env.SHOW) console.log(name, "->", found.slice(0, 2).join(" | ").slice(0, 260));
  assert.ok(found.length > 0, "PLANTED WRONG BUILD, " + name + ": no rule failed");
}
await browser.close();
console.log(`✓ flows-odds-render: ${checks} battery over ${Object.keys(SIZE).length} sizes and seven groups, ${planted} planted wrong builds each failed`);
