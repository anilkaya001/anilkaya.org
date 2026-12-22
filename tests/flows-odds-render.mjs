import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { barsPayload } from "../shared/flows-bars.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { smileGate } from "../shared/flows-gate.js";
import { isSession, sessionsBetween } from "../shared/flows-quant-time.js";
import { oddsModel, above, quantile, quoted, horizonOf } from "../shared/flows-quant-odds.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { VIEWPORTS, audit, focusAudit } from "./lib/design2-audit.mjs";
import { applyTransforms } from "./truth/mutants.mjs";
import { dropKeeper } from "./lib/inert-keeper.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PART = (() => { const m = /^--part=(\d)\/(\d)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })(), mine = (_, i) => i % PART[1] === PART[0];
let checks = 0, planted = 0;
const ODDS_JS = "/assets/js/flows-ticker-odds.js", ODDS_CSS = "/assets/css/flows-ticker-odds.css", ODDS_BUNDLE = "/assets/js/flows-quant-odds.bundle.js", BARS_JS = "/assets/js/flows-bars.js", BARS_CSS = "/assets/css/flows-bars.css";
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const NOW = Date.parse("2026-08-24T22:00:00Z"), AS_OF = "2026-08-24";
const LINES = [0.05, 0.25, 0.5, 0.75, 0.95];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => MON[Number(iso.slice(5, 7)) - 1] + " " + Number(iso.slice(8, 10));
const px = (v, dp = 2) => formatFixed(v, { dp });
const pct = (p) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : Math.floor(p * 100 + 0.5) + "%");
const under = (p) => (p < 0.01 ? ">99%" : p > 0.99 ? "<1%" : 100 - Math.floor(p * 100 + 0.5) + "%");
const near = (a, b, tol) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (v) => JSON.parse(JSON.stringify(v));
const PURE = (() => { const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(ROOT, ODDS_JS), "utf8"), ctx); return ctx.__FlowsOddsTest; })();

const EMIT = nightlyEmit();
const SOURCE = JSON.parse(fs.readFileSync(path.join(EMIT, "-card-AAPL.json"), "utf8"));
const atm = (e) => { const p = e.smile.params; return p.a + p.b * (p.rho * -p.m + Math.sqrt(p.m * p.m + p.sigma * p.sigma)); };
function card(change = () => {}) {
  const c = clone(SOURCE), e = c.engine.expiries;
  e[2].smile.kq = [-0.3, 0.07];
  e[3].smile.rmseIvPts = 9;
  c.engine.quotes = { basis: "preclose", at: "2026-08-24T19:38:00.000Z", px: c.engine.spot, before: 22 };
  c.engine.event = { date: "2026-10-02", confirmed: false, jq: Math.sqrt(0.55 * (atm(e[2]) - atm(e[1]))) };
  change(c, e);
  return c;
}
function many(c, e) {
  const at = (s) => { const hi = e.find((q) => q.sessions >= s), lo = e.filter((q) => q.sessions < s).at(-1); return atm(lo) + ((s - lo.sessions) / (hi.sessions - lo.sessions)) * (atm(hi) - atm(lo)); };
  const like = e[1], p = like.smile.params;
  e.push(...["2026-09-04", "2026-09-11", "2026-09-25", "2026-10-02", "2026-10-09"].map((expiry) => { const s = sessionsBetween(AS_OF, expiry), by = at(s) / atm(like); return { ...clone(like), expiry, sessions: s, smile: { ...clone(like.smile), params: { ...p, a: p.a * by, b: p.b * by } } }; }));
  e.sort((a, b) => (a.expiry < b.expiry ? -1 : 1));
}
const loose = (e) => { e.smile.rmseIvPts = 9; e.smile.fitInTwoSided = 0; };

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function rows(n, seed, step, last, end) {
  const r = rng(seed), days = [], out = [];
  for (let d = Date.parse(last + "T00:00:00Z"); days.length < n; d -= 86400000 * step) { const iso = new Date(d).toISOString().slice(0, 10); if (step === 7 || isSession(iso)) days.push(iso); }
  let p = end;
  for (const date of days) {
    const c = p, o = c * (1 + (r() - 0.5) * 0.03);
    out.push({ date, open: o.toFixed(2), high: (Math.max(o, c) * (1 + r() * 0.008)).toFixed(2), low: (Math.min(o, c) * (1 - r() * 0.008)).toFixed(2), close: c.toFixed(2), volume: Math.round(1e6 * (0.5 + r())), total_volume: 1, market_time: "r" });
    p = o * (1 + (r() - 0.5) * 0.01);
  }
  return out;
}
const pay = (tf, list) => barsPayload({ ticker: "AAPL", tf, body: { data: list }, readAt: NOW, session: AS_OF });
const SPOT = SOURCE.engine.spot;
const DAILY = pay("1d", rows(260, 5, 1, AS_OF, SPOT * 1.004)), WEEKLY = pay("1w", rows(110, 6, 7, AS_OF, SPOT * 1.004));
const HOURLY = pay("1h", Array.from({ length: 60 }, (_, i) => { const t = Date.parse("2026-08-24T13:30:00Z") - i * 3600000; return { start_time: new Date(t).toISOString().replace(".000Z", "Z"), end_time: new Date(t + 3600000).toISOString().replace(".000Z", "Z"), open: "250.00", high: "251.00", low: "249.00", close: "250.50", volume: 1000, total_volume: 1, market_time: "r" }; }));
const HELD = pay("1d", rows(90, 5, 1, AS_OF, SPOT * 1.004));
const LAST = { day: AS_OF, px: DAILY.c[DAILY.n - 1], at: NOW }, modelOf = (use, term = null, now = LAST) => oddsModel(use, { smileGate, term, now });
assert.ok(LAST.px === WEEKLY.c[WEEKLY.n - 1] && Math.abs(LAST.px / SPOT - 1.004) < 1e-4, "the bars close four tenths of a per cent above the price the options were read at");
assert.ok(DAILY.n === 260 && WEEKLY.n === 110 && HOURLY.n > 20, "the synthetic bars go through the route's own reducer");

const PAGE = String(FLOWS_PAGES.tickerPage({ username: "u", bars: true, odds: true })), DESIGNED = FLOWS_PAGES.designShell(PAGE, true);
assert.ok(DESIGNED !== PAGE && DESIGNED.includes('data-design="2"'), "the site's design goes on the page the way the Worker puts it on");
const AXE = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const browser = await chromium.launch();

async function open({ use = card(), daily = DAILY, x = { status: "pending" }, mutate = {}, viewport = { width: 1440, height: 820 }, touch = false, cookie = null, hash = "", motion = false, missing = [], designed = false, late = false } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: motion ? "no-preference" : "reduce", hasTouch: touch, isMobile: touch });
  if (cookie !== null) await ctx.addCookies([{ name: "fx_bars", value: encodeURIComponent(cookie), url: "https://example.test/flows/" }]);
  const page = await ctx.newPage(), errors = [], asked = [], together = [], wait = (ms) => new Promise((done) => setTimeout(done, ms));
  let reads = 0;
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(String(e)));
  const api = {
    card: use, "card-x": x, summary: { status: "pending" }, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: NOW, phase: { phase: "closed", session: AS_OF, trading: false, endsAt: null }, keys: {} },
  };
  await page.addInitScript(() => {
    window.__ink = { texts: new Map(), clears: 0, puts: 0, anims: [] };
    const P = CanvasRenderingContext2D.prototype, text = P.fillText, clear = P.clearRect, put = P.putImageData, animate = Element.prototype.animate;
    P.putImageData = function () { window.__ink.puts++; return put.apply(this, arguments); };
    const of = (c) => (c && c.classList && c.classList.contains("fo-light") ? "light" : c && c.classList && c.classList.contains("fb-canvas") ? "chart" : null);
    P.fillText = function (t, x, y) { const k = of(this.canvas); if (k) { const w = this.measureText(t).width, l = this.textAlign === "right" ? x - w : this.textAlign === "center" ? x - w / 2 : x; if (!window.__ink.texts.has(k)) window.__ink.texts.set(k, []); window.__ink.texts.get(k).push({ t, l, r: l + w, y, fill: this.fillStyle }); } return text.apply(this, arguments); };
    P.clearRect = function () { const k = of(this.canvas); if (k) { window.__ink.texts.set(k, []); window.__ink.clears++; } return clear.apply(this, arguments); };
    Element.prototype.animate = function (frames, o) { if (this.classList && this.classList.contains("fo-light")) window.__ink.anims.push({ frames, o }); return animate.call(this, frames, o); };
  });
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (await dropKeeper(route, u.pathname, Object.keys(mutate).length)) return;
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (/odds/.test(u.pathname)) asked.push(u.pathname);
      if (u.pathname === ODDS_BUNDLE) { for (let i = 0; i < 40 && asked.length < 3; i++) await new Promise((done) => setTimeout(done, 25)); together.push(asked.length); }
      if (late && u.pathname === ODDS_JS) { for (let i = 0; i < 400 && !reads; i++) await wait(25); await wait(400); }
      if (missing.includes(u.pathname) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: applyTransforms(fs.readFileSync(f, "utf8"), mutate[u.pathname], u.pathname) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/bars") { reads++; const tf = u.searchParams.get("tf"); return route.fulfill({ contentType: "application/json", body: JSON.stringify(tf === "1w" ? WEEKLY : tf === "1d" ? daily : HOURLY) }); }
    if (u.pathname.startsWith("/api/flows/")) { const key = u.pathname.slice("/api/flows/".length); return route.fulfill({ contentType: "application/json", body: JSON.stringify(api[key] === undefined ? { status: "pending" } : api[key]) }); }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: designed ? DESIGNED : PAGE });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/ticker/?t=AAPL" + hash, { waitUntil: "load" });
  await page.waitForFunction(() => { const c = document.querySelector(".fb-canvas"), a = c && window.FlowsUI.bars.of(c.closest(".fb").parentNode); return a && a.scene() && !c.hidden; }, null, { timeout: 25000 });
  if (!missing.length) await page.waitForSelector(".fo-btn", { state: "attached", timeout: 15000 });
  await page.evaluate((c) => { window.__levels = window.FlowsUI.tickerGlance.model(c, "1M", {}).levels; }, use);
  await settle(page);
  return { page, errors, asked, together, use, close: () => ctx.close() };
}
const settle = (page) => page.evaluate(async () => {
  const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 25))));
  await frames();
  for (let still = 0, last = window.__ink.clears, i = 0; still < 2 && i < 24; i++) { await frames(); still = window.__ink.clears === last ? still + 1 : 0; last = window.__ink.clears; }
});

const facts = (page) => page.evaluate(() => {
  const c = document.querySelector(".fb-canvas"), a = window.FlowsUI.bars.of(c.closest(".fb").parentNode), st = a.state(), fr = a.scene(), light = document.querySelector(".fo-light"), btn = document.querySelector(".fo-btn"), strip = document.querySelector(".fo-strip"), pick = document.querySelector(".fo-pick"), r = c.getBoundingClientRect();
  const shown = (el) => !!el && el.getClientRects().length > 0;
  const m = /(?:^|; )fx_bars=([^;]*)/.exec(document.cookie), rail = document.querySelector("#ftGlanceChart svg.ftg-svg .ftg-rframe");
  return {
    L: st.layout, view: st.view, n: st.n, cross: st.cross, tf: st.tf, dom: fr.dom, px: fr.px, levels: window.__levels.filter((l) => l.px >= fr.dom[0] && l.px <= fr.dom[1]), axis: fr.yTicks, last: fr.last, box: { x: r.left, y: r.top, w: r.width, h: r.height },
    light: shown(light), dpr: light ? light.width / r.width : null, on: btn ? btn.getAttribute("aria-pressed") : null, off: btn ? btn.getAttribute("aria-disabled") : null, title: btn ? btn.title : null,
    read: [...document.querySelectorAll(".fb-read > *")].map((s) => s.textContent.trim()), rail: (document.querySelector(".ftg-readout") || {}).textContent || "", railLeft: rail ? rail.getBoundingClientRect().left - r.left : null,
    strip: shown(strip) ? { target: strip.querySelector(".fo-target b").textContent, cells: [...strip.querySelectorAll("li")].map((li) => [li.querySelector("b").textContent, li.querySelector("span").textContent, li.hasAttribute("data-on")]), box: strip.getBoundingClientRect().toJSON() } : null, note: shown(document.querySelector(".fb-note")),
    pick: shown(pick) ? { value: pick.value, options: [...pick.options].map((o) => [o.value, o.textContent]), name: pick.getAttribute("aria-label") } : null, hash: location.hash, cookie: m ? decodeURIComponent(m[1]) : null, live: (document.getElementById("fxLive") || {}).textContent || "", label: c.getAttribute("aria-label"),
    hint: (document.getElementById(c.getAttribute("aria-describedby")) || {}).innerText || "", overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, texts: { light: window.__ink.texts.get("light") || [], chart: window.__ink.texts.get("chart") || [] }, clears: window.__ink.clears, puts: window.__ink.puts, anims: window.__ink.anims, focus: document.activeElement ? document.activeElement.className : "",
    tall: document.documentElement.scrollHeight,
    edge: (() => { const q = document.querySelector(".fo-head"); return shown(q) ? q.getBoundingClientRect().right - r.left - st.layout.x1 : null; })(),
    over: (() => { const o = document.querySelector(".fb-over").getBoundingClientRect(), q = document.querySelector(".fo-head"), h = q ? q.getBoundingClientRect() : { width: 0 }; return h.width > 0 ? o.right <= h.left + 0.5 : null; })(),
  };
});
const pixels = (page, cls, pts) => page.evaluate(([cls, pts]) => { const c = document.querySelector(cls), k = c.width / c.getBoundingClientRect().width, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; return pts.map(([x, y]) => { const i = (Math.floor(y * k) * c.width + Math.floor(x * k)) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; }); }, [cls, pts]);
const geometry = (f) => ({ X: (i) => f.L.x0 + (i - f.view.from) * f.px, Y: (v) => f.L.price.y0 + ((f.dom[1] - v) / (f.dom[1] - f.dom[0])) * (f.L.price.y1 - f.L.price.y0), V: (y) => f.dom[1] - ((y - f.L.price.y0) / (f.L.price.y1 - f.L.price.y0)) * (f.dom[1] - f.dom[0]) });
const said = (iso, n, v, p, more = []) => [day(iso), n + (n === 1 ? " session" : " sessions"), px(v), pct(p) + " at or above", under(p) + " below", ...more];
const words = (list) => list.join(" ").split(/\s+/).length;
const named = (f) => { const G = geometry(f), at = f.levels.map((l) => f.texts.chart.find((t) => t.t === l.label && Math.abs(t.y - G.Y(l.px) + 7) < 0.6)); return f.levels.length >= 3 && at.every((t, i) => !!t && t.l < f.L.x1 / 2 && at.every((u, k) => i >= k || t.r + 4 < u.l || u.r + 4 < t.l || Math.abs(t.y - u.y) >= 11)); };

const SECTIONS = {
  async field(rule, mutate) {
    const w = await open({ mutate, viewport: { width: 1760, height: 960 } }), { page } = w, m = modelOf(w.use), H = horizonOf(m, null), fan = LINES.map((p) => Array.from({ length: H.s }, (_, j) => quantile(m, j + 1, 1 - p)));
    let f = await facts(page), G = geometry(f);
    const n = f.n, mid = (j) => G.X(n + j + 0.5), end = G.X(n + H.s);
    await rule("they leave together, not each on the one before", () => same(w.together, [3]));
    await rule("the field's three files are asked for once, with the chart", () => same(w.asked.slice().sort(), [ODDS_CSS, ODDS_BUNDLE, ODDS_JS].sort()) && !w.errors.length);
    await rule("the horizon is the sound expiry nearest thirty sessions and one slot is one session on both sides", () => H.expiry === "2026-10-16" && H.s === 38 && f.pick.value === H.expiry && f.light && f.on === "true" && near(end, f.L.x1 - (f.view.to - n - H.s) * f.px, 0.01));
    await rule("candles take about three fifths of the opening view and the field two", () => { const past = n - f.view.from; return near(past / (past + H.s), 0.6, 0.02) && near(f.px * (past + f.view.to - n), f.L.x1 - f.L.x0, 0.01); });
    await rule("the price scale holds the visible candles and the 5 to 95 per cent range", () => { const low = Math.min(...DAILY.l.slice(Math.floor(f.view.from))), high = Math.max(...DAILY.h.slice(Math.floor(f.view.from))); return f.dom[0] <= Math.min(low, fan[4][37]) && f.dom[1] >= Math.max(high, fan[0][37]) && f.dom[1] - f.dom[0] < 1.3 * (Math.max(high, fan[0][37]) - Math.min(low, fan[4][37])); });
    const grid = (g, js) => {
      const K = geometry(g), spots = [], dark = [], lines = g.levels.map((l) => K.Y(l.px));
      for (const j of js) {
        const x = K.X(n + j + 0.5), q = quoted(m, j + 1), marks = fan.map((l) => [K.Y(l[j]), 2.5 + Math.abs(K.Y(l[j + 1]) - K.Y(l[Math.max(0, j - 1)])) / g.px]).concat(lines.map((y) => [y, 2.5]));
        if (x > g.L.x1 - 3) continue;
        for (let y = Math.ceil(g.L.price.y0) + 0.5; y < g.L.price.y1; y += 3) {
          const v = K.V(y), p = above(m, j + 1, v), out = v > q[1] || v < q[0];
          if (marks.some(([k, d]) => Math.abs(k - y) < d) || Math.abs(K.Y(q[1]) - y) < 2 || Math.abs(K.Y(q[0]) - y) < 2) continue;
          (out && p > 0.05 && p < 0.95 ? dark : spots).push([x, y, Math.round(255 * PURE.LOOK.LIGHT * PURE.glow(p))]);
        }
      }
      return { spots, dark };
    };
    const { spots, dark } = grid(f, [1, 6, 13, 19, 24, 30, 36]);
    const seen = await pixels(page, ".fo-light", spots), faint = await pixels(page, ".fo-light", dark), own = (list, got) => list.length > 200 && list.filter((s) => s[2] > 40).length > 60 && list.every((s, i) => Math.abs(got[i][3] - s[2]) <= 4);
    await rule("every sampled pixel carries the light of its own session and price", () => own(spots, seen));
    await rule("the light is blue ice, whitest at its core", () => { const lit = spots.map((s, i) => [s[2], seen[i]]).filter(([a]) => a > 90); return lit.length > 10 && lit.every(([, c]) => c[2] > c[0] + 8 && c[2] >= c[1]); });
    await rule("beyond the quoted strikes it is fainter and hatched", () => { const calm = dark.filter((d, i) => faint[i][3] <= d[2] * 0.62 + 5).length, struck = dark.filter((d, i) => faint[i][3] > d[2] * 0.62 + 5).length; return dark.length >= 8 && calm >= dark.length * 0.4 && struck >= 1; });
    const strokes = await pixels(page, ".fo-light", [8, 20, 33].flatMap((j) => fan.map((l) => [mid(j), G.Y(l[j])])).flatMap(([x, y]) => [[x, y - 1], [x, y], [x, y + 1]]));
    await rule("the five lines run through the leaf's own quantiles", () => [8, 20, 33].flatMap((j) => fan.map((l) => l[j])).every((v, i) => { const base = Math.round(255 * PURE.LOOK.LIGHT * PURE.glow(LINES[i % 5])); return Math.max(...strokes.slice(i * 3, i * 3 + 3).map((c) => c[3])) > base + 18; }));

    const labels = f.texts.light.filter((t) => t.l >= end - 0.5), rowsAt = new Map();
    for (const t of labels) rowsAt.set(t.y, (rowsAt.get(t.y) || []).concat(t));
    const ladder = [...rowsAt.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r.sort((a, b) => a.l - b.l).map((t) => t.t));
    const wanted = LINES.map((p, k) => [px(fan[k][37]), pct(p)]).concat(f.levels.map((l) => [l.label, px(l.px), pct(above(m, 38, l.px))]));
    await rule("each line and each level ends with its price and its chance of a finish at or above", () => f.L.x1 - f.L.x0 >= PURE.LOOK.ROOMY && ladder.length === wanted.length && wanted.every((x) => ladder.some((r) => same(r, x))));
    await rule("the labels read down in price", () => { const at = ladder.map((r) => Number(r[r.length - 2])); return at.every((v, i) => !i || v <= at[i - 1]); });
    await rule("the heading over the ladder ends with it, clear of the price axis", () => f.edge !== null && f.edge <= 0.5 && f.edge > -12);
    await rule("no label touches another, the light or the strike rail", () => labels.every((a, i) => a.l >= end + 8 && a.r <= f.L.x1 && labels.every((b, j) => i >= j || a.r + 1 < b.l || b.r + 1 < a.l || Math.abs(a.y - b.y) >= 11)) && (f.railLeft === null || f.railLeft >= f.L.x1) && f.over === true);
    await rule("the report stands on its own session with its date, and the band steps there", () => { const t = f.texts.chart.find((q) => q.t === "Report Oct 2, est."), w1 = (j) => Math.log(fan[0][j] / fan[4][j]); return !!t && Math.abs((t.l > G.X(n + 27) ? t.l : t.r) - G.X(n + 27)) < 9 && !f.texts.chart.some((q) => q.t === "no separate move") && m.report.session === 28 && w1(27) - w1(26) > 4 * (w1(26) - w1(25)); });
    const stroke = await pixels(page, ".fo-light", [f.L.price.y0 + 3, f.L.vol.y0 + 3].map((y) => [Math.round(G.X(n + 27)) + 0.5, y]));
    await rule("its line runs the height of the chart", () => stroke.every((c) => c[3] > 120 && c[0] > c[2] + 60));
    await rule("the field leaves from the last close, not from the price the options were read at", () => { const p = above(m, 1, LAST.px), stale = above(oddsModel(w.use, { smileGate }), 1, LAST.px); return p > 0.45 && p < 0.55 && stale < p - 0.05 && near(m.knots[0].F / oddsModel(w.use, { smileGate }).knots[0].F, LAST.px / SPOT, 1e-12); });
    await rule("a dot joins the last close to the median", async () => { const [dot] = await pixels(page, ".fb-canvas", [[G.X(n - 0.5), G.Y(DAILY.c[n - 1])]]); return dot[3] > 200 && dot[2] > dot[0]; });

    await rule("the last price's tag covers no figure of the axis", () => { const col = f.texts.chart.filter((t) => t.l >= f.L.x1), tag = col.find((t) => t.t === px(f.last.v)), close = f.axis.filter((t) => Math.abs(t.y - f.last.y) <= 13); return !!tag && close.length > 0 && col.length === f.axis.length - close.length + 1 && col.every((t) => t === tag || Math.abs(t.y - tag.y) > 12); });

    const at = async (j, v) => { const x = Math.round(f.box.x + mid(j)), y = Math.round(f.box.y + G.Y(v)); await page.mouse.move(x, y); await page.waitForFunction((i) => { const c = document.querySelector(".fb-canvas"); return window.FlowsUI.bars.of(c.closest(".fb").parentNode).state().cross === i; }, n + j, { timeout: 4000 }).catch(() => {}); await settle(page); return { v: G.V(y - f.box.y), g: await facts(page) }; };
    for (const [j, u] of [[17, 1.06], [3, 0.99], [30, 0.9], [37, 1.02]]) {
      const { v, g } = await at(j, SPOT * u), p = above(m, j + 1, v), q = quoted(m, j + 1), more = v > q[1] || v < q[0] ? ["beyond the quoted strikes"] : [];
      await rule(`the reading ${j + 1} sessions ahead is the leaf's own`, () => same(g.read, said(m.dates[j + 1], j + 1, v, p, more)) && words(g.read.slice(0, 5)) <= 12 && g.cross === n + j);
      await rule("and the strike rail reads the same price", () => g.rail.includes("Strike " + px(v)));
    }
    {
      const { v, g } = await at(27, SPOT);
      await rule("on the report's session it says so", () => g.read.at(-1) === "report day" && g.read[0] === "Oct 2" && v > 0);
      const top = await at(36, fan[0][36] * 0.995);
      await rule("a price beyond the quoted strikes is called that", () => top.g.read.includes("beyond the quoted strikes"));
    }
    {
      const { v } = await at(12, fan[2][12]), y = G.Y(v), g = await facts(page), x = Math.round(mid(12)) + 0.5;
      const [up, down, off] = await pixels(page, ".fb-canvas", [[x + 5, y - 7], [x + 5, y + 7], [x - 6, y - 7]]);
      await rule("beside the crosshair stands that session's density, filled above the price", () => g.cross === n + 12 && up[3] > down[3] + 60 && down[3] > 20 && off[3] < 20);
    }

    await page.mouse.move(f.box.x + 60, f.box.y + 90);
    await settle(page);
    let g = await facts(page);
    await rule("over the candles the reading is the bar's own", () => /^[A-Z][a-z]{2} \d+, 2026$/.test(g.read[0]) && g.cross < n);
    await page.mouse.move(5, 5);
    await settle(page);
    const c0 = (await facts(page)).clears;
    await page.waitForTimeout(900);
    await rule("nothing is drawn at rest", async () => (await facts(page)).clears === c0);

    const still = (await facts(page)).puts;
    await page.mouse.move(f.box.x + 60, f.box.y + 90);
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(-3 * f.px, 0); await settle(page); }
    g = await facts(page);
    const slid = grid(g, [1, 4, 8, 13, 18, 22]), under1 = await pixels(page, ".fo-light", slid.spots);
    await rule("a pan slides the light it has: nothing is worked out again, and every pixel is still its own", () => near(g.view.from, f.view.from - 12, 0.01) && g.puts === still && own(slid.spots, under1));
    await page.mouse.move(f.box.x + f.L.x1 + 30, f.box.y + 120);
    await page.mouse.down();
    await page.mouse.move(f.box.x + f.L.x1 + 30, f.box.y + 20, { steps: 4 });
    await page.mouse.up();
    await settle(page);
    const near1 = await facts(page), close = grid(near1, [1, 4, 8, 13, 18, 22]), under2 = await pixels(page, ".fo-light", close.spots);
    await rule("a stretched price scale has it worked out again, at that scale's own grain", () => (near1.dom[1] - near1.dom[0]) / (g.dom[1] - g.dom[0]) < 0.7 && near1.puts > still && own(close.spots, under2));
    await page.mouse.dblclick(f.box.x + 60, f.box.y + 90);
    await page.mouse.move(5, 5);
    await settle(page);

    await page.click("#ftGBarsCtl button:text-is(\"Data\")");
    await settle(page);
    const table = await page.evaluate(() => { const t = document.querySelector(".fb-dlg[open] .fo-data"); return t ? { head: [...t.querySelectorAll("thead th")].map((x) => x.textContent), rows: [...t.querySelectorAll("tbody tr")].map((r) => [...r.children].map((x) => x.textContent)), title: t.querySelector("h4").textContent, bars: document.querySelectorAll(".fb-dlg[open] tbody tr").length } : null; });
    await rule("the Data dialog holds the field, a row a session", () => { const star = (v, j) => px(v) + (v > quoted(m, j + 1)[1] || v < quoted(m, j + 1)[0] ? "*" : ""); return !!table && same(table.head, ["Date", "5%", "25%", "50%", "75%", "95%"]) && table.rows.length === 38 && table.rows.every((r, j) => same(r, [day(m.dates[j + 1])].concat(fan.map((l) => star(l[j], j))))) && table.title === "Market-implied odds to Oct 16" && table.bars > 60; });
    await page.keyboard.press("Escape");
    await page.click(".fb-lay .ui-info");
    await settle(page);
    const pop = await page.evaluate(() => { const p = document.getElementById("fxPop"); return p && p.matches(":popover-open") ? p.innerText : ""; });
    await rule("the popover says when and at what price the options were read, and that the curves are carried to the last price", () => pop.includes("It is set by option prices read Aug 24, 22:38 TRT, at " + px(SPOT) + ". The curves are carried to the last price, " + px(LAST.px) + "."));
    await rule("the popover says what is drawn, that it is market-implied and no forecast, which curves are used and why one is not", () => pop.includes("market-implied") && pop.includes("not a forecast") && pop.includes("Aug 31, Sep 18, Oct 16.") && pop.includes("Dec 18: " + smileGate(w.use.engine.expiries[3].smile).why) && pop.includes("Oct 2: its priced move is drawn as one step."));
    await page.keyboard.press("Escape");
    await rule("the canvas describes the field in words", () => f.label.includes("The market-implied field runs to Oct 16. Its middle is " + px(fan[2][37]) + ". Half of it lies between " + px(fan[3][37]) + " and " + px(fan[1][37]) + ".") && f.hint.includes("Enter pins it") && !f.overflow);

    await page.selectOption(".fo-pick", "2026-09-18");
    await settle(page);
    g = await facts(page);
    await rule("the small control offers the sound expiries and moves the field's edge, and the rail follows", async () => same(f.pick.options, [["2026-08-31", "Aug 31"], ["2026-09-18", "Sep 18"], ["2026-10-16", "Oct 16"]]) && g.pick.value === "2026-09-18" && near(geometry(g).X(n + 18), g.L.x1 - (g.view.to - n - 18) * g.px, 0.01) && g.texts.light.some((t) => t.t === px(quantile(m, 18, 0.5))) && (await page.evaluate(() => (document.querySelector('.ftg-xchip[aria-pressed="true"]') || { dataset: {} }).dataset.expiry)) === "2026-09-18");
    await page.click('.ftg-xchip[data-expiry="2026-10-16"]');
    await settle(page);
    g = await facts(page);
    await rule("an expiry chosen on the rail fifteen sessions away or more becomes the horizon", () => g.pick.value === "2026-10-16");
    await page.click('.ftg-xchip[data-expiry="2026-08-31"]');
    await settle(page);
    g = await facts(page);
    await rule("a nearer one leaves the field on its default", () => g.pick.value === "2026-10-16");
    await rule("while the ladder names the levels the chart does not", () => !named(g) && g.levels.length >= 3 && g.levels.every((l) => g.texts.light.some((t) => t.t === l.label) && !g.texts.chart.some((t) => t.t.startsWith(l.label + " "))));
    const from = [g.box.x + 90, g.box.y + g.L.price.y1 - 12];
    await page.mouse.move(...from);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(from[0] + 45 * i, from[1]);
    await page.mouse.up();
    await page.mouse.move(5, 5);
    await settle(page);
    g = await facts(page);
    await rule("when the horizon is dragged out of view its labels leave and the levels are named on their lines", () => geometry(g).X(n + H.s) > g.L.x1 && !g.texts.light.length && named(g));
    await w.close();
  },

  async pin(rule, mutate) {
    const w = await open({ mutate }), { page } = w, m = modelOf(w.use), H = horizonOf(m, null);
    const f = await facts(page), G = geometry(f), n = f.n;
    const aim = 262.3, x = Math.round(f.box.x + G.X(n + 20.5)), y = Math.round(f.box.y + G.Y(aim));
    await page.mouse.click(x, y);
    await settle(page);
    let g = await facts(page);
    const got = g.strip ? Number(g.strip.target) : NaN;
    await rule("a click in the field pins a round price under the pointer", () => near(got, G.V(y - f.box.y), 1.2 * (f.dom[1] - f.dom[0]) / (f.L.price.y1 - f.L.price.y0)) && Math.abs(got * 2 - Math.round(got * 2)) < 1e-9);
    await rule("the strip gives its chance at every sound expiry", () => same(g.strip.cells, m.knots.map((q) => [pct(above(m, q.s, got)), day(q.expiry), q.expiry === H.expiry])) && !g.note);
    await rule("the strip takes its room from the chart, never from the page", () => g.tall === f.tall && !g.overflow && g.L.H < f.L.H);
    await rule("the pin is in the address and on the ladder, and is announced", () => g.hash === "#pin=" + String(got) && g.texts.light.some((t) => t.t === px(got)) && g.live.includes(px(got) + " pinned."));
    const [mark] = await pixels(page, ".fo-light", [[geometry(g).X(n + 4), Math.round(geometry(g).Y(got)) + 0.5]]);
    await rule("a line marks it across the field", () => mark[3] > 230 && mark[2] > mark[0]);
    await rule("the reading under the crosshair is at the pinned price", () => g.read[2] === px(got));
    await page.focus(".fb-canvas");
    await page.keyboard.press("Escape");
    await settle(page);
    g = await facts(page);
    await rule("Escape clears it everywhere", () => g.strip === null && g.hash === "" && g.note && !g.texts.light.some((t) => t.t === px(got) && t.fill !== undefined && g.levels.every((l) => l.px !== got)));
    const label = g.texts.light.find((t) => t.t === px(quantile(m, H.s, 0.75)));
    await page.mouse.click(Math.round(f.box.x + label.l + 4), Math.round(f.box.y + label.y));
    await settle(page);
    g = await facts(page);
    await rule("a click on a label pins that label's price", () => g.strip && g.strip.target === px(quantile(m, H.s, 0.75)));
    await page.mouse.click(Math.round(g.box.x + geometry(g).X(n + 10)), Math.round(g.box.y + geometry(g).Y(Number(g.strip.target))));
    await settle(page);
    await rule("a second click on the pin clears it", async () => (await facts(page)).strip === null);

    await page.mouse.move(4, 4);
    await page.focus(".fb-canvas");
    await page.keyboard.press("End");
    await settle(page);
    g = await facts(page);
    await rule("End is still the last bar", () => g.cross === n - 1);
    await page.keyboard.press("ArrowRight");
    await settle(page);
    g = await facts(page);
    await rule("the arrow past the last bar enters the field at its median", () => g.cross === n && same(g.read, said(m.dates[1], 1, quantile(m, 1, 0.5), 0.5)) && g.live.startsWith(day(m.dates[1]) + ", 1 session ahead."));
    for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
    await settle(page);
    g = await facts(page);
    const v = Number(g.read[2]);
    await rule("the arrows then walk the sessions and the prices", () => g.cross === n + 9 && v > quantile(m, 1, 0.5) && same(g.read.slice(0, 5), said(m.dates[10], 10, v, above(m, 10, v))) && g.live.includes(px(v) + ": " + pct(above(m, 10, v)) + " at or above"));
    await rule("the rail follows the keys", () => g.rail.includes("Strike " + px(v)));
    await page.keyboard.press("Enter");
    await settle(page);
    g = await facts(page);
    await rule("Enter pins what they read", () => g.strip && g.strip.target === px(v) && g.hash === "#pin=" + String(v) && g.read[2] === px(v));
    await page.keyboard.press("Escape");
    await page.keyboard.press("Home");
    await settle(page);
    await rule("and Home leaves for the first bar", async () => { const q = await facts(page); return q.cross === 0 && q.strip === null; });
    await w.close();
  },

  async kept(rule, mutate) {
    let w = await open({ mutate, hash: "#pin=250" });
    const m = modelOf(w.use), H = horizonOf(m, null);
    let f = await facts(w.page);
    await rule("a pin in the address is there on arrival", () => f.strip && f.strip.target === "250.00" && same(f.strip.cells.map((c) => c[0]), m.knots.map((q) => pct(above(m, q.s, 250)))));
    const wide = f.view;
    await w.page.click(".fo-btn");
    await settle(w.page);
    f = await facts(w.page);
    await rule("the control turns the field off and the chart is the one it was", () => f.on === "false" && !f.light && f.strip === null && f.pick === null && near(f.view.to, f.n + 3, 1e-9) && near(f.view.from, f.n - 130, 1e-9) && f.texts.chart.some((t) => /^Call /.test(t.t)) && f.title.startsWith("Show"));
    await rule("the chart's own cookie remembers it", () => f.cookie === "1d|0|sma:20,sma:50|0");
    await w.page.click(".fo-btn");
    await settle(w.page);
    f = await facts(w.page);
    await rule("and forgets it when it is on again, back at the opening view", () => f.on === "true" && f.light && f.cookie === "1d|0|sma:20,sma:50" && near(f.view.from, wide.from, 0.01));
    const wait = await w.page.evaluate(() => { [...document.querySelectorAll("#ftGBarsCtl .ui-seg-i")].find((b) => b.textContent === "1h").click(); return document.querySelector(".fb-state").textContent; });
    await rule("while other bars are on their way the chart says so in words", () => wait.includes("Reading the bars.") && !/null|undefined/.test(wait));
    await settle(w.page);
    f = await facts(w.page);
    await rule("on intraday sizes there is no field and the control says why", () => f.tf === "1h" && !f.light && f.off === "true" && f.title === "Daily and weekly sizes only.");
    await w.page.click(".fo-btn", { force: true });
    await settle(w.page);
    await rule("pressed there, it answers in words", async () => (await w.page.evaluate(() => { const p = document.getElementById("fxPop"); return p && p.matches(":popover-open") ? p.innerText : ""; })).includes("Daily and weekly sizes only."));
    await w.close();
    w = await open({ late: true, mutate: { ...mutate, [BARS_JS]: (mutate[BARS_JS] || []).concat([["    load();\n    Promise.all([styled, met", "    take(" + JSON.stringify(HELD) + ", false);\n    load();\n    Promise.all([styled, met"]]) } });
    f = await facts(w.page);
    await rule("a chart opened on bars it held, then on those it read, still makes room for a late field", () => f.light && f.n === DAILY.n && near((f.n - f.view.from) / (f.n - f.view.from + H.s), 0.6, 0.02) && geometry(f).X(f.n + H.s) < f.L.x1);
    await w.close();
    w = await open({ mutate, hash: "#l=A:t=NVDA;pin=250" });
    f = await facts(w.page);
    const linked = await w.page.evaluate(() => new Promise((done) => { window.FlowsUI.link.join("a test", { channel: "A", kinds: ["ticker"], clocks: [], on: (s) => done(s.value) }); setTimeout(() => done(null), 4000); }));
    await settle(w.page);
    let q = await facts(w.page);
    await rule("a pin and a shared selection are read from one address, and joining the selection rewrites nothing", () => f.strip && f.strip.target === "250.00" && linked === "NVDA" && q.hash === "#l=A:t=NVDA;pin=250");
    await w.page.evaluate(() => { window.FlowsUI.link.emit("another test", { kind: "ticker", value: "AAPL", source: "test" }); });
    await settle(w.page);
    q = await facts(w.page);
    await rule("the next selection writes the address from its own state, and the chart keeps its pin", () => q.hash === "#l=A:t=AAPL" && q.strip && q.strip.target === "250.00");
    await w.close();
    w = await open({ mutate, cookie: "1d|0||0" });
    f = await facts(w.page);
    await rule("a reader who turned it off finds it off", () => f.on === "false" && !f.light && f.off === null);
    await w.close();
  },

  async states(rule, mutate) {
    let w = await open({ mutate, use: card((c, e) => e.forEach(loose)) }), f = await facts(w.page);
    await rule("with no sound curve the control is there, off, and says why", () => f.off === "true" && f.on === "false" && f.title === "No expiry has a curve that passed its checks." && !f.light && near(f.view.to, f.n + 3, 1e-9) && !w.errors.length);
    await w.close();
    w = await open({ mutate, use: card((c, e) => { loose(e[0]); loose(e[2]); }) });
    f = await facts(w.page);
    await rule("a name with one sound expiry draws up to it", () => f.pick && same(f.pick.options.map((o) => o[0]), ["2026-09-18"]) && f.light && near(geometry(f).X(f.n + 18), f.L.x1 - (f.view.to - f.n - 18) * f.px, 0.01));
    await w.close();
    w = await open({ mutate, use: card((c, e) => { c.engine.asOf = "2026-08-20"; e.forEach((q) => { q.sessions += 2; }); }) });
    f = await facts(w.page);
    const older = card((c, e) => { c.engine.asOf = "2026-08-21"; c.engine.quotes.at = "2026-08-21T19:38:00.000Z"; e.forEach((q) => { q.sessions += 1; }); });
    await rule("curves two sessions behind the price are not drawn over it", () => f.off === "true" && f.title === "The option curves are 2 sessions behind the price.");
    await w.close();
    {
      const daily = pay("1d", rows(260, 5, 1, AS_OF, SPOT * 1.03)), now = { day: AS_OF, px: daily.c[daily.n - 1], at: NOW }, m = modelOf(older, null, now);
      w = await open({ mutate, use: older, daily });
      f = await facts(w.page);
      const G = geometry(f), y = Math.round(f.box.y + G.Y(now.px));
      await w.page.mouse.move(Math.round(f.box.x + G.X(f.n + 4.5)), y);
      await settle(w.page);
      const g = await facts(w.page), v = G.V(y - f.box.y);
      await rule("last night's curves are carried to today's price, with today's variance spent", () => f.light && m.dates[0] === AS_OF && m.knots[0].s === 5 && same(g.read, said(m.dates[5], 5, v, above(m, 5, v))) && f.texts.light.some((t) => t.t === px(quantile(m, horizonOf(m, null).s, 0.5))));
      await w.close();
      w = await open({ mutate, use: older, daily: pay("1d", rows(260, 5, 1, AS_OF, SPOT * 1.4)) });
      f = await facts(w.page);
      await rule("a price that has run too far from its options has no field, and the control says so", () => f.off === "true" && !f.light && f.title === "The price has moved too far since the options were read.");
      await w.close();
    }
    {
      const after = { status: "ok", ticker: "AAPL", sessionDate: AS_OF, term: { status: "ok", eventMove: { sd: 0.03 }, earnings: { date: "2026-10-01", time: "postmarket", eventDay: "2026-10-02" } } };
      w = await open({ mutate, use: card((c) => { c.engine.event.confirmed = true; }), x: after });
      f = await facts(w.page);
      const G = geometry(f), y = Math.round(f.box.y + G.Y(SPOT)), t = f.texts.chart.find((q) => /^Report /.test(q.t));
      await w.page.mouse.move(Math.round(f.box.x + G.X(f.n + 27.5)), y);
      await settle(w.page);
      const g = await facts(w.page);
      await w.page.click("#ftGBarsCtl .ui-info");
      await settle(w.page);
      const told = await w.page.evaluate(() => { const p = document.getElementById("fxPop"); return p && p.matches(":popover-open") ? p.innerText : ""; });
      await rule("a report after the close is named by its own day, at the line before the session that trades on it", () => t && t.t === "Report Oct 1, after close" && Math.abs((t.l > G.X(f.n + 27) ? t.l : t.r) - G.X(f.n + 27)) < 9 && g.read[0] === "Oct 2" && g.read.at(-1) === "after the report" && told.includes("Oct 1, after close: its priced move is drawn as one step."));
      const kept = await w.page.evaluate(async () => {
        const add = document.addEventListener, cut = document.removeEventListener, host = document.createElement("div");
        let n = 0, met = 0;
        document.addEventListener = function (type, ...rest) { if (type === "ft:expiry") { n++; met++; } return add.call(this, type, ...rest); };
        document.removeEventListener = function (type, ...rest) { if (type === "ft:expiry") n--; return cut.call(this, type, ...rest); };
        document.body.append(host);
        window.FlowsUI.bars.mount(host, { ticker: "AAPL", state: {} }).destroy();
        for (let i = 0; i < 40 && !met; i++) await new Promise((done) => setTimeout(done, 25));
        await new Promise((done) => setTimeout(done, 25));
        host.remove();
        return [met, n];
      });
      await rule("a chart taken down before the field arrives leaves nothing listening", () => same(kept, [1, 0]));
      await w.close();
    }
    w = await open({ mutate, missing: [ODDS_JS] });
    f = await facts(w.page);
    await rule("without the field's script the chart opens as it always did", () => f.light === false && near(f.view.from, f.n - 130, 1e-9) && f.texts.chart.length > 5);
    await w.close();
    for (const [what, at] of [["reading the curves", "      base = card; bars = S.raw;\n"], ["drawing the light", "    function glowing(fr, G, dpr) {\n"]]) {
      w = await open({ mutate: { ...mutate, [ODDS_JS]: (mutate[ODDS_JS] || []).concat([[at, at + '      throw new Error("a planted fault");\n']]) } });
      f = await facts(w.page);
      await rule(`a fault in ${what} leaves the chart as it was, and the control says so`, () => !f.light && f.pick === null && f.off === "true" && f.title === "The field could not be drawn." && near(f.view.from, f.n - 130, 1e-9) && f.texts.chart.some((t) => /^Call /.test(t.t)) && !w.errors.length);
      await w.close();
    }
  },

  async weekly(rule, mutate) {
    const x = { status: "ok", ticker: "AAPL", sessionDate: AS_OF, term: { status: "ok", eventMove: { sd: null }, silent: { eventMove: "noisy" }, earnings: { eventDay: "2026-10-02" } } };
    const w = await open({ mutate, cookie: "1w|0|", x }), { page } = w, m = modelOf(w.use, x.term), f = await facts(page), G = geometry(f);
    const ends = m.dates.map((d, s) => [d, s]).filter(([d, s]) => s && (s === 38 || new Date(m.dates[s + 1] + "T00:00:00Z").getUTCDay() < new Date(d + "T00:00:00Z").getUTCDay())).filter(([, s]) => s > 4 && s <= 38);
    await rule("on weekly bars a slot is a week, up to the horizon", () => f.tf === "1w" && f.light && near(G.X(f.n + ends.length), f.L.x1 - (f.view.to - f.n - ends.length) * f.px, 0.01) && ends.length === 7);
    const j = ends.findIndex(([, s]) => s >= 28), y = Math.round(f.box.y + G.Y(SPOT));
    await page.mouse.move(Math.round(f.box.x + G.X(f.n + j + 0.5)), y);
    await settle(page);
    const g = await facts(page), v = G.V(y - f.box.y), s = ends[j][1];
    await rule("the reading is that week's last session, and says the report has no separate move", () => same(g.read, said(ends[j][0], s, v, above(m, s, v), ["report week, no separate move"])));
    await rule("a report whose move is withheld is a dashed line with that said", () => f.texts.chart.some((t) => t.t === "no separate move") && m.report.step === false && m.report.code === "noisy");
    await w.close();
  },

  async phone(rule, mutate) {
    const w = await open({ mutate, viewport: { width: 390, height: 844 }, touch: true }), { page } = w, m = modelOf(w.use), H = horizonOf(m, null);
    await page.evaluate(() => document.querySelector(".fb-canvas").scrollIntoView({ block: "center" }));
    await settle(page);
    const f = await facts(page), G = geometry(f), end = G.X(f.n + H.s), labels = f.texts.light.filter((t) => t.l >= end - 0.5);
    await rule("on a phone the field, its labels and the axis share the width without a sideways scroll", () => f.light && !f.overflow && labels.length >= 14 && labels.every((a, i) => a.r <= f.L.x1 && a.l >= end + 8 && labels.every((b, k) => i >= k || a.r + 1 < b.l || b.r + 1 < a.l || Math.abs(a.y - b.y) >= 11)) && f.over === true);
    await rule("and the levels, whose labels are figures there, are named on their lines", () => named(f));
    const small = await page.evaluate(() => [".fo-btn", ".fo-pick"].map((q) => document.querySelector(q).getBoundingClientRect().height));
    await rule("its controls are thumb-sized", () => small.every((h) => h >= 43.5));
    const x = f.box.x + G.X(f.n + 18.5), y = f.box.y + G.Y(SPOT * 1.04);
    await page.touchscreen.tap(x, y);
    await settle(page);
    let g = await facts(page);
    const got = g.strip ? Number(g.strip.target) : NaN;
    await rule("a tap pins, reads and stays on the pinned price", () => near(got, G.V(y - f.box.y), 1.5 * (f.dom[1] - f.dom[0]) / (f.L.price.y1 - f.L.price.y0)) && g.read[2] === px(got) && g.cross === f.n + 18 && !g.overflow);
    const drag = async (from, to) => page.evaluate(([a, b]) => { const c = document.querySelector(".fb-canvas"), fire = (type, p) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], buttons: type === "pointerup" ? 0 : 1 })); fire("pointerdown", a); for (let i = 1; i <= 6; i++) fire("pointermove", [a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6]); fire("pointerup", b); }, [from, to]);
    const Q = geometry(g), view = g.view;
    await drag([g.box.x + Q.X(f.n + 10.5), g.box.y + 90], [g.box.x + Q.X(f.n + 25.5), g.box.y + 130]);
    await settle(page);
    g = await facts(page);
    await rule("a drag in the field moves the crosshair, not the chart", () => g.cross === f.n + 25 && same(g.view, view) && g.read[0] === day(m.dates[26]));
    await drag([g.box.x + 30, g.box.y + 90], [g.box.x + 90, g.box.y + 92]);
    await settle(page);
    g = await facts(page);
    await rule("a drag on the candles still moves the chart", () => g.view.from < view.from - 3);
    await w.close();
    const more = await open({ mutate, use: card(many), viewport: { width: 390, height: 844 }, touch: true, hash: "#pin=250" });
    const row = () => more.page.evaluate(() => { const l = document.querySelector(".fo-cells"), b = l.getBoundingClientRect(); return { w: b.width, cells: [...l.children].map((c) => { const r = c.getBoundingClientRect(); return [r.left - b.left, r.right - b.left, c.hasAttribute("data-on")]; }), start: l.classList.contains("is-cut-start"), end: l.classList.contains("is-cut-end"), mask: getComputedStyle(l).maskImage }; });
    const a = await row(), seen = a.cells.filter(([l, r]) => r > 1 && l < a.w - 1), whole = seen.filter(([l, r]) => l > -0.75 && r < a.w + 0.75);
    await rule("a strip with more expiries than fit shows whole ones up to the horizon, and fades where more are hidden", () => a.cells.length === 8 && whole.length >= 4 && whole.length === seen.length && near(whole.at(-1)[1], a.w, 0.75) && whole.at(-1)[2] && a.start && a.end && /gradient/.test(a.mask));
    await more.page.evaluate(() => { document.querySelector(".fo-cells").scrollLeft = 0; });
    await settle(more.page);
    const z = await row();
    await rule("scrolled back to the first expiry it fades at the far end alone", () => near(z.cells[0][0], 0, 0.75) && !z.start && z.end);
    await more.close();
  },

  async audited(rule, mutate) {
    for (const [width, height] of VIEWPORTS) {
      const w = await open({ mutate, designed: true, use: card(many), viewport: { width, height }, touch: width < 600, hash: "#pin=250" }), { page } = w;
      const a = await page.evaluate(audit, ".fb, #ftGBarsCtl"), rings = (await page.evaluate(focusAudit, 1000)).bad.filter((b) => /f[bo]-|ui-info/.test(b));
      await page.evaluate(AXE);
      const found = await page.evaluate(async () => (await window.axe.run(document.querySelector("#ftGMain"), { resultTypes: ["violations"] })).violations.map((v) => v.id + " " + v.nodes.map((n) => n.target.join(" ")).join(", ")));
      const told = JSON.stringify({ clipped: a.clipped, small: a.small, rings, found });
      await rule(`at ${width}px, in the site's design, the chart and its field have no cut text, no target under 24 px, a ring on every control, and nothing for axe to say`, () => { if (process.env.ODDS_WHY && told !== '{"clipped":[],"small":[],"rings":[],"found":[]}') console.log("  " + width + " " + told); return a.design === "2" && a.sw <= a.iw && !a.clipped.length && !a.small.length && !rings.length && !found.length; });
      await w.close();
    }
  },

  async motion(rule, mutate) {
    let w = await open({ mutate, motion: true }), f = await facts(w.page);
    await rule("the field opens once from the last close outward, in 420 ms, by a clip alone", () => { const G = geometry(f), a = f.anims; return a.length === 1 && a[0].o.duration === 420 && a[0].frames.every((k) => same(Object.keys(k), ["clipPath"])) && near(Number(/inset\(0(?:px)? ([\d.]+)px/.exec(a[0].frames[0].clipPath)[1]), f.L.W - G.X(f.n), 1); });
    await w.close();
    w = await open({ mutate });
    f = await facts(w.page);
    await rule("under reduced motion it is simply there", () => f.anims.length === 0 && f.light);
    await w.close();
  },
};

async function battery(mutate = {}, only = Object.keys(SECTIONS)) {
  const bad = [];
  const rule = async (name, fn) => { checks++; let pass = false; try { pass = (await fn()) === true; } catch (e) { if (process.env.ODDS_WHY) console.log("    " + name + ": " + String(e.message).slice(0, 160)); pass = false; } if (!pass) bad.push(name); };
  for (const name of only) {
    try { await SECTIONS[name](rule, mutate); } catch (e) { bad.push(`${name} could not be run: ${String(e.message).split("\n")[0].slice(0, 140)}`); }
  }
  return bad;
}

const pickOnly = process.env.ODDS_SECTION ? process.env.ODDS_SECTION.split(",") : Object.keys(SECTIONS).filter(mine);
if (process.env.ODDS_SECTION !== "none") {
  const base = await battery({}, pickOnly);
  assert.ok(base.length === 0, "the page passes its own battery: " + base.join("; "));
}

const PLANTS = [
  ["the field's files asked for one after another", "field", { [BARS_JS]: [["of document.querySelectorAll('i[data-defer=\"odds\"]')) for (const [as, href]", "of []) for (const [as, href]"]] }],
  ["the light drawn upside down", "field", { [ODDS_JS]: [["(_, r) => top - ((r + 0.5) * (top - low)) / rows)", "(_, r) => low + ((r + 0.5) * (top - low)) / rows)"]] }],
  ["the light worked out again for every frame", "field", { [ODDS_JS]: [["if (b > a && !(film.a <= a && film.b >= b && film.rows >= (film.b - film.a) * per)) {", "if (b > a) {"]] }],
  ["the light kept at its first scale", "field", { [ODDS_JS]: [["if (b > a && !(film.a <= a && film.b >= b && film.rows >= (film.b - film.a) * per)) {", "if (b > a && !film.rows) {"]] }],
  ["the light a session late", "field", { [ODDS_JS]: [["light(Q.column(model, s, prices, P), shade, img.data);", "light(Q.column(model, Math.max(1, s - 4), prices, P), shade, img.data);"]] }],
  ["extrapolation drawn like the rest", "field", { [ODDS_JS]: [["if (!fin(fan[0][j])) continue;", "continue;"]] }],
  ["chances at or below on the lines", "field", { [ODDS_JS]: [["Q.quantile(model, s, 1 - p)", "Q.quantile(model, s, p)"]] }],
  ["the levels' chances read at the first expiry", "field", { [ODDS_JS]: [["const p = Q.above(model, end, lv.px);", "const p = Q.above(model, model.knots[0].s, lv.px);"]] }],
  ["labels left where they fall", "field", { [ODDS_JS]: [["place(keep.map((it) => it.y), gap, lo, hi)", "keep.map((it) => it.y)"]] }],
  ["the reading a session off", "field", { [ODDS_JS]: [["const s = slots[i - S.b.n];\n      if (s === undefined", "const s = slots[i - S.b.n + 1];\n      if (s === undefined"]] }],
  ["the spot for the forward in the bundle's reader", "field", { [ODDS_JS]: [["p = v === null ? null : Q.above(model, s, v)", "p = v === null ? null : Q.above(model, s, v * 1.01)"]] }],
  ["the curves left at the price they were read at", "field", { [ODDS_JS]: [["now: { ...now, at } });", "});"]] }],
  ["last night's curves taken for today's", "states", { [ODDS_JS]: [["now: { ...now, at } });", "now: { ...now, day: String(card.engine.asOf).slice(0, 10), at } });"]] }],
  ["the report's day unmarked", "field", { [ODDS_JS]: [["if (rep >= 0 && X(n + rep) <= L.x1) {", "if (false) {"]] }],
  ["the report's date not written", "field", { [ODDS_JS]: [["if (rep >= 0 && x <= L.x1) {", "if (false) {"]] }],
  ["the density filled below the price", "field", { [ODDS_JS]: [["fill(0, cut, 0.62); fill(cut, rows, 0.16);", "fill(0, cut, 0.16); fill(cut, rows, 0.62);"]] }],
  ["the table's columns reversed", "field", { [ODDS_JS]: [["LINES.map((p) => h(\"th\", { scope: \"col\" }, share(p)))", "LINES.map((p) => h(\"th\", { scope: \"col\" }, share(1 - p)))"]] }],
  ["a curve left out and not named", "field", { [ODDS_JS]: [["r.left.map((q) => day(q.expiry) + \": \" + q.why)", "[]"]] }],
  ["a picked horizon that moves nothing", "field", { [ODDS_JS]: [["if (!why && chosen && chosen.own) H =", "if (false) H ="]] }],
  ["a repaint on every frame", "field", { [ODDS_JS]: [["      if (key === pen && fr) return;\n      pen = key;", "      if (key === pen && fr) { requestAnimationFrame(paint); return; }\n      pen = key;"]] }],
  ["an axis figure under the last price's tag", "field", { [BARS_JS]: [["if (!last || Math.abs(t.y - last.y) > 13) ctx.fillText(", "ctx.fillText("]] }],
  ["levels left without names once the ladder is gone", "field", { [ODDS_JS]: [["if (!cols.name || G.end > L.x1) {", "if (!cols.name) {"]] }],
  ["the levels named by the chart and by the ladder", "field", { [BARS_JS]: [["S.far ? [] : S.levels, S.ydom", "S.levels, S.ydom"]] }],
  ["a second read that forgets the chart was at its opening view", "kept", { [BARS_JS]: [["reset || !S.view || S.view === S.home ?", "reset || !S.view ?"]] }],
  ["new bars that push a chart already at its opening view", "kept", { [BARS_JS]: [["refresh && edge && S.view !== S.home && S.b", "refresh && edge && S.b"]] }],
  ["a waiting chart that prints the word null", "kept", { [BARS_JS]: [["\"Retry\") : \"\");", "\"Retry\") : null);"]] }],
  ["a heading laid over the price axis", "field", { [ODDS_JS]: [["AXIS + 6 + \"px\"", "AXIS - 30 + \"px\""]] }],
  ["the price not handed to the rail", "field", { [BARS_JS]: [["if (cp !== S.crossPx) { S.crossPx = cp;", "if (at !== null && at < b.n && cp !== S.crossPx) { S.crossPx = cp;"]] }],
  ["the pin not in the address", "pin", { [ODDS_JS]: [["if (!quiet) { const to = pinTo(location.hash, v);", "if (false) { const to = pinTo(location.hash, v);"]] }],
  ["Escape that leaves the pin", "pin", { [ODDS_JS]: [["if (e.key === \"Escape\" && pin !== null) { setPin(null); return true; }", ""]] }],
  ["the strip's chances all at the horizon", "pin", { [ODDS_JS]: [["p: Q.above(model, q.s, pin) }));", "p: Q.above(model, H.s, pin) }));"]] }],
  ["arrows that stop at the last bar", "pin", { [ODDS_JS]: [["if ((e.key === \"ArrowRight\" && i === n - 1) ||", "if ((false) ||"]] }],
  ["a tapped crosshair left on its pixel", "pin", { [ODDS_JS]: [["      if (S.cross) S.cross.v = v;\n", ""]] }],
  ["the switch not kept", "kept", { [ODDS_JS]: [["S.dark = !S.dark; keep(); redo();", "S.dark = !S.dark; redo();"]] }],
  ["the field on intraday bars", "kept", { [ODDS_JS]: [["if (!sized()) return SAY.size;", ""]] }],
  ["a pin in the address ignored", "kept", { [ODDS_JS]: [["pin = pinIn(location.hash), pen", "pin = null, pen"]] }],
  ["a field that outlives its chart", "states", { [BARS_JS]: [["if (S.dead) l.destroy(); else { lay = l; redo(); }", "lay = l; redo();"]] }],
  ["old curves drawn over newer prices", "states", { [ODDS_JS]: [["if (behind >= LOOK.LAG && (model.ok || model.why === \"moved\")) return SAY.late(behind);", ""]] }],
  ["a fault in the field that takes the chart with it", "states", { [ODDS_JS]: [["      if (broken && f !== ahead) return none;\n", "      if (broken || f !== none) return f(...a);\n"]] }],
  ["a chart that waits for the field for ever", "states", { [BARS_JS]: [["met && Promise.race([met, due])", "met"]] }],
  ["a withheld move drawn as a step's line", "weekly", { [ODDS_JS]: [["if (!r.step) put(", "if (false) put("]] }],
  ["the page's record of the report never read", "weekly", { [ODDS_JS]: [["term: x.term || null, now:", "term: null, now:"]] }],
  ["a report after the close dated by the session that trades on it", "states", { [ODDS_JS]: [["e.eventDay === r.date && e.date < r.date ? e.date : null", "null"]] }],
  ["a touch in the field that drags the chart", "phone", { [BARS_JS]: [["if (drag.moved && drag.free) { cross(); return; }", ""]] }],
  ["levels told apart by colour alone on a phone", "phone", { [ODDS_JS]: [["if (!cols.name || G.end > L.x1) {", "if (G.end > L.x1) {"]] }],
  ["an indicator's name too thin to press", "audited", { [BARS_CSS]: [["align-self: stretch; ", ""]] }],
  ["a strip that opens on half an expiry", "phone", { [ODDS_CSS]: [["flex: 1 0 calc((100% + 2px) / var(--n, 5) - 2px);", "flex: 1 0 39px;"], ["scroll-snap-type: x mandatory; ", ""]] }],
  ["hidden expiries with no sign of them", "phone", { [ODDS_JS]: [["      edges({ target: list });\n", ""], [", onscroll: edges", ""]] }],
  ["labels wider than their column", "phone", { [ODDS_JS]: [["return (cols.all = 14 +", "return (cols.all = -26 +"]] }],
  ["motion for a reader who asked for none", "motion", { [ODDS_JS]: [["if (!UI.reduced() && sheet.animate) {", "if (sheet.animate) {"]] }],
  ["an opening that fades", "motion", { [ODDS_JS]: [["{ clipPath: \"inset(0 0 0 0)\" }]", "{ clipPath: \"inset(0 0 0 0)\", opacity: 1 }]"]] }],
];
const only = process.env.ODDS_PLANT ? new RegExp(process.env.ODDS_PLANT) : null;
for (const [name, section, mutate] of PLANTS.filter(mine)) {
  if (only && !only.test(name) && !only.test(section)) continue;
  for (const [rel, transforms] of Object.entries(mutate)) assert.notEqual(applyTransforms(fs.readFileSync(path.join(ROOT, rel), "utf8"), transforms, rel), fs.readFileSync(path.join(ROOT, rel), "utf8"), `the planted build changes ${rel}: ${name}`);
  const bad = await battery(mutate, [section]);
  if (process.env.ODDS_SHOW) console.log("  " + name + " -> " + bad.slice(0, 2).join(" | ").slice(0, 220));
  assert.ok(bad.length > 0, `PLANTED WRONG BUILD FAILS: ${name} (nothing was reported)`);
  planted++;
}

await browser.close();
console.log(`✓ flows-odds-render${PART[1] > 1 ? ` part ${PART[0] + 1} of ${PART[1]}` : ""}: ${checks} assertions, ${planted} planted wrong builds each failed`);
