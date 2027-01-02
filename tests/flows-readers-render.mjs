import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { revealBelow } from "./lib/below-fold.mjs";
import * as PAGES from "../shared/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const TUE_1330 = Date.parse("2026-09-29T13:30:00-04:00");
const RTH = { phase: "rth", session: "2026-09-29", trading: true, lastClosed: "2026-09-28", endsAt: "2026-09-29T20:00:00.000Z" };
const iso = (ms) => new Date(ms).toISOString();
let NOW = TUE_1330;

const fresh = (klass, state, reason, readAt, staleAt, session = "2026-09-29", cadence = 900) => ({
  "X-Fresh-State": state, "X-Fresh-Reason": reason, "X-Fresh-Class": klass, "X-Fresh-Read-At": iso(readAt), "X-Fresh-Source": "actions",
  "X-Fresh-Cadence": String(cadence), "X-Fresh-Session": session, "X-Fresh-Live-Until": iso(readAt + 1200000), "X-Fresh-Stale-At": iso(staleAt),
  "X-Fresh-Phase": "rth", "X-Fresh-Phase-Ends": RTH.endsAt,
});

async function mount(page, { html, url, answer, at = TUE_1330, patch = null }) {
  const asked = [];
  page._asked = asked;
  NOW = at;
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = fs.readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) { if (!src.includes(from)) throw new Error("mutant anchor missing: " + from); src = src.replace(from, to); }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length) + u.search;
      asked.push(key);
      const got = answer(key, u);
      const a = got || { body: { status: "pending" } };
      return route.fulfill({ status: a.status || 200, contentType: "application/json", headers: { "X-Server-Now": String(NOW), ...(a.headers || {}) }, body: JSON.stringify(a.body) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  page._inflight = 0;
  const done = (r) => { if (/\/api\/flows\//.test(r.url())) page._inflight--; };
  page.on("request", (r) => { if (/\/api\/flows\//.test(r.url())) page._inflight++; });
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  await page.addInitScript(() => {
    const real = window.fetch;
    let out = 0;
    window.__out = () => out;
    window.fetch = (...args) => {
      out++;
      return real(...args).then(async (r) => { await r.clone().arrayBuffer(); return r; }).finally(() => { out--; });
    };
  });
  await page.clock.install({ time: new Date(at) });
  await page.goto("https://example.test" + url);
  await settle(page);
}

const busy = async (page) => page._inflight > 0 || (await page.evaluate(() => (window.__out ? window.__out() : 0)).catch(() => 0)) > 0;
const settle = async (page) => {
  await page.waitForTimeout(150);
  for (let i = 0; i < 200 && (await busy(page)); i++) await page.waitForTimeout(50);
  await page.waitForTimeout(150);
};
const until = async (page, holds) => {
  for (let i = 0; i < 400 && !(await holds()); i++) await page.waitForTimeout(50);
  await settle(page);
};
const tick = async (page, ms) => {
  NOW += ms;
  for (let left = ms; left > 0; left -= 5000) {
    await page.clock.runFor(Math.min(left, 5000));
    for (let i = 0; i < 400 && (await busy(page)); i++) await page.waitForTimeout(10);
  }
  await settle(page);
};
const beatOf = (updatedAt, { readAt, staleAt, serverNow = NOW, state = "live", reason = "cadence" }) => ({ body: { serverNow, expected: "2026-09-28", phase: RTH, keys: { "live:strips": { state, reason, klass: "breadth", readAt: iso(readAt), session: "2026-09-29", cadenceS: 900, liveUntil: iso(readAt + 1200000), staleAt: iso(staleAt), source: "actions", updatedAt } } } });
const boardOf = (page) => page.evaluate(() => ({ said: document.getElementById("bdMeta").textContent, rows: [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].map((r) => { const at = (k) => r.querySelector('.lx-tc[data-k="' + k + '"]'); return { t: r.querySelector(".lx-tk").textContent, px: at("px").textContent.trim(), chg: at("chg").textContent.trim(), held: at("px").dataset.held === "1" }; }) }));
const LIT = /; prices live$/;
const pill = (page) => page.evaluate(() => { const b = document.getElementById("fxFresh"); return b ? { state: b.dataset.state, label: b.dataset.label } : null; });

const browser = revealBelow(await chromium.launch());
try {
  {
    const TICKERS = ["NVDA", "AMD", "MSFT", "AAPL"];
    const board = {
      side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
      rows: TICKERS.map((t, i) => ({ t, r: i + 1, s: 90 - i * 7, cnv: 80 - i * 3, px: 100 + i, chg: 0.01 * (i + 1), purity: 0.02, sector: "Technology",
        gRegime: "long", gFlipDist: -0.1, netPrem: 1e7 - i * 1e5, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 + i })),
    };
    const strips = (readAt, verdict, staleAt) => ({
      headers: fresh("breadth", verdict, verdict === "stale" ? "behind" : "cadence", readAt, staleAt),
      body: { v: 1, key: "live:strips", status: "ok", session: "2026-09-29", fields: ["px", "chg"],
        rows: Object.fromEntries(TICKERS.map((t, i) => [t, [200 + i, 0.05 * (i + 1)]])),
        fresh: { readAt: iso(readAt), session: "2026-09-29", cadenceS: 900, source: "actions", writer: "flows-live" } },
    });
    const state = { strips: null, beat: null };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    state.strips = strips(TUE_1330 - 60000, "live", TUE_1330 - 60000 + 2700000);
    state.beat = () => beatOf(1, { readAt: TUE_1330 - 60000, staleAt: TUE_1330 - 60000 + 2700000 });
    await mount(page, {
      html: PAGES.designShell(PAGES.sidePage({ username: "test", side: "long" }), true), url: "/flows/long/",
      answer: (key) => (key.startsWith("board?side=long") ? { body: board } : key.startsWith("lk?k=strips") ? state.strips : key.startsWith("now") ? state.beat() : null),
    });
    const reads = () => page._asked.filter((k) => k.startsWith("lk?k=strips")).length;
    let now = await boardOf(page);
    eq(now.rows.length, 4, "the board draws its four rows");
    ok(LIT.test(now.said) && now.rows[0].px === "200.00" && now.rows[0].chg === "+5.00%" && now.rows.every((q) => !q.held), `A LIVE READ INSIDE ITS WINDOW paints the intraday price and its own move, and the head says the prices are live (${now.said}, ${JSON.stringify(now.rows[0])})`);
    ok(["live", "fresh"].includes((await pill(page)).state), `and the pill is not stale (${JSON.stringify(await pill(page))})`);
    const before = reads();

    state.strips = strips(TUE_1330 - 60000, "stale", TUE_1330 - 60000 + 2700000);
    state.beat = () => beatOf(2, { readAt: TUE_1330 - 60000, staleAt: TUE_1330 - 60000 + 2700000, state: "stale", reason: "behind" });
    await tick(page, 61000);
    await until(page, async () => reads() > before && !LIT.test((await boardOf(page)).said));
    ok(reads() === before + 1, "a newer stamp on the heartbeat is read once");
    now = await boardOf(page);
    ok(!LIT.test(now.said) && now.rows[0].px === "100.00" && now.rows[1].px === "101.00" && now.rows[0].chg === "+1.00%",
      `THE SERVER SAYS STALE: every price and move is the board's own again, and the head no longer calls them live (${now.said}, ${JSON.stringify(now.rows.slice(0, 2))})`);
    const lapsed = await pill(page);
    eq(lapsed.state, "stale", "and the pill turns stale");
    eq(lapsed.label, "Stale", "under its own word, not the board's session date (the board's session is current; a source is not)");

    state.strips = strips(TUE_1330 + 120000, "live", TUE_1330 + 120000 + 2700000);
    state.beat = () => beatOf(3, { readAt: TUE_1330 + 120000, staleAt: TUE_1330 + 120000 + 2700000 });
    await tick(page, 61000);
    await until(page, async () => LIT.test((await boardOf(page)).said));
    now = await boardOf(page);
    ok(LIT.test(now.said) && now.rows[0].px === "200.00", "A RECOVERED LOOP brings the prices back within one minute");
    ok(["live", "fresh"].includes((await pill(page)).state), "and the pill with them");
    eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
    await page.close();
  }

  {
    const TICKERS = ["NVDA", "AMD"];
    const board = {
      side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
      rows: TICKERS.map((t, i) => ({ t, r: i + 1, s: 90 - i * 7, cnv: 80, px: 100 + i, chg: 0.01, purity: 0.02, sector: "Technology",
        gRegime: "long", gFlipDist: -0.1, netPrem: 1e7, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 })),
    };
    const readAt = TUE_1330 - 60000;
    const stripsBody = { v: 1, key: "live:strips", status: "ok", session: "2026-09-29", fields: ["px", "chg"], rows: { NVDA: [200, 0.05], AMD: [201, 0.06] },
      fresh: { readAt: iso(readAt), session: "2026-09-29", cadenceS: 900, source: "actions", writer: "flows-live" } };
    const staleAt = readAt + 1200000;
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, {
      html: PAGES.designShell(PAGES.sidePage({ username: "test", side: "long" }), true), url: "/flows/long/",
      answer: (key) => (key.startsWith("board?side=long") ? { body: board }
        : key.startsWith("lk?k=strips") ? { headers: fresh("breadth", "fresh", "cadence", readAt, staleAt), body: stripsBody }
          : key.startsWith("now") ? beatOf(1, { readAt, staleAt, state: NOW < staleAt ? "fresh" : "stale" }) : null),
    });
    const lit = async () => { const b = await boardOf(page); return [LIT.test(b.said), ...b.rows.map((q) => q.px)].join(); };
    eq(await lit(), "true,200.00,201.00", "a read that goes stale at 13:49 ET is live at 13:30");
    const polls = () => page._asked.filter((k) => k.startsWith("lk?k=strips")).length;
    const before = polls();
    await tick(page, 18 * 60000);
    eq([polls() - before, await lit()].join(), "0,true,200.00,201.00", "while the heartbeat brings no newer stamp the read is not asked again, and its prices hold until its window closes");
    await tick(page, 70000);
    eq([polls() - before, await lit()].join(), "0,false,100.00,101.00", "AT THE STALE LINE (13:49) the prices are the board's own again on the clock alone, with no answer to wait for, so a live price never outlives its own window");
    eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
    await page.close();
  }

  {
    const TICKERS = ["NVDA", "AMD"];
    const board = {
      side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
      rows: TICKERS.map((t, i) => ({ t, r: i + 1, s: 90 - i * 7, cnv: 80, px: 100 + i, chg: 0.01, purity: 0.02, sector: "Technology",
        gRegime: "long", gFlipDist: -0.1, netPrem: 1e7, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 })),
    };
    const serverAt = TUE_1330;
    const readAt = serverAt - 60000;
    const ahead = 50 * 60000;
    const stripsBody = { v: 1, key: "live:strips", status: "ok", session: "2026-09-29", fields: ["px", "chg"], rows: { NVDA: [200, 0.05], AMD: [201, 0.06] },
      fresh: { readAt: iso(readAt), session: "2026-09-29", cadenceS: 900, source: "actions", writer: "flows-live" } };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, {
      html: PAGES.designShell(PAGES.sidePage({ username: "test", side: "long" }), true), url: "/flows/long/", at: serverAt + ahead,
      answer: (key) => (key.startsWith("board?side=long") ? { body: board }
        : key.startsWith("lk?k=strips") ? { headers: { ...fresh("breadth", "live", "cadence", readAt, readAt + 2700000), "X-Server-Now": String(NOW - ahead) }, body: stripsBody }
          : key.startsWith("now") ? beatOf(1, { readAt, staleAt: readAt + 2700000, serverNow: NOW - ahead }) : null),
    });
    const lit = async () => { const b = await boardOf(page); return [LIT.test(b.said), ...b.rows.map((q) => q.px)].join(); };
    eq(await lit(), "true,200.00,201.00",
      "A BROWSER CLOCK 50 MINUTES AHEAD OF THE SERVER: a read the server calls live for another 44 minutes keeps its prices (a page that compared its own clock with the server's stale line would drop them at once)");
    await tick(page, 15 * 60000);
    eq(await lit(), "true,200.00,201.00", "and still keeps them a quarter of an hour on, the server's clock deciding how much of the window is left");
    await tick(page, 30 * 60000);
    await until(page, async () => (await lit()).startsWith("false"));
    eq(await lit(), "false,100.00,101.00", "until the window closes on the server's clock");
    eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
    await page.close();
  }

  {
    const stamp = () => ({ readAt: iso(NOW - 60000), session: "2026-09-29", cadenceS: 900, liveUntil: iso(NOW + 1140000), staleAt: iso(NOW + 2640000), source: "actions", updatedAt: 1 });
    const nightly = { state: "fresh", reason: "session", klass: "nightly", readAt: iso(TUE_1330 - 7 * 3600000), session: "2026-09-28", cadenceS: 0,
      staleAt: iso(TUE_1330 + 20 * 3600000), source: "nightly", updatedAt: 1 };
    const beat = () => ({ body: { serverNow: NOW, expected: "2026-09-28", phase: RTH, keys: {
      "live:market": { state: "live", reason: "cadence", klass: "market", ...stamp() }, "live:breadth": { state: "live", reason: "cadence", klass: "breadth", ...stamp() },
      "live:strips": { state: "live", reason: "cadence", klass: "breadth", ...stamp() }, "live:focus": { state: "live", reason: "cadence", klass: "market", ...stamp() },
      "live:news": { state: "live", reason: "cadence", klass: "breadth", ...stamp() }, pulse: nightly, focus: nightly } } });
    const alertsAt = TUE_1330 - 60000;
    const alerts = { headers: { ...fresh("breadth", "live", "cadence", alertsAt, alertsAt + 2700000), "X-Live-Overlay": "live:alerts" },
      body: { status: "ok", sessionDate: "2026-09-29", generatedAt: iso(alertsAt), rows: [] } };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, {
      html: PAGES.overviewPage({ username: "test" }), url: "/flows/",
      answer: (key) => (key.startsWith("now") ? beat() : key.startsWith("flowalerts") ? alerts : null),
    });
    ok(page._asked.some((k) => k.startsWith("flowalerts")), "the home page reads the flow alerts, served from the live overlay");
    ok(["live", "fresh"].includes((await pill(page)).state), `and opens on a current pill (${JSON.stringify(await pill(page))})`);
    for (const min of [10, 20, 30, 40, 50, 60]) {
      await tick(page, 10 * 60000);
      const now = await pill(page);
      ok(now.state !== "stale", `AN HOUR INTO THE SESSION on a healthy live layer the pill is not stale at +${min} minutes, though the alerts were read once at load and their 45 minute window has passed (${JSON.stringify(now)})`);
    }
    ok(page._asked.filter((k) => k.startsWith("flowalerts")).length === 1, "with the alerts region fetched once, as the page has always done");
    eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
    await page.close();
  }

  {
    const newsRows = (n, from) => Array.from({ length: n }, (_, i) => ({ headline: "wire headline " + i, source: "wire", createdAt: iso(from - i * 180000), createdAtMs: from - i * 180000,
      major: false, sentiment: "neutral", tickers: ["SPY"], tags: [] }));
    const readAt = TUE_1330 - 120000;
    const live = (at, extra = {}) => ({
      headers: fresh("breadth", "live", "cadence", at, at + 2700000),
      body: { v: 1, key: "live:news", status: "ok", generatedAt: iso(at), sessionDate: "2026-09-29", readAt: iso(at), readDay: "2026-09-29", refreshed: "intraday",
        cadenceMinutes: 15, live: { key: "live:news", session: "2026-09-29" }, rows: newsRows(5, at - 60000), requested: 100, returned: 100, kept: 5, cap: 60, capped: false, shed: 0,
        atVendorLimit: true, unusable: 0, undatedKept: 0, undatedSeen: 0, newest: iso(at - 60000), oldest: iso(at - 60000 - 720000), ordered: true, reason: null, ...extra },
    });
    const nightly = {
      headers: fresh("nightly", "fresh", "session", TUE_1330 - 7 * 3600000, TUE_1330 + 20 * 3600000, "2026-09-28", 0),
      body: { v: 1, generatedAt: iso(TUE_1330 - 7 * 3600000), sessionDate: "2026-09-28", readAt: iso(TUE_1330 - 7 * 3600000), refreshed: "nightly",
        cadence: "once each weekday after the close", staleBy: "the next weekday's close", rows: newsRows(5, TUE_1330 - 7 * 3600000), requested: 100, returned: 100, kept: 5,
        cap: 60, capped: false, shed: 0, atVendorLimit: true, unusable: 0, undatedKept: 0, undatedSeen: 0, status: "ok", reason: null },
    };
    const st = { news: live(readAt), regime: null, upd: 1 };
    const beat = () => ({ body: { serverNow: Date.now(), expected: "2026-09-28", phase: RTH, keys: {
      "live:news": { state: "live", reason: "cadence", klass: "breadth", readAt: iso(readAt), session: "2026-09-29", cadenceS: 900, liveUntil: iso(readAt + 1200000), staleAt: iso(readAt + 2700000), source: "actions", updatedAt: st.upd },
    } } });
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, {
      html: PAGES.overviewPage({ username: "test" }), url: "/flows/#view=calendar",
      answer: (key) => (key.startsWith("news") ? st.news : key.startsWith("regime") ? st.regime : key.startsWith("now") ? { ...beat(), body: { ...beat().body, serverNow: readAt + 120000 } } : null),
    });
    await page.waitForSelector("#ccNews .hm-news-open", { timeout: 15000 });
    await page.click("#ccNews .hm-news-open");
    await page.waitForSelector("#fxPopB .cc-nw-note");
    const said = await page.evaluate(() => ({ note: document.querySelector("#fxPopB .cc-nw-note").textContent, sub: (document.getElementById("ccNewsSub").getAttribute("aria-label") || "") + " | " + document.getElementById("ccNewsSub").textContent,
      pop: document.getElementById("fxPopB").innerText }));
    ok(/Fetched at .*, 2 min ago\./.test(said.note), `the live headlines say when they were fetched (${said.note.slice(0, 80)})`);
    ok(/re-read every 15 minutes while the market is open/.test(said.note), "and say they are re-read every 15 minutes while the market is open");
    ok(!/once-a-day/.test(said.note) && !/never a live feed/.test(said.note) && !/once each weekday/.test(said.note),
      "THE 'ONCE-A-DAY READ AND NEVER A LIVE TAPE' SENTENCE IS GONE for a feed that is re-read intraday (it was printed under headlines fetched minutes ago)");
    ok(/Intraday snapshot/.test(said.pop), `the coverage line calls it an intraday snapshot, not 'cadence not specified' (${said.pop.slice(-160).replace(/\s+/g, " ")})`);
    await page.keyboard.press("Escape");

    const news0 = page._asked.filter((k) => /^news/.test(k)).length;
    const nowQ = page._asked.filter((k) => /^now\?/.test(k));
    ok(nowQ.length >= 1 && /k=[^&]*\bnews\b/.test(decodeURIComponent(nowQ[0])), `THE HEARTBEAT WATCHES THE NEWS KEY (${decodeURIComponent(nowQ[0] || "")})`);
    st.upd = 2;
    st.news = live(TUE_1330 + 600000, { rows: newsRows(5, TUE_1330 + 540000).map((r) => ({ ...r, headline: "second read " + r.headline })) });
    await tick(page, 31000);
    await tick(page, 1000);
    await until(page, () => page.evaluate(() => /second read/.test(document.querySelector("#ccNews .hm-news-open .hm-news-h").textContent)));
    ok(page._asked.filter((k) => /^news/.test(k)).length > news0, "when the key's update stamp moves the card re-reads /api/flows/news");
    const repainted = await page.evaluate(() => document.querySelector("#ccNews .hm-news-open .hm-news-h").textContent);
    ok(/second read/.test(repainted), `and repaints the card with the newer headlines (${repainted})`);

    st.regime = { headers: fresh("nightly", "stale", "behind", TUE_1330 - 6 * 86400000, TUE_1330, "2026-09-22", 0), body: { status: "ok", sessionDate: "2026-09-22", generatedAt: iso(TUE_1330 - 6 * 86400000) } };
    await page.reload();
    await settle(page);
    const stale = await pill(page);
    eq(stale.state, "stale", "A NIGHTLY REGION THE SERVER CALLS STALE turns the home page's pill stale (it read Live: only the boards and the tide were ever compared)");
    st.regime = { headers: fresh("nightly", "fresh", "session", TUE_1330 - 7 * 3600000, TUE_1330 + 20 * 3600000, "2026-09-28", 0), body: { status: "ok", sessionDate: "2026-09-28", generatedAt: iso(TUE_1330 - 7 * 3600000) } };
    await page.reload();
    await settle(page);
    ok((await pill(page)).state !== "stale", "while the same region current leaves it alone");
    eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
    await page.close();
  }
  {
    const board = {
      side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
      rows: ["NVDA", "AMD"].map((t, i) => ({ t, r: i + 1, s: 90 - i * 7, cnv: 80, px: 100 + i, chg: 0.01, purity: 0.02, sector: "Technology",
        gRegime: "long", gFlipDist: -0.1, netPrem: 1e7, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 })),
    };
    const answer = (key) => (key.startsWith("board?side=long") ? { body: board } : null);
    const html = PAGES.overviewPage({ username: "test" });
    const beat = () => ({ body: { serverNow: NOW, expected: "2026-09-28", phase: RTH, keys: {} } });
    const open = async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.addInitScript(() => { try { sessionStorage.setItem("flows:rt:off", "404:9000000000000000"); } catch {} });
      await mount(page, { html, url: "/flows/", answer: (key) => (key.startsWith("now") ? beat() : null) });
      await page.evaluate(() => window.FlowsUI.freshness({ sessionDate: "2026-09-28", source: "pill-test" }));
      await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000));
      await page.clock.runFor(1000);
      return { page, errors };
    };
    const put = (page, o) => page.evaluate((o) => {
      const U = window.FlowsUI, t = Date.now(), at = t - (o.ago || 0) * 1000, iso = (ms) => new Date(ms).toISOString();
      const state = o.state || "live";
      const ff = U.freshFrom({ state, reason: o.reason || "cadence", klass: o.klass || "rt", readAt: iso(at), source: "hub", cadenceS: 5, session: "2026-09-29",
        liveUntil: state === "live" ? iso(at + (o.liveS || 15) * 1000) : null, staleAt: iso(at + (o.staleS || 60) * 1000) }, { serverNow: t });
      const x = { ff, source: o.source, role: o.role };
      if (o.price) x.readAt = iso(at);
      U.freshness(x);
    }, o);
    const look = (page) => page.evaluate(() => {
      const b = document.getElementById("fxFresh"), d = window.FlowsUI.freshness.details();
      return { state: b.dataset.state, label: b.dataset.label, aria: b.getAttribute("aria-label"), lead: d.lead, now: window.FlowsUI.freshness.state() };
    });

    {
      const { page, errors } = await open();
      await put(page, { source: "rt:px", role: "primary", price: true });
      let p = await look(page);
      eq(p.state, "live", `A PX FRAME AT t IS LIVE AT t (${JSON.stringify(p)})`);
      eq(p.label, "Live", "and says so");
      ok(/Live/.test(p.aria), `and the accessible name carries the same word (${p.aria})`);
      await page.clock.runFor(10000);
      p = await look(page);
      eq(p.state, "live", "STILL LIVE AT t + 10 s, inside the rail class's 15 s window");
      await page.clock.runFor(6000);
      p = await look(page);
      eq(p.state, "fresh", `FRESH AT t + 16 s with no new frame and no call from the page: the pill repaints itself when the window closes (today's code stays Live to t + 180 s) (${JSON.stringify(p)})`);
      ok(/^Fresh \u00b7 1[56] s$/.test(p.label), `and the label is Fresh with the age of the last price read (${p.label})`);
      ok(/Fresh/.test(p.aria) && !/Live/.test(p.aria), `the accessible name says Fresh and not Live (${p.aria})`);
      ok(/Not live: Streamed prices last read 1[56] s ago \(live within 15 s\)/.test(p.lead), `the details name the source that lags, with its window (${p.lead.slice(0, 160)})`);
      await page.clock.runFor(150000);
      eq((await look(page)).state, "stale", "and the same entry, left alone past its stale line, turns the pill Stale (primary and stale)");
      await put(page, { source: "rt:px", role: "primary", price: true });
      eq((await look(page)).state, "live", "a new frame brings Live back at once");
      eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
      await page.close();
    }

    {
      const { page, errors } = await open();
      await page.evaluate(() => window.FlowsUI.freshness({ readAt: new Date(Date.now() - 18 * 3600000).toISOString(), source: "flowalerts" }));
      let p = await look(page);
      ok(p.state !== "live" && !/^Fresh/.test(p.label) && !/18 h/.test(p.label), `A READ 18 HOURS OLD DURING THE OPEN SESSION IS NEVER LABELLED FRESH WITH ITS AGE: the pill names the session instead (${JSON.stringify(p)})`);
      eq(p.label, "Sep 28", "it names the session the page's readings are from");
      ok(!/18 h ago|read 18 h/.test(p.lead), `and the details do not call that read the newest price (${p.lead.slice(0, 160)})`);
      await page.evaluate(() => window.FlowsUI.freshness({ readAt: new Date(Date.now() - 10 * 60000).toISOString(), source: "flowalerts" }));
      p = await look(page);
      ok(/^Fresh · 10 min$/.test(p.label), `while a read ten minutes old still says Fresh with its age (${p.label})`);
      eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
      await page.close();
    }

    {
      const { page, errors } = await open();
      await put(page, { source: "rt:fl", role: "primary", state: "fresh", klass: "rtSlow", staleS: 60 });
      eq((await look(page)).state, "fresh", "A PAGE WHOSE ONLY PRIMARY IS FRESH (an event stream, no price) shows Fresh");
      await page.clock.runFor(30000);
      eq((await look(page)).state, "fresh", "and still Fresh inside the stale window");
      await page.clock.runFor(35000);
      eq((await look(page)).state, "stale", "AND TURNS STALE AT THE ENTRY'S STALE LINE with no frame, heartbeat or registration: the pill demotes itself from fresh as it does from live");
      eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
      await page.close();
    }

    {
      const { page, errors } = await open();
      await put(page, { source: "live:strips", klass: "breadth", liveS: 1200, staleS: 2700, ago: 41, role: null });
      const seen = [];
      for (let i = 0; i < 4; i++) { seen.push(await look(page)); await page.clock.runFor(5000); }
      ok(seen.every((p) => p.state !== "live" && p.now !== "live"), `A HEARTBEAT-ONLY PAGE NEVER SHOWS LIVE, though the server calls its breadth key live for another 20 minutes (${seen.map((p) => p.state).join(",")})`);
      ok(/^Fresh \u00b7 4\d s$/.test(seen[0].label), `it says Fresh with the age of the newest price read (${seen[0].label})`);
      ok(/Fresh/.test(seen[0].aria), `under the same word for a screen reader (${seen[0].aria})`);
      const later = await look(page);
      ok(/^Fresh \u00b7 (5\d|1\d{2}|[6-9]\d) s$|^Fresh \u00b7 1 min$/.test(later.label), `and the age moves on as the page sits (${seen[0].label} then ${later.label})`);
      ok(/Nothing on this page is a live stream/.test(later.lead), "the details say why it does not claim Live");
      eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
      await page.close();
    }

    {
      const { page, errors } = await open();
      await put(page, { source: "rt:px", role: "primary", price: true });
      await put(page, { source: "rt:fl", role: "primary", state: "fresh", klass: "rtSlow", staleS: 120 });
      let p = await look(page);
      eq(p.state, "fresh", `WHERE BOTH ARE PRIMARY, rt:fl at fresh beside rt:px live is Fresh (${p.state})`);
      await put(page, { source: "rt:fl", role: "secondary", state: "fresh", klass: "rtSlow", staleS: 120, ago: 40 });
      p = await look(page);
      eq(p.state, "live", `WHERE fl IS SECONDARY the same pair is Live (${p.state})`);
      ok(/Not live: Streamed flow alerts last read 40 s ago \(live within 30 s\)/.test(p.lead), `and the details list the secondary entry that is not live (${p.lead.slice(0, 200)})`);
      await put(page, { source: "rt:fl", role: "secondary", state: "stale", klass: "rtSlow" });
      p = await look(page);
      eq(p.state, "fresh", `A STALE SECONDARY ENTRY GIVES FRESH, not Live and not Stale (${p.state})`);
      await put(page, { source: "rt:fl", state: "stale", klass: "rtSlow" });
      eq((await look(page)).state, "stale", "while the same entry with no role at all (a payload the page reads) keeps the worst-case rule and turns the pill Stale");
      eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
      await page.close();
    }
  }
  {
    const board = {
      side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
      rows: ["NVDA", "AMD"].map((t, i) => ({ t, r: i + 1, s: 90 - i * 7, cnv: 80, px: 100 + i, chg: 0.01, purity: 0.02, sector: "Technology",
        gRegime: "long", gFlipDist: -0.1, netPrem: 1e7, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 })),
    };
    const answer = (key) => (key.startsWith("board?side=long") ? { body: board } : null);
    const html = PAGES.designShell(PAGES.sidePage({ username: "test", side: "long" }), true);
    const noPopover = () => {
      for (const k of ["popover", "showPopover", "hidePopover", "togglePopover"]) delete HTMLElement.prototype[k];
      const m = Element.prototype.matches;
      Element.prototype.matches = function (sel) {
        if (/:popover-open/.test(sel)) throw new DOMException("'" + sel + "' is not a valid selector.", "SyntaxError");
        return m.call(this, sel);
      };
    };
    const disclose = (page) => page.evaluate(() => {
      const U = window.FlowsUI;
      document.querySelector("#bdHero .ui-mod-h").append(U.infoButton("the score", { title: "The score", lead: "Five families on one scale." }), U.infoButton("the band", { title: "The band", lead: "A score inside it leans neither way." }));
    });
    const tapAll = async (page) => {
      await disclose(page);
      await page.click("#fxFresh");
      const infos = await page.$$("#flowsMain [data-info]");
      for (const b of infos.slice(0, 6)) { await b.scrollIntoViewIfNeeded(); await b.click(); }
      await page.mouse.click(5, 400);
      await page.keyboard.press("Escape");
      return infos.length;
    };
    const look = (page) => page.evaluate(() => {
      const o = document.getElementById("fxOld"), r = o && o.getBoundingClientRect();
      const l = o && o.querySelector(".fx-fresh-l"), lr = l && l.getBoundingClientRect();
      return {
        old: o ? { text: o.textContent, shown: o.innerText, title: o.title, w: r.width, right: r.right, tag: o.tagName, labelW: lr.width, labelRight: lr.right } : null,
        pop: !!document.getElementById("fxPop"),
        expanded: [...document.querySelectorAll('[aria-expanded="true"][data-info], #fxFresh[aria-expanded="true"]')].length,
        over: document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth,
        vw: innerWidth,
      };
    });

    for (const width of [1280, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.addInitScript(noPopover);
      await mount(page, { html, url: "/flows/long/", answer });
      ok(await page.evaluate(() => !("popover" in HTMLElement.prototype) && typeof HTMLElement.prototype.showPopover === "undefined"), "the emulated browser has no Popover API");
      const n = await tapAll(page);
      ok(n >= 2, `the kernel's own disclosures stand on the page to be tapped (${n})`);
      const seen = await look(page);
      eq(errors.length, 0, `A BROWSER WITHOUT THE POPOVER API: tapping the freshness pill and ${Math.min(n, 6)} disclosures, a tap outside and Escape throw nothing at ${width} px (${errors.join("; ")})`);
      ok(seen.old && seen.old.w > 0 && seen.old.labelW > 0 && /Old browser/.test(seen.old.shown), `THE BAR SAYS SO: the old-browser banner is shown with its label at ${width} px (${JSON.stringify(seen.old)})`);
      ok(seen.old.labelRight <= seen.vw, `and the label sits inside the viewport at ${width} px (right edge ${seen.old.labelRight})`);
      ok(/older than Flows supports/.test(seen.old.title) && /older than Flows supports/.test(seen.old.text), "and carries the sentence, visible to a pointer as its title and to a screen reader as text");
      eq(seen.old.tag, "SPAN", "the banner is not a control: there is nothing behind it to open");
      if (width === 1280) {
        const paint = () => page.evaluate(() => { const s = getComputedStyle(document.getElementById("fxOld")); return [s.color, s.backgroundColor, s.cursor].join(" "); });
        const rest = await paint();
        await page.hover("#fxOld");
        eq(await paint(), rest, "and a pointer over it changes neither its colour, its background nor its cursor");
      }
      ok(seen.old.right <= seen.vw, `the banner sits inside the viewport at ${width} px (right edge ${seen.old.right})`);
      eq(seen.over, 0, `and the page does not scroll sideways at ${width} px`);
      eq(seen.pop, false, "no popover element is made where it cannot be shown");
      eq(seen.expanded, 0, "and no trigger is left claiming it is expanded");
      await page.close();
    }

    const gated = (key) => (key.startsWith("board?side=long") ? { status: 401, body: { error: { code: "unauthorized", message: "Authentication required" } } } : null);
    const edges = (page) => page.evaluate(() => {
      const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, w: r.width }; };
      const g = document.getElementById("fxGate"), o = document.getElementById("fxOld");
      return {
        vw: innerWidth, gate: box(g), gateLabel: box(g && g.querySelector(".fx-fresh-l")), gateText: g ? g.innerText : null,
        old: box(o), oldLabel: box(o && o.querySelector(".fx-fresh-l")), gated: document.getElementById("fxBar").classList.contains("is-gated"),
      };
    });
    for (const popover of [false, true]) {
      for (const width of [320, 375, 390]) {
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        if (!popover) await page.addInitScript(noPopover);
        await page.addInitScript((t) => { try { sessionStorage.setItem("flows:gate", String(t)); } catch {} }, TUE_1330);
        await mount(page, { html, url: "/flows/long/", answer: gated });
        const e = await edges(page);
        const who = popover ? "WITH the Popover API" : "WITHOUT the Popover API";
        ok(e.gate && e.gate.w > 0, `SIGNED OUT ${who} at ${width} px: the sign-in gate is shown (${JSON.stringify(e)})`);
        ok(/sign in/.test(e.gateText) && e.gateLabel.w > 0, `and it reads "sign in" at ${width} px (${JSON.stringify(e.gateText)})`);
        ok(e.gate.right <= e.vw && e.gateLabel.right <= e.vw, `and the whole gate, its link included, sits inside the viewport at ${width} px (right edge ${e.gate.right} of ${e.vw})`);
        eq(e.gated, true, "the bar knows a gate is shown");
        if (popover) eq(e.old, null, "and no old-browser banner competes with it");
        else {
          ok(e.old.w > 0 && e.old.right <= e.gate.left, `the old-browser glyph stays beside the gate, not under it (${JSON.stringify(e.old)})`);
          eq(e.oldLabel.w, 0, `and gives the gate its label's room at ${width} px`);
        }
        eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
        await page.close();
      }
    }

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, { html, url: "/flows/long/", answer });
    eq(await page.evaluate(() => !!document.getElementById("fxOld")), false, "A BROWSER WITH THE POPOVER API shows no old-browser banner");
    await disclose(page);
    const b = await page.$("#flowsMain [data-info]");
    await b.click();
    ok(await page.evaluate(() => document.getElementById("fxPop").matches(":popover-open")), "and a tapped disclosure still opens its popover");
    await page.keyboard.press("Escape");
    eq(await page.evaluate(() => document.getElementById("fxPop").matches(":popover-open")), false, "which Escape still closes");
    eq(errors.length, 0, `nothing threw (${errors.join("; ")})`);
    await page.close();
  }
  {
    const board = {
      side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
      rows: ["NVDA", "AMD", "MSFT"].map((t, i) => ({ t, r: i + 1, s: 90 - i * 7, cnv: 80, px: 100 + i, chg: 0.01, purity: 0.02, sector: "Technology",
        gRegime: "long", gFlipDist: -0.1, netPrem: 1e7, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 })),
    };
    const answer = (key) => (key.startsWith("board?side=long") ? { body: board } : null);
    const html = PAGES.designShell(PAGES.sidePage({ username: "test", side: "long" }), true);
    const lostFrom = (before, after) => before.all.filter((k) => !after.all.includes(k));
    const state = (page) => page.evaluate(() => {
      const bar = document.getElementById("fxPal"), pop = document.getElementById("fxPop"), a = document.activeElement;
      const sel = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]';
      const all = [...document.querySelectorAll(sel)].filter((el) => !bar.contains(el) && !el.closest("[inert]") && !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
      return {
        open: bar.open, modal: bar.open && bar.matches(":modal"), pop: Boolean(pop && pop.matches(":popover-open")), focusIn: Boolean(a) && bar.contains(a),
        focus: a && a !== document.body ? a.id || a.getAttribute("href") || a.tagName : null,
        all: all.map((el) => el.id || el.getAttribute("href") || el.tagName + "." + el.className + "." + (el.textContent || "").trim().slice(0, 20)),
      };
    });

    for (const [width, height, key] of [[390, 844, "?"], [1280, 900, "/"]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [], at = `THE ONE BAR AT ${width} PX`;
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, { html, url: "/flows/long/", answer });
      const before = await state(page);
      ok(before.all.length >= 10 && !before.open, `${at}: closed, the page offers ${before.all.length} tabbable elements, so the count below is measuring something`);
      const opener = await page.evaluate(() => {
        for (const a of document.querySelectorAll("#flowsMain a[href], #flowsMain button")) {
          if (/\d/.test(a.textContent) || a.closest("tr, li, [role=row]")) continue;
          a.focus();
          if (a === document.activeElement) return a.id || (a.id = "barOpener");
        }
        return null;
      });
      ok(opener, `${at}: a control in the page holds the focus before the bar opens`);
      await page.keyboard.press(key);
      await page.waitForSelector('#fxPalL [role="option"]', { timeout: 15000 });
      const open = await state(page);
      ok(open.open && open.modal && open.focus === "fxPalQ", `${at}: "${key}" opens it as a modal dialog with the focus in its field (${JSON.stringify({ ...open, all: open.all.length })})`);
      const walk = [];
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press("Tab");
        walk.push(await page.evaluate(() => { const a = document.activeElement; return !a || a === document.body || a === document.documentElement ? "none" : document.getElementById("fxPal").contains(a) ? "bar" : a.id || a.tagName; }));
      }
      ok(walk.every((w) => w === "bar" || w === "none") && walk.filter((w) => w === "bar").length >= 8, `${at}: twenty presses of Tab never reach the page behind it (${walk.join(" ")})`);

      await page.focus("#fxPalQ");
      await page.evaluate(() => window.FlowsUI.openInfo(document.getElementById("fxPalX"), { title: "A note", lead: "Opened from inside the bar." }));
      ok((await state(page)).pop, `${at}: an explanation opened from inside the bar is open`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      const afterPop = await state(page);
      ok(!afterPop.pop && afterPop.open, `${at}: ESCAPE CLOSES THE EXPLANATION FIRST and leaves the bar open (${JSON.stringify({ ...afterPop, all: 0 })})`);

      await page.focus("#fxPalQ");
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.getElementById("fxPal").open, null, { timeout: 5000 });
      const shut = await state(page), lost = lostFrom(before, shut);
      eq(lost.length, 0, `${at}: a second Escape closes it and every element that was tabbable is tabbable again (lost ${JSON.stringify(lost)})`);
      eq(shut.focus, opener, `${at}: with the focus back on the control that held it`);
      await page.keyboard.press(key);
      await page.waitForFunction(() => document.getElementById("fxPal").open && document.activeElement.id === "fxPalQ", null, { timeout: 5000 });
      await page.click("#fxPalX");
      const closed = await state(page);
      ok(!closed.open && closed.focus === opener && lostFrom(before, closed).length === 0, `${at}: the close button gives the page and the focus back the same way`);
      eq(errors.length, 0, `${at}: nothing threw (${errors.join("; ")})`);
      await page.close();
    }
  }
  {
    const TICKERS = Array.from({ length: 24 }, (_, i) => "SY" + String.fromCharCode(65 + i) + (101 + i));
    const board = {
      side: "long", generatedAt: "2026-09-28T21:30:00.000Z", sessionDate: "2026-09-28", status: "ok", universe: 264, enriched: 60,
      rows: TICKERS.map((t, i) => ({ t, r: i + 1, s: 90 - i, cnv: 80 - i, px: 100 + i, chg: 0.01, purity: 0.02, sector: "Technology",
        gRegime: "long", gFlipDist: -0.1, netPrem: 1e7 - i * 1e5, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20 })),
    };
    const quotes = (readAt, base) => ({
      headers: fresh("breadth", "live", "cadence", readAt, readAt + 2700000),
      body: { v: 1, key: "live:strips", status: "ok", session: "2026-09-29", fields: ["px", "chg"],
        rows: Object.fromEntries(TICKERS.map((t, i) => [t, [base + i, base / 10000]])),
        fresh: { readAt: iso(readAt), session: "2026-09-29", cadenceS: 900, source: "actions", writer: "flows-live" } },
    });
    const html = PAGES.designShell(PAGES.sidePage({ username: "test", side: "long" }), true);
    const LAMPLIT = ".ui-card, .hm-kpi, .ftg-card, .ft-gchart, .ft-rail, .ft-strip";
    const lights = (page) => page.evaluate((all) => [...document.querySelectorAll(all)].filter((e) => e.offsetWidth).map((e) => e.style.getPropertyValue("--lit")), LAMPLIT);
    const price = (page) => page.evaluate(() => document.querySelector('#bdBody .lx-tb .lx-tr .lx-tc[data-k="chg"]')?.textContent.trim() || "");
    const astray = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetWidth).flatMap((el) => {
      const r = el.getBoundingClientRect(), q = Math.hypot(Math.max(0, r.left + scrollX), Math.max(0, r.top + scrollY)) / (0.85 * Math.hypot(innerWidth, innerHeight));
      const want = 0.34 + 0.66 / Math.pow(1 + q * q, 1.5), got = Number(el.style.getPropertyValue("--lit"));
      return Math.abs(want - got) < 0.006 ? [] : [`${got} for ${want.toFixed(3)}`];
    }).join(", "), sel);
    const still = async (patch) => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const errors = [], out = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      let writes = 0;
      const state = { strips: quotes(TUE_1330 - 60000, 200), beat: () => beatOf(1, { readAt: TUE_1330 - 60000, staleAt: TUE_1330 - 60000 + 2700000 }) };
      await mount(page, { html, url: "/flows/long/", patch,
        answer: (key) => (key.startsWith("board?side=long") ? { body: board } : key.startsWith("lk?k=strips") ? state.strips : key.startsWith("now") ? state.beat() : null) });
      const write = async () => {
        const was = await price(page), at = TUE_1330 + 60000 * ++writes;
        state.strips = quotes(at, 200 + 100 * writes);
        state.beat = () => beatOf(1 + writes, { readAt: at, staleAt: at + 2700000 });
        await tick(page, 61000);
        await until(page, async () => (await price(page)) !== was);
        await tick(page, 1000);
        if ((await price(page)) === was) out.push("the prices never changed, so nothing was tried");
      };
      const nudge = async (px) => {
        await page.evaluate((px) => {
          const m = document.getElementById("flowsMain");
          m.dataset.zzPad ??= String(parseFloat(getComputedStyle(m).paddingTop));
          m.style.paddingTop = Number(m.dataset.zzPad) + px + "px";
          document.body.append(document.createElement("i"));
        }, px);
        await tick(page, 1000);
      };
      const add = async (...cards) => {
        await page.evaluate((cards) => { for (const [id, cls, css, into] of cards) { const c = document.createElement("div"); c.id = id; c.className = cls; c.style.cssText = css; document.getElementById(into).append(c); } }, cards);
        await tick(page, 1000);
      };
      const resize = async (size) => {
        await page.setViewportSize(size);
        await page.waitForTimeout(150);
        await tick(page, 1000);
      };
      const litOf = (id) => page.evaluate((id) => document.getElementById(id).style.getPropertyValue("--lit"), id);
      await tick(page, 1000);
      const rest = await lights(page);
      if (rest.length < 2 || rest.some((v) => !v)) out.push(`every card is lit (${rest.join(" ")})`);
      const drop = await page.evaluate(() => { window.scrollTo({ top: 100000, behavior: "instant" }); return window.scrollY; });
      if (drop < 400) out.push(`the phone page scrolls (${drop})`);
      await write();
      const after = await lights(page);
      if (after.join() !== rest.join()) out.push(`new prices after a scroll relight nothing (${rest.join(" ")} became ${after.join(" ")})`);
      await add(["zzKpi", "hm-kpi", "height:40px", "flowsMain"]);
      const reborn = await page.evaluate(async () => {
        const out = [];
        for (const old of [[...document.querySelectorAll("#flowsMain .ui-card")].pop(), document.getElementById("zzKpi")]) {
          const was = Number(getComputedStyle(old, "::before").opacity), born = old.cloneNode(true);
          born.style.removeProperty("--lit");
          delete born.dataset.lit;
          old.replaceWith(born);
          getComputedStyle(born, "::before").getPropertyValue("opacity");
          await null;
          const now = Number(getComputedStyle(born, "::before").opacity);
          if (Math.abs(was - 0.8) < 0.02 || Math.abs(now - was) > 0.005) out.push(`${born.className} ${was.toFixed(3)} then ${now.toFixed(3)}`);
        }
        return out.join(", ");
      });
      if (reborn) out.push(`a rebuilt card keeps its light from its first frame (${reborn})`);
      await tick(page, 1000);
      const base = await lights(page);
      await nudge(20);
      const near = await lights(page);
      if (near.join() !== base.join()) out.push(`a card moved 20 px keeps its light (${base.join(" ")} became ${near.join(" ")})`);
      await nudge(30);
      const thirty = await astray(page, LAMPLIT);
      if (thirty) out.push(`a card moved 30 px is lit for its new place (${thirty})`);
      await nudge(600);
      const far = await astray(page, LAMPLIT);
      if (far) out.push(`a card moved 600 px is lit for its new place (${far})`);
      await add(["zzCard", "ui-card", "height:40px", "flowsMain"], ["zzDark", "ui-card", "display:none", "flowsMain"]);
      if (!(await litOf("zzCard"))) out.push("a new card is lit");
      if (await litOf("zzDark")) out.push("a hidden card is left unlit");
      await page.evaluate(() => { const pin = document.createElement("div"); pin.id = "zzPin"; pin.className = "ui-card"; pin.style.cssText = "position:absolute;left:10px;top:700px;width:100px;height:40px"; document.body.append(pin); });
      await tick(page, 1000);
      const held = await litOf("zzPin");
      await resize({ width: 390, height: 664 });
      if ((await litOf("zzPin")) !== held) out.push(`a shorter window relights nothing (${held} became ${await litOf("zzPin")})`);
      await resize({ width: 844, height: 664 });
      const wide = await astray(page, "#zzPin");
      if (wide) out.push(`a wider window relights the cards (${wide})`);
      if (errors.length) out.push("nothing threw: " + errors.join("; "));
      await page.close();
      return out;
    };
    eq((await still(null)).join(" / "), "", "NEW DATA LEAVES THE LIGHT ON THE CARDS: nothing relights after a scroll and a price write, a rebuilt card never flashes, and a card is relit only when it really moves");
    const JS = "/assets/js/flows-lux.js";
    const planted = async (said, why, from, to) => ok((await still({ [JS]: [[from, to]] })).some((o) => o.includes(why)), said);
    await planted("planted: light read from the screen, not the page, is caught", "relight nothing", "for (let at = el; at; at = at.offsetParent) { x += at.offsetLeft; y += at.offsetTop; }", "{ const r = el.getBoundingClientRect(); x = r.left; y = r.top; }");
    await planted("planted: a card relit for a short nudge is caught", "moved 20 px", "continue;\n      lamped.set", "void 0;\n      lamped.set");
    await planted("planted: a card that waits 590 px to relight is caught", "moved 30 px", "LAMP_HOLD = 24,", "LAMP_HOLD = 590,");
    await planted("planted: a rebuilt card lit only after the pause is caught", "first frame", "lampOn(true); lampSoon();", "lampSoon();");
    await planted("planted: a rebuilt card that fades in from the default is caught", "first frame", 'el.dataset.lamp = "new"; born.push(el);', "born.push(el);");
    await planted("planted: a light that ignores the width is caught", "wider window", "was.R === lampR && ", "");
  }
} finally {
  await browser.close();
}
console.log(`flows-readers-render: ${checks} checks passed`);
