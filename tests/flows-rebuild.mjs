import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { buildRelations, RELATIONS } from "../shared/flows-relations.js";
import { buildSplit, splitOf } from "../shared/flows-attrib.js";
import { SPLIT_FUNDS, cardBars, cardIndustry, universeNames } from "../scripts/flows-legs/relations.mjs";
import { REBUILD_PRODUCTS, REBUILD_WIDTH, rebuild, rebuildRelations } from "../scripts/flows-rebuild.mjs";
import { makeWorld, SESSION } from "./lib/relations-world.mjs";
import { loadMutated, ROOT } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { checks++; assert.ok(c, m); };
const eq = (a, b, m) => { checks++; assert.deepEqual(a, b, m); };

const SCRIPT = "scripts/flows-rebuild.mjs";
const NOW = "2026-11-28T09:00:00.000Z";
const text = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const candles = (bars) => bars.map((b) => [b.d, b.c, b.c, b.c, b.c, 1000000]);
const cardOf = (t, bars, session = SESSION, breaks = []) => ({ ticker: t, sessionDate: session, panels: { context: { status: "ok", candles: candles(bars), breaks: breaks.map((date) => ({ date })) } } });

function storeOf(world, { session = SESSION, metaSession = SESSION } = {}) {
  const rows = new Map();
  const names = world.input.names;
  const sectors = [...new Set(names.map((n) => n.sector).filter(Boolean))];
  rows.set("universe", { v: 1, sessionDate: session, status: "ok", n: names.length, t: names.map((n) => n.t), sectors, sec: names.map((n) => (n.sector ? sectors.indexOf(n.sector) : -1)) });
  rows.set("meta", { sessionDate: metaSession, generatedAt: "2026-11-28T02:00:00Z" });
  rows.set("card:" + world.input.market.t, cardOf(world.input.market.t, world.input.market.bars, session));
  for (const n of names) rows.set("card:" + n.t, cardOf(n.t, n.bars, session, n.breaks));
  return rows;
}

function harness(rows, { fail = new Set(), slow = 0 } = {}) {
  const seen = [], wrote = [];
  let inFlight = 0, peak = 0;
  const read = async (key) => {
    seen.push(key);
    inFlight++;
    peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, slow));
    inFlight--;
    if (fail.has(key)) return { payload: null, failed: true, status: 503 };
    return rows.has(key) ? { payload: JSON.parse(JSON.stringify(rows.get(key))), status: 200 } : { payload: null, absent: true, status: 200 };
  };
  const write = async (key, payload) => { wrote.push([key, JSON.parse(JSON.stringify(payload))]); };
  return { read, write, seen, wrote, peak: () => peak, deps: { read, write, now: () => NOW } };
}

const WORLD = makeWorld({ seed: 4107, groups: [{ size: 6, load: 0.72 }, { size: 5, load: 0.64 }], singles: 34 });
const expected = (world, { drop = [], session = SESSION } = {}) => {
  const names = world.input.names.filter((n) => !drop.includes(n.t));
  const out = buildRelations({ sessionDate: session, generatedAt: NOW, market: world.input.market, universe: world.input.names.length + 1, names: world.input.names.map((n) => (drop.includes(n.t) ? { ...n, bars: [], breaks: [] } : n)) });
  return { out, names };
};
const strip = (payload) => { const { split, ...rest } = payload, { reads, ...basis } = payload.basis; return { ...rest, basis }; };
const FUNDS = SPLIT_FUNDS.map((f) => f.t);

const realFetch = globalThis.fetch;
let fetched = 0;
globalThis.fetch = async () => { fetched++; throw new Error("the rebuild must not open a connection in this test"); };

{
  const rows = storeOf(WORLD);
  const h = harness(rows, { slow: 1 });
  const got = await rebuildRelations(h.deps);
  eq(got.state, "published", "a readable store rebuilds and publishes");
  eq(h.wrote.map((w) => w[0]), ["relations"], "exactly one key is written, relations");
  const want = expected(WORLD).out;
  eq(want.status, "ok", "the world is one the leaf relates");
  ok(want.groups.length >= 2 && want.basis.held > 0, `the world carries structure to find (${want.groups.length} groups, ${want.basis.held} pairs held)`);
  eq(strip(h.wrote[0][1]), want, "THE PAYLOAD IS THE LEAF'S OWN on the bars the stored cards carry, field for field");
  eq(h.wrote[0][1].basis.reads, { inHand: WORLD.input.names.length + 1, read: 0, failed: 0, left: 0 }, "every name's bars were in hand and none was read from the feed");
  eq(h.wrote[0][1].generatedAt, NOW, "the payload is stamped by the injected clock");
  eq(h.wrote[0][1].sessionDate, SESSION, "and dated by the stored universe's session");
  const wantKeys = ["universe", "meta", "relations", "card:" + RELATIONS.MARKET, ...WORLD.input.names.map((n) => "card:" + n.t)];
  eq([...h.seen].sort(), [...wantKeys, ...FUNDS.map((t) => "card:" + t)].sort(), "THE READS ARE the universe, the run record, the last relations row and one card a name, the market fund's and the metals and index funds' among them, each once");
  eq(h.seen.slice(0, 3), ["universe", "meta", "relations"], "the universe, the run record and the last row are read before any card");
  ok(h.peak() <= REBUILD_WIDTH && h.peak() > 1, `at most ${REBUILD_WIDTH} reads are in flight at once (${h.peak()})`);
  eq(got.cards, { session: wantKeys.length - 3, older: 0, absent: 0, failed: 0 }, "the card tally counts every name's card as the session's, and no fund's");
  eq(h.wrote[0][1].split, buildSplit({ payload: want, market: WORLD.input.market, names: WORLD.input.names }), "the split is the attribution leaf's own on the same bars");
  ok(h.wrote[0][1].split.by.filter((v) => v === 1).length === want.groups.filter((g) => g.m.length > 3).reduce((a, g) => a + g.m.length, 0) && h.wrote[0][1].split.more.t.length === 0, "every grouped name is split against its group, and with no fund's card there is no fund in it");
  ok(/cards: \d+ of the session, 0 older, 0 without bars$/.test(got.line) && /pair\(s\) held of/.test(got.line), `the line says what was related and from which cards: ${got.line.trim()}`);
  eq(fetched, 0, "no connection is opened: the feed is never read");
}

{
  const rows = storeOf(WORLD), first = harness(rows), member = WORLD.input.names[0].t;
  await rebuildRelations(first.deps);
  const last = first.wrote[0][1], line = last.t.map((t) => (t.startsWith("SYG0") ? 0 : -1));
  rows.set("relations", { ...last, split: { ...last.split, inds: ["Semiconductors"], ind: line } });
  for (const [k, f] of SPLIT_FUNDS.entries()) rows.set("card:" + f.t, cardOf(f.t, WORLD.input.names[k].bars.map((b, i) => ({ d: b.d, c: b.c * (1 + 0.004 * ((i * (k + 3)) % 7)) }))));
  const h = harness(rows);
  await rebuildRelations(h.deps);
  const got = h.wrote[0][1], view = splitOf(got, member);
  ok(got.split.inds.join() === "Semiconductors" && view.by === "group" && view.label === "Semiconductors", "A NAME KEEPS ITS LINE OF BUSINESS: a rebuild reads no companion record, so it takes the lines the last row holds");
  eq(got.split.more.t, FUNDS, "the metals and index funds are fitted from their own cards");
  ok(!got.t.some((t) => FUNDS.includes(t)) && got.basis.names === last.basis.names, "and enter no pair and no group");
  eq(strip(got), strip(last), "so nothing else in the payload moves");
  const broken = harness(rows, { fail: new Set(["relations", "card:GLD"]) });
  eq((await rebuildRelations(broken.deps)).state, "published", "a last row or a fund's card that cannot be read does not stop the rebuild");
  ok(broken.wrote[0][1].split.inds.length === 0 && !broken.wrote[0][1].split.more.t.includes("GLD") && broken.wrote[0][1].split.more.t.length === FUNDS.length - 1, "it is written without the lines and without that fund");
}

{
  const rows = storeOf(WORLD, { metaSession: "2026-11-26" });
  const h = harness(rows);
  await assert.rejects(rebuildRelations(h.deps), /universe is for 2026-11-27 and the run record for 2026-11-26: a nightly is in progress or did not finish/, "a universe newer than the run record refuses"); checks++;
  eq(h.wrote, [], "and writes nothing");
  eq(h.seen, ["universe", "meta"], "and reads nothing else");
}

for (const [name, mutate, re] of [
  ["an absent universe", (rows) => rows.delete("universe"), /stored universe could not be read/],
  ["a universe with no names", (rows) => { rows.get("universe").t = []; }, /stored universe could not be read/],
  ["a universe with no session", (rows) => { delete rows.get("universe").sessionDate; }, /stored universe could not be read/],
  ["an absent run record", (rows) => rows.delete("meta"), /run record for no session/],
]) {
  const rows = storeOf(WORLD);
  mutate(rows);
  const h = harness(rows);
  await assert.rejects(rebuildRelations(h.deps), re, `${name} refuses`); checks++;
  eq(h.wrote, [], `${name}: nothing is written`);
}

{
  const rows = storeOf(WORLD);
  const lost = "card:" + WORLD.input.names[3].t;
  const h = harness(rows, { fail: new Set([lost]) });
  await assert.rejects(rebuildRelations(h.deps), /1 of \d+ card read\(s\) failed, so nothing is rebuilt/, "a card read that failed refuses the rebuild"); checks++;
  eq(h.wrote, [], "and the stored row stands");
}

{
  const rows = storeOf(WORLD);
  const gone = WORLD.input.names[5].t, bare = WORLD.input.names[9].t;
  rows.delete("card:" + gone);
  rows.get("card:" + bare).panels.context.candles = [];
  const h = harness(rows);
  const got = await rebuildRelations(h.deps);
  eq(got.cards.absent, 2, "a name with no card and a card with no bars are both counted as without bars");
  eq(strip(h.wrote[0][1]), expected(WORLD, { drop: [gone, bare] }).out, "and the payload is the leaf's with those two names carrying no bars");
  eq(h.wrote[0][1].basis.reads.left, 2, "which the payload's own basis counts as left");
  ok(!h.wrote[0][1].t.includes(gone) && !h.wrote[0][1].t.includes(bare), "neither name is related");
}

{
  const rows = storeOf(WORLD);
  const late = WORLD.input.names[1];
  rows.set("card:" + late.t, cardOf(late.t, late.bars.slice(0, -1), "2026-11-26"));
  const h = harness(rows);
  const got = await rebuildRelations(h.deps);
  eq([got.cards.older, got.cards.session], [1, WORLD.input.names.length], "a card left by an earlier session is used and counted as older");
  const want = buildRelations({ sessionDate: SESSION, generatedAt: NOW, market: WORLD.input.market, universe: WORLD.input.names.length + 1, names: WORLD.input.names.map((n) => (n.t === late.t ? { ...n, bars: n.bars.slice(0, -1) } : n)) });
  eq(strip(h.wrote[0][1]), want, "with the days it holds, the last one missing");
  ok(h.wrote[0][1].t.includes(late.t), "so the name is still related on its 125 returns");
}

{
  const thin = makeWorld({ seed: 77, groups: [], singles: 12 });
  const h = harness(storeOf(thin));
  const got = await rebuildRelations(h.deps);
  eq(got.state, "thin", "a store with too few names is a thin night");
  eq(h.wrote, [], "A THIN REBUILD WRITES NOTHING, so the stored row stands");
  ok(/nothing published, the stored row stands/.test(got.line), "and its line says so");
}

{
  await assert.rejects(rebuild("cards", {}), /unknown product "cards": one of relations/, "an unknown product is refused by name"); checks++;
  await assert.rejects(rebuild(undefined, {}), /unknown product/, "and so is none"); checks++;
  const h = harness(storeOf(WORLD));
  eq((await rebuild("relations", h.deps)).state, "published", "rebuild(product) runs the product's builder");
  eq(REBUILD_PRODUCTS, ["relations"], "the products are a frozen, stated list");
  ok(Object.isFrozen(REBUILD_PRODUCTS), "that cannot be extended at run time");
}

{
  eq(cardBars(null), null, "no card, no bars");
  eq(cardBars({ panels: {} }), null, "a card with no context panel has none");
  eq(cardBars({ panels: { context: { candles: [["2026-11-25", 1, 2, 0.5, 1.5, 9], null, ["2026-11-26", 1, 2, 0.5, null, 9], [null, 1, 1, 1, 1, 1], ["2026-11-27", 1, 2, 0.5, "1.75", 9]], breaks: [{ date: "2026-11-26" }, null, {}] } } }),
    { bars: [{ d: "2026-11-25", c: 1.5 }, { d: "2026-11-26", c: null }, { d: "2026-11-27", c: 1.75 }], breaks: ["2026-11-26"] },
    "a bar is its date and close, a missing close stays null, an undated row is dropped and a break is its date");
  eq(universeNames({ t: ["AA", "", "BB", 7, "CC"], sectors: ["One", "Two"], sec: [1, 0, -1, 0, 9] }), [{ t: "AA", sector: "Two" }, { t: "BB", sector: null }, { t: "CC", sector: null }],
    "a universe row is its name and its sector by index; no index, or one past the list, is no sector");
  eq(universeNames(null), [], "an unreadable universe names nobody");
  eq([{ dx: { parts: { profile: { x: { industry: "BANKS - DIVERSIFIED" } } } } }, { dx: { parts: { profile: { x: { ok: false } } } } }, { dx: null }, null].map(cardIndustry), ["Banks", null, null, null], "a line of business is read off the companion record's profile, or is absent");
  const stage = text("scripts/flows-nightly/sections/relations.mjs");
  ok(/import \{ cardBars, cardIndustry, reactsOf, runRelations \} from "\.\.\/\.\.\/flows-legs\/relations\.mjs";/.test(stage) && !/function cardBars/.test(stage), "THE NIGHTLY STAGE AND THE REBUILD READ A CARD'S BARS THROUGH ONE FUNCTION");
}

{
  const src = text(SCRIPT);
  ok(!/uw\(|UW_API_KEY|flows-nightly\/vendor\.mjs|fetchCloseBars|closeBars/.test(src), "the script names no feed client, key or bar reader");
  ok(/fetchBars: null, cap: 0,/.test(src), "and hands the leg no way to read the feed");
  const wf = text(".github/workflows/flows-rebuild.yml");
  ok(/^on:\n {2}workflow_dispatch:\n/m.test(wf) && !/schedule:|push:|pull_request/.test(wf), "the workflow runs only when dispatched");
  eq([...wf.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]).sort(), ["FLOWS_INGEST_TOKEN", "FLOWS_INGEST_URL"], "ITS ONLY SECRETS ARE THE STORE'S: no feed key reaches the job");
  ok(/^permissions:\n {2}contents: read\n/m.test(wf) && !/write/.test(wf), "its token can read the repository and nothing else");
  ok(/^concurrency:\n {2}group: flows-rebuild\n {2}cancel-in-progress: false\n/m.test(wf), "its queue is its own, so it never displaces a pending nightly");
  const options = /options:\n((?: {10}- [a-z-]+\n)+)/.exec(wf);
  eq(options ? options[1].trim().split("\n").map((l) => l.trim().slice(2)) : null, [...REBUILD_PRODUCTS], "the products it offers are the script's");
  ok(/run: node scripts\/flows-rebuild\.mjs "\$PRODUCT"\n/.test(wf) && /PRODUCT: \$\{\{ inputs\.product \}\}/.test(wf), "and the input reaches the script through the environment, never the command line's text");
}

const PLANTS = [
  ["the session guard removed", [["if (day(meta) !== session) {", "if (false) {"]], async (R) => {
    const h = harness(storeOf(WORLD, { metaSession: "2026-11-26" }));
    await R.rebuildRelations(h.deps).catch(() => null);
    return h.wrote.length === 0 && h.seen.length === 2;
  }],
  ["a failed card read tolerated", [["if (cards.failed) throw", "if (false) throw"]], async (R) => {
    const h = harness(storeOf(WORLD), { fail: new Set(["card:" + WORLD.input.names[3].t]) });
    await R.rebuildRelations(h.deps).catch(() => null);
    return h.wrote.length === 0;
  }],
  ["the market fund's card not read", [["[...new Set([RELATIONS.MARKET, ...names.map((n) => n.t)])]", "[...new Set(names.map((n) => n.t))]"]], async (R) => {
    const h = harness(storeOf(WORLD));
    const got = await R.rebuildRelations(h.deps);
    return got.state === "published";
  }],
  ["a thin night published", [["fetchBars: null, cap: 0,", "fetchBars: null, cap: 0, always: true,"]], async (R) => {
    const h = harness(storeOf(makeWorld({ seed: 77, groups: [], singles: 12 })));
    await R.rebuildRelations(h.deps);
    return h.wrote.length === 0;
  }],
  ["stamped by the wall clock", [["generatedAt: now(),", "generatedAt: new Date().toISOString(),"]], async (R) => {
    const h = harness(storeOf(WORLD));
    await R.rebuildRelations(h.deps);
    return h.wrote[0][1].generatedAt === NOW;
  }],
  ["dated by the run record", [["sessionDate: session, generatedAt", "sessionDate: day(meta) + \"x\", generatedAt"]], async (R) => {
    const h = harness(storeOf(WORLD));
    const got = await R.rebuildRelations(h.deps);
    return got.state === "published" && h.wrote[0][1].sessionDate === SESSION;
  }],
  ["an older card counted as the session's", [["if (day(got.payload) === session) cards.session++;", "if (true) cards.session++;"]], async (R) => {
    const rows = storeOf(WORLD);
    const late = WORLD.input.names[1];
    rows.set("card:" + late.t, cardOf(late.t, late.bars.slice(0, -1), "2026-11-26"));
    const h = harness(rows);
    return (await R.rebuildRelations(h.deps)).cards.older === 1;
  }],
  ["a card without bars counted as read", [["if (!held || !held.bars.length) { cards.absent++; return; }", "if (!held) { cards.absent++; return; }"]], async (R) => {
    const rows = storeOf(WORLD);
    rows.get("card:" + WORLD.input.names[9].t).panels.context.candles = [];
    const h = harness(rows);
    return (await R.rebuildRelations(h.deps)).cards.absent === 1;
  }],
  ["every read at once", [["Math.max(1, Math.min(width, items.length))", "items.length"]], async (R) => {
    const h = harness(storeOf(WORLD), { slow: 1 });
    await R.rebuildRelations(h.deps);
    return h.peak() <= REBUILD_WIDTH;
  }],
  ["any product accepted", [["if (!REBUILD_PRODUCTS.includes(product)) throw", "if (false) throw"]], async (R) => {
    try { await R.rebuild("cards", {}); } catch (e) { return /unknown product/.test(e.message); }
    return false;
  }],
];
{
  const base = await loadMutated(SCRIPT, []);
  for (const [name, , holds] of PLANTS) ok(await holds(base).catch(() => false), `the check behind "${name}" passes the script as it is`);
  for (const [name, transforms, holds] of PLANTS) {
    const R = await loadMutated(SCRIPT, transforms);
    const held = await holds(R).catch(() => false);
    ok(!held, `the planted build "${name}" fails its check`);
  }
}

globalThis.fetch = realFetch;

{
  const rows = storeOf(WORLD);
  const asked = [], posted = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    const key = u.searchParams.get("key");
    const auth = req.headers.authorization;
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (auth !== "Bearer loopback-test") { res.statusCode = 401; return res.end("{}"); }
      if (req.method === "GET") {
        asked.push(key);
        return res.end(JSON.stringify(rows.has(key) ? rows.get(key) : { key, status: "pending" }));
      }
      posted.push([key, JSON.parse(body)]);
      res.end(JSON.stringify({ ok: true, key }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}/api/flows/ingest`;
  const run = (args, env = {}) => new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, SCRIPT), ...args], { env: { PATH: process.env.PATH, FLOWS_INGEST_URL: url, FLOWS_INGEST_TOKEN: "loopback-test", ...env } });
    let out = "";
    child.stdout.on("data", (c) => { out += c; });
    child.stderr.on("data", (c) => { out += c; });
    child.on("close", (code) => resolve({ code, out }));
  });
  try {
    const good = await run(["relations"]);
    eq(good.code, 0, `the command exits 0 against a loopback store: ${good.out.trim().slice(-300)}`);
    eq(posted.map((p) => p[0]), ["relations"], "it posts one key through the store's own door");
    eq(posted[0][1].status, "ok", "an ok payload");
    eq(posted[0][1].basis.names, expected(WORLD).out.basis.names, "relating the names the leaf relates");
    eq(asked.length, WORLD.input.names.length + 4 + FUNDS.length, "after one GET for the universe, the run record, the last row, each name's card and each fund's");
    ok(/relations: \d+ of \d+ name\(s\)/.test(good.out), "and prints the stage's own line");
    const before = posted.length;
    const bad = await run(["cards"]);
    ok(bad.code === 1 && /rebuild: unknown product "cards"/.test(bad.out) && posted.length === before, "an unknown product exits 1 and writes nothing");
    const none = await run([]);
    ok(none.code === 1 && /unknown product/.test(none.out), "and so does no product at all");
    const wrongKey = await run(["relations"], { FLOWS_INGEST_TOKEN: "another" });
    ok(wrongKey.code === 1 && posted.length === before, `a refused credential exits 1 and writes nothing: ${wrongKey.out.trim().slice(-160)}`);
    const redirected = await run(["relations"], { FLOWS_UW_BASE_URL: "http://127.0.0.1:9", FLOWS_INGEST_URL: "https://anilkaya.org/api/flows/ingest" });
    ok(redirected.code === 1 && /never publishes to anilkaya\.org/.test(redirected.out), "a run whose feed base is redirected never reaches the production store");
  } finally {
    await new Promise((r) => server.close(r));
  }
}

console.log(`flows-rebuild: ${checks} checks passed - the relations payload rebuilt from stored cards equals the leaf's own, with no feed read, a stated set of store reads, refusals that write nothing, the dispatch workflow's grants, and ${PLANTS.length} planted wrong builds that each fail`);
