import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { bootModules } from "./lib/ui-boot.mjs";
import { bootLux } from "./lib/lux-boot.mjs";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import * as Q from "../shared/flows-quant-odds.js";
import { smileGate } from "../shared/flows-gate.js";
import { AT, DAY, DAYS, DONE, LIST, LIVE, NAME, back, card, cardX, crowd, dots, feed, live, pathsOf, reports, sessions, windows } from "./lib/play-world.mjs";

let checks = 0;
const MODEL = "flows-play-model.js", FILES = ["flows-ui.js", "flows-minute-model.js", MODEL];
const boot = (patch) => bootModules(FILES, patch ? { [MODEL]: patch } : {}).window.FlowsUI;
const near = (a, b, e = 1e-9) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const day = (o = {}) => ({ card: card(o), cardX: cardX(o), now: null, days: DAYS, alerts: null, odds: Q, gate: smileGate, split: false, hover: false, ...(o.p || {}) });
const normal = (z) => { const f = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI); let s = 0; const n = 4000, h = (z + 9) / n; for (let i = 0; i < n; i++) s += (f(-9 + i * h) + 4 * f(-9 + (i + 0.5) * h) + f(-9 + (i + 1) * h)) * h / 6; return s; };
const REFUSED = /\b(tape|unusual|will|shall|should|expect\w*|likely|forecast\w*|predict\w*|alert\w*|whale|may|might|could|would|buy|sell|chance to|opportunit\w*)\b/i;
const EMIT = nightlyEmit(), rd = (key) => { const f = path.join(EMIT, "-" + key + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const STORED = ["AAPL", "NVDA", "SPY"].map((t) => ({ card: rd("card-" + t), cardX: rd("card-x-" + t) })).filter((w) => w.card && w.cardX);

function words(m, M, t, who) {
  for (const s of m.scenes) {
    const said = [s.kind, s.say, s.note, s.hint, ...(s.rows || [])], one = said.join(" ") + " " + M.figure(s.figure);
    for (const q of said.filter(Boolean).flatMap((x) => x.split(/(?<=[a-z\d%\u2019]\.)\s+(?=[A-Z])/))) t(q.split(/\s+/).length <= 14, `${who} ${s.id}: more than fourteen words: ${q}`);
    t(!/undefined|NaN|null|Infinity|\u2014|\[object/.test(one), `${who} ${s.id}: a broken figure in ${one}`);
    t(!REFUSED.test(one), `${who} ${s.id}: a word the house does not use in ${one}`);
    t(!/-\d|-\$/.test(one), `${who} ${s.id}: a hyphen stands for a minus in ${one}`);
    t(typeof s.href === "string" && s.href.startsWith("/flows/ticker/?t=") && s.place.length > 0, `${who} ${s.id}: the page behind it`);
  }
}

const ONE_DAY = [["2026-12-21", 1, 0.01], ["2026-12-22", 1, 0.03], ["2026-12-24", 2, 0.02], ["2026-12-31", 4, 0.01], ["2027-01-08", 5, 0.012]], ONE_WEEK = [["2026-12-21", 1, 0.01], ["2026-12-22", 1, 0.02], ["2026-12-24", 2, 0.025], ["2026-12-31", 4, 0.012], ["2027-01-08", 5, 0.015]];
function stepped(sds) {
  const o = day({ x: { earnings: null } });
  let w = 0, n = 0;
  o.card.engine.expiries = sds.map(([expiry, k, sd]) => { w += k * sd * sd; n += k; return { expiry, sessions: n, T: n / 252, smile: { atmIv: Math.sqrt(w * 252 / n) } }; });
  return o;
}

function judge(UI) {
  const M = UI.playModel, F = UI.F, bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, tell = (o) => M.name(day(o)), by = (m, id) => m.scenes.find((s) => s.id === id) || null;
  const m = tell(), ids = m.scenes.map((s) => s.id);
  t(same(ids, ["price", "money", "dealers", "odds", "fear", "report"]), "a full card is six pictures in one order: " + ids);
  t(m.t === NAME && m.day === DAY && m.said === "Friday Dec 18" && m.done === true, "the name, its day, closed");
  {
    const s = by(m, "price"), one = 0.32 / Math.sqrt(252), x = (100 / 94 - 1) / one;
    t(near(s.one, one) && near(s.z, x), "a move is divided by the day the close before had implied, " + s.one);
    t(s.say === `${NAME} moved +6.38%, 3.2 of its implied days.` && M.figure(s.figure) === "100.00", "its sentence: " + s.say);
    t(s.note === "One implied day is \u00b12.02%, set at the close before.", "and what a day is: " + s.note);
    t(s.year.length === 252 && s.year[251].d === DAY && s.year[251].c === 100, "a year of closes and no more");
    const l = by(M.name(day({ p: { now: live() } })), "price");
    t(l.px === 103 && l.year[251].d === LIVE && l.year[251].c === 103 && near(l.one, 0.4 / Math.sqrt(252)) && l.say === `${NAME} moved +3.00%, 1.2 of its implied day, so far.`, "a session under way is told as such: " + l.say);
    t(by(M.name(day({ p: { now: live({ going: false }) } })), "price").say === `${NAME} moved +3.00%, 1.2 of its implied day.`, "and a finished one is not");
    const bare = day(); bare.card.panels.volContext.ivRank.rows = [];
    const b = by(M.name(bare), "price");
    t(b.z === null && b.say === `${NAME} moved +6.38%.` && b.note === "No implied day: the card holds no volatility for it.", "without a volatility there is no ruler, and it says why");
    t(by(tell({ bars: 40 }), "price") === null, "forty closes are not a year");
    const tiny = by(M.name(day({ p: { now: live({ px: 100.02, chg: 0.0002 }) } })), "price");
    t(/, under a tenth of its implied day, so far\.$/.test(tiny.say), "a move under a twentieth of a day is not printed as zero: " + tiny.say);
  }
  {
    const s = by(m, "money");
    t(s.day === DAY && s.list.length === 4 && s.n === 40 && near(s.figure.v, 3e7), "the largest windows of the newest session, and what all of them took");
    t(s.kind === "Flagged premium from 19:30 TRT", "a day read from its middle on says so beside its name: " + s.kind);
    t(s.say === "Calls at 110 for Jan 15 led the 4 largest windows, $4.00M.", "among windows that are not all known one leads the largest, and no more: " + s.say);
    t(s.note === "40 flagged windows; the 4 largest are drawn.", "how much of it is drawn: " + s.note);
    const whole = (prem) => by(M.name(day({ x: { alerts: { ...cardX().alerts, prem, complete: true, coverFromM: 0 } } })), "money");
    t(whole(9.5e6).say === "Calls at 110 for Jan 15 took the most, $4.00M." && whole(9.5e6).kind === "Flagged premium" && whole(9.5e6 + 1).say === "Calls at 110 for Jan 15 led the 4 largest windows, $4.00M.", "the most only where what is not listed cannot change it: " + [whole(9.5e6).say, whole(9.5e6 + 1).say]);
    const some = by(M.name(day({ p: { now: live(), alerts: { ...feed(windows()), seen: 943, shed: 763 } } })), "money");
    t(some.say === "Calls at 110 for Jan 15 led its 3 largest windows, $3.50M." && some.note === "3 among the market\u2019s 4 largest flagged windows.", "a record that keeps the market\u2019s largest is not told as all of them: " + [some.say, some.note]);
    for (const cut of [{ seen: 5 }, { shed: 1 }, { readTruncated: true }, { vendorTruncated: true }]) t(/^3 among the market/.test(by(M.name(day({ p: { now: live(), alerts: { ...feed(windows()), ...cut } } })), "money").note), "however the record says it was cut: " + JSON.stringify(cut));
    const both = by(M.name(day({ x: { alerts: { ...cardX().alerts, dots: dots().concat({ p: 3.5e6, cp: "P", k: 105, e: "2026-12-24", a: 1, b: 0, m: 300 }) } } })), "money");
    t(both.say === "Calls and puts at 105 for Dec 24 led the 5 largest windows, $4.50M." && both.top.k === 105, "calls and puts at one strike and date are one beam, and the sentence names the longest beam: " + both.say);
    const later = by(M.name(day({ x: { alerts: { ...cardX().alerts, dots: dots().map((d, i) => (i ? d : { ...d, e: "2028-01-21" })) } } })), "money");
    t(later.say === "Calls at 110 for Jan 2028 led the 4 largest windows, $4.00M.", "a far expiry is a month and its year, never a day: " + later.say);
    const [c, p, , none] = s.list;
    t(near(c.up, 3e6) && near(c.down, 1e6) && near(c.flat, 0), "calls bought are bullish");
    t(near(p.down, 1e6) && near(p.up, 5e5) && near(p.flat, 5e5), "puts bought are bearish, and what no side is stated for stays without one");
    t(near(none.flat, 5e5) && none.up === 0 && none.down === 0, "a window with no stated side has none");
    const w = M.name(day({ p: { now: live(), alerts: feed(windows()) } })), l = by(w, "money");
    t(l.day === LIVE && l.kind === "Flagged premium" && near(l.figure.v, 6.5e6) && l.n === 3, "a live session with three windows is told in place of Friday\u2019s");
    t(l.say === "Calls at 110 for Jan 15 took the most, $3.50M." && l.note === "3 flagged windows.", "windows of one contract are one place: " + l.say);
    t(near(l.list[0].up, 2e6) && near(l.list[0].down, 1e6), "a put sold is bullish");
    const two = by(M.name(day({ p: { now: live(), alerts: feed(windows().slice(1)) } })), "money");
    t(two.day === DAY && two.kind === "Flagged premium on Friday from 19:30 TRT", "with fewer than three, Friday\u2019s stand and are named so: " + two.kind);
    const old = by(M.name(day({ x: { alerts: { ...cardX().alerts, asOf: back(DAY, 4)[0] } } })), "money"), still = by(M.name(day({ x: { alerts: { ...cardX().alerts, asOf: back(DAY, 3)[0] } } })), "money");
    t(old === null && still !== null && still.day === back(DAY, 3)[0], "windows older than two sessions make no picture");
    const gone = M.windowsOf({ cardX: cardX({ x: { alerts: { ...cardX().alerts, dots: dots().map((d) => ({ ...d, e: "2026-12-17" })) } } }), alerts: null }, { t: NAME, card: DAY, day: DAY, days: DAYS });
    t(gone === null, "a contract that has expired is no place for money");
    t(by(M.name(day({ x: { alerts: null } })), "money") === null, "no windows, no picture");
  }
  {
    const s = by(m, "dealers"), rows = s.strikes;
    t(s.kind === `${NAME}\u2019s gamma flip` && M.figure(s.figure) === "95.00" && s.tone === "amber", "the flip is the figure");
    t(s.say === "Below it dealers turn short gamma, and their hedges follow a move." && s.note === "Dealers long calls, short puts, on the feed\u2019s convention.", "what lies beyond it, and by whose convention: " + s.note);
    t(same(rows.map((r) => r.k), [85, 90, 100, 105, 110]) && near(rows[1].g, -6e6), "gamma is summed over the expiries, and a strike the feed returned nothing for is not zero");
    t(s.walls.call === 110 && s.walls.put === 90 && near(M.gammaAt(s.pts, 97), 2e6), "its walls, and its gamma between two prices");
    t(same(s.rows, ["+$5.00M per 1% at 100.00", "Call wall 110", "Put wall 90"]), "what the picture names stands in words: " + s.rows);
    const low = by(M.name(day({ px: 92, was: 94 })), "dealers");
    t(low.say === "Above it dealers turn long gamma, and their hedges lean against a move.", "and under it the other way: " + low.say);
    t(by(M.name(day({ p: { now: live() } })), "dealers").note.endsWith("From Friday."), "a book of an earlier day says which day");
    t(by(M.name(day({ p: { split: true } })), "dealers") === null, "a book whose two readings disagree is not drawn");
    const twice = day(); twice.card.panels.levels.zeroGamma.count = 3;
    t(by(M.name(twice), "dealers") === null, "nor one that crosses zero more than once");
    const all = day(); all.card.panels.levels.zeroGamma = { px: null, count: 0, profile: { x: [90, 95, 100, 105, 110], g: [1e6, 2e6, 3e6, 4e6, 5e6] } };
    const a = by(M.name(all), "dealers");
    t(a.say === "Dealers stay long gamma from 90 to 110." && M.figure(a.figure) === "+$3.00M", "a book on one side of zero says so: " + a.say + " " + M.figure(a.figure));
  }
  {
    const s = by(m, "odds"), q = Q.oddsModel(day().card, { smileGate, ...Q.readsOf(day().cardX), now: { day: DAY, px: 100, at: DONE } }), sd = Math.sqrt(0.0072), F0 = 100.3;
    t(s.expiry === "2027-01-15" && s.s === 18 && s.kind === "The finish on Jan 15", "the month ahead is the sound expiry nearest thirty days: " + s.expiry);
    t(s.rare.n === 20 && M.figure(s.figure) === "1 in 20", "one chance in twenty where the quotes reach that far");
    for (const [v, z] of [[s.rare.hi, 1.6448536], [s.rare.lo, -1.6448536]]) t(near(v, F0 * Math.exp(z * sd - sd * sd / 2), 2e-3), "the edge is the lognormal\u2019s own: " + v);
    t(near(Q.above(q, s.s, s.rare.hi), 0.05, 1e-4) && near(1 - Q.above(q, s.s, s.rare.lo), 0.05, 1e-4), "and the options\u2019 own chance beyond it is one in twenty");
    t(s.say === `Options put that chance above ${F.px(s.rare.hi, 2)}, and again below ${F.px(s.rare.lo, 2)}.`, "in words: " + s.say);
    t(s.threads.length === 40 && s.threads.every((w, i) => near(w[w.length - 1], Q.quantile(q, s.s, (i + 0.5) / 40), 1e-9)) && s.at[s.at.length - 1] === s.s, "each thread is one chance in forty of the finish");
    t(s.threads.every((w, i) => !i || w.every((v, j) => v === null || v >= s.threads[i - 1][j])), "and threads never cross");
    const hi = s.read(18, 110), lo = s.read(18, 92), out = s.read(18, 180), near1 = s.read(0.2, 101);
    t(hi.up === true && near(hi.p, 1 - normal((Math.log(110 / F0) + sd * sd / 2) / sd), 2e-3) && near(hi.p, Q.above(q, 18, 110)), "a finger above the price reads the chance of finishing above it: " + hi.p);
    t(lo.up === false && near(lo.p, 1 - Q.above(q, 18, 92)) && lo.p < 0.5, "and under the price, below it: " + lo.p);
    t(out.p === null && out.why === "Past the last quoted strike." && M.laid(out).figure === UI.DASH, "past the last quoted strike it reads nothing, and says so");
    t(near1.s === 1 && near1.date === LIVE, "it stands on a session and not between two");
    const L = M.laid(hi);
    t(L.kind === "The finish on Jan 15" && L.figure === "13%" && L.say === "Options put that chance above 110.00.", "in the same words: " + JSON.stringify(L));
    t(M.share(0.0099) === "<1%" && M.share(0.996) === ">99%" && M.share(0.125) === "13%", "a chance is never printed as none or as certain");
    t(s.note === "Each thread is one chance in forty." && s.hint === "Hold any price to read its own." && by(M.name(day({ p: { hover: true } })), "odds").hint === "Point at any price to read its own.", "a hand holds, a pointer points");
    t(by(M.name(day({ p: { now: live() } })), "odds").note === "Each thread is one chance in forty, from Friday\u2019s quotes.", "curves of Friday say Friday");
    const late = M.name(day({ p: { now: live({ session: sessions(LIVE, 2)[1] }) } }));
    t(by(late, "odds") === null && by(late, "dealers") !== null, "curves two sessions old draw no odds");
    t(by(M.name(day({ p: { odds: null } })), "odds") === null && by(tell({ engine: null }), "odds") === null, "odds that came late, or that the card has not, are left out");
    const shut = day(); for (const e of shut.card.engine.expiries) e.smile.rmseIvPts = 9;
    t(by(M.name(shut), "odds") === null, "a curve far from its quotes gives no odds");
    const tight = day(); for (const e of tight.card.engine.expiries) e.smile.kq = [-0.25, 0.12];
    const r = by(M.name(tight), "odds");
    t(r.rare.n === 10 && r.say.includes(F.px(Q.quantile(q, 18, 0.9), 2)), "where the quotes stop short, one chance in ten: " + r.rare.n);
    t(r.rare.hi < 100.3 * Math.exp(0.12) && r.read(18, 114).p === null, "and nothing is read past them");
  }
  {
    const top = m.scenes.filter((s) => s.level);
    t(top.length === 4 && top.every((s) => s.axis === top[0].axis) && Object.isFrozen(top[0].axis), "the first four stand on one price axis, the same object");
    const a = top[0].axis;
    t(a.px === 100 && a.lo < 90 && a.hi > 110 && a.n === 18 && a.ticks.every((v) => v >= a.lo && v <= a.hi) && a.ticks.length >= 3, "it holds the price, the walls and the flip: " + JSON.stringify(a));
    t(a.hi >= by(m, "odds").rare.hi && a.lo <= by(m, "odds").rare.lo, "and the edges of the odds");
    t(top.every((s) => s.closes === top[0].closes), "and one line of closes");
  }
  {
    const s = by(m, "fear");
    const rows = card().panels.volContext.ivRank.rows, was = rows.slice(0, -1).map((r) => r.vol), place = (last) => by(M.name(day({ p: { now: live({ iv: last }) } })), "fear").say;
    t(M.figure(s.figure) === "40.0%" && s.say === "The highest since Aug 27." && s.iv.length === 80 && s.iv[0].d === "2026-08-27" && Math.max(...was) < 0.4, "its implied volatility and its place among the days it draws: " + s.say + " " + s.iv[0].d);
    t(place(0.29) === `Lower than on ${rows.filter((r) => r.vol > 0.29).length} of 80 sessions since Aug 27.` && place(0.33) === `Higher than on ${rows.filter((r) => r.vol < 0.33).length} of 80 sessions since Aug 27.` && place(0.1) === "The lowest since Aug 27." && place(0.9) === "The highest since Aug 27.", "counted from the nearer end, never rounded: " + [place(0.29), place(0.33), place(0.1), place(0.9)]);
    t(s.rows.join() === "Rank 37 of 100 on the feed\u2019s one-year scale", "the feed\u2019s own rank stands in the text, with its owner: " + s.rows);
    const px = card().panels.context.candles.map((r) => r[4]).slice(-22), r = px.slice(1).map((v, i) => Math.log(v / px[i])), mean = r.reduce((a, b) => a + b, 0) / 21, own = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / 20) * Math.sqrt(252);
    t(near(s.own, own) && s.note === `Realised volatility over 21 sessions: ${F.pct(own, 1)}.`, "and what the name itself did, as the rate it is and not as a move: " + s.note);
    const l = by(M.name(day({ p: { now: live() } })), "fear");
    t(l.now === 0.42 && l.rank === 41 && l.iv[l.iv.length - 1].d === LIVE && l.iv.length === 81, "a live reading is today\u2019s point");
    t(by(M.name(day({ p: { now: live({ iv: null, session: sessions(LIVE, 3)[2] }) } })), "fear") === null, "a volatility three sessions old is not");
  }
  {
    const s = by(m, "report"), mean = reports().reduce((a, r) => a + Math.abs(r[3]), 0) / 8;
    t(s.n === 3 && M.figure(s.figure) === "3" && s.kind === `Sessions to ${NAME}\u2019s next report`, "sessions to the next report");
    t(near(s.mean, mean) && s.say === "Options price \u00b17.0%. The last eight averaged \u00b15.0%.", "the priced move beside the size of the last eight: " + s.say);
    t(s.note === "Dec 23, after the close.", "its date: " + s.note);
    t(by(M.name(day({ p: { now: live() } })), "report").n === 2, "a session on, one fewer");
    const E = cardX().earnings, dated = (d, n, session) => by(M.name(day({ x: { earnings: { ...E, next: { ...E.next, d, sessions: n } } }, p: { now: live({ session }) } })), "report"), on = dated("2026-12-22", 2, "2026-12-22");
    t(on && on.kind === `${NAME} reports today` && on.n === 0, "and on the day it says today");
    t(dated("2026-12-21", 1, "2026-12-22") === null, "a report that has passed is not ahead");
    const bare = by(M.name(day({ x: { earnings: { ...E, impliedNext: null }, term: { status: "ok", silent: { eventMove: "far" }, earnings: { date: "2026-12-23" } } } })), "report");
    t(bare.em === null && bare.say === "The last eight moved it \u00b15.0% on average." && bare.note === "Dec 23, after the close. The expiries around it stand too far apart to price it.", "a move the options do not price is said, not drawn, and the date stays: " + bare.note);
    const guess = by(M.name(day({ x: { earnings: { ...E, impliedNext: null, next: { ...E.next, when: "unknown", confirmed: false } }, term: { status: "ok", silent: { eventMove: "far" }, earnings: { date: "2026-12-23" } } } })), "report");
    t(guess.sure === false && guess.note.startsWith("Dec 23, estimated. ") && s.sure === true, "a date that is a guess says so whatever else there is to say: " + guess.note);
    const none = M.name(day({ x: { earnings: { status: "ok", next: null, events: [] } } }));
    t(by(none, "report") === null, "with no dated report comes no report");
    const steps = (sds) => by(M.name(stepped(sds)), "ahead"), a1 = steps(ONE_DAY), a2 = steps(ONE_WEEK);
    t(a1.kind === `${NAME}\u2019s largest day ahead` && a1.say === "Options price it on Tuesday Dec 22." && near(a1.figure.v, 0.03, 1e-6), "the largest day the options price: " + [a1.kind, a1.say, a1.figure.v]);
    t(a2.kind === `${NAME}\u2019s largest days ahead` && a2.say === "Options price it a day, on average, from Dec 23 to Dec 24." && near(a2.figure.v, 0.025, 1e-6) && a2.top.to === "2026-12-24", "and where a stretch of days is priced larger than any single one, the stretch: " + [a2.kind, a2.say]);
    t(steps([["2026-12-21", 1, 0.01], ["2026-12-31", 6, 0.02]]) === null, "one single day is no comparison");
    t(by(M.name(day({ x: { earnings: { ...E, next: { ...E.next, confirmed: false, when: null } } } })), "report").note === "Dec 23, estimated.", "an estimated date says so");
  }
  {
    t(M.name(null).scenes.length === 0 && M.name(null).why !== null, "no card, no story, and it says so");
    const aged = (n, p = {}) => M.name(day({ p: { expected: sessions(DAY, n + 1)[n], ...p } }));
    t(aged(0).scenes.length === 6 && aged(2).scenes.length === 6 && aged(3).scenes.length === 0 && aged(3).why === `The last full read of ${NAME} is from Dec 18.`, "a card more than two sessions behind the last close tells no story: " + [aged(0), aged(2), aged(3)].map((q) => q.scenes.length) + " " + aged(3).why);
    t(aged(3, { now: live({ session: sessions(DAY, 4)[3] }) }).scenes.length >= 2, "unless today\u2019s price is there to tell");
    const thin = { card: { ...card({ engine: null, bars: 90 }), panels: { context: card({ bars: 90 }).panels.context } }, cardX: null, now: null, days: DAYS, alerts: null, odds: Q, gate: smileGate };
    t(M.name(thin).scenes.length === 0 && M.name(thin).why === "Too little is held to tell this name\u2019s day.", "one picture is no story");
    const no = day({ p: { days: [] } }); no.now = live();
    t(same(M.name(no).scenes.map((s) => s.id), ["price", "fear"]), "with no calendar nothing of an earlier day is called fresh: " + M.name(no).scenes.map((s) => s.id));
  }
  {
    const base = { day: LIVE, at: 1252, going: true, rows: LIST, paths: pathsOf(), alerts: feed(windows()) }, l = M.list(base);
    t(same(l.scenes.map((s) => s.t), ["SYB202", "SYA101", "SYD404", "SYC303"]), "the most moved first, by its own implied day, and those without one last: " + l.scenes.map((s) => s.t));
    const [b, a, d, c] = l.scenes;
    t(M.figure(b.figure) === "\u22128.10%" && b.tone === "down" && b.say === "That is 3.2 of its implied days, so far.", "its move and its size: " + b.say);
    t(b.note === "One flagged window, $9.00M. Reports in 2 sessions." && a.note === "3 flagged windows, $6.50M. Next report dated Feb 18." && d.note === "No flagged window. Reports today.", "its money and its next date: " + [b.note, a.note, d.note].join(" | "));
    t(c.say === "No implied day is held for it." && c.z === null && c.path.length === 0, "a name with no implied day says so");
    const held = M.list({ ...base, alerts: { ...feed(windows()), seen: 943, shed: 763 } }).scenes.map((q) => q.note);
    t(held[0] === "One among the market\u2019s 4 largest windows, $9.00M. Reports in 2 sessions." && held[2] === "None among the market\u2019s 4 largest flagged windows. Reports today.", "a name the record does not hold is not told as one without flagged windows: " + held.join(" | "));
    t(near(a.flag.up, 3.5e6) && near(a.flag.down, 2e6) && near(a.flag.flat, 1e6), "the lean of its money: " + JSON.stringify(a.flag));
    t(b.path.length === 40 && b.path[39].z === -3.2 && b.path[39].m === 1252 && b.path.every((q) => q.z !== null), "its path ends on the figure, and a missing reading is left out");
    t(b.top >= 3.2 && d.top === 1.25 && l.scenes.every((s) => s.most === 9e6), "each on its own scale of implied days, all on one scale of money");
    t(l.scenes.every((s) => s.href === "/flows/ticker/?t=" + s.t), "an address names one name, never the list");
    t(M.list({ ...base, alerts: feed(windows(), DAY) }).scenes.every((s) => s.flag === null && !/flagged/.test(s.note)), "windows of another day are not this day\u2019s");
    t(M.list({ ...base, paths: { ...pathsOf(), day: DAY } }).scenes.every((s) => !s.path.length), "nor are paths");
    const many = Array.from({ length: 30 }, (_, i) => ({ t: "SYF" + String(i).padStart(3, "0"), px: 10, chg: 0.01 * i, z: i / 10, ahead: null, report: null }));
    t(M.list({ ...base, rows: many }).scenes.length === 12 && M.list({ ...base, rows: many }).scenes[0].t === "SYF029", "at most twelve");
    t(M.list({ ...base, rows: [] }).why === "No name on this list has a price today." && M.list(null).scenes.length === 0, "an empty list says so");
    words(l, M, t, "list");
  }
  words(m, M, t, "full"); words(M.name(day({ p: { now: live(), alerts: feed(windows()), hover: true } })), M, t, "live"); words(tell({ odds: "report", px: 390.1, was: 380 }), M, t, "skewed");
  for (const w of STORED) {
    const p = { card: w.card, cardX: w.cardX, now: null, days: back(w.card.sessionDate, 60).concat(sessions(w.card.sessionDate, 61).slice(1)), alerts: null, odds: Q, gate: smileGate, split: false };
    const own = M.name(p);
    t(own.scenes.length >= 3, w.card.ticker + ": the dry run\u2019s card tells a story, " + own.scenes.map((s) => s.id));
    words(own, M, t, w.card.ticker);
  }
  return bad;
}

const ART = "flows-play-art.js", DRAWN = ["flows-ui.js", "flows-light.js", "flows-minute-model.js", "flows-minute-art.js", MODEL, ART];
const bootArt = (patch) => bootModules(DRAWN, patch ? { [ART]: patch } : {}).window.FlowsUI;
const BOXES = { desk: { W: 1440, H: 900, phone: false, pic: { x: 79, y: 341, w: 1282, h: 433, foot: 796 } }, phone: { W: 390, H: 844, phone: true, pic: { x: 24, y: 290, w: 342, h: 446, foot: 758 } }, wide: { W: 2560, H: 1440, phone: false, pic: { x: 141, y: 520, w: 2278, h: 794, foot: 1336 } } };

function draws(UI) {
  const { playModel: M, playArt: { PLATES } } = UI, bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, full = day({ p: { now: live(), alerts: feed(crowd()) } });
  const beside = day({ px: 97, was: 96, p: { odds: null } });
  beside.card.panels.levels.zeroGamma = { px: 95, count: 1, profile: { x: [85, 95, 96, 103, 110], g: [-4e6, 0, 7.4e6, 9e6, 1e7] } };
  let named = 0, worded = 0, aheads = 0, ruled = 0;
  const worlds = [["full", M.name(full)], ["closed", M.name(day())], ["beside its flip", M.name(beside)], ["a day ahead", M.name(stepped(ONE_DAY))], ["a week ahead", M.name(stepped(ONE_WEEK))], ...STORED.map((w) => [w.card.ticker, M.name(day({ p: { ...w, now: null } }))]), ["list", M.list({ day: LIVE, at: 1240, going: true, rows: LIST, paths: pathsOf(), alerts: feed(windows()) })]];
  for (const [who, m] of worlds) for (const [size, c] of Object.entries(BOXES)) for (const sc of m.scenes) {
    const at = who + " " + size + " " + sc.id, plate = PLATES[sc.id](sc, c, null), { x, y, w, h } = c.pic, last = plate.beats[plate.beats.length - 1], by = (re, b = last) => b.marks.filter((q) => re.test(q.key)), one = (key, b = last) => b.marks.find((q) => q.key === key);
    for (const b of plate.beats) {
      t(b.marks.length > 0 && b.marks.length <= 1500 && new Set(b.marks.map((q) => q.key)).size === b.marks.length, at + ": each mark has a key of its own, and a filament");
      t(b.marks.every((q) => q.p.every(Number.isFinite) && q.hw > 0 && q.p[0] >= 0 && q.p[2] <= c.W && Math.min(q.p[1], q.p[3]) >= y - 30 && Math.max(q.p[1], q.p[3]) <= y + h + 20), at + ": every mark lies inside the picture");
      t((b.tags || []).filter(Boolean).every((q) => Number.isFinite(q.x) && Number.isFinite(q.y) && !/undefined|NaN|null/.test(q.text || "")), at + ": every label has a place and a word");
    }
    t(Number.isFinite(plate.T) && plate.T >= 5000 && plate.T <= 13000 && plate.beats.every((b) => b.at < plate.T), at + ": it turns by itself");
    const a = sc.axis, Y = a && ((v) => y + (a.hi - v) / (a.hi - a.lo) * h);
    if (sc.id === "money") {
      const cell = new Map(); for (const q of sc.list) if (q.k >= a.lo && q.k <= a.hi) cell.set(q.k + "|" + q.e, (cell.get(q.k + "|" + q.e) || 0) + q.p);
      t(sc.list.every((q) => q.k < a.lo || q.k > a.hi || cell.get(q.k + "|" + q.e) <= sc.top.p + 1), at + ": no beam is longer than the one the sentence names: " + JSON.stringify(sc.top));
      const beams = by(/^b\d+$/), ks = new Set(sc.list.map((q) => q.k)), long = (q) => q.p[2] - q.p[0] + (q.p[2] - q.p[0] > 3.8 ? 1.2 : 0), parts = sc.list.flatMap((q) => [q.up, q.flat, q.down]).filter((v) => v > 0).sort((p, q) => q - p).slice(0, 5), top = beams.map(long).sort((p, q) => q - p).slice(0, 5);
      t(beams.every((q) => q.p[1] < y || q.p[1] > y + h || [...ks].some((k) => near(Y(k), q.p[1], 1e-6))), at + ": a beam lies at its strike");
      t(top.every((v, i) => near(v / top[0], parts[i] / parts[0], 0.02)), at + ": and is as long as its premium: " + top.map((v) => v.toFixed(1)) + " for " + parts);
    }
    if (sc.id === "dealers") for (const b of plate.beats) {
      const walls = by(/^w[cpf]$/, b), names = b.tags.filter((q) => q.of);
      t(walls.length === names.length && walls.every((q) => names.some((n) => n.of === q.key && Math.abs(n.y - q.p[1]) <= 4.01)), at + ": no level is drawn without its name");
    }
    if (sc.id === "dealers") { const own = sc.strikes.filter((r) => r.k >= a.lo && r.k <= a.hi), most = own.reduce((p, q) => (Math.abs(q.g) > Math.abs(p.g) ? q : p)), long = (k) => { const q = one("g" + k, plate.beats[0]).p; return q[2] - q[0]; }; t(own.every((r) => near(long(r.k) / long(most.k), Math.max(1 / long(most.k), Math.abs(r.g / most.g)), 1e-6)), at + ": a bar is as long as its gamma"); }
    if (sc.id === "dealers" && a.px > sc.pts[0][0] && a.px < sc.pts[sc.pts.length - 1][0]) {
      const b = plate.beats[1], on = one("at", b), rim = on && by(/^k\d+$/, b).map((q) => q.p).find((p) => (p[1] - on.p[1]) * (p[3] - on.p[1]) <= 0), fig = b.tags.find((q) => q && q.text === UI.F.money(sc.at, true));
      t(Boolean(rim) && near(on.p[1], Y(a.px), 1e-6) && Math.abs(on.p[0] - rim[0] - (on.p[1] - rim[1]) / (rim[3] - rim[1] || 1) * (rim[2] - rim[0])) < 3, at + ": the price stands on the curve of gamma");
      t(!fig || (sc.flip !== null && fig.x > on.p[0] && Math.abs(fig.y - on.p[1]) < 60), at + ": and its figure beside it");
      if (sc.flip !== null && fig) named += 1;
      t(sc.flip === null || sc.flip < a.lo || sc.flip > a.hi || (Boolean(one("wf", b)) && b.tags.some((q) => q && q.of === "wf")), at + ": the flip keeps its line and its name");
    }
    if (sc.id === "fear" && sc.own !== null) {
      const z = by(/^z\d+$/), tag = last.tags.find((q) => q && /^realised /.test(q.text || "")), tip = z[z.length - 1].p;
      t(!tag || (Math.abs(tag.y + (c.W >= 2000 ? 11.5 : 8.5) - tip[3]) <= 125 && tag.x <= tip[2] + 1 && tip[2] - tag.x <= 45), at + ": the word for the line stands at the line\u2019s end: " + (tag && [tag.x - tip[2], tag.y - tip[3]].map(Math.round)));
      if (tag) worded += 1;
      const year = last.tags.find((q) => q && q.text === "each day"), today = one("here").p[1];
      t(!year || (year.up ? today - year.y : year.y - today) >= 9.99 || (year.up ? today - year.y : year.y - today) < -9.99, at + ": the ruler\u2019s name keeps off today\u2019s light: " + (year && Math.round(today - year.y)));
      if (year) ruled += 1;
    }
    if (sc.id === "odds") {
      const ends = sc.threads.map((q, i) => ({ v: q[q.length - 1], p: by(new RegExp("^h" + i + "\\.")).map((k) => k.p).pop() })).filter((q) => q.v !== null && q.v < a.hi && q.v > a.lo && q.p);
      t(ends.length > 20 && ends.every((q) => near(q.p[3], Y(q.v), 1e-6)), at + ": a thread ends on its own quantile");
      for (const k of [1, 2, Math.round(sc.s / 2), sc.s - 1, sc.s]) {
        const own = PLATES.odds({ ...sc, report: k }, c), row = own.beats[1].marks.filter((q) => /^h20\./.test(q.key)).map((q) => q.p), line = own.beats[1].marks.find((q) => q.key === "rep").p[0];
        t(row.some((q) => near(q[2], line, 1e-9)) && row.every((q, i) => q[2] > q[0] && (!i || near(q[0], row[i - 1][2], 1e-9))), at + ": the threads bend on the session of a report, " + k);
        t(k === 1 || k > sc.s || row.some((q) => near(q[2], line - (line - one("now", own.beats[1]).p[0]) / k, 1e-6)), at + ": and not before the close that comes ahead of it, " + k);
      }
    }
    if (sc.id === "report") t(last.tags.some((q) => q && q.text === UI.F.day(sc.date) + (sc.sure ? "" : " est.")), at + ": the next date stands under its light, a guess as a guess");
    if (sc.id === "ahead") {
      const foot = last.tags.filter((q) => q.y === c.pic.foot), lit = by(/^b\d+\.0$/).filter((q) => q.tone === "amber"), tall = Math.max(...by(/^b\d+\.0$/).map((q) => q.p[1] - q.p[3]));
      t(lit.length === 1 && near(lit[0].p[1] - lit[0].p[3], tall, 1e-6), at + ": the step that is named is the tallest");
      t(foot.every((q) => /^([A-Z][a-z]{2} )?\d{1,2}$/.test(q.text)) && /^[A-Z]/.test(foot[0].text) && foot.filter((q, i) => i && /^[A-Z]/.test(q.text)).length >= 1, at + ": days name their month where it changes: " + foot.map((q) => q.text));
      aheads += 1;
    }
    if (sc.id === "report") {
      const mid = y + h * 0.5, tip = (i) => mid - one("b" + i + ".8").p[3], cap = (i) => { const q = one("q" + i + "1"); return q ? mid - q.p[1] : null; }, unit = tip(0) / sc.past[0].mv;
      t(sc.past.every((r, i) => near(tip(i), r.mv * unit, 1e-6) && (r.em === null ? cap(i) === null : near(cap(i), r.em * unit, 1e-6))), at + ": each report stands on one scale with what was priced for it");
      t(by(/^d\d+$/).length === Math.max(0, sc.n - 1) && (sc.em === null ? Boolean(one("nx")) : near(mid - one("nx1").p[1], sc.em * unit, 1e-6)), at + ": a tick a session, and the next report on the same scale");
    }
    if (sc.id === "one" && sc.flag && sc.flag.n) { const lit = by(/^m[ufd]$/).reduce((v, q) => v + q.p[2] - q.p[0], 0), full1 = w * (c.phone ? 0.78 : 0.86); t(Math.abs(lit - sc.flag.total / sc.most * full1) < 5, at + ": the money of a list has one scale"); }
  }
  const far = (own) => M.name(day({ p: { now: live(), alerts: feed(own.map(([e, p], i) => ({ t: NAME, cp: i % 2 ? "P" : "C", k: 100 + 5 * (i % 3), exp: e, prem: p, askPrem: p / 2, bidPrem: p / 4 }))) } })).scenes.find((s) => s.id === "money");
  for (const [who, own, least] of [["three far years", [["2026-12-24", 9e6], ["2027-12-17", 1.2e6], ["2028-01-21", 1.1e6], ["2028-12-15", 1e6], ["2027-02-19", 4e5], ["2027-03-19", 3e5]], 4], ["every year far", [["2027-12-17", 5e6], ["2028-01-21", 1.4e6], ["2028-06-16", 1.3e6], ["2028-12-15", 1.2e6], ["2029-01-19", 1.1e6], ["2029-06-15", 1e6]], 3]]) for (const [size, c] of Object.entries({ small: { W: 320, H: 568, phone: true, pic: { x: 24, y: 256, w: 272, h: 204, foot: 482 } }, narrow: { W: 375, H: 667, phone: true, pic: { x: 24, y: 270, w: 327, h: 289, foot: 581 } }, ...BOXES })) {
    const plate = PLATES.money(far(own), c, null), long = c.phone ? 6.7 : c.W >= 2000 ? 9.2 : 7, foot = plate.beats[0].tags.filter((q) => q && q.y === c.pic.foot && q.text);
    t(foot.length >= (size === "small" ? 3 : least) && foot.every((q, i) => (i + 1 < foot.length ? q.x + q.text.length * long + 1 <= foot[i + 1].x : q.x + q.text.length * long <= c.pic.x + c.pic.w + 1)), who + ", " + size + ": each expiry keeps room for its own name: " + foot.map((q) => q.text + "@" + Math.round(q.x)).join(" "));
    t(foot.filter((q) => /^[A-Z][a-z]{2} 20\d\d$/.test(q.text)).length >= (size === "small" ? 1 : 2), who + ", " + size + ": a far one is a month and its year");
  }
  t(named > 2, "the price\u2019s own gamma is named on the curve: " + named);
  t(worded > 2, "and the realised line at its end: " + worded);
  t(aheads >= 3, "a day ahead was drawn: " + aheads);
  t(ruled >= 6, "the ruler of volatility has its name: " + ruled);
  return bad;
}

const READER = "flows-play.js", readerText = fs.readFileSync(new URL("../assets/js/" + READER, import.meta.url), "utf8");
async function reads(patch = []) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
  let text = readerText;
  for (const [from, to] of patch) { if (text.split(from).length !== 2) throw new Error("mutant anchor must occur exactly once in " + READER + ": " + from); text = text.replace(from, () => to); }
  const never = 1e9, tell = async (kind, o) => {
    let at = 0;
    const timers = [], events = new Map(), later = (ms, fn) => { if (ms < never) timers.push({ at: at + ms, fn }); }, once = (ms, v) => new Promise((r) => { if (ms <= 0) r(v); else later(ms, () => r(v)); });
    const state = { card: null, cardX: { status: "pending", loading: true } }, page = { row: null, busy: false }, asked = [];
    const flows = { minute: {}, playModel: { name: (p) => ({ p }), list: (p) => ({ p }), figure: () => "" }, playArt: { PLATES: {} }, h: () => null, F: { axis: () => 1200, open: () => 1050, day: String, tick: String }, defer: (g) => (g === "odds" ? once(o.odds || 0, null) : Promise.resolve()), freshness: { market: () => ({ expected: "2026-12-18" }) }, luxName: { now: () => page.row, waits: () => page.busy, total: () => null, model: { reads: () => ({ split: false }) } }, boardsModel: { pick: () => [] }, boardMine: null };
    const list = { names: [NAME], ready: null, told: false, model: null, data: {} };
    later(o.card || 0, () => { state.card = { ticker: NAME, panels: {} }; if (o.live !== undefined) page.busy = true; });
    if (o.none !== undefined) later(o.none, () => { state.none = true; });
    later((o.card || 0) + (o.x || 0), () => { state.cardX = { status: "ok", sessionDate: DAY }; });
    if (o.live !== undefined) later((o.card || 0) + o.live, () => { page.row = { px: 103 }; page.busy = false; });
    later(o.odds || 0, () => { ctx.window.FlowsQuant = { odds: "odds", smileGate: "gate" }; });
    later(o.model || 0, () => { list.model = { day: DAY, live: false }; list.told = true; });
    later((o.model || 0) + (o.data || 0), () => { ctx.window.FlowsUI = Object.freeze({ ...ctx.window.FlowsUI, boardMine: { paths: () => "paths" } }); list.data = { series: 1, flags: "flags", strips: 1 }; });
    const doc = { dispatchEvent: (e) => { const f = events.get(e.type); if (f) f(e); }, getElementById: () => null, querySelector: () => ({}) }, ctx = { window: { FlowsUI: Object.freeze(flows) }, document: doc, CustomEvent: class { constructor(type, q) { this.type = type; this.detail = q.detail; } }, performance: { now: () => at }, setTimeout: (fn, ms) => { timers.push({ at: at + ms, fn }); return 1; }, matchMedia: () => ({ matches: false }), location: { search: "?t=" + NAME }, URLSearchParams, Promise, fetch: (u) => { asked.push(u); return once(o.feed || 0, { ok: true, json: () => ({ rows: "feed" }) }); } };
    events.set(kind === "name" ? "ft:hold" : "bd:hold", (e) => e.detail(kind === "name" ? state : list));
    vm.runInNewContext(text, ctx);
    let out = null, done = null;
    ctx.window.FlowsUI.play.story(kind).read().then((m) => { out = m; done = at; });
    while (done === null && at < 20000) { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); at += 20; for (const q of timers.splice(0).sort((a, b) => a.at - b.at)) if (q.at <= at) q.fn(); else timers.push(q); }
    return { p: out && out.p, done, asked };
  };
  {
    const q = await tell("name", {});
    t(q.done < 200 && q.p.cardX && q.p.now === null && q.p.odds === "odds" && q.p.gate === "gate" && q.p.alerts.rows === "feed", "with everything held the story starts at once: " + q.done);
    t(q.p.expected === "2026-12-18", "and knows the last session that closed: " + q.p.expected);
    t(q.asked.join() === "/api/flows/flowalerts", "and asks for one row: " + q.asked);
    const late = await tell("name", { card: 4000, x: 900, live: 1300 });
    t(late.done >= 5300 && late.done < 5700 && late.p.cardX && late.p.now && late.p.now.px === 103, "a card, its companion and a live price on their way are waited for: " + late.done);
    const some = await tell("name", { live: 1200 });
    t(some.p.now && some.done >= 1200 && some.done < 1500, "a live price on its way is not told as the close before: " + some.done);
    const none = await tell("name", { x: never, live: never, odds: never, feed: never });
    t(none.done >= 2500 && none.done < 3100 && none.p.cardX === null && none.p.now === null && none.p.odds === null && none.p.alerts === null, "what never comes is dropped after 2.6 s, all of it together: " + none.done);
    const known = await tell("name", { card: never, none: 400 });
    t(known.done >= 400 && known.done < 700 && known.p === null && !known.asked.length, "a name the page knows to have no card is answered as soon as it knows: " + known.done);
    const odd = await tell("name", { odds: never });
    t(odd.done < 2800 && odd.p.odds === null && odd.p.cardX && odd.p.alerts, "odds alone the same: " + odd.done);
    const gone = await tell("name", { card: never });
    t(gone.p === null && gone.done < 15300, "a page that never gets its card says so: " + gone.done);
  }
  {
    const q = await tell("list", { model: 600, data: 700 });
    t(q.done >= 1300 && q.done < 1600 && q.p.day === DAY && q.p.paths === "paths" && q.p.alerts === "flags", "a list waits for its day and its money: " + q.done);
    const bare = await tell("list", { data: never });
    t(bare.done >= 2500 && bare.done < 2900 && bare.p.day === DAY && bare.p.paths === null, "and is told without them after 2.6 s: " + bare.done);
    t(!q.asked.length && !bare.asked.length, "a list asks for nothing");
  }
  return bad;
}

assert.deepEqual(judge(boot()), []);
assert.deepEqual(draws(bootArt()), []);
assert.deepEqual(await reads(), []);
const cleared = checks;

{
  const { UI: both } = bootLux([], { files: ["flows-minute-model.js", MODEL, "flows-lux-name.js"] }), page = both.luxName && both.luxName.model;
  assert.ok(page, "the page's own model is there to compare with"); checks++;
  const base = card(), px = base.panels.context.candles.map((r) => r[4]), days = base.panels.context.candles.map((r) => r[0]), r = px.map((v, i) => (i ? Math.log(v / px[i - 1]) : null)), known = new Map(base.panels.volContext.ivRank.rows.map((q) => [q.date, q.vol]));
  const own = px.map((_, i) => { if (i < 21) return null; const w = r.slice(i - 20, i + 1), m = w.reduce((a, b) => a + b, 0) / 21; return Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / 20) * Math.sqrt(252); });
  const series = (off) => { const at = days.map((d, i) => i).filter((i) => own[i] !== null); return { vrp: { status: "ok", series: { d: at.map((i) => days[i]), x: at.map((i) => (known.get(days[i]) || 0.3) + off - own[i]) } } }; };
  for (const [what, w, n] of [["a year that agrees with the card", { card: base, cardX: cardX({ x: series(0) }) }, 239], ["a year that does not", { card: base, cardX: cardX({ x: series(0.05) }) }, 80], ...STORED.map((q) => [q.card.ticker, q, null])]) {
    const mine = both.playModel.volYear(w.card, w.cardX).iv, theirs = page.volYear(w.card, w.cardX), rows = w.card.panels.volContext.ivRank.rows.filter((q) => q.vol > 0).length;
    assert.deepEqual(mine.map((q) => q.v), theirs.length ? theirs : mine.map((q) => q.v), what + ": the year of volatility is the page's"); checks++;
    assert.equal(mine.length, theirs.length || rows, what + ": and where the page draws none, only the card's own rows stand"); checks++;
    if (n !== null) { assert.equal(mine.length, n, what); checks++; }
  }
}

const PLANTS = [
  ["the held windows told as all of them", [["rows.length, null, null, heldOf(fd));", "rows.length, null, null, null);"]]],
  ["the most said of windows that are not all known", [["sure = w.most === null && w.total - w.drawn <= top.p - (next ? next.p : 0);", "sure = true;"]]],
  ["an hour of money told as a day\u2019s", [["+ (w.from === null ? \"\" : ` from ${F.tick(F.open(w.day) + w.from)} TRT`), href", ", href"]]],
  ["a far month told as a day", [["for ${monthSaid(top.e, w.day)}", "for ${F.day(top.e)}"]]],
  ["a place counted from the wrong end", [["`Higher than on ${under}`", "`Higher than on ${over}`"]]],
  ["a low place told from the far end", [["${under < over ? ", "${false ? "]]],
  ["a place that counts today", [["was = list.slice(0, -1),", "was = list,"]]],
  ["a yearly rate told as a move", [["`Realised volatility over ${RULE.SESSIONS} sessions: ${F.pct(own, 1)}.`", "`${ctx.t} itself moved at ${F.pct(own, 1)} over ${RULE.SESSIONS} sessions.`"]]],
  ["a date dropped for a reason", [["note: when + (em === null && Object.prototype.hasOwnProperty.call(SILENT, code) ? \" \" + SILENT[code] : \"\"),", "note: em === null && Object.prototype.hasOwnProperty.call(SILENT, code) ? SILENT[code] : when,"]]],
  ["a single day over a larger week", [["const top = priced.reduce(", "const top = priced.filter((s) => s.k === 1).reduce("]]],
  ["a card of any age", [["if (old === null || old > RULE.LAG) return none(", "if (false) return none("]]],
  ["a name the record dropped told as quiet", [["if (flag.most !== null) return flag.n", "if (flag.most !== null && flag.n) return flag.n"]]],
  ["puts bought read as bullish", [["up: r.cp === \"C\" ? s.ask : s.bid, down: r.cp === \"C\" ? s.bid : s.ask, flat: s.flat });", "up: s.ask, down: s.bid, flat: s.flat });"]]],
  ["a window with no side given one", [["return x ? { ask: x.ask, bid: x.bid, flat: x.none } : null;", "return x ? { ask: x.ask + x.none, bid: x.bid, flat: 0 } : null;"]]],
  ["old windows drawn", [["return n !== null && n <= most; };", "return n !== null && n <= most + 1; };"]]],
  ["expired contracts drawn", [[" || !isDay(r.e) || r.e < day) continue;", " || !isDay(r.e)) continue;"]]],
  ["windows of one place left apart", [["const key = x.k + \"|\" + x.e,", "const key = x.k + \"|\" + x.e + \"|\" + x.p,"]]],
  ["calls and puts of one place told apart", [["const key = x.k + \"|\" + x.e,", "const key = x.cp + \"|\" + x.k + \"|\" + x.e,"]]],
  ["puts hidden behind calls", [["top.C && top.P ? \"Calls and puts\" : ", ""]]],
  ["the whole called the drawn", [["total: past(prem) && prem >= drawn ? prem : drawn", "total: drawn"]]],
  ["a move divided by the day it made", [["(rows.filter((r) => r.date < ctx.card).pop() || {}).vol;\n", "(rows.filter((r) => r.date <= ctx.card).pop() || {}).vol;\n"]]],
  ["a running session told as finished", [["so = ctx.going ? \", so far.\" : \".\";", "so = \".\";"]]],
  ["a split book drawn", [[" || p.split === true) return null;", ") return null;"]]],
  ["a strike with nothing read as zero", [["g: own.length ? own.reduce((a, b) => a + b, 0) : null", "g: own.reduce((a, b) => a + b, 0)"]]],
  ["a book that crosses twice", [["pos && count === 1 && at !== null", "pos && at !== null"]]],
  ["the convention unnamed", [["note: \"Dealers long calls, short puts, on the feed\\u2019s convention.\" + read", "note: \"Dealer gamma by strike.\" + read"]]],
  ["stale curves drawn", [["behind >= RULE.ODDS_LAG", "behind > RULE.ODDS_LAG"]]],
  ["the nearest expiry instead of the month", [["H = far.length ? near(far) : null;", "H = dates[0];"]]],
  ["a finger that reads the same side everywhere", [["p: inside ? (up ? a : 1 - a) : null", "p: inside ? a : null"]]],
  ["a chance past the last quoted strike", [["p: inside ? (up ? a : 1 - a) : null", "p: a === null ? null : up ? a : 1 - a"]]],
  ["an edge outside the quotes", [["(v !== null && Q.inside(m, H.s, v) ? v : null)", "v"]]],
  ["threads of unequal chance", [["(i + 0.5) / N", "(i + 1) / (N + 1)"]]],
  ["a chance under one in a hundred printed as one", [["p < 0.01 ? \"<1%\" : ", ""]]],
  ["a chance printed as certain", [["p > 0.99 ? \">99%\" : ", ""]]],
  ["pictures on axes of their own", [["s.axis = axis;", "s.axis = Object.freeze({ ...axis, hi: axis.hi * (s.id === \"odds\" ? 1.02 : 1) });"]]],
  ["an axis that leaves a wall out", [["if (past(v) && v >= low && v <= top) { lo = Math.min(lo, v); hi = Math.max(hi, v); }", "if (past(v) && v >= low && v <= top) { lo = Math.min(lo, v); hi = Math.min(hi, 108); }"]]],
  ["realised over twenty sessions", [["realised(px, n = RULE.SESSIONS)", "realised(px, n = RULE.SESSIONS - 1)"]]],
  ["reports averaged with their signs", [["a + Math.abs(r.mv), 0) / past8.length", "a + r.mv, 0) / past8.length"]]],
  ["a passed report still ahead", [["if (!(n >= 0) || d < ctx.day) return null;", ""]]],
  ["an estimated date told as set", [["(nx.confirmed === true ? \".\" : \", estimated.\")", "\".\""]]],
  ["a list by the size of the percent", [["size(b) - size(a) || Math.abs(b.chg)", "Math.abs(b.chg)"]]],
  ["a list without an end", [["MOST: 12,", "MOST: 50,"]]],
  ["another day\u2019s money in a list", [["(feed.session || feed.sessionDate) !== day) return null;\n    const own", "false) return null;\n    const own"]]],
  ["another day\u2019s paths in a list", [["p.paths && p.paths.day === p.day && num(p.paths.open)", "p.paths && num(p.paths.open)"]]],
  ["a sentence of twenty words", [["}, ${money(top.p)}.`,", "} of all the flagged premium that was seen in this name on the day, ${money(top.p)}.`,"]]],
  ["a promise", [["and their hedges follow a move.\" :", "and their hedges will follow a move.\" :"]]],
  ["a hyphen for a minus", [["return DAY.figureText(f);", "return DAY.figureText(f).replace(\"\\u2212\", \"-\");"]]],
];
const DRAWN_WRONG = [
  ["the price beside the curve of gamma", [["[dot(\"at\", L(sc.at), yp", "[dot(\"at\", L(sc.at * 1.4), yp"]]],
  ["a curve of gamma with no figure", [["if (y0 !== undefined) last.splice(", "if (false) last.splice("]]],
  ["the word for a line over its old peak", [["[q[1] + off, q[1] - off - tall]", "[q[1] - off - tall - 170, q[1] + off + 170]"]]],
  ["a figure that pushes the flip away", [["const y0 = [named, named.filter((t) => t.of === \"wf\")].map(beside)", "const y0 = [[]].map(beside)"], ["last.splice(named.filter((t) => t.of === \"wf\").length, 0, tag(y0))", "last.unshift(tag(y0))"]]],
  ["beams of one length", [["const v = win[tone] * K;", "const v = win[tone] > 0 ? 24 : 0;"]]],
  ["the ruler\u2019s name in today\u2019s light", [["(end[1] - over < 4 ? 10 : 6)", "6"]]],
  ["expiries that write over each other", [["Math.max(c.phone ? 48 : big(c) ? 88 : 64, stamp(sc, e).length * letter(c) + 2)", "(c.phone ? 48 : big(c) ? 88 : 64)"]]],
  ["a level without its name", [["...told(two, t2)", "...two"], ["const kept = [];", "const kept = [], loud = list.filter((q) => q && q.of); list = list.filter((q) => !q || !q.of || q === loud[0]);"]]],
  ["bars on a scale of their own", [["Math.max(1, a * room * 0.8)", "Math.max(1, Math.sqrt(a) * room * 0.8)"]]],
  ["a fan that widens before the report", [["xs[j] = X(sc.report);", ""]]],
  ["a fan that bends a session early", [["if (sc.report > 1) xs[Math.min(j - 1, Math.max(1, near(was)))] = was;", ""]]],
  ["the next report on a scale of its own", [["wide, Y(q * sc.em), cx + wide, Y(q * sc.em), c.phone ? 1 : 1.4", "wide, Y(q * sc.em * 1.2), cx + wide, Y(q * sc.em * 1.2), c.phone ? 1 : 1.4"]]],
  ["a guess drawn as a date", [[" + (sc.sure ? \"\" : \" est.\")", ""]]],
  ["days with no month", [["if (d.slice(0, 7) !== month) t.text = F.day(d);", ""]]],
  ["a session too many", [["for (let i = 1; i < n; i++) marks.push(line(\"d\" + i, bx", "for (let i = 1; i <= n; i++) marks.push(line(\"d\" + i, bx"]]],
  ["each name\u2019s money as wide as the picture", [["/ sc.most;", "/ sc.flag.total;"]]],
];
const READ_WRONG = [
  ["a card waited for that is known to be absent", [[" && !own.state.none", ""]]],
  ["a story that does not know what day it is", [["expected: UI.freshness.market().expected, ", ""]]],
  ["a live price told as the close before", [[" || (UI.luxName && !UI.luxName.now(own.state.card) && UI.luxName.waits())", ""]]],
  ["a live price waited for on every closed day", [[" && UI.luxName.waits())", ")"]]],
  ["a companion waited for without an end", [["while (loading() && performance.now() - t1 < LATE_MS)", "while (loading())"]]],
  ["odds waited for without an end", [["const left = Math.max(300, LATE_MS - (performance.now() - t1))", "const left = 1e6"]]],
  ["the waits one after the other", [["const left = Math.max(300, LATE_MS - (performance.now() - t1))", "const left = LATE_MS"]]],
  ["a list told before its money", [["while (own && own.model && !whole() && late() - t1 < LATE_MS)", "while (false)"]]],
  ["a request for the names of a list", [["async function readList() {", "async function readList() { get(\"events\");"]]],
];
let caught = 0;
const missed = [];
for (const [what, patch] of PLANTS) {
  let found;
  try { found = judge(boot(patch)); } catch (e) { found = [String(e.message)]; assert.ok(!/anchor must occur/.test(e.message), what + ": " + e.message); }
  if (found.length) caught++; else missed.push(what);
}
for (const [what, patch] of READ_WRONG) { const found = await reads(patch).catch((e) => { assert.ok(!/anchor must occur/.test(e.message), what + ": " + e.message); return [String(e.message)]; }); if (found.length) caught++; else missed.push(what); }
for (const [what, patch] of DRAWN_WRONG) {
  let found;
  try { found = draws(bootArt(patch)); } catch (e) { found = [String(e.message)]; assert.ok(!/anchor must occur/.test(e.message), what + ": " + e.message); }
  if (found.length) caught++; else missed.push(what);
}
assert.deepEqual(missed, [], "planted builds that pass");
void AT;
console.log(`\u2713 flows-play: ${cleared} checks on the leaf and the pictures of a name's and a list's story, ${checks} in all, ${caught} planted builds caught`);
