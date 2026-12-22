import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { launch } from "./lib/browser.mjs";
import { openMarket, alertsFixture, universeFixture, NAMES, SESSION } from "./lib/market-fixtures.mjs";
import { nightlyEmit, emitRead } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-market-river.js"), "utf8");
const JS = "/assets/js/flows-market-river.js";
const RICH_DAY = "2026-08-24";

const ET_HM = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const etMinute = (ms) => { const p = ET_HM.formatToParts(new Date(ms)); const g = (k) => Number(p.find((x) => x.type === k).value); return g("hour") * 60 + g("minute"); };
const trt = (ms) => { const m = Math.floor(((ms / 60000) % 1440 + 1440 + 180) % 1440); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
const FUNDS = new Set(["SPY", "QQQ", "IWM", "DIA"]);
const stated = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const scaled = (r) => {
  const A = stated(r.askPrem), B = stated(r.bidPrem), a0 = A || 0, b0 = B || 0, k = a0 + b0 > r.prem ? r.prem / (a0 + b0) : 1;
  return { a: a0 * k, b: b0 * k, both: A !== null && B !== null };
};
const sideOf = (r) => {
  if (r.cp !== "C" && r.cp !== "P") return "nx";
  const { a, b, both } = scaled(r);
  if (!both || a + b === 0) return "nx";
  const cls = +(((a + b) / r.prem) * 100).toFixed(0), share = +((a / (a + b)) * 100).toFixed(0);
  if (cls < 50) return "nx";
  const ask = share >= 65, bid = share <= 35;
  if (!ask && !bid) return "nx";
  return r.cp === "C" ? (ask ? "up" : "down") : (ask ? "down" : "up");
};
const dollars = (r) => {
  const { a, b } = scaled(r);
  if (r.cp !== "C" && r.cp !== "P") return { up: 0, down: 0, nx: r.prem };
  return r.cp === "C" ? { up: a, down: b, nx: Math.max(0, r.prem - a - b) } : { up: b, down: a, nx: Math.max(0, r.prem - a - b) };
};
function expected(alerts, universe) {
  const sec = new Map(universe.t.map((t, i) => [t, universe.sec[i] >= 0 ? universe.sectors[universe.sec[i]] : null]));
  const windows = alerts.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.prem > 0 && Number.isFinite(Date.parse(r.spanStart))).map(({ r, i }) => ({ i, t: r.t, lane: FUNDS.has(r.t) ? "Index funds" : sec.get(r.t) || "No sector", ms: Date.parse(r.spanStart), minute: etMinute(Date.parse(r.spanStart)), prem: r.prem, side: sideOf(r), d: dollars(r) }));
  const lanes = new Map();
  for (const w of windows) { const l = lanes.get(w.lane) || { name: w.lane, prem: 0, n: 0, up: 0, down: 0, nx: 0 }; l.prem += w.prem; l.n++; l.up += w.d.up; l.down += w.d.down; l.nx += w.d.nx; lanes.set(w.lane, l); }
  const order = [...lanes.values()].sort((a, b) => b.prem - a.prem || (a.name < b.name ? -1 : 1)).map((l) => l.name);
  const pMax = Math.max(...windows.map((w) => w.prem));
  const openMs = Math.min(...windows.map((w) => w.ms - (w.minute - 570) * 60000));
  return { windows, order, lanes, pMax, openMs, total: windows.reduce((a, w) => a + w.prem, 0) };
}
function camera({ cx, cy, scale, yaw, pitch, dist }) {
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (x, y, z) => {
    const X = x * cyw + z * syw;
    let Z = -x * syw + z * cyw;
    const Y = y * cp + Z * sp;
    Z = Z * cp - y * sp;
    const k = dist / (dist + Z);
    return { x: cx + X * k * scale, y: cy - Y * k * scale, k };
  };
}

const INSPECT = () => {
  const host = document.getElementById("mkRiver");
  const api = window.FlowsUI.river && window.FlowsUI.river.of(host);
  if (!api) return { none: true, state: host && host.querySelector(".mk-rv") ? host.querySelector(".mk-rv").dataset.state : null, text: host ? host.textContent : "" };
  const M = api.model(), SC = api.scene();
  const wrap = host.querySelector(".mk-rv");
  const canvas = host.querySelector("canvas");
  const cr = canvas.getBoundingClientRect();
  const mod = document.getElementById("mkRiverCard").getBoundingClientRect();
  return {
    state: wrap.dataset.state, read: host.querySelector(".mk-rv-read").textContent, empty: host.querySelector(".mk-rv-empty").textContent, note: host.querySelector(".mk-rv-note").textContent,
    label: canvas.getAttribute("aria-label"), paints: api.paints(), reduced: api.reduced(),
    canvas: { w: cr.width, h: cr.height, left: cr.left, top: cr.top }, mod: { bottom: mod.bottom, right: mod.right },
    page: { sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth },
    model: M && { session: M.session, openMs: M.openMs, readMs: M.readMs, total: M.total, pMax: M.pMax, dropped: M.dropped, tideWhy: M.tideWhy, marketTideWhy: M.marketTideWhy, steps: M.steps, lanes: M.lanes.map((l) => ({ name: l.name, k: l.k, prem: l.prem, n: l.n, up: l.up, down: l.down, nx: l.nx, tide: l.tide, path: l.path, tideWhy: l.tideWhy, tideNote: l.tideNote })) },
    scene: SC && { cam: SC.cam, xr: SC.xr, zr: SC.zr, openMs: SC.openMs, endMs: SC.endMs, phone: SC.phone, secMax: SC.secMax, nowZ: SC.nowZ, tide: Boolean(SC.tide),
      spheres: SC.spheres.map((s) => ({ i: s.w.i, t: s.w.t, lane: s.w.lane, ms: s.w.ms, prem: s.w.prem, side: s.w.side, x: s.x, z: s.z, r: s.r, px: s.px, py: s.py, pr: s.pr })),
      tiles: SC.tiles.map((t) => ({ lane: t.lane, k: t.k, v: t.v, pts: t.pts })), ticks: SC.ticks.map((t) => ({ ms: t.ms, text: t.text })) },
    labels: api.labels().labels, dropped: api.labels().dropped.length,
    hits: [...host.querySelectorAll(".mk-rv-hit")].map((a) => ({ t: a.dataset.t, i: Number(a.dataset.i), tab: a.tabIndex, href: a.getAttribute("href"), w: a.getBoundingClientRect().width, label: a.getAttribute("aria-label") })),
    lanesUi: [...host.querySelectorAll(".mk-rv-lane")].map((b) => b.dataset.lane),
    tables: [...host.querySelectorAll(".mk-rv-t")].map((t) => ({ caption: t.querySelector("caption").textContent, rows: [...t.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent)) })),
  };
};
const PIXELS = (pts) => {
  const canvas = document.querySelector("#mkRiver canvas");
  const g = canvas.getContext("2d");
  const dpr = canvas.width / canvas.getBoundingClientRect().width;
  return pts.map(([x, y]) => [...g.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data]);
};

function verify(f, EXP, { tiles = null, phone = false } = {}) {
  const bad = [];
  const need = (c, m) => { if (!c) bad.push(m); };
  if (f.none) return ["the river did not mount: " + (f.state || "") + " " + f.text.slice(0, 80)];
  need(f.state === "ok", "state is " + f.state);
  const SC = f.scene, M = f.model;
  if (!SC || !M) return bad.concat(["no scene"]);
  need(M.lanes.map((l) => l.name).join("|") === EXP.order.join("|"), "lane order " + M.lanes.map((l) => l.name).join("|") + " is not by flagged premium " + EXP.order.join("|"));
  for (const l of M.lanes) { const e = EXP.lanes.get(l.name); need(e && Math.abs(e.prem - l.prem) < 1 && e.n === l.n, "lane " + l.name + " sums " + l.prem + "/" + l.n + " against " + (e && e.prem + "/" + e.n)); need(e && Math.abs(e.up - l.up) < 1e-6 && Math.abs(e.down - l.down) < 1e-6 && Math.abs(e.nx - l.nx) < 1e-6, "lane " + l.name + " splits " + l.up + "/" + l.down + "/" + l.nx + " against " + (e && e.up + "/" + e.down + "/" + e.nx)); need(e && Math.abs(l.up + l.down + l.nx - l.prem) < 1e-6, "lane " + l.name + " splits do not add to its premium"); }
  need(SC.spheres.length === EXP.windows.length, SC.spheres.length + " spheres for " + EXP.windows.length + " windows");
  need(Math.abs(M.openMs - EXP.openMs) < 1, "open at " + M.openMs + " not " + EXP.openMs);
  const cam = camera(SC.cam);
  const LW = 2 * SC.xr / M.lanes.length;
  const zOf = (ms) => SC.zr - 2 * SC.zr * (ms - SC.openMs) / (SC.endMs - SC.openMs);
  const byI = new Map(EXP.windows.map((w) => [w.i, w]));
  let rBad = 0, zBad = 0, laneBad = 0, projBad = 0, sideBad = 0;
  const big = SC.spheres.find((s) => s.prem === EXP.pMax);
  for (const s of SC.spheres) {
    const w = byI.get(s.i);
    if (!w) { bad.push("sphere " + s.i + " has no window"); continue; }
    if (w.side !== s.side) sideBad++;
    const k = M.lanes.find((l) => l.name === w.lane).k;
    if (!(s.x >= -SC.xr + LW * k - 1e-9 && s.x <= -SC.xr + LW * (k + 1) + 1e-9)) laneBad++;
    if (Math.abs(s.z - zOf(w.ms)) > 1e-9) zBad++;
    if (big && Math.abs(s.r / big.r - (0.03 + 0.12 * Math.sqrt(w.prem / EXP.pMax)) / (0.03 + 0.12)) > 1e-9) rBad++;
    const q = cam(s.x, s.r, s.z);
    if (Math.abs(q.x - s.px) > 0.01 || Math.abs(q.y - s.py) > 0.01 || Math.abs(s.r * q.k * SC.cam.scale - s.pr) > 0.01) projBad++;
  }
  need(!sideBad, sideBad + " spheres carry the wrong side");
  need(!laneBad, laneBad + " spheres sit outside their lane");
  need(!zBad, zBad + " spheres are not at their minute");
  need(!rBad, rBad + " sphere radii are not 0.03 + 0.12 sqrt(premium / largest)");
  need(!projBad, projBad + " spheres are not where the camera puts them");
  for (const s of SC.spheres) for (const u of SC.spheres) if (s.lane === u.lane && s.ms > u.ms && !(s.z < u.z)) { bad.push("a later window is not nearer the front"); break; }
  need(SC.nowZ !== null && Math.abs(SC.nowZ - zOf(Math.min(M.readMs, SC.endMs))) < 1e-9, "the now line is not at the last read");
  need(f.labels.some((l) => l.text === "read " + trt(M.readMs) + " TRT"), "the last read is not stamped in TRT (" + trt(M.readMs) + ")");
  for (const t of SC.ticks) need(t.text === trt(t.ms) && t.ms % 3600000 === 0, "tick " + t.text + " is not the TRT hour " + trt(t.ms));
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  let over = 0, out = 0;
  f.labels.forEach((a, i) => { f.labels.forEach((b, j) => { if (j > i && hit(a.box, b.box)) over++; }); if (a.box[0] < 0 || a.box[1] < 0 || a.box[2] > f.canvas.w + 0.5 || a.box[3] > f.canvas.h + 0.5) out++; });
  need(!over, over + " label pairs overlap");
  need(!out, out + " labels leave the canvas");
  if (!phone) for (const l of M.lanes) need(f.labels.some((x) => x.text === ({ "Technology": "Tech", "Consumer Cyclical": "Cyclicals", "Communication Services": "Comms", "Financial Services": "Financials", "Consumer Defensive": "Defensives", "Basic Materials": "Materials", "Real Estate": "Real estate" }[l.name] || l.name)), "lane " + l.name + " has no header label");
  const topN = EXP.windows.slice().sort((a, b) => b.prem - a.prem || a.i - b.i).slice(0, phone ? 7 : 12);
  for (const w of topN) need(f.labels.some((x) => x.text.startsWith(w.t + " $")) || f.dropped > 0, "largest window " + w.t + " unlabelled");
  need(f.labels.some((x) => x.text.startsWith(topN[0].t + " $")), "THE LARGEST WINDOW, THE ONE THE READOUT NAMES, HAS NO LABEL ON THE CANVAS");
  need(f.hits.length === Math.min(40, EXP.windows.length) && f.hits[0].i === topN[0].i && f.hits.filter((h) => h.tab === 0).length === 1, "hit targets: " + f.hits.length + ", first " + (f.hits[0] && f.hits[0].t) + ", in tab order " + f.hits.filter((h) => h.tab === 0).length);
  need(f.hits.every((h) => h.w >= 28 && /^\/flows\/ticker\/\?t=/.test(h.href) && h.label.includes("TRT") && h.label.includes("$")), "a hit target is small, unlinked or unlabelled");
  need(f.lanesUi.join("|") === EXP.order.join("|"), "lane buttons");
  need(f.read.startsWith("Largest window: " + topN[0].t) && f.read.includes(trt(topN[0].ms) + " TRT"), "the readout at rest is not the largest window: " + f.read);
  need(f.tables.length === 2 && f.tables[0].rows.length === EXP.order.length && f.tables[0].rows.map((r) => r[0]).join("|") === EXP.order.join("|") && f.tables[1].rows.length === Math.min(40, EXP.windows.length), "the table twin");
  need(/TRT/.test(f.label) && !/ET\b|Eastern|UTC/.test(f.label + f.note + f.read), "a zone other than TRT is named");
  need(f.page.sh <= f.page.ih + 1 && f.page.sw <= f.page.iw, "the page scrolls " + JSON.stringify(f.page));
  need(f.canvas.top + f.canvas.h <= f.mod.bottom + 1 && f.canvas.left + f.canvas.w <= f.mod.right + 1, "the canvas leaves its module");
  if (tiles) {
    const { steps, rows, etf } = tiles;
    need(M.steps.length === steps.length && M.steps.every((s, i) => s === steps[i]), "the floor steps are not the breadth key's " + steps.length);
    for (const l of M.lanes) {
      const want = l.name === "Index funds" ? steps.map((_, k) => ["SPY", "QQQ", "IWM", "DIA"].filter((T) => etf[T] && etf[T].status === "ok").reduce((a, T) => a + etf[T].net[k], 0)) : rows[l.name] && rows[l.name].status === "ok" ? rows[l.name].net : null;
      const got = SC.tiles.filter((t) => t.lane === l.name).sort((a, b) => a.k - b.k).map((t) => t.v);
      if (want === null) need(got.every((v) => v === null) && typeof l.tideWhy === "string" && l.tideWhy.length > 8, "lane " + l.name + " should carry no tide, with a reason");
      else need(got.length === want.length && got.every((v, k) => Math.abs(v - want[k]) < 0.5) && Math.abs(l.tide - want[want.length - 1]) < 0.5, "lane " + l.name + " tiles are not the sector's tide path");
    }
    need(M.tideWhy === null, "tide why " + M.tideWhy);
  } else need(SC.tiles.every((t) => t.v === null) && typeof M.tideWhy === "string", "with no breadth key the floors must carry no tide and say why");
  return bad;
}

const browser = await launch();
const alerts = alertsFixture(), universe = universeFixture();
const EXP = expected(alerts, universe);
{
  const html = PAGES.marketPage({ username: "u", owner: true, scenes: true });
  ok(html.indexOf('id="mkP-floor"') < html.indexOf('id="mkP-session"') && html.indexOf('id="mkP-session"') < html.indexOf('id="mkP-tide"') && /data-defer="river"/.test(html), "THE SESSION IS THE MARKET PAGE'S SECOND VIEW, LOADED AS THE river DEFER GROUP");
  ok(!/\/\/|\/\*/.test(SRC.replace(/"[^"\n]*"|'[^'\n]*'/g, "")), "no comment in the module");
  ok(EXP.windows.length === 160 && EXP.order.length >= 8, "the fixture: " + EXP.windows.length + " windows in " + EXP.order.length + " lanes");
  console.log("  lanes by hand: " + EXP.order.map((n) => n + " " + Math.round(EXP.lanes.get(n).prem / 1e5) / 10 + "M").join(", "));
}
async function open(o = {}) {
  const r = await openMarket(browser, { hash: "#view=session", ...o });
  await r.page.waitForFunction(() => { const h = document.getElementById("mkRiver"); return h && window.FlowsUI.river && window.FlowsUI.river.of(h) && window.FlowsUI.river.of(h).scene() !== null || (h && h.querySelector(".mk-rv") && h.querySelector(".mk-rv").dataset.state !== "pending" && h.querySelector(".mk-rv").dataset.state !== "ok"); }, null, { timeout: 15000 }).catch(() => {});
  await r.page.waitForTimeout(400);
  return r;
}
const RIVER_TAKE = (a) => window.FlowsUI.river.of(document.getElementById("mkRiver")).take(a, { state: "ok" });
const RIVER_NOW = () => { const a = document.activeElement; return { t: a.dataset.t || null, i: a.dataset.i || null, lane: a.dataset.lane || null, pressed: a.getAttribute("aria-pressed"), read: document.querySelector(".mk-rv-read").textContent }; };
async function riverFocusRun(page) {
  await page.focus('.mk-rv-hit[tabindex="0"]');
  await page.keyboard.press("ArrowRight");
  const hitBefore = await page.evaluate(RIVER_NOW);
  await page.evaluate(RIVER_TAKE, alerts);
  const hitAfter = await page.evaluate(RIVER_NOW);
  await page.keyboard.press("Escape");
  const escBefore = await page.evaluate(RIVER_NOW);
  await page.evaluate(RIVER_TAKE, alerts);
  const escAfter = await page.evaluate(RIVER_NOW);
  await page.locator(".mk-rv-lane").first().click();
  const laneBefore = await page.evaluate(RIVER_NOW);
  await page.evaluate(RIVER_TAKE, alerts);
  const laneAfter = await page.evaluate(RIVER_NOW);
  return { hitBefore, hitAfter, escBefore, escAfter, laneBefore, laneAfter };
}
const HITS_AT = () => {
  const hits = [...document.querySelectorAll("#mkRiver .mk-rv-hit")].map((a) => { const r = a.getBoundingClientRect(); return { rank: Number(a.dataset.rank), cx: r.left + r.width / 2, cy: r.top + r.height / 2, rad: r.width / 2, z: getComputedStyle(a).zIndex }; });
  const lanes = [...document.querySelectorAll("#mkRiver .mk-rv-lane")].map((b) => { const r = b.getBoundingClientRect(); return { name: b.dataset.lane, l: r.left, t: r.top, r: r.right, b: r.bottom, z: getComputedStyle(b).zIndex }; });
  const inLane = (x, y) => lanes.some((q) => x >= q.l && x <= q.r && y >= q.t && y <= q.b);
  const out = { wrong: [], checked: 0, auto: hits.filter((x) => x.z === "auto").length, laneAuto: lanes.filter((x) => x.z === "auto").length, laneWrong: [], covered: 0 };
  for (const a of hits.filter((x) => x.rank < 12)) {
    if (inLane(a.cx, a.cy)) continue;
    const want = Math.min(...hits.filter((o) => Math.hypot(a.cx - o.cx, a.cy - o.cy) <= o.rad - 0.5).map((o) => o.rank));
    const el = document.elementFromPoint(a.cx, a.cy), h = el && el.closest ? el.closest(".mk-rv-hit") : null;
    out.checked++;
    if (!h || Number(h.dataset.rank) !== want) out.wrong.push([a.rank, want, h ? Number(h.dataset.rank) : null]);
    if (want !== a.rank) out.covered++;
  }
  for (const q of lanes) {
    const x = (q.l + q.r) / 2, y = (q.t + q.b) / 2;
    const el = document.elementFromPoint(x, y), b = el && el.closest ? el.closest(".mk-rv-lane") : null;
    if (!b || b.dataset.lane !== q.name) out.laneWrong.push(q.name);
  }
  return out;
};
const hitFaults = async (page) => {
  const x = await page.evaluate(HITS_AT);
  const bad = [];
  if (x.auto) bad.push(x.auto + " hit links have no stacking order");
  if (x.laneAuto) bad.push(x.laneAuto + " lane buttons have no stacking order");
  if (x.wrong.length) bad.push("the centre of a large sphere reaches another link: " + JSON.stringify(x.wrong.slice(0, 4)));
  if (x.laneWrong.length) bad.push("a lane button's centre reaches another element: " + x.laneWrong.join(", "));
  if (x.checked < 6) bad.push("only " + x.checked + " sphere centres could be tested");
  return bad;
};
const FOCUS_NOW = () => ({ el: window.__fk = document.activeElement, tabs: [...document.querySelectorAll("#mkRiver .mk-rv-hit")].filter((a) => a.tabIndex === 0).length, pressed: [...document.querySelectorAll("#mkRiver .mk-rv-lane")].filter((b) => b.getAttribute("aria-pressed") === "true").length });
const focusFaults = async (page, errors) => {
  const bad = [];
  const paints = () => page.evaluate(() => window.FlowsUI.river.of(document.getElementById("mkRiver")).paints());
  await page.evaluate(() => { window.__fh = document.querySelector('#mkRiver .mk-rv-hit[data-rank="1"]'); });
  const p0 = await paints();
  await page.focus('#mkRiver .mk-rv-hit[data-rank="1"]');
  await page.waitForTimeout(250);
  const p1 = await paints();
  const st = await page.evaluate(() => ({ same: document.activeElement === window.__fh && window.__fh.isConnected, tabs: [...document.querySelectorAll("#mkRiver .mk-rv-hit")].filter((a) => a.tabIndex === 0).map((a) => a.dataset.rank), focusedTab: window.__fh.tabIndex }));
  if (errors.length) bad.push("the page threw on focus: " + String(errors[0]).slice(0, 80));
  if (p1 - p0 !== 1) bad.push("one focus painted " + (p1 - p0) + " times");
  if (!st.same) bad.push("the focused link was replaced");
  if (st.tabs.join() !== "1" || st.focusedTab !== 0) bad.push("the roving tab stop is " + st.tabs);
  await page.evaluate(() => { window.__fl = document.querySelector("#mkRiver .mk-rv-lane"); });
  const q0 = await paints();
  await page.focus("#mkRiver .mk-rv-lane");
  await page.waitForTimeout(250);
  const q1 = await paints();
  const lt = await page.evaluate(() => ({ same: document.activeElement === window.__fl, pressed: [...document.querySelectorAll("#mkRiver .mk-rv-lane")].map((b) => b.getAttribute("aria-pressed")), tabs: [...document.querySelectorAll("#mkRiver .mk-rv-hit")].filter((a) => a.tabIndex === 0).length }));
  if (errors.length) bad.push("the page threw on a lane focus: " + String(errors[0]).slice(0, 80));
  if (q1 - q0 !== 1) bad.push("one lane focus painted " + (q1 - q0) + " times");
  if (!lt.same) bad.push("the focused lane button was replaced");
  if (lt.pressed.filter((v) => v === "true").length !== 1 || lt.pressed[0] !== "true") bad.push("aria-pressed is " + lt.pressed);
  return bad;
};
const riverFocusOk = (r) => r.hitBefore.t !== null && r.hitAfter.t === r.hitBefore.t && r.hitAfter.i === r.hitBefore.i && r.hitAfter.read === r.hitBefore.read && r.escBefore.i !== null && r.escAfter.i === r.escBefore.i && r.escAfter.pressed === null && r.laneBefore.lane !== null && r.laneAfter.lane === r.laneBefore.lane && r.laneAfter.pressed === "true";
try {
  for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
    const { context, page, errors } = await open({ viewport: { width: w, height: h }, coarse: w < 500 });
    const f = await page.evaluate(INSPECT);
    eq(verify(f, EXP, { phone: w < 640 }), [], `${w}x${h}: EVERY SPHERE IS AT ITS MINUTE IN ITS LANE WITH AREA ITS PREMIUM, LABELS DO NOT OVERLAP, THE PAGE DOES NOT SCROLL`);
    eq(errors, [], `${w}: no page error`);
    console.log(`  ${w}: ${f.scene.spheres.length} spheres, ${f.labels.length} labels drawn, ${f.dropped} dropped, canvas ${Math.round(f.canvas.w)}x${Math.round(f.canvas.h)}`);
    if (w === 1440) {
      await page.focus('.mk-rv-hit[tabindex="0"]');
      await page.waitForFunction(() => document.documentElement.dataset.focusKeep === "on");
      const act = await page.evaluate(() => document.activeElement.className);
      const first = await page.evaluate(() => ({ t: document.activeElement.dataset.t, read: document.querySelector(".mk-rv-read").textContent }));
      const top = EXP.windows.slice().sort((a, b) => b.prem - a.prem || a.i - b.i);
      eq(first.t, top[0].t, "THE ONE HIT IN THE TAB ORDER IS THE LARGEST WINDOW (" + act + ")");
      ok(first.read.startsWith(top[0].t) && first.read.includes("$"), "and the readout names it: " + first.read);
      await page.keyboard.press("ArrowRight");
      eq(await page.evaluate(() => document.activeElement.dataset.t), top[1].t, "ArrowRight moves to the second largest");
      await page.keyboard.press("End");
      const last = await page.evaluate(() => Number(document.activeElement.dataset.rank));
      eq(last, Math.min(40, top.length) - 1, "End reaches the last hit target");
      await page.keyboard.press("Home");
      eq(await page.evaluate(() => document.activeElement.dataset.t), top[0].t, "Home returns to the first");
      const sel = await page.evaluate(() => { const a = document.activeElement; return { href: a.getAttribute("href"), paints: window.FlowsUI.river.of(document.getElementById("mkRiver")).paints() }; });
      eq(sel.href, "/flows/ticker/?t=" + top[0].t, "Enter would open the name's ticker page: the hit is a link");
      const held = await riverFocusRun(page);
      ok(riverFocusOk(held), `A REFRESH OF THE FLAGGED WINDOWS KEEPS FOCUS ON THE SAME WINDOW LINK AND THE SAME OPENED LANE (${JSON.stringify(held)})`);
      await page.mouse.move(2, 2);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.activeElement && document.activeElement !== document.body, null, { timeout: 5000 });
      await page.evaluate(() => document.activeElement.blur());
      const rest = await page.waitForFunction(() => document.querySelector(".mk-rv-read").textContent.startsWith("Largest window"), null, { timeout: 5000 })
        .then(() => "", () => page.evaluate(() => JSON.stringify({ read: document.querySelector(".mk-rv-read").textContent.slice(0, 90), over: [...document.querySelectorAll(".mk-rv-hit:hover, .mk-rv-lane:hover")].map((x) => x.className + " " + (x.dataset.t || x.dataset.lane)), focus: document.activeElement && (document.activeElement.className || document.activeElement.localName) })));
      eq(rest, "", "Escape clears the selection: nothing but the largest window is read once focus leaves and the pointer is elsewhere");
      await page.click(".mk-rv-tb");
      const dlgState = await page.evaluate(() => { const d = document.querySelector(".mk-rv-dlg"); return { open: d.open, tables: d.querySelectorAll(".mk-rv-t").length, fits: d.getBoundingClientRect().height <= innerHeight + 1 }; });
      eq(dlgState, { open: true, tables: 2, fits: true }, "THE TABLES BUTTON OPENS THE TWIN IN A DIALOG THAT FITS THE SCREEN");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
      eq(await page.evaluate(() => ({ open: document.querySelector(".mk-rv-dlg").open, hidden: document.querySelector(".mk-rv-tables").hidden })), { open: false, hidden: true }, "and Escape closes it, hiding the tables again");
      const before = await page.evaluate(() => window.FlowsUI.river.of(document.getElementById("mkRiver")).paints());
      await page.waitForTimeout(2000);
      const after = await page.evaluate(() => window.FlowsUI.river.of(document.getElementById("mkRiver")).paints());
      eq(after, before, "PAINT CENSUS AT REST IS ZERO over two seconds");
      await page.locator(".mk-rv-lane").first().click();
      const laneRead = await page.evaluate(() => document.querySelector(".mk-rv-read").textContent);
      ok(laneRead.startsWith(({ "Technology": "Tech" }[EXP.order[0]] || EXP.order[0]) + " lane") && laneRead.includes("windows") && laneRead.includes("no tide"), "a lane header reads the lane's totals and says it has no tide: " + laneRead);
      const cpu = await page.evaluate(() => {
        const api = window.FlowsUI.river.of(document.getElementById("mkRiver"));
        const cv = document.createElement("canvas"); cv.width = 1200; cv.height = 500; const g = cv.getContext("2d");
        const ref = () => { const t0 = performance.now(); for (let r = 0; r < 20; r++) { for (let i = 0; i < 160; i++) { g.beginPath(); g.arc(20 + (i * 37) % 1160, 20 + (i * 53) % 460, 12, 0, 6.283); g.fillStyle = "rgb(" + (i % 255) + ",120,90)"; g.fill(); } for (let i = 0; i < 60; i++) { g.font = "11px sans-serif"; g.fillText("label " + i, (i * 97) % 1100, 20 + (i * 13) % 460); } } return (performance.now() - t0) / 20; };
        const s = [], rr = [];
        for (let k = 0; k < 4; k++) { s.push(api.measure(30)); rr.push(ref()); }
        const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
        return { subject: med(s), ref: med(rr) };
      });
      console.log(`  frame cost: ${cpu.subject.toFixed(2)} ms a paint (reference canvas workload ${cpu.ref.toFixed(2)} ms, ratio ${(cpu.subject / cpu.ref).toFixed(2)})`);
      ok(cpu.subject <= Math.max(12, cpu.ref * 3), "A PAINT COSTS AT MOST THREE TIMES THE REFERENCE CANVAS WORKLOAD (floor 12 ms): " + cpu.subject.toFixed(2) + " against " + cpu.ref.toFixed(2));
    }
    if (w !== 1024) {
      eq(await hitFaults(page), [], `${w}x${h}: THE CENTRE OF EACH OF THE TWELVE LARGEST SPHERES REACHES ITS OWN LINK, AND A LANE BUTTON KEEPS ITS OWN CENTRE`);
    }
    await context.close();
  }

  {
    const { context, page, errors } = await open();
    eq(await focusFaults(page, errors), [], "A FOCUS ON A SPHERE LINK OR A LANE BUTTON PAINTS ONCE, KEEPS THE SAME NODE, THE ROVING TAB STOP AND NO PAGE ERROR");
    await page.evaluate(() => { window.__nav = null; });
    await page.route("**/flows/ticker/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>ticker</title>" }));
    const top0 = EXP.windows.slice().sort((a, b) => b.prem - a.prem || a.i - b.i)[0];
    const box = await page.evaluate(() => { const a = document.querySelector('#mkRiver .mk-rv-hit[data-rank="0"]'); const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.move(box.x, box.y);
    const readNow = await page.evaluate(() => document.querySelector(".mk-rv-read").textContent);
    ok(readNow.startsWith(top0.t), "a pointer on the largest sphere's centre reads that window: " + readNow);
    await Promise.all([page.waitForURL((u) => /\/flows\/ticker\/\?t=/.test(u.href), { timeout: 8000 }), page.mouse.click(box.x, box.y)]);
    ok(new URL(page.url()).searchParams.get("t") === top0.t, "A CLICK ON THE LARGEST SPHERE OPENS ITS TICKER PAGE: " + page.url());
    eq(errors, [], "and no page error on the way");
    await context.close();
  }

  {
    const { context, page } = await open({ reduced: true });
    const f = await page.evaluate(INSPECT);
    ok(f.reduced, "the page reads reduced motion");
    eq(verify(f, EXP), [], "UNDER REDUCED MOTION THE SAME STILL FRAME IS DRAWN");
    await context.close();
  }

  {
    const dir = nightlyEmit();
    const lb = emitRead(dir, "live-breadth");
    const richAlerts = JSON.parse(JSON.stringify(alerts).replaceAll(SESSION, RICH_DAY));
    richAlerts.rows.push({ ...richAlerts.rows[0], t: "SYX901", prem: 450000, askPrem: 300000, bidPrem: 100000 });
    const E2 = expected(richAlerts, universe);
    const { context, page } = await open({ rich: true, alerts: richAlerts });
    const f = await page.evaluate(INSPECT);
    const steps = lb.sectors.t.map((s) => Date.parse(s));
    eq(verify(f, E2, { tiles: { steps, rows: lb.sectors.rows, etf: lb.etf } }), [], "WITH THE LIVE BREADTH KEY FOR THE SESSION, EVERY LANE FLOOR TILE IS THE SECTOR'S NET TIDE AT THAT STEP, THE INDEX LANE THE FUNDS' SUM");
    ok(f.scene.tide, "the market tide of the same session stands on the wall");
    const cam = camera(f.scene.cam);
    const cen = (t) => { const q = t.pts.map((p) => cam(p[0], p[1], p[2])); return [q.reduce((a, b) => a + b.x, 0) / 4, q.reduce((a, b) => a + b.y, 0) / 4]; };
    const clear = (t) => { const c = cen(t); return f.scene.spheres.every((s) => Math.hypot(s.px - c[0], s.py - c[1]) > s.pr * 2 + 6); };
    const laneMax = new Map(f.model.lanes.map((l) => [l.name, l.path ? Math.max(1, ...l.path.filter((v) => typeof v === "number").map(Math.abs)) : 1]));
    const strong = f.scene.tiles.filter((t) => t.v !== null && Math.abs(t.v) > laneMax.get(t.lane) * 0.6 && clear(t));
    const pos = strong.filter((t) => t.v > 0).slice(0, 6), neg = strong.filter((t) => t.v < 0).slice(0, 6);
    const nul = f.scene.tiles.filter((t) => t.v === null && clear(t)).slice(0, 4);
    const px = await page.evaluate(PIXELS, [...pos, ...neg, ...nul].map(cen));
    const P = px.slice(0, pos.length), N = px.slice(pos.length, pos.length + neg.length), Z = px.slice(pos.length + neg.length);
    ok(P.length >= 3 && P.every((c) => c[1] > c[0] + 10), "A STRONG POSITIVE TIDE TILE IS GREEN ON THE FLOOR: " + JSON.stringify(P.map((c) => c.slice(0, 3))));
    ok(N.length >= 1 && N.every((c) => c[0] > c[1] + 10), "a strong negative tide tile is red: " + JSON.stringify(N.map((c) => c.slice(0, 3))));
    ok(Z.length >= 1 && Z.every((c) => Math.abs(c[0] - c[1]) < 14 && Math.abs(c[2] - c[1]) < 30), "a lane with no tide is slate, never a colour: " + JSON.stringify(Z.map((c) => c.slice(0, 3))));
    const laneBtn = page.locator('.mk-rv-lane[data-lane="Technology"]');
    await laneBtn.click();
    const read = await page.evaluate(() => document.querySelector(".mk-rv-read").textContent);
    ok(read.includes("net option tide ") && !read.includes("no tide"), "the Tech lane readout names its tide: " + read);
    await context.close();
  }

  {
    const dir = nightlyEmit();
    const lb = emitRead(dir, "live-breadth");
    const steps = lb.sectors.t.map((s) => Date.parse(s));
    const richAlerts = JSON.parse(JSON.stringify(alerts).replaceAll(SESSION, RICH_DAY));
    const blank = (route, body) => {
      if (route !== "lk" || !body.keys || !body.keys.breadth) return;
      const e = body.keys.breadth.payload.etf;
      for (const T of ["IWM", "DIA"]) for (const k of ["net", "ncp", "npp", "nv"]) if (Array.isArray(e[T][k])) e[T][k] = e[T][k].map(() => null);
    };
    const want = steps.map((_, k) => lb.etf.SPY.net[k] + lb.etf.QQQ.net[k]);
    const fundsLane = async (o) => {
      const { context, page } = await open({ rich: true, alerts: richAlerts, tweak: blank, ...o });
      const f = await page.evaluate(INSPECT);
      await context.close();
      return f.model.lanes.find((l) => l.name === "Index funds") || null;
    };
    const lane = await fundsLane({});
    ok(lane && Array.isArray(lane.path) && lane.path.length === want.length && lane.path.every((v, k) => Math.abs(v - want[k]) < 0.5), "WITH IWM AND DIA SENT WITH PRICES AND NO PREMIUMS, THE FUNDS LANE IS THE SUM OF SPY AND QQQ, NOT A LANE WITH NO TIDE");
    eq(lane && lane.tideNote, "SPY and QQQ only; the feed sent no tide for IWM or DIA.", "and the lane names the funds it holds");
    const planted = await fundsLane({ patch: { [JS]: [["x.status === \"ok\" && Array.isArray(x.net) && x.net.some(isNum)) : [];", "x.status === \"ok\" && Array.isArray(x.net)) : [];"]] } });
    ok(!(planted && Array.isArray(planted.path) && planted.path.every((v, k) => Math.abs(v - want[k]) < 0.5)), "PLANTED WRONG BUILD FAILS: a fund series with no premiums summed into the lane");
  }

  {
    const { context, page } = await open({ alertsStatus: 500 });
    const f = await page.evaluate(INSPECT);
    ok(f.state === "unavailable" && /^Unavailable: /.test(f.empty) && /HTTP 500/.test(f.empty), "A FAILED FEED IS AN UNAVAILABLE STATE WITH ITS REASON: " + f.empty);
    await context.close();
  }
  {
    const { context, page } = await open({ alerts: { v: 1, status: "pending" } });
    const f = await page.evaluate(INSPECT);
    ok(f.state === "pending" && /^Pending: /.test(f.empty), "a pending feed says so: " + f.empty);
    await context.close();
  }
  {
    const { context, page } = await open({ alerts: { ...alerts, rows: [] } });
    const f = await page.evaluate(INSPECT);
    ok(f.state === "quiet" && /No flagged window/.test(f.empty) && /not a forecast/.test(f.empty), "an empty feed is a quiet reading, not a forecast: " + f.empty);
    await context.close();
  }
  {
    const noUni = { status: "pending" };
    const { context, page } = await open({ universe: noUni });
    const f = await page.evaluate(INSPECT);
    ok(f.state === "ok" && f.model.lanes.length === 2 && f.model.lanes.some((l) => l.name === "Sector unread") && f.model.lanes.some((l) => l.name === "Index funds"), "WITHOUT THE UNIVERSE EVERY NAME BUT THE FUNDS IS IN A Sector unread LANE: " + f.model.lanes.map((l) => l.name));
    await context.close();
  }

  const CROWDED = (() => {
    const c = JSON.parse(JSON.stringify(alerts));
    for (const r of c.rows) if (r.prem > 2.7e6) { const k = 2.7e6 / r.prem; r.prem = Math.round(r.prem * k); r.askPrem = Math.round(r.askPrem * k); r.bidPrem = r.bidPrem === null ? null : Math.round(r.bidPrem * k); }
    const at = (min) => new Date(Date.parse(SESSION + "T00:00:00-04:00") + min * 60000).toISOString();
    const spec = [["LLY", 3006268, 600], ["UNH", 3005748, 605], ["MRNA", 2990000, 610], ["NVDA", 2980000, 600], ["AAPL", 2970000, 604], ["MSFT", 2960000, 608], ["JPM", 2950000, 601], ["COIN", 2930000, 606], ["GS", 2900000, 611], ["XOM", 2880000, 603], ["CVX", 2860000, 607], ["PLTR", 2840000, 612]];
    const base = c.rows.filter((r) => !spec.some(([t]) => t === r.t));
    const rows = spec.map(([t, prem, min], i) => ({ ...c.rows[0], t, oc: t + "26000C" + i, cp: "C", prem, askPrem: Math.round(prem * 0.7), bidPrem: Math.round(prem * 0.2), spanStart: at(min), spanEnd: at(min), firstAt: at(min) }));
    c.rows = base.concat(rows).sort((x, y) => y.prem - x.prem);
    return c;
  })();
  {
    const EC = expected(CROWDED, universe);
    const top = EC.windows.slice().sort((x, y) => y.prem - x.prem || x.i - y.i)[0];
    ok(top.t === "LLY" && EC.windows.filter((w) => w.prem > 2.8e6).length === 12, "THE CROWDED WORLD: twelve near-equal windows in four lanes within twelve minutes, the largest and the second 520 dollars apart");
    for (const [w, h] of [[1440, 820], [1024, 768]]) {
      const { context, page, errors } = await open({ viewport: { width: w, height: h }, alerts: CROWDED });
      const f = await page.evaluate(INSPECT);
      eq(verify(f, EC), [], w + "x" + h + " CROWDED: THE LARGEST WINDOW KEEPS ITS LABEL ON THE CANVAS, THE OTHERS DECLUTTER AGAINST EACH OTHER");
      eq(errors, [], w + ": no page error in the crowded world");
      await context.close();
    }
    const from = "if (kept.some((k) => hit(k.box, box) && !(it.free && k.solid))) { out.dropped.push(it.text); continue; }";
    ok(SRC.includes(from), "the label mutant anchors on the served module");
    const r = await open({ viewport: { width: 1440, height: 820 }, alerts: CROWDED, patch: { [JS]: [[from, "if (kept.some((k) => hit(k.box, box))) { out.dropped.push(it.text); continue; }"]] } });
    const bad = verify(await r.page.evaluate(INSPECT), EC);
    console.log("  planted the readout's window loses its label to a neighbouring sphere: " + (bad[0] || "NOT CAUGHT").slice(0, 120));
    ok(bad.some((m) => /HAS NO LABEL ON THE CANVAS/.test(m)), "THE PLANTED WRONG BUILD THAT RESTORES THE OLD LABEL RULE FAILS THE STRICT LARGEST-LABEL CHECK");
    await r.context.close();
  }

  const MUTANTS = [
    ["sphere radius linear in premium", "R0 + R1 * Math.sqrt(p / (M.pMax || 1))", "R0 + R1 * (p / (M.pMax || 1))"],
    ["the open at the front", "zr - (2 * zr * (ms - M.openMs)) / (endMs - M.openMs)", "-zr + (2 * zr * (ms - M.openMs)) / (endMs - M.openMs)"],
    ["lanes in name order", ".sort((a, c) => c.prem - a.prem || (a.name < c.name ? -1 : 1))", ".sort((a, c) => (a.name < c.name ? -1 : 1))"],
    ["a null tide painted as a value", "if (t.v === null) {", "if (false) {"],
    ["sides swapped", 's === "ask" ? (c ? "up" : "down") : s === "bid" ? (c ? "down" : "up") : "nx"', 's === "ask" ? (c ? "down" : "up") : s === "bid" ? (c ? "up" : "down") : "nx"'],
    ["lane sums take the whole window", "l.up += w.split.up; l.down += w.split.down; l.nx += w.split.nx;", "l[w.side] += w.prem;"],
    ["labels never declutter", "if (kept.some((k) => hit(k.box, box) && !(it.free && k.solid))) { out.dropped.push(it.text); continue; }", "if (false) { continue; }"],
    ["no now line", "if (SC.now) {", "if (false) {"],
    ["TRT off by an hour", "+ 1440 + 180) % 1440", "+ 1440 + 120) % 1440"],
    ["a sphere drawn off its projection", "px: q.x, py: q.y,", "px: q.x + 6, py: q.y,"],
    ["windows of another lane", "const lane = M.lanes.find((l) => l.name === w.lane);", "const lane = M.lanes[0];"],
    ["the funds lane from one fund", "return steps.map((_, k) => e.reduce((a, x) => (a === null || !isNum(x.net[k]) ? null : a + x.net[k]), 0));", "return steps.map((_, k) => e[0].net[k]);"],
    ["a window without a premium drawn", "if (!r || typeof r.t !== \"string\" || !isNum(r.prem) || !(r.prem > 0)) { dropped++; return; }", "if (!r || typeof r.t !== \"string\") { dropped++; return; }"],
  ];
  const dir = nightlyEmit();
  const lb = emitRead(dir, "live-breadth");
  const steps = lb.sectors.t.map((s) => Date.parse(s));
  const richAlerts = JSON.parse(JSON.stringify(alerts).replaceAll(SESSION, RICH_DAY));
  richAlerts.rows.push({ ...richAlerts.rows[0], prem: null }, { ...richAlerts.rows[0], t: "SYX901", prem: 450000, askPrem: 300000, bidPrem: 100000 });
  const E2 = expected(richAlerts, universe);
  for (const [name, from, to] of MUTANTS) {
    ok(SRC.includes(from), `mutant "${name}" anchors on the served module`);
    let why = null, context = null;
    try {
      const r = await open({ rich: true, alerts: richAlerts, patch: { [JS]: [[from, to]] } });
      context = r.context;
      const f = await r.page.evaluate(INSPECT);
      const bad = verify(f, E2, { tiles: { steps, rows: lb.sectors.rows, etf: lb.etf } });
      why = bad[0] || null;
      if (!why && !f.none) {
        const cam = camera(f.scene.cam);
        const cen = (t) => { const q = t.pts.map((p) => cam(p[0], p[1], p[2])); return [q.reduce((a, b) => a + b.x, 0) / 4, q.reduce((a, b) => a + b.y, 0) / 4]; };
        const clear = (t) => { const c = cen(t); return f.scene.spheres.every((s) => Math.hypot(s.px - c[0], s.py - c[1]) > s.pr * 2 + 6); };
        const nul = f.scene.tiles.filter((t) => t.v === null && clear(t)).slice(0, 4).map(cen);
        const Z = await r.page.evaluate(PIXELS, nul);
        if (!Z.every((c) => Math.abs(c[0] - c[1]) < 14)) why = "a lane with no tide is coloured";
      }
    } catch (e) { why = "threw: " + String(e.message).split("\n")[0]; }
    console.log("  planted " + name + ": " + (why || "NOT CAUGHT").slice(0, 120));
    ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS THE KNOWN-ANSWER CHECKS`);
    if (context) await context.close();
  }
  for (const [name, from, to] of [
    ["the opened window or lane snaps back on refresh", "sel = keepOf(old);", "sel = null;"],
    ["focus lost on refresh", "if (a) { quietFocus = true;", "if (false) { quietFocus = true;"],
    ["focus kept only while a window or lane is selected", "on = ae && hits.contains(ae) && ae.closest", "on = sel && ae && hits.contains(ae) && ae.closest"],
  ]) {
    ok(SRC.includes(from), `focus mutant "${name}" anchors on the served module`);
    const r = await open({ patch: { [JS]: [[from, to]] } });
    const x = await riverFocusRun(r.page);
    ok(!riverFocusOk(x), `THE PLANTED WRONG BUILD "${name}" FAILS THE REFRESH FOCUS CHECK`);
    await r.context.close();
  }
  const UNFOCUS = 'for (const x of hits.children) { if (x.__w) x.tabIndex = x.__w === f.w ? 0 : -1; else x.setAttribute("aria-pressed", String(f.kind === "l" && x.__l === f.l)); } paintRead(); });';
  const OLDFOCUS = "placeHits(); paintRead(); const again = f.kind === \"w\" ? hits.querySelector('.mk-rv-hit[data-i=\"' + f.w.i + '\"]') : hits.querySelector('.mk-rv-lane[data-lane=\"' + CSS.escape(f.l.name) + '\"]'); if (again && document.activeElement !== again) again.focus(); });";
  for (const [name, from, to, kind] of [
    ["the hit links' z-index spelled the old way", '"z-index": String(TOP_HITS - i) }', "zIndex: String(TOP_HITS - i) }", "hits"],
    ["the lane buttons carry no stacking order", ', "z-index": String(TOP_HITS + 1) }', " }", "hits"],
    ["a focus rebuilds every link and focuses the new one", UNFOCUS, OLDFOCUS, "focus"],
  ]) {
    ok(SRC.includes(from), "hit mutant " + name + " anchors on the served module");
    const r = await open({ patch: { [JS]: [[from, to]] } });
    const bad = kind === "hits" ? await hitFaults(r.page) : await focusFaults(r.page, r.errors);
    console.log("  planted " + name + ": " + (bad[0] || "NOT CAUGHT").slice(0, 120));
    ok(bad.length > 0, "THE PLANTED WRONG BUILD " + name + " FAILS THE HIT AND FOCUS CHECKS");
    await r.context.close();
  }
} finally {
  await browser.close();
}
console.log(`flows-market-river-render: ${checks} checks passed`);
