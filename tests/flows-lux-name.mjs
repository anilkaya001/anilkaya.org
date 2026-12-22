import assert from "node:assert/strict";
import { bootModules, bootUI } from "./lib/ui-boot.mjs";

const NAME = "flows-lux-name.js", SHEETS = "flows-lux-sheets.js", WALL = "flows-lux-wall.js";
const F = bootUI().F;
const MINUS = "\u2212", DAY = 864e5, YEAR = Math.sqrt(252);
let checks = 0;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const normal = (r) => { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s - 6; };
const near = (a, b, tol = 1e-9) => a !== null && b !== null && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const plain = (v) => JSON.parse(JSON.stringify(v));

function sessions(from, n) {
  const out = [];
  for (let t = Date.parse(from + "T00:00:00Z"); out.length < n; t += DAY) if (new Date(t).getUTCDay() % 6) out.push(iso(t));
  return out;
}

const DATES = sessions("2025-12-22", 252), LAST = DATES[251];
const closes = (() => { const r = rng(5), out = [100]; while (out.length < 252) out.push(+(out[out.length - 1] * Math.exp(0.018 * normal(r))).toFixed(2)); return out; })();

function makeCard(over = {}) {
  const spot = closes[251], xs = Array.from({ length: 41 }, (_, i) => +(spot * (0.85 + 0.3 * i / 40)).toFixed(4));
  return {
    v: 21, ticker: "SYA101", status: "ok", depth: "board", sessionDate: LAST, generatedAt: LAST + "T22:30:00.000Z", spot, score: -32, conviction: 91,
    regime: { label: "long", labelFrom: "book", bookGamma: 135e6 },
    panels: {
      context: { status: "ok", changePct: closes[251] / closes[250] - 1, week52Pos: null, candleKeys: ["date", "open", "high", "low", "close", "volume"], candles: DATES.map((d, i) => [d, closes[i], closes[i] * 1.01, closes[i] * 0.99, closes[i], 1e6 + i]) },
      volContext: { status: "ok", ivRank: { status: "ok", rows: DATES.slice(-60).map((date, i) => ({ date, vol: 0.4 + 0.002 * i, rank1y: i })).reverse() } },
      pricedMove: { status: "ok", iv30: 0.518 },
      path: { status: "ok", netPremium: -9.5e6, series: [[0, -1e6], [1, -3.3e7], [2, -9.5e6]] },
      scoreOverlay: { status: "ok", rows: Array.from({ length: 42 }, (_, i) => ({ score: i - 60 })) },
      levels: { status: "ok", spot, zeroGamma: { px: +(spot * 0.93).toFixed(2), profile: { x: xs, g: xs.map((x) => (x - spot * 0.93) * 4e6) } } },
    },
    ...over,
  };
}
const HIST = (() => {
  const r = rng(9), t0 = Date.parse(DATES[0] + "T00:00:00Z"), mk = (f, s) => ({ x: DATES.map((_, i) => Math.round(f(i))), s });
  return { status: "ok", d0: DATES[0], dd: DATES.map((d) => (Date.parse(d + "T00:00:00Z") - t0) / DAY), gex: { status: "ok", g: mk(() => 900 + 700 * normal(r), 2) },
    volume: { np: { x: DATES.map((_, i) => (i === 251 ? -95 : Math.round(120 * normal(r)))), s: 5 }, vol: mk(() => 4000 + 900 * normal(r), 3), pc: mk(() => 60 + 12 * normal(r), -2), oi: mk((i) => 20000 + 7 * i, 3) } };
})();
const CARDX = { status: "ok", cone: { status: "ok", tenors: [{ days: 30, iv: 0.51, min: 0.31, q1: 0.36, median: 0.41, q3: 0.46, max: 0.7, pct: 0.87, samples: 251 }] } };

function judgeName(N) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); }, r = rng(17);

  for (let k = 0; k < 60; k++) {
    const xs = Array.from({ length: 5 + Math.floor(80 * r()) }, () => (r() < 0.1 ? null : Math.round(40 * normal(r)) / 10)), known = xs.filter((v) => v !== null), v = known.length ? known[Math.floor(r() * known.length)] : 0;
    const s = known.slice().sort((a, b) => a - b), p = r(), at = (s.length - 1) * p, lo = Math.floor(at), want = s.length ? s[lo] * (1 - (at - lo)) + s[Math.min(lo + 1, s.length - 1)] * (at - lo) : null;
    t(want === null ? N.quant(xs, p) === null : near(N.quant(xs, p), want), "a quantile interpolates between the two values around it");
    const q = N.place(xs, v), below = known.filter((x) => x <= v).length;
    t(known.length < 20 ? q === null : near(q.p, below / known.length) && q.n === known.length && q.top === (v === s[s.length - 1]) && q.low === (v === s[0]), "a place is the share of values at or below, and is not said of fewer than twenty");
  }
  for (const [W, H, n] of [[338, 330, 252], [646, 400, 252], [1060, 830, 252], [646, 400, 61]]) {
    const own = makeCard(), rows = own.panels.context.candles.slice(-n), b = N.held({ ...own, panels: { context: { ...own.panels.context, candles: rows } } }), pts = N.first(b, W, H), last = rows.slice(-(pts ? pts.length : 0)).map((q) => q[4]);
    t(pts && pts.length === Math.min(n, Math.max(40, Math.min(130, Math.floor((W - 78) / 4.6)))) && pts.every((p, i) => p[0] > (i ? pts[i - 1][0] : 0) && p[0] < W - 78 && p[1] >= 26 && p[1] <= 0.82 * (H - 22) && last.every((v, j) => !(v > last[i]) || pts[j][1] < p[1])), "the first trace is the card\u2019s own closes, in order and inside the plot");
  }
  t(N.first(N.held(makeCard()), 220, 300) === null && N.first(null, 600, 400) === null, "a card with no bars, or no room, keeps the sentence");
  const said = (p, n) => N.placed({ p, n, top: p === 1, low: false });
  t(said(0.44, 252) === "44th pct of 252" && said(0.21, 60) === "21st pct of 60" && said(0.12, 60) === "12th pct of 60" && said(0.02, 60) === "2nd pct of 60" && said(0.93, 60) === "93rd pct of 60" && said(1, 252) === "highest of 252" && said(0.999, 252) === "99th pct of 252" && N.placed({ p: 0.004, n: 252, top: false, low: true }) === "lowest of 252" && N.placed(null) === "", "the words of a percentile");

  const holed = closes.map((v, i) => (i === 90 ? null : v)), rv = N.realised(holed, 21);
  for (let i = 0; i < holed.length; i++) {
    const w = holed.slice(i - 21, i + 1);
    if (i < 21 || w.includes(null)) { t(rv[i] === null, "a window with a missing close has no volatility"); continue; }
    const lr = w.slice(1).map((v, j) => Math.log(v / w[j])), m = sum(lr) / 21;
    t(near(rv[i], Math.sqrt(sum(lr.map((x) => (x - m) ** 2)) / 20) * YEAR), "realised volatility is the sample deviation of 21 log returns, annualised on 252");
  }

  for (let k = 0; k < 80; k++) {
    const x = [], g = [];
    for (let i = 0, a = 50 + 20 * r(); i < 9; i++, a += 0.5 + 3 * r()) { x.push(a); g.push(Math.round(1e6 * normal(r))); }
    const v = x[0] + (x[8] - x[0]) * r(), i = x.findIndex((q) => q >= v), w = i ? (v - x[i - 1]) / (x[i] - x[i - 1]) : 0, want = i ? g[i - 1] * (1 - w) + g[i] * w : g[0];
    t(near(N.onCurve({ x, g }, v), want, 1e-7) && N.onCurve({ x, g }, x[0] - 1) === null && N.onCurve({ x, g }, x[8] + 1) === null, "the curve is read between its points and never past them");
  }
  t(N.onCurve(null, 5) === null && N.onCurve({ x: [1], g: [2] }, 1) === null, "no curve, no figure");

  const signs = (feed, strikes, at) => { const c = makeCard(); c.regime.bookGamma = strikes; const s = c.spot; c.panels.levels.zeroGamma.profile = at === null ? null : { x: [s * 0.9, s, s * 1.1], g: [at, at, at] }; return N.reads(c, feed); };
  for (const [feed, strikes, at, split, n] of [[334e6, 135e6, 251e6, false, 3], [null, -3.82e9, 3.14e9, true, 2], [22e6, -7e6, 13e6, true, 3], [-0.1e6, 1.2e6, 8.3e6, false, 3], [-9e6, -3e6, 9e6, true, 3], [null, null, 5e6, false, 1], [null, null, null, false, 0], [-5e6, -5e6, -6e6, false, 3], [5e6, null, -0.6e6, true, 2], [5e6, null, -0.4e6, false, 2]]) {
    const q = signs(feed, strikes, at);
    t(q.split === split && q.list.length === n, "reads of one book disagree when two of size have opposite signs: " + [feed, strikes, at].join());
  }

  const stood = (spot, flip, feed, strikes, own, at) => { const c = makeCard(); c.spot = spot; c.regime.bookGamma = strikes; c.panels.levels.zeroGamma = flip === null ? undefined : { px: flip, profile: null }; return N.stand(c, feed, F, own, at); };
  t(stood(141.22, 129.03, 334e6, 135e6) === "Dealers are long gamma; the flip is 8.6% below, at 129.03.", "the bar says where the book stands and how far its flip is");
  t(stood(141.22, 129.03, 334e6, 135e6, false, 141.05) === "Dealers are long gamma; the flip is 8.5% below, at 129.03.", "and measures it from the price printed beside it when the day has moved on");
  t(stood(100, 103.5, -9e6, -3e6) === "Dealers are short gamma; the flip is 3.5% above, at 103.50.", "a short book says where the book stands from below its flip");
  t(stood(100, 100.03, -9e6, null) === "Dealers are short gamma; the flip is at the price, 100.03.", "a flip at the price is not a distance of nothing");
  t(stood(100, null, 9e6, 3e6) === "Dealers are long gamma, with no flip on record." && stood(0, 103.5, 9e6, 3e6) === "Dealers are long gamma, with no flip on record.", "a book without a curve has no flip on record");
  t(stood(141.22, 129.03, 334e6, -135e6) === null && stood(141.22, 129.03, 334e6, -135e6, true) === "The reads of dealer gamma disagree; the flip is 8.6% below, at 129.03.", "a book whose reads disagree leaves the bar to the Neuron, and says so when the Neuron has nothing");
  t([[141.22, 129.03, null, null], [141.22, 129.03, 0, 0]].every((q) => stood(...q) === null && stood(...q, true) === null) && N.stand(null, 1, F) === "Dealers are long gamma, with no flip on record.", "the bar says nothing of a book it cannot place");
  const divided = makeCard(), calm = makeCard(), HEDGE = "Next session, time alone moves dealer hedges to buy $3.27B of SYA101.", BOOK = "Dealer gamma across the open-interest book is short; total dealer gamma changes sign at 129.03.";
  for (const c of [divided, calm]) { c.spot = 141.22; c.panels.levels.zeroGamma = { px: 129.03, profile: null }; c.regime.bookGamma = c === divided ? -135e6 : 135e6; }
  const barOf = (c, text, own, w = 200) => N.bar(c, 334e6, F, text, own, (x) => x.length <= w);
  t(barOf(calm, HEDGE, false) === "Dealers are long gamma; the flip is 8.6% below, at 129.03." && barOf(null, HEDGE, false) === HEDGE && barOf(calm, HEDGE, false, 20) === null, "the bar opens with the book, else with what the Neuron wrote, else with nothing");
  t(barOf(divided, HEDGE, false) === HEDGE, "a book whose reads disagree gives the bar to the Neuron");
  t([[BOOK, false], ["", false], [HEDGE, true]].every(([x, own]) => barOf(divided, x, own) === "The reads of dealer gamma disagree; the flip is 8.6% below, at 129.03."), "but never to a sentence that takes one side of them");
  const bareCard = makeCard(); delete bareCard.spot; bareCard.panels.levels.zeroGamma = { px: closes[251] * 0.95, profile: null };
  t(N.stand(bareCard, 334e6, F) === "Dealers are long gamma; the flip is 5.0% below, at " + F.px(closes[251] * 0.95) + ".", "a stored card carries no spot of its own, and the bar measures from its last close");

  const card = makeCard(), cells = N.strip(card, CARDX, HIST, F, null), by = new Map(cells.map((c) => [c.id, c]));
  t(cells.map((c) => c.id).join() === "day,iv,rv,np,gex,vol,pc,oi,score", "nine figures in one order");
  t(cells.every((c) => (c.rug && c.rug.filter((v) => v !== null).length >= 20) || (c.band && c.mid !== undefined)), "no figure stands without its own past");
  t(cells.every((c) => c.lo < c.hi && c.v >= c.lo && c.v <= c.hi), "the figure lies on its own scale");
  const ret = closes.slice(1).map((v, i) => v / closes[i] - 1), chg = ret[250], prev = 0.4 + 0.002 * 58, day = by.get("day");
  t(day.fig === F.pct(chg, 2, true) && near(day.jaws[1], prev / YEAR) && near(day.jaws[0], -prev / YEAR) && day.note === F.px(Math.abs(chg) / (prev / YEAR), 1) + " implied days", "the day is measured in days implied by the previous close");
  t(day.rug.length === 251 && day.rug.every((v, i) => near(v, ret[i])), "the day stands among the year\u2019s own returns");
  const iv = by.get("iv");
  t(iv.fig === "51.0%" && iv.band[0] === 0.36 && iv.band[1] === 0.46 && iv.mid === 0.41 && iv.note === "87th pct of 251" && iv.tone === "ice", "implied volatility stands in the box of its own year");
  const real = N.realised(closes, 21), full = DATES.map((_, i) => 0.3 + 0.0009 * i), rows = card.panels.volContext.ivRank.rows, kept = new Map(rows.map((q) => [q.date, q.vol]));
  const own = full.map((v, i) => kept.get(DATES[i]) ?? v), series = (tilt) => ({ ...CARDX, vrp: { status: "ok", series: { d: DATES.slice(0, 250), x: DATES.slice(0, 250).map((_, i) => (real[i] === null ? 0.01 : own[i] - real[i] + tilt)) } } });
  const yr = N.volYear(card, series(0)), lined = N.strip(card, series(0), HIST, F, null).find((c) => c.id === "iv");
  t(yr.length === 231 && yr.every((v, i) => near(v, own[i + 21], 1e-9)), "a year of implied volatility is the stored premium plus the realised it was taken from");
  t(lined.rug.length === 231 && !lined.band && lined.mid === undefined && lined.note === "87th pct of 251" && lined.lead === "Each line is one session of the past year, at 30 days.", "implied volatility stands among its own sessions and keeps the stored percentile");
  t(N.volYear(card, series(0.05)).length === 0 && N.strip(card, series(0.05), HIST, F, null).find((c) => c.id === "iv").band[0] === 0.36, "a year that does not agree with the card\u2019s own rows is not drawn");
  t(N.volYear(card, CARDX).length === 0 && N.volYear(makeCard({ panels: { ...card.panels, volContext: { status: "quiet" } } }), series(0)).length === 0, "nor is one that cannot be checked");
  t(by.get("rv").fig === F.pct(real[251], 1) && by.get("rv").note === N.placed(N.place(real, real[251])), "realised volatility is the last of its own windows");
  const g = HIST.gex.g.x.map((v, i) => v * 100 * closes[i] ** 2 / 100);
  t(near(by.get("gex").v, g[251]) && by.get("gex").rug.every((v, i) => near(v, g[i])) && by.get("gex").fig === F.money(g[251], true), "dealer gamma is dollars per 1% at each day\u2019s own close");
  t(by.get("np").fig === F.money(-9.5e6, true) && by.get("np").tone === "down" && by.get("np").rug.length === 252, "net premium is the card\u2019s own figure where the two agree to the unit");
  t(by.get("score").fig === MINUS + "32" && by.get("score").lo === -100 && by.get("score").hi === 100 && by.get("score").note === "agreement 91", "the score is on its own scale");
  t(by.get("oi").note === "highest of 252", "open interest at its highest says so");

  const gate = N.strip(makeCard({ score: null }), CARDX, HIST, F, null);
  t(gate.length === 9 && gate[8].id === "range" && !gate.some((c) => c.id === "score"), "a name with no score shows its year instead");
  const bare = N.strip(card, { status: "absent" }, { status: "absent" }, F, null), ivs = bare.find((c) => c.id === "iv");
  t(bare.every((c) => (c.rug && c.rug.filter((v) => v !== null).length >= 20) || c.band || (c.refs || []).length || c.from !== undefined) && ivs.rug.length === 60 && ivs.note === N.placed(N.place(ivs.rug, ivs.v)), "a card with no companion record still has no lone figure");
  const waiting = N.strip(card, { status: "pending", loading: true }, { status: "pending", loading: true }, F, null);
  t(waiting.filter((c) => c.wait && !c.fig).map((c) => c.id).join() === "np,gex,vol,pc,oi", "what is still loading keeps its place and prints nothing");
  const split = makeCard(); split.regime.bookGamma = -3e7;
  t(N.strip(split, CARDX, HIST, F, null).find((c) => c.id === "gex").note === "signs disagree", "a gamma whose reads disagree says so in the strip");

  const next = iso(Date.parse(LAST + "T00:00:00Z") + 3 * DAY), fields = ["px", "prev", "chg", "net", "iv30", "iv30p", "ivRank", "pcr", "cv", "pv"];
  const body = { status: "ok", session: next, fresh: { readAt: next + "T18:00:00.000Z" }, fields, rows: { SYA101: [101, 100, 0.01, 4.2e6, 0.47, 0.51, 37, 0.56, 300, 168] } }, row = N.today(body, "SYA101");
  t(row && row.session === next && row.vol === 468 && row.ivp === 0.51 && N.today(body, "SYB202") === null && N.today({ ...body, status: "pending" }, "SYA101") === null && N.today({ ...body, session: "today" }, "SYA101") === null, "the running session\u2019s row is read by its field names");
  const live = N.strip(card, CARDX, HIST, F, { ...row, going: true }), lv = new Map(live.map((c) => [c.id, c]));
  t(lv.get("day").fig === "+1.00%" && near(lv.get("day").jaws[1], 0.51 / YEAR) && near(lv.get("day").refs[0].v, chg), "a running session moves the light and leaves the last close as a mark");
  t(lv.get("np").note.endsWith("pct so far") && lv.get("vol").v === 468 && lv.get("oi").was === true && lv.get("day").was === false, "a figure that did not move is marked as the last session\u2019s");
  t(lv.get("oi").note.includes(" \u00b7 "), "and carries the day it is from");

  const keep = N.held(makeCard());
  t(keep.n === 252 && keep.c[251] === closes[251] && keep.t.every((v, i) => !i || v > keep.t[i - 1]) && keep.tf === "1d", "the card\u2019s own candles open the chart");
  const torn = makeCard(); torn.panels.context.candles[10][2] = 1; torn.panels.context.candles[11][4] = null; torn.panels.context.candles[12] = torn.panels.context.candles[13];
  t(N.held(torn).n === 249, "a candle that does not hold together is left out");
  t(N.held({ panels: {} }) === null, "no candles, no chart of its own");

  const TEXT = "SYA101 scored " + MINUS + "32 this session; the premium is balanced: calls lead by $4.2M. Insiders sold.";
  for (let w = 4; w < 140; w += 3) {
    const got = N.whole(TEXT, (x) => x.length <= w);
    t(got === null || (got.length <= w && got.endsWith(".") && !/[;:,]\.$/.test(got) && TEXT.toLowerCase().includes(got.slice(1, -1).toLowerCase())), "a sentence is shown whole or not at all");
  }
  t(N.whole(TEXT, () => true) === "The premium is balanced: calls lead by $4.2M." && N.whole(TEXT, () => false) === null, "and does not repeat the score that stands in the strip");
  t(N.sentences("It fell 0.4%. It rose. e.g. nothing").join("|") === "It fell 0.4%.|It rose. e.g. nothing", "a decimal point does not end a sentence");
  t(N.passed(["2026-12-17", "2026-12-18", "2026-12-21", "2026-12-21", "2026-12-22", ""], "2026-12-18", "2026-12-22") === 2 && N.passed([""], "2026-12-18", "2026-12-22") === 0, "sessions passed are the calendar\u2019s, each once");
  t(N.nearer("in 44 sessions", 1) === "in 43 sessions" && N.nearer("in 2 sessions", 1) === "in 1 session" && N.nearer("in 1 session", 1) === "today" && N.nearer("in 1 session", 2) === "" && N.nearer("in 44 sessions", 0) === "in 44 sessions" && N.nearer("", 1) === "", "a report is counted from the session that runs");
  const items = [["now", 1], ["drivers", 2], ["drivers", 3], ["drivers", 4], ["tensions", 5], ["watch", 6], ["watch", 7]], pick = (list, n) => N.choose(list, n).map((q) => q[1]).join();
  t(pick(items, 4) === "1,2,5,6" && pick(items, 6) === "1,2,3,5,6,7" && pick(items, 9) === "1,2,3,4,5,6,7", "four claims are one of each kind before a second of any, in the order they were written");
  t(pick(items.slice(0, 4), 4) === "1,2,3,4" && pick([["drivers", 2], ["watch", 6]], 4) === "2,6" && pick([], 4) === "", "a kind that is absent leaves its place to the next");
  const told = (...d) => ({ cites: d.map((display) => ({ display })) }), twice = [["drivers", told("$18.93", "pinned")], ["watch", told("$18.93")], ["watch", told("$18.93", "pinned")], ["watch", told("$20.00")], ["tensions", told("pinned")], ["tensions", told("pinned")]];
  t(N.once(twice).map((q) => twice.indexOf(q)).join() === "0,1,3,4,5", "two things to watch that rest on the same figure are one, and a claim without a figure is never taken for a repeat");
  t(N.runs([1, 2, 3, 5, 7, 8]) === "a\u2013c e g h" && N.runs([4]) === "d" && N.runs([26, 27, 28]) === "z\u2013ab" && N.runs([52, 53]) === "az ba" && N.runs([]) === "", "sources in a row are a range, and carry letters where claims carry numbers");
  return bad;
}

const LEG = (side, type, k, expiry = "2027-01-15", qty = 1) => ({ side, type, k, expiry, qty });
const intrinsic = (l, x) => (l.type === "S" ? x : Math.max(0, l.type === "C" ? x - l.k : l.k - x));
const FQ = { smileGate: () => ({ sound: true, state: "sound" }), sliceFromSummary: (e) => ({ F: e.forward, sd: e.sd }), riskNeutralQuantile: () => null, riskNeutralCdf: (sl, v) => phi(Math.log(v / sl.F) / sl.sd), lawAtSessions: (law, o) => ({ m: o.S * o.forwardOverSpot, sd: law.sd }), lawIntervalsProb: (law, [[, b]]) => phi(Math.log(b / law.m) / law.sd) };
function phi(z) { const n = 400, a = -9, w = (z - a) / n; if (z <= a) return 0; let s = 0; for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.exp(-((a + i * w) ** 2) / 2); return s * w / 3 / Math.sqrt(2 * Math.PI); }

function judgeSheets(S) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); }, r = rng(23);
  for (const [k, p] of [[1, 0.317310507863], [2, 0.0455002638964], [3, 0.00269979606326], [4, 6.33424836662e-5]]) t(Math.abs(S.beyond(k) - p) < 1e-6 * Math.max(p, 0.01), "the normal law\u2019s two tails past " + k);

  for (let k = 0; k < 60; k++) {
    const legs = Array.from({ length: 1 + Math.floor(4 * r()) }, () => LEG(r() < 0.5 ? 1 : -1, "SCP"[Math.floor(3 * r())], 80 + Math.round(40 * r()), "2027-01-15", 1 + Math.floor(2 * r()))), fill = Math.round(500 * normal(r)) / 100, st = { legs, price: { fill }, breakevens: [] }, x = 60 + 80 * r();
    t(near(S.payAt(st, x), 100 * (sum(legs.map((l) => l.side * l.qty * intrinsic(l, x))) - fill), 1e-7), "a payoff is a hundred times the legs\u2019 value less the fill");
    const line = S.expiryLine(st, 60, 140);
    t(line.every((p, i) => !i || p[0] > line[i - 1][0]) && line[0][0] === 60 && line[line.length - 1][0] === 140, "the expiry line runs from end to end");
    for (let i = 0; i < 40; i++) { const q = 60 + 2 * i; t(near(S.atOf(line, q), S.payAt(st, q), 1e-7), "and bends at the strikes alone"); }
    const runs = S.runs(line, 60, 140);
    t(near(runs[0].a, 60) && near(runs[runs.length - 1].b, 140) && runs.every((q, i) => !i || (near(q.a, runs[i - 1].b) && q.up !== runs[i - 1].up)), "stretches of profit and loss tile the range and alternate");
    for (let q = 60.37; q < 140; q += 0.93) { const v = S.payAt(st, q), own = runs.find((w) => q >= w.a && q <= w.b); t(Math.abs(v) < 1e-6 || own.up === (v > 0), "and each has the sign of its payoff"); }
  }
  t(S.payAt({ legs: [LEG(1, "C", 100)], price: null }, 120) === null, "no fill, no payoff");
  t(S.spans({ legs: [LEG(1, "C", 100), LEG(-1, "C", 105)] }) === false && S.spans({ legs: [LEG(1, "C", 100), LEG(-1, "C", 105, "2027-02-19")] }) === true && S.spans({ legs: [LEG(1, "S", null, null), LEG(-1, "C", 105)] }) === false, "a calendar has two expiries, a stock leg none");
  const grid = { spot: [110, 90, 100], days: [0, 5], vol: [-0.05, 0, 0.05], pnl: [[[1, 2], [3, 4], [5, 6]], [[7, 8], [9, 10], [11, 12]], [[13, 14], [15, null], [17, 18]]] };
  t(JSON.stringify(S.gridOf({ grid }, 0, 0)) === "[[90,9],[100,15],[110,3]]" && JSON.stringify(S.gridOf({ grid }, 1, 0)) === "[[90,10],[110,4]]" && JSON.stringify(S.gridOf({ grid }, 1, 0.05)) === "[[90,12],[100,18],[110,6]]" && S.gridOf({ grid }, 2, 0).length === 0 && S.gridOf({ grid }, 0, 0.1).length === 0, "a scenario is read by its day and its volatility, in price order, and a gap stays a gap");

  const rows = DATES.map((d, i) => [d, closes[i]]), all = S.movesOf(rows, []);
  t(all.length === 251 && all.every((q, i) => q.d === DATES[i + 1] && near(q.r, Math.log(closes[i + 1] / closes[i]))), "a year of days is 251 log moves");
  const five = S.movesOf(rows, [], 5);
  t(five.length === 247 && five.every((q, i) => near(q.r, Math.log(closes[i + 5] / closes[i]))), "a week is five sessions, end to end");
  const cut = S.movesOf(rows, [DATES[100]]);
  t(cut.length === 249 && !cut.some((q) => q.d === DATES[100] || q.d === DATES[101]), "a session whose history steps is in no move");
  const gone = S.movesOf(rows.filter((_, i) => i < 60 || i > 66), []);
  t(!gone.some((q) => q.d === DATES[67]), "a move across a hole in the history is not a day\u2019s move");

  for (let k = 0; k < 30; k++) {
    const xs = Array.from({ length: 40 }, () => normal(r)), dots = S.pile(xs, 0.25);
    t(new Set(dots.map((d) => d.col + ":" + d.lvl)).size === 40 && dots.every((d, i) => d.col === Math.round(xs[i] / 0.25)) && dots.every((d) => d.lvl === 0 || dots.some((q) => q.col === d.col && q.lvl === d.lvl - 1)), "every session has a dot of its own, stacked with no gap");
  }
  const near5 = S.reacted([["2026-02-25", "postmarket"], ["2026-05-20", "premarket"], ["2026-08-26", "unknown"]], DATES);
  t([...near5].sort().join() === [DATES.find((d) => d > "2026-02-25"), DATES.find((d) => d >= "2026-05-20")].sort().join(), "a report after the close moves the next session, one before the open its own, and one with no time neither");

  const flat = S.calm(Array(20).fill(3), 4), bumpy = Array.from({ length: 30 }, (_, i) => (i === 12 ? null : Math.sin(i))), smooth = S.calm(bumpy, 3);
  t(flat.every((v) => near(v, 3)), "smoothing leaves a level line alone");
  t(smooth[12] === null, "and never fills a gap");

  for (const [d, want] of [[{ cp: "C", a: 0.9, b: 0.05 }, 1], [{ cp: "P", a: 0.9, b: 0.05 }, -1], [{ cp: "C", a: 0.05, b: 0.9 }, -1], [{ cp: "P", a: 0.05, b: 0.9 }, 1], [{ cp: "C", a: 0.3, b: 0.15 }, 0], [{ cp: "C", a: 0.5, b: 0.4 }, 0], [{ cp: "C", a: null, b: 0.9 }, 0], [{ cp: "C", a: 0.52, b: null }, 1]]) t(S.leanOf(d) === want, "a lean needs half its premium sided and two thirds of that on one side");

  for (let k = 0; k < 40; k++) {
    const ids = [["side:ca", "side:cb", "side:pa", "side:pb"], ["e1", "e2", "e3"], ["k1", "k2"]], parts = Array.from({ length: 25 }, () => ({ v: 1 + Math.floor(50 * r()), nodes: ids.map((l) => l[Math.floor(l.length * r())]) })), total = sum(parts.map((p) => p.v));
    const columns = ids.map((l, index) => ({ index, nodes: l.map((id) => ({ id, v: sum(parts.filter((p) => p.nodes[index] === id).map((p) => p.v)) })).filter((n) => n.v > 0) }));
    const o = { H: 400, top: 20, gap: 8, xs: [0, 200, 400], bar: 10 }, w = S.river({ total, columns, parts }, o);
    columns.forEach((c, j) => t(near(sum(c.nodes.map((n) => w.pos.get(n.id).h)), total * w.k), "every column of the river carries the same premium"));
    const drawn = columns.every((c) => c.nodes.every((n) => { const p = w.pos.get(n.id); return p.y >= o.top - 1e-6 && p.y + p.h <= o.H + 1e-6 && near(p.h, n.v * w.k); }));
    t(drawn, "every node is inside the river at the height of its premium");
    for (const c of columns.slice(0, 2)) for (const n of c.nodes) { const out = w.bands.filter((b) => b.a === n.id); t(near(sum(out.map((b) => b.v)), n.v), "what enters a node leaves it"); const spans = out.map((b) => [b.ya, b.ya + b.h]).sort((a, b) => a[0] - b[0]); t(spans.every((q, i) => !i || q[0] >= spans[i - 1][1] - 1e-6) && near(spans[0][0], w.pos.get(n.id).y), "and leaves it side by side"); }
    const up = sum(parts.filter((p) => p.nodes[0] === "side:ca" || p.nodes[0] === "side:pb").map((p) => p.v));
    t(near(sum(w.bands.filter((b) => b.a.startsWith("side:") && b.up).map((b) => b.v)), up), "bought calls and sold puts are the bullish bands");
  }

  const pr = S.profileOf(makeCard()), zones = S.signs(pr.pts);
  t(pr.pts.length === 41 && near(pr.spot, closes[251]) && zones.length === 2 && zones[0].sign === -1 && zones[1].sign === 1 && near(zones[0].hi, closes[251] * 0.93, 1e-6) && near(zones[1].lo, zones[0].hi), "short gamma ends where the curve crosses zero");
  t(S.profileOf({ panels: { levels: { status: "ok", zeroGamma: { profile: { x: [1, 2], g: [1, 2] } } } } }) === null && S.profileOf(null) === null, "too few points are no curve");

  const eng = { spot: 100, pLaw: { sd: 0.05 } }, e = { smile: {}, forward: 101, sd: 0.08, sessions: 10 }, w = S.world(eng, e, FQ);
  t(near(w.qq(0.5), 101, 1e-5) && near(w.pq(0.5), 101, 1e-5) && Math.abs(w.sdQ - 101 * Math.sinh(0.08) / 100) < 1e-4 && Math.abs(w.sdP - 101 * Math.sinh(0.05) / 100) < 1e-4, "the two laws have the widths they were given");
  t(near(sum(w.cells(20, 400, 900).map((c) => c[1])) * 380 / 900, 1, 1e-6), "a density adds to one");
  const od = S.odds(w, [{ id: "call", label: "Call wall", px: 112 }, { id: "put", label: "Put wall", px: 100.1 }], (x) => x - 100);
  const call = od.find((q) => q.id === "call");
  t(near(call.q, 1 - phi(Math.log(112 / 101) / 0.08), 1e-9) && near(call.p, 1 - phi(Math.log(112 / 101) / 0.05), 1e-9) && near(call.gap, call.p - call.q) && call.pay === 12 && !od.some((q) => q.id === "put"), "the odds of ending past a level, on the side it lies, and none for a level at spot");
  const told = "Calls, ask side: $8.31M, 57% of the premium. Most: same day 51.5%; near the money 47%; sweep 9%.";
  t(S.shorter(told).join("|") === [told, "Calls, ask side: $8.31M, 57% of the premium. Most: same day 51.5%; near the money 47%.", "Calls, ask side: $8.31M, 57% of the premium. Most: same day 51.5%.", "Calls, ask side: $8.31M, 57% of the premium."].join("|") && S.shorter("One clause at 1.5%.").join("|") === "One clause at 1.5%.", "a sentence with no room loses its last clause and ends as a sentence");
  t(near(od.find((q) => q.id === "u1").q, 0.1587, 1e-3) && near(od.find((q) => q.id === "d1").q, 0.1587, 1e-3) && od.every((q, i) => !i || q.x < od[i - 1].x), "one deviation out holds a sixth, and prices run down the table");
  t(S.world(eng, e, { ...FQ, smileGate: () => ({ sound: false, state: "bound" }) }) === null && S.world(eng, null, FQ) === null, "a fit the site does not stand behind draws no world");
  return bad;
}

const SECTORS = ["Technology", "Energy", "Utilities"];
function makeScreen(seed, n) {
  const r = rng(seed), t = Array.from({ length: n }, (_, i) => "SYA" + String(100 + i)), units = { chg: ["fraction", 10000], iv30p: ["vol", 1000], mcap: ["usd", 1e-8], ed: ["sessions", 1], iv30: ["vol", 1000] };
  const cols = { chg: t.map(() => (r() < 0.03 ? null : Math.round(200 * normal(r)))), iv30p: t.map(() => (r() < 0.05 ? null : Math.round(250 + 200 * r()))), mcap: t.map(() => (r() < 0.04 ? null : Math.round(9000 * r() ** 3) + 1)), ed: t.map(() => Math.floor(60 * r())), iv30: t.map(() => Math.round(250 + 200 * r())) };
  return { status: "ok", sessionDate: LAST, n, t, sectors: SECTORS, sec: t.map((_, i) => (i % 17 === 0 ? null : r() < 0.6 ? 0 : r() < 0.7 ? 1 : 2)), units, cols };
}

function judgeWall(W, N) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); }, r = rng(31);
  for (const [seed, n] of [[1, 30], [2, 180], [3, 640]]) {
    const u = makeScreen(seed, n), roster = { sessionDate: LAST, depth: { SYX901: "index", SYX902: "fund", [u.t[0]]: "deep" } }, focus = { status: "ok", sessionDate: LAST, rows: { SYX902: { chg: 0.0123, iv30: 0.2 } } }, gs = W.groups(u, roster, focus);
    const names = gs.flatMap((g) => g.rows.map((q) => q.t));
    t(names.length === n + 2 && new Set(names).size === n + 2 && u.t.every((x) => names.includes(x)), "every name is on the wall once");
    t(gs[0].name === W.FUNDS && gs[0].rows.some((q) => q.t === "SYX901" && q.chg === null) && gs[0].rows.some((q) => q.t === "SYX902" && q.chg === 0.0123 && q.m === null), "a fund the screen lacks stands with the funds, its change stated or not");
    for (const g of gs) {
      t(g.rows.every((q, i) => !i || (q.cap === null ? -1 : q.cap) <= (g.rows[i - 1].cap === null ? -1 : g.rows[i - 1].cap)), "the largest first");
      const known = g.rows.filter((q) => q.chg !== null);
      t(g.up === null ? !known.length : near(g.up, known.filter((q) => q.chg > 0).length / known.length), "the share of a sector that rose");
      for (const q of g.rows) { const i = u.t.indexOf(q.t); if (i < 0) continue; const chg = u.cols.chg[i], iv = u.cols.iv30p[i]; t(chg === null || iv === null ? q.m === null : near(q.m, chg / 10000 / (iv / 1000 / YEAR)), "a move is measured in days implied by the previous close"); t(u.cols.mcap[i] === null ? q.cap === null : near(q.cap, u.cols.mcap[i] * 1e8), "values are read in the units the screen states"); }
    }
    t(gs.slice(1).every((g, i) => !i || g.cap <= gs[i].cap), "sectors run by value");
    let seen = 0;
    for (const w of [380, 780, 1000, 1200, 1416, 1890, 2516]) for (const hh of [500, 690, 820, 1000, 1360]) {
      const p = W.plan(w, hh, gs, null), parts = p.cols.flatMap((c) => c.parts);
      t(parts.length === gs.length && gs.every((g) => parts.filter((q) => q.g === g).length === 1), "every sector has its place at every size");
      t(p.across >= 1 && (w < 760 || p.across * 92 + (p.across - 1) * 14 <= w + 1 || p.across === Math.ceil(gs.length / 2)), "no column is narrower than a name and its change");
      if (w >= 760) for (const c of p.cols) { const tall = sum(c.parts.map((q) => 52 + q.rows * 24)) + 14 * (c.parts.length - 1); t(tall <= hh + 0.5 || c.parts.every((q) => q.rows === 3), "no column is taller than the window"); }
      for (const q of parts) { const s = W.shown(q.g, q); t(s.list.length + s.more === q.g.rows.length && s.list.length + (s.more ? 1 : 0) <= q.rows * q.sub, "what is not shown is counted"); }
      if (hh === 1360) { const now = sum(parts.map((q) => W.shown(q.g, q).list.length)); if (w > 760) { t(now >= seen, "a wider window never shows fewer names"); seen = now; } }
    }
    const open = W.plan(1416, 820, gs, gs[1]);
    t(open.cols.length === 1 && open.cols[0].parts[0].rows * open.cols[0].parts[0].sub >= gs[1].rows.length, "an opened sector shows every name it has");
  }
  t(W.groups({ status: "pending" }, null, null).length === 0 && W.groups(null, null, null).length === 0, "no screen, no wall");
  { const u = makeScreen(5, 40), depth = Object.fromEntries(["GLD", "IWM", "QQQ", "SIL", "SPY"].map((k) => [k, "fund"])), day = { session: LAST, fields: ["chg"], rows: Object.fromEntries(Object.keys(depth).map((k) => [k, [0.001]])) }, funds = W.groups(u, { sessionDate: LAST, depth }, null, day)[0]; t(funds.name === W.FUNDS && funds.rows.slice(0, 3).map((q) => q.t).join() === "SPY,QQQ,IWM" && funds.rows.slice(-2).map((q) => q.t).join() === "GLD,SIL", "the index funds stand first among the funds"); }
  { const u = makeScreen(5, 40), depth = Object.fromEntries(["GLD", "IWM", "QQQ", "SIL", "SPY"].map((k) => [k, "fund"])), strips = { session: LAST, fields: ["px", "chg"], rows: { QQQ: [100, -0.0125], SIL: [20, 0.004] } }, funds = (x) => W.groups(u, { sessionDate: LAST, depth }, { status: "ok", sessionDate: LAST, rows: { GLD: { chg: 0.01 } } }, x)[0].rows.filter((q) => depth[q.t]).map((q) => q.t + ":" + q.chg).join();
    t(funds(strips) === "QQQ:-0.0125,GLD:0.01,SIL:0.004,SPY:null,IWM:null", "a fund takes its day from the live row of the same session, and those with no day stand last");
    t(funds({ ...strips, session: "2099-01-04" }) === "GLD:0.01,SPY:null,QQQ:null,IWM:null,SIL:null" && funds(null) === "GLD:0.01,SPY:null,QQQ:null,IWM:null,SIL:null", "but never from another session\u2019s"); }
  { const u = makeScreen(9, 60), i = 23, s = W.seatOf(u, u.t[i]); t(s && s.lite && s.ticker === u.t[i] && s.rank === 24 && s.sessionDate === LAST && s.sector === (SECTORS[u.sec[i]] || null) && Object.keys(u.cols).every((k) => (u.cols[k][i] === null ? s.u[k] === null : near(s.u[k], u.cols[k][i] / u.units[k][1]))) && W.seatOf(u, "SYX999") === null && W.seatOf({ status: "pending" }, "SYA100") === null, "a card on its way is read from the screen\u2019s own row"); }
  t(W.lit(0) < W.lit(0.7) && W.lit(0.7) < W.lit(1.5) && W.lit(4) === W.lit(1.5) && W.lit(-1) === W.lit(1) && W.lit(null) > 0.5 && W.lit(0) >= 0.55, "brightness is the size of the move, and the quietest name can still be read");

  const u = makeScreen(7, 300), C = W.columns(u), M = { F, place: N.place, placed: N.placed, quant: N.quant }, card = { ticker: "SYA101", lite: true, u: { chg: 0.0138, iv30: 0.3, iv30p: 0.32, ed: 40, vrp: 0.03 } }, cells = W.cells(card, C, M);
  t(cells.map((c) => c.id).join() === "day,iv", "a measure the screen does not hold is not shown");
  t(cells[0].fig === "+1.38%" && cells[0].note === F.px(0.0138 / (0.32 / YEAR), 1) + " implied days" && cells[1].note === N.placed(N.place(C.iv30, 0.3)) && cells[1].rug === C.iv30, "each percentile is counted on the names that are drawn");
  t(cells.every((c) => c.v >= c.lo && c.v <= c.hi), "the name lies on the screen\u2019s own scale");
  const deck = W.deck(card, C, M);
  t(deck.length === 2 && deck[1].rows.length === 1 && deck[1].rows[0].fig === "40 sessions" && deck[1].rows[0].said === N.placed(N.place(C.ed, 40)), "a card holds only the rows it can fill");
  t(deck[0].rows.map((r) => r.fig).join() === [5, 21].map((n) => "\u00b1" + F.pct(0.3 * Math.sqrt(n / 252), 1)).join(), "the priced move is one deviation of the stored volatility, as everywhere on the site");
  return bad;
}

const load = (file, key, patch = []) => bootModules([file], { [file]: patch }, { noDocument: true })[key];
const N0 = load(NAME, "__NameTest"), S0 = load(SHEETS, "__SheetsTest"), W0 = load(WALL, "__WallTest");
const JUDGE = { [NAME]: (p) => judgeName(load(NAME, "__NameTest", p)), [SHEETS]: (p) => judgeSheets(load(SHEETS, "__SheetsTest", p)), [WALL]: (p) => judgeWall(load(WALL, "__WallTest", p), N0) };
assert.ok(N0 && S0 && W0);
for (const [file, judge] of Object.entries(JUDGE)) assert.deepEqual(judge([]), [], file);

const WRONG = [
  [NAME, /at or below/, ["if (q <= v + eps) at++;", "if (q < v - eps) at++;"]],
  [NAME, /words of a percentile/, ['["th", "st", "nd", "rd"][n % 10] || "th")', '["th", "st", "nd", "rd"][n % 10] || "th").replace("12nd", "12nd")', "swap"]],
  [NAME, /annualised on 252/, ["/ (n - 1)) * YEAR;", "/ n) * YEAR;"]],
  [NAME, /missing close/, ["if (w.includes(null)) return null;", "if (w.every((q) => q === null)) return null;"]],
  [NAME, /never past them/, ["pts.length < 2 || x < pts[0][0] || x > pts[pts.length - 1][0]", "pts.length < 2"]],
  [NAME, /opposite signs/, [">= 0.1 * top", ">= 0"]],
  [NAME, /where the book stands/, ['"Dealers are " + (g > 0 ? "long"', '"Dealers are " + (g < 0 ? "long"']],
  [NAME, /where the book stands/, ['(d < 0 ? " below, at " : " above, at ")', '(d > 0 ? " below, at " : " above, at ")']],
  [NAME, /no flip on record/, ['d === null ? ", with no flip on record."', 'd === null ? "."']],
  [NAME, /takes one side of them/, ["own || !told || /gamma/i.test(told)", "own || !told"]],
  [NAME, /reads disagree/, ["if (!g || (r.split && !own)) return null;", "if (!g) return null;"]],
  [NAME, /carries no spot of its own/, ["num(card && card.spot) ?? num(last(bars(card).px)), r = reads", "num(card && card.spot), r = reads"]],
  [NAME, /from the price printed beside it/, ["spot = num(at) ?? num(card && card.spot)", "spot = num(card && card.spot)"]],
  [WALL, /from another session/, ["strips && strips.session === u.sessionDate && ", "strips && "]],
  [WALL, /those with no day stand last/, ["(name === FUNDS ? (a.chg === null) - (b.chg === null) : 0) || ", ""]],
  [NAME, /implied by the previous close/, ["ivs.find((r) => r.date < card.sessionDate)", "ivs.find((r) => r.date <= card.sessionDate)"]],
  [NAME, /each day\u2019s own close/, ["v * at.get(on[i]) ** 2 / 100", "v * px[px.length - 1] ** 2 / 100"]],
  [NAME, /lone figure/, ["near.length >= LEAST ?", "near.length >= 999 ?"]],
  [NAME, /no score shows its year/, ['(k === "score" && score === null ? "range" : k)), out = [];', '(k === "score" && score === null ? "corr" : k)), out = [], spareNone = CELLS.spare.length = 0;']],
  [NAME, /keeps its place/, ["else if (wait && id !== \"score\")", "else if (false)"]],
  [NAME, /says so in the strip/, ['...(reads(card, v).split ? { note: "signs disagree" } : {}), ', ""]],
  [NAME, /marked as the last session/, ["was: T && !c.live,", "was: false,"]],
  [NAME, /does not hold together/, ["hi < Math.max(o, c) || lo > Math.min(o, c) || ", ""]],
  [NAME, /premium plus the realised/, ["by.set(d, x + r);", "by.set(d, x);"]],
  [NAME, /own sessions/, ["dense ? { rug: ivs1y } : ", ""]],
  [NAME, /does not agree/, ["quant(off, 0.9) > 0.01", "quant(off, 0.9) > 1"]],
  [NAME, /cannot be checked/, ["off.length < LEAST || ", ""]],
  [NAME, /each once/, ["d > from && d <= to", "d >= from && d <= to"]],
  [NAME, /session that runs/, ['n - by === 0 ? "today" : ""', 'n - by === 0 ? "" : ""']],
  [NAME, /are one/, ["if (figs && seen.has(key)) return false;", ""]],
  [NAME, /are one/, ['key = kind + ":" + figs', "key = figs"]],
  [NAME, /never taken for a repeat/, ["if (figs && seen.has(key))", "if (seen.has(key))"]],
  [NAME, /one of each kind/, ["for (let k = 0; out.length < most && kinds.some((q) => q.length > k); k++) for (const q of kinds) if (q.length > k && out.length < most) out.push(q[k]);", "for (let i = 0; i < Math.min(most, items.length); i++) out.push(i);"]],
  [NAME, /order they were written/, ["out.sort((a, b) => a - b)", "out"]],
  [NAME, /repeat the score/, ["for (const x of (rest ? stems(rest) : []).concat(stems(t)))", "for (const x of stems(t))"]],
  [NAME, /range/, ["j - i > 1 ?", "j - i > 9 ?"]],
  [NAME, /own closes, in order/, ["(hi + pad - v) / (hi - lo + 2 * pad)", "(v - lo + pad) / (hi - lo + 2 * pad)"]],
  [NAME, /own closes, in order/, ["return b.c.slice(at).map(", "return b.c.slice(0, n).map("]],
  [SHEETS, /hundred times/, ["Math.max(0, x - l.k)", "Math.max(0, l.k - x)"]],
  [SHEETS, /sign of its payoff|tile the range/, ["if (ya * yb < 0) cuts.push(a + (b - a) * ya / (ya - yb));", "if (ya * yb < 0) cuts.push(b);"]],
  [SHEETS, /two tails/, ["return 2 * a * w / 3", "return a * w / 3"]],
  [SHEETS, /hole in the history/, ["gap >= 1 && gap <= 4", "gap >= 1"]],
  [SHEETS, /history steps/, ["!cut.has(p.d) && !cut.has(q.d) && ", ""]],
  [SHEETS, /five sessions/, ["Math.log(list[i].c / list[i - n].c)", "Math.log(list[i].c / list[i - 1].c)"]],
  [SHEETS, /after the close/, ["dates.find((d) => d > e[0])", "dates.find((d) => d >= e[0])"]],
  [SHEETS, /stacked with no gap/, ["tall.set(col, lvl + 1)", "tall.set(col, lvl)"]],
  [SHEETS, /bullish bands/, ['new Set(["side:ca", "side:pb"])', 'new Set(["side:ca", "side:pa"])']],
  [SHEETS, /side by side/, ["ya.set(f, y); y += f.v * k;", "ya.set(f, y);"]],
  [SHEETS, /half its premium/, ["a + (b || 0) < 0.5", "a + (b || 0) < 0.05"]],
  [SHEETS, /half its premium/, ['side * (d.cp === "P" ? -1 : 1)', "side"]],
  [SHEETS, /crosses zero/, ["xa - a * (xb - xa) / (b - a)", "xb"]],
  [SHEETS, /ending past a level/, ["const above = x > S, Q = above ? 1 - w.q(x) : w.q(x)", "const above = x > S, Q = w.q(x)"]],
  [SHEETS, /does not stand behind/, ['if (!(gate.sound || gate.state === "flat") || !(S > 0)) return null;', "if (!(S > 0)) return null;"]],
  [SHEETS, /gap stays a gap/, ["num(p[0]) !== null && p[1] !== null", "num(p[0]) !== null"]],
  [SHEETS, /never fills a gap/, ["x === null ? null : (a[", "(a["]],
  [SHEETS, /loses its last clause/, ['parts.slice(0, n).join("") + "."', 'parts.slice(0, n + 1).join("")']],
  [WALL, /the screen\u2019s own row/, ["[k, num(xs[i])]", "[k, num(xs[i + 1])]"]],
  [WALL, /units the screen states/, ["v / scale", "v * scale"]],
  [WALL, /priced move is one deviation/, ["v * Math.sqrt(5 / 252)", "v * (5 / 252)"]],
  [WALL, /implied by the previous close/, ["chg / (iv / YEAR)", "chg / iv"]],
  [WALL, /on the wall once/, ["if (!seen.has(t) && ", "if ("]],
  [WALL, /index funds stand first/, ["first(a) - first(b) || ", ""]],
  [WALL, /largest first/, ["(b.cap === null ? -1 : b.cap) - (a.cap === null ? -1 : a.cap)", "(a.cap === null ? -1 : a.cap) - (b.cap === null ? -1 : b.cap)"]],
  [WALL, /taller than the window/, ["q.h + GAP + tall(g) <= H", "q.h <= H"]],
  [WALL, /not shown is counted/, ["g.rows.slice(0, cap - 1)", "g.rows.slice(0, cap)"]],
  [WALL, /share of a sector/, ["moved.filter((r) => r.chg > 0).length / moved.length", "moved.filter((r) => r.chg > 0).length / list.length"]],
  [WALL, /quietest name/, ["0.56 + 0.44 *", "0.1 + 0.9 *"]],
  [WALL, /counted on the names/, ["r = place(xs, v), one =", "r = place(xs.slice(0, 40), v), one ="]],
  [WALL, /can fill/, ["if (v === null || known(xs).length < 20) return null;\n      const signed", "const signed"]],
];
WRONG[1] = [NAME, /words of a percentile/, ["n % 100 > 10 && n % 100 < 14 ? ", "false ? "]];
let caught = 0;
for (const [file, want, patch] of WRONG) {
  let found;
  try { found = JUDGE[file]([patch]); } catch (e) { if (/anchor/.test(e.message)) throw e; found = ["threw: " + e.message]; }
  assert.ok(found.some((m) => want.test(m)), `planted ${file} ${patch[0].slice(0, 60)} must fail ${want}: ${JSON.stringify(plain(found)).slice(0, 300)}`);
  caught++;
}
console.log(`\u2713 flows-lux-name: ${checks} assertions over the strip, the sheets and the wall, ${caught} planted wrong builds caught`);
