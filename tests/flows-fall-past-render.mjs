import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { openWaterfall, ROOT } from "./lib/waterfall-world.mjs";
import { compactDp, formatScaled } from "../shared/flows-display-round.js";
import { clock } from "../shared/flows-time.js";
import { KEEPER_PATH, INERT_SOURCE } from "./lib/inert-keeper.mjs";

let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const CLOSE = Date.parse("2026-12-04T21:00:00Z");
const MIN = 60000;
const money = (cents) => formatScaled(cents / 100, compactDp, "$");
const hms = (ms) => clock(ms).replace(" TRT", "") + ":" + String(new Date(ms).getUTCSeconds()).padStart(2, "0");
const hm = (ms) => clock(ms).replace(" TRT", "");

const C = (o) => ({ id: "SYX101|c|2026-12-18", t: "SYX101", r: "c", e: "2026-12-18", s: 80, top: 91, bk: 105, n: 3, ct: 1200, pc: 6000000, ks: 2, sw: 1,
  first: CLOSE - 150 * MIN + 7000, last: CLOSE - 100 * MIN + 9000, ss: CLOSE - 120 * MIN + 3000, nb: 0, na: null, note: null, ...o });
const DOC = {
  v: 1, session: "2026-12-04", rule: "fall-v1", status: "ok", whole: true, writtenAt: "2026-12-04T21:30:00.000Z",
  funnel: { pass: 410 }, levels: { watch: { n: 300, pc: 900000000 }, flag: { n: 40, pc: 400000000 }, strong: { n: 9, pc: 150000000 } },
  n: 3, cut: 2, outH: [0, 1],
  debrief: { v: 1, by: "model", text: "3 clusters scored strong on Fri 4 Dec, led by SYX303 calls at $41.0M.", record: "So far 61% (51% to 70%) of 36 strong clusters over 11 sessions moved the flagged way beyond the market by the next close.", at: Date.parse("2026-12-04T21:30:00Z"), model: "m", guard: null },
  clusters: [
    C({ id: "SYX303|c|2027-01-15", t: "SYX303", e: "2027-01-15", s: 91, top: 84, bk: 142.5, n: 5, ks: 3, ct: 900, pc: 410000000, sw: 2, z: 2.36, ivg: -3.21, ivp: 8, ssp: 123.45, out: { 0: 1.42, 1: -0.37 }, outB: { 0: 0.9, 1: -0.52 }, note: { by: "rule", text: "=Five call prints, on three strikes, scored strong.", at: CLOSE - 100 * MIN } }),
    C({ id: "SYX202|p|2026-12-11", t: "SYX202", r: "p", e: "2026-12-11", s: 91, n: 1, ks: 1, ct: 300, pc: 75000000, sw: 0, top: null, bk: null, out: null }),
    C({ note: { by: "model", text: "Three call prints on two strikes, one of them a sweep.", at: CLOSE - 110 * MIN } }),
  ],
};
const DAYS = { v: 1, days: [
  { session: "2026-12-04", n: 3, writtenAt: "2026-12-04T21:30:00.000Z" },
  { session: "2026-12-03", n: 0, writtenAt: "2026-12-03T21:30:00.000Z" },
  { session: "2026-12-02", n: 2, writtenAt: "2026-12-02T21:30:00.000Z" },
] };
const QUIET = { v: 1, session: "2026-12-03", rule: "fall-v1", status: "ok", whole: true, writtenAt: "2026-12-03T21:30:00.000Z", funnel: {}, levels: { watch: null, flag: null, strong: null }, n: 0, cut: 0, clusters: [] };

const NONE = { n: 0, g: 0, status: "none", mean: null, meanCi: null, hit: null, hitCi: null };
const REC = { v: 1, sessions: 12, through: "2026-12-04", minSessions: 10, cells: [
  { h: 0, band: "all", n: 48, g: 12, status: "ok", mean: 0.214, meanCi: [-0.052, 0.48], hit: 0.5833, hitCi: [0.49, 0.67], beyond: { n: 40, g: 12, status: "ok", mean: 0.12, meanCi: [-0.14, 0.38], hit: 0.55, hitCi: [0.44, 0.66] } },
  { h: 1, band: "all", n: 45, g: 11, status: "ok", mean: 0.31, meanCi: [0.05, 0.57], hit: 0.62, hitCi: [0.52, 0.71], beyond: { n: 38, g: 11, status: "ok", mean: 0.26, meanCi: [0.04, 0.48], hit: 0.61, hitCi: [0.51, 0.7] } },
  { h: 5, band: "all", ...NONE, beyond: NONE },
  { h: 0, band: "90", n: 9, g: 6, status: "thin", mean: -0.4, meanCi: [-1.1, 0.3], hit: 0.3333, hitCi: [0.12, 0.65], beyond: { n: 8, g: 6, status: "thin", mean: -0.5, meanCi: [-1.2, 0.2], hit: 0.25, hitCi: [0.07, 0.59] } },
  { h: 1, band: "90", n: 1, g: 1, status: "thin", mean: 0.9, meanCi: null, hit: 1, hitCi: null, beyond: NONE },
] };

const LIVE = { v: 1, mode: "model", status: "pending", session: "2026-12-04", notes: [], sent: 0, asOf: 1,
  debrief: { session: "2026-12-04", by: "model", text: DOC.debrief.text, record: DOC.debrief.record, at: DOC.debrief.at, modelName: "Model M" } };

async function world(browser, { viewport, days = DAYS, served = {}, failDay = "2026-12-02", rec = REC } = {}) {
  const w = await openWaterfall(browser, { viewport, served: { "/api/flows/neuron-live": JSON.stringify(LIVE), ...served } });
  const asked = [];
  const recAsked = [];
  const state = { failDay, days, rec, recStatus: 503, recAbort: false, daysStatus: 503, daysAbort: false };
  await w.page.route("**/api/flows/fall-record", (route) => {
    recAsked.push(1);
    if (state.rec === null && state.recAbort) return route.abort();
    return state.rec === null
      ? route.fulfill({ status: state.recStatus, contentType: "application/json", body: state.recStatus === 200 ? "<html>" : '{"error":{"code":"store_unreadable","message":"x"}}' })
      : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state.rec) });
  });
  w.page.on("request", (r) => { const u = new URL(r.url()); if (/fall-day|flows-waterfall-past|flows-export/.test(u.pathname)) asked.push(u.pathname + u.search); });
  await w.page.route("**/api/flows/fall-days", (route) => {
    if (state.days === null && state.daysAbort) return route.abort();
    return state.days === null
      ? route.fulfill({ status: state.daysStatus, contentType: "application/json", body: state.daysStatus === 200 ? "<html>" : '{"error":{"code":"store_unreadable","message":"x"}}' })
      : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state.days) });
  });
  await w.page.route("**/api/flows/fall-day?*", (route) => {
    const d = new URL(route.request().url()).searchParams.get("d");
    if (d === state.failDay) return route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"store_unreadable","message":"x"}}' });
    const body = d === "2026-12-04" ? DOC : d === "2026-12-03" ? QUIET : { ...DOC, session: d, clusters: [DOC.clusters[2]], n: 1, cut: 0 };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return { ...w, asked, recAsked, state };
}

async function recordOf(page) {
  return page.evaluate(() => ({
    rows: [...document.querySelectorAll("#wfRecord .wf-rt tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent)),
    clear: [...document.querySelectorAll("#wfRecord .wf-rt tbody tr")].map((tr) => [...tr.children].map((c) => c.classList.contains("is-clear"))),
    said: (document.querySelector("#wfRecord .wf-rs") || {}).textContent || null,
    msg: (document.querySelector("#wfRecord .wf-pmsg") || {}).textContent || null,
  }));
}

const FRESH_TEXT = "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M, 80% calls.";

async function freshBattery(browser, served = {}) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const now = Date.now();
  const note = (ago) => ({ from: now - ago - 6 * 60000, to: now - ago - 60000, at: now - ago, n: 4, tickers: ["SYX101"], text: FRESH_TEXT, llm: true, model: "m", modelName: "Model M" });
  const strip = async (live) => {
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, served: { "/api/flows/neuron-live": JSON.stringify(live), ...served } });
    try {
      await w.page.waitForFunction(() => document.querySelector("#wfLive") && document.querySelector("#wfLive").dataset.state && document.querySelector("#wfLive").dataset.state !== "pending", null, { timeout: 8000 }).catch(() => {});
      return await w.page.evaluate(() => ({ state: document.querySelector("#wfLive").dataset.state, t: document.querySelector("#wfLiveT").textContent, x: document.querySelector("#wfLiveX").textContent }));
    } finally {
      await w.ctx.close();
    }
  };
  const fresh = await strip({ ...LIVE, status: "ok", session: "2026-12-04", sent: 1, notes: [note(4 * 60000)] });
  want(fresh.state === "live" && fresh.t === "Neuron live read" && fresh.x === FRESH_TEXT, "FRESH: a fresh read keeps the strip from the debrief (" + JSON.stringify(fresh) + ")");
  const next = await strip({ ...LIVE, status: "ok", session: "2026-12-07", sent: 1, notes: [note(3 * 60 * 60000)] });
  want(next.state === "closed" && next.t === "Neuron live read" && next.x === FRESH_TEXT, "NEXT: once a later session has a read, an older debrief is not shown (" + JSON.stringify(next) + ")");
  return bad;
}

async function battery(browser, served = {}) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const w = await world(browser, { viewport: { width: 1440, height: 820 }, served });
  const { page } = w;
  try {
    await page.waitForSelector("#wfPastBtn");
    await page.waitForFunction(() => document.querySelector("#wfLive") && document.querySelector("#wfLive").dataset.state === "debrief", null, { timeout: 8000 }).catch(() => {});
    const strip = await page.evaluate(() => ({ state: document.querySelector("#wfLive").dataset.state, t: document.querySelector("#wfLiveT").textContent,
      at: document.querySelector("#wfLiveAt").textContent, x: document.querySelector("#wfLiveX").textContent, title: document.querySelector("#wfLiveX").title,
      more: document.querySelector("#wfLiveMore").textContent, off: document.querySelector("#wfLiveMore").disabled }));
    want(strip.state === "debrief" && strip.t === "Neuron debrief" && /^Session of /.test(strip.at) && strip.x === DOC.debrief.text, "STRIP: after the close the Neuron's strip gives the session's debrief (" + JSON.stringify(strip) + ")");
    want(strip.title.startsWith("Model wording, Model M") && strip.title.endsWith(DOC.debrief.record) && strip.more === "Debrief" && strip.off === false, "with its source and the record in its title, and a Debrief button (" + strip.title + ")");
    await page.click("#wfLiveMore");
    await page.waitForSelector("#wfLiveDlg[open] .wf-lv1", { timeout: 8000 }).catch(() => {});
    const dlg = await page.evaluate(() => ({ h: document.querySelector("#wfLiveDlgT").textContent, first: (document.querySelector("#wfLiveList .wf-lv1") || {}).textContent || "" }));
    want(dlg.h === "The Neuron's debrief and reads" && dlg.first.includes(DOC.debrief.text) && dlg.first.includes(DOC.debrief.record), "and the full debrief in the reads dialog (" + JSON.stringify(dlg) + ")");
    await page.evaluate(() => document.querySelector("#wfLiveDlg").close());
    await page.waitForTimeout(300);
    want(w.asked.length === 0, "OPEN: nothing of the past sessions is fetched before the button is pressed (" + w.asked.join(",") + ")");
    await page.click("#wfPastBtn");
    await page.waitForSelector("#wfPastDlg[open] .wf-pday", { timeout: 8000 });
    await page.waitForSelector("#wfPastDlg .wf-pc", { timeout: 8000 });
    const s = await page.evaluate(() => ({
      days: [...document.querySelectorAll(".wf-pday")].map((b) => [b.querySelector("b").textContent, b.querySelector("span").textContent, b.getAttribute("aria-current")]),
      sum: document.querySelector(".wf-psum").textContent,
      db: document.querySelector(".wf-pdb") ? document.querySelector(".wf-pdb").textContent : null,
      rows: [...document.querySelectorAll(".wf-pc")].map((li) => ({ t: li.querySelector(".wf-pct").textContent, e: li.querySelector(".wf-pce").textContent, s: li.querySelector(".wf-pcs").textContent,
        f: li.querySelector(".wf-pcf").textContent, o: li.querySelector(".wf-pco") ? li.querySelector(".wf-pco").textContent : null, by: li.querySelector(".wf-pcb") ? li.querySelector(".wf-pcb").textContent : null, n: li.querySelector(".wf-pcn") ? li.querySelector(".wf-pcn").textContent : null, put: li.classList.contains("is-put") })),
      cut: document.querySelector(".wf-pcut") ? document.querySelector(".wf-pcut").textContent : null,
      csv: document.querySelector("#wfPastCsv").disabled,
      css: [...document.styleSheets].some((x) => x.href && x.href.includes("flows-waterfall-past.css")),
    }));
    want(JSON.stringify(s.days) === JSON.stringify([["Fri 4 Dec", "3 strong clusters", "true"], ["Thu 3 Dec", "No strong cluster", null], ["Wed 2 Dec", "2 strong clusters", null]]), "SESSIONS: newest first, named by weekday and date, the newest chosen (" + JSON.stringify(s.days) + ")");
    want(s.sum === "Fri 4 Dec · 9 strong clusters, " + money(150000000) + " · 40 flagged, " + money(400000000) + " · kept " + hm(Date.parse(DOC.writtenAt)) + " TRT", "the session's line: strong, flagged and kept (" + s.sum + ")");
    want(s.db === "Neuron" + DOC.debrief.text + " " + DOC.debrief.record, "DEBRIEF: the Neuron's debrief of the session and the site's line on the record (" + s.db + ")");
    want(s.rows.length === 3 && s.rows.map((r) => r.t).join("|") === "SYX303 calls|SYX202 puts|SYX101 calls", "CLUSTERS: in the archive's order (" + s.rows.map((r) => r.t).join("|") + ")");
    const a = s.rows[0] || {};
    want(a.e === "Jan 15 · $142.5" && a.s === "91", "the expiry, the best print's strike and the cluster's score (" + a.e + ", " + a.s + ")");
    want(a.f === "5 prints · 3 strikes · 900 contracts · " + money(410000000) + " · 2 sweeps · 2.4 typical moves out · −3.2 pts vs 30-day IV · first " + hm(DOC.clusters[0].first) + ", strong " + hm(DOC.clusters[0].ss) + " TRT", "the figures, the best print against the name's own past, first print and strong time in TRT (" + a.f + ")");
    want(a.by === "Rule" && a.n === "Rule=Five call prints, on three strikes, scored strong.", "the rule's note, as text (" + a.n + ")");
    want(a.o === "Since strong, in typical moves the flagged way: by the close +1.42 · next close \u22120.37. Beyond the market: by the close +0.90 · next close \u22120.52.", "OUTCOME: the moves since strong, signed the flagged way, for the horizons measured, and beyond the market (" + a.o + ")");
    const b = s.rows[1] || {};
    want(b.put === true && b.e === "Dec 11" && b.by === null && b.f.startsWith("1 print · 1 strike · 300 contracts · " + money(75000000)) && !b.f.includes("sweep") && !/typical moves|30-day/.test(b.f), "a put with no best strike, no sweep, no norms and no note (" + b.e + "; " + b.f + ")");
    want((s.rows[2] || {}).by === "Neuron", "the Neuron's note is marked as the Neuron's");
    want(b.o === "No outcome: the cluster was kept without its price when strong, or its name has no close or typical move.", "a cluster with no outcome says why there is none (" + b.o + ")");
    want(s.cut === "2 weaker clusters were not kept.", "the cut is said (" + s.cut + ")");
    want(s.csv === false && s.css === true, "the download is offered and the dialog's own sheet is loaded");
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("#wfPastCsv")]);
    const file = fs.readFileSync(await dl.path(), "utf8");
    want(dl.suggestedFilename() === "waterfall-2026-12-04.csv", "CSV: named for the session (" + dl.suggestedFilename() + ")");
    const lines = file.split("\r\n");
    want(file.startsWith("﻿") && lines[0] === "﻿Session,Ticker,Right,Expiry,Best print's strike ($),Score (of 100),Best print's score (of 100),Prints,Strikes,Contracts,Premium ($),Sweeps,Best strike's distance (typical moves),Best print's IV less 30-day IV (points),30-day IV percentile (of 100),First print (TRT),Strong from (TRT),Stock price when strong ($),Flagged-way move by the close (typical moves),Flagged-way move to the next close (typical moves),Flagged-way move to the fifth close (typical moves),Beyond the market by the close (typical moves),Beyond the market to the next close (typical moves),Beyond the market to the fifth close (typical moves),Last print (TRT),Note,Note by", "with a byte order mark and a header that names each unit (" + JSON.stringify(lines[0]) + ")");
    const c0 = DOC.clusters[0];
    want(lines[1] === ["2026-12-04", "SYX303", "call", "2027-01-15", "142.5", "91", "84", "5", "3", "900", "4100000", "2", "2.36", "-3.21", "8", hms(c0.first), hms(c0.ss), "123.45", "1.42", "-0.37", "", "0.9", "-0.52", "", hms(c0.last), "\"'=Five call prints, on three strikes, scored strong.\"", "rule"].join(","), "a row of figures, the premium in dollars, times to the second in TRT, a note quoted and defanged (" + lines[1] + ")");
    want(lines[2].startsWith("2026-12-04,SYX202,put,2026-12-11,,91,,1,1,300,750000,0,,,,") && lines[2].endsWith(",,") && lines[2].split(",")[17] === "" && lines[2].split(",").slice(18, 24).join("") === "" && lines[2].split(",").length === 27, "an absent best strike and its score, absent norms, an absent price when strong and an absent note are empty cells, never zero (" + lines[2] + ")");
    want(lines[3].endsWith(",Three call prints on two strikes, one of them a sweep.,Neuron") === false && lines[3].endsWith(",\"Three call prints on two strikes, one of them a sweep.\",Neuron"), "the Neuron's note by name (" + lines[3] + ")");
    want(/^Source: the Waterfall's rule fall-v1 over the feed's option prints; times in TRT; as of 2026-12-04/.test(lines[4]) && /^Exported \d{4}-\d{2}-\d{2} \d{2}:\d{2} TRT \(/.test(lines[5]), "and the source and export time in TRT (" + lines[4] + " | " + lines[5] + ")");
    await page.click('.wf-pday[data-day="2026-12-03"]');
    await page.waitForFunction(() => /No cluster scored strong/.test(document.querySelector("#wfPastB").textContent));
    want(await page.evaluate(() => document.querySelector("#wfPastCsv").disabled), "QUIET: a session with no strong cluster says so and offers no download");
    await page.click('.wf-pday[data-day="2026-12-02"]');
    await page.waitForFunction(() => /This session could not be read\./.test(document.querySelector("#wfPastB").textContent));
    w.state.failDay = null;
    await page.click("#wfPastB .wf-pmsg .link");
    await page.waitForFunction(() => document.querySelectorAll(".wf-pc").length === 1);
    want(true, "FAILED: a session that fails to read says so and Retry reads it again");
    await page.focus('.wf-pday[data-day="2026-12-04"]');
    await page.keyboard.press("ArrowDown");
    want(await page.evaluate(() => document.activeElement && document.activeElement.dataset.day) === "2026-12-03", "KEYS: the arrow keys move between sessions");
    await page.keyboard.press("End");
    want(await page.evaluate(() => document.activeElement && document.activeElement.dataset.day) === "2026-12-02", "and End to the last");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#wfPastDlg").open);
    want(true, "Escape closes the dialog");
    want(w.recAsked.length === 0, "RECORD: nothing is read before the Record tab opens");
    want(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#wfTabs .ui-seg-i")].map((b) => b.textContent))) === JSON.stringify(["Neuron", "Clusters", "Gates", "Record"]), "the side panel's four tabs");
    await page.click("#wfTabs .ui-seg-i:nth-of-type(4)");
    await page.waitForSelector("#wfRecord .wf-rt tbody tr", { timeout: 8000 });
    const rb = await recordOf(page);
    const M = "\u2212";
    want(JSON.stringify(rb.rows) === JSON.stringify([
      ["By the close", "55%44% to 66%", "+0.12" + M + "0.14 to +0.38", "40 · 12 sessions"],
      ["Next close", "61%51% to 70%", "+0.26+0.04 to +0.48", "38 · 11 sessions"],
      ["Fifth close", "—", "—", "—"],
    ]), "BEYOND: the record opens beyond the market's own move (" + JSON.stringify(rb.rows) + ")");
    want(rb.said === "From 12 sessions to Fri 4 Dec. Each move less its beta times the market fund's move.", "and says what it takes out (" + rb.said + ")");
    await page.click('#wfRecord [aria-label="Measure"] .ui-seg-i:nth-of-type(2)');
    await page.waitForFunction(() => /^By the close58%/.test((document.querySelector("#wfRecord .wf-rt tbody tr") || {}).textContent || ""), null, { timeout: 4000 }).catch(() => {});
    const r = await recordOf(page);
    want(JSON.stringify(r.rows) === JSON.stringify([
      ["By the close", "58%49% to 67%", "+0.21" + M + "0.05 to +0.48", "48 · 12 sessions"],
      ["Next close", "62%52% to 71%", "+0.31+0.05 to +0.57", "45 · 11 sessions"],
      ["Fifth close", "—", "—", "—"],
    ]), "each horizon: the share the flagged way and the mean move with their ranges, the flags and sessions, a dash where none is measured (" + JSON.stringify(r.rows) + ")");
    want(JSON.stringify(r.clear) === JSON.stringify([[false, false, false, false], [false, true, true, false], [false, false, false, false]]), "a range that excludes even odds or no move is marked (" + JSON.stringify(r.clear) + ")");
    want(r.said === "From 12 sessions to Fri 4 Dec. Not adjusted for the market's own move.", "the record names its sessions and what it is not (" + r.said + ")");
    await page.click('#wfRecord [aria-label="Score band"] .ui-seg-i:nth-of-type(4)');
    await page.waitForFunction(() => /^By the close33%/.test((document.querySelector("#wfRecord .wf-rt tbody tr") || {}).textContent || ""), null, { timeout: 4000 }).catch(() => {});
    const r90 = await recordOf(page);
    want(JSON.stringify(r90.rows) === JSON.stringify([
      ["By the close", "33%12% to 65%", M + "0.40" + M + "1.10 to +0.30", "9 · 6 sessions"],
      ["Next close", "100%", "+0.90", "1 · 1 session"],
      ["Fifth close", "—", "—", "—"],
    ]), "BANDS: the 90+ band, with no range under two sessions (" + JSON.stringify(r90.rows) + ")");
    want(w.recAsked.length === 1, "and the record is read once (" + w.recAsked.length + ")");
    const w2 = await world(browser, { viewport: { width: 1440, height: 820 }, served, rec: null });
    try {
      await w2.page.waitForSelector("#wfTabs .ui-seg-i");
      await w2.page.click("#wfTabs .ui-seg-i:nth-of-type(4)");
      await w2.page.waitForFunction(() => /The record could not be read\./.test(document.querySelector("#wfRecord").textContent), null, { timeout: 8000 });
      want((await recordOf(w2.page)).rows.length === 0, "FAILED: a record that cannot be read says so and draws no table");
      want((await recordOf(w2.page)).msg === "The record could not be read. The store did not answer. Retry", "CAUSE: the first failure says what failed and has no repeat (" + (await recordOf(w2.page)).msg + ")");
      await w2.page.focus("#wfRecord .wf-pmsg .link");
      await w2.page.keyboard.press("Enter");
      await w2.page.waitForFunction(() => /Still failing\./.test(document.querySelector("#wfRecord").textContent), null, { timeout: 8000 });
      want(await w2.page.evaluate(() => !!document.activeElement && document.activeElement.matches("#wfRecord .wf-pmsg .link")), "FOCUS: after Retry fails again focus is on the new Retry and the line says it is a repeat");
      want((await recordOf(w2.page)).msg === "The record could not be read. The store did not answer. Still failing. Retry", "and keeps the cause (" + (await recordOf(w2.page)).msg + ")");
      w2.state.rec = { ...REC, sessions: 4 };
      await w2.page.click("#wfRecord .wf-pmsg .link");
      await w2.page.waitForSelector("#wfRecord .wf-rs", { timeout: 8000 });
      const thin = await recordOf(w2.page);
      want(thin.said === "From 4 sessions to Fri 4 Dec. Fewer than 10 sessions: a sketch, not a rate. Each move less its beta times the market fund's move.", "THIN: Retry reads it, and under ten sessions it is a sketch (" + thin.said + ")");
    } finally {
      await w2.ctx.close();
    }
    const w4 = await world(browser, { viewport: { width: 1440, height: 820 }, served, days: null });
    try {
      w4.state.daysStatus = 200;
      await w4.page.click("#wfPastBtn");
      await w4.page.waitForFunction(() => /The kept sessions could not be read\./.test(document.querySelector("#wfPastB").textContent), null, { timeout: 8000 });
      want(await w4.page.evaluate(() => document.querySelector("#wfPastB .wf-pmsg").textContent) === "The kept sessions could not be read. The answer was unreadable. Retry", "CAUSE: an answer that is not JSON is unreadable, not a lost connection");
    } finally {
      await w4.ctx.close();
    }
    const w3 = await world(browser, { viewport: { width: 1440, height: 820 }, served, days: null });
    try {
      await w3.page.click("#wfPastBtn");
      await w3.page.waitForFunction(() => /The kept sessions could not be read\./.test(document.querySelector("#wfPastB").textContent), null, { timeout: 8000 });
      want(await w3.page.evaluate(() => document.querySelector("#wfPastB .wf-pmsg").textContent) === "The kept sessions could not be read. The store did not answer. Retry", "CAUSE: the kept sessions say what failed");
      w3.state.days = DAYS;
      await w3.page.focus("#wfPastB .wf-pmsg .link");
      await w3.page.keyboard.press("Enter");
      await w3.page.waitForSelector("#wfPastDlg .wf-pc", { timeout: 8000 });
      want(await w3.page.evaluate(() => !!document.activeElement && document.getElementById("wfPastB").contains(document.activeElement)), "FOCUS: after Retry in the kept sessions the focus is on the list that was read");
    } finally {
      await w3.ctx.close();
    }
  } catch (e) {
    bad.push("threw " + e.message.split("\n")[0]);
  } finally {
    await w.ctx.close();
  }
  return bad;
}

const browser = await chromium.launch();
try {
  deep(await battery(browser), [], "THE PAST SESSIONS: opened on demand, the newest session's clusters with their figures and notes, the CSV, quiet and failed sessions, the keys");
  deep(await freshBattery(browser), [], "THE STRIP: a fresh read, or any read of a later session, takes it back from the debrief");

  {
    const w = await world(browser, { viewport: { width: 390, height: 844 } });
    await w.page.click("#wfPastBtn");
    await w.page.waitForSelector("#wfPastDlg .wf-pc", { timeout: 8000 });
    const m = await w.page.evaluate(() => {
      const d = document.querySelector("#wfPastDlg");
      const r = d.getBoundingClientRect();
      const days = document.querySelector(".wf-pdays");
      const one = [...document.querySelectorAll(".wf-pday")].map((b) => b.getBoundingClientRect().top);
      return { w: r.width, inside: r.right <= innerWidth + 0.5 && r.left >= -0.5, over: document.querySelector("#wfPastB").scrollWidth - document.querySelector("#wfPastB").clientWidth,
        row: one.every((t) => Math.abs(t - one[0]) < 1), tall: Math.min(...[...document.querySelectorAll(".wf-pday")].map((b) => b.getBoundingClientRect().height)), dx: days.scrollWidth >= days.clientWidth };
    });
    ok(m.inside && m.over <= 0, "PHONE: the dialog fits the screen and nothing runs sideways (" + JSON.stringify(m) + ")");
    ok(m.row && m.tall >= 44, "the sessions are one row of 44 px targets");
    await w.ctx.close();
  }

  {
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, days: { v: 1, days: [] } });
    await w.page.click("#wfPastBtn");
    await w.page.waitForFunction(() => /No session is kept yet/.test(document.querySelector("#wfPastB").textContent));
    ok(await w.page.evaluate(() => document.querySelector("#wfPastCsv").disabled), "EMPTY: with no kept session the dialog says so");
    const dead = await w.page.evaluate(() => {
      const a = getComputedStyle(document.querySelector("#wfPastCsv"));
      const b = getComputedStyle(document.querySelector("#wfPastX"));
      return { cursor: a.cursor, color: a.color, live: b.color, liveCursor: b.cursor };
    });
    ok(dead.cursor === "default" && dead.color !== dead.live && dead.liveCursor === "pointer", "DISABLED LOOK: a dead download is dimmed and has no pointer, the live Close beside it keeps both (" + JSON.stringify(dead) + ")");
    await w.ctx.close();
  }

  {
    const w = await world(browser, { viewport: { width: 1440, height: 820 } });
    await w.page.click("#wfPastBtn");
    await w.page.waitForSelector("#wfPastDlg .wf-pc", { timeout: 8000 });
    const live = await w.page.evaluate(() => {
      const a = getComputedStyle(document.querySelector("#wfPastCsv"));
      const b = getComputedStyle(document.querySelector("#wfPastX"));
      return { enabled: !document.querySelector("#wfPastCsv").disabled, same: a.color === b.color, cursor: a.cursor };
    });
    ok(live.enabled && live.same && live.cursor === "pointer", "a live download looks like Close and has a pointer (" + JSON.stringify(live) + ")");
    await w.page.click('.wf-pday[data-day="2026-12-03"]');
    await w.page.waitForFunction(() => /No cluster scored strong/.test(document.querySelector("#wfPastB").textContent));
    const quiet = await w.page.evaluate(() => ({ off: document.querySelector("#wfPastCsv").disabled, dim: getComputedStyle(document.querySelector("#wfPastCsv")).color !== getComputedStyle(document.querySelector("#wfPastX")).color }));
    ok(quiet.off && quiet.dim, "a quiet session dims it again (" + JSON.stringify(quiet) + ")");
    await w.ctx.close();
  }

  for (const [status, abort, why] of [[404, false, "It is closed for this account."], [500, false, "HTTP 500."], [200, false, "The answer was unreadable."], [503, false, "The store did not answer."], [0, true, "No connection."]]) {
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, rec: null });
    w.state.recStatus = status;
    w.state.recAbort = abort;
    w.state.days = null;
    w.state.daysStatus = status;
    w.state.daysAbort = abort;
    await w.page.waitForSelector("#wfTabs .ui-seg-i");
    await w.page.click("#wfTabs .ui-seg-i:nth-of-type(4)");
    await w.page.waitForFunction(() => /The record could not be read\./.test((document.querySelector("#wfRecord") || {}).textContent || ""), null, { timeout: 8000 });
    ok((await recordOf(w.page)).msg === "The record could not be read. " + why + " Retry", "CAUSE " + (abort ? "abort" : status) + ": the record says " + why + " (" + (await recordOf(w.page)).msg + ")");
    await w.page.click("#wfPastBtn");
    await w.page.waitForFunction(() => /The kept sessions could not be read\./.test(document.querySelector("#wfPastB").textContent), null, { timeout: 8000 });
    ok(await w.page.evaluate(() => document.querySelector("#wfPastB .wf-pmsg").textContent) === "The kept sessions could not be read. " + why + " Retry", "and so do the kept sessions: " + why);
    await w.ctx.close();
  }

  {
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, days: null });
    await w.page.click("#wfPastBtn");
    await w.page.waitForFunction(() => /The kept sessions could not be read\./.test(document.querySelector("#wfPastB").textContent));
    w.state.days = DAYS;
    await w.page.click("#wfPastB .wf-pmsg .link");
    await w.page.waitForSelector("#wfPastDlg .wf-pc", { timeout: 8000 });
    ok(true, "UNREADABLE: a list that cannot be read says so, and Retry reads it");
    await w.ctx.close();
  }

  const src = fs.readFileSync(path.join(ROOT, "assets/js/flows-waterfall-past.js"), "utf8");
  const PLANTS = [
    ["strong time from the first print", ['"first " + clock(c.first) + ", strong " + clock(c.ss) + " TRT"', '"first " + clock(c.first) + ", strong " + clock(c.first) + " TRT"']],
    ["the CSV premium in cents", ['get: (c) => (finite(c.pc) ? c.pc / 100 : null)', 'get: (c) => (finite(c.pc) ? c.pc : null)']],
    ["notes dropped", ["if (c.note && typeof c.note.text === \"string\" && c.note.text) {", "if (false) {"]],
    ["the oldest session chosen", ["pick(S.sel && S.days.some((d) => d.session === S.sel) ? S.sel : S.days[0].session)", "pick(S.days[S.days.length - 1].session)"]],
    ["a failed session read as empty", ["() => { S.docs.set(day, null); }", "() => { S.docs.set(day, { status: \"ok\", session: day, clusters: [], levels: {} }); }"]],
    ["times in UTC", ["const d = new Date(ms + TRT_MS);", "const d = new Date(ms);"]],
    ["the cut not said", ["if (finite(doc.cut) && doc.cut > 0)", "if (false)"]],
    ["calls and puts swapped", ['const name = c.t + " " + (c.r === "c" ? "calls" : "puts");', 'const name = c.t + " " + (c.r === "c" ? "puts" : "calls");']],
    ["the band switch ignored", ["const band = BANDS[S.band][0];", 'const band = "all";']],
    ["a sketch read as a rate", ["const thin = body.sessions < body.minSessions ?", "const thin = false ?"]],
    ["a failed record read as empty", ["}, (e) => { S.rec = null; S.recWhy = \" \" + whyOf(e); })", "}, () => { S.rec = { v: 1, sessions: 0, through: null, minSessions: 10, cells: [] }; S.recAt = Date.now(); })"]],
    ["an outcome line unsigned", ['label.toLowerCase() + " " + moves(c.out[k])', 'label.toLowerCase() + " " + moves(Math.abs(c.out[k]))']],
    ["any range marked clear", ["const clear = (ci, at) => Array.isArray(ci) && (ci[0] > at || ci[1] < at);", "const clear = (ci, at) => Array.isArray(ci);"]],
    ["the debrief dropped", ['const d = doc.debrief && typeof doc.debrief.text === "string" && doc.debrief.text ? doc.debrief : null;', "const d = null;"]],
    ["the measure switch ignored", ["const c = cell && S.measure === 0 ? cell.beyond || null : cell;", "const c = cell;"]],
    ["the beyond line from the raw moves", ['label.toLowerCase() + " " + moves(c.outB[k])', 'label.toLowerCase() + " " + moves(c.out[k])']],
    ["the beyond column from the raw move", ["get: (c) => (c.outB && finite(c.outB[0]) ? c.outB[0] : null)", "get: (c) => (c.out && finite(c.out[0]) ? c.out[0] : null)"]],
    ["the price when strong from the best print's score", ["get: (c) => (finite(c.ssp) ? c.ssp : null)", "get: (c) => (finite(c.top) ? c.top : null)"]],
    ["the best print's score shown as its strike", ['" · " + strike(c.bk) : "")', '" · " + strike(c.top) : "")']],
    ["the CSV's strike column from the best print's score", ["get: (c) => (finite(c.bk) && c.bk > 0 ? c.bk : null) }", "get: (c) => (finite(c.top) ? c.top : null) }"]],
    ["the kept sessions' Retry loses focus", ["{ body.replaceChildren(S.why ? msg(\"The kept sessions could not be read. \" + S.why, load) : msg(\"Reading the kept sessions…\")); keep(body, had); return; }", "{ body.replaceChildren(S.why ? msg(\"The kept sessions could not be read. \" + S.why, load) : msg(\"Reading the kept sessions…\")); return; }"]],
    ["the kept sessions' list takes no focus after a Retry", ["    } else keep(body, had);", "    }"]],
    ["Retry loses focus after the second failure", ["record(host, true); })); keep(host, had); return; }", "record(host, true); })); return; }"]],
    ["the cause dropped on the record", ['S.recWhy = " " + whyOf(e);', 'S.recWhy = "";']],
    ["an unreadable answer read as no connection", ['shape: "The answer was unreadable."', 'shape: "No connection."']],
    ["every status read as no connection", ["return WHYS[m] ||", 'return "" ||']],
    ["the kept sessions' cause dropped", ["(e) => { S.why = whyOf(e); paint(); }", '(e) => { S.why = "failed"; paint(); }']],
    ["a repeat failure not said", ["(S.again ? \" Still failing.\" : \"\")", "\"\""]],
    ["the repeat flag never set", ["S.again = again === true;", "S.again = false;"]],
  ];
  {
    const css = fs.readFileSync(path.join(ROOT, "assets/css/flows-waterfall.css"), "utf8");
    const rule = ".wf-dlg .link:disabled { color: var(--label-3); cursor: default; }\n";
    ok(css.split(rule).length === 2, "the planted build 'no disabled look' changes its file exactly once");
    planted++;
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, days: { v: 1, days: [] }, served: { "/assets/css/flows-waterfall.css": css.replace(rule, "") } });
    await w.page.click("#wfPastBtn");
    await w.page.waitForFunction(() => /No session is kept yet/.test(document.querySelector("#wfPastB").textContent));
    const look = await w.page.evaluate(() => getComputedStyle(document.querySelector("#wfPastCsv")).cursor);
    ok(look !== "default", "PLANTED: a dead download that looks live must fail the disabled look");
    await w.ctx.close();
  }
  const page = fs.readFileSync(path.join(ROOT, "assets/js/flows-waterfall.js"), "utf8");
  const PAGE_PLANTS = [
    ["the debrief never shown on the strip", ['const brief = !fresh && b && b.debrief &&', "const brief = false && b && b.debrief &&"]],
  ];
  const FRESH_PLANTS = [
    ["the debrief held over a fresh read", ['const brief = !fresh && b && b.debrief &&', "const brief = b && b.debrief &&"]],
    ["an older session's debrief over a later read", ["(!b.session || b.debrief.session >= b.session) ? b.debrief : null;", "true ? b.debrief : null;"]],
  ];
  planted += PLANTS.length + PAGE_PLANTS.length + FRESH_PLANTS.length;
  for (const [title, [from, to]] of PLANTS) {
    ok(src.split(from).length === 2, "the planted build '" + title + "' changes its file exactly once");
    const bad = await battery(browser, { [KEEPER_PATH]: INERT_SOURCE, "/assets/js/flows-waterfall-past.js": src.replace(from, to) });
    ok(bad.length > 0, "PLANTED: " + title + " must fail the battery");
  }
  for (const [title, [from, to]] of PAGE_PLANTS) {
    ok(page.split(from).length === 2, "the planted build '" + title + "' changes its file exactly once");
    const bad = await battery(browser, { [KEEPER_PATH]: INERT_SOURCE, "/assets/js/flows-waterfall.js": page.replace(from, to) });
    ok(bad.length > 0, "PLANTED: " + title + " must fail the battery");
  }
  for (const [title, [from, to]] of FRESH_PLANTS) {
    ok(page.split(from).length === 2, "the planted build '" + title + "' changes its file exactly once");
    const bad = await freshBattery(browser, { [KEEPER_PATH]: INERT_SOURCE, "/assets/js/flows-waterfall.js": page.replace(from, to) });
    ok(bad.length > 0, "PLANTED: " + title + " must fail the strip's check");
  }
} finally {
  await browser.close();
}

console.log("flows-fall-past-render: " + checks + " checks; " + planted + " planted wrong builds fail");
