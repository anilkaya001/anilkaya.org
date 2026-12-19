import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { launch } from "./lib/browser.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const FIX = JSON.parse(read("scripts/render-preview.fixtures.json")).market;
const HTML = PAGES.marketPage({ username: "test" });
const CHUNK = "/assets/js/flows-market-below.js";
const SINGLE_FILE_BYTES = 102594;
const FLOOR_FUNDS_ALLOWANCE = { bytes: 1024, why: "WP1: the eager market script reads the market payload's funds block and the live funds row for the Floor, keeps the Basis address through a tab change and refreshes the row on the heartbeat, measured as 124,450 to 125,450 B together" };
const HORIZON_ALLOWANCE = { bytes: 1024, why: "lane 4: the Volatility lens reads the universe's own earnings window, report-session column and elapsed sessions instead of a literal 21 (the universe rows carry hz, rd and the unstated-time ages, the lens counts the sessions since the nightly and prints one line when the window is not stated), measured as 123,824 to 124,450 B together" };
const VOLDESK_EAGER = { bytes: 503, why: "WP3: the eager market script opens the Vol desk tab on first use, starting the payload read and the deferred voldesk group together so neither waits on the other, and gives the sub-switch its short labels; measured as 64,771 to 65,274 B before WP1, so the first-paint promise is held 503 B lower and every other byte of it stands" };
const ROUND4_WORDS = { eager: 70, below: 241, why: "the round-4 Market words: the heat map legend says what the percent is a share of, the title row and the status line read as text, the volatility disclosure spells out RV, IV minus RV and the index the tiles read, and the Extremes foot names the IV-days unit" };
const LOWER = ["mktSectors", "mktMovers", "mktAgainst", "mkVolume", "mkOi", "mkImpact", "mkInsiders", "mkDark", "mkSeason", "mkAdv", "mkExpiry", "mkVol", "mkRadar", "mkGroups"];
const UPPER = ["mktTilt", "mktBreadth", "mktTape", "mkTide", "mkEtfSPY", "mkEtfQQQ", "mkEtfIWM", "mkSecTides"];

const WIDE_SCREEN = { bytes: 649, why: "2560 x 1440 under the design switch: a chart takes the height its module has, up to three times its laptop height (the first-paint file, 70 B), and the term structure, the advancers histogram and the seasonality grid, which stated a fixed height, grow into the room their module has and never past it (the chunk, 579 B); with the switch off each returns the height it returned" };
const CAP_TIDE_EAGER = { bytes: 5795, why: "the cap-weighted tide is a first-paint figure of the hero: the live or nightly rule, the withheld reasons and the painter stay in the first-paint file, and the lower modules handed to the chunk are unchanged" };
const TIDE_LATER = { bytes: 760, why: "of a live and a nightly tide series of one session the Market view draws the one whose last point carrying a net is later; the tide is an upper module, so the rule is in the first-paint file" };
const PC_NAMES = { bytes: 72, why: "the correctness audit's L2: the hero names its put to call ratio and its population (P/C premium, screened names) and the Tape tile's two ratios say screened names; both are upper modules, so the words are in the first-paint file" };
const PC_NAMES_BELOW = { bytes: 21, why: "the correctness audit's L2: the pulse module's Market P/C says it counts contracts" };
const HERO_WORDS = { eager: 718, below: 243, why: "the 2026-12-18 user swarm: the hero's net tide, breadth and put to call open a one-line disclosure, the ETF cells take the live volatility the Volatility card takes, and the Extremes columns say what they rank and what IV-days is" };
const SWARM_LABELS = { eager: 234, below: 225, why: "the 2026-12-15 user swarm: the Market page's labels and reasons say what a figure covers (the hero and Extremes counts name their population, a dash carries its reason, the open-interest and dark-pool lists name their columns, the anomaly list says what score and samples are), measured as 73,046 B first-paint and 60,648 B chunk" };
{
  const eager = fs.statSync(path.join(ROOT, "assets/js/flows-market.js")).size;
  const chunk = fs.statSync(path.join(ROOT, "assets/js/flows-market-below.js")).size;
  ok(SINGLE_FILE_BYTES - eager >= 36 * 1024 - VOLDESK_EAGER.bytes - CAP_TIDE_EAGER.bytes - TIDE_LATER.bytes - PC_NAMES.bytes - SWARM_LABELS.eager - HERO_WORDS.eager - ROUND4_WORDS.eager, `THE FIRST-PAINT FILE IS AT LEAST 36 KB SMALLER THAN THE SINGLE FILE IT REPLACED, LESS THE VOL DESK OPENER AND THE HERO'S CAP-WEIGHTED CELL: ${eager} B against ${SINGLE_FILE_BYTES} B (${SINGLE_FILE_BYTES - eager} B freed)`);
  ok(chunk + eager < SINGLE_FILE_BYTES + 21504 + HORIZON_ALLOWANCE.bytes + FLOOR_FUNDS_ALLOWANCE.bytes + CAP_TIDE_EAGER.bytes + WIDE_SCREEN.bytes + TIDE_LATER.bytes + PC_NAMES.bytes + PC_NAMES_BELOW.bytes + SWARM_LABELS.eager + SWARM_LABELS.below + HERO_WORDS.eager + HERO_WORDS.below + ROUND4_WORDS.eager + ROUND4_WORDS.below, `and the two files together are within 22 KB of it and the named allowances (${chunk + eager} B): the tab controller and the fitter are the only other addition`);
  ok(!new RegExp(`<script[^>]+${CHUNK.replace(/\./g, "\\.")}`).test(HTML), "the chunk is not a script src of the page");
  eq(HTML.match(/<i\b[^>]*data-defer="market-below"[^>]*>/g).length, 1, "the page declares the market-below group once");
  const first = read("assets/js/flows-market.js");
  const below = read("assets/js/flows-market-below.js");
  for (const n of ["paintSectors", "paintMovers", "paintAgainst", "paintPulse", "paintUniverse", "paintExpiry", "paintVol", "paintRadar", "paintGroups", "paintVolume", "paintOi", "paintSeason"]) {
    ok(new RegExp(`\\bfunction ${n}\\(`).test(below), `${n} is defined in the deferred chunk`);
    ok(!new RegExp(`\\bfunction ${n}\\(`).test(first), `and not in the first-paint file`);
  }
  for (const n of ["paintTilt", "paintBreadth", "paintTape", "paintTide", "paintEtfs", "paintSectorTides"]) {
    ok(new RegExp(`\\bfunction ${n}\\(`).test(first) && !new RegExp(`\\bfunction ${n}\\(`).test(below), `${n} stays in the first-paint file`);
  }
  ok(/UI\.defer\("market-below", \{ when: "visible", el: \$\("mkSectorsCard"\)/.test(first), "the first-paint file asks for the group when Momentum, the first lower module, is visible");
}

async function open(browser, { viewport = { width: 1440, height: 700 }, chunk = "ok", chunkDelay = 0, dataDelay = 0, saveData = false } = {}) {
  const context = await browser.newContext({ viewport });
  const log = [];
  const state = { chunk };
  await context.addInitScript((sd) => {
    window.__loadAt = 0;
    addEventListener("load", () => { window.__loadAt = performance.timeOrigin + performance.now(); });
    if (sd) Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true });
  }, saveData);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    log.push({ path: u.pathname, at: Date.now() });
    if (u.pathname === CHUNK) {
      if (chunkDelay) await sleep(chunkDelay);
      if (state.chunk === "404") return route.fulfill({ status: 404, body: "" });
    }
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "rt_off", message: "off" } }) });
    if (u.pathname.startsWith("/api/flows/")) {
      if (dataDelay) await sleep(dataDelay);
      const key = u.pathname.slice("/api/flows/".length) + u.search;
      const k = Object.keys(FIX).find((x) => key.includes(x.replace(/^flows\//, "")));
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(k ? FIX[k] : { status: "pending", rows: [] }) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
    return route.fulfill({ status: 404, body: "" });
  });
  return { context, page, log, state, errors };
}

const requested = (log) => log.filter((x) => x.path === CHUNK);
const bodies = (page, ids) => page.evaluate((list) => Object.fromEntries(list.map((id) => [id, document.getElementById(id).children.length])), ids);
const zero = (ids) => Object.fromEntries(ids.map((id) => [id, 0]));
const upperReady = (page) => page.waitForFunction((ids) => ids.every((id) => { const el = document.getElementById(id); return Boolean(el && el.children.length > 0); }), UPPER, { timeout: 15000 });
const lowerPainted = (page) => page.waitForFunction((ids) => ids.every((id) => document.getElementById(id).children.length > 0), LOWER, { timeout: 15000 });

const browser = await launch();
try {
  {
    const { context, page, log, errors } = await open(browser, { chunkDelay: 300 });
    await page.goto("https://example.test/flows/market/", { waitUntil: "commit" });
    await upperReady(page);
    await page.waitForFunction(() => window.__loadAt > 0, null, { timeout: 15000 });
    await page.waitForFunction(() => Boolean(window.FlowsUI && window.FlowsUI.marketKit && window.FlowsUI.marketKit.attached), null, { timeout: 15000 });
    eq(requested(log).length, 1, "THE CHUNK IS REQUESTED ONCE, after the upper modules have drawn: every tab shares one box, so it is near the viewport from the first frame");
    await lowerPainted(page);
    ok((await bodies(page, LOWER)) && Object.values(await bodies(page, LOWER)).every((n) => n > 0), "all fourteen lower bodies draw once the chunk has run");
    ok(await page.evaluate(() => document.querySelectorAll("#mktSectors .mk-row, #mktSectors tr, #mktSectors > *").length > 0 && !/Pending/i.test(document.getElementById("mktSectors").textContent)), "Momentum draws the fixture's sectors, not a pending line");
    ok(await page.evaluate(() => document.querySelectorAll("#mkRadar [data-state=pending], #mkRadar [data-empty]").length > 0), "and Radar shows its named state for the regime key that has not published");
    const stamp = await page.evaluate(() => document.getElementById("mkPulseStamp").textContent.trim());
    ok(stamp.length > 10, `the pulse stamp is worked out by the first-paint file (${stamp.slice(0, 60)})`);
    await page.click("#mkT-tide");
    await page.click("#mkTideCard .ui-info");
    await page.waitForSelector("#fxPopB");
    ok((await page.evaluate(() => document.getElementById("fxPopB").innerText)).includes(stamp.slice(0, 20)), "and the Tide's note quotes it");
    await page.keyboard.press("Escape");
    eq(errors, [], "no page error");
    await context.close();
  }

  {
    const { context, page, log, errors } = await open(browser, { chunkDelay: 1200 });
    await page.goto("https://example.test/flows/market/", { waitUntil: "commit" });
    await upperReady(page);
    await page.waitForFunction(() => Boolean(window.FlowsUI && window.FlowsUI.marketKit && window.FlowsUI.marketKit.attached), null, { timeout: 15000 });
    await lowerPainted(page);
    eq(errors, [], "DATA THAT ARRIVED BEFORE THE CHUNK IS HELD AND PAINTED WHEN IT LANDS, with no page error");
    eq(requested(log).length, 1, "one request for the chunk");
    await context.close();
  }

  {
    const { context, page, log, errors } = await open(browser, { dataDelay: 1800 });
    await page.goto("https://example.test/flows/market/", { waitUntil: "commit" });
    await page.waitForFunction(() => window.__loadAt > 0, null, { timeout: 15000 });
    await sleep(600);
    eq(requested(log).length, 0, "THE CHUNK IS NOT ASKED FOR BEFORE THE UPPER MODULES HAVE DRAWN: with the data 1.8 s late, nothing is requested after the load event");
    eq(await bodies(page, LOWER), zero(LOWER), "and nothing lower is drawn");
    await upperReady(page);
    await page.waitForFunction(() => Boolean(window.FlowsUI && window.FlowsUI.marketKit && window.FlowsUI.marketKit.attached), null, { timeout: 15000 });
    await lowerPainted(page);
    eq(errors, [], "once the upper modules have drawn the chunk is asked for and draws with no page error");
    eq(requested(log).length, 1, "one request for the chunk");
    await context.close();
  }

  {
    const { context, page, log, state, errors } = await open(browser, { chunk: "404" });
    await page.goto("https://example.test/flows/market/", { waitUntil: "commit" });
    await upperReady(page);
    await page.click("#mkT-sectors");
    await page.waitForSelector("#mkSectorsCard .ui-defer", { timeout: 15000 });
    const said = await page.evaluate(() => document.querySelector("#mkSectorsCard .ui-defer").textContent);
    ok(/The lower modules is unavailable/.test(said) && /Retry/.test(said), `A CHUNK THAT DOES NOT LOAD SAYS SO AT THE MODULE IT OWES, on the tab that shows it: ${said}`);
    eq(await bodies(page, LOWER), zero(LOWER), "and the lower bodies stay empty");
    state.chunk = "ok";
    await page.click("#mkSectorsCard .ui-defer button");
    await lowerPainted(page);
    eq(await page.evaluate(() => document.querySelectorAll("#mkSectorsCard .ui-defer").length), 0, "Retry loads the chunk, draws the modules and removes the line");
    ok(requested(log).length >= 2, "by asking again");
    eq(errors.filter((e) => !/404|Failed to load/.test(e)), [], "no page error");
    await context.close();
  }

  {
    const { context, page, log, errors } = await open(browser, { saveData: true });
    await page.goto("https://example.test/flows/market/", { waitUntil: "commit" });
    await upperReady(page);
    await page.click("#mkT-sectors");
    await page.waitForSelector("#mkSectorsCard .ui-defer", { timeout: 15000 });
    await sleep(800);
    eq(requested(log).length, 0, "DATA SAVER: nothing is requested until the button is pressed");
    await page.click("#mkSectorsCard .ui-defer button");
    await lowerPainted(page);
    eq(requested(log).length, 1, "pressing it loads the chunk once");
    eq(errors, [], "no page error");
    await context.close();
  }

  {
    const { context, page, errors } = await open(browser, { viewport: { width: 390, height: 844 } });
    await page.goto("https://example.test/flows/market/", { waitUntil: "commit" });
    await upperReady(page);
    await page.waitForFunction(() => Boolean(window.FlowsUI && window.FlowsUI.marketKit && window.FlowsUI.marketKit.attached), null, { timeout: 15000 });
    await lowerPainted(page);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "AT 390 PX nothing overflows once the lower modules are drawn");
    eq(errors, [], "no page error at 390 px");
    await context.close();
  }
} finally {
  await browser.close();
}

console.log(`flows-market-below-render: ${checks} checks passed`);
