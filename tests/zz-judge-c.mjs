import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const LOCAL = process.env.JUDGE_TREE || "";
const { chromium } = LOCAL ? createRequire("/home/user/anilkaya.org/tests/package.json")("playwright") : await import("playwright");
const part = Number((process.argv.find((a) => a.startsWith("--part=")) || "--part=1").split("=")[1]), ROOT = LOCAL ? new URL("file://" + LOCAL + "/") : new URL("../", import.meta.url), HOST = "https://films.test";
const jobs = JSON.parse(readFileSync(LOCAL ? process.env.JUDGE_JOBS : new URL("zz-judge-c.json", import.meta.url), "utf8"))[part - 1] || [];
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const SIZES = { m: [390, 844, 2, true], s: [320, 568, 2, true], l: [844, 390, 2, true], d: [1440, 900, 1, false], w: [2560, 1440, 1, false], x: [1920, 1080, 1, false], t: [1024, 768, 1, false] };
const HOSTS = { m: [358, 280], s: [288, 280], l: [788, 250], d: [643, 544], w: [1641, 1080], x: [900, 700], t: [470, 372] };
const OUT = process.env.JUDGE_OUT || "";
if (OUT) mkdirSync(OUT, { recursive: true });
const say = (name, data) => { if (OUT) { writeFileSync(path.join(OUT, name + ".jpg"), data); return; } const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
if (LOCAL) await (await import("/tmp/claude-0/-home-user-anilkaya-org/8b724476-a608-5cd4-8082-5d2bfd2a4504/scratchpad/ov/slot.mjs")).slot({ wait: Number(process.env.GATE || 600), name: "judge-c" });
const browser = await chromium.launch({ ...(LOCAL ? { executablePath: "/opt/pw-browsers/chromium" } : {}), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const FACE = `<style>@font-face{font-family:"Google Sans";src:url("/assets/fonts/GoogleSans-latin.woff2") format("woff2");font-weight:400 700}@font-face{font-family:"Google Sans";src:url("/assets/fonts/GoogleSans-greek.woff2") format("woff2");font-weight:400 700;unicode-range:U+0370-03FF}body{margin:0;background:#07080b;color:#f3f5f9;font-family:"Google Sans",sans-serif}</style>`;
const FILM = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Films</title>${FACE}<link rel="stylesheet" href="/assets/css/film.css" data-film><script defer src="/assets/js/light.js"></script></head><body></body></html>`;
const LESSON = (w, h, touch) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>A lesson</title><link rel="stylesheet" href="/assets/css/base.css?v=9"><link rel="stylesheet" href="/assets/css/site.css?v=9"><link rel="stylesheet" href="/assets/css/site-course.css?v=9"><script defer src="/assets/js/light.js?v=9"></script><style>body{margin:0!important;padding:${touch ? 16 : 40}px!important;background:#07080b;color:#f3f5f9}#fig{width:${w}px;position:relative!important;top:0!important}#fig .fm-room{height:${h}px!important;aspect-ratio:auto!important}#fig .fm-figline{min-height:${touch ? 80 : 34}px}</style></head><body class="bench"><div id="fig" class="stage__touch"></div><div style="height:900px"></div></body></html>`;
const t0 = Date.now();
for (const { film, picture, size = "d", at = [], story = [], tag = "", lesson = false, cols: want, quality = 82, single = false, calm = false, quick = false } of jobs) {
  const [W, H, dpr, touch] = SIZES[size], [hw, hh] = HOSTS[size];
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, reducedMotion: calm ? "reduce" : "no-preference" }), page = await ctx.newPage();
  await page.addInitScript(() => { let own; Object.defineProperty(window, "Light", { configurable: true, get: () => own, set: (v) => { own = v && v.film ? Object.freeze({ ...v, film: (id, def) => { for (const p of def.pictures) if (p.touch) { const at0 = p.touch.at; p.touch.at = (s, box) => { window.__hand = { s, box, p, at: at0, id: p.id }; return at0(s, box); }; } return v.film(id, def); } }) : v; } }); });
  page.on("pageerror", (e) => console.log("ERROR", film, picture, size, String(e.message).slice(0, 300)));
  await page.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.origin !== HOST) return route.abort(); if (!u.pathname.startsWith("/assets/")) return route.fulfill({ contentType: "text/html", body: lesson ? LESSON(hw, hh, touch) : FILM }); try { return route.fulfill({ contentType: TYPES[path.extname(u.pathname)] || "application/octet-stream", body: readFileSync(new URL("." + u.pathname, ROOT)) }); } catch { return route.fulfill({ status: 404, body: "" }); } });
  await page.goto(HOST + "/a/lesson", { waitUntil: "load" });
  const files = [], name = `${film}-${picture}-${size}${lesson ? "-lesson" : ""}${tag}`;
  const grab = async (label) => { const clip = lesson ? await page.evaluate(() => { const r = document.getElementById("fig").getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: r.width + 16, height: r.height + 16 }; }) : undefined; files.push([label, await page.screenshot({ type: "jpeg", quality, ...(clip ? { clip } : {}) })]); };
  const read = () => page.evaluate((lesson) => { const g = document.querySelector(".fm-grip"), r = g.getBoundingClientRect(), h = window.__hand, t = h && h.p.touch, q = (c) => { const e = document.querySelector(c); return e ? e.textContent : ""; }; return { grip: [r.x + r.width / 2, r.y + r.height / 2], on: g.classList.contains("is-on"), figure: lesson ? q(".fm-figline b") : q(".fm-fig"), say: lesson ? q(".fm-figline span") : q(".fm-say"), note: lesson ? "" : q(".fm-note"), kind: lesson ? "" : q(".fm-eye"), hint: lesson ? "" : q(".fm-hint"), v: h ? (t.key2 ? [h.s[t.key], h.s[t.key2]] : h.s[t.key]) : null, aria: g.getAttribute("aria-valuetext"), label: g.getAttribute("aria-label"), tags: [...document.querySelectorAll(".fm-tag:not([data-gone])")].filter((e) => +getComputedStyle(e).opacity > 0.12).map((e) => e.textContent) }; }, lesson);
  const line = (label, r) => console.log("SAID", name, label, JSON.stringify(r.v), "|", r.kind, "|", r.figure, "|", r.say, "|", r.note, "|", r.aria, "|", r.tags.join(" ; "));
  let n = 0;
  if (lesson) {
    await page.evaluate(([f, p]) => { Light.accept && Light.accept(true); window.hand = Light.touch(document.getElementById("fig"), f, p); }, [film, picture]);
    await page.waitForFunction(() => document.getElementById("fig").dataset.film === "on", null, { timeout: 60000 });
    for (const ms of story) { await page.waitForFunction((ms) => window.__hand && performance.now() > (window.__t0 || (window.__t0 = performance.now())) + ms, ms, { timeout: 60000 }).catch(() => null); await grab(`story ${ms}`); line(`story ${ms}`, await read()); }
    await page.waitForFunction(() => document.querySelector(".fm-grip").classList.contains("is-on"), null, { timeout: 90000 }).catch(() => console.log("NOGRIP", name));
    await page.waitForTimeout(calm ? 800 : 3500);
  } else {
    await page.evaluate(async (id) => { Light.accept && Light.accept(true); await Promise.all(["500 20px", "400 14px"].map((q) => document.fonts.load(`${q} "Google Sans"`))); await Light.play(id); }, film);
    n = await page.evaluate((p) => Light.state().ids.indexOf(p), picture);
    if (n < 0) { console.log("NOPICTURE", picture); await ctx.close(); continue; }
    for (const ms of story) { await page.evaluate(([i, ms]) => Light.seek(i, ms), [n, ms]); await page.waitForTimeout(500); await grab(`story ${ms}`); line(`story ${ms}`, await read()); }
    const r = await page.evaluate(([i, ms]) => Light.seek(i, ms), [n, 60000]);
    console.log("UNDER", name, r.under, "marks", r.marks);
    await page.waitForTimeout(700);
  }
  const rest = await read(); await grab("rest"); line("rest", rest);
  if (at.length && rest.on) {
    const where = await page.evaluate((list) => { const { s, box, p, at } = window.__hand, t = p.touch; return list.map((v) => { const q = { ...s }; if (Array.isArray(v)) { q[t.key] = v[0]; q[t.key2] = v[1]; } else q[t.key] = v; if (p.at) p.at(q); return at(q, box).slice(0, 2); }); }, at);
    const room = lesson ? await page.evaluate(() => { const r = document.querySelector(".fm-room").getBoundingClientRect(); return [r.x, r.y]; }) : [0, 0];
    const cdp = touch ? await ctx.newCDPSession(page) : null, start = rest.grip;
    const press = async (x, y) => touch ? cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }) : (await page.mouse.move(x, y), page.mouse.down());
    const move = async (x, y) => touch ? cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }) : page.mouse.move(x, y);
    const leave = async () => touch ? cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) : page.mouse.up();
    await press(...start);
    let was = start;
    for (let i = 0; i < at.length; i++) {
      const to = [room[0] + where[i][0], room[1] + where[i][1]], steps = quick ? 2 : 6;
      for (let q = 1; q <= steps; q++) { await move(was[0] + (to[0] - was[0]) * q / steps, was[1] + (to[1] - was[1]) * q / steps); await page.waitForTimeout(quick ? 8 : 24); }
      was = to; await page.waitForTimeout(650);
      const r = await read(), label = `asked ${JSON.stringify(at[i])}`; await grab(label); line(label, r);
    }
    await leave(); await page.waitForTimeout(400);
    if (quick && !lesson) {
      const s0 = await page.evaluate(() => Light.state().i); if (touch) await page.touchscreen.tap(W * 0.8, H * 0.3); else await page.mouse.click(W * 0.8, H * 0.2);
      await page.waitForTimeout(300); console.log("TAP", name, "from picture", s0, "to", await page.evaluate(() => Light.state().i));
    } else { await page.waitForTimeout(2200); await grab("let go"); line("let go", await read()); }
  } else if (at.length) console.log("NOGRIP", name);
  await ctx.close();
  if (single) { files.forEach(([label, d], i) => say(`${name}-${String(i).padStart(2, "0")}-${label.replace(/[^a-z0-9.]+/gi, "_")}`, d)); continue; }
  const cw = lesson ? { m: 374, s: 304, l: 804, d: 659, w: 1000, x: 900, t: 486 }[size] : { m: 390, s: 320, l: 844, d: 720, w: 1280, x: 960, t: 768 }[size], cols = want || (lesson ? { m: 5, s: 6, l: 2, d: 3, w: 2, x: 2, t: 4 }[size] : { m: 5, s: 6, l: 2, d: 3, w: 2, x: 2, t: 3 }[size]);
  const sheet = await browser.newContext({ viewport: { width: cols * (cw + 8) + 8, height: 400 } }), p = await sheet.newPage();
  await p.setContent(`<body style="margin:8px;background:#333;display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:8px;font:12px sans-serif;color:#fff">` + files.map(([label, d]) => `<div>${label}<img style="width:${cw}px;display:block" src="data:image/jpeg;base64,${d.toString("base64")}"></div>`).join("") + "</body>");
  await p.waitForTimeout(300);
  say(name, await p.screenshot({ type: "jpeg", quality: 80, fullPage: true }));
  await sheet.close();
}
await browser.close();
process.stdout.write(`TOOK ${Math.round((Date.now() - t0) / 1000)} s\n`, () => process.exit(LOCAL ? 0 : 1));
