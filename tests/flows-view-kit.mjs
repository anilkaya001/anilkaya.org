import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bootModules } from "./lib/ui-boot.mjs";
import { FLOWS_PAGES, designShell } from "../shared/flows-pages.js";
import { drawEarly, drawName, DRAW_PRESETS, DRAW_SCRIPTS } from "../shared/flows-page-draw.js";
import { FORECAST_ALT, MODAL_ALT } from "../shared/flows-ask.js";

const KIT = "flows-view-kit.js", read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const OWN = ["assets/js/flows-view-kit.js", "assets/js/flows-view-stage.js", "assets/js/flows-view-card.js", "assets/js/flows-view.js"], CSS = "assets/css/flows-lux-view.css";
let checks = 0, planted = 0;
const ok = (c, m) => { if (!c) assert.fail(m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++; };
const near = (a, b, tol, m) => ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${m}: ${a} against ${b}`);
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const load = (patches = {}) => { const box = bootModules(["flows-ui.js", KIT], patches), w = box.window; box.URLSearchParams = URLSearchParams; return { K: w.FlowsUI.viewKit, F: w.FlowsUI.F }; };

const pay = (legs, cost, S) => legs.reduce((v, l) => v + l.qty * 100 * (l.type === "C" ? Math.max(0, S - l.K) : Math.max(0, l.K - S)), 0) - cost;
const kinks = (legs) => [...new Set(legs.map((l) => l.K))].sort((a, b) => a - b);
function someCard(r) {
  const n = 1 + Math.floor(r() * 4), legs = Array.from({ length: n }, () => ({ type: r() < 0.5 ? "C" : "P", K: 60 + 5 * Math.floor(r() * 16), qty: r() < 0.5 ? 1 : -1 })), cost = Math.round((r() - 0.4) * 900), xs = [1, ...kinks(legs), 400], breakevens = [];
  for (let i = 1; i < xs.length; i++) { const a = pay(legs, cost, xs[i - 1]), b = pay(legs, cost, xs[i]); if (a * b < 0) breakevens.push(xs[i - 1] + (xs[i] - xs[i - 1]) * a / (a - b)); }
  return { legs, cost, breakevens };
}
const VERTICAL = { legs: [{ type: "C", K: 100, qty: 1 }, { type: "C", K: 110, qty: -1 }], cost: 400, breakevens: [104] };
const flat = (parts) => parts.map((p) => p[0]).join(""), loud = (parts) => parts.filter((p) => p[1]).map((p) => p[0]);

const BATTERY = {
  address({ K }) {
    eq(K.readAddress("?t=nvda&e=2027-01-15&p=128.4,141.2,155&s=callBull"), { t: "NVDA", e: "2027-01-15", p: [128.4, 141.2, 155], s: "callBull" }, "a full address reads as name, expiry, three prices and the structure picked");
    eq(K.readAddress("?t=BRK.B"), { t: "BRK.B", e: null, p: null, s: null }, "a name with a dot");
    for (const bad of ["", "?", "?t=", "?t=%3Cb%3E", "?t=1ABC", "?t=ABCDEFGHIJKL", "?t=A%20B"]) eq(K.readAddress(bad).t, null, `no name in ${JSON.stringify(bad)}`);
    for (const bad of ["2027-1-15", "15-01-2027", "2027-01-15T00", "x"]) eq(K.readAddress("?t=A&e=" + bad).e, null, `no expiry in ${bad}`);
    for (const bad of ["1,2", "1,2,3,4", "3,2,1", "1,1,2", "0,1,2", "-1,1,2", "1,x,2", "1,,2", "1,2,Infinity", ",,"]) eq(K.readAddress("?t=A&p=" + bad).p, null, `no prices in ${bad}`);
    for (const bad of ["", "ab", "%3Cb%3E", "a1b2", "elevenlettr"]) eq(K.readAddress("?t=A&s=" + bad).s, null, `no structure in ${JSON.stringify(bad)}`);
    const r = rng(3);
    for (let i = 0; i < 200; i++) {
      const p = [20 + r() * 50, 80 + r() * 50, 140 + r() * 900], back = K.readAddress(K.writeAddress({ t: "BF-B", e: "2027-01-15", p, s: "wings" }));
      ok(back.t === "BF-B" && back.e === "2027-01-15" && back.s === "wings" && back.p.every((v, k) => Math.abs(v - p[k]) <= 0.005 + 1e-9), "an address reads back to the cent");
    }
    eq([K.writeAddress({ t: "SPY" }), K.writeAddress({ t: "SPY", e: "2027-01-15", p: [128.4, 141.2, 1.005] })], ["?t=SPY", "?t=SPY&e=2027-01-15&p=128.4,141.2,1.01"], "nothing drawn, nothing written; prices as short as they are, rounded as the page prints them");
    const legs = [{ sym: "SYA101270115C00100000", qty: 1 }, { sym: "SYA101270115P00090000", qty: -1 }];
    eq([K.strategyHref("SYA101", "2027-01-15", legs), K.strategyHref("SPY", "2027-01-15", []), K.strategyHref("SPY")], ["/flows/strategy/?t=SYA101&s=custom&expiry=2027-01-15&legs=SYA101270115C00100000@1,SYA101270115P00090000@-1", "/flows/strategy/?t=SPY", "/flows/strategy/?t=SPY"], "Strategy's own address carries the legs with their signs, and the name alone where there are none");
  },

  odds({ K }) {
    eq([0.37, 0.005, 0.0049, 0, 0.9949, 0.995, 0.9999, 1].map(K.odds), ["37%", "1%", "<1%", "0%", "99%", ">99%", ">99%", "100%"], "a chance that is not certain is never printed as certain, nor one that is not nil as nil");
    eq([0, 1, 2, 2.5, 4, 0.5].map(K.times), ["0\u00d7", "1\u00d7", "2\u00d7", "2.5\u00d7", "4\u00d7", "0.5\u00d7"], "a multiple is printed as it is and never rounded to another");
    eq(K.RANKS, ["Nearest structure", "Second nearest", "Third nearest"], "each place has its own name");
  },

  opening({ K }) {
    const at = (days, monthlies = []) => K.openingOf(days.map((d) => ({ days: d, expiry: String(d) })), (e) => monthlies.includes(Number(e)));
    eq([at([2, 9, 31, 60]), at([10, 25, 32, 60], [25]), at([1, 2, 3]), at([2, 95]), at([2, 140]), at([])], [2, 1, 2, 1, 0, -1], "the expiry nearest thirty days, a monthly before a weekly nine days nearer, and one of this week only when nothing else is near");
    const ideas = { rows: [{ t: "AAA", grade: 2 }, { t: "CCC", grade: 3 }, { t: "BBB", grade: 3 }, { t: "<b>", grade: 9 }, null, { grade: 9 }] }, board = (rows) => ({ rows });
    eq([K.strongestOf(ideas, [board([{ t: "BBB", cnv: 40 }]), board([{ t: "CCC", cnv: 71 }])]), K.strongestOf(ideas, [null, board([])])], ["CCC", "BBB"], "the best grade, then the stronger score, then the alphabet");
    eq([K.strongestOf(null, []), K.strongestOf({ rows: [] }, [board([{ t: "AAA", cnv: 9 }])])], [null, null], "no idea, no name");
  },

  motion({ K }) {
    const a = { c: 0.01, sL: 0.5, sR: 2 }, b = { c: -0.03, sL: 2, sR: 0.5 };
    for (const [k, v] of [[0, a], [1, b]]) for (const e of ["c", "sL", "sR"]) near(K.blend(a, b, k)[e], v[e], 1e-12, "a blend ends where it should");
    near(K.blend(a, b, 0.5).sL, 1, 1e-12, "half way between half and double is one");
    let last = -1;
    for (let i = 0; i <= 200; i++) { const v = K.glide(i / 200); ok(v >= last - 1e-12 && v >= -1e-12 && v <= 1 + 1e-12, "a glide never turns back or runs past"); last = v; }
    near(K.glide(0), 0, 1e-12, "a glide starts at rest"); near(K.glide(1), 1, 1e-12, "and arrives");
    const m = [90, 100, 110];
    eq(K.compare(m, m, 0.021), { move: 0.021, width: 0, lean: 0 }, "the market against itself, with the move of the mean it was given");
    const wide = K.compare(m, m.map((p) => 100 * Math.pow(p / 100, 1.4)));
    near(wide.width, 0.4, 1e-9, "forty per cent wider"); eq(wide.lean, 0, "a view wider on both sides does not lean");
    eq([K.compare(m, [90, 100, 125]).lean, K.compare(m, [75, 100, 110]).lean], [1, -1], "a longer upper side leans up, a longer lower side down");
  },

  words({ K }) {
    const say = (kind, d, slim) => K.sentence(kind, { move: 0, width: 0, lean: 0, ...d }, "Jan 15", slim);
    eq(flat(say("market")), "What options price for Jan 15. Drag the curve to draw your view.", "the market's own curve is never called a view");
    eq([flat(say("site", { width: 0.12 })), flat(say("site", { width: -0.12 }, true)), flat(say("site", { width: 0.004 }))], ["Flows' model for Jan 15 is 12% wider than the market's. Drag the curve to draw yours.", "Flows' model for Jan 15 is 12% narrower. Drag the curve to draw yours.", "Flows' model for Jan 15 is as wide as the market's. Drag the curve to draw yours."], "nor is the model: it says whose it is and how wide");
    eq([flat(say("mine", { move: 0.051, width: 0.2, lean: 1 })), flat(say("mine", { move: -0.0204 })), flat(say("mine", { width: -0.3 })), flat(say("mine", { lean: -1 })), flat(say("mine", {})), flat(say("mine", { move: 0.0004, width: 0.004 }))],
      ["Your view: 5.1% higher and 20% wider than the market's, leaning up.", "Your view: 2.0% lower than the market's.", "Your view: 30% narrower than the market's.", "Your view: as wide as the market's, leaning down.", "Your view is the market's.", "Your view is the market's."], "your own says what it moved, and nothing that would print as nought");
    eq(loud(say("mine", { move: 0.051, width: 0.2 })), ["5.1% higher", "20% wider"], "the figures are the loud words");
    const law = { F: 100, lo: Math.log(0.8), hi: Math.log(1.25), left: 0.05, right: 0.05 };
    eq([K.reachSaid([88.126, 100, 112.5], law), K.reachSaid([70, 100, 112.5], { ...law, left: 0.12 }), K.reachSaid([88, 100, 140], { ...law, right: 0.14 }), K.reachSaid([88, 100, 112])], ["88.13 to 112.50", "under 80.00 to 112.50", "88.00 to over 125.00", "88.00 to 112.00"], "an end past the strikes that were quoted is said as under or over the last one, never as a price");
  },

  ends({ K }) {
    const law = { lo: Math.log(0.8), hi: Math.log(1.25), left: 0.134, right: 0.171, half: 0.34, cdf: (x) => 0.5 + x, at: (u) => u - 0.5 };
    eq([0.7, 0.9, 1.1, 1.4].map((m) => K.belowSaid(law, Math.log(m))), ["<14%", "39%", "60%", ">82%"], "the chance below: past the last strike, what the last strike bounds");
    eq([0.7, 0.9, 1.1, 1.4].map((m) => K.aboveSaid(law, Math.log(m))), [">86%", "61%", "40%", "<18%"], "and the chance above");
    eq([K.belowSaid(law, law.lo), K.aboveSaid(law, law.hi)], ["28%", "28%"], "the last strikes themselves are quoted");
    const fine = { ...law, left: 0.004, right: 0.004 }, even = { ...law, left: 0.14, right: 0.2 };
    eq([K.belowSaid(fine, -1), K.belowSaid(fine, 1), K.aboveSaid(fine, 1), K.aboveSaid(fine, -1), K.belowSaid(even, -1), K.belowSaid(even, 1)], ["<1%", ">99%", "<1%", ">99%", "<14%", ">80%"], "a bound is never rounded past what it bounds, and a whole per cent stays itself");
    const r = rng(29);
    for (let t = 0; t < 400; t++) {
      const left = r() * 0.2, right = r() * 0.2, l = { ...law, left, right }, n = (text) => Number(text.slice(1, -1)) / 100;
      ok(n(K.belowSaid(l, -1)) >= left - 1e-9 && n(K.belowSaid(l, -1)) < left + 0.0101 && n(K.belowSaid(l, 1)) <= 1 - right + 1e-9 && n(K.aboveSaid(l, 1)) >= right - 1e-9 && n(K.aboveSaid(l, -1)) <= 1 - left + 1e-9, "every bound holds, by less than a point");
    }
    eq([K.middleSaid(law), K.middleSaid({ ...law, right: 0.1 }), K.middleSaid({ ...law, left: 0.18, right: 0.1 })], ["\u00b128.2% or more", "\u00b134.0%", "\u00b128.2% or more"], "two in three reach at least as far as the quotes do");
  },

  payoff({ K }) {
    const r = rng(17);
    for (let t = 0; t < 500; t++) {
      const card = someCard(r), S = 40 + r() * 130, a = 50, b = 150;
      near(K.payAt(card, S), pay(card.legs, card.cost, S), 1e-6, "one lot at a price");
      const pts = K.payPoints(card, a, b);
      ok(pts[0][0] === a && pts[pts.length - 1][0] === b && pts.every(([x, v], i) => (!i || x > pts[i - 1][0]) && Math.abs(v - pay(card.legs, card.cost, x)) < 1e-6) && kinks(card.legs).filter((k) => k > a && k < b).every((k) => pts.some(([x]) => x === k)), "its corners from left to right, each at what it pays");
      const xs = [a, ...kinks(card.legs).filter((k) => k > a && k < b), b], ys = xs.map((x) => pay(card.legs, card.cost, x));
      for (const value of [Math.min(...ys), Math.max(...ys)]) {
        const got = K.level(card, value, a, b), most = Math.max(...xs.slice(1).map((x, i) => (Math.abs(ys[i] - value) < 0.5 && Math.abs(ys[i + 1] - value) < 0.5 ? x - xs[i] : 0)));
        ok(got && Math.abs(pay(card.legs, card.cost, got[0]) - value) < 0.5 && Math.abs(pay(card.legs, card.cost, (got[0] + got[1]) / 2) - value) < 0.5, "a level stands where the payoff has it");
        near(got[1] - got[0], most, 1e-9, "on its longest flat piece");
      }
    }
    eq(K.level(VERTICAL, 5000, 50, 150), null, "a value the payoff never takes has no place");
  },

  live({ K }) {
    const body = (o = {}) => ({ status: "ok", session: "2026-12-21", fields: ["o", "px"], rows: { SYA101: [1, 103.15] }, fresh: { readAt: "2026-12-21T15:05:00.000Z" }, ...o });
    eq(K.liveOf(body(), "SYA101", "2026-12-18"), { px: 103.15, at: Date.parse("2026-12-21T15:05:00.000Z"), session: "2026-12-21" }, "a price of a later session is the price now, with its own time and day");
    for (const [why, b, t, day] of [["the session of the quotes", body(), "SYA101", "2026-12-21"], ["an earlier session", body({ session: "2026-12-17" }), "SYA101", "2026-12-18"], ["another name", body(), "SYB202", "2026-12-18"], ["no price", body({ rows: { SYA101: [1, null] } }), "SYA101", "2026-12-18"], ["a price of nought", body({ rows: { SYA101: [1, 0] } }), "SYA101", "2026-12-18"], ["no time", body({ fresh: {} }), "SYA101", "2026-12-18"], ["no price column", body({ fields: ["o", "v"] }), "SYA101", "2026-12-18"], ["a pending read", { status: "pending" }, "SYA101", "2026-12-18"], ["nothing", null, "SYA101", "2026-12-18"]]) eq(K.liveOf(b, t, day), null, `${why} is no price now`);
  },

  roll({ K }) {
    const u = { t: ["SYA101", "SYB202", "SYC303", "SYD404", "<b>"], units: { chg: ["fraction", 1e4], mcap: ["usd", 1e-8] }, cols: { chg: [275, null, -41, 0, 9], mcap: [120, 900, 900, null, 5000] } };
    eq(K.rollOf(u), [{ t: "SYB202", chg: null, cap: 9e10 }, { t: "SYC303", chg: -0.0041, cap: 9e10 }, { t: "SYA101", chg: 0.0275, cap: 1.2e10 }, { t: "SYD404", chg: 0, cap: 0 }], "the names of the night, the largest first, a tie by the alphabet, a change that is not known left unknown and one of nought kept");
    eq([K.rollOf(null), K.rollOf({}), K.rollOf({ t: ["SYA101"] })], [[], [], [{ t: "SYA101", chg: null, cap: 0 }]], "no night, no names; a night without figures still names them");
  },

  prices({ K }) {
    const r = rng(31), steps = [-1, 0, 1, 2, 3].flatMap((e) => [1, 2, 5].map((m) => m * 10 ** e));
    const every = (a, b, step) => Array.from({ length: Math.floor(b / step + 1e-9) - Math.ceil(a / step - 1e-9) + 1 }, (_, i) => Math.round((Math.ceil(a / step - 1e-9) + i) * step * 1e6) / 1e6), ticks = (a, b, n) => every(a, b, steps.find((s) => (b - a) / s <= n));
    eq([K.pricesAt(ticks, 77, 213, 3, 139.9), K.pricesAt(ticks, 62, 148, 2, 100.4), K.pricesAt(ticks, 62, 148, 3, 100.4), K.pricesAt(ticks, 62, 148, 12, 100.4)], [[100, 150, 200], [100, 120], [80, 100, 120], [70, 80, 90, 100, 110, 120, 130, 140]], "a short table shows the round prices nearest the quotes, a long one every round price of the picture");
    for (let t = 0; t < 400; t++) {
      const mid = 20 + r() * 700, a = mid * (0.4 + 0.4 * r()), b = mid * (1.15 + r()), n = 2 + Math.floor(r() * 10), got = K.pricesAt(ticks, a, b, n, mid), gap = got[1] - got[0];
      ok(got.length <= n && got.length >= Math.min(n, 3), `${n} rows are wanted between ${a.toFixed(1)} and ${b.toFixed(1)} and ${got.length} come`);
      ok(got.every((p, i) => p >= a - 1e-9 && p <= b + 1e-9 && (!i || Math.abs(p - got[i - 1] - gap) < 1e-6)), `the rows run up in one step inside the picture: ${got}`);
      const left = every(a, b, gap).filter((p) => !got.some((q) => Math.abs(p - q) < 1e-6)), far = Math.max(...got.map((p) => Math.abs(p - mid)));
      ok(left.every((p) => Math.abs(p - mid) >= far - 1e-6), `a nearer price is left out: ${got} about ${mid.toFixed(1)}, without ${left}`);
    }
  },

  lights({ K }) {
    const r = rng(23), Phi = (z) => 1 / (1 + Math.exp(-1.7 * z));
    for (let t = 0; t < 120; t++) {
      const W = 300 + r() * 1600, p = 9.5 + r() * 9, count = [200, 500, 1000, 2000][t % 4], c = W * (0.3 + 0.4 * r()), s = W * (0.05 + 0.3 * r()), mine = (x) => Phi((x - c) / s), market = (x) => Phi((x - W / 2) / (W / 6)), set = K.lattice({ W, p, count, mine, market });
      near(set.cols.reduce((v, q) => v + q.has, 0) + set.below + set.above, count, count * 2e-3 + 1, "every light has a place: in a column, or beyond an edge");
      for (const q of set.cols) near(q.has, count * Math.max(0, mine(Math.min(W, q.x + p / 2)) - mine(Math.max(0, q.x - p / 2))), 1e-6, "a column holds the share of outcomes that lie in it");
      for (const q of set.cols) near(q.had, count * Math.max(0, market(Math.min(W, q.x + p / 2)) - market(Math.max(0, q.x - p / 2))), 1e-6, "beside what options price there");
      ok(set.cols.every((q, i) => !i || Math.abs(q.x - set.cols[i - 1].x - p) < 1e-6 || q.x > set.cols[i - 1].x + p), "columns stand one pitch apart");
    }
    for (const area of [1e4, 2.2e4, 6e4, 9e4, 2e5, 9e5]) { const n = K.countFor(area); ok(K.COUNTS.includes(n) && (n === K.COUNTS[0] || Math.sqrt(area / n) >= K.PITCH) && !K.COUNTS.some((m) => m > n && Math.sqrt(area / m) >= K.PITCH), `${area} px\u00b2 take the most lights that still stand apart: ${n}`); }
  },

  layout({ K }) {
    for (const [W, H] of [[2100, 1180], [1010, 640], [700, 470], [366, 380], [296, 320]]) for (const split of [0, 0.5, 1]) {
      const L = K.layout(W, H, split);
      ok(L.phone === W < 620 && L.top >= 44 && L.base > L.top + 60 && L.payTop > L.top && L.payBot > L.payTop && L.foot > L.payBot && L.foot <= H - 20, `${W}x${H}: flags, curves, payoff and axis stand one under the other`);
      if (split === 1) ok(L.payTop > L.base && L.base - L.top > 1.4 * (L.payBot - L.payTop), "with a structure the payoff stands under the curves, and the curves have the larger share");
      if (split === 0) ok(L.base === L.foot, "with none the curves take the whole height");
    }
  },
};

const base = load();
for (const run of Object.values(BATTERY)) run(base);

{
  const page = designShell(FLOWS_PAGES.drawPage({ username: "m", name: "AAPL" }), true), bare = FLOWS_PAGES.drawPage({ username: "m" }), bad = FLOWS_PAGES.drawPage({ username: "m", name: 'A"><img src=x>' });
  ok(!bad.includes("<img") && !/data-t=/.test(bad) && bad.includes("card?t={t}"), "a hostile name never reaches the page");
  ok(/id="vwName"[^>]*value="AAPL"/.test(page) && /data-t="AAPL"/.test(page) && page.includes("card?t=AAPL") && !page.includes("{t}"), "a good one does, and its card is asked for before any script has run");
  ok(bare.includes("card?t={t}") && !/data-t="/.test(bare), "with none the address says it");
  eq([drawName("aapl"), drawName("BRK.B"), drawName("<b>"), drawEarly("card?t={t}", "SYA101")], ["", "BRK.B", "", "card?t={t}"], "a symbol in capitals or nothing, and an invented one is never read early");
  ok((page.match(/<h1/g) || []).length === 1, "one h1");
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  ok(ids.length === new Set(ids).size, "no id twice");
  const asked = new Set(OWN.flatMap((f) => [...read(f).matchAll(/\$\("(vw\w+)"\)|getElementById\("(vw\w+)"\)/g)].map((m) => m[1] || m[2])));
  eq([...asked].filter((id) => !ids.includes(id) && id !== "vwOff"), [], "every element the scripts reach for is in the page");
  eq([...page.matchAll(/data-p="(\w+)"/g)].map((m) => m[1]), ["market", "site", "higher", "lower", "quiet", "wild", "report"], "seven presets in one row");
  eq([...page.matchAll(/<script src="\/assets\/js\/([\w.-]+)\?/g)].map((m) => m[1]).filter((f) => /view|payoff/.test(f)), DRAW_SCRIPTS.map((f) => f.split("/").pop()), "its scripts in the order they stand on each other");
  ok(page.includes("/assets/css/flows-lux-view.css?v=") && !FLOWS_PAGES.strategyPage({ username: "m" }).includes("flows-lux-view.css"), "its sheet is on it alone");
  ok(/href="\/flows\/draw\/"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/flows\/draw\/"/.test(page), "the rail marks the page it is on");

  const NOT_WORDS = /[{}<>#=;|]|^\s*$|\.vw|vw-|^[a-z-]+$|rgb|px |aria-|data-|svg|^M\d|\bvw\b|application\/|same-origin|source-over|destination-in|max-age|forced-colors|min-width|lx-|is-[a-z]/;
  const strings = OWN.flatMap((f) => [...read(f).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1].replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))).filter((s) => /[A-Za-z]{2,} [A-Za-z]/.test(s) && !NOT_WORDS.test(s)));
  const body = page.slice(page.indexOf('<div class="vw" id="vwMain"'), page.indexOf("</main>"));
  const shown = [...body.replace(/<[^>]+>/g, "\n").split("\n"), ...[...body.matchAll(/(?:title|aria-label|placeholder)="([^"]+)"/g)].map((m) => m[1]), ...DRAW_PRESETS.map((p) => p[2])].map((s) => s.replace(/&#39;/g, "'").trim()).filter((s) => /[A-Za-z]{2}/.test(s));
  ok(strings.length > 25 && shown.length > 40, `there is copy to read: ${strings.length} and ${shown.length}`);
  const banned = new RegExp("\\b(?:" + FORECAST_ALT + "|" + MODAL_ALT + "|tape|guarantee\\w*|recommend\\w*|unusual)\\b", "i");
  for (const s of [...strings, ...shown]) {
    ok(!banned.test(s), `no forecast, promise or advice: ${s}`);
    for (const part of s.split(/[.!?;] /)) ok(part.trim().split(/\s+/).length <= 14, `at most fourteen words: ${part}`);
    ok(!/\u2014/.test(s) || s.trim() === "\u2014", `no em dash inside prose: ${s}`);
    ok(!/at (?:the )?(?:stored )?(?:ask|bid)\b/i.test(s), `a leg is bought on the ask side: ${s}`);
  }
}
for (const file of [...OWN, CSS, "shared/flows-page-draw.js"]) {
  const s = read(file), literal = /#[0-9a-f]{3,8}\b(?=[;"' ),])|\b(?:rgba?|hsla?|oklch|lab)\(\s*[\d.]/i;
  ok(!literal.test(s), `${file}: no colour literal`);
  ok(!/!important/.test(s), `${file}: nothing is forced`);
  ok(!/\/\*|(^|[^:"'\\])\/\/(?!\/)/m.test(s.replace(/"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|\/(?:[^/\\\n]|\\.)+\/[gimsuy]*/g, "")), `${file}: no comment`);
  ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|localStorage|sessionStorage|indexedDB|\.toFixed\(|toLocaleString|Intl\./.test(s), `${file}: text is written as text, nothing is stored, and figures go through the shared formatter`);
}

const WRONG = [
  ["prices out of order are read", ["address"], [["p[0] < p[1] && p[1] < p[2]", "p[0] < p[2]"]]],
  ["a hole in the prices reads as zero", ["address"], [['(v.trim() === "" ? NaN : Number(v))', "Number(v)"], ["v > 0 && Number.isFinite(v)", "v >= 0 && Number.isFinite(v)"]]],
  ["the address keeps whole dollars", ["address"], [["const cents = (p) => String(Number(F.px(p)))", "const cents = (p) => String(Number(F.px(p, 0)))"]]],
  ["the structure picked is lost from the address", ["address"], [['if (s) q.push("s=" + s);', ""]]],
  ["Strategy is given the legs without their sides", ["address"], [['l.sym + "@" + l.qty', 'l.sym + "@" + Math.abs(l.qty)']]],
  ["a near certainty is printed as one", ["odds"], [["v >= 0.995 && v < 1 ? \">99%\" : ", ""]]],
  ["two and a half times is printed as three", ["odds"], [['(v > 0 ? F.strike(v) : "0")', '(v > 0 ? F.px(v, 0) : "0")']]],
  ["the second place is called the nearest", ["odds"], [['"Second nearest"', '"Nearest structure"']]],
  ["a weekly beats the monthly beside it", ["opening"], [["(monthly(r.expiry) ? 9 : 0)", "(monthly(r.expiry) ? 0 : 0)"]]],
  ["the page opens on tomorrow's expiry", ["opening"], [["(r.days < 5 ? 40 : 0)", "(r.days < 5 ? -40 : 0)"]]],
  ["the weakest idea opens", ["opening"], [["(b.grade || 0) - (a.grade || 0)", "(a.grade || 0) - (b.grade || 0)"]]],
  ["a glide runs past its end", ["motion"], [["(1 + 1.6 * k * (1 - k))", "(1 - 9 * k * (1 - k))"]]],
  ["a blend is straight in the slopes", ["motion"], [["sL: Math.exp(Math.log(a.sL) + (Math.log(b.sL) - Math.log(a.sL)) * k)", "sL: a.sL + (b.sL - a.sL) * k"]]],
  ["a lean is read the wrong way", ["motion"], [["up > low ? 1 : -1", "up > low ? -1 : 1"]]],
  ["the sentence calls wider narrower", ["words"], [['(d.width > 0 ? " wider" : " narrower")', '(d.width < 0 ? " wider" : " narrower")']]],
  ["the model is called your view", ["words"], [['if (kind === "site") return', 'if (kind === "nobody") return']]],
  ["the market's curve is called your view", ["words"], [['if (kind === "market") return', 'if (kind === "nobody") return']]],
  ["an end past the quotes is printed as a price", ["words"], [["const low = law && law.left > 0.1, high = law && law.right > 0.1", "const low = false, high = false"]]],
  ["a chance past the quotes is printed as if it were priced", ["ends"], [["x < law.lo ? most(law.left) : x > law.hi ? least(1 - law.right) : odds(law.cdf(x))", "odds(law.cdf(x))"]]],
  ["a bound is rounded to the nearest", ["ends"], [["Math.ceil(v * 100 - 1e-9)", "Math.round(v * 100)"]]],
  ["the two sides of a bound are swapped", ["ends"], [["x < law.lo ? least(1 - law.left) : x > law.hi ? most(law.right)", "x < law.lo ? most(law.left) : x > law.hi ? least(1 - law.right)"]]],
  ["two in three are placed past the quotes", ["ends"], [["const low = law.left > 0.16, high = law.right > 0.16;", "const low = false, high = false;"]]],
  ["one contract is one share", ["payoff"], [["LOT = 100;", "LOT = 1;"]]],
  ["a put pays like a call", ["payoff"], [["Math.max(l.K - S, 0)), 0) * LOT", "Math.max(S - l.K, 0)), 0) * LOT"]]],
  ["a level takes the first flat piece", ["payoff"], [["(!best || xs[i] - xs[i - 1] > best[1] - best[0])", "!best"]]],
  ["a corner is left out of the picture", ["payoff"], [["[...new Set([a, ...strikesOf(card), ...card.breakevens, b])]", "[...new Set([a, ...card.breakevens, b])]"]]],
  ["the price at the quotes is called the price now", ["live"], [["!(body.session > after)", "!(body.session >= after)"]]],
  ["a missing price is nought", ["live"], [["!(r[i] > 0)", "!(r[i] >= 0)"]]],
  ["the smallest names stand first", ["roll"], [["b.cap - a.cap ||", "a.cap - b.cap ||"]]],
  ["a change that is not known reads as nought", ["roll"], [['typeof own[i] === "number" ? own[i] / scale : null', "true ? (own[i] || 0) / scale : null"]]],
  ["a short table keeps a single price", ["prices"], [["ps.length < Math.min(count, 3) && n < count + 12", "false"]]],
  ["a short table keeps the lowest prices", ["prices"], [["Math.abs(x - mid) - Math.abs(y - mid)", "x - y"]]],
  ["the outcomes beyond the edge are dropped", ["lights"], [["below: count * a[0], above: count * (1 - a[n + 1])", "below: 0, above: 0"]]],
  ["the lights crowd", ["lights"], [["(Math.sqrt(area / n) >= PITCH ? n : best)", "(Math.sqrt(area / n) >= PITCH / 2 ? n : best)"]]],
  ["the payoff has the larger share", ["layout"], [["(phone ? 0.32 : 0.31)", "(phone ? 0.6 : 0.6)"]]],
  ["the curves never take the free height", ["layout"], [["base: foot - (pay + gap) * split", "base: foot - (pay + gap)"]]],
];
for (const [name, sections, pairs] of WRONG) {
  const mods = load({ [KIT]: pairs }), held = checks;
  let caught = null;
  for (const s of sections) { try { BATTERY[s](mods); } catch (e) { caught = e; break; } }
  checks = held;
  assert.ok(caught, `the planted build passed: ${name}`);
  assert.ok(caught instanceof assert.AssertionError, `${name} fails by a check, not a crash: ${caught && caught.stack}`);
  planted++;
}
console.log(`flows-view-kit: ${checks} checks, ${planted} planted wrong builds caught`);
