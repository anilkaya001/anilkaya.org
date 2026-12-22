import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import * as LEAF from "../shared/flows-fall-repeat.js";
import * as STORE from "../server/fall-day.js";
import { flowsFallRows, FALL_REPEAT_ROW_CEILING, FALL_REPEAT_TTL_S } from "../server/routes/flows-fall.js";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { cacheFake } from "./dossier-harness.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import { openWaterfall, NAMES, DAY, ROOT } from "./lib/waterfall-world.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const K = (t, r) => ({ t, r });
const DAYS = [
  { session: "2026-12-05", cut: 2, clusters: [K("SYX101", "p"), K("SYX303", "c")] },
  { session: "2026-12-08", cut: 0, clusters: [K("SYX101", "c"), K("SYX202", "p"), K("SYX101", "c")] },
  { session: "2026-12-03", cut: 0, clusters: [] },
  { session: "2026-12-04", cut: 0, clusters: [K("SYX101", "c"), K("bad", "c"), K("SYX404", "x"), null] },
  { session: "2026-02-30", cut: 0, clusters: [K("SYX505", "c")] },
  null,
];
const WHOLE = DAYS.map((d) => (d ? { ...d, cut: 0 } : d));
const run = (n, t, r) => Array.from({ length: n }, (_, i) => ({ session: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), cut: 0, clusters: [K(t, r)] }));

function leafFaults(M) {
  const faults = [];
  const same = (a, b, what) => { try { assert.deepEqual(a, b); } catch { faults.push(what + ": " + JSON.stringify(a) + " where " + JSON.stringify(b)); } };
  const index = M.repeatIndex(DAYS);
  same(index.sessions, ["2026-12-08", "2026-12-05", "2026-12-04", "2026-12-03"], "the kept sessions newest first, an impossible day left out");
  same(index.cut, [0, 1, 0, 0], "a session that kept only its top clusters is marked cut");
  same(index.names, { SYX101: [[0, 1], [1, 2], [2, 1]], SYX202: [[0, 2]], SYX303: [[1, 1]] }, "each name's sessions with its sides, bad rows left out");
  same(M.repeatIndex(run(25, "SYX101", "c")).sessions.length, 20, "at most twenty sessions are read");
  same(M.repeatIndex(run(25, "SYX101", "c")).sessions[0], "2026-10-25", "the newest sessions are the ones kept");
  same(M.readRepeat(JSON.parse(JSON.stringify(index))), index, "the index reads back as written");
  for (const [what, bad] of [
    ["another version", { ...index, v: 2 }],
    ["sessions out of order", { ...index, sessions: [...index.sessions].reverse() }],
    ["a cut flag per session", { ...index, cut: [0, 1] }],
    ["an entry past the sessions", { ...index, names: { SYX101: [[9, 1]] } }],
    ["an entry with no side", { ...index, names: { SYX101: [[0, 4]] } }],
    ["a name that is not a ticker", { ...index, names: { syx101: [[0, 1]] } }],
    ["entries out of order", { ...index, names: { SYX101: [[2, 1], [0, 1]] } }],
  ]) same(M.readRepeat(bad), null, "an index with " + what + " is refused");
  same(M.repeatOf(index, "SYX101", "c", "2026-12-09"), { n: 2, of: 4, days: ["2026-12-08", "2026-12-04"], other: 1, cut: 1 }, "calls strong twice, puts once, one cut session, before Dec 9");
  same(M.repeatOf(index, "SYX101", "c", "2026-12-08"), { n: 1, of: 3, days: ["2026-12-04"], other: 1, cut: 1 }, "only sessions before the cluster's own are counted");
  same(M.repeatOf(index, "SYX303", "c", "2026-12-04"), { n: 0, of: 1, days: [], other: 0, cut: 0 }, "one kept session before Dec 4");
  same(M.repeatOf(index, "SYX101", "c", "2026-12-03"), null, "no kept session before the first one");
  same(M.repeatOf(index, "SYX999", "p", "2026-12-09"), { n: 0, of: 4, days: [], other: 0, cut: 1 }, "a name never kept");
  same([M.repeatOf(index, "SYX101", "x", "2026-12-09"), M.repeatOf(index, "SYX101", "c", "2026-13-01"), M.repeatOf(null, "SYX101", "c", "2026-12-09")], [null, null, null], "a bad side, day or index answers nothing");
  const said = (ix, t, r, s) => M.repeatSaid(M.repeatOf(ix, t, r, s), t, r);
  same(said(index, "SYX101", "c", "2026-12-09"), "SYX101 calls were also strong in at least 2 of the 4 kept sessions before this one: Dec 8, Dec 4.", "a cut session makes the count a floor");
  same(said(index, "SYX999", "p", "2026-12-09"), null, "a cut session forbids saying a name was not strong");
  same(said(index, "SYX303", "c", "2026-12-04"), "SYX303 calls were not strong in the kept session before this one.", "one session before, none strong");
  const whole = M.repeatIndex(WHOLE);
  same(said(whole, "SYX101", "p", "2026-12-09"), "SYX101 puts were also strong in 1 of the 4 kept sessions before this one: Dec 5.", "a whole archive gives the count itself");
  same(said(whole, "SYX303", "p", "2026-12-09"), "SYX303 puts were not strong in the 4 kept sessions before this one; its calls were, in 1 of them.", "the other side is named when it was strong");
  const one = M.repeatIndex([{ session: "2026-12-08", cut: 0, clusters: [K("SYX202", "p")] }]);
  same(said(one, "SYX202", "p", "2026-12-09"), "SYX202 puts were also strong in the kept session before this one, Dec 8.", "one kept session, strong");
  same(said(one, "SYX202", "c", "2026-12-09"), "SYX202 calls were not strong in the kept session before this one; its puts were.", "one kept session, the other side strong");
  same(said(M.repeatIndex(run(7, "SYX101", "c")), "SYX101", "c", "2026-12-09"), "SYX101 calls were also strong in 7 of the 7 kept sessions before this one: Oct 7, Oct 6, Oct 5, Oct 4, Oct 3 and 2 more.", "at most five dates are named");
  same([M.repeatChip({ n: 2, of: 4, cut: 1 }), M.repeatChip({ n: 1, of: 4, cut: 0 }), M.repeatChip({ n: 0, of: 4, cut: 0 }), M.repeatChip(null)], ["Again ≥2/4", "Again 1/4", null, null], "the chip names the count of the kept sessions, a floor when one was cut");
  return faults;
}

deep(leafFaults(LEAF), [], "THE REPEAT INDEX: the kept sessions newest first, each name's sides by session, and the sentence a strong cluster carries about the sessions kept before its own");
const LEAF_PLANTS = [
  ["the session itself counted", [["if (s < session) before.push(i);", "if (s <= session) before.push(i);"]]],
  ["the other side counted as this one", [["    if (b & bit) days.push(index.sessions[i]);", "    if (b) days.push(index.sessions[i]);"]]],
  ["a negative claim over a cut session", [["    if (rep.cut > 0) return null;\n", ""]]],
  ["the floor dropped for a cut session", [["(rep.cut > 0 ? \"at least \" : \"\")", "\"\""]]],
  ["sessions not capped", [[".sort().reverse().slice(0, FALL_REPEAT.sessions)", ".sort().reverse()"]]],
  ["oldest session first", [[".sort().reverse().slice(0, FALL_REPEAT.sessions)", ".sort().slice(0, FALL_REPEAT.sessions)"]]],
  ["a cut session read as whole", [["    if (Number.isSafeInteger(d.cut) && d.cut > 0) cut[i] = 1;\n", ""]]],
];
for (const [name, edits] of LEAF_PLANTS) ok(leafFaults(await loadMutated("shared/flows-fall-repeat.js", edits)).length > 0, "planted wrong build fails: " + name);

const doc = (d, o = {}) => JSON.stringify({ v: 1, session: d.session, rule: "fall-v1", whole: true, writtenAt: d.session + "T21:30:00.000Z", funnel: {}, levels: {}, n: d.clusters.length, cut: d.cut,
  clusters: d.clusters.filter(Boolean).map((c, i) => ({ id: c.t + "|" + c.r + "|2026-12-31|" + i, t: c.t, r: c.r, e: "2026-12-31", s: 90, ss: 1, pc: 100, n: 1 })), ...o });
{
  const f = fakeD1();
  const put = (session, payload) => f.db.prepare("INSERT INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)").run(session, 1, 0, payload);
  for (const d of DAYS.filter((x) => x && x.session !== "2026-02-30")) put(d.session, doc(d));
  put("2026-12-02", "{broken");
  put("2026-12-01", doc({ session: "2026-11-28", cut: 0, clusters: [K("SYX606", "c")] }));
  for (const d of run(20, "SYX707", "p")) put(d.session, doc(d));
  const env = { DB: f.D1, FLOWS_FALL: "owner" };
  const before = f.trips.length;
  const index = await STORE.readFallRepeat(env);
  const inserted = [...DAYS.filter((x) => x && x.session !== "2026-02-30").map((d) => ({ session: d.session, day: d })), { session: "2026-12-02", day: null }, { session: "2026-12-01", day: null },
    ...run(20, "SYX707", "p").map((d) => ({ session: d.session, day: d }))];
  const top = inserted.sort((a, b) => (a.session < b.session ? 1 : -1)).slice(0, 20).filter((x) => x.day).map((x) => x.day);
  deep(index, LEAF.repeatIndex(top), "THE READ: the newest twenty kept rows, a payload that does not parse or names another session left out");
  eq(index.sessions.length, 18, "eighteen of the twenty rows read are kept sessions");
  eq(f.trips.length - before, 1, "in one trip");
  const plan = f.db.prepare("EXPLAIN QUERY PLAN " + STORE.FALL_DAY_SQL.repeat).all(LEAF.FALL_REPEAT.sessions).map((p) => p.detail);
  ok(plan.length === 1 && plan[0] === "SCAN flows_fall_day" && /ORDER BY session DESC LIMIT \?$/.test(STORE.FALL_DAY_SQL.repeat),
    "the table is kept in session order, so the read walks it from the newest row with no sort and stops at its limit (" + plan.join("; ") + ")");
  eq(f.db.prepare(STORE.FALL_DAY_SQL.repeat).all(LEAF.FALL_REPEAT.sessions).length, FALL_REPEAT_ROW_CEILING, "and returns exactly the route's ceiling of rows from a table of " + inserted.length);
  eq(FALL_REPEAT_ROW_CEILING, LEAF.FALL_REPEAT.sessions, "the ceiling is the twenty sessions the index reads");

  const cache = cacheFake();
  const rows = flowsFallRows({ ensureFlowsTables: async () => {}, readDays: async () => [], readDay: async () => null, readRecord: async () => null, readRepeat: STORE.readFallRepeat, isOwner: (e, u) => u === "owner" });
  const row = rows.find((r) => r.id === "flows.fall-repeat");
  ok(row && row.path === "/api/flows/fall-repeat" && row.auth === "flows" && row.methods.join() === "GET", "THE ROUTE: a GET behind the Flows session");
  let refused = null;
  try { await row.handler({ env, session: { username: "member" }, url: new URL("https://x.test/api/flows/fall-repeat"), ctx: null }); } catch (e) { refused = e; }
  eq(refused && refused.code, "fall_off", "a member who is not an owner is refused while the Waterfall is the owner's");
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const t0 = f.trips.length;
  const miss = await row.handler({ env, session: { username: "owner" }, url: new URL("https://x.test/api/flows/fall-repeat"), ctx });
  await Promise.all(waits);
  eq(miss.headers.get("X-Repeat-Cache"), "miss", "the first read builds the index");
  deep(await miss.json(), index, "and answers it");
  const hit = await row.handler({ env, session: { username: "owner" }, url: new URL("https://x.test/api/flows/fall-repeat"), ctx });
  eq(hit.headers.get("X-Repeat-Cache"), "hit", "the next read is the cached copy");
  deep(await hit.json(), index, "with the same index");
  eq(f.trips.length - t0, 1, "and no second trip to the store");
  ok(FALL_REPEAT_TTL_S >= 300 && FALL_REPEAT_TTL_S <= 3600, "kept between five minutes and an hour");
  cache.restore();
  f.fail(/flows_fall_day/);
  let gone = null;
  try { await row.handler({ env, session: { username: "owner" }, url: new URL("https://x.test/api/flows/fall-repeat"), ctx: null }); } catch (e) { gone = e; }
  eq(gone && gone.code, "store_unreadable", "a store that cannot be read is said so");
}

const PAGE = fs.readFileSync(path.join(ROOT, "assets/js/flows-waterfall.js"), "utf8");
const INDEX = (() => {
  const sessions = ["2026-09-30", "2026-09-29", "2026-09-26", "2026-09-25"];
  const pattern = [[[1, 1], [3, 1]], [[0, 1], [1, 2]], [], [[1, 3], [2, 3], [3, 3]], [[2, 2]]];
  const names = {};
  NAMES.forEach((t, i) => { const p = pattern[i % pattern.length]; if (p.length) names[t] = p; });
  return { v: 1, sessions, cut: [0, 0, 1, 0], names };
})();

async function pageFaults(browser, source) {
  const faults = [];
  const w = await openWaterfall(browser, { viewport: { width: 2560, height: 1440 }, served: { "/api/flows/fall-repeat": JSON.stringify(INDEX), ...(source ? { "/assets/js/flows-waterfall.js": source } : {}) } });
  const { page } = w;
  const tab = page.locator("#wfView button", { hasText: "Clusters" });
  if (await tab.count()) await tab.first().click();
  await page.waitForFunction(() => document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length > 0, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  const rows = await page.$$eval("#wfClusters .lx-tb .lx-tr", (bs) => bs.map((b) => {
    const chip = b.querySelector(".wf-sw.is-again");
    return { t: b.querySelector(".lx-tk").textContent, r: /Call/.test(b.textContent) ? "c" : "p", chip: chip ? chip.textContent : null, title: chip ? chip.title : null };
  }));
  let chips = 0, plain = 0;
  for (const r of rows) {
    const rep = LEAF.repeatOf(INDEX, r.t, r.r, DAY);
    const want = LEAF.repeatChip(rep);
    if (r.chip !== want) faults.push(r.t + " " + r.r + " chip " + JSON.stringify(r.chip) + " where " + JSON.stringify(want));
    if (want && r.title !== LEAF.repeatSaid(rep, r.t, r.r)) faults.push(r.t + " title " + JSON.stringify(r.title));
    if (want) chips++; else plain++;
  }
  if (!chips || !plain) faults.push("the clusters shown do not cover both a chip and none (" + chips + ", " + plain + ")");
  const pick = (f) => rows.findIndex((r) => f(LEAF.repeatOf(INDEX, r.t, r.r, DAY)));
  for (const [what, at] of [["a repeat", pick((rep) => rep && rep.n > 0)], ["no repeat over a cut session", pick((rep) => rep && rep.n === 0 && rep.cut > 0)]]) {
    if (at < 0) { faults.push("no cluster with " + what + " to open"); continue; }
    const r = rows[at];
    await page.locator("#wfClusters .lx-tb .lx-tr .lx-go").nth(at).click();
    await page.waitForTimeout(250);
    const lines = await page.$$eval("#wfDetail .wf-notes p", (ps) => ps.map((p) => p.textContent));
    const want = LEAF.repeatSaid(LEAF.repeatOf(INDEX, r.t, r.r, DAY), r.t, r.r);
    const said = lines.filter((l) => l.startsWith(r.t + (r.r === "c" ? " calls were" : " puts were")));
    if (JSON.stringify(said) !== JSON.stringify(want ? [want] : [])) faults.push(what + ": the detail says " + JSON.stringify(said) + " where " + JSON.stringify(want));
  }
  await w.ctx.close();
  return faults;
}

const browser = await chromium.launch();
try {
  deep(await pageFaults(browser, null), [], "THE PAGE: each cluster's Again chip and its title, and the detail's line, equal the leaf on the same index; a session kept after the cluster's own is not counted, and a cut session leaves no claim that a name was not strong");
  const PAGE_PLANTS = [
    ["the page counts the session itself", [["index.sessions.forEach((s, i) => { if (s < session) before.push(i); });", "index.sessions.forEach((s, i) => { if (s <= session) before.push(i); });"]]],
    ["the page counts the other side", [["      if (b & bit) days.push(index.sessions[i]);", "      if (b) days.push(index.sessions[i]);"]]],
    ["the page claims a negative over a cut session", [["      if (rep.cut > 0) return null;\n", ""]]],
    ["the page drops the floor", [["(rep.cut > 0 ? \"at least \" : \"\")", "\"\""]]],
    ["the chip left off the row", [["peersChip(c), againChip(c)].filter(Boolean)", "peersChip(c)].filter(Boolean)"]]],
    ["the detail line left out", [["    if (again) past.append(el(\"p\", \"\", again));\n", ""]]],
  ];
  for (const [name, edits] of PAGE_PLANTS) {
    let src = PAGE;
    for (const [a, b] of edits) {
      if (src.split(a).length !== 2) throw new Error("planted build did not apply: " + name);
      src = src.replace(a, b);
    }
    ok((await pageFaults(browser, src)).length > 0, "planted wrong build fails: " + name);
  }
} finally {
  await browser.close();
}

console.log(`✓ flows-fall-repeat: ${checks} checks — a strong cluster against the sessions kept before its own: the index of the newest twenty kept sessions, each name's sides by session, one trip of at most twenty rows kept fifteen minutes, owner only; the sentence and the Again chip count only earlier sessions and the same side, a cut session makes the count a floor and forbids saying a name was not strong; the page's copy equals the leaf; ${LEAF_PLANTS.length} planted builds of the leaf and 6 of the page each fail`);
