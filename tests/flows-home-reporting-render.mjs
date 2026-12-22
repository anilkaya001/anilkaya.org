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
    tonight: { rows: [{ t: "SYX102", when: "postmarket", em: 0.051 }, { t: "SYX105", when: "unknown", em: 0.2 }] },
    sessions: [
      { date: ahead[0], premarket: { rows: [{ t: "SYX103", when: "premarket", em: 0.062 }, { t: "SYX101", when: "premarket", d: before, em: 0.033 }] }, afterhours: { rows: [] } },
      { date: ahead[2], premarket: { rows: [] }, afterhours: { rows: [{ t: "SYX104", when: "postmarket", em: 0.088 }, { t: "SYX105", when: "postmarket", em: 0.071 }] } },
      { date: ahead[3], premarket: { rows: [{ t: "SYX106", when: "premarket", em: 0.04 }, { t: "SYX107", when: "premarket", em: 0 }] }, afterhours: { rows: [{ t: "SYX107", when: "postmarket" }] } },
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

const MOVES = { SYX102: "±5.1%", SYX103: "±6.2%", SYX101: "±3.3%", SYX104: "—", SYX105: "±7.1%", SYX106: "±4.0%", SYX107: "—", SYX108: "—" };

const INSPECT = () => [...document.querySelectorAll("#ccEvents .ui-row")].map((r) => {
  const day = r.querySelector(".ui-row-m > span"), tag = r.querySelector(".hm-tag"), cells = [...r.querySelectorAll(".ui-row-v")];
  const cut = (el) => Boolean(el && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1);
  return {
    t: r.querySelector(".ui-row-m b").textContent, hidden: r.hidden, day: day ? day.textContent : null,
    move: cells.length ? cells[0].textContent.trim() : null, last: cells.length ? cells[cells.length - 1].textContent : null, tag: tag ? tag.textContent : null, title: tag ? tag.getAttribute("title") : null,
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
    if (r.move !== MOVES[t]) bad.push(`${t} is priced at ${JSON.stringify(r.move)} for its report, not ${JSON.stringify(MOVES[t])}`);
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

const TIME_NOTE = "Time: a dash means the calendar states none for that report.";
const ALL_TIMED = {
  ...PAYLOAD,
  earningsCalendar: {
    status: "ok",
    tonight: { rows: [{ t: "SYX102", when: "postmarket" }] },
    sessions: ROWS.filter((r) => r.t !== "SYX102").map((r) => ({ date: r.d, premarket: { rows: [{ t: r.t, when: "premarket", ...(r.d === before ? { d: before } : {}) }] }, afterhours: { rows: [] } })),
  },
};
async function popover(browser, viewport, events, patch = null) {
  const { context, page, errors } = await openHome(browser, { viewport, overrides: { events }, patch });
  let out = null, why = null;
  try {
    if (viewport.width < 760) await page.click("#hmPager [data-page=glance]");
    await page.waitForFunction(() => document.querySelectorAll("#ccEvents .ui-row").length > 0, null, { timeout: 20000 });
    await page.evaluate(() => document.querySelector("#hmEvents .ui-info").click());
    await page.waitForFunction(() => document.querySelector(".ui-pop:popover-open .hm-tw"), null, { timeout: 5000 });
    out = await page.evaluate(() => {
      const pop = document.querySelector(".ui-pop:popover-open"), tw = pop.querySelector(".hm-tw");
      return { w: pop.offsetWidth, inner: innerWidth, scroll: tw.scrollWidth, client: tw.clientWidth, text: pop.textContent, dates: [...pop.querySelectorAll("td.cc-date")].map((c) => c.textContent.trim()) };
    });
  } catch (e) { why = "threw: " + String(e.message).split("\n")[0]; }
  await context.close();
  return { out, why, errors };
}
const popProblem = (r, wide) => {
  if (r.why) return r.why;
  const o = r.out;
  if (wide) return o.scroll <= o.client + 1 && o.w <= 600.5 ? null : `the table is ${o.scroll} px in a ${o.client} px scroller, popover ${o.w} px`;
  return Math.abs(o.w - (o.inner - 16)) <= 1 ? null : `the sheet is ${o.w} px wide, not the screen less 16`;
};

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
  {
    const wide = await popover(browser, { width: 1440, height: 820 }, PAYLOAD);
    eq(popProblem(wide, true), null, "THE REPORTING POPOVER SHOWS ITS WHOLE TABLE AT 1440, Stage included, in at most 600 px");
    ok(wide.out.dates.length > 0 && wide.out.dates.every((d) => /^(Today|[A-Z][a-z]{2} \d{1,2})$/.test(d)), `and its dates are written as the tile writes them (${wide.out.dates.join(", ")})`);
    ok(wide.out.text.includes(TIME_NOTE), "and a dash in its Time column is explained where a touch or keyboard reader can read it");
    const narrow = await popover(browser, { width: 390, height: 844 }, PAYLOAD);
    eq(popProblem(narrow, false), null, "AT 390 THE POPOVER IS STILL THE SCREEN-WIDE SHEET, and its table may scroll");
    const timed = await popover(browser, { width: 1440, height: 820 }, ALL_TIMED);
    ok(!timed.why && !timed.out.text.includes(TIME_NOTE), `with every drawn row timed the Time note is absent (${timed.why || ""})`);
  }
  ok(WANT.some((w) => w[2] === MINUS) === false && WANT.filter((w) => /^(AMC|BMO)$/.test(w[2])).length === 4, "the fixture holds four rows with a stated time, and one each of past, gated, scored and unscored");

  const SRC = fs.readFileSync(path.join(ROOT, JS), "utf8");
  const PLANTS = [
    ["the time taken from a calendar row of another date", "return c && c.d === row.d ? REPORT_TIME[c.when] : null;", "return c ? REPORT_TIME[c.when] : null;"],
    ["before the open and after the close swapped", 'premarket: ["BMO", "Reports before the market opens."], postmarket: ["AMC", "Reports after the market closes."]', 'premarket: ["AMC", "Reports after the market closes."], postmarket: ["BMO", "Reports before the market opens."]'],
    ["the 30-day move printed beside a report", "value: moveSaid(pricedOf(row)),", "value: moveSaid(row.im),"],
    ["the move of another day's report", 'const m = moves.get(row.t + " " + row.d); return m === undefined ? null : m;', 'const m = [...moves].find(([k]) => k.startsWith(row.t + " ")); return m ? m[1] : null;'],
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
  const CSS = "/assets/css/flows-home.css";
  const CSS_RULE = "@media (min-width: 600px) { .ui-pop:has(.hm-tw) { width: min(600px, calc(100vw - 24px)); } }";
  ok(fs.readFileSync(path.join(ROOT, "assets/css/flows-home.css"), "utf8").split(CSS_RULE).length === 2, "the popover rule anchors once on the served sheet");
  for (const [title, patch, events, wide, check] of [
    ["the popover rule deleted", { [CSS]: [[CSS_RULE, ""]] }, PAYLOAD, true, popProblem],
    ["the popover widened on a phone too", { [CSS]: [[CSS_RULE, "@media (min-width: 0px) { .ui-pop:has(.hm-tw) { width: min(600px, calc(100vw - 24px)); } }"]] }, PAYLOAD, false, popProblem],
    ["the Time note on every table", { [JS]: [['drawn.some((row) => !timeOf(row)) ? "Time:', 'true ? "Time:']] }, ALL_TIMED, true, (r) => (r.why || r.out.text.includes(TIME_NOTE) ? "the note is printed with every row timed" : null)],
    ["the Time note deleted", { [JS]: [['drawn.some((row) => !timeOf(row)) ? "Time: a dash means the calendar states none for that report." : null', "null"]] }, PAYLOAD, true, (r) => (r.why || !r.out.text.includes(TIME_NOTE) ? "the note is missing" : null)],
    ["the date back to the ISO string", { [JS]: [['[dayShort(row.d, ahead(row)), "cc-date"]', '[row.d || DASH, "cc-date"]']] }, PAYLOAD, true, (r) => (r.why || r.out.dates.some((d) => /^\d{4}-/.test(d)) ? "a date is ISO" : null)],
  ]) {
    const r = await popover(browser, wide ? { width: 1440, height: 820 } : { width: 390, height: 844 }, events, patch);
    const found = check(r, wide);
    ok(found !== null && !r.why, `THE PLANTED WRONG BUILD "${title}" FAILS: ${found || "NOT CAUGHT"}`);
    if (process.env.REPORTING_SHOW === "1") console.log(`  ${title}: ${found}`);
    planted++;
  }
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
