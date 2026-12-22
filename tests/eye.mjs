import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { chromium, firefox, webkit } from "playwright";
import { walking } from "./lib/browser.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const part = Number((process.argv[2] || "--part=1").split("=")[1]);
const jobs = JSON.parse(readFileSync(process.env.EYE_JOBS || path.join(HERE, "eye.json"), "utf8"))[part - 1] || [];
const SIZES = { d: [1440, 900, 1], w: [2560, 1440, 1], x: [1920, 1080, 1], t: [1024, 768, 1], m: [390, 844, 2], n: [430, 932, 2], h: [844, 390, 2], l: [1366, 768, 1], s: [360, 640, 2] };
const LOCAL = process.env.EYE_BASE || "", OUTDIR = process.env.EYE_OUT || ".";
if (LOCAL) mkdirSync(OUTDIR, { recursive: true });
const say = (name, data) => { if (LOCAL) { writeFileSync(path.join(OUTDIR, name + ".jpg"), data); return; } const text = data.toString("base64"), n = Math.ceil(text.length / 4000); for (let i = 0; i < n; i++) console.log(`PIC|${name}|${i + 1}/${n}|${text.slice(i * 4000, (i + 1) * 4000)}`); };
const t0 = Date.now(), said = (...a) => console.log("SAID", ...a);
const engine = (jobs.find((j) => j.engine) || {}).engine || "chromium";
if (engine !== "chromium") execSync("npx playwright install --with-deps " + engine, { stdio: "pipe", timeout: 300000 });
if (LOCAL) await (await import("/tmp/claude-0/-home-user-anilkaya-org/8b724476-a608-5cd4-8082-5d2bfd2a4504/scratchpad/ov/slot.mjs")).slot({ wait: Number(process.env.GATE || 1500), name: "review a" });
const server = LOCAL ? { baseURL: LOCAL, stop: async () => null } : await (await import("./worker-server.mjs")).startWorker(jobs.some((j) => j.ahead) ? { extraVars: ["FLOWS_SPECULATE:on"] } : {});
const base = server.baseURL;
const gl = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const browser = engine === "webkit" ? await webkit.launch() : engine === "firefox" ? await firefox.launch() : await chromium.launch(walking({ args: gl, ...(LOCAL ? { executablePath: "/opt/pw-browsers/chromium" } : {}) }));
const quote = (key, label, city, currency, price, changePct) => ({ key, label, city, currency, price, changePct, prevClose: price / (1 + changePct / 100), prevDay: "2026-12-21", asOf: Date.now() - 9e5, asOfDay: new Date().toISOString().slice(0, 10), sessionEnd: null });
const markets = () => JSON.stringify({ quotes: [quote("bist100", "BIST 100", "İstanbul", "TRY", 13251.9, 0.41), quote("ftse100", "FTSE 100", "London", "GBP", 9412.3, -0.18), quote("dax", "DAX", "Frankfurt", "EUR", 24310.5, 0.22), quote("sp500", "S&P 500", "New York", "USD", 7670.84, -0.21), quote("nikkei", "Nikkei 225", "Tokyo", "JPY", 40100, 0.75), quote("hsi", "Hang Seng", "Hong Kong", "HKD", 25880.1, -0.64), quote("sse", "SSE Comp.", "Shanghai", "CNY", 3911.4, 0.08), quote("nifty", "NIFTY 50", "Mumbai", "INR", 25940.2, 0.33)], updatedAt: Date.now() });
const board = await browser.newContext({ viewport: { width: 1200, height: 800 } }), wall = await board.newPage();
async function sheet(name, frames, cols, w, q = 78) {
  const cells = frames.map(([cap, buf]) => `<figure><img src="data:image/jpeg;base64,${buf.toString("base64")}"><figcaption>${cap}</figcaption></figure>`).join("");
  await wall.setViewportSize({ width: cols * w + (cols + 1) * 6, height: 400 });
  await wall.setContent(`<style>body{margin:0;background:#5a3b63;padding:6px;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;font:600 12px sans-serif;color:#fff}figure{margin:0}img{width:${w}px;display:block}figcaption{padding:1px 2px}</style>${cells}`);
  await wall.waitForTimeout(60);
  say(name, await wall.screenshot({ type: "jpeg", quality: q, fullPage: true }));
}
const snap = (page, o = {}) => page.screenshot({ type: "jpeg", quality: o.q || 80, fullPage: !!o.full, timeout: 20000, ...(o.clip ? { clip: { x: o.clip[0], y: o.clip[1], width: o.clip[2], height: o.clip[3] } } : {}) });
for (const j of jobs) {
  const [w, h, dpr] = SIZES[j.size] || j.size, phone = w < 700 || h < 500, name = j.name;
  try {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: j.dpr || dpr, ...(engine === "firefox" ? {} : { isMobile: phone }), hasTouch: phone, reducedMotion: j.still ? "reduce" : "no-preference", timezoneId: "Europe/Istanbul", ...(j.ctx || {}) });
    const page = await ctx.newPage(), errs = [];
    page.on("pageerror", (e) => errs.push("E " + String(e.message).slice(0, 160)));
    page.on("console", (m) => { if (m.type() === "error") errs.push("C " + m.text().slice(0, 160)); });
    await ctx.route("**/api/markets", (r) => j.noMarkets ? r.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"x","message":"y"}}' }) : r.fulfill({ status: 200, contentType: "application/json", body: markets() }));
    for (const b of j.block || []) await ctx.route(b, (r) => r.abort());
    if (j.init) await page.addInitScript(j.init);
    const slow = async () => { for (const [pat, ms] of j.slow || []) await ctx.route(pat, async (r) => { await new Promise((ok) => setTimeout(ok, ms)); await r.continue().catch(() => null); }); };
    if (!j.seed) await slow();
    let cast = null, cdp = null;
    const castOn = async () => {
      cdp = cdp || await ctx.newCDPSession(page); cast = [];
      cdp.removeAllListeners("Page.screencastFrame");
      cdp.on("Page.screencastFrame", (f) => { cast && cast.push({ t: f.metadata.timestamp * 1000, data: Buffer.from(f.data, "base64") }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 74, maxWidth: j.castW || (phone ? 480 : 960), maxHeight: 1200, everyNthFrame: 1 });
    };
    let paintAt = null;
    const castOff = async (label, from, times, cols, cw) => {
      await cdp.send("Page.stopScreencast"); const got = cast; cast = null;
      const rel = got.map((f) => ({ ...f, r: f.t - from }));
      const first = paintAt === null ? 0 : Math.max(0, rel.findIndex((f) => f.r >= paintAt - 40));
      const picks = times[0] === "first" ? rel.slice(first, first + times[1]).map((f) => [Math.round(f.r), f]) : times.map((ms) => { let best = null; for (const f of rel) if (f.r <= ms + 8) best = f; return [ms, best]; });
      said(label, "frames", got.length, "first", Math.round(rel[0]?.r ?? NaN), "gaps>120:", rel.slice(1).map((f, i) => [Math.round(rel[i].r), Math.round(f.r - rel[i].r)]).filter((g) => g[1] > 120).slice(0, 12).map((g) => g.join("+")).join(" "));
      await sheet(label, picks.filter((p) => p[1]).map(([ms, f]) => [`${ms} ms (frame ${Math.round(f.r)})`, f.data]), cols, cw);
    };
    if (j.seed) { await page.goto(base + "/lab/", { waitUntil: "load" }); await page.waitForTimeout(700); await page.evaluate(j.seed); await page.waitForTimeout(300); await page.evaluate(() => sessionStorage.clear()); await slow(); }
    if (j.clock) {
      await page.goto("about:blank");
      await page.clock.install({ time: new Date("2026-12-22T14:05:00Z") }); await page.clock.pauseAt(new Date("2026-12-22T14:05:01Z"));
      await page.goto(base + j.url, { waitUntil: "load" });
      let at = 0; const got = [];
      for (const ms of j.clock) { while (at < ms) { const step = Math.min(33, ms - at); await page.clock.runFor(step); at += step; } got.push([ms + " ms", await snap(page, { q: 82 })]); }
      await sheet(name + "-clock", got, j.cols || 4, j.cw || (phone ? 300 : 560));
      said(name, errs.length ? [...new Set(errs)].slice(0, 5).join(" || ") : "ok"); await ctx.close(); continue;
    }
    if (j.arrive) {
      await page.goto("about:blank"); await page.waitForTimeout(200); await castOn();
      await page.goto(base + j.url, { waitUntil: "commit" });
      const from = await page.evaluate(() => performance.timeOrigin);
      const last = j.arrive[0] === "first" ? (j.arrive[2] || 7000) : Math.max(...j.arrive); await page.waitForTimeout(last + 500);
      paintAt = await page.evaluate(() => (performance.getEntriesByType("paint")[0] || {}).startTime ?? null);
      const tl = await page.evaluate(() => window.__tl || null); if (tl) said(name, "timeline", JSON.stringify(tl));
      const paint = await page.evaluate(() => Object.fromEntries(performance.getEntriesByType("paint").map((p) => [p.name, Math.round(p.startTime)])));
      said(name, "paint", JSON.stringify(paint));
      await castOff(name + "-arrive", from, j.arrive, j.cols || 4, j.cw || (phone ? 300 : 560));
    } else if (j.url) await page.goto(base + j.url, { waitUntil: "load", timeout: 45000 });
    if (!j.arrive) await page.waitForTimeout(j.wait ?? 2600);
    for (const s of j.steps || []) {
      if (s.wait) await page.waitForTimeout(s.wait);
      if (s.goto) { await page.goto(base + s.goto, { waitUntil: "load" }); await page.waitForTimeout(s.after ?? 1500); }
      if (s.eval) { const r = await page.evaluate(s.eval); if (r !== undefined && r !== null) said(name, "->", (typeof r === "string" ? r : JSON.stringify(r)).slice(0, s.max || 2500)); }
      if (s.scroll !== undefined) { await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), s.scroll); await page.waitForTimeout(s.after ?? 900); }
      if (s.into) { await page.locator(s.into).first().scrollIntoViewIfNeeded({ timeout: 4000 }); await page.waitForTimeout(s.after ?? 900); }
      if (s.mouse) { await page.mouse.move(...s.mouse, { steps: s.stepsN || 8 }); await page.waitForTimeout(s.after ?? 500); }
      if (s.hover) { await page.locator(s.hover).first().hover({ timeout: 5000 }); await page.waitForTimeout(s.after ?? 700); }
      if (s.down) { await page.mouse.move(...s.down); await page.mouse.down(); await page.waitForTimeout(s.after ?? 500); }
      if (s.up) { await page.mouse.up(); await page.waitForTimeout(s.after ?? 500); }
      if (s.touch) {
        cdp = cdp || await ctx.newCDPSession(page); const P = s.touch, pt = ([x, y]) => [{ x, y }];
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(P[0]) });
        if (s.hold) await page.waitForTimeout(s.hold);
        for (let k = 1; k < P.length; k++) for (let q = 1; q <= 8; q++) { const a = P[k - 1], b = P[k]; await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt([a[0] + (b[0] - a[0]) * q / 8, a[1] + (b[1] - a[1]) * q / 8]) }); await page.waitForTimeout(16); }
        if (s.keep) { await page.waitForTimeout(s.keep); if (s.shot) { say(name + "-" + s.shot, await snap(page, s)); } }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await page.waitForTimeout(s.after ?? 300);
        if (s.keep) continue;
      }
      if (s.click) { await page.locator(s.click).first().click({ timeout: 6000, noWaitAfter: true }); await page.waitForTimeout(s.after ?? 900); }
      if (s.key) { for (const k of [].concat(s.key)) { await page.keyboard.press(k); await page.waitForTimeout(s.gap ?? 120); } await page.waitForTimeout(s.after ?? 500); }
      if (s.leave) {
        await castOn(); await page.waitForTimeout(250); const from = Date.now();
        if (s.back) await page.goBack({ waitUntil: "commit" }).catch(() => null); else await page.locator(s.leave).first().click({ noWaitAfter: true, timeout: 6000 });
        await page.waitForTimeout(Math.max(...s.at) + 500);
        await castOff(name + "-" + (s.as || "leave"), from, s.at, s.cols || 4, s.cw || (phone ? 300 : 560)); said(name, "now at", page.url().replace(base, ""));
      }
      if (s.watch) { await castOn(); const from = Date.now(); if (s.act) await page.evaluate(s.act); await page.waitForTimeout(Math.max(...s.watch) + 300); await castOff(name + "-" + (s.as || "watch"), from, s.watch, s.cols || 4, s.cw || (phone ? 300 : 560)); }
      if (s.seek) {
        const got = [], hits = [], T = Date.now();
        await page.waitForFunction(() => { const q = window.Light && window.Light.state(); return q && q.on && q.film && q.ids.length; }, null, { timeout: 30000 });
        const info = await page.evaluate(async () => { const f = await window.Light.load(window.Light.state().film); return f.pictures.map((p) => ({ id: p.id, touch: p.touch ? { key: p.touch.key, key2: p.touch.key2 || null, min: p.touch.min, max: p.touch.max } : null })); });
        const n = info.length, plan = [];
        const list = await page.evaluate(() => window.Light.state().ids);
        for (let i = 0; i < list.length; i++) {
          for (const ms of s.seek) plan.push([i, ms, null, `${i + 1} ${list[i]} ${ms > 9e4 ? "rest" : ms + " ms"}`]);
          const t = info[i] && info[i].touch;
          if (s.hands && t && t.key && Number.isFinite(t.min) && Number.isFinite(t.max)) for (const [tag, v] of [["min", t.min], ["max", t.max]]) plan.push([i, 1e6, { [t.key]: v }, `${i + 1} ${list[i]} ${t.key} ${tag} ${v}`]);
          else if (s.hands && t && t.key) said(name, "no range for", list[i], JSON.stringify(t));
        }
        for (const [i, ms, own, cap] of plan) {
          if (Date.now() - T > (s.limit || 420000)) { said(name, "seek: time is up at", cap); break; }
          let r = null; try { r = await page.evaluate(([i, ms, own]) => { const r = window.Light.seek(i, ms, own); return r && { under: r.under, figure: r.figure, say: r.say, note: r.note, scene: r.scene }; }, [i, ms, own]); } catch (e) { said(name, "seek failed", cap, String(e.message).slice(0, 200)); continue; }
          const bad = await page.evaluate(() => {
            const W = innerWidth, H = innerHeight, D = document.querySelector("dialog.fm"), out = [], G = [];
            const see = (e) => { let o = 1; for (let q = e; q && q !== D; q = q.parentElement) { const c = getComputedStyle(q); if (c.display === "none" || c.visibility === "hidden") return 0; o *= Number(c.opacity); } return o; };
            const lines = (e, g) => { if (!e || !e.textContent.trim() || see(e) < 0.12) return; const r = document.createRange(); r.selectNodeContents(e); for (const q of r.getClientRects()) if (q.width > 1 && q.height > 4) G.push({ g, t: e.textContent.trim().slice(0, 40), l: q.left, r: q.right, a: q.top + q.height * 0.16, b: q.bottom - q.height * 0.16 }); };
            for (const c of [".fm-eye", ".fm-fig", ".fm-line", ".fm-note"]) lines(D.querySelector(c), "say" + c);
            [...D.querySelectorAll(".fm-tags > *")].forEach((e, k) => lines(e, "tag" + k));
            lines(D.querySelector(".fm-hint"), "hint"); lines(D.querySelector(".fm-name"), "name");
            D.querySelectorAll(".fm-doors > *, .fm-again").forEach((e, k) => lines(e, "door" + k));
            for (const e of D.querySelectorAll(".fm-ctl button")) { const q = e.getBoundingClientRect(); G.push({ g: "ctl", t: "ctl", l: q.left + 8, r: q.right - 8, a: q.top + 8, b: q.bottom - 8 }); }
            for (let x = 0; x < G.length; x++) { const p = G[x]; if (p.l < -1 || p.r > W + 1 || p.a < -1 || p.b > H + 1) out.push(`off the screen: "${p.t}" ${Math.round(p.l)},${Math.round(p.a)} to ${Math.round(p.r)},${Math.round(p.b)}`);
              for (let y = x + 1; y < G.length; y++) { const q = G[y]; if (p.g === q.g) continue; const w = Math.min(p.r, q.r) - Math.max(p.l, q.l), h = Math.min(p.b, q.b) - Math.max(p.a, q.a); if (w > 2 && h > 2) out.push(`"${p.t}" on "${q.t}" (${p.g}, ${q.g}) ${Math.round(w)}x${Math.round(h)}`); } }
            return out;
          });
          if (bad.length) hits.push(cap + ": " + bad.slice(0, 5).join(" ; "));
          said(name, "|", cap, "|", (r && r.figure) || "", "|", (r && r.say) || "", "|", (r && r.note) || "", "| under", r ? r.under : "?");
          if (!s.quiet || bad.length) { const b = await snap(page, { q: 82 }); got.push([cap, b]); if (s.keepAll || bad.length) say(`${name}-${cap.replace(/[^A-Za-z0-9.]+/g, "_")}`, b); }
        }
        for (const x of hits) said(name, "HIT", x);
        if (got.length && !s.noSheet) { const per = s.per || got.length; for (let k = 0; k * per < got.length; k++) await sheet(name + "-s" + (k + 1), got.slice(k * per, (k + 1) * per), s.cols || 4, s.cw || 480, s.q || 80); }
      }
      if (s.film) {
        const shots = [], P = s.film, seen = new Set(), began = Date.now(), log = [];
        for (;;) {
          if (Date.now() - began > (s.limit || 110000)) { said(name, "film: time is up"); break; }
          const st = await page.evaluate(() => { const q = window.Light && window.Light.state(); return q && q.on && q.film ? { i: q.i, ms: q.ms, id: q.picture, n: q.ids.length } : null; });
          if (!st) { await page.waitForTimeout(80); continue; }
          const want = P.find((ms) => st.ms >= ms && !seen.has(st.i + ":" + ms) && (ms === P[P.length - 1] || st.ms < P[P.indexOf(ms) + 1]));
          if (want !== undefined) { seen.add(st.i + ":" + want); const b = await snap(page, { q: 80 }); shots.push([`${st.i + 1} ${st.id} ${Math.round(st.ms)} ms`, b]); if (s.keepAll) say(`${name}-${st.i + 1}-${want}`, b); if (st.id === "end" && want === P[P.length - 1]) break; }
          if (!log.length || log[log.length - 1][0] !== st.id) log.push([st.id, Date.now() - began, await page.evaluate(() => [".fm-eye", ".fm-fig", ".fm-line", ".fm-note", ".fm-hint"].map((q) => document.querySelector(q)?.textContent || "").join(" | "))]);
          await page.waitForTimeout(60);
        }
        for (const l of log) said(name, l[0], l[1], l[2]);
        const per = s.per || shots.length; for (let k = 0; k * per < shots.length; k++) await sheet(name + (per < shots.length ? "-" + (k + 1) : ""), shots.slice(k * per, (k + 1) * per), s.cols || 4, s.cw || 480, s.q || 80);
      }
      if (s.shot && !s.touch) say(name + (s.shot === true ? "" : "-" + s.shot), await snap(page, s));
      if (s.text) said(name, "TEXT", (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, " / ").slice(0, s.text));
    }
    if (!j.steps) say(name, await snap(page, j));
    said(name, errs.length ? [...new Set(errs)].slice(0, 5).join(" || ") : "ok");
    await ctx.close();
  } catch (e) { said(name, "FAIL", String(e.message).slice(0, 300).replace(/\n/g, " ")); }
}
await browser.close(); await server.stop();
console.log("TOOK", Math.round((Date.now() - t0) / 1000), "s");
process.exit(LOCAL ? 0 : 1);
