import { normCdf, normInv } from "../../shared/flows-quant-bs.js";
import { closeUtcMs, isSession, shiftDay } from "../../shared/flows-quant-time.js";
import { xoshiro128ss } from "../../shared/flows-rng.js";
import { AT, flatLaw, gaussPool, option, packOf, recordOf, shares, surface, tied } from "./book-world.mjs";
import { copyProblems } from "./book-copy.mjs";

const watch = () => {
  const bad = []; let n = 0;
  const say = (m) => bad.push(m.slice(0, 420));
  return { bad, get n() { return n; }, must(c, m) { n++; if (!c) say(m); }, same(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) say(`${m} (${JSON.stringify(a)} is not ${JSON.stringify(b)})`); }, near(a, b, tol, m) { n++; if (!(Math.abs(a - b) <= tol)) say(`${m} (${a} is not ${b} within ${tol})`); } };
};
const X = "2027-01-15", FAR = "2027-02-19", MON = Date.parse("2026-12-21T20:18:00Z");
const text = (sentences) => sentences.map((s) => s.map((p) => p.text).join(""));

export function words(M) {
  const L = watch(), { must, same } = L, asOf = "2026-12-21", rng = xoshiro128ss("words");
  const tables = [...Object.values(M.IDLE_WORDS), ...Object.values(M.MARK_WORDS), ...Object.values(M.HOLD_WORDS), ...Object.values(M.IDLE_SHORT), ...Object.values(M.NOTE_WORDS).flatMap((f) => f({ t: "SYB201", n: 45, day: "2026-12-15" }).split("; ")), ...Object.values(M.MEASURE_WORDS).flatMap((w) => [w.label, w.said, w.from, w.many || ""])];
  const WATCH = [{ kind: "today", short: true, pays: 4.2, day: asOf }, { kind: "today", short: false, pays: 0, day: asOf }, { kind: "ex", short: true, pays: 3, day: "2027-01-05", by: "2027-01-04", sure: true }, { kind: "ex", short: true, pays: 3, day: "2027-01-05", to: "2027-01-09", by: null, sure: false }, { kind: "deep", short: true, pays: 40, day: null }];
  for (const w of WATCH) tables.push(M.WATCH_WORDS[w.kind].short(w, asOf), ...M.WATCH_WORDS[w.kind].long(w, asOf).split(/(?<=\.) /));
  same(WATCH.map((w) => M.WATCH_WORDS[w.kind].short(w, asOf)), ["expires today, in the money", "expires today", "may be assigned Jan 4", "ex-date about Jan 5", "may be assigned any day"], "The watch says what may happen and when");
  same([M.watchFirst([WATCH[4], WATCH[2], WATCH[0]]).kind, M.watchFirst([WATCH[4], WATCH[2]]).kind, M.watchFirst([])], ["today", "ex", null], "Today comes before an ex-date, and an ex-date before any day");
  same(M.recordSaid({ days: 115, out: 6 }), "6 of the last 115 days fell outside the 1-in-20 line. 2 to 11 is usual.", "The record counts its days, and says what a true line would show");
  same([60, 115, 124, 250].map((n) => M.usualOut(n)), [[0, 7], [2, 11], [2, 11], [6, 20]], "Nineteen times in twenty a true line is passed this often: exact binomial ends");
  const span = (on, prior, whole = true) => ({ on, prior, whole });
  same([M.sayChange(span("2026-12-21", "2026-12-18"), "2026-12-21"), M.sayChange(span("2026-12-18", "2026-12-17"), "2026-12-21"), M.sayChange(span("2026-12-22", "2026-12-18", false), "2026-12-22"), M.sayChange(span("2026-12-11", "2026-12-10"), "2026-12-21")], ["today", "Friday", "since Dec 18", "Dec 11"], "A change is named by the day it covers, and by its start when it covers more");
  same([-118751, 10819, -1198016, 864, -99960, 0].map((v) => M.drawn(v, true)), ["\u2212$119,000", "+$10,800", "\u2212$1.20M", "+$864", "\u2212$100,000", "$0"], "A figure read off drawn paths keeps three figures");
  const on = (kind, t, day, more = {}) => ({ kind, t, day, j: 1, ...more }), dates = M.datesAhead({ days: ["2026-12-21", "2027-01-22"], rows: [{ t: "SYB201", legs: [{ y: "C", x: "2027-01-15" }, { y: "P", x: "2027-02-19" }] }, { t: "SYC302", legs: [{ y: "P", x: "2027-02-19" }, { y: "S", x: null }] }], events: [on("ex", "SYB201", "2027-01-06", { sure: true }), on("report", "SYB201", "2027-01-14", { said: "2027-01-13", sure: true }), on("report", "SYC302", "2027-01-14", { said: "2027-01-14", sure: true }), on("report", "SYD403", "2027-01-14", { said: "2027-01-14", sure: false }), on("expiry", "SYB201", "2027-01-15"), on("expiry", "SYD403", "2027-01-15")] });
  same(dates.map((e) => [e.day, e.kind, e.names.join(), M.isGuess(e)]), [["2027-01-06", "ex", "SYB201", false], ["2027-01-13", "report", "SYB201", false], ["2027-01-14", "report", "SYC302", false], ["2027-01-14", "report", "SYD403", true], ["2027-01-15", "expiry", "SYB201,SYD403", false], ["2027-02-19", "expiry", "SYB201,SYC302", false]], "Two reports the same session moves on stand each under its own day, and a guess apart from a stated one");
  same([0.5, -0.004, -0.2, -0.0001, 0].map(M.tailSaid), ["50%", "<1% offsets", "20% offsets", "0%", "0%"], "A part that takes from the tail is called an offset, and never a share below zero");
  same([M.drawnPair(-87873, -85746), M.drawnPair(-87873, -87741), M.drawnPair(-87873, -87873), M.drawnPair(10815, 10121)], [["\u2212$87,900", "\u2212$85,700"], ["\u2212$87,870", "\u2212$87,740"], ["\u2212$87,900", "\u2212$87,900"], ["+$10,820", "+$10,120"]], "Two of them side by side keep what sets them apart, on the same paths");
  same([M.otherSaid("options", 111507), M.otherSaid("history", 4310)], ["Option prices: \u2212$112,000", "Own history: \u2212$4,310"], "The other reading is named with its own twentieth");
  tables.push(M.otherSaid("options", 111507), ...M.recordSaid({ days: 124, out: 11 }).split(/(?<=\.) /));
  const ends = (least, most) => { const e = M.endsSaid({ least, most }); return [e.lose, e.make, e.risk, e.gain, e.kept, e.lost]; };
  same([ends(-1240, 600), ends(null, 500), ends(-29150, null), ends(null, null)], [["At most \u2212$1,240", "At most +$600", true, true, null, null], ["No limit", "At most +$500", true, true, null, null], ["At most \u2212$29,150", "No limit", true, true, null, null], ["No limit", "No limit", true, true, null, null]], "The most a line can lose and make at expiry, or that nothing limits it");
  same([ends(50, 450), ends(-700, -200), ends(0, 0), M.endsSaid(null)], [["Nothing", "At most +$450", false, true, "at least $50", null], ["At most \u2212$700", "Nothing", true, false, null, "at least $200"], ["Nothing", "Nothing", false, false, null, null], null], "A line that can only gain loses nothing, one that can only lose makes nothing, and what is not known is not said");
  const last = M.RANGE_ENDS.split(/(?<=\.) /); same(last.length, 2, "The range ends on what it cannot know"); tables.push(...last);
  same([M.recordSaid(), M.recordSaid(null)], ["Checking the 1-in-20 line on past days.", "Too few past days to check the 1-in-20 line."], "And says so while it is worked out, or when it cannot be");
  tables.push(M.recordSaid(), M.recordSaid(null));
  same([M.lawSaid("options", 1), M.lawSaid("options", 3), M.lawSaid("history", 3)], ["Market-implied", "Market-implied for each name, past correlation", "Model-implied"], "With several names option prices speak for each, not for how they move together");
  same([M.usdTo(3873.4, M.unitOf(3873.4)), M.usdTo(-48211, M.unitOf(48211), true), M.usdTo(3873.4, 1), M.usdTo(4.2, M.unitOf(4.2)), M.usdTo(-1200, 10000, true), M.usdTo(1200, 10000, true), M.usdTo(0, 10000, true)], ["$3,900", "\u2212$48,000", "$3,873", "$4", "\u2212<$10,000", "+<$10,000", "$0"], "A model value keeps two figures, and one too small to say is said to be under them");
  same([M.sayNext({ kind: "report", day: "2027-01-27", sure: false }, asOf), M.sayNext({ kind: "report", day: "2027-01-14", sure: true }, asOf), M.sayNext({ kind: "expiry", day: "2027-01-15", sure: true }, asOf)], ["Jan 27 report, est.", "Jan 14 report", "Jan 15 expiry"], "A date nobody confirmed says so");
  for (const code of ["nodate", "past", "weekday", "closed", "listed", "same"]) tables.push(M.sayDate({ code, date: "2027-01-14" }, asOf));
  tables.push(M.sayTook([X], asOf), M.sayTook([X, FAR], asOf), M.sayCost(null), M.sayCost(5200), M.sayCost(-900), M.sayCost(0));
  for (const s of tables) must(copyProblems(s).length === 0, `${s} breaks the copy rules: ${copyProblems(s).join(", ")}`);

  const group = (v) => String(v).replace(/\B(?=(\d{3})+$)/g, ",");
  for (let i = 0; i < 400; i++) {
    const v = Math.round((rng.uniform() - 0.5) * 10 ** (1 + 6 * rng.uniform())), sign = v < 0 ? "\u2212" : "";
    same(M.usd(v), `${sign}$${group(Math.abs(v))}`, `Dollars of ${v}`);
    same(M.usd(v, true), `${v > 0 ? "+" : sign}$${group(Math.abs(v))}`, `Signed dollars of ${v}`);
    const two = Math.abs(v) < 10 ? Math.abs(v) : Number(Math.abs(v).toPrecision(2));
    if (two < 1e6) same(M.about(Math.abs(v)), `$${group(two)}`, `About ${v}, in two figures`);
  }
  same([[-96240, -100401], [-99412, -150100], [-972000, -1512000], [-6512, -7190], [812, 344], [-70, 70], [-7000, -7000]].map(([a, b]) => M.rangeSaid(a, b)), ["\u2212$96,000 to \u2212$101,000", "\u2212$99,000 to \u2212$151,000", "\u2212$970,000 to \u2212$1.6M", "\u2212$6,500 to \u2212$7,200", "+$820 to +$340", "\u2212$70 to +$70", null], "A range is rounded outward, on the step its smaller end can carry");
  const readUsd = (t) => { const m = /^([+\u2212]?)\$([\d,.]+)([MB]?)$/.exec(t); return m ? (m[1] === "\u2212" ? -1 : 1) * Number(m[2].replace(/,/g, "")) * ({ M: 1e6, B: 1e9 }[m[3]] || 1) : NaN; };
  for (let i = 0; i < 1500; i++) {
    const a = (rng.uniform() - 0.5) * 10 ** (1.5 + 6 * rng.uniform()), b = a * (0.4 + 1.2 * rng.uniform()), own = a + (b - a) * rng.uniform(), text = M.rangeSaid(a, b), [p, q] = text ? text.split(" to ").map(readUsd) : [NaN, NaN], least = Math.min(Math.abs(a), Math.abs(b)), step = Math.max(10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, least))) - 1), Math.max(Math.abs(a), Math.abs(b)) >= 9e5 ? 1e5 : 1);
    must(Math.min(p, q) <= Math.min(a, b) + 1e-6 && Math.max(p, q) >= Math.max(a, b) - 1e-6 && Math.min(p, q) <= Math.round(own) && Math.round(own) <= Math.max(p, q), `${text} holds everything from ${a} to ${b}, and ${own} as it is printed`);
    must(Math.abs(q - p) <= Math.abs(b - a) + 2 * step + 1e-6 && (p < q) === (a < b), `${text} is no wider than its rounding`);
  }
  for (let i = 0; i < 600; i++) {
    const n = 5, raw = Array.from({ length: n }, () => rng.uniform() - 0.25), sum = raw.reduce((s, v) => s + v, 0);
    if (Math.abs(sum) < 0.3) continue;
    const parts = raw.map((v) => v / sum), out = M.wholePercents(parts);
    must(out.reduce((s, v) => s + v, 0) === 100 && out.every((v, k) => Number.isInteger(v) && Math.abs(v - parts[k] * 100) < 1), `Shares ${parts.map((v) => v.toFixed(4))} print ${out}`);
  }
  same(M.wholePercents([0.6664, 0.3332, 0.0004]), [67, 33, 0], "The largest remainder takes the odd percent");
  same(M.wholePercents([0.67, -0.04, 0.42, -0.05, 0]).join(), "67,-4,42,-5,0", "An offset stays an offset");
  same(M.wholePercents([0, 0]).join(), "0,0", "Nothing to share stays nothing");

  const say = (o) => M.answerOf({ measure: "history", day: "2027-01-22", asOf, ...o });
  same(text(say({ loss: 6381, often: 0.05, parts: [{ t: "SYB201", what: "340/330 put spread", many: false, share: 0.27 }, { t: "SYC302", what: "170 straddle", many: false, share: 0.73 }] })), ["Model-implied: down more than $6,400 on Jan 22, one time in twenty.", "SYC302 170 straddle carries 73% of it."], "The answer names the loss, the day and the largest carrier");
  same(text(say({ measure: "options", loss: 6381, parts: [{ t: "SYB201", what: "145 calls", many: true, share: 0.6 }, { t: "SYC302", what: "shares", many: true, share: 0.4 }] })), ["Market-implied: down more than $6,400 on Jan 22, one time in twenty.", "SYB201 145 calls carry 60% of it."], "Option prices are said to be the market's, and calls carry");
  same(text(say({ loss: 6045, often: 0.587, parts: [{ t: "SYB201", what: "145 calls", many: true, share: 1 }] })), ["Model-implied: down $6,000 on Jan 22, 59% of the time."], "A loss that stops is said with how often it is reached");
  same(text(say({ loss: -1234, parts: [] })), ["Model-implied: up at least $1,200 on Jan 22, nineteen times in twenty."], "A book that gains even then says so");
  same(text(say({ loss: 1000, parts: [{ t: "SYB201", what: "145 calls", many: true, share: 1.4 }, { t: "SYC302", what: "140 puts", many: true, share: -0.4 }] })), ["Model-implied: down more than $1,000 on Jan 22, one time in twenty.", "SYB201 145 calls carry more than all of it; SYC302 140 puts offset."], "What offsets is named");
  const level = (shares) => text(say({ loss: 6381, parts: shares.map((share, i) => ({ t: "SYB20" + i, what: "145 calls", many: true, share })) }))[1];
  same([level([0.231, 0.129, 0.243, 0.183, 0.214]), level([0.2, 0.2, 0.2, 0.2, 0.2]), level([0.4, 0.3, 0.3]), level([0.34, 0.33, 0.33]), level([0.52, 0.48, 0])], ["No position carries more than 25% of it.", "No position carries more than 20% of it.", "SYB200 145 calls carry 40% of it.", "No position carries more than 34% of it.", "SYB200 145 calls carry 52% of it."], "Nobody is named for a load that is level");
  must(copyProblems(level([0.231, 0.129, 0.243, 0.183, 0.214])).length === 0, "And that sentence keeps the copy rules");
  same([say({ measure: "options", loss: 6381, parts: [] })[0][0], say({ loss: 6381, parts: [] })[0][0]], [{ text: "Market-implied", tone: "ice" }, { text: "Model-implied" }], "What option prices say is in the colour of option prices");
  same(say({ loss: 6381, parts: [] })[0].find((p) => p.tone), { text: "$6,400", tone: "down" }, "The loss carries its own colour");
  same([900, 0, -900].map((loss) => say({ loss, parts: [] })[0].map((p) => [p.text, p.tone])[2]), [["$900", "down"], ["$0", undefined], ["$900", "up"]], "A loss is red, a gain green and nothing neither");
  same(text(M.answerOf({ measure: "history", day: "2026-12-24", asOf, loss: 900, parts: [] })), ["Model-implied: down more than $900 on Thursday, one time in twenty."], "A day this week goes by its name");
  const shapes = [["single", 1], ["single", 4], ["shares", 100], ["vertical", 2], ["butterfly", 1], ["condor", 1], ["iron condor", 3], ["calendar", 1], ["diagonal", 1], ["ratio", 1], ["straddle", 1], ["risk reversal", 1], ["custom", 1]];
  const o = (q, y, k, x = X) => ({ q, y, k, x }), LEGS = { single: [o(1, "C", 1200)], shares: [{ q: 1, y: "S", k: null, x: null }], vertical: [o(1, "P", 1200), o(-1, "P", 1190)], butterfly: [o(1, "C", 1150), o(-2, "C", 1160), o(1, "C", 1170)], condor: [o(1, "C", 1150), o(-1, "C", 1160), o(-1, "C", 1170), o(1, "C", 1180)], "iron condor": [o(1, "P", 1150), o(-1, "P", 1160), o(-1, "C", 1170), o(1, "C", 1180)], calendar: [o(-1, "C", 1150), o(1, "C", 1150, FAR)], diagonal: [o(-1, "C", 1160), o(1, "C", 1150, FAR)], ratio: [o(1, "C", 1150), o(-2, "C", 1160)], straddle: [o(1, "C", 1150), o(1, "P", 1150)], "risk reversal": [o(-1, "P", 1100), o(1, "C", 1200)], custom: [o(1, "C", 1), o(2, "P", 2), o(1, "C", 3)] };
  for (const [f, n] of shapes) for (const side of [1, -1]) for (const share of [0.3, 0.9, 1.7]) {
    const pos = { t: "SYB201", f, n: n * side, e: null, legs: LEGS[f] }, w = M.sayWhat(pos), other = { t: "SYC302", what: "shares", many: true, share: 1 - share };
    for (const s of [...text(say({ loss: 123456, often: 0.2, parts: [{ t: "SYB201", what: w.text, many: w.many, share }, other] })), ...text(say({ loss: 1234567, parts: [{ t: "SYB201", what: w.text, many: w.many, share }, other] })), M.sayPosition(pos, asOf) + "."]) must(copyProblems(s).length === 0, `${s} breaks the copy rules: ${copyProblems(s).join(", ")}`);
  }
  for (const [f, n] of shapes) {
    const w = M.sayWhat({ t: "SYB201", f, n, e: null, legs: LEGS[f] }), all = M.answersOf({ measure: "history", day: "2027-01-22", asOf, loss: 6381, parts: [{ t: "SYB201", what: w.text, brief: w.brief, many: w.many, share: 0.7 }, { t: "SYC302", what: "shares", many: true, share: 0.3 }] }).map(text), last = all[1][1];
    same([all.length, all[0][0] === all[1][0], all[2].length, all[2][0] === all[0][0]], [3, true, 1, true], `Three wordings of one answer, longest first (${f})`);
    must(last.length <= all[0][1].length && last.endsWith("70% of it.") && !/\d\/\d/.test(last) && copyProblems(last).length === 0, `The shorter wording drops the strikes and keeps the share (${last})`);
    must(["shares", "single", "custom"].includes(f) ? last === all[0][1] : last.includes(f === "vertical" ? "spread" : f), `And still says what it is (${last})`);
  }
  same([M.sayPosition({ t: "SYB201", f: "calendar", n: -2, e: 1, legs: LEGS.calendar }, asOf), M.sayWhen({ legs: LEGS.calendar }, asOf)], ["Short 2 SYB201 Jan 15/Feb 19 1150 call calendar", "Jan 15/Feb 19"], "Both expiries are said, the near one first");
  const c = M.chanceSaid({ measure: "history", below: 0.1604, above: 0.8396, range: [0.112, 0.2149], some: 0.271, amount: -3000, day: "2027-01-05", asOf });
  same([c.chance, c.range, c.words, c.some, c.said, c.down], ["16%", "11 to 21%", "below \u2212$3,000 on Jan 5", "27% at some close until then", "Model-implied", true], "A chance is read on its day, with the range of its history and how often any day before met it");
  const d = M.chanceSaid({ measure: "options", below: 0.9921, above: 0.0079, range: [0.984, 0.997], amount: 20000, day: "2027-01-05", asOf });
  same([d.chance, d.range, d.words, d.some, d.down], ["0.8%", "0.3 to 1.6%", "above +$20,000 on Jan 5", null, false], "A small chance keeps a decimal, and its range turns with its side");
  same(text(M.triedOf({ loss: 9240, was: 8100, day: "2027-01-22", asOf })), ["With it: down more than $9,200 on Jan 22, one time in twenty.", "Without it: $8,100."], "A line tried is said beside the book without it");
  same(text(M.triedOf({ loss: -310, was: 8100, day: "2027-01-22", asOf }))[0], "With it: up at least $310 on Jan 22, nineteen times in twenty.", "And when it can only gain");
  return L;
}

const pctl = (s, p) => { const u = Math.min(s.length - 1, Math.max(0, p * s.length - 0.5)), i = Math.floor(u); return i + 1 < s.length ? s[i] + (u - i) * (s[i + 1] - s[i]) : s[s.length - 1]; };
const walk = (n, nodes, sd, seed, turn = (v) => v) => {
  const rng = xoshiro128ss(seed), sums = nodes.map(() => new Float64Array(n));
  for (let p = 0; p < n; p++) { let x = 0, last = 0; nodes.forEach((j, k) => { x += Math.sqrt(j + 1 - last) * normInv(Math.min(1 - 1e-12, Math.max(1e-12, rng.uniform()))); last = j + 1; sums[k][p] = turn(x * sd); }); }
  return { done: n, size: n, nodes: nodes.map((j) => ({ j, day: "d" + j, at: j + 1 })), sorted: sums.map((s) => Float32Array.from(s).sort()) };
};

export function picture(M) {
  const L = watch(), { must, same, near } = L, F = walk(20000, [0, 4, 9, 20], 1000, "walk"), frames = M.framesOf(F, 21), B = M.PICTURE.BANDS;
  same(frames.map((f) => f.at), [0, 1, 5, 10, 21], "A node stands on its own session, and the picture starts at nothing");
  same(M.framesOf(F, 10).map((f) => f.at), [0, 1, 5, 10], "Nothing past the horizon is drawn");
  const noon = { ...F, nodes: F.nodes.map((q) => ({ ...q, at: q.j + 0.5 })) };
  same(M.framesOf(noon, 20.5).map((f) => f.at), [0, 0.5, 4.5, 9.5, 20.5], "With half a session left the picture is half a session shorter");
  same([M.pastCount(21, 21), M.pastCount(5, 21), M.pastCount(21.4, 3), M.pastCount(0.4, 21)], [7, 2, 3, 2], "The past takes a third of the days ahead");
  for (const [k, p] of [[1, 0.05], [2, 0.5], [3, 0.25], [4, 0.95]]) near(M.quantileAt(frames, frames[k].at, p), pctl(F.sorted[k - 1], p), 25, `The ${p} line on session ${frames[k].at}`);
  near(M.quantileAt(frames, 7, 0.05), -1.644854 * 1000 * Math.sqrt(7), 60, "Between two nodes the spread grows with the root of time");
  for (const [k, y] of [[1, -1000], [2, 0], [4, 5000], [4, -7000]]) { const c = M.chanceAt(F, frames, frames[k].at, y), s = F.sorted[k - 1], naive = s.filter((v) => v < y).length / s.length; near(c.below, naive, 1e-12, `The chance below ${y}`); near(c.above, 1 - naive, 1e-12, `The chance above ${y}`); }
  near(M.chanceAt(F, frames, 7, -3000).below, normCdf(-3 / Math.sqrt(7)), 0.012, "A chance between two nodes");
  for (let k = 1; k <= 4; k++) {
    const s = F.sorted[k - 1], t = M.tailAt(F, frames, frames[k].at), low = Array.from(s).slice(0, 1000), whole = M.tailOf(Float64Array.from(s), []);
    near(t.es, -low.reduce((a, v) => a + v, 0) / 1000, 1e-6, "The worst twentieth is the mean of the worst thousand of twenty thousand");
    near(t.es, whole.es, 1e-3, "And the one the split uses"); near(t.var, whole.var, 1e-3, "And the same line");
  }
  near(M.tailAt(F, frames, 7).es, 2062.7 * Math.sqrt(7), 120, "The worst twentieth between two nodes");

  const table = (s, n = 200) => Float32Array.from({ length: n }, (_, i) => pctl(s, (i + 0.5) / n)), draws = Array.from({ length: 40 }, (_, k) => F.sorted.map((x) => table(x.map((v) => v * (0.8 + 0.01 * k))))), range = { tables: draws };
  const r = M.rangeAt(F, frames, range, 21, -6000), naive = Array.from({ length: 40 }, (_, k) => normCdf(-6 / Math.sqrt(21) / (0.8 + 0.01 * k))).sort((a, b) => a - b), at6 = M.chanceAt(F, frames, 21, -6000).below, halfway = (naive[19] + naive[20]) / 2;
  near(r[0], at6 + naive[2] - halfway, 0.012, "The low end of a range is one draw in twenty, from their middle"); near(r[1], at6 + naive[37] - halfway, 0.012, "And the high end one in twenty");
  same([M.rangeAt(F, frames, null, 21, 0), M.rangeAt(F, frames, range, 7, 0)], [null, null], "Without the draws, or between nodes, no range is said");
  const T0 = M.tailAt(F, frames, 21), TR = M.tailRange(frames, range, 21, T0);
  must(TR[0] < T0.es && TR[1] > T0.es * 1.1 && near(TR[1] / T0.es, 1.175, 0.02, "The tail's range is read from the same draws") === undefined, `And holds the figure (${TR})`);
  for (const [some, name] of [[draws.slice(25), "above"], [draws.slice(0, 15), "below"]]) {
    const one = M.tailRange(frames, { tables: some }, 21, T0), [p, q] = M.rangeAt(F, frames, { tables: some }, 21, -6000);
    near((one[0] + one[1]) / 2 / T0.es, 1, 0.01, `Draws that all lie ${name} the figure say how far it may be off, not on which side`); must(one[1] - one[0] > 0.1 * T0.es && p < at6 && q > at6, `And its range keeps its width (${one})`);
  }
  const reach = [{ low: table(F.sorted[0]), high: table(F.sorted[0]) }, null, null, { low: table(F.sorted[3].map((v) => v - 2000)), high: table(F.sorted[3].map((v) => v + 2000)) }];
  near(M.someClose(frames, reach, 21, -6000, true), normCdf(-4 / Math.sqrt(21)), 0.012, "Some close below reads the lowest close"); near(M.someClose(frames, reach, 21, 6000, false), 1 - normCdf(4 / Math.sqrt(21)), 0.012, "Some close above the highest");

  const capped = walk(20000, [0, 20], 1000, "cap", (v) => Math.max(-900, v)), cf = M.framesOf(capped, 21), q = cf[2].q, e = cf[2].s;
  let up = true, anchors = 0, rough = 0, rough0 = 0, atom = 0;
  const step = (a, i) => Math.log(a[i + 2] - a[i + 1]) - Math.log(a[i + 1] - a[i]);
  const first = q.findIndex((v, i) => i > 0 && v > q[0]) - 1;
  for (let i = 1; i <= B; i++) if (e[i] < e[i - 1] - 1e-9) up = false;
  for (let i = 0; i <= first; i++) if (e[i] !== q[i]) atom++;
  for (let i = first + 16; i < B - 24; i += 16) if (Math.abs(e[i] - q[i]) > 1e-6) anchors++;
  for (let i = first + 20; i < B - 20; i++) { rough += Math.abs(step(e, i)); rough0 += Math.abs(step(q, i)); }
  must(up && anchors === 0 && atom === 0, `Evened bands stay in order, keep the floor and every sixteenth line (${up}, ${anchors}, ${atom})`);
  must(rough < 0.45 * rough0, `And lose most of the sampling noise (${(rough / rough0).toFixed(2)})`);

  const rows = 300, lo = -9000, hi = 9000, mass = (fr, at) => M.columnMass(fr, at, lo, hi, rows, 0.035);
  near(mass(frames, 21).reduce((s, v) => s + v, 0), (B - 2) / B * (1 - 2 * (1 - normCdf(9 / Math.sqrt(21)))), 0.02, "The light of a day adds to the chance of the window");
  const col = mass(frames, 21), sd = 1000 * Math.sqrt(21);
  for (const y of [-6000, -3000, 0, 2000, 5000]) { const k = Math.floor((hi - y) / (hi - lo) * rows), got = (col[k - 1] + col[k] + col[k + 1]) / 3, want = Math.exp(-((y / sd) ** 2) / 2) / (sd * Math.sqrt(2 * Math.PI)) * (hi - lo) / rows; near(got / want, 1, 0.13, `The light at ${y} is the density there`); }
  const cap = mass(cf, 21), edge = (hi + 900) / (hi - lo) * rows, under = cap.slice(Math.ceil(edge)).reduce((s, v) => s + v, 0), at = cap.slice(Math.ceil(edge) - 12, Math.ceil(edge)).reduce((s, v) => s + v, 0);
  must(under < 1e-12, `No light below what the book can lose (${under})`);
  near(at, normCdf((-900 + 12 * (hi - lo) / rows) / sd), 0.03, "And all of the capped paths sit on the floor");
  const paint = (fr, f) => { const cols = 60, out = M.lightOf(fr, { lo, hi, last: 21, cols, rows, done: f.done }); return { out, cols, at: (c, k) => out[k * cols + c] }; };
  const P = paint(frames, F), per = M.exposureOf(frames, 21, rows, hi - lo);
  must(P.out.every((v) => v >= 0 && v < 1), "Light stays between nothing and white");
  near(-Math.log(1 - P.at(59, 150)) / per / col[150], 1, 0.03, "Light is one curve of density for the whole picture");
  must(P.at(4, 150) > P.at(30, 150) && P.at(30, 150) > P.at(59, 150) && P.at(59, 150) > P.at(59, 40), "Near days are brighter than far ones, likely amounts than unlikely ones");
  near(P.at(59, 150), 1 - Math.exp(-M.PICTURE.KEY / 0.95), 0.05, "The middle of the last day is lit to the stated key");
  const floor = { ...walk(20000, [0, 2, 5, 9, 14, 20], 1000, "floor", (v) => (v > 0 ? v : 900 * (Math.exp(v / 900) - 1))) };
  floor.sorted[5] = walk(20000, [20], 1000, "floor", (v) => Math.max(-900, v)).sorted[0];
  const ff = M.framesOf(floor, 21), lit = paint(ff, floor);
  must(lit.at(30, 160) < 0.97 && lit.at(45, 160) < 0.97 && lit.at(59, 100) > 0.2, `Days before a floor are not burnt out, and what is left to win is still lit (${[lit.at(30, 160), lit.at(45, 160), lit.at(59, 100)].map((v) => v.toFixed(3))})`);
  const near400 = (w) => Float64Array.from({ length: 20000 }, (_, i) => { const u = (i + 0.5) / 20000; return u < 0.12 ? -6000 * (1 - u / 0.12) : u < 0.7 ? 400 + 4 * (u - 0.41) : 402 + w * (u - 0.7) / 0.3; });
  const worth = M.framesOf({ nodes: [1, 6, 11, 16, 21].map((at) => ({ at })), sorted: [6000, 5575, 5150, 4725, 4300].map(near400) }, 21), glow = paint(worth, { done: 20000 }), held = Array.from({ length: 60 }, (_, c) => { let s = 0; for (let k = 0; k < rows; k++) s += glow.at(c, k); return s; });
  const leap = Math.max(...held.slice(10, -1).map((v, i) => Math.abs(held[11 + i] / v - 1)));
  must(leap < 0.01, `The light of a book that comes to one amount has no hole in it (${leap.toFixed(4)})`);
  const S = M.sliceOf(frames, 21, { lo, hi, bins: 200, done: 20000 }), peak = S.indexOf(1);
  must(Math.max(...S) === 1 && Math.abs(peak - 100) < 14 && S[30] < S[70] && S[170] < S[130], `A slice runs from loss to gain and peaks where the day does (${peak})`);

  const T = M.sliceOf(cf, 21, { lo, hi, bins: 200, done: 20000 });
  must(T.slice(0, 88).every((v) => v === 0) && T.slice(89, 93).includes(1) && T[140] > 0.01, "A capped slice has nothing on the losing side of its floor");

  const wide = walk(20000, [0, 4, 9, 20], 2000, "walk"), [one, two] = M.slicesOf([{ frames, done: 20000 }, { frames: M.framesOf(wide, 21), done: 20000 }], 21, { lo: -30000, hi: 30000, bins: 300 }), area = (v) => v.reduce((s, x) => s + x, 0);
  near(area(one) / area(two), 1, 0.01, "Two slices on one picture hold the same area"); near(Math.max(...two), 0.5, 0.03, "So one twice as wide stands half as high"); same(Math.max(...one), 1, "And the higher one fills the box");
  const [a, b] = M.rangeOf(frames, [-12000, 300], [11000, 90000, null]);
  must(a < -12000 && b > 11000 && b < 20000, `The window holds the past and a near cost line, not a far one (${a}, ${b})`);
  for (const [l, h, n] of [[-9000, 13000, 5], [-0.4, 3.1, 4], [-2.6e6, 9e5, 6]]) { const t = M.ticksOf(l, h, n); must(t.at.includes(0) && t.at.length <= n + 1 && t.at.length >= 2 && t.at.every((v, i) => v >= l && v <= h && (i === 0 || Math.abs(v - t.at[i - 1] - t.step) < 1e-9 * t.step)), `Ticks of ${l} to ${h}: ${t.at}`); }
  const rng = xoshiro128ss("labels");
  for (let i = 0; i < 200; i++) {
    const list = Array.from({ length: 2 + Math.floor(rng.uniform() * 5) }, (_, k) => ({ y: 10 + rng.uniform() * 200, k })), out = M.spreadLabels(list, 15, 10, 220);
    must(out.length === list.length && out.every((x, j) => x.at >= 10 - 1e-9 && x.at <= 220 + 1e-9 && (j === 0 || (x.at - out[j - 1].at >= 15 - 1e-6 && x.y >= out[j - 1].y))), "Labels keep their order, their gap and the box");
    if (list.every((x, j) => list.every((z, m) => m === j || Math.abs(x.y - z.y) >= 15))) must(out.every((x) => Math.abs(x.at - x.y) < 1e-9), "A label with room stays on its line");
  }
  for (let i = 0; i < 200; i++) {
    const list = Array.from({ length: 8 }, () => ({ x: 100 + rng.uniform() * 700, width: 30 + rng.uniform() * 90 })), out = M.placeWords(list, { from: 100, to: 860, lanes: 3 }), box = (w) => (w.anchor === "start" ? [w.at, w.at + w.width] : [w.at - w.width, w.at]);
    must(out.length === 8 && out.every((w, j) => w.lane === null || out.every((z, m) => m === j || z.lane !== w.lane || box(w)[1] <= box(z)[0] || box(z)[1] <= box(w)[0])), "Words in one lane never touch");
    must(out[0].lane === 0 && out.every((w) => w.lane === null || (box(w)[0] >= 100 && box(w)[1] <= 860)), "Words stay inside the picture");
  }
  return L;
}

export function records() {
  const m = gaussPool(260, "face"), rec = (t, px, b, i, more = {}) => recordOf({ t, px, r: tied(m, 0.4 + i / 10, "f" + i).map((z) => 0.02 * z), b, r2: 0.4, g: flatLaw(0.02), v: [-0.6, 1.2, 0.9, 0.4], ex: surface(px, 0.4), xt: [[FAR, 0.42]], ...more });
  const spy = recordOf({ t: "SPY", px: 700, sec: null, r: m.map((z) => 0.009 * z), b: 1, r2: 1, g: flatLaw(0.009), ex: surface(700, 0.15) });
  const report = { d: "2027-01-06", w: "postmarket", s: "stated", r: "2027-01-07", ok: true, j: 0.06, m: [0.05, -0.07, 0.04, 0.06], p: [] };
  return [spy, rec("SYB201", 140, 1.8, 1), { ...rec("SYC302", 60, 1.1, 2, { ev: report }), dv: { d: "2026-12-30", k: "declared" } }, { ...rec("SYD403", 240, 0.8, 3), dv: { d: "2027-01-04", to: "2027-01-12", k: "expected" } }];
}
const BOOK = () => [option("SYB201", 10, "C", 145, X, 5.2), { t: "SYC302", f: "vertical", n: -5, e: 1.2, legs: [{ q: 1, y: "P", k: 60, x: "2027-01-08" }, { q: -1, y: "P", k: 55, x: "2027-01-08" }] }, shares("SYD403", 100), option("SYD403", 2, "C", 250, FAR, 9.1), option("SYB201", 1, "P", 130, AT, 2), option("SYZ909", 1, "C", 10, X, 1)];
const OPEN = (M, o = {}) => M.openBook({ pack: packOf(records(), "SPY"), positions: BOOK(), clock: M.clockAt(MON), prices: { SYB201: 143 }, measure: "history", horizon: 21, ...o });
const nextSessions = (day, n) => { const out = []; let d = day; while (out.length < n) { d = shiftDay(d, 1); if (isSession(d)) out.push(d); } return out; };

export function engine(M) {
  const L = watch(), { must, same, near } = L, R = records(), positions = BOOK(), book = OPEN(M), sheet = M.sheetOf(book, { SYB201: 143 });
  same([sheet.clock.day, sheet.session, sheet.market, sheet.held, sheet.priced, sheet.next], ["2026-12-21", AT, "SPY", 5, 4, 1], "The sheet names its day, its session, its market and what it holds");
  same(sheet.days, ["2026-12-21", ...nextSessions("2026-12-21", 21)], "The rest of today and twenty one sessions ahead, holidays left out");
  same(sheet.idle.map((x) => [x.i, x.code]), [[5, "card"]], "What cannot be valued is named with its reason");
  same(sheet.rows.map((r) => [r.i, r.t, r.live, r.end, r.left]), [[0, "SYB201", true, X, 25], [1, "SYC302", false, "2027-01-08", 18], [2, "SYD403", false, null, null], [3, "SYD403", false, FAR, 60], [4, "SYB201", true, null, null]], "Rows keep the reader's order, their expiry and days left");
  same(sheet.rows.map((r) => r.next && [r.next.kind, r.next.day]), [["expiry", X], ["ex", "2026-12-30"], null, ["expiry", FAR], null], "The next date is the nearest one that is certain");
  const worth = (rec, px, pos, ms, lift = 0) => { const m = { ...M.openName(rec, { rate: 0.04, now: MON }), lift }; return M.positionValue(m, { n: pos.n, legs: pos.legs }, px, M.timeOf(m, ms)); }, moved = book.names.find((n) => n.t === "SYB201").model.lift;
  must(moved < -0.005 && moved > -0.1, `A rise of two in a hundred lowers the volatility of the name (${moved})`);
  const rec = [R[1], R[2], R[3], R[3]], px = [143, 60, 240, 240];
  same([sheet.rows[4].value, sheet.rows[4].cash, sheet.rows[4].day, sheet.rows[4].profit, sheet.rows[4].ended.length], [0, 0, 0, -200, 1], "An option that expired is the cash it paid, and stays in the profit");
  sheet.rows.slice(0, 4).forEach((r, k) => {
    near(r.value, worth(rec[k], px[k], positions[r.i], MON, k ? 0 : moved), 1e-6, `${r.t} is worth what the leaf says`);
    near(r.day, worth(rec[k], px[k], positions[r.i], MON, k ? 0 : moved) - worth(rec[k], rec[k].c[rec[k].c.length - 1], positions[r.i], closeUtcMs(AT)), 1e-6, `${r.t} since the last close`);
    near(r.legs.reduce((s, l) => s + l.value, 0), r.value, 1e-6, `The legs of ${r.t} add to it`);
  });
  same(sheet.rows.map((r) => (r.cost === null ? null : Math.round(r.cost))), [5200, -600, null, 1820, 200], "What was paid, a credit below zero, nothing where nothing was typed");
  sheet.rows.forEach((r) => (r.cost === null ? same(r.profit, null, "No entry price, no profit") : near(r.profit, r.value - r.cost, 1e-9, "Profit is value less cost")));
  near(sheet.value, sheet.rows.reduce((s, r) => s + r.value, 0), 1e-6, "The rows add to the book");
  near(sheet.profit, sheet.rows.filter((r) => r.profit !== null).reduce((s, r) => s + r.profit, 0), 1e-6, "Profit counts what has an entry price");
  near(sheet.cost, 5200 - 600 + 1820 + 200, 1e-9, "And so does cost");
  near(sheet.day, sheet.rows.reduce((s, r) => s + r.day, 0), 1e-6, "Today adds up");
  same([sheet.theta.day, sheet.theta.gap], ["2026-12-22", 1], "Theta runs to the next session");
  same(sheet.rows.map((r) => r.ends && [Math.round(r.ends.least), r.ends.most === null ? null : Math.round(r.ends.most)]), [[-5200, null], [-1900, 600], null, [-1820, null], null], "What a line can lose and make at expiry, from its own legs and its own price; nothing where no price was typed or nothing is left to expire");
  const whole = (list) => { const e = M.sheetOf(OPEN(M, { positions: list }), {}).ends; return e && [Math.round(e.least), e.most === null ? null : Math.round(e.most)]; }, [calls, spread, stock, , gone, lost] = positions;
  same([whole([calls, spread]), whole([spread]), whole([spread, gone]), whole([spread, { ...stock, e: 250 }]), whole([spread, stock]), whole([spread, lost]), sheet.ends], [[-7100, null], [-1900, 600], [-2100, 400], [-26900, null], null, null, null], "The whole book, when every line of it is priced and valued; else nothing");
  const events = sheet.events.map((e) => [e.kind, e.t, e.day, e.j, e.sure === true]);
  same(events, [["ex", "SYC302", "2026-12-30", 6, true], ["ex", "SYD403", "2027-01-04", 8, false], ["report", "SYC302", "2027-01-07", 11, true], ["expiry", "SYC302", "2027-01-08", 12, false], ["expiry", "SYB201", X, 17, false]], "Dates ahead: what is held, on its session, once");
  same(sheet.events.filter((e) => e.kind === "expiry").map((e) => e.of), [[1], [0]], "An expiry knows its positions");
  same([sheet.past.length, sheet.past[sheet.past.length - 1].day], [21, AT], "The past is twenty one closes, the last one the session");
  near(sheet.past[20].value, sheet.rows.slice(0, 4).reduce((s, r, k) => s + worth(rec[k], rec[k].c[rec[k].c.length - 1], positions[r.i], closeUtcMs(AT), k ? 0 : moved), 0), 1e-6, "The same book at that close, at today's volatility");

  const grid = M.gridFor(book, {}), typical = M.gridFor(book, { driver: "SYB201", shock: "up" });
  same([grid.driver, grid.shock, grid.moves.join(), grid.rows.map((r) => r.i).join()], ["SPY", "none", "-3,-2,-1,0,1,2,3", "0,1,2,3,4"], "The grid moves the market by its typical day");
  grid.moves.forEach((_, j) => near(grid.total[j], grid.rows.reduce((s, r) => s + r.v[j], 0), 1e-6, "A column adds up"));
  near(grid.total[3], 0, 1e-6, "No move, no change");
  near(typical.rows[0].v[6], (() => { const m = { ...M.openName(R[1], { rate: 0.04, now: MON }), lift: moved }, t = M.timeOf(m, MON), S = 143 * Math.exp(3 * typical.day), at = (s, lift) => M.positionValue(m, positions[0], s, t, lift); return at(S, Math.log(1.2)) - at(143, 0); })(), 1, "A name moved on its own, with volatility a fifth higher");

  const run = M.makeRun(book, { paths: 4000 });
  while (run.done < 4000) run.step();
  const field = M.fieldOf(run, M.farWins(book, { every: false })), H = field.horizon, tot = Array.from(run.total[H]).slice(0, 4000).sort((a, b) => a - b);
  same([field.done, field.nodes[H].day, field.nodes.length === field.sorted.length], [4000, sheet.days[21], true], "The field ends on the horizon");
  must(field.sorted.every((s) => s.length === 4000 && s.every((v, i) => i === 0 || v >= s[i - 1])), "Every node is sorted once and whole");
  near(field.tail.es, -tot.slice(0, 200).reduce((s, v) => s + v, 0) / 200, 1e-3, "The worst twentieth");
  near(field.tail.parts.reduce((s, p) => s + p.es, 0), field.tail.es, 0.005, "The parts add to it, to a cent");
  near(field.tail.often, tot.filter((v) => v < -field.tail.var + Math.max(0.5, field.tail.var * 0.002)).length / 4000, 1e-9, "How often the line itself is reached");
  must(field.tail.often < 0.056, `A book with shares reaches its line one time in twenty (${field.tail.often})`);
  same(field.wins.map((w) => [w.i, w.end]), [[0, X], [1, "2027-01-08"], [2, null], [3, FAR], [4, null]], "A chance of profit at each first expiry");
  must(field.wins[0].history !== null && field.wins[3].history !== null && field.wins[0].options > 0 && field.wins[0].options < 1, "Under both laws, past the horizon too");
  near(Object.values(field.drivers.shares).reduce((s, v) => s + v, 0), 1, 1e-9, "The drivers add to the whole");
  const long = OPEN(M, { positions: [option("SYB201", 10, "C", 145, X, 5.2)] }), lone = M.makeRun(long, { paths: 4000 });
  while (lone.done < 4000) lone.step();
  const f = M.fieldOf(lone, new Map());
  must(f.tail.often > 0.3 && Math.abs(f.tail.var - long.total0) < 1, `A bought call loses its whole price often (${f.tail.often})`);
  same([OPEN(M, { horizon: 5 }).horizon, long.days[long.horizon]], [5, X], "Five sessions end on the fifth, and a book of options on its last expiry");
  const later = OPEN(M, { positions: [option("SYC302", 1, "C", 62, X)] }), told = M.sheetOf(OPEN(M, { positions: [option("SYC302", 1, "C", 62, X)], pack: packOf(records().map((q) => (q.t === "SYC302" ? { ...q, dv: null } : q)), "SPY") }), {}).rows[0].next;
  same([told.kind, told.day, later.days[later.names[1].report.at]], ["report", "2027-01-06", "2027-01-07"], "A report is named by its own day, and moves the price on the next");
  const held = (list, o = {}) => M.sheetOf(OPEN(M, { positions: list, ...o }), {}).rows.map((r) => r.watch.map((w) => [w.kind, w.day, w.by]));
  same(held([option("SYC302", -1, "C", 55, "2027-01-08"), option("SYC302", 1, "C", 55, "2027-01-08"), option("SYC302", -1, "C", 65, "2027-01-08"), option("SYC302", -1, "C", 55, "2026-12-24"), option("SYD403", -1, "C", 230, X)]), [[["ex", "2026-12-30", "2026-12-29"]], [], [], [], [["ex", "2027-01-04", null]]], "A call sold in the money over an ex-date may be assigned the day before it, and no other");
  same(held([option("SYB201", -1, "P", 260, FAR), option("SYB201", 1, "P", 260, FAR), option("SYB201", -1, "P", 145, FAR)]).map((w) => w.map((x) => x[0])), [["deep"], [], []], "A put sold that is worth no more than exercising it may be assigned any day");
  const short = packOf(records().map((q) => (q.t === "SYB201" ? { ...q, ex: surface(140, 0.4, { days: [["2026-12-21", 3], [X, 28]] }) } : q)), "SPY"), zero = M.sheetOf(OPEN(M, { positions: [option("SYB201", -2, "C", 138, "2026-12-21", 3)], pack: short, prices: {} }), {}).rows[0];
  same([zero.end, zero.left, zero.watch.map((w) => [w.kind, Math.round(w.pays)])], ["2026-12-21", 0, [["today", 2]]], "An option that expires today says so, and what it pays");
  const morning = M.sheetOf(OPEN(M, { positions: [option("SYB201", -2, "C", 138, "2026-12-21", 3), option("SYB201", 1, "C", 145, X)], pack: short, prices: {}, clock: M.clockAt(Date.parse("2026-12-21T13:00:00Z")) }), {}).rows, weekend = M.sheetOf(OPEN(M, { positions: [option("SYB201", 1, "C", 145, X)], pack: short, prices: {}, clock: M.clockAt(Date.parse("2026-12-19T15:00:00Z")) }), {}).rows[0];
  same([morning.map((r) => r.left), morning.map((r) => r.watch.map((w) => w.kind)), weekend.left], [[0, 25], [["today"], []], 27], "Before the open of its last day it says so too, and the days left are counted from the reader's own day");
  const mine = M.sheetOf(OPEN(M, { positions: [{ ...option("SYB201", 10, "C", 145, X, 5.2), o: "2026-12-21" }, { ...option("SYB201", 10, "C", 145, X), o: "2026-12-21" }, option("SYB201", 10, "C", 145, X, 5.2)] }), { SYB201: 143 }).rows;
  near(mine[0].day, mine[0].value - 5200, 1e-9, "A line opened today counts today from its entry"); same([mine[0].fresh, mine[1].day, mine[2].fresh], [true, null, false], "And from nothing when none was typed"); must(Math.abs(mine[2].day - mine[0].day) > 100, "A line held longer counts from the close");
  const one = [option("SYB201", 10, "C", 145, X, 5.2)], day = (pack, now, prices, seen) => { const b = OPEN(M, { pack, positions: one, clock: M.clockAt(now), prices }), s = M.sheetOf(b, prices, seen); return { ...s.change, day: s.day, value: s.value, model: b.names.find((n) => n.t === "SYB201").model }; };
  const P0 = packOf(records(), "SPY"), at = (iso) => Date.parse(iso), px0 = R[1].c[R[1].c.length - 1], before = R[1].c[R[1].c.length - 2], priced = (m, S, d, lift = 0) => M.positionValue({ ...m, lift }, { n: 10, legs: one[0].legs }, S, M.timeOf(m, closeUtcMs(d)));
  const open9 = day(P0, at("2026-12-21T14:00:00Z"), { SYB201: 143 }, at("2026-12-21T13:55:00Z")); same([open9.on, open9.prior, open9.whole], ["2026-12-21", AT, true], "A price before the open belongs to the day it opens, from the last close"); near(open9.day, open9.value - priced(open9.model, px0, AT), 1e-6, "And is counted from it");
  const dawn = day(P0, at("2026-12-21T14:00:00Z"), {}, null); same([dawn.on, dawn.prior, dawn.whole], [AT, "2026-12-17", true], "With no price the change is the stored session's own"); near(dawn.day, priced(dawn.model, px0, AT) - priced(dawn.model, before, "2026-12-17"), 1e-6, "Up to its close, and no later");
  const noon = day(P0, at("2026-12-21T17:00:00Z"), {}, null); same([noon.on, noon.prior, noon.whole], [AT, "2026-12-17", true], "Nor does it take a later day's name while no price of that day has come"); near(noon.day, dawn.day, 0.02 * Math.abs(dawn.day), "And stays the stored session's own through the next one");
  same(day(P0, at("2026-12-19T15:00:00Z"), { SYB201: 143 }, at("2026-12-18T20:59:00Z")).on, AT, "A price of Friday read on Saturday is Friday's");
  const late = day(P0, at("2026-12-22T15:00:00Z"), { SYB201: 143 }, at("2026-12-22T14:59:00Z")); same([late.on, late.prior, late.whole], ["2026-12-22", AT, false], "When a night's run is missing the change covers more than a day, and says so");
  const opened = (o, now, prices, seen) => { const list = [{ ...option("SYB201", 10, "C", 145, X, 5.2), ...(o ? { o } : {}) }, option("SYB201", 10, "C", 145, X, 5.2)], s = M.sheetOf(OPEN(M, { pack: P0, positions: list, clock: M.clockAt(at(now)), prices }), prices, seen); return { rows: s.rows, day: s.day }; };
  const between = opened("2026-12-21", "2026-12-22T15:00:00Z", { SYB201: 143 }, at("2026-12-22T14:59:00Z")), since = opened("2026-12-21", "2026-12-21T17:00:00Z", {}, null);
  near(between.rows[0].day, between.rows[0].value - 5200, 1e-9, "Opened since the last stored close, a line counts from its entry, though that was not today"); same([between.rows[0].fresh, between.rows[1].fresh, between.rows[0].later], [true, false, false], "And says so");
  same([since.rows[0].day, since.rows[0].later, since.rows[1].later], [null, true, false], "Opened after the session the change belongs to, it has no part in it"); near(since.day, since.rows[1].day, 1e-9, "And the book's change is that of the lines it held");
  const P1 = packOf(records().map((q) => (q.t === "SYB201" ? { ...q, u: 1.25 } : q)), "SPY"), after = day(P1, at("2026-12-19T01:00:00Z"), {}, null), flat = day(P0, at("2026-12-19T01:00:00Z"), {}, null);
  near(after.day, priced(after.model, px0, AT) - priced(after.model, before, "2026-12-17", Math.log(1.25) + 0.5 * Math.log((18 + 0.3 * (11 + 16 / 24)) / (19 + 0.3 * (10 + 16 / 24)))), 0.02, "After the night's run the close before is valued at its own day's volatility, counted in sessions and not in calendar days"); must(flat.day - after.day > 300, `Which a book of options feels (${flat.day}, ${after.day})`);
  near(day(P1, MON, { SYB201: 143 }, MON).day, day(P0, MON, { SYB201: 143 }, MON).day, 1e-9, "Before that run the last close is already at its own");
  const stale = M.sheetOf(OPEN(M, { pack: packOf(records().map((q) => (q.t === "SYC302" ? { ...q, s: "2026-12-15", at: "2026-12-15" } : q)), "SPY") }), {});
  same([stale.since, stale.rows.map((r) => r.old), stale.notes.filter((q) => q.code === "old").map((q) => [q.t, q.day])], [["2026-12-15", AT], [false, true, false, false, false], [["SYC302", "2026-12-15"]]], "A card older than the rest is named, dated and flagged in its row");
  const rough = M.sheetOf(OPEN(M, { positions: [option("SYB201", 1, "C", 145, FAR), option("SYB201", 1, "C", 145, X)] }), {});
  same([rough.rows.map((r) => r.rough), rough.rough], [[true, false], 1], "A value past the fitted expiries is a model's, and says so in its row");
  return L;
}

export async function desk(M) {
  const L = watch(), { must, same } = L, pack = packOf(records(), "SPY"), queue = [];
  const open = () => { const got = [], extra = [], d = M.createDesk((m, buffers) => (m.kind === "more" ? extra : got).push({ ...m, moved: buffers.length }), (f) => queue.push(f)); return { got, extra, d }; };
  const drain = () => { while (queue.length) queue.shift()(); };
  const run = (id, more = {}) => ({ kind: "run", id, positions: BOOK(), now: MON, prices: {}, measure: "history", horizon: 21, paths: 6000, more: false, ...more });
  const A = open();
  A.d.handle(run(1, { pack }));
  same(A.got.map((m) => [m.kind, m.id]), [["sheet", 1], ["field", 1]], "The sheet and a first picture come at once");
  same([A.got[1].field.done, A.got[1].last, A.got[1].moved === A.got[1].field.sorted.length], [2000, false, true], "From two thousand paths, its columns handed over");
  drain();
  const end = A.got[A.got.length - 1];
  same([A.got.length, end.kind, end.field.done, end.last], [3, "field", 6000, true], "Then the whole of it, once");
  must(end.field.wins[3].history !== null, "With the chances past the horizon");
  A.d.handle({ kind: "mark", id: 1, positions: BOOK(), now: MON, prices: { SYB201: 150 }, measure: "history", horizon: 21 });
  const mark = A.got[A.got.length - 1];
  same([mark.kind, mark.mark, mark.sheet.rows[0].px, A.got.length], ["sheet", true, 150, 4], "A new price moves the sheet and draws nothing again");
  same(mark.turned, false, "Within the session nothing turns");
  const turn = (now) => { const C = open(); C.d.handle(run(1, { pack })); C.d.handle({ kind: "mark", id: 1, positions: BOOK(), now, prices: {}, measure: "history", horizon: 21 }); return C.got[C.got.length - 1].turned; };
  same([turn(MON + 60000), turn(Date.parse("2026-12-21T21:00:30Z")), turn(Date.parse("2026-12-22T15:00:00Z"))], [false, true, true], "A price past the close or the next open asks for new paths");
  A.d.handle({ kind: "grid", id: 1, driver: "SYB201", shock: "up" });
  same([A.got[4].kind, A.got[4].grid.driver, A.got[4].grid.shock], ["grid", "SYB201", "up"], "The grid answers alone");
  A.d.handle(run(2)); 
  same([A.got[5].grid.driver, A.got[5].grid.shock], ["SYB201", "up"], "And keeps the reader's choice on the next run");
  A.d.handle(run(3, { measure: "options" }));
  drain();
  same(A.got.filter((m) => m.kind === "field" && m.id === 2).length, 1, "A run that was overtaken never ends");
  same(A.got[A.got.length - 1].id, 3, "The last one does");
  A.d.handle(run(4)); A.d.handle({ kind: "stop" }); drain();
  same(A.got.filter((m) => m.kind === "field" && m.id === 4).length, 1, "Stop stops it");
  const T = open(), extra = option("SYD403", -2, "P", 230, X, 4);
  T.d.handle(run(1, { pack })); drain();
  const base = T.got[2].field, was = T.got.length;
  T.d.handle(run(1, { trial: true, positions: [...BOOK(), extra] })); drain();
  const tried = T.got.slice(was), end2 = tried[tried.length - 1].field;
  same([tried.every((m) => m.trial === true), tried.map((m) => m.kind).join(), tried[0].sheet.rows.length], [true, "sheet,field,field", 6], "A line tried answers apart from the book");
  must(base.wins.every((w, k) => JSON.stringify(w) === JSON.stringify(end2.wins[k])) && end2.tail.var !== base.tail.var, "On the same paths: every other line keeps its own chance");
  T.d.handle({ kind: "grid", id: 1, driver: "SPY", shock: "none" });
  same(T.got[T.got.length - 1].grid.rows.length, 5, "And the book itself is as it was");
  T.d.handle(run(1, { trial: true, positions: [...BOOK(), extra] })); T.d.handle({ kind: "untry" }); const left = T.got.length; drain();
  same(T.got.length, left, "Left out, it is worked no further");
  T.d.handle({ kind: "price", id: "p1", positions: [option("SYB201", 10, "C", 145, X, 5.2), shares("SYD403", 100), option("SYZ909", 1, "C", 10, X, 1)], now: MON, prices: {} });
  const priced = T.got[T.got.length - 1];
  must(priced.kind === "price" && Math.abs(priced.each[1] - 240) < 1e-9 && priced.each[0] > 1 && priced.each[0] < 12 && priced.each[2] === null, `A price is said a share: ${priced.each}`);
  const E = open();
  E.d.handle(run(1, { pack, paths: 2000, more: true })); drain();
  same(E.extra.map((m) => Object.keys(m).filter((k) => ["reach", "record", "other", "range"].includes(k)).join()), ["reach", "record", "other", "range"], "After the picture come some close before, the record, the other reading and the range of the past");
  must(E.extra[0].reach.length === E.got[1].field.nodes.length && E.extra[1].record.days > 100 && E.extra[3].range.tables.length === 40, "Each whole");
  const worst = (s) => { const k = Math.round(0.05 * s.length); let sum = 0; for (let i = 0; i < k; i++) sum += s[i]; return -sum / k; }, other = E.extra[2].other, node = E.got[1].field.horizon;
  E.d.handle(run(2, { paths: 8000, measure: "options", more: true })); drain();
  const chosen = E.got[E.got.length - 1].field, back = E.extra[E.extra.length - 2].other;
  same([other.measure, back.measure, other.sorted.length], ["options", "history", chosen.nodes.length], "The other reading is the one not chosen, on the same days");
  must(Math.abs(worst(other.sorted[node]) / chosen.tail.es - 1) < 0.01 && Math.abs(chosen.tail.es / E.got[1].field.tail.es - 1) > 0.03, `Beside the chosen reading stands what choosing the other would print (${worst(other.sorted[node])}, ${chosen.tail.es}, ${E.got[1].field.tail.es})`);
  const bare = open(); bare.d.handle(run(1, { pack: packOf(records().map((q) => (q.t === "SYD403" ? { ...q, ex: [], xt: [] } : q)), "SPY"), positions: [shares("SYD403", 100)], paths: 2000, more: true })); drain();
  same(bare.extra.filter((m) => m.other).length, 0, "A name with no stored volatility has one reading, and no other is drawn");
  const B = open();
  B.d.handle(run(1, { pack, positions: [option("SYZ909", 1, "C", 10, X, 1)] }));
  drain();
  same(B.got.map((m) => m.kind), ["sheet"], "Nothing to value, nothing drawn");
  B.d.handle({ kind: "run", id: 2, pack: { v: 1 }, positions: BOOK(), now: MON, measure: "history", horizon: 21 });
  same([B.got[1].kind, B.got[1].id], ["fault", 2], "A pack that cannot be read is a fault, not a silence");
  B.d.handle(run(3, { pack }));
  drain();
  same(B.got[B.got.length - 1].last, true, "And the next run stands");
  return L;
}
