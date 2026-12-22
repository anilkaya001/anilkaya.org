import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { alertsFixture, universeFixture, NAMES } from "./lib/market-fixtures.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const near = (a, b, msg) => { assert.ok(Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-9), msg + ` (${a} against ${b})`); checks++; };
const MAP = "/assets/js/flows-net-map.js";
const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-net-map.js"), "utf8");

const KIND = { ca: "Calls · ask side", pb: "Puts · bid side", pa: "Puts · ask side", cb: "Calls · bid side" };
const SECTOR_OF = new Map(NAMES.map((n) => [n[0], n[1] || "No sector in the universe"]));
const LEAN = { ca: "Bullish", pb: "Bullish", cb: "Bearish", pa: "Bearish" };

function expectedOf(alerts) {
  const kinds = { ca: 0, pb: 0, pa: 0, cb: 0 };
  const byName = new Map(), bySector = new Map(), byLean = { Bullish: 0, Bearish: 0 }, byFlag = new Map();
  let total = 0, flagged = 0, windows = 0;
  const paths = new Map();
  for (const r of alerts.rows) {
    if (!(r.prem > 0)) continue;
    windows++;
    flagged += r.prem;
    byFlag.set(r.t, (byFlag.get(r.t) || 0) + r.prem);
    const a = r.askPrem || 0, b = r.bidPrem || 0;
    const k = a + b > r.prem ? r.prem / (a + b) : 1;
    const parts = [[r.cp === "C" ? "ca" : "pa", a * k], [r.cp === "C" ? "cb" : "pb", b * k]];
    for (const [kind, v] of parts) {
      if (!(v > r.prem * 1e-9)) continue;
      kinds[kind] += v;
      total += v;
      byName.set(r.t, (byName.get(r.t) || 0) + v);
      const sec = SECTOR_OF.get(r.t);
      bySector.set(sec, (bySector.get(sec) || 0) + v);
      byLean[LEAN[kind]] += v;
      const key = kind + "|" + sec + "|" + r.t + "|" + LEAN[kind];
      paths.set(key, (paths.get(key) || 0) + v);
    }
  }
  return { total, flagged, windows, kinds, byName, byFlag, bySector, byLean, paths: [...paths.entries()].sort((x, y) => y[1] - x[1]) };
}

async function sceneOf(page) {
  return page.evaluate(() => {
    const api = window.FlowsUI.netMap.of(document.getElementById("mkNet"));
    const sc = api.scene();
    const M = api.model();
    const labels = {};
    for (const g of document.querySelectorAll("#mkNet .nm-chip")) {
      const lb = g.querySelector(".nm-lb"), fg = g.querySelector(".nm-fg");
      labels[g.dataset.id] = { label: lb.textContent, fig: fg.textContent, aria: g.getAttribute("aria-label"), title: g.querySelector("title").textContent, lbw: lb.getComputedTextLength(), fgw: fg.getComputedTextLength(), two: lb.getAttribute("y") !== fg.getAttribute("y"), other: g.classList.contains("is-other") };
    }
    return { sc, labels, total: M.total, layers: M.layers.map((l) => l.map((n) => ({ id: n.id, v: n.v, label: n.label, full: n.full || null, members: n.members, share: n.share }))), read: api.readout() };
  });
}

async function audit(page, exp, label) {
  const bad = [];
  const { sc, labels, total, layers, read } = await sceneOf(page);
  const note = (m) => bad.push(label + ": " + m);
  if (Math.abs(total - exp.total) > 1e-6 * exp.total) note("total premium is not the independent sum");
  layers.forEach((l, i) => { const s = l.reduce((a, n) => a + n.v, 0); if (Math.abs(s - exp.total) > 1e-6 * exp.total) note("layer " + i + " does not sum to the total"); });
  for (const n of layers[2]) {
    if (n.id === "n:~") continue;
    const t = n.id.slice(2);
    if (Math.abs(n.v - exp.byName.get(t)) > 1e-6 * n.v) note("name " + t + " is not its independent sum");
    if (!labels["n:" + t] || labels["n:" + t].label !== t) note("name chip " + t + " is not labelled with its ticker");
  }
  const kept = layers[2].filter((n) => n.id !== "n:~").length;
  const top = [...exp.byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, kept).map((e) => e[0]);
  if (JSON.stringify(layers[2].filter((n) => n.id !== "n:~").map((n) => n.id.slice(2))) !== JSON.stringify(top)) note("the names kept are not the largest by premium, in order");
  const other = layers[2].find((n) => n.id === "n:~");
  if (exp.byName.size > kept) {
    if (!other) note("names beyond the cap have no Other chip");
    else {
      if (other.members.length !== exp.byName.size - kept) note("Other names does not list every folded name");
      const rest = [...exp.byName.entries()].filter((e) => !top.includes(e[0])).reduce((a, e) => a + e[1], 0);
      if (Math.abs(other.v - rest) > 1e-6 * rest) note("Other names is not the sum of the folded names");
    }
  }
  const kindVals = Object.entries(exp.kinds).filter((e) => e[1] > 0);
  eqCheck(layers[1].map((n) => Math.round(n.v)).sort((a, b) => a - b), kindVals.map((e) => Math.round(e[1])).sort((a, b) => a - b), () => note("the side chips are not the five independent side sums"));
  for (const [k, v] of kindVals) { const c = labels["i:" + k]; if (!c || c.label !== KIND[k]) note("side chip " + k + " is not labelled '" + KIND[k] + "'"); else void v; }
  const leanVals = Object.entries(exp.byLean).filter((e) => e[1] > 0);
  eqCheck(layers[3].map((n) => Math.round(n.v)).sort((a, b) => a - b), leanVals.map((e) => Math.round(e[1])).sort((a, b) => a - b), () => note("the lean chips are not the independent lean sums"));
  const secVals = [...exp.bySector.values()].sort((a, b) => b - a);
  const named = layers[0].filter((n) => n.id !== "s:~");
  const expTop = secVals.slice(0, named.length).map(Math.round).sort((a, b) => a - b);
  eqCheck(named.map((n) => Math.round(n.v)).sort((a, b) => a - b), expTop, () => note("the sector chips are not the largest independent sector sums"));
  for (const n of named) {
    const c = labels[n.id];
    if (n.full && n.full !== n.label && !(c.label === n.full || c.label === n.label)) note("sector chip " + n.id + " carries neither its full nor its short name");
    if (n.full && n.full !== n.label && c.label === n.label && !c.title.includes(n.full)) note("sector chip " + n.id + " is abbreviated with no full name in its title");
  }
  for (const [id, c] of Object.entries(labels)) {
    const node = sc.chips.find((x) => x.id === id);
    if (!c.label || !c.fig) note("chip " + id + " has no label or no figure");
    if (!/^\$?[\d.,]+[KMB]?|—/.test(c.fig) || !/%|<1%/.test(c.fig)) note("chip " + id + " figure lacks a dollar amount and a share: " + c.fig);
    const node2 = layers.flat().find((n) => n.id === id);
    const frac = node2.v / exp.total;
    const want = frac > 0 && frac < 0.005 ? "<1%" : Math.round(frac * 100) + "%";
    if (!c.fig.endsWith(want)) note("chip " + id + " prints a share of " + c.fig + " where the independent share is " + want);
    if (!c.aria || !c.aria.includes(c.label.replace(/ \(\d+\)$/, "")) || !/%/.test(c.aria)) note("chip " + id + " has no complete accessible name");
    const room = node.w - 18;
    const need = c.two ? Math.max(c.lbw, c.fgw) : c.lbw + c.fgw + 8;
    if (need > room + 0.5) note("chip " + id + " text is wider than its chip (" + Math.round(need) + " against " + Math.round(room) + ")");
    if (c.other && !/folds in/.test(c.aria)) note("Other chip " + id + " does not say what it folds in");
  }
  const byLayer = new Map();
  for (const c of sc.chips) { if (!byLayer.has(c.layer)) byLayer.set(c.layer, []); byLayer.get(c.layer).push(c); }
  for (const [, cs] of byLayer) {
    cs.sort((a, b) => a.y - b.y);
    for (let i = 0; i < cs.length; i++) {
      if (cs[i].y < 22 || cs[i].y + cs[i].h > sc.h + 0.5 || cs[i].x < -0.5 || cs[i].x + cs[i].w > sc.w + 0.5) note("chip " + cs[i].id + " leaves the scene");
      if (i && cs[i].y < cs[i - 1].y + cs[i - 1].h - 0.01) note("chips " + cs[i - 1].id + " and " + cs[i].id + " overlap");
    }
  }
  if (!sc.phone) {
    const xs = [...new Set(sc.chips.map((c) => Math.round(c.x)))].sort((a, b) => a - b);
    if (xs.length !== 4) note("the scene has " + xs.length + " columns, not four");
    for (const b of sc.bands) {
      const want = Math.max(1.4, b.v * sc.k);
      if (Math.abs(b.w - want) > 1e-6) note("band " + b.a + " to " + b.b + " is not drawn at its premium");
    }
  }
  if (!/ of \$[\d.,]+[KMB]? sided premium, \d+%|<1%/.test(read) || !/ from /.test(read) || !/ to /.test(read) || !/window/.test(read) || !/convention/.test(read)) note("the readout does not state share, from, to, windows and the convention: " + read);
  const topName = layers[2][0];
  if (topName && topName.id !== "n:~") {
    const fault = sectorShareFault(read, topName.id.slice(2), layers, exp);
    if (fault) note(fault);
    const ff = await flaggedFault(page, read, topName.id.slice(2), exp);
    if (ff) note(ff);
  }
  if (exp.byLean) {
    const stats = await page.evaluate(() => document.querySelector("#mkNet .nm-stats").textContent);
    const F = exp.flagged, bull = exp.byLean.Bullish, bear = exp.byLean.Bearish;
    const lo = Math.floor((bull / F) * 100 + 1e-9), hi = Math.ceil(((F - bear) / F) * 100 - 1e-9);
    const blo = Math.floor((bear / F) * 100 + 1e-9), bhi = Math.ceil(((F - bull) / F) * 100 - 1e-9);
    if (!stats.includes(lo + "\u2013" + hi + "% bullish") || !stats.includes(blo + "\u2013" + bhi + "% bearish")) note("the stats line does not print the lean as a range from the sided premium: " + stats);
    if (!stats.includes("sided of") || !stats.includes(Math.round((exp.total / F) * 100) + "%")) note("the stats line does not print the sided coverage: " + stats);
    if (/unsided|unattributed/i.test(stats)) note("the stats line names an unsided bucket");
    if (!stats.includes("bearish of all flagged")) note("the stats line does not name the base of the lean range: " + stats);
  }
  return bad;
}
async function sideFaults(page, exp) {
  const bad = [];
  const FAMILY = { ca: ["ca", "cb", "calls"], cb: ["ca", "cb", "calls"], pa: ["pa", "pb", "puts"], pb: ["pa", "pb", "puts"] };
  const ids = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-chip")].map((g) => g.dataset.id));
  for (const k of Object.keys(FAMILY)) {
    if (!ids.includes("i:" + k)) continue;
    await page.click(`#mkNet .nm-chip[data-id="i:${k}"]`);
    const read = await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent);
    const [a, b, word] = FAMILY[k];
    const both = exp.kinds[a] > 0 && exp.kinds[b] > 0;
    const total = exp.kinds[a] + exp.kinds[b];
    const share = Math.round((total / exp.total) * 100) + "%";
    const money = await page.evaluate((v) => window.FlowsUI.F.money(v), total);
    const clause = word + " on both sides " + money + ", " + share;
    if (both && !read.includes(clause)) bad.push("the readout of " + k + " lacks '" + clause + "': " + read);
    if (!both && read.includes(" on both sides ")) bad.push("the readout of " + k + " gives a both-sides total though one side is absent: " + read);
    if (both && read.indexOf(clause) > read.indexOf(" from ")) bad.push("the both-sides clause of " + k + " comes after where the premium goes from: " + read);
  }
  if (ids.includes("n:~") || ids.some((i) => i.startsWith("n:"))) {
    const id = ids.find((i) => i.startsWith("n:") && i !== "n:~");
    await page.click(`#mkNet .nm-chip[data-id="${id}"]`);
    if ((await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent)).includes(" on both sides ")) bad.push("a name's readout carries a both-sides total");
  }
  return bad;
}
async function showAllFaults(page, label, tall) {
  const r = await page.evaluate(() => {
    const st = document.querySelector("#mkNet .nm-stage"), b = st && st.querySelector(".nm-link");
    if (!st) return { none: true };
    const sr = st.getBoundingClientRect(), br = b ? b.getBoundingClientRect() : null;
    return { link: Boolean(b), top: br ? br.top - sr.top : null, bottom: br ? sr.bottom - br.bottom : null, h: br ? br.height : null, scroll: st.scrollTop, rows: st.querySelectorAll(".nm-tbl tbody tr").length, all: b ? Number((/\d+/.exec(b.textContent) || [0])[0]) : null };
  });
  const bad = [];
  if (r.none) return [label + ": no stage"];
  if (r.link && (r.bottom < -0.5 || r.top < -0.5)) bad.push(label + ": Show all is cut by the stage (" + Math.round(r.top) + " from the top, " + Math.round(r.bottom) + " from the bottom)");
  if (r.scroll !== 0) bad.push(label + ": the stage scrolled by itself");
  if (r.link && tall && r.h < 43.5) bad.push(label + ": the touch button is " + r.h + " px tall");
  if (r.rows === 0) bad.push(label + ": the table has no row, " + (r.link ? "only a Show all" : "and no Show all"));
  return bad;
}
const eqCheck = (a, b, fail) => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(); };

function sectorShareFault(read, t, layers, exp) {
  const raw = (NAMES.find((n) => n[0] === t) || [])[1];
  const has = /(\d+% of |the only name in )[^\u2014]*\(\$[\d.,]+[KMB]?\)/.test(read);
  if (!raw) return has ? "readout of " + t + " gives a sector share where it has no sector chip: " + read : null;
  const secV = exp.bySector.get(raw);
  const node = layers[0].find((n) => n.id !== "s:~" && Math.abs(n.v - secV) <= 1e-6 * secV);
  if (!node) return has ? "readout of " + t + " gives a sector share though its sector is folded: " + read : null;
  const frac = exp.byName.get(t) / secV;
  const want = frac > 0 && frac < 0.005 ? "<1%" : Math.round(frac * 100) + "%";
  const only = Math.abs(exp.byName.get(t) - secV) <= 1e-6 * secV;
  const head = (only ? "the only name in " : want + " of ") + (node.full || node.label) + " (";
  return read.includes(head) && read.indexOf(head) < read.indexOf(" from ") ? null : "readout of " + t + " lacks its share of its sector, " + head + "...): " + read;
}

async function flaggedFault(page, read, t, exp) {
  const fl = exp.byFlag.get(t), v = exp.byName.get(t);
  if (!(fl > 0)) return null;
  const mon = await page.evaluate((x) => window.FlowsUI.F.money(x), fl);
  const frac = v / fl;
  const want = frac > 0 && frac < 0.005 ? "<1%" : Math.round(frac * 100) + "%";
  if (fl > v * 1.000001) return read.includes(mon + " flagged, " + want + " sided") && read.indexOf(" flagged, ") < read.indexOf(" from ") ? null : "readout of " + t + " lacks '" + mon + " flagged, " + want + " sided': " + read;
  return read.includes(" flagged, ") ? "readout of " + t + " has a flagged clause though every window is sided: " + read : null;
}

async function legendOf(page) {
  return page.evaluate(() => document.querySelector("#mkNet .nm-legend").textContent);
}

async function focusFaults(page, id, viewport) {
  const bad = [];
  const sel = `#mkNet .nm-chip[data-id="${id}"]`;
  const held = () => page.evaluate((q) => {
    const a = document.activeElement, was = window.__nmHeld, now = document.querySelector(q);
    return { id: a && a.dataset ? a.dataset.id || null : null, tag: a ? a.tagName : null, fresh: Boolean(now) && now !== was, same: a === now };
  }, sel);
  const hold = () => page.evaluate((q) => { const el = document.querySelector(q); el.focus(); window.__nmHeld = el; return document.activeElement === el; }, sel);
  if (!(await hold())) return ["the chip " + id + " does not take focus"];
  await page.evaluate(() => { const api = window.FlowsUI.netMap.of(document.getElementById("mkNet")); api.view("map"); });
  let h = await held();
  if (!h.fresh) bad.push("a repaint did not redraw the chips, so the check proves nothing");
  if (h.id !== id || !h.same) bad.push("a repaint dropped focus from " + id + " to " + (h.id || h.tag));
  for (const dw of [-24, 0]) {
    await hold();
    await page.setViewportSize({ width: viewport.width + dw, height: viewport.height });
    const redrawn = await page.waitForFunction((q) => { const now = document.querySelector(q); return Boolean(now) && now !== window.__nmHeld; }, sel, { timeout: 8000 }).then(() => true, () => false);
    if (!redrawn) { bad.push("a resize of " + dw + " px did not rebuild the network"); continue; }
    h = await held();
    if (h.id !== id || !h.same) bad.push("a rebuild after a resize dropped focus from " + id + " to " + (h.id || h.tag));
  }
  return bad;
}

const browser = await launch();
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
const KEEPER = "/assets/js/flows-focus-keep.js";
const CONTROL = "/assets/js/flows-popout.js", HOST_CSS = "body[data-flows-page=\"network\"] .flows-main { display: flex; flex-direction: column; height: 100dvh; min-height: 0; box-sizing: border-box; } .pn { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 12px; } .pn-head { flex: none; margin: 0; } .pn-mod { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; } .pn-mod > .ui-mod-h { flex: none; } .pn-host { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; } .pn-host > .nm { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; } .pn-host .nm-bar, .pn-host .nm-read, .pn-host .nm-legend { flex: none; } .pn-host .nm-stage { flex: 1 1 auto; min-height: 0; } .mk-pop { margin-inline-start: 8px; padding: 4px 12px; border: 1px solid var(--label-3); border-radius: 999px; background: none; color: var(--label-1); font: inherit; font-size: 12px; line-height: 1.2; cursor: pointer; } a.mk-pop { display: inline-flex; align-items: center; text-decoration: none; } .mk-pop[hidden] { display: none; } .mk-pop:focus-visible { outline: 2px solid var(--accent-ink); outline-offset: 2px; } @media (pointer: coarse) { .mk-pop { min-width: 44px; min-height: 44px; } }";
const HOST_JS = `(() => {
  "use strict";
  const host = document.getElementById("mkNet"), get = (p) => fetch(p).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  const load = (src) => new Promise((done, lost) => { const s = document.createElement("script"); s.src = src; s.onload = done; s.onerror = lost; document.head.append(s); });
  load("/assets/js/flows-net.js").then(() => load("/assets/js/flows-net-map.js")).then(() => get("/api/flows/universe?cols=t,sec")).then((sectors) => {
    const map = window.FlowsUI.netMap.mount(host, { sectors });
    get("/api/flows/flowalerts").then((a) => { if (a.status === "pending") map.take(null, { state: "pending", reason: "The pipeline has not published the flagged windows yet." }); else map.take(a, { state: "ok" }); }).catch((e) => map.take(null, { state: "unavailable", reason: "The flagged windows could not be loaded (" + e.message + ")." }));
  });
})();`;
function hostPage() {
  const html = PAGES.networkPage({ username: "test" }), from = html.indexOf('<div class="pn'), to = html.indexOf('<i hidden data-defer="net"');
  if (from < 0 || to < from || !html.includes("</head>")) throw new Error("the page the host is cut from moved");
  return html.slice(0, from).replace("</head>", '<link rel="stylesheet" href="/assets/css/flows-net-map.css"><style>' + HOST_CSS + "</style></head>")
    + '<div class="pn" id="pn"><header class="flows-head pn-head"><h1 id="fxTitle">Flow network</h1></header><section class="ui-card ui-mod pn-mod" id="pnNet" aria-labelledby="pnNetT"><header class="ui-mod-h"><h2 class="ui-mod-t" id="pnNetT">Flagged premium</h2><span class="ui-mod-sp"></span></header><div class="pn-host" id="mkNet"></div></section></div>'
    + html.slice(to).replace(/<i hidden data-defer=[^>]*><\/i>/g, "");
}

async function openMap(browser, { viewport = { width: 1440, height: 820 }, coarse = false, alerts = alertsFixture(), universe = universeFixture(), alertsStatus = 200, patch = null } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: coarse, isMobile: coarse, reducedMotion: "no-preference" }), page = await context.newPage(), errors = [], json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  page.on("pageerror", (e) => errors.push(String(e)));
  const html = hostPage();
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === KEEPER) return route.fulfill({ body: "", contentType: MIME[".js"] });
    if (u.pathname === CONTROL) return route.fulfill({ body: HOST_JS, contentType: MIME[".js"] });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      const edits = (patch && patch[u.pathname]) || [];
      if (!edits.length) return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
      let src = fs.readFileSync(f, "utf8");
      for (const [from, to] of edits) { if (!src.includes(from)) throw new Error("mutant anchor missing: " + from); src = src.replaceAll(from, to); }
      return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
    }
    if (u.pathname.startsWith("/api/rt/")) return json(route, { error: { code: "rt_off", message: "off" } }, 404);
    if (u.pathname === "/api/flows/flowalerts") return json(route, alertsStatus === 200 ? alerts : {}, alertsStatus);
    if (u.pathname === "/api/flows/universe") return json(route, universe);
    if (u.pathname.startsWith("/api/")) return json(route, { status: "pending", rows: [] });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto("https://example.test/flows/network/");
  await page.waitForFunction(() => { const own = window.FlowsUI && window.FlowsUI.netMap && window.FlowsUI.netMap.of(document.getElementById("mkNet")); return own && document.querySelector("#mkNet .nm-chip, #mkNet .nm-empty"); }, null, { timeout: 20000 });
  return { context, page, errors };
}
const ALERTS = alertsFixture({ n: 170, seed: 23 });
const EXP = expectedOf(ALERTS);
const TOP_NAME = [...EXP.byName.entries()].sort((a, b) => b[1] - a[1])[0][0];

async function tableLead(page) {
  return page.evaluate((nm) => {
    const rows = [...document.querySelectorAll("#mkNet .nm-stage .nm-tbl tbody tr")];
    const marked = rows.map((r) => r.classList.contains("is-sel"));
    return {
      prefix: marked.length > 0 && marked[0] && /^(true,)*(false,)*$/.test(marked.join(",") + ","),
      named: rows.some((r, i) => marked[i]) && rows.every((r, i) => !marked[i] || r.children[2].textContent.startsWith(nm)),
      current: rows.every((r, i) => (r.getAttribute("aria-current") === "true") === marked[i]),
    };
  }, TOP_NAME);
}

async function dialogFaults(page) {
  const d = await page.evaluate(() => { const n = document.querySelector("#mkNet dialog[open]"), r = n.getBoundingClientRect(); return { dx: r.left + r.width / 2 - innerWidth / 2, dy: r.top + r.height / 2 - innerHeight / 2, bg: getComputedStyle(n).backgroundColor }; });
  const out = [];
  if (Math.abs(d.dx) > 2 || Math.abs(d.dy) > 2) out.push(`off centre by ${Math.round(d.dx)}, ${Math.round(d.dy)}`);
  if (!/^rgb\(/.test(d.bg)) out.push(`background ${d.bg} is not opaque`);
  return out;
}

const moneyOf = (t) => {
  const m = /^\$([\d.,]+)([KMB]?)/.exec(t.trim());
  if (!m) return NaN;
  return Number(m[1].replace(/,/g, "")) * ({ "": 1, K: 1e3, M: 1e6, B: 1e9 })[m[2]];
};
const KIND_OF = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k]));
const RAW_OF = (cell) => (cell.startsWith("Index funds") ? "No sector in the universe" : cell);

async function toView(page, view, chip) {
  await page.click("#mkNet .nm-seg button[data-view='map']");
  if (chip) await page.click(`#mkNet .nm-chip[data-id="${chip}"]`);
  if (view === "table") await page.click("#mkNet .nm-seg button[data-view='table']");
}

async function captionFaults(page) {
  const bad = [];
  const cases = [["n:" + TOP_NAME, TOP_NAME], ["i:ca", KIND.ca], ["s:fund", "Index funds"]];
  const RAW = new Set([...SECTOR_OF.values()]);
  const aliased = await page.evaluate(() => window.FlowsUI.netMap.of(document.getElementById("mkNet")).model().layers[0].filter((n) => n.id !== "s:~" && n.full && n.full !== n.label).map((n) => [n.id, n.full]));
  for (const [id, full] of aliased) if (RAW.has(full)) cases.push([id, full]);
  if (!aliased.some(([, full]) => RAW.has(full))) bad.push("the fixture has no sector chip whose model label differs from the feed's name");
  for (const [chip, word] of cases) {
    await toView(page, "table", chip);
    const t = await page.evaluate(() => {
      const tbl = document.querySelector("#mkNet .nm-stage .nm-tbl");
      const cap = tbl.querySelector("caption");
      const stage = document.querySelector("#mkNet .nm-stage");
      const rows = [...tbl.querySelectorAll("tbody tr")];
      return { cap: cap ? cap.textContent : null, first: tbl.firstElementChild.tagName, pinned: rows.filter((r) => r.classList.contains("is-sel")).length, rows: rows.length, over: stage.scrollHeight - stage.clientHeight, capH: cap ? cap.getBoundingClientRect().height : 0, capOver: cap ? cap.scrollWidth - cap.clientWidth : 0, sh: document.documentElement.scrollHeight, ih: innerHeight };
    });
    const line = "Paths through " + word + " first, then by premium";
    if (t.cap !== line) bad.push("the table beside " + chip + " does not say its order: " + t.cap);
    if (t.first !== "CAPTION") bad.push("the caption is not the table's first child for " + chip);
    if (!(t.pinned > 0)) bad.push("no row of the table is pinned for " + chip);
    if (t.over > 1) bad.push("the table with its caption overflows the stage by " + t.over + " px for " + chip);
    if (t.sh > t.ih + 1) bad.push("the page scrolls with the caption for " + chip);
    if (t.cap && !(t.capH > 0)) bad.push("the caption has no height for " + chip);
    if (t.capOver > 1) bad.push("the caption runs past its box by " + t.capOver + " px for " + chip);
    if (t.cap && t.cap.split(/\s+/).length > 14) bad.push("the caption runs past 14 words for " + chip + ": " + t.cap);
    const more = await page.$("#mkNet .nm-stage .nm-link");
    if (more) {
      await more.click();
      await page.waitForSelector("#mkNet dialog[open] tbody tr");
      const lead = await page.evaluate(() => document.querySelector("#mkNet dialog[open]").textContent);
      if (!lead.includes(line + ".")) bad.push("the Show all lead does not carry the order line for " + chip);
      await page.keyboard.press("Escape");
    } else bad.push("no Show all for " + chip);
  }
  return bad;
}

async function linkFaults(page) {
  const bad = [];
  const href = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);
  await toView(page, "map", "n:" + TOP_NAME);
  let r = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-legend a.nm-link")].map((a) => [a.getAttribute("href"), a.textContent]));
  if (r.length !== 1 || r[0][0] !== href(TOP_NAME) || r[0][1] !== "Open " + TOP_NAME) bad.push("the legend row of " + TOP_NAME + " has no Open link: " + JSON.stringify(r));
  const took = await page.evaluate(() => { const a = document.querySelector("#mkNet .nm-legend a.nm-link"); if (!a) return false; a.focus(); return document.activeElement === a; });
  if (!took) bad.push("the Open link does not take focus");
  for (const id of ["i:ca", "s:fund", "n:~"]) {
    await toView(page, "map", "n:" + TOP_NAME);
    await page.click('#mkNet .nm-chip[data-id="' + id + '"]');
    r = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-legend a, #mkNet .nm-read a")].map((a) => a.textContent));
    if (r.length) bad.push("the readout of " + id + " carries a ticker link: " + r.join(","));
    if (id === "n:~" && !(await page.$("#mkNet .nm-read button.nm-link"))) bad.push("Other names lost its Show members button");
  }
  await toView(page, "table", "n:" + TOP_NAME);
  const cells = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-stage .nm-tbl tbody tr")].map((tr) => { const c = tr.children[2]; return { text: c.textContent, fold: Boolean(c.querySelector("button.nm-fold")), a: [...c.querySelectorAll("a")].map((x) => [x.getAttribute("href"), x.textContent]) }; }));
  for (const c of cells) {
    if (c.fold) { if (c.a.length) bad.push("a folded path row carries an anchor"); }
    else if (c.a.length !== 1 || c.a[0][1] !== c.text || c.a[0][0] !== href(c.text)) bad.push("the Name cell " + c.text + " is not a link to its ticker page: " + JSON.stringify(c.a));
  }
  if (!cells.some((c) => !c.fold)) bad.push("no unfolded path row to test");
  await toView(page, "map", "n:~");
  await page.click("#mkNet .nm-read button.nm-link");
  await page.waitForSelector("#mkNet dialog[open] tbody tr");
  const mem = await page.evaluate(() => [...document.querySelectorAll("#mkNet dialog[open] tbody tr")].map((tr) => ({ text: tr.children[0].textContent, a: [...tr.children[0].querySelectorAll("a")].map((x) => x.getAttribute("href")), second: tr.children[1].querySelectorAll("a").length })));
  if (!mem.length || mem.some((m) => m.a.length !== 1 || m.a[0] !== href(m.text) || m.second)) bad.push("the Show members list does not link every name: " + JSON.stringify(mem.slice(0, 2)));
  await page.keyboard.press("Escape");
  await toView(page, "table", "n:" + TOP_NAME);
  const more = await page.$("#mkNet .nm-stage .nm-link");
  if (!more) bad.push("no Show all to test");
  else {
    await more.click();
    await page.waitForSelector("#mkNet dialog[open] tbody tr");
    const all = await page.evaluate(() => [...document.querySelectorAll("#mkNet dialog[open] tbody tr")].map((tr) => { const c = tr.children[2]; return { text: c.textContent, fold: Boolean(c.querySelector("button.nm-fold")), a: [...c.querySelectorAll("a")].map((x) => x.getAttribute("href")), other: [...tr.children].filter((x, i) => i !== 2).some((x) => x.querySelector("a")) }; }));
    if (all.some((c) => c.other || (c.fold ? c.a.length : c.a.length !== 1 || c.a[0] !== href(c.text)))) bad.push("the All paths dialog does not link exactly its Name column");
    await page.keyboard.press("Escape");
  }
  await toView(page, "table", "n:~");
  const f2 = await page.$("#mkNet .nm-stage .nm-tbl .nm-fold");
  if (f2) {
    await f2.click();
    await page.waitForSelector("#mkNet dialog[open] tbody tr");
    const fr = await page.evaluate(() => [...document.querySelectorAll("#mkNet dialog[open] tbody tr")].map((tr) => ({ text: tr.children[0].textContent, a: [...tr.children[0].querySelectorAll("a")].map((x) => x.getAttribute("href")) })));
    if (!fr.length || fr.some((m) => m.a.length !== 1 || m.a[0] !== href(m.text))) bad.push("the folded names dialog does not link its names");
    await page.keyboard.press("Escape");
  }
  await toView(page, "map", null);
  const secChip = await page.$('#mkNet .nm-chip[data-id="s:~"]');
  if (secChip) await secChip.click();
  const sec = secChip ? await page.$("#mkNet .nm-read button.nm-link") : null;
  if (sec) {
    await sec.click();
    await page.waitForSelector("#mkNet dialog[open] tbody tr");
    if (await page.evaluate(() => document.querySelectorAll("#mkNet dialog[open] tbody a").length)) bad.push("a members list of sectors carries ticker links");
    await page.keyboard.press("Escape");
  }
  return bad;
}

async function resetFaults(page, top) {
  const bad = [];
  const read = () => page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent);
  const act = () => page.evaluate(() => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id || null : null));
  await toView(page, "map", "n:" + top);
  await page.click('#mkNet .nm-chip[data-id="i:ca"]');
  let r = await read();
  if (!r.startsWith(KIND.ca) || r.startsWith(top)) bad.push("a first click did not select Calls · ask side: " + r.slice(0, 40));
  await page.click('#mkNet .nm-chip[data-id="i:ca"]');
  r = await read();
  if (!r.startsWith(top)) bad.push("a second click on the selected chip did not return to the largest name: " + r.slice(0, 40));
  if ((await act()) !== "i:ca") bad.push("the second click moved focus off the chip: " + (await act()));
  await page.click("#mkNet .nm-seg button[data-view='table']");
  const first = await page.evaluate(() => { const tr = document.querySelector("#mkNet .nm-stage .nm-tbl tbody tr"); return [...tr.children].map((c) => c.textContent); });
  const topPath = EXP.paths.find(([k]) => k.split("|")[2] === top);
  const topKind = topPath[0].split("|")[0];
  if (first[2] !== top || first[1] !== KIND[topKind] || Math.abs(moneyOf(first[4]) - topPath[1]) > topPath[1] * 0.006) bad.push("the table does not lead with the largest path of " + top + ": " + first.join(" | "));
  await toView(page, "map", "n:" + top);
  await page.click('#mkNet .nm-chip[data-id="i:ca"]');
  await page.keyboard.press("Escape");
  r = await read();
  if (!r.startsWith(top)) bad.push("Escape on a selected chip did not return to the largest name: " + r.slice(0, 40));
  if ((await act()) !== "i:ca") bad.push("Escape moved focus off the chip: " + (await act()));
  await page.focus('#mkNet .nm-chip[data-id="n:' + top + '"]');
  await page.evaluate(() => { window.__esc = null; document.addEventListener("keydown", (e) => { if (e.key === "Escape") window.__esc = e.defaultPrevented; }, { once: true }); });
  await page.keyboard.press("Escape");
  const dp = await page.evaluate(() => window.__esc);
  if (dp !== false) bad.push("Escape on the default chip was swallowed (defaultPrevented " + dp + ")");
  await page.click('#mkNet .nm-chip[data-id="i:ca"]');
  await page.keyboard.press("Enter");
  r = await read();
  if (!r.startsWith(top)) bad.push("Enter on the selected chip did not return to the largest name: " + r.slice(0, 40));
  return bad;
}

async function infoFaults(page, coarse) {
  const bad = [];
  const n = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-ctl .ui-info")].map((b) => ({ label: b.getAttribute("aria-label"), h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width, last: b === b.parentNode.lastElementChild, over: b.getBoundingClientRect().right - document.getElementById("mkNet").getBoundingClientRect().right })));
  if (n.length !== 1) return ["the control row holds " + n.length + " information buttons"];
  if (n[0].label !== "About ask side and bid side") bad.push("its accessible name is " + n[0].label);
  if (!n[0].last) bad.push("it does not come after the layer and view controls");
  if (n[0].over > 1) bad.push("the information button leaves its module by " + n[0].over + " px");
  if (coarse && (n[0].h < 43.9 || n[0].w < 43.9)) bad.push("the button is " + n[0].w + " by " + n[0].h + " px on a coarse pointer");
  await page.click("#mkNet .nm-ctl .ui-info");
  await page.waitForFunction(() => { const p = document.getElementById("fxPop"); return p && p.matches(":popover-open"); }, null, { timeout: 5000 }).catch(() => bad.push("the button opened no popover"));
  const text = await page.evaluate(() => { const p = document.getElementById("fxPop"); return p ? p.textContent : ""; });
  if (!text.includes("fill above the midpoint") || !text.includes("does not document the alert field")) bad.push("the popover does not define the sides: " + text.slice(0, 120));
  await page.keyboard.press("Escape");
  const closed = await page.evaluate(() => { const p = document.getElementById("fxPop"); return !p || !p.matches(":popover-open"); });
  if (!closed) bad.push("Escape did not close the popover");
  return bad;
}

const ONLY_ALERTS = (() => {
  const base = JSON.parse(JSON.stringify(ALERTS));
  for (const r of base.rows) if (r.t === "AAPL") { r.askPrem = Math.round(r.prem * 0.55); r.bidPrem = r.prem - r.askPrem; }
  const proto = base.rows.find((r) => r.cp === "C");
  base.rows.push({ ...proto, t: "FCX", oc: "FCX26000C000000000", cp: "C", prem: 12e6, askPrem: 7.2e6, bidPrem: 2.4e6, size: 800 });
  return base;
})();
const ONLY_EXP = expectedOf(ONLY_ALERTS);

async function onlyFaults(page) {
  const bad = [];
  await page.click("#mkNet .nm-seg button[data-view='map']");
  const ids = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-chip")].map((g) => g.dataset.id));
  for (const t of ["FCX", "AAPL", "NVDA"]) {
    if (!ids.includes("n:" + t)) { bad.push("the fixture does not draw a chip for " + t); continue; }
    await page.click("#mkNet .nm-chip[data-id='n:" + t + "']");
    const read = await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent);
    const layers = (await sceneOf(page)).layers;
    const sf = sectorShareFault(read, t, layers, ONLY_EXP);
    if (sf) bad.push(sf);
    const ff = await flaggedFault(page, read, t, ONLY_EXP);
    if (ff) bad.push(ff);
    if (t === "FCX" && (!read.includes("the only name in Basic Materials (") || /100% of/.test(read) || !/\$12(\.0+)?M flagged, 80% sided/.test(read))) bad.push("the readout of FCX does not say it is the only name in its sector and give its flagged total: " + read);
    if (t === "AAPL" && / flagged, /.test(read)) bad.push("the fully sided AAPL carries a flagged clause: " + read);
  }
  return bad;
}

const FORCED_READ = () => {
  const pr = (c, extra) => { const s = document.createElement("span"); s.style.cssText = "color:" + c + ";" + (extra || ""); document.body.append(s); const v = getComputedStyle(s).color; s.remove(); return v; };
  const canvasText = pr("CanvasText"), highlight = pr("Highlight"), up = pr("var(--up-mark)", "forced-color-adjust:none"), down = pr("var(--down-mark)", "forced-color-adjust:none");
  const cs = (el) => getComputedStyle(el);
  const out = { canvasText, highlight, up, down, lb: [], fg: [], cap: [], sel: null, unsel: null, seg: [], sw: {} };
  for (const el of document.querySelectorAll("#mkNet .nm-lb")) out.lb.push(cs(el).fill);
  for (const el of document.querySelectorAll("#mkNet .nm-fg")) out.fg.push(cs(el).fill);
  for (const el of document.querySelectorAll("#mkNet .nm-cap")) out.cap.push(cs(el).fill);
  const sel = document.querySelector("#mkNet .nm-chip.is-sel .nm-box"), un = document.querySelector("#mkNet .nm-chip:not(.is-sel) .nm-box");
  out.sel = sel ? { stroke: cs(sel).stroke, w: cs(sel).strokeWidth } : null;
  out.unsel = un ? { stroke: cs(un).stroke, w: cs(un).strokeWidth } : null;
  for (const b of document.querySelectorAll("#mkNet .nm-seg button[aria-pressed='true']")) out.seg.push([b.textContent, cs(b).outlineStyle, cs(b).outlineWidth]);
  for (const k of ["s-bull", "s-bear", "s-band", "s-other"]) { const el = document.querySelector("#mkNet .nm-sw." + k); out.sw[k] = el ? { bg: cs(el).backgroundColor, bw: cs(el).borderTopWidth, bs: cs(el).borderTopStyle, op: cs(el).opacity } : null; }
  return out;
};

async function forcedFaults(page) {
  const bad = [];
  await toView(page, "map", "n:" + TOP_NAME);
  await page.click('#mkNet .nm-chip[data-id="i:ca"]');
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ forcedColors: "active", colorScheme: scheme });
    await page.waitForTimeout(200);
    const x = await page.evaluate(FORCED_READ);
    const tag = scheme + ": ";
    if (!x.lb.length || x.lb.some((v) => v !== x.canvasText)) bad.push(tag + "a chip label is not CanvasText");
    if (!x.fg.length || x.fg.some((v) => v !== x.canvasText)) bad.push(tag + "a chip figure is not CanvasText");
    if (!x.cap.length || x.cap.some((v) => v !== x.canvasText)) bad.push(tag + "a column heading is not CanvasText");
    if (!x.sel || x.sel.stroke !== x.highlight || x.sel.w !== "3px") bad.push(tag + "the selected chip's border is " + JSON.stringify(x.sel) + ", not Highlight at 3px");
    if (!x.unsel || x.unsel.stroke !== x.canvasText || x.unsel.w !== "1px") bad.push(tag + "an unselected chip's border is " + JSON.stringify(x.unsel));
    if (x.seg.length < 2 || x.seg.some((s) => s[1] !== "solid" || s[2] !== "2px")) bad.push(tag + "a pressed segment has no 2px outline: " + JSON.stringify(x.seg));
    for (const k of ["s-bull", "s-bear"]) {
      const want = k === "s-bull" ? x.up : x.down;
      if (!x.sw[k] || x.sw[k].bg !== want || x.sw[k].bw !== "1px") bad.push(tag + k + " swatch is " + JSON.stringify(x.sw[k]) + ", not its mark colour with a border");
    }
    if (!x.sw["s-band"] || x.sw["s-band"].bg !== x.canvasText || x.sw["s-band"].op !== "1") bad.push(tag + "the band swatch is " + JSON.stringify(x.sw["s-band"]));
    if (!x.sw["s-other"] || x.sw["s-other"].bs !== "dashed") bad.push(tag + "the dashed chip swatch lost its dashed border: " + JSON.stringify(x.sw["s-other"]));
  }
  await page.emulateMedia({ forcedColors: "none", colorScheme: "light" });
  return bad;
}

async function foldFaults(page) {
  const bad = [];
  await toView(page, "table", "n:~");
  const rowsOf = () => page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-stage .nm-tbl tbody tr")].map((tr) => ({ cells: [...tr.children].map((c) => c.textContent), btn: tr.children[2] && tr.children[2].querySelector("button.nm-fold") ? { pop: tr.children[2].querySelector("button").getAttribute("aria-haspopup"), tab: tr.children[2].querySelector("button").tabIndex, h: tr.children[2].querySelector("button").getBoundingClientRect().height } : null })));
  const rows = await rowsOf();
  const folded = rows.filter((r) => /^Other names \(\d+ folded\)$/.test(r.cells[2]));
  if (!folded.length) return ["no path row says Other names folded"];
  const members = new Set(await page.evaluate(() => window.FlowsUI.netMap.of(document.getElementById("mkNet")).model().layers[2].find((n) => n.id === "n:~").members));
  for (const r of rows) {
    const isFold = /^Other names \(\d+ folded\)$/.test(r.cells[2]);
    if (isFold && !(r.btn && r.btn.pop === "dialog" && r.btn.tab >= 0 && r.btn.h >= 24)) bad.push("the folded cell of " + r.cells.slice(0, 2).join(" · ") + " is not a reachable button");
    if (!isFold && r.btn) bad.push("a named path row carries a fold button");
  }
  const first = folded[0];
  const k = KIND_OF[first.cells[1]];
  const secRaw = RAW_OF(first.cells[0]);
  if (!(await page.$("#mkNet .nm-stage .nm-tbl .nm-fold"))) return bad.concat(["no folded path row carries a button"]);
  await page.keyboard.press("Shift");
  await page.focus("#mkNet .nm-stage .nm-tbl .nm-fold");
  const ring = await page.evaluate(() => { const b = document.activeElement; return { vis: b.matches(":focus-visible"), off: getComputedStyle(b).outlineOffset }; });
  if (!ring.vis) bad.push("the fold button is not focus-visible after a keyboard focus");
  else if (ring.off !== "-2px") bad.push("the fold button's focus ring sits outside its clipping table: offset " + ring.off);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#mkNet dialog[open] tbody tr", { timeout: 8000 }).catch(() => null);
  const dlg = await page.evaluate(() => {
    const d = document.querySelector("#mkNet dialog[open]");
    return d ? { head: d.querySelector("h2, h3, .nm-dh") ? d.querySelector("h2, h3, .nm-dh").textContent : d.textContent.slice(0, 120), text: d.textContent.slice(0, 260), rows: [...d.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent)), count: document.querySelectorAll("#mkNet dialog[open]").length } : null;
  });
  if (!dlg) return bad.concat(["the fold button opened no dialog"]);
  const want = new Map();
  for (const [key, v] of EXP.paths) {
    const [kk, sec, nm] = key.split("|");
    if (kk === k && sec === secRaw && members.has(nm)) want.set(nm, (want.get(nm) || 0) + v);
  }
  eqCheck(dlg.rows.map((r) => r[0]).sort(), [...want.keys()].sort(), () => bad.push("the fold dialog does not list exactly the folded names with premium on " + first.cells.slice(0, 2).join(" · ") + ": " + dlg.rows.map((r) => r[0]).join(",") + " against " + [...want.keys()].join(",")));
  for (const r of dlg.rows) {
    const exp = want.get(r[0]);
    if (exp === undefined || Math.abs(moneyOf(r[1]) - exp) > exp * 0.006) bad.push("fold row " + r[0] + " prints " + r[1] + " where this path's premium is " + exp);
  }
  const sum = dlg.rows.reduce((a, r) => a + moneyOf(r[1]), 0);
  if (Math.abs(sum - moneyOf(first.cells[4])) > moneyOf(first.cells[4]) * 0.012) bad.push("the fold rows add to " + sum + " where the path row says " + first.cells[4]);
  if (!/folded in/.test(dlg.text) || !dlg.text.includes(first.cells[1])) bad.push("the fold dialog does not name the sector and side it is for: " + dlg.text.slice(0, 120));
  await page.keyboard.press("Escape");
  const more = await page.$("#mkNet .nm-stage .nm-link");
  if (more) {
    await more.click();
    await page.waitForSelector("#mkNet dialog[open] tbody tr");
    await page.click("#mkNet dialog[open] button.nm-fold");
    await page.waitForFunction(() => /folded in/.test(document.querySelector("#mkNet dialog[open]").textContent), null, { timeout: 8000 }).catch(() => bad.push("the fold button inside Show all opened nothing"));
    const n = await page.evaluate(() => document.querySelectorAll("#mkNet dialog[open]").length);
    if (n !== 1) bad.push("the fold button inside Show all left " + n + " dialogs open");
    const held = await page.evaluate(() => { const a = document.activeElement, d = document.querySelector("#mkNet dialog[open]"); return { in: Boolean(a && d && d.contains(a) && a.tagName === "BUTTON"), back: [...d.querySelectorAll(".nm-dx button")].map((b) => b.textContent) }; });
    if (!held.in) bad.push("the fold button inside Show all dropped keyboard focus out of the dialog");
    if (held.back[0] !== "Back") bad.push("the fold list inside Show all offers no Back to the paths: " + held.back.join(","));
    else {
      await page.click("#mkNet dialog[open] .nm-dx button");
      await page.waitForFunction(() => /^All \d+ paths/.test(document.querySelector("#mkNet dialog[open] h3").textContent), null, { timeout: 8000 }).catch(() => bad.push("Back did not return to the list of all paths"));
      const again = await page.evaluate(() => ({ n: document.querySelectorAll("#mkNet dialog[open]").length, back: document.querySelectorAll("#mkNet dialog[open] .nm-dx button").length, folds: document.querySelectorAll("#mkNet dialog[open] button.nm-fold").length, f: document.activeElement && document.querySelector("#mkNet dialog[open]").contains(document.activeElement) }));
      if (again.n !== 1 || again.back !== 1 || !again.folds) bad.push("Back left the dialog in another state: " + JSON.stringify(again));
      if (!again.f) bad.push("Back dropped keyboard focus out of the dialog");
    }
    await page.keyboard.press("Escape");
  }
  return bad;
}

const FOLD_ALERTS = (() => {
  const base = alertsFixture({ n: 3, seed: 5 });
  const spec = [["AAPL", 1], ["MSFT", 1], ["AMD", 1], ["PLTR", 1], ["AVGO", 1], ["MU", 1], ["SMCI", 1], ["META", 1], ["GOOGL", 1], ["NFLX", 1], ["DIS", 1], ["TSLA", 1.5], ["COIN", 0.6], ["JPM", 0.6], ["GS", 0.6], ["XOM", 1], ["CVX", 1], ["LLY", 1], ["UNH", 1], ["MRNA", 1], ["BA", 1], ["CAT", 1], ["WMT", 1], ["KO", 1]];
  return { ...base, rows: spec.map(([t, m], i) => ({ ...base.rows[0], t, oc: t + "26000C" + i, cp: "C", prem: m * 1e6, askPrem: m * 8e5, bidPrem: m * 1e5 })) };
})();

async function foldedSectorFaults(page) {
  const bad = [];
  const m = await page.evaluate(() => { const M = window.FlowsUI.netMap.of(document.getElementById("mkNet")).model(); return { tsla: M.layers[2].some((n) => n.id === "n:TSLA"), disc: M.layers[0].some((n) => n.resid === 0 && n.label === "Consumer Discretionary"), other: M.layers[0].some((n) => n.id === "s:~") }; });
  if (!m.tsla || m.disc || !m.other) return ["the fixture does not fold a sector under a drawn name: " + JSON.stringify(m)];
  await toView(page, "map", "n:TSLA");
  const x = await page.evaluate(() => ({ read: document.querySelector("#mkNet .nm-read").textContent, title: document.querySelector('#mkNet .nm-chip[data-id="n:TSLA"] title').textContent }));
  if (!x.read.startsWith("TSLA (Consumer Cyclical)")) bad.push("the readout of a name whose sector chip is folded names the sector other than as the feed does: " + x.read.slice(0, 80));
  if (!x.title.includes(" (Consumer Cyclical):")) bad.push("the chip title of such a name names the sector other than as the feed does: " + x.title);
  return bad;
}

async function foldCoarseFaults(page) {
  const bad = [];
  await page.click("#mkNet .nm-layers button:nth-child(3)");
  if (!(await page.evaluate(() => document.querySelector('#mkNet .nm-chip[data-id="n:~"]').classList.contains("is-sel")))) await page.click('#mkNet .nm-chip[data-id="n:~"]');
  await page.click("#mkNet .nm-seg button[data-view='table']");
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
  const t = await page.evaluate(() => {
    const stage = document.querySelector("#mkNet .nm-stage");
    const folds = [...document.querySelectorAll("#mkNet .nm-stage .nm-fold")];
    return { n: folds.length, h: Math.min(...folds.map((b) => b.getBoundingClientRect().height)), over: stage.scrollHeight - stage.clientHeight, tw: (() => { const w = document.querySelector("#mkNet .nm-tw"); return w ? w.scrollHeight - w.clientHeight : 0; })(), sh: document.documentElement.scrollHeight, ih: innerHeight };
  });
  if (!t.n) return ["no fold button on the phone table"];
  if (t.h < 43.9) bad.push("the fold button is " + t.h + " px tall on a coarse pointer");
  if (t.over > 1 || t.tw > 1) bad.push("the phone table with its fold rows overflows its stage by " + Math.max(t.over, t.tw) + " px");
  if (t.sh > t.ih + 1) bad.push("the page scrolls with the fold rows");
  return bad;
}

async function linkCoarseFaults(page) {
  const bad = [];
  await toView(page, "table", "n:" + TOP_NAME);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
  const t = await page.evaluate(() => {
    const links = [...document.querySelectorAll("#mkNet .nm-stage .nm-tbl td a")].map((a) => { const r = a.getBoundingClientRect(); return [r.width, r.height]; });
    const w = document.querySelector("#mkNet .nm-tw"), stage = document.querySelector("#mkNet .nm-stage");
    return { n: links.length, w: Math.min(...links.map((l) => l[0])), h: Math.min(...links.map((l) => l[1])), tw: w ? w.scrollHeight - w.clientHeight : 0, over: stage.scrollHeight - stage.clientHeight };
  });
  if (!t.n) return ["no ticker link on the phone table"];
  if (t.h < 43.9 || t.w < 43.9) bad.push("a ticker link is " + Math.round(t.w) + " by " + Math.round(t.h) + " px on a coarse pointer");
  if (t.over > 1 || t.tw > 1) bad.push("the phone table with its ticker links overflows its stage by " + Math.max(t.over, t.tw) + " px");
  return bad;
}

async function wordingFaults(page) {
  const bad = [];
  await page.click("#mkNet .nm-seg button[data-view='map']");
  await page.click(`#mkNet .nm-chip[data-id="n:${TOP_NAME}"]`);
  const idsNow = () => page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-chip.l2")].map((g) => g.dataset.id).join(","));
  let seen = await idsNow();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(300);
    const now = await idsNow();
    if (now === seen) break;
    seen = now;
  }
  const names = seen.split(",").filter((id) => id && id !== "n:~").map((id) => id.slice(2));
  let differ = 0;
  for (const t of names) {
    const raw = (NAMES.find((n) => n[0] === t) || [])[1];
    if (!raw) continue;
    await toView(page, "map", "n:" + t);
    const x = await page.evaluate((id) => ({ read: document.querySelector("#mkNet .nm-read").textContent, title: document.querySelector(`#mkNet .nm-chip[data-id="${id}"] title`).textContent, secs: [...document.querySelectorAll("#mkNet .nm-chip.l0 title")].map((e) => e.textContent) }), "n:" + t);
    const sec = await page.evaluate((id) => window.FlowsUI.netMap.of(document.getElementById("mkNet")).model().layers[2].find((n) => n.id === id).sec, "n:" + t);
    if (sec !== raw) differ++;
    if (!x.read.startsWith(t + " (" + raw + ")")) bad.push(t + ": the readout names its sector other than as the feed does, " + raw + ": " + x.read.slice(0, 70));
    if (/% of /.test(x.read) && !x.read.includes("% of " + raw + " (")) bad.push(t + ": the readout's share uses other words than " + raw + ": " + x.read.slice(0, 120));
    if (!x.title.includes(" (" + raw + "):")) bad.push(t + ": the chip's title names its sector other than as the feed does: " + x.title);
    if (!x.secs.some((s) => s.startsWith(raw + ":"))) bad.push(t + ": no sector chip carries the words " + raw);
    const ff = await flaggedFault(page, x.read, t, EXP);
    if (ff) bad.push(ff);
  }
  if (!differ) bad.push("the fixture has no name whose model sector label differs from the feed's");
  return bad;
}

async function filterFaults(page) {
  await page.click("#mkNet .nm-stage .nm-link");
  await page.waitForSelector("#mkNet dialog[open] tbody tr");
  const rowsOf = () => page.evaluate(() => [...document.querySelectorAll("#mkNet dialog[open] tbody tr")].map((tr) => tr.textContent));
  const full = await rowsOf();
  await page.fill("#mkNet dialog[open] .nm-find", TOP_NAME.toLowerCase());
  const some = await rowsOf();
  await page.fill("#mkNet dialog[open] .nm-find", "zzzzq");
  const none = await rowsOf();
  await page.fill("#mkNet dialog[open] .nm-find", "");
  const back = await rowsOf();
  await page.keyboard.press("Escape");
  const bad = [];
  if (!(some.length > 0 && some.length < full.length && some.every((t) => t.toLowerCase().includes(TOP_NAME.toLowerCase())))) bad.push("the filter does not narrow to the typed name");
  if (!(none.length === 1 && /No path matches/.test(none[0]))) bad.push("a filter with no match does not say so");
  if (back.length !== full.length) bad.push("clearing the filter does not bring every path back");
  return bad;
}

async function stable(page) {
  await page.evaluate(() => new Promise((resolve) => {
    const sig = () => [...document.querySelectorAll("#mkNet .nm-chip")].map((c) => { const b = c.getBoundingClientRect(); return c.dataset.id + "@" + b.left.toFixed(1) + "," + b.top.toFixed(1); }).join(";");
    let prev = null, same = 0;
    const tick = () => {
      const now = sig();
      same = now === prev ? same + 1 : 0;
      prev = now;
      if (same >= 3) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

async function open(opts = {}) {
  const r = await openMap(browser, { alerts: ALERTS, ...opts });
  await r.page.waitForSelector("#mkNet .nm-chip, #mkNet .nm-empty", { timeout: 20000 });
  await r.page.waitForTimeout(400);
  return r;
}

for (const [w, h] of [[1440, 820], [1024, 768]]) {
  const { context, page, errors } = await open({ viewport: { width: w, height: h } });
  const bad = await audit(page, EXP, `${w} lean`);
  eq(bad, [], `${w}: EVERY CHIP, BAND AND READOUT IS IDENTIFIED AND EQUALS THE INDEPENDENT SUMS`);
  const lg = await legendOf(page);
  ok(/Chip base and band colour/.test(lg) && /Band width/.test(lg) && /Dashed chip/.test(lg) && /Figure/.test(lg) && /convention/.test(lg), `${w}: the legend names the colour, band width, Other and figure encodings and the lean convention`);
  ok(!/\bat (the )?(ask|bid)\b/i.test(lg), `${w}: no feed term in the legend`);
  const heads = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-cap")].map((t) => t.textContent));
  eq(heads.length, 4, `${w}: four captions`);
  ok(heads.every((t) => /\$[\d.]+[KMB]/.test(t)), `${w}: every caption carries the same total`);
  ok(new Set(heads.map((t) => t.split("·")[1])).size === 1, `${w}: and the totals are identical`);
  const read0 = await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent);
  const first = Object.entries(EXP.byName).length || [...EXP.byName.entries()].sort((a, b) => b[1] - a[1])[0];
  const topName = [...EXP.byName.entries()].sort((a, b) => b[1] - a[1])[0];
  ok(read0.startsWith(topName[0]), `${w}: the readout is never empty: the largest name, ${topName[0]}, is selected at rest (${read0.slice(0, 60)})`);
  void first;
  const chipIds = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-chip")].map((g) => g.dataset.id));
  const pick = chipIds.find((id) => id.startsWith("n:") && id !== "n:~" && !read0.startsWith(id.slice(2)));
  await page.click(`#mkNet .nm-chip[data-id="${pick}"]`);
  const read1 = await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent);
  ok(read1.startsWith(pick.slice(2)), `${w}: a click selects ${pick} and the readout follows`);
  const want = EXP.byName.get(pick.slice(2));
  ok(read1.includes(" of $") && new RegExp("\\b" + Math.round((want / EXP.total) * 100) + "%").test(read1), `${w}: with its share of the total, ${Math.round((want / EXP.total) * 100)}%`);
  eq(sectorShareFault(read1, pick.slice(2), (await sceneOf(page)).layers, EXP), null, `${w}: A NAME'S READOUT GIVES ITS SHARE OF ITS OWN SECTOR beside its share of the total`);
  const lit = await page.evaluate(() => ({ on: document.querySelectorAll("#mkNet .nm-band.is-on").length, off: document.querySelectorAll("#mkNet .nm-band.is-off").length }));
  ok(lit.on > 0 && lit.off > 0, `${w}: the selected node's paths are lit and the rest stepped back`);
  eq(await focusFaults(page, pick, { width: w, height: h }), [], `${w}: A REBUILD OF THE NETWORK KEEPS KEYBOARD FOCUS ON THE CHIP THAT HAD IT`);
  await page.keyboard.press("ArrowDown");
  const moved = await page.evaluate(() => document.activeElement && document.activeElement.dataset.id);
  ok(moved && moved !== pick, `${w}: ArrowDown moves to the next name chip (${moved})`);
  await page.keyboard.press("ArrowRight");
  eq(await page.evaluate(() => document.activeElement.classList.contains("l3")), true, `${w}: ArrowRight moves to the next layer`);
  await page.keyboard.press("Enter");
  ok(await page.evaluate(() => document.querySelector("#mkNet .nm-chip.is-sel") !== null), `${w}: Enter selects`);
  eq(await sideFaults(page, EXP), [], `${w}: A SIDE NODE'S READOUT ADDS CALLS OR PUTS ACROSS THE ASK AND BID NODES, WITH THEIR SHARE OF THE SIDED PREMIUM`);
  if (w === 1440) {
    eq(await wordingFaults(page), [], `${w}: THE READOUT, THE CHIP TITLE AND THE SECTOR CHIP USE ONE WORDING FOR EACH SECTOR, THE FEED'S`);
    await page.click('#mkNet .nm-chip[data-id="n:~"]');
    const r2 = await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent);
    ok(/Show members/.test(r2), `${w}: OTHER NAMES SAYS HOW TO SEE ITS MEMBERS`);
    await page.click("#mkNet .nm-read .nm-link");
    await page.waitForSelector("#mkNet dialog[open] table");
    const rows = await page.evaluate(() => [...document.querySelectorAll("#mkNet dialog[open] tbody tr")].map((tr) => [tr.children[0].textContent, tr.children[1].textContent]));
    const memberN = EXP.byName.size - (await sceneOf(page)).layers[2].filter((n) => n.id !== "n:~").length;
    eq(rows.length, memberN, `${w}: the member list has every folded name`);
    ok(rows.every((r) => EXP.byName.has(r[0])), `${w}: each member is a real name with its premium (${rows[0].join(" ")})`);
    const dh = await page.evaluate(() => document.querySelector("#mkNet dialog[open]").getBoundingClientRect().height);
    ok(dh <= 820, `${w}: the dialog fits the viewport`);
    await page.keyboard.press("Escape");
    await page.click('#mkNet .nm-chip[data-id="s:~"]').catch(() => null);
    const gone = await page.evaluate(() => {
      const host = document.getElementById("mkNet"), api = window.FlowsUI.netMap.of(host);
      const chip = host.querySelector(".nm-chip.l3");
      chip.focus();
      const id = chip.dataset.id;
      api.mode("dte");
      const a = document.activeElement;
      return { id, still: Boolean(host.querySelector('.nm-chip[data-id="' + CSS.escape(id) + '"]')), chip: Boolean(a && a.classList && a.classList.contains("nm-chip")), rove: a ? a.getAttribute("tabindex") : null };
    });
    ok(!gone.still && gone.chip && gone.rove === "0", `${w}: when a rebuild removes the focused chip (${gone.id}), focus moves to the selected chip and never to the body`);
    await page.click("#mkNet .nm-seg button[data-mode='dte']");
    const bad2 = await audit(page, { ...EXP, byLean: null, kinds: EXP.kinds }, `${w} expiry`).catch((e) => ["expiry audit threw " + e.message]);
    const caps = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-cap")].map((t) => t.textContent.split(" ")[0]));
    eq(caps, ["Sector", "Side", "Name", "Expiry"], `${w}: the fourth caption names the expiry`);
    const exp4 = await page.evaluate(() => window.FlowsUI.netMap.of(document.getElementById("mkNet")).model().layers[3].map((n) => n.label));
    ok(exp4.every((l) => ["0DTE", "1–7 days", "8–31 days", "32+ days", "No expiry"].includes(l)), `${w}: expiry chips are labelled with their bucket: ${exp4.join(", ")}`);
    ok(bad2.every((m) => !/layer 3|sum/.test(m)), `${w}: expiry layer sums to the total`);
    await page.click("#mkNet .nm-seg button[data-mode='lean']");
    await page.click("#mkNet .nm-seg button[data-view='table']");
    const tb = await page.evaluate(() => ({ heads: [...document.querySelectorAll("#mkNet .nm-stage .nm-tbl thead th")].map((t) => t.textContent), rows: [...document.querySelectorAll("#mkNet .nm-stage .nm-tbl tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent)), more: document.querySelector("#mkNet .nm-stage .nm-link") && document.querySelector("#mkNet .nm-stage .nm-link").textContent, sh: document.documentElement.scrollHeight, ih: innerHeight }));
    eq(tb.heads, ["Sector", "Side", "Name", "Lean", "Premium", "Share"], `${w}: THE TABLE TWIN CARRIES THE SAME IDENTIFICATION: sector, side, name, lean, premium, share`);
    ok(tb.rows.length >= 4 && tb.rows.every((r) => r.every((c) => c.length > 0)), `${w}: no empty identification cell`);
    const topPath = EXP.paths[0];
    const [kk, , nm, ln] = topPath[0].split("|");
    eq(tb.rows[0].slice(0, 4).map((c) => c.replace(/ \(\d+( folded)?\)$/, "")).join("|"), [tb.rows[0][0], KIND[kk], nm, ln].join("|"), `${w}: the first table row is the largest path`);
    ok(tb.more && /Show all \d+/.test(tb.more), `${w}: the table lists the top paths and offers Show all (${tb.more})`);
    eq(await showAllFaults(page, `${w}x${h}`, false), [], `${w}: SHOW ALL IS WHOLLY INSIDE THE STAGE AND THE TABLE DOES NOT SCROLL BY ITSELF`);
    for (const vh of [900, 768, 720, 820]) {
      await page.setViewportSize({ width: w, height: vh });
      await page.waitForFunction(() => { const st = document.querySelector("#mkNet .nm-stage"), b = st && st.querySelector(".nm-link"); if (!b) return true; const sr = st.getBoundingClientRect(), br = b.getBoundingClientRect(); return br.bottom <= sr.bottom + 0.5 && br.top >= sr.top - 0.5; }, null, { timeout: 4000 }).catch(() => {});
      eq(await showAllFaults(page, `${w}x${vh}`, false), [], `${w}x${vh}: Show all is not cut, whatever the window's height`);
    }
    for (const vh of [300, 240]) {
      await page.setViewportSize({ width: w, height: vh });
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      ok(await page.evaluate(() => document.querySelectorAll("#mkNet .nm-stage .nm-tbl tbody tr").length) >= 1, `${w}x${vh}: a stage too short for a row and its Show all still keeps one row`);
    }
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    ok(tb.sh <= tb.ih + 1, `${w}: the table view does not scroll the page`);
    await page.click("#mkNet .nm-stage .nm-link");
    await page.waitForSelector("#mkNet dialog[open] tbody tr");
    const all = await page.evaluate(() => [...document.querySelectorAll("#mkNet dialog[open] tbody tr")].map((tr) => tr.children[4].textContent));
    ok(all.length > tb.rows.length, `${w}: Show all lists more paths than the table`);
    eq(await dialogFaults(page), [], `${w}: the Show all dialog opens centred on an opaque surface`);
    await page.keyboard.press("Escape");
    const lead = await tableLead(page);
    ok(lead.prefix && lead.named && lead.current, `${w}: THE TABLE LEADS WITH THE SELECTED NAME'S PATHS, marked and in order, and the rest follow (${JSON.stringify(lead)})`);
    eq(await captionFaults(page), [], `${w}: THE TABLE SAYS "Paths through <chip> first, then by premium" AND SO DOES THE SHOW ALL LEAD, with no overflow`);
    eq(await linkFaults(page), [], `${w}: A NAME IS A LINK TO ITS TICKER PAGE IN THE READOUT, THE TABLE, SHOW ALL AND THE MEMBER LISTS, AND A FOLDED ROW STAYS A BUTTON`);
    eq(await resetFaults(page, TOP_NAME), [], `${w}: A SECOND CLICK, ENTER OR ESCAPE ON THE SELECTED CHIP RETURNS TO THE LARGEST NAME, FOCUS STAYS, AND ESCAPE ON THE DEFAULT IS LEFT ALONE`);
    eq(await infoFaults(page, false), [], `${w}: THE CONTROL ROW HAS ONE INFORMATION BUTTON THAT DEFINES ASK SIDE AND BID SIDE`);
    eq(await foldFaults(page), [], `${w}: A FOLDED PATH ROW IS A BUTTON THAT OPENS THE NAMES FOLDED INTO THAT PATH, WITH THIS PATH'S PREMIUM, ALSO FROM SHOW ALL`);
    await page.click("#mkNet .nm-seg button[data-view='map']");
    await page.click(`#mkNet .nm-chip[data-id="n:${TOP_NAME}"]`);
    await page.click("#mkNet .nm-seg button[data-view='table']");
    eq(await forcedFaults(page), [], `${w}: UNDER FORCED COLOURS, LIGHT AND DARK, CHIP LABELS, FIGURES AND HEADINGS ARE CanvasText, THE SELECTED CHIP IS Highlight, A PRESSED SEGMENT IS OUTLINED AND THE LEGEND SWATCHES SURVIVE`);
    await toView(page, "table", "n:" + TOP_NAME);
    eq(await filterFaults(page), [], `${w}: Show all has a filter that narrows by what is typed, says when nothing matches and restores every path when cleared`);
  }
  eq(errors, [], `${w}: no page error`);
  await context.close();
}

{
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, coarse: true });
  const segs = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-layers button")].map((b) => b.textContent));
  eq(segs, ["Sector", "Side", "Name", "Lean"], "390: the four layers are a switch, not a squeeze");
  for (const [i, name] of segs.entries()) {
    await page.click(`#mkNet .nm-layers button:nth-child(${i + 1})`);
    eq(await page.evaluate(() => { const a = document.activeElement; return a && a.parentNode && a.parentNode.classList.contains("nm-layers") ? [a.textContent, a.getAttribute("aria-pressed")] : [a ? a.tagName : null]; }), [name, "true"], `390: the layer switch keeps focus on ${name} when it redraws itself`);
    const n = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-chip")].map((g) => [g.querySelector(".nm-lb").textContent, g.querySelector(".nm-fg").textContent, g.getBoundingClientRect().left >= 0 && g.getBoundingClientRect().right <= innerWidth]));
    ok(n.length > 0 && n.every((c) => c[0] && c[1] && c[2]), `390: layer ${name} shows every chip with its label and figure inside the screen (${n.length})`);
  }
  {
    const view = await page.$("#mkNet .nm-seg button[data-view='table']");
    if (view && await view.isVisible()) {
      await view.click();
      await page.waitForSelector("#mkNet .nm-stage .nm-tbl");
      eq(await showAllFaults(page, "390x844 touch", true), [], "390: Show all is wholly inside the stage and 44 px tall, or the whole table fits without it");
      await page.click("#mkNet .nm-seg button[data-view='map']");
    }
  }
  await page.click(`#mkNet .nm-layers button:nth-child(3)`);
  await page.click('#mkNet .nm-chip[data-id="n:~"]');
  ok(/Show members/.test(await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent)), "390: Other names opens its members here too");
  const m = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth, small: [...document.querySelectorAll("#mkNet button")].filter((b) => b.getBoundingClientRect().height && b.getBoundingClientRect().height < 43.5).length, leg: document.querySelector("#mkNet .nm-legend button").textContent }));
  ok(m.sh <= m.ih + 1 && m.sw <= m.iw, "390: no page scroll");
  eq(m.small, 0, "390: every control is 44 px");
  {
    const f = await open({ viewport: { width: 1440, height: 440 }, alerts: FOLD_ALERTS });
    eq(await foldedSectorFaults(f.page), [], "1440x440: A NAME WHOSE SECTOR CHIP IS FOLDED INTO OTHER STILL NAMES ITS SECTOR AS THE FEED DOES");
    await f.context.close();
  }
  eq(await foldCoarseFaults(page), [], "390: A FOLD BUTTON IS A 44 PX TARGET ON A COARSE POINTER AND THE TABLE STILL FITS ITS STAGE");
  eq(await linkCoarseFaults(page), [], "390: A TICKER LINK IN THE PHONE TABLE IS A 44 PX TARGET ON A COARSE POINTER AND THE TABLE STILL FITS ITS STAGE");
  await page.click("#mkNet .nm-seg button[data-view='map']");
  await page.click("#mkNet .nm-legend button");
  await page.waitForSelector("#mkNet dialog[open] .nm-lgl");
  const lg = await page.evaluate(() => document.querySelector("#mkNet dialog[open] .nm-lgl").textContent);
  ok(/Chip base and band colour/.test(lg) && /Band width/.test(lg) && /Dashed chip/.test(lg) && /Figure/.test(lg) && /convention/.test(lg), "390: the legend dialog names every encoding");
  await page.keyboard.press("Escape");
  await page.click("#mkNet .nm-seg button[data-view='map']");
  eq(await infoFaults(page, true), [], "390: THE INFORMATION BUTTON IS A 44 PX TARGET, OPENS ITS DEFINITION AND CLOSES ON ESCAPE");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => { const b = document.querySelector("#mkNet .nm-ctl .ui-info").getBoundingClientRect(); return b.right <= document.getElementById("mkNet").getBoundingClientRect().right + 1 && document.documentElement.scrollWidth <= innerWidth; }), "320: the information button stays inside the module and the page does not scroll sideways");
  eq(errors, [], "390: no page error");
  await context.close();
}

{
  const { context, page, errors } = await open({ viewport: { width: 1440, height: 820 }, alerts: ONLY_ALERTS });
  eq(await audit(page, ONLY_EXP, "only world"), [], "1440: the identification audit holds on the single-name-sector world");
  eq(await onlyFaults(page), [], "1440: A NAME ALONE IN ITS SECTOR IS CALLED THE ONLY NAME, AND A NAME WITH UNROUTED WINDOWS STATES ITS FLAGGED TOTAL AND SIDED SHARE");
  eq(errors, [], "1440: no page error on the single-name-sector world");
  await context.close();
}

{
  const cases = [
    [{ alertsStatus: 500 }, /Unavailable/, /HTTP 500/, "a failed read"],
    [{ alerts: { status: "pending", rows: [] } }, /Reading|not published/, /not published/, "a feed the pipeline has not published"],
    [{ alerts: { ...ALERTS, rows: [] } }, /Nothing flagged/, /quiet market/, "an empty read"],
  ];
  for (const [opts, a, b, name] of cases) {
    const { context, page } = await openMap(browser, opts);
    await page.waitForSelector("#mkNet .nm-empty", { timeout: 15000 });
    const said = await page.evaluate(() => document.querySelector("#mkNet .nm-empty").textContent);
    ok(a.test(said) && b.test(said), `${name} says what it is, with its reason: ${said.slice(0, 80)}`);
    ok(await page.evaluate(() => document.querySelectorAll("#mkNet .nm-chip").length === 0), `${name} draws no chip`);
    await context.close();
  }
}

const MUTANTS = [
  ["the bullish range counts unsided premium as bullish", [["band(M.cover.bullLo, M.cover.bullHi)", "band(M.cover.bullLo, 1)"]]],
  ["the sided coverage dropped from the stats line", [[" sided of \" + money(M.flagged) + \" flagged (\" + pct(M.cover.share) + \") \u00b7 lean \"", " flagged \u00b7 lean \""]]],
  ["sector names always abbreviated", [["const labels = [full, d.label + folded, d.label].filter(Boolean);", "const labels = [d.label + folded, d.label];"]]],
  ["Other chips have no member drill", [["if (r.d.other) readEl.append", "if (false) readEl.append"]]],
  ["the readout drops where the premium goes", [["parts.push(\"to \" + d.to);", ""]]],
  ["the readout drops where it comes from", [["parts.push(\"from \" + d.from);", ""]]],
  ["a name's sector share is taken of the total", [["pct(n.v / sec.v)", "pct(n.v / M.total)"]]],
  ["the table does not move the selected paths first", [["const rows = all.filter((r) => hit.has(r)).concat(all.filter((r) => !hit.has(r)));", "const rows = all;"]]],
  ["the selected rows carry no current mark", [["const SELROW = { class: \"is-sel\", \"aria-current\": \"true\" };", "const SELROW = { class: \"is-sel\" };"]]],
  ["the filter ignores what is typed", [["!q || r.join(\" \").toLowerCase().includes(q)", "true"]]],
  ["a name's readout drops its sector share", [["if (sec) parts.push", "if (false) parts.push"]]],
  ["a name's sector share is counted against the wrong sector", [["s.label === n.sec", "s.label !== n.sec"]]],
  ["share printed at twice its value", [["const figs = [money(d.v) + \" \\u00b7 \" + pct(d.share), money(d.v)];", "const figs = [money(d.v) + \" \\u00b7 \" + pct(d.share * 2), money(d.v)];"]]],
  ["labels cut to six characters", [["const t = chipText(d, G, nd.w - 18);", "const t = chipText(d, G, nd.w - 18); t.label = t.label.slice(0, 6);"]]],
  ["bands all one width", [["const sw = (e) => Math.max(1.4, e.v * k);", "const sw = (e) => 3;"]]],
  ["the legend loses the band width key", [["h(\"span\", { class: \"nm-lg\" }, h(\"i\", { class: \"nm-sw s-band\"", "h(\"span\", { class: \"nm-lg\", hidden: true }, h(\"i\", { class: \"nm-sw s-band\""]]],
  ["chips overlap", [["const gap = GAP;", "const gap = -9;"]]],
  ["the largest name is not selected at rest", [["const defaultSel = () => (M.layers[2][0] ? M.layers[2][0].id : M.layers[0][0] ? M.layers[0][0].id : null);", "const defaultSel = () => (M.layers[2][1] ? M.layers[2][1].id : null);"]]],
  ["the lean range loses its base", [[" bearish of all flagged \u00b7 ", " bearish \u00b7 "]]],
  ["a Side node's readout drops the calls and puts total", [["if (kin.length > 1) {", "if (false) {"]]],
  ["the calls and puts total sums only the selected node", [["kin.reduce((a, x) => a + x.v, 0)", "n.v"]]],
  ["the calls and puts total is shared with the wrong family", [["x.kind[0] === n.kind[0]", "x.kind[0] !== n.kind[0]"]]],
  ["the calls and puts total is a share of the flagged premium", [["pct(all / M.total)", "pct(all / M.flagged)"]]],
  ["a rebuild drops keyboard focus to the body", [["if (again) again.focus({ preventScroll: true });", ""]]],
  ["the table twin drops the sector", [["[\"Sector\", \"Side\", \"Name\", LAYER[mode][3], \"Premium\", \"Share\"].map((c, i) => h(\"th\"", "[\"Sector\", \"Side\", \"Name\", LAYER[mode][3], \"Premium\", \"Share\"].filter((c) => c !== \"Sector\").map((c, i) => h(\"th\""]]],
];

const NEW_MUTANTS = [
  ["a stage too short for a row and its Show all keeps no row", [["(!shown.length || used + costOf(rows[shown.length]) <= budget)", "used + costOf(rows[shown.length]) <= budget"]], async (page) => { await page.click("#mkNet .nm-seg button[data-view='table']"); const out = []; for (const vh of [300, 240]) { await page.setViewportSize({ width: 1440, height: vh }); await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); out.push(...(await showAllFaults(page, "1440x" + vh, false))); } return out; }],
  ["Show all is reserved a flat 40 px", [["const budget = whole <= room ? whole : room - btn;", "const budget = Math.max(4, Math.floor((H - 40) / 30) - (note ? 1 : 0)) * 30;"]], async (page) => { await page.click("#mkNet .nm-seg button[data-view='table']"); const out = []; for (const vh of [820, 900, 768, 720]) { await page.setViewportSize({ width: 1440, height: vh }); await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); out.push(...(await showAllFaults(page, "1440x" + vh, false))); } return out; }],
  ["the table does not say its order", [["note ? h(\"caption\", null, note) : null,", ""]], captionFaults],
  ["the caption names the chip by its id", [["\"Paths through \" + shortOf(sel) + \" first", "\"Paths through \" + sel + \" first"]], captionFaults],
  ["the caption names a sector chip by the feed's long text", [["\"Paths through \" + shortOf(sel) + \" first", "\"Paths through \" + labelOf(sel) + \" first"]], captionFaults],
  ["the Show all fold list offers no Back", [["back ? h(\"button\", { type: \"button\", class: \"nm-link\", autofocus: true, onclick: back }, \"Back\") : null,", ""]], foldFaults],
  ["the Show all fold list drops keyboard focus", [["else if (dlg.open) dlg.querySelector(\"button[autofocus]\").focus();", ""]], foldFaults],
  ["the fold list ignores where it was opened from", [["foldBtn(r, again)", "foldBtn(r)"]], foldFaults],
  ["the Show all lead drops the order", [["note ? note + \".\" : \"Each path", "\"Each path"]], captionFaults],
  ["the caption row takes a row's room without giving one up", [["const room = H - 31 - (note ? 22 : 0)", "const room = H - 31"]], captionFaults],
  ["a folded path row is plain text", [["class: i > 3 ? \"c-num\" : null }, i === 2 && r.fold ? foldBtn(r) : i === 2 ? tkLink(c) : c)", "class: i > 3 ? \"c-num\" : null }, c)"]], foldFaults],
  ["the fold button opens nothing", [["onclick: () => foldOf(r.fold, back)", "onclick: () => {}"]], foldFaults],
  ["the fold list ignores the path's side", [["M.top.filter((r) => r.k === ns[1].kind && names.has(r.t)", "M.top.filter((r) => names.has(r.t)"]], foldFaults],
  ["the fold list takes every sector's rows", [["&& names.has(r.t) && secs.has(r.sector))", "&& names.has(r.t) && r.sector)"]], foldFaults],
  ["the readout title names the sector in the model's words", [["(n.sec ? \" (\" + secWord(M, n.sec, n.secFull) + \")\" : \"\"),", "(n.sec ? \" (\" + n.sec + \")\" : \"\"),"]], wordingFaults],
  ["the readout's share names the sector in the model's words", [["secWord(M, sec.label) + \" (\" + money(sec.v)", "sec.label + \" (\" + money(sec.v)"]], wordingFaults],
  ["the chip's title names the sector in the model's words", [["(d.sec ? \" (\" + secWord(M, d.sec, d.secFull) + \")\" : \"\") + \": \"", "(d.sec ? \" (\" + d.sec + \")\" : \"\") + \": \""]], wordingFaults],
];

const FOCUS_MUTANT = "a rebuild drops keyboard focus to the body";

NEW_MUTANTS.push(
  ["the legend row has no Open link", [["if (n && n.ticker && !compact) legend.append(h(\"a\", { class: \"nm-link nm-open\", href: \"/flows/ticker/?t=\" + encodeURIComponent(n.ticker) }, \"Open \" + n.ticker));", ""]], linkFaults],
  ["the table's names are plain text", [["i === 2 && r.fold ? foldBtn(r) : i === 2 ? tkLink(c) : c)", "i === 2 && r.fold ? foldBtn(r) : c)"]], linkFaults],
  ["the folded names dialog lists plain text", [["body: rows.map((r) => [r.t, money(r.v), pct(M.total ? r.v / M.total : 0)]), tk: 0 }, back);", "body: rows.map((r) => [r.t, money(r.v), pct(M.total ? r.v / M.total : 0)]) }, back);"]], linkFaults],
  ["a second click keeps the selection", [["      const id = g.dataset.id;\n      sel = pickOf(id);", "      const id = g.dataset.id;\n      sel = id;"]], (page) => resetFaults(page, TOP_NAME)],
  ["Escape does not return to the largest name", [["if (ev.key === \"Escape\") {", "if (false) {"]], (page) => resetFaults(page, TOP_NAME)],
  ["Enter does not toggle", [["ev.preventDefault(); sel = pickOf(id); paint();", "ev.preventDefault(); sel = id; paint();"]], (page) => resetFaults(page, TOP_NAME)],
  ["the caption names a sector by the model label", [["x.short !== undefined && x.full ? x.full : x.label", "x.label"]], captionFaults],
  ["the information button is missing", [["UI.infoButton(\"ask side and bid side\", SIDE_INFO, { small: true })", ""]], (page) => infoFaults(page, false)],
  ["the information button defines the side wrongly", [["fill above the midpoint", "fill at the ask"]], (page) => infoFaults(page, false)],
);

async function mutantFails(name, edits) {
  const { context, page } = await openMap(browser, { alerts: ALERTS, patch: { [MAP]: edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip, #mkNet .nm-empty", { timeout: 20000 });
    await page.waitForTimeout(400);
    const bad = await audit(page, EXP, name);
    const read = await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent);
    const lg = await legendOf(page);
    const hasOther = await page.evaluate(() => !!document.querySelector('#mkNet .nm-chip[data-id="n:~"]'));
    if (hasOther) {
      await page.click('#mkNet .nm-chip[data-id="n:~"]');
      if (!/Show members/.test(await page.evaluate(() => document.querySelector("#mkNet .nm-read").textContent))) bad.push("no drill");
    }
    bad.push(...(await sideFaults(page, EXP)));
    if (!/Band width/.test(await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-lg:not([hidden])")].map((e) => e.textContent).join(" ")))) bad.push("legend lost band width");
    await page.click("#mkNet .nm-seg button[data-view='table']");
    const heads = await page.evaluate(() => [...document.querySelectorAll("#mkNet .nm-stage .nm-tbl thead th")].map((t) => t.textContent));
    if (heads.length !== 6) bad.push("table lost a column");
    void lg;
    if (!read.startsWith([...EXP.byName.entries()].sort((a, b) => b[1] - a[1])[0][0])) bad.push("the largest name is not selected at rest");
    if (name === FOCUS_MUTANT) {
      const others = bad.length;
      await page.click("#mkNet .nm-seg button[data-view='map']");
      const id = await page.evaluate(() => document.querySelector("#mkNet .nm-chip.l2").dataset.id);
      const lost = await focusFaults(page, id, { width: 1440, height: 820 });
      return others === 0 && lost.length === 3 && lost.every((m) => /dropped focus/.test(m));
    }
    const mLead = await tableLead(page);
    if (!(mLead.prefix && mLead.named && mLead.current)) bad.push("the table does not lead with the selected name's paths");
    if ((await page.evaluate(() => !!document.querySelector("#mkNet .nm-stage .nm-link")))) bad.push(...(await filterFaults(page)));
    return bad.length > 0;
  } finally {
    await context.close();
  }
}
for (const [name, edits] of MUTANTS) ok(await mutantFails(name, edits), `PLANTED WRONG BUILD FAILS THE IDENTIFICATION AUDIT: ${name}`);

for (const [name, edits] of [
  ["the Show all dialog has no auto margin", [[".nm-dlg { margin: auto; ", ".nm-dlg { "]]],
  ["the Show all dialog is translucent", [["background: var(--mat-opaque); color: var(--label-1); padding: 0; }", "background: var(--fill-1); color: var(--label-1); padding: 0; }"]]],
]) {
  const { context, page } = await openMap(browser, { alerts: ALERTS, patch: { "/assets/css/flows-net-map.css": edits } });
  await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
  await page.click("#mkNet .nm-seg button[data-view='table']");
  await page.click("#mkNet .nm-stage .nm-link");
  await page.waitForSelector("#mkNet dialog[open] tbody tr");
  ok((await dialogFaults(page)).length > 0, `PLANTED WRONG BUILD FAILS THE DIALOG CHECK: ${name}`);
  await context.close();
}

for (const [name, edits, fn] of NEW_MUTANTS) {
  const { context, page } = await openMap(browser, { alerts: ALERTS, patch: { [MAP]: edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    await stable(page);
    let bad;
    try { bad = await fn(page); } catch (e) { bad = ["threw: " + String(e.message).split("\n")[0]]; }
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS ITS OWN CHECK: ${name} (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

for (const [name, edits] of [
  ["the only-name phrase is used for a name that is not alone in its sector", [["n.v >= sec.v * 0.999999", "n.v >= sec.v * 0.3"]]],
  ["the name's flagged total includes another ticker", [["r.t.trim().toUpperCase() === n.ticker && ", ""]]],
  ["a fully sided name prints a flagged clause", [["fl > n.v * 1.000001", "fl > n.v * 0"]]],
]) {
  const { context, page } = await openMap(browser, { alerts: ONLY_ALERTS, patch: { [MAP]: edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    await stable(page);
    const bad = await onlyFaults(page);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS THE FLAGGED AND ONLY-NAME CHECK: ${name} (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

const FORCED_CSS = [
  ["the labels, figures and headings are not forced to the text colour", [[".nm-lb, .nm-fg, .nm-cap { fill: CanvasText; }", ""]]],
  ["the selected chip's border keeps the page colour", [["stroke: Highlight; stroke-width: 3;", "stroke-width: 3;"]]],
  ["a pressed segment has no outline", [[".nm-seg button[aria-pressed=\"true\"] { outline: 2px solid CanvasText; }", ""]]],
  ["the colour swatches are forced to the canvas", [["{ forced-color-adjust: none; border: 1px solid CanvasText; }", "{ }"]]],
  ["the band swatch is forced to the canvas", [[".nm-sw.s-band { background: CanvasText; opacity: 1; }", ""]]],
];
for (const [name, edits] of FORCED_CSS) {
  const { context, page } = await openMap(browser, { alerts: ALERTS, patch: { "/assets/css/flows-net-map.css": edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    await stable(page);
    const bad = await forcedFaults(page);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS THE FORCED COLOURS CHECK: ${name} (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}
{
  const css = fs.readFileSync(path.join(ROOT, "assets/css/flows-net-map.css"), "utf8");
  const at = css.indexOf("@media (forced-colors: active) {\n  .nm-box");
  const block = css.slice(at, css.indexOf("\n}\n", at));
  ok(at > 0, "the forced-colors block of the network is in the sheet");
  ok(block.includes(".nm-seg button[aria-pressed=\"true\"]"), "the forced-colors block marks the pressed segments of the network");
}

for (const [name, edits] of [
  ["the model carries no feed name for a sector", { "/assets/js/flows-net.js": [[", secFull: p.g.short !== undefined || /^x:/.test(p.g.k) ? p.g.full : undefined", ""]] }],
  ["a folded sector falls back to the model's short name", { [MAP]: [["if (full) return full;", ""]] }],
]) {
  const { context, page } = await openMap(browser, { alerts: FOLD_ALERTS, viewport: { width: 1440, height: 440 }, patch: edits });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    const bad = await foldedSectorFaults(page);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS ITS OWN CHECK: ${name} (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

{
  const edits = [["@media (pointer: coarse) { .nm-tbl td a { min-height: 44px; min-width: 44px; } }\n", ""]];
  const { context, page } = await openMap(browser, { alerts: ALERTS, viewport: { width: 390, height: 844 }, coarse: true, patch: { "/assets/css/flows-net-map.css": edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    const bad = await linkCoarseFaults(page);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS THE COARSE LINK CHECK: the ticker links keep their desktop size on a touch screen (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

for (const [name, edits] of [
  ["the fold button has no coarse target", [[".nm-seg button, .nm-link, .nm-find, .nm-tbl .nm-fold { min-height: 44px; }", ".nm-seg button, .nm-link, .nm-find { min-height: 44px; }"]]],
]) {
  const { context, page } = await openMap(browser, { alerts: ALERTS, viewport: { width: 390, height: 844 }, coarse: true, patch: { "/assets/css/flows-net-map.css": edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    const bad = await foldCoarseFaults(page);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS THE COARSE FOLD CHECK: ${name} (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

{
  const edits = [["@media (pointer: coarse) { .nm-ctl .ui-info { width: 44px; height: 44px; margin: 0; } }", ""]];
  const { context, page } = await openMap(browser, { alerts: ALERTS, viewport: { width: 390, height: 844 }, coarse: true, patch: { "/assets/css/flows-net-map.css": edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    const bad = await infoFaults(page, true);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS THE COARSE INFORMATION BUTTON CHECK: the button keeps its 26 px size on a touch screen (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

for (const [name, edits] of [
  ["the fold ring is not inset", [[".nm-tbl .nm-fold:focus-visible { outline-offset: -2px; }", ""]]],
]) {
  const { context, page } = await openMap(browser, { alerts: ALERTS, patch: { "/assets/css/flows-net-map.css": edits } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    const bad = await foldFaults(page);
    ok(bad.some((m) => /focus ring/.test(m)), `PLANTED WRONG BUILD FAILS THE FOLD RING CHECK: ${name} (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

{
  const { context, page } = await openMap(browser, { alerts: ALERTS, viewport: { width: 390, height: 844 }, coarse: true, patch: { [MAP]: [["const costOf = () => (tall ? 45 : 30);", "const costOf = () => 30;"], ["btn = tall ? 44 : 28;", "btn = 28;"]] } });
  try {
    await page.waitForSelector("#mkNet .nm-chip", { timeout: 20000 });
    const bad = await foldCoarseFaults(page);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS THE COARSE FOLD CHECK: the phone table is budgeted at the desktop row and button heights (${bad[0] || "not caught"})`);
  } finally {
    await context.close();
  }
}

near(EXP.flagged, ALERTS.rows.reduce((a, r) => a + r.prem, 0), "the independent flagged total is the sum of the windows' premium");
ok(EXP.total < EXP.flagged, "and the sided total is the part of it with a stated side");
ok(!/\bat (the )?(ask|bid)\b/i.test(SRC), "no feed term in the module's source");

await browser.close();
console.log(`flows-net-map-render: ${checks} checks, every chip, band and readout of the Market flow network identified against independent sums at 1440, 1024 and 390 px, its table twin and legend, its caption, fold buttons and sector wording, and ${MUTANTS.length + NEW_MUTANTS.length} planted wrong builds`);
