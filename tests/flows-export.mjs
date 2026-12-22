import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as PAGES from "../shared/flows-pages.js";
import { openDesk, nvdaAfter, showView } from "./desk-fixtures.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false, i = 0;
  while (i < text.length) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (c === '"') { q = false; i++; continue; }
      cell += c; i++; continue;
    }
    if (c === '"') { q = true; i++; continue; }
    if (c === ",") { row.push(cell); cell = ""; i++; continue; }
    if (c === "\r" && text[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i += 2; continue; }
    cell += c; i++;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function mountBoard(browser, { html, url, board, errors }) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, acceptDownloads: true });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/board") return route.fulfill({ contentType: "application/json", body: JSON.stringify(board) });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "application/json", body: JSON.stringify({ status: "pending" }) });
    return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
  });
  await page.goto("https://example.test" + url);
  await page.waitForFunction(() => document.querySelectorAll("#bdBody .lx-tb .lx-tr").length > 0, null, { timeout: 15000 });
  return page;
}

const shown = (page) => page.$$eval("#bdBody .lx-tb .lx-tr .lx-tk", (l) => l.map((n) => n.textContent));
const designed = (html) => PAGES.designShell(String(html), true);
const menuItems = async (page) => {
  const sum = page.locator(".ui-exp > summary");
  if (!(await page.locator(".ui-exp[open]").count())) await sum.click();
  await page.waitForSelector(".ui-exp-i, .ui-exp-n");
  return page.$$eval(".ui-exp-i", (b) => b.map((x) => x.textContent));
};

const download = async (page, label) => {
  await menuItems(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(".ui-exp-i", { hasText: new RegExp("^" + label + "$") }).click()]);
  return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) };
};

const errors = [];
const browser = await chromium.launch();
try {
  const TICKERS = ["NVDA", "AMD", "MSFT", "AAPL"];
  const board = {
    side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
    rows: TICKERS.map((t, i) => ({
      t, r: i + 1, s: 90 - i * 7, cnv: 80 - i * 3, px: 100 + i, chg: 0.01 * (i + 1), purity: 0.02,
      sector: i === 1 ? '=HYPERLINK("http://evil.test","x")' : i === 2 ? "+cmd|' /C calc'!A0" : "Technology",
      gRegime: "long", gFlipDist: -0.1, netPrem: i === 3 ? null : 1e7 - i * 1e5, hm: 0.05, surpriseTilt: i === 0 ? -0.4 : 0.2,
      relVolume: 1.5, putCallRatio: 0.8, w52: 0.9, ivr: 0.4, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 + i,
    })),
  };

  {
    const page = await mountBoard(browser, { html: designed(PAGES.sidePage({ username: "t", side: "long" })), url: "/flows/long/", board, errors });
    ok(await page.evaluate(() => typeof window.FlowsUI.exportMenu === "function" && Object.isFrozen(window.FlowsUI)), "the export helper joins the frozen FlowsUI global");
    eq(await menuItems(page), ["CSV"], "the boards offer their list as CSV");
    const got = await download(page, "CSV");
    eq(got.name, "flows-long-board-2026-09-28.csv", "the file is named for the board and the session it holds");
    const text = got.bytes.toString("utf8");
    ok(text.charCodeAt(0) === 0xFEFF, "it starts with a byte order mark so a spreadsheet reads the U+2212 and other non-ASCII correctly");
    const grid = parseCsv(text.slice(1));
    eq(grid[0], ["Rank", "Ticker", "Sector", "Score (points)", "Score at the previous session (points)", "Agreement (points)", "Net premium (USD)", "Priced move (fraction)",
      "52-week position (fraction)", "IV rank (fraction)", "Volume surprise tilt (ln ratio)", "Relative volume (x)", "Put/call volume (ratio)", "Dealer gamma regime"],
      "the header row carries each column's unit");
    const col = (label) => { const i = grid[0].indexOf(label); ok(i >= 0, `the file has a ${label} column`); return i; };
    ok(grid.every((r) => r.length === grid[0].length), "every row, the two footer rows included, is as wide as the header, so a strict parser reads the file");
    eq(grid.length, 1 + 4 + 2, "one header, the four names and two footer rows");
    eq(grid.slice(1, 5).map((r) => r[1]), TICKERS, "rows follow the board's published order");
    eq(grid[2][2], "'=HYPERLINK(\"http://evil.test\",\"x\")", "a string cell beginning = is neutralised with a leading apostrophe and its quotes survive a round trip");
    eq(grid[3][2], "'+cmd|' /C calc'!A0", "and one beginning +");
    eq(grid[1][2], "Technology", "an ordinary string is left alone");
    eq(grid[4][col("Net premium (USD)")], "", "a null net premium exports as an empty cell, not 0");
    eq(grid[1][col("Score at the previous session (points)")], "", "a previous score the page could not read is an empty cell");
    eq(grid[1][col("Priced move (fraction)")], "0.05", "numbers export as numbers");
    eq(grid[1][col("Volume surprise tilt (ln ratio)")], "-0.4", "a negative number keeps its ASCII minus: it is a number, not a string a spreadsheet could read as a formula");
    eq(grid[1][0], "1", "rank is numeric");
    ok(/^Source: .*; as of 2026-09-28$/.test(grid[5][0]) && grid[5].slice(1).every((c) => c === ""), `the freshness stamp is the first footer row (${grid[5][0]})`);
    ok(/^Exported \d{4}-\d{2}-\d{2} \d{2}:\d{2} TRT \(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+03:00\) from anilkaya\.org$/.test(grid[6][0]), `and the export instant the second, in Turkiye time with the same instant as an ISO 8601 string at +03:00 in brackets (${grid[6][0]})`);
    ok(!/Z\)|UTC/.test(grid[6][0]), "the footer names no other zone");
    await page.clock.setFixedTime(new Date("2026-10-11T22:30:00Z"));
    const [late] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => window.FlowsUI.exportCsv({ name: "x", source: "s", asOf: null, rows: [[1]], cols: [{ label: "v", get: (r) => r[0] }] }))]);
    eq(late.suggestedFilename(), "x-2026-10-12.csv", "an export with no as-of day is named for the Turkiye date, which at 01:30 TRT is already the next day");
    const lateGrid = parseCsv(fs.readFileSync(await late.path(), "utf8").slice(1));
    eq(lateGrid[lateGrid.length - 1][0], "Exported 2026-10-12 01:30 TRT (2026-10-12T01:30:00+03:00) from anilkaya.org", "and its footer prints the Turkiye instant with the same instant at +03:00 in brackets");
    for (const [utc, file, foot] of [["2026-10-11T20:59:59.600Z", "x-2026-10-11.csv", "Exported 2026-10-11 23:59 TRT (2026-10-11T23:59:59+03:00) from anilkaya.org"], ["2026-10-11T21:00:00.000Z", "x-2026-10-12.csv", "Exported 2026-10-12 00:00 TRT (2026-10-12T00:00:00+03:00) from anilkaya.org"]]) {
      await page.clock.setFixedTime(new Date(utc));
      const [edge] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => window.FlowsUI.exportCsv({ name: "x", source: "s", asOf: null, rows: [[1]], cols: [{ label: "v", get: (r) => r[0] }] }))]);
      const edgeGrid = parseCsv(fs.readFileSync(await edge.path(), "utf8").slice(1));
      eq([edge.suggestedFilename(), edgeGrid[edgeGrid.length - 1][0]], [file, foot], `at ${utc} the stamp, the ISO form and the file's day truncate together, never round, and agree on the Turkiye day`);
    }
    ok(!/\b(px|chg|Price)\b/.test(grid[0].join(",")), "the feed quote (last price, day change) is not among the exported columns");

    const cells = ["=1+1", "+1", "-2+3", "@SUM(A1)", "\tcmd", "\rcmd", "\u22123.2%", "plain", "a,b", 'say "hi"', "two\nlines", "", null, undefined, NaN, Infinity, -0.5, 0, 1e21, true];
    const raw = await page.evaluate((c) => window.FlowsUI.csv(c.map((v) => [v]), [{ label: "v", get: (r) => r[0] }], []), cells);
    const back = parseCsv(raw).slice(1).map((r) => r[0]);
    eq(back.slice(0, 6), ["'=1+1", "'+1", "'-2+3", "'@SUM(A1)", "'\tcmd", "'\rcmd"], "every spreadsheet formula trigger (= + - @ tab CR) at the start of a string is neutralised");
    eq(back.slice(6, 10), ["\u22123.2%", "plain", "a,b", 'say "hi"'], "U+2212 survives, plain text is unchanged, commas and quotes round-trip");
    eq(back[10], "two\nlines", "an embedded newline is quoted and survives");
    eq(back.slice(11, 16), ["", "", "", "", ""], "empty, null, undefined, NaN and Infinity all export as empty cells, never the words NaN or Infinity");
    eq(back.slice(16, 20), ["-0.5", "0", "1e+21", "true"], "finite numbers are written bare (a negative keeps its ASCII minus), zero is not empty, and a boolean is its word");

    await page.locator("#bdBody .lx-th .lx-ts", { hasText: "Name" }).click();
    await page.waitForFunction(() => { const r = [...document.querySelectorAll("#bdBody .lx-tb .lx-tr .lx-tk")].map((n) => n.textContent); return r.length === 4 && r[0] === "AAPL" && r[1] === "AMD"; }, null, { timeout: 15000 });
    await page.mouse.move(4, 4);
    const sorted = parseCsv((await download(page, "CSV")).bytes.toString("utf8").slice(1));
    eq([sorted.slice(1, 5).map((r) => r[1]), await shown(page)], [["AAPL", "AMD", "MSFT", "NVDA"], ["AAPL", "AMD", "MSFT", "NVDA"]], "a re-sorted board exports in the order the reader sees");
    await page.fill(".bd-q", "AM");
    await page.waitForFunction(() => { const r = [...document.querySelectorAll("#bdBody .lx-tb .lx-tr .lx-tk")].map((n) => n.textContent); return r.length === 1 && r[0] === "AMD"; }, null, { timeout: 15000 });
    const filtered = parseCsv((await download(page, "CSV")).bytes.toString("utf8").slice(1));
    eq(filtered.slice(1, -2).map((r) => r[1]), ["AMD"], "and a filtered board exports only the rows that match");

    await page.locator(".ui-exp > summary").click();
    await page.locator(".ui-exp > summary").click();
    await page.keyboard.press("Escape");
    eq(await page.locator(".ui-exp[open]").count(), 0, "Escape closes the menu");
    await page.locator(".ui-exp > summary").click();
    await page.locator(".bd-q").focus();
    eq(await page.locator(".ui-exp[open]").count(), 0, "and so does moving focus out of it");
    await page.close();
  }

  {
    const watch = {
      side: "watch", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60, deadBand: 30,
      rows: ["NVDA", "AMD"].map((t, i) => ({ t, s: 10 + i * 10, cnv: 50, px: 100, chg: 0.01, sector: "Technology", gRegime: "short", netPrem: 5e6, __edge: i + 1 })),
    };
    const page = await mountBoard(browser, { html: designed(PAGES.watchPage({ username: "t" })), url: "/flows/watch/", board: watch, errors });
    const got = await download(page, "CSV"), grid = parseCsv(got.bytes.toString("utf8").slice(1)), rows = grid.slice(1, -2), net = grid[0].indexOf("Net premium (USD)"), names = await shown(page);
    eq(got.name, "flows-mine-board-2026-09-28.csv", "the reader's own view is named for itself and the session it holds");
    ok(rows.length >= 2 && names.every((t, k) => rows[k][1] === t), `its rows are the list on screen in its order (${names.join(" ")})`);
    eq(["NVDA", "AMD"].map((t) => { const r = rows.find((x) => x[1] === t); return r ? [r[3], r[net]] : null; }).filter(Boolean).length >= 1 && rows.filter((r) => !["NVDA", "AMD"].includes(r[1])).every((r) => r[3] === "" && r[net] === ""), true, "a name on the list that is not scored tonight exports empty cells, never zeros");
    await page.close();
  }

  {
    const page = await openDesk(browser, { payloads: { NVDA: nvdaAfter() }, query: "?t=NVDA&strategy=both&rank=annualized", errors });
    await page.waitForFunction(() => document.querySelectorAll("#dkList .dk-row").length >= 9 && !!document.querySelector("#dkScatter svg"), null, { timeout: 15000 });
    await page.waitForTimeout(300);
    await showView(page, "lines");
    const items = await menuItems(page);
    eq(items, ["CSV", "SVG", "PNG"], "the desk offers its lines and its frontier chart");
    const csv = (await download(page, "CSV")).bytes.toString("utf8");
    const grid = parseCsv(csv.slice(1));
    eq(grid[0], ["Ticker", "Structure", "Expiry", "Chain session", "Days to expiry", "Strike (USD)", "Premium ÷ collateral (fraction)", "Annualised yield (fraction)", "Collateral (USD)",
      "Win probability (implied) (fraction)", "Win probability (real-world) (fraction)", "Expected value, real world (USD)"], "the desk's lines export our own model outputs with their units");
    ok(grid.length >= 1 + 9 + 2, `every priced line is a row (${grid.length - 3})`);
    ok(grid.slice(1, -2).every((r) => r[0] === "NVDA" && /^(covered call|cash-secured put)$/.test(r[1]) && Number.isFinite(Number(r[5]))), "each row is a named structure at a numeric strike");
    ok(!grid[0].some((c) => /bid|ask|spot|mid\b|quoted|premium(?! ÷ collateral \(fraction\))/i.test(c)) && grid[0].filter((c) => /premium/i.test(c)).length === 1, "and the feed's quoted premium is not among them: the one premium column is the site's own ratio to the collateral, in a fraction");
    ok(grid.slice(1, -2).every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r[3])), "each line names the session of the chain it was priced from");
    ok(/as of \d{4}-\d{2}-\d{2}/.test(grid[grid.length - 2][0]), `and the footer carries that session as its as-of day (${grid[grid.length - 2][0]})`);
    const svg = await download(page, "SVG");
    eq(svg.name, "flows-desk-frontier.svg", "the frontier is named for the desk");
    ok(/letter-spacing:/.test(svg.bytes.toString("utf8")), "letter-spacing is carried onto the file's text");
    const text = svg.bytes.toString("utf8");
    ok(text.startsWith("<svg") && text.includes('xmlns="http://www.w3.org/2000/svg"'), "the SVG is a standalone document");
    ok(!/var\(--/.test(text), "no colour is left as a custom property the file could not resolve");
    const valid = await page.evaluate((t) => { const d = new DOMParser().parseFromString(t, "image/svg+xml"); return !d.querySelector("parsererror") && d.querySelectorAll("*").length > 5; }, text);
    ok(valid, "and it parses as XML with the chart's marks in it");
    ok(/fill:\s*rgb/.test(text), "fills are resolved to concrete colours");
    const png = await download(page, "PNG");
    eq(png.name, "flows-desk-frontier.png", "the PNG is named alike");
    eq([...png.bytes.subarray(0, 8)], [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], "and carries the PNG signature");
    const w = png.bytes.readUInt32BE(16), hgt = png.bytes.readUInt32BE(20);
    const box = await page.$eval("#dkScatter svg", (n) => { const b = n.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
    ok(w >= box[0] && hgt >= box[1], `at least the chart's own size (${w}x${hgt} against ${box.join("x")})`);
    await page.close();
  }
} finally {
  await browser.close();
}

assert.equal(errors.length, 0, "no page threw: " + errors.join("; "));
console.log(`✓ flows-export: ${checks} assertions — the CSV helper's quoting, byte order mark, units in the header, freshness footer and padded footer rows read back through an independent parser; cells beginning = + - @ tab or CR neutralised while numbers and U+2212 survive; null exports empty; the board's order, sort and filter followed; the map and the desk frontier serialised to standalone SVG and PNG; keyboard close; no page error`);
