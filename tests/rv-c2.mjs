import { readFileSync, existsSync, writeFileSync } from "node:fs";
import http2 from "node:http2";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MARKET_INDICES, parseIndexQuote, buildSnapshot } from "../shared/markets.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "..");
const chart = (meta, bars) => ({ chart: { result: [{ meta, timestamp: bars.map((b) => b[0]), indicators: { quote: [{ close: bars.map((b) => b[1]) }] } }], error: null } });
export function markets() {
  const at = Math.floor(Date.now() / 1000), dayS = 86400;
  const quotes = MARKET_INDICES.map((i, n) => {
    const base = [7241.3, 26110.4, 10880.2, 24310.6, 8412.7, 41230.5, 27110.8, 3988.4, 13410.2][n] || 5000 + n * 731, moves = [0.0042, -0.0031, 0.0011, -0.0068, 0.0023, 0.0107, -0.0004, 0.0052, -0.0019];
    const bars = [4, 3, 2, 1, 0].map((d) => [at - d * dayS - 3600, d === 0 ? base * (1 + moves[n % 9]) : base * (1 - 0.001 * (d - 1))]);
    try { return parseIndexQuote(i, chart({ currency: "USD", gmtoffset: 0, regularMarketPrice: base * (1 + moves[n % 9]), regularMarketTime: at - 1200, chartPreviousClose: base }, bars)); } catch { return null; }
  }).filter(Boolean);
  try { return JSON.stringify(buildSnapshot(quotes, Date.now())); } catch { return JSON.stringify({ quotes, updatedAt: Date.now() }); }
}

const contrastOf = async (page, within) => {
  const runs = await page.evaluate((within) => {
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight, out = [];
    const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
    const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const w = document.createTreeWalker(within ? document.querySelector(within) || document.body : document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.data.trim()) continue;
      const e = n.parentElement;
      if (!e || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE|OPTION)$/.test(e.tagName) || e.closest(".visually-hidden, .fm-sr, :disabled, [aria-disabled='true'], [inert]")) continue;
      if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      let op = 1, clip = [0, 0, vw, vh];
      for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const c = getComputedStyle(a); op *= Number(c.opacity); if (c.overflowX !== "visible" || c.overflowY !== "visible" || c.clipPath !== "none") { const r = a.getBoundingClientRect(); clip = [Math.max(clip[0], r.left), Math.max(clip[1], r.top), Math.min(clip[2], r.right), Math.min(clip[3], r.bottom)]; } }
      if (op < 0.06) continue;
      const cs = getComputedStyle(e), ink = rgba(cs.color), r = document.createRange(); r.selectNodeContents(n);
      const boxes = [...r.getClientRects()].map((b) => [Math.max(b.left, clip[0]), Math.max(b.top, clip[1]), Math.min(b.right, clip[2]), Math.min(b.bottom, clip[3])]).filter((b) => b[2] - b[0] > 3 && b[3] - b[1] > 3);
      if (!boxes.length) continue;
      const mid = boxes[0], el = document.elementFromPoint((mid[0] + mid[2]) / 2, (mid[1] + mid[3]) / 2);
      const under = within ? false : !!(el && !e.contains(el) && !el.contains(e) && getComputedStyle(el).pointerEvents !== "none" && el.closest(".topbar, .pill, dialog"));
      if (under) continue;
      const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400;
      out.push({ text: n.data.replace(/\s+/g, " ").trim().slice(0, 44), at: (e.id ? "#" + e.id : "." + String(e.className).split(" ")[0]) || e.tagName, size, weight, op, ink, boxes, need: size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5 });
    }
    const s = document.createElement("style"); s.id = "rvInk"; s.textContent = "* , *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; text-decoration-color: transparent !important; } svg text { fill: transparent !important; }"; document.head.append(s);
    return out;
  }, within || null);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  await page.evaluate(() => document.getElementById("rvInk").remove());
  return page.evaluate(async ({ png, runs }) => {
    const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = "data:image/png;base64," + png; });
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(img, 0, 0);
    const k = img.width / innerWidth, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const out = [];
    for (const r of runs) {
      const rs = [];
      for (const b of r.boxes) { const x = Math.floor(b[0] * k), y = Math.floor(b[1] * k), w = Math.max(1, Math.floor((b[2] - b[0]) * k)), h = Math.max(1, Math.floor((b[3] - b[1]) * k)); let d; try { d = cx.getImageData(x, y, w, h).data; } catch { continue; } for (let i = 0; i < d.length; i += 4 * Math.max(1, Math.floor(d.length / 24000))) { const bg = [d[i], d[i + 1], d[i + 2]], a = r.ink[3] * r.op, fg = bg.map((v, j) => r.ink[j] * a + v * (1 - a)), p = lum(fg), q = lum(bg); rs.push((Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05)); } }
      if (!rs.length) continue;
      rs.sort((p, q) => p - q);
      out.push({ text: r.text, at: r.at, size: r.size, need: r.need, op: Math.round(r.op * 100) / 100, p5: Math.round(rs[Math.floor(rs.length * 0.05)] * 100) / 100, mid: Math.round(rs[rs.length >> 1] * 100) / 100, low: Math.round((rs.filter((v) => v < r.need).length / rs.length) * 100) });
    }
    return out;
  }, { png, runs });
};
const weak = (rows) => rows.filter((r) => r.mid < r.need || r.low > 12).map((r) => `${r.at} "${r.text}" ${r.size}px mid ${r.mid} p5 ${r.p5} (needs ${r.need}), ${r.low}% of its pixels under`);

const targets = () => {
  const out = [];
  for (const e of document.querySelectorAll("a[href], button, input, select, textarea, summary, [role=button], [role=slider], [role=tab], [role=radio], [tabindex='0'], label")) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.disabled || e.closest("[inert]")) continue;
    if (e.tagName === "LABEL" && !e.querySelector("input")) continue;
    if (e.tagName === "INPUT" && e.closest("label") && /radio|checkbox/.test(e.type)) continue;
    e.scrollIntoView({ block: "center", behavior: "instant" });
    const b = e.getBoundingClientRect(); if (!b.width || !b.height || b.width < 2) continue;
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const mine = (x, y) => { if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null; const t = document.elementFromPoint(x, y); return t && (t === e || e.contains(t)); };
    if (!mine(cx, cy)) continue;
    let l = 0, r = 0, u = 0, d = 0;
    while (l < 40 && mine(cx - l - 1, cy)) l++; while (r < 40 && mine(cx + r + 1, cy)) r++; while (u < 40 && mine(cx, cy - u - 1)) u++; while (d < 40 && mine(cx, cy + d + 1)) d++;
    const w = Math.max(l + r + 1, Math.min(b.width, 81)), h = Math.max(u + d + 1, 0);
    const inline = getComputedStyle(e).display === "inline" && e.closest("p, li") && e.closest("p, li").innerText.trim().length > e.innerText.trim().length + 12;
    if (w < 44 || h < 44) out.push({ n: (e.getAttribute("aria-label") || e.innerText || e.id || e.tagName).replace(/\s+/g, " ").trim().slice(0, 40), w: Math.round(w), h: Math.round(h), inline: !!inline || undefined });
  }
  scrollTo(0, 0);
  return out;
};

export function parts({ open, film, state, say, pic, tap, drag, gripAt, toTouch, wait, PAGES, FILMS, COURSE, nameOf, engineName, BASE, browser, HOOK }) {
  const stub = async (page) => engineName === "webkit" ? null : page.route("**/api/markets*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: markets() }));
  const answer = async (page) => { await page.click("#placementStartFallback, .placement-primary").catch(() => 0); await page.waitForTimeout(900); };
  return {
    async long() {
      for (const touch of [false, true]) for (const u of ["/lab/", COURSE.ols, "/lab/review/", "/articles/", "/lab/projects/factor-pricing-lab/"]) {
        const o = await open(touch ? { w: 390, h: 844, dpr: 1, touch: true } : { w: 1280, h: 720 }), { page } = o;
        await o.go(u, 22000);
        await page.evaluate(() => { window.__raf = {}; }); await page.waitForTimeout(5000);
        say("half a minute in", touch ? "phone" : "desk", u, await page.evaluate(() => ({ raf: window.__raf, endless: document.getAnimations().filter((a) => a.playState === "running" && a.effect && a.effect.getTiming().iterations === Infinity).map((a) => [a.animationName || "script", (a.effect.target && (a.effect.target.id || a.effect.target.className.baseVal || a.effect.target.className || a.effect.target.tagName)) + (a.effect.pseudoElement || ""), a.effect.getKeyframes().map((k) => Object.keys(k).filter((q) => !/offset|easing|composite|computed/.test(q)).join("+")).join("|").slice(0, 80)]) })));
        await o.ctx.close();
      }
    },
    async over() {
      for (const touch of [true, false]) {
        const o = await open(touch ? { w: 390, h: 844, dpr: 2, touch: true } : {}), { page } = o;
        await stub(page);
        await o.go("/", 6000);
        const count = async () => { await page.evaluate(() => { window.__raf = {}; }); const t0 = Date.now(); await page.waitForTimeout(4000); const r = await page.evaluate(() => window.__raf), s = (Date.now() - t0) / 1000; return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round((v / s) * 10) / 10])); };
        for (let k = 0; k < 2; k++) for (const still of [false, true]) {
          await page.evaluate((v) => document.dispatchEvent(new CustomEvent("site:still", { detail: v })), still);
          await film(page, "ols", 2); await page.waitForTimeout(400);
          say("film over the front page", touch ? "phone" : "desk", still ? "field told to be still" : "as it is", "frames a second", await count());
          await page.keyboard.press("Escape"); await page.waitForTimeout(500);
        }
        await page.evaluate(() => document.dispatchEvent(new CustomEvent("site:still", { detail: false })));
        await film(page, "ols", 2); await page.waitForTimeout(1500); await page.evaluate(() => document.querySelector("dialog.fm .is-pause").click()); await page.waitForTimeout(400);
        say("a paused film over the front page", touch ? "phone" : "desk", await count());
        await o.ctx.close();
      }
    },
    async order() {
      const o = await open(), { page } = o;
      await o.go("/lab/", 3000);
      const cards = await page.evaluate(() => { const l = [...document.querySelectorAll(".lb-idea")].map((e) => { const r = e.getBoundingClientRect(); return { n: e.querySelector("h3").textContent, x: r.left, y: r.top + scrollY }; }); const seen = [...l].sort((a, b) => a.y - b.y || a.x - b.x).map((c) => c.n); return l.map((c) => [c.n, seen.indexOf(c.n) + 1]); });
      say("the markup's cards and where each stands", cards);
      await page.focus("#statusFilter"); const walk = [];
      for (let i = 0; i < 26; i++) { await page.keyboard.press("Tab"); walk.push(await page.evaluate(() => { const c = document.activeElement.closest(".lb-idea"); if (!c) return null; const r = c.getBoundingClientRect(); return [document.activeElement.className.split(" ")[0], c.querySelector("h3").textContent, Math.round(r.left), Math.round(r.top + scrollY)]; })); }
      say("the Tab key goes", walk.filter(Boolean).filter((w) => w[0] === "lb-play").map((w) => w[1] + " @" + w[2] + "," + w[3]));
      await o.ctx.close();
    },
    async hint2() {
      for (const touch of [true, false]) {
        const o = await open(touch ? { w: 390, h: 844, dpr: 1, touch: true } : { w: 1280, h: 720 }), { page, cdp, errs } = o;
        await o.go("/lab/", 3000);
        for (const [id, k] of [["panel", 2], ["logit", 1], ["var", 4], ["ols", 1]]) {
          await film(page, id, k + 1);
          const on = await page.waitForFunction(() => document.querySelector("dialog.fm .fm-grip").classList.contains("is-on"), null, { timeout: 45000 }).then(() => true, () => false);
          if (!on) { say("hint2", id, "handle never in 45 s"); await page.keyboard.press("Escape"); continue; }
          await page.waitForTimeout(300);
          const g = await gripAt(page);
          if (touch) await drag(cdp, g, [g[0] + 30, g[1] - 20], 8); else { await page.mouse.move(...g); await page.mouse.down(); await page.mouse.move(g[0] + 30, g[1] - 20, { steps: 8 }); await page.mouse.up(); }
          await page.waitForTimeout(400);
          const a = await state(page), h = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector("dialog.fm .fm-hint")); const b = r.getBoundingClientRect(); return [b.left, b.top, b.width, b.height, innerWidth * 0.33].map(Math.round); });
          if (id === "panel") await o.shot(`hint2-${touch ? "m" : "d"}`);
          const x = h[0] + h[2] / 2, y = h[1] + h[3] / 2;
          if (touch) await tap(page, x, y); else await page.mouse.click(x, y);
          await page.waitForTimeout(300);
          const b = await state(page);
          say("hint2", touch ? "phone" : "desk", id, "picture", a.i + 1, JSON.stringify(a.hint), "words", h, "tapped", Math.round(x), Math.round(y), "now picture", b.i + 1, b.i < a.i ? "WENT BACK" : b.i > a.i ? "went on" : "STAYED");
          await page.keyboard.press("Escape"); await page.waitForTimeout(250);
        }
        say("errors", errs.slice(0, 4));
        await o.ctx.close();
      }
    },
    async hand2() {
      const o = await open({ w: 390, h: 844, dpr: 1, touch: true }), { page, cdp, errs } = o;
      await o.go("/lab/", 3000);
      for (const [id, k] of [["panel", 1], ["logit", 1]]) {
        await film(page, id, k + 1);
        await page.waitForFunction(() => document.querySelector("dialog.fm .fm-grip").classList.contains("is-on"), null, { timeout: 45000 }).catch(() => say("no handle", id));
        const g = await gripAt(page);
        await drag(cdp, g, [g[0] - 60, g[1] - 50], 4, 6); await page.waitForTimeout(60);
        const s0 = await state(page); await tap(page, 350, 300); await page.waitForTimeout(500); const s1 = await state(page);
        say("film", id, "quick drag of the handle, a tap at the right 60 ms later: picture", s0.i + 1, "to", s1.i + 1, s1.i > s0.i ? "went on" : "THE TAP WAS EATEN", { grab: s1.grab, hint: s1.hint });
        await page.evaluate(() => document.querySelectorAll("dialog.fm .fm-bar")[0].click()); await page.waitForTimeout(600);
        const s2 = await state(page); await drag(cdp, [330, 300], [120, 305], 4, 6); await page.waitForTimeout(80); const s3 = await state(page); await tap(page, 350, 300); await page.waitForTimeout(400);
        say("film", id, "quick swipe left then a tap:", s2.i + 1, s3.i + 1, (await state(page)).i + 1);
        const s4 = await state(page); await tap(page, 350, 300); await tap(page, 350, 300); await page.waitForTimeout(400);
        say("film", id, "two quick taps:", s4.i + 1, "to", (await state(page)).i + 1);
        await drag(cdp, [200, 260], [205, 520], 4, 6); await page.waitForTimeout(500);
        say("film", id, "swipe down closes", await page.evaluate(() => !document.querySelector("dialog.fm")));
        if (await page.evaluate(() => !!document.querySelector("dialog.fm"))) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
      }
      for (const u of [COURSE.ols, COURSE.panel, COURSE.foundations]) {
        await o.go(u, 9000);
        const fig = await page.evaluate(() => { const f = document.querySelector(".fm-fig-host .fm-room"); if (!f) return null; f.scrollIntoView({ block: "center" }); const r = f.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
        if (!fig) { say("lesson", u, "no figure to touch"); continue; }
        await page.waitForFunction(() => { const g = document.querySelector(".fm-fig-host .fm-grip"); return g && (g.hidden || g.classList.contains("is-on")); }, null, { timeout: 45000 }).catch(() => say("no handle in the lesson"));
        const map = await page.evaluate(() => {
          const f = document.querySelector(".fm-fig-host .fm-room"), g = f.querySelector(".fm-grip"), r = f.getBoundingClientRect(); let all = 0, held = 0;
          for (let y = r.top + 6; y < r.bottom; y += 12) for (let x = r.left + 6; x < r.right; x += 12) { all++; const e = document.elementFromPoint(x, y), opt = { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 9, button: 0, isPrimary: true, pointerType: "touch" }; (e && f.contains(e) ? e : f).dispatchEvent(new PointerEvent("pointerdown", opt)); if (g.dataset.live === "1") { held++; g.dispatchEvent(new PointerEvent("pointerup", opt)); } }
          return { all, held, share: Math.round((held / all) * 100) };
        });
        say("lesson", u, "figure", fig, "a thumb that lands is held by the handle on", map.share + "% of it");
        for (const [name, x, y] of [["in the middle", 0.5, 0.5], ["at the handle", null, null], ["at 20 %, 75 %", 0.2, 0.75]]) {
          await page.evaluate(() => document.querySelector(".fm-fig-host .fm-room").scrollIntoView({ block: "center" })); await page.waitForTimeout(700);
          const r = await page.evaluate(() => { const f = document.querySelector(".fm-fig-host .fm-room").getBoundingClientRect(), g = document.querySelector(".fm-fig-host .fm-grip"), b = g && g.getBoundingClientRect(); return { f: [f.left, f.top, f.width, f.height], g: b && b.width ? [b.left + 24, b.top + 24] : null }; });
          const at = x === null ? r.g : [r.f[0] + r.f[2] * x, r.f[1] + r.f[3] * y]; if (!at) continue;
          const before = await page.evaluate(() => scrollY); await drag(cdp, at, [at[0] + 4, at[1] - 190], 10, 16); await page.waitForTimeout(500);
          say("lesson", u, "a thumb scrolls, starting", name, at.map(Math.round), "page moved", Math.round((await page.evaluate(() => scrollY)) - before), "of 190");
        }
      }
      say("errors", errs.slice(0, 6));
      await o.ctx.close();
    },
    async spoken() {
      const o = await open({ w: 1000, h: 640 }), { page } = o;
      await stub(page); await o.go("/", 5000);
      await page.focus("#youGrip");
      for (const [k, n] of [["ArrowRight", 1], ["ArrowRight", 6], ["ArrowUp", 5], ["ArrowLeft", 10]]) {
        for (let i = 0; i < n; i++) await page.keyboard.press(k);
        await page.waitForTimeout(6000);
        say("slider", k, "x" + n, "six seconds later: spoken", await page.evaluate(() => document.querySelector("#youGrip").getAttribute("aria-valuetext")), "| on the page", await page.evaluate(() => document.querySelector(".truth__free").textContent));
      }
      await o.go("/", 4000);
      const rows = [];
      for (const [w, h] of [[1440, 900], [1920, 1080], [1280, 720]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(3000); for (let i = 0; i < 3; i++) { const r = await contrastOf(page, ".topbar"); rows.push([w, r.map((x) => x.text + " " + x.mid)]); await page.waitForTimeout(700); } }
      say("the bar over the field", rows);
      await o.ctx.close();
    },
    async field() {
      const o = await open({ w: 390, h: 844, dpr: 1, touch: true }), { page } = o;
      const count = () => page.evaluate(() => new Promise((ok) => { window.__raf = {}; const t0 = performance.now(); setTimeout(() => { const s = (performance.now() - t0) / 1000; ok(Object.fromEntries(Object.entries(window.__raf).map(([k, v]) => [k, Math.round((v / s) * 10) / 10]))); }, 5000); }));
      await stub(page); await o.go("/", 7000);
      say("front page alone", await count());
      for (let k = 0; k < 2; k++) for (const still of [false, true]) {
        await page.evaluate((v) => document.dispatchEvent(new CustomEvent("site:still", { detail: v })), still);
        await film(page, "ols", 3); await page.waitForTimeout(500);
        say("a film over the front page,", still ? "the field told to be still:" : "as it is:", await count());
        await page.evaluate(() => document.querySelector("dialog.fm .is-pause").click()); await page.waitForTimeout(500);
        say("   the same film paused:", await count());
        await page.keyboard.press("Escape"); await page.waitForTimeout(600);
        say("   closed again:", await count());
      }
      await o.ctx.close();
    },
    async stuck() {
      for (const touch of [true, false]) {
        const o = await open(touch ? { w: 390, h: 844, dpr: 1, touch: true } : { w: 1280, h: 720 }), { page, errs } = o;
        await o.go("/lab/", 3000);
        for (const [id, k, x, y] of touch ? [["var", 1, 300, 450], ["var", 0, 300, 450], ["did", 1, 300, 450]] : [["var", 1, 900, 400], ["did", 1, 900, 560]]) {
          await film(page, id, k + 1);
          const on = await page.waitForFunction(() => document.querySelector("dialog.fm .fm-grip").classList.contains("is-on"), null, { timeout: 60000 }).then(() => true, () => false);
          await page.waitForTimeout(150);
          const rows = [];
          for (let n = 0; n < 4; n++) { if (touch) await tap(page, x, y); else await page.mouse.click(x, y); await page.waitForTimeout(700); const s = await state(page); rows.push(`tap ${n + 1}: picture ${s.i + 1} "${s.hint}"`); if (n === 1) await o.shot(`stuck-${id}-${k + 1}-${touch ? "m" : "d"}`); }
          say("stuck", touch ? "phone" : "desk", id, "picture", k + 1, "ring", on, "taps at", x, y, rows);
          await page.keyboard.press("Escape"); await page.waitForTimeout(250);
        }
        say("errors", errs.slice(0, 4));
        await o.ctx.close();
      }
    },
    async quiet() {
      for (const [w, h, touch] of [[1000, 640, false], [390, 700, true]]) for (const u of ["/lab/", "/articles/"]) {
        const o = await open({ w, h, touch, dpr: 1 }), { page } = o, rows = [];
        await o.go(u, 200);
        for (let k = 0; k < 24; k++) { await page.evaluate(() => { window.__raf = {}; }); await page.waitForTimeout(5000); const r = await page.evaluate(() => window.__raf); rows.push(Object.values(r).reduce((a, b) => a + b, 0)); if (rows.slice(-3).every((n) => n === 0) && rows.length > 3) break; }
        say("frames asked in each five seconds", touch ? "phone" : "desk", u, rows.join(" "));
        await o.ctx.close();
      }
    },
    async axe() {
      const axe = readFileSync(path.join(HERE, "node_modules/axe-core/axe.min.js"), "utf8");
      for (const touch of [false, true]) {
        for (const u of [...PAGES, "film", "question"]) {
          const o = await open(touch ? { w: 390, h: 844, dpr: 1, touch: true } : {}), { page } = o;
          await stub(page);
          await o.go(u === "film" ? "/lab/" : u === "question" ? "/lab/placement/" : u, 2200);
          if (u === "film") { await film(page, "ols", 2); await page.waitForTimeout(1500); await page.click("dialog.fm .is-pause"); }
          if (u === "question") await answer(page);
          await page.evaluate(axe);
          const r = await page.evaluate(async () => { const r = await window.axe.run(document, { resultTypes: ["violations"], rules: { "color-contrast": { enabled: false } } }); return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, at: v.nodes.slice(0, 3).map((x) => x.html.slice(0, 160)) })); });
          say("axe", touch ? "phone" : "desk", u, r.length ? r : "clean");
          const heads = await page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,h4")].filter((h) => h.checkVisibility()).map((h) => h.tagName[1] + ":" + h.textContent.trim().slice(0, 24)));
          if (!touch) say("headings", u, heads.join(" | ").slice(0, 700), "landmarks", await page.evaluate(() => [...document.querySelectorAll("main,nav,header,footer,[role=search],section[aria-label],section[aria-labelledby]")].map((e) => e.tagName.toLowerCase() + (e.getAttribute("aria-label") ? "(" + e.getAttribute("aria-label") + ")" : "")).join(" ")));
          await o.ctx.close();
        }
      }
    },
    async contrast() {
      for (const touch of [false, true]) {
        for (const u of [...PAGES, "question"]) {
          const o = await open({ ...(touch ? { w: 390, h: 844, dpr: 1, touch: true } : {}), motion: false }), { page } = o;
          await stub(page);
          await o.go(u === "question" ? "/lab/placement/" : u, 2200);
          if (u === "question") await answer(page);
          const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), out = [];
          let n = 0;
          for (let y = 0; y <= max + 1 && n < 8; y += Math.max(300, (touch ? 844 : 900) - 180), n++) { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(500); const rows = await contrastOf(page); out.push(...weak(rows)); }
          say("contrast", touch ? "phone" : "desk", u, out.length ? [...new Set(out)].slice(0, 16) : "every run holds");
          await o.ctx.close();
        }
      }
    },
    async filmink() {
      for (const touch of [true, false]) {
        const o = await open(touch ? { w: 390, h: 844, dpr: 1, touch: true } : {}), { page } = o;
        await o.go("/lab/", 800);
        for (const id of FILMS) {
          await film(page, id, 1);
          const n = await page.evaluate(() => window.Light.state().ids.length), bad = [];
          for (let i = 0; i < n; i++) { await page.evaluate((i) => window.Light.seek(i, 7000), i); await page.waitForTimeout(500); const rows = await contrastOf(page, "dialog.fm"); for (const w of weak(rows)) bad.push(`${i + 1}: ${w}`); }
          say("film ink", touch ? "phone" : "desk", id, bad.length ? bad.slice(0, 12) : "every run holds");
          await page.keyboard.press("Escape"); await page.waitForTimeout(120);
        }
        say("errors", o.errs.slice(0, 5));
        await o.ctx.close();
      }
    },
    async modes() {
      const sets = { forcedDark: { forced: true }, forcedLight: { forced: true, scheme: "light" }, more: { contrast: true }, solid: { transparency: true } };
      for (const [name, set] of Object.entries(sets)) for (const [u, touch] of [["/", false], ["/", true], ["/lab/", false], ["/lab/", true], [COURSE.ols, false], [COURSE.ols, true], ["question", false], ["film", false], ["film", true]]) {
        const o = await open({ ...set, ...(touch ? { w: 390, h: 844, dpr: 1, touch: true } : { w: 1280, h: 800 }), motion: false }), { page } = o;
        await stub(page);
        await o.go(u === "film" ? "/lab/" : u === "question" ? "/lab/placement/" : u, 2000);
        if (u === "film") { await film(page, "ols", 2); await page.waitForTimeout(700); }
        if (u === "question") await answer(page);
        const rows = await contrastOf(page, u === "film" ? "dialog.fm" : null).catch((e) => { say("contrast broke", String(e.message).slice(0, 100)); return []; });
        say("mode", name, touch ? "phone" : "desk", u, "weak:", weak(rows).slice(0, 10));
        await o.shot(`mode-${name}-${u === "film" || u === "question" ? u : nameOf(u)}-${touch ? "m" : "d"}`, { quality: 70 });
        await o.ctx.close();
      }
    },
    async zoom() {
      for (const [w, h, tag] of [[720, 450, "z200"], [360, 225, "z400"], [320, 256, "z400b"]]) {
        for (const u of [...PAGES, "question", "film"]) {
          const o = await open({ w, h, dpr: 2, motion: false }), { page } = o;
          await stub(page);
          await o.go(u === "film" ? "/lab/" : u === "question" ? "/lab/placement/" : u, 1600);
          if (u === "question") await answer(page);
          if (u === "film") { await film(page, "ols", 2); await page.waitForTimeout(600); }
          const r = await page.evaluate((isFilm) => {
            const html = document.documentElement, out = { wide: html.scrollWidth - innerWidth, tall: html.scrollHeight, fixed: 0, cut: [], hid: [] };
            const bars = [...document.querySelectorAll("*")].filter((e) => { const c = getComputedStyle(e); return (c.position === "fixed" || c.position === "sticky") && e.checkVisibility({ opacityProperty: true }) && c.zIndex !== "-1"; });
            let cover = new Uint8Array(innerHeight); for (const e of bars) { const b = e.getBoundingClientRect(); if (b.width < innerWidth * 0.6 || b.height > innerHeight * 0.9) continue; for (let y = Math.max(0, Math.floor(b.top)); y < Math.min(innerHeight, b.bottom); y++) cover[y] = 1; } out.fixed = Math.round((cover.reduce((p, q) => p + q, 0) / innerHeight) * 100);
            for (const e of document.querySelectorAll(isFilm ? "dialog.fm *" : "main *, .topbar *")) { if (!e.checkVisibility({ opacityProperty: true })) continue; const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()); if (!own) continue; const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); if (b.width < 2 || e.closest(".visually-hidden,.fm-sr,.skip")) continue; if (b.right > innerWidth + 1 || b.left < -1) out.cut.push((e.id || e.className || e.tagName).toString().slice(0, 24) + ' "' + e.textContent.trim().slice(0, 26) + '" ' + Math.round(b.left) + ".." + Math.round(b.right)); if (isFilm && (b.bottom > innerHeight + 1 || b.top < -1)) out.hid.push((e.className || e.tagName).toString().slice(0, 24) + ' "' + e.textContent.trim().slice(0, 40) + '" ' + Math.round(b.top) + ".." + Math.round(b.bottom)); }
            out.cut = out.cut.slice(0, 8); out.hid = out.hid.slice(0, 8);
            if (isFilm) { const q = (c) => document.querySelector("dialog.fm " + c); out.sizes = [".fm-eye", ".fm-fig", ".fm-line", ".fm-note", ".fm-tag"].map((c) => q(c) ? c + " " + getComputedStyle(q(c)).fontSize : c); }
            return out;
          }, u === "film");
          say("zoom", `${w}x${h}`, u, r);
          await o.shot(`${tag}-${u === "film" || u === "question" ? u : nameOf(u)}`, { quality: 70 });
          if (u === "film") { const t = await page.evaluate(() => { document.querySelector("dialog.fm .is-text").click(); const e = document.querySelector("dialog.fm .fm-text"); return [e.clientHeight, e.scrollHeight, getComputedStyle(e).overflowY]; }); say("zoom film as text", `${w}x${h}`, t); await o.shot(`${tag}-film-text`, { quality: 70 }); }
          await o.ctx.close();
        }
      }
    },
    async targets() {
      for (const u of [...PAGES, "question", "film"]) {
        const o = await open({ w: 390, h: 844, dpr: 2, touch: true, motion: false }), { page } = o;
        await stub(page);
        await o.go(u === "film" ? "/lab/" : u === "question" ? "/lab/placement/" : u, 1800);
        if (u === "question") await answer(page);
        if (u === "film") { await film(page, "ols", 2); await page.waitForTimeout(400); }
        const r = await page.evaluate(targets);
        say("targets", u, "under 24:", r.filter((t) => (t.w < 24 || t.h < 24) && !t.inline).slice(0, 12), "under 44:", r.filter((t) => t.w >= 24 && t.h >= 24 && !t.inline).slice(0, 18));
        const small = await page.evaluate(() => [...document.querySelectorAll("input, select, textarea")].filter((e) => e.checkVisibility() && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => (e.id || e.name) + " " + getComputedStyle(e).fontSize));
        if (small.length) say("inputs under 16 px", u, small);
        await o.ctx.close();
      }
    },
    async hand() {
      const o = await open({ w: 390, h: 844, dpr: 2, touch: true }), { page, cdp, errs } = o;
      await stub(page);
      await o.go("/", 2500);
      const y0 = await page.evaluate(() => scrollY);
      await page.evaluate(() => { window.__clicks = []; addEventListener("click", (e) => window.__clicks.push([Math.round(performance.now()), (e.target.id || e.target.className || e.target.tagName).toString().slice(0, 30)]), true); });
      const play = await page.evaluate(() => { const r = document.querySelector("#playSite").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      for (const [name, a, b, steps, gap] of [["a quick sideways flick over the field", [320, 520], [90, 512], 4, 6], ["a slow sideways drag", [320, 520], [90, 512], 12, 20], ["a quick upward flick", [200, 640], [204, 420], 4, 6]]) {
        await page.evaluate(() => { scrollTo(0, 0); window.__clicks = []; });
        await page.waitForTimeout(500);
        await drag(cdp, a, b, steps, gap);
        await page.waitForTimeout(60);
        const mid = await page.evaluate(() => [Math.round(scrollY), document.querySelector("#playSite").getBoundingClientRect().top]);
        const p = [play[0], mid[1] + 26];
        if (p[1] > 60 && p[1] < 780) { await tap(page, ...p); await page.waitForTimeout(900); }
        const s = await page.evaluate(() => ({ clicks: window.__clicks, film: !!document.querySelector("dialog.fm"), y: Math.round(scrollY), x: Math.round(scrollX) }));
        say("front page:", name, "then a tap on Play 60 ms later", { scrolled: mid[0], tappedAt: p.map(Math.round) }, s, s.film ? "played" : "THE TAP WAS EATEN");
        if (s.film) { await page.waitForTimeout(400); await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
      }
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 560 }] }); await page.waitForTimeout(900);
      say("press and hold on the field", await page.evaluate(() => [document.querySelector("#truth").dataset.mode, document.querySelector("#truthR").textContent, document.querySelector("#truth").innerText.replace(/\s+/g, " ").slice(0, 120)]));
      await o.shot("hand-hold");
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await page.waitForTimeout(400);
      await o.go("/lab/", 2000);
      await page.evaluate(() => { window.__clicks = []; addEventListener("click", (e) => window.__clicks.push([Math.round(performance.now()), (e.target.id || e.target.className || e.target.tagName).toString().slice(0, 30)]), true); });
      const sky = await page.evaluate(() => { const r = document.querySelector("#sky").getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
      say("the sky stands at", sky);
      const cta = await page.evaluate(() => { const r = document.querySelector("#skyPlay").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      for (const [name, a, b, steps, gap] of [["a quick sideways flick over the sky", [300, sky[1] + 180], [80, sky[1] + 185], 4, 6], ["a quick upward flick from the sky", [200, sky[1] + 260], [204, sky[1] + 60], 4, 6]]) {
        await page.evaluate(() => { scrollTo(0, 0); window.__clicks = []; }); await page.waitForTimeout(500);
        await drag(cdp, a, b, steps, gap); await page.waitForTimeout(60);
        const top = await page.evaluate(() => { const r = document.querySelector("#skyPlay").getBoundingClientRect(); return [r.top + r.height / 2, Math.round(scrollY)]; });
        if (top[0] > 60 && top[0] < 780) await tap(page, cta[0], top[0]);
        await page.waitForTimeout(1200);
        const s = await page.evaluate(() => ({ clicks: window.__clicks, film: !!document.querySelector("dialog.fm"), y: Math.round(scrollY) }));
        say("the sky:", name, "then a tap on Play the idea", { at: top }, s, s.film ? "played" : "THE TAP WAS EATEN");
        if (s.film) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
      }
      await film(page, "ols", 1);
      const list = await toTouch(page, "ols");
      await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), list[0]);
      await page.waitForFunction(() => document.querySelector("dialog.fm .fm-grip").classList.contains("is-on"), null, { timeout: 12000 });
      const g = await gripAt(page);
      await drag(cdp, g, [g[0] - 90, g[1] - 60], 4, 6); await page.waitForTimeout(60);
      const s0 = await state(page); await tap(page, 350, 420); await page.waitForTimeout(400); const s1 = await state(page);
      say("a film: quick drag of the handle, then a tap at the right 60 ms later", s0.i, "to", s1.i, s1.i > s0.i ? "went on" : "THE TAP WAS EATEN", s1);
      await tap(page, 350, 420); await page.waitForTimeout(400); say("a second tap", (await state(page)).i);
      await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), 0); await page.waitForTimeout(500);
      await drag(cdp, [330, 500], [120, 505], 4, 6); await page.waitForTimeout(80); const s2 = await state(page); await tap(page, 350, 420); await page.waitForTimeout(400);
      say("a film: quick swipe left, then a tap", s2.i, "to", (await state(page)).i);
      await drag(cdp, [200, 300], [205, 560], 4, 6); await page.waitForTimeout(400);
      say("swipe down closes", await page.evaluate(() => !document.querySelector("dialog.fm")), "page at", await page.evaluate(() => Math.round(scrollY)));
      await film(page, "ols", 2); await page.waitForTimeout(400);
      await Promise.all([tap(page, 350, 420), tap(page, 350, 420)]).catch(() => 0); await page.waitForTimeout(300);
      say("two quick taps from picture 2", (await state(page)).i + 1);
      await page.keyboard.press("Escape");
      await o.go(COURSE.ols, 5000);
      const fig = await page.evaluate(() => { const f = document.querySelector(".fm-fig-host .fm-room"); if (!f) return null; f.scrollIntoView({ block: "center" }); const r = f.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
      say("the lesson's figure to touch", fig);
      await o.shot("hand-lesson");
      if (fig) for (const [name, x, y] of [["in its middle", 0.5, 0.5], ["at its handle", null, null], ["near an edge", 0.12, 0.8]]) {
        await page.evaluate(() => document.querySelector(".fm-fig-host .fm-room").scrollIntoView({ block: "center" })); await page.waitForTimeout(700);
        const r = await page.evaluate(() => { const f = document.querySelector(".fm-fig-host .fm-room").getBoundingClientRect(), g = document.querySelector(".fm-fig-host .fm-grip"), b = g && g.getBoundingClientRect(); return { f: [f.left, f.top, f.width, f.height], g: b ? [b.left + 24, b.top + 24] : null }; });
        const at = x === null ? r.g : [r.f[0] + r.f[2] * x, r.f[1] + r.f[3] * y]; if (!at) continue;
        const before = await page.evaluate(() => scrollY); await drag(cdp, at, [at[0] + 4, at[1] - 190], 10, 16); await page.waitForTimeout(500);
        say("a thumb scrolls the lesson, starting", name, "the page moved", Math.round((await page.evaluate(() => scrollY)) - before), "px of 190");
      }
      say("errors", errs);
      await o.ctx.close();
    },
    async back() {
      const o = await open(), { page, errs } = o;
      await page.addInitScript(() => addEventListener("pageshow", (e) => { window.__shown = (window.__shown || []).concat(e.persisted); }));
      await stub(page);
      for (const u of ["/", "/lab/", COURSE.ols, "/lab/placement/"]) {
        await o.go(u, 2500);
        await film(page, "ols", 2); await page.waitForTimeout(1200);
        const a = await state(page);
        await page.evaluate(() => { location.href = "/articles/"; }); await page.waitForURL("**/articles/"); await page.waitForTimeout(900);
        await page.goBack({ waitUntil: "load" }).catch((e) => say("goBack", String(e.message).slice(0, 80))); await page.waitForTimeout(1500);
        const b = await page.evaluate(() => ({ shown: window.__shown, dialog: !!document.querySelector("dialog.fm"), hash: location.hash }));
        const s1 = await state(page).catch(() => null); await page.waitForTimeout(1200); const s2 = await state(page).catch(() => null);
        say("left", u, "in the middle of a film at", a && a.i, "and came back:", b, "film", s1 && { on: s1.on, i: s1.i, ms: s1.ms }, "then", s2 && { i: s2.i, ms: s2.ms });
        if (b.dialog) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); say("it closes", await page.evaluate(() => !document.querySelector("dialog.fm"))); }
        await page.goForward({ waitUntil: "load" }).catch(() => 0); await page.waitForTimeout(500);
        say("forward again", new URL(page.url()).pathname, "shown", await page.evaluate(() => window.__shown));
      }
      await o.go("/lab/", 1500);
      await page.click('.lb-play[data-play="ols"]'); await page.waitForTimeout(1500);
      say("a film opened by a press: address", await page.evaluate(() => location.pathname + location.hash), "history", await page.evaluate(() => history.length));
      await page.goBack({ waitUntil: "load" }).catch(() => 0); await page.waitForTimeout(700);
      say("the browser's Back while it plays leads to", new URL(page.url()).pathname, "film open", await page.evaluate(() => !!document.querySelector("dialog.fm")));
      await o.go("/lab/", 1500);
      await page.context().setOffline(true);
      const n = errs.length;
      await page.click('.lb-play[data-play="var"]'); await page.waitForTimeout(1500);
      say("offline, a film never seen:", await page.evaluate(() => { const d = document.querySelector("dialog.fm"); return d ? d.dataset.state + " " + d.innerText.trim().slice(0, 80) : "no dialog"; }), errs.slice(n, n + 4));
      await page.keyboard.press("Escape"); await page.waitForTimeout(200);
      await page.context().setOffline(false); await page.waitForTimeout(300);
      await page.click('.lb-play[data-play="var"]'); await page.waitForTimeout(2500);
      say("online again, the same press:", await state(page));
      await page.keyboard.press("Escape");
      await page.context().setOffline(true);
      const r = await page.goto(BASE + "/articles/", { timeout: 8000 }).then((r) => r && r.status(), (e) => String(e.message).split("\n")[0]);
      say("offline, another page:", r);
      await page.context().setOffline(false);
      say("errors", [...new Set(errs)].slice(0, 12));
      await o.ctx.close();
    },
    async engine() {
      const sizes = process.argv[2].endsWith("-m") ? [[390, 844, true]] : process.argv[2].endsWith("-d") ? [[1440, 900, false]] : [[1440, 900, false], [390, 844, true]];
      for (const [w, h, touch] of sizes) {
        for (const u of [...PAGES, "question"]) {
          const o = await open({ w, h, touch, dpr: touch ? 2 : 1 }), { page, errs } = o;
          await stub(page);
          try {
            await o.go(u === "question" ? "/lab/placement/" : u, 2500);
            if (u === "question") await answer(page);
            const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, h1: (document.querySelector("h1") || {}).textContent, font: document.fonts.check('16px "Google Sans"'), gl: window.__gl }));
            say(engineName, touch ? "phone" : "desk", u, r, errs.slice(0, 5));
            await o.shot(`${engineName}-${u === "question" ? u : nameOf(u)}-${touch ? "m" : "d"}`, { quality: 66 });
          } catch (e) { say(engineName, u, "BROKE", String(e.message).slice(0, 200)); }
          await o.ctx.close();
        }
        const o = await open({ w, h, touch, dpr: 1 }), { page, errs } = o;
        await o.go("/lab/", 1500);
        for (const id of ["ols", "panel", "var", "financial"]) {
          try {
            await film(page, id, 1); await page.waitForTimeout(1200);
            const a = await state(page); await page.waitForTimeout(1500); const b = await state(page);
            await o.shot(`${engineName}-film-${id}-1-${touch ? "m" : "d"}`, { quality: 66 });
            const list = await toTouch(page, id);
            await page.evaluate((k) => document.querySelectorAll("dialog.fm .fm-bar")[k].click(), list[0] || 1); await page.waitForTimeout(5000);
            await o.shot(`${engineName}-film-${id}-t-${touch ? "m" : "d"}`, { quality: 66 });
            const g = await gripAt(page); let moved = null;
            if (g && !touch) { const t0 = await page.evaluate(() => document.querySelector("dialog.fm .fm-grip").getAttribute("aria-valuetext")); await page.mouse.move(...g); await page.mouse.down(); await page.mouse.move(g[0] + 60, g[1] - 40, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300); moved = [t0, await page.evaluate(() => document.querySelector("dialog.fm .fm-grip").getAttribute("aria-valuetext"))]; }
            const frames = await page.evaluate(() => new Promise((ok) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 1000) ok(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
            say(engineName, "film", touch ? "phone" : "desk", id, "advances", a.ms, "to", b.ms, "of picture", b.i + 1, "touch", list, "hand", moved, "frames in a second", frames, errs.slice(0, 4));
            await page.keyboard.press("Escape"); await page.waitForTimeout(400);
            if (await page.evaluate(() => !!document.querySelector("dialog.fm"))) { say(engineName, "Escape does not close", id); await page.evaluate(() => window.Light.close()); }
          } catch (e) { say(engineName, "film", id, "BROKE", String(e.message).slice(0, 240), errs.slice(0, 4)); await page.evaluate(() => window.Light && window.Light.close()).catch(() => 0); }
        }
        await o.ctx.close();
      }
    },
    async cost() {
      const o = await open({ w: 390, h: 844, dpr: 2, touch: true }), { page, cdp } = o;
      await o.go("/lab/", 2500);
      const heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("HeapProfiler.collectGarbage"); const h = await cdp.send("Runtime.getHeapUsage"), d = await cdp.send("Memory.getDOMCounters"); return { mb: Math.round((h.usedSize / 1048576) * 10) / 10, nodes: d.nodes, listeners: d.jsEventListeners, docs: d.documents, gl: await page.evaluate(() => window.__gl) }; };
      say("heap before", await heap());
      for (const id of FILMS.slice(0, 10)) { await film(page, id, 1); await page.waitForTimeout(900); await page.evaluate(() => { const b = [...document.querySelectorAll("dialog.fm .fm-bar")]; b[2].click(); }); await page.waitForTimeout(900); await page.keyboard.press("Escape"); await page.waitForTimeout(500); if (["foundations", "logit", "coint"].includes(id)) say("heap after", id, await heap()); }
      for (let k = 0; k < 10; k++) { await film(page, "ols", 1); await page.waitForTimeout(500); await page.keyboard.press("Escape"); await page.waitForTimeout(350); }
      say("heap after ten more of the same", await heap());
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      for (const id of FILMS) {
        await film(page, id, 1);
        const n = await page.evaluate(() => window.Light.state().ids.length), rows = [];
        for (let i = 0; i < n; i++) {
          await page.evaluate((i) => document.querySelectorAll("dialog.fm .fm-bar")[i].click(), i);
          const r = await page.evaluate(() => new Promise((ok) => { const raf = window.requestAnimationFrame, js = []; let last = 0; const real = window.__realRaf || raf; const t0 = performance.now(); const was = window.requestAnimationFrame; window.requestAnimationFrame = (f) => was((t) => { const a = performance.now(); f(t); js.push(performance.now() - a); }); const end = () => { if (performance.now() - t0 > 2600) { window.requestAnimationFrame = was; js.sort((p, q) => p - q); ok({ n: js.length, mid: Math.round((js[js.length >> 1] || 0) * 10) / 10, p95: Math.round((js[Math.floor(js.length * 0.95)] || 0) * 10) / 10, max: Math.round((js[js.length - 1] || 0) * 10) / 10 }); } else setTimeout(end, 50); }; end(); }));
          rows.push(`${i + 1}: ${r.mid}/${r.p95}/${r.max} (${r.n})`);
        }
        say("script ms a frame at 4x, median/p95/max (frames in 2.6 s)", id, rows.join("  "));
        await page.keyboard.press("Escape"); await page.waitForTimeout(250);
      }
      say("errors", o.errs.slice(0, 6));
      await o.ctx.close();
    },
    async perf() {
      const { selfSigned, encode } = await import("./perf/world.mjs");
      const { measurePage, PROFILES, referenceMs } = await import("./perf/measure.mjs");
      const { chromium } = await import("playwright");
      const old = process.env.RV_OLD || "7827ed14638e2c3bfc8137c2245e8e5069b41bee", dir = path.join(ROOT, "..", "rv-old");
      if (!existsSync(dir)) { execSync(`git fetch --depth 1 https://github.com/anilkaya001/anilkaya.org.git ${old}`, { cwd: ROOT, stdio: "pipe" }); execSync(`git worktree add --detach ${dir} FETCH_HEAD`, { cwd: ROOT, stdio: "pipe" }); execSync(`ln -s ${path.join(ROOT, "tests/node_modules")} ${path.join(dir, "tests/node_modules")}`); }
      const tls = selfSigned(), body = markets();
      const front = async (root) => {
        const { startWorker } = await import(path.join(root, "tests/worker-server.mjs")), w = await startWorker(), memo = new Map(), store = new Map();
        const srv = http2.createSecureServer({ key: tls.key, cert: tls.cert, allowHTTP1: true }, async (req, res) => {
          try {
            const u = new URL(req.url, "https://127.0.0.1"), key = u.pathname + u.search;
            if (u.pathname === "/api/markets") { res.writeHead(200, { "content-type": "application/json" }); return res.end(body); }
            if (!store.has(key) || u.pathname.startsWith("/api/")) { const a = await fetch(w.baseURL + key, { redirect: "manual", headers: { "accept-encoding": "identity" } }); const b = Buffer.from(await a.arrayBuffer()), h = {}; for (const [k, v] of a.headers) if (!/^(content-length|content-encoding|connection|keep-alive|transfer-encoding|set-cookie)$/.test(k)) h[k] = v; store.set(key, { s: a.status, h, b }); }
            const { s, h, b } = store.get(key), p = encode(b, h["content-type"] || "", String(req.headers["accept-encoding"] || ""), memo, key);
            const out = { ...h, "content-length": String(p.body.length), vary: "accept-encoding" }; if (p.encoding) out["content-encoding"] = p.encoding;
            res.writeHead(s, out); res.end(req.method === "HEAD" ? undefined : p.body);
          } catch (e) { res.writeHead(500); res.end(String(e)); }
        });
        await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
        return { origin: "https://127.0.0.1:" + srv.address().port, stop: () => w.stop() };
      };
      const sites = { today: await front(dir), new: await front(ROOT) };
      const chrome = await chromium.launch({ args: ["--ignore-certificate-errors-spki-list=" + tls.spki] });
      const real = Date.now(), clock = { base: real, origin: real };
      say("reference ms", await referenceMs(chrome, PROFILES.phone));
      const pages = ["/", "/lab/", COURSE.ols, "/lab/placement/", "/lab/review/", "/articles/", "/lab/projects/factor-pricing-lab/"], mid = (l) => { const s = l.filter((x) => typeof x === "number").sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
      for (const profile of ["phone", "desk"]) for (const u of pages) for (const [name, site] of Object.entries(sites)) {
        const runs = [];
        for (let i = 0; i < (profile === "phone" ? 5 : 3); i++) { try { runs.push(await measurePage(chrome, { origin: site.origin, url: u, profile: PROFILES[profile], mode: "cold", clock })); } catch (e) { say("run broke", name, u, String(e.message).slice(0, 120)); } }
        if (!runs.length) continue;
        const kb = (k) => Math.round(mid(runs.map((r) => (r.byKind[k] ? r.byKind[k].bytes : 0))) / 102.4) / 10;
        say("perf", profile, name, u, { fcp: Math.round(mid(runs.map((r) => r.fcp))), lcp: Math.round(mid(runs.map((r) => r.lcp)) || 0), tbt: Math.round(mid(runs.map((r) => r.tbt))), cls: Math.round(mid(runs.map((r) => r.cls)) * 1000) / 1000, script: Math.round(mid(runs.map((r) => r.scriptMs))), layout: Math.round(mid(runs.map((r) => r.layoutMs))), js: kb("js"), css: kb("css"), html: kb("html"), font: kb("font"), other: Math.round((mid(runs.map((r) => r.bytes)) / 1024) * 10) / 10, req: mid(runs.map((r) => r.requests)), settled: runs.map((r) => r.settled), clsAll: runs.map((r) => Math.round(r.cls * 1000) / 1000) }, runs[0].errors.slice(0, 2));
      }
      await chrome.close(); await sites.today.stop(); await sites.new.stop();
    },
  };
}
