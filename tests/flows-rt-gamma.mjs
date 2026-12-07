import assert from "node:assert/strict";
import * as RT from "../shared/flows-rt.js";
import * as SOCK from "../shared/flows-rt-socket.js";
import * as REAL from "../shared/flows-rt-gamma.js";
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
const SKEY = "sock-key-gamma-6f5e4d3c2b1a";
const NAME = "SYX101";
const EXP = "2026-10-16";

const gs = (o = {}) => ({
  ticker: NAME, expiry: EXP, timestamp: T0 + 5000, strike: "290", price: "562.96",
  call_gamma_oi: "174792.59", put_gamma_oi: "-1172037.66",
  call_gamma_ask_vol: "-4064.62", call_gamma_bid_vol: "11532.18", put_gamma_ask_vol: "-140.95", put_gamma_bid_vol: "95.73",
  call_delta_oi: "0.4521", put_delta_oi: "-0.3812",
  ...o,
});

const TABLE = [
  ["the documented example: the book is call plus put gamma on open interest, the day the four side legs, in cents as the feed signs them", gs(), [NAME, EXP, 290, T0 + 5000, -99724507, 742234]],
  ["a half strike", gs({ strike: "562.5" }), [NAME, EXP, 562.5, T0 + 5000, -99724507, 742234]],
  ["a strike sent as a number", gs({ strike: 100 }), [NAME, EXP, 100, T0 + 5000, -99724507, 742234]],
  ["a lower-case ticker is read upper case", gs({ ticker: " syx101 " }), [NAME, EXP, 290, T0 + 5000, -99724507, 742234]],
  ["a book with no side legs has no day figure, never zero", gs({ call_gamma_ask_vol: undefined, call_gamma_bid_vol: undefined, put_gamma_ask_vol: undefined, put_gamma_bid_vol: undefined }), [NAME, EXP, 290, T0 + 5000, -99724507, null]],
  ["side legs with no book have no book figure", gs({ call_gamma_oi: undefined, put_gamma_oi: undefined }), [NAME, EXP, 290, T0 + 5000, null, 742234]],
  ["one book leg present: the other is not there, so the book is that leg", gs({ put_gamma_oi: "" }), [NAME, EXP, 290, T0 + 5000, 17479259, 742234]],
  ["a half cent is rounded to even", gs({ call_gamma_oi: "0.005", put_gamma_oi: "0.015" }), [NAME, EXP, 290, T0 + 5000, 2, 742234]],
  ["no leg at all", gs({ call_gamma_oi: undefined, put_gamma_oi: undefined, call_gamma_ask_vol: undefined, call_gamma_bid_vol: undefined, put_gamma_ask_vol: undefined, put_gamma_bid_vol: undefined }), null],
  ["a leg that is not a decimal refuses the row", gs({ put_gamma_bid_vol: "12e3" }), null],
  ["a strike of zero", gs({ strike: "0" }), null],
  ["a strike in exponent form", gs({ strike: "1e3" }), null],
  ["an expiry that is not a calendar day", gs({ expiry: "2026-02-30" }), null],
  ["no expiry", gs({ expiry: undefined }), null],
  ["a time that is not milliseconds", gs({ timestamp: "2026-09-30T14:00:05Z" }), null],
  ["no ticker", gs({ ticker: "" }), null],
  ["an array", [gs()], null],
];

function leafBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  for (const [title, payload, expect] of TABLE) {
    let got;
    try { got = M.gammaRowOf(payload); } catch (e) { got = "threw " + e.message; }
    want(JSON.stringify(got) === JSON.stringify(expect), `${title}: ${JSON.stringify(got)} is not ${JSON.stringify(expect)}`);
  }
  const f = M.shapeGamma([
    gs({ timestamp: T0 + 1000, call_gamma_oi: "100.00" }),
    gs({ timestamp: T0 + 3000, call_gamma_oi: "300.00" }),
    gs({ timestamp: T0 + 2000, call_gamma_oi: "200.00" }),
    gs({ strike: "300", timestamp: T0 + 2500 }),
    gs({ ticker: "SYA202", timestamp: T0 + 4000 }),
    gs({ ticker: "SYB303", timestamp: easternInstant("2026-09-29", 15 * 60) }),
    gs({ expiry: "2026-09-29", timestamp: T0 + 4500 }),
    { ticker: NAME },
  ], { at: T0 + 6000, session: DAY });
  want(f.k === "gs" && f.items.length === 3, `the frame holds one row a name, expiry and strike of the session (${f.items.length})`);
  want(f.items.map((r) => r[0] + ":" + r[2]).join(",") === "SYA202:290," + NAME + ":290," + NAME + ":300", `sorted by ticker, expiry and strike (${f.items.map((r) => r[0] + ":" + r[2]).join(",")})`);
  const row = f.items.find((r) => r[0] === NAME && r[2] === 290);
  want(row && row[3] === T0 + 3000 && row[4] === 30000 - 117203766, `the newest row of a strike wins, whatever order the batch arrived in (${row && row[3]})`);
  want(f.vendorAt === T0 + 4000, "the frame's vendor time is its newest row's");
  want(f.meta.read === 8 && f.meta.unshaped === 1 && f.meta.refused === 1 && f.meta.expired === 1, `one unshaped, one of another session and one past expiry counted (${JSON.stringify(f.meta)})`);
  want(JSON.stringify(f.meta.cols) === JSON.stringify(M.GAMMA_FIELDS), "the frame names its columns");

  const st = M.createGammaState();
  const r1 = [NAME, EXP, 290, T0 + 1000, 10, 20];
  want(M.mergeGamma(st, [r1]).length === 1, "a new row is a change");
  want(M.mergeGamma(st, [[NAME, EXP, 290, T0 + 500, 99, 99]]).length === 0 && st.rows.get(NAME + "|" + EXP + "|290")[4] === 10, "an older row that arrives later changes nothing");
  want(M.mergeGamma(st, [[NAME, EXP, 290, T0 + 2000, 10, 20]]).length === 0 && st.rows.get(NAME + "|" + EXP + "|290")[3] === T0 + 2000, "the same figures later move the row's time and are not a change");
  want(M.mergeGamma(st, [[NAME, EXP, 290, T0 + 3000, 11, 20]]).length === 1, "a new figure is a change");
  const big = M.createGammaState();
  const rows = [];
  for (let i = 0; i < 120; i++) rows.push(["SYA202", EXP, 100 + i, T0 + i, i, i]);
  M.mergeGamma(big, rows, { cap: 100 });
  want(big.rows.size === 90 && big.evicted === 30, `over its cap the state drops its oldest rows down to nine tenths of the cap (${big.rows.size}, ${big.evicted})`);
  want(!big.rows.has("SYA202|" + EXP + "|100") && big.rows.has("SYA202|" + EXP + "|219"), "the oldest go and the newest stay");
  const two = M.createGammaState();
  M.mergeGamma(two, [[NAME, EXP, 1, T0, 1, 1], ["SYA202", EXP, 1, T0, 1, 1], ["SYB303", EXP, 1, T0, 1, 1]]);
  want(M.keepGammaNames(two, [NAME]) === 2 && two.rows.size === 1, "a name no member reads gives up its rows");
  want(JSON.stringify(M.gammaSnapshot(two)) === JSON.stringify([[NAME, EXP, 1, T0, 1, 1]]), "the snapshot is the rows held, in order");
  const book = M.createGammaState();
  const cells = [];
  for (let e = 0; e < 31; e++) for (let k = 0; k < 200; k++) cells.push([NAME, "2026-" + String(10 + Math.floor(e / 28)).padStart(2, "0") + "-" + String(1 + (e % 28)).padStart(2, "0"), 100 + k, T0 + e * 200 + k, k, null]);
  M.mergeGamma(book, cells);
  want(book.rows.size === 6200 && book.evicted === 0, `a whole book the size the probe measured for the index fund (6,106 cells) is held without eviction (${book.rows.size}, ${book.evicted})`);
  want(M.GAMMA_LIMITS.pendingMax >= 6200, "and fits one flush of the socket's queue");
  return bad;
}

{
  deep(leafBattery(REAL), [], "the strike gamma leaf reads the feed's strike rows exactly, keeps the newest a strike, refuses another session and a past expiry, caps its rows and forgets departed names");
  deep(REAL.GAMMA_FIELDS, ["t", "e", "k", "at", "oi", "day"], "the row's columns");
  deep(REAL.GAMMA_BOOK, ["call_gamma_oi", "put_gamma_oi"], "the book is the open-interest gamma of calls and puts");
  deep(REAL.GAMMA_DAY, ["call_gamma_ask_vol", "call_gamma_bid_vol", "put_gamma_ask_vol", "put_gamma_bid_vol"], "the day is the four side legs of today's volume");
  ok(RT.RT_TOPIC_KEYS.includes("gs") && RT.RT_SOCKET_ONLY.includes("gs"), "the strike gamma topic is a socket-only topic of the rail");
  deep(RT.RT_ROW_FIELDS.gs, REAL.GAMMA_FIELDS, "and its rows are the leaf's");
  eq(RT.RT_TOPICS.gs.rowMax, REAL.GAMMA_LIMITS.rowsMax * REAL.GAMMA_LIMITS.namesMax, "its cap is the rows a name for each name it listens to");
  deep(RT.RT_UPSTREAM.gs.channels, ["gex_strike_expiry:<T>"], "its channel is the name's strike and expiry gamma");
  ok(SOCK.SOCKET_TOPICS.includes("gs"), "the socket upstream carries it");
  deep(SOCK.channelTopic("gex_strike_expiry:" + NAME), { k: "gs", name: NAME }, "the channel maps back to the topic and the name");
  const want = SOCK.wantChannels({ topics: new Set(["gs", "px"]), focus: [NAME], strikes: ["SYA1", NAME, "SYB2"] });
  deep(want.filter((w) => w.k === "gs").map((w) => w.channel), ["gex_strike_expiry:SYA1", "gex_strike_expiry:" + NAME], "at most two names' strike gamma channels are joined");
  deep(SOCK.wantChannels({ topics: new Set(["px"]), focus: [NAME], strikes: [NAME] }).filter((w) => w.k === "gs"), [], "and none when no member asks for the topic");
  ok(SOCK.SOCKET_LIMITS.joinMax >= 3 + SOCK.SOCKET_LIMITS.pxMax + SOCK.SOCKET_LIMITS.gxMax + SOCK.SOCKET_LIMITS.trMax + SOCK.SOCKET_LIMITS.nfMax + SOCK.SOCKET_LIMITS.gsMax, "room on one connection for every channel the hub can want");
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
  const join = (f, topics = ["px", "gs"]) => {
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

const gsRows = (ws) => ws.sent.filter((f) => f.k === "gs").flatMap((f) => f.rows);
const rowOf = (ws, t, k) => gsRows(ws).filter((r) => r[0] === t && r[2] === k).at(-1);

async function hubBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const r = srig(H);
  const a = r.join(NAME);
  const bystander = r.join("SYX202", ["px"]);
  await r.run(3);
  want(r.fake.joined().includes("gex_strike_expiry:" + NAME), "the hub joins the strike gamma channel of the name a member reads");
  want(!r.fake.joined().includes("gex_strike_expiry:SYX202"), "and not of a name read by a member who did not ask for it");
  r.fake.push("gex_strike_expiry:" + NAME, gs({ timestamp: r.state.t - 100 }));
  r.fake.push("gex_strike_expiry:" + NAME, gs({ strike: "300", timestamp: r.state.t - 90, call_gamma_oi: "1.00", put_gamma_oi: "-3.00" }));
  r.fake.push("gex_strike_expiry:" + NAME, gs({ ticker: "SYX999", timestamp: r.state.t - 50 }));
  await r.run(1);
  const row = rowOf(a, NAME, 290);
  want(Array.isArray(row), "the member receives a strike row");
  if (row) want(row[1] === EXP && row[4] === -99724507 && row[5] === 742234, `the row is the feed's book and day gamma in cents (${JSON.stringify(row)})`);
  const other = rowOf(a, NAME, 300);
  want(other && other[4] === -200, "every strike of the name travels as its own row");
  want(r.hub.status().upstream.socket.mismatch >= 1, "a row for another name on the channel is counted and dropped");
  const fr = a.sent.filter((f) => f.k === "gs").at(-1);
  want(fr && fr.fresh && fr.fresh.state === "live", `strike gamma is live while the channel is acknowledged (${fr && fr.fresh && fr.fresh.state})`);
  r.fake.push("gex_strike_expiry:" + NAME, gs({ timestamp: r.state.t - 5000, call_gamma_oi: "1.00" }));
  await r.run(1);
  const kept = rowOf(a, NAME, 290);
  want(kept && kept[4] === -99724507, "an older row that arrives later does not replace a newer one");

  a.close();
  const recycles = r.hub.status().upstream.socket.prints.recycles;
  await r.run(REAL.GAMMA_LIMITS.staleMs / 1000 + 5);
  const st = r.hub.status().upstream.socket;
  want(st.prints.recycles === recycles + 1, `a strike gamma channel nobody reads is left by recycling the connection once (${st.prints.recycles - recycles})`);
  want(!r.fake.joined().includes("gex_strike_expiry:" + NAME), "and it is not joined again");
  want(st.strikes.names.length === 0, "and the hub lists no name");
  want(st.connected === true && r.fake.joined().includes("price:SYX202"), "while the other member's channels stay joined");

  const names = ["SYX301", "SYX302", "SYX303", "SYX304"];
  let got = 0;
  for (const t of names) {
    const ws = r.join(t);
    await r.run(3);
    r.fake.push("gex_strike_expiry:" + t, gs({ ticker: t, timestamp: r.state.t - 100 }));
    await r.run(1);
    if (Array.isArray(rowOf(ws, t, 290))) got++;
    ws.close();
    await r.run(2);
  }
  want(got === names.length, `every name read in turn gets its strike rows (${got} of ${names.length})`);
  want(r.hub.status().roster.strikes.length === 0, "and once nobody reads them the hub lists none");
  const late = r.join("SYX401");
  await r.run(2);
  const hello = late.sent.find((f) => f.k === "ctl" && f.t === "hello");
  const snap = hello && Array.isArray(hello.rows) ? hello.rows.find((f) => f && f.k === "gs") : null;
  const sentNames = snap ? [...new Set(snap.rows.map((x) => x[0]))] : null;
  want(snap && sentNames.every((t) => t === "SYX401"), `a member who arrives later is sent no row of another name (${JSON.stringify(sentNames)})`);
  const heldNames = [...new Set([...r.hub.topics.gs.state.rows.values()].map((x) => x[0]))];
  want(heldNames.every((t) => t === "SYX401"), `and the hub keeps no row of a name nobody reads (${JSON.stringify(heldNames)})`);
  late.close();
  bystander.close();
  await r.run(2);

  const p = r.join("SYX501");
  const q = r.join("SYX502");
  const blind = r.join(null, ["px", "gs"]);
  await r.run(3);
  r.fake.push("gex_strike_expiry:SYX501", gs({ ticker: "SYX501", timestamp: r.state.t - 100 }));
  r.fake.push("gex_strike_expiry:SYX502", gs({ ticker: "SYX502", timestamp: r.state.t - 100 }));
  r.fake.push("gex_strike_expiry:SYX502", gs({ ticker: "SYX502", strike: "310", timestamp: r.state.t - 90 }));
  await r.run(1);
  r.fake.push("gex_strike_expiry:SYX501", gs({ ticker: "SYX501", strike: "320", timestamp: r.state.t - 80 }));
  r.fake.push("gex_strike_expiry:SYX502", gs({ ticker: "SYX502", strike: "330", timestamp: r.state.t - 80 }));
  await r.run(1);
  const pNames = [...new Set(gsRows(p).map((x) => x[0]))];
  const qNames = [...new Set(gsRows(q).map((x) => x[0]))];
  want(JSON.stringify(pNames) === JSON.stringify(["SYX501"]), `a member is sent the strike rows of the name it reads and of no other (${JSON.stringify(pNames)})`);
  want(JSON.stringify(qNames) === JSON.stringify(["SYX502"]) && gsRows(q).length >= 2, `whichever name that is (${JSON.stringify(qNames)}, ${gsRows(q).length} rows)`);
  const seqOf = (ws) => ws.sent.filter((f) => f.k === "gs").map((f) => f.sq).join(",");
  const deltasOf = (ws) => ws.sent.filter((f) => f.k === "gs" && !f.snap && f.rows.length > 0).length;
  want(deltasOf(p) >= 1 && deltasOf(q) >= 1, `after the first snapshot the rows travel as deltas (${deltasOf(p)}, ${deltasOf(q)})`);
  want(seqOf(p).includes(",") && seqOf(p) === seqOf(q) && seqOf(q) === seqOf(blind), `every member of the topic gets every frame, so the sequence has no gap (${seqOf(p)} | ${seqOf(q)} | ${seqOf(blind)})`);
  want(blind.sent.some((f) => f.k === "gs") && gsRows(blind).length === 0, "a member that reads no name gets the frames with no row");
  r.hub.onMessage(p, JSON.stringify({ t: "sub", k: ["px", "gs"], f: "SYX502" }));
  const moved = p.sent.filter((f) => f.k === "gs").at(-1);
  const movedNames = moved ? [...new Set(moved.rows.map((x) => x[0]))] : null;
  want(moved && moved.snap === true && JSON.stringify(movedNames) === JSON.stringify(["SYX502"]), `a member that turns to another name is sent that name's rows at once (${JSON.stringify(moved && { snap: moved.snap, names: movedNames })})`);
  const snapBody = await r.hub.snap(["gs"], "SYX501");
  const snapNames = [...new Set(snapBody.frames.find((f) => f.k === "gs").rows.map((x) => x[0]))];
  want(JSON.stringify(snapNames) === JSON.stringify(["SYX501"]), `a snapshot read names its one name's rows (${JSON.stringify(snapNames)})`);
  return bad;
}

{
  deep(await hubBattery(HUB), [], "the hub joins, relays, keeps the newest and leaves the strike gamma channel as stated");
}

const LEAF_PLANTS = [
  { id: "sign-refused", transforms: [["const c = centsOf(v, { signed: true });", "const c = centsOf(v);"]] },
  { id: "day-legs-as-book", transforms: [["const oi = legsCents(payload, GAMMA_BOOK);", "const oi = legsCents(payload, GAMMA_DAY);"]] },
  { id: "missing-leg-refuses-row", transforms: [["    if (v === undefined || v === null || v === \"\") continue;", "    if (v === undefined || v === null || v === \"\") return undefined;"]] },
  { id: "session-not-checked", transforms: [["      if (easternDay(row[3]) !== session) { refused++; continue; }\n", ""]] },
  { id: "past-expiry-kept", transforms: [["      if (row[1] < session) { expired++; continue; }\n", ""]] },
  { id: "last-arrival-wins", transforms: [["    if (!held || row[3] >= held[3]) latest.set(key, row);", "    latest.set(key, row);"]] },
  { id: "strike-any-number", transforms: [["  if (!STRIKE_RE.test(text)) return null;\n", ""]] },
  { id: "dollars-not-cents", transforms: [["  return Number.isSafeInteger(total) ? total : undefined;", "  return Number.isSafeInteger(total) ? Math.trunc(total / 100) : undefined;"]] },
  { id: "older-replaces", transforms: [["      if (it[3] < prev[3]) continue;\n", ""]] },
  { id: "no-eviction", transforms: [["  if (state.rows.size > cap) {", "  if (false) {"]] },
  { id: "names-not-forgotten", transforms: [["if (!keep.has(row[0])) { state.rows.delete(key); gone++; }", "if (false) { gone++; }"]] },
  { id: "book-cap-of-release-2-33-draft", transforms: [["  rowsMax: 8000,", "  rowsMax: 3000,"]] },
  { id: "queue-of-release-2-33-draft", transforms: [["  pendingMax: 8000,", "  pendingMax: 2400,"]] },
];

const HUB_PLANTS = [
  { id: "gamma-never-wanted", transforms: [["        if (st.topics.has(\"gs\")) gs.push(st.f);\n", ""]] },
  { id: "stale-gamma-kept", transforms: [[" && !channel.startsWith(\"gex_strike_expiry:\")) continue;", ") continue;"]] },
  { id: "gamma-another-name", transforms: [["      if (tickerOfPayload(payload) !== name) { counters.mismatch++; return; }\n      const key = name", "      const key = name"]] },
  { id: "rows-of-departed-names-kept", transforms: [["    keepGammaNames(this.topics.gs.state, this.gsNames);\n", ""]] },
  { id: "deltas-of-every-name", transforms: [["text = JSON.stringify(frame(k, { ...base, rows: rowsForName(k, rows, f) }));", "text = JSON.stringify(frame(k, { ...base, rows }));"]] },
  { id: "snapshots-of-every-name", transforms: [["rows: rowsForName(k, snapshotRows(k, t.state, t.readAt), f) });", "rows: snapshotRows(k, t.state, t.readAt) });"]] },
  { id: "one-delta-for-every-member", transforms: [["      const key = named ? f : \"*\";\n      let text = deltas.get(key);", "      const key = \"*\";\n      let text = deltas.get(key);"]] },
  { id: "turn-to-another-name-not-resent", transforms: [[" && !(RT_PER_NAME.includes(k) && st.f !== was)", ""]] },
  { id: "snap-read-without-its-name", transforms: [["    const frames = ks.map((k) => this.snapshotFrame(k, at, f));", "    const frames = ks.map((k) => this.snapshotFrame(k, at));"]] },
];

{
  let killed = 0;
  for (const m of LEAF_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-gamma.js", m.transforms);
    const caught = leafBattery(mod).length > 0;
    ok(caught, `planted: ${m.id} is caught by the leaf battery`);
    if (caught) killed++;
  }
  for (const m of HUB_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-hub.js", m.transforms);
    const caught = (await hubBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub battery`);
    if (caught) killed++;
  }
  eq(killed, LEAF_PLANTS.length + HUB_PLANTS.length, "every planted wrong build fails");
}

console.log(`flows-rt-gamma: ${checks} checks passed`);
