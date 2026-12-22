import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { nvdaBefore, openDesk } from "./desk-fixtures.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const BOARD = { status: "ok", sessionDate: "2026-09-29", rows: [{ t: "NVDA", s: 80 }, { t: "AAPL", s: 70 }] };
const boardApi = (u) => (u.pathname === "/api/flows/board" ? BOARD : null);
const MIME = { css: "text/css", js: "text/javascript", json: "application/json", woff2: "font/woff2", svg: "image/svg+xml" };

const browser = await chromium.launch();
try {
  {
    const NIGHT = { status: "ok", sessionDate: "2026-09-29", rows: [
      { t: "SYA101", legs: [["C", "C", 100, 1, 2, 2.4]] }, { t: "SYA102", legs: [["P", "P", 100, 1, 2, 2.04], ["P", "P", 95, -1, 1, 1.03]] }, { t: "SYA103", legs: [["P", "P", 100, 1, 2, 2.01], ["P", "P", 95, -1, 0.2, 0.4]] }] };
    const opening = async (api, o = {}) => {
      const asked = [], reads = [];
      const page = await openDesk(browser, {
        viewport: { width: 1440, height: 820 }, api: (u) => { reads.push(u.pathname); return api(u); }, payloads: { NVDA: nvdaBefore(), SYA102: { ...nvdaBefore(), ticker: "SYA102" }, AAPL: { ...nvdaBefore(), ticker: "AAPL" } },
        onChain: async (route, u) => { asked.push(u.searchParams.get("t")); return false; }, before: o.before || null,
      });
      await page.waitForFunction(() => document.querySelectorAll(".desk-chip").length > 0, null, { timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => !/Finding|Reading/.test(document.getElementById("dkSay").textContent), null, { timeout: 15000 }).catch(() => {});
      return { page, asked, reads, chips: await page.$$eval(".desk-chip__sym", (n) => n.map((x) => x.textContent)), say: (await page.textContent("#dkSay")).trim() };
    };
    const night = await opening((u) => (u.pathname === "/api/flows/payoffs" ? NIGHT : boardApi(u)));
    eq(night.chips.join(), "SYA102", "A DESK OPENED WITH NO SYMBOL starts on the name whose published idea has the tightest quotes, judged by the worst of its legs, instead of on an empty picture");
    eq(night.asked.join(","), "SYA102", "with exactly one chain read");
    ok(/t=SYA102/.test(night.page.url()), "and the address records it, so a reload or a shared link opens the same desk");
    ok(night.say.length > 20, `and the first sentence is about it: "${night.say}"`);
    await night.page.close();
    const board = await opening(boardApi);
    eq([board.chips.join(), board.asked.join(",")], ["NVDA", "NVDA"], "with no ideas published it starts on the board's first name, again with one chain read");
    await board.page.close();
    const kept = await opening((u) => (u.pathname === "/api/flows/payoffs" ? NIGHT : boardApi(u)), { before: (p) => p.context().addCookies([{ name: "fx_desk", value: "AAPL%2CNVDA", domain: "x.test", path: "/flows" }]) });
    eq([kept.chips.join(), kept.asked.sort().join()], ["AAPL,NVDA", "AAPL,NVDA"], "a reader who was here before finds the last symbols again");
    ok(!kept.reads.includes("/api/flows/payoffs") && !kept.reads.includes("/api/flows/board"), "and the desk asks neither the ideas nor the board for a name it does not need");
    const cookie = async () => (await kept.page.context().cookies("https://x.test/flows/desk/")).filter((c) => c.name === "fx_desk").map((c) => decodeURIComponent(c.value)).join();
    eq(await cookie(), "AAPL,NVDA", "the symbols are kept in a first-party cookie of the Flows pages");
    await kept.page.click("#deskClear");
    eq(await cookie(), "", "and Remove all forgets them");
    await kept.page.close();
  }
  {
    const asked = [];
    const page = await openDesk(browser, {
      viewport: { width: 1440, height: 820 }, api: () => null, payloads: {},
      onChain: async (route, u) => { asked.push(u.searchParams.get("t")); return false; },
    });
    await page.waitForTimeout(1200);
    eq(asked.length, 0, "with neither ideas nor a board published the desk stays empty and makes no chain read: the default never invents a name");
    eq((await page.textContent("#dkSay")).trim(), "Add a symbol to see what selling its options pays.", "and says what to do");
    await page.close();
  }
  {
    const asked = [];
    const page = await openDesk(browser, {
      viewport: { width: 1440, height: 820 }, api: boardApi, payloads: { TYPED: nvdaBefore() }, query: "?t=TYPED",
      onChain: async (route, u) => { asked.push(u.searchParams.get("t")); return false; },
    });
    await page.waitForTimeout(1500);
    ok(!asked.includes("NVDA"), "a desk that arrives with its own symbol in the address keeps it and does not add the board's name beside it");
    await page.close();
  }
  for (const [w, h] of [[390, 844], [1440, 820]]) {
    const page = await openDesk(browser, { viewport: { width: w, height: h }, api: () => null });
    await page.waitForTimeout(800);
    const m = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth }));
    if (w >= 900) ok(m.sh <= m.ih + 1, `the empty desk fits one screen at ${w}x${h} (${m.sh} of ${m.ih})`);
    eq(m.sw, w, `and does not scroll sideways at ${w}`);
    await page.close();
  }

  const pages = await import(pathToFileURL(path.join(ROOT, "shared/flows-pages.js")).href);
  const strategy = async (api) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 820 } });
    const asked = [];
    await page.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      const json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
      if (u.pathname === "/api/flows/strategy") { asked.push(u.searchParams.get("t")); return json({ error: { code: "chain_empty", message: "none" } }, 404); }
      if (u.pathname.startsWith("/api/")) return json(api(u) || { status: "pending" });
      if (u.pathname.startsWith("/assets/")) {
        const body = await readFile(path.join(ROOT, u.pathname)).catch(() => null);
        if (body === null) return route.fulfill({ status: 404, body: "" });
        return route.fulfill({ contentType: MIME[u.pathname.split(".").pop()] || "application/octet-stream", body });
      }
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: pages.designShell(pages.strategyPage({ username: "tester" }), true) });
    });
    await page.goto("https://x.test/flows/strategy/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const say = await page.textContent("#sgSay"), url = page.url();
    await page.fill("#sgTicker", "nvda");
    await page.click(".sg-load");
    await page.waitForTimeout(900);
    const after = asked.slice(), note = await page.textContent("#sgNote"), at = page.url();
    await page.close();
    return { say, url, after, note, at };
  };
  const bare = await strategy(boardApi);
  eq(bare.say, "Tonight's ideas are not published yet.", "THE STRATEGY PAGE OPENED WITH NO SYMBOL stands on the night's stored ideas, and says so where there are none, instead of proposing a name");
  ok(!/[?#]/.test(bare.url), "with nothing added to the address");
  eq(bare.after.join(","), "NVDA", "the feed is asked once, for the symbol the reader enters and only then");
  ok(/NVDA/.test(bare.note) && /t=NVDA/.test(bare.at), "a book that cannot be read is said by name, and the address keeps the symbol: " + bare.note);
} finally {
  await browser.close();
}

console.log(`✓ flows-defaults-render: ${checks} assertions — the premium desk opened with no symbol offers the top bullish board name, keeps a symbol that is already in the address and invents nothing when no board is published; the strategy page opens on the stored ideas and asks the feed only for a symbol the reader enters, and the empty desk fits one screen on a phone`);
