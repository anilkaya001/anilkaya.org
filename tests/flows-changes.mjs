import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as ATTR from "../shared/flows-attrib.js";
import * as LIVE from "../shared/flows-live.js";
import * as ROUTES from "../server/routes/flows-read.js";
import { runLive } from "../shared/flows-live-pass.js";
import { sessionsBetween } from "../shared/flows-calendar.js";
import { analogue } from "../shared/flows-quant-analogue.js";
import { createRouter } from "../server/router.js";
import { DAYS_JOB, daysTonight } from "../scripts/flows-legs/days.mjs";
import { SPLIT_FUNDS, reactsOf } from "../scripts/flows-legs/relations.mjs";
import * as FAKE from "../scripts/flows-legs/live-fake.mjs";
import { clearTaint } from "../scripts/flows-legs/taint.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import { makeRng } from "./truth/rng.mjs";
import { sessionsWorld } from "./lib/analogue-world.mjs";

const FIX = JSON.parse(readFileSync(new URL("./fixtures-attrib.json", import.meta.url), "utf8"));
let checks = 0, planted = 0, ruled = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const bars = (closes) => closes.map((c, i) => ({ d: FIX.days[i], c }));
const NIGHT = FIX.days[FIX.days.length - 1], reacts = (t, j) => (FIX.reacts[j] || []).includes(t);
const split = ATTR.buildSplit({
  payload: FIX.payload, market: { t: "SPY", bars: bars(FIX.market), breaks: [] }, reacts,
  names: FIX.names.map((x) => ({ t: x.t, industry: x.industry, bars: bars(x.closes), breaks: x.breaks })),
  funds: FIX.funds.map((x) => ({ t: x.t, set: x.set, holds: x.holds, bars: bars(x.closes), breaks: x.breaks })),
});
const days = { day: NIGHT, q: 0.1, names: 45, read: 40, chance: 3, named: { SYA101: [5, 0, 0.0004] } };
const PAYLOAD = { ...FIX.payload, v: 1, generatedAt: NIGHT + "T22:40:00.000Z", split, days }, COLUMN = FIX.columns[1];
const TODAY = "2026-11-30", READ_AT = TODAY + "T17:15:25.000Z";
ok(sessionsBetween(NIGHT, TODAY) === 1, "the worlds below stand one session after the night, across a weekend");

const liveRow = (A = ATTR, over = {}) => {
  const ix = A.changesIndex(PAYLOAD);
  return { v: 1, key: "live:changes", session: TODAY, fresh: { v: 1, readAt: READ_AT }, of: ix.of, m: ATTR.bpOf(COLUMN.market), c: ix.names.map((t) => (Object.hasOwn(COLUMN.change, t) ? ATTR.bpOf(COLUMN.change[t]) : null)), x: {}, ...over };
};

async function ask(R, query, { stored = PAYLOAD, live = null, fails = false, raw = null } = {}) {
  const puts = [], was = globalThis.caches;
  globalThis.caches = { default: { match: async () => undefined, put: async (k, r) => { puts.push(r.headers.get("Cache-Control")); } } };
  try {
    const rows = createRouter(R.flowsReadRows({
      readServed: async () => (raw !== null ? { payload: raw, updatedAt: 7, fresh: {} } : stored === null ? null : { payload: JSON.stringify(stored), updatedAt: 7, fresh: {} }),
      nightlyFreshHeaders: () => ({}), splitEngineMark: "never", erClosed: () => true,
      readLiveRows: async (db, ids) => { if (fails) throw new Error("the store is down"); assert.deepEqual(ids, ["live:changes"]); return { rows: live ? [{ id: "live:changes", payload: JSON.stringify(live) }] : [], clock: null }; },
    })), path = "/api/flows/relations", url = new URL("https://flows.test" + path + query);
    const res = await rows.find(path).handler({ request: new Request(url), env: { DB: {} }, url, ctx: {}, session: { id: "u" } });
    return { status: res.status, body: await res.json(), ttl: puts[0] || null };
  } finally { globalThis.caches = was; }
}

const rational = (px, prev) => {
  const n = (v) => { const [a, b = ""] = String(v).split("."); return BigInt(a + b.padEnd(4, "0")); }, d = (n(px) - n(prev)) * 100000n / n(prev);
  return { bp: (d < 0n ? -1 : 1) * Number(((d < 0n ? -d : d) + 5n) / 10n) || 0, tie: ((n(px) - n(prev)) * 20000n) % n(prev) === 0n && ((n(px) - n(prev)) * 20000n / n(prev)) % 2n !== 0n };
};

function screener(rng, names, day) {
  return names.map((t) => { const prev = (5 + 400 * rng.uniform()).toFixed(2), px = (Number(prev) * (1 + 0.03 * rng.normal())).toFixed(2); return { ticker: t, date: day, close: px, prev_close: prev }; });
}

async function battery({ A = ATTR, L = LIVE, R = ROUTES } = {}) {
  const bad = [];
  ruled = 0;
  const rule = (name, pass) => { ruled++; if (pass !== true) bad.push(name); };

  const rng = makeRng("changes:column"), names = Array.from({ length: 910 }, (_, i) => "SYA" + String(i).padStart(3, "0")), index = { of: "2026-11-27:910:mark", market: "SPY", names };
  const rows = screener(rng, ["SPY", ...names, "SYB001", "SYB002"], TODAY), chunks = [];
  for (let i = 0; i < rows.length; i += 160) chunks.push({ data: rows.slice(i, i + 160) });
  const full = L.shapeChanges(chunks, { at: READ_AT, session: TODAY, index, universe: { names: [...names, "SYB001", "SYB002", "SPY"] }, writer: "t" });
  const want = new Map(rows.map((r) => [r.ticker, rational(r.close, r.prev_close)])), agrees = (t, v) => v === want.get(t).bp || (want.get(t).tie && Math.abs(v - want.get(t).bp) <= 1);
  rule("EVERY NAME'S DAY IS ITS LAST PRICE OVER THE CLOSE BEFORE, in whole basis points, worked here from the feed's decimals", full !== null && full.c.length === 910 && names.every((t, i) => agrees(t, full.c[i])) && agrees("SPY", full.m) && full.n === 910);
  rule("the names outside the relations stand beside them by name", full !== null && same(Object.keys(full.x).sort(), ["SYB001", "SYB002"]) && agrees("SYB001", full.x.SYB001));
  rule("A WHOLE UNIVERSE IS UNDER SIX KILOBYTES", full !== null && Buffer.byteLength(JSON.stringify(full)) < 6 * 1024 && LIVE.LIVE_KEYS["live:changes"].maxBytes === 8 * 1024);
  rule("it carries the time its rows were read and the night it lines up with", full !== null && Date.parse(full.fresh.readAt) === Date.parse(READ_AT) && full.of === index.of && full.session === TODAY && full.fresh.cadenceS === 900);
  const gaps = [{ data: [{ ticker: "SPY", date: TODAY, close: "500", prev_close: "495" }, { ticker: "SYA000", date: NIGHT, close: "10", prev_close: "9" }, { ticker: "SYA001", date: TODAY, close: "10", prev_close: null }, { ticker: "SYA002", date: TODAY, close: null, prev_close: "9" }, { ticker: "SYA003", date: TODAY, close: "11", prev_close: null }, { ticker: "SYA004", date: TODAY, close: "9.9", prev_close: "10" }] }, { __failed: "HTTP 502" }];
  const holes = L.shapeChanges(gaps, { at: READ_AT, session: TODAY, index, universe: null, writer: "t", fill: { SYA003: 10 } });
  rule("A NAME DATED BEFORE THE SESSION, WITH NO PRICE OR NO CLOSE BEFORE IT IS NULL, never a zero, and a close the night already holds may stand in", holes !== null && same(holes.c.slice(0, 6), [null, null, null, 1000, -100, null]) && holes.n === 2);
  rule("nothing is written when the rows are the last session's, when the market has no price, or when no night is stored to line up with", L.shapeChanges([{ data: rows.map((r) => ({ ...r, date: NIGHT })) }], { at: READ_AT, session: TODAY, index }) === null
    && L.shapeChanges([{ data: rows.filter((r) => r.ticker !== "SPY") }], { at: READ_AT, session: TODAY, index }) === null && L.shapeChanges(chunks, { at: READ_AT, session: TODAY, index: null }) === null && L.shapeChanges([{ __failed: "x" }], { at: READ_AT, session: TODAY, index }) === null);

  const live = liveRow(A), now = await ask(R, "?own=1", { live }), night = await ask(R, "?own=1");
  rule("THE WHOLE COLUMN AT TODAY'S PRICES IS THE REFERENCE'S, name by name", now.status === 200 && now.body.live === true && now.body.day === TODAY && now.body.readAt === READ_AT && same(now.body.own, COLUMN.own) && same(now.body.z, COLUMN.z) && same(now.body.span, COLUMN.span));
  rule("with no live row the column is the night's own session, and says so", night.body.live === false && night.body.day === NIGHT && night.body.readAt === null && night.body.market.chg === FIX.last);
  rule("a live answer is kept one minute, the night's five", now.ttl === "max-age=60" && night.ttl === "max-age=300");
  const t = "SYB201", i = FIX.payload.t.indexOf(t), q = await ask(R, "?t=" + t, { live }), s = q.body.split;
  rule("ONE NAME'S SPLIT AND THE COLUMN ARE ONE ANSWER", s && s.live === true && s.day === TODAY && s.readAt === READ_AT && s.parts[s.parts.length - 1].v === COLUMN.own[i] && s.move === ATTR.bpOf(COLUMN.change[t]) && s.market === ATTR.bpOf(COLUMN.market) && s.parts.reduce((a, p) => a + p.v, 0) === s.move);
  rule("ONE CLOCK: the name, the market and every member are read from the same row", s && s.members.every((m) => m.move === ATTR.bpOf(COLUMN.change[m.t])) && s.members.length > 2);
  const slid = await ask(R, "?t=" + t, { live: { ...live, of: live.of + "x" } }), older = await ask(R, "?t=" + t, { live: { ...live, session: NIGHT } }), far = await ask(R, "?t=" + t, { live: { ...live, session: "2026-12-04" } }), down = await ask(R, "?t=" + t, { live, fails: true });
  rule("A COLUMN LINED UP WITH ANOTHER NIGHT'S LIST IS NOT READ BY PLACE: the night's own session answers, named by its day", slid.body.split.live === false && slid.body.split.day === NIGHT);
  rule("a column of the night's own session, or of one too far on to know who has reported, is not used", older.body.split.live === false && far.body.split.live === false);
  rule("THE LIVE ROW'S STORE FAILING COSTS THE LIVE DAY, NOT THE ANSWER", down.status === 200 && down.body.split.live === false && down.body.split.day === NIGHT);
  const c = live.c.slice(); c[i] = null;
  const blind = await ask(R, "?t=" + t, { live: { ...live, c } });
  rule("A NAME WITH NO PRICE TODAY IS SPLIT ON THE LAST SESSION IT HAS, whole, and says which day it could not price", blind.body.split.live === false && blind.body.split.day === NIGHT && blind.body.split.unpriced === TODAY && blind.body.split.market === FIX.last);
  const mate = await ask(R, "?t=SYC301", { live }), own = await ask(R, "?t=SYD401", { live });
  rule("who has reported is asked of the session shown, not of the night", mate.body.split.left.length === 0 && own.body.split.reacted === true && (await ask(R, "?t=SYC301")).body.split.left.map((m) => m.t).join() === "SYC302");
  rule("tonight's count of names comes with every name, and a name's own entry only with its own", same(q.body.days, { day: NIGHT, q: 0.1, names: 45, read: 40, chance: 3, named: 1, mine: null }) && same((await ask(R, "?t=SYA101")).body.days.mine, [5, 0, 0.0004]));
  const absent = await ask(R, "?t=SYZ999", { live }), thin = await ask(R, "?t=SYA101", { stored: { ...PAYLOAD, status: "thin", reason: "The market fund has fewer closes." } }), none = await ask(R, "?t=SYA101", { stored: null }), torn = await ask(R, "?t=SYA101", { raw: "{" }), before = await ask(R, "?own=1", { stored: { ...PAYLOAD, split: undefined } }), spy = await ask(R, "?t=SPY", { live });
  rule("EACH REASON HAS ITS OWN WORD: absent, thin, not run yet, unreadable, no split stored, the market itself", absent.body.status === "absent" && absent.body.split === null && thin.body.status === "thin" && none.body.status === "pending" && torn.body.status === "unreadable" && before.body.status === "unsplit" && spy.body.status === "market" && spy.body.split === null);
  return bad;
}

const clean = await battery();
assert.deepEqual(clean, [], "the live column breaks a rule: " + clean.join(" | "));
checks += ruled;

{
  const boards = FAKE.fakeBoards(), universe = FAKE.fakeUniverse({ boards }), related = FAKE.fakeRelations({ universe }), session = "2026-08-24", at = Date.parse("2026-08-24T15:07:00Z");
  const pass = async (relations, fails = () => false) => {
    let clock = at;
    const fake = FAKE.fakeLiveVendor({ now: () => (clock += 250), session }), calls = [], published = {}, notes = [];
    await runLive({
      uw: async (path, params, opts) => { calls.push({ path, params }); if (fails(path)) throw new Error("HTTP 502"); return fake(path, params, opts); }, now: () => (clock += 250), log: (l) => notes.push(String(l)), warn: (l) => notes.push(String(l)), force: true,
      shapeNews: () => ({ status: "ok", rows: [] }), universe: LIVE.capUniverse(universe), publish: async (k, p) => { published[k] = p; },
      readStored: async (k) => { if (k === "relations") { if (relations === "down") throw new Error("the store is down"); return { payload: relations }; } return k.startsWith("board:") ? { payload: boards[k.slice(6)] } : { payload: null }; },
    });
    return { calls, published, notes };
  };
  const bare = await pass(null), full = await pass(related), down = await pass("down"), dark = await pass(related, (p) => p === "/api/screener/stocks");
  ok(full.calls.length === bare.calls.length, `THE COLUMN COSTS NO CALL: ${full.calls.length} calls with it, ${bare.calls.length} without`);
  const strip = (r) => r.calls.filter((c) => c.path === "/api/screener/stocks").map((c) => String(c.params.ticker).split(",")).pop();
  ok(["GLD", "SYX801", "SPY"].every((t) => strip(full).includes(t)) && !strip(bare).includes("SYX801") && strip(full).length <= LIVE.LIVE_BUDGET.stripMax, "the funds no list asks for ride in the call for the strip");
  ok(!Object.hasOwn(full.published["live:strips"].rows, "SYX801") && same(Object.keys(full.published["live:strips"].rows).sort(), Object.keys(bare.published["live:strips"].rows).sort()), "AND THE STRIP ITSELF IS WHAT IT WAS: no name the page never asked for");
  const row = full.published["live:changes"];
  ok(row && row.of === ATTR.changesIndex(related).of && row.c.length === related.t.length + 2 && row.n > 100 && row.c[related.t.length] !== null && LIVE.checkLiveWrite("live:changes", row, { source: "actions" }).ok, `the pass writes the column: ${row && row.n} of ${row && row.c.length} names priced`);
  ok(!bare.published["live:changes"] && bare.notes.some((n) => /no night of relations/.test(n)) && bare.published["live:strips"], "with no night stored it writes none, says so, and the rest of the pass stands");
  ok(!down.published["live:changes"] && down.published["live:strips"] && down.published["live:heartbeat"], "a store that cannot be read costs the column alone");
  ok(!dark.published["live:changes"], "A PASS WHOSE PRICES ALL FAILED WRITES NO COLUMN: the held row keeps its own time");
  clearTaint();
}

{
  const u = { t: ["SYA101", "SYA102", "SYA103", "SYA104", "SYA105"], hz: 21, cols: { ed: [1, null, 40, 0, 5], rd: [null, 0, 63, null, 2] }, rdBasis: { unstated: {} }, edUnstated: {}, edUnstatedThrough: 2 }, says = reactsOf(u);
  ok(same(u.t.map((t) => [0, 1, 2].map((j) => says(t, j))), [[false, true, false], [true, false, false], [false, false, false], [false, false, false], [false, false, false]]), "WHO REACTS IN A SESSION is the page's own rule: a report ahead by one reacts tomorrow, one behind by none reacted tonight, an unstated time is not called a reaction");
  ok(reactsOf({ t: ["SYA101"], cols: {} }) === null && reactsOf(null) === null && says("SYZ999", 0) === false && says("SYA101", 3) === false, "a universe with no report columns gives no rule at all");
  const sets = new Map(SPLIT_FUNDS.map((f) => [f.t, [f.set, f.holds]]));
  ok(same(["GLD", "IAU", "SLV", "CPER", "GDX", "SILJ", "COPX", "QQQ"].map((t) => sets.get(t)), [["Gold", true], ["Gold", true], ["Silver", true], ["Copper", true], ["Miners", false], ["Miners", false], ["Miners", false], [null, false]]), "gold, silver, copper and the miners are four sets, and the index funds none");
}

{
  const w = sessionsWorld("planted", 5, { drift: 1.4 }), last = w.days[w.days.length - 1];
  const pack = (v) => ({ s: 0, x: v }), t0 = Date.parse(w.days[0] + "T00:00:00Z");
  const card = { sessionDate: last, panels: { context: { candles: w.days.map((d, i) => [d, 1, 1, 1, w.closes[i], 1]), breaks: [] } } };
  const hist = { d0: w.days[0], dd: w.days.map((d) => (Date.parse(d + "T00:00:00Z") - t0) / 864e5), gex: { g: pack(w.hist.g) }, volume: { np: pack(w.hist.np), pc: pack(w.hist.pc) } };
  const held = { "card:SYA101": card, "hist:SYA101": hist, "card:SYA102": { ...card, sessionDate: w.days[100] } }, ctx = { sessionDate: last, stored: (k) => held[k] || null };
  const one = await DAYS_JOB.run("SYA101", ctx), q = analogue({ days: w.days, closes: w.closes, breaks: [], hist: w.hist });
  ok(one.status === "ok" && one.p === q.p && one.h === q.finding.horizon && one.up === q.finding.up, `THE NIGHT'S P IS THE PAGE'S P: ${one.p}`);
  ok(await DAYS_JOB.run("SYA102", ctx) === undefined && await DAYS_JOB.run("SYA103", ctx) === undefined, "a card kept from an earlier session, or none, is not counted among tonight's names");
  const night = daysTonight({ results: new Map([["days", new Map([["SYA101", one], ["SYA102", { t: "SYA102", status: "none" }], ["SYA103", { t: "SYA103", status: "ok", p: 0.6, h: 1, up: true }]])]]) }, last);
  ok(night.day === last && night.names === 3 && night.read === 2 && same(Object.keys(night.named), ["SYA101"]), "the night's block counts who was looked at, who could be read and who is named");
  ok(daysTonight(null, last) === null && daysTonight({ results: new Map() }, last) === null, "a night whose compute stage did not run says nothing, not zero names");
}

const PLANTS = [
  ["the list the column lines up with is not checked", "shared/flows-attrib.js", "A", [["live.of !== ix.of || ", ""]]],
  ["the night's reporters are left out of today's mean", "shared/flows-attrib.js", "R", [["return { day: live.session, live: true, readAt: (live.fresh && live.fresh.readAt) || null, elapsed, market", "return { day: live.session, live: true, readAt: (live.fresh && live.fresh.readAt) || null, elapsed: 0, market"]]],
  ["A NAME WITHOUT A PRICE TODAY IS GIVEN LAST NIGHT'S MOVE AGAINST TODAY'S MARKET", "shared/flows-attrib.js", "R", [["const at = today.live && today.change(t) === null ? { ...dayOf(payload), unpriced: today.day } : today,", "const at = today,"], ["{ move: at.change(t), market: at.market, others: at.change }", "{ move: at.change(t) === null ? view.last : at.change(t), market: at.market, others: at.change }"]]],
  ["the members are the night's while the name is today's", "shared/flows-attrib.js", "R", [["{ move: at.change(t), market: at.market, others: at.change }", "{ move: at.change(t), market: at.market }"]]],
  ["the time the rows were read is not passed on", "shared/flows-attrib.js", "R", [["readAt: (live.fresh && live.fresh.readAt) || null, elapsed, market", "readAt: null, elapsed, market"]]],
  ["a row dated yesterday is read as today's", "shared/flows-live.js", "L", [["if (!e || (dated && e.d && e.d < session)) return null;\n    const px = vnum(e.r.close)", "if (!e) return null;\n    const px = vnum(e.r.close)"]]],
  ["yesterday's whole answer is written as today's", "shared/flows-live.js", "L", [["if (!rows.size || (mode && dated && mode[0] < session)) return null;", "if (!rows.size) return null;"], ["if (!e || (dated && e.d && e.d < session)) return null;\n    const px = vnum(e.r.close)", "if (!e) return null;\n    const px = vnum(e.r.close)"]]],
  ["a missing price is a move of zero", "shared/flows-live.js", "L", [["return px > 0 && prev > 0 ? bpOf(px / prev - 1) : null;", "return px > 0 && prev > 0 ? bpOf(px / prev - 1) : 0;"]]],
  ["the change is a log return", "shared/flows-live.js", "L", [["bpOf(px / prev - 1)", "bpOf(Math.log(px / prev))"]]],
  ["a live answer is kept as long as the night's", "server/routes/flows-read.js", "R", [["(whole ? body.live : body.split && body.split.live) ? SPLIT_LIVE_TTL_S : RELATIONS_OF_TTL_S", "RELATIONS_OF_TTL_S"]]],
  ["the live row's failure fails the page", "server/routes/flows-read.js", "R", [["const read = await readLiveRows(env.DB, [\"live:changes\"], Date.now()).catch(() => null), held", "const read = await readLiveRows(env.DB, [\"live:changes\"], Date.now()), held"]]],
  ["every name is handed another name's finding", "server/routes/flows-read.js", "R", [["mine: Object.hasOwn(d.named, ticker) ? d.named[ticker] : null", "mine: Object.values(d.named)[0] || null"]]],
];
for (const [name, path, slot, transforms] of PLANTS) {
  let bad;
  try {
    const M = await loadMutated(path, transforms);
    const mods = path === "shared/flows-attrib.js" ? { A: M, R: await withAttrib(M) } : { [slot]: M };
    bad = await battery(mods);
  } catch (error) { bad = ["throws " + error.message]; }
  assert.ok(bad.length > 0, `PLANTED BUILD NOT CAUGHT: ${name}`);
  assert.ok(!/^throws/.test(bad[0]) || name === "the live row's failure fails the page", `${name} is caught by a rule and not by a crash: ${bad[0]}`);
  planted++;
}

async function withAttrib(M) {
  globalThis.__attrib = M;
  return loadMutated("server/routes/flows-read.js", [['import { ownNow, splitNow } from "../../shared/flows-attrib.js";', "const { ownNow, splitNow } = globalThis.__attrib;"]]);
}
console.log(`✓ flows-changes: ${checks} assertions, ${planted} planted wrong builds caught`);
