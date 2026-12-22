import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { nightView } from "./lib/night-world.mjs";
import * as PAGES from "../shared/flows-pages.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/render-preview.fixtures.json"), "utf8"));
const SUMMARY = FIX.summary;
const OV = "/assets/js/flows-overview.js";
const HOSTILE = "<img src=x onerror=\"window.__pwned=1\"> SYN101 ranks 1 on the Bullish board.";

const live = (night, notes = []) => ({ v: 1, mode: "model", status: notes.length ? "ok" : "pending", session: null, notes, sent: notes.length, night });

const bare = (v) => (typeof v === "string" ? v.replace(/\u2060/g, "").replace(/\u00a0/g, " ") : Array.isArray(v) ? v.map(bare) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bare(x)])) : v);

async function tile(page) {
  return bare(await page.evaluate(() => {
    const box = document.getElementById("hmVerdict");
    const x = document.getElementById("hmNeuronX");
    const vis = (el) => Boolean(el) && !el.hidden && el.getClientRects().length > 0;
    const meta = box.querySelector(".hm-verdict-meta");
    const src = [...box.querySelectorAll(".hm-verdict-src")].filter((p) => !p.hidden);
    return {
      night: box.getAttribute("data-night"), live: box.getAttribute("data-live"),
      head: document.getElementById("hmVerdictT").textContent,
      rest: (box.querySelector(".hm-verdict-rest") || { textContent: "" }).textContent,
      chip: (box.querySelector(".hm-live.is-night span") || { textContent: null }).textContent,
      chipTitle: (box.querySelector(".hm-live.is-night") || { title: null }).title,
      time: meta && meta.querySelector("time") ? !meta.querySelector("time").hidden : null,
      groups: [...x.querySelectorAll(".hm-night-g")].map((g) => g.textContent),
      items: [...x.querySelectorAll(".hm-night-i")].map((li) => ({
        side: li.dataset.side, why: li.dataset.why, t: li.querySelector(".hm-night-t").textContent,
        href: li.querySelector(".hm-night-t").getAttribute("href"), k: li.querySelector(".hm-night-k").textContent,
        c: li.querySelector(".hm-night-c") ? li.querySelector(".hm-night-c").textContent : null, x: li.querySelector(".hm-night-x").textContent,
      })),
      src: src.map((p) => p.textContent), tpl: Boolean(document.getElementById("hmSummaryTpl")),
      llm: box.classList.contains("is-llm"), nn: box.dataset.nn, imgs: box.querySelectorAll("img").length, pwned: window.__pwned === 1,
      shown: vis(document.getElementById("hmVerdictT")),
    };
  }));
}

const browser = await launch();
const NOW = Date.now();
const view = (o = {}) => nightView({ at: NOW - 3600000, until: NOW + 2 * 3600000, ...o }, NOW);
const V = view();
const lead = V.picks[V.lead];
const leadHead = /^(.+?[.!?])(\s+[A-Z(\u2212+\-\d])/.exec(lead.text)[1];

async function baseline(design) {
  const { context, page } = await openHome(browser, { summary: SUMMARY, design, overrides: { "neuron-live": live(null) } });
  await page.waitForSelector("#hmVerdict");
  await page.waitForTimeout(300);
  const t = await tile(page);
  await context.close();
  return t;
}

const results = {};
for (const design of [false, true]) {
  const label = design ? "design 2" : "current design";
  const base = await baseline(design);
  eq(base.night, null, label + ": a summary with no overnight read draws the summary as before");

  const { context, page, errors } = await openHome(browser, { summary: { ...SUMMARY, night: V }, design, overrides: { "neuron-live": live(V) } });
  await page.waitForSelector("#hmVerdict[data-night='on']");
  await page.waitForTimeout(500);
  const s = await tile(page);
  eq(s.head, leadHead, label + ": the headline is the lead note's first sentence");
  ok(s.rest && lead.text.endsWith(s.rest), label + ": and the rest of it follows (" + s.rest.slice(0, 60) + ")");
  eq(s.chip, "Overnight \u00b7 10 names", label + ": the chip counts the names");
  ok(/^Overnight read of the boards built from the session of Dec 8, written \d\d:\d\d TRT\. Model wording \(Test Model\) for 7 of 10 names, the rule's own for the rest; every figure printed by the site\.$/.test(s.chipTitle), label + ": the chip's title is the provenance (" + s.chipTitle + ")");
  eq(s.groups, ["Bullish board", "Bearish board"], label + ": the sheet lists both boards");
  eq(s.items.map((i) => i.t), V.picks.map((p) => p.t), label + ": every name in the read's order");
  eq(s.items.map((i) => i.href), V.picks.map((p) => "/flows/ticker/?t=" + p.t), label + ": each name links to its page");
  eq(s.items.map((i) => i.k), V.picks.map((p) => "Rank " + p.r), label + ": with its rank");
  eq(s.items.map((i) => i.c), ["New", "Held", "+6", "\u22123", "+23", "+39", "New", "Held", null, "+27"], label + ": and how its rank changed, a cold memory saying nothing");
  eq(s.items.map((i) => i.x), V.picks.map((p) => p.text), label + ": and its note");
  eq(s.items.map((i) => i.why), V.picks.map((p) => p.why), label + ": and why it was read");
  eq(s.src, [s.chipTitle], label + ": the sheet's provenance is the overnight read's alone");
  eq(s.tpl, false, label + ": the page takes the summary out of its template at boot");
  eq(s.time, false, label + ": the summary's time is hidden while the overnight read stands");
  ok(s.llm === true && s.nn === "idle", label + ": a model-worded lead lights the tile as model wording");
  eq(errors, [], label + ": no page error");
  results[design] = s;
  await context.close();

  const built = await openHome(browser, { summary: SUMMARY, design, overrides: { "neuron-live": live(V) } });
  await built.page.waitForSelector("#hmVerdict[data-night='on']", { timeout: 15000 });
  await built.page.waitForTimeout(300);
  const b = await tile(built.page);
  for (const k of ["head", "rest", "chip", "chipTitle", "groups", "items", "src", "llm", "nn", "time"]) eq(b[k], s[k], label + ": a read that arrives after load is drawn as the server draws it: " + k);
  await built.context.close();

  const clock = NOW;
  const soon = view({ until: NOW + 30 * 60000 });
  const timed = await openHome(browser, { summary: { ...SUMMARY, night: soon }, design, clock, overrides: { "neuron-live": live(soon) } });
  await timed.page.waitForSelector("#hmVerdict[data-night='on']");
  await timed.page.clock.runFor(29 * 60000);
  eq((await tile(timed.page)).night, "on", label + ": the read stands until the open");
  await timed.page.clock.runFor(2 * 60000);
  const r = await tile(timed.page);
  eq(r.night, null, label + ": at the open the tile gives the summary back");
  eq(r.head, base.head, label + ": with the summary's headline");
  eq(r.rest, base.rest, label + ": its rest");
  eq(r.src, base.src, label + ": and its provenance");
  ok(r.chip === null && r.items.length === 0 && r.groups.length === 0, label + ": with no overnight chip or list left");
  eq(r.time, base.time, label + ": the summary's time comes back as it was");
  ok(r.llm === base.llm && r.nn === base.nn, label + ": and the tile's model state is the summary's");
  await timed.context.close();

  const notes = [{ from: NOW - 900000, to: NOW - 600000, at: NOW - 300000, n: 4, tickers: ["SYN101"], text: "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M.", llm: false, model: null, modelName: null }];
  const wins = await openHome(browser, { summary: { ...SUMMARY, night: V }, design, overrides: { "neuron-live": live(V, notes) } });
  await wins.page.waitForSelector("#hmVerdict[data-live]", { timeout: 15000 });
  await wins.page.waitForTimeout(300);
  const w = await tile(wins.page);
  ok(w.live && w.night === null && w.head === "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M.", label + ": a fresh live note wins over the overnight read (" + w.head + ")");
  ok(w.items.length === 0 && w.chip === null, label + ": and the overnight list leaves with it");
  await wins.context.close();

  const evil = view({ text: (i, f) => (i === 0 ? HOSTILE : null) || f.slots.ticker + " ranks " + f.slots.rank + " on " + f.slots.board + "." });
  for (const how of ["server", "page"]) {
    const h = await openHome(browser, how === "server"
      ? { summary: { ...SUMMARY, night: evil }, design, overrides: { "neuron-live": live(evil) } }
      : { summary: SUMMARY, design, overrides: { "neuron-live": live(evil) } });
    await h.page.waitForSelector("#hmVerdict[data-night='on']", { timeout: 15000 });
    await h.page.waitForTimeout(300);
    const e = await tile(h.page);
    ok(!e.pwned && e.imgs === 0 && e.items[0].x === HOSTILE, label + ": a note holding markup is printed as text when the " + how + " draws it");
    await h.context.close();
  }

  const stale = await openHome(browser, { summary: { ...SUMMARY, night: view({ until: NOW - 1000 }) }, design, overrides: { "neuron-live": live(null) } });
  await stale.page.waitForSelector("#hmVerdict");
  await stale.page.waitForTimeout(300);
  eq((await tile(stale.page)).night, null, label + ": a read whose window has closed is not drawn");
  await stale.context.close();
}

{
  const phone = await openHome(browser, { viewport: { width: 390, height: 844 }, summary: { ...SUMMARY, night: V }, design: true, overrides: { "neuron-live": live(V) } });
  await phone.page.waitForSelector("#hmVerdict[data-night='on']");
  await phone.page.waitForTimeout(400);
  const p = await tile(phone.page);
  eq(p.head, leadHead, "on a phone the Now page leads with the overnight read");
  const wide = await phone.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(wide <= 0, "with nothing wider than the screen (" + wide + " px)");
  await phone.context.close();
}

const PLANTS = [
  ["the open's timer never armed", [["if (wait > 0 && wait < 2147483000) NIGHT.timer = setTimeout(nightRevert, wait + 250);", ""]], "timer"],
  ["the overnight read drawn over a live note", [["/is-(pending|computed)/.test(box.className) || box.hasAttribute(\"data-live\")) return;", "/is-(pending|computed)/.test(box.className)) return;"]], "live"],
  ["the Bearish board left out of the page's list", [["const NIGHT_GROUPS = [[\"long\", \"Bullish board\"], [\"short\", \"Bearish board\"]];", "const NIGHT_GROUPS = [[\"long\", \"Bullish board\"]];"]], "built"],
  ["the chip left behind at the open", [["\".hm-live.is-night, .hm-night-g, .hm-night, .hm-night-src\"", "\".hm-night-g, .hm-night, .hm-night-src\""]], "timer"],
  ["a note written as markup", [["h(\"p\", { class: \"hm-night-x\" }, p.text)", "(() => { const e = h(\"p\", { class: \"hm-night-x\" }); e.innerHTML = p.text; return e; })()"]], "evil"],
  ["the summary's template ignored", [["const tpl = $(\"hmSummaryTpl\");", "const tpl = null;"]], "timer"],
];

async function caught(kind, patch) {
  if (kind === "timer") {
    const soon = view({ until: NOW + 30 * 60000 });
    const t = await openHome(browser, { summary: { ...SUMMARY, night: soon }, clock: NOW, patch, overrides: { "neuron-live": live(soon) } });
    await t.page.waitForSelector("#hmVerdict");
    await t.page.clock.runFor(31 * 60000);
    const r = await tile(t.page);
    const base = results.false;
    await t.context.close();
    const plain = await baseline(false);
    return !(r.night === null && r.head === plain.head && r.chip === null && r.items.length === 0 && JSON.stringify(r.src) === JSON.stringify(plain.src)) || !base;
  }
  if (kind === "live") {
    const notes = [{ from: NOW - 900000, to: NOW - 600000, at: NOW - 300000, n: 4, tickers: [], text: "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M.", llm: false }];
    const t = await openHome(browser, { summary: { ...SUMMARY, night: V }, patch, overrides: { "neuron-live": live(V, notes) } });
    await t.page.waitForSelector("#hmVerdict[data-live]", { timeout: 15000 });
    await t.page.waitForTimeout(400);
    const r = await tile(t.page);
    await t.context.close();
    return r.night !== null || r.head !== "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M.";
  }
  if (kind === "built") {
    const t = await openHome(browser, { summary: SUMMARY, patch, overrides: { "neuron-live": live(V) } });
    await t.page.waitForSelector("#hmVerdict[data-night='on']", { timeout: 15000 });
    await t.page.waitForTimeout(300);
    const r = await tile(t.page);
    await t.context.close();
    return JSON.stringify(r.items) !== JSON.stringify(results.false.items) || JSON.stringify(r.groups) !== JSON.stringify(results.false.groups);
  }
  const evil = view({ text: (i, f) => (i === 0 ? HOSTILE : null) || f.slots.ticker + " ranks " + f.slots.rank + " on " + f.slots.board + "." });
  const t = await openHome(browser, { summary: SUMMARY, patch, overrides: { "neuron-live": live(evil) } });
  await t.page.waitForSelector("#hmVerdict[data-night='on']", { timeout: 15000 });
  await t.page.waitForTimeout(300);
  const r = await tile(t.page);
  await t.context.close();
  return r.pwned || r.imgs > 0;
}

for (const [title, transforms, kind] of PLANTS) {
  const src = fs.readFileSync(path.join(ROOT, OV.slice(1)), "utf8");
  for (const [from] of transforms) assert.equal(src.split(from).length - 1, 1, "the planted build applies once: " + title);
  ok(await caught(kind, { [OV]: transforms }), "PLANTED: " + title + " must fail");
}

await browser.close();
console.log(`✓ flows-night-render: ${checks} checks — the Neuron's overnight read on Home, in the current design and in design 2: the server draws the lead note's first sentence as the tile's headline with an Overnight chip whose title is the provenance, and the sheet lists both boards' names in the read's order with their rank, how it changed, their note and a link to their page; the summary waits in an inert template and comes back whole at the next open on a fake clock; a read that arrives after load is drawn exactly as the server draws it; a fresh live note wins; a closed window is not drawn; a note holding markup is printed as text by both; a phone shows it on its Now page; ${PLANTS.length} planted wrong builds of the served script that each fail`);
