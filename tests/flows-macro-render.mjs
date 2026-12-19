import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { openMacro, settle, macroPayload, FX, liveBodies, NOW, patchMisses } from "./lib/macro-world.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { COPY } from "../shared/flows-macro-copy.js";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const TABS = ["overview", "rates", "fx", "commod", "crypto", "futures", "odds", "season"];
const SIZES = [[1920, 1080], [1440, 820], [1024, 768], [390, 844]];
const BANNED = /\b(vendor|tape|unusual whales)\b/i;
const ZONES = /\b(ET|EST|EDT|UTC|GMT|CET)\b/;

const group = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const fixed = (x, dp) => group(x.toFixed(dp));

const base = macroPayload("ok");
const MACRO_JS = "/assets/js/flows-macro.js";

const html = PAGES.macroPage({ username: "t", live: true });
ok(/id="mcT-overview"/.test(html) && /role="tablist"/.test(html), "the page carries its tablist");
ok(!BANNED.test(html.replace(/<script type="application\/json"[\s\S]*?<\/script>/, "")), "the served markup names no provider and no tape");
ok(!/<script[^>]+flows-macro-charts/.test(html) && /data-defer="macro-charts"/.test(html), "the chart painters are a deferred group, not a script");

const browser = await launch();

async function geometry(page, w, h, tab) {
  await page.click("#mcT-" + tab);
  await page.waitForTimeout(150);
  const info = await page.evaluate(() => {
    const doc = document.documentElement;
    const main = document.getElementById("flowsMain");
    const mods = [...document.querySelectorAll(".mc-view:not([inert]) .mc-mod")].filter((m) => m.offsetParent !== null);
    const bad = [];
    for (const m of mods) {
      const r = m.getBoundingClientRect();
      if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1) bad.push(m.dataset.m + ":out");
      const body = m.querySelector(".mc-body");
      if (body && body.scrollHeight > body.clientHeight + 1) bad.push(m.dataset.m + ":cut");
    }
    return { page: doc.scrollHeight > innerHeight + 1, sideways: doc.scrollWidth > innerWidth + 1, main: main.scrollHeight > main.clientHeight + 1, mods: mods.length, bad, text: document.querySelector(".mc-view:not([inert])").innerText + " " + document.getElementById("mcHero").innerText };
  });
  ok(!info.page && !info.sideways && !info.main, `${w}x${h} ${tab}: no page scroll and no sideways scroll`);
  eq(info.bad, [], `${w}x${h} ${tab}: every module sits inside the viewport and none cuts its own body`);
  ok(info.mods >= 1, `${w}x${h} ${tab}: a module is on screen`);
  ok(!ZONES.test(info.text), `${w}x${h} ${tab}: times are TRT only`);
  ok(!BANNED.test(info.text), `${w}x${h} ${tab}: no provider name and no tape in the text`);
  return info;
}

for (const [w, h] of SIZES) {
  const { page, errors, context, requests } = await openMacro(browser, { viewport: { width: w, height: h } });
  await settle(page);
  for (const tab of TABS) await geometry(page, w, h, tab);
  eq(errors, [], `${w}x${h}: no page error`);
  ok(requests.some((r) => r.startsWith("/api/flows/macro?")) || requests.includes("/api/flows/macro"), `${w}x${h}: the board is read once from /api/flows/macro`);
  ok(requests.filter((r) => r === "/api/flows/macro").length === 1, `${w}x${h}: and only once`);
  await context.close();
}

{
  const { page, context } = await openMacro(browser);
  await settle(page);
  const hero = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".mc-cell")].map((c) => [c.dataset.k, c.querySelector(".mc-cv").textContent])));
  const curve = Object.fromEntries(base.rates.curve.map((r) => [r[0], r]));
  eq(hero.es, fixed(base.futures.products.ES.last[1], 2), "the S&P futures tile prints the payload's last settlement");
  eq(hero.ty, fixed(curve["10year"][1], 2) + "%", "the 10-year tile prints the payload's yield");
  eq(hero.sp, (base.rates.spreads.s2s10 >= 0 ? "+" : "−") + Math.abs(Math.round(base.rates.spreads.s2s10)) + " bp", "the 2s10s tile prints the payload's spread in basis points");
  ok(/^\d[\d,]*$/.test(hero.btc) && Number(hero.btc.replace(/,/g, "")) > 0, "the Bitcoin tile prints a live level");
  const src = await page.evaluate(() => [...document.querySelectorAll(".mc-cs")].map((c) => c.textContent.trim()));
  ok(src.every((t) => /^(Nightly, as of|Read )/.test(t) || t === ""), "every hero tile names its source as nightly or a read time");
  await page.click("#mcT-odds");
  await page.waitForTimeout(150);
  const odds = await page.evaluate(() => document.querySelector(".mc-view:not([inert])").innerText);
  const fomc = base.odds.events.find((e) => e.tag === "fomc");
  ok(odds.includes(Math.round(fomc.markets[0].price * 100) + "%"), "the odds view prints the FOMC market price from the payload");
  await context.close();
}

{
  const thin = macroPayload("odds-thin");
  const { page, context } = await openMacro(browser, { payload: thin });
  await settle(page);
  const chips = await page.evaluate(() => [...document.querySelectorAll("#mcM-cal .mc-chip")].map((c) => ({ warn: /warn/.test(c.className), hollow: c.textContent.includes("\u25cb") })));
  const first = thin.odds.events.map((e) => e.markets[0]).filter(Boolean);
  ok(first.some((m) => m.thin), "the thin world carries a thin market");
  eq(chips.filter((c) => c.hollow).length, first.filter((m) => m.thin).length, "a thin market is drawn hollow");
  eq(chips.filter((c) => c.warn).length, first.filter((m) => m.thin).length, "and flagged, never solid");
  await context.close();
}

{
  const { page, context, requests } = await openMacro(browser, { live: false });
  await settle(page);
  await page.waitForTimeout(300);
  ok(!requests.some((r) => r.startsWith("/api/flows/macro/now")), "with the live switch off the page makes no macro/now request");
  await context.close();
}

{
  const { page, context, requests } = await openMacro(browser);
  await settle(page);
  const first = requests.filter((r) => r.startsWith("/api/flows/macro/now")).length;
  ok(first >= 1, "with the live switch on the page reads macro/now");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.clock.runFor(10 * 60 * 1000);
  eq(requests.filter((r) => r.startsWith("/api/flows/macro/now")).length, first, "a hidden tab makes no live request over ten minutes");
  await context.close();
}

{
  const { page, context, requests } = await openMacro(browser);
  await settle(page);
  const before = requests.filter((r) => r.startsWith("/api/flows/macro/now")).length;
  await page.clock.runFor(4 * 60 * 1000);
  eq(requests.filter((r) => r.startsWith("/api/flows/macro/now")).length, before, "the live read is not polled faster than every five minutes");
  await page.clock.runFor(2 * 60 * 1000);
  ok(requests.filter((r) => r.startsWith("/api/flows/macro/now")).length > before, "and is read again once five minutes have passed");
  await context.close();
}

{
  const { page, context } = await openMacro(browser, { pending: true });
  await page.waitForTimeout(500);
  const text = await page.evaluate(() => document.getElementById("mc").innerText);
  ok(!/\bNaN\b|undefined|\bnull\b/.test(text), "a pending payload draws no NaN, undefined or null");
  await context.close();
}

{
  const { page, context } = await openMacro(browser);
  await settle(page);
  await page.click("#mcInfoBtn");
  await page.waitForSelector("#mcDlg[open]");
  const lines = await page.$$eval("#mcDlgB p", (a) => a.map((p) => p.textContent));
  eq(lines, [COPY["nothere.people"], COPY["nothere.scores"], COPY["nothere.movers"], COPY["nothere.dxy"]], "the not-shown dialog lists four standalone sentences");
  const joined = lines.join(" ");
  ok(!/this count|this is/i.test(joined), "no line refers to something that is not in the dialog");
  ok(/no dollar index/.test(joined), "the dialog says the feed has no dollar index");
  ok(lines.every((l) => l.split(/\s+/).length <= 14), "every line is at most fourteen words");
  ok(!/First open to last close/.test(joined), "the seasonality definition is not repeated in the dialog");
  ok(!BANNED.test(joined), "no provider name and no tape in the dialog");
  await context.close();
}

{
  const { page, context } = await openMacro(browser, { viewport: { width: 390, height: 844 }, coarse: true });
  await settle(page);
  const small = await page.evaluate(() => [...document.querySelectorAll(".mc-tab, .mc-sub button, .mc-seg button")].filter((b) => b.offsetParent !== null).map((b) => Math.round(b.getBoundingClientRect().height)).filter((x) => x < 44));
  eq(small, [], "on a coarse pointer every tab and switch is at least 44 px tall");
  await context.close();
}

{
  const { page, context } = await openMacro(browser, { reduced: true });
  await settle(page);
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  eq(running, 0, "under reduced motion no animation runs");
  await context.close();
}

async function planted(name, patch, check, payload = null) {
  const { page, context } = await openMacro(browser, { patch, payload });
  await settle(page).catch(() => {});
  let failed = false;
  try { await check(page); } catch { failed = true; }
  await context.close();
  eq(patchMisses.splice(0), [], `the planted build "${name}" applied exactly once`);
  ok(failed, `PLANTED WRONG BUILD caught: ${name}`);
}

const heroOf = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".mc-cell")].map((c) => [c.dataset.k, c.querySelector(".mc-cv").textContent])));
const expectSpread = (base.rates.spreads.s2s10 >= 0 ? "+" : "−") + Math.abs(Math.round(base.rates.spreads.s2s10)) + " bp";

await planted("the spread printed without its unit", { [MACRO_JS]: [['F.signed(sp, 0) + " bp"', 'F.signed(sp, 0)']] }, async (page) => eq((await heroOf(page)).sp, expectSpread, "unit"));
const NULLED = macroPayload("unit-null");
const withheldText = (page) => page.evaluate(() => [...document.querySelectorAll(".mc-why[title]")].map((e) => e.textContent.trim()));
{
  const { page, context } = await openMacro(browser, { payload: NULLED });
  await settle(page);
  await page.click("#mcT-rates");
  await page.waitForTimeout(150);
  const marks = await withheldText(page);
  ok(marks.length > 0 && marks.every((t) => t.startsWith("\u2014")), "a withheld series is a dash with its reason, never a zero");
  await context.close();
}
await planted("a missing value drawn as zero", { [MACRO_JS]: [['title="${esc(say("state.withheld", { reason: why(code) }))}">${DASH}', 'title="${esc(say("state.withheld", { reason: why(code) }))}">0']] }, async (page) => {
  await page.click("#mcT-rates");
  await page.waitForTimeout(150);
  const marks = await withheldText(page);
  ok(marks.length > 0 && marks.every((t) => t.startsWith("\u2014")), "dash");
}, NULLED);
await planted("a thin market drawn solid", { [MACRO_JS]: [['${mk.thin ? " \u25cb" : ""}', ""], ['mc-chip${mk.thin ? " warn" : ""}', "mc-chip"]] }, async (page) => {
  const chips = await page.evaluate(() => [...document.querySelectorAll("#mcM-cal .mc-chip")].map((c) => c.textContent));
  ok(chips.some((t) => t.includes("\u25cb")), "hollow");
}, macroPayload("odds-thin"));
await planted("the zone named Eastern", { "/assets/js/flows-ui.js": [[" TRT\"", " ET\""]] }, async (page) => {
  const text = await page.evaluate(() => document.getElementById("mc").innerText);
  ok(!ZONES.test(text), "zone");
});
await planted("a live read every thirty seconds", { [MACRO_JS]: [["LIVE_EVERY_MS = 300000", "LIVE_EVERY_MS = 30000"], ["LIVE_EVERY_MS = 300 * 1000", "LIVE_EVERY_MS = 30 * 1000"], ["LIVE_EVERY_MS = 5 * 60 * 1000", "LIVE_EVERY_MS = 30 * 1000"]] }, async (page) => {
  const reqs = [];
  page.on("request", (r) => reqs.push(r.url()));
  await page.clock.runFor(4 * 60 * 1000);
  ok(!reqs.some((u) => u.includes("/api/flows/macro/now")), "poll");
});
await planted("a live read while the tab is hidden", { [MACRO_JS]: [["if (!document.hidden) loadLive(needed())", "loadLive(needed())"], ["if (!S.liveOn || document.hidden) return;", "if (!S.liveOn) return;"]] }, async (page) => {
  const reqs = [];
  page.on("request", (r) => reqs.push(r.url()));
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); });
  await page.clock.runFor(10 * 60 * 1000);
  ok(!reqs.some((u) => u.includes("/api/flows/macro/now")), "hidden");
});

const ADDRESS = /\b0x[0-9a-fA-F]{20,}\b/;
const longSentences = (texts) => texts.flatMap((t) => t.split(/(?<=[.!?])\s+|\s·\s/)).filter((x) => x.trim().split(/\s+/).length > 14);
async function scanTabs(page) {
  const out = { text: "", long: [], missingSrc: [] };
  for (const tab of TABS) {
    await page.click("#mcT-" + tab);
    await page.waitForTimeout(120);
    await page.waitForFunction(() => {
      const v = document.querySelector(".mc-view:not([inert])");
      return !!v && [...v.querySelectorAll(".mc-mod")].filter((m) => m.offsetParent !== null)
        .every((m) => m.querySelectorAll(".mc-body > :not(.mc-note)").length === 0 || ((m.querySelector(".mc-src") || {}).textContent || "").trim() !== "");
    }, null, { timeout: 8000 }).catch(() => null);
    const r = await page.evaluate(() => {
      const v = document.querySelector(".mc-view:not([inert])");
      return {
        text: v.innerText,
        notes: [...v.querySelectorAll(".mc-note, .mc-line")].map((e) => e.textContent),
        mods: [...v.querySelectorAll(".mc-mod")].filter((m) => m.offsetParent !== null).map((m) => ({ id: m.dataset.m, src: (m.querySelector(".mc-src") || {}).textContent || "", body: m.querySelectorAll(".mc-body > :not(.mc-note)").length })),
      };
    });
    out.text += "\n" + r.text;
    out.long.push(...longSentences(r.notes));
    out.missingSrc.push(...r.mods.filter((m) => m.src.trim() === "" && m.body > 0).map((m) => tab + ":" + m.id));
  }
  return out;
}
{
  const { page, context } = await openMacro(browser);
  await settle(page);
  const r = await scanTabs(page);
  eq(r.long, [], "no sentence on any tab runs past fourteen words");
  ok(!ADDRESS.test(r.text), "no wallet-shaped address is rendered on any tab");
  ok(!BANNED.test(r.text), "no provider name and no tape on any tab");
  eq(r.missingSrc, [], "every module on every tab names its source");
  await context.close();
}
const PUT = 'const put = (m, html) => { const b = $("mcB-" + m); if (b) b.innerHTML = html; };';
const plantText = (extra) => ({ [MACRO_JS]: [[PUT, 'const put = (m, html) => { const b = $("mcB-" + m); if (b) b.innerHTML = html + \'<p class="mc-note">' + extra + '</p>\'; };']] });
await planted("a sentence over fourteen words", plantText("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen."), async (page) => eq((await scanTabs(page)).long, [], "long"));
await planted("the word vendor in the text", plantText("The vendor says so."), async (page) => ok(!BANNED.test((await scanTabs(page)).text), "vendor"));
await planted("the word tape in the text", plantText("From the tape."), async (page) => ok(!BANNED.test((await scanTabs(page)).text), "tape"));
await planted("an address rendered", plantText("0x" + "ab".repeat(20)), async (page) => ok(!ADDRESS.test((await scanTabs(page)).text), "address"));
await planted("a module with no source tag", { [MACRO_JS]: [['const srcSet = (m, text) => { const s = $("mcS-" + m); if (s) s.textContent = text; };', 'const srcSet = () => {};']] }, async (page) => eq((await scanTabs(page)).missingSrc, [], "src"));


const CHARTS_JS = "/assets/js/flows-macro-charts.js";
const twoDigit = (body) => {
  const c = structuredClone(body);
  const cut = (l) => (typeof l === "string" ? l.replace(/^([A-Z][a-z]{2}) 20(\d{2})$/, "$1 $2") : l);
  for (const x of Object.values(c.futures.products || {})) if (x && x.label) x.label = cut(x.label);
  for (const cv of Object.values(c.futures.curves || {})) for (const pt of cv.points || []) pt[1] = cut(pt[1]);
  return c;
};
const OLD = twoDigit(base);
const labelsOf = async (page, payload) => {
  const out = await page.evaluate((m) => {
    const F = window.FlowsUI.F;
    const pick = (k) => m.rates.curve.find((c) => c[0] === k);
    const froms = [...new Set(["2year", "10year", "30year"].map(pick).filter((c) => c && c[3] !== null && c[4]).map((c) => c[4]))];
    const rt = document.getElementById("mcB-rt"), cm = document.getElementById("mcB-cm");
    return {
      since: froms.length === 1 ? "Changes are since " + F.day(froms[0]) + "." : null,
      rtNote: rt ? (rt.querySelector(".mc-note") || {}).textContent || "" : "",
      rtTitles: rt ? [...rt.querySelectorAll(".mc-row > span.r[title]")].map((e) => e.getAttribute("title")).filter(Boolean) : [],
      tyTitle: (document.getElementById("mcH-ty") || {}).title || "",
      tySince: "Changes are since " + F.day(pick("10year")[4]) + ".",
      cmNote: cm ? [...cm.querySelectorAll(".mc-note")].map((e) => e.textContent).join(" ") : "",
      copper: cm ? ([...cm.querySelectorAll(".mc-tile")].find((t) => t.querySelector(".k").textContent === "Copper") || { getAttribute: () => null }).getAttribute("title") : null,
      eq: [...document.querySelectorAll("#mcB-eq .mc-tile .k")].map((e) => e.textContent),
    };
  }, payload);
  await page.click("#mcT-futures");
  await page.waitForFunction(() => document.querySelectorAll("#mcFuChart svg text").length > 0, null, { timeout: 8000 }).catch(() => {});
  out.ticks = await page.evaluate(() => [...document.querySelectorAll("#mcFuChart svg text")].map((t) => t.textContent).filter((t) => /^[A-Z][a-z]{2}\b/.test(t)));
  out.board = await page.evaluate(() => [...document.querySelectorAll("#mcB-fub .mc-row small")].map((e) => e.textContent).filter((t) => /^[A-Z][a-z]{2} /.test(t)));
  return out;
};
const MONTH_FULL = /^[A-Z][a-z]{2} 20\d{2}$/;
const labelsHold = (r) => {
  eq(r.rtNote.endsWith(r.since), true, `the Overview's rates name the date their changes are measured from (${r.rtNote})`);
  ok(r.rtTitles.length === 3 && r.rtTitles.every((t) => /^Changes are since /.test(t)), `each rate's change carries its date in its title (${r.rtTitles.join(" | ")})`);
  eq(r.tyTitle, r.tySince, "the 10-year tile's title names the date its change is from, not a count of sessions");
  ok(/Monthly series/.test(r.cmNote), `the Overview's commodities say that copper is a monthly series (${r.cmNote})`);
  ok(/Monthly series/.test(r.copper || ""), `and the copper tile says so in its title (${r.copper})`);
  ok(r.eq.length === 4 && r.eq.every((k) => MONTH_FULL.test(k.split(" · ")[1] || "")), `every index future names its contract month and full year (${r.eq.join(" | ")})`);
  ok(r.ticks.length >= 2 && r.ticks.every((t) => /^[A-Z][a-z]{2} ’\d{2}$/.test(t)), `the contract curve's ticks print the year with an apostrophe, never as a day (${r.ticks.join(" | ")})`);
  ok(r.board.length >= 4 && r.board.every((t) => MONTH_FULL.test(t)), `the futures board names each contract's month and full year (${r.board.join(" | ")})`);
};
for (const [label, payload] of [["a payload with full years", base], ["a payload stored before the change, with two-digit years", OLD]]) {
  const { page, context } = await openMacro(browser, { payload });
  await settle(page);
  const r = await labelsOf(page, payload);
  labelsHold(r);
  ok(true, `the labels hold for ${label}`);
  await context.close();
}
const labelCheck = async (page) => labelsHold(await labelsOf(page, OLD));
await planted("a stored two-digit year printed as it came", { [MACRO_JS]: [['const monthOf = (label) => (typeof label === "string" ? label.replace(/^([A-Z][a-z]{2}) (\\d{2})$/, "$1 20$2") : "");', "const monthOf = (label) => label;"]] }, labelCheck, OLD);
await planted("the Overview's rates with no date of comparison", { [MACRO_JS]: [['const since = froms.length === 1 ? " " + say("rates.since", { date: F.day(froms[0]) }) : "";', 'const since = "";']] }, labelCheck, OLD);
await planted("copper in the Overview with no monthly note", { [MACRO_JS]: [['const monthly = [c.wti, c.brent, c.copper].some((x) => x && x.status === "ok" && x.interval === "monthly");', "const monthly = false;"]] }, labelCheck, OLD);
await planted("the contract curve's ticks as a day of the month", { [CHARTS_JS]: [['const monthTick = (l) => monthFull(l).replace(/^([A-Z][a-z]{2}) 20(\\d{2})$/, "$1 \\u2019$2");', 'const monthTick = (l) => monthFull(l).replace(/^([A-Z][a-z]{2}) 20(\\d{2})$/, "$1 $2");']] }, labelCheck, OLD);

await browser.close();
console.log(`flows-macro-render: ${checks} checks`);
