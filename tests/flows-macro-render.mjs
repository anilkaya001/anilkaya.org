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
  const { page, context } = await openMacro(browser, { viewport: { width: 1440, height: 900 } });
  await settle(page);
  const labels = await page.$$eval("#mcSub button", (a) => a.map((b) => b.textContent.trim()));
  ok(labels.length >= 2, "at a width that drops a module the view shows a switch");
  eq(labels[0], "Main modules", "whose first segment says it holds the main modules");
  ok(!labels.includes("Board"), "and no segment is called Board");
  await context.close();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayWord = (iso) => MONTHS[Number(iso.slice(5, 7)) - 1] + " " + Number(iso.slice(8, 10));
const signedPct = (x) => (x < 0 ? "\u2212" : "+") + Math.abs(x * 100).toFixed(2) + "%";
const sourceLines = (page) => page.evaluate(() => ({ mv: document.getElementById("mcS-mv").textContent.trim(), eq: document.getElementById("mcS-eq").textContent.trim() }));
const moversCheck = async (page) => {
  const s = await sourceLines(page);
  ok(/^Nightly, as of /.test(s.eq), "the equity module names its nightly source");
  eq(s.mv, s.eq, "the movers module carries the same nightly source line as the equity module");
  ok(!/Read |refreshed/.test(s.mv), "and does not claim a read time or a refresh");
};
const oddsCheck = async (page) => {
  const rows = await page.evaluate(() => [...document.querySelectorAll("#mcM-cal .mc-row")].filter((r) => r.offsetParent !== null).map((r) => {
    const nm = r.querySelector(".nm");
    const sm = nm.querySelector("small");
    return { name: nm.querySelector("b").textContent, small: sm ? sm.textContent : null, title: nm.getAttribute("title"), over: nm.scrollHeight > nm.clientHeight + 1, height: Math.round(r.getBoundingClientRect().height) };
  }));
  ok(rows.length >= 2, "the calendar and odds module shows event rows");
  let withMarket = 0;
  for (const row of rows) {
    const ev = base.odds.events.find((e) => e.event === row.name);
    ok(!!ev, "the row " + row.name + " is an event of the payload");
    const mk = ev.markets[0];
    if (mk) {
      withMarket++;
      eq(row.small, (mk.outcome ? mk.outcome + ": " : "") + mk.question, "the " + row.name + " row prints its market's outcome and question under the name");
      eq(row.title, mk.question, "and carries the whole question in its title");
    } else {
      eq(row.small, null, "the " + row.name + " row has no market and prints no question");
    }
    ok(!row.over, "the " + row.name + " row's name cell does not overflow vertically");
    eq(row.height, 36, "the " + row.name + " row stays 36 px tall");
  }
  ok(withMarket >= 2, "at least two rows carry a market question");
};
for (const [w, h] of [[1440, 820], [1920, 1080]]) {
  const { page, context } = await openMacro(browser, { viewport: { width: w, height: h } });
  await settle(page);
  await oddsCheck(page);
  const chips = await page.$$eval("#mcM-cal .mc-chip", (a) => a.map((c) => c.textContent.trim()));
  ok(chips.length >= 2 && chips.every((t) => /\d+%/.test(t)), `${w}x${h}: the chips still print the market's percentage`);
  await context.close();
}
{
  const { page, context } = await openMacro(browser, { viewport: { width: 1920, height: 1080 } });
  await settle(page);
  await moversCheck(page);
  await context.close();
}
const seasonCheck = async (page) => {
  await page.click("#mcT-season");
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => {
    const out = {};
    for (const id of ["sef", "sep"]) {
      const body = document.getElementById("mcB-" + id);
      const heads = [...body.querySelectorAll(".mc-int.mc-h")];
      const rows = body.querySelector(".mc-rows");
      const h = heads[0];
      const data = rows ? [...rows.querySelectorAll(".mc-int")].find((x) => x.children.length === 6 && x.offsetParent !== null) : null;
      const right = (el, i) => Math.round(el.children[i].getBoundingClientRect().right);
      out[id] = {
        count: heads.length,
        before: !!h && !!rows && h.nextElementSibling === rows,
        hidden: h ? h.getAttribute("aria-hidden") : null,
        cells: h ? [...h.children].map((c) => c.textContent) : [],
        inRows: rows ? rows.querySelectorAll(".mc-h").length : 0,
        gap2: h && data ? Math.abs(right(h, 1) - right(data, 1)) : 99,
        gap4: h && data ? Math.abs(right(h, 3) - right(data, 3)) : 99,
        note: [...body.querySelectorAll(".mc-note")].map((n) => n.textContent).join(" "),
      };
    }
    return out;
  });
  eq(r.sef.count, 1, "the funds table has one header row");
  ok(r.sef.before, "and it sits directly above the rows");
  eq(r.sef.hidden, "true", "and is hidden from assistive technology, the rows carrying their own labels");
  eq(r.sef.inRows, 0, "and is not one of the rows the fitter trims");
  eq(r.sef.cells, ["Ticker", "Yrs", "Share up, 95%", "Up", "Average, 95%", ""], "the funds header names each column");
  ok(r.sef.note.includes(COPY["season.key"]), "the funds note carries the key to the tags");
  ok(r.sef.gap2 <= 2 && r.sef.gap4 <= 2, "the funds header's right-aligned columns line up with the rows");
  eq(r.sep.count, 1, "the screen table has one header row");
  ok(r.sep.before, "and it sits directly above the rows");
  eq(r.sep.hidden, "true", "and is hidden from assistive technology");
  eq(r.sep.inRows, 0, "and is not one of the rows the fitter trims");
  eq(r.sep.cells, ["Ticker", "Yrs", "Share up, 95%", "Up", "Sector", "Passes"], "the screen header names each column");
  ok(r.sep.gap2 <= 2 && r.sep.gap4 <= 2, "the screen header's right-aligned columns line up with the rows");
};
{
  const { page, context } = await openMacro(browser);
  await settle(page);
  await seasonCheck(page);
  ok(COPY["season.key"].split(/\s+/).length <= 14, "the seasonality key is at most fourteen words");
  await context.close();
}
const futuresCheck = async (page) => {
  await page.click("#mcT-futures");
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => {
    const notes = [...document.querySelectorAll("#mcB-ful .mc-note")];
    return { last: notes.length ? notes[notes.length - 1].textContent : "", counts: [...document.querySelectorAll("#mcB-ful .mc-bar2 small")].map((s) => s.textContent) };
  });
  eq(r.last, COPY["futures.crossed"] + " " + COPY["futures.none"], "the large prints note explains the counts first and the dash second");
  ok(!/aggressor/i.test(r.last), "and does not claim the feed reports no side");
  ok(r.counts.length >= 1 && r.counts.every((t) => /^\d+\/\d+\/\d+( \+\d+x)?$/.test(t)), "the counts the key explains are buy/sell/no-side with an optional crossed tally");
};
const ratesCheck = async (page) => {
  await page.click("#mcT-rates");
  await page.waitForTimeout(200);
  const rows = await page.evaluate(() => [...document.querySelectorAll("#mcM-ind .mc-eco")].map((r) => ({ name: r.children[0].textContent.trim(), chg: r.children[2] ? r.children[2].textContent.trim() : "", age: r.children[3] ? r.children[3].textContent.trim() : "", title: r.getAttribute("title") || "" })));
  const named = rows.filter((r) => r.age !== "");
  ok(named.length >= 6, "the economy rows carry an age column");
  for (const r of named) {
    ok(/^[A-Z][a-z]{2} \d{1,2} \u00b7 \d+ d old$/.test(r.age), `${r.name}: the age reads as an age (${r.age})`);
    ok(!/release/i.test(r.title) && /days before the session/.test(r.title), `${r.name}: the title says days before the session and never a release`);
  }
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  const econ = (k) => base.economy[k];
  eq(by.CPI.age, dayWord(econ("cpi").last[0]) + " \u00b7 " + econ("cpi").ageDays + " d old", "the CPI row prints the payload's date and age");
  eq(by.CPI.chg, (econ("cpi").chgPrev < 0 ? "\u25bc " : "\u25b2 ") + signedPct(econ("cpi").chgPrev), "an index series keeps its relative percent");
  eq(by.Inflation.chg.includes("%"), false, "a percent-unit series prints no percent sign in its change column");
  ok(/ pt$/.test(by.Inflation.chg), "but prints points");
};
const rateWorld = macroPayload("ok", (w) => {
  const d = w.economy.unemployment.body.data.data;
  d[d.length - 2].value = 4.1;
  d[d.length - 1].value = 4.2;
});
const wideWorld = macroPayload("ok", (w) => {
  const d = w.economy.unemployment.body.data.data;
  d[d.length - 2].value = 16.4;
  d[d.length - 1].value = 4.1;
});
const cutOf = (page) => page.evaluate(() => [...document.querySelectorAll("#mcM-ind .mc-eco")].flatMap((r) => [...r.children].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => r.children[0].textContent.trim() + ": " + c.textContent.trim())));
const pointsCheck = async (page) => {
  await ratesCheck(page);
  const u = await page.evaluate(() => { const r = [...document.querySelectorAll("#mcM-ind .mc-eco")].find((x) => x.children[0].textContent.trim() === "Unemployment"); return { chg: r.children[2].textContent.trim(), title: r.getAttribute("title") }; });
  eq(u.chg, "\u25b2 +0.10 pt", "a rate going from 4.1 to 4.2 percent prints +0.10 pt");
  ok(u.title.includes("+0.10 pt against the previous point"), "and its title says so");
};
for (const [w, h] of [[1920, 1080], [1440, 820], [1024, 768]]) {
  const { page, context } = await openMacro(browser, { payload: wideWorld, viewport: { width: w, height: h } });
  await settle(page);
  await page.click("#mcT-rates");
  await page.waitForFunction(() => document.querySelectorAll("#mcM-ind .mc-eco").length >= 6);
  await page.waitForTimeout(200);
  const u = await page.evaluate(() => { const r = [...document.querySelectorAll("#mcM-ind .mc-eco")].find((x) => x.children[0].textContent.trim() === "Unemployment"); return r.children[2].textContent.trim(); });
  eq(u, "\u25bc \u221212.30 pt", `${w}x${h}: the widest change prints in full`);
  eq(await cutOf(page), [], `${w}x${h}: no cell of an economy row is cut by its column`);
  await context.close();
}
{
  const { page, context } = await openMacro(browser, { payload: rateWorld });
  await settle(page);
  await pointsCheck(page);
  await context.close();
}
{
  const { page, context } = await openMacro(browser);
  await settle(page);
  await futuresCheck(page);
  await context.close();
}

{
  const { page, context } = await openMacro(browser, { reduced: true });
  await settle(page);
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  eq(running, 0, "under reduced motion no animation runs");
  await context.close();
}

async function planted(name, patch, check, payload = null, extra = {}) {
  const { page, context } = await openMacro(browser, { patch, payload, ...extra });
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


await planted("movers stamped as a live read", { [MACRO_JS]: [['srcSet("mv", srcNightly());', 'srcSet("mv", say("src.live.hero", { time: F.time(mv.asOf) }));']] }, moversCheck, null, { viewport: { width: 1920, height: 1080 } });
await planted("an odds chip with no question", { [MACRO_JS]: [['${mk ? `<small>${esc((mk.outcome ? mk.outcome + ": " : "") + mk.question)}</small>` : ""}', ""]] }, oddsCheck);
await planted("the seasonality tables with no header", { [MACRO_JS]: [['const seHead = (a, b) => `<div class="mc-int mc-h"', 'const seHead = (a, b) => `<div hidden class="mc-int mc-h"']] }, seasonCheck);
await planted("the futures note dropping the counts key", { [MACRO_JS]: [['say("futures.crossed"))} ${esc(say("futures.none"))}', 'say("futures.none"))}']] }, futuresCheck);
await planted("an age without its word", { [MACRO_JS]: [["${e.ageDays} d old</small>", "${e.ageDays} d</small>"]] }, ratesCheck);
await planted("a change column too narrow for its figure", { "/assets/css/flows-macro.css": [["minmax(0, 1.35fr) 76px minmax(0, 1.15fr) 72px", "minmax(0, 1.35fr) 40px minmax(0, 1.15fr) 72px"]] }, async (page) => {
  await page.click("#mcT-rates");
  await page.waitForFunction(() => document.querySelectorAll("#mcM-ind .mc-eco").length >= 6);
  await page.waitForTimeout(200);
  eq(await cutOf(page), [], "cut");
}, wideWorld);
await planted("a rate change printed as a relative percent", { [MACRO_JS]: [['/percent/i.test(e.unit || "")', "false"]] }, pointsCheck, rateWorld);
await planted("the first segment called Board", { [MACRO_JS]: [['[["", "Main modules"],', '[["", "Board"],']] }, async (page) => {
  const labels = await page.$$eval("#mcSub button", (a) => a.map((b) => b.textContent.trim()));
  eq(labels[0], "Main modules", "first segment");
}, null, { viewport: { width: 1440, height: 900 } });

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

const LACK = "The figures could not be read just now.";
const PENDING = COPY["state.pending"];
const MACRO_URL = "/api/flows/macro";
const cases = {
  http500: { macroStatus: 500 },
  http503: { macroStatus: 503 },
  dropped: { onRoute: async (route, u) => { if (u.pathname === MACRO_URL) { await route.abort(); return true; } return false; } },
  unreadable: { onRoute: async (route, u) => { if (u.pathname === MACRO_URL) { await route.fulfill({ contentType: "application/json", body: JSON.stringify({ status: "unreadable", why: "not_published" }) }); return true; } return false; } },
};
const settled = (page) => page.waitForFunction(([lack, pend]) => {
  const t = document.querySelector("#mcStatus").textContent.trim();
  const u = window.FlowsUI && window.FlowsUI.macro && window.FlowsUI.macro.state();
  return (t === "Macro board loaded." || t === lack || t === pend) && Boolean(u && u.painters) && !u.pending;
}, [LACK, PENDING], { timeout: 8000 });
const openCase = async (opts, patch) => {
  const o = await openMacro(browser, { ...opts, patch });
  await settled(o.page);
  return o;
};
const failedFaults = async (page) => {
  const bad = [];
  const status = (await page.textContent("#mcStatus")).trim();
  if (status !== LACK) bad.push("status: " + status);
  const hero = await page.$$eval("#mcHero .mc-cv", (a) => a.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
  if (!hero.length || !hero.every((t) => t.includes(LACK))) bad.push("hero: " + hero.join("|"));
  const heroTitles = await page.$$eval("#mcHero .mc-cv .mc-why", (a) => a.map((e) => e.title));
  if (!heroTitles.length || !heroTitles.every((t) => t === LACK)) bad.push("hero titles: " + heroTitles.join("|"));
  for (const tab of ["overview", "rates", "fx", "odds"]) {
    await page.click("#mcT-" + tab);
    await page.waitForFunction((t) => { const v = document.querySelector(".mc-view:not([inert])"); return v && v.dataset.v === t && v.querySelector(".mc-body"); }, tab);
    const v = await page.evaluate(() => { const view = document.querySelector(".mc-view:not([inert])"); return { text: view.innerText, bodies: [...view.querySelectorAll(".mc-body")].map((b) => ({ text: b.innerText, buttons: [...b.querySelectorAll("button.mc-all")].map((x) => x.textContent) })) }; });
    if (/has not published/.test(v.text)) bad.push(tab + ": wording of an unpublished key");
    const lacking = v.bodies.filter((b) => b.text.includes(LACK));
    if (!lacking.length) bad.push(tab + ": no module says the read failed");
    for (const b of lacking) if (b.buttons.filter((x) => x === "Retry").length !== 1) bad.push(tab + ": a failed module without exactly one Retry");
  }
  return bad;
};
const pendingFaults = async (page) => {
  const bad = [];
  const status = (await page.textContent("#mcStatus")).trim();
  if (status !== PENDING) bad.push("status: " + status);
  const v = await page.evaluate(() => ({ text: document.getElementById("mc").innerText, retry: [...document.querySelectorAll(".mc-body button")].filter((b) => b.textContent === "Retry").length, bodies: [...document.querySelectorAll(".mc-view:not([inert]) .mc-body")].map((b) => b.innerText) }));
  if (!v.bodies.some((t) => t.includes(PENDING))) bad.push("no module says the key is unpublished");
  if (v.text.includes(LACK)) bad.push("an unpublished key worded as a failed read");
  if (v.retry !== 0) bad.push("Retry offered for an unpublished key");
  return bad;
};
const retryFaults = async () => {
  const bad = [];
  let served = 0;
  const { page, context, requests } = await openCase({ onRoute: async (route, u) => { if (u.pathname === MACRO_URL && served++ === 0) { await route.fulfill({ status: 500, contentType: "application/json", body: "{}" }); return true; } return false; } });
  const reads = () => requests.filter((r) => r === MACRO_URL).length;
  if (reads() !== 1) bad.push("reads before retry: " + reads());
  const btn = page.locator("#mcB-eq button.mc-all");
  if ((await btn.count()) !== 1) bad.push("no Retry in the equity module");
  else {
    await btn.click();
    await page.waitForFunction(() => /loaded/.test(document.querySelector("#mcStatus").textContent), null, { timeout: 8000 });
    if (reads() !== 2) bad.push("reads after retry: " + reads());
    if (!/loaded/.test(await page.textContent("#mcStatus"))) bad.push("the retry did not load the board");
    const cells = await page.$$eval("#mcHero .mc-cv", (a) => a.filter((e) => !e.querySelector(".mc-why")).length);
    if (cells < 1) bad.push("the hero still shows dashes after the retry");
    if ((await page.locator(".mc-body button.mc-all").filter({ hasText: "Retry" }).count()) !== 0) bad.push("Retry still shown after recovery");
  }
  await context.close();
  return bad;
};

const inflightFaults = async (patch) => {
  const bad = [];
  let release = () => {};
  const gate = new Promise((res) => { release = res; });
  const o = await openMacro(browser, { patch, onRoute: async (route, u) => { if (u.pathname === MACRO_URL) await gate; return false; } });
  await o.page.waitForFunction(() => { const u = window.FlowsUI && window.FlowsUI.macro && window.FlowsUI.macro.state(); return Boolean(u && u.painters && u.pending); }, null, { timeout: 8000 });
  const v = await o.page.evaluate(() => ({ text: document.getElementById("mc").innerText, buttons: [...document.querySelectorAll("#mc .mc-body button")].map((b) => b.textContent), bodies: [...document.querySelectorAll(".mc-view:not([inert]) .mc-body")].map((b) => b.innerText), hero: [...document.querySelectorAll("#mcHero .mc-cv")].map((e) => e.textContent) }));
  if (v.text.includes(LACK)) bad.push("the failed-read wording while the read is in flight");
  if (v.buttons.length) bad.push("a button in a module while the read is in flight: " + v.buttons.join("|"));
  if (!v.bodies.some((t) => t.includes(PENDING))) bad.push("no module says the board is loading");
  if (v.hero.some((t) => t.includes(LACK))) bad.push("the hero says the read failed while it is in flight");
  release();
  await settled(o.page);
  if (!/loaded/.test(await o.page.textContent("#mcStatus"))) bad.push("the board did not load after the read");
  await o.context.close();
  eq(patchMisses.splice(0), [], "the planted build applied exactly once");
  return bad;
};
const focusFaults = async (patch) => {
  const bad = [];
  const { page, context } = await openCase({ macroStatus: 500 }, patch);
  const names = await page.$$eval("#mc .mc-body button.mc-all", (a) => a.map((b) => b.getAttribute("aria-label")));
  if (!names.length || !names.every((n) => /^Retry\b/.test(n || "") && /macro/i.test(n || ""))) bad.push("a Retry without a name that says what it retries: " + names.join("|"));
  await page.locator("#mcB-eq button.mc-all").focus();
  await page.keyboard.press("Enter");
  await settled(page);
  const where = await page.evaluate(() => { const a = document.activeElement; return { inside: Boolean(a && a.closest("#mc")), kind: a && (a.matches(".mc-body .mc-all") ? "retry" : a.id) }; });
  if (!where.inside) bad.push("focus fell out of the board after a failed retry: " + where.kind);
  await context.close();
  eq(patchMisses.splice(0), [], "the planted build applied exactly once");
  return bad;
};

for (const [name, opts] of Object.entries(cases)) {
  const { page, context, errors } = await openCase(opts);
  eq(await failedFaults(page), [], `${name}: a failed read says it could not be read, in every module, and offers Retry`);
  eq(errors, [], `${name}: no page error`);
  await context.close();
}
{
  const { page, context } = await openCase({ pending: true });
  eq(await pendingFaults(page), [], "a genuine pending body keeps the unpublished wording and offers no Retry");
  await context.close();
}
eq(await retryFaults(), [], "Retry re-runs the read and the board then draws");
eq(await inflightFaults(null), [], "while the read is in flight no module says it failed or offers Retry");
eq(await focusFaults(null), [], "every Retry names what it retries and focus stays in the board after a failed retry");

const caseWith = async (opts, patch, faults) => {
  const o = await openCase(opts, patch);
  const bad = await faults(o.page);
  await o.context.close();
  eq(patchMisses.splice(0), [], "the planted build applied exactly once");
  return bad;
};
const LACK_FN = 'const lack = () => (S.bad && !S.pending ? "The figures could not be read just now." : say("state.pending"));';
ok((await caseWith(cases.http500, { [MACRO_JS]: [[LACK_FN, 'const lack = () => say("state.pending");']] }, failedFaults)).length > 0, "PLANTED WRONG BUILD caught: a failed read worded as unpublished");
ok((await caseWith({ pending: true }, { [MACRO_JS]: [['S.bad = !body || body.status === "unreadable";', "S.bad = true;"]] }, pendingFaults)).length > 0, "PLANTED WRONG BUILD caught: an unpublished key worded as a failed read");
ok((await caseWith({ pending: true }, { [MACRO_JS]: [["${S.bad && !S.pending ? ' <button type=\"button\" class=\"mc-all\" aria-label=\"Retry the macro read\">Retry</button>' : \"\"}", " <button type=\"button\" class=\"mc-all\">Retry</button>"]] }, pendingFaults)).length > 0, "PLANTED WRONG BUILD caught: Retry offered for an unpublished key");
ok((await caseWith(cases.unreadable, { [MACRO_JS]: [['S.bad = !body || body.status === "unreadable";', "S.bad = !body;"]] }, failedFaults)).length > 0, "PLANTED WRONG BUILD caught: an unreadable stored row worded as unpublished");
ok((await inflightFaults({ [MACRO_JS]: [["S.pending = true;\n    S.bad = false;", "S.pending = true;\n    S.bad = true;"], ["S.bad && !S.pending ? ' <button", "S.bad ? ' <button"], ['(S.bad && !S.pending ?', "(S.bad ?"]] })).length > 0, "PLANTED WRONG BUILD caught: the failed-read wording and Retry while the read is in flight");
ok((await focusFaults({ [MACRO_JS]: [["S.refocus = true; boot();", "boot();"]] })).length > 0, "PLANTED WRONG BUILD caught: focus lost after a failed retry");
ok((await focusFaults({ [MACRO_JS]: [[' aria-label="Retry the macro read"', ""]] })).length > 0, "PLANTED WRONG BUILD caught: a Retry with no name of its own");
{
  const plant = { [MACRO_JS]: [['root.addEventListener("click", (e) => { if (!S.pending && e.target.closest(".mc-body .mc-all")) { S.refocus = true; boot(); } });', ""]] };
  let served = 0;
  const { page, context, requests } = await openCase({ onRoute: async (route, u) => { if (u.pathname === MACRO_URL && served++ === 0) { await route.fulfill({ status: 500, contentType: "application/json", body: "{}" }); return true; } return false; } }, plant);
  await page.locator("#mcB-eq button.mc-all").click();
  await page.evaluate(() => fetch("/api/flows/macro/now?part=barrier", { credentials: "same-origin" }).then((x) => x.text(), () => ""));
  const reads = requests.filter((r) => r === MACRO_URL).length;
  await context.close();
  eq(patchMisses.splice(0), [], "the planted build applied exactly once");
  ok(reads === 1, "PLANTED WRONG BUILD caught: a Retry that re-runs nothing");
}

await browser.close();
console.log(`flows-macro-render: ${checks} checks`);
