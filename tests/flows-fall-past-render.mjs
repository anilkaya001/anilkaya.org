import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { openWaterfall, ROOT } from "./lib/waterfall-world.mjs";
import { compactDp, formatScaled } from "../shared/flows-display-round.js";
import { clock } from "../shared/flows-time.js";

let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const CLOSE = Date.parse("2026-12-04T21:00:00Z");
const MIN = 60000;
const money = (cents) => formatScaled(cents / 100, compactDp, "$");
const hms = (ms) => clock(ms).replace(" TRT", "") + ":" + String(new Date(ms).getUTCSeconds()).padStart(2, "0");
const hm = (ms) => clock(ms).replace(" TRT", "");

const C = (o) => ({ id: "SYX101|c|2026-12-18", t: "SYX101", r: "c", e: "2026-12-18", s: 80, top: 91, n: 3, ct: 1200, pc: 6000000, ks: 2, sw: 1,
  first: CLOSE - 150 * MIN + 7000, last: CLOSE - 100 * MIN + 9000, ss: CLOSE - 120 * MIN + 3000, nb: 0, na: null, note: null, ...o });
const DOC = {
  v: 1, session: "2026-12-04", rule: "fall-v1", status: "ok", whole: true, writtenAt: "2026-12-04T21:30:00.000Z",
  funnel: { pass: 410 }, levels: { watch: { n: 300, pc: 900000000 }, flag: { n: 40, pc: 400000000 }, strong: { n: 9, pc: 150000000 } },
  n: 3, cut: 2,
  clusters: [
    C({ id: "SYX303|c|2027-01-15", t: "SYX303", e: "2027-01-15", s: 91, n: 5, ks: 3, ct: 900, pc: 410000000, sw: 2, z: 2.36, ivg: -3.21, ivp: 8, ssp: 123.45, note: { by: "rule", text: "=Five call prints, on three strikes, scored strong.", at: CLOSE - 100 * MIN } }),
    C({ id: "SYX202|p|2026-12-11", t: "SYX202", r: "p", e: "2026-12-11", s: 91, n: 1, ks: 1, ct: 300, pc: 75000000, sw: 0, top: null }),
    C({ note: { by: "model", text: "Three call prints on two strikes, one of them a sweep.", at: CLOSE - 110 * MIN } }),
  ],
};
const DAYS = { v: 1, days: [
  { session: "2026-12-04", n: 3, writtenAt: "2026-12-04T21:30:00.000Z" },
  { session: "2026-12-03", n: 0, writtenAt: "2026-12-03T21:30:00.000Z" },
  { session: "2026-12-02", n: 2, writtenAt: "2026-12-02T21:30:00.000Z" },
] };
const QUIET = { v: 1, session: "2026-12-03", rule: "fall-v1", status: "ok", whole: true, writtenAt: "2026-12-03T21:30:00.000Z", funnel: {}, levels: { watch: null, flag: null, strong: null }, n: 0, cut: 0, clusters: [] };

async function world(browser, { viewport, days = DAYS, served = {}, failDay = "2026-12-02" } = {}) {
  const w = await openWaterfall(browser, { viewport, served });
  const asked = [];
  const state = { failDay, days };
  w.page.on("request", (r) => { const u = new URL(r.url()); if (/fall-day|flows-waterfall-past|flows-export/.test(u.pathname)) asked.push(u.pathname + u.search); });
  await w.page.route("**/api/flows/fall-days", (route) => (state.days === null
    ? route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"store_unreadable","message":"x"}}' })
    : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state.days) })));
  await w.page.route("**/api/flows/fall-day?*", (route) => {
    const d = new URL(route.request().url()).searchParams.get("d");
    if (d === state.failDay) return route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"store_unreadable","message":"x"}}' });
    const body = d === "2026-12-04" ? DOC : d === "2026-12-03" ? QUIET : { ...DOC, session: d, clusters: [DOC.clusters[2]], n: 1, cut: 0 };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return { ...w, asked, state };
}

async function battery(browser, served = {}) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const w = await world(browser, { viewport: { width: 1440, height: 820 }, served });
  const { page } = w;
  try {
    await page.waitForSelector("#wfPastBtn");
    await page.waitForTimeout(300);
    want(w.asked.length === 0, "OPEN: nothing of the past sessions is fetched before the button is pressed (" + w.asked.join(",") + ")");
    await page.click("#wfPastBtn");
    await page.waitForSelector("#wfPastDlg[open] .wf-pday", { timeout: 8000 });
    await page.waitForSelector("#wfPastDlg .wf-pc", { timeout: 8000 });
    const s = await page.evaluate(() => ({
      days: [...document.querySelectorAll(".wf-pday")].map((b) => [b.querySelector("b").textContent, b.querySelector("span").textContent, b.getAttribute("aria-current")]),
      sum: document.querySelector(".wf-psum").textContent,
      rows: [...document.querySelectorAll(".wf-pc")].map((li) => ({ t: li.querySelector(".wf-pct").textContent, e: li.querySelector(".wf-pce").textContent, s: li.querySelector(".wf-pcs").textContent,
        f: li.querySelector(".wf-pcf").textContent, by: li.querySelector(".wf-pcb") ? li.querySelector(".wf-pcb").textContent : null, n: li.querySelector(".wf-pcn") ? li.querySelector(".wf-pcn").textContent : null, put: li.classList.contains("is-put") })),
      cut: document.querySelector(".wf-pcut") ? document.querySelector(".wf-pcut").textContent : null,
      csv: document.querySelector("#wfPastCsv").disabled,
      css: [...document.styleSheets].some((x) => x.href && x.href.includes("flows-waterfall-past.css")),
    }));
    want(JSON.stringify(s.days) === JSON.stringify([["Fri 4 Dec", "3 strong clusters", "true"], ["Thu 3 Dec", "No strong cluster", null], ["Wed 2 Dec", "2 strong clusters", null]]), "SESSIONS: newest first, named by weekday and date, the newest chosen (" + JSON.stringify(s.days) + ")");
    want(s.sum === "Fri 4 Dec · 9 strong clusters, " + money(150000000) + " · 40 flagged, " + money(400000000) + " · kept " + hm(Date.parse(DOC.writtenAt)) + " TRT", "the session's line: strong, flagged and kept (" + s.sum + ")");
    want(s.rows.length === 3 && s.rows.map((r) => r.t).join("|") === "SYX303 calls|SYX202 puts|SYX101 calls", "CLUSTERS: in the archive's order (" + s.rows.map((r) => r.t).join("|") + ")");
    const a = s.rows[0] || {};
    want(a.e === "Jan 15 · $91" && a.s === "91", "the expiry, top strike and score (" + a.e + ", " + a.s + ")");
    want(a.f === "5 prints · 3 strikes · 900 contracts · " + money(410000000) + " · 2 sweeps · 2.4 typical moves out · −3.2 pts vs 30-day IV · first " + hm(DOC.clusters[0].first) + ", strong " + hm(DOC.clusters[0].ss) + " TRT", "the figures, the best print against the name's own past, first print and strong time in TRT (" + a.f + ")");
    want(a.by === "Rule" && a.n === "Rule=Five call prints, on three strikes, scored strong.", "the rule's note, as text (" + a.n + ")");
    const b = s.rows[1] || {};
    want(b.put === true && b.e === "Dec 11" && b.by === null && b.f.startsWith("1 print · 1 strike · 300 contracts · " + money(75000000)) && !b.f.includes("sweep") && !/typical moves|30-day/.test(b.f), "a put with no top strike, no sweep, no norms and no note (" + b.e + "; " + b.f + ")");
    want((s.rows[2] || {}).by === "Neuron", "the Neuron's note is marked as the Neuron's");
    want(s.cut === "2 weaker clusters were not kept.", "the cut is said (" + s.cut + ")");
    want(s.csv === false && s.css === true, "the download is offered and the dialog's own sheet is loaded");
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("#wfPastCsv")]);
    const file = fs.readFileSync(await dl.path(), "utf8");
    want(dl.suggestedFilename() === "waterfall-2026-12-04.csv", "CSV: named for the session (" + dl.suggestedFilename() + ")");
    const lines = file.split("\r\n");
    want(file.startsWith("﻿") && lines[0] === "﻿Session,Ticker,Right,Expiry,Top strike ($),Score (of 100),Prints,Strikes,Contracts,Premium ($),Sweeps,Best strike's distance (typical moves),Best print's IV less 30-day IV (points),30-day IV percentile (of 100),First print (TRT),Strong from (TRT),Stock price when strong ($),Last print (TRT),Note,Note by", "with a byte order mark and a header that names each unit (" + JSON.stringify(lines[0]) + ")");
    const c0 = DOC.clusters[0];
    want(lines[1] === ["2026-12-04", "SYX303", "call", "2027-01-15", "91", "91", "5", "3", "900", "4100000", "2", "2.36", "-3.21", "8", hms(c0.first), hms(c0.ss), "123.45", hms(c0.last), "\"'=Five call prints, on three strikes, scored strong.\"", "rule"].join(","), "a row of figures, the premium in dollars, times to the second in TRT, a note quoted and defanged (" + lines[1] + ")");
    want(lines[2].startsWith("2026-12-04,SYX202,put,2026-12-11,,91,1,1,300,750000,0,,,,") && lines[2].endsWith(",,") && lines[2].split(",")[16] === "" && lines[2].split(",").length === 20, "an absent top strike, absent norms, an absent price when strong and an absent note are empty cells, never zero (" + lines[2] + ")");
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
    ["the price when strong from the top strike", ["get: (c) => (finite(c.ssp) ? c.ssp : null)", "get: (c) => (finite(c.top) ? c.top : null)"]],
  ];
  planted = PLANTS.length;
  for (const [title, [from, to]] of PLANTS) {
    ok(src.split(from).length === 2, "the planted build '" + title + "' changes its file exactly once");
    const bad = await battery(browser, { "/assets/js/flows-waterfall-past.js": src.replace(from, to) });
    ok(bad.length > 0, "PLANTED: " + title + " must fail the battery");
  }
} finally {
  await browser.close();
}

console.log("flows-fall-past-render: " + checks + " checks; " + planted + " planted wrong builds fail");
