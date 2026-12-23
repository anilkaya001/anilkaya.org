import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { buildVolMap, VOLMAP_WHY } from "../shared/flows-volmap.js";
import { sliceVolK, skewMetrics } from "../shared/flows-quant-smile.js";
import { sliceFromSummary } from "../shared/flows-quant-card.js";
import { smileGate } from "../shared/flows-gate.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const READERS = { sliceVolK, skewMetrics, sliceFromSummary, smileGate };
let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const EMIT = nightlyEmit();
const read = (f) => JSON.parse(fs.readFileSync(path.join(EMIT, f), "utf8"));
const CARD = flatNearest(read("-card-AAPL.json"));
const CARD_X = read("-card-x-AAPL.json");

function flatNearest(card) {
  const c = JSON.parse(JSON.stringify(card));
  const e = c.engine.expiries.reduce((a, b) => (b.dte < a.dte ? b : a));
  const iv = e.smile.atmIv;
  e.smile = { method: "flat", n: 2, fitInSpread: null, rmseIvPts: null, atmIv: iv, params: { sigma: iv }, rr25: 0, bf25: 0, checks: null, kq: [-0.018, 0.017], dk: 0.035, why: "fit.few-quotes", cal: null };
  const s = c.engine.surface;
  c.engine.surface = { ...s, calibrated: s.calibrated - 1, flat: [e.expiry] };
  return c;
}
const MODEL = buildVolMap(CARD, CARD_X, READERS);
const BARE = buildVolMap(CARD, null, READERS);
const NOW = Date.parse("2026-08-24T22:00:00Z");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const SHEET = "/assets/css/flows-ticker-volmap.css";
const SCRIPT = "/assets/js/flows-ticker-volmap.js";
const TICKER_JS = "/assets/js/flows-ticker.js";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DASH = "—";
const pct = (v, dp = 1) => formatFixed(v, { dp, shift: 2, suffix: "%" });
const pts = (v) => formatFixed(v, { dp: 1, shift: 2, plus: true });
const px = (v, dp = 2) => formatFixed(v, { dp });
const dayOf = (d) => MON[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);
const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

ok(MODEL.status === "ok" && MODEL.rows.length >= 4 && MODEL.sound >= 2 && MODEL.rows.some((r) => r.state !== "sound") && MODEL.gamma.dots.length > 3 && MODEL.levels.length >= 3,
  `THE DRY RUN'S CARD maps: ${MODEL.rows.length} expiries, ${MODEL.sound} fitted, ${MODEL.gamma.dots.length} gamma cells, ${MODEL.levels.length} levels`);

const browser = await chromium.launch();
const PLAIN = String(FLOWS_PAGES.tickerPage({ username: "u" }));
const DESIGNED = FLOWS_PAGES.designShell(PLAIN, true);

async function world({ html = PLAIN, mutate = {}, sheet = "ok", gated = false, viewport = { width: 1280, height: 900 }, card = CARD, cardX = CARD_X } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  const asked = { sheet: 0, served: 0, api: [] };
  let open = () => {};
  const gate = gated ? new Promise((done) => { open = done; }) : Promise.resolve();
  page.on("pageerror", (e) => errors.push(String(e)));
  const api = {
    card, summary: { status: "pending" }, "card-x": cardX || { status: "pending" }, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: NOW, phase: { phase: "closed", session: card.sessionDate, trading: false, endsAt: null }, keys: {} },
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
      asked.api.push(key);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(api[key] === undefined ? { status: "pending" } : api[key]) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/ticker/?t=AAPL", { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector('#ftDock [data-mod="m-volmap"]'), null, { timeout: 20000 });
  return { page, asked, errors, open: () => open(), close: () => { open(); return ctx.close(); } };
}

const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const openMap = async (w) => { await w.page.click('#ftDock [data-mod="m-volmap"]'); };
const drawn = (page) => page.waitForFunction(() => { const m = document.getElementById("m-volmap"); return m && (m.querySelector(".vm-svg rect.vm-band, .vm-svg rect.vm-void") || m.querySelector(".vm-unstyled") || m.querySelector(".vm-none")); }, null, { timeout: 20000 });

const facts = (page) => page.evaluate(() => {
  const mod = document.getElementById("m-volmap");
  const host = mod ? mod.querySelector(".is-slot, .vm, [aria-busy]") : null;
  const vm = mod ? mod.querySelector(".vm") : null;
  const svg = vm ? vm.querySelector(".vm-svg") : null;
  const rgba = (text) => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = "#000"; c.fillStyle = text; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].join(","); };
  const token = (name) => { const i = document.createElement("i"); i.style.color = "var(" + name + ")"; (vm || document.body).append(i); const v = getComputedStyle(i).color; i.remove(); return rgba(v); };
  const out = {
    module: !!mod, vm: !!vm, busy: mod ? !!mod.querySelector('[aria-busy="true"]') : false, unstyled: mod && mod.querySelector(".vm-unstyled") ? mod.querySelector(".vm-unstyled").textContent : null,
    none: mod && mod.querySelector(".vm-none") ? mod.querySelector(".vm-none").textContent : null,
    links: document.querySelectorAll('link[rel="stylesheet"][href*="flows-ticker-volmap.css"]').length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
  if (!svg) return out;
  const stage = vm.querySelector(".vm-stage");
  const vb = svg.viewBox.baseVal;
  const cells = [...svg.querySelectorAll("rect.vm-c")].map((c) => ({ i: +c.dataset.i, j: +c.dataset.j, x: +c.getAttribute("x"), w: +c.getAttribute("width"), y: +c.getAttribute("y"), t: +c.style.getPropertyValue("--t"), u: +c.style.getPropertyValue("--u"), over: c.classList.contains("is-over"), under: c.classList.contains("is-under"), fill: rgba(getComputedStyle(c).fill) }));
  const texts = [...svg.querySelectorAll("text")].map((t) => { const b = t.getBBox(); return { cls: t.getAttribute("class"), text: t.textContent.replace(/(At or above|No history|Too few).*$/, ""), full: t.textContent, left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height, size: getComputedStyle(t).fontSize, fill: rgba(getComputedStyle(t).fill) }; });
  const api = window.FlowsUI.volMap.of(vm.parentNode);
  Object.assign(out, {
    display: getComputedStyle(vm).display, ink: vm.dataset.ink, stageW: stage.clientWidth, vbW: vb.width, vbH: vb.height, svgW: svg.getBoundingClientRect().width,
    cells, texts,
    clipped: texts.filter((t) => t.left < -0.5 || t.right > vb.width + 0.5 || t.top < -0.5 || t.bottom > vb.height + 0.5).map((t) => t.full),
    sizes: [...new Set(texts.map((t) => t.size))],
    cool: token("--vm-cool"), warm: token("--vm-warm"), zero: token("--vm-zero"), hot: token("--vm-over"), cold: token("--vm-under"),
    rowLabels: [...svg.querySelectorAll(".vm-row-t")].map((t) => t.textContent),
    figs: [...svg.querySelectorAll(".vm-rail .vm-fig")].map((t) => t.childNodes[0] ? t.childNodes[0].nodeValue : ""),
    heads: [...svg.querySelectorAll(".vm-head")].map((t) => t.textContent),
    whys: [...svg.querySelectorAll(".vm-why")].map((t) => t.childNodes[0].nodeValue),
    whyAt: [...svg.querySelectorAll(".vm-why")].map((t) => [+t.getAttribute("x"), t.getAttribute("text-anchor") || "start"]),
    whyHits: [...svg.querySelectorAll(".vm-why")].filter((t) => { const b = t.getBBox(); return [...svg.querySelectorAll(".vm-dot")].some((d) => { const x = +d.getAttribute("cx"), y = +d.getAttribute("cy"), r = +d.getAttribute("r"); return x + r > b.x && x - r < b.x + b.width && y + r > b.y && y - r < b.y + b.height; }); }).map((t) => t.childNodes[0].nodeValue),
    whyAbove: (() => { const gs = [...svg.children].map((g) => g.getAttribute("class")); return gs.indexOf("vm-words") > gs.indexOf("vm-over") && gs.indexOf("vm-over") >= 0 && [...svg.querySelectorAll(".vm-why")].every((t) => t.parentNode.getAttribute("class") === "vm-words"); })(),
    whyHalo: [...new Set([...svg.querySelectorAll(".vm-why")].map((t) => { const c = getComputedStyle(t); return c.paintOrder + " " + c.strokeWidth; }))],
    levels: [...svg.querySelectorAll(".vm-level")].map((p) => p.dataset.level), dots: svg.querySelectorAll(".vm-dot").length, longs: svg.querySelectorAll(".vm-dot.is-long").length,
    sigma: svg.querySelectorAll(".vm-sigma").length, atm: svg.querySelectorAll(".vm-atm").length, delta: svg.querySelectorAll(".vm-delta").length, events: svg.querySelectorAll(".vm-event").length,
    ticks: [...svg.querySelectorAll(".vm-tick-t")].map((t) => t.textContent), sel: svg.querySelectorAll(".vm-sel").length,
    read: vm.querySelector(".vm-read").textContent, foot: vm.querySelector(".vm-foot").textContent,
    tiles: [...vm.querySelectorAll(".vm-tile")].map((t) => [t.dataset.tile, t.querySelector("dd b").textContent, t.querySelector("dd span").textContent, t.hasAttribute("data-absent")]),
    keys: [...vm.querySelectorAll(".vm-key")].map((k) => k.textContent),
    toggles: [...vm.querySelectorAll(".vm-tog")].map((b) => [b.textContent, b.getAttribute("aria-pressed")]),
    segs: [...vm.querySelectorAll(".vm-bar .ui-seg")].map((sg) => [...sg.querySelectorAll("button")].map((b) => b.textContent + ":" + b.getAttribute("aria-selected"))),
    table: [...vm.querySelectorAll(".vm-table tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent)), twinOpen: vm.querySelector(".vm-twin").open,
    label: svg.getAttribute("aria-label"), desc: (document.getElementById(svg.getAttribute("aria-describedby")) || {}).textContent || null,
    layout: api && api.layout ? { view: api.layout.view, rail: api.layout.rail, x0: api.layout.x0, x1: api.layout.x1, rows: api.layout.rows.map((r) => ({ y: r.y, cells: r.cells, word: r.word })) } : null,
    textContrast: (() => { const lum = (c) => { const [r, g, b] = c.split(",").map(Number); const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      let ground = "0,0,0,0", el = svg; while (el && ground.endsWith(",0")) { ground = rgba(getComputedStyle(el).backgroundColor); el = el.parentElement; }
      const g = lum(ground); return Math.min(...texts.map((t) => { const x = lum(t.fill); return (Math.max(x, g) + 0.05) / (Math.min(x, g) + 0.05); })); })(),
  });
  return out;
});

const cellCount = (m) => m.rows.reduce((a, r) => a + r.iv.filter((v) => v !== null).length, 0);
const openingRow = (m) => m.rows.find((r) => r.state === "sound" && r.dte >= 7 && r.dte <= 60) || m.rows.find((r) => r.sd !== null);
const tileWant = (m) => m.tiles.map((t) => [t.id, t.value === null ? DASH : t.unit === "vol" ? pct(t.value) : t.unit === "points" ? pts(t.value) + " pts" : t.unit === "sessions" ? px(t.value, 1) : t.unit === "correlation" ? formatFixed(t.value, { dp: 2, plus: true }) : pct(t.value)]);

const BY_THE_CLOCK = ["relations", "summary"];

const WORLDS = {
  async desk(mutate, rule) {
    const w = await world({ mutate, gated: true });
    try {
      for (let still = 0, n = -1, i = 0; still < 5 && i < 60; i++) { await w.page.waitForTimeout(200); still = w.asked.api.length === n ? still + 1 : 0; n = w.asked.api.length; }
      const others = () => w.asked.api.filter((k) => !BY_THE_CLOCK.includes(k)), askedBefore = others().length;
      await openMap(w);
      await w.page.waitForFunction(() => { const m = document.getElementById("m-volmap"); return m && (m.querySelector('[aria-busy="true"]') || m.querySelector(".vm") || m.querySelector(".vm-unstyled")); }, null, { timeout: 20000 });
      await settle(w.page);
      const early = await facts(w.page);
      rule("the map waits, marked busy, for a sheet that has not arrived", w.asked.served === 0 && early.busy === true && early.vm === false && early.unstyled === null);
      w.open();
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      if (!f.vm) { rule("the map is drawn on the ticker page", false); return w.errors; }
      rule("the sheet is asked for once, linked once and applied", w.asked.sheet === 1 && f.links === 1 && f.display === "grid" && f.busy === false);
      rule("the map makes no request of its own, whenever the page reads the relations or looks again for the reading", others().length === askedBefore, others().slice(askedBefore).join());
      rule("one cell is drawn for every cell the model holds, and none for an empty one", f.cells.length === cellCount(MODEL) && f.cells.every((c) => MODEL.rows[c.i].iv[c.j] !== null));
      rule("each cell carries the model's own tones", f.cells.every((c) => { const r = MODEL.rows[c.i], v = r.iv[c.j]; return near(c.t, (v - MODEL.scale.lo) / (MODEL.scale.hi - MODEL.scale.lo), 1e-9) && near(c.u, Math.abs(v - r.atm) / MODEL.scale.gap, 1e-9) && c.over === v > r.atm && c.under === v < r.atm; }));
      const lo = f.cells.find((c) => c.t === 0), hi = f.cells.find((c) => c.t === 1), midCell = f.cells.find((c) => c.t > 0.3 && c.t < 0.7);
      rule("the lowest cell is painted in the cool end of the ramp, the highest in the warm end and one between in neither", !!lo && !!hi && !!midCell && lo.fill === f.cool && hi.fill === f.warm && midCell.fill !== f.cool && midCell.fill !== f.warm && f.cool !== f.warm);
      rule("every cell stands where the layout puts it, and every row is as wide as its own standard deviation", !!f.layout && f.layout.view === "cone" && f.cells.every((c) => { const R = f.layout.rows[c.i]; return near(c.x, R.cells[c.j][0], 1e-6) && c.y === R.y; })
        && (() => { const a = f.layout.rows[0].cells, b = f.layout.rows[f.layout.rows.length - 1].cells; return (b[20][1] - b[0][0]) > (a[20][1] - a[0][0]) * 1.5; })());
      rule("each row is named by its expiry and days", JSON.stringify(f.rowLabels) === JSON.stringify(MODEL.rows.map((r) => dayOf(r.expiry) + " · " + r.dte + "d")));
      rule("a row with no curve says so in a word, and the reason is its title", f.whys.length > 0 && JSON.stringify(f.whys) === JSON.stringify(MODEL.rows.filter((r) => r.state !== "sound").map((r) => ({ flat: "One level", bound: "Kinked fit", thin: "Few quotes", loose: "Loose fit", none: "No fit" })[r.state])));
      rule("each word stands where the layout puts it, above the dots and clear of them, with a halo", JSON.stringify(f.whyAt) === JSON.stringify(f.layout.rows.filter((r) => r.word).map((r) => [r.word.x, r.word.anchor])) && f.whyAbove === true && f.whyHits.length === 0 && f.whyHalo.length === 1 && /^stroke/.test(f.whyHalo[0]) && /^3px$/.test(f.whyHalo[0].split(" ").pop()), JSON.stringify([f.whyAt, f.whyHits, f.whyHalo]));
      rule("at the money, one standard deviation and the 25 delta strikes are marked on each row that has them", f.atm === MODEL.rows.filter((r) => r.sd !== null).length && f.sigma === 2 * f.atm && f.delta === MODEL.rows.reduce((a, r) => a + (r.put25 ? 1 : 0) + (r.call25 ? 1 : 0), 0));
      rule("the levels and the gamma cells are drawn, long and short told apart", [...new Set(f.levels)].sort().join() === MODEL.levels.map((l) => l.id).sort().join() && f.dots === MODEL.gamma.dots.length && f.longs === MODEL.gamma.dots.filter((d) => d.v > 0).length);
      rule("the side columns print each row's level, risk reversal and quotes", f.layout.rail === true && f.heads.length === 3 && f.figs.length === 3 * MODEL.rows.length && MODEL.rows.every((r, i) => {
        const [a, rr, q] = f.figs.slice(i * 3, i * 3 + 3);
        return a === (r.atm === null ? DASH : pct(r.atm)) + (r.history && r.history.pct !== null ? " · " + pct(r.history.pct, 0) : "") && rr === (r.rr25 === null ? DASH : pts(r.rr25)) && q === (r.n === null ? DASH : r.n + (r.fitInSpread === null ? "" : " · " + pct(r.fitInSpread, 0)));
      }));
      rule("the tiles print the model's figures", JSON.stringify(f.tiles.map((t) => [t[0], t[1]])) === JSON.stringify(tileWant(MODEL)) && f.tiles.every((t) => t[3] === false && t[2].length > 0));
      const pageExp = await w.page.evaluate((card) => { const g = window.FlowsUI.tickerGlance.model; const xp = g.expiries(card, window.FlowsQuant); return xp && xp.rows ? g.defaultExpiry(xp.rows) : null; }, CARD);
      const first = MODEL.rows.find((r) => r.expiry === pageExp && r.sd !== null) || openingRow(MODEL);
      rule("the page names a default expiry the map has a row for", typeof pageExp === "string" && MODEL.rows.some((r) => r.expiry === pageExp && r.sd !== null), pageExp);
      rule("at rest the line names the page's expiry", f.read.startsWith(dayOf(first.expiry) + " · " + first.dte + "d: at the money " + pct(first.atm)) && f.read.includes(px(first.lo) + " to " + px(first.hi)) && f.sel === 0);
      rule("the foot says the expiry holding the report is not mapped", f.foot.includes("The expiry holding the report, " + dayOf(MODEL.event.expiry) + ", is not mapped.") && !/falls after the last expiry/.test(f.foot), f.foot);
      rule("every label is 11 px, inside the drawing and readable on its ground", f.sizes.join() === "11px" && f.clipped.length === 0 && f.textContrast >= 4.5 && f.texts.length > 12);
      rule("nothing runs past the page and the drawing fills its stage", f.overflow === false && near(f.vbW, f.stageW, 1) && near(f.svgW, f.stageW, 1));
      rule("the price axis is ticked in prices with the spot named", f.ticks.length >= 4 && f.ticks.every((t) => /^\d+(\.\d\d)?$/.test(t)) && f.texts.some((t) => t.cls === "vm-spot-t" && t.full === "Spot " + px(MODEL.spot)));
      rule("the drawing is described and its table holds every row", typeof f.label === "string" && f.label.includes("AAPL volatility map") && typeof f.desc === "string" && f.desc.includes(MODEL.sound + " of " + MODEL.rows.length + " expiries")
        && f.table.length === MODEL.rows.length && f.table.every((row, i) => row[0].startsWith(dayOf(MODEL.rows[i].expiry)) && row[1] === String(MODEL.rows[i].dte) && row[2] === (MODEL.rows[i].atm === null ? DASH : pct(MODEL.rows[i].atm)) && row.length === 12) && f.twinOpen === false);
      await w.page.focus("#m-volmap .vm-svg");
      await w.page.keyboard.press("ArrowRight");
      const k0 = await facts(w.page);
      const usable = MODEL.rows.map((r, i) => (r.sd === null ? -1 : i)).filter((i) => i >= 0);
      const r0 = MODEL.rows[usable[0]];
      rule("the first arrow key reads the nearest expiry at the forward", k0.sel === 1 && k0.read.startsWith(dayOf(r0.expiry) + " · " + r0.dte + "d · strike " + px(r0.strike[10]) + " (at the forward)"));
      await w.page.keyboard.press("ArrowRight");
      await w.page.keyboard.press("ArrowRight");
      await w.page.keyboard.press("ArrowDown");
      const k1 = await facts(w.page);
      const r1 = MODEL.rows[usable[1]], want = r1.iv[12];
      rule("arrow keys move the reading by a column and by an expiry", k1.sel === 1 && k1.read.startsWith(dayOf(r1.expiry) + " · " + r1.dte + "d · strike " + px(r1.strike[12]) + " (+0.50 SD)") && (want === null ? k1.read.includes(DASH) : k1.read.includes("implied " + pct(want)) && k1.read.includes(pts(want - r1.atm) + " pts against at the money")));
      await w.page.keyboard.press("Home");
      const k2 = await facts(w.page);
      rule("Home goes to the lowest strike of the row", k2.read.includes("strike " + px(r1.strike[0]) + " (−2.50 SD)"));
      await w.page.keyboard.press("Escape");
      const k3 = await facts(w.page);
      rule("Escape puts the reading back to rest and leaves the sheet open", k3.vm === true && k3.read === f.read && k3.sel === 0 && k3.stageW > 0, k3.read);
      if (!(k3.vm === true && k3.stageW > 0)) return w.errors;
      const box = await w.page.evaluate(() => { const c = document.querySelector('#m-volmap rect.vm-c[data-i="1"][data-j="10"]') || document.querySelector("#m-volmap rect.vm-c"); const b = c.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, i: +c.dataset.i, j: +c.dataset.j }; });
      await w.page.mouse.move(box.x, box.y);
      await settle(w.page);
      const hv = await facts(w.page);
      rule("pointing at a cell reads that cell", hv.sel === 1 && hv.read.startsWith(dayOf(MODEL.rows[box.i].expiry)) && hv.read.includes("strike " + px(MODEL.rows[box.i].strike[box.j])));
      await w.page.mouse.move(2, 2);
      await w.page.locator("#m-volmap .vm-bar .ui-seg").nth(1).locator("button").nth(1).click();
      await settle(w.page);
      const sk = await facts(w.page);
      const flatCell = sk.cells.find((c) => !c.over && !c.under), overCell = sk.cells.filter((c) => c.over).sort((a, b) => b.u - a.u)[0], underCell = sk.cells.filter((c) => c.under).sort((a, b) => b.u - a.u)[0];
      rule("Skew paints a cell by its gap to at the money: neutral at none, one hue above and another below", sk.ink === "skew" && !!overCell && (!flatCell || flatCell.fill === sk.zero) && overCell.fill !== sk.zero && (overCell.u < 1 || overCell.fill === sk.hot) && (!underCell || (underCell.fill !== sk.zero && underCell.fill !== overCell.fill)) && sk.keys.some((k) => k.includes("below and above at the money")));
      await w.page.locator("#m-volmap .vm-bar .ui-seg").nth(0).locator("button").nth(1).click();
      await settle(w.page);
      const gd = await facts(w.page);
      rule("Standard deviations puts every row on the same 21 equal cells", gd.layout.view === "grid" && gd.ticks.join() === "−2 SD,−1 SD,ATM,+1 SD,+2 SD" && gd.cells.every((c) => near(c.x, gd.layout.x0 + (c.j * (gd.layout.x1 - gd.layout.x0)) / 21, 1e-6)) && gd.clipped.length === 0);
      const togs = w.page.locator("#m-volmap .vm-tog");
      await togs.nth(0).click();
      await togs.nth(1).click();
      const off = await facts(w.page);
      rule("Levels and Dealer gamma can each be put away, and their keys go with them", off.levels.length === 0 && off.dots === 0 && off.toggles.every((t) => t[1] === "false") && !off.keys.some((k) => /wall|flip|gamma/i.test(k)) && f.keys.some((k) => /Call wall/.test(k)) && f.keys.some((k) => /gamma/.test(k)));
      await w.page.focus("#m-volmap .vm-svg");
      await w.page.keyboard.press("Escape");
      await settle(w.page);
      rule("with no cell read, Escape closes the sheet as it does for every module", await w.page.evaluate(() => { const m = document.getElementById("m-volmap"); return !m || !m.closest(".ft-sheet-b") || m.getClientRects().length === 0; }));
      return w.errors;
    } finally { await w.close(); }
  },
  async phone(mutate, rule) {
    const w = await world({ mutate, viewport: { width: 390, height: 844 } });
    try {
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      if (!f.vm) { rule("the map is drawn on a phone", false); return w.errors; }
      rule("on a phone the map opens in standard deviations with its table open and no side columns", f.layout.view === "grid" && f.layout.rail === false && f.twinOpen === true && f.heads.length === 0 && f.table.length === MODEL.rows.length);
      rule("on a phone the map is as wide as the screen allows, nothing is clipped and nothing runs past the page", f.stageW <= 390 && f.stageW >= 280 && f.clipped.length === 0 && f.overflow === false && f.sizes.join() === "11px" && near(f.vbW, f.stageW, 1) && f.cells.length === cellCount(MODEL), f.stageW + " clipped " + JSON.stringify(f.clipped) + " sizes " + f.sizes.join() + " over " + f.overflow + " vb " + f.vbW + " cells " + f.cells.length);
      rule("on a phone a row is named by its expiry alone", JSON.stringify(f.rowLabels) === JSON.stringify(MODEL.rows.map((r) => dayOf(r.expiry))), JSON.stringify(f.rowLabels) + " at " + f.stageW);
      const segs = await w.page.evaluate(() => [...document.querySelectorAll("#m-volmap .vm-bar .ui-seg")].map((sg) => {
        const knob = sg.querySelector(".ui-seg-knob").getBoundingClientRect();
        const items = [...sg.querySelectorAll(".ui-seg-i")].map((b) => { const cs = getComputedStyle(b); const r = document.createRange(); r.selectNodeContents(b); const bb = b.getBoundingClientRect(); return { w: bb.width, l: bb.left, t: r.getBoundingClientRect().width, pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), on: b.getAttribute("aria-selected") === "true" }; });
        return { items, knobL: knob.left, knobW: knob.width, total: sg.getBoundingClientRect().width };
      }));
      rule("on a phone no segmented label fills its knob edge to edge", segs.length === 2 && segs.every((sg) => sg.items.every((b) => b.pl >= 8 && b.pr >= 8 && b.w >= b.t + 16)), JSON.stringify(segs));
      rule("on a phone each segment is as wide as its own label asks", segs.length === 2 && segs[0].items[1].w >= segs[0].items[0].w + 30 && segs[1].total < 140, JSON.stringify(segs));
      rule("on a phone the knob sits on the selected segment and the controls fit their bar", segs.length === 2 && segs.every((sg) => { const on = sg.items.find((b) => b.on); return on && Math.abs(sg.knobL - on.l) <= 2 && Math.abs(sg.knobW - on.w) <= 2; }) && await w.page.evaluate(() => { const bar = document.querySelector("#m-volmap .vm-bar"); return bar.scrollWidth <= bar.clientWidth + 1; }), JSON.stringify(segs));
      return w.errors;
    } finally { await w.close(); }
  },
  async follows(mutate, rule) {
    const w = await world({ mutate });
    try {
      await settle(w.page);
      const pageExp = await w.page.evaluate((card) => { const g = window.FlowsUI.tickerGlance.model; const xp = g.expiries(card, window.FlowsQuant); return xp && xp.rows ? g.defaultExpiry(xp.rows) : null; }, CARD);
      const other = MODEL.rows.find((r) => r.sd !== null && r.expiry !== pageExp);
      await w.page.evaluate((iso) => document.dispatchEvent(new CustomEvent("ft:expiry", { bubbles: true, detail: { expiry: iso, source: "surface" } })), other.expiry);
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      if (!f.vm) { rule("the map is drawn after the page's expiry moved", false); return w.errors; }
      rule("a map opened after the reader picked another expiry on the page names that expiry", f.read.startsWith(dayOf(other.expiry) + " · " + other.dte + "d: at the money " + pct(other.atm)) && f.sel === 0, f.read);
      return w.errors;
    } finally { await w.close(); }
  },
  async strange(mutate, rule) {
    const w = await world({ mutate });
    try {
      await settle(w.page);
      const pageExp = await w.page.evaluate((card) => { const g = window.FlowsUI.tickerGlance.model; const xp = g.expiries(card, window.FlowsQuant); return xp && xp.rows ? g.defaultExpiry(xp.rows) : null; }, CARD);
      await w.page.evaluate(() => document.dispatchEvent(new CustomEvent("ft:expiry", { bubbles: true, detail: { expiry: "2031-01-17", source: "surface" } })));
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      const first = MODEL.rows.find((r) => r.expiry === pageExp && r.sd !== null) || openingRow(MODEL);
      rule("an expiry the map has no row for leaves the line on the page's own", f.vm === true && f.read.startsWith(dayOf(first.expiry) + " · " + first.dte + "d: at the money"), f.read);
      return w.errors;
    } finally { await w.close(); }
  },
  async eventLate(mutate, rule) {
    const cardX = JSON.parse(JSON.stringify(CARD_X));
    cardX.term.eventExpiry = "2028-01-21";
    const w = await world({ mutate, cardX });
    try {
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      if (!f.vm) { rule("the map is drawn with the report's expiry past the last row", false); return w.errors; }
      rule("a report whose expiry lies past the last mapped one says it falls after it, with no date", f.foot.includes("The next report falls after the last expiry mapped.") && !/\(/.test(f.foot.split("The next report")[1] || "") && !/is not mapped/.test(f.foot), f.foot);
      return w.errors;
    } finally { await w.close(); }
  },
  async eventShown(mutate, rule) {
    const cardX = JSON.parse(JSON.stringify(CARD_X));
    cardX.term.eventExpiry = MODEL.rows[1].expiry;
    const w = await world({ mutate, cardX });
    try {
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      if (!f.vm) { rule("the map is drawn with the report's expiry mapped", false); return w.errors; }
      rule("a report held by a mapped expiry draws no footnote about it", !/not mapped|falls after/.test(f.foot), f.foot);
      return w.errors;
    } finally { await w.close(); }
  },
  async dressed(mutate, rule) {
    const w = await world({ mutate, html: DESIGNED });
    try {
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      const lo = f.vm ? f.cells.find((c) => c.t === 0) : null, hi = f.vm ? f.cells.find((c) => c.t === 1) : null;
      rule("in the new design the same map is drawn in that design's tokens, readable on its ground", f.vm === true && !!lo && !!hi && lo.fill === f.cool && hi.fill === f.warm && f.clipped.length === 0 && f.textContrast >= 4.5 && f.overflow === false && f.cells.length === cellCount(MODEL));
      return w.errors;
    } finally { await w.close(); }
  },
  async bare(mutate, rule) {
    const w = await world({ mutate, cardX: null });
    try {
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      if (!f.vm) { rule("the map is drawn without the companion record", false); return w.errors; }
      rule("without the companion record the map is still drawn, and each missing tile is a dash with its reason", f.cells.length === cellCount(BARE) && JSON.stringify(f.tiles.map((t) => [t[0], t[1]])) === JSON.stringify(tileWant(BARE))
        && f.tiles.filter((t) => t[3]).length === 6 && f.tiles.filter((t) => t[3]).every((t) => t[1] === DASH && t[2] === VOLMAP_WHY.companion) && f.figs.filter((_, i) => i % 3 === 0).every((a, i) => a === (BARE.rows[i].atm === null ? DASH : pct(BARE.rows[i].atm))));
      return w.errors;
    } finally { await w.close(); }
  },
  async empty(mutate, rule) {
    const card = JSON.parse(JSON.stringify(CARD));
    card.engine.expiries = [];
    const w = await world({ mutate, card });
    try {
      await settle(w.page);
      const b = await w.page.evaluate(() => { const b = document.querySelector('#ftDock [data-mod="m-volmap"]'); return { off: b.getAttribute("aria-disabled"), title: b.title, module: !!document.getElementById("m-volmap") }; });
      rule("a card with no fitted expiry has no map, and the dock says why", b.off === "true" && b.title === "Not on this card: no fitted expiries to map." && b.module === false && w.asked.sheet === 0);
      return w.errors;
    } finally { await w.close(); }
  },
  async lost(mutate, rule) {
    const w = await world({ mutate, sheet: "missing" });
    try {
      await openMap(w);
      await drawn(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      rule("a sheet that cannot be loaded leaves a sentence, never an unstyled map", f.vm === false && f.busy === false && typeof f.unstyled === "string" && /could not load its styles/.test(f.unstyled));
      return w.errors.filter((e) => !/Failed to load resource/.test(e));
    } finally { await w.close(); }
  },
};

async function battery(mutate = {}) {
  const bad = [];
  const rule = (name, pass, detail) => { if (pass !== true) bad.push(name + (process.env.VOLMAP_SHOW && detail ? " [" + String(detail).slice(0, 200) + "]" : "")); };
  const ran = await Promise.all(Object.entries(WORLDS).map(([name, run]) => run(mutate, rule).then((errors) => ({ name, errors }), (error) => ({ name, failed: String(error && error.message ? error.message : error).split("\n")[0].slice(0, 160) }))));
  for (const r of ran) {
    if (r.failed) bad.push("the " + r.name + " world could not finish: " + r.failed);
    else if (r.errors.length) bad.push("a page error in the " + r.name + " world: " + r.errors[0].slice(0, 120));
  }
  return bad.sort();
}

eq(await battery(), [], "THE VOLATILITY MAP: every rule holds on the served files");

{
  ok(new RegExp(`data-defer="volmap" data-src="/assets/js/flows-ticker-volmap\\.js\\?v=\\d+" data-css="/assets/css/flows-ticker-volmap\\.css\\?v=\\d+" id="ftVolMap"`).test(PLAIN), "THE PAGE declares the map's deferred group with its sheet, for every member");
  const css = fs.readFileSync(path.join(ROOT, SHEET.slice(1)), "utf8");
  ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css) && !/\/\*/.test(css), "THE SHEET holds no colour literal and no comment");
}

const once = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error("planted build did not apply: " + JSON.stringify(from.slice(0, 60)) + " matched " + n + " times"); return src.replace(from, () => to); };
const PLANTS = [
  ["the sheet is never asked for", { [SCRIPT]: (s) => once(s, 'document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));', "done(true);") }],
  ["the map is drawn before its sheet arrives", { [SCRIPT]: (s) => once(s, "    styled.then((ok) => {\n      if (S.dead || MAPS.get(host) !== api) return;", "    Promise.resolve(true).then((ok) => {\n      if (S.dead || MAPS.get(host) !== api) return;") }],
  ["a map drawn although its sheet failed", { [SCRIPT]: (s) => once(s, "onerror: () => done(false) }));", "onerror: () => done(true) }));") }],
  ["cells painted on a turned scale", { [SCRIPT]: (s) => once(s, 'style: { "--t": String(t.level), "--u": String(t.skew) }', 'style: { "--t": String(1 - t.level), "--u": String(t.skew) }') }],
  ["cells drawn beyond the quoted strikes", { [SCRIPT]: (s) => once(s, "row.iv[j] = inside ? fin(readers.sliceVolK(slice, k)) : null;", "row.iv[j] = fin(readers.sliceVolK(slice, k));") }],
  ["the ramp's rule lost from the sheet", { [SHEET]: (s) => once(s, '.vm[data-ink="level"] .vm-c { fill: color-mix(in oklab, var(--vm-warm) calc(var(--t) * 100%), var(--vm-cool)); }', "") }],
  ["Skew painted with the level ramp", { [SHEET]: (s) => once(s, '.vm[data-ink="skew"] .vm-c.is-over { fill: color-mix(in oklab, var(--vm-over) calc(var(--u) * 100%), var(--vm-zero)); }', '.vm[data-ink="skew"] .vm-c.is-over { fill: var(--vm-zero); }') }],
  ["labels in the page's default size", { [SHEET]: (s) => once(s, ".vm-svg text { fill: var(--label-2); font: 11px var(--font-text); font-variant-numeric: tabular-nums; }", ".vm-svg text { fill: var(--label-2); }") }],
  ["the reading names the next column's strike", { [SCRIPT]: (s) => once(s, "const said = cellSaid(m.rows[i], j, m.z);", "const said = cellSaid(m.rows[i], Math.min(m.z.length - 1, j + 1), m.z);") }],
  ["the down arrow moves up", { [SCRIPT]: (s) => once(s, 'else if (e.key === "ArrowDown") i = S.sel ? step(rowsOk, i, 1) : i;', 'else if (e.key === "ArrowDown") i = S.sel ? step(rowsOk, i, -1) : i;') }],
  ["Escape leaves the cell read", { [SCRIPT]: (s) => once(s, 'else if (e.key === "Escape") { if (S.sel) { e.preventDefault(); e.stopPropagation(); S.sel = null; S.hover = null; paint(); } return; }', 'else if (e.key === "Escape") { if (S.sel) { e.preventDefault(); e.stopPropagation(); } return; }') }],
  ["the sheet closes under a cell that is being read", { [SCRIPT]: (s) => once(s, 'if (S.sel) svg.setAttribute("data-esc", "first"); else svg.removeAttribute("data-esc");', "") }],
  ["a map that never gives Escape back to the sheet", { [SCRIPT]: (s) => once(s, 'if (S.sel) svg.setAttribute("data-esc", "first"); else svg.removeAttribute("data-esc");', 'svg.setAttribute("data-esc", "first");') }],
  ["a toggle that hides nothing", { [SCRIPT]: (s) => once(s, 'if (S.levels) for (const l of L.levels) for (const run of l.runs)', 'for (const l of L.levels) for (const run of l.runs)') }],
  ["the axis switch that does not redraw", { [SCRIPT]: (s) => once(s, '(i) => { S.view = i === 0 ? "cone" : "grid"; S.sel = S.hover = null; paint(); }, 0);', '(i) => { S.sel = S.hover = null; paint(); }, 0);') }],
  ["the table without its last row", { [SCRIPT]: (s) => once(s, 'h("tbody", null, m.rows.map((r) => h("tr", null,', 'h("tbody", null, m.rows.slice(0, -1).map((r) => h("tr", null,') }],
  ["a tile that prints a share as a price", { [SCRIPT]: (s) => once(s, '    if (t.unit === "vol") return F.pct(t.value, 1);', '    if (t.unit === "vol") return F.px(t.value, 1);') }],
  ["a missing tile printed as zero", { [SCRIPT]: (s) => once(s, "    if (t.value === null) return DASH;\n    if (t.unit === \"vol\")", "    if (t.value === null) return F.pct(0, 1);\n    if (t.unit === \"vol\")") }],
  ["the short gamma cells drawn as long", { [SCRIPT]: (s) => once(s, 'class: "vm-dot " + (d.long ? "is-long" : "is-short")', 'class: "vm-dot is-long"') }],
  ["a row with no curve left unexplained", { [SCRIPT]: (s) => once(s, "if (R.word) s(\"text\", { class: \"vm-why\", x: R.word.x, y: R.mid + 4, \"text-anchor\": R.word.anchor, text: WORD[r.state] || WORD.none }, gWord).append(s(\"title\", { text: r.why || \"\" }));", "if (R.word) s(\"text\", { class: \"vm-why\", x: R.word.x, y: R.mid + 4, \"text-anchor\": R.word.anchor, text: \"\" }, gWord).append(s(\"title\", { text: r.why || \"\" }));") }],
  ["a word drawn at another anchor than the layout's", { [SCRIPT]: (s) => once(s, "if (R.word) s(\"text\", { class: \"vm-why\", x: R.word.x, y: R.mid + 4, \"text-anchor\": R.word.anchor, text: WORD[r.state] || WORD.none }, gWord).append(s(\"title\", { text: r.why || \"\" }));", "if (R.word) s(\"text\", { class: \"vm-why\", x: R.word.x, y: R.mid + 4, \"text-anchor\": \"middle\", text: WORD[r.state] || WORD.none }, gWord).append(s(\"title\", { text: r.why || \"\" }));") }],
  ["a word drawn under the dots, with no group of its own", { [SCRIPT]: (s) => once(s, "if (R.word) s(\"text\", { class: \"vm-why\", x: R.word.x, y: R.mid + 4, \"text-anchor\": R.word.anchor, text: WORD[r.state] || WORD.none }, gWord).append(s(\"title\", { text: r.why || \"\" }));", "if (R.word) s(\"text\", { class: \"vm-why\", x: R.word.x, y: R.mid + 4, \"text-anchor\": R.word.anchor, text: WORD[r.state] || WORD.none }, gRows).append(s(\"title\", { text: r.why || \"\" }));") }],
  ["a word with no halo", { [SHEET]: (s) => once(s, ".vm-svg .vm-why { fill: var(--label-2); paint-order: stroke; stroke: var(--surface-1); stroke-width: 3px; stroke-linejoin: round; }", ".vm-svg .vm-why { fill: var(--label-2); }") }],
  ["the narrow-container padding rule removed", { [SHEET]: (s) => once(s, "@container mod (max-width: 460px) { .vm-bar .ui-seg .ui-seg-i { padding: 0 10px; } }\n", "") }],
  ["equal columns kept", { [SHEET]: (s) => once(s, ".vm-bar .ui-seg { grid-auto-columns: auto; }\n", "") }],
  ["the dock offers a map the card cannot draw", { [TICKER_JS]: (s) => once(s, 'if (!UI.defer || !$("ftVolMap") || !engine || !Array.isArray(engine.expiries) || !engine.expiries.length) return;', 'if (!UI.defer || !$("ftVolMap")) return;') }],
  ["the reading line ignores the page's expiry", { [SCRIPT]: (s) => once(s, "const restRow = (m, want) => m.rows.find((r) => r.expiry === want && r.sd !== null) || ", "const restRow = (m, want) => ") }],
  ["the map never keeps the page's expiry reader", { [SCRIPT]: (s) => once(s, 'want: typeof raw.expiry === "function" ? raw.expiry : null,', "want: null,") }],
  ["a report's expiry before the last mapped one called after it", { [SCRIPT]: (s) => once(s, "lastDay !== null && m.event.expiry < lastDay ? ", "false ? ") }],
  ["a map that asks the server for numbers", { [SCRIPT]: (s) => once(s, "  function mount(host, raw) {\n", "  function mount(host, raw) {\n    fetch(\"/api/flows/hist?t=AAPL\").catch(() => null);\n") }],
  ["the page declares no sheet", { html: (h) => h }],
];
PLANTS[PLANTS.length - 1][1] = { [SCRIPT]: (s) => once(s, "const href = holder ? holder.getAttribute(\"data-css\") : null;", "const href = null;") };
for (const [title, mutate] of PLANTS) {
  planted++;
  const bad = await battery(mutate);
  ok(bad.length > 0 && !bad.some((b) => / could not finish: /.test(b) || /^a page error /.test(b)), "PLANTED WRONG BUILD, " + title + ": a rule fails, and no world breaks (" + (bad.join(" | ") || "none") + ")");
  if (process.env.VOLMAP_SHOW) console.log("  " + title + " -> " + bad.join(" | "));
}

await browser.close();
console.log(`✓ flows-volmap-render: ${checks} assertions, ${planted} planted wrong builds each failed — the volatility map on the real ticker page in Chromium with no server: its sheet asked for once and applied before the map is drawn, one cell for every cell of the model and none beyond the quoted strikes, each cell in the model's own tone and at the layout's place, both axes and both colourings, the levels, the gamma cells and the side columns, the tiles, the reading by keyboard and pointer, the table, a phone, the new design, a card with no companion record, a card with no fitted expiry and a sheet that cannot be loaded`);
