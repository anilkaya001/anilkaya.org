import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { barsPayload, BARS_WHY } from "../shared/flows-bars.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { applyTransforms } from "./truth/mutants.mjs";
import { dropKeeper } from "./lib/inert-keeper.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const EMIT = nightlyEmit();
const CARD = JSON.parse(fs.readFileSync(path.join(EMIT, "-card-AAPL.json"), "utf8"));
const NOW = Date.parse("2026-08-24T22:00:00Z");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const IND_JS = "/assets/js/flows-bars-ind.js", BARS_JS = "/assets/js/flows-bars.js", BARS_CSS = "/assets/css/flows-bars.css", TICKER_JS = "/assets/js/flows-ticker.js", TICKER_CSS = "/assets/css/flows-ticker.css", GLANCE_JS = "/assets/js/flows-ticker-glance.js", UI_JS = "/assets/js/flows-ui.js";
const px = (v, dp = 2) => formatFixed(v, { dp });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pure = (() => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(ROOT, IND_JS), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, BARS_JS), "utf8"), ctx);
  return { B: ctx.__FlowsBarsTest, K: ctx.__FlowsBarsIndTest };
})();

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function dailyRows(n, seed, step = 1) {
  const r = rng(seed), rows = [];
  let p = 180, day = Date.parse("2025-06-02T00:00:00Z");
  while (rows.length < n) {
    const wd = new Date(day).getUTCDay();
    if (wd !== 0 && wd !== 6) {
      const o = p * (1 + (r() - 0.5) * 0.01), c = o * (1 + (r() - 0.5) * 0.05), h = Math.max(o, c) * (1 + r() * 0.01), l = Math.min(o, c) * (1 - r() * 0.01), v = Math.round(1e6 * (0.5 + r()));
      rows.push({ date: new Date(day).toISOString().slice(0, 10), open: o.toFixed(2), high: h.toFixed(2), low: l.toFixed(2), close: c.toFixed(2), volume: rows.length % 9 === 4 ? null : v, total_volume: v, market_time: "r" });
      p = c;
    }
    day += 86400000 * step;
  }
  return rows.reverse();
}
function intradayRows(seed, phases = ["pr", "r", "po"]) {
  const r = rng(seed), rows = [];
  let p = 200;
  for (const d of ["2026-08-20", "2026-08-21", "2026-08-24"]) {
    for (let t = Date.parse(d + "T08:00:00Z"); t < Date.parse(d + "T24:00:00Z"); t += 900000) {
      const hh = (t % 86400000) / 3600000, phase = hh < 13.5 ? "pr" : hh < 20 ? "r" : "po";
      if (!phases.includes(phase)) continue;
      const o = p, c = o * (1 + (r() - 0.5) * 0.006), h = Math.max(o, c) * (1 + r() * 0.001), l = Math.min(o, c) * (1 - r() * 0.001);
      rows.push({ start_time: new Date(t).toISOString().replace(".000Z", "Z"), end_time: new Date(t + 900000).toISOString().replace(".000Z", "Z"), open: o.toFixed(2), high: h.toFixed(2), low: l.toFixed(2), close: c.toFixed(2), volume: Math.round(40000 * (0.5 + r())), total_volume: 1, market_time: phase });
      p = c;
    }
  }
  return rows.reverse();
}
const pay = (tf, rows) => barsPayload({ ticker: "AAPL", tf, body: { data: rows }, readAt: NOW, session: "2026-08-24" });
const SPOT = (() => { const c = CARD.panels && CARD.panels.context && CARD.panels.context.candles; return (CARD.engine && CARD.engine.spot) || (c && c.length ? c[c.length - 1][4] : 200); })();
const scaled = (rows) => { const k = SPOT / Number(rows[0].close); return rows.map((r) => ({ ...r, open: (r.open * k).toFixed(2), high: (r.high * k).toFixed(2), low: (r.low * k).toFixed(2), close: (r.close * k).toFixed(2) })); };
const DAILY = pay("1d", scaled(dailyRows(300, 5)));
const INTRA = pay("15m", intradayRows(8));
const EARLY = pay("5m", intradayRows(9, ["pr"]));
const WEEKLY = pay("1w", dailyRows(120, 6, 7));
const QUIET = pay("1h", []);
ok(DAILY.n === 300 && DAILY.counts.noVolume > 20 && INTRA.n === 192 && INTRA.m.filter((m) => m === 0).length === 78 && EARLY.m.every((m) => m === 1) && QUIET.status === "quiet" && QUIET.why === BARS_WHY.empty, "the synthetic bars go through the route's own reducer: 300 daily, 192 fifteen-minute bars of three sessions, a size with pre-market bars alone, a quiet one");

const browser = await chromium.launch();
const ON = String(FLOWS_PAGES.tickerPage({ username: "u", bars: true }));
const OFF = String(FLOWS_PAGES.tickerPage({ username: "u" }));

async function world({ html = ON, mutate = {}, viewport = { width: 1440, height: 820 }, touch = false, cookie = null, query = "" } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", hasTouch: touch, isMobile: touch });
  if (cookie !== null) await ctx.addCookies([{ name: "fx_bars", value: encodeURIComponent(cookie), url: "https://example.test/flows/" }]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  const errors = [], asked = { bars: [], files: [] };
  let weekly = 0, fail15 = false;
  page.on("pageerror", (e) => errors.push(String(e)));
  const api = {
    card: CARD, summary: { status: "pending" }, "card-x": { status: "pending" }, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: NOW, phase: { phase: "closed", session: CARD.sessionDate, trading: false, endsAt: null }, keys: {} },
  };
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (await dropKeeper(route, u.pathname, Object.keys(mutate).length)) return;
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if ([IND_JS, BARS_JS, BARS_CSS].includes(u.pathname)) asked.files.push(u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: applyTransforms(fs.readFileSync(f, "utf8"), mutate[u.pathname], u.pathname) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/bars") {
      const tf = u.searchParams.get("tf");
      asked.bars.push(u.search);
      const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (u.searchParams.get("t") !== "AAPL") return json(400, { error: { code: "invalid_ticker", message: "x" } });
      if (tf === "1d") return json(200, DAILY);
      if (tf === "15m") return fail15 ? json(502, { error: { code: "chain_upstream", message: "x" } }) : json(200, INTRA);
      if (tf === "5m") return json(200, EARLY);
      if (tf === "1h") return json(200, QUIET);
      if (tf === "4h") return json(404, { error: { code: "bars_off", message: "The price chart is off" } });
      if (tf === "1w") return ++weekly <= 2 ? json(429, { error: { code: "rate_limited", message: "x" } }) : json(200, WEEKLY);
      return json(400, { error: { code: "invalid_tf", message: "x" } });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(api[key] === undefined ? { status: "pending" } : api[key]) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/ticker/?t=AAPL" + query, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("#ftGlanceChart svg, #ftGlanceChart .ui-silent"), null, { timeout: 20000 });
  return { page, asked, errors, failNext15: (v) => { fail15 = v; }, close: () => ctx.close() };
}

const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 30)))));
const facts = (page) => page.evaluate(() => {
  const host = document.querySelector("#ftGlanceChart .ftg-cdl"), api = host && window.FlowsUI && window.FlowsUI.bars ? window.FlowsUI.bars.of(host) : null;
  const svg = document.querySelector("#ftGlanceChart svg.ftg-svg");
  const canvas = document.querySelector(".fb-canvas"), plot = document.querySelector(".fb-plot"), main = document.getElementById("ftGMain");
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const rgb = (name) => { const i = document.createElement("i"); i.style.color = "var(" + name + ")"; document.body.append(i); const v = getComputedStyle(i).color; i.remove(); const m = v.match(/[\d.]+/g).map(Number); return m.slice(0, 3); };
  const pixel = (x, y) => { const d = canvas.getContext("2d").getImageData(Math.round(x * (canvas.width / canvas.getBoundingClientRect().width)), Math.round(y * (canvas.height / canvas.getBoundingClientRect().height)), 1, 1).data; return [...d]; };
  const st = api ? api.state() : null, sc = api ? api.scene() : null;
  const out = {
    tabs: [...document.querySelectorAll("#ftGTabs button")].map((b) => ({ id: b.id, text: b.textContent, on: b.getAttribute("aria-selected") === "true", controls: b.getAttribute("aria-controls") })),
    view: main ? main.dataset.view || null : null, title: (document.getElementById("ftGChartT") || {}).textContent || null,
    panelHidden: host ? host.hidden : null, rail: (() => { const r = document.querySelector(".ft-rail"); return r ? getComputedStyle(r).display : null; })(), cards: (() => { const c = document.querySelector(".ft-glance-cards"); return c ? getComputedStyle(c).display : null; })(),
    state: st, canvas: box(canvas), plot: box(plot), hiddenCanvas: canvas ? canvas.hidden : null, panel: box(host), glance: box(document.getElementById("ftGlanceChart")), chartBox: box(document.querySelector(".ft-gchart")),
    ctl: (() => { const c = document.getElementById("ftGBarsCtl"); return c ? { hidden: c.hidden, seg: c.querySelectorAll(".ui-seg-i").length, buttons: [...c.querySelectorAll("button.ft-gbtn")].map((b) => b.textContent), inHeader: !!c.closest(".ft-gchart-h") } : null; })(),
    ownBar: document.querySelectorAll(".fb-bar").length, range: (() => { const r = document.getElementById("ftGRange"); return r ? r.hidden : null; })(),
    over: (() => { const o = document.querySelector(".fb-over"), p = document.querySelector(".fb-plot"); if (!o || !p) return null; const a = o.getBoundingClientRect(), b = p.getBoundingClientRect(); return a.left >= b.left && a.top >= b.top && a.right <= b.right && a.bottom <= b.bottom; })(),
    read: [...document.querySelectorAll(".fb-read > span")].map((s) => s.textContent), wide: [...document.querySelectorAll(".fb-wide")].map((s) => getComputedStyle(s).display),
    chips: [...document.querySelectorAll(".fb-chip")].map((c) => ({ k: c.dataset.k, title: c.querySelector(".fb-chip-b").textContent, v: c.querySelector(".fb-chip-v").textContent, off: c.classList.contains("is-off"), x: box(c.querySelector(".fb-x")) })),
    note: (document.querySelector(".fb-note") || {}).textContent || "", why: (() => { const s = document.querySelector(".fb-state"); return s && !s.hidden ? { text: (s.querySelector(".fb-why") || {}).textContent, retry: !!s.querySelector("button.ft-gbtn"), word: (s.querySelector(".ui-silent-t") || {}).textContent } : null; })(),
    desc: (() => { const d = svg && document.getElementById(svg.getAttribute("aria-describedby")); return d ? d.textContent : null; })(),
    ext: (() => { const b = document.querySelector(".fb-ext"); return b ? { hidden: b.hidden, pressed: b.getAttribute("aria-pressed") } : null; })(),
    label: canvas ? canvas.getAttribute("aria-label") : null, live: (document.getElementById("fxLive") || {}).textContent || "",
    cookie: (() => { const m = /(?:^|; )fx_bars=([^;]*)/.exec(document.cookie); return m ? decodeURIComponent(m[1]) : null; })(),
    sheets: document.querySelectorAll('link[rel="stylesheet"][href*="flows-bars.css"]').length,
    history: svg ? svg.querySelectorAll("path.ftg-px, rect.ftg-fwd, line.ftg-today").length : null,
    align: (() => {
      const a = api && api.scale ? api.scale() : null;
      if (!a || !svg || !host || host.hidden) return null;
      const sr = svg.getBoundingClientRect(), hr = host.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      const lines = [...svg.querySelectorAll("line.ftg-lv")].map((l) => ({ kind: ((l.getAttribute("class") || "").match(/ftg-lv-(\w+)/) || [])[1], y: +l.getAttribute("y1"), x1: +l.getAttribute("x1") }));
      const bars = [...svg.querySelectorAll('[data-layer="gamma"] rect[data-k]')].map((r) => ({ k: +r.getAttribute("data-k"), y: +r.getAttribute("y") + +r.getAttribute("height") / 2, box: r.getBoundingClientRect() }));
      const seen = bars.filter((b) => b.box.width > 0).every((b) => { const hit = document.elementFromPoint(b.box.left + b.box.width / 2, b.box.top + b.box.height / 2); return !!hit && svg.contains(hit); });
      const rax = [...svg.querySelectorAll("text.ftg-rax")].map((t) => ({ v: Number(t.textContent.replace(/[^0-9.\-]/g, "")), y: +t.getAttribute("y") - 3.5 }));
      const fr = svg.querySelector("path.ftg-rframe"), xt = svg.querySelector("g.ftg-xtag"), ch = svg.querySelector("line.ftg-cross-h");
      const tr = xt ? /translate\(0,([\d.\-]+)\)/.exec(xt.getAttribute("transform") || "") : null;
      return { axis: a, dy: sr.top - hr.top, off: cr.top - hr.top, hostRight: hr.right - sr.left, lines, bars: bars.map((b) => ({ k: b.k, y: b.y })), seen, chips: document.querySelectorAll("#ftGlanceChart .ftg-xchip").length,
        rax, frame: fr ? (fr.getAttribute("d").match(/-?[\d.]+/g) || []).map(Number) : null,
        xtag: xt ? { hidden: xt.hasAttribute("hidden"), text: xt.textContent, y: tr ? +tr[1] : null } : null, crossH: ch ? { hidden: ch.hasAttribute("hidden"), y: +ch.getAttribute("y1") } : null };
    })(),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    fit: (() => { const b = document.querySelector(".fb-fit"); return b ? !b.hidden : null; })(),
    dialog: (() => { const d = document.querySelector(".fb-dlg[open]"); if (!d) return null; const r = d.getBoundingClientRect(); return { title: d.querySelector("h3").textContent, rows: d.querySelectorAll(".fb-row").length, inputs: [...d.querySelectorAll("input")].map((i) => i.value), trs: d.querySelectorAll("tbody tr").length, first: (d.querySelector("tbody th") || {}).textContent || null, centred: Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2, inside: r.top >= 0 && r.bottom <= innerHeight + 1 }; })(),
    up: rgb("--up-mark"), down: rgb("--down-mark"),
  };
  if (sc && canvas && !canvas.hidden && canvas.getBoundingClientRect().width > 0) {
    const wide = sc.candles.filter((c) => Math.abs(c.c - c.o) >= 4 && c.x > 4 && c.x < st.layout.x1 - 4);
    const pick = (up) => wide.find((c) => c.up === up);
    const a = pick(true), b = pick(false);
    out.scene = { dom: sc.dom ? sc.dom.slice() : null, n: sc.candles.length, i0: sc.i0, i1: sc.i1, panes: sc.panes.map((p) => ({ key: p.key, band: p.band.map((g) => g.v) })), overlays: sc.overlays.map((o) => o.key), thin: sc.thin, ext: sc.ext.length, sessions: sc.sessions.length, xTicks: sc.xTicks.map((t) => t.label), vol: sc.vol.length, levels: sc.levels.map((l) => ({ kind: l.kind, px: l.px, y: l.y })) };
    out.pixels = { up: a ? pixel(a.x, (a.o + a.c) / 2) : null, down: b ? pixel(b.x, (b.o + b.c) / 2) : null, corner: pixel(st.layout.x1 - 3, st.layout.price.y0 + 1) };
  }
  return out;
});
const closeTo = (p, rgb) => !!p && p[3] > 200 && Math.abs(p[0] - rgb[0]) < 40 && Math.abs(p[1] - rgb[1]) < 40 && Math.abs(p[2] - rgb[2]) < 40;
const tab = (page) => page.click("#ftTabBars");
const drawn = (page) => page.waitForFunction(() => { const h = document.querySelector("#ftGlanceChart .ftg-cdl"), a = h && window.FlowsUI && window.FlowsUI.bars && window.FlowsUI.bars.of(h); const s = document.querySelector(".fb-state"); return !!a && ((a.scene() && a.state().n > 0) || (s && !s.hidden && s.querySelector(".fb-why") && s.querySelector(".fb-why").textContent !== "Reading the bars.")); }, null, { timeout: 15000 }).catch(() => null);
const size = async (page, label) => { await page.click(`#ftGBarsCtl .ui-seg-i:text-is("${label}")`); await settle(page); };

async function battery(mutate = {}) {
  const bad = [];
  let rules = 0;
  const rule = async (name, fn) => { rules++; let pass = false; try { pass = (await fn()) === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const w = await world({ mutate });
  const { page } = w;
  try {
    await settle(page);
    await page.waitForTimeout(250);
    const before = await facts(page);
    await rule("the chart is the opening view of the price panel, and there is no month-ahead chart to switch to", async () => before.view === "bars" && before.tabs[0].id === "ftTabBars" && before.tabs[0].text === "Price" && before.tabs[0].on && before.tabs[0].controls === "ftGlanceChart" && !before.tabs.some((t) => t.id === "ftTabPrice" || /month/i.test(t.text)) && before.panelHidden === false);
    if (before.view !== "bars") return Object.assign(bad, { rules });
    await drawn(page);
    await settle(page);
    const f = await facts(page);
    await rule("it loads the engine, then the chart, then its sheet, and reads the daily bars once", async () => JSON.stringify(w.asked.files) === JSON.stringify([IND_JS, BARS_JS, BARS_CSS]) && JSON.stringify(w.asked.bars) === JSON.stringify(["?t=AAPL&tf=1d"]) && f.sheets === 1);
    const fitOf = (rax) => { if (!rax || rax.length < 2) return null; const a = rax[0], b = rax[rax.length - 1]; if (a.v === b.v) return null; const k = (b.y - a.y) / (b.v - a.v); return (v) => a.y + (v - a.v) * k; };
    const railOk = (q) => {
      if (!q.align || !q.align.seen || q.history !== 0 || q.align.chips < 1 || Math.abs(q.align.dy) >= 0.5) return false;
      const fit = fitOf(q.align.rax), fr = q.align.frame, a = q.align.axis;
      if (!fit || !fr || fr.length < 6 || !a) return false;
      return q.align.rax.every((r) => Math.abs(fit(r.v) - r.y) < 0.6) && Math.abs(fr[1] - a.frame) < 0.6 && Math.abs(fr[2] - a.foot) < 0.6 && Math.abs(fr[4] - (Math.round(a.foot) + 0.5)) < 0.01
        && q.align.lines.every((l) => { const lv = q.scene.levels.find((v) => v.kind === l.kind); return !!lv && Math.abs(l.y - fit(lv.px)) < 0.6 && l.x1 >= q.align.hostRight - 0.5; })
        && q.align.bars.every((b) => Math.abs(b.y - fit(b.k)) < 0.6);
    };
    await rule("the gamma and smile rail stands beside the candles on a price scale of its own, framed by the candles' plot top and time axis", async () => railOk(f) && f.align.lines.length >= 1 && f.align.bars.length >= 1 && f.align.rax.length >= 4 && f.align.hostRight < f.glance.w - 150 && Math.abs(f.panel.x - f.glance.x) < 1);
    await rule("it stands in the price chart's place: the reading rail and the cards stay, and its controls sit in the panel's own header", async () => f.rail !== "none" && f.cards !== "none" && f.title === "Price chart and indicators" && !!f.ctl && f.ctl.hidden === false && f.ctl.inHeader && f.ctl.seg === 6 && JSON.stringify(f.ctl.buttons) === JSON.stringify(["Extended hours", "Fit chart", "Indicators2", "Data"]) && f.fit === false && f.ownBar === 0 && f.range === true && f.over === true
      && f.panel.x >= f.chartBox.x && f.panel.x + f.panel.w <= f.chartBox.x + f.chartBox.w + 0.5 && f.panel.y + f.panel.h <= f.chartBox.y + f.chartBox.h + 0.5);
    await rule("the card's levels are drawn on it at their prices", async () => f.state.levels >= 1 && f.scene.levels.length >= 1 && f.scene.levels.every((l) => ["call_wall", "put_wall", "max_pain", "gamma_flip"].includes(l.kind) && l.px > 0 && l.y >= f.state.layout.price.y0 && l.y <= f.state.layout.price.y1));
    await rule("the canvas fills its plot and holds the newest bars", async () => f.canvas.w > 380 && f.canvas.h > 200 && Math.abs(f.canvas.w - f.plot.w) < 1.5 && Math.abs(f.canvas.h - f.plot.h) < 1.5 && f.state.n === 300 && f.scene.i1 === 300 && f.scene.i0 === 170 && f.scene.n === 130 && f.state.view.to === 303 && f.state.view.from === 170 && !f.overflow);
    await rule("a rising candle is drawn in the up colour, a falling one in the down colour, and nothing where there is no bar", async () => closeTo(f.pixels.up, f.up) && closeTo(f.pixels.down, f.down) && f.pixels.corner[3] < 40);
    await rule("the reading is the newest bar, to the cent, with its change on the bar before", async () => {
      const i = 299, chg = DAILY.c[i] - DAILY.c[i - 1];
      const d = new Date(DAILY.t[i] * 1000), said = MON[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
      return f.read[0] === said && f.read[1] === "O" + px(DAILY.o[i]) && f.read[2] === "H" + px(DAILY.h[i]) && f.read[3] === "L" + px(DAILY.l[i]) && f.read[4] === "C" + px(DAILY.c[i]) && f.read[5].startsWith(formatFixed(chg, { dp: 2, plus: true }) + " (") && f.read[6].startsWith("Vol");
    });
    await rule("the two default lines are on the chart with their newest values", async () => {
      const b = pure.B.shown(DAILY, false), s20 = pure.K.sma(b.c, 20)[299], s50 = pure.K.sma(b.c, 50)[299];
      return f.chips.length === 2 && f.chips[0].title === "SMA 20" && f.chips[0].v === px(s20) && f.chips[1].title === "SMA 50" && f.chips[1].v === px(s50) && JSON.stringify(f.scene.overlays) === JSON.stringify(["sma:20", "sma:50"]);
    });
    await rule("the note counts the bars and says what is not known about them", async () => f.note.startsWith("300 bars") && /read \d\d:\d\d TRT/.test(f.note) && f.note.includes(DAILY.counts.noVolume + " with no volume") && f.note.endsWith("split adjustment not stated") && !/\bET\b|UTC|Eastern/.test(f.note));
    await rule("the canvas says what it shows", async () => f.label.startsWith("Price chart of AAPL, daily bars, 300 bars from ") && f.label.includes("close " + px(DAILY.c[299])));
    await rule("the description names only what the candles show", async () => typeof f.desc === "string" && f.desc.includes("Strike rail") && !/next 20 sessions|forward axis|arrow keys|Flows score|Options price a range|real-world model/.test(f.desc));

    await page.focus(".fb-canvas");
    await page.keyboard.press("ArrowLeft");
    await settle(page);
    const k1 = await facts(page);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await settle(page);
    const k2 = await facts(page);
    await rule("the arrow keys walk the bars, and each one is read out", async () => k1.state.cross === 299 && k2.state.cross === 297 && k2.read[4] === "C" + px(DAILY.c[297]) && k2.live.includes("close " + px(DAILY.c[297])) && k2.chips[0].v === px(pure.K.sma(DAILY.c, 20)[297]));
    await page.keyboard.press("+");
    await settle(page);
    const z1 = await facts(page);
    await rule("plus zooms in about the bar in hand", async () => Math.abs((z1.state.view.to - z1.state.view.from) - 133 * 0.8) < 1e-6 && z1.state.view.from > k2.state.view.from && z1.state.cross === 297);
    await page.keyboard.press("Home");
    await settle(page);
    const h1 = await facts(page);
    await page.keyboard.press("0");
    await page.keyboard.press("Escape");
    await settle(page);
    const e1 = await facts(page);
    await rule("the rail keeps its own scale when the candles move to older bars", async () => railOk(h1) && (h1.align.axis.lo !== f.align.axis.lo || h1.align.axis.hi !== f.align.axis.hi) && JSON.stringify(h1.align.rax) === JSON.stringify(f.align.rax) && JSON.stringify(h1.align.bars) === JSON.stringify(f.align.bars));
    await rule("Home goes to the first bar, zero opens the newest again and Escape lets go", async () => h1.state.cross === 0 && h1.state.view.from === 0 && e1.state.cross === null && e1.state.view.from === 170 && e1.state.view.to === 303);

    const at = { x: f.canvas.x + f.canvas.w * 0.5, y: f.canvas.y + f.canvas.h * 0.4 };
    await page.mouse.move(at.x, at.y);
    await settle(page);
    const m1 = await facts(page);
    await page.mouse.wheel(0, -200);
    await settle(page);
    const m2 = await facts(page);
    await rule("the wheel zooms about the bar under the pointer", async () => m1.state.cross !== null && m2.state.view.to - m2.state.view.from < m1.state.view.to - m1.state.view.from - 5 && m2.state.cross === m1.state.cross);
    await page.keyboard.press("0");
    await settle(page);
    const p0 = await facts(page);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 120, at.y, { steps: 4 });
    await page.mouse.up();
    await settle(page);
    const p1 = await facts(page);
    await rule("a drag to the right brings older bars into view", async () => { const per = (p0.state.layout.x1 - p0.state.layout.x0) / 133; return Math.abs(p0.state.view.from - p1.state.view.from - 120 / per) < 0.6 && Math.abs((p1.state.view.to - p1.state.view.from) - 133) < 1e-6; });
    await page.keyboard.press("0");
    await settle(page);
    const c0 = await facts(page);
    const pane = c0.state.layout.price, dom0 = c0.scene.dom, ySpot = c0.canvas.y + pane.y0 + ((dom0[1] - SPOT) / (dom0[1] - dom0[0])) * (pane.y1 - pane.y0);
    await page.mouse.move(at.x, ySpot);
    await settle(page);
    const c1 = await facts(page);
    await rule("the crosshair reaches the rail: a line at the same price on the rail's own scale, with the price on its axis", async () => {
      const v = c1.scene.dom[1] - ((ySpot - c1.canvas.y - pane.y0) / (pane.y1 - pane.y0)) * (c1.scene.dom[1] - c1.scene.dom[0]), fit = fitOf(c1.align.rax);
      return !!fit && !!c1.align.xtag && !c1.align.xtag.hidden && Math.abs(Number(c1.align.xtag.text.replace(/[^0-9.\-]/g, "")) - v) <= 0.0051 && !c1.align.crossH.hidden && Math.abs(c1.align.crossH.y - fit(v)) < 0.6 && Math.abs(c1.align.xtag.y - fit(v)) < 0.6;
    });
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y + 30, { steps: 3 });
    await page.mouse.move(at.x, at.y + 60, { steps: 3 });
    await page.mouse.up();
    await settle(page);
    const dv1 = await facts(page);
    await rule("a drag up or down moves the price scale with the pointer, the rail stays where it was, and Fit chart appears", async () => {
      const k = (dom0[1] - dom0[0]) / (pane.y1 - pane.y0), yd = dv1.state.ydom;
      return !!yd && Math.abs(yd[0] - (dom0[0] + 60 * k)) < 0.02 * (dom0[1] - dom0[0]) && Math.abs((yd[1] - yd[0]) - (dom0[1] - dom0[0])) < 1e-6 * (dom0[1] - dom0[0]) && dv1.fit === true && JSON.stringify(dv1.align.rax) === JSON.stringify(c0.align.rax);
    });
    const ax = { x: dv1.canvas.x + dv1.state.layout.x1 + 20, y: dv1.canvas.y + pane.y0 + 0.5 * (pane.y1 - pane.y0) };
    await page.mouse.move(ax.x, ax.y);
    await page.mouse.down();
    await page.mouse.move(ax.x, ax.y - 40, { steps: 3 });
    await page.mouse.move(ax.x, ax.y - 80, { steps: 3 });
    await page.mouse.up();
    await settle(page);
    const dv2 = await facts(page);
    await rule("a drag on the price scale stretches it about its middle", async () => { const a = dv1.state.ydom, b = dv2.state.ydom; return !!a && !!b && Math.abs((b[1] - b[0]) / (a[1] - a[0]) - Math.exp(-80 * 0.006)) < 0.01 && Math.abs((b[0] + b[1]) / 2 - (a[0] + a[1]) / 2) < 1e-6 * (a[1] - a[0]); });
    await page.mouse.dblclick(at.x, at.y);
    await settle(page);
    const dv3 = await facts(page);
    await rule("a double click fits the chart again and puts Fit chart away", async () => dv3.state.ydom === null && dv3.fit === false && dv3.state.view.from === 170 && dv3.state.view.to === 303);

    await size(page, "15m");
    await drawn(page);
    await settle(page);
    const i1 = await facts(page);
    await rule("another size is one more read, and regular hours alone are drawn until asked", async () => JSON.stringify(w.asked.bars) === JSON.stringify(["?t=AAPL&tf=1d", "?t=AAPL&tf=15m"]) && i1.state.tf === "15m" && i1.state.n === 78 && i1.ext.hidden === false && i1.ext.pressed === "false" && i1.note.includes("114 outside regular hours hidden") && i1.scene.ext === 0 && i1.scene.sessions === 2 && /TRT$/.test(i1.read[0]) && i1.cookie === "15m|0|sma:20,sma:50");
    await page.click(".fb-ext");
    await settle(page);
    const i2 = await facts(page);
    await rule("extended hours brings the other bars in, shaded, with no second read", async () => i2.state.n === 192 && i2.ext.pressed === "true" && i2.scene.ext >= 3 && !i2.note.includes("hidden") && w.asked.bars.length === 2 && i2.cookie === "15m|1|sma:20,sma:50" && i2.scene.xTicks.some((t) => /^Aug \d+$/.test(t)));

    await page.click('#ftGBarsCtl button:has-text("Indicators")');
    await settle(page);
    const d0 = await facts(page);
    await page.click('.fb-dlg[open] button[aria-label="Add Relative strength index"]');
    await page.click('.fb-dlg[open] button[aria-label="Add Volume-weighted average price"]');
    await settle(page);
    const d1 = await facts(page);
    await rule("the indicators dialog opens in the middle of the screen with what is on the chart", async () => !!d0.dialog && d0.dialog.title === "Indicators" && d0.dialog.centred && d0.dialog.inside && JSON.stringify(d0.dialog.inputs) === JSON.stringify(["20", "50"]) && d0.dialog.rows === 2 + 9);
    await rule("adding one draws it at once: a pane of its own for the oscillator, a line for the session average", async () => d1.chips.length === 4 && d1.chips[2].title === "RSI 14" && d1.chips[3].title === "VWAP" && JSON.stringify(d1.scene.panes) === JSON.stringify([{ key: "rsi:14", band: [30, 70] }]) && d1.scene.overlays.includes("vwap") && d1.cookie === "15m|1|sma:20,sma:50,rsi:14,vwap");
    await page.fill(".fb-dlg[open] .fb-row[data-k='0'] input", "10");
    await page.dispatchEvent(".fb-dlg[open] .fb-row[data-k='0'] input", "change");
    await settle(page);
    const d2 = await facts(page);
    await rule("a number changed in the dialog changes the line, and the same line cannot be added twice", async () => {
      if (!(d2.chips[0].title === "SMA 10" && d2.cookie.startsWith("15m|1|sma:10,sma:50") && d2.dialog.inputs[0] === "10")) return false;
      await page.fill(".fb-dlg[open] .fb-row[data-k='0'] input", "50");
      await page.dispatchEvent(".fb-dlg[open] .fb-row[data-k='0'] input", "change");
      await settle(page);
      const d3 = await facts(page);
      return d3.chips[0].title === "SMA 10" && d3.chips.length === 4;
    });
    await page.click('.fb-dlg[open] .fb-dlg-h button');
    await page.click('.fb-chip[data-k="sma:50"] .fb-x');
    await settle(page);
    const d4 = await facts(page);
    await rule("the cross on a chip takes that line off", async () => d4.dialog === null && d4.chips.length === 3 && !d4.chips.some((c) => c.title === "SMA 50") && d4.cookie === "15m|1|sma:10,rsi:14,vwap");
    await page.click('#ftGBarsCtl button:has-text("Data")');
    await settle(page);
    const t1 = await facts(page);
    await page.click('.fb-dlg[open] .fb-dlg-h button');
    await rule("the table gives the bars in view as text, newest first, in TRT", async () => !!t1.dialog && t1.dialog.title === "AAPL, 15 minute bars" && t1.dialog.trs === Math.min(200, Math.ceil(Math.min(192, t1.state.view.to)) - Math.floor(t1.state.view.from)) && /TRT$/.test(t1.dialog.first) && t1.dialog.inside);

    await size(page, "1D");
    await drawn(page);
    await settle(page);
    const v1 = await facts(page);
    await rule("back on daily bars the session average says it is for intraday sizes, and nothing is read again within a minute", async () => v1.state.tf === "1d" && v1.ext.hidden === true && v1.chips.find((c) => c.title === "VWAP").off && v1.chips.find((c) => c.title === "VWAP").v === "intraday only" && !v1.scene.overlays.includes("vwap") && w.asked.bars.length === 2);

    await size(page, "1W");
    await drawn(page);
    const s1 = await facts(page);
    await rule("a refused read says why and offers to try again", async () => !!s1.why && s1.why.text === "Too many market data reads in the last minute. Try again shortly." && s1.why.word === "Unavailable" && s1.why.retry && s1.hiddenCanvas === true && s1.read.length === 0);
    if (s1.why && s1.why.retry) await page.click(".fb-state button.ft-gbtn");
    await page.waitForSelector(".fb-state button.ft-gbtn");
    await settle(page);
    await rule("a refused read tried again and refused again keeps the focus on Retry", async () => page.evaluate(() => { const a = document.activeElement; return !!a && a.matches(".fb-state button.ft-gbtn"); }));
    await page.click(".fb-state button.ft-gbtn");
    await drawn(page);
    await settle(page);
    const s2 = await facts(page);
    await rule("trying again reads once more and draws", async () => s2.why === null && s2.state.n === 120 && s2.state.tf === "1w" && w.asked.bars.filter((q) => q.endsWith("tf=1w")).length === 3);
    await rule("a retry that works leaves the keyboard focus on the chart, not on the page", async () => page.evaluate(() => { const a = document.activeElement; return !!a && a.matches(".fb-canvas"); }));
    await size(page, "4h");
    await drawn(page);
    const s3 = await facts(page);
    await rule("a chart that is switched off says so and offers nothing to press", async () => !!s3.why && s3.why.text === "The price chart is off." && s3.why.word === "Unavailable" && s3.why.retry === false);
    await size(page, "1h");
    await drawn(page);
    const s4 = await facts(page);
    await rule("a name with no bars at a size says so in the feed's reason", async () => !!s4.why && s4.why.text === BARS_WHY.empty && s4.note === "");
    await size(page, "5m");
    await drawn(page);
    const s5 = await facts(page);
    await rule("bars that are all outside regular hours are drawn while extended hours is on", async () => s5.why === null && s5.state.n === EARLY.n && s5.ext.pressed === "true");
    await page.click(".fb-ext");
    await settle(page);
    const s6 = await facts(page);
    await rule("and with it off the chart says where they went", async () => !!s6.why && s6.why.text.startsWith("Every bar the feed returned is outside regular hours") && s6.ext.hidden === false);
    await rule("the page raised no error", async () => w.errors.length === 0);
  } finally { await w.close(); }
  return Object.assign(bad, { rules });
}

const passed = await battery();
eq([...passed], [], "the chart on the real ticker page passes every rule");
checks += passed.rules - 1;

{
  ok(!/ftGBarsCtl|ftg-cdl|data-defer="bars"|flows-bars/.test(OFF) && OFF === String(FLOWS_PAGES.tickerPage({ username: "u", bars: false })), "with the switch closed the page carries no panel, no declaration and no file of the chart");
  const w = await world({ html: OFF });
  const f = await facts(w.page);
  ok(!f.tabs.some((t) => t.id === "ftTabBars") && f.view !== "bars" && w.asked.files.length === 0 && w.asked.bars.length === 0, "and its script offers no Chart tab and opens on the chart it always had");
  await w.close();
}
{
  const w = await world({ query: "&chart=price" });
  await settle(w.page);
  await w.page.waitForTimeout(400);
  const f = await facts(w.page);
  ok(f.view === "bars" && f.tabs[0].id === "ftTabBars" && f.tabs[0].on && !f.tabs.some((t) => t.id === "ftTabPrice") && f.panelHidden === false, "AN OLD LINK THAT ASKED FOR THE MONTH-AHEAD CHART opens the price chart, since that view is gone");
  await w.close();
}
{
  const w = await world({ viewport: { width: 390, height: 844 }, touch: true, cookie: "15m|1|ema:20,rsi:14" });
  await tab(w.page);
  await drawn(w.page);
  await settle(w.page);
  const f = await facts(w.page);
  ok(f.state.tf === "15m" && f.state.n === 192 && JSON.stringify(f.chips.map((c) => c.title)) === JSON.stringify(["EMA 20", "RSI 14"]) && JSON.stringify(w.asked.bars) === JSON.stringify(["?t=AAPL&tf=15m"]), "A PHONE opens on what the reader kept: the size, extended hours and the two indicators");
  ok(!f.overflow && f.canvas.w > 300 && f.canvas.w <= 390 && f.canvas.h >= 260 && f.wide.length === 3 && f.wide.every((d) => d === "none") && f.chips.every((c) => c.x.w >= 44 && c.x.h >= 44) && f.cards !== "none", "nothing runs off the side, the open, high and low step aside, a chip's cross is a thumb wide and the cards stay below");
  const box = f.canvas;
  await w.page.touchscreen.tap(box.x + box.w * 0.4, box.y + box.h * 0.5);
  await settle(w.page);
  const t = await facts(w.page);
  ok(t.state.cross !== null && t.read[0].endsWith("TRT"), "a tap reads the bar under the finger");
  await w.close();
}
{
  const w = await world({ cookie: "15m|0|sma:20" });
  await tab(w.page);
  await drawn(w.page);
  await settle(w.page);
  w.failNext15(true);
  await w.page.clock.runFor(200000);
  await w.page.waitForFunction(() => /Last read failed/.test((document.querySelector(".fb-note") || {}).textContent || ""), null, { timeout: 15000 });
  const f = await facts(w.page);
  ok(w.asked.bars.length === 2 && f.state.n === 78 && f.why === null && f.note.startsWith("Last read failed: The feed's answer could not be used.") && f.hiddenCanvas === false, "A REFRESH THAT FAILS keeps the chart it had and says the last read failed");
  await w.close();
}

const knobAt = async (mutate = {}) => {
  const html = FLOWS_PAGES.designShell(String(FLOWS_PAGES.tickerPage({ username: "u", bars: true, scenes: true, research: true, design: true })), true);
  const w = await world({ html, mutate, viewport: { width: 1600, height: 1000 } });
  await settle(w.page);
  await w.page.click("#ftTabSurface");
  await settle(w.page);
  await w.page.setViewportSize({ width: 2560, height: 1440 });
  await w.page.waitForTimeout(700);
  const k = await w.page.evaluate(() => { const knob = document.querySelector("#ftGTabs .ui-seg-knob"), on = document.querySelector('#ftGTabs button[aria-selected="true"]'); if (!knob || !on) return null; const a = knob.getBoundingClientRect(), b = on.getBoundingClientRect(); return { text: on.textContent, hidden: on.hidden || b.width === 0, dx: Math.abs(a.left - b.left), dw: Math.abs(a.width - b.width) }; });
  await w.close();
  return !!k && !k.hidden && k.text === "Price" && k.dx < 1.5 && k.dw < 1.5;
};
ok(await knobAt(), "THE TAB KNOB follows the view: Surface chosen and then folded into the wide pair leaves the knob on Price, the tab now shown");
ok(!(await knobAt({ [TICKER_JS]: [["      if (want >= 0 && typeof SURF.tabs.pick === \"function\" && SURF.tabs.index() !== want) SURF.tabs.pick(want);\n", ""]] })), "and a build that leaves the knob on the hidden tab fails it");

const LIVE_JS = "/assets/js/flows-ticker-live.js", LUX_NAME_CSS = "/assets/css/flows-lux-name.css";
const openMarket = async (mutate = {}) => {
  const html = FLOWS_PAGES.designShell(String(FLOWS_PAGES.tickerPage({ username: "u", bars: true, scenes: true, research: true, design: true })), true), bad = [];
  const spot = "BARS.api = window.FlowsUI.bars.mount(host, {", shown = { ...mutate, [TICKER_JS]: [[spot, "window.__glance = () => GLANCE.mount; " + spot]] };
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]]) {
    const w = await world({ html, mutate: shown, viewport: { width, height }, touch: width < 600 });
    try {
      await drawn(w.page);
      await w.page.evaluate(async () => {
        const U = window.FlowsUI;
        window.FlowsUI = Object.freeze({ ...U, freshFrom: null, freshness: Object.freeze({ ...U.freshness, market: () => ({ open: true }) }), rt: Object.freeze({ ...U.rt, on: () => () => {}, fresh: () => ({ state: "live", session: null }), quote: () => ({ price: 151.5, prevClose: 150, tapeTime: new Date().toISOString() }), gex: () => ({ gOi: -12.3e6, at: Date.now(), lagS: 1 }), alerts: () => null, prints: () => null }) });
        await window.FlowsUI.defer("live");
        const strip = document.querySelector(".ln-strikes"), frames = (n) => new Promise((done) => { const go = (k) => (k ? requestAnimationFrame(() => go(k - 1)) : done()); go(n); }), tall = strip ? strip.clientHeight : 0;
        if (strip) { strip.style.display = "none"; await frames(3); strip.replaceChildren(); }
        window.FlowsUI.tickerLive.start({ t: "AAPL", LIVE: {}, glance: window.__glance, take: () => {}, quote: () => null });
        if (strip) { await frames(3); strip.style.display = ""; strip.style.height = tall + 2 + "px"; }
      });
      await w.page.waitForFunction(() => { const n = document.querySelector(".ftg-gx"); return n && n.getClientRects().length > 0 && Number(getComputedStyle(n).opacity) > 0; }, null, { timeout: Object.keys(mutate).length ? 9000 : 45000 }).catch(() => {});
      await w.page.waitForTimeout(500);
      await settle(w.page);
      const r = await w.page.evaluate(() => {
        const box = (e) => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return { t: e.textContent, l: b.left, r: b.right, y0: b.top, y1: b.bottom }; };
        const seen = (e) => !!e && e.getClientRects().length > 0 && Number(getComputedStyle(e).opacity) > 0, panel = document.querySelector(".ft-gchart").getBoundingClientRect();
        const note = document.querySelector(".ftg-gx"), n = seen(note) ? box(note) : null, all = [...document.querySelectorAll(".ftg-rh, .ftg-railbox svg text, .fb-read > *, .fb-chip, .ftg-xchip")].filter(seen).map(box);
        return { n, last: seen(document.querySelector(".ftg-live")), words: all.length, hit: n ? all.filter((o) => o.l < n.r && o.r > n.l && o.y0 < n.y1 - 2 && o.y1 > n.y0 + 2).map((o) => o.t) : null, within: !!n && n.l >= panel.left && n.r <= panel.right };
      });
      if (!r.n || !/now \u2212\$12\.3M/.test(r.n.t) || r.last || r.hit.length || !r.within || r.words < 5 || w.errors.length) bad.push(width + ": " + JSON.stringify([r, w.errors[0]]));
    } finally { await w.close(); }
  }
  return bad;
};
eq(await openMarket(), [], "AN OPEN MARKET WRITES NOTHING OVER THE CHART'S OTHER WORDS: the dealers' gamma of the moment stands by its own column and the last price is left to the header, on a desk, a tablet and two phones");
for (const [name, mutate] of [
  ["the last price printed over the headings", { [LIVE_JS]: [["if (a.hidden !== (!lv || within)) a.hidden = !lv || within;", "if (a.hidden !== !lv) a.hidden = !lv;"]] }],
  ["a strip drawn after the reading that never says so", { "/assets/js/flows-lux-name.js": [["      if (then) then();\n", ""]] }],
  ["the gamma of the moment left in the headings' row", { [LUX_NAME_CSS]: [[".is-cdl .ftg-gx { position: absolute; font: var(--lx-f-micro);", ".is-cdl .ftg-gx { font: var(--lx-f-micro);"]] }],
]) { ok((await openMarket(mutate)).length > 0, `PLANTED WRONG BUILD FAILS: ${name}`); planted++; }

const PLANTS = [
  ["the Price tab left out of the switch", { [TICKER_JS]: [['const views = bars ? [{ key: "bars", tab: "ftTabBars", panel: "ftGlanceChart", label: "Price" }] :', "const views = false ? [] :"]] }],
  ["the month-ahead tab kept beside the chart", { [TICKER_JS]: [['const views = bars ? [{ key: "bars", tab: "ftTabBars", panel: "ftGlanceChart", label: "Price" }] : [', 'const views = bars ? [{ key: "bars", tab: "ftTabBars", panel: "ftGlanceChart", label: "Price" }, { key: "price", tab: "ftTabPrice", panel: "ftGlanceChart", label: "Month ahead" }] : [']] }],
  ["the rail laid out without the candles' box", { [GLANCE_JS]: [["st.cdl.on ? { cdl: true, axis: st.cdl.axis } :", "st.cdl.on ? { cdl: true, axis: null } :"]] }],
  ["the candles laid over the rail", { [GLANCE_JS]: [["cdl, cw: rail ? XR + LW : W,", "cdl, cw: W,"]] }],
  ["the rail moving with the candles again", { [GLANCE_JS]: [
    ["    if (x.cdl) { const rd = railDomain(", "    if (x.cdl && x.axis && num(x.axis.lo) !== null) { y0 = x.axis.lo; y1 = x.axis.hi; } else if (x.cdl) { const rd = railDomain("],
    ["? { top: a.top, bottom: a.bottom, foot: num(a.foot), footH: num(a.footH), frame: num(a.frame) } : null;", "? { lo: a.lo, hi: a.hi, top: a.top, bottom: a.bottom, foot: num(a.foot), footH: num(a.footH), frame: num(a.frame) } : null;"],
    ['const k = ["top", "bottom", "foot", "footH", "frame"];', 'const k = ["lo", "hi", "top", "bottom", "foot", "footH", "frame"];']] }],
  ["the rail's own scale left unlabelled", { [GLANCE_JS]: [['s("text", { x: R.ra + 6, y: y(v) + 3.5, class: "ftg-tx ftg-rax", text: F.px(v, dp) }, svg);', "void v;"]] }],
  ["the rail ending above the time axis", { [GLANCE_JS]: [["const plotB = ax ? (num(ax.foot) !== null && ax.foot > ax.top ? ax.foot : ax.bottom) :", "const plotB = ax ? ax.bottom :"]] }],
  ["the crosshair not handed to the rail", { [TICKER_JS]: [[', onCross: (px) => { if (GLANCE.mount === glance && typeof glance.cross === "function") glance.cross(px); } });', " });"]] }],
  ["a vertical drag that leaves the price scale alone", { [BARS_JS]: [["if (drag.mouse && drag.dom && (drag.vert || Math.abs(dy) > 12)) {", "if (false) {"]] }],
  ["the price scale not stretched from its axis", { [BARS_JS]: [["if (drag.moved && drag.axis && drag.dom) {", "if (false) {"]] }],
  ["a double click that keeps the dragged scale", { [BARS_JS]: [["const fitted = () => { if (S.b) { S.home = true; S.ydom = null; S.view", "const fitted = () => { if (S.b) { S.home = true; S.view"]] }],
  ["Fit chart never offered", { [BARS_JS]: [["if (fitBtn.hidden === away) fitBtn.hidden = !away;", "void away;"]] }],
  ["the old price line still drawn under the candles", { [GLANCE_JS]: [["const pts = L.cdl ? [] : m.hist.map(", "const pts = m.hist.map("]] }],
  ["no way left to choose the expiry", { [GLANCE_JS]: [["      if (!c || !(c.L.stack || c.L.cdl) || !st.m.xp.rows.length) return;", "      if (!c || !c.L.stack || !st.m.xp.rows.length) return;"]] }],
  ["the old chart left as the opening view", { [TICKER_JS]: [['    if (opening && $("ftBars") && SURF.view === "price" && !/^(response|surface)$/.test(new URLSearchParams(location.search).get("chart") || "")) setView("bars");\n', ""]] }],
  ["the reading rail hidden under the chart", { [TICKER_JS]: [['STATE.glance && (view === "price" || view === "bars" || ', 'STATE.glance && (view === "price" || ']] }],
  ["the chart's controls kept out of the panel's header", { [TICKER_JS]: [['bar: $("ftGBarsCtl"), levels, top: 26,', "levels, top: 26,"]] }],
  ["the card's levels not handed to the chart", { [TICKER_JS]: [['bar: $("ftGBarsCtl"), levels, top: 26,', 'bar: $("ftGBarsCtl"), levels: [], top: 26,']] }],
  ["the chart given the whole row", { [TICKER_CSS]: [['.ft-gmain:is([data-view="surface"], [data-view="response"]) > .ft-rail { display: none; }', '.ft-gmain:is([data-view="surface"], [data-view="response"], [data-view="bars"]) > .ft-rail { display: none; }']] }],
  ["the sheet never loaded", { [BARS_JS]: [["    document.head.append(Object.assign(document.createElement(\"link\"), { rel: \"stylesheet\", href, onload: done, onerror: done }));", "    done();"]] }],
  ["rising and falling colours swapped", { [BARS_JS]: [["const color = c.up ? C.up : C.down, x = Math.round(c.x) + 0.5;", "const color = c.up ? C.down : C.up, x = Math.round(c.x) + 0.5;"]] }],
  ["the reading stuck on the newest bar", { [BARS_JS]: [["      readout(shownAt, at);", "      readout(b.n - 1, null);"]] }],
  ["a keyboard move not read out", { [BARS_JS]: [["      if (keyed) UI.announce(said(j));\n", ""]] }],
  ["a drag that pans the wrong way", { [BARS_JS]: [["S.view = pan(drag.view, -dx / ((S.L.x1 - S.L.x0) / (drag.view.to - drag.view.from)));", "S.view = pan(drag.view, dx / ((S.L.x1 - S.L.x0) / (drag.view.to - drag.view.from)));"]] }],
  ["extended hours pressed and nothing redrawn", { [BARS_JS]: [["writePref(S); if (S.raw) rebuild(true); } }, \"Extended hours\");", "writePref(S); } }, \"Extended hours\");"]] }],
  ["what the reader chose never kept", { [BARS_JS]: [["    try { document.cookie = \"fx_bars=\" + encodeURIComponent(prefText(S.tf, S.ext, S.list, IND.encode, S.pick)) + \"; Path=/flows; Max-Age=31536000; SameSite=Lax\"; } catch (e) { void e; }", "    void S;"]] }],
  ["a failed read called Not on card", { [UI_JS]: [['unavailable: { g: "unavailable", word: "Unavailable" },', 'unavailable: { g: "unavailable", word: "Not on card" },']] }],
  ["the month-ahead description under the candles", { [GLANCE_JS]: [['(m.cdl ? out.slice(4, -2) : out).join(" ")', 'out.join(" ")']] }],
  ["a retry that loses the keyboard focus", { [BARS_JS]: [["      if (had) (stateEl.querySelector(\"button.ft-gbtn\") || stateEl.querySelector(\"button\")).focus();\n", ""]] }],
  ["a retry that works drops the focus to the page", { [BARS_JS]: [["; if (had) canvas.focus(); }", "; }"]] }],
  ["a refused read drawn as an empty chart with no reason", { [BARS_JS]: [["      showState(\"unavailable\", why, status !== 404);\n", ""]] }],
  ["every size read again on every visit", { [BARS_JS]: [["      if (hit && Date.now() - hit.at < 60000) { S.failed = null; take(hit.p, false); return; }\n", ""]] }],
  ["the same line allowed twice", { [BARS_JS]: [["if (S.list.some((x, q) => q !== k && IND.keyOf(x) === IND.keyOf(cand))) { e.target.value = String(it.params[j]); return; }", "if (false) return;"]] }],
  ["a bar with no volume counted nowhere", { [BARS_JS]: [["      if (p.counts && p.counts.noVolume) bits.push(p.counts.noVolume + \" with no volume\");\n", ""]] }],
];
const only = process.env.BARS_PLANT ? new RegExp(process.env.BARS_PLANT) : null;
for (const [name, mutate] of PLANTS) {
  if (only && !only.test(name)) continue;
  let failed;
  try { failed = await battery(mutate); } catch (e) { failed = ["crashed: " + String(e.message).slice(0, 120)]; }
  assert.ok(failed.length > 0, `PLANTED WRONG BUILD FAILS: ${name} (nothing was reported)`);
  if (process.env.BARS_SHOW) console.log("  " + name + " -> " + failed[0]);
  planted++;
}

await browser.close();
console.log(`✓ flows-bars-render: ${checks} assertions, ${planted} planted wrong builds each failed`);
