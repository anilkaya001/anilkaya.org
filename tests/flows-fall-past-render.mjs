import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { chromium } from "playwright";
import { openWaterfall, ROOT } from "./lib/waterfall-world.mjs";
import { compactDp, formatScaled } from "../shared/flows-display-round.js";
import { FALL_FUNNEL } from "../shared/flows-fall.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { clock } from "../shared/flows-time.js";
import { KEEPER_PATH, INERT_SOURCE } from "./lib/inert-keeper.mjs";

let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const M = "\u2212";
const X = "\u00d7";

const CLOSE = Date.parse("2026-12-04T21:00:00Z");
const MIN = 60000;
const money = (cents) => formatScaled(cents / 100, compactDp, "$");
const hms = (ms) => clock(ms).replace(" TRT", "") + ":" + String(new Date(ms).getUTCSeconds()).padStart(2, "0");
const hm = (ms) => clock(ms).replace(" TRT", "");
const int = (n) => n.toLocaleString("en-US");

const C = (o) => ({ id: "SYX101|c|2026-12-18", t: "SYX101", r: "c", e: "2026-12-18", s: 80, top: 91, bk: 105, n: 3, ct: 1200, pc: 6000000, ks: 2, sw: 1,
  first: CLOSE - 150 * MIN + 7000, last: CLOSE - 100 * MIN + 9000, ss: CLOSE - 120 * MIN + 3000, nb: 0, na: null, note: null, ...o });
const FUNNEL = { unshaped: 3, "other-day": 1, leg: 210000, adjusted: 9000, extended: 6, fund: 430000, small: 380000, "not-bought": 2600, "not-otm": 1500, tenor: 800, seasoned: 300, report: 60, duplicate: 2, pass: 410 };
const LEVELS = { watch: { n: 361, pc: 900000000 }, flag: { n: 40, pc: 400000000 }, strong: { n: 9, pc: 150000000 } };
const DOC = {
  v: 1, session: "2026-12-04", rule: "fall-v1", status: "ok", whole: true, writtenAt: "2026-12-04T21:30:00.000Z",
  funnel: FUNNEL, levels: LEVELS, n: 3, cut: 2, outH: [0, 1],
  debrief: { v: 1, by: "model", text: "3 clusters scored strong on Fri 4 Dec, led by SYX303 calls at $41.0M.", record: "So far 61% (51% to 70%) of 36 strong clusters over 11 sessions moved the flagged way beyond the market by the next close.", at: Date.parse("2026-12-04T21:30:00Z"), model: "m", guard: null },
  clusters: [
    C({ id: "SYX303|c|2027-01-15", t: "SYX303", e: "2027-01-15", s: 91, top: 84, bk: 142.5, n: 5, ks: 3, ct: 900, pc: 410000000, sw: 2, z: 2.36, ivg: -3.21, ivp: 8, ssp: 123.45, out: { 0: 1.42, 1: -0.37 }, outB: { 0: 0.9, 1: -0.52 }, note: { by: "rule", text: "=Five call prints, on three strikes, scored strong.", at: CLOSE - 100 * MIN } }),
    C({ id: "SYX202|p|2026-12-11", t: "SYX202", r: "p", e: "2026-12-11", s: 91, n: 1, ks: 1, ct: 300, pc: 75000000, sw: 0, top: null, bk: null, out: null }),
    C({ note: { by: "model", text: "Three call prints on two strikes, one of them a sweep.", at: CLOSE - 110 * MIN } }),
  ],
};
const DAYS = { v: 1, days: [
  { session: "2026-12-04", n: 3, writtenAt: "2026-12-04T21:30:00.000Z", funnel: FUNNEL, levels: LEVELS },
  { session: "2026-12-03", n: 0, writtenAt: "2026-12-03T21:30:00.000Z", funnel: { small: 900, pass: 0 }, levels: { watch: { n: 0, pc: 0 }, flag: { n: 0, pc: 0 }, strong: { n: 0, pc: 0 } } },
  { session: "2026-12-02", n: 2, writtenAt: "2026-12-02T21:30:00.000Z", funnel: null, levels: null },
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

async function world(browser, { viewport, days = DAYS, served = {}, failDay = "2026-12-02", rec = REC, rail = true, touch = false } = {}) {
  const state = { failDay, days, rec, recStatus: 503, recAbort: false, daysStatus: 503, daysAbort: false };
  const asked = [], recAsked = [];
  const w = await openWaterfall(browser, { viewport, rail, touch, served: { "/api/flows/neuron-live": JSON.stringify(LIVE), ...served }, before: async (page) => {
    page.on("request", (r) => { const u = new URL(r.url()); if (/fall-day/.test(u.pathname)) asked.push(u.pathname + u.search); });
    await page.route("**/api/flows/fall-record", (route) => {
      recAsked.push(1);
      if (state.rec === null && state.recAbort) return route.abort();
      return state.rec === null
        ? route.fulfill({ status: state.recStatus, contentType: "application/json", body: state.recStatus === 200 ? "<html>" : '{"error":{"code":"store_unreadable","message":"x"}}' })
        : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state.rec) });
    });
    await page.route("**/api/flows/fall-days", (route) => {
      if (state.days === null && state.daysAbort) return route.abort();
      return state.days === null
        ? route.fulfill({ status: state.daysStatus, contentType: "application/json", body: state.daysStatus === 200 ? "<html>" : '{"error":{"code":"store_unreadable","message":"x"}}' })
        : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state.days) });
    });
    await page.route("**/api/flows/fall-day?*", (route) => {
      const d = new URL(route.request().url()).searchParams.get("d");
      if (d === state.failDay) return route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"store_unreadable","message":"x"}}' });
      const body = d === "2026-12-04" ? DOC : d === "2026-12-03" ? QUIET : { ...DOC, session: d, clusters: [DOC.clusters[2]], n: 1, cut: 0 };
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    });
  } });
  return { ...w, asked, recAsked, state };
}

const recordOf = (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll("#wfRecord .wf-rr[data-h]")], cell = (r, c) => r.querySelector(c);
  return {
    rows: rows.map((r) => [r.firstElementChild.textContent, cell(r, ".wf-rh").textContent, cell(r, ".wf-rc").textContent, cell(r, ".wf-rm").textContent, cell(r, ".wf-rm").title, cell(r, ".wf-rn").textContent, cell(r, ".wf-rn").title]),
    clear: rows.map((r) => [cell(r, ".wf-rh").classList.contains("is-clear"), cell(r, ".wf-rm").classList.contains("is-clear")]),
    said: (document.querySelector("#wfRecord .wf-rs") || {}).textContent || null,
    how: (document.querySelector("#wfRecord .wf-rs") || {}).title || null,
    msg: (document.querySelector("#wfRecord .wf-hint") || {}).textContent || null,
  };
});

const FRESH_TEXT = "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M, 80% calls.";

async function freshBattery(browser, served = {}) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const now = Date.now();
  const note = (ago) => ({ from: now - ago - 6 * 60000, to: now - ago - 60000, at: now - ago, n: 4, tickers: ["SYX101"], text: FRESH_TEXT, llm: true, model: "m", modelName: "Model M" });
  const strip = async (live) => {
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, rail: false, served: { "/api/flows/neuron-live": JSON.stringify(live), ...served } });
    try {
      await w.page.waitForFunction(() => document.querySelector("#wf").dataset.source === "live" && document.querySelector("#wfLive").dataset.state && document.querySelector("#wfLive").dataset.state !== "pending", null, { timeout: 8000 }).catch(() => {});
      return await w.page.evaluate(() => ({ state: document.querySelector("#wfLive").dataset.state, t: document.querySelector("#wfLiveT").textContent, x: document.querySelector("#wfLiveX").textContent }));
    } finally {
      await w.ctx.close();
    }
  };
  const fresh = await strip({ ...LIVE, status: "ok", session: "2026-12-04", sent: 1, notes: [note(4 * 60000)] });
  want(fresh.state === "live" && fresh.t === "Neuron live read" && fresh.x === FRESH_TEXT, "FRESH: a fresh read keeps the strip from the debrief (" + JSON.stringify(fresh) + ")");
  const next = await strip({ ...LIVE, status: "ok", session: "2026-12-07", sent: 1, notes: [note(3 * 60 * 60000)] });
  want(next.state === "closed" && next.t === "Neuron live read" && next.x === FRESH_TEXT, "NEXT: once a later session has a read, an older debrief is not shown (" + JSON.stringify(next) + ")");
  const none = await strip(LIVE);
  want(none.state === "debrief" && none.t === "Neuron debrief" && none.x === DOC.debrief.text, "NONE: with no read of a later session the live page gives the last debrief (" + JSON.stringify(none) + ")");
  return bad;
}

const figsOf = () => Object.fromEntries([...document.querySelectorAll("#wfDetail .wf-fig")].map((f) => [f.querySelector("dt").textContent, f.querySelector("dd").textContent]));

async function battery(browser, served = {}) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const w = await world(browser, { viewport: { width: 1440, height: 900 }, served });
  const { page } = w;
  try {
    await page.waitForFunction(() => document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length === 3, null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelectorAll("#wfFoot button").length > 0 && document.querySelectorAll("#wfScene .wf-n").length > 0, null, { timeout: 8000 }).catch(() => {});
    const s = await page.evaluate(() => ({
      days: [...document.querySelectorAll(".wf-day")].map((b) => [b.dataset.day, b.querySelector(".wf-day-t").textContent, b.querySelector(".wf-day-n").textContent, b.getAttribute("aria-current")]),
      say: document.getElementById("wfSay").textContent, stamp: document.getElementById("wfStampT").textContent,
      gates: [...document.querySelectorAll("#wfScene .wf-n")].map((t) => t.textContent),
      lit: [...document.querySelectorAll("#wfScene [data-ck]")].map((m) => m.dataset.ck),
      tiles: ["wfPass", "wfFlag", "wfStrong", "wfClu"].map((id) => document.getElementById(id).textContent),
      rows: [...document.querySelectorAll("#wfClusters .lx-tb .lx-tr")].map((r) => [".lx-tk", '[data-k="side"]', '[data-k="e"]', '[data-k="n"]', '[data-k="pc"]', '[data-k="ss"]', '[data-k="o1"]', '[data-k="sc"] .lx-tv'].map((q) => (r.querySelector(q) || {}).textContent)),
      foot: document.getElementById("wfFoot").textContent,
    }));
    want(JSON.stringify(s.days) === JSON.stringify([["2026-12-02", "Dec 2", "2", null], ["2026-12-03", "Dec 3", "0", null], ["2026-12-04", "Dec 4", "3", "true"]]), "SESSIONS: in time order with their strong clusters, the newest shown (" + JSON.stringify(s.days) + ")");
    want(JSON.stringify(w.asked) === JSON.stringify(["/api/flows/fall-days", "/api/flows/fall-day?d=2026-12-04"]), "and only the list and that session are read (" + w.asked.join(",") + ")");
    const read = Object.values(FUNNEL).reduce((a, b) => a + b, 0), stops = [];
    FALL_FUNNEL.reduce((rest, k) => { if (k !== "pass") rest -= FUNNEL[k]; stops.push([k, rest]); return rest; }, read);
    const after = (k) => int(stops.find(([q]) => q === k)[1]);
    want(s.say === "Of " + formatScaled(read, compactDp, "") + " prints on Dec 4, 410 passed and 3 clusters scored strong." && s.stamp === "Stored session", "SENTENCE: the session in one line (" + s.say + " | " + s.stamp + ")");
    want(JSON.stringify(s.gates) === JSON.stringify([int(read), after("extended"), after("fund"), after("small"), after("not-bought"), after("not-otm"), after("tenor"), after("seasoned"), "410", "49", "9"]), "CASCADE: what is left after each gate, then the flagged and the strong (" + s.gates.join(" ") + ")");
    want(JSON.stringify([...s.lit].sort()) === JSON.stringify(DOC.clusters.map((c) => c.id).sort()), "LIGHTS: one for each strong cluster (" + s.lit.join(" ") + ")");
    want(JSON.stringify(s.tiles) === JSON.stringify(["410 \u00b7 " + money(1450000000), "49 \u00b7 " + money(550000000), "9 \u00b7 " + money(150000000), "3"]), "PREMIUM: what passed, was flagged and was strong, and the clusters (" + s.tiles.join(" | ") + ")");
    const c0 = DOC.clusters[0], c1 = DOC.clusters[1], c2 = DOC.clusters[2];
    want(JSON.stringify(s.rows) === JSON.stringify([
      ["SYX303", "\u25b2 Call", "Jan 15", "5", money(c0.pc), hm(c0.ss), M + "0.37" + X, "91"],
      ["SYX202", "\u25bc Put", "Dec 11", "1", money(c1.pc), hm(c1.ss), "\u2014", "91"],
      ["SYX101", "\u25b2 Call", "Dec 18", "3", money(c2.pc), hm(c2.ss), "\u2014", "80"],
    ]), "CLUSTERS: in the archive's order, with side, expiry, prints, premium, when strong in TRT, the last measured close and score (" + JSON.stringify(s.rows) + ")");
    want(s.foot.startsWith("Showing 3 of 3 \u00b7 2 weaker not kept"), "CUT: the clusters not kept are counted (" + s.foot + ")");
    const a = await page.evaluate(() => ({ t: document.getElementById("wfCardT").textContent, meta: document.querySelector("#wfCardH .lx-meta").textContent, go: document.querySelector("#wfCardH .wf-go a").getAttribute("href"), lead: document.querySelector(".wf-dl").textContent,
      out: [...document.querySelectorAll("#wfDetail .wf-out .lx-cell")].map((c) => [c.firstChild.textContent, c.querySelector("b").textContent, c.title]), by: (document.querySelector(".wf-note-by span") || {}).textContent, when: (document.querySelector(".wf-note-by small") || {}).textContent, note: (document.querySelector(".wf-dnnt") || {}).textContent }));
    const f = await page.evaluate(figsOf);
    want(a.t === "SYX303 calls" && a.meta === "Jan 15 \u00b7 $142.5" && a.go === "/flows/ticker/?t=SYX303" && a.lead === "91strong " + hm(c0.ss) + " TRT" + money(c0.pc), "CARD: the strongest cluster opens, its expiry, best strike, score, time and premium (" + JSON.stringify(a) + ")");
    want(f.Prints === "5 at 3 strikes" && f.Contracts === "900" && f.Sweeps === "2" && f.Distance === "2.4 typical moves" && f["IV vs 30-day"] === M + "3.2 pts" && f["IV percentile"] === "8" && f["Stock then"] === "$123.45" && f["First print"] === hm(c0.first) + " TRT" && f["Headlines before"] === "none", "FIGURES: the best print against the name's own past, the stock then, the first print in TRT (" + JSON.stringify(f) + ")");
    want(JSON.stringify(a.out) === JSON.stringify([["By the close", "+1.42" + X, "+1.42 typical moves; +0.90 beyond the market"], ["Next close", M + "0.37" + X, M + "0.37 typical moves; " + M + "0.52 beyond the market"], ["Fifth close", "\u2014", "This close is not in yet"]]), "OUTCOME: signed the flagged way at each close measured, and beyond the market (" + JSON.stringify(a.out) + ")");
    want(a.by === "Rule" && a.when === "written " + hm(c0.ss) + " TRT, as it turned strong" && a.note === c0.note.text, "NOTE: the rule's note, as text, dated to the moment it was written (" + a.by + ": " + a.note + ")");
    await page.click("#wfClusters .lx-tb .lx-tr:nth-child(2) .lx-go");
    await page.waitForFunction(() => document.getElementById("wfCardT").textContent === "SYX202 puts", null, { timeout: 4000 }).catch(() => {});
    const b = await page.evaluate(() => ({ t: document.getElementById("wfCardT").textContent, meta: document.querySelector("#wfCardH .lx-meta").textContent, none: (document.querySelector("#wfDetail .wf-out-n") || {}).textContent, note: !!document.querySelector("#wfDetail .wf-note"), on: document.querySelectorAll("#wfScene .wf-over circle").length }));
    const fb = await page.evaluate(figsOf);
    want(b.t === "SYX202 puts" && b.meta === "Dec 11" && b.none === "Not measured: no price or typical move." && b.note === false && b.on === 1 && fb.Distance === "\u2014 no typical day" && fb["IV percentile"] === "\u2014 not known" && fb["Stock then"] === "\u2014" && fb.Sweeps === "none", "ABSENT: a put with no strike, norm, price or note says so and is ringed in the picture (" + JSON.stringify([b, fb]) + ")");
    await page.click("#wfClusters .lx-tb .lx-tr:nth-child(3) .lx-go");
    await page.waitForFunction(() => document.getElementById("wfCardT").textContent === "SYX101 calls", null, { timeout: 4000 }).catch(() => {});
    want(await page.evaluate(() => (document.querySelector(".wf-note-by span") || {}).textContent) === "Neuron", "the Neuron's note is marked as the Neuron's");

    const strip = await page.evaluate(() => ({ state: document.querySelector("#wfLive").dataset.state, t: document.querySelector("#wfLiveT").textContent, at: document.querySelector("#wfLiveAt").textContent, x: document.querySelector("#wfLiveX").textContent, title: document.querySelector("#wfLiveX").title, more: document.querySelector("#wfLiveMore").textContent, off: document.querySelector("#wfLiveMore").disabled }));
    want(strip.state === "debrief" && strip.t === "Neuron debrief" && strip.at === "" && strip.x === DOC.debrief.text, "DEBRIEF: the session's own debrief, under the session the page already names (" + JSON.stringify(strip) + ")");
    want(strip.title.startsWith("Model wording") && strip.title.endsWith(DOC.debrief.record) && strip.more === "Whole debrief" && strip.off === false, "with its source and the record in its title (" + strip.title + ")");
    await page.click("#wfLiveMore");
    await page.waitForSelector("#wfLiveDlg[open] .wf-lv1", { timeout: 8000 }).catch(() => {});
    const dlg = await page.evaluate(() => ({ h: document.querySelector("#wfLiveDlgT").textContent, first: (document.querySelector("#wfLiveList .wf-lv1") || {}).textContent || "" }));
    want(dlg.h === "The Neuron's debrief and reads" && dlg.first.includes(DOC.debrief.text) && dlg.first.includes(DOC.debrief.record), "and whole in its dialog (" + JSON.stringify(dlg) + ")");
    await page.evaluate(() => document.querySelector("#wfLiveDlg").close());

    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click('#wfFoot button[title^="Download"]')]);
    const file = fs.readFileSync(await dl.path(), "utf8");
    want(dl.suggestedFilename() === "waterfall-2026-12-04.csv", "CSV: named for the session (" + dl.suggestedFilename() + ")");
    const lines = file.split("\r\n");
    want(lines[0] === "\ufeffSession,Ticker,Right,Expiry,Best print's strike ($),Score (of 100),Best print's score (of 100),Prints,Strikes,Contracts,Premium ($),Sweeps,Best strike's distance (typical moves),Best print's IV less 30-day IV (points),30-day IV percentile (of 100),First print (TRT),Strong from (TRT),Stock price when strong ($),Flagged-way move by the close (typical moves),Flagged-way move to the next close (typical moves),Flagged-way move to the fifth close (typical moves),Beyond the market by the close (typical moves),Beyond the market to the next close (typical moves),Beyond the market to the fifth close (typical moves),Last print (TRT),Note,Note by", "with a byte order mark and a header that names each unit (" + JSON.stringify(lines[0]) + ")");
    want(lines[1] === ["2026-12-04", "SYX303", "call", "2027-01-15", "142.5", "91", "84", "5", "3", "900", "4100000", "2", "2.36", "-3.21", "8", hms(c0.first), hms(c0.ss), "123.45", "1.42", "-0.37", "", "0.9", "-0.52", "", hms(c0.last), "\"'=Five call prints, on three strikes, scored strong.\"", "rule"].join(","), "a row of figures, the premium in dollars, times to the second in TRT, a note quoted and defanged (" + lines[1] + ")");
    want(lines[2].startsWith("2026-12-04,SYX202,put,2026-12-11,,91,,1,1,300,750000,0,,,,") && lines[2].endsWith(",,") && lines[2].split(",")[17] === "" && lines[2].split(",").slice(18, 24).join("") === "" && lines[2].split(",").length === 27, "what is absent is an empty cell, never zero (" + lines[2] + ")");
    want(lines[3].endsWith(",\"Three call prints on two strikes, one of them a sweep.\",Neuron"), "the Neuron's note by name (" + lines[3] + ")");
    want(/^Source: the Waterfall's rule fall-v1 over the feed's option prints; times in TRT; as of 2026-12-04/.test(lines[4]) && /^Exported \d{4}-\d{2}-\d{2} \d{2}:\d{2} TRT \(/.test(lines[5]), "and the source and export time in TRT (" + lines[4] + " | " + lines[5] + ")");

    await page.focus("#wfScene");
    const said = async (key) => { await page.keyboard.press(key); return page.evaluate(() => document.getElementById("wfSceneSaid").textContent); };
    const r0 = await said("ArrowRight"), r1 = await said("ArrowRight"), rz = await said("End");
    want(r0 === "Read: " + int(read) + " prints read, every one the feed sent" && r1.startsWith("Single leg: " + after("extended") + " left, 79% of all \u00b7 219,010 were"), "PICTURE KEYS: the arrow keys read each gate (" + r0 + " | " + r1 + ")");
    want(rz === "SYX101 calls Dec 18 \u00b7 " + money(c2.pc) + " in 3 prints \u00b7 score 80 \u00b7 strong " + hm(c2.ss) + " TRT", "and each light, to the last (" + rz + ")");
    await page.keyboard.press("Home");
    await page.evaluate(() => document.activeElement.blur());

    await page.click('.wf-day[data-day="2026-12-03"]');
    await page.waitForFunction(() => /No cluster scored strong/.test(document.querySelector("#wfEmpty").textContent), null, { timeout: 5000 });
    want(await page.evaluate(() => document.querySelectorAll("#wfFoot button").length === 0 && !document.getElementById("wfEmpty").hidden), "QUIET: a session with no strong cluster says so and offers no download");
    await page.click('.wf-day[data-day="2026-12-02"]');
    await page.waitForFunction(() => /Dec 2 could not be read\./.test(document.querySelector("#wfEmpty").textContent), null, { timeout: 5000 });
    want(/gates were not kept/.test(await page.evaluate(() => document.getElementById("wfSay").textContent)), "a session kept without gates says so, never zeros");
    w.state.failDay = null;
    await page.focus("#wfEmpty button");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length === 1, null, { timeout: 5000 });
    want(await page.evaluate(() => !!document.activeElement && document.activeElement.dataset.day === "2026-12-02"), "FAILED: a session that fails to read says so, Retry reads it again and the focus is on its day");
    await page.focus('.wf-day[data-day="2026-12-02"]');
    await page.keyboard.press("ArrowRight");
    want(await page.evaluate(() => document.activeElement && document.activeElement.dataset.day) === "2026-12-03", "KEYS: the arrow keys move between sessions");
    await page.keyboard.press("End");
    want(await page.evaluate(() => document.activeElement && document.activeElement.dataset.day) === "2026-12-04", "and End to the last");

    await page.waitForSelector("#wfRecord .wf-rr[data-h]", { timeout: 8000 });
    const rb = await recordOf(page), range = (a, b) => "95% range " + a + X + " to " + b + X + " typical moves, by session";
    want(JSON.stringify(rb.rows) === JSON.stringify([
      ["By the close", "55%", "44% to 66%", "+0.12" + X, range(M + "0.14", "+0.38"), "40", "12 sessions"],
      ["Next close", "61%", "51% to 70%", "+0.26" + X, range("+0.04", "+0.48"), "38", "11 sessions"],
      ["Fifth close", "\u2014", "\u2014", "\u2014", "No range under two sessions", "\u2014", "No strong cluster measured yet"],
    ]), "BEYOND: the record opens beyond the market's own move when it is measured (" + JSON.stringify(rb.rows) + ")");
    want(rb.said === "12 sessions to Dec 4." && rb.how === "Each move less its beta times the market fund's move", "and says what it takes out (" + rb.said + " | " + rb.how + ")");
    await page.click('#wfRecM [aria-label="Measure"] .ui-seg-i:nth-of-type(1)');
    await page.waitForFunction(() => (document.querySelector("#wfRecord .wf-rh") || {}).textContent === "58%", null, { timeout: 4000 }).catch(() => {});
    const r = await recordOf(page);
    want(JSON.stringify(r.rows.map((x) => x.slice(0, 4))) === JSON.stringify([["By the close", "58%", "49% to 67%", "+0.21" + X], ["Next close", "62%", "52% to 71%", "+0.31" + X], ["Fifth close", "\u2014", "\u2014", "\u2014"]]), "RAW: each horizon's share the flagged way with its range and the mean move (" + JSON.stringify(r.rows) + ")");
    want(JSON.stringify(r.clear) === JSON.stringify([[false, false], [true, true], [false, false]]), "a range that excludes even odds or no move is marked (" + JSON.stringify(r.clear) + ")");
    want(r.how === "Not adjusted for the market's own move", "and the raw measure says what it is not (" + r.how + ")");
    await page.click('#wfRecM [aria-label="Score"] .ui-seg-i:nth-of-type(4)');
    await page.waitForFunction(() => (document.querySelector("#wfRecord .wf-rh") || {}).textContent === "33%", null, { timeout: 4000 }).catch(() => {});
    const r90 = await recordOf(page);
    want(JSON.stringify(r90.rows.map((x) => x.slice(0, 4).concat(x[5]))) === JSON.stringify([["By the close", "33%", "12% to 65%", M + "0.40" + X, "9"], ["Next close", "100%", "\u2014", "+0.90" + X, "1"], ["Fifth close", "\u2014", "\u2014", "\u2014", "\u2014"]]), "BANDS: the 90s, with no range under two sessions (" + JSON.stringify(r90.rows) + ")");
    want(w.recAsked.length === 1, "and the record is read once (" + w.recAsked.length + ")");

    const w2 = await world(browser, { viewport: { width: 1440, height: 820 }, served, rec: null });
    try {
      await w2.page.waitForFunction(() => /The record could not be read\./.test(document.querySelector("#wfRecord").textContent), null, { timeout: 8000 });
      const first = await recordOf(w2.page);
      want(first.rows.length === 0 && first.msg === "The record could not be read. The store did not answer. Retry", "CAUSE: a record that cannot be read says what failed and draws no table (" + first.msg + ")");
      await w2.page.focus("#wfRecord .wf-hint .ui-more");
      await w2.page.keyboard.press("Enter");
      await w2.page.waitForFunction(() => /Still failing\./.test(document.querySelector("#wfRecord").textContent), null, { timeout: 8000 });
      want(await w2.page.evaluate(() => !!document.activeElement && document.activeElement.matches("#wfRecord .wf-hint .ui-more")), "FOCUS: after Retry fails again focus is on the new Retry and the line says it is a repeat");
      want((await recordOf(w2.page)).msg === "The record could not be read. The store did not answer. Still failing. Retry", "and keeps the cause (" + (await recordOf(w2.page)).msg + ")");
      w2.state.rec = { ...REC, sessions: 4 };
      await w2.page.click("#wfRecord .wf-hint .ui-more");
      await w2.page.waitForSelector("#wfRecord .wf-rs", { timeout: 8000 });
      want((await recordOf(w2.page)).said === "4 sessions to Dec 4. Under 10 is a sketch, not a rate.", "THIN: Retry reads it, and under ten sessions it is a sketch (" + (await recordOf(w2.page)).said + ")");
    } finally {
      await w2.ctx.close();
    }
    const w3 = await world(browser, { viewport: { width: 1440, height: 820 }, served, days: null });
    try {
      const say = () => w3.page.evaluate(() => document.getElementById("wfSay").textContent);
      await w3.page.waitForFunction(() => /could not be read/.test(document.getElementById("wfSay").textContent), null, { timeout: 8000 });
      want(await say() === "The stored sessions could not be read. The store did not answer. Retry", "CAUSE: the stored sessions say what failed (" + await say() + ")");
      w3.state.daysStatus = 200;
      await w3.page.focus("#wfSay button");
      await w3.page.keyboard.press("Enter");
      await w3.page.waitForFunction(() => /unreadable/.test(document.getElementById("wfSay").textContent), null, { timeout: 8000 });
      want(await say() === "The stored sessions could not be read. The answer was unreadable. Retry" && await w3.page.evaluate(() => document.activeElement.matches("#wfSay button")), "an answer that is not JSON is unreadable, not a lost connection, and the focus stays on Retry (" + await say() + ")");
      w3.state.days = DAYS;
      await w3.page.keyboard.press("Enter");
      await w3.page.waitForFunction(() => document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length === 3, null, { timeout: 8000 });
      want(await w3.page.evaluate(() => document.activeElement.dataset.day) === "2026-12-04", "FOCUS: after Retry the focus is on the session that was read");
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

const SCENE_SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-lux-fall.js"), "utf8");
function sceneBattery(src) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const box = {};
  try { vm.runInNewContext(src, { globalThis: box, Math, Number, Object, Array, Set, Map }); } catch (e) { return ["threw " + e.message]; }
  const T = box.__FallSceneTest, plain = (x) => JSON.parse(JSON.stringify(x));
  let seed = 9;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 200; k++) {
    const funnel = Object.fromEntries(FALL_FUNNEL.map((g) => [g, Math.floor(Math.pow(10, r() * 6)) - 1]));
    const flag = Math.floor(r() * (funnel.pass + 1)), strong = Math.floor(r() * (flag + 1));
    const levels = { watch: { n: funnel.pass - flag, pc: 3000 }, flag: { n: flag - strong, pc: 200 }, strong: { n: strong, pc: 10 } };
    const c = plain(T.cascade(funnel, levels));
    if (!c) { want(Object.values(funnel).every((v) => v === 0), "no cascade for a session with prints"); continue; }
    want(c.read === Object.values(funnel).reduce((a, b) => a + b, 0), "read is every print once");
    want(c.rows[0].n === c.read && c.rows[0].out === 0, "the first ledge is every print");
    want(c.rows.every((x, i) => i === 0 || (x.n <= c.rows[i - 1].n && x.n === c.rows[i - 1].n - x.out)), "each ledge is the one before it less what stopped");
    want(c.rows[8].n === funnel.pass && c.rows[9].n === flag && c.rows[10].n === strong, "passed, flagged and strong are the rule's own counts");
    want(c.rows[8].pc === 3210 && c.rows[9].pc === 210 && c.rows[10].pc === 10, "with their premium");
    const live = plain(T.survivors(c.rows.map((x) => x.n), T.LINES));
    const odd = plain(T.survivors([100000, 40, 9000, 0, 5], T.LINES));
    if (!(odd[2] <= odd[1] && odd[3] === 0 && odd[4] === 0)) bad.push("a thread that has fallen comes back: " + odd.join(" "));
    want(live[0] === T.LINES && live.every((v, i) => (i === 0 || v <= live[i - 1]) && (c.rows[i].n > 0 ? v >= 1 : v === 0)), "threads never grow, and a ledge with prints keeps at least one");
  }
  want(plain(T.STEPS.flatMap((g) => g.out).concat("pass").sort()).join() === [...FALL_FUNNEL].sort().join(), "every gate of the rule is one ledge's, once");
  want(T.cascade(null, null) === null && T.cascade({}, null) === null, "no gates, no cascade");
  want(plain(T.cascade({ small: 5, pass: 5 }, null).rows).length === 9, "without the levels the cascade ends at what passed");
  want(T.share(1000, 1e6) === 0.5 && T.share(1, 1e6) === 0 && T.share(0, 1e6) === 0, "height is the logarithm of the count over the top's");
  const axis = (v, day) => Math.floor((v + 108e5 - Date.parse(day + "T00:00:00Z")) / 6e4), day = "2026-12-04", open = easternInstant(day, 570);
  const L = (o) => ({ ck: "A", t: "SYX1", r: "c", s: 85, pc: 5, ss: open + 195 * MIN, last: open, ...o });
  const lights = plain(T.lightsOf([L({}), L({ ck: "B", s: 69 }), L({ ck: "C", s: 100, ss: open + 390 * MIN }), L({ ck: "D", s: 70, ss: null, last: open }), null], day, axis, axis(open, day)));
  want(lights.map((q) => [q.ck, q.u, q.v]).join("|") === [["A", 0.5, 0.5], ["C", 1, 1], ["D", 0, 0]].join("|"), "a light stands at its time and score, and none under seventy (" + JSON.stringify(lights.map((q) => [q.ck, q.u, q.v])) + ")");
  let first = 0, last = 0;
  for (let k = 0; k < 60; k++) {
    const items = Array.from({ length: 24 }, (_, i) => ({ id: i, x: 20 + r() * 460, y: 20 + r() * 180, r: 3 + r() * 6, rank: i, text: "SYX" + i, width: 30 + r() * 30 }));
    const put = plain(T.placeLabels(items, { x: 0, y: 0, w: 500, h: 220 })), boxes = put.map((q) => { const it = items[q.id], x = q.anchor === "start" ? q.x : q.anchor === "end" ? q.x - it.width : q.x - it.width / 2; return { x, y: q.y - 10, w: it.width, h: 12, id: q.id }; });
    want(put.length > 4, "labels are placed");
    first += put.some((q) => q.id === 0) ? 1 : 0;
    last += put.some((q) => q.id === 23) ? 1 : 0;
    want(boxes.every((p, i) => p.x >= -0.01 && p.x + p.w <= 500.01 && boxes.every((q, j) => i === j || p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y)), "no label crosses another or the edge");
    want(boxes.every((p) => items.every((q) => q.id === p.id || p.x + p.w <= q.x - q.r || q.x + q.r <= p.x || p.y + p.h <= q.y - q.r || q.y + q.r <= p.y)), "nor another light");
  }
  want(first >= 50 && first > last + 6, "the first in rank is placed before the last (" + first + " against " + last + " of 60)");
  return [...new Set(bad)];
}

const still = (page) => page.evaluate(() => Promise.all(document.getAnimations({ subtree: true }).filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
try {
  deep(sceneBattery(SCENE_SRC), [], "THE PICTURE'S ARITHMETIC: ledges, threads, heights, lights and labels");
  deep(await battery(browser), [], "THE STORED SESSIONS: the newest stands in the closed market's place, its picture, clusters, card, debrief, CSV, record, quiet and failed sessions, the keys");
  deep(await freshBattery(browser), [], "THE NEURON'S PANE on a live page: a fresh read, or any read of a later session, takes it back from the debrief");

  {
    const w = await world(browser, { viewport: { width: 390, height: 844 }, touch: true });
    await w.page.waitForFunction(() => document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length === 3, null, { timeout: 8000 });
    const m = await w.page.evaluate(() => {
      const tops = [...document.querySelectorAll(".wf-day")].map((b) => b.getBoundingClientRect());
      return { row: tops.every((r) => Math.abs(r.top - tops[0].top) < 1), tall: Math.min(...tops.map((r) => r.height)), over: document.documentElement.scrollWidth - innerWidth, rows: Math.min(...[...document.querySelectorAll("#wfClusters .lx-tb .lx-tr")].map((r) => r.getBoundingClientRect().height)), scene: document.getElementById("wfScene").dataset.tall };
    });
    ok(m.row && m.tall >= 44 && m.rows >= 44 && m.over <= 0 && m.scene === "1", "PHONE: sessions in one row of 44 px targets, 44 px rows, the cascade falls down the screen and nothing runs sideways (" + JSON.stringify(m) + ")");
    await w.page.tap("#wfClusters .lx-tb .lx-tr:nth-child(1) .lx-go");
    await w.page.waitForSelector("#wfCardDlg[open] .wf-fig", { timeout: 5000 });
    await still(w.page);
    ok(await w.page.evaluate(() => document.getElementById("wfCardT").textContent === "SYX303 calls" && Math.abs(document.getElementById("wfCardDlg").getBoundingClientRect().bottom - innerHeight) < 1.5), "and a tap on a row opens its card from the bottom");
    await w.ctx.close();
  }

  {
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, days: { v: 1, days: [] } });
    await w.page.waitForFunction(() => document.getElementById("wf").dataset.source === "none" && !/^Connecting/.test(document.getElementById("wfSay").textContent), null, { timeout: 15000 });
    const e = await w.page.evaluate(() => ({ say: document.getElementById("wfSay").textContent, hero: getComputedStyle(document.getElementById("wfHero")).display, days: document.getElementById("wfDays").hidden }));
    deep(e, { say: "The live rail is not open to this account.", hero: "none", days: true }, "EMPTY: with no stored session and no rail the page says why and draws no empty picture");
    await w.ctx.close();
  }

  for (const [status, abort, why, whyDays] of [[404, false, "It is closed for this account.", "They are closed for this account."], [500, false, "HTTP 500."], [200, false, "The answer was unreadable."], [0, true, "No connection."]]) {
    const w = await world(browser, { viewport: { width: 1440, height: 820 }, rec: null, days: null });
    Object.assign(w.state, { recStatus: status, recAbort: abort, daysStatus: status, daysAbort: abort });
    await w.page.reload();
    await w.page.waitForFunction(() => /The record could not be read\./.test((document.querySelector("#wfRecord") || {}).textContent || "") && /could not be read/.test(document.getElementById("wfSay").textContent), null, { timeout: 8000 });
    ok((await recordOf(w.page)).msg === "The record could not be read. " + why + " Retry", "CAUSE " + (abort ? "abort" : status) + ": the record says " + why + " (" + (await recordOf(w.page)).msg + ")");
    const say = await w.page.evaluate(() => document.getElementById("wfSay").textContent);
    ok(say === "The stored sessions could not be read. " + (whyDays || why) + " Retry", "and so do the stored sessions: " + say);
    await w.ctx.close();
  }

  const past = fs.readFileSync(path.join(ROOT, "assets/js/flows-waterfall-past.js"), "utf8");
  const page = fs.readFileSync(path.join(ROOT, "assets/js/flows-waterfall.js"), "utf8");
  const PAST = "/assets/js/flows-waterfall-past.js", PAGE = "/assets/js/flows-waterfall.js";
  const PLANTS = [
    ["the CSV premium in cents", PAST, "get: (c) => (finite(c.pc) ? c.pc / 100 : null)", "get: (c) => (finite(c.pc) ? c.pc : null)"],
    ["times in UTC", PAST, "const d = new Date(ms + TRT_MS);", "const d = new Date(ms);"],
    ["the band switch ignored", PAST, "x.band === BANDS[S.band][0]", 'x.band === "all"'],
    ["a sketch read as a rate", PAST, "(body.sessions < body.minSessions ?", "(false ?"],
    ["a failed record read as empty", PAST, "}, (e) => { S.rec = null; S.why = whyOf(e); })", "}, () => { S.rec = { v: 1, sessions: 0, through: null, minSessions: 10, cells: [] }; S.at = Date.now(); })"],
    ["any range marked clear", PAST, "const clear = (ci, at) => Array.isArray(ci) && (ci[0] > at || ci[1] < at);", "const clear = (ci, at) => Array.isArray(ci);"],
    ["the measure switch ignored", PAST, 'MEASURES[S.measure][0] === "beyond" ? cell.beyond || null : cell;', "cell;"],
    ["the beyond column from the raw move", PAST, "get: (c) => (c.outB && finite(c.outB[0]) ? c.outB[0] : null)", "get: (c) => (c.out && finite(c.out[0]) ? c.out[0] : null)"],
    ["the price when strong from the best print's score", PAST, "get: (c) => (finite(c.ssp) ? c.ssp : null)", "get: (c) => (finite(c.top) ? c.top : null)"],
    ["the CSV's strike column from the best print's score", PAST, "get: (c) => (finite(c.bk) && c.bk > 0 ? c.bk : null) }", "get: (c) => (finite(c.top) ? c.top : null) }"],
    ["Retry loses focus after the second failure", PAST, "record(host, tools, true))); keep(host, had); return; }", "record(host, tools, true))); return; }"],
    ["the cause dropped on the record", PAST, "S.rec = null; S.why = whyOf(e);", 'S.rec = null; S.why = "";'],
    ["an unreadable answer read as no connection", PAGE, 'shape: "The answer was unreadable."', 'shape: "No connection."'],
    ["every status read as no connection", PAST, "return WHYS[m] ||", 'return "" ||'],
    ["a repeat failure not said", PAST, '(S.again ? " Still failing." : "")', '""'],
    ["the repeat flag never set", PAST, "S.again = again === true;", "S.again = false;"],
    ["the record opened on the raw moves", PAST, "S.measure = measured(body) ? 1 : 0;", "S.measure = 0;"],
    ["strong time from the first print", PAGE, '? "strong " + clock(c.ss).slice(0, 5)', '? "strong " + clock(c.first).slice(0, 5)'],
    ["notes dropped", PAGE, '    if (nn) {\n      const box = el("div", "wf-note");', '    if (false) {\n      const box = el("div", "wf-note");'],
    ["the oldest session chosen", PAGE, "|| (S.days || [])[0] || null;", "|| (S.days || []).at(-1) || null;"],
    ["a failed session read as empty", PAGE, "() => { S.docs.set(day, null); }", '() => { S.docs.set(day, { status: "ok", session: day, clusters: [], levels: {} }); }'],
    ["the cut not said", PAGE, "S.cut = src.doc && finite(src.doc.cut) ? src.doc.cut : 0;", "S.cut = 0;"],
    ["calls and puts swapped", PAGE, 'title(c.t + " " + (c.r === "c" ? "calls" : "puts"), c.t,', 'title(c.t + " " + (c.r === "c" ? "puts" : "calls"), c.t,'],
    ["an outcome unsigned", PAGE, 'const fig = el("b", "", v === null ? DASH : F.signed(v, 2) + "\u00d7");', 'const fig = el("b", "", v === null ? DASH : F.px(Math.abs(v), 2) + "\u00d7");'],
    ["the beyond moves from the raw moves", PAGE, "b = done.includes(k) && c.outB && finite(c.outB[k]) ? c.outB[k] : null;", "b = done.includes(k) && c.out && finite(c.out[k]) ? c.out[k] : null;"],
    ["the best print's score shown as its strike", PAGE, '" \u00b7 $" + F.strike(c.bk)', '" \u00b7 $" + F.strike(c.top)'],
    ["the debrief dropped", PAGE, 'return d && typeof d.text === "string" && d.text ? { ...d, session: src.session } : null;', "return null;"],
    ["the stored sessions' cause dropped", PAGE, '"The stored sessions could not be read. " + whyOf(e);', '"The stored sessions could not be read.";'],
    ["Retry loses the focus", PAGE, "    refocus();\n", ""],
    ["the last measured close from the first", PAGE, "return d.includes(5) ? 5 : d.includes(1) ? 1 : d.includes(0) ? 0 : null;", "return d.includes(0) ? 0 : null;"],
    ["a cluster picked but not ringed", PAGE, 'scene.select(viewOf(src) === "clusters" ? S.ck : null);', "scene.select(null);"],
  ];
  const FRESH_PLANTS = [
    ["the debrief never shown on a live page", PAGE, ": !fresh && b && b.debrief &&", ": false && b && b.debrief &&"],
    ["the debrief held over a fresh read", PAGE, ": !fresh && b && b.debrief &&", ": b && b.debrief &&"],
    ["an older session's debrief over a later read", PAGE, "(!b.session || b.debrief.session >= b.session) ? b.debrief : null;", "true ? b.debrief : null;"],
  ];
  const SCENE_PLANTS = [
    ["a gate left out of the cascade", 'out: ["report", "duplicate"]', 'out: ["report"]'],
    ["spread legs counted with the funds", 'out: ["fund"]', 'out: ["fund", "leg"]'],
    ["the ledge drawn before its gate", "left -= out;\n      return { k: g.k, label: g.label, long: g.long || g.label, tiny: g.tiny || g.label, gone: g.gone, n: left, out };", "left -= out;\n      return { k: g.k, label: g.label, long: g.long || g.label, tiny: g.tiny || g.label, gone: g.gone, n: left + out, out };"],
    ["the flagged ledge without the strong", "const n = flag.n + strong.n,", "const n = flag.n,"],
    ["a linear height", "const share = (n, top) => (top > 1 ? logOf(n) / logOf(top) : 0);", "const share = (n, top) => (top > 1 ? n / top : 0);"],
    ["threads that grow back", "(last = Math.min(last, c > 0", "(last = Math.min(lines, c > 0"],
    ["every cluster lit", "if (s === null || s < SCORE_LO) continue;", "if (s === null) continue;"],
    ["a light at its last print", "Number.isFinite(c.ss) ? c.ss : c.last", "c.last"],
    ["labels over labels", "        taken.push(box);\n", ""],
    ["labels over lights", "if (taken.some((t) => t.own !== p.id && hits(t, box))) continue;", "if (taken.some((t) => t.own === undefined && hits(t, box))) continue;"],
  ];
  const source = { [PAST]: past, [PAGE]: page };
  const only = process.env.PLANT ? new RegExp(process.env.PLANT) : null;
  for (const [title, from, to] of SCENE_PLANTS) {
    if (only && !only.test(title)) continue;
    ok(SCENE_SRC.split(from).length === 2, "the planted build '" + title + "' changes its file exactly once");
    ok(sceneBattery(SCENE_SRC.replace(from, to)).length > 0, "PLANTED: " + title + " must fail the picture's arithmetic");
    planted++;
  }
  for (const [list, run, what] of [[PLANTS, battery, "the battery"], [FRESH_PLANTS, freshBattery, "the pane's check"]]) for (const [title, file, from, to] of list) {
    if (only && !only.test(title)) continue;
    ok(source[file].split(from).length === 2, "the planted build '" + title + "' changes its file exactly once");
    const bad = await run(browser, { [KEEPER_PATH]: INERT_SOURCE, [file]: source[file].replace(from, to) });
    ok(bad.length > 0, "PLANTED: " + title + " must fail " + what);
    planted++;
  }
} finally {
  await browser.close();
}

console.log("flows-fall-past-render: " + checks + " checks; " + planted + " planted wrong builds fail");
