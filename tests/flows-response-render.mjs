import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { load } from "../shared/flows-research-model.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const EMIT = nightlyEmit();
const card = JSON.parse(fs.readFileSync(path.join(EMIT, "-card-AAPL.json"), "utf8"));
const NOW = Date.parse("2026-08-24T22:00:00Z");
const AS_OF = Date.parse("2026-08-24T18:30:00Z");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const SHEET = "/assets/css/flows-ticker-response.css";
const SCRIPT = "/assets/js/flows-ticker-response.js";
const MIN = 60000;
const iso = (ms) => new Date(ms).toISOString().replace(".000Z", "Z");

function recording(spot0) {
  let seed = 0x5eed2026;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const bell = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) / Math.sqrt(0.5); };
  const bars = [];
  let px = spot0 * 0.994;
  for (let i = 180; i >= 0; i--) {
    px *= Math.exp(0.00045 * bell() + 0.00003);
    bars.push({ time: iso(AS_OF - i * MIN), close: Math.round(px * 100) / 100, volume: Math.round(180000 + 90000 * rnd()) });
  }
  const spot = bars[bars.length - 1].close;
  const step = spot > 10000 ? 250 : spot > 2000 ? 100 : spot > 400 ? 10 : spot > 150 ? 5 : 2.5;
  const strikes = [];
  for (let k = Math.ceil(spot * 0.9 / step) * step; k <= spot * 1.1; k += step) strikes.push(Math.round(k * 1000) / 1000);
  const contracts = [], trades = [];
  const occ = (day, type, strike) => "AAPL" + day.slice(2).replace(/-/g, "") + (type === "call" ? "C" : "P") + String(Math.round(strike * 1000)).padStart(8, "0");
  let id = 1;
  for (const [e, day] of ["2026-08-28", "2026-09-04", "2026-09-18"].entries()) {
    const expiresAt = Date.parse(day + "T20:00:00Z"), years = (expiresAt - AS_OF) / (365 * 86400000);
    for (const strike of strikes) for (const type of ["call", "put"]) {
      const k = Math.log(strike / spot), iv = Math.max(0.12, 0.34 - 0.02 * e - 0.3 * k + 0.9 * k * k);
      const near = Math.exp(-(k * k) / (2 * 0.05 * 0.05));
      const openInterest = Math.round((2000 + 24000 * near) * (type === "call" ? (k > 0 ? 1.5 : 0.6) : (k < 0 ? 1.6 : 0.5)) * (0.7 + 0.6 * rnd()));
      const symbol = occ(day, type, strike);
      contracts.push({ id: symbol, strike, expiresAt: iso(expiresAt), type, iv: Math.round(iv * 10000) / 10000, openInterest, multiplier: 100, quoteAt: iso(AS_OF - 2 * MIN), openInterestAsOf: iso(AS_OF - 26 * 60 * MIN) });
      if (Math.abs(k) < 0.06) {
        const value = Math.max(0.2, spot * 0.4 * iv * Math.sqrt(years) + Math.max(0, type === "call" ? spot - strike : strike - spot));
        for (let j = 0; j < 3; j++) {
          const at = AS_OF - Math.floor(rnd() * 110 + 1) * MIN;
          const bid = Math.round(value * 0.985 * 100) / 100, ask = Math.max(bid + 0.02, Math.round(value * 1.015 * 100) / 100);
          trades.push({ id: "S" + String(id++).padStart(5, "0"), option_symbol: symbol, executed_at: iso(at), received_at: iso(at + 1000), price: rnd() < 0.6 ? ask : bid, size: 5 + Math.floor(rnd() * 90), nbbo_bid: bid, nbbo_ask: ask });
        }
      }
    }
  }
  return {
    schemaVersion: 1, source: "Synthetic sample for the render test", symbol: "AAPL", asOf: iso(AS_OF), sessionEndsAt: "2026-08-24T20:00:00Z", captureMode: "point-in-time", capturedAt: iso(AS_OF),
    bars, contracts, trades, quoteMode: "vendor-at-trade", coverage: { chainComplete: true, printsComplete: true, scope: "Synthetic sample" },
  };
}
const SAMPLE = recording(212.4);
const SAMPLE_BIG = recording(21812.4);
const upload = (rec) => ({ name: "sample.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(rec)) });

{
  const real = Date.now;
  Date.now = () => NOW;
  try {
    for (const rec of [SAMPLE, SAMPLE_BIG]) {
      const model = load(rec, { symbol: "AAPL" });
      ok(model.meta.modelReady === true && model.meta.withheld === "", "THE SAMPLE is a recording the model accepts in full: " + (model.meta.withheld || "ready"));
      ok(model.evaluate({ minutes: 30 }).rows.length > 5, "and one it can evaluate");
      ok(/ · TRT$/.test(model.meta.sessionLabel) && / TRT$/.test(model.meta.asOfLabel), "the model's own labels say TRT");
    }
  } finally { Date.now = real; }
}

const browser = await chromium.launch();
const PLAIN = String(FLOWS_PAGES.tickerPage({ username: "u", research: true }));
const DESIGNED = FLOWS_PAGES.designShell(PLAIN, true);
const SHEET_HREF = (/data-css="([^"]*flows-ticker-response\.css[^"]*)"/.exec(PLAIN) || [])[1];
const LINKED = PLAIN.replace("</head>", () => `<link rel="stylesheet" href="${SHEET_HREF}"></head>`);

async function world({ html = PLAIN, mutate = {}, sheet = "ok", gated = false, viewport = { width: 1280, height: 800 }, motion = "reduce", keys = {}, first = card } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: motion });
  const page = await ctx.newPage();
  const errors = [];
  const asked = { sheet: 0, served: 0, now: 0 };
  let open = () => {};
  const gate = gated ? new Promise((done) => { open = done; }) : Promise.resolve();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text().slice(0, 200)); });
  const api = {
    card: first, summary: { status: "pending" }, "card-x": { status: "pending" }, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: NOW, phase: { phase: "closed", session: card.sessionDate, trading: false, endsAt: null }, keys },
  };
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (u.pathname === SHEET) {
        asked.sheet++;
        await gate;
        asked.served++;
        if (sheet === "missing") return route.fulfill({ status: 404, body: "" });
      }
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: mutate[u.pathname](fs.readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length);
      if (key === "now") asked.now++;
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(api[key] === undefined ? { status: "pending" } : api[key]) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: typeof mutate.html === "function" ? mutate.html(html) : html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/ticker/?t=AAPL&chart=response", { waitUntil: "load" });
  return { page, asked, api, errors, open: () => open(), close: () => { open(); return ctx.close(); } };
}

const facts = (page) => page.evaluate(() => {
  const host = document.getElementById("ftGResponse");
  const svg = host.querySelector(".ft-r-plot svg");
  const rgba = (text) => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = "#000"; c.fillStyle = text; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const token = (name) => { const i = document.createElement("i"); i.style.color = "var(" + name + ")"; host.append(i); const v = getComputedStyle(i).color; i.remove(); return rgba(v).join(","); };
  const lum = ([r, g, b]) => { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const out = {
    links: document.querySelectorAll('link[rel="stylesheet"][href*="flows-ticker-response.css"]').length,
    busy: host.getAttribute("aria-busy"),
    display: getComputedStyle(host).display,
    hasRow: !!host.querySelector(".ft-r-source-row"), unstyled: host.querySelector(".ft-r-unstyled") ? host.querySelector(".ft-r-unstyled").textContent : null,
    emptyMin: host.querySelector(".ft-r-empty") ? getComputedStyle(host.querySelector(".ft-r-empty")).minHeight : null,
    source: host.querySelector(".ft-r-source") ? host.querySelector(".ft-r-source").textContent : null,
    stage: host.querySelector(".ft-r-stage") ? !host.querySelector(".ft-r-stage").hidden : false,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
  if (svg && out.stage) {
    const width = svg.viewBox.baseVal.width;
    const texts = [...svg.querySelectorAll("text")].map((t) => { const b = t.getBBox(); return { text: t.textContent, left: b.x, right: b.x + b.width, size: getComputedStyle(t).fontSize, fill: rgba(getComputedStyle(t).fill) }; });
    const history = svg.querySelector(".ft-r-history"), hs = getComputedStyle(history);
    const ground = rgba(getComputedStyle(svg).backgroundColor);
    out.svg = {
      width, texts, clipped: texts.filter((t) => t.left < -0.5 || t.right > width + 0.5).map((t) => t.text),
      historyFill: hs.fill, historyStroke: rgba(hs.stroke).join(","), accent: token("--accent-ink"),
      traces: [...svg.querySelectorAll(".ft-r-trace")].map((p) => [p.dataset.series, rgba(getComputedStyle(p).stroke).join(","), getComputedStyle(p).fill]),
      tones: { up: token("--up-mark"), down: token("--down-mark"), vol: token("--warn") },
      textContrast: Math.min(...texts.map((t) => ratio(t.fill, ground))), ground: ground.join(","),
      prices: texts.map((t) => t.text).filter((t) => /^\d+\.\d{2}$/.test(t)),
    };
    out.columns = getComputedStyle(host.querySelector(".ft-r-grid-wrap")).gridTemplateColumns.split(" ").length;
    out.spot = host.querySelector(".ft-r-spot").textContent;
    out.pressed = [...host.querySelectorAll(".ft-r-legend button")].map((b) => b.getAttribute("aria-pressed"));
  }
  return out;
});

const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const mounted = (page) => page.waitForFunction(() => { const h = document.getElementById("ftGResponse"); return h && (h.querySelector(".ft-r-source-row") || h.querySelector(".ft-r-unstyled")); }, null, { timeout: 20000 });
const staged = (page) => page.waitForFunction(() => { const s = document.querySelector("#ftGResponse .ft-r-stage"); return s && !s.hidden && document.querySelector("#ftGResponse .ft-r-history"); }, null, { timeout: 8000 });
const NONE = { texts: [], traces: [], clipped: ["no drawing"], prices: [], tones: {}, textContrast: 0 };

const WALLS = (() => {
  const next = structuredClone(card), lv = next.panels.levels;
  Object.assign(lv.book, { callWall: 262, putWall: 246 });
  for (const l of lv.levels) { if (l.kind === "call_wall") l.px = 262; if (l.kind === "put_wall") l.px = 246; }
  return next;
})();
const MOVED = (() => {
  const next = structuredClone(WALLS), z = next.panels.levels.zeroGamma, c = next.panels.context.candles;
  z.px = 256.5;
  z.profile.g = z.profile.g.map((g) => g * 1.5);
  const row = [...c[c.length - 1]], at = (next.panels.context.candleKeys || ["date"]).indexOf("date");
  row[at] = "2026-08-25";
  c.push(row);
  return next;
})();
const BARE = (() => { const next = structuredClone(card); delete next.panels.levels.zeroGamma; return next; })();
const COLUMN = (name) => card.panels.context.candleKeys.indexOf(name);
const VOLUME = (() => { const next = structuredClone(card), c = next.panels.context.candles; c[c.length - 1][COLUMN("volume")] += 100; return next; })();
const EARLY = (() => { const next = structuredClone(card), c = next.panels.context.candles, row = c[c.length - 5]; row[COLUMN("close")] *= 2; row[COLUMN("volume")] /= 2; return next; })();
const FAR = (() => { const next = structuredClone(card), z = next.panels.levels.zeroGamma, spot = next.panels.levels.spot; z.profile.g = z.profile.g.map((g, i) => (Math.abs(z.profile.x[i] / spot - 1) > 0.05 ? g * 1.3 : g)); return next; })();
const NOCLOSES = (() => { const next = structuredClone(card); next.panels.context = { status: "unavailable" }; return next; })();
const OFFGRID = (() => { const next = structuredClone(NOCLOSES); next.panels.levels.spot = 400; if (next.regime) delete next.regime.bookGamma; return next; })();

async function refresh(w, next) {
  await w.page.evaluate(() => { document.getElementById("ftStrip").firstElementChild.__before = true; });
  w.api.card = next;
  w.api.now.keys["card:AAPL"].updatedAt++;
  await w.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await w.page.waitForFunction(() => { const x = document.getElementById("ftStrip").firstElementChild; return !!x && !x.__before; }, null, { timeout: 8000 });
  await settle(w.page);
}

const gammaView = (page) => page.evaluate(() => {
  const host = document.getElementById("ftGResponse"), el = host.querySelector(".ls-gv"), svg = el && el.querySelector("svg"), empty = host.querySelector(".ft-r-empty"), stage = host.querySelector(".ft-r-stage");
  const num = (t) => Number(String(t).replace(/[^0-9.]/g, ""));
  const rows = el ? Object.fromEntries([...el.querySelectorAll(".ls-tb tbody tr")].map((tr) => [tr.cells[0].textContent, num(tr.cells[1].textContent)])) : {};
  const figs = el ? [...el.querySelectorAll(".ls-figs b")].map((b) => b.textContent) : [];
  return { shown: !!el && !el.hidden, same: !!el && el.__mine === true && !!svg && svg.__mine === true, focused: !!svg && document.activeElement === svg, rows, figs, flip: num(figs[2]), empty: !!empty && !empty.hidden,
    stage: !!stage && !stage.hidden, source: (host.querySelector(".ft-r-source") || {}).textContent || "", lit: window.__lit === true,
    say: el ? el.querySelector(".ls-say").textContent : "", cross: svg ? svg.querySelectorAll(".ls-cross").length : 0, tabbable: !!svg && svg.hasAttribute("tabindex"),
    lines: svg ? [...svg.querySelectorAll("path:not(.ls-cross)")].map((p) => p.getAttribute("d")).join("|") : "", words: svg ? [...svg.querySelectorAll("text")].map((t) => t.textContent).join(" · ") : "",
    sides: el ? [...el.querySelectorAll(".ls-figs > div")].map((d) => d.textContent) : [], top: Math.round(window.scrollY) };
});

async function recorded(w, rec) {
  await mounted(w.page);
  if (!(await facts(w.page)).hasRow) return null;
  await w.page.setInputFiles("#ftGResponse input[type=file]", upload(rec));
  await staged(w.page);
  await settle(w.page);
  return facts(w.page);
}

const PROFILE = (() => {
  const z = card.panels.levels.zeroGamma, pts = z.profile.x.map((x, i) => [x, z.profile.g[i]]).sort((a, b) => a[0] - b[0]);
  const at = (x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return null; };
  const spot = card.panels.levels.spot;
  return { spot, flip: z.px, gs: at(spot), at };
})();
const MULT = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 };
const dollars = (t) => { const m = /about \$([\d.]+)([KMBT])/.exec(t || ""); return m ? Number(m[1]) * MULT[m[2]] : null; };

const WORLDS = {
  async stored(mutate, rule) {
    const w = await world({ mutate, keys: { "card:AAPL": { status: "ok", updatedAt: 1 } } });
    try {
      await mounted(w.page);
      for (let i = 0; i < 100 && w.asked.now < 1; i++) await new Promise((r) => setTimeout(r, 50));
      await w.page.waitForFunction(() => { const x = document.querySelector("#ftGResponse .ft-r-site"); return x && !x.hidden && x.querySelector("polyline.ft-r-gc"); }, null, { timeout: 8000 }).catch(() => null);
      await settle(w.page);
      const heads = await w.page.evaluate(() => ({ tab: (document.getElementById("ftTabResponse") || {}).textContent, title: (document.getElementById("ftGChartT") || {}).textContent }));
      rule("the chart panel's tab says Gamma and its heading says what is drawn: dealer gamma and price response", heads.tab === "Gamma" && heads.title === "Dealer gamma and price response", JSON.stringify(heads));
      const look = () => w.page.evaluate(() => {
        const host = document.getElementById("ftGResponse"), site = host.querySelector(".ft-r-site"), empty = host.querySelector(".ft-r-empty"), svg = site && site.querySelector("svg");
        if (!site || !svg) return null;
        const r = svg.getBoundingClientRect();
        const ax = [...svg.querySelectorAll("text.ft-r-ax")].filter((t) => /^[\d,]+\.\d\d$/.test(t.textContent)).map((t) => ({ v: Number(t.textContent.replace(/,/g, "")), y: +t.getAttribute("y") - 4 }));
        const flip = svg.querySelector("line.ft-r-flip"), spot = svg.querySelector("line.ft-r-spot-l");
        return { shown: !site.hidden, empty: empty ? empty.hidden : null, facts: [...site.querySelectorAll(".ft-r-site-facts li")].map((li) => li.textContent), read: (site.querySelector(".ft-r-site-read") || {}).textContent || "",
          ax, flip: flip ? +flip.getAttribute("y1") : null, spot: spot ? +spot.getAttribute("y1") : null, areas: svg.querySelectorAll("path.ft-r-gl, path.ft-r-gs").length, box: { x: r.left, y: r.top, w: r.width, h: r.height },
          curve: (svg.querySelector("polyline.ft-r-gc") || { getAttribute: () => "" }).getAttribute("points"), history: (svg.querySelector("polyline.ft-r-history") || { getAttribute: () => "" }).getAttribute("points") };
      });
      const g = await look();
      const fit = (() => { if (!g || g.ax.length < 2) return null; const a = g.ax[0], b = g.ax[g.ax.length - 1]; const k = (b.y - a.y) / (b.v - a.v); return { k, y: (v) => a.y + (v - a.v) * k, ok: g.ax.every((t) => Math.abs(a.y + (t.v - a.v) * k - t.y) < 0.6) }; })();
      const word = PROFILE.gs < 0 ? "short gamma: hedges trade with the move" : "long gamma: hedges trade against the move";
      rule("with no recording the tab draws dealer gamma by price from the stored card, in place of the empty box", !!g && g.shown && g.empty === true && g.areas === 2);
      rule("the spot line says the book's sign and its size per 1% move, read off the stored profile", !!g && g.facts.length >= 3 && g.facts[0].includes(word) && Math.abs(dollars(g.facts[0]) / Math.abs(PROFILE.gs) - 1) < 0.01);
      rule("the price scale rises upward, and the flip and spot lines sit at their prices on it", !!fit && fit.ok && fit.k < 0 && Math.abs(g.flip - fit.y(PROFILE.flip)) < 0.6 && Math.abs(g.spot - fit.y(PROFILE.spot)) < 0.6);
      if (g && fit) {
        await w.page.mouse.move(g.box.x + g.box.w * 0.3, g.box.y + fit.y(PROFILE.spot));
        await settle(w.page);
        const h = await look();
        rule("the pointer reads the gamma at the price under it", !!h && h.read.startsWith("At $") && h.read.includes(PROFILE.gs < 0 ? "short gamma" : "long gamma"));
        await refresh(w, MOVED);
        const after = await look();
        rule("and a card with a moved flip redraws this view too", !!after && after.facts.some((t) => t.includes("$256.50")) && after.curve !== "");
        await refresh(w, card);
        const base = await look();
        await refresh(w, EARLY);
        const early = await look();
        rule("an earlier close that moved redraws this view's closes", !!base && !!early && early.history !== base.history);
        await refresh(w, card);
        const flat = await look();
        await refresh(w, FAR);
        const far = await look();
        rule("and gamma that moved only far from spot redraws its curve", !!flat && !!far && far.curve !== flat.curve);
      } else rule("the pointer reads the gamma at the price under it", false);
      return w.errors;
    } finally { await w.close(); }
  },
  async desk(mutate, rule) {
    const w = await world({ mutate, gated: true });
    try {
      await w.page.waitForFunction(() => { const h = document.getElementById("ftGResponse"); return h && (h.getAttribute("aria-busy") === "true" || h.querySelector(".ft-r-source-row") || h.querySelector(".ft-r-unstyled")); }, null, { timeout: 20000 });
      await settle(w.page);
      const early = await facts(w.page);
      rule("the workspace waits, marked busy, for a sheet that has not arrived", w.asked.served === 0 && early.busy === "true" && early.hasRow === false && early.unstyled === null);
      w.open();
      await mounted(w.page);
      const f0 = await facts(w.page);
      rule("the sheet is asked for once, linked once, and applied when the workspace appears", w.asked.sheet === 1 && f0.links === 1 && f0.display === "grid" && f0.hasRow === true && f0.emptyMin === "175px" && f0.busy === null);
      const f1 = await recorded(w, SAMPLE);
      const s1 = (f1 && f1.svg) || NONE;
      rule("a recording takes the stored view's place", (await w.page.evaluate(() => { const x = document.querySelector("#ftGResponse .ft-r-site"); return !x || x.hidden; })) === true);
      rule("the recorded price is a line in the page's accent, not a filled black shape", s1.historyFill === "none" && s1.historyStroke === s1.accent && s1.historyStroke !== "0,0,0,255");
      rule("the three traces are lines in the three tones", s1.traces.length === 3 && s1.traces.every(([key, stroke, fill]) => fill === "none" && stroke === s1.tones[key]) && new Set(s1.traces.map((t) => t[1])).size === 3);
      rule("every label is 11 px, inside the drawing and readable on its ground", s1.texts.length >= 9 && s1.texts.every((t) => t.size === "11px") && s1.clipped.length === 0 && s1.textContrast >= 4.5);
      rule("five price labels, each a whole figure", s1.prices.length === 5 && s1.prices.every((p) => Math.abs(Number(p) - 212) < 12));
      rule("the source line names the capture and its time in TRT", !!f1 && f1.source === "Synthetic sample for the render test · Point-in-time capture · 24 Aug 2026, 21:30 TRT");
      rule("nothing runs past the page at 1280 px, and the inspector stands beside the chart", !!f1 && f1.overflow === false && f1.columns === 2);
      if (!f1) return w.errors;
      await w.page.click('#ftGResponse .ft-r-legend button[data-series="vol"]');
      const f2 = await facts(w.page);
      rule("a trace can be put away from the legend", f2.pressed.join(",") === "true,true,false" && f2.svg.traces.length === 2);
      await w.page.locator('#ftGResponse .ft-r-detail input[type="range"]').focus();
      await w.page.keyboard.press("ArrowRight");
      await w.page.keyboard.press("ArrowRight");
      rule("the starting price follows the slider", (await facts(w.page)).spot !== f2.spot);
      return w.errors;
    } finally { await w.close(); }
  },
  async phone(mutate, rule) {
    const w = await world({ mutate, viewport: { width: 390, height: 844 } });
    try {
      const f = await recorded(w, SAMPLE_BIG);
      const s = (f && f.svg) || NONE;
      rule("a five-digit price keeps every digit of its labels inside the drawing", s.clipped.length === 0 && s.prices.length === 5 && s.prices.every((p) => /^2\d{4}\.\d{2}$/.test(p)));
      rule("on a phone nothing runs past the page, and the inspector goes under the chart", !!f && f.overflow === false && f.columns === 1 && s.texts.every((t) => t.size === "11px"));
      return w.errors;
    } finally { await w.close(); }
  },
  async dressed(mutate, rule) {
    const w = await world({ mutate, html: DESIGNED });
    try {
      const f = await recorded(w, SAMPLE);
      const s = (f && f.svg) || NONE;
      rule("in the new design the same lines are drawn in that design's tokens, readable on its ground", s.historyFill === "none" && s.historyStroke === s.accent && s.historyStroke !== "0,0,0,255" && s.clipped.length === 0 && s.textContrast >= 4.5);
      return w.errors;
    } finally { await w.close(); }
  },
  async linked(mutate, rule) {
    const w = await world({ mutate, html: LINKED });
    try {
      await mounted(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      rule("a sheet the page already links is used as it is, and never linked a second time", f.links === 1 && w.asked.sheet === 1 && f.hasRow === true && f.display === "grid" && f.busy === null);
      return w.errors;
    } finally { await w.close(); }
  },
  async refreshed(mutate, rule) {
    const w = await world({ mutate, html: DESIGNED, motion: "no-preference", keys: { "card:AAPL": { status: "ok", updatedAt: 1 } } });
    try {
      await mounted(w.page);
      await w.page.waitForFunction(() => document.querySelector("#ftGResponse .ls-gv svg"), null, { timeout: 8000 }).catch(() => null);
      await w.page.waitForFunction(() => !!document.getElementById("ftStrip").firstElementChild, null, { timeout: 8000 });
      for (let i = 0; i < 100 && w.asked.now < 1; i++) await new Promise((r) => setTimeout(r, 50));
      await settle(w.page);
      await w.page.evaluate(() => { const el = document.querySelector("#ftGResponse .ls-gv"); if (el) { el.__mine = true; const svg = el.querySelector("svg"); if (svg) svg.__mine = true; } });
      const first = await gammaView(w.page);
      rule("the new design draws the Gamma view from the card", first.shown && first.rows["Call wall"] === card.panels.levels.book.callWall);
      if (!first.shown) return w.errors;
      await refresh(w, structuredClone(card));
      const same = await gammaView(w.page);
      rule("a card that arrives with the same gamma leaves the view and its drawing in place", first.shown && same.shown && same.same);
      await refresh(w, VOLUME);
      rule("and so does a card that moved only a figure nothing draws", (await gammaView(w.page)).same);
      await refresh(w, EARLY);
      rule("an earlier close that moved redraws the view", (await gammaView(w.page)).lines !== first.lines);
      await refresh(w, card);
      const flat = await gammaView(w.page);
      await refresh(w, FAR);
      rule("and so does gamma that moved only far from spot", (await gammaView(w.page)).lines !== flat.lines);
      await refresh(w, card);
      await w.page.locator("#ftGResponse .ls-gv svg").focus();
      await w.page.evaluate(() => { window.__lit = false; new MutationObserver((ms) => { for (const m of ms) if (m.target.classList.contains("is-new")) window.__lit = true; }).observe(document.getElementById("ftGResponse"), { subtree: true, attributes: true, attributeFilter: ["class"] }); });
      await w.page.keyboard.press("Shift");
      await refresh(w, WALLS);
      const walls = await gammaView(w.page);
      rule("a card that arrives with new walls redraws the Gamma view with them", walls.rows["Call wall"] === 262 && walls.rows["Put wall"] === 246);
      rule("a redrawn view plays no entrance, even just after a key press", !walls.lit);
      await refresh(w, MOVED);
      const moved = await gammaView(w.page);
      rule("a redrawn view keeps the reader's focus on the chart, new session and all", moved.focused);
      rule("and its flip and size follow the new card", moved.flip === 256.5 && moved.figs[0] !== first.figs[0]);
      await refresh(w, BARE);
      const bare = await gammaView(w.page);
      rule("a card that arrives with no gamma profile shows the empty box, never the old walls", !bare.shown && bare.empty && bare.source.startsWith("Use a recorded"));
      await refresh(w, card);
      const back = await gammaView(w.page);
      rule("and when the profile returns, so does the view", back.shown && !back.empty && back.rows["Call wall"] === card.panels.levels.book.callWall && back.source.startsWith("Dealer hedging by price"));
      await recorded(w, SAMPLE);
      const loaded = await gammaView(w.page);
      await refresh(w, MOVED);
      const under = await gammaView(w.page);
      rule("a recording on the screen is not disturbed by a new card", loaded.stage && under.stage && !under.shown && !under.empty && under.source === loaded.source);
      return w.errors;
    } finally { await w.close(); }
  },
  async reading(mutate, rule) {
    const w = await world({ mutate, html: DESIGNED, keys: { "card:AAPL": { status: "ok", updatedAt: 1 } } });
    const chart = () => w.page.locator("#ftGResponse .ls-gv svg");
    const price = (v) => Number((/At \$?([\d,.]+),/.exec(v.say) || [, "NaN"])[1].replace(/,/g, ""));
    try {
      await mounted(w.page);
      await w.page.waitForFunction(() => document.querySelector("#ftGResponse .ls-gv svg[tabindex]"), null, { timeout: 8000 }).catch(() => null);
      await w.page.waitForFunction(() => !!document.getElementById("ftStrip").firstElementChild, null, { timeout: 8000 });
      for (let i = 0; i < 100 && w.asked.now < 1; i++) await new Promise((r) => setTimeout(r, 50));
      await settle(w.page);
      const rest = await gammaView(w.page);
      rule("the drawn chart takes the keys", rest.tabbable);
      if (!rest.tabbable) return w.errors;
      await chart().focus();
      for (let i = 0; i < 4; i++) await w.page.keyboard.press("ArrowDown");
      const read = await gammaView(w.page);
      rule("the keys read a price on the chart", read.say.startsWith("At ") && read.cross === 1 && price(read) > 0);
      if (read.cross !== 1) return w.errors;
      await refresh(w, WALLS);
      const moved = await gammaView(w.page);
      rule("a redrawn view keeps the price being read", moved.say === read.say && moved.cross === 1 && moved.focused);
      await w.page.keyboard.press("ArrowDown");
      const on = await gammaView(w.page);
      rule("and the next key goes on from that price", price(on) < price(moved) && price(moved) - price(on) < (PROFILE.spot * 0.02));
      const was = await w.page.evaluate(() => document.querySelector("#ftGResponse .ls-gv svg").getAttribute("width"));
      await w.page.setViewportSize({ width: 1120, height: 800 });
      await w.page.waitForFunction((width) => { const s = document.querySelector("#ftGResponse .ls-gv svg"); return s && s.getAttribute("width") !== width; }, was, { timeout: 8000 });
      await settle(w.page);
      const sized = await gammaView(w.page);
      rule("a reading stays when the window changes size", sized.say === on.say && sized.cross === 1);
      await chart().focus();
      await w.page.keyboard.press("ArrowDown");
      await w.page.locator("#ftTabResponse").focus();
      const left = await gammaView(w.page);
      rule("a reading goes when the reader leaves the chart", left.cross === 0 && left.say === rest.say);
      const box = await chart().boundingBox();
      await w.page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
      const hover = await gammaView(w.page);
      await refresh(w, card);
      const kept = await gammaView(w.page);
      rule("a pointer reading stays on a redrawn view", hover.cross === 1 && kept.say === hover.say && kept.cross === 1);
      await w.page.mouse.move(2, 2);
      const gone = await gammaView(w.page);
      rule("and goes when the pointer leaves it without moving inside first", gone.cross === 0 && gone.say === rest.say);
      await w.page.locator("#ftTabResponse").focus();
      await refresh(w, WALLS);
      rule("a redraw takes no focus from elsewhere", !(await gammaView(w.page)).focused);
      await w.page.evaluate(() => document.body.insertAdjacentHTML("afterbegin", '<div style="height:2000px"></div>'));
      await chart().focus();
      await w.page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await refresh(w, card);
      const still = await gammaView(w.page);
      rule("and one that keeps the focus does not move the page", still.focused && still.top === 0);
      return w.errors;
    } finally { await w.close(); }
  },
  async closeless(mutate, rule) {
    const w = await world({ mutate, html: DESIGNED, first: NOCLOSES, keys: { "card:AAPL": { status: "ok", updatedAt: 1 } } });
    const whole = (v) => v.tabbable && v.words.includes("No closes held") && !/(^| · )0 closes/.test(v.words);
    try {
      await mounted(w.page);
      await w.page.waitForFunction(() => document.querySelector("#ftGResponse .ls-gv svg"), null, { timeout: 8000 }).catch(() => null);
      await w.page.waitForFunction(() => !!document.getElementById("ftStrip").firstElementChild, null, { timeout: 8000 });
      for (let i = 0; i < 100 && w.asked.now < 1; i++) await new Promise((r) => setTimeout(r, 50));
      await settle(w.page);
      const bare = await gammaView(w.page);
      rule("a card with no closes draws the whole view and says so", whole(bare));
      if (!whole(bare)) return w.errors;
      await refresh(w, card);
      const went = await refresh(w, NOCLOSES).then(() => true, () => false);
      rule("a refresh to a card with no closes updates the whole page", went && whole(await gammaView(w.page)));
      await refresh(w, OFFGRID);
      const off = await gammaView(w.page);
      rule("a spot outside the grid reads as absent, never as zero or long", off.figs[0] === "\u2014" && off.figs[1] === "\u2014" && off.sides.length === 3 && off.sides[0].includes("spot is outside the grid") && !/long gamma/.test(off.sides[0]));
      return w.errors;
    } finally { await w.close(); }
  },
  async lost(mutate, rule) {
    const w = await world({ mutate, sheet: "missing" });
    try {
      await mounted(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      rule("a sheet that cannot be loaded leaves a sentence, never an unstyled workspace", f.hasRow === false && f.busy === null && typeof f.unstyled === "string" && /could not load its styles/.test(f.unstyled));
      return w.errors.filter((e) => !/Failed to load resource/.test(e));
    } finally { await w.close(); }
  },
};

async function battery(mutate = {}, only = null) {
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  const ran = await Promise.all(Object.entries(WORLDS).filter(([name]) => !only || only.includes(name)).map(([name, run]) => run(mutate, rule).then((errors) => ({ name, errors }), (error) => ({ name, failed: String(error && error.message ? error.message : error).split("\n")[0].slice(0, 160) }))));
  for (const r of ran) {
    if (r.failed) bad.push("the " + r.name + " world could not finish: " + r.failed);
    else if (r.errors.length) bad.push("a page error in the " + r.name + " world: " + r.errors[0].slice(0, 120));
  }
  return bad.sort();
}

eq(await battery(), [], "THE RESPONSE TAB: every rule holds on the served files");

{
  const run = spawnSync(process.execPath, ["scripts/build-flows-research-bundle.mjs", "--check"], { cwd: ROOT, encoding: "utf8" });
  ok(run.status === 0, "THE BUNDLE the tab loads is the one its builder writes: " + (run.stderr || run.stdout).trim().split("\n").pop());
  ok(PLAIN.includes(`data-defer="response"`) && new RegExp(`data-css="${SHEET.replace(/[.]/g, "\\.")}\\?v=\\d+"`).test(PLAIN), "THE PAGE declares the sheet on the tab's deferred group");
  ok(!String(FLOWS_PAGES.tickerPage({ username: "u" })).includes("flows-ticker-response"), "and a page without the tab names neither the sheet nor the script");
  const sources = [fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker-response.js"), "utf8"), fs.readFileSync(path.join(ROOT, "shared/flows-research-model.js"), "utf8")].join("\n");
  ok(!/Ankara|Istanbul time|UTC\+3/.test(sources.replace(/timeZone: "Europe\/Istanbul"/g, "")), "no label names the zone by anything but TRT");
}

const once = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error("planted build did not apply: " + JSON.stringify(from.slice(0, 60)) + " matched " + n + " times"); return src.replace(from, () => to); };
const keyed = (items) => ({ "/assets/js/flows-lux-sheets.js": (s) => once(s, "key: JSON.stringify([pr, all, shown.map((r) => [r.d, r.c]), lines, adv, three])", "key: JSON.stringify(" + items + ")") });
const PLANTS = [
  ["the sheet is never asked for (the build that shipped)", { [SCRIPT]: (s) => once(s, 'document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));', "done(true);") }],
  ["the workspace is drawn before its sheet arrives", { [SCRIPT]: (s) => once(s, "styled.then((ok) => {", "Promise.resolve(true).then((ok) => {") }],
  ["a workspace drawn although its sheet failed", { [SCRIPT]: (s) => once(s, "onerror: () => done(false) }));", "onerror: () => done(true) }));") }],
  ["a fixed margin for the price axis", { [SCRIPT]: (s) => once(s, "left = Math.max(LEFT_MIN, Math.ceil(LEFT_PAD + widest * LABEL_PX))", "left = LEFT_MIN") }],
  ["the zone named, not TRT", { [SCRIPT]: (s) => once(s, '+ " TRT" : null', '+ " Ankara time" : null') }],
  ["a second link for a sheet that is already there", { [SCRIPT]: (s) => once(s, `if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }`, "") }],
  ["the page does not declare the sheet", { html: (h) => h.replace(/ data-css="[^"]*flows-ticker-response\.css[^"]*"/, "") }],
  ["the price line loses its rule", { [SHEET]: (s) => once(s, ".ft-r-plot svg path { fill: none; stroke-width: 1.7; vector-effect: non-scaling-stroke; }", ".ft-r-plot svg path { stroke-width: 1.7; vector-effect: non-scaling-stroke; }") }],
  ["labels in the page's default size", { [SHEET]: (s) => once(s, ".ft-r-plot svg text { fill: var(--label-2); font: 11px var(--font-text); }", ".ft-r-plot svg text { fill: var(--label-2); }") }],
  ["the tab named Response again", { "/assets/js/flows-ticker.js": (s) => once(s, 'label: "Gamma" });', 'label: "Response" });') }],
  ["the heading back to price response and liquidity", { "/assets/js/flows-ticker.js": (s) => once(s, 'response: "Dealer gamma and price response"', 'response: "Price response and liquidity"') }],
  ["the stored view never shown", { [SCRIPT]: (s) => once(s, "      empty.hidden = site.has;\n      site.el.hidden = !site.has;", "      site.el.hidden = true;") }],
  ["long and short gamma swapped in its words", { [SCRIPT]: (s) => once(s, '(gs < 0 ? "short gamma: hedges trade with the move" : "long gamma: hedges trade against the move")', '(gs > 0 ? "short gamma: hedges trade with the move" : "long gamma: hedges trade against the move")') }],
  ["the stored price scale upside down", { [SCRIPT]: (s) => once(s, "      const y = (v) => top + (hi - v) / (hi - lo) * (bottom - top);", "      const y = (v) => top + (v - lo) / (hi - lo) * (bottom - top);") }],
  ["the flip drawn at spot", { [SCRIPT]: (s) => once(s, 's("line", { x1: left, x2: right, y1: y(pr.flip), y2: y(pr.flip), class: "ft-r-flip" }, svg);', 's("line", { x1: left, x2: right, y1: y(spot), y2: y(spot), class: "ft-r-flip" }, svg);') }],
  ["a size read off the wrong price", { [SCRIPT]: (s) => once(s, "const spot = pr.spot, gs = spot === null ? null : gAt(pr.pts, spot);", "const spot = pr.spot, gs = spot === null ? null : gAt(pr.pts, pr.flip || spot);") }],
  ["a host left busy after its workspace is drawn", { [SCRIPT]: (s) => once(s, '      host.removeAttribute("aria-busy");\n      if (!ok) {', "      if (!ok) {") }],
  ["the view keeps what it first drew (the build that shipped)", { "/assets/js/flows-ticker.js": (s) => once(s, "RESPONSE.api.update(STATE.card);", "RESPONSE.api.repaint();") }],
  ["every card redraws the view, moved or not", { [SCRIPT]: (s) => once(s, "if (next.key === site.key) { repaint(); return; }", "") }],
  ["the view's key forgets the walls", keyed("[pr, all, shown.map((r) => [r.d, r.c]), adv, three]"), { only: ["refreshed"] }],
  ["the view's key forgets the closes", keyed("[pr, all, lines, adv, three]"), { only: ["refreshed"] }],
  ["the view's key forgets the gamma profile", keyed("[all, shown.map((r) => [r.d, r.c]), lines, adv, three]"), { only: ["refreshed"] }],
  ["a key of the level lines alone", keyed("[lines]"), { only: ["refreshed"] }],
  ["a key that counts a volume nothing draws", keyed("[pr, all, shown, lines, adv, three]"), { only: ["refreshed"] }],
  ["the older view's key forgets the gamma profile", { [SCRIPT]: (s) => once(s, "key: JSON.stringify([pr, hist, adv])", "key: JSON.stringify([hist, adv])") }, { only: ["stored"] }],
  ["the older view's key forgets the closes", { [SCRIPT]: (s) => once(s, "key: JSON.stringify([pr, hist, adv])", "key: JSON.stringify([pr, adv])") }, { only: ["stored"] }],
  ["a redrawn older chart left empty", { [SCRIPT]: (s) => once(s, "if (UI.lux) UI.lux.settle(next.el);\n      repaint();", "if (UI.lux) UI.lux.settle(next.el);") }, { only: ["stored"] }],
  ["a redrawn view that loses the price being read", { [SCRIPT]: (s) => once(s, "if (next.read) next.read(at);", "") }, { only: ["reading"] }],
  ["a chart redrawn for size that forgets the price", { "/assets/js/flows-lux-sheets.js": (s) => once(s, "      apply();\n    });", "    });") }, { only: ["reading"] }],
  ["a redraw taken for the reader leaving", { "/assets/js/flows-lux-sheets.js": (s) => once(s, "() => queueMicrotask(() => { if (svg.isConnected) go(null); }));", "() => go(null));") }, { only: ["reading"] }],
  ["a pointer reading that outlives the pointer", { "/assets/js/flows-lux-sheets.js": (s) => once(s, 'svg.addEventListener("pointerleave", () => go(null)); svg.addEventListener("blur"', 'svg.addEventListener("blur"') }, { only: ["reading"] }],
  ["a reading left on after the reader has gone", { "/assets/js/flows-lux-sheets.js": (s) => once(s, "() => queueMicrotask(() => { if (svg.isConnected) go(null); }));", "() => {});") }, { only: ["reading"] }],
  ["a redraw that takes the focus from elsewhere", { [SCRIPT]: (s) => once(s, "const pic = held && next.el", "const pic = next.el") }, { only: ["reading"] }],
  ["a redraw that moves the page", { [SCRIPT]: (s) => once(s, "if (pic) pic.focus({ preventScroll: true });", "if (pic) pic.focus();") }, { only: ["reading"] }],
  ["a painter that still counts on closes", { "/assets/js/flows-lux-sheets.js": (s) => once(s, "      if (P.length) {\n", "      {\n") }, { throws: true, only: ["closeless"] }],
  ["a spot outside the grid shown as zero of a day", { "/assets/js/flows-lux-sheets.js": (s) => once(s, "adv && here !== null ? F.pct", "adv ? F.pct") }, { only: ["closeless"] }],
  ["a spot outside the grid called long gamma", { "/assets/js/flows-lux-sheets.js": (s) => once(s, 'own || (here === null ? "spot is outside the grid" : here < 0', "own || (here < 0") }, { only: ["closeless"] }],
  ["a redraw that plays the entrance again", { [SCRIPT]: (s) => once(s, 'next.el.dataset.still = "1";', "") }],
  ["a redraw that drops the reader's focus", { [SCRIPT]: (s) => once(s, "if (pic) pic.focus({ preventScroll: true });", "") }],
  ["a card with no profile leaves the old walls on show", { [SCRIPT]: (s) => once(s, "next.el.hidden = model ? was.el.hidden : !next.has;", "next.el.hidden = was.el.hidden;") }],
  ["a new card draws over the recording", { [SCRIPT]: (s) => once(s, "next.el.hidden = model ? was.el.hidden : !next.has;", "next.el.hidden = !next.has;") }],
  ["a new card rewrites the recording's source line", { [SCRIPT]: (s) => once(s, "if (!model) { empty.hidden", "{ empty.hidden") }],
];
const SHARED = Object.keys(WORLDS).filter((name) => name !== "reading" && name !== "closeless");
for (const [title, mutate, { throws = false, only = SHARED } = {}] of PLANTS) {
  planted++;
  const bad = await battery(mutate, only);
  const thrown = (b) => /^a page error /.test(b), broke = (b) => / could not finish: /.test(b) || (!throws && thrown(b));
  ok(bad.some((b) => !thrown(b)) && !bad.some(broke), "PLANTED WRONG BUILD, " + title + ": a rule fails, and no world breaks (" + (bad.join(" | ") || "none") + ")");
  if (process.env.RESP_SHOW) console.log("  " + title + " -> " + bad.join(" | "));
}

await browser.close();
console.log(`✓ flows-response-render: ${checks} assertions, ${planted} planted wrong builds each failed — the price response tab on the real ticker page in Chromium with no server: dealer gamma by price drawn from the stored card when no recording is loaded, its sign, size, flip and spot held to the card, its sheet asked for once, the host marked busy until it arrives, and applied before the workspace is drawn, a sheet that fails leaving a sentence and never an unstyled workspace, the recorded price and the three traces drawn as lines in the page's tokens with readable 11 px labels that stay inside the drawing for a five-digit price and on a phone, the source time in TRT, in both designs, and a card that arrives later redrawing the view only when what it draws changed: in place, without an entrance, the reader's focus and the price being read kept, no closes and a spot outside the grid said as absent, the empty box when the profile goes, and a loaded recording left alone`);
