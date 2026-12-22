import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const part = Number((process.argv[2] || "--part=1").split("=")[1]), ROOT = new URL("../", import.meta.url);
const runs = JSON.parse(readFileSync(new URL("film-look.json", import.meta.url), "utf8"))[part - 1] || [];
const SIZES = { d: [1440, 900, 1], w: [2560, 1440, 1], x: [1920, 1080, 1], m: [390, 844, 2], t: [1024, 768, 1], s: [320, 640, 2], l: [844, 390, 2] };
const FACE = `<style>@font-face{font-family:"Google Sans";src:url("/assets/fonts/GoogleSans-latin.woff2") format("woff2");font-weight:400 700}@font-face{font-family:"Google Sans";src:url("/assets/fonts/GoogleSans-greek.woff2") format("woff2");font-weight:400 700;unicode-range:U+0370-03FF}body{margin:0;background:#07080b;color:#f3f5f9;font-family:"Google Sans",sans-serif}.row{display:flex;gap:16px;margin:16px;flex-wrap:wrap}.p{position:relative;display:block;aspect-ratio:16/10}</style>`;
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Films</title>${FACE}<link rel="stylesheet" href="/assets/css/film.css" data-film><script defer src="/assets/js/light.js"></script></head><body><div id="room"></div></body></html>`;
const TYPES = { js: "text/javascript", css: "text/css", woff2: "font/woff2", json: "application/json" };
const say = (name, data) => { const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const t0 = Date.now();
for (const run of runs) {
  const { film, size = "d", shots, calm, posters, touch, frames } = run, [w, h, dpr] = SIZES[size];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: size === "m", isMobile: size === "m", reducedMotion: calm ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("ERROR", film || "page", size, String(e.message).slice(0, 300)));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: PAGE });
    try { return route.fulfill({ contentType: TYPES[url.pathname.split(".").pop()] || "application/octet-stream", body: readFileSync(new URL("." + url.pathname, ROOT)) }); } catch { return route.fulfill({ status: 404, body: "" }); }
  });
  await page.goto("https://films.test/", { waitUntil: "load" });
  await page.evaluate(async () => { Light.accept && Light.accept(true); await Promise.all(["500 20px", "400 14px"].map((q) => document.fonts.load(`${q} "Google Sans"`))); });
  if (run.stills) {
    await page.evaluate((stills) => {
      const row = document.createElement("div"); row.className = "row"; document.getElementById("room").append(row);
      for (const [id, name] of stills) { const s = document.createElement("span"); s.className = "p"; s.style.width = "340px"; row.append(s); const h = Light.poster(s, id); if (h && h.show) h.show(name); }
    }, run.stills);
    await page.waitForTimeout(run.wait || 7000);
    say(`stills-${size}${run.tag || ""}`, await page.screenshot({ type: "jpeg", quality: 88 }));
    if (run.lean) for (const u of [0.04, 0.96]) {
      const boxes = await page.$$eval(".p", (l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
      for (let i = 0; i < boxes.length; i++) { const [x, y, w, h] = boxes[i]; await page.mouse.move(x + w * 0.5, y + h * 0.5); await page.mouse.move(x + w * u, y + h * 0.5, { steps: 4 }); await page.waitForTimeout(1100); say(`lean-${run.stills[i].join("-")}-${Math.round(u * 100)}`, await page.screenshot({ type: "jpeg", quality: 88, clip: { x, y, width: w, height: h } })); }
    }
    await ctx.close();
    continue;
  }
  if (posters || touch) {
    await page.evaluate(({ posters, touch, film, width }) => {
      const room = document.getElementById("room"), row = document.createElement("div");
      row.className = "row"; room.append(row);
      if (posters) for (const id of posters) for (const wide of [171, 290, 460]) { const s = document.createElement("span"); s.className = "p"; s.style.width = wide + "px"; row.append(s); Light.poster(s, id); }
      if (touch) for (const name of touch) { const s = document.createElement("div"); s.style.width = width + "px"; row.append(s); Light.touch(s, film, name); }
    }, { posters, touch, film, width: run.width || 420 });
    await page.waitForTimeout(run.wait || 9000);
    say(`${posters ? "posters" : film + "-touch"}-${size}${calm ? "-calm" : ""}${run.tag || ""}`, await page.screenshot({ type: "jpeg", quality: 84, fullPage: true }));
    await ctx.close();
    continue;
  }
  await page.evaluate((id) => Light.play(id), film);
  const ids = await page.evaluate(() => Light.state().ids), list = shots || ids.map((_, i) => [i, 30000]);
  let k = 0;
  for (const [i, ms, own] of list) {
    if (own) { await page.evaluate(([i, ms, own]) => Light.seek(i, ms, own), [i, ms, own]); await page.waitForTimeout(700); }
    const r = await page.evaluate(([i, ms, own]) => Light.seek(i, ms, own || undefined), [i, own ? ms + 900 : ms, own || null]);
    await page.waitForTimeout(700);
    const name = `${film}-${size}${calm ? "-calm" : ""}-${String(k++).padStart(2, "0")}-${ids[i]}-${ms}${own ? "-own" : ""}`;
    console.log("SAID", name, "|", r.figure, "|", r.say, "|", r.note, "|", r.box.map((v) => Math.round(v)).join(","));
    say(name, await page.screenshot({ type: "jpeg", quality: 84 }));
  }
  for (const [i, dx, dy] of run.drag || []) {
    await page.evaluate((i) => Light.seek(i, 30000), i);
    await page.waitForTimeout(500);
    const read = () => page.evaluate(() => { const q = document.querySelector('.fm [role="slider"]') || document.querySelector('[role="slider"]'), r = q && q.getBoundingClientRect(); return { figure: Light.state().figure, say: Light.state().say, at: r ? [r.x + r.width / 2, r.y + r.height / 2] : null, now: q ? q.getAttribute("aria-valuetext") : null }; });
    const a = await read(); if (!a.at) { console.log("DRAG", film, size, ids[i], "no handle"); continue; }
    await page.mouse.move(a.at[0], a.at[1]); await page.mouse.down();
    const seen = [];
    for (let q = 1; q <= 12; q++) { await page.mouse.move(a.at[0] + dx * q / 12, a.at[1] + dy * q / 12); await page.waitForTimeout(60); seen.push((await read()).figure); }
    const b = await read(); say(`${film}-${size}-drag-${ids[i]}`, await page.screenshot({ type: "jpeg", quality: 84 }));
    await page.mouse.up(); await page.waitForTimeout(2600);
    const c = await read();
    console.log("DRAG", film, size, ids[i], JSON.stringify({ before: [a.figure, a.now], during: seen, held: [b.figure, b.now, b.say], after: [c.figure, c.now] }));
  }
  if (frames) {
    for (const [i, from] of frames) {
      const cost = await page.evaluate(async ([i, from]) => { Light.seek(i, from); const at = []; await new Promise((done) => { let n = 0; const step = (t) => { at.push(t); if (++n < 90) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); }); return Light.cost ? Light.cost() : at.slice(1).map((t, k) => t - at[k]); }, [i, from]);
      console.log("FRAMES", film, size, ids[i], JSON.stringify(cost).slice(0, 400));
    }
  }
  await ctx.close();
}
await browser.close();
process.stdout.write(`TOOK ${Math.round((Date.now() - t0) / 1000)} s\n`, () => process.exit(1));
