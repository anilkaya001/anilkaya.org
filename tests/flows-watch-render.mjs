import assert from "node:assert/strict";
import { chromium } from "playwright";
import { signSession } from "../shared/session.js";
import { startWorker, SESSION_SECRET, FLOWS_TEST_USER } from "./worker-server.mjs";
import { boardShift, moved, SHIFT_VIEWS } from "./board-shift.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const TOKEN = "watch-token-aaaaaaaa";
const server = await startWorker({ extraVars: [`FLOWS_INGEST_TOKEN:${TOKEN}`] });
const url = (p) => server.baseURL + p;
const token = await signSession(
  { sub: FLOWS_TEST_USER, aud: "flows", epoch: "1", exp: Date.now() + 600000 }, SESSION_SECRET);
const put = (key, bodyObj) => fetch(url("/api/flows/ingest?key=" + encodeURIComponent(key)), {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer " + TOKEN },
  body: JSON.stringify(bodyObj),
});

const SCORE_SCALE = Math.atanh(0.80) / 2.0;
const scoreOf = (resid) => 100 * Math.tanh(resid / SCORE_SCALE);
const BAND = 1;
const distOf = (resid) => Math.max(0, BAND - Math.abs(scoreOf(resid)));

const R = {
  CLOSE: 0.0040,
  WIDEN: 0.0040,
  SLOW: 0.0045,
  NOQV: 0.0030,
  FADED: 0.0020,
  BARE: 0.0010,
};

const D = { CLOSE: +0.0008, WIDEN: -0.0008, SLOW: +0.0005, FADED: -0.0090 };

const watchRow = (t, resid) => ({
  t, px: 100, s: Math.round(scoreOf(resid)), resid: Number(resid.toFixed(4)),
  cnv: 50, surpriseTilt: 0.1, relVolume: 1.2, putCallRatio: 0.9, w52: 0.5,
});

const WATCH = {
  v: 1, generatedAt: new Date().toISOString(), sessionDate: "2026-08-24",
  status: "ok", deadBand: BAND, scored: 120, neutral: 6,
  rows: [

    watchRow("BARE", R.BARE),
    watchRow("WIDEN", R.WIDEN),
    watchRow("NOQV", R.NOQV),
    watchRow("CLOSE", R.CLOSE),
    watchRow("FADED", R.FADED),
    watchRow("SLOW", R.SLOW),
  ],
};

const trackName = (t, resid, delta, gap, cross) => ({
  t,
  s: [Math.round(scoreOf(resid - delta)), Math.round(scoreOf(resid))],
  n: 2, last: Math.round(scoreOf(resid)), lastAt: 1, run: 1,
  ext: { hi: 1, hiAt: 1, lo: -1, loAt: 0 },
  d1: cross
    ? { v: 1, gap, qv: Math.round(delta * 1e4), cross }
    : { v: 1, gap, qv: Math.round(delta * 1e4) },
});

const TRACK = {
  v: 1, generatedAt: new Date().toISOString(), sessionDate: "2026-08-24",
  windowSessions: 42, deadBand: BAND, epoch: null,
  sessions: [{ d: "2026-08-21", source: "scores", names: 6, preEpoch: false },
             { d: "2026-08-24", source: "scores", names: 6, preEpoch: false }],
  namesSeen: 5, namesShed: 0, shedBy: null, namesBytes: 1000,
  status: "ok",
  change: { session: "2026-08-24", prior: "2026-08-21", comparable: 5, consecutive: 4,
            moved: 5, held: 0, current: 6, entered: 1, left: 0, band: BAND,
            crossings: { cleared: 0, faded: 1, flipped: 0 }, status: "ok" },
  names: [
    trackName("CLOSE", R.CLOSE, D.CLOSE, 1),
    trackName("WIDEN", R.WIDEN, D.WIDEN, 1),
    trackName("SLOW", R.SLOW, D.SLOW, 5),
    trackName("FADED", R.FADED, D.FADED, 1, "faded"),

    { t: "NOQV", s: [3, 0], n: 2, last: 0, lastAt: 1, run: 0,
      ext: { hi: 3, hiAt: 0, lo: 0, loAt: 1 }, d1: { v: -3, gap: 1 } },

  ],
  notes: { change: "x", crossing: "x", saturation: "x", run: "x", gaps: "x" },
};

const ROW = "#watchBody .bd-row[data-flip]";
const rowOf = (t) => `#watchBody .bd-row:has(.bd-open:text-is('${t}'))`;

const browser = await chromium.launch();
const open = async (viewport = { width: 1400, height: 1000 }) => {
  const page = await browser.newPage({ viewport });
  await page.context().addCookies([{ name: "flows_session", value: token, url: server.baseURL }]);
  return page;
};

try {

  await put("board:watch", WATCH);
  await put("scoretrack", TRACK);

  const page = await open();
  await page.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
  await page.waitForSelector(ROW);

  const order = await page.$$eval(ROW + " .bd-open", (a) => a.map((x) => x.textContent.trim()));
  eq(order.length, 6, "every fixture row rendered");

  const readWatchInfo = async (pg) => {
    await pg.click("#bdMod .ui-mod-h .ui-info");
    await pg.waitForSelector("#fxPop:popover-open");
    const text = await pg.$eval("#fxPop", (el) => el.innerText);
    await pg.keyboard.press("Escape");
    await pg.waitForFunction(() => !document.querySelector("#fxPop:popover-open"));
    return text;
  };
  const watchStatusText = await page.$eval("#watchStatus", (el) => el.textContent.trim());
  const watchInfo = await readWatchInfo(page);
  ok(watchStatusText.length > 20 && !watchInfo.includes(watchStatusText) && !/ \u00b7 session /.test(watchInfo),
     "the watch board's disclosure does not repeat its status line under Reading (" + watchInfo.slice(-260) + ")");
  ok(/Read this list for what is stirring/.test(watchInfo) && /Inside the band\s*\d/.test(watchInfo),
     "while the reading sentence and the facts table stay (" + watchInfo.slice(0, 300) + ")");

  ok(/Price: the last price, with today's change beneath; this heading sorts by the change\./.test(watchInfo), "and the Columns notes explain the Price heading (" + watchInfo.slice(-300) + ")");
  {
    await page.click('#bdHead [data-col="px"] .bd-hs');
    const named = () => page.evaluate(() => { const o = document.querySelector('#fbSort option[data-adhoc="1"]'); return o ? o.textContent : null; });
    eq(await named(), "Day change, high to low", "the Price heading on the watch list is named for what it sorts by");
    await page.click('#bdHead [data-col="px"] .bd-hs');
    await page.click('#bdHead [data-col="px"] .bd-hs');
    eq(await named(), null, "and a third press removes the temporary order");
    eq(await page.evaluate(() => /fx_sort=/.test(document.cookie)), false, "and keeps nothing");
  }

  const readerHrefs = await page.$$eval(ROW + " .bd-open",
    (as) => as.map((a) => [a.textContent.trim(), a.getAttribute("href")]));
  for (const [name, href] of readerHrefs) {
    eq(href, "/flows/ticker/?t=" + name + "&s=signal&from=watch",
       `${name}: the watched name links to its own reader (${href})`);
  }

  eq(distOf(R.CLOSE).toFixed(6), distOf(R.WIDEN).toFixed(6),
     "the fixture's two headline names are exactly the same distance from the edge, so " +
     "distance alone cannot order them and any ordering that appears is doing something else");
  ok(order.indexOf("CLOSE") < order.indexOf("WIDEN"),
     "and the approaching one is ranked above the retreating one — a name walking toward " +
     "the edge is the more urgent row, which is the whole of this page's former blind spot. " +
     "The fixture listed WIDEN first, so this cannot pass on input order");

  const closeCell = await page.$eval(rowOf("CLOSE") + " .c-toband",
    (el) => ({ text: el.textContent, html: el.innerHTML, title: (el.querySelector(".c-approach") || {}).title || "" }));
  ok(/▸/.test(closeCell.text),
     "an approaching row carries a right-pointing marker — a glyph, so the direction " +
     "survives greyscale and a monochrome printout");
  ok(/\+0\.\d\d/.test(closeCell.text),
     "beside a signed number, which is the SECOND channel: the sign is never carried by " +
     "hue alone, and here it is not carried by the glyph alone either");

  const widenCell = await page.$eval(rowOf("WIDEN") + " .c-toband",
    (el) => el.textContent);
  ok(/◂/.test(widenCell) && /−|-/.test(widenCell),
     "and a retreating row points the other way and carries a minus — the two rows differ " +
     "in glyph and in sign, not merely in colour");

  ok(/1 session/.test(closeCell.title),
     "the overnight row names the single session its rate was measured across");
  const slowTitle = await page.$eval(rowOf("SLOW") + " .c-approach",
    (el) => el.title);
  ok(/5 sessions/.test(slowTitle) && /divided by 5/.test(slowTitle),
     "and a rate measured across five sessions says so AND says it was divided by five — " +
     "the same number without its denominator is the exact defect the change layer replaced");

  ok(/≈/.test(closeCell.text),
     "the overnight approach carries a projection, marked as approximate");
  const slowText = await page.$eval(rowOf("SLOW") + " .c-toband",
    (el) => el.textContent);
  ok(!/≈/.test(slowText),
     "but a rate averaged over FIVE sessions gets no projection at all — it says nothing " +
     "about tonight, and dividing it by five does not make it a nightly rate. It renders " +
     "as no projection rather than as a large one, because a large number in that position " +
     "would be read as a measurement");
  ok(/[+]0\.\d\d/.test(slowText),
     "while the rate itself is still shown: the observation is real, only the extrapolation " +
     "from it is refused");
  ok(!/▸|◂/.test(await page.$eval(rowOf("WIDEN") + " .c-toband",
     (el) => el.textContent.replace(/◂/, ""))),
     "and the retreating row carries exactly one direction marker, not two");

  const noqvText = await page.$eval(rowOf("NOQV") + " .c-toband",
    (el) => el.textContent);
  ok(!/▸|◂|≈/.test(noqvText),
     "a name whose earlier observation carried no residual gets NO approach, no direction " +
     "and no projection — a residual differenced against an absent one is a different " +
     "quantity, not a smaller number, and this row's change field exists but its qv does not");
  ok(/^\s*\d/.test(noqvText.trim()) || noqvText.trim().length > 0,
     "though its distance still renders: the row is not blanked for want of a second reading");

  const bareText = await page.$eval(rowOf("BARE") + " .c-toband",
    (el) => el.textContent);
  ok(!/▸|◂|≈/.test(bareText),
     "and a name absent from the trace entirely renders its distance and nothing more");

  const fadedMark = await page.$$eval("#watchBody .c-faded", (els) => els.length);
  eq(fadedMark, 1, "exactly the one name that came back through the edge is marked");
  const fadedRow = await page.$eval("#watchBody .bd-row:has(.c-faded) .bd-open", (el) => el.textContent.trim());
  eq(fadedRow, "FADED",
     "and it is the right one — this row is here BECAUSE it fell in, which a reader " +
     "scanning for what is about to leave should not have to work out");

  const status = await page.$eval("#watchStatus", (el) => el.textContent);
  ok(!/within three/.test(status),
     "the status line no longer claims a threshold of three. That was three SCORE units " +
     "against a +-20 band; the mark it describes has been edge-relative for some time, and " +
     "against a band of 1 the old sentence claimed a distance arithmetically impossible on " +
     "the numbers printed beside it");
  ok(/fifth of the band/.test(status) || !/within/.test(status),
     "and where it states the threshold at all it states the one the code uses");
  ok(/of \d+ measurable/.test(status),
     "the count of approaching names carries its denominator: 'six approaching' is otherwise " +
     "indistinguishable from 'six approaching and seventy-four we could not measure'");
  ok(/came back through the edge/.test(status),
     "and the faded crossing is counted in words as well as marked on its row");

  const said = /(\d+) of (\d+) measurable/.exec(status);
  const chips = await page.$$eval("#bdHero .ui-gchip", (cs) => Object.fromEntries(cs.map((c) =>
    [c.querySelector(".ui-chip-l").textContent, c.querySelector(".ui-chip-v").textContent])));
  eq(chips["Closing in"], said[1] + "/" + said[2],
     "the summary track's Closing in figure is the status line's own fraction, numerator over denominator, " +
     "so the page states one measurement once in two forms rather than two measurements");
  eq(chips["Came back"], "1", "and Came back counts the one marked row");
  eq(chips["In band"], String(WATCH.neutral), "and In band is the published neutral count");
  const fadedSays = await page.$eval("#watchBody .c-faded", (el) => el.getAttribute("aria-label"));
  ok(/came back through it/.test(fadedSays), `the came-back mark names what happened (${fadedSays})`);
  await page.close();

  {

    const p2 = await open();
    await p2.route("**/api/flows/scoretrack", (route) => route.abort());
    await p2.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
    await p2.waitForSelector(ROW);

    const rows = await p2.$$eval(ROW + " .bd-open", (a) => a.map((x) => x.textContent.trim()));
    eq(rows.length, 6,
       "every row still renders — a failed second read costs this page its approach column " +
       "and nothing else");
    const marks = await p2.$$eval("#watchBody .c-approach", (e) => e.length);
    eq(marks, 0, "with no direction of travel shown anywhere");
    const s2 = await p2.$eval("#watchStatus", (el) => el.textContent);
    ok(/did not load/.test(s2),
       "and the page SAYS the trace did not load rather than letting an absent measurement " +
       "read as a measured stillness");
    const closing = await p2.$eval("#bdHero .ui-gchip:nth-child(3) .ui-chip-v", (el) => el.textContent);
    eq(closing, "\u2014", "and the Closing in figure is an em dash with its reason one tap away, never a zero");
    ok(!/measurable/.test(s2),
       "so it claims no denominator it does not have");

    const feed = WATCH.rows.map((r) => r.t);
    const byDistance = feed.slice().sort((a, b) => distOf(R[a]) - distOf(R[b]));
    assert.deepEqual(rows, byDistance,
      "and the ordering falls back to pure distance — the ordering that shipped before this " +
      "column existed — rather than to nothing at all"); checks++;

    ok(rows.indexOf("WIDEN") < rows.indexOf("CLOSE"),
       "with the two equidistant names left in the order they arrived — the distance " +
       "comparator returns zero for that pair, so the retreating name sits above the " +
       "approaching one. Section 1 asserts the reverse on these same two rows with the " +
       "trace loaded, which is the whole value of the second read stated as a pair of " +
       "assertions rather than as a claim");
    await p2.close();
  }

  {
    await put("scoretrack", { ...TRACK, names: [], change: { ...TRACK.change, comparable: 0, status: "cold" } });
    const p3 = await open();
    await p3.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
    await p3.waitForSelector(ROW);
    const s3 = await p3.$eval("#watchStatus", (el) => el.textContent);
    ok(/prior scored session to measure against/.test(s3),
       "a trace that LOADED and held nothing comparable is a measured emptiness and gets its " +
       "own sentence — on a young archive that is the ordinary state, and it is a different " +
       "fact from the trace having failed to load");
    ok(!/did not load/.test(s3), "and it does not claim a failure that did not happen");
    await p3.close();
    await put("scoretrack", TRACK);
  }

  {
    const p4 = await open({ width: 320, height: 900 });
    await p4.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
    await p4.waitForSelector(ROW);
    const over = await p4.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1,
       `the page overflows nothing at 320px (over by ${over}px) — the second line inside the ` +
       "distance cell is why this reading was folded into an existing column rather than " +
       "given two new ones");
    await p4.close();
  }

  {
    const p5 = await open();
    await p5.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
    await p5.waitForSelector(ROW);
    const heads = await p5.$$eval("#bdHead [role=columnheader]", (e) => e.length);
    const cells = await p5.$$eval("#watchBody .bd-row:first-child > [role=cell]", (e) => e.length);
    eq(cells, heads,
       `every row has exactly as many cells as the head has columns (${cells} of ${heads}) — ` +
       "a renderer that appends a cell to a head emitted from the page template produces a " +
       "table whose every heading is off by one from the row beneath it, silently, with " +
       "nothing overflowing to give it away");
    await p5.close();
  }
  {
    await put("board:watch", { ...WATCH, rows: [], scored: 152, neutral: 0, status: "thin" });
    for (const width of [1440, 390]) {
      const p6 = await open({ width, height: 900 });
      await p6.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
      await p6.waitForSelector("#bdEmpty .bd-silent");
      const thin = await p6.evaluate(() => {
        const n = document.querySelector("#bdEmpty .bd-silent");
        return {
          state: n.dataset.state, word: n.querySelector(".ui-silent-t").firstChild.textContent,
          count: (n.querySelector(".ui-silent-t small") || {}).textContent || null,
          status: document.getElementById("watchStatus").textContent,
          over: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      eq(thin.state, "quiet",
         `a thin watch list — every scored name cleared the band — is a reading, not a failure: it wears the quiet glyph at ${width}px`);
      eq(thin.word, "Quiet", "with one word on the surface");
      eq(thin.count, "0 of 152 in band", "and the count that makes it a reading");
      ok(/Nothing inside the ±1 band/.test(thin.status) && !/unavailable/i.test(thin.status),
         "the live region says what was measured rather than calling it missing");
      ok(thin.over <= 1, `and nothing overflows at ${width}px (over by ${thin.over}px)`);
      await p6.close();
    }

    for (const [over, said] of [
      [{ scored: null, neutral: null }, "an empty list with no scored population behind it"],
      [{ scored: 152, neutral: 4 }, "an empty list whose payload counts four names inside the band"],
      [{ scored: 152, neutral: undefined }, "an empty list that never says how many sat inside the band"],
    ]) {
      await put("board:watch", { ...WATCH, rows: [], status: "thin", ...over });
      const p7 = await open();
      await p7.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
      await p7.waitForSelector("#bdEmpty .bd-silent");
      eq(await p7.$eval("#bdEmpty .bd-silent", (n) => n.dataset.state), "unavailable",
         `while ${said} stays unavailable — quiet is earned only by a measured zero inside the band, and anything else is a publishing fault`);
      await p7.close();
    }
    await put("board:watch", WATCH);
  }

  for (const view of SHIFT_VIEWS) {
    const at = `${view.width}px ${view.coarse ? "coarse" : "fine"}`;
    const shot = await boardShift(browser, { baseURL: server.baseURL, cookie: token, route: "/flows/watch/", ...view, settled: ROW });
    eq(moved(shot, ["bdHero", "bdModT", "bdMod", "bdTools", "bdTable"]).join("; "), "",
       `the watch list's hero, title, tools and table sit where the shell drew them at ${at}: the four watch chips fill the same reserve as a board's`);
    ok(shot.cls < 0.02,
       `and its layout shift through the fill is ${shot.cls.toFixed(4)} at ${at} ` +
       `(${shot.shifts.map((x) => x.v.toFixed(4) + " " + x.src).join(", ") || "no shift"})`);
  }
  await put("board:watch", { rows: [], generatedAt: null, status: "pending" });
  for (const [view, fail] of [[SHIFT_VIEWS[0], false], [SHIFT_VIEWS[3], false], [SHIFT_VIEWS[0], true], [SHIFT_VIEWS[2], true], [SHIFT_VIEWS[3], true]]) {
    const at = `${view.width}px ${fail ? "failed read" : "pending"}`;
    const shot = await boardShift(browser, { baseURL: server.baseURL, cookie: token, route: "/flows/watch/", ...view, fail,
      settled: fail ? '.bd-silent[data-empty="unreadable"]' : ".bd-silent[data-empty]" });
    eq(moved(shot, ["bdHero", "bdModT", "bdMod"]).join("; "), "",
       `a silent watch list fits the same reserve (${at}): the hero keeps its skeleton's height and the module does not move`);
    ok(shot.cls < 0.02, `and its layout shift is ${shot.cls.toFixed(4)} (${at})`);
  }
  {
    const HONEST = {
      ...WATCH,
      rows: [
        watchRow("BARE", R.BARE),
        { ...watchRow("EDGE", 0.0100), s: 0 },
        { ...watchRow("NOSC", R.BARE), s: null, resid: null },
      ],
    };
    await put("board:watch", HONEST);
    const read = async (mutate) => {
      const pg = await open();
      if (mutate) {
        await pg.route("**/assets/js/flows-board.js*", async (route) => {
          const res = await route.fetch();
          await route.fulfill({ response: res, body: mutate(await res.text()) });
        });
      }
      await pg.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
      await pg.waitForSelector(ROW);
      const cell = (t, sel) => pg.$eval(rowOf(t) + " " + sel, (n) => n.textContent.trim());
      const got = {
        edgeBand: await cell("EDGE", ".c-toband"),
        edgeScore: await cell("EDGE", '.bd-c[data-col="s"]'),
        bareScore: await cell("BARE", '.bd-c[data-col="s"]'),
        noScore: await cell("NOSC", '.bd-c[data-col="s"]'),
      };
      await pg.close();
      return got;
    };
    const verdict = (g) => g.edgeBand === "At edge" && g.edgeScore === "+1.8" && g.bareScore === "+0.2" && g.noScore === "\u2014";
    const good = await read(null);
    eq(good.edgeBand, "At edge", "a name whose own residual is at or past the band edge says so instead of printing a distance of 0.00");
    eq(good.edgeScore, "+1.8", "and its score is the unrounded one the residual implies, not the published integer 0 that read as an unfilled board");
    eq(good.bareScore, "+0.2", "an in-band name with a published 0 shows the residual's own score to a tenth");
    eq(good.noScore, "\u2014", "a name with no score is a dash, never a zero");
    const planted = [
      ["a distance of 0.00 for a name at the edge", (t) => t.replace('"At edge"', '"0.00"')],
      ["the rounded integer 0 for an unrounded score", (t) => t.replace('cellText(F.signed(d.exact, 1), "bd-n"', 'cellText("0", "bd-n"')],
      ["a missing score printed as 0", (t) => t.replace('cellText(DASH, "bd-n", { "data-tone": "silent", title: "No score published for this name." })', 'cellText("0", "bd-n")')],
    ];
    for (const [name, mutate] of planted) {
      const g = await read(mutate);
      ok(!verdict(g), "PLANTED WRONG BUILD caught: " + name + " (" + JSON.stringify(g) + ")");
    }
    for (const [name, from, to, gone] of [
      ["the Price note dropped from the watch list", '"52w: where the last price sits between the 52-week low and high.",\n    "Price: the last price, with today\'s change beneath; this heading sorts by the change.",', '"52w: where the last price sits between the 52-week low and high.",', true],
    ]) {
      const pg = await open();
      await pg.route("**/assets/js/flows-board.js*", async (route) => {
        const res = await route.fetch();
        const src = await res.text();
        ok(src.split(from).length === 2, "the planted build changes the board module exactly once: " + name);
        await route.fulfill({ response: res, body: src.replace(from, to) });
      });
      await pg.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
      await pg.waitForSelector(ROW);
      const info = await readWatchInfo(pg);
      ok(gone && !/Price: the last price/.test(info), "PLANTED WRONG BUILD caught: " + name);
      await pg.close();
    }
    {
      const pg = await open();
      await pg.route("**/assets/js/flows-board.js*", async (route) => {
        const res = await route.fetch();
        const src = await res.text();
        const from = 'proximity to the edge is the absence of a signal, measured."]';
        ok(src.split(from).length === 2, "the planted build changes the board module exactly once: the status line back under Reading");
        await route.fulfill({ response: res, body: src.replace(from, 'proximity to the edge is the absence of a signal, measured.", statusEl.textContent]') });
      });
      await pg.goto(url("/flows/watch/"), { waitUntil: "networkidle" });
      await pg.waitForSelector(ROW);
      const said = await pg.$eval("#watchStatus", (el) => el.textContent.trim());
      const info = await readWatchInfo(pg);
      ok(info.includes(said), "PLANTED WRONG BUILD caught: the status line repeated under Reading (" + info.slice(-200) + ")");
      await pg.close();
    }
  }
  await put("board:watch", WATCH);
} finally {
  await browser.close();
  await server.stop();
}

console.log(`✓ flows-watch-render: ${checks} assertions — two names at an identical distance ` +
  `ordered by which way they are walking, a direction carried by a glyph and a sign rather ` +
  `than by hue, a rate that never appears without the sessions it was divided by, a ` +
  `projection withheld on a five-session average and on an absent residual alike, a crossing ` +
  `that came back through the edge marked and counted, a trace failure that says so instead ` +
  `of reading as stillness, and a row that still has exactly as many cells as the head, ` +
  `drawn where the shell reserved it at four widths and both pointers`);
