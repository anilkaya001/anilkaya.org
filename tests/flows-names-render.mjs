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
const names = JSON.parse(namesServed(JSON.stringify(buildNames({ at: NOW, session: "2026-08-24", names: TICKERS, updates: new Map([...NAMED].map(([t, x]) => [t, { ...x, d: epochDay(NOW) }])) }).payload)));
for (const k of ["nm", "sn"]) names[k][names.t.indexOf("AVGO")] = HOSTILE;

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const cutOf = (line, full) => typeof line === "string" && (line === full || (line.length > 2 && full.startsWith(line + " ")));

const browser = await launch();

async function world({ hold = false, patch = null, viewport = { width: 1440, height: 820 } } = {}) {
  const html = P.assetShell(P.designShell(String(P.FLOWS_PAGES.sidePage({ username: "test", side: "long" })), true), true);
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
  await page.waitForFunction((n) => document.querySelectorAll("#bdBody .lx-tb .lx-tr").length >= n, TICKERS.length, { timeout: 15000 });
  return { page, asked, errors, release, close: () => ctx.close() };
}

const rows = (page) => page.evaluate(() => [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].filter((r) => r.getClientRects().length).map((r) => {
  const box = r.getBoundingClientRect(), mark = r.querySelector(".ui-logo"), line = r.querySelector(".lx-tf"), m = mark ? mark.getBoundingClientRect() : null;
  return {
    t: r.querySelector(".lx-tk").textContent, top: Math.round(box.top * 2) / 2, h: Math.round(box.height * 2) / 2, href: r.querySelector("a.lx-go").getAttribute("href"),
    mark: mark ? [mark.dataset.state, Math.round(m.width), Math.round(m.height), mark.dataset.t] : null, img: !!(mark && mark.querySelector("img")), line: line ? line.textContent : null, inside: !m || (m.top >= box.top - 0.5 && m.bottom <= box.bottom + 0.5),
  };
}));
const SHORT = new Map([["NVDA", "Example Lantern Devices"], ["SPY", "Example Broad Market Trust"], ["AVGO", HOSTILE], ["MSFT", "Example Harbor Software"], ["GOOGL", "Example Meadow Search"], ["AAPL", "Example Orchard Works"]]);

{
  const w = await world({ hold: true });
  const before = await rows(w.page);
  eq(before.map((r) => [r.t, r.href]).sort(), TICKERS.map((t) => [t, "/flows/ticker/?t=" + t]).sort(), "THE BULLISH VIEW lists every name, and the ticker is still the row's link");
  ok(before.every((r) => r.mark && r.mark[0] === "mono" && r.mark[1] === 18 && r.mark[2] === 18 && r.mark[3] === r.t && r.inside), "before the names list has arrived every row carries a monogram in an 18 px box inside its row");
  ok(before.every((r) => r.line === ""), "and no name in place of the one it does not know yet");
  w.release();
  await w.page.waitForFunction(() => document.querySelectorAll('#bdBody .lx-tr .ui-logo[data-state="img"]').length >= 4, null, { timeout: 15000 });
  await w.page.waitForFunction(() => { const m = document.querySelector('#bdBody .ui-logo[data-t="AVGO"]'); return m && m.dataset.state === "mono" && !m.querySelector("img"); }, null, { timeout: 15000 });
  const after = await rows(w.page);
  const by = new Map(after.map((r) => [r.t, r]));
  for (const [t] of NAMED) { const line = by.get(t).line; ok(cutOf(line, SHORT.get(t)), `WHEN THE LIST ARRIVES ${t}'s row names the company beside the ticker, without its legal form and cut only between words: ${line}`); }
  ok([...NAMED].filter(([t]) => by.get(t).line === SHORT.get(t)).length >= 3, "and whole wherever the column has the room");
  eq([by.get("NVDA").img, by.get("NVDA").mark[0], by.get("SPY").img, by.get("SPY").mark[0], by.get("AVGO").img, by.get("AVGO").mark[0]], [true, "img", false, "mono", false, "mono"],
    "a name with a stored logo shows it, a name with none keeps its monogram, and a logo that fails to load falls back to the monogram");
  eq([by.get("CAT").line, by.get("CAT").mark[0]], ["", "mono"], "a name the list does not hold keeps its monogram and prints no name");
  eq(after.map((r) => [r.t, r.top, r.h]), before.map((r) => [r.t, r.top, r.h]), "NOTHING MOVED when the names and the logos arrived: every row is where it was, at the height it had");
  ok(after.every((r) => r.mark[1] === 18 && r.mark[2] === 18), "and every mark kept its box");
  eq(await w.page.evaluate(() => [typeof window.__pwned, document.querySelectorAll("#bdBody .lx-tf img").length]), ["undefined", 0], "a name is written as text");
  eq([w.asked.names, w.asked.logo.includes("SPY")], [1, false], "one request for the list serves the whole board, and no logo is asked for a name that has none");
  eq(w.errors, [], "no page error");
  await w.close();
}

{
  const w = await world({ viewport: { width: 390, height: 844 } });
  await w.page.waitForFunction(() => document.querySelectorAll('#bdBody .lx-tr .ui-logo[data-state="img"]').length >= 4, null, { timeout: 15000 });
  const phone = await rows(w.page);
  ok(phone.length >= 4 && phone.every((r) => r.mark && r.mark[1] === 26 && r.mark[2] === 26 && r.inside) && cutOf(phone.find((r) => r.t === "NVDA").line, SHORT.get("NVDA")), `ON A PHONE the ${phone.length} rows carry the mark at the size a thumb reads, and the name under the ticker`);
  eq(await w.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "and the page gains no sideways scroll");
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
  ok(named.length >= 3 && named.every((r) => cutOf(r.co, nameOf(r.t))) && named.some((r) => r.co === nameOf(r.t)) && h.lists.every((r) => r.whole && r.mark && r.mark[0] === 20), `ON A 2560 x 1440 SCREEN the rows have the room, and the company's name follows the ticker in ${named.length} of ${h.lists.length} rows (the names the list holds)`);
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

const TB = "/assets/js/flows-lux-table.js";
const PLANTED = [
  ["rows painted before the list arrived never get their names", [TB, "const late = [...listed].filter((n) => n.isConnected);", "const late = [...listed].filter((n) => !n.isConnected);"],
    async (w) => { w.release(); await w.page.waitForFunction(() => document.querySelectorAll('#bdBody .lx-tr .ui-logo[data-state="img"]').length >= 4, null, { timeout: 15000 }); return (await rows(w.page)).find((r) => r.t === "NVDA").line === SHORT.get("NVDA"); }, { hold: true }],
  ["a mark larger than its row", [TB, "assets().mark(r.t, { size: o.size || 18 })", "assets().mark(r.t, { size: 34 })"],
    async (w) => (await rows(w.page)).every((r) => r.mark && r.mark[1] === 18 && r.mark[2] === 18 && r.inside), {}],
  ["a name written as markup", [TB, "if (n.textContent !== n.lxF) n.textContent = n.lxF;", "if (n.textContent !== n.lxF) n.innerHTML = n.lxF;"],
    async (w) => { await w.page.waitForFunction(() => document.querySelectorAll('#bdBody .lx-tr .ui-logo[data-state="img"]').length >= 4, null, { timeout: 15000 }); return (await w.page.evaluate(() => document.querySelectorAll("#bdBody .lx-tf img").length)) === 0; }, {}],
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
const MV_NAMED = new Map([["BIGUP", "Example Upland Instruments Corp"], ["BIGDN", "Example Downs Financial Group"], ["REACT2", HOSTILE]]);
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
  await page.waitForFunction(() => document.querySelectorAll("#mvNow .lx-tb .lx-tr").length >= 6, null, { timeout: 60000 });
  return { page, errors, release, close: () => ctx.close() };
}
const mvRows = (page) => page.evaluate(() => [...document.querySelectorAll("#mvNow .lx-tb .lx-tr")].filter((r) => r.getClientRects().length).map((r) => {
  const b = r.getBoundingClientRect(), tk = r.querySelector(".lx-tk"), tf = r.querySelector(".lx-tf"), m = r.querySelector(".ui-logo"), mb = m.getBoundingClientRect(), kb = tk.getBoundingClientRect();
  const cells = [...r.children].filter((c) => c.getClientRects().length).map((c) => { const q = document.createRange(); q.selectNodeContents(c); const t = c.getBoundingClientRect(), own = [...q.getClientRects()].filter((x) => x.width > 0 && x.height > 1); return { k: c.dataset.k || c.className, left: t.left, right: t.right, ink: own.length ? Math.max(...own.map((x) => x.right)) : t.left, lead: c.contains(tk) }; });
  return {
    t: tk.textContent, top: Math.round(b.top * 2) / 2, h: Math.round(b.height * 2) / 2, name: tf ? tf.textContent : null, label: r.querySelector(".lx-go").getAttribute("aria-label"),
    mark: [m.dataset.state, Math.round(mb.width), Math.round(mb.height), m.dataset.t], inside: mb.top >= b.top - 0.5 && mb.bottom <= b.bottom + 0.5 && mb.right <= kb.left + 0.5,
    cut: cells.filter((c) => !c.lead && c.ink > c.right + 1).map((c) => c.k).concat(kb.right > cells.find((c) => c.lead).right + 0.5 || tk.scrollWidth > tk.clientWidth + 1 ? ["ticker"] : []),
  };
}));
{
  const w = await movesWorld({ hold: true });
  const before = await mvRows(w.page);
  ok(before.length >= 6 && before.every((r) => r.mark[0] === "mono" && r.mark[1] === 18 && r.mark[2] === 18 && r.mark[3] === r.t && r.inside && r.name === ""), `MOVES' LIST: before the names arrive each of the ${before.length} rows carries an 18 px monogram before its ticker and no name in place of the one it does not know (${JSON.stringify(before[0])})`);
  eq(before.flatMap((r) => r.cut), [], "and no cell of any row is cut or runs into the next");
  w.release();
  await w.page.waitForFunction(() => [...document.querySelectorAll("#mvNow .lx-tf")].some((n) => n.textContent), null, { timeout: 15000 });
  const after = await mvRows(w.page), at = (t) => after.find((r) => r.t === t);
  ok([["BIGUP", "Example Upland Instruments"], ["BIGDN", "Example Downs Financial"], ["REACT2", HOSTILE]].every(([t, full]) => cutOf(at(t).name, full)), "when the list arrives a named row says the company beside its ticker, without its legal form and cut only between words: " + [at("BIGUP").name, at("BIGDN").name, at("REACT2").name].join(" | "));
  ok(at("BIGUP").label.startsWith("BIGUP up "), "and its spoken label still opens with the ticker and the way it moved");
  eq(after.map((r) => [r.t, r.top, r.h]), before.map((r) => [r.t, r.top, r.h]), "and no row moved");
  eq(after.flatMap((r) => r.cut), [], "and still no cell of any row is cut or runs into the next");
  await w.page.evaluate(() => [...document.querySelectorAll("#mvNow .lx-tb .lx-tr")].find((r) => r.querySelector(".lx-tk").textContent === "REACT2").querySelector(".lx-go").click());
  await w.page.waitForFunction(() => document.getElementById("mvCardT").textContent === "REACT2" && document.querySelector("#mvRail .mv-co").textContent, null, { timeout: 15000 });
  eq(await w.page.evaluate(() => [document.querySelector("#mvRail .mv-co").textContent, [...document.querySelectorAll("#mvRail .ui-logo")].map((m) => m.dataset.t), document.querySelectorAll("#mv .mv-co img, #mv .lx-tf img").length, typeof window.__pwned]), [HOSTILE, ["REACT2"], 0, "undefined"], "the selected name's panel shows its mark and its company, and a name that holds markup is written as text there and in the list");
  eq(w.errors, [], "no page error on Moves");
  await w.close();
}
for (const viewport of [{ width: 1280, height: 720 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  const w = await movesWorld({ viewport });
  await w.page.waitForFunction(() => [...document.querySelectorAll("#mvNow .lx-tf")].some((n) => n.textContent), null, { timeout: 15000 });
  const at = await mvRows(w.page);
  ok(at.length >= 6 && at.every((r) => r.inside && !r.cut.length) && cutOf(at.find((r) => r.t === "BIGUP").name, "Example Upland Instruments"), `AT ${viewport.width} x ${viewport.height} Moves' ${at.length} rows carry the mark and the name, and nothing is cut ${JSON.stringify(at.filter((r) => r.cut.length || !r.inside).map((r) => [r.t, r.cut]))}`);
  eq(await w.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "and the page gains no sideways scroll");
  await w.close();
}
{
  const w = await movesWorld({ patch: ["/assets/js/flows-moves.js", "cell.name({ min: 132, fr: 1.7 }),", "{ ...cell.name({ min: 132, fr: 1.7 }), min: 30, w: \"44px\" },"] });
  ok((await mvRows(w.page)).some((r) => r.cut.includes("ticker")), "PLANTED WRONG BUILD FAILS: Moves' mark put in the ticker's column with no room made for it, so a ticker runs into its figure");
  await w.close();
}
{
  const w = await movesWorld({ patch: ["/assets/js/flows-moves.js", "co.textContent = n; co.title = n;", "co.innerHTML = n; co.title = n;"] });
  await w.page.evaluate(() => [...document.querySelectorAll("#mvNow .lx-tb .lx-tr")].find((r) => r.querySelector(".lx-tk").textContent === "REACT2").querySelector(".lx-go").click());
  await w.page.waitForFunction(() => document.getElementById("mvCardT").textContent === "REACT2" && document.querySelector("#mvRail .mv-co").childNodes.length, null, { timeout: 15000 });
  ok(await w.page.evaluate(() => document.querySelectorAll("#mvRail .mv-co img").length > 0), "PLANTED WRONG BUILD FAILS: the selected name's company written as markup");
  await w.close();
}

for (const [name, patch, holds, opts] of PLANTED) {
  const w = await world({ ...opts, patch });
  ok(!(await holds(w)), `PLANTED WRONG BUILD FAILS: ${name}`);
  await w.close();
}

await browser.close();
console.log(`\u2713 flows-names-render: ${checks} assertions \u2014 names and logos where a ticker is the subject: Moves' list and its selected name at four sizes, the Bullish board's rows with the asset's mark in an 18 px box and the company beside its ticker, a monogram and no name until the list arrives and for a name it does not hold, a failed logo back to the monogram, nothing moved when they arrive, a name as text, one request for the list, a phone; Home's Bullish and Bearish rows with the mark before the ticker at the picture's size, the name beside it on a 2560 px screen, and no row past its tile at 1440 x 820; and eight planted wrong builds`);
