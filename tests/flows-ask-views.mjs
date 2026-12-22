import assert from "node:assert/strict";
import * as NAMES from "../shared/flows-ask-names.js";
import * as MARKET from "../shared/flows-ask-market.js";
import * as DAYS from "../shared/flows-ask-day.js";
import * as KIT from "../shared/flows-ask-kit.js";
import * as TOOLS from "../shared/flows-ask-tools.js";
import { addressOf, codeOf } from "../shared/flows-codes.js";
import { guardAnswer } from "../shared/flows-ask.js";
import { mulberry32 } from "../shared/flows-stats.js";
import * as W from "./lib/ask-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const { A, B, DAY, TODAY, BUILT, NOW } = W;
const near = (a, b, tol) => a !== null && a !== undefined && b !== null && Math.abs(a - b) <= tol;

const SCALE = { "": 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 };
const printed = (text, at = 0) => {
  const m = [...String(text).matchAll(/([+\u2212]?)\$?(\d[\d,]*)(?:\.(\d+))?([KMBT]?)(%?)/g)][at];
  if (!m) return null;
  const unit = SCALE[m[4]] * (m[5] ? 0.01 : 1), dp = m[3] ? m[3].length : 0;
  return { v: (m[1] === "\u2212" ? -1 : 1) * Number(m[2].replace(/,/g, "") + "." + (m[3] || "0")) * unit, step: 10 ** -dp * unit };
};
const says = (text, value, at = 0) => { const p = printed(text, at); return p !== null && Math.abs(Math.abs(p.v) - Math.abs(value)) <= p.step * 0.5000001 + Math.abs(value) * 1e-12; };

const bench = () => {
  const fails = [], check = (c, m) => { if (!c) fails.push(m); }, same = (a, b, m) => { try { assert.deepEqual(a, b); } catch { fails.push(m + " (got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b) + ")"); } };
  return { fails, check, same, step: (name, f) => { try { f(); } catch (e) { fails.push(name + " threw: " + e.message); } } };
};
const fig = (v, label) => (v.figures.find((f) => f.label === label) || {}).value;
const U = W.universe(), CARD = W.card(), CARDX = W.cardX(), LIVE = W.strips(U), cell = (k, t = A) => W.cellsOf(U, k)[U.t.indexOf(t)];

function namesBattery(M) {
  const { fails, check, same, step } = bench(), closes = CARD.panels.context.candles.map((x) => x[4]), S = CARD.engine.spot;

  step("name", () => {
    const { view: v, facts } = M.nameLook(CARD, { ticker: A, price: 230 }, { universe: U, strips: null, cardX: CARDX }), chg = closes[closes.length - 1] / closes[closes.length - 2] - 1;
    same([v.kind, v.t, v.live, v.session, v.at, v.asked], ["name", A, false, DAY, BUILT, 230], "a name from its stored card says when it was read");
    check(near(v.px, S, 1e-9) && near(v.chg, chg, 1e-7), "its price and its move are the last two closes");
    same(v.closes, closes.slice(-126), "its line is the last 126 closes");
    check(v.gaps.length === 125 && v.gaps.every((g, i) => g === (Date.parse(CARD.panels.context.candles[74 + i + 1][0]) - Date.parse(CARD.panels.context.candles[74 + i][0])) / 864e5), "and it knows how many days lie between them");
    same(v.levels, { call: 225, put: 200, pain: 212.5, flip: CARD.zeroGamma }, "its walls, its flip and max pain are the card's");
    check(near(v.band.lo, S * 0.914, 1e-3) && near(v.band.hi, S * 1.0941, 1e-3) && v.band.n === 10, "the priced range is the card's");
    same([fig(v, "30-day implied"), v.figures[0].rail, fig(v, "Implied, 10 sessions"), fig(v, "Dealer gamma per 1%"), fig(v, "Next report, not confirmed"), v.figures[4].note], [0.4512, 81, 0.0899, 18.4e6, "Dec 16", "7 sessions"], "its five figures");
    same([v.figures[0].note, v.base], ["above 81% of its year", null], "the share of its year stands beside the figure it was counted for");
    check(near(fig(v, "Move, in typical days"), Math.log(1 + chg) / cell("sig"), 1e-9), "the move in typical days is the log move over the typical day");
    check(facts.length === 5 && says(facts[0].say.replace(A, ""), S) && facts[4].say.includes("2026-12-16") && facts[4].say.includes("not confirmed"), "the model is told the same figures");
    const live = M.nameLook(CARD, { ticker: A }, { universe: U, strips: LIVE, cardX: CARDX }).view;
    same([live.px, live.chg, live.live, live.session, live.at, live.base], [220.5, -11 / 400, true, TODAY, new Date(NOW).toISOString(), DAY], "a live price of a later session takes its place, with its own time, and the close the rest was read at");
    same([live.figures[0].value, live.figures[0].rail, live.figures[0].note], [0.3, 81, "45.1% at " + KIT.shortDay(DAY) + ", above 81% of its year"], "A LIVE VOLATILITY is not given the close's share of its year: the close's own figure stands beside that share");
    const told = M.nameLook(CARD, { ticker: A }, { universe: U, strips: LIVE, cardX: CARDX }).facts.filter((f) => f.id.includes("/iv")).map((f) => f.say.replaceAll(A, "X"));
    check(told.length === 2 && told[0].includes("45.1% at the close of " + DAY + ", above 81%") && told[1].includes("read 30.0% at ") && told[1].includes(" on " + TODAY + ", 15.1 points under that close"), "and the model is told both, each with its time (" + told.join(" | ") + ")");
    const evening = M.nameLook({ ...CARD, sessionDate: TODAY }, { ticker: A }, { universe: U, strips: LIVE, cardX: CARDX }).view;
    same([evening.figures[0].value, evening.figures[0].note, evening.base], [0.4512, "above 81% of its year", null], "once that session's own close is stored, the close's reading stands");
    const thin = M.nameLook(null, { ticker: B }, { universe: U, strips: LIVE }).view;
    same([thin.figures[0].value, thin.figures[0].note.startsWith(KIT.pct(cell("iv30", B)) + " at " + KIT.shortDay(DAY)), thin.base], [0.3, true, DAY], "a name with no card says the same");
    same(M.nameLook(CARD, { ticker: A }, { universe: U, strips: { ...LIVE, session: "2026-12-04" }, cardX: CARDX }).view.live, false, "a live price of an earlier session does not");
    const row = M.nameLook(null, { ticker: B }, { universe: U, strips: null });
    check(row.view.closes.length === 0 && near(row.view.px, cell("px", B), 1e-9) && row.view.note !== null, "a name with no card is read from the night's row, and says no line is drawn");
    const none = M.nameLook(null, { ticker: "SYZ999" }, { universe: U, strips: null });
    check(none.view === undefined && none.facts.length === 0 && none.silence.includes("SYZ999"), "a name with neither is said to have neither");
  });

  step("vol", () => {
    const { view: v, facts } = M.volLook(CARD, { ticker: A }, { cardX: CARDX });
    same([v.iv, v.rv, v.model], [0.4512, 0.3345, 0.392], "implied, realised and the site's model are the stored figures");
    check(near(fig(v, "Implied less realised"), 0.4512 - 0.3345, 1e-12), "the gap is their difference");
    same(v.tenors.map((x) => [x.d, x.iv, x.lo, x.q1, x.md, x.q3, x.hi, x.p]), CARDX.cone.tenors.map((x) => [x.days, x.iv, x.min, x.q1, x.median, x.q3, x.max, Math.round(x.pct * 100)]), "each expiry stands against its own year");
    check(/\brich\b/.test(v.line) && facts[0].say.includes("high for its own range"), "above three quarters of its year it is called rich");
    same(M.volLook({ ...CARD, x: { vol: { ...CARD.x.vol, iv30Pct: 0.2 } } }, { ticker: A }, {}).view.line.includes("cheap"), true, "under a quarter, cheap");
    same(M.volLook({ ...CARD, panels: { ...CARD.panels, pricedMove: { ...CARD.panels.pricedMove, rvForwardGrade: 0 } } }, { ticker: A }, {}).view.model, null, "a model reading of no grade is not shown");
    check(says(facts[1].say.replace(A, "").replace(/\d+ sessions/, ""), 0.3345) && facts[1].say.includes("11.7 points over"), "the sentence says how far apart, in points (" + facts[1].say + ")");
    same([v.now, v.live, v.session], [null, false, DAY], "read at the close, with no live reading it says so");
    const { view: l, facts: heard } = M.volLook(CARD, { ticker: A }, { cardX: CARDX, strips: LIVE });
    same([l.now, l.live, l.session, l.iv], [{ v: 0.3, at: new Date(NOW).toISOString() }, false, DAY, 0.4512], "a live reading is carried beside the close, not in its place");
    same([l.figures[0].value, l.figures[0].note, l.figures[1].label.startsWith("30-day implied, ") && l.figures[1].label.endsWith(" TRT"), l.figures[1].value, l.figures[1].note], [0.4512, "above 81% of its year", true, 0.3, "\u221215.1 points since"], "with its own time and how far it has come since");
    check(heard.length === facts.length + 1 && heard[1].id.endsWith("/now") && heard[1].at === l.now.at, "and one more fact, stamped with the time it was read");
    same(M.volLook(CARD, { ticker: A }, { cardX: CARDX, strips: { ...LIVE, session: DAY } }).view.now, null, "a live reading of the close's own session adds nothing");
  });

  step("smile", () => {
    const e = CARD.engine.expiries[2], { view: v } = M.smileLook(CARD, { ticker: A });
    same([v.exp, v.F], [e.expiry, Math.round(e.forward.F * 1e4) / 1e4], "the smile nearest thirty days is drawn");
    check(v.curve.length === 41 && v.curve.every(([K, s]) => near(s, W.volAt(e, K), 6e-5)), "every point of the curve is the stored fit's own formula");
    check(near(v.curve[0][0], e.forward.F * Math.exp(e.smile.kq[0]), 1e-3) && near(v.curve[40][0], e.forward.F * Math.exp(e.smile.kq[1]), 1e-3), "and it never leaves the quoted strikes");
    const delta = (K) => { const w = W.sviVar(e.smile.params, Math.log(K / e.forward.F)), s = Math.sqrt(w); return W.Phi(Math.log(e.forward.F / K) / s + s / 2); };
    check(near(delta(v.call25), 0.25, 2e-5) && near(delta(v.put25), 0.75, 2e-5), "the two wing marks stand at a delta of a quarter");
    check(near(fig(v, "25\u0394 put less call"), W.volAt(e, v.put25) - W.volAt(e, v.call25), 1e-5), "and the skew is the gap between them");
    same(v.quotes.length, 6, "the card's own quotes lie beside the curve, one with none left out");
    same([M.smileLook(CARD, { ticker: A, when: { from: "2026-12-14", to: "2026-12-18", aim: "2026-12-18" } }).view.exp, M.smileLook(CARD, { ticker: A, when: { from: "2027-06-01", to: "2027-06-30", aim: "2027-06-18" } }).view.exp], ["2026-12-18", "2027-06-18"], "an asked date picks its expiry");
    const kinked = W.card();
    kinked.engine.expiries[2].smile.params.sigma = 1e-4;
    kinked.engine.expiries[2].smile.dk = 0.2;
    check(M.smileLook(kinked, { ticker: A }).view.exp !== e.expiry, "a fit the gate withholds is never drawn");
    same(M.smileLook({ ...CARD, engine: null }, { ticker: A }).facts, [], "with no engine there is no smile and it says so");
  });

  step("gamma", () => {
    const { view: v, facts } = M.gammaLook(CARD, { ticker: A }, { strips: null }), g = CARD.panels.surface.oi.gamma, want = new Map();
    CARD.panels.surface.strikes.forEach((K, i) => { let sum = 0, any = false; for (const x of g[i]) if (x !== null) { sum += x; any = true; } want.set(K, any ? sum : null); });
    same(v.rows.map((r) => r[1]), [...want].sort((a, b) => a[0] - b[0]).map((x) => x[1]), "each strike's gamma is the sum over the expiries that were read");
    same(v.rows.map((r) => r[2]), CARD.panels.surface.strikes.map((_, i) => g[i][0]), "and the first expiry's share stands apart");
    let peak = null;
    for (const [K, x] of want) if (x !== null && (peak === null || Math.abs(x) > Math.abs(peak[1]))) peak = [K, x];
    check(fig(v, "Largest strike") === String(peak[0]) && says(v.figures.find((f) => f.label === "Largest strike").note, peak[1]), "the largest strike is the largest in size");
    same(fig(v, "At the price, per 1%"), 18.4e6, "the book at the price is the card's");
    check(facts[0].say.includes("on the feed\u2019s convention") || facts[0].say.toLowerCase().startsWith("on the feed's convention"), "the convention is said with it");
    same(v.note, "On the feed's convention: dealers long calls, short puts.", "and printed under it");
    const short = W.card();
    short.panels.levels.zeroGamma.atSpot = -5e6;
    check(/short gamma/.test(M.gammaLook(short, { ticker: A }, {}).view.line), "a book below zero is short");
    same(M.gammaLook(W.card(A, { grid: false }), { ticker: A }, {}).view, undefined, "with no grid nothing is drawn");
  });

  step("odds", () => {
    const S0 = CARD.engine.spot, e = CARD.engine.expiries[2], ask = (o, d = {}) => M.oddsLook(CARD, { ticker: A, ...o }, d).view;
    for (const [K, dir] of [[230, "above"], [190, "below"], [214.36, "above"], [150, "above"], [300, "above"]]) {
      const v = ask({ price: K, dir }), p = W.aboveAt(e, K), want = dir === "below" ? 1 - p : p, s = W.lawVol * Math.sqrt(e.sessions / 252), above = W.Phi(Math.log(e.forward.F / K) / s - s / 2);
      check(v.exp === e.expiry && near(v.p, want, 4e-5), "the market's chance " + dir + " " + K + " is the slope of the call price (" + v.p + ", " + want.toFixed(6) + ")");
      check(near(v.m, dir === "below" ? 1 - above : above, 0.012), "and the model's is its own law's (" + v.m + ", " + (dir === "below" ? 1 - above : above).toFixed(4) + ")");
    }
    const v = ask({ price: 230, dir: "above" }), q = (u) => W.bisect((K) => 1 - W.aboveAt(e, K) - u, 60, 700);
    check(v.band.every((x, i) => near(x, q([0.05, 0.25, 0.5, 0.75, 0.95][i]), 0.02)), "the middle half and the nine tenths are quantiles of the same curve (" + v.band.join(" ") + ")");
    check(v.by.length === 5 && v.by.every((x, i) => near(x.p, W.aboveAt(CARD.engine.expiries[i], 230), 6e-5)), "every other expiry answers the same question");
    check(v.curve.length === 61 && v.curve.every(([K, p]) => near(p, W.aboveAt(e, K), 9e-5)) && v.curve.every((x, i) => i === 0 || x[1] <= v.curve[i - 1][1] + 1e-9), "the drawn curve is that chance at every price, and never rises");
    same([v.beyond, ask({ price: 1000 }).beyond, ask({ price: 1000 }).note], [false, true, "Beyond the quoted strikes, the curve is extended."], "a price past the quotes is marked");
    const down = ask({ move: -0.1, dir: "below" });
    check(near(down.k, S0 * 0.9, 1e-3) && near(down.p, 1 - W.aboveAt(e, S0 * 0.9), 4e-5), "a fall of ten per cent is read from the price");
    check(near(ask({ move: -0.1, dir: "below" }, { strips: LIVE }).k, 220.5 * 0.9, 1e-3), "from the live price when there is one");
    same(ask({ price: 230, when: { from: "2026-12-14", to: "2026-12-18", aim: "2026-12-18" } }).exp, "2026-12-18", "an asked date picks its expiry");
    const far = M.oddsLook(CARD, { ticker: A, price: 230, when: { from: "2028-01-01", to: "2028-01-31", aim: "2028-01-21" } });
    check(far.view.exp === "2027-06-18" && far.view.note !== null && far.facts[0].say.includes("no expiry inside the asked dates"), "a date past the last expiry reads the nearest, and says so");
    check(far.facts.every((f) => !/\bwill\b/.test(f.say)) && far.facts[0].say.startsWith("The market-implied probability"), "it is called market-implied, never a forecast");
    const bare = ask({});
    same([bare.asked, bare.title.includes("where it finishes")], [false, true], "with no price asked it shows where the finish is priced");
  });

  step("compare", () => {
    const second = W.card(B, { S: 88.2, seed: 23 }), cards = new Map([[A, CARD], [B, second]]), rel = () => W.relations(), out = M.compareLook(cards, { tickers: [A, B] }, { universe: U, strips: null, relations: rel }), v = out.view;
    same([v.names, v.r, v.days], [[A, B], 0.71, 63], "two names side by side, with how they move together");
    for (const key of ["im5", "sig", "tilt", "gexAdv", "si", "mcap"]) {
      const r = v.rows.find((x) => x.key === key), all = W.cellsOf(U, key).filter((x) => x !== null).sort((x, y) => x - y);
      if (!r) { check([A, B].every((t) => cell(key, t) === null), key + " is left out only when neither carries it"); continue; }
      r.v.forEach((x, i) => {
        const want = cell(key, [A, B][i]);
        check(want === null ? x === null : near(x, want, 1e-8), key + " is the night's own figure");
        const below = all.filter((y) => y < want).length, level = all.filter((y) => y === want).length;
        check(want === null ? r.p[i] === null : r.p[i] === Math.round((100 * (below + level / 2)) / all.length), key + " is placed among every name");
      });
    }
    check(v.series.every((s) => s.length === 63 && s[0] === 0) && near(v.series[1][62], second.engine.spot / second.panels.context.candles[200 - 63][4] - 1, 1e-5), "both lines start level and count from there");
    check(out.facts.some((f) => f.say.includes("rank correlation of 0.71")), "and the model is told how closely they move together");
    const day = M.compareLook(cards, { tickers: [A, B] }, { universe: U, strips: LIVE, relations: rel }), moved = day.view.rows.find((r) => r.key === "chg");
    same([day.view.live, day.view.session, day.view.at, day.view.moved], [false, DAY, U.generatedAt, new Date(NOW).toISOString()], "ONE LIVE ROW does not date the rest: the comparison is the close's, and its day change carries its own time");
    same([moved.v[0], moved.p[0], day.view.rows.find((r) => r.key === "iv30").v[0], v.moved], [-11 / 400, null, 0.4512, null], "that row alone is live, and is not placed among closes");
    check(day.facts.find((f) => f.id.endsWith("/chg")).at === day.view.moved && day.facts.filter((f) => !f.id.endsWith("/chg")).every((f) => f.at !== day.view.moved), "and so are its facts");
    same(M.compareLook(new Map(), { tickers: [A, "SYZ999"] }, { universe: U }).view, undefined, "one stored name out of two is not a comparison");
    same(M.compareLook(cards, { tickers: [A, B, U.t[2], U.t[3], U.t[4]] }, { universe: U }).view.names.length, 4, "at most four stand side by side");
  });
  return fails;
}

function marketBattery(M) {
  const { fails, check, same, step } = bench();

  step("rank", () => {
    for (const [column, order, sector] of [["iv30", "high", null], ["si", "high", null], ["chg", "low", null], ["mcap", "high", "Energy"], ["tilt", "low", null], ["rvol", "high", "Healthcare"]]) {
      const vals = W.cellsOf(U, column), si = sector ? U.sectors.indexOf(sector) : -1, pool = U.t.map((t, i) => [t, vals[i], U.sec[i]]).filter((x) => x[1] !== null && (si < 0 || x[2] === si));
      pool.sort((x, y) => (order === "low" ? x[1] - y[1] : y[1] - x[1]) || x[0].localeCompare(y[0]));
      const { view: v, facts } = M.rankLook(U, { column, order, sector }), at = column + " " + order + (sector ? " in " + sector : "") + ": ";
      same(v.rows.map((r) => r[0]), pool.slice(0, 20).map((x) => x[0]), at + "the names in order");
      check(v.rows.every((r, i) => near(r[1], pool[i][1], 1e-7 * Math.max(1, Math.abs(pool[i][1])))), at + "with their own figures");
      same(v.of, pool.length, at + "out of the names that carry it");
      if (v.dist) { const s = pool.map((x) => x[1]).sort((a, b) => a - b), mid = s.length / 2, med = s.length % 2 ? s[Math.floor(mid)] : (s[mid - 1] + s[mid]) / 2; check(near(v.dist.median, med, 1e-7 * Math.max(1, Math.abs(med))) && v.dist.counts.reduce((a, b) => a + b, 0) === s.length, at + "the median is the middle name and every name is in the strip"); }
      check(facts.length >= 8 && says(facts[0].say.split(": ")[1] || "", pool[0][1] * (v.unit === "of100" || v.unit === "x" || v.unit === "money" || v.unit === "pct" ? 1 : v.unit === "pts" ? 100 : v.unit === "bp" ? 1e4 : 1)), at + "the first fact prints the first name's figure (" + facts[0].say + ")");
    }
    const vals = W.cellsOf(U, "si").map((x, i) => [U.t[i], x]).filter((x) => x[1] !== null).sort((x, y) => y[1] - x[1]), one = vals[30][0], got = M.rankLook(U, { column: "si" }, { mark: one });
    same([got.view.mark.t, got.view.mark.n], [one, 31], "a name asked about is placed even when it is not among the first");
    check(got.view.line.startsWith(one + "'s short interest"), "and the line is about it");
    const told = (column, more, mark) => M.rankLook(U, { column, ...more }, { mark }).view.line, when = "Dec " + Number(DAY.slice(8));
    for (const c of ["chg", "dIv1d", "tilt", "dDelta", "rvol"]) check(told(c).includes(" on " + when + ": ") && told(c, { order: "low" }).includes(" on " + when + ": ") && told(c, {}, A).includes(" on " + when + " was "), c + " belongs to one session, so its sentence says which (" + told(c) + ")");
    for (const c of ["iv30", "si", "mcap", "sig", "ts"]) check(!told(c).includes(when), c + " is a state, not a session's move (" + told(c) + ")");
    same(M.rankLook(U, { column: "nope" }).view, undefined, "a column the site does not measure is not ranked");
    same(M.rankLook({ ...U, status: "pending" }, { column: "si" }).view, undefined, "nor is a night that is not published");
    same(M.rankLook(U, { column: "tilt", order: "low" }).view.open[1][0], "BEAR", "the most negative flow opens the Bearish board");
  });

  step("board", () => {
    for (const [side, file] of [["up", "long"], ["down", "short"]]) {
      const b = W.board(file), { view: v, facts } = M.boardLook(b, { side }), fresh = b.rows.filter((r) => r.nw).length, up = b.rows.filter((r) => r.dr > 0).length, down = b.rows.filter((r) => r.dr < 0).length;
      same(v.rows.slice(0, 3), [[b.rows[0].t, b.rows[0].s, 3], [b.rows[1].t, b.rows[1].s, 0], [b.rows[2].t, b.rows[2].s, "new"]], "the board in its own order, with who is new and who moved");
      same([fig(v, "New"), fig(v, "Higher and lower in rank"), v.of, v.open[0][0]], [String(fresh), up + " and " + down, 26, side === "up" ? "BULL" : "BEAR"], "its counts are counted and it opens the right board");
      check(facts.some((f) => f.id === "tool:board/" + side + "/climb" && f.say.includes("up 7 places")), "the furthest climb is said");
    }
    same(M.boardLook(null, { side: "up" }).view, undefined, "a board not published is not drawn");
    same(M.boardLook({ ...W.board(), rows: [] }, { side: "up" }).facts.length, 1, "an empty board is said to be empty");
  });

  step("flagged", () => {
    const rec = W.alerts({ u: U });
    for (const c of [{}, { ticker: A }, { right: "calls" }, { right: "puts", ticker: A }]) {
      const rows = rec.rows.filter((r) => r && typeof r.t === "string" && r.prem > 0 && "CP".includes(r.cp) && (!c.ticker || r.t === c.ticker) && (!c.right || r.cp === (c.right === "calls" ? "C" : "P")));
      let all = 0, calls = 0, net = 0, none = 0;
      for (const r of rows) { let a = Math.max(0, r.askPrem || 0), b = Math.max(0, r.bidPrem || 0); if (a + b > r.prem) { const k = r.prem / (a + b); a *= k; b *= k; } all += r.prem; if (r.cp === "C") calls += r.prem; net += (r.cp === "C" ? 1 : -1) * (a - b); none += r.prem - a - b; }
      const v = M.flaggedView(rec, { ticker: "", right: "both", ...c }), at = JSON.stringify(c) + ": ";
      same([v.of, v.rows.length], [rows.length, Math.min(72, rows.length)], at + "every held window counts and the largest are drawn");
      check(v.rows.every((r, i) => i === 0 || r[4] <= v.rows[i - 1][4]) && v.rows[0][4] === Math.max(...rows.map((r) => r.prem)), at + "largest first");
      check(near(fig(v, "Premium"), all, 1) && near(fig(v, "Bullish less bearish"), net, Math.abs(all) * 1e-9), at + "premium and lean are the sums");
      if (!c.right) check(near(fig(v, "In calls"), calls / all, 1e-12), at + "the calls' share is by premium");
      check(says(v.figures.find((f) => f.label === "Bullish less bearish").note, none / all), at + "what no side was stated for is said (" + v.figures[v.figures.length - 1].note + ")");
      same([v.from, v.to], [Date.parse(TODAY + "T14:30:00Z"), Date.parse(TODAY + "T21:00:00Z")], at + "the axis is that session's own, open to close");
    }
    const wide = [["C", 90, 5, 1], ["P", 90, 5, -1], ["C", 5, 90, -1], ["P", 5, 90, 1], ["C", 50, 45, 0], ["C", null, null, 0], ["C", 30, 5, 0]].map(([cp, a, b]) => ({ t: A, cp, k: 10, exp: "2026-12-18", prem: 100, askPrem: a, bidPrem: b, spanStart: TODAY + "T15:00:00Z" }));
    wide.forEach((r, i) => same(M.flaggedView({ session: TODAY, rows: [r] }, {}).rows[0][8], [1, -1, -1, 1, 0, 0, 0][i], "one window, " + JSON.stringify([r.cp, r.askPrem, r.bidPrem]) + ": its lean by the site's one rule"));
    same(M.flaggedView({ rows: [] }, {}), null, "no window is no view");
  });

  step("moves", () => {
    for (const [k, side] of [[2, "both"], [2, "down"], [3, "up"], [2, "up"]]) {
      const chg = W.cellsOf(U, "chg"), sig = W.cellsOf(U, "sig"), z = U.t.map((t, i) => [t, chg[i], chg[i] === null || !(sig[i] > 0) ? null : Math.log(1 + chg[i]) / sig[i], U.cols.rd[i] === 0]).filter((x) => x[2] !== null), hit = z.filter((x) => Math.abs(x[2]) >= k && (side === "both" || (side === "up" ? x[2] > 0 : x[2] < 0))).sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]));
      const v = M.movesView(U, { k, side }), at = k + " " + side + ": ";
      same([v.of, v.dist.n, v.dist.counts.reduce((a, b) => a + b, 0)], [hit.length, z.length, z.length], at + "every name with a move and a typical day is counted");
      check(v.rows.every((r, i) => r[0] === hit[i][0] && near(r[2], hit[i][2], 1e-7) && near(r[1], hit[i][1], 1e-7) && r[3] === (hit[i][3] ? 1 : 0)), at + "the furthest first, in typical days, with its report marked");
    }
    const now = M.movesView(KIT.overlayLive(U, LIVE), { k: 0, side: "both" }), then = M.movesView(U, { k: 2, side: "both" });
    same(now.session, TODAY, "a live session is read as its own");
    same([then.line.split(" ").slice(0, 3), now.line.split(" ").slice(0, 3)], [["On", "Dec", String(Number(DAY.slice(8)))], ["On", "Dec", String(Number(TODAY.slice(8)))]], "and the furthest move is told with the day it was made (" + then.line + " / " + now.line + ")");
    same(M.movesView({ ...U, cols: { ...U.cols, sig: undefined } }, {}), null, "without typical days nothing is counted");
  });

  step("reports", () => {
    const v = M.reportsView(U, { days: 5 }, { events: null }), day = [DAY, ...W.AHEAD], ed = W.cellsOf(U, "ed"), cap = W.cellsOf(U, "mcap"), im = W.cellsOf(U, "im5");
    for (const col of v.days) {
      const n = day.indexOf(col.d), names = U.t.map((t, i) => [t, ed[i], cap[i], im[i]]).filter((x) => x[1] === n).sort((a, b) => b[2] - a[2]);
      same([col.n, col.rows.map((r) => r[0])], [names.length, names.slice(0, 9).map((x) => x[0])], col.d + ": the names whose report trades that session, largest first");
      check(col.rows.every((r, i) => near(r[2], names[i][3], 1e-8)), col.d + ": with the move options price");
    }
    same(v.total, U.t.filter((_, i) => ed[i] !== null && ed[i] <= 5).length, "and none is left out of the count");
    const marked = M.reportsView({ ...U, edUnstated: Object.fromEntries(U.t.map((t) => [t, 99])) }, { days: 5 }, {});
    check(marked.days.flatMap((d) => d.rows).every((r) => r[3] === "unst"), "a report whose time is not stated is marked");
    check(v.later.every((r) => { const i = U.t.indexOf(r[0]); return ed[i] > 5 && ed[i] <= 21; }), "when the week is thin, what follows inside the horizon is listed");
  });

  step("partners", () => {
    const rel = W.relations(), v = M.partnersView(rel, { universe: U, strips: LIVE });
    same(v.rows.map((r) => [r[0], r[1]]), rel.partners.slice(0, 8).map((p) => [p.t, p.r]), "the closest first, eight at most");
    same(v.more.map((r) => r[0]), rel.group.members.filter((t) => t !== A && !rel.partners.slice(0, 8).some((p) => p.t === t)), "then the rest of its group");
    check(near(v.chg, -11 / 400, 1e-12) && v.rows[0][2] !== null, "each with its move, live where there is one");
    same([fig(v, "Group"), fig(v, "Mean correlation"), fig(v, "Moves the market explains")], ["7", 0.57, 0.34], "and the group's own figures");
    same(M.partnersView({ status: "absent" }, {}), null, "a name with no relations has no view");
  });

  step("ledger", () => {
    const v = M.ledgerView(W.ledger());
    same([v.bought, v.sold, v.unknown, v.calls, v.puts], [21.4e6 + 8.35e6, 12.1e6 + 9.02e6, 6.3e6, 9.3e6, -0.67e6], "bought, sold, unknown and both nets add up to the dollar");
    same(v.rows, [["Technology", 21e6, 3.2e6, 1.1e6], ["Energy", 9e6, -1.4e6, 0.8e6], ["Healthcare", 2e6, null, 2e6]], "the sectors by size, the total and the empty one left out, an unknown net never a zero");
    same([v.lo, v.hi, v.live, v.sub], [0.52, 0.63, true, "180 of 1,412 flagged windows held"], "with the bounds and how much of the session is held");
    same([M.ledgerView(null), M.ledgerView({ status: "ok", flow: {} })], [null, null], "nothing held is nothing drawn");
  });

  step("events", () => {
    const v = M.eventsView(W.events(), { ticker: "", days: 5 }, { today: TODAY, now: NOW }), flat = v.days.flatMap((d) => d.rows.map((r) => [d.d, r[0], r[0] === "macro" ? r[2] : r[2], r[4]]));
    same(flat, [["2026-12-08", "macro", "Consumer Credit", "38,000"], ["2026-12-09", "macro", "Existing Home Sales", "4.1M"], ["2026-12-10", "macro", flat[2][2], null], ["2026-12-10", "fda", A, "Synthexol"]], "what is still ahead inside five sessions, once each, a reading that is not a figure left out");
    check(!/[<>]/.test(JSON.stringify(v)), "the feed's own text carries no markup");
    const drug = M.eventsView(W.events(), { ticker: "", days: 5, about: "drug" }, { today: TODAY, now: NOW });
    same([drug.days.flatMap((d) => d.rows).length, drug.later.map((r) => [r[0], r[3], r[4]])], [1, [["SYE102", "2026-12-30", null], [B, "2027-01-01", "2027-06-30"]]], "asked about drugs, the dates past the week follow, nearest first");
    same(M.eventsView(W.events(), { ticker: "SYZ999", days: 5 }, { today: TODAY, now: NOW }), null, "a name with none has none");
    same(M.eventsView(W.events(), {}, { today: null, now: NOW }), null, "and with no clock nothing is called ahead");
  });
  return fails;
}

const DATA = (o = {}) => ({ universe: U, strips: null, alerts: W.alerts({ u: U }), relations: (t) => W.relations(t), events: W.events(), ledger: W.ledger(), market: W.market(), today: TODAY, now: NOW, cards: new Map([[A, { card: CARD, cardX: CARDX }], [B, { card: W.card(B, { S: 88.2, seed: 23 }), cardX: null }]]), boards: new Map([["long", W.board("long")], ["short", W.board("short")]]), neuron: null, waterfall: null, ...o });
const clockOf = (ms) => new Date(ms + 3 * 36e5).toISOString().slice(11, 16) + " TRT";
function dayBattery(M) {
  const { fails, check, same, step } = bench(), D = W.market(), T = D.tide, net = T.ncp.map((c, i) => c - T.npp[i]), at = T.t.map((t) => Date.parse(t)), end = net.length - 1, opens = Date.parse(TODAY + "T14:30:00Z"), shuts = Date.parse(TODAY + "T21:00:00Z");

  step("tide", () => {
    const { view: v, facts } = M.tideLook(D), say = Object.fromEntries(facts.map((f) => [f.id.replace("tool:tide/", ""), f.say])), hi = net.indexOf(Math.max(...net)), lo = net.indexOf(Math.min(...net));
    same([v.kind, v.live, v.session, v.at, v.from, v.to], ["tide", true, TODAY, D.fresh.readAt, opens, shuts], "the tide says when it was read and spans its whole session, not only what has passed");
    same(v.points, at.map((t, i) => [t, net[i], T.ncp[i], T.npp[i]]), "it is net calls less net puts at every reading");
    same([fig(v, "Tide"), fig(v, "Net calls"), fig(v, "Net puts"), fig(v, "Last hour")], [net[end], T.ncp[end], T.npp[end], net[end] - net[end - 12]], "its figures are the last reading's, and the hour is the change over twelve of them");
    same(v.figures.find((f) => f.label === "Net puts").hue, "puts", "puts sold are not drawn as a loss");
    let k = end;
    while (k > 0 && net[k - 1] < 0 === net[end] < 0) k--;
    check(net[end] < 0 && k > 0 && v.line.includes("below zero since " + clockOf(at[k])) && say.since.includes("below zero since " + clockOf(at[k])), "it says since when it has stood on this side of zero (" + v.line + ")");
    const ends = say.range.match(/[+\u2212]?\$[\d.]+[KMB]?/g);
    check(says(ends[0], net[hi]) && says(ends[1], net[lo]) && say.range.includes(clockOf(at[hi])) && say.range.includes(clockOf(at[lo])), "its highest and lowest readings are the session's, each with its time (" + say.range + ")");
    check(says(say.now, net[end]) && say.now.includes(clockOf(at[end])) && say.now.includes(TODAY), "and the model is told the last reading with its time (" + say.now + ")");
    const deep = M.tideLook(W.market({ drift: -4e7, turn: 0 })).view.line, up = M.tideLook(W.market({ start: 9e8, drift: 4e7, turn: 0 })).view.line, all = M.tideLook(W.market({ start: 9e8, drift: 0 }));
    check(/^The tide is at its low of the session, \u2212\$/.test(deep) && /^The tide is at its high of the session, \+\$/.test(up), "a new low or high of the session is said as one (" + deep + " " + up + ")");
    check(all.facts.some((f) => f.say.includes("above zero all session")), "and a tide that never crossed is said to have stood there all session");
    const torn = structuredClone(D), last = torn.tide.t.length - 1;
    torn.tide.ncp[4] = null; torn.tide.npp[7] = "x"; torn.tide.t[9] = "never";
    [torn.tide.t[1], torn.tide.t[last]] = [torn.tide.t[last], torn.tide.t[1]]; [torn.tide.ncp[1], torn.tide.ncp[last]] = [torn.tide.ncp[last], torn.tide.ncp[1]]; [torn.tide.npp[1], torn.tide.npp[last]] = [torn.tide.npp[last], torn.tide.npp[1]];
    const t = M.tideLook(torn).view;
    check(t.points.length === net.length - 3 && t.points.every((p, i) => !i || p[0] > t.points[i - 1][0]) && fig(t, "Tide") === net[end], "a reading with a figure missing is left out, never taken for zero, and the rest stand in order of time");
    check(M.tideLook(W.market({ n: 400 })).view.points.length <= M.DAY_VIEW.points, "a long session is thinned before it is sent");
    for (const doc of [null, {}, { tide: { status: "pending" } }, W.market({ n: 1 })]) check(M.tideLook(doc).view === undefined && M.tideLook(doc).silence.length > 10, "with no tide stored it says so");
    const night = { ...D, session: DAY, tide: { ...T, date: DAY, t: T.t.map((x) => x.replace(TODAY, DAY)) } };
    same([M.tideLook(night).view.session, M.tideLook(night).view.sub], [DAY, "Net option premium, " + KIT.shortDay(DAY)], "a tide of an earlier session carries its date");
  });

  step("sectors", () => {
    const { view: v, facts } = M.sectorsLook(D), funds = D.sectors.rows.filter((r) => r.etf !== "SPY").sort((a, b) => b.lean - a.lean);
    same(v.rows.map((r) => r[0]), funds.map((r) => r.etf), "eleven sector funds, the most bullish first, and the index fund is not one of them");
    same(v.rows.map((r) => r.slice(2)), funds.map((r) => [r.lean, r.net, r.chg, r.bull === null ? null : r.bull + r.bear]), "each with its lean, its net premium, its day and the premium behind the lean, a missing one left missing");
    check(v.rows.filter((r) => r[5] !== null).every((r) => Math.abs(r[3] / r[5] - r[2]) < 1e-4), "and each lean is its net over that premium");
    check(v.note.startsWith(funds.filter((r) => r.lean > 0).length + " of 11 lean bullish") && says(v.note.split("; ")[1].split(". ")[0].replace("S&P 500", ""), 0.0164), "how many lean bullish, beside the index fund (" + v.note + ")");
    const slim = v.rows.filter((r) => r[5] !== null && r[5] < 250000).map((r) => r[0]);
    same([slim, v.floor, / Hollow: under \$250K of premium\.$/.test(v.note)], [["XLRE", "XLB"], 250000, true], "a lean on less than $250K of premium is named as such");
    const wild = structuredClone(D), tiny = wild.sectors.rows.find((r) => r.etf === "XLRE");
    Object.assign(tiny, { lean: 0.97, bull: 19700, bear: 300, net: 19400 });
    const w = M.sectorsLook(wild);
    check(w.view.rows[0][0] === "XLRE" && w.view.line.startsWith("Health Care leans most bullish"), "and it ranks where it falls but never leads the sentence (" + w.view.line + ")");
    check(facts.some((f) => f.id.endsWith("sectors/thin") && f.say.includes("(XLRE)") && f.say.includes("(XLB)") && !f.say.includes("(XLK)") && f.say.includes("$250K")), "the model is told which leans are that thin");
    same(M.sectorsLook(D, { sector: "Real Estate" }).view.line, "Real Estate leans bullish, +17.4%, on only $15.5K of premium.", "one asked about says how little stands behind it");
    const calm = structuredClone(D);
    calm.sectors.rows.forEach((r) => { if (r.bull !== null) { r.bull *= 40; r.bear *= 40; } });
    check(!/Hollow/.test(M.sectorsLook(calm).view.note) && !M.sectorsLook(calm).facts.some((f) => f.id.endsWith("sectors/thin")), "with none that thin nothing is said of it");
    const dawn = structuredClone(D);
    dawn.sectors.rows.forEach((r) => { if (r.bull !== null) { r.bull /= 1000; r.bear /= 1000; } });
    check(/^Health Care leans most bullish/.test(M.sectorsLook(dawn).view.line), "when all are that thin, as just after the open, the ends are still named");
    check(v.line.startsWith("Health Care leans most bullish, +38.7%") && v.line.endsWith("Consumer Discretionary most bearish, \u221238.6%."), "the two ends are named (" + v.line + ")");
    check(funds.every((r) => facts[0].say.includes(r.name + " (" + r.etf + ") " + KIT.pct(r.lean, 1, true))) && facts[0].say.indexOf("Health Care") < facts[0].say.indexOf("Consumer Discretionary"), "the model is told all eleven in that order");
    check(facts[1].say.indexOf("Communication Services") < facts[1].say.indexOf("Consumer Staples") && !facts[1].say.includes("XLRE"), "and their day, best first, without the fund whose day is not stored");
    const one = M.sectorsLook(D, { sector: "Technology" }).view;
    same([one.mark, one.line], ["XLK", "Information Technology leans bearish, \u221213.4%, number 10 of 11 sector funds."], "a sector asked about is marked and spoken of first");
    same(M.sectorsLook(D, { sector: "Weather" }).view.mark, null, "a sector the site does not have marks nothing");
    const lifted = (f) => { const c = structuredClone(D); c.sectors.rows.forEach((r) => { r.lean = f(r.lean); }); return M.sectorsLook(c).view.line; };
    check(/leans most bullish.*; .* least, \+/.test(lifted((x) => x + 0.5)) && /leans most bearish.*; .* least, \u2212/.test(lifted((x) => x - 0.5)), "when all lean one way neither end is called the other (" + lifted((x) => x + 0.5) + ")");
    const gone = structuredClone(D);
    gone.sectors.rows.find((r) => r.etf === "XLK").lean = null;
    same(M.sectorsLook(gone).view.rows.length, 10, "a fund with no lean is left out, not ranked at zero");
    for (const doc of [null, {}, { session: TODAY, sectors: { status: "ok", rows: [] } }]) check(M.sectorsLook(doc).view === undefined && M.sectorsLook(doc).silence.length > 10, "with none stored it says so");
  });
  return fails;
}

const CALLS = [{ name: "tide" }, { name: "sectors", sector: null }, { name: "sectors", sector: "Technology" }, { name: "flagged", ticker: "", right: "both" }, { name: "flagged", ticker: A, right: "calls" }, { name: "flagged", ticker: "", right: "both", sector: "Energy" }, { name: "moves", k: 2, side: "both" }, { name: "rank", column: "iv30", order: "high", sector: null }, { name: "rank", column: "ins3m", order: "high", sector: "Technology" }, { name: "rank", column: "si", order: "high", sector: null, ticker: A }, { name: "board", side: "up" }, { name: "board", side: "down" }, { name: "reports", days: 5 }, { name: "relations", ticker: A }, { name: "events", ticker: "", days: 5 }, { name: "events", ticker: "", days: 5, about: "drug" }, { name: "ledger" }, { name: "name", ticker: A }, { name: "name", ticker: B, price: 95 }, { name: "vol", ticker: A }, { name: "smile", ticker: A }, { name: "gamma", ticker: A }, { name: "odds", ticker: A, price: 230, dir: "above" }, { name: "odds", ticker: A }, { name: "compare", tickers: [A, B] }, { name: "screen", column: "chg", order: "high" }];

const sentences = (text) => String(text).split(/(?<=[.!?])\s+/).filter(Boolean);
function framed(v, at, check) {
  const text = JSON.stringify(v), strings = [];
  (function walk(x) { if (typeof x === "string") strings.push(x); else if (x && typeof x === "object") for (const y of Object.values(x)) walk(y); })(v);
  check(KIT.VIEW_KINDS.includes(v.kind) && v.v === 1, at + "it is one of the site's instruments (" + v.kind + ")");
  check(typeof v.title === "string" && v.title.length >= 4 && v.title.length <= 64, at + "its title says what it is (" + v.title + ")");
  check(typeof v.at === "string" && !Number.isNaN(Date.parse(v.at)) && /^\d{4}-\d{2}-\d{2}$/.test(v.session), at + "and it says when it was read");
  check(text.length < 16384, at + "it is small enough to send at once (" + text.length + " bytes)");
  check(!strings.some((s) => /\b(?:NaN|undefined|Infinity|null)\b|\[object/.test(s)), at + "no broken word is printed (" + strings.find((s) => /\b(?:NaN|undefined|Infinity|null)\b|\[object/.test(s)) + ")");
  check(!strings.some((s) => /<[a-z!/]/i.test(s)), at + "no markup");
  check(!strings.some((s) => /\bconviction\b|\bvendor\b|\btape\b|\bET\b|\bwill\b/i.test(s)), at + "no word the site does not print");
  check([v.line, v.note].filter(Boolean).flatMap(sentences).every((s) => s.trim().split(/\s+/).length <= 14), at + "no sentence is longer than fourteen words (" + [v.line, v.note].filter(Boolean).flatMap(sentences).find((s) => s.trim().split(/\s+/).length > 14) + ")");
  check(Array.isArray(v.open) && v.open.length >= 1 && v.open.every(([code, t]) => { const c = codeOf(code); return c && addressOf(c, t) !== null; }), at + "every way on is a function of the site (" + JSON.stringify(v.open) + ")");
  check(Array.isArray(v.figures) && v.figures.every((f) => typeof f.label === "string" && f.label && (typeof f.value === "string" || Number.isFinite(f.value)) && (f.rail === undefined || f.rail === null || (f.rail >= 0 && f.rail <= 100))), at + "every figure has a label and a value");
}

function frameBattery({ runTools, toolKeys }) {
  const { fails, check, same } = bench(), got = runTools(CALLS, DATA());
  same(got.ran.length, CALLS.length, "every lookup ran");
  same(got.silences, [], "and none was silent on a full night");
  check(got.views.length === CALLS.length, "every one of them has its instrument (" + got.views.length + " of " + CALLS.length + ")");
  same(new Set(got.views.map((v) => v.id)).size, got.views.length, "each with an id of its own");
  same([...new Set(got.views.map((v) => v.kind))].sort(), KIT.VIEW_KINDS.slice().sort(), "every kind is drawn");
  for (const v of got.views) framed(v, v.id + ": ", check);
  for (const f of got.facts) {
    const g = guardAnswer(f.say, [f]);
    check(g.ok, "a fact repeated by the model passes the guard: " + f.say + " " + JSON.stringify(g.rejected));
    check(f.say.length < 420 && !/<[a-z!/]/i.test(f.say) && !/\b(?:NaN|undefined|Infinity)\b/.test(f.say) && f.id.startsWith("tool:") && f.topic[0] === "tool", "and it is a plain sentence with an id: " + JSON.stringify(f));
  }
  let torn = null;
  try { torn = runTools([{ name: "relations", ticker: A }, { name: "name", ticker: A }], DATA({ relations: () => { throw new Error("torn"); } })); } catch (e) { fails.push("one broken row broke the whole answer: " + e.message); }
  if (torn) same([torn.views.map((v) => v.kind), torn.silences.map((s) => s.tool), torn.ran.map((r) => r.broken === true)], [["name"], ["relations"], [true, false]], "a row that cannot be read costs its own part and is said");
  same(runTools([{ name: "toString" }, null, { name: "constructor" }], DATA()), { facts: [], silences: [], ran: [], views: [] }, "a lookup the site does not have is not run");
  check(got.facts.length >= 60, "the model is told " + got.facts.length + " facts");
  for (const c of CALLS) check(toolKeys([c]).length >= 1 && toolKeys([c]).every((k) => /^(?:[a-z]+|(?:card|card-x|board):[A-Za-z0-9.-]+)$/.test(k)), c.name + " names the rows it reads");
  return fails;
}

function hostileBattery(N, M, rounds) {
  const { fails } = bench(), rnd = mulberry32(99), pick = (a) => a[Math.floor(rnd() * a.length)];
  const JUNK = () => pick([null, undefined, NaN, Infinity, -Infinity, 0, -1, 1e308, "x", "<img src=x>", "", [], {}, true, "2026-99-99", [null], { status: "ok" }, "9".repeat(4000), -0]);
  const paths = (o, at = [], out = []) => { if (o && typeof o === "object") for (const k of Object.keys(o)) { out.push(at.concat(k)); if (at.length < 5) paths(o[k], at.concat(k), out); } return out; };
  const spoil = (doc, n) => { const c = structuredClone(doc), all = paths(c); for (let i = 0; i < n; i++) { const p = pick(all); let x = c; for (const k of p.slice(0, -1)) { x = x && typeof x === "object" ? x[k] : null; } if (x && typeof x === "object") x[p[p.length - 1]] = JUNK(); } return c; };
  const base = { universe: W.universe({ n: 40 }), strips: LIVE, alerts: W.alerts({ n: 24, u: U }), events: W.events(), ledger: W.ledger(), card: W.card(A, { bars: 40 }), cardX: CARDX, rel: W.relations(), board: W.board(), market: W.market({ n: 12 }) };
  const LOOKS = [
    ["tide", (d) => DAYS.tideLook(d.market).view], ["sectors", (d) => DAYS.sectorsLook(d.market, { sector: pick([null, "Energy", "x"]) }).view],
    ["name", (d) => N.nameLook(d.card, { ticker: A, price: JUNK() }, { universe: d.universe, strips: d.strips, cardX: d.cardX }).view], ["vol", (d) => N.volLook(d.card, { ticker: A }, { cardX: d.cardX }).view], ["smile", (d) => N.smileLook(d.card, { ticker: A }).view], ["gamma", (d) => N.gammaLook(d.card, { ticker: A }, { strips: d.strips }).view],
    ["odds", (d) => N.oddsLook(d.card, { ticker: A, price: pick([230, null, 1e300, 1e-9]) }, { strips: d.strips }).view], ["compare", (d) => N.compareLook(new Map([[A, d.card], [B, d.card]]), { tickers: [A, B] }, { universe: d.universe, strips: d.strips, relations: () => d.rel }).view], ["rank", (d) => M.rankLook(d.universe, { column: pick(["iv30", "si", "ed"]), order: "high", sector: pick([null, "Energy"]) }, { mark: A }).view],
    ["board", (d) => M.boardLook(d.board, { side: "up" }).view], ["flagged", (d) => M.flaggedView(d.alerts, {})], ["moves", (d) => M.movesView(d.universe, {})], ["reports", (d) => M.reportsView(d.universe, {}, { events: d.events })], ["partners", (d) => M.partnersView(d.rel, { universe: d.universe, strips: d.strips })], ["ledger", (d) => M.ledgerView(d.ledger)], ["events", (d) => M.eventsView(d.events, {}, { today: TODAY, now: NOW })],
  ];
  const need = { tide: ["market"], sectors: ["market"], name: ["card", "universe", "strips", "cardX"], vol: ["card", "cardX"], smile: ["card"], gamma: ["card", "strips"], odds: ["card", "strips"], compare: ["card", "universe", "strips", "rel"], rank: ["universe"], board: ["board"], flagged: ["alerts"], moves: ["universe"], reports: ["universe", "events"], partners: ["rel", "universe", "strips"], ledger: ["ledger"], events: ["events"] };
  for (const [name, look] of LOOKS) {
    for (let i = 0; i < rounds; i++) {
      const d = { ...base };
      for (const k of need[name]) if (i % 2 || k === need[name][0]) d[k] = spoil(base[k], 1 + Math.floor(rnd() * (i % 3 === 0 ? 12 : 3)));
      let v;
      try { v = look(d); } catch (e) { fails.push(name + " threw on a broken row: " + e.message); break; }
      if (!v) continue;
      let text;
      try { text = JSON.stringify(v); } catch (e) { fails.push(name + " made a view that cannot be sent: " + e.message); break; }
      const said = [v.title, v.sub, v.line, v.note, ...(Array.isArray(v.figures) ? v.figures.flatMap((f) => [f.label, f.note, typeof f.value === "string" ? f.value : ""]) : [])].filter(Boolean).join(" | ");
      if (/\b(?:NaN|undefined|Infinity)\b|\[object/.test(said)) { fails.push(name + " printed a broken word: " + said.slice(0, 200)); break; }
      if (text.length > 60000) { fails.push(name + " grew to " + text.length + " bytes on a broken row"); break; }
    }
  }
  for (const doc of [null, undefined, 0, "x", [], {}, { panels: null }, { status: "ok" }]) for (const [name, look] of LOOKS) {
    try { look({ universe: doc, strips: doc, alerts: doc, events: doc, ledger: doc, card: doc, cardX: doc, rel: doc, board: doc, market: doc }); } catch (e) { fails.push(name + " threw on " + JSON.stringify(doc) + ": " + e.message); }
  }
  return fails;
}

deep(namesBattery(NAMES), [], "ONE NAME: the price, volatility, smile, gamma, odds and comparison views equal an independent reading of the same card");
checks += 74;
deep(marketBattery(MARKET), [], "THE MARKET: rankings, boards, flagged windows, moves, reports, partners, the ledger and the calendar equal independent sums over the same rows");
checks += 96;
deep(dayBattery(DAYS), [], "THE DAY: the market tide and the sector tides equal an independent reading of the same stored rows");
checks += 32;
deep(frameBattery(TOOLS), [], "EVERY INSTRUMENT: a title, a time, short sentences, small enough to send, ways on that resolve, and facts the guard lets through");
checks += CALLS.length * 10 + 140;
deep(hostileBattery(NAMES, MARKET, 90), [], "BROKEN ROWS: with fields missing, wrong or enormous no lookup throws, none prints a broken word");
checks += 14 * 90 + 112;

const NAME_PLANTS = [
  ["the change against the first close", [["prev = kept.length > 1 ? kept[kept.length - 2] : null", "prev = kept.length > 1 ? kept[0] : null"]]],
  ["a move in per cent called typical days", [["z = sig > 0 && q.chg !== null && q.chg > -1 ? Math.log(1 + q.chg) / sig : null;\n  const gamma", "z = sig > 0 && q.chg !== null && q.chg > -1 ? 100 * q.chg : null;\n  const gamma"]]],
  ["the close's share of its year beside a live volatility", [["note: [now && iv !== null ? pct(iv) + \" at \" + shortDay(day) : null, ofYear(own)]", "note: [ofYear(own)]"]]],
  ["a live volatility of a session already closed", [["s.at && s.session && day && s.session > day ? s : null", "s.at ? s : null"]]],
  ["the levels dated by the live price", [["...stamped(card, q), base: q.live && day !== q.session ? day : null,", "...stamped(card, q), base: null,"]]],
  ["a comparison dated by its one live row", [["{ at, session, live: false, moved: moving ? moving.at : null,", "{ at: moving ? moving.at : at, session, live: Boolean(moving), moved: moving ? moving.at : null,"]]],
  ["the live volatility in the close's place", [["    impliedFigure(iv, own, null, day),\n    now ?", "    impliedFigure(iv, own, now, day),\n    now ?"]]],
  ["an old live price over a newer close", [["if (live && (!day || !live.session || live.session >= day))", "if (live)"]]],
  ["the gap turned round", [["const gap = rv === null ? null : iv - rv,", "const gap = rv === null ? null : rv - iv,"]]],
  ["a model reading of no grade", [["fin(pm.rvForwardGrade) >= 1 ? fin(pm.rvForward) : null,", "fin(pm.rvForward),"]]],
  ["a kinked fit drawn", [["&& smileGate(e.smile).sound && sliceFromSummary(e)", "&& sliceFromSummary(e)"]]],
  ["the curve past its quotes", [["const k = kq[0] + ((kq[1] - kq[0]) * i) / (VIEW.curve - 1);", "const k = 2 * kq[0] + ((2 * kq[1] - 2 * kq[0]) * i) / (VIEW.curve - 1);"]]],
  ["the chance below for the chance above", [["const flip = (above) => (below ? 1 - above : above),", "const flip = (above) => (below ? above : 1 - above),"]]],
  ["the asked date ignored", [["const rows = soundExpiries(card), e = pickExpiry(rows, when), S = spotOf(card)", "const rows = soundExpiries(card), e = pickExpiry(rows, null), S = spotOf(card)"]]],
  ["a price past the quotes not marked", [["beyond = kq !== null && (K < kq[0] || K > kq[1]);", "beyond = false;"]]],
  ["one expiry's gamma for the sum", [["Math.round(got.reduce((x, y) => x + y, 0))", "Math.round(got[0])"]]],
  ["the largest gamma only among the longs", [["(Math.abs(b[1]) > Math.abs(a[1]) ? b : a)", "(b[1] < a[1] ? b : a)"]]],
  ["a missing gamma as a zero", [["const cells = (Array.isArray(grid[i]) ? grid[i] : []).map(fin), got = cells.filter((v) => v !== null)", "const cells = (Array.isArray(grid[i]) ? grid[i] : []).map((v) => fin(v) ?? 7), got = cells"]]],
  ["the feed's convention left out", [["note: \"On the feed's convention: dealers long calls, short puts.\"", "note: null"]]],
  ["the lines not started together", [["round(x / a[0] - 1, 5)", "round(x / a[a.length - 1] - 1, 5)"]]],
  ["the second name's figures under the first", [["names.map((t, i) => (rowOf(universe, t) || (() => null))(key) ?? own[i])", "names.map((t, i) => (rowOf(universe, names[0]) || (() => null))(key) ?? own[i])"]]],
];
const MARKET_PLANTS = [
  ["a session's measure told without its day", [["(m.day ? \" on \" + shortDay(day) : \"\")", "\"\""]]],
  ["the furthest move told without its day", [["\"On \" + shortDay(session(universe)) + \" \" + first[0]", "first[0]"]]],
  ["the ranking turned round", [["rows.sort((a, b) => (order === \"low\" ? a.v - b.v : b.v - a.v)", "rows.sort((a, b) => (order === \"low\" ? b.v - a.v : a.v - b.v)"]]],
  ["the sector ignored", [["inside = (i) => si < 0 || (Array.isArray(universe.sec) && universe.sec[i] === si)", "inside = () => true"]]],
  ["a name asked about but not placed", [["i0 = mark ? rows.findIndex((x) => x.t === mark) : -1", "i0 = -1"]]],
  ["the falling board for the rising one", [["down: Object.freeze([\"Bearish\", \"BEAR\"])", "down: Object.freeze([\"Bearish\", \"BULL\"])"]]],
  ["every row called new", [["r.nw === true ? \"new\" : fin(r.dr)]", "\"new\"]"]]],
  ["the calls' share by count", [["if (r.cp === \"C\") sum.calls += r.prem;", "if (r.cp === \"C\") sum.calls += 1;"]]],
  ["puts bought counted as bullish", [["sum.bull += r.prem * (r.cp === \"C\" ? ask : bid);", "sum.bull += r.prem * ask;"]]],
  ["a lean from a thin side", [["return side !== \"ask\" && side !== \"bid\" ? 0 : ", "return "]]],
  ["the smallest windows first", [["rows.sort((x, y) => (y[4] - x[4])", "rows.sort((x, y) => (x[4] - y[4])"]]],
  ["a move as a simple return", [["const z = Math.log(1 + c) / s;", "const z = c / s;"]]],
  ["moves of one side called both", [["(side === \"up\" && z <= 0)", "(side !== \"down\" && z <= 0)"]]],
  ["reports a session late", [["if (ed[i] !== n) continue;", "if (ed[i] !== n + 1) continue;"]]],
  ["an unstated time passed as stated", [[": \"unst\" });", ": \"\" });"]]],
  ["partners in the group's order", [["(Array.isArray(rel.partners) ? rel.partners : []).filter(", "(Array.isArray(rel.partners) ? rel.partners.slice().reverse() : []).filter("]]],
  ["sold premium added to bought", [["const bought = get(\"callsAsk\") + get(\"putsAsk\")", "const bought = get(\"callsAsk\") + get(\"callsBid\")"]]],
  ["an unknown net as a zero", [["fin(r.takerC) === null ? null : Math.round(r.takerC / 100)", "Math.round((r.takerC || 0) / 100)"]]],
  ["a release already out", [["ms <= now ||", ""]]],
  ["the feed's odd reading printed raw", [["!RAW.test(t) ? null :", "false ? null :"]]],
  ["a drug date long past", [["(dayOf(r.tgt.to) || r.tgt.from) >= today)", "true)"]]],
];
const DAY_PLANTS = [
  ["puts added to the tide", [["n: r.c - r.p", "n: r.c + r.p"]]],
  ["the tide's side since the open", [["while (k > 0 && Math.sign(rows[k - 1].n) === side) k--;", "k = 0;"]]],
  ["half an hour called the last hour", [["const HOUR = 36e5;", "const HOUR = 18e5;"]]],
  ["a missing reading taken for zero", [["c: fin(T.ncp[i]), p: fin(T.npp[i])", "c: fin(T.ncp[i]) ?? 0, p: fin(T.npp[i]) ?? 0"]]],
  ["readings in the order they came", [[".sort((a, b) => a.at - b.at);", ";"]]],
  ["the high called the low", [["last === high ? \"high\" : last === low ? \"low\" : null", "last === high ? \"low\" : last === low ? \"high\" : null"]]],
  ["a session that ends at the last reading", [["to: Math.max(hours ? hours.close.ms : last.at, last.at)", "to: last.at"]]],
  ["the index fund among the sectors", [["Object.hasOwn(SECTOR_FUND, r.etf) && ", ""]]],
  ["the most bearish sector first", [["b.lean - a.lean ||", "a.lean - b.lean ||"]]],
  ["another sector marked", [["SECTOR_FUND[r.t] === sector", "SECTOR_FUND[r.t] !== sector"]]],
  ["a sector that leads on a few thousand dollars", [["told = rows.length - slight.length < DAY_VIEW.least ? rows : rows.filter((r) => !thin(r))", "told = rows"]]],
  ["thin leans that are never named", [["r.gross < DAY_VIEW.floor", "false"]]],
  ["an unknown premium taken for a thin one", [["r.gross !== null && r.gross < DAY_VIEW.floor", "(r.gross ?? 0) < DAY_VIEW.floor"]]],
  ["a fund with no lean ranked at zero", [["&& fin(r.lean) !== null)\n", ")\n"], ["lean: r.lean, net", "lean: fin(r.lean) ?? 0, net"]]],
];
const TOOL_PLANTS = [
  ["one broken row taking the answer down", [["try { out = RUN[c.name](d, c); } catch { out = { facts: [], silence: \"A stored row was broken, so that part was not read.\", broken: true }; }", "out = RUN[c.name](d, c);"]]],
  ["two instruments under one id", [["return n < 2 ? id : id + \"~\" + n;", "return id;"]]],
  ["the bearish board's rows for the bullish", [["d.boards.get(c.side === \"down\" ? \"short\" : \"long\")", "d.boards.get(c.side === \"down\" ? \"long\" : \"none\")"]]],
];
for (const [title, transforms] of DAY_PLANTS) { const M = await loadMutated("shared/flows-ask-day.js", transforms); ok(dayBattery(M).length > 0, "PLANTED (the day): " + title + " must fail"); }
for (const [title, transforms] of TOOL_PLANTS) { const M = await loadMutated("shared/flows-ask-tools.js", transforms); ok(frameBattery(M).length > 0, "PLANTED (the runner): " + title + " must fail"); }
for (const [title, transforms] of NAME_PLANTS) { const M = await loadMutated("shared/flows-ask-names.js", transforms); ok(namesBattery(M).length > 0, "PLANTED (one name): " + title + " must fail"); }
for (const [title, transforms] of MARKET_PLANTS) { const M = await loadMutated("shared/flows-ask-market.js", transforms); ok(marketBattery(M).length > 0, "PLANTED (the market): " + title + " must fail"); }

console.log(`\u2713 flows-ask-views: ${checks} checks; every instrument of an answer equals an independent reading of the same rows, prints short sentences and resolves, broken rows never throw, and ${NAME_PLANTS.length + MARKET_PLANTS.length + DAY_PLANTS.length + TOOL_PLANTS.length} planted wrong builds fail (${Object.keys(TOOLS.ASK_TOOLS).length} lookups)`);
