import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { ROOT, NOW, RAIL, META, world, serve, opsFor, opsDown, COVERAGE_ROWS } from "./lib/status-world.mjs";
import { COVERAGE_KEYS, OPS_SWITCHES } from "../server/ops.js";
import { bootUI } from "./lib/ui-boot.mjs";
import { KEEPER_PATH, INERT_SOURCE } from "./lib/inert-keeper.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const drained = async (list) => {
  let n = -1;
  for (let quiet = 0, waited = 0; quiet < 500 && waited < 8000; waited += 50) {
    if (list.length === n) quiet += 50; else { n = list.length; quiet = 0; }
    await new Promise((r) => setTimeout(r, 50));
  }
};
const require = createRequire(import.meta.url);
let AXE = null;
try { AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"); } catch { AXE = null; }

const ROUTES = {
  health: ["/api/flows/ai-usage", "/api/flows/lk?k=heartbeat", "/api/flows/meta", "/api/flows/ops", "/api/flows/ops?part=coverage", "/api/flows/ready", "/api/rt/status"],
  capacity: ["/api/flows/ai-usage", "/api/flows/meta", "/api/flows/ops", "/api/flows/ops?part=ai", "/api/flows/ops?part=coverage", "/api/flows/ready", "/api/rt/status"],
  latency: ["/api/flows/lk?k=heartbeat", "/api/flows/lk?k=strips:series", "/api/flows/meta", "/api/flows/ops", "/api/flows/ops?part=ai", "/api/flows/ops?part=coverage", "/api/flows/ready", "/api/rt/status"],
  coverage: ["/api/flows/meta", "/api/flows/ops", "/api/flows/ops?part=coverage", "/api/flows/ready", "/api/rt/status"],
};
const READY_ASOF = { health: "#stEngAsof", capacity: "#cVendorAsof", latency: "#lFeedsAsof", coverage: "#kStoreAsof" };
const ALLOWED = /^\/api\/(rt\/status|flows\/(ops|lk|meta|ready|ai-usage))/;
const VIEWPORTS = [[1440, 820], [1024, 768], [820, 1180], [768, 1024], [390, 844]];
const SHOWN = { health: ["hWorry", "hNight", "hDays"], capacity: ["cVendor", "cAi", "cPlat", "cLimits"], latency: ["lFeeds", "stSession", "lStored", "lTime"], coverage: ["kStore", "kNight", "kDeep"] };

async function open(browser, { width = 1440, height = 820, view = "health", map = world(), serveOpts = {}, mutate = null, pause = false, touch = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const asked = [];
  const errors = [];
  await serve(page, map, { asked, errors, ...serveOpts });
  if (mutate) {
    await page.route((u) => u.pathname === KEEPER_PATH, (route) => route.fulfill({ contentType: "text/javascript", body: INERT_SOURCE }));
    await page.route(/\/assets\/(js|css)\/flows-(status|lux-own)[\w-]*\.(js|css)/, async (route) => {
      const u = new URL(route.request().url());
      const text = fs.readFileSync(path.join(ROOT, u.pathname), "utf8");
      const next = mutate(text, path.basename(u.pathname));
      return route.fulfill({ contentType: u.pathname.endsWith(".css") ? "text/css" : "text/javascript", body: next });
    });
  }
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/status/" + (view === "health" ? "" : "#view=" + view));
  await page.waitForFunction(() => !document.getElementById("stAgain").disabled);
  await page.waitForFunction((sel) => /read \d\d:\d\d:\d\d/.test((document.querySelector(sel) || {}).textContent || ""), READY_ASOF[view]);
  if (pause) await page.clock.pauseAt(new Date(NOW + 5000));
  return { page, asked, errors };
}

const text = (page, sel) => page.evaluate((s) => document.querySelector(s).innerText, sel);
const inDialog = async (page, id, sel) => {
  await page.evaluate((d) => document.getElementById(d).showModal(), id);
  const said = await text(page, sel);
  await page.evaluate((d) => document.getElementById(d).close(), id);
  return said;
};
const railOf = (page) => inDialog(page, "hRailDlg", "#stRail");
const enginesOf = (page) => inDialog(page, "hEngDlg", "#stEng");
const switchesOf = (page) => inDialog(page, "hSwDlg", "#stSw");
const nightOf = (page) => inDialog(page, "hNightDlg", "#stNight");
const needsOf = (page) => page.evaluate(() => [...document.querySelectorAll("#swNeeds li")].map((li) => [li.dataset.s, li.textContent.replace(/\s+/g, " ").trim()]));
const measuresOf = (page) => page.evaluate(() => [...document.querySelectorAll("#swHost .lx-tb .lx-tr")].map((n) => Object.fromEntries([...n.querySelectorAll(".lx-tc")].map((c) => [c.dataset.k, c.textContent.replace(/\s+/g, " ").trim()]))));
const uniq = (list) => [...new Set(list)].sort();
const fail = (map, p, status, code) => { map[p] = { status, body: { error: { code, message: code } } }; };

async function screen(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const main = document.querySelector(".flows-main");
    const cards = [...document.querySelectorAll(".st-panel:not([hidden]) .st-card")].filter((c) => c.offsetParent !== null);
    return {
      doc: de.scrollHeight - de.clientHeight,
      across: de.scrollWidth - de.clientWidth,
      main: main.scrollHeight - main.clientHeight,
      mainWide: main.scrollWidth - main.clientWidth,
      clipped: cards.filter((c) => { const b = c.querySelector(".st-cb") || c, edge = b.getBoundingClientRect().right - parseFloat(getComputedStyle(b).paddingRight); if ([...c.querySelectorAll(".st-cb > .st-mt")].some((t) => t.getBoundingClientRect().right > edge + 1)) return true; return b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1; }).map((c) => c.id),
      visible: cards.map((c) => c.id),
      stacked: cards.filter((c, i) => { const a = i ? cards[i - 1].getBoundingClientRect() : null, b = c.getBoundingClientRect(); return a && (b.top < a.bottom - 0.5 || Math.abs(b.left - a.left) > 0.5 || Math.abs(b.width - a.width) > 0.5); }).map((c) => c.id),
      inner: [...document.querySelectorAll(".st-panel:not([hidden]) *")].filter((n) => !n.closest("dialog") && /auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1).map((n) => n.id || n.className),
      h1: document.querySelectorAll("h1").length,
    };
  });
}

async function core(page, asked) {
  const problems = [];
  const expect = (cond, msg) => { checks++; if (!cond) problems.push(msg); };
  const rail = await railOf(page), eng = await enginesOf(page), rows = await measuresOf(page);
  const meta = await page.evaluate(() => document.getElementById("stMeta").textContent);
  const note = await page.evaluate(() => document.getElementById("stNote").textContent);
  const all = await page.evaluate(() => document.getElementById("stMain").textContent);
  const neurons = rows.find((m) => /^Model neurons/.test(m.nm)) || {};
  expect(/Flagged alerts\s+socket\s+yes\s+2\.1 s ago\s+2\.3 s\s+7\.4 s/.test(rail), "the flagged-alert row prints the item lag 2.3 s and 7.4 s: " + rail.slice(0, 900));
  expect(/Landed 03:30 TRT/.test(eng) && /Last tick 21:40 TRT/.test(eng), "engine times are TRT: " + eng.slice(0, 300));
  expect(/Read at 21:41:07 TRT/.test(meta), "the read time is 21:41:07 TRT: " + meta);
  expect(!/\b(UTC|EDT|EST|GMT)\b|\bET\b/.test(all), "no other time zone is named");
  expect(new RegExp("All " + uniq(asked).length + " sources read\\.").test(note), "the source count is the number of routes asked (" + uniq(asked).length + "): " + note);
  expect(neurons.at === "14,900" && neurons.of === "30,000" && neurons.sh === "50%", "the model's neurons are measured against the enforced cap: " + JSON.stringify(neurons));
  expect(!/this minute\s+\d+ of 0\b/.test(rail), "an absent figure is never a zero");
  return problems;
}

const WORRY = "assets/js/flows-status-worry.js";
const HELD = { rail: "/api/rt/status", ops: "/api/flows/ops", cover: "/api/flows/ops?part=coverage", hb: "/api/flows/lk?k=heartbeat", meta: "/api/flows/meta", ready: "/api/flows/ready", ai: "/api/flows/ai-usage" };
const SAID = { rail: "rail", ops: "ops view", cover: "coverage", hb: "heartbeat", meta: "nightly record", ready: "readiness", ai: "model spend" };
const worryModule = (edits = []) => {
  let src = fs.readFileSync(path.join(ROOT, WORRY), "utf8");
  for (const [from, to] of edits) {
    if (src.split(from).length !== 2) throw new Error("a planted build's anchor must occur once: " + from.slice(0, 80));
    src = src.replace(from, () => to);
  }
  const box = vm.createContext({ console, Intl });
  box.globalThis = box;
  vm.runInContext(src, box);
  return box.__FlowsStatusTest;
};
const heldOf = (map) => Object.fromEntries(Object.entries(HELD).map(([k, p]) => [k, map[p].off ? { ok: false, off: true, reason: "off" } : map[p].status ? { ok: false, reason: "HTTP " + map[p].status } : { ok: true, body: map[p].body, finished: NOW }]));
const calmWorld = () => {
  const map = world();
  map["/api/flows/meta"] = { body: { ...META, cardsFailed: 0, health: { failures: 0, warnings: 0, first: [] }, stages: META.stages.map((s) => ({ ...s, status: "ok", why: undefined })) } };
  map["/api/flows/ops"] = { body: opsFor({ clock: { dispatch_why: "sent" }, ledgerRow: { stale_key: null, stale_ticks: 0, stale_over_s: null } }) };
  map["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_KEYS.map((id) => ({ id, updated_at: NOW - 66e5, bytes: 2048, session: "2026-10-09" })) }, { part: "coverage" }) };
  return map;
};

function worryProblems(edits = []) {
  const W = worryModule(edits), F = bootUI().F, bad = [], plain = (v) => JSON.parse(JSON.stringify(v));
  const same = (got, want, msg) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(msg + ": " + JSON.stringify(got).slice(0, 400)); };
  const needs = (map) => { const D = heldOf(map); return plain(W.needs(D, SAID, (k) => (D[k].ok || D[k].off ? null : D[k].reason), F)).map((n) => [n.tone, n.name, n.text]); };
  const sentence = (map) => { const D = heldOf(map), list = W.measures(D, NOW); return W.verdict(list, W.needs(D, SAID, (k) => (D[k].ok || D[k].off ? null : D[k].reason), F), (v) => Math.round(v * 100) + "%").parts.map((p) => p[0]).join(""); };
  const map = world(), ops = map["/api/flows/ops"].body, got = plain(W.measures(heldOf(map), NOW)), by = new Map(got.map((m) => [m.id, m]));
  const want = { "size:events": 119700 / 122880, "size:universe": 100609 / 126976, "size:deepen": 30720 / 131072, "gap:tier1": 600000 / 1500000, "gap:tier2": 1800000 / 2700000, "feed:day": 21400 / 60000, "ai:neurons": 14900 / 30000, "ai:calls": 268 / 2500,
    "rail:px": 1800 / 60000, "rail:fl": 2300 / 60000, "rail:gx": 21000 / 180000, "rail:mk": 31000 / 420000, "rail:nw": 40000 / 300000, "rail:calls": 26 / 240, "rail:sockets": 3 / 40 };
  for (const f of ops.live) want[f.key] = f.ageS / f.staleS;
  for (const r of COVERAGE_ROWS) want["size:" + r.id] ??= r.bytes / 131072 * (r.id === "political" ? 131072 / 122880 : 1);
  same([...by.keys()].sort(), Object.keys(want).sort(), "the measures are not the ones the sources hold");
  for (const [id, v] of Object.entries(want)) if (by.has(id) && Math.abs(by.get(id).v - v) > 1e-9) bad.push(id + " stands at " + by.get(id).v + " of its limit and not " + v);
  if (got.some((m, i) => i > 0 && m.v > got[i - 1].v)) bad.push("the measures are not in the order of worry");
  const first = needs(map);
  same(first.slice(0, 4), [["bad", "GitHub", "GitHub refused the last dispatch (refused:403)."], ["bad", "Cards", "2 failed."], ["bad", "Stage roster", "failed, feed 5xx."], ["near", "Breadth", "Ran 2 min past its stale line on 2 ticks today."]], "what needs the owner");
  same(first.slice(4, 6), [["near", "Nightly", "2 more lines are in the run's own log."], ["near", "Behind the nightly", "Political filings."]], "what is worth a look");
  if (first.length !== 7 || first[6][1] !== "Not stored" || !first[6][2].endsWith(" and " + (COVERAGE_KEYS.length - COVERAGE_ROWS.length - 4) + " more.")) bad.push("the keys never written are said as " + JSON.stringify(first[6]));
  same(sentence(map), "3 things need you; 5 are worth a look. Nearest a limit: Events calendar, size, at 97%.", "the sentence of a day with failures");
  const calm = calmWorld();
  same(needs(calm), [], "a clean day needs nothing");
  if (!/^Everything is within its limits\. Nearest a limit: Tier 2, longest gap, at 67%\.$/.test(sentence(calm))) bad.push("a clean day is said as " + sentence(calm));
  const full = calmWorld();
  full["/api/flows/ops?part=coverage"].body.coverage.keys.find((k) => k.key === "events").bytes = 130000;
  same(sentence(full), "One thing needs you. Nearest a limit: Events calendar, size, at 106%.", "a measure past its limit is counted");
  const lost = calmWorld();
  lost["/api/flows/ops"] = { status: 500 };
  lost["/api/rt/status"] = { off: true };
  same(needs(lost), [["bad", "The ops view", "was not read: HTTP 500."], ["near", "Rail", "The real-time rail is switched off."]], "a source that was not read, and a rail switched off");
  const old = calmWorld();
  old["/api/flows/ops"].body.vendor.reading.window = { day: "2026-10-11", start: NOW - 1e8, end: NOW - 1000 };
  if (W.measures(heldOf(old), NOW).some((m) => m.id === "feed:day")) bad.push("a count from an earlier feed day is measured as today's");
  const held = calmWorld();
  held["/api/flows/ready"] = { body: { ...held["/api/flows/ready"].body, ok: false, blockers: [{ code: "tier1", sentence: "Tier 1 has not ticked in 11 minutes." }] } };
  same(needs(held), [["bad", "Tier 1", "Tier 1 has not ticked in 11 minutes."]], "a readiness blocker, named in words");
  const due = calmWorld();
  due["/api/flows/ops"].body.plan.renewal = { state: "due", renews: "2026-10-30", through: "2026-10-29" };
  same(needs(due), [["near", "Workers plan", "Renews on Oct 30."]], "a plan about to renew");
  return bad;
}
eq(worryProblems(), [], "THE ORDER OF WORRY: every measure against its own limit, what is failing first, the sentence that counts them");
for (const [name, edit] of [
  ["the neurons against the free allowance", ["over(ai.spend.neurons, ai.cap.neurons)", "over(ai.spend.neurons, ai.spend.allowanceNeurons)"]],
  ["the measures in the order they were read", ["return list.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));", "return list;"]],
  ["a measure past its limit is not counted", ['+ list.filter((m) => m.v >= 1).length, near', "+ 0, near"]],
  ["what is near stands before what is failing", ['a.tone === "bad" ? -1 : 1', 'a.tone === "bad" ? 1 : -1']],
  ["a source that was not read is not named", ['if (why) bad("read:" + k', 'if (!why) bad("read:" + k']],
  ["a key behind the run is not said", ["if (behind.length) near(", "if (!behind.length) near("]],
  ["flagged windows measured by the frame's lag", ["t.itemLagMs || t.lagMs : null", "t.lagMs || t.itemLagMs : null"]],
  ["an earlier feed day's count taken for today's", ["now >= reading.window.start && now < reading.window.end && line", "line"]],
  ["the longest gap against another engine's line", ['tier2: "live:breadth"', 'tier2: "live:market"']],
]) ok(worryProblems([edit]).length > 0, "PLANTED WRONG BUILD, " + name + ", fails the order of worry");

const browser = await chromium.launch();
try {
  for (const view of Object.keys(ROUTES)) {
    const { page, asked, errors } = await open(browser, { view });
    eq(uniq(asked), ROUTES[view], "THE " + view.toUpperCase() + " TAB reads its existing owner routes and no other");
    ok(asked.every((p) => ALLOWED.test(p)), view + ": none of them is a feed or a model route");
    eq(errors, [], view + ": no page error");
    await page.close();
  }

  for (const [width, height] of VIEWPORTS) {
    for (const view of Object.keys(ROUTES)) {
      const { page } = await open(browser, { width, height, view });
      const s = await screen(page);
      const tag = `${view} at ${width}x${height}`;
      if (width >= 900) eq([s.doc, s.main], [0, 0], "NO PAGE SCROLL on " + tag);
      else eq([s.stacked, s.inner], [[], []], "THE PANES FOLLOW ONE ANOTHER IN ONE COLUMN and none scrolls inside itself on " + tag);
      ok(s.across <= 0 && s.mainWide <= 0, "no horizontal scroll on " + tag);
      eq(s.clipped, [], "no card clips its own content on " + tag);
      eq(s.h1, 1, "one h1 on " + tag);
      eq(s.visible, SHOWN[view].map((id) => (id === "stSession" ? "lSessionCard" : id + "Card")), "every card of the tab is on the page on " + tag);
      await page.close();
    }
  }

  {
    const { page } = await open(browser);
    const s = await screen(page);
    eq(s.visible, ["hWorryCard", "hNightCard", "hDaysCard"], "Health is three cards: the worries, the run and the last sessions");
    eq(await text(page, "#stSay"), "3 things need you; 5 are worth a look. Nearest a limit: Events calendar, size, at 97%.", "THE SENTENCE COUNTS WHAT NEEDS THE OWNER and names the measure nearest its limit");
    const needs = await needsOf(page);
    eq(needs.slice(0, 3), [["bad", "GitHub GitHub refused the last dispatch (refused:403)."], ["bad", "Cards 2 failed."], ["bad", "Stage roster failed, feed 5xx."]], "what is failing stands first, each with its reason");
    eq(needs.slice(3).map((n) => n[0]), ["near", "near", "near", "near"], "and what is worth a look after it");
    ok(needs.some((n) => n[1] === "Behind the nightly Political filings.") && needs.some((n) => /^Not stored Watchlist, The brief, Tide, Flagged windows and \d+ more\.$/.test(n[1])), "the keys behind the run and the keys never written are named in words: " + JSON.stringify(needs));
    const rows = await measuresOf(page);
    eq(rows.slice(0, 3).map((m) => [m.nm, m.sh, m.at, m.of]), [["Events calendarsize", "97%", "116.9 KiB", "120.0 KiB"], ["Universesize", "79%", "98.3 KiB", "124.0 KiB"], ["Tier 2longest gap", "67%", "30 min", "45 min"]], "THE TABLE IS IN THE ORDER OF WORRY, each measure beside its own limit");
    const parts = rows.map((m) => parseFloat(m.sh));
    ok(parts.every((v, i) => i === 0 || v <= parts[i - 1]), "and it never rises down the page: " + parts.join(" "));
    eq(await page.evaluate(() => [...document.querySelectorAll("#swStrip i")].map((n) => [n.title, n.dataset.s || null, n.style.getPropertyValue("--w")])), [["universe, 4.2 s, 12 calls", null, "4200"], ["roster, 900 ms, 3 calls", "bad", "900"]], "the run is a strip of its stages, each as wide as it was long, the failed one marked");
    eq((await text(page, "#swFacts")).replace(/\s+/g, " ").trim(), "670 names 500 cards 2 failed 4,100 feed calls", "the run's own figures count every card it built, not the boards' alone");
    eq(await text(page, "#swNightMeta"), "Oct 9, landed 03:30 TRT, ran 5.1 s", "with its session, its landing in TRT and its length");
    const days = await page.evaluate(() => [...document.querySelectorAll("#swDays .lx-tb .lx-tr")].map((n) => [...n.querySelectorAll(".lx-tc")].map((c) => c.textContent.trim())));
    eq(days.map((d) => [d[0], d[2], d[3]]), [["Tier 1 writes", "180", "\u2014"], ["Focus writes", "120", "\u2014"], ["Tier 2 passes", "21", "\u2014"], ["Longest gap", "10 min", "\u2014"], ["Failed reads", "10", "\u2014"], ["Feed calls", "21.4K", "\u2014"]], "the last sessions engine by engine, with a dash for the median of one day");
    const eng = await enginesOf(page);
    ok(/Nightly\s+failures\s+Landed 03:30 TRT, 18\.2 h ago/.test(eng), "the nightly state and its landing in TRT: " + eng.slice(0, 300));
    ok(/Tier 1\s+writing\s+Last tick 21:40 TRT, 1 min ago/.test(eng), "Tier 1");
    ok(/Tier 2\s+passing\s+Last pass finished 21:37 TRT/.test(eng), "Tier 2");
    const rail = await railOf(page);
    ok(/Rail\s+running/.test(rail) && /Upstream\s+composite, socket connected/.test(rail) && /Sockets\s+3 of 40 \(3 a member\)/.test(rail) && /Feed calls, this minute\s+26 of 240 a minute/.test(rail), "rail summary: " + rail.slice(0, 400));
    ok(/Prices\s+socket\s+yes\s+2\.1 s ago\s+1\.8 s\s+4\.9 s/.test(rail), "rail topics with p50 and p95");
    const night = await nightOf(page);
    ok(/Written\s+03:30 TRT \(18\.2 h ago\)\s+Session\s+Oct 9/.test(night) && /670 names/.test(night) && /500 built \(64 boards and focus, 435 rotation, 1 cross-section\), 2 failed, 8 skipped/.test(night), "the run's record counts every card and splits them: " + night.slice(0, 400));
    ok(/1 failure, 2 warnings/.test(night) && /cards: 2 failed/.test(night), "with the health counts in the singular where they are one, and the first health line in words");
    const sw = await switchesOf(page);
    ok(/Read-only/.test(sw) && /FLOWS_RT_UPSTREAM\s+socket/.test(sw) && OPS_SWITCHES.every((k) => sw.includes(k)), "the switches are read-only and every one is listed: " + sw.slice(0, 240));
    eq(await page.evaluate(() => [...document.querySelectorAll("#stSw tbody tr")].filter((r) => r.lastElementChild.textContent.trim().length < 12).map((r) => r.firstElementChild.textContent)), [], "and every one says what it does, none a bare dash");
    for (const id of ["stEng", "stRail", "stNight", "stSw"]) eq(await page.evaluate((x) => document.getElementById(x + "Asof").textContent, id), "read 21:41:07 TRT", id + " states when it was read, in TRT");
    eq(await page.evaluate(() => document.getElementById("stReady").textContent), "Readiness: Ready. US session open.", "the readiness line");
    ok(await page.evaluate(() => document.getElementById("stWhy").hidden), "no blockers, no blockers button");
    await page.close();
  }

  {
    const { page } = await open(browser);
    eq(await page.evaluate(() => [...document.querySelectorAll("#stPanel-health .st-more")].map((b) => b.getAttribute("aria-label"))), ["Details, engines", "Details, rail", "Details, switches", "Details, nightly run"], "each button names what it opens");
    const btn = page.locator('[data-dlg="hRailDlg"]');
    await btn.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.getElementById("hRailDlg").open);
    const dlg = await text(page, "#hRailDlg");
    ok(/Feed key counter\s+21,400 calls today, read 21:41:03 TRT/.test(dlg), "the rail detail keeps the feed counter with its TRT time: " + dlg.slice(0, 400));
    ok(/Upstream\s+composite, socket connected/.test(dlg) && /Started\s+18:41 TRT/.test(dlg), "and the socket upstream and the start in TRT");
    ok(/Prices\s+socket/.test(dlg) && /Market tide\s+REST/.test(dlg) && /behind the item's own time/.test(dlg), "each topic names its transport and what its lag is measured against");
    ok(!/^(px|fl|gx|mk|nw)\b|\b(px|fl|gx|mk|nw):|\brest\b/m.test(dlg), "by its name, never its internal code, and REST in capitals: " + dlg.slice(0, 600));
    ok(await page.evaluate(() => document.getElementById("hRailDlg").querySelector("[data-close]") !== null), "the dialog has its own close control");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("hRailDlg").open);
    ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-dlg") === "hRailDlg"), "closing returns focus to the button that opened it");
    await page.click('[data-dlg="hEngDlg"]');
    await page.waitForFunction(() => document.getElementById("hEngDlg").open);
    const eng = await text(page, "#hEngDlg");
    ok(/GitHub refused the Worker's dispatch \(refused:403\), an owner action/.test(eng) && !/Retries 14, rate limited 2/.test(eng), "the dispatch refusal is in the engine detail, the call statistics belong to Latency: " + eng.slice(0, 200));
    await page.click("#hEngDlg [data-close]");
    await page.click('[data-dlg="hSwDlg"]');
    await page.waitForFunction(() => document.getElementById("hSwDlg").open);
    const sw = await text(page, "#hSwDlg");
    ok(/FLOWS_RT_MODE\s+on/.test(sw) && /FLOWS_SCENES\s+unset/.test(sw) && /set in wrangler\.toml/.test(sw), "every switch with its value and where it is set");
    await page.keyboard.press("Escape");
    await page.click('[data-dlg="hNightDlg"]');
    await page.waitForFunction(() => document.getElementById("hNightDlg").open);
    const night = await text(page, "#hNightDlg");
    ok(/roster\s+failed\s+900 ms\s+3\s+0\s+feed 5xx/.test(night), "the full stage ledger keeps every stage with its reason: " + night.slice(0, 400));
    await page.close();
  }

  {
    const { page } = await open(browser, { view: "capacity" });
    const cv = await text(page, "#cVendor");
    ok(/Whole key today\s+21,400 of 60,000 calls · 36%/.test(cv) && /Rail, this minute\s+26 of 240 calls · 11%/.test(cv), "feed calls against the advisory day line and the rail's minute: " + cv.slice(0, 400));
    ok(/Cap: 60,000 per day/.test(cv), "the cap line carries its plan and source");
    {
      const wide = await open(browser, { view: "capacity", width: 1920, height: 1080 });
      const cw = await text(wide.page, "#cVendor");
      ok(/Nightly\s+4,100/.test(cw) && /Tier 1\s+366/.test(cw) && /Focus\s+125/.test(cw) && /Tier 2\s+920/.test(cw) && /Everything else \(rail, on-demand, MCP\)\s+15,889/.test(cw),
        "AT 1920 THE CARD'S CALLERS SUM TO THE WHOLE KEY'S 21,400, the rail and other callers named rather than left out: " + cw.slice(0, 600));
      await wide.page.close();
    }
    ok(!/\b[PFA]\d?-\d+\b|\buw\.[a-z]|\(page,|; page,/.test(cv), "and the copy carries no plan-row code or source id: " + cv.slice(0, 600));
    ok(/Nightly operation\s+Calls\s+Of the run\s+Not answered\s+option-contracts\s+9,800\s+41%\s+12\s+ohlc-1d\s+5,200\s+22%\s+3/.test(cv), "the nightly calls by operation, each with its part of the run: " + cv.slice(0, 700));
    const ai = await text(page, "#cAi");
    ok(/Neurons today\s+14,900 of 30,000 neurons · 50%/.test(ai) && /Calls today\s+268 of 2,500 calls · 11%/.test(ai), "model use against the enforced cap, not the free allowance: " + ai.slice(0, 400));
    ok(/Beyond the free allowance: 4,900 neurons, about \$0\.054/.test(ai) && /readings stop at 22,500/.test(ai), "the allowance excess in dollars and where readings stop");
    ok(/Wording refusals today: 24 of 188 calls/.test(ai), "the day's wording refusals from the outcome block");
    const plat = await text(page, "#cPlat");
    ok(/D1 rows read\s+25,000,000,000 per month\s+\u2014/.test(plat) && /Cloudflare reports none to the Worker/.test(plat), "D1 shows its allowance and a dash for use with the reason: " + plat.slice(0, 400));
    ok(/Tier 1 180 ok, 3 failed/.test(plat) && /Tier 2 21 passes/.test(plat), "cron ticks come from the ledger");
    const lim = await text(page, "#cLimits");
    ok(/UW_ONDEMAND\s+120 \/ min\s+all members together/.test(lim), "limits enforced: " + lim.slice(0, 300));
    await page.click("#cAiCard .st-more");
    await page.waitForFunction(() => document.getElementById("cAiDlg").open);
    const dlg = await text(page, "#cAiDlg");
    ok(/14,900 of 30,000 \(site cap\)/.test(dlg) && /15,100 neurons/.test(dlg) && !/10,000 free a day/.test(dlg), "the model detail: " + dlg.slice(0, 300));
    ok(/ask\s+47\s+46\s+40\s+0\s+6\s+0\s+1\s+13%\s+1\.2 s\s+3\.1 s/.test(dlg) && /will rise/.test(dlg), "outcomes by surface and the latest refusals");
    await page.keyboard.press("Escape");
    await page.click("#cVendorCard .st-more");
    await page.waitForFunction(() => document.getElementById("cVendorDlg").open);
    const cons = await text(page, "#cVendorDlg");
    ok(/option-contracts\s+9,800\s+41%\s+12/.test(cons) && /stock-state\s+1,500\s+6\.2%\s+25/.test(cons), "the call mix detail lists each operation with its share and failures: " + cons.slice(0, 900));
    ok(/Nightly run\s+4,100/.test(cons) && /Tier 1 \(Worker\)\s+366/.test(cons) && /Everything else on the key\s+15,889/.test(cons), "feed calls by consumer, the remainder worked from the feed's count: " + cons.slice(0, 500));
    await page.keyboard.press("Escape");
    await page.click("#cPlatCard .st-more");
    await page.waitForFunction(() => document.getElementById("cPlatDlg").open);
    const m = await text(page, "#cPlatDlg");
    ok(/Not measured on the site: D1 counts rows per account/.test(m) && /Durable Object requests/.test(m) && /paid through Oct 29/.test(m), "platform detail: " + m.slice(0, 200));
    await page.close();
  }

  {
    const { page } = await open(browser, { view: "latency" });
    const feeds = await text(page, "#lFeeds");
    ok(/Prices\s+1\.8 s\s+4\.9 s\s+15\.0 s\s+live/.test(feeds) && /Flagged alerts\s+2\.3 s\s+7\.4 s/.test(feeds), "feed latency, alerts read the item lag: " + feeds.slice(0, 300));
    ok(/Behind the feed's stamp; alerts and news behind the item's own time\./.test(feeds), "and what each is measured against");
    const stored = await text(page, "#lStored");
    ok(/All 12 keys are inside their lines|keys are stale or missing/.test(stored) && /live:(heartbeat|funds)/.test(stored), "stored feeds, worst first: " + stored.slice(0, 300));
    const timing = await text(page, "#lTime");
    ok(/Tier 2 pass\s+Took 1 min, 44 calls, 1 failed/.test(timing) && /Feed socket\s+connected, 412,000 messages/.test(timing), "timing summary: " + timing.slice(0, 300));
    ok(/Worker clock vs browser\s+[+\u2212]\d+ ms/.test(timing), "the clock offset is an estimate in ms");
    await page.waitForFunction(() => !!document.querySelector("#stSession svg"), null, { timeout: 15000 }).catch(() => null);
    ok(await page.evaluate(() => !!document.querySelector("#stSession svg")), "the Tier 2 chart is drawn");
    ok(/passes had p90 past it/.test(await text(page, "#stSession")) && /not recorded/.test(await text(page, "#stSession")), "the chart says what it shows and what is not recorded: " + (await text(page, "#stSession")).slice(0, 300));
    const sess = await page.evaluate(() => {
      const host = document.getElementById("stSession");
      const svg = host.querySelector("svg");
      return { host: host.clientHeight, svg: svg ? svg.getBoundingClientRect().height : 0, key: [...host.querySelectorAll(".lt-key span")].map((n) => n.textContent),
        ticks: svg ? [...svg.querySelectorAll("text.tx-3")].length : 0, text: host.innerText };
    });
    ok(sess.svg >= 100 && sess.svg >= 0.45 * sess.host, "THE SESSION CHART FILLS ITS CARD: " + sess.svg + " px of a " + sess.host + " px body, not a fixed strip");
    ok(sess.key.length >= 3 && sess.key.some((k) => /^p50/.test(k)) && sess.key.some((k) => /^p90/.test(k)) && sess.key.some((k) => /^Largest/.test(k)), "a legend names the three series: " + sess.key.join(" | "));
    ok(sess.ticks >= 1, "and the chart carries a value axis");
    ok(!/is \u2014 not recorded/.test(sess.text), "the caption says plainly that the rail's latency is not recorded");
    await page.click("#lFeedsCard .st-more");
    await page.waitForFunction(() => document.getElementById("lFeedsDlg").open);
    const d = await text(page, "#lFeedsDlg");
    ok(/Prices[\s\S]*p50 1\.8 s · p95 4\.9 s · 256 samples/.test(d) && /Live share of watched time\s+96% of 3\.0 h/.test(d) && /The rail carries no feed of single option prints/.test(d), "per-topic detail: " + d.slice(0, 300));
    ok(!/\b[PFA]\d?-\d+\b/.test(d), "with no plan-row code");
    ok(await page.evaluate(() => document.querySelectorAll("#stFeeds svg.lt-bar").length === 5), "five range bars in the detail");
    await page.keyboard.press("Escape");
    await page.click("#stSession").catch(() => {});
    await page.click("#lSessionCard .st-more");
    await page.waitForFunction(() => document.getElementById("lSessionDlg").open);
    ok(/Quote age, every pass/.test(await text(page, "#lSessionDlg")) && /16:31/.test(await text(page, "#lSessionDlg")), "the chart's numbers are in a table");
    await page.keyboard.press("Escape");
    await page.click("#lTimeCard .st-more");
    await page.waitForFunction(() => document.getElementById("lTimeDlg").open);
    const t = await text(page, "#lTimeDlg");
    ok(/Retries 14, rate limited 2/.test(t) && /Channels\s+11 wanted, 11 joined, 10 acknowledged, 1 refused/.test(t) && /Messages\s+412,000, 83\.9 MiB/.test(t), "timing detail: " + t.slice(0, 300));
    await page.close();
  }

  {
    const { page } = await open(browser, { view: "coverage" });
    const st = await text(page, "#kStore");
    ok(new RegExp("10 of " + COVERAGE_KEYS.length + " expected keys present · 495\\.9 KiB stored · 1 behind the nightly session Oct 9 · each key against its own cap").test(st), "payload store headline: " + st.slice(0, 300));
    ok(/events\s+116\.9 KiB\s+97% of 120\.0 KiB\s+19:51 TRT/.test(st), "events against the 120 KiB its fitter keeps under, not a flat 100 KiB, written time in TRT: " + st.slice(0, 500));
    ok(/universe\s+98\.3 KiB\s+79% of 124\.0 KiB/.test(st), "and the universe against its own shedding budget");
    ok(!/1\d\d%/.test(st), "so no key reads as over a budget it does not have");
    ok(/Missing: board:watch/.test(st), "the missing keys are named");
    const nc = await text(page, "#kNight");
    ok(/Names in the universe\s+670/.test(nc) && /Cards built\s+500 \(75% of the universe\)/.test(nc) && /Health gate\s+1 failure, 2 warnings/.test(nc), "nightly coverage counts the rotation's cards with the boards': " + nc.slice(0, 400));
    ok(/Of which\s+64 boards and focus, 435 rotation, 1 cross-section/.test(nc), "and splits them by where they came from");
    const kd = await text(page, "#kDeep");
    ok(/Names with a deep read\s+612 of 856 \(71%\)/.test(kd) && /Oldest deep read\s+Oct 5/.test(kd) && /Tonight, planned and read\s+530 planned, 530 read/.test(kd), "rotation card: " + kd.slice(0, 400));
    ok(/Feed calls, this run\s+24,100/.test(kd) && /Feed calls, the key today\s+31,200 of 60,000 \(52%\), read 19:51 TRT/.test(kd), "rotation calls against the day line, dated: " + kd.slice(0, 500));
    await page.click("#kDeepCard .st-more");
    await page.waitForFunction(() => document.getElementById("kDeepDlg").open);
    ok(/Ledger session\s+Oct 9/.test(await text(page, "#kDeepDlg")), "the detail keeps every figure");
    await page.keyboard.press("Escape");
    await page.click("#kStoreCard .st-more");
    await page.waitForFunction(() => document.getElementById("kStoreDlg").open);
    const all = await text(page, "#kStoreDlg");
    ok(new RegExp("political\\s+behind Oct 9").test(all), "a key a session behind is marked behind: " + all.slice(0, 600));
    ok(/unusual\s+no session stamp/.test(all) && /board:watch\s+no row\s+\u2014\s+128\.0 KiB\s+\u2014/.test(all), "an unstamped key and a missing key are not shown as fresh or as zero bytes");
    ok(/Cap/.test(all) && !/Of 100 KiB/.test(all), "the detail names each key's cap in its own column");
    ok(/counting them scans the table/.test(all), "the footnote says why no card rows are counted");
    await page.close();
  }

  {
    const map = world();
    map["/api/flows/ops?part=coverage"] = { body: opsFor({}, { part: "coverage" }) };
    map["/api/flows/ops?part=coverage"].body.coverage = null;
    map["/api/flows/ops?part=coverage"].body.why = "store";
    const { page } = await open(browser, { view: "coverage", map });
    ok(/was not read: the store could not be read/.test(await text(page, "#kStore")), "an unreadable store is a dash with the reason, never an empty table");
    await page.close();
    const long = world(), figures = JSON.stringify({ ...JSON.parse(COVERAGE_ROWS.find((r) => r.id === "deepen").summary), planned: 732, read: 732, calls: 33843, dailySeen: 136275, dayLine: 100000000 });
    long["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => ({ ...r, updated_at: NOW - 30 * 36e5, ...(r.id === "deepen" ? { summary: figures } : {}) })) }, { part: "coverage" }) };
    long["/api/flows/meta"] = { body: { ...META, generatedAt: "2026-10-10T22:32:00.000Z", stages: META.stages.map((x) => ({ ...x, ms: x.ms * 800 })), health: { failures: 0, warnings: 2, first: ["WARNING: feed extras shape: breakdown 23 of 127 (18.1%) answered in a shape the reducers do not read", "WARNING: engine cross-check differs on 15.9% of 208 compared checks (33)"] } } };
    for (const [view, width, height] of [["coverage", 1024, 768], ["coverage", 390, 844], ["capacity", 390, 844], ["health", 390, 844]]) {
      const w = await open(browser, { view, map: long, width, height, touch: width < 900 });
      eq((await screen(w.page)).clipped, [], "THE LONGEST FIGURES STAY INSIDE THEIR PANE on " + view + " at " + width);
      await w.page.close();
    }
    const cutOff = await open(browser, { view: "coverage", map: long, width: 1024, height: 768, mutate: (t, f) => (f === "flows-lux-own.css" ? t.replace(":is(#kNight, #kDeep) .st-mt td { white-space: normal; }", ":is(#kNight, #kDeep) .st-mt td { white-space: nowrap; }") : t) });
    ok((await screen(cutOff.page)).clipped.length > 0, "PLANTED WRONG BUILD, a reading that may not wrap, runs out of its pane");
    await cutOff.page.close();
    const noLedger = world();
    noLedger["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.filter((r) => r.id !== "deepen") }, { part: "coverage" }) };
    const nl = await open(browser, { view: "coverage", map: noLedger });
    ok(/was not read: the ledger has never been written/.test(await text(nl.page, "#kDeep")), "a rotation with no ledger is a dash with its reason");
    await nl.page.close();
    const bare = world();
    bare["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => (r.id === "deepen" ? { ...r, summary: null } : r)) }, { part: "coverage" }) };
    const bl = await open(browser, { view: "coverage", map: bare });
    ok(/the ledger carries no summary yet/.test(await text(bl.page, "#kDeep")), "a ledger from before the summary is a dash with its reason");
    await bl.page.close();
    const map2 = world();
    fail(map2, "/api/flows/ops?part=coverage", 404, "ops_off");
    const b = await open(browser, { view: "coverage", map: map2 });
    ok(/HTTP 404 ops_off/.test(await text(b.page, "#kStore")), "a switched-off ops route says so");
    await b.page.close();
  }

  {
    const { page } = await open(browser, { width: 390, height: 844, view: "capacity" });
    eq(await page.evaluate(() => [document.querySelectorAll("#stTabs [role=tab]").length, document.querySelectorAll("#stMain [role=tablist]").length]), [4, 1], "a phone keeps one switch, the four views");
    eq(await page.evaluate(() => [...document.querySelectorAll("#stPanel-capacity .st-cb tr")].filter((x) => x.hidden).length), 0, "and sets no row aside, since the page can scroll");
    await page.locator("#stTabs [role=tab]").nth(2).click();
    await page.waitForFunction(() => !document.getElementById("stPanel-latency").hidden);
    const w = await page.waitForFunction(() => { const s = document.querySelector("#stSession svg"); const r = s && s.getBoundingClientRect(); return r && r.width > 150 ? r.width : 0; }, null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => page.evaluate(() => { const s = document.querySelector("#stSession svg"); return s ? s.getBoundingClientRect().width : 0; }));
    ok(w > 250, "the session's chart is drawn at the pane's width (" + w + ")");
    await page.close();
    const bad = await open(browser, { width: 820, height: 1180, view: "capacity", mutate: (t, f) => (f === "flows-lux-own.css" ? t.replace(".st .st-grid { display: flex; flex-direction: column; gap: 8px; height: auto; }", ".st .st-grid > .st-card { grid-area: 1 / 1; }") : t) });
    ok((await screen(bad.page)).stacked.length > 0, "PLANTED WRONG BUILD, panes that lie on one another on a tablet held upright, fails the column");
    await bad.page.close();
  }

  {
    const map = world();
    const advanced = opsFor({ env: { FLOWS_UW_PLAN: "advanced" } });
    advanced.vendor.own.current = false;
    map["/api/flows/ops"] = { body: advanced };
    const { page } = await open(browser, { view: "capacity", map });
    const cv = await text(page, "#cVendor");
    ok(/Whole key today\s+21,400 of 100,000,000 calls · 0\.0%/.test(cv), "THE RECORDED ADVANCED PLAN: the whole key is set against the 100M day its dashboard states: " + cv.slice(0, 400));
    ok(/Cap: 100,000,000 per day; sources in Details/.test(cv), "and the card's cap line is the plan's day line, its sources in Details: " + cv.slice(0, 600));
    await page.click("#cLimitsCard .st-more");
    await page.waitForFunction(() => document.getElementById("cLimitsDlg").open);
    await page.locator("#cLimitsDlg details summary").first().click();
    const plan = await text(page, "#cLimitsDlg");
    ok(/uw\.min\s+calls\s+500\s+minute\s+advanced\s+observed\s+uw\.dashboard\s+advisory from uw\.working/.test(plan), "the unread minute line is the 500 working line and says where it comes from: " + plan.slice(Math.max(0, plan.indexOf("uw.min") - 40), plan.indexOf("uw.min") + 200));
    ok(/Feed plan\s+advanced(?! \(not recorded)/.test(plan), "and the feed plan is recorded");
    await page.keyboard.press("Escape");
    await page.click("#cPlatCard .st-more");
    await page.waitForFunction(() => document.getElementById("cPlatDlg").open);
    const platDlg = await text(page, "#cPlatDlg");
    ok(/The feed's day turns at Oct 13, 03:00 TRT, as its dashboard states \(read Oct 19\)\./.test(platDlg), "THE FEED'S DAY TURNS WHEN THE DASHBOARD SAYS, printed in TRT");
    ok(/Cap: 100,000,000 per day \(advanced plan, the plan's figure; the feed's dashboard, observed on the key\)/.test(platDlg), "and in Details the cap names the plan and the dashboard readback, in words: " + platDlg.slice(0, 900));
    await page.keyboard.press("Escape");
    await page.click("#cVendorCard .st-more");
    await page.waitForFunction(() => document.getElementById("cVendorDlg").open);
    const cons = await text(page, "#cVendorDlg");
    ok(/Everything else on the key\s+\u2014\s+the engines' counts are for the feed day before this one/.test(cons), "ENGINE COUNTS FROM ANOTHER VENDOR DAY ARE NEVER SUBTRACTED from this one's counter: " + cons.slice(0, 600));
    await page.close();
  }

  {
    const map = world();
    const old = opsFor();
    old.vendor.reading.window = { day: "2026-10-11", start: Date.parse("2026-10-11T00:00:00Z"), end: NOW - 1000 };
    old.vendor.reading.current = false;
    map["/api/flows/ops"] = { body: old };
    const { page } = await open(browser, { view: "capacity", map });
    const cv = await text(page, "#cVendor");
    ok(/Whole key today\s+\u2014 of 60,000/.test(cv) && /last counter read 21:40 TRT, before today/.test(cv), "A READING FROM AN EARLIER FEED WINDOW IS NOT TODAY'S, even on the same UTC day, and it is never set against the day line: " + cv.slice(0, 300));
    await page.close();
    const hp = await open(browser, { map });
    ok(!(await hp.page.evaluate(() => document.getElementById("swHost").textContent)).includes("Feed calls"), "nor does it stand among the measures in the order of worry");
    await hp.page.close();
  }

  {
    const map = world();
    const bare = opsFor();
    delete bare.vendor.window;
    delete bare.vendor.reading.window;
    delete bare.vendor.reading.current;
    map["/api/flows/ops"] = { body: bare };
    const { page } = await open(browser, { view: "capacity", map });
    const plat = await inDialog(page, "cPlatDlg", "#stMeters");
    ok(/21,400[\s\S]*The feed's day is assumed to turn at 03:00 TRT/.test(plat), "an ops body from before the window was stated keeps the old reading and says the boundary is assumed: " + plat.slice(0, 500));
    await page.close();
  }

  {
    const map = world();
    map["/api/flows/ready"] = { body: { ok: false, phase: "pre", minutesToOpen: 38, opens: { ms: Date.parse("2026-10-12T13:30:00Z") }, blockers: [{ code: "nightly", sentence: "The nightly has not landed for 2026-10-09." }, { code: "tier1", sentence: "Tier 1 has not ticked in 11 minutes." }] } };
    const { page } = await open(browser, { map });
    const line = await text(page, "#stReady");
    ok(/2 blockers/.test(line) && /US open/.test(line) && /TRT/.test(line), "the readiness line counts the blockers: " + line);
    ok(await page.evaluate(() => !document.getElementById("stWhy").hidden), "and offers them");
    await page.click("#stWhy");
    await page.waitForFunction(() => document.getElementById("stReadyDlg").open);
    ok(/Tier 1 has not ticked in 11 minutes\./.test(await text(page, "#stReadyBody")), "each blocker's sentence is in the dialog");
    eq((await screen(page)).doc, 0, "a long list of blockers never makes the page scroll");
    await page.close();
  }

  {
    const map = world();
    const bare = opsFor({ clock: { uw_daily: null, uw_daily_at: null }, ledgerRow: { t1_calls: null, focus_calls: null, uw_daily_max: null, uw_daily_at: null } });
    map["/api/flows/ops"] = { body: bare };
    map["/api/rt/status"] = { body: { running: false, calls: {}, sockets: {}, topics: { px: { demanded: false, calls: {}, lagMs: { n: 0, p50: null, p95: null, max: null }, fresh: { state: "pending" } }, fl: { demanded: true, calls: {}, itemLagMs: { n: 0, p50: null, p95: null, max: null }, fresh: { state: "pending" } } }, upstream: {} } };
    const { page, errors } = await open(browser, { map });
    const rail = await railOf(page), said = await page.evaluate(() => document.getElementById("swHost").textContent);
    ok(!/Rail (?:prices|windows|calls|sockets)|Feed calls/.test(said), "AN IDLE RAIL AND A COUNTER NEVER READ ARE NO MEASURES: neither stands in the order of worry at zero: " + said.slice(0, 300));
    ok(/idle, no viewer/.test(rail) && /Feed calls, this minute\s+\u2014 of \u2014 a minute/.test(rail), "absent counters are dashes, not 0 of 0: " + rail.slice(0, 300));
    ok(/Prices: no open page asks for it, so it is not polled/.test(rail), "and the idle rail says why there are no figures: " + rail.slice(-400));
    await page.locator("#stTabs [role=tab]").nth(1).click();
    await page.waitForFunction(() => /Whole key today/.test(document.getElementById("cVendor").innerText));
    const cv = await text(page, "#cVendor");
    ok(/Whole key today\s+\u2014 of 60,000/.test(cv) && /no Tier 1 or focus tick has recorded/.test(cv), "the feed bar is a dash with its reason: " + cv.slice(0, 300));
    eq(errors, [], "no page error");
    await page.close();
  }

  {
    const map = {};
    for (const p of Object.keys(world())) fail(map, p, 404, "rt_off");
    const { page, errors } = await open(browser, { map });
    const rail = await railOf(page);
    ok(/not read: switched off by FLOWS_RT_MODE/.test(rail) && !/\b0\b/.test(rail) && !/HTTP 404/.test(rail), "a switched-off rail is a dash and its reason, with no zero");
    const [offNote] = await page.evaluate(() => [document.getElementById("stNote").textContent]);
    ok(/^6 of 7 sources could not be read\./.test(offNote) && !/rail/.test(offNote), "the status line leaves a switched-off rail out of the unread sources of the seven asked: " + offNote);
    ok(/Readiness: \u2014 \(HTTP 404 rt_off\)/.test(await text(page, "#stReady")), "readiness says it was not read");
    for (const [name, get] of [["the engines", enginesOf], ["the run's record", nightOf], ["the switches", switchesOf]]) ok(/w(?:as|ere) not read|were all unavailable/.test(await get(page)), name + " say they were not read");
    const needs = await needsOf(page);
    eq(needs.map((n) => n[1].replace(/ was not read.*/, "")).sort(), ["Rail The real-time rail is switched off.", "The coverage", "The heartbeat", "The model spend", "The nightly record", "The ops view", "The readiness"], "every unread source is named among the needs, and the rail as switched off");
    ok(needs.filter((n) => n[0] === "bad").length === 6 && /^6 things need you; one is worth a look\.$/.test(await text(page, "#stSay")), "and the sentence claims no measure it does not hold: " + await text(page, "#stSay"));
    eq(errors, [], "no page error with every source missing");
    eq((await screen(page)).doc, 0, "and the page still fits");
    await page.close();
  }

  {
    const map = world();
    map["/api/flows/meta"] = { body: { status: "pending" } };
    const { page } = await open(browser, { map });
    ok(/No run has been published yet\./.test(await text(page, "#swFacts")) && /was not read: no run has been published yet/.test(await nightOf(page)), "a pending nightly record says so on the card and in its detail");
    await page.close();
  }

  {
    const { page } = await open(browser);
    await page.focus("#stTab-health");
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => window.location.hash === "#view=capacity");
    ok(await page.evaluate(() => !document.getElementById("stPanel-capacity").hidden && document.getElementById("stPanel-health").hidden), "the arrow key opens Capacity and the hash follows it");
    await page.keyboard.press("End");
    await page.waitForFunction(() => window.location.hash === "#view=coverage");
    await page.keyboard.press("Home");
    await page.waitForFunction(() => window.location.hash === "#view=health");
    await page.evaluate(() => { window.location.hash = "#view=usage"; });
    await page.waitForFunction(() => !document.getElementById("stPanel-capacity").hidden);
    ok(await page.evaluate(() => document.getElementById("stTab-capacity").getAttribute("aria-selected") === "true"), "the old usage hash lands on Capacity");
    eq(await page.evaluate(() => [...document.querySelectorAll("#stTabs [role=tab]")].map((b) => [b.id, b.getAttribute("aria-controls")])),
      [["stTab-health", "stPanel-health"], ["stTab-capacity", "stPanel-capacity"], ["stTab-latency", "stPanel-latency"], ["stTab-coverage", "stPanel-coverage"]], "four tabs wired to their panels");
    await page.evaluate(() => { window.location.hash = "#view=latency"; });
    await page.waitForFunction(() => !document.getElementById("stPanel-latency").hidden);
    ok(await page.evaluate(() => !document.querySelector("#railOps")), "the sidebar carries no Operations group");
    await page.close();
  }

  for (const view of Object.keys(ROUTES)) {
    for (const width of [320, 390, 768, 1440]) {
      const { page } = await open(browser, { width, height: width === 1440 ? 820 : 800, view });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(over <= 0, `no horizontal overflow on ${view} at ${width} px (${over})`);
      const hit = await page.evaluate(() => [...document.querySelectorAll("#stTabs [role=tab], #stAgain, .st-panel:not([hidden]) .st-more")].filter((b) => b.offsetParent !== null).filter((b) => b.getBoundingClientRect().height < 24).map((b) => b.id || b.textContent));
      eq(hit, [], `${view}: no tab or button is under 24 px tall at ${width} px`);
      if (AXE && width === 1440) {
        await page.evaluate(AXE);
        const n = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "rule", values: ["color-contrast", "button-name", "aria-valid-attr-value", "aria-required-children"] }, resultTypes: ["violations"] })).violations.reduce((t, v) => t + v.nodes.length, 0));
        eq(n, 0, `${view}: axe finds no contrast, name or aria violation`);
      }
      await page.close();
    }
  }

  {
    const reach = (page) => page.evaluate(() => [...document.querySelectorAll("#stTabs [role=tab], #stAgain, .st-panel:not([hidden]) .st-card .st-more")].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden").map((b) => {
      b.scrollIntoView({ block: "center", behavior: "instant" });
      const box = b.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2, on = (dy) => { const t = document.elementFromPoint(x, y + dy); return Boolean(t && (t === b || b.contains(t))); };
      let up = 0, down = 0;
      while (up < 30 && on(-up - 1)) up++;
      while (down < 30 && on(down + 1)) down++;
      return [b.id || b.textContent, up + down + 1];
    }).filter((x) => x[1] < 43));
    for (const view of Object.keys(ROUTES)) {
      const { page } = await open(browser, { width: 390, height: 844, view, touch: true });
      eq(await reach(page), [], view + ": every tab and button answers a finger over 44 px on a phone");
      await page.close();
    }
    const { page } = await open(browser, { width: 390, height: 844, touch: true, mutate: (t, f) => (f === "flows-lux-own.css" ? t.replaceAll("height: 44px; translate: 0 -50%;", "height: 20px; translate: 0 -50%;") : t) });
    ok((await reach(page)).length > 0, "PLANTED WRONG BUILD, a touch area of 20 px, fails the reach of a finger");
    await page.close();
    ok(!/animation/.test(fs.readFileSync(path.join(ROOT, "assets/css/flows-status.css"), "utf8")), "the page carries no animation of its own");
  }

  {
    const { page, asked } = await open(browser, { view: "latency", pause: true });
    const count = (p) => asked.filter((a) => a === p).length;
    const start = { rail: count("/api/rt/status"), ops: count("/api/flows/ops"), series: count("/api/flows/lk?k=strips:series"), ai: count("/api/flows/ops?part=ai") };
    eq([start.rail, start.ops, start.series, start.ai], [1, 1, 1, 1], "each Latency read is made once at load");
    await page.clock.runFor(11000);
    await drained(asked);
    eq(count("/api/rt/status") - start.rail, 1, "THE RAIL IS READ EVERY 10 s on the Latency tab");
    eq(count("/api/flows/ops") - start.ops, 0, "and the ops view not yet");
    await page.clock.runFor(50000);
    await drained(asked);
    eq(count("/api/flows/ops") - start.ops, 1, "the ops view every 60 s");
    await page.clock.runFor(250000);
    await drained(asked);
    eq(count("/api/flows/lk?k=strips:series") - start.series, 1, "the Tier 2 series every 5 minutes");
    eq(count("/api/flows/ops?part=ai"), 1, "the outcome block is read once, not on a timer");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    const before = asked.length;
    await page.clock.runFor(180000);
    await drained(asked);
    eq(asked.length - before, 0, "NO READ AND NO TIMER WHILE THE TAB IS HIDDEN");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
    await page.clock.runFor(100);
    await drained(asked);
    ok(asked.length - before >= 5, "it resumes with one immediate read of what the tab shows");
    await page.close();
  }

  {
    const { page, asked } = await open(browser, { view: "coverage", pause: true });
    const count = (p) => asked.filter((a) => a === p).length;
    eq(count("/api/flows/ops?part=coverage"), 1, "coverage is read once at load");
    await page.clock.runFor(200000);
    await drained(asked);
    eq(count("/api/flows/ops?part=coverage"), 1, "and not inside five minutes");
    await page.clock.runFor(110000);
    await drained(asked);
    eq(count("/api/flows/ops?part=coverage"), 2, "and again at five minutes: a read of about forty-eight rows");
    await page.close();
  }

  {
    const { page, asked } = await open(browser, { view: "health", pause: true });
    const n0 = asked.length;
    await page.clock.runFor(20000);
    await drained(asked);
    eq(asked.length - n0, 0, "THE HEALTH TAB READS NOTHING INSIDE 30 s");
    await page.clock.runFor(11000);
    await drained(asked);
    eq(asked.filter((a) => a === "/api/rt/status").length, 2, "and the rail at 30 s");
    ok(!asked.includes("/api/flows/ops?part=ai") && asked.filter((a) => a === "/api/flows/ops?part=coverage").length === 1, "the outcome block is not read on Health, and the sizes once");
    await page.close();
  }

  {
    const { page } = await open(browser, { pause: true });
    await page.evaluate(() => {
      const real = window.fetch;
      window.__rail = 0;
      window.fetch = (u, o) => {
        if (String(u).includes("/api/rt/status")) {
          window.__rail++;
          return Promise.resolve(new Response('{"error":{"code":"rt_unavailable","message":"x"}}', { status: 503, headers: { "Content-Type": "application/json" } }));
        }
        return real(u, o);
      };
    });
    await page.click("#stAgain");
    await page.waitForFunction(() => !document.getElementById("stAgain").disabled);
    const rail = () => page.evaluate(() => window.__rail);
    const hits = await rail();
    eq(hits, 1, "the failing read was made once");
    await page.clock.runFor(31000);
    eq((await rail()) - hits, 0, "AFTER AN ERROR THE INTERVAL DOUBLES: no read at the usual 30 s");
    await page.clock.runFor(31000);
    ok((await rail()) - hits >= 1, "and the read comes at 60 s");
    ok((await needsOf(page)).some((n) => n[0] === "bad" && n[1] === "The rail was not read: HTTP 503 rt_unavailable."), "with the reason among what needs the owner");
    await page.close();
  }

  {
    const offBack = async (mutate) => {
      const { page } = await open(browser, { pause: true, mutate });
      await page.evaluate(() => {
        const real = window.fetch;
        window.__rail = 0;
        window.fetch = (u, o) => {
          if (String(u).includes("/api/rt/status")) {
            window.__rail++;
            return Promise.resolve(new Response('{"error":{"code":"rt_off","message":"x"}}', { status: 404, headers: { "Content-Type": "application/json" } }));
          }
          return real(u, o);
        };
      });
      await page.click("#stAgain");
      await page.waitForFunction(() => !document.getElementById("stAgain").disabled);
      const hits = await page.evaluate(() => window.__rail);
      await page.clock.runFor(31000);
      const later = (await page.evaluate(() => window.__rail)) - hits;
      await page.close();
      return later;
    };
    ok((await offBack(null)) >= 1, "A RAIL THAT ANSWERS OFF IS READ AGAIN AT THE USUAL 30 s, so switching it on shows within one poll");
    ok((await offBack((t, f) => (f === "flows-status.js" ? t.replace("r.ok || r.off ? 0 :", "r.ok ? 0 :") : t))) === 0, "PLANTED WRONG BUILD, an off rail counted as a failure, backs off past 30 s");
  }

  const names = (view, mapOf) => {
    const map = world();
    mapOf(map);
    return open(browser, { view, map });
  };
  const noteOf = (page) => page.evaluate(() => [document.getElementById("stNote").textContent, document.getElementById("stNote").title]);
  const NOTE_PLANTS = [
    ["readiness counted as read", (t, f) => (f === "flows-status.js" ? t.replace(': k === "ready" && !readyBody(r) ? "unexpected shape" : null', ": null") : t)],
    ["the unread sources are not named", (t, f) => (f === "flows-status.js" ? t.replace('" sources could not be read. Unread: " + bad.map((k) => NAMES[k]).join(", ") + "."', '" sources could not be read."') : t)],
    ["an off rail counted as unread", (t, f) => (f === "flows-status.js" ? t.replace("!r.ok ? (r.off ? null : r.reason) :", "!r.ok ? r.reason :") : t)],
    ["the reasons are not in the title", (t, f) => (f === "flows-status.js" ? t.replace('host.note.title = bad.map((k) => NAMES[k] + ": " + badOf(k)).join("; ") || host.meta.textContent;', "") : t)],
  ];

  {
    const { page } = await names("health", (map) => { map["/api/flows/ready"] = { body: { status: "pending" } }; fail(map, "/api/rt/status", 404, "rt_off"); });
    const [note, title] = await noteOf(page);
    ok(/^1 of 7 sources could not be read\. Unread: readiness\.$/.test(note), "THE BANNER NAMES EACH UNREAD SOURCE AND NOT A SWITCHED-OFF RAIL: " + note);
    ok(/readiness: unexpected shape/.test(title) && !/rail/.test(title) && title.split("; ").length === 1, "and its title gives each reason: " + title);
    eq(await text(page, "#stReady"), "Readiness: \u2014 (unexpected shape).", "the readiness line holds the same rule as the banner");
    await page.close();
    for (const [name, mutate] of NOTE_PLANTS) {
      const world2 = world();
      world2["/api/flows/ready"] = { body: { status: "pending" } };
      fail(world2, "/api/rt/status", 404, "rt_off");
      const o = await open(browser, { mutate, map: world2 });
      const [n2, t2] = await noteOf(o.page);
      ok(!(/^1 of 7 sources could not be read\. Unread: readiness\.$/.test(n2) && !/rail/.test(t2) && /readiness: unexpected shape/.test(t2) && t2.split("; ").length === 1), "PLANTED WRONG BUILD, " + name + ", fails the banner reading");
      await o.page.close();
    }
  }

  {
    const { page } = await open(browser);
    const clean = await noteOf(page);
    ok(clean[0] === "All 7 sources read." && /^Read at 21:41:(?:0[7-9]|1[0-2]) TRT/.test(clean[1]), "a clean read names nothing, and its title says when it was read: " + clean.join(" | "));
    await page.close();
    const map = {};
    for (const p of Object.keys(world())) fail(map, p, 404, "rt_off");
    const o = await open(browser, { map });
    const [note, title] = await noteOf(o.page);
    ok(/^6 of 7 sources could not be read\. Unread: ops view, coverage, heartbeat, nightly record, readiness, model spend\.$/.test(note) && title.split("; ").length === 6 && !/rail/.test(title), "every source missing names the six that failed and not the switched-off rail: " + note);
    await o.page.close();
  }

  {
    const only = world();
    fail(only, "/api/rt/status", 404, "rt_off");
    const o = await open(browser, { map: only });
    ok((await noteOf(o.page))[0] === "All 7 sources read." && !/rail/.test((await noteOf(o.page))[1].split(" \u00b7 ")[0]), "a rail that answers off is a read that worked: the banner names nothing");
    await o.page.close();
    const cap = await open(browser, { view: "capacity", map: only });
    const capText = await text(cap.page, "#cVendor");
    ok(/Rail, this minute/.test(capText) && /switched off by FLOWS_RT_MODE/.test(capText) && !/HTTP 404/.test(capText), "Capacity's rail bar says switched off, never HTTP 404: " + capText.replace(/\n/g, "|"));
    await cap.page.close();
    const lat = await open(browser, { view: "latency", map: only });
    const latText = await lat.page.evaluate(() => document.getElementById("stSession").parentElement.innerText + document.body.innerText);
    ok(/The real-time rail was not read: switched off by FLOWS_RT_MODE/.test(latText) && !/HTTP 404 rt_off/.test(latText), "Latency's rail card says switched off, never HTTP 404");
    await lat.page.close();
    for (const [name, mutate] of [["an off rail read as an HTTP failure", (t, f) => (f === "flows-status.js" ? t.replace('if (code === "rt_off" && path.startsWith("/api/rt/"))', 'if (false)') : t)]]) {
      const pl = await open(browser, { map: only, mutate });
      const [n3] = await noteOf(pl.page);
      ok(n3 !== "All 7 sources read.", "PLANTED WRONG BUILD, " + name + ", fails the off-rail reading");
      await pl.page.close();
    }
  }

  {
    const stores = world();
    stores["/api/flows/ops"] = { body: opsDown() };
    const lt = await open(browser, { view: "latency", map: stores });
    ok(/The stored feeds were not read/.test(await text(lt.page, "#lStored")), "the stored feeds agree in number");
    await lt.page.close();
    const bare = world();
    const o2 = opsFor();
    delete o2.lines;
    bare["/api/flows/ops"] = { body: o2 };
    const cp = await open(browser, { view: "capacity", map: bare });
    ok(/The plan lines were not read: the answer carried none/.test(await cp.page.evaluate(() => document.getElementById("stPlan").textContent)), "the plan lines agree in number");
    await cp.page.close();
    const down = world();
    down["/api/flows/ops"] = { body: opsDown() };
    const hp = await open(browser, { map: down });
    ok(/The switch values were not read/.test(await switchesOf(hp.page)), "the switches are plural");
    await hp.page.close();
    const covDown = world();
    covDown["/api/flows/ops?part=coverage"] = { body: opsDown("coverage") };
    const single = await open(browser, { view: "coverage", map: covDown });
    ok(/The payload store was not read/.test(await text(single.page, "#kStore")) && /The deepening ledger was not read/.test(await text(single.page, "#kDeep")), "a singular subject keeps was");
    await single.page.close();
    const pl = await open(browser, { map: down, mutate: (t, f) => (f === "flows-status.js" ? t.replace('(/s$/.test(what) ? " were" : " was")', '" was"') : t) });
    ok(!/The switch values were not read/.test(await switchesOf(pl.page)), "PLANTED WRONG BUILD, plural verb dropped, fails the switches");
    await pl.page.close();
  }

  {
    const t2Of = async (opts) => {
      const o = await open(browser, opts);
      const eng = await enginesOf(o.page);
      const row = (eng.match(/Tier 2\s+[^\n]*\n?[^\n]*/) || [""])[0].replace(/\s+/g, " ");
      const note = await noteOf(o.page);
      await o.page.close();
      return { row, note };
    };
    const empty = world();
    empty["/api/flows/lk?k=heartbeat"] = { body: { key: "live:heartbeat", status: "pending" } };
    const noPass = await t2Of({ map: empty });
    ok(/^Tier 2 no pass yet\b/.test(noPass.row) && /the heartbeat carries no pass yet/.test(noPass.row) && !/Tier 2 not read/.test(noPass.row), "a heartbeat read with no pass says no pass yet, not not read: " + noPass.row);
    eq(noPass.note[0], "All 7 sources read.", "and the banner counts the heartbeat as read");
    const down = world();
    fail(down, "/api/flows/lk?k=heartbeat", 500, "store");
    const unread = await t2Of({ map: down });
    ok(/^Tier 2 not read\b/.test(unread.row) && /was not read/.test(unread.row), "a heartbeat that could not be read still says not read: " + unread.row);
    ok(/Unread: heartbeat/.test(unread.note[0]), "and the banner names it");
    const plant = await t2Of({ map: empty, mutate: (t, f) => (f === "flows-status.js" ? t.replace('hb ? "no pass yet" : "not read"', '"not read"') : t) });
    ok(!/^Tier 2 no pass yet\b/.test(plant.row), "PLANTED WRONG BUILD FAILS: the Tier 2 chip always saying not read");
    const plant2 = await t2Of({ map: down, mutate: (t, f) => (f === "flows-status.js" ? t.replace('hb ? "no pass yet" : "not read"', '"no pass yet"') : t) });
    ok(!/^Tier 2 not read\b/.test(plant2.row), "PLANTED WRONG BUILD FAILS: the Tier 2 chip saying no pass yet for an unread heartbeat");
  }

  {
    const { page, errors } = await names("health", (map) => { map["/api/flows/ops"] = { body: opsDown() }; });
    const [note, title] = await noteOf(page);
    ok(/^1 of 7 sources could not be read\. Unread: ops view\.$/.test(note) && /ops view: the store could not be read/.test(title), "A FAILED STORE COUNTS AS AN UNREAD SOURCE: " + note + " | " + title);
    const dlg = await page.evaluate(() => document.getElementById("stEng").innerText);
    ok(/the ops view was not read: the store could not be read/.test(dlg) && !/no clock row|Last tick: \u2014 none recorded|No stored feed ran past|no day/.test(dlg), "the engine detail says the store could not be read and no engine reads 'no clock row': " + dlg.slice(0, 400));
    const needs = await needsOf(page);
    ok(needs[0][0] === "bad" && needs[0][1] === "The ops view was not read: the store could not be read." && !needs.some((n) => /GitHub/.test(n[1])), "the first need is the unread store, and nothing is claimed about what it held: " + JSON.stringify(needs));
    ok(!(await page.evaluate(() => document.getElementById("swHost").textContent)).includes("Feed calls"), "no feed count is measured from a store that was not read");
    ok(/The switch values were not read: the store could not be read/.test(await switchesOf(page)), "the switches say the same, in the plural");
    eq(errors, [], "no page error");
    await page.close();

    const cap = world();
    for (const p of ["/api/flows/ops", "/api/flows/ops?part=ai", "/api/flows/ops?part=coverage"]) cap[p] = { body: opsDown(p.includes("ai") ? "ai" : p.includes("coverage") ? "coverage" : null) };
    const c = await open(browser, { view: "capacity", map: cap });
    ok(/was not read: the store could not be read/.test(await text(c.page, "#cVendor")) && /were not read: the store could not be read/.test(await text(c.page, "#cLimits")), "Capacity says the store could not be read on its feed and limits cards");
    ok(/The enforced limits were not read/.test(await text(c.page, "#cLimits")), "the enforced limits agree in number");
    ok(!/no ledger day yet/.test(await text(c.page, "#cPlat")), "and the platform card does not claim there is no ledger day");
    await c.page.close();

    const cv = await open(browser, { view: "coverage", map: cap });
    for (const id of ["#kStore", "#kDeep"]) ok(/was not read: the store could not be read/.test(await text(cv.page, id)) && !/the answer carried no coverage/.test(await text(cv.page, id)), id + " on Coverage names the store, not an empty answer");
    await cv.page.close();

    const fix = world();
    fix["/api/flows/ops"] = { body: opsDown() };
    const r = await open(browser, { map: fix, pause: false });
    fix["/api/flows/ops"] = { body: opsFor() };
    await r.page.click("#stAgain");
    await r.page.waitForFunction(() => document.getElementById("stNote").textContent === "All 7 sources read.");
    ok(/Landed 03:30 TRT/.test(await enginesOf(r.page)), "the next read recovers: the banner is clean and the engines are back");
    await r.page.close();

    const plant = world();
    plant["/api/flows/ops"] = { body: opsDown() };
    const p = await open(browser, { map: plant, mutate: (t, f) => (f === "flows-status.js" ? t.replace('if (res.ok && !(path.startsWith("/api/flows/ops") && body && body.why === "store")) return', "if (res.ok) return") : t) });
    const [pn] = await noteOf(p.page);
    ok(/All 7 sources read\./.test(pn), "PLANTED WRONG BUILD, the store failure read as a good answer, shows the false 'All 7 sources read.' that the clean build refuses");
    await p.page.close();
  }

  {
    const engDlg = (page) => page.evaluate(() => [...document.querySelectorAll("#stEng .st-eng")].map((e) => ({ name: e.querySelector(".st-eng-n").textContent, chip: e.querySelector(".ds-st").textContent, lines: [...e.querySelectorAll("li")].map((l) => l.textContent) })).find((e) => /^Worst stale key/.test(e.name)));
    const base = await open(browser);
    const d0 = await engDlg(base.page);
    eq([d0.name, d0.chip, /^live:breadth ran 2 min past its stale line$/.test(d0.lines[0])], ["Worst stale key", "late", true], "a stale key is still named, and the card no longer says 'today'");
    await base.page.close();

    const quiet = await open(browser, { map: Object.assign(world(), { "/api/flows/ops": { body: opsFor({ ledgerRow: { stale_key: null, stale_ticks: 0, stale_over_s: null } }) } }) });
    const d1 = await engDlg(quiet.page);
    ok(d1.chip === "none" && d1.lines.join(" ") === "No stored feed ran past its stale line on a Tier 1 tick on Oct 12", "a day with ticks and no stale key says none, on its date: " + JSON.stringify(d1));
    await quiet.page.close();

    const zero = { ledgerRow: { t1_ok: 0, t1_fail: 0, ticks: 0, stale_key: null, stale_ticks: 0, stale_over_s: null } };
    const z = await open(browser, { map: Object.assign(world(), { "/api/flows/ops": { body: opsFor(zero) } }) });
    const d2 = await engDlg(z.page);
    ok(d2.chip === "not measured" && d2.lines.join(" ") === "\u2014 no Tier 1 tick is recorded on Oct 12" && !/No stored feed ran past/.test(d2.lines.join(" ")), "NO TIER 1 TICK IS NOT 'NONE': " + JSON.stringify(d2));
    await z.page.close();

    const nl = await open(browser, { map: Object.assign(world(), { "/api/flows/ops": { body: opsFor({ ledger: null }) } }) });
    const d3 = await engDlg(nl.page);
    ok(d3.chip === "not measured" && d3.lines.join(" ") === "\u2014 no Tier 1 tick is recorded", "with no ledger day it says so and names no day: " + JSON.stringify(d3));
    await nl.page.close();

    const zp = await open(browser, { map: Object.assign(world(), { "/api/flows/ops": { body: opsFor(zero) } }), mutate: (t, f) => (f === "flows-status.js" ? t.replace('seen ? chip("live", "none") : chip("pending", "not measured")', 'chip("live", "none")') : t) });
    const d4 = await engDlg(zp.page);
    ok(d4.chip === "none", "PLANTED WRONG BUILD, the unconditional green 'none', shows the chip the clean build refuses on a day with no tick");
    await zp.page.close();
  }

  {
    const stages = Array.from({ length: 60 }, (_, i) => ({ id: "stage-" + i, status: "ok", ms: 1000 + i, calls: i, keys: 1, cpu: 10 }));
    const mk = () => Object.assign(world(), { "/api/flows/meta": { body: { ...META, stages } } });
    const mark = (page) => page.evaluate(() => {
      const all = [...document.querySelectorAll("#stPanel-health *")];
      all.forEach((n, i) => { n.__k = i + 1; });
      const t = document.querySelector('#hNightDlg [aria-label="Nightly stages"]');
      return { n: all.length, region: t.scrollHeight > t.clientHeight };
    });
    const census = (page) => page.evaluate(() => {
      const all = [...document.querySelectorAll("#stPanel-health *")];
      const fresh = all.filter((n) => !n.__k).map((n) => n.tagName + "." + (n.className || "") + ":" + (n.textContent || "").slice(0, 30));
      const t = document.activeElement;
      const dlg = document.getElementById("hNightDlg");
      const reg = document.querySelector('#hNightDlg [aria-label="Nightly stages"]');
      return { fresh, label: t && t.getAttribute && t.getAttribute("aria-label"), inDialog: !!(t && dlg.contains(t)), open: dlg.open, sameRegion: !!(reg && reg.__k), scroll: reg ? reg.scrollTop : -1 };
    });
    const refresh = async (page) => {
      await page.evaluate(() => document.getElementById("stAgain").click());
      await page.waitForFunction(() => !document.getElementById("stAgain").disabled);
    };
    const round = async (opts = {}) => {
      const o = await open(browser, { width: 1440, height: 500, pause: true, map: mk(), ...opts });
      await o.page.click("[data-dlg=hNightDlg]");
      await o.page.waitForFunction(() => document.getElementById("hNightDlg").open);
      await o.page.focus('#hNightDlg [aria-label="Nightly stages"]');
      await o.page.evaluate(() => { document.querySelector('#hNightDlg [aria-label="Nightly stages"]').scrollTop = 40; });
      const m = await mark(o.page);
      return { ...o, m };
    };
    const a = await round();
    ok(a.m.region, "the stage ledger overflows its box here, so its scroll can be tested");
    await refresh(a.page);
    const c = await census(a.page);
    eq([c.fresh, c.label, c.inDialog, c.open, c.sameRegion, c.scroll], [[], "Nightly stages", true, true, true, 40], "A REFRESH OF THE SAME DATA REPLACES NO NODE: every card and the open dialog keep their nodes, focus and scroll: " + JSON.stringify(c.fresh.slice(0, 5)));
    await a.page.close();

    const changed = mk();
    const b = await open(browser, { width: 1440, height: 500, pause: true, map: changed });
    await b.page.click("[data-dlg=hNightDlg]");
    await b.page.waitForFunction(() => document.getElementById("hNightDlg").open);
    await b.page.focus('#hNightDlg [aria-label="Nightly stages"]');
    await mark(b.page);
    const rail2 = JSON.parse(JSON.stringify(RAIL));
    rail2.sockets.n = 2;
    changed["/api/rt/status"] = { body: rail2 };
    await refresh(b.page);
    const after = await b.page.evaluate(() => ({ line: document.getElementById("stRail").textContent, kept: !!document.querySelector('#hNightDlg [aria-label="Nightly stages"]').__k, tableKept: !!document.querySelector('#stRail table').__k, lineKept: !!document.querySelector("#stRail .st-kv").__k, label: document.activeElement.getAttribute("aria-label") }));
    ok(/Sockets2 of 40/.test(after.line) && !after.lineKept && after.tableKept && after.kept && after.label === "Nightly stages", "a changed figure replaces its own facts and nothing around them, and the new figure shows: " + JSON.stringify(after));
    await b.page.close();

    const sample = await open(browser, { pause: true });
    await sample.page.evaluate(() => { document.querySelector("#stRail table").__k = 1; });
    await sample.page.evaluate(() => document.getElementById("stAgain").click());
    await sample.page.waitForFunction(() => !document.getElementById("stAgain").disabled);
    ok(await sample.page.evaluate(() => !!document.querySelector("#stRail table").__k), "a card's table keeps its node across a read");
    await sample.page.close();

    const moved = async (opts = {}) => {
      const map = mk();
      const p = await round({ map, ...opts });
      const next = JSON.parse(JSON.stringify({ ...META, stages }));
      next.stages[0].ms += 3000;
      map["/api/flows/meta"] = { body: next };
      await refresh(p.page);
      const r = await census(p.page);
      await p.page.close();
      return r;
    };
    const m0 = await moved();
    eq([m0.label, m0.inDialog, m0.open, m0.sameRegion, m0.scroll], ["Nightly stages", true, true, false, 40], "A CHANGED TABLE IS REPLACED AND THE FOCUS AND SCROLL GO TO ITS NEW NODE");
    const PLANTS = [
      ["every card is rebuilt on each read", (t, f) => (f === "flows-status.js" ? t.replace("if (cur[i] && SIG.get(cur[i]) === s) return;", "") : t)],
      ["a rebuilt table does not get its focus back", (t, f) => (f === "flows-status.js" ? t.replace("if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); n.scrollTop = y; }", "") : t)],
    ];
    {
      const [name, mutate] = PLANTS[0];
      const p = await round({ mutate });
      await refresh(p.page);
      const r = await census(p.page);
      ok(r.fresh.length > 0, "PLANTED WRONG BUILD, " + name + ", fails the refresh census (" + r.fresh.length + " new nodes)");
      await p.page.close();
    }
    {
      const [name, mutate] = PLANTS[1];
      const r = await moved({ mutate });
      ok(r.label !== "Nightly stages" || r.scroll !== 40, "PLANTED WRONG BUILD, " + name + ", fails the changed-table check (focus on " + r.label + ", scroll " + r.scroll + ")");
    }
  }

  {
    const { page } = await open(browser);
    await page.focus("#stAgain");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.getElementById("stAgain").disabled);
    ok(await page.evaluate(() => document.activeElement.id === "stAgain"), "READ AGAIN KEEPS KEYBOARD FOCUS through its own round");
    await page.evaluate(() => { const b = document.getElementById("stAgain"); b.focus(); b.click(); document.getElementById("stTab-capacity").focus(); });
    await page.waitForFunction(() => !document.getElementById("stAgain").disabled);
    eq(await page.evaluate(() => document.activeElement.id), "stTab-capacity", "and never takes focus from where the reader moved");
    await page.close();
    for (const [name, from, to, want] of [
      ["the button is not refocused", "if (had && document.activeElement === document.body) host.again.focus();", "", "stAgain"],
      ["the button takes focus back from wherever it went", "if (had && document.activeElement === document.body) host.again.focus();", "if (had) host.again.focus();", "stTab-capacity"],
    ]) {
      const o = await open(browser, { mutate: (t, f) => (f === "flows-status.js" ? t.replace(from, to) : t) });
      await o.page.focus("#stAgain");
      await o.page.keyboard.press("Enter");
      await o.page.waitForFunction(() => !document.getElementById("stAgain").disabled);
      const kept = await o.page.evaluate(() => document.activeElement.id === "stAgain");
      await o.page.evaluate(() => { const b = document.getElementById("stAgain"); b.focus(); b.click(); document.getElementById("stTab-capacity").focus(); });
      await o.page.waitForFunction(() => !document.getElementById("stAgain").disabled);
      const moved = await o.page.evaluate(() => document.activeElement.id);
      ok(want === "stAgain" ? !kept : moved !== "stTab-capacity", "PLANTED WRONG BUILD, " + name + ", fails the Read again focus checks");
      await o.page.close();
    }
  }

  {
    const screenMutants = [
      ["the fit never trims a card", (t, f) => (f === "flows-status.js" ? t.replace("    fitAll();\n  }", "  }") : t), 1024, 768, "latency"],
      ["the trimmed rows leave no note", (t, f) => (f === "flows-status.js" ? t.replace('note.textContent = cut.length ? cut.map((x) => "+" + (x.rows.length - x.n) + " more " + (x.rows.length - x.n === 1 ? x.what.replace(/s$/, "") : x.what)).join(", ") + " in Details" : "";', 'note.textContent = "";') : t), 1024, 768, "latency"],
    ];
    const clean = await open(browser, { width: 1024, height: 768, view: "latency" });
    const cut = await clean.page.evaluate(() => [[...document.querySelectorAll("#lFeeds .st-mt tr[hidden]")].length, (document.querySelector("#lFeeds .st-rest:not([hidden])") || { textContent: "" }).textContent]);
    ok(cut[0] > 0 && cut[1] === "+" + cut[0] + (cut[0] === 1 ? " more feed in Details" : " more feeds in Details"), "a table that does not fit its pane sets rows aside and says how many: " + cut.join(", "));
    await clean.page.close();
    for (const [name, mutate, width, height, view] of screenMutants) {
      const { page } = await open(browser, { mutate, width, height, view });
      const s = await screen(page);
      const note = await page.evaluate(() => [...document.querySelectorAll(".st-mt tr[hidden]")].length > 0 && ![...document.querySelectorAll(".st-rest")].some((n) => !n.hidden && /more/.test(n.textContent)));
      ok(s.clipped.length > 0 || note, "PLANTED WRONG BUILD, " + name + ", is caught by the screen checks");
      await page.close();
    }
    const mutants = [
      ["flagged alerts read the frame lag", (t, f) => (f === "flows-status.js" ? t.replace("const series = EVENT[k] ? t && t.itemLagMs : t && t.lagMs;", "const series = t && t.lagMs;") : t)],
      ["the time zone is Eastern", (t, f) => (f === "flows-status.js" ? t.replace('+ ":" + pad(t.getUTCSeconds()) + " TRT"', '+ ":" + pad(t.getUTCSeconds()) + " ET"') : t)],
      ["the source count is fixed at three", (t, f) => (f === "flows-status.js" ? t.replace('"All " + total + " sources read."', '"All three sources read."') : t)],
      ["the model's neurons are measured against the free allowance", (t, f) => (f === "flows-status-worry.js" ? t.replace("over(ai.spend.neurons, ai.cap.neurons), num(ai.spend.neurons), num(ai.cap.neurons)", "over(ai.spend.neurons, ai.spend.allowanceNeurons), num(ai.spend.neurons), num(ai.spend.allowanceNeurons)") : t)],
    ];
    for (const [name, mutate] of mutants) {
      const { page, asked } = await open(browser, { mutate });
      let problems = [];
      try { problems = await core(page, asked); } catch (e) { problems = [String(e)]; }
      ok(problems.length > 0, "PLANTED WRONG BUILD, " + name + ", fails the core readings");
      await page.close();
    }
    const capMutants = [
      ["the model bar measures against the free allowance", (t, f) => (f === "flows-status-capacity.js" ? t.replace('bar("Neurons today", neurons, cap ? cap.neurons : null', 'bar("Neurons today", neurons, cap ? cap.allowanceNeurons : null') : t), /Neurons today\s+14,900 of 30,000 neurons · 50%/],
    ];
    for (const [name, mutate, want] of capMutants) {
      const { page } = await open(browser, { mutate, view: "capacity" });
      ok(!want.test(await text(page, "#cAi")), "PLANTED WRONG BUILD, " + name + ", fails the capacity reading");
      await page.close();
    }
    const covMutants = [
      ["a missing key prints as zero bytes", (t, f) => (f === "flows-status-coverage.js" ? t.replace('k.present ? bytes(k.bytes) : DASH', 'bytes(k.bytes || 0)') : t), /board:watch\s+no row\s+\u2014\s+\u2014/],
      ["the share is taken against one mebibyte", (t, f) => (f === "flows-status-coverage.js" ? t.replace('pctOf(k.share) + " of " + capOf(k)', 'pctOf(k.bytes / 1048576) + " of " + capOf(k)') : t), /universe\s+98\.3 KiB\s+79% of 124\.0 KiB/],
      ["every key against the universe's 100 KiB", (t, f) => (f === "flows-status-coverage.js" ? t.replace('pctOf(k.share) + " of " + capOf(k)', 'pctOf(k.bytes / 102400) + " of 100.0 KiB"') : t), /events\s+116\.9 KiB\s+97% of 120\.0 KiB/],
    ];
    for (const [name, mutate, want] of covMutants) {
      const { page } = await open(browser, { mutate, view: "coverage" });
      await page.click("#kStoreCard .st-more");
      await page.waitForFunction(() => document.getElementById("kStoreDlg").open);
      const both = (await text(page, "#kStore")) + (await text(page, "#kStoreDlg"));
      ok(!want.test(both), "PLANTED WRONG BUILD, " + name + ", fails the coverage reading");
      await page.close();
    }
    const nightMutants = [
      ["cards built read from the boards' count alone", (t, f) => (f === "flows-status-coverage.js" ? t.replace("const built = cards.total;", "const built = num(meta.cardsBuilt);") : t), "#kNight", /Cards built\s+500 \(75% of the universe\)/, "coverage"],
      ["the run's key count labelled as today's", (t, f) => (f === "flows-status-coverage.js" ? t.replace('const keyLabel = runToday ? "Feed calls, the key today" : "Feed calls, the key on the run\'s day";', 'const keyLabel = "Feed calls, the key today";') : t), "#kDeep", /the key on the run's day\s+31,200/, "coverage", true],
      ["the session chart kept at a strip", (t, f) => (f === "flows-status-latency.js" ? t.replace("const height = Math.max(64, Math.min(760, room));", "const height = 88;") : t), "#stSession", null, "latency"],
    ];
    for (const [name, mutate, sel, want, view, yesterday] of nightMutants) {
      const map = world();
      if (yesterday) map["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => (r.id === "deepen" ? { ...r, updated_at: NOW - 30 * 36e5 } : r)) }, { part: "coverage" }) };
      const { page } = await open(browser, { mutate, view, map });
      if (want) ok(!want.test(await text(page, sel)), "PLANTED WRONG BUILD, " + name + ", fails its reading");
      else {
        await page.waitForFunction(() => document.querySelector("#stSession svg") !== null);
        const r = await page.evaluate(() => ({ host: document.getElementById("stSession").clientHeight, svg: document.querySelector("#stSession svg").getBoundingClientRect().height }));
        ok(!(r.svg >= 100 && r.svg >= 0.45 * r.host), "PLANTED WRONG BUILD, " + name + ", fails the chart-height check (" + r.svg + " of " + r.host + ")");
      }
      await page.close();
    }
    {
      const map = world();
      map["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => (r.id === "deepen" ? { ...r, updated_at: NOW - 30 * 36e5 } : r)) }, { part: "coverage" }) };
      const { page } = await open(browser, { view: "coverage", map });
      const kd = await text(page, "#kDeep");
      ok(/Feed calls, the key on the run's day\s+31,200 of 60,000 \(52%\), read Oct 11, 15:41 TRT/.test(kd), "A RUN FROM AN EARLIER DAY IS NOT CALLED TODAY'S: the key's count is labelled with the run's day and dated: " + kd.slice(0, 500));
      await page.close();
    }
    {
      const map = world();
      const rail = JSON.parse(JSON.stringify(RAIL));
      rail.topics.fl.demanded = false;
      rail.topics.gx.lagMs = { n: 0, p50: null, p95: null, max: null };
      rail.topics.gx.lastFrameAgeMs = null;
      rail.topics.px.lagMs = { n: 1, p50: 900, p95: 900, max: 900 };
      rail.upstream.topics.px.via = "rest";
      map["/api/rt/status"] = { body: rail };
      const { page } = await open(browser, { map });
      const card = await railOf(page);
      ok(/Flagged alerts: no open page asks for it, so it is not polled/.test(card) && /Dealer gamma: no frame yet in this epoch/.test(card), "A RAIL TOPIC WITH NO FIGURE SAYS WHY, by name: " + card.slice(-500));
      const measured = await page.evaluate(() => document.getElementById("swHost").textContent);
      ok(!/Rail windows|Rail gamma/.test(measured), "and it is no measure: " + measured.slice(0, 300));
      ok(!/\bfl is not demanded|\bfl:|\bgx:/.test(card), "and no internal topic code is printed");
      await page.close();
      const lat = await open(browser, { view: "latency", map });
      const feeds = await inDialog(lat.page, "lFeedsDlg", "#stFeeds");
      ok(/1 sample\b/.test(feeds) && !/1 samples/.test(feeds) && /Via\s+REST/.test(feeds), "one sample is singular and REST is in capitals: " + feeds.slice(0, 300));
      await lat.page.close();
    }
    const nulls = world();
    nulls["/api/rt/status"] = { body: { running: true, calls: {}, sockets: {}, topics: {}, upstream: {} } };
    const { page } = await open(browser, { map: nulls, mutate: (t, f) => (f === "flows-status.js" ? t.replace("const whole = (v) => (num(v) === null ? DASH :", 'const whole = (v) => (num(v) === null ? "0" :') : t) });
    ok(/Feed calls, this minute\s+0 of 0/.test(await railOf(page)), "the zero-printing mutant shows the 0 of 0 the clean build never shows");
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`flows-status-render: ${checks} checks passed`);
