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
  const want = SOCK.wantChannels({ topics: new Set(["nf", "px"]), focus: [NAME], flows: ["SYA1", NAME, "SYB2", "SYC3", "SYD4"] });
  deep(want.filter((w) => w.k === "nf").map((w) => w.channel), ["net_flow:SYA1", "net_flow:" + NAME, "net_flow:SYB2"], "at most three names' net flow channels are joined");
  deep(SOCK.wantChannels({ topics: new Set(["px"]), focus: [NAME], flows: [NAME] }).filter((w) => w.k === "nf"), [], "and none when no member asks for the topic");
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
  { id: "stale-net-flow-kept", transforms: [["if (!channel.startsWith(\"option_trades:\") && !channel.startsWith(\"net_flow:\")) continue;", "if (!channel.startsWith(\"option_trades:\")) continue;"]] },
  { id: "net-flow-another-name", transforms: [["      if (tickerOfPayload(payload) !== name) { counters.mismatch++; return; }\n      if (pending.nf.size", "      if (pending.nf.size"]] },
  { id: "rows-of-departed-names-kept", transforms: [["    keepNames(this.topics.nf.state, this.nfNames);\n", ""]] },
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
