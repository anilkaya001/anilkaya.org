import assert from "node:assert/strict";
import { bootModules } from "./lib/ui-boot.mjs";
import { world, sessionsBack, stampOf, OPEN, DAY } from "./lib/minute-world.mjs";

let checks = 0;
const MODEL = "flows-minute-model.js";
const boot = (patch) => bootModules(["flows-ui.js", MODEL], patch ? { [MODEL]: [patch] } : {}).window.FlowsUI.minuteModel;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 1e-9) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
const by = (m, id) => m.scenes.find((s) => s.id === id) || null;

const TIDE = (day, points, extra) => ({ v: 1, session: day, tide: { status: "ok", t: points.map((p) => stampOf(p[0], day)), ncp: points.map((p) => p[1]), npp: points.map((p) => p[2]) }, ...extra });
const FLAT = Array.from({ length: 79 }, (_, i) => [OPEN + 5 * i, 1e6 * i, -5e5 * i]);
const PULSE = (day, points) => ({ v: 2, sessionDate: day, tide: { status: "ok", points: points.map((p) => ({ t: stampOf(p[0], day), callPrem: p[1], putPrem: p[2] })) } });
const YEAR = (nets, day = DAY) => ({ status: "ok", cols: ["net", "d"], days: sessionsBack(day, nets.length + 1).slice(0, -1).map((d, i) => [nets[i], d]) });
const DONE = Date.parse(DAY + "T23:30:00Z"), MID = Date.parse(DAY + "T16:00:00Z");
const BARE = { live: null, pulse: null, ledger: null, universe: null, alerts: null, strips: null, vol: null, spy: null, events: null, card: null, list: [] };
const UNI = (rows, day = DAY) => ({ sessionDate: day, t: rows.map((r) => r[0]), units: { chg: ["fraction", 10000], iv30p: ["vol", 1000], rd: ["sessions", 1] }, cols: { chg: rows.map((r) => r[1]), iv30p: rows.map((r) => r[2]), rd: rows.map((r) => (r[3] === undefined ? null : r[3])) } });
const DAILY = 0.01 * Math.sqrt(252);
const CROWD = (n, far = []) => [...Array.from({ length: n }, (_, i) => ["SYA" + String(i).padStart(3, "0"), i % 2 ? 50 : -50, Math.round(1000 * DAILY)]), ...far];

function judge(M) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
  {
    const m = M.model({ ...BARE, live: TIDE(DAY, FLAT) }, DONE), s = by(m, "tide");
    t(same(m.scenes.map((x) => x.id), ["tide"]), "the tide alone makes one scene and no other");
    t(s && s.figure.v === 78e6 + 39e6 && s.tone === "up", "the net is calls less puts at the last reading");
    t(s && s.say === "Calls less puts." && s.year === null, "with no year held it claims no rank");
    t(m.done === true && m.day === DAY && m.said === "Wednesday Mar 18", "the day is named and closed");
    t(M.figureText(s.figure) === "+$117.0M", "the net tide is printed in the digits Home prints it in");
    const mid = M.model({ ...BARE, live: TIDE(DAY, FLAT.slice(0, 30)) }, MID);
    t(mid.done === false && /so far\.$/.test(by(mid, "tide").say), "a running session says so far");
    t(M.model({ ...BARE, live: TIDE(DAY, FLAT.slice(0, 5)) }, MID).scenes.length === 0, "five readings are too few");
    t(M.model(BARE, DONE).scenes.length === 0 && M.model(BARE, DONE).why !== null, "nothing held is said, not drawn");
    const odd = [[OPEN - 30, 9e9, 0], ...FLAT, [OPEN + 420, 9e9, 0]];
    t(by(M.model({ ...BARE, live: TIDE(DAY, odd) }, DONE), "tide").figure.v === 117e6, "readings outside the session are left out");
    const hole = TIDE(DAY, FLAT); hole.tide.ncp[78] = null;
    t(by(M.model({ ...BARE, live: hole }, DONE), "tide").figure.v === 77e6 + 38.5e6, "a reading with a missing side is dropped, never read as zero");
  }
  {
    const early = sessionsBack(DAY, 2)[0], a = M.tideOf(TIDE(early, FLAT), PULSE(DAY, FLAT.slice(0, 20))), b = M.tideOf(TIDE(DAY, FLAT), PULSE(DAY, FLAT.slice(0, 20))), c = M.tideOf(TIDE(DAY, FLAT.slice(0, 12)), PULSE(DAY, FLAT));
    t(a.day === DAY && a.pts.length === 20, "the later session wins");
    t(b.pts.length === 79 && c.pts.length === 79, "of one session the fuller series wins");
  }
  {
    const nets = Array.from({ length: 100 }, (_, i) => (i < 30 ? 2e8 : i < 34 ? 117e6 : -1e8)), led = YEAR(nets), m = by(M.model({ ...BARE, live: TIDE(DAY, FLAT), ledger: led }, DONE), "tide");
    t(m.year && m.year.above === 30 && m.year.under === 66 && m.year.n === 100, "the year counts the days above and below, ties in neither");
    t(m.say === "Above 66% of the year\u2019s sessions." && m.less === false && near(m.share, 0.66), "and the sentence states the larger share");
    const own = { ...led, days: [...led.days, [5e9, DAY]] };
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), ledger: own }, DONE), "tide").year.above === 30, "today's own row is not one of the days it is compared with");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), ledger: YEAR(nets.slice(0, 59)) }, DONE), "tide").year === null, "fifty-nine days are not a year");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), ledger: YEAR(Array.from({ length: 300 }, () => 0)) }, DONE), "tide").year.n === 251, "the year is the last 251 sessions before today");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), ledger: { ...led, status: "pending" } }, DONE), "tide").year === null, "a pending ledger ranks nothing");
  }
  {
    const w = (tick, cp, prem, askPrem, bidPrem) => ({ t: tick, cp, prem, askPrem, bidPrem }), pad = Array.from({ length: 8 }, () => w("SYB000", "C", 1e5, 0, 0));
    const rows = [w("SPXW", "C", 1e6, 6e5, 4e5), w("SPX", "P", 1e6, 7e5, 2e5), w("SYB001", "P", 3e6, 0, 3e6), w("SYB002", "C", 5e5, 5e5, 5e5), ...pad];
    const s = by(M.model({ ...BARE, live: TIDE(DAY, FLAT), alerts: { session: DAY, rows, seen: 40 } }, DONE), "money"), spx = s && s.money.names.find((e) => e.t === "SPX");
    t(s && near(s.figure.v, 6.3e6) && s.money.n === 12, "the total is the sum of the held windows");
    t(spx && near(spx.prem, 2e6) && spx.wins.length === 2, "a weekly root is counted under its parent");
    t(spx && near(spx.up, 8e5) && near(spx.down, 1.1e6) && near(spx.flat, 1e5), "calls bought and puts sold are bullish, by the site's convention, the rest is not stated");
    t(s && s.money.names[0].t === "SYB001" && near(s.money.names[0].up, 3e6), "a put sold is bullish");
    const over = s && s.money.names.find((e) => e.t === "SYB002");
    t(over && near(over.up + over.down + over.flat, 5e5), "stated sides past the premium are scaled to it");
    t(s && s.say === "SYB001, SPX and SYB000 carried 92% of it.", "the three largest and their share, which one rule rounds");
    t(s && s.note === "The 12 largest of 40 flagged windows.", "and how many windows were seen");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), alerts: { session: sessionsBack(DAY, 2)[0], rows } }, DONE), "money") === null, "windows of another day tell nothing about this one");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), alerts: { session: DAY, rows: rows.slice(0, 9) } }, DONE), "money") === null, "nine windows are too few");
  }
  {
    const far = [["SYC001", 200, Math.round(1000 * DAILY), 0], ["SYC002", -340, Math.round(1000 * DAILY)], ["SYC003", 199, Math.round(1000 * DAILY)], ["SYC004", 400, 0], ["SYC005", null, 200]], uni = UNI(CROWD(97, far));
    const m = M.model({ ...BARE, live: TIDE(DAY, FLAT), universe: uni }, DONE), s = by(m, "moves");
    t(s && s.moves.rows.length === 100 && s.moves.basis === "nightly", "a name with no move or no volatility is on no list");
    t(s && s.figure.v === 1 && s.far === 1, "two implied days is a line that a name must reach: 1.99 does not");
    t(s && near(Math.abs(s.moves.rows.find((r) => r.t === "SYC002").z), 0.034 / (Math.round(1000 * DAILY) / 1000 / Math.sqrt(252)), 1e-9), "a move is divided by the day its own options priced");
    t(s && s.usual === 5 && s.say === "5 of 100 would be usual.", "4.55 of 100 is what a normal law leaves past two");
    const f2 = by(M.model({ ...BARE, live: TIDE(DAY, FLAT), universe: UNI(CROWD(97, [["SYC001", 210, Math.round(1000 * DAILY), 0], ["SYC002", -340, Math.round(1000 * DAILY), 3], ["SYC003", 0, 158, 0]])) }, DONE), "moves");
    t(f2 && f2.figure.v === 2 && f2.note === "1 of them had just reported.", "only names in their reaction session count as having just reported");
    const old = UNI(CROWD(100), sessionsBack(DAY, 2)[0]), strips = { session: DAY, fields: ["iv30p", "chg"], rows: Object.fromEntries(CROWD(40).map((r) => [r[0], [r[2] / 1000, r[1] / 1e4]])) };
    const lv = by(M.model({ ...BARE, live: TIDE(DAY, FLAT), universe: old, strips }, DONE), "moves");
    t(lv && lv.moves.basis === "live" && lv.moves.rows.length === 40, "until the nightly lands the live roster tells the day");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), universe: old }, DONE), "moves") === null, "yesterday's moves never stand in for today's");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), universe: UNI(CROWD(29)) }, DONE), "moves") === null, "twenty-nine names are too few");
  }
  {
    const v = Math.round(1000 * DAILY), uni = UNI(CROWD(60, [["SYD001", 210, v], ["SYD002", -600, v], ["SYD003", 250, v]])), w = (q, prem) => ({ t: q, cp: "C", prem, askPrem: prem, bidPrem: 0 });
    const rows = [w("SYD003", 4e6), w("SYD001", 9e6), ...Array.from({ length: 9 }, () => w("SYA001", 9e6))], base = { ...BARE, live: TIDE(DAY, FLAT), universe: uni, alerts: { session: DAY, rows } }, asks = M.model(base, DONE);
    t(asks.one === "SYD001" && by(asks, "one") === null, "the one is the far name with the most flagged premium, and waits for its card");
    const bars = sessionsBack(DAY, 80).map((d, i) => [d, 100, 101 + i, 99, 100 + i, 1000 + i]), card = { ticker: "SYD001", panels: { context: { candles: bars } } };
    const s = by(M.model({ ...base, card }, DONE), "one");
    t(s && s.say === "SYD001 moved 2.1 of its implied days, with $9.00M flagged." && s.figure.v === 0.021, "its sentence");
    t(s && s.year.length === 80 && s.prev === 178 && near(s.implied, v / 1000 / Math.sqrt(252), 1e-9), "its closes, the close before and its implied day");
    t(by(M.model({ ...base, card: { ...card, ticker: "SYD002" } }, DONE), "one") === null, "another name's card is never drawn as this one's");
    const late = by(M.model({ ...base, card: { ticker: "SYD001", panels: { context: { candles: bars.slice(0, -1) } } } }, DONE), "one");
    t(late && late.year.length === 80 && near(late.year[79].c, 178 * 1.021) && late.year[79].vol === null, "a card one session behind is carried to today by the day's move");
    t(M.model({ ...base, alerts: null }, DONE).one === "SYD002", "with no flagged premium it is the furthest");
    t(by(M.model({ ...base, card: { ticker: "SYD001", panels: { context: { candles: bars.slice(-40) } } } }, DONE), "one") === null, "forty closes are not a year");
  }
  {
    const w = world(), s = by(M.model({ ...BARE, live: TIDE(DAY, FLAT), vol: w.vol, spy: w.spy }, DONE), "fear");
    t(s && s.figure.v === 0.142 && s.say === "Rank 21 of 100 in its year." && s.curve.length === 9 && s.curve[4].d === 30, "SPY's curve, its 30-day level and its rank");
    t(s && s.past.length === 59 && s.past.every((p) => p.d < DAY), "the past sessions, today not among them");
    const held = by(M.model({ ...BARE, live: TIDE(DAY, FLAT), spy: w.spy }, DONE), "fear");
    t(held && held.curve.length === 8 && held.curve[0].d === w.spy.engine.expiries[0].dte && held.figure.v === 0.142, "with no live read the card of the same day tells it");
    t(by(M.model({ ...BARE, live: TIDE(DAY, FLAT), vol: { ...w.vol, session: "2026-03-17" } }, DONE), "fear") === null, "a curve of another day is not shown");
  }
  {
    const e = (expiry, sessions, atmIv, T) => ({ expiry, sessions, T, dte: sessions, smile: { atmIv } }), A = world().ahead;
    const spy = { ticker: "SPY", sessionDate: DAY, engine: { asOf: DAY, expiries: [e(A[0], 1, 0.16, 1 / 252), e(A[1], 2, 0.2, 2 / 252), e(A[2], 3, 0.15, 3 / 252), e(A[3], 4, 0.17, 4 / 252), e(A[6], 7, 0.21, 7 / 252)] } };
    const s = by(M.model({ ...BARE, live: TIDE(DAY, FLAT), spy, events: { rows: [{ t: "SYE001", d: A[1] }, { t: "SYE002", d: A[9] }, { t: "SYE003", d: DAY }], macro: { rows: [{ day: A[2], event: "CPI, Y/Y%" }, { day: A[2], event: "CPI, M/M%" }, { day: A[2], event: "Import prices" }] } } }, DONE), "next");
    t(s && s.steps.length === 5 && near(s.steps[0].sd, 0.16 / Math.sqrt(252)), "the first day is the first expiry's own variance");
    t(s && near(s.steps[1].sd, Math.sqrt((2 * 0.04 - 0.0256) / 252)), "the second is what the second expiry adds");
    t(s && s.steps[2].sd === null, "a day whose variance would be negative has no figure");
    t(s && s.steps[4].k === 3 && near(s.steps[4].sd, Math.sqrt((7 * 0.0441 - 4 * 0.0289) / 252 / 3)), "days that share an expiry share its variance evenly");
    t(s && s.steps[4].sd > s.steps[1].sd && s.top === s.steps[1] && s.say === `Options price it on ${M.daySaid(A[1])}.` && M.figureText(s.figure).startsWith("\u00b1"), "the largest is a single day, never a block");
    t(s && same(s.marks.map((m) => [m.d, m.macro, m.names]), [[A[2], ["CPI"], []], [A[1], [], ["SYE001"]]]), "releases once a day and reports inside the days drawn");
    const on = by(M.model({ ...BARE, live: TIDE(A[0], FLAT), spy }, Date.parse(A[0] + "T23:30:00Z")), "next");
    t(on && on.steps[0].to === A[1] && near(on.steps[0].sd, Math.sqrt((2 * 0.04 - 0.0256) / 252)), "a day that has passed is not ahead, and its variance is still taken off");
  }
  {
    const v = Math.round(1000 * DAILY), p = { ...BARE, live: TIDE(DAY, FLAT), universe: UNI(CROWD(60, [["SYF001", 150, v], ["SYF002", -90, v]])), list: ["SYF001", "SYF002", "SYZ999"] }, s = by(M.model(p, DONE), "mine");
    t(s && same(s.rows.map((r) => r.t), ["SYF001", "SYF002"]) && s.figure.v === 1 && s.private === true, "a member's own names, those the day holds");
    t(s && s.say === "SYF001 rose most, SYF002 fell most.", "and what they did");
    t(by(M.model({ ...p, list: [] }, DONE), "mine") === null, "with no list there is no such scene");
  }
  {
    const w = world(), first = M.model({ ...w }, w.now), m = M.model({ ...w, card: w.cardOf(first.one), list: w.names.slice(0, 5) }, w.now);
    t(same(m.scenes.map((s) => s.id), ["tide", "money", "moves", "one", "fear", "next", "mine"]), "a full day is seven scenes in one order");
    for (const s of m.scenes) {
      const text = s.say + " " + s.note + " " + s.kind;
      t(s.say.split(/\s+/).length <= 14 && s.note.split(/\s+/).length <= 14, s.id + ": a sentence has at most fourteen words");
      t(!/undefined|NaN|null|\bInfinity\b|\u2014/.test(text + M.figureText(s.figure)), s.id + ": no broken figure reaches a sentence");
      t(!/\b(tape|unusual|will|should|expected?|likely|forecast|alert|whale)\b/i.test(text), s.id + ": the house's words");
      t(/^\/flows\//.test(s.href) && s.place, s.id + ": the page behind it");
    }
  }
  return bad;
}

const real = judge(boot());
assert.deepEqual(real, [], "the story model");

const PLANTS = [
  ["puts added to calls", "net: c - p });", "net: c + p });"],
  ["the first reading taken for the last", "last = tide.pts[tide.pts.length - 1], year = yearOf(p.ledger, tide);", "last = tide.pts[0], year = yearOf(p.ledger, tide);"],
  ["a missing side read as zero", "if (m === null || c === null || p === null ||", "if (m === null ||"],
  ["readings outside the session kept", " || m < open || m > open + RULE.SESSION) continue;", ") continue;"],
  ["an older session preferred", "return a.day > b.day ||", "return a.day < b.day ||"],
  ["today ranked against itself", "&& r.d < tide.day)", "&& r.d <= tide.day)"],
  ["ties counted as above", "above: days.filter((r) => r.net > last)", "above: days.filter((r) => r.net >= last)"],
  ["the smaller share stated", "less = year && year.above >= year.under", "less = year && year.above < year.under"],
  ["no so far while it runs", '(ctx.done ? "." : ", so far.")', '(ctx.done ? "." : ".")'],
  ["a put bought called bullish", ': { up: x.bid, down: x.ask, flat: x.none };', ': { up: x.ask, down: x.bid, flat: x.none };'],
  ["weekly roots kept apart", "ALIAS[r.t] : r.t;", "r.t : r.t;"],
  ["windows of any day taken", "(alerts.session || alerts.sessionDate) !== day) return null;", "false) return null;"],
  ["the share of one name", "share = top.reduce((s, e) => s + e.prem, 0) / money.total;", "share = top[0].prem / money.total;"],
  ["a move over a calendar day", "const ROOT = Math.sqrt(RULE.YEAR);", "const ROOT = Math.sqrt(365);"],
  ["no volatility taken for one", "chg !== null && iv !== null && iv > 0)", "chg !== null)"],
  ["the line crossed at 1.9", "FAR: 2, TAIL", "FAR: 1.9, TAIL"],
  ["one tail of the law", "TAIL: 0.0455003", "TAIL: 0.0227501"],
  ["yesterday's universe told as today", "u && u.sessionDate === day && u.cols", "u && u.cols"],
  ["any reported name called fresh", "fresh: rd === 0", "fresh: rd !== null"],
  ["the furthest told as the most flagged", "both.length ? flagged.get(b.t) - flagged.get(a.t) :", "false ? 0 :"],
  ["another name's card drawn", "p.card.ticker === one.t ?", "true ?"],
  ["the close before taken from today", "prev = year[year.length - 2].c", "prev = year[year.length - 1].c"],
  ["a stale card left at yesterday", "out[out.length - 1].d < day && move)", "false && move)"],
  ["a curve of another day shown", "vol.session === day && vol.index", "vol.index"],
  ["total variance told as the day's", "Math.sqrt((w - w0) / k)", "Math.sqrt(w / k)"],
  ["a block told as one day", "k = n - s0, per", "k = 1, per"],
  ["a negative variance made positive", "per = w > w0 ? Math.sqrt((w - w0) / k) : null;", "per = Math.sqrt(Math.abs(w - w0) / k);"],
  ["a passed day drawn as ahead", "if (x.expiry > day) out.push", "if (x.expiry >= day) out.push"],
  ["the smallest day called the largest", "(b.sd > a.sd ? b : a)", "(b.sd < a.sd ? b : a)"],
  ["reports beyond the days drawn", "|| d <= day || d > last) return;", "|| d <= day) return;"],
  ["names the reader does not hold", "moves.rows.filter((r) => want.has(r.t))", "moves.rows.filter((r) => true)"],
];
let killed = 0;
const alive = [];
for (const [name, from, to] of PLANTS) { const found = judge(boot([from, to])); if (found.length) killed++; else alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
console.log(`\u2713 flows-minute: ${checks} assertions \u2014 the day in a minute writes its seven scenes from the stored rows alone, each absent when its row is, ${killed} planted wrong builds caught`);
