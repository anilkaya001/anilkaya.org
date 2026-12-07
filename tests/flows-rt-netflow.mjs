import assert from "node:assert/strict";
import * as RT from "../shared/flows-rt.js";
import * as SOCK from "../shared/flows-rt-socket.js";
import * as REAL from "../shared/flows-rt-netflow.js";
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
const SKEY = "sock-key-netflow-5e4d3c2b1a09";
const NAME = "SYX101";

const nf = (o = {}) => ({ ticker: NAME, net_call_prem: "1716.00", net_call_vol: 6, net_put_prem: "1990.00", net_put_vol: 17, time: T0 + 5000, ...o });

const TABLE = [
  ["the documented example", nf(), [NAME, T0 + 5000, 171600, 199000, -27400, 6, 17]],
  ["negative running totals read exactly", nf({ net_call_prem: "-218102.0", net_put_prem: "488078.25" }), [NAME, T0 + 5000, -21810200, 48807825, -70618025, 6, 17]],
  ["a half cent is rounded to even", nf({ net_call_prem: "0.005", net_put_prem: "0.015" }), [NAME, T0 + 5000, 0, 2, -2, 6, 17]],
  ["a premium sent as a number is read by its own digits", nf({ net_call_prem: 1234.56, net_put_prem: -0.1 }), [NAME, T0 + 5000, 123456, -10, 123466, 6, 17]],
  ["a lower-case ticker is read upper case", nf({ ticker: " syx101 " }), [NAME, T0 + 5000, 171600, 199000, -27400, 6, 17]],
  ["a volume that is not a whole number is no volume, never zero", nf({ net_call_vol: 1.5, net_put_vol: "3" }), [NAME, T0 + 5000, 171600, 199000, -27400, null, null]],
  ["no ticker", nf({ ticker: "" }), null],
  ["a time that is not milliseconds", nf({ time: "2026-09-30T14:00:05Z" }), null],
  ["no call premium", nf({ net_call_prem: undefined }), null],
  ["a premium that is not a decimal", nf({ net_put_prem: "12e3" }), null],
  ["an array", [nf()], null],
];

function leafBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  for (const [title, payload, expect] of TABLE) {
    let got;
    try { got = M.netFlowOf(payload); } catch (e) { got = "threw " + e.message; }
    want(JSON.stringify(got) === JSON.stringify(expect), `${title}: ${JSON.stringify(got)} is not ${JSON.stringify(expect)}`);
  }
  const f = M.shapeNetFlow([
    nf({ time: T0 + 1000, net_call_prem: "100.00" }),
    nf({ time: T0 + 3000, net_call_prem: "300.00" }),
    nf({ time: T0 + 2000, net_call_prem: "200.00" }),
    nf({ ticker: "SYA202", time: T0 + 4000 }),
    nf({ ticker: "SYB303", time: easternInstant("2026-09-29", 15 * 60) }),
    { ticker: NAME },
  ], { at: T0 + 6000, session: DAY });
  want(f.k === "nf" && f.items.length === 2, `the frame holds one row a name of the session (${f.items.length})`);
  want(f.items.map((r) => r[0]).join(",") === "SYA202," + NAME, "sorted by ticker");
  const row = f.items.find((r) => r[0] === NAME);
  want(row && row[1] === T0 + 3000 && row[2] === 30000, `the newest running total of a name wins, whatever order the batch arrived in (${row && row[1]})`);
  want(f.vendorAt === T0 + 4000, "the frame's vendor time is its newest row's");
  want(f.meta.read === 6 && f.meta.unshaped === 1 && f.meta.refused === 1, `one unshaped and one of another session counted (${JSON.stringify(f.meta)})`);
  want(JSON.stringify(f.meta.cols) === JSON.stringify(M.NETFLOW_FIELDS), "the frame names its columns");
  return bad;
}

{
  deep(leafBattery(REAL), [], "the net flow leaf reads the feed's running totals exactly, keeps the newest a name and refuses another session");
  deep(REAL.NETFLOW_FIELDS, ["t", "at", "ncp", "npp", "net", "ncv", "npv"], "the row's columns");
  ok(RT.RT_TOPIC_KEYS.includes("nf") && RT.RT_SOCKET_ONLY.includes("nf"), "the net flow topic is a socket-only topic of the rail");
  deep(RT.RT_ROW_FIELDS.nf, REAL.NETFLOW_FIELDS, "and its rows are the leaf's");
  eq(RT.RT_TOPICS.nf.rowMax, REAL.NETFLOW_LIMITS.namesMax, "one row a name, at most the names it listens to");
  deep(RT.RT_UPSTREAM.nf.channels, ["net_flow:<T>"], "its channel is the name's net flow channel");
  ok(SOCK.SOCKET_TOPICS.includes("nf"), "the socket upstream carries it");
  deep(SOCK.channelTopic("net_flow:" + NAME), { k: "nf", name: NAME }, "the channel maps back to the topic and the name");
  const many = Array.from({ length: REAL.NETFLOW_LIMITS.namesMax + 10 }, (_, i) => "SYA" + String(100 + i));
  const want = SOCK.wantChannels({ topics: new Set(["nf", "px"]), focus: [NAME], flows: many });
  deep(want.filter((w) => w.k === "nf").map((w) => w.channel), many.slice(0, REAL.NETFLOW_LIMITS.namesMax).map((t) => "net_flow:" + t), `at most ${REAL.NETFLOW_LIMITS.namesMax} names' net flow channels are joined, in the order the hub gives them`);
  eq(REAL.NETFLOW_LIMITS.namesMax, SOCK.SOCKET_LIMITS.pxMax, "as many names' net flow as prices, so every board name the socket prices also has its net premium");
  ok(SOCK.SOCKET_LIMITS.joinMax <= 320 && SOCK.SOCKET_LIMITS.joinMax >= 3 + SOCK.SOCKET_LIMITS.pxMax + SOCK.SOCKET_LIMITS.gxMax + SOCK.SOCKET_LIMITS.trMax + SOCK.SOCKET_LIMITS.nfMax + SOCK.SOCKET_LIMITS.gsMax, "every channel the hub can want fits one connection, inside the 320 joins the probe of 2026-12-07 saw acknowledged");
  const rows = [["SYA1", 1], ["SYB2", 2], ["SYA1", 3]];
  deep(RT.rowsForName("nf", rows, "SYA1"), [["SYA1", 1], ["SYA1", 3]], "a page about one name is sent that name's net flow rows");
  deep(RT.rowsForName("nf", rows, null), rows, "a page about many names, a board, is sent every name's");
  deep(RT.rowsForName("gs", rows, null), [], "while strike gamma, which no board reads, goes to a page about one name only");
  deep(RT.rowsForName("px", rows, "SYA1"), rows, "and a topic that is not per name is sent whole");
  deep(SOCK.wantChannels({ topics: new Set(["px"]), focus: [NAME], flows: [NAME] }).filter((w) => w.k === "nf"), [], "and none when no member asks for the topic");
}

const ROSTER = Array.from({ length: 6 }, (_, i) => ({ t: "SYL" + String(101 + i), s: 90 - i * 5 }));
const rosterOf = () => ({ clock: null, boards: { long: { rows: [ROSTER[0], ROSTER[2], ROSTER[4]] }, short: { rows: [ROSTER[1], ROSTER[3], ROSTER[5]].map((r) => ({ ...r, s: -r.s })) }, watch: { rows: [] } }, focus: null });

function srig(H, { start = T0, env = {}, roster = null } = {}) {
  const state = { t: start };
  const vendor = createFakeVendor({ session: DAY, clock: () => state.t });
  const fake = createFakeVendorSocket({ clock: () => state.t });
  const timers = createVirtualTimers(() => state.t);
  const open = [];
  const hub = H.createHub({
    env: { FLOWS_RT_MODE: "on", FLOWS_RT_AUDIENCE: "owner", FLOWS_RT_UPSTREAM: "socket", UW_API_KEY: SKEY, UW_BASE: "http://uw.test", ...env },
    now: () => state.t, fetchImpl: fetchFor(vendor), connect: fake.connect, timers, random: () => 0.5, log: () => {},
    host: { sockets: () => open.filter((s) => s.readyState === 1), wake() {} }, loadRoster: async () => (roster ? roster() : null),
  });
  const join = (f, topics = ["px", "nf"]) => {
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

const nfRows = (ws) => ws.sent.filter((f) => f.k === "nf").flatMap((f) => f.rows);
const lastRow = (ws, t) => nfRows(ws).filter((r) => r[0] === t).at(-1);

async function hubBattery(H) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const r = srig(H);
  const a = r.join(NAME);
  r.join("SYX202", ["px"]);
  await r.run(3);
  want(r.fake.joined().includes("net_flow:" + NAME), "the hub joins the net flow channel of the name a member reads");
  want(!r.fake.joined().includes("net_flow:SYX202"), "and not of a name read by a member who did not ask for it");
  r.fake.push("net_flow:" + NAME, nf({ time: r.state.t - 100, net_call_prem: "5000.00", net_put_prem: "1250.50" }));
  r.fake.push("net_flow:" + NAME, nf({ ticker: "SYX999", time: r.state.t - 50 }));
  await r.run(1);
  const row = lastRow(a, NAME);
  want(Array.isArray(row), "the member receives a net flow row");
  if (row) want(row[2] === 500000 && row[3] === 125050 && row[4] === 374950, `the row is the feed's running totals in cents and their difference (${JSON.stringify(row)})`);
  want(r.hub.status().upstream.socket.mismatch >= 1, "a total for another name on the channel is counted and dropped");
  const fr = a.sent.filter((f) => f.k === "nf").at(-1);
  want(fr && fr.fresh && fr.fresh.state === "live", `net flow is live while the channel is acknowledged (${fr && fr.fresh && fr.fresh.state})`);
  r.fake.push("net_flow:" + NAME, nf({ time: r.state.t - 5000, net_call_prem: "1.00" }));
  await r.run(1);
  const kept = lastRow(a, NAME);
  want(kept && kept[2] === 500000, "an older running total that arrives later does not replace a newer one");

  a.close();
  const recycles = r.hub.status().upstream.socket.prints.recycles;
  await r.run(REAL.NETFLOW_LIMITS.staleMs / 1000 + 5);
  const st = r.hub.status().upstream.socket;
  want(st.prints.recycles === recycles + 1, `a net flow channel nobody reads is left by recycling the connection once (${st.prints.recycles - recycles})`);
  want(!r.fake.joined().includes("net_flow:" + NAME), "and it is not joined again");
  want(st.netflow.names.length === 0, "and the hub lists no name");
  want(st.connected === true && r.fake.joined().includes("price:SYX202"), "while the other member's channels stay joined");

  const names = ["SYX301", "SYX302", "SYX303", "SYX304", "SYX305"];
  let got = 0;
  for (const t of names) {
    const ws = r.join(t);
    await r.run(3);
    r.fake.push("net_flow:" + t, nf({ ticker: t, time: r.state.t - 100 }));
    await r.run(1);
    if (Array.isArray(lastRow(ws, t))) got++;
    ws.close();
    await r.run(2);
  }
  want(got === names.length, `every name read in turn gets its net flow, the fourth and fifth too, because a name nobody reads gives up its row (${got} of ${names.length})`);
  const heldNf = [...r.hub.topics.nf.state.rows.keys()];
  want(heldNf.length === 0, `and once nobody reads them the hub keeps no row (${heldNf.join(",")})`);

  const b = srig(H, { roster: rosterOf });
  const board = b.join(null, ["px", "nf"]);
  const page = b.join(NAME);
  await b.run(3);
  const nfJoined = b.fake.joined().filter((c) => c.startsWith("net_flow:")).sort();
  const order = [NAME, ...b.hub.rosterOrder()].filter((t, i, all) => all.indexOf(t) === i).slice(0, REAL.NETFLOW_LIMITS.namesMax);
  want(order.length > ROSTER.length + 1 && ROSTER.every((r) => nfJoined.includes("net_flow:" + r.t)), `with a board open the hub joins the net flow of every board name (${nfJoined.length} channels)`);
  want(JSON.stringify(nfJoined) === JSON.stringify(order.map((t) => "net_flow:" + t).sort()), "and of the name a member reads, and nothing else");
  const listed = b.hub.status().upstream.socket.netflow.names;
  want(JSON.stringify(listed) === JSON.stringify(order), `the member's own name first, then the roster's focus names and its board names by the size of their score (${JSON.stringify(listed.slice(0, 4))})`);
  const boardOrder = listed.filter((t) => t.startsWith("SYL"));
  want(JSON.stringify(boardOrder) === JSON.stringify(ROSTER.map((r) => r.t)), `board names come by the size of their score, long and short together (${boardOrder.join(",")})`);
  b.fake.push("net_flow:" + NAME, nf({ time: b.state.t - 100 }));
  b.fake.push("net_flow:SYL101", nf({ ticker: "SYL101", time: b.state.t - 100, net_call_prem: "900.00", net_put_prem: "100.00" }));
  b.fake.push("net_flow:SYL106", nf({ ticker: "SYL106", time: b.state.t - 100 }));
  await b.run(1);
  b.fake.push("net_flow:" + NAME, nf({ time: b.state.t - 50, net_call_prem: "1800.00" }));
  b.fake.push("net_flow:SYL101", nf({ ticker: "SYL101", time: b.state.t - 50, net_call_prem: "900.00", net_put_prem: "100.00" }));
  b.fake.push("net_flow:SYL103", nf({ ticker: "SYL103", time: b.state.t - 50 }));
  await b.run(1);
  const deltas = (ws) => ws.sent.filter((f) => f.k === "nf" && !f.snap && f.rows.length > 0).length;
  want(deltas(board) >= 1 && deltas(page) >= 1, `after the first snapshot the rows travel as deltas (${deltas(board)}, ${deltas(page)})`);
  const boardNames = [...new Set(nfRows(board).map((x) => x[0]))].sort();
  const pageNames = [...new Set(nfRows(page).map((x) => x[0]))];
  want(JSON.stringify(boardNames) === JSON.stringify(["SYL101", "SYL103", "SYL106", NAME].sort()), `a board is sent every name's net flow (${boardNames.join(",")})`);
  want(JSON.stringify(pageNames) === JSON.stringify([NAME]), `a name's page is sent its own name's alone (${pageNames.join(",")})`);
  const bl = lastRow(board, "SYL101");
  want(bl && bl[4] === 80000, `the board's row is the feed's running total in cents (${JSON.stringify(bl)})`);
  const late = b.join(null, ["px", "nf"]);
  await b.run(1);
  const hello = late.sent.find((f) => f.k === "ctl" && f.t === "hello");
  const snap = hello && Array.isArray(hello.rows) ? hello.rows.find((f) => f && f.k === "nf") : null;
  const helloNames = snap ? [...new Set(snap.rows.map((x) => x[0]))].sort() : [];
  want(JSON.stringify(helloNames) === JSON.stringify(["SYL101", "SYL103", "SYL106", NAME].sort()), `a board that opens later is sent every held name's net flow at once (${helloNames.join(",")})`);
  const snapRead = await b.hub.snap(["nf"], null);
  const readNames = [...new Set(snapRead.frames.find((f) => f.k === "nf").rows.map((x) => x[0]))].sort();
  want(readNames.length === 4, `and so is a snapshot read with no name (${readNames.join(",")})`);
  board.close();
  page.close();
  late.close();
  await b.run(REAL.NETFLOW_LIMITS.staleMs / 1000 + 5);
  want(b.hub.status().upstream.socket.netflow.names.length === 0 && !b.fake.joined().some((c) => c.startsWith("net_flow:")), "once no page asks for net flow no name is joined");
  return bad;
}

{
  deep(await hubBattery(HUB), [], "the hub joins, relays, keeps the newest and leaves the net flow channel as stated");
}

const LEAF_PLANTS = [
  { id: "sign-refused", transforms: [["const ncp = centsOf(payload.net_call_prem, { signed: true });", "const ncp = centsOf(payload.net_call_prem);"]] },
  { id: "net-as-sum", transforms: [["const net = ncp.cents - npp.cents;", "const net = ncp.cents + npp.cents;"]] },
  { id: "session-not-checked", transforms: [["if (typeof session === \"string\" && easternDay(row[1]) !== session) { refused++; continue; }", ""]] },
  { id: "last-arrival-wins", transforms: [["if (!held || row[1] >= held[1]) latest.set(row[0], row);", "latest.set(row[0], row);"]] },
  { id: "volume-zero-when-absent", transforms: [["const count = (v) => (Number.isSafeInteger(v) ? v : null);", "const count = (v) => (Number.isSafeInteger(v) ? v : 0);"]] },
  { id: "dollars-not-cents", transforms: [["return [t, at, ncp.cents, npp.cents, net,", "return [t, at, Math.trunc(ncp.cents / 100), Math.trunc(npp.cents / 100), Math.trunc(net / 100),"]] },
];

const HUB_PLANTS = [
  { id: "net-flow-never-wanted", transforms: [["        if (st.topics.has(\"nf\")) nf.push(st.f);\n", ""]] },
  { id: "stale-net-flow-kept", transforms: [["!channel.startsWith(\"net_flow:\") && ", ""]] },
  { id: "net-flow-another-name", transforms: [["      if (tickerOfPayload(payload) !== name) { counters.mismatch++; return; }\n      if (pending.nf.size", "      if (pending.nf.size"]] },
  { id: "rows-of-departed-names-kept", transforms: [["    keepNames(this.topics.nf.state, this.nfNames);\n", ""]] },
  { id: "board-names-never-joined", transforms: [["    this.nfNames = want.has(\"nf\") ? this.namesFirst(pickFocus(nf), NETFLOW_LIMITS.namesMax) : [];", "    this.nfNames = pickFocus(nf).slice(0, NETFLOW_LIMITS.namesMax);"]] },
  { id: "roster-before-the-reader", transforms: [["    for (const t of [...first, ...this.rosterOrder()]) {", "    for (const t of [...this.rosterOrder(), ...first]) {"]] },
  { id: "every-page-sent-every-name", transforms: [["text = JSON.stringify(frame(k, { ...base, rows: rowsForName(k, rows, f) }));", "text = JSON.stringify(frame(k, { ...base, rows }));"]] },
  { id: "late-board-sent-nothing", transforms: [["      frames.push(this.snapshotFrame(k, now, st.f));", "      frames.push(this.snapshotFrame(k, now, st.f || \"SYZ999\"));"]] },
];

{
  let killed = 0;
  for (const m of LEAF_PLANTS) {
    const mod = await loadMutated("shared/flows-rt-netflow.js", m.transforms);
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

console.log(`flows-rt-netflow: ${checks} checks passed`);
