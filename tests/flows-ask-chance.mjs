import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { addSessions } from "../shared/flows-calendar.js";
import { guardAnswer } from "../shared/flows-ask.js";
import { mulberry32 } from "../shared/flows-stats.js";
import * as W from "./lib/ask-world.mjs";
import { loadAsk } from "./lib/ask-variant.mjs";
import * as CHANCE from "../shared/flows-ask-chance.js";

const { A, B, DAY, TODAY, NOW, Phi } = W;
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const near = (a, b, tol) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const file = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const words = (s) => s.trim().split(/\s+/).length;
const whole = (day) => ({ kind: "day", from: day, to: day, aim: day });
const CLOSED = Date.parse("2026-12-08T06:00:00.000Z"), EXP = "2027-01-15";

const chart = (() => {
  const box = { globalThis: null, window: undefined, Date, Math, Number, Object, Array, String, JSON, Float64Array, Map, Set, isFinite };
  box.globalThis = box;
  vm.createContext(box);
  vm.runInContext(file("assets/js/flows-quant-read.bundle.js") + "\n" + file("assets/js/flows-quant-odds.bundle.js") + "\nglobalThis.FQ=FlowsQuant;", box);
  vm.runInContext(file("assets/js/flows-ticker-odds.js"), box);
  return { Q: box.FQ.odds, gate: box.FQ.smileGate, ...box.__FlowsOddsTest };
})();
const pctOf = (v, dp) => (v * 100).toFixed(dp) + "%";
const { share, rest } = chart.words(pctOf);

const rnd = mulberry32(41), DECK = Array.from({ length: 40 }, (_, i) => {
  const S = Math.round(100 * (12 + 780 * rnd() * rnd())) / 100, t = "SY" + String.fromCharCode(65 + (i % 26)) + String(200 + i), spot = Math.round(S * (1 + 0.012 * (rnd() - 0.5)) * 1e4) / 1e4;
  return { t, S, spot, card: W.card(t, { S, spot, seed: 100 + i, level: 0.45 + 1.5 * rnd(), rho: -0.7 + 0.9 * rnd() }), move: 0.16 * (rnd() - 0.5) };
});

const liveOf = (deck) => ({ status: "ok", session: TODAY, readAt: new Date(NOW).toISOString(), fresh: { readAt: new Date(NOW).toISOString() }, fields: ["px", "chg", "iv30"], rows: Object.fromEntries(deck.map((d) => [d.t, [Math.round(d.S * (1 + d.move) * 1e4) / 1e4, d.move, 0.4]])) });
const UNIVERSE = W.universe(), held = new Map(), quotesOf = (card) => { if (!held.has(card)) held.set(card, W.quotes(card)); return held.get(card); };
const world = (card, o = {}) => ({ cards: new Map([[card.ticker, { card, cardX: W.cardX({ ticker: card.ticker }) }]]), quotes: o.quotes || new Map([[card.ticker, quotesOf(card)]]), universe: UNIVERSE, strips: null, alerts: null, now: CLOSED, today: TODAY, ...o });

const charted = new Map();
function asChart(card, bar, px, at, cardX) {
  const key = [card.ticker, bar, px, at].join("|");
  if (!charted.has(key)) charted.set(key, chartModel(card, bar, px, at, cardX));
  return charted.get(key);
}
function chartModel(card, bar, px, at, cardX) {
  const own = card.panels.context.candles, now = chart.lastOf(bar, px, null, own[own.length - 1]);
  return chart.Q.oddsModel(JSON.parse(JSON.stringify(card)), { smileGate: chart.gate, ...chart.Q.readsOf(cardX), now: { ...now, at } });
}

const LOOSE = W.card(A, { fit: 3 / 14 }), WIDE = new Map([[A, W.quotes(LOOSE, { half: 0.06 })]]), CARD = W.card(), LATE = new Map([[A, W.quotes(CARD, { at: "2026-12-08T20:38:00.000Z" })]]);

function battery(T, deck = DECK, C = CHANCE) {
  const fails = [], check = (c, m) => { if (!c && !fails.includes(m)) fails.push(m); }, step = (name, f) => { try { f(); } catch (e) { fails.push(name + " threw: " + e.message); } };
  const run = (call, d) => T.runTools([call], d), view = (call, d) => { const r = run(call, d); return r.views[0] || { silence: r.silences.map((s) => s.say).join(" ") }; };
  const said = (r, key) => { for (const f of r.facts) for (const p of f.put || []) if (p.p === key) return p; return null; };

  step("forty cards", () => {
    const strips = liveOf(DECK);
    for (const live of [true, false]) for (const d of deck) {
      const data = world(d.card, live ? { strips, now: NOW } : {}), px = live ? strips.rows[d.t][0] : d.S, m = asChart(d.card, live ? TODAY : DAY, px, live ? NOW : CLOSED, data.cards.get(d.t).cardX), h = chart.Q.horizonOf(m, null), at = d.t + (live ? " live" : " closed");
      if (!m.ok || !h) { check(false, at + ": the chart reads the card"); continue; }
      for (const [K, dir] of [[px, "above"], [px * 1.07, "above"], [px * 0.94, "below"]]) {
        const up = chart.Q.above(m, h.s, K), want = dir === "below" ? 1 - up : up, r = run({ name: "odds", ticker: d.t, price: K, dir }, data), v = r.views[0];
        check(v && v.exp === h.expiry && v.s === h.s, "A SENTENCE AND THE CHART STAND ON ONE EXPIRY (" + at + ")");
        check(v && near(v.p, want, 2e-8) && said(r, d.t + ".odds").said === (dir === "below" ? share(1 - up) : share(up)), "A SENTENCE AND THE CHART PRINT ONE CHANCE, LIVE AND CLOSED (" + at + " " + dir + ")");
      }
      const e = run({ name: "odds", ticker: d.t, price: px * 1.03 }, data), up = chart.Q.above(m, h.s, px * 1.03);
      check(said(e, d.t + ".odds.above").said === share(up) && said(e, d.t + ".odds.below").said === rest(up), "with no side stated both chances are the chart's two labels (" + at + ")");
      if (live) { const p = chart.Q.above(m, h.s, px), r = run({ name: "odds", ticker: d.t, move: 0, dir: "above" }, data); const before = asChart(d.card, DAY, d.S, CLOSED, data.cards.get(d.t).cardX), was = chart.Q.above(before, chart.Q.horizonOf(before, null).s, d.S); check(near(r.views[0].p, p, 2e-8) && near(p, was, 0.02), "A RISE ON THE DAY DOES NOT LOWER THE CHANCE OF FINISHING HIGHER (" + at + " " + p.toFixed(3) + ", " + was.toFixed(3) + " before a move of " + d.move.toFixed(3) + ")"); }
    }
    const pairs = deck.map((d) => [d.move, view({ name: "odds", ticker: d.t, move: 0, dir: "above" }, world(d.card, { strips, now: NOW })).p]), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, mx = mean(pairs.map((x) => x[0])), my = mean(pairs.map((x) => x[1])), slope = pairs.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / pairs.reduce((s, [x]) => s + (x - mx) ** 2, 0);
    check(deck.length < 30 || Math.abs(slope) < 0.35, "ACROSS FORTY NAMES THE DAY'S MOVE DOES NOT TILT THE CHANCE (slope " + slope.toFixed(2) + ")");
  });

  const card = CARD, S = card.engine.spot, e = card.engine.expiries[2], closed = world(card), strips = W.strips(closed.universe), open = world(card, { strips, now: NOW });
  const at = (K) => W.aboveAt(e, K), s0 = (o, d = closed) => run({ name: "odds", ticker: A, ...o }, d);

  step("closed", () => {
    for (const [K, dir] of [[230, "above"], [190, "below"], [214.36, "above"], [160, "above"], [260, "above"]]) {
      const v = s0({ price: K, dir }).views[0], want = dir === "below" ? 1 - at(K) : at(K);
      check(v.exp === EXP && near(v.p, want, 5e-5), "at the close the chance is the slope of the call price (" + v.p + ", " + want.toFixed(6) + ")");
      const law = W.lawVol * Math.sqrt(e.sessions / 252), over = Phi(Math.log(e.forward.F / K) / law - law / 2), own = said(s0({ price: K, dir }), A + ".odds.model");
      check(own && near(Number(own.v), dir === "below" ? 1 - over : over, 0.012) && own.side === dir, "and the site's model answers the same question (" + own.v + ")");
    }
  });

  step("two sides", () => {
    const up = 235.8, down = 192.92, out = s0({ range: { lo: down / S - 1, hi: up / S - 1, unit: "pct", out: true } }), inside = s0({ range: { lo: down, hi: up, unit: "price", out: false } }), want = at(down) - at(up);
    check(near(inside.views[0].p, want, 1e-4) && near(out.views[0].p, 1 - want, 1e-4), "A RANGE IS READ ON BOTH SIDES: inside and outside add to one (" + inside.views[0].p + ", " + out.views[0].p + ")");
    check(said(inside, A + ".odds").side === "between" && said(out, A + ".odds").side === "outside" && inside.views[0].marks.length === 2 && / (?:between 192\.92 and 235\.80|in 192\.92\u2013235\.80) /.test(inside.views[0].line), "and said so (" + inside.views[0].line + ")");
    const even = s0({ range: { lo: -0.1, hi: 0.1, unit: "pct", out: true } }).views[0];
    check(near(even.p, 1 - (at(S * 0.9) - at(S * 1.1)), 1e-4) && /finishes beyond \u00b110% on Jan 15\.$/.test(even.line), "ten per cent either way is two tails, not one (" + even.line + ")");
    const wide = s0({ range: { lo: 192.92, hi: 1235.8, unit: "price", out: false } }).views[0].line;
    check(/ by Jan 15\.$| on Jan 15\.$/.test(inside.views[0].line) && / on Jan 15\.$/.test(wide), "THE DAY IS NEVER THE WORD LEFT OUT: a long range is written shorter first (" + inside.views[0].line + " / " + wide + ")");
    const KINDS = [{ kind: "above", k: 1234.5 }, { kind: "below", k: 1234.5 }, { kind: "above", k: 236, pct: [0.125] }, { kind: "below", k: 190, side: "below", pct: [-0.125] }, { kind: "between", lo: 1111.11, hi: 1235.8 }, { kind: "outside", lo: 1111.11, hi: 1235.8 }, { kind: "between", k: null, lo: 190, hi: 235, pct: [-0.125, 0.125] }, { kind: "outside", k: null, lo: 190, hi: 235, pct: [-0.125, 0.125] }];
    const every = (o) => KINDS.flatMap((a) => [[false, null, 0.42], [true, null, 0.42], [true, null, 0.4252], [true, "26 to 62%", 0.42]].map(([loose, range, hi]) => C.chanceLine([0.42, hi], C.eventSaid("GOOGL", { k: null, ...a }, "Jan 15", false), { loose, range, ...o }))), told = every({}), older = every({ old: "Dec 7" }), paired = every({ old: "Dec 7", more: " Finishing above it was 21%." });
    check(told.length === 32 && told.filter((x) => / about /.test(x)).length === 8 && told.every((x) => / Jan 15\.$/.test(x) && x.split(" ").length <= 14 && !/undefined|NaN|null/.test(x)), "EVERY HEADLINE OF A CHANCE KEEPS ITS DAY, IN FOURTEEN WORDS: " + told.filter((x) => !/ Jan 15\.$/.test(x) || x.split(" ").length > 14).join(" / "));
    const parts = (x) => x.split(/(?<=[a-z0-9%]\.)\s+(?=[A-Z])/);
    check([...older, ...paired].every((x) => / Dec 7\b/.test(x) && / (?:Jan 15)\b/.test(x) && /^(?:On Dec 7 (?:options|quotes)|Options priced|Quotes allowed) /.test(x) && parts(x).length <= 2 && parts(x).every((y) => y.split(" ").length <= 14)), "A CHANCE OF AN OLDER READ NAMES ITS DAY, in the past tense and two short sentences: " + [...older, ...paired].find((x) => !/ Dec 7\b/.test(x) || parts(x).length > 2 || parts(x).some((y) => y.split(" ").length > 14)));
    const either = s0({ price: 230 }), v = either.views[0], a = Number.parseInt(said(either, A + ".odds.above").said, 10), b = Number.parseInt(said(either, A + ".odds.below").said, 10);
    check(a + b === 100 && v.figures.some((f) => /below/.test(f.label)) && / above 230, .* below, on Jan 15\.$/.test(v.line), "NO SIDE STATED IS NOT ABOVE: both chances are printed and add to 100 (" + v.line + ")");
  });

  step("touch", () => {
    for (const K of [235, 250, 196]) {
      const r = s0({ price: K, touch: true }), v = r.views[0], fin = K > S ? at(K) : 1 - at(K), t = said(r, A + ".touch"), f = said(r, A + ".odds");
      check(v.p > fin * 1.35 && v.p < fin * 2.6 && v.p <= 1, "A TOUCH IS NOT A FINISH: near twice as likely (" + K + ": " + v.p + " against " + fin.toFixed(4) + ")");
      check(t.said === share(v.p) && f.said === share(fin) && f.side === (K > S ? "above" : "below") && / touches /.test(v.line) && / Finishing (above|below) it is /.test(v.line), "the two are printed side by side (" + v.line + ")");
      check([v.note, ...v.more].some((n) => /^Touching is solved along the same curves, day by day\.$/.test(n || "")), "and one line says how the first is worked out");
    }
    const k = 236, hold = s0({ price: k, touch: true, stay: true, dir: "below" }).views[0], met = s0({ price: k, touch: true }).views[0];
    check(near(hold.p + met.p, 1, 1e-7) && / stays below 236 /.test(hold.line), "staying below is not touching (" + hold.line + ")");
    const free = s0({ price: k, touch: true, stay: true, dir: null }).views[0], less = s0({ move: 0.1, dir: "below" }).views[0], more = s0({ move: 0.1, dir: "above" }).views[0], add = s0({ add: 10 }).views[0], green = s0({ move: 0, dir: "above", base: "close" }, open).views[0];
    check(near(free.p, hold.p, 1e-9) && / stays below 236 /.test(free.line), "never touching a level keeps the side the price stands on");
    check(near(less.p + more.p, 1, 1e-7) && / below 235\.80 /.test(less.line) && / gains 10% or more by Jan 15\.$/.test(more.line), "RISING LESS THAN TEN PER CENT IS NOT FALLING TEN (" + less.line + ")");
    check(near(add.k, S + 10, 1e-6) && near(green.k, 220.5 / (1 - 11 / 400), 0.02) && near(s0({ move: 0, dir: "above" }, open).views[0].k, 220.5, 1e-6), "dollars are counted from the price now, and up on the day from the close before (" + green.line + ")");
    check(/already above 200/.test(view({ name: "odds", ticker: A, price: 200, touch: true, stay: true, dir: "below" }, closed).silence), "a level already broken is said so");
  });

  step("dates", () => {
    const day0 = W.card(), day = "2026-12-08";
    day0.engine.expiries.unshift({ ...JSON.parse(JSON.stringify(day0.engine.expiries[0])), expiry: day, dte: 1, sessions: 1, hSessions: 1, T: 1 / 365 });
    const e0 = day0.engine.expiries[0]; e0.forward.F = S; e0.smile.params.a *= 0.25; e0.smile.params.b *= 0.25; e0.smile.kq = [-0.12, 0.1];
    const now = { ...whole(TODAY), kind: "today" }, v = view({ name: "odds", ticker: A, move: 0, dir: "above", when: now }, world(day0, { strips, now: NOW }));
    check(v.exp === TODAY && v.s === 0 && / today\.$/.test(v.line) && v.p > 0.4 && v.p < 0.6, "TODAY IS THE SAME-DAY EXPIRY WITH THE HOURS LEFT (" + v.line + ")");
    check(/expires today/.test(view({ name: "odds", ticker: A, move: 0, dir: "above", when: now }, open).silence), "with none stored that is one sentence");
    const mid = view({ name: "odds", ticker: A, price: 230, dir: "above", when: whole("2027-01-06") }, closed), lo = W.aboveAt(card.engine.expiries[1], 230), hi = at(230);
    check(mid.exp === "2027-01-06" && mid.p > Math.min(lo, hi) && mid.p < Math.max(lo, hi) && mid.note === "No option expires that day; it is read between Dec 18 and Jan 15.", "A DAY BETWEEN TWO EXPIRIES IS JOINED, AND SAID SO (" + mid.note + ")");
    const shut = view({ name: "odds", ticker: A, price: 230, dir: "above", when: whole("2026-12-25") }, closed);
    check(shut.exp === "2026-12-24" && shut.note === "The exchange is closed on Dec 25; this is Dec 24.", "A DAY THE EXCHANGE IS CLOSED IS SAID SO, and the session before it is read (" + shut.exp + ", " + shut.note + ")");
    const eve7 = "2027-01-16", weekend = view({ name: "odds", ticker: A, price: 230, dir: "above", when: whole(eve7) }, closed), held7 = view({ name: "contract", ticker: A, right: "C", strike: 230, when: whole(eve7) }, closed);
    check(weekend.exp === EXP && near(weekend.p, at(230), 5e-5) && weekend.note === "The exchange is closed on Jan 16; this is Jan 15.", "A CLOSED DAY AFTER AN EXPIRY IS THAT EXPIRY, never a refusal that names it (" + (weekend.note || weekend.silence) + ")");
    const bent = view({ name: "smile", ticker: A, when: whole(eve7) }, closed);
    check(![weekend.note, ...(weekend.more || [])].some((x) => /^No option expires/.test(x || "")) && bent.exp === EXP && !bent.silence, "AND NOTHING SAYS THAT NO CURVE IS STORED FOR IT (" + (bent.silence || [weekend.note, ...(weekend.more || [])].join(" / ")) + ")");
    check(held7.title === "SYA101 Jan 15 230 call" && held7.note === "The exchange is closed on Jan 16; this is Jan 15.", "AND ITS CONTRACT IS READ FOR THE SAME DAY (" + (held7.note || held7.silence) + ")");
    const stale = view({ name: "odds", ticker: A, price: 230, dir: "above" }, { ...closed, now: NOW, today: TODAY, strips: null });
    check(stale.live === false && stale.session === DAY && /^Options priced .* Jan 15\. That was on Dec 7\.$/.test(stale.line), "WITH NO PRICE SINCE THE LAST READ THE CHANCE IS THAT DAY'S, and says so (" + stale.line + ")");
    const past = view({ name: "odds", ticker: A, price: 230, dir: "above", when: whole("2028-01-21") }, closed).silence;
    check(/ end on Jun 18\.$/.test(past), "A DATE PAST THE LAST CURVE IS REFUSED, NEVER ANSWERED FOR ANOTHER (" + past + ")");
    check(/has passed/.test(view({ name: "odds", ticker: A, price: 230, dir: "above", when: whole("2026-12-01") }, closed).silence), "and a date behind it too");
    const offer = run({ name: "odds", ticker: A, price: 230, dir: "above", when: whole("2028-01-21") }, closed).silences[0].read;
    check(offer && offer.t === A && offer.exp === "2027-06-18" && offer.dates.some((x) => x.e === EXP), "A REFUSAL OFFERS THE LAST DAY THAT CAN BE READ (" + JSON.stringify(offer && offer.exp) + ")");
    const jan = view({ name: "odds", ticker: A, price: 230, dir: "above", when: { kind: "month", from: "2027-01-01", to: "2027-01-31", aim: "2027-01-15" } }, closed), rep = view({ name: "odds", ticker: A, price: 230, dir: "above", when: { kind: "report" } }, closed);
    check(jan.exp === EXP, "a month is its own expiry");
    const eve = view({ name: "odds", ticker: A, price: 230, dir: "above", when: { kind: "report", how: "before" } }, closed), blank = world(card); blank.cards.get(A).cardX.earnings = {};
    check(rep.exp === "2026-12-18" && eve.exp === "2026-12-11" && /^Its report is dated Dec 16; this is the last curve before it\.$/.test(eve.note), "AFTER THE REPORT IS THE FIRST EXPIRY PAST ITS DATE, before it the last one ahead of it (" + rep.exp + ", " + eve.exp + ")");
    check(/^No report date is stored for SYA101\./.test(view({ name: "odds", ticker: A, price: 230, dir: "above", when: { kind: "report" } }, blank).silence), "and with no date stored neither is guessed");
    for (const d of deck.slice(0, 12)) { const w = world(d.card), a = view({ name: "odds", ticker: d.t, price: d.S, dir: "above" }, w), b = view({ name: "smile", ticker: d.t }, w); check(a.exp === b.exp, "ONE EXPIRY A SHEET: the chance and the smile beside it (" + a.exp + ", " + b.exp + ")"); }
    const bad = W.card(); bad.engine.expiries[2].smile.params.sigma = 1e-4; bad.engine.expiries[2].smile.dk = 0.2;
    const w = world(bad), a = view({ name: "odds", ticker: A, price: 230, dir: "above" }, w), b = view({ name: "smile", ticker: A }, w);
    check(a.exp === b.exp && a.exp !== EXP, "a curve the gate withholds is read by neither");
    const old = world(card, { strips: { ...strips, session: "2026-12-10" }, now: Date.parse("2026-12-10T16:05:00Z"), today: "2026-12-10" });
    check(/sessions behind the price/.test(view({ name: "odds", ticker: A, price: 230, dir: "above" }, old).silence), "curves two sessions behind are not read, as on the chart");
  });

  step("the middle", () => {
    check(/do not reach across the middle 95%\.$/.test(view({ name: "odds", ticker: A, central: 0.95, when: whole(EXP) }, closed).silence || ""), "a middle the quotes do not reach is refused, never drawn past them");
    for (const share7 of [0.5, 0.68, 0.8]) {
      const v = view({ name: "odds", ticker: A, central: share7, when: whole(EXP) }, closed), m = /^Options place (?:about )?(\d+)% of SYA101's Jan 15 finishes between ([\d.]+) and ([\d.]+)\.$/.exec(v.line || "") || [], lo = Number(m[2]), hi = Number(m[3]);
      check(Number(m[1]) === Math.round(100 * share7) && near(at(lo) - at(hi), share7, 2e-3) && near(1 - at(lo), (1 - share7) / 2, 1.5e-3) && near(at(hi), (1 - share7) / 2, 1.5e-3), "THE MIDDLE OF A LAW HOLDS ITS SHARE, with as much left on either side (" + (v.line || v.silence) + ")");
      check(near(v.p, share7, 2e-3) && v.exp === EXP && v.marks.length === 2, "and its picture is that range (" + v.p + ")");
    }
  });

  step("fit", () => {
    const loose = LOOSE, v = view({ name: "odds", ticker: A, price: 230, dir: "above" }, { ...world(loose), quotes: WIDE }), tight = view({ name: "odds", ticker: A, price: 230, dir: "above" }, closed);
    check(/^3 of 14 quotes inside their spread, /.test(v.sub) && /^14 of 14 quotes/.test(tight.sub), "THE FIT IS SAID WHERE A CHANCE IS (" + v.sub + ")");
    check(/^Quotes allow an? \d+ to \d+% chance /.test(v.line) && / The fitted curve says \d+%\.$/.test(v.line) && /^\d+ to \d+%$/.test(v.figures[0].value), "UNDER ONE HALF THE QUOTES' OWN RANGE LEADS (" + v.line + ")");
    const [lo, hi] = /(\d+) to (\d+)/.exec(v.figures[0].value).slice(1).map(Number);
    check(lo <= 100 * at(230) + 1 && hi >= 100 * at(230) - 1 && hi - lo > 2, "and it holds the curve's chance (" + lo + " to " + hi + ")");
    check(/^Options price an? \d+% chance/.test(tight.line), "a sound fit speaks first (" + tight.line + ")");
    const inSession = { ...world(loose, { strips, now: NOW }), quotes: WIDE }, live = view({ name: "odds", ticker: A, price: 230, dir: "above" }, inSession), same = view({ name: "odds", ticker: A, price: 230 * card.engine.spot / 220.5, dir: "above" }, { ...world(loose), quotes: WIDE }).figures[0].value;
    check(/^Options price about an? /.test(live.line) && live.line.endsWith(" Quotes of Dec 7 allowed " + same + " at that distance.") && live.figures.some((f) => f.label === "Quotes allowed, Dec 7" && f.value === same) && !live.figures.some((f) => f.label === "Quotes allow"), "IN A SESSION THE CURVE LEADS AND THE QUOTES' RANGE FOLLOWS, dated and at the same distance from the price (" + live.line + " / " + same + ")");
    const soon = view({ name: "odds", ticker: A, price: 225, dir: "above", when: whole("2026-12-11") }, inSession);
    check(!/Quotes/.test(soon.line) && !soon.figures.some((f) => /^Quotes/.test(f.label)), "a day so near that a session changes everything is left to the curve (" + soon.line + ")");
    const tonight = { ...WIDE.get(A), sessionDate: TODAY, generatedAt: "2026-12-08T20:38:00.000Z", px: 220.5 }, fresh = view({ name: "odds", ticker: A, price: 230, dir: "above" }, { ...inSession, now: Date.parse("2026-12-08T20:50:00.000Z"), quotes: new Map([[A, tonight]]) });
    check(/^Quotes allow /.test(fresh.line) && fresh.figures[0].label === "Quotes allow", "and quotes of the same session lead (" + fresh.line + ")");
    const far = view({ name: "odds", ticker: A, price: 420, dir: "above" }, closed);
    check(/under an? \d+% chance/.test(far.line) && far.beyond === true && /^Quotes for that day end near /.test(far.note), "PAST THE QUOTES THE CHANCE IS A BOUND, NOT A POINT (" + far.line + ")");
  });

  step("smile", () => {
    const v = view({ name: "smile", ticker: A }, closed);
    check(v.exp === EXP && v.curve.length === 41 && v.curve.every(([K, x]) => near(x, W.volAt(e, K), 6e-5)), "every point of the curve is the stored fit's own formula");
    check(v.ticks.length >= 10 && v.ticks.every(([K, b, a]) => b < W.volAt(e, K) + 1e-3 && a > W.volAt(e, K) - 1e-3 && a > b), "THE QUOTES DRAWN ARE THE FITTED ONES, bid under the curve and ask over it (" + v.ticks.length + ")");
    const other = view({ name: "smile", ticker: A }, { ...closed, quotes: LATE });
    check(other.ticks.length === 0 && other.note !== null, "quotes of another read are never laid on it");
    const c25 = v.call25, p25 = v.put25, delta = (K) => { const w = W.sviVar(e.smile.params, Math.log(K / e.forward.F)), s = Math.sqrt(w); return Phi(Math.log(e.forward.F / K) / s + s / 2); }, fig = (k) => v.figures.find((f) => f.k === k).value;
    check(near(delta(c25), 0.25, 2e-5) && near(delta(p25), 0.75, 2e-5) && near(fig("skew"), W.volAt(e, p25) - W.volAt(e, c25), 1e-5), "the wings stand at a delta of a quarter");
    check(near(fig("atm"), W.volAt(e, e.forward.F), 1e-6) && near(fig("fly"), (W.volAt(e, p25) + W.volAt(e, c25)) / 2 - W.volAt(e, e.forward.F), 1e-6), "THE WINGS ARE MEASURED FROM THE MIDDLE THAT IS PRINTED (" + fig("fly") + ")");
    check(near(v.spot, card.engine.spot, 1e-9) && v.live === false, "the price under it is the quotes' own");
    const gap = view({ name: "smile", ticker: A, when: whole("2027-01-06") }, closed).silence, beside = /^No Jan 6 curve of SYA101 is stored; those beside it are ([A-Z][a-z]{2} \d+) and ([A-Z][a-z]{2} \d+)\.$/.exec(gap);
    check(beside !== null && beside[1] !== beside[2], "A DAY WITH NO CURVE IS CALLED THAT, and the two beside it are named (" + gap + ")");
    const level = view({ name: "smile", ticker: A, when: whole(EXP), level: true }, closed), plain = view({ name: "smile", ticker: A, when: whole(EXP) }, closed);
    check(level.line === "SYA101's Jan 15 volatility is " + (100 * level.atm).toFixed(1) + "% at the money. Its" + plain.line.replace(/^A/, "").replace(" volatility points", " points"), "ASKED FOR A LEVEL THE SMILE LEADS WITH IT, and the skew follows (" + level.line + ")");
  });

  step("contract", () => {
    const D = e.forward.D, F = e.forward.F, T0 = e.T, K = 230, vol = W.volAt(e, K), sd = vol * Math.sqrt(T0), d1 = Math.log(F / K) / sd + sd / 2, call = D * (F * Phi(d1) - K * Phi(d1 - sd)), n1 = Math.exp((-d1 * d1) / 2) / Math.sqrt(2 * Math.PI);
    const r = run({ name: "contract", ticker: A, right: "C", strike: K, when: whole(EXP) }, closed), v = r.views[0], row = closed.quotes.get(A).q.find((q) => q[0] === "SYA270115C00230000");
    check(v.title === "SYA101 Jan 15 230 call" && v.k === 230 && v.exp === EXP && v.right === "C", "a contract is read as that strike and that day");
    check(v.bid === row[1] && v.ask === row[2] && near(v.fair, call, 2e-4) && v.within === true, "its quote is the stored one, and the curve's price is Black's (" + v.fair + ", " + call.toFixed(4) + ")");
    check(said(r, A + ".odds").said === share(at(K)) && near(v.p, at(K), 5e-5), "its chance of finishing is the chart's");
    const G = Object.fromEntries(v.greeks.map((g) => [g[0], g[1]])), q = e.forward.qImpl, delta = Math.exp(-q * T0) * Phi(d1), vega = card.engine.spot * Math.exp(-q * T0) * n1 * Math.sqrt(T0);
    check(near(Number(G.Delta), delta, 0.0051) && near(Number(G.Vega.replace(/[+$]/g, "")), vega, 0.51), "ITS GREEKS ARE FOR ONE CONTRACT: delta for a dollar, vega for a point (" + G.Delta + ", " + G.Vega + ")");
    check(near(v.even, K + (row[1] + row[2]) / 2, 1e-3) && v.open[0][0] === "VIEW", "its breakeven is the strike and the middle of its quote");
    const asked = (o) => run({ name: "contract", ticker: A, right: "C", strike: K, when: whole(EXP), ...o }, closed).views[0].line, two = (x) => x.toFixed(2);
    check(v.line === "SYA101 Jan 15 230 call: " + two(row[1]) + " bid, " + two(row[2]) + " ask on Dec 7. Options price a " + share(at(K)) + " chance that SYA101 finishes above 230 on Jan 15.", "A CONTRACT ANSWERS WITH ITS QUOTE, then its chance (" + v.line + ")");
    check(asked({ greek: "delta" }) === "SYA101 Jan 15 230 call: a delta of " + two(delta) + " on Dec 7.", "ASKED FOR ONE GREEK IT LEADS WITH THAT GREEK (" + asked({ greek: "delta" }) + ")");
    check(near(Number(/: \+\$(\d+) for a volatility point on Dec 7\.$/.exec(asked({ greek: "vega" }))?.[1]), vega, 0.51) && /^SYA101 Jan 15 230 call: \u2212\$\d+ a day on Dec 7\.$/.test(asked({ greek: "theta" })), "in dollars for one contract (" + asked({ greek: "vega" }) + ")");
    const gone = Number(/ an? (\d+)% chance (?:that )?the SYA101 Jan 15 230 call expires worthless\.$/.exec(asked({ end: "worthless" }))?.[1]), kept = Number(/ an? (\d+)% chance (?:that )?the SYA101 Jan 15 230 call expires in the money\.$/.exec(asked({ end: "money" }))?.[1]);
    check(near(gone / 100, 1 - at(K), 0.0051) && near(kept / 100, at(K), 0.0051), "EXPIRING WORTHLESS IS THE OTHER SIDE OF FINISHING PAST THE STRIKE (" + gone + ", " + kept + ")");
    const judged = (o) => run({ name: "contract", ticker: A, right: "C", strike: K, when: whole(EXP), judge: true }, { ...closed, ...o }).views[0].line.split(" on Dec 7. ")[1], dear = structuredClone(closed.quotes.get(A)), late = LATE;
    for (const x of dear.q) if (x[0] === "SYA270115C00230000") { x[1] = Math.round((x[1] + 0.6) * 1e4) / 1e4; x[2] = Math.round((x[2] + 0.6) * 1e4) / 1e4; }
    check(judged({}) === "The curve's " + two(call) + " lies inside that quote.", "IS IT CHEAP: a quote that holds the curve's price is neither (" + judged({}) + ")");
    const overBy = (row[1] + row[2]) / 2 + 0.6 - call;
    check(judged({ quotes: new Map([[A, dear]]) }) === "Its middle was " + two(overBy) + " over the curve's " + two(call) + ".", "a quote past the curve says by how much (" + judged({ quotes: new Map([[A, dear]]) }) + ")");
    check(judged({ cards: new Map([[A, { card: LOOSE, cardX: W.cardX() }]]) }) === "The curve holds 3 of 14 quotes, too few to call it.", "A CURVE THAT MISSES ITS QUOTES CALLS NOTHING CHEAP (" + judged({ cards: new Map([[A, { card: LOOSE, cardX: W.cardX() }]]) }) + ")");
    check(/^SYA101 Jan 15 230 call: .* ask on Dec 7\. The curve is of another read, so neither word is said\.$/.test(run({ name: "contract", ticker: A, right: "C", strike: K, when: whole(EXP), judge: true }, { ...closed, quotes: late }).views[0].line), "nor does a curve of another read");
    const middle = (row[1] + row[2]) / 2, bs = (x) => { const w = x * Math.sqrt(T0), a = Math.log(F / K) / w + w / 2; return D * (F * Phi(a) - K * Phi(a - w)); }, own = W.bisect((x) => bs(x) - middle, 0.05, 2), even = asked({ greek: "even" });
    check(even.startsWith("SYA101 Jan 15 230 call: breaks even at " + two(K + middle) + ", bought at its middle. Options price a ") && Math.abs(Number(/ an? (\d+)% chance of finishing past it\.$/.exec(even)[1]) - 100 * at(K + middle)) <= 0.51, "ASKED FOR ITS BREAKEVEN IT LEADS WITH IT, and the chance of passing it (" + even + ")");
    check(asked({ greek: "iv" }) === "SYA101 Jan 15 230 call: an implied volatility of " + (100 * own).toFixed(1) + "% on Dec 7. The curve read " + (100 * vol).toFixed(1) + "%.", "and asked for its volatility, the quote's own beside the curve's (" + asked({ greek: "iv" }) + ")");
    const put = run({ name: "contract", ticker: A, right: "P", strike: 200, when: whole(EXP) }, closed).views[0];
    check(near(put.p, 1 - at(200), 5e-5) && / below 200 /.test(put.line) && put.even < 200, "a put finishes below (" + put.line + ")");
    const kinked = W.card(); kinked.engine.expiries[2].smile.params.sigma = 1e-4; kinked.engine.expiries[2].smile.dk = 0.2;
    const curveless = { ...closed, cards: new Map([[A, { card: kinked, cardX: W.cardX() }]]) }, no7 = view({ name: "contract", ticker: A, right: "C", strike: 230, when: whole(EXP), greek: "delta" }, curveless);
    check(/^No delta is stored for the SYA101 Jan 15 230 call\. No sound curve /.test(no7.line || ""), "A GREEK THAT IS NOT HELD IS SAID TO BE MISSING, not answered with the quote (" + (no7.line || no7.silence) + ")");
    check(/No 231 call .* nearest are 230 and 235\./.test(view({ name: "contract", ticker: A, right: "C", strike: 231, when: whole(EXP) }, closed).silence), "a strike that is not listed names the two beside it");
    check(/No option of SYA101 is stored for Jan 13/.test(view({ name: "contract", ticker: A, right: "C", strike: 230, when: whole("2027-01-13") }, closed).silence), "and a day that is not listed is said so");
    const plain = run({ name: "contract", ticker: A, right: "C", strike: 230 }, closed).views[0].exp, books = [...new Set(closed.quotes.get(A).q.map((q) => "20" + q[0].slice(3, 5) + "-" + q[0].slice(5, 7) + "-" + q[0].slice(7, 9)))].sort(), other = books.filter((d) => d !== plain && d >= closed.today).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(plain)) - Math.abs(Date.parse(b) - Date.parse(plain)))[0], osi = (d) => "SYA" + d.slice(2).replace(/-/g, "") + "C00231000", odd = { ...closed.quotes.get(A), q: closed.quotes.get(A).q.concat([[osi(other), 5, 5.1], [osi("2026-11-20"), 1, 1.1]]) };
    const found = run({ name: "contract", ticker: A, right: "C", strike: 231 }, { ...closed, quotes: new Map([[A, odd]]) }).views[0];
    check(found && found.exp === other && found.bid === 5, "A STRIKE NAMED WITHOUT ITS DATE IS LOOKED FOR WHERE IT IS LISTED, never on a date gone by (" + (found && found.title) + ")");
    const rec = { ...W.alerts({ u: closed.universe }), rows: [{ t: A, cp: "C", k: 230, exp: EXP, prem: 4e5, askPrem: 3e5, bidPrem: 1e5 }, { t: A, cp: "C", k: 235, exp: EXP, prem: 9e5 }] };
    check(run({ name: "contract", ticker: A, right: "C", strike: 230, when: whole(EXP) }, { ...closed, alerts: rec }).facts.some((f) => /^1 flagged window held on that contract carries \$400K/.test(f.say)), "the flow on that strike alone is counted");
  });

  step("move", () => {
    const v = view({ name: "move", ticker: A, sessions: 5 }, closed), iv = card.x.vol.iv30;
    check(v.rows.length === 4 && v.rows.every(([n, m, lo, hi]) => near(m, iv * Math.sqrt(n / 252), 1e-7) && near(lo, S * Math.exp(-m), 1e-3) && near(hi, S * Math.exp(m), 1e-3)), "A MOVE IS ONE STANDARD DEVIATION, the root of the sessions over 252");
    check(v.rows.map((r) => r[0]).join() === "1,5,10,21" && v.line === "One deviation for SYA101 over 5 sessions is 6.4%.", "for one, five, ten and 21 sessions (" + v.line + ")");
    const live = view({ name: "move", ticker: A, sessions: 10 }, open);
    check(near(live.rows[2][1], 0.3 * Math.sqrt(10 / 252), 1e-7) && live.live === true && near(live.spot, 220.5, 1e-9), "in the session it is the live volatility at the live price");
    const X = { ...W.cardX(), term: { eventMove: { sd: 0.071 }, silent: {} }, earnings: { next: { d: "2026-12-16", sessions: 7, confirmed: true }, events: [["2026-09-10", "postmarket", 0.05, -0.04], ["2026-06-11", "postmarket", 0.05, 0.09], ["2026-03-12", "postmarket", 0.05, 0.02]] } }, w = { ...closed, cards: new Map([[A, { card, cardX: X }]]) }, rep = run({ name: "move", ticker: A, report: true }, w);
    check(rep.views[0].line === "Options price 7.1% either way for SYA101's report, one deviation." && said(rep, A + ".move.past").said === "4.0%" && said(rep, A + ".move.past.sd") === null, "for a report it is the report's own move, and three past ones are too few to measure (" + rep.views[0].line + ")");
    const moved = [0.05, -0.11, 0.09, 0.02, -0.06, 0.013], days = ["2025-09-11", "2025-12-11", "2026-03-12", "2026-06-11", "2026-08-13", "2026-09-10"], usual = structuredClone(card);
    Object.assign(usual.panels.pricedMove, { realizedHigh: S * Math.exp(0.05), realizedLow: S * Math.exp(-0.06) });
    const many = run({ name: "move", ticker: A, report: true }, { ...closed, cards: new Map([[A, { card: usual, cardX: { ...X, earnings: { ...X.earnings, events: days.map((d, i) => [d, "postmarket", 0.05, moved[i]]) } } }]]) }), want = Math.sqrt(moved.reduce((a, m) => a + Math.log(1 + m) ** 2, 0) / 6 - (0.05 ** 2 + 0.06 ** 2) / 20), median = [...moved].map(Math.abs).sort((a, b) => a - b);
    check(many.views[0].line === "Options price 7.1% either way for SYA101's report, one deviation. Its last 6 came to " + (100 * want).toFixed(1) + "%, measured alike." && near(many.views[0].figures.find((f) => f.k === "pastSd").value, want, 1e-9) && near(many.views[0].figures.find((f) => f.k === "pastMove").value, (median[2] + median[3]) / 2, 1e-9), "PAST REPORTS ARE MEASURED THE WAY THE OPTIONS ARE: one deviation beside one deviation, an ordinary day taken out (" + many.views[0].line + ")");
    const bars = card.panels.context.candles.map((x) => [x[0], x[4]]), told = (rd, o = {}, more = []) => { const u = structuredClone(closed.universe); u.cols.rd[0] = rd; return run({ name: "move", ticker: A, report: true, ...o }, { ...closed, universe: u, cards: new Map([[A, { card, cardX: { ...X, term: { eventMove: { sd: null }, silent: { eventMove: "no-event" } }, earnings: { next: null, events: X.earnings.events.concat(more) } } }]]) }).views[0].line; }, step2 = (i) => { const a = bars[bars.length - 1 - i], b = bars[bars.length - 2 - i], m = 100 * (a[1] / b[1] - 1); return a[0] + (m < 0 ? "\u2212" : "+") + Math.abs(m).toFixed(2) + "%"; }, dayText = (d) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10));
    for (const n of [0, 2]) check(told(n) === "SYA101 traded its report on " + dayText(step2(n).slice(0, 10)) + ", " + step2(n).slice(10) + " that day. Past ones moved 4.0% at the median.", "A REPORT THAT HAS JUST TRADED IS TOLD WITH ITS OWN DAY'S MOVE (" + told(n) + ")");
    check(told(0, {}, [["2026-12-04", "postmarket", 0.05, 0.31]]) === told(0), "and it is no part of its own past (" + told(0, {}, [["2026-12-04", "postmarket", 0.05, 0.31]]) + ")");
    check(/^No move for SYA101's next report is stored\./.test(told(9)) && told(0, { dated: true }).endsWith(" that day. No next date is stored."), "an older one is not, and asked when it reports next the site says no date is stored (" + told(9) + ")");
    const due = run({ name: "reports", ticker: A }, w).views[0].line;
    check(due === "SYA101's next report is dated Dec 16. Options price 7.1% either way for it.", "ASKED WHEN IT REPORTS THE DATE COMES FIRST (" + due + ")");
    const none = view({ name: "move", ticker: A, report: true }, { ...closed, cards: new Map([[A, { card, cardX: { ...X, term: { eventMove: { sd: null }, silent: { eventMove: "far" } } } }]]) });
    check(none.sd === null && /^No two expiries/.test(none.note) && !/\b0\.0%/.test(none.line), "a report with no price of its own says why, never zero");
  });

  step("sentences", () => {
    const calls = [{ name: "odds", price: 230, dir: "above" }, { name: "odds", price: 230 }, { name: "odds" }, { name: "odds", price: 250, touch: true }, { name: "odds", range: { lo: -0.1, hi: 0.1, unit: "pct", out: true } }, { name: "smile" }, { name: "contract", right: "C", strike: 230, when: whole(EXP) }, { name: "move", sessions: 21 }];
    for (const d of [closed, open]) for (const c of calls) {
      const r = run({ ticker: A, ...c }, d), v = r.views[0], name = c.name + " " + JSON.stringify(c);
      if (!v) { check(false, name + " answers"); continue; }
      for (const t of [v.line, v.note, ...(v.more || [])].filter(Boolean)) for (const x of t.split(/(?<=[.?!])\s+(?=[A-Z])/)) check(words(x) <= 14 && !/\bwill\b|\bshould\b|\bforecast|\bvendor\b|\btape\b|\u2014|undefined|NaN|null/.test(x), "EVERY SENTENCE IS SHORT AND PLAIN (" + x + ")");
      check(v.title.length <= 64 && JSON.stringify(v).length < 16384, name + " is titled and small");
      const index = r.facts.map((f) => ({ id: f.id, say: f.say, source: f.source, at: f.at, grade: f.grade }));
      check(r.facts.every((f) => f.put.every((p) => f.say.includes(p.said) || p.p.endsWith(".side") || /\.(?:v|word)$/.test(p.p))), name + ": EVERY PLACE HOLDS A FIGURE ITS OWN FACT PRINTS (" + r.facts.flatMap((f) => f.put.filter((p) => !f.say.includes(p.said)).map((p) => p.p + "=" + p.said)).join() + ")");
      check(index.length > 0, name + " tells the model something");
    }
  });
  return fails;
}

const base = await import("../shared/flows-ask-tools.js"), fails = battery(base);
if (process.env.LIST && fails.length) console.log(fails.join("\n"));
assert.deepEqual(fails, [], "the chances of the bar");
checks += 400;
ok(typeof guardAnswer === "function" && addSessions(DAY, 1) === TODAY && B !== A, "the world is the one the suites share");

const FEW = DECK.slice(0, 5);
assert.deepEqual(battery(await loadAsk("shared/flows-ask-chance.js", []), FEW), [], "the same rules pass on the loader the plants use");

const CH = "shared/flows-ask-chance.js", N = "shared/flows-ask-names.js", K = "shared/flows-ask-kit.js", X = "shared/flows-ask-contract.js";
const PLANTS = [
  ["a closed day refused beside its own expiry", CH, [["if (own) return found(own);", ""]]],
  ["the middle with one tail", CH, [["(1 - share) / 2", "(1 - share)"]]],
  ["a missing greek answered with the quote", X, [["Object.hasOwn(GREEK, greek || \"\") && !g ? \"No \"", "false ? \"No \""]]],
  ["a contract of a closed day not said to be another's", X, [["shut ? \"The exchange is closed on \"", "false ? \"The exchange is closed on \""]]],
  ["the price of today on the curve of the last close", CH, [["now: here });", "now: null });"]]],
  ["the last close kept once the price is live", N, [["if (s && s.session && (!day || s.session > day)) return", "if (s && s.session && s.session === \"\") return"]]],
  ["an expiry of its own beside the chart's", CH, [["const h = horizonOf(model, null); return", "const h = datesOf(model)[0]; return"]]],
  ["the smile's own expiry", N, [["picked = why ? { why } : pickDay(model, when, {", "picked = why ? { why } : pickDay(model, when || { kind: \"span\", from: \"2026-12-09\", to: \"2027-12-31\", aim: \"2026-12-18\" }, {"]]],
  ["no side read as above", CH, [["kind: met === true && k !== px ? \"touch\" : way || \"either\"", "kind: met === true && k !== px ? \"touch\" : way || \"above\""]]],
  ["a rise of less than ten per cent read as a fall", CH, [["fin(move) === null || (way === \"below\") !== (move < 0) ? null : [move]", "fin(move) === null ? null : [move]"]]],
  ["the expiry after the report for the one before", CH, [["const before = when.how === \"before\",", "const before = false,"]]],
  ["up on the day counted from the price now", CH, [["base === \"close\" && ok(close) ? close : px", "px"]]],
  ["a touch read as a finish", CH, [["const p = touch(model, s, K); return p === null ? null : [p, p];", "const q0 = above(model, s, K), p = K > model.spot ? q0 : 1 - q0; return p === null ? null : [p, p];"]]],
  ["one tail for a move either way", CH, [["return asked.kind === \"between\" ? p : flip(p);", "return asked.kind === \"between\" ? p : b;"]]],
  ["a range read as its upper end", CH, [["const p = [Math.max(0, a[0] - b[1]), Math.max(0, a[1] - b[0])];", "const p = flip(b);"]]],
  ["a day between two expiries answered for the nearer", CH, [["if (x) return found(x);\n  let s = 0;", "if (x || nearest(all, when.to)) return found(x || nearest(all, when.to));\n  let s = 0;"]]],
  ["a date past the curves answered for the last", CH, [["if (when.from > end) {", "if (when.from > \"9999\") {"]]],
  ["today read as the next expiry", CH, [["return x ? found(x) : no(\"No option of \" + t + \" with a sound curve expires today.\", all[0]);", "return found(x || all[0]);"]]],
  ["curves of last week read today", CH, [["lag: 2,", "lag: 9,"]]],
  ["the fit left out", N, [["sub: [fitSaid(fit), s === 0 ?", "sub: [s === 0 ?"]]],
  ["a loose curve that leads", N, [["leads = loose && w !== null", "leads = false && w !== null"]]],
  ["a loose curve taken as a sound one", CH, [["loose: 0.5", "loose: 0.1"]]],
  ["a point past the last quote", CH, [["return p === null ? null : K > q[1] ? [0, p] : [p, 1];", "return p === null ? null : [p, p];"]]],
  ["quotes of another read on the curve", N, [["row.generatedAt === held.at && ", ""]]],
  ["wings measured from another middle", N, [["fly = rr === null ? null : (vp + vc) / 2 - atm", "fly = rr === null ? null : (vp + vc) / 2 - atm * 0.98"]]],
  ["a move over calendar days", K, [["year:252", "year:365"].map((x) => x.replace(":", ": "))]],
  ["a move linear in its sessions", K, [["vol * Math.sqrt(sessions / VIEW.year)", "vol * (sessions / VIEW.year)"]]],
  ["the close's volatility in the session", X, [["fresh = q.src === \"strips\" && s && s.iv30 > 0 ? s.iv30 : null", "fresh = null"]]],
  ["a put read as a call", X, [["dir: cp === \"C\" ? \"above\" : \"below\" }, S), p = sound", "dir: \"above\" }, S), p = sound"]]],
  ["the strike of another", X, [["if (!leg && strikes.length) {", "if (false) {"]]],
  ["greeks for one share under a contract's name", X, [["g = G && dollarGreeks(G, card.engine.spot)", "g = G && { ...dollarGreeks(G, card.engine.spot), vegaPt: G.vega / 100 }"]]],
  ["the greek asked for left out", X, [[": g && Object.hasOwn(GREEK, greek || \"\")", ": false"]]],
  ["worthless read as in the money", X, [["end === \"worthless\" ? [1 - p[1], 1 - p[0]] : p", "p"]]],
  ["a contract that opens on the chance and leaves its quote", X, [["asQuoted = two ? name + \": \"", "asQuoted = false ? name + \": \""]]],
  ["a level asked for and the skew answered", N, [["line: steep && level !== true ?", "line: steep ?"]]],
  ["a strike with no date looked for on one date alone", X, [["if (!when && !lists(exp)) exp =", "if (false) exp ="]]],
  ["a strike found on a date gone by", X, [["lists(d) && (!today || d >= today)", "lists(d)"], [".sort((a, b) => apart(a, exp) - apart(b, exp))[0] || exp", ".sort()[0] || exp"]]],
  ["a report counted among its own past ones", X, [["before = past.filter((r) => !(gone && r[0] <= gone.d && apart(gone.d, r[0]) < 6 * 864e5))", "before = past"]]],
  ["a report that has traded called unpriced", X, [["return d ? { d, chg:", "return false ? { d, chg:"]]],
  ["today's move given to a report of two days ago", X, [["bars.findIndex((b) => b[0] === d)", "bars.length - 1"]]],
  ["a contract called cheap on a curve that misses its quotes", X, [[": rough ? \"The curve holds \"", ": false ? \"The curve holds \""]]],
  ["a contract judged against a curve of another read", X, [["!two ? unquoted : !same ? ", "!two ? unquoted : false ? "]]],
  ["past reports by their median beside a deviation", X, [["dev = pastDeviation(before.map((r) => r[1]), ordinaryVariance(card))", "dev = mid"]]],
  ["an ordinary day left in the past reports", X, [["/ moves.length - usual;", "/ moves.length;"]]],
  ["a chance of an older read spoken as now", N, [["const old = past(q.session, now), s = picked.s", "const old = null, s = picked.s"]]],
  ["quotes of the day before told as today's", N, [["leads = loose && w !== null && w.day === null", "leads = loose && w !== null"]]],
  ["the quotes' range at the strike and not at its distance", CH, [["atRead(model, K) ?? (K * row.px) / model.spot", "atRead(model, K) ?? K"]]],
  ["the quotes' range kept to the last sessions", CH, [[" || (since === 1 && picked.s < CHANCE.steady)", ""]]],
  ["a closed day answered with no word of it", N, [["shut ? \"The exchange is closed on \"", "false ? \"The exchange is closed on \""]]],
  ["the date of a report left for the move", X, [[": dated && due && inside(due, when) === null ?", ": false && due && inside(due, when) === null ?"]]],
  ["the day left out to save words", CH, [["forms.find(brief) || forms[2]", "forms.find((f) => words(f) <= 12) || (lead + event).replace(/ (?:by|on|until) \\S+ \\S+$/, \"\") + \".\""]]],
  ["the day of an older read left out", CH, [["return !old ? text + more : led ? led + more : wasOn(text, more, old);", "return text + more;"]]],
  ["a refusal with nothing to press", CH, [["offer: x && {", "offer: null && {"]]],
  ["a breakeven at the ask on both sides", X, [["cp === \"C\" ? K + mid : K - mid", "K + mid"]]],
];
let planted = 0;
for (const [what, f, transforms] of PLANTS) {
  const T = await loadAsk(f, transforms), bad = battery(T, FEW, await loadAsk(f, transforms, CH));
  assert.ok(bad.length > 0, "PLANTED AND NOT CAUGHT: " + what);
  if (process.env.LIST) console.log("  " + what + " -> " + bad[0].slice(0, 150));
  planted++;
}
console.log("flows-ask-chance: " + checks + " checks, 40 cards live and closed against the chart's served model, " + planted + " planted wrong builds each failed");
