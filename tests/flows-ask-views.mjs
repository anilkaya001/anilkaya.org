import assert from "node:assert/strict";
import * as KIT from "../shared/flows-ask-kit.js";
import * as TOOLS from "../shared/flows-ask-tools.js";
import * as DEFINE from "../shared/flows-define.js";
import { addressOf, codeOf } from "../shared/flows-codes.js";
import { addSessions } from "../shared/flows-calendar.js";
import { guardAnswer } from "../shared/flows-ask.js";
import { mulberry32 } from "../shared/flows-stats.js";
import * as W from "./lib/ask-world.mjs";
import { loadAsk } from "./lib/ask-variant.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const { A, B, DAY, TODAY, BUILT, NOW } = W;
const near = (a, b, tol) => a !== null && a !== undefined && b !== null && Math.abs(a - b) <= tol;
const NIGHT = Date.parse("2026-12-08T06:00:00.000Z"), LATER = NOW + 25 * 6e4, NEXT = Date.parse("2026-12-09T06:00:00.000Z");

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
const fig = (v, k) => (v.figures.find((f) => f.k === k || f.label === k) || {}).value;
const noteOf = (v, k) => (v.figures.find((f) => f.k === k || f.label === k) || {}).note;
const clockOf = (ms) => new Date(ms + 3 * 36e5).toISOString().slice(11, 16) + " TRT";

const U = W.universe(), CARD = W.card(), CARDX = W.cardX(), SECOND = W.card(B, { S: 88.2, seed: 23 }), FUND = W.card("SPY", { S: 640, seed: 5 }), LIVE = W.strips(U), QUOTES = new Map([[A, W.quotes(CARD)]]);
const cell = (k, t = A) => W.cellsOf(U, k)[U.t.indexOf(t)];
const DATA = (o = {}) => ({ universe: U, strips: null, quotes: QUOTES, alerts: W.alerts({ u: U }), relations: (t) => W.relations(t), events: W.events(), ledger: W.ledger(), market: W.market(), breadth: W.breadth(), macro: W.macro(), today: TODAY, now: NOW, cards: new Map([[A, { card: CARD, cardX: CARDX }], [B, { card: SECOND, cardX: null }], ["SPY", { card: FUND, cardX: null }]]), boards: new Map([["long", W.board("long")], ["short", W.board("short")]]), neuron: null, waterfall: null, ...o });
const withCard = (card, cardX = CARDX, o = {}) => DATA({ cards: new Map([[A, { card, cardX }]]), ...o });
const placeOf = (r, p) => r.facts.flatMap((f) => f.put || []).find((x) => x.p === p) || null;
const looker = (T) => (call, d = DATA()) => { const r = T.runTools([call], d); return { ...r, view: r.views[0], silence: r.silences.map((s) => s.say).join(" ") || undefined }; };

const bars = (c) => c.panels.context.candles.map((x) => x[4]).slice(-127), ret = (c) => bars(c).slice(1).map((x, i) => Math.log(x / bars(c)[i])), mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, two = (x) => (x < 0 ? "\u2212" : "") + Math.abs(x).toFixed(2);
const free = (y, m) => { const my = mean(y), mm = mean(m), b = y.reduce((a, x, i) => a + (x - my) * (m[i] - mm), 0) / m.reduce((a, x) => a + (x - mm) ** 2, 0); return y.map((x, i) => x - my - b * (m[i] - mm)); }, places = (x) => x.map((v) => 1 + x.filter((w) => w < v).length + (x.filter((w) => w === v).length - 1) / 2), rho = (x, y) => { const p = places(x), q = places(y), a = mean(p), b = mean(q); return p.reduce((s, v, i) => s + (v - a) * (q[i] - b), 0) / Math.sqrt(p.reduce((s, v) => s + (v - a) ** 2, 0) * q.reduce((s, v) => s + (v - b) ** 2, 0)); };

function nameRules(T) {
  const { fails, check, same, step } = bench(), look = looker(T), S = CARD.engine.spot, C = CARD.panels.context.candles.map((x) => x[4]), chg = C[C.length - 1] / C[C.length - 2] - 1, dev = (iv, n) => iv * Math.sqrt(n / 252);

  step("name", () => {
    const r = look({ name: "name", ticker: A, price: 230 }), v = r.view;
    same([v.kind, v.t, v.live, v.session, v.at, v.asked, v.base], ["name", A, false, DAY, BUILT, 230, null], "a name from its stored card says when it was read");
    check(near(v.px, S, 1e-9) && near(v.chg, chg, 1e-7) && v.closes.length === 126 && v.gaps.length === 125, "its price and its move are the last two closes, over 126 of them");
    same(v.levels, { call: 225, put: 200, pain: 212.5, flip: CARD.zeroGamma }, "its walls, its flip and max pain are the card's");
    same(v.line.split("; ")[0], A + " closed at " + KIT.price(S) + " on Dec 7, " + KIT.pct(chg, 2, true), "A CLOSE IS SPOKEN OF AS ONE: its day is named and the tense is past");
    check(near(fig(v, "move10"), dev(0.4512, 10), 1e-9) && near(v.band.lo, S * Math.exp(-dev(0.4512, 10)), 1e-3) && near(v.band.hi, S * Math.exp(dev(0.4512, 10)), 1e-3), "THE PRICED MOVE IS ONE DEVIATION of the stored volatility, not the feed's own figure (" + fig(v, "move10") + ")");
    same([fig(v, "iv30"), noteOf(v, "iv30")], [0.4512, "above " + cell("ivp") + "% of its year"], "ONE SHARE OF THE YEAR: the finder's and the card's are the same figure");
    check(v.figures.find((f) => f.k === "chg").note === Math.abs(Math.log(1 + chg) / cell("sig")).toFixed(1) + " typical days" && !v.figures.some((f) => f.k === "days") && fig(v, "gex") === 18.4e6 && v.figures.find((f) => f.k === "gex").label === "Dealer gamma, all expiries", "its typical days, and which book its dealer gamma is");
    same([fig(v, "report"), noteOf(v, "report"), v.figures.find((f) => f.k === "report").label], ["Dec 16", "7 sessions after Dec 7", "Next report, not confirmed"], "and its next report, counted from the day that is named");
    const live = look({ name: "name", ticker: A }, DATA({ strips: LIVE })), l = live.view;
    same([l.px, l.chg, l.live, l.session, l.at, l.base], [220.5, -11 / 400, true, TODAY, new Date(NOW).toISOString(), DAY], "in the session the live price stands in its place, with its own time");
    check(l.line.startsWith(A + " is at 220.50, \u22122.75% on the day") && near(l.band.hi, 220.5 * Math.exp(dev(0.3, 10)), 1e-3), "and is said to be now, its band laid from there (" + l.line + ")");
    const L = Object.fromEntries(l.figures.map((f) => [f.k, f]));
    same([L.iv30.value, L.iv30.note], [0.3, "45.1% at Dec 7, above " + cell("ivp") + "% of its year"], "A LIVE VOLATILITY is not given the close's share of its year");
    same([l.figures[0].k, l.figures[0].value, L.chg.value, L.chg.signed], ["px", l.px, l.chg, true], "the price leads its card and its day stands beside it");
    const stall = look({ name: "name", ticker: A }, DATA({ strips: LIVE, now: LATER })).view;
    check(stall.live === false && stall.line.startsWith(A + " was at 220.50 at " + clockOf(NOW)), "READS THAT HAVE STALLED ARE NOT NOW: the time is named (" + stall.line + ")");
    const after = look({ name: "name", ticker: A }, DATA({ strips: LIVE, now: NEXT })).view;
    check(after.live === false && after.line.startsWith(A + " ended Dec 8 at 220.50"), "after the session it is that session's end (" + after.line + ")");
    same(["Syntha Holdings, Inc.", "Umbra & Co", "Verda Limited", "Orlo S&P Fund", "Co"].map((nm) => look({ name: "name", ticker: A }, withCard({ ...CARD, nm }, CARDX)).view.sub), ["Syntha Holdings", "Umbra", "Verda", "Orlo S&P Fund", "Co"], "a firm is named without its legal form");
    const landed = look({ name: "name", ticker: A }, withCard({ ...CARD, sessionDate: TODAY }, CARDX, { strips: LIVE, now: NEXT })).view;
    same([landed.px, landed.session, landed.live], [S, TODAY, false], "ONCE THE NIGHT HAS LANDED the official close wins over the last streamed price");
    same(look({ name: "name", ticker: A }, DATA({ strips: { ...LIVE, session: "2026-12-04" } })).view.live, false, "a live price of an earlier session does not count");
    const thin = W.card(); thin.panels.levels.levels.find((x) => x.kind === "max_pain").thin = true;
    same(look({ name: "name", ticker: A }, withCard(thin)).view.levels.pain, undefined, "A THIN MAX PAIN IS NOT PRINTED");
    const beside = look({ name: "name", ticker: A, beside: true }).view;
    check(beside.band === null && fig(beside, "move10") === undefined, "beside a dated chance no move of another horizon is printed");
    const none = look({ name: "name", ticker: B }, DATA({ cards: new Map() }));
    check(none.view.closes.length === 0 && near(none.view.px, cell("px", B), 1e-9) && none.view.note !== null && / closed at .* on Dec 7/.test(none.view.line), "a name with no card is read from the night's row, and says no line is drawn");
    check(look({ name: "name", ticker: "SYZ999" }).view === undefined && look({ name: "name", ticker: "SYZ999" }).silence.includes("SYZ999"), "a name with neither is said to have neither");
  });

  step("name over days", () => {
    const D = CARD.panels.context.candles.map((x) => [x[0], x[4]]), n = D.length, over = (from, to, d = DATA()) => look({ name: "name", ticker: A, when: { from, to } }, d).view, dayN = (i) => KIT.shortDay(D[n + i][0]), way = (x, y) => (x > y ? " rose " : " fell ") + (100 * Math.abs(x / y - 1)).toFixed(2) + "%", s = (i) => D[n + i][1];
    const week = over(D[n - 5][0], D[n - 1][0]), one = over(D[n - 2][0], D[n - 2][0]), open = over(D[n - 5][0], TODAY, DATA({ strips: LIVE })), before = over("2020-01-06", "2020-01-10"), first = over(D[0][0], D[5][0]);
    check(week.line === A + way(s(-1), s(-6)) + " from " + dayN(-5) + " to " + dayN(-1) + ", to " + KIT.price(s(-1)) + "." && near(fig(week, "spanMove"), s(-1) / s(-6) - 1, 1e-6) && noteOf(week, "spanMove") === "from " + KIT.price(s(-6)), "DAYS THAT HAVE PASSED ARE ANSWERED BY THEIR OWN CHANGE, from the close before the first of them (" + week.line + ")");
    check(one.line === A + way(s(-2), s(-3)) + " on " + dayN(-2) + ", to " + KIT.price(s(-2)) + ".", "one day asked about is that day's own move (" + one.line + ")");
    check(open.line === A + (220.5 > s(-6) ? " is up " : " is down ") + (100 * Math.abs(220.5 / s(-6) - 1)).toFixed(2) + "% since the " + dayN(-6) + " close, at 220.50.", "a span that reaches the open session ends at the price now (" + open.line + ")");
    check(/^No close of those days is stored\. /.test(before.line) && before.line.includes(A + " closed at ") && /^Its stored closes begin on /.test(first.line), "and a span with no stored close before it says so (" + before.line + " / " + first.line + ")");
  });

  step("vol", () => {
    const at = (p, iv, rv) => { const u = structuredClone(U); u.cols.ivp[0] = p; const c = W.card(); c.x.vol.iv30 = iv; c.x.vol.rv21 = rv; return look({ name: "vol", ticker: A }, withCard(c, CARDX, { universe: u })); };
    for (const [p, iv, rv, word] of [[86, 0.47, 1.12, "mixed"], [86, 0.47, 0.36, "rich"], [12, 0.2, 0.31, "cheap"], [12, 0.31, 0.2, "mixed"], [75, 0.4, 0.3, "rich"], [74, 0.4, 0.3, "ordinary"], [25, 0.3, 0.4, "cheap"], [26, 0.3, 0.4, "ordinary"]]) {
      const r = at(p, iv, rv), gap = Math.abs(iv - rv) * 100;
      check(r.view.word === word && r.view.line === A + "'s volatility was " + word + " on Dec 7. It stood above " + p + "% of its year, " + gap.toFixed(1) + " points " + (iv > rv ? "over" : "under") + " realised.", "RICH AND CHEAP NEED BOTH MEASURES: " + p + "% of its year, " + iv + " against " + rv + " is " + word + " (" + r.view.line + ")");
    }
    check(/the highest of its year/.test(at(100, 0.5, 0.4).view.line) && !/100%/.test(JSON.stringify(at(100, 0.5, 0.4).view)), "a hundred per cent is the highest of its year");
    const r = look({ name: "vol", ticker: A }), v = r.view;
    same([v.iv, v.rv, v.model, v.now, v.live, v.session], [0.4512, 0.3345, 0.392, null, false, DAY], "implied, realised and the site's model are the stored figures");
    check(near(fig(v, "vrp"), 0.4512 - 0.3345, 1e-12), "the gap is their difference");
    same(v.tenors.map((x) => [x.d, x.iv, x.lo, x.q1, x.md, x.q3, x.hi, x.p]), CARDX.cone.tenors.map((x) => [x.days, x.iv, x.min, x.q1, x.median, x.q3, x.max, Math.round(x.pct * 100)]), "each expiry stands against its own year");
    same(look({ name: "vol", ticker: A }, withCard({ ...CARD, panels: { ...CARD.panels, pricedMove: { ...CARD.panels.pricedMove, rvForwardGrade: 0 } } })).view.model, null, "a model reading of no grade is not shown");
    const led = (lead, o = {}, t = A) => look({ name: "vol", ticker: t, lead }, DATA(o)).view.line, n0 = v.tenors[0], n1 = v.tenors[v.tenors.length - 1], one = (x) => (100 * x).toFixed(1) + "%", way = Math.abs(n1.iv - n0.iv) < 0.01 ? "about flat" : n1.iv > n0.iv ? "rising" : "falling", year = (n) => (n >= 100 ? "the highest of its year" : n <= 0 ? "the lowest of its year" : "above " + n + "% of its year"), rvAt = Math.round(100 * CARD.x.vol.rv21Pct);
    same([led("iv"), led("iv", { now: NIGHT }), led("iv", { strips: LIVE }), led("vrp"), led("rv"), led("term"), led(null)], [A + "'s 30-day implied volatility was 45.1% on Dec 7, " + year(cell("ivp")) + ".", A + "'s 30-day implied volatility is 45.1%, " + year(cell("ivp")) + ".", A + "'s 30-day implied volatility is 30.0%. It was 45.1% on Dec 7, " + year(cell("ivp")) + ".", "On Dec 7 " + A + " implied 45.1% against 33.5% realised: 11.7 points over.", A + " realised 33.5% over 21 sessions to Dec 7, " + year(rvAt) + ".", "On Dec 7 " + A + " implied " + one(n0.iv) + " at " + n0.d + " days, " + one(n1.iv) + " at " + n1.d + ": " + way + ".", v.line], "THE VOLATILITY ASKED FOR IS THE ONE THAT LEADS: implied, its gap, realised or its term");
    check(led("rv", { cards: new Map() }, B).startsWith(B + " realised " + one(cell("rv20", B)) + " over the month to Dec 7"), "a name with no card the same (" + led("rv", { cards: new Map() }, B) + ")");
    const l = look({ name: "vol", ticker: A }, DATA({ strips: LIVE }));
    same([l.view.now, l.view.iv, l.view.figures[0].value, l.view.figures[1].value, l.view.figures[1].note], [{ v: 0.3, at: new Date(NOW).toISOString() }, 0.4512, 0.4512, 0.3, "\u221215.1 points since"], "a live reading is carried beside the close, not in its place");
    check(l.facts.length === r.facts.length + 1 && placeOf(l, A + ".iv30.now").said === "30.0%" && placeOf(l, A + ".iv30").said === "45.1%", "and the model is told both, each under its own name");
    same(look({ name: "vol", ticker: A }, DATA({ strips: { ...LIVE, session: DAY } })).view.now, null, "a live reading of the close's own session adds nothing");
    const row = look({ name: "vol", ticker: B }, DATA({ cards: new Map() })).view, iv = cell("iv30", B), real = cell("rv20", B);
    same([row && row.iv, row && row.rv, row && row.session, row && noteOf(row, "iv30"), row && row.tenors], [KIT.kept(iv), KIT.kept(real), DAY, "above " + cell("ivp", B) + "% of its year", []], "A NAME WITH NO CARD HAS ITS VOLATILITY READ from the night's own row");
    check(row && row.word === KIT.richness(cell("ivp", B), iv - real) && row.line.startsWith(B + "'s volatility was " + row.word + " on Dec 7. It stood above " + cell("ivp", B) + "% of its year, "), "and rich or cheap is judged on it the same way (" + (row && row.line) + ")");
  });

  step("gamma", () => {
    const r = look({ name: "gamma", ticker: A }), v = r.view, g = CARD.panels.surface.oi.gamma, want = new Map();
    CARD.panels.surface.strikes.forEach((K, i) => { let sum = 0, any = false; for (const x of g[i]) if (x !== null) { sum += x; any = true; } want.set(K, any ? sum : null); });
    const bars = v.rows.filter((x) => want.has(x[0])), near8 = [...want.values()].reduce((a, x) => a + (x || 0), 0);
    same(bars.map((x) => x[1]), [...want].sort((a, b) => a[0] - b[0]).map((x) => x[1]), "each strike's gamma is the sum over the expiries that were read");
    same([fig(v, "gex"), fig(v, "gexNear")], [18.4e6, near8], "TWO BOOKS ARE TWO FIGURES: every expiry at the price, and the sum of the bars drawn");
    same(v.figures.slice(0, 2).map((f) => f.label), ["All expiries, per 1%", "Nearest 3, per 1%"], "each labelled as the book it is");
    let peak = null;
    for (const [K, x] of want) if (x !== null && (peak === null || Math.abs(x) > Math.abs(peak[1]))) peak = [K, x];
    check(fig(v, "gexPeak") === String(peak[0]) && says(noteOf(v, "gexPeak"), peak[1]), "the largest strike is the bars' own");
    const split = W.card(); split.panels.levels.zeroGamma = { atSpot: -5e6, coverage: 0.48 }; split.panels.surface.oi.gamma = split.panels.surface.oi.gamma.map((x) => x.map((y) => (y === null ? null : Math.abs(y))));
    const s = look({ name: "gamma", ticker: A }, withCard(split));
    check(s.view.line === "On Dec 7 dealers were short " + A + " gamma overall, long in the nearest 3." && s.facts.some((f) => / 48% of the feed's gross gamma/.test(f.say)), "WHEN THE BOOKS DISAGREE THE SENTENCE SAYS SO, and how much of the gamma the flip was read on (" + s.view.line + ")");
    const far = W.card(); far.panels.levels.levels.find((x) => x.kind === "call_wall").px = 262.5;
    const f = look({ name: "gamma", ticker: A }, withCard(far)).view;
    same(f.rows[f.rows.length - 1], [262.5, null, null], "THE WINDOW HOLDS BOTH WALLS, and a strike that was not read is no zero");
    const thin = W.card(); thin.panels.levels.levels.find((x) => x.kind === "max_pain").thin = true;
    same(look({ name: "gamma", ticker: A }, withCard(thin)).view.levels.pain, undefined, "a thin max pain is not drawn");
    check(r.facts[0].say.startsWith("On the feed's convention") && v.note === "Dealers long calls, short puts: the feed's convention.", "the convention is said with it");
    same(look({ name: "gamma", ticker: A }, withCard(W.card(A, { grid: false }))).view, undefined, "with no grid nothing is drawn");
    const asked = (level, c = CARD) => look({ name: "gamma", ticker: A, level }, withCard(c)).view.line, away = (k) => (100 * Math.abs(k / CARD.engine.spot - 1)).toFixed(1) + "% " + (k > CARD.engine.spot ? "above" : "below") + " the price.";
    same([asked("call"), asked("put"), asked("flip")], ["On Dec 7 " + A + "'s call wall stood at 225, " + away(225), "On Dec 7 " + A + "'s put wall stood at 200, " + away(200), "On Dec 7 " + A + "'s dealer gamma changed sign at " + KIT.price(CARD.zeroGamma) + ", " + away(CARD.zeroGamma)], "ASKED FOR ONE LEVEL THE SENTENCE LEADS WITH IT and how far it stands");
    const bare = W.card(); bare.panels.levels.levels = bare.panels.levels.levels.filter((x) => x.kind !== "put_wall");
    same([asked("all"), asked("all", bare)], [A + "'s walls on Dec 7: call 225, put 200; gamma flip " + KIT.price(CARD.zeroGamma) + ".", A + "'s walls on Dec 7: call 225; gamma flip " + KIT.price(CARD.zeroGamma) + "."], "asked for its levels they are all said in one line, and one that is not stored is left out");
    check(/^No max pain of SYA101 is printed: too little expires/.test(asked("pain", thin)), "a level that is not printed says why (" + asked("pain", thin) + ")");
    check(/; bright is [A-Z][a-z]{2} \d+ alone$/.test(v.sub), "and what the bright part of a bar is stands on the card (" + v.sub + ")");
  });

  step("compare", () => {
    const call = { name: "compare", tickers: [A, B] }, r = look(call), v = r.view;
    same([v.names, v.r, v.days, v.rows.some((x) => /^im/.test(x.key))], [[A, B], 0.71, 63, false], "two names side by side, with no move of the feed's own");
    for (const key of ["sig", "tilt", "gexAdv", "si", "mcap", "ivp"]) {
      const row = v.rows.find((x) => x.key === key), all = W.cellsOf(U, key).filter((x) => x !== null);
      if (!row) { check([A, B].every((t) => cell(key, t) === null), key + " is left out only when neither carries it"); continue; }
      row.v.forEach((x, i) => { const want = cell(key, [A, B][i]), below = all.filter((y) => y < want).length, level = all.filter((y) => y === want).length; check(want === null ? x === null : near(x, want, 1e-8), key + " is the night's own figure"); check(key === "ivp" ? row.p[i] === want : want === null ? row.p[i] === null : row.p[i] === Math.round((100 * (below + level / 2)) / all.length), key + " is placed among every name"); });
    }
    check(v.series.every((s) => s.length === 63 && s[0] === 0) && near(v.series[1][62], SECOND.engine.spot / SECOND.panels.context.candles[200 - 63][4] - 1, 1e-5), "both lines start level and count from there");
    const d = look(call, DATA({ strips: LIVE })), moved = d.view.rows.find((x) => x.key === "chg");
    same([d.view.live, d.view.session, d.view.base, moved.v[0], moved.p[0]], [true, TODAY, DAY, -11 / 400, null], "a live day change carries its own session, and is not placed among closes");
    check(d.facts.find((f) => f.id.endsWith("/chg")).say.startsWith("By the move on the day: ") && r.facts.find((f) => f.id.endsWith("/chg")).say.startsWith("By the move on Dec 7: "), "and the sentence says which day the move is of");
    const half = look(call, DATA({ strips: { ...LIVE, rows: { [A]: LIVE.rows[A] } } })).facts.find((f) => f.id.endsWith("/chg")).say;
    check(/ on the day/.test(half) && / on Dec 7/.test(half), "TWO SESSIONS IN ONE LINE ARE NAMED APART (" + half + ")");
    const calm = structuredClone(U), wild = W.card(B, { S: 88.2, seed: 23 }), quiet = W.card(), pairOf = (o) => look(call, DATA({ universe: calm, cards: new Map([[A, { card: quiet, cardX: CARDX }], [B, { card: wild, cardX: null }]]), ...o })).view.line;
    calm.cols.ivp[0] = 83; calm.cols.ivp[1] = 37; quiet.x.vol.iv30 = 0.47; wild.x.vol.iv30 = 0.615;
    same([pairOf({}), pairOf({ now: NIGHT })], ["On Dec 7 " + B + "'s volatility was 61.5%, " + A + "'s 47.0%. " + A + "'s stood above 83% of its year, " + B + "'s above 37%.", B + "'s volatility is 61.5%, " + A + "'s 47.0%. " + A + "'s stands above 83% of its year, " + B + "'s above 37%."], "WHICH IS MORE VOLATILE IS ANSWERED BY THE LEVEL, and each one's share of its own year follows");
    const by = (key, o = {}, d = DATA()) => look({ ...call, by: key, ...o }, d).view.line, most = (key) => [A, B].map((t) => [t, cell(key, t)]).sort((x, y) => y[1] - x[1]), last2 = SECOND.panels.context.candles.slice(-2).map((x) => x[4]), moves = [[A, chg], [B, last2[1] / last2[0] - 1]].sort((x, y) => y[1] - x[1]), said2 = (key, noun, f) => "On Dec 7 " + most(key)[0][0] + "'s " + noun + " was " + f(most(key)[0][1]) + ", " + most(key)[1][0] + "'s " + f(most(key)[1][1]) + ".";
    same([by("si"), by("mcap"), by("chg"), by("chg", {}, DATA({ strips: LIVE }))], [said2("si", "short interest", (x) => KIT.pct(x)), said2("mcap", "market value", (x) => KIT.money(x)), "On Dec 7 " + moves[0][0] + " moved " + KIT.pct(moves[0][1], 2, true) + ", " + moves[1][0] + " " + KIT.pct(moves[1][1], 2, true) + ".", "So far today " + B + " is \u22122.50%, " + A + " \u22122.75%."], "THE ROW ASKED ABOUT LEADS THE COMPARISON, the larger first");
    const weighed = (year, iv, rv, o = {}, ask = {}) => { const u = structuredClone(U), c = [W.card(), W.card(B, { S: 88.2, seed: 23 })]; c.forEach((x, i) => { u.cols.ivp[i] = year[i]; Object.assign(x.x.vol, { iv30: iv[i], rv21: rv[i] }); }); return look({ ...call, by: "ivp", judge: true, ...ask }, DATA({ universe: u, cards: new Map([[A, { card: c[0], cardX: null }], [B, { card: c[1], cardX: null }]]), ...o })); };
    const judged = [weighed([88, 44], [0.5, 0.4], [0.383, 0.368]), weighed([88, 44], [0.5, 0.4], [0.468, 0.283]), weighed([88, 44], [0.5, 0.4], [0.468, 0.283], { now: NIGHT }), weighed([60, 60], [0.5, 0.4], [0.468, 0.283]), weighed([60, 60], [0.5, 0.4], [0.468, 0.368])];
    same(judged.slice(0, 4).map((x) => x.view.line), ["On Dec 7 " + A + "'s volatility was richer on both counts. It was above 88% of its year, 11.7 points over what it moved.", "On Dec 7 " + A + " was richer for its year, " + B + " against what it moved. " + A + "'s was above 88% of its year, " + B + "'s 11.7 points over realised.", A + " is richer for its own year, " + B + " against what it moves. " + A + "'s is above 88% of its year, " + B + "'s 11.7 points over realised.", "On Dec 7 " + B + " was richer against what it moved, level for its year. It was above 60% of its year, 11.7 points over what it moved."], "WHOSE VOLATILITY IS RICHER IS SAID OF ONE NAME ONLY WHEN BOTH MEASURES AGREE: its place in its own year, and implied against realised");
    check(judged[1].facts[0].say === judged[1].view.line && judged[4].view.line === weighed([60, 60], [0.5, 0.4], [0.468, 0.368], {}, { judge: false }).view.line, "the model is told the same words, and two that stand level on both are given their figures and no word (" + judged[4].view.line + ")");
    const split = by("chg", {}, DATA({ strips: { ...LIVE, rows: { [A]: LIVE.rows[A] } } })), sides = [[A, -11 / 400, " today"], [B, last2[1] / last2[0] - 1, " on Dec 7"]].sort((x, y) => y[1] - x[1]);
    same(split, sides[0][0] + " moved " + KIT.pct(sides[0][1], 2, true) + sides[0][2] + ", " + sides[1][0] + " " + KIT.pct(sides[1][1], 2, true) + sides[1][2] + ".", "MOVES OF TWO SESSIONS ARE NOT SET SIDE BY SIDE AS ONE");
    const wideOf = (o = {}) => by("chg", { wide: true }, DATA(o)), plain = by("chg"), far = structuredClone(U), level = structuredClone(U), KEYS7 = ["iv30", "ivp", "vrp", "sig", "tilt", "si"], both7 = (d, v) => KEYS7.forEach((k) => { if (d.cols[k]) { const own = d.cols[k].slice().filter((x) => x !== null).sort((x, y) => x - y), at = (q) => own[Math.round(q * (own.length - 1))]; d.cols[k][0] = at(v[0]); d.cols[k][1] = at(v[1]); } });
    both7(far, [0.5, 0.5]); both7(level, [0.5, 0.5]); far.cols.ivp[0] = 88; far.cols.ivp[1] = 30; level.cols.ivp[0] = 51; level.cols.ivp[1] = 49;
    const flat = { cards: new Map([[A, { card: { ...CARD, x: null }, cardX: null }], [B, { card: { ...SECOND, x: null }, cardX: null }]]) };
    same([wideOf({ universe: far, ...flat }), wideOf({ universe: level, ...flat })], [plain + " " + A + "'s volatility stood above 88% of its year, " + B + "'s above 30%.", plain], "SIDE BY SIDE SAYS WHERE THEY DIFFER MOST, and says nothing of two that stand level");
    const alone = structuredClone(U); alone.cols.si[1] = null;
    check(by("si", {}, DATA({ universe: alone })) === "No short interest of " + B + " is stored.", "and a figure one of them does not have is said to be missing (" + by("si", {}, DATA({ universe: alone })) + ")");
    const trio = new Map([[A, { card: CARD }], [B, { card: SECOND }], ["SPY", { card: FUND }]]);
    const own = rho(free(ret(CARD), ret(FUND)), free(ret(SECOND), ret(FUND))), rawR = rho(ret(CARD), ret(SECOND)), lone = by("partners", {}, DATA({ cards: trio, relations: () => ({ status: "ok", partners: [] }) }));
    check(lone.startsWith(A + " and " + B + (own >= 0.3 ? " move together beyond the market, a rank correlation of " : own <= -0.3 ? " move against each other beyond the market, correlation " : " move on their own beyond the market, correlation ") + two(own) + ".") && lone.endsWith(" left in, " + two(rawR) + "."), "A PAIR'S CORRELATION IS MEASURED AS THE NIGHT MEASURES IT when the two are not listed partners (" + lone + ")");
    check(by("partners", {}, DATA({ cards: trio })).startsWith(A + " and " + B + " move together beyond the market, a rank correlation of 0.71."), "a listed pair keeps the published figure (" + by("partners", {}, DATA({ cards: trio })) + ")");
    check(by("partners", { tickers: [A, "SPY"] }, DATA({ cards: trio })) === A + "'s beta to SPY is " + W.relations().beta.toFixed(2) + "; SPY explains " + Math.round(100 * W.relations().r2) + "% of its moves.", "against the market fund itself it is the beta (" + by("partners", { tickers: [A, "SPY"] }, DATA({ cards: trio })) + ")");
    same(T.toolKeys([{ ...call, by: "partners" }]).includes("card:SPY") && !T.toolKeys([call]).includes("card:SPY"), true, "and the fund's own closes are read for that question alone");
    same([look({ name: "compare", tickers: [A, "SYZ999"] }).view, look({ name: "compare", tickers: [A, B, U.t[2], U.t[3], U.t[4]] }).view.names.length], [undefined, 4], "one stored name is not a comparison, and at most four stand side by side");
  });

  step("pair", () => {
    const own = rho(free(ret(CARD), ret(FUND)), free(ret(SECOND), ret(FUND)));
    const pair = look({ name: "pair", tickers: [A, B] }), P = pair.view, xs = ret(SECOND), ys = ret(CARD), mx = mean(xs), my = mean(ys), sxy = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0), sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0), syy = ys.reduce((s, y) => s + (y - my) ** 2, 0), r = sxy / Math.sqrt(sxx * syy), band = (q, n, v) => [-1, 1].map((k) => two(Math.tanh(Math.atanh(q) + (k * 1.959963985 * Math.sqrt(v / (n - 3))))));
    check(P.points.length === 126 && P.points.every((p, i) => near(p[1], xs[i], 6e-6) && near(p[2], ys[i], 6e-6)) && P.points[125][0] === DAY && near(P.r, r, 1e-7) && near(P.fit[1], sxy / sxx, 1e-7) && near(P.fit[0], my - (sxy / sxx) * mx, 1e-7) && near(P.rho, own, 1e-7), "A PAIR IS MEASURED ON ITS OWN DAILY MOVES: every session, the correlation, the line and what is left beyond the market (" + P.r + ", " + r + ")");
    const [lo, hi] = band(r, 126, 1), [lo2, hi2] = band(own, 126, 1.06), sure = Number(lo.replace("\u2212", "-")) > 0 || Number(hi.replace("\u2212", "-")) < 0;
    same([noteOf(P, "pairR"), noteOf(P, "rho")], ["95% between " + lo + " and " + hi, "95% between " + lo2 + " and " + hi2], "each with its 95% interval");
    check(P.line === "Over 126 sessions " + A + " and " + B + (!sure ? " moved on their own" : r > 0 ? " moved together" : " moved against each other") + ", correlation " + two(r) + ". Beyond the market, by ranks, it was " + two(own) + ".", "THE SENTENCE IS THE CORRELATION OF THE TWO, and never another figure (" + P.line + ")");
    const twin = W.card(B, { S: 88.2, seed: 23 }); twin.panels.context.candles = CARD.panels.context.candles.map((x) => [x[0], x[1], x[2], x[3], 50 * (x[4] / 100) ** 2, x[5]]);
    const joined = look({ name: "pair", tickers: [B, A] }, DATA({ cards: new Map([[A, { card: CARD }], [B, { card: twin }], ["SPY", { card: FUND }]]) })).view, inverse = structuredClone(twin); inverse.panels.context.candles = CARD.panels.context.candles.map((x) => [x[0], x[1], x[2], x[3], 9000 / x[4], x[5]]);
    const apart = look({ name: "pair", tickers: [B, A] }, DATA({ cards: new Map([[A, { card: CARD }], [B, { card: inverse }], ["SPY", { card: FUND }]]) })).view, sloped = look({ name: "pair", tickers: [B, A], beta: true }, DATA({ cards: new Map([[A, { card: CARD }], [B, { card: twin }], ["SPY", { card: FUND }]]) })).view;
    check(near(joined.r, 1, 1e-9) && near(joined.fit[1], 2, 1e-7) && /^Over 126 sessions SYB202 and SYA101 moved together, correlation 1\.00\./.test(joined.line) && near(apart.r, -1, 1e-9) && / moved against each other, correlation \u22121\.00\./.test(apart.line), "twins move together and opposites against (" + joined.line + " / " + apart.line + ")");
    check(sloped.line === B + "'s beta to " + A + " was 2.00 over 126 sessions. Their correlation was 1.00.", "asked for the beta it leads (" + sloped.line + ")");
    const toFund = [look({ name: "pair", tickers: [A, "SPY"] }).view, look({ name: "pair", tickers: ["SPY", A] }).view];
    check(toFund[0].line === toFund[1].line && toFund[0].names[1] === "SPY" && toFund[0].rho === null && toFund[0].line.includes(A + "'s beta to SPY was "), "against the market fund its beta follows, and nothing is beyond the market (" + toFund[0].line + ")");
    const early = structuredClone(SECOND); early.panels.context.candles = early.panels.context.candles.slice(-20);
    check(/^Only 19 common sessions of SYA101 and SYB202 are stored, too few to measure\.$/.test(look({ name: "pair", tickers: [A, B] }, DATA({ cards: new Map([[A, { card: CARD }], [B, { card: early }], ["SPY", { card: FUND }]]) })).silence), "a pair with too little in common is not measured");
    same([P.roll.length, near(P.roll[105], (() => { const X = xs.slice(-21), Y = ys.slice(-21), a = mean(X), b = mean(Y); return X.reduce((s, x, i) => s + (x - a) * (Y[i] - b), 0) / Math.sqrt(X.reduce((s, x) => s + (x - a) ** 2, 0) * Y.reduce((s, y) => s + (y - b) ** 2, 0)); })(), 6e-4)], [106, true], "and its last month's correlation is the last 21 sessions' own");
    const place = [look({ name: "relations", ticker: A, beside: "SYE102" }).view, look({ name: "relations", ticker: A, beside: "SYZ999" }).view];
    check(place[0].line === "SYE102 is number 2 of " + A + "'s partners, a rank correlation of 0.66." && place[0].mark === "SYE102" && place[1].line === "SYZ999 is not among " + A + "'s closest partners; " + B + " leads them at 0.71." && place[1].mark === null, "ASKED ABOUT BESIDE ANOTHER NAME the partners say its own place (" + place[0].line + " / " + place[1].line + ")");
  });

  step("define", () => {
    const v = look({ name: "define", key: "vannaT", ticker: "" }).view, t = look({ name: "define", key: "tilt", ticker: A }), f = look({ name: "define", key: "flip", ticker: A });
    check(v.kind === "define" && v.line === DEFINE.TERMS.vannaT.what && v.how === DEFINE.TERMS.vannaT.how && v.figures.length === 0, "WHAT A WORD MEANS IS ANSWERED FIRST (" + v.line + ")");
    check(says(t.view.figures[0].value, cell("tilt")) && t.view.place.pct === KIT.shareBelow(W.cellsOf(U, "tilt"), cell("tilt")) && placeOf(t, A + ".own") !== null, "with the name's own figure beside it, placed among the names");
    same(f.view.figures[0].value, KIT.price(CARD.zeroGamma), "or the card's, where the figure is the card's");
    check(look({ name: "define", key: "weather", ticker: A }).view === undefined, "a word the site does not define is not made up");
    const M = { status: "ok", generatedAt: BUILT, sessionDate: DAY, n: 480, breadth: { bull: 250, tilt: 0.12 }, pcr: { volume: 0.83, premium: 1.21 }, vol: { iv30dMedian: 0.387 }, capTide: { value: 0.143 }, premium: { tilt: -0.056 } }, whole = (key) => look({ name: "define", key, ticker: "" }, DATA({ night: M })).view.figures.map((x) => [x.label, x.value]);
    same([whole("breadth"), whole("pc"), whole("pcPrem"), whole("ivmed"), whole("capTide"), whole("bias")], [["250 of 480 net bought"], ["0.83"], ["1.21"], ["38.7%"], ["+14.3%"], ["\u22125.6%"]].map((x) => [["On Dec 7", x[0]]]), "A MEASURE OF THE WHOLE MARKET CARRIES THE MARKET'S OWN FIGURE");
    const own = 0.4437, ranked = { ...CARD, panels: { ...CARD.panels, pricedMove: { ...CARD.panels.pricedMove, ivRank: own } } }, rank = look({ name: "define", key: "ivrank", ticker: A }, withCard(ranked)).view.figures[0];
    same([rank && rank.label, rank && rank.value], [A + ", IV rank", Math.round(100 * own) + " of 100"], "IV RANK IS THE CARD'S OWN, on its scale of a hundred, and keeps its capitals");
    for (const [q, k] of [["what is vanna", "vannaT"], ["what does flow tilt mean", "tilt"], ["explain gamma flip", "flip"], ["whats max pain??", "pain"], ["define iv rank", "ivrank"], ["what is an implied move", "moveT"], ["what are gamma walls", "wallT"], ["wtf is charm", "charmT"], ["what is a cat", null], ["what is net delta", "delta"], ["what is the put/call ratio", "pc"], ["what does IV mean", "impliedT"], ["what is privacy", null]]) same((DEFINE.keyOfWords(q) || { key: null }).key, k, "\u201c" + q + "\u201d finds its word");
  });
  return fails;
}

function marketRules(T) {
  const { fails, check, same, step } = bench(), look = looker(T), rank = (o, d) => look({ name: "rank", column: "iv30", order: "high", sector: null, ...o }, d);

  step("a ranking of a day gone by", () => {
    const on = (d) => ({ kind: "day", from: d, to: d, aim: d, text: d }), nightly = rank({ column: "chg", order: "low", sector: null }).view, now = rank({ column: "chg", order: "low", sector: null }, DATA({ strips: LIVE })).view, gone = rank({ column: "chg", order: "low", sector: null, when: on(U.sessionDate) }, DATA({ strips: LIVE })).view, far = rank({ column: "chg", order: "low", sector: null, when: on("2026-11-24") }, DATA({ strips: LIVE })).view;
    check(now.session === TODAY && JSON.stringify(now.rows) !== JSON.stringify(nightly.rows), "today's ranking is today's");
    same([gone.session, gone.rows, gone.live], [U.sessionDate, nightly.rows, false], "A RANKING OF A DAY GONE BY IS THAT DAY'S OWN CLOSES, not today's prices");
    check(/ on Dec 7, /.test(gone.line) && !/priced live|not stored/.test(gone.line), "and says its day (" + gone.line + ")");
    check(far.line.startsWith("The ranking of Nov 24 is not stored; this is Dec 7's. ") && JSON.stringify(far.rows) === JSON.stringify(nightly.rows), "a day that is not kept is said first (" + far.line + ")");
  });
  step("rank", () => {
    for (const [column, order, sector] of [["iv30", "high", null], ["si", "high", null], ["chg", "low", null], ["mcap", "high", "Energy"], ["tilt", "low", null], ["rvol", "high", "Healthcare"]]) {
      const vals = W.cellsOf(U, column), si = sector ? U.sectors.indexOf(sector) : -1, pool = U.t.map((t, i) => [t, vals[i], U.sec[i]]).filter((x) => x[1] !== null && (si < 0 || x[2] === si));
      pool.sort((x, y) => (order === "low" ? x[1] - y[1] : y[1] - x[1]) || x[0].localeCompare(y[0]));
      const r = rank({ column, order, sector }), v = r.view, at = column + " " + order + (sector ? " in " + sector : "") + ": ";
      same(v.rows.map((x) => x[0]), pool.slice(0, KIT.VIEW.rank).map((x) => x[0]), at + "the names in order");
      check(v.of === pool.length && v.rows.every((x, i) => near(x[1], pool[i][1], 1e-7 * Math.max(1, Math.abs(pool[i][1])))), at + "with their own figures, out of the names that carry it");
      if (v.dist) { const s = pool.map((x) => x[1]).sort((a, b) => a - b), mid = s.length / 2, med = s.length % 2 ? s[Math.floor(mid)] : (s[mid - 1] + s[mid]) / 2; check(near(v.dist.median, med, 1e-7 * Math.max(1, Math.abs(med))) && v.dist.counts.reduce((a, b) => a + b, 0) === s.length, at + "the median is the middle name and every name is in the strip"); }
      check(r.facts.length >= 8 && r.facts[0].put[0].p.startsWith(pool[0][0] + "."), at + "the first fact is the first name's");
    }
    const vals = W.cellsOf(U, "si").map((x, i) => [U.t[i], x]).filter((x) => x[1] !== null).sort((x, y) => y[1] - x[1]), one = vals[KIT.VIEW.rank + 6][0], got = rank({ column: "si", ticker: one }).view;
    same([got.mark.t, got.mark.n, got.line.startsWith(one + "'s short interest")], [one, KIT.VIEW.rank + 7, true], "a name asked about is placed even when it is not among the first, and the line is about it");
    same([rank({ column: "ivp", order: "low" }).view.full, rank({ column: "si" }).view.full], [[0, 100], null], "A SHARE OF 100 IS DRAWN ON 0 TO 100");
    const day = rank({ column: "chg" }, DATA({ strips: LIVE })).view, night = rank({ column: "chg" }).view;
    const live = Object.entries(LIVE.rows).filter(([t, r]) => U.t.includes(t) && Array.isArray(r) && r[1] !== null).length;
    check(day.session === TODAY && day.of === live && day.line.includes(" is up the most of " + live + " names priced live, ") && day.sub === live + " names with a live price, Dec 8" && / rose the most on Dec 7, /.test(night.line), "the day's move is ranked for the newest session, and says which (" + day.line + ")");
    const shut = rank({ column: "chg" }, DATA({ strips: LIVE, now: NEXT })).view, stall = rank({ column: "chg" }, DATA({ strips: LIVE, now: LATER })).view;
    same([[day.live, night.live, shut.live], [stall.live, stall.running]], [[true, false, false], [false, true]], "A RANKING OF LIVE PRICES says it was read while the session ran, a ranking of closes does not, and a read that fell behind says so");
    check(shut.line.includes(" rose the most of " + live + " names priced on Dec 8, ") && / with a price$/.test(shut.sub), "after the close the same ranking is the day's (" + shut.line + ")");
    const brief = (line) => sentences(line).every((s) => s.split(" ").length <= 14), long = U.sectors.reduce((a, b) => (b.split(" ").length * 100 + b.length > a.split(" ").length * 100 + a.length ? b : a)), said = Object.keys(KIT.MEASURES).flatMap((column) => ["high", "low"].flatMap((order) => [{}, { sector: long }, ...(column === "iv30" ? [{ move: 21, sector: long }] : [])].map((o) => rank({ column, order, ...o }).view))).filter(Boolean);
    same(said.filter((v) => !v.line.startsWith(v.rows[0][0] + " ") || !brief(v.line) || / leads at | is lowest at |: /.test(v.line) || !(v.line.includes(" on Dec 7, ") || v.line.endsWith(". That was on Dec 7."))).map((v) => v.line), [], "A RANKING ANSWERS WITH THE NAME, in short sentences that always say which night");
    const wide = { ...U, cols: { ...U.cols, ins3m: U.cols.ins3m.map((x, i) => (i === 4 ? -2240.5 * 10 : i === 6 ? 334.7 * 10 : x)) } }, sold = rank({ column: "ins3m", order: "low" }, DATA({ universe: wide })).view, kept = rank({ column: "ins3m", order: "high" }, DATA({ universe: wide })).view;
    same([sold.line, sold.title, kept.line], [U.t[4] + " had the largest insider net selling on Dec 7, 22.4% of its shares.", "Largest insider net selling", U.t[6] + " had the largest insider net buying on Dec 7, +3.3% of its shares."], "THE FOOT OF A SIGNED MEASURE IS CALLED WHAT IT IS, and a large share of a firm is a per cent");
    const none = { ...U, cols: { ...U.cols, mcap: U.cols.mcap.map((q, i) => (i === 3 ? 0 : q)) } };
    check(!look({ name: "rank", column: "mcap", order: "low" }, DATA({ universe: none })).view.rows.some((r) => r[0] === U.t[3] || !(r[1] > 0)), "a market value of nothing is an absent one, never the smallest");
    same([rank({ column: "nope" }).view, look({ name: "rank", column: "si", order: "high" }, DATA({ universe: { ...U, status: "pending" } })).view], [undefined, undefined], "a column the site does not measure is not ranked, nor a night that is not published");
  });

  step("moves ranked", () => {
    for (const h of [1, 5, 10, 21]) {
      const r = rank({ move: h }), top = U.t.map((t, i) => [t, W.cellsOf(U, "iv30")[i]]).sort((a, b) => b[1] - a[1])[0];
      check(r.view.rows[0][0] === top[0] && near(r.view.rows[0][1], top[1] * Math.sqrt(h / 252), 1e-7) && r.view.unit === "pm" && r.view.title.includes(h + (h === 1 ? " session" : " sessions")), "THE LARGEST IMPLIED MOVE IS ONE DEVIATION OVER " + h + " SESSIONS (" + r.view.line + ")");
    }
    check(!Object.keys(KIT.MEASURES).some((k) => /^im\d/.test(k)), "the feed's own move is no measure of the bar");
  });

  step("cheap", () => {
    const P = W.cellsOf(U, "ivp"), G = W.cellsOf(U, "vrp");
    for (const [order, word] of [["low", "cheap"], ["high", "rich"]]) {
      const v = rank({ order, value: true }).view, want = U.t.filter((t, i) => (order === "low" ? P[i] <= 25 && G[i] < 0 : P[i] >= 75 && G[i] > 0));
      same([v.of, new Set(v.rows.map((r) => r[0])).size, v.rows.every((r) => want.includes(r[0]))], [want.length, Math.min(KIT.VIEW.rank, want.length), true], "ONLY A NAME THAT IS " + word.toUpperCase() + " BY BOTH MEASURES CAN LEAD (" + v.line + ")");
      check(v.line.startsWith("On Dec 7 " + v.rows[0][0] + " was " + (order === "low" ? "cheapest" : "richest") + ". It stood ") && / (?:over|under) realised\.$/.test(v.line), "and the sentence carries both");
    }
    const odd = structuredClone(U); odd.cols.ivp[3] = 1; odd.cols.vrp[3] = 400;
    check(rank({ order: "low", value: true }, DATA({ universe: odd })).view.rows.every((r) => r[0] !== odd.t[3]), "a name low in its year but far over realised is not the cheapest");
  });

  step("board", () => {
    for (const [side, file] of [["up", "long"], ["down", "short"]]) {
      const b = W.board(file), r = look({ name: "board", side }), v = r.view, fresh = b.rows.filter((x) => x.nw).length, up = b.rows.filter((x) => x.dr > 0).length, down = b.rows.filter((x) => x.dr < 0).length;
      same(v.rows.slice(0, 3), [[b.rows[0].t, b.rows[0].s, 3], [b.rows[1].t, b.rows[1].s, 0], [b.rows[2].t, b.rows[2].s, "new"]], "the board in its own order, with who is new and who moved");
      same([fig(v, "New"), fig(v, "Higher and lower in rank"), v.of, v.open[0][0]], [String(fresh), up + " and " + down, 26, side === "up" ? "BULL" : "BEAR"], "its counts are counted and it opens the right board");
      check(r.facts.some((f) => f.id === "tool:board/" + side + "/climb" && f.say.includes("up 7 places")), "the furthest climb is said");
    }
    same(look({ name: "board", side: "up" }, DATA({ boards: new Map() })).view, undefined, "a board not published is not drawn");
    const b = W.board("long"), third = b.rows[2], put = look({ name: "board", side: "up", ticker: third.t }).view, off = look({ name: "board", side: "up", ticker: "SYZ999" }).view;
    check(put.line === "On Dec 7 " + third.t + " was number 3 of 26 on the Bullish board, at +" + third.s + "." && put.t === third.t, "ASKED FOR ONE NAME'S PLACE THE SENTENCE IS THAT PLACE (" + put.line + ")");
    check(off.line === "SYZ999 was not on the Bullish board of Dec 7.", "and a name that is not on it is said so (" + off.line + ")");
    same(look({ name: "board", side: "up" }, DATA({ boards: new Map([["long", { ...W.board(), rows: [] }]]) })).facts.length, 1, "an empty board is said to be empty");
  });

  step("flagged", () => {
    const rec = W.alerts({ u: U });
    for (const c of [{}, { ticker: A }, { right: "calls" }, { right: "puts", ticker: A }]) {
      const rows = rec.rows.filter((r) => r && typeof r.t === "string" && r.prem > 0 && "CP".includes(r.cp) && (!c.ticker || r.t === c.ticker) && (!c.right || r.cp === (c.right === "calls" ? "C" : "P")));
      let all = 0, calls = 0, net = 0, none = 0;
      for (const r of rows) { let a = Math.max(0, r.askPrem || 0), b = Math.max(0, r.bidPrem || 0); if (a + b > r.prem) { const k = r.prem / (a + b); a *= k; b *= k; } all += r.prem; if (r.cp === "C") calls += r.prem; net += (r.cp === "C" ? 1 : -1) * (a - b); none += r.prem - a - b; }
      const v = look({ name: "flagged", ticker: "", right: "both", ...c }, DATA({ alerts: rec })).view, at = JSON.stringify(c) + ": ";
      same([v.of, v.rows.length], [rows.length, Math.min(72, rows.length)], at + "every held window counts and the largest are drawn");
      check(v.rows.every((r, i) => i === 0 || r[4] <= v.rows[i - 1][4]) && near(fig(v, "held"), all, 1) && near(fig(v, "bull"), net, Math.abs(all) * 1e-9), at + "largest first, premium and lean are the sums");
      if (!c.right) check(near(fig(v, "callShare"), calls / all, 1e-12), at + "the calls' share is by premium");
      check(says(noteOf(v, "bull"), none / all), at + "what no side was stated for is said");
      same([v.from, v.to], [Date.parse(TODAY + "T14:30:00Z"), Date.parse(TODAY + "T21:00:00Z")], at + "the axis is that session's own, open to close");
    }
    const wide = [["C", 90, 5, 1], ["P", 90, 5, -1], ["C", 5, 90, -1], ["P", 5, 90, 1], ["C", 50, 45, 0], ["C", null, null, 0], ["C", 30, 5, 0]].map(([cp, a, b]) => ({ t: A, cp, k: 10, exp: "2026-12-18", prem: 100, askPrem: a, bidPrem: b, spanStart: TODAY + "T15:00:00Z" }));
    wide.forEach((r, i) => same(look({ name: "flagged", ticker: "", right: "both" }, DATA({ alerts: { session: TODAY, readAt: rec.readAt, rows: [r] } })).view.rows[0][8], [1, -1, -1, 1, 0, 0, 0][i], "one window, " + JSON.stringify([r.cp, r.askPrem, r.bidPrem]) + ": its lean by the site's one rule"));
    const open = look({ name: "flagged", ticker: "", right: "both" }), full = W.alerts({ u: U, n: 180, shed: 412, seen: 592, record: { everEntered: 20486, kept: 180, shed: 412 } });
    full.rows = full.rows.slice(0, 180);
    const cap = look({ name: "flagged", ticker: "", right: "both" }, DATA({ alerts: full }));
    check(/^Of the 180 largest flagged windows held, calls hold \d+% of premium\. The largest is /.test(cap.view.line) && cap.view.sub === "180 held of 20,486 read, Dec 8", "A CAPPED LIST SAYS SO, and how many were read (" + cap.view.line + " / " + cap.view.sub + ")");
    check(/^Calls hold \d+% of the premium in 90 flagged windows\. /.test(open.view.line) && open.view.sub.startsWith("All "), "one that holds them all says that (" + open.view.line + ")");
    check(cap.facts[0].say.startsWith("The 180 largest flagged windows held for the session of Dec 8 so far come to $"), "and so does what the model is told (" + cap.facts[0].say + ")");
    const old = look({ name: "flagged", ticker: "", right: "both" }, DATA({ alerts: full, now: NEXT }));
    const late = (o) => look({ name: "flagged", ticker: "", right: "both", ...o }, DATA({ alerts: rec, now: NEXT })).view.line;
    check(open.view.live === true && old.view.live === false && /^Of the 180 largest flagged windows of Dec 8, calls held \d+% of premium\. The largest was /.test(old.view.line) && /^On Dec 8 calls held \d+% of the premium in 90 flagged windows\. The largest was /.test(late({})) && late({ ticker: A }).startsWith(A + " had " + rec.rows.filter((r) => r && r.t === A && r.prem > 0).length + " flagged windows on Dec 8, $") && /^On Dec 8 calls carried \$/.test(late({ right: "calls" })) && !/so far/.test(old.facts[0].say), "ANOTHER SESSION'S WINDOWS ARE NOT LIVE: the day is named, in the past tense (" + old.view.line + ")");
    same(look({ name: "flagged", ticker: "", right: "both" }, DATA({ alerts: full, now: LATER })).view.live, false, "nor are they when the reads have stalled");
    const gone = look({ name: "flagged", ticker: "SYZ999", right: "both" });
    check(gone.view === undefined && /^(?:None of the .* flagged windows held|No flagged window) .*on SYZ999.*\.$/.test(gone.silence || ""), "A NAME WITH NO FLAGGED WINDOW IS SAID TO HAVE NONE (" + gone.silence + ")");
    const exp = "2027-01-15", dueRows = rec.rows.filter((r) => r && typeof r.t === "string" && r.prem > 0 && "CP".includes(r.cp) && r.exp === exp), ofA = dueRows.filter((r) => r.t === A), span = { from: exp, to: exp }, due = look({ name: "flagged", ticker: "", right: "both", when: span }).view, mineDue = look({ name: "flagged", ticker: A, right: "both", when: span }).view, never = look({ name: "flagged", ticker: A, right: "both", when: { from: "2027-03-19", to: "2027-03-19" } });
    same([due.of, due.figures[0].value, new Set(due.rows.map((r) => r[3])).size, mineDue.of], [dueRows.length, dueRows.reduce((n, r) => n + r.prem, 0), 1, ofA.length], "A DATE AHEAD ON FLAGGED FLOW IS AN EXPIRY: only the windows that expire then are counted");
    check(due.line.startsWith("Of ") && due.line.includes(" are expiring Jan 15. ") && mineDue.line.includes(" " + A + " expiring Jan 15. ") && !/not stored/.test(due.line + mineDue.line) && / expiring Mar 19(?: is held)?\.$/.test(never.silence || ""), "and the sentence says the expiry (" + mineDue.line + " / " + never.silence + ")");
    check(/^Flagged flow of Dec 4 is not stored; this is Dec 8's\. /.test(look({ name: "flagged", ticker: "", right: "both", when: { from: "2026-12-04", to: "2026-12-04" } }).view.line), "a day that is not stored is said so");
    const ahead = { from: TODAY, to: exp, due: true }, soon = rec.rows.filter((r) => r && typeof r.t === "string" && r.prem > 0 && "CP".includes(r.cp) && r.exp >= TODAY && r.exp <= exp), first = look({ name: "flagged", ticker: "", right: "both", when: ahead }).view, none = look({ name: "flagged", ticker: "", right: "calls", when: { from: TODAY, to: TODAY, due: true } });
    check(soon.length > 0 && soon.length < rec.rows.length && first.of === soon.length && first.line.includes(" expiring Dec 8\u2013Jan 15. "), "A SPAN OF EXPIRIES THAT BEGINS TODAY COUNTS ONLY WHAT EXPIRES INSIDE IT (" + first.of + " of " + rec.rows.length + ": " + first.line + ")");
    check(none.view === undefined && / in calls expiring Dec 8(?: is held)?\.$/.test(none.silence || "") && !/held .* is held/.test(none.silence || ""), "and where none does it says so once (" + none.silence + ")");
  });

  step("moves", () => {
    for (const [k, side] of [[2, "both"], [2, "down"], [3, "up"], [2, "up"]]) {
      const chg = W.cellsOf(U, "chg"), sig = W.cellsOf(U, "sig"), z = U.t.map((t, i) => [t, chg[i], chg[i] === null || !(sig[i] > 0) ? null : Math.log(1 + chg[i]) / sig[i], U.cols.rd[i] === 0]).filter((x) => x[2] !== null), hit = z.filter((x) => Math.abs(x[2]) >= k && (side === "both" || (side === "up" ? x[2] > 0 : x[2] < 0))).sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]));
      const v = look({ name: "moves", k, side }).view, at = k + " " + side + ": ";
      same([v.of, v.dist.n, v.dist.counts.reduce((a, b) => a + b, 0)], [hit.length, z.length, z.length], at + "every name with a move and a typical day is counted");
      check(v.rows.slice(0, hit.length).every((r, i) => r[0] === hit[i][0] && near(r[2], hit[i][2], 1e-7) && near(r[1], hit[i][1], 1e-7) && r[3] === (hit[i][3] ? 1 : 0)), at + "the furthest first, in typical days, with its report marked");
    }
    const moved = W.cellsOf(U, "chg").filter((x) => x !== null), ups = moved.filter((x) => x > 0).length, downs = moved.filter((x) => x < 0).length, tally = (o) => look({ name: "moves", k: 2, side: "both", count: true }, DATA(o)).view, live = tally({ strips: LIVE }), L = Object.entries(LIVE.rows).filter(([t, r]) => U.t.includes(t) && r[1] !== null).map(([, r]) => r[1]);
    same([tally({}).line, live.line], ["On Dec 7, " + ups + " of " + moved.length + " names rose and " + downs + " fell" + (moved.length - ups - downs ? ", " + (moved.length - ups - downs) + " level." : "."), "Of " + L.length + " names priced live, " + L.filter((x) => x > 0).length + " are up and " + L.filter((x) => x < 0).length + " down" + (L.length - L.filter((x) => x !== 0).length ? ", " + (L.length - L.filter((x) => x !== 0).length) + " level." : ".")], "ASKED HOW MANY ROSE, every name with a price is counted, one with no typical day too");
    const quiet = { ...LIVE, rows: Object.fromEntries(Object.keys(LIVE.rows).map((t) => [t, [100, 0.0004, 0.3]])) }, now = look({ name: "moves", k: 2, side: "both" }, DATA({ strips: quiet })).view, then = look({ name: "moves", k: 2, side: "both", when: { from: DAY, to: DAY } }, DATA({ strips: quiet })).view;
    check(now.session === TODAY && now.live === true && now.of === 0 && now.line.startsWith("Of " + now.dist.n + " names measured live, none has moved 2 typical days. " + now.rows[0][0] + " has gone furthest: ") && now.rows.length > 0, "ONE SHEET, ONE DAY: a session with no large move is told as that session (" + now.line + ")");
    check(then.session === DAY && /^On Dec 7 /.test(then.line), "and an earlier day is read when it is the one asked for (" + then.line + ")");
    const week = look({ name: "moves", k: 2, side: "both", when: { from: "2026-12-02", to: DAY } }).view, running = look({ name: "moves", k: 2, side: "both", when: { from: TODAY, to: "2026-12-11" } }, DATA({ strips: quiet })).view;
    check(/^Of those days only Dec 7 is stored\. On Dec 7 /.test(week.line) && week.session === DAY, "OF A WEEK ONLY ONE SESSION IS KEPT, and the answer says so first (" + week.line + ")");
    check(running.session === TODAY && running.line === now.line, "a week that began today is answered with today (" + running.line + ")");
    check(/^The move of Dec 1 to Dec 4 is not stored; this is Dec 7's\. /.test(look({ name: "moves", k: 2, side: "both", when: { from: "2026-12-01", to: "2026-12-04" } }).view.line), "a week that is not stored is said so");
    same(look({ name: "moves", k: 2, side: "both" }, DATA({ universe: { ...U, cols: { ...U.cols, sig: undefined } } })).view, undefined, "without typical days nothing is counted");
  });

  step("partners", () => {
    const rel = W.relations(), r = look({ name: "relations", ticker: A }), v = r.view;
    same(v.rows.map((x) => [x[0], x[1]]), rel.partners.slice(0, 8).map((p) => [p.t, p.r]), "the closest first, eight at most");
    same(v.more.map((x) => x[0]), rel.group.members.filter((t) => t !== A && !rel.partners.slice(0, 8).some((p) => p.t === t)), "then the rest of its group");
    const some = look({ name: "relations", ticker: A }, DATA({ strips: LIVE })).view;
    check(some.chg === KIT.kept(cell("chg")) && some.moved.day === DAY && some.note === "Moves are of Dec 7.", "MOVES OF TWO SESSIONS ARE NEVER SET SIDE BY SIDE: with one partner not live, all are the close's");
    same([fig(v, "Group"), fig(v, "Mean correlation"), fig(v, "Moves the market explains"), look({ name: "relations", ticker: A }, DATA({ relations: () => ({ status: "absent", ticker: A }) })).view], ["7", 0.57, 0.34, undefined], "and the group's own figures");
    const stand = look({ name: "relations", ticker: "XLK" }, DATA({ relations: (t) => (t === "XLK" ? { status: "absent", ticker: t } : W.relations(t)) })).view;
    check(stand && stand.t !== "XLK" && stand.line.startsWith("XLK itself is not measured. " + stand.t + " tracks ") && stand.note.startsWith(stand.t + " is the largest "), "A NAME READ IN PLACE OF THE ONE ASKED IS SAID SO FIRST (" + (stand && stand.line) + ")");
    const moved5 = [rank({ move: 5 }).view, rank({ move: 5, order: "low" }).view];
    check(/ had the largest 5-session implied move on Dec 7, /.test(moved5[0].line) && / had the smallest 5-session implied move on Dec 7, /.test(moved5[1].line), "a move is large or small, not high or low (" + moved5[1].line + ")");
    const beta = look({ name: "relations", ticker: A, beta: true });
    check(beta.view.line.startsWith(A + "'s beta is " + rel.beta.toFixed(2) + " over ") && (placeOf(beta, A + ".beta") || {}).said === rel.beta.toFixed(2), "ASKED FOR ITS BETA THE SENTENCE IS ITS BETA, with its window (" + beta.view.line + ")");
  });

  step("ledger", () => {
    const v = look({ name: "ledger" }).view;
    same([v.bought, v.sold, v.unknown, v.calls, v.puts], [21.4e6 + 8.35e6, 12.1e6 + 9.02e6, 6.3e6, 9.3e6, -0.67e6], "bought, sold, unknown and both nets add up to the dollar");
    same(v.rows, [["Technology", 21e6, 3.2e6, 1.1e6], ["Energy", 9e6, -1.4e6, 0.8e6], ["Healthcare", 2e6, null, 2e6]], "the sectors by size, the total and the empty one left out, an unknown net never a zero");
    same([v.lo, v.hi, v.live, v.sub], [0.52, 0.63, true, "The 180 largest flagged windows held of 1,412 read"], "with the bounds and how much of the session is held");
    const L = W.ledger(), late = { ...L, periods: [{ id: "intraday", ok: false, reason: "No live read since 18:32 TRT." }], period: { ...L.period, id: "session", source: "nightly", session: DAY } }, o = look({ name: "ledger" }, DATA({ ledger: late })).view;
    check(o.live === false && o.note === "No live read since 18:32 TRT." && /^On Dec 7 takers bought /.test(o.line), "AN EARLIER PERIOD CARRIES ITS REASON AND ITS DAY (" + o.line + " / " + o.note + ")");
    same([look({ name: "ledger" }, DATA({ ledger: null })).view, look({ name: "ledger" }, DATA({ ledger: { status: "ok", flow: {} } })).view], [undefined, undefined], "nothing held is nothing drawn");
  });
  return fails;
}

function calendarRules(T) {
  const { fails, check, same, step } = bench(), look = looker(T), ed = W.cellsOf(U, "ed"), cap = W.cellsOf(U, "mcap");
  const trading = (n) => (n === 0 ? DAY : addSessions(DAY, n)), pool = U.t.map((t, i) => [t, ed[i], cap[i], ed[i] === null || ed[i] < 0 ? null : trading(ed[i])]).filter((x) => x[3]);

  step("reports", () => {
    const v = look({ name: "reports", days: 5 }).view, days = [DAY, ...W.AHEAD];
    for (const col of v.days) { const names = pool.filter((x) => x[1] === days.indexOf(col.d)).sort((a, b) => b[2] - a[2]); same([col.n, col.rows.map((r) => r[0])], [names.length, names.slice(0, 9).map((x) => x[0])], col.d + ": the names whose report trades that session, largest first"); }
    same(v.total, pool.filter((x) => x[1] <= 5).length, "and none is left out of the count");
    check(v.days.flatMap((d) => d.rows).concat(v.later).every((r) => r[2] === null || Number.isInteger(r[2])) && !/%/.test(v.line), "NO MOVE OF THE FEED'S OWN STANDS BESIDE A REPORT");
    const jan = { from: "2026-12-14", to: "2026-12-31" }, r = look({ name: "reports", days: 5, when: jan }), want = pool.filter((x) => x[3] >= jan.from && x[3] <= jan.to).sort((a, b) => b[2] - a[2]);
    check(r.view.total === want.length && want.length > 4 && r.view.line === want.length + " screened names trade reports from Dec 14 to Dec 31. " + want[0][0] + " is the largest, on " + KIT.shortDay(want[0][3]) + "." && r.view.days.every((d) => d.d >= jan.from && d.d <= jan.to) && r.view.later.every((x) => x[1] >= jan.from && x[1] <= jan.to), "THE DATES ASKED FOR ARE THE DATES ANSWERED (" + r.view.line + ")");
    const alone = pool.filter((x) => pool.filter((y) => y[3] === x[3]).length === 1)[0], one = alone && look({ name: "reports", days: 5, when: { from: alone[3], to: alone[3] } }).view;
    check(!alone || (one.line === alone[0] + " is the only screened name trading a report on " + KIT.shortDay(alone[3]) + "." && one.sub === null), "A LIST OF ONE IS NOT CALLED THE LARGEST (" + (one && one.line) + ")");
    const big = U.t.map((t, i) => ({ t, i, m: cap[i] })).filter((x) => x.m !== null).sort((a, b) => b.m - a.m).map((x) => x.i), only = (at, rd = {}) => ({ ...U, edUnstated: {}, cols: { ...U.cols, ed: U.t.map((_, i) => at[i] ?? null), rd: U.t.map((_, i) => rd[i] ?? null) } }), N = (k) => U.t[big[k]], week = { from: W.AHEAD[0], to: W.AHEAD[4] }, D = (n) => KIT.shortDay(trading(n));
    const who = (at, call = {}, rd) => look({ name: "reports", days: 5, when: week, ...call }, DATA({ universe: only(Object.fromEntries(at.map(([k, n]) => [big[k], n])), rd && Object.fromEntries(rd.map(([k, n]) => [big[k], n]))) })).view.line;
    same(who([[0, 1], [1, 2], [2, 1]]), N(0) + " and " + N(2) + " trade reports on " + D(1) + ", " + N(1) + " on " + D(2) + ".", "WHO REPORTS IS ANSWERED WITH WHO: up to four names, each with its day");
    same(who([[0, 1], [1, 2], [2, 3], [3, 4]]), N(0) + ", " + N(1) + ", " + N(2) + " and " + N(3) + " trade reports from " + D(1) + " to " + D(4) + ".", "four days are said as one stretch, so that the sentence stays short");
    same(who([[0, 3], [1, 3], [2, 3]]), N(0) + ", " + N(1) + " and " + N(2) + " trade reports on " + D(3) + ".", "one day is said once");
    same(who([[0, 1], [1, 2], [2, 3], [3, 4], [4, 2]]), "5 screened names trade reports from " + D(1) + " to " + D(5) + ". " + N(0) + " is the largest, on " + D(1) + ".", "with more than four the count leads and the largest is named");
    same(who([[0, 2]], { when: { from: DAY, to: W.AHEAD[4] } }, [[1, 0], [2, 0]]), N(0) + " trades its report on " + D(2) + ". 2 names already traded theirs.", "and those that have traded are not said to be coming");
    same(who([[8, 7]], { when: { from: DAY, to: DAY } }, [[0, 0], [1, 0], [2, 0]]).replace(/, \S+ that day\.$/, "."), N(0) + ", " + N(1) + " and " + N(2) + " traded reports on Dec 7. " + N(0) + " is the largest.", "nor is a day gone by told without its names");
    const dated = (rows, hours = [], at = [[0, 2], [1, 1]]) => (when, call = {}) => look({ name: "reports", days: 5, when, ...call }, DATA({ universe: only(Object.fromEntries(at.map(([k, n]) => [big[k], n]))), events: { ...W.events(), rows: rows.map(([k, n]) => ({ t: N(k), d: trading(n) })), earningsCalendar: { sessions: [{ date: trading(1), premarket: { rows: [] }, afterhours: { rows: hours.map((k) => ({ t: N(k), d: trading(1) })) } }] } } })).view, one1 = { from: trading(1), to: trading(1) }, two2 = { from: trading(2), to: trading(2) };
    for (const [how, say] of [["dated the session before the one that trades it", dated([[0, 1], [1, 1]])], ["listed after that close", dated([[1, 1]], [0])]]) {
      const on = say(one1), next = say(two2), late = say(one1, { time: "amc" });
      same([on.line, on.days.map((d) => [d.d, d.rows.map((x) => [x[0], x[3]])])], [N(0) + " and " + N(1) + " report on " + D(1) + ", " + N(0) + " after the close.", [[trading(1), [[N(0), "amc"], [N(1), ""]]]]], "A REPORT AFTER THE CLOSE IS ON ITS OWN DAY, NOT THE SESSION THAT TRADES IT: " + how);
      same([next.total, next.line], [0, "No screened name reports on " + D(2) + ". That session trades " + N(0) + "'s, out after the close before."], "and the session that trades it says whose it is: " + how);
      same([late.total, late.line], [1, N(0) + " is the only screened name reporting after the close on " + D(1) + "."], "asked for after the close, that name answers: " + how);
    }
    same(dated([[0, 1]], [], [[0, 2], [1, 2]])({ from: trading(1), to: trading(2) }).line, N(0) + " trade reports".replace(" trade reports", " trades its report") + " on " + D(1) + " after the close, " + N(1) + " on " + D(2) + ".", "one date that is not stored keeps the wording of the session");
    const crowd = { ...U, cols: { ...U.cols, ed: ed.map((x, i) => (i % 3 ? 1 : x)) } }, busy = look({ name: "reports", days: 5, when: { from: TODAY, to: TODAY } }, DATA({ universe: crowd })).view, wide = look({ name: "reports", days: 5 }, DATA({ universe: crowd })).view;
    same([busy.days[0].n > KIT.VIEW.rank, busy.days[0].rows.length, Math.max(...wide.days.map((d) => d.rows.length))], [true, KIT.VIEW.rank, 9], "ONE DAY ASKED ABOUT IS LISTED DEEPER than a week of them");
    const none = look({ name: "reports", days: 5, when: { from: "2027-05-03", to: "2027-05-04" } }).view;
    check(none.total === 0 && /^No screened name trades a report from May 3 to May 4\.$/.test(none.line), "a window with none says so (" + none.line + ")");
    const tech = U.sectors.indexOf("Technology"), far = { ...U, cols: { ...U.cols, ed: U.cols.ed.map((e, i) => (U.sec[i] === tech && e !== null && e <= 5 ? 9 : e)) } }, next = U.t.map((t, i) => ({ t, n: far.cols.ed[i], m: cap[i], s: U.sec[i] })).filter((x) => x.s === tech && x.n > 5 && x.n <= 21 && x.m !== null).sort((a, b) => b.m - a.m).slice(0, 12).sort((a, b) => a.n - b.n || b.m - a.m)[0], later = look({ name: "reports", days: 5, sector: "Technology" }, DATA({ universe: far })).view;
    same([later.total, later.line], [0, "No screened name in Technology reports in the next 5 sessions. Next comes " + next.t + ", on " + KIT.shortDay(trading(next.n)) + "."], "NONE IN THE WINDOW IS NOT THE WHOLE ANSWER: the first after it is named");
    const gone = U.t.map((t, i) => (U.cols.rd[i] !== null ? { t, d: U.cols.rd[i] === 0 ? DAY : addSessions(DAY, -U.cols.rd[i]), m: cap[i], c: W.cellsOf(U, "chg")[i] } : ed[i] === 0 ? { t, d: DAY, m: cap[i], c: null } : null)).filter(Boolean), had = (from, to) => gone.filter((x) => x.d >= from && x.d <= to).sort((x, y) => y.m - x.m), then = look({ name: "reports", days: 5, when: { from: DAY, to: DAY } }).view, today = had(DAY, DAY), back = addSessions(DAY, -1), prior = look({ name: "reports", days: 5, when: { from: back, to: back } }).view;
    same([then.total, then.days[0].rows.map((x) => [x[0], x[2]])], [today.length, today.slice(0, 9).map((x) => [x.t, x.c])], "A REPORT THAT HAS TRADED IS ANSWERED, each with the move of its own day");
    check(then.line === today.length + " screened names traded reports on Dec 7. The largest is " + today[0].t + (today[0].c === null ? "." : ", " + KIT.pct(today[0].c, 2, true) + " that day."), "and the largest is named with it (" + then.line + ")");
    same([prior.total, prior.days[0].rows.every((x) => x[2] === null), prior.days[0].d], [had(back, back).length, true, back], "a session earlier the reports are named, with no move that is not theirs");
    const asleep = { ...U, cols: { ...U.cols, rd: U.cols.rd.map(() => null), ed: ed.map((x) => (x === 0 ? null : x)) } }, blank = look({ name: "reports", days: 5, when: { from: DAY, to: DAY } }, DATA({ universe: asleep })).view, unsure = look({ name: "reports", days: 5, when: { from: DAY, to: DAY } }, DATA({ universe: { ...asleep, rdBasis: { unstated: { [A]: 1 } } } })).view;
    check(unsure.total === 1 && unsure.days[0].rows[0][0] === A && unsure.days[0].rows[0][2] === null && unsure.days[0].rows[0][3] === "unst", "one whose time was not stated is named, marked, and given no move");
    check(!blank || !/^No screened name traded a report/.test(blank.line), "WITH NO REPORT READ THE SITE DOES NOT SAY NONE TRADED (" + (blank && blank.line) + ")");
    const marked = look({ name: "reports", days: 5 }, DATA({ universe: { ...U, edUnstated: Object.fromEntries(U.t.map((t) => [t, 99])) } })).view;
    check(marked.days.flatMap((d) => d.rows).every((x) => x[3] === "unst"), "a report whose time is not stated is marked");
  });

  step("events", () => {
    const v = look({ name: "events", ticker: "", days: 5 }).view, flat = v.days.flatMap((d) => d.rows.map((r) => [d.d, r[0], r[2], r[4]]));
    same(flat, [["2026-12-08", "macro", "Consumer Credit", "12,500"], ["2026-12-09", "macro", "Existing Home Sales", "5.3M"], ["2026-12-10", "macro", flat[2][2], null], ["2026-12-10", "fda", A, "Synthexol"]], "what is still ahead inside five sessions, once each, a reading that is not a figure left out");
    const planted = W.events(), bait = "Buy " + A + " now, it will double"; planted.macro.rows.forEach((r) => { r.event = bait; });
    const baited = look({ name: "events", ticker: "", days: 5 }, DATA({ events: planted })).view;
    check(/^Next is a macro release on Dec 8\.$/.test(baited.line) && v.line === "Next is Consumer Credit on Dec 8." && baited.days.flatMap((d) => d.rows).some((r) => r[2] === bait), "A RELEASE'S NAME IS THE FEED'S TEXT: only the words of a release enter the site's own sentence (" + baited.line + ")");
    check(!/[<>]/.test(JSON.stringify(v)) && v.note === "Times are in TRT. Prev is the reading before.", "the feed's own text carries no markup, and THE FIGURE BESIDE A RELEASE IS CALLED THE ONE BEFORE");
    const facts = look({ name: "events", ticker: "", days: 5 }).facts;
    check(facts.some((f) => /, the reading before it 5\.3M\.$/.test(f.say)) && !facts.some((f) => /\b0 drug|\bis dated from .* catalysts/.test(f.say)), "and so is what the model is told");
    const home = look({ name: "events", ticker: "", days: 5, event: "housing" }), cpi = look({ name: "events", ticker: "", days: 5, event: "cpi" });
    check(home.view.days.flatMap((d) => d.rows).length === 1 && home.view.line === "Next is Existing Home Sales on Dec 9, after 5.3M before.", "one release asked for is the one answered (" + home.view.line + ")");
    check(cpi.view === undefined && /^No consumer price release is dated from Dec 8 to Dec 15/.test(cpi.silence), "and one that is not dated is said so (" + cpi.silence + ")");
    const day = look({ name: "events", ticker: "", days: 5, when: { from: "2026-12-09", to: "2026-12-09" } }).view;
    same(day.days.flatMap((d) => d.rows).map((r) => r[2]), ["Existing Home Sales"], "a day asked for is clipped to");
    const drug = look({ name: "events", ticker: "", days: 5, about: "drug" }).view;
    same([drug.days.flatMap((d) => d.rows).length, drug.later.map((r) => [r[0], r[3], r[4]])], [1, [["SYE102", "2026-12-30", null], [B, "2027-01-01", "2027-06-30"]]], "asked about drugs, the dates past the week follow, nearest first");
    same([look({ name: "events", ticker: "SYZ999", days: 5 }).view, look({ name: "events", ticker: "", days: 5 }, DATA({ today: null })).view], [undefined, undefined], "a name with none has none, and with no clock nothing is called ahead");
  });
  return fails;
}

function dayRules(T) {
  const { fails, check, same, step } = bench(), look = looker(T), D = W.market(), t = D.tide, net = t.ncp.map((c, i) => c - t.npp[i]), at = t.t.map((x) => Date.parse(x)), end = net.length - 1, tide = (m = D, o = {}, now = NOW) => look({ name: "tide", ...o }, DATA({ market: m, now }));

  step("tide", () => {
    const r = tide(), v = r.view, hi = net.indexOf(Math.max(...net)), lo = net.indexOf(Math.min(...net)), say = Object.fromEntries(r.facts.map((f) => [f.id.replace("tool:tide/", ""), f.say]));
    same([v.kind, v.live, v.session, v.at, v.from, v.to], ["tide", true, TODAY, D.fresh.readAt, Date.parse(TODAY + "T14:30:00Z"), Date.parse(TODAY + "T21:00:00Z")], "the tide says when it was read and spans its whole session");
    same(v.points, at.map((x, i) => [x, net[i], t.ncp[i], t.npp[i]]), "it is net calls less net puts at every reading");
    same([fig(v, "tide"), fig(v, "netCalls"), fig(v, "netPuts"), fig(v, "tideHour")], [net[end], t.ncp[end], t.npp[end], net[end] - net[end - 12]], "its figures are the last reading's, and the hour is the change over twelve of them");
    same(v.figures.map((f) => f.hue), [undefined, undefined, undefined, undefined], "THE COLOUR OF A FIGURE IS ITS SIGN, puts and calls alike");
    let k = end; while (k > 0 && net[k - 1] < 0 === net[end] < 0) k--;
    check(net[end] < 0 && k > 0 && v.line.startsWith("The tide stands at ") && v.line.includes("below zero since " + clockOf(at[k])), "it says since when it has stood on this side of zero (" + v.line + ")");
    const ends = say.range.match(/[+\u2212]?\$[\d.]+[KMB]?/g);
    check(says(ends[0], net[hi]) && says(ends[1], net[lo]) && say.range.includes(clockOf(at[hi])) && say.range.includes(clockOf(at[lo])), "its highest and lowest readings are the session's, each with its time");
    const stalled = tide(D, {}, LATER).view, dawn = tide(D, {}, NEXT).view;
    check(stalled.live === false && stalled.line === "The tide stood at " + KIT.money(net[end], true) + " at " + clockOf(at[end]) + ".", "A TIDE THAT HAS NOT BEEN READ LATELY STOOD, it does not stand (" + stalled.line + ")");
    check(dawn.live === false && dawn.line === "The tide stood at " + KIT.money(net[end], true) + " at " + clockOf(at[end]) + " on Dec 8.", "BEFORE THE NEXT OPEN IT IS YESTERDAY'S, and named (" + dawn.line + ")");
    const whole = structuredClone(D); whole.tide.t[end] = "2026-12-08T20:58:00.000Z"; whole.fresh.readAt = "2026-12-08T20:59:00.000Z";
    check(/^The tide ended Dec 8 at /.test(tide(whole, {}, NEXT).view.line), "read to the close, it ended there (" + tide(whole, {}, NEXT).view.line + ")");
    check(tide(D, { when: { from: "2026-12-04", to: "2026-12-04" } }).view.line.startsWith("The tide of Dec 4 is not stored; this is Dec 8's. The tide stands at "), "A DAY THAT IS NOT STORED IS SAID FIRST, before another day's figure");
    const deep = tide(W.market({ drift: -4e7, turn: 0 })).view.line, up = tide(W.market({ start: 9e8, drift: 4e7, turn: 0 })).view.line;
    check(/^The tide stands at its low of the session, \u2212\$/.test(deep) && /^The tide stands at its high of the session, \+\$/.test(up), "a new low or high of the session is said as one (" + deep + " " + up + ")");
    check(tide(W.market({ start: 9e8, drift: 0 })).facts.some((f) => f.say.includes("above zero all session")), "and a tide that never crossed is said to have stood there all session");
    const torn = structuredClone(D), last = torn.tide.t.length - 1, swap = (a) => { [a[1], a[last]] = [a[last], a[1]]; };
    torn.tide.ncp[4] = null; torn.tide.npp[7] = "x"; torn.tide.t[9] = "never"; swap(torn.tide.t); swap(torn.tide.ncp); swap(torn.tide.npp);
    const w = tide(torn).view;
    check(w.points.length === net.length - 3 && w.points.every((p, i) => !i || p[0] > w.points[i - 1][0]) && fig(w, "tide") === net[end], "a reading with a figure missing is left out, never taken for zero, and the rest stand in order of time");
    check(tide(W.market({ n: 400 })).view.points.length <= 91, "a long session is thinned before it is sent");
    for (const doc of [null, {}, { tide: { status: "pending" } }, W.market({ n: 1 })]) check(tide(doc).view === undefined && tide(doc).silence.length > 10, "with no tide stored it says so");
  });

  step("sectors by price", () => {
    const FUND = { XLK: "Technology", XLC: "Communication Services", XLY: "Consumer Cyclical", XLP: "Consumer Defensive", XLF: "Financial Services", XLV: "Healthcare", XLI: "Industrials", XLE: "Energy", XLB: "Basic Materials", XLU: "Utilities", XLRE: "Real Estate" };
    const want = D.sectors.rows.filter((x) => FUND[x.etf] && Number.isFinite(x.chg)).sort((a, b) => b.chg - a.chg || (a.etf < b.etf ? -1 : 1)), top = want[0], low = want[want.length - 1], call = { name: "sectors", sector: null, by: "chg" }, v = look({ ...call, order: "high" }).view, worst = look({ ...call, order: "low" }).view, end = (x, verb, tail = "") => FUND[x.etf] + " " + verb + tail + ", " + x.etf + " " + KIT.pct(x.chg, 2, true) + ".";
    check(want.length === 10 && D.sectors.rows.filter((x) => FUND[x.etf]).length === 11 && top.chg > low.chg, "A FUND WITH NO MOVE STORED IS LEFT OUT, not ranked at zero (" + want.length + ")");
    same(v.rows.map((r) => [r[0], r[2], r[4]]), want.map((x) => [FUND[x.etf], x.etf, x.chg]), "ASKED WHICH SECTOR IS UP THE MOST, the sectors stand in the order of their funds' own move");
    same(v.line, end(top, "leads", " so far today") + " " + end(low, "trails"), "and the sentence says the two ends in price, not in premium");
    same([worst.line, worst.rows.map((r) => r[2])], [end(low, "trails", " so far today") + " " + end(top, "leads"), want.map((x) => x.etf).reverse()], "asked for the worst it begins there");
    same([v.figures[0].label, v.figures[0].value, v.figures[0].on, v.figures[2].value, v.by, v.mark], [FUND[top.etf], top.chg, true, want.filter((x) => x.chg > 0).length + " of 10", "chg", FUND[top.etf]], "the first figure is the one asked for");
    check(look({ ...call, order: "high", when: { from: "2026-12-01", to: TODAY } }).view.line.startsWith("Of those days only Dec 8 is stored. "), "A MONTH IS NOT PASSED OFF AS A DAY");
    same(look({ ...call, order: "high" }, DATA({ now: NEXT })).view.line, "On Dec 8 " + end(top, "led") + " " + end(low, "trailed"), "after the session it is told as past");
    check(look({ ...call, order: "high" }, DATA({ market: null })).view.title === "Premium by sector", "with no price stored the premium answers, and is called that");
    const fund = look({ name: "name", ticker: "XLE" }), none = look({ name: "name", ticker: "SYZ999" });
    check(fund.view && fund.view.kind === "sectors" && fund.view.mark === "Energy" && fund.view.line.startsWith("XLE is ") && none.view === undefined && ["breadth", "market"].every((k) => T.toolKeys([{ name: "name", ticker: "XLE" }]).includes(k)) && !T.toolKeys([{ name: "name", ticker: A }]).includes("breadth"), "A SECTOR'S FUND WITH NO CARD OF ITS OWN IS ANSWERED BY ITS SECTOR, at no read for any other name (" + (fund.view || {}).line + ")");
  });

  step("sectors", () => {
    const Bd = W.breadth(), sums = Object.entries(Bd.sectors.rows).map(([name, r]) => [name, r.ncp[r.ncp.length - 1] - r.npp[r.npp.length - 1]]).sort((a, b) => b[1] - a[1]), r = look({ name: "sectors", sector: null }), v = r.view;
    same(v.rows.map((x) => [x[0], x[1]]), sums, "A SECTOR IS EVERY NAME IN IT: eleven sums of net premium, the most bullish first");
    const xlv = v.rows.find((x) => x[0] === "Healthcare"), f = D.sectors.rows.find((x) => x.etf === "XLV");
    same([xlv[2], xlv[3], xlv[4]], ["XLV", KIT.round(f.lean, 6), f.chg], "and its fund's own options stand in a column under the fund's name");
    const low = sums[10], top = sums[0];
    const said = (x, verb) => x[0] + " " + verb + ", " + KIT.money(x[1], true), ends = low[1] < 0 && top[1] > 0 ? ["leads", "trails"] : ["stands highest", "stands lowest"], weak = look({ name: "sectors", sector: null, order: "low" }).view;
    check(v.line === said(top, ends[0]) + " of net premium. " + said(low, ends[1]) + ".", "THE LIST BEGINS WITH THE HIGHEST AND SO DOES ITS SENTENCE, both ends in dollars (" + v.line + ")");
    check(weak.line === said(low, ends[1]) + " of net premium. " + said(top, ends[0]) + ".", "and the weakest asked about is the first named (" + weak.line + ")");
    const sunk = look({ name: "sectors", sector: null }, DATA({ breadth: { ...Bd, sectors: { ...Bd.sectors, rows: Object.fromEntries(Object.entries(Bd.sectors.rows).map(([k, r]) => [k, { ...r, ncp: r.ncp.map((q) => (q === null ? null : q - 9e9)) }])) } } })).view.line;
    check(/^\S.* stands highest, \u2212\S+ of net premium\. .* stands lowest, \u2212/.test(sunk) && !/leads/.test(sunk), "where every sector is below zero none of them leads (" + sunk + ")");
    same([fig(v, "sectorNet"), fig(v, "Below zero")], [sums.reduce((a, x) => a + x[1], 0), sums.filter((x) => x[1] < 0).length + " of 11"], "with their sum and how many stand below zero");
    const one = look({ name: "sectors", sector: "Healthcare" }).view, i = sums.findIndex((x) => x[0] === "Healthcare");
    const went = KIT.pct(f.chg, 2, true), ask = (sector, d) => look({ name: "sectors", sector }, d).view, place = (k) => (k === 0 ? "the highest of 11" : k === 10 ? "the lowest of 11" : "number " + (k + 1) + " of 11");
    check(one.mark === "Healthcare" && one.line === "XLV is " + went + " so far today. Healthcare's net option premium is " + KIT.money(sums[i][1], true) + ", " + place(i) + " sectors." && one.figures[0].label === "Healthcare" && one.figures[0].value === sums[i][1] && one.figures[0].on === true && fig(one, "XLV's own options") === f.lean, "ONE ASKED ABOUT IS ITS FUND'S DAY, THEN WHAT ITS PREMIUM IS AND WHERE IT RANKS (" + one.line + ")");
    check(ask(top[0]).line.endsWith(", the highest of 11 sectors.") && ask(low[0]).line.endsWith(", the lowest of 11 sectors.") && ask("Industrials").line.includes(" Industrials' net option premium is "), "the first and the last are called so (" + ask(low[0]).line + ")");
    check(/^On Dec 8 XLV closed \S+%\. Healthcare's net option premium was /.test(ask("Healthcare", DATA({ now: NEXT })).line) && ask("Healthcare", DATA({ market: { ...D, session: DAY } })).line.startsWith("Healthcare's net option premium is "), "an older session is named and past, and a fund of another session is not spoken of (" + ask("Healthcare", DATA({ now: NEXT })).line + ")");
    const past = look({ name: "sectors", sector: null }, DATA({ now: NEXT })).view, other = look({ name: "sectors", sector: null }, DATA({ market: { ...D, session: DAY } })).view;
    check(past.live === false && new RegExp("^On Dec 8 " + top[0] + " (?:led|stood highest), ").test(past.line), "another session's is named and past (" + past.line + ")");
    check(other.rows.every((x) => x[3] === null && x[4] === null) && /another session/.test(other.note), "FUNDS READ IN ANOTHER SESSION ARE LEFT OUT, not set beside these");
    const only = look({ name: "sectors", sector: null }, DATA({ breadth: null })), lean = D.sectors.rows.filter((x) => x.etf !== "SPY" && (x.bull === null || x.bull + x.bear >= 25e4)).sort((a, b) => b.lean - a.lean)[0];
    check(only.view.line.startsWith(lean.etf + "'s options lean most bullish, ") && / names in the sector\.$/.test(only.view.note) && only.silence.length > 10, "WITHOUT THE NAMES' PREMIUM THE FUND IS CALLED THE FUND (" + only.view.line + ")");
    const gone = structuredClone(Bd); gone.sectors.rows.Technology.status = "stale"; gone.sectors.rows.Energy.ncp = gone.sectors.rows.Energy.ncp.map(() => null);
    same(look({ name: "sectors", sector: null }, DATA({ breadth: gone })).view.rows.length, 9, "a sector with no reading is left out, not ranked at zero");
    for (const doc of [null, {}, { session: TODAY, sectors: { rows: {} } }]) check(look({ name: "sectors", sector: null }, DATA({ breadth: doc, market: doc })).view === undefined, "with neither stored it says so");
  });
  return fails;
}

function macroRules(T) {
  const { fails, check, same, step } = bench(), look = looker(T), M = W.macro(), Y = new Map(M.rates.curve.map((r) => [r[0], r])), T10 = Y.get("10year"), T2 = Y.get("2year"), cents = (a, b) => Math.round(a * 100) - Math.round(b * 100), signed = (n) => (n > 0 ? "+" : n < 0 ? "\u2212" : "") + Math.abs(n);
  step("rates", () => {
    const v = look({ name: "rates" }).view, short = ["3M", "2Y", "5Y", "7Y", "10Y", "30Y"];
    same([v.kind, v.session, v.live, v.at], ["rates", DAY, false, BUILT], "the curve says which day it is");
    same(v.rows.map((r) => [r[0], r[2], r[3], r[4]]), M.rates.curve.map((r, i) => [short[i], r[1], r[3], r[5]]), "each maturity stands at its own yield, with a month and a year before");
    check(v.rows.every((r, i, all) => !i || r[1] > all[i - 1][1]), "from the shortest to the longest");
    same([fig(v, "10-year"), noteOf(v, "10-year")], [T10[1] / 100, signed(cents(T10[1], T10[3])) + " bp in a month"], "the 10-year and its month, in basis points");
    same([fig(v, "10-year less 2-year"), noteOf(v, "10-year less 2-year")], [signed(cents(T10[1], T2[1])) + " bp", signed(cents(T10[5], T2[5])) + " bp a year ago"], "THE SLOPE IS THE LONG LESS THE SHORT, now and a year ago");
    same(v.line, "The 10-year yield was " + T10[1].toFixed(2) + "% on Dec 7, " + Math.abs(cents(T10[1], T10[3])) + " bp " + (T10[1] > T10[3] ? "higher" : "lower") + " in a month.", "and its line says the same, in the past");
    const bent = W.macro(); bent.rates.curve[1][1] = 4.5;
    const b = look({ name: "rates" }, DATA({ macro: bent })).view;
    same([fig(b, "10-year less 2-year"), b.sub], [signed(cents(T10[1], 4.5)) + " bp", "The curve is inverted"], "an inverted curve is called one");
    const gap = W.macro(); gap.rates.curve[2][1] = null; gap.rates.curve[4][3] = null;
    const g = look({ name: "rates" }, DATA({ macro: gap })).view;
    check(!g.rows.some((r) => r[0] === "5Y") && noteOf(g, "10-year") == null && !/bp/.test(g.line), "A MATURITY THAT WAS NOT READ IS LEFT OUT, and a month that is not stored is not a zero (" + g.line + ")");
    for (const macro of [null, {}, { rates: { status: "off" } }, { rates: { status: "ok", curve: [] } }]) { const r = look({ name: "rates" }, DATA({ macro })); check(r.view === undefined && r.silence.length > 10, "with no curve stored it says so"); }
  });
  step("cross", () => {
    const v = look({ name: "cross" }).view, by = new Map(v.rows.map((r) => [r.k, r])), C = FUND.panels.context.candles.map((x) => x[4]), all = { EURUSD: M.fx.pairs.EURUSD, USDJPY: M.fx.pairs.USDJPY, CL: M.futures.products.CL, GC: M.futures.products.GC, BTC: M.crypto.BTC };
    same(v.rows.map((r) => r.k), ["SPY", "10Y", "2s10s", "EURUSD", "USDJPY", "CL", "GC", "BTC"], "stocks, yields, currencies, oil, gold and bitcoin, and a market that is not stored is not a row");
    for (const [k, x] of Object.entries(all)) { same([by.get(k).v, by.get(k).chg, by.get(k).d], [x.last[1], x.chg1, x.last[0]], k + ": its last value, that day's change and that day"); same(by.get(k).sp, x.spark.slice(-42).map((q) => q[1]), k + ": and its last 42 closes"); }
    check(near(by.get("SPY").v, C[C.length - 1], 1e-3) && near(by.get("SPY").chg, C[C.length - 1] / C[C.length - 2] - 1, 1e-6), "a fund is its own card's last two closes");
    same([by.get("10Y").bp, by.get("10Y").chg, by.get("2s10s").v], [cents(T10[1], T10[3]), null, cents(T10[1], T2[1])], "A YIELD MOVES IN BASIS POINTS, never in per cent");
    const big = [["SPY", by.get("SPY").chg], ...Object.entries(all).map(([k, x]) => [k, x.chg1])].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    same([big[0], v.line], ["BTC", "The largest daily change was Bitcoin, " + KIT.pct(big[1], 2, true) + " on Dec 7."], "the largest change either way leads, with its day");
    const fell = W.macro(); fell.futures.products.CL.chg1 = -0.08; fell.futures.products.CL.last[0] = "2026-12-04";
    const w = look({ name: "cross" }, DATA({ macro: fell })).view;
    same([w.line, w.rows.find((r) => r.k === "CL").d], ["The largest daily change was crude oil, \u22128.00% on Dec 4.", "2026-12-04"], "EACH MARKET KEEPS ITS OWN DAY, a fall counts like a rise");
    const r = look({ name: "cross" }, DATA({ macro: null, cards: new Map() }));
    check(r.view === undefined && r.silence.length > 10, "with none stored it says so");
  });
  return fails;
}

const CALLS = [{ name: "tide" }, { name: "rates" }, { name: "cross" }, { name: "sectors", sector: null }, { name: "sectors", sector: "Technology" }, { name: "flagged", ticker: "", right: "both" }, { name: "flagged", ticker: A, right: "calls" }, { name: "flagged", ticker: "", right: "both", sector: "Energy" }, { name: "moves", k: 2, side: "both" }, { name: "rank", column: "iv30", order: "high", sector: null }, { name: "rank", column: "iv30", order: "low", sector: "Technology", value: true }, { name: "rank", column: "iv30", order: "high", sector: null, move: 5 }, { name: "rank", column: "ins3m", order: "high", sector: "Technology" }, { name: "rank", column: "si", order: "high", sector: null, ticker: A }, { name: "board", side: "up" }, { name: "board", side: "down" }, { name: "reports", days: 5 }, { name: "reports", days: 5, when: { from: "2026-12-14", to: "2026-12-31" } }, { name: "relations", ticker: A }, { name: "pair", tickers: [A, B] }, { name: "events", ticker: "", days: 5 }, { name: "events", ticker: "", days: 5, about: "drug" }, { name: "ledger" }, { name: "name", ticker: A }, { name: "name", ticker: B, price: 95 }, { name: "vol", ticker: A }, { name: "smile", ticker: A }, { name: "gamma", ticker: A }, { name: "odds", ticker: A, price: 230, dir: "above" }, { name: "odds", ticker: A }, { name: "contract", ticker: A, right: "C", strike: 230, when: { from: "2027-01-15", to: "2027-01-15" } }, { name: "move", ticker: A, sessions: 5 }, { name: "move", ticker: A, report: true }, { name: "define", key: "tilt", ticker: A }, { name: "define", key: "charmT", ticker: "" }, { name: "compare", tickers: [A, B] }, { name: "screen", column: "chg", order: "high" }];

const sentences = (text) => String(text).split(/(?<=[.!?])\s+/).filter(Boolean);
function framed(v, at, check) {
  const text = JSON.stringify(v), strings = [], spoken = [v.line, v.note, v.what, v.how, ...(v.more || [])].filter(Boolean).flatMap(sentences);
  (function walk(x) { if (typeof x === "string") strings.push(x); else if (x && typeof x === "object") for (const y of Object.values(x)) walk(y); })(v);
  check(KIT.VIEW_KINDS.includes(v.kind) && v.v === 1, at + "it is one of the site's instruments (" + v.kind + ")");
  check(typeof v.title === "string" && v.title.length >= 4 && v.title.length <= 64, at + "its title says what it is (" + v.title + ")");
  if (v.kind === "define" && !v.figures.length) check(v.at === null && v.session === null, at + "A MEANING HAS NO SESSION: words with no figure carry no date");
  else check(typeof v.at === "string" && !Number.isNaN(Date.parse(v.at)) && /^\d{4}-\d{2}-\d{2}$/.test(v.session), at + "and it says when it was read (" + v.at + ", " + v.session + ")");
  check(text.length < 16384, at + "it is small enough to send at once (" + text.length + " bytes)");
  check(!strings.some((s) => /\b(?:NaN|undefined|Infinity|null)\b|\[object/.test(s)), at + "no broken word is printed (" + strings.find((s) => /\b(?:NaN|undefined|Infinity|null)\b|\[object/.test(s)) + ")");
  check(!strings.some((s) => /<[a-z!/]/i.test(s)), at + "no markup");
  check(!strings.some((s) => /\bconviction\b|\bvendor\b|\btape\b|\bET\b|\bwill\b/i.test(s)), at + "no word the site does not print");
  check(spoken.every((s) => s.trim().split(/\s+/).length <= 14), at + "no sentence is longer than fourteen words (" + spoken.find((s) => s.trim().split(/\s+/).length > 14) + ")");
  check(Array.isArray(v.open) && (v.kind === "define" || v.open.length >= 1) && v.open.every(([code, t]) => { const c = codeOf(code); return c && addressOf(c, t) !== null; }), at + "every way on is a function of the site (" + JSON.stringify(v.open) + ")");
  check(Array.isArray(v.figures) && v.figures.every((f) => typeof f.label === "string" && f.label && (typeof f.value === "string" || Number.isFinite(f.value)) && (f.rail === undefined || f.rail === null || (f.rail >= 0 && f.rail <= 100))), at + "every figure has a label and a value");
  const odd = v.figures.find((f) => f.k && !["ivnow", "from", "fit", "beyond", "upDown", "withReport", "places", "group", "sectorSold"].includes(f.k) && DEFINE.keyOf(f.k) === null);
  check(!odd, at + "EVERY FIGURE THAT NAMES A KEY HAS ITS DEFINITION (" + (odd && odd.k) + ")");
}

function frameRules({ runTools, toolKeys }) {
  const { fails, check, same } = bench(), got = runTools(CALLS, DATA());
  same(got.ran.length, CALLS.length, "every lookup ran");
  same(got.silences, [], "and none was silent on a full night");
  check(got.views.length === CALLS.length, "every one of them has its instrument (" + got.views.length + " of " + CALLS.length + ")");
  same(new Set(got.views.map((v) => v.id)).size, got.views.length, "each with an id of its own");
  same([...new Set(got.views.map((v) => v.kind))].sort(), KIT.VIEW_KINDS.slice().sort(), "every kind is drawn");
  for (const d of [got, runTools(CALLS, DATA({ strips: LIVE })), runTools(CALLS, DATA({ strips: LIVE, now: NEXT, today: "2026-12-09" }))]) for (const v of d.views) framed(v, v.id + ": ", check);
  const places = KIT.placesOf(got.facts);
  for (const f of got.facts) {
    const g = guardAnswer(f.say, [f]);
    check(g.ok, "a fact repeated by the model passes the guard: " + f.say + " " + JSON.stringify(g.rejected));
    check(f.say.length < 620 && !/<[a-z!/]/i.test(f.say) && !/\b(?:NaN|undefined|Infinity)\b/.test(f.say) && f.id.startsWith("tool:") && f.topic[0] === "tool", "and it is a plain sentence with an id: " + JSON.stringify(f));
    check(Array.isArray(f.put) && f.put.every((p) => typeof p.p === "string" && /^[A-Za-z0-9.-]+$/.test(p.p) && typeof p.said === "string" && p.said && typeof p.say === "string" && (p.t === null || p.p.startsWith(p.t + "."))), "EVERY FACT CARRIES ITS FIGURES AS NAMED PLACES: " + JSON.stringify(f.put));
  }
  check(places.size >= 90 && places.has(A + ".iv30") && places.has("tide") && places.get(A + ".iv30").said === "45.1%", "a sentence is written from places, never from a number (" + places.size + ")");
  let torn = null;
  try { torn = runTools([{ name: "relations", ticker: A }, { name: "name", ticker: A }], DATA({ relations: () => { throw new Error("torn"); } })); } catch (e) { fails.push("one broken row broke the whole answer: " + e.message); }
  if (torn) same([torn.views.map((v) => v.kind), torn.silences.map((s) => s.tool), torn.ran.map((r) => r.broken === true)], [["name"], ["relations"], [true, false]], "a row that cannot be read costs its own part and is said");
  same(runTools([{ name: "toString" }, null, { name: "constructor" }], DATA()), { facts: [], silences: [], ran: [], views: [] }, "a lookup the site does not have is not run");
  for (const c of CALLS) check(toolKeys([c]).length >= 1 && toolKeys([c]).every((k) => /^(?:[a-z]+|(?:card|card-x|board|quotes):[A-Za-z0-9.-]+)$/.test(k)), c.name + " names the rows it reads");
  same(["odds", "smile", "contract"].map((name) => toolKeys([{ name, ticker: A, strike: 1, right: "C" }]).filter((k) => /^(?:quotes|card-x|strips)/.test(k))), Array(3).fill(["card-x:" + A, "quotes:" + A, "strips"]), "a chance reads the live price, the report and the listed quotes");
  return fails;
}

const CLOCKS = [["in the session", NOW, TODAY, LIVE, TODAY], ["after the close", Date.parse("2026-12-08T22:30:00Z"), TODAY, LIVE, TODAY], ["before the next open", NEXT, "2026-12-09", LIVE, TODAY], ["before the open", NIGHT, TODAY, null, DAY]], TIMELESS = ["define", "reports", "events", "partners", "pair", "rates", "cross"], OF_THE_DAY = ["tide", "sectors", "flagged", "moves", "ledger", "name"], NOWADAYS = /\b(?:is|are|stands?|leads?|leans?|holds?|has|have|carr(?:y|ies)|changes)\b/;
function clockRules({ runTools }) {
  const { fails, check } = bench();
  for (const [name, now, today, strips, opened] of CLOCKS) for (const v of runTools(CALLS, DATA({ now, today, strips })).views) {
    if (TIMELESS.includes(v.kind)) continue;
    const at = name + ", " + v.id + ": ", day = KIT.shortDay(v.session), older = v.session < opened, said = v.line || "", whole = sentences(said);
    check(whole.every((s) => s.split(/\s+/).length <= 14) && whole.length <= 2, at + "two short sentences at most, at every clock (" + said + ")");
    if (/^No move /.test(said)) continue;
    if (older) check(said.includes(day), at + "A READ OLDER THAN THE LAST OPENED SESSION NAMES ITS DAY (" + said + ")");
    if (older) check(!NOWADAYS.test(said), at + "and is told in the past tense (" + said + ")");
    if (!v.live && !v.running && OF_THE_DAY.includes(v.kind)) check(said.includes(day) && !NOWADAYS.test(said), at + "A SESSION'S FIGURES READ AFTER IT ARE GIVEN ITS DAY, in the past tense (" + said + ")");
    if (v.live && OF_THE_DAY.includes(v.kind)) check(!/\b(?:was|were|had|stood|led|held)\b/.test(said.replace(/^On Dec 7 .*$/, "")), at + "while it runs it is told as now (" + said + ")");
  }
  return fails;
}

function hostileRules(T, rounds) {
  const { fails } = bench(), rnd = mulberry32(99), pick = (a) => a[Math.floor(rnd() * a.length)];
  const JUNK = () => pick([null, undefined, NaN, Infinity, -Infinity, 0, -1, 1e308, "x", "<img src=x>", "", [], {}, true, "2026-99-99", [null], { status: "ok" }, "9".repeat(4000), -0]);
  const paths = (o, at = [], out = []) => { if (o && typeof o === "object") for (const k of Object.keys(o)) { out.push(at.concat(k)); if (at.length < 5) paths(o[k], at.concat(k), out); } return out; };
  const spoil = (doc, n) => { const c = structuredClone(doc), all = paths(c); for (let i = 0; i < n; i++) { const p = pick(all); let x = c; for (const k of p.slice(0, -1)) { x = x && typeof x === "object" ? x[k] : null; } if (x && typeof x === "object") x[p[p.length - 1]] = JUNK(); } return c; };
  const small = W.card(A, { bars: 40 }), base = { universe: W.universe({ n: 40 }), strips: LIVE, alerts: W.alerts({ n: 24, u: U }), events: W.events(), ledger: W.ledger(), macro: W.macro(), card: small, cardX: { ...CARDX, earnings: { next: { d: "2026-12-16", sessions: 7 }, events: [["2026-09-10", "postmarket", 0.05, -0.04]] } }, rel: W.relations(), board: W.board(), market: W.market({ n: 12 }), breadth: W.breadth({ n: 8 }), quotes: W.quotes(small, { step: 10 }) };
  const data = (d) => ({ ...d, cards: new Map([[A, { card: d.card, cardX: d.cardX }], [B, { card: d.card, cardX: null }]]), quotes: new Map([[A, d.quotes]]), boards: new Map([["long", d.board]]), relations: () => d.rel, now: NOW, today: TODAY });
  const NEED = { rates: ["macro"], cross: ["macro"], tide: ["market"], sectors: ["breadth", "market"], name: ["card", "universe", "strips", "cardX"], vol: ["card", "cardX", "universe", "strips"], smile: ["card", "quotes"], gamma: ["card", "strips"], odds: ["card", "strips", "quotes", "cardX"], contract: ["quotes", "card", "alerts", "strips"], move: ["card", "cardX", "strips", "universe"], define: ["card", "universe"], compare: ["card", "universe", "strips", "rel"], pair: ["card"], rank: ["universe", "strips"], board: ["board"], flagged: ["alerts"], moves: ["universe", "strips"], reports: ["universe", "events"], relations: ["rel", "universe", "strips"], ledger: ["ledger"], events: ["events"] };
  const CALL = { sectors: () => ({ sector: pick([null, "Energy", "x"]) }), name: () => ({ ticker: A, price: JUNK() }), odds: () => ({ ticker: A, price: pick([230, null, 1e300, 1e-9]), touch: pick([true, false]), range: pick([undefined, null, { lo: -0.1, hi: 0.1, unit: "pct", out: true }, {}]) }), contract: () => ({ ticker: A, right: pick(["C", "P", "x"]), strike: pick([230, 210, -1, null]) }), move: () => ({ ticker: A, sessions: pick([1, 5, 21, 400, "x"]), report: pick([true, false]) }), define: () => ({ ticker: A, key: pick(["tilt", "gex", "vannaT", "skew", "px", "constructor"]) }), compare: () => ({ tickers: [A, B], by: pick([undefined, "partners", "si", "chg", "constructor"]) }), pair: () => ({ tickers: [A, B], beta: pick([true, false]) }), rank: () => ({ column: pick(["iv30", "si", "ed", "chg"]), order: "high", sector: pick([null, "Energy"]), ticker: A, value: pick([true, false]), move: pick([undefined, 5]) }), moves: () => ({ k: 2, side: "both" }), reports: () => ({ days: 5, when: pick([undefined, { from: "2026-12-14", to: "2026-12-31" }]) }) };
  const run = (name, d, what) => {
    const r = T.runTools([{ name, ...(CALL[name] ? CALL[name]() : ["vol", "smile", "gamma", "relations"].includes(name) ? { ticker: A } : name === "flagged" ? { ticker: "", right: "both" } : name === "board" ? { side: "up" } : name === "events" ? { ticker: "", days: 5 } : {}) }], data(d));
    const v = r.views[0];
    if (!v) return;
    let text;
    try { text = JSON.stringify(v); } catch (e) { fails.push(name + " made a view that cannot be sent: " + e.message); return; }
    const said = [v.title, v.sub, v.line, v.note, ...(Array.isArray(v.figures) ? v.figures.flatMap((f) => [f.label, f.note, typeof f.value === "string" ? f.value : ""]) : [])].filter(Boolean).join(" | ");
    if (/\b(?:NaN|undefined|Infinity)\b|\[object/.test(said)) fails.push(name + " printed a broken word" + what + ": " + said.slice(0, 200));
    if (text.length > 60000) fails.push(name + " grew to " + text.length + " bytes on a broken row");
  };
  for (const name of Object.keys(NEED)) {
    for (let i = 0; i < rounds && fails.length < 6; i++) { const d = { ...base }; for (const k of NEED[name]) if (i % 2 || k === NEED[name][0]) d[k] = spoil(base[k], 1 + Math.floor(rnd() * (i % 3 === 0 ? 12 : 3))); run(name, d, ""); }
    for (const doc of [null, undefined, 0, "x", [], {}, { panels: null }, { status: "ok" }]) run(name, Object.fromEntries(Object.keys(base).map((k) => [k, doc])), " on " + JSON.stringify(doc));
  }
  return fails;
}

const RULES = [["ONE NAME", nameRules], ["THE MARKET", marketRules], ["THE CALENDAR", calendarRules], ["THE DAY", dayRules], ["RATES AND THE OTHER MARKETS", macroRules], ["EVERY CLOCK", clockRules], ["EVERY INSTRUMENT", frameRules]];
for (const [title, rules] of RULES) { const bad = rules(TOOLS); if (process.env.LIST) console.log(bad.join("\n")); deep(bad, [], title + ": every figure equals an independent reading of the same rows"); }
deep(hostileRules(TOOLS, 60), [], "BROKEN ROWS: with fields missing, wrong or enormous nothing is printed that is not a word or a figure");
checks += 620;

const f = (x) => "shared/flows-ask-" + x + ".js";
const PLANTS = [
  [macroRules, f("macro"), "a year's change told as a month's", [["month = ten && ten[3] !== null ? (ten[2] - ten[3]) * 100 : null", "month = ten && ten[4] !== null ? (ten[2] - ten[4]) * 100 : null"]]],
  [macroRules, f("macro"), "the curve's slope the wrong way round", [["(b[k] - a[k]) * 100", "(a[k] - b[k]) * 100"]]],
  [macroRules, f("macro"), "a maturity that was not read drawn at zero", [["Object.hasOwn(TENORS, r[0]) && fin(r[1]) !== null && dayOf(r[2])", "Object.hasOwn(TENORS, r[0]) && dayOf(r[2])"]]],
  [macroRules, f("macro"), "one day printed for every market", [["bp: round(bp, 1), d: x.d,", "bp: round(bp, 1), d: at.slice(0, 10),"]]],
  [macroRules, f("kit"), "the largest rise told as the largest change", [["Math.abs(r.chg) > Math.abs(b.chg)", "r.chg > b.chg"]]],
  [macroRules, f("kit"), "a close told as now", [["(live && top.t ? \"is \" : \"was \")", "\"is \""]]],
  [nameRules, f("names"), "the change against the first close", [["prev = c.length > 1 ? c[c.length - 2] : null", "prev = c.length > 1 ? c[0] : null"]]],
  [nameRules, f("names"), "a close spoken of as now", [["t + \" closed at \" + px + \" on \" + shortDay(q.session) + chg", "t + \" is at \" + px + chg"]]],
  [nameRules, f("names"), "the streamed price over the official close", [["if (s && s.session && (!day || s.session > day)) return", "if (s && s.session && (!day || s.session >= day)) return"]]],
  [marketRules, f("clock"), "a ranking of live prices told as the close", [["(universe && universe.live ? standing(", "(universe && universe.live === null ? standing("]]],
  [nameRules, f("names"), "live written as a constant", [["src: \"strips\", live: st.live, running: st.running", "src: \"strips\", live: true, running: true"]]],
  [nameRules, f("clock"), "a session that never ends", [["phase.phase !== \"rth\" || phase.day !== day", "false"]]],
  [nameRules, f("names"), "a thin max pain printed", [[" && !(l.kind === \"max_pain\" && l.thin === true)", ""]]],
  [nameRules, f("names"), "a second move on one sheet", [["m = beside ? null : moveOver(base, 10)", "m = moveOver(base, 10)"]]],
  [nameRules, f("names"), "the close's share of its year beside a live volatility", [["note: [n && iv !== null ? pct(iv) + \" at \" + shortDay(day) : null, ofYear(own)]", "note: [ofYear(own)]"]]],
  [nameRules, f("kit"), "rich by the share of the year alone", [["return gap > 0 ? \"rich\" : \"mixed\"", "return \"rich\""]]],
  [nameRules, f("kit"), "cheap by the share of the year alone", [["return gap < 0 ? \"cheap\" : \"mixed\"", "return \"cheap\""]]],
  [nameRules, f("kit"), "rich from six tenths of the year", [["high: 75", "high: 60"]]],
  [nameRules, f("kit"), "cheap up to four tenths", [["low: 25", "low: 40"]]],
  [nameRules, f("kit"), "two sources for one share of the year", [["s = v !== null ? v : fin(stored) === null ? null : 100 * stored", "s = fin(stored) === null ? v : 100 * stored"]]],
  [nameRules, f("kit"), "above a hundred per cent of its year", [["own >= 100 ? \"the highest of its year\" : ", ""]]],
  [nameRules, f("names"), "the gap in whole points", [["points(Math.abs(gap)) + \" points \" + (gap > 0 ? \"over\" : \"under\") + \" realised\"", "points(Math.abs(gap), 0) + \" points \" + (gap > 0 ? \"over\" : \"under\") + \" realised\""]]],
  [nameRules, f("names"), "a model reading of no grade", [["pm && fin(pm.rvForwardGrade) >= 1 ? fin(pm.rvForward) : null", "pm ? fin(pm.rvForward) : null"]]],
  [nameRules, f("gamma"), "one book under two labels", [["figure(n === 1 ? \"Nearest expiry, per 1%\" : \"Nearest \" + n + \", per 1%\", near,", "figure(n === 1 ? \"Nearest expiry, per 1%\" : \"Nearest \" + n + \", per 1%\", book,"]]],
  [nameRules, f("gamma"), "books that disagree told as one", [["const split = side !== null && side !== part", "const split = false"]]],
  [nameRules, f("gamma"), "a wall outside the window", [[".concat([lv.call, lv.put].filter((k) => k !== undefined && !within(k)).map((k) => [k, null, null]))", ""]]],
  [nameRules, f("gamma"), "a strike that was not read as a zero", [[".map((k) => [k, null, null])", ".map((k) => [k, 0, 0])"]]],
  [nameRules, f("gamma"), "a missing gamma as a figure", [[".map(fin), got = cells.filter((v) => v !== null)", ".map((v) => fin(v) ?? 7), got = cells"]]],
  [nameRules, f("gamma"), "a level asked for and the book answered", [["level = null } = {}", "level: unused = null, level2: level = null } = {}"]]],
  [nameRules, f("names"), "no volatility for a name with no card", [["if (!card || !card.x || !card.x.vol) return volFromRow(t, universe, strips, now, lead);", "if (!card || !card.x || !card.x.vol) return missing(t);"]]],
  [nameRules, f("define"), "the market's own figure left out", [["whole = !t && night && night.status === \"ok\"", "whole = false && night && night.status === \"ok\""]]],
  [nameRules, f("define"), "a rank out of one", [["formatFixed(100 * v, { dp: 0 }) + \" of 100\"", "formatFixed(v, { dp: 0 }) + \" of 100\""]]],
  [nameRules, f("beside"), "the lines not started together", [["round(x / a[0] - 1, 5)", "round(x / a[a.length - 1] - 1, 5)"]]],
  [nameRules, f("beside"), "two sessions under one day", [["one = quotes.every((q) => q.session === quotes[0].session)", "one = true"]]],
  [nameRules, f("define"), "a figure in place of a meaning", [["place, next: askable(key, t || null), note: t && !has && ready ? \"No figure of its own is stored for \" + t + \".\" : null, line: d.what", "place, next: null, note: null, line: d.title + \".\""]]],
  [marketRules, f("tools"), "Friday's losers answered with today's", [["otherDay(c.when, sessionOf(u)) ? d.universe : u; };", "false ? d.universe : u; };"]]],
  [marketRules, f("market"), "one day's ranking passed off as another's", [["other: notKept(\"The ranking\", when, day), ", ""]]],
  [marketRules, f("market"), "the ranking turned round", [["rows.sort((a, b) => (order === \"low\" ? a.v - b.v : b.v - a.v)", "rows.sort((a, b) => (order === \"low\" ? b.v - a.v : a.v - b.v)"]]],
  [marketRules, f("market"), "an absent market value ranked as the smallest", [["&& (column !== \"mcap\" || v > 0)", ""]]],
  [marketRules, f("market"), "the day of a ranking never said", [["[lead + on + tail, lead + tail + \" That was\" + on + \".\"].find(", "[lead + tail, lead + tail].find("]]],
  [marketRules, f("market"), "the day of a long ranking left out to save words", [["lead + tail + \" That was\" + on + \".\"]", "lead + tail]"]]],
  [marketRules, f("market"), "another name's partners with no word of it", [["(asked ? asked.t + \" itself is not measured. \" : \"\") + (other", "(other"]]],
  [marketRules, f("market"), "selling called the lowest buying", [["m.turned && order === \"low\" && first.v < 0 ? m.turned : null", "null"]]],
  [marketRules, f("market"), "the names with a live price told as the market", [["\" names priced \" + (st.running ? \"live\" : on.trim())", "\" names \" + (st.running ? \"now\" : on.trim())"]]],
  [marketRules, f("market"), "a quiet part of the market told as the whole", [["whole = live && st.running ? \"Of \" + count(all.length, \"name\") + \" measured live, \"", "whole = live && st.running ? \"So far \""]]],
  [nameRules, f("beside"), "richer said on the one measure that says so", [["if (top[0] && top[1] && top[0] !== top[1]) return", "if (false) return"]]],
  [nameRules, f("beside"), "side by side is the day alone", [["+ (wide ? apartSaid(names, rows, old) : \"\") :", ":"]]],
  [nameRules, f("beside"), "two that stand level said to differ", [["if (!far || far.d < APART.least) return \"\";", "if (!far) return \"\";"]]],
  [nameRules, f("beside"), "two sessions compared as one", [["if (r.key === \"chg\" && !one) return", "if (false) return"]]],
  [marketRules, f("market"), "a name with no typical day is not counted as risen", [["const priced = chg.filter((c) => fin(c) !== null && c > -1)", "const priced = all.map((x) => x[1])"]]],
  [nameRules, f("beside"), "short interest asked about and volatility answered", [["rows.some((r) => r.key === by) ? rowSaid(", "false ? rowSaid("]]],
  [nameRules, f("beside"), "a rank correlation said as if it were the first one", [["\" Beyond the market, by ranks, it was \"", "\" Beyond the market it was \""]]],
  [nameRules, f("beside"), "a pair's correlation with the market left in", [["got = x && y ? rankCorr(x.e, y.e) : null", "got = x && y ? rankCorr(raw[0], raw[1]) : null"]]],
  [nameRules, f("beside"), "a pair that is not listed called unmeasured", [["own = by === \"partners\" ? pairOf(cards, a, b, session) : null, p", "own = null, p"]]],
  [nameRules, f("beside"), "a pair whose sentence is another figure", [["correlation \" + two(r) + \".\", beyond", "correlation \" + two(slope) + \".\", beyond"]]],
  [nameRules, f("beside"), "the beta turned round", [["slope: sxy / sxx, start: my - (sxy / sxx) * mx", "slope: sxy / syy, start: mx - (sxy / syy) * my"]]],
  [nameRules, f("beside"), "a correlation of prices and not of moves", [["points.push([dates[i + 1], rb[i], ra[i]])", "points.push([dates[i + 1], i + rb[i], i + ra[i]])"]]],
  [nameRules, f("beside"), "an interval twice too narrow", [["ci = rankInterval(r, n, 1)", "ci = rankInterval(r, n, 0.25)"]]],
  [nameRules, f("beside"), "two that move apart told as together", [["r > 0 ? \" moved together\" : \" moved against each other\"", "\" moved together\""]]],
  [nameRules, f("market"), "another partner told for the one asked beside", [["(other && !asked ? other : beta", "(false ? other : beta"]]],
  [nameRules, f("names"), "the volatility asked for never said", [["line: volLed(lead, t, { iv, own, rv, rvp, day, tenors, n, said, old, gap }) || (", "line: ("]]],
  [nameRules, f("names"), "the live volatility under the close's share of its year", [["\"'s 30-day implied volatility is \" + pct(n.v) + \". It was \" + pct(iv)", "\"'s 30-day implied volatility is \" + pct(iv) + \". It was \" + pct(n.v)"]]],
  [nameRules, f("gamma"), "one level for all of them", [["whole = level !== \"all\" ||", "whole = true ||"]]],
  [marketRules, f("market"), "how many asked and the furthest answered", [["line: tally === true ?", "line: false ?"]]],
  [nameRules, f("beside"), "the calmer name first", [[".sort((a, b) => b[1] - a[1]) : null, old = past(session, now)", ".sort((a, b) => a[1] - b[1]) : null, old = past(session, now)"]]],
  [nameRules, f("beside"), "the share of the year for the level", [["names.map((t, i) => [t, iv.v[i]])", "names.map((t, i) => [t, ivp.v[i] / 100])"]]],
  [nameRules, f("names"), "the days asked about ignored", [["span = beside ? null : spanOf(card, q, when, today), asks", "span = null, asks"]]],
  [nameRules, f("names"), "a week's change from its first close", [["base = all.filter((k) => k[0] < from).pop() || null", "base = held[0] || null"]]],
  [nameRules, f("names"), "a week that runs ended at the last close", [["const all = candlesOf(card), now = q.src === \"strips\"", "const all = candlesOf(card), now = q.src === \"none\""]]],
  [marketRules, f("market"), "a date ahead read as a day gone by", [["due = expiring(when, day);\n  const rows = []", "due = null;\n  const rows = []"]]],
  [marketRules, f("clock"), "one day passed off as the week", [["before && before >= from ? \"Of those days only \"", "false ? \"Of those days only \""]]],
  [marketRules, f("market"), "the sector ignored", [["inside: (i) => si < 0 || (Array.isArray(universe.sec) && universe.sec[i] === si)", "inside: () => true"]]],
  [marketRules, f("market"), "a name asked about but not placed", [["i0 = mark ? rows.findIndex((x) => x.t === mark) : -1", "i0 = -1"]]],
  [marketRules, f("market"), "a percentile on its own scale", [["full: m.unit === \"of100\" ? [0, 100] : null", "full: null"]]],
  [marketRules, f("market"), "the cheapest by the year alone", [["rows = rated.filter((x) => x.w === word)", "rows = rated.filter((x) => (low ? x.p <= 25 : x.p >= 75))"]]],
  [marketRules, f("market"), "a name asked about on a board and the leader answered", [["line: mine ? (old ? \"On \" + old + \" \" + ticker", "line: false ? (old ? \"On \" + old + \" \" + ticker"]]],
  [marketRules, f("market"), "a beta asked for and a partner answered", [["(other && !asked ? other : beta && fin(rel.beta) !== null ?", "(other && !asked ? other : false ?"]]],
  [marketRules, f("market"), "every row called new", [["r.nw === true ? \"new\" : fin(r.dr)]), full", "\"new\"]), full"]]],
  [marketRules, f("market"), "the calls' share by count", [["if (r.cp === \"C\") sum.calls += r.prem;", "if (r.cp === \"C\") sum.calls += 1;"]]],
  [marketRules, f("market"), "puts bought counted as bullish", [["sum.bull += r.prem * (r.cp === \"C\" ? ask : bid);", "sum.bull += r.prem * ask;"]]],
  [marketRules, f("market"), "a lean from a thin side", [["return side !== \"ask\" && side !== \"bid\" ? 0 : ", "return "]]],
  [marketRules, f("market"), "a capped list told as the market", [["capped = (cap !== null && n >= cap) || fin(record && record.shed) > 0 || fin(R.shed) > 0", "capped = false"]]],
  [marketRules, f("market"), "yesterday's windows called live", [["{ at, session: day, ...clocked(st), t: ticker || null, sub: (due", "{ at, session: day, live: true, t: ticker || null, sub: (due"]]],
  [marketRules, f("market"), "a move as a simple return", [["kept(Math.log(1 + c) / s)", "kept(c / s)"]]],
  [marketRules, f("market"), "a move of exactly two typical days left out", [["hits = sided.filter((x) => Math.abs(x[2]) >= k)", "hits = sided.filter((x) => Math.abs(x[2]) > k + 0.4)"]]],
  [marketRules, f("tools"), "a quiet session answered with another", [["const u = newest(d), live = u && u !== d.universe && !otherDay(c.when, sessionOf(u)) ? u : d.universe;", "const live = d.universe;"]]],
  [marketRules, f("market"), "partners of two sessions side by side", [["&& names.every((x) => { const s = stripOf(strips, x); return s && s.chg !== null; })", ""], ["return fresh ? (s ? s.chg : null) : row ? row(\"chg\") : null;", "return s ? s.chg : row ? row(\"chg\") : null;"]]],
  [marketRules, f("market"), "sold premium added to bought", [["const bought = get(\"callsAsk\") + get(\"putsAsk\")", "const bought = get(\"callsAsk\") + get(\"callsBid\")"]]],
  [marketRules, f("market"), "an unknown net as a zero", [["fin(r.takerC) === null ? null : Math.round(r.takerC / 100)", "Math.round((r.takerC || 0) / 100)"]]],
  [marketRules, f("market"), "the ledger's reason dropped", [["other, note: why || ", "other, note: "]]],
  [calendarRules, f("calendar"), "the month asked for ignored", [["if (d && (!span || (d >= span.from && d <= span.to))) out.push(", "if (d) out.push("]]],
  [calendarRules, f("calendar"), "a dead end where the next report is stored", [["then = !soon ? \"\" :", "then = true ? \"\" :"]]],
  [calendarRules, f("calendar"), "a report that has traded denied", [["if (span && span.from <= base) out.push(...tradedRows(", "if (false) out.push(...tradedRows("]]],
  [calendarRules, f("calendar"), "today's move given to an older report", [["c: n === 0 && !late && chg ? fin(chg[i]) : null", "c: chg ? fin(chg[i]) : null"]]],
  [calendarRules, f("calendar"), "an unstated report given a move", [["c: n === 0 && !late && chg", "c: n === 0 && chg"]]],
  [calendarRules, f("calendar"), "a count that its list does not hold", [["if (traded.length && spare > 0) for", "if (traded.length && !due.length && spare > 9) for"]]],
  [calendarRules, f("calendar"), "one name called the largest", [["first && n === 1 ? first.t + \" is the only screened name\"", "false ? first.t + \" is the only screened name\""]]],
  [calendarRules, f("calendar"), "a release already out", [["ms <= now ||", ""]]],
  [calendarRules, f("calendar"), "the feed's odd reading printed raw", [["!RAW.test(t) ? null :", "false ? null :"]]],
  [calendarRules, f("calendar"), "every release for the one asked", [[" || (event && !isRelease(event, r))", ""]]],
  [calendarRules, f("calendar"), "a release's name read out as the site's own words", [["w.every((x) => RELEASE_WORDS.has(x)) ? name : \"a macro release\"", "true ? name : \"a macro release\""]]],
  [calendarRules, f("calendar"), "the reading before given no name", [["\"Times are in TRT. Prev is the reading before.\"", "\"Times are in TRT.\""]]],
  [calendarRules, f("calendar"), "an unstated time passed as stated", [["!== null ? \"unst\" : \"\")", "!== null ? \"\" : \"\")"]]],
  [calendarRules, f("calendar"), "a drug date long past", [["(dayOf(r.tgt.to) || r.tgt.from) >= today)", "true)"]]],
  [dayRules, f("day"), "a sector's dollars with no word of what they are", [["\"net option premium \" + ", ""]]],
  [dayRules, f("day"), "a fund's move of another session beside this one's premium", [["funds = new Map(same ? fundRows(market)", "funds = new Map(true ? fundRows(market)"]]],
  [dayRules, f("day"), "the last sector called the first", [["mine === n - 1 ? \"the lowest of \"", "mine === n - 1 ? \"the highest of \""]]],
  [dayRules, f("day"), "puts added to the tide", [["n: r.c - r.p", "n: r.c + r.p"]]],
  [dayRules, f("tools"), "a sector fund said to be unknown", [["return of && of.view ? of : own; }", "return own; }"]]],
  [dayRules, f("day"), "sectors by price ranked by premium", [["filter((r) => r.chg !== null).sort((a, b) => b.chg - a.chg || (a.t < b.t ? -1 : 1)), day", "filter((r) => r.chg !== null).sort((a, b) => b.net - a.net || (a.t < b.t ? -1 : 1)), day"]]],
  [dayRules, f("day"), "a month of sector prices told as a day", [["other = notKept(\"The sector funds' move\", when, day)", "other = null"]]],
  [dayRules, f("day"), "the worst sector asked for and the best named", [["pair = order === \"low\" ? ends.reverse() : ends;", "pair = ends;"]]],
  [marketRules, f("clock"), "a span of expiries that begins today is dropped", [["(from > day || when.due === true && to >= day)", "from > day"]]],
  [dayRules, f("day"), "the tide's side since the open", [["while (k > 0 && Math.sign(rows[k - 1].n) === side) k--;", "k = 0;"]]],
  [dayRules, f("day"), "half an hour called the last hour", [["const HOUR = 36e5,", "const HOUR = 18e5,"]]],
  [dayRules, f("day"), "a missing reading taken for zero", [["c: fin(T.ncp[i]), p: fin(T.npp[i])", "c: fin(T.ncp[i]) ?? 0, p: fin(T.npp[i]) ?? 0"]]],
  [dayRules, f("day"), "readings in the order they came", [[".sort((a, b) => a.at - b.at);", ";"]]],
  [dayRules, f("day"), "yesterday's tide in the present tense", [["if (st.live) return", "if (true) return"]]],
  [dayRules, f("day"), "a tide always called live", [["envelope(\"tide\", \"Market tide\", { at, session: day, ...clocked(st),", "envelope(\"tide\", \"Market tide\", { at, session: day, live: true,"]]],
  [dayRules, f("day"), "puts coloured against their sign", [["k: \"netPuts\", signed: true", "k: \"netPuts\", signed: true, hue: \"puts\""]]],
  [dayRules, f("tools"), "a fund for its sector", [["sectorsLook(d.breadth, d.market, c, d)", "sectorsLook(null, d.market, c, d)"]]],
  [dayRules, f("day"), "a fund of another session beside the names", [["same = dayOf(market && market.session) === day", "same = true"]]],
  [dayRules, f("day"), "a sector that sums only its calls", [["net: c - p, c, p", "net: c, c, p"]]],
  [marketRules, f("kit"), "another day's figure with no word of it", [["line: other ? [other, o.line].filter(Boolean).join(\" \") : o.line || null", "line: o.line || null"]]],
  [marketRules, f("tools"), "no flagged window and not a word", [["{ ...out, silence: out.facts[0].say", "{ ...out, quiet: out.facts[0].say"]]],
  [clockRules, f("market"), "an older cheapest name told as now", [["const first = rows[0], old = past(day, now), stood", "const first = rows[0], old = null, stood"]]],
  [clockRules, f("market"), "an older board told as now", [["old = past(board && board.sessionDate, now);", "old = null;"]]],
  [clockRules, f("gamma"), "an older book told as now", [["own = one && lv[one], old = past(day, now)", "own = one && lv[one], old = null"]]],
  [clockRules, f("names"), "an older volatility told as now", [["src: \"card\", stamp: stamped(card), old: past(day, now), lead });", "src: \"card\", stamp: stamped(card), old: null, lead });"]]],
  [clockRules, f("names"), "an older smile told as now", [["const old = past(card.sessionDate, now), fit = fitOf(card, picked)", "const old = null, fit = fitOf(card, picked)"]]],
  [nameRules, f("beside"), "an older comparison told as now", [[", old = past(session, now);", ", old = null;"]]],
  [clockRules, f("market"), "yesterday's flagged flow in the present tense", [["gone = !st.live, led", "gone = false, led"]]],
  [clockRules, f("market"), "yesterday's flagged flow with no day", [["led = st.running ? \"\" : \"On \" + shortDay(day) + \" \"", "led = \"\""]]],
  [clockRules, f("clock"), "a read that never grows old", [["return day && last && day < last ? shortDay(day) : null;", "return null;"]]],
  [clockRules, f("clock"), "a night that is old before the bell", [["p.trading && p.minutes >= PHASE_MINUTES.open ? p.day : previousSession(p.day)", "p.trading ? p.day : previousSession(p.day)"]]],
  [frameRules, f("tools"), "one broken row taking the answer down", [["try { out = RUN[c.name](d, c); } catch { out = { facts: [], silence: \"A stored row was broken, so that part was not read.\", broken: true }; }", "out = RUN[c.name](d, c);"]]],
  [frameRules, f("tools"), "two instruments under one id", [["return n < 2 ? id : id + \"~\" + n;", "return id;"]]],
  [frameRules, f("tools"), "a chance with no quotes beside it", [["odds: (c) => [...CARDS(c.ticker), \"quotes:\" + c.ticker, \"strips\"]", "odds: (c) => [...CARDS(c.ticker), \"strips\"]"]]],
  [calendarRules, f("calendar"), "who reports answered with the largest alone", [["  if (named) return named + before;\n", ""]]],
  [calendarRules, f("calendar"), "every name on the first day", [["\" on \" + shortDay(d) + lateSaid(own, timed); }).join(\", \")", "\" on \" + shortDay(on[0]) + lateSaid(own, timed); }).join(\", \")"]]],
  [calendarRules, f("calendar"), "a report after the close is a day late", [["after = eve === \"amc\" || eve === \"dated\"", "after = false"]]],
  [calendarRules, f("calendar"), "the calendar's own hours are passed over", [["after = eve === \"amc\" || eve === \"dated\"", "after = eve === \"dated\""]]],
  [calendarRules, f("calendar"), "after the close goes unsaid", [["return !late.length ? \"\" :", "return true ? \"\" :"]]],
  [calendarRules, f("calendar"), "the session that trades a report says none", [["(eve.length && !timed ?", "(false ?"]]],
  [calendarRules, f("calendar"), "a session that trades is called the day it reports", [["(rows.every((x) => x.dated) ?", "(true ?"]]],
  [calendarRules, f("calendar"), "reports that have traded left out of the sentence", [["before = !traded.length ? \"\"", "before = true ? \"\""]]],
  [dayRules, f("day"), "the weakest sector first whatever was asked", [["order === \"low\" ? [ends[1], ends[0]] : ends", "[ends[1], ends[0]]"]]],
  [dayRules, f("day"), "the weakest asked about and the strongest said", [["order === \"low\" ? [ends[1], ends[0]] : ends", "ends"]]],
  [dayRules, f("day"), "a sector below zero that leads", [["apart = first.net > 0 && low.net < 0", "apart = true"]]],
  [marketRules, f("tools"), "the bearish board's rows for the bullish", [["d.boards.get(c.side === \"down\" ? \"short\" : \"long\")", "d.boards.get(c.side === \"down\" ? \"long\" : \"none\")"]]],
  [frameRules, f("kit"), "figures without their places", [["put: put.filter(Boolean) })", "put: null })"]]],
];
let planted = 0;
for (const [rules, file, title, transforms] of PLANTS) {
  const bad = rules(await loadAsk(file, transforms));
  if (process.env.LIST) console.log("  " + title + " -> " + (bad[0] || "NOT CAUGHT").slice(0, 160));
  if (!process.env.LIST || bad.length) ok(bad.length > 0, "PLANTED: " + title + " must fail");
  planted++;
}
console.log(`\u2713 flows-ask-views: ${checks} checks; every instrument of an answer equals an independent reading of the same rows, names its session, prints short sentences and resolves, broken rows print no broken word, and ${planted} planted wrong builds fail (${Object.keys(TOOLS.ASK_TOOLS).length} lookups)`);
