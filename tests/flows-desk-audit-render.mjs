import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { chromium } from "playwright";
import { hasNoEarnings } from "../shared/flows-premium.js";
import { openDesk, showView, chain, syxChain, engineBlock, nvdaAfter, REPO, landed } from "./desk-fixtures.mjs";

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); checks++; };
const flat = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

const DESK = "assets/js/flows-desk.js";
const serve = (rel, edits) => {
  let text = fs.readFileSync(new URL(rel, REPO), "utf8");
  for (const [a, b] of edits) { assert.equal(text.split(a).length - 1, 1, "mutant applies once: " + a.slice(0, 50)); text = text.replace(a, () => b); }
  const contentType = rel.endsWith(".css") ? "text/css" : "text/javascript";
  return async (p) => { await p.route(new RegExp("/" + rel.replace(/[.]/g, "\\.") + "(\\?.*)?$"), (r) => r.fulfill({ contentType, body: text })); };
};
const withContext = (ctx) => ({ newPage: () => ctx.newPage() });
const ready = (page, n) => page.waitForFunction((k) => document.querySelectorAll(".desk-chip.is-ok").length >= k, n, { timeout: 20000 });
const rowFacts = async (page, selector) => {
  await showView(page, "lines");
  await page.locator(selector + " .ui-info").first().click();
  await page.waitForSelector("#fxPop:popover-open");
  const facts = await page.$$eval("#fxPop dt", (dts) => Object.fromEntries(dts.map((dt) => [dt.textContent.trim(), dt.nextElementSibling.textContent.trim()])));
  await page.keyboard.press("Escape");
  await page.waitForSelector("#fxPop:not(:popover-open)", { state: "attached" });
  return facts;
};

const browser = await chromium.launch();
const errors = [];
try {
  {
    const NAMES = ["SYA", "SYB", "SYC", "SYD", "SYE"];
    const mk = (t, strat) => {
      const p = syxChain(t, { spot: 100 });
      p.rows = p.rows.map((r) => ({ ...r, strategy: strat, type: strat === "csp" ? "P" : "C" }));
      return p;
    };
    const probe = async (before) => {
      const held = [], held2 = [], seen = [];
      const page = await openDesk(browser, {
        payloads: Object.fromEntries(NAMES.map((t) => [t, (q) => mk(t, q.get("strategy"))])), query: "?t=SYA,SYB,SYC,SYD,SYE&strategy=csp", errors, before,
        onChain: async (route, u) => {
          const t = u.searchParams.get("t"), strat = u.searchParams.get("strategy");
          if (strat === "csp" && (t === "SYD" || t === "SYE")) { await new Promise((res) => held.push(res)); await route.fulfill({ status: 200, contentType: "application/json", headers: { "x-chain-age": "0" }, body: JSON.stringify(mk(t, "csp")) }); return true; }
          if (strat === "cc" && ["SYA", "SYB", "SYC"].includes(t)) await new Promise((res) => held2.push(res));
          return false;
        },
      });
      await page.waitForFunction(() => document.querySelectorAll(".desk-chip.is-ok").length >= 3, null, { timeout: 15000 });
      await showView(page, "lines");
      await page.locator("#deskStrategy .ui-seg-i", { hasText: /^Calls$/ }).click();
      await page.waitForTimeout(250);
      held.forEach((r) => r());
      await page.waitForTimeout(300);
      seen.push(...await page.evaluate(() => [...document.querySelectorAll("#dkList .dk-row")].map((r) => r.dataset.t + ":" + r.dataset.strategy)));
      held2.forEach((r) => r());
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => [...new Set([...document.querySelectorAll("#dkList .dk-row")].map((r) => r.dataset.strategy))]);
      await page.close();
      return { wrong: [...new Set(seen)].filter((x) => !x.endsWith(":cc")), after };
    };
    const good = await probe(null);
    eq(good.wrong, [], "SWITCHING PUTS TO CALLS WHILE TWO NAMES ARE STILL IN FLIGHT: a late response for the old side never reaches the Calls list");
    eq(good.after, ["cc"], "and when the new side lands every row is a call");
    const bad = await probe(serve(DESK, [["    invalidate(book.values());\n", ""]]));
    ok(bad.wrong.length > 0, "PLANTED WRONG BUILD IS CAUGHT: without the invalidation the old side's rows are listed under Calls (" + bad.wrong.join(",") + ")");
  }

  {
    const payload = (extra = {}) => chain({ ticker: "SYX101", spot: 100, asOf: "2026-09-29", lines: [{ type: "C", strike: 100, expiry: "2026-10-09", bid: 2.5 }, { type: "C", strike: 105, expiry: "2026-10-09", bid: 0.9 }], engine: engineBlock("SYX101", "2026-09-29", 50), source: "stock-state", extra: { generatedAt: "2026-09-29T15:00:00.000Z", ...extra } });
    const probe = async (before) => {
      let calls = 0;
      const page = await openDesk(browser, { payloads: { SYX101: payload() }, query: "?t=SYX101&strategy=cc", errors, before,
        onChain: async (route) => {
          calls++;
          if (calls === 1) { await route.fulfill({ status: 200, contentType: "application/json", headers: { "x-chain-age": "7200", "x-fresh-state": "stale", "x-fresh-reason": "throttled", "x-fresh-throttled": "1" }, body: JSON.stringify(payload()) }); return true; }
          return false;
        } });
      await ready(page, 1);
      const first = flat(await page.locator("#deskStatus").textContent());
      const title = await page.locator(".dk-chip-t").first().getAttribute("title");
      await page.click("#deskRefresh");
      await page.waitForFunction(() => !/kept at/.test(document.getElementById("deskStatus").textContent), null, { timeout: 5000 }).catch(() => {});
      const second = flat(await page.locator("#deskStatus").textContent());
      await page.close();
      return { first, second, title };
    };
    const on = (iso, plant = null) => async (p) => { await p.clock.setFixedTime(new Date(iso)); if (plant) await plant(p); };
    const THEN = "2026-09-30T09:00:00Z", NEXT_YEAR = "2027-01-04T09:00:00Z";
    const good = await probe(on(THEN));
    ok(/SYX101 is shown from the copy kept at Sep 29 18:00 TRT: the rate limit refused a fresh read, so Refresh returns the same copy until it lifts\./.test(good.first), "A KEPT COPY SERVED BECAUSE THE LIMITER REFUSED says so, with the copy's own read time in TRT: " + good.first.slice(0, 200));
    ok(!/Refresh requotes it/.test(good.first) && /older than this desk will call a price/.test(good.first), "and no longer promises that Refresh requotes it");
    ok(/kept copy/.test(good.title), "the chip says it too: " + good.title);
    ok(!/kept at/.test(good.second) && !/rate limit refused/.test(good.second), "the notice clears when a fresh copy arrives");
    const bad = await probe(on(THEN, serve(DESK, [['const kept = res.headers.get("X-Fresh-State") === "stale" ? String(res.headers.get("X-Fresh-Reason") || "") : null;', "const kept = null;"]])));
    ok(!/kept at/.test(bad.first), "PLANTED WRONG BUILD IS CAUGHT: a desk that ignores the header shows only the age");
    const later = await probe(on(NEXT_YEAR));
    ok(/kept at 2026-09-29 18:00 TRT:/.test(later.first), "ONCE THE YEAR HAS CHANGED the kept copy's time names its year: " + later.first.slice(0, 160));
    const yearless = await probe(on(NEXT_YEAR, serve("assets/js/flows-ui.js", [["a.slice(0, 4) === b.slice(0, 4)", "true"]])));
    ok(/kept at Sep 29 18:00 TRT:/.test(yearless.first), "PLANTED WRONG BUILD IS CAUGHT: a stamp that drops the year reads as this year's");
  }

  {
    const vmBox = {};
    vm.createContext(vmBox);
    vm.runInContext(fs.readFileSync(new URL(DESK, REPO), "utf8"), vmBox, { filename: DESK });
    const D = vmBox.__FlowsDeskTest;
    const plain = (x) => JSON.parse(JSON.stringify(x));
    const E = (over) => ({ date: "2026-10-20", announceTime: "premarket", issueType: "Common Stock", past: false, precedesSale: false, ...over });
    const lineOf = (crossesEarnings, expiry = "2026-10-09") => ({ crossesEarnings, expiry });
    const FLAGS = [true, false, null, undefined];

    ok(Object.isFrozen(D.REPORT_STATES) && plain(D.REPORT_STATES).join() === "inside,outside,unknown", "a report date is read as one of three states and no other: inside the expiry, not inside it, not known");
    ok(Object.isFrozen(D.REPORT_WHYS) && plain(D.REPORT_WHYS).join() === "unread,nodate,past,printed,sale,expiry,unstated", "and an unknown always carries one of seven named reasons");

    const READ = [
      ["no company read, the line says it is clear", null, lineOf(false), "unknown", "unread", null],
      ["no company read, the line says it crosses", null, lineOf(true), "unknown", "unread", null],
      ["a read that is not an object", "n/a", lineOf(false), "unknown", "unread", null],
      ["no date on an ordinary issue, the line says it is clear", E({ date: null }), lineOf(false), "unknown", "nodate", null],
      ["no date on a fund, the line says it is clear", E({ date: null, issueType: "ETF" }), lineOf(false), "outside", "fund", null],
      ["no date on a fund, the line was not checked", E({ date: null, issueType: "ETF" }), lineOf(null), "unknown", "nodate", null],
      ["a date that is not a day", E({ date: "2026-02-30" }), lineOf(false), "unknown", "nodate", null],
      ["a date that has passed", E({ date: "2026-09-15", past: true, precedesSale: true }), lineOf(false), "unknown", "past", null],
      ["a passed date on a line that says it crosses", E({ date: "2026-09-15", past: true }), lineOf(true), "unknown", "past", null],
      ["a report before the next sale", E({ date: "2026-09-29", precedesSale: true }), lineOf(false), "unknown", "printed", null],
      ["a report inside the line's life", E({ date: "2026-10-05" }), lineOf(true), "inside", "before", "2026-10-05"],
      ["a report after the line expires", E({ date: "2026-10-20" }), lineOf(false), "outside", "after", "2026-10-20"],
      ["the sale day with no time of day", E({ date: "2026-09-29", precedesSale: null }), lineOf(null), "unknown", "sale", "2026-09-29"],
      ["the expiry day with no time of day", E({ date: "2026-10-09" }), lineOf(null), "unknown", "expiry", "2026-10-09"],
      ["a dated report and a line that was never checked", E({ date: "2026-10-20" }), lineOf(undefined), "unknown", "unstated", "2026-10-20"],
    ];
    for (const [label, e, r, state, why, next] of READ) {
      const got = plain(D.reportReading(e, r));
      eq([got.state, got.why, got.next], [state, why, next], `${label}: ${state} (${why}), next report ${next === null ? "—" : next}`);
    }

    const NO_DATE = [null, undefined, 0, "x", E({ date: null }), E({ date: "" }), E({ date: "2026-02-30" }), E({ date: "10/20/2026" }), E({ date: 20261020 }), E({ date: null, issueType: null }), E({ date: null, issueType: 5 })];
    const rogue = [];
    NO_DATE.forEach((e, i) => FLAGS.forEach((f) => {
      const g = plain(D.reportReading(e, lineOf(f)));
      if (g.state !== "unknown" || g.next !== null || !["unread", "nodate"].includes(g.why)) rogue.push(`read ${i} with the line saying ${f}: ${g.state}/${g.why}`);
    }));
    eq(rogue, [], "WHATEVER THE LINES SAY, a read with no usable report date is not known and carries no date: a clear flag on a line never turns a missing date into 'not inside the expiry'");
    const fundRogue = [];
    for (const issue of ["ETF", "Index", "Mutual Fund", "etf", "Closed-End Fund", "Common Stock", "ADR", "REIT", ""]) {
      for (const f of FLAGS) {
        const g = plain(D.reportReading(E({ date: null, issueType: issue }), lineOf(f)));
        const want = hasNoEarnings(issue) && f === false ? ["outside", "fund"] : ["unknown", "nodate"];
        if (g.state !== want[0] || g.why !== want[1]) fundRogue.push(`${JSON.stringify(issue)} with ${f}: ${g.state}/${g.why}`);
      }
    }
    eq(fundRogue, [], "a fund reports no earnings only where the server's own fund test says so and the line was checked clear: the client agrees with hasNoEarnings on every issue type");
    const litOf = (src) => (src.match(/const FUND_ISSUE = (\/[^/\n]+\/[a-z]*);/) || [])[1] || null;
    const clientLit = litOf(fs.readFileSync(new URL(DESK, REPO), "utf8")), serverLit = litOf(fs.readFileSync(new URL("shared/flows-premium.js", REPO), "utf8"));
    ok(clientLit !== null && clientLit === serverLit, `the client's fund pattern is the server's (${clientLit} / ${serverLit})`);
    const gated = [];
    for (const f of FLAGS) {
      if (plain(D.reportReading(E({ date: "2026-09-15", past: true }), lineOf(f))).why !== "past") gated.push("past with " + f);
      if (plain(D.reportReading(E({ date: "2026-09-29", precedesSale: true }), lineOf(f))).why !== "printed") gated.push("printed with " + f);
    }
    eq(gated, [], "a date that has passed and a report that precedes the next sale are never judged by a line's flag, true or false");

    const briefOf = (e, flags, expiries = []) => plain(D.reportBrief(e, flags.map((f, i) => lineOf(f, expiries[i]))));
    eq(briefOf(null, [false, false]), { kind: "unread", date: null, issue: "", total: 2, inside: 0, outside: 0, unknown: 2, why: "unread" }, "no company read: every line is not known, whatever the lines' own flags say");
    eq(briefOf(E({ date: "2026-10-05" }), [true, false]), { kind: "dated", date: "2026-10-05", issue: "Common Stock", total: 2, inside: 1, outside: 1, unknown: 0, why: null }, "a dated report: one line inside, one not inside, none unknown");
    eq(briefOf(E({ date: "2026-10-20" }), [false, null]), { kind: "dated", date: "2026-10-20", issue: "Common Stock", total: 2, inside: 0, outside: 1, unknown: 1, why: "unstated" }, "a clear line beside one that was not checked keeps the unknown and says why");
    eq(briefOf(E({ date: "2026-10-09" }), [null, undefined], ["2026-10-09", "2026-10-16"]).why, null, "two different reasons for not knowing are not collapsed into one");
    eq([briefOf(E({ date: null, issueType: "ETF" }), [false, false]).kind, briefOf(E({ date: null, issueType: "ETF" }), [false, null]).kind], ["fund", "nodate"], "a fund is stated as reporting none only when every line was checked clear");
    eq([briefOf(E({ date: "2026-09-15", past: true }), [null]).kind, briefOf(E({ date: "2026-09-29", precedesSale: true }), [null]).kind, briefOf(E({ date: "2026-10-20" }), []).total], ["past", "printed", 0], "a passed date, a report before the sale and a symbol with no lines each have their own kind");
  }

  {
    const E = (over) => ({ date: "2026-10-20", announceTime: "premarket", issueType: "Common Stock", past: false, precedesSale: false, ...over });
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mdOf = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}`;
    const WHY = {
      unread: "the feed's company read did not answer",
      nodate: "the feed lists no next report date",
      past: (md) => `the last report date, ${md}, has passed and no next one is listed`,
      printed: (md) => `the ${md} report comes before the next sale and no next date is listed`,
      sale: (md) => `${md} is the sale day and the feed gives no time of day`,
      expiry: (md) => `${md} is the expiry day and the feed gives no time of day`,
      unstated: "the line was not checked against the report date",
    };
    const why = (key, iso) => (typeof WHY[key] === "function" ? WHY[key](mdOf(iso)) : WHY[key]);
    const unk = (s, key, { date = null, next = null, exp = "Oct 9" } = {}) => ({ state: "unknown", why: key, svgs: 1, text: `Report ${next === null ? "—" : mdOf(next)} · not known: ${why(key, date)}`, title: `Whether ${s}'s next report is inside the expiry (${exp}) is not known: ${why(key, date)}. Treat the cushion with that in mind.` });
    const ins = (s, date, exp) => ({ state: "inside", why: "before", svgs: 1, text: `Report ${mdOf(date)} · inside the expiry`, title: `${s}'s next report, ${mdOf(date)}, is inside the expiry (${exp}): this line outlives it, so the cushion on it is a diffusion number priced against a jump.` });
    const out = (s, date, exp) => ({ state: "outside", why: "after", svgs: 0, text: `Report ${mdOf(date)} · not inside the expiry`, title: `${s}'s next report, ${mdOf(date)}, is not inside the expiry (${exp}): it comes after this line expires.` });
    const fundRow = (s, issue, exp = "Oct 9") => ({ state: "outside", why: "fund", svgs: 0, text: "Report — · not inside the expiry (a fund reports none)", title: `${s} is a fund (${issue}) and reports no earnings, so no report is inside the expiry (${exp}).` });
    const leftovers = (texts) => texts.filter((t) => /\{\w+\}/.test(t) || /undefined|null|NaN/.test(t));
    const readMarks = (page, scope = "#dkList") => page.$$eval(scope + " .dk-row .dk-earn", (ns) => ns.map((n) => ({ t: n.closest(".dk-row").dataset.t, strike: n.closest(".dk-row").dataset.strike, earn: n.closest(".dk-row").dataset.earn, state: n.dataset.state, why: n.dataset.why, text: n.textContent.replace(/\s+/g, " ").trim(), title: n.title, svgs: n.querySelectorAll("svg").length })));
    const readSays = (page, scope = "#dkReport") => page.$$eval(scope + " .dk-rep-l", (ps) => ps.map((p) => ({ kind: p.dataset.kind, syms: p.dataset.syms, inside: p.dataset.inside, outside: p.dataset.outside, unknown: p.dataset.unknown, text: p.textContent.replace(/\s+/g, " ").trim() })));
    const mkLines = (t, earnings, flags, { expiries = [], bids = [] } = {}) => chain({ ticker: t, spot: 100, asOf: "2026-09-29", earnings, lines: flags.map((f, i) => ({ type: "C", strike: 100 + i * 5, expiry: expiries[i] || "2026-10-09", bid: bids[i] || 2.5 - i * 0.5, earnings: f })), engine: engineBlock(t, "2026-09-29", 50), source: "stock-state" });
    const unflagged = (p) => { for (const r of p.rows) delete r.crossesEarnings; return p; };

    const REPRO = "?t=SYX101,SYX102,SYX103&strategy=cc";
    const reproPayloads = () => Object.fromEntries(["SYX101", "SYX102", "SYX103"].map((t) => [t, syxChain(t, { spot: 100 })]));
    const UNREAD_MARK = `Report — · not known: ${WHY.unread}`;
    const UNREAD_SAYS = `SYX101, SYX102, SYX103: report inside the expiry? Not known — ${WHY.unread}.`;
    const UNREAD_LONG = new RegExp(`^Whether SYX10[123]'s next report is inside the expiry \\([A-Z][a-z]{2} \\d+\\) is not known: ${WHY.unread}\\. Treat the cushion with that in mind\\.$`);

    const repro = async (before = null) => {
      const page = await openDesk(browser, { payloads: reproPayloads(), query: REPRO, errors, before, viewport: { width: 1440, height: 900 } });
      await ready(page, 3);
      await showView(page, "lines");
      const read = { marks: await readMarks(page), says: await readSays(page), hidden: await page.$eval("#dkReport", (n) => n.hidden) };
      await page.close();
      return read;
    };
    const reproFailures = (r) => {
      const bad = [];
      if (!r.marks.length) bad.push("no line carries a report mark");
      for (const m of r.marks) {
        if (m.state !== "unknown" || m.why !== "unread") bad.push(`a line is read as ${m.state}/${m.why}`);
        if (m.text !== UNREAD_MARK) bad.push(`a line says ${JSON.stringify(m.text)}`);
      }
      if (r.hidden) bad.push("the statement is hidden");
      if (r.says.length !== 1 || r.says[0].text !== UNREAD_SAYS) bad.push(`the statement says ${JSON.stringify(r.says.map((s) => s.text))}`);
      return [...new Set(bad)];
    };

    const good = await repro();
    eq(reproFailures(good), [], `USER REPRO, THREE SYMBOLS WHOSE COMPANY READ DID NOT ANSWER (${good.marks.length} lines): every line says "${UNREAD_MARK}" and the Lines card says "${UNREAD_SAYS}"`);
    ok(good.marks.every((m) => m.svgs === 1 && m.earn === "unknown") && good.marks.length === Number(good.says[0].unknown) && good.says[0].inside === "0" && good.says[0].outside === "0", "each unknown line has its one glyph, and the statement counts every one of them as not known and none as inside or outside");
    ok(!good.marks.some((m) => /no report|no earnings|not inside|none/i.test(m.text)) && !/no report|not inside|no earnings/i.test(good.says[0].text), "an unknown is never worded as no report, no earnings or not inside the expiry");

    const badFlags = await repro(serve(DESK, [['if (!e || typeof e !== "object") return unknown("unread");', 'if (!e || typeof e !== "object") return r && r.crossesEarnings === false ? { state: "outside", why: "after", date: null, next: null, issue: "" } : unknown("unread");']]));
    ok(reproFailures(badFlags).some((f) => /read as outside/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: taking a line's own clear flag as the answer turns a company read that never came into 'not inside the expiry'");
    const badDash = await repro(serve(DESK, [['return T("rp-short", { d: F.day(rd.next), c: clause });', 'return T("rp-short", { d: rd.next === null ? "none" : F.day(rd.next), c: clause });']]));
    ok(reproFailures(badDash).some((f) => /says "Report none/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: an unknown date printed as 'none' instead of a dash shows on every line");
    const badWhy = await repro(serve(DESK, [['T("rp-unknown", { why: reportWhy(rd.why, rd.date) })', 'T("rp-unknown", { why: "" })']]));
    ok(reproFailures(badWhy).some((f) => /says "Report — · not known:"$/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: a line that drops its reason says only 'not known'");
    const badSay = await repro(serve(DESK, [["    renderReport(v.shown);\n", ""]]));
    ok(reproFailures(badSay).some((f) => /statement is hidden/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: a Lines view that never fills its statement says nothing about the report");

    const phone = async (before = null, query = REPRO) => {
      const page = await openDesk(browser, { payloads: reproPayloads(), query, errors, before, viewport: { width: 320, height: 568 } });
      await ready(page, 3);
      await showView(page, "lines");
      return page;
    };
    const firstScreen = (page) => page.evaluate(() => {
      const card = document.getElementById("dkLinesM").getBoundingClientRect(), rep = document.getElementById("dkReport"), r = rep.getBoundingClientRect();
      const first = document.querySelector("#dkList .dk-row").getBoundingClientRect();
      return { hidden: rep.hidden, seen: !rep.hidden && r.height > 0 && r.top >= card.top - 1 && r.bottom <= first.top + 1 && r.left >= card.left && r.right <= card.right + 1 && rep.scrollWidth <= rep.clientWidth + 1, text: rep.textContent.replace(/\s+/g, " ").trim(), sideways: document.documentElement.scrollWidth - innerWidth };
    });
    const screenOf = async (before) => { const page = await phone(before); const f = await firstScreen(page); await page.close(); return f; };
    {
      const page = await phone();
      const f = await firstScreen(page);
      eq([f.hidden, f.seen, f.text], [false, true, UNREAD_SAYS], "AT 320x568, THE USER'S VIEWPORT, the statement stands whole between the head of the Lines card and its first line: " + UNREAD_SAYS);
      ok(f.sideways <= 0, "and the page does not scroll sideways");
      ok((await readMarks(page)).every((m) => m.state === "unknown" && m.text === UNREAD_MARK), "every line under it says the same, a dash and its reason");
      await page.locator("#dkShowAll").click();
      await landed(page, ".dk-all-dlg[open]");
      const dlg = await page.evaluate(() => {
        const d = document.querySelector(".dk-all-dlg").getBoundingClientRect(), n = document.querySelector(".dk-all-dlg .dk-row:not([hidden]) .dk-earn"), q = (n.querySelector("svg") || n).getBoundingClientRect();
        return { says: document.getElementById("dkAllReport").textContent.replace(/\s+/g, " ").trim(), mark: n.textContent.replace(/\s+/g, " ").trim(), state: n.dataset.state, seen: q.top >= d.top && q.bottom <= d.bottom && q.bottom <= innerHeight && q.height > 0, count: document.querySelectorAll(".dk-all-dlg .dk-row").length };
      });
      eq([dlg.says, dlg.mark, dlg.state, dlg.seen], [UNREAD_SAYS, UNREAD_MARK, "unknown", true], `the Show all list, where a phone reads every line (${dlg.count}), opens on the same statement and its first line carries its mark, whose words are the dash and the reason`);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".dk-all-dlg[open]"));
      const once = await page.evaluate(() => { const all = [...document.querySelectorAll(".dk-rep-l")].filter((n) => n.getBoundingClientRect().height > 0), n = document.getElementById("dkReport"); return { n: all.length, role: n.getAttribute("role"), label: n.getAttribute("aria-label") }; });
      eq(once, { n: 1, role: "note", label: "Earnings report against the expiry" }, "the statement is on the page once, as a labelled note: lines and sizing share one screen, so sizing does not repeat it");
      await page.close();
    }
    const cutShort = await screenOf(serve("assets/css/flows-desk.css", [[".dk-rep-l { margin: 0; overflow-wrap: anywhere; }", ".dk-rep-l { margin: 0; white-space: nowrap; }"]]));
    ok(!cutShort.seen || cutShort.sideways > 0, "PLANTED WRONG BUILD IS CAUGHT: a statement kept on one line runs out of a 320 px card");
    const folded = await screenOf(serve(DESK, [["    mods.rep.hidden = mods.rep.childElementCount === 0;\n", "    mods.rep.hidden = true;\n"]]));
    ok(folded.hidden, "PLANTED WRONG BUILD IS CAUGHT: a fitter that folds the statement away leaves a 320x568 reader without it");

    {
      const page = await openDesk(browser, { payloads: reproPayloads(), query: REPRO + "&bp=50000", errors, viewport: { width: 320, height: 568 } });
      await ready(page, 3);
      await showView(page, "plan");
      await page.waitForFunction(() => document.getElementById("deskPlan").dataset.plan, null, { timeout: 15000 });
      const plan = await page.evaluate(() => ({
        caption: [...document.querySelectorAll("#deskPlan .dk-rp")].map((n) => ({ state: n.dataset.state, why: n.dataset.why, title: n.title, text: n.textContent.replace(/\s+/g, " ").trim() })),
        alts: [...document.querySelectorAll("#dkSizingM .dk-best .dk-alt")].map((a) => { const n = a.querySelector(".dk-alt-rp"); return n ? { state: n.dataset.state, why: n.dataset.why, text: n.textContent.replace(/\s+/g, " ").trim() } : null; }),
        sideways: document.documentElement.scrollWidth - innerWidth,
      }));
      eq(plan.caption.length, 1, "THE PLAN VIEW AT 320x568 WITH A BEST LINE: one report caption sits under the headline");
      ok(plan.caption[0].state === "unknown" && plan.caption[0].why === "unread" && plan.caption[0].text === UNREAD_MARK && UNREAD_LONG.test(plan.caption[0].title), "and it says in a line that the report is not known and why, with the whole sentence as its title: " + plan.caption[0].text);
      ok(plan.alts.length >= 2 && plan.alts.every((a) => a && a.state === "unknown" && a.text === UNREAD_MARK), `every next-best line carries its own dash and reason (${plan.alts.length} lines)`);
      ok(plan.sideways <= 0, "with no sideways scroll");
      await page.close();
    }

    const CASES = [
      ["SYX201", mkLines("SYX201", null, [false, false]), [unk("SYX201", "unread"), unk("SYX201", "unread")]],
      ["SYX202", mkLines("SYX202", E({ date: null, precedesSale: null }), [null, false]), [unk("SYX202", "nodate"), unk("SYX202", "nodate")]],
      ["SYX203", mkLines("SYX203", E({ date: null, precedesSale: null, issueType: "ETF" }), [false, false]), [fundRow("SYX203", "ETF"), fundRow("SYX203", "ETF")]],
      ["SYX204", mkLines("SYX204", E({ date: "2026-09-15", past: true, precedesSale: true }), [true, false]), [unk("SYX204", "past", { date: "2026-09-15" }), unk("SYX204", "past", { date: "2026-09-15" })]],
      ["SYX205", mkLines("SYX205", E({ date: "2026-09-29", precedesSale: true }), [false, true]), [unk("SYX205", "printed", { date: "2026-09-29" }), unk("SYX205", "printed", { date: "2026-09-29" })]],
      ["SYX206", mkLines("SYX206", E({ date: "2026-09-29", precedesSale: null }), [null, null]), [unk("SYX206", "sale", { date: "2026-09-29", next: "2026-09-29" }), unk("SYX206", "sale", { date: "2026-09-29", next: "2026-09-29" })]],
      ["SYX207", mkLines("SYX207", E({ date: "2026-10-09" }), [null, null]), [unk("SYX207", "expiry", { date: "2026-10-09", next: "2026-10-09" }), unk("SYX207", "expiry", { date: "2026-10-09", next: "2026-10-09" })]],
      ["SYX208", unflagged(mkLines("SYX208", E({ date: "2026-10-20" }), [null, null])), [unk("SYX208", "unstated", { date: "2026-10-20", next: "2026-10-20" }), unk("SYX208", "unstated", { date: "2026-10-20", next: "2026-10-20" })]],
      ["SYX209", mkLines("SYX209", E({ date: "2026-10-05" }), [false, true], { expiries: ["2026-10-02", "2026-10-16"] }), [out("SYX209", "2026-10-05", "Oct 2"), ins("SYX209", "2026-10-05", "Oct 16")]],
      ["SYX210", mkLines("SYX210", E({ date: "2026-10-20" }), [false, false]), [out("SYX210", "2026-10-20", "Oct 9"), out("SYX210", "2026-10-20", "Oct 9")]],
      ["SYX211", mkLines("SYX211", E({ date: "2026-10-20" }), [false, null]), [out("SYX211", "2026-10-20", "Oct 9"), unk("SYX211", "unstated", { date: "2026-10-20", next: "2026-10-20" })]],
      ["SYX212", mkLines("SYX212", null, [null, null]), [unk("SYX212", "unread"), unk("SYX212", "unread")]],
      ["SYX213", mkLines("SYX213", E({ date: "2026-10-14" }), [false, true], { expiries: ["2026-10-09", "2026-10-16"] }), [out("SYX213", "2026-10-14", "Oct 9"), ins("SYX213", "2026-10-14", "Oct 16")]],
      ["SYX214", mkLines("SYX214", E({ date: "2026-10-14" }), [false, false]), [out("SYX214", "2026-10-14", "Oct 9"), out("SYX214", "2026-10-14", "Oct 9")]],
    ];
    const SAYS = [
      { kind: "unread", syms: "SYX201 SYX212", inside: "0", outside: "0", unknown: "4", text: `SYX201, SYX212: report inside the expiry? Not known — ${why("unread")}.` },
      { kind: "nodate", syms: "SYX202", inside: "0", outside: "0", unknown: "2", text: `SYX202: report inside the expiry? Not known — ${why("nodate")}.` },
      { kind: "fund", syms: "SYX203", inside: "0", outside: "2", unknown: "0", text: "SYX203: no earnings report — a fund (ETF) reports none, so no report is inside the expiry." },
      { kind: "past", syms: "SYX204", inside: "0", outside: "0", unknown: "2", text: `SYX204: report inside the expiry? Not known — ${why("past", "2026-09-15")}.` },
      { kind: "printed", syms: "SYX205", inside: "0", outside: "0", unknown: "2", text: `SYX205: report inside the expiry? Not known — ${why("printed", "2026-09-29")}.` },
      { kind: "dated", syms: "SYX206", inside: "0", outside: "0", unknown: "2", text: `SYX206 reports Sep 29: inside the expiry? Not known (${why("sale", "2026-09-29")}).` },
      { kind: "dated", syms: "SYX207", inside: "0", outside: "0", unknown: "2", text: `SYX207 reports Oct 9: inside the expiry? Not known (${why("expiry", "2026-10-09")}).` },
      { kind: "dated", syms: "SYX208", inside: "0", outside: "0", unknown: "2", text: `SYX208 reports Oct 20: inside the expiry? Not known (${why("unstated")}).` },
      { kind: "dated", syms: "SYX209", inside: "1", outside: "1", unknown: "0", text: "SYX209 reports Oct 5: inside the expiry on 1 of 2 lines." },
      { kind: "dated", syms: "SYX210", inside: "0", outside: "2", unknown: "0", text: "SYX210 reports Oct 20, after every line here expires." },
      { kind: "dated", syms: "SYX211", inside: "0", outside: "1", unknown: "1", text: `SYX211 reports Oct 20: not inside the expiry on 1 of 2 lines, not known on 1 (${why("unstated")}).` },
      { kind: "dated", syms: "SYX213 SYX214", inside: "1", outside: "3", unknown: "0", text: "SYX213, SYX214 report Oct 14: inside the expiry on 1 of 4 lines." },
    ];
    const WANT = {};
    for (const [t, , rows] of CASES) rows.forEach((spec, i) => { WANT[`${t}|${100 + i * 5}`] = spec; });
    const matrix = async (before = null, extras = false) => {
      const names = CASES.map(([t]) => t);
      const page = await openDesk(browser, { payloads: Object.fromEntries(CASES.map(([t, p]) => [t, p])), query: "?t=" + names.join(",") + "&strategy=cc", errors, before, viewport: { width: 1440, height: 1000 } });
      await ready(page, names.length);
      await showView(page, "lines");
      const read = { marks: await readMarks(page), says: await readSays(page), hidden: await page.$eval("#dkReport", (n) => n.hidden) };
      if (extras) {
        read.status = await page.$$eval("#deskStatus .flows-status-l", (ns) => ns.map((n) => ({ text: n.textContent.replace(/\s+/g, " ").trim(), quiet: n.classList.contains("visually-hidden") })));
        read.firstTitle = await page.$eval("#dkList .dk-row .dk-earn", (n) => n.title);
        read.facts = await rowFacts(page, "#dkList .dk-row");
        read.copy = await page.$$eval("#dkCopy [data-k]", (ns) => Object.fromEntries(ns.map((n) => [n.dataset.k, n.textContent.replace(/\s+/g, " ").trim()])));
        read.html = await page.content();
      }
      await page.close();
      return read;
    };
    const matrixFailures = (read) => {
      const bad = [], seen = {};
      for (const m of read.marks) seen[`${m.t}|${m.strike}`] = m;
      for (const [key, spec] of Object.entries(WANT)) {
        const m = seen[key];
        if (!m) { bad.push(`${key}: no mark`); continue; }
        if (m.earn !== spec.state) bad.push(`${key} data-earn: ${m.earn}`);
        for (const f of ["state", "why", "text", "title", "svgs"]) if (m[f] !== spec[f]) bad.push(`${key} ${f}: ${JSON.stringify(m[f])}, wanted ${JSON.stringify(spec[f])}`);
      }
      if (JSON.stringify(read.says) !== JSON.stringify(SAYS)) bad.push("statements: " + JSON.stringify(read.says.map((s) => s.text)));
      return bad;
    };

    const full = await matrix(null, true);
    eq(matrixFailures(full), [], "FOURTEEN SYMBOLS, EVERY WAY A REPORT DATE CAN BE KNOWN OR NOT: each line's mark, its long sentence and its glyph, and the twelve statements above them, are exactly the wording below, two names that report on one day sharing one statement");
    eq(full.marks.length, 28, "all twenty-eight lines are marked");
    const unknownDash = full.marks.filter((m) => m.state === "unknown" && ["unread", "nodate", "past", "printed"].includes(m.why));
    ok(unknownDash.length === 10 && unknownDash.every((m) => /^Report — · not known: \S/.test(m.text)), `an unknown with no next date is a dash with its reason on every one of its lines (${unknownDash.length})`);
    ok(full.marks.filter((m) => m.state === "unknown").every((m) => /^Report (—|[A-Z][a-z]{2} \d+) · not known: \S.+[^:]$/.test(m.text) && /^Whether SYX2\d\d's next report is inside the expiry \(Oct \d+\) is not known: .+\. Treat the cushion with that in mind\.$/.test(m.title)), "and every unknown line names its reason in both its mark and its long sentence");
    eq(leftovers([...full.marks.flatMap((m) => [m.text, m.title]), ...full.says.map((s) => s.text), ...full.status.map((s) => s.text)]), [], "no placeholder, undefined or null is left in any report wording");
    const wanted = SAYS.map((s) => s.text);
    ok(wanted.every((w) => full.status.some((s) => s.text === w && s.quiet)) && full.status.filter((s) => !s.quiet).every((s) => !wanted.includes(s.text)), "the same statements are in the status line for a screen reader, each as its own visually hidden line, so the bar does not say it twice");
    eq(full.facts.Earnings, full.firstTitle, "the first line's disclosure carries its report sentence: " + full.facts.Earnings);
    const keys = ["rp-label", "rp-short", "rp-inside", "rp-outside", "rp-fund", "rp-unknown", "rq-inside", "rq-outside", "rq-unknown", "rq-one", "rq-every", "rq-allunk", "rs-inside", "rs-outside", "rs-fund", "rs-unknown", "rb-dated", "rb-dated0", "rb-after", "rb-after1", "rb-one", "rb-many", "rb-fund", "rb-unknown", "sm-ex", "sm-ex0", "sm-exn", "sm-exu"];
    const vmReasons = (() => { const b = {}; vm.createContext(b); vm.runInContext(fs.readFileSync(new URL(DESK, REPO), "utf8"), b); return [...b.__FlowsDeskTest.REPORT_WHYS]; })();
    const missing = [...keys, ...vmReasons.map((w) => "rw-" + w)].filter((k) => !full.copy[k]);
    eq(missing, [], "every report sentence the desk can ask for, including the seven reasons it builds by name, has its copy");
    ok(!/data provider/i.test(full.html) && !/data provider/i.test(JSON.stringify(full.copy)), "no page text names the data provider: it is the feed");

    const wrongFund = await matrix(serve(DESK, [['return crosses === false && FUND_ISSUE.test(issue) ? {', 'return crosses === false ? {']]));
    ok(matrixFailures(wrongFund).some((f) => /^SYX202\|\d+ state: "outside"/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: a missing date is called 'not inside the expiry' once a line says clear, though the symbol is no fund");
    const wrongNull = await matrix(serve(DESK, [['if (crosses === false) return { state: "outside", why: "after", date, next: date, issue: "" };', 'if (crosses !== true) return { state: "outside", why: "after", date, next: date, issue: "" };']]));
    ok(matrixFailures(wrongNull).some((f) => /^SYX206\|\d+ state: "outside"/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: a line that was never checked is called 'not inside the expiry'");
    const wrongCount = await matrix(serve(DESK, [["unknown: unknown.length, why:", "unknown: 0, why:"]]));
    ok(matrixFailures(wrongCount).some((f) => /^statements:/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: a statement that counts no line as not known drops the unknown and its reason");

    const SPEC = { SYX301: ins("SYX301", "2026-10-05", "Oct 9"), SYX302: out("SYX302", "2026-10-20", "Oct 9"), SYX303: unk("SYX303", "unread") };
    const SAYS_TRIO = ["SYX301 reports Oct 5: inside the expiry on its one line.", "SYX302 reports Oct 20, after its one line expires.", `SYX303: report inside the expiry? Not known — ${why("unread")}.`];
    const trio = async (before = null, whole = true) => {
      const page = await openDesk(browser, { payloads: { SYX301: mkLines("SYX301", E({ date: "2026-10-05" }), [true], { bids: [2.5] }), SYX302: mkLines("SYX302", E({ date: "2026-10-20" }), [false], { bids: [2] }), SYX303: mkLines("SYX303", null, [false], { bids: [1.5] }) }, query: "?t=SYX301,SYX302,SYX303&strategy=cc", errors, before, viewport: { width: 1440, height: 900 } });
      await ready(page, 3);
      const says = () => page.$$eval("#dkReport .dk-rep-l", (ps) => ps.map((p) => p.textContent.replace(/\s+/g, " ").trim()));
      const read = {};
      if (whole) {
        await page.waitForSelector("#dkReport .dk-rep-l");
        read.noBp = await says();
        await page.fill("#deskBP", "100");
        await page.waitForSelector("#deskPlan.dk-plan.is-empty");
        await page.waitForSelector("#dkReport .dk-rep-l");
        read.noBest = await says();
      }
      await page.fill("#deskBP", "50000");
      await page.waitForSelector("#deskPlan.dk-plan:not(.is-empty) .dk-plan-v b");
      read.head = flat(await page.locator("#deskPlan .dk-plan-v b").textContent());
      read.caption = await page.$$eval("#deskPlan .dk-rp", (ns) => ns.map((n) => ({ state: n.dataset.state, why: n.dataset.why, title: n.title, text: n.textContent.replace(/\s+/g, " ").trim() })));
      read.alts = await page.$$eval("#dkSizingM .dk-best .dk-alt", (as) => as.map((a) => { const n = a.querySelector(".dk-alt-rp"); return n ? { state: n.dataset.state, text: n.textContent.replace(/\s+/g, " ").trim(), title: n.title } : null; }));
      await page.close();
      return read;
    };
    const trioFailures = (read) => {
      const bad = [], sym = (/(SYX30[123])/.exec(read.head) || [])[1];
      if (!sym) return ["no best line: " + read.head];
      if (read.caption.length !== 1) bad.push(`${read.caption.length} captions under the best line`);
      else if (read.caption[0].text !== SPEC[sym].text || read.caption[0].title !== SPEC[sym].title || read.caption[0].state !== SPEC[sym].state) bad.push(`the caption for ${sym} says ${JSON.stringify(read.caption[0].text)}`);
      const others = Object.keys(SPEC).filter((k) => k !== sym);
      if (read.alts.length !== 2 || read.alts.some((a) => a === null)) bad.push(`next-best lines carry ${read.alts.map((a) => (a ? a.state : "nothing")).join(", ")}`);
      else if (JSON.stringify(read.alts.map((a) => a.text).sort()) !== JSON.stringify(others.map((k) => SPEC[k].text).sort())) bad.push("next-best lines say " + JSON.stringify(read.alts.map((a) => a.text)));
      return bad;
    };
    const plan = await trio();
    eq(plan.noBp, SAYS_TRIO, "WITH NO BUYING POWER the screen states the report for each symbol: " + SAYS_TRIO.join(" "));
    eq(plan.noBest, SAYS_TRIO, "and when nothing is affordable it still does, so the empty plan does not hide the report");
    eq(trioFailures(plan), [], `a plan with a best line (${plan.head}) captions it with its own sentence, and each of its two next-best lines carries its report state, whichever of inside, not inside and not known it is`);
    const noCaption = await trio(serve(DESK, [["        reportCaption(best),\n", ""]]), false);
    ok(trioFailures(noCaption).some((f) => /0 captions/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: a best deployment with no report caption says nothing about the report");
    const noAlt = await trio(serve(DESK, [["            reportAlt(r)))));", "            null))));"]]), false);
    ok(trioFailures(noAlt).some((f) => /carry nothing/.test(f)), "PLANTED WRONG BUILD IS CAUGHT: next-best lines with no report state cannot be told apart from clean ones");

    const crowded = (many) => Object.fromEntries(Array.from({ length: many ? 12 : 3 }, (_, i) => ["SYX4" + String(i + 1).padStart(2, "0"), mkLines("SYX4" + String(i + 1).padStart(2, "0"), E({ date: "2026-10-" + String(i + 10) }), [false, false])]));
    const crowd = async (many, before = null) => {
      const payloads = crowded(many), names = Object.keys(payloads);
      const page = await openDesk(browser, { payloads, query: "?t=" + names.join(",") + "&strategy=cc", errors, before, viewport: { width: 1024, height: 700 } });
      await ready(page, names.length);
      await showView(page, "lines");
      await page.waitForTimeout(300);
      const read = await page.evaluate(() => {
        const card = document.getElementById("dkLinesM").getBoundingClientRect(), list = document.getElementById("dkList"), rep = document.getElementById("dkReport");
        const rows = [...document.querySelectorAll("#dkList .dk-row:not([hidden])")].map((r) => r.getBoundingClientRect());
        return { hidden: rep.hidden, kids: rep.childElementCount, inCard: !rep.hidden && rep.getBoundingClientRect().bottom <= card.bottom + 1, whole: list.scrollHeight <= list.clientHeight + 1, rows: rows.length, rowsIn: rows.length > 0 && rows.every((q) => q.bottom <= card.bottom + 1) };
      });
      await page.close();
      return read;
    };
    const roomy = await crowd(false), tight = await crowd(true);
    eq([roomy.hidden, roomy.kids, roomy.inCard, roomy.whole, roomy.rowsIn], [false, 3, true, true, true], "AT 1024x700, three statements and whole lines share the Lines card");
    eq([tight.hidden, tight.kids, tight.whole, tight.rowsIn], [true, 12, true, true], "and when twelve names report on twelve days and leave no room for a line, the statements give way and the line stays whole: they remain in the sheet of every line and in the status line");
    const unfitted = await crowd(true, serve(DESK, [["    if (shown === 1 && over() && !mods.rep.hidden) {\n      mods.rep.hidden = true;\n      if (over()) mods.rep.hidden = false;\n      else shown = place();\n    }\n", ""]]));
    ok(!unfitted.whole || !unfitted.rowsIn, "PLANTED WRONG BUILD IS CAUGHT: statements that never give way to the line it is about leave that line cut off at the bottom of its card");
  }

  {
    const line = (type, strike, bid) => ({ type, strike, expiry: "2026-10-09", bid });
    const mk = (lines) => chain({ ticker: "SYX101", spot: 100, asOf: "2026-09-29", lines, engine: engineBlock("SYX101", "2026-09-29", 50), source: "stock-state" });
    const probe = async (payload, before = null, rank = "annualized") => {
      const page = await openDesk(browser, { payloads: { SYX101: payload }, query: "?t=SYX101&strategy=cc&bp=50000&rank=" + rank, errors, before, viewport: { width: 1440, height: 900 } });
      await ready(page, 1);
      await page.waitForFunction(() => document.getElementById("deskPlan").dataset.plan, null, { timeout: 15000 });
      const out = {
        sentence: await page.$eval("#deskPlan", (n) => n.dataset.plan),
        head: await page.locator("#deskPlan .dk-plan-v b").count() ? flat(await page.locator("#deskPlan .dk-plan-v b").textContent()) : null,
        collects: await page.locator("#deskPlan .dk-plan-v b").count() ? flat(await page.locator("#deskPlan .ui-metric").first().locator(".ui-metric-v").textContent()) : null,
        itm: await page.locator("#deskPlan .dk-itm").count() ? flat(await page.locator("#deskPlan .dk-itm").textContent()) : null,
      };
      await showView(page, "lines");
      out.order = await page.$$eval("#dkList .dk-row", (rs) => rs.map((r) => r.dataset.strike));
      out.collectTip = await page.$$eval("#dkList .dk-row .dk-col", (cs) => cs.map((c) => c.title));
      out.kinds = await page.$$eval("#dkList .dk-row .dk-k span", (ss) => ss.map((x) => x.textContent.trim()));
      await page.close();
      return out;
    };
    const both = mk([line("C", 80, 20.05), line("C", 105, 0.6)]);
    const good = await probe(both);
    ok(/earns \$300 of time value/.test(good.sentence) && /call expiring 2026-10-09/.test(good.sentence), "the best deployment is the 105 call that earns $300 of time value: " + good.sentence.slice(0, 150));
    eq(good.head, "5× SYX101 105 covered call", "not the 80 call that brings in $10,025 of cash");
    ok(good.kinds.length === 2 && good.kinds.every((k) => k === "covered call"), "and the Calls tab's lines are called covered calls: " + good.kinds.join(", "));
    eq(good.itm, null, "an out-of-the-money best line carries no in-the-money note");
    const only = await probe(mk([line("C", 80, 20.05)]));
    ok(/earns \$25 of time value/.test(only.sentence), "a deep in-the-money line earns its time value only: " + only.sentence.slice(0, 120));
    eq(only.collects, "$25", "its Earns is the time value, not the $10,025 cash in");
    ok(/Of the cash in, \$10,000 is the option's in-the-money value at today's price, not income; the time value is \$25\./.test(only.itm || ""), "and the card says how much of that is not income: " + only.itm);
    ok(only.collectTip.some((t) => /in-the-money value at today's price, which is not income/.test(t)) && only.collectTip.every((t) => /in time value on the capital/.test(t)), "and so does the Collect tooltip, whose return is a time-value return");
    const ranked = await probe(both, null, "collectible");
    eq(ranked.order, ["105", "80"], "the Time value collectible rank puts the line that earns more first, whatever it brings in as cash");
    const zero = await probe(mk([line("C", 80, 20.0)]));
    ok(/none has time value left at these quotes/.test(zero.sentence), "when every line is at its intrinsic value there is no best line and the plan says why: " + zero.sentence.slice(0, 120));
    const noTv0 = await probe(mk([line("C", 80, 20.0)]), serve(DESK, [['z.timeValueC > 0 && (!best', 'z.collectible > 0 && (!best']]));
    ok(!/none has time value left/.test(noTv0.sentence), "PLANTED WRONG BUILD IS CAUGHT: a best line chosen on any cash at all names a line that earns nothing");
    const gross = await probe(both, serve(DESK, [["z.affordable && z.timeValueC > 0 && (!best || betterDeployment(z, best.__sizing))", "z.affordable && (!best || z.collectible > best.__sizing.collectible)"]]));
    ok(/80/.test(gross.head), "PLANTED WRONG BUILD IS CAUGHT: choosing by gross cash picks the 80 call");
  }

  {
    const calls = (page) => page.asked.map((q) => q.get("rank"));
    const payloads = { SYX101: syxChain("SYX101", { spot: 100 }) };
    const probe = async (before) => {
      const page = await openDesk(browser, { payloads, query: "?t=SYX101&strategy=sc&rank=ratio", errors, before });
      await ready(page, 1);
      const asked = calls(page);
      await page.close();
      return asked;
    };
    eq(await probe(null), ["yieldOnCollateral"], "the short-call rank 'Premium ÷ collateral' asks the server for its top 120 by per-trip yield, the metric it is ranked by (the annualised cut held none of the true top ten)");
    const bad = await probe(serve(DESK, [['k === "edge" || k === "ratio" ? "yieldOnCollateral" : k', 'k === "edge" ? "yieldOnCollateral" : k === "ratio" ? "annualized" : k']]));
    eq(bad, ["annualized"], "PLANTED WRONG BUILD IS CAUGHT: mapping it back to the annualised cut is visible in the request");
  }

  {
    const mk = (forwards) => chain({ ticker: "SYX101", spot: 100, asOf: "2026-09-29", lines: [{ type: "C", strike: 100, expiry: "2026-10-09", bid: 2.5 }], engine: engineBlock("SYX101", "2026-09-29", 50), source: "stock-state", extra: { forwards } });
    const text = async (forwards, before = null) => {
      const page = await openDesk(browser, { payloads: { SYX101: mk(forwards) }, query: "?t=SYX101&strategy=cc", errors, before });
      await ready(page, 1);
      const facts = await rowFacts(page, "#dkList .dk-row");
      await page.close();
      return String(facts.Forward);
    };
    const own = async (f) => (await text(f)).replace(/ The engine prices delta, win % and EV on [\d.]+ \(the card's carry\)(, [\d.]+% from it)?\.$/, "");
    const engine = await text([{ expiry: "2026-10-09", method: "parity", pairs: 9, F: 100.1234 }]);
    ok(/ The engine prices delta, win % and EV on 100\.\d\d \(the card's carry\), \d+\.\d\d% from it\.$/.test(engine), "the line says which forward the engine priced delta, win % and EV on, and how far that is from the cushion's: " + engine);
    ok(/ The engine prices delta, win % and EV on 100\.\d\d \(the card's carry\)\.$/.test(await text([{ expiry: "2026-10-09", method: "rate-only", pairs: 0, F: null }])), "and when no forward figure is named it still names the engine's");
    eq(await own([{ expiry: "2026-10-09", method: "parity", pairs: 9, F: 100.1234 }]), "100.12, the chain's own put-call parity over 9 strikes. The cushion's volatility is inverted at it.", "a parity forward is named with its figure and the number of strikes that placed it");
    eq(await own([{ expiry: "2026-10-09", method: "carry", pairs: 0, F: 99.95 }]), "99.95, from the card's implied carry: the chain placed no parity forward for this expiry.", "a carry forward says so");
    eq(await own([{ expiry: "2026-10-09", method: "rate-only", pairs: 0, F: null }]), "the interest rate alone: the chain placed no parity forward for this expiry and the card holds no usable carry.", "the rate alone says so");
    eq(await text([]), "— this payload did not name a forward for this expiry.", "no entry is a dash with its reason");
    const cushionPage = await openDesk(browser, { payloads: { SYX101: mk([]) }, query: "?t=SYX101&strategy=cc", errors });
    await ready(cushionPage, 1);
    const cushion = await cushionPage.$eval('#dkCopy [data-k="cushion"]', (n) => String(n.textContent).replace(/\s+/g, " ").trim());
    await cushionPage.close();
    ok(/forward the chain's own put-call parity places for that expiry \(else the card's implied carry, else the interest rate alone\)/.test(cushion) && !/the forward the interest rate alone gives/.test(cushion), "the cushion copy names the forward the server really uses");
    const bad = await text([{ expiry: "2026-10-09", method: "parity", pairs: 9, F: 100.1234 }], serve(DESK, [['f.method === "parity" && isNum(f.F) !== null ? T("fwd-parity"', 'false ? T("fwd-parity"']]));
    ok(!/put-call parity over 9/.test(bad), "PLANTED WRONG BUILD IS CAUGHT: a desk that drops the parity branch no longer says where its forward came from");
  }

  {
    const row = (assigned, cushion) => {
      const p = chain({ ticker: "SYX101", spot: 100, asOf: "2026-09-29", lines: [{ type: "C", strike: 100, expiry: "2026-10-09", bid: 2.5 }], engine: engineBlock("SYX101", "2026-09-29", 50), source: "stock-state" });
      p.rows[0].assignedReturn = assigned;
      p.rows[0].cushionSigmas = cushion;
      return p;
    };
    const read = async (before) => {
      const page = await openDesk(browser, { payloads: { SYX101: row(-1e-16, -0.001) }, query: "?t=SYX101&strategy=cc", errors, before });
      await ready(page, 1);
      const f = await rowFacts(page, "#dkList .dk-row");
      await page.close();
      return [f["If called"], f.Cushion];
    };
    const [called, cushion] = await read(null);
    ok(/^0\.0%/.test(called) && /^0\.00 SD/.test(cushion), `a magnitude that rounds to zero prints unsigned, never −0.0% or −0.00 SD (${called} | ${cushion})`);
    const [badCalled] = await read(serve(DESK, [['const minusOf = (n, magnitude) => (n < 0 && Number(magnitude) !== 0 ? MINUS : "");', 'const minusOf = (n, magnitude) => (n < 0 ? MINUS : "");']]));
    ok(/^−0\.0%/.test(badCalled), "PLANTED WRONG BUILD IS CAUGHT: a sign decided before rounding prints −0.0%");
  }

  {
    const payloads = { SYA: syxChain("SYA", { spot: 100 }), SYB: syxChain("SYB", { spot: 48.5, start: 30 }) };
    const state = async (page) => ({ tenor: await page.$eval("#dkTenor [aria-selected=true]", (n) => n.textContent), url: await page.evaluate(() => location.search) });
    const run = async (before) => {
      const page = await openDesk(browser, { payloads, query: "?t=SYA,SYB&strategy=cc", errors, before });
      await ready(page, 2);
      await page.locator("#dkTenor .ui-seg-i", { hasText: "2–6w" }).click();
      await page.waitForFunction(() => /tenor=/.test(location.search), null, { timeout: 2000 }).catch(() => {});
      const url = (await state(page)).url;
      await page.reload();
      await ready(page, 2);
      const back = await state(page);
      await page.close();
      return { url, back };
    };
    const good = await run(null);
    ok(/tenor=6w/.test(good.url), "the days-to-expiry window is in the address: " + good.url);
    eq(good.back.tenor, "2–6w", "and a reload, or a link sent to someone, keeps it");
    const bad = await run(serve(DESK, [['if (tenor !== 0) url.searchParams.set("tenor", TENOR_KEYS[tenor]); else url.searchParams.delete("tenor");', ""]]));
    eq(bad.back.tenor, "All", "PLANTED WRONG BUILD IS CAUGHT: a desk that does not write the window loses it on reload");
  }

  {
    const payloads = { SYA: syxChain("SYA", { spot: 100 }) };
    const seen = [];
    for (const tz of ["UTC", "Europe/Istanbul", "America/New_York", "Pacific/Auckland", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 820 }, timezoneId: tz });
      const page = await openDesk(withContext(ctx), { payloads, query: "?t=SYA&strategy=cc", errors });
      await ready(page, 1);
      await showView(page, "lines");
      seen.push((await page.$$eval("#dkList .dk-row .dk-meta", (n) => n.slice(0, 3).map((x) => x.textContent))).join("|"));
      await ctx.close();
    }
    eq([...new Set(seen)].length, 1, "THE SAME EXPIRY AND DAY COUNT IN SIX PROCESS TIME ZONES, from UTC-11 to UTC+14: " + seen[0]);
    ok(/^Oct 2 · 3d/.test(seen[0]), "Oct 2, three days out");
  }

  {
    const payloads = { SYA: syxChain("SYA", { spot: 100 }), SYB: syxChain("SYB", { spot: 48.5, start: 30 }) };
    const geometry = () => {
      const visible = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && !e.closest("[inert]") && !e.closest(".visually-hidden"); };
      const els = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, summary, [role=tab]")].filter(visible).map((e) => ({ e, r: e.getBoundingClientRect() }));
      const small = els.filter(({ r }) => r.width < 24 || r.height < 24);
      const bad = [];
      for (const a of small) {
        const cx = a.r.left + a.r.width / 2, cy = a.r.top + a.r.height / 2;
        for (const b of els) {
          if (b === a) continue;
          const dx = Math.max(b.r.left - cx, 0, cx - b.r.right), dy = Math.max(b.r.top - cy, 0, cy - b.r.bottom);
          if (Math.hypot(dx, dy) < 12 - 1e-6) bad.push((a.e.className || a.e.tagName) + " vs " + (b.e.className || b.e.tagName));
          if (small.includes(b)) { const bx = b.r.left + b.r.width / 2, by = b.r.top + b.r.height / 2; if (Math.hypot(bx - cx, by - cy) < 24 - 1e-6) bad.push((a.e.className || a.e.tagName) + " circle meets " + (b.e.className || b.e.tagName)); }
        }
      }
      return { n: els.length, small: small.length, bad: [...new Set(bad)].slice(0, 5) };
    };
    for (const width of [320, 640, 768, 1280]) {
      const page = await openDesk(browser, { payloads, query: "?t=SYA,SYB&strategy=csp&bp=100000", errors, viewport: { width, height: 900 } });
      await ready(page, 2);
      await showView(page, "lines");
      const g = await page.evaluate(geometry);
      eq(g.bad, [], `${width}px: every target under 24px keeps the WCAG 2.5.8 spacing (${g.small} undersized of ${g.n})`);
      await page.close();
    }
    for (const width of [390, 1440]) {
      const page = await openDesk(browser, { payloads, query: "?t=SYA,SYB&strategy=csp&bp=100000", errors, viewport: { width, height: 844 } });
      await ready(page, 2);
      for (const view of ["frontier"]) {
        await page.addScriptTag({ content: AXE });
        const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((x) => x.id));
        eq(v, [], `${width}px ${view}: axe finds nothing on the populated desk`);
      }
      await page.close();
    }
  }

  eq(errors.length, 0, `no uncaught page error across the whole session (${errors[0] || ""})`);
} finally {
  await browser.close();
}

console.log(`✓ flows-desk-audit-render: ${checks} assertions — a late response for the old side never reaches the list, a kept copy served under the rate limit says so in TRT, an unknown report date is a dash with its reason on every line and the Lines and Plan views say whether the report is inside the expiry, not inside it or not known, the best deployment is the line that earns the most time value, the short-call rank asks the server for the metric it ranks by, the forward each line used is named, no signed zero, one answer in six time zones, and the targets keep their 2.5.8 spacing with axe clean`);
