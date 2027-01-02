import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { ROOT, NOW, RAIL, META, world, serve, opsFor, opsDown, COVERAGE_ROWS } from "./lib/status-world.mjs";
import { COVERAGE_KEYS, OPS_SWITCHES } from "../server/ops.js";
import { LIVE_KEYS } from "../shared/flows-live.js";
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
const READY_ASOF = { health: "#stEngAsof", capacity: "#stMetersAsof", latency: "#stFeedsAsof", coverage: "#stCoverAsof" };
const ALLOWED = /^\/api\/(rt\/status|flows\/(ops|lk|meta|ready|ai-usage))/;
const VIEWPORTS = [[1440, 820], [1024, 768], [820, 1180], [768, 1024], [390, 844]];
const SHOWN = { health: ["hWorry", "hNight", "hDays"], capacity: ["cVendor", "cAi", "cLimits"], latency: ["lSession", "lStored", "lFeeds"], coverage: ["kStore", "kKeys", "kNight"] };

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

const onceIn = (file, from, to) => {
  if (fs.readFileSync(path.join(ROOT, "assets/js", file), "utf8").split(from).length !== 2) throw new Error("a planted build's anchor must occur once: " + from.slice(0, 80));
  return (t, f) => (f === file ? t.replace(from, () => to) : t);
};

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
const rowsOf = (page, ...ids) => page.evaluate((list) => list.flatMap((id) => [...document.querySelectorAll("#" + id + " .lx-tb > *")].map((n) => (n.classList.contains("lx-band") ? { band: n.querySelector("b").textContent } : Object.fromEntries([...n.querySelectorAll(".lx-tc")].map((c) => [c.dataset.k, c.textContent.replace(/\s+/g, " ").trim()]))))), ids);
const factsOf = (page, sel) => page.evaluate((s) => Object.fromEntries([...document.querySelectorAll(s + " .sw-kv > div")].map((n) => [n.querySelector("dt").textContent, n.querySelector("dd").textContent])), sel);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const openDialog = async (page, id) => { await page.click('[data-dlg="' + id + '"]'); await page.waitForFunction((d) => document.getElementById(d).open, id); return flat(await text(page, "#" + id)); };
const fail = (map, p, status, code) => { map[p] = { status, body: { error: { code, message: code } } }; };

async function screen(page) {
  await page.evaluate(async () => {
    const still = () => { for (const a of document.getAnimations()) try { a.finish(); } catch {} };
    for (let i = 0; i < 3; i++) { still(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
    still();
  });
  return page.evaluate(() => {
    const de = document.documentElement;
    const main = document.querySelector(".flows-main");
    const cards = [...document.querySelectorAll(".st-panel:not([hidden]) .st-card")].filter((c) => c.offsetParent !== null);
    return {
      doc: de.scrollHeight - de.clientHeight,
      across: de.scrollWidth - de.clientWidth,
      main: main.scrollHeight - main.clientHeight,
      mainWide: main.scrollWidth - main.clientWidth,
      clipped: cards.filter((c) => {
        const box = c.getBoundingClientRect(), pad = getComputedStyle(c), right = box.right - parseFloat(pad.paddingRight) + 1.5, low = box.bottom - 2, seen = (n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden";
        if ([...c.querySelectorAll(".sw-kv > div, .sw-kv dd, .lx-lead, .lx-lead > *, .sw-lead .lx-pair, .st-miss, .st-line, .lx-tr, .lx-band, .pw-more, .sw-strip")].some((n) => seen(n) && (n.getBoundingClientRect().right > right || n.getBoundingClientRect().bottom > low))) return true;
        if ([...c.querySelectorAll(".pw-host")].some((host) => seen(host) && [...host.querySelectorAll(".lx-tr, .lx-band")].some((r) => seen(r) && r.getBoundingClientRect().bottom > host.getBoundingClientRect().bottom + 1))) return true;
        return c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1;
      }).map((c) => c.id),
      cut: cards.flatMap((c) => [...c.querySelectorAll("h2, .lx-meta, .lx-tc, .sw-kv dt, .sw-kv dd, button")].filter((n) => n.getClientRects().length && n.textContent.trim() && getComputedStyle(n).overflow !== "visible" && n.scrollWidth > n.clientWidth + 1).map((n) => c.id + ": " + n.textContent.trim().slice(0, 40))),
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
  expect(/Landed 19:51 TRT/.test(eng) && /Last tick 21:40 TRT/.test(eng), "engine times are TRT: " + eng.slice(0, 300));
  expect(/Read at 21:41:(?:0[7-9]|1\d) TRT/.test(meta), "the read time is 21:41:07 TRT, or the seconds the page took: " + meta);
  expect(!/\b(UTC|EDT|EST|GMT)\b|\bET\b/.test(all), "no other time zone is named");
  expect(new RegExp("All " + uniq(asked).length + " sources read\\.").test(note), "the source count is the number of routes asked (" + uniq(asked).length + "): " + note);
  expect(neurons.at === "14,900" && neurons.of === "30,000" && neurons.sh === "50%", "the model's neurons are measured against the enforced cap: " + JSON.stringify(neurons));
  expect(!/this minute\s+\d+ of 0\b/.test(rail), "an absent figure is never a zero");
  return problems;
}

const WORRY = "assets/js/flows-status-worry.js";
const unnamed = (src) => { const names = /const FEEDS = \{([^}]*)\}/.exec(src)[1]; return Object.keys(LIVE_KEYS).map((k) => k.slice(5)).filter((k) => !new RegExp('(?:^|[ "])' + k + '"?: "[A-Z]').test(names)); };
{
  const src = fs.readFileSync(path.join(ROOT, WORRY), "utf8");
  eq(unnamed(src), [], "every stored feed has its own name on the page");
  eq(unnamed(src.replace(' changes: "Day changes",', "")), ["changes"], "PLANTED WRONG BUILD: a feed added to the store without a name is found");
}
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
      eq(s.cut, [], "and no title, caption, cell or figure is cut short on " + tag);
      eq(s.h1, 1, "one h1 on " + tag);
      eq(s.visible, SHOWN[view].map((id) => id + "Card"), "every card of the tab is on the page on " + tag);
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
    eq(await page.evaluate(() => [...document.querySelectorAll("#swStrip i")].map((n) => [n.title, n.dataset.s || null, n.style.getPropertyValue("--w")])), [["Universe, 4.2 s, 12 calls", null, "4200"], ["Roster, 900 ms, 3 calls", "bad", "900"]], "the run is a strip of its stages, each as wide as it was long, the failed one marked");
    eq((await text(page, "#swFacts")).replace(/\s+/g, " ").trim(), "670 names 500 cards 2 failed 4,100 feed calls", "the run's own figures count every card it built, not the boards' alone");
    eq(await text(page, "#swNightMeta"), "Oct 9, landed 19:51 TRT, ran 5.1 s", "with its session, the minute it landed in TRT, not the minute it began, and its length");
    const days = await page.evaluate(() => [...document.querySelectorAll("#swDays .lx-tb .lx-tr")].map((n) => [...n.querySelectorAll(".lx-tc")].map((c) => c.textContent.trim())));
    eq(days.map((d) => [d[0], d[2], d[3]]), [["Tier 1 writes", "180", "\u2014"], ["Focus writes", "120", "\u2014"], ["Tier 2 passes", "21", "\u2014"], ["Longest gap", "10 min", "\u2014"], ["Failed reads", "10", "\u2014"], ["Feed calls by the close", "21.4K", "\u2014"]], "the last sessions engine by engine, with a dash for the median of one day");
    const eng = await enginesOf(page);
    ok(/Nightly\s+failures\s+Landed 19:51 TRT, 1\.8 h ago/.test(eng), "the nightly state and its landing in TRT: " + eng.slice(0, 300));
    ok(/Tier 1\s+writing\s+Last tick 21:40 TRT, 1 min ago/.test(eng), "Tier 1");
    ok(/Tier 2\s+passing\s+Last pass finished 21:37 TRT/.test(eng), "Tier 2");
    const rail = await railOf(page);
    ok(/Rail\s+running/.test(rail) && /Upstream\s+composite, socket connected/.test(rail) && /Sockets\s+3 of 40 \(3 a member\)/.test(rail) && /Feed calls, this minute\s+26 of 240 a minute/.test(rail), "rail summary: " + rail.slice(0, 400));
    ok(/Prices\s+socket\s+yes\s+2\.1 s ago\s+1\.8 s\s+4\.9 s/.test(rail), "rail topics with p50 and p95");
    const night = await nightOf(page);
    ok(/Began\s+03:30 TRT\s+Landed\s+19:51 TRT \(1\.8 h ago\)\s+Session\s+Oct 9/.test(night) && /670 names/.test(night) && /500 built \(64 boards and focus, 435 rotation, 1 cross-section\), 2 failed, 8 skipped/.test(night), "the run's record counts every card and splits them: " + night.slice(0, 400));
    ok(/1 failure, 2 warnings/.test(night) && /cards: 2 failed/.test(night), "with the health counts in the singular where they are one, and the first health line in words");
    const sw = await switchesOf(page);
    ok(/Read-only/.test(sw) && /FLOWS_RT_UPSTREAM\s+socket/.test(sw) && OPS_SWITCHES.every((k) => sw.includes(k)), "the switches are read-only and every one is listed: " + sw.slice(0, 240));
    eq(await page.evaluate(() => [...document.querySelectorAll("#stSw tbody tr")].filter((r) => r.lastElementChild.textContent.trim().length < 12).map((r) => r.firstElementChild.textContent)), [], "and every one says what it does, none a bare dash");
    for (const id of ["stEng", "stRail", "stNight", "stSw"]) ok(/^read 21:41:(?:0[7-9]|1\d) TRT$/.test(await page.evaluate((x) => document.getElementById(x + "Asof").textContent, id)), id + " states when it was read, in TRT");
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
    eq(await text(page, "#stSay"), "21,400 feed calls today, 36% of the day's line; 14,900 of 30,000 neurons spent.", "CAPACITY OPENS WITH ITS OWN ANSWER: the day's calls against the line and the model's spend against the cap");
    const cv = flat(await text(page, "#cVendor"));
    ok(/^21,400 calls today, 36% of the day's 60,000/.test(cv) && /26 of 240 rail, this minute/.test(cv), "the key's calls against the advisory day line and the rail's minute: " + cv);
    eq(await text(page, "#cVendorMeta"), "the whole key, read 21:40 TRT", "with when the counter was read");
    const callers = await rowsOf(page, "cCallers");
    eq(callers, [{ nm: "Nightly run", n: "4,100" }, { nm: "Tier 1", n: "366" }, { nm: "Focus", n: "125" }, { nm: "Tier 2", n: "920" }, { nm: "Everything else", n: "15,889" }, { band: "The night, by stage" }, { nm: "Universe", n: "12" }, { nm: "Roster", n: "3" }], "every caller of the day, then the night's stages, the most calls first");
    eq(callers.slice(0, 5).reduce((a, r) => a + Number(r.n.replace(/,/g, "")), 0), 21400, "THE CALLERS SUM TO THE WHOLE KEY'S 21,400, what no engine claims named rather than left out");
    eq((await rowsOf(page, "cOps")).map((r) => [r.nm, r.n, r.bd]), [["Option contracts", "9,800", "12"], ["Daily bars", "5,200", "3"], ["Flow by strike", "3,100", "0"], ["Quotes", "1,500", "25"], ["Every other", "4,500", "0"]], "the night's calls by operation and what was not answered, the rest of the 24,100 in one row");
    const load = await page.evaluate(() => ({ said: document.querySelector("#cLoad > svg").getAttribute("aria-label"), words: [...document.querySelectorAll("#cLoad text")].map((n) => n.textContent) }));
    ok(/The most is 180 a minute in Roster/.test(load.said) && load.words.includes("500 a minute, the working line"), "the skyline is each stage's calls a minute, a stage shorter than a second read over one, against the working line: " + JSON.stringify(load));
    const ai = flat(await text(page, "#cAi"));
    ok(/^14,900 neurons today of 30,000, 50%/.test(ai) && /268 calls today of 2,500, 11%/.test(ai), "model use against the enforced cap, not the free allowance: " + ai);
    ok(/billed from 10,000/.test(ai) && /readings stop at 22,500/.test(ai) && /4,900 neurons past the free allowance, about \$0\.054 today\./.test(ai), "where billing starts, where readings stop, and what the excess costs");
    eq((await rowsOf(page, "cSurf")).map((r) => [r.nm, r.n, r.mn, r.lg, r.bd]), [["Ask", "47", "1.2 s", "3.1 s", "6"], ["Market brief", "47", "1.2 s", "3.1 s", "6"], ["The Neuron", "47", "1.2 s", "3.1 s", "6"], ["Readings", "47", "1.2 s", "3.1 s", "6"]], "what the model wrote today, surface by surface");
    const lim = await rowsOf(page, "cLimits");
    eq(lim.slice(0, 3), [{ band: "Kept by the site" }, { nm: "On demand, all members", cp: "120 a minute", ps: "Kept copy" }, { nm: "On demand, one member", cp: "60 a minute", ps: "Kept copy" }], "the limits in words, each with what happens past it");
    ok(!/\b[PFA]\d?-\d+\b|\buw\.[a-z]|UW_|_VENDOR|\(page,|; page,/.test(await text(page, "#stPanel-capacity")), "and no plan-row code, source id or variable name on the page");
    const model = await openDialog(page, "cAiDlg");
    ok(/14,900 of 30,000 \(site cap\)/.test(model) && /15,100 neurons/.test(model) && !/10,000 free a day/.test(model), "the model detail: " + model.slice(0, 300));
    ok(/ask 47 46 40 0 6 0 1 13% 1\.2 s 3\.1 s/.test(model) && /will rise/.test(model), "outcomes by surface and the latest refusals: " + model.slice(0, 900));
    await page.keyboard.press("Escape");
    const cons = await openDialog(page, "cVendorDlg");
    ok(/option-contracts 9,800 41% 12/.test(cons) && /stock-state 1,500 6\.2% 25/.test(cons), "the call mix detail lists each operation with its share and failures: " + cons.slice(0, 900));
    ok(/Nightly run 4,100/.test(cons) && /Tier 1 \(Worker\) 366/.test(cons) && /Everything else on the key 15,889/.test(cons), "feed calls by consumer, the remainder worked from the feed's count: " + cons.slice(0, 500));
    await page.keyboard.press("Escape");
    const m = await openDialog(page, "cLimitsDlg");
    ok(/UW_ONDEMAND all members together 120 minute/.test(m), "every enforced limit by the name the code gives it: " + m.slice(0, 300));
    ok(/Not measured on the site: D1 counts rows per account/.test(m) && /Durable Object requests/.test(m) && /paid through Oct 29/.test(m), "and the platform's meters, a dash with its reason for use nobody reports: " + m.slice(0, 200));
    await page.close();
    const wide = await open(browser, { view: "capacity", width: 2560, height: 1440 });
    eq((await screen(wide.page)).visible, ["cVendorCard", "cAiCard", "cLimitsCard", "cDaysCard"], "A LARGER SCREEN SHOWS MORE: the key session by session");
    const all = await rowsOf(wide.page, "cLimits");
    eq([all.length, all.filter((r) => r.band).map((r) => r.band), all.find((r) => r.nm === "Store rows read").cp], [16, ["Kept by the site", "Included in the plan"], "25.0B a month"], "and every limit, the plan's own among them");
    ok(await wide.page.evaluate(() => document.getElementById("cLimitsMore").hidden), "with no row left out");
    await wide.page.close();
  }

  {
    const { page } = await open(browser, { view: "latency" });
    eq(flat(await text(page, "#stSay")), "All 13 stored feeds are on time; a price is typically 4.0 s old.", "LATENCY OPENS WITH ITS OWN ANSWER");
    eq((await rowsOf(page, "lFeeds")).map((r) => [r.nm, r.p5, r.p9]), [["Prices", "1.8 s", "4.9 s"], ["Flagged alerts", "2.3 s", "7.4 s"], ["Dealer gamma", "21.0 s", "50.0 s"], ["Market tide", "31.0 s", "58.0 s"], ["News", "40.0 s", "4 min"]], "the rail topic by topic, alerts and news against the item's own time");
    const rulers = await page.evaluate(() => [...document.querySelectorAll("#lFeeds .lx-tb .lx-tr")].map((n) => { const svg = n.querySelector("svg.lx-mk"); return svg ? svg.querySelectorAll("path").length : 0; }));
    ok(rulers.every((n) => n >= 3), "each with its lag drawn against its own late line: " + rulers.join(" "));
    const barsOf = (p) => p.evaluate(() => [...document.querySelectorAll("#lStored .lx-tb .lx-tr")].map((n) => { const ds = [...n.querySelectorAll("svg.lx-mk path")].map((q) => q.getAttribute("d")), late = Number(ds.map((d) => /^M([\d.]+) 0V/.exec(d)).find(Boolean)[1]) - 0.5, ends = ds.map((d) => /^M0 [\d.]+H([\d.]+)$/.exec(d)).filter(Boolean).map((m) => Number(m[1])); return Math.round(Math.min(...ends) / late * 200) / 200; }));
    const due = opsFor().live.filter((l) => l.present !== false).map((l) => l.ageS / l.staleS).sort((x, y) => y - x), offLine = (bars) => bars.findIndex((b, i) => Math.abs(b - due[i]) > 0.012);
    const bars = await barsOf(page);
    ok(bars.length >= 6 && offLine(bars) < 0, "EACH STORED FEED IS A BAR TOWARDS ITS OWN LATE LINE, at its age's share of it: " + JSON.stringify([bars, due.slice(0, bars.length)]));
    const stored = await rowsOf(page, "lStored"), ages = await page.evaluate(() => [...document.querySelectorAll("#lStored .lx-tb .lx-tr")].length);
    ok(stored.length === ages && stored[0].nm === "Funds" && stored[0].ag === "4 min" && stored[0].la === "25 min" && stored[0].be === "5.0 s", "stored feeds, the nearest to late first: " + JSON.stringify(stored[0]));
    eq(await text(page, "#lStoredMeta"), "all 13 on time", "counted beside the title");
    const time = await factsOf(page, "#lFeedsCard");
    eq([time["Last Tier 2 pass"], time["Feed socket"]], ["1 min, 44 calls, 1 failed", "connected, 412,000 messages"], "the last pass and the feed's socket");
    ok(/^(?:\d+ ms|\d+\.\d s) each$/.test(time["This page's reads"]) && /^[+\u2212](?:\d+ ms|\d+\.\d s)$/.test(time["Clock, site less browser"]), "this page's own reads, and the two clocks apart: " + JSON.stringify(time));
    const plot = await page.evaluate(() => { const host = document.getElementById("stSession"), svg = host.querySelector("svg"), pane = document.getElementById("lSessionCard"); return { svg: svg.getBoundingClientRect().height, pane: pane.clientHeight, said: svg.getAttribute("aria-label"), words: [...svg.querySelectorAll("text")].map((n) => n.textContent) }; });
    ok(plot.svg >= 100 && plot.svg >= 0.6 * plot.pane, "THE SESSION'S DRAWING FILLS ITS PANE: " + plot.svg + " px of " + plot.pane);
    ok(["the oldest 5 min", "nine in ten 20.0 s", "typical 3.0 s", "live up to 20 min", "1 s", "10 s", "1 min", "10 min"].every((w) => plot.words.includes(w)), "each line is named where it ends, on a log scale from a second: " + plot.words.join(" | "));
    ok(/21 passes of the session, on a log scale/.test(plot.said), "and the drawing says how many passes it holds: " + plot.said);
    const d = await openDialog(page, "lFeedsDlg");
    ok(/Prices.*p50 1\.8 s · p95 4\.9 s · 256 samples/.test(d) && /Live share of watched time 96% of 3\.0 h/.test(d) && /The rail carries no feed of single option prints/.test(d), "per-topic detail: " + d.slice(0, 300));
    ok(!/\b[PFA]\d?-\d+\b/.test(d), "with no plan-row code");
    ok(await page.evaluate(() => document.querySelectorAll("#stFeeds svg.lt-bar").length === 5), "five range bars in the detail");
    await page.keyboard.press("Escape");
    const every = await openDialog(page, "lSessionDlg");
    ok(/Pass Typical Nine in ten under Oldest 16:31 3\.0 s 8\.0 s 1 min/.test(every), "every pass is in a table: " + every.slice(0, 200));
    await page.keyboard.press("Escape");
    const t = await openDialog(page, "lTimeDlg");
    ok(/Retries 14, rate limited 2/.test(t) && /Channels 11 wanted, 11 joined, 10 acknowledged, 1 refused/.test(t) && /Messages 412,000, 83\.9 MiB/.test(t), "timing detail: " + t.slice(0, 300));
    await page.close();
    const one = await open(browser, { view: "latency", mutate: (x, f) => (f === "flows-status-latency.js" ? x.replace("line = num(d.stale), key", "line = 2700, key") : x) });
    ok(offLine(await barsOf(one.page)) >= 0, "PLANTED WRONG BUILD, every feed drawn against one line, fails the bars");
    await one.page.close();
  }

  {
    const { page } = await open(browser, { view: "coverage" });
    const N = COVERAGE_KEYS.length, held = COVERAGE_ROWS.length;
    eq(await text(page, "#stSay"), held + " of " + N + " payloads are stored; 500 of 670 names have a card.", "COVERAGE OPENS WITH ITS OWN ANSWER");
    eq(await text(page, "#kKeysMeta"), held + " of " + N + " stored, 495.9 KiB, 1 behind", "the store counted beside the title");
    const keys = await rowsOf(page, "kKeys", "kRest"), row = (nm) => keys.find((r) => r.nm === nm);
    const there = keys.findIndex((r) => r.sz !== "\u2014"), gone = keys.slice(0, there);
    ok(gone.length >= 5 && gone.every((r) => r.sh === "\u2014" && r.sz === "\u2014" && r.wr === "\u2014") && keys.slice(there).every((r) => r.sz !== "\u2014"), "THE MISSING STAND FIRST, each figure a dash and never zero bytes: " + JSON.stringify(keys.map((r) => [r.nm, r.sz])));
    eq(row("Political filingsfor Oct 8"), { nm: "Political filingsfor Oct 8", sh: "25%", sz: "29.7 KiB", wr: "19:51" }, "one a session behind says so beside its name");
    eq([row("Events calendar"), row("Universe")].map((r) => [r.sh, r.sz]), [["97%", "116.9 KiB"], ["79%", "98.3 KiB"]], "then the fullest, each against its own cap: events against the size its fitter keeps under, the universe against its shedding budget");
    ok(!keys.some((r) => /1\d\d%/.test(r.sh)) && row("Unusual screenno session") !== undefined, "no key reads as over a budget it does not have, and one with no session of its own says so");
    const TALLY = () => { const m = document.getElementById("kKeysMore"); return [document.querySelectorAll("#kKeys .lx-tb > *, #kRest .lx-tb > *").length, m.hidden ? 0 : Number(m.textContent.match(/\d+/)[0])]; };
    await page.waitForFunction(`(() => { const [a, b] = (${TALLY})(); return a + b === ${N}; })()`, null, { timeout: 5000 }).catch(() => null);
    const [shown, more] = await page.evaluate(TALLY);
    eq(shown + more, N, "AND WHAT DOES NOT FIT IS COUNTED: " + shown + " shown, " + more + " more");
    eq(await page.evaluate(() => [...document.querySelectorAll("#kNames i")].map((n) => [n.title, n.dataset.s || null])), [["64 boards and focus", null], ["435 read in rotation", null], ["1 cross-section", null], ["2 failed", "bad"], ["168 no card", "none"]], "the universe as one strip, by how each name's card was built, the names with none among them");
    const names = await factsOf(page, "#kNight");
    eq(names, { "Cards built": "500 of 670", "Failed, skipped": "2, 8", "Stages not finished": "1 of 2", "Health gate": "1 failure, 2 warnings", "Oldest deep read": "Oct 5", "Read in turn tonight": "530 of 530", "Feed calls, the run": "24,100", "The whole key after it": "31,200" }, "the night in eight figures, the rotation's cards counted with the boards'");
    const drawn = await page.evaluate(() => ({ said: document.querySelector("#kStore > svg").getAttribute("aria-label"), lights: document.querySelectorAll("#kStore svg circle").length, words: [...document.querySelectorAll("#kStore text")].map((n) => n.textContent) }));
    ok(new RegExp("^" + held + " payloads written between 03:30 TRT and 19:51 TRT").test(drawn.said) && drawn.words.includes("Events calendar") && drawn.words.includes("its cap"), "THE NIGHT IS DRAWN FROM ITS BEGINNING TO ITS LANDING, each payload at the minute it was written: " + drawn.said);
    ok(drawn.words.filter((w) => /^\d\d:\d\d$/.test(w)).length <= 20, "a long night keeps its clock readable: " + drawn.words.filter((w) => /^\d\d:\d\d$/.test(w)).join(" "));
    const deep = await openDialog(page, "kDeepDlg");
    ok(/Names with a deep read 612 of 856 \(71%\)/.test(deep) && /Oldest deep read Oct 5/.test(deep) && /Tonight, planned and read 530 planned, 530 read/.test(deep) && /Ledger session Oct 9/.test(deep), "the rotation's detail: " + deep.slice(0, 400));
    ok(/Feed calls, this run 24,100/.test(deep) && /Feed calls, the key today 31,200 of 60,000 \(52%\), read 19:51 TRT/.test(deep), "its calls against the day line, dated: " + deep.slice(0, 500));
    await page.keyboard.press("Escape");
    const all = await openDialog(page, "kStoreDlg");
    ok(/political behind Oct 9/.test(all), "a key a session behind is marked behind: " + all.slice(0, 600));
    ok(/unusual no session stamp/.test(all) && /board:watch no row \u2014 128\.0 KiB \u2014/.test(all), "an unstamped key and a missing key are not shown as fresh or as zero bytes");
    ok(/Cap/.test(all) && !/Of 100 KiB/.test(all), "the detail names each key's cap in its own column");
    ok(/counting them scans the table/.test(all), "the footnote says why no card rows are counted");
    await page.close();
  }

  {
    const less = { body: opsFor({ coverage: COVERAGE_ROWS.filter((r) => r.id !== "board:long") }, { part: "coverage" }) };
    const keysIn = (page) => page.evaluate(() => ["kKeys", "kRest"].map((id) => [...document.querySelectorAll("#" + id + " .lx-tb [data-k=nm]")].map((n) => n.title.split(". ")[0])));
    const moved = async (mutate) => {
      const map = world(), { page } = await open(browser, { view: "coverage", map, mutate });
      await page.clock.runFor(3000);
      await page.locator("#kKeys .lx-tb .lx-tr").nth(4).hover();
      map["/api/flows/ops?part=coverage"] = less;
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForFunction(() => document.getElementById("kKeysMeta").textContent.startsWith("9 of "), null, { timeout: 8000 });
      await page.clock.runFor(1000);
      const seen = await keysIn(page);
      await page.close();
      const fresh = world();
      fresh["/api/flows/ops?part=coverage"] = less;
      const again = await open(browser, { view: "coverage", map: fresh, mutate });
      await again.page.clock.runFor(1000);
      const want = await keysIn(again.page);
      await again.page.close();
      return { seen, want };
    };
    const right = await moved(null), both = right.seen.flat();
    ok(right.seen[1].length > 0 && right.seen[0][0] === "board:long", "the new read moved a payload from the second column to the first: " + JSON.stringify(right.seen));
    eq(right.seen, right.want, "A LIST IN TWO COLUMNS FOLLOWS A NEW READ WITH THE POINTER ON IT, as a page just opened does");
    eq(both.length, new Set(both).size, "and no payload stands in both columns");
    const wrong = await moved((t, f) => (f === "flows-status-coverage.js" ? t.replace("hold: () => !two,", "") : t));
    ok(JSON.stringify(wrong.seen) !== JSON.stringify(wrong.want), "PLANTED WRONG BUILD, two columns that each hold their own rows, fails the new read");
  }

  {
    const near = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => (r.id === "regime" ? { ...r, bytes: 128000 } : r)) }, { part: "coverage" }) };
    const held = async (mutate) => {
      const map = world(), { page } = await open(browser, { map, mutate });
      const names = () => page.evaluate(() => [...document.querySelectorAll("#swHost .lx-tb [data-k=nm]")].map((n) => n.textContent));
      await page.clock.runFor(3000);
      await page.locator("#swHost .lx-tb .lx-tr").nth(2).hover();
      await page.clock.runFor(3000);
      const before = await names(), stamp = await text(page, "#stEngAsof");
      map["/api/flows/ops?part=coverage"] = near;
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForFunction((was) => document.getElementById("stEngAsof").innerText !== was, stamp, { timeout: 8000 });
      await page.clock.runFor(1000);
      const seen = { before, after: await names(), foot: await text(page, "#swMore") };
      await page.close();
      return seen;
    };
    const right = await held(null);
    eq(right.after, right.before, "THE POINTER HOLDS THE ORDER OF WORRY while a new read comes");
    eq(right.foot, "+20 more, each under 98% of its limit", "and its foot counts what it does not show, the measure that neared its limit among them");
    const wrong = await held((t, f) => (f === "flows-status-worry.js" ? t.replace("const seen = new Set(list.painted.map((m) => m.id)), rest = all.filter((m) => !seen.has(m.id));", "const rest = all.slice(list.painted.length);") : t));
    ok(wrong.foot !== right.foot, "PLANTED WRONG BUILD, the measures left out counted by position, quotes one it shows: " + wrong.foot);
  }

  {
    const mix = Array.from({ length: 6 }, (_, i) => ({ op: "op-" + i, n: 900 - i, bad: 1 }));
    const added = [{ op: "op-6", n: 700, bad: 0 }, { op: "op-7", n: 600, bad: 0 }];
    const fails = Array.from({ length: 9 }, (_, i) => ({ op: "lost-" + i, n: 90, bad: 9 - i, codes: { 503: 1 } }));
    const night = (ops) => ({ body: { ...META, vendor: { ...META.vendor, mix: ops, fails } } });
    const held = async (mutate) => {
      const map = world();
      map["/api/flows/meta"] = night(mix);
      const { page } = await open(browser, { view: "capacity", map, mutate });
      const seen = async () => ({ rows: await page.evaluate(() => [...document.querySelectorAll("#cOps .lx-tb > *")].map((n) => (n.classList.contains("lx-band") ? "band: " + n.querySelector("b").textContent : n.querySelector("[data-k=nm]").textContent))), foot: await text(page, "#cOpsMore") });
      await page.clock.runFor(3000);
      await page.locator("#cOps .lx-tb > *").last().hover();
      const before = await seen(), stamp = await text(page, "#stMixAsof");
      map["/api/flows/meta"] = night([...mix].reverse().concat(added));
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForFunction((was) => document.getElementById("stMixAsof").innerText !== was, stamp, { timeout: 8000 });
      await page.clock.runFor(1000);
      const after = await seen();
      await page.close();
      return { before, after };
    };
    const right = await held(null);
    eq([right.before.rows.length, ...right.before.rows.slice(-2), right.before.foot], [9, "band: Not answered", "Lost 0", "+8 operations"], "the list of operations is cut one row under its band");
    eq(right.after.rows, right.before.rows, "the pointer holds the night's operations while a new read reorders them and adds two above it");
    eq(right.after.foot, "+10 operations", "AND THE CAPACITY FOOT COUNTS WHAT IS NOT SHOWN: 18 operations, 8 of them on screen");
    const wrong = await held(onceIn("flows-status-capacity.js", "fit() { const seen = new Set(t.painted.map((r) => r.id)), n = all.filter", "fit(shown) { const seen = new Set(all.slice(0, shown).map((r) => r.id)), n = all.filter"));
    eq(wrong.after.foot, "+9 operations", "PLANTED WRONG BUILD, the operations left out counted by position, is one short on a held list");
  }

  {
    const COVER = "/api/flows/ops?part=coverage";
    const less = () => {
      const body = opsFor({ coverage: COVERAGE_ROWS.filter((r) => r.id !== "board:long") }, { part: "coverage" });
      body.coverage.keys = body.coverage.keys.filter((k) => k.key !== "pulse");
      return { body };
    };
    const columns = (page) => page.evaluate(() => ["kKeys", "kRest"].map((id) => [...document.querySelectorAll("#" + id + " .lx-tb .lx-tr")].filter((n) => n.getClientRects().length).map((n) => (n.dataset.gone ? "struck " : "") + n.querySelector("[data-k=nm]").title.split(". ")[0])));
    const laid = async (page, two) => {
      for (let i = 0; i < 60; i++) {
        await page.clock.runFor(20);
        if (await page.evaluate((want) => document.getElementById("kKeysCard").hasAttribute("data-two") === want && document.querySelectorAll("#kKeys .lx-tb .lx-tr").length > 5, two)) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.fail("the payloads were never laid in " + (two ? "two columns" : "one column"));
    };
    const pointedRead = async (page, map) => {
      await page.locator("#kKeys .lx-tb .lx-tr").nth(4).hover();
      map[COVER] = less();
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForFunction(() => document.getElementById("kKeysMeta").textContent.includes(" of 32 "), null, { timeout: 8000 });
      await page.clock.runFor(100);
    };
    const head = (cols) => [cols[0][0], cols.flat().filter((k) => /^struck |pulse$/.test(k))];
    const narrowed = async (mutate) => {
      const map = world(), { page } = await open(browser, { view: "coverage", map, mutate, pause: true });
      await laid(page, true);
      await page.clock.runFor(3000);
      await page.setViewportSize({ width: 820, height: 1180 });
      await laid(page, false);
      await pointedRead(page, map);
      const seen = head(await columns(page));
      await page.close();
      return seen;
    };
    eq(await narrowed(null), ["board:long", []], "TWO COLUMNS TURNED INTO ONE START OVER: a read that lands at once is not held to the order or the rows of before");
    const wrong = await narrowed(onceIn("flows-status-coverage.js", "if (wide !== two) { two = wide; for (const t of tables) t.release(); }", "if (wide !== two) { two = wide; }"));
    ok(wrong[0] !== "board:long" && wrong[1].includes("struck pulse"), "PLANTED WRONG BUILD, columns that switch without letting go of their rows, holds and strikes what the switch should drop: " + JSON.stringify(wrong));

    const map = world(), { page } = await open(browser, { view: "coverage", map, width: 820, height: 1180, pause: true });
    await laid(page, false);
    await page.clock.runFor(3000);
    await pointedRead(page, map);
    const one = head(await columns(page));
    ok(one[0] !== "board:long" && String(one[1]) === "struck pulse", "one column holds its order under the pointer and strikes the key that left: " + JSON.stringify(one));
    await page.setViewportSize({ width: 1440, height: 820 });
    await laid(page, true);
    eq(head(await columns(page)), ["board:long", []], "AND TWO COLUMNS DROP BOTH: the new order, and no struck row");
    await page.close();
  }

  {
    const run = (nightly_at) => { const body = opsFor(); body.ledger.days.push({ ...JSON.parse(JSON.stringify(body.ledger.days[0])), day: "2026-10-09", nightly: { at: nightly_at, runs: 1 } }); return body; };
    const map = world();
    map["/api/flows/ops"] = { body: run("2026-10-12T01:37:10.000Z") };
    const said = async (opts = {}) => { const o = await open(browser, { map, ...opts }), got = await text(o.page, "#swNightMeta"); await o.page.close(); return got; };
    eq(await said(), "Oct 9, landed 04:37 TRT, ran 5.1 s", "THE RUN LANDED WHEN THE LEDGER SAYS IT DID: 04:37, not 03:30 when it began nor 19:51 when its record was last written");
    const before = world();
    before["/api/flows/ops"] = { body: run("2026-10-11T22:00:00.000Z") };
    before["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.filter((r) => r.id !== "meta") }, { part: "coverage" }) };
    eq(await said({ map: before }), "Oct 9, began 03:30 TRT, ran 5.1 s", "a landing from before this run began is another run's, and with no other record only the beginning is said");
    ok((await said({ mutate: (t, f) => (f === "flows-status.js" ? t.replace(/const landedSaid = .*\n/, 'const landedSaid = (now) => "landed " + trt(landing().began, now);\n') : t) })) !== "Oct 9, landed 04:37 TRT, ran 5.1 s", "PLANTED WRONG BUILD, the run's beginning printed as its landing, fails the ledger's time");
  }

  {
    const map = world();
    map["/api/flows/ops?part=coverage"] = { body: opsFor({}, { part: "coverage" }) };
    map["/api/flows/ops?part=coverage"].body.coverage = null;
    map["/api/flows/ops?part=coverage"].body.why = "store";
    const { page } = await open(browser, { view: "coverage", map });
    ok(/was not read: the store could not be read/.test(await text(page, "#kStoreNone")), "an unreadable store is a dash with the reason, never an empty table");
    await page.close();
    const long = world(), figures = JSON.stringify({ ...JSON.parse(COVERAGE_ROWS.find((r) => r.id === "deepen").summary), planned: 732, read: 732, calls: 33843, dailySeen: 136275, dayLine: 100000000 });
    long["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => ({ ...r, updated_at: NOW - 30 * 36e5, ...(r.id === "deepen" ? { summary: figures } : {}) })) }, { part: "coverage" }) };
    long["/api/flows/meta"] = { body: { ...META, generatedAt: "2026-10-10T22:32:00.000Z", stages: META.stages.map((x) => ({ ...x, ms: x.ms * 800 })), health: { failures: 0, warnings: 2, first: ["WARNING: feed extras shape: breakdown 23 of 127 (18.1%) answered in a shape the reducers do not read", "WARNING: engine cross-check differs on 15.9% of 208 compared checks (33)"] } } };
    for (const [view, width, height] of [["coverage", 1024, 768], ["coverage", 390, 844], ["capacity", 390, 844], ["health", 390, 844]]) {
      const w = await open(browser, { view, map: long, width, height, touch: width < 900 });
      eq((await screen(w.page)).clipped, [], "THE LONGEST FIGURES STAY INSIDE THEIR PANE on " + view + " at " + width);
      await w.page.close();
    }
    const cutOff = await open(browser, { view: "coverage", map: long, width: 1024, height: 768, mutate: (t, f) => (f === "flows-lux-own.css" ? t.replace("#kNight > .sw-kv > div { flex: 0 1 34px;", "#kNight > .sw-kv > div { flex: none; height: 60px;") : t) });
    ok((await screen(cutOff.page)).clipped.length > 0, "PLANTED WRONG BUILD, facts that keep their height in a short pane, run out of it");
    await cutOff.page.close();
    const noLedger = world();
    noLedger["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.filter((r) => r.id !== "deepen") }, { part: "coverage" }) };
    const nl = await open(browser, { view: "coverage", map: noLedger });
    ok(/was not read: the ledger has never been written/.test(await text(nl.page, "#kNight")), "a rotation with no ledger is a dash with its reason");
    await nl.page.close();
    const bare = world();
    bare["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => (r.id === "deepen" ? { ...r, summary: null } : r)) }, { part: "coverage" }) };
    const bl = await open(browser, { view: "coverage", map: bare });
    ok(/the ledger carries no summary yet/.test(await text(bl.page, "#kNight")), "a ledger from before the summary is a dash with its reason");
    await bl.page.close();
    const map2 = world();
    fail(map2, "/api/flows/ops?part=coverage", 404, "ops_off");
    const b = await open(browser, { view: "coverage", map: map2 });
    ok(/HTTP 404 ops_off/.test(await text(b.page, "#kStoreNone")), "a switched-off ops route says so");
    await b.page.close();
  }

  {
    const { page } = await open(browser, { width: 390, height: 844, view: "capacity" });
    eq(await page.evaluate(() => [document.querySelectorAll("#stTabs [role=tab]").length, document.querySelectorAll("#stMain [role=tablist]").length]), [4, 1], "a phone keeps one switch, the four views");
    const honest = await page.evaluate(() => ["cCallers", "cOps", "cLimits"].map((id) => { const more = document.getElementById(id + "More"); return [id, document.querySelectorAll("#" + id + " .lx-tb .lx-tr").length + (more.hidden ? 0 : Number(more.textContent.match(/\d+/)[0]))]; }));
    eq(honest, [["cCallers", 7], ["cOps", 5], ["cLimits", 14]], "and every list says how many rows it leaves out, so none is lost without a word");
    eq(await page.evaluate(() => [document.getElementById("stSay"), document.getElementById("stTabs"), document.getElementById("cVendorCard"), document.getElementById("stAgain")].map((n) => n.getBoundingClientRect().top + scrollY).every((y, i, all) => i === 0 || y > all[i - 1])), true, "THE ANSWER COMES FIRST ON A PHONE, then the views, the panes, and reading again last");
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
    const cv = flat(await text(page, "#cVendor"));
    ok(/^21,400 calls today, <0\.1% of the day's 100,000,000/.test(cv), "THE RECORDED ADVANCED PLAN: the whole key is set against the 100M day its dashboard states, and a share too small to print is never a zero: " + cv);
    await page.click("#cLimitsCard .st-more");
    await page.waitForFunction(() => document.getElementById("cLimitsDlg").open);
    await page.locator("#cLimitsDlg details summary").first().click();
    const plan = await text(page, "#cLimitsDlg");
    ok(/uw\.min\s+calls\s+500\s+minute\s+advanced\s+observed\s+uw\.dashboard\s+advisory from uw\.working/.test(plan), "the unread minute line is the 500 working line and says where it comes from: " + plan.slice(Math.max(0, plan.indexOf("uw.min") - 40), plan.indexOf("uw.min") + 200));
    ok(/Feed plan\s+advanced(?! \(not recorded)/.test(plan), "and the feed plan is recorded");
    const platDlg = plan;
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
    const cv = flat(await text(page, "#cVendor"));
    ok(/^\u2014 last counted 21:40 TRT, in an earlier day of the feed/.test(cv) && !/21,400/.test(cv), "A READING FROM AN EARLIER FEED WINDOW IS NOT TODAY'S, even on the same UTC day, and it is never set against the day line: " + cv.slice(0, 300));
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
    const plat = await inDialog(page, "cLimitsDlg", "#stMeters");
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
    await page.waitForFunction(() => /rail, this minute/.test(document.getElementById("cVendor").innerText));
    const cv = flat(await text(page, "#cVendor"));
    ok(/^\u2014 no engine has read the feed's counter yet/.test(cv), "the day's calls are a dash with its reason: " + cv.slice(0, 300));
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
    const capText = await cap.page.evaluate(() => { const n = [...document.querySelectorAll("#cVendor .lx-pair")].find((x) => /rail, this minute/.test(x.textContent)); return [n.textContent, n.title]; });
    eq(capText, ["\u2014 rail, this minute", "The rail was not read: switched off by FLOWS_RT_MODE"], "Capacity's rail count is a dash, and its reason is the switch, never HTTP 404");
    await cap.page.close();
    const lat = await open(browser, { view: "latency", map: only });
    const latText = await lat.page.evaluate(() => document.getElementById("stSession").parentElement.innerText + document.body.innerText);
    ok(/The real-time rail is switched off\. Pages read the stored feeds instead\./.test(latText) && !/HTTP 404/.test(latText), "Latency's rail pane says it is switched off and what pages do instead, never HTTP 404");
    eq((await screen(lat.page)).visible, ["lSessionCard", "lStoredCard", "lFeedsCard", "lReadsCard"], "and this page's own reads take the room the topics leave");
    const reads = await rowsOf(lat.page, "lReads");
    ok(reads.length >= 3 && reads.every((r) => /^\d+ ms$|^\d+\.\d s$/.test(r.ms) && /^21:41:\d\d$/.test(r.at)), "each with what it took and when it finished: " + JSON.stringify(reads.slice(0, 2)));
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
    ok(/The stored feeds were not read/.test(await text(lt.page, "#lStoredNone")), "the stored feeds agree in number");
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
    ok(/The payload store was not read/.test(await text(single.page, "#kStoreNone")) && /The deepening ledger was not read/.test(await text(single.page, "#kNight")), "a singular subject keeps was");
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
    ok(/was not read: the store could not be read/.test(await text(c.page, "#cVendor")) && /were not read: the store could not be read/.test(await text(c.page, "#cLimitsNone")), "Capacity says the store could not be read on its feed and limits cards");
    ok(/The enforced limits were not read/.test(await text(c.page, "#cLimitsNone")), "the enforced limits agree in number");
    ok(!/no ledger day yet/.test(await inDialog(c.page, "cLimitsDlg", "#stMeters")), "and the platform detail does not claim there is no ledger day");
    await c.page.close();

    const cv = await open(browser, { view: "coverage", map: cap });
    for (const id of ["#kStoreNone", "#kNight"]) ok(/was not read: the store could not be read/.test(await text(cv.page, id)) && !/the answer carried no coverage/.test(await text(cv.page, id)), id + " on Coverage names the store, not an empty answer");
    await cv.page.close();

    const fix = world();
    fix["/api/flows/ops"] = { body: opsDown() };
    const r = await open(browser, { map: fix, pause: false });
    fix["/api/flows/ops"] = { body: opsFor() };
    await r.page.click("#stAgain");
    await r.page.waitForFunction(() => document.getElementById("stNote").textContent === "All 7 sources read.");
    ok(/Landed 19:51 TRT/.test(await enginesOf(r.page)), "the next read recovers: the banner is clean and the engines are back");
    await r.page.close();

    const plant = world();
    plant["/api/flows/ops"] = { body: opsDown() };
    const p = await open(browser, { map: plant, mutate: (t, f) => (f === "flows-status.js" ? t.replace('if (res.ok && !(path.startsWith("/api/flows/ops") && body && body.why === "store")) return', "if (res.ok) return") : t) });
    const [pn] = await noteOf(p.page);
    ok(/All 7 sources read\./.test(pn), "PLANTED WRONG BUILD, the store failure read as a good answer, shows the false 'All 7 sources read.' that the clean build refuses");
    await p.page.close();
  }

  {
    const judgeOf = (page) => page.evaluate(() => { const e = [...document.querySelectorAll("#stEng .st-eng")].find((x) => x.querySelector(".st-eng-n").textContent === "Judge of headlines"); return e ? { chip: e.querySelector(".ds-st").textContent, lines: [...e.querySelectorAll("li")].map((l) => l.textContent) } : null; });
    const run = async (judge, mutate) => { const r = await open(browser, { map: Object.assign(world(), { "/api/flows/ops": { body: opsFor({ judge }) } }), mutate }), out = { ...(await judgeOf(r.page)), needs: (await needsOf(r.page)).map((x) => x.join(" ")) }; await r.page.close(); return out; }, named = (list) => list.filter((x) => /Judge of headlines/.test(x));
    const plain = await open(browser), none = await judgeOf(plain.page);
    await plain.page.close();
    const well = await run({ at: NOW - 60000, heard: NOW - 240000, left: 2, rows: { "1.a": "s", "2.b": "s", "3.c": "s" } }), silent = await run({ at: NOW - 60000, heard: NOW - 2 * 3600000, wait: NOW - 3600000, left: 9 });
    eq(none, null, "a judge that is off has no card");
    ok(well.chip === "answering" && /^Last answer \d\d:\d\d TRT, 4 min(?:utes)? ago$/.test(well.lines[0]) && well.lines[1] === "3 headlines read, 2 waiting" && well.lines.includes("Shown to the owner alone") && well.needs.length > 0 && !named(well.needs).length, "THE JUDGE OF HEADLINES says when it last answered: " + JSON.stringify(well.lines));
    ok(silent.chip === "silent" && silent.lines.includes("Its marks have left the pages") && named(silent.needs).length === 1 && silent.needs.length === well.needs.length + 1 && named(silent.needs)[0] === "bad Judge of headlines No answer for an hour, so its marks left the pages.", "and one that has had no answer for an hour stands among what needs the owner: " + JSON.stringify([silent.lines, silent.needs]));
    const planted = await run({ at: NOW - 60000, heard: NOW - 2 * 3600000, wait: NOW - 3600000, left: 9 }, (t, f) => (f === "flows-status-worry.js" ? t.replace('if (judge && judge.status === "stale")', "if (false)") : t));
    ok(planted.needs.length === well.needs.length && !named(planted.needs).length, "PLANTED WRONG BUILD, a silent judge that nobody is told of, lacks the line the clean build has");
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
    const cutOf = async (mutate) => {
      const { page } = await open(browser, { width: 1024, height: 768, view: "capacity", mutate });
      const got = await page.evaluate(() => { const m = document.getElementById("cLimitsMore"); return [document.querySelectorAll("#cLimits .lx-tb .lx-tr").length, m.hidden ? "" : m.textContent]; });
      const s = await screen(page);
      await page.close();
      return { shown: got[0], note: got[1], clipped: s.clipped };
    };
    const honest = (r) => r.clipped.length === 0 && r.shown < 14 && r.note === "+" + (14 - r.shown) + " limits";
    const clean = await cutOf();
    ok(honest(clean), "A LIST THAT DOES NOT FIT ITS PANE LEAVES ROWS OUT AND SAYS HOW MANY, the band's own line not counted among them: " + JSON.stringify(clean));
    for (const [name, mutate] of [
      ["the rows left out are not counted", (t, f) => (f === "flows-status-capacity.js" ? t.replace("foot.hidden = n === 0;", "foot.hidden = true;") : t)],
      ["a band is counted as a limit", (t, f) => (f === "flows-status-capacity.js" ? t.replace("r.band === undefined && !seen.has(r.id)", "!seen.has(r.id)") : t)],
      ["the list is as tall as its rows", (t, f) => (f === "flows-lux-own.css" ? t.replace(".sw-list { min-height: 0; }", ".sw-list { min-height: 420px; }") : t)],
    ]) ok(!honest(await cutOf(mutate)), "PLANTED WRONG BUILD, " + name + ", is caught by the screen checks");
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
      ["the model gauge measures against the free allowance", (t, f) => (f === "flows-status-capacity.js" ? t.replace('gaugeRow("cNeurons", "neurons today", neurons, cap ? cap.neurons : null', 'gaugeRow("cNeurons", "neurons today", neurons, cap ? cap.allowanceNeurons : null') : t), /^14,900 neurons today of 30,000, 50%/],
    ];
    for (const [name, mutate, want] of capMutants) {
      const { page } = await open(browser, { mutate, view: "capacity" });
      ok(!want.test(flat(await text(page, "#cAi"))), "PLANTED WRONG BUILD, " + name + ", fails the capacity reading");
      await page.close();
    }
    const covMutants = [
      ["a missing key prints as zero bytes", (t, f) => (f === "flows-status-coverage.js" ? t.replace("bytes: k.present ? num(k.bytes) : null", "bytes: num(k.bytes) || 0") : t), (rows) => rows[0].sz === "\u2014"],
      ["the share is taken against one mebibyte", (t, f) => (f === "flows-status-coverage.js" ? t.replace("share: k.present ? num(k.share) : null", "share: k.present ? k.bytes / 1048576 : null") : t), (rows) => rows.find((r) => r.nm === "Universe").sh === "79%"],
      ["every key against one 100 KiB", (t, f) => (f === "flows-status-coverage.js" ? t.replace("share: k.present ? num(k.share) : null", "share: k.present ? k.bytes / 102400 : null") : t), (rows) => rows.find((r) => r.nm === "Events calendar").sh === "97%"],
      ["a key behind the run is not said", (t, f) => (f === "flows-status-coverage.js" ? t.replace('? "for " + dayOf(k.session) : ""', '? "" : ""') : t), (rows) => rows.some((r) => r.nm === "Political filingsfor Oct 8")],
    ];
    for (const [name, mutate, holds] of [["the clean build", null, null], ...covMutants]) {
      const { page } = await open(browser, { mutate, view: "coverage" });
      const rows = await rowsOf(page, "kKeys", "kRest");
      if (!mutate) ok(covMutants.every((m) => m[2](rows)), "the clean build holds every coverage reading");
      else ok(!holds(rows), "PLANTED WRONG BUILD, " + name + ", fails the coverage reading");
      await page.close();
    }
    {
      const { page } = await open(browser, { view: "coverage", mutate: (t, f) => (f === "flows-status-coverage.js" ? t.replace("built = cards.total,", "built = num(meta.cardsBuilt),") : t) });
      ok((await factsOf(page, "#kNight"))["Cards built"] !== "500 of 670", "PLANTED WRONG BUILD, cards built read from the boards' count alone, fails its reading");
      await page.close();
      const old = world();
      old["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => (r.id === "deepen" ? { ...r, updated_at: NOW - 30 * 36e5 } : r)) }, { part: "coverage" }) };
      const o = await open(browser, { view: "coverage", map: old, mutate: (t, f) => (f === "flows-status-coverage.js" ? t.replace('runToday ? "Feed calls, the key today" : "Feed calls, the key on the run\'s day"', '"Feed calls, the key today"') : t) });
      ok(!/the key on the run's day\s+31,200/.test(await inDialog(o.page, "kDeepDlg", "#stDeep")), "PLANTED WRONG BUILD, the run's key count labelled as today's, fails its reading");
      await o.page.close();
      const strip = await open(browser, { view: "latency", mutate: (t, f) => (f === "flows-lux-own.css" ? t.replace(".sw-plot { flex: 1; min-height: 0; }", ".sw-plot { flex: none; height: 88px; }") : t) });
      const r = await strip.page.evaluate(() => [document.querySelector("#stSession svg").getBoundingClientRect().height, document.getElementById("lSessionCard").clientHeight]);
      ok(!(r[0] >= 100 && r[0] >= 0.6 * r[1]), "PLANTED WRONG BUILD, the session's drawing kept at a strip, fails its height (" + r.join(" of ") + ")");
      await strip.page.close();
    }
    {
      const map = world();
      map["/api/flows/ops?part=coverage"] = { body: opsFor({ coverage: COVERAGE_ROWS.map((r) => (r.id === "deepen" ? { ...r, updated_at: NOW - 30 * 36e5 } : r)) }, { part: "coverage" }) };
      const { page } = await open(browser, { view: "coverage", map });
      const kd = await inDialog(page, "kDeepDlg", "#stDeep");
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
