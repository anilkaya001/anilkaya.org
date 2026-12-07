import assert from "node:assert/strict";
import * as RT from "../shared/flows-rt.js";
import * as SOCK from "../shared/flows-rt-socket.js";
import * as REAL from "../shared/flows-rt-prints.js";
import * as HUB from "../shared/flows-rt-hub.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { createFakeVendor, fetchFor, createFakeVendorSocket, createVirtualTimers } from "./rt-fixtures.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const DAY = "2026-09-30";
const T0 = easternInstant(DAY, 10 * 60);
const SKEY = "sock-key-prints-7a6b5c4d3e2f19";
const NAME = "SYX101";
const col = Object.fromEntries(REAL.PRINT_FIELDS.map((f, i) => [f, i]));

let seq = 0;
function pr(o = {}) {
  seq++;
  const t = o.t || NAME;
  const size = o.size ?? 10;
  const price = o.price ?? 2;
  const mult = o.mult ?? REAL.multiplierOf(t);
  const premium = o.premium ?? (size * price * mult).toFixed(2);
  return {
    id: o.id || "p-" + seq,
    underlying_symbol: t,
    executed_at: o.at ?? T0 + seq * 1000,
    nbbo_bid: String(o.bid ?? 1.9),
    nbbo_ask: String(o.ask ?? 2),
    size,
    price: String(price),
    premium: String(premium),
    option_type: o.type || "call",
    tags: o.tags || ["ask_side"],
    report_flags: o.flags || [],
    trade_code: o.code || "slan",
    delta: o.delta === undefined ? "0.5" : o.delta,
    underlying_price: o.spot === undefined ? "100" : o.spot,
  };
}

const TABLE = [
  { p: { type: "call", tags: ["ask_side"], price: 2, bid: 1.9, ask: 2, size: 10, delta: "0.5" }, side: "ask", lean: 1, dlt: 1 * 10 * 100 * 0.5 * 100 },
  { p: { type: "put", tags: ["bid_side"], price: 1, bid: 1, ask: 1.1, size: 5, delta: "-0.4" }, side: "bid", lean: 1, dlt: -1 * 5 * 100 * -0.4 * 100 },
  { p: { type: "call", tags: ["bid_side"], price: 3, bid: 3, ask: 3.2, size: 2, delta: "0.6" }, side: "bid", lean: -1, dlt: -1 * 2 * 100 * 0.6 * 100 },
  { p: { type: "put", tags: ["ask_side"], price: 1.5, bid: 1.4, ask: 1.5, size: 4, delta: "-0.3" }, side: "ask", lean: -1, dlt: 1 * 4 * 100 * -0.3 * 100 },
  { p: { type: "call", tags: ["mid_side"], price: 1.1, bid: 1, ask: 1.2, size: 1 }, side: "mid", lean: 0, dlt: null },
  { p: { type: "call", tags: ["no_side"], price: 2, bid: 1.9, ask: 2.1, size: 3 }, side: "none", lean: 0, dlt: null },
  { p: { type: "call", tags: ["ask_side"], price: 1, bid: 1, ask: 1.2, size: 1 }, side: "none", lean: 0, dlt: null },
  { p: { type: "call", tags: ["ask_side"], price: 2, size: 6, code: "mlet" }, side: "dropped" },
  { p: { type: "call", tags: ["ask_side", "dividend"], price: 2, size: 7 }, side: "dropped" },
  { p: { type: "put", tags: ["ask_side"], price: 2, size: 8, code: "slan,isoi", delta: "-0.2" }, side: "ask", lean: -1, sweep: true, dlt: 1 * 8 * 100 * -0.2 * 100 },
  { p: { type: "call", tags: ["ask_side"], price: 2, size: 9, flags: ["extended_hours"], delta: "0.1" }, side: "ask", lean: 1, ext: true, dlt: 1 * 9 * 100 * 0.1 * 100 },
  { p: { type: "call", tags: ["ask_side"], price: 2, size: 10, premium: "200.00", delta: "0.5" }, side: "ask", lean: 1, dlt: "off" },
  { p: { type: "call", tags: ["ask_side"], price: 2, size: 1, spot: "", delta: "0.5" }, side: "ask", lean: 1, dlt: "off" },
  { p: { type: "call", tags: ["bid_side"], price: 2, bid: 2, ask: 2.1, size: 1, delta: "1.5" }, side: "bid", lean: -1, dlt: "off" },
];

const centsOf = (p) => Math.round(Number(p.premium) * 100);

function expectedOf(rows) {
  const e = { n: 0, used: 0, prem: 0, ask: 0, bid: 0, mid: 0, none: 0, bull: 0, bear: 0, dlt: 0, dltN: 0, dltOff: 0, sweep: 0, dropped: 0, droppedPrem: 0, ext: 0 };
  for (const r of rows) {
    const c = centsOf(r.print);
    e.n++;
    if (r.side === "dropped") { e.dropped++; e.droppedPrem += c; continue; }
    e.used++;
    e.prem += c;
    e[r.side] += c;
    if (r.lean > 0) e.bull += c;
    if (r.lean < 0) e.bear += c;
    if (r.sweep) e.sweep += c;
    if (r.ext) e.ext++;
    if (r.dlt === "off") e.dltOff++;
    else if (typeof r.dlt === "number") { e.dlt += Math.round(r.dlt); e.dltN++; }
  }
  return e;
}

function rowObj(row) {
  const o = {};
  for (const [k, i] of Object.entries(col)) o[k] = row[i];
  return o;
}

function bookBattery(P) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const same = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
  seq = 0;
  const rows = TABLE.map((r) => ({ ...r, print: pr(r.p) }));
  const book = P.createPrintBook();
  want(book.open(NAME, T0, DAY), "a name opens");
  for (const r of rows) book.add(r.print, { session: DAY });
  const dup = book.add(rows[0].print, { session: DAY });
  want(dup.ok === false && dup.why === "duplicate", "a print seen twice is refused as a duplicate");
  const got = rowObj(book.row(NAME, T0 + 60000));
  const e = expectedOf(rows);
  for (const k of Object.keys(e)) same(got[k], e[k], `totals: ${k}`);
  want(got.prem === got.ask + got.bid + got.mid + got.none, "every used dollar is ask, bid, mid or no side");
  want(got.bull + got.bear <= got.ask + got.bid, "lean is taken only from premium with a side");
  want(got.used + got.dropped === got.n, "every print is used or dropped");
  same([got.since, got.cov, got.gaps, got.session], [T0, 60000, 0, DAY], "coverage from the open, no gap");
  same(got.lastAt, Math.max(...rows.map((r) => r.print.executed_at)), "the newest print's own time");
  same(got.lagS, Math.round((T0 + 60000 - got.lastAt) / 1000), "the newest print's age in seconds");
  const spark = got.spark;
  const sparkBull = spark.reduce((s, b) => s + b[1], 0), sparkBear = spark.reduce((s, b) => s + b[2], 0);
  same([sparkBull, sparkBear], [got.bull, got.bear], "the buckets add to the lean totals");
  want(spark.every((b) => b[0] % P.PRINTS_LIMITS.bucketMs === 0), "buckets start on five-minute marks");

  const m = P.createPrintBook();
  m.open("XSP", T0, DAY);
  m.open("NANOS", T0, DAY);
  m.add(pr({ t: "XSP", size: 2, price: 3, bid: 2.9, ask: 3, delta: "0.5", spot: "600" }), { session: DAY });
  m.add(pr({ t: "NANOS", size: 5, price: 0.5, bid: 0.45, ask: 0.5, delta: "0.4", spot: "25" }), { session: DAY });
  const xsp = rowObj(m.row("XSP", T0 + 1000)), nan = rowObj(m.row("NANOS", T0 + 1000));
  same([xsp.prem, xsp.dlt, xsp.dltN], [6000, Math.round(2 * 10 * 0.5 * 600), 1], "an XSP contract is ten times the index");
  same([nan.prem, nan.dlt, nan.dltN], [250, Math.round(5 * 1 * 0.4 * 25), 1], "a NANOS contract is one unit");
  want(!m.open("SYX202", T0, DAY) === false && m.size() === 3 && m.open("SYX303", T0, DAY) === false, "a book holds at most three names");

  const c = P.createPrintBook();
  c.open(NAME, 1000, DAY);
  c.pause(5000);
  const paused = c.add(pr({ at: 6000 }), { session: DAY });
  want(paused.ok === false && paused.why === "paused", "a print while the channel is down is refused");
  c.pause(7000);
  c.open(NAME, 9000, DAY);
  const cov = rowObj(c.row(NAME, 12000));
  same([cov.since, cov.cov, cov.gaps], [1000, 4000 + 3000, 1], "coverage counts the time listened and one gap");
  c.open(NAME, 13000, "2026-10-01");
  const next = rowObj(c.row(NAME, 14000));
  same([next.session, next.since, next.n, next.cov, next.gaps], ["2026-10-01", 13000, 0, 1000, 0], "a new session starts the name over");
  const un = c.add(pr({ t: "SYX909" }), { session: DAY });
  want(un.ok === false && un.why === "unopened", "a print for a name not listened to is refused");
  const wrong = c.add(pr({}), { session: DAY });
  want(wrong.ok === false && wrong.why === "session", "a print for another session is refused");

  const b = P.createPrintBook();
  b.open(NAME, T0, DAY);
  const L = P.PRINTS_LIMITS;
  let bull = 0;
  for (let i = 0; i < L.bucketsMax + 6; i++) {
    const p = pr({ at: T0 + i * L.bucketMs + 1000, size: 1, price: 1, bid: 0.9, ask: 1 });
    b.add(p, { session: DAY });
    if (i >= 6) bull += centsOf(p);
  }
  b.add(pr({ at: T0 + 1000, size: 1, price: 1, bid: 0.9, ask: 1 }), { session: DAY });
  const br = rowObj(b.row(NAME, T0 + 40 * L.bucketMs));
  want(br.spark.length === L.bucketsMax, `at most ${L.bucketsMax} buckets (${br.spark.length})`);
  same(br.spark.reduce((s, x) => s + x[1], 0), bull, "the oldest buckets give way to the newest, and an old print adds to no bucket");
  same(br.n, L.bucketsMax + 7, "every print still counts in the totals");

  const s = P.createPrintBook({ limits: { ...L, seenMax: 50 } });
  s.open(NAME, T0, DAY);
  for (let i = 0; i < 120; i++) s.add(pr({ id: "s-" + i, size: 1, price: 1, bid: 0.9, ask: 1 }), { session: DAY });
  const again = s.add(pr({ id: "s-119", size: 1, price: 1, bid: 0.9, ask: 1 }), { session: DAY });
  want(again.ok === false && again.why === "duplicate", "the newest ids are remembered");

  const f = P.shapePrints(book, [], { at: T0 + 1000, session: DAY, every: true });
  want(f.k === "tr" && f.items.length === 1 && f.items[0][0] === NAME && f.meta.cols === P.PRINT_FIELDS, "every: a frame of every name even with no new print");
  const g = P.shapePrints(book, [pr({ size: 1, price: 1, bid: 0.9, ask: 1 }), { nope: 1 }, rows[0].print], { at: T0 + 2000, session: DAY });
  same([g.items.length, g.meta.read, g.meta.unshaped, g.meta.duplicate], [1, 3, 1, 1], "a batch counts what it read, what it could not shape and what it had seen");
  same(g.vendorAt, g.items[0][col.lastAt], "the frame is stamped by the newest print");
  return bad;
}

{
  const bad = bookBattery(REAL);
  deep(bad, [], "the print book adds every print where its side, lean, multiplier and window put it");
  ok(Object.isFrozen(REAL.PRINT_FIELDS) && Object.isFrozen(REAL.PRINTS_LIMITS), "the tables are frozen");
  deep(RT.RT_ROW_FIELDS.tr, REAL.PRINT_FIELDS, "the rail's row columns are the book's");
  eq(RT.RT_TOPICS.tr.rowMax, REAL.PRINTS_LIMITS.namesMax, "the rail holds a row a name listened to");
  deep(SOCK.wantChannels({ topics: new Set(["tr"]), trades: ["SYX101", "bad name", "SYX202", "SYX303", "SYX404"] }).map((w) => w.channel), ["option_trades:SYX101", "option_trades:SYX202"], "the first three names asked for, valid ones only");
  deep(SOCK.wantChannels({ topics: new Set(["px"]), focus: ["SYX101"], trades: ["SYX101"] }).map((w) => w.channel), ["price:SYX101"], "no print channel unless prints are demanded");
  deep(SOCK.channelTopic("option_trades:BRK.B"), { k: "tr", name: "BRK.B" }, "a print channel is tr");
  deep(SOCK.channelTopic("option_trades"), { k: "wf", name: null }, "the firehose of every print is the Waterfall's, for no one name");
  ok(SOCK.SOCKET_LIMITS.joinMax >= 3 + SOCK.SOCKET_LIMITS.pxMax + SOCK.SOCKET_LIMITS.gxMax + SOCK.SOCKET_LIMITS.trMax, "room on one connection for every channel the hub can want");
  deep([REAL.notionalAgrees(2000, 10, 2, 100), REAL.notionalAgrees(200, 10, 2, 100), REAL.notionalAgrees(1, 1, 0.01, 100), REAL.notionalAgrees(null, 1, 1, 100)], [true, false, true, false], "a premium agrees with size times price times the multiplier, to the cent");
}

function srig(H, { start = T0, env = {} } = {}) {
  const state = { t: start };
  const vendor = createFakeVendor({ session: DAY, clock: () => state.t });
  const fake = createFakeVendorSocket({ clock: () => state.t });
  const timers = createVirtualTimers(() => state.t);
  const open = [];
  const hub = H.createHub({
    env: { FLOWS_RT_MODE: "on", FLOWS_RT_AUDIENCE: "owner", FLOWS_RT_UPSTREAM: "socket", UW_API_KEY: SKEY, UW_BASE: "http://uw.test", ...env },
    now: () => state.t, fetchImpl: fetchFor(vendor), connect: fake.connect, timers, random: () => 0.5, log: () => {},
    host: { sockets: () => open.filter((s) => s.readyState === 1), wake() {} }, loadRoster: async () => null,
  });
  const join = (f, topics = ["px", "tr"]) => {
    const ws = {
      readyState: 1, att: null, sent: [], exp: Date.now() + 3600e3,
      send(text) { ws.sent.push(JSON.parse(text)); },
      close() { ws.readyState = 3; },
      serializeAttachment(a) { ws.att = JSON.parse(JSON.stringify(a)); },
      deserializeAttachment() { return ws.att; },
    };
    open.push(ws);
    hub.admit(ws, { u: "anilkaya", exp: ws.exp, uep: null, topics, f });
    return ws;
  };
  const settle = async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); };
  const run = async (seconds, stepMs = 250) => {
    for (let i = 0; i < seconds * 1000 / stepMs; i++) {
      await hub.tick();
      await settle();
      state.t += stepMs;
      timers.fire(state.t);
      await settle();
    }
  };
  return { hub, state, fake, join, run };
}

const trRows = (ws) => ws.sent.filter((f) => f.k === "tr").flatMap((f) => f.rows);
const lastRow = (ws, t) => trRows(ws).filter((r) => r[0] === t).at(-1);

async function hubBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const r = srig(H);
  const a = r.join(NAME);
  r.join("SYX202", ["px"]);
  await r.run(3);
  want(r.fake.joined().includes("option_trades:" + NAME), "the hub joins the prints channel of the name a member reads");
  seq = 0;
  const batch = [pr({ size: 10, price: 2, delta: "0.5" }), pr({ type: "put", tags: ["bid_side"], price: 1, bid: 1, ask: 1.1, size: 5, delta: "-0.4" })];
  for (const p of batch) r.fake.push("option_trades:" + NAME, p);
  r.fake.push("option_trades:" + NAME, { ...pr({}), underlying_symbol: "SYX999" });
  await r.run(1);
  const row = lastRow(a, NAME);
  want(Array.isArray(row), "the member receives a prints row");
  if (row) {
    const o = rowObj(row);
    want(o.n === 2 && o.prem === 200000 + 50000 && o.bull === 250000 && o.ask === 200000 && o.bid === 50000, `the row adds the two prints (${JSON.stringify([o.n, o.prem, o.bull])})`);
    want(o.dlt === 50000 + 20000 && o.dltN === 2, "delta dollars of both prints");
  }
  const st = r.hub.status();
  want(st.upstream.socket.mismatch >= 1, "a print for another name on the channel is counted and dropped");
  const fr = a.sent.filter((f) => f.k === "tr").at(-1);
  want(fr && fr.fresh && fr.fresh.state === "live", `prints are live while the channel is acknowledged (${fr && fr.fresh && fr.fresh.state})`);

  r.fake.dropAll(1006);
  await r.run(4);
  r.fake.push("option_trades:" + NAME, pr({ size: 1, price: 1, bid: 0.9, ask: 1 }));
  await r.run(1);
  const after = lastRow(a, NAME);
  const ao = after ? rowObj(after) : null;
  want(ao && ao.gaps === 1, `a dropped connection is a gap in the row (${ao && ao.gaps})`);
  want(ao && ao.cov < ao.at - ao.since, "and the time it was down is not counted as listened");
  want(ao && ao.n === 3, "and prints after the reconnect are counted");

  a.close();
  const recycles = r.hub.status().upstream.socket.prints.recycles;
  await r.run(REAL.PRINTS_LIMITS.staleMs / 1000 + 5);
  const st2 = r.hub.status().upstream.socket;
  want(st2.prints.recycles === recycles + 1, `a prints channel nobody reads is left by recycling the connection once (${st2.prints.recycles - recycles})`);
  want(!r.fake.joined().includes("option_trades:" + NAME), "and it is not joined again");
  want(st2.prints.names.length === 0, "and the book forgets the name");
  want(st2.connected === true && r.fake.joined().includes("price:SYX202"), "while the other member's channels stay joined");

  const names = ["SYX301", "SYX302", "SYX303", "SYX304", "SYX305"];
  let got = 0;
  for (const t of names) {
    const ws = r.join(t);
    await r.run(3);
    r.fake.push("option_trades:" + t, pr({ t, size: 2, price: 1, bid: 0.9, ask: 1, at: r.state.t - 100 }));
    await r.run(1);
    if (Array.isArray(lastRow(ws, t))) got++;
    ws.close();
    await r.run(2);
  }
  want(got === names.length, `every name read in turn gets its prints, the fourth and fifth too, because a name nobody reads gives up its row (${got} of ${names.length})`);
  return bad;
}

{
  const bad = await hubBattery(HUB);
  deep(bad, [], "the hub joins, books, marks gaps and leaves the prints channel as stated");
}

const PRINT_PLANTS = [
  { id: "lean-ignores-side", transforms: [["const lean = c.side * p.kind;", "const lean = Math.abs(c.side) * p.kind;"]] },
  { id: "dropped-counted", transforms: [["      s.dropped++;\n      s.droppedPrem += p.cents;\n      return { ok: true, t: p.t, dropped: true };", "      s.dropped++;\n      s.droppedPrem += p.cents;"]] },
  { id: "no-dedupe", transforms: [["if (!remember(s, p.id)) return", "if (false) return"]] },
  { id: "fixed-multiplier", transforms: [["const mult = multiplierOf(p.t);", "const mult = PRINT_MULTIPLIER;"]] },
  { id: "no-notional-check", transforms: [[" && notionalAgrees(c.premium, c.size, c.price, mult)", ""]] },
  { id: "gap-not-counted", transforms: [["      s.liveFrom = null;\n      s.gaps++;", "      s.liveFrom = null;"]] },
  { id: "down-time-counted", transforms: [["      s.cov += Math.max(0, at - s.liveFrom);\n      s.liveFrom = null;", "      s.liveFrom = null;"], ["const cov = s.cov + (s.liveFrom !== null ? Math.max(0, at - s.liveFrom) : 0);", "const cov = at - s.since;"]] },
  { id: "paused-prints-counted", transforms: [["if (s.liveFrom === null) return { ok: false, why: \"paused\", t: p.t };", ""]] },
  { id: "mid-by-quote-alone", transforms: [["else if (atMid(c)) s.mid += p.cents;", "else if (c.tier === \"m\") s.mid += p.cents;"]] },
  { id: "mid-as-none", transforms: [["else if (atMid(c)) s.mid += p.cents;", ""]] },
  { id: "buckets-unbounded", transforms: [["if (s.buckets.size > limits.bucketsMax) {", "if (false) {"]] },
  { id: "dollars-not-cents", transforms: [["const cents = cv.cents;", "const cents = Math.trunc(cv.cents / 100);"]] },
  { id: "session-kept", transforms: [["if (s && s.session === session) {", "if (s) {"]] },
  { id: "every-ignored", transforms: [["const names = every ? book.names() : [...touched];", "const names = [...touched];"]] },
];

const HUB_PLANTS = [
  { id: "stale-channel-kept", transforms: [["if (at - since >= PRINTS_LIMITS.staleMs) return false;", "if (false) return false;"]] },
  { id: "drop-not-paused", transforms: [["    gen++;\n    book.pause(now());", "    gen++;"]] },
  { id: "prints-never-wanted", transforms: [["if (st.topics.has(\"tr\")) tr.push(st.f);", ""]] },
  { id: "rows-of-departed-names-kept", transforms: [["    keepNames(this.topics.tr.state, this.trNames);\n", ""]] },
];

{
  let killed = 0;
  for (const m of PRINT_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-prints.js", m.transforms);
    const bad = bookBattery(mod);
    ok(bad.length > 0, `planted: ${m.id} is caught by the book battery`);
    if (bad.length) killed++;
  }
  for (const m of HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const bad = await hubBattery(mod);
    ok(bad.length > 0, `planted: ${m.id} is caught by the hub battery`);
    if (bad.length) killed++;
  }
  eq(killed, PRINT_PLANTS.length + HUB_PLANTS.length, "every planted wrong build fails");
}

console.log(`flows-rt-prints: ${checks} checks passed`);
