import assert from "node:assert/strict";
import { chromium } from "playwright";
import { signSession } from "../shared/session.js";
import { startWorker, SESSION_SECRET, FLOWS_TEST_USER } from "./worker-server.mjs";
import { toWatchRows } from "../scripts/flows-pipeline.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const TOKEN = "sections-token-aaaaaaaaaaaa";
const server = await startWorker({ extraVars: [`FLOWS_INGEST_TOKEN:${TOKEN}`] });
const url = (p) => server.baseURL + p;

const token = await signSession(
  { sub: FLOWS_TEST_USER, aud: "flows", epoch: "1", exp: Date.now() + 600000 }, SESSION_SECRET);
const auth = { Cookie: "flows_session=" + token };

const put = (key, bodyObj) => fetch(url("/api/flows/ingest?key=" + encodeURIComponent(key)), {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer " + TOKEN },
  body: JSON.stringify(bodyObj),
});

const settled = async (route) => {
  const until = Date.now() + 60000;
  for (;;) {
    try {
      const r = await fetch(url(route), { headers: auth, signal: AbortSignal.timeout(15000) });
      if (r.status < 500 && (r.headers.get("content-type") || "").includes("json")) { await r.json(); return; }
    } catch (e) {
      if (Date.now() > until) throw e;
    }
    if (Date.now() > until) throw new Error("worker never answered " + route + " with JSON");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
};
for (const route of ["/api/flows/board?side=watch", "/api/flows/record", "/api/flows/movers", "/api/flows/sectors"]) await settled(route);

const ROWS = "#bdBody .lx-tb .lx-tr";
const words = (page) => page.evaluate(() => ({ title: document.getElementById("bdHeroT").textContent, status: document.getElementById("bdStatus").textContent, state: document.getElementById("bdBody").dataset.state, none: (document.querySelector("#bdBody > .bd-none") || { textContent: "" }).textContent, heads: document.querySelectorAll("#bdBody .lx-ts").length, tools: document.getElementById("bdTools").children.length }));

const browser = await chromium.launch();
try {

  {
    const watch = await (await fetch(url("/api/flows/board?side=watch"), { headers: auth })).json();
    eq(watch.status, "pending", "an unpublished watch list reports pending, not an error");
    assert.deepEqual(watch.rows, [], "with no rows invented"); checks++;

    const anonRec = await fetch(url("/api/flows/record"), { redirect: "manual" });
    eq(anonRec.status, 401, "the record needs a session like every other flows API");

    const rec = await (await fetch(url("/api/flows/record"), { headers: auth })).json();
    eq(rec.status, "pending", "an unscored record reports pending");
    assert.deepEqual(rec.horizons, [], "with no horizons invented"); checks++;

    for (const route of ["/api/flows/movers", "/api/flows/sectors"]) {
      const anon = await fetch(url(route), { redirect: "manual" });
      eq(anon.status, 401, `${route} is gated like every other flows API`);
      const pending = await (await fetch(url(route), { headers: auth })).json();
      eq(pending.status, "pending", `${route} reports pending before the pipeline has run`);
      assert.deepEqual(pending.rows, [], `and ${route} invents no rows`); checks++;
    }

    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      await context.addCookies([{
        name: "flows_session", value: token, domain: "127.0.0.1", path: "/",
        httpOnly: true, sameSite: "Lax",
      }]);
      const page = await context.newPage();
      for (const route of ["/flows/watch/", "/flows/long/"]) {
        await page.goto(url(route), { waitUntil: "domcontentloaded" });
        await page.waitForSelector('#bdBody[data-state="none"]', { timeout: 15000 });
        const said = await words(page);
        eq(said.title, "The boards publish after the next close.", `${route}: an unwritten store says the boards are still to come, not that a read failed`);
        eq(said.status, said.title, `${route}: and a screen reader hears the same sentence`);
        eq([said.heads, said.tools].join(), "0,0", `${route}: with no headings to sort, no search and no export over a list that is not there`);
      }

      eq(await page.locator('[data-rail-count="watch"]').isHidden(), true,
         "the watch badge stays hidden while the reader keeps no list");
      eq(await page.locator('[data-rail-count="long"]').isHidden(), true, "and so does a board's while nothing is published");
      await context.close();
    }
  }

  {

    for (const key of ["board:long", "board:short", "board:watch", "meta", "record",
                       "movers", "sector:trix",
                       "board:long:2026-08-26", "board:short:2026-08-26", "card:AAPL",
                       "ideas:2026-08-26", "ideas-out:2026-08-26", "ideas:2026-08-26:r1", "ideas-out:2026-08-26:r2"]) {
      const res = await put(key, { ok: true });
      eq(res.status, 200, `the store accepts ${key}`);
    }

    const bad = [
      ["board:sideways", "an invented side"],
      ["board:long:26-08-26", "a two-digit year"],
      ["board:long:2026-8-6", "an unpadded date"],
      ["board:long:2026-08-26extra", "a date with a suffix"],
      ["board:watch:2026-08-26", "a dated watch list, which nothing publishes"],
      ["record:2026-08-26", "a dated record, which nothing publishes"],
      ["", "an empty key"],
      ["../etc", "a traversal-shaped key"],
      ["card:lowercase", "a lowercase ticker the read path would uppercase"],
      ["sector:momentum", "a sector reading nothing publishes"],
      ["sector:trix:2026-08-26", "a dated sector reading, which nothing publishes"],
      ["movers:long", "a sided movers list, which nothing publishes"],
      ["ideas:2026-8-26", "an unpadded ideas date"],
      ["ideas:bad-date", "an ideas key whose date is not a date"],
      ["ideas:2026-08-26:r", "a revision with no number"],
      ["ideas:2026-08-26:r1:r2", "a revision of a revision"],
      ["ideas-out:2026-08-26x", "an outcomes key with a suffix"],
    ];
    for (const [key, why] of bad) {
      const res = await put(key, { ok: true });
      eq(res.status, 400, `the store refuses ${why} (${key})`);
    }
  }

  {
    for (const [route, key] of [["/api/flows/movers", "movers"], ["/api/flows/sectors", "sector:trix"]]) {
      await put(key, { marker: key, rows: [{ t: "AAA" }] });
      const got = await (await fetch(url(route), { headers: auth })).json();
      eq(got.marker, key, `${route} reads ${key} and not some other blob`);
    }

    const m = await (await fetch(url("/api/flows/movers"), { headers: auth })).json();
    const sct = await (await fetch(url("/api/flows/sectors"), { headers: auth })).json();
    ok(m.marker !== sct.marker, "and the two routes serve different payloads");
  }

  {
    const del = (key) => fetch(url("/api/flows/ingest?key=" + encodeURIComponent(key)), {
      method: "DELETE", headers: { Authorization: "Bearer " + TOKEN },
    });

    await put("board:long:2026-01-02", { side: "long", rows: [] });
    const hit = await del("board:long:2026-01-02");
    eq(hit.status, 200, "a dated board can be swept");
    eq((await hit.json()).removed, 1, "and reports what it removed");

    const gone = await (await fetch(url("/api/flows/ingest?key=board:long:2026-01-02"), {
      headers: { Authorization: "Bearer " + TOKEN },
    })).json();
    eq(gone.status, "pending", "and it is actually gone from the store");

    const miss = await del("board:short:2026-01-03");
    eq(miss.status, 404, "a day that was never written answers 404, not an error");
    eq((await miss.json()).removed, 0, "having removed nothing, and saying so");

    await put("scores:2026-01-02", { rows: [{ t: "TEST", s: 0 }] });
    const sHit = await del("scores:2026-01-02");
    eq(sHit.status, 200, "a dated scores pool can be swept");
    eq((await sHit.json()).removed, 1, "and reports what it removed");

    for (const key of ["board:long", "board:short", "board:watch", "record", "meta",
                       "scoretrack", "flowalerts", "pulse", "universe", "focus", "roster",
                       "ideas:2026-08-26", "ideas-out:2026-08-26", "ideas:2026-08-26:r1", "ideas-out:2026-08-26:r2"]) {
      const res = await del(key);
      eq(res.status, 400, `the sweep cannot delete ${key}`);
    }
    for (const key of ["ideas:2026-08-26", "ideas:2026-08-26:r1", "ideas-out:2026-08-26"]) {
      const kept = await (await fetch(url("/api/flows/ingest?key=" + encodeURIComponent(key)), { headers: { Authorization: "Bearer " + TOKEN } })).json();
      ok(kept.status !== "pending", `and ${key} is still stored after the refused delete`);
    }
    const retired = await del("card:AAPL");
    eq(retired.status, 200, "a per-ticker card is the one other thing the nightly token may delete: the run retires " +
      "cards that stopped being rebuilt, and the live token is refused the same DELETE");
    const live = await (await fetch(url("/api/flows/ingest?key=board:long"), {
      headers: { Authorization: "Bearer " + TOKEN },
    })).json();
    ok(live.status !== "pending", "and the live board is still there after trying");

    const noAuth = await fetch(url("/api/flows/ingest?key=board:long:2026-01-02"), { method: "DELETE" });
    eq(noAuth.status, 401, "DELETE needs the same bearer as every other verb here");
  }

  {
    for (const route of ["/flows/watch/"]) {
      const inn = await fetch(url(route), { headers: auth, redirect: "manual" });
      eq(inn.status, 200, `${route} renders for a session`);
      const html = await inn.text();
      ok(html.includes('class="flows-rail"'), `${route} carries the rail`);

      ok(new RegExp('href="' + route + '"[^>]*aria-current="page"').test(html),
         `${route} marks ITSELF current in the rail, not merely something`);

      const anon = await fetch(url(route), { redirect: "manual" });
      eq(anon.status, 200, `${route} answers an anonymous visitor`);
      const anonHtml = await anon.text();
      ok(!anonHtml.includes('class="flows-rail"'),
         `${route} leaks no rail to an anonymous visitor`);

      ok(anonHtml.includes('action="/flows/login"'),
         `${route} offers sign-in at the path asked for`);

      const bare = await fetch(url(route.replace(/\/$/, "")), { redirect: "manual" });
      eq(bare.status, 308, `${route} without its trailing slash redirects`);
    }

    const html = await (await fetch(url("/flows/"), { headers: auth })).text();
    for (const dest of ["/flows/", "/flows/long/", "/flows/short/", "/flows/watch/",
                        "/flows/desk/"]) {
      ok(html.includes(`href="${dest}"`), `the rail links to ${dest}`);
    }
  }

  {
    await put("board:watch", {
      side: "watch", sessionDate: "2026-08-24", deadBand: 20, scored: 60, status: "ok",
      rows: [{ t: "AAA", s: 19, cnv: 40, px: 10 }],
    });
    const got = await (await fetch(url("/api/flows/board?side=watch"), { headers: auth })).json();
    eq(got.rows[0].t, "AAA", "and a published one is served");

    await put("board:long", { side: "long", rows: [{ t: "LONGMARK" }] });
    const canonical = await (await fetch(url("/api/flows/board?side=long"), { headers: auth })).text();
    ok(canonical.includes("LONGMARK"), "the long board is what it was published as");
    for (const raw of ["watchlist", "../record", "WATCH", "long:2026-08-24", ""]) {
      const res = await fetch(url("/api/flows/board?side=" + encodeURIComponent(raw)), { headers: auth });
      eq(res.status, 200, `an unrecognised side (${raw || "empty"}) is answered, not errored`);
      eq(await res.text(), canonical,
         `and serves exactly the long board rather than reaching for ${raw || "empty"}`);
    }

    await put("board:long:2026-08-24", { side: "long", rows: [{ t: "ZZZ", s: 80 }] });
    const dated = await (await fetch(
      url("/api/flows/board?side=" + encodeURIComponent("long:2026-08-24")), { headers: auth })).json();
    ok(!JSON.stringify(dated).includes("ZZZ"),
       "the side parameter cannot address a dated board");
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    await context.addCookies([{
      name: "flows_session", value: token, domain: "127.0.0.1", path: "/",
      httpOnly: true, sameSite: "Lax",
    }]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    const SCORE_SCALE = Math.atanh(0.80) / 2.0;
    const mkPool = (ticker, score, extra = {}) => ({
      ticker, score, residual: SCORE_SCALE * Math.atanh(score / 100),
      conviction: 50, spot: 100, purity: 0.5, gRegime: "long", flipDist: 0.1,
      fam: { F: score, P: 0, D: 0, O: 50, V: 40 },
      closes: Array.from({ length: 60 }, (_, i) => 100 + i),
      r5: 0.01, r21: 0.02, r42: 0.03,
      week52Pos: 0.42, vrp: 0.03, ivRank: 0.61,
      impliedMovePerc: 0.05, iv30: 0.4, rv30: 0.3,
      ...extra,
    });
    const screener = new Map([
      ["AAA", { close: "51.2" }], ["BBB", { close: "12.7" }],
      ["CCC", { close: "240.5" }], ["DDD", { close: "77.0" }],
    ]);

    const tilts = new Map([
      ["AAA", { surpriseTilt: 0.1, relVolume: 1.1, putCallRatio: 0.8 }],
      ["BBB", { surpriseTilt: 1.386, relVolume: 2.1, putCallRatio: 1.9 }],
      ["CCC", { surpriseTilt: -0.51, relVolume: 1.4, putCallRatio: 0.6 }],
    ]);
    const watchRows = toWatchRows(
      [mkPool("AAA", 4), mkPool("BBB", -19), mkPool("CCC", 18),
       mkPool("DDD", 9, { week52Pos: null })],
      screener, tilts);

    watchRows.sort((a, b) => a.t.localeCompare(b.t));
    await put("board:watch", {
      side: "watch", sessionDate: "2026-08-24", deadBand: 20, scored: 60, status: "ok",
      rows: watchRows,
    });

    await page.goto(url("/flows/long/"), { waitUntil: "domcontentloaded" });
    await page.waitForSelector('#bdBody[data-state="ready"]', { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector("#bdBody > .bd-none"), null, { timeout: 15000 });
    const inside = await words(page);
    eq(inside.title, "No name leans bullish tonight.", "four names inside the band lean neither way, and the page says so");
    eq(inside.none, inside.title, "in the list's own place as well");
    eq(await page.locator(ROWS).count(), 0, "with no row for a name that has not cleared the band");
    eq(await page.locator('[data-rail-count="long"]').textContent(), "0", "and the rail counts none");

    await page.goto(url("/flows/watch/"), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(ROWS, { timeout: 15000 });
    const ready = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((r) => [r.querySelector(".lx-tk").textContent, ...["s", "px", "chg", "net"].map((k) => { const c = r.querySelector('.lx-tc[data-k="' + k + '"]'); return c ? c.textContent.trim() : null; })]), ROWS);
    assert.deepEqual(ready.map((q) => q[0]), ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA"], "a reader with no list of their own opens on a ready one, in its own order"); checks++;
    ok(ready.every((q) => q.slice(1).every((v) => v === "—" || v === null)), `and a name nothing here covers is a dash in every column, never zero (${ready[0].join(" ")})`);

    await put("board:watch", {
      side: "watch", sessionDate: "2026-08-24", deadBand: 20, scored: 60, status: "ok", rows: [],
    });
    await page.goto(url("/flows/long/"), { waitUntil: "domcontentloaded" });
    await page.waitForSelector('#bdBody[data-state="none"]', { timeout: 15000 });
    eq((await words(page)).title, "The boards publish after the next close.", "a store with no scored name at all shows no empty list");

    eq(errors.length, 0, `the watch page threw nothing (${errors[0] || ""})`);
    await context.close();
  }

  console.log(`✓ flows-sections: ${checks} assertions — a key validator tested from both ` +
    `sides, a dated board the side parameter cannot address, and the boards in words when nothing is ` +
    `published, nothing leans and nothing covers a name`);
} finally {
  await browser.close();
  await server.stop();
}
