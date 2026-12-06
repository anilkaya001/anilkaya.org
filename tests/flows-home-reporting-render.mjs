import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { easternDay, nextTradingDay } from "../shared/flows-freshness.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const ROOT = path.resolve(import.meta.dirname, "..");
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/render-preview.fixtures.json"), "utf8"));
const JS = "/assets/js/flows-overview-below.js";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MINUS = "−";

const today = easternDay(Date.now());
const ahead = [];
for (let d = today, i = 0; i < 4; i++) { d = nextTradingDay(d, null); ahead.push(d); }
const before = new Date(Date.parse(today + "T00:00:00Z") - 3 * 86400000).toISOString().slice(0, 10);
const dated = (d) => MON[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10));

const row = (t, d, sdte, extra = {}) => ({ ...FIX.overview.events.rows[0], t, d, dte: sdte, sdte, im: 0.1234, st: "gated", s: null, ...extra });
const ROWS = [
  row("SYX102", today, 0),
  row("SYX103", ahead[0], 1),
  row("SYX101", before, -2),
  row("SYX104", ahead[1], 2),
  row("SYX105", ahead[2], 3),
  row("SYX106", ahead[3], 4, { st: "long", s: 41 }),
  row("SYX107", ahead[3], 4, { st: "open" }),
  row("SYX108", ahead[3], 4, { st: "open" }),
];
const PAYLOAD = {
  ...FIX.overview.events, sessionDate: today, gateOrigin: today, rows: ROWS, shown: ROWS.length, inWindow: ROWS.length, capBound: false,
  earningsCalendar: {
    status: "ok",
    tonight: { rows: [{ t: "SYX102", when: "postmarket" }, { t: "SYX105", when: "unknown" }] },
    sessions: [
      { date: ahead[0], premarket: { rows: [{ t: "SYX103", when: "premarket" }, { t: "SYX101", when: "premarket", d: before }] }, afterhours: { rows: [] } },
      { date: ahead[2], premarket: { rows: [] }, afterhours: { rows: [{ t: "SYX104", when: "postmarket" }, { t: "SYX105", when: "postmarket" }] } },
      { date: ahead[3], premarket: { rows: [{ t: "SYX106", when: "premarket" }, { t: "SYX107", when: "premarket" }] }, afterhours: { rows: [{ t: "SYX107", when: "postmarket" }] } },
    ],
  },
};
const GATED = /forbidden from holding an opinion/;
const WANT = [
  ["SYX102", "Today", "AMC", /^Reports after the market closes\. .*forbidden/],
  ["SYX103", dated(ahead[0]), "BMO", /^Reports before the market opens\. .*forbidden/],
  ["SYX101", dated(before), "past", /^The report date is before today\. .*forbidden/],
  ["SYX104", dated(ahead[1]), "gated", GATED],
  ["SYX105", dated(ahead[2]), "AMC", /^Reports after the market closes\./],
  ["SYX106", dated(ahead[3]), "+41", null],
  ["SYX107", dated(ahead[3]), "BMO", /^Reports before the market opens\. No score was published/],
  ["SYX108", dated(ahead[3]), "unscored", /^No score was published/],
];

const INSPECT = () => [...document.querySelectorAll("#ccEvents .ui-row")].map((r) => {
  const day = r.querySelector(".ui-row-m > span"), tag = r.querySelector(".hm-tag"), cells = [...r.querySelectorAll(".ui-row-v")];
  const cut = (el) => Boolean(el && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1);
  return {
    t: r.querySelector(".ui-row-m b").textContent, hidden: r.hidden, day: day ? day.textContent : null,
    last: cells.length ? cells[cells.length - 1].textContent : null, tag: tag ? tag.textContent : null, title: tag ? tag.getAttribute("title") : null,
    cut: !r.hidden && (cut(day) || cut(tag) || cells.some(cut)), shown: Boolean(day && day.clientWidth > 0),
  };
});

function judge(seen) {
  const bad = [];
  const byT = new Map(seen.map((r) => [r.t, r]));
  if (seen.map((r) => r.t).join() !== WANT.map((w) => w[0]).join()) bad.push("the rows are not the payload's, in its order: " + seen.map((r) => r.t).join());
  for (const [t, day, last, title] of WANT) {
    const r = byT.get(t);
    if (!r) continue;
    if (r.day !== day) bad.push(`${t} dates itself ${JSON.stringify(r.day)}, not ${JSON.stringify(day)}`);
    if (r.last !== last) bad.push(`${t} ends in ${JSON.stringify(r.last)}, not ${JSON.stringify(last)}`);
    if (title === null ? r.tag !== null : !(typeof r.title === "string" && title.test(r.title))) bad.push(`${t} explains its tag as ${JSON.stringify(r.title)}`);
    if (r.cut) bad.push(`${t} is cut short in its row`);
  }
  if (seen.some((r) => /session/i.test(r.day || ""))) bad.push("a row counts sessions in words");
  return bad;
}

async function read(browser, viewport, patch = null) {
  const { context, page, errors } = await openHome(browser, { viewport, overrides: { events: PAYLOAD }, patch });
  let seen = null, why = null;
  try {
    await page.waitForFunction(() => document.querySelectorAll("#ccEvents .ui-row").length > 0, null, { timeout: 20000 });
    seen = await page.evaluate(INSPECT);
  } catch (e) { why = "threw: " + String(e.message).split("\n")[0]; }
  await context.close();
  return { seen, errors, why };
}

const browser = await launch();
try {
  for (const viewport of [{ width: 1680, height: 1050 }, { width: 1440, height: 820 }, { width: 1366, height: 768 }]) {
    const { seen, errors } = await read(browser, viewport);
    eq(errors, [], `${viewport.width}: no page error`);
    ok(seen.filter((r) => !r.hidden && r.shown).length >= 2, `${viewport.width}: the tile draws its nearest rows with their dates`);
    eq(judge(seen), [], `${viewport.width}: EACH ROW READS ITS DATE AND, IN ITS TAG, WHEN IT REPORTS, AND NOTHING IS CUT SHORT`);
  }
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1280, height: 800 }]) {
    const { seen, errors } = await read(browser, viewport);
    eq(errors, [], `${viewport.width}: no page error`);
    eq(judge(seen), [], `${viewport.width}: the same rows stand behind the tile's one-line face`);
  }
  ok(WANT.some((w) => w[2] === MINUS) === false && WANT.filter((w) => /^(AMC|BMO)$/.test(w[2])).length === 4, "the fixture holds four rows with a stated time, and one each of past, gated, scored and unscored");

  const SRC = fs.readFileSync(path.join(ROOT, JS), "utf8");
  const PLANTS = [
    ["the time taken from a calendar row of another date", "return c && c.d === row.d ? REPORT_TIME[c.when] : null;", "return c ? REPORT_TIME[c.when] : null;"],
    ["before the open and after the close swapped", 'premarket: ["BMO", "Reports before the market opens."], postmarket: ["AMC", "Reports after the market closes."]', 'premarket: ["AMC", "Reports after the market closes."], postmarket: ["BMO", "Reports before the market opens."]'],
    ["today printed as a date", '(!isDay(d) ? DASH : ahead === 0 ? "Today" : F.day(d))', "(!isDay(d) ? DASH : F.day(d))"],
    ["a past report tagged with its time of day", '    if (ahead !== null && ahead < 0) return ["past", "The report date is before today." + (gated ? " " + GATED_SAID : "")];\n', ""],
    ["tonight's reporters left out of the calendar", "if (cal.tonight && Array.isArray(cal.tonight.rows)) for (const r of cal.tonight.rows) add(r, payload.sessionDate);", ""],
    ["an unstated time takes the name's place in the calendar", "!out.has(r.t) && REPORT_TIME[r.when]) out.set(", "!out.has(r.t)) out.set("],
    ["a tag with nothing spelled out", 'h("span", { class: "hm-tag", title: tag[1] }, tag[0])', 'h("span", { class: "hm-tag" }, tag[0])'],
    ["a gated row's tag forgets it is gated", 'time[1] + (gated ? " " + GATED_SAID : " No score was published for this name.")', "time[1]"],
    ["the time printed over a score", "signed: isNum(row.s) === null ? h(\"span\", { class: \"hm-tag\", title: tag[1] }, tag[0]) : fmtSigned(row.s),", "signed: h(\"span\", { class: \"hm-tag\", title: tag[1] }, tag[0]),"],
    ["the old wording that ran out of room", "secondary: dayShort(row.d, ahead(row)),", 'secondary: F.day(row.d) + " · in " + ahead(row) + " sessions",'],
  ];
  let planted = 0;
  for (const [title, from, to] of PLANTS) {
    ok(SRC.split(from).length === 2, `the planted build "${title}" anchors once on the served module`);
    const { seen, why } = await read(browser, { width: 1366, height: 768 }, { [JS]: [[from, to]] });
    const found = why || judge(seen)[0] || null;
    ok(found !== null, `THE PLANTED WRONG BUILD "${title}" FAILS: ${found || "NOT CAUGHT"}`);
    if (process.env.REPORTING_SHOW === "1") console.log(`  ${title}: ${found}`);
    planted++;
  }
  console.log(`flows-home-reporting-render: ${checks} checks, ${planted} planted wrong builds each failed`);
} finally {
  await browser.close();
}
