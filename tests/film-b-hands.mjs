import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import { bootFilm } from "./lib/film-boot.mjs";
import { installClock } from "./lib/virtual-clock.mjs";

let checks = 0;
const ROOT = new URL("../", import.meta.url), HOST = "https://light.test", FILMS = ["did", "var", "logit", "mle"];
const OWN = Object.fromEntries(FILMS.map((id) => [id, bootFilm(id)]));
const SIZES = { small: [320, 568], phone: [390, 844], side: [844, 390], desk: [1440, 900], wide: [2560, 1440] };
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>A page</title><link rel="stylesheet" href="/assets/css/base.css?v=9"><script defer src="/assets/js/light.js?v=9"></script></head><body><main style="padding:24px"><a href="/elsewhere" id="before">Before</a><button id="go" data-play="ols">Play the idea</button><div style="height:1400px"></div><span id="poster" style="display:block;width:300px"></span><div id="fig" style="width:340px"></div><canvas id="own" style="display:block;width:300px;height:200px"></canvas><div style="height:600px"></div></main></body></html>`;

const browser = await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

const took = [], LAST = new Map(), run = async (name, o) => { const t0 = Date.now(); try { return await STEPS[name](o); } catch (e) { return [`${name} stopped: ${String(e.message).split("\n")[0]} at ${(/light-render\.mjs:(\d+)/.exec(e.stack) || [])[1]} ${[...LAST.values()].flat().slice(0, 3).join(" ")}`]; } finally { took.push(`${o.patch ? "planted " : ""}${name} ${Math.round((Date.now() - t0) / 1000)} s`); } };

async function open(o = {}) {
  const [width, height] = SIZES[o.size || "phone"], asks = [], errors = [];
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: !!o.touch, isMobile: !!o.touch, reducedMotion: o.reduced ? "reduce" : "no-preference" }), page = await context.newPage();
  if (o.flat) await page.addInitScript(() => { const was = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return kind === "webgl2" ? null : was.call(this, kind, ...a); }; });
  page.on("pageerror", (e) => errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== HOST) return route.abort();
    if (!u.pathname.startsWith("/assets/")) return route.fulfill({ contentType: "text/html", body: PAGE });
    if (/\.(js|css)$/.test(u.pathname)) asks.push(u.pathname + u.search);
    let body;
    try { body = readFileSync(new URL("." + u.pathname, ROOT)); } catch { return route.fulfill({ status: 404, body: "" }); }
    for (const [from, to] of (o.patch && o.patch[u.pathname]) || []) body = Buffer.from(String(body).replace(from, () => to));
    return route.fulfill({ contentType: TYPES[path.extname(u.pathname)] || "application/octet-stream", body });
  });
  await page.goto(HOST + "/a/page" + (o.hash || ""), { waitUntil: "load" });
  await page.waitForFunction(() => window.Light);
  if (o.accept !== false) await page.evaluate(() => Light.accept(true));
  LAST.set(o, errors);
  return { page, context, asks, errors };
}
const shown = (page) => page.waitForFunction(() => { const d = document.querySelector("dialog.fm"); return d && d.dataset.state === "on"; }, null, { timeout: 60000 });
const play = async (page, id = "ols", from = "#go") => { await page.evaluate(([q, f]) => { const b = document.querySelector(q); b.dataset.play = f; b.focus(); }, [from, id]); await page.keyboard.press("Enter"); await shown(page); };
const state = (page) => page.evaluate(() => Light.state());
const words = (page) => page.evaluate(() => Object.fromEntries([["kind", ".fm-eye"], ["figure", ".fm-fig"], ["say", ".fm-line"], ["note", ".fm-note"], ["live", ".fm-sr"], ["hint", ".fm-hint"]].map(([k, q]) => [k, document.querySelector(q).textContent])));
const tick = (page, ms, step = ms > 1000 ? 48 : 16) => page.evaluate(([t, s]) => window.__vc.advance(t, s), [ms, step]);
const lit = async (page, clip) => {
  const shot = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (b) => { const img = new Image(); img.src = "data:image/png;base64," + b; await img.decode(); const two = document.createElement("canvas"); two.width = img.width; two.height = img.height; const g = two.getContext("2d"); g.drawImage(img, 0, 0); return [...g.getImageData(0, 0, img.width, img.height).data].filter((v, i) => i % 4 === 1 && v > 70).length; }, shot);
};

const STEPS = {
  async opening(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { page, context, asks, errors } = await open(o);
    t(asks.join() === "/assets/css/base.css?v=9,/assets/js/light.js?v=9", "a page that plays nothing loads the engine alone: " + asks.join());
    await play(page);
    t(asks.slice(2).sort().join() === "/assets/css/film.css?v=9,/assets/js/films/ols.js?v=9", "a press loads the film and its sheet, by the page's own version: " + asks.slice(2).join());
    await page.evaluate(() => Light.seek(1, 1e5));
    const at = await page.evaluate(() => {
      const d = document.querySelector("dialog.fm"), r = d.getBoundingClientRect(), seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility === "visible";
      return { modal: d.matches(":modal"), name: d.getAttribute("aria-label"), inside: d.contains(document.activeElement), box: [r.left, r.top, r.width, r.height].join(), bars: d.querySelectorAll(".fm-bar").length, bar: Math.min(...[...d.querySelectorAll(".fm-bar")].map((b) => b.getBoundingClientRect().height)), named: [...d.querySelectorAll("button, a")].every((b) => (b.getAttribute("aria-label") || b.textContent).trim()), small: [...d.querySelectorAll(".fm-b, .fm-grip")].filter(seen).map((b) => { const q = b.getBoundingClientRect(); return Math.min(q.width, q.height); }) };
    });
    t(at.modal && at.inside && at.name === "Ordinary least squares", "it is modal, has a name and holds the focus");
    t(at.box === [0, 0, ...SIZES.phone].join(), "it covers the window: " + at.box);
    t(at.bars === 5 && at.named && at.bar >= 24, "one bar a picture, every control has a name");
    t(at.small.length === 4 && Math.min(...at.small) >= 44, "a finger finds every control: " + at.small.join());
    for (const id of o.films || FILMS) {
      if (id !== "ols") { await page.evaluate(() => Light.close()); await play(page, id); }
      const own = OWN[id];
      for (let i = 0; i < own.film.pictures.length; i++) {
        await page.evaluate((n) => Light.seek(n, 1e5), i);
        const got = await words(page), want = own.text(i);
        for (const k of ["kind", "figure", "say", "note"]) t(got[k] === want[k], `${id} ${i + 1}: its ${k} is what the film says: ${got[k]} / ${want[k]}`);
        t(got.live.includes(want.say) && got.live.includes(want.figure), `${id} ${i + 1}: a screen reader hears the finished picture once`);
      }
    }
    await page.mouse.move(200, 500); await page.mouse.wheel(0, 700); await page.keyboard.press("PageDown"); await page.waitForTimeout(300);
    t((await page.evaluate(() => scrollY)) === 0, "the page behind does not scroll away");
    await page.keyboard.press("Escape");
    const after = await page.evaluate(() => ({ gone: !document.querySelector("dialog"), back: document.activeElement && document.activeElement.id }));
    t(after.gone && after.back === "go", "Escape closes it and gives the focus back");
    t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
    await context.close();
    return bad;
  },
  async playing(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { page, context } = await open(o), [w, h] = SIZES.phone, ids = OWN.ols.film.pictures.map((p) => p.id);
    await page.evaluate(() => Light.warm("ols"));
    await installClock(page);
    await play(page);
    await tick(page, 700);
    const early = await words(page);
    t(/^\d+$/.test(early.figure) && Number(early.figure) < 100, "the figure runs with the light: " + early.figure);
    t((await page.evaluate(() => document.querySelector(".fm-say").dataset.said)) === "0", "the sentence waits for the picture it speaks of");
    await tick(page, 3000);
    t((await page.evaluate(() => document.querySelector(".fm-say").dataset.said)) === "1" && (await words(page)).figure === "100", "and is said when it stands");
    await tick(page, OWN.ols.film.pictures[0].hold);
    t((await state(page)).picture === ids[1], "the next picture follows by itself");
    await page.keyboard.press(" ");
    const bar = () => page.evaluate(() => document.querySelectorAll(".fm-bar i")[1].style.transform), w0 = await bar();
    await tick(page, 14000);
    t((await state(page)).picture === ids[1] && (await bar()) === w0 && (await page.getAttribute(".fm-b.is-pause", "aria-label")) === "Play", "Space stops the time");
    await page.keyboard.press(" ");
    await page.keyboard.press("ArrowRight");
    t((await state(page)).picture === ids[2], "the right arrow goes on");
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
    t((await state(page)).picture === ids[0], "the left arrow goes back, and not past the first");
    await page.mouse.click(w * 0.8, h * 0.9);
    t((await state(page)).picture === ids[1], "a tap on the right goes on");
    await page.mouse.click(w * 0.1, h * 0.9);
    t((await state(page)).picture === ids[0], "a tap on the left goes back");
    const swipe = async (x0, y0, x1, y1) => { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2); await page.mouse.move(x1, y1); await page.mouse.up(); };
    await swipe(w * 0.8, h * 0.9, w * 0.3, h * 0.9);
    t((await state(page)).picture === ids[1], "a swipe to the left goes on");
    await swipe(w * 0.3, h * 0.9, w * 0.8, h * 0.9);
    t((await state(page)).picture === ids[0], "a swipe to the right goes back");
    await tick(page, 400);
    const ms = (await state(page)).ms;
    await page.mouse.move(w * 0.7, h * 0.9); await page.mouse.down();
    await page.waitForFunction(() => document.querySelector("dialog.fm").dataset.held === "1", null, { timeout: 8000, polling: 40 }).catch(() => null);
    await tick(page, 3000);
    const held = await state(page);
    t(held.ms - ms < 60 && held.picture === ids[0], "held, the picture stands");
    await page.mouse.up();
    t((await state(page)).picture === ids[0], "and letting go does not turn the page");
    await page.evaluate((n) => { for (let i = 0; i < n; i++) document.querySelector("dialog.fm").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); }, ids.length);
    await tick(page, 4000);
    const end = await page.evaluate(() => ({ s: Light.state().picture, last: !document.querySelector(".fm-last").hidden, door: document.querySelector(".fm-door").getAttribute("href"), next: [...document.querySelectorAll(".fm-doors button")].map((b) => b.textContent).join(), small: Math.min(...[...document.querySelectorAll(".fm-last a, .fm-last button")].map((e) => e.getBoundingClientRect().height)), wait: window.__vc.pending() }));
    t(end.s === "end" && end.last && end.door === "/lab/ordinary-least-squares/" && end.next === "Next idea: Instrumental variables" && end.small >= 44, "the end offers the first lesson, the next idea and a second play: " + JSON.stringify(end));
    t(end.wait === 0, "and nothing runs any more");
    await page.click(".fm-doors button");
    await page.waitForFunction(() => Light.state().film === "iv2sls");
    await tick(page, 300);
    t((await state(page)).picture === "hidden" && (await page.getAttribute("dialog.fm", "aria-label")) === "Instrumental variables", "the next idea begins in the same window");
    await swipe(w * 0.5, h * 0.5, w * 0.5, h * 0.5 + 160);
    t((await state(page)).on === false && (await page.evaluate(() => !document.querySelector("dialog"))), "a swipe down closes it");
    await tick(page, 400);
    t((await page.evaluate(() => window.__vc.pending())) === 0, "and stops its clock");
    await context.close();
    return bad;
  },
  async finger(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { page, context } = await open(o), own = OWN.ols;
    await page.evaluate(() => Light.warm("ols"));
    await installClock(page);
    await play(page);
    await page.keyboard.press("ArrowRight");
    await tick(page, 6000);
    const grip = () => page.evaluate(() => { const g = document.querySelector(".fm-grip"), r = g.getBoundingClientRect(); return { x: r.left + 24, y: r.top + 24, now: Number(g.getAttribute("aria-valuenow")), text: g.getAttribute("aria-valuetext"), on: g.classList.contains("is-on"), role: g.getAttribute("role"), label: g.getAttribute("aria-label"), min: Number(g.getAttribute("aria-valuemin")), max: Number(g.getAttribute("aria-valuemax")) }; });
    const near = (a, b) => Math.abs(Number(a.replace(/,/g, "")) - Number(b.replace(/,/g, ""))) < 0.11;
    const g0 = await grip();
    t(g0.on && g0.role === "slider" && g0.label && g0.text === own.pic("squares").touch.text(own.at("squares")) && g0.min === -1.7 && g0.max === 1, "the handle is a slider with a name, bounds and words: " + JSON.stringify(g0));
    t((await words(page)).hint === "Take the line and tilt it", "the page says what can be taken hold of");
    await page.mouse.move(g0.x, g0.y); await page.mouse.down();
    for (const dy of [30, 60, 90]) {
      await page.mouse.move(g0.x, g0.y + dy);
      await tick(page, 16);
      const g = await grip(), s = await words(page), want = own.text("squares", undefined, { tilt: g.now });
      t(Math.abs(g.y - g0.y - dy) < 1.5, `the handle stays under the finger (${g.y - g0.y} of ${dy})`);
      t(g.now < 0 && near(s.figure, want.figure) && s.say.split(" ").slice(0, 2).join(" ") === want.say.split(" ").slice(0, 2).join(" "), `figure and sentence are those of the held line in the same frame: ${s.figure} ${s.say} / ${want.figure} ${want.say}`);
    }
    t((await state(page)).grab === true, "a picture that is held does not run on");
    await page.mouse.up();
    await tick(page, 2500);
    const home = await words(page), g1 = await grip();
    t(home.figure === own.text("squares").figure && Math.abs(g1.y - g0.y) < 1, "let go, the line swings home: " + home.figure);
    await tick(page, 30000);
    t((await state(page)).picture === "squares" && home.hint === "Tap to go on", "a picture that was touched waits for the reader: " + home.hint);
    await page.focus(".fm-grip");
    await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowRight");
    await tick(page, 32);
    const g2 = await grip(), s2 = await words(page);
    t(Math.abs(g2.now - 0.15) < 1e-6 && (await state(page)).picture === "squares" && near(s2.figure, own.text("squares", undefined, { tilt: 0.15 }).figure), "arrows move the handle while it has the focus, by its step: " + g2.now);
    await page.keyboard.press("End"); await tick(page, 32);
    t((await grip()).now === 1, "End goes to its end");
    await page.mouse.click(SIZES.phone[0] * 0.8, SIZES.phone[1] * 0.95);
    t((await state(page)).picture === "bowl", "a tap goes on");
    await tick(page, 9000);
    const b = await grip();
    await page.mouse.move(b.x, b.y); await page.mouse.down(); await page.mouse.move(b.x - 60, b.y); await page.mouse.move(b.x - 90, b.y); await tick(page, 16);
    const s3 = await state(page), w3 = await words(page);
    await page.mouse.up();
    t(s3.picture === "bowl" && Number(w3.figure) > 116.8, "a pull at the handle is not a swipe: " + w3.figure);
    await context.close();
    return bad;
  },
  async flick(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { page, context } = await open({ ...o, touch: true }), cdp = await context.newCDPSession(page);
    const send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const flick = async (x0, y0, x1, y1) => { await send("touchStart", x0, y0); for (let i = 1; i <= 5; i++) { await send("touchMove", x0 + (x1 - x0) * i / 5, y0 + (y1 - y0) * i / 5); await page.waitForTimeout(12); } await send("touchEnd"); };
    await play(page);
    const spot = await page.evaluate(() => { const r = document.querySelector(".fm-b.is-pause").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    let kept = 0;
    for (let i = 0; i < 4; i++) {
      const was = (await state(page)).paused;
      await flick(i % 2 ? 90 : 330, 700, i % 2 ? 330 : 90, 690);
      await page.waitForTimeout(100);
      await send("touchStart", ...spot); await page.waitForTimeout(20); await send("touchEnd");
      await page.waitForTimeout(250);
      if ((await state(page)).paused !== was) kept++;
    }
    t(kept === 4, `a tap right after a quick swipe counts (${kept} of 4)`);
    t((await state(page)).i === 0, "and every swipe turned one picture");
    await context.close();
    return bad;
  },
  async still(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { page, context, errors } = await open({ ...o, reduced: true, hash: "#play=panel.3" });
    await shown(page);
    t((await state(page)).film === "panel" && (await state(page)).picture === "slide", "an address opens a film at a picture");
    const want = OWN.panel.text("slide"), got = await words(page);
    t(got.figure === want.figure && got.say === want.say, "with reduced motion the finished picture stands at once: " + got.figure);
    const moves = await page.evaluate(() => [...document.querySelectorAll("dialog.fm, dialog.fm *")].flatMap((e) => ["", "::before"].map((q) => [e.className, getComputedStyle(e, q)])).filter(([, c]) => c.animationName !== "none" || c.transitionDuration.split(", ").some((v) => v !== "0s")).map(([n]) => n));
    t(!moves.length, "and nothing on the page moves: " + [...new Set(moves)].join());
    await installClock(page);
    await tick(page, 20000);
    t((await state(page)).picture === "slide", "no picture turns by itself");
    const n = await lit(page, { x: 0, y: 300, width: 390, height: 420 });
    t(n > 400, `and it is drawn: ${n} lit points`);
    await page.click(".fm-b.is-text");
    const list = await page.evaluate(() => ({ open: !document.querySelector(".fm-text").hidden, pressed: document.querySelector(".fm-b.is-text").getAttribute("aria-pressed"), rows: [...document.querySelectorAll(".fm-text-r")].map((r) => [r.querySelector("span").textContent, r.querySelector("b").textContent, r.querySelector("p").textContent]) }));
    t(list.open && list.pressed === "true" && JSON.stringify(list.rows) === JSON.stringify(OWN.panel.film.pictures.map((_, i) => { const l = OWN.panel.text(i); return [l.kind, l.figure, l.say + " " + l.note]; })), "the whole story reads as a list");
    await page.click(".fm-text-r >> nth=0");
    t((await state(page)).picture === "pooled" && (await page.evaluate(() => document.querySelector(".fm-text").hidden)), "a row opens its picture");
    await page.keyboard.press("Escape");
    t((await page.evaluate(() => location.hash)) === "", "closing clears the address");
    t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
    await context.close();
    return bad;
  },
  async plain(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, shots = [];
    for (const flat of [false, true]) {
      const { page, context, errors } = await open({ ...o, size: "phone", flat });
      await play(page, "iv2sls");
      if (flat) t((await words(page)).figure === OWN.iv2sls.text("hidden").figure, "a film that cannot be animated opens as its finished pictures");
      for (const i of [1, 3]) {
        const s = await page.evaluate((k) => Light.seek(k, 1e5), i);
        t(s.live === !flat && s.figure === OWN.iv2sls.text(i).figure, `${flat ? "without" : "with"} a graphics card picture ${i + 1} says ${s.figure}`);
        await page.evaluate(() => new Promise((q) => setTimeout(q, 900)));
        shots.push((await page.screenshot()).toString("base64"));
      }
      if (flat) for (const [i, k] of [[2, 0], [4, 1]]) {
        const [mean, most] = await page.evaluate(async ([a, b]) => {
          const read = async (s) => { const m = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (q) => q.charCodeAt(0))], { type: "image/png" }), { resizeWidth: 39, resizeHeight: 84, resizeQuality: "high" }), c = new OffscreenCanvas(39, 84).getContext("2d"); c.drawImage(m, 0, 0); return c.getImageData(0, 0, 39, 84).data; };
          const x = await read(a), y = await read(b);
          let sum = 0, top = 0;
          for (let j = 0; j < x.length; j++) { const d = Math.abs(x[j] - y[j]); sum += d; top = Math.max(top, d); }
          return [sum / x.length, top];
        }, [shots[k], shots[k + 2]]);
        t(mean < 1.2 && most < 40, `picture ${i} is the same light either way: ${mean.toFixed(2)} in the mean, ${most} at most`);
      }
      t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
      await context.close();
    }
    return bad;
  },
  async says(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { page, context, errors } = await open(o);
    for (const id of FILMS) {
      await play(page, id);
      for (let i = 0; i < OWN[id].film.pictures.length; i++) {
        await page.evaluate((n) => Light.seek(n, 1e5), i);
        const got = await words(page), want = OWN[id].text(i);
        for (const k of ["kind", "figure", "say", "note"]) t(got[k] === want[k], `${id} ${i + 1}: its ${k}: ${got[k]} / ${want[k]}`);
      }
      const hold = OWN[id].film.pictures.map((p) => p.hold || 8000);
      for (let i = 0; i < hold.length; i++) for (let u = 0; u <= 12; u++) {
        await page.evaluate(([n, ms]) => Light.seek(n, ms), [i, hold[i] * u / 12]);
        const q = await page.evaluate(() => { const d = document.querySelector("dialog.fm"), kids = [...d.querySelector(".fm-say").children].filter((e) => e.textContent), tags = [...d.querySelectorAll(".fm-tag")].filter((e) => !e.dataset.gone && Number(getComputedStyle(e).opacity) > 0.2).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, e.textContent]; }); const last = Math.max(...kids.map((e) => e.getBoundingClientRect().bottom)), right = Math.max(...kids.map((e) => { const q = document.createRange(); q.selectNodeContents(e); return q.getBoundingClientRect().right; })); return { last, hit: tags.filter((r) => r[1] < last - 1 && r[0] < right - 1).map((r) => r[4]) }; });
        t(!q.hit.length, `${id} ${i + 1} at ${Math.round(hold[i] * u / 12)}: a label under the words: ${q.hit.slice(0, 3)}`);
      }
      await page.evaluate(() => Light.close());
    }
    t(!errors.length, "no error: " + errors.slice(0, 3).join(" "));
    await context.close();
    return bad;
  },
  async hands(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const size of ["phone", "desk"]) {
      const { page, context, errors } = await open({ ...o, size });
      const frame = () => page.evaluate(() => new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q))));
      const grip = () => page.evaluate(() => { const g = document.querySelector(".fm-grip"), r = g.getBoundingClientRect(); return { x: r.left + 24, y: r.top + 24, on: g.classList.contains("is-on"), now: Number(g.getAttribute("aria-valuenow")), text: g.getAttribute("aria-valuetext"), label: g.getAttribute("aria-label") }; });
      for (const id of FILMS) {
        await play(page, id);
        for (let i = 0; i < OWN[id].film.pictures.length; i++) {
          const pic = OWN[id].film.pictures[i], touch = pic.touch;
          if (!touch) continue;
          for (const [mx, my] of [[36, 0], [-42, 0], [0, 34], [0, -38]]) {
            await page.evaluate((k) => Light.seek(k, 1e5), i);
            await frame();
            const g0 = await grip(), w0 = await words(page);
            t(g0.on, `${size} ${id} ${pic.id}: the handle can be taken`);
            await page.mouse.move(g0.x, g0.y); await page.mouse.down(); await page.mouse.move(g0.x + mx / 2, g0.y + my / 2); await page.mouse.move(g0.x + mx, g0.y + my);
            await frame();
            const g = await grip(), w = await words(page), st = await state(page);
            t(st.grab && st.picture === pic.id, `${size} ${id} ${pic.id}: it is held, the picture stays`);
            const nums = (g.text.replace(/\u2212/g, "-").match(/-?[0-9]+\.?[0-9]*/g) || []).map(Number);
            let want = null;
            if (!touch.key2) want = OWN[id].text(i, undefined, { [touch.key]: g.now }); else { const two = pic.id === "newton" ? nums.slice(-2) : nums; want = OWN[id].text(i, undefined, { [touch.key]: two[0], [touch.key2]: two[1] }); }
            const a = parseFloat(w.figure.replace(/[\u2212]/g, "-").replace(/[^0-9.-]/g, "")), b = parseFloat(want.figure.replace(/[\u2212]/g, "-").replace(/[^0-9.-]/g, ""));
            const close = w.figure === want.figure || Math.abs(a - b) <= Math.max(0.12, Math.abs(b) * (touch.key2 ? 0.12 : 0.02));
            t(close, `${size} ${id} ${pic.id}: the figure is that of the held state: ${w.figure} / ${want.figure} (${g.text})`);
            console.log(`HAND ${size} ${id} ${pic.id} finger ${mx},${my} handle ${(g.x - g0.x).toFixed(1)},${(g.y - g0.y).toFixed(1)} | ${w0.figure} -> ${w.figure} | ${g.text} | ${w.say}`);
            await page.mouse.up();
          }
          await page.evaluate((k) => Light.seek(k, 1e5), i);
          await frame();
          await page.focus(".fm-grip");
          const k0 = await grip(); await page.keyboard.press("ArrowRight"); await frame(); const k1 = await grip(); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); await frame(); const k2 = await grip();
          t(k1.now >= k0.now && k2.now <= k1.now && k1.now !== k2.now, `${size} ${id} ${pic.id}: the arrows move it: ${k0.now} ${k1.now} ${k2.now}`);
        }
        await page.evaluate(() => Light.close());
      }
      t(!errors.length, "no error: " + errors.slice(0, 3).join(" "));
      await context.close();
    }
    return bad;
  },
  async fit(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const size of o.sizes || Object.keys(SIZES)) {
      const { page, context } = await open({ ...o, size });
      for (const id of o.films || FILMS) {
        await play(page, id);
        const n = OWN[id].film.pictures.length;
        for (let i = 0; i <= n; i++) {
          const r = await page.evaluate((k) => Light.seek(k, 1e5), i), name = `${size} ${id} ${i === n ? "end" : OWN[id].film.pictures[i].id}`;
          const got = await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q)));
            const box = (e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom, (e.textContent || "").slice(0, 28)]; }, d = document.querySelector("dialog.fm"), W = innerWidth, H = innerHeight;
            const tags = [...d.querySelectorAll(".fm-tag")].filter((e) => !e.dataset.gone && Number(getComputedStyle(e).opacity) > 0.02).map(box), say = d.querySelector(".fm-say"), kids = say.hidden ? [] : [...say.children].filter((e) => e.textContent), last = kids.length ? Math.max(...kids.map((e) => e.getBoundingClientRect().bottom)) : 0, right = kids.length ? Math.max(...kids.map((e) => { const q = document.createRange(); q.selectNodeContents(e); return q.getBoundingClientRect().right; })) : 0;
            const hint = d.querySelector(".fm-hint"), room = document.createRange(), hits = [];
            room.selectNodeContents(hint);
            const h = hint.textContent ? room.getBoundingClientRect() : { left: 0, right: 0, top: H, bottom: H }, meets = (q) => q[3] > h.top + 1 && q[1] < h.bottom - 1 && q[0] < h.right + 6 && q[2] > h.left - 24;
            tags.forEach((a, k) => tags.slice(k + 1).forEach((b) => { if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 2) hits.push(a[4] + " / " + b[4]); }));
            const split = W > H && H < 520, g = d.querySelector(".fm-grip"), q = g.hidden ? null : g.getBoundingClientRect();
            return { n: tags.length, out: tags.filter((q) => q[0] < 3 || q[2] > W - 3 || q[1] < 40 || q[3] > H - 3 || meets(q)).map((q) => q[4]), hits, cover: tags.filter((q) => (split ? q[0] < right - 1 && q[1] < last - 1 : q[1] < last - 1 && q[0] < right - 1)).map((q) => q[4]), last, split, wide: kids.length ? Math.max(...kids.map((e) => e.scrollWidth - e.clientWidth)) : 0, low: last > H - 8, grip: q ? [q.left + 24, q.top + 24] : null, over: document.documentElement.scrollWidth > W, doors: [...d.querySelectorAll(".fm-last:not([hidden]) :is(a, button)")].map(box), tall: say.hidden ? 0 : say.getBoundingClientRect().bottom };
          });
          t(!got.out.length, `${name}: a label leaves its place: ${got.out.slice(0, 3).join(", ")}`);
          t(!got.hits.length, `${name}: labels meet: ${got.hits.slice(0, 3).join(", ")}`);
          t(!got.cover.length, `${name}: a label covers words: ${got.cover.slice(0, 3).join(", ")}`);
          t(got.wide <= 1 && !got.over && !got.low, `${name}: a sentence runs out of its line`);
          if (got.grip) t(got.grip[0] > 8 && got.grip[0] < SIZES[size][0] - 8 && got.grip[1] > 40 && got.grip[1] < SIZES[size][1] - 30, `${name}: the handle is on the screen (${got.grip.map(Math.round)})`);
          if (i === n) t(got.doors.length === 3 && got.doors.every((q) => q[0] >= 0 && q[2] <= SIZES[size][0] && q[1] > r.box[3] && q[3] <= SIZES[size][1]), `${name}: every way on is on the screen, under the letter: ${JSON.stringify(got.doors)}`);
          t(r.under === 0, `${name}: no light stands in the words: ${r.under}`);
          t(r.box[0] >= -1 && r.box[2] <= SIZES[size][0] + 1 && r.box[3] <= SIZES[size][1], `${name}: every mark is inside the window (${r.box.map(Math.round)})`);
        }
        await page.evaluate(() => Light.close());
      }
      await context.close();
    }
    return bad;
  },
  async figures(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, { page, context, asks, errors } = await open(o);
    const quick = await page.evaluate(() => { const t0 = performance.now(); window.h1 = Light.poster(document.getElementById("poster"), "iv2sls"); window.h2 = Light.touch(document.getElementById("fig"), "ols", "squares"); return performance.now() - t0; });
    await page.waitForTimeout(400);
    t(quick < 60 && !asks.some((a) => a.includes("films/")), "a poster returns at once and loads nothing before it is seen: " + quick.toFixed(1) + " ms");
    await page.evaluate(() => document.getElementById("poster").scrollIntoView());
    await page.waitForFunction(() => document.getElementById("poster").dataset.film === "on" && document.getElementById("fig").dataset.film === "on", null, { timeout: 30000 });
    await page.waitForFunction(() => { const g = document.querySelector("#fig .fm-grip"); return g && g.classList.contains("is-on"); }, null, { timeout: 60000 });
    await page.waitForFunction((f) => document.querySelector("#fig .fm-figline span").textContent === f, OWN.ols.text("squares").say, { timeout: 60000 });
    const boxes = await page.evaluate(() => { document.getElementById("poster").scrollIntoView(); const r = (id) => { const q = document.querySelector(id).getBoundingClientRect(); return { x: q.left, y: q.top, width: q.width, height: q.height }; }; return { poster: r("#poster .fm-room"), fig: r("#fig .fm-room"), text: document.getElementById("poster").textContent, figure: document.querySelector("#fig .fm-figline b").textContent }; });
    t(Math.abs(boxes.poster.width / boxes.poster.height - 1.6) < 0.01 && boxes.text === "", "a poster is sixteen by ten and says nothing");
    const a = await lit(page, boxes.poster), b = await lit(page, boxes.fig);
    t(a > 150 && b > 400, `both are drawn: ${a} and ${b} lit points`);
    t(boxes.figure === OWN.ols.text("squares").figure, "a figure in a page prints its number beside its sentence: " + boxes.figure);
    const g = await page.evaluate(() => { const q = document.querySelector("#fig .fm-grip").getBoundingClientRect(); return [q.left + 24, q.top + 24]; });
    await page.mouse.move(...g); await page.mouse.down(); await page.mouse.move(g[0], g[1] + 25); await page.mouse.move(g[0], g[1] + 40);
    await page.waitForFunction((f) => document.querySelector("#fig .fm-figline b").textContent !== f, OWN.ols.text("squares").figure, { timeout: 20000 }).catch(() => null);
    const held = await page.evaluate(() => [document.querySelector("#fig .fm-figline b").textContent, Number(document.querySelector("#fig .fm-grip").getAttribute("aria-valuenow"))]);
    t(held[1] < -0.05 && Math.abs(Number(held[0]) - Number(OWN.ols.text("squares", undefined, { tilt: held[1] }).figure)) < 0.11, "and answers a finger: " + held.join());
    await page.mouse.up();
    await page.evaluate(() => window.h2.show("intervals"));
    await page.waitForFunction((f) => document.querySelector("#fig .fm-figline b").textContent === f, OWN.ols.text("intervals").figure, { timeout: 60000 });
    t((await page.evaluate(() => document.querySelector("#fig .fm-grip").getAttribute("aria-label"))) === OWN.ols.pic("intervals").touch.label, "a figure can be turned to another picture of its film");
    const drawn = await page.evaluate(async () => { const cv = document.getElementById("own"), s = Light.stage(cv, { draw(p, at, box) { p.beam(20, box.h / 2, box.w - 20, box.h / 2, { w: 2, k: 1 }); return at < 0.2; } }); await new Promise((q) => setTimeout(q, 900)); const f0 = s.t; await new Promise((q) => setTimeout(q, 400)); const still = s.t === f0; s.end(); return { live: s.live, still }; });
    t(drawn.live && drawn.still, "a stage of one's own runs until it says it is done");
    await page.evaluate(() => { window.h1.end(); window.h2.end(); });
    t((await page.evaluate(() => document.querySelectorAll(".fm-room, .fm-figline").length)) === 0, "taken away, nothing of them is left");
    t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
    await context.close();
    return bad;
  },
};

const only = ["fit", "says", "hands"], plant = process.env.LIGHT_PLANT ? new RegExp(process.env.LIGHT_PLANT) : null, part = (process.argv.find((a) => a.startsWith("--part=")) || "").slice(7);
const lanes = async (n, work) => { await Promise.all(Array.from({ length: n }, async () => { while (work.length) await work.shift()(); })); };
try {
  const names = only || (plant || part === "2/2" ? [] : Object.keys(STEPS)), found = {};
  await lanes(2, names.map((n) => async () => { found[n] = await run(n, {}); }));
  for (const n of names) for (const b of found[n]) console.log("BAD", n, b);
  const E = "/assets/js/light.js", C = "/assets/css/film.css", O = "/assets/js/films/ols.js";
  const PLANTS = only || part === "1/2" ? [] : [
    ["a dialog that is not modal", "opening", { [E]: [["S.el.dlg.showModal();", "S.el.dlg.show();"]] }],
    ["the focus lost on closing", "opening", { [E]: [["if (S.back && S.back.isConnected && S.back.focus) S.back.focus();", "if (S.back && S.back.blur) S.back.blur();"]] }],
    ["the film loaded with the page", "opening", { [E]: [["  addEventListener(\"hashchange\", ask);", "  addEventListener(\"hashchange\", ask); load(\"ols\");"]] }],
    ["the sentence of another state", "opening", { [E]: [["write(el.say, l.say);", "write(el.say, S.once || (S.once = l.say));"]] }],
    ["a page that scrolls behind the film", "opening", { [E]: [["for (const type of [\"touchmove\", \"wheel\"]) el.dlg", "for (const type of [\"touchmove\"]) el.dlg"]] }],
    ["a control too small for a finger", "opening", { [C]: [[".fm-b { width: 44px; height: 44px;", ".fm-b { width: 32px; height: 32px;"]] }],
    ["a pause that does not stop the time", "playing", { [E]: [["stand = S.held || S.paused || S.grab || S.stay", "stand = S.held || S.grab || S.stay"]] }],
    ["a held picture that runs on", "playing", { [E]: [["stand = S.held || S.paused || S.grab || S.stay", "stand = S.paused || S.grab || S.stay"]] }],
    ["a clock that runs on at the end", "playing", { [E]: [["!Number.isFinite(T) && !S.flying && !S.dirty) return;", "false) return;"]] }],
    ["a sentence before its picture", "playing", { [E]: [["if (!S.said && S.ms >= (S.pic.after === undefined ? 500 : S.pic.after))", "if (!S.said)"]] }],
    ["the handle a frame behind the finger", "finger", { [E]: [["this.run.hold(this.run.pic.touch.of(x - this.off[0], y - this.off[1], this.run.s, this.run.box));", "const was = this.was; this.was = [x, y]; if (was) this.run.hold(this.run.pic.touch.of(was[0] - this.off[0], was[1] - this.off[1], this.run.s, this.run.box));"]] }],
    ["a figure that waits for the finger to leave", "finger", { [E]: [["if (S.pic.id !== \"end\") speak(S.pic, S.run.s);", "if (S.pic.id !== \"end\" && !S.grab) speak(S.pic, S.run.s);"]] }],
    ["a touched picture that turns by itself", "finger", { [E]: [["if (what === \"drop\" || what === \"key\") { S.stay = true;", "if (what === \"drop\" || what === \"key\") { S.stay = false;"]] }],
    ["arrows that turn the page from the handle", "finger", { [E]: [["e.preventDefault(); e.stopPropagation();\n      this.el.dataset.used", "e.preventDefault();\n      this.el.dataset.used"]] }],
    ["a line that does not swing home", "finger", { [O]: [["max: 1, step: 0.05, back: true, label: \"Slope of the line\"", "max: 1, step: 0.05, label: \"Slope of the line\""]] }],
    ["a drag that eats the next tap", "flick", { [E]: [["for (const type of [\"touchmove\", \"wheel\"]) el.dlg", "for (const type of [\"wheel\"]) el.dlg"]] }],
    ["pictures that turn under reduced motion", "still", { [E]: [["const calm = () => REDUCED.matches || !S.lens.live;", "const calm = () => false;"]] }],
    ["words that glide under reduced motion", "still", { [C]: [[":is(.fm, .fm-fig-host) :is(.fm-say > *, .fm-tag, .fm-grip, .fm-top, .fm-hint, a, button) { transition: none !important; }", ""]] }],
    ["a deck that stops at the start of its story", "still", { [E]: [["S.ms = Number.isFinite(S.run.T) ? S.run.T : 1e9;", "S.ms = 0;"]] }],
    ["halos drawn as flat discs", "plain", { [E]: [["v = e * (s1 / Math.sqrt(a2 + s1 * s1) - s0 / Math.sqrt(a2 + s0 * s0)) / a2 * steps(far, far * 0.55, r)", "v = e * 0.4"]] }],
    ["labels on top of each other", "fit", { [O]: [["p.label(\"sum\", c.col, box.foot, \"their sum\", { align: \"c\" })", "p.label(\"twice\", c.col - 9, box.foot + 4, \"their sum\", { align: \"c\" }).label(\"sum\", c.col, box.foot, \"their sum\", { align: \"c\" })"]] }],
    ["a picture that climbs into the words", "fit", { [E]: [["y = split ? 86 : Math.max(least, words + 18)", "y = split ? 86 : top"]] }],
    ["a poster that loads at once", "figures", { [E]: [["if (!list[list.length - 1].isIntersecting || T.seen) return;", "if (T.seen) return;"]] }],
    ["a figure deaf to the finger", "figures", { [E]: [["room.addEventListener(\"pointerdown\"", "grip.el.style.pointerEvents = \"none\"; room.addEventListener(\"nothing\""]] }],
    ["a stage that never rests", "figures", { [E]: [["if (paint(t, true) === false) { awake = false; last = 0; return; }", "paint(t, true);"]] }],
  ].filter(([title]) => !plant || plant.test(title));
  for (const [name, , patch] of PLANTS) for (const [file, edits] of Object.entries(patch)) for (const [from] of edits) assert.equal(readFileSync(new URL("." + file, ROOT), "utf8").split(from).length, 2, `the planted build "${name}" no longer applies exactly once to ${file}: ${from}`);
  const alive = [];
  await lanes(2, PLANTS.map(([name, step, patch]) => async () => { const bad = await run(step, { patch, sizes: ["desk"], films: ["ols"] }); if (!bad.length) alive.push(name); }));
  assert.deepEqual(alive, [], "planted wrong builds that passed");
  const held = `${FILMS.length} films open on one press, say what their numbers say, stop, turn and answer a finger in the same frame, stand finished under reduced motion, look the same without a graphics card and keep every label clear at five sizes`;
  console.log(`\u2713 light-render: ${checks} assertions \u2014 ${[names.length ? held : "", PLANTS.length ? `${PLANTS.length} planted wrong builds caught` : ""].filter(Boolean).join(", ")}`);
} finally {
  console.log(took.join(", "));
  await browser.close();
}
