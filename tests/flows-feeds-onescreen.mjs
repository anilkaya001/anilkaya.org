import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { launch } from "./lib/browser.mjs";
import { nightlyEmit, emitRead } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const SESSION = "2026-09-29";
const NOW = Date.parse("2026-08-24T15:25:00.000Z");
const SIZES = [{ width: 1440, height: 820 }, { width: 1920, height: 1080 }, { width: 1024, height: 768 }, { width: 390, height: 844 }, { width: 320, height: 844 }];

const NAMES = [["NVDA", 1.0, 0.7], ["SPY", 0.8, 0.4], ["TSLA", 0.6, 0.5], ["AAPL", 0.5, 0.6], ["AMZN", 0.45, 0.65], ["META", 0.4, 0.7], ["MSFT", 0.35, 0.55],
  ["AMD", 0.3, 0.6], ["MU", 0.22, 0.66], ["NFLX", 0.2, 0.5], ["COIN", 0.15, 0.6], ["XOM", 0.1, 0.4]];
const lcg = (seed) => { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; };
const alertsPayload = () => {
  const r = lcg(31), rows = [];
  for (let i = 0; i < 90; i++) {
    let pick = r() * NAMES.reduce((a, x) => a + x[1], 0), j = 0;
    while (pick > NAMES[j][1] && j < NAMES.length - 1) { pick -= NAMES[j][1]; j++; }
    const cp = r() < NAMES[j][2] ? "C" : "P", prem = Math.round(150000 * Math.exp(r() * 3) * (0.6 + NAMES[j][1]));
    const share = Math.min(0.95, Math.max(0.05, 0.55 + (r() - 0.5) * 0.9));
    const at = new Date(Date.parse(SESSION + "T13:35:00Z") + Math.floor(r() * 300) * 60000).toISOString();
    rows.push({ t: NAMES[j][0], oc: NAMES[j][0] + "261016" + cp + String(100000 + i), cp, k: 100 + i, exp: "2026-10-16", prem, size: Math.round(prem / 300), trades: 3,
      askPrem: Math.round(prem * 0.9 * share), bidPrem: Math.round(prem * 0.9 * (1 - share)), sweep: i % 3 === 0, floor: false, single: true, opening: false,
      spanStart: at, spanEnd: at, rule: "RepeatedHits", st: i % 4 === 0 ? "board:long" : null, firstAt: at, lastAt: "2026-09-29T18:41:00.000Z", reads: 2 });
  }
  rows.sort((a, b) => b.prem - a.prem);
  return { v: 1, status: "ok", generatedAt: "2026-09-29T18:41:05.000Z", sessionDate: SESSION, readAt: "2026-09-29T18:41:00.000Z", refreshed: "intraday", rows, seen: rows.length, unusable: 0, shed: 0, cap: 180, coverage: {}, notes: {} };
};
const MANY = Array.from({ length: 40 }, (_, i) => (i < NAMES.length ? NAMES[i] : ["SYN" + (100 + i), 0.1, 0.5]));
const feedPayload = () => ({
  v: 1, status: "ok", generatedAt: "2026-09-29T18:41:05.000Z", sessionDate: SESSION, readAt: "2026-09-29T18:41:00.000Z", namesSeen: 12, dteAnchor: "sessionDate",
  contracts: { shown: 40, eligible: 40, capBound: "eligible", rows: MANY.map((x, i) => ({ t: x[0], cp: i % 2 ? "P" : "C", k: 100 + i, expiry: "2026-10-16", vol: 9000 + i, oi: 900 + i, vor: 10 - i / 2, doi: 50 * (i - 2), lift: 0.6, nlo: 1e5, nhi: 4e5, st: null })) },
  names: { universe: 670, ranked: 40, unranked: 630, shown: 40, rows: MANY.map((x, i) => ({ t: x[0], sc: 4 - i * 0.3, sp: 2 + i * 0.3, st: 3 + i * 0.1, chg: 0.01 * (i - 2), putCallRatio: 0.8 })) },
  coverage: NAMES.slice(0, 4).map((x) => ({ t: x[0] })), basis: { unit: { line: "A counter, not a trade." }, date: { line: "The session date." } },
});

const dir = nightlyEmit();

async function open(browser, kind, viewport, patch = null, tweak = null) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => { errors.push(String(e)); if (process.env.DBG) console.log("PAGEERROR", String(e)); });
  if (kind === "events") await page.clock.install({ time: NOW });
  const html = kind === "events" ? PAGES.eventsPage({ username: "test" }) : PAGES.unusualPage({ username: "test" });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = fs.readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) { if (!src.includes(from)) throw new Error("mutant anchor missing: " + from); src = src.replaceAll(from, to); }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/flowalerts") return route.fulfill({ contentType: "application/json", body: JSON.stringify(alertsPayload()) });
    if (u.pathname === "/api/flows/unusual") return route.fulfill({ contentType: "application/json", body: JSON.stringify(feedPayload()) });
    if (u.pathname === "/api/flows/events") { const ev = structuredClone(emitRead(dir, "events")); if (tweak) tweak(ev); return route.fulfill({ contentType: "application/json", body: JSON.stringify(ev) }); }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "rt_off", message: "off" } }) });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "application/json", body: JSON.stringify({ status: "pending", rows: [] }) });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  if (process.env.DBG) { page.on("console", (m) => console.log("console", m.text().slice(0, 200))); page.on("request", (r) => console.log("req", new URL(r.url()).pathname)); page.on("requestfailed", (r) => console.log("failed", r.url())); }
  await page.goto(`https://example.test/flows/${kind}/`);
  await page.waitForTimeout(kind === "events" ? 1500 : 5000);
  return { context, page, errors };
}

const MEASURE = () => {
  const d = document.documentElement;
  const clip = [];
  const inner = [], canv = [];
  for (const m of document.querySelectorAll(".fd-mod[data-on]")) {
    if (m.scrollHeight > m.clientHeight + 1) inner.push(m.id + " " + m.scrollHeight + ">" + m.clientHeight);
    for (const e of m.querySelectorAll("*")) {
      if (e.tagName !== "CANVAS" || e.closest("[hidden]") || e.clientWidth < 100 || e.clientHeight < 100) continue;
      const rx = e.width / e.clientWidth, ry = e.height / e.clientHeight;
      if (Math.abs(rx - ry) / Math.max(rx, ry) > 0.02) canv.push(m.id + " css " + e.clientWidth + "x" + e.clientHeight + " backing " + e.width + "x" + e.height);
    }
    const lg = m.querySelector(".fn-scale:not([hidden])");
    if (lg) { const a = lg.getBoundingClientRect(), b = m.getBoundingClientRect(); if (a.bottom > b.bottom + 1 || lg.scrollHeight > lg.clientHeight + 1) inner.push(m.id + " legend cut"); }
  }
  for (const m of document.querySelectorAll(".fd-mod[data-on]:not([data-free])")) {
    const r = m.getBoundingClientRect();
    for (const e of m.querySelectorAll("*")) {
      if (e.closest("dialog, [hidden], .fd-cut, svg, details:not([open])")) continue;
      const q = e.getBoundingClientRect();
      if (q.height && q.width && (q.bottom > r.bottom + 1 || q.right > r.right + 1)) { clip.push(m.id + ">" + e.tagName.toLowerCase() + "." + String(e.className).slice(0, 20) + ":" + Math.round(Math.max(q.bottom - r.bottom, q.right - r.right))); break; }
    }
  }
  const sel = [...document.querySelectorAll("#fdTabs [role=tab]")].filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.dataset.tab);
  const on = [...document.querySelectorAll(".fd-mod")].filter((m) => m.hasAttribute("data-on") && getComputedStyle(m).visibility !== "hidden").map((m) => m.dataset.tab);
  const off = [...document.querySelectorAll(".fd-mod")].filter((m) => !m.hasAttribute("data-on")).every((m) => m.inert && getComputedStyle(m).visibility === "hidden");
  return { inner, canv, sh: d.scrollHeight, ih: innerHeight, sw: d.scrollWidth, iw: innerWidth, clip, sel, on, off, view: document.getElementById("fdStage").dataset.view, hash: location.hash };
};

async function sweep(page, label) {
  const bad = [];
  const tabs = await page.$$eval("#fdTabs [role=tab]", (l) => l.map((t) => t.dataset.tab));
  for (const t of tabs) {
    await page.click(`#fdT-${t}`);
    await page.waitForTimeout(400);
    let m = await page.evaluate(MEASURE);
    for (let n = 0; n < 6 && m.clip.length; n++) { await page.waitForTimeout(250); m = await page.evaluate(MEASURE); }
    const at = `${label} ${t}`;
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, label.replace(/ /g, "-") + "-" + t + ".png") });
    if (m.sh > m.ih + 1) bad.push(`${at}: the page scrolls (${m.sh} against ${m.ih})`);
    if (m.sw > m.iw) bad.push(`${at}: the page scrolls sideways`);
    if (m.inner.length) bad.push(`${at}: a module scrolls inside or cuts its legend: ${m.inner.join(", ")}`);
    if (m.canv.length) bad.push(`${at}: a canvas is drawn at one size and shown at another: ${m.canv.join(", ")}`);
    if (m.clip.length && process.env.DBG) console.log(at, await page.evaluate(() => { const b = document.querySelector(".fd-mod[data-on] .fd-body"); return [b.clientHeight, b.scrollHeight, b.querySelectorAll(".fd-cut").length, b.children.length, b.firstElementChild.className, b.firstElementChild.children.length, b.firstElementChild.scrollHeight].join(" | "); }));
    if (m.clip.length) bad.push(`${at}: content is clipped: ${m.clip.join(", ")}`);
    if (m.view !== t || m.sel.join() !== t || m.on.join() !== t) bad.push(`${at}: tab state is ${m.view}/${m.sel}/${m.on}`);
    if (!m.off) bad.push(`${at}: a module that is not on is visible or not inert`);
    if (m.hash !== "#view=" + t) bad.push(`${at}: the address says ${m.hash}`);
  }
  return bad;
}

const CUTS = () => {
  const m = document.querySelector(".fd-mod[data-on]");
  const b = m.querySelector(":scope > .fd-body") || m;
  const btn = m.querySelector(".fd-all");
  const rows = [...b.querySelectorAll(".fd-cut")].filter((e) => !e.matches(".fe-beyond, .ui-legend")).length;
  const all = b.querySelectorAll(".fd-cut").length;
  const lists = new Set([...b.querySelectorAll(".fd-cut")].filter((e) => !e.matches(".fe-beyond, .ui-legend")).map((e) => e.parentElement)).size;
  return { rows, all, lists, text: btn ? btn.textContent : null, shown: !!btn && !btn.hidden };
};
const wantLabel = (c) => (c.rows && c.lists < 2 ? "Show all +" + c.rows : "Show all");

async function labelProblems(page, label) {
  const bad = [];
  const tabs = await page.$$eval("#fdTabs [role=tab]", (l) => l.map((t) => t.dataset.tab));
  for (const t of tabs) {
    await page.click(`#fdT-${t}`);
    await page.waitForTimeout(350);
    const c = await page.evaluate(CUTS);
    if (c.shown && c.text !== wantLabel(c)) bad.push(`${label} ${t}: the button reads "${c.text}" with ${c.rows} rows cut`);
    if (!c.shown && c.all) bad.push(`${label} ${t}: ${c.all} elements are cut and no button offers them`);
  }
  return bad;
}

async function resizeProblems(browser, label) {
  const bad = [];
  const tall = [...SIZES].sort((a, b) => b.height - a.height)[0], short = [...SIZES].sort((a, b) => a.height - b.height)[0];
  const { context, page } = await open(browser, "events", tall);
  await page.click("#fdT-earn");
  await page.waitForTimeout(400);
  const before = await page.evaluate(CUTS);
  await page.setViewportSize({ width: short.width, height: short.height });
  await page.waitForFunction((n) => {
    const m = document.querySelector(".fd-mod[data-on]");
    return [...m.querySelectorAll(":scope > .fd-body .fd-cut")].filter((e) => !e.matches(".fe-beyond, .ui-legend")).length !== n;
  }, before.rows, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  const after = await page.evaluate(CUTS);
  if (after.rows <= before.rows) bad.push(`${label}: the shorter window cuts ${after.rows} rows against ${before.rows}`);
  if (after.text !== wantLabel(after)) bad.push(`${label}: after the resize the button reads "${after.text}" with ${after.rows} rows cut`);
  if (after.text === before.text) bad.push(`${label}: the label did not change with the cut count (${before.text})`);
  await page.setViewportSize({ width: tall.width, height: tall.height });
  await page.waitForFunction((n) => {
    const m = document.querySelector(".fd-mod[data-on]");
    return [...m.querySelectorAll(":scope > .fd-body .fd-cut")].filter((e) => !e.matches(".fe-beyond, .ui-legend")).length === n;
  }, before.rows, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  const back = await page.evaluate(CUTS);
  if (back.rows !== before.rows || back.text !== wantLabel(back)) bad.push(`${label}: back at the tall size the button reads "${back.text}" with ${back.rows} rows cut`);
  await context.close();
  return { bad, before, after };
}

const DLG = () => {
  const d = document.querySelector("dialog[open]");
  const body = document.querySelector(".fd-mod[data-on] > .fd-body");
  const items = [...d.querySelectorAll(".ui-list > *")];
  return {
    dead: d.querySelectorAll(".ui-disclose, .fe-more").length,
    hiddenRows: d.querySelectorAll(".ui-list > [hidden], .fe-cell > [hidden], .fd-cut").length,
    unseen: items.filter((e) => !e.getClientRects().length).length,
    rows: items.length,
    own: body ? body.querySelectorAll(".ui-list > *").length : -1,
  };
};

function dlgProblems(g, label) {
  const bad = [];
  if (g.dead) bad.push(`${label}: the Show all dialog holds ${g.dead} disclosures that do nothing`);
  if (g.hiddenRows) bad.push(`${label}: the Show all dialog hides ${g.hiddenRows} rows`);
  if (g.unseen) bad.push(`${label}: ${g.unseen} rows of the Show all dialog are not drawn`);
  if (g.rows !== g.own) bad.push(`${label}: the Show all dialog lists ${g.rows} rows of the module's ${g.own}`);
  return bad;
}

const NAMES_HEAVY = (ev) => {
  for (let i = 0; i < 8; i++) ev.recent.rows.push(["SYX" + (700 + i), 0.01 * (i + 1), 0.4 + i / 10]);
};

const REACT = () => {
  const c = (rows) => ({ cut: rows.filter((x) => x.classList.contains("fd-cut")).length, all: rows.length });
  const rows = [...document.querySelectorAll("#evReact .ui-list > .fe-rrow")];
  const btn = document.querySelector("#evReactCard .fd-all");
  return { names: c(rows.filter((x) => x.closest(".fe-recent"))), ratio: c(rows.filter((x) => !x.closest(".fe-recent"))), label: btn && !btn.hidden ? btn.textContent : null };
};

const WEEK = () => [...document.querySelectorAll("#evWeek .fe-cell.fe-c-earn")].map((c) => {
  const chips = [...c.querySelectorAll(":scope > .fe-chip")];
  const m = c.querySelector(":scope > .fe-more");
  return { day: c.closest(".fe-col").dataset.day, total: chips.length, cut: chips.filter((x) => x.classList.contains("fd-cut")).length, more: m ? { text: m.textContent, shown: m.getClientRects().length > 0, label: m.getAttribute("aria-label") } : null };
});

const settle = async (page, tab) => {
  await page.evaluate(() => { window.__settle = null; });
  await page.waitForFunction((t) => {
    const m = document.querySelector('.fd-mod[data-tab="' + t + '"]');
    if (!m || !m.hasAttribute("data-on")) return false;
    const sig = document.querySelectorAll(".fd-cut").length + "|" + [...document.querySelectorAll(".fd-all")].map((b) => b.textContent + b.hidden).join(",") + "|" + m.getBoundingClientRect().height;
    const w = window.__settle || (window.__settle = { sig: "", n: 0 });
    if (w.sig === sig) w.n++;
    else { w.sig = sig; w.n = 0; }
    return w.n >= 3;
  }, tab, { polling: "raf" });
};

async function reactProblems(page, label, seen) {
  const bad = [];
  await page.click("#fdT-react");
  await settle(page, "react");
  const a = await page.evaluate(REACT);
  const shown = a.ratio.all - a.ratio.cut;
  const subs = await page.evaluate(() => [...document.querySelectorAll("#evReact p.fe-sub")].map((p) => ({ t: p.textContent, cut: p.classList.contains("fd-cut"), shown: p.getClientRects().length > 0 })));
  if (!subs.length || subs.some((x) => x.cut || !x.shown)) bad.push(`${label}: the Reaction headings are cut or missing: ${JSON.stringify(subs)}`);
  if (shown > 1 && a.names.cut) bad.push(`${label}: the names list is cut by ${a.names.cut} while the ratio list still shows ${shown} rows`);
  const both = a.names.cut > 0 && a.ratio.cut > 0;
  const want = both ? "Show all" : a.ratio.cut || a.names.cut ? "Show all +" + (a.ratio.cut || a.names.cut) : null;
  if (a.label !== want) bad.push(`${label}: Reaction says "${a.label}" with ${a.names.cut} names and ${a.ratio.cut} ratio rows cut, wanted "${want}"`);
  seen.both += both ? 1 : 0;
  seen.one += !both && want ? 1 : 0;
  await page.click("#fdT-week");
  await settle(page, "week");
  await page.click("#fdT-react");
  await settle(page, "react");
  const b = await page.evaluate(REACT);
  if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${label}: leaving Reaction and coming back changes the cut from ${JSON.stringify(a)} to ${JSON.stringify(b)}`);
  const btn = page.locator("#evReactCard .fd-all:not([hidden])");
  if (await btn.count()) {
    await btn.first().click();
    await page.waitForSelector("dialog[open]");
    bad.push(...dlgProblems(await page.evaluate(DLG), label + " Reaction"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
  }
  return bad;
}

async function weekProblems(page, label, seen) {
  const bad = [];
  await page.click("#fdT-week");
  await settle(page, "week");
  const cells = await page.evaluate(WEEK);
  for (const c of cells) {
    if (c.cut) {
      if (c.more && c.more.shown && c.more.label !== "+" + c.cut + " more, show all") bad.push(`${label}: ${c.day} marker is named ${JSON.stringify(c.more.label)} beside its ${c.more.text}`);
      if (!c.more || !c.more.shown || c.more.text !== "+" + c.cut) bad.push(`${label}: ${c.day} cuts ${c.cut} names and its marker reads ${JSON.stringify(c.more)}`);
    } else if (c.more && c.more.shown) bad.push(`${label}: ${c.day} cuts no name and shows ${c.more.text}`);
  }
  if (await page.evaluate(() => /Fewer/.test(document.getElementById("evWeek").textContent))) bad.push(`${label}: the week still offers Fewer`);
  const c = await page.evaluate(CUTS);
  if (c.lists > 1) seen.multi++;
  if (c.shown && c.text !== wantLabel(c)) bad.push(`${label}: the week button reads "${c.text}" with ${c.rows} names cut from ${c.lists} lists`);
  const cut = cells.find((c) => c.cut && c.more);
  if (cut) {
    seen.cells += cells.filter((c) => c.cut).length;
    await page.click(`#evWeek .fe-col[data-day="${cut.day}"] .fe-c-earn .fe-more`);
    await page.waitForSelector("dialog[open]");
    const d = await page.evaluate((day) => {
      const dl = document.querySelector("dialog[open]");
      const chips = [...dl.querySelectorAll('.fe-col[data-day="' + day + '"] .fe-c-earn .fe-chip')];
      return { chips: chips.length, seen: chips.filter((x) => x.getClientRects().length).length, more: dl.querySelectorAll(".fe-more").length };
    }, cut.day);
    if (d.chips !== cut.total || d.seen !== cut.total) bad.push(`${label}: the marker of ${cut.day} opens a dialog with ${d.seen} of ${cut.total} names`);
    if (d.more) bad.push(`${label}: the dialog repeats ${d.more} markers`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
  }
  return bad;
}

async function dialogs(page, label) {
  const bad = [];
  const tabs = await page.$$eval("#fdTabs [role=tab]", (l) => l.map((t) => t.dataset.tab));
  let seen = 0;
  for (const t of tabs) {
    await page.click(`#fdT-${t}`);
    await page.waitForTimeout(350);
    if (process.env.DBG) console.log(label, t, await page.evaluate(() => { const b = document.querySelector(".fd-mod[data-on] .fd-body"); if (!b) return "nobody"; return document.querySelectorAll(".fd-cut").length + " cut " + document.querySelectorAll(".fd-all").length + " btn |" +b.clientHeight + "/" + b.scrollHeight + " " + b.innerHTML.slice(0, 120); }));
    const btn = page.locator(".fd-mod[data-on] .fd-all:not([hidden])");
    if (!(await btn.count()) || !(await btn.first().isVisible())) {
      const none = await page.evaluate(CUTS);
      if (none.all) bad.push(`${label} ${t}: ${none.all} elements are cut and no button offers them`);
      continue;
    }
    seen++;
    const cuts = await page.evaluate(CUTS);
    if (cuts.text !== wantLabel(cuts)) bad.push(`${label} ${t}: the button reads "${cuts.text}" with ${cuts.rows} rows cut`);
    await btn.first().click();
    await page.waitForSelector("dialog[open]");
    const g = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); const r = d.getBoundingClientRect(); return { h: r.height, w: r.width, ih: innerHeight, iw: innerWidth, sh: document.documentElement.scrollHeight, rows: d.querySelectorAll("li, tr, .ui-row, div").length, dx: r.left + r.width / 2 - innerWidth / 2, dy: r.top + r.height / 2 - innerHeight / 2, bg: getComputedStyle(d).backgroundColor }; });
    if (Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2) bad.push(`${label} ${t}: the Show all dialog is off centre by ${Math.round(g.dx)}, ${Math.round(g.dy)}`);
    if (!/^rgb\(/.test(g.bg)) bad.push(`${label} ${t}: the Show all dialog background is not opaque (${g.bg})`);
    if (g.h > g.ih + 1 || g.w > g.iw + 1) bad.push(`${label} ${t}: the Show all dialog is larger than the screen`);
    if (g.rows < 4) bad.push(`${label} ${t}: the Show all dialog is empty`);
    if (g.sh > g.ih + 1) bad.push(`${label} ${t}: opening the dialog scrolls the page`);
    bad.push(...dlgProblems(await page.evaluate(DLG), `${label} ${t}`));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
  }
  return { bad, seen };
}

for (const html of [PAGES.unusualPage({ username: "t" }), PAGES.eventsPage({ username: "t" })]) {
  ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), "the served page carries no inline script for the content policy to refuse");
  ok(!/Eastern/.test(html), "and names no Eastern date");
}

const browser = await launch({});
try {
  for (const kind of ["unusual", "events"]) {
    for (const size of SIZES) {
      const label = `${kind} ${size.width}x${size.height}`;
      const { context, page, errors } = await open(browser, kind, size);
      const bad = await sweep(page, label);
      const dl = await dialogs(page, label);
      bad.push(...dl.bad);
      ok(!bad.length, `ONE SCREEN: ${bad.join("; ")}`);
      ok(dl.seen > 0 || kind === "unusual" && size.width < 500, `${label}: at least one module cuts rows and offers Show all`);
      ok(!errors.length, `${label}: no page error: ${errors.join(" | ")}`);
      if (kind === "unusual") {
        await page.click("#fdT-network");
        await page.waitForTimeout(300);
        const w = await page.evaluate(() => { const m = document.getElementById("uaNetCard"); return [m.scrollWidth, m.clientWidth]; });
        ok(w[0] <= w[1] + 1, `${label}: the network module does not scroll sideways (${w[0]} in ${w[1]})`);
      }
      await page.click("#fdTabs [role=tab]:nth-child(2)");
      await page.focus("#fdTabs [role=tab][aria-selected=true]");
      await page.keyboard.press("ArrowRight");
      const k = await page.evaluate(() => document.getElementById("fdStage").dataset.view);
      const second = await page.$$eval("#fdTabs [role=tab]", (l) => l[2].dataset.tab);
      ok(k === second, `${label}: ArrowRight moves to the next tab`);
      await context.close();
    }
  }

  {
    const { context, page } = await open(browser, "events", SIZES[0]);
    const text = await page.evaluate(() => document.body.innerText);
    ok(!/Eastern/.test(text), "Events names no Eastern date");
    const html = await page.evaluate(() => document.getElementById("evAbout").textContent + document.getElementById("evStatus").textContent);
    ok(!/Eastern/.test(html), "and neither does its explanation or status line");
    ok(/\d{2}:\d{2} TRT/.test(await page.evaluate(() => document.getElementById("evMeta").textContent)), "the head prints the build time in TRT");
    await page.click("#fdT-week");
    const dashes = await page.evaluate(() => [...document.querySelectorAll("#evWeek .fe-cell")].filter((c) => /^\s*[—–-]\s*$/.test(c.textContent)).length);
    ok(dashes === 0, `no week cell is a bare dash (${dashes})`);
    await context.close();
  }

  {
    const r = await resizeProblems(browser, "events earnings resize");
    ok(!r.bad.length, `SHOW ALL COUNTS THE ROWS CUT: ${r.bad.join("; ")}`);
    ok(r.before.rows > 0 && /^Show all \+\d+$/.test(r.before.text), `the Earnings list at the tall size cuts rows and says how many (${r.before.text})`);
  }

  {
    const seen = { both: 0, one: 0, cells: 0, multi: 0 };
    const bad = [];
    for (const size of [SIZES[0], SIZES[1], SIZES[2], SIZES[3]]) {
      const label = `events ${size.width}x${size.height}`;
      const { context, page } = await open(browser, "events", size);
      bad.push(...await reactProblems(page, label, seen), ...await weekProblems(page, label, seen));
      await context.close();
    }
    {
      const { context, page } = await open(browser, "events", SIZES[1], null, (ev) => {
        for (let i = 0; i < 6; i++) {
          ev.recent.rows.push(["SYX" + (800 + i), 0.01 * (i + 1), 0.4 + i / 10]);
          ev.earningsCalendar.reaction.rows.push(["SYX" + (900 + i), 0.02, 0.03, 0.5 + i / 10]);
        }
      });
      bad.push(...await reactProblems(page, "events with eleven reporters 1920x1080", seen));
      await context.close();
    }
    {
      const { context, page } = await open(browser, "events", SIZES[0], null, NAMES_HEAVY);
      bad.push(...await reactProblems(page, "events with thirteen names 1440x820", seen));
      await context.close();
    }
    ok(!bad.length, `SHOW ALL, THE REACTION LISTS AND THE WEEK MARKERS: ${bad.join("; ")}`);
    ok(seen.both > 0, `a Reaction tab with two cut lists was seen (${seen.both})`);
    ok(seen.one > 0, `and one with a single cut list (${seen.one})`);
    ok(seen.multi > 0, `and a week whose several cut cells share one bare Show all (${seen.multi})`);
    ok(seen.cells > 1, `and a week with several cut cells (${seen.cells})`);
  }

  const restless = async (size, tab, patch = null) => {
    const { context, page } = await open(browser, "events", size, patch);
    try {
      await page.click("#fdT-" + tab);
      await settle(page, tab);
      await page.evaluate(() => {
        window.__moves = 0;
        new MutationObserver((list) => { window.__moves += list.length; }).observe(document.getElementById("fdStage"), { childList: true, subtree: true, characterData: true });
      });
      await page.waitForTimeout(1500);
      return await page.evaluate(() => window.__moves);
    } finally {
      await context.close();
    }
  };
  for (const [size, tabs] of [[SIZES[2], ["week", "earn", "macro", "fda", "react"]], [SIZES[0], ["week"]], [SIZES[3], ["week"]]]) {
    for (const tab of tabs) {
      const moves = await restless(size, tab);
      ok(moves === 0, `events ${size.width}x${size.height} ${tab}: the fitter leaves a settled page alone (${moves} changes in 1.5 s)`);
    }
  }
  const loop = await restless(SIZES[2], "week", { "/assets/js/flows-feed-os.js": [["if (more.textContent !== t) more.textContent = t;", "more.textContent = t;"]] });
  ok(loop > 0, `PLANTED WRONG BUILD FAILS: the fitter rewrites a count on every pass (${loop} changes)`);

  const LABEL_MUTANTS = [
    ["the count is never added up", [["hid += step;", ""]]],
    ["the label is fixed at Show all", [['btn.textContent = hid ? "Show all +" + hid : "Show all";', 'btn.textContent = "Show all";']]],
    ["the label is written once and never again", [['btn.textContent = hid ? "Show all +" + hid : "Show all";', 'if (!btn.dataset.s) { btn.dataset.s = "1"; btn.textContent = hid ? "Show all +" + hid : "Show all"; }']]],
  ];
  for (const [name, edits] of LABEL_MUTANTS) {
    const patch = { "/assets/js/flows-feed-os.js": edits };
    const { context, page } = await open(browser, "events", SIZES[0], patch);
    const bad = await labelProblems(page, name);
    await context.close();
    const rz = await (async () => {
      const tall = [...SIZES].sort((a, b) => b.height - a.height)[0], short = [...SIZES].sort((a, b) => a.height - b.height)[0];
      const o = await open(browser, "events", tall, patch);
      await o.page.click("#fdT-earn");
      await o.page.waitForTimeout(400);
      await o.page.setViewportSize({ width: short.width, height: short.height });
      await o.page.waitForTimeout(1200);
      const c = await o.page.evaluate(CUTS);
      await o.context.close();
      return c.text !== wantLabel(c);
    })();
    ok(bad.length > 0 || rz, `PLANTED WRONG BUILD FAILS: ${name}`);
  }

  const HOIST = '    for (const kids of groups) for (const k of kids) if (k.hidden && !k.dataset.fit) { k.hidden = false; k.dataset.fit = "1"; }\n';
  const FEATURE_MUTANTS = [
    ["the summed count is back when several lists are cut", [["lists > 1 ? 0 : hid", "hid"]]],
    ["the Week marker is never written", [['      if (more) { const t = "+" + (kids.length - n), l = t + " more, show all"; more.hidden = n === kids.length; if (more.textContent !== t) more.textContent = t; if (more.getAttribute("aria-label") !== l) more.setAttribute("aria-label", l); }\n', ""]]],
    ["the Week marker's name is never rewritten", [[' if (more.getAttribute("aria-label") !== l) more.setAttribute("aria-label", l);', ""]]],
    ["the names list is not cut last", [['.sort((a, b) => !!a[0].closest("[data-keep]") - !!b[0].closest("[data-keep]"))', ""]]],
    ["the dead disclosures stay in the dialog", [['        for (const el of copy.querySelectorAll(".ui-disclose, .fe-more")) el.remove();\n', ""]]],
    ["each list is unhidden only when its turn comes", [[HOIST, ""], ["      let n = kids.length;", '      for (const k of kids) if (k.hidden && !k.dataset.fit) { k.hidden = false; k.dataset.fit = "1"; }\n      let n = kids.length;']]],
  ];
  for (const [name, edits] of FEATURE_MUTANTS) {
    const seen = { both: 0, one: 0, cells: 0, multi: 0 };
    const bad = [];
    for (const [size, tweak] of [[SIZES[0], null], [SIZES[0], NAMES_HEAVY], [SIZES[1], NAMES_HEAVY]]) {
      const { context, page } = await open(browser, "events", size, { "/assets/js/flows-feed-os.js": edits }, tweak);
      bad.push(...await reactProblems(page, name, seen), ...(tweak ? [] : await weekProblems(page, name, seen)));
      await context.close();
    }
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS: ${name}`);
  }

  const MUTANTS = [
    ["the stage no longer clips: the page scrolls", "events", { "/assets/css/flows-feeds.css": [["  overflow: hidden;\n}\n.flows-body[data-flows-page=\"unusual\"] .flows-main > *", "}\n.flows-body[data-flows-page=\"unusual\"] .flows-main > *"], ["height: 100dvh;\n  padding-bottom: var(--fd-pad-b)", "height: auto;\n  padding-bottom: var(--fd-pad-b)"]] }],
    ["the network module scrolls inside and its stage keeps a fixed height", "unusual", { "/assets/css/flows-feeds.css": [[".fd-stage > .fd-mod[data-free] { overflow: hidden; }", ".fd-stage > .fd-mod[data-free] { overflow-y: auto; }"], [".fd-stage > .fd-mod[data-free] > .fn-host > .fn-stage { flex: 1; min-height: 0; height: auto; margin: 0; }", ".fd-stage > .fd-mod[data-free] > .fn-host > .fn-stage { flex: none; height: 560px; margin: 0; }"]] }],
    ["the scene is laid out at a clamped height the canvas is not shown at", "unusual", { "/assets/js/flows-net.js": [["H = FIT ? avail :", "H = FIT ? Math.max(avail, 700) :"]] }],
    ["the fitter is off: content is clipped", "events", { "/assets/js/flows-feed-os.js": [["const later = () => { if (!queued) queued = requestAnimationFrame(fitAll); };", "const later = () => {};"]] }],
    ["inactive modules stay visible", "unusual", { "/assets/css/flows-feeds.css": [[".fd-stage > .fd-mod { position: absolute; inset: 0; visibility: hidden;", ".fd-stage > .fd-mod { position: absolute; inset: 0; visibility: visible;"]] }],
  ];
  for (const [name, kind, patch] of MUTANTS) {
    const { context, page } = await open(browser, kind, SIZES[0], patch);
    const bad = await sweep(page, name);
    ok(bad.length > 0, `PLANTED WRONG BUILD FAILS: ${name}`);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`flows-feeds-onescreen: ${checks} checks`);
