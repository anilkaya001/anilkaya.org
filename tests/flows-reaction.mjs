import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadMutated } from "./truth/mutants.mjs";
import { FORECAST_ALT } from "../shared/flows-ask.js";

const FILE = "shared/flows-reaction.js";
const FIX = JSON.parse(readFileSync(new URL("./fixtures-reaction.json", import.meta.url), "utf8"));
let checks = 0;
const ok = (x, why) => { checks++; assert.ok(x, why); };
const is = (a, b, why) => { checks++; assert.deepStrictEqual(a, b, why); };
const near = (a, b, why) => { checks++; if (b === null || b === undefined) assert.equal(a ?? null, null, why); else assert.ok(typeof a === "number" && Math.abs(a - b) <= 1e-11 * Math.max(1, Math.abs(b)), `${why}: ${a} against ${b}`); };

const OPEN = Date.parse("2026-12-21T14:30:00Z"), MIN = 60000;
const DAY = 0.013;
const at = (n, step = 15, lead = 11) => Array.from({ length: n }, (_, i) => OPEN + (lead + step * i) * MIN);
const said = (M, own, from, o = {}) => { const r = M.reactionOf({ at: o.at || at(own.length, o.step), own, from, opens: OPEN, ownDay: o.ownDay || DAY }); return { r, s: M.reactionSaid(r) }; };

function reference(M) {
  for (const w of FIX.worlds) {
    const own = M.ownPath({ px: w.px, prev: w.prev, market: w.market, beta: w.beta, group: w.group }), ownDay = M.ownTypical(w.typical, w.share);
    near(ownDay, w.want.ownDay, w.id + " own usual day");
    near(M.usualMove(ownDay, 15), w.want.quarter, w.id + " its usual move of a quarter of an hour");
    near(M.usualMove(ownDay), w.want.ownDay, w.id + " and of a session");
    const r = M.reactionOf({ at: w.at, own, from: w.from, opens: w.opens, ownDay });
    is(r ? r.state : null, w.want.state, `${w.id} is ${w.want.state}`);
    if (!r) continue;
    for (const k of ["share", "before", "after", "near", "day"]) near(r[k], w.want[k], `${w.id} ${k}`);
    is([r.by, r.asOf, r.step], [w.want.by ?? null, w.want.asOf, w.want.step], w.id + " times");
    if (w.want.held !== undefined) is(r.held, w.want.held, w.id + " held");
    is(M.reactionSaid(r), w.want.said ?? null, w.id + " sentence");
  }
}


function byHand(M) {
  is([M.usualMove(0.013, 390), M.usualMove(0.013), M.usualMove(0.013, 97.5), M.usualMove(0.013, 0), M.usualMove(null, 60), M.usualMove(0.013, null)], [0.013, 0.013, 0.0065, 0, null, null], "one usual move grows with the root of the time it had: a quarter of a session, half of the day's");
  const flat = (n, v) => Array.from({ length: n }, () => v);
  const twenty = OPEN + (11 + 15 * 12 + 3) * MIN, whole = 0.013 * Math.sqrt(150 / 390), step = 0.013 * Math.sqrt(15 / 390);
  const a = said(M, [...flat(13, 0.0130), 0.0140, ...flat(9, 0.0130 + 0.00807)], twenty);
  is([a.r.state, a.s], ["after", "38% of the move came after it."], "a side of one usual move is a side that moved: 1.30% before in a day of 1.30%, 0.81% after in two and a half hours of 0.81%");
  const under = said(M, [...flat(13, 0.0129), 0.0139, ...flat(9, 0.0129 + 0.00807)], twenty);
  is([under.r.state, under.r.share, under.s], ["still", null, "Beyond the market it had not moved."], "one just under its usual day had not moved, and no share is printed");
  const slow = said(M, [...flat(13, 0.0130), 0.0140, ...flat(9, 0.0130 + 0.00805)], twenty);
  is([slow.r.state, slow.r.share, slow.s], ["within", null, "+0.8% since, within its usual move."], "and a move since the headline just under its usual one is said by its size alone, with no share");
  ok(whole > 0.00805 && whole < 0.00807 && step > 0.0025 && step < 0.0026, "the two and a half hours are those between the read before the headline and the last one");
  const often = said(M, [...flat(13, 0.0030), 0.0036, ...flat(9, 0.0095)], twenty);
  is([often.r.state, often.s], ["within", "+0.7% since, within its usual move."], "0.30% before and 0.65% after used to be told as 68% of the move");
  const late = said(M, [...flat(13, 0.0230), 0.0228, ...flat(9, 0.0210)], twenty);
  is([late.r.state, late.s], ["within", "\u22120.2% since, within its usual move."], "an article about a move that was made says what came since");
  const made = said(M, [...flat(13, 0.0400), 0.0480, ...flat(9, 0.0520)], twenty);
  is([made.r.state, made.s], ["late", "Most of the move came before it."], "and where the price did move after it, but less than before, says which side had most");
  const jump = said(M, [...flat(13, 0.0004), 0.0300, ...flat(9, 0.0310)], twenty);
  is([jump.r.state, jump.s], ["with", "97% of the move came around it."], "a jump between the two reads around it is not given to either side");
  const drift = said(M, [...flat(13, 0.0120), 0.0220, ...flat(9, 0.0221)], twenty), against = said(M, [...flat(13, -0.0120), -0.0020, ...flat(9, -0.0019)], twenty);
  is([drift.r.state, drift.s, against.r.state, against.s], ["with", "99% of the move came around it.", "with", "99% of the move came around it."], "where nothing had moved before it, the move is what came since, whichever way the price had drifted");
  const spill = said(M, [...flat(13, 0), 0.0300, ...flat(9, 0.0200)], twenty);
  is([spill.r.state, spill.r.share, spill.s], ["with", null, "The move came around it."], "a jump larger than what is left of it carries no percent over a hundred");
  const most = said(M, [...flat(13, 0.0010), 0.0100, ...flat(9, 0.0300)], twenty);
  is([most.r.state, most.s], ["most", "Most of the move came after it."], "where the step around it moved too, the side is named only when it holds with the step on either side");
  const open = said(M, [...flat(13, 0.0190), 0.0310, ...flat(9, 0.0400)], twenty);
  is([open.r, open.s], [null, null], "and nothing is said when it does not");
  const turn = said(M, [...flat(13, 0.0230), 0.0225, ...flat(9, 0.0090)], twenty);
  is([turn.r.state, turn.s], ["turn", "Up 2.3% before it, down 1.4% after."], "two sides that went opposite ways are told as two figures and never as a share");
  ok(turn.r.share === null, "a turn has no share");
  const small = said(M, [...flat(13, 0.0010), 0.0012, ...flat(9, 0.0005)], twenty), none = said(M, [...flat(13, 0.0230), 0.0230, ...flat(9, 0.0100)], twenty);
  is([small.r.state, small.s], ["within", "\u2212<0.1% since, within its usual move."], "a name that did not move is not given one, and a figure under the last digit keeps its sign");
  is([none.r.state, none.s], ["turn", "Up 2.3% before it, down 1.3% after."], "a day taken back past the usual move is a turn");
  const early = said(M, [0.0310, ...flat(20, 0.0320)], OPEN - 90 * MIN);
  is([early.r.state, early.s], ["gap", "+3.1% on its own by 17:41 TRT."], "a headline before the open is set against the first read, by its own time and never called the open");
  const grew = said(M, [0.0129, ...flat(20, 0.0320)], OPEN - 90 * MIN), edge = said(M, [0.0130, ...flat(20, 0.0320)], OPEN - 90 * MIN);
  is([grew.r.state, grew.r.held, grew.s, edge.s], ["gap", false, "+3.3% on its own by 22:41 TRT.", "+1.3% on its own by 17:41 TRT."], "an opening within a usual day is no move yet: the day's own figure is said, by the time of its last price");
  const gave = said(M, [0.0310, ...flat(20, -0.0220)], OPEN - 90 * MIN), faded = said(M, [0.0310, ...flat(20, -0.0010)], OPEN - 90 * MIN);
  is([gave.r.back, gave.s, faded.r.state, faded.s], [true, "+3.1% on its own by 17:41 TRT, \u22122.2% by 22:41 TRT.", "within", "\u22120.1% since, within its usual move."], "an opening move the day took back is said with where it went; one that faded into a usual day is told by what is left");
  is(M.standing([{ class: "real", line: { ...gave.r } }]), -1, "and it does not stand beside a move that went the other way");
  is(said(M, [0.0310, ...flat(20, 0.0320)], OPEN - 90 * MIN, { at: at(21, 15, 41) }).r, null, "a series that starts forty minutes late says nothing of the gap");
  is(said(M, [0.0310, ...flat(20, 0.0320)], OPEN + 5 * MIN).r, null, "nor does any of a headline between the open and the first read");
  is([said(M, flat(6, 0.02), OPEN + 400 * MIN).r.state, said(M, flat(6, 0.02), OPEN + 400 * MIN).s], ["wait", null], "a headline newer than the last price waits, with no sentence");
  is(M.reactionOf({ at: at(5), own: flat(5, 0.02), from: twenty, opens: OPEN, ownDay: null }), null, "a name with no usual day is not measured");
  is(M.reactionOf({ at: at(5), own: flat(5, null), from: twenty, opens: OPEN, ownDay: DAY }), null, "nor one with no price");
  const five = said(M, [...flat(13, 0.0004), 0.0300, ...flat(9, 0.0310)], OPEN + (11 + 5 * 12 + 2) * MIN, { step: 5 });
  is([five.r.step, five.s], [5, "97% of the move came around it."], "the reads' own spacing travels with the line");
  const down = said(M, [...flat(13, -0.0100), -0.0110, ...flat(9, -0.0400)], twenty);
  is([down.r.state, down.s], ["still", "Beyond the market it had not moved."], "a fall is measured as a rise is");
  const fell = said(M, [...flat(13, -0.0200), -0.0210, ...flat(9, -0.0800)], twenty);
  is([fell.r.state, fell.s], ["after", "75% of the move came after it."], "with its share too");
  is(M.LINE_STATES.map((state) => M.beyondUsual({ state })), M.LINE_STATES.map((state) => state !== "within" && state !== "wait"), "a line counts as measured when the move since the headline is beyond the usual one");
  is([M.beyondUsual(null), M.beyondUsual(a.r), M.beyondUsual(slow.r)], [false, true, false], "and not where there is none");
  is(M.reactionSaid(null), null, "no line, no sentence");
  is(M.clockOf(Date.parse("2026-12-21T21:05:00Z")), "00:05 TRT", "a time past midnight in Istanbul");
}

function paths(M) {
  const market = { px: [101, 102, null], prev: 100 };
  const p = M.ownPath({ px: [52, 51, 50], prev: 50, market, beta: 1.5 });
  near(p[0], Math.log(52 / 50) - 1.5 * Math.log(1.01), "own part of the first read");
  is(p[2], null, "a read without a market price has no own part, and is not a zero");
  near(M.ownPath({ px: [52], prev: 50, market: { px: [101], prev: 100 } })[0], Math.log(1.04) - Math.log(1.01), "with no beta it is the plain difference from the market fund");
  near(M.ownPath({ px: [52], prev: 50, market: { px: [101], prev: 100 }, beta: 1, group: [0.004] })[0], Math.log(1.04) - Math.log(1.01) - 0.004, "a group's part is taken out when it is handed in");
  is(M.ownPath({ px: [52], prev: 50, market: { px: [101], prev: 100 }, group: [null] }), [null], "a read whose group part is unknown is unknown");
  is([M.ownPath({ px: [52], prev: 0, market }), M.ownPath({ px: [52], prev: 50, market: null })], [[], []], "no previous close or no market, no path");
  near(M.ownTypical(0.0175, 0.36), 0.0175 * Math.sqrt(0.64), "the own usual day leaves out the market's share of the variance");
  is([M.ownTypical(null, 0.3), M.ownTypical(0.01, null)], [null, 0.01], "no usual day is null, no share known takes none out");
}

function stands(M) {
  const line = (from, near, after, day, state = "after") => ({ from, near, after, day, state });
  const list = [
    { class: "real", line: line(1, 0.001, 0.05, 0.05, "still") },
    { class: "real", line: line(5, 0.035, 0.04, 0.05) },
    { class: "minor", line: line(6, 0.045, 0.04, 0.05) },
    { class: "major", line: line(7, -0.02, 0.01, 0.05) },
    { class: "real", line: null },
  ];
  is(M.standing(list), 1, "the headline under the split is the one the price moved on, not the day's first");
  is(M.standing([{ class: "real", line: line(1, 0.004, 0.05, 0.05, "still") }, { class: "real", line: line(5, 0.035, 0.036, 0.05) }]), 1, "the largest step decides, not the largest part of the day after it");
  is(M.standing([{ class: "minor", line: line(5, 0.035, 0.04, 0.05) }]), -1, "a minor line never stands there");
  is(M.standing([{ class: null, line: line(5, 0.035, 0.04, 0.05) }]), -1, "nor one whose weight is unsure");
  is(M.standing([{ class: "real", line: line(5, -0.035, -0.04, 0.05) }]), -1, "nor one after which the price went the other way from the day");
  is(M.standing([{ class: "real", line: line(5, -0.002, 0.04, 0.05) }]), -1, "nor one whose first quarter of an hour went the other way from what came since");
  is(M.standing([{ class: "real", line: line(5, 0.02, -0.01, -0.02) }]), -1, "nor one whose first quarter of an hour the rest of the day took back");
  is([M.standing([{ class: "real", line: line(5, 0.0002, 0.0004, 0.05, "within") }]), M.standing([{ class: "real", line: line(5, 0.02, 0.04, 0.05, "gap") }])], [0, 0], "a small step stands where there is no larger one, and says its size; an evening headline stands by the first read");
  is(M.standing([{ class: "real", line: line(3, 0.002, 0.04, 0.05) }, { class: "major", line: line(5, 0.001, 0.02, 0.05) }]), 0, "the size of the step goes before the weight");
  is(M.standing([{ class: "real", line: line(5, -0.06, 0.01, 0.05) }, { class: "real", line: line(4, 0.01, 0.04, 0.05) }]), 1, "a quick move the other way from the day counts for nothing");
  is(M.standing([{ class: "real", line: { ...line(5, null, null, 0.05, "wait") } }]), -1, "nor one that waits for its first price");
  is([M.standing([{ class: "real", line: line(5, 0.03, 0.04, 0.05) }, { class: "major", line: line(4, 0.03, 0.04, 0.05) }]), M.standing([{ class: "real", line: line(4, 0.03, 0.04, 0.05) }, { class: "real", line: line(5, 0.03, 0.04, 0.05) }])], [1, 1], "a tie goes to the heavier, then to the newer");
  is(M.standing.length, 1, "there is one rule, and no other to ask for");
  is(M.standing([]), -1, "no headline, none");
}

function words(M) {
  const r = { before: 0.02, after: -0.01, near: 0.031, day: 0.012, by: OPEN, asOf: OPEN + 300 * MIN, share: 0.7, held: true, step: 15 };
  const all = M.LINE_STATES.flatMap((state) => [M.reactionSaid({ ...r, state }), M.reactionSaid({ ...r, state, share: null, held: false })]).filter(Boolean);
  ok(all.length >= 12, "every state with words is read");
  for (const s of all.filter((x) => !x.startsWith("null"))) {
    ok(s.split(/\s+/).length <= 14, "at most fourteen words: " + s);
    ok(!/because|caused?|due to|explain|drove|sent|reason|after the news|on the news|will|should/i.test(s), "no sentence says why: " + s);
    ok(!/tape/i.test(s) && !new RegExp("\\b(?:" + FORECAST_ALT + ")\\b", "i").test(s), "house words, and none of the forecast words: " + s);
  }
}

const BATTERIES = { reference, byHand, paths, stands, words };

const REAL = await import("../" + FILE);
for (const run of Object.values(BATTERIES)) run(REAL);
const straight = checks;
is(FIX.sha256, createHash("sha256").update(readFileSync(new URL("./" + FIX.generator, import.meta.url))).digest("hex"), "the reference was written by the generator as it stands");
ok(REAL.LINE_STATES.every((s) => FIX.worlds.some((w) => w.want.state === s)) && FIX.worlds.some((w) => w.want.state === null), "the invented paths reach every state, and the one that says nothing");

const PLANTS = [
  ["two usual moves are asked for", [["USUAL: 1", "USUAL: 2"]]],
  ["half a usual move is enough", [["USUAL: 1", "USUAL: 0.5"]]],
  ["a usual move is a day's however short the time", [["Math.sqrt(minutes / REACTION.SESSION_MIN)", "1"]]],
  ["a usual move grows with the time and not with its root", [["Math.sqrt(minutes / REACTION.SESSION_MIN)", "(minutes / REACTION.SESSION_MIN)"]]],
  ["what came before is held to a few minutes' move", [["a === CLOSE ? REACTION.SESSION_MIN", "a === CLOSE ? 10"]]],
  ["the time runs from the headline and the price from the read before it", [["if (!moved(reads[p], last))", "if (!moved([from, before], last))"]]],
  ["the move is the day's though nothing had moved before it", [["const move = had ? day : after", "const move = day"]]],
  ["the figure within the usual move is another row's", [["${signed(r.after)} since", "${signed(r.day)} since"]]],
  ["a price that went with the market is said not to have moved", [["Beyond the market it had not moved.", "The price had not moved."]]],
  ["a move within the usual one counts as measured", [["line.state !== \"within\" && ", ""]]],
  ["the market's part stays in", [["Math.log(p / prev) - b * Math.log(m / market.prev) - g", "Math.log(p / prev) - g"]]],
  ["beta is dropped", [["const b = num(beta) ? beta : 1;", "const b = 1;"]]],
  ["no beta reads as no market", [["num(beta) ? beta : 1", "num(beta) ? beta : 0"]]],
  ["the group's part is added", [["Math.log(m / market.prev) - g", "Math.log(m / market.prev) + g"]]],
  ["the market is divided by the first read", [["Math.log(m / market.prev)", "Math.log(m / market.px[0])"]]],
  ["an unknown group part is a zero", [["group === null ? 0 : group[i]", "group === null ? 0 : group[i] || 0"]]],
  ["the headline's own step is always after it", [["if (!moved(reads[p], reads[p + 1])) return had", "if (true) return had"]]],
  ["the read after the headline stands for the one before", [["reads[p + 1][0] <= from) p++", "reads[p][0] <= from) p++"]]],
  ["the share is taken of the after part and not of the day", [["share: after / day", "share: after / (Math.abs(after) + Math.abs(before) + 1e-3)"]]],
  ["the share is the part before", [["share: after / day", "share: before / day"]]],
  ["a turn is given a share", [["if (had && before * after < 0) return line(\"turn\", parts);", ""]]],
  ["a spike prints more than a hundred percent", [["share: held <= 1 ? held : null", "share: held"]]],
  ["a side that had not moved still prints a share", [["return had ? line(\"after\", { ...parts, share: after / day }) : line(\"still\", parts)", "return line(\"after\", { ...parts, share: after / day })"]]],
  ["a move within its usual one is given a share", [["if (!moved(reads[p], last)) return line(\"within\", parts);", ""]]],
  ["the first read is called the open whenever it comes", [["if (first[0] - opens > step) return null;", ""]]],
  ["a headline between the open and the first read is measured", [["if (from < first[0]) return null;", ""]]],
  ["one side is enough to name it", [["least >= REACTION.HALF && most >= REACTION.HALF", "most >= REACTION.HALF"]]],
  ["the step after is not looked past", [["while (m + 1 < reads.length && reads[m][0] < from + step) m++;", ""]]],
  ["the headline beside a move is the one with the largest share after it", [["Math.abs(b.r.near) - Math.abs(a.r.near)", "Math.abs(b.r.after / b.r.day) - Math.abs(a.r.after / a.r.day)"]]],
  ["a minor headline may stand there", [["HEAVY.includes(c) && ", ""]]],
  ["a headline against the day may stand there", [[" && r.after * r.day > 0", ""]]],
  ["an opening within a usual day is told as a move", [["held = moved(CLOSE, first)", "held = true"]]],
  ["a quick move the day took back may stand there", [["r.near * r.after > 0 && ", ""]]],
  ["an opening the day took back is told as if it had held", [["${r.back ? `, ${signed(r.day)} by ${clockOf(r.asOf)}` : \"\"}", ""]]],
  ["an opening that faded into a usual day is told as a move", [["return moved(CLOSE, last) ? line(\"gap\"", "return true ? line(\"gap\""]]],
  ["a slow move hides a quick one", [["Math.abs(b.r.near) - Math.abs(a.r.near) || ", ""]]],
  ["an older headline goes before a newer one of the same step", [["b.r.from - a.r.from", "a.r.from - b.r.from"]]],
  ["the usual day keeps the market's share", [["typical * Math.sqrt(1 -", "typical * Math.sqrt(1 + 0 *"]]],
  ["the step is the shortest gap", [["gaps[gaps.length >> 1]", "gaps[0]"]]],
  ["the clock is the reader's machine's", [["REACTION.OFFSET_MIN, m =", "0, m ="]]],
  ["a headline newer than the price is measured", [["if (from > last[0]) return line(\"wait\");", ""], ["if (p + 1 >= reads.length) return line(\"wait\");", "if (p + 1 >= reads.length) p--;"]]],
  ["a missing price is a zero move", [["priced(p) && priced(m) && num(g) ?", "true ?"], ["Math.log(p / prev)", "Math.log((p || prev) / prev)"], ["Math.log(m / market.prev)", "Math.log((m || market.prev) / market.prev)"]]],
];
let caught = 0;
for (const [name, transforms] of PLANTS) {
  const M = await loadMutated(FILE, transforms);
  let failed = null;
  for (const run of Object.values(BATTERIES)) { try { run(M); } catch (e) { failed = e; break; } }
  assert.ok(failed && failed.code === "ERR_ASSERTION", `the planted build "${name}" must fail a check${failed ? ", not crash: " + failed.message : ""}`);
  caught++;
}
console.log(`flows-reaction: ${straight} checks over ${FIX.worlds.length} invented paths, ${caught} planted wrong builds caught`);
