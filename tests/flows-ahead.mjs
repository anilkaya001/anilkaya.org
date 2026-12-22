import assert from "node:assert/strict";
import * as AHEAD from "../shared/flows-ahead.js";
import { mulberry32 } from "../shared/flows-stats.js";
import * as ROUTE from "../server/routes/flows-ahead.js";
import * as STORE from "../server/store.js";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const FUNDS = ["SPY", "QQQ", "IWM"], SESSION = "2026-11-06";
const DAYS = ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-27", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];

function surface(rnd, dip = false) {
  const daily = DAYS.map(() => 0.004 + rnd() * 0.02), at = [], out = [];
  for (let n = 1; n <= DAYS.length; n++) if (n < 4 || rnd() < 0.55) at.push(n);
  let w = 0, from = 0;
  const steps = at.map((n) => {
    const own = daily.slice(from, n), add = own.reduce((a, v) => a + v * v, 0), step = [from, n, DAYS[n - 1], Math.sqrt(add / own.length)];
    w += add;
    from = n;
    const T = (n * 1.4 + rnd()) / 365;
    out.push({ expiry: DAYS[n - 1], T, sessions: n, smile: { method: "svi", atmIv: Math.sqrt(w / T) } });
    return step;
  });
  if (dip) { const k = 2, prev = out[k - 1], lower = prev.smile.atmIv ** 2 * prev.T * 0.9; out[k].smile.atmIv = Math.sqrt(lower / out[k].T); steps[k][3] = null; const next = out[k + 1]; if (next) steps[k + 1][3] = Math.sqrt((next.smile.atmIv ** 2 * next.T - lower) / (steps[k + 1][1] - steps[k + 1][0])); }
  return { expiries: out, steps };
}

function leafBattery(M) {
  const bad = [], is = (a, b, why) => { checks++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(why + ": " + JSON.stringify(a).slice(0, 160) + " for " + JSON.stringify(b).slice(0, 160)); }, that = (c, why) => { checks++; if (!c) bad.push(why); };
  const rnd = mulberry32(7);
  for (let k = 0; k < 200; k++) {
    const { expiries, steps } = surface(rnd, k % 4 === 0), order = expiries.map((e) => [rnd(), e]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), got = M.pricedDays(order);
    that(got.length === steps.length && got.every((g, i) => g[0] === steps[i][0] && g[1] === steps[i][1] && g[2] === steps[i][2]), "each step runs from the expiry before it to its own, whatever the order they are stored in");
    that(got.every((g, i) => (steps[i][3] === null ? g[3] === null : g[3] !== null && Math.abs(g[3] - steps[i][3]) < 6e-6)), "the move of a session is the root of the variance those sessions hold, one session at a time");
  }
  const one = { expiry: DAYS[1], T: 0.01, sessions: 2, smile: { atmIv: 0.2 } };
  is(M.pricedDays([one]), [[0, 2, DAYS[1], Math.round(Math.sqrt(0.04 * 0.01 / 2) * 1e5) / 1e5]], "the first expiry shares its variance over the sessions before it");
  is(M.pricedDays([one, { ...one, expiry: DAYS[2] }]).length, 1, "two expiries on one session count once");
  for (const junk of [null, undefined, {}, "x", [null], [{ ...one, smile: null }], [{ ...one, smile: { atmIv: null } }], [{ ...one, smile: { atmIv: 0 } }], [{ ...one, T: 0 }], [{ ...one, T: null }], [{ ...one, sessions: 0 }], [{ ...one, sessions: 1.5 }], [{ ...one, expiry: "soon" }]]) is(M.pricedDays(junk), [], "a surface that holds no usable expiry prices nothing");
  is([M.reportMove({ date: "2026-11-10", jq: 0.091234567 }, "2026-11-10"), M.reportMove({ date: "2026-11-10", jq: 0.09 }, "2026-11-12"), M.reportMove({ date: "2026-11-10", jq: 0 }, "2026-11-10"), M.reportMove({ date: "2026-11-10", jq: null }, "2026-11-10"), M.reportMove(null, "2026-11-10")], [0.09123, null, null, null, null], "a report's own move is used only when the stored event is that report");
  const events = { rows: [{ t: "SYE101", d: "2026-11-10" }, { t: "SYE101", d: "2026-12-10" }, { t: "SYE102", d: null }, { t: "", d: "2026-11-10" }, null, { t: "SYE103", d: "2026-11-12" }] };
  is([...M.reportNames(events)], [["SYE101", "2026-11-10"], ["SYE103", "2026-11-12"]], "a name reports once and only on a real day");
  is(M.reportNames({ rows: Array.from({ length: 260 }, (_, i) => ({ t: "SYE" + (100 + i), d: "2026-11-10" })) }).size, 200, "at most two hundred names are looked up");
  is([M.reportNames(null).size, M.reportNames({ rows: "x" }).size], [0, 0], "no events row names nobody");
  const { expiries, steps } = surface(mulberry32(3)), names = new Map([["SYE101", "2026-11-10"], ["SYE103", "2026-11-12"], ["SYE104", "2026-11-13"]]);
  const body = M.aheadBody(names, new Map([["SPY", { session: SESSION, part: expiries }], ["QQQ", { session: "2026-11-05", part: null }]]), new Map([["SYE101", { session: SESSION, part: { date: "2026-11-10", jq: 0.05 } }], ["SYE103", { session: SESSION, part: { date: "2026-11-30", jq: 0.05 } }]]));
  is([body.v, body.status, body.session, body.priced, body.of, body.reports], [1, "ok", SESSION, 1, 3, { SYE101: 0.05 }], "the body counts the names it priced and leaves the others out, never as zero");
  is([body.funds.SPY.days.length, body.funds.QQQ.why, body.funds.IWM.why, body.funds.QQQ.days, body.funds.IWM.session], [steps.length, "no_expiry", "no_card", [], null], "a fund with no surface says why");
  is(M.aheadBody(new Map(), new Map(), new Map()).status, "unavailable", "nothing read at all is unavailable, not an empty calendar");
  return bad;
}
eq(leafBattery(AHEAD), [], "the leaf holds against a surface built from known daily variances");

const text = (v) => JSON.stringify(v);
const NAMES = ["SYE101", "SYE102", "SYE103"];
function seeded() {
  const f = fakeD1({ latencyMs: 0 }), rnd = mulberry32(11), own = {};
  for (const t of FUNDS) { own[t] = surface(rnd); f.put("card:" + t, { sessionDate: SESSION, ticker: t, engine: { expiries: own[t].expiries, event: null }, panels: { context: { candles: [] } } }); }
  f.put("events", { v: 2, sessionDate: SESSION, rows: NAMES.map((t, i) => ({ t, d: DAYS[i + 1] })) });
  f.put("card:SYE101", { sessionDate: SESSION, ticker: "SYE101", engine: { expiries: [], event: { date: DAYS[1], jq: 0.0612 } } });
  f.put("card:SYE102", { sessionDate: SESSION, ticker: "SYE102", engine: { expiries: [], event: { date: "2027-02-02", jq: 0.0612 } } });
  for (let i = 0; i < 400; i++) f.put("card:PAD" + i, { sessionDate: SESSION, ticker: "PAD" + i });
  return { f, own };
}
class Shelf {
  constructor() { this.map = new Map(); this.puts = 0; }
  async match(r) { const h = this.map.get(typeof r === "string" ? r : r.url); return h ? h.clone() : undefined; }
  async put(r, res) { this.puts++; this.map.set(typeof r === "string" ? r : r.url, res); }
}
async function routeBattery({ store = STORE, route = ROUTE } = {}) {
  const bad = [], is = (a, b, why) => { checks++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(why + ": " + JSON.stringify(a).slice(0, 200) + " for " + JSON.stringify(b).slice(0, 200)); }, that = (c, why) => { checks++; if (!c) bad.push(why); };
  const held = globalThis.caches, shelf = new Shelf();
  globalThis.caches = { default: shelf };
  try {
    const { f, own } = seeded(), kept = store.createFlowsStore({ ensureFlowsTables: async () => {} }), [row] = route.flowsAheadRows({ store: kept }), env = { DB: f.D1 }, waits = [], ctx = { waitUntil: (p) => waits.push(p) };
    is([row.id, row.path, row.methods, row.auth], ["flows.ahead", "/api/flows/ahead", ["GET"], "flows"], "one GET row behind the Flows session");
    const res = await row.handler({ env, ctx }), body = await res.json();
    await Promise.all(waits);
    is([res.status, res.headers.get("X-Ahead-Cache")], [200, "miss"], "a cold read answers");
    is(FUNDS.map((t) => body.funds[t].days.map((q) => q.slice(0, 3))), FUNDS.map((t) => own[t].steps.map((q) => q.slice(0, 3))), "with every fund's own expiries, read out of the middle of its card");
    that(FUNDS.every((t) => body.funds[t].days.every((q, i) => Math.abs(q[3] - own[t].steps[i][3]) < 6e-6)), "and its own moves");
    is([body.reports, body.priced, body.of, body.session], [{ SYE101: 0.0612 }, 1, 3, SESSION], "a report is priced by its own card and only for that date");
    that(f.rowsRead() <= route.AHEAD_ROW_CEILING && f.rowsRead() <= 8, "it reads its own rows by primary key among four hundred others: " + f.rowsRead());
    is(f.trips.length, 3, "in three trips: the events row, the three funds, the reporting names");
    const n = f.trips.length, again = await row.handler({ env, ctx });
    is([again.headers.get("X-Ahead-Cache"), f.trips.length - n, await again.json()], ["hit", 0, body], "a second read inside the quarter hour costs the store nothing");
    is([shelf.puts, [...shelf.map.values()][0].headers.get("Cache-Control")], [1, "max-age=" + route.AHEAD_TTL_S], "and the copy is kept once, for its stated time");

    const read = async (D1) => { shelf.map.clear(); try { return await (await row.handler({ env: { DB: D1 }, ctx: null })).json(); } catch (e) { return { threw: e.code || String(e) }; } };
    const many = Array.from({ length: 230 }, (_, i) => ({ t: "SYQ" + (100 + i), d: DAYS[2] })), g = seeded().f;
    g.put("events", { v: 2, sessionDate: SESSION, rows: many });
    for (const r of many) g.put("card:" + r.t, { sessionDate: SESSION, engine: { event: { date: DAYS[2], jq: 0.04 } } });
    const wide = await read(g.D1);
    is([wide.of, wide.priced], [200, 200], "a season of reports is read up to its cap");
    that(g.rowsRead() <= route.AHEAD_ROW_CEILING, "inside the stated ceiling of rows: " + g.rowsRead() + " of " + route.AHEAD_ROW_CEILING);
    that(g.trips.every((t) => t.args.every((a) => a.length <= 90)), "with no statement binding more than ninety keys");

    const h = seeded().f;
    h.put("events", { v: 2, sessionDate: SESSION, rows: [] });
    h.put("card:QQQ", "{broken");
    const lame = await read(h.D1);
    is([lame.threw || lame.funds.QQQ.why, lame.threw ? null : lame.funds.SPY.days.length > 0, lame.of], ["no_expiry", true, 0], "a card that is not JSON prices nothing and takes nothing else down");
    h.db.exec("DELETE FROM flows_payload");
    is((await read(h.D1)).status, "unavailable", "an empty store is unavailable");
    shelf.map.clear();
    for (const re of [/engine\.expiries/, /engine\.event/, /id IN/]) {
      const k = seeded().f;
      k.fail(re);
      let refused = null;
      try { await row.handler({ env: { DB: k.D1 }, ctx: null }); } catch (e) { refused = e; }
      is([refused && refused.status, refused && refused.code], [503, "store_unreadable"], "a store that cannot be read is a 503, never an empty horizon");
      that(shelf.map.size === 0, "and nothing is kept from it");
    }
    let odd = null;
    try { await kept.pick(env, ["card:SPY"], "payload') --"); } catch (e) { odd = e; }
    that(odd instanceof RangeError, "a part that is not on the list is refused before any statement is built");
    is(await kept.pick({}, ["card:SPY"], "event"), null, "no store reads as no store");
  } finally { if (held === undefined) delete globalThis.caches; else globalThis.caches = held; }
  return bad;
}
eq(await routeBattery(), [], "the route holds over a counting store");

const LEAF = "shared/flows-ahead.js", KEEP = "server/store.js", ROW = "server/routes/flows-ahead.js";
const PLANTS = [
  ["volatilities subtracted for variances", LEAF, [["w: iv * iv * r.T", "w: iv * Math.sqrt(r.T)"]]],
  ["the total variance taken for the step's", LEAF, [["const v = (p.w - w) / (p.n - from);", "const v = p.w / p.n;"]]],
  ["a step not shared over its sessions", LEAF, [["(p.w - w) / (p.n - from)", "(p.w - w)"]]],
  ["a falling variance drawn as its size", LEAF, [["v > 0 ? round(Math.sqrt(v)) : null", "round(Math.sqrt(Math.abs(v)))"]]],
  ["a falling variance drawn as zero", LEAF, [["v > 0 ? round(Math.sqrt(v)) : null", "v > 0 ? round(Math.sqrt(v)) : 0"]]],
  ["expiries taken in the order they came", LEAF, [[".sort((a, b) => a.n - b.n)", ""]]],
  ["a variance not carried past a gap", LEAF, [["    w = p.w;\n", "    if (v > 0) w = p.w;\n"]]],
  ["another report's move used", LEAF, [["event.date === date && ", ""]]],
  ["an unpriced report as zero", LEAF, [["if (j !== null) reports[t] = j;", "reports[t] = j ?? 0;"]]],
  ["every name looked up", LEAF, [[" && out.size < AHEAD_NAMES_MAX", ""]]],
  ["an empty store called fine", LEAF, [['session === null && !n ? "unavailable" : "ok"', '"ok"']]],
];
for (const [name, file, edits] of PLANTS) ok(leafBattery(await loadMutated(file, edits)).length > 0, "PLANTED WRONG BUILD caught: " + name);
const ROUTED = [
  ["the event read from the wrong place", KEEP, [['event: "$.engine.event"', 'event: "$.engine"']]],
  ["the whole card carried for its expiries", KEEP, [['expiries: "$.engine.expiries"', 'expiries: "$"']]],
  ["a card that is not JSON brings the read down", KEEP, [["CASE WHEN json_valid(payload) THEN json_extract(payload, '\" + path + \"') END AS part", "json_extract(payload, '\" + path + \"') AS part"]]],
  ["every card scanned", KEEP, [['END AS part FROM flows_payload WHERE id IN (" + marks(n) + ")"', 'END AS part FROM flows_payload WHERE +id IN (" + marks(n) + ")"']]],
  ["a store failure read as nothing stored", KEEP, [["const results = await env.DB.batch(statements).catch(() => null);\n      if (!results) return null;\n      return new Map(results.flatMap", "const results = (await env.DB.batch(statements).catch(() => null)) || [];\n      return new Map(results.flatMap"]]],
  ["any path accepted", KEEP, [['      if (!path) throw new RangeError("no such part of a card: " + part);\n', ""]]],
  ["the copy kept for a day", ROW, [['"max-age=" + AHEAD_TTL_S', '"max-age=86400"']]],
  ["a failure kept", ROW, [["if (stored === null || surfaces === null) throw HttpError.of(\"store_unreadable\");", "if (stored === null || surfaces === null) return answer(\"{}\", \"miss\");"]]],
  ["the store asked every time", ROW, [['if (hit) return answer(hit.body, "hit");', ""]]],
];
for (const [name, file, edits] of ROUTED) {
  const M = await loadMutated(file, edits);
  ok((await routeBattery(file === KEEP ? { store: M } : { route: M })).length > 0, "PLANTED WRONG BUILD caught: " + name);
}
console.log(`\u2713 flows-ahead: ${checks} assertions: the move priced for each session against a surface of known daily variances, the route against a counting store, ${PLANTS.length + ROUTED.length} planted wrong builds caught`);
