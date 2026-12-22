import vm from "node:vm";
import { readFileSync } from "node:fs";
import { bootLux } from "./lib/lux-boot.mjs";

const JS = new URL("../assets/js/", import.meta.url);
const KIT = (win) => { win.FlowsUI = Object.freeze({ ...win.FlowsUI, marketKit: Object.freeze({ view() {}, pair: () => null, trace() {}, open: (t) => "/flows/ticker/?t=" + t, phone: () => false }) }); };
const FILES = ["flows-lux-table.js", "flows-market-model.js", KIT, "flows-market-floor.js", "flows-market-flow.js", "flows-net.js"];
const pureHalf = (file, name) => (UI, patches = {}) => {
  let src = readFileSync(new URL(file, JS), "utf8");
  for (const [from, to] of patches[file] || []) {
    if (src.split(from).length !== 2) throw new Error("mutant anchor must occur exactly once in " + file + ": " + from.slice(0, 70));
    src = src.replace(from, () => to);
  }
  const box = vm.createContext({ console, Intl });
  box.globalThis = box;
  vm.runInContext(src, box);
  if (!box[name]) throw new Error(file + " no longer carries its pure half as " + name);
  return box[name];
};
const nowHalf = pureHalf("flows-now.js", "__FlowsNowTest"), netHalf = pureHalf("flows-popout.js", "__FlowsPopoutTest");

let checks = 0;
const failures = [];
const ok = (c, m) => { checks++; if (!c) failures.push(m); };
const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const PURE = new Set(["flows-now.js", "flows-popout.js"]);
const boot = (patches = {}) => bootLux([], { files: FILES, more: Object.fromEntries(Object.entries(patches).filter(([f]) => !PURE.has(f))) }).UI;

const stated = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
function refSplit(r) {
  if (!(r.prem > 0)) return null;
  const A = stated(r.askPrem), B = stated(r.bidPrem), a0 = A || 0, b0 = B || 0, k = a0 + b0 > r.prem ? r.prem / (a0 + b0) : 1;
  const a = a0 * k, b = b0 * k, none = Math.max(0, r.prem - a - b);
  if (r.cp !== "C" && r.cp !== "P") return { up: 0, down: 0, nx: a + b + none, both: A !== null && B !== null, a, b };
  return r.cp === "C" ? { up: a, down: b, nx: none, both: A !== null && B !== null, a, b } : { up: b, down: a, nx: none, both: A !== null && B !== null, a, b };
}
function refWindow(r) {
  const s = refSplit(r);
  if (!s || (r.cp !== "C" && r.cp !== "P") || !s.both || s.a + s.b === 0) return "nx";
  const cls = +(((s.a + s.b) / r.prem) * 100).toFixed(0), share = +((s.a / (s.a + s.b)) * 100).toFixed(0);
  if (cls < 50) return "nx";
  const ask = share >= 65, bid = share <= 35;
  if (!ask && !bid) return "nx";
  return r.cp === "C" ? (ask ? "up" : "down") : (ask ? "down" : "up");
}

const row = (t, cp, prem, askPrem, bidPrem, over = {}) => ({ t, cp, prem, askPrem, bidPrem, size: 100, exp: "2026-10-23", k: 100, spanStart: "2026-10-16T15:00:00.000Z", ...over });

const KNOWN = [
  ["call, 510k ask against 490k bid", row("SYX101", "C", 1e6, 510e3, 490e3), { up: 510e3, down: 490e3, nx: 0, net: 20e3 }, "nx"],
  ["put mirror of it", row("SYX101", "P", 1e6, 510e3, 490e3), { up: 490e3, down: 510e3, nx: 0, net: -20e3 }, "nx"],
  ["call, 300k ask, 100k bid, 600k between", row("SYX101", "C", 1e6, 300e3, 100e3), { up: 300e3, down: 100e3, nx: 600e3, net: 200e3 }, "nx"],
  ["call, 800k ask, 100k bid", row("SYX101", "C", 1e6, 800e3, 100e3), { up: 800e3, down: 100e3, nx: 100e3, net: 700e3 }, "up"],
  ["put, 800k ask, 100k bid", row("SYX101", "P", 1e6, 800e3, 100e3), { up: 100e3, down: 800e3, nx: 100e3, net: -700e3 }, "down"],
  ["call with only its ask side stated", row("SYX101", "C", 1e6, 900e3, null), { up: 900e3, down: 0, nx: 100e3, net: 900e3 }, "nx"],
  ["sides past the premium are scaled back", row("SYX101", "C", 1e6, 1.5e6, 0.5e6), { up: 750e3, down: 250e3, nx: 0, net: 500e3 }, "up"],
  ["no call or put", row("SYX101", null, 1e6, 900e3, 100e3), { up: 0, down: 0, nx: 1e6, net: 0 }, "nx"],
];

function suite(UI) {
  for (const [name, r, want, side] of KNOWN) {
    const alerts = { rows: [r], sessionDate: "2026-10-16", readAt: "2026-10-16T20:00:00.000Z" };
    const floor = UI.floor.model(alerts, {});
    const tile = floor.tiles.find((t) => t.n === 1);
    ok(tile && ["up", "down", "nx"].every((k) => near(tile[k], want[k])) && near(tile.net, want.net), "Floor " + name + ": " + (tile && JSON.stringify([tile.up, tile.down, tile.nx, tile.net])) + " against " + JSON.stringify(want));
    const own = UI.marketFlow.windowsOf({ alerts }), w = own.rows[0], who = UI.marketFlow.namesOf(own)[0];
    ok(near(w.up, want.up) && near(w.down, want.down) && near(w.none, want.nx) && near(w.net, want.net), "Flow window " + name + ": " + JSON.stringify([w.up, w.down, w.none, w.net]) + " against " + JSON.stringify(want));
    ok(near(who.lean, want.net / r.prem) && near(who.lo, (want.net - want.nx) / r.prem) && near(who.hi, (want.net + want.nx) / r.prem), "Flow name " + name + ": its bracket holds the premium with no stated side: " + JSON.stringify([who.lo, who.lean, who.hi]));
    ok(refWindow(r) === side, "the reference reads " + name + " as " + side);
    const net = UI.net.model([r], { names: 10 });
    ok(near(net.lean.bull, want.up) && near(net.lean.bear, want.down) && near(net.lean.nx, want.nx), "Network " + name + ": " + JSON.stringify(net.lean) + " against " + JSON.stringify(want));
  }
  const tile = (net, prem, sided = prem) => {
    const rows = [row("SYX101", "C", prem, sided / 2 + net / 2, sided / 2 - net / 2)];
    return UI.floor.model({ rows, sessionDate: "2026-10-16" }, {}).tiles.find((t) => t.n === 1);
  };
  const lean = (t) => (t && t.lean ? [t.lean.cat, +t.lean.ratio.toFixed(9), t.lean.cover === null ? null : +t.lean.cover.toFixed(9)] : null);
  const want = [
    ["a 510k against 490k call leans up by 2% of its sided premium", tile(20e3, 1e6), ["up", 0.02, 1]],
    ["its mirror leans down by 2%", tile(-20e3, 1e6), ["down", -0.02, 1]],
    ["an exact balance is level, not mixed", tile(0, 1e6), ["level", 0, 1]],
    ["a 300k ask, 100k bid, 600k between call leans up by half its sided premium, 40% sided", tile(200e3, 1e6, 400e3), ["up", 0.5, 0.4]],
    ["a lean of 9.9% is a lean, with no band", tile(99e3, 1e6), ["up", 0.099, 1]],
    ["a lean of -9.9% is a lean, with no band", tile(-99e3, 1e6), ["down", -0.099, 1]],
  ];
  for (const [name, t, w] of want) ok(JSON.stringify(lean(t)) === JSON.stringify(w), "Floor: " + name + ": " + JSON.stringify(lean(t)) + " against " + JSON.stringify(w));
  const unsided = tile(0, 1e6, 0);
  ok(unsided && unsided.lean === null && unsided.leanWhy === "none", "Floor: a tile with no sided premium has no lean and names why: " + JSON.stringify(unsided && [unsided.lean, unsided.leanWhy]));
}

function corpus(n, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const names = ["SPY", "QQQ", "XLK", "XLF", "SYX101", "SYX102", "SYX103", "SYX104", "SYX105", "SYX106", "SYX107", "SYX108", "SYX109", "SYX110", "SYX111", "SYX112", "VXX", "SYX113"];
  const rows = [];
  for (let i = 0; i < n; i++) {
    const prem = Math.round(50e3 + rnd() ** 2 * 3e6);
    const mode = rnd();
    const ask = mode < 0.08 ? null : Math.round(prem * rnd() * (mode > 0.95 ? 1.4 : 0.9));
    const bid = mode > 0.08 && mode < 0.16 ? null : Math.round(prem * rnd() * (mode > 0.95 ? 1.4 : 0.9) * (rnd() < 0.2 ? 0.1 : 1));
    const cp = rnd() < 0.03 ? null : rnd() < 0.5 ? "C" : "P";
    const minute = Math.floor(rnd() * 380);
    rows.push({ t: names[Math.floor(rnd() * names.length)], cp, prem, askPrem: ask, bidPrem: bid, size: 10 + Math.floor(rnd() * 900), exp: "2026-10-" + (17 + Math.floor(rnd() * 14)), k: 90 + Math.floor(rnd() * 20),
      spanStart: new Date(Date.UTC(2026, 9, 16, 13, 30) + minute * 60000).toISOString() });
  }
  return rows;
}

function crossModule(UI, rows, patches) {
  const ref = new Map();
  const tot = { up: 0, down: 0, nx: 0, net: 0 };
  for (const r of rows) {
    const s = refSplit(r);
    const e = ref.get(r.t) || { up: 0, down: 0, nx: 0, net: 0, prem: 0 };
    for (const k of ["up", "down", "nx"]) { e[k] += s[k]; tot[k] += s[k]; }
    e.net += s.up - s.down; tot.net += s.up - s.down; e.prem += r.prem;
    ref.set(r.t, e);
  }
  const alerts = { rows, sessionDate: "2026-10-16", readAt: "2026-10-16T20:00:00.000Z" };
  const floor = UI.floor.model(alerts, {});
  const fl = { up: 0, down: 0, nx: 0 };
  for (const t of floor.tiles) {
    for (const k of ["up", "down", "nx"]) fl[k] += t[k];
    for (const nm of t.nameList) {
      const e = ref.get(nm.t);
      ok(e && near(nm.up, e.up) && near(nm.down, e.down) && near(nm.nx, e.nx), "Floor name " + nm.t + " splits " + [nm.up, nm.down, nm.nx].map(Math.round) + " against " + (e && [e.up, e.down, e.nx].map(Math.round)));
    }
    ok(near(t.up + t.down + t.nx, t.prem), "Floor tile " + t.id + " splits add to its premium");
  }
  ok(["up", "down", "nx"].every((k) => near(fl[k], tot[k])), "Floor totals " + JSON.stringify(fl) + " against " + JSON.stringify(tot));

  const flow = UI.marketFlow.windowsOf({ alerts }), fw = { up: 0, down: 0, nx: 0 };
  for (const w of flow.rows) { fw.up += w.up; fw.down += w.down; fw.nx += w.none; }
  ok(["up", "down", "nx"].every((k) => near(fw[k], tot[k])), "Flow window totals " + JSON.stringify(fw) + " against " + JSON.stringify(tot));
  for (const n of UI.marketFlow.namesOf(flow)) {
    const e = ref.get(n.t);
    ok(e && near(n.prem, e.prem) && near(n.net, e.net) && near(n.lo, (e.net - e.nx) / e.prem) && near(n.hi, (e.net + e.nx) / e.prem), "Flow name " + n.t + " nets " + Math.round(n.net) + " against " + (e && Math.round(e.net)));
  }

  const now = nowHalf(UI, patches), pop = netHalf(UI, patches);
  rows.forEach((r, i) => {
    const w = now.shape([r], UI.F)[0], s = refSplit(r), k = w.word, sum = now.sums([w]), own = pop.held([r], r.t, UI.F)[0];
    ok((k === "bullish" ? "up" : k === "bearish" ? "down" : "nx") === refWindow(r), "Flagged now says " + k + " of window " + i + " where the rule says " + refWindow(r));
    ok(near(sum.up, s.up) && near(sum.down, s.down) && near(sum.none, s.nx), "Flagged now splits window " + i + " " + JSON.stringify([sum.up, sum.down, sum.none]) + " against " + JSON.stringify([s.up, s.down, s.nx]));
    ok((s.up + s.down > 0 ? near(own.lean, (s.up - s.down) / r.prem) : own.lean === null) && near(own.lo, (s.up - s.down - s.nx) / r.prem) && near(own.hi, (s.up - s.down + s.nx) / r.prem), "the network's list of a name's windows leans window " + i + " " + JSON.stringify([own.lo, own.lean, own.hi]));
  });

  const net = UI.net.model(rows, { names: 24 });
  ok(near(net.lean.bull, tot.up) && near(net.lean.bear, tot.down) && near(net.lean.nx, tot.nx), "Network lean totals " + JSON.stringify(net.lean) + " against " + JSON.stringify(tot));
}

function run(patches) {
  failures.length = 0;
  const UI = boot(patches);
  suite(UI);
  for (const seed of [1, 2, 3]) crossModule(UI, corpus(300, seed), patches);
  return failures.slice();
}

const base = run({});
if (base.length) { console.error(base.slice(0, 12).join("\n")); console.error("flows-lean: " + base.length + " failures"); process.exit(1); }

const MUTANTS = [
  ["Floor puts the whole window on its majority side", { "flows-market-floor.js": [["tile.up += up; tile.down += down; tile.nx += nx;", "const side = up > down ? 'up' : down > up ? 'down' : 'nx'; tile[side] += r.prem;"], ["nm.up += up; nm.down += down; nm.nx += nx;", "nm[up > down ? 'up' : down > up ? 'down' : 'nx'] += r.prem;"]] }],
  ["Floor reads puts like calls", { "flows-market-floor.js": [['up = r.cp === "C" ? sp.ask : r.cp === "P" ? sp.bid : 0', 'up = sp.ask']] }],
  ["Floor counts unsided premium as bullish", { "flows-market-floor.js": [["nx = r.prem - up - down;", "nx = 0; tile.up += r.prem - up - down;"]] }],
  ["Floor leans by the whole premium", { "flows-market-floor.js": [["const r = net / sided;", "const r = net / prem;"]] }],
  ["Floor puts a band back", { "flows-market-floor.js": [['cat: r > 0 ? "up" : r < 0 ? "down" : "level"', 'cat: r > 0.1 ? "up" : r < -0.1 ? "down" : "level"']] }],
  ["Floor leans a tile with no side", { "flows-market-floor.js": [["if (!isNum(net) || !isNum(sided) || !(sided > 0)) return null;", "if (!isNum(net) || !isNum(sided)) return null;"]] }],
  ["Flow puts the whole window on its majority side", { "flows-market-flow.js": [["prem: r.prem, up, down, none: Math.max(0, r.prem - up - down), net: up - down,", "prem: r.prem, up: up > down ? r.prem : 0, down: up > down ? 0 : r.prem, none: 0, net: up > down ? r.prem : -r.prem,"]] }],
  ["Flow reads puts like calls", { "flows-market-flow.js": [['up = sp ? (r.cp === "C" ? sp.ask : sp.bid) : 0', "up = sp ? sp.ask : 0"]] }],
  ["Flow draws a bracket with nothing in it", { "flows-market-flow.js": [["const un = Math.max(0, n.prem - n.up - n.down)", "const un = 0"]] }],
  ["Flagged now reads puts like calls", { "flows-now.js": [['up = cp === "C" ? ask : bid, down = cp === "C" ? bid : ask;', "up = ask, down = bid;"]] }],
  ["Flagged now drops a window with one stated side", { "flows-now.js": [["const ask = sp ? sp.ask : 0, bid = sp ? sp.bid : 0,", "const ask = stated ? sp.ask : 0, bid = stated ? sp.bid : 0,"]] }],
  ["the network's windows read puts like calls", { "flows-popout.js": [['up = sp ? (cp === "C" ? sp.ask : sp.bid) : 0', "up = sp ? sp.ask : 0"]] }],
  ["the network's windows lose the premium with no side", { "flows-popout.js": [["none = prem > 0 ? Math.max(0, prem - up - down) : 0", "none = 0"]] }],
  ["Flagged now ignores a window half unsided", { "flows-ui.js": [['side: share === null || w(classified) < 50 ? "thin" :', 'side: share === null ? "thin" :']] }],
  ["sides past the premium not scaled back", { "flows-ui.js": [["k = a + b > p ? p / (a + b) : 1;", "k = 1;"]] }],
];

const TICKER_SRC = readFileSync(new URL("flows-ticker.js", JS), "utf8");
const askRule = (src) => /F\.askSaid\(al && \{ share: al\.askShare, classified: al\.sidedShare \}\)/.test(src) && /card written before the sided share/.test(src) && /no window states both sides/.test(src) && !/\["Ask side", F\.pct\(al && al\.askShare/.test(src) && /al\.sidedShare >= 0\.495 \? al\.askShare : null/.test(src);
checks++;
if (!askRule(TICKER_SRC)) { console.error("the ticker's alert card prints its ask side through F.askSaid with the sided share, and withholds the figure from a card that predates it"); process.exit(1); }
checks++;
if (askRule(TICKER_SRC.replace(/\[F\.askLabel, al && al\.sidedShare === undefined[^\n]*?F\.askSaid\(al && \{ share: al\.askShare, classified: al\.sidedShare \}\)\],/, '["Ask side", F.pct(al && al.askShare, 0)],'))) { console.error("the ask-side scan does not catch the old ask-over-premium print"); process.exit(1); }

let killed = 0;
const alive = [];
for (const [name, patches] of MUTANTS) {
  let f;
  try { f = run(patches); } catch (e) { f = ["threw: " + e.message]; }
  if (f.length) killed++; else alive.push(name);
}
if (alive.length) { console.error("planted wrong builds that passed: " + alive.join(", ")); process.exit(1); }
console.log(`flows-lean: ${checks} checks, ${killed} planted wrong builds killed`);
