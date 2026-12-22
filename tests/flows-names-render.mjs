import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as P from "../shared/flows-pages.js";
import { buildNames, epochDay, namesServed } from "../shared/flows-identity.js";
import { openHome } from "./lib/home-fixtures.mjs";
import * as MV from "./lib/moves-fixture.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/render-preview.fixtures.json"), "utf8"));
const NOW = Date.parse("2026-08-24T22:00:00Z");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const HOSTILE = 'Example <img src=x onerror="window.__pwned=1"> Works';
const BOARD = FIX.boardLong;
const TICKERS = BOARD.rows.map((r) => r.t);
const NAMED = new Map([
  ["NVDA", { nm: "Example Lantern Devices Corp", lg: 11 }], ["SPY", { nm: "Example Broad Market Trust", lg: 0 }], ["AVGO", { nm: HOSTILE, lg: 12 }],
  ["MSFT", { nm: "Example Harbor Software Corp", lg: 13 }], ["GOOGL", { nm: "Example Meadow Search Holdings Incorporated", lg: 14 }], ["AAPL", { nm: "Example Orchard Works Inc", lg: 15 }],
]);
const names = buildNames({ at: NOW, session: "2026-08-24", names: TICKERS, updates: new Map([...NAMED].map(([t, x]) => [t, { ...x, d: epochDay(NOW) }])) }).payload;

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const browser = await launch();

async function world({ design = true, hold = false, patch = null, viewport = { width: 1440, height: 820 } } = {}) {
  const base = String(P.FLOWS_PAGES.sidePage({ username: "test", side: "long" }));
  const html = P.assetShell(design ? P.designShell(base, true) : base, true);
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const asked = { names: 0, logo: [] };
  let release = () => {};
  const gate = hold ? new Promise((r) => { release = r; }) : Promise.resolve();
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && u.pathname === patch[0]) {
        const src = fs.readFileSync(f, "utf8");
        ok(src.split(patch[1]).length === 2, `the planted build's target occurs exactly once: ${patch[1].slice(0, 60)}`);
        return route.fulfill({ contentType: MIME[path.extname(f)], body: src.replace(patch[1], patch[2]) });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/names") { asked.names++; await gate; return route.fulfill({ contentType: "application/json", body: JSON.stringify(names) }); }
    if (u.pathname === "/flows/logo") {
      const t = u.searchParams.get("t");
      asked.logo.push(t);
      return t === "AVGO" ? route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"not_found"}}' }) : route.fulfill({ contentType: "image/png", body: PNG });
    }
    if (u.pathname === "/api/flows/board") return route.fulfill({ contentType: "application/json", body: JSON.stringify(BOARD) });
    if (u.pathname === "/api/flows/now") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ serverNow: NOW, phase: { phase: "closed", session: BOARD.sessionDate, trading: false, endsAt: null }, keys: {} }) });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "application/json", body: '{"status":"pending"}' });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.goto("https://example.test/flows/long/", { waitUntil: "load" });
  await page.waitForFunction((n) => document.querySelectorAll("#bdMod .bd-row .bd-open").length >= n, TICKERS.length, { timeout: 15000 });
  return { page, asked, errors, release, close: () => ctx.close() };
}

const rows = (page) => page.evaluate(() => [...document.querySelectorAll("#bdMod .bd-body .bd-row")].filter((r) => r.querySelector(".bd-open") && r.getClientRects().length).map((r) => {
  const box = r.getBoundingClientRect();
  const mark = r.querySelector(".ui-logo");
  const line = r.querySelector(".bd-sec");
  const m = mark ? mark.getBoundingClientRect() : null;
  return {
    t: r.querySelector(".bd-open").textContent, top: Math.round(box.top * 2) / 2, h: Math.round(box.height * 2) / 2,
    mark: mark ? [mark.dataset.state, Math.round(m.width), Math.round(m.height), mark.dataset.t] : null, img: !!(mark && mark.querySelector("img")),
    glyph: !!r.querySelector(".bd-sg"), line: line ? line.textContent : null, title: line ? line.getAttribute("title") : null, cut: line ? line.scrollWidth > line.clientWidth + 1 : false,
  };
}));

const sectors = new Map(BOARD.rows.map((r) => [r.t, r.sector]));

{
  const w = await world({ hold: true });
  const before = await rows(w.page);
  eq(before.map((r) => r.t).sort(), TICKERS.slice().sort(), "UNDER THE SWITCH THE BULLISH BOARD lists every name, and the ticker is still the row's link");
  ok(before.every((r) => r.mark && r.mark[0] === "mono" && r.mark[1] === 24 && r.mark[2] === 24 && r.mark[3] === r.t && !r.glyph), "before the names list has arrived every row carries a monogram in a 24 px box where the sector glyph stood");
  eq(before.map((r) => r.line), before.map((r) => sectors.get(r.t)), "and its second line is the sector, as it was");
  w.release();
  await w.page.waitForFunction(() => document.querySelectorAll('#bdMod .bd-row .ui-logo[data-state="img"]').length >= 4, null, { timeout: 15000 });
  await w.page.waitForFunction(() => { const m = document.querySelector('#bdMod .ui-logo[data-t="AVGO"]'); return m && m.dataset.state === "mono" && !m.querySelector("img"); }, null, { timeout: 15000 });
  const after = await rows(w.page);
  const by = new Map(after.map((r) => [r.t, r]));
  for (const [t, x] of NAMED) {
    eq(by.get(t).line, x.nm, `WHEN THE LIST ARRIVES ${t}'s second line is the company's name`);
    eq(by.get(t).title, x.nm + " · " + sectors.get(t), "with the name and the sector in its title, since a long name is cut with an ellipsis");
  }
  eq([by.get("NVDA").img, by.get("NVDA").mark[0], by.get("SPY").img, by.get("SPY").mark[0], by.get("AVGO").img, by.get("AVGO").mark[0]], [true, "img", false, "mono", false, "mono"],
    "a name with a stored logo shows it, a name with none keeps its monogram, and a logo that fails to load falls back to the monogram");
  eq([by.get("CAT").line, by.get("CAT").title, by.get("CAT").mark[0]], [sectors.get("CAT"), null, "mono"], "a name the list does not hold keeps its sector line and a monogram");
  eq(after.map((r) => [r.t, r.top, r.h]), before.map((r) => [r.t, r.top, r.h]), "NOTHING MOVED when the names and the logos arrived: every row is where it was, at the height it had");
  ok(after.every((r) => r.mark[1] === 24 && r.mark[2] === 24), "and every mark kept its box");
  eq(await w.page.evaluate(() => [typeof window.__pwned, document.querySelectorAll("#bdMod .bd-sec img").length]), ["undefined", 0], "a name is written as text");
  eq([w.asked.names, w.asked.logo.includes("SPY")], [1, false], "one request for the list serves the whole board, and no logo is asked for a name that has none");
  eq(w.errors, [], "no page error");
  await w.close();
}

{
  const w = await world({ viewport: { width: 390, height: 844 } });
  await w.page.waitForFunction(() => document.querySelectorAll('#bdMod .bd-row .ui-logo[data-state="img"]').length >= 4, null, { timeout: 15000 });
  const phone = await rows(w.page);
  ok(phone.length >= 4 && phone.every((r) => r.mark && r.mark[1] === 24 && r.mark[2] === 24) && phone.find((r) => r.t === "NVDA").line === NAMED.get("NVDA").nm, `ON A PHONE the ${phone.length} rows that fit carry the same mark and name`);
  eq(await w.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "and the page gains no sideways scroll");
  await w.close();
}

{
  const w = await world({ design: false });
  await w.page.waitForTimeout(400);
  const off = await rows(w.page);
  ok(off.length >= 5 && off.every((r) => r.glyph && !r.mark && r.line === sectors.get(r.t) && r.title === null), "WITH THE SWITCH OFF a row is what it was: the sector glyph, the sector line, no mark and no name");
  await w.close();
}

const HOME_T = [...FIX.overview["board?side=long"].rows, ...FIX.overview["board?side=short"].rows].map((r) => r.t);
const HOME_NAMED = new Map(HOME_T.filter((t, k) => k % 2 === 0).map((t, k) => [t, { nm: "Example Lantern " + (k + 1) + " Holdings Incorporated", lg: 0 }]));
const homeNames = JSON.parse(namesServed(JSON.stringify(buildNames({ at: NOW, session: "2026-08-24", names: HOME_T, updates: new Map([...HOME_NAMED].map(([t, x]) => [t, { ...x, d: epochDay(NOW) }])) }).payload)));
const home = (viewport, patch = null) => openHome(browser, { shell: true, design: true, reduced: true, viewport, overrides: { names: homeNames }, patch });
const homeRows = (page) => page.evaluate(() => {
  const seen = (n) => n && n.getClientRects().length > 0 && getComputedStyle(n).display !== "none";
  const lists = [...document.querySelectorAll("#hmBull .lx-tb .lx-tr, #hmBear .lx-tb .lx-tr")].filter(seen).map((r) => {
    const name = r.querySelector('.lx-tc[data-k="t"]'), mark = name.querySelector(".ui-logo"), co = name.querySelector(".lx-tf"), t = name.querySelector(".lx-tk");
    const m = mark ? mark.getBoundingClientRect() : null, tb = t.getBoundingClientRect(), nb = name.getBoundingClientRect();
    return { t: t.textContent, mark: m ? [Math.round(m.width), Math.round(m.height)] : null, first: Boolean(m) && m.right <= tb.left, co: seen(co) ? co.textContent : null, title: r.querySelector(".lx-go").getAttribute("title"), whole: tb.right <= nb.right + 0.5 && (!m || m.left >= nb.left - 0.5),
      past: r.lastElementChild.getBoundingClientRect().right - r.closest(".hx-b").getBoundingClientRect().right };
  });
  return { lists, scroll: document.documentElement.scrollHeight > window.innerHeight || document.documentElement.scrollWidth > window.innerWidth };
});
const homeReady = (page) => page.waitForFunction(() => document.querySelectorAll("#hmBull .lx-tb .lx-tr .ui-logo").length >= 3 && [...document.querySelectorAll("#hmBull .lx-go")].some((n) => n.title), null, { timeout: 20000 });
const nameOf = (t) => { const i = homeNames.t.indexOf(t); return i < 0 || !homeNames.nm[i] ? null : homeNames.nm[i].replace(" Holdings Incorporated", ""); };
ok(homeNames.sn.filter(Boolean).length >= 3 && homeNames.t.every((t, i) => homeNames.sn[i] === nameOf(t)), "the names route serves the short form these rows print");

{
  const w = await home({ width: 1672, height: 941 });
  await homeReady(w.page);
  const h = await homeRows(w.page);
  ok(h.lists.length >= 8 && h.lists.every((r) => r.mark && r.mark[0] === 18 && r.mark[1] === 18 && r.first && r.whole), `HOME UNDER THE SWITCH, AT THE PICTURE'S SIZE: each of the ${h.lists.length} rows of Bullish and Bearish carries the asset's mark in an 18 px box before the ticker, and the mark and the ticker are whole`);
  ok(h.lists.every((r) => r.co === null), "the company's name is not drawn in those rows, which have no room for it there");
  ok(h.lists.filter((r) => nameOf(r.t)).length >= 3 && h.lists.every((r) => r.title === nameOf(r.t)), "and it is in the row's title for every name the list holds, in the plain form a trader says");
  eq([h.scroll, w.errors], [false, []], "the page still fits its screen, with no page error");
  await w.context.close();
}

{
  const w = await home({ width: 2560, height: 1440 });
  await homeReady(w.page);
  const h = await homeRows(w.page);
  const named = h.lists.filter((r) => nameOf(r.t));
  ok(named.length >= 3 && named.every((r) => r.co === nameOf(r.t)) && h.lists.every((r) => r.whole && r.mark && r.mark[0] === 20), `ON A 2560 x 1440 SCREEN the rows have the room, and the company's name follows the ticker in ${named.length} of ${h.lists.length} rows (the names the list holds)`);
  eq(h.scroll, false, "and the page still fits its screen");
  await w.context.close();
}

{
  const w = await home({ width: 1440, height: 820 });
  await homeReady(w.page);
  const h = await homeRows(w.page);
  ok(h.lists.length >= 6 && h.lists.every((r) => r.past <= 0.5 && r.whole && r.mark), `AT 1440 x 820, where the two lists are narrowest, none of the ${h.lists.length} rows runs past its tile, and the mark and the ticker are whole`);
  await w.context.close();
}

const PLANTED = [
  ["rows painted before the list arrived never get their names", ["/assets/js/flows-board.js", "if (!named || n.textContent === named) continue;", "if (named || !named) continue;"],
    async (w) => { w.release(); await w.page.waitForFunction(() => document.querySelectorAll('#bdMod .bd-row .ui-logo[data-state="img"]').length >= 4, null, { timeout: 15000 }); return (await rows(w.page)).find((r) => r.t === "NVDA").line === NAMED.get("NVDA").nm; }, { hold: true }],
  ["a mark larger than the box it replaces", ["/assets/js/flows-board.js", "ASSET.mark(t, { size: 24 })", "ASSET.mark(t, { size: 34 })"],
    async (w) => (await rows(w.page)).every((r) => r.mark && r.mark[1] === 24 && r.mark[2] === 24), {}],
  ["the switch ignored: marks and names in the current design", ["/assets/js/flows-board.js", 'document.body.dataset.design === "2" && UI.asset', "UI.asset"],
    async (w) => { await w.page.waitForTimeout(400); return (await rows(w.page)).every((r) => r.glyph && !r.mark); }, { design: false }],
];
const LUX_HOME = "/assets/js/flows-lux-home.js";
{
  const w = await home({ width: 1672, height: 941 }, { [LUX_HOME]: [["fine: [ranks(), named({ size: 18, firm: false, min: 64 })", "fine: [ranks(), named({ size: 18, min: 64 })"]] });
  await homeReady(w.page);
  ok((await homeRows(w.page)).lists.some((r) => r.co !== null), "PLANTED WRONG BUILD FAILS: the name drawn in Home's rows where the tile has no room for it");
  await w.context.close();
}
{
  const w = await home({ width: 1440, height: 820 }, { [LUX_HOME]: [["fine: [ranks(), named({ size: 18, firm: false, min: 64 })", "fine: [ranks(), { ...named({ size: 18, firm: false, min: 64 }), min: 64, w: \"190px\", own: null }"]] });
  await homeReady(w.page);
  ok((await homeRows(w.page)).lists.some((r) => r.past > 0.5), "PLANTED WRONG BUILD FAILS: the mark's room taken from nowhere, so a row is wider than the narrowest tile and its last figure is cut");
  await w.context.close();
}
{
  const w = await home({ width: 1672, height: 941 }, { [LUX_HOME]: [["if (A.name(t)) say(); else { attr(a, \"title\", null); A.load().then(() => { if (a.hxT === t) say(); }).catch(() => {}); }", "a.title = t;"]] });
  await homeReady(w.page);
  ok((await homeRows(w.page)).lists.some((r) => r.title !== nameOf(r.t)), "PLANTED WRONG BUILD FAILS: a row whose title repeats its ticker");
  await w.context.close();
}
const MV_BODY = MV.universe(MV.names(120, 7));
const MV_NAMED = new Map([["BIGUP", "Example Upland Instruments Corp"], ["BIGDN", "Example Downs Financial Group"], ["EARNUP", HOSTILE]]);
const mvNames = buildNames({ at: NOW, session: MV.NIGHT, names: MV_BODY.t, updates: new Map([...MV_NAMED].map(([t, nm]) => [t, { nm, lg: 0, d: epochDay(NOW) }])) }).payload;
async function movesWorld({ hold = false, viewport = { width: 1440, height: 820 }, patch = null } = {}) {
  const html = P.assetShell(P.designShell(String(P.FLOWS_PAGES.movesPage({ username: "test" })), true), true);
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let release = () => {};
  const gate = hold ? new Promise((r) => { release = r; }) : Promise.resolve();
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && u.pathname === patch[0]) {
        const src = fs.readFileSync(f, "utf8");
        ok(src.split(patch[1]).length === 2, `the planted build's target occurs exactly once: ${patch[1].slice(0, 60)}`);
        return route.fulfill({ contentType: MIME[path.extname(f)], body: src.replace(patch[1], patch[2]) });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/names") { await gate; return route.fulfill({ contentType: "application/json", body: JSON.stringify(mvNames) }); }
    if (u.pathname === "/flows/logo") return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"not_found"}}' });
    if (u.pathname === "/api/flows/universe") return route.fulfill({ contentType: "application/json", body: JSON.stringify(MV_BODY), headers: { "X-Payload-Updated": String(Date.parse(MV.GENERATED_AT)) } });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "application/json", body: '{"status":"pending"}' });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.goto("https://example.test/flows/moves/", { waitUntil: "load" });
  if (viewport.width < 900) await page.click('#mvSeg5 [data-v="lists"]');
  await page.waitForFunction(() => document.querySelectorAll("#mvNow .mv-row").length >= 3, null, { timeout: 15000 });
  return { page, errors, release, close: () => ctx.close() };
}
const mvRows = (page) => page.evaluate(() => [...document.querySelectorAll("#mvNow .mv-row, #mvApart .mv-row")].map((r) => {
  const b = r.getBoundingClientRect(), tk = r.querySelector(".mv-tk"), m = r.querySelector(".ui-logo"), mb = m ? m.getBoundingClientRect() : null;
  return { t: r.dataset.t, top: Math.round(b.top * 2) / 2, title: r.title, label: r.getAttribute("aria-label"), mark: m ? [m.dataset.state, Math.round(mb.width), m.dataset.t] : null,
    cut: [...r.children].filter((c) => c !== tk || r.dataset.t.length <= 5).map((c) => c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).textOverflow !== "ellipsis" ? c.className : null).filter(Boolean).concat(r.dataset.t.length <= 5 && tk.getBoundingClientRect().right > r.querySelector(".mv-v").getBoundingClientRect().left + 0.5 ? ["tk"] : []).join() };
}));
{
  const w = await movesWorld({ hold: true });
  const before = await mvRows(w.page);
  ok(before.length >= 4 && before.every((r) => r.mark && r.mark[0] === "mono" && r.mark[1] === 16 && r.mark[2] === r.t && !r.cut), `MOVES' LISTS: before the names arrive each of the ${before.length} rows carries a 16 px monogram before its ticker, and no cell is cut`);
  w.release();
  await w.page.waitForFunction(() => [...document.querySelectorAll("#mvNow .mv-row")].some((r) => r.dataset.co), null, { timeout: 15000 });
  const after = await mvRows(w.page);
  const big = after.find((r) => r.t === "BIGUP");
  ok(big && big.title.startsWith(MV_NAMED.get("BIGUP") + " \u00b7 ") && big.label.startsWith("BIGUP, " + MV_NAMED.get("BIGUP") + ". "), "when the list arrives a named row carries the company's name first in its title and after the ticker in its spoken label");
  eq(after.map((r) => [r.t, r.top]), before.map((r) => [r.t, r.top]), "and no row moved");
  ok(after.every((r) => !r.cut), "and no cell of any row is cut or runs into the next");
  await w.page.click('#mvNow .mv-row[data-t="EARNUP"], #mvApart .mv-row[data-t="EARNUP"]');
  await w.page.waitForFunction(() => document.querySelector("#mvRail .mv-co"), null, { timeout: 15000 });
  eq(await w.page.evaluate(() => [document.querySelector("#mvRail .mv-co").textContent, document.querySelectorAll("#mvRail .mv-rhead > .ui-logo").length, typeof window.__pwned]), [HOSTILE, 1, "undefined"], "the selected name's panel shows its mark and its company's name, written as text");
  eq(w.errors, [], "no page error on Moves");
  await w.close();
}
for (const viewport of [{ width: 1280, height: 720 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  const w = await movesWorld({ viewport });
  const at = await mvRows(w.page);
  ok(at.length >= 3 && at.every((r) => r.mark && !r.cut), `AT ${viewport.width} x ${viewport.height} Moves' ${at.length} rows carry the mark and nothing is cut ${JSON.stringify(at.filter((r) => r.cut).map((r) => [r.t, r.cut]))}`);
  eq(await w.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "and the page gains no sideways scroll");
  await w.close();
}
{
  const from = '.flows-body[data-design="2"] .mv-row.mv-nm { grid-template-columns: 16px 84px 48px 50px minmax(0, 1fr); gap: 5px; }';
  const w = await movesWorld({ patch: ["/assets/css/flows-d2.css", from, ""] });
  ok((await mvRows(w.page)).some((r) => r.cut), "PLANTED WRONG BUILD FAILS: Moves' mark put in the ticker's column with no room made for it, so a ticker runs into its figure");
  await w.close();
}

for (const [name, patch, holds, opts] of PLANTED) {
  const w = await world({ ...opts, patch });
  ok(!(await holds(w)), `PLANTED WRONG BUILD FAILS: ${name}`);
  await w.close();
}

await browser.close();
console.log(`✓ flows-names-render: ${checks} assertions — names and logos where a ticker is the subject, under the design switch: Moves' lists and its selected name at four sizes, the Bullish board's rows carry the asset's mark in the sector glyph's 24 px box and the company's name on the second line, a monogram and the sector until the list arrives and for a name it does not hold, a failed logo back to the monogram, nothing moved when they arrive, a name as text, one request for the list, a phone, the current design untouched with the switch off; Home's Bullish and Bearish rows with the mark before the ticker at the picture's size the name beside it on a 2560 px screen, and no row past its tile at 1440 x 820; and six planted wrong builds`);
