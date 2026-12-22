import assert from "node:assert/strict";
import * as REAL from "../shared/flows-work.js";
import { CODES } from "../shared/flows-codes.js";
import { MEASURES } from "../shared/flows-ask-kit.js";
import { TILE_SHAPES, tile } from "../shared/flows-tile.js";
import { mulberry32 } from "../shared/flows-stats.js";
import { runTools } from "../shared/flows-ask-tools.js";
import { loadMutated } from "./truth/mutants.mjs";
import * as W from "./lib/ask-world.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const same = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const TODAY = "2026-12-21";
const TYPED = [
  ["NVDA GEX", "NVDA.GEX", { name: "gamma", ticker: "NVDA" }],
  ["nvda gex", "NVDA.GEX", { name: "gamma", ticker: "NVDA" }],
  ["$NVDA GEX", "NVDA.GEX", { name: "gamma", ticker: "NVDA" }],
  ["SPY ODDS 700 JAN", "SPY.ODDS.700.2027-01", null],
  ["SPY ODDS 700 BELOW 2027-01-15", "SPY.ODDS.700.BELOW.2027-01-15", null],
  ["RANK IV30 TECHNOLOGY", "RANK.IV30.TECHNOLOGY", { name: "rank", column: "iv30", order: "high", sector: "Technology" }],
  ["RANK CHEAP REAL ESTATE", "RANK.CHEAP.REALESTATE", { name: "rank", column: "ivp", order: "low", sector: "Real Estate", value: true }],
  ["FLAG", "FLAG", { name: "flagged", ticker: "", right: "both" }],
  ["FLAG PUTS ENERGY", "FLAG.PUTS.ENERGY", { name: "flagged", ticker: "", right: "puts", sector: "Energy" }],
  ["RATES", "RATES", { name: "rates" }],
  ["NVDA 150C 1/15", "NVDA.CALL.150.2027-01-15", null],
  ["BRK.B GEX", "BRK_B.GEX", { name: "gamma", ticker: "BRK.B" }],
  ["NET NET", "NET.FLOW", { name: "flagged", ticker: "NET", right: "both" }],
  ["ALL PRICE", "ALL.PRICE", { name: "name", ticker: "ALL" }],
  ["A GEX", "A.GEX", { name: "gamma", ticker: "A" }],
  ["IT PRICE", "IT.PRICE", { name: "name", ticker: "IT" }],
  ["ON GEX", "ON.GEX", { name: "gamma", ticker: "ON" }],
  ["VS SPY QQQ IWM", "VS.SPY.QQQ.IWM", { name: "compare", tickers: ["SPY", "QQQ", "IWM"] }],
  ["PAIR NVDA AMD", "PAIR.NVDA.AMD", { name: "pair", tickers: ["NVDA", "AMD"] }],
  ["ECON FED", "ECON.FED", { name: "events", ticker: "", days: 5, about: "macro", event: "fomc" }],
  ["MOVES 3 UP", "MOVES.3.UP", { name: "moves", k: 3, side: "up" }],
  ["SURF", "NVDA.SMILE", { name: "smile", ticker: "NVDA" }],
];
const NOTHING = ["", "PAGES", "hello world", "NVDA into earnings", "RANK", "RANK NOPE", "VS NVDA", "VS NVDA NVDA", "NVDA ODDS -5", "NVDA CALL", "FLAG 9", "ECON WHEAT", "TIDE 3", "NVDA GEX EXTRA", "A".repeat(4000)];
const HOSTILE = ["<script>alert(1)</script>", "%", "%zz", "%00", "__proto__", "constructor.GEX.x", "A:A:NVDA.GEX", "D:NVDA.GEX", "NVDA.GEX*9", "NVDA.GEX*0", "NVDA.GEX*1.55", "NVDA..GEX.", "\u202eXEG.ADVN", "javascript:alert(1)", "NVDA.GEX\u0000", "VS." + "NVDA.".repeat(40)];

const NAMES = ["NVDA", "SPY", "BRK.B", "A", "IT", "NET", "EARN", "ALL"], WHENS = ["2027-01", "2027-03-19", "2028-06-16"];
function every() {
  const out = [];
  for (const t of NAMES.map((x) => x.replace(".", "_"))) {
    for (const c of ["PRICE", "VOL", "GEX", "PEERS", "EARN", "FDA", "SMILE", "MOVE", "MOVE.1", "MOVE.10", "MOVE.21", "ODDS", "ODDS.700", "ODDS.7_5", "FLOW", "FLOW.CALLS", "FLOW.PUTS", "CALL.150", "PUT.7_5"]) out.push(t + "." + c);
    for (const d of WHENS) for (const c of ["SMILE", "ODDS", "ODDS.700", "ODDS.700.ABOVE", "ODDS.700.BELOW", "ODDS.700.TOUCH", "CALL.150", "PUT.7_5"]) out.push(t + "." + c + "." + d);
  }
  const S = Object.keys(REAL.WORK_SECTORS);
  out.push("TIDE", "LEDG", "RATES", "CROSS", "BULL", "BEAR", "EVTS", "ECON", "FDA", "SECT", "SECT.PRICE", "FLAG", "FLAG.CALLS", "FLAG.PUTS", "MOVES", "MOVES.3", "MOVES.4.DOWN", "MOVES.UP", "EARN", "RANK.RICH", "RANK.CHEAP", "VS.NVDA.AMD", "VS.NVDA.AMD.MU.BRK_B", "PAIR.NVDA.BRK_B");
  for (const s of S) out.push("SECT." + s, "SECT." + s + ".PRICE", "FLAG." + s, "FLAG.PUTS." + s, "EARN." + s, "RANK.RICH." + s, "RANK.CHG.LOW." + s);
  for (const c of REAL.WORK_COLUMNS) if (c !== "ivp") out.push("RANK." + c.toUpperCase(), "RANK." + c.toUpperCase() + ".LOW");
  for (const e of Object.keys(REAL.WORK_EVENTS)) out.push("ECON." + e);
  return out;
}
const ALL = every();
const CLEAN = /^[A-Z0-9:._*+-]*$/;

function grammar(M) {
  for (const [text, code, call] of TYPED) {
    const p = M.typedPane(text, { subject: "NVDA", today: TODAY });
    ok(p, text + " is a pane");
    same(M.codeOfPane({ ...p, link: null, w: null }), code, text + " is " + code);
    if (call) same(p.call, call, text + " asks for exactly this");
  }
  for (const text of NOTHING) ok(!M.typedPanes(text, { subject: "NVDA", today: TODAY }), JSON.stringify(text.slice(0, 30)) + " is no pane");
  same(M.typedPanes("NVDA GEX, SPY ODDS 700 JAN; FLAG", { today: TODAY }).map(M.codeOfPane), ["NVDA.GEX", "SPY.ODDS.700.2027-01", "FLAG"], "several codes in one line");
  same(M.typedPane("B: AMD GEX *2", { today: TODAY }), { link: "B", call: { name: "gamma", ticker: "AMD" }, w: 2 }, "a letter and a weight can be typed");
  same(M.typedPane("SPY SMILE JAN 15", { today: TODAY }).call.when.to, "2027-01-15", "a month behind the day is next year's");
  same(M.typedPane("SPY SMILE DEC 31", { today: TODAY }).call.when.to, "2026-12-31", "a day still ahead is this year's");
  same([M.callOfCode("SECT.PRICE"), M.callOfCode("SECT.ENERGY.PRICE"), M.callOfCode("BULL.PRICE"), M.callOfCode("EARN.VOL")], [{ name: "sectors", sector: null, by: "chg", order: "high" }, { name: "sectors", sector: "Energy", by: "chg", order: "high" }, { name: "name", ticker: "BULL" }, { name: "vol", ticker: "EARN" }], "a market code keeps its own words, and a ticker spelt like one keeps its panes");
  same(M.codeOfCall({ name: "sectors", sector: null, by: "chg", order: "high" }), "SECT.PRICE", "the sectors by price are written so that they open again");
  for (const code of ALL) { const call = M.callOfCode(code); ok(call, code + " is read"); same(M.codeOfCall(call), code, code + " is written as it was read"); }
}

function address(M) {
  const rnd = mulberry32(20261222), pick = (a) => a[Math.floor(rnd() * a.length)];
  for (let n = 0; n < 1500; n++) {
    const codes = [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 9) }, () => pick(ALL)))], panes = M.settledLinks(codes.map((c) => { const call = M.callOfCode(c); return { link: M.nameIn(call) && rnd() < 0.6 ? pick(["A", "B", "C"]) : null, call, w: rnd() < 0.4 ? pick([0.4, 0.8, 1.6, 2, 3, 4]) : null }; }));
    const text = M.writeLayout(panes), back = M.readLayout(text);
    ok(CLEAN.test(text) && text.length <= 512, "an address holds letters, digits and seven marks, 512 at most");
    same(back.dropped, 0, "nothing of a written address is dropped");
    const held = panes.slice(0, back.panes.length);
    same(back.panes, M.settledLinks(held), "what the address says is what opens: " + text);
    same(M.readLayout(encodeURIComponent(text)).panes, back.panes, "an address a messenger encoded reads the same");
    for (const c of ["A", "B", "C"]) ok(new Set(back.panes.filter((p) => p.link === c).map((p) => M.nameIn(p.call))).size <= 1, "one letter holds one name");
  }
  for (const bad of HOSTILE) {
    const got = M.readLayout(bad + "+TIDE");
    ok(got.panes.length <= 2 && got.panes.every((p) => CLEAN.test(M.codeOfPane(p))), JSON.stringify(bad.slice(0, 24)) + " opens nothing it should not");
  }
  same(M.readLayout("TIDE+NOPE+TIDE+FLAG*9").dropped, 3, "an unknown code, a twin and a weight past four are counted");
  same(M.readLayout("A:NVDA.PRICE+A:AMD.GEX").panes.map((p) => p.link), ["A", null], "the first name keeps the letter, the other loses it");
  same(M.readLayout("A:TIDE").panes, [{ link: null, call: { name: "tide" }, w: null }], "a pane with no name carries no letter");
  same(M.readLayout("+".repeat(9000)).panes, [], "nothing but marks opens nothing");
  const long = ALL.filter((c) => c.length > 20).slice(0, 60), cut = M.readLayout(long.join("+")), exact = "TIDE+" + "FLAG+".repeat(101) + "SECT";
  same(cut.panes.length + cut.dropped, long.length, "an address past its length says how many codes it lost");
  same([M.readLayout(exact.slice(0, 512)).panes.length, M.readLayout("RATES+".repeat(85) + "BULL+BEAR").dropped], [2, 86], "a code that ends on the last mark is kept, and one past it is counted");
  ok(M.readLayout(ALL.join("+")).panes.length === 9, "nine panes at most");
  same(M.workHref([]), "/flows/work/", "an empty layout is the page alone");
}

function letters(M) {
  const call = (c) => M.callOfCode(c), code = (x) => (x ? M.codeOfCall(x) : null);
  for (const [from, kind, value, to] of [
    ["NVDA.GEX", "ticker", "AMD", "AMD.GEX"], ["NVDA.PRICE", "ticker", "BRK.B", "BRK_B.PRICE"], ["NVDA.ODDS.200.ABOVE.2027-01", "ticker", "AMD", "AMD.ODDS.2027-01"], ["NVDA.SMILE.2027-01-15", "ticker", "AMD", "AMD.SMILE.2027-01-15"],
    ["NVDA.CALL.150.2027-01-15", "ticker", "AMD", "AMD.ODDS.2027-01-15"], ["NVDA.FLOW.PUTS", "ticker", "AMD", "AMD.FLOW.PUTS"], ["NVDA.GEX", "ticker", "NVDA", null], ["NVDA.GEX", "ticker", "<b>", null], ["TIDE", "ticker", "AMD", null], ["VS.NVDA.AMD", "ticker", "MU", null],
    ["NVDA.ODDS", "strike", 150, "NVDA.ODDS.150"], ["NVDA.ODDS.200.BELOW.2027-01", "strike", 150, "NVDA.ODDS.150.2027-01"], ["NVDA.PUT.140.2027-01-15", "strike", 150, "NVDA.PUT.150.2027-01-15"], ["NVDA.GEX", "strike", 150, null], ["NVDA.ODDS", "strike", -1, null],
    ["NVDA.ODDS.150", "expiry", "2027-01-15", "NVDA.ODDS.150.2027-01-15"], ["NVDA.SMILE", "expiry", "2027-01-15", "NVDA.SMILE.2027-01-15"], ["NVDA.CALL.150", "expiry", "2027-01-15", "NVDA.CALL.150.2027-01-15"], ["NVDA.PRICE", "expiry", "2027-01-15", null], ["NVDA.SMILE", "expiry", "2027-02-30", null], ["NVDA.SMILE", "expiry", "2027-01", null],
  ]) same(code(M.followed(call(from), kind, value)), to, from + " after a " + kind + " of " + value);
  const hill = Array.from({ length: 9 }, (_, i) => [96.3 + i, 0.5, 0.1]);
  same(M.pressed({ kind: "gamma", rows: [[90, 1], [null, 2], [95, 3]] }, 1), { kind: "strike", value: 95 }, "the second drawn strike, past a row with none");
  same(M.pressed({ kind: "smile", curve: [[88.2, 0.3], [97.4, 0.2]], ticks: [[90, 0.2, 0.3], [97.5, 0.2, 0.3]] }, 1), { kind: "strike", value: 97.5 }, "a curve's point is its nearest quoted strike");
  same(M.pressed({ kind: "odds", spot: 100, hill }, 2), { kind: "strike", value: 98 }, "a price on the odds curve is a round one");
  same(M.pressed({ kind: "flagged", t: null, rows: [["SYA101", "C", 5, "2027-01-15", 9, 30], ["SYA102", "P", 5, "2027-01-15", 9, 10]] }, 0), { kind: "ticker", value: "SYA102" }, "a window of the market is a name, in time order");
  same(M.pressed({ kind: "flagged", t: "SYA101", rows: [["SYA101", "C", 5, "2027-01-15", 9, 30]] }, 0), { kind: "strike", value: 5 }, "a window of one name is a strike");
  for (const [v, i] of [[null, 0], [{ kind: "gamma", rows: [] }, 0], [{ kind: "tide" }, 3], [{ kind: "gamma", rows: [[90, 1]] }, -1], [{ kind: "gamma", rows: [[90, 1]] }, 1]]) same(M.pressed(v, i), null, "nothing there, nothing travels");
  same(M.linked(["NVDA.GEX", "NVDA.VOL", "AMD.GEX", "TIDE", "MU.GEX", "TSLA.GEX", "AMD.VOL"].map((c) => ({ link: null, call: call(c), w: null }))).map((p) => p.link), ["A", "A", "B", null, "C", null, "B"], "each name takes a letter in turn, all its panes share it, and a fourth name has none");
}

function sure(M) {
  const known = (t) => ["NVDA", "AMD", "LOW", "BRKB"].includes(t), ask = (text, o = {}) => { const panes = M.typedPanes(text, { subject: o.subject || null, today: TODAY }); return panes && M.surePanes(text, panes, { known, ...o }); };
  for (const [text, want, o] of [["NVDA GEX", true], ["$nvda gex", true], ["A:NVDA.GEX*2", true], ["TIDE", true], ["VS NVDA AMD", true], ["nvda gex", false], ["nvda gex", true, { named: ["NVDA"] }], ["low vol", false], ["LOW VOL", true], ["tesla vol", false], ["ZZZZ GEX", false], ["VS NVDA ZZZZ", false], ["GEX", true, { subject: "NVDA" }], ["SPX FLOW", true], ["SPX GEX", false]]) same(ask(text, o), want, "\u201c" + text + "\u201d is " + (want ? "surely a code" : "asked of the reader first"));
  same([M.standIn("SPX"), M.standIn("NDX"), M.standIn("NVDA"), M.standIn("constructor")], ["SPY", "QQQ", null, null], "an index is followed through its fund");
}

function kept(M) {
  const list = [{ name: "Fed day", codes: "ECON*2+RATES" }, { name: "Çarşamba", codes: "A:NVDA.PRICE*3+A:NVDA.GEX" }], text = M.writeSaved(list);
  same(M.readSaved(text), list, "saved layouts read back as they were written");
  ok(!/[;,\s"\\]/.test(text), "and hold no mark a cookie cannot carry");
  same(M.readSaved("x=<b>|=TIDE|%zz=TIDE|a=TIDE|a=FLAG|b=NOPE"), [{ name: "a", codes: "TIDE" }], "a broken cookie gives what can be read");
  same(M.keptWith(list, "Fed day", "FLAG").map((x) => x.name + ":" + x.codes), ["Fed day:FLAG", "Çarşamba:A:NVDA.PRICE*3+A:NVDA.GEX"], "a name saved again replaces the first");
  same(M.writeSaved(Array.from({ length: 8 }, (_, i) => ({ name: "n" + i, codes: "A:NVDA.GEX+".repeat(50) }))), null, "too much for a cookie is refused, not cut");
  for (const bad of ["", " ", "<b>", "x".repeat(25), "a|b", "a=b"]) same(M.savedName(bad), null, JSON.stringify(bad) + " is no name");
}

function readyOnes(M) {
  same(M.READY.map((r) => r.title), ["Open", "One name", "Volatility", "Dealers", "Macro day", "Week ahead"], "the six ready layouts");
  for (const r of M.READY) {
    const { panes, dropped } = M.readLayout(r.codes), first = panes[0].w || 0;
    ok(dropped === 0 && panes.length >= 6 && panes.length <= 9, r.title + " opens whole, " + panes.length + " panes");
    same(M.writeLayout(panes), r.codes, r.title + " is written as it reads");
    ok(panes.slice(1).every((p) => (p.w || TILE_SHAPES[M.shapeOf(p.call)].weight) < first), r.title + ": the pane that answers stands first and is the largest");
    ok(r.question.split(/\s+/).length <= 14 && r.question.endsWith("?"), r.title + " answers one short question");
    same(M.readyFor(panes).id, r.id, r.title + " is known when it is open");
    for (const [w, h] of [[1384, 738], [1384, 666], [2500, 1230], [1864, 900]]) {
      const got = tile(panes.map((p, i) => ({ id: i, shape: M.shapeOf(p.call), weight: p.w })), { w, h }, { gap: 1 });
      same(got.short.length, 0, r.title + " leaves no pane under its least size at " + w + " by " + h);
      const area = got.rects.map((q) => q.w * q.h);
      ok(area[0] === Math.max(...area) && got.rects[0].x === 0 && got.rects[0].y === 0, r.title + ": the first pane is the largest and starts the screen at " + w + " by " + h);
    }
  }
  same(M.readyLayout("name", { name: "AMD" }).every((p) => p.link === "A" && M.nameIn(p.call) === "AMD"), true, "One name takes the name it is given");
  same(M.readyLayout("nope"), null, "an unknown layout is none");
}

function site(M) {
  for (const c of CODES) {
    const own = c.code === "WORK" || M.callOfCode(c.code, { subject: "NVDA" }) || M.nearest(c.code, "NVDA") || M.nearest("NVDA." + c.code, null);
    ok(own || M.PLACES_ONLY.includes(c.code), c.code + " is a pane, has a nearest pane, or is a place only");
  }
  same(M.WORK_COLUMNS.slice().sort(), Object.keys(MEASURES).sort(), "every measure of the site can be ranked");
}

const half = (v, dp) => { const [a, b = ""] = Math.abs(v).toPrecision(15).split("."), up = Number((b + "0000000")[dp]) >= 5, n = BigInt(a + (b + "0000000").slice(0, dp)) + (up ? 1n : 0n), t = n.toString().padStart(dp + 1, "0"); return dp ? t.slice(0, -dp) + "." + t.slice(-dp) : t; };
const signedPct = (v, dp) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + half(v * 100, dp) + "%";
const deep = (x) => { if (x && typeof x === "object" && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(deep); } return x; };

function turning(M) {
  const { A, B, NOW } = W, u = W.universe(), strips = W.strips(u), cards = new Map([A, B, "SPY", "QQQ", "IWM"].map((t, i) => [t, { card: W.card(t, { S: 214.36 - 20 * i, seed: 11 + i }), cardX: W.cardX() }]));
  for (const [i, t] of ["SPY", "QQQ", "IWM"].entries()) strips.rows[t] = strips.fields.map((k) => ({ px: 200 - 20 * i, chg: 0.004 - 0.003 * i, iv30: 0.18 }[k] ?? null));
  const at = "2026-12-08T16:20:07.000Z", world = { cards, universe: u, strips, macro: W.macro(), now: NOW, today: W.TODAY }, view = (call) => { const got = runTools([call], world).views[0]; ok(got, call.name + " has a view to turn"); return deep(JSON.parse(JSON.stringify(got))); };
  const said = { [A]: { px: 219.875, chg: 0.03125, at }, [B]: { px: 190.004, chg: -0.02005, at: "2026-12-08T16:20:09.000Z" }, SPY: { px: 207.31, chg: 0.0412, at } }, of = (t) => said[t] || null, only = (t) => (x) => (x === t ? said[t] : null), none = () => null, fig = (v, k) => v.figures.find((f) => f.k === k);
  same(M.TURNING.slice().sort(), ["compare", "cross", "gamma", "move", "name", "odds"], "six kinds of pane show a price");

  const name = view({ name: "name", ticker: A }), sig = u.cols.sig[u.t.indexOf(A)] / u.units.sig[1], n1 = M.turned(name, of), z = Math.log(1.03125) / sig;
  ok(name.px !== 219.875 && name.line.startsWith(A + " is at ") && name.line.includes("; "), "the stored sentence says a price and a level: " + name.line);
  same([n1.px, n1.chg, n1.live, n1.at, n1.session, fig(n1, "px").value, fig(n1, "chg").value], [219.875, 0.03125, true, at, "2026-12-08", 219.875, 0.03125], "the price, its move, its time and its day are the streamed ones");
  same(fig(n1, "chg").note, half(Math.abs(z), 1) + " typical days", "the move in typical days is worked from the new move");
  same(n1.line, A + " is at " + half(219.875, 2) + ", " + signedPct(0.03125, 2) + " on the day" + name.line.slice(name.line.indexOf(";")), "THE SENTENCE SAYS THE PRICE THE FIGURE SAYS, and keeps its level");
  ok(Math.abs(n1.band.lo / name.band.lo - 219.875 / name.px) < 1e-12 && Math.abs(n1.band.hi / name.band.hi - 219.875 / name.px) < 1e-12, "the range ahead starts at the new price");
  same([n1.closes, n1.levels, fig(n1, "gex").value], [name.closes, name.levels, fig(name, "gex").value], "closes, levels and gamma are left as they were read");
  same([fig(n1, "gex").note, name.base], ["at Dec 7", "2026-12-07"], "and gamma says the night it is from, under a time of today");
  same(fig(M.turned({ ...name, base: null, session: "2026-12-07", figures: name.figures.map((f) => ({ ...f, note: f.k === "gex" ? undefined : f.note })) }, of), "gex").note, "at Dec 7", "also when the first price of the day is the one that turns it");
  ok(M.turned(n1, of) === n1 && M.turned(name, none) === name && M.turned(name, only(B)) === name, "the same price, no price or another name's price changes nothing");
  for (const [line, tail] of [[A + " was at 1.00 at 19:05 TRT, +1.00%; put wall at 210.", "; put wall at 210"], [A + " closed at 1.00 on Dec 7.", ""], ["Its stored closes begin on Dec 1. " + A + " is at 1.00; call wall at 9.", ""]]) same(M.turned({ ...name, line }, of).line, A + " is at 219.88, +3.13% on the day" + tail + ".", "from: " + line);
  same(M.turned(name, () => ({ px: 219.875, chg: null, at })).line, A + " is at 219.88" + name.line.slice(name.line.indexOf(";")), "with no close before it, no move is said");

  const odds = view({ name: "odds", ticker: A }), o1 = M.turned(odds, of);
  same({ ...o1, now: undefined }, { ...odds, now: undefined }, "a curve keeps the price and the time it was read at");
  same([odds.now, o1.now, M.turned(o1, of) === o1], [undefined, 219.875, true], "and marks the price now");

  const gamma = view({ name: "gamma", ticker: A }), g1 = M.turned(gamma, of), flip = gamma.levels.flip;
  ok(flip > 0, "the invented name has a flip");
  same([g1.now, g1.spot, g1.live, fig(g1, "flip").note], [219.875, gamma.spot, false, signedPct(flip / 219.875 - 1, 1) + " from the price"], "gamma by strike marks the price now, and says how far the flip is from it");
  same(fig(g1, "gex"), fig(gamma, "gex"), "its dollars stay the night's");

  const move = view({ name: "move", ticker: A }), m1 = M.turned(move, of);
  same([m1.spot, m1.at, m1.rows.map((r) => r.slice(0, 2))], [219.875, at, move.rows.map((r) => r.slice(0, 2))], "the implied move is the same share of a new price");
  for (const [n, m, lo, hi] of m1.rows) { const old = move.rows.find((r) => r[0] === n), by = 219.875 / move.spot; ok(Math.abs(lo / (old[2] * by) - 1) < 1e-12 && Math.abs(hi / (old[3] * by) - 1) < 1e-12 && Math.abs(Math.log(hi / 219.875) - m) < 1e-3, n + " sessions run from the new price"); same(fig(m1, "move" + n).note, half(lo, 2) + " to " + half(hi, 2), n + " sessions say the ends they draw"); }
  const report = view({ name: "move", ticker: A, report: true });
  ok(M.turned(report, of) === report, "a report's own move is not redrawn from a price");

  const both = view({ name: "compare", tickers: [A, B] }), c1 = M.turned(both, of);
  same(c1.rows.map((r) => (r.key === "chg" ? r.v : null)).filter(Boolean), [[0.03125, -0.02005]], "both moves of the day are the streamed ones");
  same([c1.rows.filter((r) => r.key !== "chg"), c1.at], [both.rows.filter((r) => r.key !== "chg"), said[B].at], "every other row stays, and the time is the later price's");
  ok(M.turned(both, only(A)) === both, "one streamed move is never set beside a stored one");
  same([c1.base, c1.session, M.turned({ ...both, base: null, session: "2026-12-07" }, of).base], ["2026-12-07", "2026-12-08", "2026-12-07"], "a comparison keeps the night its other rows are from");

  const cross = view({ name: "cross" }), x1 = M.turned(cross, of), row = (v, k) => v.rows.find((r) => r.k === k);
  same([row(x1, "SPY").v, row(x1, "SPY").chg, row(x1, "SPY").d, row(x1, "QQQ")], [207.31, 0.0412, "2026-12-08", row(cross, "QQQ")], "across markets, a fund's own row turns and the others stay");
  const top = x1.rows.filter((r) => r.chg !== null).sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg))[0];
  ok(top.k === "SPY" && x1.line.toLowerCase().includes(top.name.toLowerCase()) && x1.line.includes(signedPct(top.chg, 2)), "and the sentence names the largest move of the new table: " + x1.line);
  same([M.easternDay("2026-12-09T00:59:00.000Z"), M.easternDay("2026-07-08T08:00:00.000Z"), M.easternDay("2026-07-09T00:00:00.000Z"), M.easternDay("x")], ["2026-12-08", "2026-07-08", "2026-07-08", null], "a price after midnight in London is still the New York day's");
  for (const v of [view({ name: "vol", ticker: A }), null]) ok(M.turned(v, of) === v, "a view with no price is left alone");
}

const BATTERIES = { grammar, address, letters, sure, kept, readyOnes, site, turning };
for (const run of Object.values(BATTERIES)) run(REAL);

const PLANTS = [
  ["a second name keeps the letter", "grammar address letters", [["return held[p.link] === t ? p : { ...p, link: null };", "return p;"]]],
  ["a weight past four is taken", "address", [["n >= WORK.least && n <= WORK.most ? n : null", "n > 0 ? n : null"]]],
  ["a twin is kept", "address", [["if (!code || seen.has(code) || panes.length >= most)", "if (!code || panes.length >= most)"]]],
  ["ten panes are opened", "address", [["seen.has(code) || panes.length >= most", "seen.has(code) || panes.length > most"]]],
  ["an encoded address is not decoded", "address", [["try { raw = decodeURIComponent(raw); } catch { return { panes: [], dropped: raw ? 1 : 0 }; }", ""]]],
  ["a dot inside a ticker is left open", "grammar", [["p.map((x) => (TICKER.test(x) && x.includes(\".\") ? seal(x) : x))", "p"]]],
  ["each pane takes its own letter", "letters", [["if (!at.has(t)) at.set(t, free.shift() || null);", "at.set(t, free.shift() || null);"]]],
  ["a new name keeps the old strike", "letters", [["...(call.price !== undefined ? { price: undefined, dir: undefined, touch: undefined } : {})", ""]]],
  ["a contract follows a name with its strike", "letters", [["call.name === \"contract\" ? { name: \"odds\", ticker: t, ...(call.when ? { when: call.when } : {}) } : withName(call, t)", "withName(call, t)"]]],
  ["a side survives a new strike", "letters", [["{ ...call, price: value, dir: undefined, touch: undefined }", "{ ...call, price: value }"]]],
  ["a month is taken as an expiry", "letters", [["return when && String(day).length === 10 ? { ...call, when } : null;", "return when ? { ...call, when } : null;"]]],
  ["a pressed window is out of time order", "letters", [["x[4] > 0).sort((a, b) => a[5] - b[5])[i]", "x[4] > 0)[i]"]]],
  ["a pressed strike skips the empty row", "letters", [["at(rows(view.rows).filter((r) => real(r[0])), 0)", "at(rows(view.rows), 0)"]]],
  ["saved text is cut to fit", "kept", [["return text.length <= WORK.savedText ? text : null;", "return text.slice(0, WORK.savedText);"]]],
  ["a day behind stays in this year", "grammar", [["y = gone(at(y0)) ? y0 + 1 : y0", "y = y0"]]],
  ["a sector table by price is a ticker", "grammar", [["if (got || OF_NAMES.has(p[0]) || !(p.length > 1", "if ((got && !Object.hasOwn(NAMED, p[1])) || OF_NAMES.has(p[0]) || !(p.length > 1"]]],
  ["an address past its length loses codes in silence", "address", [["let dropped = raw.slice(whole.length).split(/[+\\s,]+/).filter(Boolean).length;", "let dropped = 0;"]]],
  ["any word is a sure ticker", "sure", [["|| loud(String(text), t))", "|| true)"]]],
  ["a small word is a ticker", "sure", [["\"(?:^|[^A-Za-z0-9$])\" + own + end).test(text)", "\"(?:^|[^A-Za-z0-9$])\" + own + end, \"i\").test(text)"]]],
  ["gamma does not say its night", "turning", [["{ ...f, note: \"at \" + shortDay(v.session) }", "f"]]],
  ["a comparison forgets its night", "turning", [["base: v.base || (day !== v.session ? v.session : null)", "base: null"]]],
  ["the sentence keeps the stored price", "turning", [["line: priceLive(v.t, q.px, q.chg, tailOf(v.t, v.line)),", "line: v.line,"]]],
  ["the level is lost from the sentence", "turning", [["return at < 0 ? \"\" : line.slice(at).replace(/\\.$/, \"\");", "return \"\";"]]],
  ["the typical days stay the stored ones", "turning", [["{ ...f, value: q.chg, note: typicalNote(z) }", "{ ...f, value: q.chg }"]]],
  ["the range ahead stays at the old price", "turning", [["const z = typicalOf(q.chg, v.sig), by = v.px > 0 ? q.px / v.px : 1;", "const z = typicalOf(q.chg, v.sig), by = 1;"]]],
  ["a curve is said to be read at the new price", "turning", [["{ ...v, now: q.px }", "{ ...v, now: q.px, spot: q.px }"]]],
  ["the flip is measured from the old price", "turning", [["note: flipNote(v.levels.flip, q.px)", "note: flipNote(v.levels.flip, v.spot)"]]],
  ["the implied ends are not moved", "turning", [["[n, m, lo * by, hi * by]", "[n, m, lo, hi]"]]],
  ["a streamed move is set beside a stored one", "turning", [["if (!q.every((x) => x && x.chg !== null)) return v;", "if (!q.some((x) => x && x.chg !== null)) return v;"], ["r.v.every((x, i) => x === q[i].chg)", "r.v.every((x, i) => !q[i] || x === q[i].chg)"], ["v: q.map((x) => x.chg)", "v: q.map((x, i) => (x ? x.chg : r.v[i]))"], ["q.reduce((a, x) => (x.at > a ? x.at : a), q[0].at)", "v.at"]]],
  ["the largest move is the stored one's", "turning", [["line: largestMove(rows, true) };", "line: v.line };"]]],
  ["an evening price is the next day's", "turning", [["const ET_BACK = 5 * 3600e3;", "const ET_BACK = 0;"]]],
  ["the first pane is not the largest", "readyOnes", [["\"RANK.RICH*2.4+RANK.CHEAP*1.6+A:SPY.VOL*1.8", "\"RANK.RICH*1.4+RANK.CHEAP*1.6+A:SPY.VOL*1.8"]]],
];
let planted = 0;
for (const [name, where, swaps] of PLANTS) {
  const M = await loadMutated("shared/flows-work.js", swaps, { salt: ++planted });
  const caught = where.split(" ").some((k) => { const held = checks; try { BATTERIES[k](M); return false; } catch (e) { if (!(e instanceof assert.AssertionError)) throw e; return true; } finally { checks = held; } });
  ok(caught, "planted wrong build is caught: " + name);
}

console.log("flows-work: " + checks + " checks, " + ALL.length + " codes read and written, 1,500 random addresses, " + planted + " planted wrong builds caught");
