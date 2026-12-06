import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { universeFixture } from "./lib/market-fixtures.mjs";
import { NEWS_NOTICE_RE, NEWS_RELEASE_WIRES } from "../shared/flows-news.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const ROOT = path.resolve(import.meta.dirname, "..");
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/render-preview.fixtures.json"), "utf8"));
const BELOW = "/assets/js/flows-overview-below.js";
const FIRST = "/assets/js/flows-overview.js";
const LIST_MAX = 8;
const MIN = 60000;
const VIEW = { width: 1440, height: 820 };

const CARD = FIX.overview["board?side=long"].rows.find((r) => r && r.dp === 1).t;
const SCREENED = "SYX201";
const OUTSIDE = "SYX909";
const UNIVERSE = universeFixture([[SCREENED, "Technology", 0.5, 0.5], ["SYX202", "Energy", 0.4, 0.5]]);

const now = Date.now();
const DESK = "Synthetic Desk";
const item = (i, over = {}) => ({
  headline: "Press release " + i, source: "PR NewsWire", createdAt: new Date(now - (i + 1) * 7 * MIN).toISOString(), createdAtMs: now - (i + 1) * 7 * MIN,
  major: false, sentiment: null, tickers: [], tags: [], ...over,
});
const payload = (rows, extra = {}) => ({
  ...FIX.overview.news, status: "ok", sessionDate: "2026-11-30", generatedAt: new Date(now - 30 * MIN).toISOString(), readAt: new Date(now - 30 * MIN).toISOString(),
  rows, requested: 100, returned: 100, kept: rows.length, cap: 60, capped: false, shed: 0, atVendorLimit: false, unusable: 0, undatedKept: 0, undatedSeen: 0,
  newest: rows[0].createdAt, oldest: rows[rows.length - 1].createdAt, ...extra,
});
const world = (specs) => specs.map((over, i) => item(i, over));

const WORLD_A = world([
  { tickers: [OUTSIDE] },
  { headline: "SHAREHOLDER ALERT: a reminder to holders", source: "Business Wire", major: true },
  { headline: "Desk names a carded name", source: DESK, tickers: [OUTSIDE, CARD] },
  { source: "GlobeNewswire", major: null },
  { headline: "Desk reports a class action filed against a retailer", source: "Precision Markets" },
  { headline: "Major release five", source: "ACCESS Newswire", major: true },
  { headline: "Desk names a screened name", source: null, tickers: [" " + SCREENED.toLowerCase() + " "] },
  { source: "Newsfile Corp." },
  { headline: "Desk eight", source: "The Newsfile Review" },
  { headline: "Release names a screened name", source: "EIN Presswire", tickers: [SCREENED] },
  { headline: "Desk major ten", source: DESK, major: true },
  { headline: "Release names a carded name", source: "PRWeb", tickers: [CARD] },
  { headline: "Desk twelve", source: "Synthetic Journal" },
  { headline: "Major release thirteen", source: "Cision", major: true },
]);
const TIER_A = [3, 4, 0, 3, 1, 2, 0, 3, 1, 2, 0, 2, 1, 2];
const TIER_A_NO_NAMES = [3, 4, 0, 3, 1, 2, 1, 3, 1, 3, 0, 2, 1, 2];
const TIER_A_NO_CARDS = [3, 4, 1, 3, 1, 2, 0, 3, 1, 2, 0, 3, 1, 2];

const WORLD_B = world([{}, {}, { headline: "Investor alert: a law firm reminds investors" }, { headline: "Desk three", source: DESK }, { headline: "Major release four", major: true }, {}]);
const TIER_B = [3, 3, 4, 1, 2, 3];
const WORLD_C = world(Array.from({ length: 14 }, (_, i) => (i === 0 ? { tickers: [OUTSIDE] } : i === 5 ? { major: null } : {})));
const TIER_C = WORLD_C.map(() => 3);
const WORLD_D = world(Array.from({ length: 14 }, (_, i) => (i < 12 ? { headline: "Desk major " + i, source: DESK, major: true } : {})));
const TIER_D = WORLD_D.map((_, i) => (i < 12 ? 0 : 3));
const WORLD_G = world(Array.from({ length: 14 }, (_, i) => (i === 0 ? { headline: "Lead plaintiff deadline: a law firm notice" } : {})));
const TIER_G = WORLD_G.map((_, i) => (i === 0 ? 4 : 3));
const WORLD_L = world([{ headline: "Desk names a screened name", source: DESK, tickers: [SCREENED] }, { headline: "Desk major one", source: DESK, major: true }, {}, {}]);

function expected(rows, tiers, max = LIST_MAX) {
  const best = Math.min(...tiers);
  const lead = rows[tiers.indexOf(best)].headline;
  const order = rows.map((_, i) => i).sort((a, b) => tiers[a] - tiers[b] || a - b).slice(0, max).sort((a, b) => a - b);
  return { list: order.map((i) => rows[i].headline), lead, sifted: order.some((i) => i >= max), rooms: order.some((i) => tiers[i] <= 1) };
}

const READ = () => {
  const b = document.querySelector("#ccNews .hm-news-open");
  const sub = document.getElementById("ccNewsSub");
  return b ? { head: b.querySelector(".hm-news-h").textContent, age: b.querySelector(".hm-news-a").textContent.trim(), all: b.querySelector(".hm-news-n").textContent.trim(), sub: sub ? sub.textContent.trim() : null } : null;
};
const LIST = () => ({
  lead: (document.querySelector("#fxPopB .ui-lead") || {}).textContent || "",
  note: (document.querySelector("#fxPopB .cc-nw-note") || {}).textContent || "",
  rows: [...document.querySelectorAll("#fxPopB .cc-nw-row")].map((li) => ({
    h: li.querySelector(".cc-nw-h").textContent, major: Boolean(li.querySelector(".cc-nw-major")), age: (li.querySelector(".cc-nw-age") || {}).textContent || "",
    linked: [...li.querySelectorAll(".cc-open")].map((a) => a.textContent.trim()), plain: [...li.querySelectorAll(".cc-nw-tk")].map((s) => s.textContent.trim()),
  })),
});

async function open(browser, news, { patch = null, universe = UNIVERSE, onRoute = null, overrides = {} } = {}) {
  return openHome(browser, { viewport: VIEW, universe, overrides: { news, ...overrides }, patch, onRoute });
}

const SETTLE = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60))));
async function settled(page) {
  await page.waitForFunction(() => {
    const got = performance.getEntriesByType("resource").map((e) => e.name);
    return ["/api/flows/universe", "/api/flows/news", "/api/flows/board?side=long", "/api/flows/board?side=short"].every((p) => got.some((n) => n.includes(p)));
  }, null, { timeout: 15000 });
  await page.evaluate(SETTLE);
}

async function read(browser, news, opts = {}) {
  const { context, page, errors } = await open(browser, news, opts);
  let tile = null, list = null, why = null;
  try {
    await page.waitForSelector("#ccNews .hm-news-open", { timeout: 20000 });
    await settled(page);
    tile = await page.evaluate(READ);
    await page.click("#ccNews .hm-news-open");
    await page.waitForSelector("#fxPopB .cc-nw-row", { timeout: 8000 });
    list = await page.evaluate(LIST);
  } catch (e) { why = "threw: " + String(e.message).split("\n")[0]; }
  await context.close();
  return { tile, list, errors, why };
}

const TIER_NOTE = /keeping newsroom rows ahead of press releases/;

function judge(got, rows, tiers, { keep = null } = {}) {
  const bad = [];
  if (got.why) return [got.why];
  const want = expected(rows, tiers);
  if (got.tile.head !== want.lead) bad.push(`the tile leads with ${JSON.stringify(got.tile.head)}, not ${JSON.stringify(want.lead)}`);
  if (got.tile.all !== "All " + want.list.length) bad.push(`the tile counts ${JSON.stringify(got.tile.all)}, not All ${want.list.length}`);
  const seen = got.list.rows.map((r) => r.h);
  if (seen.join("|") !== want.list.join("|")) bad.push(`the list reads ${seen.join(" | ")}, not ${want.list.join(" | ")}`);
  if (!seen.includes(got.tile.head)) bad.push("the tile's headline is not in the list behind it");
  const rooms = /Newsroom rows first/.test(got.list.lead), ranked = /Ranked by source/.test(got.list.lead);
  const wantRooms = want.sifted && want.rooms, wantRanked = want.sifted && !want.rooms;
  if (rooms !== wantRooms) bad.push(wantRooms ? `the list does not say it puts newsroom rows first (${got.list.lead})` : `the list claims newsroom rows first where that is not what happened (${got.list.lead})`);
  if (ranked !== wantRanked) bad.push(wantRanked ? `the list does not say it is ranked by source (${got.list.lead})` : `the list claims a ranking it did not apply (${got.list.lead})`);
  if (keep === "tier-first" && !TIER_NOTE.test(got.list.note)) bad.push("the note does not say what the nightly's cap kept first");
  if (keep === "tier-first" && /newest kept/.test(got.list.note)) bad.push("the note still says the cap kept the newest");
  if (keep === null && TIER_NOTE.test(got.list.note)) bad.push("the note claims a keep rule the payload does not state");
  return bad;
}

const A = payload(WORLD_A, { capped: true, shed: 78, keep: "tier-first", tiers: [3, 3, 4, 3, 1], duplicates: 3, majorRead: { returned: 9 }, sources: [["PR NewsWire", 1]] });
const C = payload(WORLD_C, { capped: true, shed: 40 });
const NO_BOARDS = { "board?side=long": { status: "pending", rows: [] }, "board?side=short": { status: "pending", rows: [] } };

async function suite(browser, patch = null) {
  const bad = [];
  const stop = () => Boolean(patch) && bad.length > 0;
  const a = await read(browser, A, { patch });
  bad.push(...judge(a, WORLD_A, TIER_A, { keep: "tier-first" }).map((m) => "A: " + m));
  if (!a.why) {
    const by = new Map(a.list.rows.map((r) => [r.h, r]));
    if (!(by.get("Desk major ten") && by.get("Desk major ten").major)) bad.push("A: a major row carries no mark in the list");
    if (!(by.get("Desk names a carded name") && by.get("Desk names a carded name").linked.includes(CARD))) bad.push("A: a carded name is not a link on its row");
    if (!(by.get("Desk names a carded name") && by.get("Desk names a carded name").plain.includes(OUTSIDE))) bad.push("A: a name outside the screen is not plain text on its row");
    const led = by.get(a.tile.head);
    if (!(led && led.age && led.age === a.tile.age)) bad.push(`A: the tile's age is ${a.tile.age}, not the age of the row it leads with (${led ? led.age : "no such row"})`);
    if (!patch && !/^2[12] min ago$/.test(a.tile.age)) bad.push(`A: the tile's age is ${a.tile.age}, not the 21 minutes of the row it leads with`);
  }
  if (stop()) return bad;
  const b = await read(browser, payload(WORLD_B), { patch });
  bad.push(...judge(b, WORLD_B, TIER_B).map((m) => "B: " + m));
  if (stop()) return bad;
  const c = await read(browser, C, { patch });
  bad.push(...judge(c, WORLD_C, TIER_C).map((m) => "C: " + m));
  if (!c.why && !/newest kept/.test(c.list.note)) bad.push("C: a payload with no keep rule does not say the newest were kept");
  if (stop()) return bad;
  const d = await read(browser, payload(WORLD_D), { patch });
  bad.push(...judge(d, WORLD_D, TIER_D).map((m) => "D: " + m));
  if (stop()) return bad;
  const g = await read(browser, payload(WORLD_G), { patch });
  bad.push(...judge(g, WORLD_G, TIER_G).map((m) => "G (releases only): " + m));
  if (stop()) return bad;
  const e = await read(browser, A, { patch, universe: { status: "pending" } });
  bad.push(...judge(e, WORLD_A, TIER_A_NO_NAMES, { keep: "tier-first" }).map((m) => "E (no universe): " + m));
  if (stop()) return bad;
  const f = await read(browser, A, { patch, overrides: NO_BOARDS });
  bad.push(...judge(f, WORLD_A, TIER_A_NO_CARDS, { keep: "tier-first" }).map((m) => "F (no boards): " + m));
  return bad;
}

async function late(browser, patch = null) {
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const { context, page } = await open(browser, payload(WORLD_L), { patch, onRoute: async (route, u) => { if (u.pathname === "/api/flows/universe") await gate; return false; } });
  const bad = [];
  try {
    await page.waitForSelector("#ccNews .hm-news-open", { timeout: 20000 });
    const before = await page.evaluate(READ);
    if (before.head !== "Desk major one") bad.push(`before the universe lands the tile leads with ${JSON.stringify(before.head)}, not the major newsroom row`);
    release();
    await page.waitForFunction(() => document.querySelector("#ccNews .hm-news-h").textContent === "Desk names a screened name", null, { timeout: 6000 }).catch(() => {});
    const after = await page.evaluate(READ);
    if (after.head !== "Desk names a screened name") bad.push(`once the universe lands the tile still leads with ${JSON.stringify(after.head)}`);
  } catch (e) { bad.push("threw: " + String(e.message).split("\n")[0]); }
  release();
  await context.close();
  return bad;
}

const browser = await launch();
try {
  eq(await suite(browser), [], "THE TILE LEADS WITH THE NEWEST ROW OF THE BEST TIER, AND THE LIST BEHIND IT HOLDS NEWSROOM ROWS AHEAD OF RELEASES AND A LAW-FIRM NOTICE LAST, IN STORED ORDER");
  eq(await late(browser), [], "a universe that lands after the headlines repaints the tile with the names it brings");
  {
    const { errors } = await read(browser, A);
    eq(errors, [], "no page error");
    const want = expected(WORLD_A, TIER_A);
    eq(want.list, ["Desk names a carded name", "Desk reports a class action filed against a retailer", "Major release five", "Desk names a screened name", "Desk eight", "Release names a screened name", "Desk major ten", "Desk twelve"],
      "the fixture's own expectation: six newsroom rows of fourteen and the two newest releases that are major or name a screened name, in stored order");
    eq(want.lead, "Desk names a carded name", "its lead is the newest newsroom row that is major or names a screened or carded name, which is not the newest row");
    eq([want.sifted, want.rooms], [true, true], "and the list is not the newest eight");
    eq(expected(WORLD_A, TIER_A_NO_NAMES).list.includes("Release names a carded name") && !expected(WORLD_A, TIER_A_NO_NAMES).list.includes("Release names a screened name"), true,
      "without the universe the screened release gives its place to the carded one");
    eq(expected(WORLD_A, TIER_A_NO_CARDS).lead, "Desk names a screened name", "and without the boards the lead is the screened newsroom row");
    eq(expected(WORLD_G, TIER_G).list[0], "Press release 1", "with releases alone the notice is skipped and the list is the eight newest of the rest");
  }

  const SRC = { [BELOW]: fs.readFileSync(path.join(ROOT, BELOW), "utf8"), [FIRST]: fs.readFileSync(path.join(ROOT, FIRST), "utf8") };
  {
    const wires = SRC[BELOW].match(/\n  const NEWS_WIRES = (\[[^\]]*\]);\n/);
    ok(wires !== null, "the chunk names its release wires in one array");
    eq(JSON.parse(wires[1]), [...NEWS_RELEASE_WIRES], "THE PAGE'S RELEASE WIRES ARE THE LEAF'S: the list the nightly keeps by and the list Home picks by cannot drift");
    const notice = SRC[BELOW].match(/\n  const NEWS_NOTICE = (\/.*\/[a-z]*);\n/);
    ok(notice !== null, "the chunk names its notice pattern once");
    eq(notice[1], String(NEWS_NOTICE_RE), "and its law-firm notice pattern is the leaf's, flags included");
  }
  const ABOUT = "const about = row.major === true || arr(row.tickers).some(known);";
  const ROOM = "    if (!NEWS_WIRES.includes(source)) return about ? 0 : 1;\n";
  const NOTICE = "    if (typeof row.headline === \"string\" && NEWS_NOTICE.test(row.headline)) return 4;\n";
  const KEY = "row.source.toLowerCase().replace(/[^a-z0-9]+/g, \"\")";
  const ORDER = "sort((x, y) => tiers[x] - tiers[y] || x - y)";
  const KNOWN = "(cards.has(t) || Boolean(names && names.has(t)))";
  const KEEP = '(payload.keep === "tier-first" ? ", keeping newsroom rows ahead of press releases" : ", newest kept")';
  const LABEL = 'coverage.push(pick.rooms ? "Newsroom rows first" : "Ranked by source");';
  const PLANTS = [
    ["the tile leads with the newest row whatever it is", BELOW, "const lead = rows[tiers.indexOf(Math.min(...tiers))] || {};", "const lead = rows[0] || {};"],
    ["the list is the newest eight", BELOW, "." + ORDER + ".slice(0, max)", ".slice(0, max)"],
    ["the list is left in tier order", BELOW, ".slice(0, max).sort((x, y) => x - y);", ".slice(0, max);"],
    ["the worst tier is listed first", BELOW, ORDER, "sort((x, y) => tiers[y] - tiers[x] || x - y)"],
    ["within a tier the oldest are listed", BELOW, ORDER, "sort((x, y) => tiers[x] - tiers[y] || y - x)"],
    ["a screened name does not count", BELOW, KNOWN, "cards.has(t)"],
    ["a carded name does not count", BELOW, KNOWN, "Boolean(names && names.has(t))"],
    ["a major row does not count", BELOW, ABOUT, "const about = arr(row.tickers).some(known);"],
    ["a flag the feed never sent counts as major", BELOW, ABOUT, "const about = row.major !== false || arr(row.tickers).some(known);"],
    ["any ticker counts, screened or not", BELOW, ABOUT, "const about = row.major === true || arr(row.tickers).length > 0;"],
    ["a ticker is matched as it was sent", BELOW, 'const known = (raw) => { const t = typeof raw === "string" ? raw.trim().toUpperCase() : "";', 'const known = (raw) => { const t = typeof raw === "string" ? raw : "";'],
    ["a release ranks with the newsrooms", BELOW, ROOM, "    if (row) return about ? 0 : 1;\n"],
    ["a major newsroom row ranks with the plain ones", BELOW, ROOM, "    if (!NEWS_WIRES.includes(source)) return 1;\n"],
    ["a law-firm notice ranks as a release", BELOW, NOTICE, ""],
    ["the notice words demote a newsroom row too", BELOW, ROOM + NOTICE, NOTICE + ROOM],
    ["a major release ranks with the plain ones", BELOW, "    return about ? 2 : 3;\n  }\n\n  function newsPick", "    return 3;\n  }\n\n  function newsPick"],
    ["a source is compared with its spaces", BELOW, KEY, "row.source.toLowerCase()"],
    ["a source is compared in its own case", BELOW, KEY, "row.source.replace(/[^a-zA-Z0-9]+/g, \"\")"],
    ["a wire is matched by part of a name", BELOW, "if (!NEWS_WIRES.includes(source)) return", "if (!NEWS_WIRES.some((w) => source.includes(w))) return"],
    ["the ranking is claimed whenever the list is cut", BELOW, "sifted: order.some((i) => i >= max), rooms:", "sifted: true, rooms:"],
    ["the ranking is never stated", BELOW, "    if (pick.sifted) " + LABEL + "\n", ""],
    ["newsroom rows are claimed where the list holds none", BELOW, LABEL, 'coverage.push("Newsroom rows first");'],
    ["the tile counts every stored row", BELOW, "const shown = pick.list.length;", "const shown = rows.length;"],
    ["the note says the newest were kept under the tier rule", BELOW, KEEP, '", newest kept"'],
    ["the note claims the tier rule for every payload", BELOW, KEEP, '", keeping newsroom rows ahead of press releases"'],
    ["the universe's names never reach the painter", FIRST, "index(R).cards, Date.now(), FOCUS.names));", "index(R).cards, Date.now(), null));"],
    ["the names are read from a universe that did not answer", FIRST, "FOCUS.names = new Set(ok ? u.t : []);", "FOCUS.names = new Set([\"" + SCREENED + "\"]);"],
  ];
  let planted = 0;
  for (const [title, file, from, to] of PLANTS) {
    ok(SRC[file].split(from).length === 2, `the planted build "${title}" anchors once on the served module`);
    const found = (await suite(browser, { [file]: [[from, to]] }))[0] || null;
    ok(found !== null, `THE PLANTED WRONG BUILD "${title}" FAILS: ${found || "NOT CAUGHT"}`);
    if (process.env.NEWS_SHOW === "1") console.log(`  ${title}: ${found}`);
    planted++;
  }
  {
    const from = "    if (R.news) paintNewsLater();\n";
    ok(SRC[FIRST].split(from).length === 2, "the planted build \"no repaint when the universe lands\" anchors once on the served module");
    const found = (await late(browser, { [FIRST]: [[from, ""]] }))[0] || null;
    ok(found !== null, `THE PLANTED WRONG BUILD "no repaint when the universe lands" FAILS: ${found || "NOT CAUGHT"}`);
    if (process.env.NEWS_SHOW === "1") console.log(`  no repaint when the universe lands: ${found}`);
    planted++;
  }
  console.log(`flows-home-news-render: ${checks} checks, ${planted} planted wrong builds each failed`);
} finally {
  await browser.close();
}
